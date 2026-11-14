"""Deterministic task-to-process grouping, development candidacy and relative worker ranking.

All arithmetic uses exact fractions, so ties cannot depend on floating-point noise.
Processing times are used only to order workers inside a process. They are not
competency scores and they are never written to any output file.
"""
from dataclasses import dataclass
from fractions import Fraction

from config import TAU


def task_workloads(inst):
    """Mean processing time of each task over the workers able to perform it."""
    loads = []
    for row in inst.times:
        finite = [v for v in row if v is not None]
        loads.append(Fraction(sum(finite), len(finite)))
    return loads


def balanced_segments(weights, k):
    """Split tasks, in order, into k consecutive blocks minimising the largest block weight.

    Exact dynamic programme. On ties the earliest cut point wins, so the result is unique.
    Returns 1-based inclusive (first_task, last_task) tuples.
    """
    n = len(weights)
    prefix = [Fraction(0)]
    for w in weights:
        prefix.append(prefix[-1] + w)
    inf = None
    dp = [[inf] * (n + 1) for _ in range(k + 1)]
    cut = [[0] * (n + 1) for _ in range(k + 1)]
    dp[0][0] = Fraction(0)
    for j in range(1, k + 1):
        for i in range(j, n + 1):
            for m in range(j - 1, i):
                if dp[j - 1][m] is None:
                    continue
                v = max(dp[j - 1][m], prefix[i] - prefix[m])
                if dp[j][i] is None or v < dp[j][i]:
                    dp[j][i] = v
                    cut[j][i] = m
    segs, i = [], n
    for j in range(k, 0, -1):
        m = cut[j][i]
        segs.append((m + 1, i))
        i = m
    return segs[::-1]


@dataclass
class Metrics:
    segments: list  # process p (1-based) -> (first_task, last_task)
    workloads: dict  # p -> Fraction, sum of mean task times
    feasible: dict  # (w, p) -> number of feasible tasks
    size: dict  # p -> number of tasks
    cand: dict  # (w, p) -> bool, development candidate (feasible share >= TAU)
    speed: dict  # (w, p) -> Fraction, mean of best_t / T[t, w] over feasible tasks
    rank: dict  # (w, p) -> 1-based rank among candidates of p, else None
    ranked: dict  # p -> candidate workers, best first (ties: lower worker id)
    all_feasible: dict  # p -> number of workers able to do every task


def compute_metrics(inst, k):
    loads = task_workloads(inst)
    segs = balanced_segments(loads, k)
    best = [min(v for v in row if v is not None) for row in inst.times]
    n_w = inst.n_workers
    m = Metrics(segs, {}, {}, {}, {}, {}, {}, {}, {})
    for p, (a, b) in enumerate(segs, start=1):
        tasks = range(a - 1, b)
        m.size[p] = len(tasks)
        m.workloads[p] = sum((loads[t] for t in tasks), Fraction(0))
        full = 0
        for w in range(1, n_w + 1):
            feas = [t for t in tasks if inst.times[t][w - 1] is not None]
            m.feasible[(w, p)] = len(feas)
            m.cand[(w, p)] = Fraction(len(feas), len(tasks)) >= TAU
            if feas:
                m.speed[(w, p)] = sum((Fraction(best[t], inst.times[t][w - 1]) for t in feas), Fraction(0)) / len(feas)
            else:
                m.speed[(w, p)] = Fraction(0)
            full += len(feas) == len(tasks)
        m.all_feasible[p] = full
        cands = [w for w in range(1, n_w + 1) if m.cand[(w, p)]]
        order = sorted(cands, key=lambda w: (-m.speed[(w, p)], w))
        m.ranked[p] = order
        for w in range(1, n_w + 1):
            m.rank[(w, p)] = order.index(w) + 1 if w in order else None
    return m
