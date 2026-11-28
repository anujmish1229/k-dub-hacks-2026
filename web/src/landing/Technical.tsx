// "/tech": the technical page. One headline, the product working, the method shown with its own maps,
// a sourced table of the proof, the SDG line, then into the map. Every number is read from the data.
import { Component, useEffect, useState, type ReactNode } from "react";
import { ArrowRight } from "lucide-react";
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
  const months = live?.history?.frames ?? [];
  const pictureFallback = live ? <LagoonPicture live={live} show="today" label={false} className="mx-auto !h-full !w-auto" /> : null;

  const proof: [string, string, string][] = live
    ? [
        [es ? "Pasadas de radar medidas" : "Radar passes measured", es ? `${live.passCount}, del ${live.firstDate} al ${live.pass.date}` : `${live.passCount}, ${live.firstDate} to ${live.pass.date}`, "NASA ASF DAAC, NISAR L2 GCOV"],
        [es ? "Acuerdo con NASA OPERA (F1)" : "Agreement with NASA OPERA (F1)", f1 ? `${f1[0].toFixed(2)} a ${f1[1].toFixed(2)}` : "…", es ? "OPERA DSWx-S1, ±3 días" : "OPERA DSWx-S1, ±3 days"],
        [es ? "Mapas mensuales para lo normal" : "Monthly maps for normal", months.length ? `${months.length}, ${es ? "desde" : "since"} ${months[0].month}` : "…", "OPERA DSWx-S1"],
        [es ? "Hoy, contra lo normal" : "Today, against normal", `${live.pct > 0 ? "+" : ""}${live.pct}%, ${fmtNum(lang, live.openHa)} ha ${es ? "de agua abierta" : "open water"}`, `NISAR ${live.pass.date}`],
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

      <Footer lang={lang} setLang={setLang} />
    </div>
  );
}
