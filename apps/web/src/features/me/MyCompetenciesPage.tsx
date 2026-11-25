import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHeader, TableRow } from "@/components/ui/table";
import { PageHeader } from "@/components/PageHeader";
import { LevelChip } from "@/components/competency/LevelChip";
import { EmptyRow, LoadingRows, RowNumberCell, RowNumberHead } from "@/components/crud/kit";
import { SortableHead } from "@/components/crud/SortableHead";
import { useSort } from "@/components/crud/sorting";
import { AsOfControl } from "@/components/AsOfControl";
import { useCompetencySnapshot, useMyCompetencies, usePlanningSettings } from "@/api/queries";
import { useAsOfParam } from "@/lib/period-param";
import { useAuth } from "@/auth/auth-context";
import { gapCellClass, LEVELS, levelLabel, levelStyle, skillGap } from "@/lib/competency";
import { NotLinked, Pill } from "./shared";

/** FR-13, FR-14: your current and target levels and skill gaps (own records only, FR-17). */
export function MyCompetenciesPage() {
  const { user } = useAuth();
  const employeeId = user?.employeeId ?? null;
  const competencies = useMyCompetencies(employeeId);
  const settings = usePlanningSettings();
  const threshold = settings.data?.qualifiedBackupLevel ?? 3;
  const [asOf, setAsOf] = useAsOfParam();
  const snapshot = useCompetencySnapshot(asOf);
  const historical = asOf !== null;
  // Own records only: the server scopes the snapshot to the signed-in employee. Unassessed pairs keep a null level.
  const levelAt = new Map((snapshot.data?.items ?? []).map((s) => [s.competencyId, s]));
  const ready = !historical || snapshot.data !== undefined;
  const rows = (ready ? (competencies.data ?? []) : [])
    .map((c) => (historical ? { ...c, currentLevel: levelAt.get(c.competencyId)?.level ?? -1, assessedDate: levelAt.get(c.competencyId)?.assessedDate ?? null } : { ...c, assessedDate: null as string | null }));
  const sorting = useSort(rows, {
    process: (c) => c.processName,
    current: (c) => c.currentLevel,
    target: (c) => c.targetLevel,
    gap: (c) => skillGap(c.currentLevel, c.targetLevel),
    backup: (c) => c.currentLevel >= threshold,
  });
  if (employeeId === null) return <NotLinked />;

  return (
    <>
      <PageHeader
        kicker="SELF-SERVICE"
        title="My competencies"
        description="Your current level is set by your supervisor's assessments; your target is the level you are being developed towards."
      />
      <div className="mb-4 space-y-2">
        <AsOfControl value={asOf} onChange={setAsOf} />
        {historical && (
          <p role="status" className="text-xs text-muted-foreground">
            Showing the level you had on {asOf}, from your assessment history. Targets are today's values (not stored historically), so gaps are not shown for a past date.
          </p>
        )}
      </div>
      <Card>
        <CardHeader>
          <CardTitle className="text-lg font-bold">Levels by process</CardTitle>
          <CardDescription>{historical ? `Levels as of ${asOf}.` : "Skill gap = max(0, target − current)."}</CardDescription>
        </CardHeader>
        <CardContent>
          <Table className="min-w-[760px] table-fixed">
            <TableHeader>
              <TableRow>
                <RowNumberHead />
                <SortableHead column="process" sort={sorting.sort} onSort={sorting.toggle} className="w-[22%]">
                  Process
                </SortableHead>
                <SortableHead column="current" sort={sorting.sort} onSort={sorting.toggle} className="w-[24%]">
                  {historical ? `Level on ${asOf}` : "Current level"}
                </SortableHead>
                <SortableHead column="target" sort={sorting.sort} onSort={sorting.toggle} className="w-[24%]">
                  {historical ? "Target (today)" : "Target level"}
                </SortableHead>
                <SortableHead column="gap" sort={sorting.sort} onSort={sorting.toggle} className="w-[11%]" align="center">
                  Gap
                </SortableHead>
                <SortableHead column="backup" sort={sorting.sort} onSort={sorting.toggle} className="w-[15%]">
                  {historical ? `Level ${threshold}+ then` : "Qualified backup"}
                </SortableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {competencies.isPending || (historical && snapshot.isPending) ? (
                <LoadingRows columns={6} />
              ) : sorting.sorted.length === 0 ? (
                <EmptyRow columns={6} message="No competency records yet." />
              ) : (
                sorting.sorted.map((c, index) => {
                  const gap = skillGap(Math.max(c.currentLevel, 0), c.targetLevel);
                  const unassessed = historical && c.currentLevel < 0;
                  return (
                    <TableRow key={c.competencyId}>
                      <RowNumberCell index={index} />
                      <TableCell className="font-semibold">{c.processName}</TableCell>
                      <TableCell>
                        <span className="flex items-center gap-2">
                          {unassessed ? (
                            <span className="text-sm text-muted-foreground">Not assessed yet</span>
                          ) : (
                            <>
                              <LevelChip level={c.currentLevel} />
                              <span className="truncate text-sm">{levelLabel(c.currentLevel)}</span>
                            </>
                          )}
                        </span>
                      </TableCell>
                      <TableCell>
                        <span className="flex items-center gap-2">
                          <LevelChip level={c.targetLevel} />
                          <span className="truncate text-sm">{levelLabel(c.targetLevel)}</span>
                        </span>
                      </TableCell>
                      <TableCell className="text-center">
                        {historical ? <span className="text-muted-foreground">—</span> : <Pill className={gapCellClass(gap)}>{gap === 0 ? "✓" : `+${gap}`}</Pill>}
                      </TableCell>
                      <TableCell>
                        {unassessed ? (
                          <span className="text-sm text-muted-foreground">—</span>
                        ) : c.currentLevel >= threshold ? (
                          <Pill className="bg-success-soft text-success">Yes</Pill>
                        ) : (
                          <span className="text-sm text-muted-foreground">{historical ? `Below level ${threshold}` : `Not yet (needs ${threshold})`}</span>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>

          <div className="mt-5 rounded-lg bg-muted px-4 py-3">
            <p className="mb-2 text-sm font-semibold">What the levels mean</p>
            <ul className="grid gap-1.5 text-sm sm:grid-cols-2">
              {LEVELS.map((l) => (
                <li key={l.level} className="flex items-center gap-2">
                  <span className="grid size-6 shrink-0 place-items-center rounded text-xs font-bold" style={levelStyle(l.level)}>
                    {l.level}
                  </span>
                  {l.label}
                </li>
              ))}
            </ul>
          </div>
        </CardContent>
      </Card>
    </>
  );
}
