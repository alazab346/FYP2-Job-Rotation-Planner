"""Resolve the designed learner slots with the documented deterministic selection rules.

If a slot cannot be filled without breaking a documented rule, ResolutionError is raised and
generation stops. Nothing is replaced silently. The only documented fallback is the shift
override described in docs/dataset-mapping.md section 9.2, and it is always logged.
"""
from config import ABOVE, CV_RELEASE_SOURCE, PROCESSES
from scenario import GROUPS, SELECTION_RULE
from state import ResolutionError

ABOVE_SET = set(ABOVE)


def base_qualified(st, w):
    """Processes where worker w counts toward designed coverage (quota members only at this stage)."""
    return {p for p in st.P if w in st.quota[p]}


def _opposite(shift):
    return "B" if shift == "A" else "A"


def _pick(st, g, emp_months, respect_shift):
    months = set(g["months"])
    special = g.get("special")
    trainer = None
    if g["trainer_proc"] is not None:
        trainer = st.trainer[g["trainer_proc"]]
        if trainer is None:
            raise ResolutionError(f"group {g['id']}: process {g['trainer_proc']} has no level-4 trainer")
    for p in g["procs"]:
        for w in st.ranked[p]:
            if w in st.quota[p] or (w, p) in st.designated:
                continue
            if months & emp_months.get(w, set()):
                continue
            bq = base_qualified(st, w)
            if special == "cvn":
                if CV_RELEASE_SOURCE not in bq or st.level[(w, CV_RELEASE_SOURCE)] != 3:
                    continue
                if not (bq - {CV_RELEASE_SOURCE}) <= ABOVE_SET:
                    continue
            elif special == "cvp":
                if not bq or not bq <= ABOVE_SET:
                    continue
            elif g["rotation"]:
                if g["nowhere"]:
                    if bq:
                        continue
                elif not bq <= ABOVE_SET:
                    continue
            if trainer is not None:
                if w == trainer:
                    continue
                if respect_shift and (g["shift"] == "same") != (st.shift[w] == st.shift[trainer]):
                    continue
            return (w, p)
    return None


def _explain(st, g, emp_months):
    """One line per candidate considered, naming the documented rule that excluded it."""
    lines = []
    months = set(g["months"])
    special = g.get("special")
    trainer = st.trainer[g["trainer_proc"]] if g["trainer_proc"] is not None else None
    if special == "cvn":
        src = CV_RELEASE_SOURCE
        for e in sorted(st.quota[src]):
            bq = base_qualified(st, e)
            for p in g["procs"]:
                why = []
                if st.level[(e, src)] != 3:
                    why.append(f"level {st.level[(e, src)]} in process {src}, documented condition is level 3")
                if not st.cand[(e, p)]:
                    why.append(f"not a development candidate in process {p}")
                elif e in st.quota[p]:
                    why.append(f"already a quota member of process {p}")
                elif (e, p) in st.designated:
                    why.append("pair already used by an earlier slot")
                if months & emp_months.get(e, set()):
                    why.append("employee already used in the same month")
                other = sorted((bq - {src}) - ABOVE_SET)
                if other:
                    why.append(f"also qualified in at-or-below-minimum process(es) {other}")
                lines.append(f"  employee {e}, destination process {p}: " + "; ".join(why or ["eligible"]))
        return lines
    for p in g["procs"]:
        for w in st.ranked[p]:
            why = []
            if w in st.quota[p]:
                why.append("quota member of this process")
            if (w, p) in st.designated:
                why.append("pair already used by an earlier slot")
            if months & emp_months.get(w, set()):
                why.append("employee already used in the same month")
            bq = base_qualified(st, w)
            if special == "cvp" or g["rotation"]:
                if g["nowhere"] and bq:
                    why.append(f"qualified in {sorted(bq)}, condition requires qualified nowhere")
                elif not g["nowhere"] and not bq <= ABOVE_SET:
                    why.append(f"qualified in at-or-below-minimum process(es) {sorted(bq - ABOVE_SET)}")
                if special == "cvp" and not bq:
                    why.append("qualified nowhere, condition requires at least one process")
            if trainer is not None and w == trainer:
                why.append("is the trainer")
            if trainer is not None and (g["shift"] == "same") != (st.shift[w] == st.shift[trainer]):
                why.append("shift condition not met")
            lines.append(f"  employee {w}, process {p} (rank {st.rank[(w, p)]}): " + "; ".join(why or ["eligible"]))
    return lines


def _shift_ok(st, g, w):
    if g["trainer_proc"] is None:
        return True
    trainer = st.trainer[g["trainer_proc"]]
    return (g["shift"] == "same") == (st.shift[w] == st.shift[trainer])


def resolve_groups(st):
    emp_months = {}
    for g in GROUPS:
        pick = _pick(st, g, emp_months, respect_shift=True)
        if pick is None and g["trainer_proc"] is not None:
            pick = _pick(st, g, emp_months, respect_shift=False)
            if pick is not None:
                w, p = pick
                trainer = st.trainer[g["trainer_proc"]]
                new = st.shift[trainer] if g["shift"] == "same" else _opposite(st.shift[trainer])
                if w in set(v for v in st.trainer.values() if v is not None):
                    raise ResolutionError(f"group {g['id']}: shift override would change a trainer's shift")
                st.log["shift_overrides"].append(
                    {"group": g["id"], "employee": w, "old": st.shift[w], "new": new})
                st.shift[w] = new
        if pick is None:
            detail = "\n".join(_explain(st, g, emp_months))
            raise ResolutionError(
                f"group {g['id']}: no candidate pair meets the documented selection conditions "
                f"(processes {g['procs']}). Rule: {SELECTION_RULE[g['id']]}.\n{detail}")
        w, p = pick
        st.designated[(w, p)] = {"group": g["id"], "kind": g["kind"], "level": g["level"], "target": g["target"]}
        st.level[(w, p)] = g["level"]
        st.level_rule[(w, p)] = f"{'C4' if g['kind'] == 'R' else 'C6'}:{g['id']}"
        if g["restricted"]:
            st.restricted[(w, p)] = g["id"]
        if g["cert"]:
            st.cert[(w, p)] = g["cert"]
        emp_months.setdefault(w, set()).update(g["months"])
        st.resolved[g["id"]] = (w, p)
        st.log["resolution"].append({"group": g["id"], "employee": w, "process": p,
                                     "rank": st.rank[(w, p)]})
    for g in GROUPS:
        w, p = st.resolved[g["id"]]
        if not _shift_ok(st, g, w):
            raise ResolutionError(f"group {g['id']}: shift condition broken by a later shift override")
    _check_trainer_integrity(st)


def _check_trainer_integrity(st):
    for p, trainer in st.trainer.items():
        if trainer is None:
            continue
        if (trainer, p) in st.restricted:
            raise ResolutionError(f"trainer {trainer} of process {p} is restricted")
        if PROCESSES[p]["cert"] and st.cert.get((trainer, p)) != "certified":
            raise ResolutionError(f"trainer {trainer} of process {p} is not certified")
