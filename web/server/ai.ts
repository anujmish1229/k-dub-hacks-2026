// Server-side AI writer for Town Lens. Talks to Spur's AI API through an OpenAI-compatible
// /chat/completions endpoint, so the key never reaches the browser.
//
// Env (web/.env.local in dev, function env vars in production):
//   SPUR_API_BASE   e.g. https://<spur endpoint>/v1   (from the event's provider settings)
//   SPUR_API_KEY    your Spur API key
//   SPUR_MODEL      e.g. the GLM 5.3 or DeepSeek V4 Flash model id shown in the provider settings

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

export class NotConfigured extends Error {}

async function chat(messages: Msg[], maxTokens: number): Promise<string> {
  const cfg = config();
  if (!cfg) throw new NotConfigured("SPUR_API_BASE, SPUR_API_KEY and SPUR_MODEL are not set");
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
      { role: "user", content: `JSON: ${JSON.stringify(n)}\n\n${n.lang === "es" ? "Pregunta" : "Question"}: ${question.slice(0, 500)}` },
    ],
    260,
  );
}

/** Framework-free request handler: used by the Vite dev middleware and by the production function. */
export async function handle(path: string, body: unknown): Promise<{ status: number; json: unknown }> {
  try {
    const b = body as { numbers?: Numbers; question?: string };
    if (!b?.numbers) return { status: 400, json: { error: "numbers required" } };
    if (path.endsWith("/summary")) return { status: 200, json: { text: await summarize(b.numbers) } };
    if (path.endsWith("/ask")) {
      if (!b.question?.trim()) return { status: 400, json: { error: "question required" } };
      return { status: 200, json: { text: await answer(b.numbers, b.question) } };
    }
    return { status: 404, json: { error: "not found" } };
  } catch (e) {
    if (e instanceof NotConfigured) return { status: 501, json: { error: "ai_not_configured" } };
    return { status: 502, json: { error: "ai_failed", detail: String((e as Error).message).slice(0, 300) } };
  }
}
