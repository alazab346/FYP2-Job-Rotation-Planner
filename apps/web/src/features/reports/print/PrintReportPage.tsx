import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { ArrowLeft, LoaderCircle, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { PeriodSelect } from "@/components/PeriodSelect";
import { BrandLockup } from "@/components/layout/BrandLockup";
import { useAuth } from "@/auth/auth-context";
import { useCompetencies, useCoverage, useEmployees, usePlan, useProcesses, useProgress } from "@/api/queries";
import { defaultPlanningPeriod, formatPeriod, todayIso } from "@/lib/period";
import { A4Page, MeasureLayer, PiecesOnPage } from "./pagination";
import {
  buildBackupRisk,
  buildHeatmap,
  buildProgress,
  buildRecommendations,
  buildSummary,
  buildTrainingGaps,
  type SectionSpec,
} from "./sections";
import { usePagination } from "./usePagination";
import "./print.css";

const SECTIONS = [
  { key: "summary", label: "Executive summary" },
  { key: "progress", label: "Progress over time (FR-45)" },
  { key: "heatmap", label: "Skill heatmap (FR-41)" },
  { key: "gaps", label: "Training gaps (FR-42)" },
  { key: "risk", label: "Process backup risk (FR-43)" },
  { key: "recommendations", label: "Monthly recommendations (FR-44)" },
] as const;
type SectionKey = (typeof SECTIONS)[number]["key"];

/** Printable A4 report: choose a month and the sections, preview the pages, then print or save as PDF. */
export function PrintReportPage() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const period = params.get("period") ?? defaultPlanningPeriod();
  const [selected, setSelected] = useState<Set<SectionKey>>(() => new Set(SECTIONS.map((s) => s.key)));

  const employees = useEmployees();
  const processes = useProcesses();
  const competencies = useCompetencies();
  const coverage = useCoverage(period);
  const plan = usePlan(period);
  const progress = useProgress();
  const loading =
    employees.isPending || processes.isPending || competencies.isPending || coverage.isPending || plan.isPending || progress.isPending;

  // Section specs in report order; rebuilt only when data or the selection changes.
  const specs = useMemo<SectionSpec[]>(() => {
    if (loading) return [];
    const activeEmployees = (employees.data ?? []).filter((e) => e.isActive).sort((a, b) => a.name.localeCompare(b.name));
    const activeProcesses = (processes.data ?? []).filter((p) => p.isActive).sort((a, b) => a.name.localeCompare(b.name));
    const all: Record<SectionKey, () => SectionSpec> = {
      summary: () => buildSummary({ progress: progress.data!, coverage: coverage.data!, plan: plan.data ?? null, period }),
      progress: () => buildProgress({ progress: progress.data! }),
      heatmap: () => buildHeatmap({ employees: activeEmployees, processes: activeProcesses, competencies: competencies.data ?? [] }),
      gaps: () =>
        buildTrainingGaps({ employees: activeEmployees, processes: activeProcesses, competencies: competencies.data ?? [], coverage: coverage.data! }),
      risk: () => buildBackupRisk({ coverage: coverage.data!, period }),
      recommendations: () => buildRecommendations({ plan: plan.data ?? null, period }),
    };
    return SECTIONS.filter((s) => selected.has(s.key)).map((s) => all[s.key]());
  }, [loading, employees.data, processes.data, competencies.data, coverage.data, plan.data, progress.data, period, selected]);

  const chosenLabels = SECTIONS.filter((s) => selected.has(s.key)).map((s) => s.label.replace(/ \(FR-\d+\)/, ""));
  const header = <ReportHeader period={period} preparedBy={user ? `${user.displayName} (${user.role})` : "—"} sections={chosenLabels} />;
  const { layerRef, pages } = usePagination(specs);

  function toggle(key: SectionKey, on: boolean) {
    setSelected((current) => {
      const next = new Set(current);
      if (on) next.add(key);
      else next.delete(key);
      return next;
    });
  }

  return (
    <div className="report-screen min-h-svh bg-muted/70 print:bg-white">
      {/* Controls: screen only */}
      <div className="sticky top-0 z-10 border-b bg-background/95 backdrop-blur print:hidden">
        <div className="mx-auto flex max-w-[210mm] flex-wrap items-center gap-3 px-4 py-3">
          <Button asChild variant="ghost" size="sm">
            <Link to="/reports">
              <ArrowLeft />
              Back to reports
            </Link>
          </Button>
          <span className="text-sm text-muted-foreground">{pages ? `${pages.length} page${pages.length === 1 ? "" : "s"} · A4` : "Laying out pages…"}</span>
          <div className="ml-auto flex items-center gap-2">
            <PeriodSelect value={period} onChange={(p) => setParams({ period: p }, { replace: true })} />
            <Button onClick={() => window.print()} disabled={!pages || specs.length === 0}>
              <Printer />
              Print / Save as PDF
            </Button>
          </div>
        </div>
        <fieldset className="mx-auto flex max-w-[210mm] flex-wrap gap-x-5 gap-y-2 px-4 pb-3">
          <legend className="sr-only">Sections to include</legend>
          {SECTIONS.map((s) => (
            <div key={s.key} className="flex items-center gap-2">
              <Checkbox id={`sec-${s.key}`} checked={selected.has(s.key)} onCheckedChange={(c) => toggle(s.key, c === true)} />
              <Label htmlFor={`sec-${s.key}`} className="font-normal">
                {s.label}
              </Label>
            </div>
          ))}
        </fieldset>
      </div>

      <div className="py-8 text-[12px] leading-snug text-foreground print:py-0">
        {loading || !pages ? (
          <div className="flex items-center justify-center gap-2 py-24 text-muted-foreground">
            <LoaderCircle className="size-4 animate-spin" />
            Preparing report…
          </div>
        ) : specs.length === 0 ? (
          <A4Page index={0} total={1}>
            {header}
            <p className="py-20 text-center text-muted-foreground">Select at least one section above.</p>
          </A4Page>
        ) : (
          pages.map((pieces, i) => (
            <A4Page key={i} index={i} total={pages.length}>
              {i === 0 && header}
              <PiecesOnPage pieces={pieces} leadingGap={i === 0} />
            </A4Page>
          ))
        )}
      </div>

      {!loading && <MeasureLayer layerRef={layerRef} specs={specs} header={header} />}
    </div>
  );
}

function ReportHeader({ period, preparedBy, sections }: { period: string; preparedBy: string; sections: string[] }) {
  return (
    <div>
      <header className="mb-5 flex items-start justify-between gap-6 border-b-2 border-primary pb-4">
        <div>
          <p className="text-[10px] font-bold tracking-[0.16em] text-accent-foreground">WORKFORCE DEVELOPMENT REPORT</p>
          <h1 className="mt-1 text-[22px] leading-tight font-extrabold">Job Rotation &amp; Multi-Skill Development Planner</h1>
          <p className="mt-1 text-[13px] text-muted-foreground">
            Planning period: <strong className="text-foreground">{formatPeriod(period)}</strong> · Pilot production area
          </p>
        </div>
        <BrandLockup tone="dark" />
      </header>
      <dl className="mb-4 grid grid-cols-3 gap-3 text-[11px]">
        <Meta label="Generated" value={todayIso()} />
        <Meta label="Prepared by" value={preparedBy} />
        <Meta label="Sections" value={sections.length ? sections.join(", ") : "None selected"} />
      </dl>
      <p className="rounded border border-warning/40 bg-warning-soft px-3 py-2 text-[11px] text-warning">
        Synthetic demonstration data for the academic pilot. Not HICOM Engineering information. Recommendations come from a
        provisional planner until the tested planning engine is in place.
      </p>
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
