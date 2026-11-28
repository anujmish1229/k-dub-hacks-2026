import { X } from "lucide-react";
import type { CanalResult, FlowResult } from "../lib/sim";
import type { Lang } from "../i18n";

export type SimMode = "flow" | "canal";

type Props = {
  lang: Lang;
  mode: SimMode;
  setMode: (m: SimMode) => void;
  flow: FlowResult | null;
  canal: CanalResult | null;
  canalDrawing: boolean;
  onDrawCanal: () => void;
  depth: number;
  setDepth: (n: number) => void;
  reach: number;
  setReach: (n: number) => void;
  busy: boolean;
  onClear: () => void;
  onClose?: () => void;
  /** the legal note under the canal tool; the default is Costa Rica's wetland law */
  legalNote?: string;
  /** the data credit at the bottom */
  sourceNote?: string;
};

const dec = (lang: Lang, n: number, d = 1) => n.toLocaleString(lang === "es" ? "es-CR" : "en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
const int = (lang: Lang, n: number) => n.toLocaleString(lang === "es" ? "es-CR" : "en-US");

function Range({ label, value, display, min, max, step, onChange }: { label: string; value: number; display: string; min: number; max: number; step: number; onChange: (n: number) => void }) {
  return (
    <label className="block py-1.5">
      <span className="flex items-baseline justify-between text-[15.5px]">
        <span className="italic text-muted-foreground">{label}</span>
        <span className="font-mono text-[12.5px] tnum">{display}</span>
      </span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="tl-range mt-1 w-full" />
    </label>
  );
}

/** Method / reliability / check, the grammar of the I to VII steps. */
function Method({ lang, method, reliability, check }: { lang: Lang; method: string; reliability: string; check: string }) {
  const es = lang === "es";
  return (
    <dl className="grid grid-cols-[92px_1fr] gap-x-3 gap-y-1.5 border-t border-border px-5 py-3 text-[14.5px] leading-snug">
      <dt className="italic text-muted-foreground">{es ? "Método" : "Method"}</dt>
      <dd>{method}</dd>
      <dt className="italic text-muted-foreground">{es ? "Fiabilidad" : "Reliability"}</dt>
      <dd>{reliability}</dd>
      <dt className="italic text-muted-foreground">{es ? "Comprobar" : "Check"}</dt>
      <dd>{check}</dd>
    </dl>
  );
}

/** Ground height along the route, water marked where it is there most years (solid) or some years (dots). */
function RouteProfile({ lang, flow }: { lang: Lang; flow: FlowResult }) {
  const W = 336, H = 84;
  const ms = flow.profile.map((p) => p.m);
  const lo = Math.floor(Math.min(...ms) - 0.5);
  const hi = Math.ceil(Math.max(...ms) + 0.5);
  const x = (k: number) => (flow.km ? (k / flow.km) * W : 0);
  const y = (m: number) => H - ((m - lo) / (hi - lo || 1)) * H;
  const land = `M0,${H} ` + flow.profile.map((p) => `L${x(p.km).toFixed(1)},${y(p.m).toFixed(1)}`).join(" ") + ` L${W},${H} Z`;
  return (
    <figure className="px-5 pb-1 pt-2">
      <svg viewBox={`0 0 ${W} ${H + 14}`} className="w-full" role="img" aria-label={lang === "es" ? "Perfil del terreno a lo largo de la ruta" : "Ground profile along the route"}>
        <path d={land} fill="#1c1c1c" stroke="#a3a09a" strokeWidth="1" />
        {flow.profile.map((p, i) =>
          p.occ > 0 ? (
            <rect key={i} x={x(p.km) - 1} y={y(p.m) - (p.occ >= 50 ? 3 : 2)} width={2} height={p.occ >= 50 ? 3 : 2} fill={p.occ >= 50 ? "#2f8ad6" : "#7fb0ff"} opacity={p.occ >= 50 ? 1 : 0.7} />
          ) : null,
        )}
        <text x="0" y={H + 12} className="fill-[#8a8781] font-mono text-[10px]">0 km</text>
        <text x={W} y={H + 12} textAnchor="end" className="fill-[#8a8781] font-mono text-[10px]">
          {dec(lang, flow.km)} km
        </text>
        <text x={W} y="9" textAnchor="end" className="fill-[#8a8781] font-mono text-[10px]">
          {hi} m
        </text>
        <text x={W} y={H - 3} textAnchor="end" className="fill-[#8a8781] font-mono text-[10px]">
          {lo} m
        </text>
      </svg>
    </figure>
  );
}

export function SimPanel(p: Props) {
  const { lang } = p;
  const es = lang === "es";
  const tabs: { id: SimMode; label: string }[] = [
    { id: "flow", label: es ? "¿A dónde va el agua?" : "Where does water go?" },
    { id: "canal", label: es ? "¿Y si se cava un canal?" : "What if a canal is dug?" },
  ];

  const eventText = (k: FlowResult["events"][number]["kind"], m: number) =>
    ({
      start: es ? `Punto de partida, ${dec(lang, m)} m` : `Start, ${dec(lang, m)} m`,
      floodplain: es ? "Entra en tierra que se inunda algunos años" : "Enters land that floods in some years",
      rise: es ? "Cruza una subida (camino, dique o ruido del modelo)" : "Crosses a rise (road, bank or model noise)",
      water: es ? `Llega a agua que está casi todos los años, ${dec(lang, m)} m` : `Reaches water that is there most years, ${dec(lang, m)} m`,
      edge: es ? "Sale del área analizada" : "Leaves the analysed area",
    })[k];

  return (
    <section className={p.onClose ? "w-full border border-border bg-panel lg:w-[380px]" : ""} aria-label={es ? "Simular" : "Simulate"}>
      <div className="flex items-baseline justify-between px-5 pt-4">
        <h2 className="text-[24px] italic">{es ? "Simular" : "Simulate"}</h2>
        {p.onClose && (
          <button onClick={p.onClose} className="p-0.5 text-faint hover:text-foreground" aria-label={es ? "Cerrar" : "Close"}>
            <X className="size-4" strokeWidth={1.5} />
          </button>
        )}
      </div>
      <div role="radiogroup" aria-label={es ? "Simulación" : "Simulation"} className="mx-5 mt-3 grid grid-cols-2 border border-border">
        {tabs.map((t) => (
          <button
            key={t.id}
            role="radio"
            aria-checked={p.mode === t.id}
            onClick={() => p.setMode(t.id)}
            className={`px-2 py-1.5 text-[15px] leading-tight transition-colors ${p.mode === t.id ? "bg-foreground text-black" : "text-muted-foreground hover:text-foreground"}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {p.mode === "flow" && (
        <>
          {!p.flow ? (
            <p className="px-5 pb-4 pt-3 text-[17px] leading-snug">
              {p.busy ? (es ? "Calculando la ruta…" : "Tracing the route…") : es ? "Haga clic en cualquier punto del mapa para ver la ruta que con más probabilidad sigue su agua." : "Click any spot on the map to see the route its water most likely takes."}
            </p>
          ) : (
            <>
              <div className="px-5 pt-3">
                <div className="flex items-baseline gap-2">
                  <span className="text-[52px] leading-[0.9] tracking-[-0.02em] text-water-ink lnum">{p.flow.reached === "already" ? "0" : dec(lang, p.flow.km)}</span>
                  <span className="text-[22px] italic text-water-ink">km</span>
                </div>
                <p className="mt-1 text-[16px] text-muted-foreground">
                  {p.flow.reached === "already"
                    ? es ? "Este punto ya está en agua que está casi todos los años." : "This spot is already in water that is there most years."
                    : p.flow.reached === "edge"
                      ? es ? "hasta salir del área analizada" : "until it leaves the analysed area"
                      : es ? "hasta el agua que está casi todos los años" : "to water that is there most years"}
                </p>
              </div>
              {p.flow.reached !== "already" && (
                <>
                  <ol className="mt-3 border-t border-border px-5 py-2">
                    {p.flow.events.map((e, i) => (
                      <li key={i} className="grid grid-cols-[46px_1fr] gap-x-2 py-0.5 text-[15px] leading-snug">
                        <span className="pt-px font-mono text-[12.5px] text-faint tnum">{dec(lang, e.km)}</span>
                        <span>{eventText(e.kind, e.m)}</span>
                      </li>
                    ))}
                  </ol>
                  <RouteProfile lang={lang} flow={p.flow} />
                  <div className="border-t border-border px-5 py-2 text-[15px]">
                    <div className="flex justify-between">
                      <span className="italic text-muted-foreground">{es ? "Desnivel" : "Drop"}</span>
                      <span className="font-mono text-[13px] tnum">{dec(lang, p.flow.dropM)} m</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="italic text-muted-foreground">{es ? "Subidas cruzadas" : "Rises crossed"}</span>
                      <span className="font-mono text-[13px] tnum">{dec(lang, p.flow.climbM)} m</span>
                    </div>
                  </div>
                </>
              )}
              <p className="px-5 pb-3 pt-1 text-[14px] italic text-faint">{es ? "Haga clic en otro punto para trazar otra ruta." : "Click another spot to trace another route."}</p>
            </>
          )}
          <Method
            lang={lang}
            method={es ? "Ruta de menor esfuerzo sobre la altura del suelo: bajar es fácil y cada metro de subida cuesta como 1 km de recorrido." : "Least-effort route over ground height: going downhill is easy, and each metre of climb costs as much as 1 km of travel."}
            reliability={es ? "La altura del suelo tiene 1 a 2 m de error bajo el bosque; las subidas cortas pueden ser ruido. No incluye alcantarillas ni canales pequeños." : "Ground height is off by 1 to 2 m under forest, so short rises can be noise. Culverts and small ditches are not in the data."}
            check={es ? "La ruta debería seguir un caño o tierra baja visible en la foto." : "The route should follow a channel or low ground you can see in the photo."}
          />
        </>
      )}

      {p.mode === "canal" && (
        <>
          {!p.canal ? (
            <p className="px-5 pt-3 text-[17px] leading-snug">
              {p.canalDrawing
                ? es ? "Mantenga presionado y arrastre sobre el mapa para trazar el canal, luego suelte." : "Press and drag on the map to trace the canal, then let go."
                : es ? "Trace un canal para ver qué parte del humedal podría drenar hacia él." : "Draw a canal to see which part of the wetland could drain into it."}
            </p>
          ) : (
            <div className="px-5 pt-3">
              <div className="flex items-baseline gap-2">
                <span className="text-[52px] leading-[0.9] tracking-[-0.02em] text-dry lnum">{int(lang, p.canal.atRiskHa)}</span>
                <span className="text-[22px] italic text-dry">ha</span>
              </div>
              <p className="mt-1 text-[16px] text-muted-foreground">{es ? "de humedal podrían drenar hacia este canal" : "of wetland could drain into this canal"}</p>
              <div className="mt-3 border-t border-border py-2 text-[15px]">
                {[
                  [es ? "Se inunda casi siempre" : "Floods almost every year", `${int(lang, p.canal.mostlyWetHa)} ha`],
                  [es ? "Se inunda algunos años" : "Floods in some years", `${int(lang, p.canal.seasonalHa)} ha`],
                  [es ? "Largo del canal" : "Canal length", `${dec(lang, p.canal.lengthKm, 2)} km`],
                  [es ? "Fondo del canal" : "Canal bed", `${dec(lang, p.canal.bedM)} m`],
                ].map(([k, v]) => (
                  <div key={k} className="flex justify-between py-px">
                    <span className="italic text-muted-foreground">{k}</span>
                    <span className="font-mono text-[13px] tnum">{v}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
          <div className="px-5 pt-1">
            <Range label={es ? "Profundidad del canal" : "Canal depth"} value={p.depth} display={`${dec(lang, p.depth)} m`} min={0.5} max={3} step={0.5} onChange={p.setDepth} />
            <Range label={es ? "Alcance del drenaje" : "How far it drains"} value={p.reach} display={`${int(lang, p.reach)} m`} min={100} max={1000} step={50} onChange={p.setReach} />
          </div>
          <p className="mx-5 mt-2 border-l-2 border-dry pl-3 text-[14.5px] leading-snug">
            {p.legalNote ??
              (es
                ? "En Costa Rica está prohibido drenar o rellenar un humedal (Ley Orgánica del Ambiente 7554, art. 45). Esto muestra lo que está en juego; no es un plan."
                : "In Costa Rica, draining or filling a wetland is prohibited (Organic Environmental Law 7554, art. 45). This shows what is at stake; it is not a plan.")}
          </p>
          <div className="flex flex-wrap gap-2 px-5 pb-4 pt-3">
            {!p.canalDrawing && (
              <button onClick={p.onDrawCanal} className="bg-foreground px-4 py-2 text-[16px] text-black hover:bg-white">
                {p.canal ? (es ? "Trazar otro canal" : "Draw another canal") : es ? "Trazar un canal" : "Draw a canal"}
              </button>
            )}
          </div>
          <Method
            lang={lang}
            method={es ? "Humedal por encima del fondo del canal y conectado a él, dentro del alcance. Supone que el extremo más bajo desagua al río o a la laguna." : "Wetland above the canal bed and connected to it, within the reach. Assumes the canal's lowest end empties into the river or the lagoon."}
            reliability={es ? "Es un máximo: el suelo, la lluvia y los caños cambian cuánto drena de verdad." : "An upper bound: soil, rain and channels change how much really drains."}
            check={es ? "Compárelo con las zonas de posible drenaje y con lo que se ve en campo." : "Compare it with the possible drainage areas and with what you see on the ground."}
          />
        </>
      )}

      {(p.flow || p.canal) && (
        <div className="border-t border-border px-5 py-2.5">
          <button onClick={p.onClear} className="text-[15px] text-muted-foreground underline underline-offset-4 hover:text-foreground">
            {es ? "Borrar simulación" : "Clear simulation"}
          </button>
        </div>
      )}
      <p className="border-t border-border px-5 py-2.5 font-mono text-[11px] text-faint">{p.sourceNote ?? "Copernicus DEM, JRC 1984-2021"}</p>
    </section>
  );
}
