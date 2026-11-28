# Town Lens pipeline

Turns NASA radar passes over Caño Negro into the files the web app reads.

```bash
cd pipeline
uv sync
uv run python run.py jrc        # long-term water baseline (public, no login)
uv run python run.py terrain    # elevation + land cover (public, no login)
uv run python run.py water-risk # drinking-water risk factors at homes (after jrc + terrain)
uv run python run.py discover   # NISAR + OPERA granules over Caño Negro (public)
export EARTHDATA_TOKEN=...      # free login at urs.earthdata.nasa.gov, then Generate Token
uv run python run.py passes     # process passes, build the OPERA monthly normal, write results
uv run pytest -q                # classifier and offline pass tests
```

What each step does:

| Step | Data | Output |
|---|---|---|
| `jrc` | JRC Global Surface Water 1984 to 2021 | `web/public/data/jrc-occurrence.png`, `jrc.json` |
| `terrain` | Copernicus GLO-30 DEM, ESA WorldCover 2021 | `web/public/data/landcover.png`, `terrain.json` |
| `water-risk` | OSM buildings + JRC + Copernicus DEM + WorldCover | `web/public/data/water-risk.geojson`, `water-risk.json` |
| `discover` | NASA CMR search | `cache/discover.json` (25 NISAR passes, OPERA granules) |
| `passes` | NISAR L2 GCOV (HH, HV), read over HTTPS for the refuge only | `web/public/data/passes/*.png`, a `measured` block in `web/src/data/passes.json` |
| normal (inside `passes`) | OPERA DSWx-S1, 2023 to 2025 | `cache/normal.json`: open-water range per month |
| `jrc-history` | JRC Global Surface Water yearly classes and monthly history 1984-2021 (open-data GeoTIFFs, window reads) | `web/public/data/jrc-years/*.png`, `jrc-months/*.png`, `jrc-history.json` |
| `turbidity` | Sentinel-2 L2A (Earth Search STAC, public COGs, clear days only), JRC occurrence | `web/public/data/turbidity.json`, `turbidity/*.png`: NDTI water cloudiness per clear date vs the site's own clear-day history (SDG 6.3) |
| `flags` | pass overlays + OPERA monthly maps (`history`) + JRC, all local | `web/public/data/flags.json`: possible drainage, usually wet but dry on 3+ passes in a row on one track, 10 ha+, clearly drier than ground nearby that is normally as wet (rule in `townlens/flags.py`) |

Method: Lee speckle filter, Otsu threshold for open water (clamped to -24 to -14 dB),
bright HH with a large HH minus HV for water under vegetation, small blobs removed,
resampled to a 0.0002° lon/lat grid, hectares counted inside the OSM refuge outline.
Each pass is scored against the nearest OPERA water map (open water only, within 3 days).
