import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHeader, TableRow } from "@/components/ui/table";
import { RowNumberCell, RowNumberHead } from "@/components/crud/kit";
import { SortableHead } from "@/components/crud/SortableHead";
import { useSort } from "@/components/crud/sorting";
import type { CandidateView } from "@/api/mock/planning";
import { employeeCode } from "@/lib/format";
import { cn } from "@/lib/utils";
import { actionLabel } from "./labels";

/** Candidates that were scored but not selected, and why (FR-32, FR-33 traceability). */
export function ExcludedCard({ excluded }: { excluded: CandidateView[] }) {
  const [expanded, setExpanded] = useState(false);
  const infeasible = excluded.filter((c) => !c.isFeasible).length;
  const sorting = useSort(excluded, {
    employee: (c) => c.employeeName,
    process: (c) => c.processName,
    action: (c) => actionLabel[c.actionType],
    score: (c) => c.priorityScore,
    reason: (c) => c.exclusionReason,
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg font-bold">Not selected · {excluded.length}</CardTitle>
        <CardDescription>
          {infeasible} failed a hard constraint; {excluded.length - infeasible} were feasible but over a monthly limit.
        </CardDescription>
        {excluded.length > 0 && (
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
          <Table className="min-w-[860px] table-fixed">
            <TableHeader>
              <TableRow>
                <RowNumberHead />
                <SortableHead column="employee" sort={sorting.sort} onSort={sorting.toggle} className="w-[22%]">
                  Employee
                </SortableHead>
                <SortableHead column="process" sort={sorting.sort} onSort={sorting.toggle} className="w-[17%]">
                  Process
                </SortableHead>
                <SortableHead column="action" sort={sorting.sort} onSort={sorting.toggle} className="w-[14%]">
                  Action
                </SortableHead>
                <SortableHead column="score" sort={sorting.sort} onSort={sorting.toggle} className="w-[11%]">
                  Score
                </SortableHead>
                <SortableHead column="reason" sort={sorting.sort} onSort={sorting.toggle} className="w-[36%]">
                  Reason
                </SortableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sorting.sorted.map((c, index) => (
                <TableRow key={c.actionId}>
                  <RowNumberCell index={index} />
                  <TableCell>
                    <span className="font-semibold">{c.employeeName}</span>
                    <span className="ml-2 text-xs text-muted-foreground tabular-nums">{employeeCode(c.employeeId)}</span>
                  </TableCell>
                  <TableCell>{c.processName}</TableCell>
                  <TableCell>{actionLabel[c.actionType]}</TableCell>
                  <TableCell className="tabular-nums">{c.priorityScore.toFixed(3)}</TableCell>
                  <TableCell className={cn("text-sm whitespace-normal", c.isFeasible ? "text-muted-foreground" : "text-danger")}>
                    {c.exclusionReason}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      )}
    </Card>
  );
}
