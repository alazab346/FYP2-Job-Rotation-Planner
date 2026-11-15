import { useState } from "react";
import { Eye } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { GrowBar, Reveal } from "@/components/motion/Motion";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PeriodSelect } from "@/components/PeriodSelect";
import { LevelChip } from "@/components/competency/LevelChip";
import { EmptyRow, RowNumberCell, RowNumberHead } from "@/components/crud/kit";
import { SortableHead } from "@/components/crud/SortableHead";
import { useSort } from "@/components/crud/sorting";
import { useCoverage } from "@/api/queries";
import type { CoveragePerson, ProcessCoverage } from "@/api/mock/server";
import { defaultPlanningPeriod, formatPeriod } from "@/lib/period";
import { cn } from "@/lib/utils";

const availabilityLabel: Record<string, string> = {
  available: "Available",
  on_leave: "On leave",
  unavailable: "Unavailable",
};

/** FR-24, FR-25, FR-43: Process Backup-Risk View. */
export function BackupRiskTab() {
  const [period, setPeriod] = useState(defaultPlanningPeriod);
  const coverage = useCoverage(period);
  const [detail, setDetail] = useState<ProcessCoverage | null>(null);

  const rows = coverage.data?.processes ?? [];
  const threshold = coverage.data?.threshold ?? 3;
  const atRisk = rows.filter((r) => r.atRisk);
  const totalDeficit = rows.reduce((sum, r) => sum + r.coverageDeficit, 0);

  // Default order: at-risk first, biggest deficit, then most critical.
  const ranked = [...rows].sort(
    (a, b) => Number(b.atRisk) - Number(a.atRisk) || b.coverageDeficit - a.coverageDeficit || b.criticalityRating - a.criticalityRating,
  );
  const sorting = useSort(ranked, {
    name: (r) => r.name,
    criticality: (r) => r.criticalityRating,
    required: (r) => r.minQualifiedOperators,
    qualified: (r) => r.qualifiedCount,
    available: (r) => r.availableQualifiedCount,
    deficit: (r) => r.coverageDeficit,
    status: (r) => r.atRisk,
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-sm text-muted-foreground">
          A process is <strong className="text-danger">at backup risk</strong> when its available qualified operators (level{" "}
          {threshold} or above, not on leave) fall below its required minimum. Deficit = max(0, required − available
          qualified).
        </p>
        <PeriodSelect value={period} onChange={setPeriod} />
      </div>

      <Reveal as="section" className="grid gap-4 sm:grid-cols-3">
        <Stat label="Processes at risk" value={coverage.isPending ? "…" : `${atRisk.length} of ${rows.length}`} tone={atRisk.length ? "danger" : "success"} />
        <Stat label="Total coverage deficit" value={coverage.isPending ? "…" : String(totalDeficit)} note="qualified operators missing" tone={totalDeficit ? "danger" : "success"} />
        <Stat label="Qualified-backup threshold" value={`Level ${threshold}+`} note="Configurable placeholder (pending HICOM)" />
      </Reveal>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg font-bold">Coverage by process · {formatPeriod(period)}</CardTitle>
          <CardDescription>Bars show available qualified operators against the required minimum.</CardDescription>
        </CardHeader>
        <CardContent>
          {coverage.isPending ? (
            <Skeleton className="h-60 w-full" />
          ) : (
            <Table className="min-w-[860px] table-fixed">
              <TableHeader>
                <TableRow>
                  <RowNumberHead />
                  <SortableHead column="name" sort={sorting.sort} onSort={sorting.toggle} className="w-[19%]">
                    Process
                  </SortableHead>
                  <SortableHead column="criticality" sort={sorting.sort} onSort={sorting.toggle} className="w-[11%]" align="center">
                    Criticality
                  </SortableHead>
                  <SortableHead column="required" sort={sorting.sort} onSort={sorting.toggle} className="w-[11%]" align="center">
                    Required
                  </SortableHead>
                  <SortableHead column="qualified" sort={sorting.sort} onSort={sorting.toggle} className="w-[11%]" align="center">
                    Qualified
                  </SortableHead>
                  <SortableHead column="available" sort={sorting.sort} onSort={sorting.toggle} className="w-[19%]">
                    Available qualified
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
                    const ratio = r.minQualifiedOperators ? Math.min(1, r.availableQualifiedCount / r.minQualifiedOperators) : 1;
                    return (
                      <TableRow key={r.processId}>
                        <RowNumberCell index={index} />
                        <TableCell className="font-semibold">{r.name}</TableCell>
                        <TableCell className="text-center tabular-nums">{r.criticalityRating}/5</TableCell>
                        <TableCell className="text-center tabular-nums">{r.minQualifiedOperators}</TableCell>
                        <TableCell className="text-center tabular-nums">{r.qualifiedCount}</TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <GrowBar ratio={ratio} className="h-2 flex-1" fillClassName={r.atRisk ? "bg-danger" : "bg-success"} />
                            <span className="w-12 text-right text-xs tabular-nums">
                              {r.availableQualifiedCount}/{r.minQualifiedOperators}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell className={cn("text-center font-bold tabular-nums", r.coverageDeficit ? "text-danger" : "text-muted-foreground")}>
                          {r.coverageDeficit}
                        </TableCell>
                        <TableCell>
                          <span
                            className={cn(
                              "rounded-full px-2.5 py-0.5 text-xs font-semibold",
                              r.atRisk ? "bg-danger-soft text-danger" : "bg-success-soft text-success",
                            )}
                          >
                            {r.atRisk ? "At risk" : "Covered"}
                          </span>
                        </TableCell>
                        <TableCell>
                          <Button variant="ghost" size="icon-sm" aria-label={`Details for ${r.name}`} onClick={() => setDetail(r)}>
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

      {detail && <CoverageDialog process={detail} threshold={threshold} period={period} onClose={() => setDetail(null)} />}
    </div>
  );
}

function Stat({ label, value, note, tone }: { label: string; value: string; note?: string; tone?: "danger" | "success" }) {
  return (
    <Card size="sm">
      <CardContent>
        <p className="text-sm text-muted-foreground">{label}</p>
        <p className={cn("font-heading text-2xl font-extrabold tabular-nums", tone === "danger" && "text-danger", tone === "success" && "text-success")}>
          {value}
        </p>
        {note && <p className="text-xs text-muted-foreground">{note}</p>}
      </CardContent>
    </Card>
  );
}

function CoverageDialog({
  process,
  threshold,
  period,
  onClose,
}: {
  process: ProcessCoverage;
  threshold: number;
  period: string;
  onClose: () => void;
}) {
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{process.name}</DialogTitle>
          <DialogDescription>
            {formatPeriod(period)} · needs {process.minQualifiedOperators} qualified · {process.availableQualifiedCount} available ·
            deficit {process.coverageDeficit}
          </DialogDescription>
        </DialogHeader>
        <PeopleList
          title={`Qualified (level ${threshold}+)`}
          people={process.qualified}
          empty="Nobody is qualified yet."
        />
        <PeopleList
          title={`Nearly qualified (level ${threshold - 1})`}
          people={process.nearlyQualified}
          empty="Nobody is one level away."
          hint="The quickest way to reduce the deficit: one level of development each."
        />
      </DialogContent>
    </Dialog>
  );
}

function PeopleList({ title, people, empty, hint }: { title: string; people: CoveragePerson[]; empty: string; hint?: string }) {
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
              <span className="flex-1 truncate">{p.name}</span>
              <span
                className={cn(
                  "rounded-full px-2 py-0.5 text-[11px] font-semibold",
                  p.availability === "available" ? "bg-success-soft text-success" : "bg-warning-soft text-warning",
                )}
              >
                {availabilityLabel[p.availability] ?? p.availability}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
