import { useRef, type ReactNode } from "react";
import { gsap, MOTION_OK, motion, useGSAP } from "@/lib/motion";
import type { Competency, Employee, Process } from "@job-planner/shared";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { employeeCode } from "@/lib/format";
import { gapCellClass, LEVELS, levelLabel, levelStyle, skillGap } from "@/lib/competency";
import { cn } from "@/lib/utils";

export type HeatmapMode = "current" | "target" | "gap";

const summaryLabel: Record<HeatmapMode, { row: string; column: string }> = {
  current: { row: "Avg level", column: "Process average" },
  target: { row: "Avg target", column: "Process average" },
  gap: { row: "Total gap", column: "Process total" },
};

/**
 * FR-20 / FR-41: employee × process skill heatmap (custom colour-scaled grid,
 * TECH_STACK.md §3). Reused by the Supervisor matrix and the reports page.
 */
export function SkillHeatmap({
  employees,
  processes,
  competencies,
  mode,
  onCellClick,
  historical = false,
}: {
  employees: Employee[];
  processes: Process[];
  competencies: Competency[];
  mode: HeatmapMode;
  /** A past-date view: levels only. Targets are today's values, so they are not shown next to a historical level. */
  historical?: boolean;
  onCellClick?: (employee: Employee, process: Process, competency: Competency | undefined) => void;
}) {
  const find = (employeeId: number, processId: number) =>
    competencies.find((c) => c.employeeId === employeeId && c.processId === processId);
  const valueOf = (c: Competency) =>
    mode === "current" ? c.currentLevel : mode === "target" ? c.targetLevel : skillGap(c.currentLevel, c.targetLevel);
  const summarise = (list: Competency[]) => {
    if (list.length === 0) return "–";
    const total = list.reduce((sum, c) => sum + valueOf(c), 0);
    return mode === "gap" ? String(total) : (total / list.length).toFixed(1);
  };

  // Rows fade in once, on first load (not on every mode switch or sort).
  const bodyRef = useRef<HTMLTableSectionElement>(null);
  useGSAP(
    () => {
      gsap.matchMedia().add(MOTION_OK, () => {
        gsap.from(bodyRef.current?.children ?? [], {
          autoAlpha: 0,
          y: 6,
          duration: motion.fast,
          ease: motion.ease,
          stagger: 0.025,
          clearProps: "transform,opacity,visibility",
        });
      });
    },
    { scope: bodyRef },
  );

  return (
    <div className="overflow-x-auto">
      <table
        className="w-full table-fixed border-separate border-spacing-1 text-sm"
        style={{ minWidth: 40 + 220 + processes.length * 112 + 100 }}
      >
        <colgroup>
          <col className="w-10" />
          <col className="w-[220px]" />
          {processes.map((p) => (
            <col key={p.processId} />
          ))}
          <col className="w-[100px]" />
        </colgroup>
        <thead>
          <tr>
            <th className="pb-1 text-center text-xs font-semibold text-muted-foreground" title="Row number in the current order">
              #
            </th>
            <th className="px-2 pb-1 text-left text-xs font-semibold text-muted-foreground">Employee</th>
            {processes.map((p) => (
              <th key={p.processId} className="px-1 pb-1 text-center align-bottom text-xs font-semibold text-muted-foreground">
                {p.name}
              </th>
            ))}
            <th className="px-1 pb-1 text-center align-bottom text-xs font-semibold text-muted-foreground">
              {summaryLabel[mode].row}
            </th>
          </tr>
        </thead>
        <tbody ref={bodyRef}>
          {employees.map((e, index) => {
            const own = competencies.filter((c) => c.employeeId === e.employeeId);
            return (
              <tr key={e.employeeId}>
                <td className="text-center text-xs text-muted-foreground tabular-nums">{index + 1}</td>
                <th scope="row" className="px-2 text-left font-normal">
                  <span className="block truncate font-semibold">{e.name}</span>
                  <span className="block text-xs text-muted-foreground tabular-nums">{employeeCode(e.employeeId)}</span>
                </th>
                {processes.map((p) => {
                  const c = find(e.employeeId, p.processId);
                  return (
                    <td key={p.processId} className="p-0">
                      <HeatCell
                        competency={c}
                        mode={mode}
                        historical={historical}
                        label={`${e.name}, ${p.name}`}
                        onClick={onCellClick ? () => onCellClick(e, p, c) : undefined}
                      />
                    </td>
                  );
                })}
                <td className="rounded-md bg-muted/60 text-center font-heading font-bold tabular-nums">{summarise(own)}</td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr>
            <td />
            <th scope="row" className="px-2 pt-1 text-left text-xs font-semibold text-muted-foreground">
              {summaryLabel[mode].column}
            </th>
            {processes.map((p) => (
              <td key={p.processId} className="h-9 rounded-md bg-muted/60 text-center font-heading font-bold tabular-nums">
                {summarise(competencies.filter((c) => c.processId === p.processId && employees.some((e) => e.employeeId === c.employeeId)))}
              </td>
            ))}
            <td />
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

function HeatCell({
  competency: c,
  mode,
  label,
  onClick,
  historical = false,
}: {
  competency: Competency | undefined;
  mode: HeatmapMode;
  historical?: boolean;
  label: string;
  onClick?: () => void;
}) {
  const gap = c ? skillGap(c.currentLevel, c.targetLevel) : 0;

  let main: ReactNode = "–";
  let note: ReactNode = null;
  if (c && mode === "current") {
    main = c.currentLevel;
    if (gap > 0 && !historical) note = `→ ${c.targetLevel}`;
  } else if (c && mode === "target") {
    main = c.targetLevel;
    if (gap > 0) note = `now ${c.currentLevel}`;
  } else if (c && mode === "gap") {
    main = gap === 0 ? "✓" : `+${gap}`;
    note = `${c.currentLevel}→${c.targetLevel}`;
  }

  const level = c ? (mode === "target" ? c.targetLevel : c.currentLevel) : 0;
  const style = c && mode !== "gap" ? levelStyle(level) : undefined;
  const className = cn(
    "relative flex h-14 w-full flex-col items-center justify-center rounded-md leading-none transition",
    !c && "border border-dashed bg-background text-muted-foreground",
    c && mode === "gap" && gapCellClass(gap),
    onClick && "cursor-pointer hover:ring-2 hover:ring-ring/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
  );
  const ariaLabel = c && historical
    ? `${label}: level ${c.currentLevel}`
    : c
    ? `${label}: current ${c.currentLevel}, target ${c.targetLevel}, gap ${gap}`
    : `${label}: not recorded`;
  const content = (
    <>
      <span className="font-heading text-lg font-extrabold tabular-nums">{main}</span>
      {note && <span className="mt-1 text-[11px] font-semibold tabular-nums opacity-85">{note}</span>}
    </>
  );

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        {onClick ? (
          <button type="button" onClick={onClick} aria-label={ariaLabel} className={className} style={style}>
            {content}
          </button>
        ) : (
          <div role="img" aria-label={ariaLabel} className={className} style={style}>
            {content}
          </div>
        )}
      </TooltipTrigger>
      <TooltipContent>
        {c && historical ? (
          <span>
            Level {c.currentLevel} ({levelLabel(c.currentLevel)})
          </span>
        ) : c ? (
          <span>
            Current {c.currentLevel} ({levelLabel(c.currentLevel)}) · Target {c.targetLevel} · Gap {gap}
          </span>
        ) : (
          <span>No competency record yet</span>
        )}
      </TooltipContent>
    </Tooltip>
  );
}

export function HeatmapLegend({ mode, historical = false }: { mode: HeatmapMode; historical?: boolean }) {
  if (mode === "gap") {
    return (
      <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
        <LegendSwatch className={gapCellClass(0)} text="✓" label="On target" />
        <LegendSwatch className={gapCellClass(1)} text="+1" label="1 level short" />
        <LegendSwatch className={gapCellClass(2)} text="+2" label="2 or more short" />
        <span>· small text = current→target</span>
      </div>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
      {LEVELS.map((l) => (
        <span key={l.level} className="flex items-center gap-1.5">
          <span className="grid size-6 place-items-center rounded font-bold" style={levelStyle(l.level)}>
            {l.level}
          </span>
          {l.short}
        </span>
      ))}
      {!historical && <span>· small text = {mode === "current" ? "target" : "current level"} when below target</span>}
    </div>
  );
}

function LegendSwatch({ className, text, label }: { className: string; text: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className={cn("grid size-6 place-items-center rounded font-bold", className)}>{text}</span>
      {label}
    </span>
  );
}
