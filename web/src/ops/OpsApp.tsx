// /ops/*: the refuge office's side of the field office. Only a coordinator gets in; anyone else is sent to their own
// view (the crew to /campo, residents to their requests) and anyone signed out to /login.
import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { api, homeFor, useApi, useMe } from "./api";
import Board, { JobCard } from "./Board";
import JobPage from "./JobPage";
import { JobsMap } from "./JobsMap";
import { ACCESS_NAME, JOB_TYPES, PRIORITY_NAME, REQUEST_NAME, STAGE_NAME, STAGES, TEMPLATES, tr, type Access, type JobType, type Lang, type Priority, type RequestKind, type Stage } from "./model";
import type { Board as BoardData } from "./types";
import { Btn, COORD_NAV, Field, fmtWhen, inputCls, L, Loading, Panel, Shell, StageChip, useLang } from "./ui";
import { Crews, People, Resources } from "./Directory";
import Water from "./Water";

const Schedule = lazy(() => import("./Schedule"));

export default function OpsApp() {
  const [lang, setLang] = useLang();
  const me = useMe();
  const path = window.location.pathname.replace(/\/+$/, "");
  useEffect(() => {
    if (me === null) window.location.href = `/login?next=${encodeURIComponent(path)}`;
    else if (me && me.role !== "coordinator") window.location.href = homeFor(me);
  }, [me, path]);
  const { data: board, reload } = useApi<BoardData>(me?.role === "coordinator" ? "board" : null);
  const title = { es: "Oficina de campo", en: "Field office" };
  if (!me || me.role !== "coordinator")
    return (
      <Shell lang={lang} setLang={setLang} me={null} nav={[]} title={title}>
        <Loading lang={lang} />
      </Shell>
    );
  const page = () => {
    if (path.startsWith("/ops/jobs/") && path !== "/ops/jobs/new") return <JobPage key={path} lang={lang} code={decodeURIComponent(path.slice(10))} />;
    if (!board) return <Loading lang={lang} />;
    switch (path) {
      case "/ops/jobs":
        return <Jobs lang={lang} board={board} reload={reload} />;
      case "/ops/jobs/new":
        return <NewJob lang={lang} />;
      case "/ops/schedule":
        return (
          <Suspense fallback={<Loading lang={lang} />}>
            <Schedule lang={lang} board={board} reload={reload} />
          </Suspense>
        );
      case "/ops/requests":
        return <Requests lang={lang} board={board} reload={reload} />;
      case "/ops/crews":
        return <Crews lang={lang} board={board} reload={reload} />;
      case "/ops/resources":
        return <Resources lang={lang} board={board} reload={reload} />;
      case "/ops/people":
        return <People lang={lang} />;
      case "/ops/water":
        return <Water lang={lang} board={board} reload={reload} />;
      default:
        return <Board lang={lang} board={board} reload={reload} />;
    }
  };
  return (
    <Shell lang={lang} setLang={setLang} me={me} nav={COORD_NAV} title={title}>
      {page()}
    </Shell>
  );
}

// ---------------------------------------------------------------- every job, filtered, with batch actions

function Jobs({ lang, board, reload }: { lang: Lang; board: BoardData; reload: () => void }) {
  const [stage, setStage] = useState<Stage | "all">("all");
  const [type, setType] = useState<JobType | "all">("all");
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [crewId, setCrewId] = useState("");
  const [busy, setBusy] = useState(false);
  const list = board.jobs.filter((j) => (stage === "all" ? j.status !== "cancelled" : j.status === stage) && (type === "all" || j.type === type) && (!q || `${j.code} ${j.place} ${j.summary}`.toLowerCase().includes(q.toLowerCase())));
  const batch = async (action: string, extra: Record<string, unknown> = {}) => {
    setBusy(true);
    await api("batch", { action, ids: [...picked], ...extra }).catch(() => null);
    setPicked(new Set());
    setBusy(false);
    reload();
  };
  const sel = board.jobs.filter((j) => picked.has(j.id));
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end gap-3">
        <h1 className="mr-auto text-[30px] font-bold">{L(lang, "Trabajos", "Jobs")}</h1>
        <Btn href="/ops/jobs/new">{L(lang, "Nuevo trabajo", "New job")}</Btn>
      </div>
      <div className="grid gap-3 md:grid-cols-[1fr_200px_220px]">
        <input className={inputCls} placeholder={L(lang, "Buscar por código, lugar o resumen", "Search by code, place or summary")} value={q} onChange={(e) => setQ(e.target.value)} aria-label={L(lang, "Buscar", "Search")} />
        <select className={inputCls} value={stage} onChange={(e) => setStage(e.target.value as Stage | "all")} aria-label={L(lang, "Etapa", "Stage")}>
          <option value="all">{L(lang, "Todas las etapas", "Every stage")}</option>
          {[...STAGES, "cancelled" as const].map((s) => (
            <option key={s} value={s}>
              {tr(lang, STAGE_NAME[s])}
            </option>
          ))}
        </select>
        <select className={inputCls} value={type} onChange={(e) => setType(e.target.value as JobType | "all")} aria-label={L(lang, "Tipo", "Type")}>
          <option value="all">{L(lang, "Todos los tipos", "Every type")}</option>
          {JOB_TYPES.map((t) => (
            <option key={t} value={t}>
              {tr(lang, TEMPLATES[t].name)}
            </option>
          ))}
        </select>
      </div>
      {picked.size > 0 && (
        <div className="sticky top-[72px] z-20 flex flex-wrap items-center gap-3 rounded-2xl border border-foreground bg-panel p-3">
          <span className="font-bold">{L(lang, `${picked.size} elegidos`, `${picked.size} selected`)}</span>
          {sel.some((j) => j.status === "draft") && (
            <Btn small onClick={() => batch("approve")} disabled={busy}>
              {L(lang, "Aprobar estimados", "Approve estimates")}
            </Btn>
          )}
          {sel.some((j) => j.status === "done") && (
            <Btn small onClick={() => batch("verify")} disabled={busy}>
              {L(lang, "Cerrar revisados", "Close reviewed")}
            </Btn>
          )}
          <select className={`${inputCls} !min-h-[36px] w-auto`} value={crewId} onChange={(e) => setCrewId(e.target.value)} aria-label={L(lang, "Ofrecer a", "Offer to")}>
            <option value="">{L(lang, "Ofrecer a…", "Offer to…")}</option>
            {board.crews.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name.replace(" (demo)", "")}
              </option>
            ))}
          </select>
          <Btn small kind="secondary" onClick={() => batch("offer", { crewId })} disabled={busy || !crewId}>
            {L(lang, "Ofrecer", "Offer")}
          </Btn>
          <Btn small kind="danger" onClick={() => batch("cancel")} disabled={busy}>
            {L(lang, "Cancelar", "Cancel")}
          </Btn>
          <button type="button" className="ml-auto text-[14px] underline" onClick={() => setPicked(new Set())}>
            {L(lang, "Quitar selección", "Clear")}
          </button>
        </div>
      )}
      <div className="grid gap-6 lg:grid-cols-[1fr_440px]">
        <div className="overflow-x-auto rounded-2xl border border-border bg-panel">
          <table className="w-full min-w-[720px] text-[15px]">
            <thead>
              <tr className="border-b border-border text-left text-[13px] text-muted-foreground">
                <th className="w-10 px-4 py-2">
                  <input type="checkbox" aria-label={L(lang, "Elegir todos", "Select all")} checked={list.length > 0 && list.every((j) => picked.has(j.id))} onChange={(e) => setPicked(e.target.checked ? new Set(list.map((j) => j.id)) : new Set())} className="accent-[var(--action)]" />
                </th>
                <th className="py-2 font-normal">{L(lang, "Trabajo", "Job")}</th>
                <th className="py-2 font-normal">{L(lang, "Etapa", "Stage")}</th>
                <th className="py-2 font-normal">{L(lang, "Quién y cuándo", "Who and when")}</th>
                <th className="py-2 pr-4 text-right font-normal">{L(lang, "Estimado", "Estimate")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {list.map((j) => (
                <tr key={j.id} className="hover:bg-panel-2">
                  <td className="px-4 py-2.5">
                    <input type="checkbox" checked={picked.has(j.id)} onChange={(e) => setPicked((s) => (e.target.checked ? new Set(s).add(j.id) : new Set([...s].filter((x) => x !== j.id))))} aria-label={j.code} className="accent-[var(--action)]" />
                  </td>
                  <td className="py-2.5">
                    <a href={`/ops/jobs/${j.code}`} className="block">
                      <span className="font-mono text-[13px] text-muted-foreground">{j.code}</span> <span className="font-bold">{tr(lang, TEMPLATES[j.type].name)}</span>
                      <span className="block text-[14px] text-muted-foreground">
                        {j.place}, {tr(lang, ACCESS_NAME[j.access]).toLowerCase()}
                        {j.priority === "urgent" || j.priority === "high" ? `, ${tr(lang, PRIORITY_NAME[j.priority]).toLowerCase()}` : ""}
                      </span>
                    </a>
                  </td>
                  <td className="py-2.5">
                    <StageChip lang={lang} stage={j.status} />
                  </td>
                  <td className="py-2.5 text-[14px]">
                    {j.crewName?.replace(" (demo)", "") ?? <span className="text-muted-foreground">{L(lang, "Nadie aún", "Nobody yet")}</span>}
                    {j.date && <span className="block text-muted-foreground">{new Date(`${j.date}T12:00:00`).toLocaleDateString(lang === "es" ? "es-CR" : "en-GB", { weekday: "short", day: "numeric", month: "short" })}</span>}
                  </td>
                  <td className="py-2.5 pr-4 text-right font-mono text-[14px] tabular-nums">{j.estimate ? `₡${j.estimate.total.toLocaleString("es-CR")}` : ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!list.length && <p className="p-5 text-muted-foreground">{L(lang, "Ningún trabajo con esos filtros.", "No jobs match.")}</p>}
        </div>
        <div className="lg:sticky lg:top-[88px] lg:self-start">
          <JobsMap lang={lang} jobs={list} onJob={(j) => (window.location.href = `/ops/jobs/${j.code}`)} alt={L(lang, "Los trabajos en el mapa del refugio", "The jobs on the refuge map")} />
          <p className="mt-2 text-[13px] text-muted-foreground">{L(lang, "El agua de fondo es la del último paso del radar. Toque un código para abrirlo.", "The water underneath is the latest radar pass. Tap a code to open it.")}</p>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- a job by hand

function NewJob({ lang }: { lang: Lang }) {
  const [type, setType] = useState<JobType>("verify_report");
  const [at, setAt] = useState<[number, number] | null>(null);
  const [place, setPlace] = useState("");
  const [access, setAccess] = useState<Access | "">("");
  const [priority, setPriority] = useState<Priority>("normal");
  const [summary, setSummary] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const t = TEMPLATES[type];
  const save = async () => {
    if (!at || !place.trim()) return setErr(L(lang, "Toque el mapa para poner el lugar, y póngale nombre.", "Tap the map to place it, and give it a name."));
    setBusy(true);
    try {
      const r = await api<{ id: string }>("jobs", { type, at, place, access: access || undefined, priority, summary });
      const d = await api<{ job: { code: string } }>("job", undefined, { id: r.id });
      window.location.href = `/ops/jobs/${d.job.code}`;
    } catch (e) {
      setErr(String((e as Error).message));
      setBusy(false);
    }
  };
  return (
    <div className="space-y-5">
      <h1 className="text-[30px] font-bold">{L(lang, "Nuevo trabajo", "New job")}</h1>
      <p className="max-w-[760px] text-[16px] text-muted-foreground">
        {L(lang, "Se crea como borrador con su estimado; Town Lens sugiere quién va. Los trabajos que salen de reportes, señales del radar y del mapa de riesgo se crean solos.", "It's made as a draft with its estimate; Town Lens suggests who should go. Jobs from requests, radar flags and the risk map are made on their own.")}
      </p>
      <div className="grid gap-6 lg:grid-cols-[1fr_520px]">
        <Panel>
          <div className="space-y-4 p-5">
            <Field label={L(lang, "Tipo de trabajo", "Kind of job")}>
              <select className={inputCls} value={type} onChange={(e) => setType(e.target.value as JobType)}>
                {JOB_TYPES.map((x) => (
                  <option key={x} value={x}>
                    {tr(lang, TEMPLATES[x].name)}
                  </option>
                ))}
              </select>
            </Field>
            <ul className="list-disc space-y-1 pl-5 text-[14px] text-muted-foreground">
              {t.scope.map((s, i) => (
                <li key={i}>{tr(lang, s)}</li>
              ))}
            </ul>
            <Field label={L(lang, "Nombre del lugar", "Name of the place")}>
              <input className={inputCls} value={place} onChange={(e) => setPlace(e.target.value)} placeholder={L(lang, "Ej.: Caño Sabogal, cerca del puente", "E.g. Caño Sabogal, near the bridge")} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label={L(lang, "Cómo llegar", "How to get there")} hint={L(lang, `Si lo deja vacío: ${tr(lang, ACCESS_NAME[t.access]).toLowerCase()}`, `Left empty: ${tr(lang, ACCESS_NAME[t.access]).toLowerCase()}`)}>
                <select className={inputCls} value={access} onChange={(e) => setAccess(e.target.value as Access | "")}>
                  <option value="">{L(lang, "Lo usual para este trabajo", "The usual for this job")}</option>
                  {(["boat", "road", "foot"] as const).map((x) => (
                    <option key={x} value={x}>
                      {tr(lang, ACCESS_NAME[x])}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={L(lang, "Prioridad", "Priority")}>
                <select className={inputCls} value={priority} onChange={(e) => setPriority(e.target.value as Priority)}>
                  {(["urgent", "high", "normal", "low"] as const).map((p) => (
                    <option key={p} value={p}>
                      {tr(lang, PRIORITY_NAME[p])}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <Field label={L(lang, "Qué se sabe", "What's known")}>
              <textarea className={`${inputCls} min-h-[90px] py-2`} value={summary} onChange={(e) => setSummary(e.target.value)} />
            </Field>
            {err && <p className="text-danger">{err}</p>}
            <Btn onClick={save} disabled={busy}>
              {L(lang, "Crear el borrador", "Create the draft")}
            </Btn>
          </div>
        </Panel>
        <div>
          <JobsMap lang={lang} jobs={[]} picked={at} onPick={setAt} alt={L(lang, "Toque el mapa para poner el trabajo", "Tap the map to place the job")} />
          <p className="mt-2 text-[14px] text-muted-foreground">{at ? `${at[1].toFixed(5)}, ${at[0].toFixed(5)}` : L(lang, "Toque el mapa donde es el trabajo.", "Tap the map where the job is.")}</p>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- residents' requests

function Requests({ lang, board, reload }: { lang: Lang; board: BoardData; reload: () => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const jobsById = useMemo(() => new Map(board.jobs.map((j) => [j.id, j])), [board.jobs]);
  const decline = async (id: string) => {
    const answer = window.prompt(L(lang, "¿Qué le respondemos al vecino?", "What do we tell the resident?"), L(lang, "Gracias por avisar. Esto no le toca al refugio; lo pasamos a la municipalidad.", "Thanks for letting us know. This isn't the refuge's to handle; we've passed it to the municipality."));
    if (answer === null) return;
    setBusy(id);
    await api("request", { id, action: "decline", answer }).catch(() => null);
    setBusy(null);
    reload();
  };
  return (
    <div className="space-y-5">
      <h1 className="text-[30px] font-bold">{L(lang, "Reportes de vecinos", "Residents' requests")}</h1>
      <p className="max-w-[760px] text-[16px] text-muted-foreground">
        {L(lang, "Cada reporte llega con un borrador de trabajo ya hecho: el tipo, la prioridad, cómo llegar, el equipo, el estimado y quién debería ir. Si hay texto o voz, la IA escribe un resumen. Usted decide.", "Every request arrives with a draft job already made: the type, priority, how to get there, kit, estimate and who should go. With words or a voice note, AI writes a summary. You decide.")}
      </p>
      <div className="grid gap-3">
        {board.requests.map((r) => {
          const j = r.jobId ? jobsById.get(r.jobId) : null;
          return (
            <Panel key={r.id}>
              <div className="flex flex-wrap items-start gap-4 p-5">
                <div className="min-w-[260px] flex-1">
                  <div className="flex flex-wrap items-baseline gap-2">
                    <span className="text-[17px] font-bold">{tr(lang, REQUEST_NAME[r.kind as RequestKind] ?? REQUEST_NAME.other)}</span>
                    <span className="text-[14px] text-muted-foreground">
                      {r.userName.replace(" (demo)", "")}, {r.community}, {r.place}, {fmtWhen(lang, r.createdAt)}
                    </span>
                  </div>
                  <p className="mt-1 text-[15px]">{r.text || r.transcript}</p>
                  {r.summary && <p className="mt-1 text-[14px] text-muted-foreground">{L(lang, "Resumen con IA:", "AI summary:")} {tr(lang, r.summary)}</p>}
                  {r.answer && <p className="mt-2 rounded-xl bg-action-wash px-3 py-2 text-[14px]">{L(lang, "Respuesta:", "Answer:")} {r.answer}</p>}
                </div>
                <div className="flex shrink-0 flex-col items-end gap-2">
                  {j && (
                    <a href={`/ops/jobs/${j.code}`} className="flex items-center gap-2">
                      <span className="font-mono text-[13px]">{j.code}</span>
                      <StageChip lang={lang} stage={j.status} />
                    </a>
                  )}
                  {r.status === "declined" && <span className="text-[14px] text-muted-foreground">{L(lang, "No corresponde", "Not for us")}</span>}
                  {(r.status === "new" || (j && j.status === "draft")) && (
                    <Btn small kind="quiet" onClick={() => decline(r.id)} disabled={busy === r.id}>
                      {L(lang, "No nos corresponde", "Not ours to handle")}
                    </Btn>
                  )}
                </div>
              </div>
            </Panel>
          );
        })}
      </div>
    </div>
  );
}

export { JobCard };
