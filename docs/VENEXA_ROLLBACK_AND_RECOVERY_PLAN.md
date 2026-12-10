# Venexa rollback and recovery plan

*05 Dec 2026. Single-venue deployment: IIS for the API and the web app, SQL Server for the database.*

*Timings marked "rehearsed" come from Phase 15 on a local throwaway copy: 93 tables, 22,642 rows, so a small database. Production timings must be measured on the production server (go-live checklist, D3).*

## 1. What is kept for every deployment

| Item | Where | Kept for |
|---|---|---|
| Pre-deploy database backup (`COPY_ONLY, CHECKSUM`, verified) | Off-server backup storage | At least 30 days |
| Previous API folder | `<api folder>_<yyyymmdd>` beside the live one | Until the next deployment is accepted |
| Previous web app folder | `<web folder>_<yyyymmdd>` | Same |
| The release's `migrate.sql` and a down script to the previous migration (`dotnet ef migrations script <current> <previous>`) | With the release notes | Same |
| Configuration values (names; values in the secrets store) | Secrets store | Always |

## 2. Deciding what to roll back

| Symptom after deploying | Action |
|---|---|
| Web app broken (blank page, script errors), API healthy | **§3:** roll back the web app only |
| API won't start, or `/health/ready` not Healthy, and the migration **did not run** or made no data change | **§4:** roll back the API only |
| API broken **after** the migration, and **no new business data** has been entered | **§5A:** API back, plus the down script (or restore) |
| Problem found **after** staff or customers entered real data | **§5B:** prefer fixing forward; restore only with the owner's decision, because data entered since the backup is lost |
| Wrong figures or a data fault | Stop writes (§6), investigate before any rollback |

**Rollback is the default** if the smoke test (runbook §7) fails within the change window.

## 3. Web app rollback (about 2 minutes)

1. Replace the web folder's contents with the previous web folder.
2. Clear the CDN cache if one is used. Browsers fetch `index.html` fresh (no-cache), and old hashed files are still present.
3. Check the sign-in page and the dashboard.

## 4. API rollback, no database change (about 2–5 minutes)

1. Stop the application pool.
2. Swap the API folder back to the previous one.
3. Start the pool.
4. Check `/health/ready`, `/health/jobs` and a staff sign-in.

The previous API must match the database schema. If this release added migrations, use §5.

## 5. Database rollback

### 5A. Shortly after deploying, no new data

**Option 1, the down script:**
1. Stop the API.
2. Run the release's down script:
   ```
   sqlcmd -S <SQL> -d <DB> -b -i down.sql
   ```
   Phase 15 generated one for the latest migration (48 lines).
3. Deploy the previous API (§4).

Use it only if every migration in the release has a real `Down` (check the script is not empty and drops nothing that holds data).

**Option 2, restore the pre-deploy backup** (always works; loses anything written since the backup):
```sql
ALTER DATABASE [<DB>] SET SINGLE_USER WITH ROLLBACK IMMEDIATE;
RESTORE DATABASE [<DB>] FROM DISK = N'<pre-deploy .bak>' WITH CHECKSUM, REPLACE;
ALTER DATABASE [<DB>] SET MULTI_USER;
```
Then deploy the previous API and web app.

**Rehearsed (restoring under another name; logical files `VenexaConventionDB`, `VenexaConventionDB_log`):** restore 444 ms, `DBCC CHECKDB` clean, 0 row-count differences, identical money totals.

**Destructive.** `REPLACE` overwrites the live database. The owner decides, and only after a fresh `COPY_ONLY` backup of the current state is taken and copied off the server.

### 5B. After real data was entered

- **Prefer fixing forward:** a corrected build, with the database left as it is.
- **If a restore is unavoidable:**
  1. Take a copy-only backup of the current state.
  2. Restore the pre-deploy backup **under another name**.
  3. With the venue, list what was entered since: bookings, payments, invoices (numbers are gap-free per financial year, so any re-entry must keep the issued numbers).
  4. Decide before switching.

## 6. Recovery from failures (not deployment-related)

| Event | Recovery |
|---|---|
| **Database server lost or corrupt** | Restore the latest full backup plus the log backups to the point before the failure (needs the FULL recovery model, runbook §6); run `DBCC CHECKDB`; point the connection string at it; check `/health/ready`. **RPO** with 15-minute log backups: ≤ 15 minutes. **RTO:** measure it (go-live checklist D3) |
| **Accidental data change** (wrong booking deleted, and so on) | Restore to a point in time **under another name**, copy the rows back after checking them. Never restore over the live database for a single record |
| **API server lost** | New server, the .NET 10 Hosting Bundle (10.0.16 or later), the API folder from the release artifact, the configuration from the secrets store. The API holds no state on disk except logs |
| **Background job failing** (messages, holds) | `Alerts:Email` receives a message; `/health/jobs` answers 503; `GET Audit/jobs` shows the detail. The API keeps serving: a failing job never takes `/health/ready` down |
| **Bad payment webhook / Razorpay outage** | Payments only count through the signed webhook, idempotent on the gateway id. After an outage Razorpay retries webhooks; reconcile with the dashboard and the Payments list. Never enter an online payment by hand twice |
| **Secrets leaked** | Rotate `Jwt:key` (signs everyone out), the database password, Razorpay keys and webhook secret, SMTP and WhatsApp tokens; restart the API |
| **Messages stuck "Sending"** | Rows still Sending after their 10-minute lease become Failed ("may or may not have arrived"); retry from Messages after checking with the customer |

## 7. Stopping writes during an incident

- Stop the API application pool. Staff see the app but cannot load data; customer links and the enquiry page are unavailable. **Or**
- Put a maintenance page on the web host (the app shows its own error for failed calls).

## 8. Rehearsal

Rehearse §3, §4 and §5A Option 2 on staging before go-live, and again quarterly. Record the times here:

| Date | Database size | Restore time | `CHECKDB` | Who |
|---|---|---|---|---|
| 05 Dec 2026 | 22,642 rows (local copy) | 0.44 s | Clean | Phase 15 audit (local, not the production server) |
