import { BrandLockup } from "@/components/layout/BrandLockup";
import { formatPeriod } from "@/lib/period";
import { REPORT_DISCLAIMER, reportDateFacts, type ReportDates } from "./report-dates";

export function ReportHeader({ dates, preparedBy, sections }: { dates: ReportDates; preparedBy: string; sections: string[] }) {
  const facts = reportDateFacts(dates);
  return (
    <div>
      <header className="mb-5 flex items-start justify-between gap-6 border-b-2 border-primary pb-4">
        <div>
          <p className="text-[10px] font-bold tracking-[0.16em] text-accent-foreground">WORKFORCE DEVELOPMENT REPORT</p>
          <h1 className="mt-1 text-[22px] leading-tight font-extrabold">Job Rotation &amp; Multi-Skill Development Planner</h1>
          <p className="mt-1 text-[13px] text-muted-foreground">
            Planning period: <strong className="text-foreground">{formatPeriod(dates.period)}</strong> · Pilot production area
          </p>
        </div>
        <BrandLockup tone="dark" />
      </header>
      <dl className="mb-2 grid grid-cols-3 gap-3 text-[11px]">
        {facts.map((f) => (
          <Meta key={f.label} {...f} />
        ))}
      </dl>
      <dl className="mb-4 grid grid-cols-[1fr_2fr] gap-3 text-[11px]">
        <Meta label="Prepared by" value={preparedBy} />
        <Meta label="Sections" value={sections.length ? sections.join(", ") : "None selected"} />
      </dl>
      <p className="rounded border border-warning/40 bg-warning-soft px-3 py-2 text-[11px] text-warning">{REPORT_DISCLAIMER}</p>
      {dates.demonstrationMode && (
        <p className="mt-2 text-[10px] text-muted-foreground">
          Demonstration mode: month defaults and “as of” dates follow the simulated business date. Audit records and sign-in sessions use the actual time.
        </p>
      )}
    </div>
  );
}

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded border px-3 py-2">
      <dt className="text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">{label}</dt>
      <dd className="mt-0.5 font-medium">{value}</dd>
    </div>
  );
}
