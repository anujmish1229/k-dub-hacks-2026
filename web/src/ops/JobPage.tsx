// /ops/jobs/<code>: one job, everything about it. What to do and why, where and how to get there (with what this
// pass's radar and the forecast say about the trip), the kit, how long, what it costs, who should go and why, what
// happened, and the report.
import { useState } from "react";
import { api, useApi } from "./api";
import { useAccess, useWeek, WMO_WORD } from "./conditions";
import { JobsMap } from "./JobsMap";
import {
  ACCESS_NAME,
  CERT_NAME,
  JOB_TYPES,
  money,
  PRIORITY_NAME,
  REQUEST_NAME,
  suggestCrew,
  TEMPLATES,
  todayCR,
  tr,
  weatherBlocks,
  hourLabel,
  type Access,
  type JobType,
  type Lang,
  type Priority,
  type RequestKind,
} from "./model";
import type { Job, JobDetail } from "./types";
import { Btn, Code, EVENT_NAME, Fail, Field, fmtDay, fmtWhen, inputCls, L, Loading, Mono, Panel, PriorityChip, StageChip } from "./ui";

const SOURCE_NAME: Record<Job["source"], { es: string; en: string }> = {
  request: { es: "Reporte de un vecino", en: "A resident's request" },
  flag: { es: "Señal del radar", en: "A radar flag" },
  pass: { es: "Paso del radar", en: "A radar pass" },
  water_risk: { es: "Mapa de riesgo de agua potable", en: "The drinking-water risk map" },
  manual: { es: "Creado a mano en la oficina", en: "Made by hand at the office" },
};
const OUTCOME_NAME = {
  confirmed: { es: "Confirmado en el terreno", en: "Confirmed on the ground" },
  not_confirmed: { es: "No se confirmó", en: "Not confirmed" },
  needs_follow_up: { es: "Necesita seguimiento", en: "Needs follow-up" },
} as const;

export function ReportView({ lang, job, photos }: { lang: Lang; job: Job; photos: { id: string }[] }) {
  const r = job.report;
  if (!r) return null;
  const t = TEMPLATES[job.type];
  const ai = new Set(r.ai ?? []);
  return (
    <div className="space-y-3 p-5">
      <div className="flex flex-wrap items-center gap-2">
        <span className={`rounded-full px-3 py-1 text-[14px] font-bold ${r.outcome === "needs_follow_up" ? "bg-warn-wash text-foreground" : r.outcome === "not_confirmed" ? "bg-secondary" : "bg-action-wash text-action-deep"}`}>{tr(lang, OUTCOME_NAME[r.outcome ?? "confirmed"])}</span>
        {ai.size > 0 && <span className="rounded-full bg-secondary px-2.5 py-0.5 text-[13px]">{L(lang, "Llenado desde una nota de voz, confirmado por quien fue", "Filled from a voice note, confirmed by the person who went")}</span>}
      </div>
      {r.note && <p className="text-[16px] leading-relaxed">{r.note}</p>}
      {t.measures.length > 0 && r.measures && (
        <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-[15px] sm:grid-cols-3">
          {t.measures
            .filter((m) => r.measures![m.key] !== undefined)
            .map((m) => {
              const v = r.measures![m.key];
              const shown = m.kind === "number" ? `${v} ${m.unit}` : tr(lang, m.choices.find((c) => c.v === v)?.label ?? { es: String(v), en: String(v) });
              return (
                <div key={m.key}>
                  <dt className="text-[13px] text-muted-foreground">
                    {tr(lang, m.label)}
                    {ai.has(`measure:${m.key}`) && <span className="ml-1 text-[12px]">(IA)</span>}
                  </dt>
                  <dd className="font-bold">{shown}</dd>
                </div>
              );
            })}
          {r.radar && (
            <div>
              <dt className="text-[13px] text-muted-foreground">{L(lang, "El radar en ese punto", "The radar at that spot")}</dt>
              <dd className="font-bold">{r.radar === "open" ? L(lang, "Agua abierta", "Open water") : r.radar === "veg" ? L(lang, "Agua bajo plantas", "Water under plants") : L(lang, "Seco", "Dry")}</dd>
            </div>
          )}
        </dl>
      )}
      {r.materialsUsed && r.materialsUsed.length > 0 && (
        <p className="text-[14px] text-muted-foreground">
          {L(lang, "Usó:", "Used:")} {r.materialsUsed.map((m) => `${m.qty} ${m.id}`).join(", ")}
        </p>
      )}
      {r.transcript && (
        <details className="text-[14px]">
          <summary className="cursor-pointer text-muted-foreground">{L(lang, "Lo que dijo, palabra por palabra", "What they said, word for word")}</summary>
          <p className="mt-2 rounded-xl bg-panel-2 p-3 italic">{r.transcript}</p>
        </details>
      )}
      {photos.length > 0 && <Photos lang={lang} ids={photos.map((p) => p.id)} />}
    </div>
  );
}

export function Photos({ lang, ids }: { lang: Lang; ids: string[] }) {
  const [srcs, setSrcs] = useState<Record<string, string>>({});
  return (
    <div className="flex flex-wrap gap-2">
      {ids.map((id) =>
        srcs[id] ? (
          <img key={id} src={srcs[id]} alt={L(lang, "Foto del campo", "Field photo")} className="h-36 rounded-xl object-cover" />
        ) : (
          <button key={id} type="button" onClick={() => api<{ data: string }>("attachment", undefined, { id }).then((r) => setSrcs((s) => ({ ...s, [id]: r.data })))} className="grid h-36 w-44 place-items-center rounded-xl border border-dashed border-border-strong text-[14px] text-muted-foreground hover:border-foreground">
            {L(lang, "Ver foto", "Show photo")}
          </button>
        ),
      )}
    </div>
  );
}

export default function JobPage({ lang, code }: { lang: Lang; code: string }) {
  const { data, error, reload } = useApi<JobDetail>("job", { id: code });
  const week = useWeek();
  const access = useAccess(data ? [data.job] : null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [edit, setEdit] = useState(false);
  const [crewPick, setCrewPick] = useState<string>("");
  const [datePick, setDatePick] = useState<string>("");
  const [answer, setAnswer] = useState<string | null>(null);

  if (error) return <Fail lang={lang} code={error.code} />;
  if (!data) return <Loading lang={lang} />;
  const { job, events, request, crews, resources, photos } = data;
  const t = TEMPLATES[job.type];
  const act = async (action: string, extra: Record<string, unknown> = {}) => {
    setBusy(true);
    setMsg(null);
    try {
      await api("job", { id: job.id, action, ...extra });
      reload();
    } catch (e) {
      setMsg(String((e as Error).message));
    }
    setBusy(false);
  };
  const load: Record<string, number> = {};
  const ranked = suggestCrew(job, crews.map((c) => ({ id: c.id, name: c.name, certs: c.certs, base: c.baseAt, shiftStart: c.shiftStart, shiftEnd: c.shiftEnd, days: c.days, status: c.status, active: c.active })), load, datePick || job.date || undefined);
  const crewOf = (id: string | null) => crews.find((c) => c.id === id);
  const w = week?.find((x) => x.date === (datePick || job.date || todayCR()));
  const blocked = weatherBlocks(job.access, w);
  const a = access?.[job.id];
  const pick = crewPick || job.crewId || job.auto?.suggested || ranked.find((r) => !r.missing.length)?.crewId || "";
  const defaultAnswer =
    job.report?.outcome === "confirmed"
      ? L(lang, `Lo revisamos el ${fmtDay(lang, job.date)}: ${job.report.note ?? ""}`, `We checked it on ${fmtDay(lang, job.date)}: ${job.report.note ?? ""}`)
      : L(lang, `Lo revisamos el ${fmtDay(lang, job.date)}. ${job.report?.note ?? ""}`, `We checked it on ${fmtDay(lang, job.date)}. ${job.report?.note ?? ""}`);

  return (
    <div className="space-y-6">
      <div>
        <a href="/ops/jobs" className="text-[14px] text-muted-foreground underline">
          {L(lang, "Todos los trabajos", "All jobs")}
        </a>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <Code>{job.code}</Code>
          <StageChip lang={lang} stage={job.status} />
          <PriorityChip lang={lang} p={job.priority} />
        </div>
        <h1 className="mt-1 text-[30px] font-bold leading-tight">
          {tr(lang, t.name)}: {job.place}
        </h1>
        {job.summary && <p className="mt-2 max-w-[820px] text-[17px] leading-relaxed text-muted-foreground">{job.summary}</p>}
      </div>

      {msg && <p className="rounded-xl bg-danger-wash px-4 py-3 text-danger">{msg}</p>}

      {/* the next decision, whatever the stage */}
      <Panel className="border-foreground">
        <div className="flex flex-wrap items-center gap-4 p-5">
          {job.status === "draft" && (
            <>
              <p className="min-w-[240px] flex-1 text-[16px]">
                {L(lang, "Borrador. Revise el estimado y apruébelo para que se pueda ofrecer.", "A draft. Check the estimate and approve it so it can be offered.")}
                {job.auto?.by && <span className="text-muted-foreground"> {job.auto.by === "ai" ? L(lang, "Lo armó Town Lens con IA a partir del reporte.", "Town Lens drafted it with AI from the request.") : L(lang, "Lo armó Town Lens automáticamente.", "Town Lens drafted it automatically.")}</span>}
              </p>
              {job.auto?.suggested && (
                <p className="w-full text-[14px] text-muted-foreground md:order-last">
                  {L(lang, "Sugerido para ir:", "Suggested to go:")} <span className="font-bold text-foreground">{crewOf(job.auto.suggested)?.name.replace(" (demo)", "")}</span>
                  {job.auto.reasons?.length ? ` (${job.auto.reasons.map((x) => tr(lang, x)).join(", ")})` : ""}
                </p>
              )}
              <Btn onClick={() => act("approve")} disabled={busy}>
                {L(lang, `Aprobar ${job.estimate ? money(job.estimate.total, job.estimate.currency) : ""}`, `Approve ${job.estimate ? money(job.estimate.total, job.estimate.currency) : ""}`)}
              </Btn>
              <Btn kind="danger" onClick={() => act("cancel")} disabled={busy}>
                {L(lang, "Descartar", "Discard")}
              </Btn>
            </>
          )}
          {(job.status === "open" || job.status === "offered" || job.status === "scheduled") && (
            <div className="w-full">
              <p className="text-[16px]">
                {job.status === "open"
                  ? L(lang, "Aprobado. ¿Quién va, y cuándo?", "Approved. Who goes, and when?")
                  : job.status === "offered"
                    ? L(lang, `Ofrecido a ${crewOf(job.crewId)?.name.replace(" (demo)", "")}, esperando que acepte en su teléfono.`, `Offered to ${crewOf(job.crewId)?.name.replace(" (demo)", "")}, waiting for them to accept on their phone.`)
                    : L(lang, `${crewOf(job.crewId)?.name.replace(" (demo)", "")} lo aceptó para el ${fmtDay(lang, job.date)}${job.startHour !== null ? ` a las ${hourLabel(job.startHour)}` : ""}.`, `${crewOf(job.crewId)?.name.replace(" (demo)", "")} accepted it for ${fmtDay(lang, job.date)}${job.startHour !== null ? ` at ${hourLabel(job.startHour)}` : ""}.`)}
              </p>
              <div className="mt-3 grid gap-3 md:grid-cols-[1fr_180px_auto_auto] md:items-end">
                <Field label={L(lang, "Persona", "Person")}>
                  <select className={inputCls} value={pick} onChange={(e) => setCrewPick(e.target.value)}>
                    {ranked.map((r) => {
                      const c = crewOf(r.crewId)!;
                      return (
                        <option key={r.crewId} value={r.crewId}>
                          {c.name.replace(" (demo)", "")}
                          {r.missing.length ? ` (${L(lang, "le falta", "missing")}: ${r.missing.map((m) => tr(lang, CERT_NAME[m]).toLowerCase()).join(", ")})` : r.crewId === ranked[0].crewId ? ` (${L(lang, "sugerido", "suggested")})` : ""}
                        </option>
                      );
                    })}
                  </select>
                </Field>
                <Field label={L(lang, "Día", "Day")}>
                  <input type="date" className={inputCls} value={datePick || job.date || ""} min={todayCR()} onChange={(e) => setDatePick(e.target.value)} />
                </Field>
                <Btn onClick={() => act("offer", { crewId: pick, date: datePick || job.date || todayCR() })} disabled={busy || !pick}>
                  {L(lang, "Ofrecer", "Offer")}
                </Btn>
                <Btn kind="secondary" onClick={() => act("assign", { crewId: pick, date: datePick || job.date || todayCR() })} disabled={busy || !pick}>
                  {L(lang, "Asignar directo", "Assign directly")}
                </Btn>
              </div>
              {pick && (
                <p className="mt-2 text-[14px] text-muted-foreground">
                  {L(lang, "Por qué:", "Why:")} {ranked.find((r) => r.crewId === pick)?.reasons.map((x) => tr(lang, x)).join(", ")}.
                </p>
              )}
            </div>
          )}
          {job.status === "in_progress" && (
            <p className="text-[16px]">
              {L(lang, `${crewOf(job.crewId)?.name.replace(" (demo)", "")} está en el campo.`, `${crewOf(job.crewId)?.name.replace(" (demo)", "")} is in the field.`)} <span className="text-muted-foreground">{L(lang, "El informe aparece aquí en cuanto lo mande.", "The report shows here as soon as they send it.")}</span>
            </p>
          )}
          {job.status === "done" && (
            <div className="w-full">
              <p className="text-[16px]">{L(lang, "Llegó el informe de campo. Revíselo y ciérrelo: la respuesta le llega a quien avisó.", "The field report is in. Review and close it: the answer goes to whoever asked.")}</p>
              {job.requestId && (
                <textarea className={`${inputCls} mt-3 min-h-[80px] py-2`} value={answer ?? defaultAnswer} onChange={(e) => setAnswer(e.target.value)} aria-label={L(lang, "Respuesta al vecino", "Answer to the resident")} />
              )}
              <div className="mt-3 flex flex-wrap gap-3">
                <Btn onClick={() => act("verify", { answer: answer ?? defaultAnswer })} disabled={busy}>
                  {job.requestId ? L(lang, "Cerrar y responder", "Close and answer") : L(lang, "Cerrar", "Close")}
                </Btn>
                <Btn kind="secondary" onClick={() => act("reopen", { note: L(lang, "Hace falta volver", "Needs another visit") })} disabled={busy}>
                  {L(lang, "Hace falta volver", "Needs another visit")}
                </Btn>
              </div>
            </div>
          )}
          {job.status === "verified" && <p className="text-[16px]">{L(lang, "Cerrado. Quedó en el registro.", "Closed. It's in the record.")}</p>}
          {job.status === "cancelled" && (
            <>
              <p className="flex-1 text-[16px]">{L(lang, "Cancelado.", "Cancelled.")}</p>
              <Btn kind="secondary" onClick={() => act("reopen")} disabled={busy}>
                {L(lang, "Reabrir", "Reopen")}
              </Btn>
            </>
          )}
        </div>
      </Panel>

      <div className="grid gap-6 lg:grid-cols-[1fr_420px]">
        <div className="space-y-6">
          <Panel title={L(lang, "Qué hay que hacer", "What to do")}>
            <ol className="space-y-2 p-5">
              {t.scope.map((s, i) => (
                <li key={i} className="flex gap-3 text-[16px] leading-snug">
                  <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full border border-border-strong font-mono text-[12px]">{i + 1}</span>
                  {tr(lang, s)}
                </li>
              ))}
              {job.scopeExtra.map((s, i) => (
                <li key={`x${i}`} className="flex gap-3 text-[16px] leading-snug">
                  <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full border border-border-strong font-mono text-[12px]">{t.scope.length + i + 1}</span>
                  {s}
                </li>
              ))}
            </ol>
            <div className="border-t border-border px-5 py-3 text-[14px] text-muted-foreground">
              {L(lang, "De dónde salió:", "Where it came from:")} <span className="font-bold text-foreground">{tr(lang, SOURCE_NAME[job.source])}</span>
              {job.sourceRef && (
                <>
                  {" "}
                  <Code>{job.sourceRef}</Code>
                </>
              )}
              {job.source === "flag" && <span>. {L(lang, "Las señales de este paso son ejemplos rotulados: el detector no encontró ninguna.", "This pass's flags are labelled examples: the detector found none.")}</span>}
              {job.source === "water_risk" && <span>. {L(lang, "El mapa marca factores de riesgo, no es una prueba: por eso hay que ir a medir.", "The map shows risk factors, not a test: that's why someone has to go and measure.")}</span>}
            </div>
          </Panel>

          {request && (
            <Panel title={L(lang, "El reporte", "The request")}>
              <div className="space-y-2 p-5">
                <div className="flex flex-wrap items-baseline gap-2">
                  <span className="font-bold">{tr(lang, REQUEST_NAME[request.kind as RequestKind] ?? REQUEST_NAME.other)}</span>
                  <span className="text-[14px] text-muted-foreground">
                    {request.userName.replace(" (demo)", "")}, {request.community}, {fmtWhen(lang, request.createdAt)}
                  </span>
                </div>
                {request.text && <p className="text-[16px]">“{request.text}”</p>}
                {request.transcript && <p className="text-[15px] italic text-muted-foreground">{L(lang, "Nota de voz:", "Voice note:")} “{request.transcript}”</p>}
                {request.summary && <p className="text-[14px] text-muted-foreground">{L(lang, "Resumen con IA:", "AI summary:")} {tr(lang, request.summary)}</p>}
                {request.answer && <p className="rounded-xl bg-action-wash p-3 text-[15px]">{L(lang, "Respuesta:", "Answer:")} {request.answer}</p>}
              </div>
            </Panel>
          )}

          {job.report && (
            <Panel title={L(lang, "Informe de campo", "Field report")}>
              <ReportView lang={lang} job={job} photos={photos} />
            </Panel>
          )}

          <Panel title={L(lang, "Historial", "Timeline")}>
            <ol className="relative space-y-0 p-5">
              {events.map((e, i) => (
                <li key={e.id} className="relative flex gap-4 pb-4 last:pb-0">
                  {i < events.length - 1 && <span className="absolute left-[5px] top-4 h-full w-px bg-border-strong" aria-hidden />}
                  <span className={`relative mt-1.5 size-[11px] shrink-0 rounded-full ${e.kind === "done" || e.kind === "verified" ? "bg-action" : "border-2 border-foreground bg-panel"}`} aria-hidden />
                  <div className="min-w-0 text-[15px]">
                    <span className="font-bold">{tr(lang, EVENT_NAME[e.kind] ?? { es: e.kind, en: e.kind })}</span>
                    {e.userName && <span className="text-muted-foreground">, {e.userName.replace(" (demo)", "")}</span>}
                    {!e.userName && e.kind === "created" && <span className="text-muted-foreground">, Town Lens</span>}
                    <span className="ml-2 text-[13px] text-muted-foreground">{new Date(e.at).toLocaleString(lang === "es" ? "es-CR" : "en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span>
                    {e.note && <p className="mt-0.5 text-muted-foreground">{e.note}</p>}
                    {e.data?.auto === "plan" && <span className="rounded-full bg-secondary px-2 text-[12px]">{L(lang, "plan automático", "auto plan")}</span>}
                  </div>
                </li>
              ))}
            </ol>
          </Panel>
        </div>

        <div className="space-y-6">
          <Panel title={L(lang, "Dónde", "Where")}>
            <div className="p-3">
              <JobsMap lang={lang} jobs={[job]} focus={job} alt={L(lang, `Mapa de ${job.place}`, `Map of ${job.place}`)} />
            </div>
            <div className="space-y-2 px-5 pb-4 text-[15px]">
              <p>
                <span className="font-bold">{tr(lang, ACCESS_NAME[job.access])}</span>
                {", "}
                <Mono>{job.travelKm}</Mono> {L(lang, "km ida y vuelta (aprox.)", "km there and back (approx.)")}
                {", "}
                <a className="underline" href={`https://www.google.com/maps/search/?api=1&query=${job.at[1]},${job.at[0]}`} target="_blank" rel="noreferrer">
                  {L(lang, "abrir en el mapa", "open in maps")}
                </a>
              </p>
              {job.access === "boat" && a && (
                <p className={a.boatOk ? "" : "font-bold text-dry"}>
                  {a.boatOk
                    ? L(lang, `El último paso del radar ve agua ${a.waterKm ? `a ${a.waterKm.toFixed(1)} km` : "en el punto"}: la lancha debería llegar. El radar no mide la profundidad.`, `The latest radar pass sees water ${a.waterKm ? `${a.waterKm.toFixed(1)} km away` : "at the spot"}: a boat should get there. Radar doesn't measure depth.`)
                    : L(lang, `El último paso del radar no ve agua cerca${a.waterKm !== null ? ` (la más cercana a ${a.waterKm.toFixed(1)} km)` : ""}. Mejor por camino o a pie.`, `The latest radar pass sees no water nearby${a.waterKm !== null ? ` (the nearest is ${a.waterKm.toFixed(1)} km away)` : ""}. Better by road or on foot.`)}
                </p>
              )}
              {w && (
                <p className={blocked ? "font-bold text-danger" : "text-muted-foreground"}>
                  {fmtDay(lang, w.date)}: {WMO_WORD(w.code, lang === "es")}, {w.popMax}% {L(lang, "lluvia", "rain")}, {Math.round(w.windMax)} km/h, {Math.round(w.tMax)} °C.
                  {blocked ? ` ${tr(lang, blocked)}.` : ""}
                </p>
              )}
            </div>
          </Panel>

          <Panel title={L(lang, "Estimado", "Estimate")} action={<Btn kind="quiet" small onClick={() => setEdit((e) => !e)}>{edit ? L(lang, "Cerrar", "Close") : L(lang, "Editar el trabajo", "Edit the job")}</Btn>}>
            {edit ? (
              <EditJob lang={lang} job={job} resources={resources} onSaved={() => (setEdit(false), reload())} />
            ) : (
              job.estimate && (
                <div className="p-5">
                  <p className="text-[15px] text-muted-foreground">
                    {job.estimate.people} {L(lang, job.estimate.people > 1 ? "personas" : "persona", job.estimate.people > 1 ? "people" : "person")}, {job.estimate.onSiteH} h {L(lang, "en el sitio", "on site")} + {job.estimate.travelH} h {L(lang, "de viaje", "travel")}
                  </p>
                  <table className="mt-3 w-full text-[15px]">
                    <tbody className="divide-y divide-border">
                      {job.estimate.lines.map((l, i) => (
                        <tr key={i}>
                          <td className="py-2">{tr(lang, l.label)}</td>
                          <td className="py-2 text-right font-mono text-[14px] text-muted-foreground">
                            {l.qty} {l.unit}
                          </td>
                          <td className="py-2 text-right font-mono tabular-nums">{money(l.amount, job.estimate!.currency)}</td>
                        </tr>
                      ))}
                      <tr>
                        <td className="pt-2 font-bold">{L(lang, "Total", "Total")}</td>
                        <td />
                        <td className="pt-2 text-right font-mono font-bold tabular-nums">{money(job.estimate.total, job.estimate.currency)}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              )
            )}
          </Panel>

          <Panel title={L(lang, "Para llevar", "Kit to take")}>
            <ul className="divide-y divide-border">
              {job.materials.map((m) => {
                const r = resources.find((x) => x.id === m.id);
                const shortBy = r && r.kind === "consumable" && r.qty < m.qty;
                return (
                  <li key={m.id} className="flex items-center gap-3 px-5 py-2.5 text-[15px]">
                    <span className="flex-1">{r?.name ?? m.id}</span>
                    <Mono>{m.qty}</Mono>
                    <span className={`w-24 text-right text-[13px] ${shortBy ? "font-bold text-danger" : "text-muted-foreground"}`}>{r ? L(lang, `hay ${r.qty}`, `${r.qty} in stock`) : ""}</span>
                  </li>
                );
              })}
              {job.access === "boat" && (
                <li className="px-5 py-2.5 text-[15px]">
                  {resources.find((r) => r.id === job.boatId)?.name ?? L(lang, "Una lancha", "A boat")}
                  {resources.find((r) => r.id === job.boatId)?.status === "maintenance" && <span className="ml-2 font-bold text-danger">{L(lang, "en mantenimiento", "in maintenance")}</span>}
                </li>
              )}
              {t.certs.length > 0 && (
                <li className="px-5 py-2.5 text-[14px] text-muted-foreground">
                  {L(lang, "Quien vaya necesita:", "Whoever goes needs:")} {t.certs.map((c) => tr(lang, CERT_NAME[c]).toLowerCase()).join(", ")}
                </li>
              )}
            </ul>
          </Panel>
        </div>
      </div>
    </div>
  );
}

function EditJob({ lang, job, resources, onSaved }: { lang: Lang; job: Job; resources: JobDetail["resources"]; onSaved: () => void }) {
  const [f, setF] = useState({ type: job.type, priority: job.priority, access: job.access, place: job.place, summary: job.summary, durationH: job.durationH, people: job.people, materials: job.materials, extra: job.scopeExtra.join("\n") });
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    await api("job", { id: job.id, action: "edit", ...f, scopeExtra: f.extra.split("\n").map((s) => s.trim()).filter(Boolean) }).catch(() => null);
    setBusy(false);
    onSaved();
  };
  return (
    <div className="space-y-3 p-5">
      <div className="grid grid-cols-2 gap-3">
        <Field label={L(lang, "Tipo", "Type")}>
          <select className={inputCls} value={f.type} onChange={(e) => setF({ ...f, type: e.target.value as JobType })}>
            {JOB_TYPES.map((t) => (
              <option key={t} value={t}>
                {tr(lang, TEMPLATES[t].name)}
              </option>
            ))}
          </select>
        </Field>
        <Field label={L(lang, "Prioridad", "Priority")}>
          <select className={inputCls} value={f.priority} onChange={(e) => setF({ ...f, priority: e.target.value as Priority })}>
            {(["urgent", "high", "normal", "low"] as const).map((p) => (
              <option key={p} value={p}>
                {tr(lang, PRIORITY_NAME[p])}
              </option>
            ))}
          </select>
        </Field>
        <Field label={L(lang, "Cómo llegar", "How to get there")}>
          <select className={inputCls} value={f.access} onChange={(e) => setF({ ...f, access: e.target.value as Access })}>
            {(["boat", "road", "foot"] as const).map((x) => (
              <option key={x} value={x}>
                {tr(lang, ACCESS_NAME[x])}
              </option>
            ))}
          </select>
        </Field>
        <Field label={L(lang, "Horas en el sitio", "Hours on site")}>
          <input type="number" min={0.25} max={12} step={0.25} className={inputCls} value={f.durationH} onChange={(e) => setF({ ...f, durationH: Number(e.target.value) })} />
        </Field>
        <Field label={L(lang, "Personas", "People")}>
          <input type="number" min={1} max={6} className={inputCls} value={f.people} onChange={(e) => setF({ ...f, people: Number(e.target.value) })} />
        </Field>
        <Field label={L(lang, "Lugar", "Place")}>
          <input className={inputCls} value={f.place} onChange={(e) => setF({ ...f, place: e.target.value })} />
        </Field>
      </div>
      <Field label={L(lang, "Resumen", "Summary")}>
        <textarea className={`${inputCls} min-h-[70px] py-2`} value={f.summary} onChange={(e) => setF({ ...f, summary: e.target.value })} />
      </Field>
      <Field label={L(lang, "Tareas extra, una por línea", "Extra tasks, one per line")}>
        <textarea className={`${inputCls} min-h-[60px] py-2`} value={f.extra} onChange={(e) => setF({ ...f, extra: e.target.value })} />
      </Field>
      <div>
        <div className="mb-1 text-[14px] font-bold">{L(lang, "Materiales", "Materials")}</div>
        {resources
          .filter((r) => r.kind === "consumable" || r.kind === "kit" || r.kind === "safety")
          .map((r) => {
            const q = f.materials.find((m) => m.id === r.id)?.qty ?? 0;
            return (
              <label key={r.id} className="flex items-center gap-3 py-1 text-[14px]">
                <span className="flex-1">{r.name}</span>
                <input
                  type="number"
                  min={0}
                  max={50}
                  className={`${inputCls} !min-h-[34px] !w-20 shrink-0`}
                  value={q}
                  onChange={(e) => {
                    const n = Math.max(0, Number(e.target.value));
                    setF({ ...f, materials: [...f.materials.filter((m) => m.id !== r.id), ...(n ? [{ id: r.id, qty: n }] : [])] });
                  }}
                />
              </label>
            );
          })}
      </div>
      <Btn onClick={save} disabled={busy}>
        {L(lang, "Guardar y recalcular", "Save and recalculate")}
      </Btn>
    </div>
  );
}
