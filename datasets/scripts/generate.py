"""Synthetic pilot data generation (docs/dataset-mapping.md sections 6-8).

Order of steps: shifts -> C1-C2 quota levels -> designed slots (C4/C6) -> C3 -> guard ->
home process (C5) -> scope and targets (T1-T7) -> certification (E2) -> availability -> need ->
assignment fixture. Everything produced here is synthetic. Processing times only rank workers.
"""
from pathlib import Path

from alwabp import load_instance, validate_instance
from common import shuffled, stream
from config import (ABOVE, ALWABP_ZIP, BELOW, CERT_PROCESSES, CV_RELEASE_SOURCE, K_PRIMARY, MONTHS, N_EMPLOYEES,
                    N_PROCESSES, N_TASKS, PRIMARY_INSTANCE, PROCESSES)
from fixtures import resolve_groups
from grouping import compute_metrics
from onet import verify_references
from scenario import AVAILABILITY_DESIGN, CASES, GROUPS
from state import ResolutionError, State


def build_state(raw_dir):
    raw_dir = Path(raw_dir)
    inst = load_instance(raw_dir / ALWABP_ZIP, *PRIMARY_INSTANCE)
    errs = validate_instance(inst)
    if errs:
        raise ResolutionError("ALWABP instance invalid: " + "; ".join(errs))
    if (inst.n_tasks, inst.n_workers) != (N_TASKS, N_EMPLOYEES):
        raise ResolutionError(f"unexpected instance size {inst.n_tasks}x{inst.n_workers}")
    problems = verify_references(raw_dir)
    if problems:
        raise ResolutionError("O*NET reference check failed: " + "; ".join(problems))
    metrics = compute_metrics(inst, K_PRIMARY)
    st = State(inst, metrics)
    assign_shifts(st)
    quota_levels(st)
    resolve_groups(st)
    assign_c3(st)
    guard(st)
    assign_home(st)
    assign_scope_and_targets(st)
    assign_certification(st)
    build_availability(st)
    build_need(st)
    build_assignment(st)
    return st


def assign_shifts(st):
    order = shuffled(st.W, stream("shift"))
    for i, w in enumerate(order):
        st.shift[w] = "A" if i < 10 else "B"


def quota_levels(st):
    """C1-C2: top Q candidates by speed rank are qualified (level 3, some level 4)."""
    rng = stream("level4")
    for p in st.P:
        d = PROCESSES[p]
        members = st.ranked[p][:d["q"]]
        if len(members) < d["q"]:
            raise ResolutionError(f"process {p}: only {len(members)} candidates for quota {d['q']}")
        st.quota[p] = set(members)
        n4 = d["level4"] if isinstance(d["level4"], int) else max(1, int(0.4 * d["q"] + 0.5))
        order = shuffled(members, rng)
        level4 = set(order[:n4])
        for w in members:
            st.level[(w, p)] = 4 if w in level4 else 3
            st.level_rule[(w, p)] = "C2"
            if d["cert"]:
                st.cert[(w, p)] = "certified"
        st.trainer[p] = min(level4) if level4 else None


def assign_c3(st):
    rng = stream("c3")
    for p in st.P:
        free = [w for w in st.ranked[p] if w not in st.quota[p] and (w, p) not in st.designated]
        n2 = 2 + (1 if rng.random() < 0.5 else 0)
        for i, w in enumerate(free):
            r = rng.random()
            lvl = 2 if i < n2 else (1 if r < 0.6 else 0)
            st.level[(w, p)] = lvl
            st.level_rule[(w, p)] = "C3"
    for w in st.W:
        for p in st.P:
            if (w, p) not in st.level:
                st.level[(w, p)] = 0
                st.level_rule[(w, p)] = "C3-noncandidate"


def guard(st):
    """Every employee needs at least one non-restricted pair at level >= 1 (home process must exist)."""
    for w in st.W:
        if max(st.level[(w, p)] for p in st.P if (w, p) not in st.restricted) >= 1:
            continue
        options = [p for p in st.P if st.cand[(w, p)] and (w, p) not in st.restricted]
        if not options:
            raise ResolutionError(f"employee {w} has no candidate pair; guard cannot apply")
        p = max(options, key=lambda q: (st.speed[(w, q)], -q))
        st.level[(w, p)] = 1
        st.level_rule[(w, p)] = "C3-guard"
        st.log["guard"].append({"employee": w, "process": p})


def assign_home(st):
    """C5: provenance only. Never changes a level."""
    for w in st.W:
        options = [(st.level[(w, p)], st.speed[(w, p)], -p, p)
                   for p in st.P if (w, p) not in st.restricted and st.level[(w, p)] >= 1]
        st.home[w] = max(options)[3]


def assign_scope_and_targets(st):
    rng_scope = stream("scope")
    rng_t2 = stream("t2")
    for w in st.W:
        h = st.home[w]
        k = 2 + (1 if rng_scope.random() < 0.5 else 0)
        pool = [p for p in st.P if p != h and st.cand[(w, p)] and st.level[(w, p)] >= 1
                and (w, p) not in st.restricted]
        forced = {p for p in pool if st.designated.get((w, p), {}).get("kind") == "C6"}
        by_speed = lambda ps: sorted(ps, key=lambda q: (-st.speed[(w, q)], q))
        tier1 = by_speed(p for p in pool if p in BELOW)
        tier2 = by_speed(p for p in pool if p not in BELOW and abs(p - h) == 1)
        tier3 = by_speed(p for p in pool if p not in BELOW and abs(p - h) != 1)
        chosen = [p for p in tier1 + tier2 + tier3 if p not in forced][:k]
        scope = {h} | set(chosen) | forced
        for p in st.P:
            st.scope[(w, p)] = "home" if p == h else ("in" if p in scope else "out")

    for w in st.W:
        draw = rng_t2.random()
        for p in st.P:
            lvl = st.level[(w, p)]
            d = st.designated.get((w, p))
            if d:
                st.target[(w, p)] = d["target"]
                st.target_rule[(w, p)] = "T6" if d["kind"] == "R" else f"C6:{d['group']}"
            elif st.scope[(w, p)] == "home":
                st.target[(w, p)] = 4 if (lvl == 3 and draw < 0.3) else lvl
                st.target_rule[(w, p)] = "T2"
            elif st.scope[(w, p)] == "in" and p not in BELOW:
                st.target[(w, p)] = min(lvl + 1, 4)
                st.target_rule[(w, p)] = "T4"
            elif st.scope[(w, p)] == "out":
                st.target[(w, p)] = lvl
                st.target_rule[(w, p)] = "T5"

    for p in BELOW:
        d = PROCESSES[p]
        need_extra = d["min"] + 1 - d["q"]
        fixtures = sum(1 for (w, q), x in st.designated.items()
                       if q == p and x["kind"] == "C6" and x["target"] >= 3 and x["level"] < 3)
        remaining = max(0, need_extra - fixtures)
        pool = [w for w in st.ranked[p]
                if st.scope[(w, p)] == "in" and (w, p) not in st.designated and st.level[(w, p)] in (1, 2)]
        picked = pool[:remaining]
        for w in st.W:
            if st.scope[(w, p)] != "in" or (w, p) in st.designated:
                continue
            lvl = st.level[(w, p)]
            if w in picked:
                st.target[(w, p)] = 3
            else:
                st.target[(w, p)] = max(lvl, 2)
            st.target_rule[(w, p)] = "T3"
        st.log["t3"][p] = {"need_extra": need_extra, "from_fixtures": fixtures, "selected": picked,
                           "shortfall": max(0, remaining - len(picked))}

    for key, lvl in st.level.items():
        t = st.target[key]
        if not (0 <= lvl <= t <= 4) or (lvl == 0 and t != 0):
            raise ResolutionError(f"invariant broken for pair {key}: current {lvl}, target {t}")


def assign_certification(st):
    for p in CERT_PROCESSES:
        for w in st.W:
            st.cert.setdefault((w, p), "not_certified")


def _protected_rows(st):
    protected = set()
    for case in CASES:
        if case["group"] is None or not case["month"]:
            continue
        w, _ = st.resolved[case["group"]]
        protected.add((w, case["month"]))
        if case["trainer_proc"] is not None:
            protected.add((st.trainer[case["trainer_proc"]], case["month"]))
    return protected


def build_availability(st):
    rng = stream("availability")
    protected = _protected_rows(st)
    for mi, month in enumerate(MONTHS):
        for w in st.W:
            r = rng.random()
            status, rule = "available", "AV-BG"
            if mi > 0:
                status = "unavailable" if r < 0.05 else ("partial" if r < 0.15 else "available")
            if (w, month) in protected:
                status, rule = "available", "AV-PROTECTED"
            st.avail[(w, month)] = status
            st.avail_rule[(w, month)] = rule
    for who, month, status in AVAILABILITY_DESIGN:
        if who.startswith("trainer:"):
            w = st.trainer[int(who.split(":")[1])]
        else:
            w, _ = st.resolved[who]
        st.avail[(w, month)] = status
        st.avail_rule[(w, month)] = f"AV-DESIGN:{who}"


def build_need(st):
    rng = stream("need")
    for p in st.P:
        level = 3
        for mi, month in enumerate(MONTHS):
            step = int(rng.random() * 3) - 1
            if mi > 0:
                level = min(5, max(1, level + step))
            st.need[(p, month)] = level
            st.need_rule[(p, month)] = "ON-WALK"
    ev = stream("need-events")
    spike_p = 1 + int(ev.random() * N_PROCESSES)
    spike_m = MONTHS[1 + int(ev.random() * (len(MONTHS) - 1))]
    low_p = 1 + int(ev.random() * N_PROCESSES)
    while low_p == spike_p:
        low_p = 1 + int(ev.random() * N_PROCESSES)
    low_m = MONTHS[1 + int(ev.random() * (len(MONTHS) - 1))]
    st.need[(spike_p, spike_m)] = 5
    st.need_rule[(spike_p, spike_m)] = "ON-EVENT:spike"
    st.need[(low_p, low_m)] = 1
    st.need_rule[(low_p, low_m)] = "ON-EVENT:low"
    st.log["need_events"] = {"spike": {"process": spike_p, "month": spike_m},
                             "low": {"process": low_p, "month": low_m}}


def build_assignment(st):
    """Fixture only (D-22): the ERD has no assignment or headcount field."""
    cvn_w, _ = st.resolved["CVN"]
    cvp_w, _ = st.resolved["CVP"]
    for w in st.W:
        st.assigned[w] = st.home[w]
    st.assigned[cvn_w] = CV_RELEASE_SOURCE
    staff = {p: sum(1 for w in st.W if st.assigned[w] == p) for p in st.P}
    f_proc = st.assigned[cvp_w]
    if f_proc == CV_RELEASE_SOURCE:
        raise ResolutionError(f"CV-P1 employee is assigned to process {CV_RELEASE_SOURCE}; headcount rows would collide")
    st.headcount[CV_RELEASE_SOURCE] = staff[CV_RELEASE_SOURCE]
    st.headcount[f_proc] = staff[f_proc] - 1
    st.log["staff"] = staff
