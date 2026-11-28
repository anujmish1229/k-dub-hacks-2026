import { ChevronLeft, ChevronRight, Pause, Play, X } from "lucide-react";
import { CARRY, type MonthNormal, type Outlook } from "../lib/frames";
import type { Lang } from "../i18n";
import { isFlagship } from "../lib/site";
import { meansTime } from "../lib/meaning";
import { ForResidents } from "./ForResidents";

export type TimeSource = "months" | "passes";
export type TimeShow = "water" | "change" | "often";
export type Frame = {
  key: string;
  date: string;
  /** month frames: YYYY-MM; pass frames: the pass date */
  label: string;
  ha: number;
  vegHa?: number;
  /** what is compared with normal: open water when the normal is OPERA open water, else open + under vegetation */
  compareHa: number;
  normal: MonthNormal | null;
  url: string | null;
  sample?: boolean;
};

type Props = {
  lang: Lang;
  source: TimeSource;
  setSource: (s: TimeSource) => void;
  frames: Frame[];
  index: number;
  setIndex: (i: number) => void;
  playing: boolean;
  setPlaying: (b: boolean) => void;
  show: TimeShow;
  setShow: (s: TimeShow) => void;
  change: { gainedHa: number; lostHa: number } | null;
  outlook: Outlook | null;
  monthsReady: boolean;
  onClose?: () => void;
  /** where playback shows: the result map, or draped on the 3D model */
  playOn?: "map" | "3d";
  /** playback speed, 1 = one frame every ~0.73 s */
  speed?: number;
  setSpeed?: (v: number) => void;
  setPlayOn?: (v: "map" | "3d") => void;
};

const loc = (lang: Lang) => (lang === "es" ? "es-CR" : "en-US");
const int = (lang: Lang, n: number) => n.toLocaleString(loc(lang));
const pct = (lang: Lang, x: number) => `${x > 0 ? "+" : x < 0 ? "−" : ""}${Math.abs(Math.round(x * 100)).toLocaleString(loc(lang))}%`;
export const monthName = (lang: Lang, ym: string, style: "long" | "short" = "long") =>
  new Date(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)) - 1, 15).toLocaleDateString(loc(lang), { month: style, year: "numeric" });
const dayName = (lang: Lang, d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(loc(lang), { day: "numeric", month: "short", year: "numeric" });

function Seg<T extends string>({ items, value, onChange, label }: { items: { id: T; label: string; disabled?: boolean }[]; value: T; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="grid border border-border" style={{ gridTemplateColumns: `repeat(${items.length}, 1fr)` }}>
      {items.map((it) => (
        <button
          key={it.id}
          role="radio"
          aria-checked={value === it.id}
          disabled={it.disabled}
          onClick={() => onChange(it.id)}
          className={`px-2 py-1.5 text-[15px] leading-tight transition-colors disabled:opacity-40 ${value === it.id ? "bg-foreground text-black" : "text-muted-foreground hover:text-foreground"}`}
        >
          {it.label}
        </button>
      ))}
    </div>
  );
}

export function TimePanel(p: Props) {
  const { lang, frames, index } = p;
  const es = lang === "es";
  const f = frames[index];
  const months = p.source === "months";
  const ol = months && p.outlook ? p.outlook.months : [];
  const max = Math.max(1, ...frames.map((x) => Math.max(x.compareHa, x.normal?.highHa ?? 0)), ...ol.map((o) => o.highHa));
  const H = 78;
  const below = f && f.normal ? f.compareHa < f.normal.lowHa : false;
  const vsNormal = f && f.normal && f.normal.medianHa ? f.compareHa / f.normal.medianHa - 1 : null;
  const step = (d: number) => {
    p.setPlaying(false);
    p.setIndex(Math.min(frames.length - 1, Math.max(0, index + d)));
  };

  return (
    <section className={p.onClose ? "w-[380px] border border-border bg-panel" : ""} aria-label={es ? "Máquina del tiempo" : "Time machine"}>
      <div className="flex items-baseline justify-between px-5 pt-4">
        <h2 className="text-[24px] italic">{es ? "Máquina del tiempo" : "Time machine"}</h2>
        {p.onClose && (
          <button onClick={p.onClose} className="p-0.5 text-faint hover:text-foreground" aria-label={es ? "Cerrar" : "Close"}>
            <X className="size-4" strokeWidth={1.5} />
          </button>
        )}
      </div>
      <div className="mx-5 mt-3">
        <Seg
          label={es ? "Fuente" : "Source"}
          value={p.source}
          onChange={p.setSource}
          items={[
            { id: "months", label: es ? "Cada mes desde 2024" : "Monthly since 2024", disabled: !p.monthsReady },
            { id: "passes", label: es ? "Pasadas de radar 2026" : "Radar passes 2026" },
          ]}
        />
      </div>

      {!f ? (
        <p className="px-5 py-4 text-[16px] italic text-muted-foreground">{es ? "Todavía no hay mapas procesados." : "No processed maps yet."}</p>
      ) : (
        <>
          <div className="px-5 pt-3">
            <div className="text-[17px] italic">{months ? monthName(lang, f.label) : dayName(lang, f.label)}</div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className={`text-[52px] leading-[0.9] tracking-[-0.02em] lnum ${below ? "text-dry" : "text-water-ink"}`}>{int(lang, f.ha)}</span>
              <span className={`text-[22px] italic ${below ? "text-dry" : "text-water-ink"}`}>ha</span>
              {f.sample && <span className="ml-1 self-center border border-border-strong px-1.5 py-px text-[12.5px] text-muted-foreground">{es ? "Datos de ejemplo" : "Sample data"}</span>}
            </div>
            <p className="mt-1 text-[15.5px] text-muted-foreground">
              {isFlagship() ? (es ? "de agua abierta en el refugio" : "of open water in the refuge") : es ? "de agua abierta en el área" : "of open water in the area"}
              {f.vegHa ? (es ? `, más ${int(lang, f.vegHa)} ha bajo vegetación` : `, plus ${int(lang, f.vegHa)} ha under vegetation`) : ""}
            </p>
            {f.normal && vsNormal !== null && (
              <p className="text-[15.5px]">
                <span className={below ? "text-dry" : ""}>{pct(lang, vsNormal)}</span>{" "}
                <span className="text-muted-foreground">
                  {es ? "respecto a lo normal para el mes" : "against normal for the month"} ({int(lang, f.normal.lowHa)}–{int(lang, f.normal.highHa)} ha)
                </span>
              </p>
            )}
          </div>

          {/* every frame as a bar; the outlook months as outlined bars after it */}
          <div className="mt-3 overflow-x-auto border-t border-border px-4 pt-3">
            <ol className="flex min-w-max items-end gap-[2px]" aria-label={es ? "Línea de tiempo" : "Timeline"}>
              {frames.map((x, i) => {
                const h = Math.max(2, (x.compareHa / max) * H);
                const lo = x.normal ? (x.normal.lowHa / max) * H : 0;
                const hi = x.normal ? (x.normal.highHa / max) * H : 0;
                const dry = x.normal ? x.compareHa < x.normal.lowHa : false;
                const sel = i === index;
                const tick = months ? x.label.endsWith("-01") || i === 0 : i === 0 || frames[i - 1].label.slice(5, 7) !== x.label.slice(5, 7);
                return (
                  <li key={x.key} className="flex flex-col items-center">
                    <button
                      onClick={() => {
                        p.setPlaying(false);
                        p.setIndex(i);
                      }}
                      aria-pressed={sel}
                      title={months ? monthName(lang, x.label) : dayName(lang, x.label)}
                      className={`relative flex items-end justify-center ${months ? "w-[9px]" : "w-[11px]"} ${sel ? "bg-secondary" : "hover:bg-panel-2"}`}
                      style={{ height: H + 4 }}
                    >
                      {x.normal && <span className="absolute inset-x-0 border-y border-border-strong" style={{ bottom: lo, height: Math.max(1, hi - lo) }} />}
                      <span className={`relative ${dry ? "bg-dry" : "bg-water"} ${sel ? "w-[5px]" : "w-[3px]"}`} style={{ height: h }} />
                    </button>
                    <span className={`mt-1 h-3 font-mono text-[10.5px] leading-none ${tick ? "text-muted-foreground" : "text-transparent"}`} aria-hidden>
                      {tick ? (months ? x.label.slice(2, 4) : new Date(`${x.label}T12:00:00`).toLocaleDateString(loc(lang), { month: "narrow" })) : ""}
                    </span>
                  </li>
                );
              })}
              {ol.map((o) => {
                const h = Math.max(2, (o.expectedHa / max) * H);
                const lo = (o.lowHa / max) * H;
                const hi = (o.highHa / max) * H;
                return (
                  <li key={o.month} className="ml-[3px] flex flex-col items-center" title={`${es ? "Perspectiva" : "Outlook"} ${monthName(lang, o.month)}`}>
                    <span className="relative flex w-[9px] items-end justify-center" style={{ height: H + 4 }}>
                      <span className="absolute inset-x-[1px] border border-dashed border-muted-foreground" style={{ bottom: lo, height: Math.max(2, hi - lo) }} />
                      <span className="relative w-[3px] bg-muted-foreground" style={{ height: h }} />
                    </span>
                    <span className="mt-1 h-3 font-mono text-[10.5px] leading-none text-faint" aria-hidden>
                      {new Date(Number(o.month.slice(0, 4)), o.label - 1, 15).toLocaleDateString(loc(lang), { month: "narrow" })}
                    </span>
                  </li>
                );
              })}
            </ol>
          </div>

          {p.setPlayOn && (
            <div className="flex items-center gap-3 px-5 pt-3">
              <span className="shrink-0 text-[14.5px] italic text-muted-foreground">{es ? "Ver en" : "Play on"}</span>
              <div className="flex-1">
                <Seg
                  label={es ? "Ver en" : "Play on"}
                  value={p.playOn ?? "map"}
                  onChange={p.setPlayOn}
                  items={[
                    { id: "map", label: es ? "Mapa de resultado" : "Result map" },
                    { id: "3d", label: es ? "Animación 3D" : "3D animation" },
                  ]}
                />
              </div>
            </div>
          )}
          <div className="flex items-center gap-2 px-5 pt-3">
            <button onClick={() => step(-1)} disabled={index === 0} className="border border-border-strong p-1.5 hover:bg-secondary disabled:opacity-40" aria-label={es ? "Anterior" : "Previous"}>
              <ChevronLeft className="size-4" strokeWidth={1.5} />
            </button>
            <button
              onClick={() => {
                if (!p.playing && index === frames.length - 1) p.setIndex(0);
                p.setPlaying(!p.playing);
              }}
              className="flex items-center gap-1.5 bg-foreground px-4 py-1.5 text-[16px] text-black hover:bg-white"
            >
              {p.playing ? <Pause className="size-4" strokeWidth={1.8} /> : <Play className="size-4" strokeWidth={1.8} />}
              {p.playing ? (es ? "Pausa" : "Pause") : es ? "Reproducir" : "Play"}
            </button>
            <button onClick={() => step(1)} disabled={index === frames.length - 1} className="border border-border-strong p-1.5 hover:bg-secondary disabled:opacity-40" aria-label={es ? "Siguiente" : "Next"}>
              <ChevronRight className="size-4" strokeWidth={1.5} />
            </button>
            <input
              type="range"
              min={0}
              max={frames.length - 1}
              value={index}
              onChange={(e) => {
                p.setPlaying(false);
                p.setIndex(Number(e.target.value));
              }}
              className="tl-range ml-1 min-w-0 flex-1"
              aria-label={es ? "Fecha" : "Date"}
            />
          </div>
          {p.setSpeed && (
            <div className="flex items-center gap-3 px-5 pt-2.5">
              <span className="shrink-0 text-[14.5px] italic text-muted-foreground">{es ? "Velocidad" : "Speed"}</span>
              <div className="flex-1">
                <Seg
                  label={es ? "Velocidad" : "Speed"}
                  value={String(p.speed ?? 1)}
                  onChange={(v) => p.setSpeed!(Number(v))}
                  items={["0.5", "1", "1.5", "2"].map((v) => ({ id: v, label: `${v.replace(".", es ? "," : ".")}×` }))}
                />
              </div>
            </div>
          )}

          <div className="mx-5 mt-3">
            <Seg
              label={es ? "Mostrar en el mapa" : "Show on the map"}
              value={p.show}
              onChange={p.setShow}
              items={[
                { id: "water", label: es ? "Agua" : "Water" },
                { id: "change", label: es ? "Cambio" : "Change", disabled: index === 0 },
                { id: "often", label: es ? "Qué tan seguido" : "How often" },
              ]}
            />
          </div>
          <div className="px-5 pt-2 text-[14px] italic text-muted-foreground">
            {p.show === "water" && (
              <span className="flex items-center gap-1.5">
                <span className="size-2.5 bg-water" />
                {es ? "Agua abierta en esta fecha" : "Open water on this date"}
              </span>
            )}
            {p.show === "change" && (
              <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="flex items-center gap-1.5">
                  <span className="size-2.5 bg-water" />
                  {es ? "Agua nueva" : "New water"} {p.change ? `${int(lang, p.change.gainedHa)} ha` : ""}
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="size-2.5 bg-[repeating-linear-gradient(45deg,#d29a4e_0_2px,transparent_2px_4px)]" />
                  {es ? "Agua perdida" : "Water lost"} {p.change ? `${int(lang, p.change.lostHa)} ha` : ""}
                </span>
                <span className="not-italic text-faint">{es ? "desde la fecha anterior" : "since the previous date"}</span>
              </span>
            )}
            {p.show === "often" && (
              <span>{es ? `Puntos más densos: agua en más fechas (de ${frames.length}).` : `Denser dots: water on more dates (of ${frames.length}).`}</span>
            )}
          </div>

          {months && p.outlook && p.outlook.months.length > 0 && (
            <div className="mt-3 border-t border-border px-5 py-3">
              <h3 className="text-[17px] italic">{es ? "Los próximos tres meses" : "The next three months"}</h3>
              <ol className="mt-1.5">
                {p.outlook.months.map((o) => (
                  <li key={o.month} className="flex items-baseline justify-between py-px text-[15.5px]">
                    <span>{monthName(lang, o.month)}</span>
                    <span>
                      <span className="font-mono text-[13px] tnum">~{int(lang, o.expectedHa)} ha</span>{" "}
                      <span className="font-mono text-[11.5px] text-faint tnum">
                        {int(lang, o.lowHa)}–{int(lang, o.highHa)}
                      </span>
                    </span>
                  </li>
                ))}
              </ol>
              <ul className="mt-2 border-t border-border pt-2 text-[14.5px] leading-snug">
                <li className="flex justify-between gap-3">
                  <span className="text-muted-foreground">
                    {es ? "Cambio usual de" : "Usual change from"} {monthName(lang, p.outlook.basis.month, "short")} {es ? "a" : "to"} {monthName(lang, p.outlook.months[p.outlook.months.length - 1].month, "short")}
                  </span>
                  <span className="font-mono text-[13px] tnum">{pct(lang, p.outlook.seasonalChange)}</span>
                </li>
                <li className="flex justify-between gap-3">
                  <span className="text-muted-foreground">{es ? "Hoy respecto a lo normal" : "Today against normal"}</span>
                  <span className={`font-mono text-[13px] tnum ${p.outlook.basis.anomaly < 0 ? "text-dry" : "text-water-ink"}`}>{pct(lang, p.outlook.basis.anomaly)}</span>
                </li>
                <li className="text-[13.5px] italic text-faint">
                  {es
                    ? `Esa diferencia se arrastra al ${CARRY.map((c) => Math.round(c * 100)).join(", ")}% en cada mes.`
                    : `That difference is carried forward at ${CARRY.map((c) => Math.round(c * 100)).join(", ")}% in each month.`}
                </li>
              </ul>
              <p className="mt-2 text-[14px] italic text-muted-foreground">
                {es
                  ? "Perspectiva, no pronóstico del tiempo: supone una temporada típica. Un año más seco o más lluvioso la cambia."
                  : "An outlook, not a weather forecast: it assumes a typical season. A drier or wetter year will change it."}
              </p>
            </div>
          )}
        </>
      )}
      {months && (
        <ForResidents lang={lang} className="mx-5 my-2.5">
          {meansTime(lang)}
        </ForResidents>
      )}
      <p className="border-t border-border px-5 py-2.5 font-mono text-[11px] text-faint">{months ? "NASA OPERA DSWx-S1 (Sentinel-1)" : "NISAR L2 GCOV, NASA ASF DAAC"}</p>
    </section>
  );
}
