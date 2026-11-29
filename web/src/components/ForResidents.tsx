// "What it means for residents": one plain line under a number, a map or a list, the same look everywhere. Neutral
// the action green as a quiet wash, so it never reads as one of the map's data colours (water, dry, farmland, homes, zones).
import type { ReactNode } from "react";
import type { Lang } from "../i18n";

export function ForResidents({ lang, children, className = "" }: { lang: Lang; children: ReactNode; className?: string }) {
  return (
    <div className={`rounded-r-xl border-l-4 border-action bg-action-wash py-2.5 pl-4 pr-3 ${className}`}>
      <div className="text-[14px] font-bold text-action-deep">{lang === "es" ? "Para los vecinos" : "For residents"}</div>
      <p className="mt-0.5 text-[15.5px] leading-snug text-foreground">{children}</p>
    </div>
  );
}
