import passesJson from "./passes.json";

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
  /** SAMPLE values, not measurements. Replaced by pipeline output. */
  sample: {
    openWaterHa: number;
    vegWaterHa: number;
    normalHa: number;
    normalLowHa: number;
    normalHighHa: number;
  };
};

export const passes = passesJson as Pass[];

export const totalHa = (p: Pass) => p.sample.openWaterHa + p.sample.vegWaterHa;
export const pctVsNormal = (p: Pass) => Math.round((totalHa(p) / p.sample.normalHa - 1) * 100);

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
};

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
