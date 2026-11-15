-- D-28: master data is deactivated, never deleted (FR-5 to FR-8).
-- Adds is_active (default true) to the four master-data tables; existing rows stay active.
ALTER TABLE "department" ADD COLUMN "is_active" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "employee" ADD COLUMN "is_active" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "process" ADD COLUMN "is_active" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "workstation" ADD COLUMN "is_active" BOOLEAN NOT NULL DEFAULT true;
