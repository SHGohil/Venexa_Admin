# CLAUDE.md

> **Unfinished work: read `HANDOFF.md` in this folder first.** It lists the pending Angular 22 branch and
> what still needs testing, in order.

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Standing authorization

The owner has granted standing permission to make code changes in this repository, and to
commit and push them, without asking for approval each time. Do not re-request permission
for ordinary edits, commits, or pushes here.

This does not extend to: force-pushing or rewriting published history, deleting branches or
the repository, changing the remote, or pushing to any *other* repository — in particular the
abandoned Azure DevOps copy (see below). Ask before any of those.

## Project

Angular 22 admin front end for the Venexa Convention API (event and venue booking for a
convention centre). Originally built on a purchased admin theme ("cuba"); as of the UI
re-skin (2026-08) the unused ~95% of that theme — blog, e-commerce, email, chat, job-search,
gallery, the 68-component demo dashboard, and 91k lines of theme SCSS — has been deleted.
The application is now just `components/apps/admin/**` plus `auth/login` and `shared/**`.

The backend lives in a separate repository, `Venexa_API`
(`D:\A -Sumita\Sumi\Project\Venexa\Venexa_API`, GitHub `SHGohil/Venexa_API`). Its `CLAUDE.md`
documents the API's invariants. **When changing anything that crosses the wire, check both
repositories** — they are deployed separately and drift silently.

An older, abandoned copy of this app exists in an Azure DevOps repository. Do not push to it;
this repository (`SHGohil/Venexa_Admin`) is the only one in use.

## Commands

`powershell -File e2e-pw\run-e2e.ps1` runs the Playwright end-to-end suite (every page at desktop and phone width, plus the main journeys) against a throwaway copy of the local database; see `e2e-pw/README.md`. Run it before handing over a change that touches screens. There are still no unit tests for the components.

```bash
npm install
npm start                        # ng serve, http://localhost:4200
npx ng build --configuration production
npm run lint                     # ESLint (angular-eslint); see eslint.config.js
```

There are no meaningful tests: `ng test` runs Karma against the theme's scaffolding, and
`e2e/` uses Protractor, which reached end of life in 2023.

## Architecture notes

### API access

`src/app/shared/services/*.service.ts` wrap the backend. **All API calls require a bearer
token** — every endpoint on the API except `POST api/Login` carries `[Authorize]`.

Services must not read the token in their constructor. `providedIn: 'root'` services are
constructed on first injection, which can happen before login, and
`JSON.parse(localStorage.getItem('user')).token` throws when nothing is stored. Read it at
call time instead.

### Roles and permissions in the UI

The API decides what each person may do; the UI only mirrors it. **Never check a role id in a template or
guard.** Ask `PermissionService` (`shared/services/permission.service.ts`) instead:
`perm.has('users.manage')`, `perm.scope('events.view')`, `perm.canEditEvents`.

- It loads `GET /api/me` once at startup (`provideAppInitializer` in `AppModule`) and keeps a copy in
  localStorage so the menu draws immediately; sign-out clears it.
- **Menu:** `NavService` has one list; each item names its permission and the menu is that list filtered by
  `PermissionService`. Headings with nothing visible under them are dropped. No per-role menus.
- **Routes:** `{ canActivate: [PermissionGuard], data: { permission: 'users.view' } }` (an array means "any of").
  Someone without it lands on the dashboard. This is a courtesy; the API enforces the same permission.
- **Roles screen** (`/settings/roles`, needs `roles.manage`): create roles, tick permissions grouped by area,
  choose All or Own where a permission supports it. Changes reach the people holding the role on their next
  request. The built-in Admin role is shown read-only.
- **Every staff route (`/dashboard`, `/calendar`, … and `/settings/*`) is guarded**, and a denied or unknown landing goes to `PermissionService.homePath()` (dashboard if allowed, else the first screen the role may use). A screen must be guarded by the permission of the endpoints it actually calls (Today's Events reads `/Reports`, so it needs `reports.view`, not `events.view`). Hide action buttons with `perm.has(...)` and skip API calls the role cannot make, or the global error dialog says "Not allowed".
- **Per-user access** (Users screen, Options > "Access…", needs `users.manage`): each permission shows what the role gives and lets an admin choose Use role / Allow / Allow own / Deny for that one person (`UserAccessService`). Not offered for Admin users.
- **Tentative holds:** the Calendar and Daily Report edit dialogs show `<app-hold-info>` while the status is Tentative: when the hold lapses, an **Extend hold** button (`holds.manage`), and a warning listing colleagues' holds on the same venue, slot and day (`HoldsService`). Tentative cards show "Held until <date>". Holds only warn; they never stop a save.
- **Follow-ups** (`/follow-ups`, `followups.view`; changes need `followups.manage`): Today / Overdue / Upcoming / Done tabs with live counts, Done (optionally plan the next) and Reschedule dialogs. `<app-event-followups>` shows and adds an event's follow-ups inside the Calendar and Daily Report edit dialogs, Daily Query has an optional "Follow up on" day, the dashboard shows due/overdue counts, and both edit dialogs ask "Why was it lost?" when the status is Lost.
- **Customers** (`/customers`, `customers.view`; add and edit need `customers.manage`): searchable list and a dialog with the customer's details and every event they booked. The Daily Query form looks the phone number up while it is typed (`CustomersService.byPhone`) and offers "Use this name"; guests, budget and lead source are on that form and in the Calendar and Daily Report edit dialogs (blank on an edit means unchanged).
- **Quotes and billing** (`/quotes`, `quotes.view`; changes need `quotes.manage`): quote builder takes lines from the rate card and shows live totals from the API (`BillingService.previewQuote`, never computed in the browser); `/quotes/:id/print` is the printable document (Print / Save as PDF; `.no-print` and the `@media print` block in `theme.css` hide the app shell). Rate card is at `/settings/rate-card`, Business profile (GSTIN, state, bank details, numbering prefixes, terms, quote validity, tentative hold length) at `/settings/business` (`settings.manage`).
- **Invoices** (`/invoices`, `invoices.view`; issue needs `invoices.issue`, cancel `invoices.cancel`): an **Issue invoice** button appears on Accepted quotes. `/invoices/:id` is the printable tax invoice (reuses the `qp-*` document styles; a cancelled one is stamped). Invoices are never edited in the UI or API.
- **Business reports** (`/insights`, `reports.view`): filters, cards, funnel bars and five tabs, all drawn from `InsightsService.report`; Excel export builds a workbook in the browser (`xlsx` + `file-saver`, as Daily Report does) and Print uses the shared `.no-print` rules. The page shows the API's own message when a period is refused.
- **Rooms** (`/settings/rooms`, `lookups.manage`): per venue, which venues it is made of and how many slots of setup before and clearing up after. "Check only" and "Check upcoming bookings" show clashes without saving; a save that would double-sell a booking is refused with the clashes listed. The calendar draws a hatched marker (`cal-cell-buffer`) from each day's `buffers`.
- **Website enquiries:** the owner's screen is `/settings/public-enquiry` (`settings.manage`); the visitor's page is `/#/enquire` (`PublicEnquiryComponent`), routed in `app-routing.module.ts` **outside** the admin layout and its guard. It uses `PublicEnquiryService`, which skips the global error dialog and shows errors on the page; keep it free of anything that needs a token or permission.
- **Customer portal:** the customer's page is `/#/portal/:token` (`PortalComponent`, routed outside the admin layout like `/enquire`; `PortalService` skips the global error dialog). It shows the quote with accept (name + tick), money and receipts, the function sheet and a Pay box; the simulated gateway (development only) completes at once, Razorpay opens its checkout script, and either way the page then polls `GET pay/{attemptId}` until the server has heard from the gateway. Staff make, list and switch off links in the **Customer link** card on `/payments/event/:id` (`portal.manage`; the link is shown once with Copy). **Send link to customer…** (`<app-send-portal-link>`) makes a new link and sends it by WhatsApp or email in one step; it asks `PortalService.sendOptions` first and shows why a channel cannot be used (no consent, messaging off, no address), and the sent link appears once in the same box, and switch the portal on and set the confirming advance at `/settings/portal` (`settings.manage`). Never build a production bundle for local testing: it points at the live API.
- **Accounts export** (`/accounting`, `accounting.export`): pick days (quick periods include the April-March financial year), see counts, warnings and the accounts Tally must already have, then download the Tally file or a spreadsheet (`AccountingService`, saved with `file-saver`; an error body arrives as a blob, so read its text). **Accounting & Calendar** (`/settings/accounting`, `settings.manage`) holds the account names, one account per payment mode and the team calendar link (shown once, with Copy).
- **Event operations:** **Day Operations** (`/operations`, `operations.view`) is built for a phone: date arrows, "Only my tasks", a card per confirmed event with its run of show, roster and layout, and a task list with large tick boxes (`operations.tasks`). The event page (`/operations/event/:id`) has Run of show, Tasks, Roster and Layout tabs; lists are edited in place and saved whole (`operations.manage`), and the layout plan is an SVG drawn from the numbers (`shapes` getter). The standard checklist is at `/settings/checklist`. Templates cannot call `Math`: use getters such as `buffetWidth`.
- **Assistant** (`/assistant`, `assist.use`): the attention list (plain rules, works without any provider), a booking finder, and tabs for a summary with next steps, a drafted reply, a draft quote and the history. It only suggests: next steps become follow-ups, the quote becomes a draft quote, and the reply is copied out, each by a button and after editing; every outcome is sent back as accepted, edited or dismissed. Asking again sets the earlier suggestion aside. Settings are at `/settings/assistant` (`settings.manage`). Never put names or phone numbers into a prompt from the browser side; the server builds the facts.
- **Documents and email:** `<app-document-actions kind id label>` is the "Download PDF" and "Email to customer" pair used on the quote, invoice and receipt pages and on each agreement (the email dialog loads `GET Documents/draft`, so the address and wording are the person's to change; PDFs are fetched with the token as a blob and saved with `file-saver`). `<app-event-documents [eventId]>` on a booking's payments page holds the agreement lifecycle (write, edit while draft, send, void, record a paper signature) and the list of emailed documents. The customer page shows the agreement with a signing form and plain links to the PDFs (the secret in the address is the credential). Settings are at `/settings/documents`. The e2e suite covers emailing and the whole agreement journey (`e2e-pw/documents.spec.ts`).
- **Credit notes:** `<app-credit-notes [invoice]>` on the invoice page lists the credit notes (with Download PDF / Email via `<app-document-actions kind="creditnote">`) and opens the issue dialog: every invoice line at credit quantity 0 plus lines of your own, with the totals and "still left to credit" coming from `CreditNotesService.preview` (never computed in the browser). The ledger card shows what was credited; Accounts Export has the two GST spreadsheets. `e2e-pw/credit.spec.ts` covers the journey.
- **Packages and seasons** (`/settings/pricing`, `quotes.view`; changes need `settings.manage`): two tabs, seasonal prices (dialog with dates, weekday buttons, applies-to) and packages (dialog with an editable line table; picking a rate card item fills the line and ties its price to the rate card). The quote editor's two pickers call `PricingService.lines`, so every price comes from the server and a toast names any season applied. `e2e-pw/pricing.spec.ts` covers it.
- **Function sheets** (`/function-sheets`, `functionsheets.view`; writing and issuing need `functionsheets.manage`): a worklist of confirmed bookings with each sheet's state, an editor (`/event/:id`) and a one-page print (`/event/:id/print`, `?version=n` for an older one). The editor saves the on-screen copy before issuing so what is issued is what is seen. The print page shows the *issued* booking details, not today's, so the paper never disagrees with its version number.
- **Messages** (`/messages`, `messages.view`; retry and test need `messages.send`, templates and switches `messages.settings`): the outbox with each message's outcome and a Retry for failed ones, the editable templates (on/off, wording with clickable `{details}`, the approved WhatsApp template name) and the settings (master switch, owner's number, quiet hours, test send). A customer is only messaged if their consent box is ticked (Customers dialog, and a tick on Daily Query).
- **Instalments that are part paid** show what is left under the amount ("₹30,000.00 left") on the payments page and the customer page, from the API's `unpaid`; money received pays the instalments in date order, so a plan starts with the advance.
- **Getting set up (T34):** `/settings/setup` (`settings.manage`, first item of the Setup menu): progress over the required steps, each with **Do this** / **Review** linking to its screen, the optional ones under "When you are ready", and **Parts you use** (module switches; saving reloads the signed-in person's permissions so their menu changes at once). The dashboard shows "N of M setup steps done" to `settings.manage` holders until the required steps are done. The Setup menu follows the checklist's order. "Daily Query" is called **New Enquiry** in the menu, its page and the dashboard button (the route stays `/daily-query`). `e2e-pw/setup.spec.ts` covers it.
- **Observability (T40):** a server-error pop-up (the global one in `auth.interceptor.ts`) shows "Reference <trace id>" from the `X-Trace-Id` header, so a person can quote it and support can find the log lines. The dashboard shows a red card to `audit.view` holders while a background job is failing or has stopped (`PrivacyService.jobs`, `GET Audit/jobs`). `e2e-pw/observability.spec.ts` covers both.
- **Accessibility (T38):** WCAG 2.2 AA. Colours come from tokens in `assets/ui/theme.css` that were checked against every surface they sit on: `--text-3` (secondary text), `--control-border` (text boxes, lists, tick boxes; `--border-strong` stays for decoration), `--focus-ring` (a 2px solid outline on `:focus-visible`, lighter on the sidebar), the status inks `--open-ink`/`--tentative-ink`/`--confirmed-ink`/`--lost-ink` for text on the soft status backgrounds, `--primary-ink` for blue text (links, tags, avatars, active tabs), and `--on-status` for text on a solid status colour. **Use these, not the raw status colours or `--primary`, for text**, and never a glow (`--focus`) as the only focus cue. Shared directives (`shared/directives/a11y.directives.ts`) apply everywhere: `.ui-dd` menus open on click or tap with aria-expanded and close on Esc or outside; every `[role="tablist"]` gets aria-selected, one Tab stop and arrow, Home and End keys (from the `ui-active`/`ui-on` class); `uiKeyClick` (on a `tabindex="0"` row or card) opens with Enter and Space and looks clickable; `uiGridNav` makes a grid one Tab stop moved with the arrows (the calendar, special dates); reactive fields get aria-invalid and aria-describedby to the `.ui-err` in their `.ui-field` once touched; a `form[formGroup]` submitted with mistakes focuses the first. Dialogs are named by their title (`ModalService`). The active menu item has aria-current, the menu button aria-expanded, and Esc closes the phone drawer. The calendar shows status by shape too (`cal-st-*`) and each cell has a spoken label. Toasts sit at the top centre (they covered actions at the bottom right). New Enquiry asks Date → Last day → Venue → Time, marks slots already booked there "(booked)" and unselectable (`EventTimes/available`), and says what is missing beside **Save enquiry** instead of a pop-up. `e2e-pw/a11y.spec.ts` checks contrast and the focus outline on every menu page in both themes (report in `test-results/a11y/`) and the keyboard behaviour; it does not cover dialogs or detail pages.
- **Automations (T35):** `/settings/automations` (`settings.manage`, Setup menu after Website Enquiries): the first follow-up switch, hours before an untouched enquiry is flagged, days before a quote lapses that the customer is reminded, and the hold reminder (0 or unticked is off; `AutomationsService`). It says when WhatsApp messages are off. `e2e-pw/automations.spec.ts` covers the page and a new enquiry's first follow-up on Follow-ups.
- **Moving a booking (T36):** `<app-move-booking [eventId] [rowVersion] (moved)>` is a "Move to another date…" button for `events.edit.direct`, on a booking's payments page (above Cancel booking) and in the booking edit dialog (where the first day is not editable; `saved` emits `'moved'` so the Calendar and Daily Report close and reload). The dialog asks for the new first day, optionally the last day and other halls or slots, re-asks `PostponeService.preview` on every change, and shows whether the date is free, others' holds, prices on the new date, the payment plan before and after, tasks, run of show, what stays as it was and whether the customer is told; **Move the booking** needs a reason. Errors show beside the buttons. `e2e-pw/postpone.spec.ts` covers a refused date and a move.
- **Speed (T37):** `e2e-pw/perf.spec.ts` (`run-e2e.ps1 -Filter perf`) times every page and the heavy API calls on the real data plus a pilot venue's bookings and fails at a p95 of 500 ms in the server or any call with 30+ database commands; the report is `test-results/perf/perf.md`. The page list `ROUTES` is in `e2e-pw/helpers.ts`, shared with `pages.spec.ts`.
- **Import from Excel (T33):** `/settings/import` (`settings.manage`, menu "Import from Excel"): choose Customers, Rate card or Bookings, see the columns and their accepted names, download the template, choose an .xlsx or .csv, **Check the file** (nothing is saved; problems by row and column, notes separately), then **Import N rows** once the check is clean (`ImportService`). `e2e-pw/import.spec.ts` covers a failing then fixed rate card and a bookings file built from the database's own hall and slot names.
- **Privacy (T30):** `/settings/privacy` (`settings.manage`) holds the privacy notice (empty = the standard wording, shown under a disclosure with "Start from this wording"), the two retention periods, and, for `customers.privacy`, the list of customers and bookings past them with "Remove details of N chosen" (nothing is removed automatically). The customer dialog shows the WhatsApp consent history and, for `customers.privacy`, **Download their data** (JSON via `file-saver`) and **Remove their details…** (reason required; an anonymised customer opens read-only). The enquiry form shows the notice under the consent tick box; the customer page has "Your details" with the notice and the customer's own **Stop WhatsApp updates** switch. The dashboard shows a red security-alerts card to `audit.view` holders when there were any this week. `PrivacyService` wraps it all; `e2e-pw/privacy.spec.ts` covers it.
- **Overlays stay out of the browser's top layer:** `AppModule` provides `OVERLAY_DEFAULT_CONFIG` with `usePopover: false`. Angular CDK 22 otherwise draws every dialog and menu in the top layer, above SweetAlert, so a confirmation or the global error pop-up opened while a dialog was open could not be clicked (found in T30). Keep it, or move every SweetAlert raised inside a dialog into the dialog itself.
- **Payments** (`/payments`, `payments.view`; record and plan need `payments.record`, refunds and reversals `payments.refund`): the dues list (`/payments`), the per-event ledger (`/payments/event/:id`: summary cards, instalment plan dialog, record dialog, reverse with reason) and the printable receipt (`/payments/:id/receipt`). The service is `PaymentsService`; the API's own refusal text is shown in a dialog (`skipGlobalErrorDialog`).
- **Booking owner:** the edit dialog shows the owner and, with `events.assign`, a "Give it to…" picker and **Change owner** (`BookingOwnerService`: `GET Events/owners` lists active people who can see bookings; `POST Events/{id}/owner`). Daily Query has an **Owner** picker ("Me" sends nothing, so the API makes the caller the owner); choosing someone fills an empty executive name. The Calendar and Daily Report rows carry `ownerUserId` / `ownerName`.
- **People who leave** (Users screen, `users.manage`): Options > **Hand over bookings…** (also needs `events.assign`) moves a person's active bookings and open follow-ups to someone else; **Switch off…** / **Switch on** replace deleting for anyone with history (Off and Locked tags in the list). Delete is still offered but warns that history is lost.
- **Forgot password** is on the sign-in card: "Forgot password?" asks for a username or email and always gives the same answer, then the code form (6 digits, new password twice). Refusals are shown on the card, not in a pop-up (`LoginService.requestResetCode` / `resetWithCode`, `skipGlobalErrorDialog`). A wrong sign-in says "Wrong username or password."; a lockout or switched-off account shows the API's own words.
- **Cancellations:** the policy is at `/settings/cancellation` (`settings.manage`; steps of days-before and share kept, with a suggested start). `<app-cancel-booking [eventId] (cancelled)>` sits on the booking's payments page: a **Cancel booking…** button (`events.cancel`) opens a dialog whose figures all come from `CancellationsService.preview` (changing the percentage asks again), an optional "record the refund now" (`payments.refund`) and a required reason; once cancelled it shows a Cancelled card instead (`GET Cancellations/event/{id}` is 204 when not cancelled). The report is `/cancellations` (`reports.view`). `e2e-pw/people.spec.ts` covers these four.
- **`UsermoduleModule` imports `RouterModule`** (added 02 Dec 2026). Before that every `routerLink` in its pages rendered without an address and did nothing, and `CUSTOM_ELEMENTS_SCHEMA` hid the error. A new feature module needs it too.
- **Numbers and dates (T17):** `AppModule` sets `LOCALE_ID` to `en-IN` (with `registerLocaleData`), so every `number` pipe prints Indian grouping (1,18,000.00) and e2e checks must expect it; `DATE_PIPE_DEFAULT_OPTIONS` makes a bare `| date` read `dd MMM yyyy`. Templates use only `'dd MMM yyyy'`, `'dd MMM yyyy, h:mm a'`, `'dd MMM, h:mm a'`, `'dd MMM'` or `'EEEE, dd MMMM yyyy'` (headings); `toLocaleDateString` uses `'en-IN'` with a 2-digit day.
- **Logo (T17):** uploaded on **Business profile** (`/settings/business`, a Logo section above the form; `BillingService.uploadLogo` / `removeLogo`, PNG or JPEG up to 512 KB, the API's refusal shown under it). Images use `BillingService.logoUrl(version)`, which points at the anonymous `api/public/logo?v=`, so a plain `<img>` works on any page. The customer page (`.pt-logo`) and the enquiry page (`.pe-logo`) show it above the business name; every PDF prints it.
- **Customer wording (T17):** the customer page and the enquiry page show only what the API sends in the customer's words ("Booking: Enquiry received", "Menu: Vegetarian", "Menu preference" on the enquiry form). Never show a master-data name or status on those two pages directly. `e2e-pw/branding.spec.ts` covers the logo, the wording and the number format.
- **Angular templates cannot call globals** such as `Boolean`, `Number` or `Math`; put that logic in a getter on the component (the printable quote and receipt crashed on `.filter(Boolean)` until it was moved to `placeLine`).
- **Bookings and calendar (Phase 07, 2026-12-04):** see `VENEXA_BOOKING_IMPLEMENTATION.md`, `VENEXA_CALENDAR_DESIGN.md`, `VENEXA_BOOKING_WORKFLOW_MAPPING.md`.
  - **Booking page:** `/bookings/:id` (`events.view`, `BookingDetailComponent`) is built from existing endpoints, each asked only with its permission. It loads the booking through `BookingHistoryService.booking` (no global error dialog, so an own-scope 403/404 is said on the page) and reuses the hold, follow-ups, move, cancel and edit components.
  - **Booking lists:** the Daily Report, Today's Events and Confirmed Events share `<app-booking-table [rows] [daysOpen] (open)>` (rows are `tr.bk-row`; **Details** links to the booking page; "Cancelled" is Lost with the reason "Booking cancelled").
  - **Daily Report:** filters (`#drSearch`, hall, executive, order) work over the tab's rows, which are drawn 50 at a time, so tests type the guest into `#drSearch` before clicking a row. The year strip replaced the charts (no donut any more) and is shown only to `dashboard.view` holders.
  - **Calendar views:** Month, Week and Agenda come from the same `Calenderview/{y}/{m}` answer, and the view and hall filter are kept in `localStorage` `vx.calendar`.
  - **Calendar rules:** a blank cell is never "free" (free slots are only `EventTimes/available`). A Tentative booking whose `holdExpiresAt` has passed is shown as "Hold lapsed", never as a live hold. New Enquiry accepts `?date=yyyy-mm-dd&venue=id`.
- **Every list has the same pager** (`<app-pager [page] [total] [pageSize] label (pageChange) (pageSizeChange)>`, `shared/components/pager`): "1–25 of 120", **Rows per page** (10, 25, 50, 100; one choice for the whole app, kept in localStorage `vx.pageSize`, 25 until changed) and Previous / Next; hidden while a list fits in 10 rows. Lists paged by the API (quotes, invoices, customers, follow-ups, messages, confirmed events, access log) pass `pageSize` to the API (it allows up to 200). Lists already in the browser use `ClientPage` (`pg.rows(list)` in the `@for`, `pg.reset()` when a search or filter changes; the page is clamped, never written back). A new list should use one of the two. Printable documents, editors' line tables and the Business Reports tables (printed and exported whole) are not paged. The Daily Report still downloads a whole tab and pages it in the browser, because its search, hall, executive and order filters run in the browser.
- **Empty lists** use `<app-empty-state icon title text>` (an icon, a line of help and an optional projected button) instead of bare text in a table cell; use `icon="search"` for "no matches" and a different message for "nothing yet". The Daily Report shows the year's counts as a stats strip with a status bar (Phase 07; it was a donut and four radial charts).
- **Menu and quick finder:** `NavService.allMenuItems` is grouped (Sales, Bookings, Event operations, Finance, Insights, Settings, Administration; see `VENEXA_NAVIGATION_ARCHITECTURE.md`; the page kicker and breadcrumb read the same list) and every item has its own icon from `svg-icon.component.html` (add a `@case` there for a new icon; the default is a bell). **Ctrl K** (or the search button in the header) opens a finder over the pages the person may open, built from the same menu list, so a new menu item is searchable automatically. The dashboard shows money cards (still to collect, overdue, quotes awaiting an answer) only to roles holding `payments.view` / `quotes.view`.
- **Master data** (`/settings/master-data`, `lookups.manage`): one tabbed screen for venues, time slots, food types, event types, lead sources and lost reasons (`MasterDataService`, `MASTER_LISTS` describes each list, so adding a list is a data change). Add, edit, **Retire** (hides it from pick lists and new bookings; old events keep the name) and Delete (refused with a message while events use it). The list calls use `?all=true` to include retired entries.
- **Standard roles (T23):** the Roles screen has **Add standard roles…** (a dialog of the six templates from `RolesService.templates`, ones whose name already exists shown disabled; one click makes the rest) and, in the role editor, **Start from a standard role** (`#roleTemplate`), which fills the ticks, and an empty name and description, without saving; any tick changed by hand clears the "Ticked as for …" note. `e2e-pw/roles.spec.ts` signs in as each template role and opens every page in its menu, so a page that needs a permission a template lacks fails there.
- **Access Log** (`/settings/audit`, `audit.view`): who changed which role, permission or user.
- Adding a permission is an API change first (`Authorization/Permissions.cs`); the UI then just names it.

### UI conventions found in the 2026-10-31 test pass

- Event cards (`event-card-compact`, `event-card-detailed`) show the year under the month only when it is not the current year.
- Chart text colours come from `theme.css` (`.apexcharts-*` rules), not from the chart options, so dark mode stays readable. Do not hard-code a dark legend colour in a component.
- Every route has a `title` (`Page · Venexa`); `@for` loops over days/venues/items track by a real key (`day.date`, `venue.venueId`), never the object itself (NG0956).
- After a successful save, reset the form in place and show the toast; do not `window.location.reload()` (it discards the toast). Show API errors with the text the API sends (`error.error`, or the first `errors` entry of a validation response).
- **Addresses have no `/admin` prefix** (dropped 05 Dec 2026): the staff screens sit at the top level (`#/dashboard`, `#/payments/event/:id`) because access is decided by role permissions, not the address. `shared/routes/routes.ts` matches `settings` before the empty-path screens; `app-routing.module.ts` redirects any old `#/admin/...` address (bookmarks, links already sent, an older API's setup links) to the same path without the prefix, keeping query values.
- Login loads permissions before navigating (`PermissionService.load()` then `homePath()`).

- Daily Report tabs ask the API for what they show (`ReportsService.getDailyquery(status, {when, from, to})`): the status tabs load upcoming events, History loads past ones, and the date-range Search is a server query, so no tab downloads the whole table.
- The API keeps no bump-in/bump-out times (the model fields are commented out), so the event dialogs have no such inputs. If they are wanted back it needs a column and DTO fields first.
- Calendar: today's column is marked (`cal-th-today`) and scrolled into view for the current month; other months start at day 1.

### Session renewal and paging

The API issues a 30-minute access token (kept in the `user` object in localStorage) and a rotating refresh token that the browser holds as an **HttpOnly cookie** for `/api/Login` only: no script can read it, so it is never stored here (the guard removes one left by an older build). Login, `Login/refresh` and `Login/logout` are called with `withCredentials: true`. `AuthInterceptor` answers a 401 by calling `Login/refresh` once (concurrent calls share it), saves the new access token and retries; if renewal fails it signs out. The route guard lets an expired access token through, because only the API can tell whether the cookie still works. `e2e-pw/flows.spec.ts` checks that the session renews from the cookie with nothing readable in storage. Long event lists should use `ReportsService.getEventsPage(status, page)`, which returns `{items, total}` from the API's `page`/`pageSize` and `X-Total-Count`.

### Editing the same event twice

**One booking edit dialog:** the Calendar and the Daily Report both open `<app-editevent [event] (saved) (cancelled)>` (`usermodule/editevent`), never a form of their own. It loads its own pick lists, shows the first day (not editable, as before) and an editable **Last day** (multi-day bookings), keeps the booking's `rowVersion` and sends it back so a save over someone else's change is refused (409), shows any refusal inside the dialog in the API's words and keeps what was typed (no reload, no success message on a failure), and locks Save while saving. Whether a save applies or waits for approval is the API's one rule (permission only, T18): the dialog loads `GET Events/{id}/edit-rule` (`CalenderService.editRule`) and shows its message above the buttons when the save will wait for approval (amber, and the button reads **Send for approval**) or when a request is already waiting; every save goes to `POST Events/{id}` and a 202 `{ pendingApproval }` answer is toasted as "Sent for approval". The screen never decides it by status or role (it used to send every Lost booking for approval, even an Admin's). A Confirmed booking is not edited there. The screen only closes the dialog and reloads its list on `(saved)`. Daily Query locks Save while saving and has an optional Last day. Any other screen that edits a booking should use this dialog. `e2e-pw/flows.spec.ts` ("editing a booking") covers both screens, the 409 and the double click. **Template method calls are not type-checked in this project:** removing a method a template still calls builds cleanly and breaks the page at run time, so run the whole e2e suite (the page checks catch it).

### Environments

`src/environments/environment.ts` (dev) and `environment.prod.ts` both hold only
`backendAPIURL`. Point the dev one at a local or staging API — pointing it at production
means `ng serve` creates and approves real bookings.

### Styling

There is no Bootstrap any more. The whole design system is one file, `src/assets/ui/theme.css` (loaded after `styles.scss`
in `angular.json`): colour tokens as CSS variables with light and dark values (`<html data-theme>`, falling back to the OS
setting; the header button stores the choice in localStorage), a small base reset, the app shell, and every component class.
All classes are prefixed `ui-`. Use them instead of inventing new ones; status colours are `--open`, `--tentative`,
`--confirmed` and `--lost`. Per-screen `.scss` files should use the variables (`var(--border)`), never hex colours, so dark
mode keeps working. Brand artwork is `src/assets/brand/` (a placeholder mark and favicon).

Pop-ups go through `ModalService` (`shared/services/modal.service.ts`, on the Angular CDK dialog): `open(template, {size})`,
`dismissAll()`, and the template receives the handle as `let-modal` (`modal.dismiss()`, `modal.close()`). Row menus use the
CDK menu (`cdkMenuTriggerFor`, `.ui-menu`). ng-select is still used for multi-selects and is themed in `theme.css`.
`theme.css` also has a preview page at `/assets/ui/preview.html`.

### Known issues, not yet fixed

- Dependency audit: 1 advisory after the Angular 22 upgrade — `xlsx` 0.18.5 (prototype pollution /
  ReDoS). The npm registry copy is abandoned; SheetJS publishes fixed builds only from their own CDN.
  It is the only finding in production dependencies.
- The app uses the `@angular/build:application` builder (esbuild). `outputPath.browser` is `""` so the production build
  still lands in `dist/cuba` rather than `dist/cuba/browser`.
- TypeScript 6 turns `strict` on by default; `tsconfig.base.json` sets `"strict": false` to keep the
  app's existing behaviour. Angular 22 made OnPush the default, so the update pinned every existing
  component to `ChangeDetectionStrategy.Eager`. Moving components to OnPush is a separate piece of work.
- `@ngx-translate` 18 has no `TranslateModule`: the pipe is imported directly in `SharedModule`, and
  `provideTranslateService` / `provideTranslateHttpLoader` are registered in `AppModule`.
- ESLint reports ~400 findings, almost all pre-existing style debt (`no-var`,
  `@angular-eslint/prefer-inject`) unrelated to the re-skin.
