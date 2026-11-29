// Vercel Function for the field office, /api/ops/<route>. The work happens in server/ops/handle.ts, shared with
// the Vite dev server; this file only adapts the request. Set DATABASE_URL (Neon, from the project's Storage tab)
// for data that lasts; without it the function uses an in-memory Postgres seeded with the demo.
import { handleOps, MAX_OPS_BODY } from "../../server/ops/handle.js";

export const config = { maxDuration: 60 };

async function run(request: Request): Promise<Response> {
  const url = new URL(request.url);
  let body: unknown = null;
  if (request.method === "POST") {
    if (!(request.headers.get("content-type") ?? "").includes("application/json")) return Response.json({ error: "json only" }, { status: 415 });
    const raw = await request.text();
    if (Buffer.byteLength(raw, "utf8") > MAX_OPS_BODY) return Response.json({ error: "body too large" }, { status: 413 });
    try {
      body = JSON.parse(raw || "null");
    } catch {
      return Response.json({ error: "invalid JSON" }, { status: 400 });
    }
  }
  const clientId = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const out = await handleOps(request.method, url.pathname, url.searchParams, body, request.headers.get("cookie"), clientId, url.protocol === "https:" || !!process.env.VERCEL);
  const headers = new Headers({ "Cache-Control": "no-store" });
  if (out.cookie) headers.set("Set-Cookie", out.cookie);
  return Response.json(out.json, { status: out.status, headers });
}

export const GET = run;
export const POST = run;
