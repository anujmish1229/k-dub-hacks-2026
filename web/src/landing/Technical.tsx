// "/tech": the technical page. One headline, the product working, the method shown with its own maps,
// a sourced table of the proof, the SDG line, then into the map. Every number is read from the data.
import { Component, useEffect, useMemo, useState, type ReactNode } from "react";
import { ArrowRight, Download, FileText, Layers, MapPinned, TrendingDown } from "lucide-react";
import { passes } from "../data";
import { loadTurbidity, clearDayFor, type Turbidity } from "../lib/turbidity";
import { LensMap } from "../map/LensMap";
import { SITES, sitePath } from "../lib/site";
import { fmtNum, initialLang, saveLang, type Lang } from "../i18n";
import { Footer, TopBar } from "./chrome";
import { LagoonPicture, Reveal, f1Range, useLive, type Live, type PictureShow } from "./shared";

/** The live map needs WebGL; without it the page shows the radar picture instead of going blank. */
class MapOrPicture extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

const hasWebGL = () => {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
};

function MethodMap({ live, show, title, line }: { live: Live; show: PictureShow; title: string; line: string }) {
  return (
    <figure>
      <div className="overflow-hidden rounded-xl border border-border bg-panel p-2">
        <LagoonPicture live={live} show={show} label={false} className="rounded-md" />
      </div>
      <figcaption className="mt-3">
        <div className="text-[18px] font-bold">{title}</div>
        <p className="mt-1 text-[16px] leading-snug text-muted-foreground">{line}</p>
      </figcaption>
    </figure>
  );
}

export default function Technical() {
  const [lang, setLang] = useState<Lang>(initialLang);
  const live = useLive(lang);
  const es = lang === "es";
  const flagship = SITES.find((x) => x.flagship)!;
  const f1 = f1Range();
  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = es ? "Town Lens: agua de humedales, medida a través de las nubes" : "Town Lens: wetland water, measured through the clouds";
    saveLang(lang);
  }, [lang, es]);

  const ind = live?.indicator;
  // the record behind the extra rows: the drainage detector, the turbidity signal, the JRC year/month maps
  const [extra, setExtra] = useState<{ flags: number | null; turb: Turbidity | null; jrc: { years: number; months: number } | null }>({ flags: null, turb: null, jrc: null });
  useEffect(() => {
    Promise.all([
      fetch("/data/flags.json").then((r) => (r.ok ? r.json() : null)).catch(() => null) as Promise<unknown[] | null>,
      loadTurbidity(),
      fetch("/data/jrc-history.json").then((r) => (r.ok ? r.json() : null)).catch(() => null) as Promise<{ years: { seen: number }[]; months: { seen: number }[] } | null>,
    ]).then(([fl, turb, jrc]) =>
      setExtra({ flags: Array.isArray(fl) ? fl.length : null, turb, jrc: jrc ? { years: jrc.years.filter((y) => y.seen >= 0.05).length, months: jrc.months.filter((m) => m.seen >= 0.3).length } : null }),
    );
  }, []);
  const clearDay = extra.turb && live ? clearDayFor(extra.turb, live.pass.date) : null;
  // the pass record as a file (it ships inside the app, not as a public file)
  const passesUrl = useMemo(() => URL.createObjectURL(new Blob([JSON.stringify(passes, null, 1)], { type: "application/json" })), []);
  const months = live?.history?.frames ?? [];
  const pictureFallback = live ? <LagoonPicture live={live} show="today" label={false} className="mx-auto !h-full !w-auto" /> : null;

  const proof: [string, string, string][] = live
    ? [
        [es ? "Pasadas de radar medidas" : "Radar passes measured", es ? `${live.passCount}, del ${live.firstDate} al ${live.pass.date}` : `${live.passCount}, ${live.firstDate} to ${live.pass.date}`, "NASA ASF DAAC, NISAR L2 GCOV"],
        [es ? "Acuerdo con NASA OPERA (F1)" : "Agreement with NASA OPERA (F1)", f1 ? `${f1[0].toFixed(2)} ${es ? "a" : "to"} ${f1[1].toFixed(2)}` : "…", es ? "OPERA DSWx-S1, ±3 días" : "OPERA DSWx-S1, ±3 days"],
        [es ? "Mapas mensuales para lo normal" : "Monthly maps for normal", months.length ? `${months.length}, ${es ? "desde" : "since"} ${months[0].month}` : "…", "OPERA DSWx-S1"],
        [es ? "Hoy, contra lo normal" : "Today, against normal", `${live.pct > 0 ? "+" : ""}${live.pct}%, ${fmtNum(lang, live.openHa)} ha ${es ? "de agua abierta" : "open water"}`, `NISAR ${live.pass.date}`],
        ...(ind
          ? [[es ? "ODS 6.6.1, extensión del agua" : "SDG 6.6.1, water extent", `${ind.pct > 0 ? "+" : ""}${ind.pct}% ${es ? `contra ${ind.baseMonth}` : `vs ${ind.baseMonth}`} (${fmtNum(lang, ind.nowHa)} / ${fmtNum(lang, ind.baseHa)} ha)`, es ? "NISAR contra OPERA, mismo mes" : "NISAR vs OPERA, same month"] as [string, string, string]]
          : []),
        [
          es ? "Detector de drenaje" : "Drainage detector",
          extra.flags === null ? "…" : es ? `${extra.flags} zonas marcadas en las últimas pasadas` : `${extra.flags} areas flagged on the latest passes`,
          es ? "usual mojado, seco ≥3 pasadas, más seco que su entorno" : "usually wet, dry ≥3 passes, drier than surroundings",
        ],
        [
          es ? "Señal de turbidez (ODS 6.3)" : "Turbidity signal (SDG 6.3)",
          clearDay && extra.turb ? `NDTI ${clearDay.ndti.toFixed(3)} (${clearDay.date}), ${clearDay.level}; p50 ${extra.turb.baseline.p50.toFixed(3)}, n=${extra.turb.baseline.n}` : "…",
          "Sentinel-2 L2A, NDTI",
        ],
        [
          es ? "Registro histórico" : "Historical record",
          extra.jrc ? (es ? `${extra.jrc.years} años y ${extra.jrc.months} meses con vista (1984-2021)` : `${extra.jrc.years} years and ${extra.jrc.months} months with a view (1984-2021)`) : "…",
          "JRC Global Surface Water v1.4",
        ],
        [es ? "Humedales vigilados" : "Watched wetlands", es ? `${SITES.length}, y cualquier área dibujada en las Américas` : `${SITES.length}, plus any area drawn in the Americas`, "pipeline/sites.json"],
      ]
    : [];

  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      <TopBar
        lang={lang}
        setLang={setLang}
        side="technical"
        cta={
          <a href={sitePath(flagship)} className="hidden rounded-full bg-action px-4 py-2 text-[15px] font-bold text-white hover:bg-action-deep lg:block">
            {es ? "Abrir el mapa" : "Open the map"}
          </a>
        }
      />

      <main className="w-full">
        <section className="mx-auto grid max-w-[1200px] items-center gap-12 px-5 pb-20 pt-14 md:px-8 lg:grid-cols-[1fr_1.15fr] lg:pt-20">
          <div className="settle">
            <h1 className="max-w-[15ch] text-[clamp(44px,5.6vw,80px)] font-bold leading-[0.98] tracking-[-0.035em]">
              {es ? "El agua de los humedales, medida a través de las nubes." : "Wetland water, measured through the clouds."}
            </h1>
            <p className="mt-6 max-w-[44ch] text-[20px] leading-[1.45] text-muted-foreground">
              {es
                ? "El radar NISAR de la NASA y la India ve Caño Negro cada 6 días. Town Lens convierte cada pasada en una medición comprobada contra lo normal."
                : "NASA-ISRO's NISAR radar sees Caño Negro every 6 days. Town Lens turns each pass into a checked measurement against normal."}
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <a href={sitePath(flagship)} className="inline-flex items-center gap-2 rounded-full bg-action px-6 py-3.5 text-[17px] font-bold text-white hover:bg-action-deep">
                {es ? "Abrir el mapa" : "Open the map"} <ArrowRight className="size-5" strokeWidth={2.2} />
              </a>
              <a href="/americas" className="inline-flex items-center rounded-full border-2 border-foreground px-6 py-3 text-[17px] font-bold hover:bg-foreground hover:text-white">
                {es ? "Medir otro humedal" : "Measure another wetland"}
              </a>
            </div>
          </div>

          <figure className="relative">
            <div className="relative h-[440px] overflow-hidden rounded-2xl border border-border bg-[#E9ECDF] md:h-[540px]">
              {hasWebGL() ? (
                <MapOrPicture fallback={pictureFallback}>
                  <LensMap lang={lang} mode="result" lensOn focusFlag={null} onFocusFlag={() => {}} />
                </MapOrPicture>
              ) : (
                pictureFallback
              )}
            </div>
            {live && (
              <div className="pointer-events-none absolute -bottom-6 left-4 rounded-xl border border-border bg-panel px-5 py-4 shadow-[0_20px_40px_-28px_rgba(21,32,27,0.5)] md:-left-6">
                <div className={`font-mono text-[52px] leading-none tracking-[-0.04em] ${live.pct < 0 ? "text-dry" : "text-water-ink"}`}>
                  {live.pct > 0 ? "+" : live.pct < 0 ? "−" : ""}
                  {Math.abs(live.pct)}%
                </div>
                <div className="mt-2 text-[15px] text-muted-foreground">{es ? "agua abierta vs. lo normal del mes" : "open water vs the month's normal"}</div>
                <div className="mt-0.5 font-mono text-[12px] text-faint">
                  NISAR {live.pass.date}, {fmtNum(lang, live.openHa)} + {fmtNum(lang, live.vegHa)} ha
                </div>
              </div>
            )}
          </figure>
        </section>

        {live && (
          <section id="how" className="border-t border-border bg-panel">
            <div className="mx-auto max-w-[1200px] px-5 py-20 md:px-8 md:py-28">
              <Reveal>
                <h2 className="max-w-[22ch] text-[clamp(32px,3.6vw,48px)] font-bold leading-[1.05] tracking-[-0.025em]">
                  {es ? "Cómo funciona, con los mapas de esta pasada" : "How it works, with this pass's own maps"}
                </h2>
              </Reveal>
              <div className="mt-12 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
                <Reveal><MethodMap live={live} show="today" title={es ? "La pasada de radar" : "The radar pass"} line={es ? "NISAR ve a través de las nubes y bajo las plantas. Eco oscuro: agua." : "NISAR sees through cloud and under plants. A dark echo: water."} /></Reveal>
                <Reveal delay={80}><MethodMap live={live} show="opera" title={es ? "La comprobación" : "The check"} line={es ? "El mapa OPERA de la NASA del mismo mes. Si no coinciden, no hay número." : "NASA's OPERA map for the same month. If they disagree, there's no number."} /></Reveal>
                <Reveal delay={160}><MethodMap live={live} show="normal" title={es ? "Lo normal" : "Normal"} line={es ? "Donde suele haber agua en este mes, de los mapas mensuales desde 2024." : "Where there's usually water this month, from monthly maps since 2024."} /></Reveal>
                <Reveal delay={240}><MethodMap live={live} show="both" title={es ? "El resultado" : "The result"} line={live.plain.sentence} /></Reveal>
              </div>
            </div>
          </section>
        )}

        <section id="proof" className="border-t border-border">
          <div className="mx-auto max-w-[1200px] px-5 py-20 md:px-8 md:py-28">
            <Reveal>
              <h2 className="max-w-[22ch] text-[clamp(32px,3.6vw,48px)] font-bold leading-[1.05] tracking-[-0.025em]">{es ? "Lo que se puede comprobar" : "What you can check"}</h2>
            </Reveal>
            <Reveal delay={80}>
              <table className="mt-10 w-full border-collapse text-left">
                <tbody>
                  {proof.map(([k, v, src]) => (
                    <tr key={k} className="border-t border-border align-baseline">
                      <th scope="row" className="py-4 pr-6 text-[17px] font-normal text-muted-foreground md:w-[34%]">{k}</th>
                      <td className="py-4 pr-6 text-[19px] font-bold">{v}</td>
                      <td className="hidden py-4 text-right font-mono text-[12px] text-faint md:table-cell">{src}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Reveal>
          </div>
        </section>

        <section id="data" className="border-t border-border bg-panel">
          <div className="mx-auto max-w-[1200px] px-5 py-20 md:px-8 md:py-24">
            <Reveal>
              <h2 className="max-w-[24ch] text-[clamp(32px,3.6vw,48px)] font-bold leading-[1.05] tracking-[-0.025em]">{es ? "Datos y descargas" : "Data and downloads"}</h2>
              <p className="mt-3 max-w-[60ch] text-[18px] text-muted-foreground">
                {es
                  ? "Todo lo que la página muestra sale de estos archivos, en la cuadrícula del sitio (800 × 900 celdas de unos 22 m, WGS84). Libres para usar en estudios e informes, citando las fuentes."
                  : "Everything the site shows comes from these files, on the site's grid (800 × 900 cells of about 22 m, WGS84). Free to use in studies and reports, citing the sources."}
              </p>
            </Reveal>
            <Reveal delay={80}>
              <ul className="mt-8 divide-y divide-border border-y border-border">
                {(
                  [
                    [passesUrl, "passes.json", es ? "Las 25 pasadas NISAR medidas: agua abierta y bajo vegetación, normal, F1 contra OPERA, cobertura" : "The measured NISAR passes: open water and under vegetation, normal, F1 against OPERA, coverage"],
                    ["/data/history.json", "history.json", es ? "Agua abierta mensual desde 2024 (OPERA DSWx-S1) y la normal de cada mes" : "Monthly open water since 2024 (OPERA DSWx-S1) and each month's normal"],
                    ["/data/jrc-history.json", "jrc-history.json", es ? "Agua por año y por mes 1984-2021 (JRC), con la parte vista" : "Water by year and month 1984-2021 (JRC), with the share seen"],
                    ["/data/flags.json", "flags.json", es ? "Salida del detector de posible drenaje (anillos, hectáreas, pasadas secas)" : "Possible-drainage detector output (rings, hectares, dry passes)"],
                    ["/data/turbidity.json", "turbidity.json", es ? "Señal de turbidez NDTI por día despejado, con su línea base" : "NDTI turbidity signal per clear day, with its baseline"],
                    ["/data/water-risk.geojson", "water-risk.geojson", es ? "Riesgo para el agua potable en cada casa mapeada (factores, no análisis)" : "Drinking-water risk at each mapped home (factors, not tests)"],
                    ["/data/osm-refuge.geojson", "osm-refuge.geojson", es ? "El límite del refugio usado para contar hectáreas (OpenStreetMap)" : "The refuge outline used to count hectares (OpenStreetMap)"],
                  ] as const
                ).map(([href, name, what]) => (
                  <li key={name} className="flex flex-wrap items-baseline gap-x-6 gap-y-1 py-3.5">
                    <a href={href} download={name} className="inline-flex min-w-[220px] items-center gap-2 font-mono text-[15px] font-bold text-action hover:underline">
                      <Download className="size-4" strokeWidth={2} /> {name}
                    </a>
                    <span className="flex-1 text-[16.5px] text-muted-foreground">{what}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-4 text-[15px] text-muted-foreground">
                {es ? "El código del pipeline (Python) rehace cada archivo: " : "The pipeline (Python) rebuilds every file: "}
                <span className="font-mono text-[14px]">run.py passes, history, jrc-history, flags, turbidity</span>
              </p>
            </Reveal>
          </div>
        </section>

        <section id="agencies" className="border-t border-border">
          <div className="mx-auto max-w-[1200px] px-5 py-20 md:px-8 md:py-24">
            <Reveal>
              <h2 className="max-w-[26ch] text-[clamp(32px,3.6vw,48px)] font-bold leading-[1.05] tracking-[-0.025em]">{es ? "Para municipalidades y autoridades" : "For municipalities and agencies"}</h2>
            </Reveal>
            <div className="mt-8 grid gap-4 md:grid-cols-2">
              {(
                [
                  [FileText, es ? "Un informe fechado y con fuentes" : "A dated, sourced report", es ? "Elija qué incluir (cifras, mapas, ODS 6.6.1, soluciones) y guárdelo en PDF para SINAC o el concejo." : "Pick what goes in (numbers, maps, SDG 6.6.1, solutions) and save it as a PDF for SINAC or the council.", `${sitePath(flagship)}#v=result&report=1`, es ? "Armar el informe" : "Build the report"],
                  [MapPinned, es ? "En riesgo, con soluciones" : "At risk, with solutions", es ? "Zonas que pierden su agua, cultivos lejos del agua y casas con riesgo para el agua potable, cada una con una primera solución en el mapa." : "Places losing their water, crops far from water and homes at drinking-water risk, each with a first-look solution on the map.", `${sitePath(flagship)}#v=result&t=risk`, es ? "Ver En riesgo" : "Open At risk"],
                  [TrendingDown, es ? "El futuro, con escenarios" : "The future, with scenarios", es ? "Proyección mes a mes con año seco o lluvioso y uso del agua río arriba, y las zonas que podrían secarse." : "A month-by-month projection under dry or wet years and upstream use, with the zones that could dry out.", `${sitePath(flagship)}#v=result&t=future`, es ? "Abrir El futuro" : "Open The future"],
                  [Layers, es ? "Cualquier humedal de las Américas" : "Any wetland in the Americas", es ? "Dibuje un área y mídala con NISAR, o abra uno de los 9 humedales vigilados." : "Draw an area and measure it with NISAR, or open one of the 9 watched wetlands.", "/americas", es ? "Elegir otro lugar" : "Choose another place"],
                ] as const
              ).map(([Icon, title, body, href, cta]) => (
                <Reveal key={title}>
                  <a href={href} className="group flex h-full flex-col rounded-2xl border border-border bg-panel p-6 transition-colors hover:border-foreground">
                    <Icon className="size-7 text-action" strokeWidth={1.8} />
                    <h3 className="mt-3 text-[22px] font-bold leading-tight">{title}</h3>
                    <p className="mt-2 flex-1 text-[17px] leading-snug text-muted-foreground">{body}</p>
                    <span className="mt-4 inline-flex items-center gap-1.5 text-[16px] font-bold text-action">
                      {cta} <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" strokeWidth={2.2} />
                    </span>
                  </a>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        <section id="sdg" className="border-t border-border bg-action text-white">
          <div className="mx-auto max-w-[1200px] px-5 py-20 md:px-8 md:py-24">
            <Reveal>
              <h2 className="max-w-[24ch] text-[clamp(34px,4vw,56px)] font-bold leading-[1.03] tracking-[-0.025em]">
                {es ? "El indicador 6.6.1 de la ONU, para una comunidad, cada 6 días." : "UN indicator 6.6.1, for one community, every 6 days."}
              </h2>
            </Reveal>
            {ind && (
              <Reveal delay={80}>
                <p className="mt-6 max-w-[58ch] text-[19px] leading-[1.5] text-white/85">
                  {es
                    ? `Agua abierta en Caño Negro: ${fmtNum(lang, ind.nowHa)} ha, ${ind.pct}% respecto al mismo mes de ${ind.baseMonth.slice(0, 4)} (${fmtNum(lang, ind.baseHa)} ha). También aporta a las metas 6.4 (falta de agua), 6.3 (turbidez), 6.1 (riesgo del agua potable) y 6.b (participación de la comunidad).`
                    : `Open water at Caño Negro: ${fmtNum(lang, ind.nowHa)} ha, ${ind.pct > 0 ? "+" : ""}${ind.pct}% against the same month in ${ind.baseMonth.slice(0, 4)} (${fmtNum(lang, ind.baseHa)} ha). It also serves targets 6.4 (lack of water), 6.3 (turbidity), 6.1 (drinking-water risk) and 6.b (community participation).`}
                </p>
              </Reveal>
            )}
            <Reveal delay={140}>
              <a href={sitePath(flagship)} className="mt-10 inline-flex items-center gap-2 rounded-full bg-white px-6 py-3.5 text-[17px] font-bold text-action hover:bg-[#F5F2EA]">
                {es ? "Abrir el mapa de Caño Negro" : "Open the Caño Negro map"} <ArrowRight className="size-5" strokeWidth={2.2} />
              </a>
            </Reveal>
          </div>
        </section>
      </main>

      <Footer lang={lang} setLang={setLang} waterPct={live?.pct} />
    </div>
  );
}
