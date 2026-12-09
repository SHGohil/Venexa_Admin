# Venexa Phase 08 (Finance, Payments and Documents): final review

*04 Dec 2026. Consolidates and cross-examines `VENEXA_FINANCE_IMPLEMENTATION.md`, `VENEXA_FINANCE_API_MAPPING.md`, `VENEXA_DOCUMENT_DESIGN_VALIDATION.md` and `VENEXA_FINANCE_UI_REVIEW.md`, together with `VENEXA_PAYMENT_WORKFLOW_VALIDATION.md`. The same author wrote all four documents and the code, so every claim below was re-checked against the source (`Venexa_Admin` at commit `c3cb012`, `Venexa_API`), the e2e logs (run A: full suite; run B: targeted re-run, stopped for low memory) and the saved screenshots. No application code was changed for this review.*

**Evidence labels used throughout:**
- **Verified:** seen in a passing test, a scripted check, a screenshot that was opened, or the source code.
- **Captured:** evidence exists but was not inspected.
- **Claimed:** stated in a document only.
- **Code-reviewed:** read in source, never exercised.

---

## 1. Executive summary

Phase 08 restyled and recomposed every existing finance screen without changing an endpoint, a calculation or a permission. The visual and structural work is real and broad:
- one status badge;
- a recomposed booking ledger;
- a document frame that leaves the printed page untouched;
- stats strips;
- a clearer Payments list.

Most of it is covered by tests that passed.

**The phase is not finished.** It is built and committed, but not fully verified:
1. Three test files (`sharing`, `pricing`, `perf`) were not re-run after the final fixes. One of those fixes (the `.pl-note` hook) is exactly what `sharing` checks.
2. The production build and lint were not run on the final code.

Cross-checking the documents against the code found **five problems the documents did not report**:
- **I2:** a swallowed quote-preview error can leave stale totals under a heading that now says "Worked out by the server".
- **I3, I4, I5:** three ledger captions are inaccurate in edge cases ("Overdue: part of what is still to pay", "₹… refunded" under a figure that is already net of refunds, and the cancelled-invoice note).
- **I9:** destructive confirmations still use the ordinary teal button.

Several brief requirements are **not implemented**, mostly because the API lacks them (F1–F8): a document centre, payments/receipts/credit-notes lists, refund states, per-invoice payment status. The **customer payment page (portal) was not touched**, although payment collection was a headline item of the brief.

## 2. Features fully implemented (and verified)

| Feature | Evidence |
|---|---|
| Shared status badge `<app-fin-status>` on ledger, lists, documents, agreements | Source (`fin-status.component.ts`); screens opened (ledger, payments, quotes, invoices, invoice); all finance pages pass `pages.spec` (desktop and phone) and `a11y.spec` contrast in both themes (run A) |
| Booking ledger recomposition, `.pl-cards` hook kept | Run B: `flows` "a payment is recorded … the ledger moves"; `credit` (reads `.pl-cards` "…credited"); `branding` (Indian grouping in `.pl-cards`): passed |
| Payments list: status filter, Next due, badges | Screenshot opened (1440): counts 23/3/14/6, Next due filled from the API's `nextDue` |
| Document frame: printed sheet unchanged | `git diff`: no changed line touches `qp-sheet`, `qp-head`, `qp-parties`, `qp-table` or `qp-totals`; print emulation on all three documents: bar and menu hidden, top row pure white after the loading-bar fix |
| PDF download: quote, invoice, receipt | Scripted: 50,905 / 47,226 / 47,939 bytes, each starts `%PDF-` |
| Quote list and editor restyle, `.qt-row` kept | Run A: `pricing` "a package goes onto a quote …" passed (opens `.qt-row`, edits lines); editor screenshot opened |
| "Taxable value" relabel is correct | API source: `Gst.cs:59` `subtotal = results.Sum(r => r.Taxable)` |
| "Not offered" rate items cannot go on new quotes (claim in the new rate-card note) | Source: `quotes.component.ts:87` asks `rateItems(true)` (active only) |
| Credit notes panel, `.cn-totals` / `.cn-error` kept | Run B: `credit` passed (after the spec was updated to the new strip) |
| Agreement signing track and `.ed-row` | Run B: `documents` "staff write and send it, the customer signs on their phone, and signing completes": passed. Track reads only `sentAt` and `signedAt` (source) |
| Email dialog notes, `.da-ok` / `.da-warn` | Run B: both `documents` email tests passed |
| Cancellations report, "Money" link | Run B: `people` "cancelling a booking … the report lists it": passed |
| Accounts export, rate card, packages and seasons on the system | `pages.spec` desktop and phone, `a11y.spec` (run A); role walk; `pricing.spec` (run A) |
| Destructive actions keep their confirmations | Source: Cancel invoice and Reverse ask a reason (`invoice-view.component.ts:52-62`, `payment-ledger.component.ts:187-196`); delete draft, rate item, rule and package confirm |
| Dark mode on documents (sheet stays white) | `invoice-1440-dark.png` opened |

## 3. Features partially implemented

| Feature | What exists | What is missing | Evidence gap |
|---|---|---|---|
| Customer link sharing on the ledger | Restyled side panel; `.pl-note` restored | The fix is **unverified**: `sharing.spec` failed in run A on exactly this hook and was not re-run | High |
| Payments list failure state | "could not be loaded, so it is not known what is owed" + Try again | Never forced (no stopped-server test) | Code-reviewed only |
| Failure and empty states on ledger, agreements, credit notes | Present in templates | Not forced | Code-reviewed only |
| Invoice detail | Document, status, credit notes, link to Payments | **No payment history or outstanding on the invoice page** (brief §7) | F1 for per-invoice; the booking-level ledger could be shown (see I11) |
| Payment collection | Staff side: record dialog, plan, link sending | **Customer portal not redesigned**; Razorpay not tested | Simulated gateway passed (run B) |
| Refund visibility | Recorded refunds with "−", "₹… refunded", cancellation report badges | No refund states (F4); caption wording issue (I4) | |
| Document sharing | Email (tested), customer link by WhatsApp or email | No WhatsApp PDFs (F7) | |
| Dark mode across finance | 22 views captured, 0 overflow or errors | Only one dark screenshot opened | Captured |
| Responsive sweep | 88 views, 0 overflow | **Ran before five small final edits** (₹ spacing, credit-note intro margin, "Money" label, `.pl-note` class, print rule) | Low risk, not re-run |

## 4. Features not implemented

| Feature (brief section) | Reason |
|---|---|
| Unified document centre (§10) | No listing API (F6) |
| Payments list across bookings, with reference, method, transaction (§8) | No API (F2) |
| Receipts list (§9), credit notes list (§9) | No API (F3) |
| Refund requested, initiated, processing, completed, failed (§9) | States do not exist (F4) |
| Quote history or timeline (§6) | Only versions and status (F5) |
| WhatsApp sending of documents (§10) | No API (F7) |
| Invoice paid and outstanding per invoice in the list (§7) | No per-invoice payment data (F1) |
| Customer portal redesign (payment collection, §8) | Deferred to Phase 10 (decision 7). Not a brief exclusion |
| Unsaved-change handling in the quote editor (§11) | Never existed; not added |
| Razorpay validation (§15) | No credentials |
| F8 own-scope pop-up fix | Needs a shared-service change outside the phase rules |

## 5. Finance screen and component changes

| Screen / component | Change | Logic touched |
|---|---|---|
| `fin-status` (new) | Badge with the API's word and a tone map | None (display) |
| `payment-ledger` | Money band, two-column layout, entries folded, side panels | Template only |
| `payments` | Strip, filter, Next due, failure state | `payments.component.ts`: `failed`, `show`, `count()`, `load()` |
| `quotes`, `quote-print` | Badges, sections, totals panel, document bar | Template only |
| `invoices`, `invoice-view` | Event column, badges, document bar, cancelled note | Template only |
| `payment-receipt` | Document bar, reversed note | Template only |
| `credit-notes`, `event-documents`, `document-actions` | Panel, signing track, note tones | Template only |
| `cancellations`, `accounting`, `rate-card`, `pricing`, `cancel-booking` | Strips, badges, cards, ₹ spacing | Template only |
| `luxe/components.css` | Document frame (`@media screen`), loading bar hidden in print | Styles |

Document inconsistency found: the implementation document says the credit-note strip figures are "the existing component's sums". That is correct (`credit-notes.component.ts:59-60`). But a comment written earlier in the same phase wrongly called them the API's; it was corrected before commit. The UI review says Accessibility was checked "see the validation report for the a11y spec run", yet no document states the result: **run A passed both `a11y` themes** (verified in the log).

## 6. API mapping and data accuracy

- **The endpoint table was wrong in its first draft** (PUT and DELETE routes, `Accounting/tally`, `Cancellations/report`) and was **rewritten from the service source** before commit. The current table matches `shared/services/*.service.ts` (verified).
- **Every displayed money figure comes from the API**, with two exceptions that existed before this phase:
  - the Payments list totals, which add up the rows;
  - the credit-note strip, which subtracts the listed notes from the invoice total.
- **Wording risks** (the figures are right, the captions can mislead): I3, I4, I5.
- **The ledger bar** is received ÷ owed, both the API's. When received exceeds owed it shows 100% while "Still to pay" goes negative (I23).

## 7. F1–F8: missing API capabilities and their impact

| # | Gap | Module | Business impact | Severity | Frontend-only fix? |
|---|---|---|---|---|---|
| F1 | No paid or outstanding per invoice | Invoices | An accountant cannot see from the invoice list which invoices are settled | Medium | Partly: the invoice page could show the booking's ledger summary (`Payments/event/{id}` exists), but per-invoice settlement needs the API |
| F2 | No payments list across bookings | Payments | No daily cash-in view; reconciliation means opening each booking | High (accounts) | No |
| F3 | No receipts or credit-notes list | Accounting | Finding a receipt needs the booking | Medium | No |
| F4 | No refund states or gateway refunds | Refunds | Staff track refunds outside the system | Medium | No |
| F5 | No quote history | Quotes | Who changed what is not visible | Low | No |
| F6 | No document listing | Documents | No document centre | Medium | No |
| F7 | No WhatsApp PDFs | Sharing | Customers who prefer WhatsApp get a link, not the PDF | Low | No |
| F8 | Own-scope 404s raise the global pop-up as well (quote, ledger, receipt, portal links) | Quotes, ledger, receipt | A confusing double error, reachable only by a typed or shared address | Medium | **Yes**: add `context: skipGlobalErrorDialog()` to four reads in `BillingService` and `PaymentsService` (needs owner approval: shared services are off-limits by the plan) |

## 8. GST, invoice and pricing calculation risks

| ID | Issue | Module | Business impact | Severity | FE-only fix? |
|---|---|---|---|---|---|
| I2 | **Quote preview errors are swallowed** (`quotes.component.ts:251`, `error: () => {}`). After a failed preview the panel keeps the previous preview's totals, or the saved quote's, while the lines on screen changed. The Phase 08 heading "Worked out by the server" makes stale figures look authoritative | Quote editor | A seller may tell a customer a total that does not match the lines; the **saved** quote and its PDF are recalculated by the server, so documents stay correct | **High** | Yes: keep a `previewFailed` flag, hide or grey the totals with "Could not work out the totals; try again" |
| I7 | Payments list totals are browser sums of the rows | Payments | Correct while the endpoint returns every row; wrong if it is ever paged | Low | Yes (or an API total) |
| I8 | Credit-note "still owed" is `invoice.total − Σ notes` in the browser | Invoice page | Duplicates server logic; could drift if credit-note rules change | Low | Better from the API (the preview already returns `remaining`) |
| — | GST, rounding, numbering, place of supply | Quotes, invoices | Unchanged and server-side (`Gst.Calculate`); not touched by this phase | n/a | n/a |

## 9. Payment, refund and credit note workflow risks

| ID | Issue | Module | Business impact | Severity | FE-only fix? |
|---|---|---|---|---|---|
| I3 | Caption "Overdue: part of what is still to pay" is **not always true**: overdue is the sum of unpaid past-due instalments (`PaymentLedger.cs:59-65`), not capped at the balance. When a plan totals more than is owed, or a credit note lowers what is owed after planning, overdue can exceed "still to pay" | Ledger, Payments list | Contradictory figures under a caption that says one contains the other | Medium | Yes: reword to "unpaid instalments past their date" |
| I4 | "₹… refunded" under **Received**, but received is already net of refunds (`PaymentLedger.cs:41`) | Ledger | A reader may subtract refunds twice | Medium | Yes: "after ₹… refunded" |
| I5 | Cancelled-invoice note says it "no longer counts towards what is owed". True, but when no live invoice remains, what is owed falls back to the accepted quote (`PaymentLedger.cs:39`), so the same amount can still be owed | Invoice page | Staff may think nothing is owed after cancelling | Medium | Yes: add "If no other invoice is live, the accepted quote is what is owed" |
| I9 | Destructive confirmations (Cancel invoice, Reverse, deletes) use the teal confirm button; `ui-swal-danger` is unused | Invoice, ledger, quotes, pricing | The red styling stops at the first click | Low | Yes |
| I15 | Razorpay not tested | Portal payments | The real-money path is unexercised in this phase (code unchanged) | High (risk, not a regression) | No: needs sandbox keys |
| I22 | Deposits are listed with "+" among payments although "not counted as paid" | Ledger entries | Possible misreading of what is paid | Low | Yes: tag deposits "held" |
| I23 | Overpayment: bar at 100%, "Still to pay" negative (`₹-…`) | Ledger | Odd but rare | Low | Yes |

## 10. Quotation, invoice and receipt PDF validation

| Check | Quote | Invoice | Receipt | Credit note | Agreement |
|---|---|---|---|---|---|
| PDF download | Verified | Verified | Verified | **Not executed** | **Not executed** |
| Print rendering (sheet only) | Verified | Verified | Verified | n/a | n/a |
| Sheet markup unchanged | Verified (diff) | Verified | Verified | n/a | n/a |
| Email | Verified (run B) | Same component, not separately tested | Same | Same | Agreement send verified (run B) |
| Phone layout | Verified (0 overflow at 390/360; was 275px) | Verified | Verified | n/a | n/a |

The document validation report's row 5 is honest (not executed). Its row 2 says printing shows "the sheet only"; that was true only after the loading-bar fix, which the report also records.

## 11. Desktop and mobile responsiveness

- **Verified:** 12 routes × 6 widths light (66) + 2 widths dark (22) = 88 views with 0 overflow, 0 failed calls and 0 script errors, after two fixes (the quote 275px at 390 before, and 22px at 1024).
- **Verified:** `pages.spec` at desktop and phone width passed for every finance menu route (run A).
- **Caveat:** the sweep predates five small final edits; risk low.
- **Not done:** real devices. Detail pages (ledger, documents) are not in `pages.spec`.
- **Design limit:** on phones the document's line table scrolls inside the sheet rather than reflowing (deliberate, to keep the printed layout); the quote editor is a long modal.

## 12. Role and permission validation

| Evidence | Result |
|---|---|
| `roles.spec` (run A): Sales Manager, Sales Executive, Accounts, Operations and Floor staff each open every page in their menu with no refused call | Passed (verified in log) |
| Scripted role walk (5 roles × 11 finance routes) | Actions match permissions (Accounts: Record, Plan, Reverse, Cancel invoice, Issue credit note, Tally; Sales Manager: no Record/Reverse/Plan). Operations and Floor staff redirected everywhere, no pop-up |
| Own-scope Sales Executive opening another seller's quote, ledger or receipt by address | Page message **and** global pop-up (F8). Existing, not introduced |
| No permission logic changed | Source: only `payments.component.ts` TS changed, display-only |

## 13. Testing results and evidence

| Run | Scope | Result |
|---|---|---|
| A | Full suite, fresh DB | **134 / 138**. `credit`, `people` (cancelling) and `sharing` failed on wording and hooks this phase changed; `perf` failed on a server-wide 25 s stall (six unrelated endpoints, 2–20 DB commands each) |
| B | `credit people sharing perf documents branding pricing flows` after fixes | **25 / 25 passed**, then **stopped by Claude Code for low memory**. `sharing`, `pricing` and `perf` not reached |
| Scripted | PDFs, print, dialogs (5 × 2 widths), role walk, sweep | As above |
| Not run on final code | Production build, lint, `sharing`, `pricing`, `perf`, a fresh full suite | — |

Note: run A's perf report shows a server-wide ~25 s stall directly. Phase 03 recorded similar ~20 s stalls on the preview API, and one Phase 07 run took twice the usual time (consistent with a stall, not proven). It is not a UI issue, but it is unexplained.

## 14. Known bugs and remaining issues

| ID | Issue | Module | Business impact | Severity | FE-only fix? |
|---|---|---|---|---|---|
| I1 | Verification incomplete: `sharing`, `pricing`, `perf`, the production build and lint were not run on the final code | Whole phase | Cannot be called release-ready | **High** | n/a (run them) |
| I2 | Stale quote totals after a failed preview (§8) | Quotes | Wrong total quoted verbally | **High** | Yes |
| I3, I4, I5 | Ledger and invoice captions (§9) | Ledger, invoice | Misreading money relations | Medium | Yes |
| I6 (F8) | Double error for own-scope refusals | Quote, ledger, receipt | Confusion | Medium | Yes (shared service) |
| I10 | Customer portal not redesigned | Payment collection | The customer-facing payment page lags the new design | Medium (UX) | Yes (Phase 10) |
| I11 | Invoice page lacks payment context (booking-level paid and outstanding) | Invoice | Accountant switches pages | Medium | Yes (booking-level, via the existing ledger endpoint) |
| I16 | Credit-note and agreement PDFs not downloaded in checks | Documents | Unverified (code shared with verified kinds) | Medium | n/a (test) |
| I20 | Server-wide 25 s stalls; `Events/owners` per-user queries (Phase 07 C7) | API | Possible production slowness | Medium–High (unknown) | No |
| I9 | Teal confirm on destructive actions | Several | Weaker danger signal | Low | Yes |
| I17 | Responsive sweep predates five small edits | Several | Low | Low | n/a (re-run) |
| I18 | Quote editor: no unsaved-change warning; long modal on phones | Quotes | Lost edits on accidental close | Low–Medium | Yes |
| I19 | `VenexaE2E` throwaway database left by the stopped run | Test environment | None (the next run drops it) | Low | n/a |
| I21 | Lint findings for Phase 08 files unknown | Code quality | Unknown | Low | n/a |
| I22, I23 | Deposit "+" display; overpayment display | Ledger | Rare misreading | Low | Yes |

## 15. Priority fix list

| Priority | Item | Why first | Effort |
|---|---|---|---|
| 1 | **Finish verification (I1):** re-run `sharing`, `pricing`, `perf` on a fresh DB; production build; lint on the touched folders | The phase cannot be marked complete without it; `sharing` checks a fix made blind | Small (needs ~6 GB free memory) |
| 2 | **Quote preview failure state (I2)** | The only issue that can lead to a wrong figure being acted on | Small, frontend only |
| 3 | **Correct the three captions (I3, I4, I5)** | Money wording must be exactly true | Small, frontend only |
| 4 | **F8 flag in two shared services** (needs owner approval) and red confirm for destructive dialogs (I9) | Removes a double error; strengthens danger signalling | Small |
| 5 | **Test Razorpay in a sandbox; download a credit-note and an agreement PDF; force failure states once** (I15, I16) | Closes the unverified real-money and document paths | Medium (needs keys) |
| 6 | Show the booking's ledger summary on the invoice page (I11) | Partly answers brief §7 without an API change | Small |
| 7 | Decide the API work for F1, F2, F3 (accounts needs a cash-in list) | Largest functional gap for accounts teams | Backend |
| 8 | Investigate the recurring 25 s server stalls (I20) | Unknown production risk | Backend |

---

## Scores

| Area | Score / 10 | Basis |
|---|---:|---|
| **Overall Phase 08** | **7.5** | Broad, consistent, well-tested restyle with no logic changes; marked down for incomplete verification, two High issues (I1, I2), caption inaccuracies, and several brief items left unbuilt |
| Visual UI/UX | **8.5** | One badge, strips, document frame, calm hierarchy across 12 routes; the quote editor and portal lag |
| Functional completeness (against the brief) | **6.0** | Many brief items depend on APIs that do not exist (document centre, lists, refund states, per-invoice payments); the portal not redesigned |
| Financial reliability | **7.5** | No calculation touched and every figure from the API (verified); but stale quote totals (I2), three misleading captions, two browser sums, Razorpay untested |
| Responsive design | **8.5** | 88 views with 0 overflow and `pages.spec` phone width passed; documents usable on phones; real devices not tested, sweep slightly stale |

## Five most important actions before Phase 09

1. **Complete Phase 08's verification:** `sharing`, `pricing`, `perf` on a fresh database, the production build and lint. Then mark Phase 08 COMPLETED or fix what fails.
2. **Fix the quote editor's swallowed preview error (I2)** so a failed recalculation can never look like a server total.
3. **Correct the ledger and invoice captions (I3–I5)** to match `PaymentLedger.Compute` exactly.
4. **Decide F8** (the shared-service error flag) and the red destructive confirm, and apply them if approved.
5. **Exercise the unverified money paths:** Razorpay sandbox, credit-note and agreement PDFs, and one forced failure of each list. Record the backend decisions for F1–F3 and the server stalls before more screens depend on them.
