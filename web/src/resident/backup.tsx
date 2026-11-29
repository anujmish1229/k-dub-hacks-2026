// "Where backup water could come from": when a page says to plan a backup water source, this shows real places for
// it, numbered by distance (the nearest water that lasts through the year, the nearest named river, and water that's
// there now but may dry up), on a map with a line from the field or pasture to each, on a distance ruler, and as
// cards with direction, reliability and a rough idea of how to get the water there. Then the other ways to have
// water ready (rain tanks, a pond, a well, neighbours) and the permit note. Read from guidance.backupSources().
import { useEffect, useState } from "react";
import type { Lang } from "../i18n";
import { backupSources, type BackupPlan, type BackupSource, type T } from "./guidance";
import { GuideMap, Icon, SdgChips } from "./ui";
import { figures, passes } from "../data";
import { SkyIcon } from "./weather";

const KIND_STYLE: Record<BackupSource["kind"], { line: string; color: string; dashed: boolean; tone: string; tag: T }> = {
  yearround: { line: "path", color: "#1F5A99", dashed: false, tone: "blue", tag: { en: "All year", es: "Todo el año" } },
  river: { line: "fix", color: "#1F5A99", dashed: true, tone: "blue", tag: { en: "River", es: "Río" } },
  now: { line: "outlet", color: "#B4532A", dashed: true, tone: "ochre", tag: { en: "May dry up", es: "Puede secarse" } },
};
const kmWord = (v: number, lang: Lang) => (v < 0.05 ? (lang === "es" ? "aquí mismo" : "right here") : `${(Math.round(v * 10) / 10).toString().replace(".", lang === "es" ? "," : ".")} km`);

export function BackupWater({ lang, at, purpose, label, id = "backup" }: { lang: Lang; at: [number, number]; purpose: "crops" | "cattle"; label: T; id?: string }) {
  const es = lang === "es";
  const [plan, setPlan] = useState<BackupPlan | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    setPlan(undefined);
    backupSources(at, purpose).then((p) => live && setPlan(p));
    return () => {
      live = false;
    };
  }, [at[0], at[1], purpose]); // eslint-disable-line react-hooks/exhaustive-deps

  const head = (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-[13px] font-bold uppercase tracking-[0.1em] text-action">{es ? "Agua de respaldo" : "Backup water"}</p>
        <SdgChips lang={lang} sdg={["6.4"]} />
      </div>
      <h2 className="mt-1 text-[24px] font-bold leading-tight">{es ? "De dónde podría venir el agua de respaldo" : "Where backup water could come from"}</h2>
      <p className="mt-1 text-[16px] text-muted-foreground">
        {es ? `Para ${label.es}: lugares reales en el mapa, por distancia, y otras formas de tener agua lista.` : `For ${label.en}: real places on the map, by distance, and other ways to have water ready.`}
      </p>
    </div>
  );
  if (plan === undefined)
    return (
      <section id={id} className="scroll-mt-24 space-y-3" aria-busy="true">
        {head}
        <div className="h-48 animate-pulse rounded-2xl bg-secondary" />
      </section>
    );
  if (!plan) return null;

  const S = plan.sources;
  // the map: a numbered line to each source, the field or pasture marked
  const feats: GeoJSON.Feature[] = [];
  for (const s of S) {
    const st = KIND_STYLE[s.kind];
    feats.push({ type: "Feature", properties: { kind: st.line }, geometry: { type: "LineString", coordinates: [at, s.at] } });
    feats.push({ type: "Feature", properties: { kind: "label", label: kmWord(s.km, lang), tone: st.tone, step: s.n }, geometry: { type: "Point", coordinates: s.at } });
  }
  feats.push({ type: "Feature", properties: { kind: "block", label: purpose === "cattle" ? (es ? "Su potrero" : "Your pasture") : es ? "Su campo" : "Your field", tone: "amber", step: null }, geometry: { type: "Point", coordinates: at } });
  const pts = [at, ...S.map((s) => s.at)];
  const pad = 0.01;
  const focus: [number, number, number, number] = [Math.min(...pts.map((p) => p[0])) - pad, Math.min(...pts.map((p) => p[1])) - pad, Math.max(...pts.map((p) => p[0])) + pad, Math.max(...pts.map((p) => p[1])) + pad];
  const max = Math.max(0.5, ...S.map((s) => s.km)) * 1.12;

  const others: { icon: React.ReactNode; title: T; text: T }[] = [
    {
      icon: <SkyIcon s="rain" size={30} />,
      title: { en: "Rain tanks", es: "Tanques de lluvia" },
      text: plan.wet
        ? { en: `Collect rain from roofs into covered tanks in the wet months (${plan.wet.en}).`, es: `Recoja la lluvia de los techos en tanques tapados en los meses lluviosos (${plan.wet.es}).` }
        : { en: "Collect rain from roofs into covered tanks while it rains.", es: "Recoja la lluvia de los techos en tanques tapados mientras llueve." },
    },
    {
      icon: <PondIcon />,
      title: purpose === "cattle" ? { en: "A tank and a trough", es: "Un tanque y un bebedero" } : { en: "A storage pond", es: "Un reservorio" },
      text:
        purpose === "cattle"
          ? { en: "A covered tank feeding a trough with a float valve wastes less and keeps cattle off soft edges.", es: "Un tanque tapado que llene un bebedero con flotador desperdicia menos y aleja al ganado de las orillas blandas." }
          : plan.dry
            ? { en: `Fill a pond or reservoir in the wet months so it lasts through the dry ones (${plan.dry.en}).`, es: `Llene un reservorio en los meses lluviosos para que dure en los secos (${plan.dry.es}).` }
            : { en: "Fill a pond or reservoir in the wet months so it lasts through the dry ones.", es: "Llene un reservorio en los meses lluviosos para que dure en los secos." },
    },
    {
      icon: <Icon name="home" size={28} />,
      title: { en: "A well", es: "Un pozo" },
      text: { en: "A well can reach water underground when surface water is low. Drilling one needs a permit.", es: "Un pozo puede llegar al agua subterránea cuando baja el agua superficial. Hacer uno requiere permiso." },
    },
    {
      icon: <Icon name="community" size={28} />,
      title: purpose === "cattle" ? { en: "Neighbours", es: "Vecinos" } : { en: "Ask for advice", es: "Pida consejo" },
      text:
        purpose === "cattle"
          ? { en: "Share a pump, a tank or a trough with neighbours rather than each digging new ditches.", es: "Comparta una bomba, un tanque o un bebedero con vecinos en vez de abrir cada uno zanjas nuevas." }
          : { en: "Your local MAG office can advise on water for your crops.", es: "La agencia del MAG puede aconsejarle sobre el agua para sus cultivos." },
    },
  ];

  return (
    <section id={id} aria-label={es ? "Agua de respaldo" : "Backup water"} className="scroll-mt-24 space-y-5">
      {head}
      {S.length > 0 ? (
        <div className="grid gap-5 lg:grid-cols-[1.05fr_1fr]">
          <div className="min-w-0">
            <GuideMap
              lang={lang}
              id={`backup-${purpose}-${at[0].toFixed(4)}-${at[1].toFixed(4)}`}
              width={2000}
              spec={{ layers: [{ image: passes.length ? figures(passes[passes.length - 1]).overlay : null }, { features: { type: "FeatureCollection", features: feats } }], focus }}
              alt={es ? "Mapa con líneas desde su terreno a cada fuente de agua" : "Map with lines from your land to each water source"}
              legend={S.map((s) => ({ color: KIND_STYLE[s.kind].color, dashed: KIND_STYLE[s.kind].dashed, text: { en: `${s.n}. ${s.name.en}`, es: `${s.n}. ${s.name.es}` } }))}
            />
          </div>
          <div className="min-w-0 space-y-4">
            {/* the distance ruler: the land at 0, each source where it falls */}
            <div className="rounded-2xl border border-border bg-panel p-4">
              <p className="text-[13px] font-bold uppercase tracking-[0.08em] text-muted-foreground">{es ? "Qué tan lejos" : "How far"}</p>
              <div className="relative mb-12 ml-12 mr-3 mt-14 h-1.5 rounded-full bg-border-strong" role="img" aria-label={S.map((s) => `${s.n}. ${s.name[lang]}: ${kmWord(s.km, lang)}`).join("; ")}>
                {/* the field sits just before 0, so a source right beside it never covers it */}
                <span className="absolute -left-11 -top-[13px] text-center">
                  <span className="mx-auto grid h-8 w-8 place-items-center rounded-full bg-[#B7791F] text-white shadow">
                    <Icon name={purpose === "cattle" ? "livestock" : "farming"} size={17} stroke={2.3} />
                  </span>
                </span>
                {S.map((s, k) => {
                  const st = KIND_STYLE[s.kind];
                  const above = k % 2 === 1;
                  return (
                    <span key={s.n} className="absolute top-0 -translate-x-1/2" style={{ left: `${(s.km / max) * 100}%` }}>
                      <span className="absolute left-1/2 top-[-11px] grid h-7 w-7 -translate-x-1/2 place-items-center rounded-full border-2 border-white text-[13px] font-bold text-white shadow" style={{ background: st.color }}>
                        {s.n}
                      </span>
                      <span className={`absolute left-1/2 -translate-x-1/2 whitespace-nowrap text-[13px] font-bold ${above ? "bottom-[22px]" : "top-[22px]"}`}>{kmWord(s.km, lang)}</span>
                    </span>
                  );
                })}
                <span className="absolute -bottom-9 left-0 text-[12px] text-muted-foreground">0</span>
                <span className="absolute -bottom-9 right-0 text-[12px] text-muted-foreground">{kmWord(max, lang)}</span>
              </div>
            </div>
            <ol className="space-y-3">
              {S.map((s) => {
                const st = KIND_STYLE[s.kind];
                return (
                  <li key={s.n} className="flex gap-3 rounded-2xl border border-border bg-panel p-4">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-[15px] font-bold text-white" style={{ background: st.color }}>
                      {s.n}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <p className="text-[17px] font-bold leading-snug">{s.name[lang]}</p>
                        <span className="rounded-full px-2 py-0.5 text-[12px] font-bold" style={{ color: st.color, background: `${st.color}1A` }}>
                          {st.tag[lang]}
                        </span>
                      </div>
                      <p className="text-[15px] font-bold text-muted-foreground">
                        {es ? `${kmWord(s.km, lang)} al ${s.dir.es}` : `${kmWord(s.km, lang)} ${s.dir.en}`}
                      </p>
                      <p className="mt-1 text-[15px] leading-snug">{s.reliability[lang]}</p>
                      <p className="mt-1 text-[15px] leading-snug text-muted-foreground">
                        <span className="font-bold text-foreground">{es ? "Cómo llevarla: " : "Getting it there: "}</span>
                        {s.move[lang]}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>
        </div>
      ) : (
        <p className="rounded-2xl border border-border bg-panel p-4 text-[16px]">{es ? "No hay agua mapeada cerca de este punto. Mire las otras opciones." : "There's no mapped water near this spot. See the other options below."}</p>
      )}

      <div>
        <h3 className="text-[18px] font-bold">{es ? "Otras formas de tener agua lista" : "Other ways to have water ready"}</h3>
        <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {others.map((o) => (
            <li key={o.title.en} className="rounded-2xl border border-border bg-panel p-4">
              <span className="grid h-11 w-11 place-items-center rounded-full bg-action-wash text-action">{o.icon}</span>
              <p className="mt-2 text-[16px] font-bold">{o.title[lang]}</p>
              <p className="mt-1 text-[15px] leading-snug text-muted-foreground">{o.text[lang]}</p>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-[14px] leading-snug text-muted-foreground">
          {es
            ? "Sacar agua de un río, de la laguna o de un pozo nuevo suele requerir permiso (una concesión) de la Dirección de Agua del MINAE. Las distancias son en línea recta; el camino real puede ser más largo."
            : "Taking water from a river, the lagoon or a new well usually needs a permit (a concession) from MINAE's Dirección de Agua. Distances are in a straight line; the real way may be longer."}
        </p>
      </div>
    </section>
  );
}

const PondIcon = () => (
  <svg viewBox="0 0 32 32" width={28} height={28} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden>
    <ellipse cx="16" cy="19" rx="12" ry="6" />
    <path d="M9 19c2-1.2 4-1.2 6 0s4 1.2 6 0" />
    <path d="M16 4c-2.6 3.6-4 6-4 7.6a4 4 0 0 0 8 0C20 10 18.6 7.6 16 4z" />
  </svg>
);
