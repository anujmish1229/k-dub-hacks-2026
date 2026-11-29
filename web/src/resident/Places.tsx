// My places: approximate spots a person follows (a field, a pasture, a boat launch, a fishing area, home, a road
// crossing, a birding spot), each with the water near it on the latest view, what's usual, and a private note. Saved
// only on this phone; an approximate tap on the map is enough, never an address.
import { useEffect, useRef, useState } from "react";
import type { Lang } from "../i18n";
import { dayMonth, placeName, VILLAGE } from "./guidance";
import { useR } from "./ResidentApp";
import { usePlaceContext } from "./Activity";
import { BackupWater } from "./backup";
import { Loading } from "./Today";
import { newId, usePlaces, type PlaceKind, type SavedPlace } from "./store";
import { Button, Card, Icon, PLACE_ICON, SectionTitle, SiteMap, StatusPill } from "./ui";

/** a spot handed over in the address ("?at=lon,lat", from the water map) */
export function fromQuery(): [number, number] | null {
  const v = new URLSearchParams(window.location.search).get("at")?.split(",").map(Number);
  return v && v.length === 2 && v.every(Number.isFinite) ? [v[0], v[1]] : null;
}

export const KINDS: { id: PlaceKind; en: string; es: string; name: { en: string; es: string } }[] = [
  { id: "field", en: "Farm or field", es: "Finca o campo", name: { en: "My field", es: "Mi campo" } },
  { id: "pasture", en: "Pasture", es: "Potrero", name: { en: "My pasture", es: "Mi potrero" } },
  { id: "launch", en: "Boat launch or route", es: "Salida de bote o ruta", name: { en: "Boat launch", es: "Salida del bote" } },
  { id: "fishing", en: "Fishing area", es: "Lugar de pesca", name: { en: "Fishing spot", es: "Lugar de pesca" } },
  { id: "home", en: "Home area (approximate)", es: "Zona de la casa (aproximada)", name: { en: "Home area", es: "Zona de la casa" } },
  { id: "road", en: "Road crossing", es: "Paso del camino", name: { en: "Road crossing", es: "Paso del camino" } },
  { id: "birding", en: "Birdwatching spot", es: "Lugar para ver aves", name: { en: "Birding spot", es: "Lugar de aves" } },
];
const kindOf = (k: PlaceKind) => KINDS.find((x) => x.id === k)!;

export default function Places() {
  const { lang, b } = useR();
  const es = lang === "es";
  const [places, setPlaces] = usePlaces();
  const askAdd = new URLSearchParams(window.location.search).get("add") as PlaceKind | null;
  const [adding, setAdding] = useState<PlaceKind | null>(askAdd && KINDS.some((k) => k.id === askAdd) ? askAdd : null);
  const [focus, setFocus] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);
  const mapRef = useRef<HTMLDivElement>(null);
  /** zoom the map in on a place, and bring the map into view if it's scrolled away (on a phone it's above the list) */
  const showOnMap = (id: string) => {
    setFocus(id);
    setNonce((n) => n + 1);
    const r = mapRef.current?.getBoundingClientRect();
    if (r && (r.top < 64 || r.top > window.innerHeight - 160)) mapRef.current!.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const focused = places.find((p) => p.id === focus) ?? null;
  useEffect(() => {
    const h = window.location.hash.slice(1);
    if (h) {
      setFocus(h);
      setTimeout(() => document.getElementById(`place-${h}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 150);
    }
  }, []);
  if (!b) return <Loading lang={lang} />;

  return (
    <div className="mx-auto max-w-[860px]">
      <h1 className="text-[30px] font-bold leading-tight md:text-[38px]">{es ? "Mis lugares" : "My places"}</h1>
      <p className="mt-2 max-w-[56ch] text-[17px] text-muted-foreground">
        {es
          ? "Guarde los lugares que le importan para ver cómo está el agua cerca. Se guardan solo en este teléfono, no se envían a ningún lado, y basta con un punto aproximado."
          : "Save the places you care about to see the water near them. They're kept only on this phone, never sent anywhere, and an approximate spot is enough."}
      </p>

      {adding ? (
        <AddPlace
          lang={lang}
          kind={adding}
          base={b.baseMap}
          others={places}
          cancel={() => {
            setAdding(null);
            window.history.replaceState(null, "", "/hoy/places");
          }}
          save={(p) => {
            setPlaces((xs) => [p, ...xs]);
            setAdding(null);
            setFocus(p.id);
            window.history.replaceState(null, "", "/hoy/places");
          }}
        />
      ) : (
        <>
          <div className="mt-6 grid gap-6 md:grid-cols-[1fr_1.1fr]">
            <div ref={mapRef} className="scroll-mt-24 md:sticky md:top-24 md:self-start">
              <SiteMap
        lang={lang}
                base={b.baseMap}
                alt={focused ? `${es ? "Mapa acercado a" : "Map zoomed in on"} ${focused.name}` : es ? "Mapa con sus lugares guardados" : "Map with your saved places"}
                zoom={focused ? { at: focused.at, scale: 3.2, n: nonce } : null}
                onMarker={(id) => (id === focus ? setFocus(null) : setFocus(id))}
                markers={[
                  { id: "village", at: VILLAGE, label: "Caño Negro", tone: "village" },
                  ...places.map((p) => ({ id: p.id, at: p.at, label: p.name, icon: PLACE_ICON[p.kind], tone: p.id === focus ? ("focus" as const) : ("place" as const) })),
                ]}
                overlay={
                  focused && (
                    <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-2 bg-gradient-to-b from-black/55 to-transparent p-3 pb-8">
                      <p className="min-w-0 text-[15px] font-bold leading-snug text-white drop-shadow">
                        {focused.name}
                        <span className="block text-[13px] font-normal text-white/85">{placeName(focused.at)[lang]}</span>
                      </p>
                      <button
                        type="button"
                        onClick={() => setFocus(null)}
                        className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full bg-white px-3.5 text-[14px] font-bold text-foreground shadow hover:bg-secondary"
                      >
                        <Icon name="map" size={16} />
                        {es ? "Ver todos" : "Show all places"}
                      </button>
                    </div>
                  )
                }
              />
              <p className="mt-2 text-[14px] text-muted-foreground">{es ? "Toque un lugar en el mapa para acercarse." : "Tap a place on the map to zoom in."}</p>
              <Button className="mt-4 w-full" onClick={() => setAdding("field")}>
                <Icon name="plus" size={20} stroke={2.4} />
                {es ? "Agregar un lugar" : "Add a place"}
              </Button>
            </div>
            <div>
              {places.length ? (
                <ul className="space-y-3">
                  {places.map((p) => (
                    <PlaceCard
                      key={p.id}
                      lang={lang}
                      p={p}
                      date={b.date}
                      on={focus === p.id}
                      show={() => showOnMap(p.id)}
                      update={(q) => setPlaces((xs) => xs.map((x) => (x.id === q.id ? q : x)))}
                      remove={() => setPlaces((xs) => xs.filter((x) => x.id !== p.id))}
                    />
                  ))}
                </ul>
              ) : (
                <Card className="border-dashed">
                  <p className="text-[18px] font-bold">{es ? "Todavía no hay lugares" : "No places yet"}</p>
                  <p className="mt-1 text-[16px] text-muted-foreground">
                    {es ? "Por ejemplo: su campo, el potrero, donde sale el bote o el paso del camino que usa." : "For example: your field, the pasture, where you launch the boat, or the road crossing you use."}
                  </p>
                </Card>
              )}
            </div>
          </div>
          <Card className="mt-8 bg-secondary">
            <SectionTitle>{es ? "Su privacidad" : "Your privacy"}</SectionTitle>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-[16px] leading-snug text-muted-foreground">
              <li>{es ? "No pedimos su nombre ni su dirección." : "We don't ask for your name or address."}</li>
              <li>{es ? "Sus lugares y notas se quedan en este teléfono; nadie más los ve." : "Your places and notes stay on this phone; nobody else sees them."}</li>
              <li>{es ? "Para su casa o pozo, marque un punto aproximado, no el exacto." : "For your home or well, mark an approximate spot, not the exact one."}</li>
              <li>{es ? "Puede borrar cada lugar, o todo desde el menú." : "You can delete each place, or everything from the menu."}</li>
            </ul>
          </Card>
        </>
      )}
    </div>
  );
}

function AddPlace({ lang, kind: k0, base, others, cancel, save }: { lang: Lang; kind: PlaceKind; base: import("../lib/reportMap").MapLayer[]; others: SavedPlace[]; cancel: () => void; save: (p: SavedPlace) => void }) {
  const es = lang === "es";
  const [kind, setKind] = useState<PlaceKind>(k0);
  const [at, setAt] = useState<[number, number] | null>(fromQuery);
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const def = kindOf(kind).name[lang];
  return (
    <Card className="mt-6">
      <h2 className="text-[22px] font-bold">{es ? "Agregar un lugar" : "Add a place"}</h2>

      <p className="mt-5 text-[16px] font-bold">{es ? "1. ¿Qué es?" : "1. What is it?"}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {KINDS.map((x) => (
          <button
            key={x.id}
            onClick={() => setKind(x.id)}
            aria-pressed={kind === x.id}
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-full border-2 px-4 text-[16px] font-bold ${kind === x.id ? "border-action bg-action-wash text-action" : "border-border bg-panel"}`}
          >
            <Icon name={PLACE_ICON[x.id]} size={20} />
            {x[lang]}
          </button>
        ))}
      </div>

      <p className="mt-6 text-[16px] font-bold">{es ? "2. Toque el mapa donde queda, más o menos" : "2. Tap the map where it is, roughly"}</p>
      <SiteMap
        lang={lang}
        className="mt-2"
        base={base}
        onPick={setAt}
        alt={es ? "Mapa para marcar el lugar" : "Map to mark the place"}
        markers={[
          { id: "village", at: VILLAGE, label: "Caño Negro", tone: "village" },
          ...others.map((p) => ({ id: p.id, at: p.at, label: p.name, icon: PLACE_ICON[p.kind] })),
          ...(at ? [{ id: "draft", at, label: name || def, icon: PLACE_ICON[kind], tone: "draft" as const }] : []),
        ]}
      />
      <p className="mt-2 text-[15px] text-muted-foreground">{at ? placeName(at)[lang] : es ? "Todavía no ha marcado un punto." : "No spot marked yet."}</p>

      <label className="mt-6 block text-[16px] font-bold" htmlFor="pl-name">
        {es ? "3. Nombre" : "3. Name"}
      </label>
      <input id="pl-name" value={name} onChange={(e) => setName(e.target.value)} placeholder={def} maxLength={40} className="mt-2 min-h-[48px] w-full rounded-xl border border-border-strong bg-panel px-4 text-[17px]" />

      <label className="mt-5 block text-[16px] font-bold" htmlFor="pl-note">
        {es ? "Nota (opcional, solo para usted)" : "Note (optional, just for you)"}
      </label>
      <textarea
        id="pl-note"
        value={note}
        onChange={(e) => setNote(e.target.value)}
        rows={2}
        maxLength={280}
        placeholder={es ? "Ej.: revisar la bomba antes de diciembre" : "E.g. check the pump before December"}
        className="mt-2 w-full rounded-xl border border-border-strong bg-panel px-4 py-3 text-[17px]"
      />

      <div className="mt-6 flex gap-2">
        <Button kind="quiet" onClick={cancel} className="flex-1">
          {es ? "Cancelar" : "Cancel"}
        </Button>
        <Button disabled={!at} onClick={() => at && save({ id: newId(), kind, name: name.trim() || def, at, note: note.trim(), createdAt: new Date().toISOString() })} className="flex-1">
          {es ? "Guardar" : "Save"}
        </Button>
      </div>
    </Card>
  );
}

function PlaceCard({ lang, p, date, on, show, update, remove }: { lang: Lang; p: SavedPlace; date: string; on: boolean; show: () => void; update: (p: SavedPlace) => void; remove: () => void }) {
  const es = lang === "es";
  const ctx = usePlaceContext(p);
  const [edit, setEdit] = useState(false);
  const [note, setNote] = useState(p.note);
  const [name, setName] = useState(p.name);
  const [sure, setSure] = useState(false);
  const [backup, setBackup] = useState(false);
  return (
    <li
      id={`place-${p.id}`}
      // a click anywhere on the card shows the place on the map; its own buttons and fields still do their job
      onClick={(e) => {
        if (edit || (e.target as HTMLElement).closest("button, a, input, textarea, label")) return;
        show();
      }}
      className={`rounded-2xl border-2 bg-panel p-4 transition-colors ${edit ? "" : "cursor-pointer hover:border-action/50"} ${on ? "!border-[#B7791F] shadow-[0_6px_18px_-10px_rgba(183,121,31,0.6)]" : "border-border"}`}
    >
      <div className="flex items-start gap-3">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-action-wash text-action">
          <Icon name={PLACE_ICON[p.kind]} size={24} />
        </span>
        <div className="min-w-0 flex-1">
          {edit ? (
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} className="min-h-[44px] w-full rounded-xl border border-border-strong px-3 text-[17px] font-bold" aria-label={es ? "Nombre" : "Name"} />
          ) : (
            <p className="text-[19px] font-bold leading-snug">{p.name}</p>
          )}
          <p className="text-[15px] text-muted-foreground">
            {kindOf(p.kind)[lang]} · {placeName(p.at)[lang]}
          </p>
        </div>
      </div>

      {ctx ? (
        <div className="mt-3">
          <StatusPill lang={lang} status={ctx.status} size="sm" />
          <p className="mt-2 text-[17px] font-bold leading-snug">{ctx.action[lang]}</p>
          <ul className="mt-2 space-y-0.5 text-[16px] text-muted-foreground">
            {ctx.lines.map((l, i) => (
              <li key={i}>{l[lang]}</li>
            ))}
          </ul>
          <p className="mt-2 text-[14px] font-bold text-water-ink">{es ? `Última vista del satélite: ${dayMonth(lang, date)}` : `Latest satellite view: ${dayMonth(lang, date)}`}</p>
        </div>
      ) : (
        <p className="mt-3 text-[15px] text-muted-foreground">{es ? "Midiendo el agua cerca…" : "Measuring the water nearby…"}</p>
      )}

      {!edit && ctx && ctx.status === "check_first" && (p.kind === "field" || p.kind === "pasture") && (
        <div className="mt-3">
          <button onClick={() => setBackup((v) => !v)} aria-expanded={backup} className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-action-wash px-4 text-[15px] font-bold text-action">
            <Icon name="map" size={16} />
            {backup ? (es ? "Ocultar el agua de respaldo" : "Hide backup water") : es ? "Opciones de agua de respaldo" : "Backup water options"}
          </button>
          {backup && (
            <div className="mt-4">
              <BackupWater lang={lang} at={p.at} purpose={p.kind === "pasture" ? "cattle" : "crops"} label={{ en: p.name, es: p.name }} id={`backup-${p.id}`} />
            </div>
          )}
        </div>
      )}

      {edit ? (
        <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={280} className="mt-3 w-full rounded-xl border border-border-strong px-3 py-2 text-[16px]" aria-label={es ? "Mi nota" : "My note"} placeholder={es ? "Mi nota" : "My note"} />
      ) : (
        p.note && (
          <p className="mt-3 rounded-xl bg-secondary px-3 py-2 text-[16px]">
            <span className="font-bold">{es ? "Mi nota: " : "My note: "}</span>
            {p.note}
          </p>
        )
      )}

      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1">
        {edit ? (
          <>
            <button
              className="min-h-[44px] font-bold text-action"
              onClick={() => {
                update({ ...p, name: name.trim() || p.name, note: note.trim() });
                setEdit(false);
              }}
            >
              {es ? "Guardar" : "Save"}
            </button>
            <button className="min-h-[44px] font-bold text-muted-foreground" onClick={() => (setEdit(false), setNote(p.note), setName(p.name))}>
              {es ? "Cancelar" : "Cancel"}
            </button>
          </>
        ) : (
          <>
            <button className="inline-flex min-h-[44px] items-center gap-1.5 font-bold text-action" onClick={show}>
              <Icon name="map" size={18} />
              {es ? "Ver en el mapa" : "See on map"}
            </button>
            <button className="min-h-[44px] font-bold text-action" onClick={() => setEdit(true)}>
              {es ? "Editar" : "Edit"}
            </button>
            {sure ? (
              <span className="inline-flex items-center gap-3">
                <button className="min-h-[44px] font-bold text-danger" onClick={remove}>
                  {es ? "Sí, borrar" : "Yes, delete"}
                </button>
                <button className="min-h-[44px] font-bold text-muted-foreground" onClick={() => setSure(false)}>
                  {es ? "No" : "No"}
                </button>
              </span>
            ) : (
              <button className="inline-flex min-h-[44px] items-center gap-1.5 font-bold text-muted-foreground" onClick={() => setSure(true)}>
                <Icon name="trash" size={18} />
                {es ? "Borrar" : "Delete"}
              </button>
            )}
          </>
        )}
      </div>
    </li>
  );
}
