// Server-side AI writer for Town Lens. Talks to Spur's AI API through an OpenAI-compatible
// /chat/completions endpoint, so the key never reaches the browser.
//
// Env (web/.env.local in dev, function env vars in production):
//   SPUR_API_BASE   e.g. https://<spur endpoint>/v1   (from the event's provider settings)
//   SPUR_API_KEY    your Spur API key
//   SPUR_MODEL      e.g. the GLM 5.3 or DeepSeek V4 Flash model id shown in the provider settings

import { defaultLimiter, type RateLimiter } from "./ratelimit";

export type Numbers = {
  lang: "es" | "en";
  passDate: string;
  previousPassDate?: string;
  satellite: string;
  totalWaterHa: number;
  openWaterHa: number;
  vegWaterHa: number;
  normalLowHa: number;
  normalHighHa: number;
  pctVsNormal: number;
  changeSincePreviousHa?: number;
  possibleDrainage: { id: string; hectares: number; since: string }[];
  validationF1?: number | null;
  sample: boolean;
};

type Msg = { role: "system" | "user" | "assistant"; content: string };

const RULES_ES = `Escribes para los vecinos de Caño Negro, Costa Rica, sobre el agua del humedal.
Reglas:
- Usa solo los números del JSON. No inventes cifras, causas, nombres, lugares ni fechas.
- Español sencillo, frases cortas, sin jerga técnica. Sin listas, sin títulos, sin emojis.
- Nunca digas cuánta profundidad tiene el agua ni que un lugar es "seguro": el radar no mide eso.
- Las zonas de posible drenaje no son una prueba: di que requieren verificación en campo. Nunca culpes a nadie.
- Si "sample" es true, termina con: "Estas cifras son de ejemplo."`;

const RULES_EN = `You write for residents of Caño Negro, Costa Rica, about the wetland's water.
Rules:
- Use only the numbers in the JSON. Do not invent figures, causes, names, places or dates.
- Plain English, short sentences, no jargon. No lists, headings or emojis.
- Never state water depth or call a place "safe": radar does not measure that.
- Possible drainage areas are not proof: say they need checking on the ground. Never blame anyone.
- If "sample" is true, end with: "These figures are sample values."`;

function config() {
  const base = process.env.SPUR_API_BASE?.replace(/\/+$/, "");
  const key = process.env.SPUR_API_KEY;
  const model = process.env.SPUR_MODEL;
  return base && key && model ? { base, key, model } : null;
}

async function chat(messages: Msg[], maxTokens: number): Promise<string> {
  const cfg = config();
  if (!cfg) throw new Error("SPUR_API_BASE, SPUR_API_KEY and SPUR_MODEL are not set");
  const res = await fetch(`${cfg.base}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${cfg.key}` },
    body: JSON.stringify({ model: cfg.model, messages, temperature: 0.2, max_tokens: maxTokens }),
    signal: AbortSignal.timeout(25_000),
  });
  if (!res.ok) throw new Error(`AI provider returned ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  const text = data.choices?.[0]?.message?.content?.trim();
  if (!text) throw new Error("AI provider returned no text");
  // some models wrap reasoning in <think> tags; residents never see it
  return text.replace(/<think>[\s\S]*?<\/think>/g, "").trim();
}

export function summarize(n: Numbers) {
  const rules = n.lang === "es" ? RULES_ES : RULES_EN;
  const ask =
    n.lang === "es"
      ? "Escribe 2 o 3 frases: cómo está el humedal comparado con lo normal, qué cambió desde la pasada anterior, y si hay zonas de posible drenaje."
      : "Write 2 or 3 sentences: how the wetland compares with normal, what changed since the previous pass, and whether there are possible drainage areas.";
  return chat(
    [
      { role: "system", content: rules },
      { role: "user", content: `${ask}\n\n${JSON.stringify(n)}` },
    ],
    220,
  );
}

export function answer(n: Numbers, question: string) {
  const rules = n.lang === "es" ? RULES_ES : RULES_EN;
  const extra =
    n.lang === "es"
      ? 'Responde la pregunta en 1 a 3 frases. Si los números no permiten responderla, dilo claramente y sugiere a quién preguntar (SINAC o la asociación comunal), sin inventar datos de contacto.'
      : "Answer the question in 1 to 3 sentences. If the numbers cannot answer it, say so plainly and suggest who to ask (SINAC or the community association), without inventing contact details.";
  return chat(
    [
      { role: "system", content: `${rules}\n${extra}` },
      { role: "user", content: `JSON: ${JSON.stringify(n)}\n\n${n.lang === "es" ? "Pregunta" : "Question"}: ${question}` },
    ],
    260,
  );
}

export const MAX_BODY_BYTES = 8 * 1024;
const MAX_QUESTION = 500;
const MAX_FLAGS = 50; // the detector has no cap; the 8 KB body limit bounds the rest

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const SATELLITE = /^NISAR L-band, track \d{1,3}[AD]$/;
const FLAG_ID = /^[A-Z]{1,4}-\d{1,4}$/;

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isNum = (v: unknown, lo: number, hi: number): v is number => typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi;
const isDate = (v: unknown): v is string => typeof v === "string" && DATE.test(v);
const HA = 10_000_000; // ~100x the largest site (about 106,000 ha); rejects nonsense, not real values

/**
 * Accept only the exact shape the app sends, and rebuild it field by field, so a caller can't put free text
 * (a prompt) or a huge payload into what the model reads. Returns null when anything is off.
 */
export function validateNumbers(v: unknown): Numbers | null {
  if (!isObj(v)) return null;
  if (v.lang !== "es" && v.lang !== "en") return null;
  if (!isDate(v.passDate)) return null;
  if (v.previousPassDate !== undefined && !isDate(v.previousPassDate)) return null;
  if (typeof v.satellite !== "string" || !SATELLITE.test(v.satellite)) return null;
  for (const k of ["totalWaterHa", "openWaterHa", "vegWaterHa", "normalLowHa", "normalHighHa"] as const)
    if (!isNum(v[k], 0, HA)) return null;
  if (!isNum(v.pctVsNormal, -10_000, 10_000)) return null;
  if (v.changeSincePreviousHa !== undefined && !isNum(v.changeSincePreviousHa, -HA, HA)) return null;
  if (v.validationF1 !== undefined && v.validationF1 !== null && !isNum(v.validationF1, 0, 1)) return null;
  if (typeof v.sample !== "boolean") return null;
  if (!Array.isArray(v.possibleDrainage) || v.possibleDrainage.length > MAX_FLAGS) return null;
  const drainage: Numbers["possibleDrainage"] = [];
  for (const d of v.possibleDrainage) {
    if (!isObj(d) || typeof d.id !== "string" || !FLAG_ID.test(d.id) || !isNum(d.hectares, 0, HA) || !isDate(d.since)) return null;
    drainage.push({ id: d.id, hectares: d.hectares, since: d.since });
  }
  return {
    lang: v.lang,
    passDate: v.passDate,
    previousPassDate: v.previousPassDate as string | undefined,
    satellite: v.satellite,
    totalWaterHa: v.totalWaterHa as number,
    openWaterHa: v.openWaterHa as number,
    vegWaterHa: v.vegWaterHa as number,
    normalLowHa: v.normalLowHa as number,
    normalHighHa: v.normalHighHa as number,
    pctVsNormal: v.pctVsNormal,
    changeSincePreviousHa: v.changeSincePreviousHa as number | undefined,
    possibleDrainage: drainage,
    validationF1: v.validationF1 as number | null | undefined,
    sample: v.sample,
  };
}

/** A resident's question: one line of plain text, control characters removed. */
export function cleanQuestion(q: unknown): string | null {
  if (typeof q !== "string") return null;
  // eslint-disable-next-line no-control-regex -- stripping control characters is the point
  const t = q.replace(/[\u0000-\u001f\u007f]+/g, " ").trim();
  if (!t || t.length > MAX_QUESTION) return null;
  return t;
}

type Out = { status: number; json: unknown };

/** Framework-free request handler: used by the Vite dev middleware and by the production function. */
export async function handle(path: string, body: unknown, opts: { clientId?: string; limiter?: RateLimiter } = {}): Promise<Out> {
  const route = path.endsWith("/summary") ? "summary" : path.endsWith("/ask") ? "ask" : null;
  if (!route) return { status: 404, json: { error: "not found" } };
  const b = isObj(body) ? body : {};
  const numbers = validateNumbers(b.numbers);
  if (!numbers) return { status: 400, json: { error: "invalid numbers" } };
  const question = route === "ask" ? cleanQuestion(b.question) : null;
  if (route === "ask" && !question) return { status: 400, json: { error: "question required (1-500 characters)" } };
  if (!config()) return { status: 501, json: { error: "ai_not_configured" } };
  // count only well-formed requests, after the cheap checks
  if (!(opts.limiter ?? defaultLimiter).allow(opts.clientId ?? "unknown")) return { status: 429, json: { error: "rate_limited" } };
  try {
    const text = route === "summary" ? await summarize(numbers) : await answer(numbers, question!);
    return { status: 200, json: { text } };
  } catch (e) {
    // the provider's message stays in the server log; the browser only learns that it failed
    console.error("[ai] provider call failed:", e instanceof Error ? e.message : e);
    return { status: 502, json: { error: "ai_failed" } };
  }
}
