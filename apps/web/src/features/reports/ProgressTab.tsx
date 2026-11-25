import { useState, type ReactNode } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from "recharts";
import { Table2, TrendingDown, TrendingUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DateRangeFilter } from "@/components/DateRangeFilter";
import { useProgress } from "@/api/queries";
import { useRangeParams } from "@/lib/period-param";
import type { ProgressPoint as ProgressMonth } from "@job-planner/shared";
import { cn } from "@/lib/utils";
import { AnimatedValue, Reveal } from "@/components/motion/Motion";

// Validated categorical order (dataviz palette: blue, orange, aqua, yellow; adjacent-pair CVD ΔE ≥ 9).
// Aqua and yellow are < 3:1 on white, so every line is direct-labelled and a table view exists.
/** The API reporting window (apps/api/src/services/analytics.ts MAX_PROGRESS_MONTHS). */
const MAX_PROGRESS_MONTHS = 24;
const SERIES = ["#0284c7", "#059669", "#d97706", "#1e293b"];
const SINGLE = "#0284c7";
const AXIS = { fontSize: 12, fill: "var(--muted-foreground)" };

const shortMonth = (period: string) => {
  const [y, m] = period.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("en-GB", { month: "short" });
};
const longMonth = (period: string) => {
  const [y, m] = period.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
};

/** FR-45: Progress Dashboard: competency and development progress over time, for a chosen range of months. */
export function ProgressTab() {
  const [range, setRange] = useRangeParams("month");
  const progress = useProgress(range);
  return (
    <div className="space-y-4">
      <DateRangeFilter granularity="month" value={range} onChange={setRange} allLabel="Default (last 6 months)" maxMonths={MAX_PROGRESS_MONTHS} label="Progress months" />
      <ProgressBody progress={progress} />
    </div>
  );
}

function ProgressBody({ progress }: { progress: ReturnType<typeof useProgress> }) {
  const [asTable, setAsTable] = useState(false);

  if (progress.isPending) return <Skeleton className="h-[520px] w-full rounded-xl" />;
  if (progress.isError)
    return (
      <Card>
        <CardContent className="py-10 text-center text-sm text-destructive">{progress.error.message}</CardContent>
      </Card>
    );
  const data = progress.data!;
  const months = data.months;
  if (months.length === 0)
    return (
      <Card>
        <CardContent className="py-12 text-center text-sm text-muted-foreground">
          There is no competency history for these months. Months before the first recorded assessment, and months after the current month, are not shown.
        </CardContent>
      </Card>
    );
  const first = months[0];
  const last = months[months.length - 1];
  const qualifiedTotal = (m: ProgressMonth) => Object.values(m.qualified).reduce((a, b) => a + b, 0);
  // Same y-scale for every small multiple so processes compare honestly.
  const qualifiedMax = Math.max(
    ...data.processes.map((p) => p.minQualifiedOperators),
    ...months.flatMap((m) => Object.values(m.qualified)),
    1,
  );
  const chartData = months.map((m) => ({
    ...m,
    label: shortMonth(m.period),
    ...Object.fromEntries(data.processes.map((p) => [`q${p.processId}`, m.qualified[p.processId] ?? 0])),
  }));

  return (
    <div className="space-y-6">
      <Reveal as="section" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi
          label="Average competency level"
          value={last.avgLevel.toFixed(2)}
          suffix="/ 4"
          delta={last.avgLevel - first.avgLevel}
          deltaText={(d) => `${d >= 0 ? "+" : ""}${d.toFixed(2)} since ${shortMonth(first.period)}`}
          goodWhenUp
        />
        <Kpi
          label="Total skill gap"
          value={String(last.totalGap)}
          suffix="levels"
          delta={last.totalGap - first.totalGap}
          deltaText={(d) => `${d > 0 ? "+" : ""}${d} since ${shortMonth(first.period)}`}
          goodWhenUp={false}
        />
        <Kpi
          label={`Employee–process qualifications (level ${data.threshold}+)`}
          value={String(qualifiedTotal(last))}
          suffix="pairs (an employee can qualify for several processes)"
          delta={qualifiedTotal(last) - qualifiedTotal(first)}
          deltaText={(d) => `${d >= 0 ? "+" : ""}${d} since ${shortMonth(first.period)}`}
          goodWhenUp
        />
        <Kpi
          label="Assessments recorded"
          value={String(months.reduce((s, m) => s + m.assessments, 0))}
          suffix={`since ${shortMonth(first.period)}`}
          note={`${months.reduce((s, m) => s + m.improvements, 0)} level improvements · ${months.reduce((s, m) => s + m.actionsCompleted, 0)} actions completed`}
        />
      </Reveal>

      {data.limitations && data.limitations.length > 0 && (
        <ul className="list-disc space-y-0.5 rounded-lg border bg-card px-4 py-2.5 pl-8 text-xs text-muted-foreground" aria-label="How these figures are calculated">
          {data.limitations.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
      )}

      <div className="flex justify-end">
        <Button variant="outline" size="sm" onClick={() => setAsTable((t) => !t)} aria-pressed={asTable}>
          <Table2 />
          {asTable ? "Show charts" : "Show as table"}
        </Button>
      </div>

      {asTable ? (
        <ProgressTable months={months} processes={data.processes} />
      ) : (
        <div className="grid gap-6 xl:grid-cols-2">
          <ChartCard title="Average competency level" description="All active employee–process pairs, at month end (0–4).">
            <ResponsiveContainer width="100%" height={260}>
              <LineChart data={chartData} margin={{ top: 16, right: 44, bottom: 0, left: -12 }}>
                <CartesianGrid vertical={false} stroke="var(--border)" />
                <XAxis dataKey="label" tick={AXIS} tickLine={false} axisLine={{ stroke: "var(--border)" }} />
                <YAxis domain={[0, 4]} ticks={[0, 1, 2, 3, 4]} tick={AXIS} tickLine={false} axisLine={false} />
                <Tooltip cursor={{ stroke: "var(--muted-foreground)", strokeDasharray: "3 3" }} content={(p) => <ChartTooltip {...p} format={(v) => Number(v).toFixed(2)} />} />
                <Line type="monotone" dataKey="avgLevel" name="Average level" stroke={SINGLE} strokeWidth={2} dot={{ r: 4, fill: SINGLE, strokeWidth: 2, stroke: "#fff" }} activeDot={{ r: 6 }}>
                  <LabelList dataKey="avgLevel" position="top" content={lastPointLabel(chartData.length, (v) => Number(v).toFixed(2))} />
                </Line>
              </LineChart>
            </ResponsiveContainer>
          </ChartCard>

          <ChartCard title="Total skill gap" description="Sum of max(0, target − level) at month end. Lower is better.">
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={chartData} margin={{ top: 16, right: 8, bottom: 0, left: -12 }} barCategoryGap="30%">
                <CartesianGrid vertical={false} stroke="var(--border)" />
                <XAxis dataKey="label" tick={AXIS} tickLine={false} axisLine={{ stroke: "var(--border)" }} />
                <YAxis allowDecimals={false} tick={AXIS} tickLine={false} axisLine={false} />
                <Tooltip cursor={{ fill: "var(--muted)" }} content={(p) => <ChartTooltip {...p} format={(v) => `${v} levels`} />} />
                <Bar dataKey="totalGap" name="Total skill gap" fill={SINGLE} radius={[4, 4, 0, 0]} maxBarSize={44}>
                  <LabelList dataKey="totalGap" position="top" style={{ fontSize: 12, fill: "var(--foreground)" }} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>

          <ChartCard
            className="xl:col-span-2"
            title={`Qualified operators per process (level ${data.threshold}+)`}
            description="Everyone qualified at month end, regardless of leave (the Backup risk report counts only available operators). One chart per process on the same scale; dashed line = required minimum."
          >
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {data.processes.map((p, i) => {
                const color = SERIES[i % SERIES.length];
                const now = last.qualified[p.processId] ?? 0;
                const below = now < p.minQualifiedOperators;
                return (
                  <figure key={p.processId} className="rounded-lg border p-3">
                    <figcaption className="mb-1 flex items-baseline justify-between gap-2">
                      <span className="flex items-center gap-1.5 text-sm font-semibold">
                        <span className="h-0.5 w-4 rounded" style={{ background: color }} />
                        {p.name}
                      </span>
                      <span className={cn("text-xs font-semibold tabular-nums", below ? "text-danger" : "text-success")}>
                        {now} / {p.minQualifiedOperators} {below ? "below min" : "meets min"}
                      </span>
                    </figcaption>
                    <ResponsiveContainer width="100%" height={150}>
                      <LineChart data={chartData} margin={{ top: 10, right: 12, bottom: 0, left: -28 }}>
                        <CartesianGrid vertical={false} stroke="var(--border)" />
                        <XAxis dataKey="label" tick={{ ...AXIS, fontSize: 11 }} tickLine={false} axisLine={{ stroke: "var(--border)" }} interval={0} />
                        <YAxis domain={[0, qualifiedMax]} allowDecimals={false} tick={{ ...AXIS, fontSize: 11 }} tickLine={false} axisLine={false} />
                        <ReferenceLine
                          y={p.minQualifiedOperators}
                          stroke="var(--muted-foreground)"
                          strokeDasharray="4 4"
                          label={{ value: "min", position: "insideTopLeft", fontSize: 10, fill: "var(--muted-foreground)" }}
                        />
                        <Tooltip
                          cursor={{ stroke: "var(--muted-foreground)", strokeDasharray: "3 3" }}
                          content={(t) => <ChartTooltip {...t} format={(v) => `${v} of ${p.minQualifiedOperators} required`} />}
                        />
                        <Line
                          type="monotone"
                          dataKey={`q${p.processId}`}
                          name={p.name}
                          stroke={color}
                          strokeWidth={2}
                          dot={{ r: 4, fill: color, strokeWidth: 2, stroke: "#fff" }}
                          activeDot={{ r: 6 }}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </figure>
                );
              })}
            </div>
          </ChartCard>
        </div>
      )}
      <p className="text-xs text-muted-foreground">
        Derived from the assessment history, monthly plans and execution records (no separate progress table, FYP1 §3.5).
        Levels before an employee's first assessment count as 0.
      </p>
    </div>
  );
}

function Kpi({
  label,
  value,
  suffix,
  delta,
  deltaText,
  goodWhenUp,
  note,
}: {
  label: string;
  value: string;
  suffix: string;
  delta?: number;
  deltaText?: (d: number) => string;
  goodWhenUp?: boolean;
  note?: string;
}) {
  const good = delta === undefined || delta === 0 ? null : goodWhenUp ? delta > 0 : delta < 0;
  const Icon = delta !== undefined && delta < 0 ? TrendingDown : TrendingUp;
  return (
    <Card size="sm">
      <CardContent>
        <p className="text-sm text-muted-foreground">{label}</p>
        <p className="mt-1">
          <span className="font-heading text-3xl font-extrabold tabular-nums">
            <AnimatedValue text={value} />
          </span>
          <span className="ml-1.5 text-sm text-muted-foreground">{suffix}</span>
        </p>
        {delta !== undefined && deltaText && (
          <p className={cn("mt-1 flex items-center gap-1 text-xs font-semibold", good === null ? "text-muted-foreground" : good ? "text-success" : "text-danger")}>
            <Icon className="size-3.5" />
            {deltaText(delta)}
          </p>
        )}
        {note && <p className="mt-1 text-xs text-muted-foreground">{note}</p>}
      </CardContent>
    </Card>
  );
}

function ChartCard({
  title,
  description,
  className,
  children,
}: {
  title: string;
  description: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle className="text-base font-bold">{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

function ChartTooltip({ active, payload, label, format }: TooltipContentProps & { format?: (v: unknown) => string }) {
  if (!active || !payload?.length) return null;
  const period = (payload[0]?.payload as { period?: string } | undefined)?.period;
  return (
    <div className="rounded-lg border bg-popover px-3 py-2 text-xs shadow-md">
      <p className="mb-1 font-semibold">{period ? longMonth(period) : label}</p>
      {payload.map((entry) => (
        <p key={String(entry.dataKey)} className="flex items-center gap-2">
          <span className="size-2.5 rounded-full" style={{ background: entry.color }} />
          <span className="text-muted-foreground">{entry.name}</span>
          <span className="ml-auto pl-3 font-semibold tabular-nums">{format ? format(entry.value) : entry.value}</span>
        </p>
      ))}
    </div>
  );
}

/** Renders a label only on the last point of a line (selective direct labelling). */
function lastPointLabel(count: number, text: (value: unknown) => string, offsetY = 0) {
  return function LastLabel(props: { index?: number; x?: number | string; y?: number | string; value?: unknown }) {
    if (props.index !== count - 1) return null;
    return (
      <text x={Number(props.x) + 8} y={Number(props.y) + offsetY} dy={4} fontSize={12} fill="var(--foreground)">
        {text(props.value)}
      </text>
    );
  };
}

function ProgressTable({
  months,
  processes,
}: {
  months: ProgressMonth[];
  processes: { processId: number; name: string }[];
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base font-bold">Progress by month</CardTitle>
        <CardDescription>Same data as the charts.</CardDescription>
      </CardHeader>
      <CardContent>
        <Table className="min-w-[860px]">
          <TableHeader>
            <TableRow>
              <TableHead>Month</TableHead>
              <TableHead className="text-center">Avg level</TableHead>
              <TableHead className="text-center">Total gap</TableHead>
              {processes.map((p) => (
                <TableHead key={p.processId} className="text-center">
                  Qualified · {p.name}
                </TableHead>
              ))}
              <TableHead className="text-center">Assessments</TableHead>
              <TableHead className="text-center">Improvements</TableHead>
              <TableHead className="text-center">Actions completed</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {months.map((m) => (
              <TableRow key={m.period}>
                <TableCell className="font-semibold">{longMonth(m.period)}</TableCell>
                <TableCell className="text-center tabular-nums">{m.avgLevel.toFixed(2)}</TableCell>
                <TableCell className="text-center tabular-nums">{m.totalGap}</TableCell>
                {processes.map((p) => (
                  <TableCell key={p.processId} className="text-center tabular-nums">
                    {m.qualified[p.processId] ?? 0}
                  </TableCell>
                ))}
                <TableCell className="text-center tabular-nums">{m.assessments}</TableCell>
                <TableCell className="text-center tabular-nums">{m.improvements}</TableCell>
                <TableCell className="text-center tabular-nums">{m.actionsCompleted}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
