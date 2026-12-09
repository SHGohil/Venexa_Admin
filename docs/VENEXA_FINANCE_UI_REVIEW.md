# Venexa finance: UI review

*Phase 08 · 04 Dec 2026 · Before: `prototype-review/phase08/before/`; after: `prototype-review/phase08/after/` (12 routes × 1440 / 1280 / 1024 / 768 / 390 / 360, dark at 1440 and 390, five dialogs at 1440 and 390, print renderings, the three PDFs).*

## 1. Before and after

| Screen | Before | After |
|---|---|---|
| Booking ledger | Six equal cards, "₹" wrapping onto its own line; Move and Cancel floating; no hierarchy between owed, received and overdue | One band: owed as the headline, a received-of-owed bar, four figures with captions that say how they relate ("part of what is still to pay", "not counted as paid"), the status badge. Plan, entries and agreements in the main column; customer link, date and cancellation beside them |
| Payments | Three cards; plain status tags; no next due; a failed load said "Nothing is due" | Summary strip; status filter with counts; **Next due**; overdue rows edged; badges; an honest failure state |
| Quotes list and editor | Plain tags; "Subtotal" (meaning the taxable value) | Badges; ₹ totals; quiet tone for superseded, rejected and expired quotes; editor sections; a totals panel headed "Worked out by the server", **Taxable value** and **Total payable**; Delete draft as destructive |
| Invoices | Plain tags; no event date | Event date column; badges; ₹ totals; cancelled rows struck through; a line on how invoices are corrected |
| Quote, invoice and receipt documents | A loose wrapping row of buttons, Cancel invoice in the middle; quote 275px too wide on a phone | Sticky document bar (back, kind, number, status, then actions, destructive last); status notes; framed sheet; no overflow at any width; print unchanged |
| Credit notes | Sentence with two figures | Titled panel, empty state, a two-figure strip |
| Agreements | Status as coloured words | Status badge and a Written → Sent → Signed track from the server's dates |
| Email dialog | Bordered red and green boxes | System note tones |
| Cancellations, Accounts export | Separate cards | Stats strips with captions; refund Recorded / Still to pay badges; notes |
| Rate card, packages and seasons | Plain tags, opacity-dimmed rows, packages as bullet lists | Offered/On badges, ₹, quieter inactive rows (text colour, AA-safe), packages as a card grid with each line's terms |

## 2. Responsive and theme

| Check | Result |
|---|---|
| 12 routes × 6 widths (light) | 66 views. One overflow found (quote at 1024, 22px, a tooltip off the edge), fixed and re-checked: **0** |
| 12 routes × 2 widths (dark) | 22 views, **0** problems |
| Phones | Tables become cards; the ledger band goes two by two; the document bar wraps; the sheet's line table scrolls inside the sheet; dialogs fill the width |
| Failed calls, script or console errors on the Admin sweep | 0 |

## 3. Roles (walk of the 11 finance routes)

| Role | Result |
|---|---|
| Accounts | Every finance page opens. Record payment, Edit plan, Reverse, Cancel invoice, Issue a credit note and the Tally download appear (as their permissions allow) |
| Sales Manager | Quotes, invoices, payments, ledger (without Record, Reverse or Plan), receipts, cancellations, pricing; Accounts export redirected |
| Sales Executive (own bookings only) | Quotes, payments, cancellations and pricing open; invoices and Accounts export redirected. **Opening another seller's quote, ledger or receipt by its address shows the page's own message and the global "not found" pop-up as well** (F8, existing; needs a shared-service flag) |
| Operations, Floor staff | Every finance route redirected (no finance permission), no pop-up |

## 4. Scores (honest, against the brief's targets)

| Area | Target | Score | Why not higher |
|---|---:|---:|---|
| Visual design | 9.5 | **8.5** | Consistent and calm across all screens, but the quote editor is still a long modal, and the customer portal (the customer-facing money page) was not touched |
| Financial information clarity | 9.5 | **9** | Every figure labelled with how it relates (owed vs received vs still to pay vs overdue; taxable vs payable); two existing browser sums are kept and marked |
| Workflow usability | 9.5 | **8** | Ledger and lists are clearer; no cross-booking payments, receipts or credit-note lists, no document centre (no API); no unsaved-change warning in the quote editor |
| Consistency with the design system | 9.5 | **9** | One status badge, stats strips, notes and document frame everywhere |
| Responsive design | 9 | **9** | 0 overflow in 88 views; documents usable on a phone |
| Accessibility | 9 | **8.5** | Badges carry words, inactive rows no longer use opacity, actions named; see the validation report for the a11y spec run. Screen-reader testing not done |
| Functional reliability | 9.5 | **8.5** | All money logic untouched and every figure from the API; the e2e run found four failures, three of them wording and hooks this phase changed (all fixed), one a server stall. The own-scope pop-up (F8) remains |

## 5. Remaining issues

1. F8: the extra pop-up for own-scope refusals on the quote, ledger and receipt pages.
2. The customer portal is not redesigned (Phase 10, decision 7).
3. Credit note and agreement PDFs were not downloaded in this phase's checks (no such records in the review data at the time); the quote, invoice and receipt PDFs were.
4. Razorpay was not tested (no credentials); the simulated gateway is (e2e "customer pays").
5. The quote editor has no unsaved-change warning (never had one).
