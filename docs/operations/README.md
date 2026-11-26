# Operations (Phase 4A)

Production readiness documentation for the Job Rotation & Multi-Skill Development Planner. Everything here is
implemented and tested locally unless a document says otherwise; **no staging or production environment exists yet.**

| Document | Contents |
|---|---|
| [SECURITY.md](SECURITY.md) | Security architecture, registration policy, RBAC, headers/CSP, mock-mode protection, 20-point checklist |
| [CONFIGURATION.md](CONFIGURATION.md) | Every environment variable, production rules, origins and cookies, time zone |
| [CONTAINER.md](CONTAINER.md) | API Dockerfile, targets, runtime design, graceful shutdown |
| [STAGING_DEPLOYMENT.md](STAGING_DEPLOYMENT.md) | Staging architecture, host compatibility, step-by-step procedure, troubleshooting |
| [BACKUP_RESTORE.md](BACKUP_RESTORE.md) | Backup and restore scripts, retention, migration release order |
| [ROLLBACK.md](ROLLBACK.md) | Rollback per layer, protecting workforce history |
| [MONITORING.md](MONITORING.md) | Logs, request ids, health, metrics, alerts, measured latencies |
| [CI_CD.md](CI_CD.md) | CI jobs, approval-gated release workflow, branch protection |
| [SESSIONS.md](SESSIONS.md) | Persistent per-device sessions, threat model, deployment sequence, rollback (migration 0012 applied to planner_test only) |
| [BACKLOG.md](BACKLOG.md) | Residual risks and follow-ups by severity |
