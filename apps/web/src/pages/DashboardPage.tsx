import { ArrowUpRight, CalendarDays, CircleCheck, ShieldCheck, Target, TrendingUp, Users } from "lucide-react";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/PageHeader";
import { SyntheticDataNotice } from "@/components/SyntheticDataNotice";
import { CoverageRow } from "@/components/dashboard/CoverageRow";
import { MetricCard } from "@/components/dashboard/MetricCard";
import { initials } from "@/lib/format";
import { cn } from "@/lib/utils";
import { RowNumberCell, RowNumberHead } from "@/components/crud/kit";
import { SortableHead } from "@/components/crud/SortableHead";
import { useSort } from "@/components/crud/sorting";
import { Reveal } from "@/components/motion/Motion";
import { authMode } from "@/api/auth";
import { LiveDashboard } from "./LiveDashboard";

// Synthetic illustrative data only. Moves to the mock API when the
// Gap & Coverage module (FR-23 to FR-25) is built.
const employees = [
  { name: "Ahmad Faiz", department: "Assembly", process: "Welding", current: 2, target: 3 },
  { name: "Nur Aisyah", department: "Quality", process: "Inspection", current: 3, target: 4 },
  { name: "Daniel Lee", department: "Machining", process: "CNC operation", current: 1, target: 3 },
  { name: "Siti Aminah", department: "Assembly", process: "Assembly", current: 2, target: 3 },
];

const coverage = [
  { process: "Welding", coverage: 60, qualified: 3, required: 5 },
  { process: "CNC operation", coverage: 35, qualified: 2, required: 6 },
  { process: "Quality inspection", coverage: 85, qualified: 6, required: 7 },
  { process: "Assembly", coverage: 100, qualified: 5, required: 5 },
];

const workflow = [
  { step: "01", title: "Competency assessment", detail: "Current and target skill levels", tag: "Foundation", done: true },
  { step: "02", title: "Gap & coverage analysis", detail: "Identify development priorities", tag: "Analysis" },
  { step: "03", title: "Recommendation review", detail: "Constraint checks and supervisor decision", tag: "Decision" },
  { step: "04", title: "Execution & reassessment", detail: "Record outcomes and update competency", tag: "Follow-up" },
];

const principles = [
  { icon: TrendingUp, tone: "bg-info-soft text-info", title: "Weighted prioritisation", detail: "Gap, backup risk, criticality and operational need" },
  { icon: CircleCheck, tone: "bg-warning-soft text-warning", title: "Constraint validation", detail: "Feasibility checks before selection" },
  { icon: ShieldCheck, tone: "bg-success-soft text-success", title: "Supervisor oversight", detail: "Approve, modify or reject recommendations" },
];

/** API mode: live figures from PostgreSQL and the planning engine. Mock mode: the illustrative overview. */
export function DashboardPage() {
  return authMode === "api" ? <LiveDashboard /> : <IllustrativeDashboard />;
}

function IllustrativeDashboard() {
  const atRisk = coverage.filter((c) => c.coverage < 70).length;
  const sorting = useSort(employees, {
    name: (e) => e.name,
    department: (e) => e.department,
    process: (e) => e.process,
    level: (e) => e.current,
    gap: (e) => Math.max(0, e.target - e.current),
  });

  return (
    <>
      <PageHeader
        kicker="WORKFORCE DEVELOPMENT"
        title="Operational overview"
        description="Monitor competency readiness, identify development needs and review workforce coverage."
        actions={
          <div className="flex items-center gap-3 rounded-lg border bg-card px-4 py-2.5">
            <CalendarDays className="size-5 text-accent-foreground" />
            <div className="leading-tight">
              <p className="text-[11px] font-semibold tracking-wider text-muted-foreground">PLANNING PERIOD</p>
              <p className="text-sm font-semibold">Monthly overview</p>
            </div>
          </div>
        }
      />

      <SyntheticDataNotice />

      <Reveal as="section" aria-label="Workforce summary" className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="Employees in pilot" value="48" note="Illustrative pilot headcount" icon={Users} tone="info" />
        <MetricCard label="Identified skill gaps" value="26" note="Across sample competency records" icon={Target} tone="danger" />
        <MetricCard label="Processes at risk" value="08" note="Illustrative coverage indicators" icon={ShieldCheck} tone="warning" />
        <MetricCard label="Planned development" value="12" note="Sample monthly actions" icon={CalendarDays} tone="success" />
      </Reveal>

      <section className="mb-6 grid gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader>
            <p className="text-[11px] font-bold tracking-[0.14em] text-accent-foreground">COMPETENCY MONITORING</p>
            <CardTitle className="text-lg font-bold">Employee development needs</CardTitle>
            <CardDescription>Sample employees with a current-to-target competency gap</CardDescription>
            <CardAction>
              <Button variant="outline" size="sm" disabled>
                View employee list <ArrowUpRight />
              </Button>
            </CardAction>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <RowNumberHead />
                  <SortableHead column="name" sort={sorting.sort} onSort={sorting.toggle}>
              Employee
            </SortableHead>
                  <SortableHead column="department" sort={sorting.sort} onSort={sorting.toggle}>
              Department
            </SortableHead>
                  <SortableHead column="process" sort={sorting.sort} onSort={sorting.toggle}>
              Process
            </SortableHead>
                  <SortableHead column="level" sort={sorting.sort} onSort={sorting.toggle}>
              Level
            </SortableHead>
                  <SortableHead column="gap" sort={sorting.sort} onSort={sorting.toggle}>
              Skill gap
            </SortableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sorting.sorted.map((e, index) => {
                  const gap = Math.max(0, e.target - e.current);
                  return (
                    <TableRow key={e.name}>
                      <RowNumberCell index={index} />
                      <TableCell>
                        <div className="flex items-center gap-2.5">
                          <span className="grid size-8 place-items-center rounded-full bg-secondary text-xs font-semibold">
                            {initials(e.name)}
                          </span>
                          <span className="font-semibold">{e.name}</span>
                        </div>
                      </TableCell>
                      <TableCell>{e.department}</TableCell>
                      <TableCell>{e.process}</TableCell>
                      <TableCell>
                        <span className="font-semibold">{e.current}</span>
                        <span className="text-muted-foreground"> / {e.target}</span>
                      </TableCell>
                      <TableCell>
                        <span
                          className={cn(
                            "rounded-full px-2.5 py-0.5 text-xs font-semibold select-none",
                            gap >= 2 ? "bg-danger-soft text-danger" : "bg-warning-soft text-warning",
                          )}
                        >
                          {gap > 0 ? `+${gap} levels` : "On target"}
                        </span>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
            <p className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
              <span className="size-1.5 rounded-full bg-info" />
              Competency scale: 0–4 · Gap = max(0, target − current)
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <p className="text-[11px] font-bold tracking-[0.14em] text-accent-foreground">OPERATIONAL RESILIENCE</p>
            <CardTitle className="text-lg font-bold">Backup coverage</CardTitle>
            <CardDescription>Illustrative qualified-operator coverage by process</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="flex items-center gap-6 rounded-lg bg-muted px-4 py-3">
              <div>
                <p className="font-data text-2xl font-extrabold">{coverage.length}</p>
                <p className="text-xs text-muted-foreground">Sample processes</p>
              </div>
              <div className="h-10 w-px bg-border" />
              <div>
                <p className="font-data text-2xl font-extrabold text-danger">{atRisk}</p>
                <p className="text-xs text-muted-foreground">Need attention</p>
              </div>
            </div>
            {coverage.map((c) => (
              <CoverageRow key={c.process} {...c} />
            ))}
            <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-danger" /> Below 70% coverage
              </span>
              <span className="flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-success" /> 70% and above
              </span>
            </div>
          </CardContent>
        </Card>
      </section>

      <section className="grid gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader>
            <p className="text-[11px] font-bold tracking-[0.14em] text-accent-foreground">PLANNING WORKFLOW</p>
            <CardTitle className="text-lg font-bold">Development planning cycle</CardTitle>
            <CardDescription>The decision-support process from assessment to reassessment</CardDescription>
          </CardHeader>
          <CardContent>
            <ol className="grid gap-3 sm:grid-cols-2">
              {workflow.map((w) => (
                <li
                  key={w.step}
                  className={cn(
                    "flex items-start gap-3 rounded-lg border p-3",
                    w.done && "border-success/30 bg-success-soft/50",
                  )}
                >
                  <span
                    className={cn(
                      "grid size-8 shrink-0 place-items-center rounded-md text-xs font-bold",
                      w.done ? "bg-success text-white" : "bg-secondary",
                    )}
                  >
                    {w.step}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold">{w.title}</p>
                    <p className="text-xs text-muted-foreground">{w.detail}</p>
                  </div>
                  <span className="text-[11px] font-semibold text-muted-foreground">{w.tag}</span>
                </li>
              ))}
            </ol>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <p className="text-[11px] font-bold tracking-[0.14em] text-accent-foreground">PLANNING PRINCIPLES</p>
            <CardTitle className="text-lg font-bold">Transparent by design</CardTitle>
            <CardDescription>Recommendations are intended to be explainable and reviewable by supervisors.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {principles.map((p) => (
              <div key={p.title} className="flex items-start gap-3">
                <span className={cn("grid size-8 shrink-0 place-items-center rounded-md", p.tone)}>
                  <p.icon className="size-4" />
                </span>
                <div>
                  <p className="text-sm font-semibold">{p.title}</p>
                  <p className="text-xs text-muted-foreground">{p.detail}</p>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </section>
    </>
  );
}
