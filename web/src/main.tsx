import { lazy, StrictMode, Suspense, type ComponentType, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import { SIDE_PATH, savedSide } from "./landing/shared";
import { passes, setDetectedFlags, setPasses, type DetectedFlag, type Pass } from "./data";
import { dataUrl, setSite, setSummary, site, SITES, type Site } from "./lib/site";
import { bundledAreas, measureStatus } from "./lib/measure";
import { initialLang } from "./i18n";
import { agreement, agrees, MIN_AGREEMENT } from "./lib/agreement";

// "/"            the entry screen: residents (left) or technical (right); a remembered choice goes straight there
//                ("/?choose" always shows the entry screen)
// "/hoy"         the residents' guide: Today, then /hoy/places, /hoy/plan, /hoy/community and an activity page
//                each (/hoy/farming, /hoy/boating, /hoy/fishing, /hoy/livestock, /hoy/home-water, /hoy/tours)
// "/tech"        the technical page: how it's measured and checked
// "/login"       the field office's sign-in: demo buttons for the office, a ranger and a resident
// "/ops"         the field office (coordinator): the board, then /ops/jobs, /ops/jobs/<code>, /ops/schedule,
//                /ops/requests, /ops/crews, /ops/resources, /ops/water, /ops/people
// "/campo"       the field crew's phone view: offers, today's route, /campo/<code> for a job and its report
// "/map"         Caño Negro, the flagship (it becomes "/map/cano-negro"): the demo opens on the real record
// "/americas"    choose another place: the watched wetlands on one map, or anywhere in the Americas (the scale-up)
// "/map/<slug>"  a watched wetland's record (pipeline/sites.json): the pass, then I to VII, then the map
// "/map/area-…"  an area a visitor drew and had measured (pipeline/serve.py); its progress until it's ready
// "/map#…"       older share links, which were all Caño Negro's (and "/mapa#…")
let path = window.location.pathname.replace(/\/+$/, "");
if ((path === "/map" || path === "/mapa") && !window.location.hash.slice(1)) {
  path = `/map/${SITES.find((x) => x.flagship)!.slug}`;
  window.history.replaceState(null, "", path + window.location.search);
}
const chooser = path === "/americas";
if (path === "" && !new URLSearchParams(window.location.search).has("choose")) {
  const side = savedSide();
  if (side) {
    path = SIDE_PATH[side];
    window.history.replaceState(null, "", path);
  }
}

// why a watched wetland opens without a number: still processing, no monthly normal, or a failed check
type Why = { kind: "processing" } | { kind: "noNormal" } | { kind: "disagree"; f1: number };

function NotReady({ name, why }: { name: string; why: Why }) {
  return (
    <main className="mx-auto max-w-[560px] px-6 py-24">
      <h1 className="text-[40px] italic leading-tight">{name}</h1>
      <p className="mt-4 text-[18px] text-muted-foreground">
        {why.kind === "noNormal"
          ? "Its radar passes are measured, but NASA's OPERA water maps barely see this place, so there is no monthly normal to compare them with, and we don't show a number without one. You can still draw an area there and read its water history."
          : why.kind === "disagree"
            ? `Its radar passes are measured, but they fail the check: NISAR and NASA's OPERA maps agree on only ${Math.round(why.f1 * 100)}% of the water here (we need ${Math.round(MIN_AGREEMENT * 100)}% or more). Until someone checks it on the ground, we don't show a number. You can still draw an area there and read its water history.`
            : "The radar passes for this wetland haven't been processed yet. You can still draw an area there and read its water history."}
      </p>
      <a href="/americas" className="mt-8 inline-block bg-action px-5 py-2.5 text-[17px] text-white hover:bg-action-deep">
        Choose another place
      </a>
    </main>
  );
}

// each page is its own chunk, so the residents' guide (often opened on a phone on a slow connection) doesn't
// download the live map, the 3D model or the explorer
const App = lazyPage(() => import("./App"));
const Entry = lazyPage(() => import("./landing/Entry"));
const ResidentApp = lazyPage(() => import("./resident/ResidentApp"));
const Technical = lazyPage(() => import("./landing/Technical"));
const Explorer = lazyPage(() => import("./Explorer"));
const Login = lazyPage(() => import("./ops/Login"));
const OpsApp = lazyPage(() => import("./ops/OpsApp"));
const Campo = lazyPage(() => import("./ops/Campo"));
const MeasuringPage = lazy(() => import("./components/Measuring").then((m) => ({ default: m.MeasuringPage })));
function lazyPage(load: () => Promise<{ default: ComponentType }>) {
  const C = lazy(load);
  return () => (
    <Suspense fallback={<div className="min-h-dvh bg-background" />}>
      <C />
    </Suspense>
  );
}

async function boot() {
  let page: ReactNode = <App />;
  if (path === "") page = <Entry />;
  else if (path === "/hoy" || path.startsWith("/hoy/")) page = <ResidentApp />;
  else if (path === "/tech") page = <Technical />;
  else if (path === "/login") page = <Login />;
  else if (path === "/ops" || path.startsWith("/ops/")) page = <OpsApp />;
  else if (path === "/campo" || path.startsWith("/campo/")) page = <Campo />;
  else if (chooser) page = <Explorer />;
  else if (path.startsWith("/map/")) {
    const slug = decodeURIComponent(path.slice(5));
    let s: Site | undefined = SITES.find((x) => x.slug === slug);
    if (!s && slug.startsWith("area-")) s = (await bundledAreas()).find((a) => a.slug === slug)?.site;
    if (!s && slug.startsWith("area-")) {
      // an area a visitor had measured: ready areas open like a watched wetland, others show the progress
      try {
        const r = await measureStatus(slug);
        if (r.body.state === "ready" && r.body.site) s = r.body.site;
        else page = <MeasuringPage lang={initialLang()} slug={slug} />;
      } catch {
        page = <MeasuringPage lang={initialLang()} slug={slug} />;
      }
    }
    if (!s && !slug.startsWith("area-")) page = <Explorer />;
    else if (s && !s.flagship) {
      setSite(s);
      let all: Pass[] = [];
      try {
        const [list, summary] = await Promise.all([fetch(dataUrl("passes.json")).then((r) => r.json()), fetch(dataUrl("summary.json")).then((r) => r.json())]);
        all = list as Pass[];
        // only passes that were measured and compared with a monthly normal, at a site whose check holds up
        setPasses(agrees(all) ? all.filter((p) => p.measured?.normal) : []);
        setSummary({ ...summary, everWetSpan: summary.everWetSpan || "" });
      } catch {
        setPasses([]);
      }
      if (!passes.length) {
        const f1 = agreement(all);
        const why: Why = all.some((p) => p.measured?.normal) && f1 !== null ? { kind: "disagree", f1 } : all.some((p) => p.measured) ? { kind: "noNormal" } : { kind: "processing" };
        page = <NotReady name={`${s.name}, ${s.country}`} why={why} />;
      }
    }
  }
  // the drainage detector's flags for this site, when the pipeline has written them (else labelled examples / none)
  if (path.startsWith("/map/") || path.startsWith("/map#") || path === "/map") {
    const list = await fetch(dataUrl("flags.json"))
      .then((r) => (r.ok && (r.headers.get("content-type") ?? "").includes("json") ? (r.json() as Promise<DetectedFlag[]>) : null))
      .catch(() => null);
    if (Array.isArray(list)) setDetectedFlags(list);
  }
  // index.html says Caño Negro; a wetland page names its own site (the landing and the chooser set their own)
  if (path.startsWith("/map/")) document.title = `Town Lens, ${site.name}`;
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <Suspense fallback={<div className="min-h-dvh bg-background" />}>{page}</Suspense>
    </StrictMode>,
  );
}
boot();

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js"));
}
