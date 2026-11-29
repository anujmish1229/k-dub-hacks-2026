// What the field office plans around: the week's weather at the refuge (Open-Meteo, daily) and, for each boat job,
// whether this pass's water map shows water near it (the residents' guide's own water fields).
import { useEffect, useState } from "react";
import { VILLAGE, spotFacts, loadBriefing } from "../resident/guidance";
import type { AccessFact, DayWeather } from "./model";
import type { Job } from "./types";

const URL_ =
  "https://api.open-meteo.com/v1/forecast?" +
  new URLSearchParams({
    latitude: String(VILLAGE[1]),
    longitude: String(VILLAGE[0]),
    daily: "weather_code,precipitation_probability_max,wind_speed_10m_max,temperature_2m_max,precipitation_sum",
    timezone: "America/Costa_Rica",
    forecast_days: "7",
  });

let week: Promise<DayWeather[]> | null = null;
export function loadWeek(): Promise<DayWeather[]> {
  return (week ??= fetch(URL_)
    .then((r) => (r.ok ? r.json() : null))
    .then((j: { daily?: Record<string, (number | string)[]> } | null) => {
      const d = j?.daily;
      if (!d?.time) return [];
      return (d.time as string[]).map((date, i) => ({
        date,
        code: Number(d.weather_code[i]),
        popMax: Number(d.precipitation_probability_max[i] ?? 0),
        windMax: Number(d.wind_speed_10m_max[i] ?? 0),
        tMax: Number(d.temperature_2m_max[i] ?? 0),
        rainMm: Number(d.precipitation_sum[i] ?? 0),
      }));
    })
    .catch(() => {
      week = null;
      return [];
    }));
}

export function useWeek() {
  const [w, setW] = useState<DayWeather[] | null>(null);
  useEffect(() => {
    loadWeek().then(setW);
  }, []);
  return w;
}

/** a boat can reach it when this pass shows water within 400 m (radar never says how deep: "passable" is a guess) */
const BOAT_KM = 0.4;
export async function accessFacts(jobs: Job[]): Promise<Record<string, AccessFact>> {
  const out: Record<string, AccessFact> = {};
  for (const j of jobs) {
    if (j.access !== "boat") continue;
    const f = await spotFacts(j.at).catch(() => null);
    if (!f || !f.inside) continue;
    const km = f.here === 1 || f.here === 2 ? 0 : (f.nearest.now?.km ?? null);
    out[j.id] = { boatOk: km !== null && km <= BOAT_KM, waterKm: km };
  }
  return out;
}

export function useAccess(jobs: Job[] | null) {
  const [a, setA] = useState<Record<string, AccessFact> | null>(null);
  const key = jobs?.map((j) => `${j.id}:${j.access}:${j.at.join(",")}`).join("|") ?? "";
  useEffect(() => {
    if (!jobs) return;
    let live = true;
    accessFacts(jobs).then((x) => live && setA(x));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed on what matters
  }, [key]);
  return a;
}

/** the lagoon dropping since the previous pass on the same track: boat access is closing */
export function useDropping() {
  const [d, setD] = useState<{ dropping: boolean; pct: number | null; date: string } | null>(null);
  useEffect(() => {
    loadBriefing().then((b) => b && setD({ dropping: b.trend?.dir === "falling", pct: b.trend?.pct ?? null, date: b.date }));
  }, []);
  return d;
}

export const WMO_WORD = (code: number, es: boolean) =>
  code >= 95 ? (es ? "Tormenta" : "Storms") : code >= 80 ? (es ? "Aguaceros" : "Showers") : code >= 61 ? (es ? "Lluvia" : "Rain") : code >= 51 ? (es ? "Llovizna" : "Drizzle") : code >= 45 ? (es ? "Niebla" : "Fog") : code >= 3 ? (es ? "Nublado" : "Cloudy") : code >= 1 ? (es ? "Parcial" : "Partly cloudy") : es ? "Despejado" : "Clear";
