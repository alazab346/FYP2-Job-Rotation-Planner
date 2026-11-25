import { useRangeParams } from "@/lib/period-param";
import { DateRangeFilter } from "@/components/DateRangeFilter";
import { inRange } from "@/lib/date-range";
import { ArrowRight } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PageHeader } from "@/components/PageHeader";
import { LevelChip } from "@/components/competency/LevelChip";
import { EmptyRow, LoadingRows, RowNumberCell, RowNumberHead } from "@/components/crud/kit";
import { SortableHead } from "@/components/crud/SortableHead";
import { useSort } from "@/components/crud/sorting";
import { useMyActions } from "@/api/queries";
import { useAuth } from "@/auth/auth-context";
import { formatPeriod } from "@/lib/period";
import { actionStatusMeta, actionText } from "./meta";
import { NotLinked, Pill } from "./shared";

/**
 * FR-15: your training and job-rotation actions, shown only once approved or
 * revalidated by your supervisor (own records only, FR-17).
 */
export function MyActionsPage() {
  const { user } = useAuth();
  const employeeId = user?.employeeId ?? null;
  const actions = useMyActions(employeeId);
  const [monthRange, setMonthRange] = useRangeParams("month");
  const all = actions.data ?? [];
  const rows = monthRange === null ? all : all.filter((a) => inRange(a.period, monthRange, "month"));
  const sorting = useSort(rows, {
    period: (a) => a.period,
    action: (a) => actionText[a.actionType],
    process: (a) => a.processName,
    status: (a) => actionStatusMeta(a.executionStatus).label,
  });
  if (employeeId === null) return <NotLinked />;

  return (
    <>
      <PageHeader
        kicker="SELF-SERVICE"
        title="My development actions"
        description="Training and job rotations your supervisor has approved for you. Recommendations still under review are not shown here."
      />
      <Card>
        <CardHeader>
          <CardTitle className="text-lg font-bold">Assigned actions</CardTitle>
          <CardDescription>Newest month first. Only your own actions are listed.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="mb-4">
            <DateRangeFilter granularity="month" value={monthRange} onChange={setMonthRange} allLabel="All months" label="Action months" />
          </div>
          <Table className="min-w-[820px] table-fixed">
            <TableHeader>
              <TableRow>
                <RowNumberHead />
                <SortableHead column="period" sort={sorting.sort} onSort={sorting.toggle} className="w-[15%]">
                  Month
                </SortableHead>
                <SortableHead column="action" sort={sorting.sort} onSort={sorting.toggle} className="w-[21%]">
                  Action
                </SortableHead>
                <SortableHead column="process" sort={sorting.sort} onSort={sorting.toggle} className="w-[17%]">
                  Process
                </SortableHead>
                <SortableHead column="status" sort={sorting.sort} onSort={sorting.toggle} className="w-[18%]">
                  Status
                </SortableHead>
                <TableHead className="w-[23%]">Level</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {actions.isPending ? (
                <LoadingRows columns={6} />
              ) : sorting.sorted.length === 0 ? (
                <EmptyRow columns={6} message={all.length === 0 ? "No development actions have been approved for you yet." : "None of your actions fall in the selected months."} />
              ) : (
                sorting.sorted.map((a, index) => {
                  const meta = actionStatusMeta(a.executionStatus);
                  return (
                    <TableRow key={a.planItemId}>
                      <RowNumberCell index={index} />
                      <TableCell>{formatPeriod(a.period)}</TableCell>
                      <TableCell>
                        <span className="block font-semibold">{actionText[a.actionType]}</span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {a.trainerName ? `with ${a.trainerName}` : a.outcome === "modified" ? "Adjusted by supervisor" : ""}
                        </span>
                      </TableCell>
                      <TableCell>{a.processName}</TableCell>
                      <TableCell>
                        <Pill className={meta.className}>{meta.label}</Pill>
                        {a.executionDate && <span className="mt-1 block text-xs text-muted-foreground tabular-nums">{a.executionDate}</span>}
                      </TableCell>
                      <TableCell>
                        <span className="flex items-center gap-1.5">
                          <LevelChip level={a.levelAtPlan} />
                          <ArrowRight className="size-3.5 text-muted-foreground" />
                          {a.reassessedLevel !== null ? (
                            <>
                              <LevelChip level={a.reassessedLevel} />
                              <span className="ml-1 text-xs text-muted-foreground">reassessed (target {a.targetLevel})</span>
                            </>
                          ) : (
                            <>
                              <LevelChip level={a.targetLevel} />
                              <span className="ml-1 text-xs text-muted-foreground">target</span>
                            </>
                          )}
                        </span>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </>
  );
}
