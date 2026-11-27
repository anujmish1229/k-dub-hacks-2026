// AWS Lambda entry for the AI route (Function URL or API Gateway HTTP API, payload v2).
// Build:  npm run build:lambda   ->  dist-lambda/index.mjs  (Node 20+ runtime, handler: index.handler)
// Env:    SPUR_API_BASE, SPUR_API_KEY, SPUR_MODEL, and ALLOWED_ORIGIN (the site's URL) if the site is on another domain.
import { handle } from "./ai";

type Event = {
  rawPath?: string;
  body?: string | null;
  isBase64Encoded?: boolean;
  requestContext?: { http?: { method?: string } };
};

export async function handler(event: Event) {
  const origin = process.env.ALLOWED_ORIGIN ?? "";
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (origin) {
    headers["Access-Control-Allow-Origin"] = origin;
    headers["Access-Control-Allow-Methods"] = "POST, OPTIONS";
    headers["Access-Control-Allow-Headers"] = "Content-Type";
  }
  const method = event.requestContext?.http?.method ?? "POST";
  if (method === "OPTIONS") return { statusCode: 204, headers, body: "" };
  if (method !== "POST") return { statusCode: 405, headers, body: "" };

  let body: unknown = null;
  try {
    const raw = event.isBase64Encoded ? Buffer.from(event.body ?? "", "base64").toString("utf8") : event.body ?? "";
    body = JSON.parse(raw || "null");
  } catch {
    /* handle() answers 400 */
  }
  const out = await handle(event.rawPath ?? "", body);
  return { statusCode: out.status, headers, body: JSON.stringify(out.json) };
}
