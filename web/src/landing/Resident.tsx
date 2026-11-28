// "/hoy": the residents' page. One picture, one sentence, three questions answered plainly.
import { useEffect, useState } from "react";
import { ArrowDownRight, ArrowRight, ArrowUpRight, Pause, Volume2 } from "lucide-react";
import { SITES, sitePath } from "../lib/site";
import { initialLang, saveLang, type Lang } from "../i18n";
import risk from "../../public/data/water-risk.json";
import { Footer, TopBar } from "./chrome";
import { LagoonPicture, Reveal, fmtDate, monthWord, useListen, useLive } from "./shared";

function QA({ q, a, note, href, link }: { q: string; a: string; note?: string; href?: string; link?: string }) {
  return (
    <div className="grid gap-2 border-t border-border py-7 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] md:gap-10">
      <h3 className="text-[22px] font-bold leading-snug tracking-[-0.01em]">{q}</h3>
      <div>
        <p className="text-[19px] leading-relaxed">{a}</p>
        {note && <p className="mt-2 text-[16px] text-muted-foreground">{note}</p>}
        {href && (
          <a href={href} className="mt-3 inline-flex items-center gap-1.5 text-[17px] font-bold text-action underline-offset-4 hover:underline">
            {link} <ArrowRight className="size-4" strokeWidth={2.2} />
          </a>
        )}
      </div>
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
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      <TopBar lang={lang} setLang={setLang} side="residents" />

      <main className="mx-auto w-full max-w-[1200px] px-5 md:px-8">
        <section className="grid items-center gap-10 py-12 md:grid-cols-[1.05fr_1fr] md:py-20">
          <div>
            <p className="text-[17px] text-muted-foreground">
              {live ? (es ? `Laguna de Caño Negro, foto del satélite del ${fmtDate(lang, live.pass.date)}` : `Caño Negro lagoon, satellite photo from ${fmtDate(lang, live.pass.date)}`) : " "}
            </p>
            <h1 className="mt-3 text-[clamp(38px,4.8vw,64px)] font-bold leading-[1.03] tracking-[-0.025em]">{live?.plain.sentence ?? " "}</h1>
            {live?.plain.trend && (
              <p className={`mt-5 flex items-center gap-2 text-[20px] ${live.plain.trendDir === "down" ? "text-dry" : "text-muted-foreground"}`}>
                <TrendIcon className="size-6" strokeWidth={2.2} /> {live.plain.trend}
              </p>
            )}
            <div className="mt-8 flex flex-wrap gap-3">
              <button onClick={listen.toggle} className="inline-flex items-center gap-2 rounded-full bg-action px-6 py-3.5 text-[18px] font-bold text-white transition-colors hover:bg-action-deep">
                {listen.playing ? <Pause className="size-5" strokeWidth={2.2} /> : <Volume2 className="size-5" strokeWidth={2.2} />}
                {listen.playing ? (es ? "Detener" : "Stop") : es ? "Escuchar" : "Listen"}
              </button>
              <a href={mapHref} className="inline-flex items-center gap-2 rounded-full border-2 border-foreground px-6 py-3 text-[18px] font-bold transition-colors hover:bg-foreground hover:text-white">
                {es ? "Ver en el mapa" : "See it on the map"} <ArrowRight className="size-5" strokeWidth={2.2} />
              </a>
            </div>
          </div>
          <figure className="rounded-2xl border border-border bg-panel p-3 shadow-[0_24px_60px_-34px_rgba(21,32,27,0.5)]">
            {live ? <LagoonPicture live={live} className="rounded-lg" /> : <div className="aspect-square w-full rounded-lg bg-[#E9ECDF]" />}
            <figcaption className="flex flex-wrap gap-x-5 gap-y-1 px-1 pb-1 pt-3 text-[15px] text-muted-foreground">
              <span className="flex items-center gap-2"><span className="size-3.5 rounded-[2px] bg-water" /> {es ? "Agua hoy" : "Water today"}</span>
              <span className="flex items-center gap-2"><span className="size-3.5 rounded-[2px] bg-[#A9C6E6]" /> {live ? (es ? `Agua en un ${monthWord(lang, live.pass.date)} normal` : `Water in a normal ${monthWord(lang, live.pass.date)}`) : ""}</span>
            </figcaption>
          </figure>
        </section>

        <section className="pb-16" aria-label={es ? "Preguntas" : "Questions"}>
          <Reveal>
            <QA
              q={es ? "¿Hay zonas secándose de forma rara?" : "Are any areas drying in an unusual way?"}
              a={flags === null ? "…" : flags ? (es ? `${flags} zonas marcadas para revisar en el campo.` : `${flags} areas marked to check on the ground.`) : es ? "No en esta foto: el detector no encontró zonas que se sequen de forma rara." : "Not in this photo: the detector found no areas drying in an unusual way."}
              note={flags ? (es ? "Requiere verificación en campo." : "Needs checking on the ground.") : undefined}
              href={mapHref}
              link={es ? "Ver en el mapa" : "See it on the map"}
            />
          </Reveal>
          <Reveal>
            <QA
              q={es ? "¿Y el agua de mi pozo?" : "What about my well water?"}
              a={es ? `${risk.counts.high} lugares cerca de la laguna tienen riesgo alto: cuando el agua sube, los pozos y las letrinas se pueden mezclar.` : `${risk.counts.high} places near the lagoon are at high risk: when the water rises, wells and latrines can mix.`}
              note={es ? "Solo un análisis dice si el agua es segura. Pregunte a su ASADA o al AyA." : "Only a lab test says whether water is safe. Ask your ASADA or AyA."}
            />
          </Reveal>
          <Reveal>
            <QA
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
          <Reveal>
            <QA
              q={es ? "¿De dónde sale esto?" : "Where does this come from?"}
              a={es ? "Un satélite de la NASA y la India toma una foto de radar de la laguna cada 6 días. Ve a través de las nubes y debajo de las plantas." : "A NASA and India satellite takes a radar photo of the lagoon every 6 days. It sees through clouds and under plants."}
              note={nextDate ? (es ? `Próxima foto: alrededor del ${fmtDate(lang, nextDate)}.` : `Next photo: around ${fmtDate(lang, nextDate)}.`) : undefined}
              href="/tech"
              link={es ? "Cómo lo medimos" : "How we measure it"}
            />
          </Reveal>
        </section>
      </main>

      <Footer lang={lang} setLang={setLang} />
    </div>
  );
}
