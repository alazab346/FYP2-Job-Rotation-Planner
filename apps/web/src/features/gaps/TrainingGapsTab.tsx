import { useMemo, useState } from "react";
import type { GapFlag } from "@job-planner/planner-engine";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHeader, TableRow } from "@/components/ui/table";
import { LevelChip } from "@/components/competency/LevelChip";
import { EngineErrorCard, EngineWarnings } from "@/components/EngineNotes";
import { EmptyRow, LoadingRows, RowNumberCell, RowNumberHead } from "@/components/crud/kit";
import { SortableHead } from "@/components/crud/SortableHead";
import { useSort } from "@/components/crud/sorting";
import { useEmployees, useSkillGapReport } from "@/api/queries";
import { gapCellClass } from "@/lib/competency";
import { employeeCode } from "@/lib/format";
import { cn } from "@/lib/utils";

const ALL = "all";

const flagMeta: Record<GapFlag, { label: string; title: string }> = {
  not_assessed: { label: "Not assessed", title: "No recorded assessment supports the current level yet." },
  level0_policy_unresolved: { label: "Level 0 · not planned", title: "Current level 0 with a target above 0 is not planned until the Level 0 definition is confirmed (U-01)." },
  invalid_levels: { label: "Invalid levels", title: "Levels outside 0–4: excluded from planning." },
};

/** FR-23, FR-42: Individual Training-Gap View (and an overview of every open gap), from the planning engine. */
export function TrainingGapsTab() {
  const employees = useEmployees();
  const report = useSkillGapReport();
  const [selected, setSelected] = useState(ALL);

  const activeEmployees = useMemo(
    () => (employees.data ?? []).filter((e) => e.isActive).sort((a, b) => a.name.localeCompare(b.name)),
    [employees.data],
  );

  const rows = useMemo(() => {
    // "All employees" lists open gaps only; one employee shows every process.
    const out = (report.data?.rows ?? []).filter((r) => (selected === ALL ? r.gap > 0 : String(r.employeeId) === selected));
    // Default order: biggest gap first, then process at risk, then criticality.
    return out.sort(
      (a, b) =>
        b.gap - a.gap ||
        Number(b.processBelowMinimum) - Number(a.processBelowMinimum) ||
        b.criticalityRating - a.criticalityRating ||
        a.employeeName.localeCompare(b.employeeName),
    );
  }, [report.data, selected]);

  const sorting = useSort(rows, {
    employee: (r) => r.employeeName,
    process: (r) => r.processName,
    current: (r) => r.currentLevel,
    target: (r) => r.targetLevel,
    gap: (r) => r.gap,
    criticality: (r) => r.criticalityRating,
    risk: (r) => r.processBelowMinimum,
  });

  const person = selected === ALL ? null : activeEmployees.find((e) => String(e.employeeId) === selected);
  const totalGap = rows.reduce((sum, r) => sum + r.gap, 0);
  const openGaps = rows.filter((r) => r.gap > 0).length;
  const showEmployee = selected === ALL;
  const columns = showEmployee ? 8 : 7;

  if (report.isError) return <EngineErrorCard message={report.error.message} />;

  return (
    <div className="space-y-4">
      <EngineWarnings warnings={report.data?.warnings ?? []} />
      <Card>
        <CardHeader>
          <CardTitle className="text-lg font-bold">
            {person ? `${person.name} · ${employeeCode(person.employeeId)}` : "All open training gaps"}
          </CardTitle>
          <CardDescription>
            {report.isPending
              ? "Loading…"
              : person
                ? `${openGaps} process${openGaps === 1 ? "" : "es"} below target · ${totalGap} level${totalGap === 1 ? "" : "s"} to close in total.`
                : `${openGaps} open gap${openGaps === 1 ? "" : "s"} across ${new Set(rows.map((r) => r.employeeId)).size} employees · ${totalGap} levels in total · ${report.data!.summary.plannableGaps} can be planned.`}{" "}
            “Process at risk” means its qualified backups are below the required minimum.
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
                <SortableHead column="gap" sort={sorting.sort} onSort={sorting.toggle} className="w-[14%]" align="center">
                  Gap
                </SortableHead>
                <SortableHead column="criticality" sort={sorting.sort} onSort={sorting.toggle} className="w-[10%]" align="center">
                  Criticality
                </SortableHead>
                <SortableHead column="risk" sort={sorting.sort} onSort={sorting.toggle} className="w-[14%]">
                  Process at risk
                </SortableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {report.isPending || employees.isPending ? (
                <LoadingRows columns={columns} />
              ) : sorting.sorted.length === 0 ? (
                <EmptyRow columns={columns} message={person ? "No competency records for this employee yet." : "No open gaps: everyone is on target."} />
              ) : (
                sorting.sorted.map((r, index) => (
                  <TableRow key={`${r.employeeId}-${r.processId}`}>
                    <RowNumberCell index={index} />
                    {showEmployee && (
                      <TableCell>
                        <span className="font-semibold">{r.employeeName}</span>
                        <span className="ml-2 text-xs text-muted-foreground tabular-nums">{employeeCode(r.employeeId)}</span>
                      </TableCell>
                    )}
                    <TableCell className={showEmployee ? undefined : "font-semibold"}>{r.processName}</TableCell>
                    <TableCell className="text-center">
                      <LevelChip level={r.currentLevel} />
                    </TableCell>
                    <TableCell className="text-center">
                      <LevelChip level={r.targetLevel} />
                    </TableCell>
                    <TableCell className="text-center" title={r.explanation}>
                      <span className={cn("inline-block min-w-9 rounded-full px-2 py-0.5 text-xs font-bold", gapCellClass(r.gap))}>
                        {r.gap === 0 ? "✓" : `+${r.gap}`}
                      </span>
                      {r.flags.map((f) => (
                        <span key={f} title={flagMeta[f].title} className="mt-1 block text-[11px] font-semibold text-warning">
                          {flagMeta[f].label}
                        </span>
                      ))}
                    </TableCell>
                    <TableCell className="text-center tabular-nums">{r.criticalityRating}/5</TableCell>
                    <TableCell>
                      {r.processBelowMinimum ? (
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
    </div>
  );
}
