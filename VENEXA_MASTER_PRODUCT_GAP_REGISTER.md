# Venexa master product gap register

*Audit of 05 Dec 2026. Audit only: no application code, schema or data was changed.*

**Code state:**
- `Venexa_Admin` `7683bb0` (branch `ui/luxe-redesign`);
- `Venexa_API` `c1386c4` (branch `perf/query-memory-grants`).

**Relation to the Phase 17 register:**
- Production and infrastructure blockers are already in `VENEXA_MASTER_REMEDIATION_REGISTER.md` (R-01 to R-58). They are referenced here by R-ID, not repeated.
- This register adds what that one did not look for: product features, actions, endpoints, data and workflows.

## How each status was established

| Status word | Meaning |
|---|---|
| **Complete** | The code exists end to end (screen → service → API → database), **and** an executed test covers it |
| **Partial** | Part of the feature exists: the API without a screen, a screen without a part of the workflow, or a documented limitation |
| **Missing** | Nothing implements it |
| **Untested** | The code exists but has never run against the real outside service (gateway, mail, WhatsApp, Tally, AI provider) |

**Evidence used:**
- a trace of all 453 template actions into their component methods;
- a match of the 234 staff-app HTTP calls against the 291 API routes;
- read-only SQL on the throwaway `VenexaPreview` copy and the local `VenexaConventionDB`;
- the EF model-drift check;
- the backend suite (626 / 626, 05 Dec);
- the page sweep run in this audit (`pages.spec`; result in `VENEXA_COMPLETE_PRODUCT_COMPLETION_AUDIT.md` §9).

**Requirement source:**
- "Documented" means the feature is in `PRODUCT_ROADMAP.md`, a phase report or `CLAUDE.md`.
- "Recommendation" means the audit suggests it; it is not a committed requirement.

## Summary

| Priority | Product gaps (G-) | Production blockers (R-, Phase 17) |
|---|---|---|
| P0 | 0 | 4 (R-01 to R-04) |
| P1 | 4 | 11 |
| P2 | 9 (G-06 closed 06 Dec 2026; 8 open) | 19 (5 fixed in Phase 17) |
| P3 | 28 (7 closed on 06 Dec 2026: G-29, G-30, G-31, G-32, G-33, G-34, G-41; 21 open) | 21 |

**No P0 product gap was found:**
- no screen fakes a save;
- no action calls a missing method;
- no staff-app call points at an endpoint that does not exist, except one unused service (G-30);
- no dummy data ships in the app.

## P1: core workflow cannot be proven or used in production

| ID | Module | Feature | Expected | Actual | FE | BE | DB | Tests | Files | Root cause | Business impact | Recommended implementation |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| G-01 | Payments, portal | Online payment by Razorpay (Documented, roadmap step 11) | The customer pays on the portal; the webhook records the money and confirms the booking | Built. Only the simulated gateway has ever run | Complete | Complete (`Service/OnlinePayments`, `Controllers/GatewayWebhookController.cs:29`) | Complete | **Untested** against Razorpay | `components/portal/portal.component.ts:253` (checkout script) | No sandbox keys (R-05) | Real money path unproven | Sandbox run: order, payment, webhook, refund. Or launch with `Payments:Gateway=none` |
| G-02 | Messages | WhatsApp sending (Documented, step 6: "provider not yet tried live") | Templates go to customers and staff through WhatsApp Cloud | Outbox, retries, consent and quiet hours are built; the provider is `Log` (sends nothing) | Complete | Complete | Complete | **Untested** live | `Venexa_API/Service` messaging; roadmap line 33 | No Meta business account or approved templates | Reminders, confirmations and portal links reach nobody by WhatsApp | Set up WhatsApp Business, approve the template names, send one of each |
| G-03 | Documents, sign-in | E-mail: documents, password reset, alerts (Documented, step 15) | Quotes, invoices, receipts, agreements and reset codes are e-mailed | `Email:Provider=Log` everywhere; never sent through SMTP (R-14) | Complete | Complete | Complete | **Untested** live | `appsettings.example.json` Email block | No mail account | Locked-out staff cannot reset; documents not delivered | SMTP account with SPF/DKIM; send each document kind once |
| G-04 | All | Production build reaches the API (R-02) | The deployed app calls the real API | `environment.prod.ts:4` is `https://api.venexa.example/api` | Partial | n/a | n/a | n/a | `Venexa_Admin/src/environments/environment.prod.ts:4` | Hosting not decided | Production build cannot work | Same-origin `/api` once hosting is chosen |

## P2: important functionality incomplete, workaround exists

| ID | Module | Feature | Expected | Actual | FE | BE | DB | Tests | Files | Business impact | Recommended implementation |
|---|---|---|---|---|---|---|---|---|---|---|---|
| G-05 | Database | Local database at the current schema | The local and live databases carry all 70 migrations | Local `VenexaConventionDB`: **59 of 70** applied (the throwaway copies: 70). The model matches the latest migration (`has-pending-model-changes`: none) | n/a | n/a | Partial | Verified by query | `__EFMigrationsHistory` | Running this build on the local or live database without the 11 migrations fails | Apply through the rehearsed migration (R-06); never by hand |
| ~~G-06~~ **CLOSED** | Portal links | Who opened a customer link | Staff see when and how often a customer link was used | API logs every portal call (`PortalLogs`) and serves it at `GET api/PortalLinks/{id}/log`; **no screen calls it** | Missing | Complete (`Controllers/PortalLinksController.cs:225`) | Complete | API tested; no UI | `usermodule/payment-ledger/payment-ledger.component.html` (Customer link card) | Staff cannot tell whether the customer looked at a quote | A "Last opened / opened N times" line on the link card **Closed 06 Dec 2026: each customer link on a booking's money page has a **What they did** button (shown once it has been opened) listing the latest 100 actions in plain words (opened the page, accepted the quote, signed, downloaded a document, started or made a payment, turned messages on or off) with the details and the address they came from; `e2e-pw/portal-activity.spec.ts` covers it.** |
| G-07 | Finance (Documented gap F1) | Paid and outstanding per invoice | The invoice list shows paid and balance per invoice | Payments are held per booking, not per invoice; the list shows totals only | Partial | Partial | Partial (no allocation table) | n/a | `VENEXA_FINANCE_API_MAPPING.md` F1; `usermodule/invoices` | Accountant cannot see settlement per invoice | Allocation of payments to invoices (API, DB and UI); a product decision first |
| G-08 | Finance (Documented F2, F3) | Lists of payments, receipts and credit notes across bookings | Finance staff browse all receipts or credit notes for a period | Only per booking (ledger) and per invoice; Accounts Export covers the period as files | Missing | Missing (no list endpoints) | Complete | n/a | `VENEXA_FINANCE_API_MAPPING.md` F2, F3 | Daily cash-up needs the export or opening each booking | `GET Payments?from&to`, `GET CreditNotes?from&to` and two list pages |
| G-09 | Finance (Documented F4) | Refund states and gateway refunds | A refund shows initiated, processing, completed or failed; online payments refund through the gateway | Refunds are recorded entries only | Partial | Partial | Partial | n/a | F4 | Online refunds done by hand in the gateway | Only after G-01 is live |
| G-10 | Accounts export | Tally import proven | The XML imports into the customer's Tally | Format follows Tally's documented import; never imported into a real Tally (roadmap line 366) | Complete | Complete | n/a | **Untested** against Tally | `Service/Accounting.cs` | First month's import may need adjusting | The accountant imports one month in a copy of their company |
| G-11 | Assistant | AI assistant with a real provider (Documented, step 14) | Summaries, replies and draft quotes from Claude | Only the simulated provider has run; off by default | Complete | Complete | Complete | **Untested** live | `Controllers/AssistController.cs` | Feature unavailable until a key is set | Optional: key, then one session per prompt kind |
| G-12 | Frontend tests | Component unit tests (R-35) | Logic in services is unit tested | `ng test` is theme scaffolding; the e2e suite is the only frontend test | Missing | n/a | n/a | n/a | `Venexa_Admin/src/**/*.spec.ts` | Regressions found only by the slow e2e run | Unit tests for services with logic (dashboard data, quote editor) |
| G-13 | Notifications | Read state and click-through from the bell | The bell counts unread items and each opens its booking | Bell counts **recent changes** (no read/unread, by API design); bell items are plain text (only "See all" is a link); the Notifications page does open each booking; the bell is loaded **once** when the header starts and never refreshed (seen 05 Dec: "Nothing new" while the API held 72 items, until the page was reloaded) | Partial | Partial (no read state) | Partial | Page tested | `shared/components/header/elements/notification/notification.component.html:4-28` | Count never goes down; staff learn to ignore it | Refresh on navigation or on a timer; read marker per user; link each item to `/admin/bookings/:id` |

## P3: minor, optional or clean-up

| ID | Module | Feature / item | Actual | Kind | Files | Recommended |
|---|---|---|---|---|---|---|
| G-14 | Portal | Quote reject or "ask for changes" (R-42) | Accept only | Documented gap (P12, P13) | `Controllers/PortalController.cs` | Reject with a reason; notify the owner |
| G-15 | Enquiry page | Venue address, photos, capacities (R-43) | Not in `public/info` | Documented gap | `Controllers/PublicController.cs` | Business-profile fields plus photos (needs file storage, G-21) |
| G-16 | Messages | SMS channel | Not built (roadmap line 227) | Documented "not built" | Messaging | Only if asked |
| G-17 | Calendar | Two-way calendar sync | Read-only `.ics` feed (roadmap line 368) | Documented "left out" | `Controllers/CalendarFeedController.cs` | Only if asked |
| G-18 | Privacy, portal | OTP-confirmed consent and acceptance | Name plus tick box (roadmap line 338; CLAUDE "Not done: OTP") | Documented "not built" | Privacy, Portal | After WhatsApp/SMS is live |
| G-19 | Pricing | Reminder to re-price old drafts when a season is added | Not built (roadmap line 460) | Documented "not built" | Pricing | Low value |
| G-20 | Operations | Staff clash across events; task priority; run-of-show progress | Not built (P09 §12) | Documented gap | Operations | Clash warning first |
| G-21 | Documents | File attachments on a booking (floor plans, signed scans, ID) | Only the logo and import accept files; layout is drawn from numbers (roadmap line 388: "would need file storage first") | Documented limitation | `Controllers/SettingsController.cs:99`, `ImportController.cs:49` | File storage decision (blob store), then an attachments card |
| G-22 | Users | Self-service profile (own name, e-mail, mobile used for staff WhatsApp) | Only "Change password"; other fields need `users.manage` | **Recommendation** | `shared/components/header/elements/my-account` | A "My details" dialog |
| G-23 | Users | Paging on the Users list | Loads all users | Documented (P10) | `usermodule/users` | Only matters at 100+ users |
| G-24 | Editors | Leave-page guard for unsaved changes (R-40) | None | Documented gap | Editors | `ModalService` close guard |
| G-25 | Bookings | A "completed / closed" state after the event | Statuses are Open, Tentative, Confirm, Lost; a past confirmed booking is simply past | **Recommendation** | `Events.EventStatusId` | Decide whether a post-event close-out (final bill, feedback) is wanted |
| G-26 | CRM | Companies as records | `Customer.Company` is free text; no company with several contacts | **Recommendation** | `Model/Customer.cs` | Only if corporate clients matter |
| G-27 | Quotes | Quote timeline (F5) | Versions and status only | Documented gap | Quotes | History list from the audit entries |
| G-28 | Documents | Document centre (F6); WhatsApp PDFs (F7) | Documents stay on their pages; PDFs by e-mail or portal | Documented gap | Documents | Low priority |
| ~~G-29~~ **CLOSED** | Help | Support contact | Help menu says "Contact your Venexa support contact" with **no contact given** | Placeholder text | `shared/components/header/header.component.html:46-49` | Put the real support e-mail or phone, or a setting **Closed 06 Dec 2026: the Help menu reads `environment.supportContact` and, while that is empty, says "Ask your administrator for help." **The real contact still has to be entered** in `environment.prod.ts`.** |
| ~~G-30~~ **CLOSED** | Code | `AuthenticateService` posts to `Login/{user}/{password}`, a route deleted for security | Unused; would 404 | Dead code | `shared/services/AuthenticateService.ts:12` | Delete **Closed 06 Dec 2026: `AuthenticateService` deleted.** |
| ~~G-31~~ **CLOSED** | Code | Unused components and directives | `EventCardDetailedComponent`, `FullComponent`, `HttpResponseService`, directives `OnlyAlphabets`, `OnlyNumbers`, `DisableKeyPress`, `ShowOptions`, `ClickOutside`: declared, never used in a template | Dead code | `shared/components/event-card-detailed`, `shared/components/layout/full`, `shared/directives/*` | Delete **Closed 06 Dec 2026: all the listed components, directives and `HttpResponseService` (and its `http.model.ts`) deleted; build and full e2e run clean.** |
| ~~G-32~~ **CLOSED** | Code | Confirmed Events detail dialog | `viewdails` is declared as a method that throws "Method not implemented" and is then overwritten by the loaded data; until the data arrives the dialog is handed a function | Code defect, harmless in use | `usermodule/confirmedevents/confirmedevents.component.ts:39-41` | Declare it as a field (as Today's Events does) **Closed 06 Dec 2026: `viewdails` is a real field (null until the details arrive), the dialog shows a loading state and is cleared on each open; `e2e-pw/confirmed-events.spec.ts` covers it.** |
| ~~G-33~~ **CLOSED** | Code | Notification service class named `YourServiceName` | Works; misleading name | Clean-up | `shared/services/notification.service.ts` | Rename **Closed 06 Dec 2026: renamed to `NotificationService`.** |
| ~~G-34~~ **CLOSED** | API | Endpoints no screen uses (all permission-guarded) | `GET Bookedeventstatus/{venueIds}/{date}`, `GET Calenderdates`, `GET Reportofallevents`, `GET Reports/{userId}/{roleid}`, `GET Reports/weekly`, `GET Eventdetailsforcalender/unscheduled`, `GET Events/unscheduled`, `GET EventHistory/by-user/{id}`, `GET/POST/DELETE EventChangeRequests` (by-user, `{id}`, create, delete), `EventNotifications` create, update and delete, `EventStatus` create, update and delete, `POST Events/{id}/delete`, `GET Venues/GetVenueStatus`, `GET Users/GetAllSalesExecutive` | Legacy or API-only | `Venexa_API/Controllers/*` | Remove after a check that no other client uses them; keep `Events/{id}/delete` only if a delete is wanted **Closed 06 Dec 2026 (D3): 17 unused routes and 3 controllers removed from the API; `Events/{id}/delete` kept by decision; only the staff web app calls the API (confirmed with the owner). Backend suite 639/639, full e2e 182/182; `RetiredEndpointsTests` keeps them gone. `notifications.manage` was retired with the routes that enforced it (stale grants are ignored).** |
| G-35 | Data | 118 Tentative bookings with no hold expiry; 2 bookings with junk venue ids; 6 past Confirmed bookings with no booking rows; 763 Lost with no reason | Same counts in the local database and its preview copy. All documented as historical (pre-feature) data | Data hygiene | `Events` | Review on the live data during the migration rehearsal (R-06) |
| G-36 | Data | 1 account with a plain-text password (R-31) | Converts on next sign-in | Data | `Users` | Force a reset on the live system |
| G-37 | Header | Help panel only on the new skin | `@if (skin.active())` | By design | `header.component.html:30` | None |
| G-38 | Frontend | Toast has only a success tone (R-56) | Errors use dialogs or inline text | Documented | `shared/services/toast.service.ts` | Low |
| G-39 | Insights | Period comparison and further breakdowns (P11 §7, §10) | Not built | Documented gap | Insights | Only if asked |
| G-40 | Portal | Customer account (several bookings), add-to-calendar (P12 §9) | One link per booking | Documented gap | Portal | Only if asked |
| ~~G-41~~ **CLOSED** | Bookings | Event detail dialog shows **Bump in** and **Bump out** labels | Always empty: the API keeps no bump times (model fields commented out; `CLAUDE.md` "The API keeps no bump-in/bump-out times"). Seen in Today's Events, Confirmed Events and Notifications dialogs, 05 Dec | Stale UI | `shared/components/event-detail/event-detail.component.html:12-13` | Remove the two labels, or add the columns (schema: approval) **Closed 06 Dec 2026: the Bump in/out rows now show only when the API sends a value (never today); the change-request comparison hides them the same way. The Daily Report's Excel export (its only export with these columns) adds BumpIn/BumpOut only when a row has a value; `e2e-pw/daily-report-export.spec.ts` covers it.** |

Production-readiness blockers R-01 to R-18 (environment, backups, monitoring, browsers, licence, bootstrap) are unchanged and are listed in `VENEXA_REMAINING_PRODUCTION_BLOCKERS.md`.
