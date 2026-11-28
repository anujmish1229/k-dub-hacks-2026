// Colour coding for numbered zones: each trouble-ahead zone (T1…), each place losing its water (D1…) and each
// drainage flag (PD-01…) gets its own colour, the same in its list swatch, its hatch on the map, its map label and
// the report maps. Water stays blue, farmland green and homes red / amber (by risk): those colours mean a kind of
// thing, so the zones never use them.
//
// The order is the dataviz reference palette's (dark steps) without its blue and green, checked with the skill's
// validator on the dark map: every adjacent pair clears the colour-blind (ΔE ≥ 8) and normal-vision (≥ 15) floors.
// Past three colours on one map no palette can keep every pair apart, so every zone also carries its ID label
// (T1, D2…): colour is never the only cue.
export const ZONE_COLORS = ["#d95926", "#199e70", "#c98500", "#d55181", "#9085e9"] as const;

/** the colour for the n-th zone of a list (0-based); a sixth zone and beyond fall back to the plain dry ochre */
export const zoneColor = (n: number) => ZONE_COLORS[n] ?? "#d29a4e";

export const hexRgb = (hex: string): [number, number, number] => {
  const v = parseInt(hex.slice(1), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
};

/** a 45° hatch swatch in a colour, for list rows and legends */
export const hatchStyle = (color: string, angle = 45) => ({ background: `repeating-linear-gradient(${angle}deg, ${color} 0 2px, transparent 2px 4px)` });
