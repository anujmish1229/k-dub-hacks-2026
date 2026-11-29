// Today, laid out like a weather app: the wetland right now (a hero with the real lagoon, its condition, the trend and
// the date of the observation), three quick-glance tiles, a short briefing for the person's day with at most three
// things to check, the Water Outlook (now and the next months from past seasons, not a forecast), "What are you
// doing today?", how the water has changed (every real satellite view), the map of their places, and local updates
// labelled by source. A visitor who skipped the welcome still gets the general overview.
import { useEffect, useState } from "react";
import type { Lang } from "../i18n";
import type { Briefing, Guide, GuideId, RStatus, T } from "./guidance";
import { dayMonth, VILLAGE } from "./guidance";
import { ACT_NAME, ACT_SLUG, ACT_TASK, Go, GUIDE_OF, ORDER, useR } from "./ResidentApp";
import { readLastSeen, usePlaces, useReports, writeLastSeen, type Prefs } from "./store";
import { Hero, OutlookTimeline, QuickTiles, TrendChart, WeatherCard } from "./weather";
import { YourWetland } from "./sdg";
import { Card, Icon, PLACE_ICON, SectionTitle, SiteMap, StatusPill } from "./ui";

const RANK: Record<RStatus, number> = { avoid_for_now: 0, check_first: 1, no_recent_data: 2, good_to_know: 3, looks_okay: 4 };
const VIEW: Record<GuideId, T> = {
  farming: { en: "View field guidance", es: "Ver la guía para campos" },
  boating: { en: "View boat conditions", es: "Ver cómo está la ruta" },
  fishing: { en: "View fishing areas", es: "Ver lugares de pesca" },
  livestock: { en: "View pastures", es: "Ver potreros" },
  home: { en: "View home guidance", es: "Ver la guía para la casa" },
  tours: { en: "View feeding areas", es: "Ver lugares de aves" },
};

/** the activities this person picked, else all of them */
export function relevant(prefs: Prefs): GuideId[] {
  const mine = prefs.activities.map((a) => GUIDE_OF[a]).filter(Boolean) as GuideId[];
  return mine.length ? [...mine, ...ORDER.filter((g) => !mine.includes(g))] : ORDER;
}
const picked = (prefs: Prefs) => prefs.activities.map((a) => GUIDE_OF[a]).filter(Boolean) as GuideId[];

function greeting(lang: Lang) {
  const h = new Date().getHours();
  if (lang === "es") return h < 12 ? "Buenos días, Caño Negro." : h < 19 ? "Buenas tardes, Caño Negro." : "Buenas noches, Caño Negro.";
  return h < 12 ? "Good morning, Caño Negro." : h < 18 ? "Good afternoon, Caño Negro." : "Good evening, Caño Negro.";
}

/** the summary under the greeting: the water, then what it means for this person's activities */
/** what today means for this person's activities, in a sentence or two */
function dayTips(b: Briefing, prefs: Prefs): T {
  const mine = picked(prefs);
  const look = mine.length ? mine : ORDER;
  const flagged = look.filter((g) => b.guides[g].status === "check_first" || b.guides[g].status === "avoid_for_now");
  const TIP: Partial<Record<GuideId, T>> = {
    boating: { en: "If you're taking a boat out, check your route first.", es: "Si va a salir en bote, revise su ruta primero." },
    farming: { en: "Farmers may want to check water access around their fields.", es: "Quienes tienen cultivos quizá quieran revisar el acceso al agua de sus campos." },
    livestock: { en: "Some pastures are farther from water than usual.", es: "Algunos potreros quedaron más lejos del agua de lo normal." },
    home: { en: "Keep an eye on water around your home.", es: "Esté atento al agua cerca de su casa." },
  };
  const tips = flagged.map((g) => TIP[g]).filter(Boolean).slice(0, 2) as T[];
  return tips.length ? { en: tips.map((t) => t.en).join(" "), es: tips.map((t) => t.es).join(" ") } : { en: "No new concern detected for your activities today.", es: "Hoy no se detectó nada nuevo que preocupe para sus actividades." };
}

export default function Today() {
  const { lang, b, failed, prefs } = useR();
  const es = lang === "es";
  if (failed)
    return (
      <Card className="mt-4">
        <h1 className="text-[26px] font-bold">{es ? "No hay datos recientes" : "No recent update available"}</h1>
        <p className="mt-2 text-[17px] text-muted-foreground">
          {es ? "No pudimos leer la última vista del satélite. Revise su conexión e intente de nuevo." : "We couldn't read the latest satellite view. Check your connection and try again."}
        </p>
      </Card>
    );
  if (!b) return <Loading lang={lang} />;

  const order = relevant(prefs);
  const mine = picked(prefs);
  const look = mine.length ? mine : ORDER;
  const notices: { g: Guide | null; status: RStatus; text: T; icon: string; name: T; to: string; link: T }[] = [];
  for (const id of [...look].sort((a, z) => RANK[b.guides[a].status] - RANK[b.guides[z].status])) {
    const g = b.guides[id];
    if (g.status !== "check_first" && g.status !== "avoid_for_now") continue;
    notices.push({ g, status: g.status, text: g.notice, icon: id, name: ACT_NAME[id], to: `/hoy/${ACT_SLUG[id]}`, link: VIEW[id] });
  }
  notices.splice(2);
  notices.push({ g: null, status: b.roads.status, text: b.roads.line, icon: "road", name: { en: "Roads", es: "Caminos" }, to: "/hoy/home-water#roads", link: { en: "View roads", es: "Ver caminos" } });

  const focus: GuideId = mine[0] ?? "boating";
  const listen = `${b.conditionWord[lang]}. ${b.waterLine[lang]} ${dayTips(b, prefs)[lang]} ${notices.map((n) => `${n.name[lang]}: ${n.text[lang]}`).join(" ")}`;

  return (
    <div className="space-y-9 md:space-y-12">
      <div className="space-y-3 md:space-y-4">
        <Hero b={b} lang={lang}>
          {!b.fresh && <StatusPill lang={lang} status="no_recent_data" size="sm" />}
          <Listen lang={lang} text={listen} />
        </Hero>
        <QuickTiles b={b} lang={lang} focus={focus} />
        <Go to="/hoy/check" className="group flex items-center gap-4 rounded-2xl border border-action/30 bg-action-wash p-4 transition-colors hover:border-action">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-action text-white transition-transform group-hover:scale-105">
            <Icon name="camera" size={24} stroke={2.1} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[17px] font-bold">{es ? "¿Está en el lugar? Revíselo con una foto" : "At the spot? Check it with a photo"}</span>
            <span className="block text-[15px] leading-snug text-muted-foreground">
              {es ? "Compare lo que ve con lo que vio el satélite y reciba un plan." : "Compare what you see with what the satellite saw, and get a plan."}
            </span>
          </span>
          <Icon name="chevron" size={18} className="text-action" />
        </Go>
      </div>

      <section aria-labelledby="hello">
        <h2 id="hello" className="text-[24px] font-bold leading-tight md:text-[28px]">
          {greeting(lang)}
        </h2>
        <p className="mt-2 max-w-[60ch] text-[18px] leading-relaxed">{dayTips(b, prefs)[lang]}</p>
        <ul className="mt-4 grid gap-3 md:grid-cols-3">
          {notices.map((n) => (
            <li key={n.icon} className="flex flex-col rounded-2xl border border-border bg-panel p-4">
              <div className="flex items-center gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-secondary text-foreground">
                  <Icon name={n.icon} size={22} />
                </span>
                <span className="text-[18px] font-bold">{n.name[lang]}</span>
              </div>
              <span className="mt-3">
                <StatusPill lang={lang} status={n.status} size="sm" />
              </span>
              <p className="mt-2 flex-1 text-[16px] leading-snug">{n.text[lang]}</p>
              <Go to={n.to} className="mt-2 inline-flex min-h-[40px] items-center gap-1 text-[16px] font-bold text-action underline-offset-4 hover:underline">
                {n.link[lang]}
                <Icon name="chevron" size={14} stroke={2.6} />
              </Go>
            </li>
          ))}
        </ul>
      </section>

      <WeatherCard lang={lang} />

      <OutlookTimeline b={b} lang={lang} focus={look} />

      <section aria-labelledby="doing">
        <h2 id="doing" className="text-[24px] font-bold md:text-[28px]">
          {es ? "¿Qué va a hacer hoy?" : "What are you doing today?"}
        </h2>
        <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4">
          {order.map((id) => {
            const g = b.guides[id];
            const mineTile = mine.includes(id);
            return (
              <Go
                key={id}
                to={`/hoy/plan?a=${id}`}
                className={`group flex min-h-[148px] flex-col justify-between rounded-2xl border-2 p-4 transition-colors md:min-h-[164px] md:p-5 ${mineTile ? "border-action/35 bg-panel" : "border-border bg-panel"} hover:border-action`}
              >
                <span className="flex items-start justify-between gap-2">
                  <span className="grid h-12 w-12 place-items-center rounded-2xl bg-action-wash text-action">
                    <Icon name={id} size={30} />
                  </span>
                  <Icon name="chevron" size={18} className="mt-1 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                </span>
                <span>
                  <span className="block text-[18px] font-bold leading-snug md:text-[20px]">{ACT_TASK[id][lang]}</span>
                  <span className="mt-2 block">
                    <StatusPill lang={lang} status={g.status} size="sm" />
                  </span>
                </span>
              </Go>
            );
          })}
        </div>
      </section>

      <div className="grid gap-9 lg:grid-cols-[1.35fr_1fr] lg:gap-10">
        <TrendChart b={b} lang={lang} />
        <MapPreview />
      </div>

      <YourWetland b={b} lang={lang} />

      <LocalUpdates b={b} lang={lang} />
    </div>
  );
}

function MapPreview() {
  const { lang, b } = useR();
  const [places] = usePlaces();
  const es = lang === "es";
  if (!b) return null;
  return (
    <section aria-labelledby="places-prev" className="min-w-0 lg:pt-2">
      <SectionTitle>
        <span id="places-prev">{places.length ? (es ? "Sus lugares" : "Your places") : es ? "El humedal hoy" : "The wetland today"}</span>
      </SectionTitle>
      <SiteMap
        lang={lang}
        className="mt-3"
        base={b.baseMap}
        alt={es ? "Mapa del humedal con el agua de la última vista del satélite" : "Map of the wetland with water from the latest satellite view"}
        markers={[
          { id: "village", at: VILLAGE, label: "Caño Negro", tone: "village" },
          ...places.slice(0, 6).map((p) => ({ id: p.id, at: p.at, label: p.name, icon: PLACE_ICON[p.kind] })),
        ]}
      />
      <p className="mt-2 flex items-center gap-2 text-[15px] text-muted-foreground">
        <span className="inline-block h-3 w-3 rounded-sm bg-[#4a90d9]" aria-hidden />
        {es ? "Agua en la última vista del satélite" : "Water in the latest satellite view"}
      </p>
      <Go to="/hoy/places" className="mt-3 inline-flex min-h-[48px] items-center gap-2 rounded-full border border-border-strong bg-panel px-5 text-[17px] font-bold hover:bg-secondary">
        <Icon name="places" size={20} />
        {places.length ? (es ? "Ver mis lugares" : "See my places") : es ? "Explorar lugares" : "Explore local places"}
      </Go>
    </section>
  );
}

function LocalUpdates({ b, lang }: { b: Briefing; lang: Lang }) {
  const es = lang === "es";
  const [reports] = useReports();
  const last = reports[0];
  // what this person saw last time, read once before this visit is recorded
  const [seen] = useState(readLastSeen);
  useEffect(() => writeLastSeen(b.pass.id), [b.pass.id]);
  const visit: T | null = !seen
    ? null
    : seen.passId !== b.pass.id
      ? {
          en: `There's a new satellite view since your last visit (${dayMonth("en", b.date)}).${b.trend ? ` ${b.trend.dir === "falling" ? "Water has decreased" : b.trend.dir === "rising" ? "Water has increased" : "Water is about the same"} since the previous view on ${dayMonth("en", b.trend.since)}.` : ""}`,
          es: `Hay una vista nueva del satélite desde su última visita (${dayMonth("es", b.date)}).${b.trend ? ` ${b.trend.dir === "falling" ? "El agua bajó" : b.trend.dir === "rising" ? "El agua subió" : "El agua está casi igual"} desde la vista anterior del ${dayMonth("es", b.trend.since)}.` : ""}`,
        }
      : { en: "Nothing new has been observed since your last visit.", es: "No hay nada nuevo observado desde su última visita." };
  return (
    <section aria-labelledby="notices">
      <h2 id="notices" className="text-[24px] font-bold md:text-[28px]">
        {es ? "Novedades locales" : "Local updates"}
      </h2>
      <ul className="mt-4 grid gap-3 md:grid-cols-2">
        {visit && (
          <li className="rounded-2xl border border-water-line bg-water-wash p-4 md:col-span-2">
            <span className="text-[14px] font-bold uppercase tracking-[0.06em] text-water-ink">{es ? "Desde su última visita" : "Since your last visit"}</span>
            <p className="mt-1 text-[17px] leading-snug">{visit[lang]}</p>
          </li>
        )}
        {b.notices.map((n, i) => (
          <li key={i} className="rounded-2xl border border-border bg-panel p-4">
            <span className="text-[14px] font-bold uppercase tracking-[0.06em] text-water-ink">{es ? "Aviso de datos de Town Lens" : "Town Lens data notice"}</span>
            <p className="mt-1 text-[16px] leading-snug">{n[lang]}</p>
          </li>
        ))}
        {last && (
          <li className="rounded-2xl border border-dashed border-border-strong bg-panel p-4">
            <span className="text-[14px] font-bold uppercase tracking-[0.06em] text-[#8A5A12]">{es ? "Su nota · sin revisar" : "Your note · not yet checked"}</span>
            <p className="mt-1 line-clamp-2 text-[16px] leading-snug">{last.text || (es ? "(sin texto)" : "(no text)")}</p>
            <Go to="/hoy/community" className="mt-1 inline-block text-[15px] font-bold text-action underline-offset-4 hover:underline">
              {es ? "Ver mis notas" : "See my notes"}
            </Go>
          </li>
        )}
        <li className="flex flex-col rounded-2xl border border-border bg-panel p-4">
          <span className="text-[14px] font-bold uppercase tracking-[0.06em] text-muted-foreground">{es ? "Comunidad" : "Community"}</span>
          <p className="mt-1 flex-1 text-[16px] leading-snug">{es ? "¿Vio algo que el satélite no muestra? Anótelo: queda en este teléfono." : "Seen something the satellite doesn't show? Note it: it stays on this phone."}</p>
          <Go to="/hoy/community" className="mt-1 inline-block text-[15px] font-bold text-action underline-offset-4 hover:underline">
            {es ? "Cuéntenos lo que ve" : "Tell us what you see"}
          </Go>
        </li>
        <li className="rounded-2xl bg-secondary p-4">
          <span className="text-[14px] font-bold uppercase tracking-[0.06em] text-muted-foreground">{es ? "Avisos oficiales" : "Official notices"}</span>
          <p className="mt-1 text-[16px] leading-snug">
            {es
              ? "Todavía no hay avisos oficiales conectados. Para reglas del refugio, consulte a SINAC. En una emergencia, llame al 911."
              : "No official notices are connected yet. For refuge rules, ask SINAC. In an emergency, call 911."}
          </p>
        </li>
      </ul>
    </section>
  );
}

function Listen({ lang, text }: { lang: Lang; text: string }) {
  const es = lang === "es";
  const [on, setOn] = useState(false);
  useEffect(() => () => window.speechSynthesis?.cancel(), []);
  if (!("speechSynthesis" in window)) return null;
  const toggle = () => {
    if (on) {
      window.speechSynthesis.cancel();
      setOn(false);
      return;
    }
    const u = new SpeechSynthesisUtterance(text);
    u.lang = es ? "es-CR" : "en-US";
    u.rate = 0.95;
    u.onend = () => setOn(false);
    window.speechSynthesis.speak(u);
    setOn(true);
  };
  return (
    <button onClick={toggle} className="inline-flex min-h-[40px] items-center gap-2 rounded-full bg-white px-4 text-[15px] font-bold text-[#0F3F4B] hover:bg-white/90" aria-pressed={on}>
      <Icon name={on ? "stop" : "listen"} size={18} />
      {on ? (es ? "Detener" : "Stop") : es ? "Escuchar" : "Listen"}
    </button>
  );
}

export function Loading({ lang }: { lang: Lang }) {
  return (
    <div className="space-y-4" aria-busy="true">
      <div className="h-10 w-2/3 animate-pulse rounded-xl bg-secondary" />
      <div className="h-6 w-full animate-pulse rounded-xl bg-secondary" />
      <div className="h-6 w-4/5 animate-pulse rounded-xl bg-secondary" />
      <p className="pt-2 text-[16px] text-muted-foreground">{lang === "es" ? "Leyendo la última vista del satélite…" : "Reading the latest satellite view…"}</p>
    </div>
  );
}
