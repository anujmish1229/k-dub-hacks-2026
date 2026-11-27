---
version: 1
slug: "web-src-app-tsx"
primary_target: "web/src/App.tsx"
related_targets: []
---

# Surface brief: Town Lens map app (/)

**Mode:** Operate. **Audience:** Caño Negro community association and residents (Spanish, phones, outdoors); SINAC rangers via the evidence report; judges via the demo.
**Task:** read the wetland's state for the latest radar pass vs normal, inspect any spot ("¿Hay agua aquí?"), compare passes, see possible-drainage flags, generate the evidence report.
**States:** loading data, latest pass, older pass selected, hovering/locked spot, flag selected, no data for a spot, placeholder/sample data (must be labelled "Datos de ejemplo" until real outputs exist), mobile.
**Constraints:** every number shows its pass, satellite and source; limits always visible; never name landowners; Spanish first with EN toggle.

## Direction contract

THESIS: Every radar pass is a numbered, dated, sourced record (an acta), shown the way Pathfinder shows a biopsy plan: the subject full-bleed, one floating instrument card with one big number, and a single bottom toolbar. Refuses the GIS default of map + layer sidebar + KPI cards.

OWN-WORLD: User-pinned to Pathfinder (pathfinder-sigma-six.vercel.app), fused with Inklit's discipline. Pure black ground, near-black floating panels with 1px hairlines, no shadows or glow. EB Garamond (italic for titles and the brand, roman for body), IBM Plex Mono for record numbers, dates, coordinates and distances. Square-cornered white primary buttons. Radar drawn as 1-bit dither dots (Pathfinder's hero grammar). Colour is evidence only: water blue, water-under-vegetation hatched blue, possible drainage ochre, alerts amber/red. Italic "Guía de planificación" footnote always visible.

STORY: The visitor sees the wetland under the clouds through the lens, reads one big number (water vs normal) and a plain-Spanish verdict, checks any spot with reasons, finds flagged areas, and leaves with a report to send to SINAC.

FIRST VIEWPORT: Desktop: full-bleed map with cloud layer and the x-ray lens live. Top-left: italic "Town Lens" mark + "Caño Negro, Los Chiles". Left floating acta card: record number, poster-size % vs normal with a dotted meter, key/value rows (italic muted keys), a mono-numbered list of facts. Top-right: segmented control (Resultado · Radar · Lente). Right: pass panel with every NISAR pass as a bar. Bottom centre: toolbar with "Generar informe" as the only white button, then Posible drenaje · ¿Cómo lo sabemos? · Para residentes. Bottom-left italic footnote. Mobile (installable web app): map on top, acta in a scrolling pane below it (a fixed split rather than a draggable bottom sheet: one-handed use outdoors, and no drag gesture fighting the map pan), the toolbar becomes a bottom tab bar (Estado, Mapa, Reportar, Alertas). The segmented control also carries Histórico (real JRC 1984 to 2021 layer). Under the lens the classified result shows by default, drawn in Pathfinder's dot grammar (dense blue dots for open water, sparse light-blue dots for water under vegetation) over the dimmed photo; the Radar view carries the 1-bit dither. The sample label is neutral ink with a hairline, never an evidence colour. A one-line lens hint sits above the toolbar in the same panel material. Every sample figure carries a visible "Datos de ejemplo" label in the first viewport.

FORM: El Acta (field inspection record), position 3 of 7 (1 hydrographic chart, 2 gauge staff, 3 field record, 4 tide table, 5 bird field-guide plates, 6 seismograph strip, 7 herbarium label), materials re-pinned by the user to Pathfinder. Seed key faee3ebd. Raises: pass strip (datamatics), ruled apparatus (centre rail), type is the state (metro), strict numbering (catalog). Signature interaction: the x-ray lens cutting cloud to reveal dithered radar or the classified result, with the spot card reading the pixel under it; I–VII "¿Cómo lo sabemos?" steps with "0 / 7 vistos". Motion: exponential ease-out, numbers settle on pass change.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
