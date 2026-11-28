import { useEffect, useMemo, useState } from "react";
import { Activity, Bell, Map as MapIcon, MessageSquarePlus } from "lucide-react";
import { LensMap, type MapMode } from "./map/LensMap";
import { Acta } from "./components/Acta";
import { PassStrip } from "./components/PassStrip";
import { Terrain3D, type Bounds, type ModelStats, type ProfilePoint, type Skin, type Slice } from "./model/Terrain3D";
import { ModelPanel } from "./model/ModelPanel";
import { DrinkPanel } from "./components/DrinkPanel";
import { AreaPanel } from "./components/AreaPanel";
import type { Ring } from "./lib/area";
import { AlertsPanel, DrainPanel, HowPanel, ReportDoc, ReportForm, ResidentsPanel } from "./components/Panels";
import { figures, passes } from "./data";
import { steps } from "./data/steps";
import { initialLang, saveLang, t, type Lang } from "./i18n";

type Tool = "drain" | "how" | "residents" | "drink" | "area" | null;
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

export function Mark({ lang }: { lang: Lang }) {
  return (
    <a href="/" className="flex items-center gap-2.5" aria-label={lang === "es" ? "Town Lens, inicio" : "Town Lens, home"}>
      <svg viewBox="0 0 32 32" className="size-7 shrink-0" aria-hidden>
        <circle cx="16" cy="16" r="12.5" fill="none" stroke="currentColor" strokeWidth="1.3" />
        <circle cx="16" cy="16" r="6" fill="none" stroke="currentColor" strokeWidth="1.3" />
        <path d="M5 19.5c3.6-2.2 7.4-2.2 11 0s7.4 2.2 11 0" fill="none" stroke="#2f8ad6" strokeWidth="1.6" />
      </svg>
      <div>
        <div className="text-[25px] italic leading-none">Town Lens</div>
        <div className="mt-1 text-[14px] text-muted-foreground">{t(lang, "place")}</div>
      </div>
    </a>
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
          className={`px-2.5 py-1.5 text-[16px] transition-colors duration-150 sm:px-3.5 ${value === it.id ? "bg-foreground text-black" : "text-muted-foreground hover:text-foreground"}`}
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
  const [pass, setPass] = useState(passes[passes.length - 1]);
  const [view, setView] = useState<"lens" | MapMode>("lens");
  const [tool, setTool] = useState<Tool>(null);
  const [focusFlag, setFocusFlag] = useState<string | null>(null);
  const [report, setReport] = useState(false);
  const [step, setStep] = useState(0);
  const [seen, setSeen] = useState<Set<number>>(new Set());
  const [tab, setTab] = useState<Tab>("status");
  // lasso areas
  const [areas, setAreas] = useState<{ A?: Ring; B?: Ring }>({});
  const [drawing, setDrawing] = useState<"A" | "B" | null>(null);
  const onDrawn = (id: "A" | "B", ring: Ring) => {
    setAreas((a) => ({ ...a, [id]: ring }));
    setDrawing(null);
    if (narrow) setTab("status");
  };
  const startDraw = (id: "A" | "B" | null) => {
    setDrawing(id);
    if (id && view === "terrain") setView("lens");
    if (id && narrow) setTab("map");
  };
  const areaPanel = (onClose?: () => void) => (
    <AreaPanel lang={lang} areas={areas} drawing={drawing} onDraw={startDraw} onClear={() => { setAreas({}); setDrawing(null); }} onClose={onClose} />
  );
  // 3D model
  const [exaggeration, setExaggeration] = useState(18);
  const [waterOpacity, setWaterOpacity] = useState(0.38);
  const [waterDelta, setWaterDelta] = useState(0);
  const [slice, setSlice] = useState<Slice>({ on: true, pos: 0.42, angle: 90 });
  const [profile, setProfile] = useState<{ pts: ProfilePoint[]; km: number }>({ pts: [], km: 0 });
  const [modelStats, setModelStats] = useState<ModelStats | null>(null);
  const [sectionId, setSectionId] = useState("lagoon");
  const [skin, setSkin] = useState<Skin>("photo");
  const [modelLoading, setModelLoading] = useState(true);
  const SECTIONS: Record<string, { es: string; en: string; b: Bounds }> = {
    lagoon: { es: "Laguna", en: "Lagoon", b: { w: -84.806, e: -84.758, s: 10.858, n: 10.903 } },
    town: { es: "Pueblo y Río Frío", en: "Town and Río Frío", b: { w: -84.805, e: -84.755, s: 10.885, n: 10.93 } },
    south: { es: "Sur del refugio", en: "South of the refuge", b: { w: -84.825, e: -84.765, s: 10.81, n: 10.86 } },
    refuge: { es: "Todo el refugio", en: "Whole refuge", b: { w: -84.85, e: -84.69, s: 10.79, n: 10.97 } },
  };
  if (areas.A) {
    const lo = areas.A.map((p) => p[0]), la = areas.A.map((p) => p[1]);
    const pad = 0.004;
    SECTIONS.area = { es: "Área A dibujada", en: "Drawn area A", b: { w: Math.min(...lo) - pad, e: Math.max(...lo) + pad, s: Math.min(...la) - pad, n: Math.max(...la) + pad } };
  }
  const section = (SECTIONS[sectionId] ?? SECTIONS.lagoon).b;
  const model3d = (
    <Terrain3D
      section={section}
      skin={skin}
      onLoading={setModelLoading}
      exaggeration={exaggeration}
      waterOpacity={waterOpacity}
      waterDelta={waterDelta}
      slice={slice}
      onProfile={(pts, km) => setProfile({ pts, km })}
      onStats={setModelStats}
    />
  );
  const modelPanel = (compact?: boolean) => (
    <ModelPanel
      lang={lang}
      sections={Object.entries(SECTIONS).map(([id, s]) => ({ id, es: s.es, en: s.en }))}
      sectionId={SECTIONS[sectionId] ? sectionId : "lagoon"}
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
    setTool((cur) => (cur === x ? null : x));
    if (x === "how") goStep(step);
    if (x === "drink") setView(tool === "drink" ? "lens" : "drink");
    if (x === "area" && tool !== "area" && !areas.A) startDraw("A");
    if (x !== "area" || tool === "area") setDrawing(null);
    else if (tool === "drink") setView("lens");
  };
  const focus = (id: string | null) => {
    setFocusFlag(id);
    if (id && narrow) setTab("map");
  };

  const mode: MapMode = view === "lens" ? "result" : view === "terrain" ? "history" : view;
  const lensOn = view === "lens";
  const viewItems = useMemo(
    () => [
      { id: "lens" as const, label: t(lang, "lensOn") },
      { id: "result" as const, label: t(lang, "layerResult") },
      { id: "radar" as const, label: t(lang, "layerRadar") },
      { id: "history" as const, label: t(lang, "jrcLayer") },
      { id: "terrain" as const, label: t(lang, "layer3d") },
    ],
    [lang],
  );
  const langItems = [
    { id: "es" as const, label: "ES" },
    { id: "en" as const, label: "EN" },
  ];

  /* ---------------- phone ---------------- */
  if (narrow) {
    const mapTall = tab === "map" && view !== "terrain";
    return (
      <div className="flex h-dvh flex-col bg-black">
        <header className="flex shrink-0 items-center justify-between px-4 pb-2.5 pt-[max(12px,env(safe-area-inset-top))]">
          <Mark lang={lang} />
          <Segmented items={langItems} value={lang} onChange={setLang} label="Idioma / Language" />
        </header>
        <div className={`relative shrink-0 border-y border-border transition-[height] duration-500 [transition-timing-function:var(--ease-out-expo)] ${mapTall ? "flex-1" : "h-[38dvh]"}`}>
          <LensMap lang={lang} mode={mode} lensOn={lensOn && !drawing} focusFlag={focusFlag} onFocusFlag={setFocusFlag} overlay={figures(pass).overlay} drawing={drawing} areas={areas} onDrawn={onDrawn} />
          {view === "terrain" && tab === "map" && <div className="absolute inset-0">{model3d}</div>}
          {tab === "map" && (
            <div className="absolute bottom-3 left-3">
              <Segmented items={viewItems} value={view} onChange={setView} label={t(lang, "layerResult")} />
            </div>
          )}
          <p className="pointer-events-none absolute left-3 top-3 border border-border bg-panel px-2 py-0.5 text-[13px] italic text-muted-foreground">{t(lang, "footnote")}</p>
        </div>
        {!mapTall && !(tab === "map" && view !== "terrain") && (
          <main className="min-h-0 flex-1 overflow-y-auto">
            {tab === "status" && (
              <>
                <Acta lang={lang} pass={pass} onFlag={focus} compact />
                <div className="border-t border-border">
                  <PassStrip lang={lang} selected={pass} onSelect={setPass} compact />
                </div>
                <div className="border-t border-border">
                  <ResidentsPanel lang={lang} pass={pass} />
                </div>
                <div className="border-t border-border">{areaPanel()}</div>
                <div className="border-t border-border">
                  <DrinkPanel
                    lang={lang}
                    onShowMap={() => {
                      setView("drink");
                      setTab("map");
                    }}
                  />
                </div>
                <div className="border-t border-border">
                  <HowPanel lang={lang} step={step} seen={seen} onStep={goStep} />
                </div>
                <div className="border-t border-border p-5">
                  <button onClick={() => setReport(true)} className="w-full bg-foreground py-3 text-[18px] text-black">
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
        {report && <ReportDoc lang={lang} pass={pass} onClose={() => setReport(false)} />}
      </div>
    );
  }

  /* ---------------- desktop ---------------- */
  return (
    <div className="relative h-dvh w-full overflow-hidden bg-black">
      <div className="absolute inset-0">
        <LensMap
          lang={lang}
          mode={mode}
          lensOn={lensOn && !drawing && tool !== "area"}
          focusFlag={focusFlag}
          onFocusFlag={setFocusFlag}
          overlay={figures(pass).overlay}
          drawing={drawing}
          areas={areas}
          onDrawn={onDrawn}
          padding={{ left: 380, right: tool ? 400 : 300, top: 80, bottom: 90 }}
        />
      </div>

      {view === "terrain" && <div className="absolute inset-0">{model3d}</div>}

      <header className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between p-6">
        <div className="pointer-events-auto w-[340px] border border-border bg-panel px-4 py-3">
          <Mark lang={lang} />
        </div>
        <div className="pointer-events-auto flex gap-2">
          <Segmented items={viewItems} value={view} onChange={setView} label={t(lang, "layerResult")} />
          <Segmented items={langItems} value={lang} onChange={setLang} label="Idioma / Language" />
        </div>
      </header>

      <div className="absolute left-6 top-[100px] max-h-[calc(100dvh-200px)] overflow-y-auto">
        <Acta lang={lang} pass={pass} onFlag={(id) => focus(id)} />
      </div>

      <div className="absolute right-6 top-[92px] flex max-h-[calc(100dvh-190px)] flex-col gap-3 overflow-y-auto">
        {tool === "how" && <HowPanel lang={lang} step={step} seen={seen} onStep={goStep} onClose={() => setTool(null)} />}
        {tool === "residents" && <ResidentsPanel lang={lang} pass={pass} onClose={() => setTool(null)} />}
        {tool === "drink" && <DrinkPanel lang={lang} onClose={() => openTool("drink")} />}
        {tool === "area" && areaPanel(() => openTool("area"))}
        {tool === "drain" && <DrainPanel lang={lang} pass={pass} focus={focusFlag} onFocus={(id) => focus(id)} onClose={() => setTool(null)} />}
        {!tool && view === "terrain" && modelPanel()}
        {!tool && view !== "terrain" && (
          <div className="w-[300px]">
            <PassStrip lang={lang} selected={pass} onSelect={setPass} />
          </div>
        )}
      </div>

      <div className="pointer-events-none absolute bottom-6 left-[388px] right-6 flex justify-center">
      <nav className="pointer-events-auto flex items-stretch whitespace-nowrap border border-border bg-panel" aria-label="Town Lens">
        <button onClick={() => setReport(true)} className="m-1 bg-foreground px-4 py-2 text-[16px] text-black hover:bg-white xl:text-[17px]">
          {t(lang, "report")}
        </button>
        {(
          [
            ["area", "toolArea"],
            ["drain", "toolDrain"],
            ["drink", "toolDrink"],
            ["how", "toolHow"],
          ] as const
        ).map(([id, key]) => (
          <button
            key={id}
            onClick={() => openTool(id)}
            aria-pressed={tool === id}
            className={`px-3.5 text-[16px] transition-colors xl:px-4 xl:text-[17px] ${tool === id ? "italic text-foreground underline underline-offset-[6px]" : "text-muted-foreground hover:text-foreground"}`}
          >
            {t(lang, key)}
          </button>
        ))}
        <span className="my-2.5 w-px bg-border-strong" aria-hidden />
        <button
          onClick={() => openTool("residents")}
          aria-pressed={tool === "residents"}
          className={`px-3.5 text-[16px] transition-colors xl:px-4 xl:text-[17px] ${tool === "residents" ? "italic text-foreground underline underline-offset-[6px]" : "text-muted-foreground hover:text-foreground"}`}
        >
          {t(lang, "toolResidents")}
        </button>
      </nav>
      </div>

      <p className="pointer-events-none absolute bottom-6 left-6 border border-border bg-panel px-2.5 py-1 text-[14px] italic text-muted-foreground">{t(lang, "footnote")}</p>
      {view === "terrain" && !tool && (
        <p className="pointer-events-none absolute bottom-[92px] left-1/2 -translate-x-1/2 border border-border bg-panel px-3 py-1 text-[15px] italic">{t(lang, "terrainHint")}</p>
      )}
      {view === "history" && (
        <p className="pointer-events-none absolute bottom-[92px] left-1/2 max-w-[520px] -translate-x-1/2 border border-border bg-panel px-3 py-1 text-center text-[15px] italic">{t(lang, "jrcLegend")}</p>
      )}
      {view === "lens" && !tool && (
        <p className="pointer-events-none absolute bottom-[92px] left-1/2 -translate-x-1/2 border border-border bg-panel px-3 py-1 text-[15px] italic">{t(lang, "lensHint")}</p>
      )}

      {report && <ReportDoc lang={lang} pass={pass} onClose={() => setReport(false)} />}
    </div>
  );
}
