// Check a spot (/hoy/check): a photo becomes a field check. Take or pick a photo, tap the water in it (a rough colour
// reading), say where it is (from the photo itself, your location, or a tap on the map), answer four or five quick
// questions about what you want to do there, and get your check: what to do, how what you see compares with what the
// satellite saw at that exact spot, the spot on the map with the nearest water, the colour of the water, a plan in
// three phases, and who to tell. Everything runs and stays on this phone: the photo is never uploaded.
// Inspired by camera-first apps that turn a photo into an answer (Google Lens, PictureThis, Plantix), by citizen-
// science apps for water (EyeOnWater's colour scale, CrowdWater's water-level gauge), and by one-question-per-screen
// interviews (TurboTax, Merlin Bird ID).
import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Lang } from "../../i18n";
import { figures } from "../../data";
import { bounds } from "../../lib/site";
import { dayMonth, placeName, spotFacts, VILLAGE, type Briefing, type SpotFacts, type T } from "../guidance";
import { Go, useR } from "../ResidentApp";
import { Loading } from "../Today";
import { newId, shrinkPhoto, useChecks, useReports, type PlaceKind, type ReportKind, type SavedCheck } from "../store";
import { Button, GuideMap, Icon, SdgChips, SiteMap, StatusPill, Why } from "../ui";
import { readPhotoMeta } from "./exif";
import { BackupWater } from "../backup";
import { buildCheck, colourFamily, FAMILIES, FLAGS, INTENTS, INTENTS_FOR, LEVELS, SUBJECTS, WHENS, type Answers, type CheckResult, type Family, type Rgb } from "./engine";

const Spot3D = lazy(() => import("./Spot3D"));

type Stage = "start" | "photo" | "place" | "subject" | "intent" | "when" | "level" | "flags" | "result";
const Q_STAGES: Stage[] = ["subject", "intent", "when", "level", "flags"];
const EMPTY: Answers = { subject: null, intent: null, when: null, level: null, flags: [] };
const KIND_OF: Record<string, PlaceKind> = { channel: "launch", shore: "fishing", field: "field", pasture: "pasture", well: "home", road: "road", wildlife: "birding", unusual: "fishing" };
const REPORT_OF: Record<string, ReportKind> = { channel: "channel_blocked", road: "road_flooded", unusual: "other", wildlife: "wildlife" };

export default function CheckPage() {
  const { lang, b } = useR();
  const es = lang === "es";
  const [stage, setStage] = useState<Stage>("start");
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [small, setSmall] = useState<string | null>(null);
  const [photoDate, setPhotoDate] = useState<string | null>(null);
  const [photoAt, setPhotoAt] = useState<[number, number] | null>(null);
  const [sample, setSample] = useState<{ x: number; y: number; rgb: Rgb } | null>(null);
  const [at, setAt] = useState<[number, number] | null>(null);
  const [answers, setAnswers] = useState<Answers>(EMPTY);
  const [facts, setFacts] = useState<SpotFacts | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);
  const top = useRef<HTMLDivElement>(null);

  useEffect(() => {
    top.current?.scrollIntoView({ block: "start" });
    window.scrollTo({ top: 0 });
  }, [stage]);
  useEffect(() => {
    if (!at) return;
    let live = true;
    setFacts(null);
    spotFacts(at).then((f) => live && setFacts(f));
    return () => {
      live = false;
    };
  }, [at]);

  if (!b) return <Loading lang={lang} />;

  const startWith = async (file: File | null) => {
    reset();
    if (file) {
      setPhotoUrl(URL.createObjectURL(file));
      const [meta, sm] = await Promise.all([readPhotoMeta(file), shrinkPhoto(file, 640)]);
      setSmall(sm);
      setPhotoDate(meta.takenAt);
      if (meta.at && inSite(meta.at)) {
        setPhotoAt(meta.at);
        setAt(meta.at);
      }
      setStage("photo");
    } else setStage("place");
  };
  const reset = () => {
    setPhotoUrl(null);
    setSmall(null);
    setPhotoDate(null);
    setPhotoAt(null);
    setSample(null);
    setAt(null);
    setAnswers(EMPTY);
    setFacts(null);
    setSavedId(null);
  };
  const reopen = (c: SavedCheck) => {
    reset();
    setPhotoUrl(c.photo);
    setSmall(c.photo);
    setPhotoDate(c.photoDate);
    setAt(c.at);
    if (c.colour) setSample({ x: 0, y: 0, rgb: c.colour });
    setAnswers(c.answers as Answers);
    setSavedId(c.id);
    setStage("result");
  };

  const family: Family | null = sample ? colourFamily(sample.rgb) : null;
  const order: Stage[] = ["photo", "place", ...Q_STAGES, "result"];
  const go = (dir: 1 | -1) => {
    let i = order.indexOf(stage) + dir;
    // the photo step only when there's a photo
    if (order[i] === "photo" && !photoUrl) i += dir;
    setStage(i < 0 || !order[i] ? "start" : order[i]);
  };

  return (
    <div ref={top} className="mx-auto max-w-[980px] scroll-mt-24">
      {stage !== "start" && <Rail lang={lang} stage={stage} hasPhoto={Boolean(photoUrl)} answers={answers} at={at} jump={setStage} />}

      {stage === "start" && <Start lang={lang} onFile={startWith} reopen={reopen} />}

      {stage === "photo" && photoUrl && (
        <PhotoStep lang={lang} url={photoUrl} sample={sample} setSample={setSample} photoAt={photoAt} photoDate={photoDate} back={() => setStage("start")} next={() => go(1)} />
      )}

      {stage === "place" && <PlaceStep lang={lang} b={b} at={at} setAt={setAt} photoAt={photoAt} back={() => go(-1)} next={() => go(1)} />}

      {Q_STAGES.includes(stage) && (
        <Questions
          lang={lang}
          stage={stage}
          answers={answers}
          setAnswers={setAnswers}
          back={() => go(-1)}
          next={() => go(1)}
        />
      )}

      {stage === "result" && at && (
        <Result
          lang={lang}
          b={b}
          at={at}
          facts={facts}
          answers={answers}
          family={family}
          sample={sample}
          photo={photoUrl}
          small={small}
          photoDate={photoDate}
          savedId={savedId}
          setSavedId={setSavedId}
          restart={() => {
            reset();
            setStage("start");
          }}
          edit={() => setStage("subject")}
        />
      )}
      {stage === "result" && !at && (
        <p className="mt-8 text-[17px]">
          {es ? "Falta el lugar." : "The place is missing."}{" "}
          <button className="font-bold text-action underline" onClick={() => setStage("place")}>
            {es ? "Marcarlo" : "Mark it"}
          </button>
        </p>
      )}
    </div>
  );
}

const inSite = ([lon, lat]: [number, number]) => {
  const b = bounds();
  return lon >= b.w && lon <= b.e && lat >= b.s && lat <= b.n;
};

// ---------------------------------------------------------------- the progress rail

function Rail({ lang, stage, hasPhoto, answers, at, jump }: { lang: Lang; stage: Stage; hasPhoto: boolean; answers: Answers; at: [number, number] | null; jump: (s: Stage) => void }) {
  const es = lang === "es";
  const steps: { id: Stage; label: string; icon: string; done: boolean; can: boolean }[] = [
    { id: "photo", label: es ? "Foto" : "Photo", icon: "camera", done: hasPhoto && stage !== "photo", can: hasPhoto },
    { id: "place", label: es ? "Lugar" : "Place", icon: "places", done: Boolean(at) && stage !== "place", can: true },
    { id: "subject", label: es ? "Preguntas" : "Questions", icon: "plan", done: Boolean(answers.subject && answers.intent && answers.when && answers.level), can: Boolean(at) },
    { id: "result", label: es ? "Su revisión" : "Your check", icon: "today", done: false, can: Boolean(at && answers.subject && answers.intent && answers.when && answers.level) },
  ];
  const cur = stage === "photo" ? 0 : stage === "place" ? 1 : stage === "result" ? 3 : 2;
  const qi = Q_STAGES.indexOf(stage);
  return (
    <nav aria-label={es ? "Pasos" : "Steps"} className="mb-6">
      <ol className="flex items-center">
        {steps.map((s, i) => {
          const on = i === cur;
          return (
            <li key={s.id} className="flex flex-1 items-center last:flex-none">
              <button
                onClick={() => s.can && jump(s.id)}
                disabled={!s.can}
                aria-current={on ? "step" : undefined}
                className="flex flex-col items-center gap-1 disabled:cursor-default"
              >
                <span className={`grid h-10 w-10 place-items-center rounded-full border-2 transition-colors ${on ? "border-action bg-action text-white" : s.done ? "border-action bg-action-wash text-action" : "border-border-strong bg-panel text-muted-foreground"}`}>
                  {s.done && !on ? "✓" : <Icon name={s.icon} size={19} stroke={2.1} />}
                </span>
                <span className={`text-[12px] font-bold sm:text-[13px] ${on ? "text-foreground" : "text-muted-foreground"}`}>{s.label}</span>
              </button>
              {i < steps.length - 1 && <span className={`mx-1 mb-5 h-0.5 flex-1 rounded ${i < cur ? "bg-action" : "bg-border-strong"}`} aria-hidden />}
            </li>
          );
        })}
      </ol>
      {qi >= 0 && (
        <div className="mx-auto mt-3 flex max-w-[260px] justify-center gap-1.5" aria-label={es ? `Pregunta ${qi + 1} de ${Q_STAGES.length}` : `Question ${qi + 1} of ${Q_STAGES.length}`}>
          {Q_STAGES.map((q, k) => (
            <span key={q} className={`h-1.5 flex-1 rounded-full ${k <= qi ? "bg-action" : "bg-border-strong"}`} />
          ))}
        </div>
      )}
    </nav>
  );
}

// ---------------------------------------------------------------- start

function Start({ lang, onFile, reopen }: { lang: Lang; onFile: (f: File | null) => void; reopen: (c: SavedCheck) => void }) {
  const es = lang === "es";
  const [checks, setChecks] = useChecks();
  const pick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) onFile(f);
    e.target.value = "";
  };
  const steps: { icon: string; t: T }[] = [
    { icon: "camera", t: { en: "Take or pick a photo", es: "Tome o elija una foto" } },
    { icon: "places", t: { en: "Say where it is", es: "Diga dónde es" } },
    { icon: "plan", t: { en: "Answer a few questions", es: "Responda unas preguntas" } },
    { icon: "today", t: { en: "Get your check and plan", es: "Reciba su revisión y su plan" } },
  ];
  return (
    <div className="space-y-10">
      <section className="relative overflow-hidden rounded-[28px] bg-[#0E5A6A] text-white">
        <div aria-hidden className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full border-[18px] border-white/10" />
        <div aria-hidden className="pointer-events-none absolute -right-4 top-10 h-40 w-40 rounded-full border-[10px] border-white/10" />
        <div className="relative p-6 sm:p-9">
          <p className="text-[14px] font-bold text-white/75">{es ? "Revisar un lugar" : "Check a spot"}</p>
          <h1 className="mt-2 max-w-[18ch] text-[34px] font-bold leading-[1.05] sm:text-[46px]">{es ? "Su foto, frente a lo que vio el satélite" : "Your photo, next to what the satellite saw"}</h1>
          <p className="mt-3 max-w-[48ch] text-[17px] leading-snug text-white/90">
            {es
              ? "Tome una foto del agua, de su campo, de un canal o de un camino. Le decimos qué hacer ahí, y su foto ayuda a comprobar el satélite. La foto no sale de este teléfono."
              : "Photograph the water, your field, a channel or a road. We'll tell you what to do there, and your photo helps check the satellite. The photo never leaves this phone."}
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <label className="group inline-flex cursor-pointer items-center gap-3 rounded-full bg-white py-2 pl-2 pr-6 text-[18px] font-bold text-[#0A3550] shadow-lg">
              <span className="grid h-12 w-12 place-items-center rounded-full bg-[#0E5A6A] text-white transition-transform group-hover:scale-105">
                <Icon name="camera" size={26} stroke={2} />
              </span>
              {es ? "Tomar una foto" : "Take a photo"}
              <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={pick} />
            </label>
            <label className="inline-flex min-h-[52px] cursor-pointer items-center gap-2 rounded-full border-2 border-white/60 px-5 text-[17px] font-bold hover:bg-white/10">
              {es ? "Elegir de la galería" : "Choose from gallery"}
              <input type="file" accept="image/*" className="sr-only" onChange={pick} />
            </label>
            <button onClick={() => onFile(null)} className="min-h-[52px] px-2 text-[16px] font-bold text-white/85 underline underline-offset-4">
              {es ? "Sin foto: revisar un lugar" : "No photo: just check a place"}
            </button>
          </div>
        </div>
      </section>

      {/* how it works, as a small diagram */}
      <section aria-labelledby="how-h">
        <h2 id="how-h" className="text-[22px] font-bold">
          {es ? "Cómo funciona" : "How it works"}
        </h2>
        <ol className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
          {steps.map((s, i) => (
            <li key={s.icon} className="relative rounded-2xl border border-border bg-panel p-4">
              <span className="absolute right-3 top-3 text-[13px] font-bold text-muted-foreground">{i + 1}</span>
              <span className="grid h-11 w-11 place-items-center rounded-full bg-action-wash text-action">
                <Icon name={s.icon} size={22} />
              </span>
              <p className="mt-3 text-[16px] font-bold leading-snug">{s.t[lang]}</p>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="mine-h">
        <h2 id="mine-h" className="text-[22px] font-bold">
          {es ? "Sus revisiones" : "Your checks"}
        </h2>
        {checks.length ? (
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {checks.map((c) => (
              <li key={c.id} className="flex gap-3 rounded-2xl border border-border bg-panel p-3">
                <button onClick={() => reopen(c)} className="flex min-w-0 flex-1 gap-3 text-left">
                  {c.photo ? <img src={c.photo} alt="" className="h-20 w-20 shrink-0 rounded-xl object-cover" /> : <span className="grid h-20 w-20 shrink-0 place-items-center rounded-xl bg-secondary"><Icon name="places" size={26} /></span>}
                  <span className="min-w-0">
                    <StatusPill lang={lang} status={c.status as never} size="sm" />
                    <span className="mt-1 block text-[16px] font-bold leading-snug">{c.headline[lang]}</span>
                    <span className="block text-[14px] text-muted-foreground">
                      {placeName(c.at)[lang]}, {dayMonth(lang, localDay(c.createdAt))}
                    </span>
                  </span>
                </button>
                <button onClick={() => setChecks((xs) => xs.filter((x) => x.id !== c.id))} className="grid h-10 w-10 shrink-0 place-items-center self-start rounded-full text-muted-foreground hover:bg-secondary" aria-label={es ? "Borrar" : "Delete"}>
                  <Icon name="trash" size={18} />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-[16px] text-muted-foreground">{es ? "Todavía no hay revisiones. Se guardan solo en este teléfono." : "No checks yet. They're kept only on this phone."}</p>
        )}
      </section>
    </div>
  );
}
/** "0.3 km", "right here", "none nearby" */
const dist = (n: { km: number } | null, lang: Lang) =>
  !n ? (lang === "es" ? "ninguna cerca" : "none nearby") : n.km < 0.05 ? (lang === "es" ? "aquí mismo" : "right here") : `${(Math.round(n.km * 10) / 10).toString().replace(".", lang === "es" ? "," : ".")} km`;

const localDay = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

// ---------------------------------------------------------------- the photo: tap the water

function PhotoStep({ lang, url, sample, setSample, photoAt, photoDate, back, next }: { lang: Lang; url: string; sample: { x: number; y: number; rgb: Rgb } | null; setSample: (s: { x: number; y: number; rgb: Rgb } | null) => void; photoAt: [number, number] | null; photoDate: string | null; back: () => void; next: () => void }) {
  const es = lang === "es";
  const img = useRef<HTMLImageElement>(null);
  const read = (e: React.MouseEvent<HTMLImageElement>) => {
    const el = img.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const fx = (e.clientX - r.left) / r.width, fy = (e.clientY - r.top) / r.height;
    // the average colour in a small circle around the tap, from a copy of the photo
    const c = document.createElement("canvas");
    const k = Math.min(1, 900 / Math.max(el.naturalWidth, el.naturalHeight));
    c.width = Math.round(el.naturalWidth * k);
    c.height = Math.round(el.naturalHeight * k);
    const g = c.getContext("2d", { willReadFrequently: true })!;
    g.drawImage(el, 0, 0, c.width, c.height);
    const cx = Math.round(fx * c.width), cy = Math.round(fy * c.height), R = Math.max(4, Math.round(c.width * 0.02));
    const d = g.getImageData(Math.max(0, cx - R), Math.max(0, cy - R), R * 2, R * 2).data;
    let rr = 0, gg = 0, bb = 0, n = 0;
    for (let i = 0; i < d.length; i += 4) {
      rr += d[i];
      gg += d[i + 1];
      bb += d[i + 2];
      n++;
    }
    if (n) setSample({ x: fx, y: fy, rgb: [Math.round(rr / n), Math.round(gg / n), Math.round(bb / n)] });
  };
  const fam = sample ? FAMILIES.find((f) => f.id === colourFamily(sample.rgb)) : null;
  return (
    <div className="grid gap-6 md:grid-cols-[1.2fr_1fr] md:items-start">
      <div>
        <div className="relative overflow-hidden rounded-[24px] bg-[#111]">
          <img ref={img} src={url} alt={es ? "Su foto" : "Your photo"} onClick={read} className="mx-auto block max-h-[62vh] w-auto max-w-full cursor-crosshair select-none" draggable={false} />
          {sample && (
            <span className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `${sample.x * 100}%`, top: `${sample.y * 100}%` }} aria-hidden>
              <span className="block h-14 w-14 rounded-full border-4 border-white shadow-lg" style={{ background: `rgb(${sample.rgb.join(",")})` }} />
            </span>
          )}
          {!sample && (
            <span className="pointer-events-none absolute inset-x-0 bottom-3 mx-auto w-fit rounded-full bg-black/65 px-4 py-2 text-[15px] font-bold text-white">
              {es ? "Toque el agua en su foto" : "Tap the water in your photo"}
            </span>
          )}
        </div>
      </div>
      <div className="space-y-4">
        <h1 className="text-[28px] font-bold leading-tight">{es ? "¿Dónde está el agua?" : "Where's the water?"}</h1>
        <p className="text-[17px] text-muted-foreground">
          {es ? "Toque el agua en la foto para leer su color, más o menos. Si no hay agua en la foto, siga." : "Tap the water in the photo for a rough reading of its colour. If there's no water in it, carry on."}
        </p>
        {fam ? (
          <div className="rounded-2xl border border-border bg-panel p-4">
            <div className="flex items-center gap-3">
              <span className="h-10 w-10 shrink-0 rounded-full border border-border" style={{ background: `rgb(${sample!.rgb.join(",")})` }} />
              <div>
                <p className="text-[17px] font-bold">{fam.label[lang]}</p>
                <p className="text-[15px] leading-snug text-muted-foreground">{fam.meaning[lang]}</p>
              </div>
            </div>
          </div>
        ) : sample ? (
          <p className="rounded-2xl border border-border bg-panel p-4 text-[16px]">{es ? "Demasiado oscuro o de un color raro para leerlo. Pruebe otro punto." : "Too dark or too unusual to read. Try another spot."}</p>
        ) : null}
        <ul className="space-y-1.5 text-[15px]">
          <li className="flex items-center gap-2">
            <Icon name="places" size={18} className={photoAt ? "text-action" : "text-muted-foreground"} />
            {photoAt ? (es ? "La foto trae su ubicación." : "The photo has its location.") : es ? "La foto no trae ubicación: la marcamos en el siguiente paso." : "No location in the photo: you'll mark it next."}
          </li>
          {photoDate && (
            <li className="flex items-center gap-2">
              <Icon name="today" size={18} className="text-action" />
              {es ? `Tomada el ${dayMonth(lang, photoDate.slice(0, 10))}, ${photoDate.slice(11, 16)}` : `Taken ${dayMonth(lang, photoDate.slice(0, 10))}, ${photoDate.slice(11, 16)}`}
            </li>
          )}
        </ul>
        <Nav lang={lang} back={back} next={next} nextLabel={sample ? undefined : es ? "Seguir sin color" : "Carry on without colour"} />
      </div>
    </div>
  );
}

function Nav({ lang, back, next, disabled, nextLabel }: { lang: Lang; back: () => void; next: () => void; disabled?: boolean; nextLabel?: string }) {
  const es = lang === "es";
  return (
    <div className="flex gap-2 pt-2">
      <Button kind="quiet" onClick={back} className="flex-1 sm:flex-none">
        <Icon name="back" size={18} stroke={2.4} />
        {es ? "Atrás" : "Back"}
      </Button>
      <Button onClick={next} disabled={disabled} className="flex-1">
        {nextLabel ?? (es ? "Seguir" : "Next")}
        <Icon name="chevron" size={18} stroke={2.4} />
      </Button>
    </div>
  );
}

// ---------------------------------------------------------------- the place

function PlaceStep({ lang, b, at, setAt, photoAt, back, next }: { lang: Lang; b: Briefing; at: [number, number] | null; setAt: (a: [number, number]) => void; photoAt: [number, number] | null; back: () => void; next: () => void }) {
  const es = lang === "es";
  const [locating, setLocating] = useState<"" | "busy" | "denied" | "outside">("");
  const here = () => {
    if (!navigator.geolocation) return setLocating("denied");
    setLocating("busy");
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const a: [number, number] = [p.coords.longitude, p.coords.latitude];
        if (!inSite(a)) return setLocating("outside");
        setAt(a);
        setLocating("");
      },
      () => setLocating("denied"),
      { enableHighAccuracy: true, timeout: 12000 },
    );
  };
  return (
    <div className="grid gap-6 md:grid-cols-[1.2fr_1fr] md:items-start">
      <SiteMap
        lang={lang}
        base={b.baseMap}
        onPick={setAt}
        alt={es ? "Mapa para marcar el lugar" : "Map to mark the place"}
        markers={[{ id: "village", at: VILLAGE, label: "Caño Negro", tone: "village" }, ...(at ? [{ id: "spot", at, label: es ? "Aquí" : "Here", icon: "camera", tone: "draft" as const }] : [])]}
        zoom={at ? { at, scale: 2.4 } : null}
      />
      <div className="space-y-4">
        <h1 className="text-[28px] font-bold leading-tight">{es ? "¿Dónde es?" : "Where is it?"}</h1>
        <p className="text-[17px] text-muted-foreground">{es ? "Un punto aproximado basta. Toque el mapa, o use su ubicación si está ahí." : "An approximate spot is enough. Tap the map, or use your location if you're there."}</p>
        {photoAt && at === photoAt && (
          <p className="rounded-xl bg-action-wash px-3 py-2 text-[15px] font-bold text-action">{es ? "Marcado con la ubicación de su foto." : "Marked from your photo's location."}</p>
        )}
        <Button kind="quiet" onClick={here} className="w-full">
          <Icon name="places" size={18} />
          {locating === "busy" ? (es ? "Buscando…" : "Finding you…") : es ? "Estoy ahí: usar mi ubicación" : "I'm there: use my location"}
        </Button>
        {locating === "denied" && <p className="text-[15px] text-muted-foreground">{es ? "No se pudo usar su ubicación. Toque el mapa." : "Couldn't use your location. Tap the map instead."}</p>}
        {locating === "outside" && <p className="text-[15px] text-muted-foreground">{es ? "Usted está fuera del área que cubre el satélite. Toque el mapa." : "You're outside the area the satellite covers. Tap the map instead."}</p>}
        {at && (
          <p className="text-[17px]">
            <span className="font-bold">{placeName(at)[lang]}</span>
          </p>
        )}
        <Nav lang={lang} back={back} next={next} disabled={!at} />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- the questions, one per screen

function Tile({ on, onClick, icon, children }: { on: boolean; onClick: () => void; icon?: string; children: ReactNode }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={on}
      className={`flex min-h-[72px] items-center gap-3 rounded-2xl border-2 p-4 text-left text-[17px] font-bold transition-all ${on ? "border-action bg-action-wash text-action shadow-sm" : "border-border bg-panel hover:border-border-strong"}`}
    >
      {icon && (
        <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-full ${on ? "bg-action text-white" : "bg-secondary text-foreground"}`}>
          <Icon name={icon} size={22} />
        </span>
      )}
      <span className="flex-1">{children}</span>
    </button>
  );
}

function Questions({ lang, stage, answers, setAnswers, back, next }: { lang: Lang; stage: Stage; answers: Answers; setAnswers: (a: Answers) => void; back: () => void; next: () => void }) {
  const es = lang === "es";
  // a choice moves on by itself, like a conversation; Back undoes it
  const choose = (patch: Partial<Answers>) => {
    setAnswers({ ...answers, ...patch });
    window.setTimeout(next, 220);
  };
  const Q = ({ title, hint, children, canNext }: { title: string; hint?: string; children: ReactNode; canNext?: boolean }) => (
    <div className="mx-auto max-w-[720px]">
      <h1 className="text-[28px] font-bold leading-tight sm:text-[32px]">{title}</h1>
      {hint && <p className="mt-2 text-[17px] text-muted-foreground">{hint}</p>}
      <div className="mt-5">{children}</div>
      <div className="mt-6">
        <Nav lang={lang} back={back} next={next} disabled={!canNext} />
      </div>
    </div>
  );
  if (stage === "subject")
    return (
      <Q title={es ? "¿Qué muestra su foto?" : "What's in your photo?"} canNext={Boolean(answers.subject)}>
        <div className="grid gap-3 sm:grid-cols-2">
          {SUBJECTS.map((o) => (
            <Tile key={o.id} on={answers.subject === o.id} icon={o.icon} onClick={() => choose({ subject: o.id, intent: INTENTS_FOR[o.id].length === 1 ? INTENTS_FOR[o.id][0] : answers.subject === o.id ? answers.intent : null })}>
              {o.label[lang]}
            </Tile>
          ))}
        </div>
      </Q>
    );
  if (stage === "intent") {
    const opts = INTENTS.filter((o) => INTENTS_FOR[answers.subject ?? "unusual"].includes(o.id));
    return (
      <Q title={es ? "¿Qué quiere hacer ahí?" : "What do you want to do there?"} canNext={Boolean(answers.intent)}>
        <div className="grid gap-3 sm:grid-cols-2">
          {opts.map((o) => (
            <Tile key={o.id} on={answers.intent === o.id} icon={o.icon} onClick={() => choose({ intent: o.id })}>
              {o.label[lang]}
            </Tile>
          ))}
        </div>
      </Q>
    );
  }
  if (stage === "when")
    return (
      <Q title={es ? "¿Cuándo?" : "When?"} canNext={Boolean(answers.when)}>
        <div className="grid gap-3 sm:grid-cols-3">
          {WHENS.map((o) => (
            <Tile key={o.id} on={answers.when === o.id} icon={o.icon} onClick={() => choose({ when: o.id })}>
              {o.label[lang]}
            </Tile>
          ))}
        </div>
      </Q>
    );
  if (stage === "level")
    return (
      <Q
        title={es ? "Comparado con lo que suele ver aquí, el agua está…" : "Compared with what you usually see here, the water is…"}
        hint={es ? "Piense en un poste, un árbol o un escalón que conozca." : "Think of a post, a tree or a step you know."}
        canNext={Boolean(answers.level)}
      >
        <div className="grid gap-5 sm:grid-cols-[180px_1fr] sm:items-center">
          <Gauge level={answers.level} lang={lang} />
          <div className="grid gap-2">
            {LEVELS.map((o) => (
              <Tile key={o.id} on={answers.level === o.id} onClick={() => choose({ level: o.id })}>
                {o.label[lang]}
              </Tile>
            ))}
          </div>
        </div>
      </Q>
    );
  // flags: several, or none
  const toggle = (k: (typeof FLAGS)[number]["id"]) => setAnswers({ ...answers, flags: answers.flags.includes(k) ? answers.flags.filter((x) => x !== k) : [...answers.flags, k] });
  return (
    <Q title={es ? "¿Nota algo fuera de lo normal?" : "Do you notice anything unusual?"} hint={es ? "Elija todo lo que vea, o nada." : "Pick everything you see, or nothing."} canNext>
      <div className="grid gap-3 sm:grid-cols-2">
        {FLAGS.map((o) => (
          <Tile key={o.id} on={answers.flags.includes(o.id)} icon={o.icon} onClick={() => toggle(o.id)}>
            {o.label[lang]}
          </Tile>
        ))}
      </div>
      <button onClick={() => (setAnswers({ ...answers, flags: [] }), next())} className="mt-3 min-h-[44px] text-[16px] font-bold text-action underline underline-offset-4">
        {es ? "Nada fuera de lo normal" : "Nothing unusual"}
      </button>
    </Q>
  );
}

/** a post standing in the water, its waterline at the chosen level (a virtual staff gauge, as in CrowdWater) */
function Gauge({ level, lang }: { level: Answers["level"]; lang: Lang }) {
  const n = LEVELS.find((l) => l.id === level)?.n;
  const y = n === null || n === undefined ? 118 : 118 - n * 26; // usual at 118
  return (
    <svg viewBox="0 0 180 220" className="mx-auto w-[150px] sm:w-full" aria-hidden>
      <defs>
        <linearGradient id="g-water" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#6FA3D9" />
          <stop offset="1" stopColor="#1F5A99" />
        </linearGradient>
      </defs>
      <rect x="0" y="0" width="180" height="220" rx="20" fill="#E3EEF4" />
      {/* the usual line */}
      <line x1="20" x2="160" y1="118" y2="118" stroke="#1F5A99" strokeWidth="1.5" strokeDasharray="5 4" />
      <text x="164" y="114" fontSize="11" fill="#1F5A99" textAnchor="end" fontWeight="700">
        {lang === "es" ? "lo usual" : "usual"}
      </text>
      {/* the post */}
      <rect x="78" y="24" width="24" height="186" rx="4" fill="#A27B52" />
      {[0, 1, 2, 3, 4, 5, 6].map((k) => (
        <rect key={k} x="78" y={40 + k * 26} width="12" height="3" fill="#6E5034" />
      ))}
      <g style={{ transition: "transform .35s cubic-bezier(.16,1,.3,1)", transform: `translateY(${y - 118}px)` }}>
        <path d="M0 118 q22 -7 45 0 t45 0 t45 0 t45 0 V240 H0z" fill="url(#g-water)" opacity="0.88" />
      </g>
    </svg>
  );
}

// ---------------------------------------------------------------- the result

function Result({
  lang,
  b,
  at,
  facts,
  answers,
  family,
  sample,
  photo,
  small,
  photoDate,
  savedId,
  setSavedId,
  restart,
  edit,
}: {
  lang: Lang;
  b: Briefing;
  at: [number, number];
  facts: SpotFacts | null;
  answers: Answers;
  family: Family | null;
  sample: { rgb: Rgb } | null;
  photo: string | null;
  small: string | null;
  photoDate: string | null;
  savedId: string | null;
  setSavedId: (s: string) => void;
  restart: () => void;
  edit: () => void;
}) {
  const es = lang === "es";
  const r: CheckResult = useMemo(() => buildCheck(b, facts, answers, family, photoDate), [b, facts, answers, family, photoDate]);
  const [, setChecks] = useChecks();
  const [, setReports] = useReports();
  const [noted, setNoted] = useState(false);
  const [shared, setShared] = useState("");
  const intent = INTENTS.find((x) => x.id === answers.intent);
  const name = placeName(at);
  const save = () => {
    const c: SavedCheck = { id: savedId ?? newId(), createdAt: new Date().toISOString(), photo: small, at, photoDate, colour: sample?.rgb ?? null, answers, status: r.status, headline: r.headline };
    setChecks((xs) => [c, ...xs.filter((x) => x.id !== c.id)].slice(0, 20));
    setSavedId(c.id);
  };
  const note = () => {
    setReports((xs) => [
      { id: newId(), kind: REPORT_OF[answers.subject ?? ""] ?? (answers.flags.includes("dead_fish") || answers.flags.includes("colour") ? "dead_fish" : answers.flags.includes("ditch") ? "new_ditch" : answers.level === "lower" || answers.level === "much_lower" ? "water_down" : "other"), text: `${r.headline[lang]}. ${r.compare.you[lang]}`, at, photo: small, createdAt: new Date().toISOString(), shareWish: false },
      ...xs,
    ]);
    setNoted(true);
  };
  const share = async () => {
    const text = [`Town Lens, ${es ? "revisión de un lugar" : "spot check"}: ${name[lang]}`, r.headline[lang], r.summary[lang], ...r.phases.flatMap((p) => [`${p.title[lang]}:`, ...p.steps.map((s, i) => `${i + 1}. ${s.t[lang]}`)])].join("\n");
    try {
      if (navigator.share) await navigator.share({ title: "Town Lens", text });
      else {
        await navigator.clipboard.writeText(text);
        setShared(es ? "Copiado" : "Copied");
      }
    } catch {
      /* cancelled */
    }
  };

  // the spot on the map: lines to the nearest water now, usually and through the year
  const lines: GeoJSON.Feature[] = [];
  // the distances go in the legend: labels at the line ends would pile up on the spot when water is close
  const add = (to: { km: number; at: [number, number] } | null, kind: string) => {
    if (!to || to.km < 0.03) return;
    lines.push({ type: "Feature", properties: { kind }, geometry: { type: "LineString", coordinates: [at, to.at] } });
  };
  if (facts?.inside) {
    add(facts.nearest.persist, "well");
    add(facts.nearest.usual, "fix");
    add(facts.nearest.now, "path");
  }
  const box = [at, ...lines.flatMap((l) => (l.geometry as GeoJSON.LineString).coordinates as [number, number][])];
  const pad = 0.012;
  const focus: [number, number, number, number] = [Math.min(...box.map((p) => p[0])) - pad, Math.min(...box.map((p) => p[1])) - pad, Math.max(...box.map((p) => p[0])) + pad, Math.max(...box.map((p) => p[1])) + pad];
  const spec = { layers: [{ image: figures(b.pass).overlay }, { features: { type: "FeatureCollection" as const, features: [...lines, { type: "Feature" as const, properties: { kind: "block", label: es ? "Su foto" : "Your photo", tone: "amber", step: null }, geometry: { type: "Point" as const, coordinates: at } }] } }], focus };

  return (
    <article className="space-y-8">
      {/* the answer */}
      <header className="overflow-hidden rounded-[28px] border border-border bg-panel">
        <div className="grid md:grid-cols-[minmax(0,320px)_1fr]">
          {photo ? (
            <img src={photo} alt={es ? "Su foto" : "Your photo"} className="h-56 w-full object-cover md:h-full" />
          ) : (
            <div className="grid h-40 place-items-center bg-action-wash text-action md:h-full">
              <Icon name="places" size={48} />
            </div>
          )}
          <div className="p-5 sm:p-7">
            <p className="text-[13px] font-bold text-action">
              {es ? "Su revisión" : "Your spot check"}: {intent?.label[lang].toLowerCase()}
            </p>
            <p className="mt-1 text-[16px] text-muted-foreground">{name[lang]}</p>
            <h1 className="mt-2 text-[30px] font-bold leading-[1.1] sm:text-[36px]">{r.headline[lang]}</h1>
            <div className="mt-3">
              <StatusPill lang={lang} status={r.status} />
            </div>
            <p className="mt-3 text-[18px] leading-relaxed">{r.summary[lang]}</p>
            <div className="mt-4 flex flex-wrap gap-2 text-[13px] font-bold">
              {photoDate && <span className="rounded-full bg-secondary px-3 py-1">{es ? `Su foto del ${dayMonth(lang, photoDate.slice(0, 10))}` : `Your photo from ${dayMonth(lang, photoDate.slice(0, 10))}`}</span>}
              <span className="rounded-full bg-water-wash px-3 py-1 text-water-ink">{es ? `Vista del satélite del ${dayMonth(lang, b.date)}` : `Satellite view from ${dayMonth(lang, b.date)}`}</span>
            </div>
          </div>
        </div>
      </header>

      {/* you and the satellite */}
      <section aria-labelledby="cmp-h">
        <h2 id="cmp-h" className="text-[22px] font-bold">
          {es ? "Usted y el satélite" : "You and the satellite"}
        </h2>
        <div className="mt-3 grid items-stretch gap-3 md:grid-cols-[1fr_auto_1fr]">
          <div className="rounded-2xl border border-border bg-panel p-4">
            <p className="flex items-center gap-2 text-[13px] font-bold text-muted-foreground">
              <EyeIcon /> {es ? "Lo que usted ve" : "What you see"}
            </p>
            <p className="mt-2 text-[17px] leading-snug">{r.compare.you[lang]}</p>
          </div>
          <div className="flex items-center justify-center">
            <span
              className={`grid h-14 w-14 place-items-center rounded-full text-[22px] font-bold text-white shadow ${r.compare.kind === "agree" ? "bg-[#1E5B45]" : r.compare.kind === "differs" ? "bg-[#B7791F]" : "bg-[#8a948e]"}`}
              aria-label={r.compare.kind === "agree" ? (es ? "Coinciden" : "They agree") : r.compare.kind === "differs" ? (es ? "Distinto" : "Different") : es ? "Sin comparar" : "Not compared"}
            >
              {r.compare.kind === "agree" ? "=" : r.compare.kind === "differs" ? "≠" : "?"}
            </span>
          </div>
          <div className="rounded-2xl border border-border bg-panel p-4">
            <p className="flex items-center gap-2 text-[13px] font-bold text-water-ink">
              <SatIcon /> {es ? `El satélite, el ${dayMonth(lang, b.date)}` : `The satellite, on ${dayMonth(lang, b.date)}`}
            </p>
            <p className="mt-2 text-[17px] leading-snug">{facts ? r.compare.satellite[lang] : es ? "Leyendo…" : "Reading…"}</p>
          </div>
        </div>
        <p className={`mt-3 rounded-2xl p-4 text-[16px] leading-snug ${r.compare.kind === "agree" ? "bg-[#E4EEE8]" : r.compare.kind === "differs" ? "bg-warn-wash" : "bg-secondary"}`}>{r.compare.line[lang]}</p>
      </section>

      {/* the spot on the map, and in 3D */}
      <section aria-labelledby="map-h" className="grid gap-6 lg:grid-cols-2">
        <div className="min-w-0">
          <h2 id="map-h" className="text-[22px] font-bold">
            {es ? "Su punto en el mapa" : "Your spot on the map"}
          </h2>
          <p className="mb-3 mt-1 text-[15px] text-muted-foreground">{es ? "Líneas al agua más cercana: ahora, la usual y la de todo el año." : "Lines to the nearest water: now, usually, and all year."}</p>
          {facts ? (
            <GuideMap
              lang={lang}
              spec={spec}
              id={`check-${at[0].toFixed(4)}-${at[1].toFixed(4)}`}
              width={2200}
              alt={es ? "Mapa del punto con el agua más cercana" : "Map of the spot with the nearest water"}
              legend={[
                { color: "#1F5A99", text: { en: `Nearest water now: ${dist(facts.nearest.now, "en")}`, es: `Agua más cercana ahora: ${dist(facts.nearest.now, "es")}` } },
                { color: "#1F5A99", dashed: true, text: { en: `Where water usually is: ${dist(facts.nearest.usual, "en")}`, es: `Donde suele haber agua: ${dist(facts.nearest.usual, "es")}` } },
                { color: "#7A7F76", dashed: true, text: { en: `Water all year: ${dist(facts.nearest.persist, "en")}`, es: `Agua todo el año: ${dist(facts.nearest.persist, "es")}` } },
              ]}
            />
          ) : (
            <div className="aspect-[4/3] animate-pulse rounded-2xl bg-secondary" />
          )}
        </div>
        <div className="min-w-0">
          <h2 className="text-[22px] font-bold">{es ? "Su punto en 3D" : "Your spot in 3D"}</h2>
          <p className="mb-3 mt-1 text-[15px] text-muted-foreground">{es ? "El terreno alrededor (relieve exagerado), con el agua donde la vio el satélite." : "The ground around it (relief exaggerated), with water where the satellite saw it."}</p>
          <Suspense fallback={<div className="aspect-[4/3] animate-pulse rounded-2xl bg-[#0E2A33]" />}>
            <Spot3D at={at} lang={lang} />
          </Suspense>
        </div>
      </section>

      {/* the water in the photo */}
      {sample && family && (
        <section aria-labelledby="col-h">
          <div className="flex flex-wrap items-center gap-2">
            <h2 id="col-h" className="text-[22px] font-bold">
              {es ? "El agua en su foto" : "The water in your photo"}
            </h2>
            <SdgChips lang={lang} sdg={["6.3"]} />
          </div>
          <ColourBar lang={lang} rgb={sample.rgb} family={family} b={b} />
        </section>
      )}

      {/* the plan */}
      <section aria-labelledby="plan-h">
        <h2 id="plan-h" className="text-[22px] font-bold">
          {es ? "Su plan" : "Your plan"}
        </h2>
        <ol className="mt-4 grid gap-4 md:grid-cols-3">
          {r.phases.map((p, pi) => (
            <li key={p.id} className="relative rounded-2xl border border-border bg-panel p-5">
              <div className="flex items-center gap-3">
                <span className="grid h-10 w-10 place-items-center rounded-full bg-action text-[16px] font-bold text-white">{pi + 1}</span>
                <h3 className="text-[18px] font-bold">{p.title[lang]}</h3>
              </div>
              <ul className="mt-3 space-y-2.5">
                {p.steps.map((s) => (
                  <li key={s.t.en} className="flex gap-2.5 text-[16px] leading-snug">
                    <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-action" aria-hidden />
                    {s.t[lang]}
                  </li>
                ))}
              </ul>
              {pi < r.phases.length - 1 && <span className="absolute -right-3 top-1/2 hidden h-6 w-6 -translate-y-1/2 place-items-center rounded-full border border-border bg-panel text-muted-foreground md:grid" aria-hidden>›</span>}
            </li>
          ))}
        </ol>
      </section>

      {(answers.intent === "irrigate" || answers.intent === "cattle") && r.status !== "looks_okay" && (
        <BackupWater lang={lang} at={at} purpose={answers.intent === "cattle" ? "cattle" : "crops"} label={answers.intent === "cattle" ? { en: "your cattle here", es: "su ganado aquí" } : { en: "this field", es: "este campo" }} />
      )}

      {r.tell.length > 0 && (
        <section aria-labelledby="tell-h">
          <h2 id="tell-h" className="text-[22px] font-bold">
            {es ? "A quién avisar" : "Who to tell"}
          </h2>
          <ul className="mt-3 grid gap-3 sm:grid-cols-2">
            {r.tell.map((t) => (
              <li key={t.who.en + t.why.en} className="rounded-2xl border border-border bg-panel p-4">
                <p className="text-[17px] font-bold">{t.who[lang]}</p>
                <p className="mt-1 text-[15px] leading-snug text-muted-foreground">{t.why[lang]}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="space-y-2 rounded-2xl border-l-4 border-warn bg-warn-wash p-5">
        {r.watch.map((w) => (
          <p key={w.en} className="text-[16px] leading-snug">
            {w[lang]}
          </p>
        ))}
      </section>

      <Why lang={lang} lines={r.why} sdg={r.sdg} />

      {/* what to do with it: the full set here, a slim bar that stays in reach below */}
      <section className="rounded-2xl border border-border bg-panel p-4">
        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={save} className="flex-1 sm:flex-none">
            {savedId ? (es ? "✓ Guardada" : "✓ Saved") : es ? "Guardar revisión" : "Save this check"}
          </Button>
          <Go to={`/hoy/places?add=${KIND_OF[answers.subject ?? "unusual"]}&at=${at[0].toFixed(5)},${at[1].toFixed(5)}`} className="inline-flex min-h-[48px] items-center rounded-full border border-border-strong px-4 text-[16px] font-bold hover:bg-secondary">
            {es ? "Guardar lugar" : "Save place"}
          </Go>
          <button onClick={note} disabled={noted} className="inline-flex min-h-[48px] items-center rounded-full border border-border-strong px-4 text-[16px] font-bold hover:bg-secondary disabled:opacity-60">
            {noted ? (es ? "✓ En sus notas" : "✓ In your notes") : es ? "Agregar a mis notas" : "Add to my notes"}
          </button>
          <button onClick={share} className="inline-flex min-h-[48px] items-center rounded-full border border-border-strong px-4 text-[16px] font-bold hover:bg-secondary">
            {shared || (es ? "Compartir" : "Share")}
          </button>
          <Go
            to={`/hoy/requests?kind=${REPORT_OF[answers.subject ?? ""] ?? (answers.flags.includes("dead_fish") || answers.flags.includes("colour") ? "dead_fish" : answers.flags.includes("ditch") ? "new_ditch" : answers.level === "lower" || answers.level === "much_lower" ? "water_down" : "other")}&at=${at[0].toFixed(5)},${at[1].toFixed(5)}&text=${encodeURIComponent(`${r.headline[lang]}. ${r.compare.you[lang]}`)}`}
            className="inline-flex min-h-[48px] items-center rounded-full border border-border-strong px-4 text-[16px] font-bold hover:bg-secondary"
          >
            {es ? "Mandar a la oficina del refugio" : "Send to the refuge office"}
          </Go>
        </div>
        <div className="mt-2 flex flex-wrap gap-x-4">
          <button onClick={edit} className="min-h-[44px] text-[15px] font-bold text-action underline underline-offset-4">
            {es ? "Cambiar respuestas" : "Change answers"}
          </button>
          <button onClick={restart} className="min-h-[44px] text-[15px] font-bold text-action underline underline-offset-4">
            {es ? "Nueva revisión" : "New check"}
          </button>
        </div>
      </section>
      <div className="sticky bottom-[calc(76px+env(safe-area-inset-bottom))] z-20 flex items-center gap-2 rounded-full border border-border bg-panel/95 p-1.5 pl-4 shadow-lg backdrop-blur md:bottom-4 md:mx-auto md:max-w-[460px]">
        <span className="min-w-0 flex-1 truncate text-[15px] font-bold">{r.headline[lang]}</span>
        <button onClick={save} className="inline-flex min-h-[44px] shrink-0 items-center rounded-full bg-action px-4 text-[15px] font-bold text-white">
          {savedId ? (es ? "✓ Guardada" : "✓ Saved") : es ? "Guardar" : "Save"}
        </button>
      </div>
    </article>
  );
}

/** the colour families as a bar, with a pin where the photo's water falls, and the satellite's lagoon-wide reading */
function ColourBar({ lang, rgb, family, b }: { lang: Lang; rgb: Rgb; family: Family; b: Briefing }) {
  const es = lang === "es";
  const i = FAMILIES.findIndex((f) => f.id === family);
  const fam = FAMILIES[i];
  return (
    <div className="mt-3 rounded-2xl border border-border bg-panel p-5">
      <div className="relative pt-9">
        {i >= 0 && (
          <span className="absolute top-0 -translate-x-1/2 text-center" style={{ left: `${((i + 0.5) / FAMILIES.length) * 100}%` }}>
            <span className="mx-auto block h-7 w-7 rounded-full border-[3px] border-white shadow-md" style={{ background: `rgb(${rgb.join(",")})` }} />
            <span className="mx-auto block h-2 w-0.5 bg-foreground/60" />
          </span>
        )}
        <div className="flex h-5 overflow-hidden rounded-full">
          {FAMILIES.map((f) => (
            <span key={f.id} className="flex-1" style={{ background: f.swatch }} />
          ))}
        </div>
        <div className="mt-1.5 grid text-center text-[12px] font-bold text-muted-foreground" style={{ gridTemplateColumns: `repeat(${FAMILIES.length}, 1fr)` }}>
          {FAMILIES.map((f) => (
            <span key={f.id}>{f.label[lang]}</span>
          ))}
        </div>
      </div>
      <p className="mt-4 text-[17px] leading-snug">{fam ? fam.meaning[lang] : es ? "Un color raro: tómelo como una señal para avisar." : "An unusual colour: treat it as a reason to tell someone."}</p>
      {b.colour && (
        <p className="mt-2 text-[15px] text-muted-foreground">
          {es
            ? `Desde el satélite, el último día despejado (${dayMonth(lang, b.colour.date)}) la laguna se veía ${b.colour.level === "usual" ? "con su color normal" : "más turbia de lo normal"}.`
            : `From the satellite, on the last clear day (${dayMonth(lang, b.colour.date)}) the lagoon looked ${b.colour.level === "usual" ? "its usual colour" : "cloudier than usual"}.`}
        </p>
      )}
    </div>
  );
}

const EyeIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
    <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);
const SatIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden>
    <rect x="9" y="9" width="6" height="6" transform="rotate(45 12 12)" />
    <path d="M4 4l4 4M16 16l4 4M2 9l4-3 3 3-4 3zM22 15l-4 3-3-3 4-3z" />
  </svg>
);
