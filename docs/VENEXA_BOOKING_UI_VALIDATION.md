# Venexa bookings and calendar: UI validation

*Phase 07 · 04 Dec 2026. Two environments, both throwaway:*
- *`run-e2e.ps1`: a fresh copy of the local database, the API on 5096, the built app on 4200.*
- *The review stack: the dev server on 4300 (temporary `preview` configuration) and the API on 5097 over `VenexaPreview`.*

*The owner's database and API were not touched. Nothing here was run against production. Screens and the sweep data are in `prototype-review/phase07/`.*

## 1. Automated suite

| Run | Scope | Result |
|---|---|---|
| 1 | Full suite, fresh database (before the sweep fixes) | 130 / 133. Failures: (a) `flows` session renewal; (b) `roles` Sales Manager, a skeleton still showing on Confirmed Events after 15 s; (c) `perf`, `GET Events/owners` 33 database commands (limit 30). The run took 12.4 min (normally about 6), consistent with the server-wide stalls recorded in earlier phases |
| 2 | Full suite, fresh database, with the fixes and the new `bookings.spec` | **138 / 138 passed** (5.6 min): the three failures of run 1 passed unchanged, and the five new tests passed |
| 3 | `bookings flows people sharing a11y pages roles` after the strict-equality and spacing edits | 118 / 119. `a11y` light: the Daily Report's **disabled** "Export to Excel" (white on #93abad, 2.42:1) when the list was empty at that moment. Fixed by showing Export only when there are rows |
| 4 | Full suite after that fix and the order fix (§2 #11) | 137 / 138. `flows` "the session renews itself …" failed again (twice in four runs) |

New tests (`e2e-pw/bookings.spec.ts`):
1. The booking page shows a booking (title, details, history "Created") and opens the shared dialog.
2. The Daily Report finds a booking by name, and **Details** opens its page.
3. Someone with `events.view` limited to their own bookings opening another's sees "This booking cannot be shown" and **no pop-up**.
4. Week and Agenda views show a booking by name and open it.
5. A chosen day's **New enquiry on …** fills the date, and choosing a venue asks `EventTimes/available`.

Changed tests:
- `a11y.spec`: the cell label may also be "hold lapsed".
- `flows`, `people`, `sharing`: booking rows are `tr.bk-row`, and the tests type the guest into **Find** first, since the list draws 50 rows at a time.

## 2. Brief's test list

| # | Workflow | Executed how | Result |
|---|---|---|---|
| 1 | Calendar loads | e2e `flows` (calendar tests), `a11y`, `bookings`; sweep | Pass |
| 2 | Month, week, day views | Month and Week: sweep + `bookings` #4; Agenda: sweep + `bookings` #4; Day: the chosen-day panel (`flows` "the Calendar opens the same dialog") | Pass |
| 3 | Previous and next | `flows` "month arrows cross into the next and previous year"; week arrows by hand on the review stack | Pass |
| 4 | Today shortcut | Script (`checks7.cjs`): Month two steps on then Today → "December 2026"; Week next, two back, Today → "30 Nov – 06 Dec 2026" | Pass |
| 5 | Hall filter | Script: hiding a hall removes its row (9 → 8 rows), remembered after reload, the last hall cannot be hidden, Show all halls restores all | Pass |
| 6 | Booking events show correct information | Script: the month summary equals a count of the API's own `Calenderview/2026/12` answer (10 confirmed, 4 on hold, 6 enquiries, 0 lost) | Pass |
| 7 | Event details open | e2e (calendar cell → day panel → dialog; week chip; agenda row) | Pass |
| 8 | Responsive calendar | Sweep: 6 widths + dark, 0 overflow; Agenda default ≤700px | Pass |
| 9 | Booking list loads | e2e `pages`, `flows`, sweep | Pass |
| 10 | Search and filters | `bookings` #2 (Find); script: hall filter keeps only that hall (31 → 5, every row shows it), executive filter (31 → 2), missing date said beside the dates with no pop-up, a one-day range searched | Pass |
| 11 | Sorting and pagination | Script: Order changes the first row (04 Dec 2026 / 18 May 2028); History "Show 50 more" 50 → 100; Confirmed Events "Show more" (server paging) 50 → 100. **Found and fixed:** after clearing the executive filter, "Soonest first" showed the server's order (a pre-existing behaviour of that filter); the order is now always applied | Pass after fix |
| 12 | Booking creation | e2e `flows` "a new enquiry is saved", `people` "Daily Query can give a new enquiry to someone else" | Pass |
| 13 | Booking editing | e2e `flows` "editing a booking" (Daily Report and Calendar, 409, double click), `people` owner change | Pass |
| 14 | Booking detail page | `bookings` #1, #2; sweep (confirmed and held, 6 widths, dark) | Pass |
| 15 | Actions respect permissions | Role walk (§4); `bookings` #3 | Pass |
| 16 | Availability uses the backend | `bookings` #5; `a11y` "(booked)" slots | Pass |
| 17 | Hall availability displayed | Calendar month and week by hall; a blank cell is never called free | Pass (design rule, §3 of `VENEXA_AVAILABILITY_VALIDATION.md`) |
| 18 | Date holds displayed | List, agenda, week, booking page | Pass |
| 19 | Expired holds not shown as active | Back-dated hold on the review copy (`VENEXA_AVAILABILITY_VALIDATION.md` #7) | Pass |
| 20 | Hold creation and release | Creation: saving as Tentative (existing dialog). Extend: executed on the booking page (#8 there). **Release: no such action exists** | Pass / n/a |
| 21 | Overlapping attempts handled | `flows` 409 test; `postpone` refused date | Pass |
| 22 | Approval requests | `sharing` "sent for approval" | Pass |
| 23 | Approval history | The booking page's History shows each change type (e.g. "Hold extended"); there is no separate approval-history endpoint | Partial (C5) |
| 24 | Date-change requests | `postpone` (move with preview and reason) | Pass |
| 25 | Cancellation workflow | `people` "cancelling a booking" | Pass |
| 26 | Refund information | Booking page Money (refunded, deposit held) from the ledger; refunds themselves are recorded on the ledger page (Phase 08) | Pass (display only) |
| 27 | Daily booking report | e2e `pages`, `flows`, `people`, `sharing`; sweep | Pass |
| 28 | Financial information respects permissions | Role walk: Money only for roles with `payments.view` (Sales Manager, Accounts); not for Sales Executive, Operations or the approval seller | Pass |
| 29 | Loading, empty, error states | Seen on screen: skeletons, "No bookings match" (filters), the month agenda's empty state, "This booking cannot be shown" (own scope, `bookings` #3), lapsed hold. The "could not be loaded" notes (Daily Report list, week, booking page sections) were **reviewed in code only**: no failure was forced with a stopped server | Partial |
| 30 | No unexpected console errors | Sweep: 88 views, 0 script or console errors; e2e `watch` | Pass |
| 31 | Responsive layouts | Sweep (§3) | Pass |
| 32 | Existing automated tests pass | §1 | Pass (138 / 138) |

## 3. Responsive and theme sweep

`prototype-review/phase07/sweep7.cjs`. 11 views × 6 widths in light, plus 1440 and 390 in dark, as Admin. The 11 views: Calendar month, week and agenda; Daily Report; Today's Events; Confirmed Events; booking page (confirmed and held); Approvals; Special dates; New Enquiry from the calendar.

| Check | Result |
|---|---|
| Sideways overflow | **0** of 88 views |
| Failed API calls | 0 |
| Script or console errors | 0 |
| Error pop-ups | 0 |

The month grid and the week scroll inside their card below about 1300px and 1100px, with the hall column pinned (by design). Phones start on Agenda.

## 4. Role walk

The same 11 views, signed in as each standard role in the preview data.

| Role | Opens | Redirected (no permission) | Pop-ups | Notes |
|---|---|---|---|---|
| Sales Executive (own) | Calendar ×3, Daily Report, Today, Confirmed, Approvals, Specials, New Enquiry | — | **0 after the fix** | Before the fix: opening another seller's booking showed the page message **and** the global error pop-up. Now the page loads it without the global dialog |
| Sales Manager | all 11 | — | 0 | Money, Cancel, Edit (on the held booking) shown |
| Accounts | Calendar, lists, booking pages, Specials | Approvals, New Enquiry | 0 | Money shown; no Edit, no Cancel |
| Operations | Calendar, Confirmed, booking pages, Specials | Daily Report, Today, Approvals, New Enquiry | 0 | No Money |
| Floor staff | Calendar, Specials | the rest | 0 | |
| Calendar only (`e2e_viewer`) | Calendar, Specials | the rest | 0 | |
| Seller whose edits need approval | all 11 | — | 0 | "Request a change" on the held booking |

## 5. Lint and build

- ESLint on the changed folders: **133 findings before, 128 after**. The four left in the two new components are the project-wide Eager change detection and non-standalone pattern that every existing component follows (`CLAUDE.md`). The strict-equality findings in the new templates were fixed.
- Production build passes.

## 6. The session-renewal test

It failed in runs 1 and 4 and passed in 2 and 3. Cause, from the test and the failure state:
- The test breaks the stored token, then `page.goto('/#/admin/customers')`. That only changes the hash of an app already loaded, so `waitForLoadState('networkidle')` can resolve before the Customers screen has made its first call.
- The test then read the token once. When the 401 → `Login/refresh` round trip had not finished yet, the token was still the broken one, with no redirect to sign-in and no pop-up (exactly the failure state seen).
- Nothing in this phase touches sign-in, the interceptor or Customers.

**Fix (test only):** wait for the token to change (`expect.poll`, 15 s), then check there was no sign-out and no pop-up.

Confirmation runs: see §7.

## 7. Final runs

| Run | Scope | Result |
|---|---|---|
| 5 | `flows` (fresh database) with the renewal fix | 14 / 14 (50.8 s) |
| 6 | `flows` again (fresh database) | 14 / 14 (1.4 min) |
| Build | `ng build --configuration production` | Passes |

**Net:** every spec passed on the final code. The last full suite (run 4) was 137 / 138; its one failure is the renewal test above, which then passed twice. The only change since run 4 is that test (a test-only change), so the full suite was not repeated.
