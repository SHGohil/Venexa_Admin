# Venexa production readiness checklist

*05 Dec 2026, from the Phase 13 audit (`VENEXA_PHASE_13_FINAL_QA_REPORT.md`) and `Venexa_API/HANDOFF.md`.*
*Brought up to date 14 Dec 2026. The go / no-go list is `VENEXA_PRODUCTION_GO_LIVE_CHECKLIST.md`, and the deployment steps are
`VENEXA_DEPLOYMENT_RUNBOOK.md` (it replaces the steps in `HANDOFF.md`).*

Each item is marked:
- **✅ done and verified** (with evidence)
- **⬜ to do**
- **⚠️ blocked**, with the reason

Nothing has been deployed or migrated by this audit.

## 1. Technical readiness

| Item | Status | Evidence / action |
|---|---|---|
| Frontend production build | ✅ | `ng build --configuration production` passes, no warnings; initial download 244 kB compressed |
| Backend Release build | ✅ | `dotnet build -c Release`: 0 warnings, 0 errors |
| TypeScript | ✅ | `tsc --noEmit` clean |
| Backend tests | ✅ | 919 / 919 on 14 Dec 2026 (625 / 625 on 05 Dec) |
| Frontend unit tests | ✅ | 173 / 173 on 14 Dec 2026 |
| End-to-end tests | ⬜ | 165 / 165 after the performance fix; not run since 11 Dec (runner blocked on the development machine). Rerun before deploying |
| Lint | ✅ | 0 errors, 208 warnings (convention and old debt) on 14 Dec; CI fails on an error |
| Dependencies | ✅ | No vulnerable API packages; `npm audit --omit=dev`: 0 (`xlsx` is gone). CI fails on either from 14 Dec |

## 2. Functional readiness

| Item | Status | Evidence / action |
|---|---|---|
| Enquiry → quote → acceptance → confirmed → calendar | ✅ | e2e `flows`, `customer`, `bookings` |
| Invoice, payment (simulated), receipt, refund, credit note | ✅ | e2e `finance`, `documents`, `credit`, `people` |
| Event operations | ✅ | e2e `operations`, `flows` |
| Administration (users, roles, settings) | ✅ | e2e `people`, `roles`, `settings`, `setup`, `automations`, `privacy`; backend tests |
| **Razorpay end to end** | ⚠️ | No sandbox keys. Test the order, payment, webhook and a refund with sandbox keys before going live |
| **Password reset with a real e-mail** | ⚠️ | No test mailbox. Check once e-mail is configured |
| Quote reject, customer photos and address on the enquiry page | ⬜ | Not in the API: product decisions, not blockers |

## 3. Security readiness

| Item | Status | Evidence / action |
|---|---|---|
| Every API route except login / refresh / logout needs a token | ✅ | 401 without a token; backend `EndpointSecurityTests` |
| Role-based access and own-scope | ✅ | Backend RBAC, scope and leak tests; e2e role walk |
| Customer link isolation | ✅ | e2e `customer` |
| Security headers on the API | ✅ | `nosniff`, `X-Frame-Options DENY`, `no-referrer`, CSP `default-src 'none'` |
| Rate limits (login, public, portal) | ✅ | `Program.cs` |
| Swagger off in production | ✅ | On only in Development or with `Swagger:Enabled=true`; keep it unset |
| Simulated payment and AI providers off in production | ✅ | Refused outside Development unless `Payments:AllowSimulated` / `Ai:AllowSimulated`; keep both unset |
| No secrets in Git | ✅ | `appsettings.json` untracked; no key or password lines in history |
| `Jwt:key` (32+ chars), issuer, audience, connection string as environment variables or a secret store | ⬜ | `appsettings.example.json` lists every key |
| **Content-Security-Policy on the web host serving the Angular app** | ⬜ | The build's `web.config` sends it on IIS (checked under IIS Express, 14 Dec); confirm on the server. Mitigates the `localStorage` access token (SEC-1) |
| Allow framing of `/enquire` only, if the embed is used | ⬜ | SEC-3: the `frame-ancestors` line in `web.config` |
| HTTPS only, HSTS on both hosts | ⬜ | HSTS is in the API and in `web.config`; the site needs an https binding only |
| `Cors:AllowedOrigins` = the Angular host only | ⬜ | — |
| **Replace the older API build on the live server** | ⬜ | `HANDOFF.md`: it may have accepted a made-up token. This build refuses it |

## 4. Data readiness

| Item | Status | Evidence / action |
|---|---|---|
| **Back up the target database before anything else** | ⬜ | `HANDOFF.md` step 1 |
| Run the data-cleaning checks (all must return 0) | ⬜ | Runbook §3 (extended 14 Dec: duplicate e-mails, over-long text, missing types, the old server's time zone) |
| Apply the migrations, then review `bookings.backfill.skipped` in `AuditEntries` | ⬜ | Runbook §4: the release package's `migrate.sql` or `efbundle.exe`, then `check-migrated.sql` |
| Business profile, logo, rate card, master data, roles and users | ⬜ | Getting Set Up (`/settings/setup`) walks through them |
| Privacy notice and retention periods | ⬜ | `/settings/privacy` |

## 5. Performance readiness

| Item | Status | Evidence / action |
|---|---|---|
| Database stall (PERF-1) | ✅ | Fixed in code: the two queries that reserved ~10 MB of query memory each now sort only keys; 0 requests over 2 s at 4 and 8 callers (performance report §3) |
| Database server sized for the load | ⬜ | Still recommended: SQL Server Standard or Azure SQL with `max server memory` set; Read Committed Snapshot on |
| Bounded lengths for `Events`' six `nvarchar(max)` columns | ✅ | Migration of 07 Dec 2026 |
| Frontend payload | ✅ | 244 kB compressed initial; lazy modules |
| Gzip / Brotli and cache headers on the web host | ✅ | `web.config`: gzip and `no-cache` with 304s for every file (a long cache for hashed files needs the URL Rewrite module; not used) |

## 6. Deployment readiness

| Item | Status | Evidence / action |
|---|---|---|
| Order: back up → migrate → API → Angular app | ⬜ | Runbook §4–5 |
| The web server's `assets/config.json` points at the production API (https) | ⬜ | Set per server, no rebuild; the sign-in page says when it is missing or wrong (runbook §5) |
| Build output names (`VenexaConventionAPI.dll`) match the IIS site or service | ⬜ | Runbook §5; `scripts/make-release.ps1` builds both parts |
| Customer portal base address (`Portal:BaseUrl`) = the public Angular address | ⬜ | Links sent to customers use it |
| Payment gateway: Razorpay keys and webhook URL and secret | ⬜ | After PAY-1 |
| E-mail provider, and WhatsApp provider if used | ⬜ | Test send from Messages and Documents settings |
| A rollback plan (the previous build and the backup) | ⬜ | — |

## 7. Monitoring

| Item | Status | Evidence / action |
|---|---|---|
| `/health/live`, `/health/ready`, `/health/jobs` in an uptime monitor | ⬜ | Endpoints answer (checked) |
| `Alerts:Email` set on the server (background-job failures) | ⬜ | Without it no alert is sent (log warning seen in this audit) |
| Ship `apilog-*.json` (in `Logs:Folder`) to central logging | ⬜ | One structured line per request with the trace id |
| Watch for requests over 2 s (PERF-1) | ⬜ | The `ElapsedMs` field in the JSON log |

## 8. Backup and recovery

| Item | Status | Evidence / action |
|---|---|---|
| Scheduled full and log backups of the production database | ⬜ | — |
| A restore tested on a copy | ⬜ | — |
| Uploaded logo and generated PDFs: where they are stored and whether they are backed up | ⬜ | Logo in the database (`api/public/logo`); PDFs are generated on request |

## 9. Operational readiness

| Item | Status | Evidence / action |
|---|---|---|
| Staff walk-through: New Enquiry, Calendar, Quotes, Payments, Day Operations | ⬜ | — |
| Who answers support (the "Reference …" trace id on error pop-ups maps to log lines) | ⬜ | — |
| Supported browsers stated (Chrome and Edge verified; Firefox and Safari not tested) | ⚠️ | Test them, or state Chrome and Edge only |
| A screen-reader check, if accessibility is a contractual requirement | ⬜ | — |

**Go-live is recommended only when every ⚠️ is resolved and the ⬜ items in sections 3–7 are done.**
