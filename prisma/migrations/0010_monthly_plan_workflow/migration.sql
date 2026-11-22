-- Phase 2: monthly plan persistence and supervisor workflow (docs/decisions.md, W-01 to W-12).
-- Additive only: new nullable or defaulted columns, indexes and foreign keys. The single relaxation drops the
-- one-decision-per-candidate unique index so supervisor_decision can keep an append-only decision history.
-- Preflight (2026-11-23, read-only): monthly_plan, monthly_plan_item, candidate_action, action_constraint_check,
-- supervisor_decision and execution_record are empty in planner, so no existing row is affected.

-- DropIndex
DROP INDEX "supervisor_decision_candidate_action_id_key";

-- AlterTable
ALTER TABLE "candidate_action" ADD COLUMN     "current_level" INTEGER,
ADD COLUMN     "evidence" JSONB,
ADD COLUMN     "monthly_plan_id" INTEGER,
ADD COLUMN     "priority_rank" INTEGER,
ADD COLUMN     "target_level" INTEGER;

-- AlterTable
ALTER TABLE "monthly_plan" ADD COLUMN     "active_period" VARCHAR(7),
ADD COLUMN     "finalized_at" TIMESTAMP(3),
ADD COLUMN     "finalized_by_user_id" INTEGER,
ADD COLUMN     "generated_by_user_id" INTEGER,
ADD COLUMN     "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "version" INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE "monthly_plan_item" ADD COLUMN     "effective_trainer_employee_id" INTEGER,
ADD COLUMN     "selection_order" INTEGER,
ADD COLUMN     "status" VARCHAR(20) NOT NULL DEFAULT 'pending',
ADD COLUMN     "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "version" INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE "supervisor_decision" ADD COLUMN     "modified_trainer_employee_id" INTEGER,
ADD COLUMN     "revalidation" JSONB;

-- CreateIndex
CREATE INDEX "candidate_action_monthly_plan_id_priority_rank_idx" ON "candidate_action"("monthly_plan_id", "priority_rank");

-- CreateIndex
CREATE UNIQUE INDEX "monthly_plan_active_period_key" ON "monthly_plan"("active_period");

-- CreateIndex
CREATE INDEX "monthly_plan_planning_period_idx" ON "monthly_plan"("planning_period");

-- CreateIndex
CREATE UNIQUE INDEX "monthly_plan_item_monthly_plan_id_candidate_action_id_key" ON "monthly_plan_item"("monthly_plan_id", "candidate_action_id");

-- CreateIndex
CREATE INDEX "supervisor_decision_candidate_action_id_decided_at_idx" ON "supervisor_decision"("candidate_action_id", "decided_at");

-- AddForeignKey
ALTER TABLE "candidate_action" ADD CONSTRAINT "candidate_action_monthly_plan_id_fkey" FOREIGN KEY ("monthly_plan_id") REFERENCES "monthly_plan"("monthly_plan_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "monthly_plan" ADD CONSTRAINT "monthly_plan_generated_by_user_id_fkey" FOREIGN KEY ("generated_by_user_id") REFERENCES "app_user"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "monthly_plan" ADD CONSTRAINT "monthly_plan_finalized_by_user_id_fkey" FOREIGN KEY ("finalized_by_user_id") REFERENCES "app_user"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "monthly_plan_item" ADD CONSTRAINT "monthly_plan_item_effective_trainer_employee_id_fkey" FOREIGN KEY ("effective_trainer_employee_id") REFERENCES "employee"("employee_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "supervisor_decision" ADD CONSTRAINT "supervisor_decision_modified_trainer_employee_id_fkey" FOREIGN KEY ("modified_trainer_employee_id") REFERENCES "employee"("employee_id") ON DELETE RESTRICT ON UPDATE CASCADE;

