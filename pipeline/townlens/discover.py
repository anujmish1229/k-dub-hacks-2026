"""Find every NISAR pass and OPERA water map over Caño Negro (NASA CMR, public, no login).

The temporal ranges are open-ended on purpose: re-running picks up passes acquired since the last run.
"""

from __future__ import annotations

import logging
import re
from functools import partial

import requests

from .config import BBOX, CACHE, CMR, NISAR_PROVISIONAL, NISAR_VALIDATED, OPERA_DSWX_S1
from .net import with_retry
from .output import write_json

log = logging.getLogger(__name__)

# the lagoon itself; frames that cover it cover the refuge
LAGOON = "-84.80,10.87,-84.76,10.90"
NAME = re.compile(r"NISAR_L2_PR_GCOV_(\d+)_(\d+)_([AD])_(\d+)_.*?_(\d{8}T\d{6})_\d{8}T\d{6}_(P\d+)_")
PAGE = 200
TIMEOUT_S = 60


def _page(concept: str, temporal: str, bbox: str, page: int) -> list[dict]:
    params: dict[str, str | int] = {"collection_concept_id": concept, "bounding_box": bbox, "temporal": temporal, "page_size": PAGE, "page_num": page}
    r = requests.get(
        CMR,
        params=params,
        timeout=TIMEOUT_S,
    )
    r.raise_for_status()
    return r.json()["feed"]["entry"]


def _granules(concept: str, temporal: str, bbox: str) -> list[dict]:
    out: list[dict] = []
    page = 1
    while True:
        entries = with_retry(partial(_page, concept, temporal, bbox, page), f"CMR {concept} page {page}")
        out += entries
        if len(entries) < PAGE:
            return out
        page += 1


def _rank(p: dict) -> tuple:
    """Higher is better: validated over provisional, then the newest processing (CRID), then the name."""
    return (p["collection"] == "validated", int(p["crid"][1:]), p["id"])


def nisar(temporal="2025-10-01T00:00:00Z,") -> list[dict]:
    passes: dict[tuple, dict] = {}
    for concept, collection in ((NISAR_PROVISIONAL, "provisional"), (NISAR_VALIDATED, "validated")):
        for e in _granules(concept, temporal, LAGOON):
            m = NAME.match(e["title"])
            if not m:
                continue
            cycle, track, d, frame, ts, crid = m.groups()
            key = (int(track), ts[:8])
            cand = {
                "id": e["title"],
                "cycle": int(cycle),
                "track": int(track),
                "direction": "ascending" if d == "A" else "descending",
                "frame": int(frame),
                "date": f"{ts[:4]}-{ts[4:6]}-{ts[6:8]}",
                "time": f"{ts[9:11]}:{ts[11:13]}",
                "crid": crid,
                "collection": collection,
                "conceptId": concept,
            }
            # one product per acquisition, chosen the same way whatever order CMR returns them in
            if key not in passes or _rank(cand) > _rank(passes[key]):
                passes[key] = cand
    return sorted(passes.values(), key=lambda p: (p["date"], p["track"]))


def opera(temporal="2023-01-01T00:00:00Z,") -> list[dict]:
    w, s, e, n = BBOX
    out: dict[str, dict] = {}
    for g in _granules(OPERA_DSWX_S1, temporal, f"{w},{s},{e},{n}"):
        m = re.search(r"_T(\w{5})_(\d{8})T", g["title"])
        if m:
            d = m.group(2)
            out[g["title"]] = {"id": g["title"], "tile": m.group(1), "date": f"{d[:4]}-{d[4:6]}-{d[6:]}"}
    return sorted(out.values(), key=lambda g: (g["date"], g["tile"], g["id"]))


def run() -> dict:
    found = {"nisar": nisar(), "opera_s1": opera()}
    write_json(CACHE / "discover.json", found, indent=1)
    return {
        "nisar_passes": len(found["nisar"]),
        "nisar_first": found["nisar"][0]["date"] if found["nisar"] else None,
        "nisar_last": found["nisar"][-1]["date"] if found["nisar"] else None,
        "opera_s1_granules": len(found["opera_s1"]),
        "opera_tiles": sorted({g["tile"] for g in found["opera_s1"]}),
    }
