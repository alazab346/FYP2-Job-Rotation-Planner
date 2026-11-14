"""Designed fixture slots, availability overrides and the 24 constraint-test cases.

Source: docs/dataset-mapping.md sections 7.4, 9.2 and 9.3. Slots are resolved in the
order listed here. Every check semantic is a provisional proposal (P-10), not HICOM policy.
"""

# Learner groups. One group = one designed learner pair (employee, process).
# kind: C6 = designed development case, R = operational-restriction set (target = current + 1).
# procs: candidate destination processes, tried in this order.
GROUPS = [
    dict(id="X1P", kind="C6", procs=[5], level=2, target=3, cert="certified", restricted=False,
         rotation=False, nowhere=False, trainer_proc=5, shift="same", months=["2027-01"]),
    dict(id="X1N1", kind="C6", procs=[5], level=2, target=3, cert="pending", restricted=False,
         rotation=False, nowhere=False, trainer_proc=5, shift="same", months=["2027-01"]),
    dict(id="X1N2", kind="C6", procs=[5], level=2, target=3, cert="not_certified", restricted=False,
         rotation=True, nowhere=True, trainer_proc=None, shift=None, months=["2027-01"]),
    dict(id="X1C", kind="C6", procs=[9], level=3, target=3, cert="pending", restricted=False,
         rotation=False, nowhere=False, trainer_proc=None, shift=None, months=[]),
    dict(id="RN1", kind="R", procs=[8], level=2, target=3, cert=None, restricted=True,
         rotation=True, nowhere=False, trainer_proc=None, shift=None, months=["2027-01"]),
    dict(id="RP1", kind="C6", procs=[8], level=2, target=3, cert=None, restricted=False,
         rotation=True, nowhere=False, trainer_proc=None, shift=None, months=["2027-01"]),
    dict(id="RC", kind="R", procs=[3], level=3, target=4, cert=None, restricted=True,
         rotation=False, nowhere=False, trainer_proc=None, shift=None, months=[]),
    dict(id="PRN", kind="C6", procs=[8], level=1, target=2, cert=None, restricted=False,
         rotation=True, nowhere=False, trainer_proc=8, shift="same", months=["2027-01"]),
    dict(id="AVN", kind="C6", procs=[10], level=2, target=3, cert=None, restricted=False,
         rotation=False, nowhere=False, trainer_proc=10, shift="same", months=["2027-01", "2027-02"]),
    dict(id="AVP", kind="C6", procs=[10], level=2, target=3, cert=None, restricted=False,
         rotation=True, nowhere=True, trainer_proc=10, shift="same", months=["2027-02"]),
    dict(id="CVN", kind="C6", procs=[1, 8, 10], level=2, target=3, cert=None, restricted=False,
         rotation=True, nowhere=False, trainer_proc=None, shift=None, months=["2027-01"], special="cvn"),
    dict(id="CVP", kind="C6", procs=[1, 8, 10], level=2, target=3, cert=None, restricted=False,
         rotation=True, nowhere=False, trainer_proc=None, shift=None, months=["2027-01"], special="cvp"),
    dict(id="SHN", kind="C6", procs=[6], level=2, target=3, cert=None, restricted=False,
         rotation=False, nowhere=False, trainer_proc=6, shift="diff", months=["2027-03"]),
    dict(id="SHP", kind="C6", procs=[6], level=2, target=3, cert=None, restricted=False,
         rotation=False, nowhere=False, trainer_proc=6, shift="same", months=["2027-03"]),
    dict(id="MTA", kind="C6", procs=[2], level=2, target=3, cert=None, restricted=False,
         rotation=False, nowhere=False, trainer_proc=2, shift="same", months=["2027-04", "2027-05"]),
    dict(id="MTB", kind="C6", procs=[7], level=2, target=3, cert=None, restricted=False,
         rotation=True, nowhere=False, trainer_proc=None, shift=None, months=["2027-01"]),
    # Remaining members of the restricted set R (no fixture case refers to them).
    dict(id="RX1", kind="R", procs=[10], level=2, target=3, cert=None, restricted=True,
         rotation=False, nowhere=False, trainer_proc=None, shift=None, months=[]),
    dict(id="RX2", kind="R", procs=[1], level=2, target=3, cert=None, restricted=True,
         rotation=False, nowhere=False, trainer_proc=None, shift=None, months=[]),
    dict(id="RX3", kind="R", procs=[8], level=1, target=2, cert=None, restricted=True,
         rotation=False, nowhere=False, trainer_proc=None, shift=None, months=[]),
    dict(id="RX4", kind="R", procs=[10], level=1, target=2, cert=None, restricted=True,
         rotation=False, nowhere=False, trainer_proc=None, shift=None, months=[]),
]

# Designed availability rows: (group id, or "trainer:<process>"), month, status.
AVAILABILITY_DESIGN = [
    ("AVN", "2027-02", "unavailable"),
    ("AVP", "2027-02", "partial"),
    ("trainer:2", "2027-04", "unavailable"),
]

# The 24 documented cases. type: feasibility | coverage_count | selection_limit.
# target: the single constraint the case is meant to exercise. trainer_proc: process whose
# trainer is used (None = no trainer). dep: provisional policy the expected result depends on.
CASES = [
    dict(id="X1-P1", group="X1P", type="feasibility", target="certification", action="training",
         trainer_proc=5, month="2027-01", expected="PASS", dep="P-10; U-14"),
    dict(id="X1-N1", group="X1N1", type="feasibility", target="certification", action="training",
         trainer_proc=5, month="2027-01", expected="FAIL", dep="P-10; U-14"),
    dict(id="X1-N2", group="X1N2", type="feasibility", target="certification", action="rotation",
         trainer_proc=None, month="2027-01", expected="FAIL", dep="P-10"),
    dict(id="X1-C", group="X1C", type="coverage_count", target="qualified_backup_count", action="",
         trainer_proc=None, month="", expected="FAIL", dep="P-01; U-02"),
    dict(id="R-N1", group="RN1", type="feasibility", target="restriction", action="rotation",
         trainer_proc=None, month="2027-01", expected="FAIL", dep="P-10"),
    dict(id="R-P1", group="RP1", type="feasibility", target="restriction", action="rotation",
         trainer_proc=None, month="2027-01", expected="PASS", dep="P-10"),
    dict(id="R-C", group="RC", type="coverage_count", target="qualified_backup_count", action="",
         trainer_proc=None, month="", expected="FAIL", dep="P-01; U-02"),
    dict(id="PR-N1", group="PRN", type="feasibility", target="prerequisite", action="rotation",
         trainer_proc=None, month="2027-01", expected="FAIL", dep="P-10"),
    dict(id="PR-P1", group="RP1", type="feasibility", target="prerequisite", action="rotation",
         trainer_proc=None, month="2027-01", expected="PASS", dep="P-10"),
    dict(id="PR-P2", group="PRN", type="feasibility", target="prerequisite", action="training",
         trainer_proc=8, month="2027-01", expected="PASS", dep="P-10 (prerequisite applies to rotation only)"),
    dict(id="AV-N1", group="AVN", type="feasibility", target="availability", action="training",
         trainer_proc=10, month="2027-02", expected="FAIL", dep=""),
    dict(id="AV-P1", group="AVN", type="feasibility", target="availability", action="training",
         trainer_proc=10, month="2027-01", expected="PASS", dep=""),
    dict(id="AV-P2", group="AVP", type="feasibility", target="availability", action="training",
         trainer_proc=10, month="2027-02", expected="PASS", dep="U-05 (partial allows training)"),
    dict(id="AV-N2", group="AVP", type="feasibility", target="availability", action="rotation",
         trainer_proc=None, month="2027-02", expected="FAIL", dep="U-05 (partial blocks rotation)"),
    dict(id="CV-N1", group="CVN", type="feasibility", target="coverage_release", action="rotation",
         trainer_proc=None, month="2027-01", expected="FAIL", dep="P-05; U-09"),
    dict(id="CV-P1", group="CVP", type="feasibility", target="coverage_release", action="rotation",
         trainer_proc=None, month="2027-01", expected="PASS", dep="P-05; U-09"),
    dict(id="SH-N1", group="SHN", type="feasibility", target="shift", action="training",
         trainer_proc=6, month="2027-03", expected="FAIL", dep="P-06; U-09"),
    dict(id="SH-P1", group="SHP", type="feasibility", target="shift", action="training",
         trainer_proc=6, month="2027-03", expected="PASS", dep="P-06; U-09"),
    dict(id="MT-N1", group="MTA", type="feasibility", target="mentor", action="training",
         trainer_proc=2, month="2027-04", expected="FAIL", dep=""),
    dict(id="MT-P1", group="MTA", type="feasibility", target="mentor", action="training",
         trainer_proc=2, month="2027-05", expected="PASS", dep=""),
    dict(id="MT-N2", group="MTB", type="feasibility", target="mentor", action="training",
         trainer_proc=None, month="2027-01", expected="FAIL", dep="U-13 (no internal trainer)"),
    dict(id="MT-P2", group="MTB", type="feasibility", target="mentor", action="rotation",
         trainer_proc=None, month="2027-01", expected="PASS", dep="P-10 (rotation needs no trainer)"),
    dict(id="LM-N1", group=None, type="selection_limit", target="action_limit", action="selection",
         trainer_proc=None, month="2027-06", expected="FAIL", dep="HICOM placeholder (action limit)"),
    dict(id="LM-P1", group=None, type="selection_limit", target="action_limit", action="selection",
         trainer_proc=None, month="2027-06", expected="PASS", dep="HICOM placeholder (action limit)"),
]

# Human-readable selection rule per group, copied into constraint_cases.csv.
SELECTION_RULE = {
    "X1P": "highest-ranked candidate pair below quota; same shift as trainer; unused",
    "X1N1": "highest-ranked candidate pair below quota; same shift as trainer; unused",
    "X1N2": "highest-ranked candidate pair below quota; qualified nowhere; unused",
    "X1C": "highest-ranked candidate pair below quota; unused",
    "RN1": "highest-ranked candidate pair below quota; rotation condition; unused",
    "RP1": "highest-ranked candidate pair below quota; rotation condition; unused",
    "RC": "highest-ranked candidate pair below quota; unused",
    "PRN": "highest-ranked candidate pair below quota; rotation condition; same shift as trainer",
    "AVN": "highest-ranked candidate pair below quota; same shift as trainer",
    "AVP": "highest-ranked candidate pair below quota; qualified nowhere; same shift as trainer",
    "CVN": "level-3 member of the quota of CV_RELEASE_SOURCE (process 3, at minimum); qualified elsewhere only in above-minimum processes; destination 1, 8, 10",
    "CVP": "qualified only in above-minimum processes (at least one); destination 1, 8, 10",
    "SHN": "highest-ranked candidate pair below quota; different shift from trainer",
    "SHP": "highest-ranked candidate pair below quota; same shift as trainer",
    "MTA": "highest-ranked candidate pair below quota; same shift as trainer",
    "MTB": "highest-ranked candidate pair below quota; rotation condition",
}
