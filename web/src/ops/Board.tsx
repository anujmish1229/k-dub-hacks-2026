// /ops: the refuge office's board. Everything at a glance, in the order a coordinator works through it: what came
// in, what's waiting for a decision, who's out today, what the week allows, what's running out, and what the ground
// has told the record.
import { useMemo, useState } from "react";
import { api } from "./api";
import { FieldVsRadar, WorkFlow } from "./charts";
import { useWeek, WMO_WORD } from "./conditions";
import { addDays, BOAT_WIND_MAX, CERT_NAME, CREW_STATUS_NAME, money, REQUEST_NAME, STAGE_NAME, TEMPLATES, todayCR, tr, type Lang, type RequestKind, type Stage } from "./model";
import type { Board as BoardData, Job } from "./types";
import { Btn, Code, EVENT_NAME, fmtDay, fmtWhen, L, Mono, Panel, PriorityChip, StageChip } from "./ui";

const COLUMNS: Stage[] = ["draft", "open", "offered", "scheduled", "in_progress", "done"];

export function JobCard({ lang, j, selectable, selected, onSelect }: { lang: Lang; j: Job; selectable?: boolean; selected?: boolean; onSelect?: (v: boolean) => void }) {
  return (
    <div className={`relative rounded-xl border bg-panel p-3 transition-colors hover:border-foreground ${selected ? "border-foreground" : "border-border"}`}>
      {selectable && (
        <input
          type="checkbox"
          checked={selected}
          onChange={(e) => onSelect?.(e.target.checked)}
          aria-label={L(lang, `Elegir ${j.code}`, `Select ${j.code}`)}
          className="absolute right-3 top-3 z-10 size-4 accent-[var(--action)]"
        />
      )}
      <a href={`/ops/jobs/${j.code}`} className="block">
        <div className="flex items-center gap-2 pr-6">
          <Code>{j.code}</Code>
          <PriorityChip lang={lang} p={j.priority} />
        </div>
        <div className="mt-1 text-[15px] font-bold leading-snug">{tr(lang, TEMPLATES[j.type].name)}</div>
        <div className="text-[14px] leading-snug text-muted-foreground">{j.place}</div>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-muted-foreground">
          {j.crewName && <span>{j.crewName.replace(" (demo)", "")}</span>}
          {j.date && <span>{fmtDay(lang, j.date)}</span>}
          {j.status === "draft" && j.estimate && <Mono>{money(j.estimate.total, j.estimate.currency)}</Mono>}
          {j.auto?.by && j.status === "draft" && <span className="rounded-full bg-secondary px-2">{j.auto.by === "ai" ? L(lang, "borrador con IA", "AI draft") : L(lang, "borrador automático", "auto draft")}</span>}
        </div>
      </a>
    </div>
  );
}

export default function Board({ lang, board, reload }: { lang: Lang; board: BoardData; reload: () => void }) {
  const [stage, setStage] = useState<Stage | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const week = useWeek();
  const today = todayCR();
  const jobs = board.jobs.filter((j) => j.status !== "cancelled");
  const drafts = jobs.filter((j) => j.status === "draft");
  const newReqs = board.requests.filter((r) => r.status === "new" || (r.status === "job" && r.jobStatus === "draft"));
  const inField = board.crews.filter((c) => c.status === "en_route" || c.status === "on_site");
  const toReview = jobs.filter((j) => j.status === "done");
  const low = board.resources.filter((r) => r.kind === "consumable" || r.kind === "safety" || r.kind === "kit").filter((r) => r.qty < r.minQty);
  const down = board.resources.filter((r) => r.status === "maintenance");

  // what this week's jobs will take off the shelf, against what's on it
  const need = useMemo(() => {
    const m = new Map<string, number>();
    for (const j of jobs) if (["open", "offered", "scheduled", "in_progress"].includes(j.status)) for (const x of j.materials) m.set(x.id, (m.get(x.id) ?? 0) + x.qty);
    return m;
  }, [jobs]);
  const short = board.resources.filter((r) => r.kind === "consumable" && (need.get(r.id) ?? 0) > r.qty);

  const sentence = [
    newReqs.length && L(lang, `${newReqs.length} reporte${newReqs.length > 1 ? "s" : ""} nuevo${newReqs.length > 1 ? "s" : ""}`, `${newReqs.length} new request${newReqs.length > 1 ? "s" : ""}`),
    drafts.length && L(lang, `${drafts.length} estimado${drafts.length > 1 ? "s" : ""} por aprobar`, `${drafts.length} estimate${drafts.length > 1 ? "s" : ""} to approve`),
    inField.length && L(lang, `${inField.length} persona${inField.length > 1 ? "s" : ""} en el campo`, `${inField.length} ${inField.length > 1 ? "people" : "person"} in the field`),
    toReview.length && L(lang, `${toReview.length} informe${toReview.length > 1 ? "s" : ""} por revisar`, `${toReview.length} report${toReview.length > 1 ? "s" : ""} to review`),
  ].filter(Boolean) as string[];

  const shown = stage ? jobs.filter((j) => j.status === stage) : jobs;
  const approve = async (ids: string[]) => {
    setBusy(true);
    await api("batch", { action: "approve", ids }).catch(() => null);
    setPicked(new Set());
    setBusy(false);
    reload();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end gap-4">
        <div className="min-w-0 flex-1">
          <h1 className="text-[30px] font-bold leading-tight">{L(lang, "Hoy en la oficina de campo", "Today at the field office")}</h1>
          <p className="mt-1 text-[17px] text-muted-foreground">
            {fmtDay(lang, today, { weekday: "long", day: "numeric", month: "long" })}. {sentence.length ? `${sentence.join(", ")}.` : L(lang, "Nada esperando.", "Nothing waiting.")}
            {(low.length > 0 || short.length > 0) && <span className="text-danger"> {L(lang, "Hay equipo por reponer.", "Some supplies need restocking.")}</span>}
          </p>
        </div>
        <Btn kind="secondary" href="/ops/schedule">
          {L(lang, "Planear la semana", "Plan the week")}
        </Btn>
        <Btn href="/ops/jobs/new">{L(lang, "Nuevo trabajo", "New job")}</Btn>
      </div>

      <Panel title={L(lang, "Cómo se mueve el trabajo", "How the work moves")} action={stage && <Btn kind="quiet" small onClick={() => setStage(null)}>{L(lang, "Ver todo", "Show all")}</Btn>}>
        <WorkFlow lang={lang} jobs={jobs} active={stage} onPick={setStage} />
      </Panel>

      <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
        <Panel
          title={stage ? tr(lang, STAGE_NAME[stage]) : L(lang, "Trabajos por etapa", "Jobs by stage")}
          action={
            picked.size > 0 && (
              <Btn small onClick={() => approve([...picked])} disabled={busy}>
                {L(lang, `Aprobar ${picked.size} estimado${picked.size > 1 ? "s" : ""}`, `Approve ${picked.size} estimate${picked.size > 1 ? "s" : ""}`)}
              </Btn>
            )
          }
        >
          {stage ? (
            <div className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3">
              {shown.map((j) => (
                <JobCard key={j.id} lang={lang} j={j} selectable={j.status === "draft"} selected={picked.has(j.id)} onSelect={(v) => setPicked((s) => (v ? new Set(s).add(j.id) : new Set([...s].filter((x) => x !== j.id))))} />
              ))}
              {!shown.length && <p className="text-muted-foreground">{L(lang, "Nada en esta etapa.", "Nothing at this stage.")}</p>}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <div className="grid min-w-[900px] grid-cols-6 gap-3 p-4">
                {COLUMNS.map((s) => {
                  const list = jobs.filter((j) => j.status === s);
                  return (
                    <div key={s} className="min-w-0">
                      <div className="mb-2 flex items-center gap-2">
                        <StageChip lang={lang} stage={s} />
                        <Mono className="text-[13px] text-muted-foreground">{list.length}</Mono>
                      </div>
                      <div className="space-y-2">
                        {list.slice(0, 6).map((j) => (
                          <JobCard key={j.id} lang={lang} j={j} selectable={s === "draft"} selected={picked.has(j.id)} onSelect={(v) => setPicked((x) => (v ? new Set(x).add(j.id) : new Set([...x].filter((y) => y !== j.id))))} />
                        ))}
                        {list.length > 6 && (
                          <button type="button" onClick={() => setStage(s)} className="text-[14px] underline">
                            {L(lang, `${list.length - 6} más`, `${list.length - 6} more`)}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </Panel>

        <Panel title={L(lang, "Reportes nuevos", "New requests")} action={<a className="text-[14px] underline" href="/ops/requests">{L(lang, "Todos", "All")}</a>}>
          <ul className="divide-y divide-border">
            {newReqs.slice(0, 6).map((r) => (
              <li key={r.id} className="px-5 py-3">
                <div className="flex items-baseline gap-2">
                  <span className="font-bold">{tr(lang, REQUEST_NAME[r.kind as RequestKind] ?? REQUEST_NAME.other)}</span>
                  <span className="ml-auto shrink-0 text-[13px] text-muted-foreground">{fmtWhen(lang, r.createdAt)}</span>
                </div>
                <div className="text-[14px] text-muted-foreground">
                  {r.userName.replace(" (demo)", "")}, {r.community}
                </div>
                <p className="mt-1 text-[14px] leading-snug">{r.summary ? tr(lang, r.summary) : r.text || r.transcript}</p>
                {r.jobCode && (
                  <a href={`/ops/jobs/${r.jobCode}`} className="mt-1.5 inline-block text-[14px] font-bold text-action underline-offset-4 hover:underline">
                    {L(lang, `Borrador ${r.jobCode} listo para revisar`, `Draft ${r.jobCode} ready to review`)}
                  </a>
                )}
              </li>
            ))}
            {!newReqs.length && <li className="px-5 py-4 text-muted-foreground">{L(lang, "Ningún reporte nuevo.", "No new requests.")}</li>}
          </ul>
        </Panel>
      </div>

      <div className="grid gap-6 lg:grid-cols-2 xl:grid-cols-3">
        <Panel title={L(lang, "El personal hoy", "Crew today")} action={<a className="text-[14px] underline" href="/ops/crews">{L(lang, "Personal", "Crew")}</a>}>
          <ul className="divide-y divide-border">
            {board.crews.map((c) => {
              const todays = jobs.filter((j) => j.crewId === c.id && j.date === today && ["scheduled", "in_progress", "done"].includes(j.status));
              const tone = c.status === "on_site" || c.status === "en_route" ? "bg-action text-white" : c.status === "off" ? "bg-secondary text-faint" : "border border-border-strong text-foreground";
              return (
                <li key={c.id} className="flex items-start gap-3 px-5 py-3">
                  <div className="min-w-0 flex-1">
                    <div className="font-bold">{c.name.replace(" (demo)", "")}</div>
                    <div className="text-[14px] text-muted-foreground">
                      {c.title}, {c.certs.map((x) => tr(lang, CERT_NAME[x]).toLowerCase()).join(", ")}
                    </div>
                    {c.current ? (
                      <a className="text-[14px] underline" href={`/ops/jobs/${c.current.code}`}>
                        {c.current.code} {c.current.place}
                      </a>
                    ) : (
                      todays.length > 0 && <div className="text-[14px]">{L(lang, `${todays.length} trabajo${todays.length > 1 ? "s" : ""} hoy`, `${todays.length} job${todays.length > 1 ? "s" : ""} today`)}</div>
                    )}
                  </div>
                  <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[13px] font-bold ${tone}`}>{tr(lang, CREW_STATUS_NAME[c.status])}</span>
                </li>
              );
            })}
          </ul>
        </Panel>

        <Panel title={L(lang, "La semana", "The week")} action={<a className="text-[14px] underline" href="/ops/schedule">{L(lang, "Planear", "Plan")}</a>}>
          <ul className="divide-y divide-border">
            {Array.from({ length: 7 }, (_, k) => addDays(today, k)).map((d) => {
              const w = week?.find((x) => x.date === d);
              const n = jobs.filter((j) => j.date === d && ["offered", "scheduled", "in_progress"].includes(j.status)).length;
              const boatsOut = w && (w.windMax > BOAT_WIND_MAX || w.code >= 95);
              return (
                <li key={d} className="flex items-center gap-3 px-5 py-2.5 text-[14px]">
                  <span className="w-[86px] shrink-0 font-bold capitalize">{fmtDay(lang, d, { weekday: "short", day: "numeric" })}</span>
                  <span className="min-w-0 flex-1 text-muted-foreground">
                    {w ? (
                      <>
                        {WMO_WORD(w.code, lang === "es")}, <Mono>{w.popMax}%</Mono> {L(lang, "lluvia", "rain")}, <Mono>{Math.round(w.windMax)}</Mono> km/h
                      </>
                    ) : (
                      L(lang, "Sin pronóstico", "No forecast")
                    )}
                  </span>
                  {boatsOut && <span className="shrink-0 rounded-full bg-danger-wash px-2 text-[13px] font-bold text-danger">{L(lang, "sin lanchas", "no boats")}</span>}
                  <Mono className="w-14 shrink-0 text-right">{n ? L(lang, `${n} trab.`, n === 1 ? "1 job" : `${n} jobs`) : ""}</Mono>
                </li>
              );
            })}
          </ul>
          <p className="border-t border-border px-5 py-2.5 text-[13px] text-muted-foreground">{L(lang, "Pronóstico de Open-Meteo para el pueblo.", "Forecast from Open-Meteo for the village.")}</p>
        </Panel>

        <Panel title={L(lang, "Equipo", "Equipment")} action={<a className="text-[14px] underline" href="/ops/resources">{L(lang, "Inventario", "Inventory")}</a>}>
          <ul className="divide-y divide-border">
            {short.map((r) => (
              <li key={`s-${r.id}`} className="px-5 py-3 text-[14px]">
                <span className="font-bold text-danger">{r.name}</span>:{" "}
                {L(lang, `los trabajos de la semana necesitan ${need.get(r.id)}, hay ${r.qty}.`, `this week's jobs need ${need.get(r.id)}, there are ${r.qty}.`)}
              </li>
            ))}
            {low
              .filter((r) => !short.includes(r))
              .map((r) => (
                <li key={`l-${r.id}`} className="px-5 py-3 text-[14px]">
                  <span className="font-bold">{r.name}</span>: {L(lang, `quedan ${r.qty}, el mínimo es ${r.minQty}.`, `${r.qty} left, the minimum is ${r.minQty}.`)}
                </li>
              ))}
            {down.map((r) => (
              <li key={`d-${r.id}`} className="px-5 py-3 text-[14px]">
                <span className="font-bold">{r.name}</span>: {L(lang, "en mantenimiento", "in maintenance")}
                {r.notes ? `, ${r.notes.toLowerCase()}` : ""}.
              </li>
            ))}
            {!short.length && !low.length && !down.length && <li className="px-5 py-4 text-muted-foreground">{L(lang, "Todo en orden.", "All in order.")}</li>}
          </ul>
        </Panel>
      </div>

      <div className="grid gap-6 lg:grid-cols-2 xl:grid-cols-3">
        <Panel title={L(lang, "Estimados por aprobar", "Estimates to approve")} action={drafts.length > 1 && <Btn small onClick={() => approve(drafts.map((j) => j.id))} disabled={busy}>{L(lang, "Aprobar todos", "Approve all")}</Btn>}>
          <ul className="divide-y divide-border">
            {drafts.map((j) => (
              <li key={j.id} className="flex items-center gap-3 px-5 py-3">
                <a href={`/ops/jobs/${j.code}`} className="min-w-0 flex-1">
                  <div className="text-[15px] font-bold">
                    <Code>{j.code}</Code> {tr(lang, TEMPLATES[j.type].name)}
                  </div>
                  <div className="truncate text-[14px] text-muted-foreground">
                    {j.place}, {j.estimate ? `${j.estimate.crewHours} h, ${j.estimate.fuelL} L` : ""}
                  </div>
                </a>
                <Mono className="shrink-0 text-[15px] font-bold">{j.estimate ? money(j.estimate.total, j.estimate.currency) : ""}</Mono>
              </li>
            ))}
            {!drafts.length && <li className="px-5 py-4 text-muted-foreground">{L(lang, "Nada por aprobar.", "Nothing to approve.")}</li>}
          </ul>
          {drafts.length > 0 && (
            <p className="border-t border-border px-5 py-2.5 text-[13px] text-muted-foreground">
              {L(lang, "Total:", "Total:")} <Mono>{money(drafts.reduce((s, j) => s + (j.estimate?.total ?? 0), 0))}</Mono>. {L(lang, "Tarifas de demostración, en Equipo.", "Demo rates, under Equipment.")}
            </p>
          )}
        </Panel>

        <Panel title={L(lang, "Comunidades", "Communities")}>
          <table className="w-full text-[14px]">
            <thead>
              <tr className="text-left text-muted-foreground">
                <th className="px-5 py-2 font-normal">{L(lang, "Comunidad", "Community")}</th>
                <th className="px-2 py-2 text-right font-normal">{L(lang, "Reportes", "Requests")}</th>
                <th className="px-2 py-2 text-right font-normal">{L(lang, "Abiertos", "Open")}</th>
                <th className="px-5 py-2 text-right font-normal">{L(lang, "Último", "Last")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {board.clients.map((c) => (
                <tr key={c.community}>
                  <td className="px-5 py-2.5 font-bold">{c.community}</td>
                  <td className="px-2 py-2.5 text-right font-mono tabular-nums">{c.requests}</td>
                  <td className="px-2 py-2.5 text-right font-mono tabular-nums">{c.open}</td>
                  <td className="px-5 py-2.5 text-right text-muted-foreground">{c.last ? fmtWhen(lang, c.last) : ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>

        <Panel title={L(lang, "Lo último", "Latest")}>
          <ul className="max-h-[360px] divide-y divide-border overflow-y-auto">
            {board.events.slice(0, 14).map((e) => (
              <li key={e.id} className="px-5 py-2.5 text-[14px]">
                <span className="font-bold">{tr(lang, EVENT_NAME[e.kind] ?? { es: e.kind, en: e.kind })}</span>{" "}
                <a className="underline" href={`/ops/jobs/${e.jobCode}`}>
                  {e.jobCode}
                </a>
                {e.userName && <span className="text-muted-foreground">, {e.userName.replace(" (demo)", "")}</span>}
                <span className="float-right text-muted-foreground">{fmtWhen(lang, e.at)}</span>
                {e.data?.auto === "plan" && <span className="ml-1 rounded-full bg-secondary px-2 text-[12px]">{L(lang, "plan automático", "auto plan")}</span>}
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      <Panel title={L(lang, "Lo que dijo el terreno sobre el radar", "What the ground said about the radar")}>
        <FieldVsRadar lang={lang} jobs={board.jobs} />
      </Panel>

      <p className="text-[13px] text-muted-foreground">
        {L(lang, "Datos de demostración: las personas, los reportes y los trabajos son inventados; los lugares y las señales son los de Town Lens.", "Demo data: the people, requests and jobs are invented; the places and flags are Town Lens's own.")}{" "}
        {board.db === "pglite" ? L(lang, "Base de datos: Postgres local (PGlite).", "Database: local Postgres (PGlite).") : L(lang, "Base de datos: Postgres.", "Database: Postgres.")}
      </p>
    </div>
  );
}
