// The field-work model, shared by the browser and the server (no DOM, no Node).
//
// Town Lens ends many answers with "needs checking on the ground": a possible drainage flag, a drinking-water risk
// that is factors and not a test, a resident's report that the radar didn't see. The field office turns those into
// jobs for the people who can go and look: rangers, the ASADA's water operator, volunteer brigades.
//
//   draft -> open (the estimate is approved) -> offered (to one person) -> scheduled (they accepted)
//         -> in_progress (on the way, on site) -> done (their report) -> verified (the office checked it; it goes
//            into the record and back to whoever asked)

export type Lang = "es" | "en";
export type T = { es: string; en: string };
export const tr = (lang: Lang, t: T) => t[lang];

export type Role = "coordinator" | "crew" | "resident";
export type JobType = "ground_check" | "water_test" | "verify_report" | "road_check" | "channel_clear" | "repair" | "other";
export type Access = "boat" | "road" | "foot";
export type Stage = "draft" | "open" | "offered" | "scheduled" | "in_progress" | "done" | "verified" | "cancelled";
export type Priority = "low" | "normal" | "high" | "urgent";
export type Cert = "boat" | "sampling" | "first_aid" | "drone" | "plumbing" | "chainsaw";
export type CrewStatus = "available" | "en_route" | "on_site" | "off";
export type LonLat = [number, number];

export const ROLE_NAME: Record<Role, T> = {
  coordinator: { es: "Coordinación", en: "Coordinator" },
  crew: { es: "Equipo de campo", en: "Field crew" },
  resident: { es: "Residente", en: "Resident" },
};

export const STAGES: Stage[] = ["draft", "open", "offered", "scheduled", "in_progress", "done", "verified"];
export const STAGE_NAME: Record<Stage, T> = {
  draft: { es: "Por aprobar", en: "To approve" },
  open: { es: "Sin asignar", en: "Unassigned" },
  offered: { es: "Ofrecido", en: "Offered" },
  scheduled: { es: "Programado", en: "Scheduled" },
  in_progress: { es: "En el campo", en: "In the field" },
  done: { es: "Por revisar", en: "To review" },
  verified: { es: "Cerrado", en: "Closed" },
  cancelled: { es: "Cancelado", en: "Cancelled" },
};
export const PRIORITY_NAME: Record<Priority, T> = {
  low: { es: "Baja", en: "Low" },
  normal: { es: "Normal", en: "Normal" },
  high: { es: "Alta", en: "High" },
  urgent: { es: "Urgente", en: "Urgent" },
};
export const PRIORITY_RANK: Record<Priority, number> = { urgent: 0, high: 1, normal: 2, low: 3 };
export const ACCESS_NAME: Record<Access, T> = {
  boat: { es: "En lancha", en: "By boat" },
  road: { es: "Por camino", en: "By road" },
  foot: { es: "A pie", en: "On foot" },
};
export const CERT_NAME: Record<Cert, T> = {
  boat: { es: "Patrón de lancha", en: "Boat operator" },
  sampling: { es: "Toma de muestras", en: "Water sampling" },
  first_aid: { es: "Primeros auxilios", en: "First aid" },
  drone: { es: "Piloto de dron", en: "Drone pilot" },
  plumbing: { es: "Fontanería", en: "Plumbing" },
  chainsaw: { es: "Motosierra", en: "Chainsaw" },
};
export const CREW_STATUS_NAME: Record<CrewStatus, T> = {
  available: { es: "Disponible", en: "Available" },
  en_route: { es: "En camino", en: "On the way" },
  on_site: { es: "En el sitio", en: "On site" },
  off: { es: "Libre hoy", en: "Off today" },
};

// ------------------------------------------------------------------------------------------- what each job is

export type Measure =
  | { key: string; label: T; kind: "number"; unit: string }
  | { key: string; label: T; kind: "choice"; choices: { v: string; label: T }[] };
export type Material = { id: string; qty: number };
export type JobTemplate = {
  name: T;
  /** the questions the person on the ground answers */
  scope: T[];
  /** what the person must be able to do */
  certs: Cert[];
  access: Access;
  /** hours on site, without the trip */
  onSiteH: number;
  /** the kit to take (resource ids) */
  materials: Material[];
  /** what the report records */
  measures: Measure[];
};

const yesNo = (yes: T, no: T, unsure?: T) => [{ v: "yes", label: yes }, { v: "no", label: no }, ...(unsure ? [{ v: "unsure", label: unsure }] : [])];
const SI: T = { es: "Sí", en: "Yes" };
const NO: T = { es: "No", en: "No" };
const UNSURE: T = { es: "No está claro", en: "Unclear" };
const WATER: Measure = {
  key: "water",
  label: { es: "Agua en el punto", en: "Water at the spot" },
  kind: "choice",
  choices: [
    { v: "open", label: { es: "Agua abierta", en: "Open water" } },
    { v: "veg", label: { es: "Agua bajo plantas", en: "Water under plants" } },
    { v: "dry", label: { es: "Seco", en: "Dry" } },
  ],
};

export const TEMPLATES: Record<JobType, JobTemplate> = {
  ground_check: {
    name: { es: "Revisión en el terreno", en: "Ground check" },
    scope: [
      { es: "¿Hay un canal o zanja nueva? Anote el ancho aproximado.", en: "Is there a new canal or ditch? Note its rough width." },
      { es: "¿Sale agua del humedal por ahí?", en: "Is water leaving the wetland there?" },
      { es: "Fotos desde tres puntos, con la ubicación.", en: "Photos from three points, with the location." },
      { es: "Solo lo que se ve: no nombre a nadie.", en: "Only what you see: don't name anyone." },
    ],
    certs: ["boat"],
    access: "boat",
    onSiteH: 1.5,
    materials: [
      { id: "gps", qty: 1 },
      { id: "lifejacket", qty: 2 },
    ],
    measures: [
      { key: "ditch", label: { es: "Canal o zanja nueva", en: "New canal or ditch" }, kind: "choice", choices: yesNo(SI, NO, UNSURE) },
      { key: "widthM", label: { es: "Ancho aproximado", en: "Rough width" }, kind: "number", unit: "m" },
      { key: "flowing", label: { es: "Sale agua", en: "Water leaving" }, kind: "choice", choices: yesNo(SI, NO, UNSURE) },
      WATER,
    ],
  },
  water_test: {
    name: { es: "Prueba de agua potable", en: "Drinking-water test" },
    scope: [
      { es: "Tome la muestra en el grifo o pozo que usa la familia.", en: "Sample the tap or well the family uses." },
      { es: "Mida el cloro libre y la turbidez ahí mismo.", en: "Measure free chlorine and turbidity on the spot." },
      { es: "Coliformes: muestra en la hielera, al laboratorio en 24 horas.", en: "Coliforms: sample in the cooler, to the lab within 24 hours." },
      { es: "Anote si llovió fuerte en las últimas 24 horas.", en: "Note whether it rained hard in the last 24 hours." },
    ],
    certs: ["sampling"],
    access: "road",
    onSiteH: 1,
    materials: [
      { id: "coliform", qty: 1 },
      { id: "chlorine", qty: 2 },
      { id: "bottle", qty: 2 },
      { id: "cooler", qty: 1 },
    ],
    measures: [
      { key: "chlorine", label: { es: "Cloro libre", en: "Free chlorine" }, kind: "number", unit: "mg/L" },
      { key: "turbidity", label: { es: "Turbidez", en: "Turbidity" }, kind: "number", unit: "NTU" },
      { key: "sent", label: { es: "Muestra enviada al laboratorio", en: "Sample sent to the lab" }, kind: "choice", choices: yesNo(SI, NO) },
      { key: "rain", label: { es: "Lluvia fuerte en 24 h", en: "Heavy rain in 24 h" }, kind: "choice", choices: yesNo(SI, NO) },
    ],
  },
  verify_report: {
    name: { es: "Verificar un reporte", en: "Verify a report" },
    scope: [
      { es: "¿Ve lo mismo que reportó el vecino?", en: "Do you see what the neighbour reported?" },
      { es: "¿Hay agua en el punto? Abierta, bajo plantas o seco.", en: "Is there water at the spot? Open, under plants or dry." },
      { es: "Una foto desde el mismo punto.", en: "One photo from the same spot." },
    ],
    certs: [],
    access: "foot",
    onSiteH: 0.75,
    materials: [{ id: "gps", qty: 1 }],
    measures: [{ key: "same", label: { es: "Coincide con el reporte", en: "Matches the report" }, kind: "choice", choices: yesNo(SI, NO, { es: "En parte", en: "Partly" }) }, WATER],
  },
  road_check: {
    name: { es: "Revisar un camino", en: "Road check" },
    scope: [
      { es: "¿Se puede pasar? En carro, en moto o a pie.", en: "Can you get through? By car, motorbike or on foot." },
      { es: "Marque dónde empieza y dónde termina el agua.", en: "Mark where the water starts and ends." },
      { es: "No cruce agua que corre.", en: "Don't cross moving water." },
    ],
    certs: [],
    access: "road",
    onSiteH: 0.75,
    materials: [],
    measures: [
      {
        key: "passable",
        label: { es: "Se puede pasar", en: "Passable" },
        kind: "choice",
        choices: [
          { v: "car", label: { es: "En carro", en: "By car" } },
          { v: "moto", label: { es: "Solo moto", en: "Motorbike only" } },
          { v: "foot", label: { es: "Solo a pie", en: "On foot only" } },
          { v: "none", label: { es: "No se puede", en: "Not at all" } },
        ],
      },
    ],
  },
  channel_clear: {
    name: { es: "Despejar un caño", en: "Clear a channel" },
    scope: [
      { es: "¿Qué bloquea el caño? Jacinto de agua, un árbol o sedimento.", en: "What blocks the channel? Water hyacinth, a tree or silt." },
      { es: "Despeje solo a mano o con motosierra: nada de maquinaria en el refugio.", en: "Clear by hand or chainsaw only: no machinery in the refuge." },
      { es: "Foto antes y después.", en: "A photo before and after." },
    ],
    certs: ["boat", "chainsaw"],
    access: "boat",
    onSiteH: 3,
    materials: [{ id: "lifejacket", qty: 2 }],
    measures: [
      {
        key: "blocker",
        label: { es: "Qué lo bloquea", en: "What blocks it" },
        kind: "choice",
        choices: [
          { v: "hyacinth", label: { es: "Jacinto de agua", en: "Water hyacinth" } },
          { v: "tree", label: { es: "Árbol caído", en: "Fallen tree" } },
          { v: "silt", label: { es: "Sedimento", en: "Silt" } },
        ],
      },
      { key: "cleared", label: { es: "Despejado", en: "Cleared" }, kind: "choice", choices: yesNo(SI, NO, { es: "En parte", en: "Partly" }) },
    ],
  },
  repair: {
    name: { es: "Reparación de la ASADA", en: "ASADA repair" },
    scope: [
      { es: "Ubique la fuga o el daño.", en: "Find the leak or the damage." },
      { es: "Cierre la válvula del sector y avise a las familias.", en: "Close the sector's valve and tell the families." },
      { es: "Anote los materiales usados.", en: "Note the materials used." },
    ],
    certs: ["plumbing"],
    access: "road",
    onSiteH: 2.5,
    materials: [],
    measures: [{ key: "fixed", label: { es: "Reparado", en: "Fixed" }, kind: "choice", choices: yesNo(SI, NO, { es: "Temporal", en: "Temporary" }) }],
  },
  other: {
    name: { es: "Otro trabajo", en: "Other job" },
    scope: [{ es: "Lo que pida la coordinación.", en: "What the office asks." }],
    certs: [],
    access: "road",
    onSiteH: 1,
    materials: [],
    measures: [],
  },
};
export const JOB_TYPES = Object.keys(TEMPLATES) as JobType[];

// what a resident's report becomes
export const REQUEST_KINDS = ["water_down", "channel_blocked", "road_flooded", "dead_fish", "new_ditch", "water_quality", "wildlife", "other"] as const;
export type RequestKind = (typeof REQUEST_KINDS)[number];
export const REQUEST_NAME: Record<RequestKind, T> = {
  water_down: { es: "El agua bajó mucho", en: "The water dropped a lot" },
  channel_blocked: { es: "Caño bloqueado", en: "Channel blocked" },
  road_flooded: { es: "Camino inundado", en: "Road flooded" },
  dead_fish: { es: "Peces muertos", en: "Dead fish" },
  new_ditch: { es: "Zanja o canal nuevo", en: "New ditch or canal" },
  water_quality: { es: "El agua de la casa se ve o sabe mal", en: "Tap water looks or tastes wrong" },
  wildlife: { es: "Animales en problemas", en: "Animals in trouble" },
  other: { es: "Otra cosa", en: "Something else" },
};
export const REQUEST_JOB: Record<RequestKind, { type: JobType; priority: Priority; access?: Access }> = {
  water_down: { type: "verify_report", priority: "normal" },
  channel_blocked: { type: "channel_clear", priority: "normal" },
  road_flooded: { type: "road_check", priority: "high" },
  dead_fish: { type: "verify_report", priority: "high", access: "boat" },
  new_ditch: { type: "ground_check", priority: "high" },
  water_quality: { type: "water_test", priority: "urgent" },
  wildlife: { type: "verify_report", priority: "normal" },
  other: { type: "verify_report", priority: "low" },
};

// ------------------------------------------------------------------------------------------- the trip and its cost

/** km/h, and litres of fuel per km, for each way of getting there (demo values the office can change) */
export const SPEED_KMH: Record<Access, number> = { boat: 18, road: 35, foot: 4 };
export const FUEL_L_PER_KM: Record<Access, number> = { boat: 0.6, road: 0.12, foot: 0 };
/** channels and roads wind: a straight line is shorter than the trip */
const WIND: Record<Access, number> = { boat: 1.4, road: 1.3, foot: 1.1 };

export const kmBetween = (a: LonLat, b: LonLat) => Math.hypot((a[0] - b[0]) * 111.32 * Math.cos((a[1] * Math.PI) / 180), (a[1] - b[1]) * 110.57);
/** there and back, along the way's usual winding */
export const tripKm = (from: LonLat, to: LonLat, access: Access) => Math.round(kmBetween(from, to) * WIND[access] * 2 * 10) / 10;
export const tripHours = (km: number, access: Access) => km / SPEED_KMH[access];

export type Rates = { crewPerHour: number; fuelPerL: number; currency: string };
export const DEFAULT_RATES: Rates = { crewPerHour: 3800, fuelPerL: 720, currency: "CRC" };

export type ResourceLite = { id: string; kind: string; name: string; specs?: { unitCost?: number } };
export type EstimateLine = { label: T; qty: number; unit: string; amount: number };
export type Estimate = { travelH: number; onSiteH: number; people: number; crewHours: number; fuelL: number; lines: EstimateLine[]; total: number; currency: string };

export function estimate(
  job: { access: Access; travelKm: number; durationH: number; people: number; materials: Material[] },
  resources: ResourceLite[],
  rates: Rates,
): Estimate {
  const travelH = round1(tripHours(job.travelKm, job.access));
  const crewHours = round1((travelH + job.durationH) * job.people);
  const fuelL = round1(job.travelKm * FUEL_L_PER_KM[job.access]);
  const lines: EstimateLine[] = [
    { label: { es: "Horas de personal", en: "Crew hours" }, qty: crewHours, unit: "h", amount: Math.round(crewHours * rates.crewPerHour) },
  ];
  if (fuelL > 0) lines.push({ label: { es: "Combustible", en: "Fuel" }, qty: fuelL, unit: "L", amount: Math.round(fuelL * rates.fuelPerL) });
  for (const m of job.materials) {
    const r = resources.find((x) => x.id === m.id);
    const cost = r?.specs?.unitCost ?? 0;
    if (r && cost > 0 && m.qty > 0) lines.push({ label: { es: r.name, en: r.name }, qty: m.qty, unit: "u", amount: Math.round(cost * m.qty) });
  }
  return { travelH, onSiteH: job.durationH, people: job.people, crewHours, fuelL, lines, total: lines.reduce((s, l) => s + l.amount, 0), currency: rates.currency };
}
const round1 = (x: number) => Math.round(x * 10) / 10;

export function money(n: number, currency = "CRC") {
  return currency === "CRC" ? `₡${Math.round(n).toLocaleString("es-CR")}` : `${Math.round(n).toLocaleString()} ${currency}`;
}

// ------------------------------------------------------------------------------------------- who should go

export type CrewLite = {
  id: string;
  name: string;
  certs: Cert[];
  base: LonLat;
  shiftStart: number;
  shiftEnd: number;
  /** weekdays they work, 0 = Sunday */
  days: number[];
  status: CrewStatus;
  active: boolean;
};
export type JobLite = {
  id: string;
  type: JobType;
  at: LonLat;
  access: Access;
  priority: Priority;
  status: Stage;
  durationH: number;
  crewId: string | null;
  date: string | null;
  startHour: number | null;
  boatId: string | null;
  createdAt: string;
};
export type Suggestion = { crewId: string; score: number; reasons: T[]; missing: Cert[] };

const weekday = (iso: string) => new Date(`${iso}T12:00:00`).getDay();

/** Everyone who could do the job, best first, each with the reasons. People missing a skill the job needs come last. */
export function suggestCrew(job: Pick<JobLite, "type" | "at" | "access">, crews: CrewLite[], load: Record<string, number>, date?: string): Suggestion[] {
  const need = TEMPLATES[job.type].certs.concat(job.access === "boat" && !TEMPLATES[job.type].certs.includes("boat") ? ["boat"] : []);
  return crews
    .filter((c) => c.active)
    .map((c) => {
      const missing = need.filter((n) => !c.certs.includes(n));
      const km = kmBetween(c.base, job.at);
      const jobs = load[c.id] ?? 0;
      const works = date ? c.days.includes(weekday(date)) : c.status !== "off";
      const reasons: T[] = [];
      for (const n of need) if (c.certs.includes(n)) reasons.push({ es: `Tiene ${CERT_NAME[n].es.toLowerCase()}`, en: `Has ${CERT_NAME[n].en.toLowerCase()}` });
      reasons.push({ es: `${km.toFixed(1)} km de su base`, en: `${km.toFixed(1)} km from base` });
      reasons.push(jobs ? { es: `${jobs} trabajo${jobs > 1 ? "s" : ""} esta semana`, en: `${jobs} job${jobs > 1 ? "s" : ""} this week` } : { es: "Sin trabajos esta semana", en: "No jobs this week" });
      if (!works) reasons.push(date ? { es: "No trabaja ese día", en: "Doesn't work that day" } : { es: "Libre hoy", en: "Off today" });
      const score = 100 - missing.length * 60 - km * 2 - jobs * 6 - (works ? 0 : 40);
      return { crewId: c.id, score: Math.round(score), reasons, missing };
    })
    .sort((a, b) => b.score - a.score);
}

// ------------------------------------------------------------------------------------------- planning the week

export type DayWeather = { date: string; code: number; popMax: number; windMax: number; tMax: number; rainMm: number };
/** what the radar says about getting a boat there, worked out in the browser from this pass's water map */
export type AccessFact = { boatOk: boolean; waterKm: number | null };
export type BoatLite = { id: string; name: string; ok: boolean };
export type PlanItem = { jobId: string; crewId: string; date: string; startHour: number; boatId: string | null; order: number; why: T[] };
export type PlanResult = { items: PlanItem[]; held: { jobId: string; why: T }[]; notes: { date: string | null; text: T }[] };

export const BOAT_WIND_MAX = 30; // km/h: above this, small boats stay in
export const HOT_DAY = 34; // °C: start at 6 and finish before the worst heat

export function weatherBlocks(access: Access, w: DayWeather | undefined): T | null {
  if (!w) return null;
  if (w.code >= 95) return { es: "Tormenta eléctrica prevista", en: "Thunderstorms forecast" };
  if (access === "boat" && w.windMax > BOAT_WIND_MAX) return { es: `Viento de ${Math.round(w.windMax)} km/h: las lanchas no salen`, en: `Wind ${Math.round(w.windMax)} km/h: boats stay in` };
  return null;
}

/**
 * The week, worked out the way a coordinator would: urgent first; boat jobs early when the lagoon is dropping
 * (access is closing); nothing by boat where this pass's water map shows no water nearby, or on a windy or stormy
 * day; only people with the right skills, on their working days, inside their shift; one boat per crew a day, and
 * only boats that work. Within a day, the nearest job next. It suggests; the coordinator approves.
 */
export function planWeek(input: {
  jobs: JobLite[];
  crews: CrewLite[];
  boats: BoatLite[];
  weather: DayWeather[];
  access: Record<string, AccessFact>;
  today: string;
  days?: number;
  /** the lagoon has been dropping (from the pass trend): boat access is closing */
  dropping: boolean;
  /** the hour now in Costa Rica: nothing new starts today before it */
  nowHour?: number;
}): PlanResult {
  const days = Array.from({ length: input.days ?? 7 }, (_, k) => addDays(input.today, k));
  const W = new Map(input.weather.map((w) => [w.date, w]));
  const crews = input.crews.filter((c) => c.active);
  const okBoats = input.boats.filter((b) => b.ok);
  const notes: PlanResult["notes"] = [];
  for (const d of days) {
    const w = W.get(d);
    if (!w) continue;
    const b = weatherBlocks("boat", w);
    if (b) notes.push({ date: d, text: b });
    if (w.tMax >= HOT_DAY) notes.push({ date: d, text: { es: `${Math.round(w.tMax)} °C: se empieza a las 6`, en: `${Math.round(w.tMax)} °C: start at 6` } });
  }
  if (input.dropping) notes.push({ date: null, text: { es: "La laguna viene bajando: los trabajos en lancha van primero, antes de que se cierre el paso.", en: "The lagoon has been dropping: boat jobs go first, before access closes." } });
  if (input.boats.length > okBoats.length)
    notes.push({ date: null, text: { es: `${okBoats.length} de ${input.boats.length} lanchas funcionan: un solo equipo por lancha al día.`, en: `${okBoats.length} of ${input.boats.length} boats are working: one crew per boat a day.` } });

  // hours used, per crew per day; boats taken, per day; where each crew ends up
  const used = new Map<string, number>();
  const boatTaken = new Map<string, string>(); // `${day}|${boatId}` -> crewId
  const crewBoat = new Map<string, string>(); // `${day}|${crewId}` -> boatId
  const items: PlanItem[] = [];
  const held: PlanResult["held"] = [];
  const load: Record<string, number> = {};

  // when a crew's day can start: their shift (6 on a hot day), and today not before now
  const dayStart = (c: CrewLite, d: string) => {
    const w = W.get(d);
    const start = w && w.tMax >= HOT_DAY ? Math.min(6, c.shiftStart) : c.shiftStart;
    return d === input.today && input.nowHour !== undefined ? Math.max(start, Math.ceil(input.nowHour * 2) / 2) : start;
  };
  // jobs already under way stay as they are, and take their hours
  const busy = new Map<string, number>();
  for (const j of input.jobs)
    if (j.status === "in_progress" && j.crewId && j.date) {
      const k = `${j.date}|${j.crewId}`;
      busy.set(k, (busy.get(k) ?? 0) + j.durationH);
      load[j.crewId] = (load[j.crewId] ?? 0) + 1;
    }

  const todo = input.jobs
    .filter((j) => j.status === "open" || j.status === "offered" || j.status === "scheduled")
    .sort((a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] || (input.dropping ? Number(b.access === "boat") - Number(a.access === "boat") : 0) || a.createdAt.localeCompare(b.createdAt));

  for (const j of todo) {
    if (j.access === "boat" && input.access[j.id] && !input.access[j.id].boatOk) {
      const km = input.access[j.id].waterKm;
      held.push({
        jobId: j.id,
        why: {
          es: `El último paso del radar no ve agua cerca${km !== null ? ` (la más cercana a ${km.toFixed(1)} km)` : ""}: la lancha no llega. Mándelo por camino o a pie, o espere a que suba el agua.`,
          en: `The latest radar pass sees no water nearby${km !== null ? ` (the nearest is ${km.toFixed(1)} km away)` : ""}: a boat can't get there. Send it by road or on foot, or wait for the water to rise.`,
        },
      });
      continue;
    }
    let placed: PlanItem | null = null;
    for (const d of days) {
      const w = W.get(d);
      if (weatherBlocks(j.access, w)) continue;
      const ranked = suggestCrew(j, crews, load, d).filter((s) => !s.missing.length);
      // keep the person already chosen when they still can
      if (j.crewId) ranked.sort((a, b) => Number(b.crewId === j.crewId) - Number(a.crewId === j.crewId));
      for (const s of ranked) {
        const c = crews.find((x) => x.id === s.crewId)!;
        if (!c.days.includes(weekday(d))) continue;
        const k = `${d}|${c.id}`;
        const start = dayStart(c, d) + (busy.get(k) ?? 0);
        const cap = c.shiftEnd - start;
        const hours = j.durationH + tripHours(tripKm(c.base, j.at, j.access), j.access);
        if ((used.get(k) ?? 0) + hours > cap + 0.01) continue;
        let boatId: string | null = null;
        if (j.access === "boat") {
          boatId = crewBoat.get(k) ?? okBoats.find((b) => !boatTaken.has(`${d}|${b.id}`))?.id ?? null;
          if (!boatId) continue;
        }
        const why: T[] = [s.reasons[0]];
        if (w) why.push(w.rainMm >= 10 ? { es: `Lluvia fuerte probable (${Math.round(w.rainMm)} mm)`, en: `Heavy rain likely (${Math.round(w.rainMm)} mm)` } : { es: "El tiempo lo permite", en: "Weather allows it" });
        if (j.access === "boat" && input.dropping) why.push({ es: "Antes de que baje más el agua", en: "Before the water drops further" });
        placed = { jobId: j.id, crewId: c.id, date: d, startHour: start + (used.get(k) ?? 0), boatId, order: 0, why };
        used.set(k, (used.get(k) ?? 0) + hours);
        if (boatId) {
          boatTaken.set(`${d}|${boatId}`, c.id);
          crewBoat.set(k, boatId);
        }
        load[c.id] = (load[c.id] ?? 0) + 1;
        break;
      }
      if (placed) break;
    }
    if (placed) items.push(placed);
    else
      held.push({
        jobId: j.id,
        why: { es: "No cabe esta semana: nadie con esa habilidad tiene horas libres en un día con buen tiempo.", en: "Doesn't fit this week: nobody with the skills has hours free on a day the weather allows." },
      });
  }

  // within each crew's day: nearest next, from base, and the start hours follow that order
  const byDay = new Map<string, PlanItem[]>();
  for (const it of items) byDay.set(`${it.date}|${it.crewId}`, [...(byDay.get(`${it.date}|${it.crewId}`) ?? []), it]);
  for (const [k, list] of byDay) {
    const c = crews.find((x) => x.id === k.split("|")[1])!;
    let here = c.base;
    let hour = dayStart(c, k.split("|")[0]) + (busy.get(k) ?? 0);
    const left = [...list];
    let n = 0;
    while (left.length) {
      left.sort((a, b) => kmBetween(here, jobAt(input.jobs, a.jobId)) - kmBetween(here, jobAt(input.jobs, b.jobId)));
      const it = left.shift()!;
      const j = input.jobs.find((x) => x.id === it.jobId)!;
      it.order = n++;
      it.startHour = Math.round(hour * 4) / 4;
      hour += j.durationH + tripHours(tripKm(c.base, j.at, j.access), j.access);
      here = j.at;
    }
  }
  return { items, held, notes };
}
const jobAt = (jobs: JobLite[], id: string) => jobs.find((j) => j.id === id)!.at;

export function addDays(iso: string, n: number) {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
/** today in Costa Rica */
export const todayCR = () => new Date(Date.now() - 6 * 3600_000).toISOString().slice(0, 10);
export const hourLabel = (h: number) => `${Math.floor(h)}:${String(Math.round((h % 1) * 60)).padStart(2, "0")}`;

// ------------------------------------------------------------------------------------------- drinking-water limits

/**
 * Costa Rica's drinking-water rule (Reglamento para la Calidad del Agua Potable, Decreto 38924-S, level N1):
 * turbidity: alert 1.0, maximum 5.0 NTU; free residual chlorine: 0.3 to 0.6 mg/L (measured in the network);
 * E. coli and faecal coliforms: not detectable. Checked against FAOLEX extracts of the decree; the office should
 * confirm against the consolidated text (Decreto 41499-S amends it) before using a verdict officially.
 */
export type Limit = { key: string; name: T; unit: string; min?: number; max?: number; alert?: number; zero?: boolean };
export const LIMITS: Limit[] = [
  { key: "ecoli", name: { es: "E. coli", en: "E. coli" }, unit: "NMP/100 mL", zero: true },
  { key: "fecal", name: { es: "Coliformes fecales", en: "Faecal coliforms" }, unit: "NMP/100 mL", zero: true },
  { key: "turbidity", name: { es: "Turbidez", en: "Turbidity" }, unit: "NTU", alert: 1, max: 5 },
  { key: "chlorine", name: { es: "Cloro residual libre", en: "Free residual chlorine" }, unit: "mg/L", min: 0.3, max: 0.6 },
];
export const LIMITS_SOURCE: T = {
  es: "Límites del Reglamento para la Calidad del Agua Potable (Decreto 38924-S, nivel N1). Confírmelos con el texto vigente antes de un uso oficial.",
  en: "Limits from Costa Rica's drinking-water rule (Decreto 38924-S, level N1). Confirm them against the current text before official use.",
};
export type ParamCheck = "ok" | "alert" | "fails" | "unknown";
export function checkParam(key: string, value: number | null): ParamCheck {
  const l = LIMITS.find((x) => x.key === key);
  if (!l || value === null || !Number.isFinite(value)) return "unknown";
  if (l.zero) return value > 0 ? "fails" : "ok";
  if (l.min !== undefined && value < l.min) return "fails";
  if (l.max !== undefined && value > l.max) return l.key === "chlorine" && value <= 0.8 ? "alert" : "fails";
  if (l.alert !== undefined && value > l.alert) return "alert";
  return "ok";
}
/** meets: every regulated value present is within its limit and the microbiology was tested; fails: any value out */
export function waterVerdict(params: { key: string; value: number | null }[]): "meets" | "fails" | "incomplete" {
  const checks = params.map((p) => checkParam(p.key, p.value));
  if (checks.includes("fails")) return "fails";
  const micro = params.some((p) => (p.key === "ecoli" || p.key === "fecal") && p.value !== null);
  return micro && checks.some((c) => c === "ok") ? "meets" : "incomplete";
}
