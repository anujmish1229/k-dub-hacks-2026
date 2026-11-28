import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { areaStats, loadGrids, type AreaStats, type Ring } from "../lib/area";
import { gridCellHa, waterInRing } from "../lib/frames";
import { fmtDate, fmtNum, type Lang } from "../i18n";

type Props = {
  lang: Lang;
  areas: { A?: Ring; B?: Ring };
  /** the selected pass's measured water map, if any, and its date */
  passOverlay?: string | null;
  passDate?: string;
  /** monthly water maps (time machine), oldest first */
  months?: { label: string; url: string }[];
  /** open the 3D view cut to the drawn area */
  onShow3D?: () => void;
  drawing: "A" | "B" | null;
  onDraw: (id: "A" | "B" | null) => void;
  onClear: () => void;
  onClose?: () => void;
};

function useStats(ring?: Ring) {
  const [s, setS] = useState<AreaStats | null>(null);
  useEffect(() => {
    let live = true;
    if (!ring) {
      setS(null);
      return;
    }
    loadGrids().then((g) => live && setS(areaStats(g, ring)));
    return () => {
      live = false;
    };
  }, [ring]);
  return s;
}

const pct = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : 0);

/** Water inside the area on the selected pass and in every monthly map, from the pipeline's real maps. */
function useWater(ring: Ring | undefined, overlay: string | null | undefined, months: { label: string; url: string }[] | undefined) {
  const [now, setNow] = useState<number | null>(null);
  const [series, setSeries] = useState<{ label: string; ha: number }[] | null>(null);
  useEffect(() => {
    let live = true;
    setNow(null);
    if (ring && overlay) waterInRing(overlay, ring, gridCellHa()).then((v) => live && setNow(v));
    return () => {
      live = false;
    };
  }, [ring, overlay]);
  useEffect(() => {
    let live = true;
    setSeries(null);
    if (ring && months?.length)
      Promise.all(months.map((m) => waterInRing(m.url, ring, gridCellHa()).then((ha) => ({ label: m.label, ha })))).then((v) => live && setSeries(v));
    return () => {
      live = false;
    };
  }, [ring, months]);
  return { now, series };
}

function Spark({ series }: { series: { label: string; ha: number }[] }) {
  const max = Math.max(1, ...series.map((x) => x.ha));
  return (
    <span className="inline-flex h-7 items-end gap-px" aria-hidden>
      {series.map((x) => (
        <span key={x.label} className="w-[2px] bg-water" style={{ height: Math.max(1, (x.ha / max) * 28) }} />
      ))}
    </span>
  );
}

export function AreaPanel({ lang, areas, drawing, onDraw, onClear, onClose, passOverlay, passDate, months, onShow3D }: Props) {
  const es = lang === "es";
  const A = useStats(areas.A);
  const B = useStats(areas.B);
  const wA = useWater(areas.A, passOverlay, months);
  const wB = useWater(areas.B, passOverlay, months);
  const water = [wA, wB].slice(0, [A, B].filter(Boolean).length);
  const cols = [A, B].filter(Boolean) as AreaStats[];
  const n = (v: number) => fmtNum(lang, v);

  const rows: { k: string; v: (s: AreaStats) => string; sub?: (s: AreaStats) => string }[] = [
    { k: es ? "Superficie" : "Area", v: (s) => `${n(s.areaHa)} ha`, sub: (s) => `${s.refugePct}% ${es ? "en el refugio" : "in the refuge"}` },
    { k: es ? "Con agua alguna vez" : "Ever wet", v: (s) => `${n(s.everWetHa)} ha`, sub: (s) => `${pct(s.everWetHa, s.areaHa)}%` },
    { k: es ? "Agua casi siempre" : "Wet almost always", v: (s) => `${n(s.mostlyWetHa)} ha`, sub: () => (es ? "75% de los años o más" : "75% of years or more") },
    { k: es ? "Agua estacional" : "Seasonal water", v: (s) => `${n(s.seasonalHa)} ha` },
    { k: es ? "Altura del suelo" : "Ground height", v: (s) => `${n(s.elevMean)} m`, sub: (s) => `${n(s.elevMin)} ${es ? "a" : "to"} ${n(s.elevMax)} m` },
    { k: es ? "Casas en riesgo alto o medio" : "Homes at high or medium risk", v: (s) => `${s.homes.high + s.homes.medium}`, sub: (s) => `${s.homes.high + s.homes.medium + s.homes.low} ${es ? "mapeadas" : "mapped"}` },
  ];

  return (
    <section className={onClose ? `${cols.length > 1 ? "w-[440px]" : "w-[380px]"} border border-border bg-panel` : ""} aria-label={es ? "Seleccionar área" : "Select an area"}>
      <div className="flex items-baseline justify-between px-5 pt-4">
        <h2 className="text-[24px] italic">{es ? "Seleccionar área" : "Select an area"}</h2>
        {onClose && (
          <button onClick={onClose} className="p-0.5 text-faint hover:text-foreground" aria-label={es ? "Cerrar" : "Close"}>
            <X className="size-4" strokeWidth={1.5} />
          </button>
        )}
      </div>

      {drawing ? (
        <p className="px-5 pt-2 text-[17px] leading-snug">
          {es ? `Dibuje el área ${drawing} en el mapa: mantenga presionado y arrastre alrededor de la zona, luego suelte.` : `Draw area ${drawing} on the map: press and drag around the place, then let go.`}
        </p>
      ) : !A ? (
        <p className="px-5 pt-2 text-[17px] leading-snug text-muted-foreground">
          {es ? "Encierre cualquier parte del mapa para ver cuánta agua ha tenido, qué la cubre y qué tan alto está el suelo." : "Circle any part of the map to see how much water it has had, what covers it and how high the ground is."}
        </p>
      ) : null}

      {cols.length > 0 && (
        <table className="mt-3 w-full border-collapse text-[15.5px]">
          <thead>
            <tr className="border-y border-border">
              <th className="px-5 py-1.5 text-left font-normal italic text-muted-foreground"></th>
              {cols.map((_, i) => (
                <th key={i} className="px-3 py-1.5 text-right font-normal">
                  <span className={`inline-block border px-1.5 font-mono text-[12px] ${i === 0 ? "border-foreground" : "border-dashed border-foreground"}`}>{i === 0 ? "A" : "B"}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.k} className="border-b border-border align-top">
                <th className="px-5 py-1.5 text-left font-normal italic text-muted-foreground">{r.k}</th>
                {cols.map((s, i) => (
                  <td key={i} className="px-3 py-1.5 text-right">
                    <div className="font-mono text-[13px] tnum">{r.v(s)}</div>
                    {r.sub && <div className="text-[12.5px] italic text-faint">{r.sub(s)}</div>}
                  </td>
                ))}
              </tr>
            ))}
            {passOverlay && passDate && (
              <tr className="border-b border-border align-top">
                <th className="px-5 py-1.5 text-left font-normal italic text-muted-foreground">
                  {es ? "Agua en la pasada" : "Water on the pass"}
                  <div className="text-[12.5px] not-italic text-faint">{fmtDate(lang, passDate)}, NISAR</div>
                </th>
                {water.map((w, i) => (
                  <td key={i} className="px-3 py-1.5 text-right">
                    <div className="font-mono text-[13px] text-water-ink tnum">{w.now === null ? "…" : `${n(w.now)} ha`}</div>
                    {w.now !== null && cols[i] && <div className="text-[12.5px] italic text-faint">{pct(w.now, cols[i].areaHa)}%</div>}
                  </td>
                ))}
              </tr>
            )}
            {months && months.length > 0 && (
              <tr className="border-b border-border align-top">
                <th className="px-5 py-1.5 text-left font-normal italic text-muted-foreground">
                  {es ? "Agua cada mes" : "Water each month"}
                  <div className="text-[12.5px] not-italic text-faint">
                    {months[0].label} {es ? "a" : "to"} {months[months.length - 1].label}, OPERA
                  </div>
                </th>
                {water.map((w, i) => (
                  <td key={i} className="px-3 py-1.5 text-right">
                    {w.series ? (
                      <>
                        <Spark series={w.series} />
                        <div className="font-mono text-[11.5px] text-faint tnum">
                          {n(Math.min(...w.series.map((x) => x.ha)))}–{n(Math.max(...w.series.map((x) => x.ha)))} ha
                        </div>
                      </>
                    ) : (
                      <span className="font-mono text-[13px]">…</span>
                    )}
                  </td>
                ))}
              </tr>
            )}
            <tr className="border-b border-border align-top">
              <th className="px-5 py-1.5 text-left font-normal italic text-muted-foreground">{es ? "Cubierto por" : "Covered by"}</th>
              {cols.map((s, i) => (
                <td key={i} className="px-3 py-1.5 text-right">
                  {s.cover.slice(0, 4).map((c) => (
                    <div key={c.key} className="flex items-center justify-end gap-1.5 text-[13.5px]">
                      <span>{es ? c.es : c.en}</span>
                      <span className="font-mono text-[12px] text-muted-foreground tnum">{pct(c.ha, s.areaHa)}%</span>
                      <span className="size-2.5 shrink-0" style={{ background: `rgb(${c.rgb.join(",")})` }} />
                    </div>
                  ))}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      )}

      <div className="flex flex-wrap gap-2 px-5 pb-4 pt-3">
        {!A && !drawing && (
          <button onClick={() => onDraw("A")} className="bg-action px-4 py-2 text-[16px] text-white hover:bg-action-deep">
            {es ? "Dibujar área" : "Draw an area"}
          </button>
        )}
        {A && !B && !drawing && (
          <button onClick={() => onDraw("B")} className="bg-action px-4 py-2 text-[16px] text-white hover:bg-action-deep">
            {es ? "Comparar con otra área" : "Compare with another area"}
          </button>
        )}
        {drawing && (
          <button onClick={() => onDraw(null)} className="border border-border-strong px-4 py-2 text-[16px] hover:bg-secondary">
            {es ? "Cancelar" : "Cancel"}
          </button>
        )}
        {A && !drawing && onShow3D && (
          <button onClick={onShow3D} className="border border-border-strong px-4 py-2 text-[16px] hover:bg-secondary">
            {es ? "Ver en 3D" : "See it in 3D"}
          </button>
        )}
        {A && !drawing && (
          <button onClick={onClear} className="border border-border-strong px-4 py-2 text-[16px] hover:bg-secondary">
            {es ? "Borrar" : "Clear"}
          </button>
        )}
      </div>
      <p className="border-t border-border px-5 py-2.5 font-mono text-[11px] text-faint">JRC 1984-2021, FABDEM, ESA WorldCover 2021, OpenStreetMap</p>
    </section>
  );
}
