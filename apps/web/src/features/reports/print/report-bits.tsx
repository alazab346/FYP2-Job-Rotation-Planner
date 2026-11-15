// Small presentational pieces used by the printable report sections.
import type { ReactNode } from "react";
import { levelStyle } from "@/lib/competency";
import { cn } from "@/lib/utils";

export function Pill({ className, children }: { className: string; children: ReactNode }) {
  return <span className={cn("inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap", className)}>{children}</span>;
}

export function Level({ level }: { level: number }) {
  return (
    <span className="inline-grid size-5 place-items-center rounded text-[10px] font-bold" style={levelStyle(level)}>
      {level}
    </span>
  );
}
