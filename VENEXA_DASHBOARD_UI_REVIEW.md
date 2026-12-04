# Venexa dashboard: UI review against the approved prototype

*Phase 05 · 03 Dec 2026 · Reference: `prototype-review/screenshots/desktop-1440.png` (Phase 00) · Now: `prototype-review/phase05/admin-1440.png`, `w1024.png`, `w768.png`, `w390.png`, `w360.png`, `dark-1440.png`, `empty-1440.png`, `booking-dialog.png`, `role-*.png`*

## 1. Fidelity to the prototype

| Element | Prototype | Now | Verdict |
|---|---|---|---|
| Welcome: date eyebrow, serif greeting, overview sentence, two actions, ledger, champagne divider | ✓ | Unchanged; button reads "New enquiry" (menu wording) | Same |
| Four KPI cards, revenue as the teal feature card | ✓ | Same composition; labels corrected (Enquiries received, Revenue billed), comparisons now real per period | Same look, truer content |
| Revenue chart with billed (dashed) and collected (area), stats row, 3/6/12 | ✓ | Same; "Received" renamed **Collected**, Billed listed first, the definition line under the chart | Same |
| Needs attention, Upcoming events, Venue utilisation | ✓ | Same; rows open the booking | Same, more useful |
| Recent enquiries & follow-ups table | ✓ | Same + Received column; rows open the booking | Same, more useful |
| **New:** period bar ("Key figures for …") | not in prototype | One quiet line between the divider and the KPIs, using the existing segmented control | An addition the brief requires; kept light |

The visual direction (Deep Teal × Sand × Champagne, DM Serif display, Manrope numbers, Inter text, design-system tokens and motion) is unchanged. No new colour, gradient or decoration was introduced.

## 2. Before and after

- **Honesty of the numbers.** The biggest change is invisible in a screenshot. "Total enquiries 60" counted bookings by event date. "Total revenue ₹36.9 L" was cash received, set against a trend of "Nov vs Oct" whatever the page claimed. Now each card says what it counts, for which days, compared with which days.
- **A working filter.** One choice changes the three period figures and states the exact range ("1–3 Dec 2026 · compared with 1–3 Nov 2026"), so a manager can read today, the week, the month, the quarter or the financial year without leaving the page.
- **From glance to action.** Every upcoming event and enquiry opens the booking in the dialog the team already knows from the Daily Report.
- **Failure is visible.** A failed load says so and offers Try again, instead of reading as an empty venue.
- **Phones.** The enquiries table becomes compact cards (five fields instead of seven), and the period buttons use short labels with 40px targets.

## 3. Detail review

| Area | Observation | Action |
|---|---|---|
| KPI trend pills | Long comparison text wrapped and split "+₹7.0 L" | Shortened to "vs last month"; the period line holds the exact days |
| Upcoming at 768–1100 | Status badge dropped to its own line (the shared rule targets `.ui-badge`, not the `<app-status-badge>` host) | Placed the host; badge on the right when the card is full width |
| Date tiles | Width varied with the digits | Fixed 50px minimum |
| Utilisation sentence | Said "across 5 venues" while listing 5 of 8 | "across 8 venues (busiest 5 shown)" |
| Theme switch | The chart kept the old theme's colours | Rebuilds on the theme change |
| Confirmed card | Two lines of small print under the figure | Acceptable; kept, as the definition matters |
| Revenue card foot | Runs to two lines at 1440 | Acceptable; states the GST basis and collected figure |

## 4. Remaining

- The greeting uses the first part of the sign-in name ("E2e" for `e2e_admin`, "Surya" for real staff). The API has no display name.
- The KPI cards are a little taller than in the prototype because the revenue foot runs to two lines.
- With many venues, utilisation shows the busiest five only, as before.
- The chart is monthly; weekly needs an API option (see the API mapping, A3).

## 5. Rating

**8.5 / 10** against the approved prototype. The look is preserved. Every figure is now defined, filterable and verified against the API, and every list leads somewhere. What holds it back:

- 18 requests per visit, and the full download of upcoming enquiries (API gaps A1 and A4).
- No confirmation-date figure (A2).
- Event type standing in for an event name (A6).
- A slightly busier header area because of the period bar.
