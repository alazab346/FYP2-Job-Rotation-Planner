-- CreateIndex: enforce one operational-need record per process per planning period.
-- Verified: no duplicate (process_id, planning_period) rows exist in the current data.
CREATE UNIQUE INDEX "operational_need_process_id_planning_period_key" ON "operational_need"("process_id", "planning_period");
