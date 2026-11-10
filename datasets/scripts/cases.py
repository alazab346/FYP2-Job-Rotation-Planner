"""Build the constraint-test fixture rows from the resolved generation state.

Fixture files use integer database keys only. External codes (EMP-001, P01, ...) live in
provenance.csv. Reasons are written with numeric ids for the same reason.
"""
from config import (ACTION_LIMIT_TEST, CV_RELEASE_SOURCE, MENTOR_LEVEL, MIN_BY_CRITICALITY, PREREQ_LEVEL,
                    PROCESSES, THETA)
from common import tf
from scenario import CASES, SELECTION_RULE

CASE_HEADER = [
    "case_id", "case_type", "target_constraint", "group_id", "employee_id", "process_id",
    "planning_month", "action_type", "trainer_employee_id", "initial_current_level",
    "initial_target_level", "certification_status", "restriction_active", "learner_availability",
    "learner_shift", "trainer_shift", "trainer_availability", "constraint_parameters",
    "expected_result", "expected_reason", "policy_dependency", "selection_rule",
]

SCENARIO_HEADER = ["processId", "criticalityRating", "minQualifiedOperators", "coverageState",
                   "scenarioRole", "designedCovBase", "level4Count", "certificationRequired"]

ASSIGNMENT_HEADER = ["employee_id", "planning_period", "assigned_process_id"]
HEADCOUNT_HEADER = ["process_id", "planning_period", "required_headcount"]
ASSIGNMENT_CASE_HEADER = ["case_id", "employee_id", "process_id", "planning_month", "action_type",
                          "staff_before", "required_headcount", "staff_after", "expected_result",
                          "expected_reason"]


def cov_base(st, p):
    """Baseline qualified coverage of process p from the generated state (section 6, rule A)."""
    n = 0
    for w in st.W:
        if st.level[(w, p)] < THETA or (w, p) in st.restricted:
            continue
        if PROCESSES[p]["cert"] and st.cert.get((w, p)) != "certified":
            continue
        n += 1
    return n


def naive_count(st, p):
    return sum(1 for w in st.W if st.level[(w, p)] >= THETA)


def scenario_rows():
    rows = []
    for p, d in sorted(PROCESSES.items()):
        assert MIN_BY_CRITICALITY[d["crit"]] == d["min"]
        l4 = d["level4"] if isinstance(d["level4"], int) else "seeded_min1"
        rows.append([p, d["crit"], d["min"], d["state"], d["role"], d["q"], l4, tf(d["cert"])])
    return rows


def _reasons(ctx):
    r = {
        "X1-P1": ("Learner is certified for process {p}, below the qualified threshold (level {lvl} < {theta}), "
                  "unrestricted and available. Trainer {T} is qualified, certified, available and on the same shift. "
                  "All constraints are met and baseline coverage of process {p} stays at {cov0}."),
        "X1-N1": "Certification status is pending for the learner in process {p}, which requires certification.",
        "X1-N2": ("Rotation into process {p} is blocked because certification status is not_certified. "
                  "The prerequisite is met (level {lvl} >= {prereq}) and the learner is qualified in no process."),
        "X1-C": ("Level {lvl} but certification is pending, so the employee is not a qualified backup in process {p}. "
                 "Baseline coverage is {cov0}; the count of level >= {theta} ignoring eligibility is {naive}."),
        "R-N1": "An active process restriction exists for the learner in process {p}.",
        "R-P1": "Same process, level and action as R-N1 for an unrestricted learner.",
        "R-C": ("Level {lvl} but an active restriction exists, so the employee is not a qualified backup in process {p}. "
                "Baseline coverage is {cov0} (the minimum); the count ignoring eligibility is {naive}."),
        "PR-N1": "Current level {lvl} is below the rotation prerequisite level {prereq}.",
        "PR-P1": "Current level {lvl} meets the rotation prerequisite level {prereq} (same pair as R-P1).",
        "PR-P2": "The prerequisite applies to rotation only; training of the PR-N1 learner is allowed.",
        "AV-N1": "The learner is unavailable in {m}.",
        "AV-P1": "Same learner and action as AV-N1 in a month where the learner is available.",
        "AV-P2": "Partial availability allows training under the provisional rule partial:training_only.",
        "AV-N2": "Partial availability blocks rotation under the provisional rule partial:training_only.",
        "CV-N1": ("Releasing the learner leaves process {src} with {cov_after} available qualified operators "
                  "(before release {cov_before}), below its minimum of {min_src}. The learner is qualified in no "
                  "other at-or-below-minimum process."),
        "CV-P1": ("Every process where the learner is qualified keeps at least its minimum of qualified "
                  "operators after release."),
        "SH-N1": "Trainer {T} is on shift {tshift} and the learner is on shift {lshift}.",
        "SH-P1": "Trainer {T} and the learner are both on shift {tshift}.",
        "MT-N1": "The only level-4 trainer ({T}) is unavailable in {m}.",
        "MT-P1": "The only level-4 trainer ({T}) is available in {m}.",
        "MT-N2": "Process {p} has no level-4 employee, so no qualifying internal trainer exists.",
        "MT-P2": "Rotation does not require a trainer and the prerequisite is met (level {lvl} >= {prereq}).",
        "LM-N1": ("The action limit of {limit} binds: exactly {limit} actions are selected and further "
                  "feasible candidates are not selected."),
        "LM-P1": "The action limit of {limit} does not bind: all feasible candidates remain selectable.",
    }
    return r


def _params(case, p):
    parts = []
    if case["type"] == "selection_limit":
        return f"action_count_limit={ACTION_LIMIT_TEST if case['id'] == 'LM-N1' else 1000}"
    if case["type"] == "coverage_count":
        parts.append(f"qualified_threshold={THETA}")
    if case["action"] == "training":
        parts += [f"mentor_level={MENTOR_LEVEL}", "shift_compatibility=trainer_learner",
                  "availability=partial:training_only"]
    if case["action"] == "rotation":
        parts += [f"prerequisite_level={PREREQ_LEVEL}", f"qualified_threshold={THETA}",
                  "availability=partial:training_only"]
    if p is not None and PROCESSES[p]["cert"]:
        parts.append(f"safety_certification_process={p}")
    return ";".join(parts)


def case_rows(st):
    rows = []
    reasons = _reasons(None)
    for c in CASES:
        row = {k: "" for k in CASE_HEADER}
        row.update(case_id=c["id"], case_type=c["type"], target_constraint=c["target"],
                   group_id=c["group"] or "", planning_month=c["month"], action_type=c["action"],
                   expected_result=c["expected"], policy_dependency=c["dep"])
        ctx = {"theta": THETA, "prereq": PREREQ_LEVEL, "m": c["month"], "limit": ""}
        p = None
        if c["group"] is not None:
            w, p = st.resolved[c["group"]]
            ctx.update(p=p, lvl=st.level[(w, p)], cov0=cov_base(st, p), naive=naive_count(st, p))
            row.update(employee_id=w, process_id=p, initial_current_level=st.level[(w, p)],
                       initial_target_level=st.target[(w, p)],
                       certification_status=(st.cert.get((w, p), "") if PROCESSES[p]["cert"] else "not_required"),
                       restriction_active=tf((w, p) in st.restricted), learner_shift=st.shift[w],
                       selection_rule=SELECTION_RULE[c["group"]])
            ctx["lshift"] = st.shift[w]
            if c["month"]:
                row["learner_availability"] = st.avail[(w, c["month"])]
            if c["trainer_proc"] is not None:
                t = st.trainer[c["trainer_proc"]]
                row.update(trainer_employee_id=t, trainer_shift=st.shift[t],
                           trainer_availability=st.avail[(t, c["month"])])
                ctx.update(T=t, tshift=st.shift[t])
            elif c["id"] == "MT-N2":
                ctx["T"] = ""
            if c["id"] == "CV-N1":
                src = CV_RELEASE_SOURCE
                ctx.update(src=src, cov_before=cov_base(st, src), cov_after=cov_base(st, src) - 1,
                           min_src=PROCESSES[src]["min"])
        else:
            ctx["limit"] = ACTION_LIMIT_TEST if c["id"] == "LM-N1" else 1000
        row["constraint_parameters"] = _params(c, p)
        if c["id"] == "CV-N1":
            row["constraint_parameters"] += f";release_source_process={CV_RELEASE_SOURCE}"
        row["expected_reason"] = reasons[c["id"]].format(**ctx)
        rows.append([row[k] for k in CASE_HEADER])
    return rows


def assignment_rows(st):
    return [[w, "2027-01", st.assigned[w]] for w in st.W]


def headcount_rows(st):
    return [[p, "2027-01", n] for p, n in sorted(st.headcount.items())]


def assignment_case_rows(st):
    e, _ = st.resolved["CVN"]
    f, _ = st.resolved["CVP"]
    staff = st.log["staff"]
    out = []
    for cid, w, ok in (("ST-N1", e, False), ("ST-P1", f, True)):
        p = st.assigned[w]
        required = st.headcount[p]
        after = staff[p] - 1
        reason = (f"Releasing employee {w} leaves {after} assigned to process {p}, "
                  f"{'meeting' if ok else 'below'} the required headcount of {required}.")
        out.append([cid, w, p, "2027-01", "rotation", staff[p], required, after,
                    "PASS" if ok else "FAIL", reason])
    return out
