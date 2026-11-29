// The residents' small parts: the status word with its icon (never colour alone), the activity icons, the static maps
// (drawn with the same canvas as the printed report, so they work on slow phones without WebGL), the tap-to-place
// map for saved places, and the "Why are we saying this?" box.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { reportMap, type MapLayer } from "../lib/reportMap";
import { bounds } from "../lib/site";
import type { Lang } from "../i18n";
import type { Evidence, MapSpec, RStatus, Sdg, T } from "./guidance";
import { dayMonth, localMap, SDG_NAME } from "./guidance";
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
    if (!mapCache.has(key)) mapCache.set(key, reportMap(spec.layers, spec.focus, { light: true, width, labelScale: 1.45 }).catch(() => ""));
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

// ---------------------------------------------------------------- pan and zoom

/** What part of a map is in view: `s` the zoom (1 = all of it), `cx`/`cy` the centre as fractions of the map. */
type View = { s: number; cx: number; cy: number };
const MAX_ZOOM = 8;
const fit = (s: number, cx: number, cy: number): View => {
  const z = Math.min(MAX_ZOOM, Math.max(1, s));
  const h = 0.5 / z; // never past the edge, so the photo always fills the frame
  return { s: z, cx: Math.min(1 - h, Math.max(h, cx)), cy: Math.min(1 - h, Math.max(h, cy)) };
};

/**
 * Zooming and panning one map, Google-Maps style, while the pointer is on it: the wheel or a trackpad pinch zooms
 * around the cursor (and no longer scrolls or zooms the page), dragging pans, two fingers pinch on a phone (one finger
 * still scrolls the page), and `zoomBy` serves the +/- buttons. `target` ({x, y, s} as fractions) moves the view from
 * outside, gliding (Places' "See on map"); null goes back to the whole map. A drag never counts as a tap.
 */
function usePanZoom(target: { x: number; y: number; s: number; n?: number } | null | undefined) {
  const ref = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<View>({ s: 1, cx: 0.5, cy: 0.5 });
  const [glide, setGlide] = useState(false);
  const v = useRef(view);
  v.current = view;
  const tx = target?.x, ty = target?.y, ts = target?.s, tn = target?.n;
  useEffect(() => {
    setGlide(true);
    setView(tx === undefined || ty === undefined || ts === undefined ? { s: 1, cx: 0.5, cy: 0.5 } : fit(ts, tx, ty));
  }, [tx, ty, ts, tn]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // the latest view, updated at once: a trackpad sends several events per frame, each building on the last
    const apply = (next: View) => {
      v.current = next;
      setView(next);
    };
    const frac = (x: number, y: number) => {
      const r = el.getBoundingClientRect();
      return { fx: (x - r.left) / r.width, fy: (y - r.top) / r.height, w: r.width, h: r.height };
    };
    /** zoom by `k` keeping the point under (fx, fy) still */
    const zoomAt = (fx: number, fy: number, k: number) => {
      const o = v.current;
      const px = (fx - 0.5) / o.s + o.cx, py = (fy - 0.5) / o.s + o.cy;
      const s = Math.min(MAX_ZOOM, Math.max(1, o.s * k));
      setGlide(false);
      apply(fit(s, px - (fx - 0.5) / s, py - (fy - 0.5) / s));
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault(); // the page neither scrolls nor zooms while the pointer is on the map
      const d = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1);
      const { fx, fy } = frac(e.clientX, e.clientY);
      zoomAt(fx, fy, Math.exp(-d * (e.ctrlKey ? 0.01 : 0.002))); // ctrlKey: a trackpad pinch
    };
    // Safari's trackpad pinch
    let gScale = 1;
    const onGestureStart = (e: Event) => {
      e.preventDefault();
      gScale = 1;
    };
    const onGestureChange = (e: Event) => {
      e.preventDefault();
      const g = e as Event & { scale: number; clientX: number; clientY: number };
      const { fx, fy } = frac(g.clientX, g.clientY);
      zoomAt(fx, fy, g.scale / gScale);
      gScale = g.scale;
    };
    // drag to pan (mouse or one finger), pinch with two fingers
    const pts = new Map<number, { x: number; y: number }>();
    let moved = 0;
    let pinch: { d: number; mx: number; my: number } | null = null;
    const onDown = (e: PointerEvent) => {
      if ((e.target as HTMLElement).closest("[data-map-control]")) return;
      if (e.pointerType === "mouse" && e.button !== 0) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 1) moved = 0;
      if (e.pointerType === "mouse") el.setPointerCapture(e.pointerId);
      if (pts.size === 2) {
        const [a, b] = [...pts.values()];
        pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
      }
    };
    const onMove = (e: PointerEvent) => {
      const last = pts.get(e.pointerId);
      if (!last) return;
      const now = { x: e.clientX, y: e.clientY };
      pts.set(e.pointerId, now);
      if (pts.size === 2 && pinch) {
        const [a, b] = [...pts.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
        const { fx, fy, w, h } = frac(mx, my);
        zoomAt(fx, fy, d / Math.max(1, pinch.d));
        const o = v.current;
        apply(fit(o.s, o.cx - (mx - pinch.mx) / (w * o.s), o.cy - (my - pinch.my) / (h * o.s)));
        pinch = { d, mx, my };
        moved += 10;
        return;
      }
      const dx = now.x - last.x, dy = now.y - last.y;
      moved += Math.abs(dx) + Math.abs(dy);
      const o = v.current;
      if (o.s <= 1) return;
      const { w, h } = frac(now.x, now.y);
      setGlide(false);
      apply(fit(o.s, o.cx - dx / (w * o.s), o.cy - dy / (h * o.s)));
    };
    const onUp = (e: PointerEvent) => {
      pts.delete(e.pointerId);
      if (pts.size < 2) pinch = null;
    };
    // a drag or a pinch is not a tap: don't drop a pin or open a marker at the end of it
    const onClick = (e: MouseEvent) => {
      if (moved > 6 && !(e.target as HTMLElement).closest("[data-map-control]")) {
        e.stopPropagation();
        e.preventDefault();
      }
      moved = 0;
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    el.addEventListener("gesturestart", onGestureStart);
    el.addEventListener("gesturechange", onGestureChange);
    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointercancel", onUp);
    el.addEventListener("click", onClick, true);
    return () => {
      el.removeEventListener("wheel", onWheel);
      el.removeEventListener("gesturestart", onGestureStart);
      el.removeEventListener("gesturechange", onGestureChange);
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("pointercancel", onUp);
      el.removeEventListener("click", onClick, true);
    };
  }, []);

  const zoomBy = (k: number) => {
    setGlide(true);
    setView((o) => fit(o.s * k, o.cx, o.cy));
  };
  const reset = () => {
    setGlide(true);
    setView({ s: 1, cx: 0.5, cy: 0.5 });
  };
  return { ref, view, glide, zoomBy, reset };
}

/** the image's transform for a view (origin top-left) */
const viewTransform = (o: View) => `translate(${(0.5 - o.cx * o.s) * 100}%, ${(0.5 - o.cy * o.s) * 100}%) scale(${o.s})`;

/** +, - and "whole map", bottom right of a map */
function ZoomControls({ lang, view, zoomBy, reset, noReset }: { lang: Lang; view: View; zoomBy: (k: number) => void; reset: () => void; noReset?: boolean }) {
  const es = lang === "es";
  const btn = "grid h-10 w-10 place-items-center bg-white text-foreground hover:bg-secondary disabled:text-faint";
  const stop = (e: React.MouseEvent) => e.stopPropagation();
  return (
    <div data-map-control className="absolute bottom-3 right-3 z-20 flex flex-col items-end gap-2" onClick={stop}>
      {view.s > 1.01 && !noReset && (
        <button type="button" onClick={reset} className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-white px-3 text-[14px] font-bold text-foreground shadow hover:bg-secondary">
          <Icon name="map" size={16} />
          {es ? "Todo el mapa" : "Whole map"}
        </button>
      )}
      <div className="flex flex-col overflow-hidden rounded-xl shadow">
        <button type="button" className={`${btn} border-b border-border`} onClick={() => zoomBy(1.6)} disabled={view.s >= MAX_ZOOM - 0.01} aria-label={es ? "Acercar" : "Zoom in"}>
          <Icon name="plus" size={20} stroke={2.4} />
        </button>
        <button type="button" className={btn} onClick={() => zoomBy(1 / 1.6)} disabled={view.s <= 1.01} aria-label={es ? "Alejar" : "Zoom out"}>
          <svg viewBox="0 0 32 32" width={20} height={20} fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" aria-hidden>
            <path d="M7 16h18" />
          </svg>
        </button>
      </div>
    </div>
  );
}

export type Marker = { id: string; at: [number, number]; label: string; icon?: string; tone?: "village" | "place" | "draft" | "focus" | "spot"; /** a "spot" marker's colour (an activity place) */ color?: string };
/** zoom the site map in on a point (scale 1 = the whole site) */
export type Zoom = { at: [number, number]; scale: number; /** bump to glide back even to the same place */ n?: number };

const MARK: Record<NonNullable<Marker["tone"]>, string> = { village: "bg-white text-foreground", place: "bg-action text-white", draft: "bg-[#B7791F] text-white", focus: "bg-[#B7791F] text-white ring-4 ring-white/70", spot: "text-white ring-2 ring-white/80" };
const STEM: Record<NonNullable<Marker["tone"]>, string> = { village: "bg-white", place: "bg-action", draft: "bg-[#B7791F]", focus: "bg-[#B7791F]", spot: "bg-white" };

/** The whole site with today's water, saved places and the village as markers on top. Tap to pick a point (optional);
 *  `zoom` glides in on one point (the photo scales, the markers keep their size); `onMarker` makes markers tappable. */
export function SiteMap({
  base,
  markers,
  onPick,
  onMarker,
  zoom,
  overlay,
  alt,
  lang = "en",
  className = "",
  photo = false,
  layers = [],
}: {
  /** draw the photo alone (no water baked in), for maps that stack their own `layers` */
  photo?: boolean;
  /** images on the site grid (water now, usual, changes), stacked on the photo and zoomed with it */
  layers?: { key: string; src: string; opacity?: number }[];
  base: MapLayer[];
  markers: Marker[];
  onPick?: (at: [number, number]) => void;
  onMarker?: (id: string) => void;
  zoom?: Zoom | null;
  overlay?: ReactNode;
  alt: string;
  lang?: Lang;
  className?: string;
}) {
  // drawn wide enough to stay sharp when zoomed in
  const src = useMapImage({ layers: photo ? [] : base }, photo ? "site-photo-1400" : "site-base-1400", 1400);
  const z = zoom ? sitePos(zoom.at) : null;
  const { ref, view, glide, zoomBy, reset } = usePanZoom(z && zoom ? { x: z.x, y: z.y, s: zoom.scale, n: zoom.n } : null);
  const toView = (p: { x: number; y: number }) => ({ x: (p.x - view.cx) * view.s + 0.5, y: (p.y - view.cy) * view.s + 0.5 });
  const pick = (e: React.MouseEvent) => {
    if (!onPick || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    const fx = (e.clientX - r.left) / r.width, fy = (e.clientY - r.top) / r.height;
    onPick(siteAt((fx - 0.5) / view.s + view.cx, (fy - 0.5) / view.s + view.cy));
  };
  const motion = glide ? "transition-all duration-500 ease-out motion-reduce:transition-none" : "";
  return (
    <div
      ref={ref}
      onClick={pick}
      className={`relative select-none overflow-hidden overscroll-contain rounded-2xl bg-[#2a2f2b] ${onPick ? "cursor-crosshair" : view.s > 1 ? "cursor-grab active:cursor-grabbing" : ""} ${className}`}
      style={{ aspectRatio: String(siteAspect()), touchAction: "pan-y" }}
    >
      {src ? (
        <div className={`absolute inset-0 origin-top-left ${motion}`} style={{ transform: viewTransform(view) }}>
          <img src={src} alt={alt} className="absolute inset-0 h-full w-full object-cover" draggable={false} />
          {layers.map((l) => (
            <img key={l.key} src={l.src} alt="" aria-hidden className="absolute inset-0 h-full w-full [image-rendering:pixelated]" style={{ opacity: l.opacity ?? 1 }} draggable={false} />
          ))}
        </div>
      ) : (
        <div className="absolute inset-0 animate-pulse bg-[#3a403b]" />
      )}
      {markers.map((m) => {
        const p = toView(sitePos(m.at));
        if (p.x < -0.05 || p.x > 1.05 || p.y < -0.05 || p.y > 1.1) return null;
        const tone = m.tone ?? "place";
        const Tag = onMarker && tone !== "village" ? "button" : "span";
        return (
          <Tag
            key={m.id}
            {...(Tag === "button" ? { type: "button" as const, onClick: (e: React.MouseEvent) => (e.stopPropagation(), onMarker!(m.id)), "aria-label": m.label } : {})}
            className={`absolute -translate-x-1/2 -translate-y-full ${tone === "draft" ? "" : motion} ${Tag === "button" ? "cursor-pointer" : "pointer-events-none"} ${tone === "focus" ? "z-10" : ""}`}
            style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%` }}
          >
            <span className={`flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 font-bold shadow ${tone === "focus" ? "text-[15px]" : "text-[13px]"} ${MARK[tone]}`} style={tone === "spot" ? { background: m.color ?? "#1F5A99" } : undefined}>
              {m.icon && <Icon name={m.icon} size={tone === "focus" ? 16 : 14} stroke={2.4} />}
              {m.label}
            </span>
            <span className={`mx-auto block h-2 w-0.5 ${STEM[tone]}`} />
            {tone === "focus" && (
              <span className="absolute left-1/2 top-full block h-3 w-3 -translate-x-1/2 -translate-y-1/2" aria-hidden>
                <span className="absolute inset-0 animate-ping rounded-full bg-[#F2B544] motion-reduce:animate-none" />
                <span className="absolute inset-0.5 rounded-full border-2 border-white bg-[#B7791F]" />
              </span>
            )}
          </Tag>
        );
      })}
      {overlay}
      <ZoomControls lang={lang} view={view} zoomBy={zoomBy} reset={reset} noReset={Boolean(zoom)} />
    </div>
  );
}

/** an activity's own map (cropped to its places), with a legend under it */
export function GuideMap({ lang, spec, id, alt, legend, width = 760 }: { lang: Lang; spec: MapSpec; id: string; alt: string; legend?: { color: string; dashed?: boolean; text: T }[]; /** draw wider for tight crops, so labels stay their size */ width?: number }) {
  const src = useMapImage(localMap(spec, lang), `guide-${id}-${lang}-${width}`, width);
  const { ref, view, glide, zoomBy, reset } = usePanZoom(null);
  return (
    <figure>
      <div
        ref={ref}
        className={`relative select-none overflow-hidden overscroll-contain rounded-2xl bg-[#2a2f2b] ${view.s > 1 ? "cursor-grab active:cursor-grabbing" : ""}`}
        style={{ touchAction: "pan-y" }}
      >
        {src ? (
          <img
            src={src}
            alt={alt}
            className={`block w-full origin-top-left ${glide ? "transition-transform duration-500 ease-out motion-reduce:transition-none" : ""}`}
            style={{ transform: viewTransform(view) }}
            draggable={false}
          />
        ) : (
          <div className="aspect-[4/3] w-full animate-pulse bg-[#3a403b]" />
        )}
        {src && <ZoomControls lang={lang} view={view} zoomBy={zoomBy} reset={reset} />}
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

/** "UN SDG 6.4 · Using water wisely": the targets a page serves, in plain words */
export function SdgChips({ lang, sdg, className = "" }: { lang: Lang; sdg: Sdg[]; className?: string }) {
  return (
    <ul className={`flex flex-wrap gap-2 ${className}`} aria-label={lang === "es" ? "Metas del ODS 6 de la ONU" : "UN SDG 6 targets"}>
      {sdg.map((k) => (
        <li key={k} className="inline-flex items-center gap-1.5 rounded-full border border-[#26BDE2]/50 bg-[#26BDE2]/10 px-2.5 py-1 text-[13px] font-bold text-[#0B6E8A]">
          <span className="rounded bg-[#26BDE2] px-1 text-[11px] text-white">{lang === "es" ? "ODS" : "SDG"} {k}</span>
          {SDG_NAME[k][lang]}
        </li>
      ))}
    </ul>
  );
}

export function Why({ lang, lines, children, sdg }: { lang: Lang; lines: T[]; children?: ReactNode; sdg?: Sdg[] }) {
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
        {sdg && sdg.length > 0 && (
          <div className="pt-1">
            <p className="text-[14px] font-bold text-foreground">{lang === "es" ? "Esto aporta a las metas del agua de la ONU (ODS 6):" : "This serves the UN water goals (SDG 6):"}</p>
            <SdgChips lang={lang} sdg={sdg} className="mt-2" />
          </div>
        )}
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
