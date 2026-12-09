# Venexa Phase 10.1: sign-in and settings, final review, corrections and verification

*04 Dec 2026. A corrective phase on Phase 10 (commit `7994ed5`). No new redesign or module was started. Nothing in the backend, API contracts, schema, authentication security, permissions or access-control logic was changed.*

**How claims are marked**

| Label | Meaning |
|---|---|
| **Verified** | A passing e2e test, or a scripted browser check against the API |
| **Code-reviewed** | Read and reasoned about, not exercised |
| **Not verified** | Not checked |

## 0. A correction to the brief

The brief says Phase 10's e2e run "was interrupted because local test servers were stopped". That is not quite what happened:

- **What was stopped:** a separate, targeted run on the review stack. I stopped it after 22 minutes because its output was buffered and its progress could not be read. No result was claimed from it.
- **The full suite:** it then ran on a fresh database (`run-e2e.ps1`) and **passed 151 / 151**. The log was `e2e10.log`, and the result is in `VENEXA_PHASE_10_AUTH_SETTINGS_REPORT.md` §10.

The full suite was nevertheless run again after the 10.1 changes (§7).

## 1. Review method

- **Documents:** `VENEXA_PHASE_10_AUTH_SETTINGS_REPORT.md` and `VENEXA_UI_UX_PROGRESS.md`.
- **Screenshots:** every Phase 10 after-screenshot at 1440, 1024, 768 and 390 px, light and dark.
- **Code:** the login component, the 20 settings components, the shell (sidebar, header breadcrumb, `NavService`, `PermissionGuard`) and the specs that drive these screens.
- **Claims checked against code or a run:**
  - the 8-character rule (API `Login.cs` line 343);
  - sign-in by username or email (`Login.cs` line 75);
  - the single-use reset code (`UsedAt`);
  - every Phase 10 "kept hook";
  - the 151 / 151 log.

## 2. Issues found

| # | Area | Issue | Severity |
|---|---|---|---|
| IA1 | Information architecture | No single place lists the settings: 17 flat items under "Settings" plus 3 under "Administration". `/settings` itself led nowhere (it fell through to the home page). | High |
| IA2 | Information architecture | The breadcrumb on a settings page was "Venexa › Business Profile", with nothing saying it is a setting or offering a way back to the rest. | Medium |
| IA3 | Information architecture | Page titles disagreed with their menu labels: "Import" vs "Import from Excel", "Rooms and setup time" vs "Rooms". Casing was also mixed: "Special Dates" and "Access Log", while every other page uses sentence case. The route title "Import · Venexa" likewise. | Medium |
| IA4 | Information architecture | Rate Card and Packages & Seasons showed the kicker "PRICING", while every other page under the Settings menu shows "SETTINGS". | Low |
| IA5 | Information architecture | The strip called Users / Roles / Access Log "Team and access"; the menu calls them "Administration". | Low |
| IA6 | Information architecture | Users, Roles and Access Log had only a count as their description ("20 users"); every other page says what it is for. | Low |
| A1 | Accessibility | Each settings switch took its accessible name from its whole `<label>`: the title **and** its help text (40+ words on Automations). | Medium |
| A2 | Accessibility | Every row on Users and Roles had a button named just "Options"; a screen reader's list of buttons could not tell them apart. | Medium |
| A3 | Accessibility | The sign-in page's brand pane was `aria-hidden`, so its line "Staff sign-in. Customers use the private link…" never reached screen readers. | Low |
| A4 | Accessibility | Sign-in fields pointed `aria-describedby` at error elements that do not exist until there is an error. | Low |
| A5 | Accessibility | The a11y spec checked contrast and focus on menu pages only, not on the sign-in page or any settings dialog. | Coverage |
| R1 | Responsive | Users at 768–1180 px: six columns, so emails and usernames broke mid-word and role pills wrapped to 3–4 lines. | Medium |
| R2 | Responsive | On a phone, the strip's group label took the width, so its links started off-screen. | Low |
| — | Lint | Two new findings from 10.1's own code: an empty `catch` in the new test, and Eager change detection on the new page. | Fixed |

**Checked and found sound, so not changed:**
- Dialog focus: the CDK dialog has `autoFocus: 'first-tabbable'` and `restoreFocus: true`.
- Toasts are announced (`aria-live="polite"`).
- Errors use `role="alert"`.
- Focus outlines.
- Contrast on all menu pages in both themes.
- Mobile overflow on all 23 screens.
- The Phase 10 "settings that failed to load offer no Save" fix.

## 3. Corrections

### Information architecture

1. **New `All settings` page at `/settings`.** It lists:
   - the five groups (Your venue; Prices and policies; Customers and messages; Data and records; Administration), each with a one-line purpose;
   - every screen with its icon and one sentence on what it changes;
   - a filter over titles and descriptions ("Find a setting, for example GST, logo or reminders"), with a found-count in a `role="status"` region;
   - only the screens the person may open, with empty groups left out.

   It is guarded by `PermissionGuard` with "any of" every settings permission.

2. **Menu entry "All settings"** at the top of the Settings section, with a new `grid` icon:
   - It is shown to anyone holding at least one settings permission. This uses a new optional `anyPermission` on menu items, read in `NavService.buildMenu`.
   - It is marked current only on its own page (new `exact` flag; the sidebar passes `routerLinkActiveOptions`).
   - It sits first, so "Getting Set Up" still comes before "Business Profile" and "Rate Card", as `setup.spec` requires. The rest of the menu order (T34) is unchanged.
   - It is in the Ctrl K finder automatically.

3. **Breadcrumb:** "Venexa › All settings › Business Profile" on every settings screen (`header.component.ts`). Change Requests lives under `/settings/approvals` but belongs to the Bookings menu, so it keeps its own breadcrumb.

4. **Strip:** it now starts with **All settings**, then the group name, then the group's screens. The fifth group is renamed **Administration**, as in the menu.

5. **One list of groups.** `SETTINGS_GROUPS` (`usermodule/settings-nav/settings-groups.ts`) feeds the overview, the strip and the breadcrumb, so the three cannot disagree.

6. **Titles aligned with the menu:**
   - "Import from Excel" (page and route title);
   - "Rooms" (its subtitle now says "…and the setup time held around events");
   - "Special dates" and "Access log".

   The "Pricing" kicker was removed from Rate Card and Packages.

7. **Descriptions.** Users, Roles, Access Log and Rate Card now say what they are for, followed by the count. For example: "People who can sign in, and the role each has · 20 users".

### Accessibility

1. **Every settings switch** (`role="switch"`) now has `aria-labelledby` pointing to its title and `aria-describedby` pointing to its effect. This covers Customer Portal, Assistant, Documents (2), Website Enquiries, Automations (2), the Master Data dialog and the Getting Set Up module switches.
   - **Verified:** a new a11y test checks the name "Add a first follow-up to every new enquiry", exactly, and the description.
   - `automations.spec`'s `getByLabel(...)` still finds both switches (full run).
2. **Row menus** are named "Options for e2e_admin", "Options for Sales Manager" and so on. The existing tests that click `row.getByRole('button', { name: 'Options' })` still match, because Playwright matches names by substring. **Verified** in the full run.
3. **Sign-in:**
   - The brand pane is an `aside` labelled "About Venexa".
   - The repeated phone-layout mark and the footer line are hidden from screen readers.
   - `aria-describedby` and `aria-invalid` are set only while there is an error.
   - The reset code gets `aria-invalid` too.
4. **a11y spec extended:**
   - `contrast and focus on sign-in and the settings dialogs` (light and dark): sign-in, forgot password, the user dialog, the role editor and the master-data dialog. **0 findings in both themes.**
   - `settings for screen readers (Phase 10.1)`.
   - `/settings` was added to `ROUTES`, so the overview is also covered by the menu-page contrast loop, `pages.spec` and `perf.spec`.

### Responsive

1. **Users at 701–1180 px:**
   - Mobile and Created give way, and the mobile number moves under the email.
   - Role pills stay on one line, cut short with "…" and showing the full name as a tooltip.
   - Names and emails break only where needed (`break-word`, not `anywhere`).
   - On a phone, the table still stacks into cards with every field.
2. **Strip on a phone:** the group label is hidden below 600 px. The `<nav>` keeps it as its accessible name.

### Not changed, on purpose

- **Pop-up on a failed load.** A failed settings load still also shows the global error pop-up. Removing it means changing shared services (`skipGlobalErrorDialog`), which needs your approval, as in F8.
- **Wrong password.** It is still a pop-up. That is existing behaviour, and `flows.spec` relies on it.
- **Menu order.** It stays as decided in T34.

## 4. Files changed

| File | Change |
|---|---|
| `usermodule/settings-nav/settings-groups.ts` | New: groups, titles, permissions, icons, descriptions |
| `usermodule/settings-nav/settings-nav.component.ts` | Uses the shared list; All settings link; label shown |
| `usermodule/settings-home/settings-home.component.{ts,html,scss}` | New: the All settings page |
| `usermodule/usermodule-routing.module.ts` | `''` route for the overview; "Import from Excel" title |
| `usermodule/usermodule.module.ts` | Declares `SettingsHomeComponent` |
| `shared/services/nav.service.ts` | "All settings" item; optional `anyPermission` and `exact` on menu items |
| `shared/components/sidebar/sidebar.component.html` | `routerLinkActiveOptions` from the item's `exact` |
| `shared/components/header/header.component.ts` | Settings screens' breadcrumb parent |
| `shared/components/svg-icon/svg-icon.component.html` | `grid` icon |
| `assets/ui/luxe/components.css` | `.ui-setnav-all`; label hidden on phones |
| `auth/login/login.component.html` | Brand pane exposed; conditional descriptions |
| `usermodule/{portal,assistant,documents,public-enquiry,automation}-settings/*.html`, `master-data/*.html`, `setup-checklist/*.html` | Switch names and descriptions |
| `usermodule/users/users.component.{html,scss}` | Row-menu names; tablet columns |
| `usermodule/roles/roles.component.html` | Row-menu names; description |
| `usermodule/{data-import,rooms,specialdates,audit,rate-card,pricing}/*.html` | Titles, descriptions, kicker |
| `e2e-pw/settings.spec.ts` | +1 test (All settings, search, breadcrumb, strip back-link) |
| `e2e-pw/a11y.spec.ts` | +3 tests (sign-in and dialogs × 2 themes; switch and row-menu names) |
| `e2e-pw/helpers.ts` | `/settings` in `ROUTES` |
| `ui-review/phase-10-1/{before,after}/*.jpg` | Screenshots |
| `VENEXA_UI_UX_PROGRESS.md` | Phase 10 / 10.1 status |

## 5. Screens reviewed

All 23: sign-in, forgot password, reset, and the 20 settings routes. The new overview page makes 24.

The dialogs were reviewed too: user edit, Access, new role, standard roles, master-data entry and room.

## 6. Responsive and console checks

**Verified** (scripted, review stack, test data):

| Sweep | Views | Overflow | Failed calls | Script / console errors |
|---|---|---|---|---|
| 24 screens × 1440 / 1280 / 1024 / 768 / 390 / 360, light | 144 | 0 | 0 | 0 |
| 24 screens × 1440 / 390, dark | 48 | 0 | 0 | 0 |
| 6 dialogs × 1440 / 390, light and dark | 24 | n/a | 0 | 0 |

Screenshots were opened for:
- the overview (1440, 768, 390, dark);
- Users (768, 1024, 390);
- Automations and Privacy (390).

## 7. Tests, build and lint

| Check | Where | Result |
|---|---|---|
| `settings.spec` (5) + the 3 new a11y tests | Review stack | **8 / 8 passed**. The run was in two parts (7 passed, then 1 passed). <br>The first attempt of the new a11y test failed **because of the test**: the quick sign-in applies only on a page load, and moving from the sign-in page to Users is only a hash change. A reload was added; nothing in the app changed. |
| Full e2e suite (`run-e2e.ps1`), after all 10.1 changes | Fresh copy of the database, API 5096, app 4200 | **154 passed, 3 failed** out of 157. <br>The run took **14.9 hours**: the machine slept overnight during it (a normal run takes 10–15 minutes). The three failures were: <br>• `flows` "the Calendar opens the same dialog, and a booking can be made a day longer": a 60 s click timeout on Save; <br>• `flows` "Daily Query cannot be saved twice by a double click"; <br>• `observability` "trace ids reach the app, and healthy jobs raise no alarm": the server's background-job health. <br>None of them is in a sign-in or settings screen, or in code 10.1 changed. |
| Re-run of the two failing specs (`run-e2e.ps1 -Filter "(flows\|observability)"`) | A new fresh copy of the database | **15 / 15 passed** (1.4 min), including all three tests above. The failures came from the sleep (timeouts; a 30-minute access token and the job heartbeat going stale while the machine slept), not from the code. |
| Production build (`ng build --configuration production`) | | **Passed**, no warnings. Built to check compilation; not served. |
| ESLint, the changed TypeScript files against the Phase 10 commit | | **Equal** after the two fixes. The new overview component has one `prefer-standalone`, the module convention every component here follows. |
| Unit tests | | None exist for these screens (`ng test` runs the theme scaffolding only). |
| Accessibility | | Contrast and focus on every menu page (now including All settings), on sign-in and on three settings dialogs, in both themes, all in the full run. No screen-reader (NVDA / VoiceOver) session was run. |

## 8. Verified against unverified

| Behaviour | Status |
|---|---|
| Sign-in (wrong then right password), session renewal from the cookie | Verified (`flows`) |
| Forgot password, wrong code refused on the form | Verified (`people`) |
| A successful password reset with a real emailed code | **Not verified**: no mailbox in the test setup. Refusal paths verified. |
| Users: search, handover, switch off and on, status filter, Delete asks with a danger button | Verified (`people`, `settings`) |
| Roles: standard roles, new role from a template, every template role opening every page in its menu | Verified (`roles`) |
| Business profile: logo upload, refusal, removal | Verified (`branding`). Saving the other fields is **code-reviewed** (same call as before). |
| Master data, Rooms | Opened in every sweep. Their dialogs were opened and checked for contrast. **Save, retire and delete were not exercised by a test** (code-reviewed: same calls). |
| Automations: range error, save | Verified (`automations`) |
| Privacy: notice versioning, retention range error | Verified (`privacy`). "Remove details of N chosen": **code-reviewed**. |
| Cancellation policy: suggested steps and save | Verified (`people`) |
| Import: rate card and bookings | Verified (`import`) |
| Getting set up: counts, menu order, module switches | Verified (`setup`) |
| A settings page that fails to load offers no Save | Verified for Automations (`settings`); code-reviewed for the other ten |
| All settings: groups, filter, breadcrumb, strip back-link | Verified (`settings`) |
| Calendar link (make a new one, switch off), the Documents / Portal / Assistant / Website Enquiries saves | **Code-reviewed** (same calls as before Phase 10) |

## 9. Scores (honest, out of 10)

| Area | Phase 10 | 10.1 | Why |
|---|---|---|---|
| Authentication UI | 8 | 8.5 | Brand pane now reaches screen readers. The wrong password is still a pop-up. |
| Settings UI | 8 | 8.5 | Titles, kickers and descriptions are consistent. The three list pages keep their earlier design. |
| Information architecture | 7 | 9 | One overview with groups and search, a breadcrumb that says where you are, a strip that leads back, and names that match everywhere. The menu is still a long flat list by decision (T34). |
| Form UX | 8 | 8.5 | Switches read as one setting with its effect. No leave-page guard yet. |
| Visual consistency | 8.5 | 9 | Kicker and casing fixed; one set of names drives the menu, overview, strip and breadcrumb. |
| Responsive design | 8 | 9 | Users fits tablets; the strip leads with links on a phone; 216 views clean. |
| Accessibility | 7.5 | 8.5 | Named switches and row menus; sign-in and dialogs now tested for contrast and focus. Not 9: no real screen-reader session, and a failed load still shows a second, global pop-up. |
| Functional reliability | 8 | 8.5 | 154 / 157 in a run broken by sleep, and the 3 failures green on re-run (§7). Several save and delete paths are still only code-reviewed (§8). |

## 10. Remaining blockers and recommendation

- **Blocked:** a successful password reset end to end needs a test mailbox (none in this setup).
- **Needs your decision:**
  1. Should the settings services skip the global error pop-up, as F8 proposes?
  2. Should a wrong password be shown on the form instead of in a pop-up?
  3. Should there be a leave-page guard for unsaved changes?

**Recommendation:** approve Phase 10 with 10.1. The full suite passed 154 / 157, and the 3 failures, caused by the overnight sleep, passed 15 / 15 on a clean re-run of their specs (§7). The acceptance criteria were checked by test where marked Verified. The items marked code-reviewed are listed above and do not touch new code paths.
