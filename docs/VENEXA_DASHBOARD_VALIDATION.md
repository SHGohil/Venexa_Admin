# Venexa dashboard: validation

*Phase 05 · 03 Dec 2026 · Chrome (installed) via Playwright against `ng serve` (preview configuration) → a throwaway API on port 5097 over `VenexaPreview`, a copy of the local database. The owner's API (5096) was not touched. Screens: `prototype-review/phase05/`.*

## 1. Summary

| Check | Result |
|---|---|
| Dashboard validation script (`dashval.mjs`): figures vs API, filters, states, links, roles, widths, themes, motion | **89 / 89 passed**, no console or page errors (final code) |
| Shell checks (`shell.mjs`) incl. "sign-in lands on the dashboard" | **52 / 52** |
| e2e suite (all specs but `perf`) | **127 passed, 5 failed**: none in a dashboard, page, accessibility, role or setup test; causes below |
| ESLint on the dashboard and `shared/utils` | 2 findings, both on `DashboardComponent` and both present at `HEAD` (Eager, NgModule); none new |
| Production build | Passes (built to a scratch folder only, never served) |

## 2. Figures against the API (Admin)

For each period the script read what the page asked for and fetched the **same endpoints itself**, then compared the exact figures (from the cards' accessible labels, which carry ₹ in full):

| Period | Days asked / compared | Enquiries | Confirmed | Billed / collected | Trend direction |
|---|---|---|---|---|---|
| Today | 03 Dec / 02 Dec | 13 = API | 8 = API | ₹2,24,200 / ₹70,800 = API | Up (13 vs 2) ✓ |
| This week | 30 Nov–03 Dec / 23–26 Nov | 18 = API | 10 = API | ₹7,04,350 / ₹70,800 = API | Up ✓ |
| This month | 01–03 Dec / 01–03 Nov | 16 = API | 9 = API | ₹7,04,350 / ₹70,800 = API | Up (+16, earlier 0) ✓ |
| This quarter | 01 Oct–03 Dec / 01 Jul–03 Sep | 34 = API | 18 = API | ₹21,72,050 / ₹13,32,666 = API | Up ✓ |
| This financial year | 01 Apr–03 Dec 2026 / 01 Apr–03 Dec 2025 | 34 = API | 18 = API | ₹44,18,125 / ₹33,36,407 = API | Down (34 vs 652) ✓ |
| Custom (30 days) | chosen / the 30 days before | = API | | = API | |

The expected dates were worked out independently in the test (weeks from Monday, financial year from 1 April, month-end clamping), not taken from the app.

Also matched exactly:

- **Pending payments:** ₹57,82,968 across 15 bookings, ₹8,28,140 overdue, the sums of `Payments/outstanding`.
- **Ledger:** follow-ups due 17 and overdue 0, from `FollowUps/summary`.
- **Upcoming events:** the API's next five dated confirmed or tentative bookings within 60 days, in date order.
- **Revenue card:** the 6-month and 12-month billed and collected totals are the sums of the API's months; switching to 12M keeps the same chart, which morphs and doesn't redraw.

## 3. Behaviour

| Area | Checked | Result |
|---|---|---|
| Default period | This month on first visit | Pass |
| Race | FY (answer delayed 2.5s) then Today at once: Today's figures stay, the late FY answer is dropped | Pass |
| Remembered | The period survives a reload | Pass |
| Custom range | End before start, and more than 366 days, are refused on the page; a valid range matches the API | Pass |
| Loading | Skeletons in Upcoming and Enquiries while bookings load (delayed 1.8s) | Pass |
| Failure | Insights failing (500): KPI cards and the chart say so with **Try again**, no figures shown, no pop-up; retry recovers both | Pass |
| Failure | Bookings failing: Upcoming and Enquiries say "could not be loaded" (not "Nothing booked"); the global server-error pop-up appears as on every screen; Try again recovers | Pass |
| Empty | No bookings, no money: "Nothing booked in the next 60 days", "No open enquiries", "No money billed or collected yet", "0" enquiries with no mix bar | Pass |
| Opening a booking | An upcoming row opens the booking dialog; Esc closes it; Tab to an enquiry's name and Enter opens **that** booking | Pass |
| Links | Pending payments → Payments; Enquiries → Daily Report; Follow-ups; Calendar; the first attention item → Payments | Pass |
| Theme | Dark surfaces and the chart in dark; switching theme on the page recolours the chart (#7EC0C0 → #174B50) | Pass |
| Reduced motion | KPI figures appear at once (no count-up), no card entrance animation | Pass |

## 4. Roles

| Role | Refused calls | Sections = permissions | Enquiries = API for this person | "Own bookings only" note |
|---|---|---|---|---|
| E2E seller (custom) | none | 3 KPIs, period, revenue, upcoming, utilisation, enquiries + follow-ups ✓ | 16 ✓ | not shown ✓ |
| Sales Manager | none | everything ✓ | 16 ✓ | not shown ✓ |
| Sales Executive (own) | none | everything; no enquiries of their own, so the empty state ✓ | 0 ✓ (API scoped) | **shown** ✓ |
| Accounts | none | 4 KPIs, revenue, upcoming, utilisation, enquiries without follow-ups ✓ | 16 ✓ | not shown ✓ |
| Admin | none | everything ✓ | all periods ✓ | not shown ✓ |

Operations, Floor staff and the viewer hold no `dashboard.view`; the Phase 04 shell checks confirm they land on their own home pages.

## 5. Widths

| Width | Sideways scroll | Clipped text | KPI columns | Chart | Other |
|---|---|---|---|---|---|
| 1440 | 0 | none | 4 | drawn | |
| 1280 | 0 | none | 4 | drawn | |
| 1024 | 0 | none | 2 | drawn | Status badge on the right of each upcoming row ✓ |
| 768 | 0 | none | 2 | drawn | Badge on the right ✓ |
| 390 | 0 | none | 2 | drawn | Period and welcome buttons ≥ 40px tall; short period labels with full accessible names; enquiries as compact cards |
| 360 | 0 | none | 2 | drawn | as 390 |

## 6. e2e failures (not caused by this phase)

| Test | Cause | Status |
|---|---|---|
| `credit.spec` goodwill credit | Calls `http://localhost:5096` directly (the owner's API) | Pre-existing; unchanged |
| `documents.spec` agreement signing, `flows.spec` customer pays / floor team task, `people.spec` cancelling | Booking clashes from many runs on one database in one day ("Venue already booked on 03-Dec-2026") | The same four passed on a fresh database copy in Phase 04. **Not re-run on a fresh copy this phase.** None of them opens the dashboard. |

## 7. Not tested

- Safari and Firefox; screen readers (names, roles and states were checked programmatically).
- `perf.spec.ts` (needs the owner's pilot data set).
- A role without reports.view but with dashboard.view (no standard role has that combination). The fallback "Bookings dated <year>" cards were reviewed in code only.
- The booking dialog's own behaviour (save, 409, approval) is the shared component's and is covered by `flows.spec` ("editing a booking"), which passed.
