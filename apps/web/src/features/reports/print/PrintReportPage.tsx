import { useMemo, useState } from "react";
import { Link } from "react-router";
import { ArrowLeft, LoaderCircle, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { PeriodSelect } from "@/components/PeriodSelect";
import { useAuth } from "@/auth/auth-context";
import { authMode } from "@/api/auth";
import { ApiError } from "@/api/http";
import { useCompetencies, useEmployees, useOverview, usePlanningSettings, useProcesses, useProgress, useReportCoverage, useReportPlan } from "@/api/queries";
import { useCan } from "@/auth/auth-context";
import { clampPeriod, shiftPeriod, todayIso } from "@/lib/period";
import { usePeriodParam } from "@/lib/period-param";
import { ReportHeader } from "./ReportHeader";
import { A4Page, MeasureLayer, PiecesOnPage } from "./pagination";
import {
  buildBackupRisk,
  buildExecution,
  buildHeatmap,
  buildProgress,
  buildRecommendations,
  buildSummary,
  buildTrainingGaps,
  latestSnapshot,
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
  { key: "execution", label: "Execution & reassessment (FR-39, FR-40)" },
] as const;
type SectionKey = (typeof SECTIONS)[number]["key"];

/** Printable A4 report: choose a month and the sections, preview the pages, then print or save as PDF. */
export function PrintReportPage() {
  const { user } = useAuth();
  const [period, setPeriod] = usePeriodParam();
  const [selected, setSelected] = useState<Set<SectionKey>>(() => new Set(SECTIONS.map((s) => s.key)));

  const employees = useEmployees();
  const processes = useProcesses();
  const plan = useReportPlan(period);
  // Month-end trend up to the selected planning month (six months); later assessments appear in the latest snapshot instead.
  const progress = useProgress({ from: clampPeriod(shiftPeriod(period, -5)), to: period });
  const settings = usePlanningSettings();
  const generatedAt = useMemo(() => new Date(), []);
  // Execution figures come from the live dashboard API (counts only); not available in mock mode or without dashboard.view.
  const can = useCan();
  const showExecution = authMode === "api" && can("dashboard.view");
  const canViewCompetency = can("competency.view");
  const canViewGaps = can("gaps.view");
  const overview = useOverview(period, showExecution);
  // Competency and coverage are fetched only when the role has the matching permission; sections that need them show an
  // "unavailable" note otherwise so the rest of the report still renders.
  const competencies = useCompetencies(canViewCompetency);
  const coverage = useReportCoverage(period, canViewGaps);
  const failed =
    (canViewGaps ? coverage.error : null) ??
    plan.error ??
    progress.error ??
    (canViewCompetency ? competencies.error : null) ??
    employees.error ??
    processes.error;
  const loading =
    employees.isPending ||
    processes.isPending ||
    (canViewCompetency && competencies.isPending) ||
    (canViewGaps && coverage.isPending) ||
    plan.isPending ||
    progress.isPending ||
    (showExecution && overview.isPending);

  // Section specs in report order; rebuilt only when data or the selection changes.
  const specs = useMemo<SectionSpec[]>(() => {
    if (loading || failed) return [];
    const activeEmployees = (employees.data ?? []).filter((e) => e.isActive).sort((a, b) => a.name.localeCompare(b.name));
    const activeProcesses = (processes.data ?? []).filter((p) => p.isActive).sort((a, b) => a.name.localeCompare(b.name));
    const asOf = todayIso();
    const latest = latestSnapshot(activeEmployees, activeProcesses, canViewCompetency ? (competencies.data ?? []) : [], asOf);
    const all: Record<SectionKey, () => SectionSpec> = {
      summary: () =>
        canViewGaps
          ? buildSummary({ progress: progress.data!, coverage: coverage.data!, plan: plan.data ?? null, period, latest })
          : { key: "summary", title: "Executive summary", subtitle: "Coverage data requires the gaps.view permission." },
      progress: () => buildProgress({ progress: progress.data!, period }),
      heatmap: () =>
        canViewCompetency
          ? buildHeatmap({ asOf, employees: activeEmployees, processes: activeProcesses, competencies: competencies.data ?? [] })
          : { key: "heatmap", title: "Skill heatmap", subtitle: "Competency levels require the competency.view permission." },
      gaps: () =>
        canViewCompetency && canViewGaps
          ? buildTrainingGaps({ asOf, employees: activeEmployees, processes: activeProcesses, competencies: competencies.data ?? [], coverage: coverage.data! })
          : { key: "gaps", title: "Training gaps", subtitle: "Competency and coverage data require competency.view and gaps.view permissions." },
      risk: () =>
        canViewGaps
          ? buildBackupRisk({ coverage: coverage.data!, period })
          : { key: "risk", title: "Process backup risk", subtitle: "Backup risk requires the gaps.view permission." },
      recommendations: () => buildRecommendations({ plan: plan.data ?? null, period }),
      execution: () =>
        showExecution && overview.data
          ? buildExecution({ overview: overview.data, period })
          : { key: "execution", title: "Execution and reassessment", subtitle: "Execution figures are not available for this account or in demonstration mode." },
    };
    return SECTIONS.filter((s) => selected.has(s.key)).map((s) => all[s.key]());
  }, [loading, failed, employees.data, processes.data, competencies.data, coverage.data, plan.data, progress.data, overview.data, showExecution, canViewCompetency, canViewGaps, period, selected]);

  const chosenLabels = SECTIONS.filter((s) => selected.has(s.key)).map((s) => s.label.replace(/ \(FR-\d+\)/, ""));
  const dates = { period, businessDate: settings.data?.businessDate ?? todayIso(), demonstrationMode: settings.data?.demonstrationMode ?? false, generatedAt };
  const header = <ReportHeader dates={dates} preparedBy={user ? `${user.displayName} (${user.role})` : "—"} sections={chosenLabels} />;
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
            <PeriodSelect value={period} onChange={setPeriod} />
            <Button onClick={() => window.print()} disabled={!pages || specs.length === 0}>
              <Printer />
              Print / Save as PDF
            </Button>
          </div>
        </div>
        <fieldset className="mx-auto flex max-w-[210mm] flex-wrap gap-x-5 gap-y-2 px-4 pb-3">
          <legend className="sr-only">Sections to include</legend>
          {SECTIONS.map((s) => {
            const unavailable =
              (s.key === "summary" && !canViewGaps) ||
              (s.key === "heatmap" && !canViewCompetency) ||
              (s.key === "gaps" && (!canViewCompetency || !canViewGaps)) ||
              (s.key === "risk" && !canViewGaps) ||
              (s.key === "execution" && !showExecution);
            return (
              <div key={s.key} className="flex items-center gap-2">
                <Checkbox id={`sec-${s.key}`} checked={selected.has(s.key)} onCheckedChange={(c) => toggle(s.key, c === true)} />
                <Label htmlFor={`sec-${s.key}`} className="font-normal">
                  {s.label}
                  {unavailable && <span className="ml-1 text-xs text-muted-foreground">(unavailable)</span>}
                </Label>
              </div>
            );
          })}
        </fieldset>
      </div>

      <div className="py-8 text-[12px] leading-snug text-foreground print:py-0">
        {failed ? (
          <p role="alert" className="py-24 text-center text-destructive">
            The report could not be prepared: {failed.message}
            {failed instanceof ApiError && failed.status === 403 && (
              <span className="mt-2 block text-muted-foreground">
                One or more data sources required by this report were refused. Check your role permissions with your Administrator.
              </span>
            )}
          </p>
        ) : loading || !pages ? (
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

      {!loading && !failed && <MeasureLayer layerRef={layerRef} specs={specs} header={header} />}
    </div>
  );
}
