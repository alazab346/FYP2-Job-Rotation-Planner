import { useMemo, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHeader, TableRow } from "@/components/ui/table";
import { LevelChip } from "@/components/competency/LevelChip";
import { EmptyRow, LoadingRows, RowNumberCell, RowNumberHead } from "@/components/crud/kit";
import { SortableHead } from "@/components/crud/SortableHead";
import { useSort } from "@/components/crud/sorting";
import { useCompetencies, useCoverage, useEmployees, useProcesses } from "@/api/queries";
import { gapCellClass, skillGap } from "@/lib/competency";
import { employeeCode } from "@/lib/format";
import { defaultPlanningPeriod, formatPeriod } from "@/lib/period";
import { cn } from "@/lib/utils";

const ALL = "all";

/** FR-23, FR-42: Individual Training-Gap View (and an overview of every open gap). */
export function TrainingGapsTab() {
  const employees = useEmployees();
  const processes = useProcesses();
  const competencies = useCompetencies();
  const period = defaultPlanningPeriod();
  const coverage = useCoverage(period);
  const [selected, setSelected] = useState(ALL);

  const activeEmployees = useMemo(
    () => (employees.data ?? []).filter((e) => e.isActive).sort((a, b) => a.name.localeCompare(b.name)),
    [employees.data],
  );

  const rows = useMemo(() => {
    const out = [];
    for (const c of competencies.data ?? []) {
      const employee = activeEmployees.find((e) => e.employeeId === c.employeeId);
      const process = processes.data?.find((p) => p.processId === c.processId && p.isActive);
      if (!employee || !process) continue;
      const gap = skillGap(c.currentLevel, c.targetLevel);
      // "All employees" lists open gaps only; one employee shows every process.
      if (selected === ALL ? gap === 0 : String(employee.employeeId) !== selected) continue;
      out.push({
        key: c.competencyId,
        employee,
        process,
        current: c.currentLevel,
        target: c.targetLevel,
        gap,
        atRisk: coverage.data?.processes.find((x) => x.processId === process.processId)?.atRisk ?? false,
      });
    }
    // Default order: biggest gap first, then process at risk, then criticality.
    return out.sort(
      (a, b) =>
        b.gap - a.gap ||
        Number(b.atRisk) - Number(a.atRisk) ||
        b.process.criticalityRating - a.process.criticalityRating ||
        a.employee.name.localeCompare(b.employee.name),
    );
  }, [competencies.data, activeEmployees, processes.data, coverage.data, selected]);

  const sorting = useSort(rows, {
    employee: (r) => r.employee.name,
    process: (r) => r.process.name,
    current: (r) => r.current,
    target: (r) => r.target,
    gap: (r) => r.gap,
    criticality: (r) => r.process.criticalityRating,
    risk: (r) => r.atRisk,
  });

  const person = selected === ALL ? null : activeEmployees.find((e) => String(e.employeeId) === selected);
  const totalGap = rows.reduce((sum, r) => sum + r.gap, 0);
  const openGaps = rows.filter((r) => r.gap > 0).length;
  const showEmployee = selected === ALL;
  const columns = showEmployee ? 8 : 7;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg font-bold">
          {person ? `${person.name} · ${employeeCode(person.employeeId)}` : "All open training gaps"}
        </CardTitle>
        <CardDescription>
          {competencies.isPending
            ? "Loading…"
            : person
              ? `${openGaps} process${openGaps === 1 ? "" : "es"} below target · ${totalGap} level${totalGap === 1 ? "" : "s"} to close in total.`
              : `${openGaps} open gap${openGaps === 1 ? "" : "s"} across ${new Set(rows.map((r) => r.employee.employeeId)).size} employees · ${totalGap} levels in total.`}
          {" "}“Process at risk” refers to {formatPeriod(period)}.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="mb-4">
          <Select value={selected} onValueChange={setSelected}>
            <SelectTrigger className="w-64" aria-label="Employee">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All employees (open gaps)</SelectItem>
              {activeEmployees.map((e) => (
                <SelectItem key={e.employeeId} value={String(e.employeeId)}>
                  {e.name} · {employeeCode(e.employeeId)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <Table className="min-w-[760px] table-fixed">
          <TableHeader>
            <TableRow>
              <RowNumberHead />
              {showEmployee && (
                <SortableHead column="employee" sort={sorting.sort} onSort={sorting.toggle} className="w-[22%]">
                  Employee
                </SortableHead>
              )}
              <SortableHead column="process" sort={sorting.sort} onSort={sorting.toggle} className="w-[20%]">
                Process
              </SortableHead>
              <SortableHead column="current" sort={sorting.sort} onSort={sorting.toggle} className="w-[10%]" align="center">
                Current
              </SortableHead>
              <SortableHead column="target" sort={sorting.sort} onSort={sorting.toggle} className="w-[10%]" align="center">
                Target
              </SortableHead>
              <SortableHead column="gap" sort={sorting.sort} onSort={sorting.toggle} className="w-[10%]" align="center">
                Gap
              </SortableHead>
              <SortableHead column="criticality" sort={sorting.sort} onSort={sorting.toggle} className="w-[12%]" align="center">
                Criticality
              </SortableHead>
              <SortableHead column="risk" sort={sorting.sort} onSort={sorting.toggle} className="w-[16%]">
                Process at risk
              </SortableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {competencies.isPending || employees.isPending ? (
              <LoadingRows columns={columns} />
            ) : sorting.sorted.length === 0 ? (
              <EmptyRow columns={columns} message={person ? "No competency records for this employee yet." : "No open gaps: everyone is on target."} />
            ) : (
              sorting.sorted.map((r, index) => (
                <TableRow key={r.key}>
                  <RowNumberCell index={index} />
                  {showEmployee && (
                    <TableCell>
                      <span className="font-semibold">{r.employee.name}</span>
                      <span className="ml-2 text-xs text-muted-foreground tabular-nums">{employeeCode(r.employee.employeeId)}</span>
                    </TableCell>
                  )}
                  <TableCell className={showEmployee ? undefined : "font-semibold"}>{r.process.name}</TableCell>
                  <TableCell className="text-center">
                    <LevelChip level={r.current} />
                  </TableCell>
                  <TableCell className="text-center">
                    <LevelChip level={r.target} />
                  </TableCell>
                  <TableCell className="text-center">
                    <span className={cn("inline-block min-w-9 rounded-full px-2 py-0.5 text-xs font-bold", gapCellClass(r.gap))}>
                      {r.gap === 0 ? "✓" : `+${r.gap}`}
                    </span>
                  </TableCell>
                  <TableCell className="text-center tabular-nums">{r.process.criticalityRating}/5</TableCell>
                  <TableCell>
                    {r.atRisk ? (
                      <span className="rounded-full bg-danger-soft px-2.5 py-0.5 text-xs font-semibold text-danger">At risk</span>
                    ) : (
                      <span className="text-sm text-muted-foreground">Covered</span>
                    )}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
        <p className="mt-3 text-xs text-muted-foreground">
          Gap = max(0, target − current). Larger gaps in critical or at-risk processes score higher in monthly planning.
        </p>
      </CardContent>
    </Card>
  );
}
