// The spot check's reasoning, kept apart from its screens: the questions, a rough reading of the water's colour in
// the photo (colour families in the spirit of the Forel-Ule scale and the EyeOnWater app, not a measurement), and the
// result: a status for what the person wants to do, how their eyes compare with the satellite at that spot, a plan
// in three phases, who to tell, and the evidence. It reads the satellite only through guidance.ts (spotFacts and the
// briefing), so it uses the same data and rules as the rest of the residents side, and it never says water is safe.
import type { Lang } from "../../i18n";
import { dayMonth, monthOf, placeName, type Briefing, type RStatus, type Sdg, type SpotFacts, type T } from "../guidance";

export type Subject = "channel" | "shore" | "field" | "pasture" | "well" | "road" | "wildlife" | "unusual";
export type Intent = "boat" | "fish" | "irrigate" | "cattle" | "drink" | "cross" | "visit" | "report";
export type When = "today" | "week" | "season";
export type Level = "much_lower" | "lower" | "usual" | "higher" | "much_higher" | "unknown";
export type Flag = "colour" | "smell" | "dead_fish" | "foam" | "plants" | "ditch" | "trash";
export type Answers = { subject: Subject | null; intent: Intent | null; when: When | null; level: Level | null; flags: Flag[] };
export type Rgb = [number, number, number];

type Opt<K> = { id: K; icon: string; label: T; hint?: T };
export const SUBJECTS: Opt<Subject>[] = [
  { id: "channel", icon: "boating", label: { en: "A channel or boat route", es: "Un canal o ruta de bote" } },
  { id: "shore", icon: "exploring", label: { en: "The lagoon or its shore", es: "La laguna o su orilla" } },
  { id: "field", icon: "farming", label: { en: "My field or crops", es: "Mi campo o cultivos" } },
  { id: "pasture", icon: "livestock", label: { en: "My pasture or cattle", es: "Mi potrero o ganado" } },
  { id: "well", icon: "home", label: { en: "My well or water at home", es: "Mi pozo o el agua de la casa" } },
  { id: "road", icon: "road", label: { en: "A road or crossing", es: "Un camino o paso" } },
  { id: "wildlife", icon: "tours", label: { en: "Birds or wildlife", es: "Aves o fauna" } },
  { id: "unusual", icon: "community", label: { en: "Something unusual", es: "Algo fuera de lo normal" } },
];
export const INTENTS: Opt<Intent>[] = [
  { id: "boat", icon: "boating", label: { en: "Take a boat through", es: "Pasar en bote" } },
  { id: "fish", icon: "fishing", label: { en: "Fish here", es: "Pescar aquí" } },
  { id: "irrigate", icon: "farming", label: { en: "Water my crops from here", es: "Regar mis cultivos con esta agua" } },
  { id: "cattle", icon: "livestock", label: { en: "Let my cattle drink here", es: "Dar de beber al ganado aquí" } },
  { id: "drink", icon: "home", label: { en: "Use this water at home", es: "Usar esta agua en la casa" } },
  { id: "cross", icon: "road", label: { en: "Cross it, on foot or by vehicle", es: "Cruzar, a pie o en vehículo" } },
  { id: "visit", icon: "tours", label: { en: "Watch birds or bring visitors", es: "Ver aves o traer visitantes" } },
  { id: "report", icon: "community", label: { en: "Just report what I see", es: "Solo avisar lo que veo" } },
];
/** the intentions that make sense for what's in the photo */
export const INTENTS_FOR: Record<Subject, Intent[]> = {
  channel: ["boat", "fish", "report"],
  shore: ["fish", "visit", "cattle", "boat", "report"],
  field: ["irrigate", "report"],
  pasture: ["cattle", "report"],
  well: ["drink", "report"],
  road: ["cross", "report"],
  wildlife: ["visit", "report"],
  unusual: ["report"],
};
export const WHENS: Opt<When>[] = [
  { id: "today", icon: "today", label: { en: "Today", es: "Hoy" } },
  { id: "week", icon: "plan", label: { en: "This week", es: "Esta semana" } },
  { id: "season", icon: "map", label: { en: "Later this season", es: "Más adelante en la temporada" } },
];
export const LEVELS: { id: Level; label: T; n: number | null }[] = [
  { id: "much_lower", label: { en: "Much lower", es: "Mucho más baja" }, n: -2 },
  { id: "lower", label: { en: "Lower", es: "Más baja" }, n: -1 },
  { id: "usual", label: { en: "About usual", es: "Como siempre" }, n: 0 },
  { id: "higher", label: { en: "Higher", es: "Más alta" }, n: 1 },
  { id: "much_higher", label: { en: "Much higher", es: "Mucho más alta" }, n: 2 },
  { id: "unknown", label: { en: "I don't know", es: "No sé" }, n: null },
];
export const FLAGS: Opt<Flag>[] = [
  { id: "colour", icon: "fishing", label: { en: "Unusual colour", es: "Color raro" } },
  { id: "smell", icon: "community", label: { en: "Bad smell", es: "Mal olor" } },
  { id: "dead_fish", icon: "fishing", label: { en: "Dead fish", es: "Peces muertos" } },
  { id: "foam", icon: "community", label: { en: "Foam or oil", es: "Espuma o aceite" } },
  { id: "plants", icon: "farming", label: { en: "Plants blocking the water", es: "Plantas tapando el agua" } },
  { id: "ditch", icon: "farming", label: { en: "A new ditch, canal or pump", es: "Una zanja, canal o bomba nueva" } },
  { id: "trash", icon: "community", label: { en: "Trash", es: "Basura" } },
];

// ---------------------------------------------------------------- the water's colour, roughly

export type Family = "clear" | "green" | "yellowgreen" | "brown" | "milky" | "dark" | "other";
/** the bar of colour families, from clear to brown and milky (inspired by the Forel-Ule scale) */
export const FAMILIES: { id: Family; swatch: string; label: T; meaning: T }[] = [
  { id: "clear", swatch: "#3D7FA6", label: { en: "Clear or blue", es: "Clara o azul" }, meaning: { en: "Looks clear.", es: "Se ve clara." } },
  { id: "green", swatch: "#4C8A55", label: { en: "Green", es: "Verde" }, meaning: { en: "Greenish: often algae or water plants.", es: "Verdosa: muchas veces por algas o plantas acuáticas." } },
  { id: "yellowgreen", swatch: "#959644", label: { en: "Yellow-green", es: "Verde amarillenta" }, meaning: { en: "Yellow-green: plants and some soil in the water.", es: "Verde amarillenta: plantas y algo de tierra en el agua." } },
  { id: "brown", swatch: "#8A6337", label: { en: "Brown or tea", es: "Café o color té" }, meaning: { en: "Brown or tea-coloured: often soil, mud or rotting plants carried by the water.", es: "Café o color té: muchas veces tierra, barro o plantas en descomposición en el agua." } },
  { id: "milky", swatch: "#B9B3A3", label: { en: "Milky or grey", es: "Lechosa o gris" }, meaning: { en: "Milky or grey: stirred-up mud, or something mixed in.", es: "Lechosa o gris: barro revuelto, o algo mezclado." } },
];
export function colourFamily([r, g, b]: Rgb): Family {
  const R = r / 255, G = g / 255, B = b / 255;
  const max = Math.max(R, G, B), min = Math.min(R, G, B), l = (max + min) / 2, d = max - min;
  if (l < 0.1) return "dark";
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  if (s < 0.12) return "milky";
  let hue = d === 0 ? 0 : max === R ? ((G - B) / d) % 6 : max === G ? (B - R) / d + 2 : (R - G) / d + 4;
  hue = (hue * 60 + 360) % 360;
  if (hue >= 175 && hue < 265) return "clear";
  if (hue >= 90 && hue < 175) return "green";
  if (hue >= 52 && hue < 90) return "yellowgreen";
  if (hue < 52 || hue >= 340) return "brown";
  return "other";
}

// ---------------------------------------------------------------- the result

export type Step = { t: T; why?: T };
export type Phase = { id: "before" | "there" | "after"; title: T; steps: Step[] };
export type CheckResult = {
  status: RStatus;
  headline: T;
  summary: T;
  /** how the person's eyes and the satellite compare at this spot */
  compare: { kind: "agree" | "differs" | "unknown"; satellite: T; you: T; line: T };
  phases: Phase[];
  tell: { who: T; why: T }[];
  watch: T[];
  why: T[];
  sdg: Sdg[];
};

const km = (v: number, lang: Lang) => (v < 0.05 ? (lang === "es" ? "aquí mismo" : "right here") : `${(Math.round(v * 10) / 10).toString().replace(".", lang === "es" ? "," : ".")} km`);

export function buildCheck(b: Briefing, f: SpotFacts | null, a: Answers, family: Family | null, photoDate: string | null): CheckResult {
  const intent = a.intent ?? "report";
  const lvl = LEVELS.find((x) => x.id === a.level)?.n ?? null;
  const flags = new Set(a.flags);
  const bad = flags.has("dead_fish") || flags.has("smell") || flags.has("foam") || flags.has("colour") || (family !== null && family !== "clear" && family !== "dark" && family !== "other" && intent === "drink");
  const here = f?.here ?? 0;
  const usual = f?.usuallyWet ?? false;

  // ---- the satellite at this spot, as a level relative to usual
  const satN: number | null = !f || !f.inside ? null : here > 0 && usual ? 0 : here === 0 && usual ? -1 : here > 0 && !usual ? 1 : b.ratio < 0.85 ? -1 : b.ratio > 1.15 ? 1 : 0;
  const satWord: T = !f || !f.inside
    ? { en: "This spot is outside the area the satellite maps.", es: "Este punto está fuera del área que cubre el satélite." }
    : here === 1
      ? usual
        ? { en: "Open water here, where there usually is.", es: "Agua abierta aquí, donde suele haber." }
        : { en: "Open water here, where it's usually dry.", es: "Agua abierta aquí, donde suele estar seco." }
      : here === 2
        ? { en: "Water under plants here.", es: "Agua bajo plantas aquí." }
        : usual
          ? { en: "No water seen here, though there usually is.", es: "No se ve agua aquí, aunque suele haber." }
          : { en: `No water here; the lagoon overall is ${b.conditionWord.en.toLowerCase()}.`, es: `No hay agua aquí; la laguna en general está ${b.conditionWord.es.toLowerCase()}.` };
  const YOU: Record<Level, T> = {
    much_lower: { en: "You see the water much lower than usual.", es: "Usted ve el agua mucho más baja de lo usual." },
    lower: { en: "You see the water lower than usual.", es: "Usted ve el agua más baja de lo usual." },
    usual: { en: "You see the water about as usual.", es: "Usted ve el agua como siempre." },
    higher: { en: "You see the water higher than usual.", es: "Usted ve el agua más alta de lo usual." },
    much_higher: { en: "You see the water much higher than usual.", es: "Usted ve el agua mucho más alta de lo usual." },
    unknown: { en: "You weren't sure how the water compares with usual.", es: "No estaba seguro de cómo está el agua frente a lo usual." },
  };
  const youWord: T = YOU[a.level ?? "unknown"];
  const kind: CheckResult["compare"]["kind"] = lvl === null || satN === null ? "unknown" : Math.sign(lvl) === Math.sign(satN) ? "agree" : "differs";
  const compare = {
    kind,
    satellite: satWord,
    you: youWord,
    line:
      kind === "agree"
        ? { en: "You and the satellite agree. That makes this reading stronger.", es: "Usted y el satélite coinciden. Eso hace más firme esta lectura." }
        : kind === "differs"
          ? {
              en: `You see something different from the satellite (${dayMonth("en", b.date)}). The satellite sees in 20 m squares and can miss narrow channels, water under plants, or changes since that day. What you see on the ground counts.`,
              es: `Usted ve algo distinto al satélite (${dayMonth("es", b.date)}). El satélite ve en cuadros de 20 m y puede perder canales angostos, agua bajo plantas o cambios desde ese día. Lo que usted ve en el terreno cuenta.`,
            }
          : { en: "Not compared: tell us how the water looks against usual next time.", es: "Sin comparar: la próxima vez díganos cómo ve el agua frente a lo usual." },
  };

  // ---- the answer for what they want to do
  let status: RStatus = "good_to_know";
  let headline: T = { en: "Thanks: here's what to know", es: "Gracias: esto es lo que conviene saber" };
  let summary: T = { en: "Your check is saved on this phone, and here's who should know.", es: "Su revisión queda en este teléfono, y esto es a quién avisar." };
  const lower = lvl !== null && lvl < 0, muchLower = lvl === -2, higher = lvl !== null && lvl > 0;
  switch (intent) {
    case "boat":
      if (muchLower && (here === 0 || flags.has("plants"))) {
        status = "avoid_for_now";
        headline = { en: "Don't count on getting through here for now", es: "No cuente con pasar por aquí por ahora" };
        summary = { en: "What you see and what the satellite saw both point to too little water. Look for another way in, or ask someone who knows this channel.", es: "Lo que usted ve y lo que vio el satélite indican poca agua. Busque otra forma de entrar o pregunte a alguien que conozca este canal." };
      } else if (lower || here === 0 || flags.has("plants") || b.guides.boating.status !== "looks_okay") {
        status = "check_first";
        headline = { en: "Check this channel before you go", es: "Revise este canal antes de salir" };
        summary = { en: "The water may be shallow or blocked here. The satellite can't see depth, so go slowly and be ready to turn back.", es: "El agua podría estar baja o tapada aquí. El satélite no ve la profundidad: vaya despacio y esté listo para regresar." };
      } else {
        status = "looks_okay";
        headline = { en: "Looks passable in the latest image", es: "Se ve pasable en la última imagen" };
        summary = { en: "There's water here and around. That's not a depth reading: still check it as you go.", es: "Hay agua aquí y alrededor. No es una medida de profundidad: igual revise al pasar." };
      }
      break;
    case "fish":
      if (flags.has("dead_fish") || flags.has("smell") || flags.has("foam")) {
        status = "check_first";
        headline = { en: "Don't fish or eat fish from here until it's checked", es: "No pesque ni coma pescado de aquí hasta que lo revisen" };
        summary = { en: "Dead fish, smells or foam can mean low oxygen or something in the water. Tell SINAC.", es: "Peces muertos, malos olores o espuma pueden indicar poco oxígeno o algo en el agua. Avise a SINAC." };
      } else {
        status = "good_to_know";
        headline = lower ? { en: "Worth a look: fish crowd into the water that's left", es: "Vale la pena revisar: los peces se juntan en el agua que queda" } : { en: "Worth checking", es: "Vale la pena revisar" };
        summary = { en: "The satellite can't show where fish are. Check the rules for the refuge before you fish.", es: "El satélite no muestra dónde están los peces. Revise las reglas del refugio antes de pescar." };
      }
      break;
    case "irrigate": {
      const far = (f?.nearest.persist?.km ?? 0) > 1;
      if (bad) {
        status = "check_first";
        headline = { en: "Hold off using this water until it's checked", es: "Espere para usar esta agua hasta que la revisen" };
        summary = { en: "Something about the water looks wrong. Ask before you water crops with it.", es: "Algo en el agua se ve mal. Pregunte antes de regar con ella." };
      } else if (far || lower || b.ratio < 0.85) {
        status = "check_first";
        headline = { en: "Plan a backup water source", es: "Planee una fuente de agua de respaldo" };
        summary = { en: "Water here may not last: the lagoon is low or year-round water is far. Store water early and use it carefully.", es: "El agua aquí podría no durar: la laguna está baja o el agua de todo el año está lejos. Guarde agua temprano y úsela con cuidado." };
      } else {
        status = "looks_okay";
        headline = { en: "Water is close by: use it carefully", es: "Hay agua cerca: úsela con cuidado" };
        summary = { en: "Water nearby looks usual for now. Taking water may need a permit.", es: "El agua cercana se ve normal por ahora. Sacar agua puede requerir permiso." };
      }
      break;
    }
    case "cattle":
      if (bad) {
        status = "check_first";
        headline = { en: "Don't let cattle drink here until it's checked", es: "No deje que el ganado beba aquí hasta que lo revisen" };
        summary = { en: "The water looks or smells wrong. Use a trough with water you trust.", es: "El agua se ve o huele mal. Use un bebedero con agua de confianza." };
      } else if (lower || (f?.nearest.now?.km ?? 0) > 1) {
        status = "check_first";
        headline = { en: "Check water for your cattle", es: "Revise el agua para su ganado" };
        summary = { en: "Water is farther or lower than usual. Cattle may walk into soft edges to reach it.", es: "El agua está más lejos o más baja de lo normal. El ganado podría meterse en orillas blandas para alcanzarla." };
      } else {
        status = "looks_okay";
        headline = { en: "Water within reach", es: "Agua al alcance" };
        summary = { en: "Keep cattle off the soft edges, where birds and fish breed.", es: "Mantenga el ganado lejos de las orillas blandas, donde se crían aves y peces." };
      }
      break;
    case "drink":
      status = "check_first";
      headline = bad ? { en: "Don't drink this water untreated", es: "No tome esta agua sin tratarla" } : { en: "Boil or treat it before drinking", es: "Hiérvala o trátela antes de tomarla" };
      summary = { en: "No photo or satellite can tell if water is safe to drink. Only a lab test can: ask your ASADA or AyA.", es: "Ninguna foto ni satélite dice si el agua es segura para tomar. Solo un análisis de laboratorio: pregunte a su ASADA o al AyA." };
      break;
    case "cross":
      if (higher || (a.subject === "road" && here > 0)) {
        status = "avoid_for_now";
        headline = { en: "Don't cross water of unknown depth", es: "No cruce agua de profundidad desconocida" };
        summary = { en: "Water over a road can be deeper or faster than it looks. Wait, or take another way.", es: "El agua sobre un camino puede ser más honda o más rápida de lo que parece. Espere o tome otro camino." };
      } else {
        status = "looks_okay";
        headline = { en: "No water seen on this crossing", es: "No se ve agua en este paso" };
        summary = { en: "That's no guarantee: never drive through moving water or water of unknown depth.", es: "No es garantía: nunca cruce agua que corre o de profundidad desconocida." };
      }
      break;
    case "visit":
      status = "good_to_know";
      headline = lower ? { en: "Fresh mud may draw wading birds", es: "El barro fresco puede atraer aves zancudas" } : { en: "A place to watch from a distance", es: "Un lugar para observar a distancia" };
      summary = { en: "Keep visitors off soft mud and give feeding birds room.", es: "No deje que los visitantes pisen el barro blando y dé espacio a las aves." };
      break;
    case "report":
      status = bad || flags.has("ditch") ? "check_first" : "good_to_know";
      break;
  }

  // ---- the plan, in three phases
  const before: Step[] = [], there: Step[] = [], after: Step[] = [];
  const S = (en: string, es: string, why?: T): Step => ({ t: { en, es }, why });
  if (intent === "boat") {
    before.push(S("Ask someone who knows this channel how it is today.", "Pregunte a alguien que conozca este canal cómo está hoy."), S("Check the weather and the wind (see Today).", "Revise el tiempo y el viento (vea Hoy)."), S("Tell someone your route.", "Avise a alguien su ruta."));
    there.push(S("Go slowly in narrow or plant-covered sections.", "Vaya despacio en tramos angostos o con plantas."), S("Watch for submerged logs; turn back if it gets too shallow.", "Cuidado con troncos bajo el agua; regrese si se pone muy bajo."));
  } else if (intent === "fish") {
    before.push(S("Check the fishing rules with SINAC or INCOPESCA.", "Revise las reglas de pesca con SINAC o el INCOPESCA."));
    there.push(S("Keep to size limits and closed seasons.", "Respete las tallas mínimas y las vedas."), S("Don't walk onto soft mud.", "No camine sobre el barro blando."));
  } else if (intent === "irrigate") {
    before.push(S("Check pumps, hoses and storage for leaks.", "Revise fugas en bombas, mangueras y tanques."), S("Taking water from rivers or the lagoon may need a permit: ask MINAE.", "Sacar agua de ríos o de la laguna puede requerir permiso: pregunte al MINAE."));
    there.push(S("Water early in the morning or in the evening.", "Riegue temprano en la mañana o al atardecer."), S("Don't dig new ditches toward the lagoon.", "No abra zanjas nuevas hacia la laguna."));
  } else if (intent === "cattle") {
    before.push(S("Check troughs, pumps and float valves.", "Revise bebederos, bombas y flotadores."));
    there.push(S("Keep cattle off the soft wetland edges.", "Mantenga el ganado lejos de las orillas blandas."));
  } else if (intent === "drink") {
    before.push(S("Don't drink it untreated: bring it to a rolling boil, or treat it.", "No la tome sin tratar: hiérvala bien o trátela."), S("Keep stored water covered and off the floor.", "Mantenga el agua guardada tapada y en alto."));
    there.push(S("Draw water from a covered, capped source.", "Saque el agua de una fuente tapada."), S("Keep latrines and septic tanks well away from the well.", "Mantenga letrinas y tanques sépticos lejos del pozo."));
  } else if (intent === "cross") {
    before.push(S("Look for another route if water may be over the road.", "Busque otra ruta si podría haber agua sobre el camino."));
    there.push(S("Never drive through moving water or water of unknown depth.", "Nunca cruce agua que corre o de profundidad desconocida."));
  } else if (intent === "visit") {
    before.push(S("Plan to watch from the shore or the boat.", "Planee observar desde la orilla o el bote."));
    there.push(S("Keep a distance; don't disturb feeding birds.", "Mantenga distancia; no moleste a las aves cuando comen."));
  } else {
    there.push(S("Take a photo from a spot you can find again.", "Tome la foto desde un punto al que pueda volver."), S("Describe what you see, not people.", "Describa lo que ve, no a las personas."));
  }
  after.push(S("Save this check: it stays on this phone.", "Guarde esta revisión: queda en este teléfono."));
  if (a.when === "week") after.push(S("Check again after the next satellite view (every 5 to 7 days).", "Revise otra vez después de la próxima vista del satélite (cada 5 a 7 días)."));
  if (a.when === "season") {
    const m = b.outlookMonths?.months.find((x) => x.below);
    after.push(m ? { t: { en: `Plan ahead: ${monthOf("en", m.month)} may stay below the usual level (past seasons).`, es: `Planee: ${monthOf("es", m.month)} podría seguir por debajo de lo normal (temporadas pasadas).` } } : S("Look at the Water outlook on Today before the dry months.", "Mire la perspectiva del agua en Hoy antes de los meses secos."));
  }
  if (kind === "differs") after.push(S("Check this spot again later: your observations fill gaps the satellite can't.", "Revise este punto otra vez más adelante: sus observaciones llenan huecos que el satélite no ve."));

  // ---- who to tell
  const tell: CheckResult["tell"] = [];
  if (flags.has("dead_fish") || flags.has("foam") || flags.has("smell") || flags.has("colour"))
    tell.push({ who: { en: "SINAC (Arenal Huetar Norte)", es: "SINAC (Arenal Huetar Norte)" }, why: { en: "Dead fish, foam, smells or unusual colour in the refuge.", es: "Peces muertos, espuma, malos olores o color raro en el refugio." } });
  if (flags.has("ditch")) tell.push({ who: { en: "SINAC", es: "SINAC" }, why: { en: "A new ditch, canal or pump. Describe it; don't confront anyone.", es: "Una zanja, canal o bomba nueva. Descríbala; no se enfrente con nadie." } });
  if (flags.has("plants")) tell.push({ who: { en: "Other boat users and SINAC", es: "Otros boteros y SINAC" }, why: { en: "Plants blocking a channel.", es: "Plantas tapando un canal." } });
  if (flags.has("trash")) tell.push({ who: { en: "The municipality", es: "La municipalidad" }, why: { en: "Trash in or near the water.", es: "Basura en el agua o cerca." } });
  if (intent === "drink") tell.push({ who: { en: "Your ASADA or AyA", es: "Su ASADA o el AyA" }, why: { en: "To test your drinking water.", es: "Para analizar su agua para tomar." } });
  if (intent === "cross" && status === "avoid_for_now") tell.push({ who: { en: "The municipality, or 911 in an emergency", es: "La municipalidad, o el 911 en una emergencia" }, why: { en: "Water over a road.", es: "Agua sobre un camino." } });

  // ---- what to keep in mind, and why
  const watch: T[] = [{ en: "A photo and a satellite image can't show depth, current, or what's in the water.", es: "Una foto y una imagen de satélite no muestran la profundidad, la corriente ni lo que tiene el agua." }];
  if (family && family !== "other") watch.push({ en: "The colour reading is rough: light, shade and the phone's camera change colours. It's not a water test.", es: "La lectura del color es aproximada: la luz, la sombra y la cámara cambian los colores. No es un análisis del agua." });
  const why: T[] = [
    {
      en: `Satellite view of ${dayMonth("en", b.date)} at this spot: ${satWord.en.charAt(0).toLowerCase()}${satWord.en.slice(1)} "Usually" means wet in half or more of years since 1984 (JRC), or a river.`,
      es: `Vista del satélite del ${dayMonth("es", b.date)} en este punto: ${satWord.es.charAt(0).toLowerCase()}${satWord.es.slice(1)} "Suele" quiere decir con agua en la mitad o más de los años desde 1984 (JRC), o un río.`,
    },
  ];
  if (f?.inside)
    why.push({
      en: `Nearest water on that view: ${f.nearest.now ? km(f.nearest.now.km, "en") : "none in range"}; usual water: ${f.nearest.usual ? km(f.nearest.usual.km, "en") : "none in range"}; year-round water: ${f.nearest.persist ? km(f.nearest.persist.km, "en") : "none in range"}.`,
      es: `Agua más cercana en esa vista: ${f.nearest.now ? km(f.nearest.now.km, "es") : "ninguna cerca"}; agua usual: ${f.nearest.usual ? km(f.nearest.usual.km, "es") : "ninguna cerca"}; agua de todo el año: ${f.nearest.persist ? km(f.nearest.persist.km, "es") : "ninguna cerca"}.`,
    });
  why.push({ en: `The lagoon overall: ${b.conditionWord.en.toLowerCase()} (${b.waterLine.en.charAt(0).toLowerCase()}${b.waterLine.en.slice(1)})`, es: `La laguna en general: ${b.conditionWord.es.toLowerCase()} (${b.waterLine.es.charAt(0).toLowerCase()}${b.waterLine.es.slice(1)})` });
  if (photoDate && photoDate.slice(0, 10) !== b.date)
    why.push({ en: `Your photo is from ${dayMonth("en", photoDate.slice(0, 10))}; the satellite view is from ${dayMonth("en", b.date)}. Water can change between the two.`, es: `Su foto es del ${dayMonth("es", photoDate.slice(0, 10))}; la vista del satélite es del ${dayMonth("es", b.date)}. El agua puede cambiar entre una y otra.` });

  const sdg = new Set<Sdg>(["6.b"]);
  if (intent === "drink") ["6.1", "6.2"].forEach((x) => sdg.add(x as Sdg));
  if (bad || family) sdg.add("6.3");
  if (intent === "irrigate" || intent === "cattle") sdg.add("6.4");
  if (intent === "boat" || intent === "fish" || intent === "visit" || a.subject === "shore" || a.subject === "channel") sdg.add("6.6");

  return {
    status,
    headline,
    summary,
    compare,
    phases: [
      { id: "before", title: { en: "Before you go", es: "Antes de ir" }, steps: before },
      { id: "there", title: { en: "At the spot", es: "En el lugar" }, steps: there },
      { id: "after", title: { en: "Afterwards", es: "Después" }, steps: after },
    ].filter((p) => p.steps.length) as Phase[],
    tell,
    watch,
    why,
    sdg: [...sdg].sort(),
  };
}

export const spotName = (at: [number, number]) => placeName(at);
