// Time machine frames: the pipeline's water maps (NISAR pass overlays and monthly OPERA maps) on one grid,
// plus the change and how-often maps computed from them in the browser.
import type { Ring } from "./area";
import { inside } from "./area";

export type HistoryFrame = { month: string; date: string; openWaterHa: number; coverage: number; png: string };
export type MonthNormal = { lowHa: number; medianHa: number; highHa: number; dates: number };
export type History = { source: string; frames: HistoryFrame[]; normal: Record<string, MonthNormal> };

let historyP: Promise<History | null> | null = null;
/** history.json is written by `run.py history`; null until it exists. */
export function loadHistory(): Promise<History | null> {
  if (!historyP)
    historyP = fetch("/data/history.json")
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);
  return historyP;
}

// the pipeline grid (pipeline/townlens/config.py BBOX at 0.0002°)
const B = { w: -84.85, s: 10.79, e: -84.69, n: 10.97 };
/** hectares in one 0.0002° cell at the refuge's latitude */
export const GRID_CELL_HA = 0.0002 * 111.32 * Math.cos((10.88 * Math.PI) / 180) * 0.0002 * 110.6 * 100;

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

/** Change between two maps: new water in solid blue, water lost in ochre 45° hatching, unchanged water faint. */
export async function changeUrl(beforeUrl: string, afterUrl: string): Promise<{ url: string; gainedPx: number; lostPx: number }> {
  const [a, b] = await Promise.all([pixels(beforeUrl), pixels(afterUrl)]);
  let gained = 0, lost = 0;
  const url = toUrl(b.w, b.h, (img) => {
    for (let i = 0; i < b.w * b.h; i++) {
      const wa = wet(a, i), wb = wet(b, i);
      if (!wa && !wb) continue;
      const o = i * 4;
      const x = i % b.w, y = (i - x) / b.w;
      if (wb && !wa) {
        gained++;
        img.data.set([47, 138, 214, 240], o);
      } else if (wa && !wb) {
        lost++;
        img.data.set([210, 154, 78, (x + y) % 4 < 2 ? 235 : 70], o);
      } else img.data.set([47, 138, 214, 55], o);
    }
  });
  return { url, gainedPx: gained, lostPx: lost };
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
