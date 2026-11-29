// Pictures of the work: where jobs come from and how they move (the flow), and what the ground said about the radar.
import { STAGE_NAME, tr, type Lang, type Stage } from "./model";
import type { Job } from "./types";
import { L } from "./ui";

const FLOW: Stage[] = ["draft", "open", "offered", "scheduled", "in_progress", "done", "verified"];
const SOURCES: { key: Job["source"][]; name: { es: string; en: string } }[] = [
  { key: ["request"], name: { es: "Reportes de vecinos", en: "Residents' requests" } },
  { key: ["flag", "pass"], name: { es: "Señales del radar", en: "Radar flags" } },
  { key: ["water_risk"], name: { es: "Mapa de riesgo de agua", en: "Drinking-water risk map" } },
  { key: ["manual"], name: { es: "Creados a mano", en: "Made by hand" } },
];

/**
 * The work as a flow, with this week's counts: four sources on the left, the seven stages, and the way back
 * (closed checks go into the record SINAC gets, and back to the person who asked).
 */
export function WorkFlow({ lang, jobs, active, onPick }: { lang: Lang; jobs: Job[]; active?: Stage | null; onPick?: (s: Stage | null) => void }) {
  const live = jobs.filter((j) => j.status !== "cancelled");
  const count = (s: Stage) => live.filter((j) => j.status === s).length;
  const max = Math.max(1, ...FLOW.map(count));
  return (
    <div className="overflow-x-auto">
      <div className="flex min-w-[880px] items-stretch gap-0 p-5">
        <div className="mr-4 flex w-[190px] shrink-0 flex-col justify-center gap-1.5">
          {SOURCES.map((s) => {
            const n = live.filter((j) => s.key.includes(j.source)).length;
            return (
              <div key={s.name.en} className="flex items-center gap-2 text-[14px]">
                <span className="w-6 text-right font-mono tabular-nums">{n}</span>
                <span className="text-muted-foreground">{tr(lang, s.name)}</span>
                <svg viewBox="0 0 24 8" className="ml-auto h-2 w-6 text-border-strong" aria-hidden>
                  <path d="M0 4h20m-4-3 4 3-4 3" fill="none" stroke="currentColor" strokeWidth="1.4" />
                </svg>
              </div>
            );
          })}
        </div>
        {FLOW.map((s, i) => {
          const n = count(s);
          const on = active === s;
          return (
            <div key={s} className="flex flex-1 items-center">
              <button
                type="button"
                onClick={() => onPick?.(on ? null : s)}
                aria-pressed={on}
                className={`group flex h-full w-full flex-col justify-end rounded-xl border px-3 pb-3 pt-2 text-left transition-colors ${on ? "border-foreground bg-secondary" : "border-border hover:border-border-strong"}`}
              >
                <span className="text-[13px] leading-tight text-muted-foreground">{tr(lang, STAGE_NAME[s])}</span>
                {/* the bar is the count: the eye compares lengths, the number is there to read */}
                <span className="mt-2 flex items-end gap-2">
                  <span className="font-mono text-[22px] font-bold leading-none tabular-nums">{n}</span>
                  <span className="mb-1 h-1.5 rounded-full bg-foreground/80" style={{ width: `${Math.max(4, (n / max) * 100)}%` }} aria-hidden />
                </span>
              </button>
              {i < FLOW.length - 1 && (
                <svg viewBox="0 0 14 10" className="mx-0.5 h-2.5 w-3.5 shrink-0 text-border-strong" aria-hidden>
                  <path d="M0 5h11m-3-4 3 4-3 4" fill="none" stroke="currentColor" strokeWidth="1.4" />
                </svg>
              )}
            </div>
          );
        })}
        <div className="ml-3 flex w-[170px] shrink-0 flex-col justify-center text-[13px] leading-snug text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <svg viewBox="0 0 14 10" className="h-2.5 w-3.5 shrink-0" aria-hidden>
              <path d="M0 5h11m-3-4 3 4-3 4" fill="none" stroke="currentColor" strokeWidth="1.4" />
            </svg>
            {L(lang, "Al registro para SINAC (ODS 6.6.1)", "Into the record for SINAC (SDG 6.6.1)")}
          </span>
          <span className="mt-1.5 flex items-center gap-1.5">
            <svg viewBox="0 0 14 10" className="h-2.5 w-3.5 shrink-0" aria-hidden>
              <path d="M0 5h11m-3-4 3 4-3 4" fill="none" stroke="currentColor" strokeWidth="1.4" />
            </svg>
            {L(lang, "Respuesta a quien avisó", "An answer to whoever asked")}
          </span>
        </div>
      </div>
    </div>
  );
}

const WATER_NAME = { open: { es: "Agua abierta", en: "Open water" }, veg: { es: "Bajo plantas", en: "Under plants" }, dry: { es: "Seco", en: "Dry" } } as const;
type W = keyof typeof WATER_NAME;

/**
 * The ground against the radar: every closed check where the person recorded the water and the radar's reading at
 * that spot is known. Agreement is evidence, not proof; a disagreement is a lead, and the most useful thing a
 * field check can give the record (the radar is otherwise checked only against NASA OPERA).
 */
export function FieldVsRadar({ lang, jobs }: { lang: Lang; jobs: Job[] }) {
  const pts = jobs
    .filter((j) => (j.status === "verified" || j.status === "done") && j.report?.radar && typeof j.report.measures?.water === "string")
    .map((j) => ({ j, ground: j.report!.measures!.water as W, radar: j.report!.radar as W }));
  const kinds: W[] = ["open", "veg", "dry"];
  const cell = (g: W, r: W) => pts.filter((p) => p.ground === g && p.radar === r).length;
  const agree = pts.filter((p) => p.ground === p.radar).length;
  if (!pts.length) return <p className="p-5 text-[15px] text-muted-foreground">{L(lang, "Todavía no hay revisiones cerradas con el agua anotada.", "No closed checks with the water recorded yet.")}</p>;
  return (
    <div className="p-5">
      <p className="text-[15px]">
        {L(lang, `${agree} de ${pts.length} revisiones en el terreno coinciden con el radar en ese punto.`, `${agree} of ${pts.length} ground checks agree with the radar at that spot.`)}{" "}
        <span className="text-muted-foreground">{L(lang, "Una coincidencia es evidencia, no prueba. Un desacuerdo es una pista.", "Agreement is evidence, not proof. A disagreement is a lead.")}</span>
      </p>
      <table className="mt-4 w-full max-w-[720px] table-fixed border-separate border-spacing-1 text-[14px]">
        <caption className="sr-only">{L(lang, "Lo que vio el personal (filas) contra lo que vio el radar (columnas)", "What the crew saw (rows) against what the radar saw (columns)")}</caption>
        <thead>
          <tr>
            <th className="w-[34%] text-left font-normal text-muted-foreground">{L(lang, "En el terreno ↓  Radar →", "On the ground ↓  Radar →")}</th>
            {kinds.map((k) => (
              <th key={k} className="text-center font-bold">
                {tr(lang, WATER_NAME[k])}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {kinds.map((g) => (
            <tr key={g}>
              <th className="text-left font-bold">{tr(lang, WATER_NAME[g])}</th>
              {kinds.map((r) => {
                const n = cell(g, r);
                const same = g === r;
                return (
                  <td key={r} className={`h-11 rounded-lg text-center font-mono text-[16px] tabular-nums ${n ? (same ? "bg-water-wash text-water-ink" : "bg-dry-wash text-dry") : "bg-panel-2 text-faint"}`}>
                    {n}
                    {n > 0 && !same && <span className="sr-only">{L(lang, " desacuerdo", " disagreement")}</span>}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <ul className="mt-3 space-y-1 text-[14px] text-muted-foreground">
        {pts
          .filter((p) => p.ground !== p.radar)
          .map((p) => (
            <li key={p.j.id}>
              <a className="underline" href={`/ops/jobs/${p.j.code}`}>
                {p.j.code}
              </a>{" "}
              {p.j.place}: {L(lang, "el personal vio", "the crew saw")} {tr(lang, WATER_NAME[p.ground]).toLowerCase()}, {L(lang, "el radar", "the radar")} {tr(lang, WATER_NAME[p.radar]).toLowerCase()}.
            </li>
          ))}
      </ul>
    </div>
  );
}
