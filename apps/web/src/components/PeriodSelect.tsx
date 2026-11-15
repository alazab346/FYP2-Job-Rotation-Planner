import { CalendarDays } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatPeriod, upcomingPeriods } from "@/lib/period";

/** Choose a planning period (month). */
export function PeriodSelect({ value, onChange }: { value: string; onChange: (period: string) => void }) {
  const periods = upcomingPeriods(4);
  if (!periods.includes(value)) periods.unshift(value);

  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className="w-52 bg-card" aria-label="Planning period">
        <CalendarDays className="text-accent-foreground" />
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {periods.map((period) => (
          <SelectItem key={period} value={period}>
            {formatPeriod(period)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
