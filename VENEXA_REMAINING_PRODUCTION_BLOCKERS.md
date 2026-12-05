# Venexa: remaining production blockers

*05 Dec 2026, after Phase 17. IDs refer to `VENEXA_MASTER_REMEDIATION_REGISTER.md`.*

**There are no open P0 or P1 code defects.** Every item below needs something from outside the codebase.

## Before a first-customer pilot

| # | ID | Pri | Blocker | Needs | Who |
|---|---|---|---|---|---|
| 1 | R-04 | P0 | The live server's older API may accept a forged token. If so, data is exposed **today** | One test request against the live API, or replacing it with this build | Owner |
| 2 | R-01 | P0 | No environment: server, database, domain, TLS, secrets | Approve the Phase 16 architecture and its monthly cost; a cloud account | Owner |
| 3 | R-02 | P0 | Production build points at a placeholder API address | The hosting decision (same-origin `/api` recommended) | Owner, then a 1-line change |
| 4 | R-03 | P0 | No backups | R-01, then backup jobs and an age alert | After R-01 |
| 5 | R-06 | P1 | Live data migration never rehearsed | A copy of the live database backup | Owner |
| 6 | R-07 | P1 | No restore test on the real server | R-01 | After R-01 |
| 7 | R-12 | P1 | No alerts or uptime monitor | R-01; an alert address | After R-01 |
| 8 | R-11 | P1 | No CSP or HSTS on the web host | R-01 (rules are in the runbook) | After R-01 |
| 9 | R-10 | P1 | Proxy headers (rate limits and audit addresses behind a proxy) | Hosting layout; one environment variable | After R-01 |
| 10 | R-14 | P1 | Reset and document e-mail never sent for real | SMTP account | Owner |
| 11 | R-05 | P1 | Razorpay unproven | Sandbox keys, **or launch with online payment off** (`Payments:Gateway=none`) | Owner decision |
| 12 | R-13 | P1 | Firefox and Safari untested (iPhone customers) | Approve the Playwright WebKit/Firefox download, or an iPhone test | Owner |
| 13 | R-16 | P1 | Linux untested (time zone, fonts, PDFs) | A Linux staging run, **or host on Windows/IIS**, the verified path | Hosting decision |
| 14 | R-17 | P1 | No way to create a new venue's database | Approve a throwaway test database for the bootstrap script | Owner |
| 15 | R-18 | P1 | QuestPDF licence eligibility | Confirm the revenue condition, or buy a licence | Owner |
| 16 | R-31 | P2 | Accounts with plain-text passwords on the live system | Force a reset after go-live | Admin |

## Before merging this branch

- **Run the e2e suite:** `powershell -File e2e-pw\run-e2e.ps1`. It was declined in Phase 17, so the 3 new tests and the frontend regression across all modules are unexecuted.

## Not blocking a single-venue India pilot

**Accepted for now:**
- R-32: token in `localStorage`;
- R-37: India-only logic;
- R-44: lint debt;
- R-46: `Server` header.

**Deferred:**
- R-25: column lengths;
- R-33: bundle split;
- R-29: Admin CI;
- R-34: screen-reader session;
- the P3 feature gaps.
