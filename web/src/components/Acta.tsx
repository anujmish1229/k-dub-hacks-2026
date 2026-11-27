import { useState } from "react";
import { figures, passCode, pctVsNormal, previousSameTrack, sampleFlags, totalHa, type Pass } from "../data";
import jrc from "../../public/data/jrc.json";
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
    <div className="flex items-baseline justify-between gap-4 py-[3px] text-[16px]">
      <span className="italic text-muted-foreground">{k}</span>
      <span className={`text-right font-mono text-[13px] tnum ${tone ?? "text-foreground"}`}>{v}</span>
    </div>
  );
}

type Props = { lang: Lang; pass: Pass; onFlag: (id: string) => void; compact?: boolean };

export function Acta({ lang, pass, onFlag, compact }: Props) {
  const [details, setDetails] = useState(false);
  const pct = pctVsNormal(pass);
  const f = figures(pass);
  const low = Math.round((f.normalLowHa / f.normalHa - 1) * 100);
  const high = Math.round((f.normalHighHa / f.normalHa - 1) * 100);
  const prev = previousSameTrack(pass);
  const delta = prev ? totalHa(pass) - totalHa(prev) : null;
  const verdict = pct < low ? t(lang, "verdictDrier") : pct > high ? t(lang, "verdictWetter") : t(lang, "verdictNormal");
  const sign = (n: number) => (n > 0 ? `+${fmtNum(lang, n)}` : n < 0 ? `−${fmtNum(lang, Math.abs(n))}` : "0");
  const flags = sampleFlags.features.filter((f) => f.properties.firstSeen <= pass.date);

  return (
    <section className={compact ? "" : "w-[340px] border border-border bg-panel/95 backdrop-blur-sm"} aria-label={`${t(lang, "record")} ${pass.n}`}>
      <div className="px-5 pt-4">
        <div className="flex items-baseline justify-between">
          <h2 className="text-[19px] italic">
            {t(lang, "record")} {pass.n}
          </h2>
          <span className="text-[15px] text-muted-foreground">{fmtDate(lang, pass.date)}</span>
        </div>
        <p className="mt-0.5 text-[15px] text-muted-foreground">
          {lang === "es" ? "Radar NISAR, órbita" : "NISAR radar, track"} <span className="font-mono text-[12.5px]">{passCode(pass)}</span> {t(lang, pass.direction)}, {pass.time} UTC
        </p>

        <div key={pass.id} className="settle mt-4 flex items-baseline gap-2">
          <span className={`text-[64px] leading-[0.9] tracking-[-0.02em] lnum ${pct < low ? "text-dry" : pct > high ? "text-water-ink" : ""}`}>
            {pct > 0 ? "+" : pct < 0 ? "−" : ""}
            {Math.abs(pct)}%
          </span>
        </div>
        <p className="mt-1 text-[16px] leading-snug text-muted-foreground">{t(lang, f.comparesOpenOnly ? "vsNormalOpen" : "vsNormal")}</p>
        <div className="mt-3">
          <Meter pct={pct} low={low} high={high} />
        </div>
        <p className="mt-3 text-[18px] leading-snug">{verdict}</p>
      </div>

      <div className="mt-3 border-t border-border px-5 py-2.5">
        <Row k={t(lang, "openWater")} v={`${fmtNum(lang, f.openWaterHa)} ha`} />
        <Row k={t(lang, "vegWater")} v={`${fmtNum(lang, f.vegWaterHa)} ha`} />
        <Row k={t(lang, "normalRange")} v={`${fmtNum(lang, f.normalLowHa)}–${fmtNum(lang, f.normalHighHa)} ha`} />
        <Row k={t(lang, "jrcEver")} v={`${fmtNum(lang, jrc.refuge.everWaterHa)} ha`} />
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
                  className="group flex w-full items-baseline gap-3 py-[3px] text-left text-[16px]"
                >
                  <span className="font-mono text-[12px] text-dry tnum">{fl.properties.id}</span>
                  <span className="flex-1 underline-offset-4 group-hover:underline">{t(lang, "flags")}</span>
                  <span className="font-mono text-[12.5px] text-muted-foreground tnum">{fl.properties.hectares} ha</span>
                </button>
              </li>
            ))
          ) : (
            <li className="py-[3px] text-[16px] italic text-muted-foreground">{t(lang, "flags")}: 0</li>
          )}
          <li className="flex items-baseline gap-3 py-[3px] text-[16px]">
            <span className="font-mono text-[12px] text-faint">F1</span>
            <span className="flex-1">{t(lang, "validation")}</span>
            {f.f1 !== null ? (
              <span className="font-mono text-[13px] tnum">{f.f1.toFixed(2)}</span>
            ) : (
              <span className="text-[14px] italic text-muted-foreground">{t(lang, "pending")}</span>
            )}
          </li>
        </ul>
      </div>

      <div className="border-t border-border px-5 pb-4 pt-2.5">
        <button onClick={() => setDetails((d) => !d)} className="text-[15px] italic underline underline-offset-4 hover:text-white" aria-expanded={details}>
          {details ? t(lang, "close") : lang === "es" ? "Fuentes y límites" : "Sources and limits"}
        </button>
        {details && (
          <div className="settle mt-2.5 space-y-2.5">
            <div>
              <div className="text-[14px] italic text-muted-foreground">{t(lang, "sources")}</div>
              <p className="mt-0.5 break-all font-mono text-[10.5px] leading-relaxed text-faint">{pass.id}</p>
              <p className="font-mono text-[10.5px] leading-relaxed text-faint">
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
        <p className="mt-2.5 text-[13.5px] italic leading-snug text-faint">
          {f.isSample ? `${t(lang, "sampleBadge")}. ${t(lang, "sampleNote")}` : t(lang, "measuredNote")}
        </p>
      </div>
    </section>
  );
}
