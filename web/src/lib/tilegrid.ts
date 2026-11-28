// A grid for anywhere in the Americas, built in the browser from two public tile sets, so the lasso, "water here?"
// and the water simulation work outside the watched wetlands too:
//   JRC Global Surface Water occurrence 1984-2021 (water in what share of the record), red to blue colour ramp
//   AWS Terrain Tiles (terrarium encoding: metres = R*256 + G + B/256 - 32768)
import type { Grids } from "./area";

export const JRC_TILES = "https://storage.googleapis.com/global-surface-water/tiles2021/occurrence/{z}/{x}/{y}.png";
const DEM_TILES = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png";
export type Box = { w: number; s: number; e: number; n: number };

const tileXY = (lon: number, lat: number, z: number) => {
  const n = 2 ** z;
  return [((lon + 180) / 360) * n, ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * n] as const;
};

const cache = new Map<string, Promise<ImageData | null>>();
function tile(tpl: string, z: number, x: number, y: number): Promise<ImageData | null> {
  const url = tpl.replace("{z}", String(z)).replace("{x}", String(x)).replace("{y}", String(y));
  let p = cache.get(url);
  if (!p) {
    p = new Promise((res) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        const c = document.createElement("canvas");
        c.width = c.height = 256;
        const g = c.getContext("2d", { willReadFrequently: true })!;
        g.drawImage(img, 0, 0, 256, 256);
        res(g.getImageData(0, 0, 256, 256));
      };
      img.onerror = () => res(null); // no water history here (JRC has no tile), or the network dropped
      img.src = url;
    });
    cache.set(url, p);
  }
  return p;
}

/** JRC occurrence from its colour ramp: transparent = never water; red to blue = rarely to always. */
const occOf = (d: Uint8ClampedArray, o: number) => (d[o + 3] === 0 ? 0 : Math.round((d[o + 2] / Math.max(1, d[o] + d[o + 2])) * 100));
const elevOf = (d: Uint8ClampedArray, o: number) => d[o] * 256 + d[o + 1] + d[o + 2] / 256 - 32768;

/** One point: share of years with water (1984-2021) and ground height. */
export async function pointInfo(lon: number, lat: number): Promise<{ occ: number | null; elevM: number | null }> {
  const sample = async (tpl: string, z: number) => {
    const [fx, fy] = tileXY(lon, lat, z);
    const t = await tile(tpl, z, Math.floor(fx), Math.floor(fy));
    if (!t) return null;
    const px = Math.min(255, Math.floor((fx % 1) * 256));
    const py = Math.min(255, Math.floor((fy % 1) * 256));
    return { d: t.data, o: (py * 256 + px) * 4 };
  };
  const [j, d] = await Promise.all([sample(JRC_TILES, 13), sample(DEM_TILES, 12)]);
  return { occ: j ? occOf(j.d, j.o) : 0, elevM: d ? Math.round(elevOf(d.d, d.o) * 10) / 10 : null };
}

/** A lon/lat grid over the box, at most `maxCells` across, sampled from both tile sets. */
export async function gridFromTiles(b: Box, maxCells = 480): Promise<Grids> {
  const span = Math.max(b.e - b.w, b.n - b.s);
  const cellDeg = Math.max(0.0003, span / maxCells);
  const w = Math.max(2, Math.ceil((b.e - b.w) / cellDeg));
  const h = Math.max(2, Math.ceil((b.n - b.s) / cellDeg));
  // zoom 12 is ~30 to 38 m per pixel; step down when the box would need too many tiles
  let z = 12;
  for (; z > 7; z--) {
    const [x0, y0] = tileXY(b.w, b.n, z);
    const [x1, y1] = tileXY(b.e, b.s, z);
    if ((Math.floor(x1) - Math.floor(x0) + 1) * (Math.floor(y1) - Math.floor(y0) + 1) <= 36) break;
  }
  const [x0, y0] = tileXY(b.w, b.n, z);
  const [x1, y1] = tileXY(b.e, b.s, z);
  const jobs: Promise<void>[] = [];
  const jrc = new Map<string, ImageData | null>();
  const dem = new Map<string, ImageData | null>();
  for (let tx = Math.floor(x0); tx <= Math.floor(x1); tx++)
    for (let ty = Math.floor(y0); ty <= Math.floor(y1); ty++) {
      const k = `${tx}/${ty}`;
      jobs.push(tile(JRC_TILES, Math.min(z, 13), tx, ty).then((t) => void jrc.set(k, t)));
      jobs.push(tile(DEM_TILES, z, tx, ty).then((t) => void dem.set(k, t)));
    }
  await Promise.all(jobs);

  const elev = new Float32Array(w * h);
  const occ = new Uint8Array(w * h);
  let fill = 0, nFill = 0;
  for (let r = 0; r < h; r++) {
    const lat = b.n - (r + 0.5) * cellDeg;
    for (let c = 0; c < w; c++) {
      const lon = b.w + (c + 0.5) * cellDeg;
      const [fx, fy] = tileXY(lon, lat, z);
      const k = `${Math.floor(fx)}/${Math.floor(fy)}`;
      const o = (Math.min(255, Math.floor((fy % 1) * 256)) * 256 + Math.min(255, Math.floor((fx % 1) * 256))) * 4;
      const i = r * w + c;
      const dt = dem.get(k);
      elev[i] = dt ? elevOf(dt.data, o) : NaN;
      if (dt) {
        fill += elev[i];
        nFill++;
      }
      const jt = jrc.get(k);
      occ[i] = jt ? occOf(jt.data, o) : 0;
    }
  }
  const mean = nFill ? fill / nFill : 0;
  for (let i = 0; i < elev.length; i++) if (!Number.isFinite(elev[i])) elev[i] = mean;
  return {
    w,
    h,
    cellDeg,
    west: b.w,
    north: b.n,
    elev,
    occ,
    coverW: 1,
    coverH: 1,
    coverPx: new Uint8ClampedArray(4),
    coverWest: b.w,
    coverNorth: b.n,
    coverCellDeg: b.e - b.w,
    risk: [],
    refuge: [
      [b.w, b.n],
      [b.e, b.n],
      [b.e, b.s],
      [b.w, b.s],
      [b.w, b.n],
    ],
  };
}
