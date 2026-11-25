-- Phase 3: execution tracking and competency reassessment (docs/decisions.md, X-01 to X-12).
-- Additive: new columns, one new append-only table (execution_event), indexes and foreign keys.
-- execution_record gains NOT NULL columns, which is only valid while it has no rows. Phase 2 never wrote any
-- (preflight 2026-11-24: 0 rows in planner, planner_smoke and planner_test); the guard below stops the
-- migration, with nothing changed, if that is no longer true.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "execution_record") THEN
    RAISE EXCEPTION 'Migration 0011 expects an empty execution_record table; review the existing rows first.';
  END IF;
END $$;

-- AlterTable
ALTER TABLE "competency_assessment" ADD COLUMN     "remarks" TEXT;

-- AlterTable
ALTER TABLE "execution_record" ADD COLUMN     "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "created_by_user_id" INTEGER NOT NULL,
ADD COLUMN     "evidence_note" TEXT,
ADD COLUMN     "monthly_plan_item_id" INTEGER NOT NULL,
ADD COLUMN     "scheduled_date" DATE,
ADD COLUMN     "started_date" DATE,
ADD COLUMN     "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "updated_by_user_id" INTEGER NOT NULL,
ADD COLUMN     "version" INTEGER NOT NULL DEFAULT 1;

-- CreateTable
CREATE TABLE "execution_event" (
    "execution_event_id" SERIAL NOT NULL,
    "execution_record_id" INTEGER NOT NULL,
    "event_type" VARCHAR(20) NOT NULL,
    "from_status" VARCHAR(20),
    "to_status" VARCHAR(20) NOT NULL,
    "effective_date" DATE,
    "remarks" TEXT,
    "recorded_by_user_id" INTEGER NOT NULL,
    "recorded_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "execution_event_pkey" PRIMARY KEY ("execution_event_id")
);

-- CreateIndex
CREATE INDEX "execution_event_execution_record_id_recorded_at_idx" ON "execution_event"("execution_record_id", "recorded_at");

-- CreateIndex
CREATE UNIQUE INDEX "competency_assessment_execution_record_id_key" ON "competency_assessment"("execution_record_id");

-- CreateIndex
CREATE UNIQUE INDEX "execution_record_monthly_plan_item_id_key" ON "execution_record"("monthly_plan_item_id");

-- CreateIndex
CREATE INDEX "execution_record_execution_status_idx" ON "execution_record"("execution_status");

-- AddForeignKey
ALTER TABLE "execution_record" ADD CONSTRAINT "execution_record_monthly_plan_item_id_fkey" FOREIGN KEY ("monthly_plan_item_id") REFERENCES "monthly_plan_item"("plan_item_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "execution_record" ADD CONSTRAINT "execution_record_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "app_user"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "execution_record" ADD CONSTRAINT "execution_record_updated_by_user_id_fkey" FOREIGN KEY ("updated_by_user_id") REFERENCES "app_user"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "execution_event" ADD CONSTRAINT "execution_event_execution_record_id_fkey" FOREIGN KEY ("execution_record_id") REFERENCES "execution_record"("execution_record_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "execution_event" ADD CONSTRAINT "execution_event_recorded_by_user_id_fkey" FOREIGN KEY ("recorded_by_user_id") REFERENCES "app_user"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

