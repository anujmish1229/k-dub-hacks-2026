// The refuge with today's water and the jobs pinned on it: the residents' own site map, reused.
import { useEffect, useState } from "react";
import { loadBriefing, type MapSpec } from "../resident/guidance";
import { SiteMap, type Marker, type Zoom } from "../resident/ui";
import type { Lang } from "./model";
import type { Job } from "./types";

let base: Promise<MapSpec["layers"] | null> | null = null;
const loadBase = () => (base ??= loadBriefing().then((b) => b?.baseMap ?? null));

export function JobsMap({ lang, jobs, focus, onPick, onJob, picked, className = "", alt }: { lang: Lang; jobs: Job[]; focus?: Job | null; onPick?: (at: [number, number]) => void; onJob?: (j: Job) => void; picked?: [number, number] | null; className?: string; alt: string }) {
  const [layers, setLayers] = useState<MapSpec["layers"] | null>(null);
  useEffect(() => {
    loadBase().then(setLayers);
  }, []);
  if (!layers) return <div className={`animate-pulse rounded-2xl bg-[#3a403b] ${className}`} style={{ aspectRatio: "1.2" }} />;
  const markers: Marker[] = jobs.map((j) => ({ id: j.id, at: j.at, label: j.code, tone: focus?.id === j.id ? "focus" : j.status === "draft" ? "draft" : "place" }));
  if (picked) markers.push({ id: "picked", at: picked, label: lang === "es" ? "Aquí" : "Here", tone: "focus" });
  const zoom: Zoom | null = focus ? { at: focus.at, scale: 2.2 } : null;
  return (
    <SiteMap
      base={layers}
      markers={markers}
      zoom={zoom}
      onPick={onPick}
      onMarker={onJob ? (id) => onJob(jobs.find((j) => j.id === id)!) : undefined}
      alt={alt}
      lang={lang}
      className={className}
    />
  );
}
