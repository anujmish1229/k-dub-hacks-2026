// What each number means for the people who live there, in plain words. Every line is built from the same figures
// the panel shows (and the site's own monthly record), says what to do or who to ask, and never names anyone. At
// Caño Negro it names the local bodies residents already know (SINAC manages the refuge; ASADAs and AyA run drinking
// water); elsewhere it says "the agency that manages it" and "your water provider".
import type { History } from "./frames";
import type { Indicator661 } from "./plain";
import type { Projection } from "./future";
import type { TurbidityLevel } from "./turbidity";
import { isFlagship } from "./site";
import { figures, previousSameTrack, totalHa, type Pass } from "../data";
import type { Lang } from "../i18n";

const MONTHS = {
  es: ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"],
  en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
};
const monthOf = (lang: Lang, m: number) => MONTHS[lang][(m - 1 + 12) % 12];
const ym = (lang: Lang, s: string) => monthOf(lang, Number(s.slice(5, 7)));

/** who manages the place, and who answers for drinking water */
const who = (lang: Lang) =>
  isFlagship()
    ? { manager: "SINAC", water: lang === "es" ? "su ASADA o el AyA" : "your ASADA or AyA" }
    : { manager: lang === "es" ? "la autoridad que maneja el lugar" : "the agency that manages it", water: lang === "es" ? "su proveedor de agua" : "your water provider" };
const place = (lang: Lang) => (isFlagship() ? (lang === "es" ? "la laguna" : "the lagoon") : lang === "es" ? "el humedal" : "the wetland");

/** The usual dry months from the site's monthly normal: months under 30% of the wettest month's water. */
export function dryMonths(h: History | null): number[] {
  if (!h?.normal) return [];
  const med = Array.from({ length: 12 }, (_, i) => h.normal[String(i + 1)]?.medianHa ?? null);
  const max = Math.max(0, ...med.map((v) => v ?? 0));
  if (!max) return [];
  return med.map((v, i) => (v !== null && v < 0.3 * max ? i + 1 : 0)).filter(Boolean);
}
/** "marzo a mayo" / "March to May" for a run of months (wrapping the year) */
export function span(lang: Lang, ms: number[]): string | null {
  if (!ms.length) return null;
  const set = new Set(ms);
  let start = ms[0];
  while (set.has(((start - 2 + 12) % 12) + 1) && ((start - 2 + 12) % 12) + 1 !== ms[0]) start = ((start - 2 + 12) % 12) + 1;
  let end = start;
  while (set.has((end % 12) + 1) && (end % 12) + 1 !== start) end = (end % 12) + 1;
  if (start === end) return monthOf(lang, start);
  return lang === "es" ? `${monthOf(lang, start)} a ${monthOf(lang, end)}` : `${monthOf(lang, start)} to ${monthOf(lang, end)}`;
}

/** The pass: what more or less water than usual means on the ground. */
export function meansPass(lang: Lang, p: Pass, h: History | null): string {
  const es = lang === "es";
  const f = figures(p);
  const ratio = f.compareHa / Math.max(1, f.normalHa);
  const dry = span(lang, dryMonths(h));
  const L = place(lang);
  const prev = previousSameTrack(p);
  const falling = prev ? totalHa(p) < totalHa(prev) * 0.95 : false;
  if (ratio < 0.85) {
    const base = es
      ? `Con menos agua de lo normal, los botes pueden no llegar a todas partes de ${L}, los peces y las aves se juntan en el agua que queda y el ganado tiene que ir más lejos a beber.`
      : `With less water than usual, boats may not reach every part of ${L}, fish and birds crowd into the water that's left, and cattle have further to go to drink.`;
    const season = dry
      ? es
        ? ` ${falling ? "Y sigue bajando: " : ""}los meses secos (de ${dry} aquí) empezarían desde más abajo de lo usual.`
        : ` ${falling ? "And it is still falling: " : ""}the dry months (${dry} here) would start from lower than usual.`
      : "";
    const act = isFlagship() ? (es ? " Antes de salir en bote, pregunte a un guía." : " Ask a guide before going out by boat.") : "";
    return base + season + act;
  }
  if (ratio <= 1.15)
    return es
      ? `El agua está cerca de lo normal para ${ym(lang, p.date)}: nada fuera de lo común que planear por ahora.`
      : `The water is close to normal for ${ym(lang, p.date)}: nothing unusual to plan for right now.`;
  return es
    ? `Con más agua de lo normal, los caminos y potreros bajos cerca de ${L} se pueden inundar, y los pozos cercanos se pueden mezclar con letrinas. Después de una inundación, hierva o trate el agua del pozo hasta que la analicen (${who(lang).water}).`
    : `With more water than usual, low paths and pastures near ${L} can flood, and nearby wells can mix with latrines. After a flood, boil or treat well water until it has been tested (${who(lang).water}).`;
}

/** SDG 6.6.1, said for residents. */
export function means661(lang: Lang, ind: Indicator661): string {
  const es = lang === "es";
  const y = ind.baseMonth.slice(0, 4);
  const pct = Math.abs(ind.pct);
  const change =
    ind.pct <= -5
      ? es ? `hoy hay un ${pct} % menos de agua abierta que en ${ym(lang, ind.baseMonth)} de ${y}` : `there is ${pct}% less open water today than in ${ym(lang, ind.baseMonth)} ${y}`
      : ind.pct >= 5
        ? es ? `hoy hay un ${pct} % más de agua abierta que en ${ym(lang, ind.baseMonth)} de ${y}` : `there is ${pct}% more open water today than in ${ym(lang, ind.baseMonth)} ${y}`
        : es ? `el agua abierta está casi igual que en ${ym(lang, ind.baseMonth)} de ${y}` : `open water is about the same as in ${ym(lang, ind.baseMonth)} ${y}`;
  return es
    ? `Es la cifra que usa la ONU para saber si los humedales se achican: ${change}. Es una prueba fechada que la comunidad puede llevar a ${who(lang).manager}.`
    : `It's the number the UN uses to track whether wetlands are shrinking: ${change}. It's dated evidence the community can take to ${who(lang).manager}.`;
}

/** Possible drainage, with or without flags. */
export function meansDrainage(lang: Lang, n: number): string {
  const es = lang === "es";
  const m = who(lang).manager;
  if (!n)
    return es
      ? `No hay señales de que alguien esté drenando el humedal en estas pasadas: lo que se secó, se secó igual que lo de alrededor (la sequía). Si ve una zanja, un canal o una bomba nuevos, avise a ${m}: las próximas pasadas revisarán ese punto.`
      : `No sign of anyone draining the wetland on these passes: what dried out dried like the ground around it (the drought). If you see a new ditch, canal or pump, tell ${m}: the next passes will check that spot.`;
  return es
    ? `Estos lugares se secaron mientras lo de alrededor mantuvo el agua. Si los conoce, fíjese si hay una zanja, un canal o una bomba nuevos y avise a ${m}, con fotos y la fecha. No confronte a nadie: también puede tener una causa natural.`
    : `These places dried out while the ground around them kept its water. If you know them, look for a new ditch, canal or pump and tell ${m}, with photos and the date. Don't confront anyone: it can have a natural cause too.`;
}

/** The water-quality signal. */
export function meansTurbidity(lang: Lang, level: TurbidityLevel): string {
  const es = lang === "es";
  const w = who(lang).water;
  if (level === "usual")
    return es
      ? `El agua se veía tan clara como de costumbre. Esto no dice si es segura para tomar o bañarse: eso solo lo dice un análisis (${w}).`
      : `The water looked as clear as usual. This doesn't say whether it's safe to drink or swim in: only a lab test can (${w}).`;
  return es
    ? `El agua se veía más turbia de lo usual. Suele pasar después de lluvias que arrastran tierra, o con algas; también puede ser agua que baja de fincas. No tome agua sin tratar; si le preocupa, pida un análisis (${w}).`
    : `The water looked cloudier than usual. That often follows rain carrying soil, or algae; it can also be runoff from fields. Don't drink untreated water; if you're worried, ask for a test (${w}).`;
}

/** At risk, by kind. */
export function meansRisk(lang: Lang, kind: "drying" | "farm" | "homes"): string {
  const es = lang === "es";
  const { manager, water } = who(lang);
  if (kind === "drying")
    return es
      ? `Son lugares que tenían agua en esta época otros años y hoy están secos: los peces pierden criaderos, las aves se van y los botes pueden no pasar. La solución que se muestra es una primera idea para revisar con ${manager} y la comunidad, no algo para excavar por cuenta propia.`
      : `These places held water at this time in past years and are dry now: fish lose nursery areas, birds move away and boats may not get through. The solution shown is a first idea to look at with ${manager} and the community, not something to dig on your own.`;
  if (kind === "farm")
    return es
      ? "Estos cultivos están a más de 1 km de agua que dure todo el año, así que en los meses secos dependen de la lluvia o de pozos. Un canal o un estanque es un proyecto compartido: necesita permiso y el acuerdo de los vecinos."
      : "These fields are over 1 km from water that lasts all year, so in the dry months they depend on rain or wells. A canal or pond is a shared project: it needs a permit and the neighbours' agreement.";
  return es
    ? `Cuando el agua sube, los pozos cercanos y las letrinas se pueden mezclar. Después de una inundación, hierva o trate el agua del pozo hasta que la analicen; solo un análisis dice si es segura (${water}).`
    : `When the water rises, nearby wells and latrines can mix. After a flood, boil or treat well water until it has been tested; only a lab test says whether it's safe (${water}).`;
}

/** At risk's "Coming up": the trouble zones ahead. */
export function meansComingUp(lang: Lang, firstMonth: string | null): string {
  const es = lang === "es";
  const by = firstMonth ? ym(lang, firstMonth) : null;
  return es
    ? `Si pesca, cultiva o tiene ganado cerca de estos lugares, cuente con menos agua ahí${by ? ` desde ${by}` : ""}. Es más fácil prevenir antes de los meses secos (mantener abiertos los caños, no abrir zanjas nuevas) que arreglarlo después.`
    : `If you fish, farm or keep cattle near these places, plan for less water there${by ? ` from ${by}` : ""}. It's easier to act before the dry months (keeping channels open, no new ditches) than to fix it afterwards.`;
}

/** The future, under the conditions picked: the month to plan around, and when (if) it gets back to normal. */
export function meansFuture(lang: Lang, pr: Projection): string | null {
  const es = lang === "es";
  const ms = pr.months.filter((m) => m.normalHa > 0);
  if (!ms.length) return null;
  const worst = ms.reduce((a, b) => (b.ha / b.normalHa < a.ha / a.normalHa ? b : a));
  const worstPct = Math.round((1 - worst.ha / worst.normalHa) * 100);
  const back = ms.find((m) => m.ha >= m.normalLowHa);
  const L = place(lang);
  const low =
    worstPct >= 10
      ? es
        ? `El momento más bajo respecto a lo normal sería ${ym(lang, worst.month)} (un ${worstPct} % por debajo): si depende de ${L} para pescar, moverse en bote o dar agua al ganado, ese es el mes para planear.`
        : `The furthest below normal would be ${ym(lang, worst.month)} (${worstPct}% below): if you rely on ${L} for fishing, boats or cattle water, that's the month to plan around.`
      : es
        ? `Con estas condiciones, ${L} se mantendría cerca de lo normal.`
        : `Under these conditions, ${L} would stay close to normal.`;
  const rec = back
    ? es ? ` Volvería a su rango normal hacia ${ym(lang, back.month)}.` : ` It would be back in its normal range by ${ym(lang, back.month)}.`
    : es ? ` No volvería a su rango normal en estos ${ms.length} meses.` : ` It would not get back to its normal range in these ${ms.length} months.`;
  return low + (worstPct >= 10 ? rec : "") + (es ? " Es una proyección, no una promesa: revise la próxima pasada." : " It's a projection, not a promise: check the next pass.");
}

/** The time machine's chart. */
export function meansTime(lang: Lang): string {
  return lang === "es"
    ? "Cada barra es el agua abierta de un mes; la banda es lo normal para ese mes. Las barras por debajo de la banda son meses más secos de lo usual: si ve varias seguidas, el humedal viene perdiendo agua."
    : "Each bar is one month's open water; the band is what's normal for that month. Bars below the band were drier than usual: several in a row mean the wetland has been losing water.";
}

/** The residents' summary when no AI is set up: the plain sentence, what it means, drainage and wells. */
export function residentsText(lang: Lang, p: Pass, h: History | null, sentence: string, trend: string | null, flags: number): string {
  const es = lang === "es";
  const wells = isFlagship() ? (es ? " Solo un análisis dice si el agua del pozo es segura: pregunte a su ASADA o al AyA." : " Only a lab test says whether well water is safe: ask your ASADA or AyA.") : "";
  return [sentence, trend, meansPass(lang, p, h), meansDrainage(lang, flags)].filter(Boolean).join(" ") + wells;
}
