---
name: Town Lens
description: Every radar pass over the Caño Negro wetland as a numbered, dated, sourced field record, read through a lens that cuts the clouds.
colors:
  ground: "#000000"
  panel: "#0c0c0c"
  panel-raised: "#151515"
  selected-fill: "#1c1c1c"
  hairline: "#262626"
  hairline-strong: "#3a3a3a"
  bone-ink: "#f2f0ea"
  muted-ink: "#a3a09a"
  faint-ink: "#8a8781"
  water: "#2f8ad6"
  water-ink: "#8ab6ff"
  water-under-vegetation: "#7fb0ff"
  drainage-ochre: "#d29a4e"
  alert-amber: "#f5a524"
  alert-red: "#ef5a5f"
  report-paper: "#fbfaf7"
  report-ink: "#111111"
typography:
  display:
    fontFamily: "EB Garamond, Iowan Old Style, Georgia, serif"
    fontSize: "108px"
    fontWeight: 400
    lineHeight: 0.86
    letterSpacing: "-0.03em"
    fontFeature: "\"lnum\""
  headline:
    fontFamily: "EB Garamond, Iowan Old Style, Georgia, serif"
    fontSize: "24px"
    fontWeight: 400
    lineHeight: 1.25
  title:
    fontFamily: "EB Garamond, Iowan Old Style, Georgia, serif"
    fontSize: "19px"
    fontWeight: 400
    lineHeight: 1.3
  body:
    fontFamily: "EB Garamond, Iowan Old Style, Georgia, serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.375
    fontFeature: "\"kern\", \"liga\", \"onum\""
  label:
    fontFamily: "EB Garamond, Iowan Old Style, Georgia, serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.375
  record-mono:
    fontFamily: "IBM Plex Mono, ui-monospace, SF Mono, Menlo, monospace"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.4
    fontFeature: "\"tnum\", \"lnum\""
  record-mono-small:
    fontFamily: "IBM Plex Mono, ui-monospace, SF Mono, Menlo, monospace"
    fontSize: "11px"
    fontWeight: 400
    lineHeight: 1.6
    fontFeature: "\"tnum\", \"lnum\""
rounded:
  none: "0px"
  lens: "9999px"
spacing:
  hair: "2px"
  xs: "4px"
  sm: "8px"
  md: "12px"
  panel-x: "20px"
  gutter: "24px"
components:
  button-primary:
    backgroundColor: "{colors.bone-ink}"
    textColor: "{colors.ground}"
    rounded: "{rounded.none}"
    padding: "8px 16px"
    typography: "{typography.body}"
  button-primary-hover:
    backgroundColor: "#ffffff"
    textColor: "{colors.ground}"
  button-outline:
    backgroundColor: "{colors.ground}"
    textColor: "{colors.bone-ink}"
    rounded: "{rounded.none}"
    padding: "6px 12px"
  button-outline-hover:
    backgroundColor: "{colors.selected-fill}"
  segmented-item:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.muted-ink}"
    rounded: "{rounded.none}"
    padding: "6px 14px"
  segmented-item-active:
    backgroundColor: "{colors.bone-ink}"
    textColor: "{colors.ground}"
  panel-card:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.bone-ink}"
    rounded: "{rounded.none}"
    padding: "14px 20px"
  spot-card:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.bone-ink}"
    rounded: "{rounded.none}"
    width: "280px"
  sample-label:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.muted-ink}"
    rounded: "{rounded.none}"
    padding: "1px 6px"
  footnote-plate:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.muted-ink}"
    rounded: "{rounded.none}"
    padding: "4px 10px"
  tab-bar-item:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.faint-ink}"
    padding: "10px 0"
  tab-bar-item-active:
    textColor: "{colors.bone-ink}"
---

# Design System: Town Lens

## Overview

**Creative North Star: "The Acta Under the Lens"**

Town Lens is a black instrument world. The wetland photograph runs full-bleed under a cloud layer; everything the reader holds sits on near-black floating plates drawn with 1px hairlines, square corners and no shadow. The grammar is user-pinned to Pathfinder (pathfinder-sigma-six.vercel.app): the subject edge to edge, one floating instrument card carrying one poster-size number, a single bottom toolbar, radar drawn as 1-bit dither dots. Inklit's discipline governs the finish: hairlines rather than fills, italic for names and keys, roman for statements, mono only for record numbers, dates, coordinates and areas.

Each radar pass is an acta, a numbered field-inspection record. The record card leads with its number, date, satellite track and time, then one figure (water vs normal), a dotted meter, a plain-language verdict, ruled key/value rows, numbered flags, and sources and limits behind one link. Density is that of a ledger page: tight vertical rhythm (1 to 3px between rows), generous horizontal padding (20px), and hairline rules between groups rather than gaps.

Colour is evidence and nothing else. The whole interface is bone on black; blue appears only where the radar reads water, ochre only where something is drier or possibly drained, amber and red only for alerts. Sample figures carry a neutral "Datos de ejemplo" label in ink and hairline, never in an evidence colour.

**Key Characteristics:**
- Pure black ground, near-black plates, 1px hairlines, zero radius, zero shadow.
- EB Garamond throughout (italic for titles, brand and keys; roman for statements); IBM Plex Mono for record data.
- One poster-size number per view, tinted only when the evidence says so.
- Radar and classification drawn in dot grammar (square dots on a fixed grid), with hatching so colour is never the only signal.
- One white button per surface; every other control is muted ink that brightens.
- Exponential ease-out; numbers settle on pass change.

## Colors

A monochrome bone-on-black instrument with a strict evidence palette: four hues, each bound to one meaning.

### Primary
- **Bone Ink** (bone-ink): all primary text, the fill of the single primary button and the active segment, the focus ring, the dashed refuge boundary on the map. Warm off-white, never pure white at rest; pure white (#ffffff) is the hover state only.

### Secondary (evidence: water)
- **Radar Water** (water): open water. River lines, the dense dot fill for open water under the lens, pass-strip bars, the caret, the wave stroke in the mark.
- **Water Ink** (water-ink): water as text. The headline figure and deltas when wetter than normal, spot-card titles for water; a lighter step of the same hue so type stays legible on black.
- **Water Under Vegetation** (water-under-vegetation): flooded forest and marsh. Always drawn as sparse dots or 135-degree hatching, never as a flat fill, so it separates from open water without relying on hue.

### Tertiary (evidence: drier, drainage, alerts)
- **Drainage Ochre** (drainage-ochre): drier than normal and possible drainage. The headline figure and meter block when below the normal band, pass-strip bars below normal, flag IDs, 45-degree hatching on flagged polygons, "verify on the ground" lines.
- **Alert Amber** (alert-amber) and **Alert Red** (alert-red): reserved for alert and error states (an AI failure line uses amber today); each has a 12% wash.

### Neutral
- **Ground** (ground): page, map background, phone shell, theme and manifest colour.
- **Panel** (panel): every floating plate, toolbar, segmented control, tab bar, spot card.
- **Panel Raised** (panel-raised): row hover and the focused row in lists.
- **Selected Fill** (selected-fill): the selected pass column and outline-button hover.
- **Hairline** (hairline): default 1px border and internal rules.
- **Hairline Strong** (hairline-strong): outline buttons, input frames, the spot card edge, the sample label, normal-band rules in the pass strip, the toolbar divider.
- **Muted Ink** (muted-ink): italic keys, secondary lines, inactive controls.
- **Faint Ink** (faint-ink): metadata, coordinates, source IDs, notes, inactive tab labels.
- **Report Paper / Report Ink** (report-paper, report-ink): the printable evidence report only; it inverts to a paper document with black rules.

### Named Rules
**The Evidence-Only Rule.** A hue appears only where the data says so: blue is water, ochre is drier or drained, amber/red is an alert. Chrome, brand and labels are bone, muted or faint ink. The sample label is never coloured.

**The Hatch Rule.** Water under vegetation and possible drainage are always patterned (dots or hatching), so no reading depends on colour alone.

## Typography

**Display Font:** EB Garamond (with Iowan Old Style, Georgia)
**Body Font:** EB Garamond (with Iowan Old Style, Georgia)
**Label/Mono Font:** IBM Plex Mono (with ui-monospace, SF Mono, Menlo)

**Character:** A field ledger typeset by a printer: Garamond's italic names things and its roman states them, with old-style figures in prose and lining tabular mono wherever a number is a record.

### Hierarchy
- **Display** (400, 108px desktop, clamp(104px, 30vw, 128px) phone, 0.86, -0.03em, lining figures): the one figure per view, water vs normal on the acta. Nothing else is this size.
- **Headline** (400 italic, 24px; 26 to 30px for the report form and the "¿Cómo lo sabemos?" step title, 1.25): panel titles.
- **Title** (400 italic, 19px): the record heading ("Acta 25"); the brand mark sets at 25px italic, line-height 1.
- **Body** (400 roman, 16px, 1.375; 18px for the verdict and the phone primary action; 19px, 1.45 for the residents' summary): statements, list items, toolbar labels (17px).
- **Label** (400 italic, 15 to 16px, muted ink): keys in key/value rows, captions, the hint plate and the "Guía de planificación" footnote (14px).
- **Record mono** (IBM Plex Mono 400, 12.5 to 13px, tabular lining): hectares, track codes, flag IDs, step counts.
- **Record mono small** (IBM Plex Mono 400, 11px, faint ink): coordinates, pass totals, report metadata.

### Named Rules
**The Italic Names, Roman States Rule.** Titles, the brand, keys and notes are italic; values, verdicts and instructions are roman.

**The Mono Is Data Rule.** IBM Plex Mono is used only for record numbers, dates in metadata, coordinates, codes and areas, always tabular. Never for prose, buttons or headings.

## Layout

Desktop is a full-bleed map with plates floating at a 24px gutter: the brand plate and acta card on the left (340px wide, acta starting at 100px from the top and scrolling inside its own max height), the view and language segmented controls top-right, the pass strip (300px) or one tool panel (360 to 380px) on the right, the toolbar centred 24px from the bottom, the footnote plate bottom-left, and a one-line hint plate 92px from the bottom above the toolbar. The map's camera padding mirrors these plates so the lagoon stays in the open centre.

Phone (below 768px) is a fixed split, not a sheet: header with mark and language control, the map at 38dvh between hairlines (expanding to the full flex height on the Mapa tab), a scrolling pane below holding acta, pass strip, residents and steps separated by hairline rules, and a four-column bottom tab bar respecting safe-area insets. Plates lose their outer border on phone; the hairline rules between sections carry the structure.

Spacing rhythm: 20px horizontal padding inside plates, 12 to 16px vertical between groups, 1 to 3px between ledger rows, 8 to 12px between floating plates, 2px between pass bars.

## Elevation & Depth

Flat. No drop shadows, no glow, no blur on plates. Depth comes from three sources only: the photo dimmed and desaturated beneath the plates, near-black plates sitting on it with a hairline edge, and the lens, a circular mask ringed by a 1px near-white line that cuts the cloud layer to reveal the classified result or the radar dither. Map labels carry a dark text halo so they read over imagery; that halo belongs to cartography and never to interface plates.

### Named Rules
**The Hairline Not Shadow Rule.** A plate is separated from the map by its panel fill and a 1px hairline, never by a shadow.

## Shapes

Square everywhere: plates, buttons, segmented controls, inputs, labels, MapLibre controls and the attribution box are all redrawn at 0 radius. The only circle is the lens. Pattern shapes are part of the form language: square dots on a fixed 3 to 4px grid for radar and classification, 1.5px hatch lines at 135 degrees (vegetation) and 45 degrees (drainage), a dotted meter of 2px dots with hairline ticks for the normal band and a solid 7px block for the reading, and a dashed (3/3) boundary line for the refuge.

## Components

### Buttons
- **Shape:** square (0px).
- **Primary:** bone-ink fill, black text, 8px by 16px, 17px roman; one per surface ("Generar informe", "Siguiente", "Imprimir"). Phone variant is full width, 12px vertical, 18px.
- **Hover / Focus:** fill goes to pure white; focus is a 2px bone outline offset 2px. Disabled drops to 40% opacity.
- **Outline:** hairline-strong border on black or panel, bone text; hover fills with selected-fill.
- **Toolbar items:** text-only, muted ink brightening to bone on hover; when a tool is open it turns italic bone with a 6px-offset underline.

### Chips (if used)
- **Sample label:** "Datos de ejemplo" in 12.5px roman muted ink inside a hairline-strong 1px frame, set beside the record heading. Neutral, never an evidence colour.

### Cards / Containers
- **Corner Style:** 0px.
- **Background:** panel.
- **Shadow Strategy:** none (see Elevation).
- **Border:** 1px hairline; the spot card uses hairline-strong because it floats over imagery.
- **Internal Padding:** 20px horizontal, 14 to 16px top; groups split by full-width hairline rules.

### Inputs / Fields
- **Style:** transparent field inside a 1px hairline-strong frame, 16px roman, faint placeholder, the submit as an attached square primary button.
- **Focus:** the frame turns bone (focus-within).
- **Error / Disabled:** errors as an italic amber line beneath; disabled controls at 40% opacity.

### Navigation
- **Segmented control:** a hairline-framed panel strip of 16px roman items, 6px by 14px; inactive muted ink, active inverts to bone fill with black text. Used for view (Lente, Resultado, Radar, Histórico) and language (ES, EN).
- **Phone tab bar:** four columns on panel above a hairline, 20px outline icons (1.4 stroke, 1.8 when active) over 14px labels; active is bone and italic, inactive faint.

### Acta card (signature)
Record heading (italic title + sample label + date), source line with mono track code, the display figure, a muted "vs normal" line, the dotted meter (31 cells, one per 2%), the verdict in 18px roman, then ruled key/value rows (italic muted keys left, mono values right), numbered flags (ochre mono IDs), and a single "Fuentes y límites" link that discloses source IDs and limits.

### Pass strip (signature)
Every pass as a 9px column: a 3px bar (5px when selected) in water blue, ochre when below normal, set against a hairline-ruled normal band; three-letter month marks under the first pass of each month; an italic legend beneath.

### Spot card and lens (signature)
A 120px-radius lens follows the pointer and cuts the cloud layer; a 280px spot card reads the pixel under it: swatch in the evidence pattern, a 21px verdict in the evidence ink, confidence row, reasons under a hairline, coordinates in faint mono. Click locks it.

### Steps I to VII
Roman numerals in a ruled seven-cell row (active inverts to bone, seen is bone, unseen faint), a method / reliability / check definition list, and a mono "n / 7 vistos" counter.

## Do's and Don'ts

### Do:
- **Do** keep every plate on panel (#0c0c0c) with a 1px hairline and 0px radius.
- **Do** give each surface one bone-filled primary button and leave every other control as muted text or a hairline outline.
- **Do** colour a number only when the evidence says so: water-ink when wetter, drainage ochre when drier, bone when normal.
- **Do** pattern vegetation water and drainage (dots or hatching) so colour is never the only signal.
- **Do** set record data (hectares, codes, coordinates, dates in metadata) in IBM Plex Mono with tabular figures, and keys in italic muted Garamond.
- **Do** show every sample figure with the neutral "Datos de ejemplo" label and keep the italic "Guía de planificación" footnote visible.
- **Do** animate with the exponential ease-out (cubic-bezier(0.16, 1, 0.3, 1)); numbers settle in 520ms on pass change; respect reduced motion.

### Don't:
- **Don't** add drop shadows, glows or rounded corners to plates, buttons or controls.
- **Don't** use blue, ochre, amber or red for chrome, branding, links or the sample label.
- **Don't** build the GIS default of a layer sidebar plus KPI cards; one acta card, one number, one toolbar.
- **Don't** use mono for prose, buttons or headings.
- **Don't** draw radar as a smooth heatmap; it is square dots on a fixed grid.
