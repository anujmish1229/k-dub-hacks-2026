"""Compact grids for the 3D model (needs `run.py jrc` and `run.py terrain` first).

  web/public/data/model/elevation.bin   uint16, decimetres, row-major north to south
  web/public/data/model/occurrence.bin  uint8, % of years with water (JRC 1984-2021)
  web/public/data/model/meta.json       size, bounds, scales, lagoon surface

Elevation is the ground model written by `run.py terrain` (FABDEM when available, trees removed).
The DEM shows the water SURFACE over the lagoon, not the bottom. The model therefore draws an
ESTIMATED bed under water: deeper where water has been present more often, down to 3 m at the
most permanent water (SINAC gives the lagoon as about 3 m deep). It is labelled as an estimate.
"""
import json

import numpy as np
from scipy import ndimage

from .config import CACHE, WEB_DATA
from .grid import TRANSFORM, read_cog_window

STEP = 1  # 0.0002 deg, about 22 m per cell: the web app crops sections at full detail
MAX_DEPTH_M = 3.0


def run() -> dict:
    g = np.load(CACHE / "terrain_grid.npz")
    dem, wc = g["dem"], g["wc"]
    occ = read_cog_window(str(CACHE / "jrc_occurrence_90W_20N.tif"), nodata=255)
    occ = np.where(occ == 255, 0, occ).astype(np.float32)

    dem = np.where(np.isfinite(dem) & (dem > -100), dem, np.nan)
    dem = np.where(np.isnan(dem), np.nanmedian(dem), dem)
    dem = ndimage.gaussian_filter(dem, 2.0)  # ~45 m smoothing: removes leftover canopy and 30 m stair-steps

    small = dem[::STEP, ::STEP]
    occ_s = occ[::STEP, ::STEP]
    lagoon = float(np.median(dem[(wc == 80)]))

    out = WEB_DATA / "model"
    out.mkdir(parents=True, exist_ok=True)
    np.round(small * 10).astype("<u2").tofile(out / "elevation.bin")
    occ_s.astype(np.uint8).tofile(out / "occurrence.bin")
    meta = {
        "width": int(small.shape[1]),
        "height": int(small.shape[0]),
        "bounds": [TRANSFORM.c, TRANSFORM.f + TRANSFORM.e * dem.shape[0], TRANSFORM.c + TRANSFORM.a * dem.shape[1], TRANSFORM.f],
        "cellDeg": abs(TRANSFORM.a) * STEP,
        "elevationScale": 0.1,
        "minM": round(float(small.min()), 2),
        "maxM": round(float(small.max()), 2),
        "lagoonSurfaceM": round(lagoon, 2),
        "maxEstimatedDepthM": MAX_DEPTH_M,
        "sources": ["Copernicus GLO-30 DEM", "JRC Global Surface Water 1984-2021", "ESA WorldCover 2021 (texture)"],
    }
    (out / "meta.json").write_text(json.dumps(meta, indent=1))
    return meta
