import type { ReactNode } from "react";
import { CircleCheck, CircleMinus, CircleX } from "lucide-react";
import type { PlanCheck, PlanFactor, PlanScore } from "@job-planner/shared";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

const factorRows: { key: "skillGap" | "backupRisk" | "criticality" | "operationalNeed"; label: string; unit: string }[] = [
  { key: "skillGap", label: "Skill gap", unit: "levels" },
  { key: "backupRisk", label: "Backup risk", unit: "backups short" },
  { key: "criticality", label: "Process criticality", unit: "/5" },
  { key: "operationalNeed", label: "Operational need", unit: "/5" },
];

/** H1–H7 results with pass / fail / not-applicable icons. */
export function ChecksList({ checks }: { checks: PlanCheck[] }) {
  return (
    <ul className="space-y-1.5">
      {checks.map((check) => (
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
  );
}

export interface CandidateDetail {
  title: string;
  description: string;
  score: PlanScore;
  priorityScore: number;
  checks: PlanCheck[];
  outcome: { selected: boolean; heading: string; lines: string[] };
}

/** NFR-2: score breakdown, H1–H7 results and the engine's explanation for one candidate. */
export function CandidateDetailDialog({ detail, onClose, children }: { detail: CandidateDetail; onClose: () => void; children?: ReactNode }) {
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="grid-rows-[auto_minmax(0,1fr)] overflow-hidden sm:max-w-2xl">
        <DialogHeader className="pr-8">
          <DialogTitle>{detail.title}</DialogTitle>
          <DialogDescription>{detail.description}</DialogDescription>
        </DialogHeader>

        <div
          className="-mx-4 min-h-0 space-y-4 overflow-y-auto overscroll-contain px-4 pb-1 outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
          tabIndex={0}
          role="region"
          aria-label="Recommendation details"
        >
          {children}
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
                  const v: PlanFactor = detail.score[f.key];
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
                  <td className="pt-2 text-right font-heading text-base font-extrabold">{detail.priorityScore.toFixed(3)}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div>
            <p className="mb-2 text-sm font-semibold">Hard constraints H1–H7 (at generation)</p>
            <ChecksList checks={detail.checks} />
          </div>

          <div className={cn("rounded-lg px-3 py-2.5 text-sm", detail.outcome.selected ? "bg-success-soft" : "bg-muted")}>
            <p className="mb-1 font-semibold">{detail.outcome.heading}</p>
            <ul className="list-disc space-y-0.5 pl-5 text-muted-foreground">
              {detail.outcome.lines.map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ul>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
