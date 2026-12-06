import { useState } from "react";
import { toast } from "sonner";
import { LoaderCircle, RotateCcw, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PageHeader } from "@/components/PageHeader";
import { PeriodSelect } from "@/components/PeriodSelect";
import { SyntheticDataNotice } from "@/components/SyntheticDataNotice";
import { notifyError } from "@/components/crud/hooks";
import { EmptyRow, LoadingRows, RowNumberCell, RowNumberHead } from "@/components/crud/kit";
import { useOperationalNeeds, useProcesses, useSaveOperationalNeeds } from "@/api/queries";
import { formatPeriod } from "@/lib/period";
import { usePeriodParam } from "@/lib/period-param";
import { cn } from "@/lib/utils";
import { SortableHead } from "@/components/crud/SortableHead";
import { useSort } from "@/components/crud/sorting";

/** Need scale is a placeholder pending HICOM confirmation (O-02). */
const NEED_LEVELS = [
  { value: 1, label: "Low" },
  { value: 2, label: "Moderate" },
  { value: 3, label: "Elevated" },
  { value: 4, label: "High" },
  { value: 5, label: "Very high" },
] as const;

const levelTone = ["", "bg-muted text-muted-foreground", "bg-info-soft text-info", "bg-warning-soft text-warning", "bg-danger-soft text-danger", "bg-danger text-white"];

/** FR-26: Administrators record the operational need of each process for a planning period. */
export function OperationalNeedPage() {
  const [period, setPeriod] = usePeriodParam();

  return (
    <>
      <PageHeader
        kicker="ADMINISTRATION · PRIORITY SCORING"
        title="Operational need"
        description="How much each process needs extra qualified people in a planning period. It is one of the four factors in the development priority score."
        actions={<PeriodSelect value={period} onChange={setPeriod} markPlans={false} />}
      />
      <SyntheticDataNotice />
      {/* key: switching period starts a fresh, unedited form */}
      <NeedTable key={period} period={period} />
    </>
  );
}

function NeedTable({ period }: { period: string }) {
  const processes = useProcesses();
  const needs = useOperationalNeeds(period);
  const save = useSaveOperationalNeeds(period);
  const [edits, setEdits] = useState<Record<number, number>>({});

  const activeProcesses = (processes.data ?? []).filter((p) => p.isActive).sort((a, b) => a.name.localeCompare(b.name));
  const saved = (processId: number) => needs.data?.find((n) => n.processId === processId)?.needLevel;
  const current = (processId: number) => edits[processId] ?? saved(processId);
  const dirty = Object.entries(edits).filter(([id, level]) => saved(Number(id)) !== level);
  const missing = activeProcesses.filter((p) => current(p.processId) === undefined).length;
  const sorting = useSort(activeProcesses, {
    name: (p) => p.name,
    need: (p) => current(p.processId),
  });

  function onSave() {
    save.mutate(
      dirty.map(([processId, needLevel]) => ({ processId: Number(processId), needLevel })),
      {
        onSuccess: () => {
          toast.success(`Operational need saved for ${formatPeriod(period)}.`);
          setEdits({});
        },
        onError: notifyError,
      },
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg font-bold">{formatPeriod(period)}</CardTitle>
        <CardDescription>
          {missing > 0
            ? `${missing} active process${missing === 1 ? " has" : "es have"} no value yet for this period.`
            : "Every active process has a value for this period."}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Table className="min-w-[560px] table-fixed">
          <TableHeader>
            <TableRow>
              <RowNumberHead />
              <SortableHead column="name" sort={sorting.sort} onSort={sorting.toggle} className="w-[40%]">
              Process
            </SortableHead>
              <SortableHead column="need" sort={sorting.sort} onSort={sorting.toggle} className="w-[30%]">
              Need level
            </SortableHead>
              <TableHead className="w-[30%]">Scale</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {processes.isPending || needs.isPending ? (
              <LoadingRows columns={4} />
            ) : activeProcesses.length === 0 ? (
              <EmptyRow columns={4} message="No active processes. Add them under Master data." />
            ) : (
              sorting.sorted.map((p, index) => {
                const level = current(p.processId);
                const changed = edits[p.processId] !== undefined && edits[p.processId] !== saved(p.processId);
                return (
                  <TableRow key={p.processId}>
                    <RowNumberCell index={index} />
                    <TableCell className="font-semibold">
                      {p.name}
                      {changed && <span className="ml-2 text-xs font-normal text-warning">unsaved</span>}
                    </TableCell>
                    <TableCell>
                      <Select
                        value={level === undefined ? "" : String(level)}
                        onValueChange={(v) => setEdits((e) => ({ ...e, [p.processId]: Number(v) }))}
                      >
                        <SelectTrigger className="w-44" aria-label={`Need level for ${p.name}`}>
                          <SelectValue placeholder="Not set" />
                        </SelectTrigger>
                        <SelectContent>
                          {NEED_LEVELS.map((l) => (
                            <SelectItem key={l.value} value={String(l.value)}>
                              {l.value} · {l.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </TableCell>
                    <TableCell>
                      {level === undefined ? (
                        <span className="text-sm text-muted-foreground">—</span>
                      ) : (
                        <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-semibold select-none", levelTone[level])}>
                          {NEED_LEVELS[level - 1].label}
                        </span>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-muted-foreground">
            Scale 1 (low) to 5 (very high) is a placeholder pending HICOM confirmation.
          </p>
          <div className="flex gap-2">
            <Button variant="outline" disabled={!dirty.length || save.isPending} onClick={() => setEdits({})}>
              <RotateCcw />
              Discard
            </Button>
            <Button disabled={!dirty.length || save.isPending} onClick={onSave}>
              {save.isPending ? <LoaderCircle className="animate-spin" /> : <Save />}
              Save {dirty.length > 0 && `(${dirty.length})`}
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
