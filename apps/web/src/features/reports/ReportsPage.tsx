import { Link, useSearchParams } from "react-router";
import { CalendarRange, ChartLine, Grid3x3, Printer, ShieldAlert, Target } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/components/PageHeader";
import { PermissionRequiredCard } from "@/components/EngineNotes";
import { SyntheticDataNotice } from "@/components/SyntheticDataNotice";
import { useCan } from "@/auth/auth-context";
import { BackupRiskTab } from "@/features/gaps/BackupRiskTab";
import { TrainingGapsTab } from "@/features/gaps/TrainingGapsTab";
import { HeatmapReport } from "./HeatmapReport";
import { ProgressTab } from "./ProgressTab";
import { RecommendationsReport } from "./RecommendationsReport";
import { REPORT_TAB_PERMISSIONS } from "./report-permissions";

// The five required outputs (FYP1 §3.2, FR-41 to FR-45).
const reports = [
  { value: "progress", label: "Progress dashboard", fr: "FR-45", icon: ChartLine },
  { value: "heatmap", label: "Skill heatmap", fr: "FR-41", icon: Grid3x3 },
  { value: "gaps", label: "Training gaps", fr: "FR-42", icon: Target },
  { value: "risk", label: "Backup risk", fr: "FR-43", icon: ShieldAlert },
  { value: "recommendations", label: "Monthly recommendations", fr: "FR-44", icon: CalendarRange },
] as const;
type Report = (typeof reports)[number]["value"];

export function ReportsPage() {
  const can = useCan();
  const [params, setParams] = useSearchParams();
  const requested = params.get("report");

  function tabAllowed(value: Report): boolean {
    const perm = REPORT_TAB_PERMISSIONS[value];
    return !perm || can(perm);
  }

  // Fall back to "progress" when the requested tab is not in the list or not permitted.
  const report: Report =
    reports.some((r) => r.value === requested) && tabAllowed(requested as Report)
      ? (requested as Report)
      : "progress";

  return (
    <>
      <PageHeader
        kicker="REPORTING"
        title="Progress & reports"
        description="The five required outputs of the planner. Every figure is calculated from the current data and history."
        actions={
          <Button asChild variant="outline">
            <Link to="/reports/print">
              <Printer />
              Printable report
            </Link>
          </Button>
        }
      />
      <SyntheticDataNotice />
      <Tabs value={report} onValueChange={(value) => setParams({ report: value }, { replace: true })}>
        <TabsList className="mb-4 h-auto flex-wrap print:hidden">
          {reports.map((r) => (
            <TabsTrigger key={r.value} value={r.value} className="gap-2" title={r.fr} disabled={!tabAllowed(r.value)}>
              <r.icon />
              {r.label}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="progress">
          <ProgressTab />
        </TabsContent>
        <TabsContent value="heatmap">
          {can("competency.view") ? <HeatmapReport /> : <PermissionRequiredCard permission="competency.view" />}
        </TabsContent>
        <TabsContent value="gaps">
          {can("gaps.view") ? <TrainingGapsTab /> : <PermissionRequiredCard permission="gaps.view" />}
        </TabsContent>
        <TabsContent value="risk">
          {can("gaps.view") ? <BackupRiskTab /> : <PermissionRequiredCard permission="gaps.view" />}
        </TabsContent>
        <TabsContent value="recommendations">
          {can("planning.view") ? <RecommendationsReport /> : <PermissionRequiredCard permission="planning.view" />}
        </TabsContent>
      </Tabs>
    </>
  );
}
