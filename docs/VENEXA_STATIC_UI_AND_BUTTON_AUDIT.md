# Venexa static UI and button audit

*Audit of 05 Dec 2026, `Venexa_Admin` `7683bb0`. Audit only: no code was changed.*

## Method

1. **Every action in every template:** each `(click)`, `(ngSubmit)`, `(submit)`, `(change)` and `(keydown.enter)` binding in all 87 component templates, 453 actions in all.
2. **Traced into code:** each was traced into its component method and, recursively, every method that one calls. An action is recorded as calling the API only when the chain reaches an HTTP `subscribe`; the services were then matched to the API's routes (234 calls, 291 routes).
3. **Elements with no binding:** every `<button>` and `<a>` without a binding was checked by hand. Most are dropdown triggers handled by the shared `.ui-dd` directive, or buttons inside a clickable row.
4. **Local-state actions reviewed by hand:** all 165 actions that change only on-screen state were read one by one. This was to catch a "Save" that saves nothing, a "Delete" that only removes a row on screen, or a filter or page control that doesn't reach the data.
5. **Execution:**
   - The page sweep (`pages.spec`) opened all 41 menu pages at desktop and phone width: **82 / 82 passed**, with no failed API call, no script error and no sideways scroll.
   - The functional e2e specs (21 files, 84 tests) ran against the local stack: **83 passed, 1 failed** (§4).
   - Pages with no browser test of their actions were clicked by hand in Chrome (§5).

A button counts as **WORKING** only when its chain reaches the API (or a navigation, file or dialog) **and** an executed test or a hand check covered its page. Otherwise it is **NOT VERIFIED**, even when the code looks right.

## 1. Result in one line

**No static, mocked, frontend-only or broken action was found among the 453 actions:**
- no binding calls a method that doesn't exist or is empty;
- no Save stops at the screen;
- no Delete removes a row only on screen;
- no export produces a fake file.

The weaknesses sit outside the 453 bound actions: elements that look as if they should do something but have no action, and one stub that is harmless in use (§3). 85 actions are **NOT VERIFIED**: their code reaches the API, but nothing executed them in this audit (§5).

## 2. Counts

### By what the action does (code trace)

| What the action reaches | Count |
|---|---|
| Calls the API (directly or through the page's own methods) | 236 |
| On-screen control (tab, filter, sort, paging of loaded rows, list editing saved by a separate Save, show/hide) | 165 |
| Opens or closes a dialog | 25 |
| Hands the action to the page that holds the component (`@Output`) | 11 |
| File download, print or copy to clipboard | 10 |
| Opens another page | 6 |
| **Total** | **453** |

### By audit classification

| Classification | Meaning | Count |
|---|---|---|
| **WORKING** | Chain reaches the API or a real effect, **and** an executed spec or hand check drove that page or action | **368** |
| FRONTEND ONLY | Looks like it saves or changes data but stops at the screen | **0** |
| MOCKED | Uses fake data or a fake service | **0** |
| STATIC | Bound to nothing, an empty method or a missing one | **0** |
| PARTIAL | Does part of what its label says | **0** among bound actions (the partial elements in §3 carry no binding) |
| BROKEN | Fails when used | **0** |
| **NOT VERIFIED** | Code looks right, but no test or hand check executed it in this audit | **85** |
| **Total** | | **453** |

**What WORKING means here.** It is a page-level verdict: a passing spec drove the page's workflow, so its main actions ran. Not every individual control on such a page was clicked by a test. Hand checks were limited to actions that save nothing (tabs, filters, paging, dialogs opened and closed, check-only buttons); every Save, Delete, Approve or Send on a hand-checked page stays NOT VERIFIED.

## 3. Elements that look actionable but are not, and stubs

| Where | Element | What happens | Classification | File | Gap |
|---|---|---|---|---|---|
| Header bell | The four recent-change items | Plain text: no link to the booking, no read state; the list is loaded once when the header starts and is never refreshed (seen: "Nothing new" while the API held 72 items) | PARTIAL (no binding) | `shared/components/header/elements/notification/notification.component.html:4-28`, `.ts:23-45` | G-13 |
| Header help panel | "Contact your Venexa support contact" | Text with no contact | STATIC text | `shared/components/header/header.component.html:46-49` | G-29 |
| Booking detail dialog | "Bump in" / "Bump out" | Always empty; the API stores no such times | STATIC labels | `shared/components/event-detail/event-detail.component.html:12-13` | G-41 |
| Confirmed Events | `viewdails` | Declared as a "Method not implemented" stub, then overwritten with data; the dialog works in use (hand check) | Code defect, harmless | `usermodule/confirmedevents/confirmedevents.component.ts:39-41` | G-32 |
| Shared | `EventCardDetailedComponent` (1 action) | Used by no template | Dead code | `shared/components/event-card-detailed` | G-31 |

**Buttons without a binding that do work:**
- the header account, bell and help buttons: `.ui-dd` dropdown triggers;
- the button inside a clickable row in `dash-enquiries.component.html:45`;
- pagination buttons whose `(click)` sits after a `>` in the tag.

## 4. Test runs in this audit (05 Dec 2026, local API on `VenexaPreview`, simulated payment and AI providers)

| Run | Result |
|---|---|
| `pages.spec` (41 menu pages × desktop and phone) | **82 / 82 passed** |
| Functional specs: a11y, automations, bookings, branding, credit, customer, documents, finance, flows, import, insights, observability, operations, people, postpone, pricing, privacy, roles, settings, setup, sharing | **83 / 84 passed** |
| The failure: `people.spec.ts:156` "cancelling a booking" | Timed out waiting for **Start from 90 days…** on `/settings/cancellation`. The button shows only while no policy is saved, and the preview copy already holds one from an earlier run (`BusinessSettings.CancellationPolicy` = 90/10, 30/50, 0/100). **Test-data dependency, not a product fault**: the spec expects the fresh database that `run-e2e.ps1` builds. Cancel, refund and the cancellations report were therefore not exercised. |
| Not run | `perf.spec` (speed); the full `run-e2e.ps1` on a fresh database (the owner declined dropping `VenexaE2E` in Phase 17) |
| Backend | 626 / 626 (05 Dec) |

## 5. NOT VERIFIED actions (85), by page

| Page | Not verified / total | Why |
|---|---|---|
| Function sheet editor, print | 11 / 11 | Only `perf.spec` drives Save and Issue |
| Cancel booking, Cancellation policy, Cancellations report | 11 / 11 | The failed test stopped before them |
| Master data | 9 / 11 | Edit, Retire, Delete, Save not clicked (writes) |
| Messages | 11 / 16 | Retry, template edit and save, settings save, test send (writes) |
| Rate card | 6 / 6 | No spec opens it (import and setup specs reach the rate card through the API) |
| Accounting settings, Documents settings, Portal settings, Public enquiry settings, Assistant settings | 17 / 17 | Specs set these through the API, not the page |
| Rooms | 4 / 8 | Part toggles, Check only, Save |
| Change requests | 2 / 5 | Approve and Decline (writes) |
| Special dates | 3 / 3 | Selecting days and Save |
| Access log | 1 / 4 | "Try again" (error path) |
| Change password | 1 / 1 | Not submitted (would change the test account's password) |
| Account menu | 2 / 2 | Change password link; Log out (would end the session) |
| Today's / Confirmed events | 2 / 4 | New enquiry button; Load more |
| Settings home, tap-to-top, toast close, layout | 4 / 4 | Not exercised |
| Dead component | 1 / 1 | G-31 |

All 85 reach a real API call or a real effect in code. The earlier phases' reports record these pages as passing their own e2e runs. That is not evidence from this audit, so they stay NOT VERIFIED here. The full `run-e2e.ps1` on a fresh database (roadmap H1) would cover most of them.

## 6. Hard-coded values, dummy data and placeholders

| Item | Where | Verdict |
|---|---|---|
| Production API address `https://api.venexa.example/api` | `src/environments/environment.prod.ts:4` | Placeholder (G-04, R-02) |
| Preview API address `localhost:5097` | `src/environments/environment.preview.ts` | Expected for preview |
| Razorpay checkout script URL | `components/portal/portal.component.ts:253` | Expected (vendor URL) |
| Support contact | `header.component.html:46-49` | Placeholder (G-29) |
| Placeholder brand mark and favicon | `src/assets/brand/` | Known (R-55) |
| Dummy data, `Math.random` data, mock services, "coming soon" text | whole `src/app` | **None found** |

## Appendix: every action, by page

### accounting (7/7 working)

`src/app/components/apps/admin/usermodule/accounting/accounting.component.html`

| Line | Action | Label | Traced to | Classification | Evidence |
|---|---|---|---|---|---|
| 19 | `click: lastMonth()` | Last month | lastMonth@36[api*] | WORKING | hand: quick periods recounted; Tally XML, CSV and GST answers fetched from the same API |
| 20 | `click: thisMonth()` | This month | thisMonth@41[api*] | WORKING | hand: quick periods recounted; Tally XML, CSV and GST answers fetched from the same API |
| 21 | `click: thisYear()` | This financial year | thisYear@47[api*] | WORKING | hand: quick periods recounted; Tally XML, CSV and GST answers fetched from the same API |
| 60 | `click: download('tally')` | {{ downloading === 'tally' ? | download@85[api,file,message] | WORKING | hand: quick periods recounted; Tally XML, CSV and GST answers fetched from the same API |
| 61 | `click: download('csv')` | {{ downloading === 'csv' ? ' | download@85[api,file,message] | WORKING | hand: quick periods recounted; Tally XML, CSV and GST answers fetched from the same API |
| 79 | `click: downloadGst('register')` | {{ downloadingGst === 'regis | downloadGst@109[api,file,message] | WORKING | hand: quick periods recounted; Tally XML, CSV and GST answers fetched from the same API |
| 80 | `click: downloadGst('summary')` | {{ downloadingGst === 'summa | downloadGst@109[api,file,message] | WORKING | hand: quick periods recounted; Tally XML, CSV and GST answers fetched from the same API |

### accounting-settings (0/5 working)

`src/app/components/apps/admin/usermodule/accounting-settings/accounting-settings.component.html`

| Line | Action | Label | Traced to | Classification | Evidence |
|---|---|---|---|---|---|
| 8 | `click: load()` | Try again | load@43[api] | NOT VERIFIED | not exercised in this audit |
| 10 | `ngSubmit: save()` |  | save@61[api,message] | NOT VERIFIED | writes; not exercised in this audit |
| 92 | `click: copyFeed()` | Copy | copyFeed@102[file,message] | NOT VERIFIED | not exercised in this audit |
| 96 | `click: newFeed()` | {{ info?.calendarFeedOn ? 'M | newFeed@82[api,message] | NOT VERIFIED | not exercised in this audit |
| 97 | `click: feedOff()` | Switch off | feedOff@95[api,message] | NOT VERIFIED | not exercised in this audit |

### addquery (8/8 working)

`src/app/components/apps/admin/usermodule/addquery/addquery.component.html`

| Line | Action | Label | Traced to | Classification | Evidence |
|---|---|---|---|---|---|
| 22 | `change: onOwnerChange()` |  | onOwnerChange@306[local-state] | WORKING | spec: flows, a11y, people |
| 56 | `click: useKnownCustomer()` | Use this name | useKnownCustomer@133[local-state] | WORKING | spec: flows, a11y, people |
| 72 | `change: onDateChange($event.target.value)` |  | onDateChange@241[api*] | WORKING | spec: flows, a11y, people |
| 87 | `change: onSelect($event)` |  | onSelect@247[api*] | WORKING | spec: flows, a11y, people |
| 92 | `click: getValue($event.target.checked)` |  | getValue@139[api*] | WORKING | spec: flows, a11y, people |
| 102 | `change: onSelectTime($event)` |  | onSelectTime@263[local-state] | WORKING | spec: flows, a11y, people |
| 177 | `click: onclickcancel()` | Cancel | onclickcancel@276[api*] | WORKING | spec: flows, a11y, people |
| 180 | `click: post(form.value)` | {{ saving ? 'Saving…' : 'Sav | post@317[api,message] | WORKING | spec: flows, a11y, people |

### assistant (19/19 working)

`src/app/components/apps/admin/usermodule/assistant/assistant.component.html`

| Line | Action | Label | Traced to | Classification | Evidence |
|---|---|---|---|---|---|
| 40 | `click: choose(a)` | Ask the assistant | choose@91[local-state] | WORKING | spec: flows |
| 59 | `click: choose(c)` |  | choose@91[local-state] | WORKING | spec: flows |
| 74 | `click: selected = null` | Close | inline-assign | WORKING | spec: flows |
| 78 | `click: setTab('summary')` | Summary and next steps | setTab@101[api] | WORKING | spec: flows |
| 79 | `click: setTab('reply')` | Draft a reply | setTab@101[api] | WORKING | spec: flows |
| 80 | `click: setTab('quote')` | Draft a quote | setTab@101[api] | WORKING | spec: flows |
| 81 | `click: setTab('history')` | History | setTab@101[api] | WORKING | spec: flows |
| 90 | `click: askSummary()` | {{ busy ? 'Thinking…' : summ | askSummary@125[api*] | WORKING | spec: flows |
| 108 | `click: makeFollowUp(s)` | {{ s.made ? 'Added' : 'Add a | makeFollowUp@149[api,message] | WORKING | spec: flows |
| 114 | `click: finishSummary(true)` | Done | finishSummary@158[api*] | WORKING | spec: flows |
| 115 | `click: finishSummary(false)` | Dismiss | finishSummary@158[api*] | WORKING | spec: flows |
| 131 | `click: askReply()` | {{ busy ? 'Writing…' : reply | askReply@134[api*] | WORKING | spec: flows |
| 139 | `click: copyReply()` | Copy to clipboard | copyReply@165[file,message] | WORKING | spec: flows |
| 140 | `click: finishReply(true)` | I used it | finishReply@169[api*] | WORKING | spec: flows |
| 141 | `click: finishReply(false)` | Dismiss | finishReply@169[api*] | WORKING | spec: flows |
| 153 | `click: askQuote()` | {{ busy && !quote ? 'Thinkin | askQuote@140[api*] | WORKING | spec: flows |
| 173 | `click: removeLine(i)` | Remove | removeLine@175[local-state] | WORKING | spec: flows |
| 182 | `click: makeQuote()` | Make a draft quote | makeQuote@183[api,message] | WORKING | spec: flows |
| 184 | `click: dismissQuote()` | Dismiss | dismissQuote@205[api*] | WORKING | spec: flows |

### assistant-settings (0/2 working)

`src/app/components/apps/admin/usermodule/assistant-settings/assistant-settings.component.html`

| Line | Action | Label | Traced to | Classification | Evidence |
|---|---|---|---|---|---|
| 8 | `click: load()` | Try again | load@32[api] | NOT VERIFIED | not exercised in this audit |
| 10 | `ngSubmit: save()` |  | save@46[api,message] | NOT VERIFIED | writes; not exercised in this audit |

### audit (3/4 working)

`src/app/components/apps/admin/usermodule/audit/audit.component.html`

| Line | Action | Label | Traced to | Classification | Evidence |
|---|---|---|---|---|---|
| 9 | `click: setFilter(f.value)` | … | setFilter@40[api*] | WORKING | hand: filter tabs and Next (51–100 of 582) |
| 24 | `click: load(page)` | Try again | load@45[api] | NOT VERIFIED | not exercised in this audit |
| 50 | `click: load(page - 1)` | Previous | load@45[api] | WORKING | hand: filter tabs and Next (51–100 of 582) |
| 52 | `click: load(page + 1)` | Next | load@45[api] | WORKING | hand: filter tabs and Next (51–100 of 582) |

### auth/login (9/9 working)

`src/app/auth/login/login.component.html`

| Line | Action | Label | Traced to | Classification | Evidence |
|---|---|---|---|---|---|
| 29 | `ngSubmit: loginForm.valid && login()` |  | login@53[api,navigate,message] | WORKING | spec: flows |
| 52 | `click: showForgot()` | Forgot password? | showForgot@98[local-state] | WORKING | spec: flows |
| 57 | `click: showPassword()` |  | showPassword@92[local-state] | WORKING | spec: flows |
| 77 | `ngSubmit: requestCode()` |  | requestCode@111[api] | WORKING | spec: flows |
| 91 | `click: backToSignIn()` |  | backToSignIn@104[local-state] | WORKING | spec: flows |
| 99 | `ngSubmit: resetPassword()` |  | resetPassword@141[api] | WORKING | spec: flows |
| 119 | `click: showNew = !showNew` |  | inline-assign | WORKING | spec: flows |
| 139 | `click: backToSignIn()` |  | backToSignIn@104[local-state] | WORKING | spec: flows |
| 143 | `click: requestCode()` | Send a new code | requestCode@111[api] | WORKING | spec: flows |

### automation-settings (2/2 working)

`src/app/components/apps/admin/usermodule/automation-settings/automation-settings.component.html`

| Line | Action | Label | Traced to | Classification | Evidence |
|---|---|---|---|---|---|
| 8 | `click: load()` | Try again | load@41[api] | WORKING | spec: automations |
| 17 | `ngSubmit: save()` |  | save@55[api,message] | WORKING | spec: automations |

### booking-detail (4/4 working)

`src/app/components/apps/admin/usermodule/booking-detail/booking-detail.component.html`

| Line | Action | Label | Traced to | Classification | Evidence |
|---|---|---|---|---|---|
| 15 | `click: load()` | Try again | load@54[api] | WORKING | spec: bookings |
| 26 | `click: edit(editDialog)` | {{ rule?.needsApproval ? 'Re | edit@95[dialog] | WORKING | spec: bookings |
| 137 | `click: edit(editDialog)` | {{ rule?.needsApproval ? 'Re | edit@95[dialog] | WORKING | spec: bookings |
| 194 | `click: modal.dismiss('Cross click')` |  | inline:modal.dismiss('Cross click') | WORKING | spec: bookings |

### booking-table (2/2 working)

`src/app/components/apps/admin/usermodule/booking-table/booking-table.component.html`

| Line | Action | Label | Traced to | Classification | Evidence |
|---|---|---|---|---|---|
| 17 | `click: open.emit(e)` |  | inline:open.emit(e) | WORKING | spec: bookings, flows |
| 56 | `click: $event.stopPropagation()` | Details | inline:$event.stopPropagation() | WORKING | spec: bookings, flows |

### business-settings (4/4 working)

`src/app/components/apps/admin/usermodule/business-settings/business-settings.component.html`

| Line | Action | Label | Traced to | Classification | Evidence |
|---|---|---|---|---|---|
| 8 | `click: load()` | Try again | load@53[api] | WORKING | spec: branding |
| 10 | `ngSubmit: save()` |  | save@110[api,message] | WORKING | spec: branding |
| 36 | `change: onLogoChosen(logoInput)` |  | onLogoChosen@74[api,message] | WORKING | spec: branding |
| 38 | `click: removeLogo()` | Remove | removeLogo@99[api,message] | WORKING | spec: branding |

### calenderdates (18/18 working)

`src/app/components/apps/admin/usermodule/calenderdates/calenderdates.component.html`

| Line | Action | Label | Traced to | Classification | Evidence |
|---|---|---|---|---|---|
| 12 | `click: previous()` |  | previous@621[api*] | WORKING | spec: bookings, flows |
| 15 | `click: today()` | Today | today@627[api*] | WORKING | spec: bookings, flows |
| 16 | `click: next()` |  | next@622[api*] | WORKING | spec: bookings, flows |
| 24 | `click: setView('month')` | Month | setView@606[api*] | WORKING | spec: bookings, flows |
| 25 | `click: setView('week')` | Week | setView@606[api*] | WORKING | spec: bookings, flows |
| 26 | `click: setView('agenda')` | Agenda | setView@606[api*] | WORKING | spec: bookings, flows |
| 28 | `change: onchangeyear($event)` |  | onchangeyear@190[api*] | WORKING | spec: bookings, flows |
| 40 | `click: toggleSelection(i)` | … | toggleSelection@146[api*] | WORKING | spec: bookings, flows |
| 49 | `click: toggleVenue(v.venueId)` | … | toggleVenue@702[local-state] | WORKING | spec: bookings, flows |
| 52 | `click: showAllVenues()` | Show all halls | showAllVenues@709[local-state] | WORKING | spec: bookings, flows |
| 89 | `click: onclickdata(day, onecalendarData.month)` | 0 ? day.events.length + ' ev | onclickdata@435[api*] | WORKING | spec: bookings, flows |
| 122 | `click: loadWeek()` | Try again | loadWeek@665[api] | WORKING | spec: bookings, flows |
| 140 | `click: onclickdata(day, null)` | @for (e of eventsAt(day, ven | onclickdata@435[api*] | WORKING | spec: bookings, flows |
| 144 | `click: openBooking(e, content, $event)` |  | openBooking@800[dialog*,api*] | WORKING | spec: bookings, flows |
| 185 | `click: openBooking(e, content)` |  | openBooking@800[dialog*,api*] | WORKING | spec: bookings, flows |
| 220 | `click: closeDay()` | Close | closeDay@797[local-state] | WORKING | spec: bookings, flows |
| 252 | `click: onviewdeails(item,content)` |  | onviewdeails@405[dialog,api*] | WORKING | spec: bookings, flows |
| 284 | `click: modal.dismiss('Cross click')` |  | inline:modal.dismiss('Cross click') | WORKING | spec: bookings, flows |

### cancel-booking (0/5 working)

`src/app/components/apps/admin/usermodule/cancel-booking/cancel-booking.component.html`

| Line | Action | Label | Traced to | Classification | Evidence |
|---|---|---|---|---|---|
| 16 | `click: open(cancelDialog)` | Cancel booking… | open@57[api,dialog] | NOT VERIFIED | people.spec "cancelling a booking" stopped at its first step (policy already saved on the preview copy), so cancel, refund and report were not reached |
| 23 | `click: modal.dismiss('Cross click')` |  | inline:modal.dismiss('Cross click') | NOT VERIFIED | people.spec "cancelling a booking" stopped at its first step (policy already saved on the preview copy), so cancel, refund and report were not reached |
| 41 | `change: repreview()` |  | repreview@79[api] | NOT VERIFIED | people.spec "cancelling a booking" stopped at its first step (policy already saved on the preview copy), so cancel, refund and report were not reached |
| 80 | `click: modal.dismiss('cancel')` | Keep the booking | inline:modal.dismiss('cancel') | NOT VERIFIED | people.spec "cancelling a booking" stopped at its first step (policy already saved on the preview copy), so cancel, refund and report were not reached |
| 81 | `click: confirm()` | {{ saving ? 'Cancelling…' :  | confirm@91[api,dialog,message,emit] | NOT VERIFIED | people.spec "cancelling a booking" stopped at its first step (policy already saved on the preview copy), so cancel, refund and report were not reached |

### cancellation-settings (0/5 working)

`src/app/components/apps/admin/usermodule/cancellation-settings/cancellation-settings.component.html`

| Line | Action | Label | Traced to | Classification | Evidence |
|---|---|---|---|---|---|
| 8 | `click: load()` | Try again | load@35[api] | NOT VERIFIED | same test; the page loaded with the saved policy |
| 21 | `click: useSuggested()` | Start from 90 days: 10%, 30  | useSuggested@49[local-state] | NOT VERIFIED | same test; the page loaded with the saved policy |
| 37 | `click: remove(i)` | Remove | remove@57[local-state] | NOT VERIFIED | same test; the page loaded with the saved policy |
| 41 | `click: add()` | + Add a step | add@53[local-state] | NOT VERIFIED | same test; the page loaded with the saved policy |
| 62 | `click: save()` | … | save@77[api,message] | NOT VERIFIED | same test; the page loaded with the saved policy |

### cancellations (0/1 working)

`src/app/components/apps/admin/usermodule/cancellations/cancellations.component.html`

| Line | Action | Label | Traced to | Classification | Evidence |
|---|---|---|---|---|---|
| 13 | `click: load()` | Show | load@34[api] | NOT VERIFIED | same test |

### changerequest (3/5 working)

`src/app/components/apps/admin/usermodule/changerequest/changerequest.component.html`

| Line | Action | Label | Traced to | Classification | Evidence |
|---|---|---|---|---|---|
| 16 | `click: onviewdeails(item, content)` |  | onviewdeails@96[dialog,api*] | WORKING | hand: Review dialog opened and closed |
| 38 | `click: modal.dismiss('Cross click')` |  | inline:modal.dismiss('Cross click') | WORKING | hand: Review dialog opened and closed |
| 164 | `click: modal.dismiss('cancel')` | Close | inline:modal.dismiss('cancel') | WORKING | hand: Review dialog opened and closed |
| 166 | `click: post(2,changedetails)` | Decline request | post@136[api,dialog,message] | NOT VERIFIED | writes; not exercised in this audit |
| 167 | `click: post(1,changedetails)` | Approve request | post@136[api,dialog,message] | NOT VERIFIED | writes; not exercised in this audit |

### checklist-settings (6/6 working)

`src/app/components/apps/admin/usermodule/checklist-settings/checklist-settings.component.html`

| Line | Action | Label | Traced to | Classification | Evidence |
|---|---|---|---|---|---|
| 8 | `click: load()` | Try again | load@27[api] | WORKING | spec: operations |
| 27 | `click: move(i, -1)` | ↑ | move@45[local-state] | WORKING | spec: operations |
| 28 | `click: move(i, 1)` | ↓ | move@45[local-state] | WORKING | spec: operations |
| 29 | `click: remove(i)` | Remove | remove@43[local-state] | WORKING | spec: operations |
| 38 | `click: add()` | + Add a line | add@42[local-state] | WORKING | spec: operations |
| 41 | `click: save()` | {{ saving ? 'Saving…' : 'Sav | save@58[api,message] | WORKING | spec: operations |

### confirmedevents (1/2 working)

`src/app/components/apps/admin/usermodule/confirmedevents/confirmedevents.component.html`

| Line | Action | Label | Traced to | Classification | Evidence |
|---|---|---|---|---|---|
| 15 | `click: loadPage()` | {{ loadingMore ? 'Loading…'  | loadPage@44[api] | NOT VERIFIED | not exercised in this audit |
| 26 | `click: modal.dismiss('Cross click')` |  | inline:modal.dismiss('Cross click') | WORKING | hand: row dialog opened and closed |

### credit-notes (6/6 working)

`src/app/components/apps/admin/usermodule/credit-notes/credit-notes.component.html`

| Line | Action | Label | Traced to | Classification | Evidence |
|---|---|---|---|---|---|
| 4 | `click: open()` | Issue a credit note | open@69[dialog] | WORKING | spec: credit |
| 35 | `click: modal.dismiss('Cross click')` |  | inline:modal.dismiss('Cross click') | WORKING | spec: credit |
| 69 | `click: removeLine(i)` | Remove | removeLine@87[local-state] | WORKING | spec: credit |
| 75 | `click: addLine()` | + Add a line of your own | addLine@82[local-state] | WORKING | spec: credit |
| 98 | `click: modal.dismiss('cancel')` | Cancel | inline:modal.dismiss('cancel') | WORKING | spec: credit |
| 99 | `click: save()` | {{ saving ? 'Issuing…' : 'Is | save@111[api,dialog,message] | WORKING | spec: credit |

### customers (9/9 working)

`src/app/components/apps/admin/usermodule/customers/customers.component.html`

| Line | Action | Label | Traced to | Classification | Evidence |
|---|---|---|---|---|---|
| 4 | `click: openNew(dialog)` | + Add customer | openNew@168[dialog] | WORKING | spec: privacy, flows |
| 34 | `click: openCustomer(row, dialog)` |  | openCustomer@91[api,dialog] | WORKING | spec: privacy, flows |
| 51 | `click: load(page - 1)` | Previous | load@74[api] | WORKING | spec: privacy, flows |
| 52 | `click: load(page + 1)` | Next | load@74[api] | WORKING | spec: privacy, flows |
| 62 | `click: modal.dismiss('Cross click')` |  | inline:modal.dismiss('Cross click') | WORKING | spec: privacy, flows |
| 145 | `click: downloadData()` | Download their data | downloadData@123[api,file,message] | WORKING | spec: privacy, flows |
| 147 | `click: anonymise()` | Remove their details… | anonymise@134[api,dialog,message] | WORKING | spec: privacy, flows |
| 151 | `click: modal.dismiss('cancel')` | {{ perm.has('customers.manag | inline:modal.dismiss('cancel') | WORKING | spec: privacy, flows |
| 153 | `click: save()` | … | save@176[api,dialog,message] | WORKING | spec: privacy, flows |

### dailyreport (15/15 working)

`src/app/components/apps/admin/usermodule/dailyreport/dailyreport.component.html`

| Line | Action | Label | Traced to | Classification | Evidence |
|---|---|---|---|---|---|
| 4 | `click: exportToExcel()` | Export to Excel | exportToExcel@436[api,file] | WORKING | spec: bookings, flows, sharing |
| 16 | `change: onchangeyear($event)` | @for (y of years; track y) { | onchangeyear@148[api*] | WORKING | spec: bookings, flows, sharing |
| 39 | `click: getanalytics(year)` | Try again | getanalytics@158[api] | WORKING | spec: bookings, flows, sharing |
| 50 | `click: setActiveTab('all')` | Enquiries | setActiveTab@67[api*] | WORKING | spec: bookings, flows, sharing |
| 51 | `click: setActiveTab('tentative')` | On hold | setActiveTab@67[api*] | WORKING | spec: bookings, flows, sharing |
| 52 | `click: setActiveTab('confirmed')` | Confirmed | setActiveTab@67[api*] | WORKING | spec: bookings, flows, sharing |
| 53 | `click: setActiveTab('lost')` | Lost | setActiveTab@67[api*] | WORKING | spec: bookings, flows, sharing |
| 54 | `click: setActiveTab('history')` | History | setActiveTab@67[api*] | WORKING | spec: bookings, flows, sharing |
| 71 | `change: onNameChange($event.target.value)` |  | onNameChange@321[local-state] | WORKING | spec: bookings, flows, sharing |
| 97 | `click: filterData()` | Search dates | filterData@348[api] | WORKING | spec: bookings, flows, sharing |
| 99 | `click: clearFilter()` | Clear all | clearFilter@391[api*] | WORKING | spec: bookings, flows, sharing |
| 117 | `click: setActiveTab(activeTab)` | Try again | setActiveTab@67[api*] | WORKING | spec: bookings, flows, sharing |
| 121 | `click: resetNarrowing()` | Show every booking in this t | resetNarrowing@560[local-state] | WORKING | spec: bookings, flows, sharing |
| 135 | `click: limit = limit + 50` | Show 50 more | inline-assign | WORKING | spec: bookings, flows, sharing |
| 145 | `click: modal.dismiss('Cross click')` |  | inline:modal.dismiss('Cross click') | WORKING | spec: bookings, flows, sharing |

### dashboard (3/3 working)

`src/app/components/apps/admin/dashboard/dashboard.component.html`

| Line | Action | Label | Traced to | Classification | Evidence |
|---|---|---|---|---|---|
| 60 | `click: choose(p.key)` |  | choose@99[local-state] | WORKING | spec: observability, setup |
| 67 | `ngSubmit: applyCustom()` |  | applyCustom@109[local-state] | WORKING | spec: observability, setup |
| 124 | `click: modal.dismiss('Cross click')` |  | inline:modal.dismiss('Cross click') | WORKING | spec: observability, setup |

### dashboard/sections (8/8 working)

`src/app/components/apps/admin/dashboard/sections/dash-revenue.component.html`

| Line | Action | Label | Traced to | Classification | Evidence |
|---|---|---|---|---|---|
| 10 | `click: setRange(r)` | …M | setRange@62[local-state] | WORKING | spec: observability, setup |
| 13 | `click: retry.emit(k.key)` | Try again | inline:retry.emit(k.key) | WORKING | spec: observability, setup |
| 14 | `click: retry.emit()` | Try again | inline:retry.emit() | WORKING | spec: observability, setup |
| 19 | `click: retry.emit()` | Try again | inline:retry.emit() | WORKING | spec: observability, setup |
| 20 | `click: retry.emit()` | Try again | inline:retry.emit() | WORKING | spec: observability, setup |
| 23 | `click: retry.emit()` | Try again | inline:retry.emit() | WORKING | spec: observability, setup |
| 33 | `click: open.emit(e)` | … | inline:open.emit(e) | WORKING | spec: observability, setup |
| 41 | `click: open.emit(e)` |  | inline:open.emit(e) | WORKING | spec: observability, setup |

### data-import (5/5 working)

`src/app/components/apps/admin/usermodule/data-import/data-import.component.html`

| Line | Action | Label | Traced to | Classification | Evidence |
|---|---|---|---|---|---|
| 14 | `click: choose(k.kind)` | … | choose@39[local-state] | WORKING | spec: import |
| 27 | `click: downloadTemplate()` | Download the template | downloadTemplate@60[api,file] | WORKING | spec: import |
| 63 | `change: onFile(fileInput)` |  | onFile@48[local-state] | WORKING | spec: import |
| 66 | `click: run(false)` | {{ busy ? 'Checking…' : 'Che | run@65[api,message] | WORKING | spec: import |
| 85 | `click: run(true)` | {{ busy ? 'Importing…' : 'Im | run@65[api,message] | WORKING | spec: import |

### document-actions (5/5 working)

`src/app/components/apps/admin/usermodule/document-actions/document-actions.component.html`

| Line | Action | Label | Traced to | Classification | Evidence |
|---|---|---|---|---|---|
| 2 | `click: download()` | {{ downloading ? 'Preparing… | download@43[api,file,message] | WORKING | spec: documents, credit |
| 4 | `click: openEmail()` | Email to customer | openEmail@56[api,dialog] | WORKING | spec: documents, credit |
| 11 | `click: modal.dismiss('Cross click')` |  | inline:modal.dismiss('Cross click') | WORKING | spec: documents, credit |
| 57 | `click: modal.dismiss('close')` | … | inline:modal.dismiss('close') | WORKING | spec: documents, credit |
| 58 | `click: send()` | {{ sending ? 'Sending…' : 'S | send@78[api,message] | WORKING | spec: documents, credit |

### documents-settings (0/3 working)

`src/app/components/apps/admin/usermodule/documents-settings/documents-settings.component.html`

| Line | Action | Label | Traced to | Classification | Evidence |
|---|---|---|---|---|---|
| 8 | `click: load()` | Try again | load@35[api] | NOT VERIFIED | not exercised in this audit |
| 10 | `ngSubmit: save()` |  | save@60[api,message] | NOT VERIFIED | writes; not exercised in this audit |
| 54 | `click: useSample()` | Go back to the built-in samp | useSample@52[local-state] | NOT VERIFIED | not exercised in this audit |

### editevent (4/4 working)

`src/app/components/apps/admin/usermodule/editevent/editevent.component.html`

| Line | Action | Label | Traced to | Classification | Evidence |
|---|---|---|---|---|---|
| 11 | `ngSubmit: save()` |  | save@207[api,message,emit] | WORKING | spec: flows, sharing |
| 23 | `click: changeOwner()` | {{ changingOwner ? 'Changing | changeOwner@265[api,message,emit] | WORKING | spec: flows, sharing |
| 179 | `click: cancelled.emit()` | Cancel | inline:cancelled.emit() | WORKING | spec: flows, sharing |
| 180 | `click: save()` | {{ saving ? (needsApproval ? | save@207[api,message,emit] | WORKING | spec: flows, sharing |

### event-documents (8/8 working)

`src/app/components/apps/admin/usermodule/event-documents/event-documents.component.html`

| Line | Action | Label | Traced to | Classification | Evidence |
|---|---|---|---|---|---|
| 5 | `click: create()` | Write the agreement | create@58[api,message] | WORKING | spec: documents |
| 33 | `click: edit(a)` | Edit | edit@66[api,dialog] | WORKING | spec: documents |
| 34 | `click: send(a)` | Send to customer | send@83[api,message] | WORKING | spec: documents |
| 36 | `click: recordSigned(a)` | Paper copy signed | recordSigned@101[api,message] | WORKING | spec: documents |
| 38 | `click: voidIt(a)` | Void | voidIt@93[api,message] | WORKING | spec: documents |
| 70 | `click: modal.dismiss('Cross click')` |  | inline:modal.dismiss('Cross click') | WORKING | spec: documents |
| 85 | `click: modal.dismiss('cancel')` | Cancel | inline:modal.dismiss('cancel') | WORKING | spec: documents |
| 86 | `click: save()` | … | save@74[api,dialog,message] | WORKING | spec: documents |

### event-followups (2/2 working)

`src/app/components/apps/admin/usermodule/event-followups/event-followups.component.html`

| Line | Action | Label | Traced to | Classification | Evidence |
|---|---|---|---|---|---|
| 19 | `click: markDone(row)` | Done | markDone@93[api,message] | WORKING | spec: automations, flows |
| 27 | `ngSubmit: add()` |  | add@74[api,message] | WORKING | spec: automations, flows |

### followups (15/15 working)

`src/app/components/apps/admin/usermodule/followups/followups.component.html`

| Line | Action | Label | Traced to | Classification | Evidence |
|---|---|---|---|---|---|
| 6 | `click: setView('today')` | Today  | setView@75[api*] | WORKING | spec: automations |
| 9 | `click: setView('overdue')` | Overdue  | setView@75[api*] | WORKING | spec: automations |
| 12 | `click: setView('upcoming')` | Upcoming  | setView@75[api*] | WORKING | spec: automations |
| 15 | `click: setView('done')` | Done | setView@75[api*] | WORKING | spec: automations |
| 66 | `click: openDone(row, doneDialog)` | Done | openDone@98[dialog] | WORKING | spec: automations |
| 67 | `click: openReschedule(row, rescheduleDialog)` | Reschedule | openReschedule@104[dialog] | WORKING | spec: automations |
| 68 | `click: remove(row)` | Delete | remove@147[api,message] | WORKING | spec: automations |
| 83 | `click: load(page - 1)` | Previous | load@80[api] | WORKING | spec: automations |
| 84 | `click: load(page + 1)` | Next | load@80[api] | WORKING | spec: automations |
| 94 | `click: modal.dismiss('Cross click')` |  | inline:modal.dismiss('Cross click') | WORKING | spec: automations |
| 129 | `click: modal.dismiss('cancel')` | Cancel | inline:modal.dismiss('cancel') | WORKING | spec: automations |
| 130 | `click: saveDone()` | … | saveDone@110[api,message,dialog*] | WORKING | spec: automations |
| 137 | `click: modal.dismiss('Cross click')` |  | inline:modal.dismiss('Cross click') | WORKING | spec: automations |
| 158 | `click: modal.dismiss('cancel')` | Cancel | inline:modal.dismiss('cancel') | WORKING | spec: automations |
| 159 | `click: saveReschedule()` | … | saveReschedule@133[api,dialog*] | WORKING | spec: automations |

### function-sheet-editor (0/10 working)

`src/app/components/apps/admin/usermodule/function-sheet-editor/function-sheet-editor.component.html`

| Line | Action | Label | Traced to | Classification | Evidence |
|---|---|---|---|---|---|
| 13 | `click: save()` | Save draft | save@115[api,message] | NOT VERIFIED | only perf.spec drives Save and Issue; perf was not run |
| 14 | `click: issue()` | {{ detail.issuedVersion ? 'I | issue@134[api,message] | NOT VERIFIED | only perf.spec drives Save and Issue; perf was not run |
| 67 | `click: add(timings, timingRow())` | + Add timing | add@94[local-state] timingRow@90[local-state] | NOT VERIFIED | only perf.spec drives Save and Issue; perf was not run |
| 73 | `click: remove(timings, i)` | Remove | remove@99[local-state] | NOT VERIFIED | only perf.spec drives Save and Issue; perf was not run |
| 79 | `click: add(menu, menuRow())` | + Add dish | add@94[local-state] menuRow@91[local-state] | NOT VERIFIED | only perf.spec drives Save and Issue; perf was not run |
| 88 | `click: remove(menu, i)` | Remove | remove@99[local-state] | NOT VERIFIED | only perf.spec drives Save and Issue; perf was not run |
| 94 | `click: add(counts, countRow())` | + Add row | add@94[local-state] countRow@92[local-state] | NOT VERIFIED | only perf.spec drives Save and Issue; perf was not run |
| 101 | `click: remove(counts, i)` | Remove | remove@99[local-state] | NOT VERIFIED | only perf.spec drives Save and Issue; perf was not run |
| 128 | `click: save()` | Save draft | save@115[api,message] | NOT VERIFIED | only perf.spec drives Save and Issue; perf was not run |
| 129 | `click: issue()` | {{ detail.issuedVersion ? 'I | issue@134[api,message] | NOT VERIFIED | only perf.spec drives Save and Issue; perf was not run |

### function-sheet-print (0/1 working)

`src/app/components/apps/admin/usermodule/function-sheet-print/function-sheet-print.component.html`

| Line | Action | Label | Traced to | Classification | Evidence |
|---|---|---|---|---|---|
| 16 | `click: print()` | Print / Save as PDF | print@84[file] | NOT VERIFIED | only perf.spec opens it; perf was not run |

### function-sheets (6/6 working)

`src/app/components/apps/admin/usermodule/function-sheets/function-sheets.component.html`

| Line | Action | Label | Traced to | Classification | Evidence |
|---|---|---|---|---|---|
| 7 | `change: load()` |  | load@39[api] | WORKING | spec: operations |
| 8 | `change: load()` |  | load@39[api] | WORKING | spec: operations |
| 13 | `click: show = f.key` | … | inline-assign | WORKING | spec: operations |
| 36 | `click: load()` | Try again | load@39[api] | WORKING | spec: operations |
| 46 | `click: show = 'all'` | Show all | inline-assign | WORKING | spec: operations |
| 52 | `click: open(row)` |  | open@65[navigate] | WORKING | spec: operations |

### hold-info (1/1 working)

`src/app/components/apps/admin/usermodule/hold-info/hold-info.component.html`

| Line | Action | Label | Traced to | Classification | Evidence |
|---|---|---|---|---|---|
| 14 | `click: extend()` | {{ extending ? 'Extending…'  | extend@74[api,message] | WORKING | spec: bookings |

### insights (18/18 working)

`src/app/components/apps/admin/usermodule/insights/insights.component.html`

| Line | Action | Label | Traced to | Classification | Evidence |
|---|---|---|---|---|---|
| 4 | `click: print()` | Print | print@269[file] | WORKING | spec: insights |
| 5 | `click: exportExcel()` | Export to Excel | exportExcel@273[api,file] | WORKING | spec: insights |
| 14 | `click: range(p.id)` | … | range@106[api*] | WORKING | spec: insights |
| 19 | `change: load()` |  | load@76[api] | WORKING | spec: insights |
| 20 | `change: load()` |  | load@76[api] | WORKING | spec: insights |
| 23 | `change: load()` |  | load@76[api] | WORKING | spec: insights |
| 30 | `change: load()` |  | load@76[api] | WORKING | spec: insights |
| 35 | `click: reset()` | Reset | reset@120[api*] | WORKING | spec: insights |
| 96 | `click: moneyView = 'chart'` | Chart | inline-assign | WORKING | spec: insights |
| 97 | `click: moneyView = 'table'` | Table | inline-assign | WORKING | spec: insights |
| 196 | `click: selectTab(t.id)` | … | selectTab@164[local-state] | WORKING | spec: insights |
| 207 | `click: sortBy('name')` | {{ tab === 'sources' ? 'Sour | sortBy@154[local-state] | WORKING | spec: insights |
| 208 | `click: sortBy('enquiries')` | Enquiries | sortBy@154[local-state] | WORKING | spec: insights |
| 209 | `click: sortBy('confirmed')` | Confirmed | sortBy@154[local-state] | WORKING | spec: insights |
| 210 | `click: sortBy('lost')` | Lost | sortBy@154[local-state] | WORKING | spec: insights |
| 211 | `click: sortBy('conversionPercent')` | Conversion | sortBy@154[local-state] | WORKING | spec: insights |
| 212 | `click: sortBy('revenue')` | Value of confirmed | sortBy@154[local-state] | WORKING | spec: insights |
| 213 | `click: sortBy('averageValue')` | Per booking | sortBy@154[local-state] | WORKING | spec: insights |

### invoice-view (2/2 working)

`src/app/components/apps/admin/usermodule/invoice-view/invoice-view.component.html`

| Line | Action | Label | Traced to | Classification | Evidence |
|---|---|---|---|---|---|
| 17 | `click: print()` | Print / Save as PDF | print@61[file] | WORKING | spec: finance, credit |
| 19 | `click: cancel()` | Cancel invoice | cancel@70[api,message] | WORKING | spec: finance, credit |

### invoices (4/4 working)

`src/app/components/apps/admin/usermodule/invoices/invoices.component.html`

| Line | Action | Label | Traced to | Classification | Evidence |
|---|---|---|---|---|---|
| 7 | `click: setStatus(tab.value)` | … | setStatus@48[api*] | WORKING | spec: finance, credit |
| 35 | `click: open(row)` |  | open@62[navigate] | WORKING | spec: finance, credit |
| 54 | `click: load(page - 1)` | Previous | load@53[api] | WORKING | spec: finance, credit |
| 55 | `click: load(page + 1)` | Next | load@53[api] | WORKING | spec: finance, credit |

### master-data (2/11 working)

`src/app/components/apps/admin/usermodule/master-data/master-data.component.html`

| Line | Action | Label | Traced to | Classification | Evidence |
|---|---|---|---|---|---|
| 8 | `click: select(list)` | … | select@48[api*] | WORKING | hand: tabs; Add dialog (a11y spec) |
| 22 | `click: openNew(dialog)` | + Add … | openNew@93[dialog] | WORKING | hand: tabs; Add dialog (a11y spec) |
| 30 | `click: load()` | Try again | load@55[api] | NOT VERIFIED | not exercised in this audit |
| 34 | `click: search = ''` | Clear the search | inline-assign | NOT VERIFIED | not exercised in this audit |
| 50 | `click: openEdit(row, dialog)` | Edit | openEdit@99[dialog] | NOT VERIFIED | not exercised in this audit |
| 51 | `click: toggle(row)` | {{ row.isActive === false ?  | toggle@135[api,message] | NOT VERIFIED | writes; not exercised in this audit |
| 52 | `click: remove(row)` | Delete | remove@143[api,message] | NOT VERIFIED | writes; not exercised in this audit |
| 69 | `click: modal.dismiss('Cross click')` |  | inline:modal.dismiss('Cross click') | NOT VERIFIED | not exercised in this audit |
| 72 | `ngSubmit: save()` |  | save@108[api,dialog,message] | NOT VERIFIED | writes; not exercised in this audit |
| 91 | `click: modal.dismiss('cancel')` | Cancel | inline:modal.dismiss('cancel') | NOT VERIFIED | not exercised in this audit |
| 92 | `click: save()` | … | save@108[api,dialog,message] | NOT VERIFIED | writes; not exercised in this audit |

### messages (5/16 working)

`src/app/components/apps/admin/usermodule/messages/messages.component.html`

| Line | Action | Label | Traced to | Classification | Evidence |
|---|---|---|---|---|---|
| 7 | `click: setTab('settings')` | Open settings | setTab@84[local-state] | WORKING | hand: tabs and status filter |
| 26 | `click: setTab('outbox')` | Sent and waiting | setTab@84[local-state] | WORKING | hand: tabs and status filter |
| 27 | `click: setTab('templates')` | What we say | setTab@84[local-state] | WORKING | hand: tabs and status filter |
| 28 | `click: setTab('settings')` | Settings | setTab@84[local-state] | WORKING | hand: tabs and status filter |
| 37 | `click: setStatus(s.value)` | … | setStatus@88[api*] | WORKING | hand: tabs and status filter |
| 69 | `click: retry(row)` | Retry | retry@115[api,message] | NOT VERIFIED | writes; not exercised in this audit |
| 82 | `click: loadOutbox(page - 1)` | Previous | loadOutbox@93[api] | NOT VERIFIED | not exercised in this audit |
| 83 | `click: loadOutbox(page + 1)` | Next | loadOutbox@93[api] | NOT VERIFIED | not exercised in this audit |
| 103 | `change: toggleTemplate(t)` |  | toggleTemplate@152[api] | NOT VERIFIED | writes; not exercised in this audit |
| 106 | `click: openTemplate(t, templateDialog)` | Edit | openTemplate@123[dialog] | NOT VERIFIED | not exercised in this audit |
| 151 | `click: saveSettings()` | {{ saving ? 'Saving…' : 'Sav | saveSettings@161[api,message] | NOT VERIFIED | writes; not exercised in this audit |
| 164 | `click: sendTest()` | Send test | sendTest@177[api,message] | NOT VERIFIED | writes; not exercised in this audit |
| 174 | `click: modal.dismiss('Cross click')` |  | inline:modal.dismiss('Cross click') | NOT VERIFIED | not exercised in this audit |
| 184 | `click: insert(p)` | … | insert@129[local-state] | NOT VERIFIED | not exercised in this audit |
| 200 | `click: modal.dismiss('cancel')` | Cancel | inline:modal.dismiss('cancel') | NOT VERIFIED | not exercised in this audit |
| 201 | `click: saveTemplate()` | … | saveTemplate@134[api,dialog,message] | NOT VERIFIED | writes; not exercised in this audit |

### move-booking (11/11 working)

`src/app/components/apps/admin/usermodule/move-booking/move-booking.component.html`

| Line | Action | Label | Traced to | Classification | Evidence |
|---|---|---|---|---|---|
| 2 | `click: open(moveDialog)` | Move to another date… | open@65[api,dialog] | WORKING | spec: postpone |
| 8 | `click: modal.dismiss('Cross click')` |  | inline:modal.dismiss('Cross click') | WORKING | spec: postpone |
| 14 | `change: check()` |  | check@104[local-state] | WORKING | spec: postpone |
| 18 | `change: check()` |  | check@104[local-state] | WORKING | spec: postpone |
| 24 | `change: check()` |  | check@104[local-state] | WORKING | spec: postpone |
| 31 | `change: check()` |  | check@104[local-state] | WORKING | spec: postpone |
| 35 | `change: check()` |  | check@104[local-state] | WORKING | spec: postpone |
| 92 | `change: check()` |  | check@104[local-state] | WORKING | spec: postpone |
| 114 | `change: check()` |  | check@104[local-state] | WORKING | spec: postpone |
| 143 | `click: modal.dismiss('cancel')` | Keep the date | inline:modal.dismiss('cancel') | WORKING | spec: postpone |
| 144 | `click: confirm()` | {{ saving ? 'Moving…' : 'Mov | confirm@135[api,dialog,message,emit] | WORKING | spec: postpone |

### operations-day (7/7 working)

`src/app/components/apps/admin/usermodule/operations-day/operations-day.component.html`

| Line | Action | Label | Traced to | Classification | Evidence |
|---|---|---|---|---|---|
| 6 | `click: move(-1)` | ‹ | move@53[api*] | WORKING | spec: operations |
| 8 | `click: move(1)` | › | move@53[api*] | WORKING | spec: operations |
| 10 | `click: today()` | Back to today | today@60[api*] | WORKING | spec: operations |
| 13 | `change: toggleMine()` |  | toggleMine@68[api*] | WORKING | spec: operations |
| 23 | `click: load()` | Try again | load@42[api] | WORKING | spec: operations |
| 119 | `click: tick(t)` |  | tick@96[api,message] | WORKING | spec: operations |
| 133 | `click: tick(t)` |  | tick@96[api,message] | WORKING | spec: operations |

### operations-event (20/20 working)

`src/app/components/apps/admin/usermodule/operations-event/operations-event.component.html`

| Line | Action | Label | Traced to | Classification | Evidence |
|---|---|---|---|---|---|
| 34 | `click: tab = 'run'` | Run of show | inline-assign | WORKING | spec: operations |
| 35 | `click: tab = 'tasks'` | Tasks  | inline-assign | WORKING | spec: operations |
| 36 | `click: tab = 'staff'` | Roster | inline-assign | WORKING | spec: operations |
| 37 | `click: tab = 'layout'` | Layout | inline-assign | WORKING | spec: operations |
| 75 | `click: removeRun(i)` | Remove | removeRun@123[local-state] | WORKING | spec: operations |
| 82 | `click: addRun()` | + Add a line | addRun@118[local-state] | WORKING | spec: operations |
| 85 | `click: saveRun()` | {{ saving ? 'Saving…' : 'Sav | saveRun@125[api,message] | WORKING | spec: operations |
| 105 | `click: addChecklist()` | Add the standard checklist | addChecklist@178[api,message] | WORKING | spec: operations |
| 106 | `click: startTask(null)` | + Add a task | startTask@141[local-state] | WORKING | spec: operations |
| 112 | `ngSubmit: saveTask()` |  | saveTask@149[api] | WORKING | spec: operations |
| 127 | `click: showTaskForm = false` | Cancel | inline-assign | WORKING | spec: operations |
| 139 | `click: tick(t)` |  | tick@160[api] | WORKING | spec: operations |
| 151 | `click: startTask(t)` | Edit | startTask@141[local-state] | WORKING | spec: operations |
| 152 | `click: removeTask(t)` | Delete | removeTask@168[api,message] | WORKING | spec: operations |
| 159 | `click: tick(t)` |  | tick@160[api] | WORKING | spec: operations |
| 164 | `click: removeTask(t)` | Delete | removeTask@168[api,message] | WORKING | spec: operations |
| 198 | `click: removeStaff(i)` | Remove | removeStaff@193[local-state] | WORKING | spec: operations |
| 205 | `click: addStaff()` | + Add a person | addStaff@192[local-state] | WORKING | spec: operations |
| 208 | `click: saveStaff()` | … | saveStaff@195[api,message] | WORKING | spec: operations |
| 247 | `click: saveLayout()` | … | saveLayout@207[api,message] | WORKING | spec: operations |

### payment-ledger (14/14 working)

`src/app/components/apps/admin/usermodule/payment-ledger/payment-ledger.component.html`

| Line | Action | Label | Traced to | Classification | Evidence |
|---|---|---|---|---|---|
| 21 | `click: openRecord(recordDialog)` | + Record payment | openRecord@159[dialog] | WORKING | spec: finance, documents, sharing |
| 67 | `click: openPlan(planDialog)` | {{ ledger.plan.length ? 'Edi | openPlan@226[dialog] | WORKING | spec: finance, documents, sharing |
| 118 | `click: reverse(row)` | Reverse | reverse@191[api,message] | WORKING | spec: finance, documents, sharing |
| 143 | `click: createLink()` | New link to copy | createLink@94[api] | WORKING | spec: finance, documents, sharing |
| 148 | `click: copyLink()` | Copy | copyLink@123[file,message] | WORKING | spec: finance, documents, sharing |
| 157 | `click: revokeLink(l.portalLinkId)` | Switch off | revokeLink@116[api,message] | WORKING | spec: finance, documents, sharing |
| 189 | `click: modal.dismiss('Cross click')` |  | inline:modal.dismiss('Cross click') | WORKING | spec: finance, documents, sharing |
| 238 | `click: modal.dismiss('cancel')` | Cancel | inline:modal.dismiss('cancel') | WORKING | spec: finance, documents, sharing |
| 239 | `click: saveRecord()` | … | saveRecord@167[api,dialog,message] | WORKING | spec: finance, documents, sharing |
| 246 | `click: modal.dismiss('Cross click')` |  | inline:modal.dismiss('Cross click') | WORKING | spec: finance, documents, sharing |
| 256 | `click: removeStep(i)` | Remove | removeStep@242[local-state] | WORKING | spec: finance, documents, sharing |
| 261 | `click: addStep()` | + Add instalment | addStep@238[local-state] | WORKING | spec: finance, documents, sharing |
| 268 | `click: modal.dismiss('cancel')` | Cancel | inline:modal.dismiss('cancel') | WORKING | spec: finance, documents, sharing |
| 269 | `click: savePlan()` | … | savePlan@246[api,dialog,message] | WORKING | spec: finance, documents, sharing |

### payment-receipt (1/1 working)

`src/app/components/apps/admin/usermodule/payment-receipt/payment-receipt.component.html`

| Line | Action | Label | Traced to | Classification | Evidence |
|---|---|---|---|---|---|
| 16 | `click: print()` | Print / Save as PDF | print@36[file] | WORKING | spec: finance |

### payments (7/7 working)

`src/app/components/apps/admin/usermodule/payments/payments.component.html`

| Line | Action | Label | Traced to | Classification | Evidence |
|---|---|---|---|---|---|
| 20 | `click: show = 'all'` | All | inline-assign | WORKING | spec: finance |
| 21 | `click: show = 'Overdue'` | Overdue | inline-assign | WORKING | spec: finance |
| 22 | `click: show = 'Part paid'` | Part paid | inline-assign | WORKING | spec: finance |
| 23 | `click: show = 'Unpaid'` | Unpaid | inline-assign | WORKING | spec: finance |
| 30 | `click: open(c.eventsId)` |  | open@72[navigate] | WORKING | spec: finance |
| 43 | `click: load()` | Try again | load@38[api] | WORKING | spec: finance |
| 54 | `click: open(row.eventsId)` | 0"> | open@72[navigate] | WORKING | spec: finance |

### portal (6/6 working)

`src/app/components/portal/portal.component.html`

| Line | Action | Label | Traced to | Classification | Evidence |
|---|---|---|---|---|---|
| 50 | `click: go(a.target)` |  | go@131[local-state] | WORKING | spec: customer, sharing |
| 65 | `click: go(s.id)` | … | go@131[local-state] | WORKING | spec: customer, sharing |
| 130 | `ngSubmit: accept()` |  | accept@181[api] | WORKING | spec: customer, sharing |
| 170 | `ngSubmit: sign()` |  | sign@199[api] | WORKING | spec: customer, sharing |
| 216 | `click: pay()` | {{ paying ? 'Please wait…' : | pay@210[api,dialog*] | WORKING | spec: customer, sharing |
| 319 | `click: setMessages(!view.messagesOn)` | {{ changingMessages ? 'Savin | setMessages@60[api] | WORKING | spec: customer, sharing |

### portal-settings (0/2 working)

`src/app/components/apps/admin/usermodule/portal-settings/portal-settings.component.html`

| Line | Action | Label | Traced to | Classification | Evidence |
|---|---|---|---|---|---|
| 8 | `click: load()` | Try again | load@32[api] | NOT VERIFIED | not exercised in this audit |
| 10 | `ngSubmit: save()` |  | save@46[api,message] | NOT VERIFIED | writes; not exercised in this audit |

### pricing (18/18 working)

`src/app/components/apps/admin/usermodule/pricing/pricing.component.html`

| Line | Action | Label | Traced to | Classification | Evidence |
|---|---|---|---|---|---|
| 5 | `click: openRule(ruleDialog)` | + Add seasonal price | openRule@105[dialog] | WORKING | spec: pricing |
| 7 | `click: openPackage(packageDialog)` | + Add package | openPackage@175[dialog] | WORKING | spec: pricing |
| 14 | `click: tab = 'seasons'` | Seasonal prices (…) | inline-assign | WORKING | spec: pricing |
| 15 | `click: tab = 'packages'` | Packages (…) | inline-assign | WORKING | spec: pricing |
| 42 | `click: openRule(ruleDialog, rule)` | Edit | openRule@105[dialog] | WORKING | spec: pricing |
| 43 | `click: removeRule(rule)` | Delete | removeRule@151[api,message] | WORKING | spec: pricing |
| 77 | `click: removePackage(pack)` | Delete | removePackage@233[api,message] | WORKING | spec: pricing |
| 78 | `click: openPackage(packageDialog, pack)` | Edit | openPackage@175[dialog] | WORKING | spec: pricing |
| 91 | `click: modal.dismiss('Cross click')` |  | inline:modal.dismiss('Cross click') | WORKING | spec: pricing |
| 112 | `click: toggleDay(day)` | … | toggleDay@121[local-state] | WORKING | spec: pricing |
| 154 | `click: modal.dismiss('cancel')` | Cancel | inline:modal.dismiss('cancel') | WORKING | spec: pricing |
| 155 | `click: saveRule()` | … | saveRule@130[api,dialog,message] | WORKING | spec: pricing |
| 162 | `click: modal.dismiss('Cross click')` |  | inline:modal.dismiss('Cross click') | WORKING | spec: pricing |
| 189 | `change: linkItem(i, $any($event.target).value)` |  | linkItem@198[local-state] | WORKING | spec: pricing |
| 204 | `click: removeLine(i)` | Remove | removeLine@193[local-state] | WORKING | spec: pricing |
| 210 | `click: addLine()` | + Add a line | addLine@189[local-state] | WORKING | spec: pricing |
| 215 | `click: modal.dismiss('cancel')` | Cancel | inline:modal.dismiss('cancel') | WORKING | spec: pricing |
| 216 | `click: savePackage()` | … | savePackage@212[api,dialog,message] | WORKING | spec: pricing |

### privacy-settings (6/6 working)

`src/app/components/apps/admin/usermodule/privacy-settings/privacy-settings.component.html`

| Line | Action | Label | Traced to | Classification | Evidence |
|---|---|---|---|---|---|
| 30 | `click: useDefault()` | Start from this wording | useDefault@74[local-state] | WORKING | spec: privacy |
| 59 | `click: save()` | … | save@78[api,message] | WORKING | spec: privacy |
| 64 | `click: load()` | Try again | load@45[api] | WORKING | spec: privacy |
| 77 | `click: clearChosen()` | {{ clearing ? 'Removing…' :  | clearChosen@96[api,message] | WORKING | spec: privacy |
| 85 | `click: loadDue()` | Try again | loadDue@59[api] | WORKING | spec: privacy |
| 96 | `change: toggle(row, $any($event.target).checked)` |  | toggle@69[local-state] | WORKING | spec: privacy |

### public-enquiry (6/6 working)

`src/app/components/public-enquiry/public-enquiry.component.html`

| Line | Action | Label | Traced to | Classification | Evidence |
|---|---|---|---|---|---|
| 55 | `click: chooseVenue(v)` |  | chooseVenue@117[api*] | WORKING | spec: customer, branding |
| 67 | `click: move(-1)` | ‹ | move@124[api*] | WORKING | spec: customer, branding |
| 69 | `click: move(1)` | › | move@124[api*] | WORKING | spec: customer, branding |
| 86 | `click: choose(day)` | … | choose@140[local-state] | WORKING | spec: customer, branding |
| 107 | `click: toggleSlot(s)` |  | toggleSlot@155[local-state] | WORKING | spec: customer, branding |
| 118 | `ngSubmit: send()` |  | send@172[api] | WORKING | spec: customer, branding |

### public-enquiry-settings (0/5 working)

`src/app/components/apps/admin/usermodule/public-enquiry-settings/public-enquiry-settings.component.html`

| Line | Action | Label | Traced to | Classification | Evidence |
|---|---|---|---|---|---|
| 8 | `click: load()` | Try again | load@34[api] | NOT VERIFIED | not exercised in this audit |
| 10 | `ngSubmit: save()` |  | save@66[api,message] | NOT VERIFIED | writes; not exercised in this audit |
| 33 | `change: toggle(v.venueId)` |  | toggle@58[local-state] | NOT VERIFIED | writes; not exercised in this audit |
| 73 | `click: copy(pageUrl)` | Copy link | copy@62[file,message] | NOT VERIFIED | not exercised in this audit |
| 81 | `click: copy(embedCode)` | Copy code | copy@62[file,message] | NOT VERIFIED | not exercised in this audit |

### quote-print (1/1 working)

`src/app/components/apps/admin/usermodule/quote-print/quote-print.component.html`

| Line | Action | Label | Traced to | Classification | Evidence |
|---|---|---|---|---|---|
| 16 | `click: print()` | Print / Save as PDF | print@35[file] | WORKING | spec: documents |

### quotes (23/23 working)

`src/app/components/apps/admin/usermodule/quotes/quotes.component.html`

| Line | Action | Label | Traced to | Classification | Evidence |
|---|---|---|---|---|---|
| 4 | `click: openNew(newDialog)` | + New quote | openNew@158[dialog,api*] | WORKING | spec: finance, pricing, documents |
| 19 | `click: setStatus(tab.value)` | … | setStatus@138[api*] | WORKING | spec: finance, pricing, documents |
| 39 | `click: openNew(newDialog)` | + New quote | openNew@158[dialog,api*] | WORKING | spec: finance, pricing, documents |
| 47 | `click: open(row, editor)` |  | open@184[api,dialog*] | WORKING | spec: finance, pricing, documents |
| 65 | `click: load(page - 1)` | Previous | load@148[api] | WORKING | spec: finance, pricing, documents |
| 66 | `click: load(page + 1)` | Next | load@148[api] | WORKING | spec: finance, pricing, documents |
| 76 | `click: modal.dismiss('Cross click')` |  | inline:modal.dismiss('Cross click') | WORKING | spec: finance, pricing, documents |
| 83 | `click: startFor(choice, editor)` |  | startFor@174[api,dialog,message] | WORKING | spec: finance, pricing, documents |
| 102 | `click: modal.dismiss('Cross click')` |  | inline:modal.dismiss('Cross click') | WORKING | spec: finance, pricing, documents |
| 154 | `click: removeLine(i)` | ✕ | removeLine@232[local-state] | WORKING | spec: finance, pricing, documents |
| 173 | `change: addFromRateCard(pick.value); pick.value = ''` |  | addFromRateCard@207[api*] | WORKING | spec: finance, pricing, documents |
| 178 | `change: addPackage(pickPackage.value); pickPackage.value =` |  | addPackage@211[api*] | WORKING | spec: finance, pricing, documents |
| 183 | `click: addCustomLine()` | + Custom line | addCustomLine@227[local-state] | WORKING | spec: finance, pricing, documents |
| 208 | `click: refreshPreview()` | Try again | refreshPreview@257[api] | WORKING | spec: finance, pricing, documents |
| 240 | `click: discard()` | Delete draft | discard@375[api,dialog,message] | WORKING | spec: finance, pricing, documents |
| 241 | `click: save()` | Save | save@287[api,message] | WORKING | spec: finance, pricing, documents |
| 242 | `click: send()` | Save and mark as sent | send@306[api*,dialog*] | WORKING | spec: finance, pricing, documents |
| 245 | `click: revise(editor)` | Revise | revise@358[api,dialog,message] | WORKING | spec: finance, pricing, documents |
| 246 | `click: reject()` | Customer declined | reject@338[api*,dialog*] | WORKING | spec: finance, pricing, documents |
| 247 | `click: accept()` | Customer accepted | accept@334[api*,dialog*] | WORKING | spec: finance, pricing, documents |
| 251 | `click: issueInvoice()` | Issue invoice | issueInvoice@311[api,navigate,dialog,message] | WORKING | spec: finance, pricing, documents |
| 254 | `click: revise(editor)` | Revise | revise@358[api,dialog,message] | WORKING | spec: finance, pricing, documents |
| 255 | `click: revise(editor)` | Revise with new dates | revise@358[api,dialog,message] | WORKING | spec: finance, pricing, documents |

### rate-card (0/6 working)

`src/app/components/apps/admin/usermodule/rate-card/rate-card.component.html`

| Line | Action | Label | Traced to | Classification | Evidence |
|---|---|---|---|---|---|
| 4 | `click: openNew(dialog)` | + Add item | openNew@67[dialog] | NOT VERIFIED | not exercised in this audit |
| 35 | `click: openEdit(item, dialog)` | Edit | openEdit@73[dialog] | NOT VERIFIED | not exercised in this audit |
| 36 | `click: remove(item)` | Delete | remove@108[api,message] | NOT VERIFIED | writes; not exercised in this audit |
| 53 | `click: modal.dismiss('Cross click')` |  | inline:modal.dismiss('Cross click') | NOT VERIFIED | not exercised in this audit |
| 95 | `click: modal.dismiss('cancel')` | Cancel | inline:modal.dismiss('cancel') | NOT VERIFIED | not exercised in this audit |
| 96 | `click: save()` | … | save@82[api,dialog,message] | NOT VERIFIED | writes; not exercised in this audit |

### resetpassword (0/1 working)

`src/app/components/apps/admin/resetpassword/resetpassword.component.html`

| Line | Action | Label | Traced to | Classification | Evidence |
|---|---|---|---|---|---|
| 43 | `click: resetpassword(resetForm.value)` | Change password | resetpassword@102[api,navigate,message] | NOT VERIFIED | writes; not exercised in this audit |

### roles (10/10 working)

`src/app/components/apps/admin/usermodule/roles/roles.component.html`

| Line | Action | Label | Traced to | Classification | Evidence |
|---|---|---|---|---|---|
| 4 | `click: openStandard(standardDialog)` | Add standard roles… | openStandard@91[dialog] | WORKING | spec: roles, a11y |
| 6 | `click: newRole(editor)` | + New role | newRole@128[dialog] | WORKING | spec: roles, a11y |
| 32 | `click: loadRoles()` | Try again | loadRoles@74[api] | WORKING | spec: roles, a11y |
| 70 | `click: modal.dismiss('Cross click')` |  | inline:modal.dismiss('Cross click') | WORKING | spec: roles, a11y |
| 88 | `click: modal.dismiss('cancel')` | Cancel | inline:modal.dismiss('cancel') | WORKING | spec: roles, a11y |
| 89 | `click: createStandard()` | {{ creatingStandard ? 'Addin | createStandard@100[api,dialog,message] | WORKING | spec: roles, a11y |
| 98 | `click: modal.dismiss('Cross click')` |  | inline:modal.dismiss('Cross click') | WORKING | spec: roles, a11y |
| 147 | `change: toggle(permission, $any($event.target).checked)` |  | toggle@156[local-state] | WORKING | spec: roles, a11y |
| 168 | `click: modal.dismiss('cancel')` | {{ draft.isSystem ? 'Close'  | inline:modal.dismiss('cancel') | WORKING | spec: roles, a11y |
| 170 | `click: save()` | … | save@182[api,dialog,message] | WORKING | spec: roles, a11y |

### rooms (4/8 working)

`src/app/components/apps/admin/usermodule/rooms/rooms.component.html`

| Line | Action | Label | Traced to | Classification | Evidence |
|---|---|---|---|---|---|
| 3 | `click: checkAll()` | Check upcoming bookings | checkAll@124[api] | WORKING | hand: Check upcoming bookings; Edit dialog opened and closed |
| 30 | `click: load()` | Try again | load@45[api] | NOT VERIFIED | not exercised in this audit |
| 44 | `click: open(room, dialog)` | Edit | open@76[dialog] | WORKING | hand: Check upcoming bookings; Edit dialog opened and closed |
| 57 | `click: modal.dismiss('Cross click')` |  | inline:modal.dismiss('Cross click') | WORKING | hand: Check upcoming bookings; Edit dialog opened and closed |
| 77 | `change: togglePart(c.venueId)` |  | togglePart@87[local-state] | NOT VERIFIED | writes; not exercised in this audit |
| 95 | `click: modal.dismiss('cancel')` | Cancel | inline:modal.dismiss('cancel') | WORKING | hand: Check upcoming bookings; Edit dialog opened and closed |
| 96 | `click: run(true)` | Check only | run@92[api,dialog,message] | NOT VERIFIED | writes; not exercised in this audit |
| 97 | `click: run(false)` | … | run@92[api,dialog,message] | NOT VERIFIED | writes; not exercised in this audit |

### send-portal-link (3/3 working)

`src/app/components/apps/admin/usermodule/send-portal-link/send-portal-link.component.html`

| Line | Action | Label | Traced to | Classification | Evidence |
|---|---|---|---|---|---|
| 1 | `click: toggle()` | Send link to customer… | toggle@35[api] | WORKING | spec: sharing |
| 18 | `click: send('whatsapp')` | {{ busy === 'whatsapp' ? 'Se | send@47[api,message,emit] | WORKING | spec: sharing |
| 29 | `click: send('email')` | {{ busy === 'email' ? 'Sendi | send@47[api,message,emit] | WORKING | spec: sharing |

### settings-home (0/1 working)

`src/app/components/apps/admin/usermodule/settings-home/settings-home.component.html`

| Line | Action | Label | Traced to | Classification | Evidence |
|---|---|---|---|---|---|
| 11 | `click: search = ''` | Clear the search | inline-assign | NOT VERIFIED | not exercised in this audit |

### setup-checklist (2/2 working)

`src/app/components/apps/admin/usermodule/setup-checklist/setup-checklist.component.html`

| Line | Action | Label | Traced to | Classification | Evidence |
|---|---|---|---|---|---|
| 6 | `click: load()` | Try again | load@36[api] | WORKING | spec: setup |
| 84 | `click: saveModules()` | … | saveModules@52[api,message] | WORKING | spec: setup |

### shared/event-card-compact (1/1 working)

`src/app/shared/components/event-card-compact/event-card-compact.component.html`

| Line | Action | Label | Traced to | Classification | Evidence |
|---|---|---|---|---|---|
| 1 | `click: cardClick.emit()` |  | inline:cardClick.emit() | WORKING | spec: hand check (Notifications) |

### shared/event-card-detailed (0/1 working)

`src/app/shared/components/event-card-detailed/event-card-detailed.component.html`

| Line | Action | Label | Traced to | Classification | Evidence |
|---|---|---|---|---|---|
| 1 | `click: cardClick.emit()` |  | inline:cardClick.emit() | NOT VERIFIED | dead code: component used by no template (G-31) |

### shared/header (5/5 working)

`src/app/shared/components/header/header.component.html`

| Line | Action | Label | Traced to | Classification | Evidence |
|---|---|---|---|---|---|
| 2 | `click: sidebarToggle()` |  | sidebarToggle@176[local-state] | WORKING | hand: menu toggle, Ctrl K finder, theme switch |
| 18 | `click: openPalette(palette)` |  | openPalette@111[dialog] | WORKING | hand: menu toggle, Ctrl K finder, theme switch |
| 23 | `click: toggleTheme()` |  | toggleTheme@170[local-state] | WORKING | hand: menu toggle, Ctrl K finder, theme switch |
| 37 | `click: openPalette(palette)` |  | openPalette@111[dialog] | WORKING | hand: menu toggle, Ctrl K finder, theme switch |
| 67 | `click: go(item, modal)` |  | go@149[navigate,dialog] | WORKING | hand: menu toggle, Ctrl K finder, theme switch |

### shared/header/elements/my-account (0/2 working)

`src/app/shared/components/header/elements/my-account/my-account.component.html`

| Line | Action | Label | Traced to | Classification | Evidence |
|---|---|---|---|---|---|
| 12 | `click: changepassword()` |  | changepassword@56[navigate] | NOT VERIFIED | not exercised in this audit |
| 14 | `click: logoutFunc()` |  | logoutFunc@47[api,navigate] | NOT VERIFIED | writes; not exercised in this audit |

### shared/layout/content (0/1 working)

`src/app/shared/components/layout/content/content.component.html`

| Line | Action | Label | Traced to | Classification | Evidence |
|---|---|---|---|---|---|
| 3 | `click: navServices.collapseSidebar = true` |  | inline-assign | NOT VERIFIED | not exercised in this audit |

### shared/sidebar (1/1 working)

`src/app/shared/components/sidebar/sidebar.component.html`

| Line | Action | Label | Traced to | Classification | Evidence |
|---|---|---|---|---|---|
| 23 | `click: toggleGroup(group)` |  | toggleGroup@118[local-state] | WORKING | hand: menu groups open and close while navigating |

### shared/tap-to-top (0/1 working)

`src/app/shared/components/tap-to-top/tap-to-top.component.html`

| Line | Action | Label | Traced to | Classification | Evidence |
|---|---|---|---|---|---|
| 2 | `click: tapToTop()` |  | tapToTop@31[local-state] | NOT VERIFIED | not exercised in this audit |

### shared/toast-container (0/1 working)

`src/app/shared/components/toast-container/toast-container.component.html`

| Line | Action | Label | Traced to | Classification | Evidence |
|---|---|---|---|---|---|
| 14 | `click: dismiss(t.id)` | &times; | dialog | NOT VERIFIED | not exercised in this audit |

### specialdates (0/3 working)

`src/app/components/apps/admin/usermodule/specialdates/specialdates.component.html`

| Line | Action | Label | Traced to | Classification | Evidence |
|---|---|---|---|---|---|
| 4 | `click: post()` | Save | post@108[api,message] | NOT VERIFIED | writes; not exercised in this audit |
| 23 | `click: selectDate(day.date, i)` |  | selectDate@54[local-state] | NOT VERIFIED | not exercised in this audit |
| 24 | `keydown.enter: selectDate(day.date, i)` |  | selectDate@54[local-state] | NOT VERIFIED | not exercised in this audit |

### todaysevents (1/2 working)

`src/app/components/apps/admin/usermodule/todaysevents/todaysevents.component.html`

| Line | Action | Label | Traced to | Classification | Evidence |
|---|---|---|---|---|---|
| 5 | `click: adddailyquery()` | New enquiry | adddailyquery@47[local-state] | NOT VERIFIED | not exercised in this audit |
| 24 | `click: modal.dismiss('Cross click')` |  | inline:modal.dismiss('Cross click') | WORKING | hand: row dialog opened and closed |

### usernotification (1/1 working)

`src/app/components/apps/admin/usernotification/usernotification.component.html`

| Line | Action | Label | Traced to | Classification | Evidence |
|---|---|---|---|---|---|
| 26 | `click: modal.dismiss('Cross click')` |  | inline:modal.dismiss('Cross click') | WORKING | hand: card dialog opened and closed |

### users (16/16 working)

`src/app/components/apps/admin/usermodule/users/users.component.html`

| Line | Action | Label | Traced to | Classification | Evidence |
|---|---|---|---|---|---|
| 4 | `click: add(content)` | + Add user | add@185[dialog] | WORKING | spec: people, roles |
| 17 | `click: statusFilter = 'all'` | All | inline-assign | WORKING | spec: people, roles |
| 18 | `click: statusFilter = 'active'` | Active | inline-assign | WORKING | spec: people, roles |
| 19 | `click: statusFilter = 'off'` | Switched off | inline-assign | WORKING | spec: people, roles |
| 43 | `click: getusers()` | Try again | getusers@109[api] | WORKING | spec: people, roles |
| 49 | `click: searchTerm = ''; statusFilter = 'all'` | Show all users | inline-assign | WORKING | spec: people, roles |
| 105 | `click: modal.dismiss('Cross click')` |  | inline:modal.dismiss('Cross click') | WORKING | spec: people, roles |
| 152 | `click: showPassword()` | … | showPassword@293[local-state] | WORKING | spec: people, roles |
| 165 | `click: cancel()` | Cancel | cancel@209[dialog] | WORKING | spec: people, roles |
| 166 | `click: postUser(userForm.value)` | Save | postUser@212[api,dialog,message] | WORKING | spec: people, roles |
| 173 | `click: modal.dismiss('Cross click')` |  | inline:modal.dismiss('Cross click') | WORKING | spec: people, roles |
| 209 | `click: modal.dismiss('cancel')` | Cancel | inline:modal.dismiss('cancel') | WORKING | spec: people, roles |
| 210 | `click: saveAccess()` | … | saveAccess@159[api,dialog,message] | WORKING | spec: people, roles |
| 219 | `click: modal.dismiss('Cross click')` |  | inline:modal.dismiss('Cross click') | WORKING | spec: people, roles |
| 237 | `click: modal.dismiss('cancel')` | Cancel | inline:modal.dismiss('cancel') | WORKING | spec: people, roles |
| 238 | `click: saveHandover()` | {{ handoverSaving ? 'Moving… | saveHandover@346[api,dialog,message] | WORKING | spec: people, roles |
