# Town Lens: handoff

Where the project stands, how to run it, and what to do next. Written 27 Nov 2026, evening (hacking started Fri 6 PM; **submission is due Sun 29 Nov, 3:00 PM ET** per the rules page; aim for 2 PM).

## The project in one paragraph

K-Dub Hacks 2026, **Track 1 (UN SDG, sponsor First Sons Solutions)**. Town Lens monitors the **Caño Negro wetland** (Los Chiles, Costa Rica, a SINAC-managed Ramsar refuge). It uses NASA-ISRO **NISAR L-band radar** (sees through cloud and partly under vegetation, every ~6 days) to measure how much water the wetland has vs normal, flags possible drainage, maps drinking-water risk, and turns it into plain-Spanish status, alerts and a report for SINAC. Headline SDG: **6.6 / indicator 6.6.1** (change in extent of water-related ecosystems). Supporting: 6.4, 6.3, 6.b, and 6.1 (drinking-water risk map). Pitch: "Caño Negro is running out of water. Locals send aerial photos to SINAC to prove drainage. Town Lens gives them satellite evidence every 6 days, through clouds and under trees."

Full product definition, sources and demo script: `plan.md`. Product context for design work: `PRODUCT.md`. Design system: `DESIGN.md`.

## Repo map

| Path | What |
|---|---|
| `plan.md` | Current product plan (Caño Negro). Researched problem with sources, SDG fit, competitors, features, limits, demo story |
| `PRODUCT.md`, `DESIGN.md`, `.impeccable/` | Design-workflow files (Impeccable skill): product truth, design system, surface briefs with direction contracts, saved concept roll |
| `web/` | The app (React 18 + TypeScript + Vite 6 + Tailwind v4 + MapLibre 6 + three.js 0.187) |
| `pipeline/` | Python data pipeline (uv, Python 3.11) that writes the app's data files |
| `town-lens-atchafalaya-plan.md`, `town-lens-sentinel1-notes.md`, `townboard-track4-plan.md` | Earlier, superseded plans (kept for reference) |

## Running it

```bash
# app
cd web && npm install && npm run dev          # http://localhost:5173  ("/" landing, "/mapa" app)
npm run build                                  # static site in web/dist
npm run build:lambda                           # AI route as an AWS Lambda (web/dist-lambda/index.mjs)

# pipeline
cd pipeline && uv sync
uv run python run.py jrc          # public: JRC 1984-2021 water history
uv run python run.py terrain      # public: FABDEM ground + ESA WorldCover (needs cache/N10W085_FABDEM_V1-2.tif, see below)
uv run python run.py water-risk   # public: drinking-water risk at OSM buildings (needs cache/osm_homes.json)
uv run python run.py model3d      # public: grids for the 3D model
uv run python run.py discover     # public: NASA CMR list of NISAR + OPERA granules
uv run python run.py passes       # NEEDS EARTHDATA LOGIN: real NISAR water maps + OPERA check + monthly normal
uv run pytest -q                  # classifier + offline pass tests (4 pass)
```

`pipeline/cache/` is gitignored. To rebuild it from scratch:
- JRC tiles: `https://storage.googleapis.com/global-surface-water/downloads2021/{occurrence,seasonality}/{layer}_90W_20Nv1_4_2021.tif` saved as `cache/jrc_{layer}_90W_20N.tif`.
- FABDEM tile: extract `N10W085_FABDEM_V1-2.tif` from `https://data.bris.ac.uk/datasets/s5hqmjcdj8yo2ibzi9b4ew3sn/N10W090-N20W080_FABDEM_V1-2.zip` with `remotezip` (only fetches that file, 27 MB).
- OSM homes: Overpass query for `building`, `place`, water points in bbox `10.79,-84.85,10.97,-84.69`, saved as `cache/osm_homes.json` (`out center;`).
- `discover` regenerates `cache/discover.json`.

## What is real vs sample (important for judges, and labelled in the UI)

**Real data now:** OSM geometry (lagoon, rivers, refuge, roads, buildings); Esri satellite imagery; the 25 NISAR pass dates/IDs (Jun 21 to Nov 24 2026, tracks 105A and 170D) from NASA CMR; JRC history (refuge: 1,052 ha ever wet, 17 ha permanent, 722 ha seasonal); FABDEM ground (34 to 56 m in the refuge, lagoon surface ~35 m); ESA WorldCover (refuge: 6,524 ha forest, 3,101 ha grass, 332 ha herbaceous wetland, 203 ha open water, 8 ha crop); drinking-water risk (261 places: 6 high, 15 medium, 240 low); lasso area stats; 3D model terrain.

**Sample until `run.py passes` succeeds:** per-pass water areas, "−15% vs normal", the normal range, the two "possible drainage" flags (PD-01, PD-02), the clouds and radar-dot textures. The app shows "Datos de ejemplo" next to them. When the pipeline writes a `measured` block into `web/src/data/passes.json`, the app switches automatically (`figures()` in `web/src/data/index.ts`).

**Estimates (labelled):** the lagoon bed in 3D (deeper where JRC saw water more often, max 3 m per SINAC); the 3D "water level" slider is a simulation, not a forecast.

## The app (web/)

- `/` landing page (`src/Landing.tsx`, copy in `src/landing-copy.ts`): numbers-led hero with the real JRC figures and a live lens, then problem, why now, how it works, SDG, who it's for, open data. Aimed at judges; language follows the browser.
- `/mapa` map app (`src/App.tsx`), desktop and phone layouts (phone: bottom tabs Estado, Mapa, Reportar, Alertas; installable PWA, `public/manifest.webmanifest`, `public/sw.js`).
  - Views: **Lente** (cloud layer, x-ray lens reveals the water result in dot style), **Resultado**, **Radar** (1-bit dither), **Histórico** (JRC), **3D**.
  - Left: record card (`components/Acta.tsx`). Right: pass strip (`components/PassStrip.tsx`) or tool panel.
  - Toolbar: Generar informe (printable report, `ReportDoc` in `components/Panels.tsx`), Seleccionar área (lasso + compare, `components/AreaPanel.tsx`, `lib/area.ts`), Posible drenaje, Agua potable (`components/DrinkPanel.tsx` + risk layer), ¿Cómo lo sabemos? (I to VII steps, `data/steps.ts`), Para residentes (AI summary + ask box).
  - Map: `map/LensMap.tsx` (two synced MapLibre maps: analysis underneath, photo+clouds on top with a CSS mask for the lens; drawing, overlays, hover cards).
  - 3D: `model/Terrain3D.tsx` (three.js: sections, satellite-photo or land-cover skin, translucent animated water, water-level slider, clipping-plane cross-section with strata face, Sky env lighting, GTAO, bloom, SMAA) and `model/ModelPanel.tsx`.
- i18n: `src/i18n.ts` (ES/EN, saved choice in localStorage).
- AI: `server/ai.ts` (Spur's OpenAI-compatible API; prompts restricted to the pass's numbers; never states depth or blames anyone), dev route via Vite middleware in `vite.config.ts`, prod via `server/lambda.ts`. Without keys it returns 501 and the UI falls back to labelled template text. Tested end to end against a mock; **not yet tested against Spur's real API**.

## Blockers and next steps (in priority order)

1. **Earthdata login (blocks all real radar numbers).** The user registered, but `~/.netrc` is malformed: the line is missing the word `password`. The correct format is
   `machine urs.earthdata.nasa.gov login USERNAME password PASSWORD` (chmod 600).
   **Security note:** while diagnosing, an assistant script accidentally printed the user's Earthdata password into the session log. The user was asked to **change their Earthdata password**, then rewrite `~/.netrc`. Never print `.netrc` contents; test with `uv run python -c "from townlens.earthdata import login; login(); print('login ok')"` only.
   Then: `uv run python run.py passes --last 2 --skip-normal` (smoke test), then `uv run python run.py passes` (all passes; first run builds the OPERA monthly normal, a few minutes). First downloads may require clicking "Authorize" for ASF / PO.DAAC on the Earthdata site. Code paths in `townlens/passes.py` and `townlens/opera.py` are written and tested offline but **have never run on real files**: expect to debug HDF5 paths (`/science/LSAR/GCOV/grids/frequencyA/{HHHH,HVHV,xCoordinates,yCoordinates,projection}`), the OPERA `_B01_WTR.tif` suffix, and calibration differences between product versions P05023 and P05036 (compare same-track pairs only).
2. **Spur AI keys.** Put `SPUR_API_BASE`, `SPUR_API_KEY`, `SPUR_MODEL` in `web/.env.local` (template `web/.env.example`), restart `npm run dev`. Models mentioned at the event: Hari, GLM 5.3, DeepSeek V4 Flash.
3. **Time machine** (user's top wished feature, needs #1): slider through NISAR passes (Jun to Nov 2026) and OPERA DSWx history (2023 onward, includes the 2024 El Niño dry season) to watch the lagoon grow and shrink.
4. **Replace sample drainage flags** with a real "usually wet but dry for N passes" detector once passes are measured.
5. **Hosting.** AWS: S3 + CloudFront or Amplify for `web/dist` (serve `index.html` for unknown paths so `/mapa` works), Lambda + Function URL for the AI route (`web/README.md`). Event AWS mentors can help. Vercel is the fallback.
6. **Resident reports and alerts** are UI only (buttons disabled). Needs a database (DynamoDB or Firebase) and web push.
7. **Submission write-up**: disclose that app code started ~5:40 PM Friday (before the 6 PM kickoff; the rules allow prior code if disclosed) and that SAR-Pulse (`~/Documents/GitHub/nasa-spaceapps-2026`, the user's earlier NASA Space Apps project) was used as inspiration only, no code reused. Rehearse the demo and record a backup video.

Lower priority from the user's idea list: shareable report link; a clearly labelled trend line (not a forecast); skip "carve channels / reroute water" (needs a real hydrology model).

## Design rules to keep (see DESIGN.md)

- Pathfinder-inspired dark world (user-pinned reference: pathfinder-sigma-six.vercel.app) with Inklit's hairline discipline: pure black ground, `#0c0c0c` panels with 1px hairlines, no shadows or decorative blur, EB Garamond (italic titles) + IBM Plex Mono for data, one bone primary button per region.
- **Colour is evidence only:** water blue `#2f8ad6`, under-vegetation `#7fb0ff`, drier/drainage ochre `#d29a4e`, alerts amber `#f5a524` / red `#ef5a5f`. Sample labels are neutral grey, never an evidence colour.
- User asked: **no "·" separators anywhere, "de-AI-ified" copy** (no eyebrow labels, no section numbers, no em-dash prose).
- Spanish first for residents; landing follows the browser language.
- Honesty rules: every number traces to a source; "possible drainage" always says "requiere verificación en campo" and never names anyone; drinking-water map is a risk map, "only a lab test says water is safe"; depth is never claimed.
- Design reviews: the map's main desktop view and phone Estado tab passed an independent finish review; other states (other tabs, 3D, drinking water, lasso, landing) were not formally reviewed.

## Useful facts

- Bbox: `-84.85, 10.79, -84.69, 10.97`; lagoon around `-84.78, 10.88`; refuge outline in `web/public/data/osm-refuge.geojson`.
- NISAR collections: validated `C3622241360-ASF`, provisional `C2854338529-ASF`. OPERA DSWx-S1 `C2949811996-POCLOUD`, DSWx-HLS `C2617126679-POCLOUD` (tiles 16PGS, 16PGT).
- Event: Spur Innovation Center, Waterloo. Teams max 3. Submissions through the participant portal (not Devpost). Track 1 prize $1,000.
