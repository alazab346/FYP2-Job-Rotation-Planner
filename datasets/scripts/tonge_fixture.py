"""Structure-only test fixture from ALWABP tonge/11 (10 workers, 70 tasks, 8 processes).

The mapping defines no competency scenario for tonge/11, so none is generated (no invented
rules). The fixture records the deterministic grouping and the development-candidacy
indicator only. It carries task counts and 'Inf' counts, never processing times.
"""
from pathlib import Path

from alwabp import load_instance, validate_instance
from config import ALWABP_ZIP, K_TEST, SEED, TEST_INSTANCE
from common import tf
from grouping import compute_metrics
from state import ResolutionError

TONGE_HEADER = ["employeeIndex", "processIndex", "taskStart", "taskEnd", "taskCount",
                "feasibleTaskCount", "e1Candidate"]


def build_tonge(raw_dir):
    inst = load_instance(Path(raw_dir) / ALWABP_ZIP, *TEST_INSTANCE)
    errs = validate_instance(inst)
    if errs:
        raise ResolutionError("tonge/11 invalid: " + "; ".join(errs))
    m = compute_metrics(inst, K_TEST)
    rows, prov = [], []
    for w in range(1, inst.n_workers + 1):
        for p, (a, b) in enumerate(m.segments, start=1):
            rows.append([w, p, a, b, m.size[p], m.feasible[(w, p)], tf(m.cand[(w, p)])])
            key = (w - 1) * len(m.segments) + p
            prov.append(["fixture_tonge11_pair", key, f"T11-W{w:02d}-P{p:02d}", "synthetic", "tonge/11", w,
                         f"{a}-{b}", "", "", tf(m.cand[(w, p)]), m.rank[(w, p)] or "", "", "E1",
                         "structure_only", "", SEED])
    summary = {"terminated": inst.terminated, "tasks": inst.n_tasks, "workers": inst.n_workers,
               "segments": m.segments, "candidates_per_process": [len(m.ranked[p]) for p in sorted(m.ranked)]}
    return rows, prov, summary
