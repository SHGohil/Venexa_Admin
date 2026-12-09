# Venexa remaining development roadmap

*Audit of 05 Dec 2026. A plan only: nothing here is started.*

IDs refer to:
- `VENEXA_MASTER_PRODUCT_GAP_REGISTER.md` (G-);
- `VENEXA_MASTER_REMEDIATION_REGISTER.md` (R-).

Effort figures are **estimates** for one developer who knows the codebase: S ≤ ½ day, M 1–3 days, L a week or more.

## Order of work

```
Phase A  Critical: prove the production paths ──► Phase H  Production readiness (environment, R-01..R-18)
   │                                                     ▲
   ├─► Phase B  Core missing features (G-06, G-07/08) ───┤
   ├─► Phase C  Frontend-only / static items (G-13, G-29) ┤
   ├─► Phase D  Backend clean-up (G-30..G-34) ────────────┤
   ├─► Phase E  Workflow completions (G-09, G-14, G-20) ──┤  (E needs A's gateway for G-09)
   ├─► Phase F  Reports and integrations (G-10, G-11) ────┤
   └─► Phase G  UX (G-22..G-24, G-38) ────────────────────┘
```

**Dependencies:**
- **A** comes first because it needs outside accounts, which take days to arrive. While they arrive, B, C, D and G can run in parallel.
- **H** (hosting, backups, monitoring) runs alongside and gates the pilot. It is mostly the owner's decisions; see `VENEXA_REMAINING_PRODUCTION_BLOCKERS.md`.

## Phase 1 (A): critical fixes, which prove what is built

| Task | Module | Requirement | Frontend | Backend | Database | API | Depends on | Pri | Acceptance criteria | Testing |
|---|---|---|---|---|---|---|---|---|---|---|
| A1 | Payments | Run Razorpay end to end (G-01) | None, or a small fix if the checkout differs | Fixes only if the sandbox shows a gap | None | None new | Razorpay test keys (owner) | P1 | A sandbox payment on the portal is recorded once, a receipt is numbered, the booking confirms at the advance, and a replayed webhook is ignored | Manual sandbox script; existing `PortalTests` stay green |
| A2 | Messages | Send WhatsApp live (G-02) | None | Template names, language code | None | None | Meta business account, approved templates (owner) | P1 | Each enabled template reaches a test phone; a failure shows on the outbox and retries | Manual; `MessageTests` |
| A3 | E-mail | Send real e-mail (G-03, R-14) | None | SMTP settings | None | None | Mail account with SPF/DKIM (owner) | P1 | Reset code, quote, invoice, receipt and agreement arrive with the PDF; nothing in spam | Manual checklist |
| A4 | Config | Production API address (G-04, R-02) | `environment.prod.ts` → same-origin `/api` | None | None | None | Hosting decision (R-01) | P1 | A production build calls `/api` on its own host | Production build; smoke test on staging |
| A5 | Database | Bring the local and live databases to migration 70 (G-05) | None | None | Migrations only (no new ones) | None | Rehearsal on a copy (R-06) | P2 | `__EFMigrationsHistory` shows all 70; data checks clean | Restore, migrate, run the data checks |

## Phase 2 (B): core missing features

| Task | Module | Requirement | Frontend | Backend | Database | API | Depends on | Pri | Acceptance criteria | Testing |
|---|---|---|---|---|---|---|---|---|---|---|
| B1 | Portal links | **DONE 06 Dec 2026** Show when a customer opened their link (G-06) | "Opened N times, last on …" on the Customer link card | None (exists) | None | Use `GET PortalLinks/{id}/log` | None | P2 | Opening a link as the customer updates the card on reload | e2e in `sharing.spec` |
| B2 | Finance | Payments and credit-notes lists for a period (G-08) | Two list pages with date filters and paging | List queries honouring Own scope | Indexes exist (`ReportDateIndexes`) | `GET Payments?from&to&page`, `GET CreditNotes?from&to&page` | Product sign-off | P2 | Totals match Accounts Export for the same days | API tests plus e2e |
| B3 | Finance | Paid and balance per invoice (G-07) | Columns on the invoice list and page | Allocation rules | New allocation table (**schema change: approval**) | Allocation endpoints | Accountant's rules; approval | P2 | Every payment is allocated; the sum of allocations equals the ledger | API tests on the ledger maths; finance reconciliation re-run |

## Phase 3 (C): frontend-only and static items

| Task | Module | Requirement | Frontend | Backend | Database | API | Depends on | Pri | Acceptance criteria | Testing |
|---|---|---|---|---|---|---|---|---|---|---|
| C1 | Help | Real support contact (G-29) | Replace the placeholder line with the contact, or a setting | Optional setting | None | None | The owner gives the contact | P3 | The help panel shows a working e-mail or phone | Page check |
| C2 | Notifications | Bell items open their booking; read marker (G-13) | Links on the bell items; unread dot | Read state per user | New table (**schema: approval**) | Mark-read endpoint | Approval for the read state; links need nothing | P2 | Clicking an item opens the booking; the count drops after reading | e2e |

## Phase 4 (D): backend and code clean-up

| Task | Module | Requirement | Frontend | Backend | Database | API | Depends on | Pri | Acceptance criteria | Testing |
|---|---|---|---|---|---|---|---|---|---|---|
| D1 | Code | **DONE 06 Dec 2026** Delete dead frontend code (G-30, G-31, G-33) | Remove `AuthenticateService`, `EventCardDetailedComponent`, `FullComponent`, `HttpResponseService`, five directives; rename `YourServiceName` | None | None | None | None | P3 | Build clean; no reference left | Production build plus full e2e |
| D2 | Code | **DONE 06 Dec 2026** Confirmed Events `viewdails` (G-32) | Declare it as a field | None | None | None | None | P3 | The dialog opens with a loading state, not a function | e2e `pages` plus a click |
| D3 | API | **DONE 06 Dec 2026** Retire unused endpoints (G-34, R-51, R-52) | None | Remove after confirming no other client uses them | None | Fewer routes; `EndpointSecurityTests` updated | Confirmation that no mobile or other client exists | P3 | Suite green; route count drops | `dotnet test` |

## Phase 5 (E): incomplete business workflows

| Task | Module | Requirement | Frontend | Backend | Database | API | Depends on | Pri | Acceptance criteria | Testing |
|---|---|---|---|---|---|---|---|---|---|---|
| E1 | Portal | Reject or ask for changes on a quote (G-14) | Two buttons with a reason | Status change and staff notification | None (status exists) | `POST portal/{token}/quote/reject` | None | P3 | A rejection shows on the staff quote and creates a notification | API plus e2e |
| E2 | Payments | Refund states and gateway refunds (G-09) | Refund status chips | Gateway refund call and webhook | Refund status column (**schema: approval**) | Refund endpoints | A1 | P2 | A gateway refund moves initiated → completed or failed | Sandbox |
| E3 | Operations | Staff clash warning across events (G-20) | Warning on the roster | Clash query | None | Read endpoint | None | P3 | A person rostered on two overlapping events is warned | API tests |
| E4 | Bookings | Decide on a post-event close-out (G-25) | Depends on the decision | Depends | Possibly a status (**approval**) | Depends | **Product decision** | P3 | — | — |

## Phase 6 (F): reports and integrations

| Task | Module | Requirement | Depends on | Pri | Acceptance criteria |
|---|---|---|---|---|---|
| F1 | Accounts export | Import one month into the customer's Tally (G-10) | The accountant | P2 | The import succeeds; account-name fixes recorded |
| F2 | Assistant | Run with a real Anthropic key (G-11) | Key; the owner switches it on | P3 | Each prompt kind answers; no customer name or phone is sent (check the stored facts) |
| F3 | Reports | Period comparison and breakdowns (G-39) | Product decision | P3 | — |

## Phase 7 (G): UX and usability

| Task | Requirement | Pri | Notes |
|---|---|---|---|
| G1 | "My details" self-service profile (G-22) | P3 | Recommendation; needs a self-edit endpoint limited to name, e-mail and mobile |
| G2 | Unsaved-changes guard (G-24) | P3 | `ModalService` close guard plus a route guard |
| G3 | Users list paging (G-23) | P3 | Only at 100+ users |
| G4 | Toast tones (G-38) | P3 | Error and info tones |
| G5 | Calendar phone layout shift (R-47) | P3 | Reserve the height |

## Phase 8 (H): testing and production readiness

| Task | Requirement | Depends on | Pri |
|---|---|---|---|
| H1 | Full `run-e2e.ps1` on a fresh database before merging (includes the speed spec). It verifies most of the 85 NOT VERIFIED actions. Also make `people.spec.ts:156` independent of a saved cancellation policy, as it failed on the reused preview copy | Owner's permission to create and drop `VenexaE2E` | P1 |
| H2 | Safari (iPhone) and Firefox check (R-13) | Download approval or a device | P1 |
| H3 | Screen-reader session (R-34) | A person at the screen | P2 |
| H4 | Frontend unit tests for logic-heavy services (G-12) | None | P2 |
| H5 | Admin CI pipeline (R-29) | A CI host | P2 |
| H6 | Environment, backups, monitoring, headers, licence, bootstrap (R-01 to R-18) | Owner decisions | P0/P1 |

## Estimated effort (estimate only)

| Phase | Developer effort | Waiting on others |
|---|---|---|
| A | 2–4 days (mostly verification and small fixes) | Keys and accounts: days to weeks |
| B | B1 ½ day; B2 2–3 days; B3 1–2 weeks (if approved) | Approval for B3 |
| C | ½ day for C1; 2–3 days for C2; ¼ day for G-41 (remove the Bump in/out labels) | Approval for the read state |
| D | 1 day | Confirmation for D3 |
| E | E1 1 day; E2 3–5 days; E3 1–2 days | A1; decisions |
| F | ½ day each, plus the accountant's time | Third parties |
| G | 2–4 days in total | None |
| H | Environment work per the Phase 16 roadmap; tests 2–3 days | Owner |

**Before the first customer:** Phase A, plus H1, H2 and H6.

**Developer effort before the pilot:** roughly 1 to 2 weeks (estimate), mostly verification. The calendar time depends on the outside accounts and the hosting decision.
