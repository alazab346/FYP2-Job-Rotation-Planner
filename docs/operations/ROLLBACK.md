# Rollback

Reverting code never reverses a database migration. Decide per layer.

| Layer | How | Notes |
|---|---|---|
| Source | `git revert <merge-commit>` on a branch, PR, CI, merge | Never force-push `main` |
| Web app | Redeploy the previous build (keep the last good `web-dist-<sha>` artifact) | Static: instant, no data risk |
| API | Redeploy the previous image tag | Safe when the schema change was additive |
| Configuration | Restore the previous values in the secret store; restart | Rotating `JWT_SECRET` signs everyone out; changing `WEB_ORIGIN` breaks sign-in until the web app matches |
| Database | Forward-fix migration, or restore the pre-migration dump into a NEW database and repoint `DATABASE_URL` | Writes after the dump are lost; see [BACKUP_RESTORE.md](BACKUP_RESTORE.md) |

## Workforce history

Assessments, supervisor decisions, finalised plans and execution events are the audit trail (NFR-4). A rollback must
never delete or rewrite them. If a database restore is unavoidable, export the rows written after the dump first
(`competency_assessment`, `execution_record`, `execution_event`, `supervisor_decision`, `monthly_plan*`) so they can
be reviewed and re-entered deliberately.

## Decision guide

1. Web-only regression → redeploy the previous web build.
2. API regression, additive or no migration → redeploy the previous API image; leave the schema.
3. Migration defect → stop writes (scale API to 0 or maintenance page), forward-fix if possible; otherwise restore the
   pre-migration dump into a new database after the owner approves the data loss window.
