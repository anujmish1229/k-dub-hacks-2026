import type { Lang } from "../i18n";
import type { MapMode } from "../map/LensMap";

type L = Record<Lang, string>;
export type Step = { numeral: string; title: L; method: L; reliability: L; check: L; mode: MapMode; lens: boolean };

/** "¿Cómo lo sabemos?" Seven steps that rebuild the result in front of the viewer. */
export const steps: Step[] = [
  {
    numeral: "I",
    title: { es: "El mapa", en: "The map" },
    method: { es: "Límite del refugio y agua permanente de OpenStreetMap; foto satelital de fondo.", en: "Refuge boundary and permanent water from OpenStreetMap; satellite photo underneath." },
    reliability: { es: "Fiable para ubicar, no para medir agua: la foto no es de hoy.", en: "Good for orientation, not for measuring water: the photo is not from today." },
    check: { es: "La laguna y el Río Frío caen donde deben.", en: "The lagoon and the Río Frío sit where they should." },
    mode: "result",
    lens: false,
  },
  {
    numeral: "II",
    title: { es: "Las nubes", en: "The clouds" },
    method: { es: "Así ve la zona un satélite normal la mayor parte del año.", en: "How a normal satellite sees the area most of the year." },
    reliability: { es: "Nubes simuladas para la demostración.", en: "Clouds simulated for the demo." },
    check: { es: "Mueva el lente: debajo, el radar sí ve.", en: "Move the lens: underneath, radar can see." },
    mode: "result",
    lens: true,
  },
  {
    numeral: "III",
    title: { es: "El radar", en: "The radar" },
    method: { es: "NISAR, banda L (24 cm), polarización HH, píxeles de 20 m. Funciona de noche y con nubes.", en: "NISAR, L-band (24 cm), HH polarisation, 20 m pixels. Works at night and through cloud." },
    reliability: { es: "Vista de ejemplo dibujada con la geometría de OpenStreetMap hasta procesar las pasadas.", en: "Sample view drawn from OpenStreetMap geometry until passes are processed." },
    check: { es: "Agua lisa = negro. Agua bajo vegetación = puntos densos.", en: "Smooth water = black. Water under vegetation = dense dots." },
    mode: "radar",
    lens: false,
  },
  {
    numeral: "IV",
    title: { es: "Qué cambió", en: "What changed" },
    method: { es: "Se compara con la pasada anterior de la misma órbita, nunca entre órbitas distintas.", en: "Compared with the previous pass on the same track, never across tracks." },
    reliability: { es: "Las pasadas antes y después de octubre tienen versiones de producto distintas: se calibra antes de comparar.", en: "Passes before and after October use different product versions: calibrated before comparing." },
    check: { es: "Barra de pasadas: cada barra es una pasada real.", en: "Pass strip: each bar is a real pass." },
    mode: "radar",
    lens: false,
  },
  {
    numeral: "V",
    title: { es: "Dónde hay agua", en: "Where the water is" },
    method: { es: "Umbral automático (Otsu) para agua abierta; eco brillante para agua bajo vegetación.", en: "Automatic threshold (Otsu) for open water; bright echo for water under vegetation." },
    reliability: { es: "Se compara con NASA OPERA de la misma semana.", en: "Checked against NASA OPERA from the same week." },
    check: { es: "Azul = agua abierta. Rayado = agua bajo vegetación.", en: "Blue = open water. Hatched = water under vegetation." },
    mode: "result",
    lens: false,
  },
  {
    numeral: "VI",
    title: { es: "Comparado con lo normal", en: "Compared with normal" },
    method: { es: "Lo normal para cada mes sale de los mapas de radar de OPERA de agosto de 2024 a 2025, cuando empiezan para esta zona.", en: "Normal for each month comes from OPERA radar water maps from August 2024 to 2025, when they start for this area." },
    reliability: { es: "Tres años de historia: un rango, no un promedio exacto.", en: "Three years of history: a range, not an exact average." },
    check: { es: "Barra café = por debajo del rango normal.", en: "Brown bar = below the normal range." },
    mode: "result",
    lens: false,
  },
  {
    numeral: "VII",
    title: { es: "Qué significa", en: "What it means" },
    method: { es: "Zonas que suelen tener agua pero siguen secas pasada tras pasada, junto a terreno agrícola.", en: "Areas that are usually wet but stay dry pass after pass, next to farmland." },
    reliability: { es: "Posible drenaje no es prueba. Nunca nombramos a nadie.", en: "Possible drainage is not proof. We never name anyone." },
    check: { es: "Requiere verificación en campo.", en: "Needs checking on the ground." },
    mode: "result",
    lens: false,
  },
];
