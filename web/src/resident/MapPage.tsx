// The residents' water map, in the manner of a weather radar: the satellite photo with one water layer at a time
// (Now: the water on an observation; Usual: where water usually is that month; Changes: what appeared and what went
// since the previous view on the same orbit), the person's places and, on request, the activity places as markers.
// A timeline steps through the real observation dates only (a play button shows them in turn; nothing is filled in
// between), with the outlook months set apart as "what the month usually looks like". Tapping a place, or any spot,
// opens a short sheet. Below it, the previous view and the latest side by side with a divider to drag.
import { useEffect, useMemo, useRef, useState } from "react";
import { figures, passes, previousSameTrack, type Pass } from "../data";
import { changeUrl, loadHistory, usualUrl } from "../lib/frames";
import { clearDayFor, loadTurbidity, type Turbidity } from "../lib/turbidity";
import type { Lang } from "../i18n";
import { dayMonth, monthOf, placeContext, placeName, VILLAGE, type Briefing, type GuideId, type GuidePlace, type PlaceContext, type T } from "./guidance";
import { ACT_NAME, ACT_SLUG, Go, GUIDE_OF, ORDER, useR } from "./ResidentApp";
import { Loading } from "./Today";
import { usePlaces, type PlaceKind, type SavedPlace } from "./store";
import { Icon, PLACE_ICON, SdgChips, SiteMap, StatusPill, useMapImage, type Marker } from "./ui";
import { ratioWords } from "./weather";

type Mode = "now" | "usual" | "changes" | "colour";
type Sheet = { kind: "saved"; place: SavedPlace } | { kind: "spot"; guide: GuideId; place: GuidePlace } | { kind: "tap"; at: [number, number] };

const KIND_OF: Record<GuideId, PlaceKind> = { farming: "field", boating: "launch", fishing: "fishing", livestock: "pasture", home: "home", tours: "birding" };
const views = () => passes.filter((p) => figures(p).overlay);

// layers are worked out once each and kept
const usualP = new Map<string, Promise<string | null>>();
const usualFor = (mm: string) => {
  if (!usualP.has(mm)) usualP.set(mm, loadHistory().then((h) => (h ? usualUrl(h.frames.filter((f) => f.month.slice(5, 7) === mm).map((f) => f.png)) : null)).catch(() => null));
  return usualP.get(mm)!;
};
const changeP = new Map<string, Promise<{ url: string; gainedPx: number; lostPx: number } | null>>();
const changeFor = (p: Pass) => {
  const q = previousSameTrack(p);
  const a = q && figures(q).overlay, z = figures(p).overlay;
  if (!a || !z) return Promise.resolve(null);
  const k = `${q!.id}>${p.id}`;
  if (!changeP.has(k)) changeP.set(k, changeUrl(a, z).catch(() => null));
  return changeP.get(k)!;
};

export default function MapPage() {
  const { lang, b, prefs } = useR();
  const es = lang === "es";
  const list = useMemo(views, []);
  // "?layer=colour" opens the water-colour layer (from Today's SDG card)
  const [mode, setMode] = useState<Mode>(() => (new URLSearchParams(window.location.search).get("layer") === "colour" ? "colour" : "now"));
  const [turb, setTurb] = useState<Turbidity | null>(null);
  useEffect(() => {
    loadTurbidity().then(setTurb);
  }, []);
  const [mine, setMine] = useState(true);
  const [spots, setSpots] = useState(false);
  const [idx, setIdx] = useState(list.length - 1);
  const [out, setOut] = useState<number | null>(null); // an outlook month instead of an observation
  const [layer, setLayer] = useState<{ key: string; src: string } | null>(null);
  const [change, setChange] = useState<{ gainedPx: number; lostPx: number } | null>(null);
  const [playing, setPlaying] = useState(false);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [places] = usePlaces();
  const pass = list[idx];
  const months = b?.outlookMonths?.months ?? [];
  const om = out !== null ? months[out] : null;

  // the layer for what's selected
  useEffect(() => {
    let live = true;
    setChange(null);
    if (om) {
      usualFor(om.month.slice(5, 7)).then((u) => live && setLayer(u ? { key: `u${om.month}`, src: u } : null));
    } else if (pass) {
      if (mode === "now") setLayer({ key: pass.id, src: figures(pass).overlay! });
      else if (mode === "colour") {
        const d = turb ? clearDayFor(turb, pass.date) : null;
        setLayer(d ? { key: `t${d.date}`, src: d.png } : null);
      }
      else if (mode === "usual") usualFor(pass.date.slice(5, 7)).then((u) => live && setLayer(u ? { key: `u${pass.date.slice(5, 7)}`, src: u } : null));
      else
        changeFor(pass).then((r) => {
          if (!live) return;
          setLayer(r ? { key: `c${pass.id}`, src: r.url } : null);
          setChange(r ? { gainedPx: r.gainedPx, lostPx: r.lostPx } : null);
        });
    }
    return () => {
      live = false;
    };
  }, [mode, pass, om, turb]);

  // play: one real observation after another, then stop
  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      setIdx((i) => {
        if (i >= list.length - 1) {
          setPlaying(false);
          return i;
        }
        return i + 1;
      });
    }, 900);
    return () => window.clearInterval(id);
  }, [playing, list.length]);

  if (!b || !pass) return <Loading lang={lang} />;
  const focus = prefs.activities.map((a) => GUIDE_OF[a]).filter(Boolean) as GuideId[];
  const showGuides = focus.length ? focus : ORDER;
  const spotList = showGuides.flatMap((g) => [...b.guides[g].places, ...(b.guides[g].places2 ?? [])].filter((p) => p.at).map((p) => ({ g, p })));
  const markers: Marker[] = [
    { id: "village", at: VILLAGE, label: "Caño Negro", tone: "village" },
    ...(spots ? spotList.map(({ g, p }) => ({ id: `g:${g}:${p.id}`, at: p.at!, label: p.id.length <= 3 ? p.id : ACT_NAME[g][lang], icon: g, tone: "spot" as const, color: p.color })) : []),
    ...(mine ? places.map((p) => ({ id: `s:${p.id}`, at: p.at, label: p.name, icon: PLACE_ICON[p.kind] })) : []),
  ];
  const onMarker = (id: string) => {
    if (id.startsWith("s:")) {
      const place = places.find((p) => `s:${p.id}` === id);
      if (place) setSheet({ kind: "saved", place });
    } else if (id.startsWith("g:")) {
      const [, g, pid] = id.split(":");
      const place = [...b.guides[g as GuideId].places, ...(b.guides[g as GuideId].places2 ?? [])].find((p) => p.id === pid);
      if (place) setSheet({ kind: "spot", guide: g as GuideId, place });
    }
  };
  const f = figures(pass);
  const prev = previousSameTrack(pass);
  const summary: string = om
    ? es
      ? `Cómo suele verse ${monthOf(lang, om.month)}, según temporadas pasadas. No es un pronóstico: este año podría estar ${om.below ? "por debajo de lo usual" : "cerca de lo usual"}.`
      : `What ${monthOf(lang, om.month)} usually looks like, from past seasons. Not a forecast: this year it may be ${om.below ? "below the usual level" : "close to usual"}.`
    : mode === "now"
      ? es
        ? `Agua abierta: ${ratioWords(lang, f.compareHa / Math.max(1, f.normalHa))} para ${monthOf(lang, pass.date)}.`
        : `Open water: ${ratioWords(lang, f.compareHa / Math.max(1, f.normalHa))} for ${monthOf(lang, pass.date)}.`
      : mode === "colour"
        ? (() => {
            const d = turb ? clearDayFor(turb, pass.date) : null;
            if (!d) return es ? "No hay días despejados para ver el color del agua." : "There are no clear days to see the water's colour.";
            const word = d.level === "usual" ? (es ? "se veía normal para esta laguna" : "looked usual for this lagoon") : d.level === "higher" ? (es ? "se veía más turbia de lo normal" : "looked cloudier than usual") : es ? "se veía mucho más turbia de lo normal" : "looked much cloudier than usual";
            return es
              ? `El último día despejado antes de esta vista (${dayMonth(lang, d.date)}), el color del agua ${word}. Es una señal de color, no un análisis de calidad del agua.`
              : `On the last clear day before this view (${dayMonth(lang, d.date)}), the water's colour ${word}. A colour signal, not a water-quality test.`;
          })()
      : mode === "usual"
        ? es
          ? `Dónde suele haber agua en ${monthOf(lang, pass.date)}: con agua en la mitad o más de los mapas de ese mes en años pasados.`
          : `Where water usually is in ${monthOf(lang, pass.date)}: wet in half or more of that month's maps in past years.`
        : prev
          ? es
            ? `Frente al ${dayMonth(lang, prev.date)}, la vista anterior en la misma órbita: ${change ? (change.gainedPx > change.lostPx ? "apareció más agua de la que se fue." : change.lostPx > change.gainedPx ? "se fue más agua de la que apareció." : "casi igual.") : "…"}`
            : `Against ${dayMonth(lang, prev.date)}, the previous view on the same orbit: ${change ? (change.gainedPx > change.lostPx ? "more water appeared than went." : change.lostPx > change.gainedPx ? "more water went than appeared." : "about the same.") : "…"}`
          : es
            ? "Es la primera vista en esta órbita: no hay con qué compararla."
            : "This is the first view on this orbit: there's nothing to compare it with.";
  const legend: { color: string; text: string; hatch?: boolean }[] = om
    ? [{ color: "#6FA3D9", text: es ? `Agua usual en ${monthOf(lang, om.month)}` : `Usual water in ${monthOf(lang, om.month)}` }]
    : mode === "now"
      ? [
          { color: "#2F8AD6", text: es ? "Agua abierta" : "Open water" },
          { color: "#7FB0FF", text: es ? "Agua bajo plantas" : "Water under plants" },
        ]
      : mode === "colour"
        ? [
            { color: "#165470", text: es ? "Agua más clara" : "Clearer water" },
            { color: "#288080", text: es ? "Lo usual aquí" : "Usual here" },
            { color: "#be9446", text: es ? "Más turbia" : "Cloudier" },
            { color: "#805228", text: es ? "Mucho más turbia" : "Much cloudier" },
          ]
      : mode === "usual"
        ? [{ color: "#6FA3D9", text: es ? "Donde suele haber agua" : "Where water usually is" }]
        : [
            { color: "#2F8AD6", text: es ? "Apareció agua" : "Water appeared" },
            { color: "#D29A4E", text: es ? "Se fue el agua" : "Water went", hatch: true },
          ];

  return (
    <div className="space-y-10">
      <header>
        <h1 className="text-[30px] font-bold leading-tight md:text-[38px]">{es ? "Mapa del agua" : "Water map"}</h1>
        <p className="mt-2 max-w-[60ch] text-[17px] text-muted-foreground">
          {es
            ? "Como un radar del tiempo, pero del agua. Cada imagen es una vista real del satélite; entre una y otra no se inventa nada."
            : "Like a weather radar, for water. Every image is a real satellite view; nothing is filled in between them."}
        </p>
      </header>

      <div className="grid gap-5 lg:grid-cols-[1.25fr_1fr] lg:gap-8">
        <div className="min-w-0">
          <SiteMap
            lang={lang}
            photo
            base={b.baseMap}
            layers={layer ? [layer] : []}
            // the water's colour only shows on the lagoon's open water, so that layer opens zoomed in on it
            zoom={mode === "colour" && out === null ? { at: [-84.783, 10.884], scale: 2.6 } : null}
            markers={markers}
            onMarker={onMarker}
            onPick={(at) => setSheet({ kind: "tap", at })}
            alt={`${es ? "Mapa del agua" : "Water map"}: ${summary}`}
            overlay={
              <>
                {/* the floating controls */}
                <div data-map-control className="absolute left-3 top-3 z-20 flex flex-wrap gap-2" onClick={(e) => e.stopPropagation()}>
                  <div role="radiogroup" aria-label={es ? "Capa" : "Layer"} className="flex overflow-hidden rounded-full bg-white p-0.5 shadow">
                    {(["now", "usual", "changes", "colour"] as const).map((k) => (
                      <button
                        key={k}
                        role="radio"
                        aria-checked={mode === k && out === null}
                        onClick={() => {
                          setMode(k);
                          setOut(null);
                        }}
                        className={`min-h-[36px] rounded-full px-3 text-[14px] font-bold ${mode === k && out === null ? "bg-action text-white" : "text-foreground"}`}
                      >
                        {k === "now" ? (es ? "Ahora" : "Now") : k === "usual" ? (es ? "Lo usual" : "Usual") : k === "changes" ? (es ? "Cambios" : "Changes") : es ? "Color" : "Colour"}
                      </button>
                    ))}
                  </div>
                  <button
                    onClick={() => setMine((v) => !v)}
                    aria-pressed={mine}
                    className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-3 text-[14px] font-bold shadow ${mine ? "bg-action text-white" : "bg-white text-foreground"}`}
                  >
                    <Icon name="places" size={16} stroke={2.2} />
                    {es ? "Mis lugares" : "My places"}
                  </button>
                </div>
                {sheet && <PlaceSheet b={b} lang={lang} sheet={sheet} close={() => setSheet(null)} />}
              </>
            }
          />
          <p className="mt-2 text-[14px] text-muted-foreground">
            {es ? "Toque un lugar, o cualquier punto, para ver el agua cerca." : "Tap a place, or any spot, to see the water nearby."}
          </p>
        </div>

        <div className="min-w-0 space-y-5">
          <Timeline lang={lang} list={list} idx={idx} out={out} months={months.map((m) => m.month)} playing={playing} setIdx={(i) => (setOut(null), setIdx(i))} setOut={(k) => (setPlaying(false), setOut(k))} setPlaying={setPlaying} />

          <div className="rounded-2xl border border-border bg-panel p-4" aria-live="polite">
            <p className="text-[13px] font-bold uppercase tracking-[0.08em] text-water-ink">
              {om
                ? es
                  ? "Perspectiva por temporadas pasadas"
                  : "Past-seasons outlook"
                : mode === "colour"
                  ? es
                    ? "Imagen óptica en día despejado (Sentinel-2)"
                    : "Optical image on a clear day (Sentinel-2)"
                  : es
                    ? `Observación del satélite · ${dayMonth(lang, pass.date)}`
                    : `Satellite observation · ${dayMonth(lang, pass.date)}`}
            </p>
            <p className="mt-1 text-[17px] leading-snug">{summary}</p>
            {mode === "colour" && !om && <SdgChips lang={lang} sdg={["6.3"]} className="mt-2" />}
            <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-[14px] text-muted-foreground">
              {legend.map((l) => (
                <li key={l.text} className="inline-flex items-center gap-2">
                  <span className="h-3.5 w-3.5 rounded-sm" style={{ background: l.hatch ? `repeating-linear-gradient(45deg, ${l.color} 0 3px, transparent 3px 6px)` : l.color, border: l.hatch ? `1.5px solid ${l.color}` : undefined }} aria-hidden />
                  {l.text}
                </li>
              ))}
            </ul>
          </div>

          <details className="group rounded-2xl border border-border bg-panel" open={spots || undefined}>
            <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-[16px] font-bold [&::-webkit-details-marker]:hidden">
              {es ? "Más detalles del mapa" : "More map details"}
              <Icon name="chevron" size={16} className="rotate-90 transition-transform group-open:-rotate-90" />
            </summary>
            <div className="space-y-3 border-t border-border px-4 py-3">
              <label className="flex cursor-pointer items-start gap-3">
                <input type="checkbox" checked={spots} onChange={(e) => setSpots(e.target.checked)} className="mt-0.5 h-5 w-5 accent-[#0E5A6A]" />
                <span className="text-[16px] leading-snug">
                  <span className="font-bold">{es ? "Lugares de sus actividades" : "Places for your activities"}</span>
                  <br />
                  <span className="text-muted-foreground">
                    {es ? "Campos para revisar, potreros, lugares de pesca y de aves, la ruta en bote." : "Fields to check, pastures, fishing areas, bird feeding areas, the boat route's other ways in."}
                  </span>
                </span>
              </label>
              <a href={`/map/cano-negro#p=${pass.id}`} className="inline-flex min-h-[40px] items-center gap-1.5 text-[15px] font-bold text-action underline-offset-4 hover:underline">
                <Icon name="map" size={16} />
                {es ? "Abrir el mapa técnico completo" : "Open the full technical map"}
              </a>
            </div>
          </details>
        </div>
      </div>

      <Compare b={b} lang={lang} />
    </div>
  );
}

// ---------------------------------------------------------------- the timeline

function Timeline({
  lang,
  list,
  idx,
  out,
  months,
  playing,
  setIdx,
  setOut,
  setPlaying,
}: {
  lang: Lang;
  list: Pass[];
  idx: number;
  out: number | null;
  months: string[];
  playing: boolean;
  setIdx: (i: number) => void;
  setOut: (k: number | null) => void;
  setPlaying: (v: boolean) => void;
}) {
  const es = lang === "es";
  const track = useRef<HTMLDivElement>(null);
  const t0 = new Date(`${list[0].date}T12:00:00Z`).getTime(), t1 = new Date(`${list[list.length - 1].date}T12:00:00Z`).getTime();
  const pos = (p: Pass) => (new Date(`${p.date}T12:00:00Z`).getTime() - t0) / Math.max(1, t1 - t0);
  // drag along the line: the nearest real observation, never a date in between
  const scrub = (e: React.PointerEvent) => {
    if (e.type === "pointermove" && !(e.buttons & 1)) return;
    const r = track.current!.getBoundingClientRect();
    const f = (e.clientX - r.left) / r.width;
    let best = 0;
    list.forEach((p, i) => {
      if (Math.abs(pos(p) - f) < Math.abs(pos(list[best]) - f)) best = i;
    });
    setIdx(best);
  };
  const sel = list[idx];
  const monthStarts: { f: number; label: string }[] = [];
  {
    const d = new Date(t0);
    for (let k = 1; k < 12; k++) {
      const s = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + k, 1);
      if (s > t1) break;
      monthStarts.push({ f: (s - t0) / (t1 - t0), label: monthOf(lang, new Date(s).toISOString().slice(0, 7)).slice(0, 3) });
    }
  }
  return (
    <div className="rounded-2xl border border-border bg-panel p-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-[13px] font-bold uppercase tracking-[0.08em] text-muted-foreground">{es ? "Vistas del satélite" : "Satellite views"}</p>
          <p className="text-[18px] font-bold">{out === null ? dayMonth(lang, sel.date) : es ? `${monthOf(lang, months[out])} (perspectiva)` : `${monthOf(lang, months[out])} (outlook)`}</p>
        </div>
        <button
          onClick={() => {
            if (!playing && idx >= list.length - 1) setIdx(0);
            setOut(null);
            setPlaying(!playing);
          }}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-action px-4 text-[15px] font-bold text-white hover:bg-action-deep"
          aria-pressed={playing}
        >
          {playing ? (
            <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden>
              <rect x="2" y="1" width="3.5" height="12" rx="1" fill="currentColor" />
              <rect x="8.5" y="1" width="3.5" height="12" rx="1" fill="currentColor" />
            </svg>
          ) : (
            <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden>
              <path d="M3 1.5v11l9.5-5.5z" fill="currentColor" />
            </svg>
          )}
          {playing ? (es ? "Pausa" : "Pause") : es ? "Reproducir" : "Play"}
        </button>
      </div>

      <div className="mt-4 flex items-end gap-3">
        <div
          ref={track}
          role="slider"
          tabIndex={0}
          aria-label={es ? "Vista del satélite" : "Satellite view"}
          aria-valuemin={0}
          aria-valuemax={list.length - 1}
          aria-valuenow={idx}
          aria-valuetext={dayMonth(lang, sel.date)}
          onKeyDown={(e) => {
            if (e.key === "ArrowRight") setIdx(Math.min(list.length - 1, idx + 1));
            if (e.key === "ArrowLeft") setIdx(Math.max(0, idx - 1));
          }}
          onPointerDown={scrub}
          onPointerMove={scrub}
          className="relative h-12 flex-1 cursor-pointer touch-pan-y select-none rounded outline-none focus-visible:ring-2 focus-visible:ring-action"
        >
          <div className="absolute inset-x-0 top-4 h-0.5 bg-border-strong" aria-hidden />
          {monthStarts.map((m) => (
            <span key={m.f} className="absolute top-7 -translate-x-1/2 text-[12px] capitalize text-muted-foreground" style={{ left: `${m.f * 100}%` }} aria-hidden>
              {m.label}
            </span>
          ))}
          {list.map((p, i) => {
            const on = out === null && i === idx;
            return (
              <span
                key={p.id}
                className={`absolute top-4 -translate-x-1/2 -translate-y-1/2 rounded-full ${on ? "h-4 w-4 bg-action ring-4 ring-action/25" : i === list.length - 1 ? "h-3 w-3 bg-water-ink" : "h-2.5 w-2.5 bg-water-soft"}`}
                style={{ left: `${pos(p) * 100}%` }}
                aria-hidden
              />
            );
          })}
        </div>
        {months.length > 0 && (
          <div className="flex shrink-0 gap-1.5 border-l border-dashed border-border-strong pl-3" role="radiogroup" aria-label={es ? "Meses de la perspectiva" : "Outlook months"}>
            {months.map((m, k) => (
              <button
                key={m}
                role="radio"
                aria-checked={out === k}
                onClick={() => setOut(out === k ? null : k)}
                className={`min-h-[40px] rounded-full border-2 border-dashed px-2.5 text-[13px] font-bold capitalize ${out === k ? "border-action bg-action-wash text-action" : "border-border-strong text-muted-foreground"}`}
              >
                {monthOf(lang, m).slice(0, 3)}
              </button>
            ))}
          </div>
        )}
      </div>
      <p className="mt-2 text-[13px] text-muted-foreground">
        {es ? "Puntos: vistas reales (cada 5 a 7 días). A la derecha, la perspectiva: cómo suelen verse los próximos meses." : "Dots: real views (every 5 to 7 days). On the right, the outlook: what the next months usually look like."}
      </p>
    </div>
  );
}

// ---------------------------------------------------------------- the sheet

function useContextAt(kind: PlaceKind, at: [number, number]) {
  const [ctx, setCtx] = useState<PlaceContext | null>(null);
  useEffect(() => {
    let live = true;
    setCtx(null);
    placeContext(kind, at).then((c) => live && setCtx(c));
    return () => {
      live = false;
    };
  }, [kind, at[0], at[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  return ctx;
}

function PlaceSheet({ b, lang, sheet, close }: { b: Briefing; lang: Lang; sheet: Sheet; close: () => void }) {
  const es = lang === "es";
  const at: [number, number] = sheet.kind === "tap" ? sheet.at : sheet.kind === "saved" ? sheet.place.at : sheet.place.at!;
  const kind: PlaceKind = sheet.kind === "saved" ? sheet.place.kind : sheet.kind === "spot" ? KIND_OF[sheet.guide] : "birding";
  const ctx = useContextAt(kind, at);
  const title = sheet.kind === "saved" ? sheet.place.name : sheet.kind === "spot" ? `${sheet.place.id} · ${placeName(at)[lang]}` : placeName(at)[lang];
  const kicker: T = sheet.kind === "saved" ? { en: "Your place", es: "Su lugar" } : sheet.kind === "spot" ? ACT_NAME[sheet.guide] : { en: "This spot", es: "Este punto" };
  const status = sheet.kind === "spot" ? sheet.place.status : ctx?.status;
  const save = `/hoy/places?add=${kind}&at=${at[0].toFixed(5)},${at[1].toFixed(5)}`;
  return (
    <div data-map-control className="sheet-in absolute inset-x-2 bottom-2 z-30 max-h-[88%] overflow-y-auto rounded-2xl bg-panel px-4 pb-3 pt-2 text-foreground shadow-2xl" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={title}>
      <div className="mx-auto mb-1.5 h-1 w-10 rounded-full bg-border-strong" aria-hidden />
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[12px] font-bold uppercase tracking-[0.08em] text-muted-foreground">{kicker[lang]}</p>
          <p className="text-[17px] font-bold leading-snug">{title}</p>
        </div>
        <button onClick={close} className="-mr-1 grid h-9 w-9 shrink-0 place-items-center rounded-full hover:bg-secondary" aria-label={es ? "Cerrar" : "Close"}>
          <Icon name="close" size={18} />
        </button>
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
        {status && <StatusPill lang={lang} status={status} size="sm" />}
        <span className="text-[12px] font-bold text-water-ink">{es ? `Observado: ${dayMonth(lang, b.date)}` : `Observed: ${dayMonth(lang, b.date)}`}</span>
      </div>
      <p className="mt-1.5 text-[15px] leading-snug">
        {sheet.kind === "spot"
          ? sheet.place.detail[lang]
          : !ctx
            ? es
              ? "Midiendo el agua cerca…"
              : "Measuring the water nearby…"
            : sheet.kind === "saved"
              ? ctx.action[lang]
              : es
                ? "El agua cerca de este punto:"
                : "Water near this spot:"}
      </p>
      {ctx && sheet.kind !== "spot" && (
        <ul className="mt-1 space-y-0.5 text-[14px] leading-snug text-muted-foreground">
          {ctx.lines.map((l) => (
            <li key={l.en}>{l[lang]}</li>
          ))}
        </ul>
      )}
      <div className="mt-2.5 flex flex-wrap gap-2">
        {sheet.kind === "saved" ? (
          <Go to={`/hoy/places#${sheet.place.id}`} className="inline-flex min-h-[40px] items-center rounded-full bg-action px-4 text-[15px] font-bold text-white">
            {es ? "Ver detalles" : "See details"}
          </Go>
        ) : (
          <>
            <Go to={save} className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-action px-4 text-[15px] font-bold text-white">
              <Icon name="plus" size={16} stroke={2.4} />
              {es ? "Guardar lugar" : "Save place"}
            </Go>
            {sheet.kind === "spot" ? (
              <Go to={`/hoy/${ACT_SLUG[sheet.guide]}`} className="inline-flex min-h-[40px] items-center rounded-full border border-border-strong px-4 text-[15px] font-bold">
                {es ? "Ver detalles" : "See details"}
              </Go>
            ) : (
              <Go to={`/hoy/community?at=${at[0].toFixed(5)},${at[1].toFixed(5)}`} className="inline-flex min-h-[40px] items-center rounded-full border border-border-strong px-4 text-[15px] font-bold">
                {es ? "Anotar lo que veo" : "Note what I see"}
              </Go>
            )}
          </>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- before / after

/** Laguna Caño Negro and the village ([w, s, e, n]); reportMap adds a margin around it */
const LAGOON_BOX: [number, number, number, number] = [-84.803, 10.864, -84.764, 10.904];

function Compare({ b, lang }: { b: Briefing; lang: Lang }) {
  const es = lang === "es";
  const after = b.pass;
  const before = previousSameTrack(after);
  const [pct, setPct] = useState(50);
  const aUrl = figures(after).overlay, bUrl = before ? figures(before).overlay : null;
  // drawn wide so the crop stays sharp
  const afterImg = useMapImage(aUrl ? { layers: [{ image: aUrl }], focus: LAGOON_BOX } : null, `cmp-${after.id}`, 1600);
  const beforeImg = useMapImage(bUrl ? { layers: [{ image: bUrl }], focus: LAGOON_BOX } : null, `cmp-${before?.id}`, 1600);
  if (!before || !aUrl || !bUrl) return null;
  return (
    <section aria-labelledby="cmp-h">
      <h2 id="cmp-h" className="text-[24px] font-bold md:text-[28px]">
        {es ? "El agua está cambiando aquí" : "Water is changing here"}
      </h2>
      <p className="mt-1 max-w-[62ch] text-[16px] text-muted-foreground">
        {es
          ? `La vista anterior en la misma órbita (${dayMonth(lang, before.date)}) y la más reciente (${dayMonth(lang, after.date)}). Arrastre la línea para comparar. Son imágenes del satélite de esos días, no en vivo.`
          : `The previous view on the same orbit (${dayMonth(lang, before.date)}) and the latest (${dayMonth(lang, after.date)}). Drag the line to compare. These are satellite images from those days, not live.`}
      </p>
      <div className="relative mt-4 max-w-[600px] select-none overflow-hidden rounded-2xl bg-[#2a2f2b]">
        {afterImg && beforeImg ? (
          <>
            <img src={afterImg} alt={es ? `El agua el ${dayMonth(lang, after.date)}` : `Water on ${dayMonth(lang, after.date)}`} className="block w-full" draggable={false} />
            <img src={beforeImg} alt={es ? `El agua el ${dayMonth(lang, before.date)}` : `Water on ${dayMonth(lang, before.date)}`} className="absolute inset-0 h-full w-full" style={{ clipPath: `inset(0 ${100 - pct}% 0 0)` }} draggable={false} />
            <div className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow" style={{ left: `${pct}%` }} aria-hidden>
              <span className="absolute left-1/2 top-1/2 grid h-10 w-10 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white text-foreground shadow-lg">
                <svg width="20" height="12" viewBox="0 0 20 12" aria-hidden>
                  <path d="M6 1L1 6l5 5M14 1l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </span>
            </div>
            <span className="pointer-events-none absolute left-3 top-3 rounded-full bg-black/65 px-3 py-1 text-[14px] font-bold text-white">{dayMonth(lang, before.date)}</span>
            <span className="pointer-events-none absolute right-3 top-3 rounded-full bg-white px-3 py-1 text-[14px] font-bold text-foreground">
              {dayMonth(lang, after.date)} · {es ? "la más reciente" : "latest"}
            </span>
            <input
              type="range"
              min={0}
              max={100}
              value={pct}
              onChange={(e) => setPct(Number(e.target.value))}
              aria-label={es ? "Comparar las dos vistas" : "Compare the two views"}
              className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0"
            />
          </>
        ) : (
          <div className="aspect-square w-full animate-pulse bg-[#3a403b]" />
        )}
      </div>
      {b.trend && (
        <p className="mt-3 text-[17px]">
          {b.trend.dir === "falling"
            ? es
              ? "Entre estas dos vistas, el área con agua bajó."
              : "Between these two views, the area with water went down."
            : b.trend.dir === "rising"
              ? es
                ? "Entre estas dos vistas, el área con agua subió."
                : "Between these two views, the area with water went up."
              : es
                ? "Entre estas dos vistas, el área con agua casi no cambió."
                : "Between these two views, the area with water barely changed."}
        </p>
      )}
    </section>
  );
}
