import { figures, passes, type Pass } from "../data";

import { fmtDate, monthShort, t, type Lang } from "../i18n";

type Props = { lang: Lang; selected: Pass; onSelect: (p: Pass) => void; compact?: boolean; onOpenTime?: () => void };

/**
 * Every real NISAR pass over the lagoon as one bar. Bar = water in the refuge (sample values);
 * the ruled band behind it = normal range. Bars below the band turn ochre.
 */
export function PassStrip({ lang, selected, onSelect, compact, onOpenTime }: Props) {
  const max = Math.max(...passes.map((p) => Math.max(figures(p).compareHa, figures(p).normalHighHa)));
  const H = compact ? 52 : 72;
  return (
    <section className={compact ? "" : "border border-border bg-panel"} aria-label={t(lang, "passes")}>
      <div className="flex items-baseline justify-between px-4 pt-3">
        <h2 className="text-[17px] italic">{t(lang, "recordsTitle")}</h2>
        <span className="font-mono text-[11px] text-faint tnum">
          {passes.length} {lang === "es" ? "pasadas" : "passes"}, {monthShort(lang, passes[0].date)} {lang === "es" ? "a" : "to"} {monthShort(lang, passes[passes.length - 1].date)}
        </span>
      </div>
      <div className="overflow-x-auto px-3 pb-3 pt-2">
        <ol className="flex min-w-max items-end gap-[2px]">
          {passes.map((p, i) => {
            const isSel = p.id === selected.id;
            const prev = passes[i - 1];
            const newMonth = !prev || prev.date.slice(5, 7) !== p.date.slice(5, 7);
            const f = figures(p);
            const h = Math.max(3, (f.compareHa / max) * H);
            const lo = (f.normalLowHa / max) * H;
            const hi = (f.normalHighHa / max) * H;
            const below = f.compareHa < f.normalLowHa;
            return (
              <li key={p.id} className="flex flex-col items-center">
                <button
                  onClick={() => onSelect(p)}
                  aria-pressed={isSel}
                  aria-label={`${t(lang, "pass")} ${fmtDate(lang, p.date)}`}
                  title={`${fmtDate(lang, p.date)}, ${lang === "es" ? "órbita" : "track"} ${p.track}${p.direction === "ascending" ? "A" : "D"}`}
                  className={`relative flex w-[9px] items-end justify-center transition-colors duration-150 ${isSel ? "bg-secondary" : "hover:bg-panel-2"}`}
                  style={{ height: H + 4 }}
                >
                  <span className="absolute inset-x-0 border-y border-border-strong" style={{ bottom: lo, height: hi - lo }} />
                  <span
                    className={`relative transition-[height] duration-500 [transition-timing-function:var(--ease-out-expo)] ${below ? "bg-dry" : "bg-water"} ${
                      isSel ? "w-[5px]" : "w-[3px]"
                    }`}
                    style={{ height: h }}
                  />
                </button>
                <span className={`mt-1 h-3 font-mono text-[11px] uppercase leading-none ${newMonth ? "text-muted-foreground" : "text-transparent"}`} aria-hidden>
                  {newMonth ? monthShort(lang, p.date).slice(0, 3) : ""}
                </span>
              </li>
            );
          })}
        </ol>
        <div className="mt-1.5 flex items-center justify-between text-[13.5px] italic text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <span className="h-3 w-[3px] bg-water" />
            {t(lang, "totalWater")}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-3 border-y border-border-strong" />
            {t(lang, "normalRange")}
          </span>
        </div>
        {passes.some((p) => figures(p).isSample) && (
          <p className="mt-1 text-[13px] italic text-muted-foreground">{t(lang, "sampleBars")}</p>
        )}
        {onOpenTime && (
          <button onClick={onOpenTime} className="mt-2 w-full border border-border-strong py-1.5 text-[15.5px] hover:bg-secondary">
            {lang === "es" ? "Abrir la máquina del tiempo" : "Open the time machine"}
          </button>
        )}
      </div>
    </section>
  );
}
