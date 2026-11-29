// /ops/schedule: the week, one row per person, with the weather and boat access over each day. "Plan the week"
// works the open jobs into it (model.ts planWeek: skills, shifts, one working boat, wind and storms, where this pass
// shows water, the lagoon's trend); the office sees the proposal drawn in, with the reasons, and applies it. New
// people are offered their jobs and accept them on their phone.
import { lazy, Suspense, useMemo, useState } from "react";
import { api } from "./api";
import { useAccess, useDropping, useWeek, WMO_WORD } from "./conditions";
import { addDays, BOAT_WIND_MAX, hourLabel, planWeek, TEMPLATES, todayCR, tr, weatherBlocks, type JobLite, type Lang, type PlanResult } from "./model";
import type { Board, Job } from "./types";
import { Btn, fmtDay, L, Mono, Panel } from "./ui";

const Week3D = lazy(() => import("./Week3D"));

const lite = (j: Job): JobLite => ({ id: j.id, type: j.type, at: j.at, access: j.access, priority: j.priority, status: j.status, durationH: j.durationH, crewId: j.crewId, date: j.date, startHour: j.startHour, boatId: j.boatId, createdAt: j.createdAt });

export default function Schedule({ lang, board, reload }: { lang: Lang; board: Board; reload: () => void }) {
  const week = useWeek();
  const access = useAccess(board.jobs.filter((j) => ["open", "offered", "scheduled"].includes(j.status)));
  const trend = useDropping();
  const [plan, setPlan] = useState<PlanResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<number | null>(null);
  const [view, setView] = useState<"grid" | "3d">("grid");
  const today = todayCR();
  const days = Array.from({ length: 7 }, (_, k) => addDays(today, k));
  const jobs = board.jobs.filter((j) => j.status !== "cancelled");
  const boats = board.resources.filter((r) => r.kind === "boat").map((b) => ({ id: b.id, name: b.name, ok: b.status === "ok" }));
  const byId = useMemo(() => new Map(jobs.map((j) => [j.id, j])), [jobs]);

  const run = () => {
    const p = planWeek({
      jobs: jobs.map(lite),
      crews: board.crews.map((c) => ({ id: c.id, name: c.name, certs: c.certs, base: c.baseAt, shiftStart: c.shiftStart, shiftEnd: c.shiftEnd, days: c.days, status: c.status, active: c.active })),
      boats,
      weather: week ?? [],
      access: access ?? {},
      today,
      dropping: !!trend?.dropping,
      nowHour: new Date(Date.now() - 6 * 3600_000).getUTCHours() + new Date().getUTCMinutes() / 60,
    });
    setPlan(p);
    setDone(null);
  };
  const changes = plan ? plan.items.filter((it) => {
    const j = byId.get(it.jobId)!;
    return j.crewId !== it.crewId || j.date !== it.date || j.startHour !== it.startHour || j.status === "open";
  }) : [];
  const apply = async () => {
    if (!plan) return;
    setBusy(true);
    const r = await api<{ changed: number }>("batch", { action: "plan", items: changes }).catch(() => ({ changed: 0 }));
    setBusy(false);
    setDone(r.changed);
    setPlan(null);
    reload();
  };

  // what to draw in each cell: the real schedule, or the proposal over it
  const cell = (crewId: string, d: string) => {
    if (plan) {
      const proposed = plan.items.filter((it) => it.crewId === crewId && it.date === d).sort((a, b) => a.order - b.order);
      const kept = jobs.filter((j) => j.status === "in_progress" && j.crewId === crewId && j.date === d);
      return [...kept.map((j) => ({ j, start: j.startHour, changed: false })), ...proposed.map((it) => ({ j: byId.get(it.jobId)!, start: it.startHour, changed: changes.includes(it) }))];
    }
    return jobs
      .filter((j) => j.crewId === crewId && j.date === d && ["offered", "scheduled", "in_progress", "done", "verified"].includes(j.status))
      .sort((a, b) => (a.startHour ?? 0) - (b.startHour ?? 0))
      .map((j) => ({ j, start: j.startHour, changed: false }));
  };
  const unplaced = jobs.filter((j) => j.status === "open" || (["offered", "scheduled"].includes(j.status) && (!j.date || j.date < today)));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end gap-3">
        <div className="mr-auto">
          <h1 className="text-[30px] font-bold">{L(lang, "La semana", "The week")}</h1>
          <p className="mt-1 max-w-[760px] text-[16px] text-muted-foreground">
            {L(lang, "Puede mover todo a mano desde cada trabajo. El plan automático propone; usted lo aplica, y a quien le toque algo nuevo se le ofrece en su teléfono.", "You can move everything by hand from each job. The automatic plan proposes; you apply it, and anyone given something new is offered it on their phone.")}
          </p>
        </div>
        <div className="flex rounded-full border border-border-strong p-0.5 text-[14px]" role="group" aria-label={L(lang, "Vista", "View")}>
          {(["grid", "3d"] as const).map((v) => (
            <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)} className={`min-h-[36px] rounded-full px-4 font-bold ${view === v ? "bg-foreground text-white" : "text-muted-foreground"}`}>
              {v === "grid" ? L(lang, "Calendario", "Calendar") : L(lang, "En 3D", "In 3D")}
            </button>
          ))}
        </div>
        {plan ? (
          <>
            <Btn kind="secondary" onClick={() => setPlan(null)}>
              {L(lang, "Descartar", "Discard")}
            </Btn>
            <Btn onClick={apply} disabled={busy || !changes.length}>
              {L(lang, `Aplicar ${changes.length} cambio${changes.length === 1 ? "" : "s"}`, `Apply ${changes.length} change${changes.length === 1 ? "" : "s"}`)}
            </Btn>
          </>
        ) : (
          <Btn onClick={run} disabled={!week || !access}>
            {!week || !access ? L(lang, "Leyendo clima y radar…", "Reading weather and radar…") : L(lang, "Planear la semana", "Plan the week")}
          </Btn>
        )}
      </div>

      {done !== null && <p className="rounded-xl bg-action-wash px-4 py-3">{done === 1
            ? L(lang, "Listo: 1 trabajo programado u ofrecido.", "Done: 1 job scheduled or offered.")
            : L(lang, `Listo: ${done} trabajos programados u ofrecidos.`, `Done: ${done} jobs scheduled or offered.`)}</p>}

      {plan && (
        <Panel title={L(lang, "Lo que propone el plan", "What the plan proposes")}>
          <div className="grid gap-5 p-5 lg:grid-cols-3">
            <div>
              <div className="font-bold">{L(lang, "Tomó en cuenta", "It took into account")}</div>
              <ul className="mt-1 list-disc space-y-1 pl-5 text-[15px]">
                {plan.notes.map((n, i) => (
                  <li key={i}>
                    {n.date && <span className="font-bold capitalize">{fmtDay(lang, n.date, { weekday: "short", day: "numeric" })}: </span>}
                    {tr(lang, n.text)}
                  </li>
                ))}
                <li>{L(lang, "Las habilidades, los días y el turno de cada persona.", "Each person's skills, days and shift.")}</li>
              </ul>
            </div>
            <div>
              <div className="font-bold">{L(lang, `${changes.length} cambios`, `${changes.length} changes`)}</div>
              <ul className="mt-1 space-y-1.5 text-[15px]">
                {changes.map((it) => {
                  const j = byId.get(it.jobId)!;
                  return (
                    <li key={it.jobId}>
                      <a className="font-mono text-[13px] underline" href={`/ops/jobs/${j.code}`}>
                        {j.code}
                      </a>{" "}
                      {board.crews.find((c) => c.id === it.crewId)?.name.replace(" (demo)", "")}, <span className="capitalize">{fmtDay(lang, it.date, { weekday: "short", day: "numeric" })}</span> {hourLabel(it.startHour)}
                      <span className="block text-[13px] text-muted-foreground">{it.why.map((w) => tr(lang, w)).join(", ")}</span>
                    </li>
                  );
                })}
                {!changes.length && <li className="text-muted-foreground">{L(lang, "Nada que cambiar.", "Nothing to change.")}</li>}
              </ul>
            </div>
            <div>
              <div className="font-bold">{L(lang, "Quedan fuera", "Left out")}</div>
              <ul className="mt-1 space-y-1.5 text-[15px]">
                {plan.held.map((h) => {
                  const j = byId.get(h.jobId)!;
                  return (
                    <li key={h.jobId}>
                      <a className="font-mono text-[13px] underline" href={`/ops/jobs/${j.code}`}>
                        {j.code}
                      </a>{" "}
                      {j.place}
                      <span className="block text-[13px] text-muted-foreground">{tr(lang, h.why)}</span>
                    </li>
                  );
                })}
                {!plan.held.length && <li className="text-muted-foreground">{L(lang, "Todo cupo.", "Everything fit.")}</li>}
              </ul>
            </div>
          </div>
        </Panel>
      )}

      {view === "3d" ? (
        <Suspense fallback={<div className="aspect-[16/9] animate-pulse rounded-2xl bg-[#173C46]" />}>
          <Week3D lang={lang} board={board} plan={plan} days={days} />
        </Suspense>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-border bg-panel">
          <table className="w-full min-w-[1080px] table-fixed border-collapse text-[14px]">
            <thead>
              <tr>
                <th className="w-[170px] border-b border-border p-3 text-left font-normal text-muted-foreground">{L(lang, "Persona", "Person")}</th>
                {days.map((d) => {
                  const w = week?.find((x) => x.date === d);
                  const noBoat = weatherBlocks("boat", w);
                  return (
                    <th key={d} className={`border-b border-l border-border p-2 text-left align-top font-normal ${d === today ? "bg-panel-2" : ""}`}>
                      <div className="font-bold capitalize">{fmtDay(lang, d, { weekday: "short", day: "numeric" })}</div>
                      {w ? (
                        <div className="mt-0.5 text-[12px] leading-snug text-muted-foreground">
                          {WMO_WORD(w.code, lang === "es")}, <Mono>{w.popMax}%</Mono>
                          <br />
                          <Mono>{Math.round(w.windMax)}</Mono> km/h, <Mono>{Math.round(w.tMax)}</Mono> °C
                        </div>
                      ) : (
                        <div className="text-[12px] text-faint">{L(lang, "sin pronóstico", "no forecast")}</div>
                      )}
                      <div className={`mt-1 inline-block rounded-full px-2 text-[12px] font-bold ${noBoat ? "bg-danger-wash text-danger" : "bg-water-wash text-water-ink"}`}>{noBoat ? L(lang, "Lanchas no", "No boats") : L(lang, "Lanchas sí", "Boats ok")}</div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {board.crews.map((c) => (
                <tr key={c.id}>
                  <th className="border-b border-border p-3 text-left align-top font-normal">
                    <div className="font-bold">{c.name.replace(" (demo)", "")}</div>
                    <div className="text-[12px] text-muted-foreground">
                      {c.title}, {c.shiftStart}–{c.shiftEnd} h
                    </div>
                  </th>
                  {days.map((d) => {
                    const works = c.days.includes(new Date(`${d}T12:00:00`).getDay());
                    const list = cell(c.id, d);
                    return (
                      <td key={d} className={`h-[92px] border-b border-l border-border p-1.5 align-top ${works ? "" : "bg-[repeating-linear-gradient(135deg,transparent,transparent_6px,var(--secondary)_6px,var(--secondary)_8px)]"}`}>
                        <div className="space-y-1">
                          {list.map(({ j, start, changed }) => (
                            <a
                              key={j.id}
                              href={`/ops/jobs/${j.code}`}
                              className={`block rounded-lg px-2 py-1 leading-tight ${changed ? "border-2 border-dashed border-action bg-action-wash" : j.status === "in_progress" ? "bg-action text-white" : j.status === "scheduled" ? "bg-foreground text-white" : j.status === "offered" ? "border border-foreground bg-panel" : "bg-secondary text-faint"}`}
                            >
                              <span className="font-mono text-[11px] opacity-80">
                                {start !== null ? hourLabel(start) : ""} {j.code}
                              </span>
                              <span className="block truncate text-[12px] font-bold">{tr(lang, TEMPLATES[j.type].name)}</span>
                              <span className="block truncate text-[11px] opacity-80">
                                {j.access === "boat" ? (lang === "es" ? "Lancha, " : "Boat, ") : ""}
                                {j.place}
                              </span>
                              {!changed && j.access === "boat" && j.status !== "in_progress" && weatherBlocks("boat", week?.find((x) => x.date === d)) && (
                                <span className="mt-0.5 block rounded bg-danger px-1 text-[11px] font-bold text-white">{L(lang, "Sin lanchas ese día", "No boats that day")}</span>
                              )}
                            </a>
                          ))}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
          <div className="flex flex-wrap gap-4 border-t border-border p-3 text-[13px] text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-3 w-5 rounded bg-foreground" /> {L(lang, "Aceptado", "Accepted")}
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-3 w-5 rounded border border-foreground" /> {L(lang, "Ofrecido, sin aceptar", "Offered, not accepted")}
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-3 w-5 rounded bg-action" /> {L(lang, "En el campo", "In the field")}
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-3 w-5 rounded border-2 border-dashed border-action bg-action-wash" /> {L(lang, "Propuesto por el plan", "Proposed by the plan")}
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-3 w-5 rounded bg-[repeating-linear-gradient(135deg,transparent,transparent_3px,var(--border-strong)_3px,var(--border-strong)_4px)]" /> {L(lang, "No trabaja", "Not working")}
            </span>
            <span>
              {L(lang, `Las lanchas no salen con viento de más de ${BOAT_WIND_MAX} km/h ni con tormenta.`, `Boats stay in with wind over ${BOAT_WIND_MAX} km/h or storms.`)} {trend && (trend.dropping ? L(lang, `La laguna bajó ${Math.abs(trend.pct ?? 0)} % desde el paso anterior.`, `The lagoon dropped ${Math.abs(trend.pct ?? 0)}% since the previous pass.`) : "")}
            </span>
          </div>
        </div>
      )}

      <Panel title={L(lang, "Sin programar", "Not scheduled")}>
        <ul className="divide-y divide-border">
          {unplaced.map((j) => {
            const a = access?.[j.id];
            return (
              <li key={j.id} className="flex flex-wrap items-center gap-3 px-5 py-2.5 text-[15px]">
                <a className="font-mono text-[13px] underline" href={`/ops/jobs/${j.code}`}>
                  {j.code}
                </a>
                <span className="font-bold">{tr(lang, TEMPLATES[j.type].name)}</span>
                <span className="text-muted-foreground">{j.place}</span>
                {j.access === "boat" && a && !a.boatOk && <span className="rounded-full bg-dry-wash px-2 text-[13px] font-bold text-dry">{L(lang, "La lancha no llega con el agua de hoy", "A boat can't reach it on today's water")}</span>}
              </li>
            );
          })}
          {!unplaced.length && <li className="px-5 py-3 text-muted-foreground">{L(lang, "Todo está programado.", "Everything is scheduled.")}</li>}
        </ul>
        <p className="border-t border-border px-5 py-2.5 text-[13px] text-muted-foreground">{L(lang, "Los borradores no entran al plan hasta que se aprueba su estimado.", "Drafts don't go into the plan until their estimate is approved.")}</p>
      </Panel>
    </div>
  );
}
