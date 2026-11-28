"""The output grid every layer is resampled onto: lon/lat over the site's BBOX (RES from config)."""

from __future__ import annotations

import math
from functools import cache

import numpy as np
import rasterio
from rasterio.crs import CRS
from rasterio.transform import Affine
from rasterio.warp import Resampling, reproject

from .config import BBOX, RES
from .geo import pixel_area_ha_lonlat, refuge_mask

W, S, E, N = BBOX
COLS = int(round((E - W) / RES))
ROWS = int(round((N - S) / RES))
TRANSFORM = Affine(RES, 0.0, W, 0.0, -RES, N)  # same as from_origin(W, N, RES, RES)
CRS_LL = CRS.from_epsg(4326)
AREA = pixel_area_ha_lonlat(TRANSFORM, ROWS)

# DEM fill values (-9999 FABDEM, -32767 Copernicus) survive resampling; nothing real is below this
DEM_MIN_VALID = -1000.0


@cache
def inside() -> np.ndarray:
    """True inside the site outline. Read on first use, not at import, so importing needs no web/ files."""
    m = refuge_mask((ROWS, COLS), TRANSFORM)
    m.flags.writeable = False
    return m


def dem_valid(dem: np.ndarray) -> np.ndarray:
    return np.isfinite(dem) & (dem > DEM_MIN_VALID)


def lagoon_surface(dem: np.ndarray, wc: np.ndarray) -> float:
    """Median elevation of valid DEM cells that WorldCover marks as open water (class 80)."""
    vals = dem[(wc == 80) & dem_valid(dem)]
    if vals.size == 0:
        raise ValueError("no valid DEM cells over open water (WorldCover class 80): cannot place the lagoon surface")
    return float(np.median(vals))


def cell_of(lon: float, lat: float) -> tuple[int, int] | None:
    """(row, col) of the grid cell containing lon/lat, or None outside the grid."""
    col = math.floor((lon - TRANSFORM.c) / RES)
    row = math.floor((TRANSFORM.f - lat) / RES)
    if 0 <= row < ROWS and 0 <= col < COLS:
        return row, col
    return None


def to_grid(arr: np.ndarray, src_transform, src_crs, nodata=255, resampling=Resampling.nearest) -> np.ndarray:
    out = np.full((ROWS, COLS), nodata, dtype=arr.dtype)
    reproject(
        source=arr,
        destination=out,
        src_transform=src_transform,
        src_crs=src_crs,
        src_nodata=nodata,
        dst_transform=TRANSFORM,
        dst_crs=CRS_LL,
        dst_nodata=nodata,
        resampling=resampling,
    )
    return out


def ha(mask: np.ndarray) -> float:
    return float(((mask & inside()) * AREA[:, None]).sum())


def read_cog_window(fileobj, nodata=255, resampling=Resampling.nearest, dtype=None):
    """Read the part of a GeoTIFF/COG (any CRS) that covers BBOX, resampled to the grid."""
    from rasterio.warp import transform_bounds
    from rasterio.windows import Window, from_bounds

    with rasterio.open(fileobj) as src:
        w, s, e, n = transform_bounds(CRS_LL, src.crs, *BBOX, densify_pts=21)
        win = from_bounds(w, s, e, n, transform=src.transform).round_offsets().round_lengths()
        win = win.intersection(Window(0, 0, src.width, src.height))
        data = src.read(1, window=win)
        if dtype is not None:
            data = data.astype(dtype)
        return to_grid(data, src.window_transform(win), src.crs, nodata=nodata, resampling=resampling)
