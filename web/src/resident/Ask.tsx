// "Ask Town Lens": a resident says (or types) a question in their own words, and gets a short answer built only
// from today's data (the satellite view, the activity words, the weather forecast), read aloud. The answer is
// written by an AI model (Gemini's free tier, server side); without it, a plain answer is picked from the same
// guide the page shows, so the button never comes back empty.
import { useEffect, useRef, useState } from "react";
import type { Numbers } from "../../server/ai";
import { aiAsk, numbersFor } from "../lib/ai";
import { canHear, hear, say, type Playing } from "../lib/speech";
import type { Lang } from "../i18n";
import { dayMonth, type Briefing, type GuideId, type T } from "./guidance";
import { loadForecast, maxWind, type Forecast } from "./forecast";
import { useR } from "./ResidentApp";
import { Icon } from "./ui";

const SUGGEST: T[] = [
  { es: "¿Puedo salir en bote hoy?", en: "Can I take the boat out today?" },
  { es: "¿Va a llover?", en: "Is it going to rain?" },
  { es: "¿Cómo está el agua comparada con lo normal?", en: "How is the water compared with normal?" },
  { es: "¿Mi ganado va a tener agua?", en: "Will my cattle have water?" },
];

/** the page's data, in the shape the AI route accepts */
function context(b: Briefing, lang: Lang, f: Forecast | null): Numbers {
  const n = numbersFor(b.pass, lang);
  const activities = Object.fromEntries((Object.keys(b.guides) as GuideId[]).map((g) => [g, b.guides[g].status])) as Numbers["activities"];
  const forecast: Numbers["forecast"] = f?.hours.length
    ? {
        hours: f.hours.length,
        rainChanceMax: Math.max(0, ...f.hours.map((h) => h.pop ?? 0)),
        windMaxKmh: Math.round(maxWind(f)),
        tempMinC: Math.round(Math.min(...f.hours.map((h) => h.temp))),
        tempMaxC: Math.round(Math.max(...f.hours.map((h) => h.temp))),
      }
    : undefined;
  return { ...n, activities, ...(forecast ? { forecast } : {}) };
}

/** without the AI: the guide's own answer for the activity the question is about */
function plainAnswer(q: string, b: Briefing, lang: Lang, f: Forecast | null): string {
  const t = q.toLowerCase();
  const hit = (...w: string[]) => w.some((x) => t.includes(x));
  const g: GuideId | null = hit("bote", "boat", "lancha", "ruta", "route")
    ? "boating"
    : hit("pesc", "fish")
      ? "fishing"
      : hit("ganado", "potrero", "vaca", "cattle", "pasture", "cow")
        ? "livestock"
        : hit("cultivo", "campo", "finca", "farm", "field", "crop")
          ? "farming"
          : hit("pozo", "casa", "camino", "well", "home", "road")
            ? "home"
            : hit("ave", "pájaro", "tour", "bird")
              ? "tours"
              : null;
  if (hit("llov", "lluvia", "rain", "tiempo", "weather", "viento", "wind") && f?.hours.length) {
    const pop = Math.max(0, ...f.hours.map((h) => h.pop ?? 0));
    return lang === "es"
      ? `En las próximas 24 horas la probabilidad de lluvia llega a ${pop}% y el viento a ${Math.round(maxWind(f))} km/h, según Open-Meteo. Es el tiempo, no la profundidad del agua.`
      : `Over the next 24 hours the chance of rain reaches ${pop}% and wind ${Math.round(maxWind(f))} km/h, according to Open-Meteo. That's the weather, not the water depth.`;
  }
  if (g) return `${b.guides[g].headline[lang]}. ${b.guides[g].summary[lang]}`;
  return b.waterLine[lang];
}

export function AskButton({ className = "" }: { className?: string }) {
  const { lang } = useR();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)} className={`inline-flex min-h-[40px] items-center gap-2 rounded-full border-2 border-white/80 px-4 text-[15px] font-bold text-white transition-colors hover:bg-white hover:text-[#0F3F4B] ${className}`}>
        <Mic size={17} />
        {lang === "es" ? "Pregunte" : "Ask"}
      </button>
      {open && <AskSheet close={() => setOpen(false)} />}
    </>
  );
}

function Mic({ size = 22 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" />
    </svg>
  );
}

function AskSheet({ close }: { close: () => void }) {
  const { lang, b } = useR();
  const es = lang === "es";
  const [q, setQ] = useState("");
  const [listening, setListening] = useState(false);
  const [busy, setBusy] = useState(false);
  const [ans, setAns] = useState<{ q: string; text: string; ai: boolean } | null>(null);
  const [speaking, setSpeaking] = useState(false);
  const [f, setF] = useState<Forecast | null>(null);
  const stopHear = useRef<() => void>(() => {});
  const playing = useRef<Playing | null>(null);
  useEffect(() => {
    loadForecast().then(setF);
    const k = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", k);
    return () => {
      window.removeEventListener("keydown", k);
      stopHear.current();
      playing.current?.stop();
    };
  }, [close]);
  if (!b) return null;

  const speak = async (text: string) => {
    playing.current?.stop();
    setSpeaking(true);
    const p = await say(text, lang);
    playing.current = p;
    p.done.then(() => setSpeaking(false));
  };

  const ask = async (question: string) => {
    const text = question.trim();
    if (!text || busy) return;
    setQ(text);
    setBusy(true);
    setAns(null);
    const r = await aiAsk(context(b, lang, f), text);
    const out = r.ok ? { q: text, text: r.text, ai: true } : { q: text, text: plainAnswer(text, b, lang, f), ai: false };
    setAns(out);
    setBusy(false);
    speak(out.text);
  };

  const mic = () => {
    if (listening) return stopHear.current();
    playing.current?.stop();
    setListening(true);
    setQ("");
    const h = hear(lang, setQ);
    stopHear.current = h.stop;
    h.result
      .then((t) => {
        setListening(false);
        if (t) ask(t);
      })
      .catch(() => setListening(false));
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center" onClick={close}>
      <div role="dialog" aria-modal="true" aria-label={es ? "Pregúntele a Town Lens" : "Ask Town Lens"} className="sheet-in max-h-[92dvh] w-full max-w-[560px] overflow-y-auto rounded-t-[28px] bg-background p-5 text-left text-foreground pb-[max(20px,env(safe-area-inset-bottom))] sm:rounded-[28px] sm:p-7" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-[26px] font-bold leading-tight">{es ? "Pregúntele a Town Lens" : "Ask Town Lens"}</h2>
            <p className="mt-1 text-[16px] text-muted-foreground">{es ? "Con sus palabras. Respondemos solo con los datos de hoy." : "In your own words. We answer only from today's data."}</p>
          </div>
          <button onClick={close} className="-mr-2 grid h-11 w-11 shrink-0 place-items-center rounded-full hover:bg-secondary" aria-label={es ? "Cerrar" : "Close"}>
            <Icon name="close" size={22} />
          </button>
        </div>

        {/* the microphone: one big target */}
        {canHear() && (
          <div className="mt-6 flex flex-col items-center">
            <button
              onClick={mic}
              aria-pressed={listening}
              className={`relative grid size-24 place-items-center rounded-full text-white transition-transform active:scale-95 ${listening ? "bg-[#A8321F]" : "bg-action hover:bg-action-deep"}`}
              aria-label={listening ? (es ? "Dejar de escuchar" : "Stop listening") : es ? "Hablar" : "Speak"}
            >
              {listening && <span className="absolute inset-0 animate-ping rounded-full bg-[#A8321F]/40" aria-hidden />}
              <Mic size={38} />
            </button>
            <p className="mt-3 text-[16px] font-bold">{listening ? (es ? "Le escucho…" : "Listening…") : es ? "Toque y hable" : "Tap and speak"}</p>
          </div>
        )}

        <form
          className="mt-5 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            ask(q);
          }}
        >
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            maxLength={300}
            placeholder={es ? "O escriba su pregunta" : "Or type your question"}
            className="min-h-[52px] min-w-0 flex-1 rounded-full border border-border-strong bg-panel px-5 text-[17px]"
            aria-label={es ? "Su pregunta" : "Your question"}
          />
          <button type="submit" disabled={!q.trim() || busy} className="min-h-[52px] rounded-full bg-action px-5 text-[17px] font-bold text-white disabled:opacity-50">
            {es ? "Preguntar" : "Ask"}
          </button>
        </form>

        {!ans && !busy && (
          <div className="mt-4 flex flex-wrap gap-2">
            {SUGGEST.map((s) => (
              <button key={s.en} onClick={() => ask(s[lang])} className="rounded-full border border-border-strong bg-panel px-4 py-2 text-[15px] font-bold hover:bg-secondary">
                {s[lang]}
              </button>
            ))}
          </div>
        )}

        {busy && <p className="mt-6 animate-pulse text-[17px] text-muted-foreground">{es ? "Revisando los datos de hoy…" : "Checking today's data…"}</p>}

        {ans && (
          <div className="mt-6" aria-live="polite">
            <p className="text-[15px] font-bold text-muted-foreground">“{ans.q}”</p>
            <p className="mt-2 text-[21px] font-bold leading-snug">{ans.text}</p>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <button onClick={() => (speaking ? (playing.current?.stop(), setSpeaking(false)) : speak(ans.text))} className="inline-flex min-h-[44px] items-center gap-2 rounded-full border-2 border-foreground px-4 text-[15px] font-bold hover:bg-foreground hover:text-white">
                <Icon name={speaking ? "stop" : "listen"} size={18} />
                {speaking ? (es ? "Detener" : "Stop") : es ? "Escuchar otra vez" : "Listen again"}
              </button>
              <button onClick={() => (setAns(null), setQ(""))} className="min-h-[44px] px-2 text-[15px] font-bold text-action underline underline-offset-4">
                {es ? "Otra pregunta" : "Another question"}
              </button>
            </div>
            <p className="mt-4 text-[14px] leading-snug text-muted-foreground">
              {es ? `Con la vista del satélite del ${dayMonth(lang, b.date)}${f ? " y el pronóstico de Open-Meteo" : ""}. ` : `From the satellite view of ${dayMonth(lang, b.date)}${f ? " and the Open-Meteo forecast" : ""}. `}
              {ans.ai ? (es ? "Redactado por IA (Gemini) solo con esos datos; el radar no mide profundidad." : "Written by AI (Gemini) from that data only; radar doesn't measure depth.") : es ? "Respuesta de la guía de hoy." : "Answer from today's guide."}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
