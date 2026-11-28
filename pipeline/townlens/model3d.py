"""Compact grids for the 3D model (needs `run.py jrc` and `run.py terrain` first).

  web/public/data/model/elevation.bin   uint16, decimetres, row-major north to south
  web/public/data/model/occurrence.bin  uint8, % of years with water (JRC 1984-2021)
  web/public/data/model/meta.json       size, bounds, scales, lagoon surface

Elevation is the ground model written by `run.py terrain` (FABDEM when available, trees removed),
with DEM gaps filled by the median and smoothed by ~45 m. Over the lagoon the DEM shows the water
SURFACE, not the bottom, and this step writes it as is. The clients draw an ESTIMATED bed from it:
elevation minus occurrence/100 x meta.maxEstimatedDepthM (3 m, SINAC's figure for the lagoon), and
label it as an estimate.
"""

from __future__ import annotations

import numpy as np
from scipy import ndimage

from .config import CACHE, WEB_DATA
from .grid import TRANSFORM, dem_valid, lagoon_surface, read_cog_window
from .inputs import verify
from .output import atomic_path, write_json

STEP = 1  # 0.0002 deg, about 22 m per cell: the web app crops sections at full detail
MAX_DEPTH_M = 3.0
UNITS_PER_M = 10  # stored as decimetres
ELEVATION_SCALE = 1 / UNITS_PER_M  # what meta.json tells the clients


def encode_elevation(metres: np.ndarray) -> np.ndarray:
    """Metres to little-endian uint16 decimetres, clipped so out-of-range values can't wrap around."""
    return np.clip(np.round(metres * UNITS_PER_M), 0, np.iinfo(np.uint16).max).astype("<u2")


def fill_and_smooth(dem: np.ndarray) -> np.ndarray:
    valid = dem_valid(dem)
    if not valid.any():
        raise ValueError("the DEM has no valid cells: rerun `run.py terrain`")
    dem = np.where(valid, dem, np.median(dem[valid]))
    return ndimage.gaussian_filter(dem, 2.0)  # ~45 m smoothing: removes leftover canopy and 30 m stair-steps


def _write_bin(arr: np.ndarray, path) -> None:
    with atomic_path(path) as tmp:
        arr.tofile(tmp)


def run() -> dict:
    verify("jrc_occurrence_90W_20N.tif")
    g = np.load(CACHE / "terrain_grid.npz")
    dem, wc = g["dem"], g["wc"]
    occ = read_cog_window(str(CACHE / "jrc_occurrence_90W_20N.tif"), nodata=255)
    occ = np.where(occ == 255, 0, occ).astype(np.float32)

    dem = fill_and_smooth(dem)
    small = dem[::STEP, ::STEP]
    occ_s = occ[::STEP, ::STEP]
    lagoon = lagoon_surface(dem, wc)

    out = WEB_DATA / "model"
    _write_bin(encode_elevation(small), out / "elevation.bin")
    _write_bin(occ_s.astype(np.uint8), out / "occurrence.bin")
    meta = {
        "width": int(small.shape[1]),
        "height": int(small.shape[0]),
        "bounds": [TRANSFORM.c, TRANSFORM.f + TRANSFORM.e * dem.shape[0], TRANSFORM.c + TRANSFORM.a * dem.shape[1], TRANSFORM.f],
        "cellDeg": abs(TRANSFORM.a) * STEP,
        "elevationScale": ELEVATION_SCALE,
        "minM": round(float(small.min()), 2),
        "maxM": round(float(small.max()), 2),
        "lagoonSurfaceM": round(lagoon, 2),
        "maxEstimatedDepthM": MAX_DEPTH_M,
        "sources": ["Copernicus GLO-30 DEM", "JRC Global Surface Water 1984-2021", "ESA WorldCover 2021 (texture)"],
    }
    write_json(out / "meta.json", meta, indent=1)
    return meta
