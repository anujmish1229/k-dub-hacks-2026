import { afterEach, describe, expect, it, vi } from "vitest";
import { readShared, shareUrl } from "../src/lib/share";

const at = (hash: string) => vi.stubGlobal("window", { location: { origin: "https://townlens.example", hash } });

describe("share links", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("round-trips a view", () => {
    at("");
    const url = shareUrl({ pass: "P1", view: "result", tool: "area", A: [[-84.7, 10.9], [-84.71, 10.91]], month: "2026-11", show: "change" });
    at(new URL(url).hash);
    expect(readShared()).toMatchObject({ pass: "P1", view: "result", tool: "area", A: [[-84.7, 10.9], [-84.71, 10.91]], month: "2026-11", show: "change" });
  });

  it("ignores values outside the allowed lists and bad coordinates", () => {
    at("#v=<script>&t=nope&w=x&a=1,2;foo;3,bar&f=NaN,1");
    const s = readShared();
    expect(s.view).toBeUndefined();
    expect(s.tool).toBeUndefined();
    expect(s.show).toBeUndefined();
    expect(s.A).toEqual([[1, 2]]);
    expect(s.flowFrom).toBeUndefined();
  });

  it("thins long rings so links stay short", () => {
    at("");
    const ring = Array.from({ length: 1000 }, (_, i) => [-84 - i / 1e4, 10] as [number, number]);
    const url = shareUrl({ A: ring });
    at(new URL(url).hash);
    expect(readShared().A!.length).toBeLessThanOrEqual(121);
  });
});
