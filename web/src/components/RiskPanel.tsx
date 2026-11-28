// "At risk": the places that stand out on this pass (lib/risk.ts) and what could be done about each one.
// Losing its water (ochre), farmland that needs water (green), homes at risk for drinking water (red / amber).
import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { X } from "lucide-react";
import { loadGrids, type Grids } from "../lib/area";
import { fixFeatures } from "../lib/fix";
import { fillRing, findHotspots, hotspotFeatures, hotspotImage, type Hotspot, type Hotspots } from "../lib/risk";
import { project, type TroubleZone } from "../lib/future";
import { hatchStyle, ZONE_COLORS } from "../lib/palette";
import { meansComingUp, meansRisk } from "../lib/meaning";
import { ForResidents } from "./ForResidents";
import { DEFAULT_CONDITIONS, DEFAULT_HORIZON } from "./FuturePanel";
import { site } from "../lib/site";
import { fmtDate, type Lang } from "../i18n";
import type { Pass } from "../data";
import { FixPlanView, loadRivers } from "./Panels";

const DIR_ES: Record<string, string> = { north: "norte", "north-east": "noreste", east: "este", "south-east": "sureste", south: "sur", "south-west": "suroeste", west: "oeste", "north-west": "noroeste" };

export type RiskLayer = { image: string; lines: GeoJSON.FeatureCollection } | null;

export function RiskPanel({
  lang,
  pass,
  onLayer,
  onClose,
  onFuture,
}: {
  lang: Lang;
  pass: Pass;
  /** what the map should draw: the zones as an image, the picked solution and the risky homes as features */
  onLayer: (l: RiskLayer) => void;
  onClose?: () => void;
  /** open the future on one of the zones expected to dry out (or on the whole projection) */
  onFuture?: (zone: string | null) => void;
}) {
  const es = lang === "es";
  const [data, setData] = useState<{ g: Grids; hs: Hotspots } | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  // coming up: the future panel's opening projection (whole site, 12 months, usual conditions), so ids match
  const [ahead, setAhead] = useState<{ zones: TroubleZone[]; months: string[] } | null>(null);
  useEffect(() => {
    let live = true;
    setData(null);
    setSel(null);
    Promise.all([loadGrids(), loadRivers()]).then(async ([g, rivers]) => {
      const hs = await findHotspots(pass, g, rivers);
      if (live) setData({ g, hs });
      if (onFuture) {
        const pr = await project(g, site.slug, fillRing(g, g.refuge), DEFAULT_HORIZON, DEFAULT_CONDITIONS, true);
        if (live && pr) setAhead({ zones: pr.trouble, months: pr.months.map((m) => m.month) });
      }
    });
    return () => {
      live = false;
    };
  }, [pass.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const all: Hotspot[] = useMemo(() => (data ? [...data.hs.drying, ...data.hs.farms, ...data.hs.homes] : []), [data]);
  const picked = all.find((h) => h.id === sel) ?? null;
  useEffect(() => {
    if (!data) return onLayer(null);
    const lines = hotspotFeatures(data.hs, picked, (pl) => fixFeatures(pl, lang), lang);
    // what's coming, on the same map: the zones expected to dry out, labelled (hidden while a solution is shown)
    if (!picked && ahead)
      lines.features.push(
        ...ahead.zones.map((z): GeoJSON.Feature => {
          const m = ahead.months[z.firstK] ?? ahead.months[0];
          const lbl = new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1, 15).toLocaleDateString(es ? "es-CR" : "en-US", { month: "short", year: "numeric" });
          return { type: "Feature", properties: { kind: "label", tone: z.color, step: null, label: es ? `${z.id} · podría secarse en ${lbl}` : `${z.id} · could dry by ${lbl}` }, geometry: { type: "Point", coordinates: z.at } };
        }),
      );
    onLayer({ image: hotspotImage(data.g, data.hs, sel), lines });
  }, [data, sel, lang, ahead]); // eslint-disable-line react-hooks/exhaustive-deps

  const n0 = (v: number) => Math.round(v).toLocaleString(es ? "es-CR" : "en-US");
  const n1 = (v: number) => v.toLocaleString(es ? "es-CR" : "en-US", { maximumFractionDigits: 1 });
  const monthsText = (months: string[]) =>
    months.map((m) => new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1, 15).toLocaleDateString(es ? "es-CR" : "en-US", { month: "short", year: "numeric" })).join(es ? " y " : " and ");

  const Item = ({ h, swatch, swatchStyle, color, title, sub }: { h: Hotspot; swatch: string; swatchStyle?: CSSProperties; color?: string; title: string; sub: string }) => {
    const on = sel === h.id;
    return (
      <li className="border-b border-border">
        <button onClick={() => setSel(on ? null : h.id)} className={`w-full px-5 py-2.5 text-left transition-colors ${on ? "bg-panel-2" : "hover:bg-panel-2"}`}>
          <div className="flex items-baseline gap-2.5">
            <span className={`size-3 shrink-0 self-center ${swatch}`} style={swatchStyle} aria-hidden />
            <span className="flex-1 text-[16px]">{title}</span>
            <span className={`font-mono text-[12px] ${color ? "" : "text-faint"}`} style={color ? { color } : undefined}>{h.id}</span>
          </div>
          <div className="mt-0.5 pl-[22px] text-[14.5px] leading-snug text-muted-foreground">{sub}</div>
          {!on && <div className="mt-0.5 pl-[22px] text-[14px] italic text-muted-foreground underline underline-offset-4">{es ? "Ver la solución" : "See the solution"}</div>}
        </button>
        {on && <div className="pb-1">{detail(h)}</div>}
      </li>
    );
  };

  const Fix = ({ title, best, children }: { title: string; best?: boolean; children: ReactNode }) => (
    <div className="mt-2.5 px-5">
      <div className="flex items-baseline gap-2">
        <span className="text-[16px]">{title}</span>
        {best && <span className="border border-border-strong px-1.5 py-px text-[12px] italic text-muted-foreground">{es ? "recomendado" : "recommended"}</span>}
      </div>
      <p className="mt-0.5 text-[15px] leading-snug text-muted-foreground">{children}</p>
    </div>
  );

  const detail = (h: Hotspot): ReactNode => {
    if (h.kind === "drying") return h.plan ? <FixPlanView lang={lang} plan={h.plan} /> : null;
    if (h.kind === "farm") {
      const c = h.canal;
      const src = c?.sourceName ?? (es ? "agua permanente" : "year-round water");
      return (
        <div className="pb-2">
          <div className="px-5 text-[13px] font-mono uppercase text-faint">{es ? "Cómo darle agua" : "How it could get water"}</div>
          {c ? (
            <Fix best title={es ? `Canal por gravedad desde ${src}` : `Gravity canal from the ${src}`}>
              {es
                ? `${src}, a ${n1(c.km)} km al ${DIR_ES[c.bearing] ?? c.bearing}, está ${n1(c.headM)} m más alto que estos campos: un canal por la línea azul, de hasta ${n1(c.maxCutM)} m de profundidad, llevaría el agua por gravedad, sin bombas.`
                : `The ${src}, ${n1(c.km)} km to the ${c.bearing}, sits ${n1(c.headM)} m above these fields: a canal along the blue line, at most ${n1(c.maxCutM)} m deep, would carry water here by gravity, with no pumps.`}
            </Fix>
          ) : (
            <Fix best title={es ? "Un estanque que guarde la lluvia" : "A pond that stores the rain"}>
              {es
                ? "Ningún río fuera del área protegida está lo bastante alto a menos de 6 km para traer agua por gravedad. Un estanque en el punto más bajo del bloque (punto azul) guarda el agua de la época lluviosa para la seca."
                : "No river outside the protected area sits high enough within 6 km to bring water by gravity. A pond at the block's lowest point (blue dot) stores wet-season water for the dry season."}
            </Fix>
          )}
          <Fix title={es ? "Y gastar menos" : "And use less"}>
            {es ? "El riego por goteo usa cerca de la mitad del agua que el riego por inundación." : "Drip irrigation uses about half the water of flood irrigation."}
          </Fix>
          <p className="mt-2.5 px-5 text-[13.5px] italic leading-snug text-faint">
            {es
              ? `Nunca se planea tomar agua del humedal protegido${site.country === "Costa Rica" ? " (Ley 7554, art. 45)" : ""}. El agua tomada río arriba es agua que el humedal no recibe: solo con concesión y dejando el caudal ecológico del río.`
              : `Water is never planned to come from the protected wetland${site.country === "Costa Rica" ? " (Law 7554, art. 45)" : ""}. Water taken upstream is water the wetland doesn't get: only under a concession, leaving the river its environmental flow.`}
          </p>
        </div>
      );
    }
    const why = [
      h.homes.some((x) => x.flood) && (es ? "en zona que se inunda" : "in a flood zone"),
      h.homes.some((x) => x.lowLying) && (es ? "en terreno bajo" : "on low ground"),
      h.homes.some((x) => (x.farmSharePct ?? 0) >= 5) && (es ? "junto a cultivos" : "next to farms"),
    ].filter(Boolean) as string[];
    return (
      <div className="pb-2">
        {why.length > 0 && <p className="px-5 text-[15px] leading-snug">{(es ? "Por qué: " : "Why: ") + why.join(", ")}.</p>}
        <div className="mt-2 px-5 text-[13px] font-mono uppercase text-faint">{es ? "Qué se puede hacer" : "What could be done"}</div>
        {h.well ? (
          <Fix best title={es ? "Un pozo en un lugar más seguro" : "A well somewhere safer"}>
            {es
              ? `A ${n0(h.well.km * 1000)} m (punto blanco), el suelo está ${n1(h.well.higherM)} m más alto, nunca se inundó entre 1984 y 2021 y está lejos de cultivos.`
              : `${n0(h.well.km * 1000)} m away (white dot) the ground is ${n1(h.well.higherM)} m higher, never flooded between 1984 and 2021, and away from crops.`}
          </Fix>
        ) : (
          <Fix best title={es ? "Proteger los pozos que hay" : "Protect the wells there are"}>
            {es ? "No hay terreno más alto y seco a menos de 700 m." : "There is no higher, dry ground within 700 m."}
          </Fix>
        )}
        <Fix title={es ? "Mientras tanto" : "Meanwhile"}>
          {es
            ? "Sellar y elevar las bocas de pozo sobre el nivel de las crecidas, y analizar nitratos y plaguicidas después de cada inundación."
            : "Seal and raise wellheads above flood level, and test for nitrates and pesticides after every flood."}
        </Fix>
      </div>
    );
  };

  const hs = data?.hs;
  const section = (title: string, swatch: string | ReactNode, count: number, children: ReactNode, empty: string, means?: string) => (
    <div className="border-t border-border">
      <div className="flex items-center gap-2.5 px-5 pb-1 pt-3">
        {typeof swatch === "string" ? <span className={`size-3 ${swatch}`} aria-hidden /> : swatch}
        <h3 className="flex-1 text-[17px] italic">{title}</h3>
        <span className="font-mono text-[12.5px] text-faint">{count}</span>
      </div>
      {count > 0 && means && (
        <ForResidents lang={lang} className="mx-5 mb-2">
          {means}
        </ForResidents>
      )}
      {count ? <ul className="border-t border-border">{children}</ul> : <p className="px-5 pb-3 text-[14.5px] italic text-muted-foreground">{empty}</p>}
    </div>
  );
  const farmHatch = "bg-[repeating-linear-gradient(45deg,#9fc26b_0_2px,transparent_2px_4px)]";

  return (
    <section className={onClose ? "w-[400px] border border-border bg-panel" : ""} aria-label={es ? "En riesgo" : "At risk"}>
      <div className="flex items-baseline justify-between px-5 pt-4">
        <h2 className="text-[24px] italic">{es ? "En riesgo" : "At risk"}</h2>
        {onClose && (
          <button onClick={onClose} className="p-0.5 text-faint hover:text-foreground" aria-label={es ? "Cerrar" : "Close"}>
            <X className="size-4" strokeWidth={1.5} />
          </button>
        )}
      </div>
      <p className="px-5 pb-3 pt-1 text-[15px] leading-snug text-muted-foreground">
        {es
          ? `Lugares que se están quedando sin agua y lugares que la necesitan, en la pasada del ${fmtDate(lang, pass.date)}. Toque uno para ver una solución.`
          : `Places losing their water, and places that need it, on the ${fmtDate(lang, pass.date)} pass. Pick one to see a solution.`}
        {onFuture && ahead && ahead.zones.length > 0 && (
          <>
            {" "}
            <button onClick={() => document.getElementById("risk-coming-up")?.scrollIntoView({ behavior: "smooth", block: "start" })} className="italic text-[#d29a4e] underline underline-offset-4">
              {es ? `${ahead.zones.length} lugares más podrían secarse pronto.` : `${ahead.zones.length} more could dry out soon.`}
            </button>
          </>
        )}
      </p>
      {!hs ? (
        <p className="border-t border-border px-5 py-3 text-[15px] italic text-muted-foreground">{es ? "Buscando…" : "Looking…"}</p>
      ) : (
        <>
          {section(
            es ? "Se están quedando sin agua" : "Losing their water",
            // one colour per place, as on the map
            <span className="flex gap-px" aria-hidden>
              {ZONE_COLORS.slice(0, Math.max(1, hs.drying.length)).map((c) => (
                <span key={c} className="h-3 w-1.5" style={{ background: c }} />
              ))}
            </span>,
            hs.drying.length,
            hs.drying.map((z) => (
              <Item
                key={z.id}
                h={z}
                swatch=""
                swatchStyle={hatchStyle(z.color)}
                color={z.color}
                title={`${n0(z.ha)} ha`}
                sub={
                  "months" in hs.normal
                    ? es
                      ? `Con agua en ${monthsText(hs.normal.months)}; seca en esta pasada y en la del ${fmtDate(lang, hs.prevDate!)}.`
                      : `Wet in ${monthsText(hs.normal.months)}; dry on this pass and the ${fmtDate(lang, hs.prevDate!)} one.`
                    : es
                      ? `Casi siempre con agua (1984 a 2021); seca en esta pasada y en la del ${fmtDate(lang, hs.prevDate!)}.`
                      : `Wet most years (1984 to 2021); dry on this pass and the ${fmtDate(lang, hs.prevDate!)} one.`
                }
              />
            )),
            hs.prevDate
              ? es
                ? "Ninguna zona de 10 ha o más se secó en las dos últimas pasadas."
                : "No area of 10 ha or more has dried out over the last two passes."
              : es
                ? "Hace falta una pasada anterior en la misma órbita."
                : "Needs an earlier pass on the same track.",
            meansRisk(lang, "drying"),
          )}
          {data && data.g.coverW === data.g.w &&
            section(
              es ? "Cultivos que necesitan agua" : "Farmland that needs water",
              farmHatch,
              hs.farms.length,
              hs.farms.map((f) => (
                <Item
                  key={f.id}
                  h={f}
                  swatch={farmHatch}
                  color="#9fc26b"
                  title={es ? `${n0(f.ha)} ha de cultivos` : `${n0(f.ha)} ha of crops`}
                  sub={es ? `A ${n1(f.km)} km del agua permanente más cercana (un río, o agua casi todos los años).` : `${n1(f.km)} km from the nearest year-round water (a river, or water most years).`}
                />
              )),
              es ? "Ningún bloque de cultivos de 10 ha o más está a más de 1 km del agua." : "No crop block of 10 ha or more is more than 1 km from water.",
              meansRisk(lang, "farm"),
            )}
          {hs.homes.length > 0 &&
            section(
              es ? "Casas en riesgo por el agua potable" : "Homes at risk for drinking water",
              "rounded-full bg-[#ef5a5f]",
              hs.homes.length,
              hs.homes.map((g) => {
                const names = [...new Set(g.homes.map((x) => x.name).filter(Boolean))] as string[];
                const others = g.homes.length - g.homes.filter((x) => x.name).length;
                const label = names.length ? names.join(", ") + (others ? (es ? ` y ${others} casa${others > 1 ? "s" : ""}` : ` and ${others} home${others > 1 ? "s" : ""}`) : "") : es ? `${g.homes.length} casa${g.homes.length > 1 ? "s" : ""}` : `${g.homes.length} home${g.homes.length > 1 ? "s" : ""}`;
                return (
                  <Item
                    key={g.id}
                    h={g}
                    swatch={g.worst === "high" ? "rounded-full bg-[#ef5a5f]" : "rounded-full bg-[#f5a524]"}
                    title={label}
                    sub={g.worst === "high" ? (es ? "Riesgo alto" : "High risk") : es ? "Riesgo medio" : "Medium risk"}
                  />
                );
              }),
              "",
              meansRisk(lang, "homes"),
            )}
          {onFuture && (
            <div id="risk-coming-up" className="scroll-mt-2 border-t border-border">
              <div className="flex items-center gap-2.5 px-5 pb-1 pt-3">
                <span className="size-3 border border-dashed border-[#d29a4e]" aria-hidden />
                <h3 className="flex-1 text-[17px] italic">{es ? "Lo que viene (proyección)" : "Coming up (projection)"}</h3>
                <span className="font-mono text-[12.5px] text-faint">{ahead ? ahead.zones.length : "…"}</span>
              </div>
              <p className="px-5 pb-2 text-[14px] leading-snug text-muted-foreground">
                {es ? "Zonas que suelen tener agua y podrían secarse en los próximos 12 meses en un año normal. Actuar antes evita el problema. Punteado: aún no se ve; cada una guarda su color en El futuro." : "Places normally wet that could dry out in the next 12 months in a usual year. Acting before the dry months prevents it. Dashed: not seen yet; each keeps its colour in The future."}
              </p>
              {ahead && ahead.zones.length > 0 && (
                <ForResidents lang={lang} className="mx-5 mb-2">
                  {meansComingUp(lang, ahead.months[Math.min(...ahead.zones.map((z) => z.firstK))] ?? null)}
                </ForResidents>
              )}
              {ahead && ahead.zones.length > 0 ? (
                <ul className="border-t border-border">
                  {ahead.zones.map((z) => (
                    <li key={z.id} className="border-b border-border">
                      <button onClick={() => onFuture(z.id)} className="w-full px-5 py-2.5 text-left hover:bg-panel-2">
                        <div className="flex items-baseline gap-2.5">
                          {/* dashed: projected, not seen yet; the colour is the zone's in The future */}
                          <span className="size-3 shrink-0 self-center border-[1.5px] border-dashed" style={{ borderColor: z.color }} aria-hidden />
                          <span className="flex-1 text-[16px]">
                            {n0(z.ha)} ha{" "}
                            {(() => {
                              const m = ahead.months[z.firstK] ?? ahead.months[0];
                              const lbl = new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1, 15).toLocaleDateString(es ? "es-CR" : "en-US", { month: "long", year: "numeric" });
                              return es ? `secas para ${lbl}` : `dry by ${lbl}`;
                            })()}
                          </span>
                          <span className="font-mono text-[12px]" style={{ color: z.color }}>{z.id}</span>
                        </div>
                        <div className="mt-0.5 pl-[22px] text-[14px] italic text-muted-foreground underline underline-offset-4">{es ? "Ver lo que podría pasar" : "Play what could happen"}</div>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : ahead ? (
                <p className="px-5 pb-3 text-[14.5px] italic text-muted-foreground">{es ? "Nada que se seque en un año normal." : "Nothing expected to dry out in a usual year."}</p>
              ) : null}
              <div className="px-5 py-2.5">
                <button onClick={() => onFuture(null)} className="text-[14.5px] italic text-muted-foreground underline underline-offset-4 hover:text-foreground">
                  {es ? "Abrir el futuro con otras condiciones" : "Open the future with other conditions"}
                </button>
              </div>
            </div>
          )}
          <p className="border-t border-border px-5 py-3 text-[13.5px] italic leading-snug text-faint">
            {es
              ? "Primera mirada con los datos del sitio (radar NISAR, mapas OPERA, cobertura ESA, altura del suelo, ríos de OSM). Cualquier obra necesita una visita, un estudio técnico y un permiso."
              : "A first look from the site's own data (NISAR radar, OPERA maps, ESA land cover, ground height, OSM rivers). Any work needs a site visit, a technical study and a permit."}
          </p>
        </>
      )}
    </section>
  );
}
