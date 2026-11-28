# Town Lens for iPhone

Native SwiftUI app built from `ios-plan.md`. It reads the same data files as the website (synced into the bundle), so it works fully offline.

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

| Tab | What it does |
|---|---|
| **Status** | The acta: big number, dotted meter, verdict, ledger rows, sample drainage flags (labelled), sources and limits; pass strip; **Read aloud** (ES/EN); **Create report** |
| **Map** | MapKit satellite + bundled Sentinel-2 photo; water in dot grammar; refuge, rivers, hatched flags, field-check pins. **Time machine** (26 monthly OPERA maps, 25 NISAR passes; Water / Change / How often; play and drag to scrub) with the **outlook** after the last month. Long-press for **Is there water here?**. **Where does water go?** (flow route + profile). **Boat route** from the Río Frío to the lagoon: passable / uncertain / dry, never depth |
| **Check** | Photo, Water / Dry / New canal / Fire / Pollution, note, GPS. Compares with the latest pass at that spot ("Radar, Nov 24: dry here. Agrees."). Saved on the phone (SwiftData), shown as pins and in the report |
| **Table** | Caño Negro in AR: tap a table to place it (LiDAR occlusion on Pro phones). Month slider fills and empties the lagoon; water-level simulation; cross-section; Photo / Land cover / Relief surface |

Also included:
- **Widgets:** small and medium Home Screen widgets, plus Lock Screen rectangle, inline and circular. They read their own bundled copy of the data (no App Group needed). Tapping one opens Status.
- **Alerts:** local notifications. **Settings > long-press "Demo tools"** shows "Simulate the Nov 24 pass arriving". It fires in 5 s, so lock the phone first. Tapping the alert opens Status.
- **Siri / Shortcuts:** "How is Caño Negro in Town Lens" speaks the status; "Start a field check in Town Lens".
- **Evidence report:** a PDF with the acta, recent passes, sources, limits, and every field check with photo, GPS, time and agree/disagree, shared through the share sheet.
- **Language:** follows the phone, with a switch in Settings (Like the phone / Español / English).

## Layout

```
ios/
  project.yml            XcodeGen spec (app + widget, team, Info.plist keys)
  TownLensKit/           Swift package: models, grid sampling, outlook, change/how-often, flow + boat routes, field-check rule (tested)
  TownLens/              the app: App, Design (Theme, L10n), Status, Map, TimeMachine, Check, AR, Report, Settings
  TownLensWidget/        WidgetKit extension (WidgetViews.swift is shared with the app for previews)
  scripts/               sync-data.sh, make-basemap.swift
  Demo/CanoNegro.gpx     simulated location for the field-check demo
```

## Honesty rules carried over

Sample values are labelled; radar never claims depth (the boat route says passable / uncertain / dry); the outlook says "an outlook, not a weather forecast"; the water-level slider says "a simulation"; possible drainage says it needs checking on the ground; an agreeing field check is "evidence, not proof"; the alert from Demo tools is a simulation; a simulated GPS position is labelled as such.

## Tests

```bash
cd TownLensKit && swift test                       # 9 logic tests (numbers match the website)
DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer xcodebuild test -project TownLens.xcodeproj -scheme TownLens \
  -destination 'platform=iOS Simulator,name=iPhone 18 Pro' -derivedDataPath build
```

The scheme runs 6 in-app tests (Siri text, alert text, 3-page report PDF, AR meshes, map images, field-check storage) and 9 UI tests. The UI tests tap through every tab: read aloud, pass strip, flag to map, language switch, spot card, time machine (months, change, how often, play and pause), water and boat routes, field check (agree, disagree, save, open, delete), report share sheet, table model controls, the demo alert (permission, Home Screen banner, tap opens Status), and adding the widget to the Home Screen. All pass in the Simulator, with the location set to the lagoon edge (`xcrun simctl location <device> set 10.88,-84.774`).

## Still needs the iPhone

- AR on a real table: plane finding, LiDAR occlusion, scale and rotate gestures. The Simulator runs the same model under an orbit camera.
- The real camera (the Simulator uses the photo library) and real GPS.
- Siri recognising the Spanish phrase. App Shortcut phrases normally need a localized `AppShortcuts.xcstrings`, which isn't added yet.

## Licences

- Fonts: EB Garamond and IBM Plex Mono (SIL OFL, licence files in `TownLens/Resources/Fonts`).
- Offline basemap: Sentinel-2 cloudless 2023 by EOX IT Services GmbH (contains modified Copernicus Sentinel data 2023), **CC BY-NC-SA 4.0**. That's fine for the hackathon (non-commercial). Attribution is shown on the map.
- Data: as on the website (NASA ASF / NISAR, NASA OPERA, JRC GSW, FABDEM, ESA WorldCover, OpenStreetMap).
