"""Process NISAR passes over Caño Negro and write the results the web app reads.

  uv run python run.py passes                 # every pass (reads ~5 MB per pass, not the 7 GB files)
  uv run python run.py passes --last 4        # just the latest 4
  uv run python run.py passes --skip-normal   # don't (re)build the OPERA monthly normal

Writes:
  web/public/data/passes/<date>-<track>.png   class overlay (open water, water under vegetation)
  web/src/data/passes.json                    each pass gains a "measured" block; "sample" stays as fallback
"""

from __future__ import annotations

import argparse
import json
import logging
from functools import partial

import h5py
import numpy as np
from PIL import Image
from rasterio.crs import CRS
from rasterio.transform import Affine
from rasterio.warp import transform_bounds

from . import opera
from .config import BBOX, CACHE, CUSTOM, URL_BASE, WEB_DATA, WEB_PASSES
from .earthdata import login, open_granule
from .grid import ha, inside, to_grid
from .net import SKIPPABLE_ERRORS, DataUnavailable, record_failure, with_retry
from .output import save_png, write_json
from .process import NODATA, OPEN, VEG, agreement, classify

log = logging.getLogger(__name__)

GRIDS = "/science/LSAR/GCOV/grids/frequencyA"
MIN_CHECK_SHARE = 0.3  # an OPERA map must overlap at least 30% of the refuge to count as a check


def read_nisar(p: dict):
    """Read HH and HV power for BBOX from one GCOV file over HTTPS (range reads)."""
    with open_granule(p["conceptId"], p["id"]) as fo, h5py.File(fo, "r") as f:
        g = f[GRIDS]
        epsg = int(np.asarray(g["projection"].attrs["epsg_code"]).item())
        x = g["xCoordinates"][()]
        y = g["yCoordinates"][()]
        w, s, e, n = transform_bounds(CRS.from_epsg(4326), CRS.from_epsg(epsg), *BBOX, densify_pts=21)
        c0, c1 = np.searchsorted(x, [w, e])
        # y runs north to south
        r0, r1 = np.searchsorted(-y, [-n, -s])
        if c1 <= c0 or r1 <= r0:
            raise DataUnavailable(f"{p['id']}: frame does not cover the area")
        hh = g["HHHH"][r0:r1, c0:c1].astype(np.float32)
        hv = g["HVHV"][r0:r1, c0:c1].astype(np.float32) if "HVHV" in g else None
        dx, dy = float(x[1] - x[0]), float(y[0] - y[1])
        transform = Affine(dx, 0.0, float(x[c0]) - dx / 2, 0.0, -dy, float(y[r0]) + dy / 2)
        for a in (hh, hv):
            if a is not None:
                a[(a <= 0) | ~np.isfinite(a)] = np.nan
        return hh, hv, transform, CRS.from_epsg(epsg)


def overlay_png(cls: np.ndarray, path):
    rgba = np.zeros((*cls.shape, 4), np.uint8)
    rgba[cls == OPEN] = (47, 138, 214, 235)
    rgba[cls == VEG] = (127, 176, 255, 170)
    save_png(Image.fromarray(rgba, "RGBA"), path)


def process(p: dict, normal: dict) -> dict:
    hh, hv, transform, crs = read_nisar(p)
    native, th, _ = classify(hh, hv)
    cls = to_grid(native, transform, crs, nodata=NODATA)
    open_ha, veg_ha = ha(cls == OPEN), ha(cls == VEG)
    refuge = inside()
    coverage = float(((cls != NODATA) & refuge).sum() / refuge.sum())

    # Score against the closest OPERA map that actually sees most of the refuge: a map that is mostly
    # masked (a partial frame, or no data) gives a meaningless score from a few hundred pixels.
    check = None
    for d in opera.dates_near(p["date"]):
        ref = opera.water_on(d)
        valid = (ref != opera.NODATA) & (cls != NODATA) & refuge
        if valid.sum() < MIN_CHECK_SHARE * refuge.sum():
            log.info("  OPERA %s: only %d overlapping pixels, trying the next date", d, int(valid.sum()))
            continue
        # OPERA (C-band and optical) maps open water; compare like with like
        check = {"operaDate": d, **agreement(np.where(cls == VEG, 0, cls), ref == opera.WATER, valid)}
        break

    month = normal.get(str(int(p["date"][5:7]))) or normal.get(int(p["date"][5:7]))
    png = f"passes/{p['date']}-{p['track']}.png"
    overlay_png(cls, WEB_DATA / png)
    return {
        "openWaterHa": round(open_ha),
        "vegWaterHa": round(veg_ha),
        "coverage": round(coverage, 3),
        "openThresholdDb": round(th.open_db, 2),
        "normal": month,  # OPERA open-water range for this month, 2023-2025
        "pctOpenVsNormal": round((open_ha / month["medianHa"] - 1) * 100) if month and month["medianHa"] else None,
        "check": check,
        "overlay": f"{URL_BASE}/{png}",
    }


def run(argv: list[str]) -> None:
    ap = argparse.ArgumentParser(prog="run.py passes")
    ap.add_argument("--last", type=int, default=0)
    ap.add_argument("--track", type=int)
    ap.add_argument("--skip-normal", action="store_true")
    ap.add_argument("--missing", action="store_true", help="only passes the web app has no measurement for yet")
    ap.add_argument("--same-track", type=int, default=0, help="the latest N passes on the latest pass's track (step IV needs a same-track pair)")
    a = ap.parse_args(argv)

    found = json.loads((CACHE / "discover.json").read_text())["nisar"]
    todo = [p for p in found if a.track is None or p["track"] == a.track]
    if a.missing:
        done = {p["id"] for p in (json.loads(WEB_PASSES.read_text()) if WEB_PASSES.exists() else []) if p.get("measured")}
        todo = [p for p in todo if p["id"] not in done]
    if a.last:
        todo = todo[-a.last :]
    if a.same_track and todo:
        todo = [p for p in todo if p["track"] == todo[-1]["track"]][-a.same_track :]

    login()  # fail fast with a clear message instead of skipping every pass
    normal_path = CACHE / "normal.json"
    if not a.skip_normal and CUSTOM:
        # a drawn area: build the normal only for the months it needs (about a minute, not ten)
        need = {int(p["date"][5:7]) for p in todo}
        have = {int(k) for k in json.loads(normal_path.read_text())} if normal_path.exists() else set()
        if need - have:
            log.info("building the monthly normal for month(s) %s from OPERA", sorted(need - have))
            opera.normal_ranges(months=need - have)
    elif not a.skip_normal and not normal_path.exists():
        log.info("building the monthly normal from OPERA 2023-2025 (one-time, a few minutes)")
        opera.normal_ranges()
    normal = json.loads(normal_path.read_text()) if normal_path.exists() else {}

    web = json.loads(WEB_PASSES.read_text()) if WEB_PASSES.exists() else []
    by_id = {p["id"]: p for p in web}
    for p in todo:
        what = f"{p['date']} track {p['track']}{p['direction'][0].upper()}"
        log.info("%s ...", what)
        try:
            # network errors are retried with backoff; anything else (a bug) stops the run
            m = with_retry(partial(process, p, normal), what)
        except SKIPPABLE_ERRORS as e:  # one unreadable pass shouldn't stop the rest
            record_failure(what, e)
            continue
        log.info("  open %s ha, under vegetation %s ha, check %s", m["openWaterHa"], m["vegWaterHa"], m["check"])
        entry = by_id.get(p["id"])
        if entry is None:
            entry = {k: p[k] for k in ("id", "cycle", "track", "direction", "frame", "date", "time", "crid", "collection")}
            web.append(entry)
        entry["measured"] = m
    web.sort(key=lambda p: (p["date"], p["track"]))
    for i, p in enumerate(web):
        p["n"] = i + 1
    write_json(WEB_PASSES, web, indent=1)
    log.info("wrote %s", WEB_PASSES)
