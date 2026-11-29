// What a resident keeps on their own phone: the activities they picked, the places they follow (approximate points,
// never an address), private notes, and the observations they wrote down. Everything stays in this browser's local
// storage under versioned keys; nothing is sent anywhere, and "Clear my data" removes it all. Storage can be blocked
// (private browsing): every read falls back to an empty value and every write fails quietly.
import { useCallback, useEffect, useState } from "react";

export type ActivityKey = "farming" | "fishing" | "boating" | "livestock" | "home" | "tours" | "exploring";
export type PlaceKind = "field" | "pasture" | "launch" | "fishing" | "home" | "road" | "birding";

export type Prefs = { activities: ActivityKey[]; wantPlaces: PlaceKind[]; onboarded: boolean };
export type SavedPlace = { id: string; kind: PlaceKind; name: string; at: [number, number]; note: string; createdAt: string };
export type ReportKind = "water_down" | "channel_blocked" | "road_flooded" | "dead_fish" | "new_ditch" | "wildlife" | "other";
export type Report = { id: string; kind: ReportKind; text: string; at: [number, number] | null; photo: string | null; createdAt: string; shareWish: boolean };

const KEYS = {
  prefs: "townlens-resident-preferences-v1",
  places: "townlens-resident-places-v1",
  reports: "townlens-resident-notes-v1",
  seen: "townlens-resident-lastseen-v1",
  plans: "townlens-resident-plans-v1",
  checks: "townlens-resident-checks-v1",
} as const;
const EVENT = "townlens-resident-store";

function read<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(key);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
}
function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage blocked or full: the page keeps working for this visit */
  }
  window.dispatchEvent(new Event(EVENT));
}

/** A value kept in local storage, shared by every component that uses the same key (they all update together). */
function useStored<T>(key: string, fallback: T): [T, (v: T | ((x: T) => T)) => void] {
  const [v, setV] = useState<T>(() => read(key, fallback));
  useEffect(() => {
    const on = () => setV(read(key, fallback));
    window.addEventListener(EVENT, on);
    window.addEventListener("storage", on);
    return () => {
      window.removeEventListener(EVENT, on);
      window.removeEventListener("storage", on);
    };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = useCallback(
    (next: T | ((x: T) => T)) => {
      const value = typeof next === "function" ? (next as (x: T) => T)(read(key, fallback)) : next;
      write(key, value);
      setV(value);
    },
    [key], // eslint-disable-line react-hooks/exhaustive-deps
  );
  return [v, set];
}

export const usePrefs = () => useStored<Prefs>(KEYS.prefs, { activities: [], wantPlaces: [], onboarded: false });
export const usePlaces = () => useStored<SavedPlace[]>(KEYS.places, []);
export const useReports = () => useStored<Report[]>(KEYS.reports, []);
/** a plan's ticks, per activity, for one satellite view (a new view starts a fresh list) */
export type PlanTicks = Record<string, { pass: string; done: string[] }>;
export const usePlans = () => useStored<PlanTicks>(KEYS.plans, {});
/** a spot check: the photo (small), where, the answers and the result's headline, kept on this phone */
export type SavedCheck = {
  id: string;
  createdAt: string;
  photo: string | null;
  at: [number, number];
  photoDate: string | null;
  colour: [number, number, number] | null;
  answers: { subject: string | null; intent: string | null; when: string | null; level: string | null; flags: string[] };
  status: string;
  headline: { en: string; es: string };
};
export const useChecks = () => useStored<SavedCheck[]>(KEYS.checks, []);

/** The newest satellite view this person has seen, for "What changed since your last visit?" (read before writing). */
const SEEN = "townlens-resident-lastseen-v1";
export function readLastSeen(): { passId: string; at: string } | null {
  return read<{ passId: string; at: string } | null>(SEEN, null);
}
export function writeLastSeen(passId: string) {
  try {
    localStorage.setItem(SEEN, JSON.stringify({ passId, at: new Date().toISOString() }));
  } catch {
    /* storage blocked: every visit counts as the first */
  }
}

export const newId = () => Math.random().toString(36).slice(2, 10);

/** Removes everything a resident saved on this device. */
export function clearAll() {
  for (const k of Object.values(KEYS))
    try {
      localStorage.removeItem(k);
    } catch {
      /* nothing to clear */
    }
  window.dispatchEvent(new Event(EVENT));
}

/** A photo, shrunk to a small JPEG so it fits in local storage (about 20-40 KB). */
export function shrinkPhoto(file: File, max = 480): Promise<string | null> {
  return new Promise((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * k);
      c.height = Math.round(img.height * k);
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL("image/jpeg", 0.72));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    img.src = url;
  });
}
