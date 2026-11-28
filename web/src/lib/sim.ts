// Water simulations on the real ground grid (Copernicus DEM / FABDEM, 0.0002° ≈ 22 m) and the JRC water history.
// Both are deliberately simple and say so in the UI: they show where water tends to go and what a canal would
// put at risk, not a hydrological model.
import type { Grids } from "./area";
import { KM_PER_DEG_LAT } from "./site";

export type LonLat = [number, number];

/** km per degree of longitude at the grid's own middle latitude (grids can be anywhere in the Americas) */
const kmLon = (g: Grids) => 111.32 * Math.cos(((g.north - (g.h * g.cellDeg) / 2) * Math.PI) / 180);
export const cellKm = (g: Grids) => Math.sqrt(g.cellDeg * kmLon(g) * g.cellDeg * KM_PER_DEG_LAT);
export const cellHa = (g: Grids) => g.cellDeg * kmLon(g) * g.cellDeg * KM_PER_DEG_LAT * 100;

export const toCell = (g: Grids, [lon, lat]: LonLat) => {
  const c = Math.floor((lon - g.west) / g.cellDeg);
  const r = Math.floor((g.north - lat) / g.cellDeg);
  return c >= 0 && r >= 0 && c < g.w && r < g.h ? r * g.w + c : -1;
};
export const toLonLat = (g: Grids, i: number): LonLat => [g.west + ((i % g.w) + 0.5) * g.cellDeg, g.north - (Math.floor(i / g.w) + 0.5) * g.cellDeg];

/** Water that is there most years (JRC occurrence ≥ 50%): the lagoon, the Río Frío and the permanent channels. */
const MOSTLY_WET = 50;

// ---------------------------------------------------------------- where does water from here go?

export type FlowEvent = { km: number; m: number; kind: "start" | "floodplain" | "rise" | "water" | "edge" };
export type FlowResult = {
  path: LonLat[];
  profile: { km: number; m: number; occ: number }[];
  km: number;
  startM: number;
  endM: number;
  dropM: number;
  /** total uphill the route crosses: DEM noise, or a real barrier such as a road embankment */
  climbM: number;
  reached: "water" | "edge" | "already";
  events: FlowEvent[];
};

/** Min-heap of (cost, index) on typed arrays. */
export class Heap {
  k = new Float64Array(1 << 16);
  v = new Int32Array(1 << 16);
  n = 0;
  push(key: number, val: number) {
    if (this.n === this.k.length) {
      const k = new Float64Array(this.n * 2);
      const v = new Int32Array(this.n * 2);
      k.set(this.k);
      v.set(this.v);
      this.k = k;
      this.v = v;
    }
    let i = this.n++;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.k[p] <= key) break;
      this.k[i] = this.k[p];
      this.v[i] = this.v[p];
      i = p;
    }
    this.k[i] = key;
    this.v[i] = val;
  }
  pop(): number {
    const top = this.v[0];
    const key = this.k[--this.n];
    const val = this.v[this.n];
    let i = 0;
    for (;;) {
      let c = 2 * i + 1;
      if (c >= this.n) break;
      if (c + 1 < this.n && this.k[c + 1] < this.k[c]) c++;
      if (this.k[c] >= key) break;
      this.k[i] = this.k[c];
      this.v[i] = this.v[c];
      i = c;
    }
    this.k[i] = key;
    this.v[i] = val;
    return top;
  }
}

export const N8 = [
  [-1, -1, Math.SQRT2],
  [0, -1, 1],
  [1, -1, Math.SQRT2],
  [-1, 0, 1],
  [1, 0, 1],
  [-1, 1, Math.SQRT2],
  [0, 1, 1],
  [1, 1, Math.SQRT2],
] as const;

/**
 * The route water from `start` most likely takes to water that is there most years.
 * Least-effort search: each step costs its length, and every metre of climb costs as much as ~1 km of walking
 * downhill, so the route follows the slope and only crosses rises it cannot go around.
 */
export function flowPath(g: Grids, start: LonLat): FlowResult | null {
  const s = toCell(g, start);
  if (s < 0) return null;
  const km = cellKm(g);
  const CLIMB = 45; // cells of distance one metre of climb is worth
  const N = g.w * g.h;
  const cost = new Float64Array(N).fill(Infinity);
  const from = new Int32Array(N).fill(-1);
  const heap = new Heap();
  cost[s] = 0;
  heap.push(0, s);
  let end = -1;
  let reached: FlowResult["reached"] = "water";
  if (g.occ[s] >= MOSTLY_WET) {
    end = s;
    reached = "already";
  }
  while (end < 0 && heap.n) {
    const i = heap.pop();
    const ci = cost[i];
    if (g.occ[i] >= MOSTLY_WET) {
      end = i;
      break;
    }
    const c = i % g.w;
    const r = (i - c) / g.w;
    if (c === 0 || r === 0 || c === g.w - 1 || r === g.h - 1) {
      end = i;
      reached = "edge";
      break;
    }
    const e = g.elev[i];
    for (const [dc, dr, d] of N8) {
      const j = i + dr * g.w + dc;
      const nc = ci + d + CLIMB * Math.max(0, g.elev[j] - e);
      if (nc < cost[j]) {
        cost[j] = nc;
        from[j] = i;
        heap.push(nc, j);
      }
    }
  }
  if (end < 0) return null;

  const cells: number[] = [];
  for (let i = end; i >= 0; i = from[i]) cells.push(i);
  cells.reverse();

  const profile: FlowResult["profile"] = [];
  const events: FlowEvent[] = [];
  let dist = 0;
  let climb = 0;
  let floodplain = false;
  for (let k = 0; k < cells.length; k++) {
    const i = cells[k];
    if (k > 0) {
      const p = cells[k - 1];
      dist += (Math.abs((i % g.w) - (p % g.w)) + Math.abs(Math.floor(i / g.w) - Math.floor(p / g.w)) === 2 ? Math.SQRT2 : 1) * km;
      const rise = g.elev[i] - g.elev[p];
      if (rise > 0) climb += rise;
    }
    profile.push({ km: dist, m: g.elev[i], occ: g.occ[i] });
    if (k === 0) events.push({ km: 0, m: g.elev[i], kind: "start" });
    if (!floodplain && k > 0 && g.occ[i] > 0 && g.occ[i] < MOSTLY_WET) {
      floodplain = true;
      events.push({ km: dist, m: g.elev[i], kind: "floodplain" });
    }
  }
  // the biggest single rise along the way, if it is more than DEM noise
  let worst = 0, worstAt = 0;
  for (let k = 1; k < profile.length; k++) {
    let lo = profile[k - 1].m;
    for (let j = k - 1; j >= Math.max(0, k - 20); j--) lo = Math.min(lo, profile[j].m);
    const up = profile[k].m - lo;
    if (up > worst) {
      worst = up;
      worstAt = k;
    }
  }
  if (worst >= 0.8) events.push({ km: profile[worstAt].km, m: profile[worstAt].m, kind: "rise" });
  const last = profile[profile.length - 1];
  if (reached !== "already") events.push({ km: last.km, m: last.m, kind: reached === "edge" ? "edge" : "water" });
  events.sort((a, b) => a.km - b.km);

  return {
    path: cells.filter((_, k) => k % 2 === 0 || k === cells.length - 1).map((i) => toLonLat(g, i)),
    profile,
    km: dist,
    startM: profile[0].m,
    endM: last.m,
    dropM: profile[0].m - last.m,
    climbM: Math.round(climb * 10) / 10,
    reached,
    events,
  };
}

// ---------------------------------------------------------------- what if a canal is dug here?

export type CanalResult = {
  lengthKm: number;
  bedM: number;
  /** wetland (water in some years) that sits above the canal bed and is connected to it, within the reach */
  atRiskHa: number;
  mostlyWetHa: number;
  seasonalHa: number;
  /** the same area as a fraction of all wetland inside the drawn reach */
  lowestEnd: LonLat;
  mask: Uint8Array;
};

function rasterLine(g: Grids, line: LonLat[]): number[] {
  const out = new Set<number>();
  for (let k = 1; k < line.length; k++) {
    const a = toCell(g, line[k - 1]);
    const b = toCell(g, line[k]);
    if (a < 0 || b < 0) continue;
    let x0 = a % g.w, y0 = Math.floor(a / g.w);
    const x1 = b % g.w, y1 = Math.floor(b / g.w);
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      out.add(y0 * g.w + x0);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) {
        err += dy;
        x0 += sx;
      }
      if (e2 <= dx) {
        err += dx;
        y0 += sy;
      }
    }
  }
  return [...out];
}

/**
 * Wetland a canal could drain: cells that hold water in at least some years (JRC), sit above the canal bed,
 * and connect to the canal through other such cells, within `reachM` of it. Assumes the canal's lowest end
 * empties into the river or the lagoon.
 */
export function canalImpact(g: Grids, line: LonLat[], depthM: number, reachM: number): CanalResult | null {
  const canal = rasterLine(g, line);
  if (canal.length < 2) return null;
  const km = cellKm(g);
  let lowest = canal[0];
  for (const i of canal) if (g.elev[i] < g.elev[lowest]) lowest = i;
  const bed = g.elev[lowest] - depthM;
  const reachCells = reachM / 1000 / km;

  const N = g.w * g.h;
  const mask = new Uint8Array(N);
  const dist = new Float32Array(N).fill(Infinity);
  const queue = new Int32Array(N);
  let qh = 0, qt = 0;
  for (const i of canal) {
    dist[i] = 0;
    queue[qt++] = i;
  }
  let mostly = 0, seasonal = 0;
  while (qh < qt) {
    const i = queue[qh++];
    const c = i % g.w;
    const r = (i - c) / g.w;
    for (const [dc, dr, d] of N8) {
      const nc = c + dc, nr = r + dr;
      if (nc < 0 || nr < 0 || nc >= g.w || nr >= g.h) continue;
      const j = nr * g.w + nc;
      // breadth-first: each cell is taken once, at (close to) its shortest distance from the canal
      if (dist[j] !== Infinity) continue;
      const nd = dist[i] + d;
      if (nd > reachCells || g.occ[j] === 0 || g.elev[j] <= bed) continue;
      dist[j] = nd;
      mask[j] = 1;
      if (g.occ[j] >= 75) mostly++;
      else seasonal++;
      queue[qt++] = j;
    }
  }
  for (const i of canal) mask[i] = 2;
  let lengthKm = 0;
  for (let k = 1; k < line.length; k++) {
    const [a, b] = [line[k - 1], line[k]];
    lengthKm += Math.hypot((b[0] - a[0]) * kmLon(g), (b[1] - a[1]) * KM_PER_DEG_LAT);
  }
  const ha = cellHa(g);
  return {
    lengthKm,
    bedM: Math.round(bed * 10) / 10,
    atRiskHa: Math.round((mostly + seasonal) * ha),
    mostlyWetHa: Math.round(mostly * ha),
    seasonalHa: Math.round(seasonal * ha),
    lowestEnd: toLonLat(g, lowest),
    mask,
  };
}

/** The canal's at-risk area as a transparent PNG on the grid: ochre 45° hatching, the Hatch Rule. */
export function maskToDataUrl(g: Grids, mask: Uint8Array): string {
  const c = document.createElement("canvas");
  c.width = g.w;
  c.height = g.h;
  const ctx = c.getContext("2d")!;
  const img = ctx.createImageData(g.w, g.h);
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i]) continue;
    const x = i % g.w, y = (i - x) / g.w;
    const on = mask[i] === 2 || (x + y) % 4 < 2;
    const o = i * 4;
    img.data[o] = 210;
    img.data[o + 1] = 154;
    img.data[o + 2] = 78;
    img.data[o + 3] = mask[i] === 2 ? 255 : on ? 220 : 60;
  }
  ctx.putImageData(img, 0, 0);
  return c.toDataURL();
}
