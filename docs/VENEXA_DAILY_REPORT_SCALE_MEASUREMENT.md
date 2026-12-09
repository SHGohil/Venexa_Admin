# Daily Report: does fetching a whole tab hold up as bookings grow?

*Measured 06 Dec 2026 with `e2e-pw/daily-report-scale.spec.ts`. Measurement only: no application code was changed.*

## The question
Each Daily Report tab fetches its whole list in one call (`Events/{status}/status?exact=true&when=upcoming|past`) and filters, orders
and pages it in the browser (`CLAUDE.md`: "The Daily Report still downloads a whole tab"). Is that a problem as the venue's bookings grow?

## What the real data looks like
- 1,585 bookings: 414 Open, 118 Tentative, 290 Confirmed, 763 Lost. The newest is dated 11 Oct 2026, so **today every upcoming tab is
  empty and History (past Open enquiries, 414 rows) is the largest list**.
- History is the tab that grows by itself: every enquiry that is not acted on ends up there.

## Method
The spec copies the real bookings inside the throwaway test database (never the real one) to about 1,744 (today, plus 159 dated ahead),
8,718 (about 5 times) and 17,911 (about 10 times, 2,061 of them dated ahead). For each tab it measures the call three times (median),
and the screen once after a warm-up. Everything runs on one machine, so there is no network time in these figures.

## Results

| Bookings | Tab | Rows | Size | Call | Server | Click to first row | Search keystroke |
|---|---|---|---|---|---|---|---|
| 1,744 (today) | History | 414 | 371 KB | 65 ms | 44 ms | 303 ms | 7 ms |
| 1,744 (today) | Lost (largest upcoming tab) | 79 | 74 KB | 32 ms | 23 ms | 266 ms | 9 ms |
| 8,718 (5 times) | History | 2,070 | 1,856 KB | 106 ms | 78 ms | 633 ms | 58 ms |
| 17,911 (10 times) | History | 4,140 | 3,715 KB | 118 ms | 73 ms | 522 ms | 52 ms |
| 17,911 (10 times) | Lost | 986 | 919 KB | 46 ms | 43 ms | 442 ms | 10 ms |

Every call ran 9 database commands at every size (the list reads each lookup once, not once per row). Excel export of the History tab:
411 ms, 607 ms and 362 ms at the three sizes.

## Conclusion
- **The server and the browser are not the problem, even at 10 times today's bookings.** A 4,140-row History tab arrives in about 120 ms,
  draws its first row in about half a second, answers a keystroke in about 50 ms and exports to Excel in under half a second.
- **The first thing that would bite is the size on the wire.** The API does not compress responses (no `UseResponseCompression`), so
  History is 371 KB today, about 1.9 MB at 5 times and 3.7 MB at 10 times. On a 10 Mbit/s mobile line that is 0.3 s, 1.5 s and 3 s,
  and it is repeated on every tab change. This measurement has no network, so those times are arithmetic, not measured.
- **So: leave the Daily Report as it is.** Server-side paging and filtering would mean redoing the search, hall, executive and order
  filters on the API for no gain that can be measured today.
- **If it is ever wanted: switch on response compression in the API** (JSON compresses to a small fraction), which helps every list,
  not only this one. Mind the BREACH caveat for HTTPS responses that mix a secret with attacker-chosen text; compress the data lists,
  not the sign-in routes. Revisit paging only if History passes about 5,000 rows in real use.

## Re-run
```powershell
$env:E2E_SCALE = '1'; powershell -File e2e-pw\run-e2e.ps1 -Filter daily-report-scale     # about a minute; skipped without E2E_SCALE
```
The table is also written to `test-results/perf/daily-report.md`.
