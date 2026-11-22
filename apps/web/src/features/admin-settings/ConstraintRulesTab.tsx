import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Pencil } from "lucide-react";
import type { ConstraintRule } from "@job-planner/shared";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { FormField } from "@/components/FormField";
import { notifyError } from "@/components/crud/hooks";
import { FormDialog, LoadingRows, RowNumberCell, RowNumberHead } from "@/components/crud/kit";
import { useConstraintRules, useUpdateConstraintRule } from "@/api/queries";
import { constraintMeta } from "./constraintMeta";
import { SortableHead } from "@/components/crud/SortableHead";
import { useSort } from "@/components/crud/sorting";

const ruleSchema = z.object({
  description: z.string().trim().min(1, "Enter a description.").max(300, "300 characters or fewer."),
  parameterValue: z.string().trim().max(200, "200 characters or fewer."),
});
type RuleValues = z.infer<typeof ruleSchema>;

export function ConstraintRulesTab() {
  const rules = useConstraintRules();
  const update = useUpdateConstraintRule();
  const [editing, setEditing] = useState<{ rule: ConstraintRule; version: number } | null>(null);
  const activeCount = rules.data?.filter((r) => r.isActive).length ?? 0;
  const sorting = useSort(rules.data ?? [], {
    active: (r) => r.isActive,
    constraint: (r) => constraintMeta[r.constraintType]?.label ?? r.constraintType,
    parameter: (r) => r.parameterValue,
  });

  function toggle(rule: ConstraintRule) {
    update.mutate(
      { id: rule.constraintId, input: { description: rule.description, parameterValue: rule.parameterValue, isActive: !rule.isActive } },
      {
        onSuccess: () => {
          const name = constraintMeta[rule.constraintType]?.label ?? rule.constraintType;
          if (rule.isActive && constraintMeta[rule.constraintType]?.essential)
            toast.warning(`${name} turned off. Recommendations are not generated until it is switched back on.`);
          else toast.success(`${name} ${rule.isActive ? "turned off" : "turned on"}.`);
        },
        onError: notifyError,
      },
    );
  }

  return (
    <>
      <p className="mb-4 text-sm text-muted-foreground">
        {activeCount} of {rules.data?.length ?? "…"} rules active. Rule types are fixed because the planning engine
        implements each one; you can switch them on or off and change their parameter. Hard constraints H1–H6 are
        required: the planning preview refuses to generate recommendations while one is missing, switched off or
        invalid. Certification (one rule per process), trainer capacity and the monthly action limit are optional.
      </p>
      <Table className="min-w-[760px] table-fixed">
        <TableHeader>
          <TableRow>
            <RowNumberHead />
            <SortableHead column="active" sort={sorting.sort} onSort={sorting.toggle} className="w-[12%]">
              Active
            </SortableHead>
            <SortableHead column="constraint" sort={sorting.sort} onSort={sorting.toggle} className="w-[26%]">
              Constraint
            </SortableHead>
            <TableHead className="w-[44%]">Rule</TableHead>
            <SortableHead column="parameter" sort={sorting.sort} onSort={sorting.toggle} className="w-[18%]">
              Parameter
            </SortableHead>
            <TableHead className="w-14" aria-label="Edit" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {rules.isPending ? (
            <LoadingRows columns={6} />
          ) : (
            sorting.sorted.map((rule, index) => {
              const meta = constraintMeta[rule.constraintType];
              return (
                <TableRow key={rule.constraintId} className={rule.isActive ? undefined : "text-muted-foreground"}>
                  <RowNumberCell index={index} />
                  <TableCell>
                    <Checkbox
                      checked={rule.isActive}
                      disabled={update.isPending && update.variables?.id === rule.constraintId}
                      onCheckedChange={() => toggle(rule)}
                      aria-label={`${meta?.label ?? rule.constraintType} active`}
                    />
                  </TableCell>
                  <TableCell className="font-semibold whitespace-normal">{meta?.label ?? rule.constraintType}</TableCell>
                  <TableCell className="text-sm whitespace-normal">{rule.description}</TableCell>
                  <TableCell>
                    {rule.parameterValue ? (
                      <code className="rounded bg-muted px-1.5 py-0.5 text-xs">{rule.parameterValue}</code>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Edit ${meta?.label ?? rule.constraintType}`}
                      onClick={() => setEditing((e) => ({ rule, version: (e?.version ?? 0) + 1 }))}
                    >
                      <Pencil />
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })
          )}
        </TableBody>
      </Table>

      {editing && (
        <RuleDialog
          key={editing.version}
          rule={editing.rule}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  );
}

function RuleDialog({ rule, onClose }: { rule: ConstraintRule; onClose: () => void }) {
  const update = useUpdateConstraintRule();
  const meta = constraintMeta[rule.constraintType];
  const [active, setActive] = useState(rule.isActive);
  const needsParameter = meta?.hasParameter ?? false;
  const form = useForm<RuleValues>({
    resolver: zodResolver(
      ruleSchema
        .refine((v) => !needsParameter || v.parameterValue !== "", { path: ["parameterValue"], message: "Enter a value." })
        .refine(
          (v) => rule.constraintType !== "mentor_capacity" || (/^\d+$/.test(v.parameterValue) && Number(v.parameterValue) >= 1 && Number(v.parameterValue) <= 1000),
          { path: ["parameterValue"], message: "Enter a whole number from 1 to 1000." },
        ),
    ),
    defaultValues: { description: rule.description, parameterValue: rule.parameterValue },
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit((input) =>
    update.mutate(
      { id: rule.constraintId, input: { ...input, isActive: active } },
      {
        onSuccess: () => {
          toast.success(`${meta?.label ?? rule.constraintType} updated.`);
          onClose();
        },
        onError: notifyError,
      },
    ),
  );

  return (
    <FormDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={`Edit: ${meta?.label ?? rule.constraintType}`}
      description="Changes apply the next time recommendations are calculated."
      submitting={update.isPending}
      submitLabel="Save rule"
      onSubmit={onSubmit}
    >
      <FormField label="Rule description" htmlFor="rule-description" error={errors.description?.message}>
        <Textarea id="rule-description" rows={3} aria-invalid={!!errors.description} {...form.register("description")} />
      </FormField>
      {needsParameter || !meta ? (
        <FormField
          label={meta?.parameterLabel ?? "Parameter"}
          htmlFor="rule-parameter"
          error={errors.parameterValue?.message}
          hint={meta?.parameterHint}
        >
          <Input id="rule-parameter" aria-invalid={!!errors.parameterValue} {...form.register("parameterValue")} />
        </FormField>
      ) : (
        <p className="text-sm text-muted-foreground">{meta.parameterHint}</p>
      )}
      <div className="flex items-center gap-2">
        <Checkbox id="rule-active" checked={active} onCheckedChange={(c) => setActive(c === true)} />
        <Label htmlFor="rule-active" className="font-normal">
          Rule is active
        </Label>
      </div>
    </FormDialog>
  );
}
