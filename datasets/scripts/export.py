"""Write the seed CSVs, fixtures, processed log and provenance. Column names are the FYP1 ERD fields."""
import json
from pathlib import Path

from cases import (ASSIGNMENT_CASE_HEADER, ASSIGNMENT_HEADER, CASE_HEADER, HEADCOUNT_HEADER,
                   SCENARIO_HEADER, assignment_case_rows, assignment_rows, case_rows, headcount_rows,
                   scenario_rows)
from common import tf, write_csv
from config import (BASELINE_DATE, CONSTRAINT_RULES, DEPARTMENT_NAME, ELIG_CERT, ELIG_RESTR, MONTHS,
                    N_EMPLOYEES, N_PROCESSES, PRIMARY_INSTANCE, PROCESSES, RESTR_STATUS, ROLES, SEED,
                    SUPERVISOR_USER_ID, TEST_USERS)
from scenario import CASES
from tonge_fixture import TONGE_HEADER

SOURCE = "/".join(PRIMARY_INSTANCE)
PROV_HEADER = ["entity", "db_key", "external_code", "data_origin", "source_instance", "worker_index",
               "task_range", "onet_soc", "onet_task_id", "e1_candidate", "speed_rank", "home_process",
               "rule_id", "scenario_tag", "fixture_case", "seed"]

ROLE_CODES = {1: "ROLE-ADMIN", 2: "ROLE-SUPERVISOR", 3: "ROLE-EMPLOYEE"}
USER_CODES = {1: "USR-ADMIN-TEST", 2: "USR-SUP-TEST"}


def pid(p):
    return f"P{p:02d}"


def eid(w):
    return f"EMP-{w:03d}"


def prov_row(entity, key, code, rule, **kw):
    r = {k: "" for k in PROV_HEADER}
    r.update(entity=entity, db_key=key, external_code=code, data_origin="synthetic", rule_id=rule, seed=SEED)
    r.update(kw)
    return [r[k] for k in PROV_HEADER]


def seed_tables(st):
    t = {}
    t["role"] = (["roleId", "roleName"], [list(r) for r in ROLES])
    t["app_user"] = (["userId", "roleId", "loginIdentifier", "passwordHash", "accountStatus"],
                     [list(u) for u in TEST_USERS])
    t["department"] = (["departmentId", "name"], [[1, DEPARTMENT_NAME]])
    t["employee"] = (["employeeId", "userId", "departmentId", "name"],
                     [[w, "", 1, f"Operator {w:02d}"] for w in st.W])
    t["process"] = (["processId", "departmentId", "name", "minQualifiedOperators", "criticalityRating"],
                    [[p, 1, d["name"], d["min"], d["crit"]] for p, d in sorted(PROCESSES.items())])
    t["workstation"] = (["workstationId", "processId", "name"],
                        [[p, p, f"WS-{pid(p)}"] for p in st.P])
    comp = sorted(((w - 1) * N_PROCESSES + p, w, p) for w in st.W for p in st.P)
    t["competency"] = (["competencyId", "employeeId", "processId", "currentLevel", "targetLevel"],
                       [[c, w, p, st.level[(w, p)], st.target[(w, p)]] for c, w, p in comp])
    t["competency_assessment"] = (
        ["assessmentId", "competencyId", "assessedByUserId", "executionRecordId", "assessedLevel", "assessedDate"],
        [[c, c, SUPERVISOR_USER_ID, "", st.level[(w, p)], BASELINE_DATE] for c, w, p in comp])
    elig = [(ELIG_CERT, w, p, st.cert[(w, p)]) for w in st.W for p in st.P if PROCESSES[p]["cert"]]
    elig += [(ELIG_RESTR, w, p, RESTR_STATUS) for (w, p) in st.restricted]
    elig.sort(key=lambda x: (x[0], x[1], x[2]))
    t["employee_process_eligibility"] = (
        ["eligibilityId", "employeeId", "processId", "eligibilityType", "status"],
        [[i, w, p, typ, status] for i, (typ, w, p, status) in enumerate(elig, start=1)])
    t["employee_availability"] = (
        ["availabilityId", "employeeId", "planningPeriod", "shiftIdentifier", "availabilityStatus"],
        [[mi * N_EMPLOYEES + w, w, m, st.shift[w], st.avail[(w, m)]]
         for mi, m in enumerate(MONTHS) for w in st.W])
    t["operational_need"] = (
        ["operationalNeedId", "processId", "needLevel", "planningPeriod"],
        [[mi * N_PROCESSES + p, p, st.need[(p, m)], m] for mi, m in enumerate(MONTHS) for p in st.P])
    t["constraint_rule"] = (
        ["constraintId", "constraintType", "description", "parameterValue", "isActive"],
        [[i, typ, desc, val, active] for i, (typ, desc, val, active) in enumerate(CONSTRAINT_RULES, start=1)])
    return t, elig


def _case_ids_by_group():
    out = {}
    for c in CASES:
        if c["group"]:
            out.setdefault(c["group"], []).append(c["id"])
    return out


def provenance(st, elig, tonge_prov):
    m = st.m
    rows = []
    for rid, name in ROLES:
        rows.append(prov_row("role", rid, ROLE_CODES[rid], "CFG"))
    for u in TEST_USERS:
        rows.append(prov_row("app_user", u[0], USER_CODES[u[0]], "CFG", scenario_tag="test_account"))
    rows.append(prov_row("department", 1, "DEPT-PILOT", "G-DEPT"))
    for w in st.W:
        rows.append(prov_row("employee", w, eid(w), "D-WORKER", source_instance=SOURCE, worker_index=w,
                             home_process=st.home[w]))
    for p, d in sorted(PROCESSES.items()):
        a, b = m.segments[p - 1]
        rows.append(prov_row("process", p, pid(p), "D-GROUP", source_instance=SOURCE, task_range=f"{a}-{b}",
                             onet_soc=d["soc"], onet_task_id=d["task"],
                             scenario_tag=f"coverage:{d['state']}" + (f";role:{d['role']}" if d["role"] else "")
                             + (";certification_required" if d["cert"] else "")))
    for p in st.P:
        a, b = m.segments[p - 1]
        rows.append(prov_row("workstation", p, f"WS-{pid(p)}", "G-WS", source_instance=SOURCE, task_range=f"{a}-{b}"))
    by_group = _case_ids_by_group()
    comp = sorted(((w - 1) * N_PROCESSES + p, w, p) for w in st.W for p in st.P)
    for c, w, p in comp:
        a, b = m.segments[p - 1]
        tags = [f"scope:{st.scope[(w, p)]}"]
        if w in st.quota[p]:
            tags.append("quota")
        d = st.designated.get((w, p))
        if d:
            tags.append(f"designated:{d['group']}")
        if (w, p) in st.restricted:
            tags.append("restricted")
        if st.level[(w, p)] == 4:
            tags.append("level4")
        cases = "|".join(by_group.get(d["group"], [])) if d else ""
        rows.append(prov_row("competency", c, f"CMP-{eid(w)}-{pid(p)}", f"{st.level_rule[(w, p)]}/{st.target_rule[(w, p)]}",
                             source_instance=SOURCE, worker_index=w, task_range=f"{a}-{b}",
                             e1_candidate=tf(st.cand[(w, p)]), speed_rank=st.rank[(w, p)] or "",
                             scenario_tag=";".join(tags), fixture_case=cases))
    for c, w, p in comp:
        rows.append(prov_row("competency_assessment", c, f"ASM-{eid(w)}-{pid(p)}", "C-BASELINE",
                             worker_index=w))
    for i, (typ, w, p, status) in enumerate(elig, start=1):
        if typ == ELIG_CERT:
            code, rule = f"ELG-CERT-{eid(w)}-{pid(p)}", "E2"
            d = st.designated.get((w, p))
            tag = f"status:{status}" + (f";designated:{d['group']}" if d else "")
            cases = "|".join(by_group.get(d["group"], [])) if d else ""
        else:
            code, rule = f"ELG-RESTR-{eid(w)}-{pid(p)}", "E3"
            d = st.designated.get((w, p))
            tag = f"status:{status};designated:{d['group']}"
            cases = "|".join(by_group.get(d["group"], []))
        rows.append(prov_row("employee_process_eligibility", i, code, rule, worker_index=w,
                             scenario_tag=tag, fixture_case=cases))
    for mi, month in enumerate(MONTHS):
        for w in st.W:
            rule = st.avail_rule[(w, month)]
            rows.append(prov_row("employee_availability", mi * N_EMPLOYEES + w,
                                 f"AV-{month.replace('-', '')}-{eid(w)}", rule.split(":")[0], worker_index=w,
                                 scenario_tag=rule if ":" in rule else "",
                                 fixture_case=""))
    for mi, month in enumerate(MONTHS):
        for p in st.P:
            rule = st.need_rule[(p, month)]
            rows.append(prov_row("operational_need", mi * N_PROCESSES + p, f"ON-{month.replace('-', '')}-{pid(p)}",
                                 rule.split(":")[0], scenario_tag=rule if ":" in rule else ""))
    for i, (typ, _, _, _) in enumerate(CONSTRAINT_RULES, start=1):
        rows.append(prov_row("constraint_rule", i, f"CR-{i:02d}", "CFG", scenario_tag=typ))
    for c in CASES:
        rows.append(prov_row("constraint_case", c["id"], f"CASE-{c['id']}", "H-CASE", scenario_tag=c["target"],
                             fixture_case=c["id"]))
    for p, d in sorted(PROCESSES.items()):
        rows.append(prov_row("scenario_table", p, f"SCN-{pid(p)}", "G-SCENARIO"))
    for w in st.W:
        rows.append(prov_row("assignment_fixture", f"{w}-202701", f"ASG-{eid(w)}-202701", "G-ASSIGN", worker_index=w))
    for p in sorted(st.headcount):
        rows.append(prov_row("assignment_headcount", p, f"HC-{pid(p)}-202701", "G-ASSIGN"))
    for cid in ("ST-N1", "ST-P1"):
        rows.append(prov_row("assignment_case", cid, f"CASE-{cid}", "H-CASE", fixture_case=cid))
    rows.extend(tonge_prov)
    return rows


def _json_ready(obj):
    if isinstance(obj, dict):
        return {str(k): _json_ready(v) for k, v in sorted(obj.items(), key=lambda kv: str(kv[0]))}
    if isinstance(obj, (list, tuple)):
        return [_json_ready(v) for v in obj]
    if isinstance(obj, set):
        return sorted(_json_ready(v) for v in obj)
    return obj


def export_all(st, tonge, out_root):
    out_root = Path(out_root)
    seed_dir, fix_dir, proc_dir = out_root / "seed", out_root / "fixtures", out_root / "processed"
    tables, elig = seed_tables(st)
    for name, (header, rows) in tables.items():
        write_csv(seed_dir / f"{name}.csv", header, rows)
    tonge_rows, tonge_prov, tonge_summary = tonge
    write_csv(seed_dir / "provenance.csv", PROV_HEADER, provenance(st, elig, tonge_prov))
    write_csv(fix_dir / "constraint_cases.csv", CASE_HEADER, case_rows(st))
    write_csv(fix_dir / "scenario_table.csv", SCENARIO_HEADER, scenario_rows())
    write_csv(fix_dir / "assignment_fixture.csv", ASSIGNMENT_HEADER, assignment_rows(st))
    write_csv(fix_dir / "assignment_headcount.csv", HEADCOUNT_HEADER, headcount_rows(st))
    write_csv(fix_dir / "assignment_cases.csv", ASSIGNMENT_CASE_HEADER, assignment_case_rows(st))
    write_csv(fix_dir / "tonge11_structure.csv", TONGE_HEADER, tonge_rows)
    log = dict(st.log)
    log["trainer"] = st.trainer
    log["home"] = st.home
    log["tonge11"] = tonge_summary
    log["resolved_groups"] = {g: list(v) for g, v in st.resolved.items()}
    proc_dir.mkdir(parents=True, exist_ok=True)
    with open(proc_dir / "generation_log.json", "w", encoding="utf-8", newline="\n") as fh:
        json.dump(_json_ready(log), fh, indent=2, sort_keys=True)
        fh.write("\n")
    return sorted(str(p.relative_to(out_root)).replace("\\", "/")
                  for d in (seed_dir, fix_dir, proc_dir) for p in d.glob("*") if p.is_file() and p.name != ".gitkeep")
