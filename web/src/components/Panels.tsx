import { useEffect, useState } from "react";
import { aiAsk, aiSummary, numbersFor } from "../lib/ai";
import { Bell, Droplets, Flame, Shovel, Sun, TriangleAlert, X } from "lucide-react";
import { steps } from "../data/steps";
import { detectorFoundNone, figures, flagsAreExamples, passCode, pctVsNormal, previousSameTrack, siteFlags, totalHa, type Pass } from "../data";
import { fmtDate, fmtNum, t, type Lang } from "../i18n";
import { monthWord, plain } from "../lib/plain";
import { meansDrainage, meansTurbidity, residentsText } from "../lib/meaning";
import { loadHistory, type History } from "../lib/frames";
import { ForResidents } from "./ForResidents";
import { hatchStyle } from "../lib/palette";
import { clearDayFor, loadTurbidity, TURB_COLOR, type Turbidity, type TurbidityDate, type TurbidityLevel } from "../lib/turbidity";
import { areaStats, loadGrids, type AreaStats, type Ring } from "../lib/area";
import { dataUrl, isFlagship, site } from "../lib/site";
import { fixFeatures, planFix, type FixPlan, type RiverLine } from "../lib/fix";
import type { CanalResult, FlowResult } from "../lib/sim";

const panel = "border border-border bg-panel";

/* ---------- Steps I to VII ---------- */

export function HowPanel({
  lang,
  step,
  seen,
  onStep,
  onClose,
}: {
  lang: Lang;
  step: number;
  seen: Set<number>;
  onStep: (i: number) => void;
  onClose?: () => void;
}) {
  const s = steps[step];
  return (
    <section className={`${onClose ? panel + " w-[360px]" : ""}`} aria-label={t(lang, "toolHow")}>
      <div className="flex items-start justify-between px-5 pt-4">
        <div>
          <h2 key={step} className="settle text-[30px] italic leading-tight">
            {s.title[lang]}
          </h2>
        </div>
        {onClose && (
          <button onClick={onClose} className="mt-1 p-0.5 text-faint hover:text-foreground" aria-label={t(lang, "close")}>
            <X className="size-4" strokeWidth={1.5} />
          </button>
        )}
      </div>
      <ol className="mt-3 flex border-y border-border">
        {steps.map((x, i) => (
          <li key={x.numeral} className="flex-1">
            <button
              onClick={() => onStep(i)}
              aria-current={i === step ? "step" : undefined}
              className={`w-full py-1.5 text-[15px] italic transition-colors ${
                i === step ? "bg-foreground text-black" : seen.has(i) ? "text-foreground hover:bg-panel-2" : "text-faint hover:bg-panel-2"
              }`}
            >
              {x.numeral}
            </button>
          </li>
        ))}
      </ol>
      <dl key={`d${step}`} className="settle grid grid-cols-[92px_1fr] gap-x-3 gap-y-2.5 px-5 py-4 text-[16px] leading-snug">
        <dt className="italic text-muted-foreground">{t(lang, "method")}</dt>
        <dd>{s.method[lang]}</dd>
        <dt className="italic text-muted-foreground">{t(lang, "reliability")}</dt>
        <dd>{s.reliability[lang]}</dd>
        <dt className="italic text-muted-foreground">{t(lang, "check")}</dt>
        <dd>{s.check[lang]}</dd>
      </dl>
      <div className="flex items-center justify-between border-t border-border px-5 py-3">
        <span className="font-mono text-[12px] text-faint tnum">
          {seen.size} / 7 {t(lang, "seen")}
        </span>
        <div className="flex gap-2">
          <button
            onClick={() => onStep(Math.max(0, step - 1))}
            disabled={step === 0}
            className="border border-border-strong px-3 py-1.5 text-[15px] hover:bg-secondary disabled:opacity-40"
          >
            {t(lang, "back")}
          </button>
          <button
            onClick={() => onStep(Math.min(6, step + 1))}
            disabled={step === 6}
            className="bg-foreground px-3.5 py-1.5 text-[15px] text-black hover:bg-white disabled:opacity-40"
          >
            {t(lang, "next")}
          </button>
        </div>
      </div>
    </section>
  );
}

/* ---------- Para residentes ---------- */

export function ResidentsPanel({ lang, pass, onClose }: { lang: Lang; pass: Pass; onClose?: () => void }) {
  // without AI: the app's sentence, what it means, drainage and wells, all from this pass's figures
  const [hist, setHist] = useState<History | null>(null);
  useEffect(() => {
    loadHistory().then(setHist);
  }, []);
  const said = plain(lang, pass);
  // the examples are not findings: they never count as flags in what residents read
  const template = residentsText(lang, pass, hist, said.sentence, said.trend, flagsAreExamples() ? 0 : siteFlags().features.filter((f) => f.properties.firstSeen <= pass.date).length);
  const [summary, setSummary] = useState<{ state: "loading" | "ai" | "template"; text: string }>({ state: "loading", text: "" });
  const [q, setQ] = useState("");
  const [reply, setReply] = useState<{ state: "idle" | "loading" | "done" | "off" | "error"; text: string }>({ state: "idle", text: "" });

  useEffect(() => {
    let live = true;
    setSummary({ state: "loading", text: "" });
    setReply({ state: "idle", text: "" });
    aiSummary(numbersFor(pass, lang)).then((r) => {
      if (!live) return;
      setSummary(r.ok ? { state: "ai", text: r.text } : { state: "template", text: template });
    });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pass.id, lang]);

  const ask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!q.trim()) return;
    setReply({ state: "loading", text: "" });
    const r = await aiAsk(numbersFor(pass, lang), q);
    setReply(r.ok ? { state: "done", text: r.text } : { state: r.reason === "not_configured" ? "off" : "error", text: "" });
  };

  return (
    <section className={onClose ? `${panel} w-[380px]` : ""} aria-label={t(lang, "residentsTitle")}>
      <div className="flex items-baseline justify-between px-5 pt-4">
        <h2 className="text-[24px] italic">{t(lang, "residentsTitle")}</h2>
        {onClose && (
          <button onClick={onClose} className="p-0.5 text-faint hover:text-foreground" aria-label={t(lang, "close")}>
            <X className="size-4" strokeWidth={1.5} />
          </button>
        )}
      </div>
      <div aria-live="polite">
        {summary.state === "loading" ? (
          <p className="px-5 pt-2 text-[19px] italic leading-[1.45] text-muted-foreground">{t(lang, "writing")}</p>
        ) : (
          <p key={summary.text} className="settle px-5 pt-2 text-[19px] leading-[1.45]">
            {summary.text}
          </p>
        )}
        <p className="px-5 pt-3 text-[14px] italic text-faint">{summary.state === "ai" ? t(lang, "aiNote") : t(lang, "residentsNote")}</p>
      </div>

      <form onSubmit={ask} className="mt-4 border-t border-border px-5 pb-4 pt-3">
        <label htmlFor="ask" className="text-[16px] italic text-muted-foreground">
          {t(lang, "askLabel")}
        </label>
        <div className="mt-1.5 flex border border-border-strong focus-within:border-foreground">
          <input
            id="ask"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t(lang, "askPlaceholder")}
            className="min-w-0 flex-1 bg-transparent px-3 py-2 text-[16px] outline-none placeholder:text-faint"
            maxLength={300}
          />
          <button type="submit" disabled={!q.trim() || reply.state === "loading"} className="bg-foreground px-3.5 text-[16px] text-black disabled:opacity-40">
            {t(lang, "askSend")}
          </button>
        </div>
        <div aria-live="polite" className="mt-2.5 min-h-[1em] text-[17px] leading-snug">
          {reply.state === "loading" && <span className="italic text-muted-foreground">{t(lang, "writing")}</span>}
          {reply.state === "done" && <p className="settle">{reply.text}</p>}
          {reply.state === "off" && <span className="text-[14.5px] italic text-faint">{t(lang, "aiOff")}</span>}
          {reply.state === "error" && <span className="text-[14.5px] italic text-warn">{t(lang, "aiError")}</span>}
        </div>
      </form>
    </section>
  );
}

/* ---------- Posible drenaje list ---------- */

/** The rivers (OpenStreetMap) as plain lines with their names, for the drainage fix. */
let riversP: Promise<RiverLine[]> | null = null;
export const loadRivers = () =>
  (riversP ??= fetch(dataUrl("osm-rivers.geojson"))
    .then((r) => (r.ok ? r.json() : { features: [] }))
    .then((fc: { features: { properties: { name?: string } | null; geometry: GeoJSON.Geometry }[] }) =>
      fc.features.flatMap((f) => {
        const name = f.properties?.name ?? null;
        if (f.geometry.type === "LineString") return [{ name, coords: f.geometry.coordinates as [number, number][] }];
        if (f.geometry.type === "MultiLineString") return f.geometry.coordinates.map((c) => ({ name, coords: c as [number, number][] }));
        return [];
      }),
    )
    .catch(() => []));

/** How a drained area could be re-wetted: bring water back by gravity if a higher river or lake is in reach,
 *  and always the simpler fix of holding the water in where it drains out. */
export function FixPlanView({ lang, plan }: { lang: Lang; plan: FixPlan | "loading" }) {
  const es = lang === "es";
  if (plan === "loading") return <p className="px-5 pb-3 text-[15px] italic text-muted-foreground">{es ? "Buscando cómo arreglarla…" : "Working out how it could be fixed…"}</p>;
  const r = plan.redirect;
  const m1 = (n: number) => n.toLocaleString(es ? "es-CR" : "en-US", { maximumFractionDigits: 1 });
  const dir = (b: string) =>
    es ? ({ north: "norte", "north-east": "noreste", east: "este", "south-east": "sureste", south: "sur", "south-west": "suroeste", west: "oeste", "north-west": "noroeste" } as Record<string, string>)[b] : b;
  const src = r ? r.sourceName ?? (es ? "agua que está casi todos los años" : "water that is there most years") : "";
  const hold = (
    <>
      {es
        ? "El agua sale del área donde la línea ocre punteada cruza el borde (punto ocre). Un tapón de zanja o una pequeña presa vertedora ahí retiene la lluvia y las crecidas."
        : "Water drains out where the ochre dotted line crosses the edge (ochre dot). A ditch plug or a small weir there keeps rain and floodwater in."}
    </>
  );
  const Option = ({ n, title, best, children }: { n: number; title: string; best?: boolean; children: React.ReactNode }) => (
    <div className="mt-2.5">
      <div className="flex items-baseline gap-2">
        <span className="font-mono text-[12px] text-faint">{n}</span>
        <span className="text-[16.5px]">{title}</span>
        {best && <span className="border border-border-strong px-1.5 py-px text-[12px] italic text-muted-foreground">{es ? "recomendado" : "recommended"}</span>}
      </div>
      <p className="mt-0.5 pl-5 text-[15px] leading-snug text-muted-foreground">{children}</p>
    </div>
  );
  return (
    <div className="px-5 pb-3">
      <div className="text-[13px] font-mono uppercase text-faint">{es ? "Cómo se podría arreglar" : "How it could be fixed"}</div>
      {r?.plausible ? (
        <>
          <Option n={1} best title={r.kind === "breach" ? (es ? `Reconectar ${src}` : `Reconnect the ${src}`) : es ? `Traer agua de ${src}` : `Bring water from the ${src}`}>
            {r.kind === "breach"
              ? es
                ? `${src} pasa junto a esta área, ${m1(r.headM)} m más alto que su suelo, pero un borde de unos ${m1(r.maxCutM)} m lo mantiene afuera. Abrir un paso en ese borde dejaría que su agua vuelva a entrar por gravedad.`
                : `The ${src} runs right at this area's edge, ${m1(r.headM)} m above its ground, but a bank about ${m1(r.maxCutM)} m high keeps it out. Opening a gap in that bank would let its water spread back in by gravity.`
              : es
                ? `${src}, a ${m1(r.km)} km al ${dir(r.bearing)}, está ${m1(r.headM)} m más alto que el suelo de esta área. Un canal por la línea azul punteada, de hasta ${m1(r.maxCutM)} m de profundidad, traería su agua por gravedad.`
                : `The ${src}, ${m1(r.km)} km to the ${dir(r.bearing)}, sits ${m1(r.headM)} m above this area's ground. A channel along the blue dashed line, at most ${m1(r.maxCutM)} m deep, would carry its water here by gravity.`}
          </Option>
          {plan.outlet && (
            <Option n={2} title={es ? "O retener el agua" : "Or hold the water in"}>
              {hold}
            </Option>
          )}
        </>
      ) : (
        <>
          <p className="mt-1.5 text-[15px] leading-snug">
            {plan.whyNot === "too-deep" && r
              ? es
                ? `Traer agua por gravedad no funciona aquí: el agua más alta cercana (${src}, a ${m1(r.km)} km) necesitaría un canal de hasta ${m1(r.maxCutM)} m de profundidad.`
                : `Bringing water in by gravity doesn't work here: the nearest higher water (the ${src}, ${m1(r.km)} km away) would need a channel up to ${m1(r.maxCutM)} m deep.`
              : es
                ? "Traer agua por gravedad no funciona aquí: ningún río ni agua permanente a menos de 6 km está al menos 1 m más alto que este suelo."
                : "Bringing water in by gravity doesn't work here: no river or year-round water within 6 km sits at least 1 m above this ground."}
          </p>
          {plan.outlet && (
            <Option n={1} best title={es ? "Retener el agua" : "Hold the water in"}>
              {hold}
            </Option>
          )}
          <Option n={plan.outlet ? 2 : 1} title={es ? "Y dejar que se recupere" : "And let it recover"}>
            {es
              ? "Revisar lo que entra río arriba (bombeo, alcantarillas tapadas) y dejar que vuelva la vegetación del humedal."
              : "Check what comes in upstream (pumping, blocked culverts) and let the wetland plants come back."}
          </Option>
        </>
      )}
      <p className="mt-3 text-[13.5px] italic leading-snug text-faint">
        {es
          ? `Primera mirada con el modelo del suelo (celdas de ~22 m, ±1 m en terreno plano; suelo del área ${m1(plan.groundM)} m). Antes de cualquier obra: medir niveles en el terreno, un hidrólogo, un permiso de SINAC y la gente río abajo que usa esa agua.`
          : `A first look from the ground model (cells of about 22 m, off by about a metre in flat land; this area's ground is ${m1(plan.groundM)} m). Before any work: a level survey, a hydrologist, a SINAC permit, and the people downstream who use that water.`}
      </p>
    </div>
  );
}

/** The water-quality signal (SDG 6.3), shown next to the drainage flags: how cloudy the water looked on the clear
 *  day closest to this pass, against the site's own clear-day record. A signal, not proof. */
export function TurbiditySignal({ lang, pass, onImage }: { lang: Lang; pass: Pass; onImage?: (png: string | null) => void }) {
  const es = lang === "es";
  const [tb, setTb] = useState<Turbidity | null | undefined>(undefined);
  const [shown, setShown] = useState<string | null>(null);
  useEffect(() => {
    loadTurbidity().then(setTb);
  }, []);
  useEffect(() => () => onImage?.(null), []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!tb) return null;
  const day = clearDayFor(tb, pass.date);
  if (!day) return null;
  const word = (l: TurbidityLevel) =>
    l === "much-higher" ? (es ? "mucho más turbia de lo usual" : "much cloudier than usual") : l === "higher" ? (es ? "más turbia de lo usual" : "cloudier than usual") : es ? "como de costumbre" : "about as clear as usual";
  const tone = (l: TurbidityLevel) => (l === "usual" ? "text-muted-foreground" : "");
  const recent = tb.dates.filter((d) => d.date <= pass.date).slice(-14);
  const show = (d: TurbidityDate | null) => {
    setShown(d?.date ?? null);
    onImage?.(d?.png ?? null);
  };
  const b = tb.baseline;
  return (
    <div className="border-t border-border px-5 py-3">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-[17px] italic">{es ? "Señal de calidad del agua" : "Water-quality signal"}</h3>
        <span className="font-mono text-[11.5px] uppercase text-faint">{es ? "ODS 6.3" : "SDG 6.3"}</span>
      </div>
      <p className="mt-1 text-[16px] leading-snug">
        {es ? `Día despejado, ${fmtDate(lang, day.date)}: el agua se ve ` : `Clear day, ${fmtDate(lang, day.date)}: the water looks `}
        <span className={`italic ${tone(day.level)}`} style={day.level === "usual" ? undefined : { color: TURB_COLOR[day.level] }}>
          {word(day.level)}
        </span>
        .
      </p>
      <p className="mt-0.5 font-mono text-[12px] text-faint tnum">
        NDTI {day.ndti.toFixed(3)} · {es ? "mediana" : "median"} {b.p50.toFixed(3)} · p90 {b.p90.toFixed(3)} · {b.n} {es ? "días despejados" : "clear days"}
      </p>
      {recent.length > 1 && (
        <div className="mt-2 flex items-end gap-[3px]" role="list" aria-label={es ? "Días despejados recientes" : "Recent clear days"}>
          {recent.map((d) => (
            <button
              key={d.date}
              role="listitem"
              onClick={() => show(shown === d.date ? null : d)}
              title={`${fmtDate(lang, d.date)}: ${word(d.level)}`}
              className={`h-4 w-3 border ${shown === d.date ? "border-foreground" : "border-transparent"}`}
              style={{ background: TURB_COLOR[d.level] }}
            />
          ))}
        </div>
      )}
      <div className="mt-1.5 flex flex-wrap gap-x-3 text-[12.5px] text-muted-foreground">
        {(["usual", "higher", "much-higher"] as const).map((l) => (
          <span key={l} className="flex items-center gap-1">
            <span className="size-2.5" style={{ background: TURB_COLOR[l] }} aria-hidden />
            {l === "usual" ? (es ? "usual" : "usual") : l === "higher" ? (es ? "más turbia" : "cloudier") : es ? "mucho más turbia" : "much cloudier"}
          </span>
        ))}
      </div>
      {onImage && (
        <button onClick={() => show(shown ? null : day)} className="mt-2 text-[14.5px] italic text-muted-foreground underline underline-offset-4 hover:text-foreground">
          {shown ? (es ? "Quitar del mapa" : "Hide from the map") : es ? "Ver en el mapa" : "Show on the map"}
        </button>
      )}
      <ForResidents lang={lang} className="mt-2.5">
        {meansTurbidity(lang, day.level)}
      </ForResidents>
      <p className="mt-2 text-[13.5px] italic leading-snug text-faint">
        {es
          ? "Una señal, no una prueba: lo turbia que se ve el agua en imágenes ópticas de Sentinel-2, solo en días sin nubes, comparada con los días despejados de este lugar. No es un análisis químico. La lluvia, las algas o el fondo poco profundo también la suben. No señala a nadie."
          : "A signal, not proof: how cloudy the water looks in Sentinel-2 optical images, on cloud-free days only, against this place's own clear days. Not a chemical test. Rain-borne sediment, algae or a shallow bottom raise it too. It names no one."}
      </p>
    </div>
  );
}

export function DrainPanel({
  lang,
  pass,
  focus,
  onFocus,
  onClose,
  onPlan,
  onTurbidity,
}: {
  lang: Lang;
  pass: Pass;
  focus: string | null;
  onFocus: (id: string) => void;
  onClose?: () => void;
  /** the focused area's fix, as map lines (or null) */
  onPlan?: (fc: GeoJSON.FeatureCollection | null) => void;
  /** the water-quality signal's map for a clear day (or null) */
  onTurbidity?: (png: string | null) => void;
}) {
  const flags = siteFlags().features.filter((f) => f.properties.firstSeen <= pass.date);
  const [plan, setPlan] = useState<FixPlan | "loading" | null>(null);
  useEffect(() => {
    let live = true;
    const f = flags.find((x) => x.properties.id === focus);
    if (!f) {
      setPlan(null);
      onPlan?.(null);
      return;
    }
    setPlan("loading");
    Promise.all([loadGrids(), loadRivers()]).then(([g, rivers]) => {
      if (!live) return;
      const p = planFix(g, f.geometry.coordinates[0] as Ring, rivers);
      setPlan(p);
      onPlan?.(p ? fixFeatures(p, lang) : null);
    });
    return () => {
      live = false;
    };
  }, [focus]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <section className={onClose ? `${panel} w-[400px]` : ""} aria-label={t(lang, "flags")}>
      <div className="flex items-baseline justify-between px-5 pt-4">
        <h2 className="text-[24px] italic">{t(lang, "flags")}</h2>
        {onClose && (
          <button onClick={onClose} className="p-0.5 text-faint hover:text-foreground" aria-label={t(lang, "close")}>
            <X className="size-4" strokeWidth={1.5} />
          </button>
        )}
      </div>
      <ul className="mt-2 border-t border-border">
        {flags.map((f) => {
          const p = f.properties;
          const on = focus === p.id;
          return (
            <li key={p.id} className="border-b border-border">
              <button onClick={() => onFocus(p.id)} className={`w-full px-5 py-3 text-left transition-colors ${on ? "bg-panel-2" : "hover:bg-panel-2"}`}>
                <div className="flex items-baseline justify-between">
                  <span className="flex items-center gap-2.5">
                    <span className="size-3" style={hatchStyle(p.color ?? "#d29a4e")} />
                    <span className="font-mono text-[13px] tnum" style={{ color: p.color }}>{p.id}</span>
                  </span>
                  <span className="font-mono text-[13px] tnum">{p.hectares} ha</span>
                </div>
                <div className="mt-1 text-[16px] leading-snug">
                  {lang === "es"
                    ? `Seca en ${p.passesDry} pasadas seguidas desde el ${fmtDate(lang, p.firstSeen)}; normalmente con agua en ${monthWord(lang, pass.date)}.`
                    : `Dry for ${p.passesDry} passes in a row since ${fmtDate(lang, p.firstSeen)}; normally wet in ${monthWord(lang, pass.date)}.`}
                </div>
                <div className="mt-1 text-[14.5px] italic text-dry">{t(lang, "verify")}</div>
                {!on && <div className="mt-1 text-[14.5px] italic text-muted-foreground underline underline-offset-4">{lang === "es" ? "Ver cómo se podría arreglar" : "See how it could be fixed"}</div>}
              </button>
              {on && plan && <FixPlanView lang={lang} plan={plan} />}
            </li>
          );
        })}
      </ul>
      {flags.length === 0 && <p className="border-b border-border px-5 py-3 text-[15.5px] italic text-muted-foreground">{lang === "es" ? "Ninguna zona marcada en esta pasada." : "No areas marked on this pass."}</p>}
      <p className="px-5 py-3 text-[14px] italic text-faint">
        {flagsAreExamples()
          ? `${t(lang, "sampleFlag")}.${detectorFoundNone() ? (lang === "es" ? " El detector revisó estas pasadas y no encontró drenaje real: lo que se secó, se secó como lo de alrededor (la sequía)." : " The detector checked these passes and found no real drainage: what dried out dried like the ground around it (the drought).") : ""}`
          : lang === "es"
            ? "Zonas que suelen tener agua en esta época pero salieron secas en varias pasadas seguidas, más secas que su alrededor. Hay que revisarlas en el campo: también puede ser sequía, un error del radar o un cauce que cambió. No señalan a nadie."
            : "Areas usually wet at this time of year but dry on several passes in a row, drier than their surroundings. Each needs checking on the ground: drought, a radar miss or a channel that moved are also possible. They name no one."}
      </p>
      {!flagsAreExamples() && (
        <ForResidents lang={lang} className="mx-5 mb-3">
          {meansDrainage(lang, flags.length)}
        </ForResidents>
      )}
      <TurbiditySignal lang={lang} pass={pass} onImage={onTurbidity} />
    </section>
  );
}

/* ---------- Reportar ---------- */

export function ReportForm({ lang }: { lang: Lang }) {
  const [kind, setKind] = useState<string | null>(null);
  const kinds = [
    { id: "water", label: t(lang, "repWater"), Icon: Droplets },
    { id: "dry", label: t(lang, "repDry"), Icon: Sun },
    { id: "canal", label: t(lang, "repCanal"), Icon: Shovel },
    { id: "fire", label: t(lang, "repFire"), Icon: Flame },
    { id: "pollution", label: t(lang, "repPollution"), Icon: TriangleAlert },
  ];
  return (
    <section aria-label={t(lang, "tabReport")}>
      <h2 className="px-5 pt-4 text-[26px] italic">{t(lang, "reportWhat")}</h2>
      <div className="mt-3 grid grid-cols-2 border-t border-l border-border" role="radiogroup">
        {kinds.map(({ id, label, Icon }) => (
          <button
            key={id}
            role="radio"
            aria-checked={kind === id}
            onClick={() => setKind(id)}
            className={`flex items-center gap-3 border-b border-r border-border px-4 py-4 text-left text-[18px] transition-colors ${
              kind === id ? "bg-foreground text-black" : "hover:bg-panel-2"
            }`}
          >
            <Icon className="size-5 shrink-0" strokeWidth={1.4} />
            {label}
          </button>
        ))}
      </div>
      <p className="px-5 pt-3 text-[16px] leading-snug text-muted-foreground">{t(lang, "repHint")}</p>
      <div className="px-5 pb-5 pt-3">
        <button disabled className="w-full bg-foreground py-3 text-[18px] text-black disabled:opacity-40">
          {t(lang, "repSend")}
        </button>
        <p className="mt-2 text-[14px] italic text-faint">{t(lang, "repSoon")}</p>
      </div>
    </section>
  );
}

/* ---------- Alertas ---------- */

export function AlertsPanel({ lang }: { lang: Lang }) {
  return (
    <section aria-label={t(lang, "alertsTitle")}>
      <h2 className="px-5 pt-4 text-[26px] italic">{t(lang, "alertsTitle")}</h2>
      <p className="px-5 pt-2 text-[18px] leading-snug">{t(lang, "alertsBody")}</p>
      <div className="px-5 pb-5 pt-4">
        <button disabled className="flex w-full items-center justify-center gap-2 bg-foreground py-3 text-[18px] text-black disabled:opacity-40">
          <Bell className="size-4" strokeWidth={1.6} /> {t(lang, "alertsOn")}
        </button>
        <p className="mt-2 text-[14px] italic text-faint">{t(lang, "repSoon")}</p>
      </div>
    </section>
  );
}

/* ---------- Informe (printable) ---------- */

type ReportExtras = {
  shareUrl?: string;
  areas?: { A?: Ring; B?: Ring };
  flow?: FlowResult | null;
  canal?: CanalResult | null;
};

export function ReportDoc({ lang, pass, onClose, shareUrl, areas, flow, canal }: { lang: Lang; pass: Pass; onClose: () => void } & ReportExtras) {
  const es = lang === "es";
  const [copied, setCopied] = useState(false);
  const [stats, setStats] = useState<{ id: "A" | "B"; s: AreaStats }[]>([]);
  useEffect(() => {
    let live = true;
    const rings = (["A", "B"] as const).filter((k) => areas?.[k]);
    if (!rings.length) return;
    loadGrids().then((g) => live && setStats(rings.map((id) => ({ id, s: areaStats(g, areas![id]!) }))));
    return () => {
      live = false;
    };
  }, [areas]);
  const share = async () => {
    if (!shareUrl) return;
    if (navigator.share && window.matchMedia("(max-width: 767px)").matches) {
      await navigator.share({ title: t(lang, "reportTitle"), url: shareUrl }).catch(() => {});
      return;
    }
    await navigator.clipboard.writeText(shareUrl);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2200);
  };
  const isSample = figures(pass).isSample;
  const pct = pctVsNormal(pass);
  const prev = previousSameTrack(pass);
  const flags = siteFlags().features.filter((f) => f.properties.firstSeen <= pass.date);
  const today = new Date().toISOString().slice(0, 10);
  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/80 backdrop-blur-[2px] print:static print:bg-white" role="dialog" aria-modal aria-label={t(lang, "reportTitle")}>
      <div className="no-print sticky top-0 flex justify-end gap-2 p-4">
        <button onClick={() => window.print()} className="bg-foreground px-4 py-2 text-[16px] text-black hover:bg-white">
          {lang === "es" ? "Imprimir o guardar PDF" : "Print or save PDF"}
        </button>
        {shareUrl && (
          <button onClick={share} className="border border-border-strong bg-black px-4 py-2 text-[16px] hover:bg-secondary" aria-live="polite">
            {copied ? (es ? "Enlace copiado" : "Link copied") : es ? "Copiar enlace" : "Copy link"}
          </button>
        )}
        <button onClick={onClose} className="border border-border-strong bg-black px-4 py-2 text-[16px] hover:bg-secondary">
          {t(lang, "close")}
        </button>
      </div>
      <article className="mx-auto mb-16 max-w-[760px] bg-[#fbfaf7] px-12 py-12 text-[#111] print:m-0 print:max-w-none print:p-0">
        <header className="flex items-baseline justify-between border-b border-[#111] pb-3">
          <div>
            <div className="text-[15px] italic">Town Lens</div>
            <h1 className="text-[34px] italic leading-tight">{t(lang, "reportTitle")}</h1>
          </div>
          <div className="text-right font-mono text-[11px] leading-relaxed">
            {t(lang, "record").toUpperCase()} {pass.n}
            <br />
            NISAR {passCode(pass)}
            <br />
            {t(lang, "generated")} {today}
          </div>
        </header>
        <p className="mt-4 text-[16px]">{isFlagship() ? t(lang, "reportFor") : es ? `Para: la comunidad y la autoridad que maneja ${site.place}` : `For: the community and the agency that manages ${site.place}`}</p>
        <p className="text-[16px]">{isFlagship() ? (es ? "Refugio Nacional de Vida Silvestre Caño Negro, sitio Ramsar" : "Caño Negro National Wildlife Refuge, Ramsar site") : `${site.name}, ${site.country}`}</p>

        <section className="mt-6 grid grid-cols-[1fr_auto] gap-x-6 border-y border-[#111] py-4">
          <div>
            <div className="text-[56px] leading-none lnum">
              {pct < 0 ? "−" : pct > 0 ? "+" : ""}
              {Math.abs(pct)}%
              {/* a printed copy can travel without the app around it, so the sample label sits on the figure itself */}
              {figures(pass).isSample && (
                <span className="ml-3 border border-[#111] px-1.5 py-px align-[14px] text-[13px] not-italic">{t(lang, "sampleBadge")}</span>
              )}
            </div>
            <div className="mt-1 text-[17px]">{t(lang, "vsNormal")}</div>
          </div>
          <dl className="grid grid-cols-[auto_auto] content-start gap-x-4 gap-y-1 text-[15px]">
            <dt className="italic">{t(lang, "pass")}</dt>
            <dd className="text-right">{fmtDate(lang, pass.date)}</dd>
            <dt className="italic">{t(lang, "totalWater")}</dt>
            <dd className="text-right font-mono text-[13px]">{fmtNum(lang, totalHa(pass))} ha</dd>
            <dt className="italic">{t(lang, "normalRange")}</dt>
            <dd className="text-right font-mono text-[13px]">
              {fmtNum(lang, figures(pass).normalLowHa)}–{fmtNum(lang, figures(pass).normalHighHa)} ha
            </dd>
            {prev && (
              <>
                <dt className="italic">{t(lang, "sincePrev")}</dt>
                <dd className="text-right font-mono text-[13px]">
                  {(() => {
                    const d = totalHa(pass) - totalHa(prev);
                    return d > 0 ? `+${fmtNum(lang, d)}` : d < 0 ? `−${fmtNum(lang, Math.abs(d))}` : "0";
                  })()}{" "}
                  ha
                </dd>
              </>
            )}
          </dl>
        </section>

        {(isFlagship() || flags.length > 0) && (
          <>
        <h2 className="mt-6 text-[22px] italic">
          {t(lang, "flags")}
          {flagsAreExamples() && <span className="ml-3 border border-[#111] px-1.5 py-px align-[3px] text-[13px] not-italic">{t(lang, "sampleFlag")}</span>}
        </h2>
        <table className="mt-2 w-full border-collapse text-[15px]">
          <thead>
            <tr className="border-b border-[#111] text-left">
              <th className="py-1 font-normal italic">ID</th>
              <th className="py-1 font-normal italic">ha</th>
              <th className="py-1 font-normal italic">{lang === "es" ? "Desde" : "Since"}</th>
              <th className="py-1 font-normal italic">{lang === "es" ? "Centro (lat, lon)" : "Centre (lat, lon)"}</th>
            </tr>
          </thead>
          <tbody>
            {flags.map((f) => (
              <tr key={f.properties.id} className="border-b border-[#ccc]">
                <td className="py-1.5 font-mono text-[13px]">{f.properties.id}</td>
                <td className="py-1.5 font-mono text-[13px]">{f.properties.hectares}</td>
                <td className="py-1.5">{fmtDate(lang, f.properties.firstSeen)}</td>
                <td className="py-1.5 font-mono text-[12px]">
                  {f.properties.centroid[1].toFixed(4)}, {f.properties.centroid[0].toFixed(4)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-2 text-[15px] italic">{t(lang, "verify")}.</p>
          </>
        )}

        {stats.length > 0 && (
          <>
            <h2 className="mt-6 text-[22px] italic">{es ? "Áreas dibujadas" : "Drawn areas"}</h2>
            <table className="mt-2 w-full border-collapse text-[15px]">
              <thead>
                <tr className="border-b border-[#111] text-left">
                  <th className="py-1 font-normal italic"></th>
                  {stats.map((x) => (
                    <th key={x.id} className="py-1 text-right font-mono text-[13px] font-normal">{x.id}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(
                  [
                    [es ? "Superficie" : "Area", (a: AreaStats) => `${fmtNum(lang, a.areaHa)} ha`],
                    [es ? "Con agua alguna vez, 1984 a 2021" : "Ever wet, 1984 to 2021", (a: AreaStats) => `${fmtNum(lang, a.everWetHa)} ha`],
                    [es ? "Agua casi siempre" : "Wet almost always", (a: AreaStats) => `${fmtNum(lang, a.mostlyWetHa)} ha`],
                    [es ? "Altura media del suelo" : "Mean ground height", (a: AreaStats) => `${fmtNum(lang, a.elevMean)} m`],
                    [es ? "En el refugio" : "Inside the refuge", (a: AreaStats) => `${a.refugePct}%`],
                  ] as const
                ).map(([k, v]) => (
                  <tr key={k} className="border-b border-[#ccc]">
                    <td className="py-1.5 italic">{k}</td>
                    {stats.map((x) => (
                      <td key={x.id} className="py-1.5 text-right font-mono text-[13px]">{v(x.s)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}

        {(flow || canal) && (
          <>
            <h2 className="mt-6 text-[22px] italic">{es ? "Simulación" : "Simulation"}</h2>
            {flow && flow.reached !== "already" && (
              <p className="mt-1 text-[15px]">
                {es
                  ? `El agua del punto ${flow.path[0][1].toFixed(4)}, ${flow.path[0][0].toFixed(4)} recorre unos ${flow.km.toFixed(1)} km y baja ${flow.dropM.toFixed(1)} m hasta agua que está casi todos los años.`
                  : `Water from ${flow.path[0][1].toFixed(4)}, ${flow.path[0][0].toFixed(4)} travels about ${flow.km.toFixed(1)} km and drops ${flow.dropM.toFixed(1)} m to water that is there most years.`}
              </p>
            )}
            {canal && (
              <p className="mt-1 text-[15px]">
                {es
                  ? `Un canal de ${canal.lengthKm.toFixed(2)} km con fondo a ${canal.bedM.toFixed(1)} m podría drenar unas ${fmtNum(lang, canal.atRiskHa)} ha de humedal (${fmtNum(lang, canal.mostlyWetHa)} ha que se inundan casi siempre).${site.country === "Costa Rica" ? " Drenar o rellenar un humedal está prohibido en Costa Rica (Ley 7554, art. 45)." : ""}`
                  : `A ${canal.lengthKm.toFixed(2)} km canal with its bed at ${canal.bedM.toFixed(1)} m could drain about ${fmtNum(lang, canal.atRiskHa)} ha of wetland (${fmtNum(lang, canal.mostlyWetHa)} ha that floods almost every year).${site.country === "Costa Rica" ? " Draining or filling a wetland is prohibited in Costa Rica (Law 7554, art. 45)." : ""}`}
              </p>
            )}
            <p className="mt-1 text-[14px] italic">{es ? "Simulación simplificada sobre la altura del suelo (Copernicus DEM) y la historia del agua (JRC); no es un modelo hidrológico." : "A simplified simulation on ground height (Copernicus DEM) and water history (JRC); not a hydrological model."}</p>
          </>
        )}

        <h2 className="mt-6 text-[22px] italic">{t(lang, "limits")}</h2>
        <ul className="mt-1 list-disc pl-5 text-[15px]">
          {(["limitDepth", "limitDrain", "limitGap", "limitTruth"] as const).map((k) => (
            <li key={k}>{t(lang, k)}</li>
          ))}
        </ul>

        <h2 className="mt-6 text-[22px] italic">{t(lang, "sources")}</h2>
        <p className="mt-1 break-all font-mono text-[11px] leading-relaxed">{pass.id}</p>
        <p className="font-mono text-[11px]">NASA ASF DAAC ({pass.crid}), NASA OPERA DSWx, OpenStreetMap</p>

        <p className="mt-8 border-t border-[#111] pt-3 text-[14px] italic">{isSample ? `${t(lang, "sampleBadge")}. ${t(lang, "sampleNote")}` : t(lang, "measuredNote")}</p>
        {shareUrl && <p className="mt-1 break-all font-mono text-[10.5px] text-[#555]">{shareUrl}</p>}
      </article>
    </div>
  );
}
