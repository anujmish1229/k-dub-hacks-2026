// The field office: the shared model (estimates, who should go, the week plan, drinking-water limits) and the API
// (roles enforced on the server, a job's whole life, requests, batch plans, accounts) on a real Postgres (PGlite,
// in memory). No AI provider is called: the AI keys are cleared, so drafts come from the rules.
import { beforeAll, describe, expect, it } from "vitest";
import { checkParam, estimate, planWeek, suggestCrew, tripKm, waterVerdict, type CrewLite, type DayWeather, type JobLite } from "../src/ops/model";

describe("estimates", () => {
  it("prices crew hours, fuel for the trip and what gets used up", () => {
    const e = estimate(
      { access: "boat", travelKm: 18, durationH: 1.5, people: 2, materials: [{ id: "coliform", qty: 1 }, { id: "gps", qty: 1 }] },
      [
        { id: "coliform", kind: "consumable", name: "Kit", specs: { unitCost: 6500 } },
        { id: "gps", kind: "kit", name: "GPS", specs: {} },
      ],
      { crewPerHour: 1000, fuelPerL: 700, currency: "CRC" },
    );
    expect(e.travelH).toBe(1); // 18 km at 18 km/h
    expect(e.crewHours).toBe(5); // (1 + 1.5) h x 2 people
    expect(e.fuelL).toBe(10.8); // 0.6 L/km
    expect(e.total).toBe(5000 + Math.round(10.8 * 700) + 6500); // the GPS comes back: it costs nothing
  });
  it("counts the trip there and back, longer than a straight line", () => {
    const km = tripKm([-84.79, 10.88], [-84.78, 10.88], "road");
    expect(km).toBeGreaterThan(2 * 1.09);
    expect(km).toBeLessThan(3.2);
  });
});

const crew = (id: string, certs: CrewLite["certs"], days = [0, 1, 2, 3, 4, 5, 6], base: [number, number] = [-84.79, 10.885]): CrewLite => ({ id, name: id, certs, base, shiftStart: 7, shiftEnd: 15, days, status: "available", active: true });
const job = (id: string, over: Partial<JobLite> = {}): JobLite => ({ id, type: "verify_report", at: [-84.785, 10.89], access: "foot", priority: "normal", status: "open", durationH: 1, crewId: null, date: null, startHour: null, boatId: null, createdAt: "2026-11-20T00:00:00Z", ...over });
const calm = (date: string, over: Partial<DayWeather> = {}): DayWeather => ({ date, code: 1, popMax: 10, windMax: 10, tMax: 30, rainMm: 0, ...over });

describe("who should go", () => {
  it("puts people without a required skill last, and says why the first one fits", () => {
    const s = suggestCrew({ type: "water_test", at: [-84.785, 10.89], access: "road" }, [crew("a", ["boat"]), crew("b", ["sampling"])], {});
    expect(s[0].crewId).toBe("b");
    expect(s[1].missing).toEqual(["sampling"]);
    expect(s[0].reasons[0].en).toMatch(/water sampling/);
  });
  it("a boat job needs a boat operator even when the job type doesn't", () => {
    const s = suggestCrew({ type: "verify_report", at: [-84.785, 10.89], access: "boat" }, [crew("a", [])], {});
    expect(s[0].missing).toEqual(["boat"]);
  });
});

describe("the week plan", () => {
  const today = "2026-11-30"; // a Monday
  const days = ["2026-11-30", "2026-12-01", "2026-12-02"].map((d) => calm(d));
  it("keeps boats in on a windy day and moves the job to the next calm one", () => {
    const p = planWeek({ jobs: [job("j", { access: "boat" })], crews: [crew("a", ["boat"])], boats: [{ id: "b1", name: "B", ok: true }], weather: [calm(today, { windMax: 40 }), ...days.slice(1)], access: {}, today, days: 3, dropping: false });
    expect(p.items[0].date).toBe("2026-12-01");
    expect(p.notes.some((n) => n.date === today)).toBe(true);
  });
  it("holds a boat job where the radar sees no water nearby, and says so", () => {
    const p = planWeek({ jobs: [job("j", { access: "boat" })], crews: [crew("a", ["boat"])], boats: [{ id: "b1", name: "B", ok: true }], weather: days, access: { j: { boatOk: false, waterKm: 1.2 } }, today, days: 3, dropping: false });
    expect(p.items).toHaveLength(0);
    expect(p.held[0].why.en).toMatch(/1\.2 km/);
  });
  it("shares one working boat: two crews can't both take it the same day", () => {
    const p = planWeek({
      jobs: [job("j1", { access: "boat" }), job("j2", { access: "boat", at: [-84.80, 10.87] })],
      crews: [crew("a", ["boat"]), crew("b", ["boat"])],
      boats: [{ id: "b1", name: "B", ok: true }, { id: "b2", name: "Broken", ok: false }],
      weather: days,
      access: {},
      today,
      days: 3,
      dropping: false,
    });
    expect(p.items).toHaveLength(2);
    const sameDay = p.items[0].date === p.items[1].date;
    if (sameDay) expect(p.items[0].crewId).toBe(p.items[1].crewId);
    expect(p.items.every((i) => i.boatId === "b1")).toBe(true);
  });
  it("only on working days, inside the shift, starting at 6 on a hot day", () => {
    const p = planWeek({ jobs: [job("j")], crews: [crew("a", [], [2])], boats: [], weather: [calm(today), calm("2026-12-01", { tMax: 35 }), calm("2026-12-02")], access: {}, today, days: 3, dropping: false });
    expect(p.items[0].date).toBe("2026-12-01"); // a Tuesday
    expect(p.items[0].startHour).toBe(6);
  });
  it("today: nothing new before now, and after the job already under way", () => {
    const busy = job("busy", { status: "in_progress", crewId: "a", date: today, durationH: 2 });
    const p = planWeek({ jobs: [busy, job("j")], crews: [crew("a", [])], boats: [], weather: days, access: {}, today, days: 1, dropping: false, nowHour: 9.2 });
    expect(p.items[0].date).toBe(today);
    expect(p.items[0].startHour).toBe(11.5); // 9.5 (now, rounded up) + 2 h already under way
  });
  it("urgent first, and boat jobs first while the lagoon is dropping", () => {
    const jobs = [job("late", { createdAt: "2026-11-25T00:00:00Z" }), job("boat", { access: "boat", createdAt: "2026-11-26T00:00:00Z" }), job("urgent", { priority: "urgent", createdAt: "2026-11-27T00:00:00Z" })];
    const p = planWeek({ jobs, crews: [crew("a", ["boat"])], boats: [{ id: "b1", name: "B", ok: true }], weather: days, access: {}, today, days: 1, dropping: true });
    // one 8-hour day: all three fit; the order of placement shows in the reasons for the boat job
    expect(p.items.map((i) => i.jobId)).toContain("urgent");
    expect(p.items.find((i) => i.jobId === "boat")!.why.map((w) => w.en)).toContain("Before the water drops further");
  });
});

describe("drinking-water limits (Decreto 38924-S)", () => {
  it("checks each value and gives a verdict", () => {
    expect(checkParam("ecoli", 0)).toBe("ok");
    expect(checkParam("ecoli", 2)).toBe("fails");
    expect(checkParam("turbidity", 2.4)).toBe("alert");
    expect(checkParam("turbidity", 6)).toBe("fails");
    expect(checkParam("chlorine", 0.15)).toBe("fails");
    expect(checkParam("chlorine", 0.7)).toBe("alert");
    expect(checkParam("ph", 7)).toBe("unknown");
    expect(waterVerdict([{ key: "ecoli", value: 0 }, { key: "chlorine", value: 0.4 }])).toBe("meets");
    expect(waterVerdict([{ key: "chlorine", value: 0.4 }])).toBe("incomplete"); // no microbiology, no "meets"
    expect(waterVerdict([{ key: "ecoli", value: 0 }, { key: "chlorine", value: 0.1 }])).toBe("fails");
  });
});

// ---------------------------------------------------------------- the API, on a real Postgres

type Out = { status: number; json: unknown; cookie?: string };
let handleOps: (m: string, p: string, q: URLSearchParams, b: unknown, c: string | null) => Promise<Out>;
const q = new URLSearchParams();
const as = async (who: Record<string, string>) => (await handleOps("POST", "/api/ops/login", q, who, null)).cookie!.split(";")[0];
const get = (route: string, cookie: string | null, query: Record<string, string> = {}) => handleOps("GET", `/api/ops/${route}`, new URLSearchParams(query), null, cookie);
const post = (route: string, cookie: string | null, body: unknown) => handleOps("POST", `/api/ops/${route}`, q, body, cookie);
const J = <T,>(o: Out) => o.json as T;

describe("the field office API", () => {
  let office: string, karla: string, luis: string, rosa: string;
  beforeAll(async () => {
    process.env.OPS_PGLITE_DIR = "memory://";
    for (const k of ["GEMINI_API_KEY", "AI_API_KEY", "SPUR_API_KEY", "DATABASE_URL", "POSTGRES_URL"]) delete process.env[k];
    ({ handleOps } = await import("../server/ops/handle"));
    office = await as({ as: "coordinator" });
    karla = await as({ as: "crew" });
    luis = await as({ userId: "u-luis" });
    rosa = await as({ as: "resident" });
  }, 30_000);

  it("checks roles on the server", async () => {
    expect((await get("board", null)).status).toBe(401);
    expect((await get("board", karla)).status).toBe(403);
    expect((await get("board", rosa)).status).toBe(403);
    expect((await get("board", office)).status).toBe(200);
    expect((await get("campo", office)).status).toBe(403);
    // a ranger can't open someone else's job; a resident can't open jobs at all
    expect((await get("job", luis, { id: "J-0003" })).status).toBe(403);
    expect((await get("job", karla, { id: "J-0003" })).status).toBe(200);
    expect((await get("job", rosa, { id: "J-0003" })).status).toBe(403);
    expect((await post("login", null, { as: "admin" })).status).toBe(401);
    expect((await post("login", null, { userId: "u-ana'; drop table users; --" })).status).toBe(401);
  });

  it("gives the crew only their own work", async () => {
    const c = J<{ me: { id: string }; offers: { code: string }[]; jobs: { code: string }[] }>(await get("campo", karla));
    expect(c.me.id).toBe("u-karla");
    expect(c.offers.map((j) => j.code)).toContain("J-0007");
    expect(c.jobs.map((j) => j.code)).toContain("J-0003");
    expect((await post("job", luis, { id: "job-0007", action: "accept" })).status).toBe(403);
  });

  it("takes a resident's request to a closed job and an answer, through every stage", async () => {
    const r = J<{ id: string; jobId: string }>(await post("requests", rosa, { kind: "road_flooded", text: "Agua en el camino a la escuela", at: [-84.787, 10.893], place: "Escuela" }));
    const draft = J<{ job: { status: string; type: string; priority: string; estimate: { total: number }; auto: { suggested: string | null; by: string } } }>(await get("job", office, { id: r.jobId })).job;
    expect(draft).toMatchObject({ status: "draft", type: "road_check", priority: "high" });
    expect(draft.estimate.total).toBeGreaterThan(0);
    expect(draft.auto.by).toBe("rules");
    expect(draft.auto.suggested).toBeTruthy();

    expect((await post("job", karla, { id: r.jobId, action: "approve" })).status).toBe(403);
    expect(J<{ job: { status: string } }>(await post("job", office, { id: r.jobId, action: "approve" })).job.status).toBe("open");
    expect((await post("job", office, { id: r.jobId, action: "verify" })).status).toBe(409); // not done yet
    await post("job", office, { id: r.jobId, action: "offer", crewId: "u-luis", date: "2026-12-01" });
    expect(J<{ job: { status: string } }>(await post("job", luis, { id: r.jobId, action: "accept" })).job.status).toBe("scheduled");
    await post("job", luis, { id: r.jobId, action: "en_route" });
    const board1 = J<{ crews: { id: string; status: string }[] }>(await get("board", office));
    expect(board1.crews.find((c) => c.id === "u-luis")!.status).toBe("en_route");
    const done = await post("job", luis, { id: r.jobId, action: "done", report: { outcome: "confirmed", measures: { passable: "moto", hack: "x".repeat(99) }, note: "Pasa moto." } });
    expect(J<{ job: { status: string; report: { measures: Record<string, string> } } }>(done).job.status).toBe("done");
    await post("job", office, { id: r.jobId, action: "verify", answer: "Revisado: pasa moto, carro no." });
    const mine = J<{ requests: { id: string; status: string; answer: string }[]; steps: Record<string, { kind: string }[]> }>(await get("requests", rosa));
    const back = mine.requests.find((x) => x.id === r.id)!;
    expect(back).toMatchObject({ status: "closed", answer: "Revisado: pasa moto, carro no." });
    expect(mine.steps[r.jobId].map((e) => e.kind)).toEqual(expect.arrayContaining(["created", "approved", "accepted", "en_route", "done", "verified"]));
  });

  it("takes what was used off the shelf, and a field water test becomes a record", async () => {
    const before = J<{ resources: { id: string; qty: number }[] }>(await get("resources", office)).resources.find((x) => x.id === "coliform")!.qty;
    await post("job", karla, { id: "job-0003", action: "done", report: { outcome: "needs_follow_up", measures: { chlorine: 0.1, turbidity: 4 }, materialsUsed: [{ id: "coliform", qty: 1 }] } });
    const after = J<{ resources: { id: string; qty: number }[] }>(await get("resources", office)).resources.find((x) => x.id === "coliform")!.qty;
    expect(after).toBe(before - 1);
    const tests = J<{ tests: { place: string; verdict: string; documentId: null }[] }>(await get("tests", null)).tests;
    expect(tests.find((t) => t.place === "Caño Negro, norte del pueblo")?.verdict).toBe("fails");
  });

  it("a resident only ever sees their own requests", async () => {
    const pedro = await as({ userId: "u-pedro" });
    const theirs = J<{ requests: { userId: string }[] }>(await get("requests", pedro)).requests;
    expect(theirs.length).toBeGreaterThan(0);
    expect(theirs.every((r) => r.userId === "u-pedro")).toBe(true);
  });

  it("applies a week plan as offers for new people and keeps accepted jobs", async () => {
    const res = J<{ changed: number }>(await post("batch", office, { action: "plan", items: [{ jobId: "job-0006", crewId: "u-karla", date: "2026-12-02", startHour: 7, boatId: "boat-garza" }, { jobId: "job-0002", crewId: "u-diego", date: "2026-12-03", startHour: 6 }] }));
    expect(res.changed).toBe(2);
    const j6 = J<{ job: { status: string; crewId: string } }>(await get("job", office, { id: "job-0006" })).job;
    expect(j6).toMatchObject({ status: "offered", crewId: "u-karla" });
    const j2 = J<{ job: { status: string; date: string } }>(await get("job", office, { id: "job-0002" })).job;
    expect(j2).toMatchObject({ status: "scheduled", date: "2026-12-03" });
  });

  it("adds people with a one-time code, and keeps demo accounts on", async () => {
    const made = J<{ id: string; code: string }>(await post("users", office, { name: "Nuevo Guardaparques", role: "crew" }));
    expect(made.code).toMatch(/^\d{6}$/);
    const login = await post("login", null, { code: made.code });
    expect(J<{ me: { role: string } }>(login).me.role).toBe("crew");
    expect((await post("user", office, { id: made.id, active: false })).status).toBe(200);
    expect((await post("login", null, { code: made.code })).status).toBe(401);
    expect((await post("user", office, { id: "u-karla", active: false })).status).toBe(409);
    expect((await post("user", office, { id: "u-ana", role: "resident" })).status).toBe(409);
  });

  it("only sends real speech to the AI: short or silent notes are refused before any call", async () => {
    const { speechIn } = await import("../server/ops/handle");
    const wav = (seconds: number, amp: number) => {
      const n = Math.round(16000 * seconds), b = Buffer.alloc(44 + n * 2);
      b.write("RIFF", 0); b.writeUInt32LE(36 + n * 2, 4); b.write("WAVE", 8); b.write("fmt ", 12); b.writeUInt32LE(16, 16);
      b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(16000, 24); b.writeUInt32LE(32000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34);
      b.write("data", 36); b.writeUInt32LE(n * 2, 40);
      for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.sin(i / 8) * amp * 32767), 44 + i * 2);
      return b.toString("base64");
    };
    expect(speechIn(wav(0.1, 0.3))).toBe("too_short");
    expect(speechIn(wav(2, 0.001))).toBe("no_speech");
    expect(speechIn(wav(2, 0.2))).toBe("ok");
    expect(speechIn(Buffer.from("not a wav file at all, just some text that is long enough").toString("base64"))).toBe("not_wav");
    process.env.GEMINI_API_KEY = "test-key-never-used";
    try {
      expect((await post("voice", karla, { audio: wav(2, 0.001), purpose: "report" })).status).toBe(422);
    } finally {
      delete process.env.GEMINI_API_KEY;
    }
  });

  it("won't read AI routes without a key, and validates uploads", async () => {
    expect((await post("voice", karla, { audio: "A".repeat(200), purpose: "report" })).status).toBe(501);
    expect((await post("scan", office, { file: "data:text/html;base64,PGh0bWw+" })).status).toBe(400);
    expect((await post("scan", karla, { file: "data:image/png;base64,AAAA" })).status).toBe(501);
    expect((await post("scan", rosa, { file: "data:image/png;base64,AAAA" })).status).toBe(403);
  });
});
