// "Measure with NISAR" for an area drawn anywhere in the Americas. The work happens in pipeline/serve.py
// (proxied by the dev server); this is the browser's side: start a job, follow it, list finished areas.
import type { Site } from "./site";
import type { Lang } from "../i18n";

export type Stage = { id: string; label: string };
export type MeasureStatus = {
  slug: string;
  state: "queued" | "running" | "ready" | "failed" | "unknown";
  stage: string | null;
  stages: Stage[];
  done: string[];
  message: string | null;
  position?: number | null;
  startedAt?: number;
  queuedAt?: number;
  site?: Site;
};
export type MeasuredArea = Pick<Site, "slug" | "name" | "country" | "place" | "center" | "bbox" | "createdAt"> & {
  latest: { date?: string; pctOpenVsNormal?: number | null };
  agreement: number | null;
};

/** The same limit the server applies: a few minutes of processing covers about this much. */
export const MAX_SPAN_DEG = 0.35;

/** Thrown when the measuring server is not running (the dev proxy answers 5xx or HTML). */
export class NoServer extends Error {}

async function call<T>(url: string, init?: RequestInit): Promise<{ status: number; body: T }> {
  let r: Response;
  try {
    r = await fetch(url, init);
  } catch {
    throw new NoServer();
  }
  if (r.status >= 500 || !(r.headers.get("content-type") ?? "").includes("json")) throw new NoServer();
  return { status: r.status, body: (await r.json()) as T };
}

export async function startMeasure(ring: [number, number][], names: { name: string; place: string; country: string }) {
  return call<MeasureStatus & { error?: string }>("/api/measure", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ring, ...names }),
  });
}

export const measureStatus = (slug: string) => call<MeasureStatus & { error?: string }>(`/api/measure/${encodeURIComponent(slug)}`);

/** Areas measured ahead of time and shipped with the site (public/data/areas.json), so the demo never waits for
 *  a measurement and they open even where the measuring server isn't running (the hosted site). */
export type BundledArea = MeasuredArea & { site: Site; bundled: true };
let bundledP: Promise<BundledArea[]> | null = null;
export const bundledAreas = (): Promise<BundledArea[]> =>
  (bundledP ??= fetch("/data/areas.json")
    .then((r) => (r.ok ? (r.json() as Promise<BundledArea[]>) : []))
    .catch(() => []));

export async function listAreas(): Promise<MeasuredArea[]> {
  const [live, shipped] = await Promise.all([call<MeasuredArea[]>("/api/areas").then((r) => r.body, () => [] as MeasuredArea[]), bundledAreas()]);
  return [...live, ...shipped.filter((b) => !live.some((a) => a.slug === b.slug))];
}

/** A readable name for a drawn area from OpenStreetMap (Nominatim reverse geocoding); "Your area" if it fails. */
export async function placeName(lon: number, lat: number, lang: Lang): Promise<{ name: string; place: string; country: string }> {
  const fallback = { name: lang === "es" ? "Su área" : "Your area", place: `${lat.toFixed(3)}, ${lon.toFixed(3)}`, country: "" };
  try {
    const u = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=10&accept-language=${lang}&lat=${lat}&lon=${lon}`;
    const j = (await fetch(u).then((r) => r.json())) as { address?: Record<string, string> };
    const a = j.address ?? {};
    const town = a.village || a.town || a.city || a.municipality || a.hamlet;
    const county = a.county || a.state_district;
    const region = a.state || a.region || a.province;
    if (!town && !county && !region) return fallback;
    // "near" a town, "in" a county or state
    const name = town
      ? lang === "es" ? `Área cerca de ${town}` : `Area near ${town}`
      : lang === "es" ? `Área en ${county ?? region}` : `Area in ${county ?? region}`;
    const place = [town && (lang === "es" ? `cerca de ${town}` : `near ${town}`), county, region].filter(Boolean).join(", ");
    return { name, place, country: a.country ?? "" };
  } catch {
    return fallback;
  }
}
