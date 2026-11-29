// /campo: the field crew's own view, made for a phone held in one hand on a boat. Work reaches the person as an
// offer they accept or decline; the day is a list in route order with the weather and what this pass's radar says
// about getting there; a job opens to its questions, "on my way" and "on site", and the report: tap answers, a
// photo, or just talk and let the voice note fill it in. No signal on the lagoon: reports wait on the phone and go
// when there's coverage again.
import { useEffect, useState } from "react";
import { spotFacts } from "../resident/guidance";
import { api, ApiError, fileToDataUrl, homeFor, useApi, useMe } from "./api";
import { useAccess, useWeek, WMO_WORD } from "./conditions";
import { ACCESS_NAME, CREW_STATUS_NAME, hourLabel, TEMPLATES, todayCR, tr, weatherBlocks, type Lang, type Material } from "./model";
import type { Campo as CampoData, Job, JobDetail } from "./types";
import { useRecorder } from "./voice";
import { Btn, Code, fmtDay, inputCls, L, LangSwitch, Loading, PriorityChip, StageChip, useLang } from "./ui";
import { Logo } from "../landing/shared";

// ---------------------------------------------------------------- the outbox: reports made without signal
const OUTBOX = "townlens-campo-outbox-v1";
type Pending = { id: string; body: Record<string, unknown>; at: string; code: string };
const readOutbox = (): Pending[] => {
  try {
    return JSON.parse(localStorage.getItem(OUTBOX) ?? "[]") as Pending[];
  } catch {
    return [];
  }
};
const writeOutbox = (list: Pending[]) => {
  try {
    localStorage.setItem(OUTBOX, JSON.stringify(list));
  } catch {
    /* storage full or blocked: the report stays on screen */
  }
};
async function flush(): Promise<number> {
  const list = readOutbox();
  const left: Pending[] = [];
  let sent = 0;
  for (const p of list) {
    try {
      await api("job", p.body);
      sent++;
    } catch (e) {
      // the server answered (wrong stage, no longer yours): drop it; no answer at all: keep it for later
      if (!(e instanceof ApiError)) left.push(p);
    }
  }
  writeOutbox(left);
  return sent;
}
/** send now, or keep it on the phone when there's no connection */
async function send(body: Record<string, unknown>, code: string): Promise<"sent" | "queued"> {
  try {
    await api("job", body);
    return "sent";
  } catch (e) {
    if (e instanceof ApiError) throw e;
    writeOutbox([...readOutbox(), { id: Math.random().toString(36).slice(2), body, at: new Date().toISOString(), code }]);
    return "queued";
  }
}

export default function Campo() {
  const [lang, setLang] = useLang();
  const me = useMe();
  const path = window.location.pathname.replace(/\/+$/, "");
  const code = path.startsWith("/campo/") ? decodeURIComponent(path.slice(7)) : null;
  const [outbox, setOutbox] = useState(readOutbox().length);
  useEffect(() => {
    if (me === null) window.location.href = `/login?next=${encodeURIComponent(path)}`;
    else if (me && me.role !== "crew") window.location.href = homeFor(me);
  }, [me, path]);
  useEffect(() => {
    const go = () => flush().then(() => setOutbox(readOutbox().length));
    go();
    window.addEventListener("online", go);
    return () => window.removeEventListener("online", go);
  }, []);
  return (
    <div className="min-h-dvh bg-background text-foreground">
      <header className="sticky top-0 z-30 border-b border-border bg-background/95 backdrop-blur">
        <div className="mx-auto flex max-w-[640px] items-center gap-3 px-4 py-3">
          <a href="/campo" className="flex items-center gap-2">
            <Logo size={26} />
            <span className="leading-tight">
              <span className="block text-[17px] font-bold">{L(lang, "Mi trabajo", "My work")}</span>
              <span className="block text-[13px] text-muted-foreground">{me?.name.replace(" (demo)", "") ?? ""}</span>
            </span>
          </a>
          <div className="ml-auto flex items-center gap-2">
            <LangSwitch lang={lang} setLang={setLang} />
            <a href="/login" className="text-[13px] text-muted-foreground underline">
              {L(lang, "Cuenta", "Account")}
            </a>
          </div>
        </div>
        {outbox > 0 && (
          <div className="bg-warn-wash px-4 py-2 text-center text-[14px]">
            {L(lang, `${outbox} informe${outbox > 1 ? "s" : ""} guardado${outbox > 1 ? "s" : ""} en el teléfono: se mandan cuando haya señal.`, `${outbox} report${outbox > 1 ? "s" : ""} saved on the phone: they go when there's signal.`)}
          </div>
        )}
      </header>
      <main className="mx-auto max-w-[640px] px-4 pb-24 pt-4">{!me || me.role !== "crew" ? <Loading lang={lang} /> : code ? <CampoJob lang={lang} code={code} onQueued={() => setOutbox(readOutbox().length)} /> : <Today lang={lang} />}</main>
    </div>
  );
}

function Today({ lang }: { lang: Lang }) {
  const { data, reload } = useApi<CampoData>("campo");
  const week = useWeek();
  const access = useAccess(data ? [...data.offers, ...data.jobs] : null);
  const [busy, setBusy] = useState<string | null>(null);
  if (!data) return <Loading lang={lang} />;
  const today = todayCR();
  const todays = data.jobs.filter((j) => j.date === today || j.status === "in_progress");
  const later = data.jobs.filter((j) => !todays.includes(j));
  const act = async (id: string, action: string, note?: string) => {
    setBusy(id + action);
    await api("job", { id, action, note }).catch(() => null);
    setBusy(null);
    reload();
  };
  const off = data.me.status === "off";
  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3 rounded-2xl border border-border bg-panel p-4">
        <div className="min-w-0 flex-1">
          <div className="text-[13px] text-muted-foreground">{L(lang, "Hoy estoy", "Today I'm")}</div>
          <div className="text-[18px] font-bold">{tr(lang, CREW_STATUS_NAME[data.me.status])}</div>
        </div>
        <Btn small kind="secondary" onClick={() => api("status", { status: off ? "available" : "off" }).then(reload)} disabled={data.me.status === "en_route" || data.me.status === "on_site"}>
          {off ? L(lang, "Estoy disponible", "I'm available") : L(lang, "Hoy no puedo", "Not today")}
        </Btn>
      </div>

      {data.offers.length > 0 && (
        <section>
          <h2 className="text-[20px] font-bold">{L(lang, "Le ofrecen", "Offered to you")}</h2>
          <div className="mt-3 space-y-3">
            {data.offers.map((j) => {
              const w = week?.find((x) => x.date === j.date);
              const blocked = weatherBlocks(j.access, w);
              return (
                <div key={j.id} className="rounded-2xl border-2 border-foreground bg-panel p-4">
                  <JobHead lang={lang} j={j} />
                  <p className="mt-2 text-[15px]">
                    {j.date ? <span className="font-bold capitalize">{fmtDay(lang, j.date, { weekday: "long", day: "numeric", month: "long" })}</span> : L(lang, "Sin fecha", "No date")}
                    {j.startHour !== null && `, ${hourLabel(j.startHour)}`}. {tr(lang, ACCESS_NAME[j.access])}, ~{j.estimate ? Math.round((j.estimate.travelH + j.durationH) * 10) / 10 : j.durationH} h {L(lang, "en total", "in all")}.
                  </p>
                  {w && <p className={`mt-1 text-[14px] ${blocked ? "font-bold text-danger" : "text-muted-foreground"}`}>{blocked ? tr(lang, blocked) : `${WMO_WORD(w.code, lang === "es")}, ${w.popMax}% ${L(lang, "lluvia", "rain")}, ${Math.round(w.windMax)} km/h`}</p>}
                  <AccessLine lang={lang} j={j} a={access?.[j.id]} />
                  <div className="mt-4 grid grid-cols-2 gap-2">
                    <Btn onClick={() => act(j.id, "accept")} disabled={!!busy}>
                      {L(lang, "Acepto", "Accept")}
                    </Btn>
                    <Btn
                      kind="secondary"
                      onClick={() => {
                        const why = window.prompt(L(lang, "¿Por qué no puede? (la oficina lo ve)", "Why can't you? (the office sees this)"), "");
                        if (why !== null) act(j.id, "decline", why);
                      }}
                      disabled={!!busy}
                    >
                      {L(lang, "No puedo", "Can't")}
                    </Btn>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <section>
        <h2 className="text-[20px] font-bold">{L(lang, "Hoy", "Today")}</h2>
        {todays.length ? (
          <ol className="mt-3 space-y-3">
            {todays.map((j, i) => (
              <li key={j.id}>
                <a href={`/campo/${j.code}`} className="block rounded-2xl border border-border bg-panel p-4 hover:border-foreground">
                  <div className="flex items-center gap-2 text-[13px] text-muted-foreground">
                    <span className="grid size-6 place-items-center rounded-full bg-foreground font-mono text-[12px] text-white">{i + 1}</span>
                    {j.startHour !== null && <span className="font-mono">{hourLabel(j.startHour)}</span>}
                    <StageChip lang={lang} stage={j.status} />
                  </div>
                  <div className="mt-2">
                    <JobHead lang={lang} j={j} />
                  </div>
                  <AccessLine lang={lang} j={j} a={access?.[j.id]} />
                </a>
              </li>
            ))}
          </ol>
        ) : (
          <p className="mt-2 text-muted-foreground">{L(lang, "Nada para hoy.", "Nothing for today.")}</p>
        )}
      </section>

      {later.length > 0 && (
        <section>
          <h2 className="text-[20px] font-bold">{L(lang, "Lo que viene", "Coming up")}</h2>
          <ul className="mt-3 divide-y divide-border rounded-2xl border border-border bg-panel">
            {later.map((j) => (
              <li key={j.id}>
                <a href={`/campo/${j.code}`} className="flex items-center gap-3 px-4 py-3">
                  <span className="w-[72px] shrink-0 text-[14px] font-bold capitalize">{fmtDay(lang, j.date, { weekday: "short", day: "numeric" })}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-bold">{tr(lang, TEMPLATES[j.type].name)}</span>
                    <span className="block truncate text-[14px] text-muted-foreground">{j.place}</span>
                  </span>
                  <Code>{j.code}</Code>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      {data.done.length > 0 && (
        <section>
          <h2 className="text-[17px] font-bold text-muted-foreground">{L(lang, "Terminados esta semana", "Done this week")}</h2>
          <ul className="mt-2 space-y-1 text-[15px] text-muted-foreground">
            {data.done.map((j) => (
              <li key={j.id}>
                <Code>{j.code}</Code> {tr(lang, TEMPLATES[j.type].name)}, {j.place} {j.status === "verified" ? L(lang, "(revisado)", "(reviewed)") : ""}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function JobHead({ lang, j }: { lang: Lang; j: Job }) {
  return (
    <div>
      <div className="flex items-center gap-2">
        <Code>{j.code}</Code>
        <PriorityChip lang={lang} p={j.priority} />
      </div>
      <div className="text-[18px] font-bold leading-snug">{tr(lang, TEMPLATES[j.type].name)}</div>
      <div className="text-[15px] text-muted-foreground">{j.place}</div>
    </div>
  );
}

function AccessLine({ lang, j, a }: { lang: Lang; j: Job; a?: { boatOk: boolean; waterKm: number | null } }) {
  if (j.access !== "boat" || !a) return null;
  return (
    <p className={`mt-1 text-[14px] ${a.boatOk ? "text-water-ink" : "font-bold text-dry"}`}>
      {a.boatOk ? L(lang, "El radar ve agua para llegar en lancha (no mide la profundidad).", "The radar sees water to get there by boat (it doesn't measure depth).") : L(lang, "El radar no ve agua cerca: puede que la lancha no llegue. Avise a la oficina.", "The radar sees no water nearby: a boat may not get there. Tell the office.")}
    </p>
  );
}

const RADAR: Record<number, "dry" | "open" | "veg"> = { 0: "dry", 1: "open", 2: "veg" };

function CampoJob({ lang, code, onQueued }: { lang: Lang; code: string; onQueued: () => void }) {
  const { data, error, reload } = useApi<JobDetail>("job", { id: code });
  const [ticks, setTicks] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState(false);
  const [queued, setQueued] = useState(false);
  if (error) return <p className="py-16 text-center">{L(lang, "Este trabajo no es suyo o ya no existe.", "This job isn't yours or no longer exists.")}</p>;
  if (!data) return <Loading lang={lang} />;
  const j = data.job;
  const t = TEMPLATES[j.type];
  const step = async (action: string) => {
    setBusy(true);
    const r = await send({ id: j.id, action }, j.code).catch(() => "sent" as const);
    setBusy(false);
    if (r === "queued") {
      setQueued(true);
      onQueued();
    } else reload();
  };
  return (
    <div className="space-y-5">
      <a href="/campo" className="text-[14px] text-muted-foreground underline">
        {L(lang, "Mi trabajo", "My work")}
      </a>
      <div>
        <div className="flex items-center gap-2">
          <Code>{j.code}</Code>
          <StageChip lang={lang} stage={j.status} />
          <PriorityChip lang={lang} p={j.priority} />
        </div>
        <h1 className="mt-1 text-[26px] font-bold leading-tight">{tr(lang, t.name)}</h1>
        <p className="text-[17px] text-muted-foreground">{j.place}</p>
        {j.summary && <p className="mt-2 text-[16px] leading-relaxed">{j.summary}</p>}
      </div>
      <div className="flex flex-wrap gap-2">
        <Btn kind="secondary" href={`https://www.google.com/maps/dir/?api=1&destination=${j.at[1]},${j.at[0]}`}>
          {L(lang, "Cómo llegar", "Directions")}
        </Btn>
        {j.status === "scheduled" && (
          <Btn onClick={() => step("en_route")} disabled={busy}>
            {L(lang, "Voy en camino", "On my way")}
          </Btn>
        )}
        {j.status === "in_progress" && (
          <Btn onClick={() => step("on_site")} disabled={busy}>
            {L(lang, "Ya llegué", "I'm on site")}
          </Btn>
        )}
      </div>
      {queued && <p className="rounded-xl bg-warn-wash px-3 py-2 text-[15px]">{L(lang, "Sin señal: guardado en el teléfono, se manda solo.", "No signal: saved on the phone, it'll send itself.")}</p>}

      <section className="rounded-2xl border border-border bg-panel p-4">
        <h2 className="text-[17px] font-bold">{L(lang, "Qué revisar", "What to check")}</h2>
        <ul className="mt-2 space-y-2">
          {[...t.scope.map((s) => tr(lang, s)), ...j.scopeExtra].map((s, i) => (
            <li key={i}>
              <label className="flex gap-3 text-[16px] leading-snug">
                <input type="checkbox" className="mt-1 size-5 shrink-0 accent-[var(--action)]" checked={ticks.has(i)} onChange={(e) => setTicks((x) => (e.target.checked ? new Set(x).add(i) : new Set([...x].filter((y) => y !== i))))} />
                {s}
              </label>
            </li>
          ))}
        </ul>
        {j.materials.length > 0 && (
          <p className="mt-3 text-[14px] text-muted-foreground">
            {L(lang, "Lleve:", "Take:")} {j.materials.map((m) => `${m.qty} ${data.resources.find((r) => r.id === m.id)?.name.toLowerCase() ?? m.id}`).join(", ")}
          </p>
        )}
      </section>

      {(j.status === "scheduled" || j.status === "in_progress") && <ReportForm lang={lang} detail={data} onDone={(r) => {
            if (r === "queued") {
              setQueued(true);
              onQueued();
            } else reload();
          }} />}
      {(j.status === "done" || j.status === "verified") && (
        <p className="rounded-2xl bg-action-wash p-4 text-[16px]">{j.status === "verified" ? L(lang, "La oficina lo revisó y lo cerró. Gracias.", "The office reviewed and closed it. Thank you.") : L(lang, "Informe enviado. La oficina lo revisa.", "Report sent. The office is reviewing it.")}</p>
      )}
    </div>
  );
}

type VoiceOut = { transcript: string; outcome: "confirmed" | "not_confirmed" | "needs_follow_up"; measures: Record<string, string | number>; note: string; materials: Material[]; filled: string[] };

function ReportForm({ lang, detail, onDone }: { lang: Lang; detail: JobDetail; onDone: (r: "sent" | "queued") => void }) {
  const j = detail.job;
  const t = TEMPLATES[j.type];
  const [outcome, setOutcome] = useState<VoiceOut["outcome"]>("confirmed");
  const [measures, setMeasures] = useState<Record<string, string | number>>({});
  const [used, setUsed] = useState<Material[]>(j.materials);
  const [note, setNote] = useState("");
  const [photo, setPhoto] = useState<string | null>(null);
  const [transcript, setTranscript] = useState("");
  const [ai, setAi] = useState<string[]>([]);
  const [voiceErr, setVoiceErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [radar, setRadar] = useState<"dry" | "open" | "veg" | null>(null);
  const rec = useRecorder();
  useEffect(() => {
    spotFacts(j.at).then((f) => f?.inside && setRadar(RADAR[f.here]));
  }, [j.at]);

  const talk = async () => {
    setVoiceErr(null);
    if (rec.state === "recording") return rec.stop();
    const wav = await rec.start();
    if (!wav) return setVoiceErr(L(lang, "No se pudo usar el micrófono.", "Couldn't use the microphone."));
    try {
      const r = await api<VoiceOut>("voice", { audio: wav, purpose: "report", jobType: j.type, lang });
      setTranscript(r.transcript);
      setOutcome(r.outcome);
      setMeasures((m) => ({ ...m, ...r.measures }));
      if (r.materials.length) setUsed(r.materials);
      setNote(r.note);
      setAi(r.filled);
    } catch (e) {
      const code = (e as Error).message;
      setVoiceErr(
        code === "ai_not_configured"
          ? L(lang, "La voz necesita la IA configurada. Llene el informe a mano.", "Voice needs AI set up. Fill the report by hand.")
          : code === "too_short" || code === "no_speech"
            ? L(lang, "No se oyó nada. Mantenga el teléfono cerca y hable un poco más.", "Nothing was heard. Hold the phone closer and say a little more.")
            : L(lang, "No se pudo leer la nota de voz. Llene el informe a mano o pruebe otra vez.", "Couldn't read the voice note. Fill it in by hand or try again."),
      );
    }
  };
  const submit = async () => {
    setBusy(true);
    const r = await send({ id: j.id, action: "done", report: { outcome, measures, materialsUsed: used, note, transcript, radar: t.measures.some((m) => m.key === "water") ? radar : null, ai }, photo: photo ?? undefined }, j.code).catch(() => "sent" as const);
    setBusy(false);
    onDone(r);
  };
  const aiMark = (k: string) => ai.includes(k) && <span className="ml-1 rounded-full bg-secondary px-1.5 text-[11px] font-bold">IA</span>;

  return (
    <section className="space-y-4 rounded-2xl border-2 border-foreground bg-panel p-4">
      <h2 className="text-[20px] font-bold">{L(lang, "Informe", "Report")}</h2>
      <button
        type="button"
        onClick={talk}
        disabled={rec.state === "working"}
        className={`flex w-full items-center justify-center gap-3 rounded-2xl px-4 py-5 text-[18px] font-bold ${rec.state === "recording" ? "bg-danger text-white" : "bg-action text-white hover:bg-action-deep"} disabled:opacity-60`}
      >
        <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
          <rect x="9" y="3" width="6" height="11" rx="3" />
          <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
        </svg>
        {rec.state === "recording" ? L(lang, `Grabando ${rec.seconds} s: toque para terminar`, `Recording ${rec.seconds} s: tap to finish`) : rec.state === "working" ? L(lang, "Escuchando…", "Listening…") : L(lang, "Contar lo que vi", "Tell it by voice")}
      </button>
      <p className="-mt-2 text-center text-[13px] text-muted-foreground">{L(lang, "Hable normal; la IA llena el informe y usted lo revisa.", "Just talk; AI fills the report and you check it.")}</p>
      {voiceErr && <p className="text-[14px] text-danger">{voiceErr}</p>}
      {transcript && (
        <details className="rounded-xl bg-panel-2 p-3 text-[14px]" open>
          <summary className="cursor-pointer font-bold">{L(lang, "Lo que entendió", "What it heard")}</summary>
          <p className="mt-1 italic">{transcript}</p>
        </details>
      )}

      <fieldset>
        <legend className="mb-2 text-[15px] font-bold">
          {L(lang, "Resultado", "Outcome")}
          {aiMark("outcome")}
        </legend>
        <div className="grid gap-2">
          {(
            [
              ["confirmed", L(lang, "Sí, lo vi", "Yes, I saw it")],
              ["not_confirmed", L(lang, "No se confirmó", "Not confirmed")],
              ["needs_follow_up", L(lang, "Hay que volver", "Needs another visit")],
            ] as const
          ).map(([v, label]) => (
            <label key={v} className={`flex min-h-[48px] items-center gap-3 rounded-xl border px-3 text-[16px] ${outcome === v ? "border-foreground bg-secondary font-bold" : "border-border"}`}>
              <input type="radio" name="outcome" checked={outcome === v} onChange={() => setOutcome(v)} className="size-5 accent-[var(--action)]" />
              {label}
            </label>
          ))}
        </div>
      </fieldset>

      {t.measures.map((m) => (
        <div key={m.key}>
          <div className="mb-2 text-[15px] font-bold">
            {tr(lang, m.label)}
            {aiMark(`measure:${m.key}`)}
          </div>
          {m.kind === "number" ? (
            <div className="flex items-center gap-2">
              <input type="number" inputMode="decimal" step="any" className={`${inputCls} !w-36 font-mono`} value={measures[m.key] ?? ""} onChange={(e) => setMeasures({ ...measures, [m.key]: e.target.value === "" ? "" : Number(e.target.value) })} />
              <span className="text-muted-foreground">{m.unit}</span>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              {m.choices.map((c) => (
                <button key={c.v} type="button" aria-pressed={measures[m.key] === c.v} onClick={() => setMeasures({ ...measures, [m.key]: c.v })} className={`min-h-[44px] rounded-full px-4 text-[15px] font-bold ${measures[m.key] === c.v ? "bg-foreground text-white" : "border border-border-strong"}`}>
                  {tr(lang, c.label)}
                </button>
              ))}
            </div>
          )}
          {m.key === "water" && radar && (
            <p className="mt-1 text-[13px] text-muted-foreground">
              {L(lang, "El radar vio en este punto:", "The radar saw at this spot:")} {radar === "open" ? L(lang, "agua abierta", "open water") : radar === "veg" ? L(lang, "agua bajo plantas", "water under plants") : L(lang, "seco", "dry")}. {L(lang, "Anote lo que usted ve, aunque no coincida.", "Record what you see, even if it differs.")}
            </p>
          )}
        </div>
      ))}

      {used.length > 0 && (
        <div>
          <div className="mb-2 text-[15px] font-bold">
            {L(lang, "Lo que usé", "What I used")}
            {aiMark("materials")}
          </div>
          {used.map((m) => (
            <label key={m.id} className="flex items-center gap-3 py-1 text-[15px]">
              <span className="min-w-0 flex-1">{detail.resources.find((r) => r.id === m.id)?.name ?? m.id}</span>
              <input type="number" min={0} className={`${inputCls} !min-h-[40px] !w-20 shrink-0 font-mono`} value={m.qty} onChange={(e) => setUsed(used.map((x) => (x.id === m.id ? { ...x, qty: Math.max(0, Number(e.target.value)) } : x)))} />
            </label>
          ))}
        </div>
      )}

      <label className="block">
        <span className="mb-2 block text-[15px] font-bold">
          {L(lang, "Nota", "Note")}
          {aiMark("note")}
        </span>
        <textarea className={`${inputCls} min-h-[90px] py-2`} value={note} onChange={(e) => setNote(e.target.value)} />
      </label>

      <label className="flex min-h-[52px] cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-border-strong text-[16px] font-bold hover:border-foreground">
        {photo ? <img src={photo} alt="" className="h-24 rounded-lg object-cover" /> : L(lang, "Tomar una foto", "Take a photo")}
        <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={async (e) => e.target.files?.[0] && setPhoto(await fileToDataUrl(e.target.files[0], 1000))} />
      </label>

      <Btn className="w-full !min-h-[54px] !text-[17px]" onClick={submit} disabled={busy}>
        {busy ? L(lang, "Mandando…", "Sending…") : L(lang, "Terminar y mandar el informe", "Finish and send the report")}
      </Btn>
    </section>
  );
}
