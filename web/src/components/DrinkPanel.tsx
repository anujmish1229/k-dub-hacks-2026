import { useEffect, useState } from "react";
import { X } from "lucide-react";
import risk from "../../public/data/water-risk.json";
import { fmtNum, t, type Lang } from "../i18n";
import { meansRisk } from "../lib/meaning";
import { ForResidents } from "./ForResidents";

const CONTEXT = [
  {
    es: "En Los Chiles mucha gente bebe agua subterránea sin tratar, de un acuífero compartido con Nicaragua.",
    en: "In Los Chiles many people drink untreated groundwater from an aquifer shared with Nicaragua.",
    src: "UNED, Cuadernos de Investigación",
    url: "https://revistas.uned.ac.cr/index.php/cuadernos/article/download/4656/6661/21938",
  },
  {
    es: "La UCR encontró plaguicidas de la piña (bromacil, ametrina) en fuentes de agua de la zona norte; en Río Cuarto se desconectaron nacientes.",
    en: "UCR found pineapple pesticides (bromacil, ametryn) in water sources in the northern zone; springs in Río Cuarto were disconnected.",
    src: "Semanario Universidad, La Nación",
    url: "https://semanariouniversidad.com/pais/fuentes-de-agua-en-la-zona-norte-registran-contaminacion-con-agroquimicos/",
  },
  {
    es: "Desde mayo de 2025, pasar el límite de plaguicidas ya no cierra un acueducto de inmediato: Salud hace una evaluación de riesgo.",
    en: "Since May 2025, going over the pesticide limit no longer shuts an aqueduct right away: Health runs a risk evaluation.",
    src: "La Nación",
    url: "https://www.nacion.com/el-pais/el-gobierno-cambio-las-reglas-sobre-la-presencia/HLENWH6MOVDQJKWCZSJHHDDXK4/story/",
  },
];

export function DrinkPanel({ lang, onClose, onShowMap }: { lang: Lang; onClose?: () => void; onShowMap?: () => void }) {
  const c = risk.counts;
  const es = lang === "es";
  return (
    <section className={onClose ? "w-[380px] border border-border bg-panel" : ""} aria-label={t(lang, "toolDrink")}>
      <div className="flex items-baseline justify-between px-5 pt-4">
        <h2 className="text-[24px] italic">{t(lang, "toolDrink")}</h2>
        {onClose && (
          <button onClick={onClose} className="p-0.5 text-faint hover:text-foreground" aria-label={t(lang, "close")}>
            <X className="size-4" strokeWidth={1.5} />
          </button>
        )}
      </div>
      <p className="px-5 pt-1.5 text-[16px] leading-snug text-muted-foreground">
        {es
          ? "Ningún satélite puede analizar el agua. Este mapa marca factores de riesgo en cada casa mapeada; solo un análisis de laboratorio dice si el agua es segura."
          : "No satellite can test water. This map marks risk factors at each mapped home; only a lab test says whether water is safe."}
      </p>

      <dl className="mt-3 grid grid-cols-3 border-y border-border text-center">
        {(
          [
            ["high", c.high, "text-danger", es ? "alto" : "high"],
            ["medium", c.medium, "text-warn", es ? "medio" : "medium"],
            ["low", c.low, "text-foreground", es ? "bajo" : "low"],
          ] as const
        ).map(([k, n, tone, label]) => (
          <div key={k} className="border-r border-border py-2.5 last:border-r-0">
            <dd className={`text-[34px] leading-none lnum ${tone}`}>{fmtNum(lang, n)}</dd>
            <dt className="mt-1 text-[14px] italic text-muted-foreground">{label}</dt>
          </div>
        ))}
      </dl>
      <p className="px-5 pt-2 font-mono text-[11px] text-faint">
        {fmtNum(lang, risk.places)} {es ? "edificios y poblados en OpenStreetMap (incompleto)" : "buildings and settlements in OpenStreetMap (incomplete)"}
      </p>
      <ForResidents lang={lang} className="mx-5 mt-3">
        {meansRisk(lang, "homes")}
      </ForResidents>
      <Tested lang={lang} />

      <div className="px-5 pt-3">
        <h3 className="text-[17px] italic">{es ? "Cómo se decide" : "How it is decided"}</h3>
        <ul className="mt-1 space-y-1 text-[15px] leading-snug">
          <li>
            <span className="text-danger">{es ? "Alto" : "High"}:</span>{" "}
            {es ? "el agua ha llegado ahí desde 1984, o hay 5 % o más de cultivo a 1 km." : "water has reached it since 1984, or 5% or more cropland within 1 km."}
          </li>
          <li>
            <span className="text-warn">{es ? "Medio" : "Medium"}:</span>{" "}
            {es ? "a menos de 5 m sobre la laguna, o 2 % o más de cultivo a 1 km." : "less than 5 m above the lagoon, or 2% or more cropland within 1 km."}
          </li>
          <li>
            {es ? "Bajo" : "Low"}: {es ? "ninguno de los dos. No significa agua segura." : "neither. It does not mean the water is safe."}
          </li>
        </ul>
      </div>

      <div className="px-5 pt-3">
        <h3 className="text-[17px] italic">{es ? "Lo que se sabe en la zona" : "What is known in the region"}</h3>
        <ul className="mt-1 space-y-2">
          {CONTEXT.map((x) => (
            <li key={x.url} className="text-[15px] leading-snug">
              {x[lang]}{" "}
              <a href={x.url} target="_blank" rel="noreferrer" className="font-mono text-[11px] text-faint underline underline-offset-2 hover:text-foreground">
                {x.src}
              </a>
            </li>
          ))}
        </ul>
      </div>

      <div className="px-5 pb-4 pt-3">
        <h3 className="text-[17px] italic">{es ? "Qué hacer" : "What to do"}</h3>
        <p className="mt-1 text-[15px] leading-snug">
          {es
            ? "Si su casa sale en rojo o ámbar, o si su pozo se inundó, pida un análisis a su ASADA o al AyA y hierva el agua mientras tanto. Ante dudas de salud, consulte al Ministerio de Salud."
            : "If your home shows red or amber, or your well flooded, ask your ASADA or AyA for a test and boil water meanwhile. For health questions, contact the Ministry of Health."}
        </p>
        {onShowMap && (
          <button onClick={onShowMap} className="mt-3 w-full bg-action py-2.5 text-[17px] text-white">
            {es ? "Ver en el mapa" : "Show on the map"}
          </button>
        )}
        <p className="mt-2.5 font-mono text-[11px] text-faint">OpenStreetMap, JRC 1984-2021, Copernicus DEM, ESA WorldCover 2021</p>
      </div>
    </section>
  );
}

type Test = { id: string; place: string; sampledOn: string; verdict: "meets" | "fails" | "incomplete"; source: string };

/** Lab and field tests the field office has on file: the risk map's factors, now with some actual measurements. */
function Tested({ lang }: { lang: Lang }) {
  const es = lang === "es";
  const [tests, setTests] = useState<Test[] | null>(null);
  useEffect(() => {
    fetch("/api/ops/tests")
      .then((r) => (r.ok ? (r.json() as Promise<{ tests: Test[] }>) : null))
      .then((j) => setTests(j?.tests ?? []))
      .catch(() => setTests([]));
  }, []);
  if (!tests?.length) return null;
  return (
    <div className="px-5 pt-3">
      <h3 className="text-[17px] italic">{es ? "Ya probados" : "Already tested"}</h3>
      <ul className="mt-1 space-y-1 text-[15px] leading-snug">
        {tests.slice(0, 6).map((x) => (
          <li key={x.id} className="flex items-baseline gap-2">
            <span className="min-w-0 flex-1">{x.place}</span>
            <span className="font-mono text-[12px] text-faint">{x.sampledOn}</span>
            <span className={x.verdict === "meets" ? "text-action" : x.verdict === "fails" ? "text-danger" : "text-muted-foreground"}>
              {x.verdict === "meets" ? (es ? "cumple" : "meets") : x.verdict === "fails" ? (es ? "no cumple" : "fails") : es ? "incompleto" : "incomplete"}
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-1 font-mono text-[11px] text-faint">
        {es ? "Resultados de la oficina de campo, comparados con el Decreto 38924-S" : "Results from the field office, against Decreto 38924-S"}
      </p>
    </div>
  );
}
