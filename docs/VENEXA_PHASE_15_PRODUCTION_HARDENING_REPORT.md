# Venexa Phase 15: Production hardening and deployment readiness audit

*05 Dec 2026. Code audited:*
- *`Venexa_API` `aa4726b` (branch `perf/query-memory-grants`);*
- *`Venexa_Admin` `ffcfe25` (branch `ui/luxe-redesign`).*

*No application code was changed in this phase. Nothing was deployed and no DNS or live infrastructure was touched. Every database operation ran on throwaway copies:*
- *a copy-only backup of `VenexaPreview`, which is itself a copy;*
- *a restored copy, `VenexaRestore15`.*

**Companion documents:**
- `VENEXA_DEPLOYMENT_RUNBOOK.md`
- `VENEXA_PRODUCTION_GO_LIVE_CHECKLIST.md`
- `VENEXA_ROLLBACK_AND_RECOVERY_PLAN.md`

**How claims are marked**

| Label | Meaning |
|---|---|
| **Verified** | Executed in this phase, with the result shown |
| **Code-reviewed** | Read, not executed |
| **Not verified** | Could be checked, but wasn't |
| **Blocked** | Needs infrastructure, credentials or an external service this audit doesn't have |

## 1. Recommendation

**Do not go live yet.** The application itself is in good shape:
- In **Production mode** on a Release build, it refused every unsafe configuration tried.
- It served all 54 pages (108 loads) with no failed call or error.
- It handled 8 parallel users at p99 80 ms with 0 errors.
- Backup, restore and integrity checking work, and the migrations are clean.

**What blocks launch is around the application, not in it:**
1. **There is no production or staging environment:** no server, database, domain, TLS certificate, secrets store, or backup schedule.
2. **The production frontend build points at a placeholder address** (`https://api.venexa.example/api`).
3. **Production backups:** SQL Server Express has no SQL Agent, and every database here uses the SIMPLE recovery model.
4. **The current live server** runs an older API build that may accept a made-up token (`HANDOFF.md`, unconfirmed).
5. **Real money (Razorpay) has never been tested.**

**Venexa is not a SaaS product today.** It is a **single-venue application**: one business per database and deployment, with no tenants, subscriptions or self-service onboarding (§8). A single-venue launch is achievable once §10's P0 and P1 items are closed. A multi-customer SaaS launch needs product work first.

## 2. Earlier reports, checked against the code

| Earlier claim | Finding |
|---|---|
| "`environment.prod.ts` points at the production API (https)" (Phase 13 checklist) | **Wrong in substance.** It is `https://api.venexa.example/api`, a placeholder (commit `82a5c14`) |
| "No secrets in Git" | **Verified again.** `appsettings.json` is untracked; the published one holds only issuer/audience names, log levels and `AllowedHosts` |
| "Swagger off in production" | **Verified** (404 in Production mode) |
| "Simulated gateway refused outside Development" | **Partly right.** It is not refused: the API starts and **silently uses no gateway**. Safe, but a mis-set `Payments:Gateway` gives no warning (§3) |
| PERF-1 fixed (performance report) | **Verified again on the Release build:** 8 callers, 6,216 requests, p95 39 ms, p99 80 ms, slowest 201 ms, 0 errors |
| "Production frontend never built for local testing: it points at the live API" (`CLAUDE.md`) | **Out of date.** It points at the placeholder now |

## 3. Production configuration audit

**Startup refusals, verified:** I started the published Release build in Production mode against the restored copy.

| Setting tried | Outcome |
|---|---|
| No `Jwt:key` | Refused to start ("Required configuration 'Jwt:key' is missing") |
| `Jwt:key` under 32 characters | Refused ("a short signing key can be guessed") |
| No `Cors:AllowedOrigins` | Refused |
| An `http://` origin | Refused, unless `Cors:AllowInsecureOrigins=true` |
| `Payments:Gateway=simulated` | **Starts, with no gateway**; no warning in the log |
| Valid settings | Starts; `/health/live`, `/health/ready` (database) and `/health/jobs` all Healthy |

**Behaviour in Production mode, verified:**
- **Security headers:** `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, CSP `default-src 'none'; frame-ancestors 'none'; …`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`, `Cache-Control: no-store`.
- **Tokens:** no token → 401; a token signed with another key → 401.
- **Errors:** responses carry a trace id, never exception text (validation 400, 404).
- **CORS:** no allow header for an unknown origin; the configured origin gets one.
- **Rate limit:** the 11th sign-in attempt in a minute from one address → **429**.
- **HSTS:** `UseHsts` is on outside Development (**code-reviewed**). Not observable locally, because browsers and ASP.NET exclude `localhost` from HSTS. Check on staging.

**Findings:**

| # | Finding | Evidence | Severity |
|---|---|---|---|
| C1 | **The frontend production API address is a placeholder.** A production build calls a host that doesn't exist | `src/environments/environment.prod.ts` | **P0** |
| C2 | `appsettings.example.json` documents 6 of the 14 configuration areas the API reads. Missing: `Payments:*` (Razorpay keys, webhook secret), `Portal:BaseUrl`, `Alerts:Email`, `Messaging:WhatsApp:*`, `Auth:RefreshCookie*`, `Diagnostics`. One comment is stale ("defaults compiled into Program.cs"; there are none) and it shows an `http://localhost` origin that production refuses | grep of every key read vs the example file | P1 (the runbook now has the full list) |
| C3 | **The publish output includes the local `Logs/` folder**, `appsettings.Development.json`, `appsettings.example.json` and a `.pdb`. The logs are request logs from local testing; the 2 Dec file has **unmasked customer phone numbers in URL paths** (from before masking was added). Deploying the folder as published would copy them to the server | `dotnet publish` output listing; log scan §5 | **P1** |
| C4 | Both publish profiles are stale (`net6.0` path; `TargetFramework net9.0` while the project is `net10.0`) | `Properties/PublishProfiles/*.pubxml` | P2 |
| C5 | `Payments:Gateway=simulated` in Production falls back to "no gateway" silently | Startup test above | P2: add a startup warning, or refuse |
| C6 | `AllowedHosts` is `*` | Published `appsettings.json` | P2: set it to the API's host name |
| C7 | No forwarded-headers handling. Under IIS in-process hosting (what `web.config` sets up) the client address is right. **Behind any proxy, load balancer or CDN, every client would share one address.** The 10-a-minute sign-in limit would then apply to all users together, and acceptance and signature records would store the proxy's address | `Program.cs` uses `Connection.RemoteIpAddress`; no `UseForwardedHeaders` | **P1 if a proxy or CDN is used**, else P3 |
| C8 | `Server: Kestrel` header | Response headers | P3 (IIS replaces it) |
| C9 | The publish output carries native libraries for 9 platforms (150 MB of the 266 MB) | Output listing | P3: publish with `-r win-x64` |

## 4. Database reliability

**Verified, on throwaway copies:**

| Check | Result |
|---|---|
| Backup | `BACKUP … WITH COPY_ONLY, CHECKSUM` of `VenexaPreview`: 236 ms |
| Verify | `RESTORE VERIFYONLY … WITH CHECKSUM`: "The backup set is valid" (40 ms) |
| Restore | Restored as `VenexaRestore15` in 444 ms. The first attempt failed safely, without creating anything, because the logical file names are still `VenexaConventionDB` / `VenexaConventionDB_log` (the runbook gives the right names) |
| Integrity | `DBCC CHECKDB (VenexaRestore15) WITH NO_INFOMSGS, ALL_ERRORMSGS`: **no errors** (561 ms) |
| Completeness | 93 tables, 22,642 rows: **0 differences** in row count per table between source and restore. Money totals identical: issued invoices ₹65,03,715.00, payments ₹44,61,407.00 |
| Migrations | 70 migrations; **0 pending** on the restored copy. `has-pending-model-changes`: **no drift** between model and migrations |
| Upgrade script | `migrations script --idempotent` generated (4,843 lines). Its 15 drop statements: 13 default-constraint swaps (EF Core drops a column's default before changing its type) and 2 deliberate table drops (unused `Conventions`; superseded `EventBookings`) |
| Rollback script | `migrations script Automations DateChangedTemplate` (one step down) generated, 48 lines. Down methods exist for recent migrations |
| `HANDOFF.md` pre-migration data checks, on the copy | Undated events, orphan change requests, histories, notifications, bad status ids, users with missing roles, duplicate user names, untrusted or disabled foreign keys: **all 0** |
| Confirmed bookings with no booking rows | **6**, all past, all logged as `bookings.backfill.skipped` (overlaps the migration deliberately left out). No upcoming booking is affected on this copy; **the live data must be checked the same way** |
| Plain-text passwords left | **1** account. It converts to a hash on its next sign-in; P2 to force a reset |
| Transactions | Code-reviewed: retries on transient failure (`EnableRetryOnFailure`, 5 tries, 10 s max), manual transactions wrapped in the execution strategy, booking rebuilds atomic. Covered by backend tests (`AtomicSaveAndOutboxTests`, `RowVersionTests`) |
| Settings | All three local databases use the **SIMPLE** recovery model, Read Committed Snapshot off, page checksums on |

**Findings:**

| # | Finding | Severity |
|---|---|---|
| D1 | **No production backup exists or is scheduled.** SQL Server Express has no SQL Agent, so a schedule needs Windows Task Scheduler or a managed service. SIMPLE recovery means no point-in-time restore: a failure loses everything since the last full backup | **P0** |
| D2 | **The live database's state is unknown:** which migrations it has, whether the data-cleaning checks pass, whether upcoming confirmed bookings were left out. The `HANDOFF.md` procedure must be rehearsed on a **restored copy of the live backup** first | **P1 (blocked: needs access)** |
| D3 | No restore has been tested on the production server and edition | P1 (blocked) |
| D4 | `Events`' six `nvarchar(max)` columns (performance report P-2) | P2 |
| D5 | Read Committed Snapshot off | P2 |

## 5. Security hardening

| Area | Result |
|---|---|
| JWT | **Verified:** key length enforced at startup; foreign-signed token refused; 30-minute access tokens (code-reviewed). The access token sits in `localStorage` (SEC-1, Phase 13) |
| Refresh token | HttpOnly, Secure, SameSite=Strict cookie, path `/api/Login`, rotating, reuse revokes all sessions. Code-reviewed; the e2e `flows` spec checks scripts can't read it |
| Authentication and permissions | **Verified:** backend 625 / 625, including RBAC, own-scope, scope-leak and endpoint-security tests (every route requires sign-in except a deliberate allowlist). e2e role walk 165 / 165 (performance phase run, same code) |
| Data isolation | Customer-link isolation verified (e2e `customer`). Own-scope verified by `ScopeLeakTests`. **Tenant isolation: not applicable**, there is one business per database (§8) |
| Rate limits | **Verified:** sign-in 429 after 10 a minute. Public and portal limits code-reviewed |
| Input validation | **Verified:** malformed JSON → 400 problem details without internals; validation in controllers covered by tests |
| Error exposure | **Verified:** no exception text in Production responses |
| Uploads | Code-reviewed. **Logo:** 512 KB request limit, real file type from its bytes, SVG refused, must be drawable. **Import:** 5 MB request limit, 5,000 rows, DTDs prohibited, a cap on total *declared* unpacked size. A crafted zip whose entries understate their size wasn't tested (P3; the endpoint needs `settings.manage`) |
| Dependencies | **Verified:** API no vulnerable packages (including transitive). Admin: 1 high (`xlsx`, P3, Phase 13 SEC-2) |
| Sensitive data in logs | **Verified** by scanning 23 log files (162,569 JSON lines). **No** JWTs, passwords or `Bearer` values. Since 3 Dec: phone numbers masked (`******9999`), **no** portal secrets, emails only for the `example.com` test addresses. Older files hold unmasked phone numbers (2 Dec) and portal secrets (31 Oct), written before the masking existed. They are local, deleted after 30 days, but **copied into the publish output** (C3) |
| Live server | `HANDOFF.md`: the older API build on the live server may answer requests with a made-up token. **Not verified** (no access). If true, it is exposed **today** |

**Findings:**

| # | Finding | Severity |
|---|---|---|
| S1 | The live server's older build may accept a made-up token | **P0** (confirm now; deploying this build fixes it) |
| S2 | No Content-Security-Policy on the web host serving the Angular app (`index.html` has none and one inline script) | P1 (needs the hosting decision; the inline script needs a hash) |
| S3 | Access token in `localStorage` | P2 (mitigated by S2) |
| S4 | `xlsx` advisory | P3 |
| S5 | Import zip: declared-size cap only | P3 |

## 6. Monitoring and reliability

| Capability | Present? | Evidence |
|---|---|---|
| Structured logging | **Yes** | One JSON line per request with trace id, path, status, ms and user (`Logs/apilog-*.json`); text log; 30-day retention |
| Error tracking | **Partial** | Server errors logged with trace id; the staff app shows "Reference <trace id>". **No error-tracking service and no frontend error reporting** |
| Health checks | **Yes, verified** | `/health/live`, `/health/ready` (database), `/health/jobs` (background jobs, 503 while unhealthy) |
| Database health | **Partial** | `/health/ready` checks connectivity. No disk, log-growth or backup-age monitoring |
| Performance monitoring | **Partial** | `ElapsedMs` per request in the JSON log; no APM or dashboard |
| Critical failure alerts | **Built, not configured** | Job failure or stall e-mails `Alerts:Email`, which is unset everywhere ("no alert is sent", log warning) |
| Background jobs | **Yes, verified** | Watchdog plus `/health/jobs` Healthy in Production mode |
| Uptime monitoring and log shipping | **No** | Nothing external watches the endpoints; logs stay on the server's disk |

**Findings:**
- **M1 (P1):** set `Alerts:Email`, put `/health/ready` and `/health/jobs` in an uptime monitor, and alert on backup age.
- **M2 (P2):** ship the JSON logs to central logging (Seq, Elastic, Azure Monitor or similar), with an alert on HTTP 5xx and on `ElapsedMs` > 2,000.
- **M3 (P2):** frontend error reporting.

## 7. Deployment and rollback readiness

| Item | State |
|---|---|
| CI | **API:** GitHub Actions builds Release, runs the 625 tests against SQL Server 2022 in a container, checks vulnerable packages. **Admin: no CI at all**: the e2e suite runs only on a developer machine |
| CD | **None.** Deployment is manual (IIS, `web.config` in-process hosting) |
| Builds | **Verified:** API Release (0 warnings) and publish; Admin `--configuration production` (initial 244 kB compressed) |
| Staging | **No staging environment exists.** The rehearsal ran locally (below) |
| Database migration procedure | `HANDOFF.md`: back up → cleaning checks → migrate → API → app. The runbook now uses an **idempotent SQL script** reviewed before running, rather than `dotnet ef database update` from a workstation |
| Rollback | Previous publish folder plus the pre-deploy backup; see the rollback plan |
| Static assets | Hash routing (`useHash: true`), so the web host needs no rewrite rules. Hashed file names allow long caching; `index.html` must be no-cache. Compression is a host setting |
| Domain and TLS | **Not set up.** Two host names needed (staff app and API, or one with a path); TLS for both; HSTS |

**Staging rehearsal, verified locally.** Done as close to production as one machine allows, on throwaway data:
- **The stack:**
  - the **published Release API** in **Production** mode, over the **restored copy**;
  - the **production-optimised frontend build** re-pointed to it, served with gzip and cache headers;
  - the one rehearsal-only exception: the API allowed the local `http` origin through the documented `Cors:AllowInsecureOrigins` switch.
- **Result:**
  - **All 54 pages at 1440 and 390 px: 108 loads, 0 problems** (failed calls, script errors, overflow, unnamed controls, unlabelled fields, duplicate ids, headings);
  - load at 8 parallel users for 3 minutes: 6,216 requests, 0 errors, p95 39 ms, p99 80 ms, slowest 201 ms.

**Findings:**
- **DEP1 (P0, blocked):** no production or staging environment (server, database, domain, TLS, secrets store).
- **DEP2 (P2):** no frontend CI.
- **DEP3 (P2):** no CD; the runbook is the manual procedure.
- **DEP4 (P2):** stale publish profiles (C4).

## 8. SaaS readiness

**Only what exists was assessed.**

| Capability | State |
|---|---|
| Tenants and tenant isolation | **Does not exist.** No tenant or organisation in any table; the business profile is a single row. One deployment and database serves one venue |
| New tenant onboarding | **Does not exist for production.** The only way to make a new database is `tools/demo/build-demo.ps1`. It runs the API in Development with simulated payments and raised limits, creates the schema from the model (migrations cannot build a database from nothing), and seeds a setup account. In-app "Getting set up" covers configuring a venue once a database exists |
| Company-specific configuration | **Exists per deployment:** business profile, logo, numbering, taxes, module switches, automations, privacy notice |
| Administrator setup | **No production procedure.** The first Admin comes from a seed or SQL (the demo's `bootstrap.sql`) |
| User invitation | **Does not exist.** An admin creates the user with a password. There's forgot-password by e-mailed code, untested end to end without a mailbox |
| Access management | **Exists and verified:** roles, templates, per-user exceptions, switch off and on, hand-over |
| Subscription and plan enforcement | **Does not exist** |
| Concurrent tenant activity | Not applicable. Concurrent **users** verified (8 parallel, 0 errors) |

**Readiness:**
- **Not ready for SaaS.** Options: one isolated deployment per venue (needs a provisioning script and per-venue secrets, backups and monitoring), or multi-tenancy in the application (a major architectural change).
- **Ready, after §10's P0 and P1, for a single-venue deployment.**

## 9. Final verification (executed in this phase unless stated)

| Check | Result |
|---|---|
| Backend tests (`dotnet test`) | **625 / 625 passed** (28 s) |
| Backend Release build and publish | **Passed**, 0 warnings |
| Frontend production build (`--configuration production`) | **Passed**; initial 1.07 MB / 244 kB compressed |
| Full e2e suite | **165 / 165**, run in the performance phase on the same commits (no code changed since); not re-run here |
| Staging rehearsal page sweep (Release, Production mode) | **108 / 108 loads clean** |
| Performance regression (Release, Production mode, 8 users) | **p99 80 ms**, 0 errors |
| Startup configuration checks | **5 / 5 refusals as intended;** 1 silent fallback (C5) |
| Security probes (headers, 401, Swagger, CORS, rate limit, errors) | **All as intended** |
| Database backup, verify, restore, integrity, completeness, migrations | **All passed** (§4) |
| Dependency scan | API clean; Admin 1 known high (P3) |
| Log scan for secrets and personal data | Current logging clean; old files and the publish output need care (C3) |
| Not executed | Razorpay end to end; e-mail and WhatsApp delivery; Firefox and Safari; anything on real infrastructure (HTTPS, HSTS, IIS, the live database) |

## 10. Findings by priority

**P0: must fix before launch**

| ID | Finding | Owner |
|---|---|---|
| DEP1 | No production (or staging) environment: server, SQL Server, domain, TLS, secrets store | Infrastructure (**blocked**) |
| C1 | Frontend production API address is a placeholder | Code: one line, once the address is known |
| D1 | No production backup schedule; SIMPLE recovery; no SQL Agent on Express | Infrastructure |
| S1 | The live server's older API build may accept a made-up token: confirm, and replace it by deploying this build | Owner, with server access (**blocked**) |

**P1: must fix before launch**

| ID | Finding |
|---|---|
| D2 | Rehearse the migration on a restored copy of the **live** backup: data checks, idempotent script, upcoming bookings left out (**blocked**: needs the backup) |
| D3 | Test a restore on the production server |
| PAY-1 | Razorpay end to end with sandbox keys (order, payment, webhook, refund), or launch with online payment off (`Payments:Gateway=none`) |
| C3 | Keep local logs and development settings out of the deployment package |
| C2 | Complete the configuration list (done in the runbook; the example file still to update) |
| C7 | Forwarded headers, **if** a proxy, load balancer or CDN sits in front |
| S2 | CSP on the web host for the staff app |
| M1 | `Alerts:Email`, an uptime monitor on the health endpoints, backup-age alert |
| XB-1 | Safari, at least for the customer page and enquiry page (customers on iPhones), and Firefox |
| VER-1 | Password reset and document e-mail through the real e-mail service |

**P2: should fix soon**
- C4 stale publish profiles;
- C5 warn on `simulated` in Production;
- C6 `AllowedHosts`;
- D4 bounded `Events` text columns;
- D5 Read Committed Snapshot;
- S3 token in `localStorage`;
- M2 central logging and alerts on 5xx and slow requests;
- M3 frontend error reporting;
- DEP2 Admin CI;
- DEP3 CD;
- force a reset for the 1 plain-text password;
- F8 (Phase 08.1).

**P3: future improvement**
- C8 `Server` header;
- C9 platform-specific publish;
- S4 `xlsx`;
- S5 zip size check;
- SaaS multi-tenancy, provisioning, invitations, subscriptions (product decisions).

## 11. Status by kind

| | Items |
|---|---|
| **Complete** | Application functionality; UI; performance fix; security controls in code; health checks; structured logs; job alerts (code); migrations; this documentation |
| **Verified in this phase** | Production-mode startup refusals; headers; 401; Swagger off; CORS; rate limit; error bodies; backup, verify, restore, integrity and completeness; migrations (no drift, 0 pending, script review); pre-migration data checks; Release build and publish; production frontend build; 625 backend tests; staging rehearsal sweep (108 loads) and load (8 users) |
| **Not verified** | HSTS and HTTPS redirect on a real host name; IIS hosting; the import zip size bypass; Firefox and Safari |
| **Blocked** | Everything on the live server and database (S1, D2, D3); Razorpay (keys); e-mail and WhatsApp delivery (accounts); production environment (DEP1) |
| **Needs infrastructure or external access** | Server and SQL Server; domain and DNS; TLS certificates; secrets store; backup storage; uptime monitor; log shipping; Razorpay account and webhook; SMTP or e-mail service; WhatsApp Business account |

## 12. Scores (out of 10)

| Area | Score | Why |
|---|---|---|
| Infrastructure readiness | **2** | Nothing provisioned: no server, staging, domain, TLS, backups or monitoring |
| Configuration readiness | **6** | Strong startup checks verified, no secrets in Git. But the placeholder frontend address, an incomplete example file, untidy publish output and a silent gateway fallback |
| Database reliability | **6** | Backup, restore, integrity and migrations verified on copies; data checks clean. No production schedule, SIMPLE recovery, and the live database is unexamined |
| Security readiness | **7.5** | Every control probed behaved; logging masks data; uploads limited. Open: possible exposure on the live server today, no web-host CSP, proxy handling |
| Monitoring and observability | **5** | Logs, trace ids, health endpoints and job alerts exist. Not wired to anything: no alert address, uptime monitor, central logs or error tracking |
| Deployment readiness | **4** | Builds and a full local rehearsal pass; a runbook now exists. No environment, no CD, no Admin CI, Razorpay untested |
| SaaS readiness | **2** | Single-tenant by design; no onboarding, invitations or subscriptions |
| **Overall production readiness** | **4.5** | The application is ready to deploy; the environment around it isn't, and real payments are untested |

**Path to a single-venue go-live:**
1. Provision server, database, domain and TLS (DEP1).
2. Set the frontend address (C1).
3. Back up the live database and rehearse the migration on a copy of it (D2).
4. Schedule backups and test a restore (D1, D3).
5. Configure alerts and an uptime monitor (M1).
6. Test Razorpay, or go live with online payment off (PAY-1).
7. Safari check (XB-1).
8. Follow `VENEXA_DEPLOYMENT_RUNBOOK.md` and the go-live checklist.

**Rehearsal leftovers** (throwaway, safe to delete):
- database `VenexaRestore15`;
- backup file `…\MSSQL\Backup\VenexaPreview_phase15_copyonly.bak`.
