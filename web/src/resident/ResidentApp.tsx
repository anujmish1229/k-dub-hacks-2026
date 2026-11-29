// The residents' side (/hoy): a local daily guide, not a smaller copy of the technical page. Four places to go
// (Today, My places, Plan, Community: a bottom bar on phones, a compact bar on desktop), an activity page for each
// thing people do by the wetland, and a short optional welcome that personalises Today. Every answer comes from
// resident/guidance.ts, which reads the same analyses the map and the technical page use.
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { initialLang, saveLang, type Lang } from "../i18n";
import { Logo, saveSide, SideSwitch } from "../landing/shared";
import { loadBriefing, type Briefing, type GuideId } from "./guidance";
import { clearAll, usePrefs, type ActivityKey, type PlaceKind, type Prefs } from "./store";
import { Button, Icon, todayWord } from "./ui";
import Today from "./Today";
import ActivityPage from "./Activity";
import Places from "./Places";
import Plan from "./Plan";
import Community from "./Community";
import Requests from "./Requests";
import MapPage from "./MapPage";
import CheckPage from "./check/CheckPage";

export const ACT_SLUG: Record<GuideId, string> = { farming: "farming", boating: "boating", fishing: "fishing", livestock: "livestock", home: "home-water", tours: "tours" };
const SLUG_ACT = Object.fromEntries(Object.entries(ACT_SLUG).map(([k, v]) => [v, k])) as Record<string, GuideId>;
export const ACT_NAME: Record<GuideId, { en: string; es: string }> = {
  farming: { en: "Farming", es: "Cultivos" },
  boating: { en: "Boats", es: "Botes" },
  fishing: { en: "Fishing", es: "Pesca" },
  livestock: { en: "Cattle", es: "Ganado" },
  home: { en: "Drinking water and sanitation", es: "Agua potable y saneamiento" },
  tours: { en: "Birds and tours", es: "Aves y tours" },
};
export const ACT_TASK: Record<GuideId, { en: string; es: string }> = {
  farming: { en: "Working on my farm", es: "Trabajar en mi finca" },
  boating: { en: "Going out by boat", es: "Salir en bote" },
  fishing: { en: "Going fishing", es: "Ir a pescar" },
  livestock: { en: "Checking my cattle", es: "Revisar mi ganado" },
  home: { en: "Checking my drinking water", es: "Revisar mi agua para tomar" },
  tours: { en: "Taking visitors / watching birds", es: "Llevar visitantes / ver aves" },
};
export const GUIDE_OF: Partial<Record<ActivityKey, GuideId>> = { farming: "farming", fishing: "fishing", boating: "boating", livestock: "livestock", home: "home", tours: "tours" };
const RESIDENT_ACCENT = { "--action": "#0E5A6A", "--action-deep": "#0A4552", "--action-wash": "#E0EEF0", "--ring": "#0E5A6A" } as React.CSSProperties;
export const ORDER: GuideId[] = ["farming", "boating", "fishing", "livestock", "home", "tours"];

// ---------------------------------------------------------------- the little router

type Ctx = { lang: Lang; b: Briefing | null; failed: boolean; path: string; go: (to: string) => void; prefs: Prefs; setPrefs: (p: Prefs | ((x: Prefs) => Prefs)) => void; openWelcome: () => void };
const C = createContext<Ctx>(null!);
export const useR = () => useContext(C);

/** an in-app link: same page, no reload */
export function Go({ to, children, className = "", label, style }: { to: string; children: ReactNode; className?: string; label?: string; style?: React.CSSProperties }) {
  const { go } = useR();
  return (
    <a
      href={to}
      aria-label={label}
      style={style}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey) return;
        e.preventDefault();
        go(to);
      }}
      className={className}
    >
      {children}
    </a>
  );
}

// Today, the water map, the person's places and their plan, like a weather app's tabs; Community is reached from
// Today's local updates, every activity page and the menu
const TABS = [
  { id: "today", path: "/hoy", icon: "today", en: "Today", es: "Hoy" },
  { id: "map", path: "/hoy/map", icon: "map", en: "Map", es: "Mapa" },
  { id: "places", path: "/hoy/places", icon: "places", en: "My places", es: "Mis lugares" },
  { id: "plan", path: "/hoy/plan", icon: "plan", en: "Plan", es: "Planear" },
] as const;

function tabOf(path: string) {
  if (path.startsWith("/hoy/check")) return "check";
  if (path.startsWith("/hoy/map")) return "map";
  if (path.startsWith("/hoy/places")) return "places";
  if (path.startsWith("/hoy/plan")) return "plan";
  if (path.startsWith("/hoy/community")) return "community";
  if (path.startsWith("/hoy/requests")) return "requests";
  return "today";
}

// ---------------------------------------------------------------- the app

export default function ResidentApp() {
  const [lang, setLangState] = useState<Lang>(initialLang);
  const setLang = (l: Lang) => {
    setLangState(l);
    saveLang(l);
  };
  const [path, setPath] = useState(() => window.location.pathname.replace(/\/+$/, "") || "/hoy");
  const [b, setB] = useState<Briefing | null>(null);
  const [failed, setFailed] = useState(false);
  const [prefs, setPrefs] = usePrefs();
  // the first-visit questions open on Today only: someone following a link straight to a page (/hoy/check, /hoy/map,
  // an activity) gets that page. They still come up the next time Today opens, and from the menu.
  const [welcome, setWelcome] = useState(() => !prefs.onboarded && (window.location.pathname.replace(/\/+$/, "") || "/hoy") === "/hoy");
  const [menu, setMenu] = useState(false);

  useEffect(() => {
    saveSide("residents");
    loadBriefing().then((x) => (x ? setB(x) : setFailed(true)));
    const pop = () => setPath(window.location.pathname.replace(/\/+$/, "") || "/hoy");
    window.addEventListener("popstate", pop);
    return () => window.removeEventListener("popstate", pop);
  }, []);
  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = lang === "es" ? "Caño Negro hoy, Town Lens" : "Caño Negro today, Town Lens";
  }, [lang]);

  const go = useCallback((to: string) => {
    const p = to.split(/[?#]/)[0];
    window.history.pushState(null, "", to);
    setPath(p.replace(/\/+$/, "") || "/hoy");
    setMenu(false);
    if (!to.includes("#")) window.scrollTo({ top: 0 });
  }, []);

  const es = lang === "es";
  const slug = path.startsWith("/hoy/") ? path.slice(5).split("/")[0] : "";
  const tab = tabOf(path);
  let page: ReactNode;
  if (SLUG_ACT[slug]) page = <ActivityPage id={SLUG_ACT[slug]} />;
  else if (tab === "map") page = <MapPage />;
  else if (tab === "check") page = <CheckPage />;
  else if (tab === "places") page = <Places />;
  else if (tab === "plan") page = <Plan />;
  else if (tab === "community") page = <Community />;
  else if (tab === "requests") page = <Requests />;
  else page = <Today />;

  const dateWord = todayWord(lang);

  return (
    <C.Provider value={{ lang, b, failed, path, go, prefs, setPrefs, openWelcome: () => setWelcome(true) }}>
      {/* the residents' side takes the lagoon's teal as its accent (the brief's palette); the rest of the tokens are the site's */}
      <div className="min-h-dvh bg-background pb-[calc(76px+env(safe-area-inset-bottom))] text-foreground md:pb-0" style={RESIDENT_ACCENT}>
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded focus:bg-panel focus:px-3 focus:py-2">
          {es ? "Saltar al contenido" : "Skip to content"}
        </a>
        <header className="sticky top-0 z-30 border-b border-border bg-background/95 backdrop-blur">
          {/* one line at every width: items step down (shorter labels, the place name, the date, then the language
              switch, which is also in the menu) rather than wrap onto two lines */}
          <div className="mx-auto flex max-w-[1080px] items-center gap-3 px-4 py-2.5 md:px-6 xl:max-w-[1240px]">
            {/* the brand goes back to the start: the two doors, residents or data */}
            <a href="/?choose" className="flex min-w-0 items-center gap-2.5 whitespace-nowrap text-foreground md:shrink-0" aria-label={es ? "Town Lens: elegir residentes o datos" : "Town Lens: choose residents or data"}>
              <Logo size={30} />
              <span className="min-w-0 truncate text-[19px] font-bold tracking-[-0.01em]">
                Town Lens <span className="hidden font-normal text-muted-foreground sm:inline md:hidden xl:inline">Caño Negro</span>
              </span>
            </a>
            <nav className="ml-3 hidden shrink-0 items-center gap-0.5 md:flex lg:ml-5 lg:gap-1" aria-label={es ? "Secciones" : "Sections"}>
              {TABS.map((t) => (
                <Go
                  key={t.id}
                  to={t.path}
                  className={`whitespace-nowrap rounded-full px-3 py-2 text-[15px] font-bold transition-colors lg:px-4 lg:text-[16px] ${tab === t.id ? "bg-foreground text-white" : "text-muted-foreground hover:bg-secondary hover:text-foreground"}`}
                >
                  {t[lang]}
                </Go>
              ))}
              <Go
                to="/hoy/check"
                label={es ? "Revisar un lugar con una foto" : "Check a spot with a photo"}
                className={`ml-1 inline-flex items-center gap-2 whitespace-nowrap rounded-full px-3 py-2 text-[15px] font-bold lg:px-4 lg:text-[16px] ${tab === "check" ? "bg-action-deep text-white" : "bg-action text-white hover:bg-action-deep"}`}
              >
                <Icon name="camera" size={18} stroke={2.2} />
                <span className="xl:hidden">{es ? "Revisar" : "Check"}</span>
                <span className="hidden xl:inline">{es ? "Revisar un lugar" : "Check a spot"}</span>
              </Go>
            </nav>
            <div className="ml-auto flex shrink-0 items-center gap-1.5">
              <span className="mr-2 hidden whitespace-nowrap text-right text-[14px] leading-tight text-muted-foreground xl:block">{dateWord}</span>
              <div className="md:hidden lg:block">
                <LangSwitch lang={lang} setLang={setLang} />
              </div>
              <button
                onClick={() => setMenu(true)}
                className="grid h-11 w-11 place-items-center rounded-full text-foreground hover:bg-secondary"
                aria-label={es ? "Menú" : "Menu"}
                aria-expanded={menu}
              >
                <Icon name="menu" size={24} />
              </button>
            </div>
          </div>
        </header>

        <main id="main" className="mx-auto max-w-[1080px] px-4 pb-16 pt-5 md:px-6 md:pt-8">
          {page}
        </main>

        <footer className="mx-auto hidden max-w-[1080px] border-t border-border px-6 py-8 text-[15px] text-muted-foreground md:block">
          {es
            ? "Town Lens es una guía de planificación hecha con imágenes de satélite. No reemplaza los avisos oficiales ni el conocimiento local."
            : "Town Lens is a planning guide made from satellite imagery. It doesn't replace official notices or local knowledge."}
        </footer>

        {/* phones: the bottom bar */}
        <nav
          className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-panel/97 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
          aria-label={es ? "Secciones" : "Sections"}
        >
          <div className="mx-auto grid max-w-[560px] grid-cols-5">
            {[...TABS.slice(0, 2), null, ...TABS.slice(2)].map((t) => {
              if (!t)
                return (
                  <Go key="check" to="/hoy/check" className="flex min-h-[64px] flex-col items-center justify-end gap-0.5 pb-1.5 text-[12px] font-bold text-action" label={es ? "Revisar un lugar con una foto" : "Check a spot with a photo"}>
                    <span className={`-mt-6 grid h-14 w-14 place-items-center rounded-full border-4 border-background text-white shadow-lg ${tab === "check" ? "bg-action-deep" : "bg-action"}`}>
                      <Icon name="camera" size={26} stroke={2.1} />
                    </span>
                    {es ? "Revisar" : "Check"}
                  </Go>
                );
              const on = tab === t.id;
              return (
                <Go key={t.id} to={t.path} className={`relative flex min-h-[64px] flex-col items-center justify-center gap-1 text-[12px] font-bold ${on ? "text-foreground" : "text-muted-foreground"}`}>
                  {on && <span className="absolute inset-x-4 top-0 h-[3px] rounded-b-full bg-action" aria-hidden />}
                  <Icon name={t.icon} size={23} stroke={on ? 2.3 : 1.8} className={on ? "text-action" : ""} />
                  {t[lang]}
                </Go>
              );
            })}
          </div>
        </nav>

        {menu && <Menu lang={lang} setLang={setLang} close={() => setMenu(false)} openWelcome={() => (setMenu(false), setWelcome(true))} />}
        {welcome && (
          <Welcome
            lang={lang}
            prefs={prefs}
            done={(p, places) => {
              setPrefs({ ...p, onboarded: true });
              setWelcome(false);
              if (places.length) go(`/hoy/places?add=${places[0]}`);
            }}
          />
        )}
      </div>
    </C.Provider>
  );
}

function LangSwitch({ lang, setLang }: { lang: Lang; setLang: (l: Lang) => void }) {
  return (
    <div role="radiogroup" aria-label={lang === "es" ? "Idioma" : "Language"} className="flex rounded-full border border-border bg-panel p-0.5">
      {(["es", "en"] as const).map((l) => (
        <button
          key={l}
          role="radio"
          aria-checked={lang === l}
          onClick={() => setLang(l)}
          className={`h-9 min-w-[42px] rounded-full px-2.5 text-[15px] font-bold ${lang === l ? "bg-action text-white" : "text-muted-foreground hover:text-foreground"}`}
        >
          {l.toUpperCase()}
        </button>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------- the menu

function Menu({ lang, setLang, close, openWelcome }: { lang: Lang; setLang: (l: Lang) => void; close: () => void; openWelcome: () => void }) {
  const es = lang === "es";
  const [about, setAbout] = useState(false);
  const [confirm, setConfirm] = useState(false);
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [close]);
  const row = "flex min-h-[52px] w-full items-center justify-between gap-3 border-b border-border px-1 text-left text-[17px] font-bold text-foreground";
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/35" onClick={close}>
      <div role="dialog" aria-modal="true" aria-label={es ? "Menú" : "Menu"} className="flex h-full w-full max-w-[380px] flex-col overflow-y-auto bg-background p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <span className="text-[20px] font-bold">{es ? "Menú" : "Menu"}</span>
          <button onClick={close} className="grid h-11 w-11 place-items-center rounded-full hover:bg-secondary" aria-label={es ? "Cerrar" : "Close"}>
            <Icon name="close" size={22} />
          </button>
        </div>

        <p className="mt-6 text-[16px] font-bold">{es ? "Idioma" : "Language"}</p>
        <div className="mt-2 flex gap-2">
          {(["es", "en"] as const).map((l) => (
            <button key={l} onClick={() => setLang(l)} aria-pressed={lang === l} className={`min-h-[48px] flex-1 rounded-full border text-[17px] font-bold transition-colors ${lang === l ? "border-action bg-action text-white" : "border-border-strong bg-panel hover:bg-secondary"}`}>
              {l === "es" ? "Español" : "English"}
            </button>
          ))}
        </div>

        <p className="mt-6 text-[16px] font-bold">{es ? "Versión" : "Version"}</p>
        <div className="mt-2">
          <SideSwitch lang={lang} value="residents" wide />
        </div>

        <div className="mt-6 border-t border-border">
          <button className={row} onClick={openWelcome}>
            {es ? "Cambiar mis actividades" : "Change my activities"}
            <Icon name="chevron" size={18} />
          </button>
          <button className={row} onClick={() => setAbout((v) => !v)} aria-expanded={about}>
            {es ? "Acerca de Town Lens" : "About Town Lens"}
            <Icon name="chevron" size={18} className={about ? "rotate-90" : ""} />
          </button>
          {about && (
            <p className="border-b border-border px-1 py-3 text-[16px] leading-relaxed text-muted-foreground">
              {es
                ? "Town Lens lee el radar NASA-ISRO NISAR, que ve el agua a través de las nubes, y lo compara con lo usual para cada mes. Aquí lo convertimos en consejos para el día. Es una guía de planificación, no un aviso oficial."
                : "Town Lens reads the NASA-ISRO NISAR radar, which sees water through clouds, and compares it with what's usual for each month. Here we turn that into advice for your day. It's a planning guide, not an official notice."}
            </p>
          )}
          <Go to="/hoy/community" className={row}>
            {es ? "Comunidad: cuéntenos lo que ve" : "Community: tell us what you see"}
            <Icon name="chevron" size={18} />
          </Go>
          <Go to="/hoy/requests" className={row}>
            {es ? "Avisarle a la oficina del refugio" : "Tell the refuge office"}
            <Icon name="chevron" size={18} />
          </Go>
          <a className={row} href="/tech#proof">
            {es ? "Datos y límites" : "Data and limitations"}
            <Icon name="chevron" size={18} />
          </a>
          <a className={row} href="/map/cano-negro">
            {es ? "El mapa completo" : "The full map"}
            <Icon name="chevron" size={18} />
          </a>
        </div>

        <div className="mt-auto pt-8">
          <p className="text-[15px] leading-relaxed text-muted-foreground">
            {es ? "Sus actividades, lugares y notas se guardan solo en este teléfono. Solo sale lo que usted manda a la oficina del refugio." : "Your activities, places and notes are kept only on this phone. Only what you send to the refuge office leaves it."}
          </p>
          {confirm ? (
            <div className="mt-3 rounded-2xl border border-danger/40 bg-danger-wash p-4">
              <p className="text-[16px] font-bold">{es ? "¿Borrar todo lo que guardó aquí? No se puede deshacer." : "Delete everything you saved here? This can't be undone."}</p>
              <div className="mt-3 flex gap-2">
                <Button
                  onClick={() => {
                    clearAll();
                    close();
                  }}
                  className="!bg-danger hover:!bg-[#a33224]"
                >
                  {es ? "Borrar" : "Delete"}
                </Button>
                <Button kind="quiet" onClick={() => setConfirm(false)}>
                  {es ? "Cancelar" : "Cancel"}
                </Button>
              </div>
            </div>
          ) : (
            <Button kind="quiet" className="mt-3 w-full" onClick={() => setConfirm(true)}>
              {es ? "Borrar mis datos" : "Clear my data"}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- the welcome

const ACTS: { id: ActivityKey; icon: string; en: string; es: string }[] = [
  { id: "farming", icon: "farming", en: "Farming", es: "Cultivos" },
  { id: "fishing", icon: "fishing", en: "Fishing", es: "Pesca" },
  { id: "boating", icon: "boating", en: "Boats / guiding", es: "Botes / guía" },
  { id: "livestock", icon: "livestock", en: "Cattle / livestock", es: "Ganado" },
  { id: "home", icon: "home", en: "Living nearby", es: "Vivo cerca" },
  { id: "tours", icon: "tours", en: "Birdwatching / tourism", es: "Aves / turismo" },
  { id: "exploring", icon: "exploring", en: "Just exploring", es: "Solo estoy mirando" },
];
const WANT: { id: PlaceKind; icon: string; en: string; es: string }[] = [
  { id: "field", icon: "farming", en: "My farm or fields", es: "Mi finca o mis campos" },
  { id: "pasture", icon: "livestock", en: "My pasture", es: "Mi potrero" },
  { id: "launch", icon: "boating", en: "My usual boat route", es: "Mi ruta de bote" },
  { id: "fishing", icon: "fishing", en: "A fishing area", es: "Un lugar de pesca" },
  { id: "home", icon: "home", en: "My home / well", es: "Mi casa / pozo" },
];

function Chip({ on, onClick, icon, children }: { on: boolean; onClick: () => void; icon: string; children: ReactNode }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={on}
      className={`flex min-h-[56px] items-center gap-3 rounded-2xl border-2 px-4 text-left text-[17px] font-bold transition-colors ${on ? "border-action bg-action text-white" : "border-border bg-panel text-foreground hover:border-border-strong"}`}
    >
      <Icon name={icon} size={26} />
      <span className="flex-1">{children}</span>
      <span className={`grid h-6 w-6 place-items-center rounded-md border-2 ${on ? "border-white bg-white text-action" : "border-border-strong"}`} aria-hidden>
        {on && (
          <svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4.5 10.5l3.5 3.5 7.5-8" />
          </svg>
        )}
      </span>
    </button>
  );
}

function Welcome({ lang, prefs, done }: { lang: Lang; prefs: Prefs; done: (p: Prefs, places: PlaceKind[]) => void }) {
  const es = lang === "es";
  const [step, setStep] = useState<1 | 2>(1);
  const [acts, setActs] = useState<ActivityKey[]>(prefs.activities);
  const [want, setWant] = useState<PlaceKind[]>([]);
  const toggle = <K,>(list: K[], k: K) => (list.includes(k) ? list.filter((x) => x !== k) : [...list, k]);
  const finish = (places: PlaceKind[]) => done({ activities: acts, wantPlaces: places, onboarded: true }, places);
  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-background">
      <div className="mx-auto flex min-h-full max-w-[560px] flex-col px-5 pb-8 pt-6">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-2 text-[17px] font-bold">
            <Logo size={28} /> Town Lens
          </span>
          <button onClick={() => finish([])} className="min-h-[44px] rounded-full px-4 text-[16px] font-bold text-muted-foreground hover:bg-secondary">
            {es ? "Saltar" : "Skip"}
          </button>
        </div>
        {/* where you are in the welcome: two steps */}
        <div className="mt-5 flex items-center gap-3" aria-label={es ? `Paso ${step} de 2` : `Step ${step} of 2`}>
          <span className="flex flex-1 gap-1.5" aria-hidden>
            <span className="h-1.5 flex-1 rounded-full bg-action" />
            <span className={`h-1.5 flex-1 rounded-full transition-colors duration-300 ${step === 2 ? "bg-action" : "bg-border-strong"}`} />
          </span>
          <span className="text-[15px] font-bold text-muted-foreground">{es ? `Paso ${step} de 2` : `Step ${step} of 2`}</span>
        </div>
        {step === 1 ? (
          <>
            <h1 className="mt-6 text-[30px] font-bold leading-tight">{es ? "¿Para qué usa el humedal?" : "What do you use the wetland for?"}</h1>
            <p className="mt-2 text-[17px] text-muted-foreground">{es ? "Elija todas las que quiera. Así le mostramos primero lo que le sirve." : "Pick as many as you like. We'll show what matters to you first."}</p>
            <div className="mt-6 grid gap-2.5">
              {ACTS.map((a) => (
                <Chip key={a.id} on={acts.includes(a.id)} onClick={() => setActs(toggle(acts, a.id))} icon={a.icon}>
                  {a[lang]}
                </Chip>
              ))}
            </div>
            <div className="mt-auto pt-8 md:mt-10">
              <Button className="w-full" onClick={() => setStep(2)}>
                {es ? "Seguir" : "Continue"}
              </Button>
            </div>
          </>
        ) : (
          <>
            <h1 className="mt-6 text-[30px] font-bold leading-tight">{es ? "¿Hay lugares que quiera seguir?" : "Are there places you want to keep an eye on?"}</h1>
            <p className="mt-2 text-[17px] text-muted-foreground">
              {es
                ? "Puede marcar un punto aproximado en el mapa. No pedimos su dirección, y nada sale de este teléfono."
                : "You can mark an approximate spot on the map. We don't ask for your address, and nothing leaves this phone."}
            </p>
            <div className="mt-6 grid gap-2.5">
              {WANT.map((a) => (
                <Chip key={a.id} on={want.includes(a.id)} onClick={() => setWant(toggle(want, a.id))} icon={a.icon}>
                  {a[lang]}
                </Chip>
              ))}
            </div>
            <div className="mt-auto flex gap-2 pt-8 md:mt-10">
              <Button kind="quiet" onClick={() => finish([])} className="flex-1">
                {es ? "Ahora no" : "Skip for now"}
              </Button>
              <Button onClick={() => finish(want)} className="flex-1">
                {want.length ? (es ? "Marcar en el mapa" : "Mark on the map") : es ? "Listo" : "Done"}
              </Button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
