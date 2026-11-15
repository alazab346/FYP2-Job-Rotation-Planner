import { useState } from "react";
import { toast } from "sonner";
import { CircleCheck, CircleMinus, CircleX, LoaderCircle, TriangleAlert } from "lucide-react";
import type { ActionType } from "@job-planner/shared";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { notifyError } from "@/components/crud/hooks";
import { useDecide } from "@/api/queries";
import type { FactorScore, PlanItemView } from "@/api/mock/planning";
import { useAuth } from "@/auth/auth-context";
import { cn } from "@/lib/utils";
import { actionLabel, constraintLabel, statusMeta } from "./labels";

const factorRows: { key: "gap" | "backupRisk" | "criticality" | "need"; label: string; unit: string }[] = [
  { key: "gap", label: "Skill gap", unit: "levels" },
  { key: "backupRisk", label: "Backup risk", unit: "operators short" },
  { key: "criticality", label: "Process criticality", unit: "/5" },
  { key: "need", label: "Operational need", unit: "/5" },
];

/** NFR-2: why this action was recommended: score breakdown and constraint results. */
export function ItemDetailDialog({ item, onClose }: { item: PlanItemView; onClose: () => void }) {
  const c = item.candidate;
  const b = c.breakdown;
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            #{item.rank} · {c.employeeName} · {c.processName}
          </DialogTitle>
          <DialogDescription>
            {actionLabel[c.actionType]} recommended
            {c.trainerName ? ` with ${c.trainerName}` : ""} · level {c.currentLevel} → {c.targetLevel} · scoring v{b.configId} (
            {b.normalizationMethod === "min_max" ? "min–max" : "scale maximum"})
          </DialogDescription>
        </DialogHeader>

        <div>
          <p className="mb-2 text-sm font-semibold">Priority score breakdown</p>
          <table className="w-full text-sm">
            <thead className="text-xs text-muted-foreground">
              <tr className="border-b">
                <th className="py-1.5 text-left font-medium">Factor</th>
                <th className="py-1.5 text-right font-medium">Raw</th>
                <th className="py-1.5 text-right font-medium">Normalised</th>
                <th className="py-1.5 text-right font-medium">× Weight</th>
                <th className="py-1.5 text-right font-medium">= Points</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {factorRows.map((f) => {
                const v: FactorScore = b[f.key];
                return (
                  <tr key={f.key} className="border-b border-dashed">
                    <td className="py-1.5">{f.label}</td>
                    <td className="py-1.5 text-right text-muted-foreground">
                      {v.raw} <span className="text-xs">{f.unit}</span>
                    </td>
                    <td className="py-1.5 text-right">{v.normalised.toFixed(3)}</td>
                    <td className="py-1.5 text-right">{v.weight.toFixed(2)}</td>
                    <td className="py-1.5 text-right font-semibold">{v.contribution.toFixed(3)}</td>
                  </tr>
                );
              })}
              <tr>
                <td className="pt-2 font-semibold" colSpan={4}>
                  Priority score
                </td>
                <td className="pt-2 text-right font-heading text-base font-extrabold">{c.priorityScore.toFixed(3)}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div>
          <p className="mb-2 text-sm font-semibold">Hard-constraint checks (at generation)</p>
          <ul className="space-y-1.5">
            {c.checks.map((check) => (
              <li key={check.constraintType} className="flex items-start gap-2 text-sm">
                {check.result === "pass" ? (
                  <CircleCheck className="mt-0.5 size-4 shrink-0 text-success" />
                ) : check.result === "fail" ? (
                  <CircleX className="mt-0.5 size-4 shrink-0 text-danger" />
                ) : (
                  <CircleMinus className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                )}
                <span>
                  <span className="font-medium">{constraintLabel[check.constraintType] ?? check.constraintType}</span>
                  <span className="text-muted-foreground"> · {check.detail}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-lg bg-muted px-3 py-2.5 text-sm">
          <p>
            <span className="font-semibold">Decision: </span>
            <span className={cn("rounded-full px-2 py-0.5 text-xs font-semibold", statusMeta[item.status].className)}>
              {statusMeta[item.status].label}
            </span>
            {item.decision && (
              <span className="text-muted-foreground">
                {" "}
                by {item.decision.decidedByName} on {item.decision.decisionDate}
              </span>
            )}
          </p>
          {item.effectiveActionType !== c.actionType && (
            <p className="mt-1">
              Effective action: <strong>{actionLabel[item.effectiveActionType]}</strong> (original recommendation{" "}
              {actionLabel[c.actionType]} is kept unchanged).
            </p>
          )}
          {item.decision?.notes && <p className="mt-1 text-muted-foreground">“{item.decision.notes}”</p>}
          {item.review && (
            <p className="mt-1 text-warning">
              Requested change to {actionLabel[item.review.actionType]} failed: {item.review.failed.join(", ")}.
            </p>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** FR-35 to FR-38: modify (with re-check) or reject a recommended action. */
export function DecisionDialog({
  kind,
  item,
  period,
  onClose,
}: {
  kind: "modify" | "reject";
  item: PlanItemView;
  period: string;
  onClose: () => void;
}) {
  const { user } = useAuth();
  const decide = useDecide(period);
  const c = item.candidate;
  const other: ActionType = item.effectiveActionType === "training" ? "job_rotation" : "training";
  const [actionType, setActionType] = useState<ActionType>(item.review?.actionType ?? other);
  const [notes, setNotes] = useState(item.review?.notes ?? (kind === "reject" ? item.decision?.notes ?? "" : ""));
  const [error, setError] = useState<string | null>(null);
  const [failed, setFailed] = useState<string[]>(item.review?.failed ?? []);

  function submit() {
    if (!user) return;
    if (!notes.trim()) {
      setError(kind === "reject" ? "Give a reason for rejecting." : "Explain the modification.");
      return;
    }
    decide.mutate(
      {
        input: { planItemId: item.planItemId, outcome: kind === "reject" ? "rejected" : "modified", notes, actionType },
        userId: user.userId,
      },
      {
        onSuccess: (result) => {
          if (result.status === "needs_review") {
            setFailed(result.failed);
            toast.warning("The modified action failed a hard constraint and is back for review.");
            return;
          }
          toast.success(kind === "reject" ? "Recommendation rejected." : `Modified to ${actionLabel[actionType]}.`);
          onClose();
        },
        onError: notifyError,
      },
    );
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{kind === "reject" ? "Reject recommendation" : "Modify recommendation"}</DialogTitle>
          <DialogDescription>
            #{item.rank} · {c.employeeName} · {c.processName} · recommended {actionLabel[c.actionType]}.
            {kind === "modify" && " The original recommendation is kept; the modified action is re-checked against every active hard constraint before it can proceed."}
          </DialogDescription>
        </DialogHeader>

        {kind === "modify" && (
          <div className="space-y-1.5">
            <Label htmlFor="modify-action">Modified action</Label>
            <Select value={actionType} onValueChange={(v) => setActionType(v as ActionType)}>
              <SelectTrigger id="modify-action" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(["training", "job_rotation"] as const).map((t) => (
                  <SelectItem key={t} value={t}>
                    {actionLabel[t]}
                    {t === c.actionType ? " (original)" : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}

        <div className="space-y-1.5">
          <Label htmlFor="decision-notes">{kind === "reject" ? "Reason" : "Modification notes"}</Label>
          <Textarea
            id="decision-notes"
            rows={3}
            value={notes}
            onChange={(e) => {
              setNotes(e.target.value);
              setError(null);
            }}
            aria-invalid={!!error}
            placeholder={kind === "reject" ? "Why this action should not go ahead" : "What changed and why"}
          />
          {error && <p className="text-xs text-destructive">{error}</p>}
        </div>

        {failed.length > 0 && (
          <div role="alert" className="flex gap-2 rounded-md bg-warning-soft px-3 py-2 text-sm text-warning">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" />
            <span>
              Re-check failed: {failed.join(", ")}. The item stays under review; choose another action or reject it.
            </span>
          </div>
        )}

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
