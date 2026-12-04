# Venexa payments: workflow validation

*Phase 08 · 04 Dec 2026 · e2e on fresh copies of the local database (`run-e2e.ps1`, API 5096, simulated gateway and simulated assistant), plus scripted checks on the review stack (4300 / 5097). Nothing ran against production or a live gateway.*

## 1. Workflows and the states the system really has

| Workflow | States in the system | Where it is decided | Shown as |
|---|---|---|---|
| A booking's money | Unpaid · Part paid · Paid · Overdue | `PaymentLedger.Compute` | Badge on the ledger and the Payments list |
| Instalments | Paid · Due · Overdue (plus "₹… left" when part paid) | Same | Badge per instalment; overdue rows edged |
| Entries | Recorded · Reversed; kinds Payment, Deposit, Refund, Deposit refund | `Payments` | Kind and mode; refunds with "−"; reversed struck through with reason |
| Quotes | Draft · Sent · Accepted · Rejected · Expired · Superseded | `Quotes` | Badge |
| Invoices | Issued · Cancelled | `Invoices` | Badge; cancelled struck through, with a note |
| Agreements | Draft · Sent · Signed · Void | `Agreements` | Badge and the Written → Sent → Signed track (from `sentAt`, `signedAt`) |
| Online payment (customer page) | Attempt pending until the gateway's answer arrives (the page polls `GET portal/{token}/pay/{attemptId}`) | Gateway webhook / simulated completion | Customer portal (unchanged this phase) |
| Refunds | A **recorded** Refund or Deposit-refund entry only; no initiated, processing or failed states and no gateway refunds | `Payments` | As recorded entries; nothing suggests a refund in progress (F4) |
| Cancellation refund | "Refund due" with **Recorded** or **Still to pay** | `BookingCancellations` | Badges on the Cancellations report |

## 2. Financial accuracy checks

| Rule from the brief | How it holds |
|---|---|
| Booking value ≠ collected | Ledger headline is **owed** (invoiced, else the accepted quote); **received** is a separate figure; the bar is received ÷ owed |
| Outstanding ≠ overdue | "Still to pay" and "Overdue (part of what is still to pay)"; the Payments list says the same of its totals |
| Quoted ≠ confirmed value | The headline's kicker says "Accepted quote" or "Invoiced"; the owed label says which |
| Refund initiated ≠ completed | Only recorded refunds exist and are shown as recorded |
| Invoice total ≠ paid | The invoice list says "Invoice total"; payments are on the booking's ledger (F1) |
| Taxable ≠ tax-inclusive | Quote editor: **Taxable value** (the API's subtotal: the sum of taxable amounts, `Gst.cs:59`) and **Total payable**; invoices already said "Taxable value" |
| No browser money maths | Unchanged. Two pre-existing browser sums are kept and listed in `VENEXA_FINANCE_API_MAPPING.md` §1 |
| Indian formatting | `branding.spec` "staff screens show amounts in Indian grouping": passed. "₹ 12,47,600.00" made "₹12,47,600.00" in the cancel dialog and report, like the rest |

## 3. e2e results

**Run A: full suite**, fresh database, after the main changes. **134 / 138 passed.**

| Failed test | Cause | Action |
|---|---|---|
| `credit` "a goodwill credit … lowers what is owed" | The test read the sentence "Still owed on this invoice before payments: ₹1,06,200.00"; this phase made it a two-figure strip. The figure was right (₹1,06,200.00 shown) | Test updated to read the strip |
| `people` "cancelling a booking … the report lists it" | The test clicks the report's **Money** link; this phase renamed it "Ledger" | Label restored to "Money" |
| `sharing` "sending the customer their link …" | The test looks for the sent-link message under `.pl-note`; this phase replaced that class | `.pl-note` restored next to the new class |
| `perf` "every screen, timed" | p95 24,998 ms: six unrelated endpoints (Insights, Calendar, Operations, Customers …) each took ~25 s at the same moment with 2–20 database commands: the server-wide stall seen in earlier phases, not a UI change | None in the UI |

**Run B: targeted re-run** (`credit people sharing perf documents branding pricing flows`), fresh database, after the three fixes. **25 / 25 passed**, then the run was **stopped by Claude Code because the machine ran low on memory**. That was not a test failure. Passed in run B:
- **The fixed tests:** `credit` (goodwill credit lowers what is owed), and `people` cancelling a booking from its money page with a refund, with the report listing it.
- **Documents (3):** a quote emailed from its page; a bad address stopped and a switched-off mailbox said so; agreement written, sent, signed by the customer on their phone, signing completes the booking.
- **Money (2):** a payment recorded through the dialog and the ledger moves; the customer opens their private link, accepts the quote and **pays through the simulated gateway**, and the booking confirms itself.
- **Branding (2):** logo; **Indian grouping**.
- **Flows, people:** the rest of the flows and people tests that ran.

**Not re-run after the fixes:**
- `sharing`, which holds the `.pl-note` fix;
- `pricing`, which passed in run A;
- `perf`, which in run A failed only on the stall.

## 4. Razorpay and simulated mode

- **Simulated:** exercised end to end by the e2e "customer pays" test (run B, passed).
- **Razorpay:** not tested; there are no credentials or sandbox here. Its code path (portal checkout script, webhook) was not changed in this phase.

## 5. Scripted checks on the review stack

- Download PDF for quote, invoice and receipt: real PDFs (see `VENEXA_DOCUMENT_DESIGN_VALIDATION.md` #4).
- All five money dialogs (record payment, instalment plan, cancel booking, issue credit note, email) open at 1440 and 390 with no failed call or script error.
- The role walk: see `VENEXA_FINANCE_UI_REVIEW.md` §3.
