"""The output grid every layer is resampled onto: lon/lat over the site's BBOX (RES from config)."""
import numpy as np
import rasterio
from rasterio.crs import CRS
from rasterio.transform import from_origin
from rasterio.warp import Resampling, reproject

from .config import BBOX, RES
from .geo import pixel_area_ha_lonlat, refuge_mask

W, S, E, N = BBOX
COLS = int(round((E - W) / RES))
ROWS = int(round((N - S) / RES))
TRANSFORM = from_origin(W, N, RES, RES)
CRS_LL = CRS.from_epsg(4326)
INSIDE = refuge_mask((ROWS, COLS), TRANSFORM)
AREA = pixel_area_ha_lonlat(TRANSFORM, ROWS)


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
    return float(((mask & INSIDE) * AREA[:, None]).sum())


def read_cog_window(fileobj, nodata=255, resampling=Resampling.nearest, dtype=None):
    """Read the part of a GeoTIFF/COG (any CRS) that covers BBOX, resampled to the grid."""
    with rasterio.open(fileobj) as src:
        from rasterio.warp import transform_bounds
        from rasterio.windows import from_bounds

        w, s, e, n = transform_bounds(CRS_LL, src.crs, *BBOX, densify_pts=21)
        win = from_bounds(w, s, e, n, transform=src.transform).round_offsets().round_lengths()
        win = win.intersection(rasterio.windows.Window(0, 0, src.width, src.height))
        data = src.read(1, window=win)
        if dtype is not None:
            data = data.astype(dtype)
        return to_grid(data, src.window_transform(win), src.crs, nodata=nodata, resampling=resampling)
