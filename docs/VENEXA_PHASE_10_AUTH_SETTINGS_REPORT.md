# Venexa Phase 10: Authentication and settings UI/UX report

*04 Dec 2026. This phase covered sign-in, forgot password and reset, and every screen in the **Settings** and **Administration** menus.*

*It changed no backend, API contract, schema, migration, authentication logic, token handling, password policy or permission, and it invented no endpoint or data.*

*One shared file changed: the skin switch (`prototype-skin.service.ts`). Its own comment had planned this step: "sign-in (`/auth`, Phase 10)". It decides only which stylesheet applies, not who may do what.*

**How claims are marked**

| Label | Meaning |
|---|---|
| **Implemented** | Code changed and built |
| **Functionally verified** | A passing e2e test, or a scripted browser check against the API |
| **Code-reviewed** | Read and reasoned about, not exercised |
| **Not verified** | Not checked |
| **Blocked** | Could not be checked |

## 1. Screen inventory (discovered, not assumed)

There are **23 screens**: 3 sign-in states and 20 settings routes (17 under Settings, 3 under Administration).

The brief expected about 19 settings screens. The actual count is 20, plus the dialogs listed in §4.

| # | Screen | Route | Permission | Status this phase |
|---|---|---|---|---|
| A1 | Sign in | `/auth/login` | none | **Transformed** |
| A2 | Forgot password (step 1) | same page | none | **Transformed** |
| A3 | Choose a new password (step 2) | same page | none | **Transformed** |
| S1 | Getting Set Up | `/settings/setup` | settings.manage | **Transformed** |
| S2 | Business Profile | `/settings/business` | settings.manage | **Transformed** (Phase 02 had only restyled it) |
| S3 | Master Data (6 lists in tabs) | `/settings/master-data` | lookups.manage | **Transformed** |
| S4 | Rooms | `/settings/rooms` | lookups.manage | **Transformed** |
| S5 | Rate Card | `/settings/rate-card` | quotes.view | Phase 08 design kept; related-settings strip added |
| S6 | Packages & Seasons | `/settings/pricing` | quotes.view | Phase 08 design kept; strip added |
| S7 | Cancellation Policy | `/settings/cancellation` | settings.manage | **Transformed** |
| S8 | Privacy | `/settings/privacy` | settings.manage | **Transformed** |
| S9 | Import from Excel | `/settings/import` | settings.manage | **Transformed** |
| S10 | Customer Portal | `/settings/portal` | settings.manage | **Transformed** |
| S11 | Documents & Email | `/settings/documents` | settings.manage | **Transformed** |
| S12 | Website Enquiries | `/settings/public-enquiry` | settings.manage | **Transformed** |
| S13 | Automations | `/settings/automations` | settings.manage | **Transformed** |
| S14 | Accounting & Calendar | `/settings/accounting` | settings.manage | **Transformed** |
| S15 | Standard Checklist | `/settings/checklist` | operations.view | Phase 09 design kept; strip added |
| S16 | Assistant Settings | `/settings/assistant` | settings.manage | **Transformed** |
| S17 | Special Dates | `/settings/specials` | specialdates.view | Phase 07 design kept; strip added |
| S18 | Users | `/settings/users` | users.view | **Transformed** (list, user dialog, Access dialog) |
| S19 | Roles | `/settings/roles` | roles.manage | **Transformed** (list, role editor, standard roles) |
| S20 | Access Log | `/settings/audit` | audit.view | **Transformed** |

**Not in scope:**
- **Change Requests** (`/settings/approvals`): its route sits under `/settings`, but it is in the Bookings menu and was transformed in Phase 07.
- **Notification settings:** these live on the Messages screen (`/admin/messages`, Sales menu: templates, switches, quiet hours), transformed in Phase 06. The settings pages that mention messages link to it.
- **The customer portal and public enquiry pages:** they belong to later phases and are untouched. The skin switch still leaves `/portal` and `/enquire` off.

## 2. Authentication

All **implemented**.

**Design system on.** `/auth` now gets the `vx-luxe` design system; before, sign-in still used the old indigo theme. The login component asks for the skin service, so the theme is on even when the app opens directly on this page.

**Layout.** Two panes from 960 px:
- **Left (Deep Teal):** the champagne mark, one sentence in the display serif, four lines on what Venexa does, and a note that customers use their private link instead.
- **Right (Sand):** the form. Below 960 px only the form shows, with the mark above it.

**Sign in:**
- **Field label:** the first field is now **"Username or email"**, because the API looks a person up by either (`Login.cs`: `UserName == username || Email == username`). The old label said "Email address", yet the test accounts sign in with usernames. The field is `type="text"` with an email keyboard, autocapitalisation and spellcheck off, and `autocomplete="username"`.
- **Forgot password?** sits beside the Password label.
- **Show / hide password:** a 40 px button with `aria-pressed` and a label that changes.
- **Validation:** errors say what to do ("Enter your password.") and are linked to the fields by `aria-describedby` and `aria-invalid`.
- **Loading:** "Signing in…" with a spinner, and the button is locked while the request runs. Before, nothing showed that anything was happening.
- **Errors:** a refused sign-in still opens the SweetAlert pop-up with the same words. `flows.spec` relies on that pop-up, and the API's lockout and switched-off messages are unchanged.

**Forgot password:**
- Shows "Step 1 of 2", the same instructions, "Send me a code" with a loading state, and a back arrow to sign in.
- The answer is the same whether or not the account exists. That is the API's behaviour and is unchanged.

**Reset:**
- Shows "Step 2 of 2" and repeats the account the code was asked for.
- The code field takes 6 digits, with wide letter-spacing and `one-time-code` autocomplete.
- New password and repeat share one show / hide button.
- **Requirement hint:** a live "At least 8 characters" tick. It is the same rule as the form's validator and as the API (`Login.cs` line 343, "Password must be at least 8 characters.").
- **Single-use code:** the page says the code works once. That was checked in the API: `UsedAt` is set on use, and the code expires after a set number of tries.
- "Send a new code" and "Back to sign in" are unchanged.

**Not offered, because the backend does not support it:**
- **Remember me:** sessions renew from an HttpOnly refresh cookie whose life the API decides.
- **A separate reset page with a link token:** the API uses an emailed 6-digit code.

**Hooks the tests rely on, kept:** `#email`, `#password`, the single `button[type=submit]`, the buttons "Forgot password?", "Send me a code", "Set new password" and "Back to sign in", `.login-notice`, `.login-notice-err`, `#resetLogin`, `#resetCode`, `#newPassword` and `#confirmPassword`.

## 3. Settings information architecture

**The menu order is unchanged on purpose.** The Settings menu follows the setup checklist's order (T34, `VENEXA_NAVIGATION_ARCHITECTURE.md`), and `setup.spec` checks that order. Regrouping the menu would have broken a documented decision.

**New: `<app-settings-nav>`.** It is a related-settings strip under each settings page's header. The five groups match what exists:

| Group | Screens |
|---|---|
| Your venue | Getting Set Up, Business Profile, Master Data, Rooms, Special Dates, Standard Checklist |
| Prices and policies | Rate Card, Packages & Seasons, Cancellation Policy |
| Customers and messages | Customer Portal, Website Enquiries, Documents & Email, Automations, Assistant Settings |
| Data and records | Accounting & Calendar, Import from Excel, Privacy |
| Team and access | Users, Roles, Access Log |

How the strip works:
- It lists only screens the person's permissions allow. Titles and permissions are copied from `NavService`.
- The current page has `aria-current="page"`.
- It is a labelled `<nav>` ("Your venue settings").
- It scrolls sideways on a phone.
- It uses `.ui-setnav`, not `.ui-nav`, so the role tests that collect sidebar links are not affected.

Page titles, kickers and breadcrumbs come from the shell, which reads the menu list, and are unchanged. Ctrl K still finds every settings page.

## 4. Screen-by-screen changes

### Patterns used on every settings screen

- **New design-system pattern `.ui-set`**, added to `luxe/components.css`. Each section has its title and a sentence on what it changes on the left, and the fields on the right (one column below 900 px), with a `.ui-set-foot` action bar.
- **On / off settings** use the design system's `ui-switch` (`role="switch"`) inside a row with the setting's name and its effect, instead of a lone checkbox.
- **Statuses** are `ui-badge`s:
  - Ready / Test mode / Not set up for providers;
  - On / Off;
  - In use / Retired;
  - Active / Off / Locked;
  - Built-in;
  - Version n.

**Settings that failed to load no longer offer Save.** This is the most important fix of the phase. It applies to Customer Portal, Assistant, Documents, Website Enquiries, Automations, Accounting, Cancellation Policy, Business Profile, Privacy, Getting Set Up and Standard Checklist (Phase 09).
- **Before:** when the first load failed, these pages showed the form's defaults, or an empty policy, with a working Save button. One click would have overwritten the venue's real settings with defaults.
- **Now:** each shows "could not be loaded … so nothing can be saved over them by mistake" with **Try again**, and no form. **Functionally verified** for Automations (`settings.spec`); **code-reviewed** for the others (the same change in each).

**Lists that failed to load now say so** instead of "No users found", "Nothing recorded yet", "No … yet" or "Nothing is past its time". This applies to Users, Roles, Access Log, Master Data, Rooms and the Privacy retention list.

**Danger confirmations** use the Phase 08 style (red confirm button plus a "Keep …" choice) for:
- deleting a user, which before had its colours reversed (a blue "Yes, proceed!" and a red Cancel);
- switching a user off;
- deleting a role, which had the same reversed colours;
- deleting a master-data entry;
- removing the details of past customers;
- switching off the calendar link, or making a new one.

### Each screen

| Screen | Changes |
|---|---|
| **Getting Set Up** | Two columns from 1200 px: the checklist, and a sticky "Parts you use". <br>Required steps are numbered, with a tick when done and "(done)" for screen readers. Optional steps have a dashed mark. The progress figure is larger. <br>Module switches are `ui-switch` rows. Their save error now shows beside their Save button; before, it replaced the whole page's message area. |
| **Business Profile** | Seven sections: Logo, Business, Contact, Tax, Document numbers, Quotes and holds, Bank details. <br>Helper text: legal or trade name, and the ranges (1–365 and 1–30 days). <br>A live example of the quote number. <br>A sticky Save bar with "Unsaved changes" (cleared on save). |
| **Master Data** | Tabs inside the card (they scroll sideways on a phone). <br>The heading shows "N in use · N retired". <br>Search over the loaded list when it has more than 6 entries. <br>Badges, and Edit / Retire / Delete named for their row (danger colour on Delete). A note explains Retire against Delete. <br>In the dialog, "In use" is a switch with its effect. |
| **Rooms** | The two rules are cards, and the slot order is shown as chips. <br>The table has a column each for Made of, Setup before and Clearing up after (it was one sentence). <br>In the dialog, parts are 44 px tiles with a count. Clashes and "fits" are notes. |
| **Cancellation Policy** | Steps as a two-column table with headings (labels stay for screen readers and phones). <br>An empty state explains what happens with no policy. <br>"As the customer reads it" is shown as a stepped list. The error sits beside "Save policy". |
| **Privacy** | **Notice:** a Version n badge, a "Standard wording" badge, and help that a changed notice makes a new version. <br>**Retention periods:** their ranges are stated. <br>**The list:** a warning note says every row starts chosen and what removal takes. That repeats the wording of the existing confirmation. |
| **Import** | Three numbered steps: what to import (a segmented control), prepare the file (template and columns), check then import (a file tile showing name and size). <br>The result card has a badge and a coloured edge (checked, not saved, imported). |
| **Customer Portal** | Two sections, an On switch, and online payment shown as Ready / Not set up. |
| **Documents & Email** | Email section with a provider badge (Ready / Test mode / Not set up). <br>Agreement section with a "Wait for the signature" switch, a character count, placeholders as chips, and the lawyer note as a warning. |
| **Website Enquiries** | Three sections; venues are 44 px tiles with "n of m". <br>"Put it on your website" has labelled fields. <br>Save is now the form's submit button; the behaviour is the same. |
| **Automations** | Two groups: new enquiries, and reminders to customers. <br>Switches; number fields show an "Off" badge at 0 and state their range. <br>The messages-off note is a warning. The `role="alert"` error stays beside Save. |
| **Accounting & Calendar** | Tally accounts in three sections: company and sales, GST (three side by side), and where money lands (the default bank account plus a table of payment modes). <br>Retired modes have a badge. <br>The calendar link has an On / Off badge and a note that a new link stops the old one (as the confirmation says). |
| **Assistant Settings** | Three sections. The provider is shown as a badge; house style has a character count. <br>"What leaves the system" is a note. <br>Last 30 days is a four-figure stats strip. |
| **Users** | **The table no longer cuts off its last column at 1440 px.** Before, "Options" was cut off. Email now sits under the name, and "created by" under the date. <br>New Status column (Active / Off / Locked) and a filter: All n / Active n / Switched off n. <br>The search box has an icon, and there are empty states for no users and no matches. Delete in the row menu is red. <br>**User dialog:** a required mark, "Choose a role", and help on the password (8 characters; leave blank to keep). <br>**Access dialog:** column headings (Permission / The role gives / For this person), and a highlight on each permission set differently from the role. |
| **Roles** | An intro note, a Built-in badge, a People count (or "None"), and a red Delete. <br>**Role editor:** "N selected" chip, "n of m" per group, a note on "Only their own", and a weight on held permissions. <br>**Standard roles:** an "Already exists" badge. |
| **Access Log** | A segmented filter and a note that entries cannot be changed. <br>Action badges: red for locked / deleted / switched-off users; blue for role and permission changes and new users. <br>A pager with "Showing 1–50 of 399"; Previous and Next are locked while loading. <br>Its stylesheet is now attached; it had none. |

## 5. Components

| Kind | Items |
|---|---|
| **Reused** | `app-page-header`, `app-empty-state` (with its projected Try again button), `ui-card`, `ui-stats`, `ui-badge`, `ui-note`, `ui-seg`, `ui-switch`, `ui-formgrid`, `ui-field`, `ui-err`, `ui-help`, `ui-req`, `ui-table`, `ui-actions-cell`, `ui-td-stack`, `ui-pager`, `ui-tabs`, `ui-menu`, `ui-modal-*`, `ui-swal-danger`, `ui-btn-danger-text`, `ui-sr-only` |
| **Created** | `SettingsNavComponent` (`usermodule/settings-nav`), and the `.ui-set` and `.ui-setnav` CSS patterns in `luxe/components.css` (documented in the file) |

## 6. Files changed

- **Sign-in:** `auth/login/login.component.{html,scss,ts}`.
- **Skin switch:** `shared/services/prototype-skin.service.ts`, which turns the design system on for `/auth`.
- **Design system:** `assets/ui/luxe/components.css`, with `.ui-set` and `.ui-setnav` added.
- **New component:** `usermodule/settings-nav/settings-nav.component.ts`, declared in `usermodule.module.ts`.
- **Settings screens:** `usermodule/{setup-checklist, business-settings, master-data, rooms, cancellation-settings, privacy-settings, data-import, portal-settings, documents-settings, public-enquiry-settings, automation-settings, accounting-settings, assistant-settings, users, roles, audit}/*`. Access Log gets a new `audit.component.scss`.
- **Strip only:** `usermodule/{rate-card, pricing, specialdates, checklist-settings}/*.html`.
- **Tests:** `e2e-pw/settings.spec.ts` (new, 4 tests).
- **Screenshots:** `ui-review/phase-10/{before,after}/*.jpg`.
- **Docs:** `VENEXA_UI_UX_PROGRESS.md`.

TypeScript changes are limited to UI state:
- `failed` / `load()` / Try again;
- filters and counts;
- the Users status filter;
- the Master Data search;
- `seats`-style getters (Rooms `partsText`, `slotText`; Roles `groupCount`; Audit `tone`, `firstShown`);
- dirty markers;
- danger confirmation options;
- the sign-in `busy` flag and `showNew`.

No service call, request body or validator was changed.

## 7. Functionality preserved

Every field, ID, form control, button label the tests use, and service call is kept. This is **functionally verified** by the full e2e suite (§10). These tests drive the screens:

| Spec | What it covers |
|---|---|
| `flows` | Sign-in with a wrong and then the right password; session renewal |
| `people` | Forgot password; handover, switch off and switch on on Users; the cancellation policy |
| `setup` | Checklist counts, menu order, module switches |
| `roles` | Standard roles, new role from a template; every template role opening every page in its menu |
| `automations` | Range error, save |
| `branding` | Logo upload, refusal, removal |
| `import` | Rate card and bookings |
| `privacy` | Notice versioning, retention range error |
| `pages`, `a11y` | Every menu page at desktop and phone width, contrast and focus in both themes |

## 8. API observations (no changes made)

- **Sign-in identifier:** sign-in accepts a username or an email. The page now says so.
- **Password rule:** the API enforces only "at least 8 characters" on reset. The user dialog has the same minimum. No stronger rules are shown, because none exist.
- **Error pop-ups:** these services do not skip the global error pop-up when the page fails to load: `AutomationsService`, `PortalService.settings`, `AccountingService`, `BillingService.business` and the other settings services. A failed load therefore shows the global pop-up as well as the page's own message. Making them skip it means changing shared services, so it was left alone (as with F8 in Phase 08).
- **Privacy list:** every past-retention row starts chosen for removal. That is existing behaviour; the page now says so plainly above the list.
- **Users:** the Users list is not paged, so search and the status filter work over the full list on the client.

## 9. Responsive and accessibility

**Functionally verified** (scripted, review stack, test data):

| Sweep | Views | Overflow | Failed calls | Script / console errors |
|---|---|---|---|---|
| 23 screens × 1440 / 1280 / 1024 / 768 / 390 / 360, light | 138 | 0 | 0 | 0 |
| 23 screens × 1440 / 390, dark | 46 | 0 | 0 | 0 |
| 6 dialogs (user edit, Access, new role, standard roles, master-data entry, room) × 1440 / 390, light and dark | 24 | n/a | 0 | 0 |

Screenshots were opened for every screen at 1440 and 390, and for the dialogs. Fixed after review:
- on a phone, Getting Set Up's step number sat on its own line;
- the Business Profile sticky bar needed a top shadow.

**Accessibility** (**implemented**; contrast and focus **functionally verified** only through `a11y.spec` on the menu pages):
- **Switches:** `role="switch"` inside a `<label>` that names the setting and its effect.
- **Choice groups:** the venue and parts groups are `<fieldset>` and `<legend>` with counts.
- **Named buttons:** row actions say which row ("Edit Main hall", "Delete Ball Room", "Remove step 2").
- **Errors and notes:** errors keep `role="alert"`; notes use `role="status"`.
- **Touch targets:** the reset password show button, venue and part tiles, and the sign-in "back" link are at least 40–44 px.
- **Colour:** the status inks are used for coloured text.
- **Not done:** no screen-reader audit was run.

## 10. Tests, build and lint

| Check | Result |
|---|---|
| `e2e-pw/settings.spec.ts` (new) | **4 / 4 passed** on the review stack: <br>1. **Sign-in:** on the design system; show / hide password; "Step 1 of 2" and back. <br>2. **Related-settings strip:** `aria-current` and moving to another screen. <br>3. **Failed load:** automations offers no Save, then Try again loads it. <br>4. **Users:** the status filter, and Delete asks with the danger button, then Keep them. |
| Existing settings specs on the review stack | Started, then **stopped by me after 22 minutes**. The output was buffered, so the progress could not be read, and the full suite below covers the same tests. **No result is claimed from that run.** |
| Full e2e suite on a fresh database (`run-e2e.ps1`), after all changes | **151 / 151 passed** (10.4 min): the 147 earlier tests, which cover every sign-in and settings flow in §7, plus the 4 new ones |
| Production build | **Passed**, no warnings. Built to check compilation; not served. |
| ESLint, the 18 changed TypeScript files against the same files at the last commit | 89 → **90**. The one extra is `prefer-standalone` on the new `SettingsNavComponent`, which follows the module convention every component here uses. The one finding the new code added at first (an unused constructor parameter in the login component) was fixed by switching to `inject()`. |
| Unit tests | None exist for these components (`ng test` runs the theme's scaffolding only). |

## 11. Remaining issues (prioritised)

1. **Double error on a failed load.** A failed load also shows the global error pop-up, because these settings services do not skip it. Fixing it means changing shared services: **needs approval** (the same family as F8).
2. **No leave-page warning.** Unsaved changes are marked (Business Profile, and the Phase 09 pages) but nothing warns before leaving the page (I18).
3. **Wrong password is a pop-up.** A wrong password still uses a pop-up rather than a message on the form. It was kept because `flows.spec` and the existing behaviour rely on it; changing it is a product decision.
4. **Two pages keep their earlier-phase design.** Rate Card and Packages & Seasons (Phase 08) and Special Dates (Phase 07) got only the strip. They do not use the new `.ui-set` sections, because they are lists and calendars, not forms.
5. **No screen-reader pass** on the dialogs: the Access dialog has many selects.
6. **Not tested:** the "Remove details of N chosen" action and the calendar-link actions were not exercised this phase. **Code-reviewed** only.

## 12. Deferred improvements

- A Settings landing page that lists the five groups. Getting Set Up already does most of this; a landing page would need a new route.
- A leave-page guard for unsaved changes.
- Showing a wrong password on the form (product decision; test change).
- Paging the Users list (API).
- Self-service "change my password" for a signed-in person: no such screen exists, and it would need its own API call.

## 13. Scores (honest, out of 10)

| Area | Before | After | Note |
|---|---|---|---|
| Authentication UI | 4 | 8 | On brand, clear steps, loading states; the wrong password is still a pop-up |
| Settings UI | 5 | 8 | One section pattern throughout; three list pages keep their earlier design |
| Information architecture | 5 | 7 | Groups via the strip; the menu itself is still one long Settings list, by an earlier decision |
| Form UX | 5 | 8 | Effects stated beside each setting, ranges given, errors beside Save, dirty marker on the longest form |
| Visual consistency | 5 | 8.5 | Same badges, switches, notes and danger confirmations as Phases 06–09 |
| Responsive design | 6 | 8 | 208 views with no overflow; the Users table fixed |
| Accessibility | 6 | 7.5 | Named switches and row actions, fieldsets; no screen-reader audit |
| Functional reliability | 6 | 8 | Same calls; the save-defaults-over-real-settings hazard is closed on 11 pages |

**Status:** COMPLETED, pending owner approval. Business Reports, Customer Portal, Public Enquiry and the final QA are **not started**.
