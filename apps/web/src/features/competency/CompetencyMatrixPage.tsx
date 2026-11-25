import { useMemo, useState } from "react";
import { ClipboardCheck } from "lucide-react";
import type { Competency, Employee, Process } from "@job-planner/shared";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/components/PageHeader";
import { SyntheticDataNotice } from "@/components/SyntheticDataNotice";
import { AssessmentDialog } from "@/components/competency/AssessmentDialog";
import { HeatmapLegend, SkillHeatmap, type HeatmapMode } from "@/components/competency/SkillHeatmap";
import { AsOfControl } from "@/components/AsOfControl";
import { useAssessments, useCompetencies, useCompetencySnapshot, useEmployees, usePlanningSettings, useProcesses } from "@/api/queries";
import { applySnapshot } from "@/lib/competency-snapshot";
import { useAsOfParam } from "@/lib/period-param";
import { skillGap } from "@/lib/competency";
import { CompetencyCellDialog } from "./CompetencyCellDialog";

type RowOrder = "name" | "gap" | "level-desc" | "level-asc";
const rowOrders: { value: RowOrder; label: string }[] = [
  { value: "name", label: "Employees: name A–Z" },
  { value: "gap", label: "Employees: largest total gap" },
  { value: "level-desc", label: "Employees: highest avg level" },
  { value: "level-asc", label: "Employees: lowest avg level" },
];

/** FR-18 to FR-20, FR-41: current and target levels for every employee–process pair, as a heatmap. */
export function CompetencyMatrixPage() {
  const employees = useEmployees();
  const processes = useProcesses();
  const competencies = useCompetencies();
  const assessments = useAssessments();
  const [asOf, setAsOf] = useAsOfParam();
  const snapshot = useCompetencySnapshot(asOf);
  const threshold = usePlanningSettings().data?.qualifiedBackupLevel ?? 3;
  const historical = asOf !== null;
  const [chosenMode, setMode] = useState<HeatmapMode>("current");
  // Targets are not stored historically, so a past date only offers the level view.
  const mode: HeatmapMode = historical ? "current" : chosenMode;
  const [rowOrder, setRowOrder] = useState<RowOrder>("name");
  const [cell, setCell] = useState<{ employee: Employee; process: Process; version: number } | null>(null);
  const [assess, setAssess] = useState<{ employeeId?: number; processId?: number; version: number } | null>(null);

  const activeEmployees = useMemo(
    () => (employees.data ?? []).filter((e) => e.isActive).sort((a, b) => a.name.localeCompare(b.name)),
    [employees.data],
  );
  const activeProcesses = useMemo(
    () => (processes.data ?? []).filter((p) => p.isActive).sort((a, b) => a.name.localeCompare(b.name)),
    [processes.data],
  );
  const { rows, unassessed } = useMemo(() => {
    const ids = new Set(activeEmployees.map((e) => e.employeeId));
    const pids = new Set(activeProcesses.map((p) => p.processId));
    const current = (competencies.data ?? []).filter((c) => ids.has(c.employeeId) && pids.has(c.processId));
    if (!historical || !snapshot.data) return { rows: current, unassessed: 0 };
    const applied = applySnapshot(current, snapshot.data.items);
    return { rows: applied.rows as Competency[], unassessed: applied.unassessed };
  }, [competencies.data, activeEmployees, activeProcesses, historical, snapshot.data]);

  // Row ordering only; process columns stay in a fixed order so the grid stays readable.
  const orderedEmployees = useMemo(() => {
    const stats = (employeeId: number) => {
      const own = rows.filter((c) => c.employeeId === employeeId);
      const gap = own.reduce((sum, c) => sum + skillGap(c.currentLevel, c.targetLevel), 0);
      const avg = own.length ? own.reduce((sum, c) => sum + c.currentLevel, 0) / own.length : 0;
      return { gap, avg };
    };
    const list = [...activeEmployees]; // already A–Z
    if (rowOrder === "gap") list.sort((a, b) => stats(b.employeeId).gap - stats(a.employeeId).gap);
    if (rowOrder === "level-desc") list.sort((a, b) => stats(b.employeeId).avg - stats(a.employeeId).avg);
    if (rowOrder === "level-asc") list.sort((a, b) => stats(a.employeeId).avg - stats(b.employeeId).avg);
    return list;
  }, [activeEmployees, rows, rowOrder]);

  const withGap = rows.filter((c) => skillGap(c.currentLevel, c.targetLevel) > 0);
  const totalGap = withGap.reduce((sum, c) => sum + skillGap(c.currentLevel, c.targetLevel), 0);
  const missing = activeEmployees.length * activeProcesses.length - rows.length;
  const loading = employees.isPending || processes.isPending || competencies.isPending || (historical && snapshot.isPending);

  const cellCompetency: Competency | undefined = cell
    ? competencies.data?.find((c) => c.employeeId === cell.employee.employeeId && c.processId === cell.process.processId)
    : undefined;

  return (
    <>
      <PageHeader
        kicker="SUPERVISOR · COMPETENCY MANAGEMENT"
        title="Competency matrix"
        description="Current and target level (0–4) for every employee and process. Click a cell to set the target or record an assessment."
        actions={
          <Button disabled={historical} title={historical ? "Return to the current levels to record an assessment" : undefined} onClick={() => setAssess((a) => ({ version: (a?.version ?? 0) + 1 }))}>
            <ClipboardCheck />
            Record assessment
          </Button>
        }
      />
      <SyntheticDataNotice />

      <div className="mb-4">
        <AsOfControl value={asOf} onChange={setAsOf} />
      </div>

      {historical && (
        <div role="status" className="mb-6 rounded-lg border border-info/40 bg-info-soft px-4 py-3 text-sm">
          <p className="font-semibold">Historical view: levels as of {asOf}</p>
          {snapshot.isError ? (
            <p className="text-destructive">{snapshot.error.message}</p>
          ) : (
            <ul className="mt-1 list-disc space-y-0.5 pl-5 text-xs text-muted-foreground">
              {(snapshot.data?.limitations ?? []).map((l) => (
                <li key={l}>{l}</li>
              ))}
              <li>Target and gap views are not offered for a past date; return to the current levels to set targets or record assessments.</li>
            </ul>
          )}
        </div>
      )}

      <section className="mb-6 grid gap-4 sm:grid-cols-3">
        {historical ? (
          <>
            <Stat label="Pairs assessed by then" value={rows.length} note={`of ${rows.length + unassessed} pairs`} />
            <Stat label="Pairs not yet assessed" value={unassessed} note={`No assessment on or before ${asOf}`} />
            <Stat label={`Qualified (level ${threshold}+)`} value={rows.filter((c) => c.currentLevel >= threshold).length} note="Level only; restrictions are not reconstructed" />
          </>
        ) : (
          <>
            <Stat label="Pairs below target" value={withGap.length} note={`of ${rows.length} recorded pairs`} />
            <Stat label="Total levels to close" value={totalGap} note="Sum of all skill gaps" />
            <Stat label="Pairs not recorded" value={missing} note="Click a dashed cell to set a target" />
          </>
        )}
      </section>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg font-bold">Skill heatmap</CardTitle>
          <CardDescription>
            {mode === "current" && (historical ? `Level each employee had in each process on ${asOf}, from the assessment history. Blank cells had no assessment by then.` : "Current level of each employee in each process.")}
            {mode === "target" && "Target level set by the supervisor."}
            {mode === "gap" && "Skill gap = max(0, target − current)."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Tabs value={mode} onValueChange={(v) => setMode(v as HeatmapMode)}>
              <TabsList>
                <TabsTrigger value="current">{historical ? `Level as of ${asOf}` : "Current level"}</TabsTrigger>
                <TabsTrigger value="target" disabled={historical}>Target level</TabsTrigger>
                <TabsTrigger value="gap" disabled={historical}>Skill gap</TabsTrigger>
              </TabsList>
            </Tabs>
            <Select value={rowOrder} onValueChange={(v) => setRowOrder(v as RowOrder)}>
              <SelectTrigger className="w-56" aria-label="Order employees by">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {rowOrders.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <HeatmapLegend mode={mode} historical={historical} />
          {loading ? (
            <Skeleton className="h-80 w-full" />
          ) : (
            <SkillHeatmap
              employees={orderedEmployees}
              processes={activeProcesses}
              competencies={rows}
              mode={mode}
              historical={historical}
              onCellClick={historical ? undefined : (employee, process) => setCell((c) => ({ employee, process, version: (c?.version ?? 0) + 1 }))}
            />
          )}
        </CardContent>
      </Card>

      {cell && (
        <CompetencyCellDialog
          key={cell.version}
          employee={cell.employee}
          process={cell.process}
          competency={cellCompetency}
          assessments={(assessments.data ?? []).filter((a) => a.competencyId === cellCompetency?.competencyId)}
          onClose={() => setCell(null)}
          onRecordAssessment={() => {
            setCell(null);
            setAssess((a) => ({
              employeeId: cell.employee.employeeId,
              processId: cell.process.processId,
              version: (a?.version ?? 0) + 1,
            }));
          }}
        />
      )}

      {assess && (
        <AssessmentDialog
          key={assess.version}
          open
          onOpenChange={(open) => !open && setAssess(null)}
          initial={assess}
          employees={activeEmployees}
          processes={activeProcesses}
          competencies={competencies.data ?? []}
        />
      )}
    </>
  );
}

function Stat({ label, value, note }: { label: string; value: number; note: string }) {
  return (
    <Card size="sm">
      <CardContent>
        <p className="text-sm text-muted-foreground">{label}</p>
        <p className="font-heading text-2xl font-extrabold tabular-nums">{value}</p>
        <p className="text-xs text-muted-foreground">{note}</p>
      </CardContent>
    </Card>
  );
}
