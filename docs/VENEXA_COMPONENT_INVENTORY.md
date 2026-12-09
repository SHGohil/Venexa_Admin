# Venexa: component inventory and reuse decisions

*Phase 01 audit · 03 Dec 2026*

**Decision key**

| Decision | Meaning |
|---|---|
| **KEEP** | Leave the internals untouched; restyle only through tokens or CSS classes |
| **RESTYLE** | Change its SCSS or class names in the template; no change to TS logic |
| **REFINE** | Small template or TS change that is visual only (for example, a colour moved from TS to a token, or a wrapper added); no behaviour change |
| **PROMOTE** | Turn a prototype pattern into a shared class or component |
| **RETIRE** | Remove once replaced (only after its last user has moved, never in an audit phase) |

---

## 1. Shell and shared components (`src/app/shared/components`)

| Component | Selector | Used by | What it does | Decision | Phase |
|---|---|---|---|---|---|
| `ContentComponent` | `app-content` | all `/admin`, `/settings` | `.ui-app` grid shell, scrim, outlet | **REFINE** (luxe shell everywhere; remove the theme leftovers in `layoutClass` only if unused) | 04 |
| `SidebarComponent` | `app-sidebar` | shell | Permission-filtered menu; luxe and classic variants | **REFINE**: one variant (luxe), **keep the `.ui-nav` hook**, keep `aria-current`, Esc and the drawer | 02 (hook), 04 |
| `HeaderComponent` | `app-header` | shell | Menu button, Ctrl K finder, theme toggle, bell, account | **REFINE**: breadcrumb and Help for every page; keep the finder, shortcut and Esc logic | 04 |
| `MyAccountComponent` | `app-my-account` | header | Account dropdown (change password, log out) | **KEEP** logic, RESTYLE (name and role header in the panel) | 04 |
| `NotificationComponent` | `app-notification` | header | Bell and first four notifications | **KEEP** logic, RESTYLE | 04 |
| `PageHeaderComponent` | `app-page-header` | ≈45 screens | Title, subtitle, projected actions | **RESTYLE → PROMOTE**: becomes the luxe page head (kicker, Manrope title, optional serif only on hub pages). **One change here reaches every screen.** | 02/04 |
| `EmptyStateComponent` | `app-empty-state` | ≈30 | Icon, title, text, projected action | **RESTYLE** (soft-teal icon tile, sand) | 02 |
| `StatusBadgeComponent` | `app-status-badge` | lists, cards | `.ui-badge.ui-<status>` | **RESTYLE** to the prototype's dot pill (same inputs) | 02 |
| `SvgIconComponent` | `app-svg-icon` | everywhere | 31 outline icons | **KEEP**; add icons as needed; stroke weight from CSS (1.75) | 02 |
| `EventCardCompactComponent` / `EventCardDetailedComponent` | | Today's, Confirmed, Notifications | Event cards with date tile | **RESTYLE** (`.vx-date` tile, dot status) | 07 |
| `EventDetailComponent` | | read-only event dialog | Facts list | **RESTYLE** | 07 |
| `ToastContainerComponent` | `app-toast-container` | global | Toast stack (success only) | **REFINE**: add tone variants (error, info) visually, entrance and exit motion; API of `ToastService` unchanged | 03 |
| `LoaderComponent`, `TapToTopComponent`, `FeatherIconsComponent` | | legacy | Theme leftovers | **KEEP** (audit for use in 11; RETIRE only if unused) | 11 |
| `layout/full` | | none | Unused theme scaffolding | RETIRE candidate (11, after confirming no route uses it) | 11 |

## 2. Feature components embedded in several screens (`usermodule/*`)

These carry the most business logic. **Their TS stays unchanged; only templates and styles move to the new classes.**

| Component | Selector | Hosted in | Business logic to preserve | Decision | Phase |
|---|---|---|---|---|---|
| `EditeventComponent` | `app-editevent` | Calendar, Daily Report | rowVersion → 409 refusal shown in the dialog; edit-rule banner, "Send for approval"; Save lock; Last day; owner change; lost reason; blank-means-unchanged fields | **RESTYLE only** | 07 |
| `HoldInfoComponent` | `app-hold-info` | edit dialogs | Hold expiry, Extend hold (`holds.manage`), colleagues' holds warning | RESTYLE | 07 |
| `EventFollowupsComponent` | `app-event-followups` | edit dialogs | List and add an event's follow-ups | RESTYLE | 06 |
| `MoveBookingComponent` | `app-move-booking` | ledger, edit dialog | Preview on every change; reason required; `saved` emits `'moved'` | RESTYLE | 07 |
| `CancelBookingComponent` | `app-cancel-booking` | ledger | Figures only from `CancellationsService.preview`; optional refund; reason; Cancelled card | RESTYLE | 08 |
| `DocumentActionsComponent` | `app-document-actions` | quote, invoice, receipt, agreements | PDF as a blob with the token; email dialog from `Documents/draft` | RESTYLE | 08 |
| `EventDocumentsComponent` | `app-event-documents` | ledger | Agreement lifecycle (write, send, void, paper signature) | RESTYLE | 08 |
| `CreditNotesComponent` | `app-credit-notes` | invoice view | Totals only from `CreditNotesService.preview` | RESTYLE | 08 |
| `SendPortalLinkComponent` | `app-send-portal-link` | ledger | `sendOptions` first; link shown once | RESTYLE | 08 |

## 3. Directives (`shared/directives`)

| Directive | Selector | Decision | Note |
|---|---|---|---|
| `UiDropdownDirective` | `.ui-dd` | **KEEP** | Every new dropdown must use `.ui-dd > button + .ui-dd-panel` so it gets click, Esc and `aria-expanded` |
| `UiTabsDirective` | `[role="tablist"]` | **KEEP** | The new tab look must keep `role="tablist"` and the `ui-active` / `ui-on` class |
| `UiKeyClickDirective` | `[uiKeyClick]` | KEEP | Clickable rows and cards |
| `UiGridNavDirective` | `[uiGridNav]` | KEEP | Calendar and special dates; restyle the grid only |
| `UiFieldA11yDirective`, `UiFocusInvalidDirective` | form fields, `form[formGroup]` | **KEEP** | Need `.ui-field` and `.ui-err` to stay as hooks |
| `ClickOutside`, `DisableKeyPress`, `OnlyAlphabets`, `OnlyNumbers`, `ShowOptions` | | KEEP | |
| `CountUpDirective` (prototype) | `[appCountUp]` | **PROMOTE** to `shared/` once a second screen uses it (Insights, ledger summary) | 05/08 |

## 4. Services (`shared/services`): never changed for visual work

All of these stay **untouched**. Visual phases may only *call* them as the current screens do.

| Group | Services |
|---|---|
| Identity and access | `LoginService`, `PermissionService`, `AuthenticateService`, `auth-token`, `UsersService`, `UserAccessService`, `RolesService`, `AuditService` |
| Bookings | `ReportsService`, `TodaysqueryService`, `CalenderService`, `EventDataService`, `ChangerequestService`, `HoldsService`, `BookingOwnerService`, `PostponeService`, `CancellationsService`, `SpecialdatesService`, `RoomsService` |
| Sales and CRM | `FollowUpsService`, `CustomersService`, `LeadSourcesService`, `LostReasonsService`, `AssistService`, `MessagesService`, `NotificationService` |
| Money | `BillingService` (quotes, invoices, logo), `PaymentsService`, `PricingService`, `CreditNotesService`, `AccountingService`, `PortalService`, `DocumentsService` |
| Operations | `OperationsService`, `FunctionSheetsService` |
| Setup and reports | `SetupService`, `InsightsService`, `MasterDataService`, `AutomationsService`, `ImportService`, `PrivacyService`, `PublicEnquiryService` |
| UI plumbing | `ModalService` (KEEP API; restyle the pane), `ToastService` (KEEP API), `NavService` (KEEP list and permissions; display labels only), `LayoutService` (theme leftover) |
| Prototype | `PrototypeSkinService`: becomes the **rollout switch** (Phase 04 turns it on everywhere; Phase 11 removes it) |

## 5. Design-system classes (`assets/ui/theme.css`) → target look

| Class family | Screens | Target (from prototype) | Decision | Phase |
|---|---|---|---|---|
| Tokens (`--bg`, `--surface`, `--primary*`, status, radius, shadow, `--font`) | all | Luxe values (already bridged in `luxe.css`) | **PROMOTE** into `theme.css` as the new defaults | 02 |
| `ui-btn`, `-primary`, `-ghost`, `-danger`, `-sm`, `-icon`, `-block` | 58 | `.vx-btn` look (44px, radius 11, lift and press) | RESTYLE (keep the class names) | 02 |
| `ui-card`, `ui-card-head`, `ui-card-pad` | 54 | `.vx-panel` (radius 20, soft shadow); head = kicker + Manrope title | RESTYLE | 02 |
| `ui-input`, `ui-select`, `ui-textarea`, `ui-field`, `ui-err`, `ui-check*`, `ui-formgrid`, ng-select bridge | 43 | **Not in the prototype**: design from tokens (42–44px, radius 10, sand-tinted focus, teal ring) | RESTYLE (new spec) | 02 |
| `ui-table`, `ui-table-wrap` | 25 | `.vx-table` (header band, soft dividers, cards on phones) | RESTYLE | 02 |
| `ui-badge` | via status badge | `.vx-status` dot pill | RESTYLE | 02 |
| `ui-tabs`, `ui-tab`, `ui-chip` | 10 / 4 | Segmented look (`.vx-seg`) for filters; underline tabs in teal for page tabs | RESTYLE | 02 |
| `ui-modal-*`, `ui-backdrop` | 22 | Radius 18, teal-tinted backdrop, 220ms entrance (already in luxe) | RESTYLE | 02/03 |
| `ui-menu`, `ui-dd-*` | 3–5 | Radius 14, 180ms pop (already in luxe) | RESTYLE | 02/03 |
| `ui-skeleton` | 48 | Sand shimmer (`.vx-sk`) | RESTYLE; **the prototype must also use `ui-skeleton`** | 02 |
| `ui-kpi`, `ui-hero`, `ui-legend`, `ui-feed-row` | old dashboard | Replaced by `.vx-kpi` and others | RETIRE after Phase 05 (check usage first) | 11 |
| `ui-ecard*`, `ui-date-tile`, `ui-event` | event lists | `.vx-date`, `.vx-tl-item` | RESTYLE | 07 |
| `ui-login*` | login | Luxe login (sand, teal card accent, serif moment) | RESTYLE | 10 |
| `.apexcharts-*` text rules | charts | Token-driven chart theme (`--vx-chart-*`) | REFINE | 02 |
| print `@media` rules | documents | Unchanged | KEEP | n/a |

## 6. Third-party UI libraries

| Library | Use | Decision |
|---|---|---|
| `@angular/cdk` dialog and menu | dialogs, row menus | KEEP; style through `ui-modal-*` and `ui-menu`. **Keep `usePopover: false`.** |
| `sweetalert2` | ≈39 confirmations and errors | KEEP the calls; **theme it globally** (`.swal2-*` CSS: teal confirm, quiet cancel, error ink, radius 18, Manrope title). Remove the hard-coded `confirmButtonColor` (Users, Roles) as a visual-only REFINE. e2e uses `.swal2-popup`, `.swal2-confirm` and `.swal2-input`: **keep the classes**. |
| `@ng-select/ng-select` | 3 screens | KEEP; extend the existing theme bridge to the luxe tokens |
| `apexcharts` / `ng-apexcharts` | dashboard, Daily Report | KEEP; move hard-coded colours to tokens (as the dashboard does) |
| `@ngx-loading-bar/*` | global | KEEP; colour from the token (teal or champagne), not `#4f46e5` |
| `xlsx`, `file-saver` | exports | Not visual; untouched |
| `feather-icons` | `ContentComponent.feather.replace()` | KEEP until confirmed unused (11) |

## 7. New shared pieces the rollout will need (promoted from the prototype)

| Piece | Source | Form | Phase |
|---|---|---|---|
| Panel head (kicker + title + actions) | `.vx-panel-head` | CSS classes on `ui-card-head` (no new component) | 02 |
| KPI card + trend chip | `.vx-kpi`, `.vx-trend` | Shared CSS (+ `CountUpDirective` in shared) | 02/05 |
| Dot status pill | `.vx-status` | Restyle of `ui-badge` via `app-status-badge` | 02 |
| Date tile + timeline row | `.vx-date`, `.vx-tl-item` | Shared CSS | 02/07 |
| Segmented control | `.vx-seg` | Shared CSS (`ui-seg`) with `aria-pressed` | 02 |
| Attention list item | `.vx-attn-item` | Shared CSS | 05 |
| Ledger strip | `.vx-today` | Shared CSS (ledger summaries in Payments and Insights) | 08/10 |
| Progress bar | `.vx-bar` | Shared CSS (utilisation, setup progress, collected %) | 02 |
| Chart theme helper | `buildChart()` token reading | A small shared function `chartTokens()` | 02 |
| ₹ formatter | `formatValue()` | Move to `shared/utils` | 05 |
