import { useState, type CSSProperties } from "react";
import { toast } from "sonner";
import { ClipboardCheck, LoaderCircle, Save } from "lucide-react";
import type { Competency, CompetencyAssessment, Employee, Process } from "@job-planner/shared";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { notifyError } from "@/components/crud/hooks";
import { useSetTargetLevel } from "@/api/queries";
import { gapCellClass, LEVELS, levelLabel, levelStyle, skillGap } from "@/lib/competency";
import { LevelChip } from "@/components/competency/LevelChip";
import { employeeCode } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useCan } from "@/auth/auth-context";

/** Details of one employee–process pair: set the target (FR-19), see history (FR-22). */
export function CompetencyCellDialog({
  employee,
  process,
  competency,
  assessments,
  onClose,
  onRecordAssessment,
}: {
  employee: Employee;
  process: Process;
  competency: Competency | undefined;
  assessments: CompetencyAssessment[];
  onClose: () => void;
  onRecordAssessment: () => void;
}) {
  const setTarget = useSetTargetLevel();
  const can = useCan();
  const canSetTarget = can("competency.set_target");
  const canAssess = can("competency.assess");
  const current = competency?.currentLevel ?? 0;
  const savedTarget = competency?.targetLevel;
  const [target, setTargetValue] = useState<number | undefined>(savedTarget);
  const gap = skillGap(current, savedTarget ?? 0);

  function saveTarget() {
    if (target === undefined) return;
    setTarget.mutate(
      { employeeId: employee.employeeId, processId: process.processId, targetLevel: target },
      {
        onSuccess: () => toast.success(`Target for ${employee.name}, ${process.name} set to ${target}.`),
        onError: notifyError,
      },
    );
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {employee.name} · {process.name}
          </DialogTitle>
          <DialogDescription>
            {employeeCode(employee.employeeId)} · {competency ? "Competency record" : "No record yet: setting a target creates one."}
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-3 gap-3">
          <Figure label="Current" value={current} style={levelStyle(current)} note={levelLabel(current)} />
          <Figure
            label="Target"
            value={savedTarget ?? "–"}
            className={savedTarget === undefined ? "bg-muted text-muted-foreground" : undefined}
            style={savedTarget === undefined ? undefined : levelStyle(savedTarget)}
            note={savedTarget === undefined ? "Not set" : levelLabel(savedTarget)}
          />
          <Figure label="Gap" value={gap === 0 ? "✓" : `+${gap}`} className={gapCellClass(gap)} note="max(0, target − current)" />
        </div>

        <div className="space-y-2 rounded-lg border p-3">
          <Label htmlFor="target-level">Target level (FR-19)</Label>
          <div className="flex gap-2">
            <Select
              value={target === undefined ? "" : String(target)}
              onValueChange={(v) => setTargetValue(Number(v))}
              disabled={!canSetTarget}
            >
              <SelectTrigger id="target-level" className="flex-1">
                <SelectValue placeholder="Select a target" />
              </SelectTrigger>
              <SelectContent>
                {LEVELS.map((l) => (
                  <SelectItem key={l.level} value={String(l.level)}>
                    {l.level} · {l.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {canSetTarget && (
              <Button onClick={saveTarget} disabled={target === undefined || target === savedTarget || setTarget.isPending}>
                {setTarget.isPending ? <LoaderCircle className="animate-spin" /> : <Save />}
                Save
              </Button>
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            The current level can't be edited here: it changes only by recording an assessment (FR-21).
          </p>
        </div>

        <div>
          <p className="mb-2 text-sm font-semibold">Assessment history</p>
          {assessments.length === 0 ? (
            <p className="text-sm text-muted-foreground">No assessments recorded yet.</p>
          ) : (
            <ol className="max-h-40 space-y-1.5 overflow-y-auto">
              {assessments.map((a) => (
                <li key={a.assessmentId} className="flex items-center gap-3 text-sm">
                  <span className="w-24 text-muted-foreground tabular-nums">{a.assessedDate}</span>
                  <LevelChip level={a.assessedLevel} />
                  <span className="truncate text-muted-foreground">{levelLabel(a.assessedLevel)}</span>
                </li>
              ))}
            </ol>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
          {canAssess && (
            <Button onClick={onRecordAssessment}>
              <ClipboardCheck />
              Record assessment
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Figure({
  label,
  value,
  note,
  className,
  style,
}: {
  label: string;
  value: number | string;
  note: string;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <div className="space-y-1 text-center">
      <p className="text-xs font-semibold text-muted-foreground">{label}</p>
      <div className={cn("grid h-12 place-items-center rounded-lg font-heading text-xl font-extrabold", className)} style={style}>
        {value}
      </div>
      <p className="truncate text-[11px] text-muted-foreground">{note}</p>
    </div>
  );
}
