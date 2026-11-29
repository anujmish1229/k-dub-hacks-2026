// The weather forecast for Caño Negro village, from Open-Meteo (open data, CC BY 4.0; free for non-commercial use, no
// key). A separate source from the water: it never feeds a water status, and the page always shows it as "Weather
// forecast" with the provider and the time it was fetched. When it can't be reached the page says so and shows no
// values (never placeholders). Only the village's public coordinates are sent; nothing about the person.
import { VILLAGE } from "./guidance";

export type Hour = { time: string; temp: number; pop: number | null; rainMm: number; code: number; wind: number; windDir: number };
export type Forecast = {
  provider: "Open-Meteo";
  /** when this browser fetched it (ISO) */
  fetchedAt: string;
  /** the provider's "now", in Costa Rica time ("2026-11-28T18:45") */
  now: { time: string; temp: number; code: number; wind: number; windDir: number };
  /** the next 24 hours, from the current hour */
  hours: Hour[];
};

const URL_ =
  "https://api.open-meteo.com/v1/forecast?" +
  new URLSearchParams({
    latitude: String(VILLAGE[1]),
    longitude: String(VILLAGE[0]),
    hourly: "temperature_2m,precipitation_probability,precipitation,weather_code,wind_speed_10m,wind_direction_10m",
    current: "temperature_2m,weather_code,wind_speed_10m,wind_direction_10m",
    timezone: "America/Costa_Rica",
    forecast_days: "2",
  });
const KEY = "townlens-resident-forecast-v1";
const FRESH_MS = 30 * 60 * 1000;

let p: Promise<Forecast | null> | null = null;
export function loadForecast(): Promise<Forecast | null> {
  if (p) return p;
  // a forecast fetched in the last half hour, from this tab's session
  try {
    const s = sessionStorage.getItem(KEY);
    if (s) {
      const f = JSON.parse(s) as Forecast;
      if (Date.now() - new Date(f.fetchedAt).getTime() < FRESH_MS) return (p = Promise.resolve(f));
    }
  } catch {
    /* no session storage */
  }
  p = fetch(URL_)
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => {
      if (!d?.hourly?.time || !d.current) return null;
      const h = d.hourly;
      const nowHour = String(d.current.time).slice(0, 13);
      const start = Math.max(0, (h.time as string[]).findIndex((t) => t.slice(0, 13) >= nowHour));
      const hours: Hour[] = (h.time as string[]).slice(start, start + 24).map((time, k) => {
        const i = start + k;
        return { time, temp: h.temperature_2m[i], pop: h.precipitation_probability?.[i] ?? null, rainMm: h.precipitation?.[i] ?? 0, code: h.weather_code[i], wind: h.wind_speed_10m[i], windDir: h.wind_direction_10m[i] };
      });
      const f: Forecast = {
        provider: "Open-Meteo",
        fetchedAt: new Date().toISOString(),
        now: { time: d.current.time, temp: d.current.temperature_2m, code: d.current.weather_code, wind: d.current.wind_speed_10m, windDir: d.current.wind_direction_10m },
        hours,
      };
      try {
        sessionStorage.setItem(KEY, JSON.stringify(f));
      } catch {
        /* fine without */
      }
      return f;
    })
    .catch(() => null);
  return p;
}

/** WMO weather codes, grouped the way people say it */
export type Sky = "clear" | "partly" | "cloudy" | "fog" | "drizzle" | "rain" | "showers" | "storm";
export function sky(code: number): Sky {
  if (code <= 1) return "clear";
  if (code === 2) return "partly";
  if (code === 3) return "cloudy";
  if (code === 45 || code === 48) return "fog";
  if (code >= 51 && code <= 57) return "drizzle";
  if (code >= 80 && code <= 82) return "showers";
  if (code >= 95) return "storm";
  return "rain";
}

/** "Rain likely from 13:00 to 17:00 (up to 90%)": the first unbroken run of hours where the chance is 50% or more.
 *  Only the first run, so a dry evening between today's rain and tomorrow morning's isn't reported as one spell. */
export function rainSpell(f: Forecast): { from: string; to: string; max: number } | null {
  const isWet = (h: Hour) => (h.pop ?? 0) >= 50;
  const first = f.hours.findIndex(isWet);
  if (first < 0) return null;
  let last = first;
  while (last + 1 < f.hours.length && isWet(f.hours[last + 1])) last++;
  const wet = f.hours.slice(first, last + 1);
  return { from: wet[0].time, to: wet[wet.length - 1].time, max: Math.max(...wet.map((h) => h.pop ?? 0)) };
}
export const maxWind = (f: Forecast) => Math.max(...f.hours.map((h) => h.wind));
