// The residents' small parts: the status word with its icon (never colour alone), the activity icons, the static maps
// (drawn with the same canvas as the printed report, so they work on slow phones without WebGL), the tap-to-place
// map for saved places, and the "Why are we saying this?" box.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { reportMap, type MapLayer } from "../lib/reportMap";
import { bounds } from "../lib/site";
import type { Lang } from "../i18n";
import type { Evidence, MapSpec, RStatus, T } from "./guidance";
import { dayMonth, localMap } from "./guidance";
import type { ActivityKey, PlaceKind } from "./store";

export const tx = (lang: Lang, t: T) => t[lang];
/** "Saturday 28 November" / "Sábado, 28 de noviembre": today on this phone's clock, first letter capital only */
export function todayWord(lang: Lang) {
  const s = new Date().toLocaleDateString(lang === "es" ? "es-CR" : "en-GB", { weekday: "long", day: "numeric", month: "long" });
  return s[0].toUpperCase() + s.slice(1);
}

// ---------------------------------------------------------------- status

const STATUS: Record<RStatus, { en: string; es: string; ink: string; wash: string; icon: ReactNode }> = {
  looks_okay: { en: "Looks okay", es: "Se ve bien", ink: "#1E5B45", wash: "#E4EEE8", icon: <path d="M4.5 10.5l3.5 3.5 7.5-8" /> },
  check_first: { en: "Check first", es: "Revise primero", ink: "#8A5A12", wash: "#F6EBD6", icon: <><path d="M10 5.5v6" /><path d="M10 14.6v.1" /></> },
  avoid_for_now: { en: "Avoid for now", es: "Evite por ahora", ink: "#A8321F", wash: "#F6E1DC", icon: <><path d="M6 6l8 8" /><path d="M14 6l-8 8" /></> },
  good_to_know: { en: "Good to know", es: "Para saber", ink: "#1F5A99", wash: "#E3ECF6", icon: <><path d="M10 9v5.5" /><path d="M10 5.6v.1" /></> },
  no_recent_data: { en: "No recent update", es: "Sin datos recientes", ink: "#55605A", wash: "#ECE8DF", icon: <><path d="M10 5.5V10l3 2" /></> },
};
export const statusWord = (lang: Lang, s: RStatus) => STATUS[s][lang];
export const statusInk = (s: RStatus) => STATUS[s].ink;
export const statusWash = (s: RStatus) => STATUS[s].wash;

export function StatusPill({ lang, status, size = "md" }: { lang: Lang; status: RStatus; size?: "sm" | "md" }) {
  const s = STATUS[status];
  return (
    <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full font-bold ${size === "sm" ? "px-2.5 py-0.5 text-[14px]" : "px-3 py-1 text-[15px]"}`} style={{ color: s.ink, background: s.wash }}>
      <svg viewBox="0 0 20 20" width={size === "sm" ? 15 : 17} height={size === "sm" ? 15 : 17} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <circle cx="10" cy="10" r="8.2" strokeWidth="1.6" />
        {s.icon}
      </svg>
      {s[lang]}
    </span>
  );
}

const EVIDENCE: Record<Evidence, T> = {
  latest_satellite_observation: { en: "Latest satellite view", es: "Última vista del satélite" },
  historical_pattern: { en: "Based on past seasons", es: "Con base en temporadas pasadas" },
  outlook: { en: "Based on past seasons, not a forecast", es: "Con base en temporadas pasadas, no es un pronóstico" },
  community_report: { en: "Community report", es: "Reporte de la comunidad" },
  official_notice: { en: "Official notice", es: "Aviso oficial" },
};
/** "Latest satellite view: 24 November" */
export const evidenceLine = (lang: Lang, e: Evidence, date: string) =>
  e === "latest_satellite_observation" ? `${EVIDENCE[e][lang]}: ${dayMonth(lang, date)}` : EVIDENCE[e][lang];

// ---------------------------------------------------------------- icons

const ICON_PATHS: Record<string, ReactNode> = {
  farming: (
    <>
      <path d="M16 27V14" />
      <path d="M16 18c0-4.5-3.2-7.5-8-7.5 0 4.5 3.2 7.5 8 7.5z" />
      <path d="M16 15c0-4.5 3.2-7.5 8-7.5 0 4.5-3.2 7.5-8 7.5z" />
      <path d="M8 27h16" />
    </>
  ),
  boating: (
    <>
      <path d="M4 18h24l-3.5 6h-17z" />
      <path d="M16 18V6l7 9h-7" />
      <path d="M3 28c2.2 0 2.2-1.4 4.4-1.4s2.2 1.4 4.4 1.4 2.2-1.4 4.4-1.4 2.2 1.4 4.4 1.4 2.2-1.4 4.4-1.4 2.2 1.4 4 1.4" />
    </>
  ),
  fishing: (
    <>
      <path d="M5 16c3.5-5 10-6.5 15.5-3.5L26 9v14l-5.5-3.5C15 22.5 8.5 21 5 16z" />
      <circle cx="10.5" cy="15" r="1" fill="currentColor" />
    </>
  ),
  livestock: (
    <>
      <path d="M9 11c-2.5 0-4-1.5-4.5-4 2 .3 3.4.8 4.5 2" />
      <path d="M23 11c2.5 0 4-1.5 4.5-4-2 .3-3.4.8-4.5 2" />
      <path d="M9 10h14v8a7 7 0 0 1-14 0z" />
      <path d="M12.5 21.5h7" />
      <circle cx="13" cy="15" r="0.9" fill="currentColor" />
      <circle cx="19" cy="15" r="0.9" fill="currentColor" />
    </>
  ),
  home: (
    <>
      <path d="M5 15L16 6l11 9" />
      <path d="M8 13v13h16V13" />
      <path d="M16 17.5c-1.8 2.4-2.7 3.9-2.7 5a2.7 2.7 0 0 0 5.4 0c0-1.1-.9-2.6-2.7-5z" />
    </>
  ),
  tours: (
    <>
      <path d="M6 20c4 0 7-2.5 8.5-6.5C16 9.5 19 7.5 22 7.5c2 0 3.5 1 4.5 2.5L23 11.5c.5 6-4 10.5-11 10.5z" />
      <path d="M12 22l-1.5 5M16 21.5l1 5.5" />
      <circle cx="21.5" cy="10" r="0.9" fill="currentColor" />
    </>
  ),
  exploring: (
    <>
      <circle cx="16" cy="16" r="11" />
      <path d="M20.5 11.5l-2.8 6.2-6.2 2.8 2.8-6.2z" />
    </>
  ),
  road: (
    <>
      <path d="M12 4L7 28M20 4l5 24" />
      <path d="M16 7v3M16 14v4M16 22v4" />
    </>
  ),
  today: (
    <>
      <circle cx="16" cy="16" r="5.5" />
      <path d="M16 3.5v3M16 25.5v3M3.5 16h3M25.5 16h3M7.2 7.2l2.1 2.1M22.7 22.7l2.1 2.1M7.2 24.8l2.1-2.1M22.7 9.3l2.1-2.1" />
    </>
  ),
  places: (
    <>
      <path d="M16 28s-8.5-8.2-8.5-14.5a8.5 8.5 0 0 1 17 0C24.5 19.8 16 28 16 28z" />
      <circle cx="16" cy="13.5" r="3" />
    </>
  ),
  plan: (
    <>
      <rect x="6" y="5" width="20" height="23" rx="2.5" />
      <path d="M10.5 12l2 2 3.5-4M18.5 12.5H22M10.5 20l2 2 3.5-4M18.5 20.5H22" />
    </>
  ),
  community: (
    <>
      <path d="M5 8.5A2.5 2.5 0 0 1 7.5 6h17A2.5 2.5 0 0 1 27 8.5v11a2.5 2.5 0 0 1-2.5 2.5H14l-6 5v-5h-.5A2.5 2.5 0 0 1 5 19.5z" />
      <path d="M10.5 12.5h11M10.5 16.5h7" />
    </>
  ),
  menu: <path d="M6 10h20M6 16h20M6 22h20" />,
  back: <path d="M19 7l-9 9 9 9" />,
  close: <path d="M8 8l16 16M24 8L8 24" />,
  plus: <path d="M16 7v18M7 16h18" />,
  map: (
    <>
      <path d="M4 8l8-3 8 3 8-3v19l-8 3-8-3-8 3z" />
      <path d="M12 5v19M20 8v19" />
    </>
  ),
  listen: (
    <>
      <path d="M6 12.5h4.5L17 7v18l-6.5-5.5H6z" />
      <path d="M21 12c1.3 1.1 2 2.5 2 4s-.7 2.9-2 4M24.5 9c2.2 1.9 3.5 4.3 3.5 7s-1.3 5.1-3.5 7" />
    </>
  ),
  stop: <rect x="9" y="9" width="14" height="14" rx="2" />,
  camera: (
    <>
      <path d="M5 10.5A2.5 2.5 0 0 1 7.5 8h3l2-3h7l2 3h3a2.5 2.5 0 0 1 2.5 2.5v13a2.5 2.5 0 0 1-2.5 2.5h-17A2.5 2.5 0 0 1 5 23.5z" />
      <circle cx="16" cy="16.5" r="4.5" />
    </>
  ),
  trash: <path d="M7 9h18M13 9V6h6v3M9.5 9l1 17h11l1-17M14 13.5v8.5M18 13.5v8.5" />,
  chevron: <path d="M12 7l9 9-9 9" />,
};
export type IconName = keyof typeof ICON_PATHS | ActivityKey;
export function Icon({ name, size = 24, className = "", stroke = 1.9 }: { name: IconName | string; size?: number; className?: string; stroke?: number }) {
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden className={`shrink-0 ${className}`}>
      {ICON_PATHS[name] ?? ICON_PATHS.exploring}
    </svg>
  );
}
export const PLACE_ICON: Record<PlaceKind, string> = { field: "farming", pasture: "livestock", launch: "boating", fishing: "fishing", home: "home", road: "road", birding: "tours" };

// ---------------------------------------------------------------- maps

const mapCache = new Map<string, Promise<string>>();
/** a static map image, drawn once per spec */
export function useMapImage(spec: MapSpec | { layers: MapLayer[]; focus?: MapSpec["focus"] } | null, key: string, width = 760) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    if (!spec) return;
    let live = true;
    if (!mapCache.has(key)) mapCache.set(key, reportMap(spec.layers, spec.focus, { light: true, width, labelScale: (1.45 * width) / 760 }).catch(() => ""));
    mapCache.get(key)!.then((s) => live && setSrc(s || null));
    return () => {
      live = false;
    };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return src;
}

/** where a point sits on the whole-site map, as fractions of its width and height */
export function sitePos([lon, lat]: [number, number]) {
  const b = bounds();
  return { x: (lon - b.w) / (b.e - b.w), y: (b.n - lat) / (b.n - b.s) };
}
export function siteAt(x: number, y: number): [number, number] {
  const b = bounds();
  return [b.w + x * (b.e - b.w), b.n - y * (b.n - b.s)];
}

/** width over height of the whole-site map, as reportMap draws it */
export function siteAspect() {
  const b = bounds();
  return ((b.e - b.w) * Math.cos((((b.n + b.s) / 2) * Math.PI) / 180)) / (b.n - b.s);
}

export type Marker = { id: string; at: [number, number]; label: string; icon?: string; tone?: "village" | "place" | "draft" };

/** The whole site with today's water, saved places and the village as markers on top. Tap to pick a point (optional).
 *  With `zoom` (always on when picking), it zooms and pans: wheel or pinch, drag, and the + / − buttons. */
export function SiteMap({
  base,
  markers,
  onPick,
  alt,
  className = "",
  zoom = !!onPick,
  lang = "es",
}: {
  base: MapLayer[];
  markers: Marker[];
  onPick?: (at: [number, number]) => void;
  alt: string;
  className?: string;
  zoom?: boolean;
  lang?: Lang;
}) {
  // the zoomable map is drawn larger, so it stays sharp up close
  const src = useMapImage({ layers: base }, zoom ? "site-base-hi" : "site-base", zoom ? 1800 : 760);
  const frame = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [v, setV] = useState({ k: 1, x: 0, y: 0 }); // scale, and the inner map's offset in px
  const vr = useRef(v);
  vr.current = v;
  const MAX = 6;

  /** zoom by factor f around the point (cx, cy) in the frame's px, keeping the map covering the frame */
  const zoomAt = (f: number, cx: number, cy: number) => {
    const el = frame.current;
    if (!el) return;
    const { width: W, height: H } = el.getBoundingClientRect();
    const o = vr.current;
    const k = Math.min(MAX, Math.max(1, o.k * f));
    const r = k / o.k;
    setV(clamp({ k, x: cx - (cx - o.x) * r, y: cy - (cy - o.y) * r }, W, H));
  };
  const clamp = (n: { k: number; x: number; y: number }, W: number, H: number) => ({
    k: n.k,
    x: Math.min(0, Math.max(W - W * n.k, n.x)),
    y: Math.min(0, Math.max(H - H * n.k, n.y)),
  });

  // wheel zoom needs a non-passive listener, so the page doesn't scroll while zooming the map
  useEffect(() => {
    const el = frame.current;
    if (!zoom || !el) return;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const b = el.getBoundingClientRect();
      zoomAt(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0025)), e.clientX - b.left, e.clientY - b.top);
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [zoom]); // eslint-disable-line react-hooks/exhaustive-deps

  // drag to pan, two fingers to pinch, a still tap to pick
  const ptrs = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ moved: number; dist?: number }>({ moved: 0 });
  const down = (e: React.PointerEvent) => {
    if (!zoom) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptrs.current.size === 1) gesture.current = { moved: 0 };
    if (ptrs.current.size === 2) {
      const [a, b] = [...ptrs.current.values()];
      gesture.current.dist = Math.hypot(a.x - b.x, a.y - b.y);
      gesture.current.moved = 99; // a pinch is never a tap
    }
  };
  const move = (e: React.PointerEvent) => {
    const p = ptrs.current.get(e.pointerId);
    const el = frame.current;
    if (!zoom || !p || !el) return;
    const b = el.getBoundingClientRect();
    if (ptrs.current.size === 1) {
      const dx = e.clientX - p.x;
      const dy = e.clientY - p.y;
      gesture.current.moved += Math.abs(dx) + Math.abs(dy);
      const o = vr.current;
      setV(clamp({ k: o.k, x: o.x + dx, y: o.y + dy }, b.width, b.height));
    }
    ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptrs.current.size === 2 && gesture.current.dist) {
      const [a, c] = [...ptrs.current.values()];
      const d = Math.hypot(a.x - c.x, a.y - c.y);
      zoomAt(d / gesture.current.dist, (a.x + c.x) / 2 - b.left, (a.y + c.y) / 2 - b.top);
      gesture.current.dist = d;
    }
  };
  const up = (e: React.PointerEvent) => {
    const wasTap = ptrs.current.size === 1 && gesture.current.moved < 8;
    ptrs.current.delete(e.pointerId);
    if (zoom && wasTap) pickAt(e.clientX, e.clientY);
  };
  const pickAt = (x: number, y: number) => {
    if (!onPick || !inner.current) return;
    const r = inner.current.getBoundingClientRect();
    onPick(siteAt((x - r.left) / r.width, (y - r.top) / r.height));
  };
  const es = lang === "es";
  const btn = "grid h-11 w-11 place-items-center bg-panel text-[24px] font-bold leading-none text-foreground hover:bg-secondary disabled:text-faint";
  const center = (f: number) => {
    const b = frame.current?.getBoundingClientRect();
    if (b) zoomAt(f, b.width / 2, b.height / 2);
  };

  return (
    <div
      ref={frame}
      onClick={zoom ? undefined : (e) => pickAt(e.clientX, e.clientY)}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={(e) => ptrs.current.delete(e.pointerId)}
      className={`relative mx-auto overflow-hidden rounded-2xl bg-[#2a2f2b] ${onPick ? "cursor-crosshair" : zoom ? "cursor-grab" : ""} ${zoom ? "touch-none select-none" : ""} ${className}`}
      // never taller than most of the screen, so the whole map and its buttons are in view
      style={{ aspectRatio: String(siteAspect()), width: `min(100%, calc(70dvh * ${siteAspect()}))` }}
    >
      <div ref={inner} className="absolute inset-0 origin-top-left" style={{ transform: `translate(${v.x}px, ${v.y}px) scale(${v.k})` }}>
        {src ? <img src={src} alt={alt} className="absolute inset-0 h-full w-full select-none object-cover" draggable={false} /> : <div className="absolute inset-0 animate-pulse bg-[#3a403b]" />}
        {markers.map((m) => {
          const p = sitePos(m.at);
          if (p.x < 0 || p.x > 1 || p.y < 0 || p.y > 1) return null;
          return (
            <span
              key={m.id}
              className="pointer-events-none absolute"
              style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%`, transform: `translate(-50%, -100%) scale(${1 / v.k})`, transformOrigin: "50% 100%" }}
            >
              <span
                className={`flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[13px] font-bold shadow ${
                  m.tone === "village" ? "bg-white text-foreground" : m.tone === "draft" ? "bg-[#B7791F] text-white" : "bg-action text-white"
                }`}
              >
                {m.icon && <Icon name={m.icon} size={14} stroke={2.4} />}
                {m.label}
              </span>
              <span className={`mx-auto block h-2 w-0.5 ${m.tone === "village" ? "bg-white" : m.tone === "draft" ? "bg-[#B7791F]" : "bg-action"}`} />
            </span>
          );
        })}
      </div>
      {zoom && (
        <div className="absolute right-3 top-3 flex flex-col overflow-hidden rounded-xl border border-border shadow-md" onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()}>
          <button type="button" className={btn} onClick={() => center(1.6)} disabled={v.k >= MAX} aria-label={es ? "Acercar" : "Zoom in"}>
            +
          </button>
          <span className="h-px bg-border" />
          <button type="button" className={btn} onClick={() => center(1 / 1.6)} disabled={v.k <= 1} aria-label={es ? "Alejar" : "Zoom out"}>
            −
          </button>
        </div>
      )}
    </div>
  );
}

/** an activity's own map (cropped to its places), with a legend under it */
export function GuideMap({ lang, spec, id, alt, legend }: { lang: Lang; spec: MapSpec; id: string; alt: string; legend?: { color: string; dashed?: boolean; text: T }[] }) {
  const src = useMapImage(localMap(spec, lang), `guide-${id}-${lang}`);
  return (
    <figure>
      <div className="overflow-hidden rounded-2xl bg-[#2a2f2b]">
        {src ? <img src={src} alt={alt} className="block w-full" /> : <div className="aspect-[4/3] w-full animate-pulse bg-[#3a403b]" />}
      </div>
      {legend && (
        <figcaption className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-[15px] text-muted-foreground">
          {legend.map((l) => (
            <span key={l.text.en} className="inline-flex items-center gap-2">
              <svg width="26" height="8" aria-hidden>
                <line x1="1" y1="4" x2="25" y2="4" stroke={l.color} strokeWidth="3.2" strokeDasharray={l.dashed ? "5 4" : undefined} strokeLinecap="round" />
              </svg>
              {l.text[lang]}
            </span>
          ))}
        </figcaption>
      )}
    </figure>
  );
}

// ---------------------------------------------------------------- blocks

export function Why({ lang, lines, children }: { lang: Lang; lines: T[]; children?: ReactNode }) {
  const es = lang === "es";
  return (
    <details className="group rounded-2xl border border-border bg-panel">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 text-[17px] font-bold text-foreground [&::-webkit-details-marker]:hidden">
        {es ? "¿Por qué decimos esto?" : "Why are we saying this?"}
        <Icon name="chevron" size={18} className="rotate-90 transition-transform group-open:-rotate-90" />
      </summary>
      <div className="space-y-2.5 border-t border-border px-5 pb-5 pt-4 text-[16px] leading-relaxed text-muted-foreground">
        {lines.map((l, i) => (
          <p key={i}>{l[lang]}</p>
        ))}
        {children}
        <a href="/tech#proof" className="inline-block font-bold text-action underline underline-offset-4">
          {es ? "Cómo se mide y se comprueba" : "How it's measured and checked"}
        </a>
      </div>
    </details>
  );
}

export function SectionTitle({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <h2 className={`text-[22px] font-bold leading-tight tracking-[-0.01em] text-foreground md:text-[24px] ${className}`}>{children}</h2>;
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-2xl border border-border bg-panel p-5 ${className}`}>{children}</div>;
}

export function Button({ children, onClick, href, kind = "primary", className = "", type = "button", disabled }: { children: ReactNode; onClick?: () => void; href?: string; kind?: "primary" | "quiet" | "ghost"; className?: string; type?: "button" | "submit"; disabled?: boolean }) {
  const cls = `inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full px-5 text-[17px] font-bold transition-colors disabled:opacity-50 ${
    kind === "primary" ? "bg-action text-white hover:bg-action-deep" : kind === "quiet" ? "border border-border-strong bg-panel text-foreground hover:bg-secondary" : "text-action underline-offset-4 hover:underline"
  } ${className}`;
  if (href)
    return (
      <a href={href} onClick={(e) => (onClick ? (e.preventDefault(), onClick()) : undefined)} className={cls}>
        {children}
      </a>
    );
  return (
    <button type={type} onClick={onClick} disabled={disabled} className={cls}>
      {children}
    </button>
  );
}
