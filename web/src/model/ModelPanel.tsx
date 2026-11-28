import terrain from "../../public/data/terrain.json";
import { isFlagship } from "../lib/site";
import { fmtNum, type Lang } from "../i18n";
import type { ModelStats, ProfilePoint, Skin, Slice } from "./Terrain3D";

export type SectionOption = { id: string; es: string; en: string };

type Props = {
  lang: Lang;
  sections: SectionOption[];
  sectionId: string;
  setSectionId: (id: string) => void;
  skin: Skin;
  setSkin: (s: Skin) => void;
  loading: boolean;
  exaggeration: number;
  setExaggeration: (n: number) => void;
  waterOpacity: number;
  setWaterOpacity: (n: number) => void;
  waterDelta: number;
  setWaterDelta: (n: number) => void;
  slice: Slice;
  setSlice: (s: Slice) => void;
  profile: ProfilePoint[];
  profileKm: number;
  stats: ModelStats | null;
  compact?: boolean;
  /** the model is cut to a lasso: counts are for that area, not the whole site */
  clipped?: boolean;
  /** offer the land-cover skin and legend (ESA WorldCover exists at the flagship only) */
  allowCover?: boolean;
};

function Range({ label, value, display, min, max, step, onChange }: { label: string; value: number; display: string; min: number; max: number; step: number; onChange: (n: number) => void }) {
  return (
    <label className="block py-1.5">
      <span className="flex items-baseline justify-between text-[15.5px]">
        <span className="italic text-muted-foreground">{label}</span>
        <span className="font-mono text-[12.5px] tnum">{display}</span>
      </span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="tl-range mt-1 w-full" />
    </label>
  );
}

function Profile({ lang, data, km, level, lagoon }: { lang: Lang; data: ProfilePoint[]; km: number; level: number; lagoon: number }) {
  if (!data.length) return null;
  const W = 300;
  const H = 120;
  const lo = Math.floor(Math.min(...data.map((d) => d.bed)) - 1);
  const hi = Math.ceil(Math.max(...data.map((d) => d.bed), level) + 1);
  const x = (k: number) => (k / km) * W;
  const y = (m: number) => H - ((m - lo) / (hi - lo)) * H;
  const land = `M0,${H} ` + data.map((d) => `L${x(d.km).toFixed(1)},${y(d.bed).toFixed(1)}`).join(" ") + ` L${W},${H} Z`;
  // water: wherever the level is above the bed
  const segs: string[] = [];
  let open: string[] = [];
  data.forEach((d) => {
    if (d.water !== null) open.push(`${x(d.km).toFixed(1)},${y(d.bed).toFixed(1)}`);
    else if (open.length) {
      segs.push(open.join(" "));
      open = [];
    }
  });
  if (open.length) segs.push(open.join(" "));
  return (
    <figure className="mt-2">
      <svg viewBox={`0 0 ${W} ${H + 16}`} className="w-full" role="img" aria-label={lang === "es" ? "Perfil del corte" : "Cross-section profile"}>
        {segs.map((s, i) => {
          const pts = s.split(" ");
          const first = pts[0].split(",")[0];
          const last = pts[pts.length - 1].split(",")[0];
          return <polygon key={i} points={`${first},${y(level)} ${s} ${last},${y(level)}`} fill="#2f8ad6" fillOpacity={0.55} />;
        })}
        <path d={land} fill="#3a3128" stroke="#f2f0ea" strokeWidth={1} />
        <line x1={0} x2={W} y1={y(lagoon)} y2={y(lagoon)} stroke="#8a8781" strokeDasharray="3 3" strokeWidth={1} />
        <text x={2} y={H + 13} fill="#8a8781" fontSize={10} fontFamily="IBM Plex Mono">0 km</text>
        <text x={W - 2} y={H + 13} fill="#8a8781" fontSize={10} fontFamily="IBM Plex Mono" textAnchor="end">{km.toFixed(1)} km</text>
        <text x={W - 2} y={10} fill="#8a8781" fontSize={10} fontFamily="IBM Plex Mono" textAnchor="end">{hi} m</text>
        <text x={W - 2} y={H - 3} fill="#8a8781" fontSize={10} fontFamily="IBM Plex Mono" textAnchor="end">{lo} m</text>
      </svg>
      <figcaption className="text-[13.5px] italic text-faint">
        {lang === "es" ? "Línea punteada: nivel de la laguna hoy. Relieve sin exagerar." : "Dashed line: today's lagoon level. Relief not exaggerated."}
      </figcaption>
    </figure>
  );
}

export function ModelPanel(p: Props) {
  const es = p.lang === "es";
  const cov = p.allowCover ?? isFlagship();
  const cover = Object.values(terrain.cover) as { code: number; es: string; en: string; ha: number; rgb: number[] }[];
  return (
    <section className={p.compact ? "" : "w-[340px] border border-border bg-panel"} aria-label={es ? "Modelo 3D" : "3D model"}>
      <div className="px-4 pt-3">
        <h2 className="text-[19px] italic">
          {p.clipped ? (es ? "Modelo 3D de su área" : "3D model of your area") : isFlagship() ? (es ? "Modelo 3D del refugio" : "3D model of the refuge") : es ? "Modelo 3D del área" : "3D model of the area"}
        </h2>
        <p className="mt-0.5 text-[14.5px] leading-snug text-muted-foreground">
          {p.loading ? (es ? "Cargando la sección" : "Loading the section") : es ? "Arrastre para girar, rueda para acercar." : "Drag to orbit, scroll to zoom."}
        </p>
      </div>

      <div className="mt-2 border-t border-border px-4 py-2">
        <div className="text-[15.5px] italic text-muted-foreground">{es ? "Sección" : "Section"}</div>
        <div className="mt-1.5 grid grid-cols-2 gap-1.5">
          {p.sections.map((s) => (
            <button
              key={s.id}
              onClick={() => p.setSectionId(s.id)}
              aria-pressed={p.sectionId === s.id}
              className={`border px-2 py-1 text-left text-[14px] leading-tight ${p.sectionId === s.id ? "border-foreground bg-foreground text-black" : "border-border-strong hover:bg-secondary"}`}
            >
              {es ? s.es : s.en}
            </button>
          ))}
        </div>
        {cov && (
        <div className="mt-2 flex border border-border" role="radiogroup" aria-label={es ? "Superficie" : "Surface"}>
          {(
            [
              ["photo", es ? "Foto satelital" : "Satellite photo"],
              ["cover", es ? "Cobertura" : "Land cover"],
            ] as const
          ).map(([k, l]) => (
            <button key={k} role="radio" aria-checked={p.skin === k} onClick={() => p.setSkin(k)} className={`flex-1 py-1 text-[14px] ${p.skin === k ? "bg-foreground text-black" : "text-muted-foreground hover:text-foreground"}`}>
              {l}
            </button>
          ))}
        </div>
        )}
      </div>

      <div className="mt-2 border-t border-border px-4 py-2">
        <label className="flex items-center justify-between text-[16px]">
          <span className="italic">{es ? "Corte transversal" : "Cross-section"}</span>
          <input type="checkbox" checked={p.slice.on} onChange={(e) => p.setSlice({ ...p.slice, on: e.target.checked })} className="size-4 accent-[#f2f0ea]" />
        </label>
        {p.slice.on && (
          <>
            <Range label={es ? "Posición del corte" : "Cut position"} value={p.slice.pos} display={`${Math.round(p.slice.pos * 100)}%`} min={0.02} max={1} step={0.01} onChange={(v) => p.setSlice({ ...p.slice, pos: v })} />
            <Range label={es ? "Orientación" : "Orientation"} value={p.slice.angle} display={`${p.slice.angle}°`} min={0} max={179} step={1} onChange={(v) => p.setSlice({ ...p.slice, angle: v })} />
            <div className="flex gap-2 pb-1">
              {(
                [
                  [0, es ? "Norte a sur" : "North to south"],
                  [90, es ? "Este a oeste" : "East to west"],
                  [45, es ? "Diagonal" : "Diagonal"],
                ] as const
              ).map(([a, l]) => (
                <button
                  key={a}
                  onClick={() => p.setSlice({ ...p.slice, angle: a })}
                  className={`flex-1 border px-2 py-1 text-[14px] ${p.slice.angle === a ? "border-foreground bg-foreground text-black" : "border-border-strong hover:bg-secondary"}`}
                >
                  {l}
                </button>
              ))}
            </div>
            {p.stats && <Profile lang={p.lang} data={p.profile} km={p.profileKm} level={p.stats.level} lagoon={p.stats.lagoon} />}
          </>
        )}
      </div>

      <div className="border-t border-border px-4 py-1.5">
        <Range label={es ? "Exageración vertical" : "Vertical exaggeration"} value={p.exaggeration} display={`${p.exaggeration}×`} min={1} max={40} step={1} onChange={p.setExaggeration} />
        <Range
          label={es ? "Transparencia del agua" : "Water transparency"}
          value={1 - p.waterOpacity}
          display={`${Math.round((1 - p.waterOpacity) * 100)}%`}
          min={0.05}
          max={0.9}
          step={0.05}
          onChange={(v) => p.setWaterOpacity(1 - v)}
        />
        <Range
          label={es ? "Nivel del agua" : "Water level"}
          value={p.waterDelta}
          display={`${p.waterDelta > 0 ? "+" : p.waterDelta < 0 ? "−" : ""}${Math.abs(p.waterDelta).toFixed(2)} m`}
          min={-3}
          max={3}
          step={0.25}
          onChange={p.setWaterDelta}
        />
        {p.stats && (
          <p className="pb-1 text-[15px] leading-snug">
            {p.clipped ? (es ? "Bajo el agua dentro de su área:" : "Under water inside your area:") : isFlagship() ? (es ? "Bajo el agua dentro del refugio:" : "Under water inside the refuge:") : es ? "Bajo el agua dentro del área:" : "Under water inside the area:"}{" "}
            <span className="font-mono text-[13px] tnum">{fmtNum(p.lang, p.stats.floodedHa)} ha</span>
            {p.waterDelta !== 0 && <span className="text-faint"> {es ? "(simulado)" : "(simulated)"}</span>}
          </p>
        )}
      </div>

      {!p.compact && cov && (
        <ul className="border-t border-border px-4 py-2">
          {cover.map((c) => (
            <li key={c.code} className="flex items-center gap-2.5 py-[1px] text-[14.5px]">
              <span className="size-3 shrink-0" style={{ background: `rgb(${c.rgb.join(",")})` }} />
              <span className="flex-1">{es ? c.es : c.en}</span>
              {/* the totals are for the whole refuge, so they are left out for a lassoed area */}
              {!p.clipped && <span className="font-mono text-[12px] text-muted-foreground tnum">{fmtNum(p.lang, c.ha)} ha</span>}
            </li>
          ))}
          <li className="flex items-center gap-2.5 py-[1px] text-[14.5px]">
            <span className="size-3 shrink-0 bg-[#6b5a44]" />
            <span className="flex-1">{es ? "Fondo estimado bajo el agua" : "Estimated bed under water"}</span>
          </li>
        </ul>
      )}
      <p className="border-t border-border px-4 py-2.5 text-[13.5px] italic leading-snug text-faint">
        {es
          ? "El fondo bajo el agua es una estimación: más hondo donde hubo agua más años (JRC), hasta 3 m. Ningún satélite ve el fondo. El nivel simulado no es un pronóstico."
          : "The bed under the water is an estimate: deeper where water was present more years (JRC), down to 3 m. No satellite sees the bottom. The simulated level is not a forecast."}
      </p>
    </section>
  );
}
