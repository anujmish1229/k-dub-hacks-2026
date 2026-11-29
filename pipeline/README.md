# Town Lens pipeline

Turns NASA radar passes over Caño Negro (and the other watched wetlands in `sites.json`) into the files the web app reads.

```bash
cd pipeline
uv sync
uv run python run.py jrc          # long-term water baseline (public, no login)
uv run python run.py terrain      # elevation + land cover (public, no login)
uv run python run.py water-risk   # drinking-water risk factors at homes (after jrc + terrain)
uv run python run.py model3d      # grids for the 3D model (after jrc + terrain)
uv run python run.py discover     # NISAR + OPERA granules over the site (public)
export EARTHDATA_TOKEN=...        # free login at urs.earthdata.nasa.gov, then Generate Token
uv run python run.py passes       # process passes, build the OPERA monthly normal, write results
uv run python run.py history      # time machine: one OPERA water map per month
uv run python run.py turbidity    # water cloudiness on clear Sentinel-2 days (public)
uv run python run.py flags        # possible drainage (after passes + history)
```

Add `-v` before the step for debug logging (`run.py -v passes --last 4`). Logs go to stderr; a step's
summary is printed as JSON on stdout.

**Other sites:** `TOWNLENS_SITE=<slug>` picks one from `sites.json` (default `cano-negro`); its files go to
`web/public/data/sites/<slug>/` and `cache/<slug>/`. `TOWNLENS_SITE=<slug> ./run-site.sh [passes]` runs
`site-base`, `discover`, `passes`, `history` and `site-model` in order; it stops on a failure and carries on,
with a note, after a step that skipped some items (exit 3).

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
| `history` | OPERA DSWx-S1, the clearest date each month (`--last-months N` keeps the latest N) | `web/public/data/history/<YYYY-MM>.png`, `history.json` |
| `jrc-history` | JRC Global Surface Water yearly classes and monthly history 1984-2021 (open-data GeoTIFFs, window reads) | `web/public/data/jrc-years/*.png`, `jrc-months/*.png`, `jrc-history.json` |
| `turbidity` | Sentinel-2 L2A (Earth Search STAC, public COGs, clear days only), JRC occurrence | `web/public/data/turbidity.json`, `turbidity/*.png`: NDTI water cloudiness per clear date vs the site's own clear-day history (SDG 6.3) |
| `flags` | pass overlays + OPERA monthly maps (`history`) + JRC, all local | `web/public/data/flags.json`: possible drainage, usually wet but dry on 3+ passes in a row on one track, 10 ha+, clearly drier than ground nearby that is normally as wet (rule in `townlens/flags.py`) |
| `site-base` | other sites: OSM outline, water, rivers (Overpass) + AWS terrain tiles | the site's `osm-*.geojson`, `model/elevation.bin`, `model/meta.json` |
| `site-model` | other sites, after `history`: how often each cell held water | the site's `model/occurrence.bin`, `summary.json` |
| `hash-inputs` | the hand-fetched files in the site's `cache/` | `inputs.sha256` (Caño Negro) or `cache/<slug>/inputs.sha256` |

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
| 0 | the step finished and every item was read |
| 1 | the step failed: missing input, login failed, checksum mismatch, unknown site, or a bug (traceback in the log) |
| 2 | bad command line |
| 3 | the step finished, but some items (granules, Sentinel-2 dates, terrain tiles) were skipped; the list is in the log |

Network and I/O errors are retried up to 3 times with exponential backoff (5 s, 10 s). An item that
is missing, or doesn't cover the area, is skipped and counted (exit 3). Any other exception is
treated as a bug and stops the run, so it is never mistaken for a flaky connection. All outputs are
written atomically (temporary file, then rename), and JSON with NaN or Infinity is refused instead of
written.

## Measure with NISAR (`serve.py`)

`uv run python serve.py` runs the pipeline on areas a visitor draws in the web app (the Vite dev server
proxies `/api/measure`, `/api/areas` and `/data/sites/area-*` to it). It is a local tool with no login, so it:

- listens on 127.0.0.1 only and refuses a `Host` that is not local (DNS rebinding);
- accepts only `application/json` POSTs under 64 KB, so another website's form can't start a job;
- accepts only rings of 3 to 1,000 finite `[lon, lat]` points inside the Americas, under 0.35° across;
- serves an area's files only from `cache/areas/<slug>/web/`;
- runs `run.py` with fixed arguments (no shell), one job at a time, at most 6 waiting.

Don't expose it to a network: anyone who can reach it can queue jobs that use your Earthdata login.

## Development

```bash
uv run pytest -q                  # offline tests (no network, no login)
uv run pytest -q --cov            # with coverage
uv run ruff check .
uv run mypy                       # checks townlens/, run.py and serve.py
```
