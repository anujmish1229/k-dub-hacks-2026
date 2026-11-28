"""Shared settings for the Town Lens pipeline (Caño Negro, Costa Rica)."""

from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / "cache"
WEB_DATA = ROOT.parent / "web" / "public" / "data"

# lon/lat box around the Caño Negro refuge (OSM refuge outline: -84.833..-84.706, 10.801..10.954), padded
BBOX = (-84.85, 10.79, -84.69, 10.97)  # west, south, east, north
REFUGE_GEOJSON = WEB_DATA / "osm-refuge.geojson"

# NISAR L2 GCOV collections (NASA CMR concept ids)
NISAR_VALIDATED = "C3622241360-ASF"
NISAR_PROVISIONAL = "C2854338529-ASF"
# OPERA surface-water collections (independent check)
OPERA_DSWX_S1 = "C2949811996-POCLOUD"
OPERA_DSWX_HLS = "C2617126679-POCLOUD"

CMR = "https://cmr.earthdata.nasa.gov/search/granules.json"
