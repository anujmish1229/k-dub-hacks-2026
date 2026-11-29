// /login: the way into the field office. Three demo buttons go straight in as the office, a ranger or a resident;
// people the office adds sign in with the six-digit code it gave them. The residents' guide and the data stay open
// to everyone without an account.
import { useEffect, useState } from "react";
import { Logo } from "../landing/shared";
import { api, homeFor } from "./api";
import { ROLE_NAME, tr, type Role } from "./model";
import type { User } from "./types";
import { Btn, inputCls, L, LangSwitch, useLang } from "./ui";

const DOORS: { as: "coordinator" | "crew" | "resident"; who: { es: string; en: string }; sees: { es: string; en: string } }[] = [
  {
    as: "coordinator",
    who: { es: "Oficina del refugio", en: "Refuge office" },
    sees: {
      es: "El tablero: reportes de vecinos, trabajos por etapa, el personal de hoy, el equipo, la semana con el clima y el agua, estimados y cuentas.",
      en: "The board: residents' requests, jobs by stage, today's crew, equipment, the week with the weather and the water, estimates and accounts.",
    },
  },
  {
    as: "crew",
    who: { es: "Guardaparques en el campo", en: "Ranger in the field" },
    sees: {
      es: "En el teléfono: trabajos ofrecidos para aceptar, la ruta del día, y el informe con foto y voz.",
      en: "On the phone: jobs offered to accept, the day's route, and the report with a photo and voice.",
    },
  },
  {
    as: "resident",
    who: { es: "Vecina de Caño Negro", en: "Caño Negro resident" },
    sees: { es: "Mandar un reporte a la oficina, hablando o con foto, y ver qué pasó con él.", en: "Send a report to the office, by voice or with a photo, and follow what happened to it." },
  },
];

export default function Login() {
  const [lang, setLang] = useLang();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [people, setPeople] = useState<User[]>([]);
  const [code, setCode] = useState("");
  const next = new URLSearchParams(window.location.search).get("next");

  useEffect(() => {
    api<{ users: User[] }>("demo")
      .then((r) => setPeople(r.users))
      .catch(() => setError(L(lang, "No se pudo abrir la base de datos de la oficina.", "Couldn't reach the office's database.")));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const go = async (body: Record<string, string>, key: string) => {
    setBusy(key);
    setError(null);
    try {
      const r = await api<{ me: User }>("login", body);
      window.location.href = next && next.startsWith("/") && !next.startsWith("//") ? next : homeFor(r.me);
    } catch {
      setError(body.code ? L(lang, "Ese código no sirve. Pídale uno nuevo a la oficina.", "That code doesn't work. Ask the office for a new one.") : L(lang, "No se pudo entrar.", "Couldn't sign in."));
      setBusy(null);
    }
  };

  return (
    <div className="min-h-dvh bg-background text-foreground">
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-[1080px] items-center gap-3 px-4 py-3 md:px-6">
          <a href="/?choose" className="flex items-center gap-2.5">
            <Logo size={28} />
            <span className="text-[18px] font-bold">Town Lens</span>
          </a>
          <div className="ml-auto">
            <LangSwitch lang={lang} setLang={setLang} />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-[1080px] px-4 py-10 md:px-6 md:py-14">
        <h1 className="max-w-[760px] text-[34px] font-bold leading-tight md:text-[44px]">{L(lang, "La oficina de campo", "The field office")}</h1>
        <p className="mt-4 max-w-[720px] text-[18px] leading-relaxed text-muted-foreground">
          {L(
            lang,
            "El radar marca lo que hay que revisar en el terreno; los vecinos avisan lo que ven. Aquí eso se vuelve trabajo para el personal del refugio y de la ASADA, y lo que encuentran vuelve al registro y a quien avisó.",
            "The radar flags what needs checking on the ground; residents report what they see. Here that becomes work for the refuge's and the ASADA's crews, and what they find goes back into the record and to whoever asked.",
          )}
        </p>

        <h2 className="mt-10 text-[20px] font-bold">{L(lang, "Entrar a la demostración", "Try the demo")}</h2>
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          {DOORS.map((d) => (
            <div key={d.as} className="flex flex-col rounded-2xl border border-border bg-panel p-5">
              <div className="text-[14px] text-muted-foreground">{tr(lang, ROLE_NAME[d.as as Role])}</div>
              <div className="mt-1 text-[20px] font-bold">{tr(lang, d.who)}</div>
              <p className="mt-2 flex-1 text-[15px] leading-relaxed text-muted-foreground">{tr(lang, d.sees)}</p>
              <Btn className="mt-5 w-full" onClick={() => go({ as: d.as }, d.as)} disabled={!!busy}>
                {busy === d.as
                  ? L(lang, "Entrando…", "Signing in…")
                  : d.as === "coordinator"
                    ? L(lang, "Entrar como la oficina", "Sign in as the office")
                    : d.as === "crew"
                      ? L(lang, "Entrar como guardaparques", "Sign in as a ranger")
                      : L(lang, "Entrar como residente", "Sign in as a resident")}
              </Btn>
            </div>
          ))}
        </div>
        {error && (
          <p role="alert" className="mt-4 rounded-xl bg-danger-wash px-4 py-3 text-[15px] text-danger">
            {error}
          </p>
        )}

        <div className="mt-10 grid gap-8 md:grid-cols-[1fr_340px]">
          <div>
            <h2 className="text-[17px] font-bold">{L(lang, "O entre como otra persona de la demostración", "Or sign in as someone else in the demo")}</h2>
            <ul className="mt-3 flex flex-wrap gap-2">
              {people
                .filter((u) => !Object.values({ a: "u-ana", b: "u-karla", c: "u-rosa" }).includes(u.id))
                .map((u) => (
                  <li key={u.id}>
                    <button type="button" disabled={!!busy} onClick={() => go({ userId: u.id }, u.id)} className="rounded-full border border-border-strong bg-panel px-3.5 py-1.5 text-[14px] hover:border-foreground disabled:opacity-50">
                      {u.name.replace(" (demo)", "")} <span className="text-muted-foreground">{tr(lang, ROLE_NAME[u.role]).toLowerCase()}</span>
                    </button>
                  </li>
                ))}
            </ul>
            <p className="mt-4 text-[14px] text-muted-foreground">
              {L(lang, "Las personas son inventadas. Los lugares, las señales del radar y el mapa de riesgo de agua potable son los reales de Town Lens.", "The people are invented. The places, the radar flags and the drinking-water risk map are Town Lens's real ones.")}
            </p>
          </div>
          <form
            className="rounded-2xl border border-border bg-panel p-5"
            onSubmit={(e) => {
              e.preventDefault();
              if (/^\d{6}$/.test(code.trim())) go({ code: code.trim() }, "code");
            }}
          >
            <label className="block">
              <span className="text-[15px] font-bold">{L(lang, "Tengo un código de la oficina", "I have a code from the office")}</span>
              <input value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" placeholder="000000" className={`${inputCls} mt-2 font-mono tracking-[0.3em]`} />
            </label>
            <Btn type="submit" kind="secondary" className="mt-3 w-full" disabled={code.length !== 6 || !!busy}>
              {L(lang, "Entrar", "Sign in")}
            </Btn>
          </form>
        </div>
        <p className="mt-10 text-[15px] text-muted-foreground">
          {L(lang, "La guía para residentes y los datos del radar no necesitan cuenta:", "The residents' guide and the radar data need no account:")}{" "}
          <a className="underline" href="/hoy">
            {L(lang, "residentes", "residents")}
          </a>
          ,{" "}
          <a className="underline" href="/tech">
            {L(lang, "datos", "data")}
          </a>
          .
        </p>
      </main>
    </div>
  );
}
