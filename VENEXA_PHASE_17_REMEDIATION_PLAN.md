# Venexa Phase 17: remediation plan

*05 Dec 2026. IDs refer to `VENEXA_MASTER_REMEDIATION_REGISTER.md`. Batches are ordered as the brief requires.*
*Rule: a finding is fixed only after it has been reproduced or confirmed in the current code.*

## Rules for every fix

- **Keep fixes small and safe:**
  - Keep business rules, financial calculations, payment workflows, authentication and authorisation, customer data isolation, API contracts and existing behaviour unchanged.
  - No schema or migration changes.
- **Regressions after each batch:**
  - backend `dotnet test` and Release build;
  - frontend production build;
  - lint on the changed files (before against after);
  - a browser check of the changed screens.
- **End-to-end suite:**
  - The full run (`run-e2e.ps1`) creates and drops the throwaway `VenexaE2E` database, so it needs the owner's permission.
  - **The owner declined it this phase.** The new e2e tests are therefore written but **not executed**.
- **Blocked items:** anything that needs infrastructure, external access, money, a download, a schema change or a business decision is recorded as **Blocked** with its dependency. It is not worked around.

## Batch 1: P0

| ID | Action | Outcome |
|---|---|---|
| R-01 | Provision the environment | **Blocked.** No cloud account. The owner put the infrastructure phase on hold (05 Dec) |
| R-02 | Production API address | **Blocked.** It depends on the hosting decision. The owner skipped the relative-`/api` change (Phase 16 G4) |
| R-03 | Production backups | **Blocked** on R-01 |
| R-04 | Test the live server with a forged token | **Blocked.** Owner action: no access from here |

**No P0 item can be closed from the codebase.** All four are environment or access items.

## Batch 2: P1, security and data integrity

| ID | Action | Outcome |
|---|---|---|
| R-08 | Keep logs (old unmasked personal data), development settings, example file and symbols out of the publish output | **Done.** `.csproj` exclusions; publish re-run and inspected |
| R-09 | Complete `appsettings.example.json` | **Done.** Every key the code reads, https-only origin, stale comment removed |
| R-10 | Forwarded headers | **Blocked** (hosting decision). The no-code route is documented: `ASPNETCORE_FORWARDEDHEADERS_ENABLED` |
| R-11 | Web-host CSP and HSTS | **Blocked** on R-01. Rules are already in the runbook |
| R-05, R-06, R-07, R-14, R-17, R-18 | Razorpay sandbox, migration rehearsal, production restore, real mail, bootstrap script, QuestPDF licence | **Blocked** (keys, live backup, server, mailbox, approval, owner) |

## Batch 3: P1, functional and performance

| ID | Action | Outcome |
|---|---|---|
| R-15 | Read stalls | **Already fixed** (performance phase); nothing since touches those queries |
| R-12 | Monitoring | **Blocked** on R-01 |
| R-13, R-16 | Firefox and Safari; Linux | **Blocked** (download approval or device; Linux host) |

## Batch 4: P2

| ID | Action | Outcome |
|---|---|---|
| R-19 | F8: own error message plus the global pop-up | **Done.** Quiet reads for callers with their own message |
| R-20 | Settings first-load double error (11 pages) | **Done.** Same mechanism |
| R-21 | Booking edit dialog would not scroll (owner report) | **Done** earlier in this phase (`0089016`) |
| R-22 | Silent `simulated` gateway fallback | **Done.** Startup warning and a test; behaviour unchanged |
| R-23 | Stale publish profiles; nine platforms in the output | **Done.** net10.0, win-x64; 266 MB → 58 MB |
| R-29, R-34 | Admin CI; screen-reader session | **Open.** CI is new infrastructure work; NVDA needs a person at the screen |
| R-25, R-33 | `Events` column lengths; module split | **Deferred.** Schema change or broad refactor: approval needed |
| Others | | **Blocked** or accepted as recorded in the register |

## Batch 5: P3

**Approved P3 fixes: none.** The brief makes P3 work subject to approval and none was given, so the P3 items stay as recorded in the register.

The two cheapest, if approved later:
- R-55: read the API port from the environment in `credit.spec`;
- R-58: delete the throwaway database and backup.

## Regression scope

Coverage requested by the brief, and the suites that carry each area:

| Area | Backend test classes | e2e specs (not run this phase) |
|---|---|---|
| Authentication, roles | Auth, AccountSecurity, RefreshToken, Authorization, Rbac, RoleTemplate, OwnScope, ScopeLeak, PrivilegeAndScope, EndpointSecurity, TransportSecurity | `roles`, `flows` (session renewal), `people` |
| Dashboard, CRM, customers | Insights, Customer, FollowUp, BookingOwner | `pages`, `customer`, `insights` |
| Calendar and bookings | Event, BookingTable, Room, Hold, EditRule, ChangeRequest, RowVersion, Postponement | `bookings`, `flows`, `postpone` |
| Quotes, invoices, payments | QuoteAndConfirm, Billing, Gst, Invoice, Payment, Pricing | `finance`, `pricing` |
| Refunds and credit notes | CreditNote, Cancellation | `credit`, `people` |
| Operations, reports, settings | Operations, FunctionSheet, Setup, Automation, MasterData | `operations`, `settings`, `setup`, `automations` |
| Customer portal, enquiry page | Portal, PortalLinkSend, Public, Branding | `sharing`, `branding` |
| Uploads and downloads | Import, Pdf, Agreement, Email, Accounting | `import`, `documents` |

Performance and accessibility (`perf`, `a11y`) are part of the e2e suite.
