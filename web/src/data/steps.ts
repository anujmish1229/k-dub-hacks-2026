import type { Lang } from "../i18n";
import type { MapMode } from "../map/LensMap";

type L = Record<Lang, string>;
export type Step = { numeral: string; title: L; method: L; reliability: L; check: L; mode: MapMode; lens: boolean };

/** "How do we know?" The four layers behind the result, one at a time: the place, the water on this pass, what
 *  changed, and how it compares with normal. No questions, no tasks: Back and Next. (Until 28 Nov there were seven
 *  steps with a task each; the user preferred a plain breakdown, and the clouds, the dotted radar view and the
 *  example drainage flags were illustrations rather than data, so they are not steps any more.) */
export const steps: Step[] = [
  {
    numeral: "I",
    title: { es: "El lugar", en: "The place" },
    method: { es: "Límite del refugio, laguna y ríos de OpenStreetMap sobre una foto satelital.", en: "Refuge boundary, lagoon and rivers from OpenStreetMap on a satellite photo." },
    reliability: { es: "Solo para ubicarse: la foto no es de hoy.", en: "For orientation only: the photo is not from today." },
    check: { es: "Dónde suele estar el agua: la laguna y el Río Frío.", en: "Where the water usually sits: the lagoon and the Río Frío." },
    mode: "result",
    lens: false,
  },
  {
    numeral: "II",
    title: { es: "El agua en esta pasada", en: "Water on this pass" },
    method: {
      es: "Radar NISAR de banda L (24 cm), píxeles de 20 m, con nubes y de noche. El agua abierta y lisa casi no devuelve eco (oscuro); la vegetación inundada devuelve un eco fuerte de doble rebote.",
      en: "NISAR L-band radar (24 cm), 20 m pixels, through cloud and at night. Smooth open water returns almost no echo (dark); flooded vegetation returns a strong double-bounce echo.",
    },
    reliability: { es: "Cada pasada se compara con el mapa de agua de NASA OPERA de la misma semana (F1 abajo).", en: "Each pass is checked against NASA OPERA's water map from the same week (F1 below)." },
    check: { es: "Azul = agua abierta. Rayado = agua bajo vegetación.", en: "Blue = open water. Hatched = water under vegetation." },
    mode: "result",
    lens: false,
  },
  {
    numeral: "III",
    title: { es: "Qué cambió", en: "What changed" },
    method: { es: "Comparado con la pasada anterior de la misma órbita (mismo ángulo), nunca entre órbitas distintas.", en: "Compared with the previous pass on the same track (same viewing angle), never across tracks." },
    reliability: { es: "La misma órbita mantiene la geometría; quedan pequeñas diferencias de calibración entre pasadas.", en: "The same track keeps the geometry the same; small calibration differences between passes remain." },
    check: { es: "Azul = agua nueva. Rayado ocre = agua perdida.", en: "Blue = new water. Ochre hatching = water lost." },
    mode: "result",
    lens: false,
  },
  {
    numeral: "IV",
    title: { es: "Respecto a lo normal", en: "Against normal" },
    method: {
      es: "El mapa: cuántos años tuvo agua cada punto, 1984 a 2021 (JRC). El número: el agua abierta de esta pasada frente al rango normal del mes, de los mapas NASA OPERA.",
      en: "The map: how many years each spot held water, 1984 to 2021 (JRC). The number: this pass's open water against the month's normal range, from NASA OPERA maps.",
    },
    reliability: { es: "Lo normal es un rango de unos dos años de mapas OPERA, de 4 a 6 fechas por mes; no un promedio exacto.", en: "The normal is a range from about two years of OPERA maps, 4 to 6 dates a month; not an exact average." },
    check: { es: "Azul más brillante = agua más años.", en: "Brighter blue = water in more years." },
    mode: "history",
    lens: false,
  },
];
