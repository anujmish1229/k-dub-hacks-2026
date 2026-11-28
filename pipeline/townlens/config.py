"""Shared settings for the Town Lens pipeline.

One watched wetland at a time, picked with the TOWNLENS_SITE environment variable (default: cano-negro).
Sites are listed in pipeline/sites.json. Caño Negro keeps its original paths (web/public/data and
web/src/data/passes.json); every other site writes to web/public/data/sites/<slug>/ and cache/<slug>/.

Areas a visitor draws anywhere in the Americas ("Measure with NISAR", served by serve.py) are sites too, with
slugs "area-<hash>". Their definition and every file they produce live in cache/areas/<slug>/ (site.json, cache/,
web/), never in the repo; serve.py serves web/ at /data/sites/<slug>/.
"""
import json
import os
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT.parent / "web"

SITES = json.loads((ROOT / "sites.json").read_text())
AREAS = ROOT / "cache" / "areas"
SITE_SLUG = os.getenv("TOWNLENS_SITE", "cano-negro")
CUSTOM = SITE_SLUG.startswith("area-")
if CUSTOM:
    _def = AREAS / SITE_SLUG / "site.json"
    if not _def.exists():
        raise SystemExit(f"No drawn area {SITE_SLUG!r} (expected {_def})")
    SITE = json.loads(_def.read_text())
else:
    SITE = next((s for s in SITES if s["slug"] == SITE_SLUG), None)
if SITE is None:
    raise SystemExit(f"Unknown TOWNLENS_SITE {SITE_SLUG!r}; sites: {', '.join(s['slug'] for s in SITES)}")

FLAGSHIP = SITE_SLUG == "cano-negro"
if CUSTOM:
    CACHE = AREAS / SITE_SLUG / "cache"
    WEB_DATA = AREAS / SITE_SLUG / "web"
else:
    CACHE = ROOT / "cache" if FLAGSHIP else ROOT / "cache" / SITE_SLUG
    WEB_DATA = WEB / "public" / "data" if FLAGSHIP else WEB / "public" / "data" / "sites" / SITE_SLUG
WEB_PASSES = WEB / "src" / "data" / "passes.json" if FLAGSHIP else WEB_DATA / "passes.json"

BBOX = tuple(SITE["bbox"])  # west, south, east, north
# grid cell: ~22 m for small sites; coarser for big ones so no map is more than ~900 cells across
RES = SITE.get("res") or max(0.0002, round(max(BBOX[2] - BBOX[0], BBOX[3] - BBOX[1]) / 900, 5))
# a small box at the heart of the site: NISAR frames that cover it cover the site
_cx, _cy = SITE["center"]
FOCUS = SITE.get("focus") or f"{_cx - 0.02:.4f},{_cy - 0.015:.4f},{_cx + 0.02:.4f},{_cy + 0.015:.4f}"
REFUGE_GEOJSON = WEB_DATA / "osm-refuge.geojson"
# how the web app addresses this site's files
URL_BASE = "/data" if FLAGSHIP else f"/data/sites/{SITE_SLUG}"

# NISAR L2 GCOV collections (NASA CMR concept ids)
NISAR_VALIDATED = "C3622241360-ASF"
NISAR_PROVISIONAL = "C2854338529-ASF"
# OPERA surface-water collections (independent check)
OPERA_DSWX_S1 = "C2949811996-POCLOUD"
OPERA_DSWX_HLS = "C2617126679-POCLOUD"

CMR = "https://cmr.earthdata.nasa.gov/search/granules.json"
