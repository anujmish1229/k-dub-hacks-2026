// The procedure, after Pathfinder: first the record (the radar pass), then a short breakdown of the layers behind
// the result, one at a time (I to IV, Back and Next, nothing to answer), then the full map.
import { useEffect, useState, type ReactNode } from "react";
import { loadHistory, type History } from "../lib/frames";
import { indicator661, plain } from "../lib/plain";
import { means661, meansPass } from "../lib/meaning";
import { ForResidents } from "./ForResidents";
import { Check } from "lucide-react";
import { dataUrl, isCustom, isFlagship, site, siteSummary } from "../lib/site";
import { figures, passCode, passes, pctVsNormal, previousSameTrack, totalHa, type Pass } from "../data";
import { steps } from "../data/steps";
import { fmtDate, fmtNum, type Lang } from "../i18n";

/** A transparent 1×1 frame: shown in place of the pass result, it leaves only the map underneath (layer I). */
export const BLANK_FRAME = (() => {
  const c = document.createElement("canvas");
  c.width = c.height = 1;
  return c.toDataURL();
})();

const fmtMonthYear = (lang: Lang, ym: string) => new Date(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)) - 1, 15).toLocaleDateString(lang === "es" ? "es-CR" : "en-US", { month: "long", year: "numeric" });
const signed = (lang: Lang, n: number) => (n > 0 ? `+${fmtNum(lang, n)}` : n < 0 ? `−${fmtNum(lang, Math.abs(n))}` : "0");

// ---------------------------------------------------------------- stage 1: the pass

export function PassIntro({ lang, header, pass, onPass, onBuild, onSkip }: { lang: Lang; header: ReactNode; pass: Pass; onPass: (p: Pass) => void; onBuild: () => void; onSkip: () => void }) {
  const es = lang === "es";
  const f = figures(pass);
  const m = pass.measured;
  const idx = passes.findIndex((p) => p.id === pass.id);
  // sites without the flagship's JRC and land-cover rasters show their first and latest monthly OPERA maps
  const [months, setMonths] = useState<{ first?: string; last?: string }>({});
  const [hist, setHist] = useState<History | null>(null);
  useEffect(() => {
    loadHistory().then((h) => {
      setHist(h);
      if (h && !isFlagship()) setMonths({ first: h.frames[0]?.png, last: h.frames[h.frames.length - 1]?.png });
    });
  }, []);
  // the plain summary first (the iPhone app's sentence), then the indicator, then the layers
  const said = plain(lang, pass);
  const saidEs = plain("es", pass);
  const ind = indicator661(pass, hist);
  const lastMonthUrl = months.last ?? null;
  const firstMonthUrl = months.first ?? null;
  const rows: [string, ReactNode][] = [
    [es ? "Fuente" : "Source", "NISAR L2 GCOV, NASA ASF DAAC"],
    [es ? "Satélite" : "Satellite", es ? "NISAR (NASA e ISRO), banda L de 24 cm" : "NISAR (NASA and ISRO), 24 cm L-band"],
    [es ? "Órbita" : "Track", <span key="t" className="font-mono text-[14px]">{passCode(pass)} {es ? (pass.direction === "ascending" ? "ascendente" : "descendente") : pass.direction}</span>],
    [es ? "Tomada" : "Acquired", `${fmtDate(lang, pass.date)}, ${pass.time} UTC`],
    [
      es ? "Píxeles" : "Pixels",
      isFlagship() ? (es ? "20 m, llevados a una cuadrícula de 800 × 900" : "20 m, put on an 800 × 900 grid") : es ? "20 m, llevados a la cuadrícula del área" : "20 m, put on the area's grid",
    ],
    [es ? "Área leída" : "Area read", `${site.place}, ${fmtNum(lang, siteSummary().refugeHa)} ha`],
    [es ? "Cobertura" : "Coverage", m ? `${Math.round(m.coverage * 100)}%` : "—"],
  ];
  return (
    <div className="min-h-dvh overflow-y-auto bg-background">
      <header className="flex items-start justify-between p-6">{header}</header>
      <main className="mx-auto grid max-w-[1180px] gap-x-14 gap-y-10 px-6 pb-16 pt-4 lg:grid-cols-[420px_1fr]">
        <section>
          {/* step 0 was choosing the place; it stays one click away */}
          <p className="mb-5 flex flex-wrap items-baseline gap-x-2 text-[16px]">
            <span className="font-mono text-[12.5px] uppercase text-faint">{es ? "Lugar" : "Place"}</span>
            <span>
              {site.name}, {site.country}
            </span>
            <a href="/americas" className="italic text-muted-foreground underline underline-offset-4 hover:text-foreground">
              {es ? "Elegir otro lugar" : "Choose another place"}
            </a>
          </p>
          <h1 className="max-w-[24ch] text-[34px] italic leading-[1.12]">{said.sentence}</h1>
          {said.trend && <p className={`mt-2 text-[21px] italic leading-snug ${said.trendDir === "down" ? "text-dry" : said.trendDir === "up" ? "text-water-ink" : "text-muted-foreground"}`}>{said.trend}</p>}
          {!es && isFlagship() && (
            <p className="mt-2 text-[15px] italic leading-snug text-faint">
              In Spanish, as residents read it in the app: “{saidEs.sentence}
              {saidEs.trend ? ` ${saidEs.trend}` : ""}”
            </p>
          )}
          <ForResidents lang={lang} className="mt-4 max-w-[46ch]">
            {meansPass(lang, pass, hist)}
          </ForResidents>
          {ind && (
            <div className="mt-5 border-y border-border py-2.5">
              <div className="flex items-baseline justify-between gap-3">
                <span className="font-mono text-[12.5px] uppercase text-faint">{es ? "ODS 6.6.1" : "SDG 6.6.1"}</span>
                <span className={`font-mono text-[20px] tnum ${ind.pct < 0 ? "text-dry" : "text-water-ink"}`}>
                  {ind.pct > 0 ? "+" : ind.pct < 0 ? "−" : ""}
                  {Math.abs(ind.pct)}%
                </span>
              </div>
              <p className="mt-0.5 text-[15.5px] leading-snug text-muted-foreground">
                {es
                  ? `Extensión del agua contra la línea base de ${ind.baseMonth.slice(0, 4)}: ${fmtNum(lang, ind.nowHa)} ha de agua abierta en esta pasada, ${fmtNum(lang, ind.baseHa)} ha en ${fmtMonthYear(lang, ind.baseMonth)}.`
                  : `Water extent against the ${ind.baseMonth.slice(0, 4)} baseline: ${fmtNum(lang, ind.nowHa)} ha of open water on this pass, ${fmtNum(lang, ind.baseHa)} ha in ${fmtMonthYear(lang, ind.baseMonth)}.`}
              </p>
              <p className="mt-0.5 text-[13px] italic leading-snug text-faint">
                {es
                  ? "Indicador 6.6.1 de la ONU: cambio en la extensión de los ecosistemas de agua. Línea base: el mismo mes del primer año de mapas mensuales de NASA OPERA."
                  : "UN indicator 6.6.1: change in the extent of water-related ecosystems over time. Baseline: the same month in the first year of NASA OPERA monthly maps."}
              </p>
              <ForResidents lang={lang} className="mt-2">
                {means661(lang, ind)}
              </ForResidents>
            </div>
          )}
          <div className="mt-6 flex items-center gap-5">
            <button onClick={onBuild} className="bg-action px-5 py-2.5 text-[18px] text-white hover:bg-action-deep">
              {es ? "Ver las capas" : "See the layers"}
            </button>
            <button onClick={onSkip} className="text-[16px] italic text-muted-foreground underline underline-offset-4 hover:text-foreground">
              {es ? "Ir directo al mapa" : "Skip to the map"}
            </button>
          </div>
          <h2 className="mt-10 text-[40px] italic leading-[0.95] tracking-[-0.01em]">{es ? "La pasada" : "The pass"}</h2>
          <p className="mt-3 max-w-[380px] text-[18px] leading-snug text-muted-foreground">
            {es ? `Una pasada del radar sobre ${site.name}. Cada paso que sigue se construye a partir de este registro.` : `One radar pass over ${site.name}. Every step that follows is built from this record.`}
          </p>
          <dl className="mt-8 grid grid-cols-[104px_1fr] gap-x-4 gap-y-1.5 text-[16px]">
            {rows.map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="italic text-muted-foreground">{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-4 break-all font-mono text-[11px] leading-relaxed text-faint">{pass.id}</p>
        </section>

        <section>
          <div className="grid grid-cols-3 gap-3">
            {(
              [
                [es ? "Esta pasada" : "This pass", f.overlay, es ? "agua abierta y bajo vegetación" : "open water and under vegetation"],
                ...(isFlagship()
                  ? ([
                      [es ? "Historia" : "History", dataUrl("jrc-occurrence.png"), "JRC 1984–2021"],
                      [es ? "Cobertura" : "Land cover", dataUrl("landcover.png"), "ESA WorldCover 2021"],
                    ] as const)
                  : ([
                      [es ? "Último mes" : "Latest month", lastMonthUrl, "NASA OPERA DSWx-S1"],
                      [es ? "Primer mes" : "First month", firstMonthUrl, "NASA OPERA DSWx-S1"],
                    ] as const)),
              ] as const
            ).map(([label, src, sub]) => (
              <figure key={label}>
                <figcaption className="mb-1.5 text-[16px] italic">{label}</figcaption>
                <div className="relative aspect-[8/9] overflow-hidden border border-border bg-[#E6EBDA]">
                  {/* zoomed on the lagoon (41% across, 49% down the refuge grid), where the change happens */}
                  {src ? <img src={src} alt="" className="absolute inset-0 size-full object-contain [image-rendering:pixelated]" style={{ transform: "scale(2.1)", transformOrigin: "41% 49%" }} /> : null}
                  {/* hairline crosshair on the lagoon, like Pathfinder's slice lines */}
                  <span className="absolute inset-y-0 left-[41%] w-px bg-black/10" aria-hidden />
                  <span className="absolute inset-x-0 top-[49%] h-px bg-black/10" aria-hidden />
                </div>
                <p className="mt-1 font-mono text-[10.5px] leading-snug text-faint">{sub}</p>
              </figure>
            ))}
          </div>
          <label className="mt-4 block">
            <span className="flex items-baseline justify-between text-[15.5px]">
              <span className="italic text-muted-foreground">{es ? "Pasada" : "Pass"}</span>
              <span className="font-mono text-[12.5px] tnum">
                {idx + 1} / {passes.length}, {fmtDate(lang, pass.date)}
              </span>
            </span>
            <input type="range" min={0} max={passes.length - 1} value={idx} onChange={(e) => onPass(passes[Number(e.target.value)])} className="tl-range mt-1.5 w-full" aria-label={es ? "Pasada" : "Pass"} />
          </label>
          <div className="mt-6 grid grid-cols-3 border-y border-border text-center">
            {(
              [
                [`${fmtNum(lang, f.openWaterHa)} ha`, es ? "agua abierta" : "open water"],
                [`${fmtNum(lang, f.vegWaterHa)} ha`, es ? "bajo vegetación" : "under vegetation"],
                [`${pctVsNormal(pass) > 0 ? "+" : pctVsNormal(pass) < 0 ? "−" : ""}${Math.abs(pctVsNormal(pass))}%`, es ? "respecto a lo normal" : "against normal"],
              ] as const
            ).map(([v, k], i) => (
              <div key={k} className={`py-3 ${i ? "border-l border-border" : ""}`}>
                <div className={`font-mono text-[17px] tnum ${i === 2 && pctVsNormal(pass) < 0 ? "text-dry" : ""}`}>{v}</div>
                <div className="text-[14px] italic text-muted-foreground">{k}</div>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}

// ---------------------------------------------------------------- stage 2: the layers, I to IV

type Swatch = { label: string; style: string };
const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII"];

function legend(lang: Lang, i: number): Swatch[] {
  const es = lang === "es";
  const water = "bg-water";
  const veg = "bg-[repeating-linear-gradient(135deg,#6FA3D9_0_2px,transparent_2px_4px)]";
  const dry = "bg-[repeating-linear-gradient(45deg,#B4532A_0_2px,transparent_2px_4px)]";
  const boundary = isFlagship() ? (es ? "Límite del refugio" : "Refuge boundary") : isCustom() ? (es ? "Su contorno" : "Your outline") : es ? "Límite del sitio" : "Site boundary";
  return (
    [
      [
        { label: boundary, style: "border border-dashed border-foreground" },
        ...(isCustom() ? [] : [{ label: es ? "Ríos" : "Rivers", style: "h-[2px] self-center bg-water" }]),
      ],
      [
        { label: es ? "Agua abierta" : "Open water", style: water },
        { label: es ? "Agua bajo vegetación" : "Water under vegetation", style: veg },
      ],
      [
        { label: es ? "Agua nueva" : "New water", style: water },
        { label: es ? "Agua perdida" : "Water lost", style: dry },
      ],
      // the flagship's own history image runs dark to bright blue; elsewhere the JRC tiles run pink (some years) to blue (most)
      isFlagship()
        ? [{ label: es ? "Azul más brillante = agua más años (1984–2021)" : "Brighter blue = water in more years (1984–2021)", style: "bg-gradient-to-r from-[#0b2a46] to-water" }]
        : [{ label: es ? "Rosa = algunos años; azul = casi todos (1984–2021)" : "Pink = some years; blue = most years (1984–2021)", style: "bg-gradient-to-r from-[#d1457f] to-[#3d4bff]" }],
    ] as Swatch[][]
  )[i];
}

export function stepStats(lang: Lang, i: number, pass: Pass, change: { gainedHa: number; lostHa: number } | null): [string, string, string?][] {
  const es = lang === "es";
  const f = figures(pass);
  const m = pass.measured;
  const prev = previousSameTrack(pass);
  const n = (v: number) => fmtNum(lang, v);
  const pct = pctVsNormal(pass);
  switch (i) {
    case 0:
      return [
        [es ? "Área" : "Area", `${n(siteSummary().refugeHa)} ha`],
        [es ? "Con agua alguna vez" : "Ever wet", `${n(siteSummary().everWetHa)} ha`, siteSummary().everWetSpan],
        [es ? "Altura del suelo" : "Ground height", `${siteSummary().elevation.minM}–${siteSummary().elevation.maxM} m`],
      ];
    case 1:
      return [
        [es ? "Pasada" : "Pass", `${fmtDate(lang, pass.date)}, ${passCode(pass)}`],
        [es ? "Agua abierta" : "Open water", `${n(f.openWaterHa)} ha`],
        [es ? "Bajo vegetación" : "Under vegetation", `${n(f.vegWaterHa)} ha`],
        [es ? "Cobertura" : "Coverage", m ? `${Math.round(m.coverage * 100)}%` : "—"],
        [es ? "Acuerdo con OPERA" : "Agreement with OPERA", f.f1 !== null ? `F1 ${f.f1.toFixed(2)}` : es ? "sin mapa útil en ±3 días" : "no usable map within 3 days"],
      ];
    case 2:
      return prev
        ? [
            [es ? "Pasada anterior" : "Previous pass", `${fmtDate(lang, prev.date)}, ${passCode(prev)}`],
            [es ? "Cambio total" : "Total change", `${signed(lang, totalHa(pass) - totalHa(prev))} ha`],
            ...(change
              ? ([
                  [es ? "Agua nueva" : "New water", `${n(change.gainedHa)} ha`],
                  [es ? "Agua perdida" : "Water lost", `${n(change.lostHa)} ha`],
                ] as [string, string][])
              : []),
          ]
        : [[es ? "Pasada anterior" : "Previous pass", es ? "ninguna en esta órbita" : "none on this track"]];
    default:
      return [
        [es ? "Respecto a lo normal" : "Against normal", `${pct > 0 ? "+" : pct < 0 ? "−" : ""}${Math.abs(pct)}%`],
        [es ? "Rango normal del mes" : "Normal range for the month", `${n(f.normalLowHa)}–${n(f.normalHighHa)} ha`],
        ...(m?.normal ? ([[es ? "Fechas OPERA" : "OPERA dates", `${m.normal.dates}`]] as [string, string][]) : []),
      ];
  }
}

/** The layer list beside the map (desktop). Every layer can be opened in any order; the map is always one click away. */
export function BuildRail({ lang, header, step, seen, onStep, onBackToPass, onOpen }: { lang: Lang; header: ReactNode; step: number; seen: Set<number>; onStep: (i: number) => void; onBackToPass: () => void; onOpen: () => void }) {
  const es = lang === "es";
  return (
    <aside className="pointer-events-auto flex w-[340px] flex-col border border-border bg-panel" aria-label={es ? "Las capas" : "The layers"}>
      <div className="border-b border-border px-4 py-3">
        {header}
        <button onClick={onBackToPass} className="mt-2 text-[14px] italic text-muted-foreground underline underline-offset-4 hover:text-foreground">
          {es ? "Volver a la pasada" : "Back to the pass"}
        </button>
      </div>
      <div className="px-4 pt-3 font-mono text-[12.5px] uppercase text-faint">{es ? "Las capas" : "The layers"}</div>
      <ol className="py-1.5">
        {steps.map((s, i) => (
          <li key={s.numeral}>
            <button
              onClick={() => onStep(i)}
              aria-current={i === step ? "step" : undefined}
              className={`flex w-full items-baseline gap-3 border-l-2 px-4 py-[5px] text-left transition-colors ${i === step ? "border-foreground bg-secondary" : "border-transparent hover:bg-panel-2"}`}
            >
              <span className={`w-8 text-[15px] italic ${i === step || seen.has(i) ? "text-muted-foreground" : "text-faint"}`}>{s.numeral}</span>
              <span className={`flex-1 text-[17px] ${i === step ? "text-foreground" : seen.has(i) ? "text-foreground/85" : "text-muted-foreground"}`}>{s.title[lang]}</span>
              {seen.has(i) && i !== step && <Check className="size-3.5 text-muted-foreground" strokeWidth={1.6} aria-label={es ? "visto" : "seen"} />}
            </button>
          </li>
        ))}
      </ol>
      <div className="px-4 pb-3">
        <button onClick={onOpen} className="w-full bg-action py-2.5 text-[17px] text-white hover:bg-action-deep">
          {es ? "Abrir el mapa" : "Open the map"}
        </button>
      </div>
      <ul className="space-y-1.5 border-t border-border px-4 py-3">
        {legend(lang, step).map((l) => (
          <li key={l.label} className="flex items-center gap-2.5 text-[14.5px]">
            <span className={`h-3 w-3 shrink-0 ${l.style}`} aria-hidden />
            {l.label}
          </li>
        ))}
      </ul>
    </aside>
  );
}

/** The layers' wording for the current site: layer I describes what only the flagship has. */
function stepFor(i: number) {
  const s = steps[i];
  if (isFlagship()) return s;
  if (i === 3) return { ...s, check: { es: "Rosa = agua solo algunos años; azul = agua casi todos los años.", en: "Pink = water only some years; blue = water most years." } };
  if (i !== 0) return s;
  if (isCustom())
    return {
      ...s,
      method: { es: "El contorno que usted dibujó, sobre una foto satelital.", en: "The outline you drew, on a satellite photo." },
      check: { es: "Dónde suele estar el agua dentro del contorno.", en: "Where the water usually sits inside the outline." },
    };
  return {
    ...s,
    method: { es: "Contorno del sitio, lagos y ríos de OpenStreetMap sobre una foto satelital.", en: "Site outline, lakes and rivers from OpenStreetMap on a satellite photo." },
    check: { es: "Dónde suele estar el agua: los lagos y ríos principales.", en: "Where the water usually sits: the main lakes and rivers." },
  };
}

/** One layer: what it is, how far to trust it, what to look for, and its numbers for this pass. */
export function BuildCard({
  lang,
  pass,
  step,
  change,
  onBack,
  onNext,
  compact,
}: {
  lang: Lang;
  pass: Pass;
  step: number;
  change: { gainedHa: number; lostHa: number } | null;
  onBack: () => void;
  /** the next layer, or the map after the last one */
  onNext: () => void;
  compact?: boolean;
}) {
  const es = lang === "es";
  const s = stepFor(step);
  const stats = stepStats(lang, step, pass, change);
  const last = step === steps.length - 1;
  return (
    <section className={compact ? "" : "pointer-events-auto w-[390px] border border-border bg-panel"} aria-label={s.title[lang]}>
      <div className="px-5 pt-4">
        <div className="font-mono text-[11.5px] uppercase text-faint">
          {es ? "Capa" : "Layer"} {s.numeral} {es ? "de" : "of"} {ROMAN[steps.length - 1]}
        </div>
        <h2 key={step} className="settle mt-0.5 text-[30px] italic leading-tight">
          {s.title[lang]}
        </h2>
      </div>
      <dl key={`d${step}`} className="settle grid grid-cols-[96px_1fr] gap-x-3 gap-y-2 px-5 py-3 text-[15.5px] leading-snug">
        <dt className="italic text-muted-foreground">{es ? "Qué es" : "What it is"}</dt>
        <dd>{s.method[lang]}</dd>
        <dt className="italic text-muted-foreground">{es ? "Fiabilidad" : "Reliability"}</dt>
        <dd>{s.reliability[lang]}</dd>
        <dt className="italic text-muted-foreground">{es ? "Fíjese en" : "Look for"}</dt>
        <dd>{s.check[lang]}</dd>
      </dl>
      <div className="border-t border-border px-5 py-2.5">
        {stats.map(([k, v, sub]) => (
          <div key={k} className="flex items-baseline justify-between gap-3 py-px text-[15.5px]">
            <span className="italic text-muted-foreground">
              {k}
              {sub && <span className="ml-1.5 text-[13px] text-faint">{sub}</span>}
            </span>
            <span className="text-right font-mono text-[13px] tnum">{v}</span>
          </div>
        ))}
      </div>
      <div className="flex justify-end gap-2 border-t border-border px-5 py-3">
        <button onClick={onBack} disabled={step === 0} className="border border-border-strong px-4 py-1.5 text-[16px] hover:bg-secondary disabled:opacity-40">
          {es ? "Atrás" : "Back"}
        </button>
        <button onClick={onNext} className="bg-action px-4 py-1.5 text-[16px] text-white hover:bg-action-deep">
          {last ? (es ? "Abrir el mapa" : "Open the map") : es ? "Siguiente" : "Next"}
        </button>
      </div>
    </section>
  );
}

/** Phone: the layers as one ruled row of numerals, seen ones marked. */
export function StepRow({ lang, step, seen, onStep }: { lang: Lang; step: number; seen: Set<number>; onStep: (i: number) => void }) {
  return (
    <ol className="flex border-b border-border" aria-label={lang === "es" ? "Capas" : "Layers"}>
      {steps.map((s, i) => (
        <li key={s.numeral} className="flex-1">
          <button
            onClick={() => onStep(i)}
            aria-current={i === step ? "step" : undefined}
            className={`relative w-full py-2 text-[15px] italic ${i === step ? "bg-action text-white" : seen.has(i) ? "text-foreground" : "text-faint"}`}
          >
            {s.numeral}
            {seen.has(i) && i !== step && <span className="absolute right-1 top-1 size-1 bg-muted-foreground" aria-hidden />}
          </button>
        </li>
      ))}
    </ol>
  );
}

export function BuildLegend({ lang, step }: { lang: Lang; step: number }) {
  return (
    <ul className="space-y-1.5 px-5 py-3">
      {legend(lang, step).map((l) => (
        <li key={l.label} className="flex items-center gap-2.5 text-[14.5px]">
          <span className={`h-3 w-3 shrink-0 ${l.style}`} aria-hidden />
          {l.label}
        </li>
      ))}
    </ul>
  );
}
