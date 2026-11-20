-- Stage 1B: Add unique constraints for safe upsert operations.
-- Preflight verified: zero duplicate rows exist for either table.

-- EmployeeAvailability: one record per (employee, period, shift)
CREATE UNIQUE INDEX "employee_availability_employee_id_planning_period_shift_iden_key"
  ON "employee_availability"("employee_id", "planning_period", "shift_identifier");

-- EmployeeProcessEligibility: one record per (employee, process)
CREATE UNIQUE INDEX "employee_process_eligibility_employee_id_process_id_key"
  ON "employee_process_eligibility"("employee_id", "process_id");
