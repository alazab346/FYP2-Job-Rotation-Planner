import { useState } from "react";
import { FlaskConical, LoaderCircle, RefreshCw } from "lucide-react";
import type { CandidateResult } from "@job-planner/planner-engine";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { EngineErrorCard, EngineWarnings } from "@/components/EngineNotes";
import { PageHeader } from "@/components/PageHeader";
import { PeriodSelect } from "@/components/PeriodSelect";
import { SyntheticDataNotice } from "@/components/SyntheticDataNotice";
import { usePlanPreview } from "@/api/queries";
import { defaultPlanningPeriod } from "@/lib/period";
import { cn } from "@/lib/utils";
import { PreviewDetailDialog } from "./PreviewDetailDialog";
import { RecommendedTable, RejectedCard } from "./PreviewTables";

/** FR-29 to FR-33 (read-only): the planning engine's recommendations for one month. Nothing is saved. */
export function PlanPreviewPage() {
  const [period, setPeriod] = useState(defaultPlanningPeriod);
  const preview = usePlanPreview(period);
  const [detail, setDetail] = useState<CandidateResult | null>(null);
  const data = preview.data;

  return (
    <>
      <PageHeader
        kicker="SUPERVISOR · RECOMMENDATION PLANNING"
        title="Monthly planning"
        description="Ranked, constraint-checked training and job-rotation recommendations from the planning engine: skill gap → priority score → hard constraints H1–H7 → greedy selection."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <PeriodSelect value={period} onChange={setPeriod} />
            <Button variant="outline" onClick={() => preview.refetch()} disabled={preview.isFetching}>
              {preview.isFetching ? <LoaderCircle className="animate-spin" /> : <RefreshCw />}
              Recalculate
            </Button>
          </div>
        }
      />
      <SyntheticDataNotice />

      <div className="mb-6 flex items-start gap-3 rounded-lg border border-l-4 border-l-warning bg-card px-4 py-3 text-sm">
        <FlaskConical className="mt-0.5 size-5 shrink-0 text-warning" />
        <p>
          <span className="font-semibold">Preview only. </span>
          <span className="text-muted-foreground">
            Nothing is saved. Supervisor approval, modification and execution come in a later phase. Weights, thresholds and
            constraint parameters are provisional placeholders pending HICOM validation.
          </span>
        </p>
      </div>

      {preview.isPending ? (
        <Skeleton className="h-96 w-full rounded-xl" />
      ) : preview.isError ? (
        <EngineErrorCard message={preview.error.message} />
      ) : (
        <div className="space-y-6">
          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Stat
              label="Recommended"
              value={data!.summary.selected}
              note={data!.summary.actionLimit ? `Monthly limit ${data!.summary.actionLimit}${data!.summary.limitReached ? " · reached" : ""}` : "No monthly limit active"}
              tone="success"
            />
            <Stat label="Candidates" value={data!.summary.candidates} note={`${data!.summary.plannableGaps} plannable gaps × 2 action types`} />
            <Stat label="Feasible" value={data!.summary.feasible} note="passed H1–H6 before selection" />
            <Stat
              label="Not selected"
              value={data!.summary.rejectedAtFeasibility + data!.summary.rejectedAtSelection}
              note={`${data!.summary.rejectedAtFeasibility} infeasible · ${data!.summary.rejectedAtSelection} at selection`}
              tone="warning"
            />
          </section>
          <p className="text-xs text-muted-foreground">
            Scoring v{data!.config.scoringConfigId} (effective {data!.config.effectiveDate}, {data!.config.normalizationMethod === "min_max" ? "min–max" : "scale maximum"}) ·
            weights gap {data!.config.weights.skillGap.toFixed(2)} · backup risk {data!.config.weights.backupRisk.toFixed(2)} · criticality{" "}
            {data!.config.weights.criticality.toFixed(2)} · need {data!.config.weights.operationalNeed.toFixed(2)} · qualified backup level{" "}
            {data!.config.rules.qualifiedThreshold}+ · trainer capacity{" "}
            {data!.config.rules.trainer.maxLearnersPerTrainer === null
              ? "unlimited"
              : `${data!.config.rules.trainer.maxLearnersPerTrainer} learner${data!.config.rules.trainer.maxLearnersPerTrainer === 1 ? "" : "s"} per trainer per month (provisional)`}
          </p>
          <EngineWarnings warnings={data!.warnings} />
          <RecommendedTable items={data!.recommendations} onDetail={setDetail} />
          <RejectedCard items={data!.rejected} onDetail={setDetail} />
        </div>
      )}

      {detail && <PreviewDetailDialog candidate={detail} onClose={() => setDetail(null)} />}
    </>
  );
}

function Stat({ label, value, note, tone }: { label: string; value: number; note?: string; tone?: "success" | "warning" }) {
  return (
    <Card size="sm">
      <CardContent>
        <p className="text-sm text-muted-foreground">{label}</p>
        <p className={cn("font-heading text-2xl font-extrabold tabular-nums", tone === "success" && "text-success", tone === "warning" && "text-warning")}>
          {value}
        </p>
        {note && <p className="truncate text-xs text-muted-foreground">{note}</p>}
      </CardContent>
    </Card>
  );
}
