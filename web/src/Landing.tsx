import { useEffect, useState } from "react";
import { SITES, sitePath } from "./lib/site";
import { ArrowRight } from "lucide-react";
import { Mark, Segmented } from "./App";
import { LensMap } from "./map/LensMap";
import { c, copy } from "./landing-copy";
import { fmtNum, initialLang, saveLang, type Lang } from "./i18n";
import jrc from "../public/data/jrc.json";

function Figure({ lang, value, unit, line, source, delay }: { lang: Lang; value: number; unit: string; line: string; source: string; delay: number }) {
  return (
    <div className="settle grid grid-cols-[auto_1fr] items-end gap-x-5 border-t border-border pt-2.5" style={{ animationDelay: `${delay}ms`, animationFillMode: "both" }}>
      <div className="flex items-baseline gap-2">
        <span className="text-[clamp(56px,7vw,92px)] leading-[0.86] tracking-[-0.03em] lnum">{fmtNum(lang, value)}</span>
        <span className="text-[clamp(20px,2vw,26px)] italic text-muted-foreground">{unit}</span>
      </div>
      <div className="pb-1">
        <p className="max-w-[30ch] text-[17px] leading-snug">{line}</p>
        <p className="mt-1 font-mono text-[11px] text-faint">{source}</p>
      </div>
    </div>
  );
}

function Section({ id, title, children }: { id?: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="mx-auto grid max-w-[1240px] gap-8 border-t border-border px-6 py-20 md:grid-cols-12 md:px-10 md:py-28">
      <h2 className="text-[clamp(30px,3.6vw,46px)] italic leading-[1.05] md:col-span-4">{title}</h2>
      <div className="md:col-span-8">{children}</div>
    </section>
  );
}

export default function Landing() {
  const [lang, setLang] = useState<Lang>(initialLang);
  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = lang === "es" ? "Town Lens: el agua de Caño Negro, bajo las nubes" : "Town Lens: Caño Negro's water, under the clouds";
    saveLang(lang);
  }, [lang]);

  return (
    <div className="min-h-dvh bg-black text-foreground">
      <header className="sticky top-0 z-20 border-b border-border bg-black">
        <div className="mx-auto flex max-w-[1240px] items-center justify-between gap-4 px-6 py-3 md:px-10">
          <Mark lang={lang} />
          <nav className="hidden items-center gap-7 text-[16px] text-muted-foreground lg:flex" aria-label={lang === "es" ? "Secciones" : "Sections"}>
            <a href="#problema" className="hover:text-foreground">{c(lang, copy.navProblem)}</a>
            <a href="#como" className="hover:text-foreground">{c(lang, copy.navHow)}</a>
            <a href="#datos" className="hover:text-foreground">{c(lang, copy.navData)}</a>
            <a href="/americas" className="hover:text-foreground">{lang === "es" ? "Las Américas" : "The Americas"}</a>
          </nav>
          <div className="flex items-center gap-2">
            <Segmented
              items={[
                { id: "es" as const, label: "ES" },
                { id: "en" as const, label: "EN" },
              ]}
              value={lang}
              onChange={setLang}
              label={lang === "es" ? "Idioma" : "Language"}
            />
            <a href={sitePath(SITES.find((x) => x.flagship)!)} className="hidden border border-border-strong px-3.5 py-1.5 text-[16px] hover:bg-secondary sm:block">
              {c(lang, copy.open)}
            </a>
          </div>
        </div>
      </header>

      <main>
        {/* first viewport: the numbers lead */}
        <section className="mx-auto grid max-w-[1240px] gap-10 px-6 pb-16 pt-6 md:grid-cols-12 md:px-10 md:pt-8">
          <div className="md:col-span-6">
            <div className="space-y-4">
              <Figure lang={lang} value={jrc.refuge.everWaterHa} unit={c(lang, copy.fig1Unit)} line={c(lang, copy.fig1Line)} source={c(lang, copy.srcJrc)} delay={0} />
              <Figure lang={lang} value={jrc.refuge.permanentHa} unit="ha" line={c(lang, copy.fig2Line)} source={c(lang, copy.srcJrc)} delay={120} />
              <Figure lang={lang} value={6} unit={c(lang, copy.fig3Unit)} line={c(lang, copy.fig3Line)} source={c(lang, copy.srcNisar)} delay={240} />
            </div>
            <h1 className="mt-7 max-w-[22ch] text-[clamp(30px,3.2vw,42px)] italic leading-[1.08]">{c(lang, copy.headline)}</h1>
            <p className="mt-3 max-w-[56ch] text-[18px] leading-[1.45] text-muted-foreground">{c(lang, copy.sub)}</p>
            <div className="mt-5 flex flex-wrap gap-3">
              <a href={sitePath(SITES.find((x) => x.flagship)!)} className="flex items-center gap-2 bg-foreground px-5 py-3 text-[18px] text-black hover:bg-white">
                {c(lang, copy.open)} <ArrowRight className="size-4" strokeWidth={1.6} />
              </a>
              <a href="/americas" className="border border-border-strong px-5 py-3 text-[18px] hover:bg-secondary">
                {c(lang, copy.choose)}
              </a>
            </div>
          </div>

          <figure className="md:col-span-6 md:pl-6">
            <div className="relative h-[420px] border border-border md:sticky md:top-24 md:h-[min(600px,calc(100dvh-150px))]">
              <LensMap lang={lang} mode="result" lensOn focusFlag={null} onFocusFlag={() => {}} />
            </div>
            <figcaption className="mt-2.5 text-[15px] italic text-muted-foreground">{c(lang, copy.lensCaption)}</figcaption>
          </figure>
        </section>

        <Section id="problema" title={c(lang, copy.problemTitle)}>
          <ol className="border-t border-border">
            {copy.problem.map((p, i) => (
              <li key={i} className="grid grid-cols-[1fr_auto] items-baseline gap-6 border-b border-border py-4">
                <p className="text-[20px] leading-snug">{c(lang, p.fact)}</p>
                <span className="font-mono text-[11px] text-faint">{p.src}</span>
              </li>
            ))}
          </ol>
        </Section>

        <Section title={c(lang, copy.nowTitle)}>
          <dl className="border-t border-border">
            {copy.nowRows.map((r, i) => (
              <div key={i} className="grid gap-1 border-b border-border py-4 md:grid-cols-[16rem_1fr] md:gap-6">
                <dt className="text-[20px] italic">{c(lang, r.k)}</dt>
                <dd className="text-[18px] leading-snug text-muted-foreground">{c(lang, r.v)}</dd>
              </div>
            ))}
          </dl>
        </Section>

        <Section id="como" title={c(lang, copy.howTitle)}>
          <ol className="border-t border-border">
            {copy.howSteps.map((s, i) => (
              <li key={i} className="grid grid-cols-[3rem_1fr] gap-4 border-b border-border py-4 md:grid-cols-[3rem_16rem_1fr]">
                <span className="text-[20px] italic text-faint">{["I", "II", "III", "IV", "V"][i]}</span>
                <span className="text-[20px] italic">{c(lang, s.t)}</span>
                <span className="col-start-2 text-[18px] leading-snug text-muted-foreground md:col-start-3">{c(lang, s.d)}</span>
              </li>
            ))}
          </ol>
        </Section>

        <Section title={c(lang, copy.sdgTitle)}>
          <p className="max-w-[62ch] text-[21px] leading-[1.5]">{c(lang, copy.sdgBody)}</p>
        </Section>

        <Section id="americas" title={lang === "es" ? "El mismo lente, en las Américas" : "The same lens, across the Americas"}>
          <p className="max-w-[62ch] text-[19px] leading-[1.5] text-muted-foreground">
            {lang === "es"
              ? "Caño Negro es el caso que investigamos a fondo. El mismo radar pasa sobre humedales de todo el continente, así que vigilamos más y dejamos explorar cualquier otro lugar con la historia del agua de 1984 a 2021."
              : "Caño Negro is the case we researched in depth. The same radar passes over wetlands across both continents, so we watch more of them, and anywhere else can be explored with its 1984 to 2021 water history."}
          </p>
          <ol className="mt-6 border-t border-border">
            {SITES.map((x) => (
              <li key={x.slug} className="grid gap-1 border-b border-border py-3.5 md:grid-cols-[16rem_1fr] md:gap-6">
                <a href={sitePath(x)} className="text-[20px] italic hover:underline hover:underline-offset-4">
                  {x.name}
                  <span className="ml-2 text-[14px] not-italic text-faint">{x.country}</span>
                </a>
                <span className="text-[17px] leading-snug text-muted-foreground">{x.problem}</span>
              </li>
            ))}
          </ol>
          <a href="/americas" className="mt-6 inline-flex items-center gap-2 border border-border-strong px-5 py-2.5 text-[18px] hover:bg-secondary">
            {lang === "es" ? "Abrir el mapa de las Américas" : "Open the Americas map"} <ArrowRight className="size-4" strokeWidth={1.6} />
          </a>
        </Section>

        <Section title={c(lang, copy.forTitle)}>
          <dl className="border-t border-border">
            {copy.forRows.map((r, i) => (
              <div key={i} className="grid gap-1 border-b border-border py-4 md:grid-cols-[16rem_1fr] md:gap-6">
                <dt className="text-[20px] italic">{c(lang, r.who)}</dt>
                <dd className="text-[18px] leading-snug text-muted-foreground">{c(lang, r.what)}</dd>
              </div>
            ))}
          </dl>
        </Section>

        <Section id="datos" title={c(lang, copy.dataTitle)}>
          <dl className="border-t border-border">
            {copy.data.map(([name, who]) => (
              <div key={name} className="flex items-baseline justify-between gap-6 border-b border-border py-3.5">
                <dt className="text-[19px]">{name}</dt>
                <dd className="font-mono text-[12px] text-faint">{who}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-5 max-w-[62ch] text-[16px] italic leading-snug text-muted-foreground">{c(lang, copy.honest)}</p>
        </Section>

        <section className="border-t border-border">
          <div className="mx-auto flex max-w-[1240px] flex-col items-start gap-6 px-6 py-24 md:flex-row md:items-end md:justify-between md:px-10">
            <h2 className="text-[clamp(44px,6vw,84px)] italic leading-none">{c(lang, copy.closeTitle)}</h2>
            <div className="flex flex-wrap items-center gap-4">
              <a href="/americas" className="flex items-center gap-2 border border-border-strong px-6 py-3.5 text-[19px] hover:bg-secondary">
                {c(lang, copy.choose)}
              </a>
              <a href={sitePath(SITES.find((x) => x.flagship)!)} className="flex items-center gap-2 bg-foreground px-6 py-3.5 text-[19px] text-black hover:bg-white">
                {c(lang, copy.open)} <ArrowRight className="size-4" strokeWidth={1.6} />
              </a>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-[1240px] flex-wrap items-baseline justify-between gap-3 px-6 py-6 text-[14px] italic text-faint md:px-10">
          <span>{c(lang, copy.footnote)}</span>
          <span>K-Dub Hacks 2026</span>
        </div>
      </footer>
    </div>
  );
}
