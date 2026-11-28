---
name: Town Lens (iPhone)
description: The Caño Negro lagoon as one of the refuge's own interpretive panels, one picture, one plain sentence, a few captioned answers, the numbers as small print.
colors:
  sand: "#F1ECE0"
  paper: "#FBF8F1"
  paper-dim: "#F7F2E7"
  sinac-green: "#2E5E3E"
  sinac-green-deep: "#214A2E"
  green-wash: "#E3ECE1"
  cedar: "#8A5A36"
  rule: "#E3DACA"
  rule-strong: "#CDBFA6"
  ink: "#1C2420"
  ink-2: "#46524B"
  ink-3: "#5F6963"
  water: "#1F6FB8"
  water-pale: "#9EC1E4"
  river-line: "#BBD3EA"
  water-ink: "#175A96"
  dry: "#B5541E"
  dry-wash: "#F7E4D6"
  land: "#E6EBDA"
  alert: "#B3261E"
  map-water: "#2F8AD6"
  map-water-veg: "#7FB0FF"
  map-dry: "#D29A4E"
  map-alert-red: "#EF5A5F"
  pdf-paper: "#FBFAF7"
  pdf-ink: "#111111"
typography:
  display:
    fontFamily: "Atkinson Hyperlegible Bold"
    fontSize: "30pt (relative to .largeTitle)"
    fontWeight: 700
  sentence:
    fontFamily: "Atkinson Hyperlegible Bold"
    fontSize: "27pt (relative to .title)"
    fontWeight: 700
  headline:
    fontFamily: "Atkinson Hyperlegible Bold"
    fontSize: "24pt (relative to .title)"
    fontWeight: 700
  title:
    fontFamily: "Atkinson Hyperlegible Bold"
    fontSize: "21pt (relative to .title2)"
    fontWeight: 700
  ui-headline:
    fontFamily: "SF Pro (system .headline)"
    fontSize: "17pt"
    fontWeight: 600
  body:
    fontFamily: "SF Pro (system .body)"
    fontSize: "17pt"
    fontWeight: 400
  label:
    fontFamily: "SF Pro (system .subheadline / .footnote)"
    fontSize: "15pt / 13pt"
    fontWeight: 400
  record:
    fontFamily: "SF Pro (system .footnote, monospaced digits)"
    fontSize: "13pt"
    fontWeight: 400
    fontFeature: "tnum"
rounded:
  cell: "1px"
  picture: "6px"
  panel: "10px"
  floating-card: "12px"
  button: "12px"
  capsule: "999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "14px"
  lg: "16px"
  xl: "20px"
components:
  button-primary:
    backgroundColor: "{colors.sinac-green}"
    textColor: "{colors.paper}"
    typography: "{typography.ui-headline}"
    rounded: "{rounded.button}"
    padding: "15px 20px"
    height: "50px"
  button-primary-pressed:
    backgroundColor: "{colors.sinac-green-deep}"
  button-outline:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.sinac-green}"
    typography: "{typography.ui-headline}"
    rounded: "{rounded.button}"
    padding: "13px 16px"
    height: "48px"
  button-outline-pressed:
    backgroundColor: "{colors.green-wash}"
  button-quiet:
    textColor: "{colors.sinac-green}"
    height: "44px"
  band-action:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.sinac-green}"
    typography: "{typography.ui-headline}"
    rounded: "{rounded.capsule}"
    padding: "0 14px"
    height: "44px"
  header-band:
    backgroundColor: "{colors.sinac-green}"
    textColor: "{colors.paper}"
    typography: "{typography.display}"
    padding: "6px 20px 14px"
  panel-card:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.panel}"
    padding: "16px"
  how-we-know:
    backgroundColor: "{colors.green-wash}"
    textColor: "{colors.ink}"
    rounded: "{rounded.panel}"
    padding: "16px"
  roundel:
    backgroundColor: "{colors.sinac-green}"
    textColor: "{colors.paper}"
    rounded: "{rounded.capsule}"
    size: "36px"
  choice-tile:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.floating-card}"
    padding: "14px"
    height: "112px"
  choice-tile-selected:
    backgroundColor: "{colors.green-wash}"
  sample-label:
    backgroundColor: "{colors.paper-dim}"
    textColor: "{colors.ink-2}"
    rounded: "{rounded.capsule}"
    padding: "3px 8px"
  text-field:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.panel}"
    padding: "14px"
---

# Design System: Town Lens (iPhone)

> Scope: this file covers the iPhone app (`ios/`) and its widget only. The website's visual system (the dark "acta" world) lives in the repo-root `DESIGN.md` and is unchanged.

## Overview

**Creative North Star: "The Refuge Panel"**

Every screen reads like one of SINAC's interpretive panels standing at the edge of the Caño Negro lagoon: a forest-green header band, printed panel paper on a sand ground framed by a thin cedar rule, one picture that owns the top, one plain Spanish-first sentence under it, a few captioned answers with pictogram roundels, and the technical credits as small print behind "Ver detalles". It is written for residents, boat guides and fishers reading outdoors in sun, not for remote-sensing specialists; the numbers exist for SINAC rangers and judges, one tap down.

The app is light appearance only, by user decision, for legibility in direct sun (`.preferredColorScheme(.light)` in the base modifier). Structure is plain HIG: system `TabView` (Hoy, Mapa, Reportar, En 3D) with a paper tab bar, system sheets with detents, segmented `Picker`s, `Toggle`, `Slider`, and a `Form` for settings. The world lives in colour, type, the panel frame and the cell-drawn water, never in custom navigation chrome.

Colour is evidence. The greens, cedar, sand and inks are the panel's materials; blue, pale blue, terracotta and red appear only where they say something about water (on pictures, answers, trend lines, meters and legends).

**Key Characteristics:**
- Green header band at the top of every screen, title in Atkinson Hyperlegible, one action on the band.
- Paper panels on sand, 1.2pt cedar frame at 55% opacity.
- Water always drawn in whole cells, the satellite's own grain.
- One plain sentence per screen carries the answer; numbers sit behind "Ver detalles".
- Fixed answer rows that never move between passes.
- Everything follows Dynamic Type; the header band stacks at accessibility sizes.

## Colors

A printed-panel palette (sand, paper, forest green, cedar, green-black ink) plus a small evidence set that is the only colour allowed to carry meaning.

### Primary
- **SINAC Forest Green** (sinac-green): the header band, the one primary button, roundels, tints for system controls (`.tint`), links and "Ver detalles". Pressed state goes to **Deep Forest** (sinac-green-deep). **Green Wash** marks a selected tile, a selected pass column and the "¿Cómo lo sabemos?" box.

### Secondary
- **Cedar** (cedar): the panel frame only, always at 55% opacity, 1.2pt; also the dashed refuge boundary on the lagoon picture (70%, dash 4/3).

### Tertiary (evidence only)
- **Water Blue** (water): today's water cells, open-water swatches, pass bars at or above normal.
- **Normal-Water Pale Blue** (water-pale): the month's normal water drawn under today's cells; the "normal" swatch.
- **River Line** (river-line): rivers as linework on the panel picture.
- **Water Ink** (water-ink): text that means "more water / going up" (trend arrow up, wetter verdict, positive deltas, "Hay agua aquí").
- **Drier Terracotta** (dry) on **Dry Wash** (dry-wash): text and hatched swatches meaning "less water than normal", drained or flagged areas, medium well risk.
- **Alert Red** (alert): high well risk dots only.
- **Land** (land): the pale ground of the lagoon picture.

### Neutral
- **Sand** (sand): the screen ground behind every panel, settings `Form` and AR screen.
- **Panel Paper** (paper): panels, sheets (`presentationBackground`), the tab bar, the band's action capsule. **Paper Dim** backs the "Datos de ejemplo" capsule.
- **Ink** (ink), **Ink 2** (ink-2), **Ink 3** (ink-3): text in three steps: titles and the sentence; answers and body; notes, footnotes and captions.
- **Rule** / **Rule Strong**: hairlines between rows and in details; field and capsule strokes, chevrons, meter ticks, page dots.

### Map and PDF evidence (`Ink` enum)
The satellite map overlays (`WetlandMap`, route panels) and the PDF evidence report keep the older evidence colours, tuned to sit on a dark Sentinel-2 photo or print paper: map-water, map-water-veg, map-dry, map-alert-red, pdf-paper, pdf-ink (plus the dark ground/panel greys of that enum used only in those renderers). Do not use them on panel screens; do not use `Pal` evidence colours on the satellite basemap.

### Named Rules
**The Evidence Colour Rule.** Blue, pale blue, terracotta and red appear only on pictures, answers and the numbers that describe water. Never as decoration, never as a brand accent, never on a label that is not evidence (the sample-data capsule is deliberately neutral).

**The Light Only Rule.** One light appearance, forced. There is no dark variant to design for; contrast is tuned for sun.

## Typography

**Panel Font:** Atkinson Hyperlegible, self-hosted (Regular + Bold, OFL, registered via `UIAppFonts`), used through `.custom(_:size:relativeTo:)` so it scales with Dynamic Type.
**UI Font:** SF Pro through system text styles (`.headline`, `.body`, `.subheadline`, `.footnote`, `.caption`).
**Record:** SF Pro with monospaced digits for figures in the details ledger and coordinates.

**Character:** a low-vision legibility face for the words a resident must read from arm's length in sun, beside the system face for everything that behaves like iOS.

### Hierarchy
- **Display** (Atkinson Bold, 30pt relative to largeTitle): header band titles, intro panel titles.
- **Sentence** (Atkinson Bold, 27pt relative to title): the one plain sentence under the picture.
- **Headline** (Atkinson Bold, 24pt): sheet titles (wells sheet). SpotCard answers use 23pt.
- **Title** (Atkinson Bold, 21pt relative to title2): section titles on sand, "¿Cómo lo sabemos?", the record title, AR month name.
- **Details figure** (Atkinson Bold, 44pt relative to largeTitle): the percent versus normal, only inside "Ver detalles".
- **UI headline / body / subheadline / footnote** (SF Pro system styles): answer questions, answers, legends, notes. Footnotes carry the honesty notes in ink-3.
- **Widget** uses fixed Atkinson sizes (13 to 16pt) and `minimumScaleFactor` because widgets do not follow the app's Dynamic Type path.

### Named Rules
**The Two Faces Rule.** Atkinson Hyperlegible for panel words (titles and the plain sentence); SF Pro for everything that is UI. No third family.

**The Everything Scales Rule.** Every size is Dynamic Type aware. Fixed-size caps (`.dynamicTypeSize(...)`) are allowed only on secondary band items and the picture's place label so the title stays the largest text.

## Layout

A single scrolling column on sand under a full-width header band. Screen gutters 16pt (scroll content) and 20pt (band, sheets, intro); vertical rhythm 14pt between panels; row padding 14pt; panel padding 16pt (12pt around the lagoon picture).

The Today screen order is fixed: band, picture panel (picture, two-item legend, sentence, trend line), answer list (boats, possible drainage, well water, what comes next, divided by hairlines inset 64pt), "¿Cómo lo sabemos?", the outline report button, the "Ver detalles" panel, the footnote. On first viewport the first answer row peeks above the tab bar.

The Map screen is the full-bleed satellite map under the band, a segmented layer picker floating on a paper plate at the top, and a floating paper card at the bottom (layer legend or SpotCard). Tools (time machine, where water goes, boat route) open as sheets with detents and background interaction enabled, so the map stays pressable.

Dynamic Type: the header band's subtitle and action move below the title at accessibility sizes; the picture legend falls back from a row to a column via `ViewThatFits`.

### Named Rules
**The Fixed Rows Rule.** The answer rows are always the same rows in the same order; changing passes changes their text (with an opacity content transition), never their position.

**The One Action Rule.** Each screen has one primary action: Escuchar on the band (Today), Enviar on Reportar, Siguiente/Empezar on the intro. Everything else is outline, quiet or a system control.

## Elevation & Depth

Flat. No shadows anywhere in the app's own views; depth comes from paper on sand, the cedar frame, and system materials (sheets, the tab bar, menus). Floating map cards are distinguished from the photo by paper and the cedar frame alone.

**The Printed Panel Rule.** Panels are printed, not lifted: paper, a 1.2pt cedar rule at 55%, no shadow.

## Shapes

Gently rounded continuous corners: 10pt for panels, details and text fields; 12pt for buttons, choice tiles and floating map cards; 6pt for the lagoon picture inside its panel; capsules for the band action, sample label and hints; circles for roundels and the band icon button. Water and meters are square cells (1pt corners at most) with small gaps (0.6pt on the picture, 1.5pt in swatches). Drier areas are diagonal hatching on dry-wash, so colour is never the only signal.

**The Whole Cells Rule.** Water is always drawn as whole square cells at the satellite's grain: never smoothed, blurred, contoured or gradient-filled. Vegetated water is a smaller inset cell or a checker swatch.

## Components

### Buttons
- **Primary** (one per screen): forest green, paper text, `.headline`, 12pt corners, min height 50, full width by default; pressed darkens to deep forest and scales to 0.98. Disabled shows at 45% opacity.
- **Outline:** paper fill, green text, 1.5pt green stroke at 50%, 12pt corners, min height 48; pressed fills green wash. Used for "Enviar un reporte" on Today.
- **Quiet:** green semibold text only, 44pt min height (Cerrar, Volver a colocar).
- **Band action:** paper capsule with green label and SF Symbol on the header band (Escuchar, Más menu). `BandButton` is the round 44pt paper icon variant.
- All custom buttons use `PressStyle` (scale 0.97, opacity 0.85, spring 0.25s). Touch targets are 44pt minimum.

### Header Band
Full-width forest green, ignoring the top safe area; title in Display, white; subtitle `.subheadline` at 88% white; a small control trailing the title row and the screen's one action trailing the subtitle row. Stacks at accessibility sizes.

### Panel Card
Paper, 10pt continuous corners, 1.2pt cedar stroke at 55%, padding 16. The answer list and the details panel use the same frame.

### Answer Row (signature)
Roundel (36pt, green; terracotta when flagged areas exist), the question in `.headline` ink, a one-sentence answer in `.body` ink-2, an optional honesty note in `.footnote` ink-3, a rule-strong chevron. The whole row is one button and one accessibility element.

### Roundel
The panel pictogram: a white SF Symbol (semibold, 46% of the disc) on a coloured disc. One weight everywhere. Green by default; the tone may change only to carry evidence.

### Lagoon Picture (signature)
A Canvas of the lagoon window on pale land: rivers as river-line strokes, the refuge boundary dashed cedar, the month's normal water in pale-blue cells, today's water in solid blue cells on top, the village as a small ink square with a paper-backed "Caño Negro" label. Two-item legend under it with cell swatches. **Signature motion:** when the pass changes, today's cells fill in from the lagoon centre outward over 1.1s with a cubic ease-out; with Reduce Motion the cells appear at once. The same picture serves the intro and the wells risk sheet (risk dots: alert red high, terracotta medium, white ring).

### ¿Cómo lo sabemos?
Green-wash box, no frame, antenna roundel, Title heading, body in ink-2, and the next-photo date in green semibold.

### Ver detalles (Details Section and Details Disclosure)
The panel's small print. Closed by default, toggled with the `settle` animation and a rotating chevron. Inside: the record number with the Sample label, track line, the 44pt percent figure toned by verdict, the Meter (31 steps from −30% to +30%, normal band ticked, the reading as a solid block, terracotta below normal, blue above), a ledger of key/value rows with monospaced digits, the pass strip (one bar per photo, terracotta below normal, selected column on green wash), limits and sources. `DetailsDisclosure` is the inline variant used on SpotCard and AR controls.

### Spot Card
Floating paper card (12pt, cedar frame) answering "¿Hay agua aquí?": a cell swatch and the answer as an Atkinson 23pt heading toned by evidence, the flagged-area warning in terracotta when relevant, and confidence, reasons and coordinates behind "Ver detalles".

### Choice Tile
Report observation choice: 46pt roundel and `.headline` label on paper, 12pt corners, min height 112, cedar frame at 45%. Selected: green wash, 2.5pt green stroke, a green checkmark in the corner, `.isSelected` trait.

### Inputs / Fields
Text field on paper, 1pt rule-strong stroke, 10pt corners, padding 14, ink-3 prompt. Settings use the system `Form` with hidden content background over sand.

### Navigation
System `TabView` with SF Symbol tab items, paper tab bar background, green tint. Sheets for settings, report, wells, check detail and map tools; full-screen cover for the camera and the three-page intro (page dots: green active capsule 22pt, rule-strong 8pt dots).

### Sample Label
"Datos de ejemplo": caption semibold ink-2 on a paper-dim capsule with a rule-strong stroke. Neutral by design.

### Widget
A small refuge panel: green rounded band (7pt) with a waves symbol, "Caño Negro" in Atkinson and the date, the plain sentence in Atkinson 15pt, and on medium the recent passes as bars (blue, terracotta below normal) with an up/down line. Lock-screen families use the short phrase and `widgetAccentable` mono bars.

## Do's and Don'ts

### Do:
- **Do** put a green header band on every screen and give each screen exactly one primary action.
- **Do** frame panels in paper with a 1.2pt cedar stroke at 55% on the sand ground.
- **Do** draw water in whole cells; pair every colour with a second signal (cell pattern, hatching, arrow or word).
- **Do** say the answer in one plain Spanish-first sentence (from `Plain`/`L10n`, English as the second language) and put every technical number behind "Ver detalles".
- **Do** label sample flags ("Ejemplo, no es un hallazgo real") and sample data wherever they appear.
- **Do** state the honesty notes in place: the satellite doesn't measure depth; the outlook is not a weather forecast; the wells map is a risk map, not water quality (ask the ASADA or AyA).
- **Do** use system TabView, sheets with detents, segmented pickers, Toggle, Slider and Form; keep 44pt targets and Dynamic Type everywhere.
- **Do** run UI and screenshot tests with `-silent` so read-aloud and alerts make no sound.

### Don't:
- **Don't** add a dark appearance or follow the system dark mode.
- **Don't** use water blue, pale blue, terracotta or red for decoration, brand accents or non-evidence labels.
- **Don't** show depth, metres of water or a level gauge; the 3D level control speaks in words.
- **Don't** put percentages, hectares or scores on the face of a screen outside "Ver detalles" (or the widget's circular complication, which has no room for a sentence).
- **Don't** smooth, contour or gradient-fill water.
- **Don't** add shadows to panels or cards.
- **Don't** introduce a third typeface or set panel words in SF Pro.
