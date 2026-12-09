# Venexa cloud provider comparison

*05 Dec 2026.*

**Price labels:**
- **Confirmed:** read from the provider's official price list or API on 05 Dec 2026; list price, USD unless stated, excluding tax.
- **Estimate:** not confirmed from an official source in this assessment; check in the provider's calculator before quoting.

Regions and services change: re-check before each customer proposal (sources at the end).

## 1. Region coverage for Venexa's customers

| Provider | India | UAE | Managed SQL Server | Notes |
|---|---|---|---|---|
| **Microsoft Azure** | Central India (Pune), South India (Chennai), West India (Mumbai) | **UAE North (Dubai), UAE Central (Abu Dhabi)** | **Azure SQL Database** (and SQL Managed Instance) | Prices for Central India and UAE North confirmed from the Azure retail price API. Both countries have two regions, so a disaster-recovery copy can stay in-country |
| **AWS** | Mumbai (ap-south-1), Hyderabad (ap-south-2) | **Middle East (UAE) me-central-1** | **Amazon RDS for SQL Server** (Express, Web, Standard, Enterprise) | RDS lists me-central-1. **Express edition availability per region not confirmed**: run `aws rds describe-orderable-db-instance-options --engine sqlserver-ex --region me-central-1`. Lightsail (simpler, bundled prices) lists Mumbai; UAE not listed |
| **Google Cloud** | Mumbai, Delhi | **No UAE region.** Doha (Qatar); Dammam (Saudi Arabia) is restricted to Saudi customers through a local partner | Cloud SQL for SQL Server | Not suitable for UAE residency |
| **Oracle Cloud (OCI)** | Mumbai, Hyderabad | **Dubai, Abu Dhabi** | **None for SQL Server** (VMs only; SQL Express on the VM) | Option B only |
| **DigitalOcean** | **Bangalore (BLR1)** | **None** | None (managed MySQL, PostgreSQL and others only) | Simple, predictable pricing; India budget option. Spaces availability in BLR1 not confirmed |
| **Hetzner** | **None** (Singapore nearest) | **None** | None | Germany, Finland, USA, Singapore only. Cheapest; for "other international" customers where those countries are acceptable |
| **Regional** (e.g. UAE-licensed local clouds; Indian MeitY-empanelled providers) | Several | Several | Usually VMs only | Consider when a customer or regulator requires a local or government-empanelled provider. Option B works on any of them |

## 2. Capability comparison

| | Azure | AWS | DigitalOcean | Hetzner | OCI | Google Cloud |
|---|---|---|---|---|---|---|
| Linux VMs | Yes | Yes (EC2, Lightsail) | Yes (Droplets) | Yes | Yes | Yes |
| Windows VMs | Yes (licence included) | Yes | No first-party Windows images | No first-party Windows images | Yes | Yes |
| Managed SQL Server | Azure SQL Database / MI | RDS for SQL Server | **No** | **No** | **No** | Cloud SQL (no UAE region) |
| SQL Server licensing | Included in Azure SQL; Express free on VMs | Included in RDS; Express free on EC2 | Express free on the VM; paid editions need our own licence (**SPLA** when hosting for third parties) | Same as DigitalOcean | Same as DigitalOcean | Included in Cloud SQL |
| Object storage | Blob Storage | S3 | Spaces | Object Storage | Object Storage | Cloud Storage |
| VM backups and snapshots | Azure Backup, snapshots | AWS Backup, snapshots | Weekly or daily backups (20% or 30% of the Droplet), snapshots | Backups (from €1.098 a month per server, confirmed page), snapshots | Block volume backups | Snapshots, Backup and DR |
| Monitoring | Azure Monitor | CloudWatch | Basic graphs and alerts (free) | Basic graphs | Monitoring service | Cloud Monitoring |
| Firewall | NSG | Security groups | Cloud Firewall (free) | Firewall (free) | Security lists | VPC firewall |
| TLS | Caddy / Let's Encrypt (any); App Gateway / Front Door | ACM with a load balancer, or Caddy | Caddy; load-balancer certificates | Caddy | Caddy | Caddy; managed certificates |
| Support | Paid plans | Paid plans | Ticket support included; paid tiers | Ticket support included | Paid plans | Paid plans |
| Data residency fit for India / UAE | ✔ / ✔ | ✔ / ✔ | ✔ / ✘ | ✘ / ✘ | ✔ / ✔ | ✔ / ✘ |

## 3. Prices relevant to one Venexa deployment

**Azure, confirmed** (retail price API; month = 730 hours or 30.42 days):

| Item | Central India | UAE North |
|---|---|---|
| VM B2s Linux (2 vCPU, 4 GiB) | $0.0448/h → **$32.70/mo** | $0.0499/h → **$36.43/mo** |
| VM B2s Windows | $0.0528/h → $38.54/mo | $0.0579/h → $42.27/mo |
| VM B2ms Linux (2 vCPU, 8 GiB) | $0.0896/h → $65.41/mo | $0.0998/h → $72.85/mo |
| VM B2ms Windows | $0.0976/h → $71.25/mo | $0.108/h → $78.84/mo |
| VM B4ms Linux (4 vCPU, 16 GiB) | $0.179/h → $130.67/mo | $0.200/h → $146.00/mo |
| Azure SQL Database Basic (5 DTU, 2 GB) | $0.1841/day → **$5.60/mo** | $0.2125/day → **$6.46/mo** |
| Azure SQL Database S0 (10 DTU) | $0.5536/day → **$16.84/mo** | $0.6387/day → **$19.43/mo** |
| Azure SQL Database S1 (20 DTU) | $1.107/day → **$33.67/mo** | $1.2774/day → **$38.86/mo** |
| Blob Storage Cool LRS | $0.011/GB-month | $0.012/GB-month |

The Azure API labels the non-Windows B-series meters without an OS name; they are taken as the Linux rate (Windows has its own labelled meter).

Not looked up: managed disk ($ for a 32–64 GB OS disk), public IP and outbound bandwidth. **Estimate** $5–10 a month together.

**DigitalOcean, confirmed** (pricing pages):
- **Basic Droplets:** 2 GiB/1 vCPU $12; 2 GiB/2 vCPU $18; **4 GiB/2 vCPU $24**; 8 GiB/4 vCPU $48 a month.
- **Backups:** 20% of the Droplet price (weekly) or 30% (daily). Snapshots $0.06/GB-month.
- **Spaces:** $5 a month for 250 GiB storage and 1 TiB transfer; then $0.02/GiB storage and $0.01/GiB transfer.

**Hetzner, confirmed** (Regular Performance page, EUR excluding VAT):
- **CPX22** (2 vCPU, 4 GB): Nuremberg €19.99; Helsinki €16.99; **Singapore €26.99**.
- **CPX32** (4 vCPU, 8 GB): Nuremberg €35.99; Singapore €49.49.
- **Backups:** "from €1.098" a month.

**AWS Lightsail, confirmed** (pricing page):
- **Linux:** 4 GB/2 vCPU $24; 8 GB/2 vCPU $44.
- **Windows:** 4 GB $44; 8 GB $74.
- **Managed database bundles:** from $15, engines not stated on the page; Lightsail databases are MySQL or PostgreSQL (estimate: **not SQL Server**).
- **Object storage:** $1–5 bundles. **Snapshots:** $0.05/GB-month.
- **Regions:** Mumbai is listed, with half the transfer allowance.

**AWS EC2 and RDS** in Mumbai and UAE: **estimate only.** A t3.medium Linux instance is around $30–35 a month in either region. RDS for SQL Server Express on db.t3.small is around $35–45 a month. Confirm with the AWS calculator.

**OCI** (Dubai, Mumbai): **estimate only.** Low-cost flexible VMs; check the OCI calculator.

## 4. SQL Server licensing notes

- **SQL Server Express** is free for production use on Windows and Linux. Limits: 1,410 MB buffer pool (confirmed, Microsoft); 10 GB per database (widely documented; confirm on Microsoft's editions page).
  - Venexa uses about 14 MB, and a real venue adds about 650 bookings a year.
- **Standard or Enterprise on our own VMs** for customers is "hosting for third parties". Under Microsoft licensing that normally needs **SPLA** (Services Provider License Agreement) or licence-included cloud images. **Avoid it:** use Express or a managed service where the licence is included.
- **Managed services** (Azure SQL, RDS, Cloud SQL) include the licence in the price.

## 5. Other dependencies affected by region

| Dependency | Finding | Action |
|---|---|---|
| **Razorpay** | Built for Indian businesses. Its international product is for *Indian* merchants selling abroad; **no UAE-merchant onboarding found** | UAE customers need a different payment gateway (product work, gap G5) |
| **WhatsApp Cloud API** (Meta) | Global | Processor; list in the customer agreement |
| **Anthropic API** (assistant, off by default) | Processes masked facts outside the customer's country | Off unless the customer agrees in writing |
| **Google Fonts** | Visitors' browsers contact Google | Self-host the fonts (gap G15) |
| **QuestPDF** | Community licence: free only for organisations under US$1M annual gross revenue and not publicly traded (licence v3.0, dated 6 Jul 2026, per QuestPDF's pages) | **Our** company's eligibility must be checked; else a Professional or Enterprise licence (gap G14) |

## 6. Recommendation by customer region

| Customer region | First choice | Budget choice | Avoid |
|---|---|---|---|
| **India** | Azure Central India (VM + Azure SQL S0); DR copy in South India | DigitalOcean BLR1 (VM + SQL Express) | Hetzner (no India region) |
| **UAE** | Azure UAE North (VM + Azure SQL S0); DR copy in UAE Central | OCI Dubai or AWS me-central-1 (VM + SQL Express); confirm prices | DigitalOcean, Hetzner, Google Cloud (no UAE region) |
| **Other** | Azure or AWS region in that country | Hetzner or DigitalOcean if the country (or an acceptable one) is served | A region outside the country without a residency assessment |

## Sources

- [Azure retail prices API](https://prices.azure.com/api/retail/prices) (queried for SQL Database Basic, S0, S1; B-series VMs; Cool LRS blob; Central India and UAE North)
- [DigitalOcean Droplet pricing](https://www.digitalocean.com/pricing/droplets)
- [DigitalOcean Spaces pricing](https://www.digitalocean.com/pricing/spaces-object-storage)
- [DigitalOcean regional availability](https://docs.digitalocean.com/platform/regional-availability/)
- [DigitalOcean BLR1 announcement](https://www.digitalocean.com/blog/introducing-our-bangalore-region-blr1)
- [Hetzner Cloud](https://www.hetzner.com/cloud)
- [Hetzner Regular Performance plans](https://www.hetzner.com/cloud/regular-performance)
- [Hetzner Cloud locations](https://docs.hetzner.com/cloud/general/locations/)
- [AWS Lightsail pricing](https://aws.amazon.com/lightsail/pricing/)
- [Amazon RDS regions](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/Concepts.RegionsAndAvailabilityZones.html)
- [Licensing Microsoft SQL Server on Amazon RDS](https://docs.aws.amazon.com/en_us/AmazonRDS/latest/UserGuide/SQLServer.Concepts.General.Licensing.html)
- [Google Cloud Doha region](https://cloud.google.com/blog/products/infrastructure/new-google-cloud-region-now-open-in-qatar?hl=en)
- [Google Cloud Dammam region access](https://docs.cloud.google.com/docs/dammam-region-access)
- [Oracle Cloud public regions (UAE page)](https://www.oracle.com/ae/cloud/public-cloud-regions/)
- [SQL Server 2022 on Linux editions](https://learn.microsoft.com/en-us/sql/linux/sql-server-linux-editions-and-components-2022)
- [SQL Server 2022 editions](https://learn.microsoft.com/sql/sql-server/editions-and-components-of-sql-server-2022)
- [Razorpay international payments](https://razorpay.com/international/)
- [Razorpay Tabby for UAE shoppers](https://razorpay.com/docs/payments/payment-methods/tabby.md)
- [QuestPDF licence guide](https://www.questpdf.com/license/guide.html)
- [QuestPDF pricing](https://questpdf.com/pricing.html)
