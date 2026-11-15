import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { ArrowRight } from "lucide-react";
import type { Competency, Employee, Process } from "@job-planner/shared";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FormField } from "@/components/FormField";
import { notifyError } from "@/components/crud/hooks";
import { FormDialog, NumberSelect } from "@/components/crud/kit";
import { useRecordAssessment } from "@/api/queries";
import { useAuth } from "@/auth/auth-context";
import { LEVELS } from "@/lib/competency";
import { LevelChip } from "./LevelChip";
import { employeeCode } from "@/lib/format";
import { todayIso } from "@/lib/period";

const assessmentSchema = z.object({
  employeeId: z.number({ error: "Select an employee." }).int(),
  processId: z.number({ error: "Select a process." }).int(),
  assessedLevel: z.number({ error: "Select the assessed level." }).int().min(0).max(4),
  assessedDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date.")
    .refine((d) => d <= todayIso(), "The date cannot be in the future."),
});
type AssessmentValues = z.infer<typeof assessmentSchema>;

/**
 * FR-21: the ONLY way a current competency level changes. Saving inserts a
 * competency_assessment and updates the current level together (FR-22).
 */
export function AssessmentDialog({
  open,
  onOpenChange,
  initial,
  employees,
  processes,
  competencies,
  executionRecordId,
  title = "Record assessment",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initial?: { employeeId?: number; processId?: number };
  /** Set when this is the reassessment after an executed action (FR-39). */
  executionRecordId?: number;
  title?: string;
  employees: Employee[];
  processes: Process[];
  competencies: Competency[];
}) {
  const { user } = useAuth();
  const record = useRecordAssessment();
  const form = useForm<AssessmentValues>({
    resolver: zodResolver(assessmentSchema),
    defaultValues: {
      employeeId: initial?.employeeId,
      processId: initial?.processId,
      assessedLevel: undefined,
      assessedDate: todayIso(),
    },
  });
  const { errors } = form.formState;
  const [employeeId, processId, assessedLevel] = form.watch(["employeeId", "processId", "assessedLevel"]);
  const competency = competencies.find((c) => c.employeeId === employeeId && c.processId === processId);
  const current = competency?.currentLevel ?? 0;

  const onSubmit = form.handleSubmit((input) => {
    if (!user) return;
    record.mutate(
      { input: { ...input, executionRecordId: executionRecordId ?? null }, assessedByUserId: user.userId },
      {
        onSuccess: () => {
          const e = employees.find((x) => x.employeeId === input.employeeId)?.name;
          const p = processes.find((x) => x.processId === input.processId)?.name;
          toast.success(`Assessment recorded: ${e}, ${p} → level ${input.assessedLevel}.`);
          onOpenChange(false);
        },
        onError: notifyError,
      },
    );
  });

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={
        executionRecordId
          ? "Reassessment after the development action. The assessed level becomes the current level and is linked to this action in the history."
          : "The assessed level becomes the employee's current level for this process and is kept in the assessment history."
      }
      submitting={record.isPending}
      submitLabel="Record assessment"
      onSubmit={onSubmit}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Employee" htmlFor="assess-employee" error={errors.employeeId?.message}>
          <NumberSelect
            control={form.control}
            name="employeeId"
            id="assess-employee"
            placeholder="Select an employee"
            options={employees.map((e) => ({ value: e.employeeId, label: `${e.name} · ${employeeCode(e.employeeId)}` }))}
            invalid={!!errors.employeeId}
          />
        </FormField>
        <FormField label="Process" htmlFor="assess-process" error={errors.processId?.message}>
          <NumberSelect
            control={form.control}
            name="processId"
            id="assess-process"
            placeholder="Select a process"
            options={processes.map((p) => ({ value: p.processId, label: p.name }))}
            invalid={!!errors.processId}
          />
        </FormField>
      </div>

      <FormField label="Assessed level" htmlFor="assess-level" error={errors.assessedLevel?.message}>
        <Controller
          control={form.control}
          name="assessedLevel"
          render={({ field }) => (
            <Select value={field.value === undefined ? "" : String(field.value)} onValueChange={(v) => field.onChange(Number(v))}>
              <SelectTrigger id="assess-level" className="w-full" aria-invalid={!!errors.assessedLevel}>
                <SelectValue placeholder="Select a level" />
              </SelectTrigger>
              <SelectContent>
                {LEVELS.map((l) => (
                  <SelectItem key={l.level} value={String(l.level)}>
                    {l.level} · {l.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        />
      </FormField>

      <FormField label="Assessment date" htmlFor="assess-date" error={errors.assessedDate?.message}>
        <Input id="assess-date" type="date" max={todayIso()} aria-invalid={!!errors.assessedDate} {...form.register("assessedDate")} />
      </FormField>

      {employeeId !== undefined && processId !== undefined && (
        <div className="flex flex-wrap items-center gap-3 rounded-lg bg-muted px-3 py-2.5 text-sm">
          <span className="text-muted-foreground">Current</span>
          <LevelChip level={current} size="md" />
          <ArrowRight className="size-4 text-muted-foreground" />
          {assessedLevel === undefined ? <span className="text-muted-foreground">new level</span> : <LevelChip level={assessedLevel} size="md" />}
          <span className="ml-auto text-muted-foreground">
            Target {competency?.targetLevel ?? "not set"}
          </span>
        </div>
      )}
    </FormDialog>
  );
}
