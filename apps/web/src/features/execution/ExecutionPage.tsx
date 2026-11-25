import { useState } from "react";
import { Link } from "react-router";
import { toast } from "sonner";
import { ArrowRight, ClipboardCheck, ListChecks } from "lucide-react";
import type { Competency, Employee, ExecutionStatus, Process } from "@job-planner/shared";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PageHeader } from "@/components/PageHeader";
import { PeriodSelect } from "@/components/PeriodSelect";
import { SyntheticDataNotice } from "@/components/SyntheticDataNotice";
import { AssessmentDialog } from "@/components/competency/AssessmentDialog";
import { LevelChip } from "@/components/competency/LevelChip";
import { notifyError } from "@/components/crud/hooks";
import { EmptyRow, RowNumberCell, RowNumberHead } from "@/components/crud/kit";
import { SortableHead } from "@/components/crud/SortableHead";
import { useSort } from "@/components/crud/sorting";
import { useCompetencies, useEmployees, useExecution, useProcesses, useSetExecutionStatus } from "@/api/queries";
import type { ExecutionItemView } from "@/api/mock/planning";
import { employeeCode } from "@/lib/format";
import { defaultPlanningPeriod, formatPeriod } from "@/lib/period";
import { cn } from "@/lib/utils";
import { actionLabel } from "@/features/planning/labels";
import { authMode } from "@/api/auth";
import { ExecutionWorkflowPage } from "./live/ExecutionWorkflowPage";

const statuses: { value: ExecutionStatus; label: string; className: string }[] = [
  { value: "pending", label: "Not started", className: "text-muted-foreground" },
  { value: "in_progress", label: "In progress", className: "text-info" },
  { value: "completed", label: "Completed", className: "text-success" },
  { value: "not_completed", label: "Not completed", className: "text-danger" },
];
const statusOf = (item: ExecutionItemView): ExecutionStatus => item.execution?.executionStatus ?? "pending";

/** FR-39, FR-40: record execution of approved actions and reassess competency afterwards. */
/** API mode: execution and reassessment in PostgreSQL. Mock mode: the in-browser demonstration. */
export function ExecutionPage() {
  return authMode === "api" ? <ExecutionWorkflowPage /> : <MockExecutionPage />;
}

function MockExecutionPage() {
  const [period, setPeriod] = useState(defaultPlanningPeriod);
  const execution = useExecution(period);
  const setStatus = useSetExecutionStatus(period);
  const employees = useEmployees();
  const processes = useProcesses();
  const competencies = useCompetencies();
  const [reassess, setReassess] = useState<ExecutionItemView | null>(null);

  const items = execution.data?.items ?? [];
  const sorting = useSort(items, {
    rank: (i) => i.rank,
    employee: (i) => i.employeeName,
    process: (i) => i.processName,
    action: (i) => actionLabel[i.effectiveActionType],
    status: (i) => statuses.findIndex((s) => s.value === statusOf(i)),
    result: (i) => (i.reassessment ? i.reassessment.assessedLevel - i.levelAtPlan : null),
  });

  const count = (s: ExecutionStatus) => items.filter((i) => statusOf(i) === s).length;
  const reassessed = items.filter((i) => i.reassessment).length;
  const improved = items.filter((i) => i.reassessment && i.reassessment.assessedLevel > i.levelAtPlan).length;

  function changeStatus(item: ExecutionItemView, status: ExecutionStatus) {
    setStatus.mutate(
      { planItemId: item.planItemId, status },
      {
        onSuccess: () => {
          toast.success(`${item.employeeName}, ${item.processName}: ${statuses.find((s) => s.value === status)?.label}.`);
          if (status === "completed") setReassess(item);
        },
        onError: notifyError,
      },
    );
  }

  return (
    <>
      <PageHeader
        kicker="SUPERVISOR · EXECUTION & REASSESSMENT"
        title="Execution & reassessment"
        description="Record what happened to each approved action, then reassess the employee. The reassessment updates the current level; gaps, coverage and backup risk recalculate automatically."
        actions={<PeriodSelect value={period} onChange={setPeriod} />}
      />
      <SyntheticDataNotice />

      {execution.isPending ? (
        <Skeleton className="h-80 w-full rounded-xl" />
      ) : !execution.data?.hasPlan || items.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-14 text-center">
            <div className="grid size-12 place-items-center rounded-full bg-accent text-accent-foreground">
              <ListChecks className="size-6" />
            </div>
            <p className="font-heading text-lg font-bold">
              {execution.data?.hasPlan ? "No approved actions yet" : `No plan for ${formatPeriod(period)}`}
            </p>
            <p className="max-w-md text-sm text-muted-foreground">
              {execution.data?.hasPlan
                ? `Approve or modify recommendations first. ${execution.data.pendingDecisions} still await a decision.`
                : "Generate and decide the monthly plan first; approved actions then appear here."}
            </p>
            <Button asChild variant="outline">
              <Link to="/planning">
                Go to monthly planning <ArrowRight />
              </Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-6">
          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
            <Stat label="Actions to carry out" value={items.length} note={execution.data.pendingDecisions ? `${execution.data.pendingDecisions} still awaiting decision` : "All decided"} />
            <Stat label="In progress" value={count("in_progress")} tone="info" />
            <Stat label="Completed" value={count("completed")} tone="success" />
            <Stat label="Not completed" value={count("not_completed")} tone="danger" />
            <Stat label="Reassessed" value={reassessed} note={reassessed ? `${improved} improved their level` : "After completion"} />
          </section>

          <Card>
            <CardHeader>
              <CardTitle className="text-lg font-bold">Approved actions · {formatPeriod(period)}</CardTitle>
              <CardDescription>Marking an action completed opens its reassessment. Once reassessed, the record is final.</CardDescription>
            </CardHeader>
            <CardContent>
              <Table className="min-w-[1000px] table-fixed">
                <TableHeader>
                  <TableRow>
                    <RowNumberHead />
                    <SortableHead column="rank" sort={sorting.sort} onSort={sorting.toggle} className="w-16">
                      Rank
                    </SortableHead>
                    <SortableHead column="employee" sort={sorting.sort} onSort={sorting.toggle} className="w-[20%]">
                      Employee
                    </SortableHead>
                    <SortableHead column="process" sort={sorting.sort} onSort={sorting.toggle} className="w-[15%]">
                      Process
                    </SortableHead>
                    <SortableHead column="action" sort={sorting.sort} onSort={sorting.toggle} className="w-[16%]">
                      Action
                    </SortableHead>
                    <TableHead className="w-[11%]">Planned</TableHead>
                    <SortableHead column="status" sort={sorting.sort} onSort={sorting.toggle} className="w-[17%]">
                      Execution
                    </SortableHead>
                    <SortableHead column="result" sort={sorting.sort} onSort={sorting.toggle} className="w-[17%]">
                      Reassessment
                    </SortableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {sorting.sorted.length === 0 ? (
                    <EmptyRow columns={8} message="No approved actions." />
                  ) : (
                    sorting.sorted.map((item, index) => {
                      const status = statusOf(item);
                      const locked = !!item.reassessment;
                      const pending = setStatus.isPending && setStatus.variables?.planItemId === item.planItemId;
                      return (
                        <TableRow key={item.planItemId}>
                          <RowNumberCell index={index} />
                          <TableCell className="tabular-nums text-muted-foreground">#{item.rank}</TableCell>
                          <TableCell>
                            <span className="block truncate font-semibold">{item.employeeName}</span>
                            <span className="text-xs text-muted-foreground tabular-nums">{employeeCode(item.employeeId)}</span>
                          </TableCell>
                          <TableCell className="truncate">{item.processName}</TableCell>
                          <TableCell>
                            <span className="block">{actionLabel[item.effectiveActionType]}</span>
                            <span className="block truncate text-xs text-muted-foreground">
                              {item.outcome === "modified" ? "Modified by supervisor" : item.trainerName ? `with ${item.trainerName}` : "Approved"}
                            </span>
                          </TableCell>
                          <TableCell>
                            <span className="flex items-center gap-1">
                              <LevelChip level={item.levelAtPlan} />
                              <span className="text-muted-foreground">→</span>
                              <LevelChip level={item.targetLevel} />
                            </span>
                          </TableCell>
                          <TableCell>
                            <Select value={status} onValueChange={(v) => changeStatus(item, v as ExecutionStatus)} disabled={locked || pending}>
                              <SelectTrigger className={cn("w-40", statuses.find((s) => s.value === status)?.className)} aria-label={`Execution status for ${item.employeeName}, ${item.processName}`}>
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {statuses.map((s) => (
                                  <SelectItem key={s.value} value={s.value}>
                                    {s.label}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            {item.execution?.executionDate && (
                              <span className="mt-1 block text-xs text-muted-foreground tabular-nums">{item.execution.executionDate}</span>
                            )}
                          </TableCell>
                          <TableCell>
                            {item.reassessment ? (
                              <span className="flex items-center gap-1.5">
                                <LevelChip level={item.levelAtPlan} />
                                <ArrowRight className="size-3.5 text-muted-foreground" />
                                <LevelChip level={item.reassessment.assessedLevel} />
                                <span
                                  className={cn(
                                    "ml-1 text-xs font-semibold",
                                    item.reassessment.assessedLevel > item.levelAtPlan ? "text-success" : "text-muted-foreground",
                                  )}
                                >
                                  {item.reassessment.assessedLevel > item.levelAtPlan
                                    ? `+${item.reassessment.assessedLevel - item.levelAtPlan}`
                                    : "no change"}
                                </span>
                              </span>
                            ) : status === "completed" ? (
                              <Button size="sm" onClick={() => setReassess(item)}>
                                <ClipboardCheck />
                                Reassess
                              </Button>
                            ) : (
                              <span className="text-xs text-muted-foreground">
                                {status === "not_completed" ? "Not applicable" : "After completion"}
                              </span>
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </div>
      )}

      {reassess && (
        <ReassessDialog
          item={reassess}
          period={period}
          onClose={() => setReassess(null)}
          employees={employees.data ?? []}
          processes={processes.data ?? []}
          competencies={competencies.data ?? []}
        />
      )}
    </>
  );
}

/** Wraps the shared assessment form; looks up the latest execution record id for the item. */
function ReassessDialog({
  item,
  period,
  onClose,
  employees,
  processes,
  competencies,
}: {
  item: ExecutionItemView;
  period: string;
  onClose: () => void;
  employees: Employee[];
  processes: Process[];
  competencies: Competency[];
}) {
  const execution = useExecution(period);
  const fresh = execution.data?.items.find((i) => i.planItemId === item.planItemId);
  const recordId = fresh?.execution?.executionRecordId;
  if (!recordId) return null;
  return (
    <AssessmentDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={`Reassess ${item.employeeName} · ${item.processName}`}
      initial={{ employeeId: item.employeeId, processId: item.processId }}
      employees={employees.filter((e) => e.employeeId === item.employeeId)}
      processes={processes.filter((p) => p.processId === item.processId)}
      competencies={competencies}
      executionRecordId={recordId}
    />
  );
}

function Stat({ label, value, note, tone }: { label: string; value: number; note?: string; tone?: "success" | "info" | "danger" }) {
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
          )}
        >
          {value}
        </p>
        {note && <p className="truncate text-xs text-muted-foreground">{note}</p>}
      </CardContent>
    </Card>
  );
}
