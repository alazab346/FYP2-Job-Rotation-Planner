import { Link, useSearchParams } from "react-router";
import { CalendarRange, ChartLine, Grid3x3, Printer, ShieldAlert, Target } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/components/PageHeader";
import { SyntheticDataNotice } from "@/components/SyntheticDataNotice";
import { BackupRiskTab } from "@/features/gaps/BackupRiskTab";
import { TrainingGapsTab } from "@/features/gaps/TrainingGapsTab";
import { HeatmapReport } from "./HeatmapReport";
import { ProgressTab } from "./ProgressTab";
import { RecommendationsReport } from "./RecommendationsReport";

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
  const [params, setParams] = useSearchParams();
  const requested = params.get("report");
  const report: Report = reports.some((r) => r.value === requested) ? (requested as Report) : "progress";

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
            <TabsTrigger key={r.value} value={r.value} className="gap-2" title={r.fr}>
              <r.icon />
              {r.label}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="progress">
          <ProgressTab />
        </TabsContent>
        <TabsContent value="heatmap">
          <HeatmapReport />
        </TabsContent>
        <TabsContent value="gaps">
          <TrainingGapsTab />
        </TabsContent>
        <TabsContent value="risk">
          <BackupRiskTab />
        </TabsContent>
        <TabsContent value="recommendations">
          <RecommendationsReport />
        </TabsContent>
      </Tabs>
    </>
  );
}
