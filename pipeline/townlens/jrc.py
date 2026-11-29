"""JRC Global Surface Water (1984-2021): the long-term 'normal water' baseline.

Public data, no login. Produces:
  web/public/data/jrc-occurrence.png   RGBA overlay, blue by % of time water was seen
  web/public/data/jrc.json             bounds + hectares inside the refuge
"""

from __future__ import annotations

import numpy as np
import rasterio
from PIL import Image
from rasterio.windows import from_bounds

from .config import BBOX, CACHE, WEB_DATA
from .geo import hectares, pixel_area_ha_lonlat, refuge_mask, round_bounds
from .inputs import verify
from .output import save_png, write_json

BASE = "https://storage.googleapis.com/global-surface-water/downloads2021"


def _read(layer: str):
    path = CACHE / f"jrc_{layer}_90W_20N.tif"
    if not path.exists():
        raise SystemExit(f"missing {path}; download {BASE}/{layer}/{layer}_90W_20Nv1_4_2021.tif into cache/")
    with rasterio.open(path) as src:
        win = from_bounds(*BBOX, transform=src.transform).round_offsets().round_lengths()
        return src.read(1, window=win), src.window_transform(win)


def run() -> dict:
    verify("jrc_occurrence_90W_20N.tif", "jrc_seasonality_90W_20N.tif")
    occ, transform = _read("occurrence")  # 0-100 %, 255 = no data
    sea, _ = _read("seasonality")  # months per year with water, 0-12
    occ = np.where(occ == 255, 0, occ)
    rows, cols = occ.shape
    inside = refuge_mask((rows, cols), transform)
    area = pixel_area_ha_lonlat(transform, rows)

    stats = {
        "source": "JRC Global Surface Water v1.4 (1984-2021), Pekel et al. 2016",
        "bounds": round_bounds((transform.c, transform.f + rows * transform.e, transform.c + cols * transform.a, transform.f)),
        "refuge": {
            "everWaterHa": round(hectares((occ > 0) & inside, area)),
            "permanentHa": round(hectares((sea == 12) & inside, area)),
            "seasonalHa": round(hectares((sea > 0) & (sea < 12) & inside, area)),
            "occurrence50Ha": round(hectares((occ >= 50) & inside, area)),
        },
    }

    # blue ramp: alpha and depth of blue grow with how often water was seen
    t = occ.astype(np.float32) / 100.0
    rgba = np.zeros((rows, cols, 4), np.uint8)
    rgba[..., 0] = (127 * (1 - t) + 37 * t).astype(np.uint8)
    rgba[..., 1] = (176 * (1 - t) + 99 * t).astype(np.uint8)
    rgba[..., 2] = (255 * (1 - t) + 235 * t).astype(np.uint8)
    rgba[..., 3] = np.where(occ > 0, (60 + 190 * t).astype(np.uint8), 0)

    save_png(Image.fromarray(rgba, "RGBA"), WEB_DATA / "jrc-occurrence.png")
    write_json(WEB_DATA / "jrc.json", stats, indent=1)
    return stats
