import passesJson from "./passes.json";
import { isFlagship } from "../lib/site";

export type Pass = {
  id: string;
  n: number;
  cycle: number;
  track: number;
  direction: "ascending" | "descending";
  frame: number;
  date: string;
  time: string;
  crid: string;
  collection: "validated" | "provisional";
  /** Written by pipeline/run.py passes. When present, it replaces the sample values. */
  measured?: {
    openWaterHa: number;
    vegWaterHa: number;
    coverage: number;
    openThresholdDb: number;
    normal: { lowHa: number; medianHa: number; highHa: number; dates: number } | null;
    pctOpenVsNormal: number | null;
    check: { operaDate: string; precision: number; recall: number; f1: number; pixels: number } | null;
    overlay: string;
  };
  /** SAMPLE values, not measurements. Used only until the pipeline has measured this pass (flagship only). */
  sample?: {
    openWaterHa: number;
    vegWaterHa: number;
    normalHa: number;
    normalLowHa: number;
    normalHighHa: number;
  };
};

/** The current site's passes: the flagship's are bundled; other sites' are loaded before the app renders. */
export let passes = passesJson as Pass[];
export function setPasses(list: Pass[]) {
  passes = list;
}

/** One view of a pass's numbers, measured when available, sample otherwise. */
export function figures(p: Pass) {
  const m = p.measured;
  if (m && m.normal) {
    return {
      isSample: false,
      openWaterHa: m.openWaterHa,
      vegWaterHa: m.vegWaterHa,
      // OPERA's history is open water, so the comparison with normal uses open water only
      compareHa: m.openWaterHa,
      normalHa: m.normal.medianHa,
      normalLowHa: m.normal.lowHa,
      normalHighHa: m.normal.highHa,
      f1: m.check?.f1 ?? null,
      overlay: m.overlay,
      comparesOpenOnly: true,
    };
  }
  const s = p.sample!;
  return {
    isSample: true,
    openWaterHa: s.openWaterHa,
    vegWaterHa: s.vegWaterHa,
    compareHa: s.openWaterHa + s.vegWaterHa,
    normalHa: s.normalHa,
    normalLowHa: s.normalLowHa,
    normalHighHa: s.normalHighHa,
    f1: null as number | null,
    overlay: null as string | null,
    comparesOpenOnly: false,
  };
}

export const totalHa = (p: Pass) => figures(p).openWaterHa + figures(p).vegWaterHa;
export const pctVsNormal = (p: Pass) => {
  const f = figures(p);
  return Math.round((f.compareHa / f.normalHa - 1) * 100);
};

/** Previous pass on the same track: only same-track pairs are compared. */
export function previousSameTrack(p: Pass): Pass | undefined {
  return [...passes].reverse().find((q) => q.track === p.track && q.date < p.date);
}

export const passCode = (p: Pass) => `${String(p.track).padStart(3, "0")}${p.direction === "ascending" ? "A" : "D"}`;

/** View centred on Laguna Caño Negro (OSM). */
export const LAGOON_CENTER: [number, number] = [-84.7835, 10.885];
export const REFUGE_BOUNDS: [[number, number], [number, number]] = [
  [-84.835, 10.80],
  [-84.704, 10.956],
];

export type Flag = {
  id: string;
  hectares: number;
  firstSeen: string;
  passesDry: number;
  centroid: [number, number];
  /** its colour and map hatch (lib/palette.ts), set by siteFlags() */
  color?: string;
  pattern?: string;
};

/** flags.json, written by the pipeline's drainage detector (`run.py flags`): areas usually wet at this time of year
 *  but dry on several radar passes in a row. The same file the iPhone app syncs. Every one needs checking on the ground. */
export type DetectedFlag = Flag & { ring: [number, number][] };
let detected: GeoJSON.FeatureCollection<GeoJSON.Polygon, Flag> | null = null;
export function setDetectedFlags(list: DetectedFlag[]) {
  detected = {
    type: "FeatureCollection",
    features: list.map(({ ring, ...p }) => ({ type: "Feature", properties: { id: p.id, hectares: p.hectares, firstSeen: p.firstSeen, passesDry: p.passesDry, centroid: p.centroid }, geometry: { type: "Polygon", coordinates: [ring] } })),
  };
}
/** true while the flagship shows the hand-placed examples: label them "Example, not a real finding" */
export const flagsAreExamples = () => !detected?.features.length && isFlagship();
/** the detector ran here and found nothing real (the examples then still show how a flag looks, labelled) */
export const detectorFoundNone = () => !!detected && detected.features.length === 0;
/** The current site's possible-drainage flags: the detector's when it found any, else (at the flagship) the two
 *  labelled examples, PD-01 and PD-02, with their fix plans, as the panel showed them before the detector, else none. */
export const siteFlags = (): GeoJSON.FeatureCollection<GeoJSON.Polygon, Flag> => {
  const fc = detected?.features.length ? detected : isFlagship() ? sampleFlags : { type: "FeatureCollection" as const, features: [] };
  // drainage stays in its own terracotta hatch
  return { ...fc, features: fc.features.map((f) => ({ ...f, properties: { ...f.properties, color: "#B4532A", pattern: "hatch-dry" } })) };
};
/** whether the detector has run for this site (so "0 flags" is a finding, not a gap) */
export const flagsChecked = () => !!detected || isFlagship();

/** SAMPLE flags only, placed to demonstrate the feature. Not findings. */
export const sampleFlags: GeoJSON.FeatureCollection<GeoJSON.Polygon, Flag> = {
  type: "FeatureCollection",
  features: [
    {
      type: "Feature",
      properties: { id: "PD-01", hectares: 41, firstSeen: "2026-11-05", passesDry: 4, centroid: [-84.7262, 10.9148] },
      geometry: {
        type: "Polygon",
        coordinates: [[
          [-84.7305, 10.9172], [-84.7228, 10.9179], [-84.7214, 10.9151], [-84.7231, 10.9121],
          [-84.7290, 10.9116], [-84.7312, 10.9139], [-84.7305, 10.9172],
        ]],
      },
    },
    {
      type: "Feature",
      properties: { id: "PD-02", hectares: 23, firstSeen: "2026-11-12", passesDry: 3, centroid: [-84.8128, 10.8362] },
      geometry: {
        type: "Polygon",
        coordinates: [[
          [-84.8158, 10.8381], [-84.8101, 10.8384], [-84.8094, 10.8352], [-84.8127, 10.8337],
          [-84.8160, 10.8350], [-84.8158, 10.8381],
        ]],
      },
    },
  ],
};
