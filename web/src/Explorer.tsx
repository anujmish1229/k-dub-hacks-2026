// Step 0, choose a place (/map): every watched wetland as a pin, and the water history of anywhere else.
// Nothing is picked for the person. Watched wetlands open their full record (/map/<slug>), starting at the
// pass; anywhere else (found by name or by panning), "Water here?", the lasso and the water
// simulation run in the browser on the JRC water history and the AWS terrain tiles (lib/tilegrid.ts).
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import * as maplibregl from "maplibre-gl";
import type { Map as MLMap } from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import { Search, X } from "lucide-react";
import { Mark, Segmented } from "./App";
import { SimPanel, type SimMode } from "./components/SimPanel";
import { figures, passes, pctVsNormal } from "./data";
import { areaStats, type AreaStats, type Ring } from "./lib/area";
import { canalImpact, flowPath, maskToDataUrl, type CanalResult, type FlowResult, type LonLat } from "./lib/sim";
import { SITES, sitePath, type Site } from "./lib/site";
import { agreement, agrees, MIN_AGREEMENT } from "./lib/agreement";
import { listAreas, MAX_SPAN_DEG, NoServer, placeName, startMeasure, type MeasuredArea } from "./lib/measure";
import { MeasureProgressView, ServerMissing, useMeasure } from "./components/Measuring";
import { gridFromTiles, JRC_TILES, pointInfo, type Box } from "./lib/tilegrid";
import type { Grids } from "./lib/area";
import { Terrain3D, type Full, type ModelStats, type ProfilePoint, type Slice } from "./model/Terrain3D";
import { ModelPanel } from "./model/ModelPanel";

/** A tile-built grid as the 3D model's input: the water surface is where the JRC record says water usually is. */
function fullFromGrid(g: Grids, ring: Ring): Full {
  const elev = g.elev;
  const wet: number[] = [];
  for (let i = 0; i < elev.length; i++) if (g.occ[i] >= 75) wet.push(elev[i]);
  const sorted = Float32Array.from(elev).sort();
  wet.sort((a, b) => a - b);
  const pct = (a: ArrayLike<number>, q: number) => a[Math.min(a.length - 1, Math.max(0, Math.floor(q * (a.length - 1))))];
  return {
    meta: {
      width: g.w,
      height: g.h,
      bounds: [g.west, g.north - g.h * g.cellDeg, g.west + g.w * g.cellDeg, g.north],
      cellDeg: g.cellDeg,
      elevationScale: 1,
      minM: pct(sorted, 0.01),
      maxM: pct(sorted, 0.99),
      lagoonSurfaceM: wet.length ? pct(wet, 0.5) : pct(sorted, 0.05),
      maxEstimatedDepthM: 3,
    },
    elev,
    occ: g.occ,
    ring,
  };
}
import { fmtDate, fmtNum, initialLang, saveLang, type Lang } from "./i18n";

maplibregl.setWorkerUrl(workerUrl);

const ESRI = "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";
const AMERICAS: [[number, number], [number, number]] = [
  [-140, -50],
  [-30, 60],
];
const TOOL_ZOOM = 8.5;
// below lg (1024 px) the panels stack over the map instead of sitting either side of it
const wide = () => window.matchMedia("(min-width: 1024px)").matches; // the tools read tiles at ~30 m; further out a lasso would cover thousands of tiles

/** noNormal: measured, but NASA's OPERA maps see too little of the place to give a monthly normal to compare with */
type Status = { pct: number | null; date: string | null; openHa: number | null; ready: boolean; noNormal?: boolean; disagree?: number };
type Tool = "here" | "area" | "sim" | null;

function useStatuses() {
  const [st, setSt] = useState<Record<string, Status>>({});
  useEffect(() => {
    const flagship = SITES.find((s) => s.flagship);
    const last = passes[passes.length - 1];
    if (flagship && last) setSt((o) => ({ ...o, [flagship.slug]: { pct: pctVsNormal(last), date: last.date, openHa: figures(last).openWaterHa, ready: true } }));
    const get = (url: string) => fetch(url).then((r) => (r.ok ? r.json() : null));
    for (const s of SITES.filter((x) => !x.flagship))
      Promise.all([get(`/data/sites/${s.slug}/summary.json`), get(`/data/sites/${s.slug}/passes.json`).catch(() => null)])
        .then(([j, list]) =>
          setSt((o) => ({
            ...o,
            // no normal at all (OPERA does not see the place) comes first; then a failed check
            [s.slug]: list && !agrees(list) && typeof j?.latest?.pctOpenVsNormal === "number"
              ? { pct: null, date: j?.latest?.date ?? null, openHa: null, ready: false, disagree: agreement(list) ?? 0 }
              : j?.latest
              ? j.latest.pctOpenVsNormal === null || j.latest.pctOpenVsNormal === undefined
                ? { pct: null, date: j.latest.date, openHa: j.latest.openWaterHa, ready: false, noNormal: true }
                : { pct: j.latest.pctOpenVsNormal, date: j.latest.date, openHa: j.latest.openWaterHa, ready: true }
              : { pct: null, date: null, openHa: null, ready: false },
          })),
        )
        .catch(() => setSt((o) => ({ ...o, [s.slug]: { pct: null, date: null, openHa: null, ready: false } })));
  }, []);
  return st;
}

const pctText = (lang: Lang, p: number | null) => (p === null || Number.isNaN(p) ? "—" : `${p > 0 ? "+" : p < 0 ? "−" : ""}${Math.abs(p).toLocaleString(lang === "es" ? "es-CR" : "en-US")}%`);

export default function Explorer() {
  const [lang, setLang] = useState<Lang>(initialLang);
  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = lang === "es" ? "Town Lens: elija un lugar" : "Town Lens: choose a place";
    saveLang(lang);
  }, [lang]);
  const es = lang === "es";
  const statuses = useStatuses();
  const host = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MLMap | null>(null);
  const [ready, setReady] = useState(false);
  const [zoom, setZoom] = useState(2.4);
  const [layer, setLayer] = useState<"photo" | "history">("history");
  const [selected, setSelected] = useState<Site | null>(null);
  const [tool, setTool] = useState<Tool>(null);
  const [simMode, setSimMode] = useState<SimMode>("flow");
  const [drawing, setDrawing] = useState<"area" | "canal" | null>(null);
  const [here, setHere] = useState<{ at: LonLat; occ: number | null; elevM: number | null } | null>(null);
  const [area, setArea] = useState<{ ring: Ring; stats: AreaStats; grid: Grids } | null>(null);
  // 3D of the lassoed area, anywhere
  const [show3d, setShow3d] = useState(false);
  const [exaggeration, setExaggeration] = useState(12);
  const [waterOpacity, setWaterOpacity] = useState(0.45);
  const [waterDelta, setWaterDelta] = useState(0);
  const [slice, setSlice] = useState<Slice>({ on: false, pos: 1, angle: 90 });
  const [profile, setProfile] = useState<{ pts: ProfilePoint[]; km: number }>({ pts: [], km: 0 });
  const [modelStats, setModelStats] = useState<ModelStats | null>(null);
  const [modelLoading, setModelLoading] = useState(true);
  const full = useMemo(() => (area ? fullFromGrid(area.grid, area.ring) : null), [area]);
  const [flow, setFlow] = useState<FlowResult | null>(null);
  const [canalLine, setCanalLine] = useState<LonLat[] | null>(null);
  const [canal, setCanal] = useState<(CanalResult & { image: string; box: Box }) | null>(null);
  const [depth, setDepth] = useState(1.5);
  const [reach, setReach] = useState(500);
  const [busy, setBusy] = useState(false);
  const toolRef = useRef<{ tool: Tool; simMode: SimMode; drawing: "area" | "canal" | null }>({ tool, simMode, drawing });
  toolRef.current = { tool, simMode, drawing };
  // find any place in the Americas by name (OpenStreetMap's Nominatim), then draw an area there
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<{ name: string; box: [number, number, number, number] }[] | null>(null);
  const [searching, setSearching] = useState(false);
  const search = async (e: FormEvent) => {
    e.preventDefault();
    const text = q.trim();
    if (!text) return;
    setSearching(true);
    setHits(null);
    try {
      const u = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&bounded=1&viewbox=-170,72,-30,-56&accept-language=${lang}&q=${encodeURIComponent(text)}`;
      const j = (await fetch(u).then((r) => r.json())) as { display_name: string; boundingbox: [string, string, string, string] }[];
      // Nominatim's box is [south, north, west, east]
      setHits(j.map((x) => ({ name: x.display_name, box: [Number(x.boundingbox[2]), Number(x.boundingbox[0]), Number(x.boundingbox[3]), Number(x.boundingbox[1])] })));
    } catch {
      setHits([]);
    }
    setSearching(false);
  };
  // the last place picked from the search: an area drawn over it takes its name ("Lake Istokpoga")
  const lastHit = useRef<{ name: string; box: [number, number, number, number] } | null>(null);
  const goTo = (box: [number, number, number, number], name?: string) => {
    if (name) lastHit.current = { name: name.split(",")[0].trim(), box };
    setHits(null);
    setSelected(null);
    setDrawing(null);
    setTool("area");
    mapRef.current?.fitBounds(
      [
        [box[0], box[1]],
        [box[2], box[3]],
      ],
      { padding: wide() ? { left: 400, right: 440, top: 60, bottom: 100 } : { left: 20, right: 20, top: 80, bottom: 260 }, maxZoom: 11, duration: 1400 },
    );
  };
  // "Measure with NISAR" for the drawn area, and the areas visitors already had measured
  const [measureSlug, setMeasureSlug] = useState<string | null>(null);
  const [measureErr, setMeasureErr] = useState<string | "noServer" | null>(null);
  const [measureBusy, setMeasureBusy] = useState(false);
  const job = useMeasure(measureSlug);
  const [measured, setMeasured] = useState<MeasuredArea[]>([]);
  useEffect(() => {
    listAreas().then(setMeasured);
  }, [job.st?.state]);
  const areaSpan = area ? Math.max(...[0, 1].map((k) => Math.max(...area.ring.map((p) => p[k])) - Math.min(...area.ring.map((p) => p[k])))) : 0;
  const measure = async () => {
    if (!area) return;
    setMeasureBusy(true);
    setMeasureErr(null);
    try {
      const c = area.ring.reduce((a, p) => [a[0] + p[0] / area.ring.length, a[1] + p[1] / area.ring.length], [0, 0]);
      const names = await placeName(c[0], c[1], lang);
      const hit = lastHit.current;
      if (hit && c[0] >= hit.box[0] - 0.05 && c[0] <= hit.box[2] + 0.05 && c[1] >= hit.box[1] - 0.05 && c[1] <= hit.box[3] + 0.05) names.name = hit.name;
      const r = await startMeasure(area.ring as [number, number][], names);
      if (r.status >= 400) setMeasureErr(r.body.error ?? "error");
      else setMeasureSlug(r.body.slug);
    } catch (err) {
      setMeasureErr(err instanceof NoServer ? "noServer" : String(err));
    }
    setMeasureBusy(false);
  };
  useEffect(() => {
    setMeasureSlug(null);
    setMeasureErr(null);
  }, [area]);
  const tooFar = zoom < TOOL_ZOOM;
  const zoomedOut = zoom < 5;

  // ---------------------------------------------------------------- map
  useEffect(() => {
    const m = new maplibregl.Map({
      container: host.current!,
      style: {
        version: 8,
        sources: {
          esri: { type: "raster", tiles: [ESRI], tileSize: 256, maxzoom: 18, attribution: "Imagery © Esri, Maxar, Earthstar Geographics" },
          jrc: { type: "raster", tiles: [JRC_TILES], tileSize: 256, maxzoom: 13, attribution: "Water history: EC JRC / Google, Global Surface Water 1984–2021" },
          shapes: { type: "geojson", data: { type: "FeatureCollection", features: [] } },
          sketch: { type: "geojson", data: { type: "FeatureCollection", features: [] } },
        },
        layers: [
          { id: "ground", type: "background", paint: { "background-color": "#000" } },
          { id: "photo", type: "raster", source: "esri", paint: { "raster-saturation": -0.55, "raster-brightness-min": 0.08, "raster-brightness-max": 0.86 } },
          // the water history fades in toward wetland scale: at continent scale every ocean is "water 100% of years"
          { id: "jrc", type: "raster", source: "jrc", paint: { "raster-opacity": ["interpolate", ["linear"], ["zoom"], 4.5, 0, 7.5, 0.95], "raster-resampling": "nearest" } },
          { id: "area-fill", type: "fill", source: "shapes", filter: ["==", ["get", "kind"], "area"], paint: { "fill-color": "#f2f0ea", "fill-opacity": 0.08 } },
          { id: "area-line", type: "line", source: "shapes", filter: ["==", ["get", "kind"], "area"], paint: { "line-color": "#f2f0ea", "line-width": 2 } },
          { id: "canal", type: "line", source: "shapes", filter: ["==", ["get", "kind"], "canal"], paint: { "line-color": "#B4532A", "line-width": 3.5 } },
          { id: "path-casing", type: "line", source: "shapes", filter: ["==", ["get", "kind"], "path"], layout: { "line-join": "round", "line-cap": "round" }, paint: { "line-color": "#000", "line-width": 6, "line-opacity": 0.7 } },
          { id: "path", type: "line", source: "shapes", filter: ["==", ["get", "kind"], "path"], layout: { "line-join": "round", "line-cap": "round" }, paint: { "line-color": "#1F5A99", "line-width": 2.5 } },
          { id: "pts", type: "circle", source: "shapes", filter: ["==", ["geometry-type"], "Point"], paint: { "circle-radius": 5, "circle-color": ["match", ["get", "kind"], "end", "#2B6CB0", "#f2f0ea"], "circle-stroke-color": "#000", "circle-stroke-width": 1.5 } },
          { id: "sketch", type: "line", source: "sketch", paint: { "line-color": "#f2f0ea", "line-width": 2 } },
        ],
      },
      bounds: AMERICAS,
      fitBoundsOptions: { padding: wide() ? { left: 380, right: 60, top: 40, bottom: 80 } : { left: 10, right: 10, top: 60, bottom: 60 } },
      minZoom: 1.5,
      maxZoom: 15,
      attributionControl: { compact: true },
      dragRotate: false,
      pitchWithRotate: false,
    });
    m.touchZoomRotate.disableRotation();
    m.addControl(new maplibregl.NavigationControl({ showCompass: false }), "bottom-right");
    mapRef.current = m;
    m.on("load", () => {
      setReady(true);
      m.getContainer().querySelector(".maplibregl-ctrl-attrib")?.classList.remove("maplibregl-compact-show");
    });
    m.on("zoom", () => setZoom(m.getZoom()));
    return () => m.remove();
  }, []);

  // watched wetlands as pins (HTML markers: the style has no glyphs, and these carry a status)
  useEffect(() => {
    const m = mapRef.current;
    if (!ready || !m) return;
    const markers = SITES.map((s) => {
      const st = statuses[s.slug];
      const el = document.createElement("button");
      el.className = "group flex items-center gap-1.5 text-left";
      el.setAttribute("aria-label", s.name);
      const dot = st?.pct !== null && st?.pct !== undefined ? (st.pct < 0 ? "#B4532A" : "#2B6CB0") : "#f2f0ea";
      // zoomed out, only the flagship is named: Costa Rica's three sites would sit on top of each other
      const named = s.flagship || !zoomedOut;
      // built node by node, never as an HTML string: a site's name is text, wherever it comes from
      const pin = document.createElement("span");
      pin.style.cssText = `width:11px;height:11px;background:${dot};outline:1.5px solid #000;display:block`;
      el.append(pin);
      if (named) {
        const label = document.createElement("span");
        label.style.cssText = "font-family:'EB Garamond',Georgia,serif;font-size:16px;color:#fff;text-shadow:0 1px 3px rgb(0 0 0 / .95);white-space:nowrap";
        label.textContent = s.name;
        el.append(label);
      }
      el.title = s.name;
      el.onclick = (ev) => {
        ev.stopPropagation();
        setTool(null);
        setSelected(s);
        m.flyTo({ center: s.center, zoom: Math.max(m.getZoom(), 9.5), duration: 1400 });
      };
      return new maplibregl.Marker({ element: el, anchor: "left", offset: [-5, 0] }).setLngLat(s.center).addTo(m);
    });
    return () => markers.forEach((x) => x.remove());
  }, [ready, statuses, zoomedOut]);

  useEffect(() => {
    const m = mapRef.current;
    if (!ready || !m) return;
    m.setLayoutProperty("jrc", "visibility", layer === "history" ? "visible" : "none");
  }, [layer, ready]);

  // shapes: the lasso, the canal, the water route
  const shapes = useMemo<GeoJSON.FeatureCollection>(() => {
    const f: GeoJSON.Feature[] = [];
    if (tool === "area" && area) f.push({ type: "Feature", properties: { kind: "area" }, geometry: { type: "Polygon", coordinates: [area.ring] } });
    if (tool === "sim" && simMode === "canal" && canalLine) f.push({ type: "Feature", properties: { kind: "canal" }, geometry: { type: "LineString", coordinates: canalLine } });
    if (tool === "sim" && simMode === "flow" && flow) {
      f.push({ type: "Feature", properties: { kind: "path" }, geometry: { type: "LineString", coordinates: flow.path } });
      f.push({ type: "Feature", properties: { kind: "start" }, geometry: { type: "Point", coordinates: flow.path[0] } });
      f.push({ type: "Feature", properties: { kind: "end" }, geometry: { type: "Point", coordinates: flow.path[flow.path.length - 1] } });
    }
    if (tool === "here" && here) f.push({ type: "Feature", properties: { kind: "start" }, geometry: { type: "Point", coordinates: here.at } });
    return { type: "FeatureCollection", features: f };
  }, [tool, area, simMode, canalLine, flow, here]);
  useEffect(() => {
    const m = mapRef.current;
    if (!ready || !m) return;
    (m.getSource("shapes") as maplibregl.GeoJSONSource).setData(shapes);
  }, [shapes, ready]);

  // the canal's at-risk area as an image on its own grid
  useEffect(() => {
    const m = mapRef.current;
    if (!ready || !m) return;
    const show = tool === "sim" && simMode === "canal" && canal;
    if (!show) {
      if (m.getLayer("risk-img")) m.removeLayer("risk-img");
      if (m.getSource("risk-img")) m.removeSource("risk-img");
      return;
    }
    const b = canal.box;
    const coords: [[number, number], [number, number], [number, number], [number, number]] = [
      [b.w, b.n],
      [b.e, b.n],
      [b.e, b.s],
      [b.w, b.s],
    ];
    const src = m.getSource("risk-img") as maplibregl.ImageSource | undefined;
    if (src) src.updateImage({ url: canal.image, coordinates: coords });
    else {
      m.addSource("risk-img", { type: "image", url: canal.image, coordinates: coords });
      m.addLayer({ id: "risk-img", type: "raster", source: "risk-img", paint: { "raster-resampling": "nearest", "raster-fade-duration": 0 } }, "canal");
    }
  }, [canal, tool, simMode, ready]);

  // clicks: "water here?" and "where does water go?"
  useEffect(() => {
    const m = mapRef.current;
    if (!ready || !m) return;
    const click = async (e: maplibregl.MapMouseEvent) => {
      const t = toolRef.current;
      if (t.drawing || m.getZoom() < TOOL_ZOOM) return;
      const at: LonLat = [e.lngLat.lng, e.lngLat.lat];
      if (t.tool === "here") {
        setBusy(true);
        const info = await pointInfo(at[0], at[1]);
        setHere({ at, ...info });
        setBusy(false);
      } else if (t.tool === "sim" && t.simMode === "flow") {
        setBusy(true);
        setFlow(null);
        const d = 0.07;
        const g = await gridFromTiles({ w: at[0] - d, e: at[0] + d, s: at[1] - d, n: at[1] + d }, 420);
        setFlow(flowPath(g, at));
        setBusy(false);
      }
    };
    m.on("click", click);
    m.getCanvas().style.cursor = tool && tool !== "area" && !(tool === "sim" && simMode === "canal") ? "crosshair" : "";
    return () => {
      m.off("click", click);
    };
  }, [ready, tool, simMode]);

  // press and drag: the lasso, or a canal
  useEffect(() => {
    const m = mapRef.current;
    if (!ready || !m || !drawing) return;
    m.dragPan.disable();
    m.getCanvas().style.cursor = "crosshair";
    let pts: LonLat[] = [];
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
      const last = m.project(pts[pts.length - 1]);
      if (Math.hypot(last.x - e.point.x, last.y - e.point.y) < 4) return;
      pts.push([e.lngLat.lng, e.lngLat.lat]);
      sketch();
    };
    const up = async () => {
      if (!active) return;
      active = false;
      const drawn = [...pts];
      pts = [];
      sketch();
      if (drawing === "area" && drawn.length >= 3) {
        const ring: Ring = [...drawn, drawn[0]];
        setDrawing(null);
        setBusy(true);
        const lo = ring.map((p) => p[0]), la = ring.map((p) => p[1]);
        const g = await gridFromTiles({ w: Math.min(...lo), e: Math.max(...lo), s: Math.min(...la), n: Math.max(...la) }, 480);
        setArea({ ring, stats: areaStats(g, ring), grid: g });
        // start the 3D exaggeration from the area's own relief (18× for ~22 m, less for hills)
        const st = areaStats(g, ring);
        setExaggeration(Math.round(Math.min(18, Math.max(2, (18 * 22) / Math.max(5, st.elevMax - st.elevMin)))));
        setBusy(false);
      } else if (drawing === "canal" && drawn.length >= 2) {
        setDrawing(null);
        setCanalLine(drawn);
      }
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

  // the canal: re-run when it, the depth or the reach changes
  useEffect(() => {
    if (!canalLine) {
      setCanal(null);
      return;
    }
    let live = true;
    const lo = canalLine.map((p) => p[0]), la = canalLine.map((p) => p[1]);
    const pad = reach / 1000 / 100 + 0.01; // reach in degrees, roughly, plus a margin
    const box = { w: Math.min(...lo) - pad, e: Math.max(...lo) + pad, s: Math.min(...la) - pad, n: Math.max(...la) + pad };
    setBusy(true);
    gridFromTiles(box, 480).then((g) => {
      const r = canalImpact(g, canalLine, depth, reach);
      if (live) setCanal(r ? { ...r, image: maskToDataUrl(g, r.mask), box: { w: g.west, n: g.north, e: g.west + g.w * g.cellDeg, s: g.north - g.h * g.cellDeg } } : null);
      setBusy(false);
    });
    return () => {
      live = false;
    };
  }, [canalLine, depth, reach]);

  const openTool = (t: Tool) => {
    setSelected(null);
    setDrawing(null);
    setTool((cur) => (cur === t ? null : t));
    if (t === "area" && tool !== "area" && !tooFar) setDrawing("area");
    if (t === "sim" && tool !== "sim" && simMode === "canal" && !tooFar) setDrawing("canal");
  };
  const n = (v: number) => fmtNum(lang, v);
  const st = selected ? statuses[selected.slug] : undefined;

  return (
    <div className="relative h-dvh w-full overflow-clip bg-background">
      {/* inline position: MapLibre's own .maplibregl-map class would otherwise override "absolute" */}
      <div className="absolute inset-0 isolate">
        <div ref={host} style={{ position: "absolute", inset: 0 }} aria-label={es ? "Mapa de las Américas" : "Map of the Americas"} />
      </div>

      {/* left: the network */}
      <aside
        className={`absolute flex flex-col border border-border bg-panel max-lg:inset-x-3 max-lg:top-[60px] max-lg:max-h-[72dvh] lg:bottom-24 lg:left-6 lg:top-6 lg:w-[340px] ${selected || tool ? "max-lg:hidden" : ""}`}
      >
        <div className="border-b border-border px-4 py-3">
          <Mark lang={lang} sub={es ? "Humedales de las Américas" : "Wetlands of the Americas"} />
        </div>
        <div className="px-4 pt-3">
          <a href="/map/cano-negro" className="font-mono text-[12.5px] uppercase text-faint hover:text-foreground">{es ? "← Caño Negro" : "← Caño Negro"}</a>
          <h1 className="text-[30px] italic leading-tight">{es ? "Elija otro lugar" : "Choose another place"}</h1>
          <p className="mt-1.5 text-[15.5px] leading-snug text-muted-foreground">
            {es
              ? "Un humedal vigilado, para revisar su última pasada de radar paso a paso, o cualquier lugar de las Américas, para dibujar su propia área."
              : "A watched wetland, to check its latest radar pass step by step, or anywhere in the Americas, to draw your own area."}
          </p>
          <form onSubmit={search} className="relative mt-3" role="search">
            <label className="flex items-center gap-2 border border-border-strong bg-background px-2.5 focus-within:border-foreground">
              <Search className="size-4 shrink-0 text-faint" strokeWidth={1.6} aria-hidden />
              <span className="sr-only">{es ? "Buscar un lugar" : "Search for a place"}</span>
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder={es ? "Buscar un lago, río o pueblo" : "Search a lake, river or town"}
                className="w-full bg-transparent py-1.5 text-[16px] outline-none placeholder:text-faint"
              />
            </label>
            {(searching || hits) && (
              <ul className="absolute inset-x-0 top-full z-10 max-h-[260px] overflow-y-auto border border-t-0 border-border-strong bg-panel">
                {searching ? (
                  <li className="px-3 py-2 text-[15px] italic text-muted-foreground">{es ? "Buscando…" : "Searching…"}</li>
                ) : hits!.length === 0 ? (
                  <li className="px-3 py-2 text-[15px] italic text-muted-foreground">{es ? "Nada en las Américas con ese nombre." : "Nothing in the Americas by that name."}</li>
                ) : (
                  hits!.map((h) => (
                    <li key={h.name}>
                      <button type="button" onClick={() => goTo(h.box, h.name)} className="block w-full px-3 py-1.5 text-left text-[15px] leading-snug hover:bg-secondary">
                        {h.name}
                      </button>
                    </li>
                  ))
                )}
              </ul>
            )}
          </form>
        </div>
        <div className="mt-3 border-t border-border px-4 pb-1 pt-2 font-mono text-[12.5px] uppercase text-faint">
          {es ? `Humedales vigilados, ${SITES.length}` : `Watched wetlands, ${SITES.length}`}
        </div>
        <ol className="min-h-0 flex-1 overflow-y-auto py-1">
          {SITES.map((s) => {
            const x = statuses[s.slug];
            return (
              <li key={s.slug}>
                <button
                  onClick={() => {
                    setTool(null);
                    setSelected(s);
                    mapRef.current?.flyTo({ center: s.center, zoom: 9.5, duration: 1400 });
                  }}
                  className={`flex w-full items-baseline gap-2 border-l-2 px-4 py-[5px] text-left ${selected?.slug === s.slug ? "border-foreground bg-secondary" : "border-transparent hover:bg-panel-2"}`}
                >
                  <span className="flex-1">
                    <span className="text-[16.5px]">{s.name}</span>
                    {s.flagship && <span className="ml-1.5 text-[12.5px] italic text-muted-foreground">{es ? "insignia" : "flagship"}</span>}
                    <span className="block text-[13px] text-faint">{s.country}</span>
                  </span>
                  <span className={`font-mono text-[13px] tnum ${x?.pct !== null && x?.pct !== undefined ? (x.pct < 0 ? "text-dry" : "text-water-ink") : "text-faint"}`}>
                    {x ? (x.ready ? pctText(lang, x.pct) : x.disagree !== undefined ? (es ? "sin verificar" : "unchecked") : x.noNormal ? (es ? "sin normal" : "no normal") : es ? "procesando" : "processing") : "…"}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
        {measured.length > 0 && (
          <div className="max-h-[30%] shrink-0 overflow-y-auto border-t border-border">
            <div className="px-4 pb-1 pt-2 font-mono text-[12.5px] uppercase text-faint">{es ? `Medidas por visitantes, ${measured.length}` : `Measured by visitors, ${measured.length}`}</div>
            <ol className="pb-1">
              {measured.map((a) => {
                const pct = a.latest?.pctOpenVsNormal;
                const shown = typeof pct === "number" && (a.agreement === null || a.agreement >= MIN_AGREEMENT);
                return (
                  <li key={a.slug}>
                    <a href={`/map/${a.slug}`} className="flex items-baseline gap-2 border-l-2 border-transparent px-4 py-[5px] hover:bg-panel-2">
                      <span className="flex-1">
                        <span className="text-[16px]">{a.name}</span>
                        <span className="block text-[13px] text-faint">{a.country}</span>
                      </span>
                      <span className={`font-mono text-[13px] tnum ${shown ? (pct! < 0 ? "text-dry" : "text-water-ink") : "text-faint"}`}>
                        {shown ? pctText(lang, pct!) : typeof pct === "number" ? (es ? "sin verificar" : "unchecked") : es ? "sin normal" : "no normal"}
                      </span>
                    </a>
                  </li>
                );
              })}
            </ol>
          </div>
        )}
        <p className="px-4 pb-2 text-[13px] italic text-faint">{es ? "Respecto a lo normal para el mes, última pasada" : "Against normal for the month, latest pass"}</p>
        <div className="border-t border-border px-4 py-3">
          <button
            onClick={() => (tool === "area" ? undefined : openTool("area"))}
            className={`w-full border px-3 py-2 text-left text-[16px] ${tool === "area" ? "border-foreground bg-secondary" : "border-border-strong hover:bg-secondary"}`}
          >
            {es ? "O dibuje su propia área" : "Or draw your own area"}
            <span className="block text-[13.5px] italic text-muted-foreground">
              {es ? "En cualquier lugar de las Américas: dibújela y mídala con NISAR." : "Anywhere in the Americas: draw it, then measure it with NISAR."}
            </span>
          </button>
        </div>
      </aside>

      <div className="absolute right-3 top-3 flex gap-2 lg:right-6 lg:top-6">
        <Segmented
          items={[
            { id: "history" as const, label: es ? "Historia del agua" : "Water history" },
            { id: "photo" as const, label: es ? "Foto" : "Photo" },
          ]}
          value={layer}
          onChange={setLayer}
          label={es ? "Capa" : "Layer"}
        />
        <Segmented
          items={[
            { id: "es" as const, label: "ES" },
            { id: "en" as const, label: "EN" },
          ]}
          value={lang}
          onChange={setLang}
          label={es ? "Idioma" : "Language"}
        />
      </div>

      {/* right: the selected wetland, or a tool */}
      <div className="absolute flex flex-col overflow-y-auto max-lg:inset-x-3 max-lg:top-[60px] max-lg:max-h-[calc(100dvh-140px)] lg:right-6 lg:top-[84px] lg:max-h-[calc(100dvh-190px)]">
        {selected && (
          <section className="w-full border border-border bg-panel lg:w-[380px]" aria-label={selected.name}>
            <div className="flex items-baseline justify-between px-5 pt-4">
              <h2 className="text-[26px] italic leading-tight">{selected.name}</h2>
              <button onClick={() => setSelected(null)} className="p-0.5 text-faint hover:text-foreground" aria-label={es ? "Cerrar" : "Close"}>
                <X className="size-4" strokeWidth={1.5} />
              </button>
            </div>
            <p className="px-5 text-[14.5px] text-muted-foreground">
              {selected.place}, {selected.country}
            </p>
            {st?.ready && st.pct !== null && (
              <div className="px-5 pt-3">
                <div className={`text-[56px] leading-[0.9] tracking-[-0.02em] lnum ${st.pct < 0 ? "text-dry" : "text-water-ink"}`}>{pctText(lang, st.pct)}</div>
                <p className="mt-1 text-[15.5px] text-muted-foreground">
                  {es ? "agua abierta respecto a lo normal" : "open water against normal for the month"}
                  {st.date ? `, ${fmtDate(lang, st.date)}` : ""}
                </p>
              </div>
            )}
            <p className="mt-3 border-t border-border px-5 py-3 text-[16px] leading-snug">{selected.problem}</p>
            {st?.disagree !== undefined && (
              <p className="px-5 pb-2 text-[14.5px] italic text-muted-foreground">
                {es
                  ? `Sus pasadas de radar están medidas pero no pasan la verificación: NISAR y los mapas OPERA de la NASA coinciden solo en el ${Math.round(st.disagree * 100)}% del agua aquí. No mostramos un número hasta que alguien lo revise en el terreno.`
                  : `Its radar passes are measured but fail the check: NISAR and NASA's OPERA maps agree on only ${Math.round(st.disagree * 100)}% of the water here. We don't show a number until someone checks it on the ground.`}
              </p>
            )}
            {st?.noNormal && (
              <p className="px-5 pb-2 text-[14.5px] italic text-muted-foreground">
                {es
                  ? "Sus pasadas de radar están medidas, pero los mapas OPERA de la NASA casi no ven este humedal, así que no hay un normal mensual con qué compararlas. Puede dibujar un área para leer su historia del agua."
                  : "Its radar passes are measured, but NASA's OPERA water maps barely see this marsh, so there is no monthly normal to compare them with. You can still draw an area and read its water history."}
              </p>
            )}
            {st?.ready && (
              <p className="px-5 pb-2 text-[14.5px] italic text-muted-foreground">
                {es ? "Siguiente: su última pasada de radar y las capas detrás del resultado, una a una." : "Next: its latest radar pass, and the layers behind the result, one at a time."}
              </p>
            )}
            {selected.sources.length > 0 && (
              <ul className="px-5 pb-2">
                {selected.sources.map((u) => (
                  <li key={u} className="truncate font-mono text-[11px]">
                    <a href={u} target="_blank" rel="noreferrer" className="text-faint underline underline-offset-2 hover:text-foreground">
                      {u.replace(/^https?:\/\/(www\.)?/, "")}
                    </a>
                  </li>
                ))}
              </ul>
            )}
            <div className="flex items-center gap-3 border-t border-border px-5 py-3">
              {st?.ready ? (
                <a href={sitePath(selected)} className="bg-action px-4 py-2 text-[16px] text-white hover:bg-action-deep">
                  {es ? `Empezar con ${selected.name}` : `Start with ${selected.name}`}
                </a>
              ) : st?.noNormal || st?.disagree !== undefined ? (
                <button onClick={() => openTool("area")} className="bg-action px-4 py-2 text-[16px] text-white hover:bg-action-deep">
                  {es ? "Dibujar un área aquí" : "Draw an area here"}
                </button>
              ) : (
                <span className="text-[15px] italic text-muted-foreground">{es ? "Procesando sus pasadas de radar" : "Its radar passes are being processed"}</span>
              )}
              <span className="font-mono text-[11px] text-faint">SDG {selected.sdg}</span>
            </div>
          </section>
        )}

        {tool === "here" && (
          <section className="w-full border border-border bg-panel lg:w-[380px]">
            <div className="flex items-baseline justify-between px-5 pt-4">
              <h2 className="text-[24px] italic">{es ? "¿Agua aquí?" : "Water here?"}</h2>
              <button onClick={() => setTool(null)} className="p-0.5 text-faint hover:text-foreground" aria-label={es ? "Cerrar" : "Close"}>
                <X className="size-4" strokeWidth={1.5} />
              </button>
            </div>
            {tooFar ? (
              <p className="px-5 pb-4 pt-2 text-[16px] text-muted-foreground">{es ? "Acérquese a un lugar para usar esta herramienta." : "Zoom in on a place to use this tool."}</p>
            ) : !here ? (
              <p className="px-5 pb-4 pt-2 text-[16px]">{busy ? (es ? "Leyendo…" : "Reading…") : es ? "Haga clic en cualquier punto del mapa." : "Click any spot on the map."}</p>
            ) : (
              <div className="px-5 pb-4 pt-2">
                <div className="flex items-baseline gap-2">
                  <span className="text-[52px] leading-[0.9] tracking-[-0.02em] text-water-ink lnum">{here.occ ?? 0}%</span>
                </div>
                <p className="mt-1 text-[15.5px] text-muted-foreground">{es ? "de los años con agua, 1984 a 2021" : "of years with water, 1984 to 2021"}</p>
                <div className="mt-3 border-t border-border pt-2 text-[15px]">
                  <div className="flex justify-between">
                    <span className="italic text-muted-foreground">{es ? "Altura del suelo" : "Ground height"}</span>
                    <span className="font-mono text-[13px] tnum">{here.elevM === null ? "—" : `${n(here.elevM)} m`}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="italic text-muted-foreground">{es ? "Lugar" : "Place"}</span>
                    <span className="font-mono text-[12.5px] tnum">
                      {here.at[1].toFixed(4)}, {here.at[0].toFixed(4)}
                    </span>
                  </div>
                </div>
              </div>
            )}
            <p className="border-t border-border px-5 py-2.5 font-mono text-[11px] text-faint">JRC Global Surface Water 1984-2021, AWS Terrain Tiles</p>
          </section>
        )}

        {tool === "area" && (
          <section className="w-full border border-border bg-panel lg:w-[380px]">
            <div className="flex items-baseline justify-between px-5 pt-4">
              <h2 className="text-[24px] italic">{es ? "Seleccionar área" : "Select an area"}</h2>
              <button onClick={() => openTool("area")} className="p-0.5 text-faint hover:text-foreground" aria-label={es ? "Cerrar" : "Close"}>
                <X className="size-4" strokeWidth={1.5} />
              </button>
            </div>
            {tooFar ? (
              <p className="px-5 pb-4 pt-2 text-[16px] text-muted-foreground">{es ? "Acérquese a un lugar para dibujar un área." : "Zoom in on a place to draw an area."}</p>
            ) : drawing === "area" ? (
              <p className="px-5 pb-4 pt-2 text-[17px] leading-snug">{es ? "Mantenga presionado y arrastre alrededor de la zona, luego suelte." : "Press and drag around the place, then let go."}</p>
            ) : busy && !area ? (
              <p className="px-5 pb-4 pt-2 text-[16px]">{es ? "Leyendo la historia del agua…" : "Reading the water history…"}</p>
            ) : !area ? (
              <p className="px-5 pt-2 text-[16px] leading-snug text-muted-foreground">
                {es
                  ? "Dibuje alrededor de la parte que le importa: verá su historia del agua, la altura del suelo y un modelo 3D, y podrá medirla con NISAR."
                  : "Draw around the part you care about: you get its water history, ground height and a 3D model, and you can measure it with NISAR."}
              </p>
            ) : area ? (
              <div className="px-5 pb-2 pt-2 text-[15.5px]">
                {(
                  [
                    [es ? "Superficie" : "Area", `${n(area.stats.areaHa)} ha`],
                    [es ? "Con agua alguna vez" : "Ever wet", `${n(area.stats.everWetHa)} ha`],
                    [es ? "Agua casi siempre" : "Wet almost always", `${n(area.stats.mostlyWetHa)} ha`],
                    [es ? "Agua estacional" : "Seasonal water", `${n(area.stats.seasonalHa)} ha`],
                    [es ? "Altura del suelo" : "Ground height", `${n(area.stats.elevMin)} ${es ? "a" : "to"} ${n(area.stats.elevMax)} m`],
                  ] as const
                ).map(([k, v]) => (
                  <div key={k} className="flex justify-between border-b border-border py-1.5">
                    <span className="italic text-muted-foreground">{k}</span>
                    <span className="font-mono text-[13px] tnum">{v}</span>
                  </div>
                ))}
              </div>
            ) : null}
            {area && drawing !== "area" && (
              <div className="border-t border-border px-5 py-3">
                <div className="font-mono text-[12.5px] uppercase text-faint">{es ? "Radar NISAR" : "NISAR radar"}</div>
                {measureSlug ? (
                  <div className="mt-1.5">
                    <MeasureProgressView lang={lang} job={job} compact />
                    {job.st?.state === "ready" && (
                      <a href={`/map/${measureSlug}`} className="mt-3 inline-block bg-action px-4 py-2 text-[16px] text-white hover:bg-action-deep">
                        {es ? "Empezar con esta área" : "Start with this area"}
                      </a>
                    )}
                    {job.st && job.st.state !== "ready" && job.st.state !== "failed" && (
                      <p className="mt-1.5 text-[14px] italic text-muted-foreground">
                        {es ? "Mientras tanto puede verla en 3D. " : "Meanwhile you can see it in 3D. "}
                        <a href={`/map/${measureSlug}`} className="underline underline-offset-2 hover:text-foreground">
                          {es ? "Página de progreso" : "Progress page"}
                        </a>
                      </p>
                    )}
                  </div>
                ) : areaSpan > MAX_SPAN_DEG ? (
                  <p className="mt-1 text-[15.5px] leading-snug text-muted-foreground">
                    {es
                      ? `Demasiado grande para medir en unos minutos: dibuje algo de menos de ${Math.round(MAX_SPAN_DEG * 100)} km de lado aproximadamente.`
                      : `Too big to measure in a few minutes: draw something under about ${Math.round(MAX_SPAN_DEG * 100)} km across.`}
                  </p>
                ) : (
                  <>
                    <p className="mt-1 text-[15.5px] leading-snug text-muted-foreground">
                      {es
                        ? "Lea las últimas pasadas de NISAR sobre esta área, comparadas con los mapas OPERA de la NASA, y revíselas paso a paso. Tarda de 3 a 5 minutos."
                        : "Read the latest NISAR passes over this area, checked against NASA's OPERA maps, then check them step by step. Takes 3 to 5 minutes."}
                    </p>
                    {measureErr === "noServer" ? (
                      <div className="mt-2">
                        <ServerMissing lang={lang} />
                      </div>
                    ) : measureErr ? (
                      <p className="mt-2 text-[15px] text-dry">{measureErr}</p>
                    ) : null}
                    <button onClick={measure} disabled={measureBusy} className="mt-2.5 bg-action px-4 py-2 text-[16px] text-white hover:bg-action-deep disabled:opacity-50">
                      {measureBusy ? (es ? "Enviando…" : "Sending…") : es ? "Medir con NISAR" : "Measure with NISAR"}
                    </button>
                  </>
                )}
              </div>
            )}
            {!tooFar && drawing !== "area" && (
              <div className="flex flex-wrap gap-2 px-5 pb-4 pt-2">
                {area && (
                  <button onClick={() => setShow3d(true)} className="border border-border-strong px-4 py-2 text-[16px] hover:bg-secondary">
                    {es ? "Ver en 3D" : "See it in 3D"}
                  </button>
                )}
                <button onClick={() => setDrawing("area")} className={area ? "border border-border-strong px-4 py-2 text-[16px] hover:bg-secondary" : "bg-action px-4 py-2 text-[16px] text-white hover:bg-action-deep"}>
                  {area ? (es ? "Dibujar otra" : "Draw another") : es ? "Dibujar un área" : "Draw an area"}
                </button>
              </div>
            )}
            <p className="border-t border-border px-5 py-2.5 font-mono text-[11px] text-faint">JRC Global Surface Water 1984-2021, AWS Terrain Tiles</p>
          </section>
        )}

        {tool === "sim" &&
          (tooFar ? (
            <section className="w-full border border-border bg-panel lg:w-[380px] px-5 py-4">
              <h2 className="text-[24px] italic">{es ? "Simular" : "Simulate"}</h2>
              <p className="pt-2 text-[16px] text-muted-foreground">{es ? "Acérquese a un lugar para simular." : "Zoom in on a place to simulate."}</p>
            </section>
          ) : (
            <SimPanel
              lang={lang}
              mode={simMode}
              setMode={(md) => {
                setSimMode(md);
                setDrawing(md === "canal" && !canalLine ? "canal" : null);
              }}
              flow={flow}
              canal={canal}
              canalDrawing={drawing === "canal"}
              onDrawCanal={() => setDrawing("canal")}
              depth={depth}
              setDepth={setDepth}
              reach={reach}
              setReach={setReach}
              busy={busy}
              onClear={() => {
                setFlow(null);
                setCanalLine(null);
                setDrawing(null);
              }}
              onClose={() => openTool("sim")}
              legalNote={
                es
                  ? "Muchos países protegen sus humedales y restringen drenarlos. Esto muestra lo que está en juego; no es un plan."
                  : "Many countries protect wetlands and restrict draining them. This shows what is at stake; it is not a plan."
              }
              sourceNote="AWS Terrain Tiles, JRC 1984-2021"
            />
          ))}
      </div>

      {/* bottom: tools that work anywhere */}
      <div className="pointer-events-none absolute inset-x-3 bottom-3 flex justify-center lg:bottom-6 lg:left-[388px] lg:right-6">
        <nav className="pointer-events-auto flex items-stretch whitespace-nowrap border border-border bg-panel" aria-label={es ? "Herramientas" : "Tools"}>
          {(
            [
              ["here", es ? "¿Agua aquí?" : "Water here?"],
              ["area", es ? "Seleccionar área" : "Select area"],
              ["sim", es ? "Simular" : "Simulate"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => openTool(id)}
              aria-pressed={tool === id}
              className={`px-4 py-2.5 text-[16px] transition-colors ${tool === id ? "italic text-foreground underline underline-offset-[6px]" : "text-muted-foreground hover:text-foreground"}`}
            >
              {label}
            </button>
          ))}
        </nav>
      </div>
      {tooFar && tool && (
        <p className="pointer-events-none absolute bottom-[64px] left-1/2 lg:bottom-[84px] -translate-x-1/2 border border-border bg-panel px-3 py-1 text-[15px] italic">
          {es ? "Acérquese a un lugar para usar las herramientas." : "Zoom in on a place to use the tools."}
        </p>
      )}
      {show3d && area && full && (
        <div className="absolute inset-0 z-20 bg-background">
          <Terrain3D
            section={(() => {
              const lo = area.ring.map((q) => q[0]), la = area.ring.map((q) => q[1]);
              return { w: Math.min(...lo), e: Math.max(...lo), s: Math.min(...la), n: Math.max(...la) };
            })()}
            clip={area.ring}
            source={full}
            skin="photo"
            exaggeration={exaggeration}
            waterOpacity={waterOpacity}
            waterDelta={waterDelta}
            slice={slice}
            onProfile={(pts, km) => setProfile({ pts, km })}
            onStats={setModelStats}
            onLoading={setModelLoading}
          />
          <button onClick={() => setShow3d(false)} className="absolute left-6 top-6 border border-border-strong bg-panel px-4 py-2 text-[16px] hover:bg-secondary">
            {es ? "Volver al mapa" : "Back to the map"}
          </button>
          <div className="absolute right-6 top-6 max-h-[calc(100dvh-48px)] overflow-y-auto">
            <ModelPanel
              lang={lang}
              sections={[{ id: "area", es: "Su área", en: "Your area" }]}
              sectionId="area"
              setSectionId={() => {}}
              skin="photo"
              setSkin={() => {}}
              loading={modelLoading}
              exaggeration={exaggeration}
              setExaggeration={setExaggeration}
              waterOpacity={waterOpacity}
              setWaterOpacity={setWaterOpacity}
              waterDelta={waterDelta}
              setWaterDelta={setWaterDelta}
              slice={slice}
              setSlice={setSlice}
              profile={profile.pts}
              profileKm={profile.km}
              stats={modelStats}
              clipped
              allowCover={false}
            />
          </div>
          <p className="pointer-events-none absolute bottom-6 left-6 border border-border bg-panel px-2.5 py-1 text-[13.5px] italic text-muted-foreground">
            {es ? "Altura: AWS Terrain Tiles. Agua: JRC 1984 a 2021. El nivel simulado no es un pronóstico." : "Height: AWS Terrain Tiles. Water: JRC 1984 to 2021. The simulated level is not a forecast."}
          </p>
        </div>
      )}
      <p className="pointer-events-none absolute bottom-6 left-6 w-[340px] border max-lg:hidden border-border bg-panel px-2.5 py-1 text-[13.5px] italic text-muted-foreground">
        {es ? "Guía de planificación. El radar y la historia no miden la profundidad." : "Planning aid only. Radar and history do not measure depth."}
      </p>
    </div>
  );
}
