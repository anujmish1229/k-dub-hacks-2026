// The future: a month-by-month projection of the water, for the whole site or a drawn area, under conditions the
// person picks, with a projected water map for every month and the places expected to dry out ("trouble ahead").
//
// What it stands on, and what it is not:
//   - each calendar month's normal, per cell and in hectares, from the site's NASA OPERA monthly maps (about two
//     years at the watched wetlands): how often each cell held water in that month, and how much water there was;
//   - today's difference from normal (the latest monthly map against its month's normal);
//   - the conditions: weather (usual / dry year / wet year), whether today's dryness fades or continues, and
//     water use upstream (same / more / less), combined as a shift from normal that grows or fades month by month;
//   - a map for each future month made by filling the cells most often wet in that calendar month first (JRC
//     1984-2021 breaks ties) until the projected hectares are reached. Water never goes where it was never seen.
// It is a projection from patterns, not a weather forecast: nobody can forecast rainfall a year ahead, which is
// why the band widens with every month and the conditions are choices, not predictions.
import type { Grids } from "./area";
import { CARRY, loadHistory, pixels, type History } from "./frames";
import { cellHa, type LonLat } from "./sim";
import { boxOf, centreOf, components } from "./risk";
import { hexRgb, zoneColor } from "./palette";

export type Weather = "usual" | "dry" | "wet";
export type Trend = "fades" | "continues";
export type Use = "same" | "more" | "less";
export type Conditions = { weather: Weather; trend: Trend; use: Use };

/** How far each condition moves the water from normal once it has fully set in. These are ILLUSTRATIVE scenarios,
 *  round numbers inside the range this site has actually seen (see `record` on the projection: at Caño Negro,
 *  months in 2024-2026 ran from −84% to +53% of normal). Nobody publishes how much water is taken upstream, so the
 *  use shifts are illustrative too. The panel says so next to the controls. */
export const WEATHER_SHIFT: Record<Weather, number> = { usual: 0, dry: -0.35, wet: 0.3 };
export const USE_SHIFT: Record<Use, number> = { same: 0, more: -0.15, less: 0.1 };
const FADE = 0.7; // how fast the dry/wet-year and use shifts set in
/** How much of today's difference from normal is left k months ahead when it fades: the outlook's 70 / 45 / 25%
 *  (lib/frames.ts, and the iPhone app's "¿Qué viene?"), then easing off. Months 1-3 of the default projection are
 *  the outlook's numbers. */
const carry = (k: number) => (k <= CARRY.length ? CARRY[k - 1] : CARRY[CARRY.length - 1] * Math.pow(0.6, k - CARRY.length));

export type FutureMonth = {
  month: string; // YYYY-MM
  k: number; // months ahead
  /** projected open water in the chosen area, and the band around it */
  ha: number;
  lowHa: number;
  highHa: number;
  /** that calendar month's normal in the area (median, range) */
  normalHa: number;
  normalLowHa: number;
  normalHighHa: number;
  /** the shift from normal the conditions give this month */
  shift: number;
  /** hectares normally wet this month but projected dry, in the area */
  dryHa: number;
};
/** A month's projected map, drawn on demand: water blue, normally-wet-but-dry ochre hatch, unusual water light
 *  hatch (`url`); and water alone for the 3D morph (`water`). */
export type FutureImage = { url: string; water: string };
export type TroubleZone = {
  id: string;
  cells: number[];
  ha: number;
  at: LonLat;
  box: [number, number, number, number];
  /** index (into months) of the first month it is projected dry, and for how many months */
  firstK: number;
  months: number;
  /** the frame (1 = the first month ahead) when most of it is dry: where "what could happen" stops */
  peakK: number;
  /** its colour: list swatch, map hatch and label (lib/palette.ts) */
  color: string;
};
/** The site's own record, for scale: monthly open water against normal, 2024 onwards (months with a normal of
 *  100 ha or more, so the dry-season trickle doesn't swamp it). */
export type Record_ = { n: number; p10: number; p90: number; min: { month: string; v: number }; max: { month: string; v: number } };
export type Projection = {
  now: { month: string; ha: number; normalHa: number; shift: number };
  /** true when the numbers use the same monthly normal as the outlook (whole site, history.json) */
  sameAsOutlook: boolean;
  record: Record_ | null;
  months: FutureMonth[];
  trouble: TroubleZone[];
  /** how many past monthly maps the normals stand on */
  basis: number;
  /** the map for months[k - 1] (k = 1 is next month); k = 0 is the latest real monthly map */
  image: (k: number) => FutureImage;
};

type Base = {
  hist: History;
  frames: { month: string; wet: Uint8Array }[];
  /** per calendar month (1-12): how often each cell was wet, 0-255 */
  freq: Map<number, Uint8Array>;
  /** per calendar month: cells ordered from most to least likely wet (only cells ever wet) */
  order: Map<number, Int32Array>;
};
let baseP: { key: string; p: Promise<Base | null> } | null = null;

async function loadBase(g: Grids, key: string): Promise<Base | null> {
  if (baseP && baseP.key === key) return baseP.p;
  const p = (async () => {
    const hist: History | null = await loadHistory();
    if (!hist || !hist.frames.length) return null;
    const N = g.w * g.h;
    const frames: Base["frames"] = [];
    for (const f of hist.frames) {
      const px = await pixels(f.png).catch(() => null);
      if (!px) continue;
      const wet = new Uint8Array(N);
      for (let r = 0; r < g.h; r++)
        for (let c = 0; c < g.w; c++) {
          const pc = px.w === g.w ? c : Math.floor((c / g.w) * px.w);
          const pr = px.h === g.h ? r : Math.floor((r / g.h) * px.h);
          wet[r * g.w + c] = px.data[(pr * px.w + pc) * 4 + 3] > 0 ? 1 : 0;
        }
      frames.push({ month: f.month, wet });
    }
    const freq = new Map<number, Uint8Array>();
    for (let m = 1; m <= 12; m++) {
      let use = frames.filter((f) => Number(f.month.slice(5, 7)) === m);
      // a calendar month with no map borrows its neighbours
      for (let d = 1; !use.length && d <= 6; d++) use = frames.filter((f) => [((m - 1 + d) % 12) + 1, ((m - 1 - d + 12) % 12) + 1].includes(Number(f.month.slice(5, 7))));
      const fq = new Uint8Array(N);
      if (use.length)
        for (let i = 0; i < N; i++) {
          let s = 0;
          for (const f of use) s += f.wet[i];
          fq[i] = Math.round((s / use.length) * 255);
        }
      freq.set(m, fq);
    }
    return { hist, frames, freq, order: new Map() };
  })();
  baseP = { key, p };
  return p;
}

/** Cells for calendar month m, most likely wet first: that month's frequency, then the long record, then low ground. */
function orderFor(base: Base, g: Grids, m: number): Int32Array {
  const hit = base.order.get(m);
  if (hit) return hit;
  const fq = base.freq.get(m)!;
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < g.elev.length; i++) {
    lo = Math.min(lo, g.elev[i]);
    hi = Math.max(hi, g.elev[i]);
  }
  const span = Math.max(1, hi - lo);
  const idx: number[] = [];
  const score = new Float32Array(g.w * g.h);
  for (let i = 0; i < score.length; i++) {
    const s = 0.65 * (fq[i] / 255) + 0.35 * (g.occ[i] / 100);
    if (s <= 0) continue;
    score[i] = s - 0.002 * ((g.elev[i] - lo) / span);
    idx.push(i);
  }
  idx.sort((a, b) => score[b] - score[a]);
  const out = Int32Array.from(idx);
  base.order.set(m, out);
  return out;
}

const addMonths = (ym: string, k: number) => {
  const y = Number(ym.slice(0, 4)), m = Number(ym.slice(5, 7)) - 1 + k;
  return `${y + Math.floor(m / 12)}-${String((m % 12) + 1).padStart(2, "0")}`;
};

/** The record for scale (see Record_). */
function recordOf(h: History): Record_ | null {
  const a = h.frames
    .map((f) => ({ month: f.month, n: h.normal[String(Number(f.month.slice(5, 7)))], ha: f.openWaterHa }))
    .filter((x) => x.n && x.n.medianHa >= 100)
    .map((x) => ({ month: x.month, v: x.ha / x.n.medianHa - 1 }));
  if (a.length < 6) return null;
  const s = [...a].sort((p, q) => p.v - q.v);
  const pct = (p: number) => {
    const k = (s.length - 1) * p, f = Math.floor(k), c = Math.min(f + 1, s.length - 1);
    return s[f].v + (s[c].v - s[f].v) * (k - f);
  };
  return { n: s.length, p10: pct(0.1), p90: pct(0.9), min: s[0], max: s[s.length - 1] };
}

/**
 * `wholeSite`: the area is the site's own outline. Then the area's numbers use the same monthly normal and the same
 * "today" as the outlook (history.json: OPERA open water inside the outline), so with usual conditions and a fading
 * difference the first three months ARE the outlook's. A drawn area has no such normal and uses its own maps.
 */
export async function project(g: Grids, siteKey: string, region: Uint8Array | null, horizon: number, cond: Conditions, wholeSite = false): Promise<Projection | null> {
  const base = await loadBase(g, siteKey);
  if (!base || !base.frames.length) return null;
  const N = g.w * g.h;
  const ha1 = cellHa(g);
  const inR = (i: number) => !region || region[i] === 1;

  // each calendar month's normal: water in the area on each past map of that month (and across the whole box,
  // which drives the map fill)
  const byMonth = new Map<number, { area: number[]; all: number[] }>();
  for (const f of base.frames) {
    let a = 0, all = 0;
    for (let i = 0; i < N; i++)
      if (f.wet[i]) {
        all++;
        if (inR(i)) a++;
      }
    const m = Number(f.month.slice(5, 7));
    const e = byMonth.get(m) ?? { area: [], all: [] };
    e.area.push(a * ha1);
    e.all.push(all * ha1);
    byMonth.set(m, e);
  }
  const stat = (v: number[]) => {
    const s = [...v].sort((a, b) => a - b);
    return { median: s[Math.floor(s.length / 2)], low: s[0], high: s[s.length - 1] };
  };
  const normalFor = (m: number) => {
    for (let d = 0; d <= 6; d++)
      for (const mm of [((m - 1 + d) % 12) + 1, ((m - 1 - d + 12) % 12) + 1]) {
        const e = byMonth.get(mm);
        if (e) return { area: stat(e.area), all: stat(e.all) };
      }
    return { area: { median: 0, low: 0, high: 0 }, all: { median: 0, low: 0, high: 0 } };
  };

  // today: the latest monthly map against its month's normal (across the box, where it is steadiest)
  const last = base.frames[base.frames.length - 1];
  const lm = Number(last.month.slice(5, 7));
  let lastAll = 0, lastArea = 0;
  for (let i = 0; i < N; i++)
    if (last.wet[i]) {
      lastAll++;
      if (inR(i)) lastArea++;
    }
  const n0 = normalFor(lm);
  // the outlook's normal and today, when this is the whole site and history.json has them
  const hn = (m: number) => base.hist.normal?.[String(m)];
  const lastH = base.hist.frames[base.hist.frames.length - 1];
  const sameAsOutlook = wholeSite && !!hn(lm)?.medianHa && lastH?.month === last.month;
  const a0 = sameAsOutlook ? lastH.openWaterHa / hn(lm)!.medianHa - 1 : n0.all.median ? (lastAll * ha1) / n0.all.median - 1 : 0;
  const areaNormal = (m: number, nm: ReturnType<typeof normalFor>) => {
    const h = sameAsOutlook ? hn(m) : undefined;
    return h ? { median: h.medianHa, low: h.lowHa, high: h.highHa } : nm.area;
  };

  const months: FutureMonth[] = [];
  const fills: { filled: Uint8Array; m: number }[] = [];
  const dryCount = new Uint8Array(N);
  const firstDry = new Int16Array(N).fill(-1);
  for (let k = 1; k <= horizon; k++) {
    const ym = addMonths(last.month, k);
    const m = Number(ym.slice(5, 7));
    const nm = normalFor(m);
    const an = areaNormal(m, nm);
    const settle = 1 - Math.pow(FADE, k);
    const shift = Math.max(
      -0.95,
      Math.min(1.5, (cond.trend === "continues" ? a0 : a0 * carry(k)) + WEATHER_SHIFT[cond.weather] * settle + USE_SHIFT[cond.use] * Math.min(1, k / 6)),
    );
    // fill the area to its projected water and the rest of the box to its own, most likely cells first
    const order = orderFor(base, g, m);
    const wantIn = Math.round((an.median * (1 + shift)) / ha1);
    const wantOut = Math.max(0, Math.round(((nm.all.median - nm.area.median) * (1 + shift)) / ha1));
    const filled = new Uint8Array(N);
    let gotIn = 0, gotOut = 0;
    for (let j = 0; j < order.length && (gotIn < wantIn || gotOut < wantOut); j++) {
      const i = order[j];
      if (inR(i)) {
        if (gotIn < wantIn) {
          filled[i] = 1;
          gotIn++;
        }
      } else if (gotOut < wantOut) {
        filled[i] = 1;
        gotOut++;
      }
    }
    const fq = base.freq.get(m)!;
    fills.push({ filled, m });
    let areaHa = 0, dryHa = 0;
    for (let i = 0; i < N; i++) {
      if (filled[i]) {
        if (inR(i)) areaHa += ha1;
      } else if (fq[i] >= 128) {
        // normally wet this month (in half or more of its past maps), projected dry: the trouble ahead
        if (inR(i)) dryHa += ha1;
        dryCount[i]++;
        if (firstDry[i] < 0) firstDry[i] = k - 1;
      }
    }
    // the number: the area's normal moved by the shift (what the map was filled to); the band: the month's normal
    // range moved the same way (the outlook's band), widening 3% a month after the outlook's three months
    const ha = sameAsOutlook ? Math.max(0, Math.round(an.median * (1 + shift))) : areaHa;
    const widen = Math.max(0, k - 3) * 0.03 + (sameAsOutlook ? 0 : 0.05);
    months.push({
      month: ym,
      k,
      ha,
      lowHa: Math.max(0, Math.min(ha, Math.round(an.low * (1 + shift))) * (1 - widen)),
      highHa: Math.max(ha, Math.round(an.high * (1 + shift))) * (1 + widen),
      normalHa: an.median,
      normalLowHa: an.low,
      normalHighHa: an.high,
      shift,
      dryHa,
    });
  }

  // trouble ahead: places normally wet in some month of the horizon but projected dry then (inside the area)
  const mask = new Uint8Array(N);
  for (let i = 0; i < N; i++) mask[i] = dryCount[i] > 0 && inR(i) ? 1 : 0;
  const trouble = components(mask, g.w, g.h)
    .filter((cells) => cells.length * ha1 >= 10)
    .sort((a, b) => b.length - a.length)
    .slice(0, 5)
    .map((cells, k) => {
      let first = Infinity, most = 0;
      for (const i of cells) {
        if (firstDry[i] >= 0) first = Math.min(first, firstDry[i]);
        most = Math.max(most, dryCount[i]);
      }
      // its worst month: the most of its cells normally wet then and projected dry
      let peakK = (first === Infinity ? 0 : first) + 1, peak = -1;
      fills.forEach(({ filled, m }, j) => {
        const fq = base.freq.get(m)!;
        let n = 0;
        for (const i of cells) if (!filled[i] && fq[i] >= 128) n++;
        if (n > peak) [peak, peakK] = [n, j + 1];
      });
      return { id: `T${k + 1}`, cells, ha: cells.length * ha1, at: centreOf(g, cells), box: boxOf(g, cells), firstK: first === Infinity ? 0 : first, months: most, peakK, color: zoneColor(k) };
    });

  // which listed zone each cell belongs to (0: none), for colouring the maps
  const zoneOf = new Uint8Array(N);
  trouble.forEach((z, k) => {
    for (const i of z.cells) zoneOf[i] = k + 1;
  });
  const zoneRgb = trouble.map((z) => hexRgb(z.color));
  const cache = new Map<number, FutureImage>();
  const draw = (filled: Uint8Array, fq: Uint8Array | null): FutureImage => {
    const c = document.createElement("canvas");
    c.width = g.w;
    c.height = g.h;
    const ctx = c.getContext("2d")!;
    const img = ctx.createImageData(g.w, g.h);
    const w2 = ctx.createImageData(g.w, g.h);
    for (let i = 0; i < N; i++) {
      const x = i % g.w, y = (i - x) / g.w;
      if (filled[i]) {
        const unusual = !!fq && fq[i] < 51 && g.occ[i] < 20; // wet in under a fifth of past maps of this month
        img.data.set(unusual ? [127, 176, 255, (x + y) % 3 === 0 ? 230 : 90] : [47, 138, 214, 235], i * 4);
        w2.data.set([47, 138, 214, 235], i * 4);
      } else if (fq && fq[i] >= 128) {
        // normally wet, projected dry: in its trouble zone's colour; dry ground outside the listed zones recedes
        const z = zoneOf[i];
        if (z) img.data.set([...zoneRgb[z - 1], (x + y) % 4 < 2 ? 240 : 70], i * 4);
        else img.data.set([210, 154, 78, (x + y) % 4 < 2 ? 130 : 25], i * 4);
      }
    }
    ctx.putImageData(img, 0, 0);
    const url = c.toDataURL();
    ctx.putImageData(w2, 0, 0);
    return { url, water: c.toDataURL() };
  };
  const image = (k: number): FutureImage => {
    const hit = cache.get(k);
    if (hit) return hit;
    const out = k <= 0 ? draw(last.wet, null) : draw(fills[k - 1].filled, base.freq.get(fills[k - 1].m)!);
    cache.set(k, out);
    return out;
  };

  return {
    now: sameAsOutlook ? { month: last.month, ha: lastH.openWaterHa, normalHa: hn(lm)!.medianHa, shift: a0 } : { month: last.month, ha: lastArea * ha1, normalHa: normalFor(lm).area.median, shift: a0 },
    sameAsOutlook,
    record: recordOf(base.hist),
    months,
    trouble,
    basis: base.frames.length,
    image,
  };
}

