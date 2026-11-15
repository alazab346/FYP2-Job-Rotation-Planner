import { useCallback } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import type { Department, Employee } from "@job-planner/shared";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { FormField } from "@/components/FormField";
import { StatusBadge } from "@/components/StatusBadge";
import { useDepartments, useEmployees, useSaveEmployee, useSetEmployeeActive } from "@/api/queries";
import { employeeCode, initials } from "@/lib/format";
import { notifyError, useEditDialog, useListFilter } from "@/components/crud/hooks";
import { EmptyRow, FormDialog, ListToolbar, LoadingRows, NumberSelect, RowActions, RowNumberCell, RowNumberHead } from "@/components/crud/kit";
import { employeeSchema, type EmployeeValues } from "./schemas";
import { SortableHead } from "@/components/crud/SortableHead";
import { useSort } from "@/components/crud/sorting";
import { useCan } from "@/auth/auth-context";

/** FR-6: create, update and deactivate employee master records within a department. */
export function EmployeesTab() {
  const canManage = useCan()("master_data.manage");
  const employees = useEmployees();
  const departments = useDepartments();
  const setActive = useSetEmployeeActive();
  const dialog = useEditDialog<Employee>();

  const departmentName = useCallback(
    (id: number) => departments.data?.find((d) => d.departmentId === id)?.name ?? "—",
    [departments.data],
  );
  const list = useListFilter(employees.data, (row) => `${departmentName(row.departmentId)} ${employeeCode(row.employeeId)}`);
  const sorting = useSort(list.visible, {
    name: (r) => r.name,
    department: (r) => departmentName(r.departmentId),
    account: (r) => r.userId !== null,
    status: (r) => r.isActive,
  });

  function toggleActive(row: Employee) {
    setActive.mutate(
      { id: row.employeeId, isActive: !row.isActive },
      {
        onSuccess: () => toast.success(`${row.name} ${row.isActive ? "deactivated" : "reactivated"}.`),
        onError: notifyError,
      },
    );
  }

  return (
    <>
      <ListToolbar
        search={list.search}
        onSearchChange={list.setSearch}
        searchPlaceholder="Search employees"
        showInactive={list.showInactive}
        onShowInactiveChange={list.setShowInactive}
        addLabel="Add employee"
        onAdd={canManage ? dialog.openCreate : undefined}
      />
      <Table className="min-w-[680px] table-fixed">
        <TableHeader>
          <TableRow>
            <RowNumberHead />
            <SortableHead column="name" sort={sorting.sort} onSort={sorting.toggle} className="w-[30%]">
              Employee
            </SortableHead>
            <SortableHead column="department" sort={sorting.sort} onSort={sorting.toggle} className="w-[26%]">
              Department
            </SortableHead>
            <SortableHead column="account" sort={sorting.sort} onSort={sorting.toggle} className="w-[22%]">
              Self-service account
            </SortableHead>
            <SortableHead column="status" sort={sorting.sort} onSort={sorting.toggle} className="w-[16%]">
              Status
            </SortableHead>
            <TableHead className="w-14" aria-label="Actions" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {employees.isPending ? (
            <LoadingRows columns={6} />
          ) : list.visible.length === 0 ? (
            <EmptyRow columns={6} message="No employees match." />
          ) : (
            sorting.sorted.map((row, index) => (
              <TableRow key={row.employeeId} className={row.isActive ? undefined : "text-muted-foreground"}>
                <RowNumberCell index={index} />
                <TableCell>
                  <div className="flex items-center gap-2.5">
                    <span className="grid size-8 place-items-center rounded-full bg-secondary text-xs font-semibold">
                      {initials(row.name)}
                    </span>
                    <span className="min-w-0 leading-tight">
                      <span className="block truncate font-semibold">{row.name}</span>
                      <span className="block text-xs text-muted-foreground tabular-nums">{employeeCode(row.employeeId)}</span>
                    </span>
                  </div>
                </TableCell>
                <TableCell>{departmentName(row.departmentId)}</TableCell>
                <TableCell>
                  {row.userId ? (
                    <span className="text-sm font-medium text-success">Linked</span>
                  ) : (
                    <span className="text-sm text-muted-foreground">Not registered</span>
                  )}
                </TableCell>
                <TableCell>
                  <StatusBadge active={row.isActive} />
                </TableCell>
                <TableCell>
                  <RowActions
                    hidden={!canManage}
                    label={row.name}
                    isActive={row.isActive}
                    pending={setActive.isPending && setActive.variables?.id === row.employeeId}
                    onEdit={() => dialog.openEdit(row)}
                    onToggleActive={() => toggleActive(row)}
                  />
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
      <p className="mt-3 text-xs text-muted-foreground">
        Employees register their own self-service account later (FR-4); it links to the record here, so no duplicate
        employee is created.
      </p>

      <EmployeeDialog
        key={dialog.version}
        open={dialog.open}
        onOpenChange={dialog.setOpen}
        editing={dialog.editing}
        departments={departments.data ?? []}
      />
    </>
  );
}

function EmployeeDialog({
  open,
  onOpenChange,
  editing,
  departments,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editing: Employee | null;
  departments: Department[];
}) {
  const save = useSaveEmployee();
  const form = useForm<EmployeeValues>({
    resolver: zodResolver(employeeSchema),
    defaultValues: { name: editing?.name ?? "", departmentId: editing?.departmentId },
  });
  const { errors } = form.formState;

  // Active departments, plus the current one when editing a record in an inactive department.
  const options = departments
    .filter((d) => d.isActive || d.departmentId === editing?.departmentId)
    .map((d) => ({ value: d.departmentId, label: d.isActive ? d.name : `${d.name} (inactive)` }));

  const onSubmit = form.handleSubmit((input) =>
    save.mutate(
      { id: editing?.employeeId, input },
      {
        onSuccess: (row) => {
          toast.success(editing ? `${row.name} updated.` : `${row.name} added.`);
          onOpenChange(false);
        },
        onError: notifyError,
      },
    ),
  );

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={editing ? "Edit employee" : "Add employee"}
      description="Employee master record within a department."
      submitting={save.isPending}
      submitLabel={editing ? "Save changes" : "Add employee"}
      onSubmit={onSubmit}
    >
      <FormField label="Full name" htmlFor="employee-name" error={errors.name?.message}>
        <Input id="employee-name" autoFocus aria-invalid={!!errors.name} {...form.register("name")} />
      </FormField>
      <FormField label="Department" htmlFor="employee-department" error={errors.departmentId?.message}>
        <NumberSelect
          control={form.control}
          name="departmentId"
          id="employee-department"
          placeholder="Select a department"
          options={options}
          invalid={!!errors.departmentId}
        />
      </FormField>
    </FormDialog>
  );
}
