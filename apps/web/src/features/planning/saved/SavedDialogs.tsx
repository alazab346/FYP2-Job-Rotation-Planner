import { useState } from "react";
import { toast } from "sonner";
import { LoaderCircle, TriangleAlert } from "lucide-react";
import type { ActionType, SavedCandidate, SavedPlanItem } from "@job-planner/shared";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useDecideItem, useEmployees, useItemHistory } from "@/api/queries";
import { ApiError } from "@/api/http";
import { cn } from "@/lib/utils";
import { CandidateDetailDialog, ChecksList } from "../preview/CandidateDetailDialog";
import { actionLabel, scoringText, statusMeta } from "../labels";
import { decisionLabel, reviewFailure } from "./planLabels";

/** Same limit as the API (MIN_REASON_LENGTH). */
const MIN_REASON = 10;
const AUTO = "auto";
const when = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

/** NFR-2 evidence stored with the plan, plus the item's current decision when given. */
export function CandidateDialog({ candidate: c, item, onClose }: { candidate: SavedCandidate; item?: SavedPlanItem; onClose: () => void }) {
  const selected = c.selection.status === "selected";
  const revalidation = item?.latestDecision?.revalidation ?? null;
  return (
    <CandidateDetailDialog
      onClose={onClose}
      detail={{
        title: `${c.selection.status === "selected" ? `#${c.selection.selectionOrder} · ` : ""}${c.employeeName} · ${c.processName}`,
        description: `Recommended ${actionLabel[c.actionType]}${c.trainer ? ` with ${c.trainer.name}` : ""} · level ${c.currentLevel} → ${c.targetLevel} at generation · priority rank ${c.priorityRank} · ${scoringText(c.score)}`,
        score: c.score,
        priorityScore: c.priorityScore,
        checks: c.checks,
        outcome: {
          selected,
          heading: selected ? "Recommended by the engine" : `Not recommended (${c.selection.status === "rejected" ? c.selection.stage : ""} stage)`,
          lines: c.explanation,
        },
      }}
    >
      {item && (
        <div className="rounded-lg border px-3 py-2.5 text-sm">
          <p className="font-semibold">
            Current decision:{" "}
            <span className={cn("rounded-md px-1.5 py-0.5 text-xs", statusMeta[item.status].className)}>{statusMeta[item.status].label}</span>
          </p>
          <p className="text-muted-foreground">
            Effective action: {actionLabel[item.effectiveActionType]}
            {item.effectiveTrainer ? ` with ${item.effectiveTrainer.name}` : ""}
            {item.modificationNotes ? ` · “${item.modificationNotes}”` : ""}
          </p>
          {revalidation && (
            <div className="mt-2">
              <p className="mb-1 text-xs font-semibold">Re-check at the latest decision ({revalidation.feasible ? "passed" : "failed"})</p>
              <ChecksList checks={revalidation.checks} />
            </div>
          )}
        </div>
      )}
    </CandidateDetailDialog>
  );
}

/** FR-35, FR-36: modify (re-checked) or reject a saved recommendation, with a reason. */
export function DecisionDialog({
  kind,
  planId,
  item,
  alternative,
  onClose,
}: {
  kind: "modify" | "reject";
  planId: number;
  item: SavedPlanItem;
  /** The engine's candidate for the other action type, stored with the plan. */
  alternative: SavedCandidate | null;
  onClose: () => void;
}) {
  const decide = useDecideItem(planId);
  const employees = useEmployees();
  const c = item.candidate;
  const [actionType, setActionType] = useState<ActionType>(c.actionType === "training" ? "job_rotation" : "training");
  const [trainer, setTrainer] = useState<string>(AUTO);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const trainers = (employees.data ?? []).filter((e) => e.isActive && e.employeeId !== c.employeeId).sort((a, b) => a.name.localeCompare(b.name));

  function submit() {
    if (reason.trim().length < MIN_REASON) {
      setError(`Give a reason of at least ${MIN_REASON} characters.`);
      return;
    }
    const body =
      kind === "reject"
        ? { decision: "reject" as const, reason: reason.trim(), expectedVersion: item.version }
        : {
            decision: "modify" as const,
            reason: reason.trim(),
            actionType,
            ...(actionType === "training" && trainer !== AUTO ? { trainerEmployeeId: Number(trainer) } : {}),
            expectedVersion: item.version,
          };
    decide.mutate(
      { planItemId: item.planItemId, body },
      {
        onSuccess: (r) => {
          if (r.outcome === "returned_for_review") {
            const withdrawn = item.status === "approved" ? " Its earlier approval no longer applies: approve it again or choose another action." : "";
            toast.warning(`#${item.selectionOrder} is back for review. ${reviewFailure(r.item) ?? ""}${withdrawn}`);
          } else {
            toast.success(kind === "reject" ? `#${item.selectionOrder} rejected.` : `#${item.selectionOrder} modified to ${actionLabel[actionType]} after re-checking.`);
          }
          onClose();
        },
        onError: (e) => setError(e instanceof ApiError && e.status === 409 ? `${e.message}` : e instanceof Error ? e.message : "Something went wrong."),
      },
    );
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader className="pr-8">
          <DialogTitle>{kind === "reject" ? "Reject recommendation" : "Modify recommendation"}</DialogTitle>
          <DialogDescription>
            #{item.selectionOrder} · {c.employeeName} · {c.processName} · recommended {actionLabel[c.actionType]}
            {c.trainer ? ` with ${c.trainer.name}` : ""}.
            {kind === "modify" &&
              " The original recommendation is kept. The modified action is re-checked against every active hard constraint and the other accepted actions before it can proceed."}
          </DialogDescription>
        </DialogHeader>

        {kind === "modify" && (
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="modify-action">Action</Label>
              <Select value={actionType} onValueChange={(v) => setActionType(v as ActionType)}>
                <SelectTrigger id="modify-action" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(["training", "job_rotation"] as const).map((t) => (
                    <SelectItem key={t} value={t}>
                      {actionLabel[t]}
                      {t === c.actionType ? " (recommended)" : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {actionType === "training" && (
              <div className="space-y-1.5">
                <Label htmlFor="modify-trainer">Trainer</Label>
                <Select value={trainer} onValueChange={setTrainer}>
                  <SelectTrigger id="modify-trainer" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={AUTO}>Let the planner choose</SelectItem>
                    {trainers.map((e) => (
                      <SelectItem key={e.employeeId} value={String(e.employeeId)}>
                        {e.name}
                        {e.employeeId === c.trainer?.employeeId ? " (recommended)" : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>
        )}

        {kind === "modify" && alternative && !alternative.feasible && actionType === alternative.actionType && (
          <div role="note" className="flex gap-2 rounded-md bg-warning-soft px-3 py-2 text-sm text-warning">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" />
            <span>
              When this plan was generated, {actionLabel[alternative.actionType]} was not possible for {c.employeeName} in {c.processName}:{" "}
              {alternative.selection.status === "rejected" ? alternative.selection.reasons[0] : ""} The re-check will most likely fail again.
              {item.status === "approved" && " If it fails, the current approval is withdrawn and the action returns to review."}
            </span>
          </div>
        )}

        <div className="space-y-1.5">
          <Label htmlFor="decision-reason">{kind === "reject" ? "Reason for rejecting" : "Reason for the modification"}</Label>
          <Textarea
            id="decision-reason"
            rows={3}
            value={reason}
            maxLength={1000}
            onChange={(e) => {
              setReason(e.target.value);
              setError(null);
            }}
            aria-invalid={!!error}
            placeholder={kind === "reject" ? "Why this action should not go ahead" : "What changes and why"}
          />
          {error && (
            <p role="alert" className="flex gap-1 text-xs text-destructive">
              <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
              {error}
            </p>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button variant={kind === "reject" ? "destructive" : "default"} onClick={submit} disabled={decide.isPending}>
            {decide.isPending && <LoaderCircle className="animate-spin" />}
            {kind === "reject" ? "Reject" : "Re-check and save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** FR-38: every decision recorded for the item, oldest first. */
export function HistoryDialog({ planId, item, onClose }: { planId: number; item: SavedPlanItem; onClose: () => void }) {
  const history = useItemHistory(planId, item.planItemId);
  const c = item.candidate;
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="grid-rows-[auto_minmax(0,1fr)] overflow-hidden sm:max-w-xl">
        <DialogHeader className="pr-8">
          <DialogTitle>Decision history</DialogTitle>
          <DialogDescription>
            #{item.selectionOrder} · {c.employeeName} · {c.processName}. Decisions are never overwritten; each one is kept with who made it and
            when.
          </DialogDescription>
        </DialogHeader>
        <div className="-mx-4 min-h-0 overflow-y-auto overscroll-contain px-4 pb-1" tabIndex={0} role="region" aria-label="Decision history">
          {history.isPending ? (
            <Skeleton className="h-24 w-full" />
          ) : history.isError ? (
            <p className="text-sm text-destructive">{history.error.message}</p>
          ) : history.data!.length === 0 ? (
            <p className="text-sm text-muted-foreground">No decision recorded yet. The action is awaiting the Supervisor.</p>
          ) : (
            <ol className="space-y-3">
              {history.data!.map((d) => (
                <li key={d.decisionId} className="rounded-lg border px-3 py-2 text-sm">
                  <p className="font-semibold">
                    {decisionLabel[d.decision]}
                    {d.decision === "modified" || d.decision === "returned_for_review"
                      ? d.actionType
                        ? ` · ${actionLabel[d.actionType]}${d.trainer ? ` with ${d.trainer.name}` : ""}`
                        : ""
                      : ""}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {when(d.decidedAt)}
                    {d.decidedBy ? ` · ${d.decidedBy.name}` : ""}
                  </p>
                  {d.justification && <p className="mt-1">“{d.justification}”</p>}
                  {d.revalidation && !d.revalidation.feasible && (
                    <ul className="mt-1 list-disc pl-5 text-xs text-warning">
                      {d.revalidation.reasons.map((r, i) => (
                        <li key={i}>{r}</li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
            </ol>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
