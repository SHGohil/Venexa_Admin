# Venexa Phase 11: Business reports and analytics UI/UX report

*05 Dec 2026. This phase covered the reporting and analytics screens.*

*No backend, API contract, schema, migration or calculation was changed. No endpoint, filter or figure was invented: every number on the page is the API's (`GET api/Insights`, `GET api/Insights/filters`), and the page only arranges, sorts and draws it.*

**How claims are marked**

| Label | Meaning |
|---|---|
| **Verified** | A passing e2e test, or a scripted browser check against the API |
| **Code-reviewed** | Read and reasoned about, not exercised |
| **Not verified** | Not checked |

## 1. Report inventory (discovered)

| Screen | Route | Menu | API | Status |
|---|---|---|---|---|
| **Business reports** | `/admin/insights` | Insights | `GET api/Insights`, `GET api/Insights/filters` | **Transformed this phase** |
| Dashboard money and KPI cards | `/admin/dashboard` | Dashboard | `api/Insights` (last 12 months), dashboard calls | Phase 05; unchanged |
| Daily Report (year strip, status tabs) | `/admin/daily-report` | Sales | `Reports/*` | Phase 07; unchanged |
| Cancellations report | `/admin/cancellations` | Finance | `Cancellations` | Phase 08; reviewed, unchanged |
| Payments (dues list) | `/admin/payments` | Finance | `Payments` | Phase 08; unchanged |
| Accounts Export (Tally and GST spreadsheets) | `/admin/accounting` | Finance | `Accounting` | Phase 08; unchanged |
| Notifications | `/admin/notification` | Insights | notifications | An activity feed, not a report; reviewed, unchanged |

**There is only one analytics screen: Business reports.** The others are lists or exports, already redesigned in earlier phases.

The API has **no** endpoints for:
- room-level utilisation (only venue and time slot);
- event-type or booking-status trends over time;
- follow-up performance;
- tax summaries beyond the Accounts Export spreadsheets;
- payment-method breakdowns.

None of these was simulated (§7).

## 2. What the API's figures mean (read from `InsightsController.cs`)

The page now labels each figure with exactly this:

| Figure | Definition | Time frame |
|---|---|---|
| Enquiries, confirmed, lost, open, tentative, conversion | Enquiries **created** in the period (or, with no created date, whose event date is in it). The status is today's. Conversion is the share now Confirmed. | Chosen period |
| Value of those confirmed, average per booking | For the confirmed ones: live invoices less credit notes, else the accepted quote. The event date doesn't matter. | Chosen period (by enquiry) |
| Invoiced | Issued invoices (incl. GST) **by invoice date**, less credit notes **in the month they were issued**. Cancelled invoices are excluded. | Chosen period (by calendar) |
| Received | Payments **by date received**, less refunds. **Security deposits are excluded.** | Chosen period (by calendar) |
| Venue use / slot use | Venue, date and slot rows held by **confirmed** bookings, out of active slots × days. The executive filter does **not** apply. | Chosen period |
| Overdue now | Unpaid instalments past due (the ledger's rule; the same figure as the dashboard and Payments) | **As of today** |
| Confirmed in the next 90 days | Confirmed events dated today to today + 90, with guests and value | **From today** |
| Money expected in | Each booking's unpaid instalments by month; an unplanned balance falls in the event's month | **From today** (can run years ahead) |

A period may be up to **366 days**. A longer or backwards period is refused by the API with a message, which the page shows.

## 3. Issues found in the old screen

1. **Mixed time frames, unlabelled.** "Overdue now" sat among period figures in one card row. "Money and next quarter" mixed period money with from-today forecasts, and its "Money expected in" list ran to **Sep 2028**, not a quarter.
2. **Two money measures.** "Billed ₹56.7 L" and "Revenue ₹96.5 L" (Sources) looked contradictory, with no explanation. They measure different things (§2).
3. **Hidden definitions.** "Collected" didn't say refunds were netted and deposits left out. "Billed" didn't say credit notes were netted.
4. **No trend view.** Money by month was a 12-row table only.
5. **Weak filters.** Quick periods weren't shown as selected; there was no last month, this week, financial year or reset. It wasn't said that venue and slot use ignore the executive filter.
6. **Tables couldn't be sorted.**
7. **Funnel bars without a whole.** Four separate bars made it hard to see the parts of one total.

## 4. What changed

All **implemented**; verification is in §8.

**Layout: four labelled blocks, by time frame:**
1. **"In this period · Enquiries that arrived, and what became of them"**
   - A stats strip: enquiries, confirmed, conversion, value of those confirmed, average per booking.
   - One **stacked bar of today's status** (open, tentative, confirmed, lost, in the reserved status colours with 2 px gaps), labelled for screen readers.
   - A legend carrying the counts and shares, so colour is never the only cue.
   - The value definition in a note.
2. **"In this period · Invoiced and received, by month"**
   - Two figures with colour keys: Invoiced, less credit notes; Received, less refunds.
   - A **grouped column chart** of both series per month, with a **Chart / Table** switch.
   - The table has every month and a total, and is also what prints.
   - A note gives both definitions, and says how they differ from "value of those confirmed".
3. **"From today, 05 Dec 2026 · What is owed, booked and expected"**, stated as not affected by the period. Three cards:
   - **Overdue now**, with a link to Payments;
   - **Confirmed in the next 90 days** (bookings, total value, month table);
   - **Money expected in**, as bars per month with the total "still to come, besides what is overdue".
4. **"In this period · Breakdowns"** as tabs: Sources, Team, Lost reasons, Venues and time slots.

**Filters:**
- **Quick periods** in one segmented control: This week (Monday to today), This month, Last month, Last 30 days, This quarter, This year, and Financial year (April to today). The matching one shows as pressed (`aria-pressed`), so a custom range shows none.
- From / To are limited against each other (`min`/`max`), plus Venue and Executive.
- **Reset** appears once anything differs from the default.
- A line under the filters gives the 366-day limit and what venue and executive narrow.
- A period line: "01 Jan 2026 – 05 Dec 2026 · 339 days · All venues · Everyone", with "Updating…" while reloading.

**Tables:**
- **Sources / Team are sortable** on every column: a button in each header, `aria-sort`, and a caption saying so. The default is value of confirmed, highest first, which is the API's own order.
- An in-cell bar shows value relative to the largest row; it is hidden below 1100 px.
- Rupees are in whole-rupee Indian grouping (`formatValue`, as on the dashboard), and compact (₹96.5 L) in the stat strips with the full figure as a tooltip.
- Negative months (credit notes greater than invoices) are shown in red with "−".

**Breakdowns:**
- **Lost reasons:** bars with count and share of the lost, and "Not recorded" explained.
- **Venues and time slots:** two side-by-side bar lists ("9 of 1,356" slots), with the note that the executive filter doesn't apply.

**Export:**
- Excel keeps the same nine sheets.
- The summary now also records the **venue and executive filters** used.
- Labels match the page: "Invoiced in the period, less credit notes", "Received in the period, less refunds", "Value of confirmed".
- The file name carries the period.

**Print:** the money table prints in place of the chart. Filters and controls are `no-print`; blocks don't split across pages.

**States:**
- **Loading:** a skeleton first, then "Updating…" on the period line.
- **Refused or failed:** a danger note with the API's words, and no pop-up.
- **Empty states for:** no enquiries, no money, none lost, nothing in the next 90 days, nothing expected, no venues or slots.

## 5. Charts and colour

The procedure: pick the form first, colour last, validate the palette, check against the anti-patterns.

- **Money by month: grouped columns, one axis, one unit (₹).** No dual axis.
  - Bars have rounded data-ends on the baseline and a 2 px surface gap between neighbours.
  - The tooltip is shared per month ("DEC 2026 · TO DATE", Invoiced, Received, in full rupees).
  - The axis is in lakh, and the column band under the pointer highlights the month. Hover darkening was removed: in dark mode it turned the bars nearly black.
  - The legend is HTML with the totals; the chart is `role="img"` with a sentence summary, and the Table view is its data table.
- **Status mix: one 100 % stacked bar** with the reserved status colours, each with a label and count in the legend.
- **Breakdowns: horizontal bars** sized against the largest row; value labels in text inks.
- **No donut.** A donut adds nothing that the stacked bar and its legend don't already show.
- **New tokens `--chart-series-1/2`**, checked with the dataviz palette validator:

| Theme | Colours | Lightness band | Chroma | Colour-blind ΔE | Normal-vision ΔE | Contrast |
|---|---|---|---|---|---|---|
| Light (on #FFFFFF) | `#008F8A` / `#BD8230` | pass | pass | 11.9 (protan) | 20.2 | pass |
| Dark (on #132426) | `#26A09E` / `#D28C38` | pass | pass | 13.0 | 21.3 | pass |

  **The existing dashboard pair fails the same validator.** Light `--chart-1/2` (#174B50 / #9C7F55) fails lightness and chroma. Dark #7EC0C0 / #D2B488 has a normal-vision ΔE of only 11.8 (the floor is 15), so the two are hard to tell apart even with full colour vision. The dashboard is outside this phase, so it was **not** changed; see §10.

## 6. Files changed

| File | Change |
|---|---|
| `usermodule/insights/insights.component.{html,scss,ts}` | The page (layout, filters, presets, reset, sorting, chart, states, export labels, print) |
| `assets/ui/luxe/tokens.css` | `--vx-series-1/2` (light and dark) and `--chart-series-1/2` |
| `e2e-pw/insights.spec.ts` | New, 3 tests |
| `ui-review/phase-11/{before,after}/*.jpg` | Screenshots |
| `VENEXA_UI_UX_PROGRESS.md` | Phase 11 entry |

No service, guard, route or shared component was changed. `NgApexchartsModule` was already imported by `UsermoduleModule`.

## 7. API observations and limitations

These were not worked around and nothing was simulated:

1. **Executive filter on venue use.** Venue and slot use ignore the executive filter, which is the API's behaviour. The page says so.
2. **Overdue and "expected" are always as of today.** They can't be seen for a past date.
3. **"Value of confirmed" follows enquiries, not the calendar.** A booking made in January for a December event counts in January's figures.
4. **Missing breakdowns.** There are no room-level, event-type, follow-up-performance, payment-method or tax breakdowns in `api/Insights`. Accounts Export has the GST spreadsheets.
5. **No comparison with a previous period.** The page could ask the API twice, but there is no agreed definition of "previous period" for the forward-looking blocks, so it is deferred (§11) rather than invented.
6. **No CSV or PDF export for this report.** The report offers Excel and Print (to PDF via the browser), and both work. No CSV or server PDF endpoint exists for it, and none was added.

## 8. Verification

| Check | Result |
|---|---|
| `e2e-pw/insights.spec.ts` (new), review stack | **3 / 3 passed**: <br>1. **The page against its own API response** for This year: enquiries, conversion, value of confirmed, invoiced, received, overdue; every month's two figures and the totals in the Table view; the source rows and their order. <br>2. **Quick periods:** "Last month" sets the exact first and last day and shows as pressed. A period over two years is refused **on the page** with the API's "366 days" message (no pop-up), and Reset recovers. <br>3. **Team table and export:** sorting by Enquiries gives `aria-sort` descending, the values in order, then ascending. The **Excel file** (read back with `xlsx`) has the period in its name and the same enquiries, invoiced, received, month count and team rows as the API. |
| Chart tooltip, light and dark | **Verified** by script: hovering December shows "DEC 2026 · TO DATE · Invoiced ₹19,55,150 · Received ₹5,94,800", the API's figures |
| Responsive sweep: 4 tabs × 1440 / 1280 / 1024 / 768 / 390 / 360, light, and 1440 / 390, dark | **32 views: 0 overflow, 0 failed calls, 0 script or console errors.** Screenshots opened at 1440, 1024, 768, 390 and 360 px, and dark. Two problems were found and fixed: the 90-day table was too narrow at tablet width, and the quick periods scrolled on a phone. |
| Contrast and focus | `/admin/insights` is in the a11y spec's page loop (both themes), in the full run below |
| Full e2e suite on a fresh database (`run-e2e.ps1`), after all changes | **160 / 160 passed** (10.5 min). This includes the 3 new insights tests, the contrast and focus loop over every menu page with Business reports in both themes, `pages.spec` at desktop and phone width, and `perf.spec`. |
| Production build | **Passed**, no warnings. Not served. |
| ESLint, `insights` against the last commit | **4 → 4**, all pre-existing kinds (`prefer-standalone`, Eager change detection, constructor injection); the new spec has none |
| Unit tests | None exist for this component |

**Not verified:**
- printing to paper or PDF (the print layout was written, not printed);
- a screen-reader session on the chart.

## 9. Accessibility

- **Headings:** each block has a kicker naming its time frame and an `h2`; cards use `h3`.
- **Summaries:** the stats are `dl` lists. The chart and the stacked bar are `role="img"` with a full-sentence description, and the Table view gives the chart's data.
- **Controls:** quick periods and Chart / Table are buttons with `aria-pressed`. The breakdown tabs use the shared tablist directive (arrow keys, `aria-selected`). The sortable headers are buttons inside `th aria-sort`.
- **Announcements:** the period line is `role="status"`, so "Updating…" is announced. Errors use `role="alert"`.
- **Never colour alone:** status colours always come with words and counts, and series colours with labelled keys.
- **Not done:** no screen-reader session was run.

## 10. Remaining issues (prioritised)

1. **Dashboard chart colours.** They fail the palette validator (dark mode below the normal-vision floor). Moving the dashboard to `--chart-series-1/2` is a two-line change, but it is outside this phase. **Recommended next.**
2. **Past "overdue" or "expected".** Seeing them as of a past date needs an API change.
3. **Missing breakdowns.** Room, event-type, payment-method and follow-up breakdowns need API work.
4. **Period-over-period comparison** needs a product decision on the definition.
5. **Large lists.** Very long Sources or Team lists aren't paged; they come from the API complete.

## 11. Deferred improvements

- A comparison with the previous period of the same length, for the in-period blocks only.
- Drill-down from a source or executive to the matching Daily Report list. That needs a filtered Daily Report URL.
- A CSV export, if the owner's accountant wants one.
- Moving the dashboard to the validated series tokens.

## 12. Scores (honest, out of 10)

| Area | Before | After | Why |
|---|---|---|---|
| Overall analytics UI | 5 | 8 | Clear blocks by time frame, one design language. Limited by what the API offers. |
| Data visualisation | 4 | 7.5 | A validated money trend chart, a stacked status bar, bars with labels. No comparison or trend for enquiries (no data). |
| Information hierarchy | 5 | 8.5 | Period / from-today separation, definitions beside figures |
| Report usability | 5 | 8 | Explains the two money measures; the link from overdue to Payments |
| Filtering experience | 5 | 8 | 7 presets shown as pressed, reset, limits stated. No room, status or event-type filters (none in the API). |
| Table UX | 5 | 8 | Sortable with `aria-sort`, in-cell bars, totals, negatives marked. No paging needed at current sizes. |
| Export experience | 6 | 7.5 | Excel records the filters and matches the page (verified). No CSV; print not checked on paper. |
| Responsive design | 6 | 8.5 | 32 views clean, tablet and phone layouts reworked |
| Accessibility | 6 | 8 | Described chart with a table view, status by words, sortable headers. No screen-reader session. |
| Functional reliability | 7 | 8.5 | Figures checked against the API response, the Excel file read back, full suite 160 / 160 |

**Status:** COMPLETED, pending owner approval. Customer Portal, Public Enquiry and the final QA are **not started**.
