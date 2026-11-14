# Dataset licence audit (ALWABP wee-mag/57, ALWABP tonge/11, O\*NET)

**Date:** 2026-11-15
**Scope:** can the generated synthetic CSV files be published on public GitHub?
**Status:** research complete; **no file was changed, committed, pushed or deleted** for this audit, and the database, Prisma files and datasets were not touched.
**Caveat:** this is a technical and documentary review by the project team's AI assistant, **not legal advice**. Where the evidence runs out, this report says so rather than filling the gap. Final redistribution decisions belong to the team and, if needed, the supervisor or the university.

---

## 1. Verdict

| Source | Class | One-line reason |
| --- | --- | --- |
| ALWABP `wee-mag/57` (primary) | **PERMISSION REQUIRED** | Repository has no licence; default copyright applies. Instance data also embeds older SALBP task times whose rights holder is not identified. |
| ALWABP `tonge/11` (test fixture) | **PERMISSION REQUIRED** | Same repository, same situation. |
| SALBP task times and precedence graphs underneath both instances | **UNVERIFIED** | No source I could read names the original publisher or terms. |
| O\*NET (codes and Task IDs used for process naming) | **VERIFIED**, subject to conditions | CC BY 4.0 for the downloadable O\*NET Database. Attribution, licence link and change notice are required. |
| HR file `archive.zip` | **UNVERIFIED**, not used | Not used by the pipeline; keep excluded. |

**Generated CSVs (13):** 8 contain nothing from either source and are publishable on the evidence; 1 is weakly affected; **4 are derived from ALWABP and must stay local** until permission arrives or the data is regenerated independently (section 5).

---

## 2. How each source was used (traced from the code)

| Source | What the pipeline reads | What it computes | Where it ends up |
| --- | --- | --- | --- |
| ALWABP `wee-mag/57` (75 tasks, 19 workers), read in place from `raw/ALWABP-main.zip` | Per-task, per-worker processing times (`Inf` = cannot perform) and precedence pairs (`scripts/alwabp.py`) | Mean time per task, then a balanced split of the 75 tasks into 10 blocks (`grouping.py`); development candidacy (>= 75% of a block's tasks feasible); **speed rank of each worker inside each block** | Competency levels and targets (`generate.py` `quota_levels`, `assign_c3`): the top-ranked candidates per process become level 3 or 4. Certification and restriction rows and the designed test cases are then assigned to employees chosen through those ranks. `provenance.csv` records instance, worker index, task range, speed rank and candidacy per pair. |
| ALWABP `tonge/11` (70 tasks, 10 workers) | Same reader | Task counts, feasible-task counts and candidacy per worker and block (`tonge_fixture.py`) | `fixtures/tonge11_structure.csv` and 80 `fixture_tonge11_pair` rows in `provenance.csv`. No competency data is generated from it. |
| O\*NET (`occupation_data.csv`, `task_statements.csv`) | Only checks that 10 SOC codes and 10 Task IDs exist (`scripts/onet.py`) | Nothing computed | The 10 codes and Task IDs appear in `provenance.csv` (process rows), `scripts/config.py` and `docs/dataset-mapping.md`. **No O\*NET text is copied anywhere**: the process names in `process.csv` are the team's own generic wording. |

The code and its docstrings state that processing times are never written to any output. I confirmed that none of the 12 seed CSVs has a time column; the derived quantities listed above (ranks, block boundaries, candidacy flags, feasible counts) are the only source-dependent content.

---

## 3. ALWABP

### 3.1 Identity and publishers

| Item | Finding | Evidence |
| --- | --- | --- |
| Repository | `https://github.com/mrpritt/ALWABP`, owner Marcus Ritt (UFRGS), public, created 2023-05-03, last push 2025-08-29, 0 forks | GitHub API (fetched 2026-11-15) |
| Described as | "Online supplement to *A heuristic and a branch-and-bound algorithm for the assembly line worker assignment and balancing problem*", Borba and Ritt, Comput. Oper. Res. 45:87-96, 2014, DOI 10.1016/j.cor.2013.12.002 | API description; README (also read inside our local zip) |
| Who created the instances | **Chaves, Miralles and Lorena (2007)**, not Borba and Ritt. README: "The instances proposed by Chaves et al. (2007)". Paper, Section 6.1: "A set of 320 test instances has been proposed by Chaves et al. 2007." | README; arXiv 1308.0299, Section 6.1 (verbatim) |
| Chaves et al. 2007 | "Clustering Search Approach for the Assembly Line Worker Assignment and Balancing Problem", Proc. 37th Int. Conf. on Computers and Industrial Engineering, pp. 1469-1478 | Reference list (summary-level) and a search result; full text not read |
| Our instances | `wee-mag/57`: 75 tasks, 19 workers; `tonge/11`: 70 tasks, 10 workers | `data/instances.csv` in the repository (verbatim row), matches our zip |

### 3.2 Licence evidence

| Check | Result |
| --- | --- |
| LICENSE / COPYING file in the repository root | **None.** Root contains `data`, `instances`, `CITATION.bib`, `README.md`; `.../blob/main/LICENSE` returns 404. Our local zip also has no licence file. |
| GitHub licence detection | `license: null`; `/license` endpoint 404 |
| README or `instances/` folder terms | **None.** The only statement is the "How to cite" BibTeX block. |
| Author's website | `ritt-home.net` lists the repository under "online supplements" with no terms. The wiki footer says wiki content is CC BY-NC-SA 4.0 "unless stated otherwise"; that covers the wiki, and nothing says it applies to the GitHub repository, so it is **not relied on**. |
| Paper | arXiv 1308.0299 carries "arXiv.org perpetual non-exclusive license" for the paper text. This says nothing about the instance files. |
| Legal default | GitHub's own documentation: without a licence the author retains all rights and others may not copy, distribute or make derivative works; public visibility is not permission. See [GitHub Docs: Licensing a repository](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/licensing-a-repository) and [choosealicense.com/no-permission](https://choosealicense.com/no-permission/). |

### 3.3 The upstream problem

Section 6.1 of the paper (verbatim): the instances "are based on the SALBP instances Heskia ..., Roszieg ..., Wee-mag ..., and Tonge ...", and "The first worker of each instance executes task t in time p_t of the corresponding SALBP instance, and the remaining workers have an execution time randomly selected in the interval [1, p_i] (low variability) or [1, 2p_i] (high variability)."

Consequences:

- Each instance file contains **earlier SALBP data** (the first worker's times are the original task times; the precedence graph is the original one). So the ALWABP repository is itself a derivative, and its owner may not be the only rights holder.
- The paper gives **no citation or publisher** for those four SALBP sets, and no statement about where the instances can be downloaded or on what terms.
- Armin Scholl's SALBP site (`assembly-line-balancing.de`) was checked: its 1993 benchmark page does not mention Wee-mag or Tonge, and its site-wide legal notice says "copyright of Armin Scholl. All rights reserved" with downloads for private, non-commercial use. Nothing shows that site is the source of these two sets, so it is **not** treated as the rights holder here. This remains open.

### 3.4 Rights summary

| Right | Status |
| --- | --- |
| Academic use (reading the data locally for the FYP) | Reasonable and customary for a published benchmark supplement, but **not granted in writing** |
| Modification and transformation | **Not granted** (no licence) |
| Redistribution of the instance files | **Not granted.** Do not publish `raw/ALWABP-main.zip` or any instance file. |
| Publication on public GitHub | **Not granted** |
| Effect on our derived CSVs | See section 5. The licence is silent, so default copyright applies to whatever is a copy or adaptation of protected material. A deterministic rank or block statistic is a long way from copying an instance, which makes the risk low, but "low" is not "cleared". Source-identifying files (`provenance.csv`) are the weakest case. |

**Classification: PERMISSION REQUIRED** (both `wee-mag/57` and `tonge/11`); the SALBP layer beneath them is **UNVERIFIED**.

---

## 4. O\*NET

### 4.1 Licence evidence (from `https://www.onetcenter.org/license_db.html`, fetched 2026-11-15)

| Item | Finding |
| --- | --- |
| Licence | **Creative Commons Attribution 4.0 International (CC BY 4.0)** for the downloadable O\*NET Database files ("Except as noted below ..."). Page title at retrieval: "O\*NET 31.0 Database Content License" (an earlier search snippet showed 30.2; the terms are the same). |
| Conditions | Credit the O\*NET Database and USDOL/ETA as the original source; **link to the licence**; **indicate where changes were made**. |
| Required credit (verbatim use) | "This page includes information from the O\*NET [version] Database by the U.S. Department of Labor, Employment and Training Administration (USDOL/ETA). Used under the CC BY 4.0 license. O\*NET(R) is a trademark of USDOL/ETA." |
| Added for modified use | "[Your name or company] has modified all or some of this information. USDOL/ETA has not approved, endorsed, or tested these modifications." |
| Version in credit | Required form: "O\*NET 31.0 Database", not "O\*NET Database". Earlier versions may be used under this licence. |
| Trademark | Use "O\*NET" as an adjective ("the O\*NET database"), display the trademark symbol, never possessive or plural. |
| Not covered | Career Exploration Tools and other website content have separate licences. Third-party content in Web Services data is licensed separately. |
| Commercial use, redistribution | Permitted by CC BY 4.0 itself; the page makes no separate statement. |
| Official contact for permissions | **Not found.** Only a generic "Contact Us" page and an optional developer registration form. Permission is not needed under CC BY 4.0. |

### 4.2 Version and file-origin verification (completed 2026-11-15)

Three independent lines of evidence confirm the exact release:

| Evidence | Finding |
| --- | --- |
| **Windows Zone.Identifier ADS** on each raw CSV | All six came from `https://www.onetcenter.org/dl_files/database/db_31_0_csv/<file>.csv`, referred from `https://www.onetcenter.org/database.html`. Downloaded 2026-11-09, 17:47–18:08. |
| **SHA-256 comparison** against official 31.0 CSVs downloaded fresh into the scratchpad | All six files are **byte-identical** to the official `db_31_0_csv` distribution. |
| **Date column ranges + release calendar** | Newest rows are dated 08/2026 (4,245 in `task_statements`, 14,514 in `work_activities`). The 30.3 release (May 2026) cannot contain August 2026 rows; 31.0 (August 2026) can and does. CSV format starts at 30.3; no release between 30.3 and 31.0 precedes 08/2026. |

**Version: O\*NET 31.0 Database, August 2026.** The O\*NET Resource Center confirms 31.0 is the current production release (`https://www.onetcenter.org/db_releases.html`).

**File-name origin resolved.** `essential_skills.csv` and `transferable_skills.csv` are the official O\*NET file names served from `onetcenter.org`; they are not from a third-party mirror. The earlier concern (section 4.2, point 2) is closed.

**What we use is small.** Only 10 SOC codes and 10 Task IDs, as identifiers. The branch already on GitHub contains these identifiers (`datasets/scripts/config.py`, `docs/dataset-mapping.md`) and **no O\*NET titles, descriptions or task text**.

**Classification: VERIFIED (CC BY 4.0), attribution required.** The confirmed attribution statement is in section 6 below.

---

## 5. The 13 generated seed CSVs

| # | File | Rows | Depends on ALWABP data? | Evidence | Recommendation |
| --- | --- | ---: | --- | --- | --- |
| 1 | `role.csv` | 3 | No | Fixed FYP1 roles | **Push-eligible** |
| 2 | `app_user.csv` | 2 | No | Two test accounts, no password | **Push-eligible** |
| 3 | `department.csv` | 1 | No | "Pilot Assembly Area (synthetic)" | **Push-eligible** |
| 4 | `constraint_rule.csv` | 10 | No | Designed rules from FYP1 constraints | **Push-eligible** |
| 5 | `workstation.csv` | 10 | No | Names `WS-P01`..`WS-P10` | **Push-eligible** |
| 6 | `process.csv` | 10 | No (names, minimums, criticality come from the fixed scenario table in `config.py`) | Generic names; no O\*NET text | **Push-eligible** (add the O\*NET credit anyway) |
| 7 | `operational_need.csv` | 60 | No | `build_need` uses only its own seeded random stream | **Push-eligible** |
| 8 | `employee.csv` | 19 | Only the row count (19 = workers in the instance), a bare fact | Names are "Operator 01".."19" | **Push-eligible** (your call on the count) |
| 9 | `employee_availability.csv` | 114 | **Indirectly, weakly** | Background rows are pure seeded randomness; only the few designed rows land on employees picked through the ALWABP ranking | **Hold** (low risk; release with 1-8 only if you accept the indirect link) |
| 10 | `competency.csv` | 190 | **Yes, directly** | Levels and targets come from speed rank and candidacy | **Exclude** |
| 11 | `competency_assessment.csv` | 190 | **Yes, directly** | Copies the levels in #10 | **Exclude** |
| 12 | `employee_process_eligibility.csv` | 44 | **Yes** | Certified status goes to the top-ranked quota members; restrictions are placed on rank-selected pairs | **Exclude** |
| 13 | `provenance.csv` | 790 | **Yes, explicitly** | Cites instance, worker index, task range, speed rank, candidacy, plus the 80 `tonge/11` pair rows | **Exclude** |

Also excluded: all 6 `datasets/fixtures/*.csv` (rank-resolved cases, `tonge11_structure.csv`), `datasets/processed/*`, and `datasets/raw/*`.

**Practical effect.** `prisma/seed.ts` loads all 12 entity files, and `competency` needs the others, so publishing files 1-8 alone does **not** let teammates run `pnpm db:seed`. The legal question and the usability question have different answers; the team should decide whether a partial release is worth it.

**Already public.** The pushed branch contains (a) the Python pipeline, which names the instances but holds none of their data, (b) O\*NET identifiers (fine under CC BY with credit), and (c) documentation that mentions a few derived facts (for example the employee chosen for case CV-N1 in decision D-23, and aggregate coverage counts). I judge (c) very low risk and do not recommend removing it.

---

## 6. Attribution required

**O\*NET** (confirmed O\*NET 31.0 Database; add to `README.md` and `datasets/README.md`):

> This project uses O\*NET® occupation codes and Task IDs from the O\*NET 31.0 Database by the U.S. Department of Labor, Employment and Training Administration (USDOL/ETA), used under the [CC BY 4.0 license](https://creativecommons.org/licenses/by/4.0/). O\*NET® is a trademark of USDOL/ETA. The FYP2 Group 12 team has modified all or some of this information: only identifiers are used (10 O\*NET-SOC codes and 10 Task IDs, listed in `docs/dataset-mapping.md`), no O\*NET text is reproduced, and the process names are the team's own. USDOL/ETA has not approved, endorsed, or tested these modifications.

**ALWABP** (cite even though no licence demands it; keep the existing note and add permission wording once granted):

> Instances: L. M. Borba and M. Ritt, "A heuristic and a branch-and-bound algorithm for the assembly line worker assignment and balancing problem", Computers & Operations Research 45:87-96, 2014, DOI 10.1016/j.cor.2013.12.002; instances proposed by A. A. Chaves, C. Miralles and L. A. N. Lorena (2007). Generated data is synthetic and not HICOM Engineering data.

---

## 7. Files safe to push versus excluded

| Safe to push now (on this evidence) | Keep excluded |
| --- | --- |
| Already pushed: pipeline scripts, documentation, schema, migrations, ERD | `datasets/raw/*` (ALWABP zip, O\*NET CSVs, HR file) |
| Optional, with your approval: seed files 1-8 above (`role`, `app_user`, `department`, `constraint_rule`, `workstation`, `process`, `operational_need`, `employee`) plus the O\*NET credit | Seed files 10-13: `competency`, `competency_assessment`, `employee_process_eligibility`, `provenance` |
| | `employee_availability.csv` (hold, section 5) |
| | `datasets/fixtures/*.csv`, `datasets/processed/*` |
| | `.env`, `FYP1_REQUIREMENTS_SUMMARY.md`, `fyp1-files/` (unchanged from the earlier decision) |

`.gitignore` currently ignores all of `datasets/seed/` (decision D-24). Releasing files 1-8 would need a `.gitignore` change, which is not made here.

---

## 8. Plan B: independently generated data (if permission is refused or never arrives)

No change to the FYP1 objectives, the 19-table design or the migrations is needed. The database consumes only competency levels, availability, need and constraints, none of which is tied to ALWABP by design.

1. Write `datasets/scripts/synthetic_instance.py` that returns the same `Instance` structure `alwabp.py` returns (75 tasks, 19 workers, per-task per-worker times with some infeasible pairs, precedence pairs). Draw every number from the project's own seeded streams (`random.Random("20261110/...")`). Reproducing the **published method** (a base time per task and other workers drawn from a range, 10 to 20% infeasible) is fine; reuse of the original base times is not.
2. Point `config.py` (`PRIMARY_INSTANCE`, `TEST_INSTANCE`) at the new generator. `grouping.py`, `generate.py`, `fixtures.py`, `export.py` and the validators stay unchanged.
3. Optionally drop O\*NET identifiers from `provenance.csv`, or keep them under the credit above (they are CC BY).
4. Re-run the pipeline. The scenario design (3 below, 2 at, 5 above minimum coverage) and checks V1-V10 are rule-driven and should pass again, but **the resulting numbers will differ**, so the local database would have to be re-seeded and the documentation numbers (employee 12, and similar) updated. That needs your explicit approval and is not done here.
5. Then all 13 files, the fixtures and `provenance.csv` could be published, because nothing in them would derive from third-party data.

Effort is modest (one new module plus one validation run) and risk is low; the cost is losing the traceable link to a published benchmark, which the FYP1 text does not require.

---

## 9. Who to contact

| Priority | Person | Why | Verified contact |
| --- | --- | --- | --- |
| **1** | **Marcus Ritt**, Departamento de Informática Teórica, Instituto de Informática, UFRGS, Porto Alegre, Brazil. Owner of `mrpritt/ALWABP`, co-author of the 2014 paper | Controls the repository, can add a licence, and is the best route to the instance authors | Email **mrpritt@inf.ufrgs.br** (printed on the arXiv paper; also shown, obfuscated, on `https://ritt-home.net/`). Phone +55 (51) 3308-6818. GitHub: `https://github.com/mrpritt`. |
| 2 | Leonardo M. Borba, co-author | Same paper | `lmborba@inf.ufrgs.br` appears only on the 2013 preprint; **not confirmed current** |
| 3 | A. A. Chaves, C. Miralles, L. A. N. Lorena | Created the 320 instances (2007) | **No contact verified.** Find current addresses through the publisher record or ORCID if Ritt cannot answer. |
| 4 | Armin Scholl (SALBP data) | Only if Ritt says the base times come from his benchmark | Contact form at `https://assembly-line-balancing.de/home/contact/` (no address shown on that page) |
| n/a | O\*NET | Not needed (CC BY 4.0) | Not applicable |

### Draft message to Marcus Ritt

> Subject: Permission request: use of ALWABP instances (wee-mag/57, tonge/11) in a student project
>
> Dear Professor Ritt, we are final-year students (FYP2, CCC3013, Group 12) building a job-rotation and skill-development planner. We used instances wee-mag/57 and tonge/11 from your repository `mrpritt/ALWABP` only to rank 19 synthetic workers within 10 synthetic process blocks; we generated entirely synthetic employee data from that ranking. The repository has no licence file, so we have not published anything derived from it. Could you tell us: (1) whether we may publish our generated synthetic data (competency levels and a provenance table citing instance, worker index, task range and rank) on a public GitHub repository, with full citation of Borba and Ritt (2014) and Chaves et al. (2007); (2) whether the instances carry other terms, or whether their base task times come from a third party we should also credit; and (3) whether you could add a licence or terms note to the repository. Thank you for your time. [Names, supervisor name, repository link]

---

## 10. Remaining actions for you

1. **Send the message above to Prof. Ritt** (cc your supervisor). Keep the reply; it is the evidence this audit lacked.
2. **Record the O\*NET release number and download date** from your own download (or re-download from `onetcenter.org/database.html`) and tell me so the credit line can be completed and added.
3. **Decide the interim policy:** keep D-24 as is (nothing from `datasets/seed/` published), or approve releasing files 1-8 only.
4. **Set a deadline for the reply** (for example two weeks). If there is no answer or the answer is no, approve Plan B (section 8).
5. **Ask your supervisor** whether the university requires its own sign-off for publishing data derived from third-party benchmarks.
6. **When any of this changes**, update decisions D-24 and O-03 in `docs/decisions.md` (not done in this audit).

---

## 11. Evidence log and limits

| Source | Retrieved | Quality |
| --- | --- | --- |
| `github.com/mrpritt/ALWABP` page, `api.github.com/repos/mrpritt/ALWABP` and `/license`, `.../blob/main/LICENSE` | 2026-11-15 | Page text and API JSON; licence endpoints 404 |
| Local `raw/ALWABP-main.zip` README and CITATION.bib | 2026-11-15 | Read directly, nothing extracted |
| `raw.githubusercontent.com/.../data/instances.csv` | 2026-11-15 | Verbatim rows |
| arXiv 1308.0299 (ar5iv HTML), Sections 1-6.1 | 2026-11-15 | **Verbatim** for 6.1; bibliography and licence line **only summarised** |
| `onetcenter.org/license_db.html`, `license_agreements.html`, `license.html` | 2026-11-15 | Page text, short verbatim quotes |
| `ritt-home.net` (home, online supplements, metalibrary) | 2026-11-15 | Verbatim fragments; email is obfuscated by script |
| `assembly-line-balancing.de` (home, 1993 benchmark page, contact, legal notice) | 2026-11-15 | Verbatim fragments |
| GitHub Docs and choosealicense.com | 2026-11-15 | Search-result summaries of the cited pages |

**Not verified:** the full text of Chaves et al. (2007); any current contact for Chaves, Miralles, Lorena or Borba; the original publishers of the Wee-mag and Tonge task data; the exact O\*NET release of our files; `www.inf.ufrgs.br/algopt` (returned 403); the PDF copies saved by the fetch tool could not be text-extracted here, so they were not used. Two page-reading helpers returned model summaries for some sections; wherever a conclusion rests on a summary, that is stated above, and the key facts about the instance construction come from verbatim text.
