# Datasets

**Purpose:** document dataset sources and provenance. **Status (2026-11-11):** source files were inspected read-only (Step 1), the mapping was designed (Step 2, `docs/dataset-mapping.md`), and the synthetic seed data was generated, validated and loaded into the local database (Stages 3-5). The generated CSVs and original downloads are local only and are not in the repository. Licences are unverified (decision O-03; see "Redistribution restrictions" below).

## Redistribution restrictions (read first)

The ALWABP and O\*NET licences are **unverified** (O-03), and the Kaggle-style HR file has no licence information. Until a licensing review is complete (decision D-24):

- **Not in the repository:** original downloads (`raw/`), generated output (`processed/`), the seed CSVs and `provenance.csv` (`seed/`), and the fixture CSVs (`fixtures/`). They are git-ignored and exist only on the machine that generated them. Only the `.gitkeep` placeholders are tracked.
- **In the repository:** the Python pipeline in `scripts/`, `requirements.txt`, and the documentation. They contain no source data.
- **Do not** add these files to the repository, a pull request, an issue or any public location. A team member who needs the seed CSVs for local development should get them directly from the dataset owner (Abdalfatah), not through Git.
- A teammate can still run the database and the planner code without the CSVs: the schema, migrations and `pnpm db:deploy` need no dataset. Only `pnpm db:seed` and the row-count checks in `pnpm db:check` need the seed CSVs (see the root `README.md`, "Database seeding").

## Original downloads (do not modify)
| File | Presumed source | Notes |
| --- | --- | --- |
| ALWABP-main.zip | ALWABP benchmark instances (assembly line worker assignment and balancing) | not extracted; licence/version to record |
| archive.zip | unknown | not extracted; origin to confirm |
| occupation_data.csv, task_statements.csv, work_activities.csv, essential_skills.csv, software_skills.csv, transferable_skills.csv | **O\*NET 31.0 Database** (August 2026), official O\*NET file names | Downloaded 2026-11-09 from `https://www.onetcenter.org/dl_files/database/db_31_0_csv/`. Licence: CC BY 4.0 (see attribution below). SHA-256 verified against official 31.0 release. Do not publish the raw CSVs. |

## Source descriptions and provenance (inspected 2026-11-10; details in `docs/dataset-audit.md`)

Status update: files have now been **inspected read-only** (no extraction into the repo, no cleaning, no processing). The table above is kept as the original record.

| Source | Identity (as found) | Contents | Provenance / licence |
| --- | --- | --- | --- |
| `ALWABP-main.zip` | GitHub repository of Borba and Ritt (2014), *Computers & Operations Research* 45:87-96, DOI 10.1016/j.cor.2013.12.002; instances by Chaves et al. (2007) | 321 instance files in 4 families (heskia 28 tasks, roszieg 25, tonge 70, wee-mag 75; 4 to 19 workers), plus `data/*.csv` metadata and solver results | Citation from the bundled README and `CITATION.bib`. **Licence: no LICENSE file in the archive; unverified.** Download date and URL not recorded. |
| `archive.zip` | One file, `HRDataset_v14.csv` (311 rows x 36 columns). Appears to be the Kaggle "Human Resources Data Set" v14; **that is inferred from file name and schema, not stated in the archive** | Employee HR records (department, position, status, dates, salary, demographics). No skill or competency data | **Author, URL and licence: unverified.** Contains personal-style fields; not to be carried into the planner. |
| `occupation_data.csv`, `task_statements.csv`, `work_activities.csv`, `essential_skills.csv`, `transferable_skills.csv`, `software_skills.csv` | **O\*NET 31.0 Database** (August 2026). Official O\*NET file names (all six served from `onetcenter.org`). Row counts 1,016 / 18,838 / 74,702 / 18,200 / 45,500 / 31,821 | Occupation-level tasks, work activities, skill ratings and software examples. No individual employees | **CC BY 4.0** (`https://www.onetcenter.org/license_db.html`). Attribution required (see attribution section below). Version confirmed 2026-11-15 by Zone.Identifier ADS, SHA-256 match and Date-column evidence. Do not publish the raw CSVs. |

Known quirks (not fixed): `roszieg/61a` duplicates `roszieg/61`; all `tonge` instance files lack the `-1 -1` terminator; the HR file has inconsistent `DeptID`/`Department` and `PerfScoreID`/`PerformanceScore` pairs and stray whitespace. Nothing in any source provides competency levels, targets, criticality, minimum operators, availability or operational need; these will be synthetic.

Instance comparison and provisional recommendation: `docs/dataset-comparison.md`.

## O\*NET attribution

> This project uses O\*NET® occupation codes and Task IDs from the O\*NET 31.0 Database by the U.S. Department of Labor, Employment and Training Administration (USDOL/ETA), used under the [CC BY 4.0 license](https://creativecommons.org/licenses/by/4.0/). O\*NET® is a trademark of USDOL/ETA. The FYP2 Group 12 team has modified all or some of this information: only identifiers are used (10 O\*NET-SOC codes and 10 Task IDs, listed in `docs/dataset-mapping.md`), no O\*NET text is reproduced, and the process names are the team's own. USDOL/ETA has not approved, endorsed, or tested these modifications.

## Synthetic seed pipeline (Stage 3)

**Synthetic-data disclaimer.** Everything this pipeline generates is synthetic pilot data. It is not HICOM Engineering data, not a record of real people, and not an estimate of any real workplace. Employees ("Operator NN"), processes, competency levels, certifications, restrictions, availability, operational need and every test fixture are constructed to demonstrate and test the planner. Processing times from the ALWABP benchmark only rank workers inside a process; they are never competency scores and are never written to any output.

**Current status (2026-11-10): generated and validated locally.** The pipeline ran to completion after the approved CV-N1 correction (decision D-23) and all executed checks pass (V1-V10 except the two action-limit cases, which need the planning engine, and R1). Results and limitations: `docs/stage3-dataset-report.md`. The generated files are local only: do not commit, publish or redistribute them while the ALWABP licence remains unresolved (O-03). O\*NET is verified CC BY 4.0; ALWABP redistribution permission is still pending.

**Sources used.** `raw/ALWABP-main.zip` (read in place, never extracted): instance `wee-mag/57` (primary, 19 workers, 75 tasks) and `tonge/11` (small test fixture). `raw/occupation_data.csv` and `raw/task_statements.csv`: only the O\*NET codes and Task IDs used for process naming are checked; no O\*NET text is copied. `raw/archive.zip` (Kaggle HR file) is not used. Licences of ALWABP and O\*NET are unverified (decisions O-03): do not publish or redistribute generated data until they are checked.

**Setup and run** (repository root; `AGENTS.md` requires approval before installs):

```bash
python -m venv datasets/.venv
datasets/.venv/Scripts/python.exe -m pip install -r datasets/requirements.txt    # Windows; use datasets/.venv/bin/python on Linux or macOS
datasets/.venv/Scripts/python.exe -I datasets/scripts/run_pipeline.py              # generate, then validate V1-V10
```

Options: `--generate-only` (write outputs, no validation), `--out-root PATH` (write `seed/`, `fixtures/`, `processed/` under PATH), `--skip-determinism` (skip V6). Exit code 0 = all executed checks pass, 1 = a validation failed, 2 = generation stopped because a documented rule cannot be satisfied.

**Scripts** (`datasets/scripts/`): `alwabp.py` (read and validate instances), `onet.py` (verify code references), `grouping.py` (task-to-process grouping, candidacy, ranking), `scenario.py` and `config.py` (fixed scenario tables), `generate.py` and `fixtures.py` (levels, targets, certification, availability, need, test-slot resolution), `cases.py` and `export.py` (fixtures, CSVs, provenance), `constraint_eval.py` and `validate.py` (independent fixture evaluator and V1-V10), `tonge_fixture.py`, `run_pipeline.py`.

**Outputs when generation completes.**

| Location | Files |
| --- | --- |
| `seed/` | `role`, `app_user`, `department`, `employee`, `process`, `workstation`, `competency`, `competency_assessment`, `employee_process_eligibility`, `employee_availability`, `operational_need`, `constraint_rule` (columns = FYP1 ERD fields, integer keys, no passwords) and `provenance.csv` (external codes such as `EMP-001`, `data_origin = synthetic`) |
| `fixtures/` | `constraint_cases.csv` (24 cases), `scenario_table.csv`, `assignment_fixture.csv`, `assignment_headcount.csv`, `assignment_cases.csv`, `tonge11_structure.csv` |
| `processed/` | `generation_log.json`, `coverage_monthly.csv`, `validation_results.json` (git-ignored) |

Expected row counts: 1 department, 19 employees, 10 processes, 10 workstations, 190 competency rows, 190 baseline assessments, 114 availability rows, 60 operational-need rows, 44 eligibility rows (38 certification, 6 restriction), 10 constraint rules, 3 roles, 2 test users.

**Reproducibility.** One fixed seed, `20261110`, feeds named random streams (`random.Random("20261110/<stream>")`, only `random()` is used, so results do not depend on the Python version). Ordering comparisons use exact fractions. Task grouping, candidacy, ranking, fixture selection and key assignment are deterministic. Validation V6 runs the generator twice in fresh processes and compares SHA-256 of every output file.

**Limitations.** One department and one line; a 6-month horizon from 2027-01; the ERD has no field for assignment, headcount, process shift, certification requirement or the qualified threshold, so those are handled by `constraint_rule` rows and fixture files (decisions P-05, P-06, P-07, D-22); the fixture validation checks that test inputs are built correctly and does not execute the TypeScript planning engine, whose tests (and the two action-limit cases) are pending.

## Subfolders
- `raw/` - raw source data (git-ignored)
- `processed/` - cleaned intermediates (git-ignored)
- `seed/` - synthetic seed CSVs (git-ignored, local only until the licence review; only `.gitkeep` is tracked, D-24)
- `scripts/` - Python data-preparation scripts (tracked)
- `fixtures/` - small test fixtures (git-ignored, local only; D-24)

Policy: see AGENTS.md §6. All generated data is synthetic, produced with a fixed random seed, and never presented as HICOM data. Its origin (`data_origin = synthetic`) is recorded in the planned provenance file `datasets/seed/provenance.csv`, not as a database column (D-13). That file holds identifiers only: no source times, no O\*NET text, no company or personal data.
