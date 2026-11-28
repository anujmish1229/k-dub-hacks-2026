---
version: 1
slug: "ios-townlens"
primary_target: "ios/TownLens"
related_targets: []
---

# Town Lens iPhone app (residents)

Scope: the whole iOS app (ios/TownLens): Hoy, Mapa, Reportar, En 3D, first-launch intro, settings, report sheet, widget. Mode: Operate.

Audience: Caño Negro residents, boat guides, fishers; Spanish, outdoors in sun, no remote-sensing background. Secondary: SINAC rangers and hackathon judges, served through "Ver detalles" and the PDF. Job: know in seconds whether the lagoon has its normal water, what it means for boats, drainage and wells, and report what they see. Constraints: no depth claims, sample flags labelled, outlook is not a forecast, light appearance only (user decision), HIG structure (system tab bar, sheets, Dynamic Type, 44 pt targets).

## Direction contract

THESIS: Every screen is one of the refuge's own SINAC interpretive panels: one big picture, one plain sentence, a few captioned answers, the technical credits as small print. It refuses the dashboard of numbers and the dark instrument record the web app uses.

OWN-WORLD: Printed panel paper (#FBF8F1) on a sand ground, a SINAC forest-green header band (#2E5E3E) with white type, a thin cedar rule (#8A5A36) framing panels, ink #1C2420. Evidence colours only on the picture and answers: water #1F6FB8, normal water pale blue cells, drier terracotta #B5541E. Atkinson Hyperlegible (chosen for low-vision and outdoor legibility) for panel titles and the big sentence; SF Pro for UI; SF Symbols as the pictogram set, one weight. Water is always drawn in whole cells.

STORY: The resident opens the app and reads "La laguna tiene la mitad del agua que suele tener en noviembre" under a picture of today's water against a normal November, sees whether it's going up or down, then four fixed answers (boats, possible drainage, well water, what comes next). They can listen to it, report what they see, or open the details.

FIRST VIEWPORT: Green header band ("La laguna hoy", the date) full width. Below, a panel holding the lagoon picture (about 45% of the viewport height): pale land, normal-November water in pale cells, today's water in solid blue cells, village dot and name, a two-item legend. Under it, the sentence in 26 pt Atkinson Bold, then the trend line with an arrow. The first answer row peeks above the tab bar. The primary action, "Escuchar", sits in the header band.

FORM: The refuge interpretive panel, position 3 on the ordered list (after the dock conditions board and CNE alert colours; the dock level gauge was removed for implying depth). Seed key 614bed08. Raises: fixed rows that never move between passes (split-flap); one picture owns the top (Saville); water drawn in whole cells (Crouwel).

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

Signature interaction: when a different pass is chosen (or a new one arrives), today's water cells fill in over the normal outline from the lagoon outward, and the answers settle in place without the rows moving.
