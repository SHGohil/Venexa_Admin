# Venexa production go-live checklist

*05 Dec 2026, from `VENEXA_PHASE_15_PRODUCTION_HARDENING_REPORT.md` (finding IDs in brackets). Single-venue deployment.*

**Status marks:**
- **✅** verified in Phase 15 or earlier, with evidence;
- **⬜** to do;
- **⛔** blocked: needs access, an account or a decision.

**Go live only when every P0 and P1 line is ✅.** This supersedes the go/no-go part of `VENEXA_PRODUCTION_READINESS_CHECKLIST.md`.

## A. Must be done before launch (P0)

| Item | Status | Evidence / owner |
|---|---|---|
| Production server, SQL Server, domain, TLS and secrets store exist (DEP1) | ⛔ | Infrastructure |
| `environment.prod.ts` holds the real API address (C1) | ⬜ | One line, once `<API_HOST>` is known |
| Production backups: FULL recovery, nightly full plus 15-minute log backups, off-server copy, age alert (D1) | ⛔ | Runbook §6 |
| Confirm whether the live server's older API accepts a made-up token; replace it with this build (S1) | ⛔ | Owner with server access |

## B. Must be done before launch (P1)

| Item | Status | Evidence / owner |
|---|---|---|
| Live backup restored to a copy; runbook §3 checks clean; idempotent script reviewed and run on the copy; upcoming confirmed bookings with no slot resolved (D2) | ⛔ | Needs the live backup |
| A restore tested on the production server; time recorded (D3) | ⛔ | |
| Razorpay sandbox: order, payment, webhook, refund. **Or** launch with `Payments:Gateway=none` (PAY-1) | ⛔ | Needs sandbox keys, or the decision |
| Deployment package without `Logs/`, development settings or `.pdb` (C3) | ⬜ | Runbook §5 |
| Every setting in runbook §1 set; nothing in "leave unset" set (C2) | ⬜ | |
| Forwarded headers configured, **if** a proxy, load balancer or CDN is in front (C7) | ⬜ | Decide the hosting |
| Content-Security-Policy and HSTS on the web host (S2) | ⬜ | Runbook §5 |
| `Alerts:Email` set; uptime monitor on `/health/ready` and `/health/jobs`; backup-age alert (M1) | ⬜ | |
| Customer page and enquiry page checked in Safari (iPhone) and Firefox; staff app in the browsers the venue uses (XB-1) | ⛔ | Needs a device, or permission to download Playwright WebKit and Firefox |
| Password reset and document e-mail through the real e-mail service (VER-1) | ⛔ | Needs the e-mail account |
| Smoke test, runbook §7, all lines pass | ⬜ | After deploying |

## C. Already verified

| Item | Status | Evidence |
|---|---|---|
| Backend tests | ✅ | 625 / 625 (Phase 15) |
| End-to-end suite | ✅ | 165 / 165 (performance phase, same code) |
| Release build and publish; production frontend build | ✅ | Phase 15 |
| Startup refuses a missing or short JWT key, missing or `http` CORS origins | ✅ | Phase 15 §3 |
| Production-mode headers, 401, Swagger off, CORS, sign-in rate limit, error bodies without internals | ✅ | Phase 15 §3 |
| Backup, verify, restore, `CHECKDB`, row-count comparison | ✅ | On a copy (Phase 15 §4) |
| Migrations: no model drift, idempotent script reviewed | ✅ | Phase 15 §4 |
| Staging rehearsal: 54 pages × 2 sizes against the Release API in Production mode | ✅ | 108 / 108 clean |
| Performance under load (Release, 8 users) | ✅ | p99 80 ms, 0 errors |
| No vulnerable API packages; no secrets in Git; current logs mask personal data | ✅ | Phase 15 §5 |
| Financial figures consistent across endpoints | ✅ | Phase 13 §6 |

## D. Soon after launch (P2)

| Item | Status |
|---|---|
| Warn or refuse when `Payments:Gateway=simulated` outside Development (C5) | ⬜ |
| `AllowedHosts` set to the API host (C6) | ⬜ |
| Publish profiles fixed (C4); a CD pipeline and an Admin CI job running the e2e suite (DEP2, DEP3) | ⬜ |
| Central logging, alerts on 5xx and on requests over 2 s; frontend error reporting (M2, M3) | ⬜ |
| Bounded lengths for `Events`' text columns (D4); Read Committed Snapshot (D5): **both need approval** | ⬜ |
| Force a password reset for the 1 account still stored in plain text | ⬜ |
| Production script for a brand-new database and its first Admin | ⬜ |
| F8: the global error pop-up on own-scope 404s (Phase 08.1) | ⬜ |

## E. Sign-off

| Role | Name | Date | Decision |
|---|---|---|---|
| Owner | | | |
| Technical | | | |
| Venue operations | | | |
