// The watched wetland this page shows. Chosen once from the URL before the app renders (main.tsx):
// "/map/<slug>" is a site in pipeline/sites.json or an area a visitor had measured ("area-<hash>", lib/measure.ts);
// "/map" alone opens the flagship (Caño Negro); "/americas" is choosing another one (Explorer.tsx).
// Every map, grid and file path reads from here instead of hard-coding Caño Negro.
import sitesJson from "../data/sites.json";
import jrc from "../../public/data/jrc.json";
import terrain from "../../public/data/terrain.json";

export type SiteLabel = { key: string; name: string; en?: string; at: [number, number]; kind: "town" | "water" };
export type Site = {
  slug: string;
  name: string;
  country: string;
  place: string;
  bbox: [number, number, number, number];
  center: [number, number];
  zoom: number;
  res: number;
  flagship?: boolean;
  problem: string;
  sources: string[];
  sdg: string;
  labels?: SiteLabel[];
  osm?: { type: string; id: number } | null;
  /** an area a visitor drew and had measured on request (pipeline/serve.py); its outline is the drawn ring */
  custom?: boolean;
  ring?: [number, number][];
  createdAt?: string;
};

export const SITES = sitesJson as unknown as Site[];
export let site: Site = SITES.find((s) => s.flagship) ?? SITES[0];
export function setSite(s: Site) {
  site = s;
}
export const isFlagship = () => !!site.flagship;
export const isCustom = () => !!site.custom;

/** Where this site's pipeline files live. */
export const dataUrl = (p: string) => `${site.flagship ? "/data" : `/data/sites/${site.slug}`}/${p}`;
/** The page that shows a site. */
export const sitePath = (s: Site = site) => `/map/${s.slug}`;

export const bounds = () => ({ w: site.bbox[0], s: site.bbox[1], e: site.bbox[2], n: site.bbox[3] });
export const kmPerDegLon = () => 111.32 * Math.cos((site.center[1] * Math.PI) / 180);
export const KM_PER_DEG_LAT = 110.6;
/** Hectares in one grid cell at the site's latitude (the pipeline grid, `res` degrees). */
export const gridCellHa = () => site.res * kmPerDegLon() * site.res * KM_PER_DEG_LAT * 100;

export const siteLabels = (): SiteLabel[] => site.labels ?? [{ key: "site", name: site.name, at: site.center, kind: "water" }];

/** Site facts the record card and the build steps quote. The flagship uses JRC 1984-2021; others the OPERA months. */
export type Summary = {
  refugeHa: number;
  everWetHa: number;
  everWetSpan: string;
  mostlyWetHa?: number;
  elevation: { minM: number; maxM: number };
  historySource: string;
  latest?: { date: string; openWaterHa: number; vegWaterHa: number; pctOpenVsNormal: number | null };
};
let summary: Summary | null = null;
export function setSummary(s: Summary) {
  summary = s;
}
export function siteSummary(): Summary {
  if (site.flagship || !summary)
    return {
      refugeHa: Object.values(terrain.cover as Record<string, { ha: number }>).reduce((a, c) => a + c.ha, 0),
      everWetHa: jrc.refuge.everWaterHa,
      everWetSpan: "1984–2021",
      mostlyWetHa: jrc.refuge.occurrence50Ha,
      elevation: { minM: terrain.elevation.minM, maxM: terrain.elevation.maxM },
      historySource: "JRC Global Surface Water",
    };
  return summary;
}
