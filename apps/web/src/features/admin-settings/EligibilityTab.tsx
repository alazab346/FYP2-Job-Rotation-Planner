import { toast } from "sonner";
import { Checkbox } from "@/components/ui/checkbox";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { notifyError } from "@/components/crud/hooks";
import { EmptyRow, LoadingRows, RowNumberCell, RowNumberHead } from "@/components/crud/kit";
import { useEligibility, useEmployees, useProcesses, useSetEligibility } from "@/api/queries";
import { employeeCode } from "@/lib/format";
import { SortableHead } from "@/components/crud/SortableHead";
import { useSort } from "@/components/crud/sorting";

/** Safety/certification eligibility per employee × process (used by the safety/certification check). */
export function EligibilityTab() {
  const employees = useEmployees();
  const processes = useProcesses();
  const eligibility = useEligibility();
  const setEligibility = useSetEligibility();

  const activeEmployees = (employees.data ?? []).filter((e) => e.isActive).sort((a, b) => a.name.localeCompare(b.name));
  const activeProcesses = (processes.data ?? []).filter((p) => p.isActive).sort((a, b) => a.name.localeCompare(b.name));
  const columns = activeProcesses.length + 2; // # + employee + processes
  const isEligible = (employeeId: number, processId: number) =>
    eligibility.data?.find((x) => x.employeeId === employeeId && x.processId === processId)?.status === "eligible";

  const sorting = useSort(activeEmployees, { name: (e) => e.name });

  function toggle(employeeId: number, processId: number, name: string, process: string) {
    const eligible = !isEligible(employeeId, processId);
    setEligibility.mutate(
      { employeeId, processId, eligible },
      {
        onSuccess: () => toast.success(`${name} ${eligible ? "is now" : "is no longer"} eligible for ${process}.`),
        onError: notifyError,
      },
    );
  }

  return (
    <>
      <p className="mb-4 max-w-2xl text-sm text-muted-foreground">
        Tick where the employee holds the safety/certification eligibility the process requires. Actions into a process
        without a tick fail the safety/certification check. Changes save immediately.
      </p>
      <Table className="table-fixed" style={{ minWidth: 268 + activeProcesses.length * 130 }}>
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
                  const pending =
                    setEligibility.isPending &&
                    setEligibility.variables?.employeeId === e.employeeId &&
                    setEligibility.variables?.processId === p.processId;
                  return (
                    <TableCell key={p.processId} className="text-center">
                      <Checkbox
                        checked={isEligible(e.employeeId, p.processId)}
                        disabled={pending}
                        onCheckedChange={() => toggle(e.employeeId, p.processId, e.name, p.name)}
                        aria-label={`${e.name} eligible for ${p.name}`}
                      />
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
