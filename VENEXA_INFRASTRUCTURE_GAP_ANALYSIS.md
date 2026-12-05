# Venexa infrastructure gap analysis (Phase 16)

*05 Dec 2026. Model: one customer = one venue = one dedicated deployment. Code at `Venexa_API` `aa4726b`, `Venexa_Admin` `48fa963`. Assessment only: **nothing below has been changed.** Every code change listed needs approval first, and none touches the database schema, financial calculations, authentication or authorisation.*

**Grades:**
- **Critical:** blocks deploying a second customer safely.
- **High:** needed before a customer goes live on the new model.
- **Medium:** needed for running many customers efficiently.
- **Low:** improvement.

**Complexity:** S (≤ ½ day), M (1–3 days), L (a week or more). **Order** is the suggested sequence (roadmap phases R1–R6).

## Summary

| ID | Gap | Grade | Kind | Complexity | Order |
|---|---|---|---|---|---|
| G1 | Linux behaviour never verified (time zone, culture, PDF fonts) | **Critical** | Verification | M | 1 |
| G2 | No way to create a new customer database and first admin | **Critical** | Script (no schema change) | M | 2 |
| G3 | Configuration template incomplete | High | Docs/config | S | 2 |
| G4 | API address compiled into the web build | **Critical** | Small code change | S | 2 |
| G5 | Business logic is India-only (time zone, GST, ₹, +91, April FY, Tally, Razorpay) | **Critical for non-India customers**; none for India | Product project | L | Separate |
| G6 | No forwarded-headers handling behind a proxy | High | Small code change | S | 2 |
| G7 | No automated backups, off-site copy or backup-age alert | **Critical** | Scripts + infrastructure | M | 3 |
| G8 | Monitoring not wired | High | Infrastructure | S–M | 3 |
| G9 | No provisioning templates or scripts | High | Scripts | M–L | 4 |
| G10 | No Linux release artifact; publish profiles stale | High | Build | S | 2 |
| G11 | No deployment pipeline; no Admin CI | Medium | CI/CD | M | 4 |
| G12 | Logs written under the content root | Low | Config | S | 2 |
| G13 | Background jobs assume a single instance | Medium (only for the HA tier) | Verification / small change | M | 6 |
| G14 | QuestPDF licence eligibility unconfirmed | High (legal) | Decision | S | 1 |
| G15 | Google Fonts loaded from Google | Medium | Small frontend change | S | 3 |
| G16 | CSP/HSTS not defined for the Linux web host | High | Config | S | 2 |
| G17 | No standard for per-customer secrets | High | Process + tooling | S | 2 |
| G18 | `simulated` gateway accepted outside Development; `AllowedHosts` `*` | Medium | Small code/config change | S | 2 |
| G19 | No customer off-boarding (export and deletion) procedure | High | Process + script | S–M | 5 |
| G20 | Unknown behaviour on Azure SQL / RDS | Medium | Verification | S | 1 |

## Details

### G1. Linux behaviour never verified (Critical)

- **Location:**
  - `Venexa_API/Service/Ist.cs` (`TimeZoneInfo.FindSystemTimeZoneById("India Standard Time")`);
  - `Service/Inr.cs` (`en-IN` formatting);
  - `Service/DocumentPdf.cs` and the other QuestPDF documents (default fonts, ₹ glyph).
- **Existing:**
  - Runs on Windows only.
  - CI (`.github/workflows/ci.yml`) builds and tests on `ubuntu-latest` with a SQL Server 2022 container. Run history could not be checked from this machine (no `gh`).
  - The 625 tests include `Ist` and `Inr` logic, so a green run would already be **partial evidence**.
- **Required:**
  1. Start one Ubuntu 24.04 staging VM (or a container where Docker is approved).
  2. Run the Release build against a copy of VenexaPreview, and check:
     - today's date and times in IST;
     - amounts shown as `₹1,23,456.00`;
     - quotation, invoice and receipt PDFs render ₹ and every character;
     - the page sweep and e2e suite pass.
  3. If PDFs show missing glyphs, embed a font: register one with `FontManager.RegisterFont` and ship the font file. That is a small code change and needs approval.
- **Why:** each risk is a silent failure: wrong day for holds and reports, wrong number format, or broken invoices.
- **Risk:** low to do; high to skip.
- **Complexity:** M.

### G2. No new-database path (Critical)

- **Location:** `Venexa_API/Migrations` (70 migrations; the first assumes the original venue's tables); `tools/demo/build-demo.ps1` and `bootstrap.sql`.
- **Existing:**
  - The demo build already creates an empty database correctly: `dotnet ef dbcontext script` for the schema, then `__EFMigrationsHistory` rows, then seed rows (Admin role, statuses 0–3, a setup user).
  - That is the right recipe, but it is built for the demo.
- **Required:** a production `tools/provision/new-database.sql` (or a script that generates it per release). It must:
  - create the schema from the model;
  - insert every migration id into `__EFMigrationsHistory`, so later idempotent migration scripts apply cleanly;
  - seed only the reference rows the app needs;
  - create the first Admin with a one-time password the customer must change (the existing first-login change rule applies).
  
  Review it against a database migrated the long way: compare schemas with `sys.columns` and `sys.indexes`.
- **Why:** otherwise every new customer starts with a manual copy of another venue's database, which risks leaking data.
- **Schema change:** none. It produces the same schema.
- **Risk:** medium. A missed seed row would show as a broken page; the comparison catches it.
- **Complexity:** M.

### G3. Configuration template incomplete (High)

- **Location:** `Venexa_API/appsettings.example.json`.
- **Existing:** the full list of settings lives in `VENEXA_DEPLOYMENT_RUNBOOK.md` §1.
- **Required:** one `venexa.env.example` per release, listing every key with no values:
  - connection string, `Jwt__key`, `Cors__Origins`, `Portal__BaseUrl`;
  - Razorpay, SMTP, WhatsApp and Alerts keys;
  - `Payments__Gateway`, `ASPNETCORE_ENVIRONMENT=Production`, `ASPNETCORE_URLS=http://127.0.0.1:5000`.

  Bring `appsettings.example.json` in line with it.
- **Risk:** none.
- **Complexity:** S.

### G4. API address compiled into the web build (Critical)

- **Location:** `Venexa_Admin/src/environments/environment.prod.ts` (`backendAPIURL: 'https://api.venexa.example/api'`, used in 46 places).
- **Existing:** every customer would need a separate production build with their host name.
- **Required:** set the production value to the **relative** `'/api'`. The web app and API then share one host name (the Caddy layout in the architecture document), so one web build serves every customer.
  - Same origin also means CORS is no longer involved for the browser. Keep `Cors:Origins` set to the customer's own origin to satisfy the startup check.
- **Check before changing:**
  - Does any code build absolute links from `backendAPIURL`, e.g. customer-portal links, PDF links or e-mail links?
  - The portal base URL comes from the API's `Portal:BaseUrl` setting, not the frontend.
  - The refresh cookie path `/api/Login` already matches a same-origin `/api`.
- **Risk:** low, testable with the e2e suite behind a local proxy.
- **Complexity:** S. Needs approval.
- **Alternative, if separate API hosts are ever needed:** load `assets/config.json` at start-up. More moving parts, so not recommended.

### G5. India-only business logic (Critical for UAE and other non-India customers)

- **Location:**
  - **Time zone:** `Service/Ist.cs`, used by 29 files.
  - **GST:** CGST, SGST and IGST, in 6 files.
  - **Currency:** `Inr` (`en-IN`, ₹), in 7 files.
  - **Phone:** `PhoneNumber.Normalize` strips `91`/`0` to 10 digits; 5 files.
  - **Financial year:** April–March, used by invoice numbering and Business Reports; 2 files.
  - **Integrations:** Tally export (6 files); Razorpay (2 files).
  - **Frontend:** `en-IN` formats.
- **Existing:** correct for India.
- **Required for a UAE venue** (product work, not infrastructure):
  - per-deployment settings for time zone, currency, locale and phone country code;
  - UAE VAT (5%, TRN on invoices) instead of GST;
  - a financial year starting in January, or configurable;
  - a different payment gateway (Razorpay onboards Indian businesses);
  - no Tally export, or an alternative.
- **Why critical:** these touch **financial calculations and invoice numbering**, which this phase must not change. A UAE deployment today would produce Indian tax invoices.
- **Recommendation:** treat it as its own approved phase, with its own tests. **Until then, sell to Indian venues only.** The infrastructure itself is region-ready.
- **Risk:** high.
- **Complexity:** L.

### G6. Forwarded headers (High)

- **Location:** `Venexa_API/Program.cs`. There's no `UseForwardedHeaders`; rate limiting partitions on `RemoteIpAddress`; customer acceptance records store the client address.
- **Existing:** correct when Kestrel or IIS faces clients directly.
- **Required:** `ForwardedHeadersOptions` with `XForwardedFor | XForwardedProto`, `KnownProxies` set to the loopback addresses (127.0.0.1 and ::1) only, configured from a setting, and placed before rate limiting and authentication.
- **Why:** behind Caddy every user would share one rate-limit bucket. Five failed sign-ins by anyone would lock out everyone for the window, and audit addresses would read `127.0.0.1`.
- **Effect on security:** strengthens it. Authentication and authorisation are unchanged.
- **Risk:** low. Wrongly trusting all proxies would allow address spoofing, hence loopback only.
- **Complexity:** S. Needs approval.

### G7. Backups (Critical)

- **Location:** infrastructure; `VENEXA_DEPLOYMENT_RUNBOOK.md` §6.
- **Existing:**
  - Procedures are written and a restore was rehearsed locally.
  - The database uses the SIMPLE recovery model.
  - Express has no SQL Agent.
- **Required:**
  - **Managed database:** set point-in-time retention (≥ 14 days) and weekly long-term retention; test one restore.
  - **SQL Express on the VM:**
    - switch to FULL recovery (a database option, not a schema change);
    - a systemd timer (or cron) running `sqlcmd`: nightly full, log backups every 15 minutes, `WITH CHECKSUM, COMPRESSION`. Compression isn't available on Express, so omit it there;
    - upload to the in-region bucket (`rclone` or the provider CLI), with a customer-only key;
    - local prune after 3 days, bucket lifecycle at 35 days;
    - write a heartbeat after each success.
  - **Restore test:** a quarterly script that restores the latest backup under another name and runs `CHECKDB`.
- **Why:** losing a venue's bookings and invoices is the worst failure we can have.
- **Risk:** low.
- **Complexity:** M.

### G8. Monitoring (High)

- **Existing:** `/health/live`, `/health/ready` and `/health/jobs`; `Alerts:Email` for job failures; Serilog JSON logs. Nothing is watching them.
- **Required:**
  - one shared uptime service (hosted, or self-hosted such as Uptime Kuma on our tooling VM) checking each customer's `/health/ready` and `/health/jobs` every minute, plus certificate expiry;
  - heartbeat checks for backups (alert if no heartbeat in 26 hours or 30 minutes);
  - provider alerts on disk over 80% and CPU;
  - alerts to the on-call address.
  
  **It sees status codes only, no business data.**
- **Complexity:** S–M.

### G9. Provisioning templates (High)

- **Existing:** none.
- **Required (no new services):**
  - a `customers/<code>/customer.yml` holding non-secret values: region, provider, size, host name, database tier, time zone;
  - `provision.sh` / Terraform for the VM, firewall, bucket and database (one module per supported provider: Azure first, DigitalOcean second);
  - cloud-init installing the .NET 10 runtime, Caddy, ICU, tzdata and fonts, plus SQL Express when chosen;
  - the systemd unit;
  - the Caddyfile template.
  
  Detail in the roadmap.
- **Complexity:** M–L.

### G10. Linux release artifact (High)

- **Location:** `Venexa_API/Properties/PublishProfiles` (stale net6/net9 targets).
- **Required:** `dotnet publish VenexaConventionAPI.csproj -c Release -r linux-x64 --self-contained false`, which also removes the eight other native runtime folders (~150 MB). Exclude `Logs/`, development settings and `.pdb`. Store it as `venexa-api-<version>-linux-x64.tar.gz` with a SHA-256 checksum.
  - The web build becomes `venexa-web-<version>.tar.gz` (one for all customers after G4).
- **Complexity:** S.

### G11. Deployment pipeline and Admin CI (Medium)

- **Existing:** the API CI builds and tests. There's no Admin CI and nothing deploys.
- **Required:**
  - an Admin CI job: lint, production build, unit tests, and the e2e suite against an API service container;
  - a release workflow producing the two artifacts;
  - a `deploy.sh <customer> <version>` run by an engineer, not automatically, for production.
- **Complexity:** M.

### G12. Log location (Low)

- **Location:** `Program.cs` (Serilog file sinks under `Directory.GetCurrentDirectory()/Logs`).
- **Required:** a `Logging:Directory` setting (default unchanged), set to `/var/lib/venexa/logs`. The application folder can then be replaced on each release without losing logs, and runs read-only.
- **Complexity:** S. Needs approval.

### G13. Several API instances (Medium, HA tier only)

- **Location:** the hosted services (`Program.cs:54–77`).
- **Existing:** the outbox claims messages atomically. The hold-expiry sweep and the watchdog have not been checked for running in two processes at once.
- **Required:** test two instances against one database. If anything double-acts, add a setting that turns hosted services off on secondary instances.
- **Complexity:** M.

### G14. QuestPDF licence (High, legal)

- **Required:** confirm **our company's** eligibility for the Community licence (under US$1M annual gross revenue, not publicly traded; v3.0 terms dated 6 Jul 2026). Otherwise buy a Professional or Enterprise licence before distributing to customers.
- **Complexity:** S (a decision).

### G15. Self-host web fonts (Medium)

- **Location:** `Venexa_Admin/src/index.html`, which loads Google Fonts (Inter, Manrope, DM Serif Display).
- **Required:** serve the font files from `assets/`. This removes a third-party call carrying visitors' IP addresses and keeps the app working where Google is blocked.
- **Complexity:** S.

### G16. Web host security headers (High)

- **Required:** in the Caddyfile:
  - HSTS;
  - CSP (self, plus `checkout.razorpay.com` when Razorpay is on, plus fonts while G15 is open);
  - `X-Content-Type-Options`, `Referrer-Policy` and `frame-ancestors 'none'`;
  - `index.html` with `no-cache`, hashed files with `immutable`.
  
  The runbook's IIS settings cover the same ground; this is the Caddy equivalent.
- **Complexity:** S.

### G17. Per-customer secrets (High)

- **Required:**
  - generate a unique JWT key and database password per customer;
  - keep them in our password vault under the customer code, and on the VM only in `/etc/venexa/venexa.env` (`root:venexa`, `0640`);
  - never in Git or `customer.yml`;
  - set a rotation procedure (rollback plan §6).
- **Complexity:** S.

### G18. Unsafe settings accepted (Medium)

- **Location:** `Program.cs`, the payment gateway selection and `AllowedHosts`.
- **Required:** refuse to start (or warn) when `Payments:Gateway=simulated` outside Development; set `AllowedHosts` to the customer host.
- **Complexity:** S. Needs approval.

### G19. Off-boarding (High)

- **Required:** a documented and scripted export:
  - a `.bak` or `.bacpac`, plus Excel exports from the app if the customer wants them;
  - handover to the customer;
  - deletion of the VM, database, bucket, snapshots, DNS record and vault entries;
  - a deletion certificate.
  
  Retention rules are in `VENEXA_CUSTOMER_DATA_RESIDENCY_POLICY.md`.
- **Complexity:** S–M.

### G20. Managed database compatibility (Medium)

- **Required:** restore a VenexaPreview `.bacpac` into Azure SQL S0 on a short-lived test, run the e2e suite and the Business Reports timings, then delete it.
  - Needs a cloud account and **approval** (paid resource, a few cents).
- **Expected:** compatible (no server-side objects, no cross-database queries, standard features). Not verified.
- **Complexity:** S.

## Not gaps (checked and fine)

| Item | Finding |
|---|---|
| File storage | None needed: the logo is in the database; PDFs are generated on demand; imports are processed in memory |
| Windows-only APIs | None |
| Session or affinity | Not used; JWT plus refresh cookie |
| Data-protection keys | Not used (no cookie authentication, antiforgery or `IDataProtector`) |
| Database size | Far within Express limits for years |
| Routing | Hash URLs; no server rewrite rules needed |
| Multi-tenancy | **Not needed and not introduced.** Isolation comes from separate deployments |
