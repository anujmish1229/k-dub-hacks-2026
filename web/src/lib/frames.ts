// Time machine frames: the pipeline's water maps (NISAR pass overlays and monthly OPERA maps) on one grid,
// plus the change and how-often maps computed from them in the browser.
import type { Ring } from "./area";
import { inside } from "./area";
import { bounds, dataUrl, gridCellHa } from "./site";
export { gridCellHa };

export type HistoryFrame = { month: string; date: string; openWaterHa: number; coverage: number; png: string };
export type MonthNormal = { lowHa: number; medianHa: number; highHa: number; dates: number };
export type History = { source: string; frames: HistoryFrame[]; normal: Record<string, MonthNormal> };

let historyP: Promise<History | null> | null = null;
/** history.json is written by `run.py history`; null until it exists. */
export function loadHistory(): Promise<History | null> {
  if (!historyP)
    historyP = fetch(dataUrl("history.json"))
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);
  return historyP;
}

// every map here sits on the current site's pipeline grid (its bbox at the site's resolution)

type Px = { data: Uint8ClampedArray; w: number; h: number };
const pxCache = new Map<string, Promise<Px>>();
export function pixels(url: string): Promise<Px> {
  let p = pxCache.get(url);
  if (!p) {
    p = new Promise<Px>((res, rej) => {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement("canvas");
        c.width = img.width;
        c.height = img.height;
        const g = c.getContext("2d", { willReadFrequently: true })!;
        g.drawImage(img, 0, 0);
        res({ data: g.getImageData(0, 0, c.width, c.height).data, w: c.width, h: c.height });
      };
      img.onerror = rej;
      img.src = url;
    });
    pxCache.set(url, p);
  }
  return p;
}

const wet = (px: Px, i: number) => px.data[i * 4 + 3] > 0;

function toUrl(w: number, h: number, paint: (img: ImageData) => void) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d")!;
  const img = g.createImageData(w, h);
  paint(img);
  g.putImageData(img, 0, 0);
  return c.toDataURL();
}

let refugeP: Promise<{ mask: Uint8Array; w: number; h: number }> | null = null;
/** The refuge outline rasterised on the pipeline grid, so hectares here match the pipeline's (counted inside the refuge). */
export function refugeMask(w: number, h: number) {
  const B = bounds();
  if (!refugeP)
    refugeP = fetch(dataUrl("osm-refuge.geojson"))
      .then((r) => (r.ok ? r.json() : { type: "FeatureCollection", features: [] }))
      .catch(() => ({ type: "FeatureCollection", features: [] }))
      .then((fc: GeoJSON.FeatureCollection) => {
        // a site without an outline counts the whole box
        if (!fc.features.length) return { mask: new Uint8Array(w * h).fill(1), w, h };
        const c = document.createElement("canvas");
        c.width = w;
        c.height = h;
        const g = c.getContext("2d", { willReadFrequently: true })!;
        g.fillStyle = "#fff";
        g.beginPath();
        for (const f of fc.features) {
          const geom = f.geometry;
          const polys = geom.type === "Polygon" ? [geom.coordinates] : geom.type === "MultiPolygon" ? geom.coordinates : [];
          for (const poly of polys)
            for (const ring of poly) {
              ring.forEach(([lon, lat], k) => {
                const x = ((lon - B.w) / (B.e - B.w)) * w;
                const y = ((B.n - lat) / (B.n - B.s)) * h;
                if (k) g.lineTo(x, y);
                else g.moveTo(x, y);
              });
              g.closePath();
            }
        }
        g.fill("evenodd");
        const d = g.getImageData(0, 0, w, h).data;
        const mask = new Uint8Array(w * h);
        for (let i = 0; i < w * h; i++) mask[i] = d[i * 4 + 3] > 127 ? 1 : 0;
        return { mask, w, h };
      });
  return refugeP;
}

/**
 * Change between two maps: new water in solid blue, water lost in ochre 45° hatching, unchanged water faint.
 * Drawn everywhere; hectares counted inside the refuge only, like every other number in the app.
 */
export async function changeUrl(beforeUrl: string, afterUrl: string): Promise<{ url: string; gainedPx: number; lostPx: number }> {
  const [a, b] = await Promise.all([pixels(beforeUrl), pixels(afterUrl)]);
  const refuge = await refugeMask(b.w, b.h);
  const inRefuge = refuge.w === b.w && refuge.h === b.h ? (i: number) => refuge.mask[i] === 1 : () => true;
  let gained = 0, lost = 0;
  const url = toUrl(b.w, b.h, (img) => {
    for (let i = 0; i < b.w * b.h; i++) {
      const wa = wet(a, i), wb = wet(b, i);
      if (!wa && !wb) continue;
      const o = i * 4;
      const x = i % b.w, y = (i - x) / b.w;
      if (wb && !wa) {
        if (inRefuge(i)) gained++;
        img.data.set([47, 138, 214, 240], o);
      } else if (wa && !wb) {
        if (inRefuge(i)) lost++;
        img.data.set([210, 154, 78, (x + y) % 4 < 2 ? 235 : 70], o);
      } else img.data.set([47, 138, 214, 55], o);
    }
  });
  return { url, gainedPx: gained, lostPx: lost };
}

/** The usual water for a calendar month: cells wet in at least half of that month's maps (the same rule as the
 *  lagoon picture's "a normal November"), drawn in a soft blue. */
export async function usualUrl(urls: string[]): Promise<string | null> {
  if (!urls.length) return null;
  const maps = await Promise.all(urls.map(pixels));
  const { w, h } = maps[0];
  const count = new Uint16Array(w * h);
  for (const m of maps) for (let i = 0; i < w * h; i++) if (wet(m, i)) count[i]++;
  return toUrl(w, h, (img) => {
    for (let i = 0; i < w * h; i++) if (count[i] * 2 >= maps.length) img.data.set([111, 163, 217, 215], i * 4);
  });
}

/** How often each spot held water across the frames, in four steps drawn as dot density (no smooth heatmap). */
export async function howOftenUrl(urls: string[]): Promise<string> {
  const maps = await Promise.all(urls.map(pixels));
  const { w, h } = maps[0];
  const count = new Uint16Array(w * h);
  for (const m of maps) for (let i = 0; i < w * h; i++) if (wet(m, i)) count[i]++;
  return toUrl(w, h, (img) => {
    for (let i = 0; i < w * h; i++) {
      if (!count[i]) continue;
      const share = count[i] / maps.length;
      const x = i % w, y = (i - x) / w;
      // denser dots where water is more often: 1 in 4, 1 in 2, 3 in 4, every cell
      const on = share >= 0.75 ? true : share >= 0.5 ? (x + y) % 4 !== 0 : share >= 0.25 ? (x + y) % 2 === 0 : x % 2 === 0 && y % 2 === 0;
      if (!on) continue;
      img.data.set([47, 138, 214, share >= 0.75 ? 245 : 200], i * 4);
    }
  });
}

/** Water cells of one map inside a drawn area, as hectares. */
export async function waterInRing(url: string, ring: Ring, cellHa: number): Promise<number> {
  const B = bounds();
  const px = await pixels(url);
  const cell = (B.e - B.w) / px.w;
  const lons = ring.map((p) => p[0]), lats = ring.map((p) => p[1]);
  const c0 = Math.max(0, Math.floor((Math.min(...lons) - B.w) / cell));
  const c1 = Math.min(px.w - 1, Math.ceil((Math.max(...lons) - B.w) / cell));
  const r0 = Math.max(0, Math.floor((B.n - Math.max(...lats)) / cell));
  const r1 = Math.min(px.h - 1, Math.ceil((B.n - Math.min(...lats)) / cell));
  let n = 0;
  for (let r = r0; r <= r1; r++)
    for (let c = c0; c <= c1; c++) {
      if (!wet(px, r * px.w + c)) continue;
      if (inside(ring, B.w + (c + 0.5) * cell, B.n - (r + 0.5) * cell)) n++;
    }
  return Math.round(n * cellHa);
}

// ---------------------------------------------------------------- outlook

export type OutlookMonth = { month: string; label: number; expectedHa: number; lowHa: number; highHa: number; normalHa: number };
export type Outlook = {
  basis: { month: string; openWaterHa: number; normalHa: number; anomaly: number };
  months: OutlookMonth[];
  /** the usual change from the basis month to the last outlook month, from the normal alone */
  seasonalChange: number;
};

/** How much of today's difference from normal is carried into each of the next three months. */
export const CARRY = [0.7, 0.45, 0.25];

/**
 * Outlook, not a weather forecast: the usual open water for each of the next three months (OPERA normal),
 * shifted by today's difference from normal with a weight that fades month by month.
 */
export function outlook(h: History): Outlook | null {
  const last = h.frames[h.frames.length - 1];
  if (!last) return null;
  const m0 = Number(last.month.slice(5, 7));
  const n0 = h.normal[String(m0)];
  if (!n0 || !n0.medianHa) return null;
  const anomaly = last.openWaterHa / n0.medianHa - 1;
  const months: OutlookMonth[] = [];
  let y = Number(last.month.slice(0, 4));
  let m = m0;
  for (let k = 0; k < 3; k++) {
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
    const n = h.normal[String(m)];
    if (!n) continue;
    const f = 1 + CARRY[k] * anomaly;
    months.push({
      month: `${y}-${String(m).padStart(2, "0")}`,
      label: m,
      expectedHa: Math.max(0, Math.round(n.medianHa * f)),
      lowHa: Math.max(0, Math.round(n.lowHa * f)),
      highHa: Math.max(0, Math.round(n.highHa * f)),
      normalHa: n.medianHa,
    });
  }
  const end = months[months.length - 1];
  return {
    basis: { month: last.month, openWaterHa: last.openWaterHa, normalHa: n0.medianHa, anomaly },
    months,
    seasonalChange: end ? end.normalHa / n0.medianHa - 1 : 0,
  };
}
