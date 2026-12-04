# Venexa dashboard: implementation

*Phase 05 · 03 Dec 2026 · Data: `VENEXA_DASHBOARD_API_MAPPING.md` · Tests: `VENEXA_DASHBOARD_VALIDATION.md` · Review: `VENEXA_DASHBOARD_UI_REVIEW.md` · Screens: `prototype-review/phase05/`*

## 1. Where it started

The approved prototype (Phase 00) was already the live dashboard on real APIs, restyled onto the design system in Phase 02 and given motion in Phase 03. Phase 05 hardened it: definitions checked against the API source, a real period filter, a way into each booking, honest error states, and a maintainable structure.

## 2. What changed

| Area | Before | After |
|---|---|---|
| "Total enquiries" | `Analytics`: bookings whose **event date** is in this calendar year, labelled as enquiries | **Enquiries received** in the chosen period (creation date), from Insights, with a comparison. People without reports.view keep the year figure, labelled truthfully: "Bookings dated 2026" |
| "Total revenue" | **Cash received** over 12 months, labelled revenue | **Revenue billed** (invoices incl. GST, less credit notes) for the period, compared, with **collected** shown separately underneath |
| Revenue trend arrow | Last full month vs the month before, whatever the page showed | The KPI's own period vs the same days of the previous period (two real Insights calls) |
| Date filter | None (only the chart's 3/6/12 months) | Today · This week · This month · This quarter · This financial year · Custom range, with the exact days and the comparison days stated under it |
| Upcoming events, enquiries | Not clickable | A row opens the booking in the **same dialog the Daily Report uses** (edit form, or read-only detail for people who may not edit); saving refreshes the lists and figures |
| Enquiries table | No enquiry date | **Received** column; "Unassigned" instead of a dash; phones show a compact card (customer, event, date, status, next follow-up) |
| Failed loads | Bookings failing showed "Nothing booked in the next 60 days"; KPIs vanished | Each widget says what failed and offers **Try again**; nothing pretends to be empty |
| Venue utilisation | "across 5 venues" while listing the top 5 of 8 | "across 8 venues (busiest 5 shown)" |
| Chart on theme switch | Kept the old theme's colours | Rebuilds with the new theme's tokens |
| Code | One 544-line component | A data service (signals), six section components (OnPush, standalone), a models file, a shared formatter |
| Formatter | `formatValue` inside the dashboard | `shared/utils/format.ts` (`formatValue`, `plural`), en-IN grouping, ₹ in lakh / crore |

Unchanged on purpose: the layout and visual direction of the approved prototype, the welcome and ledger, needs-attention rules, venue utilisation, the motion (count-up, reveal, chart morph), and every permission gate.

## 3. Structure

```
dashboard/
  dashboard.component.{ts,html,scss}   page: welcome, period bar, layout, booking dialog (Eager, like the app; styles shared, db- prefixed)
  dashboard-data.service.ts            every call, one signal per widget (Load<T>: loading | ready | error), KPIs and attention as computed()
  dashboard.models.ts                  types, date helpers, resolvePeriod(), change()
  count-up.directive.ts                unchanged behaviour; formatter moved out
  sections/
    dash-kpis         the KPI cards from ready-made Kpi objects (loading, error + retry, ready)
    dash-revenue      chart and its 3/6/12 switch (in-place morph; rebuild on theme change)
    dash-upcoming     next 60 days; title button stretched over the row
    dash-enquiries    newest open and tentative enquiries with the next follow-up
    dash-attention    the attention list
    dash-utilisation  next 30 days
shared/utils/format.ts                 formatValue(), plural()
```

- **Subscriptions:** every request is tied to the page with `takeUntilDestroyed`; the period stream uses `switchMap`, so changes cancel stale requests. The service is provided by the page, so it is created and destroyed with it.
- **Change detection:** the sections are OnPush with signal inputs; the page stays Eager (the project's convention, and the booking dialog's details arrive outside signals).
- **Duplicate requests:** none. The tentative list feeds Upcoming, Enquiries and "holds lapsing"; the 12-month report is sliced for 3/6/12; a period is fetched again only when its days change or after an error.

## 4. Role behaviour

Sections follow permissions exactly as before (each widget only when its endpoint's permission is held); the API scopes the data itself. Added: when a person's reports.view or events.view is **own**, the period line says "your own bookings only", so a sales executive knows the figures are theirs.

| Standard role | Sees |
|---|---|
| Admin, Sales Manager | Everything: 4 KPIs, period, revenue, attention, upcoming, utilisation, enquiries with follow-ups |
| Sales Executive (own) | The same sections, every figure limited to their own bookings |
| Accounts | 4 KPIs, revenue, upcoming, utilisation, enquiries **without** follow-ups; the ledger shows **Payments overdue** instead of follow-ups |
| E2E seller (custom) | 3 KPIs (no payments), period, revenue, upcoming, utilisation, enquiries with follow-ups |
| Operations, Floor staff | No `dashboard.view`: they land on Confirmed Events / Calendar, as before. Giving them a dashboard is a permission decision, not made here. |

## 5. Files

**New:** `dashboard/dashboard-data.service.ts`, `dashboard/dashboard.models.ts`, `dashboard/sections/dash-{kpis,revenue,upcoming,enquiries,attention,utilisation}.component.{ts,html}`, `shared/utils/format.ts`.
**Changed:** `dashboard/dashboard.component.{ts,html,scss}`, `dashboard/count-up.directive.ts` (imports the formatter), `admin/admin.module.ts` (imports the six sections).
**Not changed:** any API, service, route, guard, permission, the booking dialog, or other pages.

## 6. Decisions taken (open to review)

1. **Financial year April–March** for "This financial year" (decision 5 in the plan), matching invoice numbering and Accounts Export.
2. **Default period: This month.**
3. **Event type as the event title** (decision 4): the model has no event name.
4. **No API changes** (decision 6): seven missing capabilities are listed in the API mapping §4.
5. The welcome button reads **New enquiry**, as the menu and its page do (it said "Create enquiry").
