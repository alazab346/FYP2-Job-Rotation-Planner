"""Independent evaluator for the proposed hard-constraint semantics (mapping section 9.1).

It works only on the exported CSV data (field comparisons), never on generator internals. It
checks that the fixtures are correctly constructed. It is not the TypeScript planning engine and
does not prove the engine works.
"""


class Model:
    def __init__(self, t):
        rules = {}
        for _, r in t["constraint_rule"].iterrows():
            rules.setdefault(r["constraintType"], []).append(r["parameterValue"])
        self.theta = int(rules["qualified_threshold"][0])
        self.prereq = int(rules["prerequisite_level"][0])
        self.mentor = int(rules["mentor_level"][0])
        self.partial_rule = rules["availability"][0]
        self.cert_required = {int(v) for v in rules.get("safety_certification", [])}
        self.min_ops = {int(r["processId"]): int(r["minQualifiedOperators"]) for _, r in t["process"].iterrows()}
        self.employees = sorted(int(v) for v in t["employee"]["employeeId"])
        self.processes = sorted(self.min_ops)
        self.cur, self.tgt = {}, {}
        for _, r in t["competency"].iterrows():
            key = (int(r["employeeId"]), int(r["processId"]))
            self.cur[key], self.tgt[key] = int(r["currentLevel"]), int(r["targetLevel"])
        self.restr, self.cert = set(), {}
        for _, r in t["employee_process_eligibility"].iterrows():
            key = (int(r["employeeId"]), int(r["processId"]))
            if r["eligibilityType"] == "process_restriction" and r["status"] == "active":
                self.restr.add(key)
            elif r["eligibilityType"] == "certification":
                self.cert[key] = r["status"]
        self.avail, self.shift = {}, {}
        for _, r in t["employee_availability"].iterrows():
            key = (int(r["employeeId"]), r["planningPeriod"])
            self.avail[key], self.shift[key] = r["availabilityStatus"], r["shiftIdentifier"]
        self.months = sorted({m for _, m in self.avail})

    def base_qualified(self, e, p):
        if self.cur[(e, p)] < self.theta or (e, p) in self.restr:
            return False
        return p not in self.cert_required or self.cert.get((e, p)) == "certified"

    def cov_base(self, p):
        return sum(1 for e in self.employees if self.base_qualified(e, p))

    def cov_month(self, p, m, include_partial=False, exclude=None):
        ok = ("available", "partial") if include_partial else ("available",)
        return sum(1 for e in self.employees
                   if e != exclude and self.base_qualified(e, p) and self.avail[(e, m)] in ok)

    def naive_count(self, p):
        return sum(1 for e in self.employees if self.cur[(e, p)] >= self.theta)

    def trainer_ok(self, t, p, m):
        if self.cur[(t, p)] < self.mentor or (t, p) in self.restr:
            return False
        if p in self.cert_required and self.cert.get((t, p)) != "certified":
            return False
        return self.avail[(t, m)] == "available"

    def evaluate(self, case):
        """Return {constraint: 'PASS' | 'FAIL' | 'NA'} for a feasibility case row (dict of strings)."""
        action = case["action_type"]
        e, p, m = int(case["employee_id"]), int(case["process_id"]), case["planning_month"]
        t = int(case["trainer_employee_id"]) if case["trainer_employee_id"] != "" else None
        res = {"restriction": "FAIL" if (e, p) in self.restr else "PASS"}
        if p in self.cert_required:
            ok = self.cert.get((e, p)) == "certified"
            if action == "training" and t is not None:
                ok = ok and self.cert.get((t, p)) == "certified"
            res["certification"] = "PASS" if ok else "FAIL"
        else:
            res["certification"] = "NA"
        status = self.avail[(e, m)]
        if status == "unavailable":
            res["availability"] = "FAIL"
        elif status == "partial":
            res["availability"] = "PASS" if (action == "training" and self.partial_rule == "partial:training_only") else "FAIL"
        else:
            res["availability"] = "PASS"
        if action == "rotation":
            res["prerequisite"] = "PASS" if self.cur[(e, p)] >= self.prereq else "FAIL"
            after_ok = True
            for q in self.processes:
                if q != p and self.base_qualified(e, q):
                    if self.cov_month(q, m, exclude=e) < self.min_ops[q]:
                        after_ok = False
            res["coverage_release"] = "PASS" if after_ok else "FAIL"
            res["shift"], res["mentor"] = "NA", "NA"
        else:
            res["prerequisite"], res["coverage_release"] = "NA", "NA"
            if t is None:
                res["shift"] = "NA"
                res["mentor"] = "FAIL"
            else:
                res["shift"] = "PASS" if self.shift[(e, m)] == self.shift[(t, m)] else "FAIL"
                res["mentor"] = "PASS" if self.trainer_ok(t, p, m) else "FAIL"
        return res
