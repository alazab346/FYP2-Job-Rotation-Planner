import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { dateProblem, realTodayIso, todayIso } from "@/lib/period";
import { cn } from "@/lib/utils";

/**
 * A single calendar date ("YYYY-MM-DD"), with the browser's date picker, optional `min` and `max`, and a shortcut to
 * the business date (today, or the demonstration date). Validation messages come from `dateProblem`, and the server
 * checks the same limits again.
 */
export function DateField({
  id,
  value,
  onChange,
  min,
  max,
  shortcut = true,
  className,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  min?: string;
  max?: string;
  /** Show the "Today" / "Business date" button when that date is allowed. */
  shortcut?: boolean;
  className?: string;
}) {
  const business = todayIso();
  const allowed = (!min || business >= min) && (!max || business <= max);
  const problem = dateProblem(value, { min, max });
  return (
    <div className={cn("space-y-1", className)}>
      <div className="flex items-center gap-2">
        <Input id={id} type="date" min={min} max={max} value={value} onChange={(e) => onChange(e.target.value)} aria-invalid={!!problem && value !== ""} aria-describedby={problem ? `${id}-problem` : undefined} />
        {shortcut && allowed && (
          <Button type="button" variant="outline" size="sm" onClick={() => onChange(business)} title={business === realTodayIso() ? "Use today's date" : "Use the demonstration business date"}>
            {business === realTodayIso() ? "Today" : "Business date"}
          </Button>
        )}
      </div>
      {problem && value !== "" && (
        <p id={`${id}-problem`} role="alert" className="text-xs text-destructive">
          {problem}
        </p>
      )}
    </div>
  );
}
