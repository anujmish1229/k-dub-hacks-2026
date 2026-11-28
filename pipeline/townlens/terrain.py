"""Land shape and land cover for Caño Negro (public data, no login).

  Copernicus GLO-30 DEM (30 m, from TanDEM-X radar, 2011-2015). It is a surface model: over forest it
  measures the canopy top, and over water it shows the water surface, not the bottom.
  ESA WorldCover 2021 (10 m land cover from Sentinel-1 and Sentinel-2).

If cache/N10W085_FABDEM_V1-2.tif exists (FABDEM: the same DEM with trees and buildings removed,
extracted by hand from the Bristol archive, see README), it is used instead, so forests stop looking like hills.

Writes:
  web/public/data/landcover.png   RGBA land-cover overlay on the pipeline grid
  web/public/data/terrain.json    elevation summary and hectares per land-cover class inside the refuge
"""

from __future__ import annotations

import numpy as np
import rasterio
from PIL import Image
from rasterio.warp import Resampling

from .config import CACHE, WEB_DATA
from .grid import AREA, dem_valid, inside, read_cog_window
from .inputs import verify
from .output import atomic_path, save_png, write_json

DEM_URL = "https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_N10_00_W085_00_DEM/Copernicus_DSM_COG_10_N10_00_W085_00_DEM.tif"
WC_URL = "https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_N09W087_Map.tif"

# ESA WorldCover classes, drawn in muted natural tones that sit on a black page
CLASSES = {
    10: ("tree", "Bosque", "Tree cover", (46, 94, 62)),
    20: ("shrub", "Arbustos", "Shrubland", (112, 120, 70)),
    30: ("grass", "Pasto", "Grassland", (150, 140, 92)),
    40: ("crop", "Cultivos", "Cropland", (196, 160, 98)),
    50: ("built", "Construido", "Built-up", (160, 90, 80)),
    60: ("bare", "Suelo desnudo", "Bare ground", (120, 112, 104)),
    80: ("water", "Agua", "Open water", (47, 138, 214)),
    90: ("wetland", "Humedal herbáceo", "Herbaceous wetland", (94, 160, 170)),
    95: ("mangrove", "Manglar", "Mangrove", (40, 120, 110)),
}


def run() -> dict:
    fab = CACHE / "N10W085_FABDEM_V1-2.tif"
    verify(fab.name)
    with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR"):
        if fab.exists():
            # ground elevation with trees and buildings removed (FABDEM, Hawker et al. 2022)
            dem = read_cog_window(str(fab), nodata=-9999, resampling=Resampling.bilinear, dtype=np.float32)
            dem_source = "FABDEM v1.2 (Copernicus GLO-30 with forests and buildings removed), CC BY-NC-SA 4.0"
        else:
            dem = read_cog_window(DEM_URL, nodata=-32767, resampling=Resampling.bilinear, dtype=np.float32)
            dem_source = "Copernicus GLO-30 DEM (TanDEM-X, 2011-2015), surface model including tree tops"
        wc = read_cog_window(WC_URL, nodata=0)

    refuge = inside()
    valid_inside = refuge & dem_valid(dem)
    elev = dem[valid_inside]
    if elev.size == 0:
        raise ValueError("the DEM has no valid cells inside the refuge")

    cover: dict[str, dict] = {}
    rgba = np.zeros((*wc.shape, 4), np.uint8)
    for code, (key, es, en, rgb) in CLASSES.items():
        m = wc == code
        ha = float(((m & refuge) * AREA[:, None]).sum())
        if ha >= 1:
            cover[key] = {"code": code, "es": es, "en": en, "ha": round(ha), "rgb": rgb}
        rgba[m] = (*rgb, 210)

    save_png(Image.fromarray(rgba, "RGBA"), WEB_DATA / "landcover.png")
    with atomic_path(CACHE / "terrain_grid.npz") as tmp, tmp.open("wb") as f:
        np.savez_compressed(f, dem=dem, wc=wc)

    lagoon_floor = None
    if "water" in cover:
        w = (wc == 80) & valid_inside
        if w.any():
            lagoon_floor = round(float(np.percentile(dem[w], 50)), 1)

    out = {
        "sources": {
            "dem": dem_source,
            "landcover": "ESA WorldCover 2021 v200 (10 m)",
        },
        "elevation": {
            "minM": round(float(np.percentile(elev, 1)), 1),
            "medianM": round(float(np.median(elev)), 1),
            "maxM": round(float(np.percentile(elev, 99)), 1),
            "openWaterSurfaceM": lagoon_floor,
        },
        "cover": dict(sorted(cover.items(), key=lambda kv: -kv[1]["ha"])),
    }
    write_json(WEB_DATA / "terrain.json", out, indent=1, ensure_ascii=False)
    return out
