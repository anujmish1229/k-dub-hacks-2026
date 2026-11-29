<div align="center">

<img src="web/public/icon.svg" width="72" alt="" />

# Town Lens

**Wetland water, measured through the clouds, in everyone's words.**

NASA-ISRO's new NISAR radar sees Caño Negro, a protected wetland in northern Costa Rica, every 6 days, through
cloud and under trees. Town Lens turns every pass into a checked measurement, says it in plain Spanish to the
people who live there, and gives the agency that protects it a dated, sourced record: UN SDG indicator 6.6.1, for
one community, every 6 days.

[![Live site](https://img.shields.io/badge/live-town--lens.vercel.app-1E5B45?style=flat-square)](https://town-lens.vercel.app)
[![CI](https://img.shields.io/github/actions/workflow/status/anujmish1229/k-dub-hacks-2026/ci.yml?branch=main&label=CI&style=flat-square)](.github/workflows/ci.yml)
[![New NISAR pass](https://img.shields.io/github/actions/workflow/status/anujmish1229/k-dub-hacks-2026/new-pass.yml?label=watching%20for%20new%20passes&style=flat-square)](.github/workflows/new-pass.yml)
[![UN SDG 6.6.1](https://img.shields.io/badge/UN%20SDG-6.6.1-2B6CB0?style=flat-square)](https://unstats.un.org/sdgs/metadata/?Text=&Goal=6&Target=6.6)
[![License: MIT](https://img.shields.io/badge/license-MIT-55605A?style=flat-square)](LICENSE)

[**Live site**](https://town-lens.vercel.app) &nbsp;|&nbsp;
[Residents](https://town-lens.vercel.app/hoy) &nbsp;|&nbsp;
[Technical](https://town-lens.vercel.app/tech) &nbsp;|&nbsp;
[The map](https://town-lens.vercel.app/map/cano-negro) &nbsp;|&nbsp;
[Pitch and demo script](docs/pitch.md)

<sub>Made for K-Dub Hacks 2026, Track 1 (UN Sustainable Development Goals), by Anuj Mishra, Suad Alam and Tamir Saif</sub>

<br />

<img src="docs/media/entry.gif" width="880" alt="The first screen: residents on the left, technical visitors on the right. Choosing a side widens it into that page." />

</div>

---

## Contents

- [The problem](#the-problem)
- [What Town Lens does](#what-town-lens-does)
- [See it](#see-it)
- [How it works](#how-it-works)
- [How it fits the UN goals](#how-it-fits-the-un-goals)
- [What it won't claim](#what-it-wont-claim)
- [Run it](#run-it)
- [Security](#security)
- [Repository layout](#repository-layout)
- [Tech stack](#tech-stack)
- [Data and credits](#data-and-credits)
- [Team](#team)

---

## The problem

- **Caño Negro is drying out.** The refuge's lagoon, about 800 ha in the wet season, nearly empties every dry season
  (SINAC), and some of the land around it is being drained by canals for pineapple and cattle; Costa Rica's
  environmental tribunal has investigated 19 cases (UCR Kioscos Ambientales).
- **The people who live there have had to prove it by plane.** A local association has been sending aerial photos to
  SINAC to show the water shrinking.
- **Normal satellites can't help.** Clouds cover the area most of the year, and much of the water sits under trees and
  floating grass, where optical satellites can't see it.

Sources for every figure: [`docs/plans/plan.md`](docs/plans/plan.md).

## What Town Lens does

**One radar, two audiences, the same numbers.**

| | For residents (`/hoy` and the iPhone app) | For SINAC, municipalities and researchers (`/tech` and `/map`) |
|---|---|---|
| **Asks** | "Can I take the boat out? Will my cattle have water?" | "How much water is there, compared with normal, and can I trust it?" |
| **Gets** | The wetland right now, like a weather app: one sentence, one picture, today's word for each activity, the weather, the season ahead | The pass, the method, the check against NASA OPERA, SDG 6.6.1, the history since 1984, projections, at-risk places, downloadable data |
| **Can** | Listen to it, **ask a question out loud**, save their places, plan their day, report what they see | Build a dated PDF report for SINAC, measure **any wetland in the Americas** they draw |
| **In** | Spanish first, plain words, large text, works offline | English or Spanish, every number with its date and source |

**Today (pass of 24 November 2026):** 295 ha of open water plus 72 ha under vegetation, **−53% against normal for
November** (479–684 ha), down 133 ha since 12 November. 25 NISAR passes measured since 21 June 2026, each checked
against NASA's OPERA water maps (agreement F1 0.68–0.89).

## See it

### For residents

<table>
<tr>
<td width="34%" valign="top"><img src="docs/media/residents-scroll.gif" alt="The residents' Today page on a phone, scrolled top to bottom" /></td>
<td valign="top">

**Today, like a weather app for the wetland.** The condition in one word ("Much lower than usual"), the lagoon
today over its usual extent, the trend, and three readings: the water trend, the person's own activity, the
season ahead. Then what to check before heading out (each card shows that activity's own map, stamped with
today's word), the weather, the water outlook for the next months, and local updates pinned like a village
noticeboard.

**Ask Town Lens.** Tap the microphone and ask in your own words. The answer comes only from today's data (the
satellite view, the activity words, the Open-Meteo forecast), written by Gemini and read aloud in a natural voice.
Without the AI, the residents' guide answers instead, so the button never comes back empty.

<img src="docs/media/ask.gif" width="300" alt="Asking 'Can I take the boat out today?' and getting an answer" />

</td>
</tr>
</table>

<img src="docs/media/residents-today.png" alt="The residents' Today page on a laptop" />

<table>
<tr>
<td width="50%"><img src="docs/media/radar.gif" alt="The water map playing through every satellite view, like a weather radar" /><br /><sub><b>The water map</b>: every real satellite view in a row, played like a weather radar, then the next months from past seasons.</sub></td>
<td width="50%"><img src="docs/media/residents-plan.png" alt="Plan: a short list for the day" /><br /><sub><b>Plan</b>: pick what you're doing today and get a short list built only from today's conditions.</sub></td>
</tr>
</table>

### The iPhone app

<table>
<tr>
<td width="34%" valign="top"><img src="docs/media/ios-today.gif" alt="The iPhone app's Today screen, scrolled top to bottom, then asking a question" /></td>
<td valign="top">

**The same daily guide, native on the phone.** Native SwiftUI, Spanish first, works offline. **Hoy** is the
website's Today page: the sky hero in the wetland's own colour, the condition in a word ("Mucho más baja de lo
normal"), today's water over the usual, and three readings; what to check before heading out, each on its piece of
the satellite photo (the boat route drawn on it) with today's word stamped across it; the weather from Open-Meteo;
the water outlook for the next months; today's word for every activity; how the water has changed; and local
updates pinned like a noticeboard.

**Pregunte.** Tap the microphone and ask out loud. Apple's speech recognition turns it into text on the phone, the
website's Gemini route answers from today's data only, and the answer is read aloud. Offline, the guide answers.

**Escuchar** reads the day aloud in a recorded neural voice that works offline.

</td>
</tr>
</table>

<img src="docs/media/ios-today-strip.png" alt="The iPhone app's Today: the sky hero, what to check, the weather and outlook, and an answer to a spoken question" />

<img src="docs/media/ios-strip.png" alt="The iPhone app: the first-launch choice, the map, reporting what you see, and the lagoon in 3D" />

It opens on a choice between the everyday and the detailed view (changeable in Settings), then **Mapa** (today,
normal and change over the satellite photo, the boat route, the time machine), **Reportar** (a photo and "Está seco"
at the lagoon's edge, compared with the radar at that exact spot: "El satélite también vio esto"), and **En 3D** (the
lagoon filling and emptying across the year, on a table in AR). Home and Lock Screen widget, an alert when a new
pass arrives, and a dated PDF report for SINAC with every field report in it. See [`ios/README.md`](ios/README.md).

### For SINAC, municipalities and researchers

<img src="docs/media/tech-hero.png" alt="The technical page: the radar lens cutting through the cloud over Caño Negro" />

<table>
<tr>
<td width="50%"><img src="docs/media/tech-flow.png" alt="The workflow diagram, with live counts" /><br /><sub><b>From a radar pass to a phone in the village</b>, with the live count at every step. A pass that doesn't agree with NASA OPERA gets no number.</sub></td>
<td width="50%"><img src="docs/media/tech-proof.png" alt="What you can check: a sourced table" /><br /><sub><b>What you can check</b>: every claim with its value and its source.</sub></td>
</tr>
<tr>
<td width="50%"><img src="docs/media/tools.gif" alt="The tools: a dated report, what's at risk, the months ahead, any wetland" /><br /><sub><b>The tools</b>, each previewed from today's data: the report as a printed page, today against normal, the record and its outlook, the wetlands already watched.</sub></td>
<td width="50%"><img src="docs/media/map-pass.png" alt="The map's first screen: the pass, its maps, the numbers" /><br /><sub><b>The pass</b>: the sentence, its three maps, SDG 6.6.1 and the full record of the radar pass.</sub></td>
</tr>
</table>

<img src="docs/media/map-app.png" alt="The full map: record 25, −53%, the passes chart, and the tools" />

<sub><b>The map.</b> The latest pass over the satellite photo, the record for each pass, the time machine (one
map a month since 2024 and the JRC record back to 1984), the future (month-by-month projections under scenarios you
pick), at-risk places with first-look solutions, drinking-water risk at 261 mapped places, a 3D model, and the
report builder.</sub>

<table>
<tr>
<td width="60%"><img src="docs/media/footer.gif" alt="The footer: a globe of the watched wetlands, and the name filled with water to today's level" /></td>
<td valign="top"><sub><b>The footer</b> is a gauge: the letters hold as much water as the lagoon does today (47% of normal), and the globe marks the nine wetlands Town Lens watches across the Americas.</sub></td>
</tr>
</table>

## How it works

```mermaid
flowchart LR
  A["NISAR L-band pass<br/>NASA ASF DAAC, every ~6 days"] --> B["Water map<br/>open water + water under plants"]
  B --> C{"Agrees with<br/>NASA OPERA?"}
  C -- "no" --> X["No number shown"]
  C -- "yes" --> D["Against normal<br/>same month, OPERA since 2024"]
  D --> E["Possible drainage<br/>dry 3 passes where usually wet"]
  D --> F["Residents<br/>/hoy, iPhone, alert"]
  D --> G["SINAC<br/>/tech, map, PDF report"]
  E --> G
  H["GitHub Action, every 6 h<br/>new pass in NASA's catalogue?"] -.-> A
```

1. **Find the passes.** NASA's CMR catalogue lists every NISAR L2 GCOV granule over the site (`run.py discover`).
2. **Map the water.** For each pass, read only the refuge's pixels over HTTPS; Lee speckle filter; Otsu threshold
   for open water (clamped to −24 to −14 dB); bright HH with a large HH−HV difference for water under vegetation;
   small blobs removed; hectares counted inside the OpenStreetMap refuge outline.
3. **Check it.** Compare with the nearest NASA OPERA DSWx-S1 water map within 3 days. Where they disagree, the site
   shows no number at all.
4. **Compare with normal.** The open-water range for the same month from OPERA's monthly maps since 2024; the long
   record from JRC Global Surface Water (1984–2021).
5. **Flag what needs a look.** Areas usually wet but dry for 3+ passes in a row on one track, 10 ha or more, clearly
   drier than ground nearby that is normally as wet. Always "needs checking on the ground"; never names anyone.
6. **Say it.** The same numbers become the residents' plain sentence, the activity words, the alert, the technical
   record and the PDF report.
7. **Keep watching.** A GitHub Action checks NASA's catalogue every 6 hours; with the free Earthdata token it
   measures new passes, commits the data and redeploys ([`new-pass.yml`](.github/workflows/new-pass.yml)).

The full method and every step's inputs and outputs: [`pipeline/README.md`](pipeline/README.md).

## How it fits the UN goals

| Target | What Town Lens does |
|---|---|
| **6.6.1** change in the extent of water-related ecosystems over time | Exactly what it measures, per radar pass, against a baseline (−58% against November 2024 on the latest pass) |
| **6.4** water scarcity | Today against the month's normal, the trend, the season ahead |
| **6.3** water quality | A turbidity signal (NDTI) on clear Sentinel-2 days, against the site's own history |
| **6.1** drinking water | Drinking-water risk factors at 261 mapped homes and places (factors, not tests) |
| **6.b** community participation | Spanish first, read aloud, ask out loud, field reports compared with the radar, a report the community can take to SINAC |

## What it won't claim

Shown next to the results, on every screen:

- **Radar doesn't measure depth.** It never says a channel is deep enough or a place is safe.
- **Possible drainage is not proof.** It needs checking on the ground.
- **The outlook and the future are from past seasons, not forecasts.**
- **The drinking-water map is about risk factors, not water tests.**
- **AI answers use only today's data**, are labelled as AI, and fall back to the written guide.

## Run it

**Everything, one command** (Docker): `docker compose up`, then open http://localhost:5173. Every measured pass is
bundled, so nothing needs a key.

**The website** (Node 22):

```bash
cd web
npm ci
cp .env.example .env.local   # optional: GEMINI_API_KEY (free) for Ask Town Lens and the natural voice
npm run dev                  # http://localhost:5173
npm run check                # lint, types, tests
```

**The pipeline** (Python 3.11, [uv](https://docs.astral.sh/uv/)):

```bash
cd pipeline
uv sync
uv run python run.py discover          # public, no login
export EARTHDATA_TOKEN=...             # free: urs.earthdata.nasa.gov > Generate Token
uv run python run.py passes --last 4   # then history, flags, turbidity
uv run pytest -q
```

**The iPhone app** (Xcode, XcodeGen): see [`ios/README.md`](ios/README.md).

**Deploy** (Vercel, free tier): `cd web && npm run deploy`, with `GEMINI_API_KEY` set in the Vercel project's
environment variables. The `api/ai` function deploys with the site.

| Variable | Where | What for | Free? |
|---|---|---|---|
| `GEMINI_API_KEY` | `web/.env.local`, Vercel | Ask Town Lens, summaries, the natural voice | yes, [Google AI Studio](https://aistudio.google.com/apikey) |
| `EARTHDATA_TOKEN` | shell, GitHub secret | downloading NISAR and OPERA | yes, [NASA Earthdata](https://urs.earthdata.nasa.gov) |
| `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID` | GitHub secrets | redeploying after a new pass | yes |
| `ALLOWED_ORIGINS` | Vercel (optional) | other sites of yours that may call `/api/ai` from a browser | n/a |

**Before you deploy your own copy**, set two limits the code can't enforce by itself: a Vercel Firewall rate-limit
rule on `/api/ai/*`, and a free-tier key (or a budget) for Gemini. See [`SECURITY.md`](SECURITY.md).

## Security

Town Lens has no accounts, and residents' places and notes stay on their own phone. The AI keys stay on the server.
The AI route accepts only the numbers the app sends plus a short question. It refuses calls from other websites and
withholds any answer that calls the water safe or gives a depth, because radar can't tell either. The site ships with
a strict Content-Security-Policy. What's in place, and what to set in the dashboards, is in
[`SECURITY.md`](SECURITY.md). Report a vulnerability privately through the repository's Security tab.

## Repository layout

```
.
├── web/                 the website: residents (/hoy), technical (/tech), the map (/map), the AI function (api/)
│   ├── src/resident/    the residents' daily guide, Ask Town Lens, the water map, places, plan
│   ├── src/landing/     the entry screen, the technical page, the footer globe
│   ├── src/components/  the map app's panels: the pass, the future, at risk, report builder, 3D
│   ├── server/          the AI writer (Gemini or any OpenAI-compatible provider), validation, rate limits
│   └── public/data/     every measured pass, map and record the site reads
├── pipeline/            Python: NISAR, OPERA, JRC, Sentinel-2 and OSM in, the site's data out
├── ios/                 the native iPhone app (SwiftUI, widgets, AR, offline)
├── docs/                the pitch and demo script, design system, product notes, handoff, early plans, media
└── .github/             CI, the new-pass automation, issue and pull request templates
```

## Tech stack

| Part | Built with |
|---|---|
| Website | React 18, TypeScript, Vite, Tailwind CSS 4, MapLibre GL, three.js, Vitest |
| AI and voice | Google Gemini (free tier) through an OpenAI-compatible endpoint and Gemini TTS, on a Vercel Function; browser speech recognition |
| Pipeline | Python 3.11, NumPy, SciPy, rasterio, h5py, Shapely, earthaccess, uv, pytest, ruff, mypy |
| iPhone | SwiftUI, Swift Charts, SwiftData, MapKit, RealityKit and ARKit, WidgetKit, App Intents, Speech, offline Piper voices |
| Automation | GitHub Actions: CI on every push; a check for new NISAR passes every 6 hours |
| Hosting | Vercel (static site and one function) |

## Data and credits

| Data | Source | Licence |
|---|---|---|
| NISAR L2 GCOV radar | NASA-ISRO, via NASA ASF DAAC | open (NASA) |
| OPERA DSWx-S1 water maps | NASA JPL OPERA | open (NASA) |
| Global Surface Water 1984–2021 | EC Joint Research Centre | CC BY 4.0 |
| Sentinel-2 L2A (turbidity) | ESA Copernicus, via Earth Search | open (Copernicus) |
| WorldCover 2021, Copernicus DEM GLO-30 | ESA | CC BY 4.0 / Copernicus |
| Refuge outline, rivers, roads, homes | OpenStreetMap contributors | ODbL |
| Weather forecast | Open-Meteo | CC BY 4.0 |
| iPhone offline basemap | EOX Sentinel-2 cloudless 2023 | CC BY-NC-SA 4.0 |
| Globe land mask | NASA Blue Marble, via three-globe | public domain / MIT |
| Typefaces | Atkinson Hyperlegible (Braille Institute), IBM Plex Mono | OFL |

Pre-existing work, disclosed as the rules ask: open-source libraries above; SAR-Pulse was inspiration only, no code
reused. Code started on Friday 27 November 2026 at about 5:40 PM.

## Team

**Anuj Mishra**, **Suad Alam** and **Tamir Saif**, for K-Dub Hacks 2026.

More: [the pitch and demo script](docs/pitch.md) &nbsp;|&nbsp;
[the design system](docs/design-system.md) &nbsp;|&nbsp; [the two sides of the site](docs/two-sides.md) &nbsp;|&nbsp;
[the handoff notes](docs/handoff.md) &nbsp;|&nbsp; [contributing](CONTRIBUTING.md)

<sub>Town Lens is a planning aid. It doesn't replace official notices or local knowledge. In an emergency in Costa Rica, call 911.</sub>
