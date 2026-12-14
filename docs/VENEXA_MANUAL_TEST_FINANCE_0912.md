# Manual test script: the seven finance features of 09 Dec 2026

*Written 14 Dec 2026 for review item GL-14. Each of these features has API tests. None has an end-to-end browser test, because the
e2e runner cannot run on the development machine. Until it can, run this script by hand on staging before the pilot, and again after
any change to billing.*

**Before you start**
- Use staging, or a local copy with test data. **Never use the live database.** Use a test booking and a test customer, named so
  they are easy to delete (for example "MT 14-Dec Guest").
- Sign in as an Administrator. Some checks below use a role without one permission: make that test user first on Settings → Users.
- Payment gateway: `Payments:Gateway = simulated` (with `Payments:AllowSimulated=true` outside Development). No money moves, and the
  customer page shows "Test mode: no real money moves". The simulated gateway answers refunds at once with "Processed".
- Business Profile (#/settings/business) needs the GST number (GSTIN), state, legal name, address, city and a 6-digit PIN. The quote
  and invoice prefixes must be 3 characters or fewer if you test e-invoicing.
- Record each step's outcome in the last column: **P**ass, **F**ail with a note and screenshot, or **N/A**.

The API test class for each feature is named in its heading. A failure that the API tests do not catch is most likely a screen
problem, so note what the screen showed.

---

## 1. GST on advances (AdvanceGstTests)

| # | Do | Expect | P/F |
|---|---|---|---|
| 1.1 | Business Profile → "GST on advances": tick **Work out GST on advances**, leave **From** empty, **Save** | Refused: From is required | |
| 1.2 | Set **From** to today. Set **Refund voucher prefix** to the same as the receipt prefix. **Save** | "Refund vouchers need a prefix of their own, different from quotes, invoices, receipts and credit notes." | |
| 1.3 | Prefix `RV`, **Save** | Saved | |
| 1.4 | Remove the GSTIN in another tab, then try 1.3 again | "Add the venue's GST number and state to the business profile first: GST on advances applies only to a registered venue." Put the GSTIN back afterwards | |
| 1.5 | On a booking with an accepted quote and **no invoice**: Payments → **+ Record payment**, a payment of ₹11,800, **Save**. Open its receipt | Titled **RECEIPT VOUCHER**. The table "GST included in this advance · place of supply …" shows the quote's rate, a taxable value of ₹10,000 and CGST + SGST (IGST for a customer in another state). The footnote mentions Rule 50 | |
| 1.6 | Same booking: record a refund of ₹1,180. Open it | Titled **REFUND VOUCHER**, numbered `RV/…/0001` (its own counter). The footnote mentions Rule 51 | |
| 1.7 | Try to reverse the advance from 1.5 | "A refund voucher took back GST on this advance. Reverse the refund voucher first, then this advance." | |
| 1.8 | On a booking **with no accepted quote**, record an advance | GST at 18% in the venue's own state | |
| 1.9 | Issue the invoice for the 1.5 booking, then try to cancel it | Refused: "Money was received for this booking while this invoice was live… Issue a credit note and a new invoice instead." | |

## 2. TDS deducted by the customer (TdsTests)

| # | Do | Expect | P/F |
|---|---|---|---|
| 2.1 | **+ Record payment**, kind Payment, tick **The customer deducted TDS** | The fields **Section**, **TDS deducted (₹)** and **Customer's TAN** appear; the amount label becomes **Amount that arrived** | |
| 2.2 | Leave Section empty, **Save** | "Choose the section the customer deducted TDS under." | |
| 2.3 | TAN `ABC123` | "That is not a valid TAN (10 characters, like HYDA12345B)." | |
| 2.4 | Section 194C 2%, arrived ₹49,000, TDS ₹1,000, TAN `HYDA12345B`, **Save** | The row shows "TDS ₹1,000 (194C) · certificate pending" and "+ ₹1,000 TDS". Paid so far counts ₹50,000 | |
| 2.5 | Open the receipt | "TDS deducted by you, section 194C", "Credited to your account (₹)" ₹49,000, and the request to send Form 16A | |
| 2.6 | Try to record TDS on a refund | "Only a payment received can have TDS deducted from it." | |
| 2.7 | Refund more than ₹49,000 of this payment | "You can refund at most the cash received (₹…). The ₹… TDS the customer deducted is not refunded…" with ₹49,000 and ₹1,000 | |
| 2.8 | On the row: **Add certificate**, number and date, **Save** | Toast "TDS certificate recorded."; the row no longer says pending | |
| 2.9 | **Mark pending** | Toast "The certificate is pending again." | |
| 2.10 | Accounts Export → **TDS register (spreadsheet)** for this month. Also check #/payments/received → "TDS deducted by customers" | The payment is listed with section, TAN and certificate | |

## 3. E-invoice / IRN (EInvoiceTests)

| # | Do | Expect | P/F |
|---|---|---|---|
| 3.1 | Business Profile → "E-invoicing": tick **Register B2B invoices and credit notes on the IRP**, **From** today, **Save** | Saved. With a missing PIN or a prefix over 3 characters it is refused, saying which | |
| 3.2 | Issue an invoice to a customer **without** a GSTIN | No e-invoice panel. The JSON download says "The customer has no GSTIN, so this invoice needs no e-invoice (B2C)." | |
| 3.3 | Issue an invoice to a customer **with** a GSTIN, where one line has no HSN/SAC code | Panel "E-invoice · {number}", **IRN pending**. **Download e-invoice JSON** is refused: the line needs a 6-digit HSN/SAC code | |
| 3.4 | Fix the line (on a new invoice if needed) and download the JSON | A JSON file downloads. Upload it to the IRP **sandbox**, never the live IRP | |
| 3.5 | **Record the IRP's answer**: paste the sandbox answer, or type IRN, Ack no, Ack date and Signed QR code. **Save** | The panel shows **Registered on the IRP**, ack … on …. The invoice and its PDF show IRN, Ack no, Ack date and a QR image | |
| 3.6 | Record a 10-character IRN on another invoice | "The IRN is the 64-character code…" | |
| 3.7 | Record the IRN from 3.5 on a second invoice | "That IRN is already recorded on another document." | |
| 3.8 | Record a QR code for a different amount | "The signed QR code is for ₹…, not the invoice's ₹…" | |
| 3.9 | Credit note on the 3.5 invoice | Its own panel, IRN pending, same steps | |
| 3.10 | Accounts Export → "E-invoices waiting for an IRN" → **E-invoice JSON** | The pending documents in one file. With none left: "No invoice or credit note in these days is waiting for an IRN." | |
| 3.11 | *(next day, or with the database date moved on staging)* Try to cancel the 3.5 invoice after 24 hours | "…registered on the IRP more than 24 hours ago… Issue a credit note instead." | |

## 4. Vendor costs (VendorCostTests)

| # | Do | Expect | P/F |
|---|---|---|---|
| 4.1 | Getting Set Up → Parts you use: **Vendors and Costs** on. Finance → **Vendors & Costs** → **Add a vendor**, with a GSTIN and a PAN that does not match it | "The PAN does not match the GSTIN…" | |
| 4.2 | Fix the PAN and save. Add a second vendor with no GSTIN | Both are listed | |
| 4.3 | Booking → "Costs · Vendors and margin" → **Add a vendor's bill**: vendor with a GSTIN, value before GST ₹20,000, GST ₹3,600. **Record the bill** | The bill is listed. "Vendor cost before GST" ₹20,000; "Margin" = income before GST − ₹20,000, with "% of income" | |
| 4.4 | The same bill number for the same vendor again | "Bill {n} from {vendor} is already recorded…" | |
| 4.5 | A bill from the vendor with no GSTIN, with GST | "{vendor} has no GSTIN, so its bill carries no GST you can claim…" | |
| 4.6 | GST of ₹10,000 on ₹20,000 | "The GST is more than 40% of the value before GST…" | |
| 4.7 | **Pay** on the 4.3 bill: more than ₹23,600 | "That is more than the bill still needs (₹…)." | |
| 4.8 | Pay ₹23,600 with TDS kept back ₹400 (paid ₹23,200). **Record the payment** | The bill is paid; "Still owed to vendors" goes down; #/vendors → TDS to deposit shows ₹400 | |
| 4.9 | **Cancel** the paid bill | "Payments were made against this bill. Reverse them … first, then cancel it." | |
| 4.10 | #/vendors → Still owed / Event margin → **Download (CSV)** | The file opens in Excel with the same figures | |

## 5. Vendor advances (VendorCostTests)

| # | Do | Expect | P/F |
|---|---|---|---|
| 5.1 | Booking card → **Pay an advance**: vendor A, ₹5,000, paid on tomorrow | "The date paid cannot be in the future." | |
| 5.2 | Paid on today, **Record the advance** | "₹5,000 paid in advance, no bill yet"; listed under "Advances, no bill yet"; on #/vendors → Still owed: "Advances with no bill yet: ₹5,000" | |
| 5.3 | Record a ₹4,000 bill from vendor A, then **Count against a bill** → that bill | "The advance (₹5,000 with its TDS) is more than this bill still needs…" | |
| 5.4 | Record a ₹10,000 bill from **vendor B** and try to count the advance against it | "An advance can only go against a bill from the same vendor for the same booking." | |
| 5.5 | A ₹10,000 bill from vendor A; **Count it against the bill** | The bill still needs ₹5,000; the advance leaves "no bill yet" | |
| 5.6 | Count it again | "That payment is already counted against a bill." | |
| 5.7 | **Move back** | The advance is back under "no bill yet" | |
| 5.8 | **Reverse** the advance | Shown under "Advances reversed: …"; no longer in Still owed | |

## 6. Final guest count (FinalCountTests)

| # | Do | Expect | P/F |
|---|---|---|---|
| 6.1 | A future booking with an accepted, invoiced quote: Booking → "After the event · Final guest count" | Refused until the event day: "The final count is recorded on or after the event day." | |
| 6.2 | A past booking with an accepted quote that is **not invoiced** | "Issue the invoice for quote {n} first…" | |
| 6.3 | A past booking with no accepted quote | "There is no accepted quote to count against." | |
| 6.4 | A past, invoiced booking (guarantee 200 plates): **Record the final count**, leave every Served empty, save | "Give the number served for at least one line." | |
| 6.5 | Served 230, Price for extra ₹500 each | Before saving: "Extra invoice of about ₹15,000 before GST will be issued now." **Save and issue the invoice** → stats Counted / Over the guarantee 30 / **Extra invoice** with a link. The extra invoice notes "Served over the guarantee in quote …" | |
| 6.6 | **Count again** | "To count again, cancel the extra invoice {n} first." | |
| 6.7 | Cancel the extra invoice, count again with Served 180 | "Under the guarantee", billed at the guarantee; Extra invoice "None"; **Save the count** | |
| 6.8 | A cancelled booking and a booking marked Lost | "This booking was cancelled, so it takes no final count." / "…marked Lost…" | |
| 6.9 | As a user with `invoices.issue` but **not** `quotes.view` | Recording the count is not offered (the API refuses it) | |
| 6.10 | #/invoices | "Final guest count to record for N bookings…" lists past bookings that still have no count | |

## 7. Refunds through the payment gateway (GatewayRefundTests)

| # | Do | Expect | P/F |
|---|---|---|---|
| 7.1 | Settings → Customer Portal: "Customer portal is on", "Online payment: Ready". Send the customer link for a booking with a balance, open it, **Pay now** ₹2,000 | The payment appears on the booking's ledger as an online payment | |
| 7.2 | On a **cash** payment row | No **Refund online** button. Through the API: "This was not paid online through the payment gateway. Record the refund the way the money is given back." | |
| 7.3 | Online row → **Refund online**, amount ₹3,000 | "At most ₹… of this payment can still go back…" (₹2,000) | |
| 7.4 | Amount ₹500, **Send refund** | Toast "Refund sent" / "The money is back with the customer."; the row reads "Through the payment gateway · back with the customer"; Paid so far drops by ₹500 | |
| 7.5 | Refund the remaining ₹1,500, then try again | "All of this payment has already gone back through the gateway." | |
| 7.6 | Try to reverse a gateway refund | "This refund went back through the payment gateway and cannot be undone here." | |
| 7.7 | As a user without `payments.refund` | No **Refund online** button | |
| 7.8 | **Razorpay test mode only** (test keys, never live): repeat 7.1 and 7.4 | The refund shows in the Razorpay test dashboard; the row reaches "back with the customer" once the webhook arrives. If the gateway is slow: "Waiting for the payment gateway" | |

---

## Clean-up
Delete the test bookings, customers and vendors, or keep them clearly named if staging is shared. Undo any settings you changed
(GST on advances, e-invoicing, the portal) unless staging is meant to keep them.

## Sign-off
| Feature | Tested by | Date | Result | Notes |
|---|---|---|---|---|
| 1 GST on advances | | | | |
| 2 TDS | | | | |
| 3 E-invoice | | | | |
| 4 Vendor costs | | | | |
| 5 Vendor advances | | | | |
| 6 Final count | | | | |
| 7 Gateway refunds | | | | |
