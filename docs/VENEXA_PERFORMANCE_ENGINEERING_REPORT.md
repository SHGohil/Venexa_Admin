# Venexa performance engineering report

*05 Dec 2026. Covers `Venexa_Admin` (Angular 22) and `Venexa_API` (.NET 10, SQL Server Express 16 on the development machine).*

*Every number below was measured in this session on local throwaway databases (`VenexaPreview`, a fresh `VenexaE2E` copy, the test suite's own databases). Nothing touched production. Where something was not measured, it says so.*

## 1. Summary

**The application-wide stall (PERF-1 in the Phase 13 report) is fixed in code.** The cause was narrower than Phase 13 thought:
- **Not** four heavy queries, and not missing indexes or locks.
- **Two queries asked SQL Server for ~10.5 MB of working memory each while using 0.1–0.3 MB.** They sort or de-duplicate rows with `nvarchar(max)` columns, which SQL Server budgets at a large size.
- On this server the whole pool for query memory is 47 MB. Four such requests filled it, and *every* other query queued behind them (`RESOURCE_SEMAPHORE`), for up to 25 s.
- **The fix:** both queries now sort only narrow keys. Same rows, same order, same API. No schema change.

**Under the same 4-minute, 4-caller load (§3.2):**

| | Before | After |
|---|---|---|
| Requests completed | 1,464 | **3,782** |
| p99 | 24,953 ms | **278 ms** |
| Slowest request | 25,553 ms | **1,096 ms** |
| Requests over 2 s | 36 | **0** |
| Memory waits seen | 460 | **0** |

At twice that load (8 callers) the slowest request was 586 ms.

**Frontend:**
- **Excel library:** SheetJS (`xlsx`) was downloaded with every staff page. It now loads only when someone exports.
- **Phone layout shift:** an empty grid row in the shell caused it on several pages (CLS up to 0.20; 0.10 is the "good" limit). Fixed.
- **Fonts:** one unused font family is no longer downloaded.

**Updated performance score: 7.5 / 10** (was 5). The evidence is in §8. On a throttled phone the first load still takes about 5 s to show its main content, because of the bundle structure (§7).

## 2. How it was measured

| What | How |
|---|---|
| **Backend load** | `pprobe.cjs`: 4 parallel callers (and 8 for headroom), 4 minutes, 12 endpoints in rotation (the heavy lists, calendar, day operations, reports, dues, notifications, follow-ups), 200 ms pause between calls, signed in as Admin. Per-endpoint p50/p95/max. |
| **Database** | Two sources: `sys.dm_exec_requests` polled every 250 ms during the probe (wait types), and `sys.dm_exec_query_stats` (memory grant requested vs used, elapsed time, reads per statement). Column types and indexes were read from the catalog. |
| **Frontend build served** | An optimised build exactly like production (`--configuration production,preview`: minified, hashed, the same bundles) pointed at the local API, served with gzip and long cache headers by a small static server. The real production configuration points at the live API, so it was not used. |
| **Frontend metrics** | `feperf.cjs`, Chrome via Playwright: 11 pages (the staff pages, the customer pages, sign-in), each loaded cold 3 times; medians reported. **LCP** and **CLS** from the browser's own PerformanceObserver. **INP** from the Event Timing API around one real click (a tab, else the first button), so it is an indication, not field data. Also: transfer size, API calls, duplicates, JS heap, and 18 in-app navigations. |
| **Profiles** | **Desktop:** 1440×900, no throttling. **Phone:** 390×844, CPU slowed 4×, 1.6 Mbit/s with 150 ms latency. |
| **Not measured** | API process CPU and memory, the connection-pool size in use, Firefox and Safari, field (real-user) data. |

## 3. Backend and database

### 3.1 Root cause of the stalls (Critical)

**Evidence: baseline probe**
- **Load:** 4 callers, 4 minutes, 1,464 requests, 0 errors.
- **Timings:** p50 20 ms, p95 57 ms, **p99 24,953 ms, max 25,553 ms**; 36 requests over 2 s.
- **Who stalled:** 8 different endpoints at the same moments, including tiny ones (`SpecialDates` runs one query over a few rows and took 24.8 s).
- **Waits:** the database showed **460** samples of waiting queries, **all `RESOURCE_SEMAPHORE`**, i.e. waiting for a query memory grant. No lock waits.

**The queries that took the memory** (`sys.dm_exec_query_stats`, top by grant):

| Query (endpoint) | Memory requested | Memory used | Worst time |
|---|---|---|---|
| Events page: `SELECT e.* … ORDER BY EventDate DESC, EventsId DESC OFFSET … FETCH` (`GET Events/{status}/status?page=`) | **10,776 KB** | 144 KB | 11,586 ms |
| Executives: `SELECT DISTINCT COALESCE((SELECT TOP 1 UserName …), PersonName) FROM Events` (`GET Insights/filters`) | **10,464 KB** | 320 KB | — |
| Everything else | 1,024–1,392 KB (SQL Server's floor) | 16–104 KB | — |

**Why so much:**
- `Events` has **six `nvarchar(max)` columns**: `GuestName`, `VenueIds`, `EventTimeIds`, `Phonenumber`, `Comment`, `PersonName`.
- A sort or a hash `DISTINCT` that carries such a column is budgeted at a large assumed width. The values are short; the reservation is not.
- On SQL Server Express here the query memory pool is **47 MB** (target 476 MB). Four of these requests filled it.
- SQL Server grants memory in turn, so every later query (even one needing 1 MB) queued until a grant freed up or the query-wait timeout (25 × the query's cost) passed. That explains the ~25 s ceiling and why unrelated endpoints froze together.

**Location:**
- `Venexa_API/Controllers/EventsController.cs` `PageAndMapAsync` (used by `GET Events/{status}/status` and `GET Events/{u}/{r}`, so by the Daily Report, Confirmed Events, the dashboard and others);
- `Venexa_API/Controllers/InsightsController.cs` `Filters`.

**User impact:** in Phase 13 this failed the speed test (p95 15.3 s) and made three end-to-end tests time out waiting for pages. In use, any page could freeze for up to 25 s while a colleague opened a list.

### 3.2 Change made and its effect

| Change | Detail | Contract |
|---|---|---|
| **B1:** Events lists sort only keys | **Paged:** select the page's ids in order (sorting `EventDate`, `EventsId` only), then load those rows by id and keep that order. **Unpaged:** read the rows without `ORDER BY` and apply the same order in memory (a missing date still sorts last when newest first, as in SQL Server). | Same body, same order, same `X-Total-Count`; the id list comes from the caller's visible events, so visibility is unchanged |
| **B2:** Executives built from narrow pairs | Read `(OwnerUserId, PersonName)` per event, the owners' user names in one query, then pick the name, trim it and de-duplicate in memory. Names are compared case-insensitively, as the database's `DISTINCT` did. | Same list, same order |

**Probe after the change**, same machine, data and load:

| Measure | Before | After | After, 8 callers |
|---|---|---|---|
| Requests in the window | 1,464 (4 min) | **3,782** (4 min) | 6,186 (3 min) |
| Errors | 0 | 0 | 0 |
| p50 | 20 ms | 29 ms | 19 ms |
| p95 | 57 ms | 140 ms | 69 ms |
| **p99** | **24,953 ms** | **278 ms** | 148 ms |
| **Slowest** | **25,553 ms** | **1,096 ms** | 586 ms |
| Requests over 2 s | 36 | **0** | 0 |
| `RESOURCE_SEMAPHORE` samples | 460 | **0** | — |
| Largest grant requested | 10,776 KB | **1,680 KB** | — |

**Reading the p50 and p95:**
- **p50 and p95 rose a little at 4 callers** because 2.6× as many requests now run instead of waiting in a queue, so the machine was busier. Before, the callers spent most of the window stalled.
- **At 8 callers** (a fresh, warmer run), p95 was 69 ms.

**Per endpoint at 4 callers:**

| Endpoint | Before p95 / max (ms) | After p95 / max (ms) |
|---|---|---|
| Confirmed events page | 11,626 / 25,056 | 149 / 497 |
| Day operations | 94 / 25,154 | 198 / 676 |
| Reports | 754 / 25,553 | 289 / 684 |
| Special dates | 27 / 24,816 | 44 / 807 |

`pprobe-baseline.json` and `pprobe-after.json` hold every endpoint.

### 3.3 Other backend findings

| Finding | Severity | Evidence | Status |
|---|---|---|---|
| **N+1 queries** | — | `perf.spec` fails any call with 30+ database commands. The Phase 13 run found none; the previous query-count work (T37: Day Operations 107 → 13 commands, notifications 81 → 8, calendar 22 → 7) is guarded by `QueryCountTests` | None found |
| **Indexes** | Low | `Events` has indexes on every date and foreign-key filter (EventDate, CreatedDate, status, customer, owner, hold expiry…). The heavy reads are small: worst 123 logical reads | No missing index found |
| **Root cause in the schema: six `nvarchar(max)` columns on `Events`** | High (latent) | §3.1. B1/B2 remove the two queries that hit it, but any new query that sorts whole `Events` rows will repeat the problem | **Needs approval:** a migration giving them bounded lengths (e.g. `PersonName` 100, `Phonenumber` 20, `GuestName` 200, `VenueIds`/`EventTimeIds` 200; `Comment` can stay max). First check the live data's longest values. |
| **Read Committed Snapshot is off** | Low | No lock waits were seen in either probe | Recommend switching it on with the production database (removes reader/writer blocking); needs approval |
| **Production SQL Server size** | Medium | Express caps memory; 47 MB for all query grants | Still recommended (Standard or Azure SQL, `max server memory` set), but no longer the only defence |
| **Unpaged dashboard list** | Low | The dashboard reads `Events/0/status?exact=true&when=upcoming` without paging (48 kB) | Recommend a count endpoint or a page; needs an API addition |
| **Notifications on every page** | Low | `GET EventNotifications` is called on every staff page for the bell (54 kB, 37 ms p50) | Recommend a count-only call for the bell; needs an API addition |

## 4. Frontend

### 4.1 Baseline findings

**Bundles** (production build): initial **1.07 MB raw / 244 kB compressed** (main 914 kB, styles 120 kB, polyfills 36 kB). Every staff page also loaded:
- **A 1.29 MB lazy chunk (339 kB compressed)** containing SheetJS (`xlsx`), ng-select, file-saver and every screen of `UsermoduleModule`. SheetJS is used only by two Excel export buttons.
- ApexCharts (279 kB compressed) on the dashboard and reports only (lazy, correct).

**Fonts:**
- **Before:** four families from Google Fonts (Inter, Manrope, DM Serif Display, Plus Jakarta Sans), about 200 kB on a cold load.
- **Plus Jakarta Sans:** a scan of every page in both skins found **no element rendered in it**. The old `theme.css` gives `body` that font for an instant before the Luxe skin applies, which is enough to trigger the download.

**Layout shift on the phone** (`cls.cjs` attributes each shift to its element):

| Page | Shift |
|---|---|
| Booking | 0.201 |
| Invoice | 0.185 |
| Payments | 0.108 |
| Operations | 0.101 |
| Calendar | 0.146 |

All but the calendar are the same shift: `.ui-main` moving up by 85–170 px. **Cause:** the shell is a grid at least as tall as the screen. On a phone the sidebar is a fixed drawer but still owns a grid row. While the page is shorter than the screen (still loading), the grid hands the spare height to that empty row. When content arrives, the row shrinks back to 0 and the page jumps.

**Requests:** no duplicate API calls on any page measured. The dashboard makes 21 calls (its sections load independently).

**Navigation and memory:**
- In-app navigation on desktop: 60–160 ms.
- JS heap: 8–18 MB per page, and 22.5 MB after 18 navigations; no growth pattern suggesting a leak.

### 4.2 Changes made

| Change | Files | Effect (measured) |
|---|---|---|
| **F1:** SheetJS loads on first export (`await import('xlsx')` in the two export functions) | `usermodule/dailyreport/dailyreport.component.ts`, `usermodule/insights/insights.component.ts` | The shared chunk drops from 1.29 MB to **1.01 MB** (339 → ~178 kB compressed). SheetJS is its own 430 kB (119 kB) chunk, fetched once on the first export. Cold staff pages transfer **~120 kB less** (payments 912 → 792 kB, booking 914 → 794 kB). The workbook built is unchanged; the e2e suite reads the Excel file back |
| **F2:** Plus Jakarta Sans removed from the font link | `src/index.html` | One font request and 27 kB less. Nothing renders in it (scan above); anything that would falls back to the system font |
| **F3:** On screens under 992 px the shell grid's rows are `min-content 1fr` | `assets/ui/luxe/shell.css` | Phone CLS: booking 0.201 → **0.000**, invoice 0.188 → **0.003**, payments 0.111 → **0.003**, operations 0.102 → **0.001** |

### 4.3 Before and after (medians of 3 cold loads)

**Desktop** (1440×900):

| Page | LCP before → after (ms) | CLS before → after | Transfer before → after (kB) | Ready before → after (ms) |
|---|---|---|---|---|
| Dashboard | 1,312 → **560** | 0.000 → 0.003 | 1,345 → 1,225 | 1,886 → 1,089 |
| Calendar | 1,212 → **472** | 0.000 → 0.000 | 867 → 747 | 1,658 → 984 |
| Daily Report | 1,076 → **424** | 0.000 → 0.002 | 884 → 764 | 1,583 → 930 |
| Payments | 412 → 372 | 0.000 → 0.006 | 912 → 792 | 922 → 907 |
| Reports | 416 → 492 | 0.000 → 0.000 | 1,189 → 1,069 | 933 → 960 |
| Operations | 408 → 424 | 0.000 → 0.005 | 818 → 698 | 892 → 919 |
| Booking | 416 → 384 | 0.000 → 0.001 | 914 → 794 | 979 → 935 |
| Invoice | 404 → 408 | 0.000 → 0.008 | 956 → 836 | 952 → 935 |
| Customer page | 732 → 232 | 0.000 → 0.001 | 511 → 484 | 1,300 → 854 |
| Enquiry page | 240 → 196 | 0.012 → 0.012 | 415 → 389 | 805 → 827 |
| Sign-in | 208 → 216 | 0.000 → 0.000 | 411 → 384 | 785 → 933 |

**Reading the desktop table:**
- **The dashboard, calendar and Daily Report gains are mostly backend.** These pages read the event lists and notifications that queued behind the memory grants (the baseline ran on the same API, before B1/B2). The frontend changes alone account for the smaller transfer. They cannot be separated exactly from this data.
- **Pages already under 500 ms** moved within measurement noise (±50 ms).
- **INP** stayed at 0–56 ms everywhere.

**Phone** (390×844, CPU 4×, 1.6 Mbit/s, 150 ms):

| Page | LCP before → after (ms) | CLS before → after |
|---|---|---|
| Dashboard | 5,768 → 6,180 | 0.005 → 0.026 |
| Calendar | 5,492 → 4,916 | 0.146 → **0.110** |
| Daily Report | 5,516 → 5,248 | 0.007 → 0.006 |
| Payments | 5,540 → 4,796 | **0.111 → 0.003** |
| Reports | 5,652 → 5,316 | 0.002 → 0.002 |
| Operations | 5,444 → 4,836 | **0.102 → 0.001** |
| Booking | 5,396 → 4,936 | **0.202 → 0.000** |
| Invoice | 5,752 → 5,344 | **0.188 → 0.003** |
| Customer page | 2,836 → 2,828 | 0.001 → 0.001 |
| Enquiry page | 2,660 → 2,536 | 0.024 → 0.024 |
| Sign-in | 2,380 → 2,340 | 0.000 → 0.000 |

**Reading the phone table:**
- **LCP:** throttled LCP improved 0.3–0.7 s on most staff pages. The dashboard's was within noise (3 samples on a throttled profile vary by ±0.5 s). **Staff pages still need about 5 s on this profile** (see §7).
- **Calendar CLS:** what remains (0.110) has a different cause. An element above the hall list grows 44 px after the data loads, pushing `.cal-halls`, the summary and the agenda down. That is a calendar layout matter, left as a recommendation so as not to redesign an approved screen.

## 5. Issue register

| ID | Severity | Location | Root cause | Evidence | User impact | Fix | Regression risk | Status |
|---|---|---|---|---|---|---|---|---|
| P-1 | **Critical** | `EventsController.PageAndMapAsync`, `InsightsController.Filters` | Sorting or de-duplicating `nvarchar(max)` rows reserves ~10 MB of query memory each; the 47 MB pool fills and all queries queue | §3.1: 460 `RESOURCE_SEMAPHORE` samples, p99 24.9 s | Any page could freeze up to 25 s | B1, B2 | Low: same rows and order; 625 backend tests and the e2e suite | **Fixed**, verified (§3.2) |
| P-2 | High (latent) | `Events` table | Six `nvarchar(max)` columns | Catalog | A future whole-row sort brings P-1 back | Bounded column lengths | Medium: data must fit; a migration | **Needs approval** |
| P-3 | Medium | Staff bundle | SheetJS in the shared lazy chunk | Bundle scan | ~120 kB more on every cold staff page | F1 | Low | **Fixed** |
| P-4 | Medium | `shell.css` (phone) | The empty sidebar grid row takes spare height while loading | `cls.cjs` attribution | Content jumps 85–170 px on four pages | F3 | Low: CSS on screens under 992 px; the sweep tests ran on it | **Fixed** |
| P-5 | Medium | Staff bundle | `UsermoduleModule` holds nearly every screen: a 1.01 MB chunk on every staff page, plus main 914 kB | Build output | ~5 s LCP on a throttled phone | Split the module by area (lazy routes per area), or `@defer` heavy blocks | Medium to high: touches every route | **Recommendation**, needs approval |
| P-6 | Low | Fonts | Unused family | Font scan | 27 kB | F2 | Very low | **Fixed** |
| P-7 | Low | Calendar (phone) | An element above the hall list appears after data loads | `cls.cjs` | CLS 0.11 | Reserve its height | Low | Recommendation |
| P-8 | Low | Header bell, dashboard | Full notification list on every page; unpaged upcoming list on the dashboard | Transfer breakdown | 54 kB + 48 kB | Count-only endpoints | Low, but an API addition | Recommendation, needs approval |
| P-9 | Low | Database settings | Read Committed Snapshot off | Catalog; no lock waits seen | None measured | Switch on in production | Low | Recommendation |
| P-10 | Medium | Hosting | SQL Server Express memory caps | §3.1 | Less headroom as data grows | Production SQL edition and memory | — | Recommendation (deployment) |

## 6. Tests run

| Suite | Result |
|---|---|
| Backend unit and integration (`dotnet test`) | **625 / 625 passed** (39 s), after the change |
| Backend Release build | **Succeeded**, 0 warnings, 0 errors |
| Frontend unit tests | **None exist** (`ng test` is the old theme's scaffolding); not run |
| Frontend optimised build (production settings) | **Succeeded**; initial 1.07 MB / 244 kB compressed (unchanged; the savings are in lazy chunks) |
| Lint on the changed files | 20 and 4 findings, the same as before the change |
| End-to-end, full suite, fresh database (finance, payments, invoices, bookings, operations, customer pages, roles, accessibility and `perf.spec`) | **165 / 165 passed** (7.1 min; the Phase 13 run was 161 / 165 in 12.7 min). `perf.spec` now passes: 118 calls over 44 pages, server p50 4 ms, **p95 123 ms (was 15,317), slowest 178 ms (was 17,453)**, no call with 30+ commands (`ui-review/perf-engineering/perf-spec-after.md`) |
| Concurrent load (`pprobe.cjs`) | 4 callers: 0 over 2 s, max 1,096 ms. 8 callers: 0 over 2 s, max 586 ms. 0 errors in either |

## 7. Remaining risks

1. **Phone first load.** About 5 s to the main content on a throttled phone profile, set by the 914 kB main bundle and the 1.01 MB screen chunk (P-5). On a typical office desktop it is under 0.6 s.
2. **The schema (P-2)** still invites the stall back for any new query that sorts whole `Events` rows. Until the columns are bounded, a code review rule is the only guard: select only needed columns, sort keys not rows.
3. **Production database size and settings (P-9, P-10)** are unknown until hosting is chosen.
4. **Not measured:** real-user (field) Core Web Vitals, API process CPU and memory under load, Firefox and Safari.

## 8. Updated score: 7.5 / 10

**Raised from 5** because:
- the reproducible multi-second stalls are gone (0 requests over 2 s, max 1.1 s at 4 callers, 0.6 s at 8; it was 25.5 s);
- desktop LCP is 0.2–0.6 s on every page measured;
- phone layout shift is within the "good" limit on every page but the calendar;
- every staff page downloads ~120 kB less.

**Not higher** because:
- the phone first load is still about 5 s on a throttled profile;
- the schema cause is still in place;
- production hosting is unmeasured.

## 9. Recommended next steps, in order

1. **Approve P-2:** a migration giving `Events`' text columns realistic lengths, after checking the live data's longest values.
2. **Choose the production database** (P-10); switch on Read Committed Snapshot there (P-9).
3. **Split `UsermoduleModule`** into lazy areas (P-5), with the full e2e suite as the guard. This is the largest remaining frontend gain.
4. **Count-only endpoints** for the bell and the dashboard's upcoming list (P-8).
5. **Reserve the calendar's late element height** (P-7).
6. **Run the probe and `perf.spec` against the production database** before go-live, and keep watching `ElapsedMs` over 2 s in the logs.

**Scripts** (in the session scratchpad, re-runnable against the review stack):
- `pprobe.cjs` (load)
- `watch.sh` (database waits)
- `grants.sql` (memory grants)
- `feperf.cjs` (frontend metrics)
- `cls.cjs` (layout shift attribution)
- `weight.cjs` (transfer breakdown)
