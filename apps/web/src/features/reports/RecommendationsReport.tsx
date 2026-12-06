import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PeriodSelect } from "@/components/PeriodSelect";
import { LevelChip } from "@/components/competency/LevelChip";
import { EmptyRow } from "@/components/crud/kit";
import { useReportPlan } from "@/api/queries";
import { employeeCode } from "@/lib/format";
import { formatPeriod } from "@/lib/period";
import { usePeriodParam } from "@/lib/period-param";
import { cn } from "@/lib/utils";
import { actionLabel, statusMeta } from "@/features/planning/labels";

/** FR-44: Monthly Training and Job-Rotation Recommendation View (read-only report). */
export function RecommendationsReport() {
  const [period, setPeriod] = usePeriodParam();
  const plan = useReportPlan(period);
  const items = plan.data?.items ?? [];

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg font-bold">Monthly recommendations · {formatPeriod(period)}</CardTitle>
        <CardDescription>
          {plan.data
            ? `${items.length} recommended actions, generated ${plan.data.generatedDate}${plan.data.status ? ` · plan ${plan.data.status.replace("_", " ")}` : ""}. Ranked by priority score.`
            : "No plan has been generated for this month."}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="mb-4 flex justify-end">
          <PeriodSelect value={period} onChange={setPeriod} />
        </div>
        {plan.isPending ? (
          <Skeleton className="h-60 w-full" />
        ) : (
          <Table className="min-w-[860px] table-fixed">
            <TableHeader>
              <TableRow>
                <TableHead className="w-16">Rank</TableHead>
                <TableHead className="w-[22%]">Employee</TableHead>
                <TableHead className="w-[17%]">Process</TableHead>
                <TableHead className="w-[20%]">Action</TableHead>
                <TableHead className="w-[12%]">Level</TableHead>
                <TableHead className="w-[10%]">Score</TableHead>
                <TableHead className="w-[15%]">Decision</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.length === 0 ? (
                <EmptyRow columns={7} message={plan.data ? "No actions were selected." : "Save a plan under Monthly planning."} />
              ) : (
                items.map((item) => {
                  const c = item.candidate;
                  const modified = item.effectiveActionType !== c.actionType;
                  return (
                    <TableRow key={item.planItemId}>
                      <TableCell className="font-data font-bold tabular-nums">#{item.rank}</TableCell>
                      <TableCell>
                        <span className="font-semibold">{c.employeeName}</span>
                        <span className="ml-2 text-xs text-muted-foreground tabular-nums">{employeeCode(c.employeeId)}</span>
                      </TableCell>
                      <TableCell>{c.processName}</TableCell>
                      <TableCell>
                        {actionLabel[item.effectiveActionType]}
                        {modified && <span className="ml-2 text-xs text-muted-foreground line-through">{actionLabel[c.actionType]}</span>}
                        {!modified && c.trainerName && <span className="block text-xs text-muted-foreground">with {c.trainerName}</span>}
                      </TableCell>
                      <TableCell>
                        <span className="flex items-center gap-1">
                          <LevelChip level={c.currentLevel} />
                          <span className="text-muted-foreground">→</span>
                          <LevelChip level={c.targetLevel} />
                        </span>
                      </TableCell>
                      <TableCell className="tabular-nums">{c.priorityScore.toFixed(3)}</TableCell>
                      <TableCell>
                        <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-semibold select-none whitespace-nowrap", statusMeta[item.status].className)}>
                          {statusMeta[item.status].label}
                        </span>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
