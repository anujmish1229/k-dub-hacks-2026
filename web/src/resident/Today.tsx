// Today: a local daily briefing. A greeting and two or three sentences about the lagoon, at most three things to
// know (only the ones the data supports), "What are you doing today?" as large tiles, a map of the village and the
// person's places, the next months from past seasons (not a forecast), and the notices, labelled by where they come
// from. A visitor who skipped the welcome still gets the general overview.
import { useEffect, useState } from "react";
import type { Lang } from "../i18n";
import type { Briefing, Guide, GuideId, RStatus, T } from "./guidance";
import { dayMonth, VILLAGE } from "./guidance";
import { ACT_NAME, ACT_SLUG, ACT_TASK, Go, GUIDE_OF, ORDER, useR } from "./ResidentApp";
import { usePlaces, useReports, type Prefs } from "./store";
import { Card, Icon, PLACE_ICON, SectionTitle, SiteMap, StatusPill, todayWord } from "./ui";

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
function summary(b: Briefing, prefs: Prefs): T {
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
  const end: T = tips.length ? { en: tips.map((t) => t.en).join(" "), es: tips.map((t) => t.es).join(" ") } : { en: "No new concern detected for your activities today.", es: "Hoy no se detectó nada nuevo que preocupe para sus actividades." };
  return { en: `${b.waterLine.en} ${end.en}`, es: `${b.waterLine.es} ${end.es}` };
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

  return (
    <div className="space-y-10 md:space-y-12">
      <div className="grid gap-6 lg:grid-cols-[1.35fr_1fr] lg:gap-8">
        <section aria-labelledby="hello">
          <p className="mb-2 text-[15px] font-bold text-muted-foreground lg:hidden">{todayWord(lang)}</p>
          <h1 id="hello" className="text-[32px] font-bold leading-[1.1] tracking-[-0.01em] md:text-[44px]">
            {greeting(lang)}
          </h1>
          <p className="mt-4 max-w-[46ch] text-[19px] leading-relaxed md:text-[21px]">{summary(b, prefs)[lang]}</p>
          {b.trendLine && <p className="mt-2 text-[17px] text-muted-foreground">{b.trendLine[lang]}</p>}
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-2 rounded-full bg-water-wash px-3 py-1 text-[15px] font-bold text-water-ink">
              <Icon name="today" size={16} stroke={2.2} />
              {es ? `Última vista del satélite · ${dayMonth(lang, b.date)}` : `Latest satellite view · ${dayMonth(lang, b.date)}`}
            </span>
            {!b.fresh && <StatusPill lang={lang} status="no_recent_data" size="sm" />}
            <Listen lang={lang} text={`${greeting(lang)} ${summary(b, prefs)[lang]} ${notices.map((n) => `${n.name[lang]}: ${n.text[lang]}`).join(" ")}`} />
          </div>

          <SectionTitle className="mt-9">{es ? "Algunas cosas para saber" : "A few things to know"}</SectionTitle>
          <ul className="mt-3 divide-y divide-border overflow-hidden rounded-2xl border border-border bg-panel">
            {notices.map((n) => (
              <li key={n.icon} className="flex gap-4 p-4 md:p-5">
                <span className="mt-0.5 grid h-11 w-11 shrink-0 place-items-center rounded-full bg-secondary text-foreground">
                  <Icon name={n.icon} size={24} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="text-[18px] font-bold">{n.name[lang]}</span>
                    <StatusPill lang={lang} status={n.status} size="sm" />
                  </div>
                  <p className="mt-1 text-[17px] leading-snug">{n.text[lang]}</p>
                  <Go to={n.to} className="mt-1.5 inline-flex min-h-[36px] items-center gap-1 text-[16px] font-bold text-action underline-offset-4 hover:underline">
                    {n.link[lang]}
                    <Icon name="chevron" size={14} stroke={2.6} />
                  </Go>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <MapPreview />
      </div>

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
                to={`/hoy/${ACT_SLUG[id]}`}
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

      <div className="grid gap-6 md:grid-cols-2 md:gap-8">
        <ComingUp b={b} lang={lang} />
        <Notices b={b} lang={lang} />
      </div>
    </div>
  );
}

function MapPreview() {
  const { lang, b } = useR();
  const [places] = usePlaces();
  const es = lang === "es";
  if (!b) return null;
  return (
    <section aria-labelledby="places-prev" className="lg:pt-2">
      <SectionTitle>
        <span id="places-prev">{places.length ? (es ? "Sus lugares" : "Your places") : es ? "El humedal hoy" : "The wetland today"}</span>
      </SectionTitle>
      <SiteMap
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

function ComingUp({ b, lang }: { b: Briefing; lang: Lang }) {
  const es = lang === "es";
  if (!b.outlook) return null;
  return (
    <section aria-labelledby="coming">
      <h2 id="coming" className="text-[22px] font-bold">
        {es ? "Lo que viene" : "Coming up"}
      </h2>
      <p className="mt-1 text-[15px] text-muted-foreground">{es ? "Con base en temporadas pasadas. No es un pronóstico del tiempo." : "Based on past seasons. Not a weather forecast."}</p>
      <ul className="mt-4 space-y-3">
        {b.outlook.lines.slice(0, 3).map((l, i) => (
          <li key={i} className="flex gap-3 text-[17px] leading-snug">
            <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${l.below ? "bg-warn" : "bg-water"}`} aria-hidden />
            {l.text[lang]}
          </li>
        ))}
        {b.outlook.dry && (
          <li className="flex gap-3 text-[17px] leading-snug">
            <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-dry" aria-hidden />
            {b.outlook.dry[lang]}
          </li>
        )}
      </ul>
      <a href="/map/cano-negro#t=future" className="mt-4 inline-flex min-h-[44px] items-center gap-1 text-[16px] font-bold text-action underline-offset-4 hover:underline">
        {es ? "Ver la perspectiva de la temporada" : "See the seasonal outlook"}
        <Icon name="chevron" size={14} stroke={2.6} />
      </a>
    </section>
  );
}

function Notices({ b, lang }: { b: Briefing; lang: Lang }) {
  const es = lang === "es";
  const [reports] = useReports();
  const last = reports[0];
  return (
    <section aria-labelledby="notices">
      <h2 id="notices" className="text-[22px] font-bold">
        {es ? "Avisos" : "Notices"}
      </h2>
      <ul className="mt-4 space-y-3">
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
    <button onClick={toggle} className="inline-flex min-h-[40px] items-center gap-2 rounded-full border border-border-strong bg-panel px-4 text-[15px] font-bold hover:bg-secondary" aria-pressed={on}>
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
