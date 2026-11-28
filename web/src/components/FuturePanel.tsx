// "The future": a projection of the water month by month (lib/future.ts) for the whole site or a drawn area,
// as far ahead as the person asks (1-24 months), under conditions they pick, played as an animation, with the
// places expected to dry out ("trouble ahead") each leading to the animation of what could happen there.
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Pause, Play, X } from "lucide-react";
import { hatchStyle } from "../lib/palette";
import { meansFuture } from "../lib/meaning";
import { ForResidents } from "./ForResidents";
import { loadGrids, type Ring } from "../lib/area";
import { ringCells } from "../lib/fix";
import { project, type Conditions, type Projection } from "../lib/future";
import { fillRing } from "../lib/risk";
import { site } from "../lib/site";
import type { Lang } from "../i18n";

export type FutureLayer = {
  /** every month's water image, for the 3D model to get ready before playback (only while playing in 3D) */
  preload?: string[]; image: string | null; water: string | null; lines: GeoJSON.FeatureCollection; active: boolean } | null;
export const DEFAULT_CONDITIONS: Conditions = { weather: "usual", trend: "fades", use: "same" };
export const DEFAULT_HORIZON = 12;

const monthLabel = (lang: Lang, ym: string, style: "long" | "short" = "short") =>
  new Date(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)) - 1, 15).toLocaleDateString(lang === "es" ? "es-CR" : "en-US", { month: style, year: "numeric" });

export function Seg<T extends string>({ items, value, onChange, label }: { items: { id: T; label: string }[]; value: T; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="grid border border-border" style={{ gridTemplateColumns: `repeat(${items.length}, 1fr)` }}>
      {items.map((it) => (
        <button
          key={it.id}
          role="radio"
          aria-checked={value === it.id}
          onClick={() => onChange(it.id)}
          className={`px-1.5 py-1.5 text-[14.5px] leading-tight transition-colors ${value === it.id ? "bg-foreground text-black" : "text-muted-foreground hover:text-foreground"}`}
        >
          {it.label}
        </button>
      ))}
    </div>
  );
}

export function FuturePanel({
  lang,
  areas,
  stepMs,
  playOn,
  setPlayOn,
  focusZone,
  onLayer,
  onClose,
}: {
  lang: Lang;
  areas: { A?: Ring; B?: Ring };
  /** one frame's time at the time machine's speed */
  stepMs: number;
  playOn: "map" | "3d";
  setPlayOn: (v: "map" | "3d") => void;
  /** a trouble zone to open on (from At risk's "Coming up") */
  focusZone?: string | null;
  onLayer: (l: FutureLayer) => void;
  onClose?: () => void;
}) {
  const es = lang === "es";
  const L = (e: string, s: string) => (es ? s : e);
  const [region, setRegion] = useState<"site" | "A" | "B">(areas.A && !focusZone ? "A" : "site");
  const [horizon, setHorizon] = useState(DEFAULT_HORIZON);
  const [cond, setCond] = useState<Conditions>(DEFAULT_CONDITIONS);
  const [proj, setProj] = useState<Projection | null>(null);
  const [busy, setBusy] = useState(true);
  const [k, setK] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [zone, setZone] = useState<string | null>(focusZone ?? null);
  const [active, setActive] = useState(!!focusZone);

  useEffect(() => {
    let live = true;
    setBusy(true);
    loadGrids().then(async (g) => {
      const ring = region === "site" ? null : areas[region];
      const mask = ring ? ringCells(g, ring).inArea : fillRing(g, g.refuge);
      const p = await project(g, site.slug, mask, horizon, cond, region === "site");
      if (!live) return;
      setProj(p);
      setBusy(false);
      setK((x) => Math.min(x, horizon));
    });
    return () => {
      live = false;
    };
  }, [region, horizon, cond.weather, cond.trend, cond.use]); // eslint-disable-line react-hooks/exhaustive-deps

  // a zone picked from At risk is one of the whole site's zones under the opening conditions, so go back to those
  useEffect(() => {
    if (!focusZone) return;
    setRegion("site");
    setHorizon(DEFAULT_HORIZON);
    setCond(DEFAULT_CONDITIONS);
  }, [focusZone]);

  // a zone picked from At risk: play what could happen there
  useEffect(() => {
    if (!focusZone || !proj) return;
    setZone(focusZone);
    setK(0);
    setActive(true);
    setPlaying(true);
  }, [focusZone, proj?.trouble.length]); // eslint-disable-line react-hooks/exhaustive-deps

  // playback, one month per step; a picked zone plays until the end of its dry stretch
  const picked = proj?.trouble.find((z) => z.id === zone) ?? null;
  const stopAt = picked ? Math.min(horizon, picked.peakK) : horizon;
  useEffect(() => {
    if (!playing) return;
    if (k >= stopAt) {
      setPlaying(false);
      return;
    }
    const id = window.setTimeout(() => setK((x) => x + 1), stepMs);
    return () => window.clearTimeout(id);
  }, [playing, k, stepMs, stopAt]);

  // playing in 3D: draw every month's water ahead (a few per frame, so the page stays responsive) and hand the list to
  // the 3D model, which prepares each one's shoreline morph before playback reaches it
  const [preload, setPreload] = useState<string[] | undefined>(undefined);
  useEffect(() => {
    setPreload(undefined);
    if (!proj || playOn !== "3d") return;
    let live = true, k = 0;
    const urls: string[] = [];
    const step = () => {
      if (!live) return;
      for (const end = Math.min(horizon, k + 2); k <= end; k++) urls.push(proj.image(k).water);
      if (k <= horizon) window.setTimeout(step, 16);
      else setPreload(urls);
    };
    step();
    return () => {
      live = false;
    };
  }, [proj, playOn, horizon]);

  // what the map shows: this month's projected water and trouble, the zones' labels, and the picked zone framed
  const layer = useMemo<FutureLayer>(() => {
    if (!proj) return null;
    const img = proj.image(k);
    const f: GeoJSON.Feature[] = proj.trouble.map((z) => ({
      type: "Feature",
      properties: {
        kind: "label",
        label: `${z.id} · ${L(`dry by ${monthLabel(lang, proj.months[z.firstK]?.month ?? proj.now.month)}`, `seca para ${monthLabel(lang, proj.months[z.firstK]?.month ?? proj.now.month)}`)}`,
        tone: z.color,
        step: null,
      },
      geometry: { type: "Point", coordinates: z.at },
    }));
    if (picked) {
      // frame the zone with its surroundings, so the water around it shows too
      const [w0, s0, e0, n0] = picked.box;
      const px = Math.max(0.012, (e0 - w0) * 0.6), py = Math.max(0.012, (n0 - s0) * 0.6);
      const [w, s, e, n] = [w0 - px, s0 - py, e0 + px, n0 + py];
      f.push({ type: "Feature", properties: { kind: "focus" }, geometry: { type: "Point", coordinates: [w, s] } }, { type: "Feature", properties: { kind: "focus" }, geometry: { type: "Point", coordinates: [e, n] } });
    }
    return { image: img.url, water: img.water, lines: { type: "FeatureCollection", features: f }, active, preload };
  }, [proj, k, zone, lang, active, preload]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => onLayer(layer), [layer]); // eslint-disable-line react-hooks/exhaustive-deps

  const n0 = (v: number) => Math.round(v).toLocaleString(es ? "es-CR" : "en-US");
  const sel = proj && k > 0 ? proj.months[k - 1] : null;
  const pct = (ha: number, normal: number) => (normal ? Math.round((ha / normal - 1) * 100) : 0);
  const sign = (v: number) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v)}%`;
  const touch = () => setActive(true);

  const row = (label: string, node: ReactNode) => (
    <div className="mt-2.5">
      <div className="mb-1 text-[13.5px] italic text-muted-foreground">{label}</div>
      {node}
    </div>
  );

  // the chart: now and every month ahead; band = the month's normal range; whisker = the projection's band
  const chart = proj && (() => {
    const bars = [{ month: proj.now.month, ha: proj.now.ha, lo: proj.now.ha, hi: proj.now.ha, nlo: 0, nhi: 0 }, ...proj.months.map((m) => ({ month: m.month, ha: m.ha, lo: m.lowHa, hi: m.highHa, nlo: m.normalLowHa, nhi: m.normalHighHa }))];
    const max = Math.max(1, ...bars.map((b) => Math.max(b.hi, b.nhi)));
    const W = 340, H = 96, bw = W / bars.length;
    const y = (v: number) => H - 14 - (v / max) * (H - 20);
    return (
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-2 w-full" role="img" aria-label={L("Projected water by month", "Agua proyectada por mes")}>
        {bars.map((b, i) => {
          const x = i * bw;
          const below = i > 0 && b.ha < b.nlo;
          return (
            <g
              key={b.month}
              className="cursor-pointer"
              onClick={() => {
                setPlaying(false);
                setK(i);
                touch();
              }}
            >
              <rect x={x} y={0} width={bw} height={H} fill="transparent" />
              {i > 0 && <rect x={x + 0.5} y={y(b.nhi)} width={bw - 1} height={Math.max(1, y(b.nlo) - y(b.nhi))} fill="rgb(242 240 234 / 0.12)" />}
              <rect x={x + bw * 0.22} y={y(b.ha)} width={bw * 0.56} height={H - 14 - y(b.ha)} fill={i === 0 ? "#f2f0ea" : below ? "#d29a4e" : "#2f8ad6"} opacity={i === k ? 1 : 0.75} />
              {i > 0 && <line x1={x + bw / 2} x2={x + bw / 2} y1={y(b.hi)} y2={y(b.lo)} stroke="rgb(242 240 234 / 0.55)" strokeWidth={1} />}
              {i === k && <rect x={x + 0.5} y={0.5} width={bw - 1} height={H - 14} fill="none" stroke="#f2f0ea" strokeWidth={1} />}
              {(i === 0 || i === bars.length - 1 || (bars.length > 8 && i % 6 === 0)) && (
                <text x={x + bw / 2} y={H - 2} fontSize="9" textAnchor="middle" fill="rgb(242 240 234 / 0.6)" fontFamily="ui-monospace, monospace">
                  {i === 0 ? L("now", "hoy") : b.month.slice(2).replace("-", "/")}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    );
  })();

  return (
    <section id="future-panel" className={onClose ? "w-[400px] border border-border bg-panel" : "scroll-mt-2"} aria-label={L("The future", "El futuro")}>
      <div className="flex items-baseline justify-between px-5 pt-4">
        <h2 className="text-[24px] italic">{L("The future", "El futuro")}</h2>
        {onClose && (
          <button onClick={onClose} className="p-0.5 text-faint hover:text-foreground" aria-label={L("Close", "Cerrar")}>
            <X className="size-4" strokeWidth={1.5} />
          </button>
        )}
      </div>
      <p className="px-5 pt-1 text-[15px] leading-snug text-muted-foreground">
        {L("What the water could do in the coming months, under the conditions you pick. A projection from past patterns, not a weather forecast.", "Lo que podría hacer el agua en los próximos meses, según las condiciones que elija. Una proyección a partir de patrones pasados, no un pronóstico del tiempo.")}
      </p>

      <div className="px-5 pb-1">
        {row(
          L("Where", "Dónde"),
          <Seg
            label={L("Where", "Dónde")}
            value={region}
            onChange={(v) => {
              setRegion(v);
              touch();
            }}
            items={[
              { id: "site" as const, label: L("Whole site", "Todo el sitio") },
              ...(areas.A ? [{ id: "A" as const, label: areas.B ? L("Your area A", "Su área A") : L("Your area", "Su área") }] : []),
              ...(areas.B ? [{ id: "B" as const, label: L("Your area B", "Su área B") }] : []),
            ]}
          />,
        )}
        {!areas.A && <p className="mt-1 text-[13px] italic text-faint">{L("Draw an area with Select area to project just that place.", "Dibuje un área con Seleccionar área para proyectar solo ese lugar.")}</p>}
        {row(
          L(`How far ahead: ${horizon} month${horizon > 1 ? "s" : ""}${proj ? `, to ${monthLabel(lang, proj.months[horizon - 1]?.month ?? proj.now.month, "long")}` : ""}`, `Hasta cuándo: ${horizon} mes${horizon > 1 ? "es" : ""}${proj ? `, hasta ${monthLabel(lang, proj.months[horizon - 1]?.month ?? proj.now.month, "long")}` : ""}`),
          <input
            type="range"
            min={1}
            max={24}
            value={horizon}
            onChange={(e) => {
              setHorizon(Number(e.target.value));
              setPlaying(false);
              touch();
            }}
            className="tl-range w-full"
            aria-label={L("Months ahead", "Meses adelante")}
          />,
        )}
        {row(
          L("Weather", "Clima"),
          <Seg
            label={L("Weather", "Clima")}
            value={cond.weather}
            onChange={(v) => {
              setCond({ ...cond, weather: v });
              touch();
            }}
            items={[
              { id: "usual" as const, label: L("Usual", "Normal") },
              { id: "dry" as const, label: L("Dry year −35%", "Año seco −35 %") },
              { id: "wet" as const, label: L("Wet year +30%", "Año lluvioso +30 %") },
            ]}
          />,
        )}
        <p className="mt-1 text-[13px] italic leading-snug text-faint">
          {(() => {
            const r = proj?.record;
            const pc = (v: number) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(Math.round(v * 100))}%`;
            const scale = r
              ? L(
                  ` For scale, months here since 2024 ran from ${pc(r.min.v)} (${monthLabel(lang, r.min.month)}) to ${pc(r.max.v)} (${monthLabel(lang, r.max.month)}) of normal; the middle 80% from ${pc(r.p10)} to ${pc(r.p90)}.`,
                  ` Como referencia, los meses aquí desde 2024 fueron de ${pc(r.min.v)} (${monthLabel(lang, r.min.month)}) a ${pc(r.max.v)} (${monthLabel(lang, r.max.month)}) de lo normal; el 80 % del medio, de ${pc(r.p10)} a ${pc(r.p90)}.`,
                )
              : "";
            return L("Illustrative scenarios, not measured: round numbers inside the range this place has seen.", "Escenarios ilustrativos, no medidos: números redondos dentro de lo que este lugar ha vivido.") + scale;
          })()}
        </p>
        {row(
          L("Today's difference from normal", "La diferencia de hoy con lo normal"),
          <Seg
            label={L("Today's difference", "La diferencia de hoy")}
            value={cond.trend}
            onChange={(v) => {
              setCond({ ...cond, trend: v });
              touch();
            }}
            items={[
              { id: "fades" as const, label: L("Fades", "Se pasa") },
              { id: "continues" as const, label: L("Continues", "Sigue") },
            ]}
          />,
        )}
        <p className="mt-1 text-[13px] italic leading-snug text-faint">
          {L(
            "Fades: 70%, 45% and 25% of today's difference is left over the next three months, as in the outlook (What's next?). With usual weather and use, those three months are the outlook's numbers.",
            "Se pasa: queda el 70 %, el 45 % y el 25 % de la diferencia de hoy en los próximos tres meses, como en la perspectiva (¿Qué viene?). Con clima y uso normales, esos tres meses son los números de la perspectiva.",
          )}
        </p>
        {row(
          L("Water taken upstream (farms, towns)", "Agua tomada río arriba (fincas, pueblos)"),
          <Seg
            label={L("Water taken upstream", "Agua tomada río arriba")}
            value={cond.use}
            onChange={(v) => {
              setCond({ ...cond, use: v });
              touch();
            }}
            items={[
              { id: "less" as const, label: L("Less +10%", "Menos +10 %") },
              { id: "same" as const, label: L("Same", "Igual") },
              { id: "more" as const, label: L("More −15%", "Más −15 %") },
            ]}
          />,
        )}
        <p className="mt-1 text-[13px] italic leading-snug text-faint">
          {L("Illustrative: nobody publishes how much water is taken upstream here.", "Ilustrativo: nadie publica cuánta agua se toma río arriba aquí.")}
        </p>
      </div>

      <div className="mt-2 border-t border-border px-5 pb-3 pt-3">
        {busy || !proj ? (
          <p className="text-[15px] italic text-muted-foreground">{L("Projecting…", "Proyectando…")}</p>
        ) : (
          <>
            <div className="text-[13.5px] italic text-muted-foreground">{sel ? monthLabel(lang, sel.month, "long") : L(`Now (${monthLabel(lang, proj.now.month, "long")}, the latest monthly map)`, `Hoy (${monthLabel(lang, proj.now.month, "long")}, el último mapa mensual)`)}</div>
            <div className="mt-0.5 flex items-baseline gap-2">
              <span className="text-[44px] leading-none text-water-ink lnum">~{n0(sel ? sel.ha : proj.now.ha)}</span>
              <span className="text-[20px] italic text-water-ink">ha</span>
              {(() => {
                const v = sel ? pct(sel.ha, sel.normalHa) : pct(proj.now.ha, proj.now.normalHa);
                return <span className={`ml-1 font-mono text-[14px] ${v < 0 ? "text-dry" : "text-water-ink"}`}>{sign(v)} {L("vs normal", "vs normal")}</span>;
              })()}
            </div>
            {sel && (
              <p className="mt-0.5 text-[14px] text-muted-foreground">
                {L(`Likely between ${n0(sel.lowHa)} and ${n0(sel.highHa)} ha; normal for ${monthLabel(lang, sel.month, "long").split(" ")[0]} is ${n0(sel.normalLowHa)}–${n0(sel.normalHighHa)} ha.`, `Probablemente entre ${n0(sel.lowHa)} y ${n0(sel.highHa)} ha; lo normal para ${monthLabel(lang, sel.month, "long").split(" ")[0]} es ${n0(sel.normalLowHa)}–${n0(sel.normalHighHa)} ha.`)}
                {sel.dryHa >= 1 && <span className="text-dry">{L(` ${n0(sel.dryHa)} ha normally wet then would be dry.`, ` ${n0(sel.dryHa)} ha que suelen tener agua estarían secas.`)}</span>}
              </p>
            )}
            {chart}
            {(() => {
              const m = meansFuture(lang, proj);
              return m ? (
                <ForResidents lang={lang} className="mt-2.5">
                  {m}
                </ForResidents>
              ) : null;
            })()}
            <div className="mt-2 flex items-center gap-2">
              <button
                onClick={() => {
                  if (!playing && k >= stopAt) setK(0);
                  setPlaying(!playing);
                  touch();
                }}
                className="flex items-center gap-1.5 bg-foreground px-4 py-1.5 text-[16px] text-black hover:bg-white"
              >
                {playing ? <Pause className="size-4" strokeWidth={1.8} /> : <Play className="size-4" strokeWidth={1.8} />}
                {playing ? L("Pause", "Pausa") : L("Play the future", "Ver el futuro")}
              </button>
              <input
                type="range"
                min={0}
                max={horizon}
                value={k}
                onChange={(e) => {
                  setPlaying(false);
                  setK(Number(e.target.value));
                  touch();
                }}
                className="tl-range min-w-0 flex-1"
                aria-label={L("Month", "Mes")}
              />
            </div>
            <div className="mt-2.5">
              <Seg
                label={L("Play on", "Ver en")}
                value={playOn}
                onChange={(v) => {
                  setPlayOn(v);
                  touch();
                }}
                items={[
                  { id: "map" as const, label: L("Result map", "Mapa de resultado") },
                  { id: "3d" as const, label: L("3D animation", "Animación 3D") },
                ]}
              />
            </div>
            <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[13.5px] italic text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <span className="size-2.5 bg-water" />
                {L("projected water", "agua proyectada")}
              </span>
              <span className="flex items-center gap-1.5">
                <span className="flex gap-px">
                  {(proj.trouble.length ? proj.trouble : [{ color: "#d29a4e" }]).map((z, i) => (
                    <span key={i} className="size-2.5" style={hatchStyle(z.color)} />
                  ))}
                </span>
                {L("normally wet, projected dry: each trouble zone in its colour", "suele tener agua, proyectada seca: cada zona en su color")}
              </span>
              <span className="flex items-center gap-1.5">
                <span className="size-2.5 bg-[repeating-linear-gradient(45deg,#7fb0ff_0_2px,transparent_2px_4px)]" />
                {L("unusual water", "agua poco común")}
              </span>
            </div>
          </>
        )}
      </div>

      {proj && (
        <div className="border-t border-border">
          <div className="px-5 pb-1 pt-3 text-[13px] font-mono uppercase text-faint">{L("Trouble ahead", "Problemas por venir")}</div>
          {proj.trouble.length ? (
            <ul>
              {proj.trouble.map((z) => {
                const on = zone === z.id;
                return (
                  <li key={z.id} className="border-t border-border">
                    <button
                      onClick={() => {
                        setZone(on ? null : z.id);
                        setK(0);
                        setPlaying(!on);
                        touch();
                      }}
                      className={`w-full px-5 py-2.5 text-left transition-colors ${on ? "bg-panel-2" : "hover:bg-panel-2"}`}
                    >
                      <div className="flex items-baseline gap-2.5">
                        <span className="size-3 shrink-0 self-center" style={hatchStyle(z.color)} aria-hidden />
                        <span className="flex-1 text-[16px]">
                          {n0(z.ha)} ha {L(`dry by ${monthLabel(lang, proj.months[z.firstK].month, "long")}`, `secas para ${monthLabel(lang, proj.months[z.firstK].month, "long")}`)}
                        </span>
                        <span className="font-mono text-[12px]" style={{ color: z.color }}>{z.id}</span>
                      </div>
                      <div className="mt-0.5 pl-[22px] text-[14.5px] leading-snug text-muted-foreground">
                        {L(`Normally wet then, projected dry for ${z.months} month${z.months > 1 ? "s" : ""}. `, `Suele tener agua entonces; proyectada seca ${z.months} mes${z.months > 1 ? "es" : ""}. `)}
                        <span className="italic underline underline-offset-4">{on ? L("Playing what could happen", "Mostrando lo que podría pasar") : L("Play what could happen", "Ver lo que podría pasar")}</span>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="px-5 pb-3 text-[14.5px] italic text-muted-foreground">{L("Under these conditions, no area of 10 ha or more that is normally wet would dry out.", "Con estas condiciones, ninguna zona de 10 ha o más que suele tener agua se secaría.")}</p>
          )}
          <p className="border-t border-border px-5 py-3 text-[13.5px] italic leading-snug text-faint">
            {L(
              `Built from ${proj.basis} monthly NASA OPERA maps (each month's usual water and where it sits), today's difference from normal, and your conditions. ${proj.sameAsOutlook ? "For the whole site it uses the outlook's monthly normal and today, so with usual conditions its first three months are the outlook's. " : ""}The weather and upstream-use shifts are illustrative scenarios, not measurements. The band widens every month after the third: this is a projection, not a forecast. To prevent trouble: protect the outflows and inflows of the zones above before the dry months (see At risk).`,
              `Hecho con ${proj.basis} mapas mensuales de NASA OPERA (el agua usual de cada mes y dónde está), la diferencia de hoy con lo normal y sus condiciones. ${proj.sameAsOutlook ? "Para todo el sitio usa la misma normal mensual y el mismo hoy que la perspectiva, así que con condiciones normales sus tres primeros meses son los de la perspectiva. " : ""}Los cambios por clima y por uso río arriba son escenarios ilustrativos, no mediciones. La banda se ensancha cada mes después del tercero: es una proyección, no un pronóstico. Para prevenir: proteger las entradas y salidas de agua de estas zonas antes de los meses secos (vea En riesgo).`,
            )}
          </p>
        </div>
      )}
    </section>
  );
}
