import { useEffect, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import type { Map as MLMap } from "maplibre-gl";
import type { StyleSpecification } from "@maplibre/maplibre-gl-style-spec";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";

maplibregl.setWorkerUrl(workerUrl);
import { X } from "lucide-react";
import { siteFlags, type Flag } from "../data";
import { ZONE_COLORS } from "../lib/palette";
import { bounds, dataUrl, isFlagship, site, siteLabels } from "../lib/site";
import { t, fmtDate, type Lang, type Key } from "../i18n";
import { cloudDataUrl, dither } from "./textures";

// (a "radar" mode, a dotted look drawn from the map outlines rather than NISAR data, was removed 28 Nov)
export type MapMode = "result" | "history" | "terrain" | "drink";
const EXAGGERATION = 14; // the land rises only ~25 m across the refuge

// overlays sit on the grid the pipeline writes for the current site (its bbox)
const corners = (b: { w: number; s: number; e: number; n: number }): [[number, number], [number, number], [number, number], [number, number]] => [
  [b.w, b.n],
  [b.e, b.n],
  [b.e, b.s],
  [b.w, b.s],
];

export type RiskProps = {
  risk: "high" | "medium" | "low";
  kind: string;
  name?: string;
  flood: boolean;
  lowLying: boolean;
  aboveLagoonM: number | null;
  farmSharePct: number;
};

type Hit = {
  kind: "open" | "veg" | "dry" | "drained" | "risk";
  risk?: RiskProps;
  lngLat: [number, number];
  x: number;
  y: number;
  flag?: Flag;
};

type Props = {
  lang: Lang;
  mode: MapMode;
  lensOn: boolean;
  focusFlag: string | null;
  onFocusFlag: (id: string | null) => void;
  /** lasso: which area is being drawn, the finished areas, and the callback when one is drawn */
  drawing?: "A" | "B" | "canal" | null;
  areas?: { A?: [number, number][]; B?: [number, number][] };
  /** a finished lasso (closed ring) or, for "canal", the open line as drawn */
  onDrawn?: (id: "A" | "B" | "canal", ring: [number, number][]) => void;
  /** simulation: when set, a click picks a point instead of pinning the spot card */
  onPick?: ((at: [number, number]) => void) | null;
  /** simulation drawing: the flow route and the canal, as lines */
  simLines?: GeoJSON.FeatureCollection;
  /** simulation raster on the pipeline grid (e.g. what a canal could drain), as a data URL */
  simImage?: string | null;
  /** an extra raster on the pipeline grid shown in place of the pass result (time machine, change map) */
  frameImage?: string | null;
  /** what the lens is over as it moves (the build's "find hidden water" task) */
  onHoverKind?: (kind: Hit["kind"]) => void;
  /** hide the example drainage areas (the layer breakdown has no step for them) */
  hideFlags?: boolean;
  /** the base: the colour satellite photo instead of the dimmed grey one (the layer picker's corner tile) */
  satellite?: boolean;
  /** measured class overlay for the selected pass (pipeline output), if any */
  overlay?: string | null;
  /** px reserved by floating UI, so the lens and camera avoid it */
  padding?: { left: number; right: number; top: number; bottom: number };
};

const ESRI = "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";
const ESRI_ATTR = "Imagery © Esri, Maxar, Earthstar Geographics";
const OSM_ATTR = "Water, wetland and refuge outlines © OpenStreetMap contributors";
const cloudExtent = (): [[number, number], [number, number], [number, number], [number, number]] => {
  const b = bounds();
  const p = 0.025;
  return [
    [b.w - p, b.n + p],
    [b.e + p, b.n + p],
    [b.e + p, b.s - p],
    [b.w - p, b.s - p],
  ];
};


const EMPTY: GeoJSON.FeatureCollection = { type: "FeatureCollection", features: [] };
const JRC_TILES = "https://storage.googleapis.com/global-surface-water/tiles2021/occurrence/{z}/{x}/{y}.png";
const JRC_ATTR = "Water history: EC JRC / Google, Global Surface Water 1984–2021";

function analysisStyle(): StyleSpecification {
  const flag = isFlagship();
  const style: StyleSpecification = {
  version: 8,
  sources: {
    esri: { type: "raster", tiles: [ESRI], tileSize: 256, maxzoom: 18, attribution: ESRI_ATTR },
    water: { type: "geojson", data: dataUrl("osm-water.geojson"), attribution: OSM_ATTR },
    wetland: { type: "geojson", data: flag ? dataUrl("osm-wetland.geojson") : EMPTY },
    rivers: { type: "geojson", data: dataUrl("osm-rivers.geojson") },
    refuge: { type: "geojson", data: flag || site.osm || site.custom ? dataUrl("osm-refuge.geojson") : EMPTY },
    flags: { type: "geojson", data: siteFlags(), promoteId: "id" },
    // the flagship has its own JRC and land-cover rasters; elsewhere the global JRC tiles stand in
    jrc: flag ? { type: "image", url: dataUrl("jrc-occurrence.png"), coordinates: corners(bounds()) } : { type: "raster", tiles: [JRC_TILES], tileSize: 256, maxzoom: 13, attribution: JRC_ATTR },
    ...(flag ? { landcover: { type: "image" as const, url: dataUrl("landcover.png"), coordinates: corners(bounds()) } } : {}),
    risk: { type: "geojson", data: flag ? dataUrl("water-risk.geojson") : EMPTY },
    areas: { type: "geojson", data: { type: "FeatureCollection", features: [] } },
    sketch: { type: "geojson", data: { type: "FeatureCollection", features: [] } },
    sim: { type: "geojson", data: { type: "FeatureCollection", features: [] } },
    dem: {
      type: "raster-dem",
      tiles: ["https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"],
      tileSize: 256,
      maxzoom: 15,
      encoding: "terrarium",
      attribution: "Elevation: AWS Terrain Tiles (SRTM and others)",
    },
    hillsrc: { type: "raster-dem", tiles: ["https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"], tileSize: 256, maxzoom: 15, encoding: "terrarium" },
  },
  layers: [
    { id: "ground", type: "background", paint: { "background-color": "#000" } },
    // radar look: 1-bit dither
    // result look
    { id: "photo-dim", type: "raster", source: "esri", paint: { "raster-saturation": -0.55, "raster-contrast": 0, "raster-brightness-min": 0.08, "raster-brightness-max": 0.86 } },
    { id: "veg-fill", type: "fill", source: "wetland", paint: { "fill-pattern": "dots-veg" } },
    { id: "veg-line", type: "line", source: "wetland", paint: { "line-color": "#6FA3D9", "line-width": 0.8, "line-opacity": 0.8 } },
    { id: "water-fill", type: "fill", source: "water", paint: { "fill-pattern": "dots-water" } },
    { id: "rivers-line", type: "line", source: "rivers", paint: { "line-color": "#2B6CB0", "line-width": ["interpolate", ["linear"], ["zoom"], 10, 0.9, 15, 3.5] } },
    // terrain: land cover draped on the relief, shaded
    { id: "landcover", type: "raster", source: "landcover", paint: { "raster-opacity": 0.92, "raster-fade-duration": 0 }, layout: { visibility: "none" } },
    { id: "hillshade", type: "hillshade", source: "hillsrc", paint: { "hillshade-exaggeration": 0.6, "hillshade-shadow-color": "#000000", "hillshade-highlight-color": "#f2f0ea", "hillshade-accent-color": "#000000" }, layout: { visibility: "none" } },
    // history: JRC 1984-2021
    { id: "jrc", type: "raster", source: "jrc", paint: { "raster-opacity": 1, "raster-fade-duration": 0, "raster-resampling": "nearest" }, layout: { visibility: "none" } },
    // shared
    { id: "flags-fill", type: "fill", source: "flags", paint: { "fill-pattern": ["coalesce", ["get", "pattern"], "hatch-dry"] } },
    { id: "flags-line", type: "line", source: "flags", paint: { "line-color": ["coalesce", ["get", "color"], "#B4532A"], "line-width": ["case", ["boolean", ["feature-state", "focus"], false], 2.5, 1.25] } },
    { id: "refuge-line", type: "line", source: "refuge", paint: { "line-color": "#f2f0ea", "line-width": 1, "line-dasharray": [3, 3], "line-opacity": 0.7 } },
    // lasso areas: A solid, B dashed, both bone
    { id: "areas-fill", type: "fill", source: "areas", paint: { "fill-color": "#f2f0ea", "fill-opacity": 0.08 } },
    { id: "areas-line-a", type: "line", source: "areas", filter: ["==", ["get", "id"], "A"], paint: { "line-color": "#f2f0ea", "line-width": 2 } },
    { id: "areas-line-b", type: "line", source: "areas", filter: ["==", ["get", "id"], "B"], paint: { "line-color": "#f2f0ea", "line-width": 2, "line-dasharray": [2, 1.5] } },
    { id: "sketch-line", type: "line", source: "sketch", paint: { "line-color": "#f2f0ea", "line-width": 2 } },
    // simulation: the canal in drainage ochre, the route water takes in water blue over a black casing
    { id: "sim-canal", type: "line", source: "sim", filter: ["==", ["get", "kind"], "canal"], paint: { "line-color": "#B4532A", "line-width": 3.5 } },
    { id: "sim-path-casing", type: "line", source: "sim", filter: ["==", ["get", "kind"], "path"], layout: { "line-join": "round", "line-cap": "round" }, paint: { "line-color": "#000", "line-width": 6, "line-opacity": 0.7 } },
    { id: "sim-path", type: "line", source: "sim", filter: ["==", ["get", "kind"], "path"], layout: { "line-join": "round", "line-cap": "round" }, paint: { "line-color": "#1F5A99", "line-width": 2.5 } },
    // drainage fixes (lib/fix.ts): the route that would bring water back, and the route water leaves by
    { id: "sim-outlet", type: "line", source: "sim", filter: ["==", ["get", "kind"], "outlet"], layout: { "line-join": "round", "line-cap": "round" }, paint: { "line-color": "#B4532A", "line-width": 2, "line-dasharray": [1.5, 1.5], "line-opacity": 0.9 } },
    { id: "sim-fix-casing", type: "line", source: "sim", filter: ["==", ["get", "kind"], "fix"], layout: { "line-join": "round", "line-cap": "round" }, paint: { "line-color": "#000", "line-width": 7, "line-opacity": 0.7 } },
    { id: "sim-fix", type: "line", source: "sim", filter: ["==", ["get", "kind"], "fix"], layout: { "line-join": "round" }, paint: { "line-color": "#1F5A99", "line-width": 3.5, "line-dasharray": [2, 1.2] } },
    // which way the water goes along a planned channel (blue) and out of a drained area (ochre)
    { id: "sim-fix-arrows", type: "symbol", source: "sim", filter: ["==", ["get", "kind"], "fix"], layout: { "symbol-placement": "line", "symbol-spacing": 70, "icon-image": "arrow-blue", "icon-allow-overlap": true, "icon-ignore-placement": true, "icon-rotation-alignment": "map" } },
    { id: "sim-outlet-arrows", type: "symbol", source: "sim", filter: ["==", ["get", "kind"], "outlet"], layout: { "symbol-placement": "line", "symbol-spacing": 60, "icon-image": "arrow-ochre", "icon-size": 0.8, "icon-allow-overlap": true, "icon-ignore-placement": true, "icon-rotation-alignment": "map" } },
    // At risk (lib/risk.ts): the path to a safer well site, bone dashed
    { id: "sim-well", type: "line", source: "sim", filter: ["==", ["get", "kind"], "well"], paint: { "line-color": "#f2f0ea", "line-width": 2, "line-dasharray": [1, 1.5] } },
    {
      id: "sim-pts",
      type: "circle",
      source: "sim",
      filter: ["all", ["==", ["geometry-type"], "Point"], ["!", ["in", ["get", "kind"], ["literal", ["focus", "label"]]]]],
      paint: {
        "circle-radius": ["match", ["get", "kind"], "block", 7, "pond", 8, "well", 7, "source", 6, "home-high", 5.5, "home-medium", 4.5, 5],
        "circle-color": ["match", ["get", "kind"], "end", "#2B6CB0", "source", "#2B6CB0", "pond", "#2B6CB0", "block", "#B4532A", "home-high", "#C0392B", "home-medium", "#B7791F", "#f2f0ea"],
        "circle-stroke-color": "#000",
        "circle-stroke-width": 1.5,
      },
    },
    // drinking-water risk at homes: red high, amber medium, bone low
    {
      id: "risk-points",
      type: "circle",
      source: "risk",
      layout: { visibility: "none", "circle-sort-key": ["match", ["get", "risk"], "high", 3, "medium", 2, 1] },
      paint: {
        "circle-radius": ["interpolate", ["linear"], ["zoom"], 11, ["match", ["get", "risk"], "low", 2.5, 4.5], 15, ["match", ["get", "risk"], "low", 5, 8]],
        "circle-color": ["match", ["get", "risk"], "high", "#C0392B", "medium", "#B7791F", "#f2f0ea"],
        "circle-opacity": ["match", ["get", "risk"], "low", 0.7, 1],
        "circle-stroke-color": "#000000",
        "circle-stroke-width": 1,
      },
    },
  ],
  };
  // drop layers whose source this site does not have (land cover is flagship only)
  style.layers = style.layers.filter((l) => !("source" in l) || (l.source as string) in style.sources);
  return style;
}

function photoStyle(): StyleSpecification {
  return {
    version: 8,
    sources: {
      esri: { type: "raster", tiles: [ESRI], tileSize: 256, maxzoom: 18 },
      refuge: { type: "geojson", data: isFlagship() || site.osm || site.custom ? dataUrl("osm-refuge.geojson") : EMPTY },
    },
    layers: [
      { id: "ground", type: "background", paint: { "background-color": "#000" } },
      { id: "photo", type: "raster", source: "esri", paint: { "raster-saturation": -0.25, "raster-brightness-max": 0.7 } },
      { id: "refuge-line", type: "line", source: "refuge", paint: { "line-color": "#ffffff", "line-width": 1, "line-dasharray": [3, 3], "line-opacity": 0.85 } },
    ],
  };
}

/** A chevron pointing right (east): line-placed symbols turn it along the line, so it shows which way water goes. */
function arrow(color: string) {
  const c = document.createElement("canvas");
  c.width = 22;
  c.height = 16;
  const g = c.getContext("2d")!;
  g.lineCap = g.lineJoin = "round";
  g.strokeStyle = "rgba(0,0,0,0.85)";
  g.lineWidth = 6;
  g.beginPath();
  g.moveTo(6, 3);
  g.lineTo(15, 8);
  g.lineTo(6, 13);
  g.stroke();
  g.strokeStyle = color;
  g.lineWidth = 3;
  g.stroke();
  return { width: 22, height: 16, data: new Uint8Array(g.getImageData(0, 0, 22, 16).data.buffer) };
}

function hatch(color: string, angle: 45 | 135) {
  const s = 8;
  const c = document.createElement("canvas");
  c.width = c.height = s;
  const g = c.getContext("2d")!;
  g.strokeStyle = color;
  g.lineWidth = 1.5;
  g.beginPath();
  for (let o = -s; o <= s * 2; o += s / 2) {
    if (angle === 45) {
      g.moveTo(o, s);
      g.lineTo(o + s, 0);
    } else {
      g.moveTo(o, 0);
      g.lineTo(o + s, s);
    }
  }
  g.stroke();
  return g.getImageData(0, 0, s, s);
}

const VIS = (on: boolean) => (on ? "visible" : "none");

export function LensMap({ lang, mode, lensOn, focusFlag, onFocusFlag, overlay, padding, drawing = null, areas, onDrawn, onPick = null, simLines, simImage = null, frameImage = null, onHoverKind, hideFlags = false, satellite = false }: Props) {
  const baseRef = useRef<HTMLDivElement>(null);
  const topRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MLMap | null>(null);
  const [ready, setReady] = useState(false);
  const [hover, setHover] = useState<Hit | null>(null);
  const [pinned, setPinned] = useState<Hit | null>(null);
  // the pinned spot follows its place on the map (not the screen) as the map pans and zooms; the pin icon dropped
  // there grows as the cursor comes near it and shrinks as it moves away
  const pinnedRef = useRef<Hit | null>(null);
  pinnedRef.current = pinned;
  const pinScaleRef = useRef<HTMLDivElement>(null);
  const scalePin = (x: number | null, y: number | null) => {
    const el = pinScaleRef.current, pin = pinnedRef.current;
    if (!el) return;
    let s = 1;
    if (pin && x !== null && y !== null) {
      const d = Math.hypot(x - pin.x, y - pin.y);
      s = 0.8 + 0.9 * Math.exp(-(d * d) / (2 * 95 * 95)); // 1.7 on the pin, about 1.35 at 95 px, 0.8 far away
    }
    el.style.transform = `translate(-50%, -100%) scale(${s.toFixed(3)})`;
  };
  const [labelPos, setLabelPos] = useState<Record<string, { x: number; y: number }>>({});
  // a plan's labels (points in simLines with a `label`): placed in screen space like the place names, kept in step
  type PlanLabel = { at: [number, number]; text: string; step: number | null; tone: string };
  const planRef = useRef<PlanLabel[]>([]);
  const [planPos, setPlanPos] = useState<(PlanLabel & { x: number; y: number })[]>([]);
  const syncRef = useRef<(() => void) | null>(null);
  const [lensR, setLensR] = useState(120);
  const overlayRef = useRef<React.MutableRefObject<{ data: Uint8ClampedArray; w: number; h: number } | null> | null>(null);
  const lensOnRef = useRef(lensOn);
  lensOnRef.current = lensOn;
  const onPickRef = useRef(onPick);
  onPickRef.current = onPick;
  const onHoverKindRef = useRef(onHoverKind);
  onHoverKindRef.current = onHoverKind;
  const frameRef = useRef(frameImage);
  frameRef.current = frameImage;
  const lensRRef = useRef(lensR);
  lensRRef.current = lensR;

  useEffect(() => {
    const narrow = window.matchMedia("(max-width: 767px)").matches;
    setLensR(narrow ? 84 : 128);
    const base = new maplibregl.Map({
      container: baseRef.current!,
      style: analysisStyle(),
      center: site.center,
      zoom: narrow ? site.zoom - 0.7 : site.zoom,
      minZoom: Math.min(10.5, site.zoom - 2.5),
      maxZoom: 16.5,
      maxPitch: 75,
      maxBounds: [
        [bounds().w - 0.3, bounds().s - 0.3],
        [bounds().e + 0.3, bounds().n + 0.3],
      ],
      attributionControl: { compact: true },
      dragRotate: false,
      pitchWithRotate: false,
    });
    const top = new maplibregl.Map({
      container: topRef.current!,
      style: photoStyle(),
      center: site.center,
      zoom: narrow ? site.zoom - 0.7 : site.zoom,
      interactive: false,
      attributionControl: false,
    });
    base.touchZoomRotate.disableRotation();
    if (!narrow) base.addControl(new maplibregl.NavigationControl({ showCompass: false }), "bottom-right");
    mapRef.current = base;

    const addImages = () => {
      if (base.hasImage("hatch-veg")) return;
      base.addImage("hatch-veg", hatch("rgba(127,176,255,0.85)", 135));
      // the classified result drawn in Pathfinder's dot grammar: dense = open water, sparse = under vegetation
      base.addImage("dots-water", dither(48, 0.9, 11, 3, 2, [47, 138, 214], true));
      base.addImage("dots-veg", dither(48, 0.42, 13, 3, 2, [127, 176, 255], true));
      base.addImage("hatch-dry", hatch("rgba(210,154,78,0.95)", 45));
      // one hatch per zone colour (drainage flags: lib/palette.ts)
      ZONE_COLORS.forEach((c, k) => base.addImage(`hatch-z${k}`, hatch(c, 45)));
      base.addImage("arrow-blue", arrow("#1F5A99"));
      base.addImage("arrow-ochre", arrow("#B4532A"));
    };
    base.on("styleimagemissing", addImages);
    base.on("load", () => {
      addImages();
      setReady(true);
    });

    top.on("load", () => {
      top.addSource("clouds", { type: "image", url: cloudDataUrl(), coordinates: cloudExtent() });
      top.addLayer({ id: "clouds", type: "raster", source: "clouds", paint: { "raster-opacity": 0.96, "raster-fade-duration": 0 } });
    });

    const sync = () => {
      top.jumpTo({ center: base.getCenter(), zoom: base.getZoom(), bearing: base.getBearing(), pitch: base.getPitch() });
      const pos: Record<string, { x: number; y: number }> = {};
      for (const l of siteLabels()) {
        const p = base.project(l.at);
        pos[l.key] = { x: p.x, y: p.y };
      }
      setLabelPos(pos);
      setPlanPos(
        planRef.current.map((l) => {
          const p = base.project(l.at);
          return { ...l, x: p.x, y: p.y };
        }),
      );
      // the pinned spot stays on its place
      if (pinnedRef.current) {
        const p = base.project(pinnedRef.current.lngLat);
        setPinned((h) => (h ? { ...h, x: p.x, y: p.y } : h));
      }
    };
    syncRef.current = sync;
    base.on("move", sync);
    base.on("load", () => {
      sync();
      // start with the credits collapsed; the (i) button opens them
      base.getContainer().querySelector(".maplibregl-ctrl-attrib")?.classList.remove("maplibregl-compact-show");
    });

    // the map's box changes when the phone layout switches tabs: keep both maps sized together
    const ro = new ResizeObserver(() => {
      base.resize();
      top.resize();
      sync();
      const p = base.project(site.center);
      moveLens(p.x, p.y);
    });
    ro.observe(baseRef.current!);

    const classify = (pt: maplibregl.Point, lngLat: maplibregl.LngLat): Hit => {
      const layers = ["risk-points", "flags-fill", "water-fill", "veg-fill"].filter((l) => base.getLayer(l));
      const box: [maplibregl.PointLike, maplibregl.PointLike] = [
        [pt.x - 6, pt.y - 6],
        [pt.x + 6, pt.y + 6],
      ];
      const near = base.queryRenderedFeatures(box, { layers: ["risk-points"] });
      const feats = base.queryRenderedFeatures(pt, { layers });
      const ids = feats.map((f) => f.layer.id);
      const at: [number, number] = [lngLat.lng, lngLat.lat];
      if (near.length) return { kind: "risk", lngLat: at, x: pt.x, y: pt.y, risk: near[0].properties as unknown as RiskProps };
      if (ids.includes("flags-fill")) {
        const f = feats.find((x) => x.layer.id === "flags-fill")!;
        return { kind: "drained", lngLat: at, x: pt.x, y: pt.y, flag: f.properties as unknown as Flag };
      }
      const px = overlayRef.current?.current;
      if (px) {
        const b = bounds();
        const col = Math.floor(((lngLat.lng - b.w) / (b.e - b.w)) * px.w);
        const row = Math.floor(((b.n - lngLat.lat) / (b.n - b.s)) * px.h);
        if (col >= 0 && row >= 0 && col < px.w && row < px.h) {
          const i = (row * px.w + col) * 4;
          if (px.data[i + 3] > 0) return { kind: px.data[i] < 90 ? "open" : "veg", lngLat: at, x: pt.x, y: pt.y };
          return { kind: "dry", lngLat: at, x: pt.x, y: pt.y };
        }
      }
      if (ids.includes("water-fill")) return { kind: "open", lngLat: at, x: pt.x, y: pt.y };
      if (ids.includes("veg-fill")) return { kind: "veg", lngLat: at, x: pt.x, y: pt.y };
      return { kind: "dry", lngLat: at, x: pt.x, y: pt.y };
    };

    let raf = 0;
    base.on("mousemove", (e) => {
      if (drawingRef.current) return;
      if (onPickRef.current) {
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(() => moveLens(e.point.x, e.point.y));
        setHover(null);
        return;
      }
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        moveLens(e.point.x, e.point.y);
        scalePin(e.point.x, e.point.y);
        const hit = classify(e.point, e.lngLat);
        setHover(hit);
        onHoverKindRef.current?.(hit.kind);
      });
    });
    base.on("mouseout", () => {
      setHover(null);
      scalePin(null, null);
    });
    base.on("click", (e) => {
      if (drawingRef.current) return;
      if (onPickRef.current) {
        setPinned(null);
        onPickRef.current([e.lngLat.lng, e.lngLat.lat]);
        return;
      }
      const hit = classify(e.point, e.lngLat);
      // pin where the click landed (not the hover's last frame), so the pin sits exactly under the cursor
      setPinned({ ...hit, x: e.point.x, y: e.point.y, lngLat: [e.lngLat.lng, e.lngLat.lat] });
      onFocusFlag(hit.flag ? hit.flag.id : null);
      moveLens(e.point.x, e.point.y);
    });

    return () => {
      ro.disconnect();
      base.remove();
      top.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function moveLens(x: number, y: number) {
    const topEl = topRef.current;
    const ring = ringRef.current;
    if (!topEl || !ring || !lensOnRef.current) return;
    const R = lensRRef.current;
    const mask = `radial-gradient(circle ${R}px at ${x}px ${y}px, transparent ${R - 1}px, #000 ${R}px)`;
    topEl.style.maskImage = mask;
    topEl.style.webkitMaskImage = mask;
    ring.style.transform = `translate(${x - R}px, ${y - R}px)`;
    ring.style.opacity = "1";
  }

  // lens starts over the lagoon
  useEffect(() => {
    if (!ready || !mapRef.current) return;
    const p = mapRef.current.project(site.center);
    moveLens(p.x, p.y);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, lensR]);

  // lens on/off: off shows the full analysis layer
  useEffect(() => {
    const topEl = topRef.current;
    const ring = ringRef.current;
    if (!topEl || !ring) return;
    topEl.style.opacity = lensOn ? "1" : "0";
    ring.style.display = lensOn ? "block" : "none";
    if (lensOn && mapRef.current) {
      const p = mapRef.current.project(site.center);
      moveLens(p.x, p.y);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lensOn]);

  // camera padding so the lagoon sits in the visible gap between floating panels
  useEffect(() => {
    if (!ready || !mapRef.current || !padding) return;
    mapRef.current.setPadding(padding);
  }, [ready, padding?.left, padding?.right, padding?.top, padding?.bottom]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const m = mapRef.current;
    if (!ready || !m) return;
    if (!m.isStyleLoaded()) return;
    const terrain = mode === "terrain";
    const drink = mode === "drink";
    const history = mode === "history" || terrain || drink;
    m.setLayoutProperty("risk-points", "visibility", VIS(drink));
    const result = mode === "result";
    if (m.getLayer("landcover")) m.setLayoutProperty("landcover", "visibility", VIS(terrain));
    m.setLayoutProperty("hillshade", "visibility", VIS(terrain));
    if (terrain) {
      m.setTerrain({ source: "dem", exaggeration: EXAGGERATION });
      m.dragRotate.enable();
      m.touchZoomRotate.enableRotation();
      m.easeTo({ pitch: 62, bearing: -28, zoom: Math.min(m.getZoom(), 12.4), duration: 1400 });
    } else if (m.getTerrain()) {
      m.setTerrain(null);
      m.dragRotate.disable();
      m.touchZoomRotate.disableRotation();
      m.easeTo({ pitch: 0, bearing: 0, duration: 900 });
    }
    const measured = !!overlay;
    const framed = !!frameImage; // a time-machine frame replaces the pass result
    m.setLayoutProperty("photo-dim", "visibility", VIS(!terrain));
    for (const id of ["veg-fill", "veg-line", "water-fill"]) m.setLayoutProperty(id, "visibility", VIS(result && !measured && !framed));
    m.setLayoutProperty("rivers-line", "visibility", VIS(result || history));
    m.setLayoutProperty("jrc", "visibility", VIS(history && !framed));
    if (m.getLayer("pass")) m.setLayoutProperty("pass", "visibility", VIS(result && measured && !framed));
    for (const id of ["flags-fill", "flags-line"]) if (m.getLayer(id)) m.setLayoutProperty(id, "visibility", VIS(!hideFlags));
  }, [mode, ready, overlay, frameImage, hideFlags]);

  // measured overlay for the selected pass
  const overlayPixels = useRef<{ data: Uint8ClampedArray; w: number; h: number } | null>(null);
  useEffect(() => {
    const m = mapRef.current;
    overlayPixels.current = null;
    if (!ready || !m) return;
    if (!overlay) {
      if (m.getLayer("pass")) m.removeLayer("pass");
      if (m.getSource("pass")) m.removeSource("pass");
      return;
    }
    const src = m.getSource("pass") as maplibregl.ImageSource | undefined;
    if (src) src.updateImage({ url: overlay, coordinates: corners(bounds()) });
    else {
      m.addSource("pass", { type: "image", url: overlay, coordinates: corners(bounds()) });
      m.addLayer({ id: "pass", type: "raster", source: "pass", paint: { "raster-fade-duration": 0, "raster-resampling": "nearest" } }, "flags-fill");
    }
    // a time-machine or build-step frame replaces the pass result, even when the pass layer arrives after it
    m.setLayoutProperty("pass", "visibility", VIS(mode === "result" && !frameRef.current));
    // keep the pixels for the "water here?" card
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = img.width;
      c.height = img.height;
      const g = c.getContext("2d")!;
      g.drawImage(img, 0, 0);
      overlayPixels.current = { data: g.getImageData(0, 0, c.width, c.height).data, w: c.width, h: c.height };
    };
    img.src = overlay;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [overlay, ready]);
  overlayRef.current = overlayPixels;

  useEffect(() => {
    const m = mapRef.current;
    if (!ready || !m || !m.isStyleLoaded()) return;
    siteFlags().features.forEach((f) => m.setFeatureState({ source: "flags", id: f.properties.id }, { focus: f.properties.id === focusFlag }));
    const f = siteFlags().features.find((x) => x.properties.id === focusFlag);
    if (f) {
      m.easeTo({ center: f.properties.centroid, zoom: Math.max(m.getZoom(), 14), duration: 900 });
      m.once("moveend", () => {
        const p = m.project(f.properties.centroid);
        setPinned({ kind: "drained", lngLat: f.properties.centroid, x: p.x, y: p.y, flag: f.properties });
        moveLens(p.x, p.y);
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusFlag, ready]);

  // lasso drawing: press and drag to draw, release to close the shape
  const drawingRef = useRef(drawing);
  drawingRef.current = drawing;
  const onDrawnRef = useRef(onDrawn);
  onDrawnRef.current = onDrawn;

  // simulation: pick a point
  useEffect(() => {
    const m = mapRef.current;
    if (!ready || !m || drawing) return;
    m.getCanvas().style.cursor = onPick ? "crosshair" : "";
  }, [onPick, drawing, ready]);

  // simulation lines and raster
  useEffect(() => {
    const m = mapRef.current;
    if (!ready || !m) return;
    (m.getSource("sim") as maplibregl.GeoJSONSource).setData(simLines ?? { type: "FeatureCollection", features: [] });
    planRef.current = (simLines?.features ?? [])
      .filter((f) => f.geometry.type === "Point" && f.properties?.label)
      .map((f) => ({ at: (f.geometry as GeoJSON.Point).coordinates as [number, number], text: f.properties!.label, step: f.properties!.step ?? null, tone: f.properties!.tone ?? "bone" }));
    syncRef.current?.();
    // a drainage fix can reach a river kilometres away: frame the whole plan
    // (risky homes are drawn but not framed: they are spread over the whole site)
    const fix = simLines?.features.filter((f) => ["fix", "outlet", "block", "source", "pond", "well", "focus"].includes(f.properties?.kind)) ?? [];
    if (fix.length) {
      const pts = fix.flatMap((f) => (f.geometry.type === "Point" ? [f.geometry.coordinates] : f.geometry.type === "LineString" ? f.geometry.coordinates : []));
      const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
      const pad = 0.004;
      m.fitBounds(
        [
          [Math.min(...xs) - pad, Math.min(...ys) - pad],
          [Math.max(...xs) + pad, Math.max(...ys) + pad],
        ],
        // the camera padding (setPadding) already keeps clear of the panels: only a margin here, or the two add up
        // to more than the screen and MapLibre refuses to move
        { padding: 40, maxZoom: 15, duration: 900 },
      );
    }
  }, [simLines, ready]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => imageLayer("sim-img", simImage, 0.95), [simImage, ready]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => imageLayer("frame-img", frameImage, 1), [frameImage, ready]); // eslint-disable-line react-hooks/exhaustive-deps

  /** add, update or remove a raster on the pipeline grid, kept under the flags and outlines */
  function imageLayer(id: string, url: string | null, opacity: number) {
    const m = mapRef.current;
    if (!ready || !m) return;
    if (!url) {
      if (m.getLayer(id)) m.removeLayer(id);
      if (m.getSource(id)) m.removeSource(id);
      return;
    }
    const src = m.getSource(id) as maplibregl.ImageSource | undefined;
    if (src) src.updateImage({ url, coordinates: corners(bounds()) });
    else {
      m.addSource(id, { type: "image", url, coordinates: corners(bounds()) });
      m.addLayer({ id, type: "raster", source: id, paint: { "raster-opacity": opacity, "raster-fade-duration": 0, "raster-resampling": "nearest" } }, "flags-fill");
    }
  }
  useEffect(() => {
    const m = mapRef.current;
    if (!ready || !m) return;
    if (!drawing) {
      m.dragPan.enable();
      m.getCanvas().style.cursor = "";
      return;
    }
    m.dragPan.disable();
    m.getCanvas().style.cursor = "crosshair";
    let pts: [number, number][] = [];
    let active = false;
    const sketch = () =>
      (m.getSource("sketch") as maplibregl.GeoJSONSource).setData({
        type: "FeatureCollection",
        features: pts.length > 1 ? [{ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: pts } }] : [],
      });
    const down = (e: maplibregl.MapMouseEvent | maplibregl.MapTouchEvent) => {
      active = true;
      pts = [[e.lngLat.lng, e.lngLat.lat]];
    };
    const move = (e: maplibregl.MapMouseEvent | maplibregl.MapTouchEvent) => {
      if (!active) return;
      const last = pts[pts.length - 1];
      const a = m.project(last as [number, number]);
      if (Math.hypot(a.x - e.point.x, a.y - e.point.y) < 4) return;
      pts.push([e.lngLat.lng, e.lngLat.lat]);
      sketch();
    };
    const up = () => {
      if (!active) return;
      active = false;
      const id = drawingRef.current;
      if (id === "canal" && pts.length >= 2) onDrawnRef.current?.(id, [...pts]);
      else if (id && id !== "canal" && pts.length >= 3) onDrawnRef.current?.(id, [...pts, pts[0]]);
      pts = [];
      sketch();
    };
    m.on("mousedown", down);
    m.on("mousemove", move);
    m.on("mouseup", up);
    m.on("touchstart", down);
    m.on("touchmove", move);
    m.on("touchend", up);
    return () => {
      m.off("mousedown", down);
      m.off("mousemove", move);
      m.off("mouseup", up);
      m.off("touchstart", down);
      m.off("touchmove", move);
      m.off("touchend", up);
      m.dragPan.enable();
      m.getCanvas().style.cursor = "";
    };
  }, [drawing, ready]);

  useEffect(() => {
    const m = mapRef.current;
    if (!ready || !m) return;
    const feats = (["A", "B"] as const)
      .filter((k) => areas?.[k])
      .map((k) => ({ type: "Feature" as const, properties: { id: k }, geometry: { type: "Polygon" as const, coordinates: [areas![k]!] } }));
    (m.getSource("areas") as maplibregl.GeoJSONSource).setData({ type: "FeatureCollection", features: feats });
  }, [areas, ready]);

  // the base: grey and dimmed so the water reads (analysis), or the photo in full colour (satellite)
  useEffect(() => {
    const m = mapRef.current;
    if (!ready || !m || !m.getLayer("photo-dim")) return;
    m.setPaintProperty("photo-dim", "raster-saturation", satellite ? 0 : -1);
    m.setPaintProperty("photo-dim", "raster-contrast", satellite ? 0 : 0.1);
    m.setPaintProperty("photo-dim", "raster-brightness-max", satellite ? 1 : 0.55);
  }, [satellite, ready]);

  // a pinned spot panned out of view takes its card and pin with it
  const box = baseRef.current;
  const pinShown = !!pinned && (!box || (pinned.x > -24 && pinned.y > -24 && pinned.x < box.clientWidth + 24 && pinned.y < box.clientHeight + 24));
  const card = pinned ? (pinShown ? pinned : null) : hover;
  const pinColor = !pinned
    ? "#f2f0ea"
    : pinned.kind === "risk"
      ? pinned.risk?.risk === "high"
        ? "#C0392B"
        : pinned.risk?.risk === "medium"
          ? "#B7791F"
          : "#f2f0ea"
      : pinned.kind === "drained"
        ? (pinned.flag?.color ?? "#B4532A")
        : pinned.kind === "open"
          ? "#2B6CB0"
          : pinned.kind === "veg"
            ? "#6FA3D9"
            : "#f2f0ea";

  return (
    <div className="relative h-full w-full overflow-hidden bg-background">
      <div ref={baseRef} style={{ position: "absolute", inset: 0 }} aria-label={lang === "es" ? `Mapa del humedal ${site.name}` : `Map of the ${site.name} wetland`} />
      <div ref={topRef} className="pointer-events-none transition-opacity duration-300" style={{ position: "absolute", inset: 0 }} aria-hidden />
      <div
        ref={ringRef}
        className="pointer-events-none absolute left-0 top-0 rounded-full opacity-0"
        style={{ width: lensR * 2, height: lensR * 2, boxShadow: "0 0 0 1px rgb(255 255 255 / 0.95)", willChange: "transform" }}
        aria-hidden
      />
      {siteLabels().map((l) => {
        const p = labelPos[l.key];
        if (!p) return null;
        return (
          <div key={l.key} className="pointer-events-none absolute left-0 top-0 whitespace-nowrap" style={{ transform: `translate(${p.x}px, ${p.y}px)` }}>
            {l.kind === "town" ? (
              <span className="flex -translate-x-1 -translate-y-1/2 items-center gap-1.5 text-[15px] text-white [text-shadow:0_1px_3px_rgb(0_0_0/0.9)]">
                <span className="size-[7px] bg-white outline outline-1 outline-black/60" />
                {lang === "en" && l.en ? l.en : l.name}
              </span>
            ) : (
              <span className="block -translate-x-1/2 -translate-y-1/2 text-[14px] italic text-white/90 [text-shadow:0_1px_3px_rgb(0_0_0/0.9)]">{lang === "en" && l.en ? l.en : l.name}</span>
            )}
          </div>
        );
      })}

      {planPos.map((l, k) => {
        const tone = ({ blue: "#1F5A99", ochre: "#B4532A", green: "#4E8A3A", red: "#C0392B", amber: "#B7791F" } as Record<string, string>)[l.tone] ?? (l.tone?.startsWith("#") ? l.tone : "#15201B");
        return (
          <div key={k} className="pointer-events-none absolute left-0 top-0" style={{ transform: `translate(${l.x}px, ${l.y}px)` }}>
            <span
              // numbered steps sit right of their point, names and lengths to the left, so a step and its area don't collide
              className={`flex -translate-y-1/2 items-center gap-1.5 whitespace-nowrap border bg-background/90 px-1.5 py-0.5 text-[13.5px] leading-tight text-foreground shadow-[0_1px_4px_rgb(0_0_0/0.45)] ${l.step !== null ? "ml-3" : "-ml-3 -translate-x-full"}`}
              style={{ borderColor: tone }}
            >
              {l.step !== null && (
                <span className="grid size-[17px] shrink-0 place-items-center rounded-full font-mono text-[11px] text-white" style={{ background: tone }}>
                  {l.step}
                </span>
              )}
              {/* a zone's name carries its colour as a swatch too, matching its hatch and its list row */}
              {l.step === null && <span className="size-2.5 shrink-0" style={{ background: `repeating-linear-gradient(45deg, ${tone} 0 2px, transparent 2px 4px)` }} aria-hidden />}
              {l.text}
            </span>
          </div>
        );
      })}

      {pinned && pinShown && (
        <div className="pointer-events-none absolute left-0 top-0 z-[9]" style={{ transform: `translate(${pinned.x}px, ${pinned.y}px)` }} aria-hidden>
          {/* the spot itself, a small shadow on the ground */}
          <span className="absolute -left-[5px] -top-[2.5px] h-[5px] w-[10px] rounded-full bg-background/60 blur-[1px]" />
          <div ref={pinScaleRef} className="transition-transform duration-150 ease-out" style={{ transform: "translate(-50%, -100%) scale(1)", transformOrigin: "50% 100%" }}>
            <div key={pinned.lngLat.join(",")} className="pin-drop">
              <svg width="24" height="32" viewBox="0 0 24 32" className="block drop-shadow-[0_2px_3px_rgb(0_0_0/0.7)]">
                <path d="M12 31c-1.2-3.6-3.4-6.6-5.6-9.3C4.2 19 2 16.4 2 12.3 2 6.6 6.5 2 12 2s10 4.6 10 10.3c0 4.1-2.2 6.7-4.4 9.4C15.4 24.4 13.2 27.4 12 31z" fill={pinColor} stroke="#f2f0ea" strokeWidth="1.6" />
                <circle cx="12" cy="12" r="3.6" fill="#000" fillOpacity="0.75" />
              </svg>
            </div>
          </div>
        </div>
      )}

      {card && (
        <SpotCard
          lang={lang}
          hit={card}
          pinned={!!pinned}
          onClose={() => {
            setPinned(null);
            onFocusFlag(null);
          }}
        />
      )}
    </div>
  );
}

function SpotCard({ lang, hit, pinned, onClose }: { lang: Lang; hit: Hit; pinned: boolean; onClose: () => void }) {
  const spec: Record<Exclude<Hit["kind"], "risk">, { title: Key; conf: Key; reasons: Key[]; tone: string; swatch: string }> = {
    open: { title: "hereOpen", conf: "high", reasons: ["rDark", "rNormalWet"], tone: "text-water-ink", swatch: "bg-water" },
    veg: { title: "hereVeg", conf: "medium", reasons: ["rBright", "rNormalWet", "rCanopy"], tone: "text-water-ink", swatch: "dots-veg" },
    dry: { title: "hereDry", conf: "high", reasons: ["rLand"], tone: "text-foreground", swatch: "bg-faint" },
    drained: { title: "hereDrained", conf: "medium", reasons: ["rDrained", "rCanopy"], tone: "text-dry", swatch: "hatch-dry" },
  };
  if (hit.kind === "risk" && hit.risk) return <RiskCard lang={lang} hit={hit} pinned={pinned} onClose={onClose} />;
  const s = spec[hit.kind as Exclude<Hit["kind"], "risk">];
  const vw = typeof window !== "undefined" ? window.innerWidth : 1200;
  const left = hit.x + 310 > vw ? hit.x - 310 : hit.x + 30;
  return (
    <div
      className="pointer-events-auto absolute z-10 w-[280px] border border-border-strong bg-panel text-foreground"
      style={{ left: Math.max(8, left), top: Math.max(8, hit.y - 28) }}
      role="status"
      aria-live="polite"
    >
      <div className="flex items-center justify-between px-4 pt-3">
        <span className="text-[15px] italic text-muted-foreground">{t(lang, "hereTitle")}</span>
        {pinned ? (
          <button onClick={onClose} className="p-0.5 text-faint hover:text-foreground" aria-label={t(lang, "close")}>
            <X className="size-4" strokeWidth={1.5} />
          </button>
        ) : (
          <span className="text-[12px] italic text-faint">{t(lang, "clickLock")}</span>
        )}
      </div>
      <div className="px-4 pb-3.5 pt-1.5">
        <div className="flex items-center gap-2.5">
          <span className={`size-3 ${s.swatch}`} />
          <span className={`text-[21px] leading-tight ${s.tone}`}>{t(lang, s.title)}</span>
        </div>
        <div className="mt-1 flex items-baseline justify-between text-[15px]">
          <span className="italic text-muted-foreground">{t(lang, "confidence")}</span>
          <span>{t(lang, s.conf)}</span>
        </div>
        {hit.flag && (
          <div className="flex items-baseline justify-between text-[15px]">
            <span className="italic text-muted-foreground">{hit.flag.id}</span>
            <span className="font-mono text-[12.5px] tnum">{hit.flag.hectares} ha</span>
          </div>
        )}
        <ul className="mt-2.5 space-y-1 border-t border-border pt-2.5">
          {s.reasons.map((r) => (
            <li key={r} className="text-[14.5px] leading-snug text-foreground/90">
              {t(lang, r)}
            </li>
          ))}
        </ul>
        {hit.flag && (
          <p className="mt-2.5 text-[14px] italic text-dry">
            {t(lang, "verify")}. {lang === "es" ? "Desde el" : "Since"} {fmtDate(lang, hit.flag.firstSeen)}.
          </p>
        )}
        <div className="mt-2 font-mono text-[11px] text-faint tnum">
          {hit.lngLat[1].toFixed(4)}° N, {Math.abs(hit.lngLat[0]).toFixed(4)}° {lang === "es" ? "O" : "W"}
        </div>
      </div>
    </div>
  );
}

function RiskCard({ lang, hit, pinned, onClose }: { lang: Lang; hit: Hit; pinned: boolean; onClose: () => void }) {
  const r = hit.risk!;
  const tone = r.risk === "high" ? "text-danger" : r.risk === "medium" ? "text-warn" : "text-foreground";
  const label = { high: t(lang, "riskHigh"), medium: t(lang, "riskMedium"), low: t(lang, "riskLow") }[r.risk];
  const reasons: string[] = [];
  if (r.flood) reasons.push(t(lang, "riskFlood"));
  if (r.lowLying) reasons.push(t(lang, "riskLowLying"));
  if (r.farmSharePct >= 2) reasons.push(t(lang, "riskFarm").replace("{pct}", String(r.farmSharePct)));
  if (!reasons.length) reasons.push(t(lang, "riskNone"));
  const vw = typeof window !== "undefined" ? window.innerWidth : 1200;
  const left = hit.x + 310 > vw ? hit.x - 310 : hit.x + 30;
  return (
    <div className="pointer-events-auto absolute z-10 w-[280px] border border-border-strong bg-panel text-foreground" style={{ left: Math.max(8, left), top: Math.max(8, hit.y - 28) }} role="status" aria-live="polite">
      <div className="flex items-center justify-between px-4 pt-3">
        <span className="text-[15px] italic text-muted-foreground">{r.name ?? (r.kind === "settlement" ? t(lang, "riskSettlement") : t(lang, "riskHome"))}</span>
        {pinned ? (
          <button onClick={onClose} className="p-0.5 text-faint hover:text-foreground" aria-label={t(lang, "close")}>
            <X className="size-4" strokeWidth={1.5} />
          </button>
        ) : (
          <span className="text-[12px] italic text-faint">{t(lang, "clickLock")}</span>
        )}
      </div>
      <div className="px-4 pb-3.5 pt-1.5">
        <div className={`text-[21px] leading-tight ${tone}`}>{label}</div>
        <ul className="mt-2 space-y-1 border-t border-border pt-2">
          {reasons.map((x) => (
            <li key={x} className="text-[14.5px] leading-snug text-foreground/90">{x}</li>
          ))}
        </ul>
        <p className="mt-2 text-[14px] italic text-muted-foreground">{t(lang, "riskAdvice")}</p>
        {r.aboveLagoonM !== null && (
          <div className="mt-2 font-mono text-[11px] text-faint tnum">
            {r.aboveLagoonM} m {lang === "es" ? "sobre la laguna" : "above the lagoon"}, {r.farmSharePct}% {lang === "es" ? "cultivo a 1 km" : "cropland within 1 km"}
          </div>
        )}
      </div>
    </div>
  );
}
