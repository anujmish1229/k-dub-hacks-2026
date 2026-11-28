// "/hoy": the residents' page, in the iPhone app's light refuge-panel look. One picture, one sentence, three answers.
import { useEffect, useState } from "react";
import { ArrowDownRight, ArrowRight, ArrowUpRight, CalendarDays, Droplet, Pause, TriangleAlert, Volume2 } from "lucide-react";
import { Segmented } from "../App";
import { SITES, sitePath } from "../lib/site";
import { initialLang, saveLang, type Lang } from "../i18n";
import risk from "../../public/data/water-risk.json";
import { LagoonPicture, Reveal, SideSwitch, fmtDate, monthWord, useListen, useLive } from "./shared";

const ink = "#1C2420", ink2 = "#46524B", green = "#2E5E3E", dry = "#B5541E";

function Roundel({ icon: Icon, tone = green }: { icon: typeof Droplet; tone?: string }) {
  return (
    <span className="grid size-11 shrink-0 place-items-center rounded-full text-white" style={{ background: tone }} aria-hidden>
      <Icon className="size-5" strokeWidth={2.2} />
    </span>
  );
}

function Answer({ icon, tone, q, a, note, href, link }: { icon: typeof Droplet; tone?: string; q: string; a: string; note?: string; href?: string; link?: string }) {
  return (
    <div className="flex h-full flex-col rounded-xl border border-[#8A5A36]/45 bg-[#FBF8F1] p-6">
      <Roundel icon={icon} tone={tone} />
      <h3 className="mt-4 text-[20px] font-bold leading-snug">{q}</h3>
      <p className="mt-2 text-[17px] leading-relaxed" style={{ color: ink2 }}>{a}</p>
      {note && <p className="mt-2 text-[14px] text-[#5F6963]">{note}</p>}
      {href && (
        <a href={href} className="mt-auto inline-flex items-center gap-1.5 pt-4 text-[16px] font-bold hover:underline" style={{ color: green }}>
          {link} <ArrowRight className="size-4" strokeWidth={2.2} />
        </a>
      )}
    </div>
  );
}

export default function Resident() {
  const [lang, setLang] = useState<Lang>(initialLang);
  const live = useLive(lang);
  const listen = useListen(live, lang);
  const [flags, setFlags] = useState<number | null>(null);
  const es = lang === "es";
  const mapHref = sitePath(SITES.find((x) => x.flagship)!);
  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = es ? "Town Lens: la laguna hoy" : "Town Lens: the lagoon today";
    saveLang(lang);
  }, [lang, es]);
  useEffect(() => {
    fetch("/data/flags.json")
      .then((r) => (r.ok ? r.json() : []))
      .then((l: unknown[]) => setFlags(Array.isArray(l) ? l.length : 0))
      .catch(() => setFlags(0));
  }, []);

  const next = live?.outlook?.months[0];
  const nextLow = next ? next.expectedHa < next.normalHa * 0.85 : false;
  const nextWord = next ? monthWord(lang, `${next.month}-01`) : "";
  const grows = next && live?.outlook ? next.normalHa >= live.outlook.basis.normalHa : true;
  const nextDate = live ? new Date(new Date(`${live.pass.date}T12:00:00`).getTime() + 6 * 864e5).toISOString().slice(0, 10) : null;
  const TrendIcon = live?.plain.trendDir === "up" ? ArrowUpRight : ArrowDownRight;

  return (
    <div className="min-h-dvh bg-[#F1ECE0]" style={{ color: ink, fontFamily: '"Atkinson Hyperlegible", system-ui, sans-serif' }}>
      <header className="sticky top-0 z-20 bg-[#2E5E3E] text-white">
        <div className="mx-auto flex max-w-[1180px] items-center justify-between gap-4 px-6 py-3 md:px-10">
          <a href="/?choose" className="flex items-center gap-2.5" aria-label={es ? "Town Lens, inicio" : "Town Lens, home"}>
            <svg viewBox="0 0 32 32" className="size-7" aria-hidden>
              <circle cx="16" cy="16" r="12.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
              <circle cx="16" cy="16" r="6" fill="none" stroke="currentColor" strokeWidth="1.6" />
              <path d="M5 19.5c3.6-2.2 7.4-2.2 11 0s7.4 2.2 11 0" fill="none" stroke="#9EC1E4" strokeWidth="1.8" />
            </svg>
            <span className="whitespace-nowrap text-[21px] font-bold">Town Lens</span>
          </a>
          <div className="flex items-center gap-2.5">
            <SideSwitch lang={lang} value="residents" tone="light" />
            <div className="hidden sm:block [&_div]:border-white/30 [&_div]:bg-transparent">
              <Segmented items={[{ id: "es" as const, label: "ES" }, { id: "en" as const, label: "EN" }]} value={lang} onChange={setLang} label={es ? "Idioma" : "Language"} />
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1180px] px-6 md:px-10">
        <section className="grid items-center gap-10 py-12 md:grid-cols-[1.05fr_1fr] md:py-20">
          <div>
            <p className="text-[17px]" style={{ color: ink2 }}>
              {live ? (es ? `La laguna de Caño Negro, foto del satélite del ${fmtDate(lang, live.pass.date)}` : `Caño Negro lagoon, satellite photo from ${fmtDate(lang, live.pass.date)}`) : " "}
            </p>
            <h1 className="mt-3 text-[clamp(36px,4.6vw,60px)] font-bold leading-[1.05] tracking-[-0.01em]">{live?.plain.sentence ?? " "}</h1>
            {live?.plain.trend && (
              <p className="mt-5 flex items-center gap-2 text-[20px]" style={{ color: live.plain.trendDir === "down" ? dry : ink2 }}>
                <TrendIcon className="size-6" strokeWidth={2.2} /> {live.plain.trend}
              </p>
            )}
            <div className="mt-8 flex flex-wrap gap-3">
              <button
                onClick={listen.toggle}
                className="inline-flex items-center gap-2 rounded-full px-6 py-3.5 text-[18px] font-bold text-white transition-colors hover:bg-[#214A2E]"
                style={{ background: green }}
              >
                {listen.playing ? <Pause className="size-5" strokeWidth={2.2} /> : <Volume2 className="size-5" strokeWidth={2.2} />}
                {listen.playing ? (es ? "Detener" : "Stop") : es ? "Escuchar" : "Listen"}
              </button>
              <a href={mapHref} className="inline-flex items-center gap-2 rounded-full border-2 px-6 py-3 text-[18px] font-bold transition-colors hover:bg-[#E3ECE1]" style={{ borderColor: green, color: green }}>
                {es ? "Ver en el mapa" : "See it on the map"} <ArrowRight className="size-5" strokeWidth={2.2} />
              </a>
            </div>
          </div>
          <figure className="rounded-2xl border border-[#8A5A36]/50 bg-[#FBF8F1] p-4 shadow-[0_24px_60px_-32px_rgba(46,94,62,0.5)]">
            {live ? <LagoonPicture live={live} tone="light" className="rounded-lg" /> : <div className="aspect-square w-full rounded-lg bg-[#E6EBDA]" />}
            <figcaption className="flex flex-wrap gap-x-5 gap-y-1 px-1 pt-3 text-[15px]" style={{ color: ink2 }}>
              <span className="flex items-center gap-2"><span className="size-3.5 rounded-[2px] bg-[#1F6FB8]" /> {es ? "Agua hoy" : "Water today"}</span>
              <span className="flex items-center gap-2"><span className="size-3.5 rounded-[2px] bg-[#9EC1E4]" /> {live ? (es ? `Agua en un ${monthWord(lang, live.pass.date)} normal` : `Water in a normal ${monthWord(lang, live.pass.date)}`) : ""}</span>
            </figcaption>
          </figure>
        </section>

        <section className="grid gap-5 pb-16 md:grid-cols-3">
          <Reveal>
            <Answer
              icon={TriangleAlert}
              tone={flags ? dry : green}
              q={es ? "¿Hay zonas secándose de forma rara?" : "Are any areas drying in an unusual way?"}
              a={flags === null ? "…" : flags ? (es ? `${flags} zonas marcadas para revisar en el campo.` : `${flags} areas marked to check on the ground.`) : es ? "No en esta foto: el detector no encontró zonas que se sequen de forma rara." : "Not in this photo: the detector found no areas drying in an unusual way."}
              note={flags ? (es ? "Requiere verificación en campo." : "Needs checking on the ground.") : undefined}
              href={mapHref}
              link={es ? "Ver en el mapa" : "See on the map"}
            />
          </Reveal>
          <Reveal delay={90}>
            <Answer
              icon={Droplet}
              q={es ? "¿Y el agua de mi pozo?" : "What about my well water?"}
              a={es ? `${risk.counts.high} lugares cerca de la laguna tienen riesgo alto: cuando el agua sube, los pozos y las letrinas se pueden mezclar.` : `${risk.counts.high} places near the lagoon are at high risk: when the water rises, wells and latrines can mix.`}
              note={es ? "Solo un análisis dice si el agua es segura. Pregunte a su ASADA o al AyA." : "Only a lab test says whether water is safe. Ask your ASADA or AyA."}
            />
          </Reveal>
          <Reveal delay={180}>
            <Answer
              icon={CalendarDays}
              q={es ? "¿Qué viene?" : "What's next?"}
              a={
                next
                  ? es
                    ? `En ${nextWord} la laguna suele ${grows ? "crecer" : "bajar"}. Este año probablemente ${nextLow ? "quede por debajo de lo normal" : "esté cerca de lo normal"}.`
                    : `In ${nextWord} the lagoon usually ${grows ? "rises" : "drops"}. This year it will probably ${nextLow ? "stay below normal" : "be close to normal"}.`
                  : "…"
              }
              note={es ? "Una perspectiva, no un pronóstico del tiempo." : "An outlook, not a weather forecast."}
            />
          </Reveal>
        </section>

        <Reveal>
          <section className="mb-16 flex flex-col gap-4 rounded-2xl bg-[#E3ECE1] p-7 md:flex-row md:items-center md:gap-6 md:p-9">
            <Roundel icon={Droplet} />
            <p className="flex-1 text-[18px] leading-relaxed" style={{ color: ink2 }}>
              {es
                ? "Un satélite de la NASA y la India toma una foto de radar de la laguna cada 6 días. Ve a través de las nubes y debajo de las plantas."
                : "A NASA and India satellite takes a radar photo of the lagoon every 6 days. It sees through clouds and under plants."}
            </p>
            {nextDate && (
              <p className="text-[17px] font-bold" style={{ color: green }}>
                {es ? `Próxima foto: alrededor del ${fmtDate(lang, nextDate)}` : `Next photo: around ${fmtDate(lang, nextDate)}`}
              </p>
            )}
          </section>
        </Reveal>
      </main>

      <footer className="border-t border-[#CDBFA6]">
        <div className="mx-auto flex max-w-[1180px] flex-wrap items-center justify-between gap-3 px-6 py-6 text-[15px] md:px-10" style={{ color: ink2 }}>
          <span>{es ? "Guía de planificación. El radar no mide la profundidad." : "Planning aid only. Radar doesn't measure depth."}</span>
          <a href="/tech" className="font-bold hover:underline" style={{ color: green }}>{es ? "Cómo lo medimos" : "How we measure it"}</a>
        </div>
      </footer>
    </div>
  );
}
