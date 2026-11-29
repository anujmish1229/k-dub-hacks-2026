// The residents' decision layer: the only place where the shared analyses (lib/activities.ts, lib/risk.ts, the
// outlook in lib/frames.ts, the turbidity signal) become guidance for a person's day. It changes no threshold and
// recomputes nothing of the science; it reads those results and says, for each activity: a status, the answer, the
// places (named from Caño Negro village), what to do, what to watch for, what's ahead, why we're saying it (with the
// numbers), and how fresh the data is. The technical page shows the same results with their methods.
import { loadGrids, type Grids } from "../lib/area";
import { activityImage, channelMask, findActivities, kmBetween, waterNow, type Activity } from "../lib/activities";
import { CROP_RGB, components, distanceTo, findHotspots } from "../lib/risk";
import { loadHistory, outlook } from "../lib/frames";
import { dryMonths, span } from "../lib/meaning";
import { clearDayFor, loadTurbidity } from "../lib/turbidity";
import { cellHa, cellKm, toCell, toLonLat } from "../lib/sim";
import { passes, figures, previousSameTrack, totalHa, type Pass } from "../data";
import { loadRivers } from "../lib/rivers";
import type { MapLayer } from "../lib/reportMap";
import type { Lang } from "../i18n";
import type { PlaceKind } from "./store";
import risk from "../../public/data/water-risk.json";

export type T = { es: string; en: string };
export type RStatus = "looks_okay" | "check_first" | "avoid_for_now" | "good_to_know" | "no_recent_data";
export type Evidence = "latest_satellite_observation" | "historical_pattern" | "outlook" | "community_report" | "official_notice";
export type Sdg = "6.1" | "6.2" | "6.3" | "6.4" | "6.5" | "6.6" | "6.b";
/** each SDG 6 target in a few plain words */
export const SDG_NAME: Record<Sdg, T> = {
  "6.1": { en: "Safe drinking water", es: "Agua potable segura" },
  "6.2": { en: "Sanitation and hygiene", es: "Saneamiento e higiene" },
  "6.3": { en: "Water quality", es: "Calidad del agua" },
  "6.4": { en: "Using water wisely", es: "Uso eficiente del agua" },
  "6.5": { en: "Managing the river basin together", es: "Manejar la cuenca juntos" },
  "6.6": { en: "Protecting wetlands", es: "Proteger los humedales" },
  "6.b": { en: "Communities taking part", es: "Participación de la comunidad" },
};
export type GuideId = "farming" | "boating" | "fishing" | "livestock" | "home" | "tours";
export type MapSpec = { layers: MapLayer[]; focus?: [number, number, number, number] };
export type GuidePlace = { id: string; name: T; detail: T; status: RStatus; color: string; /** where it is, for the map */ at?: [number, number] };
export type Guide = {
  id: GuideId;
  status: RStatus;
  /** the answer, in one line */
  headline: T;
  /** one or two sentences under it */
  summary: T;
  /** a short line for Today's "A few things to know" */
  notice: T;
  places: GuidePlace[];
  placesTitle?: T;
  /** a second list of places (farming: better water access nearby) */
  places2?: GuidePlace[];
  places2Title?: T;
  todo: T[];
  todoTitle?: T;
  watch: T[];
  ahead?: T;
  /** the numbers and the method, for "Why are we saying this?" */
  why: T[];
  evidence: Evidence;
  map: MapSpec | null;
  legend?: { color: string; dashed?: boolean; text: T }[];
  /** the UN SDG 6 targets this page serves ("6.4"), shown in "Why are we saying this?" */
  sdg: Sdg[];
  /** further short lists ("After a flood", "Who to contact", "Save water while the lagoon is low") */
  extra?: { id: string; title: T; items: T[]; note?: T }[];
};
/** the hero's state: how today's open water compares with the month's usual */
export type Condition = "high" | "usual" | "low" | "very_low" | "stale";
export type SeriesPoint = { id: string; date: string; track: number; openHa: number; lowHa: number; medianHa: number; highHa: number };
export type OutlookPoint = { month: string; expectedHa: number; lowHa: number; highHa: number; normalHa: number; usualLowHa: number; usualHighHa: number; below: boolean; moreThanNow: boolean };
export type Briefing = {
  pass: Pass;
  date: string;
  fresh: boolean;
  condition: Condition;
  /** "Much lower than usual" */
  conditionWord: T;
  /** the change since the previous view on the same orbit (only same-orbit views are compared) */
  trend: { dir: "rising" | "falling" | "steady"; since: string; pct: number; prevId: string } | null;
  /** every observation so far, oldest first: the trend graph's points */
  series: SeriesPoint[];
  /** the water's colour on the last clear day (SDG 6.3), when there is one */
  colour: { date: string; level: "usual" | "higher" | "much-higher" } | null;
  /** the next three months from past seasons (null without a monthly record) */
  outlookMonths: { basis: string; months: OutlookPoint[] } | null;
  /** the lagoon today, said for the day */
  waterLine: T;
  trendLine: T | null;
  ratio: number;
  guides: Record<GuideId, Guide>;
  roads: { status: RStatus; line: T; map: MapSpec | null };
  outlook: { lines: { text: T; below: boolean }[]; dry: T | null } | null;
  notices: T[];
  /** the site-wide map with today's water, for Today's preview and for picking places */
  baseMap: MapLayer[];
};

export const VILLAGE: [number, number] = [-84.78652, 10.89231];
const DIRS = {
  en: ["north", "northeast", "east", "southeast", "south", "southwest", "west", "northwest"],
  es: ["norte", "noreste", "este", "sureste", "sur", "suroeste", "oeste", "noroeste"],
};
const MONTHS = {
  es: ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"],
  en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
};
export const monthOf = (lang: Lang, ym: string) => MONTHS[lang][Number(ym.slice(5, 7)) - 1];
export const dayMonth = (lang: Lang, iso: string) => (lang === "es" ? `${Number(iso.slice(8, 10))} de ${monthOf(lang, iso)}` : `${Number(iso.slice(8, 10))} ${monthOf(lang, iso)}`);
/** Spanish decimals use a comma: the shared analysis is built once, in English number format */
const esNum = (s: string) => s.replace(/(\d)\.(\d)/g, "$1,$2");
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const km1 = (v: number) => (Math.round(v * 10) / 10).toString();

/** "North of Caño Negro, 1.2 km" as a name, from the village */
export function placeName(at: [number, number]): T {
  const d = kmBetween(VILLAGE, at);
  if (d < 0.4) return { en: "By Caño Negro village", es: "Junto al pueblo de Caño Negro" };
  const ang = (Math.atan2((at[0] - VILLAGE[0]) * Math.cos((at[1] * Math.PI) / 180), at[1] - VILLAGE[1]) * 180) / Math.PI;
  const k = Math.round(((ang + 360) % 360) / 45) % 8;
  return { en: `${cap(DIRS.en[k])} of Caño Negro, ${km1(d)} km`, es: `Al ${DIRS.es[k]} de Caño Negro, ${km1(d).replace(".", ",")} km` };
}

/** a map: its layers with the village marked, zoomed to everything in it */
function mapOf(layers: MapLayer[], boxes: [number, number, number, number][] = []): MapSpec {
  const pts: [number, number][] = [VILLAGE];
  for (const l of layers)
    for (const f of l.features?.features ?? []) {
      if (f.geometry.type === "Point") pts.push(f.geometry.coordinates as [number, number]);
      if (f.geometry.type === "LineString") pts.push(...(f.geometry.coordinates as [number, number][]));
    }
  for (const b of boxes) pts.push([b[0], b[1]], [b[2], b[3]]);
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const crowded = pts.slice(1).some((p) => kmBetween(VILLAGE, p) < 0.8);
  return { layers: crowded ? layers : [...layers, villageLayer], focus: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] };
}
const villageLayer: MapLayer = { features: { type: "FeatureCollection", features: [{ type: "Feature", properties: { kind: "well", label: "Caño Negro", tone: "bone", step: null }, geometry: { type: "Point", coordinates: VILLAGE } }] } };
const label = (id: string, at: [number, number], tone: string): GeoJSON.Feature => ({ type: "Feature", properties: { kind: "label", label: id, tone, step: null }, geometry: { type: "Point", coordinates: at } });
const cellsImage = (g: Grids, groups: { cells: number[]; rgb: [number, number, number] }[]) => {
  const c = document.createElement("canvas");
  c.width = g.w;
  c.height = g.h;
  const ctx = c.getContext("2d")!;
  const im = ctx.createImageData(g.w, g.h);
  for (const gr of groups) for (const i of gr.cells) im.data.set([...gr.rgb, (i % g.w) % 3 === 0 ? 235 : 110], i * 4);
  ctx.putImageData(im, 0, 0);
  return c.toDataURL();
};

/** A guide map's labels in the reader's language, without hectares (those stay in "Why are we saying this?"). The
 *  shared analysis labels its points once, in English. */
export function localMap(spec: MapSpec, lang: Lang): MapSpec {
  const fix = (t: string) => {
    let u = t.replace(/(:| ·) [\d.,]+ ha(, [\d.,]+ km)?$/, "");
    if (lang === "es")
      u = esNum(u.replace(/^Lagoon$/, "Laguna").replace(": go in from the road", ": entrar desde el camino").replace(/^Go in from the road$/, "Entrar desde el camino"));
    return u;
  };
  return {
    ...spec,
    layers: spec.layers.map((l) =>
      l.features ? { ...l, features: { ...l.features, features: l.features.features.map((f) => (f.properties?.label ? { ...f, properties: { ...f.properties, label: fix(String(f.properties.label)) } } : f)) } } : l,
    ),
  };
}

// ---------------------------------------------------------------- the briefing

// every line carries both languages, so the briefing is built once and the language switch is instant
let cache: Promise<Briefing | null> | null = null;
export const loadBriefing = () => (cache ??= build().catch((e) => (console.error(e), null)));

async function build(): Promise<Briefing | null> {
  const pass: Pass | undefined = passes[passes.length - 1];
  if (!pass) return null;
  const [g, rivers, hist, turb] = await Promise.all([loadGrids(), loadRivers(), loadHistory(), loadTurbidity()]);
  const [acts, hs] = await Promise.all([findActivities(pass, g, rivers, "en"), findHotspots(pass, g, rivers)]);
  const get = (id: Activity["id"]) => acts?.list.find((a) => a.id === id);
  const f = figures(pass);
  const ratio = f.compareHa / Math.max(1, f.normalHa);
  const low = ratio < 0.85, high = ratio > 1.15;
  const age = (Date.now() - new Date(`${pass.date}T12:00:00`).getTime()) / 864e5;
  const fresh = age <= 20;
  const stale = (s: RStatus): RStatus => (fresh || s === "good_to_know" ? s : "no_recent_data");
  const date = pass.date;
  const seen: T = { en: `Latest satellite view: ${dayMonth("en", date)}`, es: `Última vista del satélite: ${dayMonth("es", date)}` };
  const pct = Math.round((ratio - 1) * 100);
  const ol = hist ? outlook(hist) : null;
  const dry = dryMonths(hist);
  const dryT: T | null = dry.length ? { en: span("en", dry)!, es: span("es", dry)! } : null;
  const nextLow = ol?.months.some((m) => m.expectedHa < m.normalHa * 0.85) ?? false;

  // ---- the lagoon today
  const waterLine: T = low
    ? ratio < 0.6
      ? { en: "The lagoon has about half the open water it usually has at this time of year.", es: "La laguna tiene más o menos la mitad del agua abierta que suele tener en esta época." }
      : { en: "There is less open water than usual for this month.", es: "Hay menos agua abierta de lo normal para este mes." }
    : high
      ? { en: "There is more open water than usual for this month.", es: "Hay más agua abierta de lo normal para este mes." }
      : { en: "The water is about where it usually is at this time of year.", es: "El agua está más o menos como suele estar en esta época." };
  const prev = previousSameTrack(pass);
  const change = prev ? totalHa(pass) / Math.max(1, totalHa(prev)) - 1 : 0;
  const trendLine: T | null = prev
    ? change < -0.05
      ? { en: `It has been going down since ${dayMonth("en", prev.date)}.`, es: `Viene bajando desde el ${dayMonth("es", prev.date)}.` }
      : change > 0.05
        ? { en: `It has been going up since ${dayMonth("en", prev.date)}.`, es: `Viene subiendo desde el ${dayMonth("es", prev.date)}.` }
        : { en: `About the same as on ${dayMonth("en", prev.date)}.`, es: `Casi igual que el ${dayMonth("es", prev.date)}.` }
    : null;
  const lagoonWhy: T = { en: `Open water on this pass: ${f.compareHa} ha, against a usual ${f.normalHa} ha for ${MONTHS.en[Number(date.slice(5, 7)) - 1]} (${pct > 0 ? "+" : ""}${pct}%). ${seen.en}.`, es: `Agua abierta en esta pasada: ${f.compareHa} ha, contra unas ${f.normalHa} ha usuales en ${MONTHS.es[Number(date.slice(5, 7)) - 1]} (${pct > 0 ? "+" : ""}${pct} %). ${seen.es}.` };

  // ---- boating
  const boat = get("boat");
  const boatGuide: Guide = (() => {
    const rt = boat?.route;
    const open = rt?.passableKm ?? 0, unsure = rt?.uncertainKm ?? 0, dryKm = rt?.dryKm ?? 0;
    const status: RStatus = !boat ? "good_to_know" : dryKm > 0.3 ? "check_first" : unsure > open * 0.5 ? "check_first" : "looks_okay";
    const headline: T = dryKm > 0.3 ? { en: "Possible dry section on the route", es: "Posible tramo seco en la ruta" } : status === "check_first" ? { en: "Check your route before leaving", es: "Revise su ruta antes de salir" } : { en: "The route looks open in the latest satellite view", es: "La ruta se ve abierta en la última vista del satélite" };
    const summary: T =
      dryKm > 0.3
        ? { en: "Part of the way from the Río Frío to the lagoon looks dry. Don't assume it is passable.", es: "Parte del camino del Río Frío a la laguna se ve seco. No dé por hecho que se puede pasar." }
        : status === "check_first"
          ? { en: "Much of the route from the Río Frío to the lagoon is narrow or covered by plants, so it's hard to judge from the satellite. Check the channel locally first.", es: "Gran parte de la ruta del Río Frío a la laguna es angosta o tiene plantas, y desde el satélite es difícil saber cómo está. Revise el canal en el lugar primero." }
          : { en: "There is open water along most of the route from the Río Frío to the lagoon.", es: "Hay agua abierta en casi toda la ruta del Río Frío a la laguna." };
    // the land access point (the white dashed line in the analysis)
    const land = boat?.features.find((x) => x.geometry.type === "LineString" && x.properties?.kind === "well");
    const places: GuidePlace[] = [];
    const pond = boat?.features.find((x) => x.geometry.type === "Point" && x.properties?.kind === "pond");
    if (pond)
      places.push({
        id: "B",
        name: { en: `Stay on connected water: ${placeName((pond.geometry as GeoJSON.Point).coordinates as [number, number]).en}`, es: `Quedarse en agua conectada: ${placeName((pond.geometry as GeoJSON.Point).coordinates as [number, number]).es}` },
        detail: { en: "Open water you can reach from the Río Frío without crossing the part that looks dry.", es: "Agua abierta a la que se llega desde el Río Frío sin cruzar la parte que se ve seca." },
        status: "good_to_know",
        color: "#1F5A99",
        at: (pond.geometry as GeoJSON.Point).coordinates as [number, number],
      });
    if (land && status !== "looks_okay") {
      const c = (land.geometry as GeoJSON.LineString).coordinates as [number, number][];
      const walk = kmBetween(c[0], c[c.length - 1]);
      places.push({
        id: "L",
        name: { en: `Land access: ${placeName(c[0]).en}`, es: `Acceso por tierra: ${placeName(c[0]).es}` },
        detail: { en: `From the road it's about ${km1(walk)} km to open water in the lagoon. Reaching water by land doesn't mean a boat can travel safely from there.`, es: `Desde el camino hay unos ${km1(walk).replace(".", ",")} km hasta agua abierta en la laguna. Llegar al agua por tierra no quiere decir que un bote pueda andar seguro desde ahí.` },
        status: "good_to_know",
        color: "#15201B",
        at: c[0],
      });
    }
    return {
      id: "boating",
      status: stale(status),
      headline,
      summary,
      notice: status === "looks_okay" ? { en: "The route from the Río Frío looks open.", es: "La ruta desde el Río Frío se ve abierta." } : { en: "Check narrow channels before leaving.", es: "Revise los canales angostos antes de salir." },
      places,
      placesTitle: { en: "Another way in", es: "Otra forma de entrar" },
      todo: [
        { en: "Ask someone who knows today's channel conditions.", es: "Pregunte a alguien que conozca cómo están hoy los canales." },
        { en: "Check depth and submerged logs or obstacles in person.", es: "Revise en persona la profundidad y los troncos u obstáculos bajo el agua." },
        { en: "Don't assume a channel is deep enough because it looks wet.", es: "No dé por hecho que un canal es hondo porque se vea con agua." },
        { en: "Tell someone your route if you go alone.", es: "Si va solo, avise a alguien su ruta." },
      ],
      todoTitle: { en: "Before you go", es: "Antes de salir" },
      watch: [{ en: "This is not a depth chart or a safety guarantee: the satellite can't see depth, obstacles or current.", es: "Esto no es un mapa de profundidad ni una garantía de seguridad: el satélite no ve la profundidad, los obstáculos ni la corriente." }],
      why: [
        { en: `Route from the Río Frío to the lagoon on the latest radar view: about ${km1(open)} km looks open, ${km1(unsure)} km is uncertain (narrow channels or plants), ${km1(dryKm)} km looks dry.`, es: esNum(`Ruta del Río Frío a la laguna en la última vista de radar: unos ${km1(open)} km se ven abiertos, ${km1(unsure)} km inciertos (canales angostos o plantas), ${km1(dryKm)} km secos.`) },
        { en: "A channel narrower than the radar's 20 m cells can look dry even when it has water, so it counts as uncertain, not dry.", es: "Un canal más angosto que las celdas de 20 m del radar puede verse seco aunque tenga agua, por eso cuenta como incierto, no como seco." },
        seen,
      ],
      evidence: "latest_satellite_observation",
      sdg: ["6.6"],
      map: boat ? mapOf([{ features: { type: "FeatureCollection", features: boat.features } }]) : null,
      legend: (
        [
          ["path", { color: "#1F5A99", text: { en: "Looks open in the image", es: "Se ve abierto en la imagen" } }],
          ["fix", { color: "#1F5A99", dashed: true, text: { en: "Uncertain: check locally", es: "Incierto: revise en el lugar" } }],
          ["outlet", { color: "#B4532A", dashed: true, text: { en: "Possible dry section", es: "Posible tramo seco" } }],
          ["well", { color: "#7A7F76", dashed: true, text: { en: "On foot from the road", es: "A pie desde el camino" } }],
        ] as const
      )
        .filter(([k]) => boat?.features.some((x) => x.geometry.type === "LineString" && x.properties?.kind === k))
        .map(([, l]) => l),
    };
  })();

  // ---- fishing
  const fish = get("fish");
  const fishGuide: Guide = {
    id: "fishing",
    status: stale(fish?.spots.length ? "good_to_know" : "check_first"),
    headline: { en: "Areas worth checking", es: "Lugares que vale la pena revisar" },
    summary: low
      ? { en: "Water is lower than usual, so open water is in fewer places. These larger areas tend to hold water in many years.", es: "El agua está más baja de lo normal, así que hay agua abierta en menos lugares. Estas zonas grandes suelen tener agua casi todos los años." }
      : { en: "These larger areas of open water tend to hold water in many years.", es: "Estas zonas grandes de agua abierta suelen tener agua casi todos los años." },
    notice: { en: "Open water is in fewer places than usual.", es: "Hay agua abierta en menos lugares de lo normal." },
    places: (fish?.spots ?? []).map((s) => ({
      id: s.id,
      name: placeName(s.at),
      detail: { en: `A larger area that tends to hold water in many years.${s.reach ? ` ${s.reach.en}` : ""}`, es: `Una zona grande que suele tener agua casi todos los años.${s.reach ? ` ${esNum(s.reach.es)}` : ""}` },
      status: "good_to_know",
      color: s.color,
      at: s.at as [number, number],
    })),
    placesTitle: { en: "Where", es: "Dónde" },
    todo: [
      { en: "Check fishing rules with SINAC or INCOPESCA before fishing inside the refuge.", es: "Antes de pescar dentro del refugio, revise las reglas con SINAC o el INCOPESCA." },
      { en: "With less water, fish are crowded and easier to overfish: keep to size limits and closed seasons.", es: "Con menos agua, los peces están juntos y se agotan más fácil: respete las tallas mínimas y las vedas." },
    ],
    watch: [{ en: "Satellite imagery can't show where the fish are, how deep the water is, or whether you're allowed to fish there.", es: "Las imágenes del satélite no muestran dónde están los peces, qué tan honda está el agua ni si se puede pescar ahí." }],
    why: [
      ...(fish?.spots ?? []).map((s) => ({ en: `${s.id}: ${s.note.en}`, es: `${s.id}: ${esNum(s.note.es)}` })),
      { en: "Open-water areas of 5 ha or more on the latest radar view, ranked by size and by how often they've held water since 1984 (JRC).", es: "Zonas de agua abierta de 5 ha o más en la última vista de radar, ordenadas por tamaño y por qué tan seguido han tenido agua desde 1984 (JRC)." },
      seen,
    ],
    evidence: "latest_satellite_observation",
    sdg: ["6.6"],
    map: fish?.spots.length ? mapOf([{ image: activityImage(g, fish), features: { type: "FeatureCollection", features: fish.features } }], fish.spots.map((s) => s.box)) : null,
  };

  // ---- farming
  const farmGuide: Guide = (() => {
    const farms = hs.farms;
    // fields with water that lasts most of the year close by (within 300 m): crop cells next to persistent water
    const N = g.w * g.h;
    const crop = new Uint8Array(N);
    if (g.coverW === g.w && g.coverH === g.h)
      for (let i = 0; i < N; i++) {
        const o = i * 4;
        crop[i] = Math.abs(g.coverPx[o] - CROP_RGB[0]) + Math.abs(g.coverPx[o + 1] - CROP_RGB[1]) + Math.abs(g.coverPx[o + 2] - CROP_RGB[2]) < 12 ? 1 : 0;
      }
    const persist = Uint8Array.from(g.occ, (o) => (o >= 75 ? 1 : 0));
    const ch = channelMask(g, rivers);
    for (let i = 0; i < N; i++) if (ch[i]) persist[i] = 1;
    const D = distanceTo(persist, g.w, g.h);
    const near = new Uint8Array(N);
    const reach = 0.3 / cellKm(g);
    for (let i = 0; i < N; i++) near[i] = crop[i] && D[i] <= reach ? 1 : 0;
    // fields split by a track or a hedge join into one block, as in the farm screening
    const joined = distanceTo(near, g.w, g.h);
    const nearBlocks = components(Uint8Array.from(joined, (d) => (d <= 2 ? 1 : 0)), g.w, g.h)
      .map((c) => c.filter((i) => near[i]))
      .filter((c) => c.length * cellHa(g) >= 5)
      .sort((a, b) => kmBetween(VILLAGE, toLonLat(g, a[0]) as [number, number]) - kmBetween(VILLAGE, toLonLat(g, b[0]) as [number, number]))
      .slice(0, 2);
    const status: RStatus = low || nextLow || farms.length ? "check_first" : "looks_okay";
    const at = (cells: number[]) => toLonLat(g, cells[Math.floor(cells.length / 2)]) as [number, number];
    return {
      id: "farming",
      status: stale(status),
      headline: status === "check_first" ? { en: "Check your water access", es: "Revise su acceso al agua" } : { en: "Water access looks usual", es: "El acceso al agua se ve normal" },
      summary: low
        ? { en: "Water is lower than usual. Fields that depend on nearby surface water may need an earlier check.", es: "El agua está más baja de lo normal. Los campos que dependen de agua superficial cercana quizá necesiten revisarse antes." }
        : { en: "Water is about usual. Plan your water before the dry months.", es: "El agua está más o menos normal. Planee su agua antes de los meses secos." },
      notice: { en: "Check water access around your fields.", es: "Revise el acceso al agua de sus campos." },
      places: farms.slice(0, 3).map((b) => ({
        id: b.id,
        name: placeName(b.at),
        detail: { en: `Check water access: water that lasts through the year is about ${km1(b.km)} km away. Check your well or storage pond before relying on surface water.`, es: `Revise el acceso al agua: el agua que dura todo el año está a unos ${km1(b.km).replace(".", ",")} km. Revise su pozo o estanque antes de contar con agua superficial.` },
        status: "check_first" as RStatus,
        color: "#4E8A3A",
        at: b.at as [number, number],
      })),
      placesTitle: { en: "Fields to check", es: "Campos para revisar" },
      places2: nearBlocks.map((cells, k) => ({
        id: `W${k + 1}`,
        name: placeName(at(cells)),
        detail: { en: "Water nearby: fields here are within about 300 m of water that lasts most years.", es: "Agua cerca: los campos aquí están a menos de unos 300 m de agua que dura casi todos los años." },
        status: "looks_okay" as RStatus,
        color: "#1F5A99",
        at: at(cells),
      })),
      places2Title: { en: "Water access looks better", es: "El acceso al agua se ve mejor" },
      todo: [
        { en: "Check your well or pond now, while there's still water.", es: "Revise su pozo o estanque ahora, mientras todavía hay agua." },
        { en: "Check pumps and storage.", es: "Revise bombas y tanques." },
        { en: "Make a backup water plan if your field depends on seasonal water.", es: "Haga un plan de agua de respaldo si su campo depende del agua de temporada." },
        { en: "Don't dig new ditches toward the lagoon: they drain the wetland everyone uses, and they need a permit.", es: "No abra zanjas nuevas hacia la laguna: secan el humedal que todos usamos y necesitan permiso." },
      ],
      todoTitle: { en: "Before the dry months", es: "Antes de los meses secos" },
      extra:
        low || nextLow
          ? [
              {
                id: "save",
                title: { en: "Save water while the lagoon is low", es: "Ahorre agua mientras la laguna está baja" },
                items: [
                  { en: "Store water early, while there's still water to collect.", es: "Guarde agua temprano, mientras todavía hay de dónde sacar." },
                  { en: "Fix leaking pipes, hoses, tanks and troughs.", es: "Arregle fugas en tubos, mangueras, tanques y bebederos." },
                  { en: "Water early in the morning or in the evening, when less is lost to the sun and wind.", es: "Riegue temprano en la mañana o al atardecer, cuando se pierde menos por el sol y el viento." },
                ],
                note: { en: "General water-saving tips, not crop advice: for your crops, ask your local MAG office.", es: "Consejos generales para ahorrar agua, no recomendaciones de cultivo: para sus cultivos, consulte a la agencia del MAG." },
              },
            ]
          : undefined,
      sdg: ["6.4", "6.6"],
      watch: [{ en: "This doesn't measure soil, crops or harvests, and it doesn't say whether irrigation water is legally available.", es: "Esto no mide el suelo, los cultivos ni la cosecha, y no dice si hay permiso para usar el agua de riego." }],
      ahead: dryT ? { en: `The dry months here are usually ${dryT.en}.${nextLow ? " The next months may stay below the usual level." : ""}`, es: `Aquí los meses secos suelen ser de ${dryT.es}.${nextLow ? " Los próximos meses podrían seguir por debajo de lo normal." : ""}` } : undefined,
      why: [
        lagoonWhy,
        { en: `Fields to check: crop blocks of 10 ha or more (ESA WorldCover) whose fields sit more than 1 km from water that lasts through the year (a river, or water seen in 75% or more of years since 1984). ${farms.length} found.`, es: `Campos para revisar: bloques de cultivo de 10 ha o más (ESA WorldCover) cuyos campos están a más de 1 km de agua que dura todo el año (un río, o agua vista en el 75 % o más de los años desde 1984). Se encontraron ${farms.length}.` },
        { en: "Based on the latest satellite view and the area's usual water patterns. A screening, not a crop or soil assessment.", es: "Con la última vista del satélite y los patrones de agua del lugar. Una revisión general, no una evaluación del suelo ni del cultivo." },
      ],
      evidence: "latest_satellite_observation",
      map: farms.length || nearBlocks.length
        ? mapOf(
            [{ image: cellsImage(g, [...farms.slice(0, 3).map((b) => ({ cells: b.cells, rgb: [78, 138, 58] as [number, number, number] })), ...nearBlocks.map((c) => ({ cells: c, rgb: [31, 90, 153] as [number, number, number] }))]), features: { type: "FeatureCollection", features: [...farms.slice(0, 3).map((b) => label(b.id, b.at, "green")), ...nearBlocks.map((c, k) => label(`W${k + 1}`, at(c), "blue"))] } }],
            [...farms.slice(0, 3).map((b) => b.box)],
          )
        : null,
    };
  })();

  // ---- livestock
  const cattle = get("cattle");
  const livestockGuide: Guide = {
    id: "livestock",
    status: stale(cattle?.spots.length ? "check_first" : "looks_okay"),
    headline: cattle?.spots.length ? { en: "Some pastures are farther from water than usual", es: "Algunos potreros quedaron más lejos del agua de lo normal" } : { en: "Pastures look within their usual reach of water", es: "Los potreros se ven a su distancia normal del agua" },
    summary: cattle?.spots.length
      ? { en: "Cattle in these pastures may have to walk further to drink. The blue lines lead to the nearest mapped water today.", es: "El ganado de estos potreros quizá tenga que caminar más para beber. Las líneas azules llevan al agua más cercana hoy." }
      : { en: "No large pasture is unusually far from mapped water on the latest view.", es: "Ningún potrero grande quedó lejos del agua en la última vista." },
    notice: cattle?.spots.length ? { en: "Some pastures are farther from water than usual.", es: "Algunos potreros quedaron más lejos del agua." } : { en: "No new concern for pastures.", es: "Nada nuevo para los potreros." },
    places: (cattle?.spots ?? []).map((s) => ({ id: s.id, name: placeName(s.at), detail: { en: s.note.en, es: esNum(s.note.es) }, status: "check_first" as RStatus, color: "#4E8A3A", at: s.at as [number, number] })),
    placesTitle: { en: "Pastures to check", es: "Potreros para revisar" },
    todo: [
      { en: "Check troughs, pumps, wells and other water supplies.", es: "Revise bebederos, bombas, pozos y otras fuentes de agua." },
      { en: "Avoid pushing cattle into the wetland's soft edges.", es: "Evite llevar el ganado a las orillas blandas del humedal." },
      ...(low ? [{ en: "Fix leaking troughs and float valves: every litre counts while the lagoon is low.", es: "Arregle fugas en bebederos y flotadores: cada litro cuenta mientras la laguna está baja." }] : []),
    ],
    watch: [{ en: "A landscape-level screening of distance to mapped water, not the water available to each animal.", es: "Una revisión general de la distancia al agua del mapa, no del agua disponible para cada animal." }],
    why: [
      { en: "Grassland blocks of 20 ha or more (ESA WorldCover) are flagged when they're more than 1 km from water today and at least 0.3 km further than usual (water seen in half or more of years).", es: "Se marcan los potreros de 20 ha o más (ESA WorldCover) que están a más de 1 km del agua hoy y al menos 0,3 km más lejos de lo normal (agua vista en la mitad o más de los años)." },
      seen,
    ],
    evidence: "latest_satellite_observation",
    sdg: ["6.4", "6.6"],
    map: cattle?.spots.length ? mapOf([{ image: activityImage(g, cattle), features: { type: "FeatureCollection", features: cattle.features } }], cattle.spots.map((s) => s.box)) : null,
  };

  // ---- home and well water (aggregated: no household points)
  const homeGuide: Guide = {
    id: "home",
    status: stale(high ? "check_first" : "good_to_know"),
    headline: high
      ? { en: "Water is high: protect your well and latrine", es: "El agua está alta: proteja su pozo y su letrina" }
      : { en: "Water is low: a good time to check your well and latrine", es: "El agua está baja: buen momento para revisar su pozo y su letrina" },
    summary: {
      en: `When the lagoon rises, floodwater can reach wells, latrines and septic tanks and mix them, which can make well water unsafe. ${risk.counts.high} mapped places near the lagoon are in higher-risk spots.`,
      es: `Cuando la laguna sube, el agua puede llegar a pozos, letrinas y tanques sépticos y mezclarlos, y el agua del pozo puede dejar de ser segura. ${risk.counts.high} lugares mapeados cerca de la laguna están en zonas de más riesgo.`,
    },
    notice: high ? { en: "Water is high: protect your well and latrine.", es: "El agua está alta: proteja su pozo y su letrina." } : { en: "Water is low; no flood concern right now.", es: "El agua está baja; ahora no hay riesgo de inundación." },
    places: [],
    todo: [
      { en: "Keep stored drinking water covered and off the floor.", es: "Mantenga el agua para tomar tapada y en alto." },
      { en: "Keep latrines and septic tanks well away from your well, and downhill from it (a common guide is at least 30 m).", es: "Mantenga las letrinas y los tanques sépticos lejos del pozo y más abajo que él (una guía común es al menos 30 m)." },
      { en: "Check that the well is capped and that rain runs away from it, before the rains.", es: "Antes de las lluvias, revise que el pozo esté tapado y que el agua de lluvia corra lejos de él." },
      { en: "Wash hands with soap and clean water, above all after a flood.", es: "Lávese las manos con jabón y agua limpia, sobre todo después de una inundación." },
    ],
    todoTitle: { en: "Household checklist", es: "Lista para la casa" },
    extra: [
      {
        id: "flood",
        title: { en: "After a flood", es: "Después de una inundación" },
        items: [
          { en: "Don't drink well water until it has been tested; until then, boil it or treat it.", es: "No tome agua del pozo hasta que la analicen; mientras tanto, hiérvala o trátela." },
          { en: "Clean and disinfect the well head and your storage tanks.", es: "Limpie y desinfecte la boca del pozo y los tanques." },
          { en: "Throw away food and stored water that touched floodwater.", es: "Bote la comida y el agua guardada que tocaron el agua de la inundación." },
          { en: "Ask your ASADA or AyA to test your water.", es: "Pida a su ASADA o al AyA que analicen su agua." },
        ],
      },
      {
        id: "contacts",
        title: { en: "Who to contact", es: "A quién contactar" },
        items: [
          { en: "Your water system: your ASADA (the community water association).", es: "Su acueducto: su ASADA (la asociación comunal del agua)." },
          { en: "Drinking-water guidance and testing: AyA.", es: "Orientación y análisis del agua potable: el AyA." },
          { en: "Health concerns after drinking the water: the Ministry of Health (Ministerio de Salud).", es: "Problemas de salud por el agua: el Ministerio de Salud." },
          { en: "Flooding or the refuge: the municipality or SINAC. Emergencies: 911.", es: "Inundaciones o el refugio: la municipalidad o SINAC. Emergencias: 911." },
        ],
      },
    ],
    sdg: ["6.1", "6.2"],
    watch: [
      { en: "Only a lab test can say whether your water is safe to drink. This page never says it is.", es: "Solo un análisis de laboratorio dice si el agua es segura para tomar. Esta página nunca lo afirma." },
      { en: "The satellite sees where the water is, not what's in it.", es: "El satélite ve dónde está el agua, no lo que tiene." },
    ],
    why: [lagoonWhy, { en: `A screening of ${risk.places} mapped homes and settlements (flood zones, low ground, nearby farms): ${risk.counts.high} high, ${risk.counts.medium} medium. It's a list of risk factors, not a water test, and individual homes aren't shown here.`, es: `Una revisión de ${risk.places} casas y poblados mapeados (zonas que se inundan, terreno bajo, fincas cerca): ${risk.counts.high} riesgo alto, ${risk.counts.medium} medio. Es una lista de factores de riesgo, no un análisis del agua, y aquí no se muestran casas individuales.` }],
    evidence: "latest_satellite_observation",
    map: null,
  };

  // ---- tours and birds
  const birds = get("birds");
  const toursGuide: Guide = {
    id: "tours",
    status: stale("good_to_know"),
    headline: birds?.spots.length ? { en: "Possible bird feeding areas", es: "Posibles lugares donde comen las aves" } : { en: "No large fresh mudflats today", es: "Hoy no hay barriales frescos grandes" },
    summary: birds?.spots.length ? { en: "Herons, storks and other waders often feed on mud the water has just left. These shores may be worth a look.", es: "Garzas, cigüeñas y otras aves zancudas suelen comer en el barro que el agua acaba de dejar. Puede valer la pena mirar estas orillas." } : { en: "No large freshly exposed shores on the latest view.", es: "No hay orillas recién descubiertas grandes en la última vista." },
    notice: { en: "Fresh mud along the shore may draw wading birds.", es: "El barro fresco en la orilla puede atraer aves zancudas." },
    places: (birds?.spots ?? []).map((s) => ({ id: s.id, name: placeName(s.at), detail: { en: "Freshly exposed mud next to the water.", es: "Barro recién descubierto junto al agua." }, status: "good_to_know" as RStatus, color: s.color, at: s.at as [number, number] })),
    placesTitle: { en: "Where", es: "Dónde" },
    todo: [
      { en: "Watch from the shore or the boat, from a distance.", es: "Observe desde la orilla o el bote, a distancia." },
      { en: "Don't walk onto soft mud or disturb feeding birds.", es: "No camine sobre el barro blando ni moleste a las aves cuando comen." },
    ],
    watch: [{ en: "These are possible feeding areas from the satellite, not bird sightings.", es: "Son posibles lugares para comer vistos desde el satélite, no avistamientos de aves." }],
    why: [{ en: "Cells dry on the latest radar view, wet in half or more of years since 1984, and within about 60 m of today's water; areas of 3 ha or more.", es: "Celdas secas en la última vista de radar, con agua en la mitad o más de los años desde 1984, y a menos de unos 60 m del agua de hoy; zonas de 3 ha o más." }, seen],
    evidence: "latest_satellite_observation",
    sdg: ["6.6"],
    map: birds?.spots.length ? mapOf([{ image: activityImage(g, birds), features: { type: "FeatureCollection", features: birds.features } }], birds.spots.map((s) => s.box)) : null,
  };

  // ---- roads (inside Today and Home)
  const rd = get("roads");
  const roads = rd?.features.length
    ? { status: stale("check_first"), line: { en: "Water may be over some mapped road sections. Never drive through moving water or water of unknown depth.", es: "Podría haber agua sobre algunos tramos de camino. Nunca cruce agua que corre o de profundidad desconocida." }, map: mapOf([{ features: { type: "FeatureCollection", features: rd.features } }]) }
    : { status: stale("looks_okay") as RStatus, line: { en: "No significant road flooding detected on the mapped roads. That doesn't guarantee a road is safe.", es: "No se detectaron inundaciones importantes en los caminos del mapa. Eso no garantiza que un camino sea seguro." }, map: null };

  // ---- coming up (historical-pattern outlook)
  const out = ol?.months.length
    ? {
        lines: ol.months.map((m) => {
          const below = m.expectedHa < m.normalHa * 0.85;
          const grows = m.normalHa >= ol.basis.normalHa;
          return {
            below,
            text: {
              en: `${monthOf("en", m.month)} usually has ${grows ? "more" : "less"} water than ${monthOf("en", ol.basis.month)}. This year it may be ${below ? "below the usual level" : "close to usual"}.`,
              es: `${cap(monthOf("es", m.month))} suele tener ${grows ? "más" : "menos"} agua que ${monthOf("es", ol.basis.month)}. Este año podría estar ${below ? "por debajo de lo normal" : "cerca de lo normal"}.`,
            },
          };
        }),
        dry: dryT ? { en: `The dry months here are usually ${dryT.en}.`, es: `Aquí los meses secos suelen ser de ${dryT.es}.` } : null,
      }
    : null;

  // ---- data notices (never official ones)
  const day = turb ? clearDayFor(turb, pass.date) : null;
  const notices: T[] = [
    { en: "The latest checks did not identify a clear drainage signal. That doesn't prove no changes are happening.", es: "Las últimas revisiones no encontraron una señal clara de drenaje. Eso no prueba que no haya cambios." },
    ...(day
      ? [
          day.level === "usual"
            ? { en: `On the last clear day (${dayMonth("en", day.date)}) the water's colour looked usual. This is not a water-quality test.`, es: `El último día despejado (${dayMonth("es", day.date)}) el color del agua se veía normal. No es un análisis de calidad del agua.` }
            : { en: `The last clear satellite image (${dayMonth("en", day.date)}) shows an unusual water-colour signal. This is not a water-quality test.`, es: `La última imagen despejada (${dayMonth("es", day.date)}) muestra una señal rara en el color del agua. No es un análisis de calidad del agua.` },
        ]
      : []),
  ];

  const condition: Condition = !fresh ? "stale" : ratio > 1.15 ? "high" : ratio >= 0.85 ? "usual" : ratio >= 0.6 ? "low" : "very_low";
  const CW: Record<Condition, T> = {
    high: { en: "Higher than usual", es: "Más alta de lo normal" },
    usual: { en: "About usual", es: "Como de costumbre" },
    low: { en: "Lower than usual", es: "Más baja de lo normal" },
    very_low: { en: "Much lower than usual", es: "Mucho más baja de lo normal" },
    stale: { en: "No recent observation", es: "Sin observación reciente" },
  };
  const series: SeriesPoint[] = passes.map((p) => {
    const q = figures(p);
    return { id: p.id, date: p.date, track: p.track, openHa: q.compareHa, lowHa: q.normalLowHa, medianHa: q.normalHa, highHa: q.normalHighHa };
  });
  const outlookMonths = ol?.months.length
    ? {
        basis: ol.basis.month,
        months: ol.months.map((m) => {
          const u = hist?.normal[String(m.label)];
          return { month: m.month, expectedHa: m.expectedHa, lowHa: m.lowHa, highHa: m.highHa, normalHa: m.normalHa, usualLowHa: u?.lowHa ?? m.normalHa, usualHighHa: u?.highHa ?? m.normalHa, below: m.expectedHa < m.normalHa * 0.85, moreThanNow: m.normalHa >= ol.basis.normalHa };
        }),
      }
    : null;

  return {
    pass,
    date,
    fresh,
    condition,
    conditionWord: CW[condition],
    trend: prev ? { dir: change < -0.05 ? "falling" : change > 0.05 ? "rising" : "steady", since: prev.date, pct: Math.round(change * 100), prevId: prev.id } : null,
    series,
    outlookMonths,
    colour: day ? { date: day.date, level: day.level } : null,
    waterLine,
    trendLine,
    ratio,
    guides: { farming: farmGuide, boating: boatGuide, fishing: fishGuide, livestock: livestockGuide, home: homeGuide, tours: toursGuide },
    roads,
    outlook: out,
    notices,
    baseMap: f.overlay ? [{ image: f.overlay }] : [],
  };
}

// ---------------------------------------------------------------- plans: short, and only what today's conditions call for

export type PlanSection = { when: T; items: T[] };
export function planFor(b: Briefing, id: GuideId): { sections: PlanSection[]; wait?: T } {
  const g = b.guides[id];
  const low = b.ratio < 0.85;
  const dryLine = b.outlook?.dry;
  const nextLow = b.outlook?.lines.some((l) => l.below) ?? false;
  const check = g.status === "check_first" || g.status === "avoid_for_now";
  const S = (when: T, items: (T | false | null | undefined)[]): PlanSection => ({ when, items: items.filter(Boolean) as T[] });
  const today: T = { en: "Today", es: "Hoy" };
  const week: T = { en: "This week", es: "Esta semana" };
  switch (id) {
    case "farming":
      return {
        sections: [
          S(today, [
            g.places.length > 0 && { en: "Check the fields that are farther from water that lasts through the year.", es: "Revise los campos que están más lejos del agua que dura todo el año." },
            { en: "Look at the pond or well you rely on.", es: "Mire el estanque o el pozo del que depende." },
            { en: "Don't assume that water you see on the map can be used for irrigation.", es: "No dé por hecho que el agua que ve en el mapa se puede usar para regar." },
          ]),
          S(week, [
            { en: "Check pumps and storage.", es: "Revise bombas y tanques." },
            dryLine && { en: `${dryLine.en} Make a backup water plan if your field depends on seasonal water.`, es: `${dryLine.es} Haga un plan de agua de respaldo si su campo depende del agua de temporada.` },
          ]),
        ],
        wait: nextLow || low ? { en: "Some fields may need attention before the dry months begin, so it's worth checking now rather than later.", es: "Algunos campos quizá necesiten atención antes de que empiecen los meses secos; conviene revisarlos ahora y no después." } : undefined,
      };
    case "boating":
      return {
        sections: [
          S({ en: "Before leaving", es: "Antes de salir" }, [
            { en: "Look at the route overview.", es: "Mire el resumen de la ruta." },
            check && { en: "Ask someone who knows the uncertain channel sections.", es: "Pregunte a alguien que conozca los tramos inciertos del canal." },
            { en: "Confirm depth and obstacles in person.", es: "Confirme en persona la profundidad y los obstáculos." },
            { en: "Check the weather (IMN) and any official notices before you go.", es: "Revise el clima (IMN) y los avisos oficiales antes de salir." },
            { en: "Tell someone your route if you go alone.", es: "Si va solo, avise a alguien su ruta." },
          ]),
        ],
        wait: check ? { en: "If you can postpone this trip, check again after the next satellite update. Waiting doesn't make the route safer by itself.", es: "Si puede posponer el viaje, revise otra vez después de la próxima vista del satélite. Esperar no hace la ruta más segura por sí solo." } : undefined,
      };
    case "fishing":
      return {
        sections: [
          S(today, [
            { en: "Check the fishing rules with SINAC or INCOPESCA.", es: "Revise las reglas de pesca con SINAC o el INCOPESCA." },
            g.places.length > 0 && { en: "Look at the areas worth checking, and ask about access.", es: "Mire los lugares que vale la pena revisar y pregunte por el acceso." },
            low && { en: "Keep to size limits: with less water, fish are crowded and easier to overfish.", es: "Respete las tallas mínimas: con menos agua, los peces están juntos y se agotan más fácil." },
          ]),
        ],
      };
    case "livestock":
      return {
        sections: [
          S(today, [
            g.places.length > 0 && { en: "Check troughs and pumps for the pastures that are farther from water.", es: "Revise bebederos y bombas de los potreros que quedaron más lejos del agua." },
            { en: "Keep cattle off the wetland's soft edges.", es: "Mantenga el ganado lejos de las orillas blandas del humedal." },
          ]),
          S(week, [
            (g.places.length > 0 || nextLow) && { en: "Line up another water supply in case a pasture's water runs low.", es: "Tenga lista otra fuente de agua por si se acaba el agua de un potrero." },
          ]),
        ].filter((x) => x.items.length),
      };
    case "home":
      return {
        sections: [
          S(today, [
            { en: "Keep stored drinking water covered and off the floor.", es: "Mantenga el agua para tomar tapada y en alto." },
            { en: "Wash hands with soap and clean water before cooking and eating.", es: "Lávese las manos con jabón y agua limpia antes de cocinar y de comer." },
            b.roads.status === "check_first" && { en: "Check the road before driving: water may be over some sections.", es: "Revise el camino antes de manejar: podría haber agua sobre algunos tramos." },
          ]),
          S(week, [
            { en: "Check that your well is capped and your latrine or septic tank is well away from it.", es: "Revise que el pozo esté tapado y que la letrina o el tanque séptico estén lejos de él." },
            { en: "Check the drainage around your home before the rains.", es: "Revise el desagüe alrededor de su casa antes de las lluvias." },
            { en: "After any flood, boil or treat well water until it has been tested.", es: "Después de cualquier inundación, hierva o trate el agua del pozo hasta que la analicen." },
          ]),
        ],
      };
    case "tours":
      return {
        sections: [
          S(today, [
            g.places.length > 0 && { en: "Look at the possible feeding areas before you set out.", es: "Mire los posibles lugares donde comen las aves antes de salir." },
            { en: "Watch from a distance; keep visitors off soft mud.", es: "Observe a distancia; no deje que los visitantes pisen el barro blando." },
            b.guides.boating.status !== "looks_okay" && { en: "Going by boat? Check the route first.", es: "¿Va en bote? Revise la ruta primero." },
          ]),
        ],
      };
  }
}

// ---------------------------------------------------------------- a saved place's context

export type PlaceContext = { status: RStatus; lines: T[]; action: T };
type Fields = {
  g: Grids;
  /** today's water class per cell: 0 none, 1 open water, 2 water under plants */
  cls: Uint8Array;
  nowMask: Uint8Array;
  usualMask: Uint8Array;
  persistMask: Uint8Array;
  now: Float32Array;
  usual: Float32Array;
  persist: Float32Array;
  /** today's water in patches of 1 ha or more (a source worth walking to, not a speck of radar noise) */
  nowBigMask: Uint8Array;
  nowBig: Float32Array;
};
let fields: Promise<Fields | null> | null = null;
function loadFields() {
  fields ??= (async () => {
    const pass = passes[passes.length - 1];
    const url = pass ? figures(pass).overlay : null;
    if (!url) return null;
    const [g, rivers] = await Promise.all([loadGrids(), loadRivers()]);
    const cls = await waterNow(g, url);
    if (!cls) return null;
    const nowMask = Uint8Array.from(cls, (v) => (v ? 1 : 0));
    const usual = Uint8Array.from(g.occ, (o) => (o >= 50 ? 1 : 0));
    const persist = Uint8Array.from(g.occ, (o) => (o >= 75 ? 1 : 0));
    const ch = channelMask(g, rivers);
    // rivers and channels hold water every year, so they count as usual water too
    for (let i = 0; i < persist.length; i++) if (ch[i]) persist[i] = usual[i] = 1;
    const nowBigMask = new Uint8Array(nowMask.length);
    const minCells = Math.ceil(1 / cellHa(g));
    for (const c of components(nowMask, g.w, g.h)) if (c.length >= minCells) for (const j of c) nowBigMask[j] = 1;
    return {
      g,
      cls,
      nowMask,
      usualMask: usual,
      persistMask: persist,
      now: distanceTo(nowMask, g.w, g.h),
      usual: distanceTo(usual, g.w, g.h),
      persist: distanceTo(persist, g.w, g.h),
      nowBigMask,
      nowBig: distanceTo(nowBigMask, g.w, g.h),
    };
  })();
  return fields;
}

/** the nearest cell of a mask to cell i, knowing roughly how far it is (from the distance transform) */
function nearestCell(F: Fields, mask: Uint8Array, i: number, d: number): number {
  const { w, h } = F.g;
  if (mask[i]) return i;
  const x0 = i % w, y0 = Math.floor(i / w), R = Math.min(500, Math.ceil(d) + 2);
  let best = -1, bd = Infinity;
  for (let y = Math.max(0, y0 - R); y <= Math.min(h - 1, y0 + R); y++)
    for (let x = Math.max(0, x0 - R); x <= Math.min(w - 1, x0 + R); x++) {
      const j = y * w + x;
      if (!mask[j]) continue;
      const dd = (x - x0) ** 2 + (y - y0) ** 2;
      if (dd < bd) [bd, best] = [dd, j];
    }
  return best;
}

/** What the satellite says about one spot: the water there on the latest view (open, under plants or none), whether
 *  water is usually there (wet in half or more of years, or a river), and where the nearest water is now, usually
 *  and through the year (each with its distance and position, for drawing). Same masks as the activities. */
export type SpotFacts = {
  inside: boolean;
  here: 0 | 1 | 2;
  usuallyWet: boolean;
  nearest: { now: { km: number; at: [number, number] } | null; usual: { km: number; at: [number, number] } | null; persist: { km: number; at: [number, number] } | null };
  date: string;
};
export async function spotFacts(at: [number, number]): Promise<SpotFacts | null> {
  const F = await loadFields();
  if (!F) return null;
  const date = passes[passes.length - 1].date;
  const i = toCell(F.g, at);
  if (i < 0) return { inside: false, here: 0, usuallyWet: false, nearest: { now: null, usual: null, persist: null }, date };
  const k = cellKm(F.g);
  const near = (mask: Uint8Array, d: Float32Array) => {
    const j = nearestCell(F, mask, i, d[i]);
    return j < 0 ? null : { km: d[i] * k, at: toLonLat(F.g, j) as [number, number] };
  };
  return {
    inside: true,
    here: F.cls[i] as 0 | 1 | 2,
    usuallyWet: F.usualMask[i] === 1,
    nearest: { now: near(F.nowMask, F.now), usual: near(F.usualMask, F.usual), persist: near(F.persistMask, F.persist) },
    date,
  };
}

// ---------------------------------------------------------------- backup water: where it could come from

export type BackupSource = {
  n: number;
  kind: "yearround" | "river" | "now";
  name: T;
  at: [number, number];
  km: number;
  /** "northeast" */
  dir: T;
  reliability: T;
  /** how the water could get there, roughly, by distance */
  move: T;
};
export type BackupPlan = { sources: BackupSource[]; wet: T | null; dry: T | null };

const bearing = (from: [number, number], to: [number, number]): T => {
  const ang = (Math.atan2((to[0] - from[0]) * Math.cos((from[1] * Math.PI) / 180), to[1] - from[1]) * 180) / Math.PI;
  const k = Math.round(((ang + 360) % 360) / 45) % 8;
  return { en: DIRS.en[k], es: DIRS.es[k] };
};

/** the nearest point on a named river (OpenStreetMap), within reach */
function nearestRiver(rivers: { name: string | null; coords: [number, number][] }[], at: [number, number]) {
  const kx = 111.32 * Math.cos((at[1] * Math.PI) / 180), ky = 110.57;
  let best: { name: string; at: [number, number]; km: number } | null = null;
  for (const r of rivers) {
    if (!r.name) continue;
    for (let k = 1; k < r.coords.length; k++) {
      const [ax, ay] = [(r.coords[k - 1][0] - at[0]) * kx, (r.coords[k - 1][1] - at[1]) * ky];
      const [bx, by] = [(r.coords[k][0] - at[0]) * kx, (r.coords[k][1] - at[1]) * ky];
      const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy;
      const t = L ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / L)) : 0;
      const px = ax + t * dx, py = ay + t * dy, d = Math.hypot(px, py);
      if (!best || d < best.km) best = { name: r.name, at: [at[0] + px / kx, at[1] + py / ky], km: d };
    }
  }
  return best;
}

/**
 * Where backup water could come from for a field or a pasture: the nearest water that lasts through the year (wet in
 * 75% or more of years since 1984, or a river: the farm screening's rule), the nearest named river, and, when it's
 * clearly closer, water that's there on the latest view but may dry up. Numbered by distance, with direction and a
 * rough idea of how the water could get there. Also the site's wet and dry months, for rain tanks and ponds.
 */
export async function backupSources(at: [number, number], purpose: "crops" | "cattle"): Promise<BackupPlan | null> {
  const [F, rivers, hist] = await Promise.all([loadFields(), loadRivers(), loadHistory()]);
  if (!F) return null;
  const i = toCell(F.g, at);
  if (i < 0) return null;
  const k = cellKm(F.g);
  const named = (pos: [number, number]) => {
    const r = nearestRiver(rivers as { name: string | null; coords: [number, number][] }[], pos);
    return r && r.km < 0.12 ? r.name : null;
  };
  const move = (km: number): T =>
    purpose === "cattle"
      ? km <= 0.5
        ? { en: "Close: cattle can walk to it on firm ground. Keep them off soft edges.", es: "Cerca: el ganado puede llegar caminando por terreno firme. Manténgalo lejos de las orillas blandas." }
        : { en: "Pipe it or carry it to a trough, rather than walking cattle far.", es: "Llévela por tubo o en recipientes a un bebedero, en vez de hacer caminar lejos al ganado." }
      : km <= 0.3
        ? { en: "Close: a hose or a short pipe and a small pump.", es: "Cerca: una manguera o un tubo corto y una bomba pequeña." }
        : km <= 1.5
          ? { en: "A pump and a long pipe, or carry it in drums.", es: "Una bomba y un tubo largo, o llevarla en estañones." }
          : { en: "Far: a tank on a trailer, or fill a storage pond during the wet months.", es: "Lejos: un tanque en una carreta, o llenar un reservorio en los meses lluviosos." };
  const out: Omit<BackupSource, "n">[] = [];
  const jYear = nearestCell(F, F.persistMask, i, F.persist[i]);
  if (jYear >= 0) {
    const pos = toLonLat(F.g, jYear) as [number, number], km = F.persist[i] * k, river = named(pos);
    out.push({
      kind: "yearround",
      name: river ? { en: `${river}, water all year`, es: `${river}, agua todo el año` } : { en: "Water that lasts through the year", es: "Agua que dura todo el año" },
      at: pos,
      km,
      dir: bearing(at, pos),
      reliability: { en: "The most reliable: held water in 75% or more of years since 1984, or a river.", es: "La más confiable: con agua en el 75 % o más de los años desde 1984, o un río." },
      move: move(km),
    });
  }
  const river = nearestRiver(rivers as { name: string | null; coords: [number, number][] }[], at);
  if (river && river.km < 8 && !out.some((o) => kmBetween(o.at, river.at) < 0.25))
    out.push({
      kind: "river",
      name: { en: river.name, es: river.name },
      at: river.at,
      km: river.km,
      dir: bearing(at, river.at),
      reliability: { en: "A river: it usually flows all year, but it can run low in the dry months.", es: "Un río: suele correr todo el año, pero puede bajar mucho en los meses secos." },
      move: move(river.km),
    });
  const jNow = nearestCell(F, F.nowBigMask, i, F.nowBig[i]);
  if (jNow >= 0) {
    const pos = toLonLat(F.g, jNow) as [number, number], km = F.nowBig[i] * k;
    if (km + 0.2 < Math.min(...out.map((o) => o.km), Infinity) && !out.some((o) => kmBetween(o.at, pos) < 0.25))
      out.push({
        kind: "now",
        name: { en: "Water there now (1 ha or more)", es: "Agua que hay ahora (1 ha o más)" },
        at: pos,
        km,
        dir: bearing(at, pos),
        reliability: { en: "On the latest view, but it isn't there every year: it may dry up. Use it first, then switch.", es: "Está en la última vista, pero no todos los años: puede secarse. Úsela primero y luego cambie." },
        move: move(km),
      });
  }
  out.sort((a, z) => a.km - z.km);
  // the wet months (the wettest third of the year in the monthly record) and the dry ones
  let wet: T | null = null;
  const dry = dryMonths(hist);
  if (hist?.normal) {
    const med = Array.from({ length: 12 }, (_, m) => hist.normal[String(m + 1)]?.medianHa ?? 0);
    const cut = [...med].sort((a, z) => z - a)[3];
    const ms = med.map((v, m) => (v >= cut && v > 0 ? m + 1 : 0)).filter(Boolean);
    if (ms.length) wet = { en: span("en", ms) ?? "", es: span("es", ms) ?? "" };
  }
  return { sources: out.map((o, n) => ({ ...o, n: n + 1 })), wet, dry: dry.length ? { en: span("en", dry) ?? "", es: span("es", dry) ?? "" } : null };
}

/** Water-access context for a saved place, with the same thresholds the activities use. */
export async function placeContext(kind: PlaceKind, at: [number, number]): Promise<PlaceContext | null> {
  const F = await loadFields();
  if (!F) return null;
  const i = toCell(F.g, at);
  if (i < 0) return { status: "good_to_know", lines: [{ en: "This place is outside the area the satellite maps cover.", es: "Este lugar está fuera del área que cubren los mapas del satélite." }], action: { en: "Pick a place inside the refuge area.", es: "Elija un lugar dentro del área del refugio." } };
  const k = cellKm(F.g);
  const now = F.now[i] * k, usual = F.usual[i] * k, persist = F.persist[i] * k;
  const farther = now > 1 && now - usual > 0.3;
  const fmt = (v: number, l: Lang) => (v < 0.05 ? (l === "es" ? "aquí mismo" : "right here") : `${km1(v).replace(".", l === "es" ? "," : ".")} km`);
  const lines: T[] = [
    { en: `Nearest water on the latest view: ${fmt(now, "en")}.`, es: `Agua más cercana en la última vista: ${fmt(now, "es")}.` },
    { en: `Usually at this time of year: ${fmt(usual, "en")}.`, es: `Lo usual en esta época: ${fmt(usual, "es")}.` },
    { en: `Water that lasts most of the year: ${fmt(persist, "en")}.`, es: `Agua que dura casi todo el año: ${fmt(persist, "es")}.` },
  ];
  const roadWet = kind === "road" && now * 1000 < 70;
  // the same rules as the activities: a field more than 1 km from water that lasts through the year (the farm
  // screening), a pasture or anything else that is now farther from water than usual (the cattle screening)
  const fieldFar = kind === "field" && persist > 1;
  const status: RStatus = roadWet || farther || fieldFar ? "check_first" : kind === "home" || kind === "birding" || kind === "fishing" ? "good_to_know" : "looks_okay";
  const action: T =
    kind === "field"
      ? farther || fieldFar
        ? { en: "Water that lasts through the year is far from here: check your well or storage pond before relying on surface water.", es: "El agua que dura todo el año está lejos de aquí: revise su pozo o estanque antes de contar con agua superficial." }
        : { en: "Water access looks usual here.", es: "El acceso al agua se ve normal aquí." }
      : kind === "pasture"
        ? farther
          ? { en: "Check troughs and pumps; cattle may walk further to drink.", es: "Revise bebederos y bombas; el ganado quizá camine más para beber." }
          : { en: "Water looks within its usual reach.", es: "El agua se ve a su distancia normal." }
        : kind === "launch"
          ? { en: "See the boat route before leaving.", es: "Vea la ruta en bote antes de salir." }
          : kind === "road"
            ? roadWet
              ? { en: "Water is close to this crossing on the latest view. Check before driving through.", es: "Hay agua cerca de este paso en la última vista. Revise antes de cruzar." }
              : { en: "No water at this crossing on the latest view.", es: "No hay agua en este paso en la última vista." }
            : kind === "home"
              ? { en: "After a flood, boil or treat well water until it has been tested.", es: "Después de una inundación, hierva o trate el agua del pozo hasta que la analicen." }
              : kind === "fishing"
                ? { en: "Satellite imagery can't show fish; check the rules before you go.", es: "El satélite no muestra los peces; revise las reglas antes de ir." }
                : { en: "Watch from a distance and keep off soft mud.", es: "Observe a distancia y no pise el barro blando." };
  return { status, lines, action };
}
