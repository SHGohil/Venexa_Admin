# Venexa bookings: workflow and API mapping

*Phase 07 · 04 Dec 2026 · Companion to `VENEXA_BOOKING_IMPLEMENTATION.md`. Every call below existed before this phase; no endpoint, contract, rule or permission was changed. Sources: `Venexa_API/CLAUDE.md` and the controllers named.*

## 1. The rules the screens must respect (API side, unchanged)

| Rule | Where it lives | What the screens do |
|---|---|---|
| Statuses: `0` Open (enquiry), `1` Tentative (hold), `2` Confirmed, `3` Lost | `Events.EventStatusId` | Show them as sent; the only derived view state is "hold lapsed" (below) |
| **Only a Confirmed booking takes a slot.** A clash is venue **and** slot on the same day | `Bookings` (derived, primary key), `BookingConflicts`, 409 on save | Never say a day is free. The calendar says "a blank day only means nothing is recorded"; free slots are asked of `EventTimes/available` on the enquiry form |
| A hold warns, never blocks. `HoldExpiresAt` is set when a booking becomes Tentative; a sweep (every 15 min) returns lapsed holds to Open | `Service/Holds`, `HoldExpiryProcessor` | Compare the server's `holdExpiresAt` (UTC, `Z`) with the clock only to avoid showing a lapsed hold as live; never compute an expiry |
| Edit applies or waits for approval by **permission** only (`events.edit.direct` / `events.edit.request`) | `EditApproval`, `GET Events/{id}/edit-rule`, `POST Events/{id}` (204 or 202) | Show the edit-rule message; the button reads "Send for approval" / "Request a change" when it will wait |
| Approving a request re-checks conflicts; declining never touches the booking | `POST EventChangeRequests/{id}` | Approve and Decline in the comparison dialog, `changerequests.decide` only |
| Cancelling makes the booking Lost with the reason "Booking cancelled" and releases its halls; money is handled as documents | `BookingCancellations` | The booking table and page say **Cancelled** for that reason; the calendar (whose payload has only the reason id) keys it "Lost or cancelled" |
| Own scope (`events.view` Own) is enforced on event, report, history and change-request endpoints; the calendar deliberately shows everyone's bookings (phone and budget only for one's own) | `EventVisibility` | The booking page treats 403/404 as "cannot be shown"; no screen hides or reveals more than the API sends |

## 2. Screens → endpoints

| Screen | Call | Permission (API) | Notes |
|---|---|---|---|
| **Calendar** month / agenda | `GET Calenderview/{year}/{month}` | `calendar.view` | One call per month shown. Hall filter and summary are drawn from it |
| Calendar week | the same, once or twice (a week across a month end) | `calendar.view` | |
| Calendar day panel | `GET Eventdetailsforcalender/0?date=` | `calendar.view` | Unchanged |
| Calendar special dates | `GET SpecialDates` | `calendar.view` | Unchanged |
| ~~Calendar on load~~ | ~~`GET Calenderview/{year}`, venues, types, statuses, food types~~ | | **Removed:** the whole year and four lists loaded for a form the screen no longer has |
| **Daily Report** tabs | `GET Events/{0,1,2,3}/status?exact=true&when=upcoming|past` | `reports.view` | Unchanged; tab 0 with `exact=true` is Open enquiries only (now labelled "Enquiries") |
| Daily Report date search | the same with `from`/`to` | `reports.view` | Unchanged; one-day ranges now allowed (inclusive on the server) |
| Daily Report year strip | `GET Analytics?year=` | `dashboard.view` | Was four radial charts and a donut of the same numbers. Now asked only when the person holds `dashboard.view` (the page itself needs `reports.view`; without the check such a role got a "Not allowed" pop-up) |
| Today's Events | `GET Reports?date=` (`TodaysqueryService`) | `reports.view` | Unchanged |
| Confirmed Events | `GET Events/2/status?page&pageSize` | `events.view` | Unchanged paging ("Show more") |
| **Booking page** `/admin/bookings/:id` (new route) | `GET Events/{id}` | `events.view` (route guard and API) | 403/404 → "This booking cannot be shown" |
| | `GET Events/{id}/edit-rule` | `events.view` | Pending-approval and approval-needed message |
| | `GET EventHistory/by-event/{id}` (new read-only client `BookingHistoryService`) | `events.view` (Own enforced) | 404 means no history |
| | `GET Payments/event/{id}` | `payments.view` (asked only then) | Billed/quoted, received, balance, overdue, status: the ledger's own figures |
| | `GET Invoices?eventId=` | `invoices.view` (asked only then) | |
| | `GET Cancellations/event/{id}` (inside `<app-cancel-booking>`) | `events.view` | 204 = not cancelled |
| | `GET Events/holds` (inside `<app-hold-info>`) | `availability.view` (component checks) | Others' holds on the same venue, slot and day |
| | `GET FollowUps/event/{id}` (inside `<app-event-followups>`) | `followups.view` (page checks) | |
| Booking dialog (`<app-editevent>`) | unchanged | | Same component on Calendar, Daily Report, booking page |
| Move (`<app-move-booking>`) | `PostponeService.preview` / `move` | `events.edit.direct` (component checks) | Unchanged |
| **Approvals** | `GET EventChangeRequests?status=pending`, `GET Events/{id}`, `POST EventChangeRequests/{id}` | `changerequests.view` / `.decide` | Unchanged; list became a table |
| New Enquiry from the calendar | `/admin/daily-query?date=&venue=` then the form's own `EventTimes/available` | `events.create` | The link only fills the form; the server still answers which slots are free |

## 3. Workflow walk-through

| Workflow | How it runs now | Rule kept |
|---|---|---|
| Find what is on a day | Calendar → pick a day → day panel (day before, the day, day after) | Lists come from the server |
| Start an enquiry for a day | Day panel → **New enquiry on 04 Dec** → form with the date (and venue, from `?venue=`) filled | Free slots asked of the server; a failed check now says "could not check" instead of offering every slot as free |
| Open a booking | Calendar cell or chip, agenda row, Daily Report / Today / Confirmed row → shared dialog; **Details** → booking page | One dialog for every screen |
| Edit | Dialog or booking page **Edit booking** / **Request a change** | Edit rule from the API; 409 shown in the dialog |
| Hold, extend | Booking page "The hold on this date" or the dialog's hold panel → **Extend hold** (`holds.manage`) | Server sets the new expiry |
| Change date | **Move to another date…** (booking page, dialog) | Preview from the server, reason required |
| Approve or decline | Approvals → **Review** → comparison → Approve / Decline | Server re-checks conflicts |
| Cancel | Booking page **Cancel booking…** (`events.cancel`); also on the payments page as before | Figures from `CancellationsService.preview`; reason required |
| Refunds | Shown on the booking page's Money panel (refunded so far, deposit held) and recorded on the ledger page | No refund calculation in the browser |
