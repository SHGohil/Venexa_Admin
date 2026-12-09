# Venexa: existing UI inventory

*Phase 01 audit · 03 Dec 2026 · Angular 22 app in `Venexa_Admin/src/app`. The figures come from reading every template, component and stylesheet (script in the audit notes).*

## 1. Application architecture (as it is)

| Area | Implementation |
|---|---|
| Framework | Angular 22, NgModules (`standalone: false`), `ChangeDetectionStrategy.Eager` everywhere, esbuild application builder; `strict: false` |
| Modules | `AppModule` → `AdminModule` (`/admin/*`, lazy) → `UsermoduleModule` (declares the feature screens; `/settings/*` routes in `usermodule-routing.module.ts`) · `SharedModule` (shell, shared components, directives) |
| Shell | `ContentComponent` (`.ui-app` grid: `<app-sidebar>`, scrim, `<app-header>`, `<router-outlet>` in `.ui-content`) + `<app-toast-container>`; `FullComponent` is unused theme scaffolding |
| Routes outside the shell | `/auth/login`, `/portal/:token` (customer page), `/enquire` (public enquiry), all unauthenticated |
| Authentication | `AuthInterceptor` adds the bearer token, renews once on a 401 through the HttpOnly refresh cookie, shows the global error pop-up with the trace id; `AdminGuard` on the shell |
| Permissions | `PermissionService` (`GET /api/me`, cached), `PermissionGuard` with `data.permission`, `perm.has()` / `perm.scope()` in templates; `homePath()` for denied landings |
| Menu | `NavService.allMenuItems`: one list with headings Bookings / Sales / Billing / Setup / Admin, filtered by permission; also feeds the Ctrl K finder |
| Design system | **`src/assets/ui/theme.css`** (375 lines): tokens (light and dark via `<html data-theme>` with an OS fallback), reset, shell, about 100 `ui-*` component classes. Preview page `assets/ui/preview.html`. Plus `luxe.css` (the prototype). |
| Theme switch | Header button toggles `data-theme` and stores it in localStorage; an inline script in `index.html` applies it before first paint |
| Dialogs | `ModalService` on the CDK Dialog (`ui-modal-pane ui-modal-{md,lg,xl}`, `ui-backdrop`), `OVERLAY_DEFAULT_CONFIG.usePopover=false` (must stay) |
| Pop-up alerts | **SweetAlert2**: about 39 calls (22 error, 6 warning, 2 info, plus confirmations), **not themed** (default blue); two screens hard-code `confirmButtonColor: '#3085d6'` |
| Toasts | `ToastService` + `<app-toast-container>` (top centre, success style only) |
| Row menus | CDK menu (`cdkMenuTriggerFor`, `.ui-menu`) on Users and Roles |
| Selects | Native `select.ui-select` (21 screens) + `ng-select` (Daily Query, edit dialog, Move booking), themed in theme.css |
| Charts | ApexCharts: Dashboard (1) and Daily Report (5, colours hard-coded in TS) |
| Loading | `ngx-loading-bar` (HTTP and router), **colour hard-coded `#4f46e5`** in `app.component.html`; per-section `ui-skeleton` |
| Icons | `<app-svg-icon icon>` (31 feather-style icons, stroke 2) + inline SVGs; `feather-icons` package still used in `ContentComponent` |
| Accessibility layer | `shared/directives/a11y.directives.ts`: `.ui-dd` dropdowns, `[role=tablist]` keyboard, `uiKeyClick`, `uiGridNav`, field `aria-invalid` / `describedby`, focus first invalid field |
| Locale | `en-IN`, Indian grouping, `dd MMM yyyy` default date pipe |
| Print | `.no-print` + `@media print` in theme.css; the print documents have their own SCSS palettes (hex, intentional) |
| Tests | Playwright `e2e-pw/` (16 specs, about 1,800 lines; `run-e2e.ps1` on a throwaway DB copy). No component unit tests. |

## 2. Screen inventory

Columns: **H/T/S** = template / TypeScript / SCSS line counts · **Tbl** = tables · **Dlg** = dialogs opened · **F** = form fields · **Swal** = SweetAlert calls · **Tabs** = tab lists · **Hex** = hard-coded colours in the screen's SCSS. "Special care" lists behaviour that must not change.

### 2.1 Dashboard (Phase 05)

| Route | Component | Permission | H/T/S | Notes / special care |
|---|---|---|---|---|
| `/admin/dashboard` | `DashboardComponent` | `dashboard.view` | 359/582/393 | **The prototype.** 18 API calls, each gated by permission; failing-jobs wording is checked by `observability.spec`; 5 hex values in SCSS |

### 2.2 Enquiries and CRM (Phase 06)

| Route | Component | Permission | H/T/S | Tbl | Dlg | F | Swal | Special care |
|---|---|---|---|---|---|---|---|---|
| `/admin/daily-query` ("New Enquiry") | `AddqueryComponent` | `events.create` | 184/375/146 | 0 | 0 | 17 | 2 | Date → Last day → Venue → Time order; availability `(booked)` slots; phone lookup ("Use this name"); owner picker; consent and privacy notice; Save locks; errors beside the button (T38) |
| `/admin/follow-ups` | `FollowupsComponent` | `followups.view` (`.manage`) | 159/180/39 | 1 | 2 | 8 | 3 | Today / Overdue / Upcoming / Done tabs with live counts; Done and Reschedule dialogs |
| `/admin/customers` | `CustomersComponent` | `customers.view` (`.manage`, `.privacy`) | 156/204/27 | 3 | 2 | 7 | 4 | Consent history, Download data, Remove details (anonymised = read-only) |
| `/admin/assistant`, `/:id` | `AssistantComponent` | `assist.use` | 199/224/42 | 1 | 0 | 8 | 0 | Suggestions only; accept / edit / dismiss feedback; no names in prompts |
| `/admin/messages` | `MessagesComponent` | `messages.view` (`.send`, `.settings`) | 194/202/33 | 2 | 1 | 10 | 3 | Outbox, Retry, templates with `{details}`, quiet hours, test send |
| `/admin/notification` | `UsernotificationComponent` | `notifications.view` | 32/52/0 | 0 | 1 | 0 | 0 | Event details dialog |

### 2.3 Bookings and calendar (Phase 07)

| Route | Component | Permission | H/T/S | Tbl | Dlg | F | Swal | Special care |
|---|---|---|---|---|---|---|---|---|
| `/admin/calendar` | `CalenderdatesComponent` | `calendar.view` | 130/622/269 | 1 | 2 | 0 | 0 | `uiGridNav` grid, today column, `cal-st-*` **status shapes** (not colour only), buffer hatching, special dates; **status colours hard-coded in TS** (`ngStyle`, 15 places) |
| `/admin/daily-report` | `DailyreportComponent` | `reports.view` | 99/**900**/56 | 0 | 1 | 3 | 3 | Server-side tabs and search, Excel export (`xlsx`); **5 Apex charts with hard-coded colours**; the only template still on `*ngIf` / `*ngFor` |
| `/admin/todays-events` | `TodayseventsComponent` | `reports.view` | 44/72/0 | 0 | 1 | 0 | 0 | Reads `/Reports` |
| `/admin/confirmed-events` | `ConfirmedeventsComponent` | `events.view` | 42/64/0 | 0 | 1 | 0 | 0 | Paged (`getEventsPage`), "Load more" |
| `/settings/approvals` | `ChangerequestComponent` | `changerequests.view` | 159/196/154 | 0 | 1 | 0 | 1 | Approve and decline comparison |
| `/settings/specials` | `SpecialdatesComponent` | `specialdates.view` | 34/131/1 | 0 | 0 | 0 | 1 | Calendar-like grid |
| *(dialog)* | `EditeventComponent` | `events.edit.*` | 178/300/77 | 0 | 0 | 16 | 0 | **Highest risk**: rowVersion and 409, edit-rule banner and Send for approval, Last day, owner change, lost reason, Save lock, errors inside the dialog |
| *(embedded)* | `HoldInfoComponent`, `EventFollowupsComponent`, `MoveBookingComponent`, `CancelBookingComponent` | various | small to 146 | | | | | See the component inventory |

### 2.4 Finance and documents (Phase 08)

| Route | Component | Permission | H/T/S | Tbl | Dlg | F | Swal | Hex | Special care |
|---|---|---|---|---|---|---|---|---|---|
| `/admin/quotes` | `QuotesComponent` | `quotes.view` (`.manage`) | 237/362/76 | 2 | 2 | 19 | 3 | 0 | Totals **only from `previewQuote`**; pricing pickers via `PricingService.lines`; Issue invoice on Accepted |
| `/admin/quotes/:id/print` | `QuotePrintComponent` | `quotes.view` | 84/43/93 | 1 | 0 | 0 | 0 | 14 | Printable; `qp-*` styles shared with invoices |
| `/admin/invoices` | `InvoicesComponent` | `invoices.view` | 58/69/7 | 1 | 0 | 1 | 0 | 0 | |
| `/admin/invoices/:id` | `InvoiceViewComponent` | `invoices.view` (`.issue`, `.cancel`) | 96/72/114 | 1 | 0 | 0 | 1 | 14 | Tax invoice; cancelled stamp; never edited; hosts `<app-credit-notes>` |
| `/admin/payments` | `PaymentsComponent` | `payments.view` | 52/66/29 | 1 | 0 | 1 | 0 | 0 | Dues list |
| `/admin/payments/event/:id` | `PaymentLedgerComponent` | `payments.view` (`.record`, `.refund`) | 215/259/31 | 3 | 2 | 10 | 3 | 0 | The de-facto booking page: plan, record, reverse, portal link, documents, Move, Cancel |
| `/admin/payments/:id/receipt` | `PaymentReceiptComponent` | `payments.view` | 67/43/112 | 0 | 0 | 0 | 0 | 14 | Printable |
| `/admin/accounting` | `AccountingComponent` | `accounting.export` | 108/138/13 | 1 | 0 | 4 | 0 | 0 | Tally / Excel download; error body arrives as a blob |
| `/admin/cancellations` | `CancellationsComponent` | `reports.view` | 67/46/27 | 1 | 0 | 2 | 0 | 0 | |

### 2.5 Event operations (Phase 09)

| Route | Component | Permission | H/T/S | Dlg | F | Swal | Special care |
|---|---|---|---|---|---|---|---|
| `/admin/operations` | `OperationsDayComponent` | `operations.view` (`.tasks`) | 93/94/37 | 0 | 2 | 1 | **Phone-first**: large tick boxes, date arrows, "Only my tasks" |
| `/admin/operations/event/:id` | `OperationsEventComponent` | `operations.view` (`.manage`) | 177/247/42 | 0 | 24 | 2 | Run of show / Tasks / Roster / Layout tabs; lists saved whole; **SVG layout plan** from `shapes` getter |
| `/admin/function-sheets` | `FunctionSheetsComponent` | `functionsheets.view` | 40/49/9 | 0 | 2 | 0 | |
| `/admin/function-sheets/event/:id` | `FunctionSheetEditorComponent` | `.view` / `.manage` | 117/168/20 | 0 | 15 | 3 | Saves before issuing |
| `/…/:id/print` | `FunctionSheetPrintComponent` | `.view` | 90/84/123 | 0 | 0 | 0 | Prints the **issued** version; 22 hex (print palette) |

### 2.6 Reports, settings and onboarding (Phase 10)

| Route | Component | Permission | H/T/S | Tbl | Dlg | F | Swal | Notes |
|---|---|---|---|---|---|---|---|---|
| `/admin/insights` | `InsightsComponent` | `reports.view` | 186/122/30 | 4 | 0 | 4 | 0 | Funnel bars, 5 tabs, Excel export, print; shows the API's refusal message |
| `/settings/setup` | `SetupChecklistComponent` | `settings.manage` | 65/62/93 | 0 | 0 | 1 | 0 | Module switches reload permissions (`setup.spec`) |
| `/settings/business` | `BusinessSettingsComponent` | `settings.manage` | 145/125/44 | 0 | 0 | 18 | 2 | Logo upload (PNG/JPEG ≤ 512 KB); 2 hex |
| `/settings/master-data` | `MasterDataComponent` | `lookups.manage` | 78/141/14 | 1 | 2 | 3 | 4 | `MASTER_LISTS`-driven tabs; Retire and Delete |
| `/settings/rooms` | `RoomsComponent` | `lookups.manage` | 84/118/13 | 1 | 1 | 4 | 0 | Clash check |
| `/settings/rate-card` | `RateCardComponent` | `quotes.view` | 95/121/13 | 1 | 2 | 7 | 2 | |
| `/settings/pricing` | `PricingComponent` | `quotes.view` | 209/246/20 | 2 | 2 | 17 | 3 | Seasons and packages tabs; editable line table |
| `/settings/cancellation` | `CancellationSettingsComponent` | `settings.manage` | 58/91/55 | 0 | 0 | 2 | 0 | |
| `/settings/privacy` | `PrivacySettingsComponent` | `settings.manage` | 83/118/46 | 1 | 0 | 3 | 2 | |
| `/settings/import` | `DataImportComponent` | `settings.manage` | 81/88/46 | 2 | 0 | 0 | 0 | Check, then Import |
| `/settings/portal` | `PortalSettingsComponent` | `settings.manage` | 35/53/5 | 0 | 0 | 2 | 1 | |
| `/settings/documents` | `DocumentsSettingsComponent` | `settings.manage` | 53/71/9 | 0 | 0 | 5 | 1 | |
| `/settings/public-enquiry` | `PublicEnquirySettingsComponent` | `settings.manage` | 53/73/10 | 0 | 0 | 3 | 1 | |
| `/settings/automations` | `AutomationSettingsComponent` | `settings.manage` | 55/68/35 | 0 | 0 | 4 | 0 | |
| `/settings/accounting` | `AccountingSettingsComponent` | `settings.manage` | 67/102/11 | 1 | 0 | 10 | 3 | Calendar link shown once |
| `/settings/checklist` | `ChecklistSettingsComponent` | `operations.view` | 30/56/8 | 0 | 0 | 2 | 1 | |
| `/settings/assistant` | `AssistantSettingsComponent` | `settings.manage` | 42/53/5 | 0 | 0 | 2 | 1 | |
| `/settings/users` | `UsersComponent` | `users.view` (`.manage`) | 220/373/58 | 1 | 4 | 8 | 3 | CDK row menu; Access…, Hand over, Switch off; hex swal colours |
| `/settings/roles` | `RolesComponent` | `roles.manage` | 169/236/104 | 1 | 3 | 5 | 1 | Templates; Admin read-only; hex swal colours |
| `/settings/audit` | `AuditComponent` | `audit.view` | 50/64/0 | 1 | 0 | 0 | 0 | |
| `/admin/resetpassword` | `ResetpasswordComponent` | signed in | 46/133/0 | 0 | 0 | 3 | 1 | |

### 2.7 Outside the shell (Phase 10 with care, or excluded; see plan)

| Route | Component | H/T/S | Notes |
|---|---|---|---|
| `/auth/login` | `LoginComponent` | 113/155/25 | Forgot-password flow on the card; errors on the card; `.ui-login*` |
| `/portal/:token` | `PortalComponent` | 216/228/30 | **Customer-facing**, shows the **venue's own logo** and wording; accept quote, Pay (Razorpay / simulated), agreement signing, consent switch |
| `/enquire` | `PublicEnquiryComponent` | 140/188/47 | **Customer-facing**, no token; availability; privacy notice |

## 3. Cross-cutting UI facts

- **Shared class reach** (number of screens using each): `ui-btn` 58 · `ui-small` 62 · `ui-card` 54 · `ui-btn-primary` 50 · `ui-skeleton` 48 · `ui-faint` 45 · `ui-stack-lg` 43 · `ui-input` 43 · `ui-field` 38 · `ui-btn-sm` 32 · `ui-btn-ghost` 28 · `ui-table` 25 · `ui-err` 23 · `ui-modal-*` 22 · `ui-select` 21 · `ui-formgrid` 19 · `ui-textarea` 19 · `ui-check*` 16–19 · `ui-card-head` 18 · `ui-tag` 17 · `ui-tabs` 10. **109 distinct `ui-*` classes in use.** Restyling these through tokens reaches nearly every screen without opening its template.
- **Per-screen SCSS** mostly uses tokens (`var(--lost)` 77×, `var(--border)` 51×…). Hard-coded hex only in: dashboard (5), print documents (quote, invoice, receipt 14 each; function sheet 22, intentional), business-settings (2), addquery, calendar, operations ×2 (1 each).
- **Colours hard-coded in TypeScript:** Calendar `ngStyle` statuses (15), Daily Report charts (6), Users and Roles SweetAlert buttons (4), the loading bar (1).
- **Empty states:** `<app-empty-state>` used on about 30 screens; theme-token based.
- **Status badges:** `<app-status-badge>` → `.ui-badge.ui-{open,…}` (coloured pill), unlike the prototype's dot pill.
- **Responsive:** `.ui-table` becomes cards ≤700px using `data-label`; shell drawer ≤991px; Day Operations is phone-first; the calendar scrolls sideways (known).
- **Known UX debt** (from `docs/technical-ux-evaluation/05-ui-ux-evaluation.md`, 2 Dec, partly fixed since by T38 and others): fragmented sales workflow (Daily Report / Confirmed / Today's lists), no single booking page, Daily Report's leftover charts. These are **product decisions, not visual work**, and are noted in the plan as optional.
