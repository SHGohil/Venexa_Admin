# Venexa master remediation register

*05 Dec 2026, Phase 17. Every finding from every earlier audit, deduplicated, with its original IDs. Code state:*
- *`Venexa_Admin` `99eac3f` (branch `ui/luxe-redesign`);*
- *`Venexa_API` `c1386c4` (branch `perf/query-memory-grants`).*

## Sources

Report codes used below:

| Code | Report |
|---|---|
| P07 | `VENEXA_BOOKING_IMPLEMENTATION.md` |
| P08 | `VENEXA_PHASE_08_FINAL_REVIEW.md` |
| P08.1 | `VENEXA_PHASE_08_1_CORRECTION_REPORT.md` |
| FIN | `VENEXA_FINANCE_API_MAPPING.md` |
| P09 | `VENEXA_PHASE_09_EVENT_OPERATIONS_REPORT.md` |
| P10 | `VENEXA_PHASE_10_AUTH_SETTINGS_REPORT.md` |
| P10.1 | `VENEXA_PHASE_10_1_FINAL_VERIFICATION_REPORT.md` |
| P11 | `VENEXA_PHASE_11_REPORTS_ANALYTICS_REPORT.md` |
| P12 | `VENEXA_PHASE_12_CUSTOMER_EXPERIENCE_REPORT.md` |
| P13 | `VENEXA_PHASE_13_FINAL_QA_REPORT.md` |
| PERF | `VENEXA_PERFORMANCE_ENGINEERING_REPORT.md` |
| P15 | `VENEXA_PHASE_15_PRODUCTION_HARDENING_REPORT.md` |
| P16 | `VENEXA_INFRASTRUCTURE_GAP_ANALYSIS.md` and the Phase 16 assessment |
| PROG | `VENEXA_UI_UX_PROGRESS.md` (Phases 00–05 known issues, open decisions) |
| HO | `Venexa_Admin/HANDOFF.md` and `Venexa_API/HANDOFF.md` |
| CL | `Venexa_API/CLAUDE.md` "Known issues" |

## Classifications

**Priority:**
- **P0:** security hole, data loss, cross-customer exposure, serious financial error, or the application cannot run.
- **P1:** major failure, serious performance problem, production blocker, broken workflow.
- **P2:** usability, maintainability, error handling, operational weakness.
- **P3:** minor or optional.

**Kind:**

| Code | Meaning |
|---|---|
| **D** | Confirmed defect |
| **U** | Unverified finding |
| **R** | Recommendation |
| **FF** | Future feature request |
| **AL** | Accepted limitation |
| **AF** | Already fixed |

**Status:**

| Status | Meaning |
|---|---|
| **Fixed (P17)** | Changed and verified in this phase |
| **Fixed earlier** | Fixed by an earlier phase; re-checked in this phase |
| **Open** | Can be done; not done |
| **Blocked** | Needs infrastructure, access, credentials, money or a decision |
| **Deferred** | Deliberately left for later |

**Complexity:** S (≤ ½ day), M (1–3 days), L (a week or more).

**Validation** says what was checked in this phase (17) to confirm the status.

## A. P0: critical

| ID | Sources | Module | Description | Evidence / validation (P17) | Kind | Business impact | Root cause | Recommended fix | Cx | Dependencies | Status |
|---|---|---|---|---|---|---|---|---|---|---|---|
| R-01 | P15 DEP1; P13 DEP-1; P16 G9 | Infrastructure | No production or staging environment (server, database, domain, TLS, secrets store) | No cloud account or tooling exists. The Phase 17 infrastructure brief was put on hold by the owner on 05 Dec | D | Cannot launch | Not provisioned | Provision per the Phase 16 architecture | L | Cloud account, owner approval of paid resources | **Blocked** |
| R-02 | P15 C1; P16 G4; HO | Frontend config | Production build calls the placeholder `https://api.venexa.example/api` | `environment.prod.ts` re-read: still the placeholder | D | A production build calls a host that doesn't exist | Address unknown | A relative `/api` (Phase 16, same-origin hosting) or the real address | S | R-01 hosting decision. The owner skipped the G4 change on 05 Dec | **Done in code (12 Dec)**: the address is read at start from `assets/config.json` on the web server (one build for every venue); the sign-in page says when it is missing or wrong. Set it when deploying |
| R-03 | P15 D1; P16 G7 | Database | No production backup schedule; SIMPLE recovery; no SQL Agent on Express | Phase 15 evidence still holds; nothing exists to schedule on | D | Total data loss on a server failure | Not provisioned | FULL recovery, nightly full + 15-min log backups off-server, or managed point-in-time restore; age alert | M | R-01 | **Blocked** |
| R-04 | P15 S1; HO (both); P13 risk 5 | Live server | The older API on the current live server may accept a made-up token | No access to the live server: cannot be reproduced | U | If true, live data is exposed **today** | Old build | Owner tests it (one request with a forged token); deploying this build fixes it | S | Server access | **Blocked**: owner action |

## B. P1: high

| ID | Sources | Module | Description | Evidence / validation (P17) | Kind | Business impact | Root cause | Recommended fix | Cx | Dependencies | Status |
|---|---|---|---|---|---|---|---|---|---|---|---|
| R-05 | P13 PAY-1; P08 I15; P12; P15 | Payments | Razorpay never tested end to end | Still no sandbox keys; only the simulated gateway has run | U | Real money path unproven | No keys | Sandbox run (order, payment, webhook, refund), or launch with `Payments:Gateway=none` | S | Razorpay test keys | **Blocked** |
| R-06 | P15 D2; HO (API) | Migration | Live database state unknown: migrations, data checks, confirmed bookings left out | No live backup available | U | A failed or lossy go-live migration | Not rehearsed | Rehearse on a restored copy of the live backup (runbook) | M | Live backup | **Blocked** |
| R-07 | P15 D3 | Database | No restore tested on the production server or edition | Local restore verified (Phase 15); production n/a | U | Unknown RTO | No server | Restore test, record the time | S | R-01 | **Blocked** |
| R-08 | P15 C3 | Release | Publish output included `Logs/` (old unmasked phone numbers), development settings, example file and `.pdb` | **Fixed:** `.csproj` excludes them. Re-published: no `Logs`, no development or example settings, 0 `.pdb` | D | Personal data copied to a server | Web SDK globs everything | — | S | — | **Fixed (P17)** `c1386c4` |
| R-09 | P15 C2; P16 G3 | Config | `appsettings.example.json` documented 6 of 14 areas, with a stale comment and an `http` origin | **Fixed:** the file now lists every key the code reads (grep of all `configuration["…"]` reads), https-only origin, no stale comment | D | Mis-configured server | Drift | — | S | — | **Fixed (P17)** `c1386c4` |
| R-10 | P15 C7; P16 G6 | Hosting | No forwarded-headers handling behind a proxy: shared rate-limit bucket, proxy address in audit | `Program.cs` has no `UseForwardedHeaders`. The framework's `ASPNETCORE_FORWARDEDHEADERS_ENABLED=true` turns it on without code when Kestrel listens on loopback only | R | All users locked out together behind a proxy | Hosting-dependent | Set the variable on proxied hosts (no proxy: nothing); or code with known proxies (approval) | S | Hosting decision (R-01) | **Done in code**: `UseForwardedHeaders` trusts only `Proxy:KnownProxies` / `Proxy:KnownNetworks` (runbook §1). Set them when a proxy is in front; no test covers it yet |
| R-11 | P15 S2; P13 SEC-1, SEC-3; P16 G16 | Web host | No CSP or HSTS on the web host serving the staff app. `/enquire` must stay frameable for the embed | `index.html` has no CSP; the host doesn't exist | R | XSS blast radius (token in `localStorage`) | Host not set up | Host headers (Caddyfile or IIS rules in the runbook), framing allowed only for the enquiry page | S | R-01 | **Done in code (14 Dec)**: the build ships a `web.config` with HSTS, the host CSP and `frame-ancestors` (the one line each venue edits); checked under IIS Express, not yet on a server |
| R-12 | P15 M1; P16 G8 | Monitoring | `Alerts:Email` unset; no uptime monitor; no backup-age alert | Endpoints exist and are verified (Phase 15) | D | Silent failures | Not wired | Configure on deploy | S | R-01 | **Blocked** |
| ~~R-13~~ **DEFERRED** | P13 XB-1; P15 | Browsers | Firefox and Safari never tested | Not installed; Playwright browser downloads not approved | U | iPhone customers on the portal and enquiry page | — | Approve the Playwright WebKit and Firefox download, or test on a device | S | Download approval or a device | **Blocked** **Decided 07 Dec 2026 by the owner: no Playwright WebKit or Firefox download; test on a real iPhone (Safari) and Firefox before launch.** |
| R-14 | P13 VER-1; P10; P10.1; P15 | Auth, e-mail | Password reset and document e-mail never sent through a real mail service | Refusal paths verified; no mailbox | U | Locked-out users can't recover | No account | Test with the real SMTP account | S | E-mail account | **Blocked** |
| R-15 | P13 PERF-1; PERF P-1; P08 I20; PROG Phase 03 | API, database | Reads stalled 7–25 s under load (query memory starvation) | Fixed by the performance phase (`aa4726b`). Re-verified in Phase 15: p99 80 ms, 0 errors. No code since touches those queries | D | — | `nvarchar(max)` sorts | — | — | — | **Fixed earlier** |
| R-16 | P16 G1 | Platform | Linux behaviour (time zone id, ICU, PDF ₹ glyph) never verified; required by the chosen Linux architecture | No WSL, Docker or Linux host here | U | Wrong day, broken invoices on Linux | Untested | One Linux staging run, or host on Windows/IIS (verified path) | M | R-01, or a Windows host | **Blocked** |
| R-17 | P16 G2; P15 §8 | Provisioning | No production way to create a new venue database and first Admin | Only the demo build script exists. A throwaway verification database was declined by the owner on 05 Dec | D | New customers need a manual copy (leak risk) | Migrations can't build from nothing | Production bootstrap script, verified against a migrated schema | M | Approval of a throwaway test database | **Fixed (08 Dec)**: `--create-venue-database` makes the schema, the first Admin and Read Committed Snapshot; rehearsed on a throwaway database (runbook §4, `VenueDatabaseTests`) |
| ~~R-18~~ **CLOSED** | P16 G14 | Licensing | QuestPDF Community licence eligibility unconfirmed (< US$1M revenue, not public) | Licence v3.0 terms read (Phase 16) | U | Licence breach when distributing | Business fact unknown | Owner confirms, or buys Professional | S | Owner | **Blocked** (decision) **Decided 07 Dec 2026 by the owner: the business is under US$1M a year, so the Community licence applies; `DocumentPdf` already sets `LicenseType.Community`. Revisit if revenue passes US$1M (PRODUCT_ROADMAP.md licence note).** **Superseded 10 Dec 2026: PDFs moved to PDFsharp-MigraDoc 6.2.4 (MIT, pinned; 6.5+ is AGPL), so no revenue-based licence applies any more.** |

## C. P2: medium

| ID | Sources | Module | Description | Evidence / validation (P17) | Kind | Root cause | Recommended fix | Cx | Status |
|---|---|---|---|---|---|---|---|---|---|
| R-19 | P08 F8 / I6; FIN F8; P08.1 §2; P13 F8; P15 | Shared services | A quote, receipt or ledger that can't be opened (own-scope 404) also raised the global error pop-up | **Reproduced** in code (no `skipGlobalErrorDialog` on the four reads). **Fixed:** optional `quiet` flag, passed only by callers with their own message; the customer-link list says when it fails. **Verified in Chrome:** 3 pages, own message shown, 0 pop-ups; the real ledger and links card still load | D | Services didn't skip the dialog | — | S | **Fixed (P17)** `99eac3f` |
| R-20 | P10 §11.1; P10.1 | Settings | A settings page whose first load failed showed its message **and** the global pop-up | Reproduced in code for 11 pages. **Fixed** the same way (portal, assistant, documents, website enquiries, automations, accounting, cancellation, business, privacy, checklist; setup was already quiet). Automations re-checked in Chrome: loads normally, no pop-up | D | Same as R-19 | — | S | **Fixed (P17)** `99eac3f` |
| R-21 | Owner report, 05 Dec | Bookings | Booking edit dialog cut off with no scroll bar (Daily Report, Calendar, Booking page, Dashboard) | **Reproduced** in Chrome. **Fixed:** a theme rule passes the dialog's height limit through component wrappers. Verified on 3 of the 4 screens; static scan: the other 30 dialogs are unaffected | D | `<app-editevent>` host outside the flex chain | — | S | **Fixed (P17)** `0089016` |
| R-22 | P15 C5 | Config | `Payments:Gateway=simulated` in Production silently became "no gateway" | Re-read in `Program.cs`. **Fixed:** warning at every start (also an unknown value, and the same for `Ai:Provider`). Behaviour unchanged. New backend test | D | No check | — | S | **Fixed (P17)** `c1386c4` |
| R-23 | P15 C4, C9, DEP4; P16 G10 (Windows part) | Release | Publish profiles targeted net6.0 / net9.0; output carried 9 platforms (266 MB) | **Fixed:** both profiles net10.0, win-x64, no symbols. Published: **58 MB** | D | Stale | — | S | **Fixed (P17)** `c1386c4` |
| R-24 | P15 C6 | Config | `AllowedHosts` is `*` | Untracked `appsettings.json`; a deployment value | R | — | Set to the API host on the server (now in the example file) | S | **Blocked** (R-01) |
| ~~R-25~~ **CLOSED** | PERF P-2; P15 D4 | Database | Six `nvarchar(max)` columns on `Events` (latent cause of R-15) | Still unbounded | R | Schema | Migration with bounded lengths after checking live data | M | **Deferred**: schema change needs approval **Closed 07 Dec 2026 (owner approved): migration `EventTextLengthsAndAuditTarget` bounds the six columns to the inputs' own limits (GuestName and PersonName 200, Phonenumber 50, VenueIds and EventTimeIds 200, Comment 4000). Local data checked first: 1,585 bookings, longest guest 47, comment 151, phone 15. On the live data the migration fails rather than cut anything if a value is longer: check during the R-06 rehearsal. `EventTextLengthTests`.** |
| R-26 | PERF P-9; P15 D5 | Database | Read Committed Snapshot off | No lock waits measured | R | — | Switch on in production | S | **Blocked** (R-01) |
| R-27 | P15 M2 | Monitoring | No central logging; no alert on 5xx or slow requests | JSON logs exist | R | — | Log shipping on deploy | M | **Blocked** (R-01) |
| R-28 | P15 M3 | Monitoring | No frontend error reporting | — | R | — | Error-reporting service, with residency review | M | **Deferred** |
| ~~R-29~~ **DONE** | P15 DEP2; P16 G11 | CI | No Admin CI; e2e only runs on a developer machine | `.github` absent in the Admin repo | R | — | CI job: build, lint, e2e against a service container | M | **Done**: `.gitlab-ci.yml` at the repository root (the GitHub workflows were removed on 14 Dec) builds, lints, runs the unit tests and `npm audit` for the staff app, and builds, tests and checks packages for the API; on main it keeps a release package. Not yet seen running: this GitLab has no working runner. The e2e suite still runs on a developer machine: it needs a copy of the database |
| R-30 | P15 DEP3; P16 G9, G11 | CD | No deployment automation | Manual runbook | R | — | Scripts per the Phase 16 roadmap | M–L | **Blocked** (R-01) |
| R-31 | P15 §4 | Users | 1 account still has a plain-text password (converts on next sign-in) | `VenexaPreview`: 1 row not hashed (local copy). Live database unknown | D | Legacy rows | Force a reset for that account on the live system | S | **Blocked** (live access) |
| R-32 | P13 SEC-1; P15 S3 | Session | Access token in `localStorage` | Existing design; refresh token HttpOnly | AL | Design | Mitigate with R-11's CSP | — | **Accepted** |
| ~~R-33~~ **CLOSED** | PERF P-5; P13 PERF-2 | Frontend | `UsermoduleModule` holds nearly every screen (1.01 MB chunk); throttled phone LCP ~5 s | Build: initial 244 kB compressed (unchanged) | R | Module layout | Split by area | L | **Deferred**: broad refactor, needs approval **Closed 07 Dec 2026 (owner approved): `UsermoduleModule` split into lazily loaded areas (bookings, sales, operations, finance, insights; settings stays on its own route) plus `BookingCommonModule` for the booking pieces several areas embed. The top-level routes pick an area by the first part of the address (`canMatch`), so no address changed. Production build: the 1,056 kB chunk every staff page loaded is gone; a page now loads the 146 kB main area plus its own area (11 to 38 kB compressed). Full e2e re-run on the split.** |
| R-34 | P10 §11.5; P10.1; P12; P13 | Accessibility | No screen-reader session (NVDA or VoiceOver) in any phase | Automated contrast, names and keyboard checks pass | U | — | One NVDA session on the main flows | S | **Open** |
| ~~R-35~~ **IN PROGRESS** | P13 §11 | Tests | No meaningful frontend unit tests (`ng test` is theme scaffolding) | Unchanged | R | — | Unit tests for services with logic; e2e remains the safety net | M | **Deferred** **Started 07 Dec 2026 with G-12.** |
| R-36 | P16 G1, G12, G13, G15, G17, G19, G20 | Deployment | Linux log directory, multi-instance jobs, self-hosted fonts, per-customer secrets, off-boarding, managed-SQL compatibility | See the gap analysis | R | — | Roadmap R2–R5 | M | **Blocked** (R-01) / **Deferred** |
| R-37 | P16 G5 | Product | Business logic is India-only (IST, GST, ₹, +91, April FY, Tally, Razorpay) | Confirmed in code (Phase 16) | AL | Design | Localisation project before any non-India customer | L | **Accepted** for an India pilot |

## D. P3: low

| ID | Sources | Module | Description | Validation (P17) | Kind | Status |
|---|---|---|---|---|---|---|
| ~~R-38~~ **ACCEPTED** | P13 SEC-2; P15 S4; HO (Admin) | Dependencies | `xlsx` 0.18.5 advisory (parsing only; the app only writes) | `package.json` still `^0.18.5` | D | **Blocked**: the fixed build is only on SheetJS's CDN (non-registry dependency): owner decision **Decided 07 Dec 2026 by the owner: keep xlsx 0.18.5. The advisories are about reading spreadsheets; the app only writes them in the browser (imports are read by the API's own reader).** **Superseded later on 07 Dec 2026 by the owner: xlsx removed; exports use the built-in writer `shared/utils/xlsx-writer.ts` (review F9), so `npm audit --omit=dev` is clean.** |
| ~~R-39~~ **CLOSED** | P15 S5 | Import | Zip upload checks declared size only | Endpoint needs `settings.manage` | U | **Open** **Closed 07 Dec 2026: checked first, and .NET's own zip reader already stops at the size the directory declares, so a forged size was not a way in. The reader now also counts the bytes it actually inflates across every part (64 MB), so the limit no longer rests on that framework behaviour. `ImportTests.A_workbook_that_lies_about_its_unpacked_size_is_refused`.** |
| ~~R-40~~ **CLOSED** | P08 I18; P09; P10; P13 UX-1 | Editors | No leave-page or close guard for unsaved changes | Unchanged | FF | **Deferred** (needs a `ModalService` close guard) **Closed 07 Dec 2026 with G-24; the booking edit dialog (Calendar, Daily Report, booking page, dashboard) asks too, through `ModalRef.guard`.** |
| ~~R-41~~ **CLOSED** | P10 §11.3; P13 UX-2 | Sign-in | Wrong password shown as a pop-up | Unchanged | R | **Deferred** (product decision) **Closed 07 Dec 2026: the refusal ("Wrong username or password.", or the API's own words for a lockout) is shown on the sign-in card (`.lg-signin-err`, `role="alert"`), like the forgot-password refusals; no pop-up. e2e `editors-and-account.spec.ts`.** |
| ~~R-42~~ **CLOSED** | P13 API-1; P12 | Portal | No quote reject or "ask for changes" | No API action | FF | **Deferred** **Closed 07 Dec 2026 with G-14.** |
| R-43 | P13 API-2; P12 | Enquiry page | No address, photos or capacities | `public/info` lacks them | FF | **Deferred** |
| R-44 | P13 LINT-1; HO (Admin) | Code | ~619 lint findings, mostly convention rules | Changed files: 83 before and 83 after this phase | AL | **Accepted** |
| R-45 | P13 OPS-1; P09 | Day view | Now and Next use the device clock | No venue time zone in the API (ties to R-37) | FF | **Deferred** |
| R-46 | P15 C8 | Headers | `Server: Kestrel` header | IIS and Caddy replace it | AL | **Accepted** |
| ~~R-47~~ **CLOSED** | PERF P-7; PROG | Calendar | Phone layout shift 0.11 | Unchanged | R | **Open** **Closed 07 Dec 2026: while the month loads, the calendar keeps the row of hall chips and the month-in-numbers card at their final size (placeholders), so the grid no longer moves down when the data arrives. Not re-measured with `cls.cjs` (a scratchpad script of the performance phase).** |
| ~~R-48~~ **CLOSED** | PERF P-8 | API | Bell and dashboard read full lists (54 kB + 48 kB) | Needs count endpoints | R | **Deferred** (API addition) **Closed 07 Dec 2026 for the bell: `GET EventNotifications/summary?take=5` returns the unread count and the newest five, so the bell (which now polls, G-13) no longer downloads the whole week each time. The dashboard's upcoming list is unchanged. `NotificationReadTests`.** **Left as it is (07 Dec 2026): the dashboard's lists are already filtered by the server (confirmed in the next 60 days, tentative and open from today) and load once per visit; cutting further needs count endpoints for about 48 kB a visit.** |
| R-49 | P08 F1–F7; FIN; P09 §12; P11 §7, §10; P12 §9 | Product | API feature gaps: per-invoice settlement, payments, receipts and credit-note lists, refund states, quote history, document centre, WhatsApp PDFs; run-of-show progress, task priority, staff clashes; report breakdowns and period comparison; customer account, add-to-calendar; Users paging; self-service password change | Unchanged | FF | **Deferred** (roadmap) |
| R-50 | P10 §11.4 | Settings | Rate Card, Packages & Seasons and Special Dates keep their earlier-phase layout | By design (lists, not forms) | AL | **Accepted** |
| ~~R-51~~ **CLOSED** | CL; HO (API) | API | `Users/GetAllSalesExecutive` returns all users | Guarded by `users.view` (tested); **unused** by the frontend | AL | **Accepted**: dead endpoint, remove later **Closed 06 Dec 2026: `Users/GetAllSalesExecutive` removed (D3).** |
| ~~R-52~~ **CLOSED** | P07 §5; CL | Code | Dead code: `EventCardDetailedComponent`, `HandleChangeRequestForNonRole1Users`, `WeatherForecast` | Unchanged | R | **Open** (clean-up) **Closed 06 Dec 2026: `HandleChangeRequestForNonRole1Users` removed, `EventCardDetailedComponent` removed earlier (D1); `WeatherForecast` was already gone.** |
| R-53 | PROG Phases 00–03 | Config | Temporary `preview` build configuration and `environment.preview.ts` | Still present; used by the review stack | AL | **Accepted** |
| R-54 | PROG decision 1; HO (Admin) | Brand | Placeholder logo mark | No logo supplied | FF | **Blocked** (asset) |
| ~~R-55~~ **CLOSED** | PROG Phase 03 | Tests | `credit.spec.ts` hard-codes port 5096 | Line 58 still does; the runner always uses 5096 | D | **Open** **Closed 07 Dec 2026: `credit.spec.ts` uses the shared `API` address and `adminToken()` from `helpers.ts`.** |
| ~~R-56~~ **CLOSED** | PROG Phase 02 | UI | `ToastService` has only a success tone | `success()` is the only method | FF | **Deferred** **Closed 07 Dec 2026 with G-38.** |
| ~~R-57~~ **CLOSED** | P09 §11 | Operations | Multi-day Day select, sheet issue and version print not clicked in a browser | Backend `FunctionSheetTests` cover issue and versions | U | **Open** (browser check) **Closed 07 Dec 2026: `e2e-pw/function-sheet-versions.spec.ts` picks day 2 of a two-day booking for a run of show line, issues a sheet, re-issues it (a reason is required) and prints version 1 then the latest. Found on the way: the print page read `?version=` only once, so moving between versions in the same tab kept the old one; it now follows the address.** |
| ~~R-58~~ **CLOSED** | P15 §12 | Housekeeping | Throwaway leftovers: database `VenexaRestore15`, `VenexaPreview_phase15_copyonly.bak` | Still present | — | **Open**: delete on the owner's word **Closed 07 Dec 2026 on the owner's word: database VenexaRestore15 dropped and VenexaPreview_phase15_copyonly.bak deleted (checked first: the database was the 05 Dec restore of that backup).** |

## E. Already fixed (re-checked in Phase 17, kept for traceability)

| Original IDs | Source | What | Evidence |
|---|---|---|---|
| I2, I2b, I2c | P08, P08.1 | Stale quote totals after a failed preview; IGST hint | `finance.spec` (Phase 08.1); code has `previewState` |
| I3, I4, I5, I22, I23 | P08, P08.1 | Ledger and invoice captions | `finance.spec`; captions in `payment-ledger.component.html` |
| I9 | P08, P08.1, PROG Phase 02 | Teal confirm on destructive actions | `ui-swal-danger` on 6 actions; `finance.spec` |
| I11 | P08, P08.1 | No payment context on the invoice page | Panel present (`invoice-view`) |
| I10 | P08 | Customer portal not redesigned | Phase 12 |
| I16 | P08 | Credit-note and agreement PDFs never downloaded | Backend `PdfTests`, `CreditNoteTests`, `AgreementTests` check PDF bytes; **626 / 626** passed on 05 Dec |
| I1, I17, I19, I21 | P08 | Phase 08 verification gaps | Superseded by the Phase 13 full runs (648 loads, e2e) and the performance phase (165 / 165) |
| A11Y-1, VIS-1, UI-1, UI-2 | P13 | Labels, chart colours, sticky bar, 390 px overflow | P13 §15 |
| IA1–IA6, A1–A4, R1, R2 | P10.1 | Settings structure, accessibility, responsive | P10.1 |
| P-1, P-3, P-4, P-6 | PERF | Stall, SheetJS lazy, phone layout shift, unused font | PERF §5; Phase 15 re-measure |
| Phase 11 issue 1 (dashboard chart colours) | P11 | Validator failure | Fixed as VIS-1 (P13) |
| Phase 02 and 03 known issues | PROG | Skeletons, hex values, `vx-*` classes, route-gated skin, sidebar animation | Later phases (PROG) |

## Counts

*Updated 14 Dec 2026 for R-02 (P0), R-10, R-11 and R-17 (P1) and R-29 (P2), each now done in code or fixed. Other rows have not been
re-checked since 05 Dec: the current list of what is left before going live is section 9 of the full review of 12 Dec
(`docs/VENEXA-FULL-REVIEW-2026-12-12.md` at the repository root).*

| Priority | Total | Fixed in P17 | Fixed earlier | Done 07–14 Dec | Blocked | Open | Deferred / accepted |
|---|---|---|---|---|---|---|---|
| P0 | 4 | 0 | 0 | 1 (R-02) | 3 | 0 | 0 |
| P1 | 14 | 2 (R-08, R-09) | 1 (R-15) | 3 (R-10, R-11, R-17) | 8 | 0 | 0 |
| P2 | 19 | 5 (R-19 to R-23) | 0 | 1 (R-29) | 6 (R-24, R-26, R-27, R-30, R-31, R-36) | 1 (R-34) | 6 |
| P3 | 21 | 0 | 0 | 0 | 2 (R-38, R-54) | 6 (R-39, R-47, R-52, R-55, R-57, R-58) | 13 |

Section E holds a further 30+ original IDs that are already fixed. The register keeps their sources but doesn't count them as open.
