// A shareable link: the view someone is looking at, encoded in the URL hash so the static site needs no server.
// /map#p=<pass id>&v=result&t=area&a=lon,lat;lon,lat;...&b=...&f=lon,lat&c=lon,lat;...&s=months&m=2026-11&w=change
import type { LonLat } from "./sim";
import { sitePath } from "./site";

export type Shared = {
  pass?: string;
  view?: string;
  /** "sat": the colour satellite base */
  base?: string;
  tool?: string;
  A?: LonLat[];
  B?: LonLat[];
  flowFrom?: LonLat;
  canal?: LonLat[];
  simMode?: "flow" | "canal";
  source?: "months" | "passes";
  month?: string;
  show?: "water" | "change" | "often";
  /** a possible-drainage area, opened with how it could be fixed */
  drain?: string;
};

const pt = (p: LonLat) => `${p[0].toFixed(5)},${p[1].toFixed(5)}`;
const line = (l: LonLat[]) => l.map(pt).join(";");
const parsePt = (s: string): LonLat | undefined => {
  const [a, b] = s.split(",").map(Number);
  return Number.isFinite(a) && Number.isFinite(b) ? [a, b] : undefined;
};
const parseLine = (s: string | null) => (s ? s.split(";").map(parsePt).filter((p): p is LonLat => !!p) : undefined);

/** Keep shared rings short: every nth vertex, so a long lasso still fits comfortably in a link. */
function thin(l: LonLat[], max = 120) {
  if (l.length <= max) return l;
  const k = Math.ceil(l.length / max);
  const out = l.filter((_, i) => i % k === 0);
  if (out[out.length - 1] !== l[l.length - 1]) out.push(l[l.length - 1]);
  return out;
}

export function shareUrl(s: Shared): string {
  const q = new URLSearchParams();
  if (s.pass) q.set("p", s.pass);
  if (s.view) q.set("v", s.view);
  if (s.base) q.set("bm", s.base);
  if (s.tool) q.set("t", s.tool);
  if (s.A) q.set("a", line(thin(s.A)));
  if (s.B) q.set("b", line(thin(s.B)));
  if (s.simMode) q.set("sm", s.simMode);
  if (s.flowFrom) q.set("f", pt(s.flowFrom));
  if (s.canal) q.set("c", line(thin(s.canal)));
  if (s.source) q.set("s", s.source);
  if (s.month) q.set("m", s.month);
  if (s.show) q.set("w", s.show);
  if (s.drain) q.set("d", s.drain);
  return `${window.location.origin}${sitePath()}#${q.toString()}`;
}

export function readShared(): Shared {
  const h = window.location.hash.replace(/^#/, "");
  if (!h) return {};
  const q = new URLSearchParams(h);
  const one = <T extends string>(k: string, ok: readonly T[]) => {
    const v = q.get(k) as T | null;
    return v && ok.includes(v) ? v : undefined;
  };
  return {
    pass: q.get("p") ?? undefined,
    view: one("v", ["lens", "result", "history", "relief", "terrain", "drink"] as const), // old "radar" links open the lens view
    base: one("bm", ["sat"] as const),
    tool: one("t", ["drain", "how", "residents", "drink", "area", "sim", "time", "risk", "future", "trip"] as const),
    A: parseLine(q.get("a")),
    B: parseLine(q.get("b")),
    simMode: one("sm", ["flow", "canal"] as const),
    flowFrom: q.get("f") ? parsePt(q.get("f")!) : undefined,
    canal: parseLine(q.get("c")),
    source: one("s", ["months", "passes"] as const),
    month: q.get("m") ?? undefined,
    show: one("w", ["water", "change", "often"] as const),
    drain: q.get("d") ?? undefined,
  };
}
