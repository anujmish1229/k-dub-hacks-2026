"""Everything a new watched wetland needs besides the radar, from light global sources:

  uv run python run.py site-base    # OSM outline, water and rivers (Overpass) + ground height (AWS terrain tiles)
  uv run python run.py site-model   # after `history`: how often each cell held water (OPERA months) + a summary

Writes into the site's web folder:
  osm-refuge.geojson, osm-water.geojson, osm-rivers.geojson
  model/meta.json, model/elevation.bin (uint16 decimetres), model/occurrence.bin (uint8, % of months wet)
  summary.json
"""

from __future__ import annotations

import io
import json
import logging
import time

import numpy as np
import requests
from PIL import Image
from shapely.geometry import LineString, Polygon, box, mapping, shape
from shapely.ops import polygonize, unary_union

from .config import BBOX, CUSTOM, RES, SITE, WEB_DATA
from .net import DataUnavailable, record_failure
from .output import write_bytes, write_json, write_text

log = logging.getLogger(__name__)

# the main Overpass server is often overloaded; two public mirrors take turns with it
OVERPASS = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter", "https://overpass.private.coffee/api/interpreter"]
UA = {"User-Agent": "townlens-pipeline (hackathon wetland monitor)"}
TERRARIUM = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"
# JRC Global Surface Water 1984-2021 occurrence, the same tiles the web app reads (web/src/lib/tilegrid.ts)
JRC_TILES = "https://storage.googleapis.com/global-surface-water/tiles2021/occurrence/{z}/{x}/{y}.png"


def _overpass(q: str) -> dict:
    for attempt in range(9):
        url = OVERPASS[attempt % len(OVERPASS)]
        try:
            r = requests.post(url, data={"data": q}, headers=UA, timeout=180)
            if r.status_code == 429 or r.status_code >= 500:
                raise requests.HTTPError(r.status_code)
            r.raise_for_status()
            return r.json()
        except (requests.RequestException, ValueError) as e:  # rate limits, venue Wi-Fi, a truncated JSON answer
            log.warning("  overpass retry %d via %s (%s)", attempt + 1, url.split("/")[2], type(e).__name__)
            time.sleep(10 + 5 * attempt)
    raise RuntimeError("Overpass did not answer")


def _lines(el: dict) -> list[LineString]:
    if el["type"] == "way" and "geometry" in el:
        return [LineString([(p["lon"], p["lat"]) for p in el["geometry"]])]
    if el["type"] == "relation":
        return [LineString([(p["lon"], p["lat"]) for p in m["geometry"]]) for m in el.get("members", []) if m.get("geometry") and m.get("role", "outer") in ("outer", "")]
    return []


def _polygons(el: dict):
    """A closed way or a multipolygon relation as shapely polygons (outer rings only, holes dropped)."""
    lines = [ln for ln in _lines(el) if len(ln.coords) >= 2]
    if not lines:
        return []
    if el["type"] == "way":
        c = list(lines[0].coords)
        return [Polygon(c)] if len(c) >= 4 and c[0] == c[-1] else []
    noded = unary_union(lines)  # one LineString when a relation has a single closed member
    parts = list(noded.geoms) if hasattr(noded, "geoms") else [noded]
    return [p for p in polygonize(parts) if p.is_valid and p.area > 0]


def _write(name: str, geoms, props_list=None):
    feats = [{"type": "Feature", "properties": (props_list[i] if props_list else {}), "geometry": mapping(g)} for i, g in enumerate(geoms) if not g.is_empty]
    write_json(WEB_DATA / name, {"type": "FeatureCollection", "features": feats})
    return len(feats)


def osm() -> dict:
    w, s, e, n = BBOX
    clip = box(w, s, e, n)
    tol = RES / 2
    out = {}
    o = SITE.get("osm")
    if o:
        data = _overpass(f"[out:json][timeout:120];{o['type']}({o['id']});out geom;")
        polys = [p for el in data["elements"] for p in _polygons(el)]
        if polys:
            outline = unary_union(polys).simplify(tol)
            out["refuge"] = _write("osm-refuge.geojson", [outline], [{"name": SITE.get("place", SITE["name"])}])
    bb = f"{s},{w},{n},{e}"
    water = _overpass(f'[out:json][timeout:180];(way["natural"="water"]({bb});relation["natural"="water"]({bb}););out geom;')
    polys = [p.intersection(clip) for el in water["elements"] for p in _polygons(el)]
    polys = [p.simplify(tol) for p in polys if not p.is_empty and p.area > (RES * RES * 4)]
    out["water"] = _write("osm-water.geojson", polys)
    rivers = _overpass(f'[out:json][timeout:180];way["waterway"~"^(river|canal)$"]({bb});out geom;')
    lines = [ln.intersection(clip).simplify(tol) for el in rivers["elements"] for ln in _lines(el)]
    out["rivers"] = _write("osm-rivers.geojson", [ln for ln in lines if not ln.is_empty])
    return out


def _tile_xy(lon: float, lat: float, z: int):
    n = 2**z
    x = (lon + 180) / 360 * n
    y = (1 - np.arcsinh(np.tan(np.radians(lat))) / np.pi) / 2 * n  # works on scalars and grids
    return x, y


def _sample_tiles(url: str, z: int, decode, missing=np.nan) -> np.ndarray:
    """Sample a slippy-map tile set onto the site grid (nearest pixel). `decode` turns an RGBA tile into values;
    a tile that does not exist (404: JRC has no tile where there was never water) fills with `missing`."""
    w, s, e, n = BBOX
    cols = int(round((e - w) / RES))
    rows = int(round((n - s) / RES))
    x0, y0 = _tile_xy(w, n, z)
    x1, y1 = _tile_xy(e, s, z)
    tiles = {}
    for tx in range(int(x0), int(x1) + 1):
        for ty in range(int(y0), int(y1) + 1):
            for attempt in range(3):
                try:
                    r = requests.get(url.format(z=z, x=tx, y=ty), headers=UA, timeout=60)
                    if r.status_code == 404:
                        break
                    r.raise_for_status()
                    tiles[(tx, ty)] = decode(np.asarray(Image.open(io.BytesIO(r.content)).convert("RGBA"), dtype=np.float64))
                    break
                except (requests.RequestException, OSError) as ex:  # OSError: PIL's UnidentifiedImageError
                    if attempt == 2:
                        # the cells stay `missing`; recorded so run.py exits 3 instead of reporting a clean run
                        record_failure(f"tile {z}/{tx}/{ty}", ex)
                        break
                    log.warning("  tile %d,%d retry (%s)", tx, ty, type(ex).__name__)
                    time.sleep(5)
    lon = w + (np.arange(cols) + 0.5) * RES
    lat = n - (np.arange(rows) + 0.5) * RES
    gx, gy = _tile_xy(lon[None, :], lat[:, None], z)
    gx = np.broadcast_to(gx, (rows, cols))
    gy = np.broadcast_to(gy, (rows, cols))
    out = np.full((rows, cols), missing, dtype=np.float64)
    for (tx, ty), a in tiles.items():
        sel = (gx >= tx) & (gx < tx + 1) & (gy >= ty) & (gy < ty + 1)
        px = np.clip(((gx[sel] - tx) * 256).astype(int), 0, 255)
        py = np.clip(((gy[sel] - ty) * 256).astype(int), 0, 255)
        out[sel] = a[py, px]
    return out


def jrc_occurrence(z: int = 12) -> np.ndarray:
    """Share of 1984-2021 with water, 0-100, from the JRC colour ramp: transparent = never; red to blue = rarely to always."""

    def decode(a):
        r, b, alpha = a[..., 0], a[..., 2], a[..., 3]
        return np.where(alpha == 0, 0, np.round(b / np.maximum(1, r + b) * 100))

    return _sample_tiles(JRC_TILES, z, decode, missing=0).astype(np.uint8)


def terrain(z: int = 12) -> dict:
    """Ground height on the site grid from the AWS Terrain Tiles (terrarium encoding, SRTM and others)."""
    w, s, e, n = BBOX
    cols = int(round((e - w) / RES))
    rows = int(round((n - s) / RES))
    elev = _sample_tiles(TERRARIUM, z, lambda a: a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768)
    if not np.isfinite(elev).any():
        raise DataUnavailable("no terrain tile could be read for this box")
    elev = np.where(np.isfinite(elev), elev, np.nanmedian(elev))
    write_bytes(WEB_DATA / "model" / "elevation.bin", np.clip(np.round(elev * 10), 0, 65535).astype("<u2").tobytes())
    meta = {
        "width": cols,
        "height": rows,
        "bounds": [w, s, e, n],
        "cellDeg": RES,
        "elevationScale": 0.1,
        # 1st and 99th percentiles: the tiles carry sea-floor depths and the odd bad pixel
        "minM": round(float(max(0.0, np.percentile(elev, 1))), 1),
        "maxM": round(float(np.percentile(elev, 99)), 1),
        "lagoonSurfaceM": round(float(np.percentile(elev, 5)), 2),  # refined by site-model from the water history
        "maxEstimatedDepthM": 3.0,
        "sources": ["AWS Terrain Tiles (SRTM and others)", "JRC Global Surface Water 1984-2021" if CUSTOM else "NASA OPERA DSWx-S1 monthly water"],
    }
    write_json(WEB_DATA / "model" / "meta.json", meta, indent=1)
    return {"grid": [cols, rows], "minM": meta["minM"], "maxM": meta["maxM"]}


def run_base() -> dict:
    WEB_DATA.mkdir(parents=True, exist_ok=True)
    if CUSTOM:
        # a drawn area: serve.py already wrote its outline (the lasso); Overpass is too slow to wait for here.
        # Its water history is JRC 1984-2021, which also makes "how often wet" far longer than a few OPERA months.
        for name in ("osm-water.geojson", "osm-rivers.geojson"):
            if not (WEB_DATA / name).exists():
                write_text(WEB_DATA / name, '{"type":"FeatureCollection","features":[]}')
        t = terrain()
        write_bytes(WEB_DATA / "model" / "occurrence.bin", jrc_occurrence().tobytes())
        return {"terrain": t, "occurrence": "JRC 1984-2021"}
    try:
        outlines = osm()
    except RuntimeError as e:  # keep going without outlines: the site then counts its whole box
        log.warning("  OSM skipped: %s", e)
        outlines = {"skipped": str(e)}
    return {"osm": outlines, "terrain": terrain()}


def run_model() -> dict:
    """How often each cell held water across the monthly OPERA maps, plus the site summary."""
    from .grid import AREA, inside

    refuge = inside()

    hist = json.loads((WEB_DATA / "history.json").read_text())
    meta_path = WEB_DATA / "model" / "meta.json"
    meta = json.loads(meta_path.read_text())
    rows, cols = meta["height"], meta["width"]
    months = max(1, len(hist["frames"]))
    if CUSTOM:
        # written by run_base from JRC: 38 years beat the handful of OPERA months a drawn area gets
        occ = np.frombuffer((WEB_DATA / "model" / "occurrence.bin").read_bytes(), dtype=np.uint8).reshape(rows, cols)
    else:
        count = np.zeros((rows, cols), np.uint16)
        for f in hist["frames"]:
            a = np.asarray(Image.open(WEB_DATA / "history" / f"{f['month']}.png"))
            count += a[..., 3] > 0
        occ = np.round(count / months * 100).astype(np.uint8)
        write_bytes(WEB_DATA / "model" / "occurrence.bin", occ.tobytes())
    elev = np.frombuffer((WEB_DATA / "model" / "elevation.bin").read_bytes(), dtype="<u2").reshape(rows, cols) * 0.1
    wet = occ >= 75 if (occ >= 75).any() else occ >= 50
    if wet.any():
        meta["lagoonSurfaceM"] = round(float(np.median(elev[wet])), 2)
    write_json(meta_path, meta, indent=1)
    area = (refuge * AREA[:, None]).sum()
    summary = {
        "name": SITE["name"],
        "refugeHa": round(float(area)),
        "everWetHa": round(float(((occ > 0) & refuge).astype(float).__mul__(AREA[:, None]).sum())),
        "mostlyWetHa": round(float(((occ >= 75) & refuge).astype(float).__mul__(AREA[:, None]).sum())),
        "elevation": {"minM": meta["minM"], "maxM": meta["maxM"]},
        "months": months,
        "firstMonth": hist["frames"][0]["month"] if hist["frames"] else None,
        "lastMonth": hist["frames"][-1]["month"] if hist["frames"] else None,
        "historySource": "JRC Global Surface Water 1984-2021" if CUSTOM else "NASA OPERA DSWx-S1 monthly maps",
        "everWetSpan": "1984–2021" if CUSTOM else f"{hist['frames'][0]['month'][:4]}–{hist['frames'][-1]['month'][:4]}" if hist["frames"] else "",
    }
    from .config import WEB_PASSES

    measured = [p for p in (json.loads(WEB_PASSES.read_text()) if WEB_PASSES.exists() else []) if p.get("measured")]
    if measured:
        last = measured[-1]
        m = last["measured"]
        summary["latest"] = {"date": last["date"], "openWaterHa": m["openWaterHa"], "vegWaterHa": m["vegWaterHa"], "pctOpenVsNormal": m["pctOpenVsNormal"]}
    write_json(WEB_DATA / "summary.json", summary, indent=1, ensure_ascii=False)
    return summary


__all__ = ["run_base", "run_model", "shape"]
