// At risk: the places that stand out on this pass, and a first-look solution for each, from the site's own data.
//
//   Losing its water  wet in this calendar month in past years (NASA OPERA monthly maps) but dry on this pass AND
//                     the previous pass on the same track: zones of 10 ha or more, largest first. Solution: the
//                     drainage planner (lib/fix.ts): bring water back by gravity, or hold it in where it drains out.
//   Farmland          ESA WorldCover cropland blocks (10 ha or more) whose fields sit more than 1 km from
//                     year-round water (a river, or water there 75%+ of years), farthest first. Solution: a gravity
//                     canal from a river outside the protected area if one sits high enough, else a farm pond at the
//                     block's lowest point to store wet-season rain. Never water taken from the wetland.
//   Homes             the drinking-water survey's high and medium risk homes, grouped within 500 m. Solution: the
//                     nearest safer well site (higher ground that has never flooded since 1984, away from crops).
//
// Like the other simulations: simple on purpose, labelled as a first look, and every number traceable.
import { figures, previousSameTrack, type Pass } from "../data";
import { hexRgb, zoneColor } from "./palette";
import { loadHistory, pixels } from "./frames";
import type { Grids } from "./area";
import { cellHa, cellKm, toLonLat, type LonLat } from "./sim";
import { planFixCells, type FixPlan, type RiverLine } from "./fix";

const MIN_ZONE_HA = 10;
const FAR_KM = 1;
const HOME_GROUP_KM = 0.5;
const WELL_RADIUS_KM = 0.7;
const WELL_HIGHER_M = 1.5;
export const CROP_RGB = [196, 160, 98];

export type DryZone = { kind: "drying"; id: string; cells: number[]; ha: number; at: LonLat; box: [number, number, number, number]; plan: FixPlan | null; /** its colour (lib/palette.ts) */ color: string };
export type FarmBlock = {
  kind: "farm";
  id: string;
  cells: number[];
  ha: number;
  at: LonLat;
  box: [number, number, number, number];
  /** median distance from its fields to year-round water */
  km: number;
  canal: NonNullable<FixPlan["redirect"]> | null;
  pond: LonLat;
};
export type Home = { at: LonLat; risk: "high" | "medium"; name: string | null; kind?: string; flood?: boolean; lowLying?: boolean; farmSharePct?: number };
export type HomeGroup = { kind: "homes"; id: string; homes: Home[]; at: LonLat; worst: "high" | "medium"; well: { at: LonLat; higherM: number; km: number } | null };
export type Hotspot = DryZone | FarmBlock | HomeGroup;
export type Hotspots = {
  drying: DryZone[];
  farms: FarmBlock[];
  homes: HomeGroup[];
  /** what "normally wet" was measured against: the same month in past years, or (without them) the 1984-2021 record */
  normal: { months: string[] } | { record: true };
  prevDate: string | null;
};

/** 8-connected groups of the cells set in `mask`, each with its cells. */
export function components(mask: Uint8Array, w: number, h: number): number[][] {
  const seen = new Uint8Array(mask.length);
  const out: number[][] = [];
  const stack: number[] = [];
  for (let s = 0; s < mask.length; s++) {
    if (!mask[s] || seen[s]) continue;
    const cells: number[] = [];
    seen[s] = 1;
    stack.push(s);
    while (stack.length) {
      const i = stack.pop()!;
      cells.push(i);
      const c = i % w, r = (i - c) / w;
      for (let dr = -1; dr <= 1; dr++)
        for (let dc = -1; dc <= 1; dc++) {
          const cc = c + dc, rr = r + dr;
          if (cc < 0 || rr < 0 || cc >= w || rr >= h) continue;
          const j = rr * w + cc;
          if (mask[j] && !seen[j]) {
            seen[j] = 1;
            stack.push(j);
          }
        }
    }
    out.push(cells);
  }
  return out;
}

/** Distance in cells to the nearest set cell (two-pass chamfer, 1 and √2). */
export function distanceTo(mask: Uint8Array, w: number, h: number): Float32Array {
  const D = new Float32Array(w * h);
  for (let i = 0; i < D.length; i++) D[i] = mask[i] ? 0 : 1e9;
  const S2 = Math.SQRT2;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      let v = D[i];
      if (!v) continue;
      if (x > 0) v = Math.min(v, D[i - 1] + 1);
      if (y > 0) {
        v = Math.min(v, D[i - w] + 1);
        if (x > 0) v = Math.min(v, D[i - w - 1] + S2);
        if (x < w - 1) v = Math.min(v, D[i - w + 1] + S2);
      }
      D[i] = v;
    }
  for (let y = h - 1; y >= 0; y--)
    for (let x = w - 1; x >= 0; x--) {
      const i = y * w + x;
      let v = D[i];
      if (!v) continue;
      if (x < w - 1) v = Math.min(v, D[i + 1] + 1);
      if (y < h - 1) {
        v = Math.min(v, D[i + w] + 1);
        if (x < w - 1) v = Math.min(v, D[i + w + 1] + S2);
        if (x > 0) v = Math.min(v, D[i + w - 1] + S2);
      }
      D[i] = v;
    }
  return D;
}

/** A polygon ring filled onto the grid, row by row (fast enough for the whole refuge). */
export function fillRing(g: Grids, ring: number[][]): Uint8Array {
  const m = new Uint8Array(g.w * g.h);
  for (let r = 0; r < g.h; r++) {
    const lat = g.north - (r + 0.5) * g.cellDeg;
    const xs: number[] = [];
    for (let k = 0, j = ring.length - 1; k < ring.length; j = k++) {
      const [x1, y1] = ring[j], [x2, y2] = ring[k];
      if (y1 > lat !== y2 > lat) xs.push(x1 + ((lat - y1) * (x2 - x1)) / (y2 - y1));
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const c0 = Math.max(0, Math.ceil((xs[k] - g.west) / g.cellDeg - 0.5));
      const c1 = Math.min(g.w - 1, Math.floor((xs[k + 1] - g.west) / g.cellDeg - 0.5));
      for (let c = c0; c <= c1; c++) m[r * g.w + c] = 1;
    }
  }
  return m;
}

/** The rivers drawn onto the grid. */
function riverMask(g: Grids, rivers: RiverLine[]): Uint8Array {
  const m = new Uint8Array(g.w * g.h);
  for (const rv of rivers)
    for (let s = 1; s < rv.coords.length; s++) {
      const [x0, y0] = rv.coords[s - 1], [x1, y1] = rv.coords[s];
      const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / (g.cellDeg / 3)));
      for (let t = 0; t <= n; t++) {
        const c = Math.floor((x0 + ((x1 - x0) * t) / n - g.west) / g.cellDeg);
        const r = Math.floor((g.north - (y0 + ((y1 - y0) * t) / n)) / g.cellDeg);
        if (c >= 0 && r >= 0 && c < g.w && r < g.h) m[r * g.w + c] = 1;
      }
    }
  return m;
}

/** west, south, east, north of a set of cells */
export const boxOf = (g: Grids, cells: number[]): [number, number, number, number] => {
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
  for (const i of cells) {
    const [lon, lat] = toLonLat(g, i);
    w = Math.min(w, lon);
    e = Math.max(e, lon);
    s = Math.min(s, lat);
    n = Math.max(n, lat);
  }
  return [w, s, e, n];
};

export const centreOf = (g: Grids, cells: number[]): LonLat => {
  let x = 0, y = 0;
  for (const i of cells) {
    const [lon, lat] = toLonLat(g, i);
    x += lon;
    y += lat;
  }
  return [x / cells.length, y / cells.length];
};

/** Wet (any water class) per grid cell from a water-map PNG on the same grid. */
async function wetMask(url: string, g: Grids): Promise<Uint8Array | null> {
  const px = await pixels(url).catch(() => null);
  if (!px) return null;
  const m = new Uint8Array(g.w * g.h);
  for (let r = 0; r < g.h; r++)
    for (let c = 0; c < g.w; c++) {
      // the maps share the grid; if a site's map were a different size, sample it proportionally
      const pc = px.w === g.w ? c : Math.floor((c / g.w) * px.w);
      const pr = px.h === g.h ? r : Math.floor((r / g.h) * px.h);
      m[r * g.w + c] = px.data[(pr * px.w + pc) * 4 + 3] > 0 ? 1 : 0;
    }
  return m;
}

export async function findHotspots(pass: Pass, g: Grids, rivers: RiverLine[]): Promise<Hotspots> {
  const N = g.w * g.h;
  const ha1 = cellHa(g);
  const out: Hotspots = { drying: [], farms: [], homes: [], normal: { record: true }, prevDate: null };

  // ---- losing its water
  const prev = previousSameTrack(pass);
  const curUrl = figures(pass).overlay;
  const prevUrl = prev ? figures(prev).overlay : null;
  if (curUrl && prevUrl) {
    out.prevDate = prev!.date;
    const [wc, wp, hist] = await Promise.all([wetMask(curUrl, g), wetMask(prevUrl, g), loadHistory()]);
    const month = pass.date.slice(5, 7), year = pass.date.slice(0, 4);
    const past = (hist?.frames ?? []).filter((f) => f.month.slice(5, 7) === month && f.month.slice(0, 4) < year);
    const normal = new Uint8Array(N);
    if (past.length) {
      out.normal = { months: past.map((f) => f.month) };
      const masks = await Promise.all(past.map((f) => wetMask(f.png, g)));
      const ok = masks.filter((m): m is Uint8Array => !!m);
      for (let i = 0; i < N; i++) {
        let n = 0;
        for (const m of ok) n += m[i];
        normal[i] = ok.length && n / ok.length >= 0.5 ? 1 : 0;
      }
    } else for (let i = 0; i < N; i++) normal[i] = g.occ[i] >= 50 ? 1 : 0;
    if (wc && wp) {
      const dry = new Uint8Array(N);
      for (let i = 0; i < N; i++) dry[i] = normal[i] && !wc[i] && !wp[i] ? 1 : 0;
      const zones = components(dry, g.w, g.h)
        .filter((z) => z.length * ha1 >= MIN_ZONE_HA)
        .sort((a, b) => b.length - a.length)
        .slice(0, 4);
      out.drying = zones.map((cells, k) => {
        const inArea = new Uint8Array(N);
        for (const i of cells) inArea[i] = 1;
        // the outflow counts only where water leaves the normally wet area, not where it pulls back into the lagoon
        return { kind: "drying", id: `D${k + 1}`, cells, ha: cells.length * ha1, at: centreOf(g, cells), box: boxOf(g, cells), plan: planFixCells(g, inArea, cells, rivers, undefined, normal), color: zoneColor(k) };
      });
    }
  }

  // ---- farmland that needs water (where there is a land-cover map on the same grid)
  if (g.coverW === g.w && g.coverH === g.h) {
    const crop = new Uint8Array(N);
    for (let i = 0; i < N; i++) {
      const o = i * 4;
      crop[i] = Math.abs(g.coverPx[o] - CROP_RGB[0]) + Math.abs(g.coverPx[o + 1] - CROP_RGB[1]) + Math.abs(g.coverPx[o + 2] - CROP_RGB[2]) < 12 ? 1 : 0;
    }
    let any = false;
    for (let i = 0; i < N && !any; i++) any = crop[i] === 1;
    if (any) {
      // join fields split by a track or a hedge (a couple of cells) into one block
      const near = distanceTo(crop, g.w, g.h);
      const block = new Uint8Array(N);
      for (let i = 0; i < N; i++) block[i] = near[i] <= 2 ? 1 : 0;
      const water = riverMask(g, rivers);
      for (let i = 0; i < N; i++) if (g.occ[i] >= 75) water[i] = 1;
      const toWater = distanceTo(water, g.w, g.h);
      const km1 = cellKm(g);
      const refuge = fillRing(g, g.refuge);
      const blocks = components(block, g.w, g.h)
        .map((cells) => cells.filter((i) => crop[i]))
        .filter((cells) => cells.length * ha1 >= MIN_ZONE_HA)
        .map((cells) => {
          const d = cells.map((i) => toWater[i]).sort((a, b) => a - b);
          return { cells, km: d[Math.floor(d.length / 2)] * km1 };
        })
        .filter((b) => b.km > FAR_KM)
        .sort((a, b) => b.km - a.km)
        .slice(0, 4);
      out.farms = blocks.map(({ cells, km }, k) => {
        const inArea = new Uint8Array(N);
        for (const i of cells) inArea[i] = 1;
        // never planned to take water from inside the protected area
        const plan = planFixCells(g, inArea, cells, rivers, refuge);
        const lowest = cells.reduce((a, i) => (g.elev[i] < g.elev[a] ? i : a), cells[0]);
        return {
          kind: "farm",
          id: `F${k + 1}`,
          cells,
          ha: cells.length * ha1,
          at: centreOf(g, cells),
          box: boxOf(g, cells),
          km,
          canal: plan?.redirect?.plausible ? plan.redirect : null,
          pond: toLonLat(g, lowest),
        };
      });
    }
  }

  // ---- homes at risk for drinking water (where the survey exists)
  const risky: Home[] = g.risk
    .filter((h): h is typeof h & { risk: "high" | "medium" } => h.risk === "high" || h.risk === "medium")
    .map((h) => ({ at: [h.lon, h.lat], risk: h.risk, name: h.name ?? null, kind: h.kind, flood: h.flood, lowLying: h.lowLying, farmSharePct: h.farmSharePct }));
  if (risky.length) {
    const kmLon = 111.32 * Math.cos((risky[0].at[1] * Math.PI) / 180);
    const dKm = (a: LonLat, b: LonLat) => Math.hypot((a[0] - b[0]) * kmLon, (a[1] - b[1]) * 110.6);
    // single-link groups: a home joins a group if it is within 500 m of any home in it
    const group = risky.map((_, i) => i);
    const find = (i: number): number => (group[i] === i ? i : (group[i] = find(group[i])));
    for (let i = 0; i < risky.length; i++) for (let j = i + 1; j < risky.length; j++) if (dKm(risky[i].at, risky[j].at) <= HOME_GROUP_KM) group[find(i)] = find(j);
    const groups = new Map<number, Home[]>();
    risky.forEach((h, i) => groups.set(find(i), [...(groups.get(find(i)) ?? []), h]));
    const crop = new Uint8Array(N);
    if (g.coverW === g.w && g.coverH === g.h)
      for (let i = 0; i < N; i++) {
        const o = i * 4;
        crop[i] = Math.abs(g.coverPx[o] - CROP_RGB[0]) + Math.abs(g.coverPx[o + 1] - CROP_RGB[1]) + Math.abs(g.coverPx[o + 2] - CROP_RGB[2]) < 12 ? 1 : 0;
      }
    const nearCrop = distanceTo(crop, g.w, g.h);
    const km1 = cellKm(g);
    out.homes = [...groups.values()]
      .map((homes) => {
        const at: LonLat = [homes.reduce((a, h) => a + h.at[0], 0) / homes.length, homes.reduce((a, h) => a + h.at[1], 0) / homes.length];
        const worst: "high" | "medium" = homes.some((h) => h.risk === "high") ? "high" : "medium";
        // the nearest safer well site: higher ground, never wet in 1984-2021, at least ~150 m from crops
        const ground = homes
          .map((h) => {
            const c = Math.floor((h.at[0] - g.west) / g.cellDeg), r = Math.floor((g.north - h.at[1]) / g.cellDeg);
            return c >= 0 && r >= 0 && c < g.w && r < g.h ? g.elev[r * g.w + c] : NaN;
          })
          .filter((v) => !Number.isNaN(v))
          .sort((a, b) => a - b);
        const base = ground[Math.floor(ground.length / 2)] ?? 0;
        const c0 = Math.floor((at[0] - g.west) / g.cellDeg), r0 = Math.floor((g.north - at[1]) / g.cellDeg);
        const R = Math.ceil(WELL_RADIUS_KM / km1);
        let best = -1, bestD = Infinity;
        for (let dr = -R; dr <= R; dr++)
          for (let dc = -R; dc <= R; dc++) {
            const r = r0 + dr, c = c0 + dc;
            if (r < 0 || c < 0 || r >= g.h || c >= g.w) continue;
            const d = Math.hypot(dr, dc);
            // at least two cells (~40 m) away: "a safer well 0 m away" is no advice
            if (d > R || d < 2 || d >= bestD) continue;
            const i = r * g.w + c;
            if (g.occ[i] === 0 && g.elev[i] >= base + WELL_HIGHER_M && nearCrop[i] * km1 >= 0.15) {
              best = i;
              bestD = d;
            }
          }
        const well = best >= 0 ? { at: toLonLat(g, best), higherM: g.elev[best] - base, km: bestD * km1 } : null;
        return { kind: "homes" as const, id: "", homes, at, worst, well };
      })
      .sort((a, b) => (a.worst === b.worst ? b.homes.length - a.homes.length : a.worst === "high" ? -1 : 1))
      .slice(0, 5)
      .map((h, k) => ({ ...h, id: `H${k + 1}` }));
  }
  return out;
}

/** The zones and blocks as one image on the grid (the map draws it over the site's box). */
export function hotspotImage(g: Grids, hs: Hotspots, selected: string | null): string {
  const c = document.createElement("canvas");
  c.width = g.w;
  c.height = g.h;
  const ctx = c.getContext("2d")!;
  const img = ctx.createImageData(g.w, g.h);
  const paint = (cells: number[], rgb: number[], on: boolean) => {
    for (const i of cells) {
      const x = i % g.w, y = (i - x) / g.w;
      // a fine hatch so the photo still shows through; solid when picked, fainter when another one is
      const a = on ? 215 : (x + y) % 3 === 0 ? (selected ? 110 : 220) : selected ? 30 : 70;
      img.data.set([rgb[0], rgb[1], rgb[2], a], i * 4);
    }
  };
  // each place losing its water in its own colour; one picked dims the others
  for (const z of hs.drying) paint(z.cells, hexRgb(z.color), z.id === selected);
  for (const f of hs.farms) paint(f.cells, [159, 194, 107], f.id === selected);
  ctx.putImageData(img, 0, 0);
  return c.toDataURL();
}

/** The picked hotspot's solution as map features, with numbered labels; every risky home is always drawn. */
export function hotspotFeatures(hs: Hotspots, selected: Hotspot | null, fixFeatures: (p: FixPlan) => GeoJSON.FeatureCollection, lang: "es" | "en" = "en"): GeoJSON.FeatureCollection {
  const es = lang === "es";
  const n0 = (v: number) => Math.round(v).toLocaleString(es ? "es-CR" : "en-US");
  const n1 = (v: number) => v.toLocaleString(es ? "es-CR" : "en-US", { maximumFractionDigits: 1 });
  const f: GeoJSON.Feature[] = [];
  const pt = (kind: string, at: LonLat, label?: { text: string; step?: number; tone: string }): GeoJSON.Feature => ({
    type: "Feature",
    properties: { kind, ...(label ? { label: label.text, step: label.step ?? null, tone: label.tone } : {}) },
    geometry: { type: "Point", coordinates: at },
  });
  const line = (kind: string, coords: LonLat[]): GeoJSON.Feature => ({ type: "Feature", properties: { kind }, geometry: { type: "LineString", coordinates: coords } });
  if (selected?.kind === "drying") {
    f.push(pt("label", selected.at, { text: es ? `${selected.id} · ${n0(selected.ha)} ha sin su agua` : `${selected.id} · ${n0(selected.ha)} ha losing water`, tone: selected.color }));
    if (selected.plan) f.push(...fixFeatures(selected.plan).features);
  }
  if (selected?.kind === "farm") {
    f.push(pt("label", selected.at, { text: es ? `${selected.id} · ${n0(selected.ha)} ha de cultivos` : `${selected.id} · ${n0(selected.ha)} ha of crops`, tone: "green" }));
    const c = selected.canal;
    if (c) {
      const name = c.sourceName ?? (es ? "agua permanente" : "year-round water");
      f.push(line("fix", c.path));
      f.push(pt("source", c.sourceAt, { text: es ? `Toma: ${name} (+${n1(c.headM)} m)` : `Intake: ${name} (+${n1(c.headM)} m)`, step: 1, tone: "blue" }));
      f.push(pt("label", c.path[Math.floor(c.path.length / 2)], { text: es ? `Canal de ${n1(c.km)} km, hasta ${n1(c.maxCutM)} m de hondo →` : `Canal ${n1(c.km)} km, ≤ ${n1(c.maxCutM)} m deep →`, tone: "blue" }));
    } else f.push(pt("pond", selected.pond, { text: es ? "Estanque aquí (punto más bajo)" : "Farm pond here (lowest point)", step: 1, tone: "blue" }));
  }
  if (selected?.kind === "homes") {
    f.push(pt("label", selected.at, { text: es ? `${selected.id} · ${selected.homes.length} casa${selected.homes.length > 1 ? "s" : ""}` : `${selected.id} · ${selected.homes.length} home${selected.homes.length > 1 ? "s" : ""}`, tone: selected.worst === "high" ? "red" : "amber" }));
    if (selected.well) {
      f.push(line("well", [selected.at, selected.well.at]));
      f.push(pt("well", selected.well.at, { text: es ? `Pozo más seguro: +${n1(selected.well.higherM)} m, nunca inundado` : `Safer well: +${n1(selected.well.higherM)} m, never flooded`, step: 1, tone: "bone" }));
    }
  }
  for (const g of hs.homes) for (const h of g.homes) f.push(pt(h.risk === "high" ? "home-high" : "home-medium", h.at));
  // nothing picked: every zone named on the map in its colour, so the list and the map read together
  if (!selected) {
    for (const z of hs.drying) f.push(pt("label", z.at, { text: `${z.id} · ${n0(z.ha)} ha`, tone: z.color }));
    for (const z of hs.farms) f.push(pt("label", z.at, { text: z.id, tone: "green" }));
    for (const z of hs.homes) f.push(pt("label", z.at, { text: z.id, tone: z.worst === "high" ? "red" : "amber" }));
  }
  // frame the pick: its corners as points the map fits to (never drawn)
  if (selected && selected.kind !== "homes") {
    const [w, s, e, n] = selected.box;
    f.push(pt("focus", [w, s]), pt("focus", [e, n]));
  }
  if (selected?.kind === "homes") for (const h of selected.homes) f.push(pt("focus", h.at));
  return { type: "FeatureCollection", features: f };
}
