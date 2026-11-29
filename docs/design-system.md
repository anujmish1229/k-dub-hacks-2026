# Town Lens design system

One palette, one typeface and one set of rules for the website (`web/src/index.css`, `web/src/landing/`) and the iPhone app (`ios/TownLens/Design/Theme.swift` on the ios-app branch). A resident moving from the website to the map to the app should never feel they've changed products.

## Colour

Warm light, with lagoon accents. The ground is paper, surfaces are white, text is green-black ink, and one green is the only action colour. Blue and terracotta appear only where they say something about water.

| Role | Hex | Web token | iOS |
|---|---|---|---|
| Ground (page) | `#F5F2EA` | `--background` | `Pal.sand` |
| Surface (cards, panels, sheets) | `#FFFFFF` | `--panel` | `Pal.paper` |
| Surface, quiet | `#FAF8F3` | `--panel-2` | `Pal.paperDim` |
| Hover / selected fill | `#EFEADF` | `--secondary` | |
| Line | `#E3DDD0` | `--border` | `Pal.rule` |
| Line, strong (card edges, inputs) | `#CFC7B6` | `--border-strong` | `Pal.ruleStrong` |
| Ink (text) | `#15201B` | `--foreground` | `Pal.ink` |
| Ink, secondary | `#55605A` | `--muted-foreground` | `Pal.ink2` |
| Ink, meta | `#66706A` | `--faint` | `Pal.ink3` |
| Action (buttons, links, active) | `#1E5B45` (technical side); `#0E5A6A` lagoon teal on the residents side and in the iPhone app | `--action` | `Pal.green` (teal) |
| Action, pressed | `#164634` | `--action-deep` | `Pal.greenDeep` |
| Action, wash (selected tile) | `#E4EEE8` | `--action-wash` | `Pal.greenWash` |
| Water (data) | `#2B6CB0` | `--water` | `Pal.water` |
| Water, normal month (data) | `#A9C6E6` | | `Pal.waterPale` |
| Water as text | `#1F5A99` | `--water-ink` | `Pal.waterInk` |
| Drier / possible drainage (data) | `#B4532A` | `--dry` | `Pal.dry` |
| Alert | `#C0392B` | `--danger` | `Pal.alert` |
| Land (map pictures) | `#E9ECDF` | | `Pal.land` |

Rules:
- **One action colour.** Green means "you can press this". It is never used for decoration or data.
- **Data colours mean one thing each.** Blue is water, terracotta is drier than normal or possible drainage, red is an alert. A number is coloured only when the data says so.
- **Never colour alone.** Water under vegetation is drawn as sparse cells and drainage as hatching, so no reading depends on hue.
- The satellite photo is shown lightly desaturated, not dimmed to grey. Lines and labels drawn over it stay white with a dark halo.

## Type

- **Atkinson Hyperlegible** (Braille Institute, OFL) everywhere: headings, the plain sentence, body, buttons. Bold for headings and the sentence, regular for body. Its slashed zero is a legibility feature, kept on purpose.
- **IBM Plex Mono** (web) / monospaced digits (iOS) only for record data: dates in metadata, hectares in tables, codes.
- iOS: every size follows Dynamic Type. At accessibility sizes the top of each screen stacks (title, date, action) and the title stays the largest text.

## Shapes and surfaces

- Cards: white, 1px line, 14–16pt radius, at most a soft long shadow on the one hero picture. No nested cards.
- Buttons are pills. Primary: action green with white text. Secondary: 2px ink outline, ink text, fills with ink when pressed or hovered.
- The top of every screen is paper with a hairline under it: the wordmark or screen title on the left, the language and one action on the right. No coloured bands.

## What not to do

These are the patterns that make an interface feel machine-made, and they are out:
- Icons inside rounded squares or circles as decoration (feature tiles, answer rows, onboarding).
- Numbered step cards (01, 02, 03) and rows of big floating numbers with small labels.
- Eyebrow labels above headings.
- Gradients, glass and glow.

Instead, show the product: the lagoon picture drawn from the real maps, the method as this pass's own four maps, the proof as a sourced table, a report as the result card residents actually see. Where a visual mark is needed, use the data's own grammar: water cells, the drainage hatch.

## Writing

Plain words, Spanish first. Say what the data says and no more: radar never measures depth, the outlook is not a forecast, possible drainage needs checking on the ground, the well map is a risk map. Numbers sit behind "Ver detalles" / "See details" for whoever wants them.

## Pages and screens

- Web: `/` entry (two halves: residents, technical; the choice is remembered), `/hoy` residents, `/tech` technical, `/map/…` the map app, all on these tokens. One footer for the landing pages: link columns, the wordmark large, the limits line next to the language.
- iPhone: Hoy, Mapa, Reportar, En 3D, the intro, Settings (system form), the widget (paper, ink, the same sentence).

## The residents' side and the iPhone app

The residents' page (`/hoy`) and the iPhone app share one look, a weather app for the wetland: a sky hero whose
gradient follows the water's condition (deeper blue with more water, toward the colour of exposed shore with less,
grey without data), three readings across its foot, status words in their own colours (Se ve bien, Revise primero,
Para saber), stamped map cards, activity pills, and local updates as pinned notes.
