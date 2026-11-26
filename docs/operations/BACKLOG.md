# Phase 4 engineering backlog

Created in Phase 4A (2026-11-25). Not mirrored to GitHub Issues. "Blocks" = blocks staging (S) and/or production (P).

| ID | Severity | Item | Impact | Evidence | Recommended action | Blocks |
|---|---|---|---|---|---|---|
| R-01 | High | CI changes not yet observed on GitHub | Workflow errors would surface only on the first PR (secret-scan allowlist, container job) | No GitHub access from the dev machine | Open the Phase 4A PR, fix the first run, then require the checks on `main` | S, P |
| R-02 | High | No real backup/restore drill | Recovery time and correctness unknown | `restore.sh` tested only for refusals | Approve a throwaway database for one drill; repeat on staging | P |
| R-03 | Medium | Logout clears the cookie but does not revoke the JWT | A copied token stays valid up to 8 h | `routes/auth.ts` logout; final review 2026-11-26 | **Implemented; migration 0012 applied to `planner_test` only (13 session tests pass).** `planner`, `planner_smoke` and staging need separate approval and a backup. Without the table: legacy mode outside production; production refuses to start (`docs/operations/SESSIONS.md`) | P (until applied) |
| R-04 | Medium | Rate limiter is in memory, per process | Limits reset on restart and do not add up across instances | `middleware/rate-limit.ts` | Keep one instance for the pilot; before scaling out use a shared store (PostgreSQL table, or Redis if one exists) | P (if scaled) |
| R-05 | Resolved | Per-user API limit | — | `middleware/rate-limit.ts` `apiRateLimit`, `production-security.test.ts` | 600 requests/min per user (configurable) since the final review | — |
| R-06 | Resolved | Signed-in pages under the production CSP | — | Final review: 24 signed-in page visits + a dialog, all roles, 0 violations | Re-check once on staging (real hostnames) | — |
| R-16 | Low | Administrator cannot print the full report | The printable report needs competency and gap data, which the Administrator role may not view; it now explains this instead of crashing (fixed in the final review) | `PrintReportPage.tsx` | Accept (policy), or a reduced Administrator report without per-employee data | — |
| R-07 | Medium | Container image never built locally | Build-time surprises possible | Docker not installed | First CI `container` run; or build on a machine with Docker | S |
| R-08 | Low | CSP needs `style-src 'unsafe-inline'` and Google Fonts | Weaker style isolation; third-party request reveals visits to Google | `vite.config.ts` | Self-host DM Sans/Manrope (e.g. @fontsource) and drop the Google origins | — |
| R-09 | Low | Moderate advisory: minimatch via `shadcn` (a CLI listed as a runtime dependency) | Build tooling only; not in the bundle | `pnpm audit` | Move `shadcn` to devDependencies; update when patched | — |
| R-10 | Low | New permission keys are not granted on existing databases | Upgrades may need manual grants | D-34, decisions "Pre-PR cleanup" | Additive grant of brand-new keys on first sight | — |
| R-11 | Low | Printable report page 7 mostly empty | Cosmetic | Phase 3 report review | Allow the Execution section to share page 6 when space permits | — |
| R-12 | Low | bcrypt cost 10 | Meets the common minimum; higher costs slow brute force further | `lib/accounts.ts` | Raise to 12 after measuring sign-in latency on the host | — |
| R-13 | Low | Session cookie without the `__Host-` prefix | Prefix would forbid sub-domain cookie injection | `lib/session.ts` | Rename to `__Host-jrp_session` in production (signs everyone out once) | — |
| R-14 | Low | No per-account lockout | Distributed guessing across many IPs is limited only per IP | `routes/auth.ts` | Add a per-account failure counter with gradual delay | — |
| R-15 | Low | Metrics are in-process only | Reset on restart; no history | `lib/metrics.ts` | Scrape `/api/metrics` or derive from logs on the chosen host | — |
| F-01 | Future | Audit-log retention policy and export | Compliance questions later | — | Define retention with HICOM before real data | — |
| F-02 | Future | Real HICOM data onboarding | Requires data-protection review | Synthetic data only so far | Owner approval, anonymisation review, import procedure | P |
| F-03 | Future | Automatic deployments | Currently manual by design | `release-candidate.yml` | Add the deploy step for the chosen host behind the `staging`/`production` environments | — |

Resolved in Phase 4A: public registration enabled by default; mock credentials in production bundles; missing
security headers and CSP; unconfigured proxy trust; non-structured logs; liveness-only health check; 500 on oversized
bodies (now 413); no production config validation; no container or backup tooling; CI without audit, secret scan,
bundle check or container verification.
