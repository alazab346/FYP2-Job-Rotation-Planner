import { cn } from "@/lib/utils";
import { GrowBar } from "@/components/motion/Motion";

export function CoverageRow({
  process,
  coverage,
  qualified,
  required,
}: {
  process: string;
  coverage: number;
  qualified: number;
  required: number;
}) {
  const risk = coverage < 70;
  return (
    <div className="space-y-2">
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold">{process}</p>
          <p className="text-xs text-muted-foreground">
            {qualified} of {required} qualified operators
          </p>
        </div>
        <span className={cn("text-sm font-bold", risk ? "text-danger" : "text-success")}>{coverage}%</span>
      </div>
      <GrowBar
        ratio={coverage / 100}
        className="h-2"
        fillClassName={risk ? "bg-danger" : "bg-success"}
        role="progressbar"
        aria-label={`${process} coverage`}
        aria-valuenow={coverage}
        aria-valuemin={0}
        aria-valuemax={100}
      />
    </div>
  );
}
