import terrain from "../../public/data/terrain.json";
import { fmtNum, t, type Lang } from "../i18n";

type Cover = { code: number; es: string; en: string; ha: number; rgb: number[] };

/** Legend for the 3D view: real land cover inside the refuge (ESA WorldCover) and the elevation range. */
export function TerrainPanel({ lang, compact }: { lang: Lang; compact?: boolean }) {
  const cover = Object.values(terrain.cover) as Cover[];
  const e = terrain.elevation;
  return (
    <section className={compact ? "" : "w-[320px] border border-border bg-panel"} aria-label={t(lang, "terrainTitle")}>
      <div className="px-4 pt-3">
        <h2 className="text-[19px] italic">{t(lang, "terrainTitle")}</h2>
        <p className="mt-0.5 text-[15px] leading-snug text-muted-foreground">
          {lang === "es"
            ? `El terreno va de ${fmtNum(lang, e.minM)} a ${fmtNum(lang, e.maxM)} m. La laguna está a unos ${fmtNum(lang, e.openWaterSurfaceM ?? e.minM)} m. Relieve exagerado 14 veces.`
            : `The land runs from ${fmtNum(lang, e.minM)} to ${fmtNum(lang, e.maxM)} m. The lagoon sits at about ${fmtNum(lang, e.openWaterSurfaceM ?? e.minM)} m. Relief exaggerated 14 times.`}
        </p>
      </div>
      <ul className="mt-2 border-t border-border px-4 py-2">
        {cover.map((c) => (
          <li key={c.code} className="flex items-center gap-2.5 py-[2px] text-[15.5px]">
            <span className="size-3 shrink-0" style={{ background: `rgb(${c.rgb.join(",")})` }} />
            <span className="flex-1">{lang === "es" ? c.es : c.en}</span>
            <span className="font-mono text-[12.5px] text-muted-foreground tnum">{fmtNum(lang, c.ha)} ha</span>
          </li>
        ))}
        <li className="flex items-center gap-2.5 py-[2px] text-[15.5px]">
          <span className="size-3 shrink-0 bg-[#2563eb]" />
          <span className="flex-1">{t(lang, "terrainWater")}</span>
        </li>
      </ul>
      <p className="border-t border-border px-4 py-2.5 text-[14px] italic leading-snug text-faint">{t(lang, "terrainNote")}</p>
      <p className="px-4 pb-3 font-mono text-[11px] text-faint">ESA WorldCover 2021, Copernicus DEM, JRC</p>
    </section>
  );
}
