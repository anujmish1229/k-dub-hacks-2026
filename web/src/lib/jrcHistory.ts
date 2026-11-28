// The water in any year or month: JRC Global Surface Water (Landsat) year by year and month by month 1984-2021
// (`run.py jrc-history` writes jrc-history.json and the maps), plus the site's NASA OPERA monthly maps since 2024
// (history.json). Two sensors: Landsat is optical (no data under cloud, hence "seen"), OPERA DSWx-S1 is radar.
import { dataUrl } from "./site";
import { loadHistory } from "./frames";

export type JrcYear = { year: number; permanentHa: number; seasonalHa: number; seen: number; png: string | null };
export type MonthMap = { month: string; ha: number; seen: number | null; png: string | null; source: "jrc" | "opera" };
export type WaterRecord = { years: JrcYear[]; months: MonthMap[]; jrc: boolean };

let p: { key: string; p: Promise<WaterRecord> } | null = null;
export function loadWaterRecord(): Promise<WaterRecord> {
  const key = dataUrl("jrc-history.json");
  if (!p || p.key !== key)
    p = {
      key,
      p: Promise.all([
        fetch(key)
          .then((r) => (r.ok && (r.headers.get("content-type") ?? "").includes("json") ? r.json() : null))
          .catch(() => null) as Promise<{ years?: JrcYear[]; months?: { month: string; waterHa: number; seen: number; png: string | null }[] } | null>,
        loadHistory(),
      ]).then(([j, h]) => {
        const months: MonthMap[] = [
          ...(j?.months ?? []).map((m) => ({ month: m.month, ha: m.waterHa, seen: m.seen, png: m.png, source: "jrc" as const })),
          ...(h?.frames ?? []).map((f) => ({ month: f.month, ha: f.openWaterHa, seen: f.coverage ?? null, png: f.png, source: "opera" as const })),
        ].sort((a, b) => a.month.localeCompare(b.month));
        return { years: j?.years ?? [], months, jrc: !!j };
      }),
    };
  return p.p;
}
