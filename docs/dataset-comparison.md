# ALWABP instance comparison (FYP2 Step 1)

Date: 2026-11-10. Companion to [dataset-audit.md](dataset-audit.md). Inspection only: no instance has been transformed or imported.

**Update (Step 2 review):** `wee-mag/57` (primary) and `tonge/11` (test reference) were provisionally approved (decision D-10). The mapping is in [dataset-mapping.md](dataset-mapping.md). The "eligibility" wording below is from Step 1; it now means development candidacy only.

## 1. What the pilot needs from an instance

The planner needs an Employee x Process matrix, not an assembly-line schedule. An instance is useful if it can give us:
- enough workers to look like one pilot area (assumed 10 to 20; FYP1 does not fix the number),
- enough tasks to group into roughly 6 to 10 processes,
- a mix of feasible and infeasible pairs, with no task that nobody can do (so every process can be covered),
- varied worker speeds (to support varied competency levels),
- a reproducible, fully valid file.

Assumed grouping used only to compute the figures below: tasks are split into contiguous blocks in task-number order (8 blocks for 70 or 75 tasks, 5 blocks for 25 or 28 tasks). This is valid as an ordering because every precedence edge goes from a lower to a higher task number. The grouping is an assumption for evaluation, not a decision.

## 2. Family-level comparison (measured)

| Family | Tasks | Workers | Mean infeasible share | Tasks with 2 or fewer feasible workers (mean per instance) | Fits pilot size? |
| --- | --- | --- | --- | --- | --- |
| roszieg | 25 | 4 / 6 | 11.5% / 12.2% | 1.62 / 0.05 | No: too few workers and tasks |
| heskia | 28 | 4 / 7 | 10.9% / 13.2% | 1.80 / 0.02 | Marginal: 7 workers at most |
| tonge | 70 | 10 / 17 | 13.7% / 14.1% | 0 / 0 | Yes |
| wee-mag | 75 | 11 / 19 | 14.0% / 14.7% | 0 / 0 | Yes |

Heskia and roszieg were excluded as primary options: with 4 to 7 workers a coverage and rotation planner has too little to rank. `tonge` and `wee-mag` are the only families that reach realistic team sizes.

## 3. Candidate instances

Selection rule applied (so the choice is not arbitrary): workers >= 10, tasks >= 70, proven optimum (`LB == UB`), no task or worker without feasible pairs, then highest number of distinct process-worker feasibility values (variety), then highest time variation. The lead candidate per size band is listed.

| | **A: wee-mag/57** | **B: tonge/60** | **C: tonge/11** |
| --- | --- | --- | --- |
| Tasks | 75 | 70 | 70 |
| Workers | 19 | 17 | 10 |
| Matrix cells | 1,425 | 1,190 | 700 |
| Infeasible (`Inf`) cells | 330 (23.2%) | 294 (24.7%) | 172 (24.6%) |
| Mean feasible workers per task | 14.6 | 12.8 | 7.5 |
| Fewest feasible workers on any task | 9 | 7 | 4 |
| Processing time range (min / max / mean) | 1 / 27 / 10.6 | 1 / 156 / 25.5 | 1 / 156 / 26.2 |
| Precedence edges | 87 | 86 | 86 |
| Precedence graph valid (acyclic, in range, no duplicates) | yes | yes | yes |
| File terminator `-1 -1` | present | **missing (all tonge files)** | **missing** |
| Metadata `timef` / `pinc` | L1 / I20 | L1 / I20 | L1 / I20 |
| Published bounds `LB` / `UB` | 11 / 11 | 36 / 36 | 110 / 110 |
| Per-task time variation (mean coefficient of variation) | 0.57 | 0.60 | 0.58 |
| Worker speed spread (mean time vs task average, slowest / fastest worker) | 1.88 / 0.84 | 1.99 / 0.74 | 1.86 / 0.77 |
| With 8 blocks: share of worker-process pairs where the worker can do every task of the block | 12% | 11% | 14% |
| With 8 blocks: pairs with no feasible task | 0% | 0% | 0% |
| With 8 blocks: distinct feasibility values across the 8 x workers grid | 14 | 13 | 11 |
| Evidence source | measured in the files | measured in the files | measured in the files |

### Reference rows (not candidates)

| Instance | Tasks | Workers | Infeasible | Fewest feasible per task | Why rejected |
| --- | --- | --- | --- | --- | --- |
| wee-mag/12 | 75 | 11 | 23.0% | 5 | Viable fallback (11 workers), but fewer workers than A |
| heskia/56 | 28 | 7 | 18.9% | 3 | Only 7 workers, 28 tasks |
| roszieg/52 | 25 | 6 | 23.3% | 2 | One task has only 2 feasible workers; too small |

## 4. Assessment

**A: wee-mag/57.** Largest workforce (19), 75 tasks, every task has at least 9 feasible workers, the highest variety of worker-process feasibility patterns, and a small processing-time range (max 27), so numbers stay readable. Optimum is proven. Drawback: 19 workers and 330 infeasible cells are on the large side for a first demo, and 23% infeasible cells need an explicit, documented mapping to eligibility.

**B: tonge/60.** Similar scale (17 workers, 70 tasks) with the widest time range (up to 156), which gives more spread in worker speed but needs rescaling. Drawback: the file lacks the `-1 -1` terminator, the heaviest infeasible share (24.7%), and time outliers.

**C: tonge/11.** Smallest realistic team (10 workers), easiest to inspect manually and to hand-verify engine output against. Drawback: some tasks have only 4 feasible workers, so with the minimum-operator rule the coverage could be very tight; same missing terminator and wide time range.

**Shared caveats.**
- Processing time is not competency. Whatever rule maps time (and `Inf`) to levels 0-4 is a synthetic modelling assumption and must be labelled so; it must not be presented as measured skill.
- Equal-time-per-block grouping is arbitrary. Process definitions should come from a named, documented rule, with names taken from O*NET vocabulary.
- Metadata flags (`timef`, `pinc`) are undefined in the provided files, so none of the candidates is chosen on them.
- Licence of the ALWABP repository is not stated in the provided files (unverified).

## 5. Recommendation (provisional)

1. **Primary: `wee-mag/57`.** Meets every criterion, with the most varied matrix and clean file format. A smaller subset of its workers could be used if 19 proves too many for the demo.
2. **Alternate: `tonge/11`** if a small team (10 workers) is preferred for hand-checking the planning engine. It is the better test fixture; `wee-mag/57` is the better demo dataset.
3. Keep `tonge/60` as a third option; it is not recommended ahead of the other two because of its time outliers and file format quirk.
4. Use **O*NET** only for process and skill naming. Do not use the Kaggle HR file for competency data.

The final choice, the number of processes and the level-mapping rule are decisions for review (to be logged in `docs/decisions.md` once agreed). Nothing here has been finalised.
