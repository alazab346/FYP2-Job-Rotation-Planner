import { useState } from "react";
import { toast } from "sonner";
import { LoaderCircle, RotateCcw, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHeader, TableRow } from "@/components/ui/table";
import { PeriodSelect } from "@/components/PeriodSelect";
import { notifyError } from "@/components/crud/hooks";
import { EmptyRow, LoadingRows, RowNumberCell, RowNumberHead } from "@/components/crud/kit";
import { useAvailability, useEmployees, useSaveAvailability } from "@/api/queries";
import { employeeCode } from "@/lib/format";
import { formatPeriod } from "@/lib/period";
import { usePeriodParam } from "@/lib/period-param";
import { AVAILABILITY_STATUSES, SHIFTS } from "./constraintMeta";
import { SortableHead } from "@/components/crud/SortableHead";
import { useSort } from "@/components/crud/sorting";

type Entry = { shiftIdentifier: string; availabilityStatus: string };

/** Availability and shift per employee per planning period (used by availability + shift checks). */
export function AvailabilityTab() {
  const [period, setPeriod] = usePeriodParam();
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-xl text-sm text-muted-foreground">
          Shift and availability of each active employee for the selected month. Employees who are not available
          receive no development action that month.
        </p>
        <PeriodSelect value={period} onChange={setPeriod} markPlans={false} />
      </div>
      <AvailabilityTable key={period} period={period} />
    </>
  );
}

function AvailabilityTable({ period }: { period: string }) {
  const employees = useEmployees();
  const availability = useAvailability(period);
  const save = useSaveAvailability(period);
  const [edits, setEdits] = useState<Record<number, Entry>>({});

  const active = (employees.data ?? []).filter((e) => e.isActive).sort((a, b) => a.name.localeCompare(b.name));
  const saved = (employeeId: number): Entry | undefined => {
    const row = availability.data?.find((a) => a.employeeId === employeeId);
    return row && { shiftIdentifier: row.shiftIdentifier, availabilityStatus: row.availabilityStatus };
  };
  const current = (employeeId: number) => edits[employeeId] ?? saved(employeeId);
  const sorting = useSort(active, {
    name: (e) => e.name,
    shift: (e) => current(e.employeeId)?.shiftIdentifier,
    availability: (e) => AVAILABILITY_STATUSES.find((s) => s.value === current(e.employeeId)?.availabilityStatus)?.label,
  });
  const dirty = Object.entries(edits).filter(([id, entry]) => {
    const s = saved(Number(id));
    return !s || s.shiftIdentifier !== entry.shiftIdentifier || s.availabilityStatus !== entry.availabilityStatus;
  });

  function change(employeeId: number, patch: Partial<Entry>) {
    setEdits((all) => ({
      ...all,
      [employeeId]: { ...(current(employeeId) ?? { shiftIdentifier: "A", availabilityStatus: "available" }), ...patch },
    }));
  }

  function onSave() {
    save.mutate(
      dirty.map(([employeeId, entry]) => ({ employeeId: Number(employeeId), ...entry })),
      {
        onSuccess: () => {
          toast.success(`Availability saved for ${formatPeriod(period)}.`);
          setEdits({});
        },
        onError: notifyError,
      },
    );
  }

  return (
    <>
      <Table className="min-w-[620px] table-fixed">
        <TableHeader>
          <TableRow>
            <RowNumberHead />
            <SortableHead column="name" sort={sorting.sort} onSort={sorting.toggle} className="w-[40%]">
              Employee
            </SortableHead>
            <SortableHead column="shift" sort={sorting.sort} onSort={sorting.toggle} className="w-[25%]">
              Shift
            </SortableHead>
            <SortableHead column="availability" sort={sorting.sort} onSort={sorting.toggle} className="w-[35%]">
              Availability
            </SortableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {employees.isPending || availability.isPending ? (
            <LoadingRows columns={4} />
          ) : active.length === 0 ? (
            <EmptyRow columns={4} message="No active employees." />
          ) : (
            sorting.sorted.map((e, index) => {
              const entry = current(e.employeeId);
              return (
                <TableRow key={e.employeeId}>
                  <RowNumberCell index={index} />
                  <TableCell>
                    <span className="font-semibold">{e.name}</span>
                    <span className="ml-2 text-xs text-muted-foreground tabular-nums">{employeeCode(e.employeeId)}</span>
                  </TableCell>
                  <TableCell>
                    <Select value={entry?.shiftIdentifier ?? ""} onValueChange={(v) => change(e.employeeId, { shiftIdentifier: v })}>
                      <SelectTrigger className="w-32" aria-label={`Shift for ${e.name}`}>
                        <SelectValue placeholder="Not set" />
                      </SelectTrigger>
                      <SelectContent>
                        {SHIFTS.map((s) => (
                          <SelectItem key={s} value={s}>
                            Shift {s}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </TableCell>
                  <TableCell>
                    <Select
                      value={entry?.availabilityStatus ?? ""}
                      onValueChange={(v) => change(e.employeeId, { availabilityStatus: v })}
                    >
                      <SelectTrigger className="w-44" aria-label={`Availability for ${e.name}`}>
                        <SelectValue placeholder="Not set" />
                      </SelectTrigger>
                      <SelectContent>
                        {AVAILABILITY_STATUSES.map((s) => (
                          <SelectItem key={s.value} value={s.value}>
                            {s.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </TableCell>
                </TableRow>
              );
            })
          )}
        </TableBody>
      </Table>
      <div className="mt-4 flex justify-end gap-2">
        <Button variant="outline" disabled={!dirty.length || save.isPending} onClick={() => setEdits({})}>
          <RotateCcw />
          Discard
        </Button>
        <Button disabled={!dirty.length || save.isPending} onClick={onSave}>
          {save.isPending ? <LoaderCircle className="animate-spin" /> : <Save />}
          Save {dirty.length > 0 && `(${dirty.length})`}
        </Button>
      </div>
    </>
  );
}
