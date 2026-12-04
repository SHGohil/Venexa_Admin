# Venexa finance: screen and API mapping

*Phase 08 · 04 Dec 2026 · Every call below existed before this phase. No endpoint, contract, DTO, calculation or permission changed. API rules: `Venexa_API/CLAUDE.md` (quotes and billing, payments ledger, credit notes, cancellations, documents).*

## 1. Where every figure comes from

| Figure | Computed by | Shown on |
|---|---|---|
| Quote line amounts, taxable value, CGST/SGST/IGST, round off, total | `Service/Gst.Calculate` (server) via `POST Quotes/preview` while editing, the saved quote otherwise | Quote editor, quote document |
| Invoice lines and totals | The invoice as issued (never recalculated) | Invoice document |
| Owed (invoiced, less credit notes, else the accepted quote), received, still to pay, overdue, deposit held, refunded, payment status, instalment states and "left" | `Service/PaymentLedger.Compute` via `GET Payments/event/{id}` | Booking ledger, booking page (Phase 07) |
| Dues per booking, next due | `GET Payments/outstanding` | Payments list |
| **"Still to collect" and "Overdue" totals on the Payments list** | **The browser adds the listed rows** (existing code, unchanged) | Payments list. Labelled "part of what is still to collect" |
| Credit note totals and "still left to credit" (issue dialog) | `POST CreditNotes/preview` | Credit note dialog |
| **"Credited so far" and "Still owed on this invoice" under the credit note list** | **The browser adds the listed notes** (existing code, unchanged) | Invoice page |
| Cancellation charge, refund due | `GET Cancellations/event/{id}/preview` (recomputed on every percentage change) | Cancel dialog |
| Cancellation report totals | `GET Cancellations?from&to` | Cancellations |
| Accounts export counts and sums | `GET Accounting/preview` | Accounts export |
| The ledger's "received of owed" bar | Width = received ÷ owed, both the ledger's figures; no number is shown for it | Booking ledger |

Rule kept everywhere: no screen computes GST, a total, a status or a number from raw data. The two browser sums above were already there; they are marked as such.

## 2. Screens → endpoints

Paths as the services call them (`src/app/shared/services/*.service.ts`). The permission named is the one the API checks.

| Screen | Calls |
|---|---|
| Quotes `/admin/quotes` | `GET Quotes?status&search&page` (`quotes.view`); `GET Quotes/{id}`; `GET Quotes/event-search`; `POST Quotes` (new), `POST Quotes/{id}` (save), `POST Quotes/preview` (totals while editing), `POST Quotes/{id}/send`, `…/accept`, `…/reject`, `POST Quotes/{id}/revise`, `POST Quotes/{id}/delete` (`quotes.manage`); `POST Invoices` (`invoices.issue`); `GET RateItems`, `GET Pricing/packages`, `POST Pricing/lines`; `GET Settings/business`, `GET Settings/states` |
| Quote document `/admin/quotes/:id/print` | `GET Quotes/{id}`, `GET Settings/business`; PDF `GET Quotes/{id}/pdf`; email `GET Documents/draft`, `POST Documents/send` (`documents.send`) |
| Invoices `/admin/invoices` | `GET Invoices?status&search&page` (`invoices.view`) |
| Invoice document `/admin/invoices/:id` | `GET Invoices/{id}`; `POST Invoices/{id}/cancel` (`invoices.cancel`); PDF `GET Invoices/{id}/pdf`; email as above. Credit notes: `GET CreditNotes?invoiceId`, `POST CreditNotes/preview`, `POST CreditNotes` (`invoices.credit`), PDF `GET CreditNotes/{id}/pdf` |
| Payments `/admin/payments` | `GET Payments/outstanding`, `GET Payments/event-search` (`payments.view`) |
| Booking ledger `/admin/payments/event/:id` | `GET Payments/event/{id}`; `GET PaymentModes`; `POST Payments` (`payments.record`); `POST Payments/{id}/reverse` (`payments.refund`); `PUT Payments/event/{id}/plan` (`payments.record`); `GET Invoices?eventId`. Customer link: `GET PortalLinks`, `POST PortalLinks`, `POST PortalLinks/{id}/revoke`, `GET PortalLinks/send-options`, `POST PortalLinks/send` (`portal.manage`). Agreements: `GET Agreements`, `GET Agreements/{id}`, `POST Agreements`, `POST Agreements/{id}`, `…/send`, `…/void`, `…/record-signature` (`agreements.view` / manage), PDF `GET Agreements/{id}/pdf`. Emailed documents: `GET Documents/log`. Move and Cancel: see `VENEXA_BOOKING_WORKFLOW_MAPPING.md` (`Cancellations/event/{id}/preview`, `Cancellations/event/{id}`) |
| Receipt `/admin/payments/:id/receipt` | `GET Payments/{id}`, `GET Settings/business`; PDF `GET Payments/{id}/pdf`; email as above |
| Cancellations `/admin/cancellations` | `GET Cancellations?from&to` (`reports.view`) |
| Accounts export `/admin/accounting` | `GET Accounting/preview`, `GET Accounting/export` (Tally file or spreadsheet), `GET Accounting/gst` (sales register or summary), `GET Accounting/history` (`accounting.export`) |
| Rate card `/settings/rate-card` | `GET RateItems`; `POST RateItems`, `POST RateItems/{id}`, `POST RateItems/{id}/delete` (view `quotes.view`, change `settings.manage`) |
| Packages and seasons `/settings/pricing` | `GET Pricing/rules`, `GET Pricing/packages`; `POST Pricing/rules`, `POST Pricing/rules/{id}`, `POST Pricing/rules/{id}/delete`, and the same for packages (same permissions) |
| Customer portal `/portal/:token` (unchanged this phase) | `GET portal/{token}`, `POST portal/{token}/quote/accept`, `POST portal/{token}/pay`, `GET portal/{token}/pay/{attemptId}`, `POST portal/{token}/pay/{attemptId}/simulate` (simulated gateway only), `POST portal/{token}/agreement/{id}/sign` |

## 3. Missing API capabilities (not built)

| # | Gap | Effect |
|---|---|---|
| F1 | The invoice list carries no paid or outstanding amount per invoice (only `total`) | The list shows the invoice total; what is paid is on the booking's ledger. Payments are tracked per booking, and optionally linked to an invoice |
| F2 | No payments list across bookings (only per booking, and the dues list) | No "recent payments" view; receipts are reached from each ledger |
| F3 | No receipts list, no credit notes list across invoices | Reached from the ledger and the invoice page |
| F4 | Refunds are recorded entries (Refund, Deposit refund) with no initiated, processing or failed states and no gateway refunds | The screens show a recorded refund only; nothing suggests a refund is in progress |
| F5 | Quotes have no history beyond versions and status | No quote timeline |
| F6 | No unified document listing endpoint | No document centre; documents stay on their quote, invoice, receipt and ledger pages, and the ledger lists the emailed ones |
| F7 | No WhatsApp sending of PDFs (only the customer link is sent by WhatsApp) | Documents are shared by email and download; the customer link carries them for the customer |
| F8 | Own-scope refusals (404) on `GET Quotes/{id}`, `GET Payments/event/{id}`, `GET Payments/{id}`, `GET PortalLinks` raise the global error pop-up as well as the page's message | Fix: add `context: skipGlobalErrorDialog()` to those reads in `BillingService` and `PaymentsService` (a shared-service change, outside this phase's rules) |
