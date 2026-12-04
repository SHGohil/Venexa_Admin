# Venexa design system: validation (Phase 02)

*03 Dec 2026. Everything below was run against the real Angular app (dev server, port 4300) with the isolated preview API (port 5097) and its throwaway database `VenexaPreview`, using real API data. No production build was opened in a browser. Screenshots: `prototype-review/phase02/` (59 files).*

## 1. Summary

| Check | Result |
|---|---|
| Compile: `ng build` and `ng build --configuration production` | ✅ both compile (global CSS 105 kB raw / 16.5 kB gzip) |
| ESLint on every changed TypeScript and template file | ✅ no new findings (same counts per rule as `HEAD`, compared in a separate git worktree) |
| e2e: `pages`, `a11y`, `roles`, `privacy`, `automations`, `branding`, `observability` (final run) | ✅ **101 / 101 passed** |
| e2e: earlier full run incl. `setup` and `flows` | 114 / 117 passed. The 3 failures were all fixed or explained (§4); `setup` and `flows` passed |
| `roles.spec` (failed 3/6 with the prototype: no `.ui-nav`) | ✅ passes |
| Accessibility (`a11y.spec`: contrast and focus on every menu page, keyboard behaviour) | ✅ **0 findings, light and dark** |
| Token contrast table (40 pairs, computed) | ✅ all text pairs used pass AA (see `VENEXA_DESIGN_TOKENS.md` §7) |
| Browser sweep: 4 screens × 6 widths + dark + shell states + classic page + review switch + restricted role (34 views) | ✅ no horizontal overflow, no console errors, no failed API calls |
| Interaction checks (both themes) | ✅ see §3 |

## 2. Screens validated

| Screen | Route | What it demonstrates | Widths checked | Dark |
|---|---|---|---|---|
| Dashboard | `/admin/dashboard` | Page background, KPI cards (feature card, count-up, trends, status mix), panels, segmented control, chart, timeline, attention list, ledger, table, status badges, skeletons | 1440 · 1280 · 1024 · 768 · 390 · 360 | ✅ |
| Follow-ups | `/admin/follow-ups` | Page header with kicker, tabs with counts, data table (tags, tabular dates, row actions, Overdue pill), pager, **dialogs** (Reschedule, Done) with date, select, text, textarea and check box, required mark, validation, **SweetAlert confirmation** | all six | ✅ |
| Customers | `/admin/customers` | Search field, clickable rows, right-aligned numbers, pager, **drawer** (details form, consent table, events table, danger-text action) | all six | ✅ |
| Business profile | `/settings/business` | Long form in sections, select, file-button upload, warning note, form footer | all six | ✅ |
| Style guide | `/assets/ui/preview.html` | Every token and component, all states | 1280 (light, dark), 390 | ✅ |
| Classic page (control) | `/admin/calendar` | Unmigrated pages keep the classic look | 1440 | n/a |
| Review switch | `/admin/quotes?skin=luxe` | Any page can be previewed in the new system | 1440 | n/a |
| Restricted role | `e2e_seller` on dashboard and Follow-ups (390) | Permission-gated sections, no refused calls | 1440, 390 | n/a |

The dashboard was compared with the approved prototype screenshot: same composition, typography, colour and data. Differences: card radius is 16 instead of 20 (§5 of the design-system doc), and it is now built entirely from shared classes.

## 3. Interaction checks (Playwright, light and dark)

| Interaction | Result |
|---|---|
| Follow-ups tabs (Overdue / Today) switch and load | ✅ |
| Reschedule dialog: clearing the required date then leaving it sets `aria-invalid="true"` and the red border | ✅ |
| Esc closes the dialog | ✅ |
| Done dialog: ticking "Plan the next follow-up" reveals the date, select and text fields | ✅ |
| Delete: the SweetAlert confirmation shows in the system look; **Cancel deletes nothing** (row count unchanged) | ✅ |
| Keyboard focus on table actions: visible 2px ring | ✅ |
| Customers search filters through the API | ✅ |
| Customer row opens the **drawer** docked right, full height (560 × 900 at 1440; full width at 390) | ✅ |
| New customer: touching Name then leaving it shows "Name is required." with an icon and the red field | ✅ |
| Header Help menu opens and closes (click, Esc) | ✅ |
| Theme button tooltip on hover (after 250ms) | ✅ |
| `privacy.spec` (e2e): drawer → consent table → download → SweetAlert input over the drawer → confirm → toast | ✅ |

## 4. Issues found during validation, and what was done

| # | Found | Cause | Fix |
|---|---|---|---|
| 1 | Total revenue feature card rendered white with invisible text | `.ui-kpi` (white) had the same specificity as `.ui-card-feature` and came later | Feature selector raised (`.ui-kpi.ui-card-feature`) |
| 2 | **Dark mode showed the classic navy theme** on the new components | The token block `html.vx-luxe` (0,1,1) lost to theme.css's `:root[data-theme=dark]` (0,2,0); the prototype hid it by using `--vx-*` directly | Token block is now `:root.vx-luxe` |
| 3 | Table dates wrapped ("12 Dec / 2026") | No-wrap missing | `td.ui-tabular` and `td.ui-num` never wrap |
| 4 | Row actions stacked vertically on phones | The classic mobile rule turned the cell into a squeezed flex row | `td.ui-actions-cell` is a block on phones; actions share one row |
| 5 | Placeholder text 3.9:1 | Token too light | `#6A7470` (4.8:1) |
| 6 | Page-header kicker 4.48:1 on sand | Only checked on white | `#806339` (4.9:1 on sand) |
| 7 | Dark: white on the light-red count pills, 2.6:1 | White text on dark-mode red | `--on-status` is dark in dark mode; pills, bell count, danger buttons use it |
| 8 | Payments and Invoices badge text below AA (`#d97706` on `#eef4ff`…) | **Pre-existing** classic styles using raw status colours as text (against `CLAUDE.md`); surfaced by the preview's part-paid bookings | Switched to the `-ink` tokens (colour-only, 6 lines) |
| 9 | Greeting wrapped onto 3 lines at 1024px; header breadcrumb wrapped | The ledger and sidebar compete for width | Welcome stacks below 1180px; breadcrumb never wraps and drops the root below 1100px |
| 10 | New Enquiry keyboard test: `POST /Events → 400 Venue already booked` | **Test data**: the reused preview DB already had that slot from an earlier run (`run-e2e.ps1` normally starts from a fresh copy) | None needed; passed on re-run |

## 5. Responsive results

| Width | Dashboard | Follow-ups | Customers | Business |
|---|---|---|---|---|
| 1440 | Two columns + full-width table | Full table, actions in a row | Full table | Two-column form, 980px card |
| 1280 | KPIs 2 × 2; status under event text | ✅ | ✅ | ✅ |
| 1024 | Welcome stacked; columns stack below 1100 (attention → upcoming → revenue → utilisation) | ✅ | ✅ | ✅ |
| 768 | Drawer navigation; stacked | Table → cards | Table → cards | ✅ |
| 390 | 2 × 2 KPIs, CTA buttons side by side | Cards with actions in one row | Cards; drawer full width | One-column form |
| 360 | ✅ | ✅ | ✅ | ✅ |

Overflow at every width: 0px (the style guide has a 2px demo-only overflow from a static SweetAlert sample).

## 6. Accessibility findings

- Contrast: every text token pair used passes AA in both themes. The brief's `#727D79` and champagne are kept out of small text by design.
- Focus: 2px outline on every control (Rich Teal on light, champagne-light on the sidebar), checked by `a11y.spec` on every menu page.
- Forms: labels tied to inputs, required marks match the validators, errors are text with an icon, and `aria-invalid` / `aria-describedby` come from the existing directive.
- Status: always a word (badges, Overdue pill), never colour alone.
- Dialogs and drawer: CDK focus trap, Esc, focus return, named by title. The drawer is the same dialog.
- Tooltips supplement `aria-label`; they are hidden on touch screens.
- Reduced motion: all animations and transitions off.
- **Not tested:** a real screen reader (NVDA / VoiceOver) or a physical phone.

## 7. Not verified / limits of this validation

- `run-e2e.ps1` (the full suite on a fresh database) was not run: ports 4200 and 5096 are used by your other dev server and your own Venexa API. The specs were run against the isolated preview stack instead. Remaining specs not run in this phase: `credit`, `documents`, `pricing`, `people`, `postpone`, `import`, `sharing`, `perf`. None of their screens are in the new skin, but they do share `theme.css` (2 added lines) and `ModalService` (additive).
- Fonts load from Google Fonts. Offline behaviour was not tested beyond the declared fallbacks.
- Screenshots show test records ("E2E …") created by the e2e runs in the throwaway database.
