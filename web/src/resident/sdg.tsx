// "Your wetland and the UN water goals": what SDG 6 means for Caño Negro, in residents' words. The lagoon itself
// (6.6, measured on the technical side as indicator 6.6.1), then the other targets as practical links: the water's
// colour (6.3), drinking water and sanitation (6.1, 6.2), using water wisely (6.4) and residents taking part (6.b);
// what residents can do for the wetland; and where its water comes from and goes, a river basin shared with
// Nicaragua (6.5, explained, not measured).
import type { Lang } from "../i18n";
import { dayMonth, type Briefing, type Sdg, type T } from "./guidance";
import { Go } from "./ResidentApp";
import { Icon, SdgChips } from "./ui";

type Target = { sdg: Sdg[]; title: T; line: T; to: string; link: T; external?: boolean };

export function YourWetland({ b, lang }: { b: Briefing; lang: Lang }) {
  const es = lang === "es";
  const low = b.ratio < 0.85;
  const colour: T = b.colour
    ? b.colour.level === "usual"
      ? { en: `On the last clear day (${dayMonth("en", b.colour.date)}), the water's colour looked usual. A colour signal, not a test.`, es: `El último día despejado (${dayMonth("es", b.colour.date)}), el color del agua se veía normal. Una señal de color, no un análisis.` }
      : { en: `On the last clear day (${dayMonth("en", b.colour.date)}), the water looked cloudier than usual. A colour signal, not a test.`, es: `El último día despejado (${dayMonth("es", b.colour.date)}), el agua se veía más turbia de lo normal. Una señal de color, no un análisis.` }
    : { en: "The water's colour can only be seen on clear days; there's none recent.", es: "El color del agua solo se ve en días despejados; no hay uno reciente." };
  const targets: Target[] = [
    { sdg: ["6.6"], title: { en: "The lagoon", es: "La laguna" }, line: b.waterLine, to: "/tech#sdg", link: { en: "How it's measured (UN indicator 6.6.1)", es: "Cómo se mide (indicador 6.6.1 de la ONU)" }, external: true },
    { sdg: ["6.3"], title: { en: "The water's colour", es: "El color del agua" }, line: colour, to: "/hoy/map?layer=colour", link: { en: "See it on the map", es: "Verlo en el mapa" } },
    {
      sdg: ["6.1", "6.2"],
      title: { en: "Drinking water and sanitation", es: "Agua potable y saneamiento" },
      line: { en: "Floodwater can mix wells and latrines. What to check, and who tests your water.", es: "El agua de una inundación puede mezclar pozos y letrinas. Qué revisar y quién analiza su agua." },
      to: "/hoy/home-water",
      link: { en: "What to check", es: "Qué revisar" },
    },
    {
      sdg: ["6.4"],
      title: { en: "Using water wisely", es: "Usar bien el agua" },
      line: low ? { en: "The lagoon is low: simple ways to save water on the farm.", es: "La laguna está baja: formas sencillas de ahorrar agua en la finca." } : { en: "Plan your water before the dry months.", es: "Planee su agua antes de los meses secos." },
      to: low ? "/hoy/farming#save" : "/hoy/farming",
      link: { en: "Water tips for farms", es: "Consejos de agua para fincas" },
    },
    {
      sdg: ["6.b"],
      title: { en: "Your part", es: "Su parte" },
      line: { en: "What you see on the ground fills gaps the satellite can't. Your notes help SINAC, the municipality and your ASADA.", es: "Lo que usted ve en el terreno llena huecos que el satélite no ve. Sus notas ayudan a SINAC, a la municipalidad y a su ASADA." },
      to: "/hoy/community",
      link: { en: "Tell us what you see", es: "Cuéntenos lo que ve" },
    },
  ];
  const flow: { name: T; note: T; here?: boolean }[] = [
    { name: { en: "Río Frío", es: "Río Frío" }, note: { en: "brings water from upstream", es: "trae el agua desde arriba" } },
    { name: { en: "Caño Negro lagoon", es: "Laguna Caño Negro" }, note: { en: "you are here", es: "usted está aquí" }, here: true },
    { name: { en: "Los Chiles", es: "Los Chiles" }, note: { en: "the river flows on north", es: "el río sigue al norte" } },
    { name: { en: "Río San Juan basin", es: "Cuenca del río San Juan" }, note: { en: "shared with Nicaragua", es: "compartida con Nicaragua" } },
  ];
  return (
    <section id="sdg" aria-labelledby="sdg-h" className="scroll-mt-24 overflow-hidden rounded-[24px] border border-[#26BDE2]/40 bg-panel">
      <div className="px-5 pb-5 pt-5 sm:px-7" style={{ background: "linear-gradient(180deg, rgba(38,189,226,0.14), rgba(38,189,226,0))" }}>
        <p className="text-[13px] font-bold uppercase tracking-[0.12em] text-[#0B6E8A]">{es ? "Su humedal · ODS 6 de la ONU" : "Your wetland · UN SDG 6"}</p>
        <h2 id="sdg-h" className="mt-1 text-[24px] font-bold leading-tight md:text-[28px]">
          {es ? "Caño Negro y las metas del agua de la ONU" : "Caño Negro and the UN water goals"}
        </h2>
        <p className="mt-2 max-w-[66ch] text-[17px] leading-relaxed">
          {es
            ? "Caño Negro es un humedal protegido de importancia internacional (un sitio Ramsar). La ONU sigue cuánta agua tienen humedales como este, y Town Lens lo mide para esta laguna cada vez que pasa el satélite. Esto es lo que cada meta del agua significa aquí:"
            : "Caño Negro is a protected wetland of international importance (a Ramsar site). The UN tracks how much water wetlands like it hold, and Town Lens measures it for this lagoon every time the satellite passes. Here's what each water goal means here:"}
        </p>
      </div>

      <ul className="grid gap-3 px-5 sm:grid-cols-2 sm:px-7 lg:grid-cols-3">
        {targets.map((t) => (
          <li key={t.sdg.join()} className="flex flex-col rounded-2xl border border-border bg-background p-4">
            <SdgChips lang={lang} sdg={t.sdg} />
            <p className="mt-3 text-[18px] font-bold">{t.title[lang]}</p>
            <p className="mt-1 flex-1 text-[16px] leading-snug">{t.line[lang]}</p>
            {t.external ? (
              <a href={t.to} className="mt-2 inline-flex min-h-[40px] items-center gap-1 text-[15px] font-bold text-action underline-offset-4 hover:underline">
                {t.link[lang]}
                <Icon name="chevron" size={14} stroke={2.6} />
              </a>
            ) : (
              <Go to={t.to} className="mt-2 inline-flex min-h-[40px] items-center gap-1 text-[15px] font-bold text-action underline-offset-4 hover:underline">
                {t.link[lang]}
                <Icon name="chevron" size={14} stroke={2.6} />
              </Go>
            )}
          </li>
        ))}
      </ul>

      <div className="mt-6 grid gap-6 border-t border-border px-5 py-5 sm:px-7 md:grid-cols-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-[19px] font-bold">{es ? "Lo que usted puede hacer por el humedal" : "What you can do for the wetland"}</h3>
            <SdgChips lang={lang} sdg={["6.6"]} />
          </div>
          <ul className="mt-3 space-y-2 text-[16px] leading-snug">
            {[
              { en: "Don't dig new ditches or drains toward the lagoon: they dry out the wetland everyone uses.", es: "No abra zanjas ni drenajes nuevos hacia la laguna: secan el humedal que todos usamos." },
              { en: "Keep waste, oil and farm chemicals out of channels and the lagoon.", es: "No tire basura, aceite ni agroquímicos en los canales ni en la laguna." },
              { en: "Keep cattle off the soft edges, where birds and fish breed.", es: "Mantenga el ganado lejos de las orillas blandas, donde se crían aves y peces." },
              { en: "Report a new ditch, pump or dead fish to SINAC, without confronting anyone.", es: "Avise a SINAC de una zanja, bomba nueva o peces muertos, sin enfrentarse con nadie." },
            ].map((t) => (
              <li key={t.en} className="flex gap-3">
                <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-action" aria-hidden />
                {t[lang]}
              </li>
            ))}
          </ul>
        </div>
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-[19px] font-bold">{es ? "De dónde viene el agua y a dónde va" : "Where the water comes from and goes"}</h3>
            <SdgChips lang={lang} sdg={["6.5"]} />
          </div>
          <ol className="mt-3 flex flex-col gap-0" aria-label={es ? "El camino del agua" : "The water's path"}>
            {flow.map((f, i) => (
              <li key={f.name.en} className="flex items-stretch gap-3">
                <span className="flex w-5 flex-col items-center" aria-hidden>
                  <span className={`mt-1.5 h-3.5 w-3.5 shrink-0 rounded-full ${f.here ? "bg-[#26BDE2] ring-4 ring-[#26BDE2]/25" : "border-2 border-water bg-panel"}`} />
                  {i < flow.length - 1 && <span className="w-0.5 flex-1 bg-water/50" />}
                </span>
                <span className="pb-3">
                  <span className="block text-[16px] font-bold">{f.name[lang]}</span>
                  <span className="block text-[14px] text-muted-foreground">{f.note[lang]}</span>
                </span>
              </li>
            ))}
          </ol>
          <p className="text-[15px] leading-snug text-muted-foreground">
            {es
              ? "Lo que pasa río arriba (la lluvia, las fincas, el agua que se saca del río) cambia el agua de aquí. Town Lens todavía no mide río arriba."
              : "What happens upstream (rain, farms, water taken from the river) changes the water here. Town Lens doesn't measure upstream yet."}
          </p>
        </div>
      </div>
    </section>
  );
}
