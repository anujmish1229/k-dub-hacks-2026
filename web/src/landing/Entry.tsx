// "/": the door. Two halves in one palette, each a large invitation over a live preview of what's behind it:
// residents first (left on wide screens, top on phones), technical visitors second. The page is exactly one screen
// tall at every size. Choosing a side widens that half to fill the screen while its words fade, in the next page's
// ground colour; the browser then cross-fades into the page (@view-transition in index.css). The choice is remembered.
import { useEffect, useState, type MouseEvent } from "react";
import { ArrowRight } from "lucide-react";
import { fmtNum, initialLang, saveLang, type Lang } from "../i18n";
import { Logo } from "./chrome";
import { Segmented } from "../App";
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

  const [leaving, setLeaving] = useState<Side | null>(null);
  const choose = (s: Side) => (e: MouseEvent<HTMLAnchorElement>) => {
    saveSide(s);
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    e.preventDefault();
    if (leaving) return;
    setLeaving(s);
    window.setTimeout(() => (window.location.href = SIDE_PATH[s]), 560);
  };
  // while leaving: the chosen half takes the whole screen, the other folds away, and the words fade
  const half = (s: Side) =>
    leaving ? (leaving === s ? { flexGrow: 1, background: "var(--background)" } : { flexGrow: 0, paddingLeft: 0, paddingRight: 0, paddingTop: 0, paddingBottom: 0, borderWidth: 0 }) : undefined;
  const words = (s: Side) => (leaving ? `transition-[opacity,transform] duration-300 ${leaving === s ? "opacity-0 -translate-y-2" : "opacity-0"}` : "");

  const pct = live ? `${live.pct > 0 ? "+" : live.pct < 0 ? "−" : ""}${Math.abs(live.pct)}%` : "";
  // the preview's size follows the screen's height, so the button is always on screen
  const pic = "aspect-square w-[clamp(84px,calc(50dvh-300px),112px)] lg:w-[clamp(220px,calc(100dvh-470px),440px)]";

  return (
    <div className="relative flex h-dvh flex-col overflow-hidden bg-background text-foreground lg:flex-row">
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex h-16 items-center justify-between px-5 lg:h-20 lg:px-12">
        <div className="pointer-events-auto flex items-center gap-2.5">
          <Logo />
          <span className="text-[20px] font-bold tracking-[-0.01em]">Town Lens</span>
        </div>
        <div className="pointer-events-auto flex items-center gap-3">
          {/* the third door, for the people who do the work: the refuge office, its crews, residents sending reports */}
          <a href="/login" className="whitespace-nowrap rounded-full border border-border-strong bg-panel px-3.5 py-1.5 text-[15px] font-bold hover:border-foreground">
            {es ? "Oficina de campo" : "Field office"}
          </a>
          <Segmented items={[{ id: "es" as const, label: "ES" }, { id: "en" as const, label: "EN" }]} value={lang} onChange={setLang} label={es ? "Idioma" : "Language"} />
        </div>
      </div>

      {/* residents */}
      <a href={SIDE_PATH.residents} onClick={choose("residents")} style={half("residents")} className={`group relative flex min-h-0 min-w-0 flex-1 flex-col justify-center overflow-hidden bg-background px-5 pb-5 pt-16 transition-[flex-grow,padding,background-color] duration-[550ms] ease-[cubic-bezier(0.65,0,0.35,1)] lg:px-12 lg:pb-10 lg:pt-20 ${leaving ? "" : "lg:hover:grow-[1.2]"}`}>
        <div className={`mx-auto w-full max-w-[480px] ${words("residents")}`}>
          <div className="flex items-center gap-4 rounded-2xl border border-border bg-panel p-2.5 shadow-[0_20px_50px_-30px_rgba(21,32,27,0.45)] transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:-translate-y-1 lg:block lg:w-fit lg:p-3">
            <div className={`${pic} shrink-0 overflow-hidden rounded-lg bg-[#E9ECDF]`}>{live && <LagoonPicture live={live} label={false} className="h-full w-full" />}</div>
            <p className="min-w-0 text-[16px] font-bold leading-snug lg:max-w-[clamp(220px,calc(100dvh-470px),440px)] lg:px-1 lg:pb-1 lg:pt-3 lg:text-[17px]">{live?.plain.sentence ?? " "}</p>
          </div>
          <h2 className="mt-4 text-[clamp(28px,3.4vw,46px)] font-bold leading-[1.04] tracking-[-0.02em] lg:mt-7">{es ? "¿Vive cerca de un humedal?" : "Live near a wetland?"}</h2>
          <p className="mt-1.5 hidden text-[17px] text-muted-foreground [@media(min-height:760px)]:block lg:text-[18px]">
            {es ? "Pesca, botes, cultivos, ganado y el agua del pozo, en palabras sencillas." : "Fishing, boats, farming, cattle and well water, in plain words."}
          </p>
          <span className="mt-4 inline-flex min-h-[48px] items-center gap-2 rounded-full bg-action px-6 text-[17px] font-bold text-white transition-colors group-hover:bg-action-deep lg:mt-6">
            {es ? "Ver mi día" : "See my day"}
            <ArrowRight className="size-5 transition-transform duration-300 group-hover:translate-x-1" strokeWidth={2.2} />
          </span>
        </div>
      </a>

      {/* technical */}
      <a href={SIDE_PATH.technical} onClick={choose("technical")} style={half("technical")} className={`group relative flex min-h-0 min-w-0 flex-1 flex-col justify-center overflow-hidden border-t border-border bg-panel px-5 py-5 transition-[flex-grow,padding,background-color] duration-[550ms] ease-[cubic-bezier(0.65,0,0.35,1)] lg:border-l lg:border-t-0 lg:px-12 lg:pb-10 lg:pt-20 ${leaving ? "" : "lg:hover:grow-[1.2]"}`}>
        <div className={`mx-auto w-full max-w-[480px] ${words("technical")}`}>
          <div className="flex items-center gap-4 rounded-2xl border border-border bg-panel p-2.5 shadow-[0_20px_50px_-30px_rgba(21,32,27,0.45)] transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:-translate-y-1 lg:relative lg:block lg:w-fit lg:p-3">
            <div className={`${pic} shrink-0 overflow-hidden rounded-lg bg-[#E9ECDF]`}>{live && <LagoonPicture live={live} show="today" label={false} className="h-full w-full" />}</div>
            {live && (
              <div className="min-w-0 lg:absolute lg:left-6 lg:top-6 lg:rounded-xl lg:border lg:border-border lg:bg-panel/95 lg:px-4 lg:py-3 lg:backdrop-blur-sm">
                <div className={`font-mono text-[36px] leading-none tracking-[-0.04em] lg:text-[44px] ${live.pct < 0 ? "text-dry" : "text-water-ink"}`}>{pct}</div>
                <div className="mt-1.5 text-[14px] text-muted-foreground">{es ? "agua abierta vs. lo normal" : "open water vs normal"}</div>
                <div className="font-mono text-[12px] text-faint">
                  NISAR {live.pass.date}, {fmtNum(lang, live.openHa)} ha
                </div>
              </div>
            )}
          </div>
          <h2 className="mt-4 text-[clamp(28px,3.4vw,46px)] font-bold leading-[1.04] tracking-[-0.02em] lg:mt-7">{es ? "¿Busca los datos?" : "Here for the data?"}</h2>
          <p className="mt-1.5 hidden text-[17px] text-muted-foreground [@media(min-height:760px)]:block lg:text-[18px]">
            {es ? "Mediciones, comprobaciones, datos descargables e informes." : "Measurements, checks, downloadable data and reports."}
          </p>
          <span className="mt-4 inline-flex min-h-[48px] items-center gap-2 rounded-full border-2 border-foreground px-6 text-[17px] font-bold transition-colors group-hover:bg-foreground group-hover:text-white lg:mt-6">
            {es ? "Ver cómo funciona" : "See how it works"}
            <ArrowRight className="size-5 transition-transform duration-300 group-hover:translate-x-1" strokeWidth={2.2} />
          </span>
        </div>
      </a>
    </div>
  );
}
