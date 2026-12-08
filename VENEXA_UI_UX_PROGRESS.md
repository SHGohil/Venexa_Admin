# Venexa: UI/UX transformation progress

*Updated at the end of every phase. Statuses: **NOT STARTED** · **IN PROGRESS** · **COMPLETED** · **BLOCKED**. Approval: **PENDING** · **APPROVED** · **CHANGES REQUESTED** · n/a.*

## Summary

| Phase | Name | Status | Approval | Updated |
|---|---|---|---|---|
| 00 | Dashboard prototype | COMPLETED | APPROVED (visual design) | 03 Dec 2026 |
| 01 | Prototype analysis and implementation audit | COMPLETED | APPROVED (owner started Phase 02) | 03 Dec 2026 |
| 02 | Design system foundation | COMPLETED | APPROVED (owner started Phase 03) | 03 Dec 2026 |
| 03 | Motion and animation system | COMPLETED | APPROVED (owner started Phase 04) | 03 Dec 2026 |
| 04 | Application shell and navigation (switch goes global) | COMPLETED | APPROVED (owner started Phase 05) | 03 Dec 2026 |
| 05 | Premium dashboard | COMPLETED | APPROVED (owner started Phase 06) | 04 Dec 2026 |
| 06 | Enquiries and CRM | COMPLETED | APPROVED (owner started Phase 07) | 04 Dec 2026 |
| 07 | Bookings and calendar | COMPLETED | APPROVED (owner started Phase 08) | 04 Dec 2026 |
| 08 | Finance and documents (with 08.1 corrections) | COMPLETED | APPROVED (owner started Phase 09) | 04 Dec 2026 |
| 09 | Event operations | COMPLETED | APPROVED (owner started Phase 10) | 04 Dec 2026 |
| 10 | Authentication and settings (with 10.1 corrections) | COMPLETED | APPROVED (owner started Phase 11) | 04 Dec 2026 |
| 11 | Business reports and analytics | COMPLETED | APPROVED (owner started Phase 12) | 05 Dec 2026 |
| 12 | Customer portal and public enquiry page | COMPLETED | APPROVED (owner started Phase 13) | 05 Dec 2026 |
| 13 | Application-wide QA and production readiness | COMPLETED (audit and fixes); **production readiness NOT established** (P1 items open) | APPROVED (owner started performance engineering) | 05 Dec 2026 |
| P | Performance engineering audit and optimisation | COMPLETED; stall (PERF-1) fixed; score 5 → 7.5 | APPROVED (owner started Phase 15) | 05 Dec 2026 |
| 15 | Production hardening and deployment readiness audit | COMPLETED (audit, local staging rehearsal, runbooks); **go-live NOT recommended yet** (4 P0, 10 P1, mostly infrastructure) | APPROVED (owner started Phase 16) | 05 Dec 2026 |
| 16 | Cloud-independent deployment architecture and infrastructure gap assessment | COMPLETED (assessment only); recommended: one Linux VM per venue + Azure SQL (or SQL Express), ~US$66 (India) / ~US$72 (UAE) a month; overall deployment readiness 5/10 | APPROVED (owner started Phase 17) | 05 Dec 2026 |
| 17 | Consolidated audit findings, remediation and verification | COMPLETED (batch fixes; e2e NOT run, declined); 7 defects fixed, 4 P0 and 11 P1 blocked on environment or decisions; production readiness 4.5 → 5 | PENDING | 05 Dec 2026 |
| 18 | Complete UI/UX, backend bug fixing and quality pass (branch `quality/dec-2026`) | COMPLETED; 25 UI findings (24 fixed), 25 backend defects fixed, 3 owner decisions held; API 714/714, Karma 69/69, e2e 221 passed 0 failed | PENDING | 08 Dec 2026 |

---

## Phase 00: Dashboard prototype

- **Status:** COMPLETED · **Approval:** APPROVED
- **Known issues from Phase 01, now resolved in Phase 02:**
  - `roles.spec` 3/6 (no `.ui-nav` on the luxe sidebar): fixed, passes.
  - `.vx-sk` skeletons invisible to the e2e "loaded" check: the dashboard now uses `ui-skeleton`.
  - 5 hex values in `dashboard.component.scss`: removed (tokens only).
  - Prototype-only `vx-*` component classes: retired; the dashboard uses the shared `ui-*` system.
- **Still open:** the temporary `preview` configuration (see Phase 02 known issues).

## Phase 01: Prototype analysis and implementation audit

- **Status:** COMPLETED · **Approval:** APPROVED
- Deliverables: `VENEXA_PROTOTYPE_ANALYSIS.md`, `VENEXA_EXISTING_UI_INVENTORY.md`, `VENEXA_COMPONENT_INVENTORY.md`, `VENEXA_UI_UX_IMPLEMENTATION_PLAN.md`, this tracker. No application files changed.

## Phase 02: Design system foundation

- **Status:** COMPLETED · **Approval:** APPROVED
- **Completed tasks**
  - [x] Reviewed the Phase 01 documents, the prototype, theme.css, shared components and conventions
  - [x] Token architecture: `luxe/tokens.css` (scales at `:root`; palette and semantic tokens at `:root.vx-luxe`, light and dark), documented in `VENEXA_DESIGN_TOKENS.md`
  - [x] Typography system (Manrope / Inter / DM Serif Display roles, with fallbacks)
  - [x] Component layer: `luxe/components.css` restyles every shared `ui-*` class and adds the missing ones (outline and danger-text buttons, loading state, radio, switch, file button, form sections and actions, count pill, trend, segmented control, pager, row actions, tooltip, drawer, note, bar, ledger, stats, timeline, attention list, chart tooltip, divider, kicker, SweetAlert, toast, loading bar)
  - [x] Shell split into `luxe/shell.css`; the prototype's `luxe.css` removed
  - [x] Shared components improved: `PageHeaderComponent` (optional `kicker`), `ModalService` (`'sm'` and `'drawer'` sizes), sidebar (`.ui-nav` hook), header (shared breadcrumb, tooltip), `StatusBadgeComponent` and `EmptyStateComponent` (restyled through the system)
  - [x] Dashboard moved onto the shared classes (layout-only SCSS, tokens only)
  - [x] Representative screens: Follow-ups, Customers (detail as a drawer), Business profile, added to the skin's routes
  - [x] Review switch (`?skin=luxe` / `?skin=classic`) to preview any page in the new system
  - [x] Living style guide `/assets/ui/preview.html` (light and dark)
  - [x] Validation: builds, lint, e2e, accessibility, 34-view responsive sweep, interaction checks, contrast table (see `VENEXA_DESIGN_SYSTEM_VALIDATION.md`)
  - [x] Pre-existing contrast defect fixed: Payments and Invoices badge text now uses the `-ink` tokens
  - [x] Documentation: `VENEXA_DESIGN_SYSTEM.md`, `VENEXA_DESIGN_TOKENS.md`, `VENEXA_COMPONENT_STANDARDS.md`, `VENEXA_DESIGN_SYSTEM_VALIDATION.md`, this tracker
- **Pending tasks (after your review)**
  - [ ] Remove the temporary `preview` configuration (`angular.json`) and `src/environments/environment.preview.ts`; stop the preview stack and drop `VenexaPreview`
  - [ ] Commit Phases 00–02 on a branch (nothing is committed yet)
  - [ ] Self-host the fonts (needs your OK to download the font files into the repo)
- **Files modified (24)**
  - `angular.json` (style layers; temporary `preview` config) · `src/index.html` (fonts)
  - `src/assets/ui/theme.css` (2 lines: classic fallback for `'sm'` and drawer dialogs) · `src/assets/ui/preview.html` (style guide)
  - `src/app/shared/components/sidebar/sidebar.component.{html,ts}` · `header/header.component.{html,ts}` · `page-header/page-header.component.{html,ts}`
  - `src/app/shared/services/modal.service.ts`
  - `src/app/components/apps/admin/admin.module.ts` · `dashboard/dashboard.component.{html,scss,ts}`
  - `usermodule/followups/followups.component.{html,scss}` · `customers/customers.component.{html,scss,ts}` · `business-settings/business-settings.component.{html,scss}`
  - `usermodule/payments/payments.component.scss`, `usermodule/invoices/invoices.component.scss` (colour tokens only)
- **Files created:** `src/assets/ui/luxe/{tokens,components,shell}.css`, `src/app/shared/services/prototype-skin.service.ts`, `dashboard/count-up.directive.ts`, `src/assets/brand/venexa-mark-luxe.svg`, `src/environments/environment.preview.ts` (temporary), the 9 `VENEXA_*.md` documents, `prototype-review/phase02/*.png`
- **Tests executed:** dev and production builds ✅; ESLint, no new findings ✅; e2e final run `pages a11y roles privacy automations branding observability`: **101/101** ✅; earlier run with `setup` and `flows`: 114/117 (all 3 resolved: 2 contrast fixes, 1 test-data clash); `a11y` 0 findings light and dark ✅; 34-view Playwright sweep (0 overflow, 0 console errors, 0 failed calls) ✅; interaction checks in both themes ✅
- **Known issues**
  - Temporary preview configuration still present (kept so the review environment keeps working).
  - The skin is still route-gated: the shell changes when you move between migrated and classic pages (Phase 04).
  - Fonts load from Google Fonts (fallbacks declared).
  - `ToastService` has only a success style (error and info tones need an API addition, a later phase).
  - Destructive SweetAlert confirms are teal unless a screen opts in with `ui-swal-danger` (none do yet).
  - Not run: `run-e2e.ps1` on a fresh database (ports in use); specs `credit`, `documents`, `pricing`, `people`, `postpone`, `import`, `sharing`, `perf`. No screen-reader or physical-device test.
  - The placeholder logo is still a placeholder.

## Phase 03: Motion and animation system

- **Status:** COMPLETED · **Approval:** APPROVED
- **Completed tasks**
  - [x] Reviewed all nine earlier documents, the prototype and the existing motion (inventory in `VENEXA_MOTION_IMPLEMENTATION.md` §1)
  - [x] Motion tokens: 7 durations, 5 easings, distances, scale, delays, loop timings, role aliases, 5 composite transitions; reduced-motion overrides
  - [x] All existing transitions and animations moved onto the tokens (≈15 hard-coded values removed); entrances use `backwards` fill
  - [x] Navigation: sidebar rail and groups, active indicator, nav hover, phone drawer and scrim, header controls, breadcrumb fade, page entrance
  - [x] Buttons (hover, press, loading), interactive cards and KPI (lift only when clickable), form focus and validation, status badge cross-fade
  - [x] Dialogs, drawer, SweetAlert (bounce replaced), dropdowns, CDK menus, ng-select panel, tooltips, backdrops, toasts (enter and `animate.leave`)
  - [x] Dashboard: count-up outside the zone and only on change; chart morphs in place; section and KPI stagger on tokens
  - [x] Loading: compositor-only skeleton shimmer; confirmed that failures end it; table content fade
  - [x] Expand and collapse utilities (`.ui-collapse`, `<details>`), revealed-field entrance (`animate.enter`)
  - [x] Reduced motion: targeted (no travel, no count-up or chart draw; spinner kept)
  - [x] Validation in the running app (46/46), performance at 1× and 4× with an idle baseline, regression suites; documentation
- **Files modified:** `src/assets/ui/luxe/tokens.css`, `components.css`, `shell.css`; `dashboard/count-up.directive.ts`, `dashboard.component.{ts,html,scss}`; `shared/components/toast-container/toast-container.component.html`; `shared/components/header/header.component.{ts,html}`; `usermodule/followups/followups.component.html`. **Created:** `VENEXA_MOTION_DESIGN_SYSTEM.md`, `VENEXA_MOTION_IMPLEMENTATION.md`, `VENEXA_MOTION_VALIDATION.md`, `prototype-review/phase03/*`
- **Tests executed:** motion checks 46/46; dev and production builds ✅; ESLint (no new findings vs `HEAD`); full suite except perf 126/132 and luxe-related specs on a fresh DB 119/125, every failure classified as data, test or environment (`VENEXA_MOTION_VALIDATION.md` §4)
- **Known issues**
  - Sidebar rail animation re-lays out the page each frame: smooth at normal speed, 3–4 slow frames at 4× CPU (pre-existing technique). Fix planned in Phase 04 (overlay + transform).
  - No exit animation for CDK dialogs, the drawer or dropdowns (deliberate: no delay on routine actions).
  - The chart keeps its colours if the theme is toggled while on the dashboard (pre-existing).
  - The preview API sometimes stalls for about 20s server-wide (seen in the logs); it makes e2e tests that wait 15s fail intermittently. API-side, outside this phase.
  - `credit.spec.ts` hard-codes port 5096 (test portability).
  - Temporary preview config is still present (as after Phase 02); nothing is committed yet.

## Phase 04: Application shell and navigation

- **Status:** COMPLETED · **Approval:** APPROVED
- **Docs:** `VENEXA_APPLICATION_SHELL_DESIGN.md`, `VENEXA_NAVIGATION_ARCHITECTURE.md`, `VENEXA_RESPONSIVE_LAYOUT_VALIDATION.md`, `VENEXA_APPLICATION_SHELL_TEST_REPORT.md`. Screens: `prototype-review/phase04/`.
- **Done:**
  - The design system is the default on every shell route (sign-in, portal and enquiry excluded; `?skin=classic` escape hatch).
  - Menu regrouped into Sales, Bookings, Event operations, Finance, Insights, Settings, Administration (same 40 items, paths, titles, permissions); one icon per item (14 icons added).
  - Detail-aware breadcrumb; automatic page kicker from the menu group; account panel with name and role; "Recent changes" notification panel.
  - Rail by default at 992–1279; FLIP rail animation (Phase 03 follow-up).
  - Fixed: logo and root crumb sent signed-in people to the sign-in page; the phone drawer stayed open after navigation on a narrowed window; 48px sideways scroll on Follow-ups at 768; Access Log filter row overflowing on a phone; three contrast findings (control border on sand, disabled primary button mid-transition, headings overriding a component's own colour).
- **Validated:** 52/52 shell checks (incl. 7 roles), 47 routes × 5 widths, e2e 123/132 on the first run; 7 of the 9 failures passed on re-run against a fresh database, the a11y spec passes 7/7 three times in a row, and `credit.spec.ts` fails only because it hard-codes port 5096. Lint: one fewer finding than before. Production build passes.
- **Known limitations:** see the shell design doc §8 (module internals keep their classic details until their phase; collapsed state not persisted; one heavy frame on a 4× throttled CPU).

## Phase 05: Premium dashboard

- **Status:** COMPLETED · **Approval:** APPROVED (owner started Phase 06)
- **Docs:** `VENEXA_DASHBOARD_IMPLEMENTATION.md`, `VENEXA_DASHBOARD_API_MAPPING.md`, `VENEXA_DASHBOARD_VALIDATION.md`, `VENEXA_DASHBOARD_UI_REVIEW.md`. Screens: `prototype-review/phase05/`.
- **Done:**
  - Figures corrected to the API's definitions: **Enquiries received** (creation date, not event date), **Revenue billed** (invoices incl. GST, less credit notes) with **collected** shown separately, **Pending payments** "as of today".
  - Period filter (Today, This week, This month, This quarter, This financial year April–March, Custom ≤ 366 days) that re-queries Insights, with like-for-like comparisons; race-safe; remembered.
  - Upcoming events and recent enquiries open the booking in the shared dialog; Received column; "your own bookings only" for own-scoped roles.
  - Loading, empty and error-with-retry states per widget; the chart follows a live theme switch.
  - Split into a signal data service, six OnPush standalone sections, models and a shared formatter (`shared/utils/format.ts`).
- **Validated:** dashboard script 89/89 (figures equal the API for every period, five roles, six widths, dark, reduced motion); shell 52/52; e2e 127/132 (the 5 failures are the port-5096 credit test and four booking-clash failures on a reused database, none touching the dashboard; not re-run on a fresh copy); lint no new findings; production build passes.
- **Known limitations:** 18 requests per visit and a full download for recent enquiries (API gaps A1, A4); no confirmation-date figure (A2); monthly chart only (A3); the global error pop-up still appears when a non-Insights call fails; Operations and Floor staff have no `dashboard.view` (a permission decision).

## Phase 06: Enquiries and CRM

- **Status:** COMPLETED · **Approval:** APPROVED (owner started Phase 07)
- **Branch:** `ui/luxe-redesign` (local, not pushed): one commit for Phases 00–05, one for Phase 06.
- **Docs:** `VENEXA_CRM_IMPLEMENTATION.md`. Screens (before and after): `prototype-review/phase06/`.
- **Done:**
  - New Enquiry: numbered steps with help lines, two columns at most, shared switch and required markers, sticky save bar on phones. Field order and every hook unchanged.
  - Messages: notes as `.ui-note`, counts as a `ui-stats` strip, an outbox filter as `ui-seg` (was a second tab row), status badges, switches, shared pager, settings as form sections.
  - Assistant: attention list and finder side by side on wide screens, status badges, notes, a draft panel, quote table alignment.
  - Notifications: shared empty state. Event follow-ups (edit dialog): inset panel, Overdue badge.
  - Follow-ups and Customers: done in Phase 02, re-checked here.
  - Shared: `td.ui-td-stack` for long text cells on phones (documented in the component standards).
  - HTML and SCSS only; no TypeScript, service or API change.
- **Validated:** e2e **133/133** on a fresh database (`run-e2e.ps1`); New Enquiry payload identical before and after; 6 routes × 5 widths + dark with 0 overflow, 0 failed calls; lint unchanged (38/38, pre-existing); production build passes.
- **Known limitations:** two template helpers (`statusClass`, `tagClass`) are now unused but kept (no TS changes in this phase); Notifications shows every card at once (paging is a behaviour change); "How did they hear of us?" sits alone on its row (moving it is decision 9).

## Phase 07: Bookings and calendar

- **Status:** COMPLETED · **Approval:** APPROVED (owner started Phase 08)
- **Branch:** `ui/luxe-redesign` (local, not pushed), its own commit.
- **Docs:** `VENEXA_BOOKING_IMPLEMENTATION.md`, `VENEXA_CALENDAR_DESIGN.md`, `VENEXA_BOOKING_WORKFLOW_MAPPING.md`, `VENEXA_AVAILABILITY_VALIDATION.md`, `VENEXA_BOOKING_UI_VALIDATION.md`. Screens: `prototype-review/phase07/`. Two documents the brief named (`VENEXA_ENQUIRIES_IMPLEMENTATION.md`, `VENEXA_SALES_WORKFLOW_DESIGN.md`) never existed; Phase 06 is in `VENEXA_CRM_IMPLEMENTATION.md`.
- **Done:**
  - **Calendar:** Month, Week and Agenda views (Agenda on phones); display-only hall filter (remembered); month summary from the API's statuses; lapsed holds never shown as live; special dates in champagne; chosen-day panel with "New enquiry on <day>"; four unused calls and the whole-year download removed.
  - **Booking list:** the Daily Report, Today's Events and Confirmed Events share one booking table (status, hold time, Cancelled, owner, Details). The Daily Report has a year status strip instead of five charts, Find / Hall / Executive / Order filters, inline date errors, a one-day range allowed, a load-failure state, paging of 50, and exports what is shown.
  - **Booking page** `/admin/bookings/:id` (new): status, details, hold, money (`payments.view`), invoices, follow-ups, actions, cancellation, history; own-scope refusals said on the page.
  - **Booking dialog** grouped, notes on the system. **Hold panel** says "Hold lapsed". **Approvals** as a table with a titled comparison dialog. **Special dates** explained.
  - **New Enquiry:** calendar prefill; a failed free-slot check is now said instead of offering every slot.
- **Validated:**
  - e2e on fresh databases: 138/138 (five new tests in `bookings.spec.ts`); after the last fixes 137/138, the one failure being a timing flaw in the session-renewal test, fixed in the test and then passing twice (`VENEXA_BOOKING_UI_VALIDATION.md` §1, §6, §7).
  - Sweep: 88 views (11 screens × 6 widths + dark) with 0 overflow, 0 failed calls, 0 errors. Role walk over 7 roles: 1 pop-up found and fixed.
  - 15 scripted interaction checks (1 ordering bug found and fixed); hold extend and a lapsed hold checked on the review copy.
  - Lint 133 → 128 on the touched folders; production build passes.
- **Known limitations:** API gaps C1–C8 in `VENEXA_BOOKING_IMPLEMENTATION.md` §4. Most visible: a multi-day booking shows on its first day only in the calendar; no pending-approval or cancelled marker in the calendar. `Events/owners` can exceed the perf command limit as users grow. Failure states reviewed in code, not forced.

## Phase 08: Finance, payments and documents

- **Status:** COMPLETED (after the Phase 08.1 corrections and verification below) · **Approval:** APPROVED (owner started Phase 09)
- **Docs:** `VENEXA_FINANCE_IMPLEMENTATION.md`, `VENEXA_FINANCE_API_MAPPING.md`, `VENEXA_PAYMENT_WORKFLOW_VALIDATION.md`, `VENEXA_DOCUMENT_DESIGN_VALIDATION.md`, `VENEXA_FINANCE_UI_REVIEW.md`. Screens: `prototype-review/phase08/`.
- **Done:**
  - **Shared:** one status badge for every money and document state (`<app-fin-status>`); a screen-only document frame (sticky bar, framed sheet, the line table scrolling inside the sheet up to 1100px).
  - **Booking ledger:** one money band with relations spelled out; plan, entries and agreements in the main column; customer link, date and cancellation in a side column.
  - **Payments:** status filter, Next due, and an honest failure state (it used to say "Nothing is due").
  - **Quotes:** list badges; editor sections and a server-totals panel ("Taxable value", "Total payable").
  - **Invoices:** event date and badges in the list; document bar and cancelled note on the document.
  - **Credit notes, agreements and the email dialog:** credit notes as a titled panel with a strip; the agreement signing track (written → sent → signed); email notices on the system tones.
  - **Reports and pricing:** Cancellations and Accounts export as strips; rate card and packages with badges, quieter inactive rows and package cards.
  - **Print:** the loading bar no longer prints.
- **Verified:**
  - Run A, full e2e: 134/138; three failures were wording and hooks this phase changed (fixed), one a server stall.
  - Run B, targeted, after the fixes: 25/25 passed, including credit, cancelling with a refund, the three document tests, recording a payment, customer pays (simulated) and Indian grouping. The run was then stopped by Claude Code for low memory.
  - Sweep: 88 views, 0 overflow.
  - Role walk: 5 roles × 11 routes.
  - PDFs: quote, invoice and receipt downloaded.
  - Print rendering: the sheet only.
- **Pending (needs enough free memory):**
  1. Re-run `sharing`, `pricing` and `perf`.
  2. Production build.
  3. Lint on the touched folders.
  4. Then mark COMPLETED.

  `VenexaE2E` (the e2e throwaway database) was left behind by the stopped run; the next `run-e2e.ps1` drops it first.
- **Known limitations:** F1–F8 in `VENEXA_FINANCE_API_MAPPING.md` §3 (no cross-booking payments, receipts or credit-note lists, no document centre, no refund states, no WhatsApp PDFs, the own-scope pop-up); the customer portal is not redesigned (Phase 10); Razorpay not tested (no credentials).

## Phase 08.1: financial accuracy, bug fixes and final verification

- **Status:** COMPLETED · **Approval:** APPROVED (with Phase 08)
- **Docs:** `VENEXA_PHASE_08_FINAL_REVIEW.md` (the review), `VENEXA_PHASE_08_1_CORRECTION_REPORT.md` (the corrections). Evidence: `prototype-review/phase08-1/`.
- **Fixed and verified:**
  - **I2:** quote totals are never shown stale (pending, incomplete and failed states, Try again, out-of-order answers ignored; plus three stale paths the review missed and a wrong IGST hint).
  - **I3, I4, I5:** captions match `PaymentLedger.Compute`.
  - **I9:** six destructive confirmations are red.
  - **I11:** the booking's payments on the invoice page, labelled as whole-booking figures.
  - **I22:** deposits marked as held.
  - **I23:** an overpayment is explained, not shown as a negative amount.
- **Verification:**
  - Full e2e on a fresh database: **143/143** (sharing, pricing, perf (p95 17 ms) and a11y included; 5 new `finance.spec` tests).
  - Production build passes.
  - Lint on the finance folders: 105, unchanged from before Phase 08.
  - Responsive sweep after the final changes: 96 views, 0 problems.
  - Danger confirmations: 6/6.
- **Deferred:**
  - **F8** (the global pop-up beside a page's own "not found"): needs shared-service flags and one error handler in `QuotesComponent.open`; ready fix in the report, needs approval.
  - **I18** (unsaved-change warning): needs a dialog close guard in shared code.
- **Remaining:**
  - F1–F7 (API).
  - The customer portal (Phase 10).
  - Razorpay untested.
  - Credit-note and agreement PDFs not downloaded.
  - The 25-second server stalls: investigated (likely contributors: no read-committed snapshot, EF retry delays, possible thread-pool starvation); a backend item.
- **Recommended next:** approve Phase 08 and decide F8; then Phase 09 (event operations).

## Phase 09: Event operations

- **Status:** COMPLETED · **Approval:** APPROVED (owner started Phase 10)
- **Report:** `VENEXA_PHASE_09_EVENT_OPERATIONS_REPORT.md` (screenshots in `ui-review/phase-09/`).
- **Screens:**
  - Day operations: a day-at-a-glance strip, event cards with a run-of-show timeline and clock-based Now/Next for today, team and layout panels, and a sticky task list.
  - Event operations page: booking strip, tab counts, labelled line editors, unsaved-changes markers, task header and form, danger delete, seats-against-guests warning, plan key. The SVG plan is unchanged.
  - Function sheets list: badges, stats, state groups and a failure state.
  - Function sheet editor: state panel, numbered sections, totals against the booking, a bottom action bar.
  - Function sheet print: document bar only, plus an "Earlier version" badge and note. The paper is unchanged.
  - Standard checklist: rows, badges, unsaved indicator, and a failure state that no longer offers Save over an empty list.
- **Unchanged:** no backend, API, schema, auth or permission change, and no shared service or design-system file changed.
- **Verified:**
  - Responsive sweep: 72 views (6 widths light, 2 dark) with 0 overflow, 0 failed calls and 0 script errors.
  - New `e2e-pw/operations.spec.ts`: 4 / 4 on the review stack.
  - Production build passed.
  - Lint: only pre-existing rule types.
  - Full e2e on a fresh database: 147 / 147 passed. After the final accessibility fix, operations, flows, pages and a11y were re-run: 105 / 105 passed.
- **Open:**
  - Now/Next uses the browser clock: there is no venue time zone in the API.
  - No leave-page guard for unsaved changes (I18).
  - The phone run-of-show editor is long.
  - Multi-day Day select and Issue not exercised this phase.
- **Recommended next:** owner review of Phase 09; then Phase 10 (reports, settings and onboarding).

## Phase 10: Authentication and settings

- **Status:** COMPLETED · **Approval:** PENDING
- **Report:** `VENEXA_PHASE_10_AUTH_SETTINGS_REPORT.md` (screenshots in `ui-review/phase-10/`).
- **Sign-in:** the sign-in page (with forgot password and reset) is on the design system: two panes, "Username or email" (what the API accepts), show or hide password, loading states and numbered reset steps. The authentication logic is unchanged.
- **Settings screens:** 20 routes in the Settings and Administration menus. 16 were transformed with the new `.ui-set` sections. Rate Card, Packages & Seasons, Special Dates and Standard Checklist keep their Phase 07–09 design and gain the related-settings strip.
- **Navigation:** a new `<app-settings-nav>` strip shows each page's related settings, in five groups. The menu order is unchanged (T34).
- **Fixed:**
  - Settings that fail to load no longer offer Save over the real values (11 pages).
  - Lists that fail to load say so.
  - The Users table no longer clips its last column.
  - User and role delete confirmations had reversed colours; these and the other destructive actions now use the danger style.
- **Verified:**
  - Sweep: 208 views (light at 6 widths, dark, and dialogs) with 0 overflow, 0 failed calls and 0 script errors.
  - New `settings.spec`: 4 / 4 on the review stack.
  - Production build passed.
  - Lint: only the pre-existing kinds of finding (+1 `prefer-standalone` on the new component).
  - Full e2e on a fresh database: 151 / 151 passed.
- **Screen status:**
  - **Transformed:** sign-in, forgot, reset, Getting Set Up, Business Profile, Master Data, Rooms, Cancellation Policy, Privacy, Import, Customer Portal, Documents & Email, Website Enquiries, Automations, Accounting & Calendar, Assistant, Users, Roles, Access Log.
  - **Strip only:** Rate Card, Packages & Seasons, Special Dates, Standard Checklist.
- **Open:**
  - A failed load also shows the global pop-up (the shared services do not skip it; needs approval).
  - No leave-page guard.
  - A wrong password is still a pop-up.
  - No screen-reader audit.
- **Recommended next:** owner review of Phase 10. Then business reports, the customer portal and public enquiry, and the final QA (not started).

## Phase 10.1: sign-in and settings, final review, corrections and verification

- **Status:** COMPLETED · **Approval:** APPROVED (owner started Phase 11)
- **Report:** `VENEXA_PHASE_10_1_FINAL_VERIFICATION_REPORT.md` (screenshots in `ui-review/phase-10-1/`).
- **Information architecture:**
  - a new **All settings** page (`/settings`): groups, a description per screen, search, permission-aware;
  - a menu entry and a breadcrumb "All settings › …";
  - the strip leads back to it;
  - one shared list (`SETTINGS_GROUPS`) for all three;
  - page titles, kickers and descriptions aligned with the menu.
- **Accessibility:**
  - switches are named by the setting and described by its effect;
  - row menus are named per row;
  - the sign-in brand pane is exposed;
  - error links are conditional;
  - the a11y spec now covers sign-in and three settings dialogs in both themes (0 findings).
- **Responsive:** the Users table fits tablets; the strip leads with its links on a phone.
- **Verified:**
  - sweep: 216 views and dialogs, 0 overflow, 0 failed calls, 0 script errors;
  - the new and changed specs: 8 / 8 on the review stack;
  - production build passed;
  - lint equal to the Phase 10 commit, plus one `prefer-standalone` (convention);
  - full e2e on a fresh database: 154 / 157 in a run broken by the machine sleeping (14.9 h). The 3 failures (`flows` ×2, `observability`; not in sign-in or settings) passed 15 / 15 on a fresh re-run of their specs.
- **Open (needs a decision):**
  - the global pop-up on a failed load (F8 family);
  - the wrong password shown as a pop-up;
  - a leave-page guard;
  - a successful reset is not testable without a test mailbox.

## Phase 11: Business reports and analytics

- **Status:** COMPLETED · **Approval:** APPROVED (owner started Phase 12)
- **Report:** `VENEXA_PHASE_11_REPORTS_ANALYTICS_REPORT.md` (screenshots in `ui-review/phase-11/`).
- **Scope:** Business reports (`/admin/insights`) is the one analytics screen. The other report-like screens (Daily Report, Cancellations, Payments, Accounts Export, dashboard) were done in Phases 05–08 and are unchanged. Notifications is a feed, not a report.
- **Changes:**
  - **Four blocks by time frame:** enquiries in the period; invoiced and received in the period (chart and table); from today (overdue, next 90 days, money expected); breakdowns.
  - **Filters:** 7 quick periods shown as pressed, reset, and the limits stated.
  - **Tables:** sortable, with `aria-sort`.
  - **Excel:** records the filters, and its labels match the page.
  - **Definitions** beside every money figure.
  - **New validated chart tokens:** `--chart-series-1/2`.
- **Verified:**
  - new `insights.spec`: 3 / 3, checking the page against its own API response, the presets and the 366-day refusal, sorting and the Excel file read back;
  - chart tooltip in both themes;
  - 32 views clean;
  - production build passed;
  - lint unchanged;
  - full e2e on a fresh database: 160 / 160 passed.
- **Open:**
  - the dashboard's chart colours fail the palette validator (recommended next);
  - no API for room, event-type, payment-method or follow-up breakdowns, or for past "overdue";
  - period comparison needs a decision.

## Phase 12: Customer portal and public enquiry page

- **Status:** COMPLETED · **Approval:** APPROVED (owner started Phase 13)
- **Report:** `VENEXA_PHASE_12_CUSTOMER_EXPERIENCE_REPORT.md` (screenshots in `ui-review/phase-12/`).
- **What exists:** one private-link page per booking (no customer accounts) and one public enquiry page. No quote reject, profile or password exists in the API, so none is shown.
- **Changes:**
  - both pages on the design system with the venue's name and logo (decision #7 answered);
  - **Portal:** "What needs your attention" first, section links, the quote as a document with an explicit acceptance summary, the agreement with what is recorded, payments in three figures with plan, receipts, invoices and credit notes, and a structured function sheet;
  - **Enquiry page:** a four-step indicator, venue and time tiles, a 44 px calendar, labelled required and optional fields, a sending spinner, a summary panel, and a confirmation with what was sent.
- **Verified:**
  - new `customer.spec`: 3 / 3, covering next steps, **data isolation** (another booking's invoice and quote refused through a link) and the enquiry form's refusal, failure and double-click;
  - customer-page contrast and focus in both themes: 0 findings;
  - 40 views clean;
  - production build passed;
  - lint unchanged;
  - full e2e on a fresh database: 164 / 165. The one failure was a Playwright trace-file error in `roles` (not a customer page); a re-run of `roles` passed 6 / 6.
- **Open:**
  - no quote reject in the API;
  - the public page has no address, photos or capacities (not in the API);
  - Razorpay untested (no sandbox);
  - no screen-reader session.

## Phase 13: Application-wide QA, production readiness and final audit

- **Status:** COMPLETED as an audit with fixes · **Approval:** PENDING · **Production readiness:** NOT established
- **Reports:** `VENEXA_PHASE_13_FINAL_QA_REPORT.md`, `VENEXA_PRODUCTION_READINESS_CHECKLIST.md`; screenshots in `ui-review/final-audit/<module>/`.
- **Verified:**
  - 54 pages, 648 page loads (Chrome at 7 sizes, Edge at 3, dark): 0 overflow, failed calls, errors, unnamed controls or unlabelled fields;
  - backend 625 / 625;
  - e2e: 161 / 165, all 4 failures the PERF-1 stall (`perf` p95 15.3 s; 3 specs timing out during it, which then passed 8 / 8 on re-run);
  - financial cross-check: 37 ledgers, 22 invoiced bookings, the customer page against staff, all 0 differences;
  - security checks (401, headers, rate limits, Swagger off, no secrets in Git, isolation);
  - production and Release builds clean.
- **Fixed:**
  - A11Y-1: the New Enquiry pickers had no names;
  - VIS-1: the dashboard chart colours now pass the palette validator;
  - UI-1: the sticky document bar on short screens;
  - UI-2: a 1 px overflow on the dashboard.
- **Open, P1:**
  - **PERF-1** database stalls (memory-grant starvation on SQL Express; root cause found, needs hosting and query decisions);
  - **PAY-1** Razorpay untested;
  - **DEP-1** deployment not started.
- **Open, P2:**
  - F8;
  - the access token in `localStorage`, to be mitigated with a CSP on the host;
  - password reset not verified end to end (no mailbox);
  - Firefox and Safari untested (not installed). Tasks as in `VENEXA_UI_UX_IMPLEMENTATION_PLAN.md`.

---


## Performance engineering (after Phase 13)

- **Status:** COMPLETED · **Approval:** APPROVED (owner started Phase 15) · **Report:** `VENEXA_PERFORMANCE_ENGINEERING_REPORT.md`; scripts and raw results in `ui-review/perf-engineering/`.
- **Root cause of the stalls (PERF-1):** two queries asked SQL Server for ~10.5 MB of query memory each (used 0.1–0.3 MB), because they sorted or de-duplicated `Events` rows that carry six `nvarchar(max)` columns. Four such requests filled the 47 MB grant pool and every query queued (`RESOURCE_SEMAPHORE`), for up to 25 s.
- **Fixed, no schema or API change:**
  - B1: the event lists sort only keys, in `EventsController.PageAndMapAsync`;
  - B2: the executives filter is built from narrow pairs, in `InsightsController.Filters`.
- **Effect:** at 4 callers over 4 minutes, p99 24,953 → 278 ms, slowest 25,553 → 1,096 ms, over 2 s 36 → 0, memory waits 460 → 0, 2.6× the throughput. At 8 callers the slowest was 586 ms. Full e2e 165 / 165, `perf.spec` p95 123 ms (was 15,317 ms in Phase 13).
- **Frontend:**
  - SheetJS loads on first export (every staff page downloads ~120 kB less);
  - an unused font family dropped;
  - the phone layout shift fixed (CLS 0.10–0.20 → ≤0.006 on booking, invoice, payments, operations).
  - Desktop LCP is 0.2–0.6 s on every page measured.
- **Open, needs approval:**
  - bounded lengths for `Events`' text columns (migration);
  - splitting `UsermoduleModule` (throttled phone LCP still ~5 s);
  - count-only endpoints for the bell and the dashboard list;
  - Read Committed Snapshot and the database edition in production.
- **Open, recommendation:** the calendar's remaining phone shift (0.11).
## Open decisions

| # | Decision | Needed by | Answer |
|---|---|---|---|
| 1 | Real logo | Phase 04 → still open | The placeholder mark remains; no logo file provided |
| 2 | Sidebar labels "Finance" / "Settings" | Phase 04 | Used in Phase 04 (with Sales, Bookings, Event operations, Insights, Administration); open for review |
| 3 | Keep the luxe dark palette | Phase 02 review | |
| 4 | Event name (the event type shown meanwhile) | Phase 05 → still open | Event type kept as the title; needs an API field (A6) |
| 5 | Calendar year or April–March year for the KPIs | Phase 05 | **April–March** used for "This financial year"; open for review |
| 6 | API improvements for the dashboard (currently excluded) | Phase 05 → still open | Seven listed in `VENEXA_DASHBOARD_API_MAPPING.md` §4; none implemented |
| 7 | Customer portal and public enquiry pages: exclude or light treatment | Phase 10 | **Full treatment** (Phase 12 brief): the design system with the venue's own name and logo |
| 8 | Print documents: keep or redesign | Phase 08 | |
| 9 | Product-level UX changes (booking workspace, merged lists): out of scope unless approved | Any | |
| 10 | **New:** card radius 16 (the prototype had 20) | Phase 02 review | |
| 11 | **New:** Customers' detail as a drawer (the prototype of the drawer pattern) | Phase 02 review | |
| 12 | **New:** self-host fonts (downloads font files into the repo) | Phase 02 review | |

## Phase 15: Production hardening and deployment readiness

- **Status:** COMPLETED (audit; no application code changed) · **Approval:** APPROVED (owner started Phase 16) · **Go-live:** NOT recommended yet.
- **Documents:**
  - `VENEXA_PHASE_15_PRODUCTION_HARDENING_REPORT.md`
  - `VENEXA_DEPLOYMENT_RUNBOOK.md`
  - `VENEXA_PRODUCTION_GO_LIVE_CHECKLIST.md`
  - `VENEXA_ROLLBACK_AND_RECOVERY_PLAN.md`
- **Verified:**
  - the Release build in Production mode refused a missing or short JWT key and missing or `http` CORS origins;
  - headers, 401, Swagger off, CORS, the sign-in rate limit (429) and error bodies without internals;
  - backup → verify → restore → `CHECKDB` → 0 row differences over 93 tables (throwaway copy);
  - migrations: no drift, 0 pending, idempotent script reviewed;
  - local staging rehearsal: 108 / 108 page loads clean, 8 users p99 80 ms;
  - backend 625 / 625;
  - production frontend build.
- **P0:**
  - no production or staging environment;
  - the frontend production API address is a placeholder;
  - no production backup schedule (Express, SIMPLE recovery);
  - the live server's older API may accept a made-up token (unconfirmed).
- **P1:**
  - rehearse the migration on a copy of the live backup;
  - a production restore test;
  - Razorpay (or launch with payments off);
  - keep local logs out of the publish output;
  - configuration list;
  - forwarded headers if a proxy is used;
  - web-host CSP;
  - alerts and an uptime monitor;
  - Safari and Firefox;
  - e-mail delivery.
- **SaaS:** not applicable today. The application is single-tenant (one venue per deployment); there are no tenants, onboarding, invitations or subscriptions.
- **Scores:**

  | Area | Score |
  |---|---|
  | Infrastructure | 2 |
  | Configuration | 6 |
  | Database | 6 |
  | Security | 7.5 |
  | Monitoring | 5 |
  | Deployment | 4 |
  | SaaS | 2 |
  | **Overall** | **4.5** |

## Phase 16: Cloud-independent deployment architecture

- **Status:** COMPLETED (assessment only: nothing provisioned, deployed or changed in code, schema or DNS) · **Approval:** APPROVED (owner started Phase 17).
- **Documents:**
  - `VENEXA_PHASE_16_DEPLOYMENT_ARCHITECTURE_ASSESSMENT.md` (findings, target architecture, options A/B/C, decision, scores);
  - `VENEXA_CLOUD_PROVIDER_COMPARISON.md` (regions, capabilities, confirmed and estimated prices, sources);
  - `VENEXA_DEPLOYMENT_COST_ESTIMATION.md` (budget, recommended and high-availability tiers);
  - `VENEXA_INFRASTRUCTURE_GAP_ANALYSIS.md` (G1–G20);
  - `VENEXA_CUSTOMER_DATA_RESIDENCY_POLICY.md` (draft);
  - `VENEXA_DEPLOYMENT_IMPLEMENTATION_ROADMAP.md` (R1–R6).
- **Decision proposed:** one isolated deployment per venue in the customer's country. Ubuntu VM, Caddy + Kestrel (systemd), static web app on the same host with `/api` proxied; Azure SQL S0 where available, else SQL Server Express on the VM; per-customer bucket for backups. Docker and fully managed stacks rejected as the standard.
- **Critical gaps:** Linux never verified (G1); no new-database/first-admin script (G2); API address compiled into the web build (G4); no backup automation (G7); India-only business logic blocks UAE customers (G5, a separate product project).
- **Scores:**

  | Area | Score |
  |---|---|
  | Deployment portability | 6 |
  | Infrastructure compatibility | 7 |
  | Database hosting readiness | 6 |
  | Storage readiness | 8 |
  | Configuration readiness | 6 |
  | Security readiness | 7 |
  | Monitoring readiness | 4 |
  | Backup and recovery readiness | 4 |
  | Deployment automation readiness | 2 |
  | **Overall** | **5** |

## Phase 17: Consolidated findings, remediation and verification

- **Status:** COMPLETED (one pass of all five batches) · **Approval:** PENDING.
- **Deliverables:**
  - `VENEXA_MASTER_REMEDIATION_REGISTER.md`: 58 entries from 16 sources, each re-checked against the code;
  - `VENEXA_PHASE_17_REMEDIATION_PLAN.md`;
  - `VENEXA_PHASE_17_REMEDIATION_REPORT.md`;
  - `VENEXA_REMAINING_PRODUCTION_BLOCKERS.md`;
  - `VENEXA_UPDATED_READINESS_SCORECARD.md`.
- **Fixed (local commits):**
  - Staff app (`0089016`, `99eac3f`):
    - booking edit dialog scrolls;
    - F8 and the settings double error: a page that shows its own error no longer also gets the global pop-up.
  - API (`c1386c4`):
    - startup warning for a `simulated` or misspelt payment/AI provider;
    - complete `appsettings.example.json`;
    - publish leaves out `Logs/`, development settings and symbols, and targets net10.0 win-x64 (266 MB → 58 MB).
- **Tests:**
  - **Executed:** backend 626 / 626; Release build clean; production build OK; lint 83 → 83 on the changed files; Chrome checks.
  - **Not run:** the e2e suite, including the 3 new tests. The owner declined the run that creates and drops `VenexaE2E`. Run it before merging.
- **Blocked:** all 4 P0 and 11 of 14 P1 items. They need the environment, live-server access, Razorpay keys, a mailbox, browser downloads or owner decisions. No P0/P1 code defect is open.
- **Scores:** backend integration 8 → 8.5; production readiness 4.5 → 5; all others unchanged (see the scorecard).
- **Recommendation:**
  - Infrastructure implementation can start once the owner approves hosting and its cost.
  - Test the live server for a forged token (R-04) now.
  - A first-customer pilot needs R-01 to R-03, R-06, R-11, R-12 and R-14 closed first, with online payment tested or off.

## Product gap, feature completion and UI functionality audit (05 Dec 2026)

**Audit only:** no application code, schema, migration or data changed.

**Documents:**
- `VENEXA_MASTER_PRODUCT_GAP_REGISTER.md` (G-01 to G-41)
- `VENEXA_REMAINING_DEVELOPMENT_ROADMAP.md`
- `VENEXA_STATIC_UI_AND_BUTTON_AUDIT.md`
- `VENEXA_COMPLETE_PRODUCT_COMPLETION_AUDIT.md`

**Results:**
- **Actions:** 453 template actions traced into code and the API.
  - **368 WORKING**, 85 NOT VERIFIED.
  - **0** static, mocked, frontend-only or broken.
- **Elements outside the bound actions:**
  - bell items are plain text and never refresh (G-13);
  - the help panel's support contact is a placeholder (G-29);
  - the detail dialog shows empty Bump in/out labels (G-41);
  - one harmless stub (G-32).
- **API:** 291 routes and 234 staff-app calls.
  - One call targets a deleted route; it sits in an unused service (G-30).
  - 26 routes have no screen. One is worth a screen: the customer-link open log (G-06).
- **Database:** 93 tables and 58 foreign keys, none untrusted.
  - The local database has 59 of 70 migrations (G-05).
  - Historical data needs a review during the migration rehearsal (G-35).
- **Tests:**
  - page sweep 82 / 82;
  - functional specs 83 / 84 (the failure is a test-data dependency on the reused preview copy, `people.spec.ts:156`);
  - backend 626 / 626.
- **Gaps:** 41 product gaps (P0 0, P1 4, P2 9, P3 28), on top of the Phase 17 production items R-01 to R-58.
  - The P1s are all "built but never run live": Razorpay, WhatsApp, real e-mail, plus the production API address.
- **Not verified:** live providers, Safari and Firefox, screen reader, `perf.spec`, the fresh-database `run-e2e.ps1`.
- **Assessment:** functionally complete for the documented scope (~95 %, an estimate). Not production-ready until the Phase 17 P0 environment items are closed.
- **Status:** waiting for the owner's approval before any implementation.

---

## Phase 18: Complete UI/UX, backend bug fixing and quality pass

**Branch:** `quality/dec-2026` in `Venexa_API` and `Venexa_Admin`. **Reports:** `../docs/quality-2026-12/` (nine documents).

**UI/UX (25 findings, 24 fixed; U-18 hard-coded sizes left as P3):**
- Failure states everywhere: `app-empty-state` has `tone="error"`; ten list screens, the calendar, special dates, change
  requests and notifications say "could not be loaded" with Try again instead of "nothing here".
- No stale data under a new label: calendar month, change request dialog, notification dialog, read-only booking dialogs.
- No lost work: Ctrl+K asks before closing a dialog with unsaved changes; the agreement editor is guarded; special dates
  cannot be saved before the saved dates have loaded (an early Save used to wipe the year).
- Phones: move-booking and quote line tables labelled instead of hiding columns; `dvh` heights; one scroll area per dialog.
- Accessibility: quick finder is a combobox; dialogs `aria-modal`; the closed drawer is hidden from Tab; Back to top is a
  real button (it had no styles at all); toast icons per tone at 4.7:1 or more; named remove buttons; template lint 38 → 0.
- Destructive confirms (logo, agreement void, portal link, anonymise, follow-up delete) use the danger button.

**Backend:** 25 defects fixed with 24 new tests (access scope on floor pages and follow-ups, grant guard, race conditions in
quotes/invoices/sign-in/assistant, half-saved bookings, Tally and GST periods, privacy scrub, consent at send time, and
smaller items). Owner decisions FN-3, FN-7, OP-7 not changed.

**Tests:** API 714/714; Karma 69/69; Playwright e2e 221 passed, 2 opt-in skips, 0 failed (13.1 min); build clean.

**Scores:** code quality about 6.5 → 8; production readiness 5 → 5.5 (capped by the environment items R-01 to R-18).

**Status:** committed on `quality/dec-2026` (not pushed, not merged); waiting for the owner's review and the three decisions.
