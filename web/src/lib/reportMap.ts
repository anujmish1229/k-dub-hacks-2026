// Static maps for the printed report: the satellite photo of the site's box, darkened, with water layers (images
// on the site grid), the site outline, and plan lines, points and numbered labels drawn on top. A canvas, so the
// maps print and travel with the PDF (the live maps can't be captured: WebGL without a preserved buffer).
import { bounds, dataUrl, site } from "./site";

type Box = { w: number; s: number; e: number; n: number };

const lon2x = (lon: number, z: number) => ((lon + 180) / 360) * 2 ** z;
const lat2y = (lat: number, z: number) => {
  const r = (lat * Math.PI) / 180;
  return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z;
};
const loadImg = (src: string) =>
  new Promise<HTMLImageElement | null>((res) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => res(img);
    img.onerror = () => res(null);
    img.src = src;
  });

/** Esri World Imagery for the box, stitched at about `px` pixels across. */
async function photo(b: Box, px: number): Promise<HTMLCanvasElement> {
  let z = 17;
  while (z > 8 && (lon2x(b.e, z) - lon2x(b.w, z)) * 256 > px * 1.4) z--;
  const x0 = Math.floor(lon2x(b.w, z)), x1 = Math.floor(lon2x(b.e, z));
  const y0 = Math.floor(lat2y(b.n, z)), y1 = Math.floor(lat2y(b.s, z));
  const mosaic = document.createElement("canvas");
  mosaic.width = (x1 - x0 + 1) * 256;
  mosaic.height = (y1 - y0 + 1) * 256;
  const g = mosaic.getContext("2d")!;
  const jobs: Promise<void>[] = [];
  for (let x = x0; x <= x1; x++)
    for (let y = y0; y <= y1; y++)
      jobs.push(
        loadImg(`https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`).then((img) => {
          if (img) g.drawImage(img, (x - x0) * 256, (y - y0) * 256);
        }),
      );
  await Promise.all(jobs);
  const sx = (lon2x(b.w, z) - x0) * 256, ex = (lon2x(b.e, z) - x0) * 256;
  const sy = (lat2y(b.n, z) - y0) * 256, ey = (lat2y(b.s, z) - y0) * 256;
  const out = document.createElement("canvas");
  out.width = Math.round(ex - sx);
  out.height = Math.round(ey - sy);
  out.getContext("2d")!.drawImage(mosaic, sx, sy, ex - sx, ey - sy, 0, 0, out.width, out.height);
  return out;
}

let photoP: { key: string; p: Promise<HTMLCanvasElement> } | null = null;
const sitePhoto = () => {
  const key = site.slug;
  if (!photoP || photoP.key !== key) photoP = { key, p: photo(bounds(), 1400) };
  return photoP.p;
};

let outlineP: { key: string; p: Promise<number[][][]> } | null = null;
const siteOutline = () => {
  const key = site.slug;
  if (!outlineP || outlineP.key !== key)
    outlineP = {
      key,
      p: fetch(dataUrl("osm-refuge.geojson"))
        .then((r) => (r.ok ? r.json() : { features: [] }))
        .then((fc: { features: { geometry: GeoJSON.Geometry }[] }) =>
          fc.features.flatMap((f) => (f.geometry.type === "Polygon" ? [f.geometry.coordinates[0]] : f.geometry.type === "MultiPolygon" ? f.geometry.coordinates.map((p) => p[0]) : [])),
        )
        .catch(() => []),
    };
  return outlineP.p;
};

const TONE: Record<string, string> = { blue: "#1F5A99", ochre: "#B4532A", green: "#4E8A3A", red: "#C0392B", amber: "#B7791F", bone: "#f2f0ea" };

export type MapLayer = {
  /** a transparent image covering the site's box (a pass overlay, a change map, the hotspot zones…) */
  image?: string | null;
  /** lines, points and labelled points, styled like the live map */
  features?: GeoJSON.FeatureCollection | null;
  /** polygons to outline and tint (drawn areas, example drainage areas) */
  polygons?: { ring: number[][]; tone: string; label?: string }[];
};

/** One report map, as a JPEG data URL about 1,200 pixels wide. `focus` ([w, s, e, n]) crops it to that box plus a
 *  margin (the residents' cards zoom to the places they name); without it, the whole site. */
export async function reportMap(layers: MapLayer[], focus?: [number, number, number, number], opts: { light?: boolean; width?: number; labelScale?: number } = {}): Promise<string> {
  const b = bounds();
  const W = opts.width ?? 1200;
  const H = Math.round((W * (b.n - b.s)) / ((b.e - b.w) * Math.cos((((b.n + b.s) / 2) * Math.PI) / 180)));
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;
  const X = (lon: number) => ((lon - b.w) / (b.e - b.w)) * W;
  const Y = (lat: number) => ((b.n - lat) / (b.n - b.s)) * H;

  // the crop (for a focus box): the box plus a third on each side, at least a fifth of the site across, kept to the
  // site's own shape. Worked out first, so labels can be kept inside it.
  const crop: [number, number, number, number] | null = (() => {
    if (!focus) return null;
    const [fw, fs, fe, fn] = focus;
    const mx = Math.max((fe - fw) / 3, (b.e - b.w) * 0.1), my = Math.max((fn - fs) / 3, (b.n - b.s) * 0.1);
    let x0 = X(fw - mx), x1 = X(fe + mx), y0 = Y(fn + my), y1 = Y(fs - my);
    // match the site's aspect so the crop isn't stretched
    const want = W / H;
    if ((x1 - x0) / (y1 - y0) > want) {
      const h = (x1 - x0) / want, cy = (y0 + y1) / 2;
      [y0, y1] = [cy - h / 2, cy + h / 2];
    } else {
      const w = (y1 - y0) * want, cx = (x0 + x1) / 2;
      [x0, x1] = [cx - w / 2, cx + w / 2];
    }
    return [Math.max(0, x0), Math.max(0, y0), Math.min(W, x1), Math.min(H, y1)];
  })();
  const [cx0, cy0, cx1, cy1] = crop ?? [0, 0, W, H];

  g.fillStyle = "#111";
  g.fillRect(0, 0, W, H);
  const ph = await sitePhoto();
  // the residents' maps use a lighter photo, easier to read outdoors on a phone
  g.filter = opts.light ? "grayscale(0.55) brightness(0.86) contrast(0.92)" : "grayscale(0.85) brightness(0.62)";
  g.drawImage(ph, 0, 0, W, H);
  g.filter = "none";

  for (const l of layers) {
    if (!l.image) continue;
    const img = await loadImg(l.image);
    if (!img) continue;
    g.imageSmoothingEnabled = false;
    g.drawImage(img, 0, 0, W, H);
    g.imageSmoothingEnabled = true;
  }

  // the site outline
  g.setLineDash([7, 6]);
  g.strokeStyle = "rgba(242,240,234,0.75)";
  g.lineWidth = 1.5;
  for (const ring of await siteOutline()) {
    g.beginPath();
    ring.forEach(([lon, lat], i) => (i ? g.lineTo(X(lon), Y(lat)) : g.moveTo(X(lon), Y(lat))));
    g.stroke();
  }
  g.setLineDash([]);

  const labels: { x: number; y: number; text: string; step: number | null; tone: string }[] = [];
  for (const l of layers) {
    for (const p of l.polygons ?? []) {
      const col = TONE[p.tone] ?? p.tone;
      g.beginPath();
      p.ring.forEach(([lon, lat], i) => (i ? g.lineTo(X(lon), Y(lat)) : g.moveTo(X(lon), Y(lat))));
      g.closePath();
      g.globalAlpha = 0.25;
      g.fillStyle = col;
      g.fill();
      g.globalAlpha = 1;
      g.strokeStyle = col;
      g.lineWidth = 2.5;
      g.stroke();
      if (p.label) {
        const cx = p.ring.reduce((a, q) => a + q[0], 0) / p.ring.length, cy = p.ring.reduce((a, q) => a + q[1], 0) / p.ring.length;
        labels.push({ x: X(cx), y: Y(cy), text: p.label, step: null, tone: p.tone });
      }
    }
    for (const f of l.features?.features ?? []) {
      const k = f.properties?.kind as string;
      if (f.geometry.type === "LineString") {
        const pts = f.geometry.coordinates as number[][];
        const style: Record<string, [string, number, number[]]> = {
          fix: ["#1F5A99", 4, [10, 6]],
          outlet: ["#B4532A", 3, [4, 5]],
          well: ["#f2f0ea", 2.5, [3, 4]],
          path: ["#1F5A99", 3, []],
          canal: ["#B4532A", 4, []],
        };
        const [col, wdt, dash] = style[k] ?? ["#f2f0ea", 2, []];
        g.lineJoin = g.lineCap = "round";
        g.setLineDash([]);
        g.strokeStyle = "rgba(0,0,0,0.75)";
        g.lineWidth = wdt + 3;
        g.beginPath();
        pts.forEach(([lon, lat], i) => (i ? g.lineTo(X(lon), Y(lat)) : g.moveTo(X(lon), Y(lat))));
        g.stroke();
        g.setLineDash(dash);
        g.strokeStyle = col;
        g.lineWidth = wdt;
        g.stroke();
        g.setLineDash([]);
        // which way the water goes: a chevron at the middle and near the end
        if (k === "fix" || k === "outlet" || k === "path") {
          for (const t of [0.5, 0.85]) {
            const i = Math.min(pts.length - 2, Math.max(0, Math.floor(t * (pts.length - 1))));
            const [ax, ay] = [X(pts[i][0]), Y(pts[i][1])], [bx, by] = [X(pts[i + 1][0]), Y(pts[i + 1][1])];
            const ang = Math.atan2(by - ay, bx - ax);
            g.save();
            g.translate(bx, by);
            g.rotate(ang);
            g.strokeStyle = col;
            g.lineWidth = 3;
            g.beginPath();
            g.moveTo(-7, -6);
            g.lineTo(2, 0);
            g.lineTo(-7, 6);
            g.stroke();
            g.restore();
          }
        }
      } else if (f.geometry.type === "Point" && k !== "focus") {
        const [lon, lat] = f.geometry.coordinates as number[];
        if (k !== "label") {
          const col = ({ source: "#2B6CB0", pond: "#2B6CB0", end: "#2B6CB0", block: "#B4532A", well: "#f2f0ea", "home-high": "#C0392B", "home-medium": "#B7791F" } as Record<string, string>)[k] ?? "#f2f0ea";
          const r = k === "block" || k === "pond" ? 8 : k.startsWith("home") ? 5 : 6.5;
          g.beginPath();
          g.arc(X(lon), Y(lat), r, 0, Math.PI * 2);
          g.fillStyle = col;
          g.fill();
          g.strokeStyle = "#000";
          g.lineWidth = 1.5;
          g.stroke();
        }
        if (f.properties?.label) labels.push({ x: X(lon), y: Y(lat), text: f.properties.label, step: f.properties.step ?? null, tone: f.properties.tone ?? "bone" });
      }
    }
  }

  // labels last, so lines never cover them: steps to the right of their point, names to the left
  g.font = "15px Georgia, 'Times New Roman', serif";
  g.textBaseline = "middle";
  for (const l of labels) {
    const col = TONE[l.tone] ?? (l.tone.startsWith("#") ? l.tone : "#f2f0ea");
    const pad = 6, stepW = 22;
    const tw = g.measureText(l.text).width + pad * 2 + stepW;
    // the residents' phone maps draw labels larger (labelScale): the box is laid out at 1x, then scaled about its corner
    const S = opts.labelScale ?? 1;
    let x0 = l.step !== null ? l.x + 12 * S : l.x - (12 + tw) * S;
    x0 = Math.max(cx0 + 4, Math.min(cx1 - tw * S - 4, x0));
    const y0 = Math.max(cy0 + 14 * S, Math.min(cy1 - 14 * S, l.y));
    g.save();
    g.translate(x0, y0);
    g.scale(S, S);
    const x = 0, y = 0;
    g.fillStyle = "rgba(0,0,0,0.85)";
    g.fillRect(x, y - 12, tw, 24);
    g.strokeStyle = col;
    g.lineWidth = 1.2;
    g.strokeRect(x, y - 12, tw, 24);
    if (l.step !== null) {
      g.beginPath();
      g.arc(x + pad + 8, y, 8.5, 0, Math.PI * 2);
      g.fillStyle = col;
      g.fill();
      g.fillStyle = "#000";
      g.font = "bold 12px ui-monospace, Menlo, monospace";
      g.textAlign = "center";
      g.fillText(String(l.step), x + pad + 8, y + 0.5);
      g.textAlign = "left";
      g.font = "15px Georgia, 'Times New Roman', serif";
    }
    if (l.step === null) {
      // a name carries its colour as a hatched swatch, like the live map
      g.save();
      g.beginPath();
      g.rect(x + pad + 2, y - 6, 12, 12);
      g.clip();
      g.strokeStyle = col;
      g.lineWidth = 2;
      for (let d = -12; d < 24; d += 4) {
        g.beginPath();
        g.moveTo(x + pad + 2 + d, y + 6);
        g.lineTo(x + pad + 2 + d + 12, y - 6);
        g.stroke();
      }
      g.restore();
    }
    g.fillStyle = "#f2f0ea";
    g.fillText(l.text, x + pad + stepW, y + 0.5);
    g.restore();
  }
  if (crop) {
    const [x0, y0, x1, y1] = crop;
    const out = document.createElement("canvas");
    out.width = Math.round(x1 - x0);
    out.height = Math.round(y1 - y0);
    out.getContext("2d")!.drawImage(c, x0, y0, x1 - x0, y1 - y0, 0, 0, out.width, out.height);
    return out.toDataURL("image/jpeg", 0.88);
  }
  return c.toDataURL("image/jpeg", 0.86);
}

/** "How often it has been wet": the grid's 1984-2021 occurrence (or OPERA months) as a blue image. */
export function occurrenceImage(w: number, h: number, occ: Uint8Array): string {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d")!;
  const img = g.createImageData(w, h);
  for (let i = 0; i < w * h; i++) {
    const o = occ[i];
    if (!o) continue;
    img.data.set([47, 138, 214, Math.round(60 + (o / 100) * 195)], i * 4);
  }
  g.putImageData(img, 0, 0);
  return c.toDataURL();
}
