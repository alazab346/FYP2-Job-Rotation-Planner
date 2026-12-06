import { useState } from "react";
import { Eye } from "lucide-react";
import type { CoverageMember, CoverageStatus, ProcessCoverage } from "@job-planner/planner-engine";
import { EngineErrorCard, EngineWarnings } from "@/components/EngineNotes";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { GrowBar, Reveal } from "@/components/motion/Motion";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PeriodSelect } from "@/components/PeriodSelect";
import { LevelChip } from "@/components/competency/LevelChip";
import { EmptyRow, RowNumberCell, RowNumberHead } from "@/components/crud/kit";
import { SortableHead } from "@/components/crud/SortableHead";
import { useSort } from "@/components/crud/sorting";
import { useCoverageReport } from "@/api/queries";
import { formatPeriod } from "@/lib/period";
import { usePeriodParam } from "@/lib/period-param";
import { cn } from "@/lib/utils";

const availabilityLabel: Record<string, string> = {
  available: "Available",
  partial: "Partial",
  on_leave: "On leave",
  unavailable: "Unavailable",
};

const coverageStatusMeta: Record<CoverageStatus, { label: string; className: string }> = {
  below_minimum: { label: "At risk", className: "bg-danger-soft text-danger" },
  at_minimum: { label: "At minimum", className: "bg-warning-soft text-warning" },
  above_minimum: { label: "Covered", className: "bg-success-soft text-success" },
};

/** FR-24, FR-25, FR-43: Process Backup-Risk View, calculated by the planning engine. */
export function BackupRiskTab() {
  const [period, setPeriod] = usePeriodParam();
  const coverage = useCoverageReport(period);
  const [detail, setDetail] = useState<ProcessCoverage | null>(null);

  const rows = coverage.data?.processes ?? [];
  const threshold = coverage.data?.qualifiedThreshold ?? 3;
  const summary = coverage.data?.summary;

  // Default order: at-risk first, biggest deficit, then most critical.
  const ranked = [...rows].sort(
    (a, b) =>
      Number(b.baseline.atBackupRisk) - Number(a.baseline.atBackupRisk) ||
      b.baseline.deficit - a.baseline.deficit ||
      b.criticalityRating - a.criticalityRating,
  );
  const sorting = useSort(ranked, {
    name: (r) => r.processName,
    criticality: (r) => r.criticalityRating,
    required: (r) => r.minQualifiedOperators,
    qualified: (r) => r.baseline.qualifiedCount,
    available: (r) => r.monthly.qualifiedCount,
    deficit: (r) => r.baseline.deficit,
    status: (r) => r.baseline.status,
  });
  const pending = coverage.isPending;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-sm text-muted-foreground">
          A process is <strong className="text-danger">at backup risk</strong> when its qualified backups (level {threshold}+,
          no active restriction, certified where required) are fewer than its required minimum. Deficit = max(0, required −
          qualified). The month column shows how many of those backups are fully available; partial availability does not count.
        </p>
        <PeriodSelect value={period} onChange={setPeriod} />
      </div>

      {coverage.isError ? (
        <EngineErrorCard message={coverage.error.message} />
      ) : (
        <>
          <Reveal as="section" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="Processes at risk" value={pending ? "…" : `${summary!.belowMinimum} of ${rows.length}`} tone={summary?.belowMinimum ? "danger" : "success"} />
            <Stat label="Total coverage deficit" value={pending ? "…" : String(summary!.totalBaselineDeficit)} note="qualified backups missing" tone={summary?.totalBaselineDeficit ? "danger" : "success"} />
            <Stat
              label={`Short in ${formatPeriod(period)}`}
              value={pending ? "…" : `${summary!.monthlyBelowMinimum} of ${rows.length}`}
              note="below minimum after availability"
              tone={summary?.monthlyBelowMinimum ? "danger" : "success"}
            />
            <Stat label="Qualified-backup threshold" value={`Level ${threshold}+`} note="Configurable placeholder (pending HICOM)" />
          </Reveal>

          <EngineWarnings warnings={coverage.data?.warnings ?? []} />

          <Card>
            <CardHeader>
              <CardTitle className="text-lg font-bold">Coverage by process · {formatPeriod(period)}</CardTitle>
              <CardDescription>Bars show this month's available qualified backups against the required minimum.</CardDescription>
            </CardHeader>
            <CardContent>
              {pending ? (
                <Skeleton className="h-60 w-full" />
              ) : (
                <Table className="min-w-[900px] table-fixed">
                  <TableHeader>
                    <TableRow>
                      <RowNumberHead />
                      <SortableHead column="name" sort={sorting.sort} onSort={sorting.toggle} className="w-[19%]">
                        Process
                      </SortableHead>
                      <SortableHead column="criticality" sort={sorting.sort} onSort={sorting.toggle} className="w-[10%]" align="center">
                        Criticality
                      </SortableHead>
                      <SortableHead column="required" sort={sorting.sort} onSort={sorting.toggle} className="w-[10%]" align="center">
                        Required
                      </SortableHead>
                      <SortableHead column="qualified" sort={sorting.sort} onSort={sorting.toggle} className="w-[12%]" align="center">
                        Qualified
                      </SortableHead>
                      <SortableHead column="available" sort={sorting.sort} onSort={sorting.toggle} className="w-[19%]">
                        Available this month
                      </SortableHead>
                      <SortableHead column="deficit" sort={sorting.sort} onSort={sorting.toggle} className="w-[9%]" align="center">
                        Deficit
                      </SortableHead>
                      <SortableHead column="status" sort={sorting.sort} onSort={sorting.toggle} className="w-[12%]">
                        Status
                      </SortableHead>
                      <TableHead className="w-14" aria-label="Details" />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {sorting.sorted.length === 0 ? (
                      <EmptyRow columns={9} message="No active processes." />
                    ) : (
                      sorting.sorted.map((r, index) => {
                        const ratio = r.minQualifiedOperators ? Math.min(1, r.monthly.qualifiedCount / r.minQualifiedOperators) : 1;
                        const meta = coverageStatusMeta[r.baseline.status];
                        return (
                          <TableRow key={r.processId}>
                            <RowNumberCell index={index} />
                            <TableCell className="font-semibold">{r.processName}</TableCell>
                            <TableCell className="text-center tabular-nums">{r.criticalityRating}/5</TableCell>
                            <TableCell className="text-center tabular-nums">{r.minQualifiedOperators}</TableCell>
                            <TableCell className="text-center tabular-nums">
                              {r.baseline.qualifiedCount}
                              {r.excluded.length > 0 && (
                                <span className="ml-1 text-xs text-muted-foreground" title="Level is high enough but not counted (restriction or certification)">
                                  (+{r.excluded.length})
                                </span>
                              )}
                            </TableCell>
                            <TableCell>
                              <div className="flex items-center gap-2">
                                <GrowBar
                                  ratio={ratio}
                                  className="h-2 flex-1"
                                  fillClassName={r.monthly.status === "below_minimum" ? "bg-danger" : "bg-success"}
                                />
                                <span className="w-12 text-right text-xs tabular-nums">
                                  {r.monthly.qualifiedCount}/{r.minQualifiedOperators}
                                </span>
                              </div>
                            </TableCell>
                            <TableCell className={cn("text-center font-bold tabular-nums", r.baseline.deficit ? "text-danger" : "text-muted-foreground")}>
                              {r.baseline.deficit}
                            </TableCell>
                            <TableCell>
                              <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-semibold select-none", meta.className)}>{meta.label}</span>
                            </TableCell>
                            <TableCell>
                              <Button variant="ghost" size="icon-sm" aria-label={`Details for ${r.processName}`} onClick={() => setDetail(r)}>
                                <Eye />
                              </Button>
                            </TableCell>
                          </TableRow>
                        );
                      })
                    )}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </>
      )}

      {detail && <CoverageDialog process={detail} threshold={threshold} period={period} onClose={() => setDetail(null)} />}
    </div>
  );
}

function Stat({ label, value, note, tone }: { label: string; value: string; note?: string; tone?: "danger" | "success" }) {
  return (
    <Card size="sm">
      <CardContent>
        <p className="text-sm text-muted-foreground">{label}</p>
        <p className={cn("font-data text-2xl font-extrabold tabular-nums", tone === "danger" && "text-danger", tone === "success" && "text-success")}>
          {value}
        </p>
        {note && <p className="text-xs text-muted-foreground">{note}</p>}
      </CardContent>
    </Card>
  );
}

function CoverageDialog({ process, threshold, period, onClose }: { process: ProcessCoverage; threshold: number; period: string; onClose: () => void }) {
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{process.processName}</DialogTitle>
          <DialogDescription>
            Needs {process.minQualifiedOperators} qualified · {process.baseline.qualifiedCount} qualified · {process.monthly.qualifiedCount} available
            in {formatPeriod(period)} · {process.certificationRequired ? "certification required" : "no certification required"}
          </DialogDescription>
        </DialogHeader>
        <p className="text-sm text-muted-foreground">{process.explanation}</p>
        <PeopleList title={`Qualified backups (level ${threshold}+)`} people={process.qualified} empty="Nobody is qualified yet." />
        {process.excluded.length > 0 && (
          <div>
            <p className="text-sm font-semibold">
              Not counted <span className="font-normal text-muted-foreground">· {process.excluded.length}</span>
            </p>
            <ul className="mt-2 space-y-1.5">
              {process.excluded.map((p) => (
                <li key={p.employeeId} className="flex items-center gap-3 text-sm">
                  <LevelChip level={p.level} />
                  <span className="flex-1 truncate">{p.employeeName}</span>
                  <span className="text-xs text-muted-foreground">{p.detail}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        <PeopleList
          title={`Nearly qualified (level ${threshold - 1})`}
          people={process.nearlyQualified}
          empty="Nobody eligible is one level away."
          hint="The quickest way to reduce the deficit: one level of development each."
        />
      </DialogContent>
    </Dialog>
  );
}

function PeopleList({ title, people, empty, hint }: { title: string; people: CoverageMember[]; empty: string; hint?: string }) {
  return (
    <div>
      <p className="text-sm font-semibold">
        {title} <span className="font-normal text-muted-foreground">· {people.length}</span>
      </p>
      {hint && <p className="mb-1 text-xs text-muted-foreground">{hint}</p>}
      {people.length === 0 ? (
        <p className="mt-1 text-sm text-muted-foreground">{empty}</p>
      ) : (
        <ul className="mt-2 space-y-1.5">
          {people.map((p) => (
            <li key={p.employeeId} className="flex items-center gap-3 text-sm">
              <LevelChip level={p.level} />
              <span className="flex-1 truncate">{p.employeeName}</span>
              {p.shiftIdentifier && <span className="text-xs text-muted-foreground">Shift {p.shiftIdentifier}</span>}
              <span
                className={cn(
                  "rounded-full px-2 py-0.5 text-[11px] font-semibold",
                  p.countsThisMonth ? "bg-success-soft text-success" : "bg-warning-soft text-warning",
                )}
              >
                {p.availabilityStatus ? (availabilityLabel[p.availabilityStatus] ?? p.availabilityStatus) : "No record"}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
