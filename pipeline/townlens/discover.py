"""Find every NISAR pass and OPERA water map over Caño Negro (NASA CMR, public, no login)."""
import json
import re

import requests

from .config import BBOX, CACHE, CMR, NISAR_PROVISIONAL, NISAR_VALIDATED, OPERA_DSWX_S1

# the lagoon itself; frames that cover it cover the refuge
LAGOON = "-84.80,10.87,-84.76,10.90"
NAME = re.compile(r"NISAR_L2_PR_GCOV_(\d+)_(\d+)_([AD])_(\d+)_.*?_(\d{8}T\d{6})_\d{8}T\d{6}_(P\d+)_")


def _granules(concept: str, temporal: str, bbox: str) -> list[dict]:
    out, page = [], 1
    while True:
        r = requests.get(
            CMR,
            params={"collection_concept_id": concept, "bounding_box": bbox, "temporal": temporal, "page_size": 200, "page_num": page},
            timeout=60,
        )
        r.raise_for_status()
        entries = r.json()["feed"]["entry"]
        out += entries
        if len(entries) < 200:
            return out
        page += 1


def nisar(temporal="2025-10-01T00:00:00Z,") -> list[dict]:
    passes: dict[tuple, dict] = {}
    for concept, collection in ((NISAR_PROVISIONAL, "provisional"), (NISAR_VALIDATED, "validated")):
        for e in _granules(concept, temporal, LAGOON):
            m = NAME.match(e["title"])
            if not m:
                continue
            cycle, track, d, frame, ts, crid = m.groups()
            key = (int(track), ts[:8])
            # the validated product wins over the provisional one for the same acquisition
            if key in passes and collection == "provisional":
                continue
            passes[key] = {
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
    return sorted(passes.values(), key=lambda p: (p["date"], p["track"]))


def opera(temporal="2023-01-01T00:00:00Z,") -> list[dict]:
    w, s, e, n = BBOX
    out = []
    for g in _granules(OPERA_DSWX_S1, temporal, f"{w},{s},{e},{n}"):
        m = re.search(r"_T(\w{5})_(\d{8})T", g["title"])
        if m:
            out.append({"id": g["title"], "tile": m.group(1), "date": f"{m.group(2)[:4]}-{m.group(2)[4:6]}-{m.group(2)[6:]}"})
    return out


def run() -> dict:
    CACHE.mkdir(exist_ok=True)
    found = {"nisar": nisar(), "opera_s1": opera()}
    (CACHE / "discover.json").write_text(json.dumps(found, indent=1))
    return {
        "nisar_passes": len(found["nisar"]),
        "nisar_first": found["nisar"][0]["date"] if found["nisar"] else None,
        "nisar_last": found["nisar"][-1]["date"] if found["nisar"] else None,
        "opera_s1_granules": len(found["opera_s1"]),
        "opera_tiles": sorted({g["tile"] for g in found["opera_s1"]}),
    }
