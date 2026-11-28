"""NASA OPERA DSWx-S1 water maps: the independent check and the 'normal for this month' history.

WTR layer values: 0 not water, 1 open water, 2 partial surface water, 250+ masked or no data.
Caño Negro spans two tiles (16PGS, 16PGT), so each date is a mosaic of both.
"""

from __future__ import annotations

import datetime as dt
import json
import logging
from collections import defaultdict

import numpy as np
from rasterio.errors import WindowError

from .config import CACHE, OPERA_DSWX_S1
from .earthdata import open_granule
from .grid import COLS, ROWS, ha, inside, read_cog_window
from .net import SKIPPABLE_ERRORS, record_failure, with_retry
from .output import atomic_path, write_json

log = logging.getLogger(__name__)

WATER, NOT_WATER, NODATA = 1, 0, 255


def _discover() -> list[dict]:
    return json.loads((CACHE / "discover.json").read_text())["opera_s1"]


def water_on(date: str) -> np.ndarray:
    """Mosaic of OPERA water for one acquisition date on our grid: 1 water, 0 not water, 255 unknown.

    Cached in cache/opera/<date>.npy: the normal, the pass checks and the time machine read the same dates.
    Network errors are retried here; anything still failing propagates to the caller."""
    cached = CACHE / "opera" / f"{date}.npy"
    if cached.exists():
        return np.load(cached)
    out = with_retry(lambda: _mosaic(date), f"OPERA {date}")
    with atomic_path(cached) as tmp, tmp.open("wb") as f:
        np.save(f, out)
    return out


def _read_tile(granule_id: str) -> np.ndarray:
    with open_granule(OPERA_DSWX_S1, granule_id, suffix="_B01_WTR.tif") as fo:
        return read_cog_window(fo)


def _mosaic(date: str) -> np.ndarray:
    out = np.full((ROWS, COLS), NODATA, np.uint8)
    for g in [g for g in _discover() if g["date"] == date]:
        try:
            wtr = _read_tile(g["id"])
        except WindowError:  # a tile CMR lists for the box whose raster does not actually reach it
            continue
        m = np.where(np.isin(wtr, (1, 2)), WATER, np.where(wtr == 0, NOT_WATER, NODATA)).astype(np.uint8)
        fill = out == NODATA
        out[fill] = m[fill]
    return out


def dates_near(date: str, days: int = 3) -> list[str]:
    """OPERA acquisition dates within `days` of `date`, closest first."""
    d0 = dt.date.fromisoformat(date)

    def gap(d: str) -> int:
        return abs((dt.date.fromisoformat(d) - d0).days)

    return sorted((d for d in {g["date"] for g in _discover()} if gap(d) <= days), key=lambda d: (gap(d), d))


def nearest_date(date: str, days: int = 3) -> str | None:
    near = dates_near(date, days)
    return near[0] if near else None


def normal_ranges(years=(2023, 2024, 2025), per_month: int = 4, min_coverage: float = 0.8, months: set[int] | None = None) -> dict:
    """Open-water hectares inside the refuge per month, from OPERA history: p10/median/p90.

    `months` limits the work to those calendar months (a drawn area only needs the months of its passes) and
    merges them into the existing normal.json. A date that cannot be read is skipped and recorded (run.py then
    exits non-zero); the rest still count."""
    by_month: dict[int, list[str]] = defaultdict(list)
    for d in sorted({g["date"] for g in _discover()}):
        if int(d[:4]) in years and (months is None or int(d[5:7]) in months):
            by_month[int(d[5:7])].append(d)
    path = CACHE / "normal.json"
    out = {int(k): v for k, v in json.loads(path.read_text()).items()} if months is not None and path.exists() else {}
    # an area across two OPERA tiles is only fully seen on dates when both were acquired: try those first
    # (sampling every n-th date once picked only single-tile dates and left a month with no normal at all)
    tiles_on: dict[str, set] = defaultdict(set)
    for g in _discover():
        tiles_on[g["date"]].add(g["tile"])
    refuge = inside()
    for month, dates in sorted(by_month.items()):
        want = per_month * len(years)
        order = sorted(dates, key=lambda d: (-len(tiles_on[d]), d))
        values: list[float] = []
        for d in order[: want * 3]:
            if len(values) >= want:
                break
            try:
                m = water_on(d)
            except SKIPPABLE_ERRORS as e:
                record_failure(f"OPERA {d} (normal)", e)
                continue
            seen = (m != NODATA) & refuge
            if seen.sum() < min_coverage * refuge.sum():
                continue  # too much of the refuge masked on this date
            values.append(ha(m == WATER))
        if values:
            out[month] = {
                "lowHa": round(float(np.percentile(values, 10))),
                "medianHa": round(float(np.median(values))),
                "highHa": round(float(np.percentile(values, 90))),
                "dates": len(values),
            }
    write_json(path, out, indent=1)
    return out
