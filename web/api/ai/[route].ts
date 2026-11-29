// Vercel Function for /api/ai/summary, /api/ai/ask and /api/ai/speak. The work happens in server/ai.ts, shared
// with the Vite dev server and the AWS Lambda build; this file only adapts the request.
// Set GEMINI_API_KEY in the Vercel project's environment variables (a free key from aistudio.google.com).
import { handle, MAX_BODY_BYTES } from "../../server/ai.js";

export const config = { maxDuration: 30 };

export async function POST(request: Request): Promise<Response> {
  const raw = await request.text();
  if (Buffer.byteLength(raw, "utf8") > MAX_BODY_BYTES) return Response.json({ error: "body too large" }, { status: 413 });
  let body: unknown = null;
  try {
    body = JSON.parse(raw || "null");
  } catch {
    return Response.json({ error: "invalid JSON" }, { status: 400 });
  }
  // Vercel sets x-forwarded-for to the client's address
  const clientId = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const out = await handle(new URL(request.url).pathname, body, { clientId });
  return Response.json(out.json, { status: out.status, headers: { "Cache-Control": "no-store" } });
}
