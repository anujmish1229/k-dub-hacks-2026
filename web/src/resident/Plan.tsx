// Plan: "I'm planning to…" and a short list for it, built only from what today's conditions call for (a fields list
// shows up only when fields were flagged, a "wait" line only when there's a supported reason).
import { useState } from "react";
import { planFor, type GuideId } from "./guidance";
import { ACT_SLUG, ACT_TASK, Go, useR } from "./ResidentApp";
import { Loading, relevant } from "./Today";
import { Card, Icon, StatusPill } from "./ui";

export default function Plan() {
  const { lang, b, prefs } = useR();
  const es = lang === "es";
  const order = relevant(prefs);
  const fromUrl = new URLSearchParams(window.location.search).get("a") as GuideId | null;
  const [id, setId] = useState<GuideId>(fromUrl && order.includes(fromUrl) ? fromUrl : order[0]);
  if (!b) return <Loading lang={lang} />;
  const plan = planFor(b, id);
  const g = b.guides[id];
  const pick = (x: GuideId) => {
    setId(x);
    window.history.replaceState(null, "", `/hoy/plan?a=${x}`);
  };
  return (
    <div className="mx-auto max-w-[760px]">
      <h1 className="text-[30px] font-bold leading-tight md:text-[38px]">{es ? "Planear" : "Plan"}</h1>
      <p className="mt-2 text-[17px] text-muted-foreground">{es ? "Elija lo que va a hacer y le damos una lista corta para hoy." : "Pick what you're planning and get a short list for it."}</p>

      <p className="mt-6 text-[16px] font-bold">{es ? "Estoy planeando…" : "I'm planning to…"}</p>
      <div className="-mx-4 mt-2 flex gap-2 overflow-x-auto px-4 pb-2 md:mx-0 md:flex-wrap md:px-0">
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

      <Card className="mt-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-[22px] font-bold leading-snug">{g.headline[lang]}</h2>
          <StatusPill lang={lang} status={g.status} size="sm" />
        </div>
        {plan.sections.map((s) => (
          <div key={s.when.en} className="mt-6">
            <p className="text-[15px] font-bold uppercase tracking-[0.08em] text-muted-foreground">{s.when[lang]}</p>
            <ul className="mt-2 space-y-2">
              {s.items.map((t) => (
                <li key={t.en}>
                  <label className="flex min-h-[48px] cursor-pointer items-start gap-3 rounded-xl bg-panel-2 p-3">
                    <input type="checkbox" className="mt-0.5 h-6 w-6 shrink-0 accent-[#1E5B45]" />
                    <span className="text-[17px] leading-snug">{t[lang]}</span>
                  </label>
                </li>
              ))}
            </ul>
          </div>
        ))}
        {plan.wait && (
          <div className="mt-6 rounded-xl border-l-4 border-water bg-water-wash p-4">
            <p className="text-[15px] font-bold text-water-ink">{es ? "¿Y si espero?" : "What if I wait?"}</p>
            <p className="mt-1 text-[17px] leading-snug">{plan.wait[lang]}</p>
          </div>
        )}
        <Go to={`/hoy/${ACT_SLUG[id]}`} className="mt-6 inline-flex min-h-[48px] items-center gap-2 rounded-full border border-border-strong px-5 text-[17px] font-bold hover:bg-secondary">
          {es ? "Ver el mapa y los detalles" : "See the map and details"}
          <Icon name="chevron" size={16} stroke={2.4} />
        </Go>
      </Card>
    </div>
  );
}
