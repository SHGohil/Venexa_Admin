# Venexa Phase 12: Customer portal and public enquiry page report

*05 Dec 2026. This phase covered the two pages customers see. Nothing in the backend, API contracts, schema, authentication, authorisation, payment verification or signature validation was changed. No endpoint, feature or data was invented.*

**How claims are marked**

| Label | Meaning |
|---|---|
| **Verified** | A passing e2e test, or a scripted browser check against the API |
| **Code-reviewed** | Read and reasoned about, not exercised |
| **Not verified** | Not checked |

## 1. What exists (discovered, not assumed)

**There are no customer accounts.** There is no customer sign-in, registration, profile, password or "my bookings" list.

Each booking has its own **private link**, `/#/portal/:token`:
- the token in the address is the only credential;
- staff make, send and switch off links on the booking's payments page;
- a link expires.

Everything below is scoped to that one booking.

### Customer portal

One page, `/#/portal/:token`, `PortalComponent`.

| Part | API | Customer actions |
|---|---|---|
| The venue | `GET portal/{token}`: business, phone, email, logo | Call or email (links) |
| The event | the same: name, dates, venues, slots, guests, menu, status in the customer's words | — |
| The quote | the same: lines, subtotal, CGST/SGST/IGST, round off, total, terms, notes, `canAccept`, validity | **Accept** (typed name and tick) → `POST portal/{token}/quote/accept`. **No reject**: none exists in the API. Download PDF. |
| The agreement | the same: title, body, status, sent and signed, fingerprint | **Sign** (typed name and tick) → `POST portal/{token}/agreement/{id}/sign`; Download PDF |
| Money | the same: billed, received, balance, overdue, status, plan, payments (with receipt numbers), invoices, credit notes, `canPay`, `suggestedAmount` | **Pay** → `POST portal/{token}/pay`, then Razorpay checkout or the simulated gateway, then polling `GET pay/{attemptId}`. Receipt, invoice and credit-note PDFs. |
| The function sheet | the same: the issued version | — |
| Your details | `GET public/privacy`, `messagesOn` | **Stop / turn on WhatsApp updates** → `POST portal/{token}/messages` |
| Unavailable | a 404 from the API | — |

### Public enquiry page

One page, `/#/enquire`, `PublicEnquiryComponent`.

| Part | API | Visitor actions |
|---|---|---|
| The venue | `GET public/info`: business name, intro (the owner's own words), logo, venues (name and description), slots, menu types | — |
| Availability | `GET public/availability?venueId&month`: free / partly / booked / past per day, and the booked slots | Choose a venue, a month, a day and one or more times |
| Enquiry | `POST public/enquiry`: name, phone, email, date, venue, slots, guests, menu type, message, consent, plus a honeypot field and the start time (anti-bot) | **Send enquiry**. The API answers with a reference, or refuses with **409** (the date was just taken), **429** (too many), or its own message. |
| Privacy | `GET public/privacy` | Read the notice |
| Unavailable | a 404 when the page is switched off | — |

**What isn't in the API, so isn't on the page:**
- venue photographs, address, contact details on the public page, capacities, services and facilities;
- reviews, social links, room information beyond the name and description;
- event types beyond the menu types.

None was invented.

## 2. Design direction

Both pages now use the Venexa design system: Deep Teal × Sand, the serif for headings, and the shared parts (`ui-card`, `ui-badge`, `ui-note`, `ui-btn`, `ui-field`). Each pairs it with the **venue's own name and logo** in a top bar.
- **Decision recorded:** open decision #7 in the progress doc, "Customer portal and public enquiry pages: exclude or light treatment", is answered by this brief. `PrototypeSkinService` now turns the skin on for `/portal` and `/enquire`. Both components ask for the service, so it is on even when a customer opens a link directly.
- **Not the admin layout:** no sidebar, no admin header, one calm column, and phone first.

## 3. Customer portal: what changed

All **implemented**; verification is in §7.

- **Venue bar:** the logo, the business name, and phone and email as `tel:` and `mailto:` buttons, when the venue has them.
- **Booking at a glance:**
  - the guest's name in the display serif;
  - date, venue, a status badge (the API's own words, toned by meaning);
  - "N days to go" / "Tomorrow" / "Today".
- **"What needs your attention"**, built only from the page's own data. Each entry is a button that scrolls to its section and focuses it:
  - "Accept your quote" (with its validity);
  - "Sign the booking agreement";
  - "Make a payment" (₹ still to pay);
  - "A payment is overdue" (₹ overdue, in red; when online payment is off it says to contact the venue).

  With nothing waiting it says "Nothing needs your attention".
- **Section links** (Event · Quote · Agreement · Payments · Function sheet · Your details), sticky at the top. They are buttons, not `#` links, because the app's addresses already use `#`.
- **Quote as a document:**
  - number, version, a status badge (Accepted / Waiting for you / the API's status) and validity, with Download PDF;
  - lines as a table on wide screens and as one block per line on a phone (item, quantity, rate, GST and amount all kept);
  - a right-aligned totals block (Subtotal, CGST, SGST, IGST, Round off, **Total**), all the API's figures. Nothing is calculated in the browser;
  - terms in a box.
- **Accept form:**
  - says exactly what is being accepted: "quote QT/… (version n) for ₹…, with its terms";
  - typed name, tick, **Accept quote**, and the API's refusal in a danger note;
  - says what is recorded (typed name, time, connection address and the quote version), which matches `PortalController` (`AcceptedName`, `AcceptedIp`, user agent).
- **Agreement:**
  - title, a status badge and sent date, and the text in a scrollable, focusable box;
  - **Sign agreement** with the same pattern, and a note that the name, time and address are recorded with a fingerprint of the text (`SignedIp`, `BodyHash`);
  - once signed, it shows who signed and when, and the first 16 characters of the fingerprint.
- **Payments:**
  - **Booking total / Paid so far / Still to pay**, plus "₹… of this was due already" when overdue;
  - a note that "paid so far" is received less refunds, with a deposit held separately (the ledger's rule);
  - **Pay online:** the amount, an "Up to ₹balance" hint, **Pay now**, and a Test mode badge with the simulated gateway;
  - payment plan, payments received (each with its receipt PDF), invoices and credit notes, as rows with status badges and PDF links;
  - a payment is still shown as received **only after the server confirms it**, as before (`waitForPayment` polls the API).
- **Function sheet:** set-up, a timeline of timings, menu, guest counts, special requests and the on-the-day contact, in a grid.
- **Your details:** the WhatsApp switch and the privacy notice, unchanged in behaviour.
- **Unavailable:** a lock icon, "This page is not available.", and what to do.
- **Footer:** link expiry and the venue's details.

## 4. Public enquiry page: what changed

All **implemented**; verification is in §7.

- **Venue bar** (Deep Teal) with the logo on a white tile (logos are made for paper) and the name.
  - The note "Free dates, live from our calendar" is true: availability comes from the live API.
- **Introduction:**
  - the business name in the display serif;
  - the owner's own intro text (`Settings > Website Enquiries`);
  - a four-step indicator (Venue → Date → Time → Your details) showing the current step (`aria-current="step"`) and completed steps.
- **Venues:** large tiles with a radio mark and `aria-pressed`. A description is shown only when it adds something; the seed data repeats the name.
- **Calendar:**
  - 44 px day buttons;
  - free, some-times-taken and booked colours with a legend;
  - booked days struck through and disabled;
  - the chosen day filled, with a double ring;
  - each day's spoken label in words ("8 December 2026: free");
  - a table caption, and the month announced when it changes.
- **Times:** tiles with their hours, `aria-pressed`, and "You can choose more than one time".
- **Form:**
  - name and phone required (`*` and `required`), everything else marked "(optional)";
  - `type="tel"` / `inputmode`, `autocomplete`, and errors under each field;
  - a placeholder hint for the message, consent as a large tick row, and the privacy notice.
- **Send:** a full-width **Send enquiry** with a spinner while sending, and the note "Sending an enquiry does not book the date. The venue will contact you to talk it through."
- **Summary panel** (1024 px and up, sticky): venue, date and time chosen so far, and the privacy line. It is hidden on narrower screens, where each choice already shows where it was made.
- **Confirmation:** shown **only after the API returns success**, as before:
  - a tick and "Thank you, we have your enquiry";
  - the venue, date and time sent, and the reference;
  - "Asking does not hold the date: it is held once the venue confirms it with you". That is true: a website enquiry arrives as an Open query.
- **Errors** are in danger notes with the API's own words, or the existing messages for 429 and failures. A 409 reloads the month.

## 5. Files changed

| File | Change |
|---|---|
| `components/portal/portal.component.{html,scss,ts}` | The redesigned page; `actions`, `sections`, `go()`, `daysToGo`, `statusTone`, `planTone` |
| `components/public-enquiry/public-enquiry.component.{html,scss,ts}` | The redesigned page; `step`, `chosenSlots` |
| `shared/services/prototype-skin.service.ts` | The design system on for `/portal` and `/enquire` |
| `e2e-pw/customer.spec.ts` | New, 3 tests |
| `e2e-pw/a11y.spec.ts` | +1 test (both themes): contrast and focus on the customer pages |
| `ui-review/phase-12/{before,after}/*.jpg` | Screenshots |
| `VENEXA_UI_UX_PROGRESS.md` | Phase 12 entry; decision #7 answered |

**No service, model or request body was changed.** The input names, button labels and classes the existing tests use (`.pt-facts`, `.pt-pdf`, `.pt-agreement`, `.pt-messages`, `.pt-foot`, `.pt-logo`, `.pe-*`, `acceptName`, `signName`, `#peConsent`, "Accept quote", "Sign agreement", "Pay now", "Send enquiry" and the confirmation wording) are kept.

## 6. Security and data isolation

- **The link is the credential.**
  - Every portal query in `PortalController` is filtered by the link's `EventsId` (code-reviewed), and PDFs are served through the same check.
  - **Verified** (`customer.spec`): with booking A's link, A's invoice PDF returns 200. **B's invoice and B's quote return 4xx.** A's page doesn't contain B's guest name.
  - **Verified:** a made-up link is refused by the API, and the page shows only "This page is not available".
  - A switched-off link stops working (existing `flows.spec`, in the full run).
- **No staff data.** The page shows no staff names, internal notes or admin routes. The API sends status in the customer's words (`branding.spec` checks that "Open" and "Veg" never appear).
- **Payments.**
  - The page never marks a payment successful by itself: it polls the server until the gateway has told the server. That is unchanged.
  - No card or bank details pass through the page: Razorpay's own checkout takes them.
  - The simulated gateway exists only in development, with a visible "Test mode" badge.
- **Signing and acceptance.**
  - Typed name and tick, and the API's checks (quote still `Sent` and in date; agreement text hash), are unchanged.
  - The page states what is recorded.
- **Enquiry form.** The honeypot, start time, 429 rate limit and 409 slot check are unchanged; the button is locked while sending.
  - **Verified:** a double click on a slow server sends **one** request.

## 7. Verification

| Check | Result |
|---|---|
| `e2e-pw/customer.spec.ts` (new), review stack | **3 / 3 passed**: <br>1. **Next steps:** the page is on the design system, shows the guest's name, lists "Accept your quote"; the list's button moves focus to the quote; accepting records "Accepted by E2E Customer", and the step leaves the list. <br>2. **Isolation:** own invoice 200; another booking's invoice and quote refused; the other guest's name absent; a made-up link refused, and the page shows nothing of a booking. <br>3. **Enquiry form:** empty details are refused on the page with no request sent. A server failure shows the error, keeps what was typed and shows no thank-you. A slow server and a double click give **one** request and the confirmation. |
| `a11y.spec` "contrast and focus on the customer pages", light and dark, review stack | **2 / 2 passed, 0 findings** (WCAG 2.2 AA text, large-text and control-border contrast; a visible focus outline) |
| Existing customer journeys | In the full run: <br>• `flows`: customer accepts and pays through the gateway, the booking confirms, a switched-off link stops working; the visitor sends an enquiry on a phone. <br>• `documents`: pay, then sign; signing confirms; the PDF opens. <br>• `branding`: logo, customer wording, Indian grouping, link expiry line. <br>• `privacy`: Stop WhatsApp updates. |
| Full e2e suite on a fresh database (`run-e2e.ps1`), after all changes | **164 passed, 1 failed** out of 165 (24 min, about twice the usual time, so the machine was busy). <br>The failure was `roles` "someone with the floor-staff role can open every page in their menu". It failed in the test tool, not on an assertion: Playwright reported "End of central directory record signature not found … not a zip file, or file is truncated" while writing its trace. That spec doesn't touch the customer pages. Every customer journey listed above passed. |
| Re-run of `roles` (`run-e2e.ps1 -Filter "roles"`) | A new fresh copy of the database: **6 / 6 passed** (1.4 min), including the floor-staff test |
| Responsive sweep: 5 views (quote waiting, full booking, unavailable, enquiry start, enquiry filled) × 1440 / 1280 / 1024 / 768 / 390 / 360, light, and 1440 / 390, dark | **40 views: 0 overflow, 0 failed calls, 0 script or console errors.** The confirmation screen was taken at 1440 and 390 after a real submission to the throwaway database. Screenshots were opened; two problems were found and fixed: line GST was hidden on a phone, and the summary panel sat at the top on a phone. |
| Production build | **Passed**, no warnings. Not served. |
| ESLint: the two components, the skin service and the a11y spec against the last commit, plus the new spec | **10 → 10**, all pre-existing kinds; the new spec has none |
| Unit tests | None exist for these components |

**Not verified:**
- **Razorpay:** no sandbox keys here. The checkout code path is unchanged; the simulated gateway was tested.
- **Real PDF rendering of each document type on a phone:** each link was checked to return a PDF (`documents.spec`, `customer.spec`), but not opened on a device.
- **A screen-reader session.**

## 8. Accessibility

- **Landmarks and headings:** a header bar, `main`, `nav` landmarks for the section and contact links, one `h1`, and `h2` per section.
- **Announcements:** status in notes with `role="status"`, errors with `role="alert"`.
- **Choices:** venue, day, time, Chart-style toggles and "what needs attention" are real buttons with `aria-pressed` or descriptive names; booked days are disabled with a spoken status.
- **Labels:** every input has a visible label; required fields are marked and `required`; optional fields say so.
- **Touch targets:** day cells 40–44 px, tiles at least 56 px, primary buttons 48–52 px.
- **Contrast and focus:** verified on both pages in both themes (0 findings).
- **Focus after "go to":** focus moves to the section (`tabindex="-1"`), so keyboard and screen-reader users land where the button said.

## 9. Remaining issues and backend limitations (prioritised)

1. **No reject or "ask for changes" on a quote.** The API has no such action, so the page says "contact us" instead.
2. **No customer account or list of bookings.** Each booking has its own link, by design.
3. **The public page has no address, phone, photos, capacities or facilities.** `public/info` doesn't send them. Adding them needs fields in Settings and the API. Until then the page uses only the business name, logo, intro and venue descriptions.
4. **Razorpay not tested end to end** (no sandbox).
5. **No screen-reader audit** on either page.

## 10. Deferred improvements

- Venue photos and capacities on the enquiry page (API and settings first).
- A "request changes" message from the quote, if the API gains it.
- Add-to-calendar for the event date (an `.ics` from the API).

## 11. Scores (honest, out of 10)

### Customer portal

| Area | Before | After | Note |
|---|---|---|---|
| Overall UI | 4 | 8.5 | On brand, calm, document-like |
| Navigation and usability | 4 | 8.5 | What needs attention first, section links, focus moves |
| Booking experience | 5 | 8 | At-a-glance status and countdown; no list of bookings by design |
| Quotation experience | 5 | 8.5 | Clear lines and totals, explicit acceptance summary; no reject (API) |
| Document signing UX | 5 | 8 | Clear status and what is recorded; typed-name signing as the API defines |
| Payment experience | 5 | 8 | Three figures, overdue stated, plan and receipts; Razorpay not tested |
| Responsive design | 5 | 9 | Phone-first, 40 views clean |
| Accessibility | 5 | 8 | Contrast and focus verified; no screen-reader session |
| Functional reliability | 7 | 8.5 | Every journey in the full run; isolation verified |

### Public enquiry page

| Area | Before | After | Note |
|---|---|---|---|
| Visual design | 4 | 8 | Brand bar, serif, tiles, calendar |
| Brand presentation | 4 | 7.5 | The venue's name and logo; no photos (no data) |
| Information hierarchy | 5 | 8.5 | Steps, summary, clear required and optional |
| Enquiry conversion | 5 | 8 | Fewer doubts (what happens next), a confirmation with what was sent |
| Form UX | 5 | 8.5 | Labels, input types, errors, spinner, one request per click |
| Responsive design | 5 | 9 | Large touch targets, phone layout checked |
| Accessibility | 5 | 8 | Spoken day status, `aria-pressed`, contrast and focus verified |
| Functional reliability | 7 | 8.5 | Refusal, failure and double-click verified; success in the full run |

**Status:** COMPLETED, pending owner approval. The application-wide final QA is **not started**.
