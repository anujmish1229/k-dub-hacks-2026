// The field office's API: /api/ops/<route>. Framework-free, like server/ai.ts: the Vite dev server and the Vercel
// function both call handle().
//
// Roles (checked here, on every route, never only in the browser):
//   coordinator  the refuge office: sees and changes everything, manages people, approves estimates
//   crew         rangers, the ASADA's operator, brigades: see only jobs offered or assigned to them, report on them
//   resident     sends requests and follows their own; never sees anyone else's home or report
// Sessions are a random token in an HttpOnly cookie, looked up in the sessions table (no shared secret to set).
import { createHash, randomBytes } from "node:crypto";
import { db, type Db } from "./db.js";
import { DEMO_IDS } from "./seed.js";
import { draftRequest, readLabSheet, voiceNote } from "./gemini.js";
import { RateLimiter } from "../ratelimit.js";
import {
  DEFAULT_RATES,
  estimate,
  JOB_TYPES,
  REQUEST_JOB,
  REQUEST_KINDS,
  suggestCrew,
  TEMPLATES,
  tripKm,
  waterVerdict,
  type Access,
  type Cert,
  type CrewLite,
  type CrewStatus,
  type JobType,
  type LonLat,
  type Material,
  type Priority,
  type Rates,
  type Role,
  type Stage,
} from "../../src/ops/model.js";
import type { Board, Campo, Client, Crew, Job, JobDetail, JobEvent, Request, Resource, User, WaterTest } from "../../src/ops/types.js";

export const MAX_OPS_BODY = 4 * 1024 * 1024; // a shrunk photo, a one-minute voice note or a short PDF
export const COOKIE = "tl_ops";
const SESSION_DAYS = 7;

export type OpsOut = { status: number; json: unknown; cookie?: string };
type Req = { method: string; path: string; query: URLSearchParams; body: unknown; cookie: string | null; clientId: string; secure: boolean };
type Ctx = { d: Db; me: User | null; req: Req };

const aiLimiter = new RateLimiter(12, 60_000, 400, 3_600_000);

const ok = (json: unknown): OpsOut => ({ status: 200, json });
const err = (status: number, error: string): OpsOut => ({ status, json: { error } });
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
// eslint-disable-next-line no-control-regex -- stripping control characters is the point
const str = (v: unknown, max = 2000) => (typeof v === "string" ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim().slice(0, max) : "");
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const lonLat = (v: unknown): LonLat | null =>
  Array.isArray(v) && v.length === 2 && num(v[0]) !== null && num(v[1]) !== null && Math.abs(v[0]) <= 180 && Math.abs(v[1]) <= 90 ? [v[0], v[1]] : null;
const id = (p: string) => `${p}-${randomBytes(6).toString("hex")}`;
const hash = (s: string) => createHash("sha256").update(s).digest("hex");
const iso = (v: unknown) => (v instanceof Date ? v.toISOString() : typeof v === "string" ? new Date(v).toISOString() : null);

// ------------------------------------------------------------------------------------------- rows -> JSON

type Row = Record<string, unknown>;
const toUser = (r: Row): User => ({ id: String(r.id), name: String(r.name), role: r.role as Role, org: String(r.org ?? ""), community: String(r.community ?? ""), active: !!r.active, demo: !!r.demo });
const toJob = (r: Row): Job => ({
  id: String(r.id),
  code: String(r.code),
  type: r.type as JobType,
  status: r.status as Stage,
  priority: r.priority as Priority,
  place: String(r.place),
  at: [Number(r.lon), Number(r.lat)],
  access: r.access as Access,
  summary: String(r.summary ?? ""),
  scopeExtra: (r.scope_extra as string[]) ?? [],
  source: r.source as Job["source"],
  sourceRef: (r.source_ref as string) ?? null,
  requestId: (r.request_id as string) ?? null,
  crewId: (r.crew_id as string) ?? null,
  crewName: (r.crew_name as string) ?? null,
  helperId: (r.helper_id as string) ?? null,
  boatId: (r.boat_id as string) ?? null,
  date: (r.date as string) ?? null,
  startHour: r.start_hour === null || r.start_hour === undefined ? null : Number(r.start_hour),
  durationH: Number(r.duration_h),
  travelKm: Number(r.travel_km),
  people: Number(r.people),
  materials: (r.materials as Material[]) ?? [],
  estimate: (r.estimate as Job["estimate"]) ?? null,
  report: (r.report as Job["report"]) ?? null,
  auto: (r.auto as Job["auto"]) ?? {},
  createdBy: (r.created_by as string) ?? null,
  createdAt: iso(r.created_at)!,
  updatedAt: iso(r.updated_at)!,
});
const toCrew = (r: Row): Crew => ({
  ...toUser(r),
  title: String(r.title),
  base: String(r.base),
  baseAt: [Number(r.base_lon), Number(r.base_lat)],
  certs: (r.certs as Cert[]) ?? [],
  shiftStart: Number(r.shift_start),
  shiftEnd: Number(r.shift_end),
  days: (r.days as number[]) ?? [],
  status: r.status as CrewStatus,
  statusAt: iso(r.status_at)!,
  current: r.cur_id ? { id: String(r.cur_id), code: String(r.cur_code), place: String(r.cur_place) } : null,
});
const toResource = (r: Row): Resource => ({
  id: String(r.id),
  kind: r.kind as Resource["kind"],
  name: String(r.name),
  unit: String(r.unit),
  qty: Number(r.qty),
  minQty: Number(r.min_qty),
  status: r.status as Resource["status"],
  notes: String(r.notes ?? ""),
  specs: (r.specs as Resource["specs"]) ?? {},
});
const toRequest = (r: Row): Request => ({
  id: String(r.id),
  userId: (r.user_id as string) ?? null,
  userName: String(r.user_name ?? ""),
  community: String(r.community ?? ""),
  kind: String(r.kind),
  text: String(r.text ?? ""),
  at: r.lon === null || r.lon === undefined ? null : [Number(r.lon), Number(r.lat)],
  place: String(r.place ?? ""),
  photoId: (r.photo_id as string) ?? null,
  transcript: (r.transcript as string) ?? null,
  summary: (r.summary as Request["summary"]) ?? null,
  status: r.status as Request["status"],
  answer: String(r.answer ?? ""),
  jobId: (r.job_id as string) ?? null,
  jobCode: (r.job_code as string) ?? null,
  jobStatus: (r.job_status as Stage) ?? null,
  jobDate: (r.job_date as string) ?? null,
  createdAt: iso(r.created_at)!,
});
const toEvent = (r: Row): JobEvent => ({
  id: Number(r.id),
  jobId: String(r.job_id),
  jobCode: (r.job_code as string) ?? undefined,
  at: iso(r.at)!,
  userId: (r.user_id as string) ?? null,
  userName: (r.user_name as string) ?? null,
  kind: String(r.kind),
  note: String(r.note ?? ""),
  data: (r.data as Record<string, unknown>) ?? {},
});
const toTest = (r: Row): WaterTest => ({
  id: String(r.id),
  placeId: (r.place_id as string) ?? null,
  place: String(r.place),
  at: r.lon === null || r.lon === undefined ? null : [Number(r.lon), Number(r.lat)],
  sampledOn: String(r.sampled_on),
  lab: String(r.lab ?? ""),
  params: (r.params as WaterTest["params"]) ?? [],
  verdict: r.verdict as WaterTest["verdict"],
  source: r.source as WaterTest["source"],
  documentId: (r.document_id as string) ?? null,
  jobId: (r.job_id as string) ?? null,
  createdAt: iso(r.created_at)!,
});

const JOB_SELECT = "select j.*, u.name as crew_name from jobs j left join users u on u.id = j.crew_id";
const REQ_SELECT =
  "select r.*, u.name as user_name, u.community, j.code as job_code, j.status as job_status, j.date as job_date from requests r left join users u on u.id = r.user_id left join jobs j on j.id = r.job_id";
const CREW_SELECT = `select u.*, c.*, cur.id as cur_id, cur.code as cur_code, cur.place as cur_place
  from users u join crew c on c.user_id = u.id
  left join lateral (select id, code, place from jobs where crew_id = u.id and status = 'in_progress' order by updated_at desc limit 1) cur on true`;
const EVENT_SELECT = "select e.*, u.name as user_name, j.code as job_code from job_events e left join users u on u.id = e.user_id join jobs j on j.id = e.job_id";

async function rates(d: Db): Promise<Rates> {
  const [r] = await d.query<{ value: Rates }>("select value from settings where key = 'rates'");
  return r?.value ?? DEFAULT_RATES;
}
const crews = async (d: Db) => (await d.query(`${CREW_SELECT} order by u.name`)).map(toCrew);
const resources = async (d: Db) => (await d.query("select * from resources order by kind, name")).map(toResource);
const crewLite = (c: Crew): CrewLite => ({ id: c.id, name: c.name, certs: c.certs, base: c.baseAt, shiftStart: c.shiftStart, shiftEnd: c.shiftEnd, days: c.days, status: c.status, active: c.active });

async function event(d: Db, jobId: string, userId: string | null, kind: string, note = "", data: Record<string, unknown> = {}) {
  await d.query("insert into job_events (job_id, user_id, kind, note, data) values ($1, $2, $3, $4, $5::jsonb)", [jobId, userId, kind, note, JSON.stringify(data)]);
  await d.query("update jobs set updated_at = now() where id = $1", [jobId]);
}
async function nextCode(d: Db) {
  const [r] = await d.query<{ n: number }>("select coalesce(max(substring(code from 3)::int), 0)::int + 1 as n from jobs");
  return `J-${String(r.n).padStart(4, "0")}`;
}
async function saveAttachment(d: Db, dataUrl: unknown, kind: "photo" | "document", by: string, link: { job?: string; request?: string }) {
  const s = typeof dataUrl === "string" ? dataUrl : "";
  const m = /^data:(image\/(?:jpeg|png|webp)|application\/pdf);base64,[A-Za-z0-9+/=]+$/.exec(s);
  if (!m || s.length > MAX_OPS_BODY) return null;
  const aid = id("a");
  await d.query("insert into attachments (id, job_id, request_id, kind, mime, data, created_by) values ($1, $2, $3, $4, $5, $6, $7)", [aid, link.job ?? null, link.request ?? null, kind, m[1], s, by]);
  return aid;
}

/** The job, with its trip from the person's base (or the refuge post) and its estimate, recomputed. */
async function costJob(d: Db, jobId: string) {
  const [r] = await d.query(`${JOB_SELECT} where j.id = $1`, [jobId]);
  if (!r) return;
  const j = toJob(r);
  const cs = await crews(d);
  const from = cs.find((c) => c.id === j.crewId)?.baseAt ?? cs.find((c) => c.id === DEMO_IDS.crew)?.baseAt ?? j.at;
  const km = tripKm(from, j.at, j.access);
  const est = estimate({ access: j.access, travelKm: km, durationH: j.durationH, people: j.people, materials: j.materials }, await resources(d), await rates(d));
  await d.query("update jobs set travel_km = $2, estimate = $3::jsonb where id = $1", [jobId, km, JSON.stringify(est)]);
}

/** A new job, as a draft, from wherever it came: a request, a flag, the risk map, or by hand. */
async function createJob(
  d: Db,
  by: string | null,
  f: { type: JobType; place: string; at: LonLat; access?: Access; priority?: Priority; summary?: string; source: Job["source"]; sourceRef?: string | null; requestId?: string | null; auto?: Job["auto"]; status?: Stage },
) {
  const t = TEMPLATES[f.type];
  const jid = id("job");
  const code = await nextCode(d);
  const access = f.access ?? t.access;
  const cs = await crews(d);
  const load: Record<string, number> = {};
  for (const r of await d.query<{ crew_id: string; n: number }>("select crew_id, count(*)::int as n from jobs where crew_id is not null and status in ('offered','scheduled','in_progress') group by crew_id")) load[r.crew_id] = r.n;
  const best = suggestCrew({ type: f.type, at: f.at, access }, cs.map(crewLite), load)[0];
  const auto = { ...(f.auto ?? {}), suggested: best && !best.missing.length ? best.crewId : null, reasons: best?.reasons ?? [] };
  await d.query(
    `insert into jobs (id, code, type, status, priority, place, lon, lat, access, summary, source, source_ref, request_id, duration_h, people, materials, auto, created_by)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16::jsonb,$17::jsonb,$18)`,
    [jid, code, f.type, f.status ?? "draft", f.priority ?? "normal", f.place, f.at[0], f.at[1], access, f.summary ?? "", f.source, f.sourceRef ?? null, f.requestId ?? null, t.onSiteH, access === "boat" ? 2 : 1, JSON.stringify(t.materials), JSON.stringify(auto), by],
  );
  await costJob(d, jid);
  await event(d, jid, by, "created", f.source === "request" ? "Borrador hecho del reporte de un vecino" : f.source === "flag" ? "Creado desde una señal del radar" : f.source === "water_risk" ? "Creado desde el mapa de riesgo de agua potable" : "", { source: f.source, auto: f.auto?.by ?? null });
  return jid;
}

/**
 * Is there something to listen to? A 16-bit PCM WAV (as the browser and the app record it) of at least a second, and
 * not near-silent: the loudest 20 ms windows must rise above about -45 dBFS. Anything else is "too_short" or "no_speech".
 */
export function speechIn(b64: string): "ok" | "too_short" | "no_speech" | "not_wav" {
  const buf = Buffer.from(b64, "base64");
  if (buf.length < 44 || buf.toString("ascii", 0, 4) !== "RIFF" || buf.toString("ascii", 8, 12) !== "WAVE") return "not_wav";
  // walk the chunks to "fmt " and "data"
  let rate = 16000, channels = 1, bits = 16, at = 12, data: Buffer | null = null;
  while (at + 8 <= buf.length) {
    const id = buf.toString("ascii", at, at + 4), size = buf.readUInt32LE(at + 4);
    if (id === "fmt ") {
      channels = buf.readUInt16LE(at + 10);
      rate = buf.readUInt32LE(at + 12);
      bits = buf.readUInt16LE(at + 22);
    }
    if (id === "data") {
      data = buf.subarray(at + 8, Math.min(buf.length, at + 8 + size));
      break;
    }
    at += 8 + size + (size % 2);
  }
  if (!data || bits !== 16 || !rate) return "not_wav";
  const samples = Math.floor(data.length / 2 / Math.max(1, channels));
  if (samples / rate < 1) return "too_short";
  const win = Math.max(1, Math.round(rate * 0.02));
  const loud: number[] = [];
  for (let w = 0; w + win <= samples; w += win) {
    let sum = 0;
    for (let i = w; i < w + win; i++) {
      const v = data.readInt16LE(i * 2 * channels) / 32768;
      sum += v * v;
    }
    loud.push(Math.sqrt(sum / win));
  }
  loud.sort((a, b) => b - a);
  const top = loud.slice(0, Math.max(1, Math.round(loud.length * 0.1)));
  const level = top.reduce((a, b) => a + b, 0) / top.length;
  return level < 0.0056 ? "no_speech" : "ok"; // -45 dBFS
}

// ------------------------------------------------------------------------------------------- the router

export async function handleOps(method: string, path: string, query: URLSearchParams, body: unknown, cookie: string | null, clientId = "unknown", secure = false): Promise<OpsOut> {
  const route = path.replace(/^.*\/api\/ops\/?/, "").replace(/\/+$/, "");
  let d: Db;
  try {
    d = await db();
  } catch (e) {
    console.error("[ops] database unavailable:", e instanceof Error ? e.message : e);
    return err(503, "database_unavailable");
  }
  const token = cookie ? (/(?:^|;\s*)tl_ops=([a-f0-9]{64})/.exec(cookie)?.[1] ?? null) : null;
  let me: User | null = null;
  if (token) {
    const [u] = await d.query("select u.* from sessions s join users u on u.id = s.user_id where s.token = $1 and s.expires_at > now() and u.active", [token]);
    if (u) me = toUser(u);
  }
  const ctx: Ctx = { d, me, req: { method, path, query, body: isObj(body) ? body : {}, cookie, clientId, secure } };
  const h = ROUTES[`${method} ${route}`];
  if (!h) return err(404, "not_found");
  try {
    return await h(ctx, token);
  } catch (e) {
    console.error(`[ops] ${method} ${route} failed:`, e instanceof Error ? e.stack : e);
    return err(500, "server_error");
  }
}

type Handler = (c: Ctx, token: string | null) => Promise<OpsOut>;
const need =
  (roles: Role[], fn: (c: Ctx & { me: User }) => Promise<OpsOut>): Handler =>
  async (c) =>
    !c.me ? err(401, "sign_in") : !roles.includes(c.me.role) ? err(403, "not_allowed") : fn(c as Ctx & { me: User });
const B = (c: Ctx) => c.req.body as Record<string, unknown>;

const ROUTES: Record<string, Handler> = {
  // ---------------------------------------------------------------- who you are
  "GET me": async (c) => ok({ me: c.me }),

  "POST login": async (c) => {
    const b = B(c);
    let u: Row | undefined;
    if (typeof b.as === "string" && b.as in DEMO_IDS) [u] = await c.d.query("select * from users where id = $1 and active", [DEMO_IDS[b.as as keyof typeof DEMO_IDS]]);
    else if (typeof b.userId === "string") [u] = await c.d.query("select * from users where id = $1 and demo and active", [b.userId]);
    else if (typeof b.code === "string" && /^\d{6}$/.test(b.code.trim())) [u] = await c.d.query("select * from users where code_hash = $1 and active", [hash(b.code.trim())]);
    if (!u) return err(401, "unknown_user");
    const token = randomBytes(32).toString("hex");
    await c.d.query(`insert into sessions (token, user_id, expires_at) values ($1, $2, now() + interval '${SESSION_DAYS} days')`, [token, u.id]);
    await c.d.query("delete from sessions where expires_at < now()");
    return { status: 200, json: { me: toUser(u) }, cookie: `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}${c.req.secure ? "; Secure" : ""}` };
  },

  "POST logout": async (c, token) => {
    if (token) await c.d.query("delete from sessions where token = $1", [token]);
    return { status: 200, json: { ok: true }, cookie: `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${c.req.secure ? "; Secure" : ""}` };
  },

  // the demo people, for the sign-in page's "or sign in as" list (names and roles only)
  "GET demo": async (c) => ok({ users: (await c.d.query("select * from users where demo and active order by role, name")).map(toUser) }),

  // ---------------------------------------------------------------- the coordinator's board
  "GET board": need(["coordinator"], async (c) => {
    const [jobs, reqs, cs, res, events, tests, clients] = await Promise.all([
      c.d.query(`${JOB_SELECT} where j.status <> 'cancelled' or j.updated_at > now() - interval '14 days' order by j.created_at desc`),
      c.d.query(`${REQ_SELECT} order by r.created_at desc limit 60`),
      crews(c.d),
      resources(c.d),
      c.d.query(`${EVENT_SELECT} order by e.at desc limit 30`),
      c.d.query("select * from water_tests order by sampled_on desc"),
      c.d.query<{ community: string; people: number; requests: number; open: number; last: unknown }>(
        `select u.community, count(distinct u.id)::int as people, count(r.id)::int as requests,
           count(r.id) filter (where r.status in ('new', 'job'))::int as open, max(r.created_at) as last
         from users u left join requests r on r.user_id = u.id where u.role = 'resident' group by u.community order by count(r.id) desc, u.community`,
      ),
    ]);
    const board: Board = {
      me: c.me,
      jobs: jobs.map(toJob),
      requests: reqs.map(toRequest),
      crews: cs,
      resources: res,
      events: events.map(toEvent),
      clients: clients.map((r): Client => ({ community: r.community, people: r.people, requests: r.requests, open: r.open, last: iso(r.last) })),
      rates: await rates(c.d),
      tests: tests.map(toTest),
      db: c.d.kind,
    };
    return ok(board);
  }),

  // ---------------------------------------------------------------- jobs
  "POST jobs": need(["coordinator"], async (c) => {
    const b = B(c);
    const type = JOB_TYPES.includes(b.type as JobType) ? (b.type as JobType) : null;
    const at = lonLat(b.at);
    const place = str(b.place, 120);
    if (!type || !at || !place) return err(400, "type, place and at required");
    const access = ["boat", "road", "foot"].includes(b.access as string) ? (b.access as Access) : undefined;
    const priority = ["low", "normal", "high", "urgent"].includes(b.priority as string) ? (b.priority as Priority) : "normal";
    const source = ["flag", "water_risk", "pass"].includes(b.source as string) ? (b.source as Job["source"]) : "manual";
    // a job made from a flag or a risk place exists once
    if (source !== "manual" && typeof b.sourceRef === "string") {
      const [dup] = await c.d.query("select id from jobs where source_ref = $1 and status <> 'cancelled'", [b.sourceRef]);
      if (dup) return ok({ id: dup.id, existed: true });
    }
    const jid = await createJob(c.d, c.me.id, {
      type,
      place,
      at,
      access,
      priority,
      summary: str(b.summary, 600),
      source,
      sourceRef: typeof b.sourceRef === "string" ? str(b.sourceRef, 40) : null,
      auto: isObj(b.auto) ? { by: str(b.auto.by, 20), from: str(b.auto.from, 40) } : undefined,
      status: b.status === "open" ? "open" : "draft",
    });
    return ok({ id: jid });
  }),

  "GET job": need(["coordinator", "crew"], async (c) => {
    const jid = c.req.query.get("id") ?? "";
    const [r] = await c.d.query(`${JOB_SELECT} where j.id = $1 or j.code = $1`, [jid]);
    if (!r) return err(404, "no_such_job");
    const job = toJob(r);
    if (c.me.role === "crew" && job.crewId !== c.me.id && job.helperId !== c.me.id) return err(403, "not_your_job");
    const [events, [req], photos, cs, res] = await Promise.all([
      c.d.query(`${EVENT_SELECT} where e.job_id = $1 order by e.at`, [job.id]),
      job.requestId ? c.d.query(`${REQ_SELECT} where r.id = $1`, [job.requestId]) : Promise.resolve([] as Row[]),
      c.d.query<{ id: string; created_at: unknown; created_by: string | null }>(
        "select id, created_at, created_by from attachments where kind = 'photo' and (job_id = $1 or ($2::text is not null and request_id = $2)) order by created_at",
        [job.id, job.requestId],
      ),
      crews(c.d),
      resources(c.d),
    ]);
    const detail: JobDetail = {
      job,
      events: events.map(toEvent),
      request: req ? toRequest(req) : null,
      crews: c.me.role === "coordinator" ? cs : cs.filter((x) => x.id === c.me.id),
      resources: res,
      rates: await rates(c.d),
      photos: photos.map((p) => ({ id: p.id, at: iso(p.created_at)!, by: p.created_by })),
    };
    return ok(detail);
  }),

  "POST job": need(["coordinator", "crew"], async (c) => {
    const b = B(c);
    const [r] = await c.d.query(`${JOB_SELECT} where j.id = $1`, [str(b.id, 40)]);
    if (!r) return err(404, "no_such_job");
    const job = toJob(r);
    const action = str(b.action, 20);
    const me = c.me;
    const mine = job.crewId === me.id || job.helperId === me.id;
    const coord = me.role === "coordinator";
    const set = async (fields: Record<string, unknown>) => {
      const keys = Object.keys(fields);
      if (!keys.length) return;
      const sql = keys.map((k, i) => `${k} = $${i + 2}${["materials", "report", "scope_extra", "auto"].includes(k) ? "::jsonb" : ""}`).join(", ");
      await c.d.query(`update jobs set ${sql}, updated_at = now() where id = $1`, [job.id, ...keys.map((k) => (["materials", "report", "scope_extra", "auto"].includes(k) ? JSON.stringify(fields[k]) : fields[k]))]);
    };
    const crewStatus = (s: CrewStatus) => c.d.query("update crew set status = $2, status_at = now() where user_id = $1", [me.id, s]);
    const from = (...stages: Stage[]) => stages.includes(job.status);
    const bad = () => err(409, `can't ${action} a job that is ${job.status}`);

    switch (action) {
      case "edit": {
        if (!coord) return err(403, "not_allowed");
        const f: Record<string, unknown> = {};
        if (JOB_TYPES.includes(b.type as JobType)) f.type = b.type;
        if (["boat", "road", "foot"].includes(b.access as string)) f.access = b.access;
        if (["low", "normal", "high", "urgent"].includes(b.priority as string)) f.priority = b.priority;
        if (typeof b.place === "string" && str(b.place, 120)) f.place = str(b.place, 120);
        if (typeof b.summary === "string") f.summary = str(b.summary, 600);
        const at = lonLat(b.at);
        if (at) [f.lon, f.lat] = at;
        if (num(b.durationH) !== null && num(b.durationH)! > 0 && num(b.durationH)! <= 12) f.duration_h = num(b.durationH);
        if (num(b.people) !== null && num(b.people)! >= 1 && num(b.people)! <= 6) f.people = Math.round(num(b.people)!);
        if (Array.isArray(b.materials)) f.materials = b.materials.filter((m) => isObj(m) && typeof m.id === "string" && num(m.qty) !== null).map((m) => ({ id: str((m as Row).id, 40), qty: Math.max(0, num((m as Row).qty)!) }));
        if (Array.isArray(b.scopeExtra)) f.scope_extra = b.scopeExtra.map((s) => str(s, 200)).filter(Boolean).slice(0, 10);
        if (b.date === null || (typeof b.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(b.date))) f.date = b.date;
        if (b.startHour === null || (num(b.startHour) !== null && num(b.startHour)! >= 4 && num(b.startHour)! <= 20)) f.start_hour = b.startHour;
        if (typeof b.boatId === "string" || b.boatId === null) f.boat_id = b.boatId || null;
        await set(f);
        await costJob(c.d, job.id);
        await event(c.d, job.id, me.id, "edited", "", { fields: Object.keys(f) });
        break;
      }
      case "approve":
        if (!coord) return err(403, "not_allowed");
        if (!from("draft")) return bad();
        await set({ status: "open" });
        await event(c.d, job.id, me.id, "approved", "", { total: job.estimate?.total ?? null });
        break;
      case "offer":
      case "assign": {
        // offer: the person sees it and accepts or declines; assign: the office schedules it directly
        if (!coord) return err(403, "not_allowed");
        if (!from("open", "offered", "scheduled", "draft")) return bad();
        const crewId = str(b.crewId, 40);
        const [cr] = await c.d.query("select u.id from users u join crew c on c.user_id = u.id where u.id = $1 and u.active", [crewId]);
        if (!cr) return err(400, "no_such_crew");
        const date = typeof b.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(b.date) ? b.date : job.date;
        const start = num(b.startHour) ?? job.startHour;
        const boat = job.access === "boat" ? (typeof b.boatId === "string" ? b.boatId : job.boatId ?? "boat-garza") : null;
        await set({ status: action === "offer" ? "offered" : "scheduled", crew_id: crewId, date, start_hour: start, boat_id: boat });
        await costJob(c.d, job.id);
        await event(c.d, job.id, me.id, action === "offer" ? "offered" : "assigned", "", { crewId, date, startHour: start });
        break;
      }
      case "accept":
        if (!mine || !from("offered")) return mine ? bad() : err(403, "not_your_job");
        await set({ status: "scheduled" });
        await event(c.d, job.id, me.id, "accepted", str(b.note, 300));
        break;
      case "decline":
        if (!mine || !from("offered", "scheduled")) return mine ? bad() : err(403, "not_your_job");
        await set({ status: "open", crew_id: null });
        await event(c.d, job.id, me.id, "declined", str(b.note, 300) || "Sin motivo", { crewId: me.id });
        break;
      case "en_route":
        if (!mine || !from("scheduled", "in_progress")) return mine ? bad() : err(403, "not_your_job");
        await set({ status: "in_progress" });
        await crewStatus("en_route");
        await event(c.d, job.id, me.id, "en_route");
        break;
      case "on_site":
        if (!mine || !from("scheduled", "in_progress")) return mine ? bad() : err(403, "not_your_job");
        await set({ status: "in_progress" });
        await crewStatus("on_site");
        await event(c.d, job.id, me.id, "on_site");
        break;
      case "note": {
        if (!mine && !coord) return err(403, "not_your_job");
        const photo = b.photo ? await saveAttachment(c.d, b.photo, "photo", me.id, { job: job.id }) : null;
        const note = str(b.note, 1000);
        if (!note && !photo) return err(400, "note or photo required");
        await event(c.d, job.id, me.id, photo ? "photo" : "note", note, photo ? { photoId: photo } : {});
        break;
      }
      case "done": {
        if (!mine || !from("scheduled", "in_progress")) return mine ? bad() : err(403, "not_your_job");
        const rep = isObj(b.report) ? b.report : {};
        const outcome = ["confirmed", "not_confirmed", "needs_follow_up"].includes(rep.outcome as string) ? rep.outcome : "confirmed";
        const measures: Record<string, string | number> = {};
        if (isObj(rep.measures)) for (const [k, v] of Object.entries(rep.measures)) if (/^[a-zA-Z]{1,20}$/.test(k) && (typeof v === "string" || num(v) !== null)) measures[k] = typeof v === "string" ? str(v, 40) : (v as number);
        const used: Material[] = Array.isArray(rep.materialsUsed)
          ? rep.materialsUsed.filter((m) => isObj(m) && typeof m.id === "string" && num(m.qty) !== null).map((m) => ({ id: str((m as Row).id, 40), qty: Math.max(0, Math.min(100, num((m as Row).qty)!)) }))
          : job.materials;
        const photo = b.photo ? await saveAttachment(c.d, b.photo, "photo", me.id, { job: job.id }) : null;
        const report = {
          outcome,
          measures,
          radar: ["open", "veg", "dry"].includes(rep.radar as string) ? rep.radar : null,
          note: str(rep.note, 1500),
          transcript: str(rep.transcript, 3000) || undefined,
          materialsUsed: used,
          photos: photo ? [photo] : [],
          ai: Array.isArray(rep.ai) ? rep.ai.map((x) => str(x, 20)).filter(Boolean).slice(0, 20) : undefined,
        };
        await set({ status: "done", report });
        // what was used comes off the shelf: consumables, and the fuel for the trip
        for (const m of used) await c.d.query("update resources set qty = greatest(0, qty - $2) where id = $1 and kind = 'consumable'", [m.id, m.qty]);
        if (job.estimate?.fuelL) await c.d.query("update resources set qty = greatest(0, qty - $1) where id = 'fuel'", [job.estimate.fuelL]);
        await crewStatus("available");
        // a field test of drinking water becomes a record on the risk map
        if (job.type === "water_test" && (num(measures.chlorine) !== null || num(measures.turbidity) !== null)) {
          const params = [
            { key: "chlorine", name: "Cloro residual libre", value: num(measures.chlorine), unit: "mg/L" },
            { key: "turbidity", name: "Turbidez", value: num(measures.turbidity), unit: "NTU" },
          ].filter((p) => p.value !== null);
          await c.d.query(
            "insert into water_tests (id, place_id, place, lon, lat, sampled_on, lab, params, verdict, source, job_id, created_by) values ($1,$2,$3,$4,$5,$6,'Kit de campo',$7::jsonb,$8,'field',$9,$10)",
            [id("wt"), job.sourceRef, job.place, job.at[0], job.at[1], new Date(Date.now() - 6 * 3600_000).toISOString().slice(0, 10), JSON.stringify(params), waterVerdict(params), job.id, me.id],
          );
        }
        await event(c.d, job.id, me.id, "done", report.note, { outcome, measures, radar: report.radar, photoId: photo, ai: report.ai ?? null });
        break;
      }
      case "verify": {
        if (!coord) return err(403, "not_allowed");
        if (!from("done")) return bad();
        await set({ status: "verified" });
        const answer = str(b.answer, 600);
        if (job.requestId) await c.d.query("update requests set status = 'closed', answer = $2 where id = $1", [job.requestId, answer || "Lo revisamos en el campo. Gracias por avisar."]);
        await event(c.d, job.id, me.id, "verified", answer);
        break;
      }
      case "cancel":
        if (!coord) return err(403, "not_allowed");
        if (from("verified", "cancelled")) return bad();
        await set({ status: "cancelled" });
        if (job.requestId) await c.d.query("update requests set status = 'declined', answer = $2 where id = $1", [job.requestId, str(b.note, 600)]);
        await event(c.d, job.id, me.id, "cancelled", str(b.note, 600));
        break;
      case "reopen":
        if (!coord) return err(403, "not_allowed");
        if (!from("done", "cancelled", "verified")) return bad();
        await set({ status: "open" });
        await event(c.d, job.id, me.id, "reopened", str(b.note, 600));
        break;
      default:
        return err(400, "unknown_action");
    }
    const [after] = await c.d.query(`${JOB_SELECT} where j.id = $1`, [job.id]);
    return ok({ job: toJob(after) });
  }),

  // several jobs at once: approve, cancel, assign to one person, or apply a week plan
  "POST batch": need(["coordinator"], async (c) => {
    const b = B(c);
    const action = str(b.action, 20);
    const ids = Array.isArray(b.ids) ? b.ids.map((x) => str(x, 40)).filter(Boolean).slice(0, 200) : [];
    let n = 0;
    if (action === "plan") {
      const items = Array.isArray(b.items) ? b.items.filter(isObj).slice(0, 200) : [];
      for (const it of items) {
        const [r] = await c.d.query(`${JOB_SELECT} where j.id = $1`, [str(it.jobId, 40)]);
        if (!r) continue;
        const j = toJob(r);
        if (!["open", "offered", "scheduled"].includes(j.status)) continue;
        const date = typeof it.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(it.date) ? it.date : null;
        const crewId = str(it.crewId, 40);
        if (!date || !crewId) continue;
        // the same person keeps a job they accepted; anyone new is offered it and accepts on their phone
        const status = j.status === "scheduled" && j.crewId === crewId ? "scheduled" : "offered";
        await c.d.query("update jobs set crew_id = $2, date = $3, start_hour = $4, boat_id = $5, status = $6, updated_at = now() where id = $1", [j.id, crewId, date, num(it.startHour), typeof it.boatId === "string" ? it.boatId : null, status]);
        await costJob(c.d, j.id);
        await event(c.d, j.id, c.me.id, status === "offered" ? "offered" : "rescheduled", "Plan de la semana", { crewId, date, startHour: num(it.startHour), auto: "plan" });
        n++;
      }
      return ok({ changed: n });
    }
    for (const jid of ids) {
      const [r] = await c.d.query(`${JOB_SELECT} where j.id = $1`, [jid]);
      if (!r) continue;
      const j = toJob(r);
      if (action === "approve" && j.status === "draft") {
        await c.d.query("update jobs set status = 'open', updated_at = now() where id = $1", [j.id]);
        await event(c.d, j.id, c.me.id, "approved", "", { batch: true, total: j.estimate?.total ?? null });
        n++;
      } else if (action === "cancel" && !["verified", "cancelled"].includes(j.status)) {
        await c.d.query("update jobs set status = 'cancelled', updated_at = now() where id = $1", [j.id]);
        await event(c.d, j.id, c.me.id, "cancelled", "", { batch: true });
        n++;
      } else if (action === "verify" && j.status === "done") {
        await c.d.query("update jobs set status = 'verified', updated_at = now() where id = $1", [j.id]);
        if (j.requestId) await c.d.query("update requests set status = 'closed', answer = 'Lo revisamos en el campo. Gracias por avisar.' where id = $1", [j.requestId]);
        await event(c.d, j.id, c.me.id, "verified", "", { batch: true });
        n++;
      } else if (action === "offer" && ["open", "draft"].includes(j.status) && typeof b.crewId === "string") {
        await c.d.query("update jobs set status = 'offered', crew_id = $2, updated_at = now() where id = $1", [j.id, str(b.crewId, 40)]);
        await costJob(c.d, j.id);
        await event(c.d, j.id, c.me.id, "offered", "", { batch: true, crewId: b.crewId });
        n++;
      }
    }
    return ok({ changed: n });
  }),

  // ---------------------------------------------------------------- the crew's own view
  "GET campo": need(["crew"], async (c) => {
    const [meCrew] = (await c.d.query(`${CREW_SELECT} where u.id = $1`, [c.me.id])).map(toCrew);
    const rows = (await c.d.query(`${JOB_SELECT} where (j.crew_id = $1 or j.helper_id = $1) and j.status <> 'cancelled' order by j.date nulls last, j.start_hour nulls last`, [c.me.id])).map(toJob);
    const week = new Date(Date.now() - 7 * 86400_000).toISOString();
    const campo: Campo = {
      me: meCrew,
      offers: rows.filter((j) => j.status === "offered"),
      jobs: rows.filter((j) => j.status === "scheduled" || j.status === "in_progress"),
      done: rows.filter((j) => (j.status === "done" || j.status === "verified") && j.updatedAt > week),
      resources: await resources(c.d),
    };
    return ok(campo);
  }),

  "POST status": need(["crew"], async (c) => {
    const s = str(B(c).status, 20);
    if (!["available", "off"].includes(s)) return err(400, "available or off");
    await c.d.query("update crew set status = $2, status_at = now() where user_id = $1", [c.me.id, s]);
    return ok({ status: s });
  }),

  // ---------------------------------------------------------------- crews, resources, people
  "POST crew": need(["coordinator"], async (c) => {
    const b = B(c);
    const uid = str(b.id, 40);
    const f: Record<string, unknown> = {};
    const CERTS = ["boat", "sampling", "first_aid", "drone", "plumbing", "chainsaw"];
    if (Array.isArray(b.certs)) f.certs = JSON.stringify(b.certs.filter((x) => CERTS.includes(x as string)));
    if (Array.isArray(b.days)) f.days = JSON.stringify(b.days.filter((x) => Number.isInteger(x) && (x as number) >= 0 && (x as number) <= 6));
    if (num(b.shiftStart) !== null) f.shift_start = Math.max(4, Math.min(20, num(b.shiftStart)!));
    if (num(b.shiftEnd) !== null) f.shift_end = Math.max(5, Math.min(22, num(b.shiftEnd)!));
    if (["available", "off"].includes(b.status as string)) f.status = b.status;
    if (typeof b.title === "string" && str(b.title, 60)) f.title = str(b.title, 60);
    const keys = Object.keys(f);
    if (!keys.length) return err(400, "nothing to change");
    await c.d.query(`update crew set ${keys.map((k, i) => `${k} = $${i + 2}${k === "certs" || k === "days" ? "::jsonb" : ""}`).join(", ")} where user_id = $1`, [uid, ...keys.map((k) => f[k])]);
    return ok({ crew: (await c.d.query(`${CREW_SELECT} where u.id = $1`, [uid])).map(toCrew)[0] ?? null });
  }),

  "GET resources": need(["coordinator", "crew"], async (c) => ok({ resources: await resources(c.d) })),

  "POST resource": need(["coordinator"], async (c) => {
    const b = B(c);
    const rid = str(b.id, 40);
    const [have] = await c.d.query("select id from resources where id = $1", [rid]);
    if (!have) {
      const kind = ["boat", "vehicle", "kit", "consumable", "safety"].includes(b.kind as string) ? b.kind : null;
      const name = str(b.name, 80);
      if (!kind || !name) return err(400, "kind and name required");
      const nid = rid || id("res");
      await c.d.query("insert into resources (id, kind, name, unit, qty, min_qty, notes, specs) values ($1,$2,$3,$4,$5,$6,$7,$8::jsonb)", [
        nid,
        kind,
        name,
        str(b.unit, 10) || "u",
        num(b.qty) ?? 1,
        num(b.minQty) ?? 0,
        str(b.notes, 200),
        JSON.stringify(num(b.unitCost) !== null ? { unitCost: num(b.unitCost) } : {}),
      ]);
      return ok({ id: nid });
    }
    const f: Record<string, unknown> = {};
    if (num(b.qty) !== null) f.qty = Math.max(0, num(b.qty)!);
    if (num(b.minQty) !== null) f.min_qty = Math.max(0, num(b.minQty)!);
    if (["ok", "maintenance"].includes(b.status as string)) f.status = b.status;
    if (typeof b.notes === "string") f.notes = str(b.notes, 200);
    const keys = Object.keys(f);
    if (keys.length) await c.d.query(`update resources set ${keys.map((k, i) => `${k} = $${i + 2}`).join(", ")} where id = $1`, [rid, ...keys.map((k) => f[k])]);
    return ok({ id: rid });
  }),

  "GET users": need(["coordinator"], async (c) => ok({ users: (await c.d.query("select * from users order by role, name")).map(toUser) })),

  // a new person: the office gets a six-digit sign-in code to hand over, shown once and stored only as a hash
  "POST users": need(["coordinator"], async (c) => {
    const b = B(c);
    const name = str(b.name, 80);
    const role = ["coordinator", "crew", "resident"].includes(b.role as string) ? (b.role as Role) : null;
    if (!name || !role) return err(400, "name and role required");
    const uid = id("u");
    const code = String(100000 + (randomBytes(4).readUInt32BE() % 900000));
    await c.d.query("insert into users (id, name, role, org, community, code_hash) values ($1,$2,$3,$4,$5,$6)", [uid, name, role, str(b.org, 80), str(b.community, 80), hash(code)]);
    if (role === "crew") {
      const at = lonLat(b.baseAt) ?? [-84.7914, 10.8848];
      await c.d.query("insert into crew (user_id, title, base, base_lon, base_lat, certs) values ($1,$2,$3,$4,$5,$6::jsonb)", [
        uid,
        str(b.title, 60) || "Equipo de campo",
        str(b.base, 80) || "Puesto del refugio, Caño Negro",
        at[0],
        at[1],
        JSON.stringify(Array.isArray(b.certs) ? b.certs.filter((x) => typeof x === "string") : []),
      ]);
    }
    return ok({ id: uid, code });
  }),

  "POST user": need(["coordinator"], async (c) => {
    const b = B(c);
    const uid = str(b.id, 40);
    const [u] = await c.d.query("select * from users where id = $1", [uid]);
    if (!u) return err(404, "no_such_user");
    if (uid === c.me.id) return err(409, "you can't change your own role or access");
    if (b.active === false && u.demo) return err(409, "demo accounts stay on, so anyone can sign in to try the demo");
    if (typeof b.active === "boolean") {
      await c.d.query("update users set active = $2 where id = $1", [uid, b.active]);
      if (!b.active) await c.d.query("delete from sessions where user_id = $1", [uid]);
    }
    if (["coordinator", "crew", "resident"].includes(b.role as string) && b.role !== u.role) {
      if (u.demo) return err(409, "demo accounts keep their role");
      await c.d.query("update users set role = $2 where id = $1", [uid, b.role]);
      if (b.role === "crew") await c.d.query("insert into crew (user_id, title, base, base_lon, base_lat) values ($1, 'Equipo de campo', 'Puesto del refugio, Caño Negro', -84.7914, 10.8848) on conflict do nothing", [uid]);
      await c.d.query("delete from sessions where user_id = $1", [uid]);
    }
    return ok({ user: toUser((await c.d.query("select * from users where id = $1", [uid]))[0]) });
  }),

  "POST settings": need(["coordinator"], async (c) => {
    const b = B(c);
    const r = await rates(c.d);
    const next: Rates = { crewPerHour: num(b.crewPerHour) ?? r.crewPerHour, fuelPerL: num(b.fuelPerL) ?? r.fuelPerL, currency: r.currency };
    if (next.crewPerHour < 0 || next.fuelPerL < 0 || next.crewPerHour > 1e6 || next.fuelPerL > 1e5) return err(400, "rates out of range");
    await c.d.query("insert into settings (key, value) values ('rates', $1::jsonb) on conflict (key) do update set value = excluded.value", [JSON.stringify(next)]);
    // every open estimate follows the new rates
    for (const j of await c.d.query<{ id: string }>("select id from jobs where status in ('draft','open','offered','scheduled')")) await costJob(c.d, j.id);
    return ok({ rates: next });
  }),

  // ---------------------------------------------------------------- residents' requests
  "GET requests": need(["coordinator", "resident"], async (c) => {
    const rows = c.me.role === "coordinator" ? await c.d.query(`${REQ_SELECT} order by r.created_at desc`) : await c.d.query(`${REQ_SELECT} where r.user_id = $1 order by r.created_at desc`, [c.me.id]);
    const list = rows.map(toRequest);
    // a resident sees how their request moved (the steps, not who did them)
    const steps: Record<string, { kind: string; at: string }[]> = {};
    const jobIds = list.map((r) => r.jobId).filter(Boolean) as string[];
    if (jobIds.length)
      for (const e of await c.d.query<{ job_id: string; kind: string; at: unknown }>(
        "select job_id, kind, at from job_events where job_id = any($1::text[]) and kind in ('created','approved','accepted','en_route','on_site','done','verified','cancelled') order by at",
        [jobIds],
      ))
        (steps[e.job_id] ??= []).push({ kind: e.kind, at: iso(e.at)! });
    return ok({ requests: list, steps });
  }),

  "POST requests": need(["resident", "coordinator"], async (c) => {
    const b = B(c);
    const kind = REQUEST_KINDS.includes(b.kind as (typeof REQUEST_KINDS)[number]) ? (b.kind as (typeof REQUEST_KINDS)[number]) : null;
    const at = lonLat(b.at);
    const text = str(b.text, 1500);
    const transcript = str(b.transcript, 3000);
    if (!kind) return err(400, "kind required");
    if (!at) return err(400, "where is it? at required");
    if (!text && !transcript && !b.photo) return err(400, "say what you saw: text, a voice note or a photo");
    const rid = id("r");
    const place = str(b.place, 120) || "Sin nombre";
    await c.d.query("insert into requests (id, user_id, kind, text, lon, lat, place, transcript) values ($1,$2,$3,$4,$5,$6,$7,$8)", [rid, c.me.id, kind, text, at[0], at[1], place, transcript || null]);
    const photo = b.photo ? await saveAttachment(c.d, b.photo, "photo", c.me.id, { request: rid }) : null;
    if (photo) await c.d.query("update requests set photo_id = $2 where id = $1", [rid, photo]);
    // the office gets a draft job straight away: the kind decides the job, AI reads the words (when it's set up)
    const base = REQUEST_JOB[kind];
    let summary = text || transcript;
    let priority = base.priority;
    const auto: Job["auto"] = { by: "rules", from: rid, fields: ["type", "priority", "access", "materials", "estimate", "suggested"] };
    if ((text || transcript) && aiLimiter.allow(c.req.clientId)) {
      const ai = await draftRequest(kind, text || transcript).catch(() => null);
      if (ai) {
        summary = ai.summary.es;
        if (ai.urgent && priority !== "urgent") priority = "urgent";
        auto.by = "ai";
        auto.fields = [...(auto.fields ?? []), "summary"];
        await c.d.query("update requests set summary = $2::jsonb where id = $1", [rid, JSON.stringify(ai.summary)]);
      }
    }
    const jid = await createJob(c.d, null, { type: base.type, place, at, access: base.access, priority, summary, source: "request", requestId: rid, auto });
    await c.d.query("update requests set status = 'job', job_id = $2 where id = $1", [rid, jid]);
    return ok({ id: rid, jobId: jid });
  }),

  "POST request": need(["coordinator"], async (c) => {
    const b = B(c);
    const rid = str(b.id, 40);
    if (b.action === "decline") {
      await c.d.query("update requests set status = 'declined', answer = $2 where id = $1", [rid, str(b.answer, 600)]);
      const [r] = await c.d.query<{ job_id: string | null }>("select job_id from requests where id = $1", [rid]);
      if (r?.job_id) {
        await c.d.query("update jobs set status = 'cancelled', updated_at = now() where id = $1 and status in ('draft','open')", [r.job_id]);
        await event(c.d, r.job_id, c.me.id, "cancelled", str(b.answer, 600));
      }
    } else if (b.action === "answer") await c.d.query("update requests set answer = $2 where id = $1", [rid, str(b.answer, 600)]);
    else return err(400, "unknown_action");
    return ok({ ok: true });
  }),

  // ---------------------------------------------------------------- photos and documents
  "GET attachment": need(["coordinator", "crew", "resident"], async (c) => {
    const aid = c.req.query.get("id") ?? "";
    const [a] = await c.d.query<{ data: string; job_id: string | null; request_id: string | null; created_by: string | null }>("select data, job_id, request_id, created_by from attachments where id = $1", [aid]);
    if (!a) return err(404, "not_found");
    if (c.me.role !== "coordinator" && a.created_by !== c.me.id) {
      if (c.me.role === "resident") return err(403, "not_allowed");
      const [j] = await c.d.query<{ id: string }>("select id from jobs where (id = $1 or request_id = $2) and (crew_id = $3 or helper_id = $3)", [a.job_id, a.request_id, c.me.id]);
      if (!j) return err(403, "not_allowed");
    }
    return ok({ data: a.data });
  }),

  // ---------------------------------------------------------------- the record, for the report SINAC gets
  // public: closed ground checks with what was found and what the radar saw there; no names, notes or photos
  "GET record": async (c) =>
    ok({
      checks: (
        await c.d.query(
          "select code, type, place, lon, lat, date, report from jobs where status = 'verified' and type in ('ground_check','verify_report','road_check','channel_clear','water_test') order by date desc nulls last limit 40",
        )
      ).map((r) => {
        const rep = (r.report as Job["report"]) ?? {};
        return { code: r.code, type: r.type, place: r.place, at: [Number(r.lon), Number(r.lat)], date: r.date, outcome: rep.outcome ?? null, ground: (rep.measures?.water as string) ?? null, radar: rep.radar ?? null };
      }),
    }),

  // ---------------------------------------------------------------- drinking-water results
  // public: place, date and verdict only, so the drinking-water map can say "tested" (no names, no documents)
  "GET tests": async (c) => ok({ tests: (await c.d.query("select * from water_tests order by sampled_on desc")).map((r) => ({ ...toTest(r), documentId: null, jobId: null })) }),

  "POST tests": need(["coordinator"], async (c) => {
    const b = B(c);
    const place = str(b.place, 120);
    const sampledOn = typeof b.sampledOn === "string" && /^\d{4}-\d{2}-\d{2}$/.test(b.sampledOn) ? b.sampledOn : null;
    const params = Array.isArray(b.params)
      ? b.params
          .filter(isObj)
          .slice(0, 30)
          .map((p) => ({ key: str(p.key, 20), name: str(p.name, 60), value: num(p.value), unit: str(p.unit, 20) }))
          .filter((p) => p.name)
      : [];
    if (!place || !sampledOn || !params.length) return err(400, "place, sampledOn and params required");
    const doc = b.document ? await saveAttachment(c.d, b.document, "document", c.me.id, {}) : null;
    const at = lonLat(b.at);
    const tid = id("wt");
    await c.d.query(
      "insert into water_tests (id, place_id, place, lon, lat, sampled_on, lab, params, verdict, source, document_id, created_by) values ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10,$11,$12)",
      [tid, str(b.placeId, 20) || null, place, at?.[0] ?? null, at?.[1] ?? null, sampledOn, str(b.lab, 120), JSON.stringify(params), waterVerdict(params), b.source === "scan" ? "scan" : "manual", doc, c.me.id],
    );
    return ok({ id: tid, verdict: waterVerdict(params) });
  }),

  // ---------------------------------------------------------------- AI: voice notes and scanned sheets
  "POST voice": need(["coordinator", "crew", "resident"], async (c) => {
    const b = B(c);
    const audio = typeof b.audio === "string" ? b.audio : "";
    if (!/^[A-Za-z0-9+/=]{100,}$/.test(audio)) return err(400, "audio (base64 WAV) required");
    if (!process.env.GEMINI_API_KEY) return err(501, "ai_not_configured");
    if (!aiLimiter.allow(c.req.clientId)) return err(429, "rate_limited");
    const purpose = b.purpose === "request" ? "request" : "report";
    const jobType = JOB_TYPES.includes(b.jobType as JobType) ? (b.jobType as JobType) : "verify_report";
    // a model given silence will happily invent a whole report: only send it something someone said
    const heard = speechIn(audio);
    if (heard !== "ok") return err(422, heard);
    try {
      const out = await voiceNote(audio, purpose, jobType, b.lang === "en" ? "en" : "es");
      if (out.transcript.trim().length < 3) return err(422, "no_speech");
      return ok(out);
    } catch (e) {
      console.error("[ops] voice failed:", e instanceof Error ? e.message : e);
      return err(502, "ai_failed");
    }
  }),

  "POST scan": need(["coordinator", "crew"], async (c) => {
    const b = B(c);
    const file = typeof b.file === "string" ? b.file : "";
    const m = /^data:(image\/(?:jpeg|png|webp)|application\/pdf);base64,([A-Za-z0-9+/=]+)$/.exec(file);
    if (!m) return err(400, "file (a photo or PDF as a data URL) required");
    if (!process.env.GEMINI_API_KEY) return err(501, "ai_not_configured");
    if (!aiLimiter.allow(c.req.clientId)) return err(429, "rate_limited");
    try {
      return ok(await readLabSheet(m[2], m[1]));
    } catch (e) {
      console.error("[ops] scan failed:", e instanceof Error ? e.message : e);
      return err(502, "ai_failed");
    }
  }),
};
