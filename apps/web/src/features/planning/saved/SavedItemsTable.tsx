import { useState } from "react";
import { toast } from "sonner";
import { Check, ChevronDown, Eye, History, LoaderCircle, Pencil, TriangleAlert, X } from "lucide-react";
import type { SavedCandidate, SavedPlanDetail, SavedPlanItem } from "@job-planner/shared";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { LevelChip } from "@/components/competency/LevelChip";
import { EmptyRow } from "@/components/crud/kit";
import { notifyError } from "@/components/crud/hooks";
import { useDecideItem } from "@/api/queries";
import { useCan } from "@/auth/auth-context";
import { employeeCode } from "@/lib/format";
import { cn } from "@/lib/utils";
import { actionLabel, statusMeta } from "../labels";
import { CandidateDialog, DecisionDialog, HistoryDialog } from "./SavedDialogs";
import { reviewFailure } from "./planLabels";

type Open = { kind: "modify" | "reject" | "history" | "detail"; item: SavedPlanItem } | { kind: "candidate"; candidate: SavedCandidate } | null;

/** FR-35 to FR-38: the saved recommendations with their current decision and the Supervisor's actions. */
export function SavedItemsTable({ plan }: { plan: SavedPlanDetail }) {
  const can = useCan();
  const decide = useDecideItem(plan.monthlyPlanId);
  const [open, setOpen] = useState<Open>(null);
  const editable = (plan.status === "draft" || plan.status === "in_review") && can("planning.decide");
  const busy = (item: SavedPlanItem) => decide.isPending && decide.variables?.planItemId === item.planItemId;

  function approve(item: SavedPlanItem) {
    decide.mutate(
      { planItemId: item.planItemId, body: { decision: "approve", expectedVersion: item.version } },
      {
        onSuccess: (r) =>
          r.outcome === "approved"
            ? toast.success(`Approved #${item.selectionOrder} after re-checking the hard constraints.`)
            : toast.warning(`#${item.selectionOrder} is back for review. ${reviewFailure(r.item) ?? ""}`),
        onError: notifyError,
      },
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg font-bold">Recommended actions</CardTitle>
        <CardDescription>
          The original recommendation is always kept. Approving or modifying re-checks the action against the current data and the other accepted
          actions; if it no longer passes, it comes back for review with the reason.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Table className="min-w-[1040px] table-fixed">
          <TableHeader>
            <TableRow>
              <TableHead className="w-16">Order</TableHead>
              <TableHead className="w-[17%]">Employee</TableHead>
              <TableHead className="w-[14%]">Process</TableHead>
              <TableHead className="w-[17%]">Effective action</TableHead>
              <TableHead className="w-[9%]">Level</TableHead>
              <TableHead className="w-[8%]">Priority</TableHead>
              <TableHead className="w-[17%]">Status</TableHead>
              <TableHead className="w-48 text-right" aria-label="Actions" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {plan.items.length === 0 ? (
              <EmptyRow columns={8} message="The engine selected no action for this month." />
            ) : (
              plan.items.map((item) => {
                const c = item.candidate;
                const changed = item.effectiveActionType !== c.actionType || (item.effectiveTrainer?.employeeId ?? null) !== (c.trainer?.employeeId ?? null);
                const meta = statusMeta[item.status];
                const failure = reviewFailure(item);
                return (
                  <TableRow key={item.planItemId}>
                    <TableCell>
                      <span className="grid size-7 place-items-center rounded-md bg-primary font-heading text-xs font-bold text-primary-foreground tabular-nums">
                        {item.selectionOrder}
                      </span>
                    </TableCell>
                    <TableCell>
                      <span className="block truncate font-semibold">{c.employeeName}</span>
                      <span className="text-xs text-muted-foreground tabular-nums">{employeeCode(c.employeeId)}</span>
                    </TableCell>
                    <TableCell className="truncate">{c.processName}</TableCell>
                    <TableCell className="whitespace-normal">
                      <span className="block font-medium">{actionLabel[item.effectiveActionType]}</span>
                      {item.effectiveTrainer && <span className="block truncate text-xs text-muted-foreground">with {item.effectiveTrainer.name}</span>}
                      {changed && (
                        <span className="block text-xs text-info">
                          Recommended: {actionLabel[c.actionType]}
                          {c.trainer ? ` with ${c.trainer.name}` : ""}
                        </span>
                      )}
                    </TableCell>
                    <TableCell>
                      <span className="flex items-center gap-1">
                        <LevelChip level={c.currentLevel} />
                        <span className="text-muted-foreground">→</span>
                        <LevelChip level={c.targetLevel} />
                      </span>
                    </TableCell>
                    <TableCell className="text-xs font-semibold tabular-nums">{c.priorityScore.toFixed(3)}</TableCell>
                    <TableCell className="whitespace-normal">
                      <span className={cn("inline-block rounded-md px-2 py-0.5 text-xs font-semibold", meta.className)}>{meta.label}</span>
                      {failure && (
                        <span className="mt-1 flex gap-1 text-xs text-warning">
                          <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
                          {failure}
                        </span>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="flex justify-end gap-0.5">
                        {editable && (
                          <>
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              aria-label={`Approve #${item.selectionOrder}`}
                              title="Approve (re-checks the hard constraints)"
                              disabled={item.status === "approved" || busy(item)}
                              onClick={() => approve(item)}
                            >
                              {busy(item) ? <LoaderCircle className="animate-spin" /> : <Check className="text-success" />}
                            </Button>
                            <Button variant="ghost" size="icon-sm" aria-label={`Modify #${item.selectionOrder}`} title="Modify" onClick={() => setOpen({ kind: "modify", item })}>
                              <Pencil />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              aria-label={`Reject #${item.selectionOrder}`}
                              title="Reject"
                              disabled={item.status === "rejected"}
                              onClick={() => setOpen({ kind: "reject", item })}
                            >
                              <X className="text-danger" />
                            </Button>
                          </>
                        )}
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Decision history #${item.selectionOrder}`}
                          title={`Decision history (${item.decisionCount})`}
                          onClick={() => setOpen({ kind: "history", item })}
                        >
                          <History />
                        </Button>
                        <Button variant="ghost" size="icon-sm" aria-label={`Why: ${c.employeeName}, ${c.processName}`} title="Why recommended" onClick={() => setOpen({ kind: "detail", item })}>
                          <Eye />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </CardContent>

      {open && (open.kind === "modify" || open.kind === "reject") && (
        <DecisionDialog
          kind={open.kind}
          planId={plan.monthlyPlanId}
          item={open.item}
          alternative={plan.notSelected.find((n) => n.employeeId === open.item.candidate.employeeId && n.processId === open.item.candidate.processId && n.actionType !== open.item.candidate.actionType) ?? null}
          onClose={() => setOpen(null)}
        />
      )}
      {open?.kind === "history" && <HistoryDialog planId={plan.monthlyPlanId} item={open.item} onClose={() => setOpen(null)} />}
      {open?.kind === "detail" && <CandidateDialog candidate={open.item.candidate} item={open.item} onClose={() => setOpen(null)} />}
    </Card>
  );
}

/** FR-32 traceability: candidates the engine did not select, with the stored reason. */
export function NotSelectedCard({ items }: { items: SavedCandidate[] }) {
  const [expanded, setExpanded] = useState(false);
  const [detail, setDetail] = useState<SavedCandidate | null>(null);
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg font-bold">Not selected · {items.length}</CardTitle>
        <CardDescription>Stored with the plan exactly as the engine evaluated them when the draft was saved.</CardDescription>
        {items.length > 0 && (
          <CardAction>
            <Button variant="outline" size="sm" onClick={() => setExpanded((e) => !e)} aria-expanded={expanded}>
              {expanded ? "Hide" : "Show"}
              <ChevronDown className={cn("transition-transform", expanded && "rotate-180")} />
            </Button>
          </CardAction>
        )}
      </CardHeader>
      {expanded && (
        <CardContent>
          <Table className="min-w-[900px] table-fixed">
            <TableHeader>
              <TableRow>
                <TableHead className="w-16">Rank</TableHead>
                <TableHead className="w-[18%]">Employee</TableHead>
                <TableHead className="w-[15%]">Process</TableHead>
                <TableHead className="w-[12%]">Action</TableHead>
                <TableHead className="w-[9%]">Score</TableHead>
                <TableHead>Reason</TableHead>
                <TableHead className="w-14" aria-label="Details" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((c) => (
                <TableRow key={c.candidateActionId}>
                  <TableCell className="tabular-nums">{c.priorityRank}</TableCell>
                  <TableCell className="truncate font-semibold">{c.employeeName}</TableCell>
                  <TableCell className="truncate">{c.processName}</TableCell>
                  <TableCell>{actionLabel[c.actionType]}</TableCell>
                  <TableCell className="tabular-nums">{c.priorityScore.toFixed(3)}</TableCell>
                  <TableCell className="text-sm whitespace-normal text-muted-foreground">{c.selection.status === "rejected" ? c.selection.reasons[0] : ""}</TableCell>
                  <TableCell>
                    <Button variant="ghost" size="icon-sm" aria-label={`Why not: ${c.employeeName}, ${c.processName}`} onClick={() => setDetail(c)}>
                      <Eye />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      )}
      {detail && <CandidateDialog candidate={detail} onClose={() => setDetail(null)} />}
    </Card>
  );
}
