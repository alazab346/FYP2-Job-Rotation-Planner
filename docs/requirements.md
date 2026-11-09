# Requirements

Authoritative source: FYP1 report (`fyp1-files/CCC3013_Group12_Project_Report_pdf.pdf`), chapter 3.2. This page is a short working summary; where it differs from the report, the report wins.

## Actors (report Table 3.2)

| Actor | Responsibilities |
| --- | --- |
| Administrator | User accounts and roles; department, employee, process and workstation master data; scoring parameters; hard-constraint rules and their feasibility inputs. Provisional logical role pending HICOM. |
| Supervisor | Competency assessments and target levels; skill-gap, coverage and backup-risk review; monthly recommendations; approve / modify / reject; execution and reassessment. Provisional logical role pending HICOM. |
| Employee | Self-service account linked to an existing employee record; own profile, current/target competency, gaps, approved actions and history. Own records only. |

## Modules (report Table 3.3, FR-1 to FR-45)

Authentication & Access Control, Master Data, Employee Self-Service, Competency Management, Gap & Coverage Analysis, Priority Scoring, Constraint Filtering, Recommendation Planning, Supervisor Decision, Execution & Reassessment, Reporting.

The PDF table text extracts with misaligned rows, so verify the exact FR-to-module mapping against the PDF before building a traceability matrix.

## Non-functional requirements (report Table 3.4)

NFR-1 web-browser access, NFR-2 explainability/traceability, NFR-3 security (role-based, Employee own records), NFR-4 data integrity, NFR-5 usability, NFR-6 performance (no numeric thresholds), NFR-7 maintainability (separable modules).

## Required outputs

Skill heatmap, individual training-gap view, process backup-risk view, monthly training and job-rotation recommendation view, progress dashboard.

## Traceability

Reference FR/NFR IDs in commits, pull requests, tests and docs (for example `FR-31`). A full FR/NFR-to-code-and-test matrix is still to be built.
