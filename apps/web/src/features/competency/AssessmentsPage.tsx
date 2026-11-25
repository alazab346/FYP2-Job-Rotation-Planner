import { DateRangeFilter } from "@/components/DateRangeFilter";
import { inRange } from "@/lib/date-range";
import { useRangeParams } from "@/lib/period-param";
import { useMemo, useState } from "react";
import { ArrowRight, ClipboardCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHeader, TableRow } from "@/components/ui/table";
import { PageHeader } from "@/components/PageHeader";
import { SyntheticDataNotice } from "@/components/SyntheticDataNotice";
import { AssessmentDialog } from "@/components/competency/AssessmentDialog";
import { EmptyRow, LoadingRows, RowNumberCell, RowNumberHead } from "@/components/crud/kit";
import { useAssessments, useCompetencies, useEmployees, useProcesses } from "@/api/queries";
import { LevelChip } from "@/components/competency/LevelChip";
import { employeeCode } from "@/lib/format";
import { SortableHead } from "@/components/crud/SortableHead";
import { useSort } from "@/components/crud/sorting";
import { useCan } from "@/auth/auth-context";

const ALL = "all";

/** FR-21, FR-22: record assessments and review the assessment history. */
export function AssessmentsPage() {
  const canAssess = useCan()("competency.assess");
  const employees = useEmployees();
  const processes = useProcesses();
  const competencies = useCompetencies();
  const assessments = useAssessments();
  const [employeeFilter, setEmployeeFilter] = useState(ALL);
  const [processFilter, setProcessFilter] = useState(ALL);
  const [dateRange, setDateRange] = useRangeParams("day");
  const [dialogVersion, setDialogVersion] = useState<number | null>(null);

  const activeEmployees = (employees.data ?? []).filter((e) => e.isActive).sort((a, b) => a.name.localeCompare(b.name));
  const activeProcesses = (processes.data ?? []).filter((p) => p.isActive).sort((a, b) => a.name.localeCompare(b.name));

  // Each row with the level it replaced (previous assessment of the same pair), derived not stored.
  const rows = useMemo(() => {
    const list = assessments.data ?? [];
    const chronological = [...list].sort((a, b) => a.assessedDate.localeCompare(b.assessedDate) || a.assessmentId - b.assessmentId);
    const previous = new Map<number, number | null>();
    const last = new Map<number, number>();
    for (const a of chronological) {
      previous.set(a.assessmentId, last.get(a.competencyId) ?? null);
      last.set(a.competencyId, a.assessedLevel);
    }
    return list.map((a) => {
      const c = competencies.data?.find((x) => x.competencyId === a.competencyId);
      return {
        assessment: a,
        previousLevel: previous.get(a.assessmentId) ?? null,
        employee: employees.data?.find((e) => e.employeeId === c?.employeeId),
        process: processes.data?.find((p) => p.processId === c?.processId),
        assessor: a.assessedByName,
      };
    });
  }, [assessments.data, competencies.data, employees.data, processes.data]);

  const visible = rows.filter(
    (r) =>
      (employeeFilter === ALL || String(r.employee?.employeeId) === employeeFilter) &&
      (processFilter === ALL || String(r.process?.processId) === processFilter) &&
      (dateRange === null || inRange(r.assessment.assessedDate, dateRange, "day")),
  );
  const sorting = useSort(visible, {
    date: (r) => r.assessment.assessedDate,
    employee: (r) => r.employee?.name,
    process: (r) => r.process?.name,
    level: (r) => r.assessment.assessedLevel,
    assessor: (r) => r.assessor,
  });
  const loading = assessments.isPending || competencies.isPending || employees.isPending || processes.isPending;

  return (
    <>
      <PageHeader
        kicker="SUPERVISOR · COMPETENCY MANAGEMENT"
        title="Assessments"
        description="Recording an assessment is the only way an employee's current level changes. Every assessment is kept, so progress can be traced over time."
        actions={
          canAssess && (
            <Button onClick={() => setDialogVersion((v) => (v ?? 0) + 1)}>
              <ClipboardCheck />
              Record assessment
            </Button>
          )
        }
      />
      <SyntheticDataNotice />

      <Card>
        <CardHeader>
          <CardTitle className="text-lg font-bold">Assessment history</CardTitle>
          <CardDescription>
            {visible.length} assessment{visible.length === 1 ? "" : "s"}
            {(employeeFilter !== ALL || processFilter !== ALL) && " (filtered)"}, newest first.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="mb-4 flex flex-wrap items-start gap-3">
            <DateRangeFilter granularity="day" value={dateRange} onChange={setDateRange} allLabel="All dates" label="Assessment dates" />
            <Select value={employeeFilter} onValueChange={setEmployeeFilter}>
              <SelectTrigger className="w-56" aria-label="Filter by employee">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>All employees</SelectItem>
                {activeEmployees.map((e) => (
                  <SelectItem key={e.employeeId} value={String(e.employeeId)}>
                    {e.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={processFilter} onValueChange={setProcessFilter}>
              <SelectTrigger className="w-52" aria-label="Filter by process">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>All processes</SelectItem>
                {activeProcesses.map((p) => (
                  <SelectItem key={p.processId} value={String(p.processId)}>
                    {p.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <Table className="min-w-[720px] table-fixed">
            <TableHeader>
              <TableRow>
                <RowNumberHead />
                <SortableHead column="date" sort={sorting.sort} onSort={sorting.toggle} className="w-[16%]">
              Date
            </SortableHead>
                <SortableHead column="employee" sort={sorting.sort} onSort={sorting.toggle} className="w-[28%]">
              Employee
            </SortableHead>
                <SortableHead column="process" sort={sorting.sort} onSort={sorting.toggle} className="w-[22%]">
              Process
            </SortableHead>
                <SortableHead column="level" sort={sorting.sort} onSort={sorting.toggle} className="w-[18%]">
              Level change
            </SortableHead>
                <SortableHead column="assessor" sort={sorting.sort} onSort={sorting.toggle} className="w-[16%]">
              Assessed by
            </SortableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <LoadingRows columns={6} />
              ) : visible.length === 0 ? (
                <EmptyRow columns={6} message="No assessments match." />
              ) : (
                sorting.sorted.map(({ assessment: a, previousLevel, employee, process, assessor }, index) => (
                  <TableRow key={a.assessmentId}>
                    <RowNumberCell index={index} />
                    <TableCell className="tabular-nums">{a.assessedDate}</TableCell>
                    <TableCell>
                      <span className="font-semibold">{employee?.name ?? "—"}</span>
                      {employee && (
                        <span className="ml-2 text-xs text-muted-foreground tabular-nums">{employeeCode(employee.employeeId)}</span>
                      )}
                    </TableCell>
                    <TableCell>{process?.name ?? "—"}</TableCell>
                    <TableCell>
                      <span className="flex items-center gap-1.5">
                        {previousLevel === null ? (
                          <span className="text-xs text-muted-foreground">first</span>
                        ) : (
                          <LevelChip level={previousLevel} />
                        )}
                        <ArrowRight className="size-3.5 text-muted-foreground" />
                        <LevelChip level={a.assessedLevel} />
                        {a.executionRecordId !== null && (
                          <span className="ml-1 text-[11px] font-semibold text-info">after action</span>
                        )}
                      </span>
                    </TableCell>
                    <TableCell className="text-muted-foreground">{assessor}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {dialogVersion !== null && (
        <AssessmentDialog
          key={dialogVersion}
          open
          onOpenChange={(open) => !open && setDialogVersion(null)}
          initial={{
            employeeId: employeeFilter === ALL ? undefined : Number(employeeFilter),
            processId: processFilter === ALL ? undefined : Number(processFilter),
          }}
          employees={activeEmployees}
          processes={activeProcesses}
          competencies={competencies.data ?? []}
        />
      )}
    </>
  );
}
