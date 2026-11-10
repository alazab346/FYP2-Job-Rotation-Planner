-- CreateTable
CREATE TABLE "role" (
    "role_id" SERIAL NOT NULL,
    "role_name" VARCHAR(50) NOT NULL,

    CONSTRAINT "role_pkey" PRIMARY KEY ("role_id")
);

-- CreateTable
CREATE TABLE "app_user" (
    "user_id" SERIAL NOT NULL,
    "role_id" INTEGER NOT NULL,
    "login_identifier" VARCHAR(100) NOT NULL,
    "password_hash" VARCHAR(255) NOT NULL,
    "account_status" VARCHAR(20) NOT NULL,

    CONSTRAINT "app_user_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "department" (
    "department_id" SERIAL NOT NULL,
    "name" VARCHAR(200) NOT NULL,

    CONSTRAINT "department_pkey" PRIMARY KEY ("department_id")
);

-- CreateTable
CREATE TABLE "employee" (
    "employee_id" SERIAL NOT NULL,
    "user_id" INTEGER,
    "department_id" INTEGER NOT NULL,
    "name" VARCHAR(100) NOT NULL,

    CONSTRAINT "employee_pkey" PRIMARY KEY ("employee_id")
);

-- CreateTable
CREATE TABLE "process" (
    "process_id" SERIAL NOT NULL,
    "department_id" INTEGER NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "min_qualified_operators" INTEGER NOT NULL,
    "criticality_rating" INTEGER NOT NULL,

    CONSTRAINT "process_pkey" PRIMARY KEY ("process_id")
);

-- CreateTable
CREATE TABLE "workstation" (
    "workstation_id" SERIAL NOT NULL,
    "process_id" INTEGER NOT NULL,
    "name" VARCHAR(100) NOT NULL,

    CONSTRAINT "workstation_pkey" PRIMARY KEY ("workstation_id")
);

-- CreateTable
CREATE TABLE "competency" (
    "competency_id" SERIAL NOT NULL,
    "employee_id" INTEGER NOT NULL,
    "process_id" INTEGER NOT NULL,
    "current_level" INTEGER NOT NULL,
    "target_level" INTEGER NOT NULL,

    CONSTRAINT "competency_pkey" PRIMARY KEY ("competency_id")
);

-- CreateTable
CREATE TABLE "competency_assessment" (
    "assessment_id" SERIAL NOT NULL,
    "competency_id" INTEGER NOT NULL,
    "assessed_by_user_id" INTEGER NOT NULL,
    "execution_record_id" INTEGER,
    "assessed_level" INTEGER NOT NULL,
    "assessed_date" DATE NOT NULL,

    CONSTRAINT "competency_assessment_pkey" PRIMARY KEY ("assessment_id")
);

-- CreateTable
CREATE TABLE "employee_process_eligibility" (
    "eligibility_id" SERIAL NOT NULL,
    "employee_id" INTEGER NOT NULL,
    "process_id" INTEGER NOT NULL,
    "eligibility_type" VARCHAR(30) NOT NULL,
    "status" VARCHAR(30) NOT NULL,

    CONSTRAINT "employee_process_eligibility_pkey" PRIMARY KEY ("eligibility_id")
);

-- CreateTable
CREATE TABLE "employee_availability" (
    "availability_id" SERIAL NOT NULL,
    "employee_id" INTEGER NOT NULL,
    "planning_period" VARCHAR(7) NOT NULL,
    "shift_identifier" VARCHAR(1) NOT NULL,
    "availability_status" VARCHAR(20) NOT NULL,

    CONSTRAINT "employee_availability_pkey" PRIMARY KEY ("availability_id")
);

-- CreateTable
CREATE TABLE "operational_need" (
    "operational_need_id" SERIAL NOT NULL,
    "process_id" INTEGER NOT NULL,
    "need_level" INTEGER NOT NULL,
    "planning_period" VARCHAR(7) NOT NULL,

    CONSTRAINT "operational_need_pkey" PRIMARY KEY ("operational_need_id")
);

-- CreateTable
CREATE TABLE "scoring_configuration" (
    "config_id" SERIAL NOT NULL,
    "weight_gap" DOUBLE PRECISION NOT NULL,
    "weight_backup_risk" DOUBLE PRECISION NOT NULL,
    "weight_criticality" DOUBLE PRECISION NOT NULL,
    "weight_need" DOUBLE PRECISION NOT NULL,
    "normalization_method" VARCHAR(50) NOT NULL,
    "effective_date" DATE NOT NULL,

    CONSTRAINT "scoring_configuration_pkey" PRIMARY KEY ("config_id")
);

-- CreateTable
CREATE TABLE "constraint_rule" (
    "constraint_id" SERIAL NOT NULL,
    "constraint_type" VARCHAR(50) NOT NULL,
    "description" TEXT NOT NULL,
    "parameter_value" VARCHAR(200),
    "is_active" BOOLEAN NOT NULL,

    CONSTRAINT "constraint_rule_pkey" PRIMARY KEY ("constraint_id")
);

-- CreateTable
CREATE TABLE "candidate_action" (
    "candidate_action_id" SERIAL NOT NULL,
    "employee_id" INTEGER NOT NULL,
    "process_id" INTEGER NOT NULL,
    "trainer_employee_id" INTEGER,
    "action_type" VARCHAR(20) NOT NULL,
    "planning_period" VARCHAR(7) NOT NULL,
    "priority_score" DOUBLE PRECISION NOT NULL,
    "is_feasible" BOOLEAN NOT NULL,

    CONSTRAINT "candidate_action_pkey" PRIMARY KEY ("candidate_action_id")
);

-- CreateTable
CREATE TABLE "action_constraint_check" (
    "check_id" SERIAL NOT NULL,
    "candidate_action_id" INTEGER NOT NULL,
    "constraint_id" INTEGER NOT NULL,
    "check_result" BOOLEAN NOT NULL,
    "details" TEXT,

    CONSTRAINT "action_constraint_check_pkey" PRIMARY KEY ("check_id")
);

-- CreateTable
CREATE TABLE "monthly_plan" (
    "monthly_plan_id" SERIAL NOT NULL,
    "planning_period" VARCHAR(7) NOT NULL,
    "config_id" INTEGER NOT NULL,
    "generated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" VARCHAR(20) NOT NULL,

    CONSTRAINT "monthly_plan_pkey" PRIMARY KEY ("monthly_plan_id")
);

-- CreateTable
CREATE TABLE "monthly_plan_item" (
    "plan_item_id" SERIAL NOT NULL,
    "monthly_plan_id" INTEGER NOT NULL,
    "candidate_action_id" INTEGER NOT NULL,
    "effective_action_type" VARCHAR(20) NOT NULL,
    "modification_notes" TEXT,

    CONSTRAINT "monthly_plan_item_pkey" PRIMARY KEY ("plan_item_id")
);

-- CreateTable
CREATE TABLE "supervisor_decision" (
    "decision_id" SERIAL NOT NULL,
    "candidate_action_id" INTEGER NOT NULL,
    "decision" VARCHAR(20) NOT NULL,
    "modified_action_type" VARCHAR(20),
    "justification" TEXT,
    "decided_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "supervisor_decision_pkey" PRIMARY KEY ("decision_id")
);

-- CreateTable
CREATE TABLE "execution_record" (
    "execution_record_id" SERIAL NOT NULL,
    "decision_id" INTEGER NOT NULL,
    "execution_status" VARCHAR(20) NOT NULL,
    "completed_at" TIMESTAMP(3),
    "notes" TEXT,

    CONSTRAINT "execution_record_pkey" PRIMARY KEY ("execution_record_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "app_user_login_identifier_key" ON "app_user"("login_identifier");

-- CreateIndex
CREATE UNIQUE INDEX "employee_user_id_key" ON "employee"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "competency_employee_id_process_id_key" ON "competency"("employee_id", "process_id");

-- CreateIndex
CREATE UNIQUE INDEX "supervisor_decision_candidate_action_id_key" ON "supervisor_decision"("candidate_action_id");

-- AddForeignKey
ALTER TABLE "app_user" ADD CONSTRAINT "app_user_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "role"("role_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee" ADD CONSTRAINT "employee_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "app_user"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee" ADD CONSTRAINT "employee_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "department"("department_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "process" ADD CONSTRAINT "process_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "department"("department_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workstation" ADD CONSTRAINT "workstation_process_id_fkey" FOREIGN KEY ("process_id") REFERENCES "process"("process_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "competency" ADD CONSTRAINT "competency_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employee"("employee_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "competency" ADD CONSTRAINT "competency_process_id_fkey" FOREIGN KEY ("process_id") REFERENCES "process"("process_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "competency_assessment" ADD CONSTRAINT "competency_assessment_competency_id_fkey" FOREIGN KEY ("competency_id") REFERENCES "competency"("competency_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "competency_assessment" ADD CONSTRAINT "competency_assessment_assessed_by_user_id_fkey" FOREIGN KEY ("assessed_by_user_id") REFERENCES "app_user"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "competency_assessment" ADD CONSTRAINT "competency_assessment_execution_record_id_fkey" FOREIGN KEY ("execution_record_id") REFERENCES "execution_record"("execution_record_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_process_eligibility" ADD CONSTRAINT "employee_process_eligibility_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employee"("employee_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_process_eligibility" ADD CONSTRAINT "employee_process_eligibility_process_id_fkey" FOREIGN KEY ("process_id") REFERENCES "process"("process_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_availability" ADD CONSTRAINT "employee_availability_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employee"("employee_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "operational_need" ADD CONSTRAINT "operational_need_process_id_fkey" FOREIGN KEY ("process_id") REFERENCES "process"("process_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "candidate_action" ADD CONSTRAINT "candidate_action_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employee"("employee_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "candidate_action" ADD CONSTRAINT "candidate_action_process_id_fkey" FOREIGN KEY ("process_id") REFERENCES "process"("process_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "candidate_action" ADD CONSTRAINT "candidate_action_trainer_employee_id_fkey" FOREIGN KEY ("trainer_employee_id") REFERENCES "employee"("employee_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "action_constraint_check" ADD CONSTRAINT "action_constraint_check_candidate_action_id_fkey" FOREIGN KEY ("candidate_action_id") REFERENCES "candidate_action"("candidate_action_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "action_constraint_check" ADD CONSTRAINT "action_constraint_check_constraint_id_fkey" FOREIGN KEY ("constraint_id") REFERENCES "constraint_rule"("constraint_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "monthly_plan" ADD CONSTRAINT "monthly_plan_config_id_fkey" FOREIGN KEY ("config_id") REFERENCES "scoring_configuration"("config_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "monthly_plan_item" ADD CONSTRAINT "monthly_plan_item_monthly_plan_id_fkey" FOREIGN KEY ("monthly_plan_id") REFERENCES "monthly_plan"("monthly_plan_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "monthly_plan_item" ADD CONSTRAINT "monthly_plan_item_candidate_action_id_fkey" FOREIGN KEY ("candidate_action_id") REFERENCES "candidate_action"("candidate_action_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "supervisor_decision" ADD CONSTRAINT "supervisor_decision_candidate_action_id_fkey" FOREIGN KEY ("candidate_action_id") REFERENCES "candidate_action"("candidate_action_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "execution_record" ADD CONSTRAINT "execution_record_decision_id_fkey" FOREIGN KEY ("decision_id") REFERENCES "supervisor_decision"("decision_id") ON DELETE RESTRICT ON UPDATE CASCADE;

