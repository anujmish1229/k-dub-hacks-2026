// AWS Lambda entry for the AI route (Function URL or API Gateway HTTP API, payload v2).
// Build:  npm run build:lambda   ->  dist-lambda/index.mjs  (Node 20+ runtime, handler: index.handler)
// Env:    SPUR_API_BASE, SPUR_API_KEY, SPUR_MODEL;
//         ALLOWED_ORIGIN (the site's URL) if the site is on another domain;
//         TRUST_FORWARDED_FOR=1 only when the function sits behind CloudFront (so clients are told apart by their IP);
//         AI_RATE_PER_MINUTE, AI_RATE_PER_HOUR_GLOBAL to tune the in-memory limits.
// The real cost ceiling is the function's reserved concurrency and the provider's spending cap (web/README.md).
import { handle, MAX_BODY_BYTES } from "./ai";

export type Event = {
  rawPath?: string;
  body?: string | null;
  isBase64Encoded?: boolean;
  headers?: Record<string, string | undefined>;
  requestContext?: { http?: { method?: string; sourceIp?: string } };
};

const SECURITY_HEADERS = {
  "Content-Type": "application/json",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
};

function clientId(event: Event): string {
  if (process.env.TRUST_FORWARDED_FOR === "1") {
    // CloudFront appends the viewer's address; the first hop is the original client
    const xff = event.headers?.["x-forwarded-for"]?.split(",")[0]?.trim();
    if (xff) return xff;
  }
  return event.requestContext?.http?.sourceIp ?? "unknown";
}

export async function handler(event: Event) {
  const allowed = process.env.ALLOWED_ORIGIN ?? "";
  const headers: Record<string, string> = { ...SECURITY_HEADERS };
  if (allowed) {
    headers["Access-Control-Allow-Origin"] = allowed;
    headers["Access-Control-Allow-Methods"] = "POST, OPTIONS";
    headers["Access-Control-Allow-Headers"] = "Content-Type";
    headers["Vary"] = "Origin";
  }
  const reply = (statusCode: number, json?: unknown) => ({ statusCode, headers, body: json === undefined ? "" : JSON.stringify(json) });

  const method = event.requestContext?.http?.method ?? "POST";
  if (method === "OPTIONS") return reply(204);
  if (method !== "POST") return reply(405, { error: "method not allowed" });

  // browsers always send Origin on a cross-site POST; refuse other sites' pages outright
  const origin = event.headers?.origin;
  if (allowed && origin && origin !== allowed) return reply(403, { error: "origin not allowed" });

  const raw = event.isBase64Encoded ? Buffer.from(event.body ?? "", "base64").toString("utf8") : (event.body ?? "");
  if (Buffer.byteLength(raw, "utf8") > MAX_BODY_BYTES) return reply(413, { error: "body too large" });

  let body: unknown = null;
  try {
    body = JSON.parse(raw || "null");
  } catch {
    return reply(400, { error: "invalid JSON" });
  }
  const out = await handle(event.rawPath ?? "", body, { clientId: clientId(event) });
  return reply(out.status, out.json);
}
