// The field office's building blocks, on the site's own tokens (docs/design-system.md): paper, white cards with a
// hairline, pill buttons, green only for what you can press, IBM Plex Mono for codes and numbers.
import { useState, type ReactNode } from "react";
import { Logo } from "../landing/shared";
import { initialLang, saveLang, type Lang } from "../i18n";
import { signOut } from "./api";
import { PRIORITY_NAME, ROLE_NAME, STAGE_NAME, tr, type Priority, type Stage, type T } from "./model";
import type { User } from "./types";

export function useLang() {
  const [lang, setLangState] = useState<Lang>(() => initialLang());
  const setLang = (l: Lang) => {
    saveLang(l);
    setLangState(l);
    document.documentElement.lang = l;
  };
  return [lang, setLang] as const;
}
export const L = (lang: Lang, es: string, en: string) => (lang === "es" ? es : en);

export function LangSwitch({ lang, setLang }: { lang: Lang; setLang: (l: Lang) => void }) {
  return (
    <div className="flex rounded-full border border-border-strong p-0.5 text-[14px]" role="group" aria-label={L(lang, "Idioma", "Language")}>
      {(["es", "en"] as const).map((l) => (
        <button key={l} type="button" onClick={() => setLang(l)} aria-pressed={lang === l} className={`min-h-[32px] rounded-full px-3 font-bold ${lang === l ? "bg-foreground text-white" : "text-muted-foreground hover:text-foreground"}`}>
          {l.toUpperCase()}
        </button>
      ))}
    </div>
  );
}

export type NavItem = { href: string; label: T; match?: (p: string) => boolean };

export function Shell({ lang, setLang, me, nav, title, children, wide = true }: { lang: Lang; setLang: (l: Lang) => void; me: User | null; nav: NavItem[]; title: T; children: ReactNode; wide?: boolean }) {
  const path = window.location.pathname;
  const [open, setOpen] = useState(false);
  return (
    <div className="min-h-dvh bg-background text-foreground">
      <header className="sticky top-0 z-30 border-b border-border bg-background/95 backdrop-blur">
        <div className={`mx-auto flex items-center gap-4 px-4 py-3 md:px-6 ${wide ? "max-w-[1320px]" : "max-w-[760px]"}`}>
          <a href="/?choose" className="flex shrink-0 items-center gap-2.5" aria-label={L(lang, "Town Lens: elegir residentes o datos", "Town Lens: choose residents or data")}>
            <Logo size={28} />
            <span className="leading-tight">
              <span className="block text-[18px] font-bold">Town Lens</span>
              <span className="block text-[13px] text-muted-foreground">{tr(lang, title)}</span>
            </span>
          </a>
          <nav className="ml-4 hidden items-center gap-1 lg:flex" aria-label={L(lang, "Secciones", "Sections")}>
            {nav.map((n) => {
              const on = n.match ? n.match(path) : path === n.href;
              return (
                <a key={n.href} href={n.href} aria-current={on ? "page" : undefined} className={`whitespace-nowrap rounded-full px-3 py-1.5 text-[15px] ${on ? "bg-foreground font-bold text-white" : "text-muted-foreground hover:bg-secondary hover:text-foreground"}`}>
                  {tr(lang, n.label)}
                </a>
              );
            })}
          </nav>
          <div className="ml-auto flex items-center gap-3">
            <LangSwitch lang={lang} setLang={setLang} />
            {me && (
              <div className="relative">
                <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex min-h-[40px] items-center gap-2 rounded-full border border-border-strong bg-panel px-3 text-[14px] hover:border-foreground">
                  <span className="grid size-6 place-items-center rounded-full bg-foreground text-[12px] font-bold text-white" aria-hidden>
                    {me.name.slice(0, 1)}
                  </span>
                  <span className="hidden max-w-[160px] truncate sm:inline">{me.name}</span>
                </button>
                {open && (
                  <div className="absolute right-0 top-12 z-40 w-[260px] rounded-2xl border border-border bg-panel p-2 shadow-lg">
                    <div className="px-3 py-2">
                      <div className="font-bold">{me.name}</div>
                      <div className="text-[14px] text-muted-foreground">
                        {tr(lang, ROLE_NAME[me.role])}
                        {me.org ? `, ${me.org}` : ""}
                      </div>
                    </div>
                    <div className="my-1 border-t border-border lg:hidden" />
                    {nav.map((n) => (
                      <a key={n.href} href={n.href} className="block rounded-xl px-3 py-2 text-[15px] hover:bg-secondary lg:hidden">
                        {tr(lang, n.label)}
                      </a>
                    ))}
                    <div className="my-1 border-t border-border" />
                    <a href="/login" className="block rounded-xl px-3 py-2 text-[15px] hover:bg-secondary">
                      {L(lang, "Entrar con otra cuenta de demostración", "Switch demo account")}
                    </a>
                    <button type="button" onClick={signOut} className="block w-full rounded-xl px-3 py-2 text-left text-[15px] hover:bg-secondary">
                      {L(lang, "Salir", "Sign out")}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </header>
      <main className={`mx-auto px-4 pb-24 pt-6 md:px-6 ${wide ? "max-w-[1320px]" : "max-w-[760px]"}`}>{children}</main>
    </div>
  );
}

export const COORD_NAV: NavItem[] = [
  { href: "/ops", label: { es: "Tablero", en: "Board" } },
  { href: "/ops/jobs", label: { es: "Trabajos", en: "Jobs" }, match: (p) => p.startsWith("/ops/jobs") },
  { href: "/ops/schedule", label: { es: "Semana", en: "Week" } },
  { href: "/ops/requests", label: { es: "Reportes", en: "Requests" } },
  { href: "/ops/crews", label: { es: "Personal", en: "Crew" } },
  { href: "/ops/resources", label: { es: "Equipo", en: "Equipment" } },
  { href: "/ops/water", label: { es: "Agua potable", en: "Drinking water" } },
  { href: "/ops/people", label: { es: "Cuentas", en: "Accounts" } },
];

export function Btn({ children, onClick, href, kind = "primary", disabled, type = "button", className = "", small }: { children: ReactNode; onClick?: () => void; href?: string; kind?: "primary" | "secondary" | "quiet" | "danger"; disabled?: boolean; type?: "button" | "submit"; className?: string; small?: boolean }) {
  const k =
    kind === "primary"
      ? "bg-action text-white hover:bg-action-deep"
      : kind === "secondary"
        ? "border-2 border-foreground text-foreground hover:bg-foreground hover:text-white"
        : kind === "danger"
          ? "border-2 border-danger text-danger hover:bg-danger hover:text-white"
          : "text-foreground underline-offset-4 hover:underline";
  const cls = `inline-flex items-center justify-center gap-2 rounded-full font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${small ? "min-h-[36px] px-3.5 text-[14px]" : "min-h-[44px] px-5 text-[15px]"} ${k} ${className}`;
  return href ? (
    <a href={href} className={cls}>
      {children}
    </a>
  ) : (
    <button type={type} onClick={onClick} disabled={disabled} className={cls}>
      {children}
    </button>
  );
}

export function Panel({ children, className = "", title, action, id }: { children: ReactNode; className?: string; title?: ReactNode; action?: ReactNode; id?: string }) {
  return (
    <section id={id} className={`rounded-2xl border border-border bg-panel ${className}`}>
      {(title || action) && (
        <div className="flex items-center gap-3 border-b border-border px-5 py-3.5">
          <h2 className="text-[17px] font-bold">{title}</h2>
          <div className="ml-auto">{action}</div>
        </div>
      )}
      {children}
    </section>
  );
}

const STAGE_TONE: Record<Stage, string> = {
  draft: "border-warn text-warn",
  open: "border-border-strong text-muted-foreground",
  offered: "border-border-strong text-foreground",
  scheduled: "border-foreground text-foreground",
  in_progress: "border-action bg-action text-white",
  done: "border-warn bg-warn-wash text-foreground",
  verified: "border-border text-faint",
  cancelled: "border-border text-faint line-through",
};
export function StageChip({ lang, stage }: { lang: Lang; stage: Stage }) {
  return <span className={`inline-flex items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[13px] font-bold ${STAGE_TONE[stage]}`}>{tr(lang, STAGE_NAME[stage])}</span>;
}
export function PriorityChip({ lang, p }: { lang: Lang; p: Priority }) {
  if (p === "normal" || p === "low") return null;
  return <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-[13px] font-bold ${p === "urgent" ? "bg-danger text-white" : "bg-danger-wash text-danger"}`}>{tr(lang, PRIORITY_NAME[p])}</span>;
}
export const Code = ({ children }: { children: ReactNode }) => <span className="whitespace-nowrap font-mono text-[13px] text-muted-foreground">{children}</span>;
export const Mono = ({ children, className = "" }: { children: ReactNode; className?: string }) => <span className={`font-mono tabular-nums ${className}`}>{children}</span>;

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[14px] font-bold">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[13px] text-muted-foreground">{hint}</span>}
    </label>
  );
}
export const inputCls = "min-h-[42px] w-full rounded-xl border border-border-strong bg-panel px-3 text-[15px] focus:border-foreground focus:outline-none";

export function Loading({ lang }: { lang: Lang }) {
  return <div className="py-24 text-center text-muted-foreground">{L(lang, "Cargando…", "Loading…")}</div>;
}
export function Fail({ lang, code }: { lang: Lang; code: string }) {
  return (
    <div className="mx-auto max-w-[520px] py-24 text-center">
      <p className="text-[18px] font-bold">{code === "not_allowed" || code === "not_your_job" ? L(lang, "Esta cuenta no tiene acceso aquí.", "This account can't open this.") : L(lang, "No se pudo cargar.", "Couldn't load this.")}</p>
      <p className="mt-2 text-muted-foreground">
        <a className="underline" href="/login">
          {L(lang, "Entrar con otra cuenta", "Sign in with another account")}
        </a>
      </p>
    </div>
  );
}

export const fmtDay = (lang: Lang, iso: string | null, opts: Intl.DateTimeFormatOptions = { weekday: "short", day: "numeric", month: "short" }) =>
  iso ? new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString(lang === "es" ? "es-CR" : "en-GB", opts) : "";
export const fmtWhen = (lang: Lang, iso: string) => {
  const d = new Date(iso);
  const mins = Math.round((Date.now() - d.getTime()) / 60000);
  if (mins < 60) return L(lang, `hace ${Math.max(1, mins)} min`, `${Math.max(1, mins)} min ago`);
  if (mins < 60 * 24) return L(lang, `hace ${Math.round(mins / 60)} h`, `${Math.round(mins / 60)} h ago`);
  return d.toLocaleDateString(lang === "es" ? "es-CR" : "en-GB", { day: "numeric", month: "short" });
};

export const EVENT_NAME: Record<string, T> = {
  created: { es: "Creado", en: "Created" },
  approved: { es: "Estimado aprobado", en: "Estimate approved" },
  offered: { es: "Ofrecido", en: "Offered" },
  assigned: { es: "Asignado", en: "Assigned" },
  accepted: { es: "Aceptado", en: "Accepted" },
  declined: { es: "Rechazado", en: "Declined" },
  rescheduled: { es: "Reprogramado", en: "Rescheduled" },
  en_route: { es: "En camino", en: "On the way" },
  on_site: { es: "En el sitio", en: "On site" },
  note: { es: "Nota", en: "Note" },
  photo: { es: "Foto", en: "Photo" },
  done: { es: "Informe de campo", en: "Field report" },
  verified: { es: "Revisado y cerrado", en: "Reviewed and closed" },
  cancelled: { es: "Cancelado", en: "Cancelled" },
  reopened: { es: "Reabierto", en: "Reopened" },
  edited: { es: "Editado", en: "Edited" },
};
