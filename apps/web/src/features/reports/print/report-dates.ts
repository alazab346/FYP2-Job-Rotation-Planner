import { formatPeriod } from "@/lib/period";

/** Data and rule disclaimer shown on page 1 (the planner itself is the tested, deterministic rule-based engine). */
export const REPORT_DISCLAIMER =
  "Synthetic demonstration data for the academic pilot. Not HICOM Engineering information. Recommendations come from the deterministic, explainable rule-based planning engine, applied to provisional business rules that HICOM Engineering has not yet confirmed.";

/** The real generation time, shown to the minute in the viewer's locale-independent form: "2026-11-24 17:50". */
export function formatGeneratedAt(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

export interface ReportDates {
  period: string;
  /** Business reference date used for defaults and limits (the real date in normal operation). */
  businessDate: string;
  /** True when a demonstration reference date is active. */
  demonstrationMode: boolean;
  /** Real time the report was generated (never the demonstration date). */
  generatedAt: Date;
}

/** The labelled date facts of the report header. */
export function reportDateFacts({ period, businessDate, demonstrationMode, generatedAt }: ReportDates): { label: string; value: string }[] {
  return [
    { label: "Selected planning period", value: formatPeriod(period) },
    ...(demonstrationMode ? [{ label: "Simulated business reference date", value: `${businessDate} (demonstration mode)` }] : []),
    { label: "Report generated (actual time)", value: formatGeneratedAt(generatedAt) },
  ];
}
