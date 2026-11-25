import { useRef, useState, type KeyboardEvent } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { MAX_PERIOD, MIN_PERIOD, clampPeriod, currentPeriod, formatPeriod, isValidPeriod, joinPeriod, shiftPeriod, splitPeriod } from "@/lib/period";
import { cn } from "@/lib/utils";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MIN_YEAR = splitPeriod(MIN_PERIOD).year;
const MAX_YEAR = splitPeriod(MAX_PERIOD).year;

/**
 * Month and year picker for "YYYY-MM" periods. Any month from January 2000 to December 2100 can be chosen: step by
 * month with the arrows, jump to a year by typing it or with the year arrows, or return to the current business month
 * (today, or the demonstration date). `marked` months are highlighted (for example months that have a saved plan).
 * Choosing a month never picks a different one: pages show an empty state when the month has no data.
 */
export function MonthPicker({
  value,
  onChange,
  marked = [],
  markedLabel = "has a saved plan",
  label = "Planning month",
  stepper = true,
  className,
}: {
  value: string;
  onChange: (period: string) => void;
  marked?: string[];
  markedLabel?: string;
  label?: string;
  /** Show previous and next month buttons beside the picker. */
  stepper?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [year, setYear] = useState(() => splitPeriod(value).year);
  const [yearText, setYearText] = useState(String(year));
  const grid = useRef<HTMLDivElement>(null);
  const now = currentPeriod();
  const markedSet = new Set(marked);

  const showYear = (y: number) => {
    const next = Math.min(MAX_YEAR, Math.max(MIN_YEAR, y));
    setYear(next);
    setYearText(String(next));
  };
  const commitYearText = () => {
    const y = Number(yearText);
    if (Number.isInteger(y) && y >= MIN_YEAR && y <= MAX_YEAR) showYear(y);
    else setYearText(String(year));
  };
  const choose = (period: string) => {
    if (!isValidPeriod(period)) return;
    onChange(period);
    setOpen(false);
  };
  const step = (n: number) => onChange(clampPeriod(shiftPeriod(value, n)));

  function onGridKey(event: KeyboardEvent<HTMLDivElement>) {
    const delta = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -3, ArrowDown: 3 }[event.key];
    if (delta === undefined) return;
    const buttons = [...(grid.current?.querySelectorAll<HTMLButtonElement>("button") ?? [])];
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const next = buttons[index + delta];
    if (index < 0 || !next) return;
    event.preventDefault();
    next.focus();
  }

  return (
    <div className={cn("inline-flex items-center gap-1", className)}>
      {stepper && (
        <Button variant="outline" size="icon" aria-label="Previous month" title="Previous month" disabled={value <= MIN_PERIOD} onClick={() => step(-1)}>
          <ChevronLeft />
        </Button>
      )}
      <Popover
        open={open}
        onOpenChange={(o) => {
          if (o) showYear(splitPeriod(value).year);
          setOpen(o);
        }}
      >
        <PopoverTrigger asChild>
          <Button variant="outline" className="min-w-44 justify-start bg-card" aria-label={`${label}: ${formatPeriod(value)}. Change month or year`}>
            <CalendarDays className="text-accent-foreground" />
            {formatPeriod(value)}
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" aria-label={`Choose ${label.toLowerCase()}`}>
          <div className="mb-3 flex items-center gap-1">
            <Button variant="ghost" size="icon-sm" aria-label="Previous year" disabled={year <= MIN_YEAR} onClick={() => showYear(year - 1)}>
              <ChevronLeft />
            </Button>
            <Input
              aria-label="Year"
              inputMode="numeric"
              className="h-8 text-center font-semibold tabular-nums"
              value={yearText}
              maxLength={4}
              onChange={(e) => setYearText(e.target.value.replace(/\D/g, ""))}
              onBlur={commitYearText}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  commitYearText();
                }
              }}
            />
            <Button variant="ghost" size="icon-sm" aria-label="Next year" disabled={year >= MAX_YEAR} onClick={() => showYear(year + 1)}>
              <ChevronRight />
            </Button>
          </div>
          <div ref={grid} className="grid grid-cols-3 gap-1.5" role="group" aria-label={`Months of ${year}`} onKeyDown={onGridKey}>
            {MONTHS.map((name, i) => {
              const period = joinPeriod(year, i + 1);
              const selected = period === value;
              return (
                <Button
                  key={period}
                  variant={selected ? "default" : "outline"}
                  size="sm"
                  className="relative h-9"
                  aria-pressed={selected}
                  aria-current={period === now ? "date" : undefined}
                  aria-label={`${formatPeriod(period)}${markedSet.has(period) ? `, ${markedLabel}` : ""}${period === now ? ", current month" : ""}`}
                  onClick={() => choose(period)}
                >
                  {name}
                  {markedSet.has(period) && <span aria-hidden className={cn("absolute top-1 right-1.5 size-1.5 rounded-full", selected ? "bg-primary-foreground" : "bg-primary")} />}
                </Button>
              );
            })}
          </div>
          <div className="mt-3 space-y-2">
            <Button variant="outline" size="sm" className="w-full" onClick={() => choose(now)}>
              Current month ({formatPeriod(now)})
            </Button>
            {marked.length > 0 && (
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-primary" /> Marked months: {markedLabel}
              </p>
            )}
          </div>
        </PopoverContent>
      </Popover>
      {stepper && (
        <Button variant="outline" size="icon" aria-label="Next month" title="Next month" disabled={value >= MAX_PERIOD} onClick={() => step(1)}>
          <ChevronRight />
        </Button>
      )}
    </div>
  );
}
