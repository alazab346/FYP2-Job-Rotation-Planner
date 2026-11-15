import { levelLabel, levelStyle } from "@/lib/competency";
import { cn } from "@/lib/utils";

/** A competency level (0–4) as a small coloured square. */
export function LevelChip({ level, size = "sm", className }: { level: number; size?: "sm" | "md"; className?: string }) {
  return (
    <span
      title={levelLabel(level)}
      style={levelStyle(level)}
      className={cn(
        "inline-grid shrink-0 place-items-center rounded font-heading font-bold tabular-nums",
        size === "sm" ? "size-6 text-xs" : "size-7 text-sm",
        className,
      )}
    >
      {level}
    </span>
  );
}
