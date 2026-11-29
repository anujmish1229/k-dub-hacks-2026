// Today, laid out like a weather app: the wetland right now (a hero with the real lagoon, its condition, the trend and
// the date of the observation), three quick-glance tiles, a short briefing for the person's day with at most three
// things to check, the Water Outlook (now and the next months from past seasons, not a forecast), "What are you
// doing today?", how the water has changed (every real satellite view), the map of their places, and local updates
// labelled by source. A visitor who skipped the welcome still gets the general overview.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { say, type Playing } from "../lib/speech";
import { AskButton } from "./Ask";
import type { Lang } from "../i18n";
import type { Briefing, GuideId, MapSpec, RStatus, T } from "./guidance";
import type { MapLayer } from "../lib/reportMap";
import { dayMonth, localMap, VILLAGE } from "./guidance";
import { ACT_NAME, ACT_SLUG, ACT_TASK, Go, GUIDE_OF, ORDER, useR } from "./ResidentApp";
import { readLastSeen, usePlaces, useReports, writeLastSeen, type Prefs } from "./store";
import { Hero, OutlookTimeline, QuickTiles, TrendChart, WeatherCard } from "./weather";
import { YourWetland } from "./sdg";
import { Card, Icon, PLACE_ICON, SectionTitle, SiteMap, StatusPill, statusInk, statusWash, statusWord, useMapImage } from "./ui";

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
  const notices: Notice[] = [];
  for (const id of [...look].sort((a, z) => RANK[b.guides[a].status] - RANK[b.guides[z].status])) {
    const g = b.guides[id];
    if (g.status !== "check_first" && g.status !== "avoid_for_now") continue;
    notices.push({ status: g.status, text: g.notice, icon: id, name: ACT_NAME[id], to: `/hoy/${ACT_SLUG[id]}`, link: VIEW[id], map: g.map });
  }
  notices.splice(2);
  notices.push({ status: b.roads.status, text: b.roads.line, icon: "road", name: { en: "Roads", es: "Caminos" }, to: "/hoy/home-water#roads", link: { en: "View roads", es: "Ver caminos" }, map: b.roads.map });

  const focus: GuideId = mine[0] ?? "boating";
  const listen = `${b.conditionWord[lang]}. ${b.waterLine[lang]} ${dayTips(b, prefs)[lang]} ${notices.map((n) => `${n.name[lang]}: ${n.text[lang]}`).join(" ")}`;

  return (
    <div className="space-y-9 md:space-y-12">
      <div className="-mt-5 md:mt-0">
        <Hero b={b} lang={lang} footer={<QuickTiles b={b} lang={lang} focus={focus} />}>
          {!b.fresh && <StatusPill lang={lang} status="no_recent_data" size="sm" />}
          <Listen lang={lang} text={listen} />
          <AskButton />
        </Hero>
        {/* the quick tiles are in the hero; the photo check sits just under it */}
        <Go to="/hoy/check" className="group mt-3 flex items-center gap-4 rounded-2xl border border-action/30 bg-action-wash p-4 transition-colors hover:border-action md:mt-4">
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
        <ul className="mt-5 grid gap-4 md:grid-cols-[repeat(auto-fit,minmax(280px,1fr))]">
          {notices.map((n, i) => (
            <li key={n.icon}>
              <NoticeCard lang={lang} n={n} base={b.baseMap} tilt={i % 2 ? 3 : -4} />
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
        {/* answers you can tap, set like the end of the question: "I'm going fishing", each with today's word */}
        <div className="mt-5 flex flex-wrap gap-2.5 md:gap-3">
          {order.map((id) => {
            const g = b.guides[id];
            const mineTile = mine.includes(id);
            return (
              <Go
                key={id}
                to={`/hoy/plan?a=${id}`}
                className={`group inline-flex min-h-[60px] items-center gap-3 rounded-full border-2 bg-panel py-2 pl-5 pr-2 transition-[border-color,transform] duration-200 hover:-translate-y-0.5 hover:border-foreground ${mineTile ? "border-foreground" : "border-border"}`}
              >
                <span className="text-[18px] font-bold leading-tight md:text-[19px]">{ACT_TASK[id][lang]}</span>
                <span className="rounded-full px-3.5 py-2 text-[14px] font-bold leading-none" style={{ background: statusWash(g.status), color: statusInk(g.status) }}>
                  {statusWord(lang, g.status)}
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

type Notice = { status: RStatus; text: T; icon: string; name: T; to: string; link: T; map: MapSpec | null };

/** One thing to check: the place it's about (the activity's own map), stamped with the status like a field
 *  inspector's stamp, then the line and where to go. The whole card is the link. */
function NoticeCard({ lang, n, base, tilt }: { lang: Lang; n: Notice; base: MapLayer[]; tilt: number }) {
  const src = useMapImage(n.map ? localMap(n.map, lang) : { layers: base }, n.map ? `guide-${n.icon === "road" ? "roads" : n.icon}-${lang}` : "site-base");
  const ink = statusInk(n.status);
  return (
    <Go to={n.to} className="group flex h-full flex-col overflow-hidden rounded-2xl border border-border bg-panel shadow-[0_18px_40px_-32px_rgba(21,32,27,0.5)] transition-[transform,box-shadow] duration-300 hover:-translate-y-1 hover:shadow-[0_24px_50px_-30px_rgba(21,32,27,0.55)]">
      <span className="relative block h-[160px] overflow-hidden bg-[#2a2f2b]">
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
      {/* a village noticeboard: each update a note pinned at its own slight angle, the source written on top */}
      <ul className="mt-5 grid gap-5 md:grid-cols-2 md:gap-6">
        {visit && (
          <Note tone="water" tilt={-0.6} wide label={es ? "Desde su última visita" : "Since your last visit"}>
            {visit[lang]}
          </Note>
        )}
        {b.notices.map((n, i) => (
          <Note key={i} tone="paper" tilt={i % 2 ? 0.8 : -0.5} label={es ? "De los datos de Town Lens" : "From Town Lens data"}>
            {n[lang]}
          </Note>
        ))}
        {last && (
          <Note tone="draft" tilt={0.6} label={es ? "Su nota, sin revisar" : "Your note, not yet checked"} link={<Go to="/hoy/community" className="font-bold text-action underline underline-offset-4">{es ? "Ver mis notas" : "See my notes"}</Go>}>
            <span className="line-clamp-2">{last.text || (es ? "(sin texto)" : "(no text)")}</span>
          </Note>
        )}
        <Note tone="paper" tilt={-0.7} label={es ? "Comunidad" : "Community"} link={<Go to="/hoy/community" className="font-bold text-action underline underline-offset-4">{es ? "Cuéntenos lo que ve" : "Tell us what you see"}</Go>}>
          {es ? "¿Vio algo que el satélite no muestra? Anótelo: queda en este teléfono." : "Seen something the satellite doesn't show? Note it: it stays on this phone."}
        </Note>
        <Note tone="official" tilt={0.4} label={es ? "Avisos oficiales" : "Official notices"}>
          {es
            ? "Todavía no hay avisos oficiales conectados. Para reglas del refugio, consulte a SINAC. En una emergencia, llame al 911."
            : "No official notices are connected yet. For refuge rules, ask SINAC. In an emergency, call 911."}
        </Note>
      </ul>
    </section>
  );
}

const NOTE_TONE = {
  water: { bg: "#E3ECF6", ink: "#1F5A99" },
  paper: { bg: "#FFFFFF", ink: "#1F5A99" },
  draft: { bg: "#FBF3DF", ink: "#8A5A12" },
  official: { bg: "#EFEADF", ink: "#55605A" },
} as const;

/** one note on the board, held by a pin */
function Note({ tone, tilt, label, link, wide, children }: { tone: keyof typeof NOTE_TONE; tilt: number; label: string; link?: ReactNode; wide?: boolean; children: ReactNode }) {
  const t = NOTE_TONE[tone];
  return (
    <li className={`relative ${wide ? "md:col-span-2" : ""}`}>
      <div
        className="relative h-full rounded-[4px] px-5 pb-5 pt-6 shadow-[0_1px_0_rgba(21,32,27,0.06),0_14px_28px_-20px_rgba(21,32,27,0.45)] transition-transform duration-300 hover:rotate-0"
        style={{ background: t.bg, transform: `rotate(${tilt}deg)` }}
      >
        <span className="absolute left-1/2 top-[-7px] size-3.5 -translate-x-1/2 rounded-full border-2 border-white shadow" style={{ background: t.ink }} aria-hidden />
        <p className="text-[15px] font-bold" style={{ color: t.ink }}>
          {label}
        </p>
        <p className="mt-1 text-[17px] leading-snug">{children}</p>
        {link && <p className="mt-2 text-[15px]">{link}</p>}
      </div>
    </li>
  );
}

function Listen({ lang, text }: { lang: Lang; text: string }) {
  const es = lang === "es";
  const [on, setOn] = useState(false);
  const p = useRef<Playing | null>(null);
  useEffect(() => () => p.current?.stop(), []);
  const toggle = async () => {
    if (on) {
      p.current?.stop();
      setOn(false);
      return;
    }
    setOn(true);
    // a natural voice when the server has one, the device's voice otherwise
    p.current = await say(text, lang);
    p.current.done.then(() => setOn(false));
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
