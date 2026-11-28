# Town Lens for iPhone: plan

*Written Fri Nov 27, 9:45 PM ET. Builds on `HANDOFF.md` (the website and data pipeline), `DESIGN.md` (the look) and `plan.md` (the product). Submission is due **Sun Nov 29, 3:00 PM ET**; the iOS demo build freezes **Sun 11:00 AM**.*

---

## In one sentence

The website shows Caño Negro's water from space. The iPhone app puts the people on the ground in the loop: it **alerts** them when the wetland changes, lets them **check the radar against what they see** with a photo and GPS, sends the evidence to SINAC, and puts the whole wetland **on the judges' table in AR**.

## Decisions so far

| Question | Decision | What it means |
|---|---|---|
| Goal | Demo on Sunday, built to grow into the real app | Sunday scope is small and polished; the code is organised so the later pieces slot in |
| How | **Native SwiftUI** | Swift 6, SwiftUI, MapKit, RealityKit/ARKit, WidgetKit, App Intents. Xcode 27.2 and iOS 27 simulators are installed |
| Apple account | **Free Apple ID** | Runs on your iPhone from Xcode (the install expires after 7 days). No real push notifications and no TestFlight until you enrol ($99/year), so alerts are local notifications for the demo |
| Demo phone | **Recent iPhone Pro (LiDAR)** | The AR model sits firmly on the table and hides behind real objects |
| Builder | **Claude, in its own session** | Works from this plan in `ios/`, checks in with you at each milestone |
| Language | Follows the phone's language, with a switch in Settings | Spanish phones get Spanish; your demo phone shows English |

## Who it's for

The app's story is **closing the loop: satellite → community → SINAC**. That is SDG 6.b (local communities taking part in water management) happening on a phone, which is the part most satellite projects never reach.

| Who | What they do in the app |
|---|---|
| **Residents, boat guides, fishers** | Glance at the widget, get an alert when the lagoon changes, see whether the boat route is passable |
| **Field checkers** (association volunteers, SINAC rangers) | Walk to a spot, take a photo, mark Water / Dry / New canal / Fire, and the app compares it with the radar |
| **The community association** | Turns radar numbers and field checks into a dated evidence report for SINAC |
| **Judges** | See the whole loop in about a minute (demo below) |

---

## Features

### Must have for Sunday (in demo order)

**1. Widget on the Home Screen and Lock Screen**
- Small and medium Home Screen widgets plus a Lock Screen rectangle. They show the wetland's status ("−53%, drier than normal"), the date of the latest pass and a tiny bar chart of the last passes.
- Built with WidgetKit. The widget reads its own copy of the data, because App Groups may not be available with a free Apple ID.

**2. Alert when a new pass arrives**
- A notification like "New radar pass: the lagoon lost 133 ha since Nov 12". Tapping it opens the Status screen.
- Local notifications (UserNotifications). The app checks its data against the last pass it has seen. For the demo there's a hidden **Demo tools** menu with "Simulate the Nov 24 pass arriving", and the demo says plainly that this is the alert residents will get.

**3. Status (the record card)**
- The website's acta for the phone: record number, date and satellite track, the big number (water vs normal), the dotted meter, the verdict in one sentence, ruled rows (open water, under vegetation, normal range, agreement with OPERA, change since the previous pass) and "Sources and limits".
- A **Read aloud** button (AVSpeechSynthesizer, Spanish or English).
- **Example, not a real finding** stays on the PD-01 and PD-02 flags until a real detector exists.

**4. Map, time machine and outlook**
- A MapKit satellite map with the selected pass's water drawn on it in the dot style, plus the refuge outline, rivers and lagoon label.
- A bottom sheet holds the **time machine**: the 26 monthly OPERA maps and the 25 NISAR passes, a bar for each date, play and drag to scrub, and Water / Change / How often views, exactly as on the website.
- The **outlook** (the next three months as outlined bars with ranges) sits after the last bar, labelled "an outlook, not a weather forecast".
- **"Water here?"**: long-press anywhere to get the website's spot card (water / under vegetation / dry, confidence, reasons).

**5. AR: Caño Negro on the table** (the demo's wow moment)
- Tap a table and the refuge's terrain appears as a model about 40 cm wide, coloured with the satellite photo or land cover, with translucent water.
- **Drag the time slider and the lagoon fills and empties** month by month: full in December, nearly gone by April. That's the time machine in 3D.
- A **water level** slider and a **cross-section** cut, as in the website's 3D view.
- On the iPhone Pro, LiDAR lets real objects (a hand, a cup) hide the model.
- Built with RealityKit (`RealityView`, world tracking, horizontal plane anchor). The terrain mesh comes from `model/elevation.bin`, and each month's water is the monthly PNG used as a mask on the water surface.

**6. Field check (camera + GPS)**
- Take a photo, then pick **Water / Dry / New canal / Fire / Pollution**, add a note, and save.
- The app reads the latest pass at that exact spot and says whether the radar agrees: "Radar, Nov 24: dry here. **Agrees.**" or "Radar says open water. **Disagrees**, worth a second look."
- Checks are saved on the phone (SwiftData) and appear as pins on the map.
- For the demo, Xcode simulates a location at the lagoon edge (a GPX file), because the stage is in Waterloo.

**7. Evidence report**
- One button makes a PDF of the website's report: the pass numbers, the limits, and every field check with its photo, coordinates, time and agree/disagree.
- Shared through the system share sheet (email, WhatsApp, Files). Built with SwiftUI `ImageRenderer` writing a PDF.

### Should have if there's time (in order)

**8. Where does water go?** Tap a spot and the app traces the route to water that's there most years, with the same timeline and profile as the website. This is a Swift port of `web/src/lib/sim.ts`.

**9. Boat route with live GPS.** Pick the Los Chiles dock and the lagoon. The app finds a route through water on the latest pass and colours it: **open water** (passable), **water under vegetation or narrow** (uncertain) and **dry** (blocked). It shows your live GPS dot on top. Radar can't measure depth, so the labels never say "deep" or "safe".

**10. Siri and Shortcuts.** "How is Caño Negro?" / "¿Cómo está Caño Negro?" speaks the status (App Intents and App Shortcuts, no paid account needed).

**11. Offline basemap.** A bundled cloud-free Sentinel-2 image of the refuge (open licence) so the map still works with no signal. Esri imagery can't be cached for offline use under its terms.

### After the hackathon (to grow into the real app)

12. **Field AR at the lagoon:** hold the phone up at the shore and see today's water edge and the usual November shoreline drawn over the camera view, placed with GPS and the compass. ARKit's geo-tracking isn't available in Costa Rica, so placement is approximate (about ±15 m) and must say so.
13. **Real push alerts:** enrol in the Apple Developer Program, then the pipeline run triggers a small backend (AWS Lambda + SNS, or Firebase) that sends push notifications.
14. **Shared field checks:** a backend so checks reach the association, with accounts, moderation and privacy rules (photos can show people and homes).
15. **TestFlight, then the App Store**, a Live Activity during a boat trip, an Apple Watch complication, and Android later.
16. **A real drainage detector** (usually wet but dry for several passes) that sends a "possible drainage" alert and suggests a field check at that spot.

---

## The phone demo (about 60 seconds of the 3-minute pitch)

1. **Lock Screen**: the widget reads "Caño Negro −53%, drier than normal".
2. **Alert**: "New radar pass: the lagoon lost 133 ha since Nov 12." Tap it.
3. **Status**: the big number, one plain sentence, "Read aloud" in Spanish for two seconds.
4. **AR**: point at the judges' table and Caño Negro appears. Drag the time slider: the lagoon fills for December and **empties by April**. "Every month, from NASA radar maps."
5. **Field check** (simulated location at the lagoon edge): snap the table, mark **Dry**, and the app says "Radar, Nov 24: dry here. Agrees."
6. **Report**: tap Share, and the PDF with the field check is ready for SINAC.
7. Close: "Satellite to community to SINAC, every 6 days, in their pocket."

Mirror the iPhone to the projector with a USB-C cable and QuickTime (more reliable than AirPlay on venue Wi-Fi).

## Screens and navigation

Four tabs at the bottom, matching the website's phone layout:

| Tab | Holds |
|---|---|
| **Status** | Record card, read aloud, report button, settings (language, Demo tools) |
| **Map** | Map + time machine sheet + outlook; long-press spot card; field-check pins; later the water route and boat route |
| **Check** | Camera, category buttons, the radar comparison, the list of saved checks |
| **AR** | The table model with time, water-level and cross-section controls |

The look follows `DESIGN.md` exactly: pure black ground, `#0c0c0c` plates with 1px hairlines, square corners, no shadows, EB Garamond (italic names, roman statements) and IBM Plex Mono for numbers, and colour only as evidence (water blue, under-vegetation light blue, drier/drainage ochre, alerts amber/red). Both fonts are open-licensed and get bundled. No "·" separators, no eyebrow labels.

---

## How it's built

### Repo layout

```
ios/
  README.md                  how to build, run on the iPhone, and refresh the data
  project.yml                XcodeGen spec (or TownLens.xcodeproj if generated by hand, see below)
  TownLensKit/               Swift package: everything that isn't UI, tested with `swift test`
    Sources/TownLensKit/
      Models.swift           Pass, Measured, HistoryFrame, MonthNormal (Codable, same JSON as the website)
      DataStore.swift        loads the bundled snapshot; later refreshes from the hosted site
      Grid.swift             the pipeline grid: lon/lat <-> cell, PNG pixel sampling, hectares
      Outlook.swift          port of outlook() in web/src/lib/frames.ts
      Change.swift           change and how-often maps (port of frames.ts)
      Sim.swift              flow route and boat route (port of web/src/lib/sim.ts)
      FieldCheck.swift       the agree/disagree rule
    Tests/TownLensKitTests/  numbers must match the website for the same inputs
  TownLens/                  the app (SwiftUI)
    App/  Status/  Map/  TimeMachine/  AR/  Check/  Report/  Settings/  Design/
    Resources/Data/          the bundled data snapshot (copied by the script below)
    Resources/Fonts/         EB Garamond, IBM Plex Mono
    Localizable.xcstrings    English and Spanish
  TownLensWidget/            WidgetKit extension (small, medium, Lock Screen)
  scripts/sync-data.sh       copies the website's data into the app and the widget
  Demo/CanoNegro.gpx         simulated location at the lagoon edge for the field-check demo
```

### Data

The app reads **the same files the website publishes**, so the pipeline doesn't change:

| File (from the repo) | Used for |
|---|---|
| `web/src/data/passes.json` | every pass with its `measured` block |
| `web/public/data/passes/*.png` | each pass's water map (800×900 on the refuge grid) |
| `web/public/data/history.json` + `history/*.png` | the 26 monthly maps and the monthly normal |
| `web/public/data/model/meta.json`, `elevation.bin`, `occurrence.bin` | terrain for AR, the water route, the boat route |
| `web/public/data/landcover.png`, `jrc-occurrence.png` | AR skin, history layer |
| `web/public/data/osm-*.geojson`, `water-risk.geojson` | outlines, rivers, labels, drinking-water points |

`scripts/sync-data.sh` copies them into `TownLens/Resources/Data/` (about 4 MB), and a smaller `status.json` into the widget. The app works fully offline from this snapshot, which also protects the demo from venue Wi-Fi. Once the website is hosted (HANDOFF step 5), `DataStore` also fetches the newest files from the site and keeps the bundled snapshot as a fallback.

### Making the Xcode project

Neither Homebrew nor XcodeGen is installed. The builder session should either:
- download the XcodeGen release binary from its GitHub releases page into `~/.local/bin` **after asking you**, then generate the project from `project.yml` (readable and easy to change), or
- write a small `TownLens.xcodeproj` by hand using Xcode's synchronized folders, so files added to a folder are picked up without editing the project.

The deployment target is **iOS 18** (`RealityView` on iPhone needs it). Signing uses your free Personal Team, which you pick once in Xcode.

### What a free Apple ID allows

| Works now | Needs the paid account |
|---|---|
| Running on your iPhone from Xcode (re-install every 7 days) | TestFlight and the App Store |
| Camera, GPS, ARKit and LiDAR | Real push notifications (APNs) |
| Widgets and App Intents / Siri Shortcuts | Installs that don't expire |
| Local notifications | |
| App Groups: **not guaranteed**, so the plan doesn't depend on them | |

---

## Build schedule

The builder session checks in with you at each ★ (screenshots from the simulator, or a short screen recording from your iPhone for AR and the camera).

| When | Milestone | Done when |
|---|---|---|
| Fri 10 PM to 12 AM | **M0 Skeleton**: project, `TownLensKit` with models, data loader, grid sampling and tests; `sync-data.sh`; fonts and colours | `swift test` passes and the app launches in the simulator with real numbers |
| Sat 12 AM to 2 AM ★ | **M1 Status**: the record card, read aloud, English/Spanish | It looks like the website's phone Status tab |
| Sat 9 AM to 12 PM | **M2 Map + time machine + outlook** | Scrubbing and play animate the water; Change and How often work; the outlook matches the website's numbers |
| Sat 12 PM to 4 PM ★ | **M3 AR on the table** (needs your iPhone plugged in) | The model sits on a table, the time slider fills and empties the lagoon, and LiDAR occlusion works |
| Sat 4 PM to 7 PM ★ | **M4 Field check** | Photo + category + radar comparison saved; the GPX location works |
| Sat 7 PM to 9 PM | **M5 Widget + alert + Siri** | Lock Screen widget shows the status; Demo tools fires the alert; the Shortcut speaks |
| Sat 9 PM to 11 PM ★ | **M6 Evidence report** | The PDF with field checks opens in the share sheet |
| Sat 11 PM to Sun 9 AM | Should-haves as time allows (water route, boat route, offline basemap) | Each one only if M0 to M6 are solid |
| **Sun 9 to 11 AM** ★ | **Freeze**: re-install on the iPhone (fresh 7-day signature), rehearse the demo three times, record a backup video | The demo runs start to finish without Wi-Fi |

## Honesty rules (same as the website)

- Every number traces to a pass, a date and a source; sample values are always labelled.
- Radar shows where water is, **never depth**. The boat route says passable / uncertain / dry, never "deep" or "safe".
- The outlook is "an outlook, not a weather forecast".
- A field check that agrees with the radar is evidence, not proof. "Possible drainage" always says it needs checking on the ground and never names anyone.
- The drinking-water map stays a risk map: "only a lab test says water is safe".
- The alert in the demo is simulated, and the demo says so.

## Risks and fallbacks

| Risk | Fallback |
|---|---|
| AR can't find the table under stage lights | Practise on a matte table; bring a placemat with texture; keep a recorded AR clip ready |
| The free install expires mid-demo | Re-install on Sunday morning (it then lasts 7 days) |
| Venue Wi-Fi | Everything runs from the bundled data; mirror over USB, not AirPlay |
| GPS shows Waterloo during the field check | The GPX simulated location at the lagoon edge; say on stage that it's simulated |
| The iPhone isn't trusted for development | Plug it in and trust the Mac on Saturday morning, before M3 |
| Time runs out | M5 to M6 are small; the should-haves are optional; the website stays the main demo |

## Open questions (none block Sunday)

- **Hosting URL** for live data refresh: the app works from its bundled snapshot until the website is deployed.
- **Who receives field checks** after the hackathon (the association, SINAC, both) and the privacy rules for photos and locations.
- **Enrolling** in the Apple Developer Program, which unlocks TestFlight for residents and real push.

## Instructions for the builder session

- Read `HANDOFF.md`, `DESIGN.md`, `PRODUCT.md` and this plan first.
- Work only in `ios/`. The one exception is reading the web data files, which `sync-data.sh` copies.
- Port the website's logic, don't reinvent it: `web/src/lib/frames.ts` (outlook, change, how often), `web/src/lib/sim.ts` (routes) and `web/src/data/index.ts` (`figures()`, the sample/measured switch). Unit tests must reproduce the website's numbers: Nov 24 −53%; outlook Dec ~464, Jan ~596, Feb ~476 ha.
- Verify in the iOS simulator yourself with screenshots. AR, the camera and LiDAR need the user's iPhone, so ask them to plug it in when M3 starts.
- Commit to a branch called `ios-app`, not `main`, until the user says to merge.
- Check in with the user at every ★ milestone with screenshots, and ask before continuing.
- Never print `~/.netrc` or any key.
