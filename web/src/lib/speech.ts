// Speech for the residents' side, free end to end:
// - say(): a natural voice from Gemini's text-to-speech (/api/ai/speak), cached per text; when that isn't set up
//   or fails, the device's own voice (speechSynthesis), so Listen always works.
// - hear(): speech to text with the browser's own recognizer (Chrome, Edge, Safari), in Costa Rican Spanish.
import type { Lang } from "../i18n";

const cache = new Map<string, Promise<string | null>>();

/** 16-bit mono PCM (base64) -> a playable WAV object URL */
function wavUrl(b64: string, rate: number): string {
  const pcm = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  const head = new DataView(new ArrayBuffer(44));
  const w = (o: number, s: string) => [...s].forEach((c, i) => head.setUint8(o + i, c.charCodeAt(0)));
  w(0, "RIFF");
  head.setUint32(4, 36 + pcm.length, true);
  w(8, "WAVE");
  w(12, "fmt ");
  head.setUint32(16, 16, true);
  head.setUint16(20, 1, true);
  head.setUint16(22, 1, true);
  head.setUint32(24, rate, true);
  head.setUint32(28, rate * 2, true);
  head.setUint16(32, 2, true);
  head.setUint16(34, 16, true);
  w(36, "data");
  head.setUint32(40, pcm.length, true);
  return URL.createObjectURL(new Blob([head, pcm], { type: "audio/wav" }));
}

function neural(text: string, lang: Lang): Promise<string | null> {
  const k = `${lang}:${text}`;
  if (!cache.has(k))
    cache.set(
      k,
      fetch(`${import.meta.env.VITE_AI_BASE ?? ""}/api/ai/speak`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: text.slice(0, 900), lang }),
      })
        .then((r) => (r.ok ? (r.json() as Promise<{ audio?: string; rate?: number }>) : null))
        .then((d) => (d?.audio ? wavUrl(d.audio, d.rate ?? 24000) : null))
        .catch(() => null)
        .then((u) => {
          if (!u) cache.delete(k); // try again next time
          return u;
        }),
    );
  return cache.get(k)!;
}

export type Playing = { stop: () => void; done: Promise<void> };

/** Read text aloud. Resolves once playback has started (or failed); `done` settles when it ends. */
export async function say(text: string, lang: Lang): Promise<Playing> {
  const url = await neural(text, lang);
  if (url) {
    const a = new Audio(url);
    const done = new Promise<void>((res) => {
      a.onended = () => res();
      a.onerror = () => res();
    });
    try {
      await a.play();
      return { stop: () => (a.pause(), a.dispatchEvent(new Event("ended"))), done };
    } catch {
      /* autoplay refused: fall through to the device voice */
    }
  }
  const synth = window.speechSynthesis;
  if (!synth) return { stop: () => {}, done: Promise.resolve() };
  synth.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = lang === "es" ? "es-CR" : "en-US";
  u.rate = 0.95;
  const done = new Promise<void>((res) => {
    u.onend = () => res();
    u.onerror = () => res();
  });
  synth.speak(u);
  return { stop: () => synth.cancel(), done };
}

type Recognizer = {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
};

function recognizer(): (new () => Recognizer) | null {
  const w = window as unknown as { SpeechRecognition?: new () => Recognizer; webkitSpeechRecognition?: new () => Recognizer };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}
export const canHear = () => !!recognizer();

/** Listen for one spoken question. `partial` gets the words as they come; resolves with the final text. */
export function hear(lang: Lang, partial: (t: string) => void): { result: Promise<string>; stop: () => void } {
  const R = recognizer();
  if (!R) return { result: Promise.reject(new Error("unsupported")), stop: () => {} };
  const r = new R();
  r.lang = lang === "es" ? "es-CR" : "en-US";
  r.interimResults = true;
  r.maxAlternatives = 1;
  let text = "";
  const result = new Promise<string>((res, rej) => {
    r.onresult = (e) => {
      text = Array.from(e.results)
        .map((x) => x[0].transcript)
        .join(" ")
        .trim();
      partial(text);
    };
    r.onerror = (e) => (e.error === "no-speech" ? res("") : rej(new Error(e.error)));
    r.onend = () => res(text);
  });
  r.start();
  return { result, stop: () => r.stop() };
}
