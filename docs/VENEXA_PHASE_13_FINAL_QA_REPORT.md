# Venexa Phase 13: Application-wide QA, production readiness and final UI/UX audit

*05 Dec 2026. Covers both repositories: `Venexa_Admin` (Angular 22) and `Venexa_API` (.NET 10, SQL Server).*

*All testing ran against local throwaway databases: `VenexaPreview`, fresh `VenexaE2E` copies, and the backend tests' own `VenexaTest_<guid>` databases. No production system, credential or data was touched, and nothing was deployed or migrated.*

**How claims are marked**

| Label | Meaning |
|---|---|
| **Verified** | Exercised by a test or a scripted check that ran in this phase |
| **Code-reviewed** | Read, not exercised |
| **Blocked** | Could not be checked here, with the reason |

## 1. Executive summary

**The UI transformation itself is in good shape:**
- 54 distinct pages (every menu page, the detail pages and the customer pages) were loaded **648 times**: 7 viewport sizes in Chrome, 3 in Edge, and dark mode. **None** showed horizontal overflow, a failed API call, a script or console error, an unnamed control, an unlabelled field, a duplicate id or a missing `h1`. (Three findings from the first pass were fixed first; §15.)
- The **backend suite passed 625 / 625**. The full **e2e suite**: 161 / 165 (the 4 failures are PERF-1 stalls; the 3 affected functional specs passed 8 / 8 on re-run).
- Financial figures agree across every endpoint checked (§6).
- Customer data isolation holds (§5).
- The production build, the backend Release build and the TypeScript check are clean.

**Venexa is not yet recommended for production.** That isn't because of the UI. It's because of three things this audit can't close alone:
1. **P1, performance:** a **reproduced database stall**. Under ordinary concurrent load on SQL Server Express, some read queries wait up to **25 seconds** for working memory (`RESOURCE_SEMAPHORE`). The fix is a production SQL Server sized for the load, plus narrower queries on four endpoints. Both need a decision and approval (§9).
2. **P1, payments:** **Razorpay has never been tested end to end.** There are no sandbox keys; only the simulated gateway has been exercised.
3. **P1, deployment:** **deployment hasn't happened.** The production database, its migrations, the web host's headers, alert e-mail, backups and monitoring are still to be set up (`VENEXA_PRODUCTION_READINESS_CHECKLIST.md`).

## 2. Inventory

| Item | Count | Source |
|---|---|---|
| Frontend route definitions | 27 admin + 22 settings (incl. the new `/settings` overview) + 3 outside the shell (`/auth/login`, `/portal/:token`, `/enquire`) | `admin.module.ts`, `usermodule-routing.module.ts`, `app-routing.module.ts` |
| Pages in the menu (`ROUTES`, opened by `pages`, `perf` and `a11y`) | 41 | `e2e-pw/helpers.ts` |
| API controllers / endpoint attributes | 58 / 291 | `Venexa_API/Controllers` |
| Backend tests | 625 in 61 classes (each class builds its own database) | `tests/Venexa.Api.Tests` |
| e2e specs | 23 (Playwright, fresh database per run) | `e2e-pw/` |
| Background jobs | holds, messages (outbox), job watchdog | `Service/Holds.cs`, `Messaging.cs`, `Observability.cs` |
| External integrations | Razorpay (payments), WhatsApp provider, e-mail provider, AI provider; all have a simulated or log mode for development | `Program.cs` |

**Phase completion, checked against the code rather than the reports:**

| Phases | Status | Evidence |
|---|---|---|
| 00–12 | Completed | Each phase's commit is in `git log` on `ui/luxe-redesign`; the screens they describe were opened in this audit's sweeps |
| Phases 08, 10, 11 | Approved | Their corrective rounds (08.1, 10.1) are also in the log |
| Phase 12 | Approved (owner started Phase 13) | — |

## 3. Screens inspected

**All 41 menu pages, plus:**
- the booking page;
- a booking's payments page;
- an invoice, a quote print and a receipt;
- the function-sheet editor and its print;
- the event operations page;
- the assistant for one booking;
- the customer page in two states (quote waiting, full booking);
- the enquiry page;
- the sign-in page.

**Dialogs:** user edit, Access, role editor, standard roles, master-data entry, room (Phase 10.1 sweeps), and the money dialogs (Phase 08).

**Screenshots** are in `ui-review/final-audit/<module>/` (§19). Earlier phases' before / after sets are in `ui-review/phase-*`.

## 4. Functional and workflow testing

Every visible control is exercised by at least one of: the e2e suite (161 / 165 (the 4 failures are PERF-1 stalls; the 3 affected functional specs passed 8 / 8 on re-run)), the backend suite (625 / 625) or a scripted check. The brief's five workflows map to tests as follows; anything not exercised is marked.

### Workflow A: enquiry to booking

| Step | Covered by | Status |
|---|---|---|
| 1. Public enquiry submitted | `flows` "a visitor sends an enquiry from a phone"; `customer.spec` (refusal, failure, double click) | Verified |
| 2. It appears internally | `flows` looks it up (`Assist/find`) | Verified |
| 3. Sales review | `pages` (Daily Report, New Enquiry); `bookings` (Daily Report finds a booking) | Verified |
| 4. Follow-up created | `automations` "a new enquiry gets its first follow-up"; backend `FollowUpTests` | Verified |
| 5. Customer kept | backend `CustomerTests`; `privacy` customer dialog | Verified |
| 6. Quote made | `finance` (totals, retry), `pricing` (packages, seasons) | Verified |
| 7. Customer gets it | `documents` "a quote emailed from its page"; `sharing` (link by WhatsApp or e-mail) | Verified (e-mail through the log provider) |
| 8. Accept | `flows`, `customer.spec` | Verified |
| 8. Reject | No reject in the API (Phase 12) | Not supported |
| 9. Status updates | `flows`: the advance confirms the booking (`eventStatusId` 2) | Verified |
| 10. On the calendar | `bookings` (week and agenda views) | Verified |

### Workflow B: booking to finance

| Step | Covered by | Status |
|---|---|---|
| Booking created | `flows` "editing a booking", `pages` | Verified |
| Packages and pricing | `pricing.spec` | Verified |
| Quote calculation | backend `GstTests`, `BillingTests`; `finance` I2 (server totals only) | Verified |
| Invoice | `finance`, `documents`, backend `InvoiceTests` | Verified |
| Payment started and confirmed | `flows` and `documents` with the **simulated** gateway | Verified (simulated). **Razorpay: Blocked**, no sandbox keys |
| Allocation to instalments | `finance` captions; backend `PaymentTests` | Verified |
| Receipt | `documents` (PDF bytes checked), `customer.spec` | Verified |
| Outstanding | §6 cross-check, `finance` | Verified |
| Refund, credit note | `credit.spec`, `people` (cancel with refund), `finance` (overpayment explained) | Verified |

### Workflow C: booking to event operations

All **Verified**:
- **Day view:** a confirmed booking appears on it, with a task ticked (`flows` floor team; `operations` Now mark).
- **Event page:** run of show saved, a seats warning, a danger delete (`operations` event page).
- **Function sheets:** groups and badge (`operations`); issue and versions are covered by the backend's `FunctionSheetTests`.
- **Backend:** `OperationsTests` covers run of show, tasks, staff and layout.

### Workflow D: customer portal

All **Verified**:
- **Access:** the private link; isolation (`customer.spec`).
- **Front page:** next steps (`customer.spec`).
- **Quote:** acceptance (`flows`, `customer.spec`).
- **Signing:** `documents`.
- **Invoices:** the PDF (`customer.spec`).
- **Payment:** simulated (`flows`, `documents`).
- **Receipts:** `documents`.
- **WhatsApp choice:** `privacy`.

### Workflow E: administration

All **Verified**:
- **Users:** handover, switch off and on (`people`); the status filter and danger delete (`settings`).
- **Roles:** standard roles, a role from a template; every template role opening every page in its menu (`roles`).
- **Permissions:** enforced (`roles`; backend `AuthorizationTests`, `RbacTests`, `OwnScopeTests`, `ScopeLeakTests`, `PrivilegeAndScopeTests`).
- **Settings:**
  - automations (`automations`);
  - privacy (`privacy`);
  - the overview and strip (`settings`);
  - module switches (`setup`);
  - business profile logo (`branding`);
  - master data (backend `MasterDataTests`, `LookupUsageTests`);
  - rooms (backend `RoomTests`).

**Not exercised in the browser:**
- saving master data and rooms in the UI (code-reviewed; same service calls as before the redesign);
- a successful password reset with a real e-mailed code (**Blocked**: no test mailbox; the refusal paths are verified).

## 5. Security findings

| Check | Result |
|---|---|
| Unauthenticated API call (`GET /api/Users` without a token) | 401, **Verified** |
| Security headers on API responses | `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Content-Security-Policy: default-src 'none' …`; **Verified** |
| Rate limits | Login, public reads, public enquiry, portal writes (`Program.cs`); code-reviewed, and the 429 path is shown on the enquiry page |
| Swagger | Off unless Development or `Swagger:Enabled=true`; code-reviewed |
| Simulated payment and AI providers | Refused outside Development unless explicitly allowed; code-reviewed |
| Secrets in Git | `appsettings.json` not tracked; **0** key or password lines in the history of either settings file; keys come from user-secrets or environment variables. Production frontend points at an `https://` API. **Verified** |
| Customer isolation | A link opens only its booking: another booking's invoice and quote refused, a made-up token refused (`customer.spec`). Backend `PortalTests`, `ScopeLeakTests`. **Verified** |
| Customer response contents | Only booking-facing fields (business, event, quote, invoices, money, sheet, agreement, credit notes); no staff data; **Verified** |
| Role-based access | 625 backend tests incl. RBAC and scope; the e2e role walk; **Verified** |
| Sign-in and reset errors | Wrong password: "Wrong username or password." Reset: the same answer whether or not the account exists (`people`); **Verified** |
| Session | 30-minute access token in `localStorage`; rotating refresh token in an HttpOnly cookie for `/api/Login` only (`flows` checks it is unreadable to scripts); **Verified** |

**Findings:**
- **SEC-1 (P2):** the access token sits in `localStorage`, so an XSS flaw would expose it for up to 30 minutes. That is the existing design. Mitigate with a Content-Security-Policy on the **web host** serving the Angular app (the API already sends one), which is a deployment item. No XSS was found.
- **SEC-2 (P3):** `xlsx` 0.18.5 has a high advisory (prototype pollution, ReDoS) **when parsing** untrusted files. The app only **writes** workbooks in the browser (imports are parsed by the API), so the practical risk is low. Fix: SheetJS's own fixed build from their CDN.
- **SEC-3 (P3, deployment):** the enquiry page offers an `<iframe>` embed. The web host must not send `X-Frame-Options: DENY` for `/#/enquire`, or the embed breaks. Everything else can stay deny.
- The backend has **no** vulnerable NuGet packages (`dotnet list package --vulnerable`).

## 6. Financial accuracy

Independent, read-only cross-check through the API (`fin13.cjs`, review database):

| Check | Result |
|---|---|
| Each of the **37** bookings in the outstanding list against its own ledger (billed, received, balance, overdue) | **0 differences** |
| Each ledger's arithmetic: received = payments − refunds (recorded only, deposits excluded); balance = max(0, billed − received); overdue ≤ balance; overdue = the sum of overdue instalments' unpaid parts; no negative balance or overdue; no duplicate payment rows | **0 failures** |
| Ledger "invoiced" against the live invoices for **22** invoiced bookings | **0 differences** |
| The customer page's money against the staff ledger for one booking (billed, received, balance, overdue, status) | Identical |
| Business reports, every headline figure and month against its API response; the Excel file read back | `insights.spec`, Verified (Phase 11) |
| Quote totals only from the server; captions for refunds, deposits, overpayment | `finance.spec`, Verified (Phase 08.1) |
| Indian grouping and ₹ formatting | `branding.spec`, Verified |

No financial rule or calculation was changed in any phase. The two browser-side sums recorded in Phase 08 (the Payments list totals, the credit-note strip) remain, and are documented in `VENEXA_FINANCE_API_MAPPING.md`.

## 7. Responsive testing

**Verified**, scripted against the review stack (`audit13.cjs`):

| Run | Pages | Sizes | Problems |
|---|---|---|---|
| Chrome, light | 54 | 1920×1080, 1440×900, 1366×768, 1024×768, 768×1024, 390×844, 375×812 | **0** of 378 |
| Chrome, dark | 54 | 1440×900, 390×844 | **0** of 108 |
| Edge, light | 54 | 1440×900, 768×1024, 390×844 | **0** of 162 |

Each page load checked:
- horizontal overflow;
- failed API calls;
- script and console errors;
- a skeleton still showing after 15 s;
- buttons, links, tabs and switches without an accessible name;
- images without `alt`;
- fields without a label;
- duplicate ids;
- exactly one visible `h1`.

## 8. Cross-browser testing

| Browser | Result |
|---|---|
| Google Chrome 1xx (stable) | **Verified**: every sweep, the full e2e suite |
| Microsoft Edge 158 | **Verified**: the 162-page sweep above |
| Mozilla Firefox | **Blocked**: not installed; Playwright's Firefox build isn't downloaded (downloading needs approval) |
| Safari / WebKit | **Blocked**: Safari doesn't run on Windows; Playwright's WebKit build isn't downloaded |

## 9. Performance

**Frontend:**
- **Initial download:** 1.07 MB raw, **244 kB compressed** (main 914 kB raw / 214 kB compressed, styles 120 kB, polyfills 36 kB). Every screen module is lazy-loaded.
- **Requests and errors:** no duplicate or failed requests in 648 page loads.
- **PERF-2 (P3):** the main bundle could shrink further, for example by moving rarely used shared parts out of `SharedModule`. That isn't safe in a final-QA phase.

**Backend, from the API's own structured logs:**

| Window | Requests | p50 | p95 | p99 | Stalls |
|---|---|---|---|---|---|
| 4 Dec | 45,896 | 3 ms | 90 ms | 388 ms | 26 requests ≥ 20 s |
| 5 Dec | 14,134 | 4 ms | 106 ms | 489 ms | 25 requests of 5–12 s |

`perf.spec` (every page and the heavy calls, failing at p95 > 500 ms or 30+ database commands): **failed on the stall**. 115 calls over 44 pages: p50 16 ms, p95 15,317 ms, worst 17,453 ms. The 6 slow endpoints all stalled at once; no endpoint ran 30+ database commands, so no per-row query pattern was found.

### PERF-1 (P1): database stalls, root cause found

**Reproduced on an otherwise idle server:**
- **Load:** 4 parallel callers, 2,780 requests in 4 minutes. Three stalls of 7, 25 and 12 seconds, in which every caller froze at once. Calendar View requests kept completing meanwhile, so the process wasn't stuck.
- **What SQL Server showed:** while the probe repeated, `sys.dm_exec_requests` showed the waiting queries in **`RESOURCE_SEMAPHORE`**: waiting for a **query memory grant**, not for a lock.

**The waiting queries:**
- the executives list in `Insights/filters` (`SELECT DISTINCT COALESCE((SELECT TOP(1) UserName …))`);
- the run-of-show query of `Operations/day`;
- the events-by-date query (it selects every column, including long text such as `Comment`);
- one more of the same kind.

**Why:**
- **The server:** SQL Server **Express**, here with a memory target of **476 MB** and a query-grant pool of **47 MB in total**.
- **The queries:** queries that sort or de-duplicate wide rows ask for several MB each. A few at once fill the pool, and the rest queue until SQL Server's query-wait limit (by default 25 × the query's estimated cost, which plausibly explains the ~25 s ceiling).
- **Not the cause:** Read Committed Snapshot is off, but no lock waits were seen.

**Remedies (not applied: backend and infrastructure decisions):**
1. Run production on a SQL Server edition with enough memory (Standard, or Azure SQL at a suitable tier) and set `max server memory`.
2. Narrow those four queries to the columns they need. Replace the correlated `DISTINCT` executives lookup with a join or a cached list, and add indexes for the date-range scans.
3. Re-run `probe13.cjs` (4 callers, 4 minutes) and `perf.spec` after the change.

## 10. Accessibility

- **Every menu page, both themes:** contrast and focus checked by `a11y.spec` (now including the new `/settings` overview).
- **Pages outside the menu:** sign-in, three settings dialogs and both customer pages, in both themes, with **0 findings**.
- **Keyboard:** the menu, tabs, calendar grid and row behaviour, all covered by `a11y.spec`.
- **Names and labels:** the 648-load sweep found no unnamed controls or unlabelled fields after the fixes in §15.
- **Small targets:** the sweep counted controls under 24 px in either dimension, mostly the 20-px-high switches and small chips. They have space around them, which WCAG 2.5.8's spacing exception allows; P3.
- **Not done:** no screen-reader session (NVDA or VoiceOver) was run in any phase. That would be the next step for full WCAG confidence.

## 11. Regression testing

| Suite | Result |
|---|---|
| Backend unit and integration tests (`dotnet test`) | **625 / 625 passed** (39 s) |
| Frontend unit tests | **None meaningful exist.** `ng test` runs the old theme's Karma scaffolding (`CLAUDE.md`); not run |
| e2e, full suite, fresh database | **161 passed, 4 failed** of 165 (12.7 min). The 4 failures share one cause, the PERF-1 database stall: <br>• `perf` "every screen, timed": p95 server time 15,317 ms against a 500 ms limit. At one moment six unrelated endpoints (Calendar view, Special dates, Day operations, Customers, Confirmed events, Assistant attention) took 15–17 s, while every other call answered in under 400 ms. <br>• `roles` (sales-manager), `roles` (accounts) and `setup` (module switches): each failed waiting for a page's loading skeleton (still showing at 15 s) during that same stall. |
| Re-run of `roles` and `setup`, fresh database | **8 / 8 passed** (1.4 min): the three functional failures above were stall victims, not app faults |
| Accessibility tests | In the e2e run (`a11y.spec`) |
| Performance tests | In the e2e run (`perf.spec`); see §9 |

## 12. Production build

- **Frontend:** `ng build --configuration production` **passed**, no warnings. Built to check; not served.
- **Backend:** `dotnet build -c Release` **succeeded, 0 warnings, 0 errors**.
- **TypeScript:** `tsc --noEmit` on the app config **passed**.

## 13. Lint

`eslint` over `src` and `e2e-pw`: **619 findings** (562 errors, 57 warnings).
- **457** are three structural rules that clash with the project's conventions: `prefer-inject` 284, `prefer-standalone` 93, `prefer-on-push` 80. The project uses module-declared components and Eager change detection on purpose (`CLAUDE.md`).
- **The rest** is long-standing style debt: unused variables 54, `no-var` 47, `Object` type 17, and smaller groups.
- The redesign phases added only module-declared components (the same convention) and no other kind of finding (each phase's report has its before / after count).

## 14. Issues identified

| ID | Module | Description | Severity | Root cause | Status |
|---|---|---|---|---|---|
| PERF-1 | API / database | Reads stall up to 25 s under concurrent load | **P1** | Query memory-grant starvation on SQL Express (§9) | **Open**: needs a hosting decision and approval for query changes |
| PAY-1 | Payments | Razorpay never tested end to end | **P1** | No sandbox keys | **Blocked**: needs test keys |
| DEP-1 | Deployment | Not deployed; production database, migrations, host headers, alerts, backups not set up | **P1** | Not started (`Venexa_API/HANDOFF.md`) | **Open**: checklist |
| A11Y-1 | New Enquiry | Venue and Time pickers (ng-select) had no accessible name: the label pointed at the wrapper | P2 | `label for` on the host element | **Fixed**: `ariaLabel`; sweep shows 0 unlabelled fields |
| VIS-1 | Dashboard | Chart colours failed the palette validator (dark mode below the normal-vision floor) | P2 | The Phase 05 pair | **Fixed**: `--chart-1/2` point at the validated `--vx-series-1/2` |
| UI-1 | Invoice, quote, receipt pages | The sticky document bar could cover the totals on short screens | P2 | A sticky bar on a short viewport | **Fixed**: static below 760 px height |
| F8 | Shared services | The global error pop-up also appears on own-scope 404s and failed settings loads | P2 | The services don't skip the global dialog | **Open**: fix described in Phase 08.1; needs approval |
| SEC-1 | Session | Access token in `localStorage` | P2 | The existing design | **Open**: mitigate with a CSP on the web host |
| VER-1 | Sign-in | A successful password reset not verified end to end | P2 | No test mailbox | **Blocked** |
| XB-1 | Browsers | Firefox and Safari not tested | P2 | Not installed or downloaded | **Blocked** |
| UI-2 | Dashboard | 1 px horizontal overflow at 390 px | P3 | The period bar's width | **Fixed** |
| SEC-2 | Dependencies | `xlsx` advisory | P3 | The npm copy is abandoned | Open: use SheetJS's fixed build |
| SEC-3 | Deployment | The iframe embed needs framing allowed for `/enquire` | P3 | Host configuration | Open: checklist |
| UX-1 | Edit pages | No leave-page guard for unsaved changes (I18) | P3 | Not built | Open: decision |
| UX-2 | Sign-in | A wrong password is shown as a pop-up | P3 | Existing behaviour, test relies on it | Open: decision |
| API-1 | Customer quote | No reject or "ask for changes" | P3 | Not in the API | Open: product decision |
| API-2 | Enquiry page | No address, photos, capacities | P3 | Not in `public/info` | Open: product and API |
| PERF-2 | Frontend | Main bundle 914 kB raw | P3 | Shared module size | Open |
| LINT-1 | Code | 619 lint findings | P3 | Conventions and old debt | Open |
| OPS-1 | Day view | Now / Next uses the device clock | P3 | No venue time zone in the API | Open |

**No P0 issues were found.**

## 15. Issues fixed in this phase

| ID | Change | Files | Verified by |
|---|---|---|---|
| A11Y-1 | `ariaLabel="Venue"` and `ariaLabel="Time of event"` on the two ng-selects (ids and labels kept) | `usermodule/addquery/addquery.component.html` | Sweep: 0 unlabelled fields; `flows` and `a11y` New Enquiry tests in the full run |
| VIS-1 | `--chart-1/2` → `--vx-series-1/2`; the dashboard chart fallbacks updated | `assets/ui/luxe/tokens.css`, `dashboard/sections/dash-revenue.component.ts` | Palette validator (Phase 11): all checks pass in light and dark; dashboard screenshot |
| UI-1 | `.qp-actions` static when the viewport is under 760 px high | `assets/ui/luxe/components.css` | Code-reviewed; the sweep includes 1366×768 (static there) with no overflow |
| UI-2 | `.db-period-bar { min-width: 0; max-width: 100% }` | `dashboard/dashboard.component.scss` | Element scan: 0 elements past the edge at 390; sweep 0 overflow |

## 16. Deferred issues

These need a decision, API work or credentials, and are not quick fixes:
- PERF-1, PAY-1 and DEP-1 (P1), and F8, SEC-1, VER-1 and XB-1 (P2), as listed in §14.
- Earlier phases' deferred items, listed in their reports: F1–F7 (API gaps for money lists), Phase 11's missing breakdowns, Phase 12's portal gaps.

## 17. Remaining risks

1. **Database performance on the chosen production server is unknown.** The same stall will appear wherever query memory is this small.
2. **Real money through Razorpay is untested.**
3. **Firefox and Safari behaviour is untested.**
4. **No screen-reader session has been run.**
5. **The live server runs an older API build** (`Venexa_API/HANDOFF.md`). Deploying this build replaces it, but the deployment itself (migrations on real data, configuration) carries the usual risk and needs a backup first.

## 18. Final screenshots

`ui-review/final-audit/` holds **108 full-page screenshots** at 1440 and 390 px (Chrome, light), by module:
- `authentication`, `dashboard`, `crm`, `bookings`, `finance`, `event-operations`, `reports`, `settings`, `customer-portal`, `public-enquiry`;
- the customer portal also has its "waiting for acceptance" state.

Before / after sets for each phase are in `ui-review/phase-*`.

## 19. Production readiness recommendation

**Not yet production-ready.**

The application's screens, workflows, financial presentation, isolation and access control are verified to a good standard. Production readiness is not established until:
1. **PERF-1** is resolved: a production database with adequate memory, the four queries narrowed, and the probe re-run clean.
2. **PAY-1** is resolved: Razorpay tested end to end with sandbox keys (order, payment, webhook, refund in the dashboard), then live keys configured.
3. **DEP-1** is done: the deployment checklist (`VENEXA_PRODUCTION_READINESS_CHECKLIST.md`) completed, including a database backup before the migrations, alerts and monitoring.
4. **XB-1**: Firefox and Safari checked, or the supported browsers stated.

### Scores (out of 10, with evidence)

| Category | Score | Evidence |
|---|---|---|
| Overall UI/UX | 8.5 | One design system across 54 pages and both customer pages; 648 clean page loads; the phase scores were 8–9 |
| Functional reliability | 8.5 | Backend 625 / 625; e2e 161 / 165 (the 4 failures are PERF-1 stalls; the 3 affected functional specs passed 8 / 8 on re-run); every workflow step mapped to a test (§4); reset and Razorpay blocked |
| Frontend architecture | 7 | Lazy-loaded modules, shared design system, services per area. Conventions differ from Angular's current defaults (619 lint findings); no component unit tests |
| Backend integration | 8 | Every figure from the API; own-scope and error states handled; F8 pop-up still open |
| Security | 8 | 401 unauthenticated, headers, rate limits, HttpOnly refresh cookie, isolation verified, no secrets in Git. The `localStorage` token and the host CSP are still to do |
| Financial accuracy | 9 | 0 differences across 37 ledgers and 22 invoiced bookings; customer and staff identical; no browser money maths except two documented sums |
| Responsive design | 9 | 0 problems at 7 sizes, 3 in Edge, and dark |
| Accessibility | 8 | Contrast and focus in both themes on every page and dialog checked; names and labels clean. No screen-reader session |
| Performance | 5 | Fast in the common case (p95 ~100 ms), but reproducible 7–25 s stalls on this database server (PERF-1) |
| Customer experience | 8.5 | Phase 12 pages verified; reject, photos and Razorpay missing |
| Production readiness | 5 | Builds and tests are green, but the P1 items above aren't closed and deployment hasn't started |
