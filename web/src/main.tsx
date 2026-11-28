import { StrictMode, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App";
import Landing from "./Landing";
import Explorer from "./Explorer";
import { passes, setPasses, type Pass } from "./data";
import { dataUrl, setSite, setSummary, site, SITES, type Site } from "./lib/site";
import { measureStatus } from "./lib/measure";
import { MeasuringPage } from "./components/Measuring";
import { initialLang } from "./i18n";
import { agreement, agrees, MIN_AGREEMENT } from "./lib/agreement";

// "/"            the landing page
// "/map"         step 0, choose a place: the watched wetlands on one map, or anywhere in the Americas
//                ("/americas" too). Nothing opens on a default wetland.
// "/map/<slug>"  a watched wetland's record (pipeline/sites.json): the pass, then I to VII, then the map
// "/map/area-…"  an area a visitor drew and had measured (pipeline/serve.py); its progress until it's ready
// "/map#…"       older share links, which were all Caño Negro's (and "/mapa#…")
const path = window.location.pathname.replace(/\/+$/, "");
const chooser = path === "/americas" || ((path === "/map" || path === "/mapa") && !window.location.hash.slice(1));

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
      <a href="/map" className="mt-8 inline-block bg-foreground px-5 py-2.5 text-[17px] text-black hover:bg-white">
        Choose a place
      </a>
    </main>
  );
}

async function boot() {
  let page: ReactNode = <App />;
  if (path === "") page = <Landing />;
  else if (chooser) page = <Explorer />;
  else if (path.startsWith("/map/")) {
    const slug = decodeURIComponent(path.slice(5));
    let s: Site | undefined = SITES.find((x) => x.slug === slug);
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
  // index.html says Caño Negro; a wetland page names its own site (the landing and the chooser set their own)
  if (path.startsWith("/map/")) document.title = `Town Lens, ${site.name}`;
  createRoot(document.getElementById("root")!).render(<StrictMode>{page}</StrictMode>);
}
boot();

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js"));
}
