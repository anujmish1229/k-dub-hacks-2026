// Today: a local daily briefing. A greeting and two or three sentences about the lagoon, at most three things to
// know (only the ones the data supports), "What are you doing today?" as large tiles, a map of the village and the
// person's places, the next months from past seasons (not a forecast), and the notices, labelled by where they come
// from. A visitor who skipped the welcome still gets the general overview.
import { useEffect, useState } from "react";
import type { Lang } from "../i18n";
import type { Briefing, GuideId, MapSpec, RStatus, T } from "./guidance";
import type { MapLayer } from "../lib/reportMap";
import { dayMonth, localMap, VILLAGE } from "./guidance";
import { ACT_NAME, ACT_SLUG, ACT_TASK, Go, GUIDE_OF, ORDER, useR } from "./ResidentApp";
import { usePlaces, useReports, type Prefs } from "./store";
import { Card, Icon, PLACE_ICON, SectionTitle, SiteMap, StatusPill, statusInk, statusWash, statusWord, todayWord, useMapImage } from "./ui";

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

const TIP: Partial<Record<GuideId, T>> = {
  boating: { en: "If you're taking a boat out, check your route first.", es: "Si va a salir en bote, revise su ruta primero." },
  farming: { en: "Farmers may want to check water access around their fields.", es: "Quienes tienen cultivos quizá quieran revisar el acceso al agua de sus campos." },
  livestock: { en: "Some pastures are farther from water than usual.", es: "Algunos potreros quedaron más lejos del agua de lo normal." },
  home: { en: "Keep an eye on water around your home.", es: "Esté atento al agua cerca de su casa." },
};
/** what today's water means for this person's activities: at most two tips, only where the data flags something */
function tipsFor(b: Briefing, prefs: Prefs): T[] {
  const mine = picked(prefs);
  const look = mine.length ? mine : ORDER;
  const flagged = look.filter((g) => b.guides[g].status === "check_first" || b.guides[g].status === "avoid_for_now");
  return flagged.map((g) => TIP[g]).filter(Boolean).slice(0, 2) as T[];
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
  const tips = tipsFor(b, prefs);
  const notices: { status: RStatus; text: T; icon: string; name: T; to: string; link: T; map: MapSpec | null }[] = [];
  for (const id of [...look].sort((a, z) => RANK[b.guides[a].status] - RANK[b.guides[z].status])) {
    const g = b.guides[id];
    if (g.status !== "check_first" && g.status !== "avoid_for_now") continue;
    notices.push({ status: g.status, text: g.notice, icon: id, name: ACT_NAME[id], to: `/hoy/${ACT_SLUG[id]}`, link: VIEW[id], map: g.map });
  }
  notices.splice(2);
  notices.push({ status: b.roads.status, text: b.roads.line, icon: "road", name: { en: "Roads", es: "Caminos" }, to: "/hoy/home-water#roads", link: { en: "View roads", es: "Ver caminos" }, map: b.roads.map });
  const spoken = `${greeting(lang)} ${b.waterLine[lang]} ${tips.map((t) => t[lang]).join(" ")} ${notices.map((n) => `${n.name[lang]}: ${n.text[lang]}`).join(" ")}`;

  return (
    <div className="space-y-10 md:space-y-14">
      {/* the lead: today's answer on dark, the one place the eye goes first */}
      <section aria-labelledby="hello" className="-mx-4 -mt-5 overflow-hidden bg-foreground text-[#F5F2EA] md:mx-0 md:mt-0 md:rounded-[22px]">
        <div className="grid lg:grid-cols-[1.2fr_1fr]">
          <div className="px-5 pb-7 pt-6 md:px-9 md:pb-9 md:pt-8">
            <p className="text-[16px] text-[#F5F2EA]/70">
              {greeting(lang)} <span className="whitespace-nowrap">{todayWord(lang)}.</span>
            </p>
            <h1 id="hello" className="mt-3 text-[30px] font-bold leading-[1.12] tracking-[-0.015em] md:text-[40px]">
              {b.waterLine[lang]}
            </h1>
            {b.trendLine && (
              <p className="mt-3 flex items-center gap-2 text-[18px] font-bold text-[#F0A27E]">
                <svg viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M4 6l12 9M16 9v6h-6" />
                </svg>
                {b.trendLine[lang]}
              </p>
            )}
            <div className={`mt-6 rounded-2xl p-4 md:p-5 ${tips.length ? "bg-[#F6EBD6] text-[#3D2A08]" : "bg-[#E4EEE8] text-[#123A2C]"}`}>
              <p className="text-[15px] font-bold">{tips.length ? (es ? "Antes de salir" : "Before you go out") : es ? "Para sus actividades" : "For your activities"}</p>
              {(tips.length ? tips : [{ en: "No new concern detected for your activities today.", es: "Hoy no se detectó nada nuevo que preocupe para sus actividades." }]).map((t) => (
                <p key={t.en} className="mt-1 text-[18px] font-bold leading-snug">
                  {t[lang]}
                </p>
              ))}
            </div>
            <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-3">
              <Listen lang={lang} text={spoken} />
              <span className="text-[15px] text-[#F5F2EA]/70">
                {es ? "Vista del satélite del " : "Satellite view from "}
                <b className="font-bold text-[#F5F2EA]">{dayMonth(lang, b.date)}</b>
              </span>
              {!b.fresh && <StatusPill lang={lang} status="no_recent_data" size="sm" />}
            </div>
          </div>
          <MapPreview />
        </div>
      </section>

      <section aria-labelledby="know">
        <SectionTitle>
          <span id="know">{es ? "Revise antes de salir" : "Check before you head out"}</span>
        </SectionTitle>
        <ul className="mt-4 grid gap-4 md:grid-cols-[repeat(auto-fit,minmax(300px,1fr))]">
          {notices.map((n, i) => (
            <li key={n.icon}>
              <NoticeCard lang={lang} n={n} base={b.baseMap} tilt={i % 2 ? 3 : -4} />
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="doing">
        <SectionTitle>
          <span id="doing">{es ? "¿Qué va a hacer hoy?" : "What are you doing today?"}</span>
        </SectionTitle>
        <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4">
          {order.map((id) => {
            const g = b.guides[id];
            const flagged = g.status === "check_first" || g.status === "avoid_for_now";
            return (
              <Go
                key={id}
                to={`/hoy/${ACT_SLUG[id]}`}
                className="group flex min-h-[156px] flex-col overflow-hidden rounded-2xl border-2 bg-panel transition-[transform,border-color] duration-200 hover:-translate-y-0.5 md:min-h-[176px]"
                // the activities with something to check carry their status colour on the edge too
                style={{ borderColor: flagged ? statusInk(g.status) : mine.includes(id) ? "#CFC7B6" : "#E3DDD0" }}
              >
                <span className="flex flex-1 flex-col justify-between gap-3 p-4 md:p-5">
                  <span className="flex items-start justify-between">
                    <Icon name={id} size={36} stroke={1.8} className="text-foreground" />
                    <Icon name="chevron" size={18} className="mt-1 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                  </span>
                  <span className="block text-[18px] font-bold leading-snug md:text-[20px]">{ACT_TASK[id][lang]}</span>
                </span>
                <span className="flex items-center gap-1.5 px-4 py-2 text-[15px] font-bold md:px-5" style={{ background: statusWash(g.status), color: statusInk(g.status) }}>
                  {statusWord(lang, g.status)}
                </span>
              </Go>
            );
          })}
        </div>
      </section>

      <div className="grid gap-10 md:grid-cols-2 md:gap-8">
        <ComingUp b={b} lang={lang} />
        <Notices b={b} lang={lang} />
      </div>
    </div>
  );
}

/** One thing to check: the place it's about (the activity's own map), stamped with the status like a field
 *  inspector's stamp, then the line and where to go. The whole card is the link. */
function NoticeCard({ lang, n, base, tilt }: { lang: Lang; n: { status: RStatus; text: T; icon: string; name: T; to: string; link: T; map: MapSpec | null }; base: MapLayer[]; tilt: number }) {
  const src = useMapImage(n.map ? localMap(n.map, lang) : { layers: base }, n.map ? `guide-${n.icon === "road" ? "roads" : n.icon}-${lang}` : "site-base");
  const ink = statusInk(n.status);
  return (
    <Go to={n.to} className="group flex h-full flex-col overflow-hidden rounded-2xl border border-border bg-panel shadow-[0_18px_40px_-32px_rgba(21,32,27,0.5)] transition-[transform,box-shadow] duration-300 hover:-translate-y-1 hover:shadow-[0_24px_50px_-30px_rgba(21,32,27,0.55)]">
      <span className="relative block h-[170px] overflow-hidden bg-[#2a2f2b]">
        {src && <img src={src} alt="" className="absolute inset-0 size-full object-cover transition-transform duration-700 group-hover:scale-[1.04]" />}
        <span
          className="absolute bottom-4 right-4 rounded-md border-[3px] bg-[#F5F2EA]/95 px-3 py-1 text-[19px] font-bold leading-tight shadow-sm transition-transform duration-300 group-hover:rotate-0"
          style={{ color: ink, borderColor: ink, transform: `rotate(${tilt}deg)` }}
        >
          {statusWord(lang, n.status)}
        </span>
      </span>
      <span className="flex flex-1 flex-col p-5">
        <span className="text-[21px] font-bold leading-tight">{n.name[lang]}</span>
        <span className="mt-1.5 block flex-1 text-[17px] leading-snug">{n.text[lang]}</span>
        <span className="mt-4 inline-flex items-center gap-1.5 self-start rounded-full bg-secondary px-4 py-2 text-[15px] font-bold text-action transition-colors group-hover:bg-action group-hover:text-white">
          {n.link[lang]}
          <Icon name="chevron" size={14} stroke={2.6} className="transition-transform group-hover:translate-x-0.5" />
        </span>
      </span>
    </Go>
  );
}

function MapPreview() {
  const { lang, b } = useR();
  const [places] = usePlaces();
  const es = lang === "es";
  if (!b) return null;
  return (
    <div className="flex flex-col gap-3 px-5 pb-6 md:px-9 md:pb-9 lg:pl-0 lg:pt-8">
      <SiteMap
        base={b.baseMap}
        lang={lang}
        alt={es ? "Mapa del humedal con el agua de la última vista del satélite" : "Map of the wetland with water from the latest satellite view"}
        markers={[
          { id: "village", at: VILLAGE, label: "Caño Negro", tone: "village" },
          ...places.slice(0, 6).map((p) => ({ id: p.id, at: p.at, label: p.name, icon: PLACE_ICON[p.kind] })),
        ]}
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="flex items-center gap-2 text-[15px] text-[#F5F2EA]/75">
          <span className="inline-block h-3 w-3 rounded-sm bg-[#4a90d9]" aria-hidden />
          {es ? "Agua en la última vista" : "Water in the latest view"}
        </p>
        <Go to="/hoy/places" className="inline-flex min-h-[44px] items-center gap-2 rounded-full border-2 border-[#F5F2EA]/80 px-4 text-[16px] font-bold text-[#F5F2EA] transition-colors hover:bg-[#F5F2EA] hover:text-foreground">
          <Icon name="places" size={19} />
          {places.length ? (es ? "Mis lugares" : "My places") : es ? "Marcar mis lugares" : "Mark my places"}
        </Go>
      </div>
    </div>
  );
}

function ComingUp({ b, lang }: { b: Briefing; lang: Lang }) {
  const es = lang === "es";
  if (!b.outlook) return null;
  return (
    <section aria-labelledby="coming">
      <h2 id="coming" className="text-[22px] font-bold md:text-[24px]">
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
      <h2 id="notices" className="text-[22px] font-bold md:text-[24px]">
        {es ? "Avisos" : "Notices"}
      </h2>
      <ul className="mt-4 space-y-3">
        {b.notices.map((n, i) => (
          <li key={i} className="rounded-r-2xl border-l-4 border-water bg-panel p-4">
            <span className="text-[15px] font-bold text-water-ink">{es ? "De los datos de Town Lens" : "From Town Lens data"}</span>
            <p className="mt-1 text-[16px] leading-snug">{n[lang]}</p>
          </li>
        ))}
        {last && (
          <li className="rounded-r-2xl border-l-4 border-dashed border-warn bg-panel p-4">
            <span className="text-[15px] font-bold text-[#8A5A12]">{es ? "Su nota (sin revisar)" : "Your note (not yet checked)"}</span>
            <p className="mt-1 line-clamp-2 text-[16px] leading-snug">{last.text || (es ? "(sin texto)" : "(no text)")}</p>
            <Go to="/hoy/community" className="mt-1 inline-block text-[15px] font-bold text-action underline-offset-4 hover:underline">
              {es ? "Ver mis notas" : "See my notes"}
            </Go>
          </li>
        )}
        <li className="rounded-r-2xl border-l-4 border-border-strong bg-secondary p-4">
          <span className="text-[15px] font-bold text-muted-foreground">{es ? "Avisos oficiales" : "Official notices"}</span>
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
    <button onClick={toggle} className="inline-flex min-h-[48px] items-center gap-2 rounded-full bg-[#F5F2EA] px-5 text-[17px] font-bold text-foreground transition-colors hover:bg-white" aria-pressed={on}>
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
