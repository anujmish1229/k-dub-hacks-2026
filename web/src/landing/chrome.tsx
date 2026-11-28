// The top bar and the footer the entry screen, the residents' page and the technical page share.
import type { ReactNode } from "react";
import { Segmented } from "../App";
import { SITES, sitePath } from "../lib/site";
import type { Lang } from "../i18n";
import { SideSwitch, type Side } from "./shared";

export function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden className="shrink-0">
      <circle cx="16" cy="16" r="12.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <circle cx="16" cy="16" r="6" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d="M5 19.5c3.6-2.2 7.4-2.2 11 0s7.4 2.2 11 0" fill="none" stroke="#2B6CB0" strokeWidth="2" />
    </svg>
  );
}

export function TopBar({ lang, setLang, side, cta }: { lang: Lang; setLang: (l: Lang) => void; side?: Side; cta?: ReactNode }) {
  const es = lang === "es";
  return (
    <header className="sticky top-0 z-30 border-b border-border bg-background/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-3 px-5 py-3 md:px-8">
        <a href="/?choose" className="flex items-center gap-2.5 text-foreground" aria-label={es ? "Town Lens, inicio" : "Town Lens, home"}>
          <Logo />
          <span className="whitespace-nowrap text-[20px] font-bold tracking-[-0.01em]">Town Lens</span>
        </a>
        <div className="flex items-center gap-2.5">
          {side && <SideSwitch lang={lang} value={side} />}
          <div className="hidden md:block">
            <Segmented items={[{ id: "es" as const, label: "ES" }, { id: "en" as const, label: "EN" }]} value={lang} onChange={setLang} label={es ? "Idioma" : "Language"} />
          </div>
          {cta}
        </div>
      </div>
    </header>
  );
}

const flagshipMap = () => sitePath(SITES.find((x) => x.flagship)!);

/** A footer in the manner of the ones collected on footer.design: the wordmark large, the site's links in a few plain
 *  columns, and one line with what matters most (the limits) next to the language. */
export function Footer({ lang, setLang }: { lang: Lang; setLang: (l: Lang) => void }) {
  const es = lang === "es";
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
  return (
    <footer className="mt-auto bg-foreground text-[#F5F2EA]">
      <div className="mx-auto max-w-[1200px] px-5 pb-8 pt-16 md:px-8 md:pt-20">
        <div className="grid gap-12 lg:grid-cols-[1.2fr_2fr]">
          <div>
            <p className="max-w-[28ch] text-[20px] leading-snug text-[#F5F2EA]/80">
              {es ? "El agua de los humedales, medida a través de las nubes, en palabras de todos." : "Wetland water, measured through the clouds, in everyone's words."}
            </p>
            <a href="/hoy" className="mt-6 inline-flex rounded-full bg-[#F5F2EA] px-5 py-2.5 text-[16px] font-bold text-foreground hover:bg-white">
              {es ? "Ver el agua de hoy" : "See today's water"}
            </a>
          </div>
          <nav className="grid gap-8 sm:grid-cols-3" aria-label={es ? "Pie de página" : "Footer"}>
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
        </div>

        {/* the wordmark, set large across the width */}
        <div className="mt-16 flex items-end gap-4 border-b border-[#F5F2EA]/15 pb-6 md:mt-20" aria-hidden>
          <Logo size={72} />
          <span className="text-[clamp(56px,11vw,150px)] font-bold leading-[0.8] tracking-[-0.035em]">Town Lens</span>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-4 text-[14px] text-[#F5F2EA]/65">
          <span>{es ? "Guía de planificación. El radar no mide la profundidad." : "A planning aid. Radar doesn't measure depth."}</span>
          <span>K-Dub Hacks 2026</span>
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
