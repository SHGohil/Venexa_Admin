# Venexa dashboard: API mapping and data definitions

*Phase 05 · 03 Dec 2026 · Code: `src/app/components/apps/admin/dashboard/` (`dashboard-data.service.ts` holds every call). No API, contract or calculation was changed; everything below was read from the API's source (`Venexa_API/Controllers`) before it was used.*

## 1. Widget → endpoint

| Widget | Endpoint (existing service method) | Permission | Shown to | Scoping by the API |
|---|---|---|---|---|
| KPI **Enquiries received**, **Confirmed bookings**, **Revenue billed** (selected period) | `GET Insights?from&to` ×2: the period and its comparison (`InsightsService.report`) | `reports.view` | reports.view holders | "Own" access → only the person's bookings and their money |
| KPI fallback **Bookings dated <year>** / **Confirmed bookings** | `GET Analytics?year` (`TodaysqueryService.getanalytics`) | `dashboard.view` | only people *without* reports.view (no standard role today) | "Own" → own bookings |
| KPI **Pending payments**; ledger **Payments overdue** (Accounts) | `GET Payments/outstanding` (`PaymentsService.outstanding`) | `payments.view` | payments.view holders | "Own" → own bookings |
| **Revenue** chart (3 / 6 / 12 months) | `GET Insights` for the 12 months to today, loaded once | `reports.view` | reports.view holders | as above |
| **Venue utilisation**, next 30 days | `GET Insights` for today…+29 days (`venueUse`) | `reports.view` | reports.view holders | venue use is all bookings (the API does not scope it) |
| Ledger **Events today**, overview sentence | `GET Reports?date` (`TodaysqueryService.getTodaysquerys`) | `reports.view` | reports.view holders | |
| **Upcoming events** | `GET Events/2/status?exact&from=today&to=+60d`, `GET Events/1/status?exact&when=upcoming` (`ReportsService.getDailyquery`) | `events.view` | events.view holders | "Own" → own bookings |
| **Recent enquiries** | the same tentative list plus `GET Events/0/status?exact&when=upcoming` | `events.view` | events.view holders | as above |
| Ledger **Follow-ups due / Overdue**; attention "overdue follow-ups" | `GET FollowUps/summary` | `followups.view` | followups.view holders | API's own scoping |
| **Next follow-up** column | `GET FollowUps?view=overdue|today|upcoming&pageSize=100` | `followups.view` | followups.view holders | |
| Attention: **setup steps** | `GET Setup/checklist` | `settings.manage` | | |
| Attention: **security alerts**, **background work failing** | `GET Audit/alerts?days=7`, `GET Audit/jobs` | `audit.view` | | |
| Attention: **quotes awaiting an answer** | `GET Quotes?status=Sent&pageSize=1` (the total only) | `quotes.view` | | |
| Attention: **payments overdue**, **holds lapsing** | from Payments/outstanding and the tentative list above (no extra call) | | | |
| **Booking dialog** (a row clicked) | the shared `<app-editevent>` (its own calls), or `GET Events/{id}` for the read-only view (`ReportsService.getEventdetails`) | `events.edit.*` / `events.view` | | |

A call is made only when the person holds its permission, so no request is refused (verified for five roles, see the validation report).

**Requests per visit (Admin):** 18 dashboard calls (plus `GET me` and the header's notifications), the same number as before this phase. `Analytics` is no longer called for reports.view holders; the comparison period's Insights call took its place. A period change makes 2 calls; switching 3/6/12 months makes none.

## 2. Data definitions (the API's, not recalculated)

| Figure | Definition | Source in the API |
|---|---|---|
| **Enquiries received** | Bookings created in the period (India days); bookings with no creation date count by event date | `InsightsController` cohort, `funnel.enquiries` |
| Status mix and "5 open · 1 tentative · 1 lost" | What those enquiries are now | `funnel.open/tentative/confirmed/lost` |
| **Confirmed bookings** | Enquiries received in the period that are now Confirmed; the percentage is the API's `conversionPercent` | `funnel.confirmed` |
| **Revenue billed** | Issued invoices dated in the period, **including GST** (invoice `Total` = subtotal + CGST/SGST/IGST + round-off), **less credit notes** dated in the period | `totalBilled` (sum of `months[].billed`) |
| **Collected** | Recorded payments received in the period **less refunds**; reversed payments excluded | `totalReceived` |
| **Pending payments** | Sum of `balance` over the API's outstanding list: what each booking still owes on its ledger | `PaymentOverview.OutstandingAsync` |
| **Overdue** | Sum of `overdue`: instalments past their due date after money received is applied in date order (the ledger's own rule, the same figure as the Payments screen) | same |
| Chart months | `months[]`: billed by invoice month, collected by received month; the current month is month to date | `InsightsController` money section |
| Venue utilisation | Booked venue-slots ÷ (days × active slots) per active venue; overall = Σ used ÷ Σ capacity of all venues | `venueUse` |

What the dashboard does **not** do: it never treats a booking's value (accepted quote or invoice "worth") as revenue; it never adds GST or removes it; it never counts a cancelled invoice (the API keeps only `Issued`); it never computes a balance.

## 3. Period filter

| Choice | Days | Compared with |
|---|---|---|
| Today | today | yesterday |
| This week | Monday → today | the same days of last week |
| This month (default) | 1st → today | the same days of last month (clamped: 31 Mar → 28/29 Feb) |
| This quarter | 1 Apr / 1 Jul / 1 Oct / 1 Jan → today | the same days of the previous quarter |
| This financial year | 1 April → today (April–March, as invoice numbering and Accounts Export use) | the same days of the previous financial year |
| Custom range | chosen, up to today, at most 366 days (the API's limit) | the equally long stretch just before |

- Days are the browser's local days sent as `yyyy-MM-dd`; the API reads them as India days, like every other screen.
- The filter changes the three period KPIs only. The chart is a month-by-month trend with its own 3/6/12 switch; Pending payments, the ledger, upcoming events and enquiries are "as of today" and say so.
- Requests go through `switchMap`: choosing a new period cancels the one in flight, so an older, slower answer can never replace a newer one (verified with a delayed response).
- The choice is remembered in this browser (`vx-dash-period`; a custom range is not).

**Comparisons shown:** enquiries (count, % or ±n when the earlier figure was 0) and revenue billed (%). **Deliberately not compared:** confirmed bookings, because older enquiries have had longer to convert, so the comparison would be biased; and pending payments, because the API keeps no history of balances.

## 4. Missing API capabilities (recorded for a separately approved backend task; nothing was worked around)

| # | Missing | Effect today | What would fix it |
|---|---|---|---|
| A1 | Event lists sorted by **creation date** with paging | Recent enquiries downloads every upcoming open and tentative booking to pick the 7 newest (P9) | `orderBy=created` on `Events/{status}/status` with `page`/`pageSize` |
| A2 | A **confirmation date** on bookings | "Bookings confirmed in this period" cannot be shown; the KPI is the period's enquiries that are now confirmed | Record when the status became Confirmed |
| A3 | **Weekly** money | The chart is monthly only | A `granularity=week` option on Insights |
| A4 | A **dashboard summary** endpoint | 18 calls per visit | One endpoint returning the counts the dashboard uses |
| A5 | **History of balances** | No trend on Pending payments | A daily snapshot of outstanding totals |
| A6 | An **event name** field | Rows show the event type ("Wedding Reception") as the title | A name column (decision 4 in the plan) |
| A7 | **Unassigned enquiries** count | Not shown (it could only be counted from the partial lists the page downloads, which would mislead) | A count on Insights or FollowUps/summary |
