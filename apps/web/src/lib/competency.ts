import type { CSSProperties } from "react";

// Competency scale 0–4 (ENGINEERING_RULES.md rule 7) and the derived values the UI shows.
// Gap and coverage are calculated, never stored (TECH_STACK.md §8).

export const LEVELS = [
  { level: 0, label: "Not required", short: "Not req." },
  { level: 1, label: "Basic knowledge", short: "Basic" },
  { level: 2, label: "Works with support", short: "Supported" },
  { level: 3, label: "Works independently", short: "Independent" },
  { level: 4, label: "Independent and can train others", short: "Can train" },
] as const;

export const levelLabel = (level: number) => LEVELS[level]?.label ?? "—";

/**
 * Sequential blue scale: darker = higher level, text keeps >= 4.5:1 contrast.
 * Colours are CSS variables in index.css applied inline, so they never depend
 * on Tailwind generating a class.
 */
export function levelStyle(level: number): CSSProperties {
  const l = Math.min(4, Math.max(0, Math.round(level)));
  return { backgroundColor: `var(--level-${l}-bg)`, color: `var(--level-${l}-fg)` };
}

/** SkillGap = max(0, Target − Current) */
export const skillGap = (current: number, target: number) => Math.max(0, target - current);

export function gapCellClass(gap: number) {
  if (gap === 0) return "bg-success-soft text-success";
  if (gap === 1) return "bg-warning-soft text-warning";
  return "bg-danger-soft text-danger";
}
