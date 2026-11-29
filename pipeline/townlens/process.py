"""Radar water mapping. Pure numpy/scipy so it can be tested without downloading anything.

Classes:
  0 land, 1 open water (dark: the beam reflects away), 2 water under vegetation (bright HH:
  the beam bounces off water then stems or trunks), 255 no data.
"""

from dataclasses import dataclass

import numpy as np
from scipy import ndimage

LAND, OPEN, VEG, NODATA = 0, 1, 2, 255


def to_db(power: np.ndarray) -> np.ndarray:
    with np.errstate(divide="ignore", invalid="ignore"):
        db = 10 * np.log10(power.astype(np.float32))
    db[~np.isfinite(db)] = np.nan
    return db


def lee(img: np.ndarray, size: int = 5) -> np.ndarray:
    """Lee speckle filter on linear power. NaNs are ignored and kept."""
    valid = np.isfinite(img)
    x = np.where(valid, img, 0).astype(np.float64)
    n = ndimage.uniform_filter(valid.astype(np.float64), size)
    with np.errstate(invalid="ignore", divide="ignore"):
        mean = ndimage.uniform_filter(x, size) / n
        sq = ndimage.uniform_filter(x * x, size) / n
    var = np.maximum(sq - mean * mean, 0)
    noise = np.nanmean(var[valid]) if valid.any() else 0
    w = np.where(var > 0, var / (var + noise), 0)
    out = mean + w * (x - mean)
    out[~valid] = np.nan
    return out.astype(np.float32)


def otsu(values: np.ndarray, bins: int = 256) -> float:
    v = values[np.isfinite(values)]
    hist, edges = np.histogram(v, bins=bins)
    centers = (edges[:-1] + edges[1:]) / 2
    w0 = np.cumsum(hist)
    w1 = w0[-1] - w0
    m = np.cumsum(hist * centers)
    with np.errstate(invalid="ignore", divide="ignore"):
        mu0 = m / w0
        mu1 = (m[-1] - m) / w1
    between = w0 * w1 * (mu0 - mu1) ** 2
    return float(centers[np.nanargmax(between)])


@dataclass
class Thresholds:
    open_db: float  # HH below this = open water (Otsu, clamped to a physical range)
    veg_db: float  # HH above this ...
    veg_ratio_db: float  # ... and HH minus HV above this = double bounce (water under vegetation)


def thresholds(hh_db: np.ndarray, open_override: float | None = None) -> Thresholds:
    t = open_override if open_override is not None else otsu(hh_db)
    # L-band open water usually sits well below -15 dB; clamp so a scene with little water can't push it up
    t = float(np.clip(t, -24.0, -14.0))
    return Thresholds(open_db=t, veg_db=-3.0, veg_ratio_db=7.0)


def remove_small(mask: np.ndarray, min_pixels: int) -> np.ndarray:
    lab, n = ndimage.label(mask)
    if n == 0:
        return mask
    sizes = ndimage.sum(mask, lab, index=np.arange(1, n + 1))
    keep = np.zeros(n + 1, bool)
    keep[1:] = sizes >= min_pixels
    return keep[lab]


def classify(hh: np.ndarray, hv: np.ndarray | None, min_pixels: int = 5, open_override: float | None = None):
    """hh, hv: linear power on the same grid. Returns (classes uint8, thresholds, hh_db)."""
    hh_f = lee(hh)
    hh_db = to_db(hh_f)
    th = thresholds(hh_db, open_override)
    open_w = remove_small(hh_db < th.open_db, min_pixels)
    veg = np.zeros_like(open_w)
    if hv is not None:
        ratio = hh_db - to_db(lee(hv))
        veg = remove_small((hh_db > th.veg_db) & (ratio > th.veg_ratio_db), min_pixels) & ~open_w
    out = np.full(hh.shape, LAND, np.uint8)
    out[open_w] = OPEN
    out[veg] = VEG
    out[~np.isfinite(hh_db)] = NODATA
    return out, th, hh_db


def agreement(ours: np.ndarray, ref: np.ndarray, valid: np.ndarray) -> dict:
    """Precision, recall and F1 of our water (open + veg) against a reference water mask."""
    a = np.isin(ours, (OPEN, VEG)) & valid
    b = ref & valid
    tp = float((a & b).sum())
    fp = float((a & ~b).sum())
    fn = float((~a & b).sum())
    p = tp / (tp + fp) if tp + fp else 0.0
    r = tp / (tp + fn) if tp + fn else 0.0
    f1 = 2 * p * r / (p + r) if p + r else 0.0
    return {"precision": round(p, 3), "recall": round(r, 3), "f1": round(f1, 3), "pixels": int(valid.sum())}
