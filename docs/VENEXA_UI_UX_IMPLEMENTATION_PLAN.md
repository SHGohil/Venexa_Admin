# Venexa: UI/UX implementation plan (Deep Teal × Sand × Champagne)

*Phase 01 audit · 03 Dec 2026 · Design reference: the approved dashboard prototype (`VENEXA_PROTOTYPE_ANALYSIS.md`). Inventories: `VENEXA_EXISTING_UI_INVENTORY.md`, `VENEXA_COMPONENT_INVENTORY.md`. Tracking: `VENEXA_UI_UX_PROGRESS.md`.*

---

## 1. Strategy in one paragraph

Venexa already has **one design system** (`theme.css`, about 100 `ui-*` classes and its tokens), and 60+ screens use it consistently: `ui-btn` on 58, `ui-card` on 54, `ui-input` on 43. The prototype proved that re-pointing those tokens inside `.vx-luxe` restyles shared pieces without touching their code. So the transformation is **token-first, then shell, then screen by screen**:

1. Move the prototype's look into the shared `ui-*` classes (still behind the `vx-luxe` switch), so every screen inherits it.
2. Turn the switch on for the whole app together with the new shell, so users never see the old and new shells mixed.
3. Polish each business area's layout to the prototype's composition standard, one phase at a time, without touching any service, API call or business rule.

## 2. Ground rules (apply to every phase)

**Never changed:** the ASP.NET Core API, its contracts, the database, migrations, authentication, JWT and refresh cookie behaviour, authorization and permissions, booking ownership, business rules, payment, email and WhatsApp integrations, and every `shared/services/*.ts` file.

1. **Visual changes do not touch component logic.** Allowed TS edits: colours moved from TS to tokens (Calendar, Daily Report, SweetAlert, loading bar), view-only getters, `inject()` for new view dependencies. Anything else needs your approval.
2. **Keep the test hooks:** `.ui-nav`, `.ui-skeleton`, `.ui-err`, `.ui-field`, `.ui-empty`, `.ui-card`, `.ui-chip`, `.ui-on`, `.ui-active`, `.ui-clickable`, `.ui-modal-body/-foot`, `.swal2-*`, `.toast-item`, and the per-screen classes the specs use (`.cal-cell`, `.pe-*`, `.pl-*`, `.cb-*`, `.sc-*`, `.ed-row`, `.ee-rule-approval`, `.im-*`, `.cn-totals`, `.qt-row`, `.pt-*`, `.spl-why`, `.roles-template`, `.users-off`, `.login-notice-err`). Rename only with the spec updated in the same change.
3. **Keep accessibility behaviour:** `role="tablist"` plus the `ui-active` / `ui-on` classes, `.ui-dd > button` dropdowns, `uiKeyClick`, `uiGridNav`, `aria-current`, `aria-expanded`, the Esc and focus return, focus on the first invalid field, `cal-st-*` status *shapes*. `a11y.spec` must stay at **0 findings in both themes**.
4. **Tokens only** in component SCSS (no new hex). The print documents keep their own palette.
5. **Dark mode** is maintained in every phase (the luxe dark palette).
6. **No new npm dependencies** unless approved. Motion is CSS plus existing Angular and CDK.
7. **No prototype or static data** in the product. All figures come from the existing services.
8. **One phase at a time**, each ending in your approval. A phase is committed on its own branch so it can be reverted alone.

## 3. Standard verification for every phase

| Check | How | Pass |
|---|---|---|
| e2e suite | `run-e2e.ps1` (needs ports 4200 and 5096 free), or the same specs against an isolated preview stack | All green, or intermittent tests shown to pass in isolation and noted |
| Role walk | `roles.spec` (every standard role opens every page in its menu) | Green |
| Accessibility | `a11y.spec` light and dark | 0 findings |
| Pages | `pages.spec` (every menu page at desktop and phone width) | No failed calls, no script errors, no sideways scroll |
| Screenshots | 1440 / 1280 / 768 / 390 / 360, plus dark, for each changed route | Reviewed against the prototype |
| Lint | `eslint` on changed files | No new findings |
| Build | `ng build --configuration production` | Compiles |
| Manual | Phase-specific journey list (below) | Done in a browser |

---

## Phase 02: Design system foundation

| | |
|---|---|
| **Goal** | Make the prototype's look the shared design system, still behind `vx-luxe`, and fix the prototype's test-hook defects. |
| **Routes** | None change visibly by default (skin still route-gated). Add a **review switch** (for example `?skin=luxe` or a localStorage flag read by `PrototypeSkinService`) so any page can be previewed in the new look. |
| **Components** | `SidebarComponent` (add the `ui-nav` class to `.vx-nav`; P1), dashboard skeletons → `ui-skeleton` (P3), `PageHeaderComponent`, `EmptyStateComponent`, `StatusBadgeComponent` (styles) |
| **Files likely to change** | `assets/ui/theme.css` (tokens, `ui-*` restyle, form controls spec, SweetAlert theme, ng-select bridge, chart text), `assets/ui/luxe.css` (folded into theme.css or kept as the token layer), `assets/ui/preview.html` (living style guide), `shared/components/{page-header,empty-state,status-badge}/*`, `sidebar.component.html`, `dashboard.component.html` (skeleton class only), `app.component.html` (loading-bar colour), `index.html` (self-hosted fonts), `angular.json` (**remove the temporary `preview` config**), delete `environment.preview.ts` |
| **Shared pieces** | Tokens; `ui-btn`, `ui-card`, `ui-input`, `ui-select`, `ui-textarea`, `ui-check`, `ui-field`, `ui-err`, `ui-table`, `ui-badge`, `ui-tabs`, `ui-chip`, `ui-tag`, `ui-modal-*`, `ui-menu`, `ui-dd-*`, `ui-skeleton`, `.swal2-*`; new `ui-seg`, `ui-kicker`, `ui-bar`, `ui-trend`, `ui-date` |
| **New specs to design** (not in the prototype) | Text input, select, textarea, checkbox, radio, date input, validation message, field help; page-level tabs; SweetAlert dialog; toast tones; the "danger" button. All derived from the tokens: 44px controls, radius 10–11, 1px `--control-border`, teal focus ring at 3:1 or better. |
| **API dependencies** | None |
| **Regression risks** | Restyled `ui-*` classes affect ≈60 screens once the switch goes global (mitigated by the review switch and per-page screenshots); control height changes can break tight layouts (quote line table, pricing lines, operations lists); contrast of the new control borders |
| **Responsive** | Controls at least 44px tall on phones; tables still become cards ≤700px; no horizontal overflow at 360px |
| **Testing** | Standard set; `roles.spec` must go back to 6/6 (it is 3/6 with the prototype); preview.html reviewed in both themes; every page captured with the review switch at 1440 and 390 |
| **Completion criteria** | (1) The prototype's defects P1, P3, P5 and P8 are fixed. (2) Every `ui-*` class has a luxe style, and the review switch shows any page coherently. (3) SweetAlert, toasts and the loading bar match the system. (4) A style guide page lists every token and component. (5) The approved prototype is committed (without the temporary preview config). (6) Standard verification passes. |

## Phase 03: Motion and animation system

| | |
|---|---|
| **Goal** | One motion vocabulary for the whole app, as tokens and utility classes. |
| **Routes** | All (through shared classes); visible on luxe routes |
| **Components** | `ModalService` pane (entrance and exit), `.ui-dd` and `ui-menu` (pop), `ToastContainerComponent` (enter, exit, tone), `ui-skeleton` → content crossfade, tabs (indicator slide), `CountUpDirective` → `shared/` |
| **Files likely to change** | `theme.css` (motion tokens `--dur-hover 150ms`, `--dur-focus 150ms`, `--dur-dropdown 180ms`, `--dur-modal 220ms`, `--dur-nav 250ms`, `--dur-page 220ms`, `--ease-out`; `.ui-reveal` / `--stagger` utilities; reduced-motion), `toast-container.component.*`, `shared/directives/count-up.directive.ts` (moved), `admin.module.ts` / `shared.module.ts` (imports) |
| **API dependencies** | None |
| **Regression risks** | Exit animations delaying dialog close (e2e clicks right after closing); entrance animations hiding content from tests that screenshot immediately; motion under reduced motion |
| **Responsive** | Shorter or no stagger on phones; the drawer stays 250ms |
| **Testing** | Standard set; manual check with OS "reduce motion" on; e2e dialog flows (`flows`, `people`, `documents`) |
| **Completion criteria** | Timings match the brief (hover 150 · focus 150 · dropdown 180 · modal 220 · sidebar 250 · page 220 · chart 600–900 · count-up 700–1000); every animation off under reduced motion; no added waits in tests |

## Phase 04: Application shell and navigation (the switch goes global)

| | |
|---|---|
| **Goal** | Luxe sidebar, header and page frame on **every** route; turn `vx-luxe` on everywhere. |
| **Routes** | Every `/admin/*` and `/settings/*` route |
| **Components** | `SidebarComponent` (single luxe variant; classic template retired from the markup), `HeaderComponent` (breadcrumb for every page from the menu and route title; Help menu), `MyAccountComponent`, `NotificationComponent`, `ContentComponent`, `PageHeaderComponent` (luxe page head on every screen), `PrototypeSkinService` (always on; renamed or retired) |
| **Files likely to change** | `sidebar.component.{html,ts}`, `header.component.{html,ts}`, `my-account/*`, `notification/*`, `content.component.*`, `page-header/*`, `prototype-skin.service.ts`, `luxe.css` / `theme.css` (shell), `svg-icon.component.html` (any icon gaps) |
| **Shared pieces** | `NavService`: **list, permissions and paths unchanged**; display labels for headings only (Billing → Finance, Setup → Settings, to be confirmed); the Ctrl K finder |
| **API dependencies** | `GET /api/me` (unchanged), notifications |
| **Regression risks** | **P2**: collapsed groups must not hide items from `innerText` or `aria` (use `hidden` on closed groups, or keep every group's items in the accessibility tree); `setup.spec` reads the menu text; `roles.spec` reads `.ui-nav a`; the drawer and Esc behaviour (T38); the print stylesheet must still hide the new shell; the breadcrumb on detail routes (`/payments/event/:id`, `/quotes/:id/print`) |
| **Responsive** | Rail ≥992px, drawer below; header items collapse (search to an icon; breadcrumb shows the current page only); 360px fits |
| **Testing** | Standard set, with emphasis on `roles`, `setup`, `a11y` (keyboard: Tab order, Esc closes the drawer, `aria-current`); print preview of quote, invoice, receipt and function sheet (no shell) |
| **Completion criteria** | One shell on every page; no route shows the classic sidebar; every standard role's menu is correct; print documents unchanged; dark mode correct |

## Phase 05: Dashboard (harden the prototype)

| | |
|---|---|
| **Goal** | Make the approved dashboard production-ready. **No visual direction change.** |
| **Routes** | `/admin/dashboard` |
| **Components** | `DashboardComponent`, `CountUpDirective` (shared), `formatValue` → `shared/utils` |
| **Files likely to change** | `dashboard.component.{ts,html,scss}` (P5 hex → tokens; `ui-*` classes where the shared look now exists; reduce duplication) |
| **API dependencies** | `Analytics`, `Insights` (×2), `Reports?date`, `Payments/outstanding`, `Events/{0,1,2}/status`, `FollowUps/summary` and lists, `Setup/checklist`, `Audit/alerts`, `Audit/jobs`, `Quotes` (all unchanged) |
| **Regression risks** | Permission gates per section; `observability.spec` ("Background work is failing"); 18 calls (**P9**: optional API improvement needs your approval); empty and loading states |
| **Responsive** | As the prototype (verified 1440 to 360) |
| **Testing** | Standard set; dashboard as Admin, Sales manager, Sales executive, Accounts, Operations, Floor staff (screens and no refused calls) |
| **Completion criteria** | Tokens only; shared classes reused; every standard role's dashboard verified; the decisions on event name, financial year vs calendar year and P9 recorded |

## Phase 06: Enquiries and CRM

| | |
|---|---|
| **Routes** | `/admin/daily-query` (New Enquiry), `/admin/follow-ups`, `/admin/customers`, `/admin/assistant(/:id)`, `/admin/messages`, `/admin/notification` |
| **Components** | `AddqueryComponent`, `FollowupsComponent`, `CustomersComponent`, `AssistantComponent`, `MessagesComponent`, `UsernotificationComponent`, embedded `EventFollowupsComponent` |
| **Files likely to change** | Their `.html` and `.scss` only (layout: page head, panels, filter bars as `ui-seg`, tables, dialogs) |
| **API dependencies** | `CustomersService.byPhone`, `EventTimes/available`, `BookingOwnerService`, `FollowUpsService`, `CustomersService`, `PrivacyService`, `AssistService`, `MessagesService`, `NotificationService` |
| **Regression risks** | New Enquiry: field **order** (Date → Last day → Venue → Time), the "(booked)" slot marking, the phone lookup and "Use this name", the owner picker, the consent and privacy notice, the Save lock, the inline "what is missing" message (`flows.spec`, `automations.spec`); Follow-ups tab counts and dialogs; Customers privacy actions (`privacy.spec`); Messages templates (`{details}` chips); Assistant feedback buttons |
| **Responsive** | New Enquiry usable one-handed at 390px; follow-up tabs scroll; the customer dialog becomes full screen on phones |
| **Testing** | Standard set, plus `flows` (new enquiry), `automations`, `privacy`, `sharing`; manual: create an enquiry, mark a follow-up done and plan the next, reschedule, anonymise a test customer, retry a message |
| **Completion criteria** | All six screens in the luxe composition; no change to form validation or the payloads sent (compare network payloads before and after for one enquiry) |

## Phase 07: Bookings and calendar

| | |
|---|---|
| **Routes** | `/admin/calendar`, `/admin/daily-report`, `/admin/todays-events`, `/admin/confirmed-events`, `/settings/approvals`, `/settings/specials` |
| **Components** | `CalenderdatesComponent`, `DailyreportComponent`, `TodayseventsComponent`, `ConfirmedeventsComponent`, `ChangerequestComponent`, `SpecialdatesComponent`; embedded **`EditeventComponent`**, `HoldInfoComponent`, `MoveBookingComponent`, `EventDetailComponent`, event cards |
| **Files likely to change** | Templates and SCSS; **visual-only TS**: Calendar `ngStyle` hex statuses → token classes; Daily Report chart colours → tokens; Daily Report `*ngIf` / `*ngFor` → `@if` / `@for` *only if needed for the restyle* (with a real `track` key) |
| **API dependencies** | `CalenderService` (`editRule`, availability), `ReportsService` (paged, `getDailyquery` filters), `EventDataService`, `HoldsService`, `PostponeService`, `ChangerequestService`, `SpecialdatesService`, `TodaysqueryService` |
| **Regression risks** | **Highest-risk phase.** Edit dialog: rowVersion and 409 shown inside the dialog, the edit-rule banner and "Send for approval", Save lock, Last day, owner change, lost reason, blank-means-unchanged. Calendar: `uiGridNav`, the today column scroll, **status shapes** `cal-st-*`, buffer hatching, `.cal-cell` (spec hook). Daily Report: server tabs, search, Excel export. Move booking preview; hold extension. |
| **Responsive** | Calendar: a deliberate phone layout (agenda list or venue-by-day) instead of sideways scroll, **without changing data or logic**; edit dialog full screen on phones |
| **Testing** | Standard set, plus `flows` ("editing a booking": both screens, 409, double click), `postpone`, `people`; manual: edit and save, edit a Confirmed booking (approval path), extend a hold, move a booking, approve and decline a change request, export Excel |
| **Completion criteria** | Same requests and payloads for edit, save, move and approve; calendar readable at 390px; status shown by shape and colour; charts on tokens |

## Phase 08: Finance and documents

| | |
|---|---|
| **Routes** | `/admin/quotes`, `/admin/quotes/:id/print`, `/admin/invoices`, `/admin/invoices/:id`, `/admin/payments`, `/admin/payments/event/:id`, `/admin/payments/:id/receipt`, `/admin/accounting`, `/admin/cancellations` |
| **Components** | `QuotesComponent`, `QuotePrintComponent`, `InvoicesComponent`, `InvoiceViewComponent`, `PaymentsComponent`, `PaymentLedgerComponent`, `PaymentReceiptComponent`, `AccountingComponent`, `CancellationsComponent`; embedded `CreditNotesComponent`, `DocumentActionsComponent`, `EventDocumentsComponent`, `SendPortalLinkComponent`, `CancelBookingComponent` |
| **Files likely to change** | Screen templates and SCSS; **print documents: only the on-screen frame (toolbar and page background) changes; the printed page stays as is** unless you approve a document redesign |
| **API dependencies** | `BillingService` (`previewQuote`, invoices, logo), `PaymentsService`, `PricingService.lines`, `CreditNotesService.preview`, `CancellationsService.preview`, `DocumentsService` (PDF blob, draft), `PortalService.sendOptions`, `AccountingService` |
| **Regression risks** | **No totals computed in the browser** (quote, credit note and cancellation figures only from the API); instalment "₹x left"; reverse with reason; refund permissions; PDF download and email; agreement lifecycle; portal link shown once; Tally or Excel downloads (blob error text); en-IN number formatting (`branding.spec`) |
| **Responsive** | The quote editor's line table on tablet and phone; the ledger summary as a ledger strip (`.vx-today` pattern) |
| **Testing** | Standard set, plus `credit`, `documents`, `pricing`, `branding`, `people` (cancellations); manual: build and send a quote, issue an invoice, record and reverse a payment, issue a credit note, print or save each document as PDF and compare with the current output |
| **Completion criteria** | Every money figure still from the API; printed output identical (or approved); ledger, quote and invoice screens in the luxe composition |

## Phase 09: Event operations

| | |
|---|---|
| **Routes** | `/admin/operations`, `/admin/operations/event/:id`, `/admin/function-sheets`, `/admin/function-sheets/event/:id`, `/…/print`, `/settings/checklist` |
| **Components** | `OperationsDayComponent`, `OperationsEventComponent`, `FunctionSheetsComponent`, `FunctionSheetEditorComponent`, `FunctionSheetPrintComponent`, `ChecklistSettingsComponent` |
| **API dependencies** | `OperationsService`, `FunctionSheetsService` |
| **Regression risks** | Day Operations is **phone-first** (large tick boxes, `operations.tasks`); lists saved whole; the SVG layout plan (`shapes` getter, `buffetWidth`); function sheet save before issue; the print shows the issued version |
| **Responsive** | Phone is the primary target: 390 and 360 first, then tablet, then desktop |
| **Testing** | Standard set; manual on a real phone if possible: tick tasks, "Only my tasks", edit the run of show and roster, issue a function sheet and print it |
| **Completion criteria** | Floor staff can do everything one-handed at 360px; layout SVG unchanged; prints unchanged |

## Phase 10: Reports, settings and onboarding

| | |
|---|---|
| **Routes** | `/admin/insights`; `/settings/setup`, `business`, `master-data`, `rooms`, `rate-card`, `pricing`, `cancellation`, `privacy`, `import`, `portal`, `documents`, `public-enquiry`, `automations`, `accounting`, `assistant`, `users`, `roles`, `audit`; `/admin/resetpassword`; **`/auth/login`** |
| **Components** | `InsightsComponent` and the 19 settings and admin screens (see the inventory), `LoginComponent`, `ResetpasswordComponent` |
| **Files likely to change** | Templates and SCSS; Users and Roles SweetAlert colour options (visual-only TS); Insights charts and bars on tokens; a settings index or hub layout (**navigation only**, using existing routes) |
| **API dependencies** | `InsightsService`, `SetupService` (module switches reload permissions), `BillingService` (logo upload), `MasterDataService`, `RoomsService`, `PricingService`, `PrivacyService`, `ImportService`, `UsersService`, `UserAccessService`, `RolesService`, `AuditService`, `AutomationsService`, `DocumentsService`, `PortalService`, `PublicEnquiryService`, `AccountingService`, `LoginService` |
| **Regression risks** | Setup module switches (`setup.spec`); roles templates and Admin read-only (`roles.spec`); per-user access overrides; logo upload limits and messages; import check, then import; login: forgot password, lockout wording, no pop-ups (`flows.spec`); Insights Excel export and print; "Getting set up" progress |
| **Responsive** | Settings forms in one column ≤600px; tables become cards; the login card at 360px |
| **Testing** | Standard set, plus `setup`, `roles`, `import`, `privacy`, `automations`, `observability`, `flows` (login) |
| **Completion criteria** | Every settings screen in the luxe composition; the login page carries the brand (serif moment, sand, teal); onboarding progress uses `ui-bar` |
| **Customer-facing pages** (`/portal/:token`, `/enquire`) | **Recommendation: out of scope by default.** They show the *venue's* own logo and wording to the venue's customers (T17). Restyling them would put Venexa's brand in front of your customers' customers. If you want them done, it would be a light "sand and neutral" treatment that keeps the venue's logo as the hero, as a separate approval. |

## Phase 11: Final QA and polish

| | |
|---|---|
| **Scope** | All routes; retire leftovers (`ui-kpi`, `ui-hero`, `ui-legend`, `ui-feed-row` if unused; the classic sidebar branch; `layout/full`, `LoaderComponent` and `feather-icons` if unused); drop Plus Jakarta Sans; consolidate `luxe.css` into `theme.css`; update `CLAUDE.md` (Styling section), `HANDOFF.md` and the style guide |
| **Testing** | Full `run-e2e.ps1` including `perf.spec` (p95 < 500 ms and < 30 database commands must still hold), `a11y` light and dark, screenshots of every route at 5 widths and in dark mode, a real phone pass, a print pass |
| **Completion criteria** | No classic styles left in use; docs updated; e2e and perf green; your sign-off |

---

## 4. Recommended execution order (and why)

| Order | Phase | Why here |
|---|---|---|
| 1 | **02 Design system** | Everything else consumes it. It also fixes the prototype defect that fails 3 role tests today. |
| 2 | **03 Motion** | Small, and shared by every later phase; done once instead of per screen. |
| 3 | **04 Shell, switch goes global** | After 02, every screen already inherits a coherent look, so switching the whole app at once avoids mixed shells in front of users. |
| 4 | **05 Dashboard** | Already designed; hardening it validates the shared classes on a known screen. |
| 5 | **06 Enquiries and CRM** | The sellers' daily work; moderate risk; builds the form patterns used later. |
| 6 | **07 Bookings and calendar** | Highest risk (edit dialog, calendar); done after the form and table patterns are proven. |
| 7 | **08 Finance and documents** | Money screens; relies on the table, ledger and dialog patterns; print outputs protected. |
| 8 | **09 Event operations** | Phone-first; benefits from the mature patterns. |
| 9 | **10 Reports, settings, onboarding** | Many small screens, low risk each; mostly inherit from 02. |
| 10 | **11 Final QA** | Clean-up and sign-off. |

**Alternative, if you prefer to ship value sooner:** run 02 → 04 → 05 back to back, release, then the domain phases. Motion (03) would then be folded into 04.

## 5. Decisions needed from you (can be answered at each phase's approval)

1. **Real logo** (replaces the placeholder marks): needed by Phase 04.
2. **Sidebar labels** "Finance" and "Settings" (display only): Phase 04.
3. **Dark mode** luxe palette: keep it? (Phase 02.)
4. **Event name**: the model has none; the dashboard shows the event type. A real name field would be an API change. (Phase 05.)
5. **Year basis**: calendar year or April–March financial year for the KPIs. (Phase 05.)
6. **API improvements** (dashboard summary endpoint, newest enquiries): currently ruled out; approve or keep excluded. (Phase 05.)
7. **Customer-facing pages** (portal, enquiry): exclude, or a light treatment. (Phase 10.)
8. **Print documents**: keep as they are, or a separate document redesign. (Phase 08.)
9. **Product-level UX ideas** from the 2 Dec evaluation (one booking workspace page; merging Daily Report, Confirmed and Today's lists) are **functional changes** and are *not* in this plan. Approve them separately if wanted.

## 6. Risk register

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Restyling `ui-*` classes breaks a tight layout somewhere | Medium | Medium | Review switch, then a screenshot sweep of every route before going global |
| e2e hooks lost (`.ui-nav`, `.ui-skeleton`, spec classes) | Medium (already happened once) | High (tests fail or pass falsely) | Hook list in §2; run `roles` and `setup` every phase |
| Booking edit dialog behaviour drifts | Low | **Very high** | RESTYLE only; payload comparison; `flows.spec` |
| Money figures computed in the browser | Low | **Very high** | Rule: figures only from the API; review the diff for arithmetic in templates |
| Print documents change unintentionally | Medium | High | Print preview comparison in Phases 04 and 08 |
| Contrast regressions | Medium | Medium | `a11y.spec` 0 findings, both themes |
| Mixed old and new UI visible to users | High if shipped mid-way | Medium | Switch goes global only at Phase 04, after the design system is complete |
| Two style vocabularies (`ui-*` and `vx-*`) | High | Low | Promote into `ui-*` (02); retire leftovers (11) |
| Font loading (external CDN, every page) | Low | Low | Self-host in 02 |
| Test environment conflicts (ports 4200 and 5096 in use) | Medium | Low | Isolated preview stack (API 5097, app 4300, throwaway DB) as used in the prototype |
| Intermittent `setup.spec` | Medium | Low | Track; re-run in isolation; separate from visual changes |
