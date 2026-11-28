# Town Lens pipeline

Turns NASA radar passes over Caño Negro into the files the web app reads.

```bash
cd pipeline
uv sync
uv run python run.py jrc          # long-term water baseline (public, no login)
uv run python run.py terrain      # elevation + land cover (public, no login)
uv run python run.py water-risk   # drinking-water risk factors at homes (after jrc + terrain)
uv run python run.py model3d      # grids for the 3D model (after jrc + terrain)
uv run python run.py discover     # NISAR + OPERA granules over Caño Negro (public)
export EARTHDATA_TOKEN=...        # free login at urs.earthdata.nasa.gov, then Generate Token
uv run python run.py passes       # process passes, build the OPERA monthly normal, write results
uv run python run.py history      # time machine: one OPERA water map per month since 2024
```

Add `-v` before the step for debug logging (`run.py -v passes --last 4`). Logs go to stderr; a step's
summary is printed as JSON on stdout.

What each step does:

| Step | Data | Output |
|---|---|---|
| `jrc` | JRC Global Surface Water 1984 to 2021 | `web/public/data/jrc-occurrence.png`, `jrc.json` |
| `terrain` | Copernicus GLO-30 DEM (or FABDEM, see below), ESA WorldCover 2021 | `web/public/data/landcover.png`, `terrain.json`, `cache/terrain_grid.npz` |
| `water-risk` | OSM buildings + JRC + DEM + WorldCover | `web/public/data/water-risk.geojson`, `water-risk.json` |
| `model3d` | the `terrain` grid + JRC occurrence | `web/public/data/model/elevation.bin`, `occurrence.bin`, `meta.json` |
| `discover` | NASA CMR search | `cache/discover.json` (NISAR passes, OPERA granules) |
| `passes` | NISAR L2 GCOV (HH, HV), read over HTTPS for the refuge only | `web/public/data/passes/*.png`, a `measured` block in `web/src/data/passes.json` |
| normal (inside `passes`) | OPERA DSWx-S1, 2023 to 2025 | `cache/normal.json`: open-water range per month |
| `history` | OPERA DSWx-S1, the clearest date each month | `web/public/data/history/<YYYY-MM>.png`, `history.json` |
| `hash-inputs` | the hand-fetched files in `cache/` | `inputs.sha256` |

Method: Lee speckle filter, Otsu threshold for open water (clamped to -24 to -14 dB),
bright HH with a large HH minus HV for water under vegetation, small blobs removed,
resampled to a 0.0002° lon/lat grid, hectares counted inside the OSM refuge outline.
Each pass is scored against the nearest OPERA water map (open water only, within 3 days).

`model3d` writes the smoothed ground model as is: over the lagoon that is the water surface. The web
and iOS 3D views draw an estimated bed from it (occurrence / 100 × `maxEstimatedDepthM`, 3 m).

## Inputs fetched by hand

These go in `cache/` (git-ignored) and are checked against `inputs.sha256` by the steps that read them.
A mismatch stops the step; a file with no recorded checksum only warns.

| File | Where it comes from |
|---|---|
| `jrc_occurrence_90W_20N.tif`, `jrc_seasonality_90W_20N.tif` | `https://storage.googleapis.com/global-surface-water/downloads2021/<layer>/<layer>_90W_20Nv1_4_2021.tif` |
| `N10W085_FABDEM_V1-2.tif` (optional) | FABDEM v1.2 (University of Bristol data repository, CC BY-NC-SA): the 10° × 10° zip that holds this tile. Pull out just this tile with `uv sync --group fetch` and `remotezip <zip url> N10W085_FABDEM_V1-2.tif`. Without it `terrain` uses the Copernicus DEM. |
| `osm_homes.json` | OpenStreetMap through the Overpass API: every `building=*` way and `place=*` node in the BBOX, as JSON with way centres. For example, POST `data=[out:json];(way["building"](10.79,-84.85,10.97,-84.69);node["place"](10.79,-84.85,10.97,-84.69););out body center;` to `https://overpass-api.de/api/interpreter`. |

After re-fetching any of them on purpose, run `uv run python run.py hash-inputs` and commit the new
`inputs.sha256`. You can also check by hand with `shasum -a 256 -c inputs.sha256`.

## Exit codes

| Code | Meaning |
|---|---|
| 0 | the step finished and every granule was read |
| 1 | the step failed: missing input, login failed, checksum mismatch, or a bug (traceback in the log) |
| 2 | bad command line |
| 3 | the step finished, but some granules were skipped; the list is in the log |

Network and I/O errors are retried up to 3 times with exponential backoff (5 s, 10 s). A granule that
is missing, or doesn't cover the refuge, is skipped and counted (exit 3). Any other exception is
treated as a bug and stops the run, so it is never mistaken for a flaky connection. All outputs are
written atomically (temporary file, then rename), and JSON with NaN or Infinity is refused instead of
written.

## Development

```bash
uv run pytest -q                  # 30 offline tests (no network, no login)
uv run pytest -q --cov            # with coverage
uv run ruff check . && uv run ruff format --check .
uv run mypy                       # checks townlens/ and run.py
```
