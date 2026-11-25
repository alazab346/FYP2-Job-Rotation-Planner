// Which date of an execution item a date filter looks at. The choice is explicit and shown to the user: the dates have
// different meanings and are never silently mixed (except the named "latest activity" option).
import type { ExecutionItem } from "@job-planner/shared";

export type DateBasis = "latest" | "planned" | "started" | "completed" | "reassessed";

export const DATE_BASES: { id: DateBasis; label: string; description: string }[] = [
  { id: "latest", label: "Latest activity", description: "the completed date, else the started date, else the planned date" },
  { id: "planned", label: "Planned date", description: "the planned (scheduled) date" },
  { id: "started", label: "Start date", description: "the date the action was started" },
  { id: "completed", label: "Completion date", description: "the date the action was completed" },
  { id: "reassessed", label: "Reassessment date", description: "the date of the follow-up assessment" },
];

export const isDateBasis = (value: string | null): value is DateBasis => DATE_BASES.some((b) => b.id === value);

/** The date of an item on the chosen basis, or null when that step has no date yet. */
export function executionDate(item: ExecutionItem, basis: DateBasis): string | null {
  const r = item.execution;
  switch (basis) {
    case "planned":
      return r?.scheduledDate ?? null;
    case "started":
      return r?.startedDate ?? null;
    case "completed":
      return r?.completedDate ?? null;
    case "reassessed":
      return item.reassessment?.assessedDate ?? null;
    case "latest":
      return r?.completedDate ?? r?.startedDate ?? r?.scheduledDate ?? null;
  }
}
