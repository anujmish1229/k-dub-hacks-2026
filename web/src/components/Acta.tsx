import { useEffect, useState } from "react";
import { loadHistory, type History } from "../lib/frames";
import { indicator661, plain } from "../lib/plain";
import { meansPass } from "../lib/meaning";
import { ForResidents } from "./ForResidents";
import { clearDayFor, loadTurbidity, TURB_COLOR, type Turbidity } from "../lib/turbidity";
import { figures, flagsAreExamples, flagsChecked, passCode, pctVsNormal, previousSameTrack, siteFlags, totalHa, type Pass } from "../data";
import { siteSummary } from "../lib/site";
import { fmtDate, fmtNum, t, type Lang } from "../i18n";

/** Dotted meter, Pathfinder-style: -30 % … +30 %, normal band ticked, the reading as a solid block. */
function Meter({ pct, low, high }: { pct: number; low: number; high: number }) {
  const N = 31; // one cell per 2 %
  const toIdx = (v: number) => Math.round((Math.max(-30, Math.min(30, v)) + 30) / 2);
  const at = toIdx(pct);
  const lo = toIdx(low);
  const hi = toIdx(high);
  return (
    <div className="flex h-3 items-center gap-[3px]" aria-hidden>
      {Array.from({ length: N }, (_, i) => {
        const isAt = i === at;
        const edge = i === lo || i === hi;
        return (
          <span
            key={i}
            className={
              isAt
                ? `h-3 w-[7px] ${pct < low ? "bg-dry" : pct > high ? "bg-water" : "bg-foreground"}`
                : edge
                  ? "h-3 w-px bg-muted-foreground"
                  : `size-[2px] ${i > lo && i < hi ? "bg-muted-foreground" : "bg-faint/60"}`
            }
          />
        );
      })}
    </div>
  );
}

function Row({ k, v, tone }: { k: string; v: React.ReactNode; tone?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-[1px] text-[16px]">
      <span className="italic text-muted-foreground">{k}</span>
      <span className={`text-right font-mono text-[13px] tnum ${tone ?? "text-foreground"}`}>{v}</span>
    </div>
  );
}

const monthShort = (lang: Lang, ym: string) => new Date(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)) - 1, 15).toLocaleDateString(lang === "es" ? "es-CR" : "en-US", { month: "short", year: "numeric" });

type Props = { lang: Lang; pass: Pass; onFlag: (id: string) => void; compact?: boolean };

export function Acta({ lang, pass, onFlag, compact }: Props) {
  const [details, setDetails] = useState(false);
  const [hist, setHist] = useState<History | null>(null);
  const [turb, setTurb] = useState<Turbidity | null>(null);
  useEffect(() => {
    loadHistory().then(setHist);
    loadTurbidity().then(setTurb);
  }, []);
  const clear = turb ? clearDayFor(turb, pass.date) : null;
  const said = plain(lang, pass);
  const ind = indicator661(pass, hist);
  const pct = pctVsNormal(pass);
  const f = figures(pass);
  const low = Math.round((f.normalLowHa / f.normalHa - 1) * 100);
  const high = Math.round((f.normalHighHa / f.normalHa - 1) * 100);
  const prev = previousSameTrack(pass);
  const delta = prev ? totalHa(pass) - totalHa(prev) : null;
  const verdict = pct < low ? t(lang, "verdictDrier") : pct > high ? t(lang, "verdictWetter") : t(lang, "verdictNormal");
  const sign = (n: number) => (n > 0 ? `+${fmtNum(lang, n)}` : n < 0 ? `−${fmtNum(lang, Math.abs(n))}` : "0");
  const flags = siteFlags().features.filter((f) => f.properties.firstSeen <= pass.date);

  return (
    <section className={compact ? "" : "w-[340px] border border-border bg-panel"} aria-label={`${t(lang, "record")} ${pass.n}`}>
      <div className="px-5 pt-3.5">
        <div className="flex items-baseline justify-between">
          <h2 className="text-[19px] italic">
            {t(lang, "record")} {pass.n}
            {f.isSample && <span className="ml-2 border border-border-strong px-1.5 py-px align-[3px] text-[12.5px] not-italic text-muted-foreground">{t(lang, "sampleBadge")}</span>}
          </h2>
          <span className="text-[15px] text-muted-foreground">{fmtDate(lang, pass.date)}</span>
        </div>
        <p className="mt-0.5 text-[15px] text-muted-foreground">
          {lang === "es" ? "Radar NISAR, órbita" : "NISAR radar, track"} <span className="font-mono text-[12.5px]">{passCode(pass)}</span> {t(lang, pass.direction)}, {pass.time} UTC
        </p>

        <div key={pass.id} className="settle mt-2 flex items-baseline gap-2">
          <span className={`text-[clamp(104px,30vw,128px)] leading-[0.86] tracking-[-0.03em] md:text-[108px] lnum ${pct < low ? "text-dry" : pct > high ? "text-water-ink" : ""}`}>
            {pct > 0 ? "+" : pct < 0 ? "−" : ""}
            {Math.abs(pct)}%
          </span>
        </div>
        <p className="text-[16px] leading-snug text-muted-foreground">{t(lang, f.comparesOpenOnly ? "vsNormalOpen" : "vsNormal")}</p>
        <div className="mt-2.5">
          <Meter pct={pct} low={low} high={high} />
        </div>
        {/* the iPhone app's sentence; the verdict stays for screen readers and the meter's reading */}
        <p className="mt-2 text-[18px] leading-snug">{said.sentence}</p>
        {said.trend && <p className={`text-[15.5px] italic leading-snug ${said.trendDir === "down" ? "text-dry" : said.trendDir === "up" ? "text-water-ink" : "text-muted-foreground"}`}>{said.trend}</p>}
        <span className="sr-only">{verdict}</span>
        <ForResidents lang={lang} className="mt-2.5">
          {meansPass(lang, pass, hist)}
        </ForResidents>
      </div>

      <div className="mt-3 border-t border-border px-5 py-2">
        <Row k={t(lang, "openWater")} v={`${fmtNum(lang, f.openWaterHa)} ha`} />
        <Row k={t(lang, "vegWater")} v={`${fmtNum(lang, f.vegWaterHa)} ha`} />
        <Row k={t(lang, "normalRange")} v={`${fmtNum(lang, f.normalLowHa)}–${fmtNum(lang, f.normalHighHa)} ha`} />
        <Row k={`${lang === "es" ? "Con agua alguna vez" : "Ever wet"}, ${siteSummary().everWetSpan}`} v={`${fmtNum(lang, siteSummary().everWetHa)} ha`} />
        <Row k={t(lang, "validation")} v={f.f1 !== null ? `F1 ${f.f1.toFixed(2)}` : <span className="font-serif text-[14px] italic text-muted-foreground">{t(lang, f.isSample ? "pending" : "noCheck")}</span>} />
        {ind && (
          <Row
            k={lang === "es" ? `ODS 6.6.1, contra ${monthShort(lang, ind.baseMonth)}` : `SDG 6.6.1 vs ${monthShort(lang, ind.baseMonth)}`}
            v={`${ind.pct > 0 ? "+" : ind.pct < 0 ? "−" : ""}${Math.abs(ind.pct)}%`}
            tone={ind.pct < 0 ? "text-dry" : "text-water-ink"}
          />
        )}
        {prev && delta !== null && (
          <Row
            k={`${t(lang, "sincePrev")} (${fmtDate(lang, prev.date, false)})`}
            v={`${sign(delta)} ha`}
            tone={delta < 0 ? "text-dry" : "text-water-ink"}
          />
        )}
      </div>

      <div className="border-t border-border px-5 py-2.5">
        <ul className="space-y-[2px]">
          {flags.length > 0 ? (
            flags.map((fl) => (
              <li key={fl.properties.id}>
                <button
                  onClick={() => onFlag(fl.properties.id)}
                  className="group flex w-full items-baseline gap-3 py-[1px] text-left text-[16px]"
                >
                  <span className="font-mono text-[12px] tnum" style={{ color: fl.properties.color }}>{fl.properties.id}</span>
                  <span className="flex-1 underline-offset-4 group-hover:underline">{t(lang, "flags")}</span>
                  <span className="font-mono text-[12.5px] text-muted-foreground tnum">{fl.properties.hectares} ha</span>
                </button>
              </li>
            ))
          ) : (
            <li className="py-[3px] text-[16px] italic text-muted-foreground">
              {/* outside the flagship no drainage check has run, so "0" would claim more than we know */}
              {flagsChecked() ? `${t(lang, "flags")}: 0` : lang === "es" ? "Posible drenaje: aún sin revisar aquí" : "Possible drainage: not checked here yet"}
            </li>
          )}
          {/* the flags are hand-placed examples until a drainage detector runs on the measured passes */}
          {flags.length > 0 && <li className="pt-1 text-[13.5px] italic text-faint">{t(lang, flagsAreExamples() ? "sampleFlag" : "flagCheck")}</li>}
          {clear && (
            <li className="flex items-baseline gap-3 pt-1.5 text-[16px]">
              <span className="font-mono text-[12px] text-faint">6.3</span>
              <span className="flex-1">{lang === "es" ? "Turbidez, día despejado" : "Turbidity, clear day"} <span className="text-muted-foreground">({fmtDate(lang, clear.date, false)})</span></span>
              <span className="flex items-center gap-1.5 text-[14.5px] italic text-muted-foreground" style={clear.level === "usual" ? undefined : { color: TURB_COLOR[clear.level] }}>
                <span className="size-2.5 not-italic" style={{ background: TURB_COLOR[clear.level] }} aria-hidden />
                {clear.level === "much-higher" ? (lang === "es" ? "mucho más alta" : "much higher") : clear.level === "higher" ? (lang === "es" ? "más alta" : "higher") : lang === "es" ? "usual" : "usual"}
              </span>
            </li>
          )}
          {clear && <li className="text-[13px] italic text-faint">{lang === "es" ? "Una señal en días sin nubes, no una prueba ni un análisis químico." : "A signal on cloud-free days, not proof or a chemical test."}</li>}
        </ul>
      </div>

      <div className="border-t border-border px-5 pb-3.5 pt-2">
        <button onClick={() => setDetails((d) => !d)} className="text-[15px] italic underline underline-offset-4 hover:text-white" aria-expanded={details}>
          {details ? t(lang, "close") : lang === "es" ? "Fuentes y límites" : "Sources and limits"}
        </button>
        {details && (
          <div className="settle mt-2.5 space-y-2.5">
            <div>
              <div className="text-[14px] italic text-muted-foreground">{t(lang, "sources")}</div>
              <p className="mt-0.5 break-all font-mono text-[11px] leading-relaxed text-faint">{pass.id}</p>
              <p className="font-mono text-[11px] leading-relaxed text-faint">
                NASA ASF DAAC, {pass.crid}, {pass.collection}
              </p>
            </div>
            <div>
              <div className="text-[14px] italic text-muted-foreground">{t(lang, "limits")}</div>
              <ul className="mt-0.5 space-y-0.5 text-[15px] leading-snug">
                {(["limitDepth", "limitDrain", "limitGap", "limitTruth"] as const).map((k) => (
                  <li key={k}>{t(lang, k)}</li>
                ))}
              </ul>
            </div>
          </div>
        )}
        {(details || !f.isSample) && (
          <p className="mt-2.5 text-[13.5px] italic leading-snug text-faint">
            {f.isSample ? `${t(lang, "sampleBadge")}. ${t(lang, "sampleNote")}` : t(lang, "measuredNote")}
          </p>
        )}
      </div>
    </section>
  );
}
