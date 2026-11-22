import { useState } from "react";
import { toast } from "sonner";
import { CalendarRange, FlaskConical, LoaderCircle, RefreshCw, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/PageHeader";
import { PeriodSelect } from "@/components/PeriodSelect";
import { SyntheticDataNotice } from "@/components/SyntheticDataNotice";
import { notifyError } from "@/components/crud/hooks";
import { authMode } from "@/api/auth";
import { useCan } from "@/auth/auth-context";
import { useGeneratePlan, usePlan } from "@/api/queries";
import { defaultPlanningPeriod, formatPeriod } from "@/lib/period";
import { cn } from "@/lib/utils";
import { ExcludedCard } from "./ExcludedCard";
import { RecommendationsTable } from "./RecommendationsTable";
import { PlanWorkflowPage } from "./PlanWorkflowPage";

/**
 * API mode: live engine preview plus the saved plan and Supervisor decisions (PostgreSQL).
 * Mock mode: the in-browser demo of the generate → decide workflow.
 */
export function PlanningPage() {
  return authMode === "api" ? <PlanWorkflowPage /> : <MockPlanningPage />;
}

/** FR-29, FR-31 to FR-38, FR-44: generate, review and decide the monthly plan (mock mode). */
function MockPlanningPage() {
  const [period, setPeriod] = useState(defaultPlanningPeriod);
  const plan = usePlan(period);
  const generate = useGeneratePlan(period);
  const canGenerate = useCan()("planning.generate");

  const items = plan.data?.items ?? [];
  const hasDecisions = items.some((i) => i.status !== "pending");
  const count = (s: string) => items.filter((i) => i.status === s).length;

  function onGenerate() {
    generate.mutate(undefined, {
      onSuccess: (p) => toast.success(`Plan for ${formatPeriod(period)}: ${p.items.length} recommended actions.`),
      onError: notifyError,
    });
  }

  const generateButton = (
    <Button onClick={onGenerate} disabled={!canGenerate || generate.isPending || hasDecisions} title={!canGenerate ? "You don't have permission to generate plans" : hasDecisions ? "Plans with decisions can't be regenerated" : undefined}>
      {generate.isPending ? <LoaderCircle className="animate-spin" /> : plan.data ? <RefreshCw /> : <Sparkles />}
      {plan.data ? "Regenerate" : "Generate plan"}
    </Button>
  );

  return (
    <>
      <PageHeader
        kicker="SUPERVISOR · RECOMMENDATION PLANNING"
        title="Monthly planning"
        description="Ranked, constraint-checked training and job-rotation recommendations. Approve, modify or reject each one; the original recommendation is always kept for traceability."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <PeriodSelect value={period} onChange={setPeriod} />
            {generateButton}
          </div>
        }
      />
      <SyntheticDataNotice />

      <div className="mb-6 flex items-start gap-3 rounded-lg border border-l-4 border-l-warning bg-card px-4 py-3 text-sm">
        <FlaskConical className="mt-0.5 size-5 shrink-0 text-warning" />
        <p>
          <span className="font-semibold">Provisional ranking. </span>
          <span className="text-muted-foreground">
            Scores come from a mock planner that follows the FYP1 method (weighted score → hard constraints → greedy
            selection). It will be replaced by the tested planning engine; the screens stay the same.
          </span>
        </p>
      </div>

      {plan.isPending ? (
        <Skeleton className="h-96 w-full rounded-xl" />
      ) : !plan.data ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-14 text-center">
            <div className="grid size-12 place-items-center rounded-full bg-accent text-accent-foreground">
              <CalendarRange className="size-6" />
            </div>
            <p className="font-heading text-lg font-bold">No plan for {formatPeriod(period)} yet</p>
            <p className="max-w-md text-sm text-muted-foreground">
              Generating scores every open skill gap with the current scoring configuration, removes actions that fail an
              active hard constraint, then selects the highest-priority feasible actions up to the monthly capacity.
            </p>
            {generateButton}
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-6">
          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
            <Stat label="Recommended" value={items.length} note={`Monthly limit ${plan.data.capacity || "∞"}`} />
            <Stat label="Approved" value={count("approved")} tone="success" />
            <Stat label="Modified" value={count("modified")} tone="info" />
            <Stat label="Rejected" value={count("rejected")} tone="danger" />
            <Stat
              label="Awaiting decision"
              value={count("pending") + count("needs_review")}
              note={count("needs_review") ? `${count("needs_review")} need review` : `Generated ${plan.data.plan.generatedDate}`}
              tone={count("pending") + count("needs_review") ? "warning" : undefined}
            />
          </section>
          <RecommendationsTable period={period} items={items} />
          <ExcludedCard excluded={plan.data.excluded} />
        </div>
      )}
    </>
  );
}

function Stat({ label, value, note, tone }: { label: string; value: number; note?: string; tone?: "success" | "info" | "danger" | "warning" }) {
  return (
    <Card size="sm">
      <CardContent>
        <p className="text-sm text-muted-foreground">{label}</p>
        <p
          className={cn(
            "font-heading text-2xl font-extrabold tabular-nums",
            tone === "success" && "text-success",
            tone === "info" && "text-info",
            tone === "danger" && "text-danger",
            tone === "warning" && "text-warning",
          )}
        >
          {value}
        </p>
        {note && <p className="truncate text-xs text-muted-foreground">{note}</p>}
      </CardContent>
    </Card>
  );
}
