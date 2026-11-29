// One page per thing people do by the wetland, always in the same order: the answer, where (a map and named places),
// what to do, what to watch for, what's ahead, why we're saying it (the numbers and the date), and a way to note what
// you see. No hectares or model names above the "Why" box.
import { useEffect, useState } from "react";
import type { Lang } from "../i18n";
import { placeContext, type Guide, type GuideId, type GuidePlace, type PlaceContext } from "./guidance";
import { ACT_NAME, Go, useR } from "./ResidentApp";
import { Loading } from "./Today";
import { usePlaces, type PlaceKind, type ReportKind, type SavedPlace } from "./store";
import { BackupWater } from "./backup";
import { Card, evidenceLine, GuideMap, Icon, SectionTitle, StatusPill, Why, statusInk, statusWash, statusWord } from "./ui";

const KIND_FOR: Record<GuideId, PlaceKind> = { farming: "field", boating: "launch", fishing: "fishing", livestock: "pasture", home: "home", tours: "birding" };
const REPORT_FOR: Record<GuideId, ReportKind> = { farming: "water_down", boating: "channel_blocked", fishing: "dead_fish", livestock: "water_down", home: "road_flooded", tours: "wildlife" };
const QUESTION: Record<GuideId, { en: string; es: string }> = {
  farming: { en: "Where should I check my fields?", es: "¿Dónde debo revisar mis campos?" },
  boating: { en: "Can I take my boat out?", es: "¿Puedo salir en bote?" },
  fishing: { en: "Where might it be worth checking?", es: "¿Dónde vale la pena revisar?" },
  livestock: { en: "Is water within reach of my pasture?", es: "¿Hay agua al alcance de mi potrero?" },
  home: { en: "Is my drinking water at risk?", es: "¿Está en riesgo mi agua para tomar?" },
  tours: { en: "Where might birds be feeding?", es: "¿Dónde podrían estar comiendo las aves?" },
};

export default function ActivityPage({ id }: { id: GuideId }) {
  const { lang, b, failed } = useR();
  const es = lang === "es";
  useEffect(() => {
    if (window.location.hash) setTimeout(() => document.getElementById(window.location.hash.slice(1))?.scrollIntoView({ behavior: "smooth", block: "start" }), 120);
  }, [b]);
  if (failed)
    return (
      <Card>
        <StatusPill lang={lang} status="no_recent_data" />
        <p className="mt-3 text-[17px]">{es ? "No hay una vista reciente del satélite. No damos una recomendación sin datos." : "No recent satellite view is available. We don't give a recommendation without data."}</p>
      </Card>
    );
  if (!b) return <Loading lang={lang} />;
  const g = b.guides[id];

  return (
    <article className="mx-auto max-w-[760px]">
      <Go to="/hoy" className="inline-flex min-h-[44px] items-center gap-1.5 text-[16px] font-bold text-muted-foreground hover:text-foreground">
        <Icon name="back" size={18} stroke={2.4} />
        {es ? "Hoy" : "Today"}
      </Go>

      {/* 1. the answer */}
      {/* the answer, in its status colour: the first thing the eye lands on */}
      <header className="mt-3 overflow-hidden rounded-[22px] border-2 bg-panel" style={{ borderColor: statusInk(g.status) }}>
        <div className="px-5 pb-6 pt-5 md:px-8 md:pb-8 md:pt-7">
          <p className="flex items-center gap-2.5 text-[19px] font-bold">
            <Icon name={id} size={30} />
            {ACT_NAME[id][lang]}
          </p>
          <p className="mt-4 text-[17px] text-muted-foreground">{QUESTION[id][lang]}</p>
          <h1 className="mt-1 text-[30px] font-bold leading-[1.12] tracking-[-0.015em] md:text-[40px]">{g.headline[lang]}</h1>
          <p className="mt-4 text-[19px] leading-relaxed">{g.summary[lang]}</p>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-5 py-3 md:px-8" style={{ background: statusWash(g.status), color: statusInk(g.status) }}>
          <span className="text-[18px] font-bold">{statusWord(lang, g.status)}</span>
          <span className="text-[15px] font-bold">{evidenceLine(lang, g.evidence, b.date)}</span>
        </div>
      </header>

      {/* 2. where */}
      {(g.map || g.places.length > 0 || (g.places2?.length ?? 0) > 0) && (
        <section className="mt-10" aria-label={es ? "Dónde" : "Where"}>
          <SectionTitle>{id === "boating" ? (es ? "Su ruta" : "Your route") : (g.placesTitle?.[lang] ?? (es ? "Dónde" : "Where"))}</SectionTitle>
          {g.map && (
            <div className="mt-3">
              <GuideMap lang={lang} spec={g.map} id={id} legend={g.legend} alt={`${ACT_NAME[id][lang]}: ${g.headline[lang]}`} />
            </div>
          )}
          {id === "boating" && g.places.length > 0 && <SectionTitle className="mt-7">{g.placesTitle?.[lang]}</SectionTitle>}
          <PlaceList lang={lang} places={g.places} />
          {g.places2 && g.places2.length > 0 && (
            <>
              <SectionTitle className="mt-7">{g.places2Title?.[lang]}</SectionTitle>
              <PlaceList lang={lang} places={g.places2} />
            </>
          )}
        </section>
      )}

      <MyPlaces lang={lang} kind={KIND_FOR[id]} />

      {/* 3. what to do */}
      <section className="mt-10">
        <SectionTitle>{g.todoTitle?.[lang] ?? (es ? "Qué hacer" : "What to do")}</SectionTitle>
        <Checklist lang={lang} items={g.todo} id={id} />
      </section>

      {g.extra?.map((x) => (
        <section key={x.id} id={x.id} className="mt-10 scroll-mt-24">
          <SectionTitle>{x.title[lang]}</SectionTitle>
          <ul className="mt-3 space-y-2">
            {x.items.map((t) => (
              <li key={t.en} className="flex gap-3 rounded-2xl border border-border bg-panel p-4 text-[17px] leading-snug">
                <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-action" aria-hidden />
                {t[lang]}
              </li>
            ))}
          </ul>
          {x.note && <p className="mt-2 text-[15px] text-muted-foreground">{x.note[lang]}</p>}
        </section>
      ))}

      {(id === "farming" || id === "livestock") && <BackupFor lang={lang} id={id} g={g} />}

      {/* roads live on the home page */}
      {id === "home" && (
        <section id="roads" className="mt-10 scroll-mt-24">
          <SectionTitle>{es ? "Caminos" : "Roads and getting around"}</SectionTitle>
          <Card className="mt-3">
            <StatusPill lang={lang} status={b.roads.status} size="sm" />
            <p className="mt-2 text-[17px] leading-snug">{b.roads.line[lang]}</p>
            <p className="mt-2 text-[16px] font-bold">{es ? "Nunca cruce agua que corre o de profundidad desconocida." : "Never drive through moving or unknown-depth floodwater."}</p>
          </Card>
          {b.roads.map && (
            <div className="mt-3">
              <GuideMap lang={lang} spec={b.roads.map} id="roads" alt={es ? "Tramos de camino con posible agua" : "Road sections with possible water"} />
            </div>
          )}
        </section>
      )}

      {/* 4. what to watch for */}
      <section className="mt-10">
        <SectionTitle>{es ? "Tenga en cuenta" : "What to watch for"}</SectionTitle>
        <div className="mt-3 space-y-2 rounded-2xl border-l-4 border-warn bg-warn-wash p-5">
          {g.watch.map((w, i) => (
            <p key={i} className="text-[17px] leading-snug">
              {w[lang]}
            </p>
          ))}
        </div>
      </section>

      {/* 5. looking ahead */}
      {g.ahead && (
        <section className="mt-10">
          <SectionTitle>{es ? "Lo que viene" : "Looking ahead"}</SectionTitle>
          <p className="mt-3 text-[17px] leading-snug">{g.ahead[lang]}</p>
          <p className="mt-1 text-[15px] text-muted-foreground">{es ? "Con base en temporadas pasadas, no es un pronóstico." : "Based on past seasons, not a forecast."}</p>
        </section>
      )}

      {/* 6. why */}
      <section className="mt-10">
        <Why lang={lang} lines={g.why} sdg={g.sdg} />
      </section>

      {/* 7. report */}
      <section className="mt-6">
        <Card className="flex flex-col gap-3 bg-action-wash sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-[18px] font-bold">{es ? "¿Ve algo distinto?" : "Seeing something different?"}</p>
            <p className="text-[16px] text-muted-foreground">{es ? "Anótelo. El satélite no lo ve todo." : "Write it down. The satellite doesn't see everything."}</p>
          </div>
          <Go to={`/hoy/community?kind=${REPORT_FOR[id]}`} className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-action px-5 text-[17px] font-bold text-white hover:bg-action-deep">
            <Icon name="community" size={20} />
            {es ? "Anotar lo que veo" : "Note what I see"}
          </Go>
        </Card>
      </section>
    </article>
  );
}

/** "Where backup water could come from", for a field or pasture the person picks: their own first, then the flagged ones */
function BackupFor({ lang, id, g }: { lang: Lang; id: GuideId; g: Guide }) {
  const es = lang === "es";
  const [places] = usePlaces();
  const kind: PlaceKind = id === "farming" ? "field" : "pasture";
  const options = [
    ...places.filter((p) => p.kind === kind).map((p) => ({ key: `s-${p.id}`, label: p.name, at: p.at })),
    ...g.places.filter((p) => p.at).map((p) => ({ key: `g-${p.id}`, label: `${p.id}, ${p.name[lang]}`, at: p.at! })),
  ];
  const [sel, setSel] = useState(0);
  if (!options.length) return null;
  const o = options[Math.min(sel, options.length - 1)];
  return (
    <section className="mt-10 rounded-[24px] border border-border bg-background p-4 sm:p-5">
      {options.length > 1 && (
        <div className="mb-4">
          <p className="text-[14px] font-bold text-muted-foreground">{es ? (id === "farming" ? "Elija un campo" : "Elija un potrero") : id === "farming" ? "Choose a field" : "Choose a pasture"}</p>
          <div className="-mx-1 mt-2 flex gap-2 overflow-x-auto px-1 pb-1">
            {options.map((x, k) => (
              <button
                key={x.key}
                onClick={() => setSel(k)}
                aria-pressed={k === sel}
                className={`min-h-[40px] shrink-0 rounded-full border-2 px-3 text-[14px] font-bold ${k === sel ? "border-action bg-action text-white" : "border-border bg-panel"}`}
              >
                {x.label}
              </button>
            ))}
          </div>
        </div>
      )}
      <BackupWater lang={lang} at={o.at} purpose={id === "farming" ? "crops" : "cattle"} label={{ en: o.label, es: o.label }} />
    </section>
  );
}

function PlaceList({ lang, places }: { lang: Lang; places: GuidePlace[] }) {
  if (!places.length) return null;
  return (
    <ul className="mt-3 space-y-3">
      {places.map((p) => (
        <li key={p.id} className="flex gap-4 rounded-2xl border border-border bg-panel p-4">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-[15px] font-bold text-white" style={{ background: p.color }} aria-hidden>
            {p.id.length <= 2 ? p.id : "•"}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="text-[18px] font-bold leading-snug">{p.name[lang]}</span>
              <StatusPill lang={lang} status={p.status} size="sm" />
            </div>
            <p className="mt-1 text-[16px] leading-snug text-muted-foreground">{p.detail[lang]}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

function Checklist({ lang, items, id }: { lang: Lang; items: Guide["todo"]; id: string }) {
  const [done, setDone] = useState<number[]>([]);
  return (
    <ul className="mt-3 space-y-2">
      {items.map((t, i) => {
        const on = done.includes(i);
        return (
          <li key={`${id}-${i}`}>
            <label className="flex min-h-[52px] cursor-pointer items-start gap-3 rounded-2xl border border-border bg-panel p-4">
              <input type="checkbox" checked={on} onChange={() => setDone(on ? done.filter((x) => x !== i) : [...done, i])} className="mt-0.5 h-6 w-6 shrink-0 accent-[#1E5B45]" />
              <span className={`text-[17px] leading-snug ${on ? "text-muted-foreground line-through" : ""}`}>{t[lang]}</span>
            </label>
          </li>
        );
      })}
    </ul>
  );
}

/** the person's saved places of this kind, with their water context */
function MyPlaces({ lang, kind }: { lang: Lang; kind: PlaceKind }) {
  const [places] = usePlaces();
  const es = lang === "es";
  const mine = places.filter((p) => p.kind === kind);
  return (
    <section className="mt-10">
      <SectionTitle>{es ? "Sus lugares" : "Your places"}</SectionTitle>
      {mine.length ? (
        <ul className="mt-3 space-y-3">
          {mine.map((p) => (
            <SavedCard key={p.id} lang={lang} p={p} />
          ))}
        </ul>
      ) : (
        <div className="mt-3 flex flex-col gap-3 rounded-2xl border border-dashed border-border-strong p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[16px] text-muted-foreground">{es ? "Guarde un lugar aproximado para ver cómo está el agua cerca." : "Save an approximate place to see the water near it."}</p>
          <Go to={`/hoy/places?add=${kind}`} className="inline-flex min-h-[44px] items-center gap-2 font-bold text-action">
            <Icon name="plus" size={18} stroke={2.4} />
            {es ? "Agregar un lugar" : "Add a place"}
          </Go>
        </div>
      )}
    </section>
  );
}

export function usePlaceContext(p: SavedPlace) {
  const [ctx, setCtx] = useState<PlaceContext | null>(null);
  useEffect(() => {
    let live = true;
    placeContext(p.kind, p.at).then((c) => live && setCtx(c));
    return () => {
      live = false;
    };
  }, [p.kind, p.at[0], p.at[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  return ctx;
}

function SavedCard({ lang, p }: { lang: Lang; p: SavedPlace }) {
  const ctx = usePlaceContext(p);
  return (
    <li className="rounded-2xl border border-border bg-panel p-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="text-[18px] font-bold">{p.name}</span>
        {ctx && <StatusPill lang={lang} status={ctx.status} size="sm" />}
      </div>
      {ctx && <p className="mt-1 text-[16px] leading-snug">{ctx.action[lang]}</p>}
      {p.note && <p className="mt-1 text-[15px] italic text-muted-foreground">“{p.note}”</p>}
      <Go to={`/hoy/places#${p.id}`} className="mt-1 inline-block text-[15px] font-bold text-action underline-offset-4 hover:underline">
        {lang === "es" ? "Ver el lugar" : "Open place"}
      </Go>
    </li>
  );
}

