import { useState } from "react";
import { ChevronDown, Eye, ShieldCheck, ShieldX } from "lucide-react";
import type { CandidateResult, RejectionCode } from "@job-planner/planner-engine";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { LevelChip } from "@/components/competency/LevelChip";
import { EmptyRow } from "@/components/crud/kit";
import { SortableHead } from "@/components/crud/SortableHead";
import { useSort } from "@/components/crud/sorting";
import { employeeCode } from "@/lib/format";
import { cn } from "@/lib/utils";
import { actionLabel } from "../labels";

const rejectionLabel: Record<RejectionCode, string> = {
  infeasible: "Failed a hard constraint",
  action_limit_reached: "Monthly limit reached",
  pair_already_selected: "Other action chosen for this gap",
  learner_released: "Already released for rotation",
  learner_committed: "Already committed this month",
  constraint_after_selection: "Infeasible after earlier selections",
};

const checkSummary = (c: CandidateResult) => {
  const evaluated = c.checks.filter((x) => x.result === "pass" || x.result === "fail");
  return { passed: evaluated.filter((x) => x.result === "pass").length, evaluated: evaluated.length };
};

/** FR-44 (preview): the selected actions in selection order. */
export function RecommendedTable({ items, onDetail }: { items: CandidateResult[]; onDetail: (c: CandidateResult) => void }) {
  const maxScore = Math.max(0.001, ...items.map((i) => i.priorityScore));
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg font-bold">Recommended actions</CardTitle>
        <CardDescription>
          Selection order = priority order among feasible actions (ties: larger gap, more critical process, lower employee number).
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Table className="min-w-[880px] table-fixed">
          <TableHeader>
            <TableRow>
              <TableHead className="w-16">Order</TableHead>
              <TableHead className="w-[19%]">Employee</TableHead>
              <TableHead className="w-[17%]">Process</TableHead>
              <TableHead className="w-[16%]">Action</TableHead>
              <TableHead className="w-[10%]">Level</TableHead>
              <TableHead className="w-[14%]">Priority</TableHead>
              <TableHead className="w-[9%] text-center">Checks</TableHead>
              <TableHead className="w-14" aria-label="Details" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.length === 0 ? (
              <EmptyRow columns={8} message="No feasible action could be selected for this month." />
            ) : (
              items.map((c) => {
                const { passed, evaluated } = checkSummary(c);
                const order = c.decision.status === "selected" ? c.decision.selectionOrder : "—";
                return (
                  <TableRow key={c.candidateId}>
                    <TableCell>
                      <span className="grid size-7 place-items-center rounded-md bg-primary font-heading text-xs font-bold text-primary-foreground tabular-nums">
                        {order}
                      </span>
                    </TableCell>
                    <TableCell>
                      <span className="block truncate font-semibold">{c.employeeName}</span>
                      <span className="text-xs text-muted-foreground tabular-nums">{employeeCode(c.employeeId)}</span>
                    </TableCell>
                    <TableCell className="truncate">{c.processName}</TableCell>
                    <TableCell>
                      <span className="block font-medium">{actionLabel[c.actionType]}</span>
                      {c.trainer && <span className="block truncate text-xs text-muted-foreground">with {c.trainer.employeeName}</span>}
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
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-success" title={`${passed} of ${evaluated} evaluated hard constraints passed`}>
                        <ShieldCheck className="size-4" />
                        {passed}/{evaluated}
                      </span>
                    </TableCell>
                    <TableCell>
                      <Button variant="ghost" size="icon-sm" aria-label={`Why: ${c.employeeName}, ${c.processName}`} onClick={() => onDetail(c)}>
                        <Eye />
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

/** FR-32, FR-33 traceability: every candidate that was not selected, and why. */
export function RejectedCard({ items, onDetail }: { items: CandidateResult[]; onDetail: (c: CandidateResult) => void }) {
  const [expanded, setExpanded] = useState(false);
  const atFeasibility = items.filter((c) => c.decision.status === "rejected" && c.decision.stage === "feasibility").length;
  const reasonOf = (c: CandidateResult) => (c.decision.status === "rejected" ? c.decision.reasons[0] ?? "" : "");
  const sorting = useSort(items, {
    rank: (c) => c.priorityRank,
    employee: (c) => c.employeeName,
    process: (c) => c.processName,
    action: (c) => actionLabel[c.actionType],
    score: (c) => c.priorityScore,
    reason: (c) => (c.decision.status === "rejected" ? rejectionLabel[c.decision.code] : ""),
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg font-bold">Not selected · {items.length}</CardTitle>
        <CardDescription>
          {atFeasibility} failed a hard constraint before selection; {items.length - atFeasibility} were stopped during selection (monthly limit,
          an earlier choice, or a constraint that changed after earlier selections).
        </CardDescription>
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
          <Table className="min-w-[960px] table-fixed">
            <TableHeader>
              <TableRow>
                <SortableHead column="rank" sort={sorting.sort} onSort={sorting.toggle} className="w-16">
                  Rank
                </SortableHead>
                <SortableHead column="employee" sort={sorting.sort} onSort={sorting.toggle} className="w-[17%]">
                  Employee
                </SortableHead>
                <SortableHead column="process" sort={sorting.sort} onSort={sorting.toggle} className="w-[15%]">
                  Process
                </SortableHead>
                <SortableHead column="action" sort={sorting.sort} onSort={sorting.toggle} className="w-[11%]">
                  Action
                </SortableHead>
                <SortableHead column="score" sort={sorting.sort} onSort={sorting.toggle} className="w-[9%]">
                  Score
                </SortableHead>
                <SortableHead column="reason" sort={sorting.sort} onSort={sorting.toggle} className="w-[40%]">
                  Reason
                </SortableHead>
                <TableHead className="w-14" aria-label="Details" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {sorting.sorted.map((c) => {
                const d = c.decision;
                return (
                  <TableRow key={c.candidateId}>
                    <TableCell className="tabular-nums">{c.priorityRank}</TableCell>
                    <TableCell>
                      <span className="block truncate font-semibold">{c.employeeName}</span>
                      <span className="text-xs text-muted-foreground tabular-nums">{employeeCode(c.employeeId)}</span>
                    </TableCell>
                    <TableCell className="truncate">{c.processName}</TableCell>
                    <TableCell>{actionLabel[c.actionType]}</TableCell>
                    <TableCell className="tabular-nums">{c.priorityScore.toFixed(3)}</TableCell>
                    <TableCell className="text-sm whitespace-normal">
                      {d.status === "rejected" && (
                        <span className={cn("mr-2 inline-flex items-center gap-1 text-xs font-semibold", d.stage === "feasibility" ? "text-danger" : "text-warning")}>
                          {d.stage === "feasibility" && <ShieldX className="size-3.5" />}
                          {d.failedRules.length ? d.failedRules.join(" + ") : rejectionLabel[d.code]}
                        </span>
                      )}
                      <span className="text-muted-foreground">{reasonOf(c)}</span>
                    </TableCell>
                    <TableCell>
                      <Button variant="ghost" size="icon-sm" aria-label={`Why not: ${c.employeeName}, ${c.processName}`} onClick={() => onDetail(c)}>
                        <Eye />
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      )}
    </Card>
  );
}
