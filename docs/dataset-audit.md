# Dataset audit (FYP2 Step 1: inspection only)

Date: 2026-11-10. Scope: read-only inspection of everything in `datasets/raw/`. Nothing was cleaned, merged, generated, moved or deleted. Archives were extracted only into a temporary scratchpad outside the repository. All counts below were measured on the files as provided.

Related: [dataset-comparison.md](dataset-comparison.md) (ALWABP instance comparison), [../datasets/README.md](../datasets/README.md) (provenance).

## 1. Reference documents read

| Source | Status |
| --- | --- |
| `AGENTS.md` (now `docs/ENGINEERING_RULES.md`), `CLAUDE.md` (assistant note, not distributed), `docs/TECH_STACK.md`, `docs/requirements.md` | read |
| FYP1 report PDF (`fyp1-files/`) | text extracted and read (Ch. 3.1 to 3.5, Tables 3.1 to 3.4). **The ERD (Figure 3.5) and class diagram (Figure 3.4) are images; they could not be rendered here (no PDF renderer installed). Entity names below come from the report's prose. Exact ERD attributes are therefore not verified.** |

## 2. Inventory

| Item | Size | Contents |
| --- | --- | --- |
| `ALWABP-main.zip` | 360,995 B | 340 entries (GitHub repository snapshot) |
| `archive.zip` | 17,041 B | 1 file: `HRDataset_v14.csv` (76,857 B) |
| `occupation_data.csv` | 268,030 B | 1,016 data rows, 3 columns |
| `task_statements.csv` | 3,461,375 B | 18,838 rows, 8 columns |
| `work_activities.csv` | 11,829,015 B | 74,702 rows, 15 columns |
| `essential_skills.csv` | 2,328,135 B | 18,200 rows, 15 columns |
| `transferable_skills.csv` | 6,081,245 B | 45,500 rows, 15 columns |
| `software_skills.csv` | 3,557,545 B | 31,821 rows, 7 columns |

Both ZIP files pass an integrity test. All six CSVs are ASCII text and parse cleanly with no malformed rows.

## 3. ALWABP (`ALWABP-main.zip`)

**Identity.** Repository accompanying Borba and Ritt (2014), "A heuristic and a branch-and-bound algorithm for the assembly line worker assignment and balancing problem", *Computers & Operations Research* 45:87-96, DOI 10.1016/j.cor.2013.12.002 (from the bundled `README.md` and `CITATION.bib`). The instances themselves are credited to Chaves et al. (2007).

**Structure.**
- `instances/{heskia, roszieg, tonge, wee-mag}/` hold 321 instance files with numeric names and no extension: 80 each for heskia, tonge and wee-mag, and 81 for roszieg.
- `data/instances.csv` has one metadata row per instance (320 rows; columns `name, num, tasks, workers, deps, tdeps, ninc, timef, pinc, LB, UB`).
- `data/{m1,m2,m3,ibs,hga,iga,ipbs,bb,lb}.csv` are published solver results (not input data).
- `README.md`, `CITATION.bib`. **No LICENSE file.**

**Instance file format (inferred from the files; the repository does not document it).** Line 1 is the task count N. The next N lines hold one row per task with one processing time per worker; `Inf` means that worker cannot perform that task. The remaining lines are precedence pairs `a b` (task a must precede task b), ending with `-1 -1`.

**Family sizes (all measured).**

| Family | Instances | Tasks | Workers | Precedence edges | Distinct precedence graphs |
| --- | --- | --- | --- | --- | --- |
| heskia | 80 | 28 | 4 or 7 | 39 | 1 |
| roszieg | 81 (80 in metadata) | 25 | 4 or 6 | 32 | 1 |
| tonge | 80 | 70 | 10 or 17 | 86 | 1 |
| wee-mag | 80 | 75 | 11 or 19 | 87 | 1 |

**Data types.** Processing times are all whole numbers (0 fractional values) with a minimum of 1 and no zero or negative values. Infeasible cells are the literal text `Inf`. There is no worker identity, skill, competency or process information of any kind; a "worker" is just a column index and a "task" a row index.

**Missing values / infeasibility.**
- Infeasible share (`Inf`) per instance ranges from 2.0% to 24.7%. Per family: heskia 4.5-24.5%, roszieg 2.0-24.7%, tonge 8.9-24.7%, wee-mag 9.7-24.7%.
- The metadata column `ninc` equals the count of `Inf` cells in 320 of 320 metadata-listed instances, so it is the number of incompatible task-worker pairs.
- No instance has a task with zero feasible workers or a worker with zero feasible tasks.

**Quality findings.**
1. `roszieg/61a` is an extra file with no metadata row. It is byte-identical to `roszieg/61` (confirmed by comparison). Treat it as a duplicate.
2. All 80 `tonge` instance files lack the `-1 -1` terminator line that the other three families have. A parser must stop at end of file for `tonge`.
3. In each family every instance shares exactly one precedence graph (hash-compared). Instances differ only in worker count, processing times and infeasible cells.
4. All precedence graphs are acyclic, with no duplicate edges, self-loops or out-of-range task ids. Every edge goes from a lower to a higher task number, so task numbering is already a valid topological order.
5. The metadata codes `timef` (L1/H2) and `pinc` (I10/I20) are not defined anywhere in the provided files. Observed behaviour only: `H2` instances have a higher maximum processing time than `L1` in every family (mean per-instance maximum: heskia 187 vs 108, roszieg 21 vs 13, tonge 292 vs 156, wee-mag 53 vs 27); `I20` instances have a higher infeasible share (family means 14-17%) than `I10` (9.5-11.4%). Do not rely on their meaning until verified against the source paper.
6. 307 of 320 metadata rows have `LB == UB` (optimum proven); 13 `wee-mag` instances have `LB < UB` (optimum not proven).
7. Duplicates inside a file: no duplicate task rows in any instance.

**Provenance and licence.** Paper citation and DOI are in the files. **Licence: not stated in the provided files. Unverified.** Check the upstream repository before redistributing anything derived from it (the raw zip is git-ignored and must stay that way).

**Limitations for this FYP.**
- Times are worker-task processing times in an assembly-line balancing problem, not competency levels. A longer time is not a lower skill level, and `Inf` is not "level 0" (it means infeasible, which is closer to an eligibility constraint). Any mapping to the 0-4 scale will be a modelling assumption we must label as such.
- The benchmark is about sheltered-work-centre workers; it contains nothing about people, departments, shifts or availability.
- Tasks are not processes. Grouping tasks into processes is our own construction.

## 4. Kaggle HR dataset (`archive.zip` -> `HRDataset_v14.csv`)

**Identity.** The archive contains only `HRDataset_v14.csv`; there is no README, licence or metadata. The file name and schema match the public Kaggle "Human Resources Data Set" (v14). **That identification is inferred from the file name and column layout, not documented in the archive. Author and licence: unverified.** The ZIP provides no download date or URL.

**Shape.** 311 rows x 36 columns, one row per employee. No duplicate rows, no duplicate `EmpID`, no duplicate names.

**Columns.** `Employee_Name, EmpID, MarriedID, MaritalStatusID, GenderID, EmpStatusID, DeptID, PerfScoreID, FromDiversityJobFairID, Salary, Termd, PositionID, Position, State, Zip, DOB, Sex, MaritalDesc, CitizenDesc, HispanicLatino, RaceDesc, DateofHire, DateofTermination, TermReason, EmploymentStatus, Department, ManagerName, ManagerID, RecruitmentSource, PerformanceScore, EngagementSurvey, EmpSatisfaction, SpecialProjectsCount, LastPerformanceReview_Date, DaysLateLast30, Absences`.

**Missing values.** `DateofTermination`: 207 (the 207 active employees; consistent). `ManagerID`: 8 (all report to the same Production manager). No other nulls.

**Employment and departments.**
- Status: 207 Active, 88 Voluntarily Terminated, 16 Terminated for Cause. `Termd` agrees with status in every row.
- Department names: Production (209 rows), IT/IS (50), Sales (31), Admin Offices (9), Software Engineering (11), Executive Office (1).
- Production has 209 employees (126 active): Production Technician I (137), Production Technician II (57), Production Manager (14), Director of Operations (1). 32 distinct positions overall.

**Data quality findings.**
1. `Department` has trailing whitespace on `Production       ` (and `Sex`, `Position`, `Employee_Name` have stray spaces too).
2. `DeptID` and `Department` do not map 1:1. DeptID 1 covers both Admin Offices and Software Engineering; DeptID 6 covers both Production (1 row) and Sales (31 rows). DeptID 5 vs 6 is inconsistent for Production.
3. `PerfScoreID` and `PerformanceScore` disagree: ID 1 has both "PIP" (12) and "Fully Meets" (1); ID 3 has "Fully Meets" (242) and "PIP" (1).
4. `DOB` uses 2-digit years (`MM/DD/YY`), so the century is ambiguous. With the standard two-digit-year pivot the parsed range is 1969-2068, i.e. some birth dates land in the future.
5. One `ManagerName` value appears under two `ManagerID` values (blank and one numeric id).
6. Date columns parse without errors; no termination precedes hire; `Termd` and termination date agree.
7. Contains personal fields (name, DOB, salary, race, marital status, ZIP). Even if the data is fictional, we should not carry these into the planner. Our `Employee` table needs none of them.
8. Value ranges are plausible: Salary 45,046-250,000; Absences 1-20; EngagementSurvey 1.12-5.0; EmpSatisfaction 1-5.

**What it offers for the FYP.** Department and position labels, employee ids, hire/termination dates, status (active or not), a manager hierarchy, and Production as a realistic department. **It has no skill, competency, process, workstation, shift, availability, certification or training columns** (verified by column-name search).

**Limitations.** US-based corporate HR data (MA, etc.) unrelated to HICOM Engineering; most rows are not manufacturing; `PerformanceScore`/`Absences` are not competency measures and must not be treated as such.

## 5. O*NET extracts (six CSVs)

**Identity.** Column layout, `O*NET-SOC Code` keys (e.g. `11-1011.00`) and the `Domain Source` and `Date` fields match O*NET database tables. **Release: O*NET 31.0 Database (August 2026)**, confirmed 2026-11-15 by three independent methods: (1) Windows Zone.Identifier alternate-data-stream metadata showing download from `https://www.onetcenter.org/dl_files/database/db_31_0_csv/` on 2026-11-09; (2) SHA-256 byte-identity of all six files against freshly downloaded official 31.0 CSVs; (3) `Date` column maximum of 08/2026, which only a release from August 2026 or later can contain. **Licence: Creative Commons Attribution 4.0 International (CC BY 4.0)**, per `https://www.onetcenter.org/license_db.html`. Attribution required; see `docs/dataset-license-audit.md` section 6. `Date` values range from 12/2004 to 08/2026 (per-occupation update dates, not one release date).

| File | Rows x cols | Occupations | Notes |
| --- | --- | --- | --- |
| `occupation_data.csv` | 1,016 x 3 | 1,016 | code, title, description; no nulls, no duplicates |
| `task_statements.csv` | 18,838 x 8 | 923 | 4 to 40 tasks per occupation (mean 20.4); `Task Type` Core 14,071 / Supplemental 4,349 / blank 418; `Incumbents Responding` blank in 587 |
| `work_activities.csv` | 74,702 x 15 | 911 | 41 activity elements (4.A.*), Importance (1-5) and Level (0-6.94) |
| `essential_skills.csv` | 18,200 x 15 | 910 | 10 elements (2.A.*), analyst-rated |
| `transferable_skills.csv` | 45,500 x 15 | 910 | 25 elements (2.B.*), analyst-rated |
| `software_skills.csv` | 31,821 x 7 | 923 | 134 element categories, software examples, `Hot Technology` Y 11,571 / N 20,250, `In Demand` Y 2,425 |

The file names "essential" and "transferable" are the official O*NET file names served from `onetcenter.org/dl_files/database/db_31_0_csv/`; together they hold 35 skill elements (2.A basic, 2.B cross-functional) with no overlap in element ids.

**Checks.**
- No exact duplicate rows and no duplicate keys in any file (`code + element + scale`, `code + task id`, `code + element + example`).
- Every code in every file exists in `occupation_data.csv`, and titles match exactly.
- Coverage gaps: 93 occupations have no tasks or software rows, 105-106 have no skills or activities (those are mostly "All Other" or placeholder occupations).
- Rating files have a complete Importance/Level pair for every occupation-element.
- Value ranges: Importance 1-5; Level 0-6.94 (work activities), 0-6 (essential skills), 0-5.75 (transferable skills). Level scales differ between files; do not mix them without rescaling.
- Reliability flags: `Recommend Suppress = Y` in work_activities 1,078 rows (145 within production occupations), essential_skills 21, transferable_skills 136; `Not Relevant = Y` in 1,129 / 298 / 3,217 rows. `Standard Error` and CI bounds are null in 21,074-21,098 work-activity rows (rows that are `Analyst - Transition`).
- `Domain Source`: work_activities mixes Incumbent / Occupational Expert / Analyst - Transition; both skill files are Analyst only (N = 8 each).

**Manufacturing relevance (SOC groups present).**

| SOC prefix | Occupations | With tasks | With skills |
| --- | --- | --- | --- |
| 51- Production | 114 | 107 | 107 |
| 49- Installation, maintenance, repair | 52 | 50 | 50 |
| 17-2 Engineers | 35 | 34 | 34 |
| 17-3 Drafters, engineering technicians | 19 | 17 | 16 |
| 53-7 Material moving | 17 | 16 | 16 |
| 11-3051 Industrial production managers | 6 | 6 | 6 |

The 51- occupations carry 2,140 task statements across 107 occupations.

**What it offers for the FYP.** A defensible, real vocabulary for *process* names and *skill* names (tasks, work activities, skills, tools) and occupation-level importance/level ratings. **It contains no individual employees**; every value is an occupation-level aggregate. It cannot supply employee competency levels, availability or eligibility.

**Limitations.** Importance and Level are occupation averages, not per-person. Wording is US occupational. Ratings must not be presented as HICOM data.

## 6. Comparison against FYP1 requirements

Legend: **Direct** = a column can be used as is. **Partial** = only a proxy or vocabulary. **None** = absent, must be generated or entered by the app.

| FYP1 need | ALWABP | Kaggle HR | O*NET | Verdict |
| --- | --- | --- | --- | --- |
| Departments | None | Direct (`Department`, with the DeptID inconsistency) | None | HR labels only; for a single pilot area we need one department anyway |
| Employees | Partial (worker count only) | Direct but carries personal fields | None | Generate synthetic employees |
| Processes | Partial (tasks, to be grouped) | None | Partial (task/activity vocabulary) | Build from grouped ALWABP tasks, named from O*NET |
| Workstations | Partial (benchmark assigns tasks to stations; no station data in instances) | None | None | Generate |
| Employee x Process competency | None (times only) | None | None | Generate; ALWABP times may inform a *relative* pattern, flagged as an assumption |
| Current level 0-4 | None | None | None | Generate |
| Target level 0-4 | None | None | None | Generate |
| Process criticality | None | None | Partial (occupation Importance is not process criticality) | Generate (configurable) |
| Minimum qualified operators | None | None | None | Generate (configurable) |
| Employee availability | None | Partial (`EmploymentStatus`, `Absences`) | None | Generate |
| Employee process eligibility | Partial (`Inf` cells express "cannot perform") | None | None | `Inf` gives a development-candidacy indicator only; operational eligibility and certification are generated separately (see `dataset-mapping.md` §5, decisions D-10 and D-11) |
| Operational need | None | None | None | Generate per process and planning period |

**FYP1 tables that the application workflow fills, not an external dataset** (entity names from the report's prose; ERD figure not verified): User, Role, CompetencyAssessment (supervisor assessments), ScoringConfiguration, ConstraintRule, CandidateAction, ActionConstraintCheck, MonthlyPlan, MonthlyPlanItem, ExecutionRecord. Skill gap and coverage deficit are calculated, never stored.

**Entities that need seed data** (to be generated in a later step): Department, Employee, Process, Workstation, Competency (current and target), operational need, EmployeeAvailability, EmployeeProcessEligibility, process criticality and minimum qualified operators.

## 7. Overall assessment

- ALWABP is the only source with a structured worker-by-task matrix, so it is the natural skeleton for an Employee x Process pattern (including which pairs are impossible).
- O*NET is the only source of realistic process and skill vocabulary.
- The Kaggle HR file adds little: it is unrelated to the pilot, carries personal fields, has several integrity problems, and no skill data. Its use, if any, is limited to ideas about employee fields (status, hire date). It is not needed to satisfy FYP1.
- No dataset supplies competency levels, targets, criticality, minimum operators, availability or operational need. Those must be generated as clearly labelled synthetic data, with origin recorded in provenance documentation (decision D-13).
- No additional external dataset is required for the FYP1 scope. See [dataset-comparison.md](dataset-comparison.md) for the instance recommendation.
