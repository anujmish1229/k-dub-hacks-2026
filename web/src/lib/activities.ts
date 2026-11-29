// What people do here, on this pass: where a boat can still go, where the fish and the birds are, how far cattle walk
// to water, which roads are under water, and (at the Atchafalaya) where the crawfish are. Each activity gets a status,
// and when the usual way doesn't work, alternatives drawn on the map: a route that stays on water, another landing
// near the water, the nearest water for a pasture.
//
// It stands on this pass's radar map (open water / water under vegetation / no water), the rivers from OpenStreetMap
// (a channel narrower than a radar cell reads as dry, so it counts as "uncertain", not dry), the 1984-2021 record (how
// often a cell is wet) and, at Caño Negro, the land-cover map (pasture) and the roads and villages from OSM. Radar
// can't measure depth: a route is "passable", "uncertain" or "dry", never "deep enough".
import type { Grids } from "./area";
import { figures, type Pass } from "../data";
import { pixels } from "./frames";
import { cellHa, cellKm, Heap, N8, toCell, toLonLat, type LonLat } from "./sim";
import { boxOf, centreOf, components, distanceTo } from "./risk";
import { dataUrl, isFlagship, site } from "./site";
import { zoneColor } from "./palette";
import type { RiverLine } from "./fix";

export type ActivityId = "boat" | "fish" | "birds" | "cattle" | "roads" | "crawfish";
export type Status = "good" | "harder" | "blocked" | "none";
export type Spot = { id: string; cells: number[]; ha: number; at: LonLat; box: [number, number, number, number]; color: string; note: { es: string; en: string }; reach?: { es: string; en: string } };
export type Activity = {
  id: ActivityId;
  status: Status;
  /** one plain line: how it is today */
  headline: { es: string; en: string };
  /** what to do instead, when the usual way doesn't work */
  instead: { es: string; en: string }[];
  spots: Spot[];
  /** map features: route lines (kind path / fix / outlet), labelled points */
  features: GeoJSON.Feature[];
  /** boats only: the usual route's length and how much of it looks open, uncertain or dry (km) */
  route?: { km: number; passableKm: number; uncertainKm: number; dryKm: number };
};
export type Activities = { list: Activity[]; date: string };

// ---------------------------------------------------------------- the water on this pass

/** 0 no water, 1 open water, 2 water under vegetation */
export async function waterNow(g: Grids, url: string): Promise<Uint8Array | null> {
  const px = await pixels(url).catch(() => null);
  if (!px) return null;
  const m = new Uint8Array(g.w * g.h);
  for (let r = 0; r < g.h; r++)
    for (let c = 0; c < g.w; c++) {
      const pc = px.w === g.w ? c : Math.floor((c / g.w) * px.w);
      const pr = px.h === g.h ? r : Math.floor((r / g.h) * px.h);
      const o = (pr * px.w + pc) * 4;
      if (px.data[o + 3] > 0) m[r * g.w + c] = px.data[o] < 90 ? 1 : 2;
    }
  return m;
}

/** river lines on the grid, one cell either side */
export function channelMask(g: Grids, rivers: RiverLine[]): Uint8Array {
  const m = new Uint8Array(g.w * g.h);
  const mark = (i: number) => {
    if (i < 0) return;
    const c = i % g.w, r = (i - c) / g.w;
    for (const [dc, dr] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]])
      if (c + dc >= 0 && c + dc < g.w && r + dr >= 0 && r + dr < g.h) m[(r + dr) * g.w + c + dc] = 1;
  };
  for (const r of rivers)
    for (let k = 1; k < r.coords.length; k++) {
      const [a, b] = [r.coords[k - 1], r.coords[k]];
      const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (g.cellDeg * 0.5)));
      for (let s = 0; s <= n; s++) mark(toCell(g, [a[0] + ((b[0] - a[0]) * s) / n, a[1] + ((b[1] - a[1]) * s) / n]));
    }
  return m;
}

/** the nearest cell to `at` that passes `ok`, searching outwards up to `maxCells` (or -1) */
function nearest(g: Grids, at: LonLat, ok: (i: number) => boolean, maxCells = 120): number {
  const s = toCell(g, at);
  if (s < 0) return -1;
  if (ok(s)) return s;
  const c0 = s % g.w, r0 = (s - c0) / g.w;
  for (let rad = 1; rad <= maxCells; rad++) {
    let best = -1, bd = Infinity;
    for (let dr = -rad; dr <= rad; dr++)
      for (const dc of Math.abs(dr) === rad ? Array.from({ length: 2 * rad + 1 }, (_, k) => k - rad) : [-rad, rad]) {
        const c = c0 + dc, r = r0 + dr;
        if (c < 0 || r < 0 || c >= g.w || r >= g.h) continue;
        const i = r * g.w + c;
        const d = dc * dc + dr * dr;
        if (d < bd && ok(i)) [best, bd] = [i, d];
      }
    if (best >= 0) return best;
  }
  return -1;
}

// ---------------------------------------------------------------- the boat route (ported from the iPhone app)

type Seg = { kind: "passable" | "uncertain" | "dry"; points: LonLat[] };
type Route = { segs: Seg[]; km: number; passableKm: number; uncertainKm: number; dryKm: number; cells: number[] };

function boatRoute(g: Grids, cls: Uint8Array, ch: Uint8Array, s: number, t: number, dryCost = 80): Route | null {
  if (s < 0 || t < 0) return null;
  const N = g.w * g.h;
  const cost = new Float64Array(N).fill(Infinity);
  const from = new Int32Array(N).fill(-1);
  const heap = new Heap();
  cost[s] = 0;
  heap.push(0, s);
  const tc = t % g.w, tr = (t - tc) / g.w;
  while (heap.n) {
    const i = heap.pop();
    if (i === t) break;
    const c = i % g.w, r = (i - c) / g.w;
    for (const [dc, dr, d] of N8) {
      const nc = c + dc, nr = r + dr;
      if (nc < 0 || nr < 0 || nc >= g.w || nr >= g.h) continue;
      const j = nr * g.w + nc;
      const step = cls[j] === 1 ? 1 : cls[j] === 2 ? 4 : ch[j] ? 6 : dryCost;
      if (!isFinite(step)) continue;
      const v = cost[i] + d * step;
      if (v < cost[j]) {
        cost[j] = v;
        from[j] = i;
        heap.push(v + Math.hypot(nc - tc, nr - tr), j);
      }
    }
  }
  if (!isFinite(cost[t])) return null;
  const cells: number[] = [];
  for (let i = t; i >= 0; i = from[i]) cells.push(i);
  cells.reverse();
  const kindOf = (i: number): Seg["kind"] => (cls[i] === 1 ? "passable" : cls[i] === 2 || ch[i] ? "uncertain" : "dry");
  const kinds = cells.map(kindOf);
  // single-cell flickers read as noise, not stretches
  for (let k = 2; k < kinds.length - 2; k++) if (kinds[k - 1] === kinds[k + 1] && kinds[k] !== kinds[k - 1]) kinds[k] = kinds[k - 1];
  const km1 = cellKm(g);
  const dist = { passable: 0, uncertain: 0, dry: 0 };
  const segs: Seg[] = [];
  let cur: LonLat[] = [toLonLat(g, cells[0])], curKind = kinds[0];
  for (let k = 1; k < cells.length; k++) {
    const a = cells[k - 1], b = cells[k];
    dist[kinds[k]] += (Math.abs((a % g.w) - (b % g.w)) + Math.abs(Math.floor(a / g.w) - Math.floor(b / g.w)) === 2 ? Math.SQRT2 : 1) * km1;
    const p = toLonLat(g, b);
    if (kinds[k] !== curKind) {
      cur.push(p);
      segs.push({ kind: curKind, points: cur });
      cur = [p];
      curKind = kinds[k];
    } else if (k % 3 === 0 || k === cells.length - 1) cur.push(p);
  }
  if (cur.length > 1) segs.push({ kind: curKind, points: cur });
  return { segs, km: dist.passable + dist.uncertain + dist.dry, passableKm: dist.passable, uncertainKm: dist.uncertain, dryKm: dist.dry, cells };
}

/** every cell a boat can reach from `s` without crossing dry ground (open water, water under plants, channels) */
function reachFrom(g: Grids, cls: Uint8Array, ch: Uint8Array, s: number): Uint8Array {
  const seen = new Uint8Array(g.w * g.h);
  if (s < 0) return seen;
  const q = [s];
  seen[s] = 1;
  while (q.length) {
    const i = q.pop()!;
    const c = i % g.w, r = (i - c) / g.w;
    for (const [dc, dr] of N8) {
      const nc = c + dc, nr = r + dr;
      if (nc < 0 || nr < 0 || nc >= g.w || nr >= g.h) continue;
      const j = nr * g.w + nc;
      if (!seen[j] && (cls[j] || ch[j])) {
        seen[j] = 1;
        q.push(j);
      }
    }
  }
  return seen;
}

const lineFeature = (kind: string, coords: LonLat[]): GeoJSON.Feature => ({ type: "Feature", properties: { kind }, geometry: { type: "LineString", coordinates: coords } });
const pointFeature = (kind: string, at: LonLat, label?: { text: string; tone: string; step?: number | null }): GeoJSON.Feature => ({
  type: "Feature",
  properties: { kind, ...(label ? { label: label.text, tone: label.tone, step: label.step ?? null } : {}) },
  geometry: { type: "Point", coordinates: at },
});
const routeFeatures = (r: Route) => r.segs.map((s) => lineFeature(s.kind === "passable" ? "path" : s.kind === "uncertain" ? "fix" : "outlet", s.points));

// ---------------------------------------------------------------- places on the map

export type Named = { name: string; at: LonLat };
let placesP: Promise<Named[]> | null = null;
export const loadPlaces = () =>
  (placesP ??= fetch(dataUrl("osm-places.geojson"))
    .then((r) => (r.ok ? r.json() : { features: [] }))
    .then((fc: { features: { properties: { name?: string } | null; geometry: GeoJSON.Geometry }[] }) =>
      fc.features.filter((f) => f.properties?.name && f.geometry.type === "Point").map((f) => ({ name: f.properties!.name!, at: (f.geometry as GeoJSON.Point).coordinates as LonLat })),
    )
    .catch(() => []));
let roadsP: Promise<LonLat[][]> | null = null;
const loadRoads = () =>
  (roadsP ??= fetch(dataUrl("osm-roads.geojson"))
    .then((r) => (r.ok ? r.json() : { features: [] }))
    .then((fc: { features: { geometry: GeoJSON.Geometry }[] }) =>
      fc.features.flatMap((f) => (f.geometry.type === "LineString" ? [f.geometry.coordinates as LonLat[]] : f.geometry.type === "MultiLineString" ? (f.geometry.coordinates as LonLat[][]) : [])),
    )
    .catch(() => []));
export const kmBetween = (a: LonLat, b: LonLat) => Math.hypot((a[0] - b[0]) * 111.32 * Math.cos((a[1] * Math.PI) / 180), (a[1] - b[1]) * 110.57);
const nearestPlace = (places: Named[], at: LonLat) => places.reduce<Named | null>((best, p) => (!best || kmBetween(p.at, at) < kmBetween(best.at, at) ? p : best), null);

// ---------------------------------------------------------------- the activities

/** where boats usually go at Caño Negro: down the Río Frío from upstream (Los Chiles) into the refuge, to the lagoon */
const BOAT = { from: [-84.7393, 10.9459] as LonLat, to: [-84.7835, 10.885] as LonLat, village: [-84.78652, 10.89231] as LonLat };

export async function findActivities(pass: Pass, g: Grids, rivers: RiverLine[], lang: "es" | "en" = "en"): Promise<Activities | null> {
  const es = lang === "es";
  const url = figures(pass).overlay;
  if (!url) return null;
  const cls = await waterNow(g, url);
  if (!cls) return null;
  const [places, roads] = await Promise.all(isFlagship() ? [loadPlaces(), loadRoads()] : [Promise.resolve([] as Named[]), Promise.resolve([] as LonLat[][])]);
  const N = g.w * g.h;
  const ha1 = cellHa(g), km1 = cellKm(g);
  const ch = channelMask(g, rivers);
  const wetNow = new Uint8Array(N);
  for (let i = 0; i < N; i++) wetNow[i] = cls[i] ? 1 : 0;
  const n0 = (v: number) => Math.round(v).toLocaleString("en-US");
  const n1 = (v: number) => (Math.round(v * 10) / 10).toString();
  const list: Activity[] = [];

  // roads on the grid, for "how far from a road" and "which roads are under water"
  const road = new Uint8Array(N);
  for (const line of roads)
    for (let k = 1; k < line.length; k++) {
      const [a, b] = [line[k - 1], line[k]];
      const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (g.cellDeg * 0.5)));
      for (let s = 0; s <= n; s++) {
        const i = toCell(g, [a[0] + ((b[0] - a[0]) * s) / n, a[1] + ((b[1] - a[1]) * s) / n]);
        if (i >= 0) road[i] = 1;
      }
    }
  const roadDist = roads.length ? distanceTo(road, g.w, g.h) : null;

  // ---- boats: the usual route, where a boat can reach, and what to do if the route has dry stretches
  let reach: Uint8Array | null = null;
  if (isFlagship()) {
    const water = (i: number) => cls[i] > 0 || ch[i] === 1;
    const s = nearest(g, BOAT.from, water), t = nearest(g, BOAT.to, (i) => cls[i] === 1, 200);
    const r = boatRoute(g, cls, ch, s, t);
    reach = reachFrom(g, cls, ch, s);
    const feats: GeoJSON.Feature[] = [];
    const instead: Activity["instead"] = [];
    let status: Status = "good";
    if (r) {
      feats.push(...routeFeatures(r));
      feats.push(pointFeature("source", toLonLat(g, s), { text: "Río Frío", tone: "blue", step: 1 }));
      feats.push(pointFeature("end", toLonLat(g, t), { text: es ? "Laguna" : "Lagoon", tone: "blue", step: 2 }));
      if (r.dryKm > 0.3) {
        status = "blocked";
        // the water a boat can still reach from the river, and the biggest piece of it
        let best = -1, bestHa = 0;
        const parts = components(Uint8Array.from(cls, (v, i) => (v === 1 && reach![i] ? 1 : 0)), g.w, g.h);
        for (let k = 0; k < parts.length; k++) if (parts[k].length * ha1 > bestHa) [best, bestHa] = [k, parts[k].length * ha1];
        if (best >= 0 && bestHa >= 5) {
          const at = centreOf(g, parts[best]);
          const tt = nearest(g, at, (i) => cls[i] === 1 && reach![i] === 1);
          const alt = boatRoute(g, cls, ch, s, tt, Infinity);
          if (alt) {
            feats.push(...alt.segs.map((sg) => lineFeature(sg.kind === "passable" ? "path" : "fix", sg.points)));
            feats.push(pointFeature("pond", toLonLat(g, tt), { text: `B · ${n0(bestHa)} ha, ${n1(alt.km)} km`, tone: "blue" }));
            instead.push({
              es: `Quedarse en el agua que sí está conectada: hasta B (${n0(bestHa)} ha de agua abierta, ${n1(alt.km)} km por el río) sin cruzar tramos secos.`,
              en: `Stay on water that is still connected: go to B (${n0(bestHa)} ha of open water, ${n1(alt.km)} km by river) without crossing dry stretches.`,
            });
          }
        }
      }
      if (r.dryKm <= 0.3 && r.uncertainKm > r.passableKm * 0.5) status = "harder";
      if (status !== "good") {
        // another landing: the lagoon's biggest open water, reached from the nearest road instead of by river
        const lagoon = nearest(g, BOAT.to, (i) => cls[i] === 1, 200);
        if (lagoon >= 0 && roadDist) {
          const body = components(Uint8Array.from(cls, (v) => (v === 1 ? 1 : 0)), g.w, g.h).find((p) => p.includes(lagoon));
          if (body && body.length * ha1 >= 5) {
            const inBody = new Uint8Array(N);
            for (const i of body) inBody[i] = 1;
            const toBody = distanceTo(inBody, g.w, g.h);
            let bestRoad = -1;
            for (let i = 0; i < N; i++) if (road[i] && (bestRoad < 0 || toBody[i] < toBody[bestRoad])) bestRoad = i;
            if (bestRoad >= 0) {
              const shore = nearest(g, toLonLat(g, bestRoad), (i) => inBody[i] === 1, 400);
              const walkKm = toBody[bestRoad] * km1;
              const near = nearestPlace(places, toLonLat(g, bestRoad));
              feats.push(lineFeature("well", [toLonLat(g, bestRoad), toLonLat(g, shore)]));
              feats.push(pointFeature("well", toLonLat(g, bestRoad), { text: near ? `${near.name}: ${es ? "entrar desde el camino" : "go in from the road"}` : es ? "Entrar desde el camino" : "Go in from the road", tone: "bone", step: 3 }));
              instead.push({
                es: `Entrar por tierra: desde el camino${near ? ` en ${near.name}` : ""} hay ${walkKm < 0.05 ? "acceso directo" : `${n1(walkKm)} km`} hasta el agua abierta de la laguna (${n0(body.length * ha1)} ha). Pregunte a un guía antes de salir.`,
                en: `Go in by land: from the road${near ? ` at ${near.name}` : ""} it's ${walkKm < 0.05 ? "right at" : `${n1(walkKm)} km to`} the lagoon's open water (${n0(body.length * ha1)} ha). Ask a guide before going out.`,
              });
            }
          }
        }
      }
      list.push({
        id: "boat",
        status,
        headline:
          status === "blocked"
            ? { es: `Del Río Frío a la laguna hay ${n1(r.dryKm)} km que se ven secos en esta pasada: un bote podría no pasar.`, en: `From the Río Frío to the lagoon, ${n1(r.dryKm)} km look dry on this pass: a boat may not get through.` }
            : status === "harder"
              ? { es: `Hay agua en la ruta, pero ${n1(r.uncertainKm)} de ${n1(r.km)} km pasan por canales angostos o entre plantas que el radar no ve bien.`, en: `There's water along the route, but ${n1(r.uncertainKm)} of ${n1(r.km)} km run through narrow channels or plants the radar can't see well.` }
              : { es: `Hay agua abierta en casi toda la ruta del Río Frío a la laguna (${n1(r.km)} km).`, en: `Open water along nearly the whole route from the Río Frío to the lagoon (${n1(r.km)} km).` },
        instead,
        spots: [],
        features: feats,
        route: { km: r.km, passableKm: r.passableKm, uncertainKm: r.uncertainKm, dryKm: r.dryKm },
      });
    }
  }

  // ---- fishing: the fish crowd into the water that's left; the spots that hold it most years first
  {
    const parts = components(Uint8Array.from(cls, (v) => (v === 1 ? 1 : 0)), g.w, g.h).filter((p) => p.length * ha1 >= 5);
    const scored = parts
      .map((cells) => {
        let occ = 0, reachable = false, roadKm = Infinity;
        for (const i of cells) {
          occ += g.occ[i];
          if (reach?.[i]) reachable = true;
          if (roadDist) roadKm = Math.min(roadKm, roadDist[i] * km1);
        }
        occ /= cells.length;
        return { cells, ha: cells.length * ha1, occ, reachable, roadKm, score: cells.length * (0.5 + occ / 100) };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 3);
    const spots: Spot[] = scored.map((s, k) => ({
      id: `P${k + 1}`,
      cells: s.cells,
      ha: s.ha,
      at: centreOf(g, s.cells),
      box: boxOf(g, s.cells),
      color: zoneColor(k),
      note: { es: `${n0(s.ha)} ha de agua abierta; con agua en el ${Math.round(s.occ)} % de los años desde 1984.`, en: `${n0(s.ha)} ha of open water; wet in ${Math.round(s.occ)}% of years since 1984.` },
      reach: s.reachable
        ? { es: "Se llega en bote desde el Río Frío.", en: "Reachable by boat from the Río Frío." }
        : isFinite(s.roadKm)
          ? { es: s.roadKm < 0.1 ? "Junto a un camino." : `A ${n1(s.roadKm)} km del camino más cercano.`, en: s.roadKm < 0.1 ? "Next to a road." : `${n1(s.roadKm)} km from the nearest road.` }
          : undefined,
    }));
    const total = parts.reduce((a, p) => a + p.length, 0) * ha1;
    list.push({
      id: "fish",
      status: spots.length ? "good" : "none",
      headline: spots.length
        ? { es: `Los peces se juntan en el agua que queda: ${n0(total)} ha de agua abierta en ${parts.length} lugares. Estos ${spots.length} la tienen casi todos los años.`, en: `Fish crowd into the water that's left: ${n0(total)} ha of open water in ${parts.length} places. These ${spots.length} hold water most years.` }
        : { es: "No hay cuerpos de agua abierta de 5 ha o más en esta pasada.", en: "No open water of 5 ha or more on this pass." },
      instead: [
        {
          es: "Con poca agua los peces están más juntos y más estresados: respete las tallas mínimas y las épocas de veda, y pregunte a SINAC o a INCOPESCA qué está permitido en el refugio.",
          en: "With little water, fish are crowded and stressed: keep to size limits and closed seasons, and ask SINAC or INCOPESCA what's allowed in the refuge.",
        },
      ],
      spots,
      features: spots.map((s) => pointFeature("label", s.at, { text: `${s.id} · ${n0(s.ha)} ha`, tone: s.color })),
    });
  }

  // ---- birds: waders feed on the mud the water just left; the big birds stay by the remaining water
  {
    const D = distanceTo(wetNow, g.w, g.h);
    const flat = new Uint8Array(N);
    for (let i = 0; i < N; i++) flat[i] = !cls[i] && g.occ[i] >= 50 && D[i] <= 3 ? 1 : 0;
    const parts = components(flat, g.w, g.h)
      .filter((p) => p.length * ha1 >= 3)
      .sort((a, b) => b.length - a.length)
      .slice(0, 3);
    const spots: Spot[] = parts.map((cells, k) => ({
      id: `A${k + 1}`,
      cells,
      ha: cells.length * ha1,
      at: centreOf(g, cells),
      box: boxOf(g, cells),
      color: zoneColor(k + 2),
      note: { es: `${n0(cells.length * ha1)} ha de barro recién descubierto, junto al agua.`, en: `${n0(cells.length * ha1)} ha of freshly exposed mud next to the water.` },
    }));
    list.push({
      id: "birds",
      status: spots.length ? "good" : "none",
      headline: spots.length
        ? { es: "Las aves zancudas comen en el barro que el agua acaba de dejar: estas orillas son buenas para verlas.", en: "Wading birds feed on the mud the water has just left: these shores are good for watching them." }
        : { es: "No hay orillas recién descubiertas grandes en esta pasada.", en: "No large freshly exposed shores on this pass." },
      instead: [{ es: "Observe desde la orilla o el bote sin bajar al barro: es blando y es donde las aves comen.", en: "Watch from the shore or the boat without stepping onto the mud: it's soft, and it's where the birds feed." }],
      spots,
      features: spots.map((s) => pointFeature("label", s.at, { text: `${s.id} · ${n0(s.ha)} ha`, tone: s.color })),
    });
  }

  // ---- cattle: pastures whose nearest water is now much further than usual, and that water
  if (isFlagship() && g.coverW === g.w && g.coverH === g.h) {
    const GRASS = [150, 140, 92];
    const grass = new Uint8Array(N);
    for (let i = 0; i < N; i++) {
      const o = i * 4;
      grass[i] = Math.abs(g.coverPx[o] - GRASS[0]) + Math.abs(g.coverPx[o + 1] - GRASS[1]) + Math.abs(g.coverPx[o + 2] - GRASS[2]) < 12 ? 1 : 0;
    }
    const Dnow = distanceTo(wetNow, g.w, g.h);
    const usual = Uint8Array.from(g.occ, (o) => (o >= 50 ? 1 : 0));
    const Dusual = distanceTo(usual, g.w, g.h);
    const med = (v: number[]) => v.sort((a, b) => a - b)[Math.floor(v.length / 2)];
    const blocks = components(grass, g.w, g.h)
      .filter((p) => p.length * ha1 >= 20)
      .map((cells) => ({ cells, now: med(cells.map((i) => Dnow[i])) * km1, before: med(cells.map((i) => Dusual[i])) * km1 }))
      .filter((b) => b.now > 1 && b.now - b.before > 0.3)
      .sort((a, b) => b.now - a.now)
      .slice(0, 3);
    const feats: GeoJSON.Feature[] = [];
    const spots: Spot[] = blocks.map((b, k) => {
      const at = centreOf(g, b.cells);
      const w = nearest(g, at, (i) => cls[i] > 0, 400);
      if (w >= 0) {
        feats.push(lineFeature("fix", [at, toLonLat(g, w)]));
        feats.push(pointFeature("source", toLonLat(g, w), { text: `${n1(kmBetween(at, toLonLat(g, w)))} km`, tone: "blue" }));
      }
      return {
        id: `G${k + 1}`,
        cells: b.cells,
        ha: b.cells.length * ha1,
        at,
        box: boxOf(g, b.cells),
        color: "#4E8A3A",
        note: { es: `Pasto a ${n1(b.now)} km del agua más cercana hoy (normalmente ${n1(b.before)} km).`, en: `Pasture ${n1(b.now)} km from the nearest water today (usually ${n1(b.before)} km).` },
      };
    });
    feats.push(...spots.map((s) => pointFeature("label", s.at, { text: `${s.id} · ${n0(s.ha)} ha`, tone: "green" })));
    list.push({
      id: "cattle",
      status: spots.length ? "harder" : "good",
      headline: spots.length
        ? { es: `En ${spots.length} potreros el agua quedó más lejos de lo normal: el ganado camina más para beber.`, en: `In ${spots.length} pastures the water is further away than usual: cattle walk further to drink.` }
        : { es: "Ningún potrero grande quedó lejos del agua en esta pasada.", en: "No large pasture is far from water on this pass." },
      instead: spots.length
        ? [
            { es: "Las líneas azules llevan al agua más cercana hoy. Si no hay paso, un bebedero o un pozo cerca del potrero evita que el ganado entre al humedal.", en: "The blue lines lead to the nearest water today. If there's no way through, a trough or a well by the pasture keeps cattle out of the wetland." },
          ]
        : [],
      spots,
      features: feats,
    });
  }

  // ---- roads under water (in the wet season): stretches of road the radar sees as water, bridges left out
  if (roads.length) {
    const feats: GeoJSON.Feature[] = [];
    let km = 0;
    // radar speckle on a road is not a flood: count only open water that is part of a patch of 2 ha or more
    const bigOpen = new Uint8Array(N);
    for (const p of components(Uint8Array.from(cls, (v) => (v === 1 ? 1 : 0)), g.w, g.h)) if (p.length * ha1 >= 2) for (const i of p) bigOpen[i] = 1;
    for (const line of roads) {
      let run: LonLat[] = [];
      const flush = () => {
        if (run.length >= 6) {
          feats.push(lineFeature("outlet", run));
          km += (run.length - 1) * g.cellDeg * 0.5 * 111;
        }
        run = [];
      };
      for (let k = 1; k < line.length; k++) {
        const [a, b] = [line[k - 1], line[k]];
        const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (g.cellDeg * 0.5)));
        for (let s = 0; s <= n; s++) {
          const p: LonLat = [a[0] + ((b[0] - a[0]) * s) / n, a[1] + ((b[1] - a[1]) * s) / n];
          const i = toCell(g, p);
          if (i >= 0 && bigOpen[i] && !ch[i] && g.occ[i] < 75) run.push(p);
          else flush();
        }
      }
      flush();
    }
    list.push({
      id: "roads",
      status: feats.length ? "blocked" : "good",
      headline: feats.length
        ? { es: `Unos ${n1(km)} km de camino se ven bajo agua en esta pasada (en ocre).`, en: `About ${n1(km)} km of road look under water on this pass (in ochre).` }
        : { es: "Ningún camino se ve bajo agua en esta pasada.", en: "No road looks under water on this pass." },
      instead: feats.length ? [{ es: "No cruce agua que corre sobre el camino: busque otra ruta o espere a que baje.", en: "Don't drive through water running over a road: take another way or wait for it to drop." }] : [],
      spots: [],
      features: feats,
    });
  }

  // ---- crawfish (the Atchafalaya): they live in flooded forest, water under the trees
  if (site.slug === "atchafalaya-basin") {
    const parts = components(Uint8Array.from(cls, (v) => (v === 2 ? 1 : 0)), g.w, g.h)
      .filter((p) => p.length * ha1 >= 10)
      .sort((a, b) => b.length - a.length)
      .slice(0, 3);
    const total = parts.reduce((a, p) => a + p.length, 0) * ha1;
    const spots: Spot[] = parts.map((cells, k) => ({
      id: `C${k + 1}`,
      cells,
      ha: cells.length * ha1,
      at: centreOf(g, cells),
      box: boxOf(g, cells),
      color: zoneColor(k),
      note: { es: `${n0(cells.length * ha1)} ha de bosque inundado.`, en: `${n0(cells.length * ha1)} ha of flooded forest.` },
    }));
    list.push({
      id: "crawfish",
      status: spots.length ? "good" : "harder",
      headline: spots.length
        ? { es: `Los cangrejos de río viven en el bosque inundado: ${n0(total)} ha con agua bajo los árboles en esta pasada.`, en: `Crawfish live in flooded forest: ${n0(total)} ha with water under the trees on this pass.` }
        : { es: "Casi no hay agua bajo los árboles en esta pasada: mala época para el cangrejo.", en: "Almost no water under the trees on this pass: a poor time for crawfish." },
      instead: [],
      spots,
      features: spots.map((s) => pointFeature("label", s.at, { text: `${s.id} · ${n0(s.ha)} ha`, tone: s.color })),
    });
  }

  return { list, date: pass.date };
}

/** the picked activity's spots as one hatched image on the site grid */
export function activityImage(g: Grids, a: Activity | null): string | null {
  if (!a || !a.spots.length) return null;
  const c = document.createElement("canvas");
  c.width = g.w;
  c.height = g.h;
  const ctx = c.getContext("2d")!;
  const img = ctx.createImageData(g.w, g.h);
  for (const s of a.spots) {
    const v = parseInt(s.color.slice(1), 16);
    const rgb = [(v >> 16) & 255, (v >> 8) & 255, v & 255];
    for (const i of s.cells) {
      const x = i % g.w, y = (i - x) / g.w;
      img.data.set([...rgb, (x + y) % 3 === 0 ? 240 : 90], i * 4);
    }
  }
  ctx.putImageData(img, 0, 0);
  return c.toDataURL();
}
