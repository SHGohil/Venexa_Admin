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
sideways. Add a page to `ROUTES` in `pages.spec.ts` when you add a menu item. Records the tests make carry "E2E" in their names.
