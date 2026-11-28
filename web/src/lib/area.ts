// Stats for a hand-drawn area, from the real grids the pipeline writes:
// JRC water history, FABDEM ground elevation, ESA WorldCover land cover, drinking-water risk points.
import terrain from "../../public/data/terrain.json";
import { bounds, dataUrl, isFlagship, KM_PER_DEG_LAT } from "./site";

export type Ring = [number, number][]; // lon, lat, closed or open

export type AreaStats = {
  areaHa: number;
  everWetHa: number;
  mostlyWetHa: number; // water in at least 75% of years
  seasonalHa: number; // water in some years, under 75%
  elevMin: number;
  elevMean: number;
  elevMax: number;
  cover: { key: string; es: string; en: string; ha: number; rgb: number[] }[];
  homes: { high: number; medium: number; low: number };
  refugePct: number;
};

export type Grids = {
  w: number;
  h: number;
  cellDeg: number;
  west: number;
  north: number;
  elev: Float32Array;
  occ: Uint8Array;
  coverW: number;
  coverH: number;
  coverPx: Uint8ClampedArray;
  coverWest: number;
  coverNorth: number;
  coverCellDeg: number;
  risk: { lon: number; lat: number; risk: "high" | "medium" | "low"; name?: string | null; kind?: string; flood?: boolean; lowLying?: boolean; farmSharePct?: number }[];
  refuge: Ring;
};

let cache: Promise<Grids> | null = null;

export function loadGrids(): Promise<Grids> {
  if (cache) return cache;
  cache = (async () => {
    const meta = await (await fetch(dataUrl("model/meta.json"))).json();
    const empty = { type: "FeatureCollection", features: [] };
    const json = (u: string) => fetch(u).then((r) => (r.ok ? r.json() : empty)).catch(() => empty);
    const [eb, ob, riskFc, refugeFc] = await Promise.all([
      fetch(dataUrl("model/elevation.bin")).then((r) => r.arrayBuffer()),
      fetch(dataUrl("model/occurrence.bin")).then((r) => r.arrayBuffer()),
      isFlagship() ? json(dataUrl("water-risk.geojson")) : Promise.resolve(empty),
      json(dataUrl("osm-refuge.geojson")),
    ]);
    const raw = new Uint16Array(eb);
    const elev = new Float32Array(raw.length);
    for (let i = 0; i < raw.length; i++) elev[i] = raw[i] * meta.elevationScale;
    // land cover (ESA WorldCover) exists for the flagship only; elsewhere an empty 1×1 layer
    const cv = document.createElement("canvas");
    const g = cv.getContext("2d", { willReadFrequently: true, colorSpace: "srgb" })!;
    if (isFlagship()) {
      const img = new Image();
      // onload, not img.decode(): decode() can stay pending while the tab is in the background
      await new Promise<void>((res) => {
        img.onload = () => res();
        img.onerror = () => res();
        img.src = dataUrl("landcover.png");
      });
      cv.width = img.width;
      cv.height = img.height;
      g.drawImage(img, 0, 0);
    } else cv.width = cv.height = 1;
    const [west, , east, north] = meta.bounds as number[];
    return {
      w: meta.width,
      h: meta.height,
      cellDeg: meta.cellDeg,
      west,
      north,
      elev,
      occ: new Uint8Array(ob),
      coverW: cv.width,
      coverH: cv.height,
      coverPx: g.getImageData(0, 0, cv.width, cv.height).data,
      coverWest: west,
      coverNorth: north,
      coverCellDeg: (east - west) / cv.width,
      risk: riskFc.features.map(
        (f: { geometry: { coordinates: number[] }; properties: { risk: "high" | "medium" | "low"; name?: string | null; kind?: string; flood?: boolean; lowLying?: boolean; farmSharePct?: number } }) => ({
          lon: f.geometry.coordinates[0],
          lat: f.geometry.coordinates[1],
          risk: f.properties.risk,
          name: f.properties.name ?? null,
          kind: f.properties.kind,
          flood: f.properties.flood,
          lowLying: f.properties.lowLying,
          farmSharePct: f.properties.farmSharePct,
        }),
      ),
      // the site outline, or the whole box when the site has none
      refuge: refugeFc.features[0]?.geometry.coordinates[0] ?? (() => {
        const b = bounds();
        return [[b.w, b.n], [b.e, b.n], [b.e, b.s], [b.w, b.s], [b.w, b.n]];
      })(),
    };
  })();
  return cache;
}


export function inside(ring: Ring, lon: number, lat: number) {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}


export function areaStats(g: Grids, ring: Ring): AreaStats {
  const lons = ring.map((p) => p[0]);
  const lats = ring.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...lons), Math.max(...lons), Math.min(...lats), Math.max(...lats)];
  // km per degree of longitude at the grid's middle latitude, so this works for any site
  const kmLon = 111.32 * Math.cos(((g.north - (g.h * g.cellDeg) / 2) * Math.PI) / 180);
  const cellHa = g.cellDeg * kmLon * g.cellDeg * KM_PER_DEG_LAT * 100;

  let cells = 0, ever = 0, mostly = 0, seasonal = 0, inRefuge = 0;
  let eMin = Infinity, eMax = -Infinity, eSum = 0;
  const c0 = Math.max(0, Math.floor((x0 - g.west) / g.cellDeg));
  const c1 = Math.min(g.w - 1, Math.ceil((x1 - g.west) / g.cellDeg));
  const r0 = Math.max(0, Math.floor((g.north - y1) / g.cellDeg));
  const r1 = Math.min(g.h - 1, Math.ceil((g.north - y0) / g.cellDeg));
  for (let r = r0; r <= r1; r++) {
    const lat = g.north - (r + 0.5) * g.cellDeg;
    for (let c = c0; c <= c1; c++) {
      const lon = g.west + (c + 0.5) * g.cellDeg;
      if (!inside(ring, lon, lat)) continue;
      const i = r * g.w + c;
      cells++;
      const o = g.occ[i];
      if (o > 0) ever++;
      if (o >= 75) mostly++;
      else if (o > 0) seasonal++;
      const e = g.elev[i];
      eMin = Math.min(eMin, e);
      eMax = Math.max(eMax, e);
      eSum += e;
      if (inside(g.refuge, lon, lat)) inRefuge++;
    }
  }

  // land cover at its own (finer) resolution, matched by colour to terrain.json classes
  const classes = Object.entries(terrain.cover).map(([key, v]) => ({ key, ...(v as { es: string; en: string; rgb: number[] }), n: 0 }));
  const cc0 = Math.max(0, Math.floor((x0 - g.coverWest) / g.coverCellDeg));
  const cc1 = Math.min(g.coverW - 1, Math.ceil((x1 - g.coverWest) / g.coverCellDeg));
  const cr0 = Math.max(0, Math.floor((g.coverNorth - y1) / g.coverCellDeg));
  const cr1 = Math.min(g.coverH - 1, Math.ceil((g.coverNorth - y0) / g.coverCellDeg));
  for (let r = cr0; r <= cr1; r++) {
    const lat = g.coverNorth - (r + 0.5) * g.coverCellDeg;
    for (let c = cc0; c <= cc1; c++) {
      const lon = g.coverWest + (c + 0.5) * g.coverCellDeg;
      if (!inside(ring, lon, lat)) continue;
      const i = (r * g.coverW + c) * 4;
      if (g.coverPx[i + 3] === 0) continue;
      // canvas readback premultiplies alpha, so match to the nearest class colour
      let best = null as (typeof classes)[number] | null;
      let bestD = 40 * 40;
      for (const k of classes) {
        const d = (k.rgb[0] - g.coverPx[i]) ** 2 + (k.rgb[1] - g.coverPx[i + 1]) ** 2 + (k.rgb[2] - g.coverPx[i + 2]) ** 2;
        if (d < bestD) {
          bestD = d;
          best = k;
        }
      }
      if (best) best.n++;
    }
  }
  const coverHa = g.coverCellDeg * kmLon * g.coverCellDeg * KM_PER_DEG_LAT * 100;

  const homes = { high: 0, medium: 0, low: 0 };
  for (const p of g.risk) if (inside(ring, p.lon, p.lat)) homes[p.risk]++;

  return {
    areaHa: Math.round(cells * cellHa),
    everWetHa: Math.round(ever * cellHa),
    mostlyWetHa: Math.round(mostly * cellHa),
    seasonalHa: Math.round(seasonal * cellHa),
    elevMin: cells ? Math.round(eMin * 10) / 10 : 0,
    elevMean: cells ? Math.round((eSum / cells) * 10) / 10 : 0,
    elevMax: cells ? Math.round(eMax * 10) / 10 : 0,
    cover: classes
      .filter((k) => k.n > 0)
      .map((k) => ({ key: k.key, es: k.es, en: k.en, rgb: k.rgb, ha: Math.round(k.n * coverHa) }))
      .sort((a, b) => b.ha - a.ha),
    homes,
    refugePct: cells ? Math.round((inRefuge / cells) * 100) : 0,
  };
}
