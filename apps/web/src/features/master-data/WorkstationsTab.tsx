import { useCallback } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import type { Process, Workstation } from "@job-planner/shared";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { FormField } from "@/components/FormField";
import { StatusBadge } from "@/components/StatusBadge";
import { useProcesses, useSaveWorkstation, useSetWorkstationActive, useWorkstations } from "@/api/queries";
import { notifyError, useEditDialog, useListFilter } from "@/components/crud/hooks";
import { EmptyRow, FormDialog, ListToolbar, LoadingRows, NumberSelect, RowActions, RowNumberCell, RowNumberHead } from "@/components/crud/kit";
import { workstationSchema, type WorkstationValues } from "./schemas";
import { SortableHead } from "@/components/crud/SortableHead";
import { useSort } from "@/components/crud/sorting";
import { useCan } from "@/auth/auth-context";

/** FR-8: create, update and deactivate workstations associated with a process. */
export function WorkstationsTab() {
  const canManage = useCan()("master_data.manage");
  const workstations = useWorkstations();
  const processes = useProcesses();
  const setActive = useSetWorkstationActive();
  const dialog = useEditDialog<Workstation>();

  const processName = useCallback(
    (id: number) => processes.data?.find((p) => p.processId === id)?.name ?? "—",
    [processes.data],
  );
  const list = useListFilter(workstations.data, (row) => processName(row.processId));
  const sorting = useSort(list.visible, {
    name: (r) => r.name,
    process: (r) => processName(r.processId),
    status: (r) => r.isActive,
  });

  function toggleActive(row: Workstation) {
    setActive.mutate(
      { id: row.workstationId, isActive: !row.isActive },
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
        searchPlaceholder="Search workstations"
        showInactive={list.showInactive}
        onShowInactiveChange={list.setShowInactive}
        addLabel="Add workstation"
        onAdd={canManage ? dialog.openCreate : undefined}
      />
      <Table className="min-w-[560px] table-fixed">
        <TableHeader>
          <TableRow>
            <RowNumberHead />
            <SortableHead column="name" sort={sorting.sort} onSort={sorting.toggle} className="w-[40%]">
              Workstation
            </SortableHead>
            <SortableHead column="process" sort={sorting.sort} onSort={sorting.toggle} className="w-[38%]">
              Process
            </SortableHead>
            <SortableHead column="status" sort={sorting.sort} onSort={sorting.toggle} className="w-[16%]">
              Status
            </SortableHead>
            <TableHead className="w-14" aria-label="Actions" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {workstations.isPending ? (
            <LoadingRows columns={5} />
          ) : list.visible.length === 0 ? (
            <EmptyRow columns={5} message="No workstations match." />
          ) : (
            sorting.sorted.map((row, index) => (
              <TableRow key={row.workstationId} className={row.isActive ? undefined : "text-muted-foreground"}>
                <RowNumberCell index={index} />
                <TableCell className="font-semibold">{row.name}</TableCell>
                <TableCell>{processName(row.processId)}</TableCell>
                <TableCell>
                  <StatusBadge active={row.isActive} />
                </TableCell>
                <TableCell>
                  <RowActions
                    hidden={!canManage}
                    label={row.name}
                    isActive={row.isActive}
                    pending={setActive.isPending && setActive.variables?.id === row.workstationId}
                    onEdit={() => dialog.openEdit(row)}
                    onToggleActive={() => toggleActive(row)}
                  />
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>

      <WorkstationDialog
        key={dialog.version}
        open={dialog.open}
        onOpenChange={dialog.setOpen}
        editing={dialog.editing}
        processes={processes.data ?? []}
      />
    </>
  );
}

function WorkstationDialog({
  open,
  onOpenChange,
  editing,
  processes,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editing: Workstation | null;
  processes: Process[];
}) {
  const save = useSaveWorkstation();
  const form = useForm<WorkstationValues>({
    resolver: zodResolver(workstationSchema),
    defaultValues: { name: editing?.name ?? "", processId: editing?.processId },
  });
  const { errors } = form.formState;

  const options = processes
    .filter((p) => p.isActive || p.processId === editing?.processId)
    .map((p) => ({ value: p.processId, label: p.isActive ? p.name : `${p.name} (inactive)` }));

  const onSubmit = form.handleSubmit((input) =>
    save.mutate(
      { id: editing?.workstationId, input },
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
      title={editing ? "Edit workstation" : "Add workstation"}
      description="Workstation associated with a process."
      submitting={save.isPending}
      submitLabel={editing ? "Save changes" : "Add workstation"}
      onSubmit={onSubmit}
    >
      <FormField label="Workstation name" htmlFor="workstation-name" error={errors.name?.message}>
        <Input id="workstation-name" autoFocus aria-invalid={!!errors.name} {...form.register("name")} />
      </FormField>
      <FormField label="Process" htmlFor="workstation-process" error={errors.processId?.message}>
        <NumberSelect
          control={form.control}
          name="processId"
          id="workstation-process"
          placeholder="Select a process"
          options={options}
          invalid={!!errors.processId}
        />
      </FormField>
    </FormDialog>
  );
}
