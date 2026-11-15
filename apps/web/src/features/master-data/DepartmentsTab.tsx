import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import type { Department } from "@job-planner/shared";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { FormField } from "@/components/FormField";
import { StatusBadge } from "@/components/StatusBadge";
import {
  useDepartments,
  useEmployees,
  useProcesses,
  useSaveDepartment,
  useSetDepartmentActive,
} from "@/api/queries";
import { notifyError, useEditDialog, useListFilter } from "@/components/crud/hooks";
import { EmptyRow, FormDialog, ListToolbar, LoadingRows, RowActions, RowNumberCell, RowNumberHead } from "@/components/crud/kit";
import { departmentSchema, type DepartmentValues } from "./schemas";
import { SortableHead } from "@/components/crud/SortableHead";
import { useSort } from "@/components/crud/sorting";
import { useCan } from "@/auth/auth-context";

/** FR-5: create, update and deactivate departments (the pilot area). */
export function DepartmentsTab() {
  const canManage = useCan()("master_data.manage");
  const departments = useDepartments();
  const employees = useEmployees();
  const processes = useProcesses();
  const setActive = useSetDepartmentActive();
  const dialog = useEditDialog<Department>();
  const list = useListFilter(departments.data);

  const countIn = (rows: { departmentId: number; isActive: boolean }[] | undefined, id: number) =>
    rows?.filter((r) => r.departmentId === id && r.isActive).length ?? 0;
  const sorting = useSort(list.visible, {
    name: (r) => r.name,
    employees: (r) => countIn(employees.data, r.departmentId),
    processes: (r) => countIn(processes.data, r.departmentId),
    status: (r) => r.isActive,
  });

  function toggleActive(row: Department) {
    setActive.mutate(
      { id: row.departmentId, isActive: !row.isActive },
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
        searchPlaceholder="Search departments"
        showInactive={list.showInactive}
        onShowInactiveChange={list.setShowInactive}
        addLabel="Add department"
        onAdd={canManage ? dialog.openCreate : undefined}
      />
      <Table className="min-w-[640px] table-fixed">
        <TableHeader>
          <TableRow>
            <RowNumberHead />
            <SortableHead column="name" sort={sorting.sort} onSort={sorting.toggle} className="w-[36%]">
              Department
            </SortableHead>
            <SortableHead column="employees" sort={sorting.sort} onSort={sorting.toggle} className="w-[20%]" align="center">
              Active employees
            </SortableHead>
            <SortableHead column="processes" sort={sorting.sort} onSort={sorting.toggle} className="w-[20%]" align="center">
              Active processes
            </SortableHead>
            <SortableHead column="status" sort={sorting.sort} onSort={sorting.toggle} className="w-[18%]">
              Status
            </SortableHead>
            <TableHead className="w-14" aria-label="Actions" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {departments.isPending ? (
            <LoadingRows columns={6} />
          ) : list.visible.length === 0 ? (
            <EmptyRow columns={6} message="No departments match." />
          ) : (
            sorting.sorted.map((row, index) => (
              <TableRow key={row.departmentId} className={row.isActive ? undefined : "text-muted-foreground"}>
                <RowNumberCell index={index} />
                <TableCell className="font-semibold">{row.name}</TableCell>
                <TableCell className="text-center tabular-nums">{countIn(employees.data, row.departmentId)}</TableCell>
                <TableCell className="text-center tabular-nums">{countIn(processes.data, row.departmentId)}</TableCell>
                <TableCell>
                  <StatusBadge active={row.isActive} />
                </TableCell>
                <TableCell>
                  <RowActions
                    hidden={!canManage}
                    label={row.name}
                    isActive={row.isActive}
                    pending={setActive.isPending && setActive.variables?.id === row.departmentId}
                    onEdit={() => dialog.openEdit(row)}
                    onToggleActive={() => toggleActive(row)}
                  />
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>

      <DepartmentDialog key={dialog.version} open={dialog.open} onOpenChange={dialog.setOpen} editing={dialog.editing} />
    </>
  );
}

function DepartmentDialog({
  open,
  onOpenChange,
  editing,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editing: Department | null;
}) {
  const save = useSaveDepartment();
  const form = useForm<DepartmentValues>({
    resolver: zodResolver(departmentSchema),
    defaultValues: { name: editing?.name ?? "" },
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit((input) =>
    save.mutate(
      { id: editing?.departmentId, input },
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
      title={editing ? "Edit department" : "Add department"}
      description="Departments represent the selected pilot area."
      submitting={save.isPending}
      submitLabel={editing ? "Save changes" : "Add department"}
      onSubmit={onSubmit}
    >
      <FormField label="Department name" htmlFor="department-name" error={errors.name?.message}>
        <Input id="department-name" autoFocus aria-invalid={!!errors.name} {...form.register("name")} />
      </FormField>
    </FormDialog>
  );
}
