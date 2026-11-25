// Printable report sections (A4, ~680px content width). Static: no hover, no
// scrolling; charts have fixed sizes so they render the same on paper.
import type { ReactNode } from "react";
import { Bar, BarChart, CartesianGrid, LabelList, Line, LineChart, ReferenceLine, XAxis, YAxis } from "recharts";
import type { Competency, Employee, Process } from "@job-planner/shared";
import type { AnalyticsOverview, ProgressReport } from "@job-planner/shared";
import type { ReportCoverage, ReportPlan } from "@/api/reports";
import { gapCellClass, levelStyle, skillGap } from "@/lib/competency";
import { employeeCode } from "@/lib/format";
import { formatPeriod } from "@/lib/period";
import { cn } from "@/lib/utils";
import { actionLabel, statusMeta } from "@/features/planning/labels";
import { Level, Pill } from "./report-bits";

type Progress = ProgressReport;
type Coverage = ReportCoverage;

const SERIES = ["#0284c7", "#059669", "#d97706", "#1e293b"];
const SINGLE = "#0284c7";
const AXIS = { fontSize: 10, fill: "#475569" };
const shortMonth = (period: string) => {
  const [y, m] = period.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("en-GB", { month: "short" });
};

/** A report section broken into measurable parts so the paginator can place it. */
export interface SectionSpec {
  key: string;
  title: string;
  subtitle?: string;
  /** Atomic content shown before the table (KPIs, charts, notes). Never split. */
  intro?: ReactNode;
  /** Optional table: may be split between rows when the section is longer than a page. */
  table?: {
    className: string;
    colgroup?: ReactNode;
    head: ReactNode; // a <tr>
    rows: { key: string | number; node: ReactNode }[]; // each a <tr>
  };
  /** Atomic content after the table (legends, notes). */
  after?: ReactNode;
}

const th = "border-b border-foreground/20 px-2 py-1.5 text-left align-bottom text-[10px] leading-tight font-semibold tracking-wide whitespace-normal text-muted-foreground uppercase";
const td = "border-b border-border px-2 py-1.5 align-middle";

// ---------------------------------------------------------------- summary

/** Latest competency snapshot: today's levels of active employees and processes (not a month-end value). */
export interface LatestSnapshot {
  asOf: string;
  totalGap: number;
  avgLevel: number | null;
  employeeCount: number;
}

export function latestSnapshot(employees: Employee[], processes: Process[], competencies: Competency[], asOf: string): LatestSnapshot {
  const e = new Set(employees.filter((x) => x.isActive).map((x) => x.employeeId));
  const p = new Set(processes.filter((x) => x.isActive).map((x) => x.processId));
  const own = competencies.filter((c) => e.has(c.employeeId) && p.has(c.processId));
  return {
    asOf,
    totalGap: own.reduce((sum, c) => sum + skillGap(c.currentLevel, c.targetLevel), 0),
    avgLevel: own.length ? own.reduce((sum, c) => sum + c.currentLevel, 0) / own.length : null,
    employeeCount: e.size,
  };
}

/** Sum of per-process qualified counts: an employee qualified for several processes is counted once per process. */
export const qualifiedPairs = (qualified: Record<string, number>) => Object.values(qualified).reduce((a, b) => a + b, 0);

export function buildSummary({
  progress,
  coverage,
  plan,
  period,
  latest = null,
}: {
  progress: Progress;
  coverage: Coverage;
  plan: ReportPlan | null;
  period: string;
  latest?: LatestSnapshot | null;
}): SectionSpec {
  const first = progress.months[0];
  const last = progress.months[progress.months.length - 1];
  const hasHistory = progress.months.length > 0;
  const atRisk = coverage.processes.filter((p) => p.atRisk);
  const items = plan?.items ?? [];
  const count = (st: string) => items.filter((i) => i.status === st).length;
  const delta = (d: number, digits = 0) => `${d >= 0 ? "+" : ""}${d.toFixed(digits)}`;
  const endLabel = hasHistory ? `end of ${shortMonth(last.period)} ${last.period.slice(0, 4)}` : "month-end";
  const pairs = hasHistory ? qualifiedPairs(last.qualified) : 0;
  const pairsLabel = `Employee–process qualifications (L${coverage.threshold}+)`;

  const none = { value: "—", note: "No assessment history" };
  const kpis = [
    hasHistory
      ? { label: `Average level, ${endLabel}`, value: `${last.avgLevel.toFixed(2)} / 4`, note: `${delta(last.avgLevel - first.avgLevel, 2)} since ${shortMonth(first.period)}` }
      : { label: "Average level, month-end", ...none },
    hasHistory
      ? { label: `Total skill gap, ${endLabel}`, value: `${last.totalGap} levels`, note: `${delta(last.totalGap - first.totalGap)} since ${shortMonth(first.period)}` }
      : { label: "Total skill gap, month-end", ...none },
    hasHistory
      ? {
          label: `${pairsLabel}, ${endLabel}`,
          value: String(pairs),
          note: `${delta(pairs - qualifiedPairs(first.qualified))} since ${shortMonth(first.period)}. One employee can qualify for several processes.`,
        }
      : { label: pairsLabel, ...none },
    { label: `Processes at backup risk, ${formatPeriod(period)}`, value: `${atRisk.length} of ${coverage.processes.length}`, note: `${atRisk.reduce((sum, p) => sum + p.coverageDeficit, 0)} operators short` },
  ];

  const differs = hasHistory && latest !== null && latest.totalGap !== last.totalGap;
  const findings: string[] = [
    hasHistory
      ? `Month-end values: from ${formatPeriod(first.period)} to ${formatPeriod(last.period)} the average competency level went from ${first.avgLevel.toFixed(2)} to ${last.avgLevel.toFixed(2)} and the total skill gap from ${first.totalGap} to ${last.totalGap} levels.`
      : "No competency assessment history is recorded for the report range yet.",
    ...(latest
      ? [
          `Latest competency snapshot (as of ${latest.asOf}, ${latest.employeeCount} active employees): total skill gap ${latest.totalGap} levels${latest.avgLevel === null ? "" : `, average level ${latest.avgLevel.toFixed(2)}`}.${differs ? ` This differs from the end of ${formatPeriod(last.period)} (${last.totalGap}) because assessments or reassessments were recorded after that month.` : ""}`,
        ]
      : []),
    atRisk.length
      ? `${atRisk.map((p) => `${p.name} (${p.availableQualifiedCount} of ${p.minQualifiedOperators} available)`).join(" and ")} ${atRisk.length === 1 ? "is" : "are"} below the required minimum for ${formatPeriod(period)}.`
      : `All processes meet their minimum qualified operators for ${formatPeriod(period)}.`,
    plan
      ? `The ${formatPeriod(period)} plan recommends ${items.length} actions: ${count("approved")} approved, ${count("modified")} modified, ${count("rejected")} rejected, ${count("pending") + count("needs_review")} awaiting decision.`
      : `No monthly plan has been generated for ${formatPeriod(period)} yet.`,
  ];

  return {
    key: "summary",
    title: "Executive summary",
    subtitle: `Selected planning period ${formatPeriod(period)}. Trend figures are month-end values; the latest snapshot and execution outcomes include everything recorded up to the business date.`,
    intro: (
      <>
        <div className="mb-4 grid grid-cols-4 gap-2">
          {kpis.map((k) => (
            <div key={k.label} className="rounded border px-3 py-2">
              <p className="text-[10px] leading-tight text-muted-foreground">{k.label}</p>
              <p className="mt-0.5 text-[17px] font-extrabold tabular-nums">{k.value}</p>
              <p className="text-[10px] leading-tight text-muted-foreground">{k.note}</p>
            </div>
          ))}
        </div>
        <p className="mb-1 text-[11px] font-semibold">Key findings</p>
        <ul className="list-disc space-y-1 pl-5">
          {findings.map((f) => (
            <li key={f}>{f}</li>
          ))}
        </ul>
      </>
    ),
  };
}


// ---------------------------------------------------------------- progress

export function buildProgress({ progress, period }: { progress: Progress; period?: string }): SectionSpec {
  if (!progress.months.length) return { key: "progress", title: "Progress over time", subtitle: "No competency assessment history is recorded yet." };
  const data = progress.months.map((m) => ({
    ...m,
    label: shortMonth(m.period),
    ...Object.fromEntries(progress.processes.map((p) => [`q${p.processId}`, m.qualified[p.processId] ?? 0])),
  }));
  const qMax = Math.max(1, ...progress.processes.map((p) => p.minQualifiedOperators), ...progress.months.flatMap((m) => Object.values(m.qualified)));

  return {
    key: "progress",
    title: "Progress over time",
    subtitle: `Historical month-end values${period ? ` up to the selected planning month (${formatPeriod(period)})` : ""}, reconstructed from the assessment history. Later assessments are not included here; see the latest snapshot in the summary.`,
    intro: (
      <>
        <div className="mb-4 grid grid-cols-2 gap-4">
          <figure>
            <figcaption className="mb-1 text-[11px] font-semibold">Average competency level at month end (0–4)</figcaption>
            <LineChart width={330} height={170} data={data} margin={{ top: 14, right: 30, bottom: 0, left: -24 }}>
              <CartesianGrid vertical={false} stroke="#e2e8f0" />
              <XAxis dataKey="label" tick={AXIS} tickLine={false} axisLine={{ stroke: "#e2e8f0" }} interval={0} />
              <YAxis domain={[0, 4]} ticks={[0, 1, 2, 3, 4]} tick={AXIS} tickLine={false} axisLine={false} />
              <Line type="monotone" dataKey="avgLevel" stroke={SINGLE} strokeWidth={2} dot={{ r: 3, fill: SINGLE }} isAnimationActive={false}>
                <LabelList dataKey="avgLevel" position="top" style={{ fontSize: 9, fill: "#1e293b" }} formatter={(v) => Number(v).toFixed(2)} />
              </Line>
            </LineChart>
          </figure>
          <figure>
            <figcaption className="mb-1 text-[11px] font-semibold">Total skill gap at month end (levels)</figcaption>
            <BarChart width={330} height={170} data={data} margin={{ top: 14, right: 8, bottom: 0, left: -24 }} barCategoryGap="30%">
              <CartesianGrid vertical={false} stroke="#e2e8f0" />
              <XAxis dataKey="label" tick={AXIS} tickLine={false} axisLine={{ stroke: "#e2e8f0" }} interval={0} />
              <YAxis allowDecimals={false} tick={AXIS} tickLine={false} axisLine={false} />
              <Bar dataKey="totalGap" fill={SINGLE} radius={[4, 4, 0, 0]} maxBarSize={32} isAnimationActive={false}>
                <LabelList dataKey="totalGap" position="top" style={{ fontSize: 9, fill: "#1e293b" }} />
              </Bar>
            </BarChart>
          </figure>
        </div>
        <p className="mb-1 text-[11px] font-semibold">
          Employees qualified per process at month end (level {progress.threshold}+, regardless of leave). Dashed line = required minimum.
        </p>
        <div className="grid grid-cols-4 gap-2">
          {progress.processes.map((p, i) => (
            <figure key={p.processId} className="rounded border p-1.5">
              <figcaption className="mb-0.5 min-h-[2.4em] text-[10px] leading-tight font-semibold">{p.name}</figcaption>
              <LineChart width={150} height={100} data={data} margin={{ top: 6, right: 6, bottom: 0, left: -34 }}>
                <CartesianGrid vertical={false} stroke="#e2e8f0" />
                <XAxis dataKey="label" tick={{ fontSize: 8, fill: "#475569" }} tickLine={false} axisLine={{ stroke: "#e2e8f0" }} interval={0} />
                <YAxis domain={[0, qMax]} allowDecimals={false} tick={{ fontSize: 8, fill: "#475569" }} tickLine={false} axisLine={false} />
                <ReferenceLine y={p.minQualifiedOperators} stroke="#475569" strokeDasharray="3 3" />
                <Line type="monotone" dataKey={`q${p.processId}`} stroke={SERIES[i % SERIES.length]} strokeWidth={2} dot={{ r: 2 }} isAnimationActive={false} />
              </LineChart>
            </figure>
          ))}
        </div>
        {progress.limitations?.length ? (
          <ul className="mt-3 list-disc space-y-0.5 pl-5 text-[10px] text-muted-foreground">
            {progress.limitations.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
        ) : null}
      </>
    ),
  };
}

// ---------------------------------------------------------------- heatmap

/** Short column code for a process ("P01"), so many processes fit across an A4 page. */
const processCode = (p: Process) => `P${String(p.processId).padStart(2, "0")}`;

export function buildHeatmap({
  asOf,
  employees,
  processes: unsorted,
  competencies,
}: {
  asOf?: string;
  employees: Employee[];
  processes: Process[];
  competencies: Competency[];
}): SectionSpec {
  // Columns and legend in code order P01, P02, … (the list may arrive sorted by name).
  const processes = [...unsorted].sort((a, b) => a.processId - b.processId);
  const find = (e: number, p: number) => competencies.find((c) => c.employeeId === e && c.processId === p);
  return {
    key: "heatmap",
    title: "Skill heatmap",
    subtitle: `Latest competency snapshot${asOf ? ` (as of ${asOf})` : ""}: current level per employee and process (process codes are listed below the table); the small figure is the target where above current.`,
    table: {
      className: "w-full table-fixed border-separate border-spacing-0.5 text-[11px]",
      colgroup: (
        <colgroup>
          <col className="w-[24%]" />
          {processes.map((p) => (
            <col key={p.processId} />
          ))}
          <col className="w-14" />
        </colgroup>
      ),
      head: (
        <tr>
          <th className={cn(th, "border-0")}>Employee</th>
          {processes.map((p) => (
            <th key={p.processId} className={cn(th, "border-0 px-0 text-center")} title={p.name}>
              {processCode(p)}
            </th>
          ))}
          <th className={cn(th, "border-0 text-center")}>Gap</th>
        </tr>
      ),
      rows: employees.map((e) => {
        const own = competencies.filter((c) => c.employeeId === e.employeeId && processes.some((p) => p.processId === c.processId));
        const gap = own.reduce((sum, c) => sum + skillGap(c.currentLevel, c.targetLevel), 0);
        return {
          key: e.employeeId,
          node: (
            <tr key={e.employeeId}>
              <td className="px-1 py-0.5">
                <span className="font-semibold">{e.name}</span> <span className="text-[9px] text-muted-foreground">{employeeCode(e.employeeId)}</span>
              </td>
              {processes.map((p) => {
                const c = find(e.employeeId, p.processId);
                return (
                  <td key={p.processId} className="p-0">
                    {c ? (
                      <div className="flex h-7 items-center justify-center gap-1 rounded font-bold" style={levelStyle(c.currentLevel)}>
                        {c.currentLevel}
                        {c.targetLevel > c.currentLevel && <span className="text-[9px] font-semibold opacity-85">→{c.targetLevel}</span>}
                      </div>
                    ) : (
                      <div className="flex h-7 items-center justify-center rounded border border-dashed text-muted-foreground">–</div>
                    )}
                  </td>
                );
              })}
              <td className="p-0">
                <div className={cn("flex h-7 items-center justify-center rounded font-bold", gapCellClass(gap > 2 ? 2 : gap))}>{gap}</div>
              </td>
            </tr>
          ),
        };
      }),
    },
    after: (
      <div className="mt-2 space-y-2 text-[10px] text-muted-foreground">
        <dl className="grid grid-cols-2 gap-x-6 gap-y-0.5">
          {processes.map((p) => (
            <div key={p.processId} className="flex gap-2">
              <dt className="w-7 shrink-0 font-semibold text-foreground">{processCode(p)}</dt>
              <dd>{p.name}</dd>
            </div>
          ))}
        </dl>
        <p className="flex flex-wrap items-center gap-3">
          {[0, 1, 2, 3, 4].map((l) => (
            <span key={l} className="flex items-center gap-1">
              <Level level={l} /> {["Not required", "Basic", "With support", "Independent", "Can train"][l]}
            </span>
          ))}
        </p>
      </div>
    ),
  };
}

// ---------------------------------------------------------------- training gaps

export function buildTrainingGaps({
  asOf,
  employees,
  processes,
  competencies,
  coverage,
}: {
  asOf?: string;
  employees: Employee[];
  processes: Process[];
  competencies: Competency[];
  coverage: Coverage;
}): SectionSpec {
  const rows = competencies
    .map((c) => ({
      c,
      e: employees.find((x) => x.employeeId === c.employeeId),
      p: processes.find((x) => x.processId === c.processId),
      gap: skillGap(c.currentLevel, c.targetLevel),
    }))
    .filter((r) => r.e && r.p && r.gap > 0)
    .sort((a, b) => b.gap - a.gap || b.p!.criticalityRating - a.p!.criticalityRating || a.e!.name.localeCompare(b.e!.name));
  const atRisk = (processId: number) => coverage.processes.find((x) => x.processId === processId)?.atRisk ?? false;

  return {
    key: "gaps",
    title: "Training gaps",
    subtitle: `Latest competency snapshot${asOf ? ` (as of ${asOf})` : ""}: ${rows.length} open gaps, ${rows.reduce((sum, r) => sum + r.gap, 0)} levels in total. Gap = max(0, target − current). Crit. = process criticality (1–5).`,
    table: {
      className: "w-full table-fixed border-collapse text-[11px]",
      colgroup: (
        <colgroup>
          <col className="w-8" />
          <col className="w-[24%]" />
          <col className="w-[22%]" />
          <col />
          <col />
          <col />
          <col />
          <col className="w-[15%]" />
        </colgroup>
      ),
      head: (
        <tr>
          <th className={th}>#</th>
          <th className={th}>Employee</th>
          <th className={th}>Process</th>
          <th className={cn(th, "text-center")}>Current</th>
          <th className={cn(th, "text-center")}>Target</th>
          <th className={cn(th, "text-center")}>Gap</th>
          <th className={cn(th, "text-center")} title="Process criticality (1–5)">Crit.</th>
          <th className={th}>Backup status</th>
        </tr>
      ),
      rows: rows.map((r, i) => ({
        key: r.c.competencyId,
        node: (
          <tr key={r.c.competencyId}>
            <td className={cn(td, "text-muted-foreground tabular-nums")}>{i + 1}</td>
            <td className={td}>
              <span className="font-semibold">{r.e!.name}</span> <span className="text-[9px] text-muted-foreground">{employeeCode(r.e!.employeeId)}</span>
            </td>
            <td className={td}>{r.p!.name}</td>
            <td className={cn(td, "text-center")}>
              <Level level={r.c.currentLevel} />
            </td>
            <td className={cn(td, "text-center")}>
              <Level level={r.c.targetLevel} />
            </td>
            <td className={cn(td, "text-center")}>
              <Pill className={gapCellClass(r.gap)}>+{r.gap}</Pill>
            </td>
            <td className={cn(td, "text-center tabular-nums")}>{r.p!.criticalityRating}/5</td>
            <td className={td}>
              {atRisk(r.p!.processId) ? <Pill className="bg-danger-soft text-danger">At risk</Pill> : <span className="text-muted-foreground">Covered</span>}
            </td>
          </tr>
        ),
      })),
    },
  };
}

// ---------------------------------------------------------------- backup risk

export function buildBackupRisk({ coverage, period }: { coverage: Coverage; period: string }): SectionSpec {
  const rows = [...coverage.processes].sort((a, b) => Number(b.atRisk) - Number(a.atRisk) || b.coverageDeficit - a.coverageDeficit);
  return {
    key: "risk",
    title: "Process backup risk",
    subtitle: `${formatPeriod(period)} availability with the latest competency levels. ${coverage.basis} Crit. = process criticality (1–5).`,
    table: {
      className: "w-full table-fixed border-collapse text-[11px]",
      colgroup: (
        <colgroup>
          <col className="w-[20%]" />
          <col className="w-[8%]" />
          <col className="w-[10%]" />
          <col className="w-[10%]" />
          <col className="w-[10%]" />
          <col className="w-[8%]" />
          <col className="w-[12%]" />
          <col className="w-[22%]" />
        </colgroup>
      ),
      head: (
        <tr>
          <th className={th}>Process</th>
          <th className={cn(th, "text-center")} title="Process criticality (1–5)">Crit.</th>
          <th className={cn(th, "text-center")}>Required</th>
          <th className={cn(th, "text-center")}>Qualified</th>
          <th className={cn(th, "text-center")}>Available</th>
          <th className={cn(th, "text-center")}>Deficit</th>
          <th className={th}>Status</th>
          <th className={th}>Nearly qualified (L{coverage.threshold - 1})</th>
        </tr>
      ),
      rows: rows.map((p) => ({
        key: p.processId,
        node: (
          <tr key={p.processId}>
            <td className={cn(td, "font-semibold")}>{p.name}</td>
            <td className={cn(td, "text-center tabular-nums")}>{p.criticalityRating}/5</td>
            <td className={cn(td, "text-center tabular-nums")}>{p.minQualifiedOperators}</td>
            <td className={cn(td, "text-center tabular-nums")}>{p.qualifiedCount}</td>
            <td className={cn(td, "text-center tabular-nums")}>{p.availableQualifiedCount}</td>
            <td className={cn(td, "text-center font-bold tabular-nums", p.coverageDeficit ? "text-danger" : "text-muted-foreground")}>{p.coverageDeficit}</td>
            <td className={td}>
              <Pill className={p.atRisk ? "bg-danger-soft text-danger" : "bg-success-soft text-success"}>{p.atRisk ? "At risk" : "Covered"}</Pill>
            </td>
            <td className={cn(td, "text-[10px] text-muted-foreground")}>{p.nearlyQualified.map((x) => x.name).join(", ") || "—"}</td>
          </tr>
        ),
      })),
    },
  };
}

// ---------------------------------------------------------------- recommendations

export function buildRecommendations({ plan, period }: { plan: ReportPlan | null; period: string }): SectionSpec {
  const subtitle = plan
    ? `${formatPeriod(period)} plan generated ${plan.generatedDate}${plan.status ? ` (${plan.status.replace("_", " ")})` : ""}: ${plan.items.length} selected, ${plan.excludedCount} not selected. Ranked by priority score.`
    : `No plan generated for ${formatPeriod(period)}.`;
  if (!plan || plan.items.length === 0) return { key: "recommendations", title: "Monthly recommendations", subtitle };
  return {
    key: "recommendations",
    title: "Monthly recommendations",
    subtitle,
    table: {
      className: "w-full table-fixed border-collapse text-[11px]",
      colgroup: (
        <colgroup>
          <col className="w-12" />
          <col className="w-[17%]" />
          <col className="w-[18%]" />
          <col className="w-[14%]" />
          <col className="w-[12%]" />
          <col className="w-[8%]" />
          <col />
        </colgroup>
      ),
      head: (
        <tr>
          <th className={th}>Rank</th>
          <th className={th}>Employee</th>
          <th className={th}>Process</th>
          <th className={th}>Action</th>
          <th className={cn(th, "text-center")}>Level</th>
          <th className={cn(th, "text-right")}>Score</th>
          <th className={th}>Decision</th>
        </tr>
      ),
      rows: plan.items.map((item) => {
        const c = item.candidate;
        const modified = item.effectiveActionType !== c.actionType;
        return {
          key: item.planItemId,
          node: (
            <tr key={item.planItemId}>
              <td className={cn(td, "font-bold tabular-nums")}>#{item.rank}</td>
              <td className={td}>
                <span className="font-semibold">{c.employeeName}</span> <span className="text-[9px] text-muted-foreground">{employeeCode(c.employeeId)}</span>
              </td>
              <td className={td}>{c.processName}</td>
              <td className={td}>
                {actionLabel[item.effectiveActionType]}
                {modified && <span className="ml-1 text-[9px] text-muted-foreground line-through">{actionLabel[c.actionType]}</span>}
                {!modified && c.trainerName && <span className="block text-[9px] text-muted-foreground">with {c.trainerName}</span>}
              </td>
              <td className={cn(td, "text-center whitespace-nowrap")}>
                <Level level={c.currentLevel} /> → <Level level={c.targetLevel} />
              </td>
              <td className={cn(td, "text-right tabular-nums")}>{c.priorityScore.toFixed(3)}</td>
              <td className={td}>
                <Pill className={statusMeta[item.status].className}>{statusMeta[item.status].label}</Pill>
                {item.decisionNote && <span className="mt-0.5 block text-[9px] text-muted-foreground">“{item.decisionNote}”</span>}
              </td>
            </tr>
          ),
        };
      }),
    },
  };
}

// ---------------------------------------------------------------- execution (FR-39, FR-40)

const pct = (n: number | null) => (n === null ? "—" : `${Math.round(n * 100)}%`);

/** Execution and verified competency changes of the period's finalised plan (counts only). */
export function buildExecution({ overview, period }: { overview: AnalyticsOverview; period: string }): SectionSpec {
  const e = overview.execution;
  const r = overview.reassessment;
  const subtitle =
    e.executable === 0
      ? `${formatPeriod(period)}: no finalised plan actions to execute. ${overview.notes.join(" ")}`
      : `${formatPeriod(period)} plan: outcomes recorded to date, including any dated after the planning month. Only a reassessment changes a competency level.`;
  if (e.executable === 0) return { key: "execution", title: "Execution and reassessment", subtitle };
  const rows: [string, (typeof e.byActionType)["training"]][] = [
    ["Training", e.byActionType.training],
    ["Job rotation", e.byActionType.job_rotation],
  ];
  return {
    key: "execution",
    title: "Execution and reassessment",
    subtitle,
    intro: (
      <div className="mb-3 grid grid-cols-4 gap-2">
        {[
          { label: "Accepted actions", value: String(e.executable), note: `${e.notTracked} not yet tracked` },
          { label: "Completed", value: String(e.completed), note: `${pct(e.completionRate)} of accepted actions` },
          { label: "In progress / scheduled", value: `${e.in_progress} / ${e.scheduled}`, note: `${e.not_completed} not completed` },
          { label: "Verified improvements", value: String(r.improved), note: `${r.reassessed} reassessed · ${r.unchanged} unchanged · ${r.declined} lower` },
        ].map((k) => (
          <div key={k.label} className="rounded border px-3 py-2">
            <p className="text-[10px] text-muted-foreground">{k.label}</p>
            <p className="text-[17px] font-extrabold tabular-nums">{k.value}</p>
            <p className="text-[10px] text-muted-foreground">{k.note}</p>
          </div>
        ))}
      </div>
    ),
    table: {
      className: "w-full table-fixed border-collapse text-[11px]",
      head: (
        <tr>
          <th className={th}>Action type</th>
          <th className={cn(th, "text-center")}>Accepted</th>
          <th className={cn(th, "text-center")}>Completed</th>
          <th className={cn(th, "text-center")}>Reassessed</th>
          <th className={cn(th, "text-center")}>Improved</th>
        </tr>
      ),
      rows: rows.map(([label, o]) => ({
        key: label,
        node: (
          <tr key={label}>
            <td className={cn(td, "font-semibold")}>{label}</td>
            <td className={cn(td, "text-center tabular-nums")}>{o.executable}</td>
            <td className={cn(td, "text-center tabular-nums")}>{o.completed}</td>
            <td className={cn(td, "text-center tabular-nums")}>{o.reassessed}</td>
            <td className={cn(td, "text-center tabular-nums")}>{o.improved}</td>
          </tr>
        ),
      })),
    },
  };
}
