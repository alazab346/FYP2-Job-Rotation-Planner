// The selected month of a page, kept in the URL as ?period=YYYY-MM so a refresh, a bookmark or a shared link opens the
// same month. Other query parameters (tab, report, ...) are preserved. A missing parameter uses the fallback; an invalid
// one is rejected, never silently turned into another month without telling the user.
import { useCallback, useEffect } from "react";
import { useSearchParams } from "react-router";
import { toast } from "sonner";
import { parseAsOf } from "./competency-snapshot";
import { rangeFromParams, type DateRange, type RangeGranularity } from "./date-range";
import { defaultPlanningPeriod, formatPeriod, isValidPeriod, todayIso } from "./period";

/** The month a "?period=" value stands for, or null (and the rejected text) when it is missing or invalid. */
export function parsePeriodParam(raw: string | null): { period: string | null; rejected: string | null } {
  if (raw === null || raw === "") return { period: null, rejected: null };
  return isValidPeriod(raw) ? { period: raw, rejected: null } : { period: null, rejected: raw };
}

export function usePeriodParam(fallback: string = defaultPlanningPeriod()): [string, (period: string) => void] {
  const [params, setParams] = useSearchParams();
  const { period: fromUrl, rejected } = parsePeriodParam(params.get("period"));
  const period = fromUrl ?? fallback;

  useEffect(() => {
    if (rejected !== null) toast.error(`"${rejected.slice(0, 20)}" is not a valid month (use YYYY-MM, 2000 to 2100). Showing ${formatPeriod(fallback)}.`);
  }, [rejected, fallback]);

  const setPeriod = useCallback(
    (next: string) => {
      if (!isValidPeriod(next)) return;
      setParams(
        (previous) => {
          const copy = new URLSearchParams(previous);
          copy.set("period", next);
          return copy;
        },
        { replace: true },
      );
    },
    [setParams],
  );
  return [period, setPeriod];
}

/** A date or month range kept in the URL as ?from=&to=; null when absent or invalid (the page then uses its default). */
export function useRangeParams(granularity: RangeGranularity): [DateRange | null, (range: DateRange | null) => void] {
  const [params, setParams] = useSearchParams();
  const range = rangeFromParams(params.get("from"), params.get("to"), granularity);
  const setRange = useCallback(
    (next: DateRange | null) =>
      setParams(
        (previous) => {
          const copy = new URLSearchParams(previous);
          if (next) {
            copy.set("from", next.from);
            copy.set("to", next.to);
          } else {
            copy.delete("from");
            copy.delete("to");
          }
          return copy;
        },
        { replace: true },
      ),
    [setParams],
  );
  return [range, setRange];
}

/** The "as of" date of a competency view, kept in the URL as ?asOf=YYYY-MM-DD; null means the current levels. */
export function useAsOfParam(): [string | null, (asOf: string | null) => void] {
  const [params, setParams] = useSearchParams();
  const { asOf, rejected } = parseAsOf(params.get("asOf"), todayIso());
  useEffect(() => {
    if (rejected !== null) toast.error(`"${rejected.slice(0, 20)}" is not a valid as-of date (a real date from 2000-01-01 up to the business date). Showing the current levels.`);
  }, [rejected]);
  const setAsOf = useCallback(
    (next: string | null) =>
      setParams(
        (previous) => {
          const copy = new URLSearchParams(previous);
          if (next) copy.set("asOf", next);
          else copy.delete("asOf");
          return copy;
        },
        { replace: true },
      ),
    [setParams],
  );
  return [asOf, setAsOf];
}
