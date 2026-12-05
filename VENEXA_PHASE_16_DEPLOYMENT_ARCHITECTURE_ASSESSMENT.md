# Venexa Phase 16: Cloud-independent deployment architecture assessment

*05 Dec 2026. Assessment only. Nothing was provisioned, deployed, changed in DNS or committed apart from these documents. Code inspected:*
- *`Venexa_API` `aa4726b`;*
- *`Venexa_Admin` `48fa963`.*

**Companion documents:**
- `VENEXA_CLOUD_PROVIDER_COMPARISON.md`
- `VENEXA_DEPLOYMENT_COST_ESTIMATION.md`
- `VENEXA_INFRASTRUCTURE_GAP_ANALYSIS.md`
- `VENEXA_CUSTOMER_DATA_RESIDENCY_POLICY.md`
- `VENEXA_DEPLOYMENT_IMPLEMENTATION_ROADMAP.md`

**Model:** one customer = one venue = one dedicated deployment, hosted and run by us.

**How claims are marked**

| Label | Meaning |
|---|---|
| **Verified** | Executed or measured |
| **Code-reviewed** | Read in the source |
| **Not verified** | Needs a real Linux or staging environment |

## 1. Recommendation in one paragraph

**Run each venue on its own small Linux virtual machine, in a cloud region in the customer's country:**
- **API and web app:** the API as a systemd service, behind **Caddy** (automatic HTTPS) on the **same host name** as the web app. The web app is static files served by Caddy, with `/api` proxied to the API.
- **Database:** **Azure SQL Database (S0–S1)** where the provider offers managed SQL Server in that region. Otherwise **SQL Server 2022 Express on the same VM**, with scripted backups to the region's object storage.
- **Releases:** one release artifact for every customer (the same API build and the same web build); only an environment file differs.
- **Default provider:** **Azure** for India and the UAE, because it has managed SQL Server in both countries at confirmed prices. **DigitalOcean (Bangalore)** for budget India deployments.

**Estimated cost per customer** (`VENEXA_DEPLOYMENT_COST_ESTIMATION.md`):

| Deployment | India | UAE |
|---|---|---|
| Recommended | ~US$66 a month | ~US$72 a month |
| Budget | ~US$36–38 a month | ~US$51 a month |

**Before this architecture can be trusted, verify Venexa on Linux once.** This machine has no Docker, WSL or GitHub CLI, so Linux behaviour (time zone, culture formatting, PDF fonts) is code-reviewed only (gap G1).

## 2. What the application actually needs

### 2.1 Frontend (`Venexa_Admin`)

| Aspect | Finding | Evidence |
|---|---|---|
| Framework | Angular 22 (`@angular/core ^22.2.3`), esbuild application builder, module-declared components | `package.json`, `angular.json` |
| Output | Static files: `dist/cuba`, 1.07 MB initial (244 kB compressed), lazy chunks | **Verified** (production build) |
| Routing | **Hash URLs** (`useHash: true`), so any static host works with no rewrite rules | `app-routing.module.ts:49` |
| API address | **Compiled in:** `environment.backendAPIURL`, used in 46 places. Production value is the placeholder `https://api.venexa.example/api`. **Today every customer needs their own build**; a relative `/api` removes that (gap G4) | `environment.prod.ts` |
| Tokens | 30-minute access token in `localStorage`; refresh token as an HttpOnly cookie on `/api/Login` (`SameSite=Strict` unless configured) | Phase 15 §5 |
| Uploads and downloads | Uploads: logo (512 KB) and Excel/CSV import (5 MB), both sent to the API and stored or processed there. Downloads: PDFs and Excel fetched from the API as blobs, or built in the browser (SheetJS). **No browser-side storage service** | Code-reviewed |
| Third-party hosts | `fonts.googleapis.com` / `fonts.gstatic.com` (every page) and `checkout.razorpay.com` (customer page, when Razorpay is on) | grep of `src/` |
| Libraries | ng-select, ApexCharts, SweetAlert2, SheetJS (`xlsx`), file-saver | `package.json` |

### 2.2 Backend (`Venexa_API`)

| Aspect | Finding | Evidence |
|---|---|---|
| Runtime | ASP.NET Core **.NET 10** (`net10.0`), framework-dependent. Self-contained publish is possible | `.csproj` |
| Hosting today | IIS in-process (`web.config`). Kestrel runs it directly too (all local testing) | **Verified** on Windows |
| OS-specific code | **None found:** no Registry, EventLog, System.Drawing, DPAPI, Windows auth or `DllImport` | grep, code-reviewed |
| Time zone | `Service/Ist.cs` uses the **Windows id `"India Standard Time"`**. .NET 6+ on Linux maps Windows ids to IANA (`Asia/Kolkata`) **only with ICU and tzdata installed**; invariant or minimal container images would fail. **India is hard-coded** for "what day is it" (29 files call `Ist`) | Code-reviewed; **not verified on Linux** |
| Culture | Amounts formatted `en-IN` (`Inr.*`). Needs ICU (not globalization-invariant mode) | Code-reviewed |
| PDFs | QuestPDF 2026.9.1 (native Skia libraries for linux-x64, linux-arm64, musl, osx and win are in the publish output). Default fonts; **no font is registered explicitly**, so the ₹ sign and other glyphs depend on fonts available on the host | Publish output; **not verified on Linux** |
| File storage | **None.** The logo lives in the database (`BusinessLogos`); PDFs are generated on request; imports are processed in memory. The only files written are logs (`./Logs`, 30 days) | grep for file writes, code-reviewed |
| State | No data-protection keys, no session, no distributed cache. An in-memory permission cache (60 s). **One process per customer is enough**, and nothing breaks on restart | Code-reviewed |
| Background work | Three in-process hosted services: hold expiry (plus untouched enquiries), message/e-mail outbox, job watchdog. Sending is claimed atomically (safe with two processes); the hold sweep's behaviour with two processes is **not verified**. **Run one instance per customer** | `Program.cs:54–77` |
| Database access | EF Core 10 SQL Server provider, retry on failure. Raw SQL in one place (gap-free numbering, `UPDLOCK, HOLDLOCK`). `rowversion` concurrency, 7 filtered indexes | Code-reviewed |
| Migrations | 70 migrations, idempotent script generation works. **They cannot build a database from nothing**; the first starts from the original venue's tables. New databases need a schema script, plus the migration history, plus seed rows (gap G2) | **Verified** (Phase 15) |
| Integrations | E-mail: SMTP (MailKit). WhatsApp Cloud API (Meta). Razorpay (India). Anthropic API (optional, off by default). All over HTTPS, configured by settings | Code-reviewed |
| Authentication | JWT (HS256, key from configuration), refresh cookie, roles and permissions in the database | Phase 15 |
| Logging and health | Serilog to console, a text file and a JSON file. `/health/live`, `/health/ready` (database), `/health/jobs` | **Verified** in Production mode (Phase 15) |
| Proxy awareness | **No forwarded-headers handling.** Behind Caddy or nginx every client appears as `127.0.0.1`, so the per-address rate limits would apply to everyone together, and customer acceptance records would store the proxy's address (gap G6) | Code-reviewed |

### 2.3 Database

| Aspect | Finding | Evidence |
|---|---|---|
| Engine | SQL Server only (EF Core SQL Server provider, T-SQL locking hints, `rowversion`, filtered indexes). PostgreSQL or MySQL would mean a provider change and re-testing: **not recommended** | Code-reviewed |
| Version and settings | Developed on SQL Server 2022 Express; compatibility level 160; collation `SQL_Latin1_General_CP1_CI_AS` (case-insensitive behaviour is relied on, e.g. user names). EF's `Contains` uses `OPENJSON`, which needs compatibility level 130 or higher | **Verified** (catalog) |
| Server-side objects | **0** stored procedures, views, functions or triggers; no SQL Agent jobs; no cross-database queries | **Verified** (catalog) |
| Size and growth | All data and indexes ~14 MB (including test data). A real venue added **666 bookings in 2024 and 646 in 2025**. Express's 10 GB cap and 1,410 MB buffer pool are far away for one venue | **Verified** |
| Compatible targets | SQL Server 2022 (Windows or Linux, Express or above), Azure SQL Database, Amazon RDS for SQL Server, Google Cloud SQL for SQL Server. Nothing in the schema relies on features those services lack (code-reviewed; not run against Azure SQL or RDS) | |
| Backup and restore | Native `.bak` backup, restore and `CHECKDB`: **verified** on a copy (Phase 15). Managed services use their own point-in-time restore; a `.bacpac` export is the portable copy | |

### 2.4 What would block Linux, Docker or managed services

| Blocker | Linux VM | Docker | Managed (App Service, RDS, Azure SQL) |
|---|---|---|---|
| Time-zone id / ICU (G1) | Install `tzdata` and ICU (present on Ubuntu) | Use the Debian-based `aspnet` image, not chiseled or invariant | App Service Linux: Debian based, expected fine |
| PDF fonts (G1) | Install a font with the ₹ glyph, or embed one | Add fonts to the image | App Service: limited control; **embed a font** to be safe |
| One instance (background jobs) | Natural | One replica | Pin to one instance unless G13 is done |
| Logs to local files | Fine | Use stdout (already written) and a volume | Use stdout or the platform's log stream |
| New database creation (G2) | Same gap everywhere | Same | Same |
| Compiled API address (G4) | Same | Same | Same |

**Nothing found prevents Linux, Docker or managed hosting.** The work is the verification (G1) and three small changes (G2, G4, G6).

## 3. Target architecture (one customer)

```
   Venue staff / customers (browser)              Our engineering (VPN or IP allow-list, MFA)
               │ HTTPS 443                                       │ SSH 22 (restricted)
               ▼                                                 ▼
 ┌────────────── Customer deployment: one region, one resource group/project ──────────────┐
 │  DNS: venexa.<customer-domain> → public IP (customer or our managed zone)               │
 │                                                                                         │
 │  Linux VM (Ubuntu 24.04 LTS)  · firewall: 80/443 open, 22 restricted, 1433 closed       │
 │   ├─ Caddy: TLS (Let's Encrypt), HSTS, CSP, gzip                                        │
 │   │    ├─ /          → /srv/venexa/web  (Angular static build, same for every customer) │
 │   │    └─ /api/*     → http://127.0.0.1:5000 (Kestrel)                                  │
 │   ├─ venexa-api.service (systemd): same API release for everyone                        │
 │   │    env file /etc/venexa/venexa.env (0600): connection string, JWT key, Razorpay,    │
 │   │    SMTP, WhatsApp, Portal:BaseUrl, Alerts:Email                                     │
 │   │    logs → journald + /var/lib/venexa/Logs (30 days)                                 │
 │   ├─ [Budget or no managed SQL in region] SQL Server 2022 Express for Linux             │
 │   │    backups: full nightly + log every 15 min → local disk → object storage           │
 │   └─ node exporter / agent → health only                                                │
 │                                                                                         │
 │  [Recommended where offered] Managed SQL Server (Azure SQL S0/S1): private access,      │
 │   TDE, built-in point-in-time restore (7–35 days), long-term retention                  │
 │                                                                                         │
 │  Object storage bucket (same region): backup copies, log archive, exports.              │
 │   Encrypted; customer-only credentials                                                  │
 │  Provider VM snapshots (daily, same region)                                             │
 └─────────────────────────────────────────────────────────────────────────────────────────┘
               │ health status only (no business data, no log lines)
               ▼
 ┌──────────── Shared (ours, not customer data) ───────────┐
 │ Git repos + CI (build, test, release artifacts)         │
 │ Release store (versioned API zip + web zip, checksums)  │
 │ Provisioning scripts / templates                        │
 │ Uptime and heartbeat monitor (health URLs, backup age)  │
 │ Password manager / vault for our engineers' access      │
 │ Ticketing and runbooks                                  │
 └─────────────────────────────────────────────────────────┘
```

**What is whose:**

| Kind | Contents | Where |
|---|---|---|
| **Customer-specific infrastructure** | VM, database, bucket, DNS record, TLS certificate, env file and secrets, snapshots, firewall | The customer's chosen region |
| **Customer business data** | Database, backups, logs (they contain masked personal data), exports | **Only** the customer's region and resources. Never shared, never copied to our tooling |
| **Shared engineering tooling** | Source, CI, release artifacts (contain no customer data), provisioning templates, runbooks | Anywhere |
| **Shared monitoring** | Up/down and response time of `/health/*`, backup-age heartbeats, certificate expiry, disk and CPU numbers. **No request logs, no personal data** | Anywhere. It sees only status |

## 4. Deployment models compared

| | **A. Docker** (API and web containers, separate database) | **B. VM** (Linux: Caddy + systemd + static files; database managed or on the VM) | **C. Managed services** (e.g. App Service + Azure SQL + Static Web Apps) |
|---|---|---|---|
| **Compatibility with the code** | Good: stateless, health checks, console logs. Needs a Debian-based image with ICU, tzdata and fonts (G1). One replica | **Best fit:** a single .NET process plus static files, nothing to adapt beyond G1/G4/G6 | Good on Azure. In-process jobs need "Always On" and one instance. Logs go to the platform |
| **Advantages** | Identical runtime everywhere; the image carries fonts and tzdata; easy roll-back by tag | Works on **every** provider (the only model that does); simplest to understand and debug; cheapest; SQL Express on the VM is free | Least server maintenance (no OS patching); built-in TLS, scaling, backups, monitoring |
| **Disadvantages** | Adds a registry, image builds, a container runtime to patch, and volumes for logs. SQL Server in a container on one small VM adds memory pressure. More moving parts for a 1-process app | We patch the OS; we run backups ourselves if SQL is on the VM; single VM = single point of failure | **Provider lock-in;** only providers with managed SQL Server in that region (Azure, AWS, GCP partly). Per-customer cost higher; three services to manage per customer |
| **Hosting cost (one venue)** | Same as B (it runs on a VM) | ~$36–75 a month | ~$60–110 a month (estimate) |
| **Operational complexity** | Medium | **Low to medium** | Low per customer, but different on each provider |
| **Security** | Image provenance and scanning; root in containers | OS hardening, unattended upgrades, SSH restricted, fail2ban | Provider-hardened; identity and access per subscription |
| **Backup and recovery** | As B | Managed DB: built-in point-in-time restore. Express: our scripts plus VM snapshots | Built in (point-in-time restore, geo-backups) |
| **Scaling limits** | One replica until G13 | One VM; scale up (resize). Plenty for one venue (8 users: p99 80 ms) | Scale up or out (after G13) |
| **Maintenance** | Rebuild images monthly for patches | `unattended-upgrades`; quarterly reboot window; SQL CU updates | Mostly the provider's |
| **Verdict** | Acceptable later, as packaging for B. **Not now:** extra machinery without a benefit the app needs | **Recommended as the standard** | **Allowed per customer** where Azure is chosen and the customer pays for it; not the standard, because it can't follow the customer to every region or provider |

## 5. Decision

| Concern | Decision |
|---|---|
| **Hosting model** | One isolated deployment per customer: own VM, own database, own bucket, own secrets, in the customer's country |
| **Operating system** | **Ubuntu 24.04 LTS**, after the one-time Linux verification (G1). **Fallback:** Windows Server 2022 + IIS (the path already used on Windows), costing about $6–20 a month more per customer for the Windows licence |
| **Application hosting** | Caddy (TLS, headers, compression) in front of Kestrel under systemd. Web app as static files on the same host name; `/api` proxied (same origin: no CORS issues, a single release build) |
| **Database** | Azure SQL Database S0 (S1 for busy venues) in Azure regions; Amazon RDS for SQL Server in AWS regions (Express edition availability per region to be confirmed). **Elsewhere,** SQL Server 2022 Express for Linux on the VM (free licence; limits far above one venue's needs) |
| **File storage** | None needed by the application today. One object-storage bucket per customer, in region, for backup copies and log archives |
| **Security** | Firewall 80/443 only; SSH restricted to our VPN/IPs with keys and MFA on the jump host; env file `0600`; database not exposed publicly; TLS 1.2+; HSTS; CSP; forwarded headers trusted from loopback only (G6); disk encryption (provider default) |
| **Monitoring** | Shared uptime and heartbeat service watching `/health/ready`, `/health/jobs`, certificate expiry and backup age. Per-customer `Alerts:Email`. Logs stay on the customer's VM (30 days) and bucket |
| **Backup and recovery** | **Managed DB:** point-in-time restore (≥14 days) plus weekly long-term copies. **Express:** nightly full + 15-minute log backups (FULL recovery) to the in-region bucket, 35 days, plus daily VM snapshots. Quarterly restore test per customer |
| **Deployment pipeline** | CI builds and tests once, then publishes a versioned API artifact (linux-x64) and web artifact. A deployment script per customer: copy artifact → stop → back up → migrate (reviewed idempotent script) → start → health check → smoke test. **Human approval for production migrations and go-live** |
| **Cost per customer** | Recommended ~$66 a month (India, Azure) / ~$72 a month (UAE, Azure); budget ~$36–38 a month (India, DigitalOcean). Plus a shared monitoring and tooling share |

**Why this fits Venexa:**
- It's a single process with no file storage, a small database and in-process background jobs. A VM serves it directly, and the same pattern works with any provider in any country the customer picks.
- Managed SQL is used where available because **backups are the riskiest thing we operate**, not because the application needs it.

**Rejected:**

| Alternative | Why |
|---|---|
| **Kubernetes or microservices** | One process per customer; nothing to orchestrate |
| **Docker as the standard now** | No benefit the VM model lacks, plus a registry and image patching |
| **A fully managed (PaaS) stack as the standard** | Ties every customer to one provider; not available in every region |
| **Windows VMs as the standard** | Licence cost and heavier administration for no functional gain, once Linux is verified |
| **PostgreSQL or MySQL** | Provider rewrite and re-test of financial logic for no benefit |
| **Hetzner and DigitalOcean for UAE customers** | They have no region there |
| **Google Cloud for UAE customers** | No UAE region (Doha is nearest; Dammam is restricted to Saudi customers) |
| **A shared database or shared server for several venues** | Excluded by the model |

## 6. Status summary

| | Items |
|---|---|
| **Already implemented** | Stateless API; health checks; structured logs (console and file); job watchdog and alerts; secrets only from configuration; startup refusal of unsafe settings; static web build; hash routing; idempotent migration scripts |
| **Verified** | Windows (local): Release build in Production mode, page sweep, load, backup/restore (Phase 15). Catalog facts (no procedures, size, growth, collation). Official prices (cost document) |
| **Missing** | New-database bootstrap and first admin (G2); relative API address (G4); forwarded headers (G6); backup automation (G7); monitoring wiring (G8); provisioning scripts (G9); Linux release artifact (G10); localisation for non-India customers (G5) |
| **Needs infrastructure provisioning** | Linux staging VM (G1); per-customer VM, database, bucket, DNS and TLS; shared monitoring; release store |
| **Needs application code changes** (small; approval) | G2, G4, G6, the startup warning for `simulated`, an embedded PDF font, self-hosted web fonts; G5 is a product project |
| **Needs manual configuration** | DNS, TLS issuance (automatic with Caddy once DNS points), secrets, Razorpay/SMTP/WhatsApp accounts, firewall allow-lists |
| **Cannot be verified without a real staging environment** | Linux time zone, ICU and font behaviour; Caddy + Kestrel + forwarded headers; HSTS and TLS; SQL Express on Linux performance; Azure SQL compatibility and performance; backup upload and restore from object storage; e-mail deliverability from the provider's IPs |

## 7. Scores (out of 10)

| Area | Score | Why |
|---|---|---|
| Deployment portability | **6** | Clean .NET with no Windows APIs and a static frontend. But Linux unverified, the API address is compiled in, and the business logic is India-only |
| Infrastructure compatibility | **7** | Fits VM, container and managed models; SQL Server is the only database |
| Database hosting readiness | **6** | No server-side objects, small, standard collation, works with managed SQL Server in principle. No new-database path; Azure SQL and RDS not tested |
| Storage readiness | **8** | No file storage needed; the logo is in the database. Backup storage still to set up |
| Configuration readiness | **6** | Environment-variable configuration and startup checks are good. Compiled API address, incomplete example file, proxy headers missing |
| Security readiness | **7** | Phase 15 controls verified; proxy awareness and the web-host CSP missing |
| Monitoring readiness | **4** | Endpoints and job alerts exist; nothing is wired up |
| Backup and recovery readiness | **4** | Procedures rehearsed locally; no automation, schedule or off-site copy |
| Deployment automation readiness | **2** | API CI builds and tests; no artifacts, provisioning or deployment automation; no Admin CI |
| **Overall deployment readiness** | **5** | The application suits the model well; the tooling to run it for many customers doesn't exist yet |
