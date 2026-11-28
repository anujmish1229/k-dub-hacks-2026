"""Drinking-water RISK factors at homes (not a water test).

For every OpenStreetMap building or settlement in the area:
  flood      the spot has been under water at some point since 1984 (JRC), or sits in herbaceous wetland
  low        it is within 2 m of the lagoon surface (Copernicus DEM): shallow water table, floods first
  farm       share of cropland within 1 km (ESA WorldCover 2021): pesticide and fertiliser runoff
             (a share, not the nearest pixel, so a stray mislabelled pixel near town doesn't count)
Risk: high = flood, or cropland >= 5% within 1 km. medium = within 5 m of the lagoon surface,
or cropland >= 2% within 1 km. low = otherwise.

Needs `run.py jrc` and `run.py terrain` first. Writes web/public/data/water-risk.geojson and water-risk.json.
"""
import json
import math

import numpy as np
from scipy import ndimage

from .config import CACHE, WEB_DATA
from .grid import COLS, INSIDE, RES, ROWS, TRANSFORM, read_cog_window

FARM_HIGH, FARM_MED, FARM_RADIUS_M, LOW_M = 0.05, 0.02, 1000, 5.0


def _points() -> list[dict]:
    els = json.loads((CACHE / "osm_homes.json").read_text())["elements"]
    pts = []
    for e in els:
        t = e.get("tags", {})
        lat = e.get("lat") or e.get("center", {}).get("lat")
        lon = e.get("lon") or e.get("center", {}).get("lon")
        if lat is None:
            continue
        kind = "building" if "building" in t else ("settlement" if "place" in t else "water")
        pts.append({"lon": lon, "lat": lat, "kind": kind, "name": t.get("name")})
    return pts


def run() -> dict:
    g = np.load(CACHE / "terrain_grid.npz")
    dem, wc = g["dem"], g["wc"]
    occ = read_cog_window(str(CACHE / "jrc_occurrence_90W_20N.tif"), nodata=255)
    occ = np.where(occ == 255, 0, occ)

    lagoon = float(np.median(dem[(wc == 80) & np.isfinite(dem)]))
    crop = wc == 40
    m_per_px = RES * 111_320 * math.cos(math.radians(10.88))  # ~22 m
    rad = int(FARM_RADIUS_M / m_per_px)
    yy, xx = np.ogrid[-rad : rad + 1, -rad : rad + 1]
    disk = (xx * xx + yy * yy <= rad * rad).astype(np.float64)
    crop_share = ndimage.convolve(crop.astype(np.float64), disk / disk.sum(), mode="constant")
    # a 1-pixel neighbourhood so a house on the edge of a flooded area counts
    ever_wet = ndimage.maximum_filter((occ > 0) | (wc == 90), size=3)

    feats, counts = [], {"high": 0, "medium": 0, "low": 0}
    for p in _points():
        col = int((p["lon"] - TRANSFORM.c) / RES)
        row = int((TRANSFORM.f - p["lat"]) / RES)
        if not (0 <= row < ROWS and 0 <= col < COLS):
            continue
        flood = bool(ever_wet[row, col])
        elev = float(dem[row, col]) if np.isfinite(dem[row, col]) else None
        low = elev is not None and elev - lagoon <= LOW_M
        farm = float(crop_share[row, col])
        risk = "high" if flood or farm >= FARM_HIGH else "medium" if low or farm >= FARM_MED else "low"
        counts[risk] += 1
        feats.append(
            {
                "type": "Feature",
                "geometry": {"type": "Point", "coordinates": [round(p["lon"], 5), round(p["lat"], 5)]},
                "properties": {
                    "risk": risk,
                    "kind": p["kind"],
                    "name": p["name"],
                    "flood": flood,
                    "lowLying": bool(low),
                    "aboveLagoonM": round(elev - lagoon, 1) if elev is not None else None,
                    "farmSharePct": round(farm * 100, 1),
                    "inRefuge": bool(INSIDE[row, col]),
                },
            }
        )
    (WEB_DATA / "water-risk.geojson").write_text(json.dumps({"type": "FeatureCollection", "features": feats}, separators=(",", ":")))
    summary = {
        "places": len(feats),
        "counts": counts,
        "lagoonSurfaceM": round(lagoon, 1),
        "rules": {"farmHighPct": FARM_HIGH * 100, "farmMediumPct": FARM_MED * 100, "farmRadiusM": FARM_RADIUS_M, "lowLyingM": LOW_M},
        "sources": ["OpenStreetMap buildings and settlements", "JRC Global Surface Water 1984-2021", "Copernicus GLO-30 DEM", "ESA WorldCover 2021"],
    }
    (WEB_DATA / "water-risk.json").write_text(json.dumps(summary, indent=1))
    return summary
