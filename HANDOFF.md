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
uv run python run.py passes --missing --skip-normal   # only passes the app has no measurement for (after Wi-Fi drops)
uv run python run.py history      # NEEDS EARTHDATA LOGIN: time machine, one OPERA water map per month since Aug 2024
uv run pytest -q                  # classifier + offline pass tests (4 pass)
```

`pipeline/cache/` is gitignored. To rebuild it from scratch:
- JRC tiles: `https://storage.googleapis.com/global-surface-water/downloads2021/{occurrence,seasonality}/{layer}_90W_20Nv1_4_2021.tif` saved as `cache/jrc_{layer}_90W_20N.tif`.
- FABDEM tile: extract `N10W085_FABDEM_V1-2.tif` from `https://data.bris.ac.uk/datasets/s5hqmjcdj8yo2ibzi9b4ew3sn/N10W090-N20W080_FABDEM_V1-2.zip` with `remotezip` (only fetches that file, 27 MB).
- OSM homes: Overpass query for `building`, `place`, water points in bbox `10.79,-84.85,10.97,-84.69`, saved as `cache/osm_homes.json` (`out center;`).
- `discover` regenerates `cache/discover.json`.

## What is real vs sample (important for judges, and labelled in the UI)

**Real data now:** OSM geometry (lagoon, rivers, refuge, roads, buildings); Esri satellite imagery; the 25 NISAR pass dates/IDs (Jun 21 to Nov 24 2026, tracks 105A and 170D) from NASA CMR; JRC history (refuge: 1,052 ha ever wet, 17 ha permanent, 722 ha seasonal); FABDEM ground (34 to 56 m in the refuge, lagoon surface ~35 m); ESA WorldCover (refuge: 6,524 ha forest, 3,101 ha grass, 332 ha herbaceous wetland, 203 ha open water, 8 ha crop); drinking-water risk (261 places: 6 high, 15 medium, 240 low); lasso area stats; 3D model terrain.

**Measured (27 Nov night):** all 25 NISAR passes (`measured` blocks in `web/src/data/passes.json`, overlays in `web/public/data/passes/`), each compared with the OPERA monthly normal; latest pass Nov 24: 295 ha open water + 72 ha under vegetation, **−53% vs normal for November** (479 to 684 ha). Every pass with an OPERA map within 3 days that sees 30%+ of the refuge has an agreement score: F1 0.68 to 0.89. The time machine has 26 monthly OPERA maps (Aug 2024 to Nov 2026; Jul and Aug 2026 had no clear map): about 20 to 50 ha of open water every March to May, 500 to 1,100 ha in the wet months, Nov 2026 314 ha (−50%).

**Still sample (labelled "Example, not a real finding" in the record card, the drainage panel and the report):** the two "possible drainage" flags PD-01 and PD-02, and the clouds and radar-dot textures. Next step 4 below replaces the flags with a detector.

**Estimates (labelled):** the lagoon bed in 3D (deeper where JRC saw water more often, max 3 m per SINAC); the 3D "water level" slider is a simulation, not a forecast.

## The app (web/)

- `/` landing page (`src/Landing.tsx`, copy in `src/landing-copy.ts`): numbers-led hero with the real JRC figures and a live lens, then problem, why now, how it works, SDG, who it's for, open data. Aimed at judges; opens in English (see i18n below).
- `/mapa` map app (`src/App.tsx`), desktop and phone layouts (phone: bottom tabs Estado, Mapa, Reportar, Alertas; installable PWA, `public/manifest.webmanifest`, `public/sw.js`).
  - Views: **Lente** (cloud layer, x-ray lens reveals the water result in dot style), **Resultado**, **Radar** (1-bit dither), **Histórico** (JRC), **3D**.
  - Left: record card (`components/Acta.tsx`). Right: pass strip (`components/PassStrip.tsx`) or tool panel.
  - Toolbar: Generar informe (printable report with **Copy link**, drawn areas and simulation results, `ReportDoc` in `components/Panels.tsx`), Seleccionar área (lasso + compare, `components/AreaPanel.tsx`, `lib/area.ts`; now also water inside the area on the selected NISAR pass and a month-by-month OPERA sparkline, `lib/frames.ts`), **Simular** (`components/SimPanel.tsx`, `lib/sim.ts`), Posible drenaje, Agua potable (`components/DrinkPanel.tsx` + risk layer), ¿Cómo lo sabemos? (I to VII steps, `data/steps.ts`), Para residentes (AI summary + ask box).
  - **Simular** (added 27 Nov night), Pathfinder grammar (one big number, event timeline, profile strip, Method / Reliability / Check): "Where does water go?" is a least-effort route over the DEM from any clicked point to water JRC sees in 50%+ of years (Dijkstra, each metre of climb costs ~1 km, `flowPath`). "What if a canal is dug?" rasterises a drawn line, sets the bed at its lowest ground minus a depth slider, and marks wetland (JRC occurrence > 0) above the bed and connected to the canal within a reach slider (`canalImpact`), hatched ochre, with the Ley 7554 art. 45 note. Both say "simplified, not a hydrological model". There is deliberately no "best way to drain" optimiser.
  - **Time machine** (`components/TimePanel.tsx`, opened from the pass strip's "Open the time machine" button; on phone it sits in the Estado stack): source "Monthly since 2024" (`public/data/history.json` + `public/data/history/YYYY-MM.png`, one OPERA DSWx-S1 map per month) or "Radar passes 2026" (the NISAR overlays). Big number = open water vs the month's normal, a bar per frame, play/step/slider, and three map views: Water, Change (new water blue, lost water ochre hatch, hectares of each) and How often (dot density in four steps, the heat map). The last three outlined bars are the **outlook**.
  - **Outlook** (`outlook()` in `lib/frames.ts`): OPERA monthly normal for the next three months, shifted by today's OPERA difference from normal carried at 70 / 45 / 25%. Labelled "an outlook, not a weather forecast". Like-with-like: both sides are OPERA open water.
  - **Shareable link** (`lib/share.ts`): the view lives in the URL hash (`/mapa#p=<pass id>&v=…&t=…&a=lon,lat;…&f=…&c=…&s=months&m=YYYY-MM&w=change`), so a static host can serve it. The report's Copy link button (Web Share on phones) and the link printed at the bottom of the report use it.
  - Map: `map/LensMap.tsx` (two synced MapLibre maps: analysis underneath, photo+clouds on top with a CSS mask for the lens; drawing, overlays, hover cards).
  - 3D: `model/Terrain3D.tsx` (three.js: sections, satellite-photo or land-cover skin, translucent animated water, water-level slider, clipping-plane cross-section with strata face, Sky env lighting, GTAO, bloom, SMAA) and `model/ModelPanel.tsx`.
- i18n: `src/i18n.ts` (ES/EN, saved choice in localStorage). Since 27 Nov evening both pages **open in English** for every visitor (user's request); the ES button switches and the choice is remembered. Browser-language detection was removed.
- AI: `server/ai.ts` (Spur's OpenAI-compatible API; prompts restricted to the pass's numbers; never states depth or blames anyone), dev route via Vite middleware in `vite.config.ts`, prod via `server/lambda.ts`. Without keys it returns 501 and the UI falls back to labelled template text. Tested end to end against a mock; **not yet tested against Spur's real API**.

## Blockers and next steps (in priority order)

1. ~~Earthdata login~~ **working (27 Nov night).** The user saved `~/.netrc` with a hidden-input prompt (never print it; test with `uv run python -c "from townlens.earthdata import login; login(); print('login ok')"`). The real-file code paths worked first time (HDF5 GCOV paths, OPERA `_B01_WTR.tif`). Things learned on the first real runs:
   - The venue Wi-Fi intermittently fails DNS for `cmr.earthdata.nasa.gov`; `passes` now retries each pass 3 times and `--missing` reprocesses only the passes without a measurement.
   - earthaccess leaves HTTP threads that kept the interpreter alive after the work was written; `run.py` now exits with `os._exit(0)` after flushing.
   - An OPERA map that overlaps under 30% of the refuge is not used as the check (it gave a meaningless F1 of 0 from 1,300 pixels); the next date within 3 days is tried, else the app says "no usable OPERA map within 3 days".
   - OPERA open water is the monthly normal (`cache/normal.json`, Aug 2024 to 2025, 4 to 6 dates a month). Matched NISAR/OPERA open water on the same week: Jun 21 ratio 0.97 (F1 0.89), Nov 17 ratio 1.79 (F1 0.68). Two matches are not enough for a calibration factor, so "vs normal" compares NISAR open water with OPERA's normal directly; revisit when more passes have a check.
2. **Spur AI keys.** Put `SPUR_API_BASE`, `SPUR_API_KEY`, `SPUR_MODEL` in `web/.env.local` (template `web/.env.example`), restart `npm run dev`. Models mentioned at the event: Hari, GLM 5.3, DeepSeek V4 Flash.
3. ~~Time machine~~ built (see the app section). Note: OPERA DSWx-S1 over this area starts **Aug 2024**, so the 2024 El Niño dry season is not in it; the copy that said "2023 to 2025" and "including the 2024 El Niño drought" was corrected.
4. **Replace sample drainage flags** with a real "usually wet but dry for N passes" detector once passes are measured.
5. **Hosting.** AWS: S3 + CloudFront or Amplify for `web/dist` (serve `index.html` for unknown paths so `/mapa` works), Lambda + Function URL for the AI route (`web/README.md`). Event AWS mentors can help. Vercel is the fallback.
6. **Resident reports and alerts** are UI only (buttons disabled). Needs a database (DynamoDB or Firebase) and web push.
7. **Submission write-up**: disclose that app code started ~5:40 PM Friday (before the 6 PM kickoff; the rules allow prior code if disclosed) and that SAR-Pulse (`~/Documents/GitHub/nasa-spaceapps-2026`, the user's earlier NASA Space Apps project) was used as inspiration only, no code reused. Rehearse the demo and record a backup video.

The user's full idea list (SDG 6, lasso, area water info, prediction, water-level slider, compare areas, shareable report, carve/reroute simulation, heat maps, drinking-water map, time machine) is now all in the app; the prediction is the labelled outlook and the carve tool shows impact rather than planning drainage.

## Design rules to keep (see DESIGN.md)

- Pathfinder-inspired dark world (user-pinned reference: pathfinder-sigma-six.vercel.app) with Inklit's hairline discipline: pure black ground, `#0c0c0c` panels with 1px hairlines, no shadows or decorative blur, EB Garamond (italic titles) + IBM Plex Mono for data, one bone primary button per region.
- **Colour is evidence only:** water blue `#2f8ad6`, under-vegetation `#7fb0ff`, drier/drainage ochre `#d29a4e`, alerts amber `#f5a524` / red `#ef5a5f`. Sample labels are neutral grey, never an evidence colour.
- User asked: **no "·" separators anywhere, "de-AI-ified" copy** (no eyebrow labels, no section numbers, no em-dash prose).
- English by default (user's request); full Spanish behind the ES toggle.
- Honesty rules: every number traces to a source; "possible drainage" always says "requiere verificación en campo" and never names anyone; drinking-water map is a risk map, "only a lab test says water is safe"; depth is never claimed.
- Design reviews: the map's main desktop view and phone Estado tab passed an independent finish review. A second pass (27 Nov evening, at 1024×768 and 1440×900, EN and ES) covered Select area, Possible drainage, Drinking water, How do we know, For residents, 3D, the report, the landing page and the phone layout, and fixed: (1) below 1280px the toolbar overflowed and clicking a tool slid the whole UI 28px left (now right-aligned with compact type below `xl`, footnote wraps, root is `overflow-clip`); (2) MapLibre's zoom and attribution controls showed on top of the 3D panel (map wrapper is now `isolate`); (3) the printed report only said "Sample data" at the bottom (label now sits on the headline figure) and used a hyphen for negative deltas. Known and left: at 1024px the 3D model is partly behind the plates (too little open space; fine at laptop widths), and 768 to 1023px desktop widths are not designed for.

## Useful facts

- Bbox: `-84.85, 10.79, -84.69, 10.97`; lagoon around `-84.78, 10.88`; refuge outline in `web/public/data/osm-refuge.geojson`.
- NISAR collections: validated `C3622241360-ASF`, provisional `C2854338529-ASF`. OPERA DSWx-S1 `C2949811996-POCLOUD`, DSWx-HLS `C2617126679-POCLOUD` (tiles 16PGS, 16PGT).
- Event: Spur Innovation Center, Waterloo. Teams max 3. Submissions through the participant portal (not Devpost). Track 1 prize $1,000.
