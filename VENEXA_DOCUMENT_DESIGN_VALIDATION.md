# Venexa documents: design validation

*Phase 08 · 04 Dec 2026 · Review stack (dev server 4300, preview API 5097, throwaway copy of the database). Screens: `prototype-review/phase08/after/`.*

## 1. What a document page is now

Quote (`/admin/quotes/:id/print`), tax invoice (`/admin/invoices/:id`) and receipt (`/admin/payments/:id/receipt`) share one on-screen frame:
- **Document bar** (`.qp-actions`, `.no-print`), sticky under the header from 700px up:
  - back link (icon, named), kind ("Quotation · version 1", "Tax invoice", the receipt's own title), number and status badge;
  - actions: related page (Payments), Download PDF, Email to customer, **Print / Save as PDF** (primary), and the destructive **Cancel invoice** last, as a text button.
- **Status notes** (`.no-print`) under the bar for a cancelled invoice or a reversed receipt, saying what that means for the money.
- **The sheet:** unchanged markup and print styles, framed on screen with a soft shadow; up to 1100px its line table scrolls inside the sheet.
- **Credit notes** under the invoice, aligned to the sheet's width.

## 2. Checks

| # | Check | Method | Result |
|---|---|---|---|
| 1 | The printed sheet is unchanged | `git diff` of the three templates: **no changed line touches** `qp-sheet`, `qp-head`, `qp-parties`, `qp-table` or `qp-totals`; all new CSS is inside `@media screen` | Pass |
| 2 | Printing shows the sheet only | Chrome print emulation on quote, invoice and receipt: document bar hidden, menu hidden (`print-*.png`) | Pass |
| 3 | Nothing else prints | First print emulation showed a 1px teal-to-champagne line at the top: the page-loading bar (restyled in Phase 02) caught mid-request. Fixed with a print rule hiding `ngx-loading-bar`; re-checked: the top row of all three printed pages is pure white | **Found and fixed** |
| 4 | Download PDF works for each kind | Clicked **Download PDF**: `quote_23.pdf` 50,905 bytes, `invoice_19.pdf` 47,226 bytes, `receipt_22.pdf` 47,939 bytes; each file starts `%PDF-` | Pass (quote, invoice, receipt) |
| 5 | Credit note and agreement PDFs | Same component and path pattern (`CreditNotes/{id}/pdf`, `Agreements/{id}/pdf`); no credit note or agreement existed in the review data at the time | **Not executed** in this phase (the e2e `credit` and `documents` specs exercise the pages) |
| 6 | Email to customer | e2e `documents.spec`: email a quote ("Sent", `.da-ok`), email switched off (`.da-warn`) | See `VENEXA_PAYMENT_WORKFLOW_VALIDATION.md` §4 |
| 7 | E-sign presentation | e2e `documents.spec`: write, send, customer signs on the portal; the row says "signed by E2E Customer". The new Written → Sent → Signed track reads only `sentAt` and `signedAt` | See the same section |
| 8 | Phones | Quote at 390 overflowed by 275px before; now 0 at 390 and 360. Invoice and receipt 0. The bar wraps, the sheet keeps its columns (the table scrolls) | Pass |
| 9 | 1024px | The quote overflowed by 22px: the "Print" tooltip hung off the right edge. Tooltip removed | Fixed |
| 10 | Dark mode | The sheet stays black on white (as a printed document), the bar follows the theme (`*-1440-dark.png`) | Pass |
| 11 | WhatsApp | Documents are not sent by WhatsApp (no API). The customer link is sent by WhatsApp from the ledger; e2e covers the link | n/a (F7) |

## 3. Statutory and business fields

Not changed in content or order: seller name, address, GSTIN, PAN; customer, address, GSTIN; place of supply; HSN/SAC per line; quantity, rate, discount, taxable value, GST rate, amount; CGST and SGST, or IGST; round off; total; invoice number, date, due date; quote reference; terms; signatory. All values are the API's.
