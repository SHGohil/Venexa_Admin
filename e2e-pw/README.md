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
