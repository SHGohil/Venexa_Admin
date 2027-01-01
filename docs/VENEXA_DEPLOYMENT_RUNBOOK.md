# Venexa deployment runbook

*05 Dec 2026. Covers a single-venue deployment: one Windows server with IIS (what the API's `web.config` sets up) and SQL Server. Each step was rehearsed locally on throwaway copies in Phase 15, except where marked **(not rehearsed)**.*

**Never run any step against production without:**
- an approved change window;
- a verified backup taken in that window (step 2).

**Placeholders:**
- `<API_HOST>`, e.g. `api.venue.example`;
- `<APP_HOST>`, e.g. `app.venue.example`;
- `<SQL>`: the SQL Server instance;
- `<DB>`: the database name.

**Decided 15 Dec 2026 (first venue):**
- **Two host names** under the venue's own domain: the staff app on `<APP_HOST>` (e.g. `app.venue.in`), the API on `<API_HOST>` (e.g. `api.venue.in`). Both are the same *site*, so `Auth__RefreshCookieSameSite` stays unset.
- **E-mail through the venue's own mailbox** (their Google Workspace or Microsoft 365 account, e.g. `bookings@venue.in`), with an app password from their administrator.
- **Online payment off at launch:** `Payments__Gateway=none`. Customers pay by transfer, UPI or cash and staff record it. Razorpay comes later, after a sandbox test and the policy pages (row 0.6).
- **Two-step sign-in stays optional** for everyone. The setup guide encourages administrators to switch it on (account menu → Two-step sign-in).

## 0. Before the change window

| # | Item | Notes |
|---|---|---|
| 0.1 | Server, SQL Server (Standard or Azure SQL recommended; Express works but caps memory), the .NET 10 Hosting Bundle on the IIS server, **10.0.16 or later** (earlier 10.0 runtimes have CVE-2026-128145, a denial of service; `dotnet --list-runtimes` shows the version) | **(not rehearsed: no server)** |
| 0.2 | DNS for `<APP_HOST>` and `<API_HOST>`, and TLS certificates for both | DNS change needs approval |
| 0.3 | A secrets store or IIS application-pool environment variables for the settings in §1 | Never in a file in the deployment folder |
| 0.4 | Backup storage off the database server; a backup schedule (§6) | SQL Server Express has no SQL Agent: use Windows Task Scheduler with `sqlcmd` |
| 0.5 | **Rehearse steps 2–4 on a restored copy of the live backup** and fix anything the checks find | Phase 15 rehearsed it on a copy of the development data |
| 0.6 | Razorpay: sandbox test passed (order, payment, webhook, refund), then live keys and webhook secret ready. **Or** decide to launch with `Payments:Gateway=none` | **Decided: `none` at launch** |
| 0.7 | E-mail service (SMTP) and sending domain (SPF, DKIM); WhatsApp Business account if used | **Decided: the venue's own mailbox.** Google Workspace: `smtp.gmail.com`, port 587, an app password (needs 2-step on that mailbox). Microsoft 365: Microsoft has announced the end of password sign-in for SMTP (SMTP AUTH basic) in Exchange Online, and Venexa signs in with a user name and password, so ask their administrator first whether it still works for that mailbox; if not, use a sending service (Brevo, Amazon SES) with the venue's domain. Send one password-reset e-mail to a Gmail and an Outlook address and check it is not in spam |
| 0.8 | The venue's CA has answered both questions in the CA note (place of supply; advance adjustment in table 11B) | Place of supply still defaults to the customer's GST state until the CA answers |
| 0.9 | Older live database only: the old server's clock checked (step 3, "Which clock the old server used") | Whoever has access to the old server |
| 0.10 | R-04: the forged-token check run against the old live API | Owner. Not needed once the old API is switched off |

## 1. Configuration

Set these as environment variables (`:` becomes `__`) on the API's application pool or service. Nothing secret goes in `appsettings.json`.

| Setting | Required | Value |
|---|---|---|
| `ASPNETCORE_ENVIRONMENT` | yes | `Production` |
| `ConnectionStrings__DefaultConnection` | yes | To `<SQL>`/`<DB>`, least-privilege login (`db_datareader`, `db_datawriter`, `EXECUTE`; schema changes are made separately by the migration script) |
| `Jwt__key` | yes | 48+ random characters; unique per environment. The API refuses to start under 32 |
| `Jwt__Issuer`, `Jwt__Audience` | yes | Any fixed values; changing them signs everyone out |
| `Cors__AllowedOrigins__0` | yes | `https://<APP_HOST>`. The API refuses `http` origins and an empty list in Production |
| `Portal__BaseUrl` | yes, for customer links | `https://<APP_HOST>`. Missing or not https is warned about at every start |
| `Alerts__Email` | yes | Comma-separated addresses for background-job failures. Missing is warned about at every start |
| `Payments__Gateway` | yes | `razorpay` or `none`. **Never `simulated`**: in Production it silently becomes `none` |
| `Payments__Razorpay__KeyId`, `__KeySecret`, `__WebhookSecret` | if razorpay | From the Razorpay dashboard. Webhook URL: `https://<API_HOST>/api/gateway/webhook`. Razorpay's account review asks for public terms, refund and cancellation pages on the venue's own website: the venue provides those. The customer page shows the cancellation policy from Settings beside Pay now, so set it before switching payments on |
| `Email__Provider`, `Email__FromAddress`, `Email__Smtp__Host`, `__Port`, `__User`, `__Password` | for e-mail | `smtp`. Without it, e-mail is only logged |
| `Messaging__Provider`, `Messaging__WhatsApp__AccessToken`, `__PhoneNumberId`, `__ApiVersion`, `__LanguageCode` | for WhatsApp | `WhatsAppCloud`. Default `Log` sends nothing |
| `Ai__Provider`, `Ai__ApiKey` | optional | Default `none` |
| `Auth__RefreshCookieSameSite` | only if app and API are on different sites | `None` (otherwise leave unset: Strict). Not needed for `app.venue.in` + `api.venue.in`: same site |
| `Auth__PasswordMinLength` | optional | Shortest password allowed, 8–64. Default 8. Common, patterned and personal passwords are refused whatever the length |
| `Email__Html` | optional | Default `true`: every e-mail also goes out as a simple HTML card. `false` sends plain text only |
| `AllowedHosts` | yes | `<API_HOST>`. Unset or `*` is warned about at every start |
| `Proxy__KnownProxies` or `Proxy__KnownNetworks` | behind a proxy | The proxy's address(es) or CIDR range(s). Without it every visitor shares the proxy's address: one rate limit and one address in the access log for the whole venue |
| `Email__AllowLog` | only if e-mail is meant to be off | `true` silences the start-up warning about `Email__Provider=Log` |
| `Logs__Folder` | recommended | A folder outside the site folder for the log files, writable by the pool (section 5) |
| `Auth__*`, `RateLimiting__*`, `Messages__SweepMinutes`, `Holds__*`, `Retention__*` | optional | Defaults are in `appsettings.example.json`. `Retention` is the daily clean-up: customer page views and finished messages go after 365 days, evidence and the access log stay |
| Leave unset | | `Swagger__Enabled`, `Payments__AllowSimulated`, `Ai__AllowSimulated`, `Cors__AllowInsecureOrigins`, `Diagnostics__CountQueries` |

## 2. Back up (in the window, before anything changes)

```sql
BACKUP DATABASE [<DB>] TO DISK = N'<backup path>\<DB>_predeploy_<yyyymmdd_hhmm>.bak'
  WITH COPY_ONLY, CHECKSUM, INIT, FORMAT, NAME = N'Pre-deploy <date>';
RESTORE VERIFYONLY FROM DISK = N'<same path>' WITH CHECKSUM;   -- must say "The backup set ... is valid"
```

Copy the file off the server. Also keep the current API folder and the current web app folder (rename them with the date).

## 3. Data checks (all must return 0, except as noted)

Run on the target **before** migrating. They are read-only.

```sql
SELECT 'undated events' chk, COUNT(*) n FROM Events WHERE EventDate IS NULL
UNION ALL SELECT 'orphan change requests', COUNT(*) FROM EventChangeRequests c WHERE NOT EXISTS (SELECT 1 FROM Events e WHERE e.EventsId = c.EventsId)
UNION ALL SELECT 'orphan histories', COUNT(*) FROM EventHistories h WHERE NOT EXISTS (SELECT 1 FROM Events e WHERE e.EventsId = h.EventsId)
UNION ALL SELECT 'orphan notifications', COUNT(*) FROM EventNotifications n WHERE n.EventId IS NOT NULL AND NOT EXISTS (SELECT 1 FROM Events e WHERE e.EventsId = n.EventId)
UNION ALL SELECT 'bad status ids', COUNT(*) FROM Events e WHERE EventStatusId IS NOT NULL AND NOT EXISTS (SELECT 1 FROM EventStatuses s WHERE s.EventStatusId = e.EventStatusId)
UNION ALL SELECT 'users with missing role', COUNT(*) FROM Users u WHERE RoleId IS NOT NULL AND NOT EXISTS (SELECT 1 FROM Roles r WHERE r.RolesId = u.RoleId)
UNION ALL SELECT 'duplicate user names', COUNT(*) FROM (SELECT UserName FROM Users WHERE UserName IS NOT NULL GROUP BY UserName HAVING COUNT(*) > 1) d
-- The migration of 30 Oct makes user names and e-mails unique (blank ones too) and caps them at 100 / 256 characters:
UNION ALL SELECT 'duplicate user e-mails', COUNT(*) FROM (SELECT Email FROM Users WHERE Email IS NOT NULL GROUP BY Email HAVING COUNT(*) > 1) d
UNION ALL SELECT 'user names over 100', COUNT(*) FROM Users WHERE DATALENGTH(UserName) / 2 > 100
UNION ALL SELECT 'user e-mails over 256', COUNT(*) FROM Users WHERE DATALENGTH(Email) / 2 > 256
-- The migration of 07 Dec caps these enquiry fields:
UNION ALL SELECT 'event text too long', COUNT(*) FROM Events WHERE DATALENGTH(GuestName) / 2 > 200 OR DATALENGTH(PersonName) / 2 > 200
  OR DATALENGTH(Phonenumber) / 2 > 50 OR DATALENGTH(VenueIds) / 2 > 200 OR DATALENGTH(EventTimeIds) / 2 > 200 OR DATALENGTH(Comment) / 2 > 4000
-- The migration of 30 Oct links event and food types (0 is turned into "not chosen" first):
UNION ALL SELECT 'events with a missing event type', COUNT(*) FROM Events e WHERE ISNULL(e.EventTypeId, 0) <> 0 AND NOT EXISTS (SELECT 1 FROM EventTypes t WHERE t.EventTypeId = e.EventTypeId)
UNION ALL SELECT 'events with a missing food type', COUNT(*) FROM Events e WHERE ISNULL(e.EventFoodtypeId, 0) <> 0 AND NOT EXISTS (SELECT 1 FROM EventFoodtypes f WHERE f.EventFoodtypeId = e.EventFoodtypeId)
UNION ALL SELECT 'requests with a missing event type', COUNT(*) FROM EventChangeRequests c WHERE ISNULL(c.EventTypeId, 0) <> 0 AND NOT EXISTS (SELECT 1 FROM EventTypes t WHERE t.EventTypeId = c.EventTypeId)
UNION ALL SELECT 'requests with a missing food type', COUNT(*) FROM EventChangeRequests c WHERE ISNULL(c.EventFoodtypeId, 0) <> 0 AND NOT EXISTS (SELECT 1 FROM EventFoodtypes f WHERE f.EventFoodtypeId = c.EventFoodtypeId);
```

Each failing row stops the migration part-way: fix the rows first (merge or rename duplicate accounts with the venue, shorten the
text, set a missing type to NULL), then run the checks again.

**Which clock the old server used (before migrating an older live database).** The `AuditTimestampsToUtc` migration (30 Oct)
assumes the old API wrote its "created" and "changed" times in India time and moves every one back 5 h 30 m. If the old server ran
on UTC, that would make every old time 5 h 30 m wrong. Check on the **old** server, and compare with the newest saved time:

```powershell
Get-TimeZone            # expect "India Standard Time" (UTC+05:30)
```
(`tzutil /g` in a Command Prompt gives the same answer: `India Standard Time`.) Whoever looks after the old server runs this and
sends back the one line. Without access to it, compare instead: open a recent enquiry in the old app, note the time it shows as
created, and check it against the `CreatedDate` from the query below. The same time means the server saved India time.
```sql
SELECT TOP 5 EventsId, CreatedDate, ModifiedDate FROM Events ORDER BY EventsId DESC;   -- CreatedDate should be the local time the latest enquiries were taken
SELECT SYSDATETIMEOFFSET() AS db_server_now;   -- the database server's own clock and offset
```

If the old server was **not** on India time, do not migrate: the migration needs a change for that server first.

**On an older live database**, `HANDOFF.md` step 2 also lists checks for tables the migrations later remove (`EventBookings`). Run those too if the tables exist.

**After migrating** (step 4), review the confirmed bookings that hold no slot:

```sql
SELECT e.EventsId, e.EventDate FROM Events e
WHERE e.EventStatusId = 2 AND e.EventDate >= CAST(GETDATE() AS date)
  AND NOT EXISTS (SELECT 1 FROM Bookings b WHERE b.EventId = e.EventsId);   -- each one: resolve with the venue before go-live
```

## 4. Migrate the database

**The release package.** On a machine with the .NET 10 SDK and Node 22, from a clean clone of the release commit:
```powershell
powershell -ExecutionPolicy Bypass -File scripts\make-release.ps1
```
It writes `release\venexa-<version>-<commit>.zip` with `api\` and `web\` (section 5), `migrate.sql`, `efbundle.exe`,
`migrations.txt`, `check-migrated.sql` and `RELEASE.txt`. Nothing on the server then needs the SDK or the source.
*Checked 14 Dec 2026: the package builds, the API folder has no `.pdb` or `appsettings*.json`, the web folder has no `config.json`,
`efbundle.exe --help` runs, and `check-migrated.sql` correctly reports three local databases as not migrated.*
**(the bundle has not been run against a database yet; do it in the R-06 rehearsal)**

1. **Take `migrate.sql` from the package** (or, without the package, on a workstation: `dotnet tool restore` then
   `dotnet ef migrations script --idempotent -o migrate.sql`).
2. **Review `migrate.sql`.** Expected drops are default-constraint swaps and the two documented table drops (`Conventions`, `EventBookings`). Anything else: stop.
3. **Run it on the target** with a login that may alter the schema:
   ```
   sqlcmd -S <SQL> -d <DB> -b -i migrate.sql
   ```
   `-b` stops at the first error; the script is idempotent, so a re-run skips what's applied.
   Or run `efbundle.exe --connection "<conn>"` from the package: the same migrations as one program, which needs only the .NET
   runtime the API already uses. Use one way or the other, not both.
4. **Confirm nothing is pending:**
   ```
   sqlcmd -S <SQL> -d <DB> -i check-migrated.sql
   ```
   It should say `up to date`. (On a workstation: `dotnet ef migrations list --connection "<conn>"`; no line should end in `(Pending)`.)

**Read Committed Snapshot:** the migration `SnapshotReads` (1 Jan 2027) switches it on for an older database, so that people can read while someone saves. It ends every other connection to the database, so the API must be stopped first, and the login needs ALTER on the database. If it is refused, an administrator runs `ALTER DATABASE [<DB>] SET READ_COMMITTED_SNAPSHOT ON WITH ROLLBACK IMMEDIATE`, then run the migration again. To check: `SELECT is_read_committed_snapshot_on FROM sys.databases WHERE name = '<DB>'` gives 1.

**Brand-new database (a new venue, no data):** use the published API itself, not the migration script (migrations cannot build a database from nothing: the first one starts from the original venue's tables). On the server, after publishing (section 5, steps 1–2):
```powershell
$env:ConnectionStrings__DefaultConnection = 'Server=<SQL>;Database=<DB>;...'   # the new venue's database; it may not exist yet
$env:VENEXA_ADMIN_PASSWORD = '<first Admin password>'                        # optional: leave unset and one is made and shown once
dotnet VenexaConventionAPI.dll --create-venue-database --admin-user <name> --admin-email <address>
Remove-Item Env:VENEXA_ADMIN_PASSWORD
```
- It writes the schema from this release's model, records every migration as applied, switches on Read Committed Snapshot (R-26), and adds the Admin role, the four booking statuses and the first Admin account. All of it runs in one transaction except the snapshot setting, so a failure leaves the database empty and the command can be run again.
- **It refuses any database that already has a table**, untouched (exit code 1). It needs only the connection string; nothing else from section 1 has to be set yet. Exit codes: 0 made, 1 refused or failed, 2 bad command line.
- The login needs CREATE DATABASE if the database does not exist yet; otherwise ask the database administrator for an empty one. If the snapshot setting is refused, the command says so and goes on; then run `ALTER DATABASE [<DB>] SET READ_COMMITTED_SNAPSHOT ON` as an administrator.
- A made-up password is printed to the console only, never to the log file. Sign in with it and change it.
- Then start the API normally, sign in as that Admin and work through **Settings > Setup** (business profile, halls and slots, menus and packages, rate card, team).
- From the next release on, this database is upgraded like any other, with the migration script above.

*Rehearsed 08 Dec 2026 on local SQL Server Express from a published build with only a connection string: made the database (76 migrations recorded), refused a second run, `dotnet ef migrations list` showed nothing pending, and the API started on it with `/health/ready` and `/health/jobs` Healthy. Tests: `VenueDatabaseTests`.* **(not rehearsed on Azure SQL or a production server)**

## 5. Deploy the API, then the web app

**API:**
1. **Build and publish** (or use `api\` from the release package, section 4, and skip step 2):
   ```
   dotnet publish VenexaConventionAPI.csproj -c Release -r win-x64 --self-contained false -o out
   ```
2. **Remove from `out`:** `*.pdb`. The publish already leaves out the `Logs` folder and every `appsettings*.json` (a developer's own `appsettings.json` used to travel with it): on the server every setting is an environment variable (section 1). Publish from a clean clone of the release commit, so the version the Help menu shows is that commit.
3. **Log folder (once, when the site is created).** Put the logs outside the site folder, so replacing the files (or a publish that
   deletes existing files) leaves them alone, and let the pool write there:
   ```powershell
   New-Item -ItemType Directory -Force 'D:\VenexaLogs' | Out-Null
   icacls 'D:\VenexaLogs' /grant 'IIS AppPool\Venexa.Api:(OI)(CI)M'     # the pool's name on this server
   ```
   and set `Logs__Folder=D:\VenexaLogs` with the other settings. Without `Logs__Folder` the logs go to `Logs` inside the site
   folder, which then needs the same grant. If the pool cannot write there, the API says so on start (in the stdout log and the
   event log) instead of silently writing nothing.
4. **Stop the application pool**, replace the folder contents, then start the pool.
   - **Keep the API always running (once, when the site is created).** The background jobs (expiring holds, sending queued messages, and the watchdog that alerts when either stops) run inside the API process. With IIS defaults the pool stops after 20 idle minutes and only starts on the next request, so overnight jobs silently don't run. Set the pool to start with IIS and never idle out, and preload the site:
     ```powershell
     Import-Module WebAdministration
     $pool = 'Venexa.Api'; $site = 'Venexa.Api'        # the names used on this server
     Set-ItemProperty "IIS:\AppPools\$pool" -Name startMode -Value AlwaysRunning
     Set-ItemProperty "IIS:\AppPools\$pool" -Name processModel.idleTimeout -Value ([TimeSpan]::Zero)
     Set-ItemProperty "IIS:\AppPools\$pool" -Name recycling.periodicRestart.time -Value ([TimeSpan]::Zero)
     Set-ItemProperty "IIS:\Sites\$site" -Name applicationDefaults.preloadEnabled -Value $true
     ```
     `preloadEnabled` needs the IIS **Application Initialization** feature (Server Manager → Web Server → Application Development). Recycle at a fixed quiet time instead (`recycling.periodicRestart.schedule`) if the server's policy needs a daily recycle. **(not rehearsed: no server)**
   - **Where the API lives.** Either its own host name (`https://api.venue.example`, the simplest), or a sub-application of the staff app's site (`https://venue.example/api-host`, with `backendAPIURL` `https://venue.example/api-host/api`). Both work: the sign-in cookie follows the API's own path. Staff app and API on two different *sites* (registrable domains, not just host names) also need `Auth__RefreshCookieSameSite=None`. Whichever you choose, check row 5a of the smoke test.
5. **Check `https://<API_HOST>/health/ready`**: it should answer `Healthy`. If it doesn't, see the rollback plan. Then check `/health/jobs`. It answers 503 while a job is failing, but it cannot show a pool that idled out (the request starts the pool again), so confirm the settings above in IIS Manager instead.

**Web app:**
1. **Build** (or use `web\` from the release package, section 4):
   ```
   npm run build -- --configuration production
   ```
   This writes `dist/cuba`, and `assets/build.json` for the version in the Help menu (`npx ng build` skips that file). Build on a clean checkout: a developer's own `src/assets/config.json` (gitignored) would be copied into the output.
2. **Copy `dist/cuba` to the web site.**
3. **Set the API address on the server, not in the build:** create `assets/config.json` beside the copied files (start from `assets/config.example.json`) with `"backendAPIURL": "https://<API_HOST>/api"` (or `"/api"` when the API is served from the same site) and, optionally, `"supportContact"`. The app reads it at start-up, so one build serves every venue. Without it the app falls back to the placeholder built into `environment.prod.ts` and says so in the browser console. Keep the file when replacing the built files on an update.
4. **Host settings.** On IIS 10 the build's own `web.config` (beside `index.html`) sets all of this; edit only its `frame-ancestors` (see the comment at its top) and keep the edited file on updates, like `assets/config.json`. The site needs only an https binding (an http binding, if any, should only redirect). *Checked 14 Dec 2026 under IIS Express with a production build: every file `Cache-Control: no-cache` with 304 for unchanged files, gzip, HSTS, the host CSP, no `Server`/`X-Powered-By`, `.map`/`.md`/`web.config` refused with 404, the sign-in page opened with no CSP errors.* **(not rehearsed on a full IIS server)** It deliberately sends `no-cache` for the hashed files too: without the URL Rewrite module IIS cannot tell `/` from them. On another web server, set:
   - HTTPS only, with HSTS;
   - `index.html` served with `Cache-Control: no-cache`;
   - hashed `*.js`/`*.css` served with a one-year immutable cache (or `no-cache`, as the IIS file does);
   - gzip or Brotli on;
   - **no `script-src` from the host.** The production build writes its own Content-Security-Policy into `index.html` (`autoCsp` in `angular.json`): `script-src 'strict-dynamic'` with a hash of every inline script, which changes with each build. A host `script-src` (for example one with "the hash of the inline script") would block Angular's own loaders and give a blank page. The host sends only:
     `Content-Security-Policy: object-src 'none'; base-uri 'self'; frame-ancestors <the venue's website, e.g. https://www.venue.example>`
     Use `frame-ancestors 'none'` when the enquiry page is not embedded anywhere;
   - no `X-Frame-Options` header: `frame-ancestors` above decides framing, and `DENY` would stop the enquiry page (`/#/enquire`, served by `index.html`) from showing on the venue's website.
5. **Routing:** none needed. The app uses hash URLs (`/#/…`).

## 6. Backups (from the first day)

- **Recovery model:** FULL on the production database.
- **Schedule:** full backup nightly and transaction-log backup every 15 minutes, all `WITH CHECKSUM`, copied off the server, kept at least 30 days.
- **Express:** a Task Scheduler job running `sqlcmd`; alert when the newest backup is older than 26 hours.
- **Restore test:** monthly, on another server or database name (see the rollback plan); record the time it takes.

## 6a. Locked out: the only administrator forgot the password

When nobody who can manage users can sign in and the reset code cannot be e-mailed, reset the administrator's password on the server
itself. In the API's folder, with the same environment variables as the application pool (the connection string at least):

```powershell
dotnet VenexaConventionAPI.dll --reset-admin-password <sign-in name or e-mail>
```

It prints a new 16-character password to the console only (never to the log files), clears the lockout and ends every session the
account had; the access log records "reset on the server". It works only for an active account whose role can manage users. Sign in
with the new password and change it at once (My account, Change password). If the account had several wrong tries just before, the
running API still pauses its sign-in for up to `Auth:LockoutMinutes` (15): recycle the application pool to clear that at once.

## 7. Smoke test (right after deploying)

| # | Check | Expected |
|---|---|---|
| 1 | `GET https://<API_HOST>/health/live`, `/health/ready`, `/health/jobs` | 200 Healthy |
| 2 | `GET https://<API_HOST>/api/Users` with no token | 401 |
| 3 | `GET https://<API_HOST>/swagger/index.html` | 404 |
| 4 | Response headers | API: `Strict-Transport-Security`, `X-Frame-Options: DENY`, `Content-Security-Policy`. Staff app: `Strict-Transport-Security` and the host CSP of section 5 (`frame-ancestors`, no `script-src`); the page opens with no CSP errors in the browser console |
| 5 | Staff sign-in | The dashboard loads; the browser console shows no failed `/api` calls |
| 5a | Stay signed in past the access token's life | Sign in, leave the app open for 35 minutes (`Auth:AccessTokenMinutes` is 30), then open another area: it opens without asking you to sign in again. A sign-in page means the browser is not sending the session cookie back (wrong `backendAPIURL`, or `RefreshCookieSameSite` for two sites) |
| 6 | Open each area once | Calendar, Daily Report, Payments, Invoices, Day Operations, Business Reports, Settings → Users |
| 7 | Create a test enquiry, then delete it | Use an agreed test name |
| 8 | Send a customer link to a staff member's own e-mail and open it on a phone (Safari and Chrome) | Page loads; nothing from other bookings |
| 9 | If Razorpay is on | A ₹1 test payment on a test booking, then refund it from the dashboard; the receipt appears |
| 10 | Logs | `apilog-<today>.json` is being written in the log folder (`Logs__Folder`, else `Logs` in the site folder); no errors. The first line after the start says `Venexa API 1.0.0+<commit> starting.` |
| 10a | Version | Help (the ? in the header) shows `Version <release> · app <commit> · server <commit>`, both commits the release commit |
| 11 | Alerts | `Alerts:Email` receives the test (stop the message job's database access briefly in staging, not production) **(not rehearsed)** |

## 8. Rehearsal evidence (Phase 15, local, throwaway data)

**Steps 2, 3 and 4 (inspection only):**
- backup, verify and restore: 236, 40 and 444 ms;
- `DBCC CHECKDB` clean;
- 0 row-count differences over 93 tables;
- 0 pending migrations, no model drift;
- the idempotent script reviewed.

**Step 5 (published Release, Production mode):**
- refused every unsafe setting tried;
- served all 54 pages (108 loads) with 0 problems;
- ran 8 users at p99 80 ms.

See `VENEXA_PHASE_15_PRODUCTION_HARDENING_REPORT.md`.
