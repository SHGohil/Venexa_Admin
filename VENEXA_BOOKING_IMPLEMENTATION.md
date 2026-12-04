# Venexa bookings and calendar: implementation

*Phase 07 · 04 Dec 2026 · Calendar: `VENEXA_CALENDAR_DESIGN.md` · Calls and rules: `VENEXA_BOOKING_WORKFLOW_MAPPING.md` · Availability: `VENEXA_AVAILABILITY_VALIDATION.md` · Tests: `VENEXA_BOOKING_UI_VALIDATION.md` · Screens: `prototype-review/phase07/`*

The brief listed `VENEXA_ENQUIRIES_IMPLEMENTATION.md` and `VENEXA_SALES_WORKFLOW_DESIGN.md`. Neither exists: Phase 06 was documented in `VENEXA_CRM_IMPLEMENTATION.md`. This phase worked from that document, the earlier phase documents, and the source of both repositories.

## 1. Scope

| Screen | Route | Work |
|---|---|---|
| Calendar | `/admin/calendar` | Rebuilt around three views (Month, Week, Agenda), hall filter, month summary, chosen-day panel, lapsed holds |
| Daily Report (the booking list) | `/admin/daily-report` | Status strip instead of five charts; search, hall, executive and order filters; inline date-range errors; booking table; load-failure state |
| Today's Events, Confirmed Events | `/admin/todays-events`, `/admin/confirmed-events` | Same booking table; empty states; pager |
| **Booking page** (new) | `/admin/bookings/:id` (`events.view`) | One page per booking, from existing endpoints |
| Booking dialog | `<app-editevent>` | Grouped fields, notes on the system |
| Hold panel | `<app-hold-info>` | Says "Hold lapsed" once the server's expiry has passed |
| Approvals | `/settings/approvals` | Table of pending requests; comparison dialog with Approve / Decline in the footer, house date format |
| Special dates | `/settings/specials` | Explains what a special date does |
| New Enquiry | `/admin/daily-query` | Accepts `?date=&venue=` from the calendar; a failed free-slot check now says so |

**Not changed:** the API, its contracts, every rule in `VENEXA_BOOKING_WORKFLOW_MAPPING.md` §1, the permission model, Move (`<app-move-booking>`) and Cancel (`<app-cancel-booking>`) internals, the payments ledger, print documents.

## 2. What changed, screen by screen

### Calendar
See `VENEXA_CALENDAR_DESIGN.md`. In short:
- Month, Week (names each booking) and Agenda (the phone's default) views, all from the same monthly API answer.
- A display-only hall filter, remembered on the device.
- A month summary counted from the API's statuses.
- A lapsed-hold state, never shown as a live hold.
- Special dates in champagne.
- The chosen-day panel, with **New enquiry on <day>**.
- Loading cut from nine of its own calls to five: the whole-year call, four unused lookup lists and a duplicate month request are gone.

### Booking list (Daily Report)
- **Year strip:** Total, Enquiries, On hold, Confirmed, Lost and a status bar, from the same Analytics answer the four radial charts and the donut drew. The chart configuration with fixed hex colours is gone. The strip is shown only to `dashboard.view` holders (Analytics needs it; the page itself needs `reports.view`).
- **Tabs:** Enquiries (was "Queries": `exact=true` status 0 is Open only), On hold, Confirmed, Lost, History. Same server queries.
- **Filters:**
  - **Find** (guest name, or 3+ digits of a phone), **Hall**, **Sales executive** (existing) and **Order** (soonest first / latest event first / newest enquiry first). They work over the rows the tab loaded, as the executive filter always did.
  - The date range is still a server search. Its mistakes are said beside the dates instead of in a pop-up, and a one-day range is now allowed: the server's `from`/`to` are inclusive, and the old "start and end cannot be the same" refusal had no reason behind it.
- **Count line:** "31 bookings from today on · filtered from 40".
- **Table** (`<app-booking-table>`, shared):
  - Columns: Date (weekday, multi-day "to …"), Guest and phone (as the API sends them), Event type and slots, Halls, Guests, Status, Owner (and the executive when different), **Details** → booking page.
  - Status shows the API's badge, plus "held until …", "Hold lapsed since …" or "Cancelled" (Lost with the reason "Booking cancelled"), and the days an enquiry or hold has been open.
  - Rows open the shared dialog (keyboard too). On phones each row is a card.
- **Paging:** 50 rows at a time ("Show 50 more"). A tab is still one download, as before.
- **States:** skeleton; "This list could not be loaded, so it is not known what is in it" with Try again (it used to stay as an empty list); three empty states (nothing matches the filters, nothing in the dates, nothing upcoming or past).
- **Export to Excel** now exports what is on screen: the tab after the filters, every matching row.

### Booking page (new)
- **Head:** guest, "Booking 1777 · Wedding Reception", **Payments and documents** (`payments.view`), **Edit booking** / **Request a change** (`events.edit.*`, not for Confirmed).
- **Status band:** the API's status (or Hold lapsed / Cancelled), dates (multi-day), halls and slots, owner and executive.
- **Notes:** the lapsed-hold note; the edit rule's message when a change waits for approval or a request is pending (with a link to Approvals).
- **Booking details:**
  - Guest and phone, event type, halls, slots, guests, menu, budget (if sent), lead source.
  - Lost reason (Lost only).
  - Entered and last changed, with who; comment.
- **The hold on this date** (Tentative): the existing hold panel (expiry, **Extend hold** for `holds.manage`, colleagues' holds on the same slot).
- **Money** (`payments.view` only):
  - Invoiced or quoted, received, still to pay, payment status, overdue, deposit held and refunded: all the ledger's own figures.
  - Invoices (`invoices.view`) as links.
- **Follow-ups:** the existing panel.
- **Actions:** Edit, Move to another date (existing component, `events.edit.direct`), Function sheet and Event operations (Confirmed, with their permissions), Ask the assistant, Calendar.
- **Cancellation:** the existing component (button for `events.cancel`, Cancelled card once done).
- **History:** `EventHistory/by-event`, newest first.
- **States:** skeleton; "This booking cannot be shown" for 403/404 (no pop-up: the booking is loaded with `skipGlobalErrorDialog`); "could not be loaded" with Try again; per-section failures say so.

### Booking dialog, hold panel, Approvals, Special dates
- Dialog:
  - Sections "Who", "The event" and "Hold, follow-ups and notes".
  - The move bar and owner bar on a soft ground.
  - Rule, error and read-only messages as `.ui-note`; `.ui-req` markers.
  - All `#ee-*` ids and `.ee-*` hooks kept.
- Hold panel: "Hold lapsed <time> (the booking goes back to Open on the server's next check)" instead of "Hold expires" in the past. The warning box is in the tentative tint.
- Approvals:
  - A table: guest, requested dates, halls and slots, requested status, requested by and when, Review.
  - Empty state.
  - The dialog is titled "Change requested: <guest>", uses `dd MMM yyyy` and sentence-case labels, and has Close, Decline and Approve in the footer.
- Special dates: one note on what the dates are for.

## 3. Files

**Created**
- `usermodule/booking-table/booking-table.component.{ts,html,scss}`
- `usermodule/booking-detail/booking-detail.component.{ts,html,scss}`
- `shared/services/booking-history.service.ts`: a read-only client for `EventHistory/by-event` and `Events/{id}` without the global dialog. It is a new file; no existing service changed.
- `e2e-pw/bookings.spec.ts`
- The five `VENEXA_*` documents of this phase

**Modified**
- `usermodule/calenderdates/*`, `dailyreport/*`, `todaysevents/*`, `confirmedevents/*`, `editevent/*` (template and styles), `hold-info/*` (template and styles), `changerequest/*` (template and styles), `specialdates/*` (template and styles)
- `addquery/addquery.component.ts` (prefill, failed-check note)
- `usermodule.module.ts` (two declarations), `admin.module.ts` (one route)
- `e2e-pw/a11y.spec.ts` (the cell label may say "hold lapsed"), `flows.spec.ts`, `people.spec.ts`, `sharing.spec.ts` (booking rows are `tr.bk-row`; the tests type the guest into **Find** first, since the list draws 50 rows at a time)
- `CLAUDE.md`, `VENEXA_UI_UX_PROGRESS.md`

**TypeScript changes beyond the plan's visual-only rule** (approved by this phase's brief, which asks for views, filters and a booking page built on existing APIs):
- **Calendar:** view, week and filter state; lapsed-hold check; unused calls removed; the hex colour helper removed.
- **Daily Report:** client-side filters and order; inline range errors; failure state; Analytics guarded; chart configuration removed.
- **New Enquiry:** URL prefill and the failed-check message.
- **New components:** the booking table and the booking page.

No business rule is implemented in any of them.

## 4. Missing API capabilities (not built; each needs an API change)

| # | Gap | Effect today |
|---|---|---|
| C1 | `Calenderview` groups events by first day only | A multi-day booking appears on its first day only in Month, Week and Agenda |
| C2 | No pending-approval flag or lost-reason name in the calendar payload | The calendar cannot show "awaiting approval" or tell a cancelled booking from a lost enquiry ("Lost or cancelled") |
| C3 | No server search or paging on the Daily Report tabs (`Events/{s}/status` without `page`) | Each tab is one download; search and paging are client-side |
| C4 | No list of active holds across halls with their expiry | Holds are listed through the On hold tab (which shows the expiry per row) |
| C5 | `EventHistory` stores the change type only (no field values) | The page lists what happened and who did it, not what changed |
| C6 | Slots have names, not clock times | No hour-by-hour day view |
| C7 | `GET Events/owners` makes one permission query per active user | The perf check's "30 or more database commands" limit can trip on New Enquiry as users grow (seen once in this phase's runs) |
| C8 | Older change requests have no requester or request date | Approvals shows "—" for them |

## 5. Known issues

- `EventCardDetailedComponent` is no longer used by any screen (still declared in `SharedModule`); `EventCardCompactComponent` remains on Notifications. Removing the dead card is a separate clean-up.
- Today's Events opens the read-only detail for everyone (unchanged behaviour); edits happen from the Daily Report, the Calendar or the booking page.
- The cancel and move dialogs were left as they are (already on the design system); their numbers come from the server.
- The Daily Report's filters reset when the tab changes (the executive filter always did).
