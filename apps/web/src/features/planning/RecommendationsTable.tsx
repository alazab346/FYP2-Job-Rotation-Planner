import { useState } from "react";
import { toast } from "sonner";
import { Check, Ellipsis, Eye, ListOrdered, LoaderCircle, Pencil, RotateCcw, ShieldCheck, ShieldX, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { LevelChip } from "@/components/competency/LevelChip";
import { notifyError } from "@/components/crud/hooks";
import { EmptyRow } from "@/components/crud/kit";
import { SortableHead } from "@/components/crud/SortableHead";
import { useSort } from "@/components/crud/sorting";
import { useClearDecision, useDecide } from "@/api/queries";
import type { PlanItemView } from "@/api/mock/planning";
import { useAuth, useCan } from "@/auth/auth-context";
import { employeeCode } from "@/lib/format";
import { cn } from "@/lib/utils";
import { DecisionDialog, ItemDetailDialog } from "./ItemDialogs";
import { actionLabel, statusMeta } from "./labels";

type Open = { kind: "detail" | "modify" | "reject"; item: PlanItemView } | null;

/** FR-44: Monthly Training and Job-Rotation Recommendation View, with FR-35 decisions. */
export function RecommendationsTable({ period, items }: { period: string; items: PlanItemView[] }) {
  const { user } = useAuth();
  const canDecide = useCan()("planning.decide");
  const decide = useDecide(period);
  const clear = useClearDecision(period);
  const [open, setOpen] = useState<Open>(null);

  const sorting = useSort(items, {
    rank: (i) => i.rank,
    employee: (i) => i.candidate.employeeName,
    process: (i) => i.candidate.processName,
    action: (i) => actionLabel[i.effectiveActionType],
    score: (i) => i.candidate.priorityScore,
    status: (i) => statusMeta[i.status].label,
  });
  const maxScore = Math.max(0.001, ...items.map((i) => i.candidate.priorityScore));

  function approve(item: PlanItemView) {
    if (!user) return;
    decide.mutate(
      { input: { planItemId: item.planItemId, outcome: "approved" }, userId: user.userId },
      {
        onSuccess: () => toast.success(`Approved: ${item.candidate.employeeName}, ${item.candidate.processName}.`),
        onError: notifyError,
      },
    );
  }

  function undo(item: PlanItemView) {
    clear.mutate(item.planItemId, {
      onSuccess: () => toast.success("Decision cleared."),
      onError: notifyError,
    });
  }

  const busy = (item: PlanItemView) =>
    (decide.isPending && decide.variables?.input.planItemId === item.planItemId) ||
    (clear.isPending && clear.variables === item.planItemId);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg font-bold">Recommended actions</CardTitle>
        <CardDescription>
          Ranked by priority score (ties: larger gap, then more critical process, then employee number).
        </CardDescription>
        {sorting.sort && (
          <CardAction>
            <Button variant="outline" size="sm" onClick={sorting.reset}>
              <ListOrdered />
              Reset to ranking
            </Button>
          </CardAction>
        )}
      </CardHeader>
      <CardContent>
        <Table className="min-w-[880px] table-fixed">
          <TableHeader>
            <TableRow>
              <SortableHead column="rank" sort={sorting.sort} onSort={sorting.toggle} className="w-16">
                Rank
              </SortableHead>
              <SortableHead column="employee" sort={sorting.sort} onSort={sorting.toggle} className="w-[16%]">
                Employee
              </SortableHead>
              <SortableHead column="process" sort={sorting.sort} onSort={sorting.toggle} className="w-[14%]">
                Process
              </SortableHead>
              <SortableHead column="action" sort={sorting.sort} onSort={sorting.toggle} className="w-[11%]">
                Action
              </SortableHead>
              <TableHead className="w-[9%]">Level</TableHead>
              <SortableHead column="score" sort={sorting.sort} onSort={sorting.toggle} className="w-[10%]">
                Priority
              </SortableHead>
              <TableHead className="w-[7%] text-center">Checks</TableHead>
              <SortableHead column="status" sort={sorting.sort} onSort={sorting.toggle} className="w-[15%]">
                Decision
              </SortableHead>
              <TableHead className="w-24" aria-label="Actions" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {sorting.sorted.length === 0 ? (
              <EmptyRow columns={9} message="No feasible actions were selected for this month." />
            ) : (
              sorting.sorted.map((item) => {
                const c = item.candidate;
                const passed = c.checks.filter((x) => x.result === "pass").length;
                const evaluated = c.checks.filter((x) => x.result !== "not_evaluated").length;
                const modified = item.effectiveActionType !== c.actionType;
                const meta = statusMeta[item.status];
                return (
                  <TableRow key={item.planItemId} className={item.status === "rejected" ? "text-muted-foreground" : undefined}>
                    <TableCell>
                      <span className="grid size-7 place-items-center rounded-md bg-primary font-data text-xs font-bold text-primary-foreground tabular-nums">
                        {item.rank}
                      </span>
                    </TableCell>
                    <TableCell>
                      <span className="block truncate font-semibold">{c.employeeName}</span>
                      <span className="text-xs text-muted-foreground tabular-nums">{employeeCode(c.employeeId)}</span>
                    </TableCell>
                    <TableCell className="truncate">{c.processName}</TableCell>
                    <TableCell>
                      <span className="block font-medium">{actionLabel[item.effectiveActionType]}</span>
                      {modified ? (
                        <span className="text-xs text-muted-foreground line-through">{actionLabel[c.actionType]}</span>
                      ) : (
                        c.trainerName && <span className="block truncate text-xs text-muted-foreground">with {c.trainerName}</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <span className="flex items-center gap-1">
                        <LevelChip level={c.currentLevel} />
                        <span className="text-muted-foreground">→</span>
                        <LevelChip level={c.targetLevel} />
                      </span>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                          <div className="h-full rounded-full bg-chart-1" style={{ width: `${(c.priorityScore / maxScore) * 100}%` }} />
                        </div>
                        <span className="w-11 text-right text-xs font-semibold tabular-nums">{c.priorityScore.toFixed(3)}</span>
                      </div>
                    </TableCell>
                    <TableCell className="text-center">
                      <span
                        className={cn("inline-flex items-center gap-1 text-xs font-semibold", passed === evaluated ? "text-success" : "text-danger")}
                        title={`${passed} of ${evaluated} active hard constraints passed`}
                      >
                        {passed === evaluated ? <ShieldCheck className="size-4" /> : <ShieldX className="size-4" />}
                        {passed}/{evaluated}
                      </span>
                    </TableCell>
                    <TableCell>
                      <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-semibold select-none whitespace-nowrap", meta.className)}>{meta.label}</span>
                    </TableCell>
                    <TableCell>
                      <div className="flex justify-end gap-1">
                        {busy(item) ? (
                          <LoaderCircle className="m-1.5 size-4 animate-spin text-muted-foreground" />
                        ) : (
                          canDecide &&
                          item.status !== "approved" && (
                            <Button variant="ghost" size="icon-sm" aria-label={`Approve ${c.employeeName}, ${c.processName}`} title="Approve" onClick={() => approve(item)}>
                              <Check className="text-success" />
                            </Button>
                          )
                        )}
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon-sm" aria-label={`More actions for ${c.employeeName}, ${c.processName}`}>
                              <Ellipsis />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onSelect={() => setOpen({ kind: "detail", item })}>
                              <Eye />
                              Score &amp; checks
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem onSelect={() => approve(item)} disabled={!canDecide || item.status === "approved"}>
                              <Check />
                              Approve
                            </DropdownMenuItem>
                            <DropdownMenuItem onSelect={() => setOpen({ kind: "modify", item })} disabled={!canDecide}>
                              <Pencil />
                              Modify…
                            </DropdownMenuItem>
                            <DropdownMenuItem variant="destructive" onSelect={() => setOpen({ kind: "reject", item })} disabled={!canDecide || item.status === "rejected"}>
                              <X />
                              Reject…
                            </DropdownMenuItem>
                            {canDecide && item.status !== "pending" && (
                              <>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem onSelect={() => undo(item)}>
                                  <RotateCcw />
                                  Undo decision
                                </DropdownMenuItem>
                              </>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </CardContent>

      {open?.kind === "detail" && <ItemDetailDialog item={open.item} onClose={() => setOpen(null)} />}
      {(open?.kind === "modify" || open?.kind === "reject") && (
        <DecisionDialog kind={open.kind} item={open.item} period={period} onClose={() => setOpen(null)} />
      )}
    </Card>
  );
}
