// Community: "Tell us what you see". For now these are private notes on this phone, each labelled "Community report:
// not yet checked". Sharing needs someone to check reports before anyone else sees them, so it isn't open yet; a
// person can say they'd like a note shared once it is. Never a confirmed finding, and never about named people.
import { useState } from "react";
import type { Lang } from "../i18n";
import { dayMonth, placeName, VILLAGE } from "./guidance";
import { useR } from "./ResidentApp";
import { Loading } from "./Today";
import { fromQuery } from "./Places";
import { newId, shrinkPhoto, useReports, type Report, type ReportKind } from "./store";
import { Button, Card, Icon, SdgChips, SectionTitle, SiteMap } from "./ui";

const KINDS: { id: ReportKind; icon: string; en: string; es: string }[] = [
  { id: "water_down", icon: "fishing", en: "Water has gone down here", es: "El agua bajó aquí" },
  { id: "channel_blocked", icon: "boating", en: "A channel is blocked or hard to pass", es: "Un canal está tapado o difícil de pasar" },
  { id: "road_flooded", icon: "road", en: "A road is flooded", es: "Un camino está inundado" },
  { id: "dead_fish", icon: "fishing", en: "Dead fish or unusual water colour", es: "Peces muertos o agua de color raro" },
  { id: "new_ditch", icon: "farming", en: "A new ditch, canal or pump may be changing the water", es: "Una zanja, canal o bomba nueva podría estar cambiando el agua" },
  { id: "wildlife", icon: "tours", en: "Wildlife or bird sighting", es: "Avistamiento de fauna o aves" },
  { id: "other", icon: "community", en: "Something else", es: "Otra cosa" },
];
const kindOf = (k: ReportKind) => KINDS.find((x) => x.id === k) ?? KINDS[KINDS.length - 1];

export default function Community() {
  const { lang, b } = useR();
  const es = lang === "es";
  const [reports, setReports] = useReports();
  const ask = new URLSearchParams(window.location.search).get("kind") as ReportKind | null;
  const [open, setOpen] = useState(Boolean(ask) || Boolean(fromQuery()));
  if (!b) return <Loading lang={lang} />;
  return (
    <div className="mx-auto max-w-[760px]">
      <h1 className="text-[30px] font-bold leading-tight md:text-[38px]">{es ? "Cuéntenos lo que ve" : "Tell us what you see"}</h1>
      <p className="mt-2 text-[17px] text-muted-foreground">
        {es
          ? "El satélite no lo ve todo, y usted muchas veces se da cuenta antes. Anote lo que nota: queda guardado en este teléfono."
          : "The satellite doesn't see everything, and you often notice first. Note what you see: it's kept on this phone."}
      </p>
      <SdgChips lang={lang} sdg={["6.b"]} className="mt-3" />
      <a href="/hoy/requests" className="mt-5 block rounded-2xl border-2 border-foreground bg-panel p-4 hover:bg-secondary">
        <span className="block text-[17px] font-bold">{es ? "¿Quiere que alguien venga a revisarlo?" : "Want someone to come and check it?"}</span>
        <span className="mt-1 block text-[15px] text-muted-foreground">
          {es ? "Mándelo a la oficina del refugio, hablando o con foto, y vea qué pasa con él. Estas notas de aquí abajo siguen siendo solo suyas." : "Send it to the refuge office, by voice or with a photo, and follow what happens. The notes below stay yours alone."}
        </span>
      </a>

      {open ? (
        <ReportForm
          lang={lang}
          base={b.baseMap}
          kind0={ask && KINDS.some((k) => k.id === ask) ? ask : null}
          cancel={() => {
            setOpen(false);
            window.history.replaceState(null, "", "/hoy/community");
          }}
          save={(r) => {
            setReports((xs) => [r, ...xs]);
            setOpen(false);
            window.history.replaceState(null, "", "/hoy/community");
          }}
        />
      ) : (
        <Button className="mt-6 w-full sm:w-auto" onClick={() => setOpen(true)}>
          <Icon name="plus" size={20} stroke={2.4} />
          {es ? "Anotar lo que veo" : "Note what I see"}
        </Button>
      )}

      <section className="mt-10">
        <SectionTitle>{es ? "Mis notas" : "My notes"}</SectionTitle>
        {reports.length ? (
          <ul className="mt-3 space-y-3">
            {reports.map((r) => (
              <ReportCard key={r.id} lang={lang} r={r} remove={() => setReports((xs) => xs.filter((x) => x.id !== r.id))} />
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-[16px] text-muted-foreground">{es ? "Todavía no ha anotado nada." : "You haven't noted anything yet."}</p>
        )}
      </section>

      <section className="mt-10">
        <SectionTitle>{es ? "Reportado cerca hace poco" : "Recently reported nearby"}</SectionTitle>
        <Card className="mt-3 bg-secondary">
          <p className="text-[16px] leading-snug">
            {es
              ? "Compartir con la comunidad todavía no está abierto. Antes de mostrar reportes a otros, alguien tiene que revisarlos, para que no se publique nada falso ni dañino. Mientras tanto, sus notas se quedan con usted."
              : "Sharing with the community isn't open yet. Before reports are shown to others, someone has to check them, so nothing false or harmful gets published. Until then, your notes stay with you."}
          </p>
        </Card>
      </section>

      <section className="mt-6">
        <Card>
          <SectionTitle>{es ? "Si es urgente" : "If it's urgent"}</SectionTitle>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-[16px] leading-snug">
            <li>{es ? "Emergencias: 911." : "Emergencies: 911."}</li>
            <li>{es ? "Peces muertos, agua de color raro o cambios en el refugio: avise a SINAC (Área de Conservación Arenal Huetar Norte)." : "Dead fish, unusual water colour or changes in the refuge: tell SINAC (Arenal Huetar Norte Conservation Area)."}</li>
            <li>{es ? "Agua para tomar: su ASADA o el AyA." : "Drinking water: your ASADA or AyA."}</li>
          </ul>
        </Card>
      </section>
    </div>
  );
}

function ReportForm({ lang, base, kind0, cancel, save }: { lang: Lang; base: import("../lib/reportMap").MapLayer[]; kind0: ReportKind | null; cancel: () => void; save: (r: Report) => void }) {
  const es = lang === "es";
  const [kind, setKind] = useState<ReportKind | null>(kind0);
  const [at, setAt] = useState<[number, number] | null>(fromQuery);
  const [text, setText] = useState("");
  const [photo, setPhoto] = useState<string | null>(null);
  const [share, setShare] = useState(false);
  return (
    <Card className="mt-6">
      <p className="text-[16px] font-bold">{es ? "1. ¿Qué notó?" : "1. What did you notice?"}</p>
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        {KINDS.map((k) => (
          <button
            key={k.id}
            onClick={() => setKind(k.id)}
            aria-pressed={kind === k.id}
            className={`flex min-h-[52px] items-center gap-3 rounded-xl border-2 px-3 text-left text-[16px] font-bold ${kind === k.id ? "border-action bg-action-wash text-action" : "border-border bg-panel"}`}
          >
            <Icon name={k.icon} size={22} />
            {k[lang]}
          </button>
        ))}
      </div>
      {kind === "new_ditch" && (
        <p className="mt-3 rounded-xl bg-warn-wash p-3 text-[15px] leading-snug">
          {es
            ? "Describa lo que ve, no a las personas. No nombre a nadie y no se enfrente con nadie; para denuncias, contacte a SINAC."
            : "Describe what you see, not people. Don't name anyone or confront anyone; to report it officially, contact SINAC."}
        </p>
      )}

      <p className="mt-6 text-[16px] font-bold">{es ? "2. ¿Dónde? (opcional, aproximado)" : "2. Where? (optional, approximate)"}</p>
      <SiteMap
        lang={lang}
        className="mt-2"
        base={base}
        onPick={setAt}
        alt={es ? "Mapa para marcar dónde" : "Map to mark where"}
        markers={[{ id: "village", at: VILLAGE, label: "Caño Negro", tone: "village" }, ...(at ? [{ id: "draft", at, label: es ? "Aquí" : "Here", tone: "draft" as const }] : [])]}
      />
      <p className="mt-2 text-[15px] text-muted-foreground">{at ? placeName(at)[lang] : es ? "Toque el mapa, o déjelo sin marcar." : "Tap the map, or leave it unmarked."}</p>

      <label htmlFor="rp-text" className="mt-6 block text-[16px] font-bold">
        {es ? "3. Cuéntelo en pocas palabras" : "3. Describe it in a few words"}
      </label>
      <textarea id="rp-text" value={text} onChange={(e) => setText(e.target.value)} rows={3} maxLength={500} className="mt-2 w-full rounded-xl border border-border-strong bg-panel px-4 py-3 text-[17px]" />

      <p className="mt-5 text-[16px] font-bold">{es ? "4. Foto (opcional)" : "4. Photo (optional)"}</p>
      <div className="mt-2 flex items-center gap-3">
        <label className="inline-flex min-h-[48px] cursor-pointer items-center gap-2 rounded-full border border-border-strong bg-panel px-4 text-[16px] font-bold hover:bg-secondary">
          <Icon name="camera" size={20} />
          {photo ? (es ? "Cambiar la foto" : "Change photo") : es ? "Agregar una foto" : "Add a photo"}
          <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={async (e) => {
            const f = e.target.files?.[0];
            if (f) setPhoto(await shrinkPhoto(f));
          }} />
        </label>
        {photo && <img src={photo} alt="" className="h-14 w-14 rounded-lg object-cover" />}
      </div>

      <label className="mt-6 flex cursor-pointer items-start gap-3 rounded-xl bg-panel-2 p-3">
        <input type="checkbox" checked={share} onChange={(e) => setShare(e.target.checked)} className="mt-0.5 h-6 w-6 shrink-0 accent-[#1E5B45]" />
        <span className="text-[16px] leading-snug">
          <span className="font-bold">{es ? "5. Me gustaría compartirlo cuando se pueda" : "5. I'd like this shared once sharing opens"}</span>
          <br />
          <span className="text-muted-foreground">{es ? "Por ahora no se comparte nada: se queda en este teléfono." : "Nothing is shared for now: it stays on this phone."}</span>
        </span>
      </label>

      <div className="mt-6 flex gap-2">
        <Button kind="quiet" className="flex-1" onClick={cancel}>
          {es ? "Cancelar" : "Cancel"}
        </Button>
        <Button
          className="flex-1"
          disabled={!kind}
          onClick={() => kind && save({ id: newId(), kind, text: text.trim(), at, photo, createdAt: new Date().toISOString(), shareWish: share })}
        >
          {es ? "Guardar" : "Save"}
        </Button>
      </div>
    </Card>
  );
}

function ReportCard({ lang, r, remove }: { lang: Lang; r: Report; remove: () => void }) {
  const es = lang === "es";
  const [sure, setSure] = useState(false);
  const k = kindOf(r.kind);
  // the day it was noted, on this phone's clock (the stored time is UTC)
  const d = new Date(r.createdAt);
  const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  return (
    <li className="rounded-2xl border border-border bg-panel p-4">
      <div className="flex gap-3">
        {r.photo ? (
          <img src={r.photo} alt="" className="h-16 w-16 shrink-0 rounded-xl object-cover" />
        ) : (
          <Icon name={k.icon} size={30} className="mt-1" />
        )}
        <div className="min-w-0 flex-1">
          <span className="inline-flex rounded-full bg-[#F6EBD6] px-2.5 py-0.5 text-[13px] font-bold text-[#8A5A12]">
            {es ? "Reporte de la comunidad, sin revisar" : "Community report, not yet checked"}
          </span>
          <p className="mt-1 text-[17px] font-bold leading-snug">{k[lang]}</p>
          {r.text && <p className="mt-0.5 text-[16px] leading-snug">{r.text}</p>}
          <p className="mt-1 text-[14px] text-muted-foreground">
            {es ? `Anotado el ${dayMonth(lang, day)}` : `Noted ${dayMonth(lang, day)}`}
            {r.at ? `, ${placeName(r.at)[lang]}` : ""}
            {r.shareWish ? (es ? ". Quiere compartirlo." : ". You'd like it shared.") : ""}
          </p>
        </div>
      </div>
      <div className="mt-2 flex justify-end">
        {sure ? (
          <span className="inline-flex gap-4">
            <button className="min-h-[44px] font-bold text-danger" onClick={remove}>
              {es ? "Sí, borrar" : "Yes, delete"}
            </button>
            <button className="min-h-[44px] font-bold text-muted-foreground" onClick={() => setSure(false)}>
              No
            </button>
          </span>
        ) : (
          <button className="inline-flex min-h-[44px] items-center gap-1.5 font-bold text-muted-foreground" onClick={() => setSure(true)}>
            <Icon name="trash" size={18} />
            {es ? "Borrar" : "Delete"}
          </button>
        )}
      </div>
    </li>
  );
}
