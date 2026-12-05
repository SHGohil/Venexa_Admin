# Venexa Phase 17: consolidated remediation report

*05 Dec 2026.*
- *`Venexa_Admin` commits `0089016` and `99eac3f` (branch `ui/luxe-redesign`).*
- *`Venexa_API` commit `c1386c4` (branch `perf/query-memory-grants`).*
- *All commits are local; nothing was pushed, deployed or migrated.*

## 1. Summary

**What was done:**
- Every earlier audit report (Phases 07 to 16, performance, handoffs, progress log) was consolidated into **58 register entries**, plus 30+ original IDs that are already fixed. See `VENEXA_MASTER_REMEDIATION_REGISTER.md`.
- Each finding was re-checked against the current code before any change.
- **7 confirmed defects were fixed, all small, with no change to behaviour, money, permissions, schema or API contracts:**
  - 3 in the staff app: the F8 double error, the settings double error, and the booking dialog that would not scroll;
  - 4 in the API's configuration and release package.

**What is left:**
- **4 P0 and 11 P1 items** remain. Every one is **blocked** on things the codebase can't supply:
  - an environment;
  - live-server access;
  - test keys, a mailbox, browser downloads;
  - owner decisions.
- There are **no open P0 or P1 code defects.**

**Tests:**
- **Executed:** backend 626 / 626 and the Release build; frontend production build; lint comparison on the changed files; browser checks.
- **Not executed:** the end-to-end suite, including the 3 new e2e tests. The owner declined the run, which creates and drops the `VenexaE2E` copy.

## 2. Validation: what changed status

| Finding | What earlier reports said | Re-check today | Result |
|---|---|---|---|
| F8 (P08, FIN, P13, P15) | Open | Reproduced: the four reads lacked `skipGlobalErrorDialog` | Fixed |
| Phase 10 settings double error | Open | Reproduced on 11 pages | Fixed |
| C2, C3, C4, C5, C9 (P15) | Open | All still true in the code | Fixed |
| I16 (P08): credit-note and agreement PDFs untested | Open | Backend `PdfTests`, `CreditNoteTests` and `AgreementTests` check PDF bytes; they passed today | **Already fixed**: closed without change |
| `GetAllSalesExecutive` (CLAUDE.md) | Known issue | Guarded and tested; not called by the staff app | Reclassified P3: dead endpoint |
| PERF-1 stall | Fixed | No later change to those queries | Still fixed |
| Plain-text password (P15) | 1 row | Still 1 row in the local preview copy; the live database is unknown | Blocked (live access) |
| `credit.spec` port (PROG) | Open | Still hard-coded at line 58 | Open, P3 |

## 3. Fixes

### R-19 / R-20: one error message, not two (staff app, `99eac3f`)

**Problem:**
- A booking ledger, quote or receipt that the person may not open (own scope) answered 404. The page said so, and the global error pop-up said so again.
- The same happened on 11 settings pages whose first load failed.

**Fix:**
- Each affected service read takes an optional `quiet` flag, which adds `skipGlobalErrorDialog()`.
- Only callers that show their own message pass it.
- Every other caller, for example `QuotesComponent.open`, which has no handler of its own, keeps the global pop-up exactly as before.
- The ledger's customer-link card now says "The links could not be loaded" instead of failing silently.

**Changed files:** 11 services and 15 components (16 files), plus 2 e2e specs: 29 in total. Only calls changed; no request, response or route changed.

**Evidence (Chrome, local stack, 05 Dec):**
- `#/admin/payments/event/987654321`, `#/admin/quotes/987654321/print` and `#/admin/payments/987654321/receipt` each showed their own message with **0** `.swal2-popup`.
- The real ledger (event 1784) still loads with its link card ("No link yet.").
- `/settings/automations` loads with Save and no pop-up.

**Tests:**
- `settings.spec.ts`: the failed-load test now asserts no second pop-up.
- `settings.spec.ts`: new test "a booking, quote or receipt that cannot be opened…".
- *Not executed (e2e declined).*

### R-21: booking edit dialog scrolls (`0089016`, earlier this phase)

**Problem:** reported by the owner and reproduced. The dialog body never scrolled because `<app-editevent>` sat outside the dialog's flex layout.

**Fix:** one theme rule that passes the dialog's height limit through such a wrapper.

**Evidence:**
- Verified in Chrome on the Daily Report, Calendar and booking page.
- A static scan of the other 30 dialogs found none affected.

**Test:** new `flows.spec.ts` test at 1280×600. *Not executed.*

### R-22: silent gateway fallback warned about (API, `c1386c4`)

**Problem:** `Payments:Gateway=simulated` outside Development, without `AllowSimulated`, quietly became "no gateway". So did any misspelt value, and the same applied to `Ai:Provider`.

**Fix:**
- New `StartupChecks.ProviderWarnings` returns a warning for each such case.
- `Program.cs` logs these warnings at every start, next to the existing origin warning.
- What the server does is unchanged.

**Test:** `TransportSecurityTests.A_provider_setting_that_quietly_falls_back_to_none_is_warned_about` covers both warning cases and the four quiet cases.

### R-08 / R-09 / R-23: configuration and release package (API, `c1386c4`)

**Example file:** `appsettings.example.json` now lists every key the code reads.
- The list was checked against a search of every configuration read.
- The `http` origin and the stale "compiled-in defaults" comment are gone.

**Project file:** `.csproj` keeps `Logs/**`, `appsettings.Development.json` and `appsettings.example.json` out of the publish output. `dotnet run` still reads them.

**Publish profiles:** both target net10.0, win-x64, framework-dependent, with no symbols.

**Evidence:** a fresh `dotnet publish -p:PublishProfile=FolderProfile` gave:
- **58 MB** (was 266 MB);
- no `Logs` folder, no development or example settings;
- **0** `.pdb` files;
- no `runtimes` folder.

**Note on Linux:** a Linux server, the Phase 16 recommendation, would publish with `-r linux-x64`. That route remains unverified (R-16).

## 4. Regression results

| Check | Result | Notes |
|---|---|---|
| Backend tests (`dotnet test`) | **626 passed, 0 failed, 0 skipped** | 625 before, plus 1 new. Each test class uses its own throwaway `VenexaTest_*` database |
| Backend Release build | **0 errors, 0 warnings** | Warnings are errors in this project |
| Backend publish (profile) | **Succeeded** | Contents inspected (§3) |
| Frontend production build | **Succeeded**; initial bundle 1.07 MB raw / 244 kB transferred | Unchanged from Phase 15 |
| Lint, changed `.ts` files | **83 findings before and 83 after** | No new findings; all pre-existing style debt |
| Browser check (Chrome, local) | **Passed** | §3: 3 error pages, the ledger, a settings page, and the dialog on 3 screens |
| e2e suite (`run-e2e.ps1`, ~165 tests, including `perf` and `a11y`) | **NOT RUN** | The owner declined (05 Dec) the run, which creates and drops `VenexaE2E`. Last full run: 165 / 165 in the performance phase, before these changes |
| New e2e tests (3) | **NOT RUN** | Written and type-checked by the build only |
| Firefox, Safari | **NOT RUN** | Blocked (R-13) |
| Security probes | Not repeated | No security behaviour changed. Phase 15 probes stand |
| Unit tests (frontend) | n/a | No meaningful frontend unit tests exist (R-35) |

**Regression areas:** the brief's list (authentication to uploads) is carried by the backend suite, which passed in full today, and by the e2e specs mapped in the plan, which were **not run**. Frontend regression in those areas therefore rests on:
- the production build;
- the fact that no request shape changed;
- the hand checks above.

**Running the e2e suite is the first thing to do before this branch is merged.**

## 5. Not fixed, and why

These are all in `VENEXA_REMAINING_PRODUCTION_BLOCKERS.md` and the register.

| Group | Items | Why not fixed |
|---|---|---|
| Infrastructure | R-01, R-03, R-07, R-11, R-12, R-24, R-26, R-27, R-30 | Need an environment; the owner put provisioning on hold |
| Access | R-04, R-06, R-31 | Need the live server or its backup |
| Credentials and accounts | R-05, R-14 | Razorpay test keys; a mailbox |
| Downloads | R-13, R-38 | Browser downloads and the SheetJS CDN build need approval |
| Decisions | R-02, R-10, R-17, R-18 | Hosting choice, proxy layout, test database approval, licence eligibility |
| Approval-gated changes | R-25 (schema), R-33 (refactor), P3 items | Not approved in this phase |

## 6. Housekeeping

- **Left as they were:**
  - the throwaway database `VenexaRestore15` and the Phase 15 `.bak` (R-58);
  - the local dev servers (ports 4200 and 5096, against `VenexaPreview`).
- **No previous audit report was deleted or rewritten.**
