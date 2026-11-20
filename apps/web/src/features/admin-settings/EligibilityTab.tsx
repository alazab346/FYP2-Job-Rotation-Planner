import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { notifyError } from "@/components/crud/hooks";
import { EmptyRow, LoadingRows, RowNumberCell, RowNumberHead } from "@/components/crud/kit";
import { useEligibility, useEmployees, useProcesses, useSetEligibility } from "@/api/queries";
import { employeeCode } from "@/lib/format";
import { SortableHead } from "@/components/crud/SortableHead";
import { useSort } from "@/components/crud/sorting";
import { CERTIFICATION_STATUSES, RESTRICTION_STATUSES } from "./constraintMeta";
import { cn } from "@/lib/utils";

type EligibilityRecord = { eligibilityType: string; status: string };

function statusOptions(type: string) {
  if (type === "process_restriction") return RESTRICTION_STATUSES;
  return CERTIFICATION_STATUSES;
}

function statusColor(type: string, status: string) {
  if (type === "process_restriction") return "bg-destructive/10 text-destructive";
  if (status === "certified") return "bg-success-soft text-success";
  if (status === "pending") return "bg-warning/10 text-warning";
  return "bg-muted text-muted-foreground";
}

function statusLabel(type: string, status: string) {
  if (type === "process_restriction") {
    return RESTRICTION_STATUSES.find((s) => s.value === status)?.label ?? status;
  }
  return CERTIFICATION_STATUSES.find((s) => s.value === status)?.label ?? status;
}

function typeLabel(type: string) {
  if (type === "process_restriction") return "Restriction";
  if (type === "certification") return "Cert";
  return type;
}

export function EligibilityTab() {
  const employees = useEmployees();
  const processes = useProcesses();
  const eligibility = useEligibility();
  const setEligibility = useSetEligibility();

  const activeEmployees = (employees.data ?? []).filter((e) => e.isActive).sort((a, b) => a.name.localeCompare(b.name));
  const activeProcesses = (processes.data ?? []).filter((p) => p.isActive).sort((a, b) => a.name.localeCompare(b.name));
  const columns = activeProcesses.length + 2;

  const getRecord = (employeeId: number, processId: number): EligibilityRecord | undefined =>
    eligibility.data?.find((x) => x.employeeId === employeeId && x.processId === processId);

  const sorting = useSort(activeEmployees, { name: (e) => e.name });

  function changeStatus(employeeId: number, processId: number, name: string, process: string, eligibilityType: string, newStatus: string) {
    setEligibility.mutate(
      { employeeId, processId, eligibilityType, status: newStatus },
      {
        onSuccess: () => toast.success(`${name} — ${process}: ${statusLabel(eligibilityType, newStatus)}.`),
        onError: notifyError,
      },
    );
  }

  return (
    <>
      <p className="mb-4 max-w-2xl text-sm text-muted-foreground">
        Eligibility records per employee and process. <strong>Certification</strong> tracks whether the
        employee holds the safety/certification a process requires (certified, not certified, or pending).
        A <strong>process restriction</strong> blocks an employee from that process while active. Changes
        save immediately.
      </p>
      <div className="mb-3 flex flex-wrap gap-3 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block size-2.5 rounded-sm bg-success-soft" /> Certified
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block size-2.5 rounded-sm bg-warning/20" /> Pending
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block size-2.5 rounded-sm bg-muted" /> Not certified
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block size-2.5 rounded-sm bg-destructive/15" /> Restriction
        </span>
      </div>
      <Table className="table-fixed" style={{ minWidth: 268 + activeProcesses.length * 160 }}>
        <TableHeader>
          <TableRow>
            <RowNumberHead />
            <SortableHead column="name" sort={sorting.sort} onSort={sorting.toggle} className="w-[220px]">
              Employee
            </SortableHead>
            {activeProcesses.map((p) => (
              <TableHead key={p.processId} className="text-center whitespace-normal">
                {p.name}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {employees.isPending || processes.isPending || eligibility.isPending ? (
            <LoadingRows columns={Math.max(columns, 3)} />
          ) : activeEmployees.length === 0 || activeProcesses.length === 0 ? (
            <EmptyRow columns={columns} message="Needs at least one active employee and process." />
          ) : (
            sorting.sorted.map((e, index) => (
              <TableRow key={e.employeeId}>
                <RowNumberCell index={index} />
                <TableCell>
                  <span className="font-semibold">{e.name}</span>
                  <span className="ml-2 text-xs text-muted-foreground tabular-nums">{employeeCode(e.employeeId)}</span>
                </TableCell>
                {activeProcesses.map((p) => {
                  const record = getRecord(e.employeeId, p.processId);
                  const pending =
                    setEligibility.isPending &&
                    setEligibility.variables?.employeeId === e.employeeId &&
                    setEligibility.variables?.processId === p.processId;
                  if (!record) {
                    return (
                      <TableCell key={p.processId} className="text-center">
                        <span className="text-xs text-muted-foreground/50">—</span>
                      </TableCell>
                    );
                  }
                  return (
                    <TableCell key={p.processId} className="text-center">
                      <div className="inline-flex flex-col items-center gap-1">
                        <Badge variant="outline" className={cn("text-[10px] px-1.5 py-0", statusColor(record.eligibilityType, record.status))}>
                          {typeLabel(record.eligibilityType)}
                        </Badge>
                        <Select
                          value={record.status}
                          disabled={pending}
                          onValueChange={(v) =>
                            changeStatus(e.employeeId, p.processId, e.name, p.name, record.eligibilityType, v)
                          }
                        >
                          <SelectTrigger
                            className="h-7 w-28 text-xs"
                            aria-label={`${e.name} ${p.name} eligibility status`}
                          >
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {statusOptions(record.eligibilityType).map((s) => (
                              <SelectItem key={s.value} value={s.value}>
                                {s.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </TableCell>
                  );
                })}
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </>
  );
}
