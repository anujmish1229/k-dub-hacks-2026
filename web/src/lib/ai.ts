import type { Numbers } from "../../server/ai";
import { figures, flagsAreExamples, pctVsNormal, previousSameTrack, siteFlags, totalHa, type Pass } from "../data";
import type { Lang } from "../i18n";

export function numbersFor(pass: Pass, lang: Lang): Numbers {
  const prev = previousSameTrack(pass);
  const f = figures(pass);
  return {
    lang,
    passDate: pass.date,
    previousPassDate: prev?.date,
    satellite: `NISAR L-band, track ${pass.track}${pass.direction === "ascending" ? "A" : "D"}`,
    totalWaterHa: totalHa(pass),
    openWaterHa: f.openWaterHa,
    vegWaterHa: f.vegWaterHa,
    normalLowHa: f.normalLowHa,
    normalHighHa: f.normalHighHa,
    pctVsNormal: pctVsNormal(pass),
    changeSincePreviousHa: prev ? totalHa(pass) - totalHa(prev) : undefined,
    possibleDrainage: flagsAreExamples()
      ? []
      : siteFlags().features
      .filter((f) => f.properties.firstSeen <= pass.date)
      .map((f) => ({ id: f.properties.id, hectares: f.properties.hectares, since: f.properties.firstSeen })),
    validationF1: f.f1,
    sample: f.isSample,
  };
}

export type AiResult = { ok: true; text: string } | { ok: false; reason: "not_configured" | "failed" };

async function post(path: string, body: unknown): Promise<AiResult> {
  try {
    const res = await fetch(`${import.meta.env.VITE_AI_BASE ?? ""}/api/ai/${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (res.status === 501 || res.status === 404) return { ok: false, reason: "not_configured" };
    if (!res.ok) return { ok: false, reason: "failed" };
    const data = (await res.json()) as { text?: string };
    return data.text ? { ok: true, text: data.text } : { ok: false, reason: "failed" };
  } catch {
    return { ok: false, reason: "failed" };
  }
}

export const aiSummary = (n: Numbers) => post("summary", { numbers: n });
export const aiAsk = (n: Numbers, question: string) => post("ask", { numbers: n, question });
