"""Validation V1-V10 (docs/dataset-mapping.md section 11) plus a source-replication check.

Checks read the exported CSV files only. Fixture validation proves that test inputs are built
correctly; it does not execute or prove the TypeScript planning engine.
"""
import csv
import json
import shutil
import subprocess
import sys
import zipfile
from pathlib import Path

import pandas as pd

from common import sha256_file, write_csv
from constraint_eval import Model

HERE = Path(__file__).resolve().parent

SEED_NAMES = ["role", "app_user", "department", "employee", "process", "workstation", "competency",
              "competency_assessment", "employee_process_eligibility", "employee_availability",
              "operational_need", "constraint_rule", "provenance"]
FIXTURE_NAMES = ["constraint_cases", "scenario_table", "assignment_fixture", "assignment_headcount",
                 "assignment_cases", "tonge11_structure"]

ERD_COLUMNS = {
    "role": ["roleId", "roleName"],
    "app_user": ["userId", "roleId", "loginIdentifier", "passwordHash", "accountStatus"],
    "department": ["departmentId", "name"],
    "employee": ["employeeId", "userId", "departmentId", "name"],
    "process": ["processId", "departmentId", "name", "minQualifiedOperators", "criticalityRating"],
    "workstation": ["workstationId", "processId", "name"],
    "competency": ["competencyId", "employeeId", "processId", "currentLevel", "targetLevel"],
    "competency_assessment": ["assessmentId", "competencyId", "assessedByUserId", "executionRecordId",
                              "assessedLevel", "assessedDate"],
    "employee_process_eligibility": ["eligibilityId", "employeeId", "processId", "eligibilityType", "status"],
    "employee_availability": ["availabilityId", "employeeId", "planningPeriod", "shiftIdentifier",
                              "availabilityStatus"],
    "operational_need": ["operationalNeedId", "processId", "needLevel", "planningPeriod"],
    "constraint_rule": ["constraintId", "constraintType", "description", "parameterValue", "isActive"],
}
PK = {"role": "roleId", "app_user": "userId", "department": "departmentId", "employee": "employeeId",
      "process": "processId", "workstation": "workstationId", "competency": "competencyId",
      "competency_assessment": "assessmentId", "employee_process_eligibility": "eligibilityId",
      "employee_availability": "availabilityId", "operational_need": "operationalNeedId",
      "constraint_rule": "constraintId"}
COUNTS = {"role": 3, "app_user": 2, "department": 1, "employee": 19, "process": 10, "workstation": 10,
          "competency": 190, "competency_assessment": 190, "employee_process_eligibility": 44,
          "employee_availability": 114, "operational_need": 60, "constraint_rule": 10}

# Approved coverage scenario (Stage 3 task, section 5).
EXPECTED_STATE = {2: "below", 6: "below", 7: "below", 3: "at", 4: "at",
                  1: "above", 5: "above", 8: "above", 9: "above", 10: "above"}
CASE_IDS = ["X1-P1", "X1-N1", "X1-N2", "X1-C", "R-N1", "R-P1", "R-C", "PR-N1", "PR-P1", "PR-P2", "AV-N1",
            "AV-P1", "AV-P2", "AV-N2", "CV-N1", "CV-P1", "SH-N1", "SH-P1", "MT-N1", "MT-P1", "MT-N2",
            "MT-P2", "LM-N1", "LM-P1"]
CLEAN_MONTH = "2027-01"
MONTHS = ["2027-01", "2027-02", "2027-03", "2027-04", "2027-05", "2027-06"]


class Result:
    def __init__(self, vid, name):
        self.id, self.name, self.status, self.lines = vid, name, "PASS", []

    def check(self, cond, msg):
        if not cond:
            self.status = "FAIL"
            self.lines.append("FAIL: " + msg)
        return cond

    def note(self, msg):
        self.lines.append(msg)

    def as_dict(self):
        return {"id": self.id, "name": self.name, "status": self.status, "details": self.lines}


def load_tables(root):
    root = Path(root)
    t = {}
    for n in SEED_NAMES:
        t[n] = pd.read_csv(root / "seed" / f"{n}.csv", dtype=str, keep_default_na=False)
    for n in FIXTURE_NAMES:
        t[n] = pd.read_csv(root / "fixtures" / f"{n}.csv", dtype=str, keep_default_na=False)
    return t


def _is_int_col(s):
    return bool(len(s)) and all(v.isdigit() for v in s)


def v1(t):
    r = Result("V1", "Key integrity, ERD fields and exact record counts")
    for name, cols in ERD_COLUMNS.items():
        r.check(list(t[name].columns) == cols, f"{name}: columns are not exactly the ERD fields")
        r.check(len(t[name]) == COUNTS[name], f"{name}: {len(t[name])} rows, expected {COUNTS[name]}")
        pk = t[name][PK[name]]
        r.check(_is_int_col(pk) and pk.is_unique, f"{name}: primary key {PK[name]} not unique integers")

    def fk(child, col, parent, pcol):
        missing = set(t[child][col]) - set(t[parent][pcol])
        r.check(not missing, f"{child}.{col} -> {parent}.{pcol}: unknown keys {sorted(missing)[:5]}")

    fk("app_user", "roleId", "role", "roleId")
    fk("employee", "departmentId", "department", "departmentId")
    fk("process", "departmentId", "department", "departmentId")
    fk("workstation", "processId", "process", "processId")
    fk("competency", "employeeId", "employee", "employeeId")
    fk("competency", "processId", "process", "processId")
    fk("competency_assessment", "competencyId", "competency", "competencyId")
    fk("competency_assessment", "assessedByUserId", "app_user", "userId")
    fk("employee_process_eligibility", "employeeId", "employee", "employeeId")
    fk("employee_process_eligibility", "processId", "process", "processId")
    fk("employee_availability", "employeeId", "employee", "employeeId")
    fk("operational_need", "processId", "process", "processId")

    comp = t["competency"]
    pairs = set(zip(comp["employeeId"], comp["processId"]))
    r.check(len(pairs) == len(comp) == 190, "competency: UNIQUE(employeeId, processId) violated or not 190 pairs")
    r.check(all(int(c) == (int(e) - 1) * 10 + int(p) for c, e, p in zip(comp["competencyId"], comp["employeeId"], comp["processId"])),
            "competency: competencyId != (employeeId - 1) * 10 + processId")
    ass = t["competency_assessment"]
    r.check(all(a == c for a, c in zip(ass["assessmentId"], ass["competencyId"])), "assessmentId != competencyId")
    lv = dict(zip(comp["competencyId"], comp["currentLevel"]))
    r.check(all(lv[c] == lvl for c, lvl in zip(ass["competencyId"], ass["assessedLevel"])),
            "baseline assessedLevel != currentLevel")
    r.check(set(ass["assessedByUserId"]) == {"2"} and set(ass["executionRecordId"]) == {""},
            "assessments must be by user 2 with executionRecordId empty")
    sup_role = t["role"].loc[t["role"]["roleName"] == "Supervisor", "roleId"].iloc[0]
    r.check(t["app_user"].set_index("userId").loc["2", "roleId"] == sup_role, "assessor user 2 is not a Supervisor")
    r.check(set(ass["assessedDate"]) == {"2026-12-31"}, "assessedDate is not the baseline date")
    av = t["employee_availability"]
    mi = {m: i for i, m in enumerate(MONTHS)}
    r.check(all(int(a) == mi[m] * 19 + int(e) for a, e, m in zip(av["availabilityId"], av["employeeId"], av["planningPeriod"])),
            "availabilityId != month_index * 19 + employeeId")
    r.check(len(set(zip(av["employeeId"], av["planningPeriod"]))) == 114, "availability: duplicate employee-month rows")
    r.check(set(av["shiftIdentifier"]) <= {"A", "B"} and set(av["availabilityStatus"]) <= {"available", "partial", "unavailable"},
            "availability vocabulary")
    shifts = av.groupby("employeeId")["shiftIdentifier"].nunique()
    r.check((shifts == 1).all(), "an employee changes shift between months")
    r.note(f"shift split A/B: {(av[av.planningPeriod == CLEAN_MONTH].shiftIdentifier == 'A').sum()}/"
           f"{(av[av.planningPeriod == CLEAN_MONTH].shiftIdentifier == 'B').sum()} (seeded target 10/9; overrides are logged)")
    need = t["operational_need"]
    r.check(all(int(k) == mi[m] * 10 + int(p) for k, p, m in zip(need["operationalNeedId"], need["processId"], need["planningPeriod"])),
            "operationalNeedId != month_index * 10 + processId")
    r.check(all(v in "12345" for v in need["needLevel"]), "needLevel outside 1-5")
    r.check(len(set(zip(need["processId"], need["planningPeriod"]))) == 60, "need: duplicate process-month rows")
    emp = t["employee"]
    r.check(list(emp["name"]) == [f"Operator {i:02d}" for i in range(1, 20)], "employee names are not Operator 01..19")
    r.check(set(emp["userId"]) == {""}, "employee.userId must be empty")
    r.check(list(t["workstation"]["name"]) == [f"WS-P{i:02d}" for i in range(1, 11)], "workstation names")
    r.check(set(t["app_user"]["passwordHash"]) == {""}, "passwordHash must be empty (no credentials in CSV)")
    el = t["employee_process_eligibility"]
    r.check(set(el["eligibilityType"]) <= {"certification", "process_restriction"}, "eligibility types")
    r.check((el.eligibilityType == "certification").sum() == 38 and (el.eligibilityType == "process_restriction").sum() == 6,
            "expected 38 certification rows and 6 restriction rows")
    return r


def v2(t, M):
    r = Result("V2", "Competency level invariants")
    bad = [(k, M.cur[k], M.tgt[k]) for k in M.cur if not (0 <= M.cur[k] <= M.tgt[k] <= 4)]
    r.check(not bad, f"levels outside 0 <= current <= target <= 4: {bad[:5]}")
    zero = [k for k in M.cur if M.cur[k] == 0 and M.tgt[k] != 0]
    r.check(not zero, f"current 0 with positive target (forbidden by D-12): {zero[:5]}")
    for e in M.employees:
        r.check(max(M.cur[(e, p)] for p in M.processes) >= 1, f"employee {e} has no pair at level >= 1")
    prov = t["provenance"]
    comp = prov[prov.entity == "competency"]
    for _, row in comp.iterrows():
        if "scope:home" in row["scenario_tag"] or "scope:in" in row["scenario_tag"]:
            key = int(row["db_key"])
            e, p = (key - 1) // 10 + 1, (key - 1) % 10 + 1
            if "restricted" in row["scenario_tag"]:
                continue
            r.check(M.cur[(e, p)] >= 1, f"in-scope pair ({e},{p}) has current 0")
    gaps = sorted({M.tgt[k] - M.cur[k] for k in M.cur})
    r.check(max(gaps) <= 2, f"gap larger than 2 present: {gaps}")
    r.note(f"gap sizes present: {gaps}; pairs with gap > 0: {sum(1 for k in M.cur if M.tgt[k] > M.cur[k])}")
    r.note("levels are stored values; skill gaps and coverage deficits are not stored in any file")
    return r


def v3(t, M):
    r = Result("V3", "Baseline coverage scenario (3 below / 2 at / 5 above) after restrictions and certification")
    scen = t["scenario_table"].set_index("processId")
    proc = t["process"].set_index("processId")
    states = {}
    for p in M.processes:
        cov, mn = M.cov_base(p), M.min_ops[p]
        state = "below" if cov < mn else ("at" if cov == mn else "above")
        states[p] = state
        r.check(state == EXPECTED_STATE[p], f"process {p}: state {state}, approved {EXPECTED_STATE[p]}")
        r.check(cov == int(scen.loc[str(p), "designedCovBase"]), f"process {p}: CovBase {cov} != scenario table")
        r.check(int(proc.loc[str(p), "minQualifiedOperators"]) == int(scen.loc[str(p), "minQualifiedOperators"]),
                f"process {p}: minimum differs between process.csv and scenario table")
        r.check(cov >= 1, f"process {p}: no qualified operator")
        diff = abs(cov - mn)
        if state == "below":
            r.check(diff in (1, 2), f"process {p}: below by {diff}")
        if state == "above":
            r.check(diff in (1, 2), f"process {p}: above by {diff}")
        l4 = sum(1 for e in M.employees if M.cur[(e, p)] == 4 and M.base_qualified(e, p))
        if p in (2, 6):
            r.check(l4 == 1, f"process {p}: expected exactly one level-4 employee, found {l4}")
        elif p == 7:
            r.check(l4 == 0 and not any(M.cur[(e, p)] == 4 for e in M.employees), "process 7 must have no level-4 employee")
        else:
            r.check(l4 >= 1, f"process {p}: expected at least one level-4 employee")
    n = {s: sum(1 for v in states.values() if v == s) for s in ("below", "at", "above")}
    r.check(n == {"below": 3, "at": 2, "above": 5}, f"state counts {n}")
    r.note("CovBase per process (P01..P10): " + str([M.cov_base(p) for p in M.processes]))
    r.note("minimum per process: " + str([M.min_ops[p] for p in M.processes]))
    r.note(f"counts: {n}")
    return r


def v4(M):
    r = Result("V4", "Restricted and uncertified employees are excluded from qualified coverage")
    expected = {3: 1, 9: 1}
    diffs = {}
    for p in M.processes:
        d = M.naive_count(p) - M.cov_base(p)
        diffs[p] = d
        r.check(d == expected.get(p, 0), f"process {p}: naive count - CovBase = {d}, expected {expected.get(p, 0)}")
    r.note("naive (level >= 3, ignoring eligibility) minus CovBase: " + str([diffs[p] for p in M.processes]))
    return r


def v5(t, M):
    r = Result("V5", "Competency, candidacy, restriction and certification stay separate")
    el = t["employee_process_eligibility"]
    restr = el[el.eligibilityType == "process_restriction"]
    r.check(len(restr) == 6, "restriction rows != 6")
    levels = sorted(M.cur[(int(e), int(p))] for e, p in zip(restr.employeeId, restr.processId))
    r.check(levels == [1, 1, 2, 2, 2, 3], f"restricted pairs keep designed levels (not capped): {levels}")
    prov = t["provenance"]
    pc = prov[prov.entity == "competency"].set_index("db_key")
    noncand = {((int(k) - 1) // 10 + 1, (int(k) - 1) % 10 + 1) for k in pc.index if pc.loc[k, "e1_candidate"] == "false"}
    restricted_pairs = {(int(e), int(p)) for e, p in zip(restr.employeeId, restr.processId)}
    r.check(not (noncand & restricted_pairs), "a restriction row sits on a non-candidate pair (looks derived from E1)")
    cert = el[el.eligibilityType == "certification"]
    for p in sorted(M.cert_required):
        rows = cert[cert.processId == str(p)]
        r.check(len(rows) == 19, f"process {p}: certification rows for {len(rows)} employees, expected 19")
        n_noncand = sum(1 for e in M.employees if pc.loc[str((e - 1) * 10 + p), "e1_candidate"] == "false")
        r.note(f"process {p}: certification rows cover all 19 employees including {n_noncand} non-candidates")
        for e in M.employees:
            if M.cur[(e, p)] >= M.theta and (e, p) not in M.restr:
                st = M.cert[(e, p)]
                r.check(st == "certified" or (st == "pending" and p == 9),
                        f"process {p}: employee {e} at level >= 3 has certification {st}")
    r.check(set(cert.status) <= {"certified", "pending", "not_certified"}, "certification status vocabulary")
    r.note("restriction does not change any level; candidacy (E1) is not stored in the database")
    return r


def hash_tree(root):
    root = Path(root)
    out = {}
    for sub in ("seed", "fixtures"):
        for p in sorted((root / sub).glob("*")):
            if p.is_file() and p.name != ".gitkeep":
                out[f"{sub}/{p.name}"] = sha256_file(p)
    log = root / "processed" / "generation_log.json"
    if log.exists():
        out["processed/generation_log.json"] = sha256_file(log)
    return out


def v6(raw_dir, out_root, skip):
    r = Result("V6", "Determinism: two independent runs give byte-identical outputs")
    if skip:
        r.status = "NOT RUN"
        r.note("skipped by --skip-determinism")
        return r
    base = Path(out_root) / "processed" / "determinism"
    shutil.rmtree(base, ignore_errors=True)
    runs = []
    for tag in ("run_a", "run_b"):
        d = base / tag
        proc = subprocess.run([sys.executable, "-I", str(HERE / "run_pipeline.py"), "--generate-only",
                               "--raw-dir", str(raw_dir), "--out-root", str(d)],
                              capture_output=True, text=True)
        if proc.returncode != 0:
            r.check(False, f"{tag} failed: {proc.stdout.strip()} {proc.stderr.strip()}")
            shutil.rmtree(base, ignore_errors=True)
            return r
        runs.append(hash_tree(d))
    live = hash_tree(out_root)
    r.check(runs[0] == runs[1], "run A and run B differ: " + str(sorted(k for k in runs[0] if runs[0].get(k) != runs[1].get(k))))
    r.check(runs[0] == live, "the delivered files differ from a fresh run: " + str(sorted(k for k in runs[0] if runs[0].get(k) != live.get(k))))
    r.note(f"files compared: {len(runs[0])}")
    r.note("SHA-256 digests: " + json.dumps(runs[0], sort_keys=True))
    shutil.rmtree(base, ignore_errors=True)
    return r


def v7(t, M):
    r = Result("V7", "Constraint-test fixtures: resolved IDs, preconditions and isolation (24 cases)")
    cases = t["constraint_cases"].to_dict("records")
    r.check([c["case_id"] for c in cases] == CASE_IDS, "case list differs from the 24 documented cases")
    prov = t["provenance"]
    pc = prov[prov.entity == "competency"].set_index("db_key")
    r.check(all(M.avail[(e, CLEAN_MONTH)] == "available" for e in M.employees), f"{CLEAN_MONTH} is not a clean month")
    by_group, results = {}, {}
    for c in cases:
        if c["case_type"] == "selection_limit":
            limit = c["constraint_parameters"].split("=")[1]
            r.check(c["employee_id"] == "" and limit == ("3" if c["case_id"] == "LM-N1" else "1000"), f"{c['case_id']}: limit parameters")
            r.check(c["expected_result"] == ("FAIL" if c["case_id"] == "LM-N1" else "PASS"), f"{c['case_id']}: expected result")
            continue
        for k in ("employee_id", "process_id", "expected_result", "expected_reason", "constraint_parameters"):
            r.check(c[k] != "", f"{c['case_id']}: {k} is empty")
        e, p = int(c["employee_id"]), int(c["process_id"])
        by_group.setdefault(c["group_id"], []).append(c)
        r.check(M.cur[(e, p)] == int(c["initial_current_level"]) and M.tgt[(e, p)] == int(c["initial_target_level"]),
                f"{c['case_id']}: initial levels differ from competency.csv")
        r.check(((e, p) in M.restr) == (c["restriction_active"] == "true"), f"{c['case_id']}: restriction flag differs from eligibility.csv")
        if c["case_type"] == "coverage_count":
            r.check(not M.base_qualified(e, p), f"{c['case_id']}: employee counts as qualified, expected not counted")
            r.check(M.cur[(e, p)] >= M.theta, f"{c['case_id']}: designed level-3 pair has level {M.cur[(e, p)]}")
            continue
        res = M.evaluate(c)
        failing = {k for k, v in res.items() if v == "FAIL"}
        overall = "FAIL" if failing else "PASS"
        results[c["case_id"]] = (overall, sorted(failing))
        r.check(overall == c["expected_result"], f"{c['case_id']}: evaluated {overall} ({sorted(failing)}), expected {c['expected_result']}")
        if c["expected_result"] == "FAIL":
            r.check(failing == {c["target_constraint"]}, f"{c['case_id']}: isolation broken, failing constraints {sorted(failing)}, target {c['target_constraint']}")
        else:
            r.check(not failing, f"{c['case_id']}: positive control fails {sorted(failing)}")
        if c["trainer_employee_id"] != "":
            tr = int(c["trainer_employee_id"])
            lowest = min((x for x in M.employees if M.cur[(x, p)] == 4 and (x, p) not in M.restr
                          and (p not in M.cert_required or M.cert.get((x, p)) == "certified")), default=None)
            r.check(tr == lowest, f"{c['case_id']}: trainer {tr} is not the lowest-id qualified level-4 employee ({lowest})")
        elif c["action_type"] == "training":
            r.check(not any(M.cur[(x, p)] == 4 for x in M.employees), f"{c['case_id']}: no trainer recorded but process {p} has a level-4 employee")
        key = str((e - 1) * 10 + p)
        r.check(pc.loc[key, "e1_candidate"] == "true" and "quota" not in pc.loc[key, "scenario_tag"],
                f"{c['case_id']}: learner pair must be a development-candidate pair below the quota")
        bq = {q for q in M.processes if M.base_qualified(e, q)}
        above = {q for q in M.processes if M.cov_base(q) >= M.min_ops[q] + 1}
        if c["case_id"] == "CV-N1":
            params = dict(kv.split("=") for kv in c["constraint_parameters"].split(";") if "=" in kv)
            src = int(params.get("release_source_process", "0"))
            r.check(src in M.processes, "CV-N1: release_source_process missing from constraint_parameters")
            if src in M.processes:
                r.check(M.cov_base(src) == M.min_ops[src], f"CV-N1: source process {src} is not exactly at minimum")
                r.check(M.cur[(e, src)] == 3 and src in bq, f"CV-N1: employee must be level 3 and qualified in process {src}")
                r.check((bq - {src}) <= above, f"CV-N1: employee is also qualified in at-or-below-minimum processes {sorted(bq - {src} - above)} (documented condition)")
                before = M.cov_month(src, c["planning_month"])
                after = M.cov_month(src, c["planning_month"], exclude=e)
                r.check(after == before - 1 and after < M.min_ops[src], f"CV-N1: release must break process {src} (coverage {before} to {after}, minimum {M.min_ops[src]})")
                broken = [q for q in M.processes if q != p and M.base_qualified(e, q)
                          and M.cov_month(q, c["planning_month"], exclude=e) < M.min_ops[q]]
                r.check(broken == [src], f"CV-N1: release must break only process {src}, breaks {broken}")
                r.note(f"CV-N1 evidence: employee {e}, source process {src}, destination process {p}; coverage of process {src} "
                       f"{before} -> {after} (minimum {M.min_ops[src]}); qualified elsewhere only in {sorted(bq - {src})}, all above minimum")
        elif c["case_id"] == "CV-P1":
            r.check(bq and bq <= above, f"CV-P1: employee must be qualified only in above-minimum processes, found {sorted(bq)}")
        elif c["case_id"] in ("X1-N2", "AV-P2", "AV-N2"):
            r.check(not bq, f"{c['case_id']}: employee must be qualified nowhere, found {sorted(bq)}")
        elif c["action_type"] == "rotation" and c["group_id"] in ("RN1", "RP1", "PRN", "MTB"):
            r.check(bq <= above, f"{c['case_id']}: rotation learner qualified in at-or-below-minimum processes {sorted(bq - above)}")
    months_by_group = {g: {c["planning_month"] for c in cs if c["planning_month"]} for g, cs in by_group.items()}
    owner = {g: (cs[0]["employee_id"], cs[0]["process_id"]) for g, cs in by_group.items()}
    for g, cs in by_group.items():
        r.check(len({(c["employee_id"], c["process_id"]) for c in cs}) == 1, f"group {g}: cases do not share one employee and process")
    gs = sorted(owner)
    for i, a in enumerate(gs):
        for b in gs[i + 1:]:
            if months_by_group[a] & months_by_group[b] and owner[a][0] == owner[b][0]:
                r.check(False, f"groups {a} and {b} use employee {owner[a][0]} in the same month")
    r.note(f"cases checked: {len(cases)} (22 evaluated on data, 2 selection-limit cases are parameters only)")
    r.note("results: " + "; ".join(f"{k}={v[0]}" for k, v in sorted(results.items())))
    r.note("the selection-limit cases (LM-N1, LM-P1) need the planning engine and are pending")
    return r


def v8(t, M, out_root):
    r = Result("V8", "Report: baseline vs monthly available qualified coverage")
    rows = []
    for p in M.processes:
        for m in M.months:
            strict = M.cov_month(p, m)
            incl = M.cov_month(p, m, include_partial=True)
            rows.append([p, m, M.min_ops[p], M.cov_base(p), strict, incl,
                         "true" if strict < M.min_ops[p] else "false"])
    write_csv(Path(out_root) / "processed" / "coverage_monthly.csv",
              ["processId", "planningPeriod", "minQualifiedOperators", "covBase", "covMonthAvailableOnly",
               "covMonthInclPartial", "belowMinimumAvailableOnly"], rows)
    below = sum(1 for x in rows if x[-1] == "true")
    r.status = "REPORT"
    r.note(f"{len(rows)} process-months written to processed/coverage_monthly.csv")
    r.note(f"process-months with available-only coverage below minimum: {below} of {len(rows)} (baseline: 3 processes)")
    r.note("which measure drives backup-risk scoring is open (U-08); neither is applied to the baseline quotas")
    return r


def _sensitive_strings(raw_dir):
    from config import PROCESSES
    raw_dir = Path(raw_dir)
    referenced = {d["soc"] for d in PROCESSES.values()}
    lines, statements, titles = [], [], []
    with zipfile.ZipFile(raw_dir / "ALWABP-main.zip") as zf:
        for fam, num in (("wee-mag", "57"), ("tonge", "11")):
            text = zf.read(f"ALWABP-main/instances/{fam}/{num}").decode("utf-8")
            for ln in text.strip().splitlines()[1:]:
                toks = ln.split()
                if len(toks) >= 6:
                    lines += [" ".join(toks), ",".join(toks), ";".join(toks)]
    with open(raw_dir / "task_statements.csv", encoding="utf-8-sig", newline="") as fh:
        for row in csv.DictReader(fh):
            statements.append(row["Task"])
    with open(raw_dir / "occupation_data.csv", encoding="utf-8-sig", newline="") as fh:
        for row in csv.DictReader(fh):
            statements.append(row["Description"])
            if row["O*NET-SOC Code"] in referenced:
                titles.append(row["Title"])
    return lines, statements, titles


def v9(t, raw_dir, out_root):
    r = Result("V9", "Provenance uniqueness and no source-sensitive content in outputs")
    prov = t["provenance"]
    r.check(list(prov.columns) == ["entity", "db_key", "external_code", "data_origin", "source_instance", "worker_index",
                                   "task_range", "onet_soc", "onet_task_id", "e1_candidate", "speed_rank",
                                   "home_process", "rule_id", "scenario_tag", "fixture_case", "seed"], "provenance columns")
    keys = list(zip(prov.entity, prov.db_key))
    r.check(len(keys) == len(set(keys)), "provenance (entity, db_key) is not unique")
    r.check(prov.external_code.is_unique, "provenance external_code is not unique")
    r.check(set(prov.data_origin) == {"synthetic"}, "data_origin must be 'synthetic' on every row")
    r.check(set(prov.seed) == {"20261110"}, "seed column must be 20261110")
    for name in ERD_COLUMNS:
        ids = set(t[name][PK[name]])
        covered = set(prov.loc[prov.entity == name, "db_key"])
        r.check(ids == covered, f"provenance does not cover exactly the {name} rows (missing {sorted(ids - covered)[:3]}, extra {sorted(covered - ids)[:3]})")
    for ent, n in (("constraint_case", 24), ("scenario_table", 10), ("assignment_fixture", 19),
                   ("assignment_headcount", 2), ("assignment_case", 2), ("fixture_tonge11_pair", 80)):
        r.check((prov.entity == ent).sum() == n, f"provenance rows for {ent}: {(prov.entity == ent).sum()}, expected {n}")
    r.note(f"provenance rows: {len(prov)}")
    root = Path(out_root)
    texts = []
    for sub in ("seed", "fixtures"):
        for p in sorted((root / sub).glob("*.csv")):
            texts.append(p.read_text(encoding="utf-8"))
            header = p.read_text(encoding="utf-8").splitlines()[0].lower()
            r.check(not any(w in header for w in ("time", "duration", "taskstatement")),
                    f"{p.name}: header suggests source data columns")
    log = root / "processed" / "generation_log.json"
    if log.exists():
        texts.append(log.read_text(encoding="utf-8"))
    blob = "\n".join(texts).lower()
    lines, statements, titles = _sensitive_strings(raw_dir)
    leaked = [s for s in lines if s.lower() in blob]
    r.check(not leaked, f"ALWABP processing-time rows found in outputs: {len(leaked)}")
    leaked_text = [s for s in statements if len(s) > 25 and s.lower() in blob]
    r.check(not leaked_text, f"O*NET task or occupation text found in outputs: {len(leaked_text)}")
    leaked_titles = [s for s in titles if s.lower() in blob]
    r.check(not leaked_titles, f"O*NET occupation titles found in outputs: {leaked_titles}")
    used = set(prov.loc[prov.entity == "process", "onet_soc"])
    r.check(len(used) == 10, "ten distinct O*NET codes expected")
    r.check("@" not in blob, "an '@' (possible e-mail) appears in outputs")
    r.note(f"scanned {len(texts)} output files against {len(lines) // 3} ALWABP rows and {len(statements)} O*NET texts")
    r.note("no processing times, O*NET text, HR data, company data, personal data or credentials are written")
    return r


def v10(t):
    r = Result("V10", "Assignment fixture (staffing reading of the minimum-staffing constraint)")
    asg = t["assignment_fixture"]
    r.check(len(asg) == 19 and set(asg.planning_period) == {"2027-01"} and sorted(map(int, asg.employee_id)) == list(range(1, 20)),
            "assignment_fixture: one row per employee for 2027-01")
    cases = {c["case_id"]: c for c in t["constraint_cases"].to_dict("records")}
    e, f = int(cases["CV-N1"]["employee_id"]), int(cases["CV-P1"]["employee_id"])
    asg_map = {int(a): int(b) for a, b in zip(asg.employee_id, asg.assigned_process_id)}
    params = dict(kv.split("=") for kv in cases["CV-N1"]["constraint_parameters"].split(";") if "=" in kv)
    src = int(params.get("release_source_process", "0"))
    r.check(asg_map[e] == src, f"CV-N1 employee {e} must be assigned to its release source process {src}")
    staff = {p: sum(1 for v in asg_map.values() if v == p) for p in range(1, 11)}
    hc = {int(a): int(b) for a, b in zip(t["assignment_headcount"].process_id, t["assignment_headcount"].required_headcount)}
    r.check(len(hc) == 2, "assignment_headcount must have exactly two rows")
    r.check(hc.get(src) == staff[src], f"process {src} required headcount must equal current staff (no slack)")
    fp = asg_map[f]
    r.check(fp != src and hc.get(fp) == staff[fp] - 1, f"CV-P1 employee {f}: process {fp} must have exactly one slack")
    for cid, w, ok in (("ST-N1", e, False), ("ST-P1", f, True)):
        row = t["assignment_cases"].set_index("case_id").loc[cid]
        p = asg_map[w]
        after = staff[p] - 1
        r.check(int(row["staff_before"]) == staff[p] and int(row["staff_after"]) == after and int(row["required_headcount"]) == hc[p],
                f"{cid}: staff figures differ from the fixture")
        r.check((after >= hc[p]) == ok and row["expected_result"] == ("PASS" if ok else "FAIL"), f"{cid}: expected result does not follow from the headcounts")
    r.note("test input only: the ERD has no assignment or headcount field (D-22); not an operational feature")
    return r


def r1(raw_dir, t):
    """Source replication: the documented design numbers reproduce from the raw files."""
    from alwabp import load_instance
    from grouping import compute_metrics
    r = Result("R1", "Source replication of documented design numbers (grouping, candidacy, ranking)")
    zp = Path(raw_dir) / "ALWABP-main.zip"
    m = compute_metrics(load_instance(zp, "wee-mag", "57"), 10)
    r.check(m.segments == [(1, 6), (7, 15), (16, 22), (23, 30), (31, 38), (39, 47), (48, 54), (55, 60), (61, 67), (68, 75)],
            f"task ranges differ from the documented table: {m.segments}")
    r.check([len(m.ranked[p]) for p in range(1, 11)] == [7, 15, 11, 12, 14, 10, 13, 11, 9, 14], "candidates per process differ from section 4")
    r.check([m.all_feasible[p] for p in range(1, 11)] == [3, 3, 3, 2, 3, 3, 2, 5, 6, 5], "'can do all tasks' counts differ")
    r.check([round(float(m.workloads[p]), 1) for p in range(1, 11)] == [80.5, 76.3, 80.6, 81.5, 79.1, 84.7, 84.3, 78.2, 77.1, 82.6],
            "workloads differ")
    r.check(m.ranked[1] == [5, 4, 15, 18, 12, 17, 1], f"P01 ranking differs: {m.ranked[1]}")
    mt = compute_metrics(load_instance(zp, "tonge", "11"), 8)
    per = [len(mt.ranked[p]) for p in range(1, 9)]
    r.check(min(per) == 5 and max(per) == 7 and sum(per) == 48, f"tonge/11 candidates differ from the documented 5-7 and 48/80: {per}")
    tf = t["tonge11_structure"]
    r.check(len(tf) == 80 and (tf.e1Candidate == "true").sum() == 48, "tonge11_structure.csv does not match the metrics")
    r.note("tonge/11 is a structure-only fixture: the mapping defines no competency scenario for it")
    return r


def run_all(raw_dir, out_root, skip_determinism=False):
    root = Path(out_root)
    t = load_tables(root)
    M = Model(t)
    results = [v1(t), v2(t, M), v3(t, M), v4(M), v5(t, M), v6(raw_dir, out_root, skip_determinism),
               v7(t, M), v8(t, M, out_root), v9(t, raw_dir, out_root), v10(t), r1(raw_dir, t)]
    print("")
    print("VALIDATION RESULTS")
    for res in results:
        print(f"  {res.id:4s} {res.status:8s} {res.name}")
        for line in res.lines:
            if len(line) > 400:
                line = line[:400] + " ..."
            print(f"         {line}")
    out = root / "processed" / "validation_results.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps([x.as_dict() for x in results], indent=2) + "\n", encoding="utf-8")
    failed = [x.id for x in results if x.status == "FAIL"]
    print("")
    print("OVERALL:", "FAIL " + ", ".join(failed) if failed else "all executed checks PASS")
    return 1 if failed else 0
