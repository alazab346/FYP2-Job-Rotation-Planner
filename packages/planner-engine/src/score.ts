import type { FactorBreakdown, FactorScales, NormalizationMethod, ProcessInput, ScoreBreakdown, ScoringConfigInput } from "./types.js";

/** Raw factor values of one employee–process gap (FYP1 §3.1). */
export interface GapFactors {
  skillGap: number;
  /** Coverage deficit of the process on CovBase (U-08 provisional). */
  backupRisk: number;
  criticality: number;
  /** null: no operational need recorded for the process and period. */
  operationalNeed: number | null;
}

/** Scores are compared at 6 decimals so mathematically equal scores tie and the documented tie-break applies. */
export const round6 = (n: number) => Math.round(n * 1e6) / 1e6;

/**
 * FR-28. min_max: (v − min) ÷ (max − min) over the present values; when every present value is
 * equal the factor cannot discriminate, so it is 1 if that value is above 0 and 0 otherwise.
 * max_scale: v ÷ scaleMax, clamped to 0–1. Missing values normalise to 0.
 */
export function normalise(values: (number | null)[], method: NormalizationMethod, scaleMax: number): number[] {
  if (method === "max_scale") return values.map((v) => (v === null ? 0 : Math.min(1, Math.max(0, v / scaleMax))));
  let min = Infinity;
  let max = -Infinity;
  for (const v of values) {
    if (v === null) continue;
    if (v < min) min = v;
    if (v > max) max = v;
  }
  if (min === Infinity) return values.map(() => 0);
  return values.map((v) => (v === null ? 0 : max === min ? (max > 0 ? 1 : 0) : (v - min) / (max - min)));
}

export interface ResolvedScales {
  skillGap: number;
  criticality: number;
  operationalNeed: number;
  backupRisk: number;
}

export function resolveScales(scales: FactorScales, processes: ProcessInput[]): ResolvedScales {
  const largestMinimum = processes.reduce((max, p) => (p.isActive ? Math.max(max, p.minQualifiedOperators) : max), 1);
  return {
    skillGap: scales.skillGap,
    criticality: scales.criticality,
    operationalNeed: scales.operationalNeed,
    backupRisk: scales.backupRisk ?? largestMinimum,
  };
}

const factor = (raw: number | null, normalised: number, weight: number): FactorBreakdown => ({
  raw,
  normalised: round6(normalised),
  weight,
  contribution: round6(normalised * weight),
});

/** Priority = w1·Gap′ + w2·BackupRisk′ + w3·Criticality′ + w4·Need′ (FR-29). Returns one breakdown per input, in order. */
export function scoreGaps(
  gaps: GapFactors[],
  config: ScoringConfigInput,
  scales: ResolvedScales,
): ScoreBreakdown[] {
  const m = config.normalizationMethod;
  const nGap = normalise(gaps.map((g) => g.skillGap), m, scales.skillGap);
  const nRisk = normalise(gaps.map((g) => g.backupRisk), m, scales.backupRisk);
  const nCrit = normalise(gaps.map((g) => g.criticality), m, scales.criticality);
  const nNeed = normalise(gaps.map((g) => g.operationalNeed), m, scales.operationalNeed);
  return gaps.map((g, i) => ({
    configId: config.configId,
    normalizationMethod: m,
    skillGap: factor(g.skillGap, nGap[i], config.skillGapWeight),
    backupRisk: factor(g.backupRisk, nRisk[i], config.backupRiskWeight),
    criticality: factor(g.criticality, nCrit[i], config.criticalityWeight),
    operationalNeed: factor(g.operationalNeed, nNeed[i], config.operationalNeedWeight),
    total: round6(
      nGap[i] * config.skillGapWeight +
        nRisk[i] * config.backupRiskWeight +
        nCrit[i] * config.criticalityWeight +
        nNeed[i] * config.operationalNeedWeight,
    ),
  }));
}
