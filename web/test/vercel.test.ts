import { afterEach, describe, expect, it } from "vitest";
import { clientIp, originAllowed, POST } from "../api/ai/[route]";

const URL_ = "https://town-lens.vercel.app/api/ai/ask";
const req = (headers: Record<string, string>, body = "{}") => new Request(URL_, { method: "POST", headers, body });

describe("Vercel AI function", () => {
  afterEach(() => {
    delete process.env.ALLOWED_ORIGINS;
  });

  it("lets the site itself and non-browser clients (the iPhone app) through", () => {
    expect(originAllowed(req({ origin: "https://town-lens.vercel.app" }))).toBe(true);
    expect(originAllowed(req({}))).toBe(true);
  });

  it("refuses other websites' pages", async () => {
    expect(originAllowed(req({ origin: "https://evil.example" }))).toBe(false);
    expect(originAllowed(req({ "sec-fetch-site": "cross-site" }))).toBe(false);
    const res = await POST(req({ origin: "https://evil.example" }));
    expect(res.status).toBe(403);
  });

  it("allows the origins listed in ALLOWED_ORIGINS", () => {
    process.env.ALLOWED_ORIGINS = "https://a.example, https://b.example/";
    expect(originAllowed(req({ origin: "https://b.example" }))).toBe(true);
    expect(originAllowed(req({ origin: "https://c.example" }))).toBe(false);
  });

  it("tells clients apart by the address Vercel saw, not one the client wrote", () => {
    expect(clientIp(req({ "x-real-ip": "203.0.113.7", "x-forwarded-for": "1.2.3.4" }))).toBe("203.0.113.7");
    expect(clientIp(req({ "x-forwarded-for": "198.51.100.2, 10.0.0.1" }))).toBe("198.51.100.2");
  });
});
