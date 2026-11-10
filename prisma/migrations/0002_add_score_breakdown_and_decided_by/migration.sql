-- A-04: Add four scoring-breakdown fields to candidate_action (NFR-2 traceability)
ALTER TABLE "candidate_action" ADD COLUMN     "gap_component" DOUBLE PRECISION,
ADD COLUMN     "backup_risk_component" DOUBLE PRECISION,
ADD COLUMN     "criticality_component" DOUBLE PRECISION,
ADD COLUMN     "need_component" DOUBLE PRECISION;

-- A-05: Add decided_by_user_id to supervisor_decision (audit trail)
ALTER TABLE "supervisor_decision" ADD COLUMN     "decided_by_user_id" INTEGER;

-- AddForeignKey
ALTER TABLE "supervisor_decision" ADD CONSTRAINT "supervisor_decision_decided_by_user_id_fkey" FOREIGN KEY ("decided_by_user_id") REFERENCES "app_user"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;
