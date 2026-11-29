# Town Lens for iPhone

Native SwiftUI app built from [`docs/plans/ios-plan.md`](../docs/plans/ios-plan.md). It reads the same data files as the website (synced into the bundle), so it works fully offline.

## Build and run

```bash
cd ios
xcodegen generate                 # after adding or removing files (project.yml is the source of truth)
open TownLens.xcodeproj           # Run the "TownLens" scheme
```

- **Command-line builds:** `xcode-select` on this Mac points to the Command Line Tools, so either prefix commands with `DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer` or run `sudo xcode-select -s /Applications/Xcode.app` once.
- **Simulator:** the scheme simulates a location at the lagoon edge (`Demo/CanoNegro.gpx`). AR shows an orbit preview, because the Simulator has no camera.
- **iPhone (free Apple ID):** the project uses the Personal Team `N4NK54P8B7`. Xcode's saved login for that account has expired: open **Xcode > Settings > Accounts**, sign in again, plug in the iPhone, trust the Mac, and Run. The install lasts 7 days, so re-install on Sunday morning.
- **Tests:** `cd TownLensKit && swift test`. They reproduce the website's numbers: Nov 24 −53%, −133 ha since Nov 12, outlook Dec 464 / Jan 596 / Feb 476 ha.

## Refreshing the data

```bash
./scripts/sync-data.sh            # copies web/src/data/passes.json and web/public/data/* into the app and the widget
```

`scripts/make-basemap.swift` rebuilds `basemap.jpg` (the offline photo) from EOX tiles; you only need it if the area changes.

## What's in it

The app is built for residents of Caño Negro first, and follows the website's residents page (`/hoy`): a weather app for the wetland, plain Spanish answers, large legible type (Atkinson Hyperlegible), the lagoon teal as the action colour, and the technical numbers behind "Ver detalles" for SINAC and anyone who wants them. The design system is in [`docs/design-system.md`](../docs/design-system.md).

| Tab | What it does |
|---|---|
| **Hoy** | The website's Today page: a sky hero in the wetland's own colour with the condition in a word ("Mucho más baja de lo normal"), today's water over the usual, the trend and three readings; what to check before heading out (each on its piece of the satellite photo, today's word stamped across it); the weather (Open-Meteo); the water outlook for the next months (past seasons, not a forecast); today's word for every activity; how the water has changed (Swift Charts); local updates pinned like a noticeboard. **Escuchar** reads it aloud; **Pregunte** answers a spoken question from today's data (Apple speech recognition, the website's Gemini route, the guide offline). "Ver detalles" holds the full technical record. **Informe para SINAC** makes the PDF. The activity words follow the website's rules (`Today/Briefing.swift` mirrors `web/src/resident/guidance.ts` on the data the app carries). |
| **Mapa** | Satellite map (bundled Sentinel-2 photo, works offline) with **Hoy / Normal / Cambio**. Press and hold for "¿Hay agua aquí?". **Más** holds the time machine, "¿A dónde va el agua?" and the boat route. |
| **Reportar** | Pick what you see (picture buttons), add a photo, and the app says whether the satellite saw the same thing at that spot. Saved on the phone and included in the SINAC report. |
| **En 3D** | The refuge on the table in AR (orbit preview in the Simulator); the month slider fills and empties the lagoon. Water level, cross-section and surface are under "Ver detalles". |

Also: a first-launch menu that asks for the everyday or the detailed view (Settings > "Elegir la vista de nuevo" opens it again; run with `-showChooser` to see it on every launch), a three-screen intro on first launch (Settings > "¿Cómo lo sabemos?" shows it again), Home and Lock Screen widgets that repeat the plain sentence, a local alert for new passes (Settings > long-press "Demo tools"), Siri ("How is Caño Negro in Town Lens"), and a language switch.

## Field office (crew mode)

The website's field office (`web/src/ops`) on the phone: residents' requests and radar flags become jobs, the coordinator offers them, and the field crew accept, go and report. `Ops/` mirrors the web crew view (`web/src/ops/Campo.tsx`) against the same API (`/api/ops/*`, an HttpOnly `tl_ops` cookie kept by the shared cookie store).

- **Sign in:** Settings > **Oficina de campo** (or "Guardaparques: entrar" on the first-launch menu). Demo buttons, as the judging rules ask: *Entrar como guardaparques (demo)* (Karla Vargas, crew), *Entrar como residente (demo)* (Rosa Alvarado), *Oficina (abre el tablero web)* (opens `<server>/login` in Safari). Shows who is signed in, and **Salir**.
- **Trabajo** tab (crew only): status (available / off today), offers with **Acepto** / **No puedo** (with a reason the office sees), today's jobs in route order with the start hour, coming up, done this week.
- **A job:** the template's questions as a checklist (`TownLensKit/OpsTemplates.swift`, a port of `TEMPLATES` in `web/src/ops/model.ts`: keep the two in step), what to take, **Cómo llegar** (Apple Maps), **Voy en camino** / **Ya llegué**, and the report: outcome, the type's measures (choices as big buttons, numbers as fields), materials used (prefilled from the job), note, photo (the photo library in the Simulator), and **Contar por voz**: records 16 kHz mono WAV (up to 75 s), the server's Gemini call fills the fields and marks them **IA**, the person checks and sends. Silent or sub-second notes are not sent (given silence, the model can invent a report).
- **No signal:** a POST that gets no answer waits in an outbox (`Application Support/ops/outbox.json`) with a banner, "guardado en el teléfono, se manda cuando haya señal"; it is retried at launch, when the network comes back, and on pull to refresh. The server refusing it (4xx) drops it; 401 keeps it until the person signs in again. The last work list is saved too, so the day is readable offline.
- **Residents:** after saving a field check on **Reportar** (or from a saved check), **Mandar a la oficina** sends it as a request (`POST /api/ops/requests`); the office gets a draft job.
- **Server:** `https://town-lens.vercel.app` by default. For the local dev server: launch with `-opsBaseURL http://localhost:5173` (Xcode: Edit Scheme > Arguments), which the Simulator reaches on the Mac; `NSAllowsLocalNetworking` allows plain http there. `-opsDemo crew` signs in at launch (screenshot hook, Debug only).

## Layout

```
ios/
  project.yml            XcodeGen spec (app + widget, team, Info.plist keys)
  TownLensKit/           Swift package: models, grid sampling, outlook, change/how-often, flow + boat routes, field-check rule, field-office JSON/templates/outbox (tested)
  TownLens/              the app: App, Design (Theme, L10n), Status, Map, TimeMachine, Check, AR, Report, Settings, Ops (field office)
  TownLensWidget/        WidgetKit extension (WidgetViews.swift is shared with the app for previews)
  scripts/               sync-data.sh, make-basemap.swift
  Demo/CanoNegro.gpx     simulated location for the field-check demo
```

## Honesty rules carried over

Sample values are labelled; radar never claims depth (the boat route says passable / uncertain / dry); the outlook says "an outlook, not a weather forecast"; the water-level slider says "a simulation"; possible drainage says it needs checking on the ground; an agreeing field check is "evidence, not proof"; the alert from Demo tools is a simulation; a simulated GPS position is labelled as such.

## Tests

```bash
cd TownLensKit && swift test                       # logic tests (numbers match the website; the field office's JSON, templates and outbox)
DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer xcodebuild test -project TownLens.xcodeproj -scheme TownLens \
  -destination 'platform=iOS Simulator,name=iPhone 18 Pro' -derivedDataPath build
```

Field office UI tests (`TownLensUITests/OpsTests.swift`) need a running server with the seeded database and are skipped without one:

```bash
TEST_RUNNER_OPS_URL=http://localhost:5173 TEST_RUNNER_OPS_DEAD_URL=http://localhost:5999 \
TEST_RUNNER_OPS_VOICE_FILE=/path/to/note.wav \
  DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer xcodebuild test -project TownLens.xcodeproj -scheme TownLens \
  -destination 'platform=iOS Simulator,name=iPhone 18 Pro' -derivedDataPath build -only-testing:TownLensUITests/OpsTests
```

They change the shared demo data: `testCrewDay` accepts Karla's offer (re-offer it from the web board), `testOutbox` marks her on site; `testResidentSendsACheck` creates a request and runs only with `TEST_RUNNER_OPS_WRITE=1`. None sends a report. A spoken test note: `say -v Eddy -o note.wav --data-format=LEI16@16000 --channels=1 "…"`.

The scheme runs 7 in-app tests (plain sentences in both languages, Siri text, alert text, the 3-page report PDF, AR meshes, map images, storage) and 13 UI tests that tap through every screen: intro, Today and its answers, details, language switch, map layers and spot card, time machine, water and boat routes, a report (agree, disagree, save, open, delete), the SINAC PDF share sheet, the 3D tab, the demo alert from Home Screen banner to Today, and adding the widget to the Home Screen. All 20 pass in the Simulator with the location set to the lagoon edge (`xcrun simctl location <device> set 10.88,-84.774`).

Tests launch the app with `-silent`: read-aloud plays at zero volume and alerts arrive without a sound, so a test run makes no noise.

## Still needs the iPhone

- AR on a real table: plane finding, LiDAR occlusion, scale and rotate gestures. The Simulator runs the same model under an orbit camera.
- The real camera (the Simulator uses the photo library) and real GPS.
- Siri recognising the Spanish phrase. App Shortcut phrases normally need a localized `AppShortcuts.xcstrings`, which isn't added yet.

## Licences

- Fonts: Atkinson Hyperlegible (SIL OFL, licence in `TownLens/Resources/Fonts`).
- Voices for "Escuchar": recorded offline with Piper (`scripts/make-narration.py`): Spanish `es_ES-sharvard-medium` (CC BY 3.0), English `en_US-libritts_r-medium` (CC BY 4.0). Picked as the most intelligible free voices: each candidate read the app's sentences and Whisper transcribed them back (both 0% word errors). Needs `brew install espeak-ng`. Re-record after a data sync: export the lines with `TEST_RUNNER_NARRATION_OUT=<file> xcodebuild test … -only-testing:TownLensTests/AppTests/testExportNarrationLines`, then run the script.
- Offline basemap: Sentinel-2 cloudless 2023 by EOX IT Services GmbH (contains modified Copernicus Sentinel data 2023), **CC BY-NC-SA 4.0**. That's fine for the hackathon (non-commercial). Attribution is shown on the map.
- Data: as on the website (NASA ASF / NISAR, NASA OPERA, JRC GSW, FABDEM, ESA WorldCover, OpenStreetMap).

CI (`.github/workflows/ci.yml`) runs SwiftLint, the TownLensKit tests and the app tests, and builds the UI tests. Run the UI tests locally before a release: on hosted runners they time out reading the map and can't drive the Home Screen.
