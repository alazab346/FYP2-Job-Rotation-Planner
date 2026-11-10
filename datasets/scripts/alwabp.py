"""Read and validate an ALWABP instance directly from the original zip (never extracted).

File format: line 1 = number of tasks N; N rows of per-worker processing times
('Inf' = the worker cannot perform the task); then precedence pairs, optionally
ended by '-1 -1' (the tonge family omits the terminator).
"""
import zipfile
from dataclasses import dataclass


@dataclass
class Instance:
    family: str
    number: str
    member: str
    n_tasks: int
    n_workers: int
    times: list  # times[t][w]: int, or None for 'Inf' (0-based indexes)
    edges: list  # (a, b), 1-based task numbers
    terminated: bool


def load_instance(zip_path, family, number):
    member = f"ALWABP-main/instances/{family}/{number}"
    with zipfile.ZipFile(zip_path) as zf:
        text = zf.read(member).decode("utf-8")
    return parse_instance(text, family, number, member)


def parse_instance(text, family, number, member):
    rows = [ln.split() for ln in text.strip().splitlines() if ln.strip()]
    n_tasks = int(rows[0][0])
    task_rows = rows[1:1 + n_tasks]
    times = [[None if tok == "Inf" else int(tok) for tok in row] for row in task_rows]
    edges, terminated = [], False
    for row in rows[1 + n_tasks:]:
        a, b = int(row[0]), int(row[1])
        if a == -1 and b == -1:
            terminated = True
            break
        edges.append((a, b))
    n_workers = len(times[0]) if times else 0
    return Instance(family, number, member, n_tasks, n_workers, times, edges, terminated)


def validate_instance(inst):
    """Return a list of problems (empty list = valid)."""
    errs = []
    if len(inst.times) != inst.n_tasks:
        errs.append(f"expected {inst.n_tasks} task rows, found {len(inst.times)}")
    if {len(r) for r in inst.times} != {inst.n_workers}:
        errs.append("task rows have different numbers of worker columns")
    for t, row in enumerate(inst.times, start=1):
        if all(v is None for v in row):
            errs.append(f"task {t} has no feasible worker")
        if any(v is not None and v < 1 for v in row):
            errs.append(f"task {t} has a non-positive time")
    for w in range(inst.n_workers):
        if all(row[w] is None for row in inst.times):
            errs.append(f"worker {w + 1} has no feasible task")
    seen = set()
    for a, b in inst.edges:
        if not (1 <= a <= inst.n_tasks and 1 <= b <= inst.n_tasks):
            errs.append(f"edge ({a},{b}) out of range")
        if a >= b:
            errs.append(f"edge ({a},{b}) is not forward (task numbering must be topological)")
        if (a, b) in seen:
            errs.append(f"duplicate edge ({a},{b})")
        seen.add((a, b))
    return errs
