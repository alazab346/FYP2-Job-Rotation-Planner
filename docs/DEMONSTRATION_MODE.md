# Demonstration mode (`APP_REFERENCE_DATE`)

**Local demonstrations only. Never use it in production.** The API refuses to start when `NODE_ENV=production` and
`APP_REFERENCE_DATE` is set (decision X-15 in [decisions.md](decisions.md)).

## Why it exists

The synthetic dataset describes a timeline that starts in the future (baseline assessments dated 2026-12-31, plans for
2027-01 onward). The application's "not in the future" and "latest assessment" date rules must stay as they are, so on the
real calendar date you cannot record an assessment, completion or reassessment that follows the seeded history.
Demonstration mode fixes the *business date* the server validates against, without changing any rule or any seeded record.

## What it changes, and what it does not

- Changes only the business date: the "not after today" checks for assessment, reassessment, start and completion dates;
  default dates in forms; the default planning month and month selector; date-picker limits; the "as of" views.
- Does **not** change the real clock: sign-in sessions, password-reset tokens, rate limiting and every audit or creation
  timestamp (`generated_at`, `finalized_at`, `decided_at`, `created_at`, `recorded_at`) keep the real time.
- The value is read only from the API server's environment, never from a request.

## Enable it (API process only)

Pick a date inside the seeded timeline, for example `2027-02-15`, and set it **in the environment of the API process**.
Do not add it to `.env` or to any shared or production environment.

```powershell
# PowerShell
$env:APP_REFERENCE_DATE = "2027-02-15"; pnpm --filter api dev
```

```bash
# bash
APP_REFERENCE_DATE=2027-02-15 pnpm --filter api dev
```

The API logs `DEMONSTRATION MODE: the business date is fixed at 2027-02-15 …` at start-up. An invalid date (it must be a
real `YYYY-MM-DD` date) stops the API with an explanatory message.

## Disable it

Stop the API, make sure the variable is not set (`Remove-Item Env:APP_REFERENCE_DATE` in PowerShell, `unset APP_REFERENCE_DATE`
in bash) and start it again. The repository `.env` does not contain the variable, and `.env.example` only shows it commented out.

## The visible banner

While the mode is active every page shows a **"Demonstration mode."** notice naming the simulated business date, and the
printable report header carries the same notice. If you do not see it, the mode is not active.

## Use a disposable database

Anything you record in this mode is stored with effective dates that follow the simulated timeline, in whichever database
the API points to. Run demonstrations against a copy of the data, not against records you need to keep unchanged.
