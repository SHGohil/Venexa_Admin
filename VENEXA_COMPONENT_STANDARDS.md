# Venexa component standards

*Phase 02 · 03 Dec 2026 · Styles: `src/assets/ui/luxe/components.css` (shell: `shell.css`). Live examples: `/assets/ui/preview.html` (style guide, light and dark toggle).*

## 0. Rules for every component

1. **One vocabulary:** `ui-*` classes. Don't invent per-screen copies. A pattern needed on a second screen moves into `components.css`.
2. **Tokens only** in screen SCSS (no hex). Page layout stays in the screen; the look comes from the system.
3. **States:** every interactive element defines default, hover, focus-visible (2px Rich Teal outline), active, disabled, and loading or error where relevant.
4. **Keep the hooks:** `.ui-nav`, `.ui-skeleton`, `.ui-err`, `.ui-field`, `.ui-empty`, `.ui-modal-*`, `.swal2-*`, `.toast-item`, `role="tablist"` + `ui-active`/`ui-on`, `.ui-dd > button`, `uiKeyClick`. The e2e specs and the accessibility directives depend on them.
5. **Status is never colour alone:** a word with a dot (badges), an icon plus words (errors), shapes on the calendar.
6. **Density:** 40px controls, 12px table cell padding, 14px body. Operational screens show information first; whitespace is for grouping, not decoration.
7. **Specificity:** shared rules are `html.vx-luxe .ui-x` (0,2,1). A screen that overrides one must nest under its own root (e.g. `.db .db-kpi`), or the shared rule wins.

---

## 1. Buttons: `.ui-btn`

| Variant | Class | Use |
|---|---|---|
| Secondary (default) | `ui-btn` | Most actions: Cancel, Previous, Reschedule |
| Primary | `ui-btn ui-btn-primary` | **One per area**: Save, Create enquiry, Done |
| Outline | `ui-btn ui-btn-outline` | Secondary emphasis in brand colour (e.g. "View all" as a button) |
| Text | `ui-btn ui-btn-ghost` | Low emphasis, toolbars, icon buttons |
| Danger | `ui-btn ui-btn-danger` | Destructive confirmation with words ("Delete booking") |
| Danger text | `ui-btn ui-btn-danger-text` | Destructive row action ("Delete", "Remove their details…") |
| Sizes | `ui-btn-sm` (32) · default (40) · `ui-btn-lg` (44) · `ui-btn-block` | |
| Icon | `ui-btn ui-btn-ghost ui-btn-icon` + **`aria-label`** (+ `data-tooltip`) | |

States: hover (tint, border), active (pressed fill), focus-visible (outline), disabled (`disabled` attribute: muted, no shadow), **loading:** `[aria-busy="true"]` plus `disabled` shows a spinner and keeps the label for screen readers. Group buttons with `.ui-btn-group`. Links styled as text use `.ui-link`.

## 2. Forms

```html
<div class="ui-field">
  <label for="x">Guest name <span class="ui-req" aria-hidden="true">*</span></label>
  <input id="x" class="ui-input" formControlName="name" placeholder="For example: Ananya Rao">
  <span class="ui-help">As it should appear on the quote.</span>
  @if (invalid) { <span class="ui-err">Name is required.</span> }
</div>
```

| Control | Markup | Notes |
|---|---|---|
| Text, email, tel, number | `input.ui-input` | 40px (44 on touch), radius 10, `--control-border` |
| Search | `input.ui-input[type=search]` | Magnifier icon built in; give it an `aria-label` |
| Date, time, month | `input.ui-input[type=date]` … | **Native picker**, branded (picker icon, tabular numerals). No date-picker library. |
| Select | `select.ui-select` | Custom chevron (light and dark); `ui-select-sm` for filters |
| Multi-select | `ng-select` | Themed to tokens |
| Text area | `textarea.ui-textarea` | min 96px, vertical resize |
| Check box | `input.ui-check-input` + `label.ui-check-label` inside `.ui-check` | Supports `:indeterminate` |
| Radio | `input.ui-radio-input` inside `.ui-check` | |
| Switch | `input[type=checkbox].ui-switch[role=switch]` inside `.ui-check` | For on/off settings that apply at once or on Save |
| File | `<label class="ui-btn" for="f">` + `input.ui-file` | The real input stays reachable for keyboards and tests |

- **Required:** `<span class="ui-req" aria-hidden="true">*</span>` in the label, *and* `Validators.required` on the control. The marker only shows what the form already enforces.
- **Errors:** `.ui-err` text under the field, with an icon prefix and error ink. `UiFieldA11yDirective` adds `aria-invalid` and `aria-describedby` once touched, and the control then gets a red border with a soft ring. Messages say what to do ("Enter a 10-digit mobile number").
- **Read only / disabled:** `[readonly]` gives a dashed edge on a hover fill; `disabled` gives muted text and a not-allowed cursor.
- **Layout:** `.ui-formgrid` (2 columns, 1 at ≤600px; `.ui-wide` spans). Group long forms into `.ui-form-section` (title + help), and end with `.ui-form-actions` (right-aligned, primary last).
- **Placeholders** are examples, never labels.

## 3. Status, tags and counts

| Pattern | Markup | Rule |
|---|---|---|
| Booking status | `<app-status-badge [eventStatusId]>` (renders `.ui-badge.ui-<status>`) | Neutral pill, coloured dot with halo, the word always shown |
| Other states | `.ui-badge.ui-lost` "Overdue", `.ui-badge.ui-neutral` … | Same look |
| Tag | `.ui-tag` (neutral), `.ui-tag.ui-tag-brand` | Categories: contact type, module |
| Count | `.ui-count-pill`, `.ui-count-pill.ui-alert` | Tab and menu counts; tabular numerals |
| Trend | `.ui-trend.ui-up / .ui-down / .ui-warn / .ui-flat` | ▲/▼ glyph plus words ("6% Nov vs Oct") |
| Avatar | `.ui-avatar` (32), `.ui-avatar-lg` (40) | Initials, soft teal |

## 4. Cards and KPI

| Pattern | Markup |
|---|---|
| Card | `.ui-card` (radius 16, border, `shadow-xs`) · `.ui-card-head` (rule under it) · `.ui-card-pad` · `.ui-card-foot` |
| Panel (dashboard look) | `.ui-card.ui-panel` with `<header class="ui-card-head"><div><span class="ui-kicker">Area</span><h2>Title</h2></div>…actions</header>`: no rule, head aligned bottom |
| Clickable card | `a.ui-card` or `.ui-card.ui-clickable` (hover: border tint and `shadow-sm`) |
| Feature card | `.ui-card-feature`: Deep Teal, champagne icon. **At most one per row.** |
| KPI | `.ui-kpi` > `.ui-kpi-top` (`.ui-kpi-label` + `.ui-kpi-ico`) + `.ui-kpi-value` (+ `[appCountUp]`) + trend or `.ui-mix` + `.ui-kpi-foot`. Link KPIs (`a.ui-kpi`) lift 2px on hover. Give the link an `aria-label` with the exact figure, and mark the animated value `aria-hidden`. |
| Ledger | `dl.ui-ledger > .ui-ledger-item (dt, dd)`, `.ui-alert` for a figure that needs action |
| Summary strip | `dl.ui-stats` (figures divided by hairlines; `.ui-key` swatches act as a legend) |

## 5. Tables

```html
<div class="ui-table-wrap"><table class="ui-table">
  <thead><tr><th>Customer</th><th class="ui-num">Amount</th><th><span class="ui-sr-only">Actions</span></th></tr></thead>
  <tbody><tr>
    <td data-label="Customer"><b>Name</b><div class="ui-small ui-faint">phone</div></td>
    <td data-label="Amount" class="ui-num">₹4,12,500</td>
    <td class="ui-actions-cell"><div class="ui-actions">…buttons…</div></td>
  </tr></tbody>
</table></div>
```

- Header band on `--hover`, 11px caps; 12px × 16px cells; soft row dividers; hover row tint; the first and last cells align with the card padding.
- **Alignment:** numbers and money right (`.ui-num`); dates and amounts `.ui-tabular`, which never wraps.
- **Row actions:** always in `.ui-actions` inside the cell (a flex `<td>` breaks the row dividers). Primary action first; the destructive one last as `ui-btn-danger-text`. A long action list goes in the CDK menu (`.ui-menu`, `.ui-menu-item`, `.ui-menu-item.ui-danger`, `.ui-menu-sep`).
- Clickable rows: `tr.ui-clickable[tabindex=0][uiKeyClick]`. Selected: `tr.ui-selected`.
- **Phones (≤700px):** each row becomes a card. Every cell needs `data-label`; action cells don't. A cell holding long text (a message, a note) adds `ui-td-stack`, which puts its label above the value instead of beside it.
- **Empty:** `<app-empty-state>` in a full-width cell (a different message for "no matches" and "nothing yet"); loading: `ui-skeleton`.
- **Pagination:** `nav.ui-pager[aria-label="Pages"]` > `.ui-pager-info` ("Page 2 of 7") + `.ui-pager-btns` (Previous / Next, disabled at the ends).

## 6. Tabs, segmented control, chips

- **Page tabs:** `div.ui-tabs[role=tablist] > button.ui-tab[role=tab]` with `.ui-active`, and an optional `.ui-count-pill` inside. `UiTabsDirective` adds the arrow keys and `aria-selected`.
- **Segmented control** (ranges, view switches): `div.ui-seg[role=group][aria-label] > button[aria-pressed]`.
- **Filter chips:** `button.ui-chip` with `.ui-on`.

## 7. Overlays

| Pattern | How | Standard |
|---|---|---|
| Dialog | `ModalService.open(tpl, { size: 'sm' \| 'md' \| 'lg' \| 'xl' })` | `.ui-modal-head` (title `h6.ui-modal-title`, `.ui-modal-x` with `aria-label="Close"`), `.ui-modal-body`, `.ui-modal-foot` (Cancel, then primary). Radius 18, scrim blur, 220ms entrance. The title names the dialog for screen readers. |
| **Drawer** | `ModalService.open(tpl, { size: 'drawer' })` | Same template and behaviour (focus trap, Esc, backdrop, restore focus), docked right at full height, max 560px, full width on phones. Use it for record details and long forms that keep the list in context (Customers). |
| Confirmation and alert | SweetAlert2 (`Swal.fire`) | Themed globally: dialog look, teal confirm, quiet cancel. **Destructive:** add `customClass: { confirmButton: 'ui-swal-danger' }` for a red confirm. |
| Toast | `ToastService.success(title, text)` | Dark pill at the top centre, 180ms entrance; for non-blocking success only. Errors stay in SweetAlert or inline. |
| Dropdown | `.ui-dd > button + .ui-dd-panel` | Click or tap, Esc, outside click (`UiDropdownDirective`); 180ms pop |
| Row menu | CDK menu with `.ui-menu` | |
| Tooltip | `data-tooltip="…"` (+ `data-tooltip-pos="left"`) on an element that **also** has an accessible name | Shows on hover and keyboard focus after 250ms; hidden on touch devices. A supplement, never the only label. |

## 8. Feedback and empty states

- **Skeletons:** `.ui-skeleton` (sand shimmer; `ui-sk-line`, `ui-sk-title`, `ui-w60`). Always this class: the e2e "loaded" check waits for it to disappear.
- **Empty state:** `<app-empty-state icon title text>` plus an optional projected action.
- **Notes:** `.ui-note`, `.ui-note.ui-warn`, `.ui-note.ui-danger` for inline explanations (e.g. "Choose your state first").
- **Progress:** `div.ui-bar[role=progressbar][aria-valuenow…] > i[style.width.%]`; status mix `.ui-mix > i.ui-open…`.

## 9. Navigation pieces

- **Page header:** `<app-page-header kicker="Sales" title="Follow-ups" subtitle="…">` with actions projected to the right. The kicker names the menu area.
- **Breadcrumb:** `nav.ui-breadcrumb[aria-label=Breadcrumb] > ol > li` (+ `aria-current="page"`); champagne diamond separators.
- **Kicker:** `.ui-kicker` (11px caps, champagne-ink) above a title.
- **Divider:** `hr.ui-divider` (champagne-to-border hairline with a lozenge), at most once per page.

## 10. Data display patterns

Timeline row with a date tile (`ul.ui-timeline > li`, `.ui-date` / `.ui-date.ui-today`), attention list (`ul.ui-attn > a.ui-attn-item.ui-tone-error|warning|info`), chart tooltip (`.ui-chart-tip*`), legend keys (`.ui-key`, `.ui-key-dash`). Charts read `--chart-1`, `--chart-2`, `--chart-grid` and `--chart-text` at runtime (see `DashboardComponent.token()`), so dark mode needs no extra code.

## 11. Typography usage

| Element | Use |
|---|---|
| `h1` | Page title (via `app-page-header`) |
| `h2` | Card or panel title |
| `h3` / `h4` | Form section titles |
| `.ui-display` / `--type-display` | One editorial moment per hub page (the dashboard greeting). Nowhere else. |
| Labels, buttons, tables | Inter (see tokens) |
| Figures | Manrope, tabular |
