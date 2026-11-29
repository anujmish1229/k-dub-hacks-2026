// Plan your day: what people do here (boats, fishing, birds, cattle, roads; crawfish at the Atchafalaya), how each
// goes on this pass, and when the usual way doesn't work, alternatives drawn on the map.
import { useEffect, useMemo, useState } from "react";
import { Beef, Bird, Car, Fish, Sailboat, Shrimp, X } from "lucide-react";
import { loadGrids, type Grids } from "../lib/area";
import { activityImage, findActivities, type Activities, type Activity, type ActivityId, type Status } from "../lib/activities";
import { hatchStyle } from "../lib/palette";
import { fmtDate, type Lang } from "../i18n";
import type { Pass } from "../data";
import { loadRivers } from "./Panels";
import { ForResidents } from "./ForResidents";

export type ActivitiesLayer = { image: string | null; lines: GeoJSON.FeatureCollection } | null;

const ICON: Record<ActivityId, typeof Fish> = { boat: Sailboat, fish: Fish, birds: Bird, cattle: Beef, roads: Car, crawfish: Shrimp };
const STATUS: Record<Status, { color: string; es: string; en: string }> = {
  good: { color: "#1E5B45", es: "Bien", en: "Fine" },
  harder: { color: "#B7791F", es: "Más difícil", en: "Harder than usual" },
  blocked: { color: "#C0392B", es: "Bloqueado", en: "Blocked" },
  none: { color: "#66706A", es: "Nada que mostrar", en: "Nothing to show" },
};
const NAME: Record<ActivityId, { es: string; en: string }> = {
  boat: { es: "Viajes en bote", en: "Boat trips" },
  fish: { es: "Pesca", en: "Fishing" },
  birds: { es: "Aves", en: "Birdwatching" },
  cattle: { es: "Agua para el ganado", en: "Water for cattle" },
  roads: { es: "Caminos", en: "Roads" },
  crawfish: { es: "Cangrejo de río", en: "Crawfishing" },
};

export function ActivitiesPanel({ lang, pass, onLayer, onClose }: { lang: Lang; pass: Pass; onLayer: (l: ActivitiesLayer) => void; onClose?: () => void }) {
  const es = lang === "es";
  const L = (o: { es: string; en: string }) => (es ? o.es : o.en);
  const [data, setData] = useState<{ g: Grids; a: Activities } | null | "none">(null);
  const [sel, setSel] = useState<ActivityId | null>("boat");
  useEffect(() => {
    let live = true;
    setData(null);
    Promise.all([loadGrids(), loadRivers()]).then(async ([g, rivers]) => {
      const a = await findActivities(pass, g, rivers, lang);
      if (live) setData(a ? { g, a } : "none");
    });
    return () => {
      live = false;
    };
  }, [pass, lang]);

  const list = useMemo(() => (data && data !== "none" ? data.a.list : []), [data]);
  const picked = useMemo(() => list.find((a) => a.id === sel) ?? list[0] ?? null, [list, sel]);
  useEffect(() => {
    if (!data || data === "none" || !picked) return onLayer(null);
    // frame the picked activity: its lines, points and spots
    const pts: [number, number][] = [];
    for (const f of picked.features) {
      if (f.geometry.type === "Point") pts.push(f.geometry.coordinates as [number, number]);
      if (f.geometry.type === "LineString") pts.push(...(f.geometry.coordinates as [number, number][]));
    }
    for (const s of picked.spots) pts.push([s.box[0], s.box[1]], [s.box[2], s.box[3]]);
    const focus: GeoJSON.Feature[] = [];
    if (pts.length) {
      const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
      focus.push(
        { type: "Feature", properties: { kind: "focus" }, geometry: { type: "Point", coordinates: [Math.min(...xs), Math.min(...ys)] } },
        { type: "Feature", properties: { kind: "focus" }, geometry: { type: "Point", coordinates: [Math.max(...xs), Math.max(...ys)] } },
      );
    }
    onLayer({ image: activityImage(data.g, picked), lines: { type: "FeatureCollection", features: [...picked.features, ...focus] } });
  }, [data, picked]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => onLayer(null), []); // eslint-disable-line react-hooks/exhaustive-deps

  const legend = (a: Activity) =>
    a.id === "boat" ? (
      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[12.5px] text-muted-foreground">
        <span className="flex items-center gap-1.5"><span className="h-[3px] w-5 bg-[#1F5A99]" />{es ? "agua abierta" : "open water"}</span>
        <span className="flex items-center gap-1.5"><span className="h-0 w-5 border-t-[3px] border-dashed border-[#1F5A99]" />{es ? "incierto (canal angosto o plantas)" : "uncertain (narrow channel or plants)"}</span>
        <span className="flex items-center gap-1.5"><span className="h-0 w-5 border-t-[3px] border-dashed border-[#B4532A]" />{es ? "seco" : "dry"}</span>
        <span className="flex items-center gap-1.5"><span className="h-0 w-5 border-t-2 border-dashed border-foreground" />{es ? "a pie desde el camino" : "on foot from the road"}</span>
      </div>
    ) : a.id === "cattle" ? (
      <div className="mt-2 flex flex-wrap gap-x-3 text-[12.5px] text-muted-foreground">
        <span className="flex items-center gap-1.5"><span className="h-0 w-5 border-t-[3px] border-dashed border-[#1F5A99]" />{es ? "al agua más cercana hoy" : "to the nearest water today"}</span>
      </div>
    ) : a.id === "roads" && a.features.length ? (
      <div className="mt-2 flex items-center gap-1.5 text-[12.5px] text-muted-foreground"><span className="h-0 w-5 border-t-[3px] border-dashed border-[#B4532A]" />{es ? "camino bajo agua" : "road under water"}</div>
    ) : null;

  return (
    <section className={onClose ? "w-[400px] border border-border bg-panel" : ""} aria-label={es ? "Planear el día" : "Plan your day"}>
      <div className="flex items-baseline justify-between px-5 pt-4">
        <h2 className="text-[24px] italic">{es ? "Planear el día" : "Plan your day"}</h2>
        {onClose && (
          <button onClick={onClose} className="p-0.5 text-faint hover:text-foreground" aria-label={es ? "Cerrar" : "Close"}>
            <X className="size-4" strokeWidth={1.5} />
          </button>
        )}
      </div>
      <p className="px-5 pb-3 pt-1 text-[15px] leading-snug text-muted-foreground">
        {es
          ? `Lo que la gente hace aquí, según la pasada del ${fmtDate(lang, pass.date)}: qué funciona, y alternativas en el mapa cuando lo usual no.`
          : `What people do here, on the ${fmtDate(lang, pass.date)} pass: what works, and alternatives on the map when the usual way doesn't.`}
      </p>
      {data === null && <p className="border-t border-border px-5 py-3 text-[15px] italic text-muted-foreground">{es ? "Revisando…" : "Checking…"}</p>}
      {data === "none" && <p className="border-t border-border px-5 py-3 text-[15px] italic text-muted-foreground">{es ? "Esta pasada no tiene mapa de radar." : "This pass has no radar map."}</p>}
      <ul>
        {list.map((a) => {
          const Icon = ICON[a.id];
          const on = picked?.id === a.id;
          const st = STATUS[a.status];
          return (
            <li key={a.id} className="border-t border-border">
              <button onClick={() => setSel(a.id)} className={`flex w-full items-center gap-3 px-5 py-2.5 text-left transition-colors ${on ? "bg-panel-2" : "hover:bg-panel-2"}`} aria-expanded={on}>
                <Icon className="size-[18px] shrink-0 text-muted-foreground" strokeWidth={1.6} aria-hidden />
                <span className="flex-1 text-[16.5px]">{L(NAME[a.id])}</span>
                <span className="flex items-center gap-1.5 text-[13px]" style={{ color: st.color }}>
                  <span className="size-2 rounded-full" style={{ background: st.color }} aria-hidden />
                  {L(st)}
                </span>
              </button>
              {on && (
                <div className="px-5 pb-3">
                  <p className="text-[15.5px] leading-snug">{L(a.headline)}</p>
                  {legend(a)}
                  {a.spots.length > 0 && (
                    <ul className="mt-2 space-y-1.5">
                      {a.spots.map((s) => (
                        <li key={s.id} className="flex gap-2.5 text-[14.5px] leading-snug">
                          <span className="mt-1 size-3 shrink-0" style={hatchStyle(s.color)} aria-hidden />
                          <span className="flex-1">
                            <span className="font-mono text-[12px]" style={{ color: s.color }}>
                              {s.id}
                            </span>{" "}
                            {L(s.note)}
                            {s.reach && <span className="text-muted-foreground"> {L(s.reach)}</span>}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                  {a.instead.length > 0 && (
                    <ForResidents lang={lang} className="mt-2.5">
                      {a.instead.map((x, k) => (
                        <span key={k} className="block [&+&]:mt-1">
                          {L(x)}
                        </span>
                      ))}
                    </ForResidents>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <p className="border-t border-border px-5 py-3 text-[13.5px] italic leading-snug text-faint">
        {es
          ? "Del radar de esta pasada, ríos y caminos de OpenStreetMap y el registro 1984-2021. El radar no mide la profundidad: «pasable» no quiere decir «hondo». Revise con un guía o con la comunidad antes de salir."
          : "From this pass's radar, OpenStreetMap rivers and roads, and the 1984-2021 record. Radar can't measure depth: \"passable\" doesn't mean \"deep\". Check with a guide or the community before going out."}
      </p>
    </section>
  );
}
