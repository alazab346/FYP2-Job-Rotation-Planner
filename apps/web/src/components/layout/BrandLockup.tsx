import { cn } from "@/lib/utils";

export function BrandLockup({ tone = "light", className }: { tone?: "light" | "dark"; className?: string }) {
  const light = tone === "light";
  return (
    <div className={cn("flex items-center gap-3 select-none", className)}>
      <div
        className={cn(
          "relative grid size-10 place-items-center overflow-hidden rounded-[10px] border font-data text-lg font-extrabold",
          light ? "border-white/65 text-white" : "border-primary/30 text-primary",
        )}
      >
        <span>H</span>
        <span className="absolute inset-x-0 bottom-0 h-1 bg-brand" />
      </div>
      <div className="leading-tight">
        <p className={cn("font-data text-lg font-extrabold tracking-wide", light ? "text-white" : "text-primary")}>
          HICOM
        </p>
        <p className={cn("text-[10px] font-semibold tracking-[0.3em]", light ? "text-white/70" : "text-muted-foreground")}>
          ENGINEERING
        </p>
      </div>
    </div>
  );
}
