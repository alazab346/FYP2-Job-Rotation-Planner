# Dataset mapping strategy (FYP2 Step 2)

Date: 2026-11-10. Revised three times on that date:
1. After the Step 2 review: decisions D-10 to D-16.
2. After the pre-generation consistency review: D-17 to D-19, proposals P-01 to P-09.
3. After the final design corrections: D-20 to D-22, proposals P-10 to P-15.

**Status:** approved provisionally; this is the design Step 3 implements. Nothing has been generated, and no table, schema change, script or algorithm exists. Every number here was either measured read-only on the raw files or is an assumption labelled as such.

**Authority:** the FYP1 report wins for functional and database requirements. The Figure 3.5 ERD is used exactly as drawn.

**Stage 3 correction (2026-11-10, Option B, approved):** the original CV-N1 rule (source process P04) had no solution on `wee-mag/57`. The source process is now **P03 (A1)**, set by one named value, `CV_RELEASE_SOURCE` in `datasets/scripts/config.py`. P03 and P04 keep their baseline quotas, the strict condition "qualified in no other at-or-below-minimum process" is kept, and sections 9.3 and 9.4 below use P03. See `decisions.md` D-23 and `stage3-dataset-report.md`.

Approved inputs:
- **Primary benchmark:** ALWABP `wee-mag/57` (19 workers, 75 tasks).
- **Naming source:** O\*NET.
- **Test reference:** ALWABP `tonge/11`.
- **Pilot structure:** 1 department, 10 processes, 1 workstation per process.
- **Excluded:** Kaggle HRDataset.
- **No machine-learning model** is trained.

Related documents: [dataset-audit.md](dataset-audit.md), [dataset-comparison.md](dataset-comparison.md), [decisions.md](decisions.md), [../datasets/README.md](../datasets/README.md).

## 1. Data categories, identifiers and origin

### 1.1 Categories

| Code | Meaning |
| --- | --- |
| **S** | Source value, read from a raw file (used, not copied into seed data) |
| **D** | Derived from source data by a fixed, documented rule (deterministic) |
| **G** | Generated synthetic value: seeded random, or a fixed scenario or fixture table |
| **W** | Created by the application workflow |

Everything in S, D and G is synthetic pilot data and a synthetic assumption. None of it is HICOM data.

### 1.2 Identifiers (D-17)

- **Database keys:** integer surrogate keys, assigned explicitly in a fixed order.
- **Synthetic codes:** external identifiers held only in the provenance file. No column is added to the ERD.

| Entity | Database key | External code | Rule |
| --- | --- | --- | --- |
| ROLE | 1 Administrator, 2 Supervisor, 3 Employee | `ROLE-…` | fixed (§10.4) |
| USER (`app_user`) | 1 test administrator, 2 test supervisor | `USR-ADMIN-TEST`, `USR-SUP-TEST` | fixed (§10.4) |
| DEPARTMENT | 1 | `DEPT-PILOT` | single department |
| EMPLOYEE | `employeeId = w` (1..19) | `EMP-0ww` | w = ALWABP worker column |
| PROCESS | `processId = p` (1..10) | `Pnn` | p = block number in line order |
| WORKSTATION | `workstationId = p` | `WS-Pnn` | one per process |
| COMPETENCY | `(employeeId − 1) × 10 + processId` (1..190) | `CMP-EMP-0ww-Pnn` | every pair |
| COMPETENCY_ASSESSMENT | `assessmentId = competencyId` | `ASM-…` | one baseline each |
| EMPLOYEE_PROCESS_ELIGIBILITY | 1..n in order (eligibilityType, employeeId, processId) | `ELG-…` | §5 |
| EMPLOYEE_AVAILABILITY | `(month index − 1) × 19 + employeeId` (1..114) | `AV-YYYYMM-EMP-0ww` | §7.3 |
| OPERATIONAL_NEED | `(month index − 1) × 10 + processId` (1..60) | `ON-YYYYMM-Pnn` | §7.2 |
| CONSTRAINT_RULE | 1..n in the order of the §9.5 table | `CR-…` | §9.5 |

### 1.3 Data origin (D-13, D-18)

`data_origin = synthetic` is recorded in the provenance file, in `datasets/README.md` and in this document. It is never a database column.

## 2. FYP1 ERD (verified against Figure 3.5)

| Entity | Fields |
| --- | --- |
| ROLE | roleId PK, roleName |
| USER | userId PK, roleId FK, loginIdentifier UNIQUE, passwordHash, accountStatus |
| DEPARTMENT | departmentId PK, name |
| EMPLOYEE | employeeId PK, userId FK NULL UNIQUE, departmentId FK, name |
| PROCESS | processId PK, departmentId FK, name, minQualifiedOperators, criticalityRating |
| WORKSTATION | workstationId PK, processId FK, name |
| COMPETENCY | competencyId PK, employeeId FK, processId FK, currentLevel, targetLevel; UNIQUE(employeeId, processId) |
| COMPETENCY_ASSESSMENT | assessmentId PK, competencyId FK, assessedByUserId FK, executionRecordId FK NULL, assessedLevel, assessedDate |
| OPERATIONAL_NEED | operationalNeedId PK, processId FK, needLevel, planningPeriod |
| EMPLOYEE_PROCESS_ELIGIBILITY | eligibilityId PK, employeeId FK, processId FK, eligibilityType, status |
| EMPLOYEE_AVAILABILITY | availabilityId PK, employeeId FK, planningPeriod, shiftIdentifier, availabilityStatus |
| SCORING_CONFIGURATION | configId PK, four weights, normalizationMethod, effectiveDate |
| CONSTRAINT_RULE | constraintId PK, constraintType, description, parameterValue, isActive |
| Workflow | CANDIDATE_ACTION (incl. trainerEmployeeId FK NULL, actionType, planningPeriod, isFeasible), ACTION_CONSTRAINT_CHECK, MONTHLY_PLAN, MONTHLY_PLAN_ITEM, SUPERVISOR_DECISION, EXECUTION_RECORD |

**The ERD has no field for:**
- a current or assigned process;
- a required headcount;
- a process's shift;
- whether a process requires certification;
- prerequisite links between processes;
- the qualified-backup threshold;
- an external code.

§9.6 lists how each one is handled.

## 3. Representing `wee-mag/57`

| ALWABP concept | Planner use | Cat. |
| --- | --- | --- |
| Instance | 1 DEPARTMENT "Pilot Assembly Area (synthetic)" | G |
| Worker column w | EMPLOYEE `employeeId = w`, name "Operator ww" | D / G |
| Task rows | grouped into processes; the task range goes in the provenance file | S |
| Processing time | ranks candidates within a process only (§6.1); not stored | S |
| `Inf` cells | E1 development candidacy (generation only) | D |
| Precedence graph | keeps processes in line order | S |
| Station | 1 WORKSTATION per process | G |

## 4. Grouping 75 tasks into processes (D-16, deterministic)

The task numbering is a valid topological order: every precedence edge goes from a lower number to a higher one. The tasks are split, in order, into 10 consecutive blocks, chosen so that the largest block workload is as small as possible (method B, exact and deterministic). A task's workload is its mean processing time over the workers able to do it.

| Method | k | Task counts | Backward edges | Can do every task (min per process) | Candidates per process (min) | Candidate pairs |
| --- | --- | --- | --- | --- | --- | --- |
| A. Equal task count | 8 | 9-10 | 0 | 1 | 9 | 94/152 |
| B. Workload-balanced | 8 | 7-12 | 0 | 1 | 9 | 97/152 |
| A. Equal task count | 10 | 7-8 | 0 | 1 | 8 | 117/190 |
| **B. Workload-balanced** | **10** | **6-9** | **0** | **2** | **7** | **116/190** |
| A. Equal task count | 12 | 6-7 | 0 | 1 | 7 | 122/228 |
| B. Workload-balanced | 12 | 5-8 | 0 | 2 | 6 | 133/228 |

| Process | Tasks | Workload | Candidates @0.60 | @0.75 | @0.85 | Can do all tasks | Fewest feasible workers on a task |
| --- | --- | --- | --- | --- | --- | --- | --- |
| P01 | 1-6 | 80.5 | 15 | 7 | 3 | 3 | 10 |
| P02 | 7-15 | 76.3 | 19 | 15 | 7 | 3 | 13 |
| P03 | 16-22 | 80.6 | 17 | 11 | 11 | 3 | 14 |
| P04 | 23-30 | 81.5 | 16 | 12 | 8 | 2 | 11 |
| P05 | 31-38 | 79.1 | 16 | 14 | 9 | 3 | 11 |
| P06 | 39-47 | 84.7 | 14 | 10 | 5 | 3 | 9 |
| P07 | 48-54 | 84.3 | 14 | 13 | 13 | 2 | 13 |
| P08 | 55-60 | 78.2 | 17 | 11 | 5 | 5 | 13 |
| P09 | 61-67 | 77.1 | 13 | 9 | 9 | 6 | 12 |
| P10 | 68-75 | 82.6 | 19 | 14 | 11 | 5 | 13 |

Under "can do every task", only 2 to 6 workers would remain per process. k = 10 keeps at least 7 development candidates per process, and every task has at least 9 feasible workers. The process boundaries are a synthetic modelling assumption.

## 5. Separate concepts

| Concept | Stored where | Produced by | Read by the engine? |
| --- | --- | --- | --- |
| Current level 0-4 | COMPETENCY.currentLevel | C1-C6 | yes |
| Target level 0-4 | COMPETENCY.targetLevel | T1-T7 | yes |
| Development candidacy | provenance file only (P-02) | E1 (D) | no |
| Operational restriction | ELIGIBILITY `process_restriction` / `active` | E3 (G) | yes |
| Certification | ELIGIBILITY `certification` / `certified`, `pending` or `not_certified`; the requirement comes from CONSTRAINT_RULE | E2 (G) | yes |
| Monthly availability and shift | EMPLOYEE_AVAILABILITY | §7.3 | yes |
| Assigned staffing | **not stored**; test fixture only (§9.4) | fixture (G) | test-only input |

None of these concepts sets, caps or implies another (D-11).

- **E1 development candidacy (D-10):** `feasibleShare(w,p) >= τ = 0.75`. It is a development indicator, not operational or safety approval. It only decides which pairs may get a level ≥ 1 and enter development scope.
- **E2 certification:** P05 and P09 require certification (placeholder, U-04). Each employee gets one `certification` row for each of those processes.
  - **`certified`:** every employee who counts toward the coverage quota of P05 or P09, plus the designed control learners: X1-P1 (§9.3) and the training trainer for P05.
  - **`pending`:** X1-N1 and the designed level-3 employee in P09 (§6.4, C6).
  - **`not_certified`:** everyone else, including X1-N2.
- **E3 operational restriction:** rows only for the designed set R (§6.4, C4), chosen independently of E1.

## 6. Coverage calculations (D-20)

Two quantities are calculated, never stored, and must not be confused:

```
A. Baseline qualified coverage (period-independent)
   qualifiedBase(e,p) = currentLevel(e,p) >= θ                 -- θ = 3, configurable (U-12)
                        AND no active process_restriction (e,p)
                        AND (p not certification-required OR certification(e,p) = 'certified')
   CovBase(p)         = count of e with qualifiedBase(e,p)

B. Monthly available qualified coverage (per planning period m)
   qualifiedMonth(e,p,m) = qualifiedBase(e,p)
                           AND availabilityStatus(e,m) satisfies the availability rule   -- 'available'; 'partial' per U-05
                           AND e is not released by an already-selected action in m     -- greedy state update (FYP1 §3.1)
   CovMonth(p,m)         = count of e with qualifiedMonth(e,p,m)
```

**What FYP1 settles and what it leaves open.**
- FYP1 asks the system to count, per process, the employees at or above the qualified-backup threshold, and to flag backup risk when "qualified coverage falls below its configured minimum".
- Its coverage-deficit formula uses "Available Qualified Operators" without defining "available".
- It uses EmployeeAvailability as input to the availability, shift and safety *constraints* (ERD text, §3.5).
- So FYP1 does not settle whether backup risk in the priority score uses A or B. **That is open (U-08).** Until it is decided:
  - **Backup risk and the scenario:** baseline coverage A defines the approved scenario (3 below, 2 at, 5 above minimum) and is the provisional input for backup risk.
  - **Monthly coverage B:** used only by the provisional coverage-release check (H4a, P-05) and reported per month (V8).
  - **No adjustment:** monthly availability is **never** applied to the baseline quotas.

The extra conditions in A beyond the level threshold (no restriction, certified where required) are proposal P-01 and need supervisor validation (U-02).

## 7. Competency levels

### 7.1 Ranking

For each task t, `best_t` is the fastest feasible time on t. The speed index is `speed(w,p)` = the mean of `best_t / T[t,w]` over the tasks in p that w can perform. It is used only to rank candidates within a process and is never stored.

Worked example for P01: the ranking is EMP-005, EMP-004, EMP-015, EMP-018, EMP-012, EMP-017, EMP-001; the other 12 employees are not candidates.

### 7.2 Level meaning (FYP1; D-12)

| Level | Meaning |
| --- | --- |
| 0 | Not required |
| 1 | Basic knowledge |
| 2 | Works with support |
| 3 | Works independently |
| 4 | Independent and can train others |

Generation rules:
- Pairs outside development scope with current 0 are **0/0**.
- No pair is generated with current 0 and target above 0.
- Every in-scope pair has current ≥ 1.

### 7.3 Fixed scenario table (G; provisional synthetic values, not HICOM data)

Criticality and the minimum-operator table are placeholders (U-04). The minimum follows the rule 1-2 → 2, 3-4 → 3, 5 → 4.

| Process | Name | Criticality | Min | Role | Designed `CovBase` = Q | Level-4 employees | Certification required |
| --- | --- | --- | --- | --- | --- | --- | --- |
| P01 | Material preparation and kitting | 2 | 2 | above | 3 (+1) | seeded, ≥ 1 | no |
| P02 | Cutting and pressing | 4 | 3 | **B2** below | 2 (−1) | **exactly 1** | no |
| P03 | Machining | 3 | 3 | **A1** at | 3 | seeded, ≥ 1 | no |
| P04 | Fitting and sub-assembly | 3 | 3 | **A2** at | 3 | seeded, ≥ 1 | no |
| P05 | Welding and joining | 5 | 4 | above | 5 (+1) | seeded, ≥ 1 | **yes** |
| P06 | Electrical and electronic assembly | 4 | 3 | **B1** below | 2 (−1) | **exactly 1** | no |
| P07 | Mechanical assembly | 3 | 3 | **B3** below | 1 (−2) | **0** | no |
| P08 | Final team assembly | 3 | 3 | above | 5 (+2) | seeded, ≥ 1 | no |
| P09 | Inspection and testing | 5 | 4 | above | 5 (+1) | seeded, ≥ 1 | **yes** |
| P10 | Packaging | 1 | 2 | above | 4 (+2) | seeded, ≥ 1 | no |

That gives 3 below, 2 at and 5 above minimum, as approved (D-14). Every Q is at most the process's candidate count minus the designed non-quota pairs placed there.

### 7.4 Generation order and current-level rules

Steps run in this order; each reads only the results of earlier steps.

1. Parse the instance (S); group tasks (§4); compute E1 and the speed ranks (D).
2. Load the scenario table (§7.3) and the fixture slot table (§9.3).
3. **C1-C2 quota.**
   - In each process, the top Q candidates by speed get level ≥ 3. In P05 and P09, these employees are `certified`.
   - Level-4 counts follow the scenario table. Where it says "seeded", a seeded 40% of the quota get level 4, with at least one.
4. **C4 restricted set R (6 pairs) and C6 designed test pairs.**
   - Both are chosen by the fixed selection rules in §9.2, only from candidate pairs **below the quota**, so no quota place is ever taken.
   - **R:** levels 3 (P03), 2 (P08), 2 (P10), 2 (P01), 1 (P08) and 1 (P10), each with an active `process_restriction` row. **Correction:** an earlier draft had two level-3 R pairs, which contradicted V4's expected naive differences. There is now exactly one, in A1 = P03.
   - **C6:** each designed test pair gets the level set in its fixture slot, always 1, 2 or (for the P09 `pending` case only) 3. It is never in a quota place, so `CovBase` is unchanged except for the designed exclusions.
5. **C3 remaining candidate pairs.**
   - The next 2 or 3 by rank get level 2; the rest get 1 (60%) or 0 (40%), seeded. Non-candidate pairs get 0.
   - **Guard:** if an employee would have no pair at level ≥ 1, their fastest-ranked free candidate pair is set to 1.
6. **C5 home process (provenance only).**
   - The home process is the employee's highest-level pair, excluding R pairs. Ties go to the higher speed rank, then the lower processId.
   - C5 never changes a level, and it is **not** an assignment.

### 7.5 Target rules

Precedence when more than one rule applies: C6 fixture targets, then T6 for R, then T2, then T3, then T4, then T5.

- **T1 Scope.**
  - Members: the home process, plus 2 or 3 other processes where the employee is an E1 candidate with current ≥ 1 and the pair is not in R.
  - Order: below-minimum processes first, then line neighbours of the home process (p ± 1), each by speed rank.
  - C6 pairs are always in scope; they may exceed the 2-3 limit by their number.
- **T2 Home process.** Target = current; a seeded 30% of home pairs at level 3 get target 4.
- **T3 Below-minimum processes, in scope.** Enough eligible in-scope employees (certified where required) get target 3 to bring the would-be `CovBase` to min + 1; the others get target 2 (or keep a current level ≥ 2).
- **T4 Other in-scope pairs.** Target = current + 1, capped at 4.
- **T5 Out of scope.** Target = current.
- **T6 R pairs.** Target = current + 1.
- **T7 Invariants.** `0 <= current <= target <= 4`; `current = 0 ⇒ target = 0`. Gaps are 1 or 2 (P-04).

### 7.6 Baseline assessments

One COMPETENCY_ASSESSMENT per competency:
- `assessedLevel = currentLevel`;
- `assessedByUserId = 2` (the test supervisor, §10.4);
- `executionRecordId = NULL`;
- `assessedDate = 2026-12-31` (the baseline date before the first planning month; U-06).

## 8. Other generated data (G)

### 8.1 Operational need

- **Format:** `needLevel` 1-5; `planningPeriod` `YYYY-MM`, from 2027-01 to 2027-06.
- **Generation:** base 3, then a seeded step of −1, 0 or +1 each month, clipped to 1-5.
- **Designed events:** one spike (needLevel 5) and one low month (needLevel 1).
- **Effect on feasibility:** none, so the fixtures are not affected.

### 8.2 Availability (D-21)

- **Rows:** 114, one per employee per month.
- **Shifts:** `A` or `B`, fixed per employee for all six months, with a seeded 10/9 split. The fixture rules choose learners whose seeded shift already fits (§9.2), so no per-month shift changes are needed.
- **2027-01 is a clean fixture month:** every employee is `available`. The tests H1, H2, H4 and H6b and the H3 control run in this month.
- **2027-02 to 2027-06:**
  - the seeded background is about 10% `partial` and 5% `unavailable`;
  - the designed fixture rows (§9.3) override it;
  - seeded `partial` or `unavailable` rows are **never** placed on an employee referenced by a fixture case in that month (learner, trainer or release-check employee).

### 8.3 O\*NET naming

| Process | O\*NET-SOC | Representative Task ID |
| --- | --- | --- |
| P01 | 53-7062.00 | 10779 |
| P02 | 51-4031.00 | 10113 |
| P03 | 51-4041.00 | 3117 |
| P04 | 51-2041.00 | 10050 |
| P05 | 51-4121.00 | 23582 |
| P06 | 51-2022.00 | 10021 |
| P07 | 51-2031.00 | 13968 |
| P08 | 51-2092.00 | 20157 |
| P09 | 51-9061.00 | 20304 |
| P10 | 51-9111.00 | 3126 |

The names are our own labels (§7.3). The codes go in the provenance file only. All of them were checked against `occupation_data.csv` and `task_statements.csv`.

## 9. Hard-constraint test fixtures

### 9.1 Proposed check semantics (provisional, P-10)

These are proposals, not HICOM policy. Each depends on a CONSTRAINT_RULE parameter (§9.5).

| Constraint | Applies to | Check |
| --- | --- | --- |
| Process restriction | training, rotation | FAIL if an active `process_restriction` exists for (learner, process) |
| Safety / certification | training, rotation (U-14) | For a certification-required process: FAIL unless the learner is `certified`; for training, the trainer must also be `certified` |
| Prerequisite | rotation only | FAIL if current < `prerequisite_level` (2). Training is not subject to it, consistent with FYP1: training is for "supervised skill development", rotation needs "the necessary conditions for exposure" |
| Availability | training, rotation (learner) | `unavailable` → FAIL. `partial` → training PASS, rotation FAIL (proposed default, U-05) |
| Coverage release (H4a) | rotation only | FAIL if, for any process p ≠ destination where the learner is base-qualified, `CovMonth(p,m)` without the learner < min(p) (P-05, U-09) |
| Shift compatibility | training only | FAIL if the trainer's and learner's `shiftIdentifier` differ in m (P-06) |
| Trainer / mentor availability | training only | FAIL unless the trainer has current ≥ `mentor_level` (4), no restriction, certification where required, and is `available` in m. With no qualifying trainer → FAIL (U-13) |
| Action-count limit | selection stage | Greedy selection stops at `action_count_limit` |

**Isolation rule.** Every fixture case states one **target constraint**. Every other constraint must evaluate PASS for that case. Validation V7 checks this on the data before the case is written, so a case can never pass or fail for an unrelated reason. Cases H1 to H6 test the feasibility stage (ACTION_CONSTRAINT_CHECK and `isFeasible`) and are not affected by the action limit. H7 tests the selection stage.

### 9.2 Reproducible selection rules

Slots are filled in the order of the §9.3 table. For each slot, the chosen pair is the **highest speed-ranked** (ties: lower employeeId) candidate pair that meets all of the following:
- it meets the slot's conditions;
- it is **below the quota** of its process;
- it is not already used by R or another slot;
- its employee is not already used by another slot in the same month, except as a trainer;
- **for rotation slots,** apart from H4a-NEG: its employee is base-qualified only in processes with `CovBase ≥ min + 1`, or nowhere.

Further rules:
- **Trainers:** the trainer for a process is the lowest-employeeId level-4 employee there who is unrestricted and certified where required.
- **Shifts:** a learner with a "same shift" condition must have the same seeded shift as the trainer; "different shift" means the opposite.
- **No match:** if no pair meets a slot's conditions, the slot's employee is set by a recorded override:
  - first, the shift of the highest-ranked otherwise suitable learner is set for all six months;
  - if that still fails, generation stops and reports.

  The scenario table is never changed.

The resolved IDs are written to `datasets/fixtures/constraint_cases.csv` (§9.3), so the final fixture contains concrete employee, process, month and trainer IDs.

### 9.3 Fixture slots

`L` means current level → target level. In every slot:
- the learner has no restriction, unless the slot says otherwise;
- the process does not require certification, unless the slot says otherwise;
- the learner is `available` in the case month, unless the slot says otherwise.

| Case | Target constraint | Process | Month | Action | Trainer | Learner conditions (designed) | Parameters | Expected | Reason |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| X1-P1 | Certification (control) | P05 | 2027-01 | training | T05 | L 2→3, `certified`, same shift as T05 | cert required P05 | **PASS** | Certified, below θ, so `CovBase(P05)` is unchanged; all constraints met |
| X1-N1 | Certification | P05 | 2027-01 | training | T05 | L 2→3, `pending`, same shift | same | **FAIL** | Certification `pending` |
| X1-N2 | Certification | P05 | 2027-01 | rotation | — | L 2→3, `not_certified` | same; prerequisite 2 | **FAIL** | Not certified (prerequisite met, not base-qualified anywhere) |
| X1-C | Certification in coverage (data check) | P09 | — | — | — | L 3→3 (maintained), `pending` | θ = 3 | not counted | `CovBase(P09)` = 5; the naive count is 6 (V4) |
| R-N1 | Process restriction | P08 | 2027-01 | rotation | — | R pair L 2→3, restriction `active` | prerequisite 2 | **FAIL** | Active restriction |
| R-P1 | Process restriction (control) | P08 | 2027-01 | rotation | — | L 2→3, unrestricted (= PR-P1) | same | **PASS** | Same process, level and action, without restriction |
| R-C | Restriction in coverage (data check) | P03 | — | — | — | R pair L 3→4, restriction `active` | θ = 3 | not counted | `CovBase(P03)` = 3, at minimum; the naive count is 4 (V4) |
| PR-N1 | Prerequisite | P08 | 2027-01 | rotation | — | L 1→2 | prerequisite 2 | **FAIL** | current 1 < 2 |
| PR-P1 | Prerequisite (control) | P08 | 2027-01 | rotation | — | L 2→3 | prerequisite 2 | **PASS** | current 2 ≥ 2 |
| PR-P2 | Prerequisite (scope control) | P08 | 2027-01 | training | T08 | the PR-N1 learner, same shift as T08 | — | **PASS** | Prerequisite does not apply to training |
| AV-N1 | Availability | P10 | 2027-02 | training | T10 | L 2→3, **`unavailable`** in 2027-02, same shift as T10 | — | **FAIL** | Learner unavailable |
| AV-P1 | Availability (control) | P10 | 2027-01 | training | T10 | the AV-N1 learner, `available` | — | **PASS** | Same learner and action, available month |
| AV-P2 | Availability, partial | P10 | 2027-02 | training | T10 | L 2→3, **`partial`** in 2027-02, same shift | partial: training allowed | **PASS** (provisional, U-05) | Proposed default |
| AV-N2 | Availability, partial | P10 | 2027-02 | rotation | — | the AV-P2 learner | partial: rotation blocked | **FAIL** (provisional, U-05) | Proposed default |
| CV-N1 | Coverage release | destination X (P01, P08 or P10) | 2027-01 | rotation | — | employee e: level 3 in **P03 (A1, `CV_RELEASE_SOURCE`)**, L 2→3 in X, base-qualified in no other process with `CovBase ≤ min` | θ 3, min(P03) 3, `release_source_process=3` | **FAIL** (provisional, P-05) | `CovMonth(P03, 2027-01)` without e = 2 < 3 |
| CV-P1 | Coverage release (control) | destination Y (P01, P08 or P10) | 2027-01 | rotation | — | employee f: base-qualified only in processes with `CovBase ≥ min + 1`, L 2→3 in Y | same | **PASS** | Every affected process keeps ≥ min |
| SH-N1 | Shift compatibility | P06 (B1) | 2027-03 | training | T06 (only level 4) | L 2→3, **different** shift from T06 | — | **FAIL** | Shift mismatch |
| SH-P1 | Shift compatibility (control) | P06 (B1) | 2027-03 | training | T06 | L 2→3, **same** shift | — | **PASS** | Shifts match |
| MT-N1 | Trainer availability | P02 (B2) | 2027-04 | training | T02 (only level 4), **`unavailable`** in 2027-04 | L 2→3, same shift | mentor_level 4 | **FAIL** | Trainer unavailable |
| MT-P1 | Trainer availability (control) | P02 (B2) | 2027-05 | training | T02, `available` | the MT-N1 learner | same | **PASS** | Trainer available |
| MT-N2 | Trainer existence | P07 (B3) | 2027-01 | training | none (no level 4 in P07) | L 2→3 | mentor_level 4 | **FAIL** (provisional, U-13) | No qualifying internal trainer |
| MT-P2 | Trainer existence (control) | P07 (B3) | 2027-01 | rotation | — | the MT-N2 learner | prerequisite 2 | **PASS** | Rotation does not need a trainer |
| LM-N1 | Action-count limit | all | 2027-06 | all feasible | as generated | — | `action_count_limit` = 3 (test value) | **exactly 3 selected** | Selection stops at the limit |
| LM-P1 | Action-count limit (control) | all | 2027-06 | all feasible | as generated | — | limit = 1000 | **all feasible selected** | Limit not reached |

**Notes:**
- **Trainer conditions:** T05, T08, T10 and T06 must be `available` and unrestricted in their case month, and T05 is `certified`. T02 is `available` in 2027-05.
- **PR-P1 doubles as R-P1:** it is the same row, used as the control for both the restriction and the prerequisite.
- **H7 cases:** LM-N1 and LM-P1 assert *how many* actions are selected. Which actions they are depends on the priority score, so those IDs are filled in when the engine tests are written (by hand calculation), not by the data generator.

### 9.4 Assigned staffing: fixture only (D-22, U-15)

Four quantities are kept apart:

| Quantity | Definition | Source |
| --- | --- | --- |
| Baseline qualified coverage `CovBase(p)` | §6 A | COMPETENCY + ELIGIBILITY |
| Monthly available qualified coverage `CovMonth(p,m)` | §6 B | the above + AVAILABILITY |
| Assigned staffing `Staff(p,m)` | the employees actually working process p in month m | **not in the ERD**; fixture only |
| Release effect | the change in `CovMonth` and/or `Staff` when an employee is released for rotation | calculated |

Qualification is **not** assignment. An employee qualified in P03 is not thereby working in P03.

- **H4a (CV-N1, CV-P1)** tests only the **coverage** reading of "minimum staffing or process coverage". It uses ERD data alone: releasing e removes e from `CovMonth` of the processes where e is qualified.
- **The staffing reading** cannot be represented faithfully in the ERD: there is no assignment field and no required-headcount field. It is covered only by a minimal fixture outside the database, and is **provisional and not claimed as operationally supported**.

`datasets/fixtures/assignment_fixture.csv` (G, test data only):

| Column | Rule |
| --- | --- |
| `employee_id`, `planning_period`, `assigned_process_id` | One row per employee for 2027-01: the home process (C5). Exception: employee e from CV-N1 is assigned to P03 (`CV_RELEASE_SOURCE`) |
| `process_id`, `required_headcount` (second table) | Only two rows: P03 = `Staff(P03, 2027-01)` (no slack), and the assigned process of f from CV-P1 = `Staff − 1` (one slack). These are **synthetic test parameters, not staffing policy** |

| Case | Target | Month | Action | Expected | Reason |
| --- | --- | --- | --- | --- | --- |
| ST-N1 | Staffing release (fixture) | 2027-01 | rotation of e | **FAIL** | `Staff(P03)` − 1 < required headcount |
| ST-P1 | Staffing release (fixture) | 2027-01 | rotation of f | **PASS** | One slack remains |

These two cases can test a pure engine function that takes the assignment as an input. A database-backed planner cannot apply this check until an assignment source is approved (U-15).

### 9.5 Constraint parameters (CONSTRAINT_RULE rows written in Step 3; P-07)

| constraintType | parameterValue | isActive | Note |
| --- | --- | --- | --- |
| `qualified_threshold` | 3 | true | θ; the ERD has no other field for it (U-12) |
| `safety_certification` | 5 | true | P05 |
| `safety_certification` | 9 | true | P09 |
| `process_restriction` | — | true | |
| `prerequisite_level` | 2 | true | rotation only |
| `availability` | `partial:training_only` | true | U-05 |
| `minimum_coverage` | — | true | uses PROCESS.minQualifiedOperators and `CovMonth` (P-05) |
| `shift_compatibility` | — | true | trainer–learner (P-06) |
| `mentor_level` | 4 | true | |
| `action_count_limit` | 3 | true | test value for LM-N1; HICOM placeholder |
| `mentor_capacity` | 2 | true | learners per trainer per planning month (not simultaneous-session capacity); provisional, pending HICOM; the engine uses 2 when the row is missing |

The ERD gives no data types, so `parameterValue` is treated as text. Its type is decided in the Prisma schema step.

### 9.6 Items the ERD does not represent

| Item | Interim handling | Status |
| --- | --- | --- |
| Assignment and required headcount | fixture only (§9.4) | not operationally supported; U-15 |
| Process shift | trainer–learner shift only | P-06 |
| Certification requirement per process | CONSTRAINT_RULE row per process | P-07 |
| Prerequisites between processes | not represented; a single global level only | U-11 |
| θ | CONSTRAINT_RULE `qualified_threshold` | U-12 |
| External codes | provenance file | D-17 |

## 10. Provenance, seeding and reproducibility

### 10.1 Output files (planned for Step 3)

| File | Location | Content |
| --- | --- | --- |
| One CSV per seeded entity | `datasets/seed/` | role, app_user (no password), department, employee, process, workstation, competency, competency_assessment, employee_process_eligibility, employee_availability, operational_need, constraint_rule |
| `provenance.csv` | `datasets/seed/` | one row per seeded record |
| `constraint_cases.csv` | `datasets/fixtures/` | §9.3 cases with resolved IDs |
| `assignment_fixture.csv` | `datasets/fixtures/` | §9.4 |
| `scenario_table.csv` | `datasets/fixtures/` | §7.3 values, as used |

SCORING_CONFIGURATION is not generated: the weights are an open HICOM placeholder (O-02), and no dataset check depends on them.

### 10.2 Provenance file

`provenance.csv` columns:
- `entity`, `db_key`, `external_code`;
- `data_origin` (always `synthetic`);
- `source_instance`, `worker_index`, `task_range`;
- `onet_soc`, `onet_task_id`;
- `e1_candidate`, `speed_rank`, `home_process`;
- `rule_id`, `scenario_tag`, `fixture_case`, `seed`.

**Uniqueness:** the key **(`entity`, `db_key`) is unique**, and `external_code` is also unique. Fixture rows carry their own `case_id` and are linked through `fixture_case`.

**Identifiers only:** no ALWABP times, no O\*NET text, no FYP1 or HICOM content, no personal data, no passwords (P-09). The licences must be verified before seed or fixture files are pushed (O-03).

### 10.3 Reproducibility (D-15)

- **Deterministic:** instance choice, grouping, E1, ranks, key assignment, the scenario table, the fixture selection rules and the fixture overrides.
- **Seeded:** the level-4 share in "seeded" processes, the C3 split, T2, the operational-need steps, the background availability and the shift split. All use one seed, `20261110` (U-06).
- **Replacement:** HICOM data can later replace the CSVs under the same ERD; the scenario table, E1 and the fixtures stay as test data only.

### 10.4 Seeding compatibility (checked)

- **Foreign-key order:** role → app_user → department → employee → process → workstation → competency → competency_assessment → employee_process_eligibility → employee_availability → operational_need → constraint_rule. `assessedByUserId = 2` exists before the assessments.
- **Test accounts:** `app_user` 1 (Administrator) and 2 (Supervisor) are marked as test accounts, with no linked employee (EMPLOYEE.userId stays NULL).
- **Passwords:** none appear in any CSV. `prisma/seed.ts` will hash a development password from an environment variable when the seed phase is implemented. That variable will then be added to `.env.example` and TECH_STACK §11; nothing changes now.
- **Explicit keys:** inserting fixed integer keys works with Prisma `createMany` on PostgreSQL. The seed must then advance each identity sequence past its maximum key, or later application inserts will collide.
- **Naming:** Prisma camelCase fields map to the snake_case tables and columns (ENGINEERING_RULES.md §9).

## 11. Validation (all executable from the CSVs alone)

Generation **stops and reports** on any failure. Neither the seed nor the scenario is changed to make a check pass.

| ID | Check | Inputs |
| --- | --- | --- |
| V1 | Unique PKs and valid FKs; UNIQUE(employeeId, processId); row counts 190 competency, 190 assessments, 114 availability, 60 need | seed CSVs |
| V2 | `0 <= current <= target <= 4`; `current = 0 ⇒ target = 0`; every employee has a pair ≥ 1; every in-scope pair ≥ 1 | competency, provenance (`scope` tag) |
| V3 | `CovBase(p)` (§6 A) equals Q from the scenario table for every process; 3 below, 2 at, 5 above; below gap ∈ {1, 2}, above gap ∈ {1, 2}; `CovBase ≥ 1` | competency, eligibility, constraint_rule, scenario_table |
| V4 | Naive count (current ≥ 3, ignoring eligibility) minus `CovBase` = 1 for P03 (R-C) and P09 (X1-C), 0 everywhere else | same |
| V5 | No restriction or certification row derives from E1; every R pair has current ≥ 1 and an active restriction; every counted employee in P05 and P09 is `certified` | eligibility, provenance |
| V6 | Two runs give byte-identical outputs (SHA-256 of every file) | all outputs |
| V7 | Every fixture case has resolved IDs and meets its learner and trainer conditions, and **every non-target constraint holds** under the §9.1 checks evaluated on the data (field comparisons only, not the planning engine) | constraint_cases, seed CSVs |
| V8 | Report, not an assertion: `CovMonth(p,m)` for every process and month | competency, eligibility, availability |
| V9 | Provenance: (`entity`, `db_key`) is unique and covers every seeded row; `data_origin = synthetic`; no times or source text | provenance |
| V10 | Assignment fixture: one row per employee for 2027-01; e assigned to P03; ST-N1 and ST-P1 hold under the required headcounts | assignment_fixture |

## 12. Assumptions and limitations

1. Benchmark workers stand in for operators; their processing times are used only for ranking.
2. The task order is taken as the line order.
3. Process names are labels only.
4. E1 is not operational or safety eligibility.
5. The scenario table, certification requirements, restrictions, availability, need and every fixture are deliberately constructed test data.
6. There is one department and a 6-month demo horizon.
7. **The staffing reading of the minimum-staffing constraint is not supported by the ERD** and is only fixture-tested (§9.4).

## 13. Decision status

The open items are U-01 to U-15, O-03 and O-07; they are listed in `docs/decisions.md`.

| Topic | Status |
| --- | --- |
| Sources, structure, τ, separation, level 0, data origin, coverage scenario, reproducibility, hard-constraint coverage | Approved (D-10 to D-16, D-18) |
| Keys, coverage definitions, availability months, staffing as fixture only | Decided (D-17, D-20, D-21, D-22) |
| Qualified backup includes eligibility and certification | Proposed P-01 (U-02) |
| E1 not stored; C5 and T7 fixes; trainer counts; identifier-only provenance | P-02, P-03, P-04, P-08, P-09 |
| Coverage-release check (`CovMonth`) | P-05 (U-09) |
| Trainer–learner shift only | P-06 (U-09) |
| CONSTRAINT_RULE conventions | P-07 (U-10) |
| Check semantics per action type | P-10 (U-05, U-13, U-14) |
| Fixed scenario table values | P-11 (U-04) |
| Fixture slot design and selection rules | P-12 |
| Single restricted level-3 pair (V4 consistency fix) | P-13 |
| Baseline assessment date and test accounts | P-14 (U-06) |
| Output file set | P-15 |
