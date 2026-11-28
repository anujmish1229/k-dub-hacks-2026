// The pass said the way a neighbour would say it, in the same words as the iPhone app (ios/TownLens/App/Plain.swift,
// L10n.swift): "La laguna tiene casi la mitad del agua que suele tener en noviembre. Va bajando desde el 12 de
// noviembre." Every sentence comes from the same figures the record shows; nothing here adds a claim.
//
// And SDG indicator 6.6.1 ("change in the extent of water-related ecosystems over time"), said plainly: this pass's
// open water against the same month of the first year of monthly maps (2024), the baseline.
import { figures, previousSameTrack, totalHa, type Pass } from "../data";
import type { History } from "./frames";
import { isFlagship } from "./site";
import type { Lang } from "../i18n";

const MONTHS = {
  es: ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"],
  en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
};
export const monthWord = (lang: Lang, iso: string) => MONTHS[lang][Number(iso.slice(5, 7)) - 1];
/** "12 de noviembre" / "November 12" */
const dayMonth = (lang: Lang, iso: string) => (lang === "es" ? `${Number(iso.slice(8, 10))} de ${monthWord(lang, iso)}` : `${monthWord(lang, iso)} ${Number(iso.slice(8, 10))}`);

export type Plain = { sentence: string; trend: string | null; trendDir: "down" | "up" | "same" | null; ratio: number };

export function plain(lang: Lang, p: Pass): Plain {
  const es = lang === "es";
  const f = figures(p);
  const ratio = f.compareHa / Math.max(1, f.normalHa);
  const month = monthWord(lang, p.date);
  // the app says "la laguna" at Caño Negro; elsewhere the place is a wetland, not always a lagoon
  const S = isFlagship() ? (es ? "La laguna" : "The lagoon") : es ? "El humedal" : "The wetland";
  const sentence =
    ratio < 0.2
      ? es ? `${S} tiene muy poca agua: menos de una quinta parte de lo normal para ${month}.` : `${S} has very little water: less than a fifth of normal for ${month}.`
      : ratio < 0.3
        ? es ? `${S} tiene como una cuarta parte del agua que suele tener en ${month}.` : `${S} has about a quarter of the water it usually has in ${month}.`
        : ratio < 0.42
          ? es ? `${S} tiene como un tercio del agua que suele tener en ${month}.` : `${S} has about a third of the water it usually has in ${month}.`
          : ratio < 0.5
            ? es ? `${S} tiene casi la mitad del agua que suele tener en ${month}.` : `${S} has almost half the water it usually has in ${month}.`
            : ratio < 0.6
              ? es ? `${S} tiene un poco más de la mitad del agua que suele tener en ${month}.` : `${S} has a bit more than half the water it usually has in ${month}.`
              : ratio < 0.85
                ? es ? `${S} tiene un poco menos agua de lo normal para ${month}.` : `${S} has a bit less water than usual for ${month}.`
                : ratio <= 1.15
                  ? es ? `${S} tiene su agua normal para ${month}.` : `${S} has its normal amount of water for ${month}.`
                  : ratio <= 1.5
                    ? es ? `${S} tiene un poco más agua de lo normal para ${month}.` : `${S} has a bit more water than usual for ${month}.`
                    : es ? `${S} tiene mucha más agua de lo normal para ${month}.` : `${S} has much more water than usual for ${month}.`;
  const prev = previousSameTrack(p);
  if (!prev) return { sentence, trend: null, trendDir: null, ratio };
  const a = totalHa(p), b = totalHa(prev);
  const change = b > 0 ? a / b - 1 : 0;
  const dir = change < -0.05 ? "down" : change > 0.05 ? "up" : "same";
  const d = dayMonth(lang, prev.date);
  const trend =
    dir === "down" ? (es ? `Va bajando desde el ${d}.` : `Going down since ${d}.`) : dir === "up" ? (es ? `Va subiendo desde el ${d}.` : `Going up since ${d}.`) : es ? `Casi igual que el ${d}.` : `About the same as on ${d}.`;
  return { sentence, trend, trendDir: dir, ratio };
}

export type Indicator661 = {
  /** this pass's open water (NISAR) */
  nowHa: number;
  /** the baseline: OPERA open water in the same calendar month of the first year with a map (2024 at Caño Negro) */
  baseHa: number;
  baseMonth: string;
  pct: number;
};

/** SDG 6.6.1 for this pass: open water against the same month of the baseline year. Null without a baseline map. */
export function indicator661(p: Pass, h: History | null): Indicator661 | null {
  if (!h) return null;
  const m = p.date.slice(5, 7);
  // a baseline is an earlier year: a place whose maps only start this year has none yet
  const base = h.frames.find((f) => f.month.slice(5, 7) === m && f.openWaterHa > 0 && Number(f.month.slice(0, 4)) < Number(p.date.slice(0, 4)));
  if (!base) return null;
  const nowHa = figures(p).openWaterHa;
  return { nowHa, baseHa: base.openWaterHa, baseMonth: base.month, pct: Math.round((nowHa / base.openWaterHa - 1) * 100) };
}
