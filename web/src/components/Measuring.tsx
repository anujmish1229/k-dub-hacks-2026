// Following a "Measure with NISAR" job (lib/measure.ts, pipeline/serve.py): the stage list, time so far and the
// queue. MeasureProgress sits in the chooser's area panel; MeasuringPage is /map/area-… before the area is ready.
import { useEffect, useState } from "react";
import { Mark } from "../App";
import { measureStatus, NoServer, type MeasureStatus } from "../lib/measure";
import type { Lang } from "../i18n";

const SERVER_CMD = "cd pipeline && uv run python serve.py";

/** Polls the job every 3 s until it is ready or failed. `noServer` when the measuring server isn't running. */
export function useMeasure(slug: string | null) {
  const [st, setSt] = useState<MeasureStatus | null>(null);
  const [noServer, setNoServer] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!slug) return;
    let live = true;
    let timer = 0;
    const tick = async () => {
      try {
        const r = await measureStatus(slug);
        if (!live) return;
        setNoServer(false);
        setSt(r.body);
        if (r.body.state === "ready" || r.body.state === "failed") return;
      } catch (e) {
        if (!live) return;
        if (e instanceof NoServer) setNoServer(true);
      }
      timer = window.setTimeout(tick, 3000);
    };
    tick();
    const clock = window.setInterval(() => setNow(Date.now()), 1000);
    return () => {
      live = false;
      window.clearTimeout(timer);
      window.clearInterval(clock);
    };
  }, [slug]);
  return { st, noServer, now };
}

const mmss = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

export function ServerMissing({ lang }: { lang: Lang }) {
  const es = lang === "es";
  // on the hosted site there is no measuring server: it needs a NASA Earthdata login, so it runs on the team's laptop
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(window.location.hostname);
  if (!local)
    return (
      <div className="text-[15.5px] leading-snug">
        <p>
          {es
            ? "Medir un área nueva necesita una cuenta de NASA Earthdata, así que corre en la computadora del equipo durante la demo en vivo (3 a 5 minutos). Mientras tanto, abra una que ya se midió:"
            : "Measuring a new area needs a NASA Earthdata login, so it runs on the team's laptop during the live demo (3 to 5 minutes). Meanwhile, open one measured earlier:"}
        </p>
        <a href="/map/area-9bfd30385a" className="mt-1.5 inline-block italic underline underline-offset-4 hover:text-white">
          Lake Istokpoga, Florida
        </a>
      </div>
    );
  return (
    <div className="text-[15.5px] leading-snug">
      <p>{es ? "El servidor de medición no está corriendo. Inícielo en una terminal:" : "The measuring server isn't running. Start it in a terminal:"}</p>
      <code className="mt-1.5 block bg-background px-2 py-1 font-mono text-[12.5px]">{SERVER_CMD}</code>
    </div>
  );
}

export function MeasureProgress({ lang, slug, compact }: { lang: Lang; slug: string; compact?: boolean }) {
  return <MeasureProgressView lang={lang} job={useMeasure(slug)} compact={compact} />;
}

/** The progress for a job someone else is already following (one poller per job). */
export function MeasureProgressView({ lang, job, compact }: { lang: Lang; job: ReturnType<typeof useMeasure>; compact?: boolean }) {
  const es = lang === "es";
  const { st, noServer, now } = job;
  if (noServer) return <ServerMissing lang={lang} />;
  if (!st) return <p className="text-[15.5px] italic text-muted-foreground">{es ? "Conectando…" : "Connecting…"}</p>;
  if (st.state === "failed")
    return (
      <p className="text-[15.5px] leading-snug">
        <span className="text-dry">{es ? "No se pudo medir. " : "Couldn't measure it. "}</span>
        {st.message}
      </p>
    );
  if (st.state === "ready")
    return (
      <p className="text-[15.5px]">
        <span className="text-water-ink">✓</span> {es ? "Medida. Ya puede revisar la pasada paso a paso." : "Measured. You can now check its pass step by step."}
      </p>
    );
  const since = st.state === "running" && st.startedAt ? now - st.startedAt * 1000 : null;
  return (
    <div>
      <ol className={compact ? "space-y-0.5 text-[14.5px]" : "space-y-1.5 text-[17px]"}>
        {st.stages.map((s) => {
          const done = st.done.includes(s.id);
          const cur = st.state === "running" && st.stage === s.id;
          return (
            <li key={s.id} className={`flex gap-2 ${done ? "" : cur ? "text-foreground" : "text-faint"}`}>
              <span className={`w-4 shrink-0 font-mono ${done ? "text-water-ink" : ""}`} aria-hidden>
                {done ? "✓" : cur ? "›" : "·"}
              </span>
              <span className={cur ? "italic" : ""}>
                {s.label}
                {cur ? "…" : ""}
              </span>
            </li>
          );
        })}
      </ol>
      <p className={`mt-2 font-mono text-faint ${compact ? "text-[12px]" : "text-[13px]"}`}>
        {st.state === "queued"
          ? st.position
            ? es
              ? `${st.position} área(s) antes que la suya`
              : `${st.position} area(s) ahead of yours`
            : es
              ? "En cola"
              : "Queued"
          : since !== null
            ? es
              ? `${mmss(since)} hasta ahora · suele tardar de 3 a 5 minutos`
              : `${mmss(since)} so far · usually 3 to 5 minutes`
            : ""}
      </p>
    </div>
  );
}

/** /map/area-… while the area is queued, running, failed, or the server is down. Reloads itself when ready. */
export function MeasuringPage({ lang, slug }: { lang: Lang; slug: string }) {
  const es = lang === "es";
  const job = useMeasure(slug);
  const { st, noServer } = job;
  useEffect(() => {
    if (st?.state === "ready") window.location.reload();
  }, [st?.state]);
  useEffect(() => {
    document.title = `Town Lens, ${st?.site?.name ?? (es ? "midiendo" : "measuring")}`;
  }, [st?.site?.name, es]);
  const failed = st?.state === "failed" || st?.state === "unknown";
  return (
    <div className="min-h-dvh bg-background">
      <header className="p-6">
        <Mark lang={lang} sub={es ? "Medir con NISAR" : "Measure with NISAR"} />
      </header>
      <main className="mx-auto max-w-[620px] px-6 pb-20 pt-8">
        <div className="font-mono text-[12.5px] uppercase text-faint">{es ? "Paso 0" : "Step 0"}</div>
        <h1 className="mt-1 text-[48px] italic leading-[1.02]">{st?.site?.name ?? (es ? "Su área" : "Your area")}</h1>
        {st?.site && (
          <p className="mt-2 text-[17px] text-muted-foreground">
            {[st.site.place, st.site.country].filter(Boolean).join(", ")}
          </p>
        )}
        <p className="mt-6 max-w-[52ch] text-[18px] leading-snug">
          {failed
            ? es
              ? "Esta área no se pudo medir."
              : "This area couldn't be measured."
            : es
              ? "Town Lens está leyendo las últimas pasadas de NISAR sobre esta área y comparándolas con los mapas OPERA de la NASA. Cuando termine, empieza la revisión paso a paso."
              : "Town Lens is reading the latest NISAR passes over this area and checking them against NASA's OPERA water maps. When it's done, the step-by-step check starts here."}
        </p>
        <div className="mt-8 border border-border bg-panel px-5 py-4">{noServer ? <ServerMissing lang={lang} /> : <MeasureProgressView lang={lang} job={job} />}</div>
        <a href="/americas" className="mt-8 inline-block text-[16px] italic text-muted-foreground underline underline-offset-4 hover:text-foreground">
          {failed ? (es ? "Elegir otro lugar" : "Choose another place") : es ? "Volver a elegir un lugar mientras tanto" : "Back to choosing a place meanwhile"}
        </a>
      </main>
    </div>
  );
}
