// History, any year or any month: how often the place has held water (1984-2021), the water in one year (JRC
// yearly classes: permanent and seasonal), or the water in one month (JRC monthly 1984-2021, NASA OPERA since 2024).
// The picked map replaces the "how often" picture on the map.
import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { loadWaterRecord, type MonthMap, type WaterRecord } from "../lib/jrcHistory";
import { Seg } from "./FuturePanel";
import { ForResidents } from "./ForResidents";
import { isFlagship } from "../lib/site";
import { BLANK_FRAME } from "./Procedure";
import { fmtNum, t, type Lang } from "../i18n";

type Tab = "often" | "year" | "month";
const MONTHS = {
  es: ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"],
  en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
};
const monthLong = (lang: Lang, ym: string) => new Date(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)) - 1, 15).toLocaleDateString(lang === "es" ? "es-CR" : "en-US", { month: "long", year: "numeric" });
/** a month map counts when enough of the place was seen (Landsat can't see under cloud) */
const usable = (m: MonthMap) => !!m.png && (m.seen === null || m.seen >= 0.3);

export function HistoryPanel({ lang, onImage, onClose }: { lang: Lang; onImage: (png: string | null) => void; onClose?: () => void }) {
  const es = lang === "es";
  const L = (e: string, s: string) => (es ? s : e);
  const n0 = (v: number) => fmtNum(lang, Math.round(v));
  const [rec, setRec] = useState<WaterRecord | null>(null);
  const [tab, setTab] = useState<Tab>("often");
  const [year, setYear] = useState<number | null>(null);
  const [month, setMonth] = useState<string | null>(null);
  useEffect(() => {
    loadWaterRecord().then((r) => {
      setRec(r);
      setYear((y) => y ?? r.years[r.years.length - 1]?.year ?? null);
      setMonth((m) => m ?? [...r.months].reverse().find(usable)?.month ?? null);
    });
  }, []);

  const yr = rec?.years.find((y) => y.year === year) ?? null;
  const mo = rec?.months.find((m) => m.month === month) ?? null;
  // what the map shows
  useEffect(() => {
    // a year Landsat never saw shows an empty map (not the 1984-2021 picture, which would read as that year)
    onImage(tab === "year" ? (yr ? (yr.png ?? BLANK_FRAME) : null) : tab === "month" && mo && usable(mo) ? mo.png : null);
  }, [tab, yr?.png, mo?.png]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => onImage(null), []); // eslint-disable-line react-hooks/exhaustive-deps

  // comparisons: the average year, and a usual one of the picked calendar month (well-seen maps only)
  const avgYear = useMemo(() => {
    const ok = (rec?.years ?? []).filter((y) => y.seen >= 0.5);
    return ok.length ? ok.reduce((a, y) => a + y.permanentHa + y.seasonalHa, 0) / ok.length : null;
  }, [rec]);
  const usualMonth = useMemo(() => {
    if (!rec || !month) return null;
    const same = rec.months.filter((m) => m.month.slice(5) === month.slice(5) && m.source === mo?.source && (m.seen === null || m.seen >= 0.5) && m.png);
    return same.length >= 3 ? same.reduce((a, m) => a + m.ha, 0) / same.length : null;
  }, [rec, month, mo?.source]);

  const monthYears = useMemo(() => [...new Set((rec?.months ?? []).filter(usable).map((m) => Number(m.month.slice(0, 4))))].sort((a, b) => a - b), [rec]);
  const usableMonths = useMemo(() => (rec?.months ?? []).filter(usable), [rec]);
  const stepMonth = (d: number) => {
    const i = usableMonths.findIndex((m) => m.month === month);
    const n = usableMonths[Math.max(0, Math.min(usableMonths.length - 1, (i < 0 ? usableMonths.length - 1 : i) + d))];
    if (n) setMonth(n.month);
  };
  const stepYear = (d: number) => {
    const ys = rec?.years ?? [];
    const i = ys.findIndex((y) => y.year === year);
    const n = ys[Math.max(0, Math.min(ys.length - 1, i + d))];
    if (n) setYear(n.year);
  };

  // the year chart: permanent (solid) and seasonal (light) water, faint where little was seen
  const yearChart = rec && rec.years.length > 0 && (() => {
    const ys = rec.years;
    const max = Math.max(1, ...ys.map((y) => y.permanentHa + y.seasonalHa));
    const W = 340, H = 84, bw = W / ys.length;
    const y = (v: number) => H - 12 - (v / max) * (H - 16);
    return (
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-2 w-full" role="img" aria-label={L("Water by year, 1984-2021", "Agua por año, 1984-2021")}>
        {ys.map((d, i) => {
          const x = i * bw, on = d.year === year, faint = d.seen < 0.5;
          return (
            <g key={d.year} className="cursor-pointer" onClick={() => setYear(d.year)}>
              <rect x={x} y={0} width={bw} height={H} fill="transparent" />
              <rect x={x + bw * 0.15} y={y(d.permanentHa + d.seasonalHa)} width={bw * 0.7} height={H - 12 - y(d.seasonalHa)} fill="#7fb0ff" opacity={faint ? 0.25 : on ? 1 : 0.7} />
              <rect x={x + bw * 0.15} y={y(d.permanentHa)} width={bw * 0.7} height={H - 12 - y(d.permanentHa)} fill="#2f8ad6" opacity={faint ? 0.3 : on ? 1 : 0.8} />
              {on && <rect x={x + 0.3} y={0.5} width={bw - 0.6} height={H - 12} fill="none" stroke="#f2f0ea" strokeWidth={1} />}
              {(i === 0 || i === ys.length - 1 || d.year % 10 === 0) && (
                <text x={i === 0 ? x : i === ys.length - 1 ? x + bw : x + bw / 2} y={H - 1} fontSize="9" textAnchor={i === 0 ? "start" : i === ys.length - 1 ? "end" : "middle"} fill="rgb(242 240 234 / 0.6)" fontFamily="ui-monospace, monospace">
                  {d.year}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    );
  })();

  const stepBtn = (dir: -1 | 1, on: () => void, label: string) => (
    <button onClick={on} className="grid size-8 shrink-0 place-items-center border border-border-strong hover:bg-panel-2" aria-label={label}>
      {dir < 0 ? <ChevronLeft className="size-4" strokeWidth={1.6} /> : <ChevronRight className="size-4" strokeWidth={1.6} />}
    </button>
  );

  return (
    <section className={onClose ? "w-[400px] border border-border bg-panel" : ""} aria-label={L("History", "Histórico")}>
      <div className="flex items-baseline justify-between px-5 pt-4">
        <h2 className="text-[24px] italic">{L("History", "Histórico")}</h2>
        {onClose && (
          <button onClick={onClose} className="p-0.5 text-faint hover:text-foreground" aria-label={t(lang, "close")}>
            <X className="size-4" strokeWidth={1.5} />
          </button>
        )}
      </div>
      <p className="px-5 pt-1 text-[15px] leading-snug text-muted-foreground">{L("How often this place has held water, or the water in any year or month you pick.", "Qué tan seguido ha tenido agua este lugar, o el agua de cualquier año o mes que elija.")}</p>
      <div className="px-5 pt-3">
        <Seg
          label={L("Show", "Mostrar")}
          value={tab}
          onChange={setTab}
          items={[
            { id: "often" as const, label: L("How often", "Qué tan seguido") },
            { id: "year" as const, label: L("A year", "Un año") },
            { id: "month" as const, label: L("A month", "Un mes") },
          ]}
        />
      </div>

      <div className="px-5 pb-3 pt-3">
        {tab === "often" && <p className="text-[15.5px] leading-snug">{t(lang, "jrcLegend")}</p>}

        {tab === "year" &&
          (!rec ? (
            <p className="text-[15px] italic text-muted-foreground">{L("Loading…", "Cargando…")}</p>
          ) : !rec.years.length ? (
            <p className="text-[15px] italic text-muted-foreground">{L("Year-by-year maps aren't ready for this place yet. Pick a month instead.", "Los mapas año por año aún no están listos para este lugar. Elija un mes.")}</p>
          ) : (
            <>
              <div className="flex items-center gap-2">
                {stepBtn(-1, () => stepYear(-1), L("Previous year", "Año anterior"))}
                <select value={year ?? ""} onChange={(e) => setYear(Number(e.target.value))} className="h-8 flex-1 border border-border-strong bg-panel px-2 text-[16px]" aria-label={L("Year", "Año")}>
                  {rec.years.map((y) => (
                    <option key={y.year} value={y.year}>
                      {y.year}
                      {y.seen < 0.05 ? L(" (no view)", " (sin vista)") : y.seen < 0.5 ? L(" (little seen)", " (poco visto)") : ""}
                    </option>
                  ))}
                </select>
                {stepBtn(1, () => stepYear(1), L("Next year", "Año siguiente"))}
              </div>
              {yearChart}
              {yr && yr.seen < 0.05 && (
                <p className="mt-1 text-[15px] italic leading-snug text-muted-foreground">
                  {L(`Landsat has no usable view of the refuge in ${yr.year} (cloud, or no scenes taken), so there is no map for that year.`, `Landsat no tiene una vista útil del refugio en ${yr.year} (nubes, o no se tomaron imágenes), así que no hay mapa de ese año.`)}
                </p>
              )}
              {yr && yr.seen >= 0.05 && (
                <div className="mt-1">
                  <div className="flex items-baseline gap-2">
                    <span className="text-[34px] leading-none text-water-ink lnum">{n0(yr.permanentHa + yr.seasonalHa)}</span>
                    <span className="text-[18px] italic text-water-ink">ha</span>
                    <span className="text-[15px] text-muted-foreground">{L(`of water in ${yr.year}`, `de agua en ${yr.year}`)}</span>
                  </div>
                  <p className="mt-1 text-[14.5px] leading-snug text-muted-foreground">
                    <span className="mr-1 inline-block size-2.5 bg-[#2f8ad6]" /> {L(`${n0(yr.permanentHa)} ha all year`, `${n0(yr.permanentHa)} ha todo el año`)} <span className="ml-2 mr-1 inline-block size-2.5 bg-[#7fb0ff]" /> {L(`${n0(yr.seasonalHa)} ha part of the year`, `${n0(yr.seasonalHa)} ha parte del año`)}
                    {avgYear ? L(` · an average year: ${n0(avgYear)} ha`, ` · un año promedio: ${n0(avgYear)} ha`) : ""}
                  </p>
                  <p className="mt-0.5 font-mono text-[11.5px] text-faint">
                    {L(`${Math.round(yr.seen * 100)}% of the refuge's ever-wet ground seen · JRC, Landsat (grey checker: not seen)`, `${Math.round(yr.seen * 100)} % del terreno que alguna vez tuvo agua visto · JRC, Landsat (cuadros grises: no visto)`)}
                  </p>
                </div>
              )}
              <p className="mt-2 text-[13px] italic text-faint">{L("2022 and 2023: no yearly maps. From August 2024, pick a month.", "2022 y 2023: sin mapas anuales. Desde agosto de 2024, elija un mes.")}</p>
            </>
          ))}

        {tab === "month" &&
          (!rec ? (
            <p className="text-[15px] italic text-muted-foreground">{L("Loading…", "Cargando…")}</p>
          ) : (
            <>
              <div className="flex items-center gap-2">
                {stepBtn(-1, () => stepMonth(-1), L("Previous month with a map", "Mes anterior con mapa"))}
                <select
                  value={month?.slice(0, 4) ?? ""}
                  onChange={(e) => {
                    const y = e.target.value;
                    const keep = month ? `${y}-${month.slice(5)}` : null;
                    const pick = usableMonths.find((m) => m.month === keep) ?? usableMonths.find((m) => m.month.startsWith(y));
                    if (pick) setMonth(pick.month);
                  }}
                  className="h-8 flex-1 border border-border-strong bg-panel px-2 text-[16px]"
                  aria-label={L("Year", "Año")}
                >
                  {monthYears.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
                {stepBtn(1, () => stepMonth(1), L("Next month with a map", "Mes siguiente con mapa"))}
              </div>
              {/* the twelve months of that year; months without a usable map are greyed */}
              <div className="mt-2 grid grid-cols-6 gap-1" role="radiogroup" aria-label={L("Month", "Mes")}>
                {MONTHS[lang].map((name, i) => {
                  const ym = `${month?.slice(0, 4) ?? ""}-${String(i + 1).padStart(2, "0")}`;
                  const m = rec.months.find((x) => x.month === ym);
                  const ok = !!m && usable(m);
                  const on = ym === month;
                  return (
                    <button
                      key={ym}
                      role="radio"
                      aria-checked={on}
                      disabled={!ok}
                      onClick={() => ok && setMonth(ym)}
                      className={`flex flex-col items-center border py-1 text-[13.5px] leading-tight ${on ? "border-foreground bg-foreground text-black" : ok ? "border-border-strong hover:bg-panel-2" : "border-border text-faint/50"}`}
                      title={ok ? `${monthLong(lang, ym)}: ${n0(m!.ha)} ha` : L("No usable map", "Sin mapa útil")}
                    >
                      {name}
                      <span className={`font-mono text-[10px] ${on ? "text-black/70" : "text-faint"}`}>{ok ? n0(m!.ha) : "–"}</span>
                    </button>
                  );
                })}
              </div>
              {mo && usable(mo) && (
                <div className="mt-2">
                  <div className="text-[14px] italic text-muted-foreground">{monthLong(lang, mo.month)}</div>
                  <div className="flex items-baseline gap-2">
                    <span className="text-[34px] leading-none text-water-ink lnum">{n0(mo.ha)}</span>
                    <span className="text-[18px] italic text-water-ink">ha</span>
                    <span className="text-[15px] text-muted-foreground">{L("of open water", "de agua abierta")}</span>
                  </div>
                  {usualMonth !== null && (
                    <p className="mt-0.5 text-[14.5px] text-muted-foreground">
                      {L(`A usual ${monthLong(lang, mo.month).split(" ")[0]}: ${n0(usualMonth)} ha`, `Un ${monthLong(lang, mo.month).split(" ")[0]} usual: ${n0(usualMonth)} ha`)}
                      {usualMonth > 0 && (
                        <span className={mo.ha < usualMonth * 0.85 ? "text-dry" : mo.ha > usualMonth * 1.15 ? "text-water-ink" : ""}>
                          {" "}
                          ({mo.ha >= usualMonth ? "+" : "−"}
                          {Math.abs(Math.round((mo.ha / usualMonth - 1) * 100))}%)
                        </span>
                      )}
                    </p>
                  )}
                  <p className="mt-0.5 font-mono text-[11.5px] text-faint">
                    {mo.source === "jrc"
                      ? L(`${Math.round((mo.seen ?? 0) * 100)}% seen · JRC, Landsat (optical: nothing under cloud)`, `${Math.round((mo.seen ?? 0) * 100)} % visto · JRC, Landsat (óptico: nada bajo nubes)`)
                      : L("NASA OPERA DSWx-S1 (radar)", "NASA OPERA DSWx-S1 (radar)")}
                  </p>
                </div>
              )}
              {!rec.jrc && <p className="mt-2 text-[13px] italic text-faint">{L("Months since August 2024 for now; 1984-2021 are on their way.", "Por ahora, meses desde agosto de 2024; 1984-2021 vienen en camino.")}</p>}
            </>
          ))}
      </div>
      <ForResidents lang={lang} className="mx-5 mb-4">
        {L(
          `Pick a year or a month you remember, like a big flood or a dry season, and check it against what you saw. Old maps are from Landsat (it can't see under cloud), recent ones from radar. Side by side, they show ${isFlagship() ? "SINAC" : "the agency that manages it"} how the wetland has changed.`,
          `Elija un año o un mes que recuerde, como una gran inundación o una sequía, y compárelo con lo que vio. Los mapas viejos son de Landsat (no ve bajo las nubes) y los recientes de radar. Juntos le muestran a ${isFlagship() ? "SINAC" : "la autoridad que maneja el lugar"} cómo ha cambiado el humedal.`,
        )}
      </ForResidents>
    </section>
  );
}
