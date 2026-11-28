// "What it means for residents": one plain line under a number, a map or a list, the same look everywhere. Neutral
// bone, so it never reads as one of the map's colours (water, dry, farmland, homes, zones).
import type { ReactNode } from "react";
import { House } from "lucide-react";
import type { Lang } from "../i18n";

export function ForResidents({ lang, children, className = "" }: { lang: Lang; children: ReactNode; className?: string }) {
  return (
    <div className={`border-l-2 border-[#f2f0ea]/55 bg-white/[0.04] py-1.5 pl-3 pr-2 ${className}`}>
      <div className="flex items-center gap-1.5 font-mono text-[11.5px] uppercase tracking-wide text-[#f2f0ea]/75">
        <House className="size-3.5" strokeWidth={1.8} aria-hidden />
        {lang === "es" ? "Qué significa para los vecinos" : "What it means for residents"}
      </div>
      <p className="mt-0.5 text-[15px] leading-snug text-foreground/90">{children}</p>
    </div>
  );
}
