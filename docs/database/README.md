# Database

**Purpose:** schema and data documentation. **Status:** not started. No tables, migrations or models exist.

Entities named in the FYP1 ERD (§3.5): Role, User, Employee (optional userId, 0..1 self-service account), Department, Process (minQualifiedOperators, criticalityRating - placeholders pending HICOM), Workstation, Competency (currentLevel, targetLevel), CompetencyAssessment, ScoringConfiguration, ConstraintRule, EmployeeAvailability, EmployeeProcessEligibility, CandidateAction, ActionConstraintCheck, MonthlyPlan, MonthlyPlanItem (effectiveActionType, modificationNotes), ExecutionRecord, plus operational need per process per planning period. Skill gap and coverage are calculated, not stored. No progress-tracking entity: dashboard progress derives from CompetencyAssessment, MonthlyPlan, ExecutionRecord.

The ERD is a figure in the PDF; attributes and cardinalities must be read from the figure before modelling. Table names: snake_case, `app_user`. Prisma lives in root `prisma/`.
