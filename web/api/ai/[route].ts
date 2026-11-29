// Vercel Function for /api/ai/summary, /api/ai/ask and /api/ai/speak. The work happens in server/ai.ts, shared
// with the Vite dev server and the AWS Lambda build; this file only adapts the request.
// Set GEMINI_API_KEY in the Vercel project's environment variables (a free key from aistudio.google.com).
// Optional: ALLOWED_ORIGINS, a comma-separated list of other sites allowed to call this from a browser.
import { handle, MAX_BODY_BYTES } from "../../server/ai.js";

export const config = { maxDuration: 30 };

const NO_STORE = { "Cache-Control": "no-store" };

/**
 * Refuse other websites' pages. A browser always sends Origin on a cross-site POST (and Sec-Fetch-Site), so another
 * site can't spend this key from its visitors' browsers. Requests with no Origin (the iPhone app, curl) pass: an
 * Origin header is easy to forge outside a browser, so the rate limits and the provider's quota are the ceiling there.
 */
export function originAllowed(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return request.headers.get("sec-fetch-site") !== "cross-site";
  const own = new URL(request.url).origin;
  const extra = (process.env.ALLOWED_ORIGINS ?? "")
    .split(",")
    .map((s) => s.trim().replace(/\/+$/, ""))
    .filter(Boolean);
  return origin === own || extra.includes(origin);
}

/** The client's address as Vercel's edge saw it (x-real-ip is set by Vercel and can't be supplied by the client). */
export function clientIp(request: Request): string {
  const h = request.headers;
  return h.get("x-real-ip")?.trim() || h.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() || h.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
}

export async function POST(request: Request): Promise<Response> {
  if (!originAllowed(request)) return Response.json({ error: "origin not allowed" }, { status: 403, headers: NO_STORE });
  const raw = await request.text();
  if (Buffer.byteLength(raw, "utf8") > MAX_BODY_BYTES) return Response.json({ error: "body too large" }, { status: 413, headers: NO_STORE });
  let body: unknown = null;
  try {
    body = JSON.parse(raw || "null");
  } catch {
    return Response.json({ error: "invalid JSON" }, { status: 400, headers: NO_STORE });
  }
  const out = await handle(new URL(request.url).pathname, body, { clientId: clientIp(request) });
  return Response.json(out.json, { status: out.status, headers: NO_STORE });
}
