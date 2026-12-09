# Venexa finance, payments and documents: implementation

*Phase 08 · 04 Dec 2026 · APIs: `VENEXA_FINANCE_API_MAPPING.md` · Payments: `VENEXA_PAYMENT_WORKFLOW_VALIDATION.md` · Documents: `VENEXA_DOCUMENT_DESIGN_VALIDATION.md` · Review: `VENEXA_FINANCE_UI_REVIEW.md` · Screens: `prototype-review/phase08/`*

Documents the brief listed that do not exist: `VENEXA_ENQUIRIES_IMPLEMENTATION.md`, `VENEXA_SALES_WORKFLOW_DESIGN.md` (Phase 06 is in `VENEXA_CRM_IMPLEMENTATION.md`). All others were read.

## 1. Audit: what existed

Every finance screen already existed on the design system's classes (August re-skin), with server-side money: GST in `Service/Gst`, the ledger in `Service/PaymentLedger`, credit notes and cancellations previewed by the API. Before screenshots (`prototype-review/phase08/before/`) showed:
- **Statuses:** plain grey tags on every screen (Paid, Overdue, Accepted, Issued …): no tone, inconsistent.
- **Booking ledger:** six equal cards whose figures wrapped ("₹" on its own line); Move and Cancel floating between sections; owed, received and overdue with no hierarchy.
- **Payments list:**
  - The `nextDue` the API sends was not shown, and there was no way to see only overdue bookings.
  - **A failed load showed "Nothing is due"**, a failure presented as "nothing owed".
- **Document pages (quote, invoice, receipt):** a loose wrapping row of buttons; the destructive "Cancel invoice" between ordinary actions; the quote overflowed a 390px screen by 275px.
- **Agreements:** status as coloured words; no sense of where the signing stands.
- **Reports and pricing:** separate stat cards; dimmed inactive rows (opacity, risky for contrast); packages as plain lists.

What was **not** found: a payments list across bookings, a receipts or credit-notes list, a document centre, refund states, or gateway refunds (see F1–F8 in the mapping).

## 2. What changed

### Shared
- **`<app-fin-status [status]>`** (new): one badge for every money and document state the API sends. The word is always the API's; only the dot's tone is chosen (Paid, Accepted, Signed and Recorded green; Part paid, Pending and Queued amber; Sent, Due and Issued blue; Overdue, Rejected, Cancelled, Failed and Void red; the rest neutral).
- **Document frame** (`luxe/components.css`, screen only):
  - A sticky document bar: back link, kind, number, status, then the actions, with the destructive one last and styled as such.
  - The sheet framed with a soft shadow.
  - Below 1100px the line table scrolls inside the sheet instead of pushing the page sideways.
  - **The printed page is unchanged** (`@media screen` only; the bar and notes are `.no-print`).

### Booking ledger `/admin/payments/event/:id`
- **One money band:** owed (invoiced or accepted quote) as the headline with "after ₹… credited", a received-of-owed bar, then Received (with refunded), Still to pay, Overdue ("part of what is still to pay"), Deposit held ("not counted as paid"), and the payment status badge. All figures are the ledger's.
- **Two columns from 1200px:**
  - Main: the instalment plan (state badges, overdue rows edged, "₹… left" kept), Entries, Agreements.
  - Side: the customer link (links as a list with Active/Expired/Switched off badges and view counts) and "Date and cancellation" (Move, Cancel).
- **Entries:** what, how and reference folded into one cell; refunds shown with "−"; reversed entries struck through with a badge and the reason; **Reverse** styled as the destructive action.
- **New links and states:** a **Booking page** link (`events.view`); empty states for no plan and no entries; a not-found state with a way back.
- **Hooks kept:** `.pl-cards` (now the whole band, so it still holds every figure and "… credited"), "+ Record payment", "New link", the "Customer link" input.

### Payments `/admin/payments`
- **Summary:** Still to collect / Overdue / Bookings with money owed, as a strip.
- **Filter:** a status filter (All · Overdue · Part paid · Unpaid, with counts) over the API's own statuses.
- **New column:** **Next due**, from the API's `nextDue`, which was never shown before.
- **Rows:** overdue rows edged; badges; the booking finder now floats over the list.
- **Failure:** "could not be loaded, so it is not known what is owed" with Try again, instead of "Nothing is due".

### Quotes `/admin/quotes`
- **List:**
  - Badges, ₹ right-aligned "Quote total", the shared pager.
  - Superseded, rejected and expired quotes in a quieter tone.
  - A line saying totals are the server's.
- **Editor:**
  - The status badge in the title.
  - Sections "Customer and tax", "Items", "Notes and terms".
  - The totals as a panel headed "Worked out by the server": "Subtotal" relabelled **Taxable value**, which is what the API's subtotal is (the sum of taxable amounts, `Gst.cs:59`), and "Total" relabelled **Total payable**.
  - **Delete draft** styled as destructive.
  - The GST number placeholder is no longer forced to capitals.
- **Hook kept:** `.qt-row`.

### Invoices `/admin/invoices` and `/admin/invoices/:id`
- **List:** an **Event** date column (from the row); badges; ₹ "Invoice total"; cancelled rows struck through; a line explaining that an invoice is never edited, only credited; the shared pager.
- **Document:**
  - The document bar.
  - A cancelled invoice gets a note saying it no longer counts towards what is owed.
- **Credit notes:**
  - Titled panel, empty state, ₹ amounts.
  - "Credited so far" and "Still owed on this invoice (before payments)" as a strip. These are the existing component's sums of the listed notes, unchanged.
  - Errors on the system notes. Hooks `.cn-totals` and `.cn-error` kept.

### Receipt `/admin/payments/:id/receipt` and quote document
- The document bar: receipt or refund title, number and status.
- A reversed receipt gets a note saying it no longer counts as received.

### Agreements (on the ledger)
- Titled "E-sign · Booking agreement".
- Each agreement shows **Written → Sent → Signed (or Awaiting signature)**, lit only from the server's `sentAt` and `signedAt`, plus its status badge.
- Empty and loading states.
- The emailed-documents log uses delivery badges.
- Hook `.ed-row` and its texts kept.

### Email dialog (`<app-document-actions>`)
- Warnings, notes and "Sent" on the system note tones; help text as `.ui-help`.
- Hooks `.da-ok` and `.da-warn` kept.

### Cancellations and Accounts export
- **Cancellations:** a stats strip with captions ("what they were worth before", "recorded or still to pay"); refunds as **Recorded** / **Still to pay** badges; "Ledger" links; errors as notes.
- **Accounts export:** a stats strip (count and "₹… invoiced / in / out / credited"); warnings and the "already exported" notice as notes; a titled history.

### Pricing
- **Rate card:**
  - An explanatory note.
  - Categories as titled cards with item counts.
  - ₹ prices; an **Offered / Not offered** badge column; Delete as destructive.
  - Inactive rows in a quieter text colour (was opacity).
- **Packages and seasons:**
  - Notes on the system.
  - Seasonal prices get an **On / Off** badge column.
  - Packages are a grid of cards: badge, description, each line with "follows the rate card" and its terms, Edit and Delete in the footer.

### Cancel dialog
- "₹ 12,47,600.00" became "₹12,47,600.00", like every other finance screen. Hooks `.cb-figures` and `.cb-done` kept.

## 3. Files

**Created**
- `usermodule/fin-status/fin-status.component.ts`
- The five `VENEXA_FINANCE*` / `VENEXA_PAYMENT*` / `VENEXA_DOCUMENT*` documents

**Modified (templates and styles)**
- `payment-ledger`, `payments`, `quotes`, `quote-print`, `invoices`, `invoice-view`, `payment-receipt`, `credit-notes`, `event-documents`, `document-actions`, `cancellations`, `accounting`, `rate-card`, `pricing`, `cancel-booking` (template only)
- `luxe/components.css` (document frame)
- `usermodule.module.ts` (one declaration)

**TypeScript**
- `payments.component.ts`: the failure flag, the status filter, `count()`. No money logic.
- No other component logic changed.

## 4. Not done in this phase
- **The customer portal** (`/portal/:token`, where the customer accepts, signs and pays): outside the admin shell, open decision 7, planned for Phase 10. It was not redesigned; its payment flow is covered by e2e (simulated gateway).
- **A document centre, payments/receipts/credit-notes lists across bookings, and refund states:** no API (F1–F7).
- **The own-scope pop-up on quote, ledger and receipt pages** (F8): needs a shared-service flag, outside this phase's rules.
- **Unsaved-change warnings** on the quote editor: not present before, not added (it would be new behaviour).
