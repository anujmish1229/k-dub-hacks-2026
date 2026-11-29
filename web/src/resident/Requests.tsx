// /hoy/requests: send what you see to the refuge office, and follow what happens to it. Unlike Community's private
// notes, this one leaves the phone, so it's only sent when you press Send and are signed in. Say it out loud (many
// people here would rather talk than type), add a photo if you like, tap where it is. The office gets a draft job
// at once; you see it move: received, someone's going, checked, and the office's answer.
import { useEffect, useState } from "react";
import { api, fileToDataUrl, useMe } from "../ops/api";
import { REQUEST_KINDS, REQUEST_NAME, tr, type RequestKind } from "../ops/model";
import type { Request } from "../ops/types";
import { useRecorder } from "../ops/voice";
import { VILLAGE, dayMonth, placeName } from "./guidance";
import { useR } from "./ResidentApp";
import { Loading } from "./Today";
import { fromQuery } from "./Places";
import { Button, Card, SdgChips, SiteMap } from "./ui";

const STEPS = [
  { kinds: ["created"], es: "Recibido", en: "Received" },
  { kinds: ["approved"], es: "La oficina lo tomó", en: "The office took it on" },
  { kinds: ["accepted"], es: "Alguien va a ir", en: "Someone is going" },
  { kinds: ["en_route", "on_site"], es: "En el campo", en: "In the field" },
  { kinds: ["done", "verified"], es: "Revisado", en: "Checked" },
];

export default function Requests() {
  const { lang, b } = useR();
  const es = lang === "es";
  const me = useMe();
  const q = new URLSearchParams(window.location.search);
  const [kind, setKind] = useState<RequestKind | null>((REQUEST_KINDS as readonly string[]).includes(q.get("kind") ?? "") ? (q.get("kind") as RequestKind) : null);
  const [at, setAt] = useState<[number, number] | null>(fromQuery());
  const [text, setText] = useState(q.get("text") ?? "");
  const [transcript, setTranscript] = useState("");
  const [place, setPlace] = useState("");
  const [photo, setPhoto] = useState<string | null>(null);
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [voiceMsg, setVoiceMsg] = useState<string | null>(null);
  const [mine, setMine] = useState<{ requests: Request[]; steps: Record<string, { kind: string; at: string }[]> } | null>(null);
  const rec = useRecorder();

  const load = () => api<typeof mine>("requests").then(setMine, () => setMine({ requests: [], steps: {} }));
  useEffect(() => {
    if (me?.role === "resident") load();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once signed in
  }, [me]);

  if (!b || me === undefined) return <Loading lang={lang} />;

  const signIn = () => api("login", { as: "resident" }).then(() => window.location.reload());
  const talk = async () => {
    setVoiceMsg(null);
    if (rec.state === "recording") return rec.stop();
    const wav = await rec.start();
    if (!wav) return setVoiceMsg(es ? "No se pudo usar el micrófono. Escríbalo." : "Couldn't use the microphone. Type it instead.");
    try {
      const r = await api<{ transcript: string; kind: RequestKind; place: string }>("voice", { audio: wav, purpose: "request", lang });
      setTranscript(r.transcript);
      setText((t) => t || r.transcript);
      setKind((k) => k ?? r.kind);
      if (r.place) setPlace(r.place);
    } catch (e) {
      const code = (e as Error).message;
      setVoiceMsg(
        code === "too_short" || code === "no_speech"
          ? es ? "No se oyó nada. Hable un poco más cerca del teléfono." : "Nothing was heard. Speak a little closer to the phone."
          : es ? "No se pudo entender la nota de voz. Escríbalo, o pruebe otra vez." : "Couldn't make out the voice note. Type it, or try again.",
      );
    }
  };
  const sendIt = async () => {
    if (!kind || !at) return;
    setState("sending");
    try {
      await api("requests", { kind, at, text, transcript, place: place || placeName(at)[lang], photo: photo ?? undefined });
      setState("sent");
      setText("");
      setTranscript("");
      setPhoto(null);
      setKind(null);
      load();
    } catch {
      setState("error");
    }
  };

  return (
    <div className="mx-auto max-w-[760px] space-y-6">
      <div>
        <h1 className="text-[30px] font-bold leading-tight md:text-[38px]">{es ? "Avisarle a la oficina del refugio" : "Tell the refuge office"}</h1>
        <p className="mt-2 text-[17px] text-muted-foreground">
          {es
            ? "Lo que usted ve llega a la oficina como un trabajo para el personal del refugio o de la ASADA. Usted ve cuando alguien va y qué encontró."
            : "What you see reaches the office as a job for the refuge's or the ASADA's crew. You'll see when someone goes and what they found."}
        </p>
        <SdgChips lang={lang} sdg={["6.b", "6.1", "6.6"]} className="mt-3" />
      </div>

      {me?.role !== "resident" ? (
        <Card className="p-5">
          <p className="text-[17px]">{es ? "Para mandarlo hace falta una cuenta, así la oficina le puede responder. Sus notas privadas siguen solo en este teléfono." : "Sending needs an account, so the office can answer you. Your private notes stay on this phone."}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button onClick={signIn}>{es ? "Entrar como vecina de demostración" : "Sign in as the demo resident"}</Button>
            <a href="/login?next=/hoy/requests" className="inline-flex min-h-[48px] items-center rounded-full border border-border-strong px-4 text-[16px] font-bold hover:bg-secondary">
              {es ? "Tengo un código" : "I have a code"}
            </a>
          </div>
        </Card>
      ) : (
        <>
          <Card className="space-y-5 p-5">
            <p className="text-[15px] text-muted-foreground">{es ? `Usted entró como ${me.name.replace(" (demo)", "")}.` : `Signed in as ${me.name.replace(" (demo)", "")}.`}</p>
            <button type="button" onClick={talk} disabled={rec.state === "working"} className={`flex w-full items-center justify-center gap-3 rounded-2xl px-4 py-5 text-[19px] font-bold text-white ${rec.state === "recording" ? "bg-danger" : "bg-action hover:bg-action-deep"} disabled:opacity-60`}>
              <svg viewBox="0 0 24 24" className="size-7" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                <rect x="9" y="3" width="6" height="11" rx="3" />
                <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
              </svg>
              {rec.state === "recording" ? (es ? `Grabando ${rec.seconds} s: toque para terminar` : `Recording ${rec.seconds} s: tap to finish`) : rec.state === "working" ? (es ? "Escuchando…" : "Listening…") : es ? "Contarlo hablando" : "Say it out loud"}
            </button>
            {voiceMsg && <p className="text-[15px] text-danger">{voiceMsg}</p>}
            {transcript && <p className="rounded-xl bg-panel-2 p-3 text-[15px] italic">“{transcript}”</p>}

            <div>
              <div className="mb-2 text-[17px] font-bold">{es ? "¿Qué pasa?" : "What's happening?"}</div>
              <div className="grid gap-2 sm:grid-cols-2">
                {REQUEST_KINDS.map((k) => (
                  <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)} className={`min-h-[52px] rounded-2xl border px-4 text-left text-[16px] ${kind === k ? "border-foreground bg-secondary font-bold" : "border-border hover:border-border-strong"}`}>
                    {tr(lang, REQUEST_NAME[k])}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="mb-2 text-[17px] font-bold">{es ? "¿Dónde?" : "Where?"}</div>
              <SiteMap
                base={b.baseMap}
                markers={[{ id: "village", at: VILLAGE, label: "Caño Negro", tone: "village" }, ...(at ? [{ id: "spot", at, label: es ? "Aquí" : "Here", tone: "focus" as const }] : [])]}
                onPick={setAt}
                alt={es ? "Toque el mapa donde es" : "Tap the map where it is"}
                lang={lang}
              />
              <div className="mt-2 flex flex-wrap items-center gap-3 text-[15px]">
                <button
                  type="button"
                  className="underline"
                  onClick={() => navigator.geolocation?.getCurrentPosition((p) => setAt([p.coords.longitude, p.coords.latitude]), () => setVoiceMsg(es ? "No se pudo obtener su ubicación: toque el mapa." : "Couldn't get your location: tap the map."))}
                >
                  {es ? "Estoy ahí: usar mi ubicación" : "I'm there: use my location"}
                </button>
                {at && <span className="text-muted-foreground">{placeName(at)[lang]}</span>}
              </div>
            </div>

            <label className="block">
              <span className="mb-2 block text-[17px] font-bold">{es ? "Cuéntelo (si quiere)" : "Describe it (optional)"}</span>
              <textarea value={text} onChange={(e) => setText(e.target.value)} className="min-h-[90px] w-full rounded-2xl border border-border-strong bg-panel p-3 text-[16px]" />
            </label>
            <label className="flex min-h-[52px] cursor-pointer items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-border-strong text-[16px] font-bold hover:border-foreground">
              {photo ? <img src={photo} alt="" className="h-24 rounded-lg object-cover" /> : es ? "Agregar una foto" : "Add a photo"}
              <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={async (e) => e.target.files?.[0] && setPhoto(await fileToDataUrl(e.target.files[0], 1000))} />
            </label>
            <p className="text-[14px] text-muted-foreground">{es ? "Diga lo que ve, no quién lo hizo. Solo la oficina y quien vaya a revisarlo ven su reporte y su ubicación." : "Say what you see, not who did it. Only the office and whoever goes to check see your report and its location."}</p>
            <Button onClick={sendIt} disabled={!kind || !at || state === "sending" || (!text.trim() && !transcript && !photo)} className="w-full">
              {state === "sending" ? (es ? "Mandando…" : "Sending…") : es ? "Mandar a la oficina" : "Send to the office"}
            </Button>
            {state === "sent" && <p className="rounded-xl bg-action-wash p-3 text-[16px]">{es ? "Listo: la oficina ya lo tiene. Abajo puede ver cómo avanza." : "Done: the office has it. You can follow it below."}</p>}
            {state === "error" && <p className="text-[15px] text-danger">{es ? "No se pudo mandar. Revise la señal y pruebe otra vez." : "Couldn't send it. Check your signal and try again."}</p>}
          </Card>

          <section>
            <h2 className="text-[22px] font-bold">{es ? "Mis reportes" : "My reports"}</h2>
            {!mine ? (
              <Loading lang={lang} />
            ) : mine.requests.length ? (
              <ul className="mt-3 space-y-3">
                {mine.requests.map((r) => {
                  const steps = r.jobId ? (mine.steps[r.jobId] ?? []) : [];
                  const reached = STEPS.map((s) => steps.find((e) => s.kinds.includes(e.kind)));
                  const last = reached.reduce((n, x, i) => (x ? i : n), -1);
                  return (
                    <li key={r.id}>
                      <Card className="p-4">
                        <div className="flex flex-wrap items-baseline gap-2">
                          <span className="text-[17px] font-bold">{tr(lang, REQUEST_NAME[r.kind as RequestKind] ?? REQUEST_NAME.other)}</span>
                          <span className="text-[14px] text-muted-foreground">
                            {r.place}, {dayMonth(lang, r.createdAt.slice(0, 10))}
                          </span>
                        </div>
                        {(r.text || r.transcript) && <p className="mt-1 text-[15px] text-muted-foreground">{r.text || r.transcript}</p>}
                        {r.status === "declined" ? (
                          <p className="mt-3 text-[15px]">{es ? "La oficina respondió:" : "The office answered:"} {r.answer}</p>
                        ) : (
                          <ol className="mt-3 flex flex-wrap gap-x-1 gap-y-2" aria-label={es ? "Cómo va" : "Progress"}>
                            {STEPS.map((s, i) => (
                              <li key={s.en} className="flex items-center gap-1">
                                <span className={`rounded-full px-2.5 py-1 text-[13px] font-bold ${i <= last ? "bg-action text-white" : "bg-secondary text-faint"}`}>
                                  {s[lang]}
                                  {reached[i] && <span className="ml-1 font-normal opacity-85">{dayMonth(lang, reached[i]!.at.slice(0, 10))}</span>}
                                </span>
                                {i < STEPS.length - 1 && <span className="text-faint" aria-hidden>→</span>}
                              </li>
                            ))}
                          </ol>
                        )}
                        {r.answer && r.status === "closed" && <p className="mt-3 rounded-xl bg-action-wash p-3 text-[15px]">{es ? "La oficina: " : "The office: "}{r.answer}</p>}
                      </Card>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="mt-2 text-muted-foreground">{es ? "Todavía no ha mandado ninguno." : "You haven't sent any yet."}</p>
            )}
          </section>
        </>
      )}
    </div>
  );
}
