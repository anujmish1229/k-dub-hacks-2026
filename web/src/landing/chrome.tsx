// The top bar and the footer the entry screen, the residents' page and the technical page share.
import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Segmented } from "../App";
import { SITES, sitePath } from "../lib/site";
import type { Lang } from "../i18n";
import { Logo, SideSwitch, type Side } from "./shared";

const Globe = lazy(() => import("./Globe"));

export { Logo };


export function TopBar({ lang, setLang, side, cta }: { lang: Lang; setLang: (l: Lang) => void; side?: Side; cta?: ReactNode }) {
  const es = lang === "es";
  // the footer is a screen of its own: the bar steps out of its way
  const [away, setAway] = useState(false);
  useEffect(() => {
    const f = document.getElementById("site-footer");
    if (!f) return;
    const io = new IntersectionObserver(([e]) => setAway(e.intersectionRatio > 0.12), { threshold: [0, 0.12, 0.3] });
    io.observe(f);
    return () => io.disconnect();
  }, []);
  return (
    <header className={`sticky top-0 z-30 border-b border-border bg-background/90 backdrop-blur-md transition-transform duration-500 ease-[cubic-bezier(0.33,1,0.68,1)] ${away ? "-translate-y-full" : ""}`}>
      <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-3 px-5 py-3 md:px-8">
        <a href="/?choose" className="flex items-center gap-2.5 text-foreground" aria-label={es ? "Town Lens, inicio" : "Town Lens, home"}>
          <Logo />
          <span className="whitespace-nowrap text-[20px] font-bold tracking-[-0.01em]">Town Lens</span>
        </a>
        <div className="flex items-center gap-2.5">
          {side && <SideSwitch lang={lang} value={side} />}
          <a href="/login" className="hidden whitespace-nowrap rounded-full px-3 py-1.5 text-[15px] font-bold text-muted-foreground hover:bg-secondary hover:text-foreground lg:inline">
            {es ? "Oficina de campo" : "Field office"}
          </a>
          <div className="hidden md:block">
            <Segmented items={[{ id: "es" as const, label: "ES" }, { id: "en" as const, label: "EN" }]} value={lang} onChange={setLang} label={es ? "Idioma" : "Language"} />
          </div>
          {cta}
        </div>
      </div>
    </header>
  );
}

/** the team, as on the submission */
const TEAM = ["Anuj Mishra", "Suad Alam", "Tamir Saif"];

const flagshipMap = () => sitePath(SITES.find((x) => x.flagship)!);

/** The wordmark set to the full width of the footer, re-fitted whenever the width or the font changes. With a
 *  water level, the letters fill with blue up to it, so the name reads as a gauge of the lagoon today. */
function Wordmark({ level }: { level: number | null }) {
  const box = useRef<HTMLDivElement>(null);
  const text = useRef<HTMLSpanElement>(null);
  const [px, setPx] = useState(120);
  useLayoutEffect(() => {
    const fit = () => {
      if (!box.current || !text.current) return;
      const w = box.current.clientWidth;
      const at = parseFloat(getComputedStyle(text.current).fontSize);
      const tw = text.current.getBoundingClientRect().width;
      if (tw > 0) setPx((at * w) / tw);
    };
    fit();
    const ro = new ResizeObserver(fit);
    if (box.current) ro.observe(box.current);
    document.fonts?.ready.then(fit);
    return () => ro.disconnect();
  }, []);
  const pct = level === null ? null : Math.round(Math.max(0.04, Math.min(1, level)) * 100);
  // one wave tile (200 × 100, stretched to the letters' height): water below a gentle curve at the level
  const wave = (fill: string, lift: number) => {
    const y = 100 - (pct ?? 0) + lift;
    const d = `M0 ${y} C 50 ${y - 3.2}, 50 ${y - 3.2}, 100 ${y} S 150 ${y + 3.2}, 200 ${y} V100 H0 Z`;
    return `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 200 100' preserveAspectRatio='none'><path d='${d}' fill='${fill}'/></svg>`)}")`;
  };
  return (
    <div ref={box} className="w-full overflow-hidden" aria-hidden>
      <span
        ref={text}
        className={`inline-block whitespace-nowrap font-bold leading-[0.78] tracking-[-0.045em] ${pct === null ? "" : "tl-waves"}`}
        style={{
          fontSize: `${px}px`,
          paddingBottom: "0.06em",
          ...(pct === null
            ? { color: "#F5F2EA" }
            : {
                color: "transparent",
                backgroundColor: "#F5F2EA",
                backgroundImage: `${wave("#5DA0E6", 0)}, ${wave("#3F7FC4", -1.8)}`,
                backgroundSize: "2.4em 100%, 3.1em 100%",
                backgroundRepeat: "repeat-x",
                WebkitBackgroundClip: "text",
                backgroundClip: "text",
              }),
        }}
      >
        Town Lens
      </span>
    </div>
  );
}

/** The technical page's footer: a line about the project and the links on the left, a globe of the wetlands Town
 *  Lens watches on the right, then the name across the whole width, filled to today's water level. */
export function Footer({ lang, setLang, waterPct }: { lang: Lang; setLang: (l: Lang) => void; waterPct?: number }) {
  const es = lang === "es";
  const level = waterPct === undefined ? null : 1 + waterPct / 100;
  const cols: { title: string; links: [string, string, boolean?][] }[] = [
    {
      title: "Caño Negro",
      links: [
        [es ? "El agua hoy" : "Today's water", "/hoy"],
        [es ? "El mapa" : "The map", flagshipMap()],
        [es ? "Otros humedales" : "Other wetlands", "/americas"],
      ],
    },
    {
      title: es ? "Cómo se mide" : "How it's measured",
      links: [
        [es ? "El método" : "The method", "/tech#how"],
        [es ? "La comprobación" : "The check", "/tech#proof"],
        [es ? "ODS 6 de la ONU" : "UN SDG 6", "/tech#sdg"],
      ],
    },
    {
      title: es ? "Datos abiertos" : "Open data",
      links: [
        ["NASA-ISRO NISAR", "https://nisar.jpl.nasa.gov/", true],
        ["NASA OPERA", "https://www.jpl.nasa.gov/go/opera/", true],
        ["JRC Global Surface Water", "https://global-surface-water.appspot.com/", true],
        ["OpenStreetMap", "https://www.openstreetmap.org/copyright", true],
      ],
    },
  ];
  const others = SITES.length - 1;
  return (
    // one screen tall: the words and the globe share what the name and the last line leave
    <footer id="site-footer" className="mt-auto flex min-h-dvh flex-col overflow-hidden bg-foreground text-[#F5F2EA] lg:h-dvh">
      <div className="mx-auto flex w-full max-w-[1200px] flex-1 flex-col justify-center px-5 pt-14 md:px-8 lg:min-h-0 lg:pt-10">
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-[minmax(0,1fr)_auto] lg:gap-16">
          <div>
            <p className="max-w-[22ch] text-[28px] font-bold leading-[1.15] tracking-[-0.01em] md:text-[34px]">
              {es ? "El agua de los humedales, medida a través de las nubes." : "Wetland water, measured through the clouds."}
            </p>
            <a href="/hoy" className="mt-6 inline-flex min-h-[48px] items-center rounded-full bg-[#F5F2EA] px-6 text-[16px] font-bold text-foreground transition-colors hover:bg-white">
              {es ? "Ver el agua de hoy" : "See today's water"}
            </a>
            <nav className="mt-10 grid gap-8 sm:grid-cols-3" aria-label={es ? "Pie de página" : "Footer"}>
              {cols.map((c) => (
                <div key={c.title}>
                  <h3 className="text-[14px] font-bold text-[#F5F2EA]/55">{c.title}</h3>
                  <ul className="mt-3 space-y-2">
                    {c.links.map(([label, href, ext]) => (
                      <li key={label}>
                        <a href={href} {...(ext ? { target: "_blank", rel: "noreferrer" } : {})} className="text-[16px] text-[#F5F2EA]/90 underline-offset-4 hover:text-white hover:underline">
                          {label}
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </nav>
            <div className="mt-10">
              <h3 className="text-[14px] font-bold text-[#F5F2EA]/55">{es ? "Hecho por" : "Made by"}</h3>
              <ul className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-[20px] font-bold">
                {TEAM.map((n) => (
                  <li key={n}>{n}</li>
                ))}
              </ul>
            </div>
          </div>
          <figure className="mx-auto w-full min-w-0 max-w-[440px] lg:w-[min(440px,46dvh)]">
            <Suspense fallback={<div className="aspect-square" />}>
              <Globe label={es ? "Un globo con los humedales que vigila Town Lens" : "A globe with the wetlands Town Lens watches"} />
            </Suspense>
            <figcaption className="mt-2 text-center text-[14px] text-[#F5F2EA]/60">
              <span className="mr-1.5 inline-block size-2.5 rounded-full bg-[#5DA0E6] align-middle" aria-hidden />
              {es ? `Caño Negro y ${others} humedales más, medidos igual. Arrastre para girar.` : `Caño Negro and ${others} more wetlands, measured the same way. Drag to turn.`}
            </figcaption>
          </figure>
        </div>
      </div>

      {/* the name, edge to edge */}
      <div className="mt-10 px-3 md:px-5">
        <Wordmark level={level} />
      </div>

      <div className="mx-auto max-w-[1200px] px-5 md:px-8">
        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#F5F2EA]/15 py-6 text-[14px] text-[#F5F2EA]/65">
          <span className="flex items-center gap-2.5">
            <Logo size={26} />
            {level !== null
              ? es
                ? `Las letras tienen tanta agua como la laguna hoy: ${Math.round(level * 100)} % de lo normal.`
                : `The letters hold as much water as the lagoon today: ${Math.round(level * 100)}% of normal.`
              : es
                ? "Guía de planificación. El radar no mide la profundidad."
                : "A planning aid. Radar doesn't measure depth."}
          </span>
          <span>{level === null ? "K-Dub Hacks 2026" : es ? "Guía de planificación; el radar no mide la profundidad. K-Dub Hacks 2026" : "A planning aid; radar doesn't measure depth. K-Dub Hacks 2026"}</span>
          <div className="flex items-center gap-1">
            {(["es", "en"] as const).map((l) => (
              <button
                key={l}
                onClick={() => setLang(l)}
                aria-pressed={lang === l}
                className={`rounded-full px-3 py-1 text-[14px] font-bold ${lang === l ? "bg-[#F5F2EA] text-foreground" : "text-[#F5F2EA]/70 hover:text-white"}`}
              >
                {l === "es" ? "Español" : "English"}
              </button>
            ))}
          </div>
        </div>
      </div>
    </footer>
  );
}
