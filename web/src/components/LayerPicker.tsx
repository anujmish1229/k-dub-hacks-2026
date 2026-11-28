// The map's layers, picked like Google Maps: the corner tile switches between the two main views, Water now (the
// result, the default) and the Lens (an optical satellite's clouds with the radar's water under them), showing the one
// you'd switch to; hovering it (tapping on a phone) opens a row of picture tiles for the other layers: the 1984-2021
// history, terrain, the 3D model, and the colour satellite photo under every view. Every thumbnail is the site's own
// imagery, so each tile looks like what it switches to.
import { useEffect, useRef, useState } from "react";
import { Layers } from "lucide-react";
import { dataUrl, isFlagship, site } from "../lib/site";
import { JRC_TILES } from "../lib/tilegrid";
import { cloudDataUrl } from "../map/textures";
import type { Lang } from "../i18n";

export type LayerView = "result" | "lens" | "history" | "relief" | "terrain";

/** the Esri World Imagery tile (and JRC tile) holding the site's centre, at a zoom that shows the whole wetland */
function tileAt(template: string, z: number) {
  const [lon, lat] = site.center;
  const n = 2 ** z;
  const x = Math.floor(((lon + 180) / 360) * n);
  const r = (lat * Math.PI) / 180;
  const y = Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n);
  return template.replace("{z}", String(z)).replace("{x}", String(x)).replace("{y}", String(y));
}
const ESRI = "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";

let clouds: string | null = null;
const cloudThumb = () => (clouds ??= cloudDataUrl(160, 7));

export function LayerPicker({
  lang,
  view,
  setView,
  satellite,
  setSatellite,
  passOverlay,
  compact,
}: {
  lang: Lang;
  view: string;
  setView: (v: LayerView) => void;
  satellite: boolean;
  setSatellite: (v: boolean) => void;
  /** this pass's water image (the result), for its tile */
  passOverlay: string | null;
  /** phone: smaller tiles, tap to open */
  compact?: boolean;
}) {
  const es = lang === "es";
  const [open, setOpen] = useState(false);
  const closeT = useRef<number | null>(null);
  const hover = typeof window !== "undefined" && window.matchMedia?.("(hover: hover)").matches;
  const z = Math.max(9, Math.min(13, Math.round(site.zoom ?? 12) - 1));
  const photo = tileAt(ESRI, z);
  const flag = isFlagship();
  useEffect(() => () => void (closeT.current && window.clearTimeout(closeT.current)), []);

  const keepOpen = () => {
    if (closeT.current) window.clearTimeout(closeT.current);
    setOpen(true);
  };
  const closeSoon = () => {
    if (closeT.current) window.clearTimeout(closeT.current);
    closeT.current = window.setTimeout(() => setOpen(false), 280);
  };

  // what each tile shows: a picture stack (bottom first) and its label
  const dim = { filter: "grayscale(1) brightness(0.5)" };
  const tiles: { id: LayerView; label: string; title: string; pics: { src: string; style?: React.CSSProperties; pixel?: boolean }[] }[] = [
    {
      id: "result",
      label: es ? "Agua hoy" : "Water now",
      title: es ? "El agua que vio el radar en esta pasada" : "The water the radar saw on this pass",
      pics: [{ src: photo, style: satellite ? undefined : dim }, ...(passOverlay ? [{ src: passOverlay, pixel: true }] : [])],
    },
    {
      id: "lens",
      label: es ? "Lente" : "Lens",
      title: es ? "Lo que ve un satélite óptico (nubes) y lo que el radar ve debajo" : "What an optical satellite sees (clouds), and what radar sees under them",
      pics: [{ src: photo }, { src: cloudThumb(), style: { opacity: 0.9 } }],
    },
    {
      id: "history",
      label: es ? "Histórico" : "History",
      title: es ? "Qué tan seguido tuvo agua, 1984-2021 (JRC)" : "How often it held water, 1984-2021 (JRC)",
      pics: [{ src: photo, style: dim }, { src: flag ? dataUrl("jrc-occurrence.png") : tileAt(JRC_TILES, z), pixel: true }],
    },
    {
      id: "relief",
      label: es ? "Terreno" : "Terrain",
      title: es ? "Relieve y cobertura del suelo" : "Relief and land cover",
      pics: flag ? [{ src: dataUrl("landcover.png"), pixel: true }] : [{ src: photo, style: { filter: "grayscale(1) sepia(0.5) contrast(1.4) brightness(0.8)" } }],
    },
    {
      id: "terrain",
      label: "3D",
      title: es ? "Modelo 3D del terreno con el agua" : "3D model of the ground with the water",
      pics: [{ src: photo, style: { transform: "perspective(90px) rotateX(38deg) scale(1.35)", transformOrigin: "50% 70%" } }],
    },
  ];

  // the corner's two views; from any other layer the corner brings you back to Water now
  const other = view === "result" ? tiles[1] : tiles[0];
  const row = tiles.slice(2);
  const T = compact ? 52 : 60;
  const Pic = ({ pics, size }: { pics: (typeof tiles)[number]["pics"]; size: number }) => (
    <span className="relative block overflow-hidden bg-[linear-gradient(#26364a,#0b0d10_55%)]" style={{ width: size, height: size }}>
      {pics.map((p, i) => (
        <img
          key={i}
          src={p.src}
          alt=""
          draggable={false}
          className={`absolute inset-0 size-full object-cover ${p.pixel ? "[image-rendering:pixelated]" : ""}`}
          style={{ ...(flag && p.pixel ? { transform: "scale(2.1)", transformOrigin: "41% 49%" } : {}), ...p.style }}
        />
      ))}
    </span>
  );

  const big = compact ? 60 : 76;
  return (
    <div
      className="pointer-events-auto flex items-end gap-2"
      onMouseEnter={hover ? keepOpen : undefined}
      onMouseLeave={hover ? closeSoon : undefined}
      onFocus={keepOpen}
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && closeSoon()}
    >
      {/* the corner tile: Water now (the default) or the Lens; it shows the one you'd switch to */}
      <button
        onClick={() => (hover || open ? setView(other.id) : setOpen(true))}
        className="group relative shrink-0 overflow-hidden border-2 border-[#f2f0ea] bg-black shadow-[0_2px_10px_rgb(0_0_0/0.6)]"
        style={{ width: big, height: big }}
        aria-label={es ? `Cambiar a ${other.label}` : `Switch to ${other.label}`}
        aria-expanded={open}
      >
        <span className="absolute inset-0 transition-transform duration-300 group-hover:scale-110">
          <Pic pics={other.pics} size={big} />
        </span>
        <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 to-transparent px-1 pb-1 pt-3 text-center text-[13px] leading-none text-white">{other.label}</span>
        <Layers className="absolute right-1 top-1 size-3.5 text-white drop-shadow-[0_1px_2px_rgb(0_0_0/0.9)]" strokeWidth={2} aria-hidden />
      </button>

      {/* the row of layers */}
      <div
        className={`flex items-start gap-1 overflow-x-auto border border-border bg-panel p-1.5 shadow-[0_2px_10px_rgb(0_0_0/0.6)] transition-[opacity,transform] duration-200 ${open ? "translate-x-0 opacity-100" : "pointer-events-none -translate-x-2 opacity-0"}`}
        style={{ maxWidth: compact ? "calc(100vw - 96px)" : undefined }}
        role="group"
        aria-label={es ? "Capas del mapa" : "Map layers"}
      >
        {row.map((t) => {
          const on = view === t.id;
          return (
            <button
              key={t.id}
              onClick={() => {
                setView(t.id);
                if (!hover) setOpen(false);
              }}
              title={t.title}
              aria-pressed={on}
              tabIndex={open ? 0 : -1}
              className="flex w-[68px] shrink-0 flex-col items-center gap-1 px-0.5 py-0.5 hover:bg-panel-2"
            >
              <span className={`block ${on ? "outline outline-2 outline-offset-1 outline-[#8ab6ff]" : "outline outline-1 outline-border-strong"}`}>
                <Pic pics={t.pics} size={T} />
              </span>
              <span className={`text-center text-[12.5px] leading-tight ${on ? "text-[#8ab6ff]" : "text-muted-foreground"}`}>{t.label}</span>
            </button>
          );
        })}
        {/* the base under every view: the colour satellite photo, on or off */}
        <span className="mx-0.5 w-px self-stretch bg-border" aria-hidden />
        <button
          onClick={() => setSatellite(!satellite)}
          title={es ? "La foto de satélite a color bajo el mapa" : "The colour satellite photo under the map"}
          aria-pressed={satellite}
          tabIndex={open ? 0 : -1}
          className="flex w-[68px] shrink-0 flex-col items-center gap-1 px-0.5 py-0.5 hover:bg-panel-2"
        >
          <span className={`block ${satellite ? "outline outline-2 outline-offset-1 outline-[#8ab6ff]" : "outline outline-1 outline-border-strong"}`}>
            <Pic pics={[{ src: photo }]} size={T} />
          </span>
          <span className={`text-center text-[12.5px] leading-tight ${satellite ? "text-[#8ab6ff]" : "text-muted-foreground"}`}>{es ? "Satélite" : "Satellite"}</span>
        </button>
      </div>
    </div>
  );
}
