import { CircleCheck, CircleMinus, CircleX } from "lucide-react";
import type { CandidateResult, FactorBreakdown, ScoreBreakdown } from "@job-planner/planner-engine";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { actionLabel } from "../labels";

const factorRows: { key: keyof Pick<ScoreBreakdown, "skillGap" | "backupRisk" | "criticality" | "operationalNeed">; label: string; unit: string }[] = [
  { key: "skillGap", label: "Skill gap", unit: "levels" },
  { key: "backupRisk", label: "Backup risk", unit: "backups short" },
  { key: "criticality", label: "Process criticality", unit: "/5" },
  { key: "operationalNeed", label: "Operational need", unit: "/5" },
];

/** NFR-2: score breakdown, H1–H7 results and the engine's explanation for one candidate. */
export function PreviewDetailDialog({ candidate: c, onClose }: { candidate: CandidateResult; onClose: () => void }) {
  const d = c.decision;
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="grid-rows-[auto_minmax(0,1fr)] overflow-hidden sm:max-w-2xl">
        <DialogHeader className="pr-8">
          <DialogTitle>
            {d.status === "selected" ? `#${d.selectionOrder} · ` : ""}
            {c.employeeName} · {c.processName}
          </DialogTitle>
          <DialogDescription>
            {actionLabel[c.actionType]}
            {c.trainer ? ` with ${c.trainer.employeeName}` : ""} · level {c.currentLevel} → {c.targetLevel} · priority rank {c.priorityRank} ·
            scoring v{c.score.configId} ({c.score.normalizationMethod === "min_max" ? "min–max" : "scale maximum"})
          </DialogDescription>
        </DialogHeader>

        <div
          className="-mx-4 min-h-0 space-y-4 overflow-y-auto overscroll-contain px-4 pb-1 outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
          tabIndex={0}
          role="region"
          aria-label="Recommendation details"
        >
        <div>
          <p className="mb-2 text-sm font-semibold">Priority score breakdown</p>
          <table className="w-full text-sm">
            <thead className="text-xs text-muted-foreground">
              <tr className="border-b">
                <th className="py-1.5 text-left font-medium">Factor</th>
                <th className="py-1.5 text-right font-medium">Raw</th>
                <th className="py-1.5 text-right font-medium">Normalised</th>
                <th className="py-1.5 text-right font-medium">× Weight</th>
                <th className="py-1.5 text-right font-medium">= Points</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {factorRows.map((f) => {
                const v: FactorBreakdown = c.score[f.key];
                return (
                  <tr key={f.key} className="border-b border-dashed">
                    <td className="py-1.5">{f.label}</td>
                    <td className="py-1.5 text-right text-muted-foreground">
                      {v.raw === null ? "not recorded" : v.raw} {v.raw !== null && <span className="text-xs">{f.unit}</span>}
                    </td>
                    <td className="py-1.5 text-right">{v.normalised.toFixed(3)}</td>
                    <td className="py-1.5 text-right">{v.weight.toFixed(2)}</td>
                    <td className="py-1.5 text-right font-semibold">{v.contribution.toFixed(3)}</td>
                  </tr>
                );
              })}
              <tr>
                <td className="pt-2 font-semibold" colSpan={4}>
                  Priority score
                </td>
                <td className="pt-2 text-right font-heading text-base font-extrabold">{c.priorityScore.toFixed(3)}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div>
          <p className="mb-2 text-sm font-semibold">Hard constraints H1–H7</p>
          <ul className="space-y-1.5">
            {c.checks.map((check) => (
              <li key={check.ruleId} className="flex items-start gap-2 text-sm">
                {check.result === "pass" ? (
                  <CircleCheck className="mt-0.5 size-4 shrink-0 text-success" />
                ) : check.result === "fail" ? (
                  <CircleX className="mt-0.5 size-4 shrink-0 text-danger" />
                ) : (
                  <CircleMinus className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                )}
                <span>
                  <span className="font-medium">
                    {check.ruleId} {check.name}
                  </span>
                  <span className="text-muted-foreground"> · {check.reason}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div className={cn("rounded-lg px-3 py-2.5 text-sm", d.status === "selected" ? "bg-success-soft" : "bg-muted")}>
          <p className="mb-1 font-semibold">{d.status === "selected" ? "Recommended" : `Not recommended (${d.stage} stage)`}</p>
          <ul className="list-disc space-y-0.5 pl-5 text-muted-foreground">
            {c.explanation.map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ul>
        </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
