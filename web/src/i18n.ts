export type Lang = "es" | "en";

const dict = {
  sampleBadge: { es: "Datos de ejemplo", en: "Sample data" },
  sampleNote: {
    es: "Las fechas de las pasadas son reales (NASA CMR). Las áreas de agua son de ejemplo hasta procesar el radar.",
    en: "Pass dates are real (NASA CMR). Water areas are sample values until the radar is processed.",
  },
  record: { es: "Acta", en: "Record" },
  pass: { es: "Pasada", en: "Pass" },
  ascending: { es: "ascendente", en: "ascending" },
  descending: { es: "descendente", en: "descending" },
  vsNormal: { es: "de agua respecto a lo normal para esta fecha", en: "water compared with normal for this date" },
  verdictDrier: { es: "El humedal está más seco de lo normal.", en: "The wetland is drier than normal." },
  verdictNormal: { es: "El humedal está dentro de lo normal.", en: "The wetland is within its normal range." },
  verdictWetter: { es: "El humedal tiene más agua de lo normal.", en: "The wetland has more water than normal." },
  totalWater: { es: "Agua total en el refugio", en: "Total water in the refuge" },
  openWater: { es: "Agua abierta", en: "Open water" },
  vegWater: { es: "Agua bajo vegetación", en: "Water under vegetation" },
  normalRange: { es: "Rango normal", en: "Normal range" },
  sincePrev: { es: "Desde la pasada anterior", en: "Since the previous pass" },
  samePassTrack: { es: "misma órbita", en: "same track" },
  flags: { es: "Posible drenaje", en: "Possible drainage" },
  verify: { es: "Requiere verificación en campo", en: "Needs checking on the ground" },
  sampleFlag: { es: "Ejemplo, no es un hallazgo real", en: "Example, not a real finding" },
  flagCheck: { es: "Señales para revisar en el campo, no pruebas. No señalan a nadie.", en: "Signals to check on the ground, not proof. They name no one." },
  report: { es: "Generar informe", en: "Create report" },
  sources: { es: "Fuentes", en: "Sources" },
  limits: { es: "Límites", en: "Limits" },
  limitDepth: { es: "El radar no mide la profundidad.", en: "Radar does not measure depth." },
  limitDrain: { es: "“Posible drenaje” no es una prueba.", en: "“Possible drainage” is not proof." },
  limitGap: { es: "Unos 6 días entre pasadas.", en: "About 6 days between passes." },
  limitTruth: { es: "OPERA es otro satélite, no observación en campo.", en: "OPERA is another satellite, not ground truth." },
  validation: { es: "Acuerdo con NASA OPERA", en: "Agreement with NASA OPERA" },
  pending: { es: "pendiente de procesar", en: "not processed yet" },
  noCheck: { es: "sin mapa OPERA útil en ±3 días", en: "no usable OPERA map within 3 days" },
  passes: { es: "Pasadas del radar NISAR sobre la laguna", en: "NISAR radar passes over the lagoon" },
  lensHint: { es: "Mueva el lente: debajo de las nubes, el radar ve el agua.", en: "Move the lens: under the clouds, radar sees the water." },
  lensOn: { es: "Lente", en: "Lens" },
  layerResult: { es: "Resultado", en: "Result" },
  layerPhoto: { es: "Foto con nubes", en: "Cloudy photo" },
  hereTitle: { es: "¿Hay agua aquí?", en: "Is there water here?" },
  hereOpen: { es: "Agua abierta", en: "Open water" },
  hereVeg: { es: "Agua bajo vegetación", en: "Water under vegetation" },
  hereDry: { es: "Sin agua detectada", en: "No water detected" },
  hereDrained: { es: "Posible drenaje", en: "Possible drainage" },
  confidence: { es: "Confianza", en: "Confidence" },
  high: { es: "alta", en: "high" },
  medium: { es: "media", en: "medium" },
  low: { es: "baja", en: "low" },
  rDark: { es: "Eco del radar muy oscuro (superficie de agua lisa)", en: "Very dark radar echo (smooth water surface)" },
  rBright: { es: "Eco brillante: el agua rebota en tallos y troncos", en: "Bright echo: water bouncing off stems and trunks" },
  rNormalWet: { es: "Normalmente con agua en noviembre, según OPERA, agosto de 2024 a 2025", en: "Normally wet in November according to OPERA, August 2024 to 2025" },
  rCanopy: { es: "Vegetación densa: baja la confianza", en: "Dense vegetation: lowers confidence" },
  rLand: { es: "Eco medio, típico de suelo o pasto seco", en: "Medium echo, typical of soil or dry pasture" },
  rDrained: { es: "Seco en varias pasadas donde suele haber agua", en: "Dry over several passes where water is usual" },
  sampleRadar: { es: "Vista de radar de ejemplo dibujada con la geometría de OpenStreetMap", en: "Sample radar view drawn from OpenStreetMap geometry" },
  clickLock: { es: "Clic para fijar", en: "Click to pin" },
  close: { es: "Cerrar", en: "Close" },
  legendOpen: { es: "Agua abierta", en: "Open water" },
  legendVeg: { es: "Agua bajo vegetación", en: "Water under vegetation" },
  legendDry: { es: "Posible drenaje", en: "Possible drainage" },
  legendRefuge: { es: "Límite del refugio", en: "Refuge boundary" },
  ha: { es: "ha", en: "ha" },
  of: { es: "de", en: "of" },
  reportTitle: { es: "Informe de agua del humedal", en: "Wetland water report" },
  reportFor: { es: "Para: SINAC, Área de Conservación Arenal Huetar Norte", en: "For: SINAC, Arenal Huetar Norte Conservation Area" },
  generated: { es: "Generado", en: "Generated" },
  footnote: { es: "Guía de planificación. El radar no mide la profundidad.", en: "Planning aid only. Radar does not measure depth." },
  toolDrain: { es: "Posible drenaje", en: "Possible drainage" },
  toolHow: { es: "¿Cómo lo sabemos?", en: "How do we know?" },
  toolResidents: { es: "Para residentes", en: "For residents" },
  tabStatus: { es: "Estado", en: "Status" },
  tabMap: { es: "Mapa", en: "Map" },
  tabReport: { es: "Reportar", en: "Report" },
  tabAlerts: { es: "Alertas", en: "Alerts" },
  seen: { es: "vistos", en: "seen" },
  next: { es: "Siguiente", en: "Next" },
  back: { es: "Atrás", en: "Back" },
  method: { es: "Método", en: "Method" },
  reliability: { es: "Fiabilidad", en: "Reliability" },
  check: { es: "Comprobación", en: "Check" },
  residentsTitle: { es: "Para residentes", en: "For residents" },
  residentsBody: {
    es: "Desde la pasada anterior, el humedal perdió agua y hoy está un {pct} % por debajo de lo normal para esta fecha. Hay dos zonas marcadas como posible drenaje que requieren verificación en campo.",
    en: "Since the previous pass the wetland lost water and is now {pct}% below normal for this date. Two areas are marked as possible drainage and need checking on the ground.",
  },
  residentsNote: { es: "Texto de ejemplo. Se generará solo a partir de las cifras medidas.", en: "Sample text. It will be written only from the measured numbers." },
  reportWhat: { es: "¿Qué ve?", en: "What do you see?" },
  repWater: { es: "Agua", en: "Water" },
  repDry: { es: "Seco", en: "Dry" },
  repCanal: { es: "Canal nuevo", en: "New canal" },
  repFire: { es: "Fuego", en: "Fire" },
  repPollution: { es: "Contaminación", en: "Pollution" },
  repSend: { es: "Enviar reporte", en: "Send report" },
  repHint: { es: "Su reporte se compara con la próxima pasada del radar.", en: "Your report is compared with the next radar pass." },
  repSoon: { es: "Los reportes se activan cuando conectemos la base de datos.", en: "Reports switch on once the database is connected." },
  alertsTitle: { es: "Alertas", en: "Alerts" },
  alertsBody: { es: "Reciba un aviso cuando una pasada muestre un cambio real: más seco de lo normal, posible drenaje o riesgo de incendio.", en: "Get a notice when a pass shows real change: drier than normal, possible drainage or fire risk." },
  alertsOn: { es: "Activar alertas", en: "Turn on alerts" },
  install: { es: "Añadir a la pantalla de inicio", en: "Add to home screen" },
  recordsTitle: { es: "Pasadas", en: "Passes" },
  vsNormalOpen: { es: "de agua abierta respecto a lo normal para este mes", en: "open water compared with normal for this month" },
  jrcEver: { es: "Con agua alguna vez, 1984 a 2021", en: "Ever wet, 1984 to 2021" },
  jrcLayer: { es: "Histórico", en: "History" },
  jrcLegend: { es: "Agua vista por Landsat de 1984 a 2021 (JRC). Más azul, más años con agua.", en: "Water seen by Landsat from 1984 to 2021 (JRC). Bluer means wet more often." },
  measuredNote: { es: "Medido con NISAR. Lo normal sale de NASA OPERA, agosto de 2024 a 2025.", en: "Measured with NISAR. Normal comes from NASA OPERA, August 2024 to 2025." },
  sampleBars: { es: "Barras de ejemplo hasta procesar el radar. Las fechas son reales.", en: "Sample bars until the radar is processed. Dates are real." },
  layer3d: { es: "3D", en: "3D" },
  terrainTitle: { es: "El terreno", en: "The land" },
  terrainWater: { es: "Agua vista desde 1984 (más azul, más años)", en: "Water seen since 1984 (bluer, more years)" },
  terrainNote: {
    es: "Ningún satélite ve el fondo bajo el agua. Las zonas con agua más años suelen ser las más bajas, y en la época seca la laguna deja ver gran parte de su fondo.",
    en: "No satellite sees the ground under the water. Areas wet for more years are usually the lowest, and in the dry season the lagoon exposes much of its floor.",
  },
  terrainHint: { es: "Arrastre para girar el modelo. Rueda o pellizco para acercar.", en: "Drag to orbit the model. Scroll or pinch to zoom." },
  toolRisk: { es: "En riesgo", en: "At risk" },
  toolFuture: { es: "Futuro", en: "Future" },
  toolTrip: { es: "Planear el día", en: "Plan your day" },
  toolDrink: { es: "Agua potable", en: "Drinking water" },
  riskHigh: { es: "Riesgo alto para el agua de beber", en: "High drinking-water risk" },
  riskMedium: { es: "Riesgo medio para el agua de beber", en: "Medium drinking-water risk" },
  riskLow: { es: "Riesgo bajo por estos factores", en: "Low risk on these factors" },
  riskFlood: { es: "El agua ha llegado aquí desde 1984: pozos y letrinas pueden mezclarse.", en: "Water has reached this spot since 1984: wells and latrines can mix." },
  riskLowLying: { es: "A menos de 5 m sobre la laguna: se inunda primero.", en: "Less than 5 m above the lagoon: floods first." },
  riskFarm: { es: "{pct} % de cultivo a 1 km: posible escorrentía de agroquímicos.", en: "{pct}% cropland within 1 km: possible agrochemical runoff." },
  riskNone: { es: "Ni inundación ni cultivos cerca según los mapas. No significa que el agua sea segura.", en: "No flooding or nearby cropland on the maps. That doesn't mean the water is safe." },
  riskAdvice: { es: "Solo un análisis dice si el agua es segura. Pregunte a su ASADA o al AyA.", en: "Only a lab test says whether water is safe. Ask your ASADA or AyA." },
  riskHome: { es: "Edificio", en: "Building" },
  riskSettlement: { es: "Poblado", en: "Settlement" },
  toolArea: { es: "Seleccionar área", en: "Select area" },
  toolSim: { es: "Simular", en: "Simulate" },
  writing: { es: "Escribiendo", en: "Writing" },
  aiNote: { es: "Escrito por IA solo con las cifras de esta pasada.", en: "Written by AI from this pass's figures only." },
  askLabel: { es: "Pregunte sobre el humedal", en: "Ask about the wetland" },
  askPlaceholder: { es: "¿Hay más agua que el mes pasado?", en: "Is there more water than last month?" },
  askSend: { es: "Preguntar", en: "Ask" },
  aiOff: { es: "Las preguntas se activan cuando conectemos la IA de Spur.", en: "Questions switch on once Spur's AI is connected." },
  aiError: { es: "No pudimos responder ahora. Intente de nuevo.", en: "We couldn't answer right now. Try again." },
  lensOff: { es: "Sin lente", en: "No lens" },
} as const;

export type Key = keyof typeof dict;
export const t = (lang: Lang, key: Key) => dict[key][lang];

const monthsEs = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const monthsEn = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function fmtDate(lang: Lang, iso: string, withYear = true) {
  const [y, m, d] = iso.split("-").map(Number);
  const mon = (lang === "es" ? monthsEs : monthsEn)[m - 1];
  if (lang === "es") return `${d} ${mon}${withYear ? ` ${y}` : ""}`;
  return `${mon} ${d}${withYear ? `, ${y}` : ""}`;
}

export function monthShort(lang: Lang, iso: string) {
  const m = Number(iso.split("-")[1]);
  return (lang === "es" ? monthsEs : monthsEn)[m - 1];
}

export function fmtNum(lang: Lang, n: number) {
  return new Intl.NumberFormat(lang === "es" ? "es-CR" : "en-US").format(n);
}

/** Language shared by the landing page and the app: the visitor's saved choice, else English. */
export function initialLang(): Lang {
  let saved: string | null = null;
  try {
    saved = localStorage.getItem("townlens-lang");
  } catch {
    /* private mode */
  }
  return saved === "es" ? "es" : "en";
}
export function saveLang(lang: Lang) {
  try {
    localStorage.setItem("townlens-lang", lang);
  } catch {
    /* private mode */
  }
}
