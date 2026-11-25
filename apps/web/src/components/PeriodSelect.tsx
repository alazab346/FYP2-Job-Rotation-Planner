import { MonthPicker } from "@/components/MonthPicker";
import { useSavedPlanPeriods } from "@/api/queries";

/**
 * Choose a planning period (month and year): any month is selectable, and months that already have a saved plan are
 * highlighted. `markPlans={false}` skips the highlighting where saved plans are not relevant.
 */
export function PeriodSelect({ value, onChange, markPlans = true }: { value: string; onChange: (period: string) => void; markPlans?: boolean }) {
  const saved = useSavedPlanPeriods(undefined, markPlans);
  return <MonthPicker value={value} onChange={onChange} marked={saved} />;
}
