import { Info } from "lucide-react";

/** ENGINEERING_RULES.md rule 11: never present generated data as real HICOM information. */
export function SyntheticDataNotice() {
  return (
    <div className="mb-6 flex flex-wrap items-center gap-3 rounded-lg border border-l-4 border-l-info bg-card px-4 py-3">
      <Info className="size-5 shrink-0 text-info" />
      <div className="min-w-0 flex-1 text-sm">
        <span className="font-semibold">Demonstration workspace. </span>
        <span className="text-muted-foreground">
          All employee names, metrics and competency records are synthetic sample data for the academic pilot.
        </span>
      </div>
      <span className="rounded bg-info-soft px-2 py-0.5 text-[11px] font-bold tracking-wider text-info">SYNTHETIC DATA</span>
    </div>
  );
}
