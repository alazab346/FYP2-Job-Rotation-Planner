import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { LoaderCircle, Save } from "lucide-react";
import type { NormalizationMethod, ScoringConfiguration } from "@job-planner/shared";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { FormField } from "@/components/FormField";
import { PageHeader } from "@/components/PageHeader";
import { notifyError } from "@/components/crud/hooks";
import { useCreateScoringConfiguration, useScoringConfigurations } from "@/api/queries";
import { DateRangeFilter } from "@/components/DateRangeFilter";
import { inRange } from "@/lib/date-range";
import { todayIso } from "@/lib/period";
import { useRangeParams } from "@/lib/period-param";
import { cn } from "@/lib/utils";
import { RowNumberCell, RowNumberHead } from "@/components/crud/kit";
import { SortableHead } from "@/components/crud/SortableHead";
import { useSort } from "@/components/crud/sorting";

const factors = [
  { key: "skillGapWeight", label: "Skill gap", hint: "max(0, target − current)", color: "bg-chart-1" },
  { key: "backupRiskWeight", label: "Backup risk", hint: "Coverage deficit of the process", color: "bg-chart-4" },
  { key: "criticalityWeight", label: "Process criticality", hint: "Rating set in Master data", color: "bg-chart-3" },
  { key: "operationalNeedWeight", label: "Operational need", hint: "Set per process per month", color: "bg-chart-2" },
] as const;

const methods: { value: NormalizationMethod; label: string; detail: string }[] = [
  {
    value: "min_max",
    label: "Min–max",
    detail: "(value − lowest) ÷ (highest − lowest) across this month's candidates.",
  },
  {
    value: "max_scale",
    label: "Scale maximum",
    detail: "value ÷ largest possible value of that factor (e.g. gap ÷ 4).",
  },
];

const weight = z
  .number({ error: "Enter a number." })
  .min(0, "0 or more.")
  .max(1, "1 or less.");

const scoringSchema = z
  .object({
    skillGapWeight: weight,
    backupRiskWeight: weight,
    criticalityWeight: weight,
    operationalNeedWeight: weight,
    normalizationMethod: z.enum(["min_max", "max_scale"]),
    effectiveDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date."),
  })
  .refine(
    (v) => Math.abs(v.skillGapWeight + v.backupRiskWeight + v.criticalityWeight + v.operationalNeedWeight - 1) <= 0.001,
    { message: "The four weights must add up to 1.00.", path: ["skillGapWeight"] },
  );
type ScoringValues = z.infer<typeof scoringSchema>;

/** The configuration in force today: newest one whose effective date has arrived. */
function currentConfig(configs: ScoringConfiguration[]) {
  const today = todayIso();
  return configs.find((c) => c.effectiveDate <= today) ?? configs[configs.length - 1];
}

/** FR-27, FR-28: factor weights and normalisation method used for priority scoring. */
export function ScoringPage() {
  const configs = useScoringConfigurations();

  return (
    <>
      <PageHeader
        kicker="ADMINISTRATION · PRIORITY SCORING"
        title="Scoring configuration"
        description="Priority = w₁·Gap′ + w₂·Backup risk′ + w₃·Criticality′ + w₄·Need′. Each factor is normalised to 0–1 first (FR-28), then weighted. Saving creates a new version; earlier versions are kept so past plans stay traceable."
      />
      {configs.isPending ? (
        <Skeleton className="h-96 w-full rounded-xl" />
      ) : (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
          <ScoringForm current={currentConfig(configs.data ?? [])} />
          <HistoryCard configs={configs.data ?? []} />
        </div>
      )}
    </>
  );
}

function ScoringForm({ current }: { current: ScoringConfiguration | undefined }) {
  const create = useCreateScoringConfiguration();
  const form = useForm<ScoringValues>({
    resolver: zodResolver(scoringSchema),
    mode: "onChange",
    defaultValues: {
      skillGapWeight: current?.skillGapWeight ?? 0.25,
      backupRiskWeight: current?.backupRiskWeight ?? 0.25,
      criticalityWeight: current?.criticalityWeight ?? 0.25,
      operationalNeedWeight: current?.operationalNeedWeight ?? 0.25,
      normalizationMethod: current?.normalizationMethod ?? "min_max",
      effectiveDate: todayIso(),
    },
  });
  const { errors, isDirty, isValid } = form.formState;
  const values = form.watch();
  const weights = factors.map((f) => (Number.isFinite(values[f.key]) ? values[f.key] : 0));
  const total = weights.reduce((a, b) => a + b, 0);
  const totalOk = Math.abs(total - 1) <= 0.001;

  const onSubmit = form.handleSubmit((input) =>
    create.mutate(input, {
      onSuccess: (row) => {
        toast.success(`Scoring configuration v${row.configId} saved.`);
        form.reset({ ...input });
      },
      onError: notifyError,
    }),
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg font-bold">Weights &amp; normalisation</CardTitle>
        <CardDescription>
          {current ? `Currently in force: version ${current.configId}, effective ${current.effectiveDate}.` : "No configuration yet."}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={onSubmit} noValidate className="space-y-5">
          <div className="space-y-2">
            <div className="flex h-3 overflow-hidden rounded-full bg-muted" aria-hidden>
              {factors.map((f, i) => (
                <div key={f.key} className={cn("h-full transition-all", f.color)} style={{ width: `${Math.min(weights[i], 1) * 100}%` }} />
              ))}
            </div>
            <p className={cn("text-right text-sm font-semibold tabular-nums", totalOk ? "text-success" : "text-danger")}>
              Total {total.toFixed(2)} {totalOk ? "✓" : "· must equal 1.00"}
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {factors.map((f) => (
              <FormField
                key={f.key}
                label={f.label}
                htmlFor={f.key}
                hint={f.hint}
                error={errors[f.key]?.message}
              >
                <div className="flex items-center gap-2">
                  <span className={cn("size-3 shrink-0 rounded-sm", f.color)} />
                  <Input
                    id={f.key}
                    type="number"
                    step={0.05}
                    min={0}
                    max={1}
                    inputMode="decimal"
                    aria-invalid={!!errors[f.key]}
                    {...form.register(f.key, { valueAsNumber: true })}
                  />
                </div>
              </FormField>
            ))}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              label="Normalisation method"
              htmlFor="normalizationMethod"
              hint={methods.find((m) => m.value === values.normalizationMethod)?.detail}
            >
              <Select
                value={values.normalizationMethod}
                onValueChange={(v) => form.setValue("normalizationMethod", v as NormalizationMethod, { shouldDirty: true })}
              >
                <SelectTrigger id="normalizationMethod" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {methods.map((m) => (
                    <SelectItem key={m.value} value={m.value}>
                      {m.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
            <FormField label="Effective from" htmlFor="effectiveDate" error={errors.effectiveDate?.message}>
              <Input id="effectiveDate" type="date" aria-invalid={!!errors.effectiveDate} {...form.register("effectiveDate")} />
            </FormField>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
            <p className="text-xs text-muted-foreground">Weights and method are placeholders pending HICOM validation.</p>
            <Button type="submit" disabled={create.isPending || !isDirty || !isValid}>
              {create.isPending ? <LoaderCircle className="animate-spin" /> : <Save />}
              Save as new version
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

function HistoryCard({ configs }: { configs: ScoringConfiguration[] }) {
  const current = currentConfig(configs);
  const [range, setRange] = useRangeParams("day");
  const shown = range === null ? configs : configs.filter((c) => inRange(c.effectiveDate, range, "day"));
  const sorting = useSort(shown, {
    version: (c) => c.configId,
    effective: (c) => c.effectiveDate,
    method: (c) => methods.find((m) => m.value === c.normalizationMethod)?.label,
  });
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg font-bold">Version history</CardTitle>
        <CardDescription>Candidate actions record which version scored them (NFR-2 traceability).</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="mb-4">
          <DateRangeFilter granularity="day" value={range} onChange={setRange} allLabel="All versions" label="Effective dates" />
        </div>
        <Table className="min-w-[420px] table-fixed">
          <TableHeader>
            <TableRow>
              <RowNumberHead />
              <SortableHead column="version" sort={sorting.sort} onSort={sorting.toggle} className="w-[18%]">
              Version
            </SortableHead>
              <SortableHead column="effective" sort={sorting.sort} onSort={sorting.toggle} className="w-[30%]">
              Effective
            </SortableHead>
              <TableHead className="w-[30%]">Weights</TableHead>
              <SortableHead column="method" sort={sorting.sort} onSort={sorting.toggle} className="w-[22%]">
              Method
            </SortableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {sorting.sorted.length === 0 && (
              <TableRow>
                <TableCell colSpan={5} className="py-8 text-center text-muted-foreground">
                  No scoring version took effect in this period ({configs.length} version{configs.length === 1 ? "" : "s"} in total).
                </TableCell>
              </TableRow>
            )}
            {sorting.sorted.map((c, index) => (
              <TableRow key={c.configId}>
                <RowNumberCell index={index} />
                <TableCell className="font-semibold">
                  v{c.configId}
                  {c.configId === current?.configId && (
                    <span className="ml-2 rounded-full bg-success-soft px-2 py-0.5 text-[11px] font-semibold text-success">in force</span>
                  )}
                </TableCell>
                <TableCell className="tabular-nums">{c.effectiveDate}</TableCell>
                <TableCell className="tabular-nums text-xs">
                  {[c.skillGapWeight, c.backupRiskWeight, c.criticalityWeight, c.operationalNeedWeight].map((w) => w.toFixed(2)).join(" · ")}
                </TableCell>
                <TableCell className="text-xs">{methods.find((m) => m.value === c.normalizationMethod)?.label}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <p className="mt-3 text-xs text-muted-foreground">Weights in order: gap · backup risk · criticality · need.</p>
      </CardContent>
    </Card>
  );
}
