-- D-33: indexes for large workforces (many employees, many assessments over time).
-- competency(employee_id, process_id) is already covered by its unique index.
CREATE INDEX "competency_process_id_idx" ON "competency"("process_id");
CREATE INDEX "competency_assessment_competency_id_assessed_date_idx" ON "competency_assessment"("competency_id", "assessed_date");
CREATE INDEX "employee_department_id_idx" ON "employee"("department_id");
