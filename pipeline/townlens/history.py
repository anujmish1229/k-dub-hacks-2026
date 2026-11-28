"""Time machine: one OPERA DSWx-S1 water map per month, from the first OPERA pass over Caño Negro to today.

  uv run python run.py history

For each month it takes the clearest OPERA acquisition (most of the refuge seen) and writes
  web/public/data/history/<YYYY-MM>.png    open water on the pipeline grid, same look as a pass overlay
  web/public/data/history.json             month, date, open-water hectares, coverage, and the monthly normal
"""

from __future__ import annotations

import json
import logging
from collections import defaultdict

import numpy as np
from PIL import Image

from . import opera
from .config import CACHE, URL_BASE, WEB_DATA
from .grid import ha, inside
from .net import SKIPPABLE_ERRORS, record_failure
from .output import save_png, write_json

log = logging.getLogger(__name__)

MIN_COVERAGE = 0.8


def _png(water: np.ndarray, path):
    rgba = np.zeros((*water.shape, 4), np.uint8)
    rgba[water == opera.WATER] = (47, 138, 214, 235)
    save_png(Image.fromarray(rgba, "RGBA"), path)


def run(last_months: int = 0) -> dict:
    """`last_months` keeps only the latest N months (a drawn area: its long history comes from JRC instead)."""
    by_month: dict[str, list[str]] = defaultdict(list)
    for d in sorted({g["date"] for g in opera._discover()}):
        by_month[d[:7]].append(d)
    if last_months:
        by_month = dict(sorted(by_month.items())[-last_months:])

    refuge = inside()
    frames = []
    for month, dates in sorted(by_month.items()):
        # try the dates spread through the month until one sees most of the refuge
        order = dates[len(dates) // 2 :: 1] + dates[: len(dates) // 2][::-1]
        for d in order[:4]:
            try:
                m = opera.water_on(d)
            except SKIPPABLE_ERRORS as e:  # one unreadable granule should not stop the month
                record_failure(f"OPERA {d} (history)", e)
                continue
            seen = float(((m != opera.NODATA) & refuge).sum() / refuge.sum())
            if seen < MIN_COVERAGE:
                log.info("  %s: only %.0f%% of the refuge seen", d, seen * 100)
                continue
            png = f"history/{month}.png"
            _png(m, WEB_DATA / png)
            frames.append({"month": month, "date": d, "openWaterHa": round(ha(m == opera.WATER)), "coverage": round(seen, 3), "png": f"{URL_BASE}/{png}"})
            log.info("%s: %s, open water %s ha, %.0f%% seen", month, d, frames[-1]["openWaterHa"], seen * 100)
            break
        else:
            log.info("%s: no clear OPERA map", month)

    normal_path = CACHE / "normal.json"
    normal = json.loads(normal_path.read_text()) if normal_path.exists() else {}
    out = {
        "source": "NASA OPERA DSWx-S1 (Sentinel-1), open water inside the refuge",
        "frames": frames,
        "normal": {str(k): v for k, v in normal.items()},
    }
    write_json(WEB_DATA / "history.json", out, indent=1)
    return {"months": len(frames), "first": frames[0]["month"] if frames else None, "last": frames[-1]["month"] if frames else None}
