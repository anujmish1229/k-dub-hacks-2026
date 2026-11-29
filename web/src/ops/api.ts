// Talking to the field office's API (/api/ops/*). The session is an HttpOnly cookie, so nothing here stores a token.
import { useCallback, useEffect, useState } from "react";
import type { User } from "./types";

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
  ) {
    super(code);
  }
}

export async function api<T>(route: string, body?: unknown, query?: Record<string, string>): Promise<T> {
  const qs = query ? `?${new URLSearchParams(query)}` : "";
  const res = await fetch(`/api/ops/${route}${qs}`, {
    method: body === undefined ? "GET" : "POST",
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    credentials: "same-origin",
  });
  const json = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new ApiError(res.status, json.error ?? `http_${res.status}`);
  return json;
}

/** GET a route, with a reload; `null` while loading. A 401 sends the visitor to sign in. */
export function useApi<T>(route: string | null, query?: Record<string, string>) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [n, setN] = useState(0);
  const q = query ? JSON.stringify(query) : "";
  useEffect(() => {
    if (!route) return;
    let live = true;
    api<T>(route, undefined, q ? (JSON.parse(q) as Record<string, string>) : undefined)
      .then((d) => live && (setData(d), setError(null)))
      .catch((e: ApiError) => {
        if (!live) return;
        if (e.status === 401) window.location.href = `/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`;
        setError(e);
      });
    return () => {
      live = false;
    };
  }, [route, q, n]);
  const reload = useCallback(() => setN((x) => x + 1), []);
  return { data, error, reload, setData };
}

export function useMe() {
  const [me, setMe] = useState<User | null | undefined>(undefined);
  useEffect(() => {
    api<{ me: User | null }>("me")
      .then((r) => setMe(r.me))
      .catch(() => setMe(null));
  }, []);
  return me;
}

export const signOut = () => api("logout", {}).finally(() => (window.location.href = "/login"));
export const homeFor = (u: User) => (u.role === "coordinator" ? "/ops" : u.role === "crew" ? "/campo" : "/hoy/requests");

/** a photo or PDF from a file input, as a data URL; photos shrunk so they travel on a rural connection */
export function fileToDataUrl(file: File, maxPx = 1400): Promise<string> {
  if (file.type === "application/pdf")
    return new Promise((ok, bad) => {
      const r = new FileReader();
      r.onload = () => ok(String(r.result));
      r.onerror = () => bad(r.error);
      r.readAsDataURL(file);
    });
  return new Promise((ok, bad) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, maxPx / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * k);
      c.height = Math.round(img.height * k);
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src);
      ok(c.toDataURL("image/jpeg", 0.82));
    };
    img.onerror = () => bad(new Error("not an image"));
    img.src = URL.createObjectURL(file);
  });
}
