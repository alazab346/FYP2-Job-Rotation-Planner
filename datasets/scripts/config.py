"""Constants for the Stage 3 synthetic dataset pipeline.

Every value comes from docs/dataset-mapping.md (the specification) or from the
Stage 3 task. All values describe a synthetic pilot, not HICOM Engineering.
"""
from fractions import Fraction

SEED = 20261110

PRIMARY_INSTANCE = ("wee-mag", "57")
TEST_INSTANCE = ("tonge", "11")
K_PRIMARY = 10
K_TEST = 8

TAU = Fraction(3, 4)  # development-candidate indicator threshold (D-10)
THETA = 3  # qualified-backup level, configurable (CONSTRAINT_RULE qualified_threshold)
PREREQ_LEVEL = 2
MENTOR_LEVEL = 4
ACTION_LIMIT_TEST = 3

# Process whose qualified employee is released in test case CV-N1 and assigned in the staffing
# fixture. Must be an at-minimum process. Option B (approved): P03, because no P04 member met the
# documented conditions on wee-mag/57 (decisions O-08).
CV_RELEASE_SOURCE = 3

MONTHS = ["2027-01", "2027-02", "2027-03", "2027-04", "2027-05", "2027-06"]
CLEAN_MONTH = MONTHS[0]
BASELINE_DATE = "2026-12-31"

N_EMPLOYEES = 19
N_PROCESSES = 10
N_TASKS = 75

DEPARTMENT_NAME = "Pilot Assembly Area (synthetic)"

ALWABP_ZIP = "ALWABP-main.zip"
ONET_OCCUPATIONS = "occupation_data.csv"
ONET_TASKS = "task_statements.csv"

# processId -> scenario row (mapping section 7.3 and section 8)
PROCESSES = {
    1: dict(name="Material preparation and kitting", crit=2, min=2, state="above", role="", q=3,
            level4="seeded", cert=False, soc="53-7062.00", task="10779"),
    2: dict(name="Cutting and pressing", crit=4, min=3, state="below", role="B2", q=2,
            level4=1, cert=False, soc="51-4031.00", task="10113"),
    3: dict(name="Machining", crit=3, min=3, state="at", role="A1", q=3,
            level4="seeded", cert=False, soc="51-4041.00", task="3117"),
    4: dict(name="Fitting and sub-assembly", crit=3, min=3, state="at", role="A2", q=3,
            level4="seeded", cert=False, soc="51-2041.00", task="10050"),
    5: dict(name="Welding and joining", crit=5, min=4, state="above", role="", q=5,
            level4="seeded", cert=True, soc="51-4121.00", task="23582"),
    6: dict(name="Electrical and electronic assembly", crit=4, min=3, state="below", role="B1", q=2,
            level4=1, cert=False, soc="51-2022.00", task="10021"),
    7: dict(name="Mechanical assembly", crit=3, min=3, state="below", role="B3", q=1,
            level4=0, cert=False, soc="51-2031.00", task="13968"),
    8: dict(name="Final team assembly", crit=3, min=3, state="above", role="", q=5,
            level4="seeded", cert=False, soc="51-2092.00", task="20157"),
    9: dict(name="Inspection and testing", crit=5, min=4, state="above", role="", q=5,
            level4="seeded", cert=True, soc="51-9061.00", task="20304"),
    10: dict(name="Packaging", crit=1, min=2, state="above", role="", q=4,
             level4="seeded", cert=False, soc="51-9111.00", task="3126"),
}

BELOW = sorted(p for p, d in PROCESSES.items() if d["state"] == "below")
AT = sorted(p for p, d in PROCESSES.items() if d["state"] == "at")
ABOVE = sorted(p for p, d in PROCESSES.items() if d["state"] == "above")
CERT_PROCESSES = sorted(p for p, d in PROCESSES.items() if d["cert"])

# criticality -> minimum qualified operators (placeholder table, U-04)
MIN_BY_CRITICALITY = {1: 2, 2: 2, 3: 3, 4: 3, 5: 4}

ROLES = [(1, "Administrator"), (2, "Supervisor"), (3, "Employee")]
TEST_USERS = [
    (1, 1, "test-administrator", "", "active"),
    (2, 2, "test-supervisor", "", "active"),
]
SUPERVISOR_USER_ID = 2

# constraintType, description, parameterValue, isActive (mapping section 9.5)
CONSTRAINT_RULES = [
    ("qualified_threshold", "Level at or above which an employee counts as a qualified backup", "3", "true"),
    ("safety_certification", "Process requires certification (parameter = processId)", "5", "true"),
    ("safety_certification", "Process requires certification (parameter = processId)", "9", "true"),
    ("process_restriction", "Active operational restriction blocks training and rotation", "", "true"),
    ("prerequisite_level", "Minimum current level for rotation into a process", "2", "true"),
    ("availability", "Partial availability allows training only", "partial:training_only", "true"),
    ("minimum_coverage", "Rotation must not leave another process below its minimum qualified operators", "", "true"),
    ("shift_compatibility", "Trainer and learner must be on the same shift", "", "true"),
    ("mentor_level", "Minimum level of an internal trainer", "4", "true"),
    ("action_count_limit", "Monthly action limit (test value)", "3", "true"),
    ("mentor_capacity", "Maximum learners per trainer per planning month (provisional; pending HICOM confirmation)", "2", "true"),
]

ELIG_CERT = "certification"
ELIG_RESTR = "process_restriction"
CERT_STATUSES = ("certified", "pending", "not_certified")
RESTR_STATUS = "active"
