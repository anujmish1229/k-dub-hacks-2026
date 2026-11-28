import type { Lang } from "./i18n";

type L = Record<Lang, string>;

export const copy = {
  navProblem: { es: "El problema", en: "The problem" },
  navHow: { es: "Cómo funciona", en: "How it works" },
  navData: { es: "Datos", en: "Data" },
  open: { es: "Abrir Caño Negro", en: "Open Caño Negro" },
  choose: { es: "Elegir otro lugar", en: "Choose another place" },
  how: { es: "Cómo funciona", en: "How it works" },

  fig1Unit: { es: "ha", en: "ha" },
  fig1Line: {
    es: "del refugio de Caño Negro se han visto con agua alguna vez desde 1984.",
    en: "of the Caño Negro refuge have been seen under water at some point since 1984.",
  },
  fig2Line: {
    es: "son agua todo el año. El resto llega y se va con cada temporada.",
    en: "hold water all year. The rest comes and goes with each season.",
  },
  fig3Unit: { es: "días", en: "days" },
  fig3Line: {
    es: "entre pasadas del radar NISAR, que ve a través de las nubes y bajo la vegetación.",
    en: "between NISAR radar passes, which see through cloud and under vegetation.",
  },
  srcJrc: { es: "JRC Global Surface Water, 1984 a 2021", en: "JRC Global Surface Water, 1984 to 2021" },
  srcNisar: { es: "NASA CMR, 25 pasadas desde junio de 2026", en: "NASA CMR, 25 passes since June 2026" },

  headline: {
    es: "Caño Negro se está quedando sin agua. Town Lens lo mide.",
    en: "Caño Negro is running out of water. Town Lens measures it.",
  },
  sub: {
    es: "Radar satelital que ve el humedal bajo las nubes, comparado con lo normal y explicado en español sencillo para quienes viven de él.",
    en: "Satellite radar that sees the wetland under the clouds, compared with the normal and explained in plain Spanish for the people who live on it.",
  },
  lensCaption: {
    es: "Mueva el lente. Arriba, lo que ve un satélite común. Debajo, el agua.",
    en: "Move the lens. On top, what a normal satellite sees. Underneath, the water.",
  },

  problemTitle: { es: "El humedal se drena y nadie lo ve a tiempo", en: "The wetland is being drained and nobody sees it in time" },
  problem: [
    {
      fact: {
        es: "La laguna de unas 800 hectáreas pierde casi toda su agua entre enero y abril.",
        en: "The roughly 800-hectare lagoon loses almost all its water between January and April.",
      },
      src: "SINAC",
    },
    {
      fact: {
        es: "Propietarios cavan canales para secar el humedal hacia el Río Frío y sembrar piña o criar ganado.",
        en: "Landowners dig canals to drain the wetland into the Río Frío for pineapple and cattle.",
      },
      src: "Tico Times, Mongabay",
    },
    {
      fact: {
        es: "El Tribunal Ambiental investigó 19 casos alrededor del humedal y señaló la piña como la mayor amenaza.",
        en: "The environmental tribunal investigated 19 cases around the wetland and named pineapple the main threat.",
      },
      src: "UCR Kioscos Ambientales",
    },
    {
      fact: {
        es: "Para demostrarlo, la comunidad ha tenido que enviar fotos aéreas al SINAC.",
        en: "To prove it, the community has had to send aerial photos to SINAC.",
      },
      src: "UCR Kioscos Ambientales",
    },
    {
      fact: {
        es: "Las nubes tapan la zona casi todo el año, así que los satélites ópticos no sirven cuando más se necesitan.",
        en: "Clouds cover the area most of the year, so optical satellites fail exactly when they are needed.",
      },
      src: "",
    },
  ] as { fact: L; src: string }[],

  nowTitle: { es: "Por qué ahora es posible", en: "Why this is possible now" },
  nowRows: [
    {
      k: { es: "Fotos satelitales", en: "Satellite photos" },
      v: { es: "No ven a través de las nubes, y aquí casi siempre está nublado.", en: "Can't see through clouds, and it is almost always cloudy here." },
    },
    {
      k: { es: "Radar anterior (Sentinel-1)", en: "Earlier radar (Sentinel-1)" },
      v: { es: "Atraviesa las nubes, pero rebota en las copas de los árboles: se pierde el agua bajo el bosque.", en: "Gets through cloud, but bounces off the tree canopy, so it misses water under the forest." },
    },
    {
      k: { es: "NISAR, banda L", en: "NISAR, L-band" },
      v: { es: "Lanzado en 2025 por la NASA y la India. Su onda larga pasa en parte entre las hojas. Sus datos sobre Caño Negro empiezan en junio de 2026.", en: "Launched in 2025 by NASA and India. Its long wave partly passes between leaves. Its data over Caño Negro starts in June 2026." },
    },
    {
      k: { es: "Lo que faltaba", en: "What was missing" },
      v: { es: "Convertirlo en algo que la comunidad pueda usar: estado en español, alertas y un informe para el SINAC, para un solo humedal y no para todo un país.", en: "Turning it into something the community can use: status in Spanish, alerts and a report for SINAC, for one wetland instead of a whole country." },
    },
  ] as { k: L; v: L }[],

  howTitle: { es: "Del radar a un informe para el SINAC", en: "From radar to a report for SINAC" },
  howSteps: [
    { t: { es: "El radar pasa", en: "The radar passes" }, d: { es: "NISAR, banda L, cada 6 días. Funciona de noche y con nubes.", en: "NISAR, L-band, every 6 days. Works at night and through cloud." } },
    { t: { es: "Encontramos el agua", en: "We find the water" }, d: { es: "Agua lisa se ve oscura; agua bajo pasto o árboles rebota brillante.", en: "Smooth water looks dark; water under grass or trees bounces back bright." } },
    { t: { es: "Lo comparamos con lo normal", en: "We compare with normal" }, d: { es: "Lo normal para cada mes sale de NASA OPERA, de agosto de 2024 a 2025.", en: "Normal for each month comes from NASA OPERA, August 2024 to 2025." } },
    { t: { es: "Lo comprobamos", en: "We check it" }, d: { es: "Cada mapa se mide contra el mapa de agua de NASA OPERA de la misma semana.", en: "Every map is scored against NASA OPERA's water map from the same week." } },
    { t: { es: "Lo explicamos y avisamos", en: "We explain and alert" }, d: { es: "Estado en español sencillo, alertas al teléfono y un informe listo para el SINAC.", en: "Status in plain Spanish, phone alerts and a report ready for SINAC." } },
  ] as { t: L; d: L }[],

  sdgTitle: { es: "ODS 6.6, medido para una comunidad", en: "SDG 6.6, measured for one community" },
  sdgBody: {
    es: "La ONU sigue la meta 6.6, proteger los humedales, con el indicador 6.6.1: cuánta superficie de agua tienen y cómo cambia. Normalmente se informa por país, una vez al año. Town Lens lo mide para un humedal, cada 6 días, y pone el resultado en manos de quienes viven ahí (meta 6.b).",
    en: "The UN tracks target 6.6, protecting wetlands, with indicator 6.6.1: how much water area they hold and how it changes. It is usually reported per country, once a year. Town Lens measures it for one wetland, every 6 days, and puts the result in the hands of the people who live there (target 6.b).",
  },

  forTitle: { es: "Para quién", en: "Who it's for" },
  forRows: [
    { who: { es: "Asociación comunal", en: "Community association" }, what: { es: "Un informe fechado para enviar al SINAC en lugar de fotos aéreas.", en: "A dated report to send to SINAC instead of aerial photos." } },
    { who: { es: "Vecinos, guías y pescadores", en: "Residents, guides and fishers" }, what: { es: "Cuánta agua hay, qué cambió y qué lagunas se pueden alcanzar en bote.", en: "How much water there is, what changed and which lagoons a boat can reach." } },
    { who: { es: "SINAC", en: "SINAC" }, what: { es: "Zonas de posible drenaje con fechas, hectáreas y coordenadas, para verificar en campo.", en: "Possible drainage areas with dates, hectares and coordinates, to check on the ground." } },
  ] as { who: L; what: L }[],

  dataTitle: { es: "Datos abiertos", en: "Open data" },
  data: [
    ["NISAR L2 GCOV", "NASA ISRO, ASF DAAC"],
    ["OPERA DSWx-S1, DSWx-HLS", "NASA JPL, PO.DAAC"],
    ["Global Surface Water", "European Commission JRC"],
    ["OpenStreetMap", "OSM contributors"],
    ["Spur AI", "K-Dub Hacks 2026"],
  ] as [string, string][],

  honest: {
    es: "Cada pasada, área de agua y el histórico JRC son reales, medidos con archivos de la NASA. Las dos zonas de posible drenaje son ejemplos, y la pantalla lo indica.",
    en: "Every pass, water area and the JRC history is real, measured from NASA files. The two possible-drainage areas are examples, and the screen says so.",
  },
  closeTitle: { es: "Véalo usted", en: "See it yourself" },
  footnote: { es: "Guía de planificación. El radar no mide la profundidad.", en: "Planning aid only. Radar does not measure depth." },
};

export const c = (lang: Lang, k: { es: string; en: string }) => k[lang];
