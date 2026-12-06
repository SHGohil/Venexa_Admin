# End-to-end tests

Drive the real app in the installed Chrome (no browser download): every menu page at desktop and phone width, and the main journeys
(sign-in, a restricted role, a new enquiry, recording a payment, the customer portal from link to paid, ticking a task, the assistant,
the public enquiry page).

```powershell
powershell -File e2e-pw\run-e2e.ps1            # everything (about 3 minutes)
powershell -File e2e-pw\run-e2e.ps1 flows      # only the journeys
```

The script copies the local database to a throwaway one (`VenexaE2E`), builds the API and the app (the plain build targets the **local**
API, never the live one), starts both with the simulated payment gateway and the simulated assistant, runs the tests, then stops
everything and drops the copy. The real local database is only read (a copy-only backup).

A page passes when it shows content, makes no failed API call, throws no script error, shows no error pop-up and does not scroll
sideways. Add a page to `ROUTES` in `helpers.ts` when you add a menu item. Records the tests make carry "E2E" in their names.

## Speed (T37)

```powershell
powershell -File e2e-pwun-e2e.ps1 -Filter perf
```

`perf.spec.ts` adds a pilot venue's bookings to the copy (`perf-load.ts`: a busy day today with eight events, their tasks, staff and
run of show, and 50 confirmed bookings with quotes, payments, plans and invoices, all through the API, named "Perf load"), opens every
page in `ROUTES` plus the busiest booking's detail pages, and times the calls that grow with the data directly. The API runs with
`Diagnostics:CountQueries` on, so each response says how many database commands it ran and how long the server took. It fails when the
slowest 5% of calls take 500 ms or more in the server, or any call runs 30 or more database commands (a list that queries once per row).
The report is `test-results/perf/perf.md` (and `perf.json` to compare runs).

## Tests must survive a used database

The copy `run-e2e.ps1` makes is fresh, but a test run again on a database an earlier run has used must still pass. Check it with
every test twice in a row, the second against what the first left behind:

```powershell
powershell -File e2e-pwun-e2e.ps1 -Filter "--repeat-each=2"      # about 20 minutes; 364 of 364 on 06 Dec 2026
```

Rules that keep it passing:
- Book through `bookFree(api, body, { keepDay: true })` (`helpers.ts`), never a bare `POST /Events` with a fixed day. It moves to a free
  venue and slot when the one asked for is taken, and for an enquiry or hold it checks the free-slot list too (an enquiry is accepted
  anywhere, but could not be confirmed there later). `{ fixedPlace: true }` keeps the venue and slot and moves the day instead.
- A test that reads a list must expect more rows than it made: set `localStorage vx.pageSize` to `100` before opening the page.
- A test that sets a policy or a setting must start from a known state (the cancellation policy is cleared with an empty list).
- Pick days far ahead at random per run for anything that needs an empty day (`bookfree.spec.ts`).
