"""Mutable generation state shared by the generator and the fixture resolver."""
from config import N_EMPLOYEES, N_PROCESSES


class ResolutionError(Exception):
    """A documented rule cannot be satisfied. Generation stops; nothing is improvised."""


class State:
    def __init__(self, inst, metrics):
        self.inst = inst
        self.m = metrics
        self.W = list(range(1, N_EMPLOYEES + 1))
        self.P = list(range(1, N_PROCESSES + 1))
        self.cand = metrics.cand
        self.speed = metrics.speed
        self.rank = metrics.rank
        self.ranked = metrics.ranked

        self.shift = {}  # w -> 'A' | 'B' (fixed for all months)
        self.quota = {}  # p -> set of workers counted toward designed coverage
        self.trainer = {}  # p -> lowest-id level-4 worker, or None
        self.level = {}  # (w, p) -> current level
        self.level_rule = {}  # (w, p) -> rule label for the current level
        self.cert = {}  # (w, p) -> certification status (certification-required processes)
        self.restricted = {}  # (w, p) -> group id of the active restriction
        self.designated = {}  # (w, p) -> dict(group, kind, level, target)
        self.resolved = {}  # group id -> (w, p)
        self.home = {}  # w -> home process
        self.scope = {}  # (w, p) -> 'home' | 'in' | 'out'
        self.target = {}  # (w, p) -> target level
        self.target_rule = {}  # (w, p) -> rule label for the target
        self.avail = {}  # (w, month) -> availability status
        self.avail_rule = {}  # (w, month) -> rule label
        self.need = {}  # (p, month) -> need level
        self.need_rule = {}  # (p, month) -> rule label
        self.assigned = {}  # w -> process (assignment fixture, 2027-01)
        self.headcount = {}  # p -> required headcount (assignment fixture)
        self.log = {"shift_overrides": [], "guard": [], "t3": {}, "need_events": {}, "resolution": []}
