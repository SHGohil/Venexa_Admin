# Venexa production readiness checklist

*05 Dec 2026, from the Phase 13 audit (`VENEXA_PHASE_13_FINAL_QA_REPORT.md`) and `Venexa_API/HANDOFF.md`.*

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
| Backend tests | ✅ | 625 / 625 (`dotnet test`) |
| End-to-end tests | ⚠️ | 161 / 165 on a fresh database. The 4 failures are the PERF-1 stall (`perf` p95 15.3 s); the 3 functional specs it disrupted pass on re-run (Phase 13 report §11). Must be fully green after PERF-1 is fixed |
| Lint | ⬜ | 619 findings, mostly convention and old debt (report §13); not a release blocker |
| Dependencies | ⬜ | Backend: no vulnerable packages. Frontend: `xlsx` advisory, so switch to SheetJS's fixed build (P3) |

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
| **Content-Security-Policy on the web host serving the Angular app** | ⬜ | Mitigates the `localStorage` access token (SEC-1) |
| Allow framing of `/enquire` only, if the embed is used | ⬜ | SEC-3 |
| HTTPS only, HSTS on both hosts | ⬜ | The production frontend points at an `https://` API |
| `Cors:AllowedOrigins` = the Angular host only | ⬜ | — |
| **Replace the older API build on the live server** | ⬜ | `HANDOFF.md`: it may have accepted a made-up token. This build refuses it |

## 4. Data readiness

| Item | Status | Evidence / action |
|---|---|---|
| **Back up the target database before anything else** | ⬜ | `HANDOFF.md` step 1 |
| Run the data-cleaning checks (all must return 0) | ⬜ | `HANDOFF.md` step 2 |
| Apply the migrations, then review `bookings.backfill.skipped` in `AuditEntries` | ⬜ | `HANDOFF.md` steps 3 and 5 |
| Business profile, logo, rate card, master data, roles and users | ⬜ | Getting Set Up (`/settings/setup`) walks through them |
| Privacy notice and retention periods | ⬜ | `/settings/privacy` |

## 5. Performance readiness

| Item | Status | Evidence / action |
|---|---|---|
| **Database server sized for the load (PERF-1)** | ⚠️ | SQL Express here: 476 MB target, 47 MB query-grant pool; reads stalled 7–25 s under 4 parallel callers. Use SQL Server Standard or Azure SQL with enough memory; set `max server memory` |
| **Narrow the four heavy queries** | ⬜ | `Insights/filters` executives, `Operations/day` run of show, events-by-date: select only the needed columns and add indexes (needs approval). Then re-run `probe13.cjs` (4 callers, 4 minutes) and `perf.spec`: no request over 2 s |
| Frontend payload | ✅ | 244 kB compressed initial; lazy modules |
| Gzip / Brotli and long cache headers for the hashed bundles on the web host | ⬜ | — |

## 6. Deployment readiness

| Item | Status | Evidence / action |
|---|---|---|
| Order: back up → migrate → API → Angular app | ⬜ | `HANDOFF.md` |
| `environment.prod.ts` points at the production API (https) | ✅ | Checked; never build production for local testing (it points at the live API) |
| Build output names (`VenexaConventionAPI.dll`) match the IIS site or service | ⬜ | `HANDOFF.md` |
| Customer portal base address (`Portal:BaseUrl`) = the public Angular address | ⬜ | Links sent to customers use it |
| Payment gateway: Razorpay keys and webhook URL and secret | ⬜ | After PAY-1 |
| E-mail provider, and WhatsApp provider if used | ⬜ | Test send from Messages and Documents settings |
| A rollback plan (the previous build and the backup) | ⬜ | — |

## 7. Monitoring

| Item | Status | Evidence / action |
|---|---|---|
| `/health/live`, `/health/ready`, `/health/jobs` in an uptime monitor | ⬜ | Endpoints answer (checked) |
| `Alerts:Email` set on the server (background-job failures) | ⬜ | Without it no alert is sent (log warning seen in this audit) |
| Ship `Logs/apilog-*.json` to central logging | ⬜ | One structured line per request with the trace id |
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
