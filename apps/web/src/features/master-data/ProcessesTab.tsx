import { useCallback } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import type { Department, Process } from "@job-planner/shared";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { FormField } from "@/components/FormField";
import { StatusBadge } from "@/components/StatusBadge";
import {
  useDepartments,
  useProcesses,
  useSaveProcess,
  useSetProcessActive,
  useWorkstations,
} from "@/api/queries";
import { cn } from "@/lib/utils";
import { notifyError, useEditDialog, useListFilter } from "@/components/crud/hooks";
import { EmptyRow, FormDialog, ListToolbar, LoadingRows, NumberSelect, RowActions, RowNumberCell, RowNumberHead } from "@/components/crud/kit";
import { CRITICALITY_MAX, CRITICALITY_MIN, processSchema, type ProcessValues } from "./schemas";
import { SortableHead } from "@/components/crud/SortableHead";
import { useSort } from "@/components/crud/sorting";
import { useCan } from "@/auth/auth-context";

/** FR-7, FR-9, FR-10: processes, their minimum qualified operators and criticality rating. */
export function ProcessesTab() {
  const canManage = useCan()("master_data.manage");
  const processes = useProcesses();
  const departments = useDepartments();
  const workstations = useWorkstations();
  const setActive = useSetProcessActive();
  const dialog = useEditDialog<Process>();

  const departmentName = useCallback(
    (id: number) => departments.data?.find((d) => d.departmentId === id)?.name ?? "—",
    [departments.data],
  );
  const list = useListFilter(processes.data, (row) => departmentName(row.departmentId));
  const workstationCount = (processId: number) =>
    workstations.data?.filter((w) => w.processId === processId && w.isActive).length ?? 0;
  const sorting = useSort(list.visible, {
    name: (r) => r.name,
    department: (r) => departmentName(r.departmentId),
    min: (r) => r.minQualifiedOperators,
    criticality: (r) => r.criticalityRating,
    workstations: (r) => workstationCount(r.processId),
    status: (r) => r.isActive,
  });

  function toggleActive(row: Process) {
    setActive.mutate(
      { id: row.processId, isActive: !row.isActive },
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
        searchPlaceholder="Search processes"
        showInactive={list.showInactive}
        onShowInactiveChange={list.setShowInactive}
        addLabel="Add process"
        onAdd={canManage ? dialog.openCreate : undefined}
      />
      <Table className="min-w-[860px] table-fixed">
        <TableHeader>
          <TableRow>
            <RowNumberHead />
            <SortableHead column="name" sort={sorting.sort} onSort={sorting.toggle} className="w-[20%]">
              Process
            </SortableHead>
            <SortableHead column="department" sort={sorting.sort} onSort={sorting.toggle} className="w-[19%]">
              Department
            </SortableHead>
            <SortableHead column="min" sort={sorting.sort} onSort={sorting.toggle} className="w-[17%]" align="center">
              Min. qualified operators
            </SortableHead>
            <SortableHead column="criticality" sort={sorting.sort} onSort={sorting.toggle} className="w-[15%]">
              Criticality
            </SortableHead>
            <SortableHead column="workstations" sort={sorting.sort} onSort={sorting.toggle} className="w-[12%]" align="center">
              Workstations
            </SortableHead>
            <SortableHead column="status" sort={sorting.sort} onSort={sorting.toggle} className="w-[12%]">
              Status
            </SortableHead>
            <TableHead className="w-14" aria-label="Actions" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {processes.isPending ? (
            <LoadingRows columns={8} />
          ) : list.visible.length === 0 ? (
            <EmptyRow columns={8} message="No processes match." />
          ) : (
            sorting.sorted.map((row, index) => (
              <TableRow key={row.processId} className={row.isActive ? undefined : "text-muted-foreground"}>
                <RowNumberCell index={index} />
                <TableCell className="font-semibold">{row.name}</TableCell>
                <TableCell>{departmentName(row.departmentId)}</TableCell>
                <TableCell className="text-center tabular-nums">{row.minQualifiedOperators}</TableCell>
                <TableCell>
                  <CriticalityMeter rating={row.criticalityRating} />
                </TableCell>
                <TableCell className="text-center tabular-nums">{workstationCount(row.processId)}</TableCell>
                <TableCell>
                  <StatusBadge active={row.isActive} />
                </TableCell>
                <TableCell>
                  <RowActions
                    hidden={!canManage}
                    label={row.name}
                    isActive={row.isActive}
                    pending={setActive.isPending && setActive.variables?.id === row.processId}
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
        Minimum qualified operators and the {CRITICALITY_MIN}–{CRITICALITY_MAX} criticality scale are placeholders
        pending HICOM confirmation.
      </p>

      <ProcessDialog
        key={dialog.version}
        open={dialog.open}
        onOpenChange={dialog.setOpen}
        editing={dialog.editing}
        departments={departments.data ?? []}
      />
    </>
  );
}

function CriticalityMeter({ rating }: { rating: number }) {
  return (
    <span className="flex items-center gap-2" aria-label={`Criticality ${rating} of ${CRITICALITY_MAX}`}>
      <span className="flex gap-0.5">
        {Array.from({ length: CRITICALITY_MAX }, (_, i) => (
          <span
            key={i}
            className={cn(
              "h-3 w-1.5 rounded-sm",
              i < rating ? (rating >= 4 ? "bg-danger" : rating >= 3 ? "bg-warning" : "bg-info") : "bg-muted",
            )}
          />
        ))}
      </span>
      <span className="text-xs tabular-nums text-muted-foreground">
        {rating}/{CRITICALITY_MAX}
      </span>
    </span>
  );
}

function ProcessDialog({
  open,
  onOpenChange,
  editing,
  departments,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editing: Process | null;
  departments: Department[];
}) {
  const save = useSaveProcess();
  const form = useForm<ProcessValues>({
    resolver: zodResolver(processSchema),
    defaultValues: {
      name: editing?.name ?? "",
      departmentId: editing?.departmentId,
      minQualifiedOperators: editing?.minQualifiedOperators,
      criticalityRating: editing?.criticalityRating,
    },
  });
  const { errors } = form.formState;

  const options = departments
    .filter((d) => d.isActive || d.departmentId === editing?.departmentId)
    .map((d) => ({ value: d.departmentId, label: d.isActive ? d.name : `${d.name} (inactive)` }));

  const onSubmit = form.handleSubmit((input) =>
    save.mutate(
      { id: editing?.processId, input },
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
      title={editing ? "Edit process" : "Add process"}
      description="Process within a department, with its coverage requirement and criticality."
      submitting={save.isPending}
      submitLabel={editing ? "Save changes" : "Add process"}
      onSubmit={onSubmit}
    >
      <FormField label="Process name" htmlFor="process-name" error={errors.name?.message}>
        <Input id="process-name" autoFocus aria-invalid={!!errors.name} {...form.register("name")} />
      </FormField>
      <FormField label="Department" htmlFor="process-department" error={errors.departmentId?.message}>
        <NumberSelect
          control={form.control}
          name="departmentId"
          id="process-department"
          placeholder="Select a department"
          options={options}
          invalid={!!errors.departmentId}
        />
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          label="Min. qualified operators"
          htmlFor="process-min"
          error={errors.minQualifiedOperators?.message}
          hint="Needed for adequate coverage (FR-9)."
        >
          <Input
            id="process-min"
            type="number"
            inputMode="numeric"
            min={1}
            aria-invalid={!!errors.minQualifiedOperators}
            {...form.register("minQualifiedOperators", { valueAsNumber: true })}
          />
        </FormField>
        <FormField
          label="Criticality rating"
          htmlFor="process-criticality"
          error={errors.criticalityRating?.message}
          hint={`${CRITICALITY_MIN} = low, ${CRITICALITY_MAX} = critical (FR-10).`}
        >
          <Input
            id="process-criticality"
            type="number"
            inputMode="numeric"
            min={CRITICALITY_MIN}
            max={CRITICALITY_MAX}
            aria-invalid={!!errors.criticalityRating}
            {...form.register("criticalityRating", { valueAsNumber: true })}
          />
        </FormField>
      </div>
    </FormDialog>
  );
}
