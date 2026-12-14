# Venexa: remaining production blockers

*Updated 11 Dec 2026, after the review fixes and the UI review were merged into `main` (before that 09 Dec, after the nine feature merges and the Admin clean-up of that day; first written 05 Dec, after Phase 17; updated 08 Dec after the 07 Dec code review). IDs refer to `docs/VENEXA_MASTER_REMEDIATION_REGISTER.md`. The full go-live picture is in `docs/VENEXA-GO-LIVE-READINESS-2026-12-08.md` (outside this repository).*

**There are no open P0 or P1 code defects.** The 07 Dec review found four high ones (S1, S2, B1, F1) and seventeen medium ones; all are fixed and on `main`. On 09 Dec `main` gained GST on advances, TDS on receipts, e-invoicing (IRN), vendor costs, vendor advances, final guest counts and refunds through Razorpay. Every item below needs something from outside the codebase.

## Merged on 11 Dec

The twelve review-fix branches went into `main` the same day through merge requests !18 to !29, oldest first: `fix/high-review-findings`, `fix/review-next-group`, `fix/review-messaging-group`, `fix/review-last-medium`, `fix/review-low-group-1` (migrations `PasswordChangedAt`, `RefreshTokenGrace`), `fix/review-low-group-2`, `fix/review-low-group-3` (migration `PaymentTaxPlace`), `fix/review-low-group-4`, `fix/review-low-group-5`, `fix/review-job-8`, `fix/review-job-7` (Hindi in PDFs through HarfBuzzSharp: see R-16) and `fix/ui-review` (the UI review's fixes; no migration). `main` is at `80e0d72`, its files match `fix/ui-review` exactly, and the branches are deleted on GitLab. Nothing is waiting to merge.

## Before a first-customer pilot

| # | ID | Pri | Blocker | Needs | Who |
|---|---|---|---|---|---|
| 1 | R-04 | P0 | The live server's older API may accept a forged token. If so, data is exposed **today** | One test request against the live API, or replacing it with this build | Owner |
| 2 | R-01 | P0 | No environment: server, database, domain, TLS, secrets | Approve the Phase 16 architecture and its monthly cost; a cloud account | Owner |
| 3 | R-02 | P0 | Production build points at a placeholder API address | The hosting decision (same-origin `/api` recommended) | Owner, then the `backendAPIURL` setting in `assets/config.json` on the web server (no rebuild; the sign-in page says when it is missing) |
| 4 | R-03 | P0 | No backups | R-01, then backup jobs and an age alert | After R-01 |
| 5 | R-06 | P1 | Live data migration never rehearsed | A copy of the live database backup | Owner |
| 6 | R-07 | P1 | No restore test on the real server | R-01 | After R-01 |
| 7 | R-12 | P1 | No alerts or uptime monitor | R-01; an alert address | After R-01 |
| 8 | R-11 | P1 | No HSTS on the web host. The production build carries its own CSP (`autoCsp`, review F4); the host must serve it unchanged | R-01 (rules are in the runbook) | After R-01 |
| 9 | R-10 | P1 | Proxy headers (rate limits and audit addresses behind a proxy). The code handles them (review S4) | Set `Proxy:KnownProxies` or `Proxy:KnownNetworks` to the real proxy | After R-01 |
| 10 | R-14 | P1 | Reset and document e-mail never sent for real | SMTP account | Owner |
| 11 | R-05 | P1 | Razorpay unproven, also under the CSP. Since 09 Dec it also **refunds** through the gateway (payment ledger, and Cancel booking with "refund online"), equally unproven | Test keys are in user-secrets on the development machine. Still needed: `appsettings.json` and `appsettings.Development.json` in `Venexa_API` on E:, a public address for the webhook, and the webhook added in the Razorpay dashboard (`payment.captured`, `refund.created`, `refund.processed`, `refund.failed`). **Or launch with online payment off** (`Payments:Gateway=none`) | Owner decision |
| 12 | R-13 | P1 | Firefox and Safari untested (iPhone customers) | Approve the Playwright WebKit/Firefox download, or an iPhone test | Owner |
| 13 | R-16 | P1 | Linux untested (time zone, fonts, PDFs; since 11 Dec also the HarfBuzz native library that prints Hindi on the PDFs) | A Linux staging run, **or host on Windows/IIS**, the verified path | Hosting decision |
| 14 | R-17 | P1 | New venue's database: built 08 Dec (`--create-venue-database`, runbook §4), rehearsed on local SQL Server Express only | A run on the real server's SQL Server (or Azure SQL) | After R-01 |
| 15 | R-31 | P2 | Accounts with plain-text passwords on the live system | Run the API once with `--hash-legacy-passwords`; force a reset for any account that had one | Admin |
| 16 | R-29 | P2 | CI never runs. `.gitlab-ci.yml` has the jobs (API tests; Admin build, lint and unit tests), but the GitLab server has no runner, so every pipeline sits "stuck" and times out or is cancelled by hand (the 11 Dec merges !18 to !29 were merged with their pipelines still pending) | Register a runner on the GitLab server (Docker executor) | Server admin |
| 17 | — | P2 | E-invoicing is built but **Venexa does not call the IRP**: staff register each B2B invoice and credit note on the IRP portal and paste its answer back. The JSON it builds has never been submitted to the real IRP | Whether the venue must e-invoice (turnover); if so, its IRP portal access and one invoice registered on the IRP sandbox or for real | Owner, venue's accountant |

## At every deployment

- Apply all API migrations to every venue database. New since 07 Dec: `ChangeRequestBaseStatus`, `PaymentRequestId` (07 Dec), `AgreementStatusConcurrency` (08 Dec), `AdvanceGst`, `TdsOnReceipts`, `EInvoicing`, `VendorCosts`, `FinalCounts`, `VendorAdvances`, `GatewayRefunds` (09 Dec). From the review fixes (merged 11 Dec, !22 and !24): `PasswordChangedAt`, `RefreshTokenGrace`, `PaymentTaxPlace`.
- Run `--hash-legacy-passwords` once (R-31).
- Set `AllowedHosts` (R-24), the CORS origin, `Portal:BaseUrl`, `Alerts:Email` (R-12), the `Email:*` settings (R-14) and `Payments:Gateway`, with `Payments:Razorpay:KeyId`, `KeySecret` and `WebhookSecret` when it is `razorpay`; switch on Read Committed Snapshot (R-26). Runbook §1 lists every required key.
- Run the e2e suite on the build being deployed (see below).

## At go-live, per venue

- With the venue's accountant: the date GST on advances starts (Settings; needs the venue's GSTIN) and, if the venue must e-invoice, the date e-invoicing starts (item 17). Both are off until set.

## Testing done

- **07–08 Dec 2026:** API tests 690/690, Admin unit tests 69/69, the e2e suite (`powershell -File e2e-pw\run-e2e.ps1`) 219 passed and 2 skipped by design, and every Admin screen opened in a browser with no errors, including enquiry → quote → invoice → payment → receipt.
- **08 Dec 2026, follow-up:** API tests 717/717, Admin unit tests 83/83, Admin build and template lint clean.
- **09 Dec 2026 (on `main`, f953628):** API tests 788/788, Admin unit tests 115/115, production build, and `npm run lint` with no errors. The sign-in, customer portal and public enquiry pages were opened in a browser from the production build.
- **11 Dec 2026 (`fix/ui-review`, on top of the eleven `fix/review-*` branches; all twelve now on `main`):** API tests 888/888, Admin unit tests 138/138, production build, and `npm run lint` with no errors. Every staff screen was opened in a browser at 1440px and 375px against a copy of the local database with sample data. The screens the UI review changed were checked again at phone width.
- **The e2e suite has not run since 08 Dec.** On 11 Dec it could not run: the antivirus on the development machine locks `e2e-pw\run-e2e.ps1` ("contains a virus or potentially unwanted software"), so the file cannot even be opened until it is released there. Since 08 Dec the nine feature merges, the move to `inject()` (every screen's constructor), the main-bundle change (sign-in, portal and enquiry now load on their own; no animations package) and the twelve review-fix merges of 11 Dec have not been through it. The staff screens were opened in a browser on 11 Dec, but the suite's flows (enquiry → quote → invoice → payment → receipt, roles, the portal) were not run. Run it before any deployment. Until it can run, click through by hand: Daily Report, the booking edit dialog (with a follow-up), Event operations, Payments search, an invoice and a quote on a phone, quote accept and decline, Add user, Privacy settings, Special dates, and the customer page after a payment.
- **Still untested:** Razorpay (payments and refunds), the IRP, real e-mail, Firefox/Safari/iPhone, Linux, two tabs renewing over HTTPS, a screen reader, and anything on a staging copy of production.

## Not blocking a single-venue India pilot

**Decided:**
- R-18: closed 10 Dec. QuestPDF is gone: `DocumentPdf` now draws with PDFsharp-MigraDoc 6.2.4 (MIT, free at any revenue) in embedded Lato (OFL). The package is pinned to exactly 6.2.4; 6.5.0 and later are AGPL-3.0 or paid, so never update it without reading the licence.

**Accepted for now:**
- R-32: token in `localStorage`;
- R-37: India-only logic;
- R-46: `Server` header.

**Done since the last update:**
- R-44 (lint debt): no errors since 09 Dec, and lint is a CI job. The warnings left are the OnPush and standalone migrations below;
- R-33 (bundle split): areas load on their own since 07 Dec, and on 09 Dec what every page downloads went from 244 kB to 189 kB compressed.

**Deferred:**
- R-25: column lengths;
- R-34: screen-reader session;
- components to OnPush and to standalone (each needs its screens checked by hand);
- the P3 feature gaps (R-54, the logo, waits on an asset).
