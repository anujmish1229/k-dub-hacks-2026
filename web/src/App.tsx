import { useEffect, useMemo, useRef, useState } from "react";
import { Activity, Bell, Map as MapIcon, MessageSquarePlus } from "lucide-react";
import { LensMap, type MapMode } from "./map/LensMap";
import { Acta } from "./components/Acta";
import { PassStrip } from "./components/PassStrip";
import { Terrain3D, type Bounds, type ModelStats, type ProfilePoint, type Skin, type Slice } from "./model/Terrain3D";
import { ModelPanel } from "./model/ModelPanel";
import { DrinkPanel } from "./components/DrinkPanel";
import { RiskPanel, type RiskLayer } from "./components/RiskPanel";
import { ReportBuilder } from "./components/ReportBuilder";
import { FuturePanel, type FutureLayer } from "./components/FuturePanel";
import { LayerPicker } from "./components/LayerPicker";
import { ActivitiesPanel, type ActivitiesLayer } from "./components/ActivitiesPanel";
import { HistoryPanel } from "./components/HistoryPanel";
import { AreaPanel } from "./components/AreaPanel";
import { SimPanel, type SimMode } from "./components/SimPanel";
import { monthName, TimePanel, type Frame, type TimeShow, type TimeSource } from "./components/TimePanel";
import { readShared, shareUrl } from "./lib/share";
import { bounds, isFlagship, site, SITES, sitePath, siteSummary } from "./lib/site";
import { changeUrl, gridCellHa, howOftenUrl, loadHistory, outlook as buildOutlook, type History } from "./lib/frames";
import { loadGrids, type Ring } from "./lib/area";
import { canalImpact, flowPath, maskToDataUrl, type CanalResult, type FlowResult, type LonLat } from "./lib/sim";
import { AlertsPanel, DrainPanel, HowPanel, ReportForm, ResidentsPanel } from "./components/Panels";
import { BLANK_FRAME, BuildCard, BuildLegend, BuildRail, PassIntro, StepRow } from "./components/Procedure";
import { figures, passes, previousSameTrack } from "./data";
import { steps } from "./data/steps";
import { fmtDate, initialLang, saveLang, t, type Lang } from "./i18n";

type Tool = "drain" | "how" | "residents" | "drink" | "area" | "sim" | "time" | "risk" | "future" | "trip" | null;
type Tab = "status" | "map" | "report" | "alerts";

function useNarrow() {
  const q = "(max-width: 767px)";
  const [narrow, setNarrow] = useState(() => window.matchMedia(q).matches);
  useEffect(() => {
    const m = window.matchMedia(q);
    const on = () => setNarrow(m.matches);
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return narrow;
}

export function Mark({ lang, sub }: { lang: Lang; sub?: string }) {
  return (
    <a href="/?choose" className="flex items-center gap-2.5" aria-label={lang === "es" ? "Town Lens: elegir residentes o datos" : "Town Lens: choose residents or data"}>
      <svg viewBox="0 0 32 32" className="size-7 shrink-0" aria-hidden>
        <circle cx="16" cy="16" r="12.5" fill="none" stroke="currentColor" strokeWidth="1.3" />
        <circle cx="16" cy="16" r="6" fill="none" stroke="currentColor" strokeWidth="1.3" />
        <path d="M5 19.5c3.6-2.2 7.4-2.2 11 0s7.4 2.2 11 0" fill="none" stroke="#2B6CB0" strokeWidth="1.6" />
      </svg>
      <div>
        <div className="text-[21px] font-bold leading-none tracking-[-0.01em]">Town Lens</div>
        {sub !== "" && <div className="mt-1 text-[14px] text-muted-foreground">{sub ?? (site.flagship ? "Caño Negro, Los Chiles, Costa Rica" : `${site.name}, ${site.country}`)}</div>}
      </div>
    </a>
  );
}

/** Jump to another watched wetland, or back to step 0 to choose a place. Each site is its own page. */
export function SiteSwitcher({ lang, className = "mt-2.5 block" }: { lang: Lang; className?: string }) {
  return (
    <label className={`relative ${className}`}>
      <span className="sr-only">{lang === "es" ? "Humedal" : "Wetland"}</span>
      <svg viewBox="0 0 20 20" className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M5 8l5 5 5-5" />
      </svg>
      <select
        value={site.slug}
        onChange={(e) => {
          const v = e.target.value;
          const next = SITES.find((x) => x.slug === v);
          window.location.href = next ? sitePath(next) : "/americas";
        }}
        className="min-h-[40px] w-full cursor-pointer appearance-none rounded-full border border-border-strong bg-panel py-1.5 pl-4 pr-10 text-[15px] font-bold text-foreground transition-colors hover:border-foreground"
      >
        {/* a drawn area is not in the list of watched wetlands: show it first */}
        {site.custom && (
          <option value={site.slug}>
            {site.name}
            {site.country ? `, ${site.country}` : ""}
          </option>
        )}
        {SITES.map((x) => (
          <option key={x.slug} value={x.slug}>
            {x.name}, {x.country}
          </option>
        ))}
        <option value="__choose">{lang === "es" ? "Elegir otro lugar…" : "Choose another place…"}</option>
      </select>
    </label>
  );
}

export function Segmented<T extends string>({ items, value, onChange, label }: { items: { id: T; label: string }[]; value: T; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex border border-border bg-panel">
      {items.map((it) => (
        <button
          key={it.id}
          role="radio"
          aria-checked={value === it.id}
          onClick={() => onChange(it.id)}
          className={`px-2.5 py-1.5 text-[16px] transition-colors duration-150 sm:px-3.5 ${value === it.id ? "bg-action text-white" : "text-muted-foreground hover:text-foreground"}`}
        >
          {it.label}
        </button>
      ))}
    </div>
  );
}

export default function App() {
  const narrow = useNarrow();
  const [lang, setLang] = useState<Lang>(initialLang);
  // a shared link (#p=...&a=...) opens the same view
  const [shared] = useState(readShared);
  // procedure stage: every visit starts at the pass (like Pathfinder); a shared link opens the map; #build forces the procedure
  const [stage, setStage] = useState<"pass" | "build" | "app">(() => {
    if (window.location.hash === "#build") return "pass";
    // like Pathfinder, every visit starts with the record and the build; only a shared view skips it
    if (window.location.hash.length > 1) return "app";
    return "pass";
  });
  const [buildStep, setBuildStep] = useState(0);
  // the layers looked at so far (ticked in the list); nothing to confirm or answer
  const [seenLayers, setSeenLayers] = useState<Set<number>>(new Set([0]));
  useEffect(() => setSeenLayers((s) => (s.has(buildStep) ? s : new Set(s).add(buildStep))), [buildStep]);
  const [pass, setPass] = useState(() => passes.find((p) => p.id === shared.pass) ?? passes[passes.length - 1]);
  const [view, setView] = useState<"lens" | "relief" | MapMode>(() => (shared.view as "lens" | "relief" | MapMode | undefined) ?? "result");
  // the base under every view: the dimmed grey photo (analysis) or the colour satellite photo
  const [satellite, setSatellite] = useState(shared.base === "sat");
  const [tool, setTool] = useState<Tool>(() => (shared.tool as Tool | undefined) ?? null);
  const [focusFlag, setFocusFlag] = useState<string | null>(() => shared.drain ?? null);
  // a link with "report=1" (the technical page's "Build the report") opens the report builder
  const [report, setReport] = useState(() => /(^|[#&])report=1/.test(window.location.hash));
  const [step, setStep] = useState(0);
  const [seen, setSeen] = useState<Set<number>>(new Set());
  const [tab, setTab] = useState<Tab>("status");
  // lasso areas
  const [areas, setAreas] = useState<{ A?: Ring; B?: Ring }>(() => ({ ...(shared.A ? { A: shared.A } : {}), ...(shared.B ? { B: shared.B } : {}) }));
  const [drawing, setDrawing] = useState<"A" | "B" | "canal" | null>(null);
  const [monthMaps, setMonthMaps] = useState<{ label: string; url: string }[] | undefined>(undefined);
  useEffect(() => {
    loadHistory().then((h) => h && setMonthMaps(h.frames.map((f) => ({ label: f.month, url: f.png }))));
  }, []);
  const onDrawn = (id: "A" | "B" | "canal", ring: Ring) => {
    if (id === "canal") setCanalLine(ring);
    else {
      setAreas((a) => ({ ...a, [id]: ring }));
      setSectionId(id);
    }
    setDrawing(null);
    if (narrow) setTab("status");
  };
  // simulation: where water goes, and what a canal could drain
  const [simMode, setSimMode] = useState<SimMode>(shared.simMode ?? "flow");
  const [flow, setFlow] = useState<FlowResult | null>(null);
  const [flowFrom, setFlowFrom] = useState<LonLat | null>(null);
  const [flowBusy, setFlowBusy] = useState(false);
  const [canalLine, setCanalLine] = useState<LonLat[] | null>(shared.canal ?? null);
  const [canalDepth, setCanalDepth] = useState(1.5);
  const [canalReach, setCanalReach] = useState(500);
  const [canal, setCanal] = useState<(CanalResult & { image: string }) | null>(null);
  const pickFlow = (at: LonLat) => {
    setFlowFrom(at);
    setFlowBusy(true);
    setFlow(null);
    loadGrids().then((g) => {
      setFlow(flowPath(g, at));
      setFlowBusy(false);
    });
  };
  useEffect(() => {
    if (shared.flowFrom) pickFlow(shared.flowFrom);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!canalLine) {
      setCanal(null);
      return;
    }
    let live = true;
    loadGrids().then((g) => {
      const r = canalImpact(g, canalLine, canalDepth, canalReach);
      if (live) setCanal(r ? { ...r, image: maskToDataUrl(g, r.mask) } : null);
    });
    return () => {
      live = false;
    };
  }, [canalLine, canalDepth, canalReach]);
  const simLines = useMemo<GeoJSON.FeatureCollection>(() => {
    const f: GeoJSON.Feature[] = [];
    if (simMode === "flow" && flow) {
      f.push({ type: "Feature", properties: { kind: "path" }, geometry: { type: "LineString", coordinates: flow.path } });
      f.push({ type: "Feature", properties: { kind: "start" }, geometry: { type: "Point", coordinates: flow.path[0] } });
      f.push({ type: "Feature", properties: { kind: "end" }, geometry: { type: "Point", coordinates: flow.path[flow.path.length - 1] } });
    }
    if (simMode === "canal" && canalLine) f.push({ type: "Feature", properties: { kind: "canal" }, geometry: { type: "LineString", coordinates: canalLine } });
    return { type: "FeatureCollection", features: f };
  }, [simMode, flow, canalLine]);
  const simShown = tool === "sim" || (narrow && (flow || canal));
  const simPanel = (onClose?: () => void) => (
    <SimPanel
      lang={lang}
      mode={simMode}
      setMode={(m) => {
        setSimMode(m);
        setDrawing(m === "canal" && !canalLine ? "canal" : null);
      }}
      flow={flow}
      canal={canal}
      canalDrawing={drawing === "canal"}
      onDrawCanal={() => {
        if (narrow) setTab("map");
        setDrawing("canal");
      }}
      depth={canalDepth}
      setDepth={setCanalDepth}
      reach={canalReach}
      setReach={setCanalReach}
      busy={flowBusy}
      onClear={() => {
        setFlow(null);
        setFlowFrom(null);
        setCanalLine(null);
        setDrawing(null);
      }}
      onClose={onClose}
    />
  );
  // time machine: monthly OPERA maps since 2024, or the 2026 NISAR passes; water, change or how-often on the map
  const [history, setHistory] = useState<History | null>(null);
  useEffect(() => {
    loadHistory().then(setHistory);
  }, []);
  const [timeSource, setTimeSource] = useState<TimeSource>(shared.source ?? "months");
  const [monthIdx, setMonthIdx] = useState(-1);
  const [playing, setPlaying] = useState(false);
  // playback speed: 1× steps every 733 ms (1.5 times the original 1.1 s); 0.5×, 1.5× and 2× scale it
  const [speed, setSpeed] = useState(1);
  const stepMs = 1100 / 1.5 / speed;
  const playClock = useRef<{ t0: number; i0: number; stepMs: number } | null>(null);
  const [timeShow, setTimeShow] = useState<TimeShow>(shared.show ?? "water");
  const [timeTouched, setTimeTouched] = useState(false);
  useEffect(() => {
    if (history && shared.month) setMonthIdx(history.frames.findIndex((f) => f.month === shared.month));
  }, [history]); // eslint-disable-line react-hooks/exhaustive-deps
  const monthsReady = !!history && history.frames.length > 0;
  const source: TimeSource = monthsReady ? timeSource : "passes";
  const frames = useMemo<Frame[]>(() => {
    if (source === "months" && history)
      return history.frames.map((f) => ({ key: f.month, date: f.date, label: f.month, ha: f.openWaterHa, compareHa: f.openWaterHa, normal: history.normal[String(Number(f.month.slice(5, 7)))] ?? null, url: f.png }));
    return passes.map((p) => {
      const f = figures(p);
      return {
        key: p.id,
        date: p.date,
        label: p.date,
        ha: f.openWaterHa,
        vegHa: f.vegWaterHa,
        compareHa: f.compareHa,
        normal: { lowHa: f.normalLowHa, medianHa: f.normalHa, highHa: f.normalHighHa, dates: 0 },
        url: f.overlay,
        sample: f.isSample,
      };
    });
  }, [source, history]);
  const timeIndex = source === "months" ? (monthIdx < 0 || monthIdx >= frames.length ? frames.length - 1 : monthIdx) : Math.max(0, passes.findIndex((p) => p.id === pass.id));
  const setTimeIndex = (i: number) => {
    setTimeTouched(true);
    if (source === "months") setMonthIdx(i);
    else setPass(passes[i]);
  };
  const timeOn = tool === "time" || (narrow && timeTouched);
  useEffect(() => {
    if (!playing) {
      playClock.current = null;
      return;
    }
    // steps are timed from when playback (or this speed) started, so the time a frame takes to draw comes out of
    // the next wait instead of adding up
    const now = performance.now();
    if (!playClock.current || playClock.current.stepMs !== stepMs) playClock.current = { t0: now, i0: timeIndex, stepMs };
    const due = playClock.current.t0 + (timeIndex - playClock.current.i0 + 1) * stepMs;
    const id = window.setTimeout(() => {
      const next = timeIndex + 1;
      if (next >= frames.length) {
        setPlaying(false);
        return;
      }
      setTimeIndex(next);
    }, Math.max(0, due - now));
    return () => window.clearTimeout(id);
    // one step per frame: re-armed only when the frame, the speed or playing changes. (Re-arming on every render
    // let unrelated renders, such as a frame's image arriving, push each step back: 1× ran at ~880 ms, not 733.)
  }, [playing, timeIndex, stepMs, frames.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const [frameImage, setFrameImage] = useState<string | null>(null);
  const [change, setChange] = useState<{ gainedHa: number; lostHa: number } | null>(null);
  useEffect(() => {
    let live = true;
    setChange(null);
    const cur = frames[timeIndex];
    if (!timeOn || !cur) {
      setFrameImage(null);
      return;
    }
    if (timeShow === "water") setFrameImage(source === "months" ? cur.url : null);
    else if (timeShow === "often") {
      const urls = frames.map((f) => f.url).filter((u): u is string => !!u);
      if (urls.length) howOftenUrl(urls).then((u) => live && setFrameImage(u));
      else setFrameImage(null);
    } else {
      // change since the previous frame (passes: the previous measured pass on the same track)
      const prev =
        source === "months"
          ? frames[timeIndex - 1]
          : (() => {
              const p = passes[timeIndex];
              const q = [...passes.slice(0, timeIndex)].reverse().find((x) => x.track === p.track && figures(x).overlay);
              return q ? frames[passes.indexOf(q)] : undefined;
            })();
      if (prev?.url && cur.url)
        changeUrl(prev.url, cur.url).then((r) => {
          if (!live) return;
          setFrameImage(r.url);
          setChange({ gainedHa: Math.round(r.gainedPx * gridCellHa()), lostHa: Math.round(r.lostPx * gridCellHa()) });
        });
      else setFrameImage(null);
    }
    return () => {
      live = false;
    };
  }, [timeOn, timeShow, timeIndex, frames, source]);
  const outlookData = useMemo(() => (history ? buildOutlook(history) : null), [history]);
  const link = shareUrl({
    pass: pass.id,
    view,
    base: satellite ? "sat" : undefined,
    tool: tool ?? undefined,
    A: areas.A,
    B: areas.B,
    simMode: tool === "sim" || flow || canalLine ? simMode : undefined,
    flowFrom: flowFrom ?? undefined,
    canal: canalLine ?? undefined,
    source: tool === "time" ? source : undefined,
    month: tool === "time" && source === "months" ? frames[timeIndex]?.label : undefined,
    show: tool === "time" ? timeShow : undefined,
    drain: tool === "drain" ? (focusFlag ?? undefined) : undefined,
  });
  const timePanel = (onClose?: () => void) => (
    <TimePanel
      lang={lang}
      source={source}
      setSource={(s) => {
        setTimeTouched(true);
        setPlaying(false);
        setTimeSource(s);
      }}
      frames={frames}
      index={timeIndex}
      setIndex={setTimeIndex}
      playing={playing}
      setPlaying={(b) => {
        setTimeTouched(true);
        setPlaying(b);
      }}
      show={timeShow}
      setShow={(v) => {
        setTimeTouched(true);
        setTimeShow(v);
      }}
      change={change}
      outlook={outlookData}
      monthsReady={monthsReady}
      onClose={onClose}
      speed={speed}
      setSpeed={setSpeed}
      playOn={view === "terrain" ? "3d" : "map"}
      setPlayOn={(v) => setView(v === "3d" ? "terrain" : "result")}
    />
  );
  // the time machine in 3D: the current frame draped on the model (a radar pass shows its own overlay)
  // the future (components/FuturePanel): this month's projected map, its water for 3D, and the trouble zones' labels
  const [futureLayer, setFutureLayer] = useState<FutureLayer>(null);
  const [futureFocus, setFutureFocus] = useState<string | null>(null);
  const futureOn = tool === "future" || (narrow && !!futureLayer?.active);
  const drape3d =
    futureOn && view === "terrain"
      ? (futureLayer?.water ?? null)
      : timeOn && view === "terrain"
        ? (frameImage ?? (source === "passes" && timeShow === "water" ? figures(pass).overlay : null))
        : null;
  const startDraw = (id: "A" | "B" | null) => {
    setDrawing(id);
    if (id && view === "terrain") setView("result");
    if (id && narrow) setTab("map");
  };
  const areaPanel = (onClose?: () => void) => (
    <AreaPanel
      lang={lang}
      areas={areas}
      drawing={drawing === "canal" ? null : drawing}
      onDraw={startDraw}
      onClear={() => {
        setAreas({});
        setDrawing(null);
        setSectionId("site");
      }}
      onClose={onClose}
      passOverlay={figures(pass).overlay}
      passDate={pass.date}
      months={monthMaps}
      onShow3D={() => {
        setSectionId(areas.B ? "B" : "A");
        setTool(null);
        setView("terrain");
        if (narrow) setTab("map");
      }}
    />
  );
  // 3D model
  // 18× suits Caño Negro's ~22 m of relief; hillier places start lower so the hills don't become spikes
  const [exaggeration, setExaggeration] = useState(() => {
    const e = siteSummary().elevation;
    return Math.round(Math.min(18, Math.max(2, (18 * 22) / Math.max(5, e.maxM - e.minM))));
  });
  const [waterOpacity, setWaterOpacity] = useState(0.38);
  const [waterDelta, setWaterDelta] = useState(0);
  // the cut starts at 100%: the whole model, with its cross-section along the edge; drag it in to cut deeper
  const [slice, setSlice] = useState<Slice>({ on: true, pos: 1, angle: 90 });
  const [profile, setProfile] = useState<{ pts: ProfilePoint[]; km: number }>({ pts: [], km: 0 });
  const [modelStats, setModelStats] = useState<ModelStats | null>(null);
  const [sectionId, setSectionId] = useState(() => (shared.A ? "A" : "site"));
  const [skin, setSkin] = useState<Skin>("photo");
  const [modelLoading, setModelLoading] = useState(true);
  // 3D: the whole area, or exactly the area someone drew with the lasso (cut to its shape)
  const ringBounds = (ring: Ring): Bounds => {
    const lo = ring.map((p) => p[0]), la = ring.map((p) => p[1]);
    const pad = 0.001;
    return { w: Math.min(...lo) - pad, e: Math.max(...lo) + pad, s: Math.min(...la) - pad, n: Math.max(...la) + pad };
  };
  const SECTIONS: Record<string, { es: string; en: string; b: Bounds; clip?: Ring }> = {
    site: { es: isFlagship() ? "Todo el refugio" : "Toda el área", en: isFlagship() ? "Whole refuge" : "Whole area", b: bounds() },
    ...(areas.A ? { A: { es: areas.B ? "Su área A" : "Su área", en: areas.B ? "Your area A" : "Your area", b: ringBounds(areas.A), clip: areas.A } } : {}),
    ...(areas.B ? { B: { es: "Su área B", en: "Your area B", b: ringBounds(areas.B), clip: areas.B } } : {}),
  };
  const firstSection = "site";
  const sectionDef = SECTIONS[sectionId] ?? SECTIONS[firstSection];
  const section = sectionDef.b;
  const model3d = (
    <Terrain3D
      section={section}
      clip={sectionDef.clip ?? null}
      skin={skin}
      onLoading={setModelLoading}
      exaggeration={exaggeration}
      waterOpacity={waterOpacity}
      waterDelta={waterDelta}
      slice={slice}
      onProfile={(pts, km) => setProfile({ pts, km })}
      onStats={setModelStats}
      drape={drape3d}
      drapeMorph={futureOn}
      drapePreload={futureOn && view === "terrain" ? (futureLayer?.preload ?? null) : null}
      drapeFade={(stepMs / 1000) * 0.8}
    />
  );
  const modelPanel = (compact?: boolean) => (
    <ModelPanel
      lang={lang}
      sections={Object.entries(SECTIONS).map(([id, s]) => ({ id, es: s.es, en: s.en }))}
      sectionId={SECTIONS[sectionId] ? sectionId : firstSection}
      setSectionId={setSectionId}
      skin={skin}
      setSkin={setSkin}
      loading={modelLoading}
      exaggeration={exaggeration}
      setExaggeration={setExaggeration}
      waterOpacity={waterOpacity}
      setWaterOpacity={setWaterOpacity}
      waterDelta={waterDelta}
      setWaterDelta={setWaterDelta}
      slice={slice}
      setSlice={setSlice}
      profile={profile.pts}
      profileKm={profile.km}
      stats={modelStats}
      compact={compact}
      clipped={!!sectionDef.clip}
    />
  );

  useEffect(() => {
    document.documentElement.lang = lang;
    saveLang(lang);
  }, [lang]);

  const goStep = (i: number) => {
    setStep(i);
    setSeen((s) => new Set(s).add(i));
    setView(steps[i].lens ? "lens" : steps[i].mode);
  };
  const openTool = (x: Tool) => {
    if (x === "how" && !narrow) {
      setStage("build");
      return;
    }
    setTool((cur) => (cur === x ? null : x));
    if (x === "how") goStep(step);
    if (x === "drink") setView(tool === "drink" ? "result" : "drink");
    // the fix routes are drawn on the map: under the Lens view's clouds they would be hidden
    if ((x === "drain" || x === "risk" || x === "future" || x === "trip") && tool !== x && view === "lens") setView("result");
    if (x === "area" && tool !== "area" && !areas.A) startDraw("A");
    if (x === "time" && tool !== "time" && view !== "result") setView("result");
    if (x === "time" && tool === "time") setPlaying(false);
    if (x === "sim" && tool !== "sim") {
      if (view === "lens" || view === "drink" || view === "terrain") setView("result");
      setDrawing(simMode === "canal" && !canalLine ? "canal" : null);
      return;
    }
    if (x !== "area" || tool === "area") setDrawing(null);
    else if (tool === "drink") setView("result");
  };
  // a drained area, picked in the card or the panel; on desktop it opens the panel with how it could be fixed
  const [fixLines, setFixLines] = useState<GeoJSON.FeatureCollection | null>(null);
  // the water-quality signal's map for a clear day, picked in the Possible drainage panel
  const [turbImage, setTurbImage] = useState<string | null>(null);
  // History: the year or month picked in the History panel (null: "how often", 1984-2021)
  const [historyImage, setHistoryImage] = useState<string | null>(null);
  // At risk: the hotspot zones (an image) and the picked solution (lines), from components/RiskPanel
  const [riskLayer, setRiskLayer] = useState<RiskLayer>(null);
  // Plan your day: the picked activity's route, alternatives and spots
  const [tripLayer, setTripLayer] = useState<ActivitiesLayer>(null);
  const openFuture = (zone: string | null) => {
    setFutureFocus(zone);
    if (!narrow) setTool("future");
    // phone: the map above keeps playing; bring the future's month and numbers into view below it
    else window.setTimeout(() => document.getElementById("future-panel")?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
    if (view === "lens") setView("result");
  };
  const focus = (id: string | null) => {
    setFocusFlag(id);
    if (id && narrow) setTab("map");
    if (id && !narrow && tool !== "drain") {
      setTool("drain");
      if (view === "lens") setView("result");
    }
  };

  // "relief" is the 2D terrain (land cover on shaded relief); "terrain" is the 3D model, over the history map
  const mode: MapMode = view === "lens" ? "result" : view === "terrain" ? "history" : view === "relief" ? "terrain" : view;
  const lensOn = view === "lens";
  const langItems = [
    { id: "es" as const, label: "ES" },
    { id: "en" as const, label: "EN" },
  ];

  /* ---------------- the procedure (after Pathfinder): the pass, then the layers I to IV, then the map ---------------- */
  // layer III draws the change since the previous pass on the same track
  const [buildChange, setBuildChange] = useState<{ url: string; gainedHa: number; lostHa: number } | null>(null);
  useEffect(() => {
    let live = true;
    setBuildChange(null);
    const prev = previousSameTrack(pass);
    const a = prev ? figures(prev).overlay : null;
    const b = figures(pass).overlay;
    if (stage !== "app" && a && b)
      changeUrl(a, b).then((r) => live && setBuildChange({ url: r.url, gainedHa: Math.round(r.gainedPx * gridCellHa()), lostHa: Math.round(r.lostPx * gridCellHa()) }));
    return () => {
      live = false;
    };
  }, [pass, stage]);
  const finishBuild = () => {
    if (window.location.hash === "#build") window.history.replaceState(null, "", window.location.pathname);
    setTool(null);
    setView("result");
    setStage("app");
  };
  const brand = (
    <div>
      <Mark lang={lang} />
      <SiteSwitcher lang={lang} />
    </div>
  );
  const langSwitch = <Segmented items={langItems} value={lang} onChange={setLang} label={lang === "es" ? "Idioma" : "Language"} />;
  // layer I is the place alone (no water), III the change since the previous pass, IV the water history
  const buildFrame = buildStep === 0 ? BLANK_FRAME : buildStep === 2 ? (buildChange?.url ?? null) : null;
  const nextLayer = () => (buildStep < steps.length - 1 ? setBuildStep(buildStep + 1) : finishBuild());
  if (stage === "pass")
    return (
      <PassIntro
        lang={lang}
        header={
          <>
            <div className="flex min-w-0 items-center gap-5">
              <Mark lang={lang} sub="" />
              <SiteSwitcher lang={lang} className="hidden w-[260px] sm:block" />
            </div>
            {langSwitch}
          </>
        }
        pass={pass}
        onPass={setPass}
        onBuild={() => {
          setBuildStep(0);
          setStage("build");
        }}
        onSkip={finishBuild}
      />
    );
  if (stage === "build") {
    const buildMapEl = (
      <LensMap
        lang={lang}
        mode={steps[buildStep].mode}
        lensOn={false}
        hideFlags
        focusFlag={null}
        onFocusFlag={() => {}}
        overlay={figures(pass).overlay}
        frameImage={buildFrame}
        padding={narrow ? undefined : { left: 390, right: 430, top: 40, bottom: 40 }}
      />
    );
    const card = (compact?: boolean) => (
      <BuildCard lang={lang} pass={pass} step={buildStep} change={buildChange} onBack={() => setBuildStep(Math.max(0, buildStep - 1))} onNext={nextLayer} compact={compact} />
    );
    if (narrow)
      return (
        <div className="flex h-dvh flex-col bg-background">
          <header className="flex shrink-0 items-center justify-between px-4 pb-2.5 pt-[max(12px,env(safe-area-inset-top))]">
            {brand}
            {langSwitch}
          </header>
          <div className="relative h-[40dvh] shrink-0 border-y border-border">
            <div className="absolute inset-0 isolate">{buildMapEl}</div>
          </div>
          <main className="min-h-0 flex-1 overflow-y-auto">
            <StepRow lang={lang} step={buildStep} seen={seenLayers} onStep={setBuildStep} />
            {card(true)}
            <div className="border-t border-border">
              <BuildLegend lang={lang} step={buildStep} />
            </div>
            <div className="flex justify-between border-t border-border p-5 text-[15px] italic text-muted-foreground">
              <button onClick={() => setStage("pass")} className="underline underline-offset-4">
                {lang === "es" ? "Volver a la pasada" : "Back to the pass"}
              </button>
              <button onClick={finishBuild} className="underline underline-offset-4">
                {lang === "es" ? "Ir al mapa" : "Go to the map"}
              </button>
            </div>
          </main>
        </div>
      );
    return (
      <div className="relative h-dvh w-full overflow-clip bg-background">
        <div className="absolute inset-0 isolate">{buildMapEl}</div>
        <div className="pointer-events-none absolute left-6 top-6">
          <BuildRail lang={lang} header={brand} step={buildStep} seen={seenLayers} onStep={setBuildStep} onBackToPass={() => setStage("pass")} onOpen={finishBuild} />
        </div>
        <div className="absolute right-6 top-6">{langSwitch}</div>
        <div className="pointer-events-none absolute bottom-6 right-6">{card()}</div>
        <p className="pointer-events-none absolute bottom-6 left-[388px] border border-border bg-panel px-2.5 py-1 text-[14px] italic text-muted-foreground">{t(lang, "footnote")}</p>
      </div>
    );
  }

  /* ---------------- phone ---------------- */
  if (narrow) {
    const mapTall = tab === "map" && view !== "terrain";
    return (
      <div className="flex h-dvh flex-col bg-background">
        <header className="flex shrink-0 items-center justify-between px-4 pb-2.5 pt-[max(12px,env(safe-area-inset-top))]">
          <Mark lang={lang} />
          <Segmented items={langItems} value={lang} onChange={setLang} label={lang === "es" ? "Idioma" : "Language"} />
        </header>
        <div className={`relative shrink-0 border-y border-border transition-[height] duration-500 [transition-timing-function:var(--ease-out-expo)] ${mapTall ? "flex-1" : "h-[38dvh]"}`}>
          <div className="absolute inset-0 isolate">
            <LensMap
              lang={lang}
              mode={mode}
              satellite={satellite}
              lensOn={lensOn && !drawing && tool !== "sim"}
              focusFlag={focusFlag}
              onFocusFlag={setFocusFlag}
              overlay={figures(pass).overlay}
              drawing={drawing}
              areas={areas}
              onDrawn={onDrawn}
              onPick={tool === "sim" && simMode === "flow" ? pickFlow : null}
              simLines={simShown ? simLines : focusFlag ? (fixLines ?? undefined) : futureOn ? (futureLayer?.lines ?? undefined) : (riskLayer?.lines ?? undefined)}
              simImage={simShown && simMode === "canal" ? (canal?.image ?? null) : futureOn ? null : (riskLayer?.image ?? null)}
              frameImage={futureOn ? (futureLayer?.image ?? null) : timeOn ? frameImage : view === "history" ? historyImage : null}
            />
          </div>
          {view === "terrain" && (tab === "map" || (tab === "status" && (timeOn || futureOn))) && <div className="absolute inset-0">{model3d}</div>}
          {tab === "map" && (
            <div className="absolute bottom-3 left-3 z-20">
              <LayerPicker lang={lang} view={view} setView={setView} satellite={satellite} setSatellite={setSatellite} passOverlay={figures(pass).overlay} compact />
            </div>
          )}
          <p className="pointer-events-none absolute left-3 top-3 border border-border bg-panel px-2 py-0.5 text-[13px] italic text-muted-foreground">{t(lang, "footnote")}</p>
        </div>
        {!mapTall && !(tab === "map" && view !== "terrain") && (
          <main className="min-h-0 flex-1 overflow-y-auto">
            {tab === "status" && (
              <>
                <Acta lang={lang} pass={pass} onFlag={setFocusFlag} compact />
                {isFlagship() && (
                  <div className="border-t border-border">
                    <DrainPanel lang={lang} pass={pass} focus={focusFlag} onFocus={setFocusFlag} onPlan={setFixLines} />
                  </div>
                )}
                <div className="border-t border-border">
                  <RiskPanel lang={lang} pass={pass} onLayer={setRiskLayer} onFuture={openFuture} />
                </div>
                <div className="border-t border-border">
                  <PassStrip lang={lang} selected={pass} onSelect={setPass} compact />
                </div>
                <div className="border-t border-border">{timePanel()}</div>
                {view === "history" && (
                  <div className="border-t border-border">
                    <HistoryPanel lang={lang} onImage={setHistoryImage} />
                  </div>
                )}
                <div className="border-t border-border">
                  <FuturePanel lang={lang} areas={areas} stepMs={stepMs} playOn={view === "terrain" ? "3d" : "map"} setPlayOn={(v) => setView(v === "3d" ? "terrain" : "result")} focusZone={futureFocus} onLayer={setFutureLayer} />
                </div>
                <div className="border-t border-border">
                  <ResidentsPanel lang={lang} pass={pass} />
                </div>
                <div className="border-t border-border">{areaPanel()}</div>
                <div className="border-t border-border">
                  {simPanel()}
                  {tool !== "sim" && (
                    <div className="px-5 pb-4">
                      <button onClick={() => openTool("sim")} className="w-full border border-border-strong py-2.5 text-[17px]">
                        {lang === "es" ? "Elegir un punto en el mapa" : "Pick a spot on the map"}
                      </button>
                    </div>
                  )}
                </div>
                {isFlagship() && (
                  <div className="border-t border-border">
                    <DrinkPanel
                      lang={lang}
                      onShowMap={() => {
                        setView("drink");
                        setTab("map");
                      }}
                    />
                  </div>
                )}
                <div className="border-t border-border p-5">
                  <button onClick={() => setStage("build")} className="w-full border border-border-strong py-2.5 text-[17px]">
                    {lang === "es" ? "Ver cómo se construye el mapa, I a VII" : "See how the map is built, I to VII"}
                  </button>
                </div>
                <div className="border-t border-border p-5">
                  <button onClick={() => setReport(true)} className="w-full bg-action py-3 text-[18px] text-white">
                    {t(lang, "report")}
                  </button>
                </div>
              </>
            )}
            {tab === "map" && view === "terrain" && modelPanel(true)}
            {tab === "report" && <ReportForm lang={lang} />}
            {tab === "alerts" && <AlertsPanel lang={lang} />}
          </main>
        )}
        <nav className="grid shrink-0 grid-cols-4 border-t border-border bg-panel pb-[env(safe-area-inset-bottom)]" aria-label="Town Lens">
          {(
            [
              { id: "status", Icon: Activity },
              { id: "map", Icon: MapIcon },
              { id: "report", Icon: MessageSquarePlus },
              { id: "alerts", Icon: Bell },
            ] as const
          ).map(({ id, Icon }) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              aria-current={tab === id ? "page" : undefined}
              className={`flex flex-col items-center gap-0.5 py-2.5 text-[14px] ${tab === id ? "text-foreground" : "text-faint"}`}
            >
              <Icon className="size-5" strokeWidth={tab === id ? 1.8 : 1.4} />
              <span className={tab === id ? "italic" : ""}>{t(lang, (`tab${id[0].toUpperCase()}${id.slice(1)}`) as "tabStatus")}</span>
            </button>
          ))}
        </nav>
        {report && <ReportBuilder lang={lang} pass={pass} onClose={() => setReport(false)} shareUrl={link} areas={areas} flow={flow} canal={canal} canalLine={canalLine} profile={profile} />}
      </div>
    );
  }

  /* ---------------- desktop ---------------- */
  // the demo path for judges, four stops: the pass, against normal, the future, the report (everything else stays
  // in the toolbar). Each stop sets the view outright, so it works from wherever the visitor is.
  const es = lang === "es";
  const demo: { label: string; on: boolean; go: () => void }[] = [
    {
      label: es ? "La pasada" : "The pass",
      on: !report && !tool && view === "result",
      go: () => {
        setReport(false);
        setTool(null);
        setDrawing(null);
        setPass(passes[passes.length - 1]);
        setView("result");
      },
    },
    {
      label: es ? "Contra lo normal" : "Against normal",
      on: !report && tool === "time",
      go: () => {
        setReport(false);
        setTimeSource("months");
        setTimeShow("water");
        setMonthIdx(-1);
        setPlaying(false);
        setTool("time");
        if (view !== "result") setView("result");
      },
    },
    {
      label: es ? "El futuro" : "The future",
      on: !report && tool === "future",
      go: () => {
        setReport(false);
        setFutureFocus(null);
        setTool("future");
        if (view !== "result" && view !== "terrain") setView("result");
      },
    },
    { label: es ? "El informe" : "The report", on: report, go: () => setReport(true) },
  ];
  const demoAt = demo.findIndex((d) => d.on);
  const demoStrip = (
    <nav className="pointer-events-auto hidden items-stretch whitespace-nowrap border border-border bg-panel xl:flex" aria-label={es ? "Recorrido de la demo" : "Demo path"}>
      <span className="hidden items-center px-3 font-mono text-[11.5px] uppercase text-faint 2xl:flex">{es ? "Recorrido" : "Demo path"}</span>
      {demo.map((d, k) => (
        <button
          key={d.label}
          onClick={d.go}
          aria-current={d.on ? "step" : undefined}
          className={`flex items-center gap-1.5 px-2 text-[14px] transition-colors 2xl:px-2.5 2xl:text-[15px] ${d.on ? "italic text-foreground" : "text-muted-foreground hover:text-foreground"}`}
        >
          <span className={`grid size-[18px] place-items-center rounded-full font-mono text-[11px] not-italic ${d.on ? "bg-action text-white" : "border border-border-strong"}`}>{k + 1}</span>
          {d.label}
        </button>
      ))}
      <button
        onClick={() => demo[(demoAt + 1) % demo.length].go()}
        className="m-1 bg-action px-3 py-1.5 text-[14px] text-white hover:bg-action-deep 2xl:text-[15px]"
      >
        {demoAt === demo.length - 1 ? (es ? "Volver al inicio" : "Start over") : es ? "Siguiente →" : "Next →"}
      </button>
    </nav>
  );

  return (
    <div className="relative h-dvh w-full overflow-clip bg-background">
      {/* isolate: keeps MapLibre's z-indexed controls under the 3D model and the plates */}
      <div className="absolute inset-0 isolate">
        <LensMap
          lang={lang}
          mode={mode}
          lensOn={lensOn && !drawing && tool !== "area" && tool !== "sim"}
          onPick={tool === "sim" && simMode === "flow" ? pickFlow : null}
          simLines={simShown ? simLines : tool === "drain" ? (fixLines ?? undefined) : tool === "risk" ? (riskLayer?.lines ?? undefined) : tool === "future" ? (futureLayer?.lines ?? undefined) : tool === "trip" ? (tripLayer?.lines ?? undefined) : undefined}
          simImage={simShown && simMode === "canal" ? (canal?.image ?? null) : tool === "risk" ? (riskLayer?.image ?? null) : tool === "trip" ? (tripLayer?.image ?? null) : null}
          frameImage={tool === "future" ? (futureLayer?.image ?? null) : tool === "drain" && turbImage ? turbImage : timeOn ? frameImage : view === "history" && !tool ? historyImage : null}
          focusFlag={focusFlag}
          onFocusFlag={setFocusFlag}
          overlay={figures(pass).overlay}
          drawing={drawing}
          areas={areas}
          onDrawn={onDrawn}
          padding={{ left: 380, right: tool ? 400 : 300, top: 80, bottom: 90 }}
          satellite={satellite}
        />
      </div>

      {view === "terrain" && <div className="absolute inset-0">{model3d}</div>}
      {view === "terrain" && timeOn && frames[timeIndex] && (
        <p className="pointer-events-none absolute left-1/2 top-[84px] -translate-x-1/2 border border-border bg-panel px-3 py-1 text-[17px] italic">
          {source === "months" ? monthName(lang, frames[timeIndex].label) : fmtDate(lang, frames[timeIndex].date)}
          <span className="ml-2 font-mono text-[13px] not-italic text-muted-foreground">
            {Math.round(frames[timeIndex].ha).toLocaleString(lang === "es" ? "es-CR" : "en-US")} ha {lang === "es" ? "de agua abierta" : "open water"}
          </span>
        </p>
      )}

      <header className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between p-6">
        <div className="pointer-events-auto w-[340px] border border-border bg-panel px-4 py-3">
          <Mark lang={lang} />
          <SiteSwitcher lang={lang} />
        </div>
        {demoStrip}
        <div className="pointer-events-auto flex gap-2">
          <Segmented items={langItems} value={lang} onChange={setLang} label={lang === "es" ? "Idioma" : "Language"} />
        </div>
      </header>

      <div className="absolute left-6 top-[146px] max-h-[calc(100dvh-266px)] overflow-y-auto">
        <Acta lang={lang} pass={pass} onFlag={(id) => focus(id)} />
      </div>

      <div className="absolute right-6 top-[92px] flex max-h-[calc(100dvh-190px)] flex-col gap-3 overflow-y-auto">
        {tool === "how" && <HowPanel lang={lang} step={step} seen={seen} onStep={goStep} onClose={() => setTool(null)} />}
        {tool === "residents" && <ResidentsPanel lang={lang} pass={pass} onClose={() => setTool(null)} />}
        {tool === "drink" && <DrinkPanel lang={lang} onClose={() => openTool("drink")} />}
        {tool === "area" && areaPanel(() => openTool("area"))}
        {tool === "sim" && simPanel(() => openTool("sim"))}
        {tool === "time" && timePanel(() => openTool("time"))}
        {tool === "risk" && <RiskPanel lang={lang} pass={pass} onLayer={setRiskLayer} onClose={() => openTool("risk")} onFuture={openFuture} />}
        {tool === "trip" && <ActivitiesPanel lang={lang} pass={pass} onLayer={setTripLayer} onClose={() => openTool("trip")} />}
        {tool === "future" && <FuturePanel lang={lang} areas={areas} stepMs={stepMs} playOn={view === "terrain" ? "3d" : "map"} setPlayOn={(v) => setView(v === "3d" ? "terrain" : "result")} focusZone={futureFocus} onLayer={setFutureLayer} onClose={() => openTool("future")} />}
        {tool === "drain" && <DrainPanel lang={lang} pass={pass} focus={focusFlag} onFocus={(id) => focus(id)} onClose={() => setTool(null)} onPlan={setFixLines} onTurbidity={setTurbImage} />}
        {!tool && view === "terrain" && modelPanel()}
        {!tool && view === "history" && <HistoryPanel lang={lang} onImage={setHistoryImage} onClose={() => setView("result")} />}
        {!tool && view !== "terrain" && view !== "history" && (
          <div className="w-[300px]">
            <PassStrip lang={lang} selected={pass} onSelect={setPass} onOpenTime={() => openTool("time")} />
          </div>
        )}
      </div>

      {/* below xl the centred toolbar does not fit beside the acta column: right-align it clear of the attribution button */}
      <div className="pointer-events-none absolute bottom-6 left-6 right-[52px] flex justify-end 2xl:left-[388px] 2xl:right-6 2xl:justify-center">
      <nav className="pointer-events-auto flex items-stretch whitespace-nowrap border border-border bg-panel" aria-label="Town Lens">
        <button onClick={() => setReport(true)} className="m-1 bg-action px-3 py-2 text-[15px] text-white hover:bg-action-deep 2xl:px-4 2xl:text-[17px]">
          {t(lang, "report")}
        </button>
        {(
          [
            ["future", "toolFuture"],
            ["trip", "toolTrip"],
            ["risk", "toolRisk"],
            ["area", "toolArea"],
            ["sim", "toolSim"],
            ["drain", "toolDrain"],
            ["drink", "toolDrink"],
            ["how", "toolHow"],
          ] as const
        )
          .filter(([id]) => isFlagship() || (id !== "drain" && id !== "drink"))
          .map(([id, key]) => (
          <button
            key={id}
            onClick={() => openTool(id)}
            aria-pressed={tool === id}
            className={`px-2 text-[15px] transition-colors 2xl:px-4 2xl:text-[17px] ${tool === id ? "italic text-foreground underline underline-offset-[6px]" : "text-muted-foreground hover:text-foreground"}`}
          >
            {t(lang, key)}
          </button>
        ))}
        <span className="my-2.5 w-px bg-border-strong" aria-hidden />
        <button
          onClick={() => openTool("residents")}
          aria-pressed={tool === "residents"}
          className={`px-2 text-[15px] transition-colors 2xl:px-4 2xl:text-[17px] ${tool === "residents" ? "italic text-foreground underline underline-offset-[6px]" : "text-muted-foreground hover:text-foreground"}`}
        >
          {t(lang, "toolResidents")}
        </button>
      </nav>
      </div>

      <div className="absolute bottom-6 left-6 z-20">
        <LayerPicker lang={lang} view={view} setView={setView} satellite={satellite} setSatellite={setSatellite} passOverlay={figures(pass).overlay} />
      </div>
      <p className="pointer-events-none absolute bottom-6 left-[112px] max-w-[160px] border border-border bg-panel px-2.5 py-1 text-[13.5px] italic leading-snug text-muted-foreground">{t(lang, "footnote")}</p>
      {view === "terrain" && !tool && (
        <p className="pointer-events-none absolute bottom-[92px] left-1/2 -translate-x-1/2 border border-border bg-panel px-3 py-1 text-[15px] italic">{t(lang, "terrainHint")}</p>
      )}
      {view === "history" && !historyImage && (
        <p className="pointer-events-none absolute bottom-[92px] left-1/2 max-w-[520px] -translate-x-1/2 border border-border bg-panel px-3 py-1 text-center text-[15px] italic">{t(lang, "jrcLegend")}</p>
      )}
      {view === "lens" && !tool && (
        <p className="pointer-events-none absolute bottom-[92px] left-1/2 -translate-x-1/2 border border-border bg-panel px-3 py-1 text-[15px] italic">{t(lang, "lensHint")}</p>
      )}

      {report && <ReportBuilder lang={lang} pass={pass} onClose={() => setReport(false)} shareUrl={link} areas={areas} flow={flow} canal={canal} canalLine={canalLine} profile={profile} />}
    </div>
  );
}
