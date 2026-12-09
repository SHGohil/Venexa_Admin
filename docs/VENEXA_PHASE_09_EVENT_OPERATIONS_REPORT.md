# Venexa Phase 09: Event operations UI/UX report

*04 Dec 2026. The phase covered Day operations, the event operations page (run of show, tasks, roster, room layout), function sheets (list, editor, print toolbar) and the standard checklist (`/settings/checklist`). The phase changed no backend, API contract, schema, migration, authentication or permission. It changed no shared service and invented no endpoint or mock data.*

**How claims are marked**

| Label | Meaning |
|---|---|
| **Implemented** | Code changed and built |
| **Functionally verified** | A passing e2e test, or a scripted browser check against the API |
| **Code-reviewed** | Read and reasoned about, not exercised |
| **Not verified** | Not checked |
| **Blocked** | Could not be checked |

## 1. Screens inspected and transformed

| Screen | Route | Inspected | Transformed |
|---|---|---|---|
| Day operations | `/admin/operations` | Yes | Yes |
| Event operations: Run of show, Tasks, Roster, Layout | `/admin/operations/event/:id` | Yes | Yes |
| Function sheets list | `/admin/function-sheets` | Yes | Yes |
| Function sheet editor | `/admin/function-sheets/event/:id` | Yes | Yes |
| Function sheet print | `/admin/function-sheets/event/:id/print` | Yes | Toolbar only. **The printed sheet is unchanged** |
| Standard checklist | `/settings/checklist` | Yes | Yes |

"Today's Events" (`/admin/today-events`) sits in the Event operations menu, but it is the shared booking table that was redesigned in Phase 07. It was not changed here.

## 2. Design improvements

**Day operations (command centre)**
- Toolbar card: previous and next day, the date, a **Today** badge (or **Back to today**), and **Only my tasks** as a switch with a 44 px target.
- **Day at a glance** strip with five figures: events, guests expected, tasks to do, overdue (in red ink when above 0) and done. Every figure is counted from the `Operations/day` answer.
- Two columns at 1280 px and wider: events on the left, a sticky task list on the right. One column below that.
- Each event card has:
  - A header with guest, venue, type, guests and slot, an "N tasks open" badge (the API's `openTasks`) and **Open event**.
  - The run of show as a vertical timeline.
  - A side panel with the **Team** (name, then role and shift) and the **Layout**.
- **Now / Next (clock-based, today only):**
  - A line is **Now** when its start has passed and its end (or the next line's start) has not. **Next** is the first line still to start. Earlier lines are greyed.
  - A caption says the marks follow the clock, not reports from the floor. The API stores no progress for a line.
  - The clock refreshes every 30 seconds and the timer is cleared when the page closes.
- Tasks: an **Overdue** badge plus a red left edge (shape as well as colour), larger tick boxes (32 px), and done tasks greyed and struck through. Someone without `operations.tasks` is told they can see the tasks but not tick them.
- The failure state now has **Try again**.

**Event operations page**
- Header actions: **Day operations**, plus **Function sheet** for people with `functionsheets.view`.
- A booking strip: status badge, when, slot, guests, type and who booked it.
- Tabs show counts (run lines, open tasks, roster size) and an amber dot while that tab has unsaved changes.
- **Run of show and Roster editors:**
  - From 1100 px up, a table with column headings (Start, End, What happens, Who, Note).
  - Below 1100 px, labelled two-column cards, so every field has a visible label on a phone (the old screen relied on placeholders).
  - "Unsaved changes" appears beside the Save button until the list is saved.
- **Tasks:**
  - The header shows "N to do · N overdue · N done", with **Add the standard checklist** and **+ Add a task** on the right.
  - The task form has a title and visible labels.
  - Edit and Delete are named for the task they act on (screen-reader labels).
  - Delete now asks with a red danger button and **Keep it**, the same as the Phase 08 money dialogs.
- **Layout:**
  - The form has a heading and help text, and Seats and Guests booked are shown side by side.
  - A warning appears when the seats are fewer than the guests booked (for example "70 seats fewer than the guests booked").
  - The plan card has a key (tables or seats, stage, dance floor, buffet) and says it is not to scale.
  - **The SVG plan, its `shapes` getter and its classes are unchanged.**
- Read-only users see "You can see this plan but not change it."

**Function sheets list**
- Status badges: Issued green, Needs reissue red, Draft amber, Not started neutral.
- A stats strip of the four states.
- A segmented filter (All, Needs attention, Draft, Issued) with counts. It works over the loaded rows; the date window is still the server query.
- Rows that need attention have an amber left edge at tablet width and up.
- Each row ends in **Start ›** or **Open ›**.
- New failure state with **Try again** (it used to show "No confirmed bookings", which was wrong when the call had failed), and a "None in this group" state.

**Function sheet editor**
- A state panel: the sheet's badge, "version N issued", and **Unsaved changes** while the form is dirty.
- The booking facts are in a definition list.
- The "issue again" warning is a danger note listing the API's change reasons.
- The form is one card with five numbered sections (Set-up, Timings, Menu, Guest counts, Notes for each team).
  - Column headings sit above the line rows on wide screens.
  - Guest counts show **Total on this sheet** against **On the booking**, with a warning note when they differ.
- A form action bar at the bottom (Save draft / Issue) so a long sheet need not be scrolled back up. The header buttons stay.
- Issued versions are a list with a Print button for each version.
- The failure state has a way back to the list.

**Function sheet print (toolbar only)**
- The Phase 08 document bar:
  - A back arrow, the "Function sheet" kicker, the version or "Working copy", and a badge (Draft, Issued, Needs reissue, or the new **Earlier version** when `?version=n` is older than the latest).
  - **Back to the sheet** and **Print / Save as PDF**.
- Draft and out-of-date notices are `ui-note`s under the bar.
- A new note on an older version: "This is version n. Version m is the latest one issued."
- Everything is `no-print`, so the paper is unchanged.

**Standard checklist**
- The intro card counts the tasks and points to **Add the standard checklist** on the Tasks tab.
- Numbered rows with column headings.
- "N days before / on the day / N days after" is shown as a badge: before is blue, on the day green, after neutral.
- Move up and down buttons are named for their row.
- An **Unsaved changes** indicator, and a bottom action bar.
- **New failure state.** The old screen showed an empty list with a working **Save checklist** when the load failed, so a click could have saved an empty checklist over the real one. The page now shows an error with **Try again** and no Save.

## 3. Components and classes used

Design-system classes:
- `ui-card`, `ui-stats`, `ui-badge` (with `ui-confirmed`, `ui-tentative`, `ui-open`, `ui-lost` and `ui-neutral`)
- `ui-note` (with `ui-warn` and `ui-danger`)
- `ui-seg`, `ui-switch`, `ui-kicker`, `ui-help`, `ui-req`
- `ui-form-section`, `ui-form-actions`, `ui-formgrid`, `ui-field`
- `ui-tabs`, `ui-tab`, `ui-table`, `ui-td-stack`, `ui-actions-cell`, `ui-btn-icon`, `ui-sr-only`
- the document bar (`qp-actions` with `ui-docbar-*`)
- `ui-swal-danger`

Shared components: `<app-page-header>` and `<app-empty-state>` (using its projected button).

The sheet badges use `ui-badge` directly, not `<app-fin-status>`, because that map gives "Issued" the blue invoice tone. A function sheet's Issued means done (green), and changing the shared map would have changed the invoices. No new shared component and no change to `components.css` or `theme.css`.

## 4. Files changed

| File | Change |
|---|---|
| `usermodule/operations-day/operations-day.component.{html,scss,ts}` | Command-centre layout; `guests`, `lateCount`, `phase()` and the clock (`OnDestroy`) |
| `usermodule/operations-event/operations-event.component.{html,scss,ts}` | Booking strip, tab counts, line editors, task header and form, layout seats and key; `runDirty`, `staffDirty`, `layoutDirty`, `lateCount`, `seatGap`; danger delete |
| `usermodule/function-sheets/function-sheets.component.{html,scss,ts}` | Badges, stats, groups, failure state; `shown` and `count()`; `tagClass` returns badge classes |
| `usermodule/function-sheet-editor/function-sheet-editor.component.{html,scss,ts}` | State panel, numbered sections, totals, action bar; `stateClass` returns badge classes |
| `usermodule/function-sheet-print/function-sheet-print.component.{html,scss,ts}` | Document bar and notes; `olderVersion` getter |
| `usermodule/checklist-settings/checklist-settings.component.{html,scss,ts}` | Rows, badges, dirty indicator, failure state with `load()` |
| `e2e-pw/operations.spec.ts` | New, 4 tests |
| `ui-review/phase-09/{before,after}/*.jpg` | Screenshots |
| `VENEXA_UI_UX_PROGRESS.md` | Phase 09 entry |

## 5. Preserved functionality

**Implemented** and **functionally verified** unless marked otherwise:

- **Day view:**
  - Moving the day, picking a date, Today, and Only my tasks.
  - Ticking and unticking a task. The `.od-tasks li`, `.od-box` and `.od-done` hooks are kept for `flows.spec` "the floor team ticks a task".
- **Event page:**
  - Run of show: multi-day "Day" select (**code-reviewed**: the seeded events are single-day), add line, remove line, save.
  - Tasks: add, edit, tick, delete, Add the standard checklist.
  - Roster: user or typed name, save.
  - Layout: save.
  - All with the same service calls and bodies as before.
- **Function sheets:**
  - The date window, opening a row (click, and Enter or Space via `uiKeyClick`), Save draft, and Issue. Issue still saves first and still asks what changed after the first issue (**code-reviewed**: issue not clicked this phase, to keep the review data unchanged).
  - Print preview, printing an older version.
- **Checklist:** add, reorder, remove, save.
- **Permissions:**
  - `operations.manage`, `operations.tasks`, `functionsheets.manage` and `functionsheets.view` gate the same controls as before.
  - The new Function sheet link is shown only with `functionsheets.view`.

## 6. API observations (no changes made)

- The day view's run of show is already filtered to the day and sorted by time on the server (`OperationsController.RunsOf`), so the Now/Next marks can rely on the order.
- **Not in the API:**
  - task priority or "in progress";
  - run-of-show status, actual times or dependencies;
  - staff availability or clashes between events;
  - a function sheet "approved" state.

  None is shown or simulated.
- **Times:** the API stores times as plain `HH:mm`. The Now mark compares them with the **browser's** clock. For a device set to another time zone than the venue (IST), the marks would be off by the difference. Noted as a limitation, not fixed: there is no venue time zone in the API.
- `FunctionSheets` `modifiedDate` is set with `DateTime.UtcNow` and may arrive without a zone marker. It was **not** shown, to avoid a 5½-hour error.
- The function sheet's `changes` mixes booking changes with "The working copy was edited after this version was issued", so the warning headline says "Something changed", not "The booking changed".

## 7. Before / after screenshots

Saved in `ui-review/phase-09/before/` and `ui-review/phase-09/after/`. Views: `day`, `event-run`, `event-tasks`, `event-roster`, `event-layout`, `sheets`, `sheet-editor`, `sheet-print` and `checklist`.
- **Before:** 1440 and 390 px.
- **After:** 1440 and 390 px, plus dark at 1440 for the day view and the layout.

All were taken on the review stack against seeded data: event "Kapoor Anniversary Dinner" today, with a 7-line run of show, a roster of 4, Banquet rounds 18 × 10 and 5 tasks (1 done, 2 overdue).

## 8. Responsive results (**functionally verified**, scripted)

| Sweep | Views | Horizontal overflow | Failed API calls | Script or console errors |
|---|---|---|---|---|
| Light, 1440 / 1280 / 1024 / 768 / 390 / 360 × 9 views | 54 | 0 | 0 | 0 |
| Dark, 1440 / 390 × 9 views | 18 | 0 | 0 | 0 |

Screenshots were opened for each screen at 1440 and 390 px, the day view and event page at 768 and 1024 px, and dark mode. Three phone problems were found and fixed before the final sweep:
- the "Done" stat sat alone on a row;
- the "Who" select was squeezed on the event page;
- the guest-count rows on the editor were in the wrong order.

## 9. Accessibility

**Implemented** and **code-reviewed**; contrast **functionally verified** only through the a11y spec on the menu pages (see §10).
- Text on soft backgrounds uses `--lost-ink`. The old `.od-late-text` and `.oe-late-text` used raw `--lost`.
- Overdue is shown by a badge and an edge as well as colour. Now and Next are words, not only a dot.
- Every line-editor field keeps its `aria-label`, and on phones it also gets a visible label. The task form has visible labels.
- Row buttons name their row ("Remove line 3", "Delete Cake delivery received", "Move task 2 up").
- Tabs keep `role="tablist"` (the shared directive gives arrow keys and aria-selected). Only my tasks is a `role="switch"`.
- Status notes use `role="status"`; the issue-again warning uses `role="alert"`.
- **Fixed after the sweep:** the amber unsaved dot on the tabs had `aria-label` on a plain `span`, which is not reliably announced. It is now `aria-hidden` with visually hidden text.

## 10. Tests

| Check | Result |
|---|---|
| `e2e-pw/operations.spec.ts` (new) | Run on the review stack: **4 / 4 passed**. The tests are: <br>1. **Now mark** on today's run of show, by the clock. <br>2. **Event page:** unsaved changes then saved, with the API holding the line; a seats warning (5 × 10 for 120 guests); delete asks with the danger button and Keep it keeps the task. <br>3. **Sheet list:** groups and badge; the editor badge. <br>4. **Checklist:** the unsaved-changes indicator, without saving |
| `flows.spec` "the floor team ticks a task" | On the review stack it could not create its booking ("Venue already booked", data left by an earlier run) before the page opened. **Passed** on a fresh database in the full run |
| Full e2e suite on a fresh database (`run-e2e.ps1`) | **147 / 147 passed** (5.3 min), including `flows` "the floor team ticks a task" and the 4 new operations tests |
| Re-run after the accessibility fix in §9 (`-Filter "(operations\|flows\|pages\|a11y)"`, fresh database) | **105 / 105 passed** (3.3 min) |
| Production build | **Passed**, no warnings (`ng build --configuration production`). Built only to check compilation; not served |
| ESLint on the six changed folders and the new spec | **37 findings, all pre-existing rule types**: `prefer-inject` 25 (constructor injection), `prefer-standalone` 6 and `prefer-on-push` 6 (the project's Eager convention). No finding from new code |
| Unit tests | None exist for these components (`ng test` runs the theme scaffolding only) |

## 11. Remaining issues

- The Now/Next marks use the browser's clock (§6).
- Leaving the event page or the sheet editor with unsaved changes does not ask first; the page only says so (I18 from Phase 08, still open).
- On a phone the run-of-show editor is long: each line is a five-field card. A read-only timeline for people without `operations.manage` would suit them better than disabled inputs. Not done, as it changes what they see.
- Multi-day events: the Day select was not exercised with data. **Code-reviewed** only.
- Issuing a sheet and the Print button for versions were not clicked this phase.
- Carried over from earlier phases: F8 (global pop-up on own-scope 404s), F1–F7 (API gaps), the customer portal, Razorpay, the sticky document bar over the invoice total, and the 25-second server stalls.

## 12. Deferred improvements (need approval or API work)

- A venue time zone (API) so Now/Next is right on any device.
- Run-of-show progress (started or done by the floor team) and actual times (API).
- Task priority and "in progress" (API).
- Staff clash warnings across events on the same day (API).
- A read-only timeline view of the run of show for people without `operations.manage` (UI; changes what they see).
- An unsaved-changes guard when leaving the page (UI; I18).
- A drag-to-reorder run of show (UI; the server already sorts by time).

## 13. Scores (honest, out of 10)

| Area | Before | After | Note |
|---|---|---|---|
| Visual design | 5 | 8 | Luxe system throughout; the plan and printed sheet untouched |
| UI consistency | 5 | 8 | Same badges, notes, stats and doc bar as Phases 07–08 |
| UX quality | 5 | 7.5 | Unsaved indicators, seat warning, groups and danger delete; no leave guard yet |
| Information hierarchy | 5 | 8 | Day at a glance, event header, numbered sheet sections |
| Operational usability | 6 | 7.5 | Now/Next, sticky tasks and bigger ticks; the phone run editor is still long |
| Responsiveness | 6 | 8 | 72 views with no overflow; labelled fields on phones |
| Accessibility | 6 | 7.5 | Ink tokens, named buttons, non-colour cues; not audited with a screen reader |
| Functional reliability | 7 | 8 | Same calls; two failure states that hid errors are fixed; issue not re-run |

**Status:** COMPLETED, pending owner approval. Phase 10 is not started.
