// What the entry screen, the residents' page and the technical page share: which side the visitor picked (remembered),
// the switch between the two pages, a gentle reveal as sections scroll in, the live numbers for the newest pass,
// and the lagoon picture drawn from the real water maps.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { figures, passes, totalHa, type Pass } from "../data";
import { loadHistory, outlook, pixels, type History, type Outlook } from "../lib/frames";
import { indicator661, monthWord, plain, type Indicator661, type Plain } from "../lib/plain";
import type { Lang } from "../i18n";

export type Side = "residents" | "technical";
export const SIDE_PATH: Record<Side, string> = { residents: "/hoy", technical: "/tech" };
const KEY = "townlens-side";

export function savedSide(): Side | null {
  try {
    const v = localStorage.getItem(KEY);
    return v === "residents" || v === "technical" ? v : null;
  } catch {
    return null;
  }
}
export function saveSide(s: Side) {
  try {
    localStorage.setItem(KEY, s);
  } catch {
    /* private mode: the entry screen shows again next time */
  }
}

/** The Town Lens mark: a lens over a wave. */
export function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden className="shrink-0">
      <circle cx="16" cy="16" r="12.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <circle cx="16" cy="16" r="6" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d="M5 19.5c3.6-2.2 7.4-2.2 11 0s7.4 2.2 11 0" fill="none" stroke="#2B6CB0" strokeWidth="2" />
    </svg>
  );
}

/** The switch in the top bar: residents | technical. Flipping it remembers the new side. */
export function SideSwitch({ lang, value }: { lang: Lang; value: Side }) {
  const es = lang === "es";
  const items: { id: Side; label: string }[] = [
    { id: "residents", label: es ? "Residentes" : "Residents" },
    { id: "technical", label: es ? "Técnico" : "Technical" },
  ];
  return (
    <div role="radiogroup" aria-label={es ? "Versión de la página" : "Page version"} className="flex rounded-full border border-border bg-panel p-0.5">
      {items.map((it) => {
        const on = it.id === value;
        return (
          <a
            key={it.id}
            role="radio"
            aria-checked={on}
            href={SIDE_PATH[it.id]}
            onClick={() => saveSide(it.id)}
            className={`rounded-full px-3.5 py-1.5 text-[15px] font-bold transition-colors duration-200 ${on ? "bg-action text-white" : "text-muted-foreground hover:text-foreground"}`}
          >
            {it.label}
          </a>
        );
      })}
    </div>
  );
}

/** Fades and lifts a block into place the first time it scrolls into view. Visible by default without JS or with reduced motion. */
export function Reveal({ children, delay = 0, className = "" }: { children: ReactNode; delay?: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) {
      setShown(true);
      return;
    }
    const r = el.getBoundingClientRect();
    if (r.top < window.innerHeight * 0.9) {
      setShown(true);
      return;
    }
    const io = new IntersectionObserver(
      (es) => {
        if (es.some((e) => e.isIntersecting)) {
          setShown(true);
          io.disconnect();
        }
      },
      { rootMargin: "0px 0px -10% 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div
      ref={ref}
      className={`transition-[opacity,transform] duration-[900ms] ease-[cubic-bezier(0.16,1,0.3,1)] ${shown ? "translate-y-0 opacity-100" : "translate-y-5 opacity-0"} ${className}`}
      style={{ transitionDelay: `${delay}ms` }}
    >
      {children}
    </div>
  );
}

export type Live = {
  pass: Pass;
  plain: Plain;
  pct: number;
  openHa: number;
  vegHa: number;
  totalHa: number;
  f1: number | null;
  history: History | null;
  indicator: Indicator661 | null;
  outlook: Outlook | null;
  passCount: number;
  firstDate: string;
};

/** The newest pass and what is said about it, in the visitor's language. */
export function useLive(lang: Lang): Live | null {
  const [history, setHistory] = useState<History | null | undefined>(undefined);
  useEffect(() => {
    loadHistory().then(setHistory);
  }, []);
  const pass = passes[passes.length - 1];
  if (!pass || history === undefined) return null;
  const f = figures(pass);
  const checked = passes.map((p) => figures(p).f1).filter((x): x is number => x !== null);
  return {
    pass,
    plain: plain(lang, pass),
    pct: Math.round((f.compareHa / f.normalHa - 1) * 100),
    openHa: f.openWaterHa,
    vegHa: f.vegWaterHa,
    totalHa: totalHa(pass),
    f1: checked.length ? Math.max(...checked) : null,
    history,
    indicator: indicator661(pass, history),
    outlook: history ? outlook(history) : null,
    passCount: passes.length,
    firstDate: passes[0].date,
  };
}

export const f1Range = () => {
  const v = passes.map((p) => figures(p).f1).filter((x): x is number => x !== null);
  return v.length ? [Math.min(...v), Math.max(...v)] : null;
};

export { monthWord };

// ---------------------------------------------------------------- the lagoon picture

// the window on the 800 × 900 pipeline grid around the lagoon and the village (as in the iPhone app)
const C0 = 175, C1 = 545, R0 = 255, R1 = 625, STEP = 2;
const GRID = { w: -84.85, n: 10.97, cell: 0.0002 };

type Cell = [number, number, number]; // col, row (window cells), distance from the lagoon

async function wetCells(url: string): Promise<Cell[]> {
  const px = await pixels(url);
  const out: Cell[] = [];
  const cc = (333 - C0) / STEP, cr = (425 - R0) / STEP; // the lagoon centre
  for (let r = R0; r < R1; r += STEP)
    for (let c = C0; c < C1; c += STEP) {
      let n = 0;
      for (let dy = 0; dy < STEP; dy++) for (let dx = 0; dx < STEP; dx++) if (px.data[((r + dy) * px.w + c + dx) * 4 + 3] > 0) n++;
      if (n * 2 >= STEP * STEP) {
        const x = (c - C0) / STEP, y = (r - R0) / STEP;
        out.push([x, y, Math.hypot(x - cc, y - cr)]);
      }
    }
  // a single cell on its own is noise at this scale
  const set = new Set(out.map(([x, y]) => `${x},${y}`));
  return out.filter(([x, y]) => {
    let k = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && set.has(`${x + dx},${y + dy}`)) k++;
    return k >= 2;
  });
}

/** Cells wet in at least half of this calendar month's monthly maps: "a normal November". */
async function normalCells(h: History, month: string): Promise<Cell[]> {
  const frames = h.frames.filter((f) => f.month.slice(5, 7) === month);
  if (!frames.length) return [];
  const all = await Promise.all(frames.map((f) => wetCells(f.png)));
  const count = new Map<string, Cell & { n?: number }>();
  const n = new Map<string, number>();
  for (const cells of all)
    for (const c of cells) {
      const k = `${c[0]},${c[1]}`;
      count.set(k, c);
      n.set(k, (n.get(k) ?? 0) + 1);
    }
  return [...count.entries()].filter(([k]) => (n.get(k) ?? 0) * 2 >= frames.length).map(([, c]) => c);
}

type Line = [number, number][];
let linesP: Promise<{ rivers: Line[]; refuge: Line }> | null = null;
function loadLines() {
  linesP ??= Promise.all([
    fetch("/data/osm-rivers.geojson").then((r) => r.json()),
    fetch("/data/osm-refuge.geojson").then((r) => r.json()),
  ]).then(([rv, rf]) => ({
    rivers: rv.features.flatMap((f: GeoJSON.Feature) =>
      f.geometry.type === "LineString" ? [f.geometry.coordinates as Line] : f.geometry.type === "MultiLineString" ? (f.geometry.coordinates as Line[]) : [],
    ),
    refuge: (rf.features[0].geometry.coordinates[0] ?? []) as Line,
  }));
  return linesP;
}

/** which water to draw: today's (the radar pass), a month's normal, both, or the month's NASA OPERA map */
export type PictureShow = "both" | "today" | "normal" | "opera";
const P = { land: "#E9ECDF", normal: "#A9C6E6", today: "#2B6CB0", opera: "#1E5B45", river: "#C5D7EA", refuge: "rgba(21,32,27,0.45)", village: "#15201B" };

/**
 * Today's water (solid cells) over the water of a normal month (pale cells), always in whole cells, the satellite's
 * own grain. Today's water fills in from the lagoon outward when it first appears.
 */
export function LagoonPicture({ live, show = "both", label = true, className = "" }: { live: Live; show?: PictureShow; label?: boolean; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [data, setData] = useState<{ today: Cell[]; normal: Cell[]; lines: Awaited<ReturnType<typeof loadLines>> } | null>(null);
  useEffect(() => {
    const overlay = figures(live.pass).overlay;
    if (!overlay) return;
    let alive = true;
    const opera = live.history?.frames.filter((f) => f.month === live.pass.date.slice(0, 7)).at(-1) ?? live.history?.frames.at(-1);
    Promise.all([
      show === "opera" && opera ? wetCells(opera.png) : show === "normal" ? Promise.resolve([] as Cell[]) : wetCells(overlay),
      show === "today" || show === "opera" || !live.history ? Promise.resolve([] as Cell[]) : normalCells(live.history, live.pass.date.slice(5, 7)),
      loadLines(),
    ]).then(([today, normal, lines]) => {
      if (alive) setData({ today, normal, lines });
    });
    return () => {
      alive = false;
    };
  }, [live.pass, live.history, show]);

  useEffect(() => {
    const cv = ref.current;
    if (!cv || !data) return;
    const p = { ...P, today: show === "opera" ? P.opera : P.today };
    const W = (C1 - C0) / STEP, H = (R1 - R0) / STEP;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const maxD = Math.max(1, ...data.today.map((c) => c[2]));
    let raf = 0;
    const t0 = performance.now();
    const draw = (now: number) => {
      const rect = cv.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = Math.round(rect.width * dpr);
      cv.height = Math.round(rect.height * dpr);
      const g = cv.getContext("2d")!;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      const kx = rect.width / W, ky = rect.height / H;
      const gap = kx > 3 ? 0.6 : 0;
      g.fillStyle = p.land;
      g.fillRect(0, 0, rect.width, rect.height);
      const toXY = ([lon, lat]: [number, number]) => [((lon - GRID.w) / GRID.cell - C0) / STEP * kx, ((GRID.n - lat) / GRID.cell - R0) / STEP * ky];
      g.lineWidth = 1.6;
      g.strokeStyle = p.river;
      for (const l of data.lines.rivers) {
        g.beginPath();
        l.forEach((pt, i) => {
          const [x, y] = toXY(pt);
          if (i) g.lineTo(x, y);
          else g.moveTo(x, y);
        });
        g.stroke();
      }
      g.setLineDash([4, 3]);
      g.lineWidth = 1.2;
      g.strokeStyle = p.refuge;
      g.beginPath();
      data.lines.refuge.forEach((pt, i) => {
        const [x, y] = toXY(pt);
        if (i) g.lineTo(x, y);
        else g.moveTo(x, y);
      });
      g.stroke();
      g.setLineDash([]);
      g.fillStyle = p.normal;
      for (const [x, y] of data.normal) g.fillRect(x * kx, y * ky, kx - gap, ky - gap);
      const t = reduce ? 1 : Math.min(1, (now - t0) / 1100);
      const reach = (1 - Math.pow(1 - t, 3)) * maxD;
      g.fillStyle = p.today;
      for (const [x, y, d] of data.today) if (d <= reach) g.fillRect(x * kx, y * ky, kx - gap, ky - gap);
      if (label) {
        const [vx, vy] = toXY([-84.78652, 10.89231]);
        g.fillStyle = p.village;
        g.fillRect(vx - 4, vy - 4, 8, 8);
        g.font = "600 12px system-ui, sans-serif";
        g.textAlign = "right";
        g.fillText("Caño Negro", vx - 9, vy - 8);
      }
      if (t < 1) raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    const ro = new ResizeObserver(() => requestAnimationFrame(draw));
    ro.observe(cv);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [data, show, label]);

  return <canvas ref={ref} className={`block aspect-square w-full max-w-full ${className}`} role="img" aria-label={live.plain.sentence} />;
}

/** Plays the pre-recorded narration of the newest pass, or the browser's voice when there is none. */
export function useListen(live: Live | null, lang: Lang) {
  const [playing, setPlaying] = useState(false);
  const audio = useRef<HTMLAudioElement | null>(null);
  useEffect(() => () => {
    audio.current?.pause();
    window.speechSynthesis?.cancel();
  }, []);
  const toggle = () => {
    if (!live) return;
    if (playing) {
      audio.current?.pause();
      window.speechSynthesis?.cancel();
      setPlaying(false);
      return;
    }
    const text = [live.plain.sentence, live.plain.trend].filter(Boolean).join(" ");
    const a = new Audio(`/audio/${live.pass.id}-${lang}.m4a`);
    audio.current = a;
    a.onended = () => setPlaying(false);
    a.play()
      .then(() => setPlaying(true))
      .catch(() => {
        // no recording for this pass: the browser's own voice
        const u = new SpeechSynthesisUtterance(text);
        u.lang = lang === "es" ? "es-MX" : "en-US";
        u.rate = 0.95;
        u.onend = () => setPlaying(false);
        window.speechSynthesis?.speak(u);
        setPlaying(true);
      });
  };
  return { playing, toggle };
}

export const fmtDate = (lang: Lang, iso: string) => {
  const d = Number(iso.slice(8, 10));
  return lang === "es" ? `${d} de ${monthWord(lang, iso)}` : `${monthWord(lang, iso)} ${d}`;
};

// ---------------------------------------------------------------- the circle wipe between the door and a side

const WIPE_KEY = "townlens-wipe";
const WIPE_COLOR: Record<Side, string> = { residents: "#1E5B45", technical: "#15201B" };
const reduced = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/** grow a circle of the side's colour from (x, y) to cover the screen, then open the side */
export function startWipe(side: Side, x: number, y: number, href: string) {
  if (reduced()) {
    window.location.href = href;
    return;
  }
  const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) + 8;
  const el = document.createElement("div");
  el.setAttribute("aria-hidden", "true");
  Object.assign(el.style, { position: "fixed", inset: "0", zIndex: "100", background: WIPE_COLOR[side], clipPath: `circle(0px at ${x}px ${y}px)`, pointerEvents: "none" });
  document.body.appendChild(el);
  const a = el.animate([{ clipPath: `circle(0px at ${x}px ${y}px)` }, { clipPath: `circle(${r}px at ${x}px ${y}px)` }], { duration: 620, easing: "cubic-bezier(0.65, 0, 0.35, 1)", fill: "forwards" });
  try {
    sessionStorage.setItem(WIPE_KEY, JSON.stringify({ side, x: x / innerWidth, y: y / innerHeight }));
  } catch {
    /* the second half of the wipe is a nicety */
  }
  a.onfinish = () => (window.location.href = href);
}

/** on the page that was opened: the colour shrinks back into the point it came from, uncovering the page */
export function finishWipe() {
  let w: { side: Side; x: number; y: number } | null = null;
  try {
    w = JSON.parse(sessionStorage.getItem(WIPE_KEY) || "null");
    sessionStorage.removeItem(WIPE_KEY);
  } catch {
    return;
  }
  if (!w || !WIPE_COLOR[w.side] || reduced()) return;
  const x = w.x * innerWidth;
  const y = w.y * innerHeight;
  const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) + 8;
  const el = document.createElement("div");
  el.setAttribute("aria-hidden", "true");
  Object.assign(el.style, { position: "fixed", inset: "0", zIndex: "100", background: WIPE_COLOR[w.side], pointerEvents: "none" });
  document.body.appendChild(el);
  // a hole opens where the click was and grows until the page is uncovered
  const hole = (k: number) => `path(evenodd, "M0 0H${innerWidth}V${innerHeight}H0Z M${x - k} ${y}a${k} ${k} 0 1 0 ${2 * k} 0a${k} ${k} 0 1 0 ${-2 * k} 0Z")`;
  const a = el.animate([{ clipPath: hole(0.01) }, { clipPath: hole(r) }], { duration: 620, delay: 380, easing: "cubic-bezier(0.33, 1, 0.68, 1)", fill: "forwards" });
  a.onfinish = () => el.remove();
}
