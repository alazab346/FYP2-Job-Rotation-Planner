import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import { ClipboardCheck, History, Pencil, Play } from "lucide-react";
import type { ExecutionItem, ExecutionRecordStatus } from "@job-planner/shared";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PageHeader } from "@/components/PageHeader";
import { PeriodSelect } from "@/components/PeriodSelect";
import { SyntheticDataNotice } from "@/components/SyntheticDataNotice";
import { EngineErrorCard } from "@/components/EngineNotes";
import { LevelChip } from "@/components/competency/LevelChip";
import { EmptyRow } from "@/components/crud/kit";
import { useExecutionPlan, useSavedPlanPeriods } from "@/api/queries";
import { useCan } from "@/auth/auth-context";
import { employeeCode } from "@/lib/format";
import { defaultPlanningPeriod, formatPeriod } from "@/lib/period";
import { usePeriodParam, useRangeParams } from "@/lib/period-param";
import { DateRangeFilter } from "@/components/DateRangeFilter";
import { inRange, type DateRange } from "@/lib/date-range";
import { cn } from "@/lib/utils";
import { actionLabel } from "@/features/planning/labels";
import { Stat } from "@/features/planning/preview/PlanPreviewPage";
import { DetailsDialog, EventsDialog, ReassessDialog, StartDialog, StatusDialog } from "./ExecutionDialogs";
import { executionStatusMeta, outcomeMeta, transitionLabel } from "./executionLabels";
import { DATE_BASES, executionDate, isDateBasis, type DateBasis } from "./executionDates";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

type Open =
  | { kind: "start" | "details" | "events" | "reassess"; item: ExecutionItem }
  | { kind: "status"; item: ExecutionItem; to: ExecutionRecordStatus }
  | null;

const PLAN_TEXT: Record<string, string> = {
  draft: "is still a draft",
  in_review: "is still under review",
  superseded: "was superseded",
};

/**
 * API mode (FR-39, FR-40): track the accepted actions of a finalised plan and reassess the employee afterwards.
 * Every step is an explicit Supervisor action; completing an action never changes a competency level.
 */
export function ExecutionWorkflowPage() {
  // Opens on the latest month that has a finalised plan (not later than the next planning month); any other month can be chosen.
  const finalizedPeriods = useSavedPlanPeriods("finalized");
  const latestFinalized = finalizedPeriods.filter((p) => p <= defaultPlanningPeriod()).at(-1);
  const [period, setPeriod] = usePeriodParam(latestFinalized ?? defaultPlanningPeriod());
  const view = useExecutionPlan(period);
  const [activity, setActivity] = useRangeParams("day");
  const [params, setParams] = useSearchParams();
  const basis: DateBasis = isDateBasis(params.get("dateBasis")) ? (params.get("dateBasis") as DateBasis) : "latest";
  const setBasis = (next: DateBasis) =>
    setParams((p) => {
      const copy = new URLSearchParams(p);
      if (next === "latest") copy.delete("dateBasis");
      else copy.set("dateBasis", next);
      return copy;
    }, { replace: true });
  const can = useCan();
  const canAssess = can("competency.assess");
  const [open, setOpen] = useState<Open>(null);
  const data = view.data;

  return (
    <>
      <PageHeader
        kicker="SUPERVISOR · FOLLOW-UP"
        title="Execution & reassessment"
        description="Track each approved action of the finalised monthly plan, then reassess the employee. Only a recorded reassessment changes the current level; gaps, coverage and the next plan use it automatically."
        actions={<PeriodSelect value={period} onChange={setPeriod} />}
      />
      <SyntheticDataNotice />

      {view.isPending ? (
        <Skeleton className="h-96 w-full rounded-xl" />
      ) : view.isError ? (
        <EngineErrorCard message={view.error.message} />
      ) : !data!.plan || data!.plan.status !== "finalized" ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-14 text-center">
            <ClipboardCheck className="size-8 text-muted-foreground" />
            <p className="font-heading text-lg font-bold">Nothing to execute for {formatPeriod(period)}</p>
            <p className="max-w-md text-sm text-muted-foreground">
              {data!.plan
                ? `The ${formatPeriod(period)} plan ${PLAN_TEXT[data!.plan.status] ?? "is not finalised"}. Actions can be executed once the plan is finalised.`
                : `No monthly plan has been saved for ${formatPeriod(period)}.`}
            </p>
            <Button variant="outline" asChild>
              <Link to="/planning">Go to Monthly planning</Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-6">
          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
            <Stat label="Accepted actions" value={data!.counts.executable} note={`${data!.counts.notTracked} not tracked yet`} />
            <Stat label="Scheduled / in progress" value={data!.counts.scheduled + data!.counts.in_progress} note={`${data!.counts.in_progress} in progress`} tone="info" />
            <Stat label="Completed" value={data!.counts.completed} tone="success" />
            <Stat label="Not completed" value={data!.counts.not_completed} tone="danger" />
            <Stat label="Reassessed" value={data!.counts.reassessed} note="after completion" tone="success" />
          </section>
          <ExecutionTable items={data!.items} canAssess={canAssess} onOpen={setOpen} activity={activity} onActivity={setActivity} basis={basis} onBasis={setBasis} />
        </div>
      )}

      {open?.kind === "start" && <StartDialog item={open.item} onClose={() => setOpen(null)} />}
      {open?.kind === "status" && <StatusDialog item={open.item} to={open.to} onClose={() => setOpen(null)} />}
      {open?.kind === "details" && <DetailsDialog item={open.item} onClose={() => setOpen(null)} />}
      {open?.kind === "events" && <EventsDialog item={open.item} onClose={() => setOpen(null)} />}
      {open?.kind === "reassess" && <ReassessDialog item={open.item} onClose={() => setOpen(null)} />}
    </>
  );
}

function ExecutionTable({
  items: all,
  canAssess,
  onOpen,
  activity,
  onActivity,
  basis,
  onBasis,
}: {
  items: ExecutionItem[];
  canAssess: boolean;
  onOpen: (o: Open) => void;
  activity: DateRange | null;
  onActivity: (r: DateRange | null) => void;
  basis: DateBasis;
  onBasis: (b: DateBasis) => void;
}) {
  const basisInfo = DATE_BASES.find((b) => b.id === basis)!;
  const items =
    activity === null
      ? all
      : all.filter((i) => {
          const d = executionDate(i, basis);
          return d !== null && inRange(d, activity, "day");
        });
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg font-bold">Accepted actions</CardTitle>
        <CardDescription>Approved and modified actions of the finalised plan. Rejected actions are not executed.</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="mb-4 space-y-1">
          <div className="flex flex-wrap items-start gap-3">
            <Select value={basis} onValueChange={(v) => onBasis(v as DateBasis)}>
              <SelectTrigger className="w-52 bg-card" aria-label="Date to filter by">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {DATE_BASES.map((b) => (
                  <SelectItem key={b.id} value={b.id}>
                    {b.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <DateRangeFilter granularity="day" value={activity} onChange={onActivity} allLabel="All actions of this month" label="Activity dates" />
          </div>
          <p className="text-xs text-muted-foreground">
            {activity === null
              ? `Date filter uses the ${basisInfo.label.toLowerCase()}: ${basisInfo.description}.`
              : `Filtering by ${basisInfo.label.toLowerCase()} (${basisInfo.description}). Showing ${items.length} of ${all.length}; actions without that date are hidden while the filter is on.`}
          </p>
        </div>
        <Table className="min-w-[1080px] table-fixed">
          <TableHeader>
            <TableRow>
              <TableHead className="w-14">Order</TableHead>
              <TableHead className="w-[16%]">Employee</TableHead>
              <TableHead className="w-[13%]">Process</TableHead>
              <TableHead className="w-[15%]">Action</TableHead>
              <TableHead className="w-[12%] whitespace-normal">Level (plan → target)</TableHead>
              <TableHead className="w-[8%] whitespace-normal">Current</TableHead>
              <TableHead className="w-[16%]">Execution</TableHead>
              <TableHead className="w-[10%]">Reassessment</TableHead>
              <TableHead className="w-56 text-right" aria-label="Actions" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.length === 0 ? (
              <EmptyRow columns={9} message={activity === null ? "The finalised plan has no accepted actions." : `No action with a recorded ${basisInfo.label.toLowerCase()} falls in this period.`} />
            ) : (
              items.map((item) => {
                const r = item.execution;
                const meta = executionStatusMeta[r?.status ?? "untracked"];
                return (
                  <TableRow key={item.planItemId}>
                    <TableCell className="font-heading font-bold tabular-nums">#{item.selectionOrder}</TableCell>
                    <TableCell>
                      <span className="block truncate font-semibold">{item.employeeName}</span>
                      <span className="text-xs text-muted-foreground tabular-nums">{employeeCode(item.employeeId)}</span>
                    </TableCell>
                    <TableCell className="truncate">{item.processName}</TableCell>
                    <TableCell className="whitespace-normal">
                      <span className="block font-medium">{actionLabel[item.actionType]}</span>
                      {item.trainer && <span className="block truncate text-xs text-muted-foreground">with {item.trainer.name}</span>}
                      {item.decision === "modified" && <span className="block text-xs text-info">Modified (recommended {actionLabel[item.recommendedActionType]})</span>}
                    </TableCell>
                    <TableCell>
                      <span className="flex items-center gap-1">
                        <LevelChip level={item.levelAtPlan} />
                        <span className="text-muted-foreground">→</span>
                        <LevelChip level={item.targetLevel} />
                      </span>
                    </TableCell>
                    <TableCell>
                      <LevelChip level={item.currentLevel} />
                    </TableCell>
                    <TableCell className="whitespace-normal">
                      <span className={cn("inline-block rounded-md px-2 py-0.5 text-xs font-semibold", meta.className)}>{meta.label}</span>
                      <span className="block text-xs text-muted-foreground">
                        {r?.completedDate
                          ? `Completed ${r.completedDate}`
                          : r?.startedDate
                            ? `Started ${r.startedDate}`
                            : r?.scheduledDate
                              ? `Planned ${r.scheduledDate}`
                              : r
                                ? "No date yet"
                                : ""}
                      </span>
                    </TableCell>
                    <TableCell className="whitespace-normal">
                      {item.reassessment ? (
                        <>
                          <span className={cn("inline-block rounded-md px-2 py-0.5 text-xs font-semibold", outcomeMeta[item.reassessment.outcome].className)}>
                            {outcomeMeta[item.reassessment.outcome].label}
                          </span>
                          <span className="block text-xs text-muted-foreground">
                            L{item.reassessment.assessedLevel} · {item.reassessment.assessedDate}
                          </span>
                        </>
                      ) : (
                        <span className="text-xs text-muted-foreground">{item.canReassess ? "Due" : "—"}</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap justify-end gap-1">
                        {!r ? (
                          <Button size="sm" onClick={() => onOpen({ kind: "start", item })}>
                            <Play />
                            Start tracking
                          </Button>
                        ) : (
                          <>
                            {item.allowedTransitions.map((to) => (
                              <Button key={to} size="sm" variant={to === "completed" ? "default" : "outline"} onClick={() => onOpen({ kind: "status", item, to })}>
                                {transitionLabel(r.status, to)}
                              </Button>
                            ))}
                            {item.canReassess && (
                              <Button size="sm" onClick={() => onOpen({ kind: "reassess", item })} disabled={!canAssess} title={canAssess ? undefined : "You don't have permission to record assessments"}>
                                Reassess
                              </Button>
                            )}
                            <Button variant="ghost" size="icon-sm" aria-label={`Edit details #${item.selectionOrder}`} title="Planned date, evidence, remarks" onClick={() => onOpen({ kind: "details", item })}>
                              <Pencil />
                            </Button>
                            <Button variant="ghost" size="icon-sm" aria-label={`Execution history #${item.selectionOrder}`} title={`History (${r.eventCount})`} onClick={() => onOpen({ kind: "events", item })}>
                              <History />
                            </Button>
                          </>
                        )}
                      </div>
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
