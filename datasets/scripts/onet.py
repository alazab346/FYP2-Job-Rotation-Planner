"""Check that the O*NET codes and Task IDs used for process naming exist in the raw files.

Only identifiers are verified and returned; no O*NET text is copied anywhere.
"""
import csv
from pathlib import Path

from config import ONET_OCCUPATIONS, ONET_TASKS, PROCESSES


def verify_references(raw_dir):
    raw_dir = Path(raw_dir)
    wanted_soc = {d["soc"] for d in PROCESSES.values()}
    wanted_task = {(d["soc"], d["task"]) for d in PROCESSES.values()}
    found_soc, found_task = set(), set()
    with open(raw_dir / ONET_OCCUPATIONS, encoding="utf-8-sig", newline="") as fh:
        for row in csv.DictReader(fh):
            if row["O*NET-SOC Code"] in wanted_soc:
                found_soc.add(row["O*NET-SOC Code"])
    with open(raw_dir / ONET_TASKS, encoding="utf-8-sig", newline="") as fh:
        for row in csv.DictReader(fh):
            key = (row["O*NET-SOC Code"], row["Task ID"])
            if key in wanted_task:
                found_task.add(key)
    problems = [f"occupation {s} not found" for s in sorted(wanted_soc - found_soc)]
    problems += [f"task {t[1]} not found under {t[0]}" for t in sorted(wanted_task - found_task)]
    return problems
