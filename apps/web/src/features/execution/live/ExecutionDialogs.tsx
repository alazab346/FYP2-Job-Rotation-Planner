import { useState } from "react";
import { toast } from "sonner";
import { LoaderCircle, TriangleAlert } from "lucide-react";
import type { ExecutionItem, ExecutionRecordStatus } from "@job-planner/shared";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DateField } from "@/components/DateField";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { LevelChip } from "@/components/competency/LevelChip";
import { useChangeExecutionStatus, useExecutionEvents, useReassess, useStartTracking, useUpdateExecutionDetails } from "@/api/queries";
import { todayIso } from "@/lib/period";
import { actionLabel } from "@/features/planning/labels";
import { MIN_REASON, eventLabel, executionStatusMeta, needsReason, transitionLabel } from "./executionLabels";

const errorText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong.");
const when = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

function ErrorLine({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="flex gap-1 text-xs text-destructive">
      <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
      {message}
    </p>
  );
}

const subject = (item: ExecutionItem) =>
  `#${item.selectionOrder} · ${item.employeeName} · ${item.processName} · ${actionLabel[item.actionType]}${item.trainer ? ` with ${item.trainer.name}` : ""}`;

/** Start tracking an accepted action (creates the execution record; nothing is marked done). */
export function StartDialog({ item, onClose }: { item: ExecutionItem; onClose: () => void }) {
  const start = useStartTracking();
  const [date, setDate] = useState("");
  const [remarks, setRemarks] = useState("");
  const [error, setError] = useState<string | null>(null);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader className="pr-8">
          <DialogTitle>Start tracking</DialogTitle>
          <DialogDescription>{subject(item)}. The action is recorded as scheduled; nothing is marked as done.</DialogDescription>
        </DialogHeader>
        <div className="space-y-1.5">
          <Label htmlFor="planned-date">Planned date (optional)</Label>
          <DateField id="planned-date" value={date} onChange={setDate} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="start-remarks">Remarks (optional)</Label>
          <Textarea id="start-remarks" rows={2} maxLength={1000} value={remarks} onChange={(e) => setRemarks(e.target.value)} />
        </div>
        <ErrorLine message={error} />
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={start.isPending}
            onClick={() =>
              start.mutate(
                { planItemId: item.planItemId, scheduledDate: date || null, remarks: remarks.trim() || undefined },
                {
                  onSuccess: () => {
                    toast.success(`Tracking started for #${item.selectionOrder}.`);
                    onClose();
                  },
                  onError: (e) => setError(errorText(e)),
                },
              )
            }
          >
            {start.isPending && <LoaderCircle className="animate-spin" />}
            Start tracking
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** One validated status change, with its date and (where required) a reason. */
export function StatusDialog({ item, to, onClose }: { item: ExecutionItem; to: ExecutionRecordStatus; onClose: () => void }) {
  const change = useChangeExecutionStatus();
  const record = item.execution!;
  const from = record.status;
  const dated = (to === "in_progress" && from === "scheduled") || to === "completed";
  const [date, setDate] = useState(todayIso());
  const [remarks, setRemarks] = useState("");
  const [evidence, setEvidence] = useState(record.evidenceNote ?? "");
  const [error, setError] = useState<string | null>(null);
  const reasonRequired = needsReason(from, to);

  function submit() {
    if (reasonRequired && remarks.trim().length < MIN_REASON) {
      setError(`Give a reason of at least ${MIN_REASON} characters.`);
      return;
    }
    change.mutate(
      {
        id: record.executionRecordId,
        body: {
          status: to,
          ...(dated ? { effectiveDate: date } : {}),
          remarks: remarks.trim() || undefined,
          ...(to === "completed" ? { evidenceNote: evidence } : {}),
          expectedVersion: record.version,
        },
      },
      {
        onSuccess: () => {
          toast.success(`#${item.selectionOrder} is now ${executionStatusMeta[to].label.toLowerCase()}.`);
          onClose();
        },
        onError: (e) => setError(errorText(e)),
      },
    );
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader className="pr-8">
          <DialogTitle>
            {transitionLabel(from, to)}: {executionStatusMeta[from].label} → {executionStatusMeta[to].label}
          </DialogTitle>
          <DialogDescription>
            {subject(item)}.{to === "completed" && " Completing records that the action took place; it does not change the competency level. Reassess afterwards."}
          </DialogDescription>
        </DialogHeader>
        {dated && (
          <div className="space-y-1.5">
            <Label htmlFor="effective-date">{to === "completed" ? "Completion date" : "Start date"}</Label>
            <DateField id="effective-date" max={todayIso()} value={date} onChange={setDate} />
          </div>
        )}
        {to === "completed" && (
          <div className="space-y-1.5">
            <Label htmlFor="evidence">Completion evidence (optional, text only)</Label>
            <Textarea id="evidence" rows={2} maxLength={2000} value={evidence} onChange={(e) => setEvidence(e.target.value)} placeholder="e.g. attendance sheet signed, shifts worked" />
          </div>
        )}
        <div className="space-y-1.5">
          <Label htmlFor="status-remarks">{reasonRequired ? "Reason" : "Remarks (optional)"}</Label>
          <Textarea id="status-remarks" rows={2} maxLength={1000} value={remarks} onChange={(e) => (setRemarks(e.target.value), setError(null))} aria-invalid={!!error} />
        </div>
        <ErrorLine message={error} />
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button variant={to === "not_completed" ? "destructive" : "default"} onClick={submit} disabled={change.isPending}>
            {change.isPending && <LoaderCircle className="animate-spin" />}
            {transitionLabel(from, to)}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Planned date (before starting), evidence note and remarks. */
export function DetailsDialog({ item, onClose }: { item: ExecutionItem; onClose: () => void }) {
  const update = useUpdateExecutionDetails();
  const record = item.execution!;
  const [date, setDate] = useState(record.scheduledDate ?? "");
  const [evidence, setEvidence] = useState(record.evidenceNote ?? "");
  const [remarks, setRemarks] = useState("");
  const [error, setError] = useState<string | null>(null);
  const canDate = record.status === "scheduled";

  function submit() {
    const body = {
      ...(canDate && date !== (record.scheduledDate ?? "") ? { scheduledDate: date || null } : {}),
      ...(evidence !== (record.evidenceNote ?? "") ? { evidenceNote: evidence || null } : {}),
      remarks: remarks.trim() || undefined,
      expectedVersion: record.version,
    };
    update.mutate(
      { id: record.executionRecordId, body },
      {
        onSuccess: () => {
          toast.success("Execution details saved.");
          onClose();
        },
        onError: (e) => setError(errorText(e)),
      },
    );
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader className="pr-8">
          <DialogTitle>Execution details</DialogTitle>
          <DialogDescription>{subject(item)}.</DialogDescription>
        </DialogHeader>
        {canDate && (
          <div className="space-y-1.5">
            <Label htmlFor="details-date">Planned date</Label>
            <DateField id="details-date" value={date} onChange={setDate} />
          </div>
        )}
        <div className="space-y-1.5">
          <Label htmlFor="details-evidence">Evidence note (text only)</Label>
          <Textarea id="details-evidence" rows={2} maxLength={2000} value={evidence} onChange={(e) => setEvidence(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="details-remarks">Remarks (optional)</Label>
          <Textarea id="details-remarks" rows={2} maxLength={1000} value={remarks} onChange={(e) => setRemarks(e.target.value)} />
        </div>
        <ErrorLine message={error} />
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={update.isPending}>
            {update.isPending && <LoaderCircle className="animate-spin" />}
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** FR-40: the Supervisor records the level actually observed. It may rise, stay the same or fall. */
export function ReassessDialog({ item, onClose }: { item: ExecutionItem; onClose: () => void }) {
  const reassess = useReassess();
  const record = item.execution!;
  const [level, setLevel] = useState(String(item.currentLevel));
  const [date, setDate] = useState(todayIso());
  const [remarks, setRemarks] = useState("");
  const [error, setError] = useState<string | null>(null);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader className="pr-8">
          <DialogTitle>Reassess competency</DialogTitle>
          <DialogDescription>
            {item.employeeName} · {item.processName}. Completed on {record.completedDate}. Record the level you assessed; finishing the action does not
            raise the level by itself.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap gap-4 text-sm">
          <span className="flex items-center gap-1.5">
            At planning <LevelChip level={item.levelAtPlan} />
          </span>
          <span className="flex items-center gap-1.5">
            Current <LevelChip level={item.currentLevel} />
          </span>
          <span className="flex items-center gap-1.5">
            Target <LevelChip level={item.targetLevel} />
          </span>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="assessed-level">Assessed level</Label>
            <Select value={level} onValueChange={setLevel}>
              <SelectTrigger id="assessed-level" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {[0, 1, 2, 3, 4].map((l) => (
                  <SelectItem key={l} value={String(l)}>
                    Level {l}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="assessed-date">Assessment date</Label>
            <DateField id="assessed-date" min={record.completedDate ?? undefined} max={todayIso()} value={date} onChange={setDate} />
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="assessed-remarks">Remarks (optional)</Label>
          <Textarea id="assessed-remarks" rows={2} maxLength={1000} value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="What you observed" />
        </div>
        <ErrorLine message={error} />
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={reassess.isPending}
            onClick={() =>
              reassess.mutate(
                { id: record.executionRecordId, body: { assessedLevel: Number(level), assessedDate: date, remarks: remarks.trim() || undefined, expectedVersion: record.version } },
                {
                  onSuccess: (r) => {
                    toast.success(`Reassessed: level ${r.previousLevel} → ${r.currentLevel}. Gaps and coverage are updated.`);
                    onClose();
                  },
                  onError: (e) => setError(errorText(e)),
                },
              )
            }
          >
            {reassess.isPending && <LoaderCircle className="animate-spin" />}
            Record reassessment
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Append-only execution history. */
export function EventsDialog({ item, onClose }: { item: ExecutionItem; onClose: () => void }) {
  const events = useExecutionEvents(item.execution!.executionRecordId);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="grid-rows-[auto_minmax(0,1fr)] overflow-hidden sm:max-w-xl">
        <DialogHeader className="pr-8">
          <DialogTitle>Execution history</DialogTitle>
          <DialogDescription>{subject(item)}. Every change is kept with who made it and when.</DialogDescription>
        </DialogHeader>
        <div className="-mx-4 min-h-0 overflow-y-auto overscroll-contain px-4 pb-1" tabIndex={0} role="region" aria-label="Execution history">
          {events.isPending ? (
            <Skeleton className="h-24 w-full" />
          ) : events.isError ? (
            <p className="text-sm text-destructive">{events.error.message}</p>
          ) : (
            <ol className="space-y-3">
              {events.data!.map((e) => (
                <li key={e.executionEventId} className="rounded-lg border px-3 py-2 text-sm">
                  <p className="font-semibold">
                    {eventLabel[e.eventType]}
                    {e.eventType === "status_changed" && e.fromStatus ? `: ${executionStatusMeta[e.fromStatus].label} → ${executionStatusMeta[e.toStatus].label}` : ""}
                    {e.effectiveDate ? ` · ${e.effectiveDate}` : ""}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {when(e.recordedAt)}
                    {e.recordedBy ? ` · ${e.recordedBy.name}` : ""}
                  </p>
                  {e.remarks && <p className="mt-1">{e.remarks}</p>}
                </li>
              ))}
            </ol>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
