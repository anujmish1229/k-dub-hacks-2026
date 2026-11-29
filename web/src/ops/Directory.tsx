// The office's lists: the crew (skills, shifts, what they're on), the equipment (boats, kits, what runs out, the
// rates estimates use), and accounts (who can sign in, with which role).
import { useState } from "react";
import { api, useApi } from "./api";
import { CERT_NAME, CREW_STATUS_NAME, money, ROLE_NAME, TEMPLATES, todayCR, tr, type Cert, type Lang, type Role } from "./model";
import type { Board, Crew, User } from "./types";
import { Btn, Code, Field, inputCls, L, Mono, Panel } from "./ui";

const DAY = { es: ["D", "L", "K", "M", "J", "V", "S"], en: ["S", "M", "T", "W", "T", "F", "S"] };
const CERTS = Object.keys(CERT_NAME) as Cert[];

export function Crews({ lang, board, reload }: { lang: Lang; board: Board; reload: () => void }) {
  const [editing, setEditing] = useState<string | null>(null);
  const today = todayCR();
  return (
    <div className="space-y-5">
      <h1 className="text-[30px] font-bold">{L(lang, "Personal de campo", "Field crew")}</h1>
      <p className="max-w-[760px] text-[16px] text-muted-foreground">{L(lang, "Las habilidades deciden quién puede hacer cada trabajo; los días y el turno, cuándo. El plan de la semana usa las dos cosas.", "Skills decide who can do each job; days and shift decide when. The week plan uses both.")}</p>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {board.crews.map((c) => {
          const mine = board.jobs.filter((j) => j.crewId === c.id);
          const upcoming = mine.filter((j) => ["offered", "scheduled", "in_progress"].includes(j.status)).sort((a, b) => (a.date ?? "").localeCompare(b.date ?? ""));
          const doneMonth = mine.filter((j) => (j.status === "done" || j.status === "verified") && (j.date ?? "") >= today.slice(0, 8) + "01").length;
          return (
            <Panel key={c.id}>
              <div className="p-5">
                <div className="flex items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="text-[18px] font-bold">{c.name.replace(" (demo)", "")}</div>
                    <div className="text-[14px] text-muted-foreground">
                      {c.org && c.org !== c.title ? `${c.title}, ${c.org}` : c.title}
                    </div>
                    <div className="text-[14px] text-muted-foreground">{c.base}</div>
                  </div>
                  <span className={`rounded-full px-2.5 py-0.5 text-[13px] font-bold ${c.status === "on_site" || c.status === "en_route" ? "bg-action text-white" : c.status === "off" ? "bg-secondary text-faint" : "border border-border-strong"}`}>{tr(lang, CREW_STATUS_NAME[c.status])}</span>
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {c.certs.map((x) => (
                    <span key={x} className="rounded-full bg-secondary px-2.5 py-0.5 text-[13px]">
                      {tr(lang, CERT_NAME[x])}
                    </span>
                  ))}
                </div>
                <div className="mt-3 flex items-center gap-3 text-[14px]">
                  <div className="flex gap-1" aria-label={L(lang, "Días de trabajo", "Working days")}>
                    {DAY[lang].map((d, i) => (
                      <span key={i} className={`grid size-6 place-items-center rounded-full text-[12px] font-bold ${c.days.includes(i) ? "bg-foreground text-white" : "bg-secondary text-faint"}`}>
                        {d}
                      </span>
                    ))}
                  </div>
                  <Mono className="text-muted-foreground">
                    {c.shiftStart}:00–{c.shiftEnd}:00
                  </Mono>
                </div>
                <div className="mt-4 text-[14px]">
                  <div className="font-bold">{L(lang, "Lo que viene", "Coming up")}</div>
                  {upcoming.length ? (
                    <ul className="mt-1 space-y-1">
                      {upcoming.slice(0, 4).map((j) => (
                        <li key={j.id}>
                          <a className="underline" href={`/ops/jobs/${j.code}`}>
                            {j.code}
                          </a>{" "}
                          {tr(lang, TEMPLATES[j.type].name)}, {j.date ? new Date(`${j.date}T12:00:00`).toLocaleDateString(lang === "es" ? "es-CR" : "en-GB", { weekday: "short", day: "numeric" }) : ""}
                          {j.status === "offered" && <span className="text-muted-foreground"> ({L(lang, "ofrecido", "offered")})</span>}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-muted-foreground">{L(lang, "Nada asignado.", "Nothing assigned.")}</p>
                  )}
                  <p className="mt-2 text-muted-foreground">{L(lang, `${doneMonth} trabajo${doneMonth === 1 ? "" : "s"} terminado${doneMonth === 1 ? "" : "s"} este mes`, `${doneMonth} job${doneMonth === 1 ? "" : "s"} done this month`)}</p>
                </div>
                <Btn small kind="secondary" className="mt-4" onClick={() => setEditing(editing === c.id ? null : c.id)}>
                  {editing === c.id ? L(lang, "Cerrar", "Close") : L(lang, "Habilidades y turno", "Skills and shift")}
                </Btn>
                {editing === c.id && <EditCrew lang={lang} c={c} onSaved={() => (setEditing(null), reload())} />}
              </div>
            </Panel>
          );
        })}
      </div>
    </div>
  );
}

function EditCrew({ lang, c, onSaved }: { lang: Lang; c: Crew; onSaved: () => void }) {
  const [certs, setCerts] = useState<Cert[]>(c.certs);
  const [days, setDays] = useState<number[]>(c.days);
  const [start, setStart] = useState(c.shiftStart);
  const [end, setEnd] = useState(c.shiftEnd);
  const [off, setOff] = useState(c.status === "off");
  return (
    <div className="mt-4 space-y-3 border-t border-border pt-4">
      <fieldset>
        <legend className="mb-1 text-[14px] font-bold">{L(lang, "Habilidades", "Skills")}</legend>
        <div className="flex flex-wrap gap-2">
          {CERTS.map((x) => (
            <label key={x} className="flex items-center gap-1.5 text-[14px]">
              <input type="checkbox" checked={certs.includes(x)} onChange={(e) => setCerts(e.target.checked ? [...certs, x] : certs.filter((y) => y !== x))} className="accent-[var(--action)]" />
              {tr(lang, CERT_NAME[x])}
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="mb-1 text-[14px] font-bold">{L(lang, "Días", "Days")}</legend>
        <div className="flex gap-1">
          {DAY[lang].map((d, i) => (
            <button key={i} type="button" aria-pressed={days.includes(i)} onClick={() => setDays(days.includes(i) ? days.filter((x) => x !== i) : [...days, i].sort())} className={`grid size-8 place-items-center rounded-full text-[13px] font-bold ${days.includes(i) ? "bg-foreground text-white" : "bg-secondary text-faint"}`}>
              {d}
            </button>
          ))}
        </div>
      </fieldset>
      <div className="grid grid-cols-2 gap-3">
        <Field label={L(lang, "Entra", "Starts")}>
          <input type="number" min={4} max={20} className={inputCls} value={start} onChange={(e) => setStart(Number(e.target.value))} />
        </Field>
        <Field label={L(lang, "Sale", "Ends")}>
          <input type="number" min={5} max={22} className={inputCls} value={end} onChange={(e) => setEnd(Number(e.target.value))} />
        </Field>
      </div>
      <label className="flex items-center gap-2 text-[14px]">
        <input type="checkbox" checked={off} onChange={(e) => setOff(e.target.checked)} className="accent-[var(--action)]" />
        {L(lang, "Libre hoy (no se le ofrece nada)", "Off today (nothing gets offered)")}
      </label>
      <Btn small onClick={() => api("crew", { id: c.id, certs, days, shiftStart: start, shiftEnd: end, status: off ? "off" : c.status === "off" ? "available" : undefined }).then(onSaved)}>
        {L(lang, "Guardar", "Save")}
      </Btn>
    </div>
  );
}

export function Resources({ lang, board, reload }: { lang: Lang; board: Board; reload: () => void }) {
  const [rates, setRates] = useState(board.rates);
  const [saved, setSaved] = useState(false);
  const need = new Map<string, number>();
  for (const j of board.jobs) if (["open", "offered", "scheduled", "in_progress"].includes(j.status)) for (const m of j.materials) need.set(m.id, (need.get(m.id) ?? 0) + m.qty);
  const groups: { kind: string; name: { es: string; en: string } }[] = [
    { kind: "boat", name: { es: "Lanchas", en: "Boats" } },
    { kind: "vehicle", name: { es: "Vehículos", en: "Vehicles" } },
    { kind: "kit", name: { es: "Equipo", en: "Kit" } },
    { kind: "safety", name: { es: "Seguridad", en: "Safety" } },
    { kind: "consumable", name: { es: "Lo que se gasta", en: "What runs out" } },
  ];
  const set = (id: string, body: Record<string, unknown>) => api("resource", { id, ...body }).then(reload);
  return (
    <div className="space-y-5">
      <h1 className="text-[30px] font-bold">{L(lang, "Equipo e inventario", "Equipment and inventory")}</h1>
      <p className="max-w-[760px] text-[16px] text-muted-foreground">{L(lang, "Lo que se gasta baja solo cuando alguien termina un trabajo y anota lo que usó. «Se necesita» suma el equipo de los trabajos abiertos y programados.", "What runs out comes off the shelf when someone finishes a job and notes what they used. \"Needed\" adds up the kit for open and scheduled jobs.")}</p>
      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          {groups.map((g) => {
            const list = board.resources.filter((r) => r.kind === g.kind);
            if (!list.length) return null;
            return (
              <Panel key={g.kind} title={tr(lang, g.name)}>
                <table className="w-full text-[15px]">
                  <thead>
                    <tr className="text-left text-[13px] text-muted-foreground">
                      <th className="px-5 py-2 font-normal">{L(lang, "Qué", "What")}</th>
                      <th className="py-2 text-right font-normal">{L(lang, "Hay", "On hand")}</th>
                      <th className="py-2 text-right font-normal">{L(lang, "Mínimo", "Minimum")}</th>
                      <th className="py-2 text-right font-normal">{L(lang, "Se necesita", "Needed")}</th>
                      <th className="px-5 py-2 text-right font-normal">{L(lang, "Estado", "Status")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {list.map((r) => {
                      const n = need.get(r.id) ?? 0;
                      const lowFlag = r.qty < r.minQty || (r.kind === "consumable" && n > r.qty);
                      return (
                        <tr key={r.id}>
                          <td className="px-5 py-2.5">
                            <span className="font-bold">{r.name}</span>
                            {r.notes && <span className="block text-[13px] text-muted-foreground">{r.notes}</span>}
                            {r.specs.unitCost ? <span className="block text-[13px] text-muted-foreground">{money(r.specs.unitCost)} {L(lang, "c/u", "each")}</span> : null}
                          </td>
                          <td className="py-2.5 text-right">
                            <input
                              type="number"
                              min={0}
                              defaultValue={r.qty}
                              aria-label={L(lang, `Cantidad de ${r.name}`, `Quantity of ${r.name}`)}
                              onBlur={(e) => Number(e.target.value) !== r.qty && set(r.id, { qty: Number(e.target.value) })}
                              className={`w-20 rounded-lg border px-2 py-1 text-right font-mono tabular-nums ${lowFlag ? "border-danger text-danger" : "border-border-strong"}`}
                            />
                            <span className="ml-1 text-[13px] text-muted-foreground">{r.unit}</span>
                          </td>
                          <td className="py-2.5 text-right font-mono tabular-nums text-muted-foreground">{r.minQty}</td>
                          <td className={`py-2.5 text-right font-mono tabular-nums ${r.kind === "consumable" && n > r.qty ? "font-bold text-danger" : ""}`}>{n || ""}</td>
                          <td className="px-5 py-2.5 text-right">
                            {r.kind === "boat" || r.kind === "vehicle" ? (
                              <select value={r.status} onChange={(e) => set(r.id, { status: e.target.value })} className="rounded-lg border border-border-strong px-2 py-1 text-[14px]" aria-label={L(lang, `Estado de ${r.name}`, `Status of ${r.name}`)}>
                                <option value="ok">{L(lang, "Funciona", "Working")}</option>
                                <option value="maintenance">{L(lang, "Mantenimiento", "Maintenance")}</option>
                              </select>
                            ) : lowFlag ? (
                              <span className="font-bold text-danger">{L(lang, "Reponer", "Restock")}</span>
                            ) : (
                              <span className="text-muted-foreground">{L(lang, "Bien", "Fine")}</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </Panel>
            );
          })}
        </div>
        <Panel title={L(lang, "Tarifas para los estimados", "Rates for estimates")} className="self-start">
          <div className="space-y-3 p-5">
            <Field label={L(lang, "Hora de personal (₡)", "Crew hour (₡)")}>
              <input type="number" min={0} className={inputCls} value={rates.crewPerHour} onChange={(e) => setRates({ ...rates, crewPerHour: Number(e.target.value) })} />
            </Field>
            <Field label={L(lang, "Litro de combustible (₡)", "Litre of fuel (₡)")}>
              <input type="number" min={0} className={inputCls} value={rates.fuelPerL} onChange={(e) => setRates({ ...rates, fuelPerL: Number(e.target.value) })} />
            </Field>
            <Btn small onClick={() => api("settings", rates).then(() => (setSaved(true), reload()))}>
              {L(lang, "Guardar y recalcular los estimados", "Save and recalculate estimates")}
            </Btn>
            {saved && <p className="text-[14px] text-action">{L(lang, "Listo: los estimados abiertos se recalcularon.", "Done: open estimates were recalculated.")}</p>}
            <p className="text-[13px] text-muted-foreground">{L(lang, "Valores de demostración. Viaje: lancha 18 km/h y 0,6 L/km; camino 35 km/h y 0,12 L/km; a pie 4 km/h.", "Demo values. Travel: boat 18 km/h and 0.6 L/km; road 35 km/h and 0.12 L/km; on foot 4 km/h.")}</p>
          </div>
        </Panel>
      </div>
    </div>
  );
}

export function People({ lang }: { lang: Lang }) {
  const { data, reload } = useApi<{ users: User[] }>("users");
  const [name, setName] = useState("");
  const [role, setRole] = useState<Role>("crew");
  const [community, setCommunity] = useState("Caño Negro");
  const [made, setMade] = useState<{ name: string; code: string } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const add = async () => {
    if (!name.trim()) return;
    setErr(null);
    const r = await api<{ code: string }>("users", { name, role, community, org: role === "crew" ? "Equipo de campo" : "" }).catch((e: Error) => (setErr(e.message), null));
    if (r) {
      setMade({ name, code: r.code });
      setName("");
      reload();
    }
  };
  const toggle = (u: User) => api("user", { id: u.id, active: !u.active }).then(reload, (e: Error) => setErr(e.message));
  const changeRole = (u: User, r: Role) => api("user", { id: u.id, role: r }).then(reload, (e: Error) => setErr(e.message));
  return (
    <div className="space-y-5">
      <h1 className="text-[30px] font-bold">{L(lang, "Cuentas y permisos", "Accounts and roles")}</h1>
      <div className="grid gap-4 text-[15px] md:grid-cols-3">
        {(["coordinator", "crew", "resident"] as Role[]).map((r) => (
          <div key={r} className="rounded-2xl border border-border bg-panel p-4">
            <div className="font-bold">{tr(lang, ROLE_NAME[r])}</div>
            <p className="mt-1 text-muted-foreground">
              {r === "coordinator"
                ? L(lang, "Ve y cambia todo: reportes, trabajos, estimados, personal, equipo, cuentas.", "Sees and changes everything: requests, jobs, estimates, crew, equipment, accounts.")
                : r === "crew"
                  ? L(lang, "Ve solo los trabajos que le ofrecen o asignan, y manda los informes.", "Sees only the jobs offered or assigned to them, and sends the reports.")
                  : L(lang, "Manda reportes y sigue los suyos. Nunca ve la casa ni el reporte de otra persona.", "Sends requests and follows their own. Never sees anyone else's home or report.")}
            </p>
          </div>
        ))}
      </div>
      {err && <p className="rounded-xl bg-danger-wash px-4 py-3 text-danger">{err}</p>}
      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <Panel title={L(lang, "Personas", "People")}>
          <table className="w-full text-[15px]">
            <tbody className="divide-y divide-border">
              {data?.users.map((u) => (
                <tr key={u.id} className={u.active ? "" : "text-faint"}>
                  <td className="px-5 py-2.5">
                    <span className="font-bold">{u.name}</span>
                    <span className="block text-[13px] text-muted-foreground">{[u.org, u.community].filter(Boolean).join(", ")}</span>
                  </td>
                  <td className="py-2.5">
                    <select value={u.role} disabled={u.demo} onChange={(e) => changeRole(u, e.target.value as Role)} className="rounded-lg border border-border-strong px-2 py-1 text-[14px] disabled:opacity-60" aria-label={L(lang, `Rol de ${u.name}`, `Role of ${u.name}`)}>
                      {(["coordinator", "crew", "resident"] as Role[]).map((r) => (
                        <option key={r} value={r}>
                          {tr(lang, ROLE_NAME[r])}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-5 py-2.5 text-right">
                    {u.demo ? (
                      <Code>{L(lang, "demo", "demo")}</Code>
                    ) : (
                      <Btn small kind={u.active ? "danger" : "secondary"} onClick={() => toggle(u)}>
                        {u.active ? L(lang, "Quitar acceso", "Remove access") : L(lang, "Dar acceso", "Restore access")}
                      </Btn>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
        <Panel title={L(lang, "Agregar una persona", "Add someone")} className="self-start">
          <div className="space-y-3 p-5">
            <Field label={L(lang, "Nombre", "Name")}>
              <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} />
            </Field>
            <Field label={L(lang, "Rol", "Role")}>
              <select className={inputCls} value={role} onChange={(e) => setRole(e.target.value as Role)}>
                {(["crew", "resident", "coordinator"] as Role[]).map((r) => (
                  <option key={r} value={r}>
                    {tr(lang, ROLE_NAME[r])}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={L(lang, "Comunidad", "Community")}>
              <input className={inputCls} value={community} onChange={(e) => setCommunity(e.target.value)} />
            </Field>
            <Btn small onClick={add} disabled={!name.trim()}>
              {L(lang, "Agregar y dar un código", "Add and get a code")}
            </Btn>
            {made && (
              <div className="rounded-xl bg-action-wash p-3 text-[15px]">
                {L(lang, `Código para ${made.name}:`, `Code for ${made.name}:`)} <Mono className="text-[20px] font-bold tracking-[0.2em]">{made.code}</Mono>
                <p className="mt-1 text-[13px] text-muted-foreground">{L(lang, "Se muestra una sola vez. Con él entra en /login.", "Shown once. They sign in with it at /login.")}</p>
              </div>
            )}
          </div>
        </Panel>
      </div>
    </div>
  );
}
