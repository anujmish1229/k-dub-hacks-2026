// "/": the door. Two halves in one palette, each a large invitation over a live preview of what's behind it:
// residents on the left (today's water, said plainly), technical visitors on the right (the measured record).
// The choice is remembered; next time "/" goes straight to that side.
import { useEffect, useState } from "react";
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

  const half = (s: Side) =>
    `group relative flex min-w-0 flex-1 flex-col justify-center px-6 pb-12 pt-24 transition-[flex-grow] duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] lg:min-h-dvh lg:px-12 lg:hover:grow-[1.2] ${
      s === "residents" ? "bg-background" : "border-t border-border bg-panel lg:border-l lg:border-t-0"
    }`;
  const card = "w-full overflow-hidden rounded-2xl border border-border bg-panel p-3 shadow-[0_20px_50px_-30px_rgba(21,32,27,0.45)] transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:-translate-y-1";

  return (
    <div className="relative flex min-h-dvh flex-col bg-background text-foreground lg:flex-row">
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-center justify-between px-6 py-5 lg:px-12">
        <div className="pointer-events-auto flex items-center gap-2.5">
          <Logo />
          <span className="text-[20px] font-bold tracking-[-0.01em]">Town Lens</span>
        </div>
        <div className="pointer-events-auto">
          <Segmented items={[{ id: "es" as const, label: "ES" }, { id: "en" as const, label: "EN" }]} value={lang} onChange={setLang} label={es ? "Idioma" : "Language"} />
        </div>
      </div>

      <a href={SIDE_PATH.residents} onClick={() => saveSide("residents")} className={half("residents")}>
        <div className="mx-auto w-full min-w-0 max-w-[min(500px,50dvh)]">
          <div className={card}>
            {live ? <LagoonPicture live={live} className="rounded-lg" /> : <div className="aspect-square w-full rounded-lg bg-[#E9ECDF]" />}
            <p className="px-1 pb-1 pt-3 text-[17px] font-bold leading-snug">{live?.plain.sentence ?? " "}</p>
          </div>
          <h2 className="mt-8 text-[clamp(32px,3.8vw,50px)] font-bold leading-[1.04] tracking-[-0.02em]">{es ? "¿Vive cerca de un humedal?" : "Live near a wetland?"}</h2>
          <p className="mt-2 text-[18px] text-muted-foreground">{es ? "Su día junto al humedal: pesca, botes, cultivos, ganado y el agua del pozo, en palabras sencillas." : "Your day by the wetland: fishing, boats, farming, cattle and well water, in plain words."}</p>
          <span className="mt-6 inline-flex items-center gap-2 rounded-full bg-action px-6 py-3.5 text-[17px] font-bold text-white transition-colors group-hover:bg-action-deep">
            {es ? "Ver mi día" : "See my day"}
            <ArrowRight className="size-5 transition-transform duration-300 group-hover:translate-x-1" strokeWidth={2.2} />
          </span>
        </div>
      </a>

      <a href={SIDE_PATH.technical} onClick={() => saveSide("technical")} className={half("technical")}>
        <div className="mx-auto w-full min-w-0 max-w-[min(500px,50dvh)]">
          <div className={`${card} relative`}>
            {live ? <LagoonPicture live={live} show="today" label={false} className="rounded-lg" /> : <div className="aspect-square w-full rounded-lg bg-[#E9ECDF]" />}
            {live && (
              <div className="absolute left-6 top-6 rounded-xl border border-border bg-panel/95 px-4 py-3 backdrop-blur-sm">
                <div className={`font-mono text-[44px] leading-none tracking-[-0.04em] ${live.pct < 0 ? "text-dry" : "text-water-ink"}`}>
                  {live.pct > 0 ? "+" : live.pct < 0 ? "−" : ""}
                  {Math.abs(live.pct)}%
                </div>
                <div className="mt-1.5 text-[14px] text-muted-foreground">{es ? "agua abierta vs. lo normal" : "open water vs normal"}</div>
                <div className="font-mono text-[12px] text-faint">
                  NISAR {live.pass.date}, {fmtNum(lang, live.openHa)} ha
                </div>
              </div>
            )}
            <p className="px-1 pb-1 pt-3 font-mono text-[13px] text-muted-foreground">{es ? "Radar en banda L, comprobado con NASA OPERA" : "L-band radar, checked against NASA OPERA"}</p>
          </div>
          <h2 className="mt-8 text-[clamp(32px,3.8vw,50px)] font-bold leading-[1.04] tracking-[-0.02em]">{es ? "¿Busca los datos?" : "Here for the data?"}</h2>
          <p className="mt-2 text-[18px] text-muted-foreground">{es ? "Para científicos, municipalidades y autoridades: mediciones, comprobaciones, datos descargables e informes." : "For scientists, municipalities and agencies: measurements, checks, downloadable data and reports."}</p>
          <span className="mt-6 inline-flex items-center gap-2 rounded-full border-2 border-foreground px-6 py-3 text-[17px] font-bold transition-colors group-hover:bg-foreground group-hover:text-white">
            {es ? "Ver cómo funciona" : "See how it works"}
            <ArrowRight className="size-5 transition-transform duration-300 group-hover:translate-x-1" strokeWidth={2.2} />
          </span>
        </div>
      </a>
    </div>
  );
}
