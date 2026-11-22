import { useState } from "react";
import { toast } from "sonner";
import { CalendarRange, LoaderCircle, Lock, Save } from "lucide-react";
import type { UseQueryResult } from "@tanstack/react-query";
import type { SavedPlanList, SavedPlanSummary } from "@job-planner/shared";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { EngineErrorCard } from "@/components/EngineNotes";
import { notifyError } from "@/components/crud/hooks";
import { useFinalizePlan, useSavedPlan } from "@/api/queries";
import { useCan } from "@/auth/auth-context";
import { formatPeriod } from "@/lib/period";
import { cn } from "@/lib/utils";
import { Stat } from "../preview/PlanPreviewPage";
import { NotSelectedCard, SavedItemsTable } from "./SavedItemsTable";
import { planStatusMeta } from "./planLabels";

const when = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

/** The saved plan for the period: status, counts, items and finalisation. */
export function SavedPlanPanel({
  period,
  plans,
  active,
  onSave,
  canGenerate,
  saving,
}: {
  period: string;
  plans: UseQueryResult<SavedPlanList>;
  active: SavedPlanSummary | null;
  onSave: () => void;
  canGenerate: boolean;
  saving: boolean;
}) {
  const plan = useSavedPlan(active?.monthlyPlanId ?? null);
  const superseded = plans.data?.items.filter((p) => p.status === "superseded").length ?? 0;

  if (plans.isPending || (active && plan.isPending)) return <Skeleton className="h-96 w-full rounded-xl" />;
  if (plans.isError) return <EngineErrorCard message={plans.error.message} />;
  if (!active)
    return (
      <Card>
        <CardContent className="flex flex-col items-center gap-3 py-14 text-center">
          <div className="grid size-12 place-items-center rounded-full bg-accent text-accent-foreground">
            <CalendarRange className="size-6" />
          </div>
          <p className="font-heading text-lg font-bold">No saved plan for {formatPeriod(period)} yet</p>
          <p className="max-w-md text-sm text-muted-foreground">
            Saving runs the planning engine on the current data and stores its recommendations, scores and constraint results as a draft. Nothing
            is approved until you decide on each action.
          </p>
          <Button onClick={onSave} disabled={!canGenerate || saving}>
            {saving ? <LoaderCircle className="animate-spin" /> : <Save />}
            Save as draft plan
          </Button>
          {!canGenerate && <p className="text-xs text-muted-foreground">You can view plans but not save them.</p>}
        </CardContent>
      </Card>
    );
  if (plan.isError) return <EngineErrorCard message={plan.error.message} />;

  const p = plan.data!;
  const meta = planStatusMeta[p.status];
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start gap-3 rounded-lg border bg-card px-4 py-3 text-sm">
        <span className={cn("rounded-md px-2 py-0.5 text-xs font-semibold", meta.className)}>{meta.label}</span>
        <div className="min-w-0 flex-1">
          <p>{meta.note}</p>
          <p className="text-xs text-muted-foreground">
            Generated {when(p.generatedAt)}
            {p.generatedBy ? ` by ${p.generatedBy.name}` : ""} · scoring v{p.scoringConfigId}
            {p.finalizedAt ? ` · finalised ${when(p.finalizedAt)}${p.finalizedBy ? ` by ${p.finalizedBy.name}` : ""}` : ""}
            {superseded ? ` · ${superseded} earlier draft(s) superseded` : ""}
          </p>
        </div>
        <FinalizeButton plan={p} />
      </div>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <Stat label="Recommended" value={p.counts.total} note={`saved ${formatPeriod(period)}`} />
        <Stat label="Approved" value={p.counts.approved} tone="success" />
        <Stat label="Modified" value={p.counts.modified} tone="info" />
        <Stat label="Rejected" value={p.counts.rejected} tone="danger" />
        <Stat
          label="Awaiting decision"
          value={p.counts.pending + p.counts.needs_review}
          note={p.counts.needs_review ? `${p.counts.needs_review} back for review` : undefined}
          tone={p.counts.pending + p.counts.needs_review ? "warning" : undefined}
        />
      </section>

      <SavedItemsTable plan={p} />
      <NotSelectedCard items={p.notSelected} />
    </div>
  );
}

function FinalizeButton({ plan }: { plan: { monthlyPlanId: number; version: number; status: string; counts: { pending: number; needs_review: number } } }) {
  const can = useCan();
  const finalize = useFinalizePlan(plan.monthlyPlanId);
  const [open, setOpen] = useState(false);
  if (plan.status !== "in_review" && plan.status !== "draft") return null;
  const openItems = plan.counts.pending + plan.counts.needs_review;
  const ready = plan.status === "in_review" && openItems === 0;
  const title = !can("planning.decide") ? "You don't have permission to finalise plans" : ready ? undefined : "Decide on every action first";

  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)} disabled={!ready || !can("planning.decide")} title={title}>
        <Lock />
        Finalise plan
      </Button>
      {open && (
        <Dialog open onOpenChange={(o) => !o && setOpen(false)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Finalise this plan?</DialogTitle>
              <DialogDescription>
                The approved and modified actions are re-checked together against the current data first. Once finalised, decisions are locked
                and the plan is ready for execution, which is recorded in a later phase.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button
                disabled={finalize.isPending}
                onClick={() =>
                  finalize.mutate(plan.version, {
                    onSuccess: () => {
                      setOpen(false);
                      toast.success("Plan finalised. Decisions are now locked.");
                    },
                    onError: (e) => {
                      setOpen(false);
                      notifyError(e);
                    },
                  })
                }
              >
                {finalize.isPending && <LoaderCircle className="animate-spin" />}
                Re-check and finalise
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}
