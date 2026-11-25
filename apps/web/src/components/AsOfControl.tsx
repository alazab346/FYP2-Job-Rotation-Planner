import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DateField } from "@/components/DateField";
import { Label } from "@/components/ui/label";
import { MIN_AS_OF } from "@/lib/competency-snapshot";
import { dateProblem, todayIso } from "@/lib/period";

/**
 * "As of date" for a competency view: empty means the current levels. A valid date (2000-01-01 up to the business date)
 * is applied at once; an invalid one is explained and not applied. The caller states what the historical view can and
 * cannot show.
 */
export function AsOfControl({ value, onChange, id = "as-of" }: { value: string | null; onChange: (asOf: string | null) => void; id?: string }) {
  const max = todayIso();
  return (
    <div className="flex flex-wrap items-start gap-2" role="group" aria-label="Historical view">
      <div className="space-y-1">
        <Label htmlFor={id} className="text-xs text-muted-foreground">
          View as of date (empty = current levels)
        </Label>
        <DateField
          id={id}
          value={value ?? ""}
          min={MIN_AS_OF}
          max={max}
          shortcut={false}
          onChange={(v) => {
            if (v === "") onChange(null);
            else if (dateProblem(v, { min: MIN_AS_OF, max }) === null) onChange(v);
          }}
        />
      </div>
      {value !== null && (
        <Button type="button" variant="ghost" size="sm" className="mt-5" onClick={() => onChange(null)}>
          <RotateCcw />
          Back to current levels
        </Button>
      )}
    </div>
  );
}
