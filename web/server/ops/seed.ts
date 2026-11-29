// Demo data for the field office. The people are invented and every name says "(demo)". The places are real:
// the villages around the refuge (OpenStreetMap), the drinking-water risk places from Town Lens's own risk map
// (public/data/water-risk.geojson, ids "wr-<n>"), and the two labelled example drainage flags (PD-01, PD-02).
// Dates are relative to the day it's seeded, so the board always shows this week.
import type { Db } from "./db.js";
import { DEFAULT_RATES, estimate, TEMPLATES, tripKm, type Access, type JobType, type LonLat, type Priority, type Stage } from "../../src/ops/model.js";

const BASES: Record<string, { name: string; at: LonLat }> = {
  puesto: { name: "Puesto del refugio, Caño Negro", at: [-84.7914, 10.8848] },
  asada: { name: "ASADA, Caño Negro", at: [-84.7865, 10.8923] },
  sanantonio: { name: "San Antonio", at: [-84.7791, 10.904] },
  loschiles: { name: "Oficina, Los Chiles", at: [-84.7153, 11.0335] },
};

export const DEMO_IDS = { coordinator: "u-ana", crew: "u-karla", resident: "u-rosa" } as const;

const USERS = [
  { id: "u-ana", name: "Ana Quesada (demo)", role: "coordinator", org: "Oficina de campo del refugio", community: "Caño Negro" },
  { id: "u-luis", name: "Luis Arias (demo)", role: "crew", org: "Guardaparques", community: "Caño Negro" },
  { id: "u-karla", name: "Karla Vargas (demo)", role: "crew", org: "Guardaparques", community: "Caño Negro" },
  { id: "u-diego", name: "Diego Rojas (demo)", role: "crew", org: "ASADA Caño Negro", community: "Caño Negro" },
  { id: "u-jorge", name: "Jorge Mena (demo)", role: "crew", org: "Brigada voluntaria", community: "San Antonio" },
  { id: "u-sofia", name: "Sofía Campos (demo)", role: "crew", org: "Técnica de campo", community: "Los Chiles" },
  { id: "u-rosa", name: "Rosa Alvarado (demo)", role: "resident", org: "", community: "Caño Negro" },
  { id: "u-mario", name: "Mario Jiménez (demo)", role: "resident", org: "", community: "San Antonio" },
  { id: "u-elena", name: "Elena Castro (demo)", role: "resident", org: "", community: "Playuelas" },
  { id: "u-pedro", name: "Pedro Méndez (demo)", role: "resident", org: "Pescadores de Islas Cubas", community: "Islas Cubas" },
  { id: "u-union", name: "Comité de agua de Unión (demo)", role: "resident", org: "Comité de agua", community: "Unión" },
] as const;

const CREW = [
  { id: "u-luis", title: "Guardaparques", base: "puesto", certs: ["boat", "first_aid"], start: 7, end: 15, days: [1, 2, 3, 4, 5] },
  { id: "u-karla", title: "Guardaparques", base: "puesto", certs: ["boat", "sampling", "drone"], start: 7, end: 15, days: [0, 2, 3, 4, 5, 6] },
  { id: "u-diego", title: "Fontanero", base: "asada", certs: ["sampling", "plumbing"], start: 6, end: 14, days: [1, 2, 3, 4, 5, 6] },
  { id: "u-jorge", title: "Brigadista", base: "sanantonio", certs: ["boat", "first_aid", "chainsaw"], start: 7, end: 13, days: [0, 3, 6] },
  { id: "u-sofia", title: "Técnica de campo", base: "loschiles", certs: ["sampling", "boat"], start: 8, end: 16, days: [1, 2, 3, 4] },
] as const;

const RESOURCES = [
  { id: "boat-garza", kind: "boat", name: "Lancha Garza", unit: "u", qty: 1, min: 0, status: "ok", notes: "40 hp, 6 personas", specs: { seats: 6, hp: 40 } },
  { id: "boat-martin", kind: "boat", name: "Lancha Martín Pescador", unit: "u", qty: 1, min: 0, status: "maintenance", notes: "Motor en el taller", specs: { seats: 4, hp: 25 } },
  { id: "truck", kind: "vehicle", name: "Pick-up 4x4", unit: "u", qty: 1, min: 0, status: "ok", notes: "", specs: {} },
  { id: "moto", kind: "vehicle", name: "Moto", unit: "u", qty: 1, min: 0, status: "ok", notes: "", specs: {} },
  { id: "gps", kind: "kit", name: "GPS de mano", unit: "u", qty: 2, min: 1, status: "ok", notes: "", specs: {} },
  { id: "cooler", kind: "kit", name: "Hielera para muestras", unit: "u", qty: 2, min: 1, status: "ok", notes: "", specs: {} },
  { id: "turbidity", kind: "kit", name: "Tubo de turbidez", unit: "u", qty: 2, min: 1, status: "ok", notes: "", specs: {} },
  { id: "drone", kind: "kit", name: "Dron", unit: "u", qty: 1, min: 0, status: "ok", notes: "", specs: {} },
  { id: "lifejacket", kind: "safety", name: "Chalecos salvavidas", unit: "u", qty: 8, min: 6, status: "ok", notes: "", specs: {} },
  { id: "coliform", kind: "consumable", name: "Kit de coliformes (24 h)", unit: "u", qty: 3, min: 4, status: "ok", notes: "", specs: { unitCost: 6500 } },
  { id: "chlorine", kind: "consumable", name: "Tiras de cloro libre", unit: "u", qty: 36, min: 20, status: "ok", notes: "", specs: { unitCost: 400 } },
  { id: "bottle", kind: "consumable", name: "Botellas de muestra 250 mL", unit: "u", qty: 14, min: 12, status: "ok", notes: "", specs: { unitCost: 300 } },
  { id: "fuel", kind: "consumable", name: "Combustible", unit: "L", qty: 55, min: 40, status: "ok", notes: "", specs: {} },
] as const;

type ReqSeed = { id: string; user: string; kind: string; text: string; at: LonLat; place: string; status: string; daysAgo: number; hoursAgo?: number; answer?: string };
const REQUESTS: ReqSeed[] = [
  { id: "r-1", user: "u-rosa", kind: "water_quality", text: "El agua del tubo salió café después del aguacero de anoche.", at: [-84.78598, 10.8941], place: "Caño Negro, norte del pueblo", status: "job", daysAgo: 1 },
  { id: "r-2", user: "u-mario", kind: "new_ditch", text: "Vi una máquina abriendo una zanja al lado del potrero, hacia el río Frío.", at: [-84.7712, 10.9071], place: "San Antonio, potreros al este", status: "job", daysAgo: 0, hoursAgo: 5 },
  { id: "r-3", user: "u-pedro", kind: "channel_blocked", text: "El caño hacia Islas Cubas está tapado de lirio. Las lanchas no pasan.", at: [-84.7962, 10.8815], place: "Caño hacia Islas Cubas", status: "job", daysAgo: 3 },
  { id: "r-4", user: "u-elena", kind: "road_flooded", text: "El camino a Playuelas tiene agua en la curva antes del puente.", at: [-84.752, 10.9508], place: "Camino a Playuelas", status: "job", daysAgo: 2 },
  { id: "r-5", user: "u-union", kind: "water_quality", text: "Queremos que revisen el pozo comunal: sembraron piña muy cerca.", at: [-84.7143, 10.82959], place: "Unión, pozo comunal", status: "job", daysAgo: 4 },
  { id: "r-6", user: "u-rosa", kind: "water_down", text: "La laguna frente al muelle está más baja que nunca para noviembre.", at: [-84.788, 10.889], place: "Muelle de Caño Negro", status: "closed", daysAgo: 7, answer: "Un guardaparques lo revisó: está seco frente al muelle, igual que en el radar. Quedó en el informe para SINAC." },
  { id: "r-7", user: "u-mario", kind: "dead_fish", text: "Hay peces muertos en la orilla del río Frío, cerca del puente.", at: [-84.7801, 10.9004], place: "Río Frío, cerca del puente", status: "job", daysAgo: 0, hoursAgo: 2 },
];

type JobSeed = {
  code: string;
  type: JobType;
  status: Stage;
  priority: Priority;
  place: string;
  at: LonLat;
  access?: Access;
  summary: string;
  source: string;
  sourceRef?: string;
  request?: string;
  crew?: string;
  helper?: string;
  boat?: string;
  day?: number;
  start?: number;
  report?: Record<string, unknown>;
  auto?: Record<string, unknown>;
  createdDaysAgo: number;
};
const JOBS: JobSeed[] = [
  { code: "J-0001", type: "verify_report", status: "verified", priority: "normal", place: "Muelle de Caño Negro", at: [-84.788, 10.889], summary: "Vecina reporta la laguna más baja que nunca frente al muelle.", source: "request", request: "r-6", crew: "u-luis", day: -5, start: 8, createdDaysAgo: 7, report: { outcome: "confirmed", measures: { same: "yes", water: "dry" }, radar: "dry", note: "Seco hasta unos 300 m del muelle. Foto desde el muelle." } },
  { code: "J-0002", type: "water_test", status: "scheduled", priority: "high", place: "Unión, pozo comunal", at: [-84.7143, 10.82959], summary: "El comité pide revisar el pozo: piña sembrada cerca. El mapa de riesgo ya lo marcaba alto (18 % de cultivos en 1 km).", source: "request", request: "r-5", sourceRef: "wr-11", crew: "u-diego", day: 1, start: 6, createdDaysAgo: 4 },
  { code: "J-0003", type: "water_test", status: "in_progress", priority: "urgent", place: "Caño Negro, norte del pueblo", at: [-84.78598, 10.8941], summary: "Agua café en el tubo después de la lluvia. La casa está en zona que se inunda (mapa de riesgo: alto).", source: "request", request: "r-1", sourceRef: "wr-62", crew: "u-karla", day: 0, start: 7, createdDaysAgo: 1 },
  { code: "J-0004", type: "channel_clear", status: "offered", priority: "normal", place: "Caño hacia Islas Cubas", at: [-84.7962, 10.8815], summary: "Lirio de agua tapa el caño; los pescadores no pasan.", source: "request", request: "r-3", crew: "u-jorge", boat: "boat-garza", day: 3, start: 7, createdDaysAgo: 3 },
  { code: "J-0005", type: "road_check", status: "done", priority: "high", place: "Camino a Playuelas", at: [-84.752, 10.9508], summary: "Agua en la curva antes del puente.", source: "request", request: "r-4", crew: "u-luis", day: -1, start: 9, createdDaysAgo: 2, report: { outcome: "confirmed", measures: { passable: "moto" }, note: "30 m con agua de unos 20 cm. Pasa moto con cuidado; carro no." } },
  { code: "J-0006", type: "ground_check", status: "open", priority: "high", place: "PD-01, este del refugio", at: [-84.7262, 10.9148], summary: "Posible drenaje (ejemplo): 41 ha secas en 4 pasos seguidos donde suele haber agua.", source: "flag", sourceRef: "PD-01", createdDaysAgo: 3 },
  { code: "J-0007", type: "ground_check", status: "offered", priority: "high", place: "PD-02, suroeste del refugio", at: [-84.8128, 10.8362], summary: "Posible drenaje (ejemplo): 23 ha secas en 3 pasos seguidos donde suele haber agua.", source: "flag", sourceRef: "PD-02", crew: "u-karla", boat: "boat-garza", day: 2, start: 7, createdDaysAgo: 3 },
  { code: "J-0008", type: "ground_check", status: "draft", priority: "high", place: "San Antonio, potreros al este", at: [-84.7712, 10.9071], summary: "Vecino vio una máquina abriendo una zanja hacia el río Frío.", source: "request", request: "r-2", createdDaysAgo: 0, auto: { by: "rules", from: "r-2" } },
  { code: "J-0009", type: "verify_report", status: "draft", priority: "high", place: "Río Frío, cerca del puente", at: [-84.7801, 10.9004], access: "boat", summary: "Peces muertos en la orilla. Ver si hay olor, color o espuma, y cuántos.", source: "request", request: "r-7", createdDaysAgo: 0, auto: { by: "rules", from: "r-7" } },
  { code: "J-0010", type: "water_test", status: "open", priority: "high", place: "Playuelitas de Sabogal", at: [-84.69793, 10.91018], summary: "Mapa de riesgo: alto (5,5 % de cultivos en 1 km). Nunca se ha probado.", source: "water_risk", sourceRef: "wr-7", createdDaysAgo: 5 },
  { code: "J-0011", type: "water_test", status: "scheduled", priority: "high", place: "Caño Negro, casa al oeste", at: [-84.79679, 10.88305], summary: "Mapa de riesgo: alto (se inunda y está a 3 m sobre la laguna).", source: "water_risk", sourceRef: "wr-233", crew: "u-diego", day: 2, start: 6, createdDaysAgo: 5 },
  { code: "J-0012", type: "water_test", status: "draft", priority: "normal", place: "Centro de Visitantes Caño Negro", at: [-84.79138, 10.88477], summary: "Mapa de riesgo: medio (terreno bajo). Lo usan los turistas.", source: "water_risk", sourceRef: "wr-257", createdDaysAgo: 1, auto: { by: "rules", from: "water-risk" } },
  { code: "J-0013", type: "water_test", status: "open", priority: "normal", place: "Paraíso", at: [-84.79952, 10.87505], summary: "Mapa de riesgo: medio (terreno bajo, dentro del refugio).", source: "water_risk", sourceRef: "wr-15", createdDaysAgo: 5 },
  { code: "J-0014", type: "repair", status: "verified", priority: "urgent", place: "San Antonio, tubería principal", at: [-84.7795, 10.9032], summary: "Fuga en la tubería principal; 12 casas sin agua.", source: "manual", crew: "u-diego", day: -3, start: 6, createdDaysAgo: 4, report: { outcome: "confirmed", measures: { fixed: "yes" }, note: "Cambié 2 m de tubo de 2 pulgadas y una unión. Agua de vuelta a las 10:40." } },
  { code: "J-0015", type: "verify_report", status: "verified", priority: "normal", place: "Caño Sabogal", at: [-84.7795, 10.8935], summary: "Reporte: agua bajo las plantas en el caño, aunque se ve seco desde el camino.", source: "manual", crew: "u-karla", day: -6, start: 8, createdDaysAgo: 8, report: { outcome: "confirmed", measures: { same: "yes", water: "veg" }, radar: "veg", note: "Agua bajo el zacate, unos 15 cm. El radar también la vio." } },
  { code: "J-0016", type: "water_test", status: "done", priority: "normal", place: "Nueva Esperanza", at: [-84.82061, 10.8936], summary: "Mapa de riesgo: medio (4,7 % de cultivos en 1 km).", source: "water_risk", sourceRef: "wr-8", crew: "u-karla", day: -2, start: 8, createdDaysAgo: 6, report: { outcome: "needs_follow_up", measures: { chlorine: 0.1, turbidity: 3.2, sent: "yes", rain: "no" }, note: "Cloro casi en cero. Muestra de coliformes enviada." } },
  { code: "J-0017", type: "verify_report", status: "verified", priority: "low", place: "Laguna, orilla norte", at: [-84.7838, 10.8902], summary: "Pescador dice que todavía hay agua abierta en la orilla norte.", source: "manual", crew: "u-luis", day: -9, start: 8, createdDaysAgo: 10, report: { outcome: "confirmed", measures: { same: "yes", water: "open" }, radar: "open", note: "Agua abierta, unos 50 m de ancho." } },
  { code: "J-0018", type: "verify_report", status: "verified", priority: "low", place: "Caño Las Cuacas", at: [-84.8031, 10.8721], summary: "Vecino dice que el caño ya no tiene agua.", source: "manual", crew: "u-jorge", day: -11, start: 7, createdDaysAgo: 12, report: { outcome: "not_confirmed", measures: { same: "no", water: "veg" }, radar: "dry", note: "Hay agua bajo el lirio, aunque no se ve. El radar marcó seco: anotado como desacuerdo." } },
];

const STEPS: Record<Stage, string[]> = {
  draft: ["created"],
  open: ["created", "approved"],
  offered: ["created", "approved", "offered"],
  scheduled: ["created", "approved", "offered", "accepted"],
  in_progress: ["created", "approved", "offered", "accepted", "en_route"],
  done: ["created", "approved", "offered", "accepted", "en_route", "on_site", "done"],
  verified: ["created", "approved", "offered", "accepted", "en_route", "on_site", "done", "verified"],
  cancelled: ["created", "cancelled"],
};

export async function seed(d: Db) {
  const now = Date.now();
  const iso = (ms: number) => new Date(ms).toISOString();
  const today = new Date(now - 6 * 3600_000).toISOString().slice(0, 10); // Costa Rica
  const dayIso = (n: number) => {
    const x = new Date(`${today}T12:00:00Z`);
    x.setUTCDate(x.getUTCDate() + n);
    return x.toISOString().slice(0, 10);
  };

  for (const u of USERS)
    await d.query("insert into users (id, name, role, org, community, demo) values ($1, $2, $3, $4, $5, true)", [u.id, u.name, u.role, u.org, u.community]);
  for (const c of CREW) {
    const b = BASES[c.base];
    const status = c.id === "u-karla" ? "en_route" : (c.days as readonly number[]).includes(new Date(`${today}T12:00:00Z`).getUTCDay()) ? "available" : "off";
    await d.query("insert into crew (user_id, title, base, base_lon, base_lat, certs, shift_start, shift_end, days, status) values ($1, $2, $3, $4, $5, $6::jsonb, $7, $8, $9::jsonb, $10)", [
      c.id,
      c.title,
      b.name,
      b.at[0],
      b.at[1],
      JSON.stringify(c.certs),
      c.start,
      c.end,
      JSON.stringify(c.days),
      status,
    ]);
  }
  for (const r of RESOURCES)
    await d.query("insert into resources (id, kind, name, unit, qty, min_qty, status, notes, specs) values ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb)", [
      r.id,
      r.kind,
      r.name,
      r.unit,
      r.qty,
      r.min,
      r.status,
      r.notes,
      JSON.stringify(r.specs),
    ]);
  await d.query("insert into settings (key, value) values ('rates', $1::jsonb)", [JSON.stringify(DEFAULT_RATES)]);

  for (const r of REQUESTS)
    await d.query("insert into requests (id, user_id, kind, text, lon, lat, place, status, answer, created_at) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)", [
      r.id,
      r.user,
      r.kind,
      r.text,
      r.at[0],
      r.at[1],
      r.place,
      r.status,
      r.answer ?? "",
      iso(now - r.daysAgo * 86400_000 - (r.hoursAgo ?? 3) * 3600_000),
    ]);

  const resources = RESOURCES.map((r) => ({ id: r.id, kind: r.kind, name: r.name, specs: r.specs as { unitCost?: number } }));
  for (const [n, j] of JOBS.entries()) {
    const id = `job-${j.code.slice(2)}`;
    const t = TEMPLATES[j.type];
    const access = j.access ?? t.access;
    const crew = j.crew ? CREW.find((c) => c.id === j.crew) : null;
    const from = crew ? BASES[crew.base].at : BASES.puesto.at;
    const travelKm = tripKm(from, j.at, access);
    const est = estimate({ access, travelKm, durationH: t.onSiteH, people: access === "boat" ? 2 : 1, materials: t.materials }, resources, DEFAULT_RATES);
    const created = now - j.createdDaysAgo * 86400_000 - (n % 5) * 3600_000;
    await d.query(
      `insert into jobs (id, code, type, status, priority, place, lon, lat, access, summary, source, source_ref, request_id, crew_id, boat_id, date, start_hour,
        duration_h, travel_km, people, materials, estimate, report, auto, created_by, created_at, updated_at)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21::jsonb,$22::jsonb,$23::jsonb,$24::jsonb,$25,$26,$26)`,
      [
        id,
        j.code,
        j.type,
        j.status,
        j.priority,
        j.place,
        j.at[0],
        j.at[1],
        access,
        j.summary,
        j.source,
        j.sourceRef ?? null,
        j.request ?? null,
        j.crew ?? null,
        j.boat ?? (access === "boat" && j.crew ? "boat-garza" : null),
        j.day !== undefined ? dayIso(j.day) : null,
        j.start ?? null,
        t.onSiteH,
        travelKm,
        access === "boat" ? 2 : 1,
        JSON.stringify(t.materials),
        JSON.stringify(est),
        j.report ? JSON.stringify(j.report) : null,
        JSON.stringify(j.auto ?? {}),
        j.source === "request" || j.source === "manual" ? "u-ana" : null,
        iso(created),
      ],
    );
    if (j.request) await d.query("update requests set job_id = $1 where id = $2", [id, j.request]);
    // the job's history, spread between its creation and its day
    const steps = STEPS[j.status];
    const end = j.day !== undefined ? Math.min(now, Date.parse(`${dayIso(j.day)}T${String(Math.floor(j.start ?? 8) + 6).padStart(2, "0")}:00:00Z`)) : now - 3600_000;
    for (const [k, kind] of steps.entries()) {
      const at = created + ((Math.max(end, created + 3600_000) - created) * k) / Math.max(1, steps.length - (j.status === "verified" ? 0 : 1));
      const by = ["accepted", "en_route", "on_site", "done"].includes(kind) ? j.crew : kind === "created" && j.source !== "request" && j.source !== "manual" ? null : "u-ana";
      const data: Record<string, unknown> = {};
      if (kind === "offered" && j.crew) data.crewId = j.crew;
      if (kind === "created") data.source = j.source;
      if (kind === "done" && j.report) Object.assign(data, j.report);
      const note =
        kind === "created" && j.source === "flag"
          ? "Creado al llegar el paso del radar"
          : kind === "created" && j.source === "water_risk"
            ? "Creado desde el mapa de riesgo de agua potable"
            : kind === "created" && j.source === "request"
              ? "Borrador hecho del reporte de un vecino"
              : kind === "done"
                ? String(j.report?.note ?? "")
                : "";
      await d.query("insert into job_events (job_id, at, user_id, kind, note, data) values ($1, $2, $3, $4, $5, $6::jsonb)", [id, iso(Math.min(at, now - 60_000)), by ?? null, kind, note, JSON.stringify(data)]);
    }
  }

  // two lab results already on file: one read from a scanned sheet, one typed in from a field kit
  await d.query(
    "insert into water_tests (id, place_id, place, lon, lat, sampled_on, lab, params, verdict, source, created_by) values ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10,'u-ana')",
    [
      "wt-1",
      "wr-1",
      "Caño Negro, ASADA (tanque)",
      -84.78652,
      10.89231,
      dayIso(-12),
      "Laboratorio regional (demo)",
      JSON.stringify([
        { key: "ecoli", name: "E. coli", value: 0, unit: "NMP/100 mL" },
        { key: "turbidity", name: "Turbidez", value: 0.6, unit: "NTU" },
        { key: "chlorine", name: "Cloro residual libre", value: 0.45, unit: "mg/L" },
        { key: "ph", name: "pH", value: 7.2, unit: "" },
      ]),
      "meets",
      "scan",
    ],
  );
  await d.query(
    "insert into water_tests (id, place_id, place, lon, lat, sampled_on, lab, params, verdict, source, job_id, created_by) values ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10,$11,'u-karla')",
    [
      "wt-2",
      "wr-8",
      "Nueva Esperanza",
      -84.82061,
      10.8936,
      dayIso(-2),
      "Kit de campo",
      JSON.stringify([
        { key: "chlorine", name: "Cloro residual libre", value: 0.1, unit: "mg/L" },
        { key: "turbidity", name: "Turbidez", value: 3.2, unit: "NTU" },
      ]),
      "fails",
      "field",
      "job-0016",
    ],
  );
}
