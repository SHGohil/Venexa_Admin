# Venexa deployment cost estimation (per customer, per month)

*05 Dec 2026. USD, list prices, excluding tax.*

**Price labels:**
- **(C)** confirmed from the provider's official price list or API on 05 Dec 2026 (sources in `VENEXA_CLOUD_PROVIDER_COMPARISON.md`);
- **(E)** estimate.

Reserved or committed-use discounts (typically 30–60% on 1–3-year terms) are **not** applied.

## Assumptions (one venue)

| Item | Assumption | Basis |
|---|---|---|
| Users | 5–20 staff, a few customers on the portal at once | Venue size |
| Load | Peak under 10 parallel requests | Phase 15: 8 parallel users at p99 80 ms on one process |
| Compute | 2 vCPU, 4 GB RAM. With SQL Express on the same VM: 4 GB minimum (SQL needs 2 GB; Express uses up to 1.4 GB buffer pool) | Measured needs; SQL Server minimums |
| Database size | Under 1 GB for 5+ years | ~14 MB today; ~650 bookings a year at a real venue |
| Storage | 40–80 GB OS disk; 50 GB object storage for backups (35 days of compressed full + log backups is far less) | Database size |
| Bandwidth | Under 50 GB a month | Small pages; PDFs on request |
| Backups | Managed DB: built-in point-in-time restore. Express: nightly full + 15-minute logs to object storage, plus VM backups | Data residency policy |
| Monitoring | Shared uptime and heartbeat service across all customers, ~$50 a month total | (E) |

## 1. Budget deployment (single VM, SQL Express on the VM)

| Item | India: DigitalOcean BLR1 | UAE: Azure UAE North | Other: Hetzner (DE/FI/SG) |
|---|---|---|---|
| VM 2 vCPU / 4 GB | $24.00 (C) | B2s Linux $36.43 (C) | CPX22 €19.99 DE / €26.99 SG ≈ $22–30 (C, EUR) |
| VM backups | Weekly 20% $4.80 (C); daily 30% $7.20 (C) | ~$5 (E) | from €1.10 (C) |
| OS disk, public IP | Included | ~$6 (E) | Included |
| Object storage (backups) | Spaces $5.00 (C) (BLR1 availability to confirm) | Blob Cool 50 GB × $0.012 = $0.60 (C), plus operations ~$1 (E) | ~€5 (E) |
| SQL Server | Express, $0 | Express, $0 | Express, $0 |
| Shared monitoring share | ~$2 (E) | ~$2 (E) | ~$2 (E) |
| **Total** | **≈ $36 (weekly) – $38 (daily)** | **≈ $51** | **≈ $30–40** |

**Trade-offs:**
- **We** run the database backups (scripts, gap G7).
- One machine is a single point of failure. **RTO:** restore from backup or a VM backup, about 1–2 hours. **RPO:** 15 minutes, with log backups.

## 2. Recommended production deployment (VM + managed SQL Server)

| Item | India: Azure Central India | UAE: Azure UAE North |
|---|---|---|
| VM B2s Linux (2 vCPU, 4 GiB) | $32.70 (C) | $36.43 (C) |
| OS disk, public IP, bandwidth | ~$8 (E) | ~$8 (E) |
| Azure SQL Database S0 (10 DTU); S1 if reports are slow | $16.84 (C) (S1: $33.67) | $19.43 (C) (S1: $38.86) |
| Point-in-time restore (7 days included) | Included | Included |
| Long-term retention (weekly, 12 weeks) | ~$1 (E) | ~$1 (E) |
| Blob storage (exports, log archive), 20 GB | $0.22 (C) | $0.24 (C) |
| Shared monitoring share | ~$2 (E) | ~$2 (E) |
| VM backup (daily) | ~$5 (E) | ~$5 (E) |
| **Total (S0)** | **≈ $66** | **≈ $72** |
| **Total (S1)** | ≈ $83 | ≈ $91 |

**Why S0 first:**
- The workload is small and the memory-grant stall is fixed (performance report).
- Basic (5 DTU, $5.60–6.46) is possible for a very small venue, but leaves little headroom for Business Reports.
- **Verify on staging** before choosing per customer (G1).

**Alternative: AWS (Mumbai or UAE)** with EC2 t3.medium plus RDS SQL Server Express db.t3.small: **≈ $70–85 (E)**. Confirm with the AWS calculator, including whether Express is offered in me-central-1.

## 3. Higher-availability deployment

**Needs gap G13 first:** confirming the background jobs behave with two API instances, or a single job host.

| Item | India: Azure Central India | UAE: Azure UAE North |
|---|---|---|
| 2 × VM B2s Linux (two availability zones) | $65.40 (C) | $72.86 (C) |
| Load balancer / Application Gateway (TLS) | ~$20–25 (E) for a Standard Load Balancer with Caddy on each VM; an Application Gateway costs more (~$150+, E) | Same |
| Azure SQL S1 + active geo-replica S1 in the paired in-country region (South India / UAE Central) | $33.67 + $33.67 = $67.34 (C) | $38.86 + $38.86 = $77.72 (C) |
| Disks, IPs, bandwidth | ~$15 (E) | ~$15 (E) |
| Blob (geo-redundant within the country where offered) | ~$1 (E) | ~$1 (E) |
| Monitoring | ~$3 (E) | ~$3 (E) |
| **Total** | **≈ $170–175** | **≈ $190–195** |

**Effect:**
- **RTO:** minutes for an app VM failure; under 1 hour for a region failure (switch over to the geo-replica, redeploy the app in the paired region).
- **RPO:** seconds (geo-replica).
- **Everything stays in-country** (India → India, UAE → UAE).

## 4. Windows alternative (if the Linux verification fails)

| Item | India (Azure) | UAE (Azure) |
|---|---|---|
| B2s Windows instead of Linux | +$5.84 (C) | +$5.84 (C) |
| B2ms Windows instead of Linux | +$5.84 (C) | +$5.99 (C) |
| Lightsail Windows 4 GB instead of Linux 4 GB | +$20 (C) | n/a |

## 5. One-off and shared costs (not per month per customer)

| Item | Cost |
|---|---|
| Domain per customer | $10–20 a year (E); often the customer's own domain (a DNS record only) |
| TLS | $0 (Let's Encrypt via Caddy) |
| QuestPDF licence | $0 if our company qualifies for the Community licence; otherwise Professional ($999–1,999 one-off, both figures appear on QuestPDF's pages; confirm) |
| Engineering time per new customer | With automation (roadmap R4): ~½ day. Without it: 2–3 days (E) |
| Shared tooling | CI minutes, release store, uptime service, password vault: ~$50–100 a month total (E) |

## 6. Summary per customer

| Tier | India | UAE |
|---|---|---|
| Budget | ~$36–38 | ~$51 |
| **Recommended** | **~$66** | **~$72** |
| Higher availability | ~$170–175 | ~$190–195 |

Re-price each proposal with the provider's calculator on the day: prices and exchange rates change, and the (E) lines are estimates.
