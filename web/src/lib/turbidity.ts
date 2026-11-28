// The water-quality signal (UN SDG target 6.3), written by the pipeline (`run.py turbidity`): how cloudy the water
// looks on clear days in Sentinel-2 optical images, as NDTI = (red − green) / (red + green) over water, against the
// site's own clear-day record. Radar can't see water quality and optical satellites can't see through cloud, so
// this only exists on clear days. It is a signal, not proof and not a chemical test, and it names no one.
import { dataUrl } from "./site";

export type TurbidityLevel = "usual" | "higher" | "much-higher";
export type TurbidityDate = {
  date: string;
  ndti: number;
  ndtiP90?: number;
  waterPixels: number;
  clearShare: number;
  level: TurbidityLevel;
  png: string;
};
export type Turbidity = {
  index: string;
  source: string;
  note?: string;
  baseline: { n: number; p25: number; p50: number; p75: number; p90: number; from?: string; to?: string };
  dates: TurbidityDate[];
  latest?: TurbidityDate;
};

let p: { key: string; p: Promise<Turbidity | null> } | null = null;
export function loadTurbidity(): Promise<Turbidity | null> {
  const url = dataUrl("turbidity.json");
  if (!p || p.key !== url)
    p = {
      key: url,
      p: fetch(url)
        .then((r) => (r.ok && (r.headers.get("content-type") ?? "").includes("json") ? (r.json() as Promise<Turbidity>) : null))
        .then((t) => (t && Array.isArray(t.dates) && t.dates.length ? t : null))
        .catch(() => null),
    };
  return p.p;
}

/** The levels' colours, from the map's own clear-to-murky ramp (teal to brown), kept apart from the drainage and
 *  drying ochre so a cloudy-water signal never reads as "dry". */
export const TURB_COLOR: Record<TurbidityLevel, string> = { usual: "#2f9a94", higher: "#c9a04e", "much-higher": "#c0703c" };

/** The clear day closest to (and not after) a date, else the first one after it. */
export function clearDayFor(t: Turbidity, date: string): TurbidityDate | null {
  const before = t.dates.filter((d) => d.date <= date);
  return before[before.length - 1] ?? t.dates[0] ?? null;
}
