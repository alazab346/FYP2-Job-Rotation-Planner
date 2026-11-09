# Datasets

**Purpose:** document dataset sources and provenance. **Status:** files downloaded; **no inspection, extraction or processing has been done.**

## Original downloads (do not modify)
| File | Presumed source | Notes |
| --- | --- | --- |
| ALWABP-main.zip | ALWABP benchmark instances (assembly line worker assignment and balancing) | not extracted; licence/version to record |
| archive.zip | unknown | not extracted; origin to confirm |
| occupation_data.csv, task_statements.csv, work_activities.csv, essential_skills.csv, software_skills.csv, transferable_skills.csv | O*NET database / derived extracts | origin and version to confirm |

## Subfolders
- `raw/` - raw source data (git-ignored)
- `processed/` - cleaned intermediates (git-ignored)
- `seed/` - approved synthetic seed CSVs (tracked)
- `scripts/` - Python data-preparation scripts
- `fixtures/` - small test fixtures

Policy: see AGENTS.md §6. All generated data is synthetic, flagged `data_origin = 'synthetic'`, produced with a fixed random seed, and never presented as HICOM data.
