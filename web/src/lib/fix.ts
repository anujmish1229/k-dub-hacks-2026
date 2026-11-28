// How a drained area could be re-wetted: a first look on the real ground grid and the JRC water history.
//
// 1. Bring water back by gravity: the nearest water that sits higher than the drained ground, reached by the
//    route that needs the least digging. Sources are water that is there most years (JRC) and the rivers
//    (OpenStreetMap): at Caño Negro the year-round water is the low lagoon, while the Río Frío runs higher upstream,
//    and a 30 m water history misses narrow rivers. A river's level is the lowest ground around its line. Plausible only if a channel along it never has to
//    be deeper than MAX_CUT; otherwise, or if no such water is within MAX_KM, we say why.
// 2. Hold the water in: where water leaves the area (the route from its lowest point to the water downhill,
//    where it crosses the outline). A ditch plug or a small weir there keeps rain and floodwater in. This is the
//    usual first fix for a drained wetland, so it is always offered.
//
// Like the other simulations it is simple on purpose and says so: a site visit, a hydrologist and a permit decide.
import { inside, type Grids, type Ring } from "./area";
import { cellKm, flowPath, Heap, N8, toLonLat, type LonLat } from "./sim";

const WET = 75; // % of years with water: the source must be water that is there most years
// m the source must sit above the drained ground for water to flow in by itself. The ground model is off by about
// a metre in flat floodplain, so anything less would be a guess (0.3 m found rivers 0.4 m higher: inside the noise)
const MIN_HEAD = 1;
const MAX_CUT = 2; // m: a deeper channel is earthworks, not a fix a community could ask for
// a source right at the edge, behind a bank: opening a gap in the bank (reconnecting the river) is a small job
// even if the bank is high, so short routes get their own, deeper limit
const BREACH_KM = 0.2;
const MAX_BREACH = 4;
const MAX_KM = 6; // how far to look for a source
const DIG = 25; // cells of distance one metre of ground above the target level is worth (steers around rises)

export type RiverLine = { name: string | null; coords: LonLat[] };

export type FixPlan = {
  /** typical ground height in the drained area (median of its cells) */
  groundM: number;
  redirect: {
    path: LonLat[]; // from the source to the area
    km: number;
    sourceAt: LonLat;
    sourceM: number;
    /** the river's name, or null for water that is there most years (a lake, the lagoon) */
    sourceName: string | null;
    sourceKind: "river" | "water";
    /** how far the source's water sits above the drained ground */
    headM: number;
    /** the deepest a gravity channel along the route would need to be dug */
    maxCutM: number;
    /** compass direction from the area to the source */
    bearing: string;
    /** "breach": the source is at the edge, behind a bank to open; "channel": dig a channel along the route */
    kind: "breach" | "channel";
    plausible: boolean;
  } | null;
  /** why bringing water by gravity does not work here */
  whyNot: "no-higher-water" | "too-deep" | null;
  /** where water drains out of the area: plug or weir it there */
  outlet: { at: LonLat; path: LonLat[] } | null;
  recommend: "redirect" | "block";
};

const COMPASS = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"];
const bearing = (a: LonLat, b: LonLat) => {
  const dx = (b[0] - a[0]) * Math.cos((a[1] * Math.PI) / 180);
  const dy = b[1] - a[1];
  const deg = ((Math.atan2(dx, dy) * 180) / Math.PI + 360) % 360;
  return COMPASS[Math.round(deg / 45) % 8];
};

export function planFix(g: Grids, ring: Ring, rivers: RiverLine[] = []): FixPlan | null {
  const { inArea, cells } = ringCells(g, ring);
  return planFixCells(g, inArea, cells, rivers);
}

/** The grid cells inside a lon/lat ring. */
export function ringCells(g: Grids, ring: Ring): { inArea: Uint8Array; cells: number[] } {
  const lo = ring.map((p) => p[0]), la = ring.map((p) => p[1]);
  const c0 = Math.max(0, Math.floor((Math.min(...lo) - g.west) / g.cellDeg));
  const c1 = Math.min(g.w - 1, Math.ceil((Math.max(...lo) - g.west) / g.cellDeg));
  const r0 = Math.max(0, Math.floor((g.north - Math.max(...la)) / g.cellDeg));
  const r1 = Math.min(g.h - 1, Math.ceil((g.north - Math.min(...la)) / g.cellDeg));
  const N = g.w * g.h;
  const inArea = new Uint8Array(N);
  const cells: number[] = [];
  for (let r = r0; r <= r1; r++)
    for (let c = c0; c <= c1; c++) {
      const i = r * g.w + c;
      const [lon, lat] = toLonLat(g, i);
      if (inside(ring, lon, lat)) {
        inArea[i] = 1;
        cells.push(i);
      }
    }
  return { inArea, cells };
}

/**
 * The same plan for any set of cells (a drying zone, a farm block). `noSource` marks cells that must not be used
 * as a source: farms are never planned to take water out of the protected wetland. `wetland` (optional) is the
 * wider wet area the cells belong to: water counts as draining out only where its route leaves that, so a zone at
 * the edge of a shrinking lagoon (its water pulling back into the lagoon) gets no "plug it here" point.
 */
export function planFixCells(g: Grids, inArea: Uint8Array, cells: number[], rivers: RiverLine[] = [], noSource?: Uint8Array, wetland?: Uint8Array): FixPlan | null {
  if (!cells.length) return null;
  const N = g.w * g.h;

  // the rivers on the grid, and their water level: the lowest ground in the 3×3 around the line
  const river = new Int16Array(N).fill(-1);
  rivers.forEach((rv, k) => {
    for (let s = 1; s < rv.coords.length; s++) {
      const [x0, y0] = rv.coords[s - 1], [x1, y1] = rv.coords[s];
      const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / (g.cellDeg / 3)));
      for (let t = 0; t <= n; t++) {
        const c = Math.floor((x0 + ((x1 - x0) * t) / n - g.west) / g.cellDeg);
        const r = Math.floor((g.north - (y0 + ((y1 - y0) * t) / n)) / g.cellDeg);
        if (c >= 0 && r >= 0 && c < g.w && r < g.h) river[r * g.w + c] = k;
      }
    }
  });
  const riverLevel = (i: number) => {
    const c = i % g.w, r = (i - c) / g.w;
    let m = Infinity;
    for (let dr = -1; dr <= 1; dr++)
      for (let dc = -1; dc <= 1; dc++) {
        const cc = c + dc, rr = r + dr;
        if (cc >= 0 && rr >= 0 && cc < g.w && rr < g.h) m = Math.min(m, g.elev[rr * g.w + cc]);
      }
    return m;
  };
  /** the water level a source cell offers, or null if it is not a source */
  const sourceLevel = (i: number) => (noSource?.[i] ? null : river[i] >= 0 ? riverLevel(i) : g.occ[i] >= WET ? g.elev[i] : null);
  const heights = cells.map((i) => g.elev[i]).sort((a, b) => a - b);
  const ground = heights[Math.floor(heights.length / 2)];
  const centre: LonLat = (() => {
    let x = 0, y = 0;
    for (const i of cells) {
      const [lon, lat] = toLonLat(g, i);
      x += lon;
      y += lat;
    }
    return [x / cells.length, y / cells.length];
  })();
  const km = cellKm(g);

  // 1. search outward from the whole area for water that is there most years and sits above its ground
  // (the cost steers around rises; the 6 km cap is on real distance along the route, kept separately)
  const cost = new Float64Array(N).fill(Infinity);
  const steps = new Float32Array(N).fill(Infinity);
  const from = new Int32Array(N).fill(-1);
  const heap = new Heap();
  for (const i of cells) {
    cost[i] = 0;
    steps[i] = 0;
    heap.push(0, i);
  }
  const maxSteps = MAX_KM / km;
  let src = -1;
  while (heap.n) {
    const i = heap.pop();
    const ci = cost[i];
    const lvl = inArea[i] ? null : sourceLevel(i);
    if (lvl !== null && lvl >= ground + MIN_HEAD) {
      src = i;
      break;
    }
    const c = i % g.w;
    const r = (i - c) / g.w;
    for (const [dc, dr, d] of N8) {
      const nc = c + dc, nr = r + dr;
      if (nc < 0 || nr < 0 || nc >= g.w || nr >= g.h) continue;
      const j = nr * g.w + nc;
      if (steps[i] + d > maxSteps) continue;
      const v = ci + d + DIG * Math.max(0, g.elev[j] - ground);
      if (v < cost[j]) {
        cost[j] = v;
        steps[j] = steps[i] + d;
        from[j] = i;
        heap.push(v, j);
      }
    }
  }

  let redirect: FixPlan["redirect"] = null;
  let whyNot: FixPlan["whyNot"] = null;
  if (src < 0) whyNot = "no-higher-water";
  else {
    // the route from the source to the area, and the channel a gravity flow would need along it
    const route: number[] = [];
    for (let i = src; i >= 0; i = from[i]) {
      route.push(i);
      if (inArea[i]) break;
    }
    const dist = [0];
    for (let k = 1; k < route.length; k++) {
      const a = route[k - 1], b = route[k];
      const diag = Math.abs((a % g.w) - (b % g.w)) + Math.abs(Math.floor(a / g.w) - Math.floor(b / g.w)) === 2;
      dist.push(dist[k - 1] + (diag ? Math.SQRT2 : 1) * km);
    }
    const L = dist[dist.length - 1] || km;
    const level = sourceLevel(src)!;
    const top = level - 0.2; // the channel bed starts just under the source's water
    const end = ground - 0.3; // and ends just under the drained ground, so water spills in
    let maxCut = 0;
    for (let k = 0; k < route.length; k++) {
      const bed = top - ((top - end) * dist[k]) / L;
      maxCut = Math.max(maxCut, g.elev[route[k]] - bed);
    }
    const sourceAt = toLonLat(g, src);
    const kind = L <= BREACH_KM ? "breach" : "channel";
    const plausible = L <= MAX_KM && maxCut <= (kind === "breach" ? MAX_BREACH : MAX_CUT);
    if (!plausible) whyNot = "too-deep";
    redirect = {
      path: route.map((i) => toLonLat(g, i)),
      km: L,
      sourceAt,
      sourceM: level,
      sourceName: river[src] >= 0 ? rivers[river[src]].name : null,
      sourceKind: river[src] >= 0 ? "river" : "water",
      headM: level - ground,
      maxCutM: Math.max(0, maxCut),
      bearing: bearing(centre, sourceAt),
      kind,
      plausible,
    };
  }

  // 2. where water leaves: the route from the area's lowest point, where it crosses the outline
  let outlet: FixPlan["outlet"] = null;
  const lowest = cells.reduce((a, i) => (g.elev[i] < g.elev[a] ? i : a), cells[0]);
  const fp = flowPath(g, toLonLat(g, lowest));
  if (fp && fp.reached !== "already") {
    const exit = fp.path.findIndex((p) => {
      const c = Math.floor((p[0] - g.west) / g.cellDeg), r = Math.floor((g.north - p[1]) / g.cellDeg);
      if (c < 0 || r < 0 || c >= g.w || r >= g.h) return true;
      const i = r * g.w + c;
      return !inArea[i] && !wetland?.[i];
    });
    // with a wetland given, a route that never leaves it is water settling within the wetland: no outlet
    if (!(wetland && exit < 0)) {
      const k = exit < 0 ? fp.path.length - 1 : exit;
      outlet = { at: fp.path[k], path: fp.path.slice(0, Math.min(fp.path.length, k + 40)) };
    }
  }

  return { groundM: ground, redirect, whyNot, outlet, recommend: redirect?.plausible ? "redirect" : "block" };
}

/** The plan as map features: the channel route (kind "fix"), its source ("source"), the outlet route ("outlet")
 *  and the place to plug it ("block"), with numbered labels for each step (points with a `label`). */
export function fixFeatures(plan: FixPlan, lang: "es" | "en" = "en"): GeoJSON.FeatureCollection {
  const es = lang === "es";
  const n1 = (v: number) => v.toLocaleString(es ? "es-CR" : "en-US", { maximumFractionDigits: 1 });
  const f: GeoJSON.Feature[] = [];
  const line = (kind: string, coords: LonLat[]): GeoJSON.Feature => ({ type: "Feature", properties: { kind }, geometry: { type: "LineString", coordinates: coords } });
  const pt = (kind: string, at: LonLat, label?: { text: string; step?: number; tone: string }): GeoJSON.Feature => ({
    type: "Feature",
    properties: { kind, ...(label ? { label: label.text, step: label.step ?? null, tone: label.tone } : {}) },
    geometry: { type: "Point", coordinates: at },
  });
  const r = plan.redirect;
  let step = 1;
  if (plan.outlet && plan.outlet.path.length > 1) f.push(line("outlet", plan.outlet.path));
  if (r?.plausible) {
    f.push(line("fix", r.path));
    const name = r.sourceName ?? (es ? "agua permanente" : "year-round water");
    if (r.kind === "breach") f.push(pt("source", r.sourceAt, { text: es ? `Abrir el borde aquí (~${n1(r.maxCutM)} m) · ${name}` : `Open the bank here (~${n1(r.maxCutM)} m) · ${name}`, step, tone: "blue" }));
    else {
      f.push(pt("source", r.sourceAt, { text: es ? `Toma: ${name} (+${n1(r.headM)} m)` : `Intake: ${name} (+${n1(r.headM)} m)`, step, tone: "blue" }));
      f.push(pt("label", r.path[Math.floor(r.path.length / 2)], { text: es ? `Canal de ${n1(r.km)} km, hasta ${n1(r.maxCutM)} m de hondo →` : `Channel ${n1(r.km)} km, ≤ ${n1(r.maxCutM)} m deep →`, tone: "blue" }));
    }
    step++;
  }
  if (plan.outlet) f.push(pt("block", plan.outlet.at, { text: es ? "Tapón o presa vertedora aquí" : "Plug or weir here", step, tone: "ochre" }));
  return { type: "FeatureCollection", features: f };
}
