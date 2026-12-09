# Venexa deployment implementation roadmap

*05 Dec 2026. Turns the gaps in `VENEXA_INFRASTRUCTURE_GAP_ANALYSIS.md` into ordered work. **Nothing here has started.** Each phase needs the owner's approval; code changes need approval before they are made.*

## Phases

| Phase | Goal | Gaps | Needs | Effort (estimate) |
|---|---|---|---|---|
| **R1. Decide and verify** | Prove Linux works; settle the licence and provider | G1, G14, G20 | Approval for one small staging VM and a short Azure SQL test (a few dollars); owner decision on QuestPDF | 2–3 days |
| **R2. Small application changes** (one approved change set) | Make one release fit every customer | G4 (relative `/api`), G6 (forwarded headers), G12 (log directory setting), G18 (refuse `simulated`, `AllowedHosts`), embedded PDF font if G1 shows it's needed; G3, G10, G16, G17 config and docs | Code approval; e2e and backend suites must stay green | 2–3 days |
| **R3. Database bootstrap, backups and monitoring** | Safe new databases; nothing unwatched | G2, G7, G8, G15 | Approval of the bootstrap script after schema comparison | 3–5 days |
| **R4. Provisioning and deployment scripts** | A new venue in about half a day | G9, G11 | Cloud account for us (owner creates it) | 1–2 weeks |
| **R5. First customer on the new model + off-boarding** | One real venue in India | G19 | Customer agreement, DNS from the customer, go-live checklist | 2–3 days plus the customer's schedule |
| **R6. Optional** | HA tier; non-India customers | G13; G5 (localisation, its own approved project) | Product decisions | G13: days. G5: weeks |

## The repeatable deployment (target after R4)

**Inputs per customer**, in `customers/<code>/customer.yml`, with no secrets:

```yaml
code: acme-hall            # lower-case, used in resource names
country: IN                # IN | AE | ...
provider: azure            # azure | digitalocean
region: centralindia
tier: recommended          # budget | recommended | ha
host: venexa.acmehall.in   # customer's DNS name
database: azuresql-s0      # azuresql-s0 | azuresql-s1 | express
timezone: Asia/Kolkata     # informational until G5
alerts_email: ops@<our-domain>
release: 1.16.0
```

**Steps.** "Approval" marks a step needing a human decision.

| # | Step | How | Manual? |
|---|---|---|---|
| 1 | Create the customer file and vault entry | Copy the template; `new-secrets.sh <code>` generates the JWT key (64 random bytes) and database password into the vault | Engineer |
| 2 | Provision infrastructure | `terraform apply` with the customer file: resource group/project, VM, firewall, bucket (encrypted, lifecycle 35 days), managed DB or none, VM backups | **Approval:** creates paid resources |
| 3 | Configure the VM | cloud-init: .NET 10 runtime, Caddy, ICU, tzdata, fonts, `unattended-upgrades`, fail2ban, the `venexa` user, `/srv/venexa`, `/var/lib/venexa/logs`; SQL Express if chosen | Automatic |
| 4 | Create the database | `new-database.sql` (G2) for the release: schema, migration history, reference rows | Automatic, reviewed output |
| 5 | Create the first admin | Script inserts the Admin user with a one-time password from the vault; forced change at first sign-in | Engineer hands the password to the customer by a separate channel |
| 6 | Write configuration | `render-env.sh` builds `/etc/venexa/venexa.env` from the customer file plus vault secrets (`0640`) | Automatic |
| 7 | Deploy the release | `deploy.sh <code> <version>`: download the artifacts, verify checksums, unpack to `/srv/venexa/releases/<version>`, switch the `current` symlink, restart the service | Engineer runs it |
| 8 | DNS | Customer adds `A`/`AAAA` (or `CNAME`) for their host name to the VM IP | **Customer action** |
| 9 | TLS | Caddy obtains the certificate automatically once DNS resolves | Automatic |
| 10 | Backups | Managed: retention set by Terraform. Express: install the backup timer; first full backup; confirm the upload | Automatic, checked |
| 11 | Monitoring | Add the host to the uptime monitor (`/health/ready`, `/health/jobs`, certificate) and the backup heartbeat | Engineer |
| 12 | Smoke test | Runbook §7 against the new host | Engineer |
| 13 | Integrations | Razorpay, SMTP, WhatsApp keys entered into the vault, re-render the env file, restart | Customer supplies accounts |
| 14 | Go-live | Go-live checklist signed | **Approval:** owner and customer |

**Upgrades for an existing customer:**
1. `deploy.sh <code> <version> --migrate`:
   - pre-deploy `COPY_ONLY` backup to the bucket;
   - generate the idempotent migration script for the release.
2. **An engineer reviews the script and approves it.** It is then applied, and the symlink is switched.
3. Health check, then smoke test.
4. Rollback per the rollback plan (switch the symlink back; database restore only with approval).

**Never automatic:**
- production database migrations;
- restores over a live database;
- deleting any customer resource;
- DNS changes;
- go-live.

## Repository layout to add (R3–R4)

```
Venexa_API/tools/provision/
  new-database.sql.template      (G2, generated per release)
  first-admin.sql
  backup/venexa-backup.sh, venexa-backup.service, venexa-backup.timer   (G7)
  restore-test.sh
deploy/
  terraform/azure/, terraform/digitalocean/
  cloud-init.yaml
  Caddyfile.template             (G16)
  venexa-api.service
  venexa.env.example             (G3)
  deploy.sh, render-env.sh, new-secrets.sh
  customers/_template.yml
```

No microservices, tenant tables, customer portal or billing system. Isolation comes from separate deployments, not from code.

## Definition of done for the model

- [ ] Linux staging passes the e2e suite and the PDF checks (R1).
- [ ] One web build and one API build serve two test deployments with different host names (R2).
- [ ] A brand-new database from the bootstrap script matches a migrated one (R3).
- [ ] A backup from the bucket restores and passes `CHECKDB`; the age alert fires when backups stop (R3).
- [ ] A test venue is provisioned end to end from the customer file in under half a day, and torn down with the off-boarding script leaving nothing behind (R4).
- [ ] The first real venue goes live with the go-live checklist signed (R5).
