# Venexa enquiries and CRM: implementation

*Phase 06 · 04 Dec 2026 · Tests: §5 · Screens: `prototype-review/phase06/` (before and after, light and dark, 1440 / 1024 / 768 / 390 / 360)*

## 1. Scope

| Route | Component | Phase 06 work |
|---|---|---|
| `/admin/daily-query` (New Enquiry) | `AddqueryComponent` | Recomposed |
| `/admin/follow-ups` | `FollowupsComponent` | Done in Phase 02 (representative screen); re-checked |
| `/admin/customers` | `CustomersComponent` | Done in Phase 02 (drawer); re-checked |
| `/admin/assistant` | `AssistantComponent` | Recomposed |
| `/admin/messages` | `MessagesComponent` | Recomposed |
| `/admin/notification` | `UsernotificationComponent` | Shared empty state, dialog title |
| (inside the booking edit dialog) | `EventFollowupsComponent` | Restyled |

**Only `.html` and `.scss` changed, plus one shared rule in `luxe/components.css`.** No TypeScript, service, API call, validation or permission check changed. The New Enquiry request body was captured before and after with the same answers and is identical apart from `createdDate`, which is the current time (§5).

## 2. What changed

### New Enquiry
- **Numbered steps** (1 Guest information, 2 Event details, 3 Additional information), each with one line of help. Step 2's help says how the form works: date first, then venue, then only the free slots.
- **Two columns at most** (`.ui-formgrid`, one column at ≤600px) in a form-width card (`--container-form`), instead of an auto-fit grid that left single fields stranded at 1440. Pairs now read together: executive | owner, guest | phone, date | last day, time | type, guests | budget, follow-up day | contact by.
- **Field order unchanged** (`a11y.spec` checks Date → Venue → Time by label order).
- "All venues" uses the shared **`.ui-switch`** (same `#totalVenue` checkbox, same bindings); the bespoke 60-line toggle CSS is gone.
- Required markers use **`.ui-req`** (`aria-hidden`); help text uses **`.ui-help`**.
- The returning-customer note is a tinted panel with **Use this name** aligned right.
- The action bar is **`.ui-form-actions`**. On phones it **sticks to the bottom** of the screen: the "Please add …" message sits above, Cancel and Save side by side under the thumb.
- Hooks kept: `.aq-card` (the component focuses the first invalid field inside it), `.aq-missing`, every field id.

### Messages
- Notices are **`.ui-note`** (messaging off: warning tone; log-only server: information tone) instead of white cards.
- The four counts are one **`dl.ui-stats`** strip with a colour swatch per state (the legend for the badges below); two by two on phones; the Failed figure turns red when above zero.
- The outbox has a card head ("Outbox") and a **`.ui-seg`** filter (All · Waiting · Sent · Failed · Not sent, `aria-pressed`). It used a second tab row, which put two tab lists on top of each other.
- Status is a **`.ui-badge`** (dot and word: Sent = confirmed, Failed = lost, Waiting = tentative, Not sent = neutral) instead of a plain tag.
- The template's kind is a kicker above the message; errors are in the error ink.
- Shared **`.ui-pager`** and **`.ui-actions-cell`**; a screen-reader name for the actions column.
- Template on/off and the master switch are **`.ui-switch`** (`role="switch"`), because they act at once or on Save. The same checkboxes and handlers are used.
- Settings are a **`.ui-form-section`** ("Sending") with a **`.ui-form-actions`** bar; the test send is a second section card.
- `{details}` chips use the mono font and the selected tint.

### Assistant
- On wide screens (≥1200px) **Needs attention** and **Find a booking** sit side by side (2 : 1); the selected booking spans the width below and fades in.
- Panel heads with a kicker ("By simple rules", "Any booking", "Booking 123").
- Each attention row shows the booking's status as a **`.ui-badge`**, and the reasons as tags (urgent ones in the error ink on the soft error fill).
- Errors, the "draft quote made" message and "check before sending" are **`.ui-note`** tones.
- A suggestion is an inset panel with a champagne edge, so it reads as a draft rather than saved data.
- Quote table: `.ui-num` columns, **Remove** as a danger-text action, "Before GST" total aligned right.
- History status is a **`.ui-badge`** (Accepted, Edited, other).
- Hooks kept: `#asFind`, `.as-choice`, `.as-summary`, button names.

### Notifications
- "Nothing new" uses **`<app-empty-state>`**; the dialog title is `h6` and sentence case, like every other dialog.

### Event follow-ups (inside the booking edit dialog)
- A quiet inset panel with a kicker title, rows divided by hairlines, an **Overdue** badge instead of "(overdue)", and a dashed rule above the add row.

### Shared
- **`td.ui-td-stack`** (`luxe/components.css`): on phones a table cell holding long text puts its label above the value instead of squeezing the text into a narrow column beside it. Used by the Messages outbox and templates; documented in `VENEXA_COMPONENT_STANDARDS.md` §5.

## 3. Left as it is

- `AssistantComponent.statusClass` and `MessagesComponent.tagClass` are no longer called by their templates. They are left in place because this phase changes no TypeScript.
- Notifications still shows every recent card at once (60+ in the review copy): paging it is a behaviour change, not a restyle.
- New Enquiry still leaves "How did they hear of us?" alone on its row at two columns; moving fields between sections is a product decision (open decision 9).

## 4. Risks checked

| Risk (plan) | Result |
|---|---|
| New Enquiry field order | Unchanged; `a11y.spec` order check |
| "(booked)" slots, phone lookup, "Use this name", owner picker, consent, Save lock, inline "what is missing" | Same markup and bindings; `flows`, `people`, `a11y` specs |
| Payload sent | Identical before and after (§5) |
| Follow-ups tabs and dialogs | Untouched this phase |
| Customers privacy actions | Untouched this phase; `privacy.spec` |
| Messages templates `{details}` chips | Same buttons and handler; checked in the dialog screenshot |
| Assistant feedback buttons | Same buttons; `flows.spec` "the assistant" |

## 5. Validation

| Check | How | Result |
|---|---|---|
| Full e2e suite | `run-e2e.ps1` on a **fresh** copy of the local database (API 5096, built app 4200) | **133 / 133 passed** (9.0 min), including `flows` (new enquiry, double click, the assistant), `people` (owner picker), `a11y` (0 findings light and dark, field order, inline "what is missing"), `automations`, `privacy`, `sharing`, `roles`, `pages` |
| Payload | `prototype-review/phase06/shots.cjs` fills New Enquiry with fixed answers and captures `POST /Events` (answered locally, nothing saved) before and after | Identical: the same 16 fields and values; only `createdDate`, the current time, differs |
| Screens | Same script: 6 routes × 1440 / 1024 / 768 / 390 / 360, plus dark at 1440 and 390; Messages templates, template dialog and settings; Assistant with a booking open; New Enquiry with nothing filled in; Customers drawer | 0 failed API calls, 0 script errors, **0 sideways overflow** at every width, before and after |
| Lint | ESLint on the five changed component folders, before and after | 38 and 38 (all pre-existing, in TypeScript this phase did not touch) |
| Production build | `ng build --configuration production` | Passes |

Environment: the review stack (app on 4300 with the temporary `preview` configuration → API on 5097 over `VenexaPreview`) for screens and payload; `run-e2e.ps1` for the suite. The owner's database was not touched. No screen-reader or physical-device test.
