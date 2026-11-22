import { useState } from "react";
import { FlaskConical, LoaderCircle, RefreshCw } from "lucide-react";
import type { CandidateResult } from "@job-planner/planner-engine";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { EngineErrorCard, EngineWarnings } from "@/components/EngineNotes";
import { usePlanPreview } from "@/api/queries";
import { cn } from "@/lib/utils";
import { PreviewDetailDialog } from "./PreviewDetailDialog";
import { RecommendedTable, RejectedCard } from "./PreviewTables";

/** FR-29 to FR-33 (read-only): the planning engine's recommendations for one month, calculated live. Nothing is saved. */
export function PreviewPanel({ period }: { period: string }) {
  const preview = usePlanPreview(period);
  const [detail, setDetail] = useState<CandidateResult | null>(null);
  const data = preview.data;

  return (
    <>
      <div className="mb-6 flex flex-wrap items-start gap-3 rounded-lg border border-l-4 border-l-warning bg-card px-4 py-3 text-sm">
        <FlaskConical className="mt-0.5 size-5 shrink-0 text-warning" />
        <p className="min-w-0 flex-1">
          <span className="font-semibold">Live preview, not saved. </span>
          <span className="text-muted-foreground">
            Recalculated from the current data every time. Save it as a draft plan to review and decide on the actions. Weights,
            thresholds and constraint parameters are provisional placeholders pending HICOM validation.
          </span>
        </p>
        <Button variant="outline" size="sm" onClick={() => preview.refetch()} disabled={preview.isFetching}>
          {preview.isFetching ? <LoaderCircle className="animate-spin" /> : <RefreshCw />}
          Recalculate
        </Button>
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

export function Stat({ label, value, note, tone }: { label: string; value: number; note?: string; tone?: "success" | "warning" | "danger" | "info" }) {
  return (
    <Card size="sm">
      <CardContent>
        <p className="text-sm text-muted-foreground">{label}</p>
        <p
          className={cn(
            "font-heading text-2xl font-extrabold tabular-nums",
            tone === "success" && "text-success",
            tone === "warning" && "text-warning",
            tone === "danger" && "text-danger",
            tone === "info" && "text-info",
          )}
        >
          {value}
        </p>
        {note && <p className="truncate text-xs text-muted-foreground">{note}</p>}
      </CardContent>
    </Card>
  );
}
