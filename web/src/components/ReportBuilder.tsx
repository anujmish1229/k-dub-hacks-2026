// "Create report": pick what goes in from everything the site has (left), and the printable report rebuilds
// itself from the ticks (right). Maps are drawn as images (lib/reportMap.ts) so they print; charts are SVG.
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { indicator661, plain } from "../lib/plain";
import { means661, meansDrainage, meansPass, meansRisk, meansTurbidity, residentsText } from "../lib/meaning";
import { clearDayFor, loadTurbidity, type Turbidity } from "../lib/turbidity";
import { figures, flagsAreExamples, passCode, passes, pctVsNormal, previousSameTrack, siteFlags, totalHa, type Pass } from "../data";
import { steps } from "../data/steps";
import { fmtDate, fmtNum, t, type Lang } from "../i18n";
import { areaStats, loadGrids, type AreaStats, type Grids, type Ring } from "../lib/area";
import { fixFeatures, planFix, type FixPlan } from "../lib/fix";
import { changeUrl, gridCellHa, loadHistory, outlook as buildOutlook, type History } from "../lib/frames";
import { findHotspots, hotspotFeatures, hotspotImage, type Hotspot, type Hotspots } from "../lib/risk";
import { occurrenceImage, reportMap, type MapLayer } from "../lib/reportMap";
import { isFlagship, site } from "../lib/site";
import type { CanalResult, FlowResult } from "../lib/sim";
import type { ProfilePoint } from "../model/Terrain3D";
import { loadRivers } from "./Panels";

type Props = {
  lang: Lang;
  pass: Pass;
  onClose: () => void;
  shareUrl?: string;
  areas?: { A?: Ring; B?: Ring };
  flow?: FlowResult | null;
  canal?: (CanalResult & { image?: string }) | null;
  /** the canal as drawn (the result itself keeps only its effect) */
  canalLine?: [number, number][] | null;
  profile?: { pts: ProfilePoint[]; km: number } | null;
};

type Loaded = {
  g: Grids;
  hs: Hotspots;
  hist: History | null;
  drains: { id: string; ha: number; since: string; ring: number[][]; plan: FixPlan | null }[];
  areaStats: { id: "A" | "B"; s: AreaStats }[];
  change: { url: string; gainedHa: number; lostHa: number } | null;
  turb: Turbidity | null;
};

type Item = { id: string; group: string; label: string; available: boolean; why?: string; on: boolean };

// Kept outside the component: printing narrows the page, the app switches to its phone layout and the builder is
// mounted again; without this the printout came out with the default ticks and maps still "drawing".
const memo: { passId: string | null; data: Loaded | null; picked: Record<string, boolean>; maps: Record<string, string> } = { passId: null, data: null, picked: {}, maps: {} };

export function ReportBuilder({ lang, pass, onClose, shareUrl, areas, flow, canal, canalLine, profile }: Props) {
  const es = lang === "es";
  const L = (e: string, s: string) => (es ? s : e);
  if (memo.passId !== pass.id) Object.assign(memo, { passId: pass.id, data: null, picked: {}, maps: {} });
  const [data, setDataState] = useState<Loaded | null>(memo.data);
  const setData = (d: Loaded) => {
    memo.data = d;
    setDataState(d);
  };
  const prev = previousSameTrack(pass);
  const said = plain(lang, pass);
  const ind = indicator661(pass, data?.hist ?? null);

  // everything the report can draw on, loaded once when the builder opens
  useEffect(() => {
    if (memo.data) return;
    let live = true;
    (async () => {
      const [g, rivers, hist, turb] = await Promise.all([loadGrids(), loadRivers(), loadHistory(), loadTurbidity()]);
      const hs = await findHotspots(pass, g, rivers);
      const drains = siteFlags()
        .features.filter((f) => f.properties.firstSeen <= pass.date)
        .map((f) => ({ id: f.properties.id, ha: f.properties.hectares, since: f.properties.firstSeen, ring: f.geometry.coordinates[0], plan: planFix(g, f.geometry.coordinates[0] as Ring, rivers) }));
      const aStats = (["A", "B"] as const).filter((k) => areas?.[k]).map((id) => ({ id, s: areaStats(g, areas![id]!) }));
      const a = prev ? figures(prev).overlay : null;
      const b = figures(pass).overlay;
      const ch = a && b ? await changeUrl(a, b) : null;
      if (live)
        setData({
          g,
          hs,
          hist,
          drains,
          areaStats: aStats,
          change: ch ? { url: ch.url, gainedHa: Math.round(ch.gainedPx * gridCellHa()), lostHa: Math.round(ch.lostPx * gridCellHa()) } : null,
          turb,
        });
    })();
    return () => {
      live = false;
    };
  }, [pass.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // what the field office's crews found on the ground, and the drinking-water results on file (public: no names)
  const [field, setField] = useState<FieldRecord | null>(null);
  useEffect(() => {
    Promise.all([fetch("/api/ops/record").then((r) => (r.ok ? r.json() : { checks: [] })), fetch("/api/ops/tests").then((r) => (r.ok ? r.json() : { tests: [] }))])
      .then(([a, b]) => setField({ checks: a.checks ?? [], tests: b.tests ?? [] }))
      .catch(() => setField({ checks: [], tests: [] }));
  }, []);

  const hsCount = data ? data.hs.drying.length + data.hs.farms.length + data.hs.homes.length : 0;
  const items: Item[] = useMemo(() => {
    const d = data;
    const G = { sum: L("Summary", "Resumen"), maps: L("Maps", "Mapas"), time: L("Over time", "En el tiempo"), fix: L("Problems and solutions", "Problemas y soluciones"), work: L("Your work", "Su trabajo"), people: L("For people", "Para la gente"), bg: L("Background", "Contexto") };
    return [
      { id: "headline", group: G.sum, label: L("Water against normal (the big number)", "Agua respecto a lo normal (el número grande)"), available: true, on: true },
      { id: "plain", group: G.sum, label: L("In plain words (the app's sentence)", "En palabras sencillas (la frase de la app)"), available: true, on: true },
      { id: "sdg661", group: G.sum, label: L("SDG 6.6.1: water extent against the 2024 baseline", "ODS 6.6.1: extensión del agua contra la línea base de 2024"), available: !!d?.hist && !!indicator661(pass, d.hist), why: L("no baseline map for this month", "sin mapa base para este mes"), on: true },
      { id: "numbers", group: G.sum, label: L("Water numbers for this pass", "Cifras de agua de esta pasada"), available: true, on: true },
      { id: "mapNow", group: G.maps, label: L("Map: water on this pass", "Mapa: el agua en esta pasada"), available: !!figures(pass).overlay, why: L("no radar map for this pass", "sin mapa de radar"), on: true },
      { id: "mapChange", group: G.maps, label: L("Map: what changed since the previous pass", "Mapa: qué cambió desde la pasada anterior"), available: !!d?.change, why: L("no earlier pass on this track", "sin pasada anterior en esta órbita"), on: false },
      { id: "mapHistory", group: G.maps, label: L("Map: how often it has been wet", "Mapa: qué tan seguido ha tenido agua"), available: true, on: false },
      { id: "chart", group: G.time, label: L("Chart: water month by month, with the normal", "Gráfico: agua mes a mes, con lo normal"), available: !!d?.hist?.frames.length, why: L("no monthly maps yet", "aún sin mapas mensuales"), on: true },
      { id: "outlook", group: G.time, label: L("The next three months (outlook)", "Los próximos tres meses (perspectiva)"), available: !!d?.hist && !!buildOutlook(d.hist), why: L("no monthly maps yet", "aún sin mapas mensuales"), on: false },
      { id: "passes", group: G.time, label: L("Table: every radar pass", "Tabla: todas las pasadas"), available: passes.length > 0, on: false },
      { id: "risk", group: G.fix, label: L("At risk: places losing water or needing it, with solutions", "En riesgo: lugares sin agua o que la necesitan, con soluciones"), available: hsCount > 0, why: L("nothing stands out on this pass", "nada destaca en esta pasada"), on: hsCount > 0 },
      { id: "drainage", group: G.fix, label: flagsAreExamples() ? L("Possible drainage and how to fix it (examples)", "Posible drenaje y cómo arreglarlo (ejemplos)") : L("Possible drainage and how to fix it", "Posible drenaje y cómo arreglarlo"), available: !!d?.drains.length, why: L("none marked on this pass", "ninguno marcado en esta pasada"), on: false },
      { id: "turbidity", group: G.fix, label: L("Water-quality signal on clear days (SDG 6.3)", "Señal de calidad del agua en días despejados (ODS 6.3)"), available: !!d?.turb && !!clearDayFor(d.turb, pass.date), why: L("no clear day measured", "sin días despejados medidos"), on: false },
      { id: "field", group: G.fix, label: L("Field checks: what the crews found on the ground", "Revisiones en el terreno: lo que encontró el personal"), available: !!(field?.checks.length || field?.tests.length), why: L("no closed field checks yet", "aún sin revisiones cerradas"), on: !!field?.checks.length },
      { id: "drinking", group: G.fix, label: L("Drinking-water risk at homes", "Riesgo para el agua potable en las casas"), available: !!d?.g.risk.length, why: L("no survey here", "sin encuesta aquí"), on: false },
      { id: "areas", group: G.work, label: L("The areas you drew", "Las áreas que dibujó"), available: !!areas?.A, why: L("draw one with Select area", "dibuje una con Seleccionar área"), on: !!areas?.A },
      { id: "sim", group: G.work, label: L("Your what-if results (water route, canal)", "Sus simulaciones (ruta del agua, canal)"), available: !!(flow || canal), why: L("run one with Simulate", "haga una con Simular"), on: !!(flow || canal) },
      { id: "profile", group: G.work, label: L("Cross-section from the 3D model", "Corte del modelo 3D"), available: !!profile?.pts.length, why: L("open the 3D view first", "abra primero la vista 3D"), on: false },
      { id: "residents", group: G.people, label: L("A plain-language summary for residents", "Un resumen sencillo para los vecinos"), available: true, on: false },
      { id: "how", group: G.people, label: L("How we know: the four layers", "Cómo lo sabemos: las cuatro capas"), available: true, on: false },
      { id: "limits", group: G.bg, label: L("Limits", "Límites"), available: true, on: true },
      { id: "sources", group: G.bg, label: L("Sources and record ID", "Fuentes e identificador"), available: true, on: true },
      { id: "link", group: G.bg, label: L("Link to this view", "Enlace a esta vista"), available: !!shareUrl, on: !!shareUrl },
    ];
  }, [data, lang, areas, flow, canal, profile, shareUrl, field]); // eslint-disable-line react-hooks/exhaustive-deps

  // the ticks: defaults until the person changes one
  const [picked, setPickedState] = useState<Record<string, boolean>>(memo.picked);
  const setPicked = (fn: (p: Record<string, boolean>) => Record<string, boolean>) =>
    setPickedState((p) => {
      const n = fn(p);
      memo.picked = n;
      return n;
    });
  const on = (id: string) => {
    const it = items.find((x) => x.id === id);
    return !!it?.available && (picked[id] ?? it.on);
  };
  const toggle = (id: string) => setPicked((p) => ({ ...p, [id]: !on(id) }));
  const setAll = (v: boolean) => setPicked(() => Object.fromEntries(items.map((x) => [x.id, v])));

  // maps, drawn only once they are ticked
  const [maps, setMapsState] = useState<Record<string, string>>(memo.maps);
  const setMaps = (fn: (m: Record<string, string>) => Record<string, string>) =>
    setMapsState((m) => {
      const n = fn(m);
      memo.maps = n;
      return n;
    });
  const hotspotLayer = (hs: Hotspots): MapLayer => {
    const all: Hotspot[] = [...hs.drying, ...hs.farms, ...hs.homes];
    const feats: GeoJSON.Feature[] = [];
    const seen = new Set<string>();
    for (const h of all)
      for (const f of hotspotFeatures(hs, h, (p) => fixFeatures(p, lang), lang).features) {
        const k = JSON.stringify(f.geometry) + f.properties?.kind;
        if (f.properties?.kind === "focus" || seen.has(k)) continue;
        seen.add(k);
        feats.push(f);
      }
    return { image: data ? hotspotImage(data.g, hs, null) : null, features: { type: "FeatureCollection", features: feats } };
  };
  useEffect(() => {
    if (!data) return;
    const want: Record<string, () => MapLayer[]> = {
      mapNow: () => [{ image: figures(pass).overlay }],
      mapChange: () => [{ image: data.change?.url }],
      mapHistory: () => [{ image: occurrenceImage(data.g.w, data.g.h, data.g.occ) }],
      risk: () => [hotspotLayer(data.hs)],
      drainage: () => [
        {
          polygons: data.drains.map((d) => ({ ring: d.ring, tone: "ochre", label: d.id })),
          features: { type: "FeatureCollection", features: data.drains.flatMap((d) => (d.plan ? fixFeatures(d.plan, lang).features : [])) },
        },
      ],
      drinking: () => [
        {
          features: {
            type: "FeatureCollection",
            features: data.g.risk
              .filter((r) => r.risk !== "low")
              .map((r) => ({ type: "Feature", properties: { kind: r.risk === "high" ? "home-high" : "home-medium" }, geometry: { type: "Point", coordinates: [r.lon, r.lat] } })),
          },
        },
      ],
      areas: () => [{ polygons: (["A", "B"] as const).filter((k) => areas?.[k]).map((k) => ({ ring: areas![k]!, tone: "bone", label: k })) }],
      sim: () => [
        {
          image: canal?.image ?? null,
          features: {
            type: "FeatureCollection",
            features: [
              ...(flow ? [{ type: "Feature" as const, properties: { kind: "path" }, geometry: { type: "LineString" as const, coordinates: flow.path } }] : []),
              ...(canalLine ? [{ type: "Feature" as const, properties: { kind: "canal" }, geometry: { type: "LineString" as const, coordinates: canalLine } }] : []),
            ],
          },
        },
      ],
    };
    let live = true;
    for (const [id, layers] of Object.entries(want)) {
      const key = `${id}:${lang}`;
      if (!on(id) || maps[key]) continue;
      reportMap(layers()).then((url) => live && setMaps((m) => ({ ...m, [key]: url })));
    }
    return () => {
      live = false;
    };
  }, [data, picked, items, lang]); // eslint-disable-line react-hooks/exhaustive-deps

  const [copied, setCopied] = useState(false);
  const copy = async () => {
    if (!shareUrl) return;
    await navigator.clipboard.writeText(shareUrl).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  // ---------------------------------------------------------------- the paper
  const f = figures(pass);
  const pct = pctVsNormal(pass);
  const verdict = f.compareHa < f.normalLowHa ? t(lang, "verdictDrier") : f.compareHa > f.normalHighHa ? t(lang, "verdictWetter") : t(lang, "verdictNormal");
  const n0 = (v: number) => fmtNum(lang, Math.round(v));
  const n1 = (v: number) => v.toLocaleString(es ? "es-CR" : "en-US", { maximumFractionDigits: 1 });
  const signed = (v: number) => (v > 0 ? `+${n0(v)}` : v < 0 ? `−${n0(Math.abs(v))}` : "0");
  // what a section means for the people who live there, printed under it
  const Means = ({ children }: { children: ReactNode }) => (
    <p className="mt-2 break-inside-avoid border-l-2 border-[#111] pl-3 text-[14.5px] leading-snug">
      <span className="font-mono text-[11px] uppercase tracking-wide">{L("What it means for residents", "Qué significa para los vecinos")}</span>
      <br />
      {children}
    </p>
  );
  const H2 = ({ children }: { children: ReactNode }) => <h2 className="mt-7 break-after-avoid text-[22px] italic">{children}</h2>;
  const MapFig = ({ id, caption }: { id: string; caption: string }) => (
    <figure className="mt-2 break-inside-avoid">
      {maps[`${id}:${lang}`] ? <img src={maps[`${id}:${lang}`]} alt={caption} className="mx-auto max-h-[560px] w-auto max-w-full border border-[#111] print:max-h-[6.2in]" /> : <div className="grid aspect-[4/3] w-full place-items-center border border-dashed border-[#999] text-[14px] italic text-[#666]">{L("Drawing the map…", "Dibujando el mapa…")}</div>}
      <figcaption className="mt-1 text-[13.5px] italic text-[#444]">{caption}</figcaption>
    </figure>
  );
  const fixSentence = (p: FixPlan | null) => {
    if (!p) return "";
    const r = p.redirect;
    const parts: string[] = [];
    if (r?.plausible) {
      const src = r.sourceName ?? L("year-round water", "agua permanente");
      parts.push(
        r.kind === "breach"
          ? L(`1. Reconnect the ${src}: it runs at the edge, ${n1(r.headM)} m higher, behind a bank about ${n1(r.maxCutM)} m high; open a gap.`, `1. Reconectar ${src}: pasa junto al área, ${n1(r.headM)} m más alto, detrás de un borde de unos ${n1(r.maxCutM)} m; abrir un paso.`)
          : L(`1. Channel from the ${src}, ${n1(r.km)} km to the ${r.bearing}, ${n1(r.headM)} m higher; at most ${n1(r.maxCutM)} m deep, by gravity.`, `1. Canal desde ${src}, a ${n1(r.km)} km, ${n1(r.headM)} m más alto; hasta ${n1(r.maxCutM)} m de hondo, por gravedad.`),
      );
    } else parts.push(L("Bringing water in by gravity doesn't work here.", "Traer agua por gravedad no funciona aquí."));
    if (p.outlet) parts.push(L(`${r?.plausible ? "2" : "1"}. Plug or weir where it drains out (${p.outlet.at[1].toFixed(4)}, ${p.outlet.at[0].toFixed(4)}).`, `${r?.plausible ? "2" : "1"}. Tapón o presa vertedora donde sale el agua (${p.outlet.at[1].toFixed(4)}, ${p.outlet.at[0].toFixed(4)}).`));
    return parts.join(" ");
  };
  const residents = residentsText(lang, pass, data?.hist ?? null, said.sentence, said.trend, flagsAreExamples() ? 0 : (data?.drains.length ?? 0));

  const paper = (
    <article className="mx-auto max-w-[780px] bg-[#fbfaf7] px-12 py-12 text-[#111] print:max-w-none print:p-0">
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
          {t(lang, "generated")} {new Date().toISOString().slice(0, 10)}
        </div>
      </header>
      <p className="mt-4 text-[16px]">{isFlagship() ? t(lang, "reportFor") : L(`For: the community and the agency that manages ${site.place}`, `Para: la comunidad y la autoridad que maneja ${site.place}`)}</p>
      <p className="text-[16px]">{isFlagship() ? L("Caño Negro National Wildlife Refuge, Ramsar site", "Refugio Nacional de Vida Silvestre Caño Negro, sitio Ramsar") : `${site.name}${site.country ? `, ${site.country}` : ""}`}</p>

      {on("headline") && (
        <section className="mt-6 border-y border-[#111] py-4">
          <div className="text-[56px] leading-none lnum">
            {pct < 0 ? "−" : pct > 0 ? "+" : ""}
            {Math.abs(pct)}%{f.isSample && <span className="ml-3 border border-[#111] px-1.5 py-px align-[14px] text-[13px]">{t(lang, "sampleBadge")}</span>}
          </div>
          <div className="mt-1 text-[17px]">{t(lang, "vsNormal")}</div>
          <p className="mt-2 text-[17px]">{verdict}</p>
        </section>
      )}

      {on("plain") && (
        <section className="mt-4">
          <p className="text-[21px] italic leading-snug">{said.sentence}</p>
          {said.trend && <p className="text-[17px] italic">{said.trend}</p>}
          {!es && isFlagship() && <p className="mt-1 text-[14px] italic text-[#444]">“{plain("es", pass).sentence}{plain("es", pass).trend ? ` ${plain("es", pass).trend}` : ""}”</p>}
          <Means>{meansPass(lang, pass, data?.hist ?? null)}</Means>
        </section>
      )}

      {on("sdg661") && ind && (
        <section className="mt-4 border-y border-[#111] py-3">
          <div className="flex items-baseline justify-between">
            <span className="font-mono text-[13px] uppercase">{L("SDG indicator 6.6.1", "Indicador ODS 6.6.1")}</span>
            <span className="text-[28px] lnum">
              {ind.pct > 0 ? "+" : ind.pct < 0 ? "−" : ""}
              {Math.abs(ind.pct)}%
            </span>
          </div>
          <p className="text-[15px]">
            {L(
              `Water extent against the ${ind.baseMonth.slice(0, 4)} baseline: ${n0(ind.nowHa)} ha of open water on this pass, ${n0(ind.baseHa)} ha in the same month of ${ind.baseMonth.slice(0, 4)} (NASA OPERA, the first year of monthly maps).`,
              `Extensión del agua contra la línea base de ${ind.baseMonth.slice(0, 4)}: ${n0(ind.nowHa)} ha de agua abierta en esta pasada, ${n0(ind.baseHa)} ha en el mismo mes de ${ind.baseMonth.slice(0, 4)} (NASA OPERA, el primer año de mapas mensuales).`,
            )}
          </p>
          <Means>{means661(lang, ind)}</Means>
        </section>
      )}

      {on("numbers") && (
        <>
          <H2>{L("This pass in numbers", "Esta pasada en cifras")}</H2>
          <dl className="mt-2 grid grid-cols-[1fr_auto] gap-x-6 gap-y-1 text-[15px]">
            {(
              [
                [t(lang, "pass"), `${fmtDate(lang, pass.date)}, ${pass.time} UTC, ${passCode(pass)}`],
                [L("Open water", "Agua abierta"), `${n0(f.openWaterHa)} ha`],
                [L("Water under vegetation", "Agua bajo vegetación"), `${n0(f.vegWaterHa)} ha`],
                [t(lang, "normalRange"), `${n0(f.normalLowHa)}–${n0(f.normalHighHa)} ha`],
                ...(prev ? [[t(lang, "sincePrev"), `${signed(totalHa(pass) - totalHa(prev))} ha`]] : []),
                ...(pass.measured ? [[L("Area covered", "Área cubierta"), `${Math.round(pass.measured.coverage * 100)}%`]] : []),
                [L("Agreement with NASA OPERA", "Acuerdo con NASA OPERA"), f.f1 !== null ? `F1 ${f.f1.toFixed(2)}` : L("no usable map within 3 days", "sin mapa útil en ±3 días")],
              ] as [string, string][]
            ).map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="italic">{k}</dt>
                <dd className="text-right font-mono text-[13px]">{v}</dd>
              </div>
            ))}
          </dl>
        </>
      )}

      {on("mapNow") && (
        <>
          <H2>{L("Water on this pass", "El agua en esta pasada")}</H2>
          <MapFig id="mapNow" caption={L(`NISAR radar, ${fmtDate(lang, pass.date)}: blue is open water, light blue is water under vegetation. Dashed line: the site outline.`, `Radar NISAR, ${fmtDate(lang, pass.date)}: azul es agua abierta, celeste es agua bajo vegetación. Línea punteada: el límite del sitio.`)} />
        </>
      )}

      {on("mapChange") && data?.change && (
        <>
          <H2>{L("What changed", "Qué cambió")}</H2>
          <MapFig
            id="mapChange"
            caption={L(
              `Since ${fmtDate(lang, prev!.date)} (same track): ${n0(data.change.gainedHa)} ha of new water (blue), ${n0(data.change.lostHa)} ha lost (ochre hatching).`,
              `Desde el ${fmtDate(lang, prev!.date)} (misma órbita): ${n0(data.change.gainedHa)} ha de agua nueva (azul), ${n0(data.change.lostHa)} ha perdidas (rayado ocre).`,
            )}
          />
        </>
      )}

      {on("mapHistory") && (
        <>
          <H2>{L("How often it has been wet", "Qué tan seguido ha tenido agua")}</H2>
          <MapFig id="mapHistory" caption={L(`Darker blue: water in more of the record (${isFlagship() ? "JRC, 1984 to 2021" : "the site's water history"}).`, `Azul más fuerte: agua en más años del registro (${isFlagship() ? "JRC, 1984 a 2021" : "la historia del agua del sitio"}).`)} />
        </>
      )}

      {on("chart") && data?.hist && <MonthChart lang={lang} hist={data.hist} withOutlook={on("outlook")} />}

      {on("outlook") && data?.hist && (() => {
        const o = buildOutlook(data.hist);
        if (!o) return null;
        return (
          <>
            <H2>{L("The next three months", "Los próximos tres meses")}</H2>
            <table className="mt-2 w-full border-collapse text-[15px]">
              <tbody>
                {o.months.map((m) => (
                  <tr key={m.month} className="border-b border-[#ccc]">
                    <td className="py-1.5">{new Date(Number(m.month.slice(0, 4)), Number(m.month.slice(5, 7)) - 1, 15).toLocaleDateString(es ? "es-CR" : "en-US", { month: "long", year: "numeric" })}</td>
                    <td className="py-1.5 text-right font-mono text-[13px]">
                      ~{n0(m.expectedHa)} ha <span className="text-[#666]">({n0(m.lowHa)}–{n0(m.highHa)})</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-1 text-[14px] italic">{L("An outlook from the monthly normal and today's difference from it; not a weather forecast.", "Una perspectiva a partir de lo normal del mes y la diferencia de hoy; no es un pronóstico del tiempo.")}</p>
          </>
        );
      })()}

      {on("passes") && (
        <>
          <H2>{L("Every radar pass", "Todas las pasadas")}</H2>
          <table className="mt-2 w-full border-collapse text-[13.5px]">
            <thead>
              <tr className="border-b border-[#111] text-left">
                {[L("Date", "Fecha"), L("Track", "Órbita"), L("Open", "Abierta"), L("Under veg.", "Bajo veg."), L("vs normal", "vs normal"), "F1"].map((h) => (
                  <th key={h} className="py-1 pr-2 font-normal italic">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {passes.map((p) => {
                const q = figures(p);
                const v = pctVsNormal(p);
                return (
                  <tr key={p.id} className={`border-b border-[#ddd] ${p.id === pass.id ? "font-semibold" : ""}`}>
                    <td className="py-1 pr-2">{fmtDate(lang, p.date)}</td>
                    <td className="py-1 pr-2 font-mono">{passCode(p)}</td>
                    <td className="py-1 pr-2 font-mono">{n0(q.openWaterHa)}</td>
                    <td className="py-1 pr-2 font-mono">{n0(q.vegWaterHa)}</td>
                    <td className="py-1 pr-2 font-mono">{v > 0 ? "+" : v < 0 ? "−" : ""}{Math.abs(v)}%</td>
                    <td className="py-1 font-mono">{q.f1 !== null ? q.f1.toFixed(2) : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </>
      )}

      {on("risk") && data && (
        <>
          <H2>{L("At risk, and what could be done", "En riesgo, y qué se puede hacer")}</H2>
          <MapFig id="risk" caption={L("Each place losing its water in its own colour (D1, D2…). Green: crops far from water. Red and amber: homes at drinking-water risk. Numbered labels are the steps of each plan; arrows show which way the water goes.", "Cada lugar que pierde su agua en su propio color (D1, D2…). Verde: cultivos lejos del agua. Rojo y ámbar: casas con riesgo para el agua potable. Las etiquetas numeradas son los pasos de cada plan; las flechas muestran hacia dónde va el agua.")} />
          <ul className="mt-3 space-y-2 text-[15px]">
            {data.hs.drying.map((z) => (
              <li key={z.id}>
                <b>{z.id}</b>: {L(`${n0(z.ha)} ha losing its water: wet in this month in past years, dry on this pass and the one before.`, `${n0(z.ha)} ha perdiendo su agua: con agua en este mes en años anteriores, seca en esta pasada y en la anterior.`)} {fixSentence(z.plan)}
              </li>
            ))}
            {data.hs.farms.map((x) => (
              <li key={x.id}>
                <b>{x.id}</b>: {L(`${n0(x.ha)} ha of crops, ${n1(x.km)} km from year-round water.`, `${n0(x.ha)} ha de cultivos, a ${n1(x.km)} km del agua permanente.`)}{" "}
                {x.canal
                  ? L(`1. Gravity canal from the ${x.canal.sourceName ?? "nearest higher water"} (${n1(x.canal.km)} km, ≤ ${n1(x.canal.maxCutM)} m deep).`, `1. Canal por gravedad desde ${x.canal.sourceName ?? "el agua más alta cercana"} (${n1(x.canal.km)} km, hasta ${n1(x.canal.maxCutM)} m).`)
                  : L(`1. A pond at the block's lowest point (${x.pond[1].toFixed(4)}, ${x.pond[0].toFixed(4)}) to store wet-season water; drip irrigation.`, `1. Un estanque en el punto más bajo (${x.pond[1].toFixed(4)}, ${x.pond[0].toFixed(4)}) para guardar el agua de lluvia; riego por goteo.`)}
              </li>
            ))}
            {data.hs.homes.map((h) => {
              const names = [...new Set(h.homes.map((x) => x.name).filter(Boolean))].join(", ");
              return (
                <li key={h.id}>
                  <b>{h.id}</b>: {names || L(`${h.homes.length} homes`, `${h.homes.length} casas`)}, {h.worst === "high" ? L("high", "alto") : L("medium", "medio")} {L("drinking-water risk.", "riesgo para el agua potable.")}{" "}
                  {h.well ? L(`1. A safer well ${n0(h.well.km * 1000)} m away, ${n1(h.well.higherM)} m higher, never flooded since 1984.`, `1. Un pozo más seguro a ${n0(h.well.km * 1000)} m, ${n1(h.well.higherM)} m más alto, nunca inundado desde 1984.`) : ""}{" "}
                  {L("Seal and raise wellheads; test after floods.", "Sellar y elevar las bocas de pozo; analizar después de las crecidas.")}
                </li>
              );
            })}
          </ul>
          {data.hs.drying.length > 0 && <Means>{meansRisk(lang, "drying")}</Means>}
          {data.hs.farms.length > 0 && <Means>{meansRisk(lang, "farm")}</Means>}
        </>
      )}

      {on("drainage") && data && (
        <>
          <H2>
            {t(lang, "flags")} <span className="ml-2 border border-[#111] px-1.5 py-px align-[3px] text-[13px] not-italic">{t(lang, flagsAreExamples() ? "sampleFlag" : "flagCheck")}</span>
          </H2>
          <MapFig id="drainage" caption={L("The marked areas, and how each could be fixed: blue dashed is a channel or a reconnection, ochre is where water drains out.", "Las áreas marcadas y cómo arreglar cada una: azul punteado es un canal o una reconexión, ocre es por donde sale el agua.")} />
          <ul className="mt-3 space-y-2 text-[15px]">
            {data.drains.map((d) => (
              <li key={d.id}>
                <b>{d.id}</b>: {d.ha} ha, {L("since", "desde el")} {fmtDate(lang, d.since)}. {fixSentence(d.plan)}
              </li>
            ))}
          </ul>
          {!flagsAreExamples() && <Means>{meansDrainage(lang, data.drains.length)}</Means>}
        </>
      )}

      {on("turbidity") && data?.turb && (() => {
        const day = clearDayFor(data.turb, pass.date)!;
        const word = day.level === "much-higher" ? L("much cloudier than usual", "mucho más turbia de lo usual") : day.level === "higher" ? L("cloudier than usual", "más turbia de lo usual") : L("about as clear as usual", "como de costumbre");
        return (
          <>
            <H2>
              {L("Water-quality signal (SDG 6.3)", "Señal de calidad del agua (ODS 6.3)")} <span className="ml-2 border border-[#111] px-1.5 py-px align-[3px] text-[13px] not-italic">{L("a signal, not proof", "una señal, no una prueba")}</span>
            </H2>
            <p className="mt-2 text-[15px]">
              {L(`On the clear day closest to this pass (${fmtDate(lang, day.date)}), the water looked ${word}: NDTI ${day.ndti.toFixed(3)}, against a median of ${data.turb.baseline.p50.toFixed(3)} over ${data.turb.baseline.n} clear days.`, `En el día despejado más cercano a esta pasada (${fmtDate(lang, day.date)}), el agua se veía ${word}: NDTI ${day.ndti.toFixed(3)}, contra una mediana de ${data.turb.baseline.p50.toFixed(3)} en ${data.turb.baseline.n} días despejados.`)}
            </p>
            <p className="mt-1 text-[14px] italic">
              {L("Sentinel-2 optical images, cloud-free days only. Not a chemical test: rain-borne sediment, algae or a shallow bottom raise it too. It names no one.", "Imágenes ópticas de Sentinel-2, solo días sin nubes. No es un análisis químico: la lluvia, las algas o el fondo poco profundo también la suben. No señala a nadie.")}
            </p>
            <Means>{meansTurbidity(lang, day.level)}</Means>
          </>
        );
      })()}

      {on("field") && field && (
        <>
          <H2>{L("Field checks", "Revisiones en el terreno")}</H2>
          <p className="mt-1 text-[15px]">
            {L(
              `${field.checks.length} checks closed by the field office. Where the crew recorded the water, it is set against what the radar saw at that spot: agreement is evidence, not proof; a disagreement is a lead.`,
              `${field.checks.length} revisiones cerradas por la oficina de campo. Donde el personal anotó el agua, se compara con lo que vio el radar en ese punto: coincidir es evidencia, no prueba; un desacuerdo es una pista.`,
            )}
          </p>
          {field.checks.length > 0 && (
            <table className="mt-2 w-full border-collapse text-[13px]">
              <thead>
                <tr className="border-b border-[#111] text-left">
                  <th className="py-1 pr-2 font-normal">{L("Job", "Trabajo")}</th>
                  <th className="py-1 pr-2 font-normal">{L("Date", "Fecha")}</th>
                  <th className="py-1 pr-2 font-normal">{L("Place", "Lugar")}</th>
                  <th className="py-1 pr-2 font-normal">{L("Found", "Encontrado")}</th>
                  <th className="py-1 pr-2 font-normal">{L("Ground", "Terreno")}</th>
                  <th className="py-1 font-normal">{L("Radar", "Radar")}</th>
                </tr>
              </thead>
              <tbody>
                {field.checks.map((c) => (
                  <tr key={c.code} className="border-b border-[#ccc]">
                    <td className="py-1 pr-2 font-mono">{c.code}</td>
                    <td className="py-1 pr-2 font-mono">{c.date ?? ""}</td>
                    <td className="py-1 pr-2">{c.place}</td>
                    <td className="py-1 pr-2">{c.outcome === "confirmed" ? L("confirmed", "confirmado") : c.outcome === "not_confirmed" ? L("not confirmed", "no confirmado") : c.outcome ? L("follow-up", "seguimiento") : ""}</td>
                    <td className="py-1 pr-2">{waterWord(lang, c.ground)}</td>
                    <td className={`py-1 ${c.ground && c.radar && c.ground !== c.radar ? "font-bold" : ""}`}>{waterWord(lang, c.radar)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {field.tests.length > 0 && (
            <p className="mt-2 text-[14px]">
              {L("Drinking-water results on file: ", "Resultados de agua potable: ")}
              {field.tests.map((t) => `${t.place} (${t.sampledOn}): ${t.verdict === "meets" ? L("meets the limits", "cumple") : t.verdict === "fails" ? L("fails", "no cumple") : L("incomplete", "incompleto")}`).join("; ")}.
            </p>
          )}
          <p className="mt-1 text-[12px] text-[#555]">{L("From the field office's records (demo data in this deployment). No names, notes or photos are included.", "De los registros de la oficina de campo (datos de demostración en este sitio). No incluye nombres, notas ni fotos.")}</p>
        </>
      )}

      {on("drinking") && data && (
        <>
          <H2>{L("Drinking-water risk at homes", "Riesgo para el agua potable en las casas")}</H2>
          <MapFig id="drinking" caption={L("Red: high risk. Amber: medium risk (homes in flood zones, on low ground, or next to farms).", "Rojo: riesgo alto. Ámbar: riesgo medio (casas en zonas que se inundan, en terreno bajo o junto a cultivos).")} />
          <p className="mt-2 text-[15px]">
            {(["high", "medium", "low"] as const)
              .map((r) => `${data.g.risk.filter((x) => x.risk === r).length} ${r === "high" ? L("high", "alto") : r === "medium" ? L("medium", "medio") : L("low", "bajo")}`)
              .join(", ")}
          </p>
          <Means>{meansRisk(lang, "homes")}</Means>
        </>
      )}

      {on("areas") && data && data.areaStats.length > 0 && (
        <>
          <H2>{L("The areas you drew", "Las áreas que dibujó")}</H2>
          <MapFig id="areas" caption={L("Your areas, A and B.", "Sus áreas, A y B.")} />
          <table className="mt-2 w-full border-collapse text-[15px]">
            <tbody>
              {(
                [
                  [L("Area", "Superficie"), (a: AreaStats) => `${n0(a.areaHa)} ha`],
                  [L("Ever wet", "Con agua alguna vez"), (a: AreaStats) => `${n0(a.everWetHa)} ha`],
                  [L("Wet almost always", "Agua casi siempre"), (a: AreaStats) => `${n0(a.mostlyWetHa)} ha`],
                  [L("Mean ground height", "Altura media del suelo"), (a: AreaStats) => `${n0(a.elevMean)} m`],
                ] as const
              ).map(([k, v]) => (
                <tr key={k} className="border-b border-[#ccc]">
                  <td className="py-1.5 italic">{k}</td>
                  {data.areaStats.map((x) => (
                    <td key={x.id} className="py-1.5 text-right font-mono text-[13px]">
                      {x.id}: {v(x.s)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      {on("sim") && (
        <>
          <H2>{L("What if…", "¿Y si…?")}</H2>
          <MapFig id="sim" caption={L("Blue: where water from the picked spot goes. Ochre: the drawn canal, hatched: the wetland it could drain.", "Azul: hacia dónde va el agua del punto elegido. Ocre: el canal dibujado; rayado: el humedal que podría drenar.")} />
          {flow && flow.reached !== "already" && (
            <p className="mt-2 text-[15px]">{L(`Water from ${flow.path[0][1].toFixed(4)}, ${flow.path[0][0].toFixed(4)} travels about ${flow.km.toFixed(1)} km and drops ${flow.dropM.toFixed(1)} m to water that is there most years.`, `El agua de ${flow.path[0][1].toFixed(4)}, ${flow.path[0][0].toFixed(4)} recorre unos ${flow.km.toFixed(1)} km y baja ${flow.dropM.toFixed(1)} m hasta agua que está casi todos los años.`)}</p>
          )}
          {canal && <p className="mt-1 text-[15px]">{L(`A ${canal.lengthKm.toFixed(2)} km canal with its bed at ${canal.bedM.toFixed(1)} m could drain about ${n0(canal.atRiskHa)} ha of wetland.`, `Un canal de ${canal.lengthKm.toFixed(2)} km con fondo a ${canal.bedM.toFixed(1)} m podría drenar unas ${n0(canal.atRiskHa)} ha de humedal.`)}</p>}
        </>
      )}

      {on("profile") && profile && profile.pts.length > 1 && <ProfileChart lang={lang} pts={profile.pts} km={profile.km} />}

      {on("residents") && (
        <>
          <H2>{L("In plain words", "En palabras sencillas")}</H2>
          <p className="mt-1 text-[16px] leading-relaxed">{residents}</p>
        </>
      )}

      {on("how") && (
        <>
          <H2>{L("How we know", "Cómo lo sabemos")}</H2>
          <ol className="mt-1 space-y-2 text-[15px]">
            {steps.map((s) => (
              <li key={s.numeral}>
                <b>
                  {s.numeral}. {s.title[lang]}.
                </b>{" "}
                {s.method[lang]} <i>{s.reliability[lang]}</i>
              </li>
            ))}
          </ol>
        </>
      )}

      {on("limits") && (
        <>
          <H2>{t(lang, "limits")}</H2>
          <ul className="mt-1 list-disc pl-5 text-[15px]">
            {(["limitDepth", "limitDrain", "limitGap", "limitTruth"] as const).map((k) => (
              <li key={k}>{t(lang, k)}</li>
            ))}
          </ul>
        </>
      )}

      {on("sources") && (
        <>
          <H2>{t(lang, "sources")}</H2>
          <p className="mt-1 break-all font-mono text-[11px] leading-relaxed">{pass.id}</p>
          <p className="font-mono text-[11px]">NASA ASF DAAC ({pass.crid}), NASA OPERA DSWx, JRC Global Surface Water, ESA WorldCover, AWS Terrain Tiles, OpenStreetMap, Esri World Imagery</p>
        </>
      )}

      <p className="mt-8 border-t border-[#111] pt-3 text-[14px] italic">{f.isSample ? `${t(lang, "sampleBadge")}. ${t(lang, "sampleNote")}` : t(lang, "measuredNote")}</p>
      {on("link") && shareUrl && <p className="mt-1 break-all font-mono text-[10.5px] text-[#555]">{shareUrl}</p>}
    </article>
  );

  // ---------------------------------------------------------------- the builder
  const groups = [...new Set(items.map((x) => x.group))];
  // rendered straight into <body>, and the app hidden when printing (index.css), so only the report prints
  useEffect(() => {
    document.body.classList.add("report-open");
    return () => document.body.classList.remove("report-open");
  }, []);
  return createPortal(
    <div className="report-portal fixed inset-0 z-50 flex bg-background/85 backdrop-blur-[2px] print:static print:block print:bg-white" role="dialog" aria-modal aria-label={t(lang, "reportTitle")}>
      <aside className="no-print flex w-[360px] shrink-0 flex-col border-r border-border bg-panel max-md:hidden">
        <div className="border-b border-border px-5 py-4">
          <h2 className="text-[24px] italic">{L("Create report", "Crear informe")}</h2>
          <p className="mt-1 text-[14.5px] leading-snug text-muted-foreground">{L("Tick what goes in. The report on the right rebuilds as you go.", "Marque lo que va adentro. El informe de la derecha se rehace al instante.")}</p>
          <div className="mt-2 flex gap-3 text-[14px] italic text-muted-foreground">
            <button onClick={() => setAll(true)} className="underline underline-offset-4 hover:text-foreground">
              {L("Tick all", "Marcar todo")}
            </button>
            <button onClick={() => setAll(false)} className="underline underline-offset-4 hover:text-foreground">
              {L("Untick all", "Desmarcar todo")}
            </button>
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto py-2">
          {!data && <p className="px-5 py-2 text-[14.5px] italic text-muted-foreground">{L("Gathering everything the site has…", "Reuniendo todo lo que tiene el sitio…")}</p>}
          {groups.map((gname) => (
            <div key={gname} className="px-5 pb-2 pt-2">
              <div className="font-mono text-[12px] uppercase text-faint">{gname}</div>
              {items
                .filter((x) => x.group === gname)
                .map((x) => (
                  <label key={x.id} className={`mt-1.5 flex items-start gap-2.5 text-[15px] leading-snug ${x.available ? "cursor-pointer" : "opacity-45"}`}>
                    <input type="checkbox" disabled={!x.available} checked={on(x.id)} onChange={() => toggle(x.id)} className="mt-[3px] size-4 shrink-0 accent-[#f2f0ea]" />
                    <span>
                      {x.label}
                      {!x.available && x.why && <span className="block text-[13px] italic text-faint">{x.why}</span>}
                    </span>
                  </label>
                ))}
            </div>
          ))}
        </div>
        <div className="flex flex-wrap gap-2 border-t border-border p-4">
          <button onClick={() => window.print()} className="bg-action px-4 py-2 text-[16px] text-white hover:bg-action-deep">
            {L("Print or save PDF", "Imprimir o guardar PDF")}
          </button>
          {shareUrl && (
            <button onClick={copy} className="border border-border-strong px-4 py-2 text-[16px] hover:bg-secondary" aria-live="polite">
              {copied ? L("Link copied", "Enlace copiado") : L("Copy link", "Copiar enlace")}
            </button>
          )}
          <button onClick={onClose} className="border border-border-strong px-4 py-2 text-[16px] hover:bg-secondary">
            {t(lang, "close")}
          </button>
        </div>
      </aside>
      <div className="min-h-0 flex-1 overflow-y-auto p-6 print:overflow-visible print:p-0">
        {/* phones: the checklist is folded above the report */}
        <details className="no-print mb-4 border border-border bg-panel md:hidden">
          <summary className="cursor-pointer px-4 py-3 text-[16px]">{L("Choose what goes in", "Elegir qué va adentro")}</summary>
          <div className="px-4 pb-3">
            {items.map((x) => (
              <label key={x.id} className={`mt-1.5 flex items-start gap-2.5 text-[15px] ${x.available ? "" : "opacity-45"}`}>
                <input type="checkbox" disabled={!x.available} checked={on(x.id)} onChange={() => toggle(x.id)} className="mt-[3px] size-4 shrink-0 accent-[#f2f0ea]" />
                {x.label}
              </label>
            ))}
            <div className="mt-3 flex gap-2">
              <button onClick={() => window.print()} className="bg-action px-3 py-1.5 text-[15px] text-white">
                {L("Print or PDF", "Imprimir o PDF")}
              </button>
              <button onClick={onClose} className="border border-border-strong px-3 py-1.5 text-[15px]">
                {t(lang, "close")}
              </button>
            </div>
          </div>
        </details>
        {paper}
      </div>
    </div>,
    document.body,
  );
}

/** Water month by month (bars), the month's normal range (band), and, if asked, the three-month outlook. */
function MonthChart({ lang, hist, withOutlook }: { lang: Lang; hist: History; withOutlook: boolean }) {
  const es = lang === "es";
  const o = withOutlook ? buildOutlook(hist) : null;
  const rows = [...hist.frames.map((f) => ({ m: f.month, ha: f.openWaterHa, out: false, lo: 0, hi: 0 })), ...(o ? o.months.map((x) => ({ m: x.month, ha: x.expectedHa, out: true, lo: x.lowHa, hi: x.highHa })) : [])];
  const normal = (m: string) => hist.normal[String(Number(m.slice(5, 7)))];
  const max = Math.max(1, ...rows.map((r) => Math.max(r.ha, r.hi, normal(r.m)?.highHa ?? 0)));
  const W = 680, H = 200, P = 26, bw = (W - P) / rows.length;
  const y = (v: number) => H - 22 - (v / max) * (H - 40);
  return (
    <>
      <h2 className="mt-7 text-[22px] italic">{es ? "El agua mes a mes" : "Water month by month"}</h2>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-2 w-full" role="img" aria-label={es ? "Agua abierta por mes" : "Open water by month"}>
        {rows.map((r, i) => {
          const n = normal(r.m);
          const x = P + i * bw;
          const below = n && r.ha < n.lowHa;
          return (
            <g key={r.m}>
              {n && <rect x={x} y={y(n.highHa)} width={bw} height={Math.max(1, y(n.lowHa) - y(n.highHa))} fill="#e3e0d6" />}
              <rect x={x + bw * 0.18} y={y(r.ha)} width={bw * 0.64} height={H - 22 - y(r.ha)} fill={r.out ? "none" : below ? "#c08a3e" : "#2f6fb0"} stroke={r.out ? "#2f6fb0" : "none"} strokeDasharray={r.out ? "3 2" : undefined} />
              {(i % 3 === 0 || i === rows.length - 1) && (
                <text x={x + bw / 2} y={H - 6} fontSize="10" textAnchor="middle" fill="#444" fontFamily="ui-monospace, monospace">
                  {r.m.slice(2).replace("-", "/")}
                </text>
              )}
            </g>
          );
        })}
        <text x={0} y={y(max) + 4} fontSize="10" fill="#444" fontFamily="ui-monospace, monospace">
          {Math.round(max)}
        </text>
        <text x={0} y={H - 22} fontSize="10" fill="#444" fontFamily="ui-monospace, monospace">
          0
        </text>
      </svg>
      <p className="mt-1 text-[13.5px] italic text-[#444]">
        {es
          ? "Hectáreas de agua abierta (NASA OPERA). Banda gris: el rango normal del mes; ocre: por debajo de lo normal"
          : "Hectares of open water (NASA OPERA). Grey band: the month's normal range; ochre: below normal"}
        {o ? (es ? "; punteadas: la perspectiva, no un pronóstico." : "; dashed: the outlook, not a forecast.") : "."}
      </p>
    </>
  );
}

/** The 3D model's cross-section: ground and lagoon bed, and the water level. */
function ProfileChart({ lang, pts, km }: { lang: Lang; pts: ProfilePoint[]; km: number }) {
  const es = lang === "es";
  const W = 680, H = 170;
  const lo = Math.min(...pts.map((p) => p.bed)), hi = Math.max(...pts.map((p) => p.land));
  const x = (k: number) => (k / Math.max(0.001, km)) * W;
  const y = (m: number) => H - 18 - ((m - lo) / Math.max(0.1, hi - lo)) * (H - 30);
  const land = pts.map((p) => `${x(p.km)},${y(p.land)}`).join(" ");
  const water = pts.filter((p) => p.water !== null);
  return (
    <>
      <h2 className="mt-7 text-[22px] italic">{es ? "Corte del terreno" : "Cross-section of the land"}</h2>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-2 w-full" role="img" aria-label={es ? "Corte del terreno" : "Cross-section"}>
        <polyline points={`0,${H - 18} ${land} ${W},${H - 18}`} fill="#d9d2c0" stroke="#5a4a36" strokeWidth="1.2" />
        {water.length > 0 && <line x1={0} x2={W} y1={y(water[0].water!)} y2={y(water[0].water!)} stroke="#2f6fb0" strokeDasharray="5 3" />}
        <text x={2} y={H - 4} fontSize="10" fill="#444" fontFamily="ui-monospace, monospace">
          0 km
        </text>
        <text x={W - 2} y={H - 4} fontSize="10" fill="#444" textAnchor="end" fontFamily="ui-monospace, monospace">
          {km.toFixed(1)} km
        </text>
      </svg>
      <p className="mt-1 text-[13.5px] italic text-[#444]">{es ? "Del modelo 3D (relieve exagerado). Línea azul: el nivel del agua del modelo." : "From the 3D model (relief exaggerated). Blue line: the model's water level."}</p>
    </>
  );
}

type FieldRecord = {
  checks: { code: string; type: string; place: string; date: string | null; outcome: string | null; ground: string | null; radar: string | null }[];
  tests: { id: string; place: string; sampledOn: string; verdict: string }[];
};
const waterWord = (lang: Lang, w: string | null) => (w === "open" ? (lang === "es" ? "agua abierta" : "open water") : w === "veg" ? (lang === "es" ? "bajo plantas" : "under plants") : w === "dry" ? (lang === "es" ? "seco" : "dry") : "");
