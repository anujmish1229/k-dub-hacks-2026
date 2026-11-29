import { describe, expect, it } from "vitest";
import { rainSpell, type Forecast } from "../src/resident/forecast";

// 24 hours from 11:00, with the chance of rain for each hour
const forecast = (pops: number[]): Forecast => ({
  provider: "Open-Meteo",
  fetchedAt: "2026-11-29T17:05:00Z",
  now: { time: "2026-11-29T11:00", temp: 29, code: 51, wind: 10, windDir: 90 },
  hours: pops.map((pop, i) => {
    const t = new Date(Date.UTC(2026, 10, 29, 11 + i));
    return { time: t.toISOString().slice(0, 16), temp: 28, pop, rainMm: 0, code: 51, wind: 10, windDir: 90 };
  }),
});

describe("rainSpell", () => {
  it("stops at the first dry hour instead of running into tomorrow's rain", () => {
    // 29 Nov 2026: wet 11:00-16:00, dry evening, wet again the next morning (the "11 AM to 10 AM" bug)
    const pops = [79, 92, 100, 100, 96, 68, 29, 0, 0, 0, 0, 0, 1, 4, 6, 8, 11, 14, 17, 20, 24, 29, 34, 59];
    expect(rainSpell(forecast(pops))).toEqual({ from: "2026-11-29T11:00", to: "2026-11-29T16:00", max: 100 });
  });

  it("starts the spell at the first wet hour", () => {
    const pops = [10, 20, 60, 80, 30, ...Array(19).fill(0)];
    expect(rainSpell(forecast(pops))).toEqual({ from: "2026-11-29T13:00", to: "2026-11-29T14:00", max: 80 });
  });

  it("is null when no hour reaches 50%", () => {
    expect(rainSpell(forecast(Array(24).fill(40)))).toBeNull();
  });
});
