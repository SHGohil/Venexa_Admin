# Venexa customer data residency and security policy

*05 Dec 2026. Draft for approval. Applies to every hosted Venexa deployment (one customer = one venue = one dedicated deployment).*

**Not legal advice.** The legal summaries below come from public commentary (sources at the end). Each customer agreement should be reviewed by a lawyer in the customer's country.

## 1. Principles

1. **One customer, one set of resources.** Each customer has its own VM, database, storage bucket, secrets, backups and DNS record. No two customers share a database, a bucket, a backup set or a secret.
2. **Data stays in the customer's country** by default: primary systems, backups, disaster-recovery copies and logs. A different country needs the customer's written agreement.
3. **We are the processor;** the customer (the venue) is the controller of its guests' data. Our access is for operating the service only.
4. **Least access.** Engineers reach customer systems only through our VPN or allow-listed addresses with MFA, and only for tickets, deployments and incidents.
5. **Shared tooling never holds customer data.** Source code, CI, release artifacts, provisioning templates and the uptime monitor contain no business data and no personal data.

## 2. What counts as customer data

| Data | Where it lives | Notes |
|---|---|---|
| Bookings, customers (names, phones, e-mails), payments, invoices, documents, audit records, users | Customer database | Personal data |
| Venue logo | Customer database | |
| Database backups and exports | Customer bucket, customer region | Encrypted |
| Application logs | Customer VM (30 days), optionally the customer bucket | Phone and e-mail masked since Phase 12; may still contain names in error details |
| Generated PDFs, Excel exports | Created on request, downloaded by the user; not stored on the server | |
| Health status | Shared uptime monitor | **Not** customer data: status codes and response times only |

## 3. Region rules

| Customer country | Primary | Disaster-recovery copy | Not allowed without written agreement |
|---|---|---|---|
| India | An Indian region (e.g. Azure Central India, DigitalOcean BLR1, AWS Mumbai) | A second Indian region (e.g. Azure South India, AWS Hyderabad) | Any region outside India |
| UAE | A UAE region (Azure UAE North, AWS me-central-1, OCI Dubai) | The other UAE region (UAE Central, OCI Abu Dhabi) | Any region outside the UAE |
| Other | That country if a suitable region exists; otherwise the nearest acceptable country, agreed in writing | Same country as primary | Unstated regions |

**Legal background** (to confirm with counsel per customer):
- **India: DPDP Act 2023 and DPDP Rules 2025.**
  - Cross-border transfer is allowed except to countries the government restricts (Section 16, Rule 15). Commentary reports these provisions take effect around May 2027.
  - Sector rules (e.g. payments data under RBI rules) can be stricter.
  - Keeping data in India avoids the question entirely.
- **UAE: Federal Decree-Law 45 of 2021 (PDPL).**
  - Transfers abroad are allowed to countries with adequate protection, or under listed exceptions (Articles 22–23). Implementing regulations were still awaited in the sources found.
  - Free zones (DIFC, ADGM) have their own laws.
  - Keeping data in the UAE avoids the question.

## 4. Third parties that receive personal data

The customer agreement must list these (sub-processors):

| Service | Data | When | Default |
|---|---|---|---|
| Cloud provider (per customer) | Everything, encrypted at rest | Always | Required |
| E-mail provider (SMTP) | Recipient address, message content | Password resets, documents, notifications | Customer's choice of provider |
| WhatsApp Cloud API (Meta) | Phone number, message content | If the venue enables WhatsApp | Off until configured |
| Razorpay | Payer details, amount | If online payments are on (India only) | Off until configured |
| Anthropic API (assistant) | Masked booking facts | Only if the assistant is switched on | **Off**; on only with written agreement |
| Google Fonts | Visitor IP address (browser request) | Every page, until gap G15 is fixed | To be removed |

## 5. Security controls (every deployment)

| Area | Control |
|---|---|
| Network | Firewall allows 80/443; SSH only from our VPN or allow-listed IPs; database port never public. A managed database uses private access or a firewall rule for the VM only |
| Transport | TLS 1.2+ (Caddy, Let's Encrypt), HSTS, HTTP → HTTPS redirect |
| At rest | Provider disk encryption (default on Azure, AWS, DigitalOcean); Azure SQL TDE (default); bucket encryption on; backups encrypted |
| Secrets | Unique per customer; in our vault and `/etc/venexa/venexa.env` only; never in Git; rotated on staff departure or suspicion of leak |
| Application | Phase 15 controls: JWT key ≥ 32 characters, https-only CORS origins, rate-limited sign-in, permissions on every endpoint, Swagger off in Production, error bodies without internals |
| OS | Ubuntu LTS, automatic security updates, monthly reboot window, fail2ban on SSH, no password SSH |
| Engineer access | Individual accounts, SSH keys, MFA on the VPN or jump host, access logged. No shared root password |
| Customer admin accounts | Created by the provisioning script with a one-time password; changed at first sign-in |

## 6. Backup policy

| | Managed database (Azure SQL / RDS) | SQL Express on the VM |
|---|---|---|
| Frequency | Continuous (point-in-time restore) | Full nightly; log every 15 minutes |
| Retention | Point-in-time 14 days; weekly long-term copies 12 weeks | 35 days in the bucket; 3 days on the VM |
| Location | Same region; geo copy to the in-country paired region (HA tier) | Customer bucket, same region |
| VM backups | Daily, 7 days | Daily, 7 days |
| Encryption | Provider default | Bucket encryption; transport over TLS |
| Verification | Quarterly restore test under another name with `DBCC CHECKDB`; recorded | Same |
| RPO / RTO targets | ≤ 5 min / ≤ 2 h (recommended tier) | ≤ 15 min / ≤ 2 h (budget tier) |

## 7. Retention and deletion

| Event | Action | Time limit |
|---|---|---|
| Live operation | Venue decides what business data to keep; logs 30 days; backups as §6 | |
| Customer leaves | 1. Export the database (`.bak` or `.bacpac`) and give it to the customer over a secure link. 2. Keep the deployment read-only for an agreed period (default 30 days). 3. Delete the VM, database, bucket (including versions), snapshots, VM backups, DNS record, TLS material and vault entries. 4. Issue a deletion confirmation listing the resources and dates | Deletion within 30 days of the end of the read-only period. Provider-held backups expire under their own retention (state it in the confirmation) |
| Customer asks to delete a person's data | Venue does it in the app (or we do it under a ticket); backups age out under §6 | As the law requires |
| Engineer copies data for support | Not allowed by default. If unavoidable: written approval, kept in the customer's region, deleted within 7 days, logged | |
| Test data | Only throwaway databases; never production copies outside the customer's region | |

## 8. Incidents

- Suspected breach → contain (rotate secrets, isolate the VM) → preserve logs → inform the customer without undue delay so they can meet their own reporting duties.
- Record the timeline, the data involved and the actions taken.
- India's DPDP Rules and the UAE PDPL both contain breach-notification duties; the customer agreement should set our notice period (e.g. 24–72 hours).

## Sources

- [DPDP Act Section 16](https://dpdpa.com/dpdpa2023/chapter-4/section16.html)
- [SFLC.in on DPDP Rules 2025, data transfers](https://sflc.in/dpdp-rules-2025-significant-data-fiduciaries-and-data-transfers/)
- [Hogan Lovells: DPDP Act brought into force](https://ca.hoganlovells.com/en/publications/indias-digital-personal-data-protection-act-2023-brought-into-force-)
- [DLA Piper: UAE transfers](https://www.dlapiperdataprotection.com/index.html?c=AE&t=transfer)
- [Clifford Chance: data transfers in the UAE and KSA](https://www.cliffordchance.com/insights/resources/blogs/talking-tech/en/articles/2025/03/doing-business-in-the-middle-east--data-transfers-in-the-uae-and-ksa.html)
- [US ITA: UAE cross-border data flows](https://www.trade.gov/market-intelligence/united-arab-emirates-allows-cross-border-data-flows-personal-data)
