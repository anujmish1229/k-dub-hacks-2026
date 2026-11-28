// "/tech": the technical page, in the website's dark instrument look. One headline, the product working, four steps,
// the proof, the SDG line, then into the map. Every number is read from the data, not written in.
import { Component, useEffect, useState, type ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { Mark, Segmented } from "../App";
import { LensMap } from "../map/LensMap";
import { SITES, sitePath } from "../lib/site";
import { fmtNum, initialLang, saveLang, type Lang } from "../i18n";
import { LagoonPicture, Reveal, SideSwitch, f1Range, useLive } from "./shared";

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

function Step({ n, title, line }: { n: string; title: string; line: string }) {
  return (
    <div className="border-t border-border pt-5">
      <div className="font-mono text-[12px] text-faint">{n}</div>
      <h3 className="mt-3 text-[26px] italic leading-tight">{title}</h3>
      <p className="mt-2 max-w-[34ch] text-[17px] leading-snug text-muted-foreground">{line}</p>
    </div>
  );
}

function Proof({ value, line }: { value: string; line: string }) {
  return (
    <div className="border-t border-border pt-4">
      <div className="text-[clamp(44px,5vw,68px)] leading-[0.9] tracking-[-0.03em] lnum">{value}</div>
      <p className="mt-3 max-w-[24ch] text-[16px] leading-snug text-muted-foreground">{line}</p>
    </div>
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
  const months = live?.history?.frames.length ?? 0;

  return (
    <div className="min-h-dvh bg-black text-foreground">
      <header className="sticky top-0 z-20 border-b border-border bg-black/90 backdrop-blur-sm">
        <div className="mx-auto flex max-w-[1240px] items-center justify-between gap-4 px-6 py-3 md:px-10">
          <Mark lang={lang} sub="" />
          <nav className="hidden items-center gap-7 text-[16px] text-muted-foreground xl:flex" aria-label={es ? "Secciones" : "Sections"}>
            <a href="#how" className="hover:text-foreground">{es ? "Cómo funciona" : "How it works"}</a>
            <a href="#proof" className="hover:text-foreground">{es ? "La prueba" : "Proof"}</a>
            <a href="#sdg" className="hover:text-foreground">{es ? "ODS 6" : "SDG 6"}</a>
          </nav>
          <div className="flex items-center gap-2.5">
            <SideSwitch lang={lang} value="technical" tone="dark" />
            <div className="hidden sm:block">
              <Segmented items={[{ id: "es" as const, label: "ES" }, { id: "en" as const, label: "EN" }]} value={lang} onChange={setLang} label={es ? "Idioma" : "Language"} />
            </div>
            <a href={sitePath(flagship)} className="hidden bg-foreground px-4 py-1.5 text-[16px] text-black hover:bg-white lg:block">
              {es ? "Abrir el mapa" : "Open the map"}
            </a>
          </div>
        </div>
      </header>

      <main>
        <section className="mx-auto grid max-w-[1240px] items-center gap-12 px-6 pb-20 pt-14 md:px-10 lg:grid-cols-[1fr_1.15fr] lg:pt-20">
          <div className="settle">
            <h1 className="max-w-[14ch] text-[clamp(46px,6vw,86px)] italic leading-[0.98] tracking-[-0.02em]">
              {es ? "El agua de los humedales, medida a través de las nubes." : "Wetland water, measured through the clouds."}
            </h1>
            <p className="mt-6 max-w-[44ch] text-[20px] leading-[1.45] text-muted-foreground">
              {es
                ? "El radar NISAR de la NASA y la India ve Caño Negro cada 6 días. Town Lens convierte cada pasada en una medición comprobada contra lo normal."
                : "NASA-ISRO's NISAR radar sees Caño Negro every 6 days. Town Lens turns each pass into a checked measurement against normal."}
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <a href={sitePath(flagship)} className="flex items-center gap-2 bg-foreground px-6 py-3.5 text-[18px] text-black hover:bg-white">
                {es ? "Abrir el mapa" : "Open the map"} <ArrowRight className="size-4" strokeWidth={1.6} />
              </a>
              <a href="/americas" className="border border-border-strong px-6 py-3.5 text-[18px] hover:bg-secondary">
                {es ? "Medir otro humedal" : "Measure another wetland"}
              </a>
            </div>
          </div>

          {/* the product, working: the live lens over the newest pass, with its record */}
          <figure className="relative">
            <div className="relative h-[440px] overflow-hidden border border-border md:h-[540px]">
              {hasWebGL() ? (
                <MapOrPicture fallback={live ? <LagoonPicture live={live} tone="dark" label={false} className="h-full !w-auto mx-auto" /> : null}>
                  <LensMap lang={lang} mode="result" lensOn focusFlag={null} onFocusFlag={() => {}} />
                </MapOrPicture>
              ) : live ? (
                <LagoonPicture live={live} tone="dark" label={false} className="mx-auto h-full !w-auto" />
              ) : null}
            </div>
            {live && (
              <div className="pointer-events-none absolute -bottom-6 left-4 border border-border bg-panel px-5 py-4 md:-left-8">
                <div className="flex items-baseline gap-3">
                  <span className={`text-[64px] leading-[0.86] tracking-[-0.03em] lnum ${live.pct < 0 ? "text-dry" : "text-water-ink"}`}>
                    {live.pct > 0 ? "+" : live.pct < 0 ? "−" : ""}
                    {Math.abs(live.pct)}%
                  </span>
                </div>
                <div className="mt-2 text-[15px] text-muted-foreground">{es ? "agua abierta vs. lo normal del mes" : "open water vs the month's normal"}</div>
                <div className="mt-1 font-mono text-[11px] text-faint">
                  NISAR {live.pass.date}, {fmtNum(lang, live.openHa)} + {fmtNum(lang, live.vegHa)} ha
                </div>
              </div>
            )}
          </figure>
        </section>

        <section id="how" className="mx-auto max-w-[1240px] px-6 py-20 md:px-10 md:py-28">
          <Reveal>
            <h2 className="max-w-[20ch] text-[clamp(32px,3.6vw,48px)] italic leading-[1.05]">{es ? "Cómo funciona" : "How it works"}</h2>
          </Reveal>
          <div className="mt-10 grid gap-8 md:grid-cols-2 lg:grid-cols-4">
            {[
              { t: es ? "Una pasada de radar" : "A radar pass", l: es ? "NISAR envía su propia señal en banda L: ve de noche, a través de las nubes y bajo las plantas." : "NISAR sends its own L-band signal: it sees at night, through cloud and under plants." },
              { t: es ? "Agua, clasificada" : "Water, classified", l: es ? "Eco oscuro: agua abierta. Eco brillante de tallos y troncos: agua bajo vegetación." : "Dark echo: open water. Bright echo off stems and trunks: water under vegetation." },
              { t: es ? "Comprobada" : "Checked", l: es ? "Cada pasada se compara con los mapas OPERA de la NASA. Si no coinciden, no mostramos número." : "Every pass is compared with NASA's OPERA maps. If they disagree, we show no number." },
              { t: es ? "Contra lo normal" : "Against normal", l: es ? "Lo normal de cada mes sale de los mapas mensuales desde 2024. El resultado, en palabras sencillas." : "Each month's normal comes from monthly maps since 2024. The result, in plain words." },
            ].map((s, i) => (
              <Reveal key={i} delay={i * 80}>
                <Step n={`0${i + 1}`} title={s.t} line={s.l} />
              </Reveal>
            ))}
          </div>
        </section>

        <section id="proof" className="border-t border-border">
          <div className="mx-auto grid max-w-[1240px] gap-10 px-6 py-20 md:grid-cols-2 md:px-10 md:py-28 lg:grid-cols-4">
            <Reveal><Proof value={fmtNum(lang, live?.passCount ?? 0)} line={es ? `pasadas de radar medidas desde el ${live?.firstDate ?? ""}` : `radar passes measured since ${live?.firstDate ?? ""}`} /></Reveal>
            <Reveal delay={80}><Proof value={f1 ? `${f1[0].toFixed(2)}–${f1[1].toFixed(2)}` : "…"} line={es ? "acuerdo con NASA OPERA (F1) en las pasadas comprobadas" : "agreement with NASA OPERA (F1) on the checked passes"} /></Reveal>
            <Reveal delay={160}><Proof value={fmtNum(lang, months)} line={es ? "mapas mensuales desde 2024 para saber qué es normal" : "monthly maps since 2024 to know what's normal"} /></Reveal>
            <Reveal delay={240}><Proof value={fmtNum(lang, SITES.length)} line={es ? "humedales vigilados en las Américas, y cualquier área que dibuje" : "watched wetlands across the Americas, plus any area you draw"} /></Reveal>
          </div>
        </section>

        <section id="sdg" className="border-t border-border">
          <div className="mx-auto max-w-[1240px] px-6 py-20 md:px-10 md:py-28">
            <Reveal>
              <h2 className="max-w-[22ch] text-[clamp(36px,4.4vw,62px)] italic leading-[1.02]">
                {es ? "El indicador 6.6.1 de la ONU, para una comunidad, cada 6 días." : "UN indicator 6.6.1, for one community, every 6 days."}
              </h2>
            </Reveal>
            {ind && (
              <Reveal delay={80}>
                <p className="mt-6 max-w-[56ch] text-[19px] leading-[1.45] text-muted-foreground">
                  {es
                    ? `Agua abierta en Caño Negro: ${fmtNum(lang, ind.nowHa)} ha, ${ind.pct}% respecto al mismo mes de ${ind.baseMonth.slice(0, 4)} (${fmtNum(lang, ind.baseHa)} ha).`
                    : `Open water at Caño Negro: ${fmtNum(lang, ind.nowHa)} ha, ${ind.pct > 0 ? "+" : ""}${ind.pct}% against the same month in ${ind.baseMonth.slice(0, 4)} (${fmtNum(lang, ind.baseHa)} ha).`}
                </p>
              </Reveal>
            )}
            <Reveal delay={140}>
              <ul className="mt-10 grid gap-x-8 gap-y-5 border-t border-border pt-6 sm:grid-cols-2 lg:grid-cols-5">
                {[
                  ["6.6", es ? "Proteger los humedales" : "Protect wetlands"],
                  ["6.4", es ? "Falta de agua, medida" : "Lack of water, measured"],
                  ["6.3", es ? "Señal de turbidez" : "Turbidity signal"],
                  ["6.1", es ? "Riesgo del agua potable" : "Drinking-water risk"],
                  ["6.b", es ? "La comunidad participa" : "Communities take part"],
                ].map(([t, l]) => (
                  <li key={t}>
                    <div className="font-mono text-[13px] text-water-ink">{t}</div>
                    <div className="mt-1 text-[18px]">{l}</div>
                  </li>
                ))}
              </ul>
            </Reveal>
          </div>
        </section>

        <section className="border-t border-border">
          <div className="mx-auto flex max-w-[1240px] flex-col items-start gap-8 px-6 py-20 md:flex-row md:items-end md:justify-between md:px-10 md:py-28">
            <Reveal>
              <h2 className="max-w-[16ch] text-[clamp(40px,5vw,72px)] italic leading-none">{es ? "Véalo funcionar." : "See it work."}</h2>
            </Reveal>
            <Reveal delay={80}>
              <a href={sitePath(flagship)} className="flex items-center gap-2 bg-foreground px-6 py-3.5 text-[18px] text-black hover:bg-white">
                {es ? "Abrir el mapa de Caño Negro" : "Open the Caño Negro map"} <ArrowRight className="size-4" strokeWidth={1.6} />
              </a>
            </Reveal>
          </div>
        </section>
      </main>

      <footer className="border-t border-border">
        <div className="mx-auto max-w-[1240px] px-6 py-6 text-[14px] text-faint md:px-10">
          {es ? "Datos abiertos: NASA-ISRO NISAR, NASA OPERA, JRC Global Surface Water, ESA WorldCover, FABDEM, Sentinel-2, OpenStreetMap. Guía de planificación; el radar no mide la profundidad." : "Open data: NASA-ISRO NISAR, NASA OPERA, JRC Global Surface Water, ESA WorldCover, FABDEM, Sentinel-2, OpenStreetMap. Planning aid only; radar doesn't measure depth."}
        </div>
      </footer>
    </div>
  );
}
