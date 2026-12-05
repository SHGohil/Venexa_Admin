# Venexa: updated readiness scorecard

*05 Dec 2026, after Phase 17.*

**Sources of the previous scores:**
- Phase 13 final QA (§ Scores), for most areas;
- the performance phase, for Performance;
- Phase 15, for Production readiness.

**Rule:** a score moves only for something fixed and checked in Phase 17. Work that wasn't executed doesn't move a score.

| Area | Previous | Current | Evidence |
|---|---|---|---|
| Overall UI/UX | 8.5 | **8.5** | The booking dialog scroll fix and the single error message are real improvements but small. No redesign in this phase |
| Functional reliability | 8.5 | **8.5** | Backend 626 / 626 today. The e2e suite wasn't run in this phase (declined), so the frontend journeys rest on the last full run (165 / 165, performance phase). The dialog bug the owner hit is fixed |
| Frontend architecture | 7 | **7** | The quiet-read flag follows the existing `skipGlobalErrorDialog` pattern. The module structure, lint debt and missing unit tests are unchanged |
| Backend integration | 8 | **8.5** | F8 and the settings double error closed: a refused or missing record is now said once, on the page (verified in Chrome on 3 pages with 0 pop-ups) |
| Security | 8 | **8** | The release package no longer carries log files with older unmasked phone numbers, and a mis-set payment or AI provider is now logged. The open items (live server R-04, host CSP, `localStorage` token) are unchanged |
| Financial accuracy | 9 | **9** | No financial code changed. The finance, credit-note and GST backend tests pass |
| Responsive design | 9 | **9** | The dialog now scrolls on short screens (a fix at 1280×600). Not re-swept at all sizes this phase |
| Accessibility | 8 | **8** | No change. Still no screen-reader session (R-34) |
| Performance | 7.5 | **7.5** | No performance work. The publish package is 266 MB → 58 MB, which affects deployment, not runtime |
| Customer experience | 8.5 | **8.5** | Customer pages unchanged. Razorpay is still unproven |
| Production readiness | 4.5 | **5** | Four Phase 15 configuration and release defects closed (C2, C3/C4/C9, C5), so the package is now ready to hand to a server. Every remaining P0/P1 is environmental or a decision |

## Readiness

**Application code: ready for a pilot,** once the e2e suite has been run on this branch.

**Production: not ready.** Four P0 items are blocked on the environment and on owner action.

**Recommendation:**
1. Proceed to the infrastructure implementation (Phase 16 roadmap R1 to R6) when the owner approves the hosting choice and its cost.
2. Test the live server for R-04 immediately, whatever is decided about hosting.
3. Pilot with one venue once these are done:
   - R-01 to R-03, R-06, R-11, R-12 and R-14 are closed;
   - online payment is either tested (R-05) or switched off.
