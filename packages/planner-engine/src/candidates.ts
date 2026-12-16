import { coverageDeficit } from "./coverage.js";
import type { WorkforceIndex } from "./context.js";
import { scoreGaps, type GapFactors, type ResolvedScales } from "./score.js";
import type { ActionType, OperationalNeedInput, ScoreBreakdown, ScoringConfigInput, SkillGapRow } from "./types.js";

export interface Candidate {
  candidateId: string;
  employeeId: number;
  processId: number;
  actionType: ActionType;
  currentLevel: number;
  targetLevel: number;
  gap: number;
  criticality: number;
  score: ScoreBreakdown;
  priorityRank: number;
}

/** Both action types are generated for every gap; when both are feasible, rotation is preferred (E-06). */
export const ACTION_TYPES: readonly ActionType[] = ["job_rotation", "training"];
const ACTION_ORDER: Record<ActionType, number> = { job_rotation: 0, training: 1 };

/** ENGINEERING_RULES.md rule 5: priority desc, gap desc, criticality desc, employee id asc; then process id asc, rotation first. */
export function comparePriority(a: Omit<Candidate, "priorityRank">, b: Omit<Candidate, "priorityRank">): number {
  return (
    b.score.total - a.score.total ||
    b.gap - a.gap ||
    b.criticality - a.criticality ||
    a.employeeId - b.employeeId ||
    a.processId - b.processId ||
    ACTION_ORDER[a.actionType] - ACTION_ORDER[b.actionType]
  );
}

export function gapFactors(index: WorkforceIndex, row: SkillGapRow, needs: Map<number, number>): GapFactors {
  const process = index.processes.get(row.processId)!;
  return {
    skillGap: row.gap,
    backupRisk: coverageDeficit(index.covBase(row.processId), process.minQualifiedOperators),
    criticality: process.criticalityRating,
    operationalNeed: needs.get(row.processId) ?? null,
  };
}

export function needsForPeriod(needs: OperationalNeedInput[], period: string): Map<number, number> {
  const map = new Map<number, number>();
  for (const n of needs) if (n.planningPeriod === period && !map.has(n.processId)) map.set(n.processId, n.needLevel);
  return map;
}

/** FR-29, FR-31: score every plannable gap once, then rank its training and rotation candidates. */
export function generateCandidates(
  index: WorkforceIndex,
  plannable: SkillGapRow[],
  needs: Map<number, number>,
  config: ScoringConfigInput,
  scales: ResolvedScales,
): Candidate[] {
  const scores = scoreGaps(plannable.map((r) => gapFactors(index, r, needs)), config, scales);
  const unranked = plannable.flatMap((row, i) =>
    ACTION_TYPES.map((actionType) => ({
      candidateId: `${row.employeeId}-${row.processId}-${actionType}`,
      employeeId: row.employeeId,
      processId: row.processId,
      actionType,
      currentLevel: row.currentLevel,
      targetLevel: row.targetLevel,
      gap: row.gap,
      criticality: row.criticalityRating,
      score: scores[i],
    })),
  );
  return unranked.sort(comparePriority).map((c, i) => ({ ...c, priorityRank: i + 1 }));
}
