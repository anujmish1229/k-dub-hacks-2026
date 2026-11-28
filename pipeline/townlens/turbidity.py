"""Water cloudiness (turbidity) on clear days, from Sentinel-2 optical imagery (SDG 6.3, water quality).

  uv run python run.py turbidity

Radar (NISAR) measures how much water there is, through cloud. It cannot see what the water looks like.
This step adds a second, weaker signal: on the few days the sky over the lagoon is clear, how cloudy (silty)
the open water looks to Sentinel-2. It is a cloudiness signal, not a chemical test, and it names no cause.

Data: Sentinel-2 L2A surface reflectance, Element84 Earth Search STAC (collection sentinel-2-c1-l2a: ESA's
Collection-1 reprocessing, one consistent processing baseline, public COGs on AWS, no login). For each date of
the last DAYS days it reads only the site's box (windowed HTTPS range reads, never whole tiles): the scene
classification SCL (20 m) first, then red B04 and green B03 from their 20 m overview, only on clear dates.
Reflectance = DN * scale + offset from each asset's raster:bands (offset -0.1 since baseline 04.00).
Everything is resampled to the pipeline grid (townlens/grid.py: same BBOX and RES as every other layer).
Reads are cached in cache/turbidity/ (stac.json, scan.json, <date>.npz), so a re-run downloads only new dates.

A clear date: at least MIN_CLEAR of the usually-wet cells are seen (SCL not no-data, saturated, cloud
shadow, cloud medium/high or cirrus). Usually-wet cells = JRC Global Surface Water 1984-2021 occurrence >= 50 %
(web/public/data/model/occurrence.bin, the JRC layer already on this grid; it is the lagoon bed), so the test
asks "can we see the lagoon?", not "is the whole box clear?". It must also leave MIN_WATER water cells.

Water cells on a date: SCL = 6 (water) that day, inside the JRC "ever wet" zone (occurrence > 0, which drops
cloud shadows and dark fields mislabelled as water), at least CLOUD_BUFFER cells (~110 m) from any cloud or
shadow (haze at cloud edges brightens water), minus one ring of shore cells (they mix land into the colour).
The numbers use the water cells inside the refuge outline, like every other hectare in the app; the map PNG
colours the same cells over the whole box (as history/*.png does), transparent everywhere else.

Index: NDTI = (Red - Green) / (Red + Green) (Lacaux et al. 2007). Clear water reflects more green than red
(NDTI below 0); suspended silt raises red, so NDTI rises as water gets cloudier. Per date: the median over the
water cells (`ndti`) and their 90th percentile (`ndtiP90`, the murkiest tenth).

Level (the site against its own clear-day history): the baseline is the percentiles of the per-date medians
over every clear date in the window (latest included). A date is "much-higher" when its median is above the
baseline p90, "higher" when above p75, otherwise "usual". With fewer than MIN_BASELINE clear dates there is no
history to compare with and every date is "usual". Caveats: clear days cluster in the dry season, when the
lagoon is small and shallow (bed and mud show through), so "higher" partly tracks the season; thin haze or
sun glint the cloud mask misses can shift a date. Treat a "higher" date as a reason to look, not as proof.

Writes
  web/public/data/turbidity.json           baseline + one entry per clear date (shape below), latest
  web/public/data/turbidity/<date>.png     water cells coloured clear (dark teal) to murky (ochre-brown)
"""

from __future__ import annotations

import datetime as dt
import json
import logging
import warnings
from concurrent.futures import ThreadPoolExecutor
from typing import Any

import numpy as np
import rasterio
import requests
from PIL import Image
from rasterio.enums import Resampling
from rasterio.errors import NotGeoreferencedWarning, WindowError
from rasterio.transform import Affine
from rasterio.warp import reproject, transform_bounds
from rasterio.windows import Window, from_bounds
from scipy import ndimage
from shapely.geometry import box, shape
from shapely.ops import unary_union

from .config import BBOX, CACHE, URL_BASE, WEB_DATA
from .grid import COLS, CRS_LL, ROWS, TRANSFORM, inside
from .net import SKIPPABLE_ERRORS, record_failure
from .output import atomic_path, save_png, write_json

log = logging.getLogger(__name__)

STAC = "https://earth-search.aws.element84.com/v1/search"
COLLECTION = "sentinel-2-c1-l2a"
SOURCE = "Sentinel-2 L2A (ESA Copernicus, Collection 1, via Element84 Earth Search on AWS)"
NOTE = "A cloudiness signal on clear days, not a chemical test."
DAYS = 730  # about the last 24 months

MIN_CLEAR = 0.6  # share of the usually-wet cells that must be seen
USUALLY_WET = 50  # JRC occurrence %, the lagoon bed
MIN_WATER = 200  # water cells (~10 ha) inside the refuge for a date to count
CLOUD_BUFFER = 5  # cells (~110 m) kept clear around cloud and shadow
MIN_BASELINE = 5  # clear dates needed before "higher" means anything
MIN_SUM = 0.01  # red + green reflectance below this is too dark for a stable ratio

# SCL classes (Sen2Cor): 0 no data, 1 saturated/defective, 2 dark area, 3 cloud shadow, 4 vegetation,
# 5 not vegetated, 6 water, 7 unclassified, 8 cloud medium, 9 cloud high, 10 thin cirrus, 11 snow
SCL_WATER = 6
NOT_SEEN = (0, 1, 3, 8, 9, 10)
CLOUDY = (3, 8, 9, 10)

# colour ramp for the map: NDTI at or below RAMP_MIN is the clearest colour, at or above RAMP_MAX the murkiest
RAMP_MIN, RAMP_MAX = -0.15, 0.10
RAMP = [(0.0, (22, 84, 112)), (0.45, (40, 128, 128)), (0.75, (190, 148, 70)), (1.0, (128, 82, 40))]
ALPHA = 235

# the cached reflectance is stored like a Sentinel-2 DN: refl = v * ENC_SCALE + ENC_OFFSET, v = 0 means no data
ENC_SCALE, ENC_OFFSET = 1e-4, -0.1

GDAL_ENV = dict(
    GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR",
    GDAL_HTTP_MERGE_CONSECUTIVE_RANGES="YES",
    CPL_VSIL_CURL_ALLOWED_EXTENSIONS=".tif",
    GDAL_HTTP_MAX_RETRY="4",
    GDAL_HTTP_RETRY_DELAY="2",
    GDAL_HTTP_TIMEOUT="60",
)

OUT = CACHE / "turbidity"

# rasterio 1.4 warns about the in-memory copy of an array inside reproject() even though a transform is given;
# re-reading every clear date one at a time gave identical grids, so the warning is noise here
warnings.filterwarnings("ignore", category=NotGeoreferencedWarning, module="rasterio.warp")


# ---------------------------------------------------------------- the index and the rule (pure, tested offline)


def ndti(red: np.ndarray, green: np.ndarray) -> np.ndarray:
    """(Red - Green) / (Red + Green) per cell; NaN where either band is missing or too dark for a stable ratio."""
    r = np.asarray(red, np.float64)
    g = np.asarray(green, np.float64)
    ok = np.isfinite(r) & np.isfinite(g) & (r > 0) & (g > 0) & (r + g >= MIN_SUM)
    out = np.full(r.shape, np.nan)
    out[ok] = (r[ok] - g[ok]) / (r[ok] + g[ok])
    return out


def clear_share(scl: np.ndarray, usually_wet: np.ndarray) -> float:
    """Share of the usually-wet cells that the satellite saw (not cloud, shadow, cirrus, saturated or no data)."""
    n = int(usually_wet.sum())
    return float((~np.isin(scl[usually_wet], NOT_SEEN)).sum() / n) if n else 0.0


def water_cells(scl: np.ndarray, occurrence: np.ndarray, buffer: int = CLOUD_BUFFER) -> np.ndarray:
    """Open water that day, inside the ever-wet zone, away from cloud edges, shore ring removed."""
    cloudy = np.isin(scl, CLOUDY)
    if buffer:
        cloudy = ndimage.binary_dilation(cloudy, iterations=buffer)
    water = (scl == SCL_WATER) & (occurrence > 0) & ~cloudy
    return ndimage.binary_erosion(water)


def summarize(index: np.ndarray, mask: np.ndarray) -> dict | None:
    v = index[mask]
    v = v[np.isfinite(v)]
    if v.size == 0:
        return None
    return {"ndti": round(float(np.median(v)), 4), "ndtiP90": round(float(np.percentile(v, 90)), 4), "waterPixels": int(v.size)}


def baseline(medians: list[float]) -> dict:
    v = np.asarray(medians, np.float64)
    if v.size == 0:
        return {"n": 0}
    p = np.percentile(v, [25, 50, 75, 90])
    return {"n": int(v.size), **{k: round(float(x), 4) for k, x in zip(("p25", "p50", "p75", "p90"), p, strict=True)}}


def level(value: float, base: dict) -> str:
    """'much-higher' above the site's clear-day p90, 'higher' above p75, otherwise 'usual'."""
    if base.get("n", 0) < MIN_BASELINE:
        return "usual"
    if value > base["p90"]:
        return "much-higher"
    if value > base["p75"]:
        return "higher"
    return "usual"


def colorize(index: np.ndarray, mask: np.ndarray) -> np.ndarray:
    """RGBA: the ramp on the masked cells, transparent elsewhere."""
    t = np.clip((np.nan_to_num(index, nan=RAMP_MIN) - RAMP_MIN) / (RAMP_MAX - RAMP_MIN), 0, 1)
    stops = np.array([s for s, _ in RAMP])
    cols = np.array([c for _, c in RAMP], np.float64)
    rgba = np.zeros((*index.shape, 4), np.uint8)
    for ch in range(3):
        rgba[..., ch] = np.round(np.interp(t, stops, cols[:, ch])).astype(np.uint8)
    show = mask & np.isfinite(index)
    rgba[..., 3] = np.where(show, ALPHA, 0)
    rgba[~show, :3] = 0
    return rgba


# ---------------------------------------------------------------- data access


def _usually_wet_source() -> np.ndarray:
    """JRC occurrence (0-100 %) on the grid: the copy model3d wrote, else the public JRC tiles."""
    path = WEB_DATA / "model" / "occurrence.bin"
    if path.exists() and path.stat().st_size == ROWS * COLS:
        return np.fromfile(path, np.uint8).reshape(ROWS, COLS)
    from .site_base import jrc_occurrence

    return jrc_occurrence()


def _search(start: str, end: str) -> list[dict]:
    """Every Sentinel-2 L2A item over the box, compacted. Falls back to the last search when offline."""
    cache = OUT / "stac.json"
    body: dict[str, Any] = {"collections": [COLLECTION], "bbox": list(BBOX), "datetime": f"{start}T00:00:00Z/{end}T23:59:59Z", "limit": 200}
    feats, url = [], STAC
    try:
        while True:
            r = requests.post(url, json=body, timeout=60)
            r.raise_for_status()
            j = r.json()
            feats += j["features"]
            nxt = next((link for link in j.get("links", []) if link.get("rel") == "next"), None)
            if not nxt or not nxt.get("body"):
                break
            url, body = nxt["href"], {**body, **nxt["body"]}
    except requests.RequestException as e:
        if cache.exists():
            log.warning("  STAC search failed (%s); using the last search", type(e).__name__)
            return json.loads(cache.read_text())
        raise
    site = box(*BBOX)
    items = []
    for f in feats:
        a, p = f["assets"], f["properties"]
        if not all(k in a for k in ("scl", "red", "green")):
            continue

        def rb(k: str, a: dict = a) -> dict:
            return (a[k].get("raster:bands") or [{}])[0]

        items.append(
            {
                "id": f["id"],
                "date": p["datetime"][:10],
                "tile": p.get("grid:code"),
                "cloud": p.get("eo:cloud_cover"),
                "cover": round(shape(f["geometry"]).intersection(site).area / site.area, 4),
                "geometry": f["geometry"],
                "scl": a["scl"]["href"],
                "red": a["red"]["href"],
                "green": a["green"]["href"],
                "scale": {k: rb(k).get("scale", 1e-4) for k in ("red", "green")},
                "offset": {k: rb(k).get("offset", 0.0) for k in ("red", "green")},
            }
        )
    write_json(cache, items)
    return items


def _scene(items: list[dict]) -> list[dict]:
    """The items to mosaic for one date: best bbox coverage first, more only until the box is covered."""
    site = box(*BBOX)
    picked, union = [], None
    for it in sorted(items, key=lambda i: (-i["cover"], i["cloud"] if i["cloud"] is not None else 100)):
        g = shape(it["geometry"]).intersection(site)
        if g.is_empty:
            continue
        if union is not None and union.contains(g):
            continue
        picked.append(it)
        union = g if union is None else unary_union([union, g])
        if union.area >= 0.999 * site.area:
            break
    return picked


def _read_grid(href: str, factor: int, resampling, scale: float | None = None, offset: float = 0.0) -> np.ndarray:
    """Read only the box from a COG (at 1/`factor` of its resolution, so an overview when there is one) and
    resample it onto the grid. SCL stays uint8 (0 = no data); a reflectance band comes back as float32, NaN = none."""
    with rasterio.open(href) as src:
        w, s, e, n = transform_bounds(CRS_LL, src.crs, *BBOX, densify_pts=21)
        win = from_bounds(w, s, e, n, transform=src.transform).round_offsets().round_lengths()
        pad = 2 * factor  # a margin so the grid's edge cells have source pixels around them
        win = Window(win.col_off - pad, win.row_off - pad, win.width + 2 * pad, win.height + 2 * pad)
        win = win.intersection(Window(0, 0, src.width, src.height))  # WindowError when the tile misses the box
        oh, ow = max(1, int(round(win.height / factor))), max(1, int(round(win.width / factor)))
        data = src.read(1, window=win, out_shape=(oh, ow), resampling=Resampling.nearest)
        src_t = src.window_transform(win) @ Affine.scale(win.width / ow, win.height / oh)
        nodata = src.nodata if src.nodata is not None else 0
        if scale is None:
            out = np.zeros((ROWS, COLS), np.uint8)
            reproject(data, out, src_transform=src_t, src_crs=src.crs, src_nodata=nodata, dst_transform=TRANSFORM, dst_crs=CRS_LL, dst_nodata=0, resampling=resampling)
            return out
        refl = np.where(data == nodata, np.nan, data.astype(np.float32) * scale + offset).astype(np.float32)
        out = np.full((ROWS, COLS), np.nan, np.float32)
        reproject(refl, out, src_transform=src_t, src_crs=src.crs, src_nodata=np.nan, dst_transform=TRANSFORM, dst_crs=CRS_LL, dst_nodata=np.nan, resampling=resampling)
        return out


def _scl_mosaic(scene: list[dict]) -> tuple[np.ndarray, np.ndarray]:
    """SCL on the grid for one date and, per cell, which item of the scene it came from (-1 = none)."""
    scl = np.zeros((ROWS, COLS), np.uint8)
    src = np.full((ROWS, COLS), -1, np.int8)
    with rasterio.Env(**GDAL_ENV):
        for k, it in enumerate(scene):
            try:
                s = _read_grid(it["scl"], 1, Resampling.nearest)
            except WindowError:
                continue
            fill = (scl == 0) & (s != 0)
            if k and fill.sum() < 0.01 * scl.size:  # a sliver along a footprint edge is not worth two band reads
                continue
            scl[fill] = s[fill]
            src[fill] = k
            if not (scl == 0).any():
                break
    return scl, src


def _bands(scene: list[dict], src: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Red and green reflectance on the grid, each cell from the same item as its SCL (20 m overview)."""
    red = np.full((ROWS, COLS), np.nan, np.float32)
    green = np.full((ROWS, COLS), np.nan, np.float32)
    with rasterio.Env(**GDAL_ENV):
        for k, it in enumerate(scene):
            take = src == k
            if not take.any():
                continue
            for name, arr in (("red", red), ("green", green)):
                b = _read_grid(it[name], 2, Resampling.average, it["scale"][name], it["offset"][name])
                arr[take] = b[take]
    return red, green


def _encode(refl: np.ndarray) -> np.ndarray:
    v = np.clip(np.round((np.nan_to_num(refl, nan=ENC_OFFSET) - ENC_OFFSET) / ENC_SCALE), 1, 65535)
    return np.where(np.isfinite(refl), v, 0).astype(np.uint16)


def _decode(v: np.ndarray) -> np.ndarray:
    return np.where(v == 0, np.nan, v.astype(np.float32) * ENC_SCALE + ENC_OFFSET).astype(np.float32)


def _scan_one(date: str, scene: list[dict], usually_wet: np.ndarray, known: dict) -> tuple[str, dict, tuple | None]:
    """Clear share for one date (cached), and on a clear date its grids (cached in <date>.npz)."""
    ids = [it["id"] for it in scene]
    npz = OUT / f"{date}.npz"
    if npz.exists():
        z = np.load(npz)
        if list(z["items"]) == ids:
            return date, {"items": ids, "clearShare": round(float(z["clearShare"]), 4)}, (z["scl"], _decode(z["red"]), _decode(z["green"]))
    prev = known.get(date)
    if prev and prev.get("items") == ids and prev.get("clearShare", 1) < MIN_CLEAR:
        return date, prev, None  # seen before: too cloudy, nothing to download
    scl, src = _scl_mosaic(scene)
    share = clear_share(scl, usually_wet)
    rec = {"items": ids, "clearShare": round(share, 4)}
    if share < MIN_CLEAR:
        return date, rec, None
    red, green = (_encode(b) for b in _bands(scene, src))
    with atomic_path(npz) as tmp, tmp.open("wb") as f:
        np.savez_compressed(f, items=np.array(ids), clearShare=share, scl=scl, red=red, green=green)
    return date, rec, (scl, _decode(red), _decode(green))  # the cached precision, so a re-run gives the same numbers


# ---------------------------------------------------------------- the step


def run() -> dict:
    OUT.mkdir(parents=True, exist_ok=True)
    end = dt.date.today()
    start = end - dt.timedelta(days=DAYS)
    items = _search(start.isoformat(), end.isoformat())
    by_date: dict[str, list[dict]] = {}
    for it in items:
        by_date.setdefault(it["date"], []).append(it)
    scenes = {d: _scene(v) for d, v in sorted(by_date.items())}
    scenes = {d: s for d, s in scenes.items() if s}
    log.info("%d Sentinel-2 items, %d dates from %s to %s", len(items), len(scenes), start, end)

    occ = _usually_wet_source()
    usually_wet = occ >= USUALLY_WET
    scan_path = OUT / "scan.json"
    known = json.loads(scan_path.read_text()) if scan_path.exists() else {}

    png_dir = WEB_DATA / "turbidity"
    png_dir.mkdir(parents=True, exist_ok=True)
    rows = []
    refuge = inside()

    def work(d):
        try:
            return _scan_one(d, scenes[d], usually_wet, known)
        except (*SKIPPABLE_ERRORS, WindowError) as e:  # one unreadable date should not stop the run; a bug still does
            record_failure(f"Sentinel-2 {d}", e)
            return d, None, None

    with ThreadPoolExecutor(max_workers=6) as pool:
        for d, rec, grids in pool.map(work, scenes):
            if rec is None:
                continue
            known[d] = rec
            if grids is None:
                continue
            scl, red, green = grids
            idx = ndti(red, green)
            water = water_cells(scl, occ)
            s = summarize(idx, water & refuge)
            if s is None or s["waterPixels"] < MIN_WATER:
                log.info("  %s: %.0f%% of the lagoon seen, but only %d water cells; dropped", d, rec["clearShare"] * 100, 0 if s is None else s["waterPixels"])
                continue
            rows.append({"date": d, **s, "clearShare": round(rec["clearShare"], 3)})
            save_png(Image.fromarray(colorize(idx, water), "RGBA"), png_dir / f"{d}.png")
            log.info("  %s: %.0f%% of the lagoon seen, %d water cells, NDTI %+.3f", d, rec["clearShare"] * 100, s["waterPixels"], s["ndti"])
    write_json(scan_path, known, indent=0)

    rows.sort(key=lambda r: r["date"])
    keep = {r["date"] for r in rows}
    for old in png_dir.glob("*.png"):  # a date that no longer qualifies should not linger
        if old.stem not in keep:
            old.unlink()
    base = baseline([r["ndti"] for r in rows])
    if rows:
        base.update({"from": rows[0]["date"], "to": rows[-1]["date"]})
    for r in rows:
        r["level"] = level(r["ndti"], base)
        r["png"] = f"{URL_BASE}/turbidity/{r['date']}.png"

    out = {
        "index": "NDTI",
        "source": f"{SOURCE}, {COLLECTION}",
        "note": NOTE,
        "method": (
            "NDTI = (red - green) / (red + green) (Lacaux et al. 2007) on open-water cells (Sentinel-2 scene "
            f"classification), inside the refuge, on dates when at least {MIN_CLEAR:.0%} of the usually-wet lagoon "
            "(JRC 1984-2021 occurrence >= 50%) is free of cloud and shadow. Higher means cloudier water."
        ),
        "rule": "much-higher: median above the site's clear-day p90; higher: above p75; otherwise usual.",
        "ramp": {"min": RAMP_MIN, "max": RAMP_MAX, "stops": [[s, "#{:02x}{:02x}{:02x}".format(*c)] for s, c in RAMP]},
        "baseline": base,
        "dates": rows,
        "latest": rows[-1] if rows else None,
    }
    write_json(WEB_DATA / "turbidity.json", out, indent=1)
    return {
        "datesSearched": len(scenes),
        "clearDates": len(rows),
        "first": rows[0]["date"] if rows else None,
        "last": rows[-1]["date"] if rows else None,
        "baseline": base,
        "latest": out["latest"],
    }
