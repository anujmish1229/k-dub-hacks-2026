// Plan: "What are you planning today?" and then YOUR PLAN · FARMING: a short numbered list built only from today's
// conditions. The person's own saved places that need a look come first, by name; then the steps today's water calls
// for (a fields step only when fields were flagged, and so on); then the weather when the forecast can be reached,
// labelled as weather; and "What if I wait?" only with a supported reason. Ticks are kept on this phone for this
// satellite view (a new view starts a fresh list), and the plan can be shared as plain text.
import { useEffect, useState } from "react";
import type { Lang } from "../i18n";
import { dayMonth, placeContext, planFor, type GuideId, type PlaceContext, type T } from "./guidance";
import { ACT_NAME, ACT_SLUG, ACT_TASK, Go, useR } from "./ResidentApp";
import { Loading, relevant } from "./Today";
import { loadForecast, maxWind, rainSpell, type Forecast } from "./forecast";
import { usePlaces, usePlans, type PlaceKind, type SavedPlace } from "./store";
import { Icon, StatusPill } from "./ui";

const KIND_FOR: Record<GuideId, PlaceKind[]> = { farming: ["field"], boating: ["launch"], fishing: ["fishing"], livestock: ["pasture"], home: ["home", "road"], tours: ["birding"] };
const HEAD: Record<GuideId, T> = {
  farming: { en: "A few things to check today", es: "Algunas cosas para revisar hoy" },
  boating: { en: "Check before heading out", es: "Revise antes de salir" },
  fishing: { en: "Before you go fishing", es: "Antes de ir a pescar" },
  livestock: { en: "For your cattle today", es: "Para su ganado hoy" },
  home: { en: "For your drinking water today", es: "Para su agua potable hoy" },
  tours: { en: "Before taking visitors out", es: "Antes de salir con visitantes" },
};
type Item = { key: string; title: string; why?: string; tag: string; to?: string };

/** "Check North field's water access" */
function placeTask(lang: Lang, p: SavedPlace): string {
  const es = lang === "es";
  switch (p.kind) {
    case "field":
      return es ? `Revise el acceso al agua de ${p.name}.` : `Check ${p.name}'s water access.`;
    case "pasture":
      return es ? `Revise el agua para ${p.name}.` : `Check the water for ${p.name}.`;
    case "launch":
      return es ? `Revise la ruta desde ${p.name}.` : `Check the route from ${p.name}.`;
    case "road":
      return es ? `Revise ${p.name} antes de cruzar.` : `Check ${p.name} before driving through.`;
    case "home":
      return es ? `Revise alrededor de ${p.name}.` : `Check around ${p.name}.`;
    default:
      return es ? `Revise ${p.name}.` : `Check ${p.name}.`;
  }
}

export default function Plan() {
  const { lang, b, prefs } = useR();
  const es = lang === "es";
  const order = relevant(prefs);
  const fromUrl = new URLSearchParams(window.location.search).get("a") as GuideId | null;
  const [id, setId] = useState<GuideId>(fromUrl && order.includes(fromUrl) ? fromUrl : order[0]);
  const [places] = usePlaces();
  const [plans, setPlans] = usePlans();
  const [ctx, setCtx] = useState<Record<string, PlaceContext | null>>({});
  const [wx, setWx] = useState<Forecast | null | undefined>(undefined);
  const [shared, setShared] = useState<"" | "copied" | "failed">("");
  const mine = places.filter((p) => KIND_FOR[id].includes(p.kind));
  useEffect(() => {
    loadForecast().then(setWx);
  }, []);
  useEffect(() => {
    let live = true;
    Promise.all(mine.map((p) => placeContext(p.kind, p.at))).then((cs) => live && setCtx(Object.fromEntries(mine.map((p, i) => [p.id, cs[i]]))));
    return () => {
      live = false;
    };
  }, [id, places]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!b) return <Loading lang={lang} />;
  const g = b.guides[id];
  const plan = planFor(b, id);
  const pick = (x: GuideId) => {
    setId(x);
    setShared("");
    window.history.replaceState(null, "", `/hoy/plan?a=${x}`);
  };

  // the list: your places first, then today's steps, then the weather
  const items: Item[] = [];
  for (const p of mine) {
    const c = ctx[p.id];
    if (!c || (c.status !== "check_first" && c.status !== "avoid_for_now")) continue;
    items.push({ key: `place-${p.id}`, title: placeTask(lang, p), why: c.action[lang], tag: es ? "Su lugar" : "Your place", to: `/hoy/places#${p.id}` });
  }
  for (const s of plan.sections)
    for (const t of s.items) {
      if (t.en.startsWith("Check the weather")) continue; // the weather step below says it with the forecast
      const backup = t.en.startsWith("Make a backup water plan") || t.en.startsWith("Line up another water");
      items.push({
        key: t.en,
        title: t[lang],
        tag: s.when[lang],
        ...(backup ? { why: es ? "Vea de dónde podría venir: ríos, agua de todo el año, tanques, pozos." : "See where it could come from: rivers, year-round water, tanks, wells.", to: `/hoy/${id === "livestock" ? "livestock" : "farming"}#backup` } : {}),
      });
    }
  if (id !== "home") {
    const spell = wx ? rainSpell(wx) : null;
    const hh = (time: string) => (es ? `${time.slice(11, 13)}:00` : `${Number(time.slice(11, 13)) % 12 || 12} ${Number(time.slice(11, 13)) < 12 ? "AM" : "PM"}`);
    items.push({
      key: "weather",
      title: id === "boating" ? (es ? "Revise el tiempo y el viento." : "Check the weather and wind.") : es ? "Revise el tiempo antes de salir." : "Check the weather before you go out.",
      why: wx
        ? `${spell ? (es ? `Probable lluvia de ${hh(spell.from)} a ${hh(spell.to)} (hasta ${spell.max} %).` : `Rain likely from ${hh(spell.from)} to ${hh(spell.to)} (up to ${spell.max}%).`) : es ? "Poca probabilidad de lluvia en las próximas 24 horas." : "Little chance of rain in the next 24 hours."} ${es ? `Viento de hasta ${Math.round(maxWind(wx))} km/h.` : `Wind up to ${Math.round(maxWind(wx))} km/h.`}`
        : wx === null
          ? es
            ? "El pronóstico no está disponible ahora: consulte al IMN."
            : "The forecast isn't available right now: check the IMN."
          : undefined,
      tag: es ? "Pronóstico del tiempo · Open-Meteo" : "Weather forecast · Open-Meteo",
    });
  }

  // ticks, kept for this satellite view
  const ticks = plans[id]?.pass === b.pass.id ? plans[id].done : [];
  const toggle = (k: string) => setPlans((all) => ({ ...all, [id]: { pass: b.pass.id, done: ticks.includes(k) ? ticks.filter((x) => x !== k) : [...ticks, k] } }));

  const share = async () => {
    const text = [
      `${es ? "Mi plan" : "My plan"} · ${ACT_NAME[id][lang]} · Caño Negro`,
      `${HEAD[id][lang]} (${es ? "vista del satélite del" : "satellite view of"} ${dayMonth(lang, b.date)})`,
      ...items.map((it, i) => `${i + 1}. ${it.title}${it.why ? ` ${it.why}` : ""}`),
      `${window.location.origin}/hoy/plan?a=${id}`,
    ].join("\n");
    try {
      if (navigator.share) await navigator.share({ title: "Town Lens", text });
      else {
        await navigator.clipboard.writeText(text);
        setShared("copied");
      }
    } catch {
      setShared((v) => (v === "copied" ? v : "failed"));
    }
  };

  return (
    <div className="mx-auto max-w-[760px]">
      <h1 className="text-[30px] font-bold leading-tight md:text-[38px]">{es ? "¿Qué va a hacer hoy?" : "What are you planning today?"}</h1>
      <div className="-mx-4 mt-4 flex gap-2 overflow-x-auto px-4 pb-2 md:mx-0 md:flex-wrap md:px-0">
        {order.map((x) => (
          <button
            key={x}
            onClick={() => pick(x)}
            aria-pressed={id === x}
            className={`inline-flex min-h-[48px] shrink-0 items-center gap-2 rounded-full border-2 px-4 text-[16px] font-bold ${id === x ? "border-action bg-action text-white" : "border-border bg-panel"}`}
          >
            <Icon name={x} size={22} />
            {ACT_TASK[x][lang]}
          </button>
        ))}
      </div>

      <section className="mt-6 overflow-hidden rounded-[24px] border border-border bg-panel" aria-labelledby="plan-h">
        <div className="border-b border-border bg-action-wash px-5 py-4 sm:px-6">
          <p className="text-[13px] font-bold uppercase tracking-[0.1em] text-action">
            {es ? "Su plan" : "Your plan"} · {ACT_NAME[id][lang]}
          </p>
          <h2 id="plan-h" className="mt-1 text-[24px] font-bold leading-tight">
            {HEAD[id][lang]}
          </h2>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
            <StatusPill lang={lang} status={g.status} size="sm" />
            <span className="text-[15px] text-muted-foreground">{g.headline[lang]}</span>
          </div>
        </div>

        <ol className="divide-y divide-border">
          {items.map((it, i) => {
            const on = ticks.includes(it.key);
            return (
              <li key={it.key} className="flex gap-3 px-5 py-4 sm:px-6">
                <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-[15px] font-bold ${on ? "bg-action text-white" : "bg-secondary text-foreground"}`} aria-hidden>
                  {on ? "✓" : i + 1}
                </span>
                <label className="min-w-0 flex-1 cursor-pointer">
                  <span className="flex items-start gap-3">
                    <span className="min-w-0 flex-1">
                      <span className={`block text-[17px] font-bold leading-snug ${on ? "text-muted-foreground line-through" : ""}`}>{it.title}</span>
                      {it.why && <span className="mt-0.5 block text-[16px] leading-snug text-muted-foreground">{it.why}</span>}
                      <span className="mt-1 block text-[12px] font-bold uppercase tracking-[0.08em] text-water-ink">{it.tag}</span>
                    </span>
                    <input type="checkbox" checked={on} onChange={() => toggle(it.key)} className="mt-1 h-6 w-6 shrink-0 accent-[#0E5A6A]" aria-label={it.title} />
                  </span>
                </label>
                {it.to && (
                  <Go to={it.to} className="self-start pt-1 text-action" label={es ? "Ver el lugar" : "Open place"}>
                    <Icon name="chevron" size={18} stroke={2.4} />
                  </Go>
                )}
              </li>
            );
          })}
        </ol>

        {plan.wait && (
          <div className="mx-5 mb-4 rounded-xl border-l-4 border-water bg-water-wash p-4 sm:mx-6">
            <p className="text-[15px] font-bold text-water-ink">{es ? "¿Y si espero?" : "What if I wait?"}</p>
            <p className="mt-1 text-[17px] leading-snug">{plan.wait[lang]}</p>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 border-t border-border px-5 py-4 sm:px-6">
          <Go to={`/hoy/${ACT_SLUG[id]}`} className="inline-flex min-h-[48px] items-center gap-2 rounded-full bg-action px-5 text-[17px] font-bold text-white hover:bg-action-deep">
            {id === "boating" ? (es ? "Ver la ruta" : "View route") : es ? "Ver el mapa y los detalles" : "See the map and details"}
          </Go>
          <button onClick={share} className="inline-flex min-h-[48px] items-center gap-2 rounded-full border border-border-strong px-5 text-[17px] font-bold hover:bg-secondary">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M12 3v12M7 8l5-5 5 5M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5" />
            </svg>
            {es ? "Compartir el plan" : "Share this plan"}
          </button>
          {shared && (
            <span className="text-[15px] text-muted-foreground" role="status">
              {shared === "copied" ? (es ? "Copiado: péguelo en un mensaje." : "Copied: paste it into a message.") : es ? "No se pudo compartir." : "Couldn't share it."}
            </span>
          )}
        </div>
      </section>
      <p className="mt-3 text-[14px] text-muted-foreground">
        {es
          ? `Las marcas se guardan en este teléfono hasta la próxima vista del satélite. Vista actual: ${dayMonth(lang, b.date)}.`
          : `Ticks are kept on this phone until the next satellite view. Current view: ${dayMonth(lang, b.date)}.`}
      </p>
    </div>
  );
}
