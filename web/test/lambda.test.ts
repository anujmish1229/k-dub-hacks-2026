import { afterEach, describe, expect, it } from "vitest";
import { handler, type Event } from "../server/lambda";

const ev = (over: Partial<Event> = {}): Event => ({
  rawPath: "/api/ai/summary",
  body: "{}",
  requestContext: { http: { method: "POST", sourceIp: "1.2.3.4" } },
  ...over,
});

describe("lambda handler", () => {
  const env = { ...process.env };
  afterEach(() => {
    process.env = { ...env };
  });

  it("answers preflight and refuses other methods", async () => {
    expect((await handler(ev({ requestContext: { http: { method: "OPTIONS" } } }))).statusCode).toBe(204);
    expect((await handler(ev({ requestContext: { http: { method: "GET" } } }))).statusCode).toBe(405);
  });

  it("refuses bodies over 12 KB and invalid JSON", async () => {
    expect((await handler(ev({ body: "x".repeat(13000) }))).statusCode).toBe(413);
    expect((await handler(ev({ body: "{not json" }))).statusCode).toBe(400);
  });

  it("checks base64 bodies after decoding", async () => {
    const big = Buffer.from(JSON.stringify({ q: "x".repeat(13000) })).toString("base64");
    expect((await handler(ev({ body: big, isBase64Encoded: true }))).statusCode).toBe(413);
  });

  it("refuses a page from another site when ALLOWED_ORIGIN is set", async () => {
    process.env.ALLOWED_ORIGIN = "https://townlens.example";
    const bad = await handler(ev({ headers: { origin: "https://evil.example" } }));
    expect(bad.statusCode).toBe(403);
    const ok = await handler(ev({ headers: { origin: "https://townlens.example" } }));
    expect(ok.statusCode).toBe(400); // passes the origin check, then fails validation of the empty body
    expect(ok.headers["Access-Control-Allow-Origin"]).toBe("https://townlens.example");
  });

  it("sets no-store and nosniff", async () => {
    const r = await handler(ev());
    expect(r.headers["Cache-Control"]).toBe("no-store");
    expect(r.headers["X-Content-Type-Options"]).toBe("nosniff");
  });
});
