# Venexa Phase 08.1: financial accuracy, bug fixes and final verification

*04 Dec 2026 · Corrects the issues in `VENEXA_PHASE_08_FINAL_REVIEW.md` and completes Phase 08's verification. No API, contract, schema, calculation, permission or authentication change. Evidence: `prototype-review/phase08-1/`.*

**Evidence labels:**
- **Verified:** a passing e2e test, a scripted browser check, or a screenshot that was opened.
- **Code-reviewed:** read in source only.
- **Not verified:** stated as such.

## 1. Issues fixed

| ID | Issue (from the review) | Fix | Evidence |
|---|---|---|---|
| **I2** | A failed quote preview was swallowed (`error: () => {}`), leaving old totals on screen | An explicit `previewState` (pending, incomplete, ok, failed). Totals show only for **ok**, the newest answer for exactly these lines. **Failed** shows "The totals could not be worked out just now, so none are shown … Saving still works them out on the server" with **Try again**; the state clears only on a successful answer. Out-of-order answers are ignored (a sequence number). | **Verified:** `finance.spec` "quote totals (I2)": success (₹1,18,000.00), forced 500 → message and **no totals**, Try again → ₹2,36,000.00 for the changed quantity, an incomplete line → no totals. Screens `quote-totals-incomplete/failed/retried.png` |
| I2b (new, found in this phase) | Three more stale paths the review missed: (1) during the 300 ms debounce the old totals stayed on screen; (2) an incomplete line skipped the request and left old totals; (3) a late older answer could overwrite a newer one | All covered by the same state: pending at once on any change, incomplete for unpriceable lines, sequence check | **Verified** (same test: the incomplete case); **code-reviewed** for the debounce and ordering cases |
| I2c (new) | The place-of-supply hint said "Another state: IGST" whenever there were no totals (`totals?.intra` undefined), even for the venue's own state. Existing bug, made visible by the failed state | Says "CGST + SGST or IGST is decided with the totals" until the server answers | **Verified** on screen (before: `quote-totals-failed.png` first capture; after: the template) and `finance` + `pricing` specs passed after the change |
| **I3** | "Overdue: part of what is still to pay" is not always true (overdue is unpaid past-due instalments, `PaymentLedger.cs:59-65`, not capped at the balance) | Ledger and Payments list now say "**unpaid instalments past their due date**". The booking page says "₹… in unpaid instalments is past its due date" | **Verified:** `finance.spec` (I3, I4, I22) |
| **I4** | "₹… refunded" under Received, although received is net of refunds (`PaymentLedger.cs:41`) | "**after ₹… refunded**". The booking page and invoice panel label it "Received (after refunds)" | **Verified:** same test ("after ₹5,000.00 refunded") |
| **I5** | The cancelled-invoice note omitted that what is owed falls back to the accepted quote (`PaymentLedger.cs:39`) | "…no longer counts as invoiced. If no other invoice for this booking is still live, what is owed goes back to the accepted quote, if there is one." | **Verified:** `finance.spec` (I5) |
| **I9** | Destructive confirmations used the ordinary teal button | `customClass: { confirmButton: 'ui-swal-danger' }` on **Cancel invoice, Reverse payment, Delete draft, Delete rate item, Delete pricing rule, Delete package**. Which actions confirm, and what they do, is unchanged | **Verified:** `finance.spec` (Cancel invoice); scripted check of the other five: `.ui-swal-danger` present, button `rgb(195, 77, 77)` (the error colour); each dismissed, never confirmed. Screen `danger-reverse.png` |
| **I11** | No payment context on the invoice page | A panel "**This booking's payments**", kicker "Whole booking, not this invoice alone": owed for the booking, received, still to pay, payment status, a link to the ledger, and "these figures are not a settlement of INV/… on its own". Only for `payments.view`; screen only; a failure says so | **Verified:** `finance.spec` (I11) and `invoice-booking-panel.png` |
| **I22** | Deposits listed among payments without saying they are held | A tag "held, not counted as paid" (deposit returns: "deposit returned"); booking page "(not counted as paid)" | **Verified:** `finance.spec` (I22) |
| **I23** | An overpayment showed as a negative amount still to pay | "Still to pay: **Nothing**" with "₹… received over what is owed (the ledger's balance is −₹…)" on the ledger, booking page and invoice panel. The API's value is shown, not hidden | **Verified:** `finance.spec` (I23): ₹1,18,000 received, ₹11,800 credit note → "₹11,800.00 received over what is owed". The API refuses a direct overpayment, so a credit note after full payment is how one arises |
| Hooks | `sharing.spec` relies on `.pl-note` (restored in Phase 08 without a re-run) | — | **Verified:** `sharing` passed in the full run |

## 2. Assessed and deferred

| ID | Decision | Reason |
|---|---|---|
| **I18** unsaved-changes warning in the quote editor | **Deferred** | The editor is a shared CDK dialog that closes on Esc, the backdrop and ×. A reliable warning needs a close guard in `ModalService` (shared) or a change to how this dialog is opened; the brief allows it only "if it can be implemented safely without disrupting existing form behaviour", which this does not meet |
| **F8** the global pop-up alongside a page's own "not found" | **Deferred, with a ready fix** | The plan's ground rules forbid changing `shared/services/*.ts`, and the fix is not only the service flag: `quotes.component.ts:185` opens a quote with **no error handler**, so skipping the global dialog there would make a failed open silent. The safe change is (a) `context: skipGlobalErrorDialog()` on `BillingService.quote`, `PaymentsService.ledger`, `PaymentsService.receipt` and `PortalService.links`, plus (b) an error handler in `QuotesComponent.open`. Every other caller already shows its own failure (checked: quote-print, payment-receipt, payment-ledger, booking-detail, invoice-view). Needs your approval |

## 3. Files changed in this phase

| File | Change |
|---|---|
| `usermodule/quotes/quotes.component.ts` | `previewState`, `previewError`, the sequence check, the public `refreshPreview()` (Try again), `totals` and `lineTotal` gated on ok |
| `quotes.component.html`, `.scss` | Totals states; the tax hint |
| `payment-ledger.component.html`, `.scss` | I3, I4, I22, I23 |
| `payment-ledger.component.ts` | Danger class on Reverse |
| `payments.component.html` | I3 caption |
| `invoice-view.component.html`, `.scss`, `.ts` | I5 note; I11 panel (`PaymentsService.ledger`, `inject()`); danger class on Cancel invoice |
| `booking-detail.component.html` | I3, I4, I22, I23 wording |
| `rate-card.component.ts`, `pricing.component.ts` | Danger class on the deletes |
| `e2e-pw/finance.spec.ts` (new) | Five tests for I2, I3, I4, I5, I9, I11, I22, I23 |

13 files changed, 144 insertions, 21 deletions (from `c3cb012`), plus the new spec and this report.

## 4. Tests executed

| # | Check | Environment | Result |
|---|---|---|---|
| 1 | **Full e2e suite** (includes `sharing`, `pricing`, `perf`, `a11y`, `roles`, `pages`, `credit`, `documents`, `people` and the new `finance`) | `run-e2e.ps1`, fresh copy of the local database, 3.4 GB free after stopping the review stack and the C# build server | **143 / 143 passed** (5.6 min) |
| 2 | `sharing` | in run 1 | Passed (both tests, including the `.pl-note` hook) |
| 3 | `pricing` | in run 1; again after the last template edits | Passed |
| 4 | `perf` | in run 1 | Passed: 118 calls over 43 pages, server p50 3 ms, **p95 17 ms**, worst 30 ms. No stall occurred in this run |
| 5 | Accessibility `a11y.spec` (contrast and focus, light and dark; keyboard) | in run 1 | Passed (7 / 7) |
| 6 | `finance.spec` after the last code changes (`inject()`, message wrap, tax hint) | Review stack | 5 / 5; with `pricing`: 6 / 6 |
| 7 | Danger confirmations (5 not covered by e2e) | Scripted, review stack | 5 / 5 danger, all dismissed |
| 8 | **Production build** | `ng build --configuration production`, after the final edit | **Passes** |
| 9 | **Lint** (ESLint on the 17 finance and booking folders) | After the final edit | **105 findings, the same as at the end of Phase 07** (`c348d33`). The new spec has none. The remaining findings are the project-wide `prefer-inject`, `prefer-standalone`, `prefer-on-push` and older `!= null` comparisons |
| 10 | **Responsive sweep, after the final changes** (12 finance routes + the booking page × 1440 / 1280 / 1024 / 768 / 390 / 360, dark at 1440 and 390) | Review stack | **96 views, 0 overflow, 0 failed calls, 0 script errors, 0 pop-ups**. The quote editor's last two template tweaks (message wrap, tax hint) came after the sweep; they are inside a dialog the sweep does not open, and were checked by screenshot and spec |

Run 1 happened after every fix except three late template or DI edits; those are covered by checks 6, 8 and 9.

## 5. Before and after

| Behaviour | Before | After |
|---|---|---|
| Quote preview fails or lines change | The previous totals stay, under "Worked out by the server" | No totals; a message and Try again, or "Working out the totals…", or "Totals appear once every line has…" |
| Overdue caption | "part of what is still to pay" | "unpaid instalments past their due date" |
| Refunds on the ledger | "₹5,000.00 refunded" under Received | "after ₹5,000.00 refunded" |
| Cancelled invoice | "no longer counts towards what is owed" | "no longer counts as invoiced. If no other invoice … the accepted quote" |
| Destructive confirmations | Teal confirm button | Red confirm button |
| Invoice page | No payment context | The booking's payments, labelled as whole-booking figures |
| Deposit entry | "Deposit received" with a + amount | Plus "held, not counted as paid" |
| Overpayment | "Still to pay ₹-11,800.00" | "Nothing", with "₹11,800.00 received over what is owed (the ledger's balance is −₹11,800.00)" |

## 6. The 25-second stalls (investigated, not changed)

Evidence from the API's own logs (`Venexa_API/Logs`, 3 and 4 Dec):
- **Burst release:** dozens of unrelated requests waited 10–25 s, then finished **within about 200 ms of each other**. Examples: calendar, customers, special dates, notifications, events lists.
- **Not database work:** the requests ran only 2–20 database commands each.
- **Silence during the wait:** during one 23 s stall the API logged nothing except a warning from the once-a-minute **messages** background job.
- **Timing:** several releases fall just after a minute boundary (12:10:01, 12:11:01, 12:14:01). The stalls happened under parallel load (sweeps and role walks).
- **Absent in the final run:** run 1's perf pass saw none (p95 17 ms).

Likely contributors, **not proven**:
1. `READ_COMMITTED_SNAPSHOT` is OFF on every Venexa database, so reads wait on any writer's locks (for example a background job's transaction).
2. EF Core is configured with `EnableRetryOnFailure(maxRetryCount: 5, maxRetryDelay: 10 s)`, so a deadlock or transient error retries with delays of seconds.
3. Thread-pool starvation from synchronous calls under parallel load. 244 synchronous LINQ calls exist; how many hit the database was not determined.

Diagnostics for a backend phase:
- capture `sys.dm_exec_requests` and blocking chains during a sweep;
- run `dotnet-counters` (thread-pool queue length);
- re-run the sweep against a copy with `READ_COMMITTED_SNAPSHOT` ON;
- log EF retries.

## 7. Remaining issues and risks

| Item | Severity | Note |
|---|---|---|
| F8 | Medium | Ready fix described in §2; needs approval |
| I18 | Low–Medium | Deferred (§2) |
| Customer portal not redesigned | Medium (UX) | Phase 10 |
| Razorpay not tested | High (risk) | No credentials; code unchanged |
| Credit-note and agreement PDF downloads | Medium | Not downloaded in checks; e2e covers their pages |
| Failure states (Payments list, ledger, agreements, invoice panel) | Low | Code-reviewed; only the quote preview failure was forced |
| Stalls | Medium–High (unknown) | §6 |
| `VenexaE2E` | — | Dropped and recreated by run 1 as normal; no leftover |
| Two browser sums (Payments totals, credit-note strip) | Low | Unchanged; documented |

**Deferred API requirements (F1–F8):** F1 paid and outstanding per invoice; F2 payments list across bookings; F3 receipts and credit-notes lists; F4 refund states; F5 quote history; F6 document listing; F7 WhatsApp PDFs; F8 (frontend, §2). Details in `VENEXA_FINANCE_API_MAPPING.md` §3.

## 8. Acceptance (brief §10)

| Criterion | Met |
|---|---|
| I2 resolved and tested | Yes (`finance.spec`, plus three further stale paths closed) |
| I3, I4, I5 captions accurate | Yes (checked against `PaymentLedger.cs`, tested) |
| Destructive confirmations use danger styling | Yes (6 / 6 verified) |
| Sharing, pricing, performance re-run | Yes (all passed) |
| Production build and lint attempted | Yes (build passes; lint 105, unchanged from before Phase 08) |
| Responsive sweep repeated after final changes | Yes (96 views, 0 problems; two later dialog-only tweaks checked by screenshot and spec) |

**Phase 08 is marked COMPLETED** (approval pending).

## 9. Scores (honest)

| Area | Before 08.1 | After |
|---|---:|---:|
| Overall Phase 08 | 7.5 | **8.5** |
| Visual UI/UX | 8.5 | **8.5** |
| Functional completeness (against the brief) | 6.0 | **6.5**: invoice payment context added; the API-dependent items (F1–F7) and the portal remain |
| Financial reliability | 7.5 | **9.0**: no stale totals, captions match the ledger code exactly, overpayment and deposits explained. Not higher: Razorpay untested, two browser sums, failure states mostly code-reviewed |
| Responsive design | 8.5 | **9.0**: 96 views clean after the final changes; no real-device test |
