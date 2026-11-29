// The workflow as a diagram: what happens between NISAR flying over and a resident's phone, with the live count at
// each step, the branch where a pass is held back (no agreement with NASA OPERA: no number), and the loop back to
// the next pass. Wide screens get one diagram; phones get the same steps top to bottom.
import { fmtNum, type Lang } from "../i18n";
import type { Live } from "./shared";

type Step = { title: string; line: string; count: string; tone?: "water" | "dry" | "ink" };

export default function Flow({ lang, live, f1, flags, sites }: { lang: Lang; live: Live; f1: number[] | null; flags: number | null; sites: number }) {
  const es = lang === "es";
  const steps: Step[] = [
    { title: es ? "NISAR pasa" : "NISAR flies over", line: es ? "Radar en banda L, de día o de noche, con nubes" : "L-band radar, day or night, through cloud", count: es ? `${live.passCount} pasadas` : `${live.passCount} passes` },
    { title: es ? "Se mapea el agua" : "Water is mapped", line: es ? "Agua abierta y agua bajo las plantas" : "Open water and water under plants", count: `${fmtNum(lang, live.openHa)} + ${fmtNum(lang, live.vegHa)} ha`, tone: "water" },
    { title: es ? "Se comprueba" : "It's checked", line: es ? "Contra el mapa NASA OPERA de esos días" : "Against NASA's OPERA map for those days", count: f1 ? `F1 ${f1[0].toFixed(2)}–${f1[1].toFixed(2)}` : "F1 …" },
    { title: es ? "Contra lo normal" : "Against normal", line: es ? "El mismo mes en los mapas mensuales desde 2024" : "The same month in monthly maps since 2024", count: `${live.pct > 0 ? "+" : live.pct < 0 ? "−" : ""}${Math.abs(live.pct)}%`, tone: live.pct < 0 ? "dry" : "water" },
    { title: es ? "Posible drenaje" : "Possible drainage", line: es ? "Seco 3 pasadas seguidas donde suele haber agua" : "Dry 3 passes running where it's usually wet", count: flags === null ? "…" : es ? `${flags} zonas` : `${flags} areas` },
    { title: es ? "A la gente" : "Out to people", line: es ? "Vecinos, alerta en el iPhone, informe para SINAC" : "Residents, an iPhone alert, a report for SINAC", count: es ? `${sites} humedales` : `${sites} wetlands`, tone: "ink" },
  ];
  const tone = (t?: Step["tone"]) => (t === "water" ? "#1F5A99" : t === "dry" ? "#B4532A" : "#15201B");

  // the diagram, laid out on a 6-column track
  const W = 1140;
  const col = W / steps.length;
  const y = 96;
  return (
    <figure className="mt-10">
      {/* wide screens */}
      <svg viewBox={`0 0 ${W} 300`} className="hidden w-full lg:block" role="img" aria-label={steps.map((s) => `${s.title}: ${s.count}`).join("; ")}>
        <defs>
          <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0 0L10 5L0 10z" fill="#55605A" />
          </marker>
        </defs>
        {/* the loop back to the next pass */}
        <path d={`M${W - col / 2} ${y + 64} C ${W - col / 2} 270, ${col / 2} 270, ${col / 2} ${y + 64}`} fill="none" stroke="#CFC7B6" strokeWidth="2" strokeDasharray="6 6" markerEnd="url(#arrow)" />
        <text x={W / 2} y={262} textAnchor="middle" fontSize="15" fill="#55605A">
          {es ? "La próxima pasada, unos 6 días después. Revisado cada 6 horas, sin nadie a mano." : "The next pass, about 6 days later. Checked every 6 hours, with no one at the controls."}
        </text>
        {/* the branch where a pass is held back */}
        <path d={`M${col * 2.5} ${y + 64} L ${col * 2.5} ${y + 104}`} stroke="#B4532A" strokeWidth="2" markerEnd="url(#arrow)" />
        <text x={col * 2.5} y={y + 124} textAnchor="middle" fontSize="14" fill="#B4532A" fontWeight="700">
          {es ? "Si no coinciden: no hay número" : "If they disagree: no number"}
        </text>
        {steps.map((s, i) => {
          const cx = col * i + col / 2;
          return (
            <g key={s.title}>
              {i < steps.length - 1 && <path d={`M${cx + 78} ${y} L ${cx + col - 82} ${y}`} stroke="#55605A" strokeWidth="2" markerEnd="url(#arrow)" />}
              <rect x={cx - 76} y={y - 62} width={152} height={124} rx={18} fill={i === steps.length - 1 ? "#15201B" : "#FFFFFF"} stroke="#E3DDD0" />
              <text x={cx} y={y - 30} textAnchor="middle" fontSize="16" fontWeight="700" fill={i === steps.length - 1 ? "#F5F2EA" : "#15201B"}>
                {s.title}
              </text>
              <text x={cx} y={y + 6} textAnchor="middle" fontSize="20" fontFamily="IBM Plex Mono, monospace" fill={i === steps.length - 1 ? "#F5F2EA" : tone(s.tone)}>
                {s.count}
              </text>
              <foreignObject x={cx - 70} y={y + 16} width={140} height={44}>
                <p style={{ margin: 0, fontSize: 11.5, lineHeight: 1.25, textAlign: "center", color: i === steps.length - 1 ? "rgba(245,242,234,0.75)" : "#55605A" }}>{s.line}</p>
              </foreignObject>
            </g>
          );
        })}
      </svg>

      {/* phones: top to bottom */}
      <ol className="lg:hidden">
        {steps.map((s, i) => (
          <li key={s.title} className="relative pb-6 pl-9 last:pb-0">
            {i < steps.length - 1 && <span className="absolute bottom-0 left-[11px] top-7 w-[2px] bg-border-strong" aria-hidden />}
            <span className={`absolute left-0 top-1 size-6 rounded-full border-[3px] ${i === steps.length - 1 ? "border-foreground bg-foreground" : "border-foreground bg-panel"}`} aria-hidden />
            <p className="flex flex-wrap items-baseline justify-between gap-x-3 text-[19px] font-bold">
              {s.title}
              <span className="font-mono text-[17px] font-normal" style={{ color: tone(s.tone) }}>
                {s.count}
              </span>
            </p>
            <p className="text-[16px] text-muted-foreground">{s.line}</p>
            {i === 2 && <p className="mt-1 text-[15px] font-bold text-dry">{es ? "Si no coinciden: no hay número" : "If they disagree: no number"}</p>}
          </li>
        ))}
      </ol>
      <figcaption className="mt-4 text-[15px] text-muted-foreground lg:hidden">{es ? "Y otra vez en la próxima pasada, unos 6 días después." : "And again on the next pass, about 6 days later."}</figcaption>
    </figure>
  );
}
