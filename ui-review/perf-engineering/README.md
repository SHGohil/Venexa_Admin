# Performance engineering: scripts and raw results (05 Dec 2026)

See `VENEXA_PERFORMANCE_ENGINEERING_REPORT.md`. All scripts run against the **review stack only**: the API on 5097 over the throwaway
`VenexaPreview` database (started with the e2e throwaway JWT key, which `tok.cjs` signs with) and the app on 4300. Never point them at production.

| File | What |
|---|---|
| `pprobe.cjs <secs> <callers> <label>` | Load probe: per-endpoint p50/p95/max, writes `pprobe-<label>.json` |
| `watch.sh <secs>` + `waits.sql` | Polls SQL Server's request views (read-only): wait types during a probe |
| `grants.sql` | Recent queries by memory grant requested vs used |
| `static.cjs <dir> <port>` | gzip static server for an optimised build (`ng build --configuration production,preview --output-path <dir>`) |
| `feperf.cjs <label> desktop|mobile [runs]` | LCP, CLS, INP (one click), transfer, API calls, heap, navigation; writes `feperf-<label>-<profile>.json` |
| `cls.cjs [routes]` | Which element moved in each layout shift (phone profile) |
| `weight.cjs [routes]` | What a cold page load downloads, by type and file |
| `*-baseline*.json`, `*-after*.json` | The measurements in the report |

`feperf.cjs` and `cls.cjs` read booking and link ids from an `ids13.json` beside them (`{event, invoice, tokenA, ...}` from the review database).
