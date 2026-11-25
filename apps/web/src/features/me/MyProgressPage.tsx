import { DateRangeFilter } from "@/components/DateRangeFilter";
import { inRange } from "@/lib/date-range";
import { useRangeParams } from "@/lib/period-param";
import { useMemo } from "react";
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ArrowRight } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHeader, TableRow } from "@/components/ui/table";
import { PageHeader } from "@/components/PageHeader";
import { LevelChip } from "@/components/competency/LevelChip";
import { EmptyRow, LoadingRows, RowNumberCell, RowNumberHead } from "@/components/crud/kit";
import { SortableHead } from "@/components/crud/SortableHead";
import { useSort } from "@/components/crud/sorting";
import { useMyAssessments, useMyCompetencies } from "@/api/queries";
import { useAuth } from "@/auth/auth-context";
import { levelLabel } from "@/lib/competency";
import { todayIso } from "@/lib/period";
import { cn } from "@/lib/utils";
import { NotLinked, Stat } from "./shared";
import { Reveal } from "@/components/motion/Motion";

// Validated categorical order (same as the reports page).
const SERIES = ["#0284c7", "#059669", "#d97706", "#1e293b"];
const AXIS = { fontSize: 11, fill: "var(--muted-foreground)" };

function monthsBetween(from: string, to: string) {
  const out: string[] = [];
  let [y, m] = from.split("-").map(Number);
  while (`${y}-${String(m).padStart(2, "0")}` <= to) {
    out.push(`${y}-${String(m).padStart(2, "0")}`);
    if (m === 12) {
      m = 1;
      y++;
    } else m++;
  }
  return out;
}
const shortMonth = (period: string) => {
  const [y, m] = period.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("en-GB", { month: "short" });
};

/** FR-16: your own competency progress and assessment history (FR-17). */
export function MyProgressPage() {
  const { user } = useAuth();
  const employeeId = user?.employeeId ?? null;
  const assessments = useMyAssessments(employeeId);
  const competencies = useMyCompetencies(employeeId);

  const [dateRange, setDateRange] = useRangeParams("day");
  const history = useMemo(
    () => [...(assessments.data ?? [])].reverse().filter((a) => dateRange === null || inRange(a.assessedDate, dateRange, "day")),
    [assessments.data, dateRange],
  );
  const sorting = useSort(history, {
    date: (a) => a.assessedDate,
    process: (a) => a.processName,
    level: (a) => a.assessedLevel,
  });

  // Level per process at each month end, from the first assessment month to now.
  const chart = useMemo(() => {
    const list = assessments.data ?? [];
    if (list.length === 0) return null;
    const months = monthsBetween(list[0].assessedDate.slice(0, 7), todayIso().slice(0, 7));
    const processes = (competencies.data ?? []).filter((c) => list.some((a) => a.processId === c.processId));
    const data = months.map((period) => {
      const row: Record<string, number | string> = { period, label: shortMonth(period) };
      for (const c of processes) {
        const upTo = list.filter((a) => a.processId === c.processId && a.assessedDate <= `${period}-31`);
        row[`p${c.processId}`] = upTo.length ? upTo[upTo.length - 1].assessedLevel : 0;
      }
      return row;
    });
    return { data, processes };
  }, [assessments.data, competencies.data]);

  if (employeeId === null) return <NotLinked />;
  const improvements = (assessments.data ?? []).filter((a) => a.previousLevel !== null && a.assessedLevel > a.previousLevel).length;
  const levelsGained = (assessments.data ?? []).reduce(
    (s, a) => s + (a.previousLevel !== null && a.assessedLevel > a.previousLevel ? a.assessedLevel - a.previousLevel : 0),
    0,
  );

  return (
    <>
      <PageHeader kicker="SELF-SERVICE" title="My progress" description="How your competency levels have developed, from your supervisor's assessments." />

      <Reveal as="section" className="mb-6 grid gap-4 sm:grid-cols-3">
        <Stat label="Assessments" value={assessments.isPending ? "…" : (assessments.data?.length ?? 0)} />
        <Stat label="Level improvements" value={assessments.isPending ? "…" : improvements} tone={improvements ? "success" : undefined} />
        <Stat label="Levels gained in total" value={assessments.isPending ? "…" : `+${levelsGained}`} tone={levelsGained ? "success" : undefined} />
      </Reveal>

      <Card className="mb-6">
        <CardHeader>
          <CardTitle className="text-lg font-bold">Level over time, by process</CardTitle>
          <CardDescription>Month-end level from your assessments. Dashed line = your target.</CardDescription>
        </CardHeader>
        <CardContent>
          {assessments.isPending || competencies.isPending ? (
            <Skeleton className="h-48 w-full" />
          ) : !chart ? (
            <p className="py-8 text-center text-sm text-muted-foreground">No assessments yet.</p>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {chart.processes.map((c, i) => {
                const color = SERIES[i % SERIES.length];
                return (
                  <figure key={c.processId} className="rounded-lg border p-3">
                    <figcaption className="mb-1 flex items-baseline justify-between gap-2">
                      <span className="flex items-center gap-1.5 text-sm font-semibold">
                        <span className="h-0.5 w-4 rounded" style={{ background: color }} />
                        {c.processName}
                      </span>
                      <span className={cn("text-xs font-semibold tabular-nums", c.currentLevel >= c.targetLevel ? "text-success" : "text-muted-foreground")}>
                        {c.currentLevel} / {c.targetLevel}
                      </span>
                    </figcaption>
                    <ResponsiveContainer width="100%" height={140}>
                      <LineChart data={chart.data} margin={{ top: 10, right: 12, bottom: 0, left: -28 }}>
                        <CartesianGrid vertical={false} stroke="var(--border)" />
                        <XAxis dataKey="label" tick={AXIS} tickLine={false} axisLine={{ stroke: "var(--border)" }} interval={0} />
                        <YAxis domain={[0, 4]} ticks={[0, 1, 2, 3, 4]} tick={AXIS} tickLine={false} axisLine={false} />
                        <ReferenceLine y={c.targetLevel} stroke="var(--muted-foreground)" strokeDasharray="4 4" />
                        <Tooltip
                          cursor={{ stroke: "var(--muted-foreground)", strokeDasharray: "3 3" }}
                          formatter={(v) => [`Level ${v} · ${levelLabel(Number(v))}`, c.processName]}
                          labelFormatter={(_, payload) => String(payload?.[0]?.payload?.period ?? "")}
                          contentStyle={{ borderRadius: 8, borderColor: "var(--border)", fontSize: 12 }}
                        />
                        <Line type="stepAfter" dataKey={`p${c.processId}`} stroke={color} strokeWidth={2} dot={{ r: 3.5, fill: color, strokeWidth: 2, stroke: "#fff" }} />
                      </LineChart>
                    </ResponsiveContainer>
                  </figure>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg font-bold">Assessment history</CardTitle>
          <CardDescription>Newest first. “After action” = reassessment following a development action. Only your own assessments are listed.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="mb-4">
            <DateRangeFilter granularity="day" value={dateRange} onChange={setDateRange} allLabel="All dates" label="Assessment dates" />
          </div>
          <Table className="min-w-[620px] table-fixed">
            <TableHeader>
              <TableRow>
                <RowNumberHead />
                <SortableHead column="date" sort={sorting.sort} onSort={sorting.toggle} className="w-[22%]">
                  Date
                </SortableHead>
                <SortableHead column="process" sort={sorting.sort} onSort={sorting.toggle} className="w-[30%]">
                  Process
                </SortableHead>
                <SortableHead column="level" sort={sorting.sort} onSort={sorting.toggle} className="w-[40%]">
                  Level change
                </SortableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {assessments.isPending ? (
                <LoadingRows columns={4} />
              ) : sorting.sorted.length === 0 ? (
                <EmptyRow columns={4} message="No assessments yet." />
              ) : (
                sorting.sorted.map((a, index) => (
                  <TableRow key={a.assessmentId}>
                    <RowNumberCell index={index} />
                    <TableCell className="tabular-nums">{a.assessedDate}</TableCell>
                    <TableCell className="font-medium">{a.processName}</TableCell>
                    <TableCell>
                      <span className="flex items-center gap-1.5">
                        {a.previousLevel === null ? <span className="text-xs text-muted-foreground">first</span> : <LevelChip level={a.previousLevel} />}
                        <ArrowRight className="size-3.5 text-muted-foreground" />
                        <LevelChip level={a.assessedLevel} />
                        {a.afterAction && <span className="ml-1 text-[11px] font-semibold text-info">after action</span>}
                      </span>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </>
  );
}
