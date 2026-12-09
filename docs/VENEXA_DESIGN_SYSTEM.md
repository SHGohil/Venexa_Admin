# Venexa design system: "Luxury First"

*Phase 02 · 03 Dec 2026 · Deep Teal × Sand × Champagne · default appearance: light.*
*Tokens: `VENEXA_DESIGN_TOKENS.md` · Components: `VENEXA_COMPONENT_STANDARDS.md` · Validation: `VENEXA_DESIGN_SYSTEM_VALIDATION.md` · Live style guide: `/assets/ui/preview.html`.*

## 1. What it should feel like

A professional tool for banquet and convention venues that carries the calm of a good hotel: **trust, clarity, operational confidence**. Luxury comes from restraint (warm sand, a single deep brand colour, fine champagne details, precise typography and spacing), not from gold, gradients or ornament.

| Principle | In practice |
|---|---|
| **Teal leads, champagne whispers** | Deep Teal for navigation, primary actions and one anchor card per row. Champagne only for hairlines, the active-nav bar, lozenges and icon accents on teal. Never champagne text or buttons. |
| **Warmth over clinical** | Sand page, white surfaces, teal-tinted soft shadows. No pure grey UI, no generic "green product" look: teal is used sparingly against warm neutrals. |
| **Information first** | 14px body, 40px controls, 12px table rows, right-aligned tabular figures. Spacing groups content; it doesn't pad screens out. |
| **One editorial moment** | DM Serif Display appears once per hub page (the dashboard greeting). Headings are Manrope; everything you read or type is Inter. |
| **Status in words** | Every status is a word with a dot; errors are words with an icon. Colour never carries meaning alone. |
| **Quiet motion** | 150ms colour transitions on controls; motion is reserved for entrances, dropdowns, dialogs and data (Phase 03 builds the full motion system). |

## 2. Architecture

```
angular.json styles (in order)
  src/styles.scss                     vendor CSS (CDK overlay, ng-select)
  src/assets/ui/theme.css             classic design system (still used by routes not yet migrated)
  src/assets/ui/luxe/tokens.css       1. scales (:root) · 2. palette · 3. semantic tokens (:root.vx-luxe, light and dark)
  src/assets/ui/luxe/components.css   every ui-* component in the luxe look (html.vx-luxe …)
  src/assets/ui/luxe/shell.css        luxe sidebar and header
```

- **Restyle, don't duplicate.** The luxe layer restyles the existing `ui-*` classes that about 60 screens already use, and re-points theme.css's own token names. Screens change without their templates or logic changing.
- **Rollout switch:** `PrototypeSkinService` puts `vx-luxe` on `<html>` for routes that have moved: `/admin/dashboard`, `/admin/follow-ups`, `/admin/customers`, `/settings/business` (Phase 02). Every other route keeps the classic look until Phase 04 makes the system global.
- **Review switch:** add `?skin=luxe` to any page URL (e.g. `/#/admin/quotes?skin=luxe`) to see the whole app in the new design; `?skin=classic` turns it off. It only changes styling and is remembered in that browser.
- **Screens own layout only.** A screen's SCSS arranges its page (grid, order, widths) and reads tokens. Components and colours come from the system.

## 3. Brand application

| Element | Treatment |
|---|---|
| Page | Warm Sand `#F4F0E7` |
| Surfaces | White cards, radius 16, 1px `#E7E5DE` border, soft teal-tinted shadow |
| Primary action | Deep Teal button with a faint inner highlight; Rich Teal on hover |
| Navigation | Deep Teal sidebar, champagne active bar and icon, collapsible groups |
| Signature details | Champagne hairline fading into the border colour, with a 7px lozenge (the "Venexa divider"); diamond breadcrumb separators; champagne ring around the avatar |
| Anchor | One Deep Teal "feature" card per row (e.g. Total revenue) |
| Data | Teal primary series, champagne-bronze dashed secondary series |

## 4. Typography hierarchy

Page title 26 Manrope 700 → section/card title 19 Manrope 700 → form section 16 Manrope 700 → body 14 Inter → label 13 Inter 600 → help/caption 12 Inter → table header and kicker 11 Inter 600 caps. KPI values 36 Manrope 600, tabular. Display serif 44 (greeting only). Full table in `VENEXA_DESIGN_TOKENS.md` §3.

**Fonts** load from Google Fonts with `display=swap` and preconnect (the mechanism the app already used), with system fallbacks for each family (Segoe UI / system-ui / Roboto / Arial; Georgia for the serif). If Google is unreachable, the app stays fully readable in the fallbacks. Self-hosting would remove the external request but means downloading the font files into the repo, which needs your go-ahead.

## 5. Components (summary)

**Improved, existing classes and components:** buttons (secondary, primary, ghost, danger, sizes, icon, block, disabled, loading); inputs, selects, text areas, check boxes (incl. indeterminate); native date and time fields; search fields; ng-select; labels, required marks, help and error text; cards and card heads; KPI cards (redefined from the old dashboard classes); status badges (`app-status-badge` → dot pill); tags; avatars; tables (header band, alignment, row actions, phone cards); tabs; chips; dropdowns; CDK menus; dialogs; empty states (`app-empty-state`); skeletons; toasts; SweetAlert confirmations; the loading bar; chart text; page header (`app-page-header`, new optional `kicker`); breadcrumb.

**New in the system:** outline and danger-text buttons, radio, switch, file-button pattern, form sections and form actions, count pills, trend chips, segmented control, pager, row-action wrapper, tooltip (`data-tooltip`), **drawer** (`ModalService` size `'drawer'`) and `'sm'` dialog, opt-in destructive confirm (`ui-swal-danger`), notes, progress bar, status mix, ledger, summary strip, timeline with date tile, attention list, chart tooltip and keys, divider, kicker.

**Promoted from the prototype** (the `vx-*` copies were retired): panel, KPI, trend, status pill, date tile, timeline, attention, ledger, segmented control, bar, skeleton, chart tooltip. The dashboard now uses only `ui-*` classes and local layout.

## 6. Themes

- **Light is the default.** The existing theme switch (header button, stored in localStorage, OS fallback) is unchanged.
- **Dark** is a night-teal palette (page `#0D1A1B`, surfaces `#132426`, light-teal actions with dark text), not an inversion. It maps every semantic token, so inputs, dropdowns, dialogs, SweetAlert, toasts and charts follow.
- **Fixed during validation:** the token block first used `html.vx-luxe`, which lost to theme.css's dark selectors. Shared components fell back to the classic navy dark theme while the dashboard looked right. It is now `:root.vx-luxe`.

## 7. Accessibility

WCAG 2.2 AA throughout (measured pairs in the tokens doc §7). Small secondary text uses `#5E6966`, not the brief's `#727D79` (4.3:1 on white). Placeholders use `#6A7470` (4.8:1). Warning text uses an ink colour. Visible 2px focus on every control. Controls are 44px on touch screens. Status is shown as words, errors as words with an icon. Tooltips are never the only label. Dialogs and drawers keep the CDK focus trap, Esc, focus return and title-based naming. Reduced motion turns every animation off. `a11y.spec` checks contrast and focus on every menu page in both themes.

## 8. Design decisions (and why)

| Decision | Why |
|---|---|
| Restyle `ui-*` rather than a new component library | About 60 screens already use these classes; restyling changes them all without touching logic, and avoids two vocabularies |
| Card radius 16 (the prototype used 20) | The brief asks to avoid "excessive rounded cards"; 16 keeps the softness with a crisper, more architectural feel. Dialogs 18, controls 10. |
| 40px controls (44 on touch) | Enterprise density on desktop, touch targets on phones |
| 14px body text | The standard for dense operational SaaS; 16px kept for intro paragraphs |
| Secondary text `#5E6966` instead of `#727D79` | Contrast; `#727D79` stays for icons and large text |
| Native date and time pickers, branded | No new dependency; accessible and familiar on phones; 16 screens already use them |
| SweetAlert themed, not replaced | About 39 call sites and e2e hooks depend on it; one stylesheet gives it the dialog look |
| Destructive SweetAlert confirms opt in to red | Not every warning in the app is destructive; recolouring all of them would mislead |
| Drawer through the existing `ModalService` | Same accessibility guarantees as dialogs; one new size option |
| Tooltip as CSS (`data-tooltip`) | Lightweight, keyboard-visible, no dependency; never replaces `aria-label` |
| Toasts restyled only | `ToastService` has only `success()`; adding error or info channels is a behaviour change for a later phase |
| Customers' detail opens as a drawer | Demonstrates the drawer on real data and keeps the list visible beside the record; same template and behaviour |

## 9. Using the system on a new or migrated screen

1. Add the route to `PrototypeSkinService.Routes` (until Phase 04).
2. `<app-page-header kicker="Area" title="…" subtitle="…">` with the actions projected.
3. Content in `.ui-card` / `.ui-card.ui-panel`; one primary button per area.
4. Forms: `.ui-field` + label (+ `.ui-req`) + control + `.ui-help` / `.ui-err`; group with `.ui-form-section`; end with `.ui-form-actions`.
5. Tables: `.ui-table` with `data-label`s, `.ui-num` / `.ui-tabular`, `.ui-actions`, `.ui-pager`, `<app-empty-state>`, `ui-skeleton`.
6. Screen SCSS: layout only, tokens only; nest overrides under the screen's root class.
7. Check 1440 / 1280 / 1024 / 768 / 390 / 360 and dark; run `a11y`, `pages`, `roles` and the screen's own spec.

## 10. Not done in this phase

Motion system (Phase 03); the shell and system on every route (Phase 04); migrating the remaining ≈56 screens' layouts (Phases 05–10); toast tones; self-hosted fonts; retiring the classic theme and the old `ui-kpi`/`ui-hero` rules (Phase 11).
