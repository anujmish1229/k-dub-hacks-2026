"""The water in any year or month: JRC Global Surface Water history 1984-2021 on the site grid.

  uv run python run.py jrc-history                          # every year and month; resumes (cached grids are not fetched again)
  uv run python run.py jrc-history --years-only             # just the 38 yearly maps
  uv run python run.py jrc-history --months-only --from 1990 --to 1999   # one chunk of months
  uv run python run.py jrc-history --force                  # fetch everything in range again
  uv run python run.py jrc-history --redraw                 # rewrite the PNGs from the cached grids (no network)

Public data, no login: the JRC open-data FTP's 10-degree GeoTIFF tiles (0.00025 deg, internally tiled 256 x 256, LZW),
read over HTTP for the site window only (~1.6 s a file, 4 at a time). Values, yearly classification: 0 no data,
1 not water, 2 seasonal water, 3 permanent water; monthly history: 0 no data, 1 not water, 2 water. Landsat is optical,
so "no data" is mostly cloud, plus the years before Landsat 7 (1999) when few scenes were taken.

JRC keeps these histories only where water was seen at least once in 1984-2021 (its maximum water extent): every
other cell is 0 by design, not "unseen". So "seen" is the share of that ever-wet zone inside the outline with data,
and the no-data checker is drawn only inside it (the ever-wet zone is the union of every year's data).

Writes, on the same grid and bounds as the OPERA monthly maps (history/*.png):
  web/public/data/jrc-years/<YYYY>.png        permanent water dark blue, seasonal light blue, no data a faint grey checker
  web/public/data/jrc-months/<YYYY-MM>.png    water blue, no data a faint grey checker; none when < 5 % of the outline was seen
  web/public/data/jrc-history.json            hectares inside the outline and the share of it seen, per year and per month
  cache/jrc-history/{years,months}/<key>.npz  the grids, so a rerun only fetches what is missing
A file that fails twice is listed under "missing" in jrc-history.json (and retried on the next run).
"""
import argparse
import json
import math
import os
import time
import warnings
from concurrent.futures import ThreadPoolExecutor, as_completed

import numpy as np
import rasterio
from PIL import Image
from rasterio.errors import NotGeoreferencedWarning, WindowError
from rasterio.windows import Window, from_bounds

from .config import BBOX, CACHE, RES, URL_BASE, WEB_DATA
from .grid import AREA, COLS, ROWS, to_grid
from .grid import inside as site_inside

BASE = "https://jeodpp.jrc.ec.europa.eu/ftp/jrc-opendata/GSWE"
SOURCE = "JRC Global Surface Water v1.4 (Landsat), 1984-2021"
FIRST_YEAR, LAST_YEAR = 1984, 2021

# the tiles: 10 degrees (40000 pixels of 0.00025 deg), numbered by pixel offset from lon -180 / lat 80
TILE_DEG, TILE_PX = 10, 40000
NORTH, SOUTH = 80, -60  # the dataset's extent

NODATA = 0
YEAR_LAND, YEAR_SEASONAL, YEAR_PERMANENT = 1, 2, 3
MONTH_LAND, MONTH_WATER = 1, 2

PERMANENT_RGBA = (47, 138, 214, 235)
SEASONAL_RGBA = (127, 176, 255, 170)
WATER_RGBA = (47, 138, 214, 235)
NODATA_RGBA = (140, 140, 140, 60)
# grid cells per checker square: at the site's zoom one cell is about one screen pixel, so a 1-cell checker would blur
# into a flat haze; 4 cells (~90 m) still reads as a checker
CHECKER = 4

MIN_SEEN = 0.05  # below this share of the outline seen, a map is listed but gets no PNG
WORKERS = 4
PAD = 2  # source pixels read beyond the box on each side, so edge cells are never cut by window rounding

GDAL_ENV = dict(
    GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR",
    CPL_VSIL_CURL_ALLOWED_EXTENSIONS=".tif",
    GDAL_HTTP_MERGE_CONSECUTIVE_RANGES="YES",
    GDAL_HTTP_TIMEOUT="60",
)

OUT = CACHE / "jrc-history"

# reproject() warns about its in-memory copy of the array although a transform is given (see turbidity.py)
warnings.filterwarnings("ignore", category=NotGeoreferencedWarning, module="rasterio.warp")


# ---------------------------------------------------------------- which files (pure)


def tiles_for(bbox=BBOX) -> list[str]:
    """The tile suffixes ("-ROW-COL", 10-digit pixel offsets) of every JRC tile the box touches, north-west first."""
    w, s, e, n = bbox
    if n > NORTH or s < SOUTH or w < -180 or e > 180 or w >= e or s >= n:
        raise SystemExit(f"bbox {bbox} is outside JRC Global Surface Water (lon -180..180, lat {SOUTH}..{NORTH})")
    # an edge exactly on a tile line belongs only to the tile inside the box
    c0, c1 = math.floor((w + 180) / TILE_DEG), math.ceil((e + 180) / TILE_DEG) - 1
    r0, r1 = math.floor((NORTH - n) / TILE_DEG), math.ceil((NORTH - s) / TILE_DEG) - 1
    return [f"-{r * TILE_PX:010d}-{c * TILE_PX:010d}" for r in range(r0, r1 + 1) for c in range(c0, c1 + 1)]


def year_urls(year: int, tiles: list[str]) -> list[str]:
    d = f"{BASE}/YearlyClassification/LATEST/tiles/yearlyClassification{year}"
    return [f"{d}/yearlyClassification{year}{t}.tif" for t in tiles]


def month_urls(month: str, tiles: list[str]) -> list[str]:
    y, m = month.split("-")
    d = f"{BASE}/MonthlyHistory/LATEST/tiles/{y}/{y}_{m}"
    return [f"{d}/{y}_{m}{t}.tif" for t in tiles]


# ---------------------------------------------------------------- values -> colours and hectares (pure, tested offline)


def checker(shape: tuple[int, int], size: int = CHECKER) -> np.ndarray:
    r, c = np.indices(shape)
    return (r // size + c // size) % 2 == 0


def rgba(grid: np.ndarray, palette: dict[int, tuple], ever: np.ndarray | None = None) -> np.ndarray:
    """RGBA overlay: each value in `palette` in its colour, no data a faint grey checker (only inside the ever-wet
    zone `ever`, where 0 means unseen; elsewhere 0 means never water), everything else transparent."""
    out = np.zeros((*grid.shape, 4), np.uint8)
    for v, colour in palette.items():
        out[grid == v] = colour
    unseen = grid == NODATA if ever is None else (grid == NODATA) & ever
    out[unseen & checker(grid.shape)] = NODATA_RGBA
    return out


YEAR_PALETTE = {YEAR_PERMANENT: PERMANENT_RGBA, YEAR_SEASONAL: SEASONAL_RGBA}
MONTH_PALETTE = {MONTH_WATER: WATER_RGBA}


def _ha(mask: np.ndarray, inside: np.ndarray, area: np.ndarray) -> float:
    return float(((mask & inside) * area[:, None]).sum())


def seen_share(grid: np.ndarray, inside: np.ndarray) -> float:
    n = int(inside.sum())
    return float(((grid != NODATA) & inside).sum() / n) if n else 0.0


def year_stats(grid: np.ndarray, inside: np.ndarray | None = None, area: np.ndarray = AREA) -> dict:
    inside = site_inside() if inside is None else inside
    return {
        "permanentHa": round(_ha(grid == YEAR_PERMANENT, inside, area)),
        "seasonalHa": round(_ha(grid == YEAR_SEASONAL, inside, area)),
        "seen": round(seen_share(grid, inside), 3),
    }


def month_stats(grid: np.ndarray, inside: np.ndarray | None = None, area: np.ndarray = AREA) -> dict:
    inside = site_inside() if inside is None else inside
    return {"waterHa": round(_ha(grid == MONTH_WATER, inside, area)), "seen": round(seen_share(grid, inside), 3)}


def mosaic(parts: list[np.ndarray]) -> np.ndarray:
    """First tile with data wins, cell by cell (tiles do not overlap, so this only joins them)."""
    out = np.full(parts[0].shape, NODATA, np.uint8)
    for p in parts:
        fill = out == NODATA
        out[fill] = p[fill]
    return out


# ---------------------------------------------------------------- reading (network)


def _read_tile(url: str) -> np.ndarray | None:
    """One JRC tile's part of the box on the site grid (0 where it has none); None when the tile misses the box."""
    with rasterio.Env(**GDAL_ENV), rasterio.open("/vsicurl/" + url) as src:  # EPSG:4326, like the grid
        win = from_bounds(*BBOX, transform=src.transform).round_offsets().round_lengths()
        win = Window(win.col_off - PAD, win.row_off - PAD, win.width + 2 * PAD, win.height + 2 * PAD)
        try:
            win = win.intersection(Window(0, 0, src.width, src.height))
        except WindowError:
            return None
        data = src.read(1, window=win)
        return to_grid(data, src.window_transform(win), src.crs, nodata=NODATA)


def fetch(urls: list[str]) -> np.ndarray:
    parts = [p for p in (_read_tile(u) for u in urls) if p is not None]
    if not parts:
        raise RuntimeError("no JRC tile reaches the box")
    return mosaic(parts)


def _fetch_retry(urls: list[str]) -> tuple[np.ndarray | None, str | None]:
    """Fetch once, and once more after a pause; (grid, None) or (None, why it failed)."""
    err = None
    for attempt in range(2):
        try:
            return fetch(urls), None
        except Exception as e:  # noqa: BLE001 - any network or GDAL failure: retry, then record it
            err = e
            if attempt == 0:
                time.sleep(3)
    msg = str(err)
    if "404" in msg:
        return None, "not published by JRC (HTTP 404)"
    return None, f"{type(err).__name__}: {msg[:200]}"


# ---------------------------------------------------------------- cache, PNGs, JSON


def _cache_path(kind: str, key: str):
    return OUT / kind / f"{key}.npz"


def _png_rel(kind: str, key: str) -> str:
    return f"jrc-{kind}/{key}.png"


def _load(kind: str, key: str) -> np.ndarray | None:
    p = _cache_path(kind, key)
    if not p.exists():
        return None
    z = np.load(p)
    # a grid cached for another box or cell size is stale
    if z["v"].shape != (ROWS, COLS) or not np.allclose(z["bbox"], BBOX) or not np.isclose(float(z["res"]), RES):
        return None
    return z["v"]


def _save(kind: str, key: str, grid: np.ndarray):
    p = _cache_path(kind, key)
    p.parent.mkdir(parents=True, exist_ok=True)
    tmp = p.with_suffix(".tmp.npz")
    np.savez_compressed(tmp, v=grid, bbox=np.array(BBOX), res=np.array(RES))
    tmp.replace(p)


def _write_png(kind: str, key: str, grid: np.ndarray, redraw: bool, ever: np.ndarray | None = None) -> str | None:
    """Writes (or keeps) the map when enough of the outline's ever-wet zone was seen; returns its URL, or None."""
    path = WEB_DATA / _png_rel(kind, key)
    if seen_share(grid, site_inside() if ever is None else site_inside() & ever) < MIN_SEEN:
        path.unlink(missing_ok=True)  # a map from an older rule
        return None
    if redraw or not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        tmp = path.with_suffix(".tmp.png")
        Image.fromarray(rgba(grid, YEAR_PALETTE if kind == "years" else MONTH_PALETTE, ever)).save(tmp, format="PNG", optimize=True)
        tmp.replace(path)
    return f"{URL_BASE}/{_png_rel(kind, key)}"


def all_years() -> list[str]:
    return [str(y) for y in range(FIRST_YEAR, LAST_YEAR + 1)]


def all_months() -> list[str]:
    return [f"{y}-{m:02d}" for y in range(FIRST_YEAR, LAST_YEAR + 1) for m in range(1, 13)]


def _assemble(redraw: bool, missing: dict) -> dict:
    """jrc-history.json from every cached grid (whatever this run covered), PNGs written where absent."""
    years, months = [], []
    ygrids = {y: g for y in all_years() if (g := _load("years", y)) is not None}
    mgrids = {m: g for m in all_months() if (g := _load("months", m)) is not None}
    # the ever-wet zone: every cell any map has data for (JRC's maximum water extent, clipped to the box)
    ever = np.zeros((ROWS, COLS), bool)
    for g in (ygrids or mgrids).values():
        ever |= g != NODATA
    zone = site_inside() & ever
    # redrawn every time: the zone (and so the no-data checker) grows as more maps arrive
    for y, g in ygrids.items():
        years.append({"year": int(y), **year_stats(g, zone), "png": _write_png("years", y, g, True, ever)})
    for m, g in mgrids.items():
        months.append({"month": m, **month_stats(g, zone), "png": _write_png("months", m, g, True, ever)})
    out = {
        "source": SOURCE,
        "everWetHa": round(_ha(zone, site_inside(), AREA)),
        "years": years,
        "months": months,
        "missing": {
            "years": [{"year": int(k[2:]), "reason": v} for k, v in sorted(missing.items()) if k.startswith("y:")],
            "months": [{"month": k[2:], "reason": v} for k, v in sorted(missing.items()) if k.startswith("m:")],
        },
    }
    WEB_DATA.mkdir(parents=True, exist_ok=True)
    tmp = WEB_DATA / "jrc-history.json.tmp"
    tmp.write_text(json.dumps(out, indent=1))
    tmp.replace(WEB_DATA / "jrc-history.json")
    return out


def run(argv: list[str] | None = None) -> dict:
    ap = argparse.ArgumentParser(prog="run.py jrc-history")
    only = ap.add_mutually_exclusive_group()
    only.add_argument("--years-only", action="store_true")
    only.add_argument("--months-only", action="store_true")
    ap.add_argument("--from", dest="start", type=int, default=FIRST_YEAR, help="first year to fetch (default 1984)")
    ap.add_argument("--to", dest="end", type=int, default=LAST_YEAR, help="last year to fetch (default 2021)")
    ap.add_argument("--force", action="store_true", help="fetch again even when the grid is cached")
    ap.add_argument("--redraw", action="store_true", help="rewrite every PNG from the cached grids")
    ap.add_argument("--workers", type=int, default=WORKERS)
    a = ap.parse_args(argv or [])
    for k, v in GDAL_ENV.items():  # worker threads read these too (rasterio.Env is per thread)
        os.environ.setdefault(k, v)

    tiles = tiles_for(BBOX)
    if len(tiles) > 1:
        print(f"the box straddles {len(tiles)} JRC tiles: {', '.join(tiles)}; each map is a mosaic of them", flush=True)
    in_range = lambda key: a.start <= int(key[:4]) <= a.end  # noqa: E731
    todo: list[tuple[str, str, list[str]]] = []
    if not a.months_only:
        todo += [("years", y, year_urls(int(y), tiles)) for y in all_years() if in_range(y)]
    if not a.years_only:
        todo += [("months", m, month_urls(m, tiles)) for m in all_months() if in_range(m)]
    if not a.force:
        todo = [t for t in todo if _load(t[0], t[1]) is None]

    missing_path = OUT / "missing.json"
    missing = json.loads(missing_path.read_text()) if missing_path.exists() else {}
    print(f"{len(todo)} files to fetch ({a.workers} at a time)", flush=True)
    t0, done = time.time(), 0

    def work(item):
        kind, key, urls = item
        grid, why = _fetch_retry(urls)
        if grid is not None:
            _save(kind, key, grid)
            _write_png(kind, key, grid, redraw=True)
        return kind, key, grid, why

    with ThreadPoolExecutor(max_workers=max(1, a.workers)) as pool:
        for fut in as_completed([pool.submit(work, t) for t in todo]):
            kind, key, grid, why = fut.result()
            mk = ("y:" if kind == "years" else "m:") + key
            done += 1
            if grid is None:
                missing[mk] = why
                print(f"[{done}/{len(todo)}] {key}: missing ({why})", flush=True)
            else:
                missing.pop(mk, None)
                s = year_stats(grid) if kind == "years" else month_stats(grid)
                print(f"[{done}/{len(todo)}] {key}: {s}  {time.time() - t0:.0f}s", flush=True)
            if done % 25 == 0:  # keep the failure list if the run is stopped part way
                OUT.mkdir(parents=True, exist_ok=True)
                missing_path.write_text(json.dumps(missing, indent=1, sort_keys=True))

    OUT.mkdir(parents=True, exist_ok=True)
    missing_path.write_text(json.dumps(missing, indent=1, sort_keys=True))
    out = _assemble(a.redraw, missing)
    return {
        "fetched": len(todo) - sum(1 for t in todo if (("y:" if t[0] == "years" else "m:") + t[1]) in missing),
        "years": len(out["years"]),
        "months": len(out["months"]),
        "monthPngs": sum(1 for m in out["months"] if m["png"]),
        "missing": {k: len(v) for k, v in out["missing"].items()},
        "seconds": round(time.time() - t0),
    }
