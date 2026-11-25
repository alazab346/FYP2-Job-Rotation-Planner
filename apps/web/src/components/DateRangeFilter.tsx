import { useState } from "react";
import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DateField } from "@/components/DateField";
import { MonthPicker } from "@/components/MonthPicker";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { describeRange, isSingleDay, presetsFor, resolvePreset, validateRange, type DateRange, type PresetId, type RangeGranularity } from "@/lib/date-range";
import { currentPeriod, todayIso } from "@/lib/period";

const ALL = "all";
const CUSTOM = "custom";
const DAY = "day";

/**
 * Choose a date range (daily records) or month range (monthly aggregates) from presets or custom start and end.
 * Day presets such as "Last 30 days" are only offered for daily data; a month filter is labelled "monthly data".
 * `value === null` means no range (all records, or the report's default window, named by `allLabel`).
 * An invalid custom range is explained and not applied.
 */
export function DateRangeFilter({
  granularity,
  value,
  onChange,
  allLabel,
  maxMonths,
  label = "Date range",
}: {
  granularity: RangeGranularity;
  value: DateRange | null;
  onChange: (range: DateRange | null) => void;
  /** Text for the "no range" choice; leave out to require a range. */
  allLabel?: string;
  maxMonths?: number;
  label?: string;
}) {
  const today = todayIso();
  const presets = presetsFor(granularity);
  const matching = value ? presets.find((p) => sameRange(resolvePreset(p.id, granularity, today), value))?.id : undefined;
  const [custom, setCustom] = useState<false | typeof CUSTOM | typeof DAY>(false);
  const [draft, setDraft] = useState<DateRange>(() => value ?? defaultDraft(granularity));
  const mode =
    custom ||
    (value && !matching ? (granularity === "day" && isSingleDay(value) ? DAY : CUSTOM) : value === null && allLabel ? ALL : (matching ?? CUSTOM));
  const problem = mode === CUSTOM ? validateRange(draft, granularity, maxMonths) : null;

  function choose(next: string) {
    if (next === ALL) {
      setCustom(false);
      onChange(null);
    } else if (next === CUSTOM) {
      setCustom(CUSTOM);
      setDraft(value ?? defaultDraft(granularity));
    } else if (next === DAY) {
      setCustom(DAY);
      const day = value?.from ?? todayIso();
      setDraft({ from: day, to: day });
      onChange({ from: day, to: day });
    } else {
      setCustom(false);
      onChange(resolvePreset(next as PresetId, granularity, today));
    }
  }

  function edit(next: DateRange) {
    setDraft(next);
    if (validateRange(next, granularity, maxMonths) === null) onChange(next);
  }

  return (
    <div className="flex flex-wrap items-start gap-2" role="group" aria-label={label}>
      <Select value={mode} onValueChange={choose}>
        <SelectTrigger className="w-48 bg-card" aria-label={label}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {allLabel && <SelectItem value={ALL}>{allLabel}</SelectItem>}
          {presets.map((p) => (
            <SelectItem key={p.id} value={p.id}>
              {p.label}
            </SelectItem>
          ))}
          {granularity === "day" && <SelectItem value={DAY}>Specific day</SelectItem>}
          <SelectItem value={CUSTOM}>Custom range</SelectItem>
        </SelectContent>
      </Select>

      {mode === DAY && (
        <DateField id={`${label}-day`} value={draft.from} onChange={(day) => edit({ from: day, to: day })} shortcut={false} />
      )}

      {mode === CUSTOM &&
        (granularity === "day" ? (
          <>
            <DateField id={`${label}-from`} value={draft.from} onChange={(from) => edit({ ...draft, from })} shortcut={false} />
            <span className="self-center text-sm text-muted-foreground">to</span>
            <DateField id={`${label}-to`} value={draft.to} onChange={(to) => edit({ ...draft, to })} shortcut={false} />
          </>
        ) : (
          <>
            <MonthPicker value={draft.from} onChange={(from) => edit({ ...draft, from })} label="From month" stepper={false} />
            <span className="self-center text-sm text-muted-foreground">to</span>
            <MonthPicker value={draft.to} onChange={(to) => edit({ ...draft, to })} label="To month" stepper={false} />
          </>
        ))}

      {allLabel && value !== null && (
        <Button type="button" variant="ghost" size="sm" onClick={() => choose(ALL)}>
          <RotateCcw />
          Reset
        </Button>
      )}

      <p className="basis-full text-xs text-muted-foreground" aria-live="polite">
        {problem ? <span className="text-destructive">{problem}</span> : value ? `Showing: ${describeRange(value, granularity)}` : `Showing: ${allLabel ?? ""}`}
      </p>
    </div>
  );
}

const sameRange = (a: DateRange, b: DateRange) => a.from === b.from && a.to === b.to;

function defaultDraft(granularity: RangeGranularity): DateRange {
  return granularity === "day" ? { from: todayIso(), to: todayIso() } : { from: currentPeriod(), to: currentPeriod() };
}
