// "For municipalities and agencies": the four tools as an index. Large names on the left; the one you point at (or
// tap) opens its line and its link, and the right side shows that tool's own output, drawn from today's data: the
// report as a printed page, the at-risk view as today against normal, the future as the record and its outlook, and
// the Americas as the list of wetlands it already watches.
import { useState, type ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { SITES, sitePath } from "../lib/site";
import { fmtNum, type Lang } from "../i18n";
import { LagoonPicture, type Live } from "./shared";

type Tool = { id: string; title: string; body: string; href: string; cta: string; preview: ReactNode };

export default function Tools({ lang, live }: { lang: Lang; live: Live | null }) {
  const es = lang === "es";
  const flagship = SITES.find((x) => x.flagship)!;
  const map = sitePath(flagship);
  const tools: Tool[] = [
    {
      id: "report",
      title: es ? "Un informe fechado" : "A dated report",
      body: es ? "Elija qué incluir (cifras, mapas, ODS 6.6.1, soluciones) y guárdelo en PDF para SINAC o el concejo." : "Pick what goes in (numbers, maps, SDG 6.6.1, solutions) and save it as a PDF for SINAC or the council.",
      href: `${map}#v=result&report=1`,
      cta: es ? "Armar el informe" : "Build the report",
      preview: <ReportSheet lang={lang} live={live} />,
    },
    {
      id: "risk",
      title: es ? "Lo que está en riesgo" : "What's at risk",
      body: es ? "Zonas que pierden su agua, cultivos lejos del agua y casas con riesgo para el agua potable, cada una con una primera solución en el mapa." : "Places losing their water, crops far from water and homes at drinking-water risk, each with a first-look solution on the map.",
      href: `${map}#v=result&t=risk`,
      cta: es ? "Ver En riesgo" : "Open At risk",
      preview: <RiskView lang={lang} live={live} />,
    },
    {
      id: "future",
      title: es ? "Los próximos meses" : "The months ahead",
      body: es ? "Proyección mes a mes con año seco o lluvioso y uso del agua río arriba, y las zonas que podrían secarse." : "A month-by-month projection under dry or wet years and upstream use, with the zones that could dry out.",
      href: `${map}#v=result&t=future`,
      cta: es ? "Abrir El futuro" : "Open The future",
      preview: <FutureChart lang={lang} live={live} />,
    },
    {
      id: "americas",
      title: es ? "Cualquier humedal" : "Any wetland",
      body: es ? `Dibuje un área en las Américas y mídala con NISAR, o abra uno de los ${SITES.length} humedales vigilados.` : `Draw an area in the Americas and measure it with NISAR, or open one of the ${SITES.length} watched wetlands.`,
      href: "/americas",
      cta: es ? "Elegir otro lugar" : "Choose another place",
      preview: <WetlandList lang={lang} />,
    },
  ];
  const [on, setOn] = useState(tools[0].id);
  const cur = tools.find((t) => t.id === on)!;

  return (
    <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:gap-16">
      <ol className="space-y-1">
        {tools.map((t) => {
          const active = t.id === on;
          return (
            <li key={t.id} onMouseEnter={() => setOn(t.id)}>
              <button
                onClick={() => setOn(t.id)}
                onFocus={() => setOn(t.id)}
                aria-expanded={active}
                className={`block w-full py-2 text-left text-[clamp(28px,3.2vw,44px)] font-bold leading-[1.05] tracking-[-0.025em] transition-colors duration-300 ${active ? "text-foreground" : "text-foreground/25 hover:text-foreground/60"}`}
              >
                {t.title}
              </button>
              <div className={`grid transition-[grid-template-rows,opacity] duration-500 ease-[cubic-bezier(0.33,1,0.68,1)] ${active ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}>
                <div className="overflow-hidden">
                  <p className="max-w-[46ch] pb-1 pt-1 text-[18px] leading-snug text-muted-foreground">{t.body}</p>
                  <a href={t.href} tabIndex={active ? 0 : -1} className="group mb-4 mt-3 inline-flex min-h-[44px] items-center gap-2 rounded-full bg-action px-5 text-[16px] font-bold text-white hover:bg-action-deep">
                    {t.cta}
                    <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" strokeWidth={2.2} />
                  </a>
                  {/* phones: the preview sits under the open tool */}
                  <div className="mb-6 lg:hidden">{t.preview}</div>
                </div>
              </div>
            </li>
          );
        })}
      </ol>
      <div className="hidden lg:block">
        <div key={cur.id} className="settle sticky top-28">
          {cur.preview}
        </div>
      </div>
    </div>
  );
}

const sign = (n: number) => (n > 0 ? "+" : n < 0 ? "−" : "");

/** the report, as the printed page it becomes */
function ReportSheet({ lang, live }: { lang: Lang; live: Live | null }) {
  const es = lang === "es";
  return (
    <div className="relative mx-auto max-w-[460px] py-4">
      {/* a second sheet underneath, so it reads as a document */}
      <div className="absolute inset-x-6 bottom-1 top-7 rotate-[3deg] rounded-md border border-border bg-panel-2" aria-hidden />
      <div className="relative -rotate-[1.5deg] rounded-md border border-border bg-white p-6 shadow-[0_30px_60px_-35px_rgba(21,32,27,0.55)]">
        <div className="flex items-baseline justify-between border-b-2 border-foreground pb-2">
          <span className="text-[17px] font-bold">Town Lens</span>
          <span className="font-mono text-[11px] text-faint">{live ? `NISAR ${live.pass.date}` : ""}</span>
        </div>
        <p className="mt-3 text-[20px] font-bold leading-tight">{es ? "Refugio Caño Negro: el agua de este mes" : "Caño Negro refuge: this month's water"}</p>
        <div className="mt-4 grid grid-cols-[1fr_1.1fr] gap-4">
          <div className="overflow-hidden rounded border border-border">{live && <LagoonPicture live={live} label={false} />}</div>
          <dl className="space-y-2.5 text-[13px]">
            {live && (
              <>
                <div>
                  <dt className="text-muted-foreground">{es ? "Agua abierta" : "Open water"}</dt>
                  <dd className="font-mono text-[18px]">{fmtNum(lang, live.openHa)} ha</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">{es ? "Contra lo normal" : "Against normal"}</dt>
                  <dd className={`font-mono text-[18px] ${live.pct < 0 ? "text-dry" : "text-water-ink"}`}>
                    {sign(live.pct)}
                    {Math.abs(live.pct)}%
                  </dd>
                </div>
                {live.indicator && (
                  <div>
                    <dt className="text-muted-foreground">{es ? "ODS 6.6.1" : "SDG 6.6.1"}</dt>
                    <dd className="font-mono text-[18px]">
                      {sign(live.indicator.pct)}
                      {Math.abs(live.indicator.pct)}%
                    </dd>
                  </div>
                )}
              </>
            )}
          </dl>
        </div>
        <p className="mt-4 text-[12.5px] leading-snug text-muted-foreground">{live?.plain.sentence}</p>
        <p className="mt-3 border-t border-border pt-2 font-mono text-[10px] text-faint">NASA ASF DAAC NISAR L2 GCOV, NASA OPERA DSWx-S1, JRC GSW v1.4</p>
      </div>
    </div>
  );
}

/** what's missing this month: today's water over the month's usual */
function RiskView({ lang, live }: { lang: Lang; live: Live | null }) {
  const es = lang === "es";
  return (
    <figure className="mx-auto max-w-[480px]">
      <div className="overflow-hidden rounded-[28px] bg-[#E9ECDF] p-3">{live && <LagoonPicture live={live} show="both" className="rounded-[20px]" />}</div>
      <figcaption className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-[15px]">
        <span className="inline-flex items-center gap-2">
          <span className="size-3.5 bg-water" aria-hidden />
          {es ? "Agua hoy" : "Water today"}
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="size-3.5 bg-[#A9C6E6]" aria-hidden />
          {es ? "Agua que falta este mes" : "Water missing this month"}
        </span>
      </figcaption>
    </figure>
  );
}

/** the monthly record since 2024, the usual range, and the outlook (past seasons, not a forecast) */
function FutureChart({ lang, live }: { lang: Lang; live: Live | null }) {
  const es = lang === "es";
  const frames = live?.history?.frames ?? [];
  const normal = live?.history?.normal ?? {};
  const out = live?.outlook?.months ?? [];
  if (!frames.length) return <div className="aspect-[4/3] rounded-2xl bg-secondary" />;
  const W = 520;
  const H = 340;
  const P = { l: 44, r: 12, t: 16, b: 34 };
  const n = frames.length + out.length;
  const maxHa = Math.max(...frames.map((f) => f.openWaterHa), ...out.map((o) => o.highHa), ...Object.values(normal).map((m) => m.highHa)) * 1.08;
  const x = (i: number) => P.l + (i / Math.max(1, n - 1)) * (W - P.l - P.r);
  const y = (ha: number) => H - P.b - (ha / maxHa) * (H - P.t - P.b);
  const band = (rows: { low: number; high: number }[], off: number) =>
    rows.map((r, i) => `${i ? "L" : "M"}${x(i + off)},${y(r.high)}`).join(" ") +
    " " +
    [...rows]
      .reverse()
      .map((r, i) => `L${x(rows.length - 1 - i + off)},${y(r.low)}`)
      .join(" ") +
    " Z";
  const norm = frames.map((f) => normal[f.month.slice(5, 7)]).map((m) => ({ low: m?.lowHa ?? 0, high: m?.highHa ?? 0 }));
  const line = frames.map((f, i) => `${i ? "L" : "M"}${x(i)},${y(f.openWaterHa)}`).join(" ");
  const last = frames.length - 1;
  const outLine = [`M${x(last)},${y(frames[last].openWaterHa)}`, ...out.map((o, i) => `L${x(last + 1 + i)},${y(o.expectedHa)}`)].join(" ");
  const ticks = [0, Math.round(maxHa / 2 / 100) * 100, Math.round((maxHa * 0.9) / 100) * 100];
  return (
    <figure className="mx-auto max-w-[540px] rounded-2xl border border-border bg-panel p-4">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={es ? "Agua abierta mensual, el rango normal y la perspectiva" : "Monthly open water, the normal range and the outlook"}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={P.l} x2={W - P.r} y1={y(t)} y2={y(t)} stroke="#E3DDD0" />
            <text x={P.l - 8} y={y(t) + 4} textAnchor="end" fontSize="11" fill="#66706A" fontFamily="IBM Plex Mono, monospace">
              {t}
            </text>
          </g>
        ))}
        <path d={band(norm, 0)} fill="#A9C6E6" opacity="0.45" />
        {out.length > 0 && <path d={band(out.map((o) => ({ low: o.lowHa, high: o.highHa })), last + 1)} fill="#B4532A" opacity="0.14" />}
        <path d={line} fill="none" stroke="#2B6CB0" strokeWidth="2.5" strokeLinejoin="round" />
        {out.length > 0 && <path d={outLine} fill="none" stroke="#B4532A" strokeWidth="2.5" strokeDasharray="6 5" />}
        <circle cx={x(last)} cy={y(frames[last].openWaterHa)} r="5" fill="#2B6CB0" stroke="#fff" strokeWidth="2" />
        <text x={P.l} y={H - 10} fontSize="11" fill="#66706A" fontFamily="IBM Plex Mono, monospace">
          {frames[0].month}
        </text>
        {out.length > 0 && (
          <text x={W - P.r} y={H - 10} textAnchor="end" fontSize="11" fill="#66706A" fontFamily="IBM Plex Mono, monospace">
            {out[out.length - 1].month}
          </text>
        )}
        <text x={P.l + 4} y={P.t + 4} fontSize="11" fill="#66706A">
          ha
        </text>
      </svg>
      <figcaption className="mt-2 flex flex-wrap gap-x-5 gap-y-1.5 text-[14px] text-muted-foreground">
        <span className="inline-flex items-center gap-2">
          <span className="h-[3px] w-5 bg-water" aria-hidden />
          {es ? "Agua abierta cada mes" : "Open water each month"}
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="h-3 w-5 bg-[#A9C6E6]/70" aria-hidden />
          {es ? "Rango normal" : "Normal range"}
        </span>
        {out.length > 0 && (
          <span className="inline-flex items-center gap-2">
            <span className="w-5 border-t-[3px] border-dashed border-dry" aria-hidden />
            {es ? "Perspectiva, no pronóstico" : "Outlook, not a forecast"}
          </span>
        )}
      </figcaption>
    </figure>
  );
}

/** the wetlands already watched, set as type */
function WetlandList({ lang }: { lang: Lang }) {
  const es = lang === "es";
  return (
    <div className="mx-auto max-w-[520px]">
      <ul className="columns-1 gap-8 sm:columns-2">
        {SITES.map((s) => (
          <li key={s.slug} className="break-inside-avoid py-1.5">
            <a href={sitePath(s)} className={`group block leading-tight ${s.flagship ? "text-water-ink" : "text-foreground"}`}>
              <span className="text-[21px] font-bold group-hover:underline group-hover:underline-offset-4">{s.name}</span>
              <span className="block text-[14px] text-muted-foreground">{s.country}</span>
            </a>
          </li>
        ))}
      </ul>
      <p className="mt-5 text-[17px] font-bold">
        <span className="text-action">+</span> {es ? "cualquier área que dibuje" : "any area you draw"}
      </p>
    </div>
  );
}
