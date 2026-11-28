// "/": the door. Two halves, each a large invitation over a live preview of what's behind it:
// residents on the left (light, plain words), technical visitors on the right (dark, the measurement).
// The choice is remembered; next time "/" goes straight to that side.
import { useEffect, useState } from "react";
import { ArrowRight } from "lucide-react";
import { Segmented } from "../App";
import { initialLang, saveLang, type Lang } from "../i18n";
import { LagoonPicture, SIDE_PATH, saveSide, useLive, type Side } from "./shared";

export default function Entry() {
  const [lang, setLang] = useState<Lang>(initialLang);
  const live = useLive(lang);
  const es = lang === "es";
  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = "Town Lens";
    saveLang(lang);
  }, [lang]);

  const go = (s: Side) => () => saveSide(s);

  return (
    <div className="relative flex min-h-dvh flex-col bg-black lg:flex-row">
      {/* brand and language, floating over the seam */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-center justify-between px-6 py-5 lg:px-10">
        <div className="pointer-events-auto flex items-center gap-2.5 rounded-full bg-black/80 py-1.5 pl-2 pr-4 text-foreground backdrop-blur-sm">
          <svg viewBox="0 0 32 32" className="size-7" aria-hidden>
            <circle cx="16" cy="16" r="12.5" fill="none" stroke="currentColor" strokeWidth="1.3" />
            <circle cx="16" cy="16" r="6" fill="none" stroke="currentColor" strokeWidth="1.3" />
            <path d="M5 19.5c3.6-2.2 7.4-2.2 11 0s7.4 2.2 11 0" fill="none" stroke="#2f8ad6" strokeWidth="1.6" />
          </svg>
          <span className="text-[22px] italic leading-none">Town Lens</span>
        </div>
        <div className="pointer-events-auto">
          <Segmented items={[{ id: "es" as const, label: "ES" }, { id: "en" as const, label: "EN" }]} value={lang} onChange={setLang} label={es ? "Idioma" : "Language"} />
        </div>
      </div>

      {/* residents */}
      <a
        href={SIDE_PATH.residents}
        onClick={go("residents")}
        className="group relative flex min-w-0 flex-1 flex-col justify-center overflow-hidden bg-[#F1ECE0] px-6 pb-10 pt-24 text-[#1C2420] transition-[flex-grow] duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] lg:min-h-dvh lg:px-12 lg:pb-14 lg:hover:grow-[1.25]"
        style={{ fontFamily: '"Atkinson Hyperlegible", system-ui, sans-serif' }}
      >
        <div className="mx-auto w-full min-w-0 max-w-[min(520px,52dvh)] lg:max-w-[min(520px,50dvh)]">
          <div className="overflow-hidden rounded-xl border border-[#8A5A36]/50 bg-[#FBF8F1] p-3 shadow-[0_18px_40px_-24px_rgba(46,94,62,0.45)] transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:-translate-y-1">
            {live ? <LagoonPicture live={live} tone="light" className="rounded-md" /> : <div className="aspect-square w-full rounded-md bg-[#E6EBDA]" />}
            <p className="px-1 pb-1 pt-3 text-[17px] font-bold leading-snug">{live?.plain.sentence ?? " "}</p>
          </div>
          <h2 className="mt-7 text-[clamp(32px,3.8vw,52px)] font-bold leading-[1.02] tracking-[-0.01em]">
            {es ? "¿Vive cerca de un humedal?" : "Live near a wetland?"}
          </h2>
          <span className="mt-5 inline-flex items-center gap-2 rounded-full bg-[#2E5E3E] px-6 py-3.5 text-[18px] font-bold text-white transition-colors group-hover:bg-[#214A2E]">
            {es ? "Ver el agua de hoy" : "See today's water"}
            <ArrowRight className="size-5 transition-transform duration-300 group-hover:translate-x-1" strokeWidth={2} />
          </span>
        </div>
      </a>

      {/* technical */}
      <a
        href={SIDE_PATH.technical}
        onClick={go("technical")}
        className="group relative flex min-w-0 flex-1 flex-col justify-center overflow-hidden border-t border-border bg-black px-6 pb-10 pt-12 text-foreground transition-[flex-grow] duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] lg:min-h-dvh lg:border-l lg:border-t-0 lg:px-12 lg:pb-14 lg:pt-28 lg:hover:grow-[1.25]"
      >
        <div className="mx-auto w-full min-w-0 max-w-[min(520px,52dvh)] lg:max-w-[min(520px,50dvh)]">
          <div className="relative overflow-hidden border border-border bg-panel transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:-translate-y-1">
            {live ? <LagoonPicture live={live} tone="dark" label={false} /> : <div className="aspect-square w-full" />}
            {live && (
              <div className="absolute left-3 top-3 border border-border bg-black/85 px-4 py-3 backdrop-blur-sm">
                <div className={`text-[56px] leading-[0.86] tracking-[-0.03em] lnum ${live.pct < 0 ? "text-dry" : "text-water-ink"}`}>
                  {live.pct > 0 ? "+" : live.pct < 0 ? "−" : ""}
                  {Math.abs(live.pct)}%
                </div>
                <div className="mt-1.5 text-[14px] text-muted-foreground">{es ? "agua abierta vs. lo normal" : "open water vs normal"}</div>
                <div className="font-mono text-[11px] text-faint">NISAR {live.pass.date}</div>
              </div>
            )}
          </div>
          <h2 className="mt-7 text-[clamp(32px,3.8vw,52px)] italic leading-[1.02]">{es ? "¿Busca los datos?" : "Here for the data?"}</h2>
          <span className="mt-5 inline-flex items-center gap-2 bg-foreground px-6 py-3.5 text-[18px] text-black transition-colors group-hover:bg-white">
            {es ? "Ver cómo funciona" : "See how it works"}
            <ArrowRight className="size-5 transition-transform duration-300 group-hover:translate-x-1" strokeWidth={1.6} />
          </span>
        </div>
      </a>
    </div>
  );
}
