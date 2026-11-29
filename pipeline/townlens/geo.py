"""Small geometry helpers."""

import json
import math

import numpy as np
from rasterio.features import geometry_mask
from rasterio.transform import Affine

from .config import REFUGE_GEOJSON


def refuge_geometries():
    if not REFUGE_GEOJSON.exists():
        return []
    fc = json.loads(REFUGE_GEOJSON.read_text())
    return [f["geometry"] for f in fc["features"]]


def refuge_mask(shape: tuple[int, int], transform: Affine) -> np.ndarray:
    """True inside the site outline (protected area); the whole box when the site has none yet."""
    geoms = refuge_geometries()
    if not geoms:
        return np.ones(shape, dtype=bool)
    return geometry_mask(geoms, out_shape=shape, transform=transform, invert=True)


def pixel_area_ha_lonlat(transform: Affine, rows: int) -> np.ndarray:
    """Area in hectares of each row of a lon/lat grid (varies with latitude)."""
    dx, dy = transform.a, -transform.e
    lat = transform.f - (np.arange(rows) + 0.5) * dy
    m_per_deg_lat = 111_132.954 - 559.822 * np.cos(2 * np.radians(lat))
    m_per_deg_lon = 111_412.84 * np.cos(np.radians(lat))
    return (dx * m_per_deg_lon) * (dy * m_per_deg_lat) / 10_000


def round_bounds(b):
    return [round(v, 6) for v in b]


def hectares(mask: np.ndarray, area_per_row: np.ndarray) -> float:
    return float((mask * area_per_row[:, None]).sum())


__all__ = ["refuge_mask", "pixel_area_ha_lonlat", "hectares", "round_bounds", "math"]
