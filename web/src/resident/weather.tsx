// The weather-app layer of the residents' Today page: a current-conditions hero (the real lagoon, drawn from the radar
// cells, over its usual extent for the month), three quick-glance tiles, the Water Outlook timeline (now, then the next
// three months from past seasons) and the water trend graph. Everything is read from the briefing; nothing here is a
// live reading, a depth or a weather forecast, and each piece says which kind of evidence it is.
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { figures } from "../data";
import { loadHistory } from "../lib/frames";
import { LAGOON_WINDOW, loadLines, normalCells, wetCells, type Cell } from "../landing/shared";
import type { Lang } from "../i18n";
import { dayMonth, monthOf, type Briefing, type Condition, type GuideId, type OutlookPoint, type RStatus, type T } from "./guidance";
import { ACT_SLUG, Go } from "./ResidentApp";
import { Icon, statusWord, todayWord } from "./ui";
import { loadForecast, maxWind, rainSpell, sky, type Forecast, type Sky } from "./forecast";

// ---------------------------------------------------------------- the lagoon, drawn from the radar cells

const W = (LAGOON_WINDOW.C1 - LAGOON_WINDOW.C0) / LAGOON_WINDOW.STEP;
const H = (LAGOON_WINDOW.R1 - LAGOON_WINDOW.R0) / LAGOON_WINDOW.STEP;
let todayP: Promise<Cell[]> | null = null;
const usualP = new Map<string, Promise<Cell[]>>();
/** today's water cells (the newest pass) */
function todayCells(b: Briefing) {
  const url = figures(b.pass).overlay;
  todayP ??= url ? wetCells(url).catch(() => []) : Promise.resolve([]);
  return todayP;
}
/** the usual water for a calendar month ("12"): cells wet in half or more of that month's maps */
function usualCells(mm: string) {
  if (!usualP.has(mm)) usualP.set(mm, loadHistory().then((h) => (h ? normalCells(h, mm) : [])).catch(() => []));
  return usualP.get(mm)!;
}

/** Cells to a smooth shape: drawn one pixel per cell, scaled up with smoothing and a little blur, then cut at half
 *  opacity, so the outline follows the real cells without the pixel grain. */
function shape(cells: Cell[], w: number, h: number, rgb: [number, number, number], alpha: number) {
  const m = document.createElement("canvas");
  m.width = W;
  m.height = H;
  const mg = m.getContext("2d")!;
  mg.fillStyle = "#000";
  for (const [x, y] of cells) mg.fillRect(x, y, 1, 1);
  const o = document.createElement("canvas");
  o.width = w;
  o.height = h;
  const og = o.getContext("2d", { willReadFrequently: true })!;
  og.imageSmoothingEnabled = true;
  og.imageSmoothingQuality = "high";
  og.filter = `blur(${((w / W) * 0.55).toFixed(1)}px)`;
  og.drawImage(m, 0, 0, w, h);
  const d = og.getImageData(0, 0, w, h);
  for (let i = 0; i < d.data.length; i += 4) {
    const a = d.data[i + 3];
    const t = Math.min(1, Math.max(0, (a - 80) / 60));
    d.data[i] = rgb[0];
    d.data[i + 1] = rgb[1];
    d.data[i + 2] = rgb[2];
    d.data[i + 3] = Math.round(t * alpha * 255);
  }
  og.putImageData(d, 0, 0);
  return o;
}

/**
 * The lagoon: its usual extent for a month (pale) and, when given, the water seen on the newest pass (bright), with
 * the rivers, the refuge line and the village. On the hero's dark colours.
 */
export function LagoonArt({ now, usual, label, alt, className = "" }: { now: Cell[] | null; usual: Cell[] | null; label: boolean; alt: string; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [lines, setLines] = useState<Awaited<ReturnType<typeof loadLines>> | null>(null);
  useEffect(() => {
    loadLines().then(setLines).catch(() => undefined);
  }, []);
  useEffect(() => {
    const cv = ref.current;
    if (!cv || !lines) return;
    const draw = () => {
      const r = cv.getBoundingClientRect();
      if (!r.width) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = Math.round(r.width * dpr), h = Math.round(r.height * dpr);
      cv.width = w;
      cv.height = h;
      const g = cv.getContext("2d")!;
      g.clearRect(0, 0, w, h);
      const { C0, R0, STEP, GRID } = LAGOON_WINDOW;
      const kx = w / W, ky = h / H;
      const xy = ([lon, lat]: [number, number]) => [((lon - GRID.w) / GRID.cell - C0) / STEP * kx, ((GRID.n - lat) / GRID.cell - R0) / STEP * ky];
      g.lineCap = g.lineJoin = "round";
      g.strokeStyle = "rgba(255,255,255,0.2)";
      g.lineWidth = 1.4 * dpr;
      for (const l of lines.rivers) {
        g.beginPath();
        l.forEach((p, i) => {
          const [x, y] = xy(p);
          if (i) g.lineTo(x, y);
          else g.moveTo(x, y);
        });
        g.stroke();
      }
      g.setLineDash([4 * dpr, 4 * dpr]);
      g.strokeStyle = "rgba(255,255,255,0.32)";
      g.lineWidth = 1.1 * dpr;
      g.beginPath();
      lines.refuge.forEach((p, i) => {
        const [x, y] = xy(p);
        if (i) g.lineTo(x, y);
        else g.moveTo(x, y);
      });
      g.stroke();
      g.setLineDash([]);
      if (usual?.length) g.drawImage(shape(usual, w, h, [255, 255, 255], 0.22), 0, 0);
      if (now?.length) g.drawImage(shape(now, w, h, [143, 228, 246], 0.95), 0, 0);
      if (label) {
        const [vx, vy] = xy([-84.78652, 10.89231]);
        g.fillStyle = "#fff";
        g.beginPath();
        g.arc(vx, vy, 4 * dpr, 0, Math.PI * 2);
        g.fill();
        g.font = `700 ${12 * dpr}px "Atkinson Hyperlegible", system-ui, sans-serif`;
        g.textAlign = "right";
        g.fillText("Caño Negro", vx - 8 * dpr, vy - 6 * dpr);
      }
    };
    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(cv);
    return () => ro.disconnect();
  }, [lines, now, usual, label]);
  return <canvas ref={ref} role="img" aria-label={alt} className={`block aspect-square w-full ${className}`} />;
}

/** the hero's colours: fuller and deeper with more water, warmer (more exposed shore) with less, grey without data */
const SKY: Record<Condition, string> = {
  high: "linear-gradient(180deg,#0A3550 0%,#0F5577 55%,#1B7393 100%)",
  usual: "linear-gradient(180deg,#0B3A47 0%,#125A63 55%,#257571 100%)",
  low: "linear-gradient(180deg,#0E3A44 0%,#255A5B 58%,#5E7560 100%)",
  very_low: "linear-gradient(180deg,#123B42 0%,#355A55 55%,#79775A 100%)",
  stale: "linear-gradient(180deg,#2B363C 0%,#465258 60%,#626C71 100%)",
};

// ---------------------------------------------------------------- the hero

export function Hero({ b, lang, children, footer }: { b: Briefing; lang: Lang; children?: ReactNode; footer?: ReactNode }) {
  const es = lang === "es";
  const [now, setNow] = useState<Cell[] | null>(null);
  const [usual, setUsual] = useState<Cell[] | null>(null);
  useEffect(() => {
    todayCells(b).then(setNow);
    usualCells(b.date.slice(5, 7)).then(setUsual);
  }, [b]);
  const month = monthOf(lang, b.date);
  const arrow = b.trend?.dir === "falling" ? "↓" : b.trend?.dir === "rising" ? "↑" : "→";
  const trendLine: T | null = b.trend
    ? b.trend.dir === "falling"
      ? { en: `Less water than on ${dayMonth("en", b.trend.since)}, the previous view`, es: `Menos agua que el ${dayMonth("es", b.trend.since)}, la vista anterior` }
      : b.trend.dir === "rising"
        ? { en: `More water than on ${dayMonth("en", b.trend.since)}, the previous view`, es: `Más agua que el ${dayMonth("es", b.trend.since)}, la vista anterior` }
        : { en: `About the same as on ${dayMonth("en", b.trend.since)}, the previous view`, es: `Casi igual que el ${dayMonth("es", b.trend.since)}, la vista anterior` }
    : null;
  return (
    <section aria-labelledby="now-word" className="relative -mx-4 overflow-hidden text-white shadow-[0_18px_40px_-24px_rgba(10,40,50,0.7)] sm:mx-0 sm:rounded-[28px]" style={{ background: SKY[b.condition] }}>
      <div aria-hidden className="pointer-events-none absolute inset-0" style={{ background: "radial-gradient(110% 70% at 90% -10%, rgba(255,255,255,0.16), transparent 60%)" }} />
      <div className="relative grid gap-4 p-5 pb-4 sm:p-7 md:grid-cols-[1.1fr_1fr] md:items-center md:gap-8 md:p-9">
        <div>
          <p className="text-[16px] text-white/75">
            Caño Negro, <b className="font-bold text-white">{todayWord(lang)}</b>
          </p>
          <p className="mt-6 text-[15px] font-bold text-white/80">{es ? "El humedal ahora" : "The wetland right now"}</p>
          <h1 id="now-word" className="mt-1 text-[40px] font-bold leading-[1.02] tracking-[-0.02em] sm:text-[52px] md:text-[60px]">
            {b.conditionWord[lang]}
          </h1>
          <p className="mt-3 max-w-[38ch] text-[18px] leading-snug text-white/90 md:text-[19px]">{b.waterLine[lang]}</p>
          {trendLine && (
            <p className="mt-3 flex items-center gap-2 text-[16px] font-bold text-white">
              <span className="text-[22px] leading-none" aria-hidden>
                {arrow}
              </span>
              {trendLine[lang]}
            </p>
          )}
          <div className="mt-5 flex flex-wrap items-center gap-2.5">
            <span className="text-[15px] text-white/75">
              {es ? "Vista del satélite del " : "Satellite view from "}
              <b className="font-bold text-white">{dayMonth(lang, b.date)}</b>
            </span>
            {children}
          </div>
        </div>
        <figure className="mx-auto w-full max-w-[420px]">
          <LagoonArt
            now={now}
            usual={usual}
            label
            alt={es ? `La laguna: el agua de la última vista sobre su extensión usual en ${month}` : `The lagoon: water on the latest view over its usual extent in ${month}`}
          />
          <figcaption className="mt-1 flex flex-wrap justify-center gap-x-4 gap-y-1 text-[13px] font-bold text-white/85">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-sm bg-[#8FE4F6]" aria-hidden />
              {es ? "Agua en la última vista" : "Water on the latest view"}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-sm bg-white/30" aria-hidden />
              {es ? `Lo usual en ${month}` : `Usual in ${month}`}
            </span>
          </figcaption>
        </figure>
      </div>
      {footer}
    </section>
  );
}

// ---------------------------------------------------------------- three quick-glance tiles

const ACT_TILE: Record<GuideId, (b: Briefing) => { label: T; status: RStatus; sub: T }> = {
  boating: (b) => {
    const g = b.guides.boating;
    return {
      label: { en: "Boat access", es: "Acceso en bote" },
      status: g.status,
      sub: g.headline.en.startsWith("Possible dry")
        ? { en: "Possible dry section", es: "Posible tramo seco" }
        : g.status === "check_first"
          ? { en: "Some sections uncertain", es: "Algunos tramos inciertos" }
          : { en: "No notable issue detected", es: "Nada notable detectado" },
    };
  },
  farming: (b) => {
    const n = b.guides.farming.places.length;
    return { label: { en: "Field water", es: "Agua para campos" }, status: b.guides.farming.status, sub: n ? { en: `${n} fields to check`, es: `${n} campos para revisar` } : { en: "Water access looks usual", es: "Acceso al agua normal" } };
  },
  fishing: (b) => {
    const n = b.guides.fishing.places.length;
    return { label: { en: "Fishing", es: "Pesca" }, status: b.guides.fishing.status, sub: { en: `${n} areas worth checking`, es: `${n} lugares para revisar` } };
  },
  livestock: (b) => {
    const n = b.guides.livestock.places.length;
    return { label: { en: "Pastures", es: "Potreros" }, status: b.guides.livestock.status, sub: n ? { en: `${n} pastures to check`, es: `${n} potreros para revisar` } : { en: "Water within usual reach", es: "Agua a la distancia normal" } };
  },
  home: (b) => ({
    label: { en: "Home & roads", es: "Casa y caminos" },
    status: b.roads.status,
    sub: b.roads.status === "check_first" ? { en: "Water near some roads", es: "Agua cerca de algunos caminos" } : { en: "No road flooding detected", es: "Sin caminos inundados" },
  }),
  tours: (b) => {
    const n = b.guides.tours.places.length;
    return { label: { en: "Birds", es: "Aves" }, status: b.guides.tours.status, sub: { en: `${n} possible feeding areas`, es: `${n} posibles lugares de aves` } };
  },
};

/** the status colours, lifted for the hero's dark ground */
const ON_DARK: Record<RStatus, string> = { looks_okay: "#9FE0BC", check_first: "#F5C77E", avoid_for_now: "#F7A08E", good_to_know: "#A9D2F7", no_recent_data: "rgba(255,255,255,0.7)" };

export function QuickTiles({ b, lang, focus }: { b: Briefing; lang: Lang; focus: GuideId }) {
  const es = lang === "es";
  const act = ACT_TILE[focus](b);
  const months = b.outlookMonths?.months ?? [];
  const below = months.some((m) => m.below);
  const span = months.length ? `${monthOf(lang, months[0].month).slice(0, 3)}–${monthOf(lang, months[months.length - 1].month).slice(0, 3)}` : "";
  // read like the instruments under a weather app's big number: three readings across the bottom of the hero
  const tile = "flex min-h-[112px] flex-col justify-between gap-2 px-4 py-4 transition-colors hover:bg-white/[0.06] sm:px-6 sm:py-5 md:px-9";
  const head = "text-[13px] font-bold text-white/60 sm:text-[14px]";
  return (
    <div className="grid grid-cols-3 divide-x divide-white/15 border-t border-white/15 text-white">
      <a href="#trend" className={tile}>
        <span className={head}>{es ? "Tendencia" : "Water trend"}</span>
        <span>
          <span className="flex items-center gap-1.5 text-[19px] font-bold leading-tight sm:text-[22px]">
            <span className="text-[#8FE4F6]" aria-hidden>
              {b.trend?.dir === "falling" ? "↓" : b.trend?.dir === "rising" ? "↑" : "→"}
            </span>
            {b.trend ? (b.trend.dir === "falling" ? (es ? "Bajando" : "Falling") : b.trend.dir === "rising" ? (es ? "Subiendo" : "Rising") : es ? "Estable" : "Steady") : "—"}
          </span>
          {b.trend && <span className="mt-0.5 block text-[13px] text-white/65 sm:text-[14px]">{es ? `desde el ${dayMonth(lang, b.trend.since)}` : `since ${dayMonth(lang, b.trend.since)}`}</span>}
        </span>
      </a>
      <Go to={`/hoy/${ACT_SLUG[focus]}`} className={tile}>
        <span className={head}>{act.label[lang]}</span>
        <span>
          <span className="block text-[17px] font-bold leading-tight sm:text-[20px]" style={{ color: ON_DARK[act.status] }}>
            {statusWord(lang, act.status)}
          </span>
          <span className="mt-0.5 block text-[13px] leading-snug text-white/65 sm:text-[14px]">{act.sub[lang]}</span>
        </span>
      </Go>
      <a href="#outlook" className={tile}>
        <span className={head}>{es ? "Temporada" : "Season ahead"}</span>
        <span>
          <span className="block text-[17px] font-bold leading-tight sm:text-[20px]">{months.length ? (below ? (es ? "Bajo lo normal" : "Below usual") : es ? "Cerca de lo normal" : "Near usual") : "—"}</span>
          {span && <span className="mt-0.5 block text-[13px] text-white/65 sm:text-[14px]">{es ? `${span}, por temporadas pasadas` : `${span}, from past seasons`}</span>}
        </span>
      </a>
    </div>
  );
}

// ---------------------------------------------------------------- the Water Outlook timeline

/** "What changes next?": a conditional planning prompt for a month, for this person's activities */
function nextPrompt(lang: Lang, m: OutlookPoint, basisMonth: string, focus: GuideId[]): string[] {
  const es = lang === "es";
  const name = monthOf(lang, m.month);
  const cap = name[0].toUpperCase() + name.slice(1);
  const out: string[] = [];
  out.push(
    m.moreThanNow
      ? es
        ? `${cap} suele tener más agua que ${monthOf(lang, basisMonth)}.`
        : `${cap} usually has more water than ${monthOf(lang, basisMonth)}.`
      : es
        ? `${cap} suele tener menos agua que ${monthOf(lang, basisMonth)}.`
        : `${cap} usually has less water than ${monthOf(lang, basisMonth)}.`,
  );
  if (!m.below) {
    out.push(es ? "Esta perspectiva está cerca del patrón usual de la temporada: no indica un cambio raro." : "This outlook is close to the usual seasonal pattern: it doesn't point to an unusual change.");
    return out;
  }
  out.push(es ? "Este año el agua podría seguir por debajo de lo usual." : "This year water may stay below the usual amount.");
  const tips: Partial<Record<GuideId, T>> = {
    farming: { en: "If your farm depends on nearby surface water, check your backup supply early.", es: "Si su finca depende de agua superficial cercana, revise temprano su fuente de respaldo." },
    livestock: { en: "Line up another water source for pastures that are already far from water.", es: "Tenga lista otra fuente de agua para los potreros que ya están lejos del agua." },
    boating: { en: "More channels may be hard to judge from the satellite: plan to check them locally.", es: "Más canales podrían ser difíciles de juzgar desde el satélite: planee revisarlos en el lugar." },
    fishing: { en: "With less water, fish crowd together: keep to size limits and closed seasons.", es: "Con menos agua, los peces se juntan: respete las tallas y las vedas." },
    home: { en: "Keep stored water covered; flooding is less likely while water is low.", es: "Mantenga tapada el agua guardada; con agua baja, es menos probable que se inunde." },
    tours: { en: "Fresh mud along the shore may draw more wading birds.", es: "El barro fresco en la orilla puede atraer más aves zancudas." },
  };
  const t = focus.map((f) => tips[f]).find(Boolean);
  if (t) out.push(t[lang]);
  return out;
}

export function OutlookTimeline({ b, lang, focus }: { b: Briefing; lang: Lang; focus: GuideId[] }) {
  const es = lang === "es";
  const months = b.outlookMonths?.months ?? [];
  const [sel, setSel] = useState(0); // 0 = now, 1.. = the outlook months
  const [now, setNow] = useState<Cell[] | null>(null);
  const [usual, setUsual] = useState<Cell[] | null>(null);
  const track = useRef<HTMLDivElement>(null);
  const m = sel > 0 ? months[sel - 1] : null;
  const mm = m ? m.month.slice(5, 7) : b.date.slice(5, 7);
  useEffect(() => {
    todayCells(b).then(setNow);
  }, [b]);
  useEffect(() => {
    let live = true;
    usualCells(mm).then((c) => live && setUsual(c));
    return () => {
      live = false;
    };
  }, [mm]);
  if (!b.outlookMonths || !months.length) return null;
  const nodes = [{ key: "now", label: es ? "Ahora" : "Now", kind: es ? "Observado" : "Observed" }, ...months.map((x) => ({ key: x.month, label: monthOf(lang, x.month).slice(0, 3), kind: es ? "Perspectiva" : "Outlook" }))];
  // drag along the line to scrub between the dots
  const scrub = (e: React.PointerEvent) => {
    if (e.type === "pointermove" && !(e.buttons & 1)) return;
    const r = track.current!.getBoundingClientRect();
    const f = (e.clientX - r.left) / r.width;
    setSel(Math.max(0, Math.min(nodes.length - 1, Math.round(f * (nodes.length - 1)))));
  };
  const level: "below" | "near" | "above" = m ? (m.below ? "below" : m.expectedHa > m.normalHa * 1.15 ? "above" : "near") : b.ratio < 0.85 ? "below" : b.ratio > 1.15 ? "above" : "near";
  const lines = m ? nextPrompt(lang, m, b.outlookMonths.basis, focus) : [b.waterLine[lang], ...(b.trend ? [es ? `La vista anterior fue el ${dayMonth(lang, b.trend.since)}.` : `The previous view was on ${dayMonth(lang, b.trend.since)}.`] : [])];
  const title = m ? (es ? `${monthOf(lang, m.month)[0].toUpperCase()}${monthOf(lang, m.month).slice(1)}, según temporadas pasadas` : `${monthOf(lang, m.month)}, from past seasons`) : es ? "Ahora, visto por el satélite" : "Now, seen by the satellite";
  return (
    <section id="outlook" aria-labelledby="outlook-h" className="scroll-mt-24">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="outlook-h" className="text-[24px] font-bold md:text-[28px]">
          {es ? "Perspectiva del agua" : "Water outlook"}
        </h2>
        <p className="text-[14px] text-muted-foreground">{es ? "Perspectiva de temporada, no es un pronóstico del tiempo" : "Seasonal water outlook, not a weather forecast"}</p>
      </div>

      <div className="mt-4 overflow-hidden rounded-[24px] text-white" style={{ background: SKY[sel === 0 ? b.condition : m?.below ? "low" : "usual"] }}>
        {/* the timeline */}
        <div className="px-5 pt-5 sm:px-7">
          <div
            ref={track}
            role="radiogroup"
            aria-label={es ? "Elegir un mes" : "Choose a month"}
            className="relative mx-3 touch-pan-y select-none py-2"
            onPointerDown={scrub}
            onPointerMove={scrub}
          >
            <div className="absolute left-0 right-0 top-[19px] h-0.5 bg-white/25" aria-hidden />
            <div className="absolute left-0 top-[19px] h-0.5 bg-white" style={{ width: `${(sel / (nodes.length - 1)) * 100}%` }} aria-hidden />
            <div className="relative flex justify-between">
              {nodes.map((n, i) => {
                const on = i === sel;
                return (
                  <button
                    key={n.key}
                    role="radio"
                    aria-checked={on}
                    onClick={() => setSel(i)}
                    onKeyDown={(e) => {
                      if (e.key === "ArrowRight") setSel(Math.min(nodes.length - 1, i + 1));
                      if (e.key === "ArrowLeft") setSel(Math.max(0, i - 1));
                    }}
                    className="-mx-5 flex w-[58px] flex-col items-center gap-1.5 outline-none focus-visible:[&>span:first-child]:ring-2 focus-visible:[&>span:first-child]:ring-white"
                  >
                    <span className={`grid place-items-center rounded-full transition-all ${on ? "h-6 w-6 bg-white" : i === 0 ? "h-4 w-4 bg-white" : "h-4 w-4 border-2 border-white bg-transparent"}`} style={{ marginTop: on ? 8 : 12 }} aria-hidden>
                      {on && <span className="h-2.5 w-2.5 rounded-full bg-[#0F5577]" />}
                    </span>
                    <span className={`text-[15px] font-bold capitalize ${on ? "text-white" : "text-white/75"}`}>{n.label}</span>
                    <span className="text-[13px] font-bold text-white/60">{n.kind}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="grid gap-4 p-5 pt-3 sm:p-7 sm:pt-4 md:grid-cols-[1fr_1.1fr] md:items-center">
          <figure className="mx-auto w-full max-w-[300px]">
            <LagoonArt
              now={sel === 0 ? now : null}
              usual={usual}
              label
              alt={m ? (es ? `Cómo suele verse la laguna en ${monthOf(lang, m.month)}` : `What the lagoon usually looks like in ${monthOf(lang, m.month)}`) : es ? "La laguna en la última vista" : "The lagoon on the latest view"}
            />
            <figcaption className="mt-1 text-center text-[13px] font-bold text-white/80">
              {m ? (es ? `Cómo suele verse en ${monthOf(lang, m.month)}` : `What ${monthOf(lang, m.month)} usually looks like`) : es ? "Agua de la última vista sobre lo usual" : "Latest view over the usual"}
            </figcaption>
          </figure>
          <div aria-live="polite">
            <p className="text-[14px] font-bold text-white/70">
              {m ? (es ? "Perspectiva por patrones históricos" : "Historical-pattern outlook") : es ? `Observado por satélite, ${dayMonth(lang, b.date)}` : `Observed from satellite, ${dayMonth(lang, b.date)}`}
            </p>
            <h3 className="mt-1 text-[24px] font-bold leading-tight">{title}</h3>
            {/* below / near / above: a word, not a number */}
            <div className="mt-3 inline-flex overflow-hidden rounded-full bg-white/12 p-0.5 text-[13px] font-bold">
              {(["below", "near", "above"] as const).map((k) => (
                <span key={k} className={`rounded-full px-3 py-1 ${level === k ? "bg-white text-[#0F3F4B]" : "text-white/70"}`}>
                  {k === "below" ? (es ? "Bajo lo usual" : "Below usual") : k === "near" ? (es ? "Cerca de lo usual" : "Near usual") : es ? "Sobre lo usual" : "Above usual"}
                </span>
              ))}
            </div>
            <ul className="mt-3 space-y-2">
              {lines.map((l) => (
                <li key={l} className="text-[17px] leading-snug text-white/95">
                  {l}
                </li>
              ))}
            </ul>
            {m && <p className="mt-3 text-[13px] text-white/70">{es ? "Una guía para planear, no una predicción segura." : "A planning prompt, not a guaranteed prediction."}</p>}
          </div>
        </div>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- the water trend graph

const MS = 864e5;
const t = (iso: string) => new Date(`${iso}T12:00:00Z`).getTime();
/** "about half of usual" */
export function ratioWords(lang: Lang, r: number) {
  const es = lang === "es";
  if (r < 0.4) return es ? "mucho menos de lo usual" : "much less than usual";
  if (r < 0.6) return es ? "más o menos la mitad de lo usual" : "about half of usual";
  if (r < 0.85) return es ? "menos de lo usual" : "less than usual";
  if (r <= 1.15) return es ? "más o menos lo usual" : "about usual";
  if (r <= 1.5) return es ? "más de lo usual" : "more than usual";
  return es ? "mucho más de lo usual" : "much more than usual";
}

type Pt = { kind: "obs" | "out"; x: number; y: number; band: [number, number]; key: string; date: string; ratio: number; ha: number; id?: string };

export function TrendChart({ b, lang }: { b: Briefing; lang: Lang }) {
  const es = lang === "es";
  const [mode, setMode] = useState<"area" | "usual">("area");
  const [active, setActive] = useState<Pt | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(320);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    setW(el.clientWidth);
    return () => ro.disconnect();
  }, []);
  const h = w < 520 ? 230 : 270;
  const pad = { l: w < 520 ? 40 : 52, r: 14, t: 26, b: 30 };

  const { obs, out, bands, x0, x1, yMax, ticks } = useMemo(() => {
    const val = (ha: number, med: number) => (mode === "area" ? ha : (ha / Math.max(1, med)) * 100);
    const obs: Pt[] = b.series.map((s) => ({ kind: "obs", x: t(s.date), y: val(s.openHa, s.medianHa), band: [val(s.lowHa, s.medianHa), val(s.highHa, s.medianHa)], key: s.id, date: s.date, ratio: s.openHa / Math.max(1, s.medianHa), ha: s.openHa, id: s.id }));
    const om = b.outlookMonths?.months ?? [];
    const out: Pt[] = om.map((m) => ({ kind: "out", x: t(`${m.month}-15`), y: val(m.expectedHa, m.normalHa), band: [val(m.usualLowHa, m.normalHa), val(m.usualHighHa, m.normalHa)], key: m.month, date: `${m.month}-15`, ratio: m.expectedHa / Math.max(1, m.normalHa), ha: m.expectedHa }));
    // the usual range, month by month (a step, since the normal is monthly)
    const byMonth = new Map<string, [number, number]>();
    for (const s of b.series) byMonth.set(s.date.slice(0, 7), [val(s.lowHa, s.medianHa), val(s.highHa, s.medianHa)]);
    for (const m of om) byMonth.set(m.month, [val(m.usualLowHa, m.normalHa), val(m.usualHighHa, m.normalHa)]);
    const x0 = obs.length ? obs[0].x - 4 * MS : Date.now();
    const x1 = out.length ? out[out.length - 1].x + 14 * MS : obs.length ? obs[obs.length - 1].x + 6 * MS : x0 + MS;
    const bands = [...byMonth.entries()].map(([ym, [lo, hi]]) => {
      const [y, mo] = ym.split("-").map(Number);
      const s = Date.UTC(y, mo - 1, 1), e = Date.UTC(mo === 12 ? y + 1 : y, mo === 12 ? 0 : mo, 1);
      return { s: Math.max(s, x0), e: Math.min(e, x1), lo, hi, ym };
    });
    const top = Math.max(...obs.map((p) => Math.max(p.y, p.band[1])), ...out.map((p) => Math.max(p.y, p.band[1])), mode === "usual" ? 100 : 0);
    const step = mode === "area" ? (top > 900 ? 300 : 200) : 50;
    const yMax = Math.ceil((top * 1.05) / step) * step;
    const ticks = Array.from({ length: Math.round(yMax / step) + 1 }, (_, i) => i * step);
    return { obs, out, bands, x0, x1, yMax, ticks };
  }, [b, mode]);

  const X = (x: number) => pad.l + ((x - x0) / (x1 - x0)) * (w - pad.l - pad.r);
  const Y = (y: number) => pad.t + (1 - y / yMax) * (h - pad.t - pad.b);
  const last = obs[obs.length - 1];
  const all = [...obs, ...out];
  const pick = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - r.left;
    let best: Pt | null = null;
    for (const p of all) if (!best || Math.abs(X(p.x) - px) < Math.abs(X(best.x) - px)) best = p;
    setActive(best);
  };
  // month labels along the bottom
  const monthTicks: { x: number; label: string }[] = [];
  {
    const d = new Date(x0);
    let y = d.getUTCFullYear(), mo = d.getUTCMonth() + 1;
    for (let k = 0; k < 14; k++) {
      const s = Date.UTC(y, mo, 1);
      if (s > x1) break;
      monthTicks.push({ x: s, label: monthOf(lang, `${mo === 12 ? y + 1 : y}-${String((mo % 12) + 1).padStart(2, "0")}`).slice(0, 3) });
      mo += 1;
      if (mo > 12) {
        mo = 1;
        y += 1;
      }
    }
  }
  const fmtY = (v: number) => (mode === "area" ? (v >= 1000 ? `${(v / 1000).toFixed(1)}k` : String(v)) : `${v}%`);
  const ap = active ? { x: X(active.x), y: Y(active.y) } : null;
  const tipLeft = ap ? Math.min(Math.max(ap.x - 110, 4), w - 224) : 0;

  return (
    <section id="trend" aria-labelledby="trend-h" className="min-w-0 scroll-mt-24">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="trend-h" className="text-[22px] font-bold">
            {es ? "Cómo ha cambiado el agua" : "How the water has changed"}
          </h2>
          <p className="text-[14px] text-muted-foreground">{es ? "Cada punto es una vista real del satélite; entre vistas no hay datos." : "Each dot is a real satellite view; there's no data between views."}</p>
        </div>
        <div role="radiogroup" aria-label={es ? "Mostrar" : "Show"} className="flex rounded-full border border-border bg-panel p-0.5 text-[14px] font-bold">
          {(["area", "usual"] as const).map((k) => (
            <button key={k} role="radio" aria-checked={mode === k} onClick={() => setMode(k)} className={`min-h-[36px] rounded-full px-3 ${mode === k ? "bg-action text-white" : "text-muted-foreground"}`}>
              {k === "area" ? (es ? "Área de agua" : "Water area") : es ? "Frente a lo usual" : "Compared with usual"}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[14px] text-muted-foreground">
        <span className="inline-flex items-center gap-2">
          <svg width="22" height="10" aria-hidden>
            <line x1="1" y1="5" x2="21" y2="5" stroke="#1F5A99" strokeWidth="2" />
            <circle cx="11" cy="5" r="3.5" fill="#1F5A99" />
          </svg>
          {es ? "Vistas del satélite" : "Satellite views"}
        </span>
        <span className="inline-flex items-center gap-2">
          <svg width="22" height="10" aria-hidden>
            <line x1="1" y1="5" x2="21" y2="5" stroke="#6FA3D9" strokeWidth="2" strokeDasharray="4 3" />
            <circle cx="11" cy="5" r="3.5" fill="#fff" stroke="#6FA3D9" strokeWidth="2" />
          </svg>
          {es ? "Perspectiva (temporadas pasadas)" : "Outlook (past seasons)"}
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="h-3 w-5 rounded-sm bg-[rgba(43,108,176,0.14)]" aria-hidden />
          {es ? "Rango usual del mes" : "Usual range for the month"}
        </span>
      </div>

      <div ref={box} className="relative mt-3 min-w-0 overflow-hidden rounded-2xl border border-border bg-panel">
        <svg width={w} height={h} className="block touch-pan-y select-none" onPointerMove={pick} onPointerDown={pick} onPointerLeave={() => setActive(null)} role="img" aria-label={es ? `Agua abierta en ${obs.length} vistas del satélite, con la perspectiva de los próximos meses` : `Open water on ${obs.length} satellite views, with the next months' outlook`}>
          {ticks.map((v) => (
            <g key={v}>
              <line x1={pad.l} x2={w - pad.r} y1={Y(v)} y2={Y(v)} stroke="#E3DDD0" strokeWidth="1" />
              <text x={pad.l - 6} y={Y(v)} textAnchor="end" dominantBaseline="middle" fontSize="12" fill="#66706A">
                {fmtY(v)}
              </text>
            </g>
          ))}
          {mode === "usual" && <line x1={pad.l} x2={w - pad.r} y1={Y(100)} y2={Y(100)} stroke="#8a948e" strokeWidth="1.2" strokeDasharray="5 4" />}
          {bands.map((bd) => (
            <rect key={bd.ym} x={X(bd.s)} y={Y(bd.hi)} width={Math.max(0, X(bd.e) - X(bd.s) - 1)} height={Math.max(0, Y(bd.lo) - Y(bd.hi))} fill="rgba(43,108,176,0.12)" />
          ))}
          {monthTicks.filter((m) => X(m.x + 15 * MS) < w - pad.r - 8).map((m) => (
            <text key={m.x} x={X(m.x + 15 * MS)} y={h - 10} textAnchor="middle" fontSize="12" fill="#66706A" className="capitalize">
              {m.label}
            </text>
          ))}
          {last && (
            <g>
              <line x1={X(last.x)} x2={X(last.x)} y1={pad.t - 14} y2={h - pad.b} stroke="#15201B" strokeOpacity="0.35" strokeDasharray="3 3" />
              <text x={X(last.x) - 6} y={pad.t - 10} textAnchor="end" fontSize="12" fontWeight="700" fill="#55605A">
                {es ? "Observado" : "Observed"}
              </text>
              <text x={X(last.x) + 6} y={pad.t - 10} fontSize="12" fontWeight="700" fill="#55605A">
                {es ? "Perspectiva" : "Outlook"}
              </text>
            </g>
          )}
          <polyline points={obs.map((p) => `${X(p.x)},${Y(p.y)}`).join(" ")} fill="none" stroke="#1F5A99" strokeWidth="2" strokeLinejoin="round" />
          {last && out.length > 0 && <polyline points={[last, ...out].map((p) => `${X(p.x)},${Y(p.y)}`).join(" ")} fill="none" stroke="#6FA3D9" strokeWidth="2" strokeDasharray="5 4" />}
          {obs.map((p) => (
            <circle key={p.key} cx={X(p.x)} cy={Y(p.y)} r={p === last ? 6 : 4} fill="#1F5A99" stroke="#fff" strokeWidth="2" />
          ))}
          {out.map((p) => (
            <circle key={p.key} cx={X(p.x)} cy={Y(p.y)} r={5} fill="#fff" stroke="#6FA3D9" strokeWidth="2" />
          ))}
          {ap && <circle cx={ap.x} cy={ap.y} r={9} fill="none" stroke="#15201B" strokeWidth="1.5" />}
        </svg>
        {active && ap && (
          <div className="pointer-events-none absolute z-10 w-[220px] rounded-xl border border-border bg-panel p-3 shadow-lg" style={{ left: tipLeft, top: Math.max(4, ap.y - 118) }}>
            <p className="text-[14px] font-bold text-muted-foreground">
              {active.kind === "obs" ? (es ? "Vista del satélite" : "Satellite view") : es ? "Perspectiva, temporadas pasadas" : "Outlook, past seasons"}
            </p>
            <p className="text-[16px] font-bold capitalize">{active.kind === "obs" ? dayMonth(lang, active.date) : monthOf(lang, active.date)}</p>
            <p className="text-[14px] leading-snug">
              {active.kind === "obs"
                ? es
                  ? `Agua abierta: ${ratioWords(lang, active.ratio)} (${active.ha} ha).`
                  : `Open water: ${ratioWords(lang, active.ratio)} (${active.ha} ha).`
                : es
                  ? `Podría estar ${ratioWords(lang, active.ratio)}. No es un pronóstico.`
                  : `May be ${ratioWords(lang, active.ratio)}. Not a forecast.`}
            </p>
          </div>
        )}
      </div>
      {active?.kind === "obs" && active.id && (
        <a href={`/map/cano-negro#p=${active.id}`} className="mt-2 inline-flex min-h-[40px] items-center gap-1.5 text-[15px] font-bold text-action underline-offset-4 hover:underline">
          <Icon name="map" size={16} />
          {es ? `Ver la vista del ${dayMonth(lang, active.date)} en el mapa` : `See the ${dayMonth(lang, active.date)} view on the map`}
        </a>
      )}
      {/* the same numbers for screen readers */}
      <table className="sr-only">
        <caption>{es ? "Agua abierta por vista del satélite" : "Open water by satellite view"}</caption>
        <tbody>
          {b.series.map((s) => (
            <tr key={s.id}>
              <td>{s.date}</td>
              <td>{s.openHa} ha</td>
              <td>{ratioWords(lang, s.openHa / Math.max(1, s.medianHa))}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}


// ---------------------------------------------------------------- the weather forecast (a separate source)

const hourWord = (lang: Lang, time: string) => {
  const h = Number(time.slice(11, 13));
  return lang === "es" ? `${String(h).padStart(2, "0")}:00` : `${h % 12 || 12} ${h < 12 ? "AM" : "PM"}`;
};
const SKY_WORD: Record<Sky, T> = {
  clear: { en: "Clear", es: "Despejado" },
  partly: { en: "Partly cloudy", es: "Parcialmente nublado" },
  cloudy: { en: "Cloudy", es: "Nublado" },
  fog: { en: "Fog", es: "Neblina" },
  drizzle: { en: "Drizzle", es: "Llovizna" },
  rain: { en: "Rain", es: "Lluvia" },
  showers: { en: "Showers", es: "Aguaceros" },
  storm: { en: "Thunderstorms", es: "Tormentas" },
};

/** small weather icons, drawn to match the rest (not emoji) */
export function SkyIcon({ s, night = false, size = 28 }: { s: Sky; night?: boolean; size?: number }) {
  const sun = night ? <path d="M19 6.5a7 7 0 1 0 6.5 9.5 5.5 5.5 0 0 1-6.5-9.5z" fill="#F2C14E" stroke="#C9952A" strokeWidth="1.2" /> : <circle cx="16" cy="13" r="5.5" fill="#F2C14E" stroke="#E0A526" strokeWidth="1.2" />;
  const rays = night ? null : <path d="M16 3.5v2.5M16 20v2.5M6.5 13h2.5M23 13h2.5M9.3 6.3l1.8 1.8M20.9 17.9l1.8 1.8M9.3 19.7l1.8-1.8M20.9 8.1l1.8-1.8" stroke="#E0A526" strokeWidth="1.6" strokeLinecap="round" />;
  const cloud = (x = 0, y = 0, fill = "#fff") => <path transform={`translate(${x} ${y})`} d="M9 24h14a5 5 0 0 0 .4-10 7 7 0 0 0-13.3 1.6A4.3 4.3 0 0 0 9 24z" fill={fill} stroke="#8C9AA3" strokeWidth="1.3" strokeLinejoin="round" />;
  const drops = (n: number, heavy = false) => (
    <g stroke="#2B6CB0" strokeWidth={heavy ? 2 : 1.6} strokeLinecap="round">
      {Array.from({ length: n }, (_, i) => (
        <path key={i} d={`M${11 + i * 5} 26.5l-1.2 3`} />
      ))}
    </g>
  );
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden className="shrink-0">
      {s === "clear" && (
        <>
          {rays}
          {sun}
        </>
      )}
      {s === "partly" && (
        <>
          <g transform="translate(-3 -3) scale(0.85)">
            {rays}
            {sun}
          </g>
          {cloud(2, 2)}
        </>
      )}
      {(s === "cloudy" || s === "fog") && (
        <>
          {cloud(-3, -4, "#E8EDF0")}
          {cloud(2, 0)}
          {s === "fog" && <path d="M7 28h18M10 31h12" stroke="#8C9AA3" strokeWidth="1.6" strokeLinecap="round" />}
        </>
      )}
      {(s === "drizzle" || s === "rain" || s === "showers") && (
        <>
          {s === "showers" && (
            <g transform="translate(6 -6) scale(0.7)">
              {sun}
            </g>
          )}
          {cloud(0, -3)}
          {drops(s === "drizzle" ? 2 : 3, s === "rain")}
        </>
      )}
      {s === "storm" && (
        <>
          {cloud(0, -3, "#D5DCE1")}
          <path d="M17 21l-3 5h3.5l-2 5" fill="none" stroke="#E0A526" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" />
        </>
      )}
    </svg>
  );
}

export function WeatherCard({ lang }: { lang: Lang }) {
  const es = lang === "es";
  const [f, setF] = useState<Forecast | null | undefined>(undefined);
  useEffect(() => {
    loadForecast().then(setF);
  }, []);
  const head = (
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
      <h2 className="text-[24px] font-bold md:text-[28px]">{es ? "El tiempo" : "Weather"}</h2>
      <p className="text-[14px] text-muted-foreground">{es ? "Pronóstico del tiempo, aparte del agua" : "Weather forecast, separate from the water"}</p>
    </div>
  );
  if (f === undefined)
    return (
      <section aria-busy="true">
        {head}
        <div className="mt-4 h-[188px] animate-pulse rounded-[24px] bg-[#E3EEF4]" />
      </section>
    );
  if (!f)
    return (
      <section>
        {head}
        <p className="mt-3 rounded-2xl border border-border bg-panel p-4 text-[16px] text-muted-foreground">
          {es ? "El pronóstico del tiempo no está disponible ahora. Para avisos oficiales, consulte al IMN." : "The weather forecast isn't available right now. For official warnings, check the IMN."}
        </p>
      </section>
    );
  const spell = rainSpell(f);
  const wind = Math.round(maxWind(f));
  const night = (t: string) => {
    const h = Number(t.slice(11, 13));
    return h < 6 || h >= 18;
  };
  const fetched = new Date(f.fetchedAt).toLocaleTimeString(es ? "es-CR" : "en-US", { hour: "numeric", minute: "2-digit" });
  return (
    <section aria-label={es ? "El tiempo" : "Weather"}>
      {head}
      <div className="mt-4 overflow-hidden rounded-[24px] border border-[#CFE0EA] text-foreground" style={{ background: "linear-gradient(180deg,#DCEBF4 0%,#F4F9FB 100%)" }}>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3 p-5 pb-3 sm:p-6 sm:pb-3">
          <div className="flex items-center gap-3">
            <SkyIcon s={sky(f.now.code)} night={night(f.now.time)} size={52} />
            <div>
              <p className="text-[40px] font-bold leading-none">{Math.round(f.now.temp)}°</p>
              <p className="text-[15px] font-bold text-muted-foreground">{SKY_WORD[sky(f.now.code)][lang]}, Caño Negro</p>
            </div>
          </div>
          <p className="min-w-[220px] flex-1 text-[17px] leading-snug">
            {spell
              ? es
                ? `Probable lluvia de ${hourWord(lang, spell.from)} a ${hourWord(lang, spell.to)} (hasta ${spell.max} %). `
                : `Rain likely from ${hourWord(lang, spell.from)} to ${hourWord(lang, spell.to)} (up to ${spell.max}%). `
              : es
                ? "Poca probabilidad de lluvia en las próximas 24 horas. "
                : "Little chance of rain in the next 24 hours. "}
            {es ? `Viento de hasta ${wind} km/h.` : `Wind up to ${wind} km/h.`}
          </p>
        </div>
        {/* the next 24 hours, scrolled sideways like a weather app */}
        <ol className="flex gap-1 overflow-x-auto px-3 pb-4 sm:px-4" aria-label={es ? "Próximas 24 horas" : "Next 24 hours"}>
          {f.hours.map((h, i) => (
            <li key={h.time} className={`flex w-[64px] shrink-0 flex-col items-center gap-1 rounded-2xl py-2 ${i === 0 ? "bg-white/80" : ""}`}>
              <span className="text-[13px] font-bold text-muted-foreground">{i === 0 ? (es ? "Ahora" : "Now") : h.time.slice(11, 13) === "00" ? (es ? "Mañana" : "Tmrw") : hourWord(lang, h.time)}</span>
              <SkyIcon s={sky(h.code)} night={night(h.time)} size={28} />
              <span className="text-[16px] font-bold">{Math.round(i === 0 ? f.now.temp : h.temp)}°</span>
              <span className={`text-[13px] font-bold ${(h.pop ?? 0) >= 50 ? "text-water-ink" : "text-muted-foreground"}`}>{h.pop === null ? "–" : `${h.pop}%`}</span>
              <span className="flex items-center gap-0.5 text-[12px] text-muted-foreground">
                <svg width="10" height="10" viewBox="0 0 10 10" style={{ transform: `rotate(${h.windDir + 180}deg)` }} aria-hidden>
                  <path d="M5 0.5l3 8-3-2-3 2z" fill="currentColor" />
                </svg>
                {Math.round(h.wind)}
              </span>
            </li>
          ))}
        </ol>
        <div className="border-t border-[#CFE0EA] bg-white/60 px-5 py-3 text-[13px] leading-snug text-muted-foreground sm:px-6">
          {es ? (
            <>
              Pronóstico del tiempo de <a className="font-bold underline underline-offset-2" href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a>, obtenido a las {fetched}. Es el tiempo, no el agua: no dice qué tan hondo está un canal. Avisos oficiales:{" "}
              <a className="font-bold underline underline-offset-2" href="https://www.imn.ac.cr/" target="_blank" rel="noreferrer">IMN</a>.
            </>
          ) : (
            <>
              Weather forecast from <a className="font-bold underline underline-offset-2" href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a>, fetched at {fetched}. It's the weather, not the water: it doesn't say how deep a channel is. Official warnings:{" "}
              <a className="font-bold underline underline-offset-2" href="https://www.imn.ac.cr/" target="_blank" rel="noreferrer">IMN</a>.
            </>
          )}
        </div>
      </div>
    </section>
  );
}
