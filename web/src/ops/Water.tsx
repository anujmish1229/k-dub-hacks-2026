// /ops/water: drinking water. Town Lens's risk map marks 261 homes and places by risk factors (flooding, low ground,
// crops nearby); it has never been a test. This page closes that gap: test jobs for the risky places in one go, and
// lab results read from a photo or PDF of the sheet (Gemini reads it, a person checks every value), compared with
// Costa Rica's drinking-water limits, and shown on the residents' drinking-water map as "tested".
import { useEffect, useMemo, useState } from "react";
import { dataUrl } from "../lib/site";
import { api, fileToDataUrl } from "./api";
import { checkParam, LIMITS, LIMITS_SOURCE, tr, waterVerdict, type Lang, type ParamCheck } from "./model";
import type { Board, WaterParam } from "./types";
import { Btn, Field, fmtDay, inputCls, L, Mono, Panel } from "./ui";

type RiskPlace = { id: string; name: string; at: [number, number]; risk: "high" | "medium" | "low"; why: string[] };
let riskP: Promise<RiskPlace[]> | null = null;
export function loadRisk(): Promise<RiskPlace[]> {
  return (riskP ??= fetch(dataUrl("water-risk.geojson"))
    .then((r) => r.json())
    .then((g: GeoJSON.FeatureCollection<GeoJSON.Point, { risk: RiskPlace["risk"]; kind: string; name: string | null; flood: boolean; lowLying: boolean; farmSharePct: number; aboveLagoonM: number }>) =>
      g.features.map((f, i) => ({
        id: `wr-${i}`,
        name: f.properties.name ?? (f.properties.kind === "settlement" ? "Caserío" : "Casa"),
        at: f.geometry.coordinates as [number, number],
        risk: f.properties.risk,
        why: [f.properties.flood ? "flood" : "", f.properties.lowLying ? "low" : "", f.properties.farmSharePct >= 2 ? `farm:${f.properties.farmSharePct}` : ""].filter(Boolean),
      })),
    ));
}
const whyWords = (lang: Lang, why: string[]) =>
  why.map((w) => (w === "flood" ? L(lang, "se inunda", "floods") : w === "low" ? L(lang, "terreno bajo", "low ground") : L(lang, `${w.split(":")[1]} % de cultivos en 1 km`, `${w.split(":")[1]}% crops within 1 km`))).join(", ");

const CHECK_TONE: Record<ParamCheck, string> = { ok: "bg-action-wash text-action-deep", alert: "bg-warn-wash text-foreground", fails: "bg-danger text-white", unknown: "bg-secondary text-muted-foreground" };
const CHECK_WORD: Record<ParamCheck, { es: string; en: string }> = {
  ok: { es: "Dentro del límite", en: "Within the limit" },
  alert: { es: "Alerta", en: "Alert" },
  fails: { es: "Fuera del límite", en: "Over the limit" },
  unknown: { es: "Sin límite aquí", en: "No limit here" },
};
const VERDICT_WORD = {
  meets: { es: "Cumple", en: "Meets the limits" },
  fails: { es: "No cumple", en: "Fails" },
  incomplete: { es: "Incompleto", en: "Incomplete" },
};

export default function Water({ lang, board, reload }: { lang: Lang; board: Board; reload: () => void }) {
  const [places, setPlaces] = useState<RiskPlace[]>([]);
  const [making, setMaking] = useState(false);
  const [made, setMade] = useState<number | null>(null);
  useEffect(() => {
    loadRisk().then(setPlaces);
  }, []);
  const testedIds = new Set(board.tests.map((t) => t.placeId));
  const jobFor = new Map(board.jobs.filter((j) => j.type === "water_test" && j.status !== "cancelled" && j.sourceRef).map((j) => [j.sourceRef!, j]));
  const risky = places.filter((p) => p.risk !== "low");
  const pending = risky.filter((p) => !testedIds.has(p.id) && !jobFor.has(p.id));

  const makeJobs = async () => {
    setMaking(true);
    let n = 0;
    for (const p of pending) {
      const r = await api<{ existed?: boolean }>("jobs", {
        type: "water_test",
        place: p.name === "Casa" || p.name === "Caserío" ? `${p.name} ${p.id}` : p.name,
        at: p.at,
        priority: p.risk === "high" ? "high" : "normal",
        summary: L(lang, `Mapa de riesgo: ${p.risk === "high" ? "alto" : "medio"} (${whyWords("es", p.why)}). Nunca se ha probado.`, `Risk map: ${p.risk} (${whyWords("en", p.why)}). Never tested.`),
        source: "water_risk",
        sourceRef: p.id,
        auto: { by: "batch", from: "water-risk" },
      }).catch(() => null);
      if (r && !r.existed) n++;
    }
    setMaking(false);
    setMade(n);
    reload();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[30px] font-bold">{L(lang, "Agua potable", "Drinking water")}</h1>
        <p className="mt-1 max-w-[820px] text-[16px] text-muted-foreground">
          {L(
            lang,
            `El mapa de riesgo marca ${risky.length} lugares con riesgo medio o alto por factores (inundación, terreno bajo, cultivos cerca). No es una prueba. Aquí se convierten en pruebas de campo, y los resultados de laboratorio se leen de una foto de la hoja.`,
            `The risk map marks ${risky.length} places at medium or high risk from factors (flooding, low ground, crops nearby). It isn't a test. Here they become field tests, and lab results are read from a photo of the sheet.`,
          )}
        </p>
      </div>

      <Scanner lang={lang} places={places} onSaved={reload} />

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title={L(lang, "Resultados", "Results")}>
          <ul className="divide-y divide-border">
            {board.tests.map((t) => (
              <li key={t.id} className="px-5 py-3">
                <div className="flex items-baseline gap-2">
                  <span className="font-bold">{t.place}</span>
                  <span className={`ml-auto rounded-full px-2.5 py-0.5 text-[13px] font-bold ${t.verdict === "meets" ? "bg-action-wash text-action-deep" : t.verdict === "fails" ? "bg-danger text-white" : "bg-secondary"}`}>{tr(lang, VERDICT_WORD[t.verdict])}</span>
                </div>
                <div className="text-[14px] text-muted-foreground">
                  {fmtDay(lang, t.sampledOn, { day: "numeric", month: "short", year: "numeric" })}, {t.lab}, {t.source === "scan" ? L(lang, "leído de la hoja escaneada", "read from the scanned sheet") : t.source === "field" ? L(lang, "kit de campo", "field kit") : L(lang, "digitado", "typed in")}
                </div>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {t.params.map((p) => (
                    <span key={p.key + p.name} className={`rounded-full px-2 py-0.5 text-[13px] ${CHECK_TONE[checkParam(p.key, p.value)]}`}>
                      {p.name} <Mono>{p.value ?? "?"}</Mono> {p.unit}
                    </span>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel
          title={L(lang, "Lugares de riesgo sin probar", "Risky places never tested")}
          action={
            pending.length > 0 && (
              <Btn small onClick={makeJobs} disabled={making}>
                {making ? L(lang, "Creando…", "Creating…") : L(lang, `Crear ${pending.length} pruebas`, `Create ${pending.length} test jobs`)}
              </Btn>
            )
          }
        >
          {made !== null && <p className="border-b border-border bg-action-wash px-5 py-2.5 text-[14px]">{L(lang, `${made} borradores creados, con su estimado y quién debería ir.`, `${made} drafts created, each with its estimate and who should go.`)}</p>}
          <ul className="max-h-[420px] divide-y divide-border overflow-y-auto">
            {risky.map((p) => {
              const j = jobFor.get(p.id);
              return (
                <li key={p.id} className="flex items-center gap-3 px-5 py-2.5 text-[14px]">
                  <span className={`size-2.5 shrink-0 rounded-full ${p.risk === "high" ? "bg-danger" : "bg-warn"}`} aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="font-bold">{p.name}</span> <span className="font-mono text-[12px] text-muted-foreground">{p.id}</span>
                    <span className="block text-muted-foreground">
                      {p.risk === "high" ? L(lang, "Alto", "High") : L(lang, "Medio", "Medium")}: {whyWords(lang, p.why)}
                    </span>
                  </span>
                  {testedIds.has(p.id) ? (
                    <span className="text-action">{L(lang, "Probado", "Tested")}</span>
                  ) : j ? (
                    <a className="font-mono text-[13px] underline" href={`/ops/jobs/${j.code}`}>
                      {j.code}
                    </a>
                  ) : (
                    <span className="text-muted-foreground">{L(lang, "Sin trabajo", "No job")}</span>
                  )}
                </li>
              );
            })}
          </ul>
        </Panel>
      </div>
      <p className="text-[13px] text-muted-foreground">{tr(lang, LIMITS_SOURCE)}</p>
    </div>
  );
}

type Row = WaterParam & { raw?: string };

function Scanner({ lang, places, onSaved }: { lang: Lang; places: RiskPlace[]; onSaved: () => void }) {
  const [file, setFile] = useState<string | null>(null);
  const [state, setState] = useState<"idle" | "reading" | "read" | "saving" | "saved" | "error">("idle");
  const [lab, setLab] = useState("");
  const [date, setDate] = useState("");
  const [point, setPoint] = useState("");
  const [placeId, setPlaceId] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [notes, setNotes] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const named = useMemo(() => places.filter((p) => p.risk !== "low" || (p.name !== "Casa" && p.name !== "Caserío")), [places]);

  const pick = async (f: File | undefined) => {
    if (!f) return;
    setErr(null);
    setState("reading");
    try {
      const d = await fileToDataUrl(f);
      setFile(d);
      const r = await api<{ lab: string; sampledOn: string; point: string; params: Row[]; notes: string }>("scan", { file: d });
      setLab(r.lab);
      setDate(r.sampledOn);
      setPoint(r.point);
      setRows(r.params);
      setNotes(r.notes);
      // a place on the risk map whose name the sheet mentions
      const hit = named.find((p) => r.point && p.name.length > 3 && r.point.toLowerCase().includes(p.name.toLowerCase()));
      if (hit) setPlaceId(hit.id);
      setState("read");
    } catch (e) {
      setErr(String((e as Error).message) === "ai_not_configured" ? L(lang, "La IA no está configurada (falta GEMINI_API_KEY).", "AI isn't set up (GEMINI_API_KEY is missing).") : L(lang, "No se pudo leer la hoja. Pruebe con una foto más nítida, o digite los valores.", "Couldn't read the sheet. Try a sharper photo, or type the values in."));
      setState("error");
      setRows([
        { key: "ecoli", name: "E. coli", value: null, unit: "NMP/100 mL" },
        { key: "turbidity", name: "Turbidez", value: null, unit: "NTU" },
        { key: "chlorine", name: "Cloro residual libre", value: null, unit: "mg/L" },
      ]);
    }
  };
  const verdict = waterVerdict(rows);
  const place = places.find((p) => p.id === placeId);
  const save = async () => {
    setState("saving");
    try {
      await api("tests", { place: place?.name && place.name !== "Casa" ? place.name : point || place?.id, placeId: placeId || undefined, at: place?.at, sampledOn: date, lab, params: rows, source: file ? "scan" : "manual", document: file ?? undefined });
      setState("saved");
      onSaved();
    } catch {
      setErr(L(lang, "Falta el lugar, la fecha o algún valor.", "The place, the date or a value is missing."));
      setState("read");
    }
  };

  return (
    <Panel title={L(lang, "Leer una hoja de laboratorio", "Read a lab sheet")}>
      <div className="grid gap-6 p-5 lg:grid-cols-[320px_1fr]">
        <div>
          <label className="flex aspect-[3/4] cursor-pointer flex-col items-center justify-center gap-2 overflow-hidden rounded-2xl border-2 border-dashed border-border-strong bg-panel-2 text-center hover:border-foreground">
            {file && file.startsWith("data:image") ? (
              <img src={file} alt={L(lang, "La hoja", "The sheet")} className="h-full w-full object-contain" />
            ) : file ? (
              <span className="px-4 text-[15px] font-bold">PDF</span>
            ) : (
              <>
                <span className="text-[16px] font-bold">{L(lang, "Tomar una foto o subir un PDF", "Take a photo or upload a PDF")}</span>
                <span className="px-6 text-[14px] text-muted-foreground">{L(lang, "La hoja de resultados del laboratorio o de la ASADA", "The results sheet from the lab or the ASADA")}</span>
              </>
            )}
            <input type="file" accept="image/*,application/pdf" capture="environment" className="sr-only" onChange={(e) => pick(e.target.files?.[0])} />
          </label>
          <a className="mt-2 block text-[14px] underline" href="/demo/lab-sheet.png" target="_blank" rel="noreferrer">
            {L(lang, "Una hoja de ejemplo para probar", "A sample sheet to try")}
          </a>
          {state === "reading" && <p className="mt-2 text-[15px]">{L(lang, "Leyendo la hoja…", "Reading the sheet…")}</p>}
          {err && <p className="mt-2 text-[15px] text-danger">{err}</p>}
        </div>
        {state === "idle" || state === "reading" ? (
          <div className="text-[15px] text-muted-foreground">
            <p>{L(lang, "Gemini lee el laboratorio, la fecha, el punto de muestreo y cada valor tal como está impreso. Usted revisa cada uno antes de guardar.", "Gemini reads the lab, the date, the sampling point and every value exactly as printed. You check each one before saving.")}</p>
            <p className="mt-3">{L(lang, "Luego se compara con los límites:", "Then it's compared with the limits:")}</p>
            <ul className="mt-1 list-disc pl-5">
              {LIMITS.map((l) => (
                <li key={l.key}>
                  {tr(lang, l.name)}: {l.zero ? L(lang, "no detectable", "not detectable") : l.min !== undefined ? `${l.min}–${l.max} ${l.unit}` : `${L(lang, "alerta", "alert")} ${l.alert}, ${L(lang, "máximo", "maximum")} ${l.max} ${l.unit}`}
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <div className="space-y-4">
            {state !== "error" && <p className="rounded-xl bg-secondary px-3 py-2 text-[14px]">{L(lang, "Leído con IA. Revise cada valor con la hoja.", "Read with AI. Check every value against the sheet.")}</p>}
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label={L(lang, "Laboratorio", "Lab")}>
                <input className={inputCls} value={lab} onChange={(e) => setLab(e.target.value)} />
              </Field>
              <Field label={L(lang, "Fecha de muestreo", "Sampled on")}>
                <input type="date" className={inputCls} value={date} onChange={(e) => setDate(e.target.value)} />
              </Field>
              <Field label={L(lang, "Punto en la hoja", "Point on the sheet")}>
                <input className={inputCls} value={point} onChange={(e) => setPoint(e.target.value)} />
              </Field>
            </div>
            <Field label={L(lang, "Lugar en el mapa de riesgo", "Place on the risk map")}>
              <select className={inputCls} value={placeId} onChange={(e) => setPlaceId(e.target.value)}>
                <option value="">{L(lang, "Elegir…", "Choose…")}</option>
                {named.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.id}, {p.risk === "high" ? L(lang, "alto", "high") : p.risk === "medium" ? L(lang, "medio", "medium") : L(lang, "bajo", "low")})
                  </option>
                ))}
              </select>
            </Field>
            <table className="w-full text-[15px]">
              <thead>
                <tr className="text-left text-[13px] text-muted-foreground">
                  <th className="py-1 font-normal">{L(lang, "Parámetro", "Parameter")}</th>
                  <th className="py-1 font-normal">{L(lang, "Valor", "Value")}</th>
                  <th className="py-1 font-normal">{L(lang, "Unidad", "Unit")}</th>
                  <th className="py-1 font-normal">{L(lang, "Impreso", "Printed")}</th>
                  <th className="py-1 text-right font-normal">{L(lang, "Límite", "Limit")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map((r, i) => {
                  const c = checkParam(r.key, r.value);
                  return (
                    <tr key={i}>
                      <td className="py-1.5 pr-2">
                        <input className={`${inputCls} !min-h-[34px]`} value={r.name} onChange={(e) => setRows(rows.map((x, k) => (k === i ? { ...x, name: e.target.value } : x)))} aria-label={L(lang, "Parámetro", "Parameter")} />
                      </td>
                      <td className="py-1.5 pr-2">
                        <input
                          className={`${inputCls} !min-h-[34px] !w-24 font-mono`}
                          value={r.value ?? ""}
                          inputMode="decimal"
                          onChange={(e) => setRows(rows.map((x, k) => (k === i ? { ...x, value: e.target.value === "" ? null : Number(e.target.value.replace(",", ".")) } : x)))}
                          aria-label={L(lang, `Valor de ${r.name}`, `Value of ${r.name}`)}
                        />
                      </td>
                      <td className="py-1.5 pr-2 text-[14px] text-muted-foreground">{r.unit}</td>
                      <td className="py-1.5 pr-2 font-mono text-[13px] text-muted-foreground">{r.raw}</td>
                      <td className="py-1.5 text-right">
                        <span className={`rounded-full px-2 py-0.5 text-[13px] font-bold ${CHECK_TONE[c]}`}>{tr(lang, CHECK_WORD[c])}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {notes && <p className="text-[14px] text-muted-foreground">{L(lang, "Notas en la hoja:", "Notes on the sheet:")} {notes}</p>}
            <div className="flex flex-wrap items-center gap-3">
              <span className={`rounded-full px-3 py-1 text-[15px] font-bold ${verdict === "meets" ? "bg-action-wash text-action-deep" : verdict === "fails" ? "bg-danger text-white" : "bg-secondary"}`}>{tr(lang, VERDICT_WORD[verdict])}</span>
              <Btn onClick={save} disabled={state === "saving" || state === "saved" || !date}>
                {state === "saved" ? L(lang, "Guardado", "Saved") : L(lang, "Guardar el resultado", "Save the result")}
              </Btn>
              {state === "saved" && <span className="text-[14px] text-muted-foreground">{L(lang, "Ya aparece en el mapa de agua potable como probado.", "It now shows on the drinking-water map as tested.")}</span>}
            </div>
          </div>
        )}
      </div>
    </Panel>
  );
}
