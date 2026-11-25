import { Link } from "react-router";
import { ArrowUpRight, CircleCheck, ClipboardList, ShieldAlert, Target, TrendingUp, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/PageHeader";
import { PeriodSelect } from "@/components/PeriodSelect";
import { SyntheticDataNotice } from "@/components/SyntheticDataNotice";
import { EngineErrorCard } from "@/components/EngineNotes";
import { CoverageRow } from "@/components/dashboard/CoverageRow";
import { MetricCard } from "@/components/dashboard/MetricCard";
import { Reveal } from "@/components/motion/Motion";
import { useOverview } from "@/api/queries";
import { useCan } from "@/auth/auth-context";
import { formatPeriod } from "@/lib/period";
import { usePeriodParam } from "@/lib/period-param";
import { planStatusMeta } from "@/features/planning/saved/planLabels";

const pct = (n: number | null) => (n === null ? "—" : `${Math.round(n * 100)}%`);

/** FR-45 (API mode): live workforce, plan, execution and reassessment figures for one month. Counts only. */
export function LiveDashboard() {
  const [period, setPeriod] = usePeriodParam();
  const overview = useOverview(period);
  const can = useCan();
  const o = overview.data;

  return (
    <>
      <PageHeader
        kicker="WORKFORCE DEVELOPMENT"
        title="Operational overview"
        description="Live figures: competency gaps and backup coverage from the planning engine, and the plan, execution and reassessment status of the selected month."
        actions={<PeriodSelect value={period} onChange={setPeriod} />}
      />
      <SyntheticDataNotice />

      {overview.isPending ? (
        <Skeleton className="h-96 w-full rounded-xl" />
      ) : overview.isError ? (
        <EngineErrorCard message={overview.error.message} />
      ) : (
        <>
          <Reveal as="section" aria-label="Workforce summary" className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <MetricCard
              label="Active employees"
              value={String(o!.workforce.activeEmployees)}
              note={`${o!.workforce.activeProcesses} processes · ${o!.workforce.activeWorkstations} workstations`}
              icon={Users}
              tone="info"
            />
            <MetricCard
              label="Open skill gaps"
              value={o!.gaps ? String(o!.gaps.openGaps) : "—"}
              note={o!.gaps ? `${o!.gaps.totalGapLevels} levels · ${o!.gaps.employeesWithGaps} employees` : "Unavailable"}
              icon={Target}
              tone="warning"
            />
            <MetricCard
              label="Processes at backup risk"
              value={o!.coverage ? `${o!.coverage.belowMinimum} of ${o!.coverage.processes.length}` : "—"}
              note={o!.coverage ? `${o!.coverage.atMinimum} at minimum · ${o!.coverage.monthlyBelowMinimum} short in ${formatPeriod(period)}` : "Unavailable"}
              icon={ShieldAlert}
              tone="danger"
            />
            <MetricCard
              label="Actions completed"
              value={`${o!.execution.completed} of ${o!.execution.executable}`}
              note={`${pct(o!.execution.completionRate)} · ${o!.reassessment.improved} verified improvement(s)`}
              icon={CircleCheck}
              tone="success"
            />
          </Reveal>

          {o!.notes.length > 0 && (
            <ul className="mb-6 list-disc space-y-0.5 rounded-lg border bg-card px-4 py-2.5 pl-8 text-sm text-muted-foreground" aria-label="Notes">
              {o!.notes.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          )}

          <div className="grid gap-6 xl:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-lg font-bold">Backup coverage</CardTitle>
                <CardDescription>
                  Qualified backups (level {o!.coverage?.qualifiedThreshold ?? "—"}+, no active restriction, certified where required) against each process minimum.
                </CardDescription>
                {can("gaps.view") && (
                  <CardAction>
                    <Button variant="outline" size="sm" asChild>
                      <Link to="/gaps">
                        Details <ArrowUpRight />
                      </Link>
                    </Button>
                  </CardAction>
                )}
              </CardHeader>
              <CardContent className="space-y-4">
                {o!.coverage ? (
                  o!.coverage.processes.map((p) => (
                    <CoverageRow
                      key={p.processId}
                      process={p.processName}
                      qualified={p.baselineQualified}
                      required={p.minQualifiedOperators}
                      coverage={Math.min(100, Math.round((p.baselineQualified / Math.max(1, p.minQualifiedOperators)) * 100))}
                    />
                  ))
                ) : (
                  <p className="text-sm text-muted-foreground">Coverage is unavailable; see the notes above.</p>
                )}
              </CardContent>
            </Card>

            <div className="space-y-6">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-lg font-bold">
                    <ClipboardList className="size-5" /> {formatPeriod(period)} plan
                  </CardTitle>
                  <CardDescription>
                    {o!.plan ? `${planStatusMeta[o!.plan.status].label}: ${planStatusMeta[o!.plan.status].note}` : "No plan has been saved for this month."}
                  </CardDescription>
                  {can("planning.view") && (
                    <CardAction>
                      <Button variant="outline" size="sm" asChild>
                        <Link to="/planning">
                          Open <ArrowUpRight />
                        </Link>
                      </Button>
                    </CardAction>
                  )}
                </CardHeader>
                {o!.plan && (
                  <CardContent className="grid grid-cols-3 gap-3 text-sm sm:grid-cols-5">
                    {(
                      [
                        ["Recommended", o!.plan.counts.total],
                        ["Approved", o!.plan.counts.approved],
                        ["Modified", o!.plan.counts.modified],
                        ["Rejected", o!.plan.counts.rejected],
                        ["Awaiting", o!.plan.counts.pending + o!.plan.counts.needs_review],
                      ] as const
                    ).map(([label, value]) => (
                      <div key={label}>
                        <p className="text-xs text-muted-foreground">{label}</p>
                        <p className="font-heading text-xl font-extrabold tabular-nums">{value}</p>
                      </div>
                    ))}
                  </CardContent>
                )}
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-lg font-bold">
                    <TrendingUp className="size-5" /> Execution and verified outcomes
                  </CardTitle>
                  <CardDescription>Completion records that an action happened; only a reassessment changes a competency level.</CardDescription>
                  {can("execution.manage") && (
                    <CardAction>
                      <Button variant="outline" size="sm" asChild>
                        <Link to="/execution">
                          Open <ArrowUpRight />
                        </Link>
                      </Button>
                    </CardAction>
                  )}
                </CardHeader>
                <CardContent>
                  <table className="w-full text-sm">
                    <thead className="text-xs text-muted-foreground">
                      <tr className="border-b">
                        <th className="py-1.5 text-left font-medium">Action type</th>
                        <th className="py-1.5 text-right font-medium">Accepted</th>
                        <th className="py-1.5 text-right font-medium">Completed</th>
                        <th className="py-1.5 text-right font-medium">Reassessed</th>
                        <th className="py-1.5 text-right font-medium">Improved</th>
                      </tr>
                    </thead>
                    <tbody className="tabular-nums">
                      {(
                        [
                          ["Training", o!.execution.byActionType.training],
                          ["Job rotation", o!.execution.byActionType.job_rotation],
                        ] as const
                      ).map(([label, t]) => (
                        <tr key={label} className="border-b border-dashed">
                          <td className="py-1.5">{label}</td>
                          <td className="py-1.5 text-right">{t.executable}</td>
                          <td className="py-1.5 text-right">{t.completed}</td>
                          <td className="py-1.5 text-right">{t.reassessed}</td>
                          <td className="py-1.5 text-right font-semibold">{t.improved}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <p className="mt-2 text-xs text-muted-foreground">
                    {o!.execution.notTracked} not tracked · {o!.execution.scheduled} scheduled · {o!.execution.in_progress} in progress · {o!.execution.not_completed} not completed ·{" "}
                    {o!.reassessment.unchanged} unchanged · {o!.reassessment.declined} lower after reassessment
                  </p>
                </CardContent>
              </Card>
            </div>
          </div>
        </>
      )}
    </>
  );
}
