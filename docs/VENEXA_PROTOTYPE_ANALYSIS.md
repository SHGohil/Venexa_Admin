# Venexa: approved prototype analysis

*Phase 01 audit · 03 Dec 2026 · reference for every later phase. Read with `VENEXA_DASHBOARD_PROTOTYPE_REVIEW.md` and the screenshots in `prototype-review/screenshots/`.*

This document records the approved prototype **as built**, so later phases copy it rather than reinvent it. Where the prototype has a defect or a shortcut that must not spread, it is called out in §12.

---

## 1. Where the prototype lives

| Piece | File | Notes |
|---|---|---|
| Skin stylesheet | `src/assets/ui/luxe.css` (≈300 lines) | All rules scoped under `html.vx-luxe`. Holds the tokens, the shell (sidebar, header), dropdowns, dialogs, the chart tooltip and the motion keyframes. |
| Skin switch | `src/app/shared/services/prototype-skin.service.ts` | Sets `vx-luxe` on `<html>` when the route is in `Routes` (today only `/admin/dashboard`). |
| Dashboard | `components/apps/admin/dashboard/dashboard.component.{ts,html,scss}` | Page layout and dashboard-specific patterns. The SCSS reads only `--vx-*` and theme tokens, apart from 5 hex values (§12). |
| Count-up | `components/apps/admin/dashboard/count-up.directive.ts` | `[appCountUp]` with `vxFormat="int"`, `"inr"`, `"inr-compact"` or `"pct"`. Also exports `formatValue()`, the ₹ lakh/crore formatter. |
| Sidebar | `shared/components/sidebar/sidebar.component.{ts,html}` | `@if (skin.active())`: luxe variant (`.vx-side`). `@else`: classic (`.ui-sidebar .ui-nav`). |
| Header | `shared/components/header/header.component.{ts,html}` | On the luxe route it adds a breadcrumb (`.vx-crumbs`) and a Help menu (`.vx-help`), and puts `.vx-top` on the bar. |
| Brand | `src/assets/brand/venexa-mark-luxe.svg` | **Placeholder** mark. |
| Fonts | `src/index.html` | Manrope, Inter and DM Serif Display, added to the Google Fonts link. |
| Global styles order | `angular.json` | `styles.scss` → `theme.css` → `luxe.css`. |
| Temporary only | `angular.json` `preview` config, `src/environments/environment.preview.ts` | Points the dev server at the isolated preview API. **Not part of the design; remove.** |

**Status:** approved visually by the owner; **not committed** to git.

## 2. Layout structure

```
┌ sidebar 252px (Deep Teal) ┬ header 68px (sand, translucent, blur) ─────────────────────────┐
│ brand mark + wordmark     │ ☰  Venexa ◇ Dashboard         [Find a page… Ctrl K] ☾ ? 🔔 (SU)│
│ ─ champagne hairline ─    ├──────────────────────────────────────────────────────────────────┤
│ Dashboard (active: bar)   │ content: max-width 1480px, padding 32px 40px 56px               │
│ BOOKINGS ˅  (collapsible) │  ┌ welcome (no card) ─────────────────────┐ ┌ today ledger ┐    │
│   …items                  │  └───────── hairline + champagne lozenge ──┴──────────────┘    │
│ SALES ›                   │  [KPI][KPI][KPI★ teal][KPI]   ← equal columns, 1 anchor        │
│ FINANCE › SETTINGS ›      │  ┌ col 1.7fr ─────────────┐ ┌ col 1fr ─────────────┐           │
│ ADMIN ›                   │  │ Revenue (chart)        │ │ Upcoming events      │           │
│                           │  │ Needs attention        │ │ Venue utilisation    │           │
│ ── user footer ──         │  └────────────────────────┘ └──────────────────────┘           │
│ (SU) Surya · Admin        │  ┌ full width: Recent enquiries & follow-ups (table) ┐          │
└───────────────────────────┴──────────────────────────────────────────────────────────────────┘
```

- **Page rhythm:** sections 28px apart (`gap: 1.75rem`), rows and columns 24px (`1.5rem`), the KPI row 20px (`1.25rem`).
- **Two-column body** with independent column stacks (`.vx-row > .vx-col`), so heights balance without stretching cards.
- **Stacked order on small screens** (≤1100px) changes by importance: Needs attention → Upcoming → Revenue → Utilisation, then the table.

## 3. Sidebar (`.vx-side`)

| Aspect | Value |
|---|---|
| Width | 252px; phone drawer 280px; collapsed rail = theme's 76px |
| Surface | `background-color: #174B50` with a subtle vertical tonal gradient (`#194F54 → #174B50 → #143F43`); none in dark mode |
| Brand | 40px mark (radius 11, shadow) + "Venexa" (Manrope 700, 18px) + "VENUE MANAGEMENT" (10px, 0.16em tracking, `#A9BEBF`) |
| Divider | 1px champagne hairline fading out under the brand (the "Venexa divider") |
| Item | 38px min height, radius 10, 18px icon (stroke 1.75), Inter 500 14px, text `rgba(255,255,255,.76)` |
| Hover | `rgba(255,255,255,.06)` background, white text, 150ms |
| Active | `rgba(255,255,255,.10)` + inset hairline, white 600, **champagne icon**, **3px champagne bar** at the left edge |
| Groups | NavService headings as collapsible buttons (11px caps, 0.14em, `#A9BEBF`, chevron rotates). They animate `grid-template-rows 0fr → 1fr` over 250ms. Bookings starts open, and so does the group containing the current page. Display labels Billing → **Finance**, Setup → **Settings**. |
| Footer | Avatar (champagne-tinted ring) + user name + role name |
| Collapsed rail (desktop) | Icons only; group headings become short dividers; every group shown |
| Phone (≤991px) | Off-canvas drawer, shadow only when open, scrim `rgba(13,38,40,.45)` + 3px blur |
| Focus | 2px `#E9D9BE` outline (7:1 on teal) |

## 4. Header (`.vx-top`)

68px tall, sand at 84% opacity with a blur and saturation filter, 1px bottom border. Contents: menu button → **breadcrumb** ("Venexa ◇ Page", the separator being a 5px champagne-outlined diamond) → spacer → **search button** (the existing Ctrl K page finder; white, radius 11, 15rem) → theme toggle → **Help & support** menu (Find any page / Getting set up / Need a hand?) → notifications bell (red count with a sand ring) → account (34px teal avatar with a sand and champagne double ring). Ghost icon buttons are 40px, radius 10, with a soft-teal hover.

## 5. Colour system

### Approved palette (as implemented)

| Token | Light | Dark (proposal) | Use |
|---|---|---|---|
| `--vx-teal` | `#174B50` | `#7EC0C0` | Brand, primary action, nav surface, anchors, focus on light |
| `--vx-teal-2` | `#28666A` | `#9AD0CF` | Hover, secondary, focus ring |
| `--vx-champagne` | `#C4A77D` | same | Hairlines, active bar, lozenge, icon accents. **Never body text or buttons.** |
| `--vx-sand` | `#F4F0E7` | `#0D1A1B` | Page background, segmented track, date tiles |
| `--vx-surface` | `#FFFFFF` | `#132426` | Cards, tables, dialogs |
| `--vx-text` | `#253333` | `#E7EEEC` | Primary text |
| `--vx-text-2` | `#5E6966` | `#A7B6B2` | **Small secondary text** (darker than the brief's `#727D79`, for AA) |
| `--vx-text-3` | `#727D79` | `#8D9C98` | Icons, large text only |
| `--vx-border` / `-soft` | `#E7E5DE` / `#EFEDE7` | `#22393B` / `#1C3133` | Card edges / inner dividers |
| `--vx-soft-teal` | `#E8F0EF` | `#1A3436` | Selected, icon tiles, avatars |
| `--vx-hover` | `#FAF8F3` | `#172C2E` | Row and item hover, table header band |
| `--vx-sand-2` | `#EDE7DA` | `#183032` | Skeleton base, empty bar track |
| Success / Warning / Error / Info | `#287A54` / `#B77924` / `#C34D4D` / `#3979A8` | lighter equivalents | Status dots, bars, chart accents |
| `--vx-warning-ink` / `--vx-error-ink` | `#8A5A16` / `#A93F3F` | | Text on soft status backgrounds |
| `--vx-champagne-ink` | `#87693F` | `#D7BE97` | Kickers (small caps over panel titles) |
| `--vx-chart-2` | `#9C7F55` | `#D2B488` | Second chart series (dashed) |

### Bridged theme tokens

Inside `.vx-luxe`, the existing `theme.css` tokens are re-pointed (`--bg`, `--surface`, `--primary`, `--primary-ink`, `--focus-ring`, status colours and their `-soft` / `-ink` pairs, `--sidebar-bg`, radii, shadows, `--font`). **This is what lets any `ui-*` component restyle itself without being rewritten**, and it is the backbone of the plan.

**Status language:** Open = info blue, Tentative = amber, Confirmed = green, Lost = red, shown as a **coloured dot (with a 3px halo) in a neutral pill**, not as coloured badges.

## 6. Typography

| Role | Font | Size / weight / tracking | Where |
|---|---|---|---|
| Editorial moment | DM Serif Display 400 | 44px (2.75rem) → 38px (≤1279) → 32px (≤600), lh 1.08 | **Only** the greeting |
| Panel title (h2) | Manrope 700 | 19px, −0.015em | Card heads |
| KPI value | Manrope 600 | 36px → 25.6px (≤600) → 22.4px (≤380), −0.035em, tabular | KPI cards |
| Ledger / stat numbers | Manrope 600 | 30px / 20px / 32px, tabular | Today ledger, revenue summary, utilisation |
| Kicker | Inter 600 | 11px, 0.16em, uppercase, champagne-ink | Above each panel title |
| Label / table header | Inter 600 | 11–11.5px, 0.10em, uppercase, `--vx-text-2` | KPI labels, `th`, ledger `dt` |
| Body / table cell | Inter 400–600 | 14px (0.875rem), 15–16px for overview text | Everywhere |
| Meta | Inter 400–500 | 12–13px, `--vx-text-2` | Captions, footers |
| Wordmark | Manrope 700 | 18px | Sidebar |

Numbers always use `font-variant-numeric: tabular-nums`. Money uses Indian grouping (`₹8,28,140`), and KPIs the compact lakh/crore form (`₹36.9 L`, `₹1.24 Cr`) with the exact value in the title and `aria-label`.

## 7. Spacing, radius and elevation

| Item | Value |
|---|---|
| Content padding | 32/40/56px desktop; 24/20/48px ≤991px |
| Card padding | Panel 24 × 25.6px; KPI 21.6 × 22.4px; phone 19 × 18px |
| Radii | Panel 20 · KPI and ledger 18 · tooltip and dropdown 14 · tile and button 11–12 · nav item 10 · seg button 8 · pill 999 |
| Shadows | `--vx-shadow-sm` (cards at rest), `-md` (hover lift, ledger), `-lg` (dropdowns, dialogs, tooltip). All are teal-tinted and soft. |
| Borders | 1px `--vx-border` on cards; inner dividers `--vx-border-soft` |

## 8. Components and patterns (all reusable)

| Pattern | Classes | Anatomy |
|---|---|---|
| **Panel** | `.vx-panel` + `.vx-panel-head` (`.vx-kicker` + `h2`) | White, radius 20, border, `shadow-sm`; head aligned bottom, with actions on the right |
| **KPI card** | `.vx-kpi` (`-top`, `-label`, `-ico`, `-value`, `-foot`), `.vx-kpi-feature` | Label + icon tile (38px, soft teal) → large value → trend chip → footer. One feature card per row in Deep Teal with a champagne icon. |
| **Trend chip** | `.vx-trend` + `.vx-up` / `.vx-down` / `.vx-warn` / `.vx-trend-flat` | Pill with a soft status background, bold figure, ▲/▼ glyph |
| **Status pill** | `.vx-status.vx-st-{open,tentative,confirmed,lost}` | Neutral pill, coloured dot with halo, 12px semibold text |
| **Date tile** | `.vx-date` (`small` month + `b` day) | 50px, sand, inset border; today = teal with a champagne month |
| **Timeline row** | `.vx-tl-item` | Tile │ title / meta / when │ status. The status drops under the text below 1440px. |
| **Data table** | `.vx-table` in `.vx-table-wrap` | Bleeds to the panel edges; `th` band on `--vx-hover`; 14px cells; avatar cell; becomes cards ≤760px using `data-label` |
| **Avatar** | `.vx-avatar` | 32px circle, soft teal, Manrope 700 initials |
| **Attention item** | `.vx-attn-item.vx-tone-{error,warning,info}` | 36px tone tile, title + reason, chevron that nudges on hover |
| **Ledger** | `.vx-today` / `.vx-today-item` | Inline stats divided by hairlines inside one white card |
| **Segmented control** | `.vx-seg` | Sand track, white raised selected segment, `aria-pressed` |
| **Progress bar** | `.vx-bar` | 6px sand track, teal gradient fill that grows in |
| **Status-mix bar** | `.vx-mix` | 6px segmented bar (open, tentative, confirmed, lost) |
| **Buttons** | `.vx-btn`, `.vx-btn-primary`, `.vx-btn-quiet`, `.vx-btn-sm` | 44px (36 small), radius 11, Inter 600 14px; primary teal with an inner highlight that lifts on hover; quiet is white with a border and teal text |
| **Text link** | `.vx-link` | Teal 600, underline slides in, arrow nudges |
| **Divider** | `.vx-welcome::before/::after` | Champagne-to-border hairline with a 7px champagne lozenge |
| **Skeleton** | `.vx-sk` (+ size modifiers) | Sand shimmer, 1.4s |
| **Chart tooltip** | `.vx-tip` (global, in luxe.css) | Month header in caps, swatch rows, tabular values, footer note |
| **Help dropdown item** | `.vx-help-ico`, `-t`, `-s` | Icon tile + title + hint |

## 9. Charts

ApexCharts (existing `ng-apexcharts`). Colours are read **at runtime from CSS tokens** (`getComputedStyle`), so dark mode works. The series: a primary area (teal, gradient fill 0.30 → 0.02), and a secondary dashed line (`--vx-chart-2`, 2px, dash 5). Grid is dashed 3 in `--vx-border` with no vertical lines; axis labels 12px `--vx-text-2`. The y-axis has a "nice" ceiling computed from the data and uses lakh/crore labels. There's no Apex legend: a custom summary row with swatches serves as the legend. The tooltip is custom HTML (`.vx-tip`). Animations run 800ms with a gradual reveal and a 500ms dynamic update, switched off under reduced motion. The current month is marked "to date".

## 10. Icons

The existing `<app-svg-icon>` (feather-style 24px outline set, `stroke="currentColor"`), plus a few inline SVGs in the dashboard. Prototype stroke widths are **1.7–1.8** (the classic app uses 2). Sizes: 18px nav, 19px header, 17–19px in tiles, 16px in buttons. No new icon library.

## 11. Motion

| Motion | Duration and easing | Implementation |
|---|---|---|
| Section entrance (fade, 8px rise) | 320ms, staggered 60ms (`--d`) | `.vx-reveal` keyframe `vx-rise` |
| KPI stagger | 300ms, 70ms apart (`--i`) | `.vx-kpi` |
| KPI count-up | 900ms ease-out cubic | `CountUpDirective` (rAF) |
| Chart draw and update | 800ms / 500ms | Apex options |
| Bars grow | 900ms, delay 250–300ms | `vx-grow` (scaleX) |
| Hover (cards, rows, links) | 150ms | transitions |
| Button press | scale .98 | `:active` |
| Dropdown open | 180ms pop (fade, −4px, scale .98) | `vx-pop` |
| Dialog open | 220ms (fade, +8px, scale .985) | `vx-modal` on `.cdk-dialog-container` |
| Sidebar group and rail, drawer | 250ms | grid-rows / transform |
| Easing | `cubic-bezier(.22,.8,.24,1)` (`--vx-ease`) | |
| Reduced motion | Everything off | theme.css global rule, plus checks in the directive and chart |

## 12. Prototype shortcuts and defects that must NOT spread

| # | Issue | Impact | Fix in |
|---|---|---|---|
| P1 | **The luxe sidebar has no `.ui-nav` class.** `roles.spec`, `setup.spec` and `a11y.spec` read the menu through `.ui-nav a`. | **3 of 6 role tests fail today** (any role whose home page is the dashboard). | Phase 02, first task |
| P2 | Collapsed groups use `visibility: hidden`, so `innerText` of the menu drops their items (`setup.spec` reads `.ui-nav` innerText). | Will fail once the luxe shell is on every page. | Phase 04 (shell) |
| P3 | Skeletons are `.vx-sk`, but the e2e page checks wait for `.ui-skeleton` to disappear. | The "page finished loading" check passes too early on the dashboard. | Phase 02 (one skeleton class) |
| P4 | `.vx-*` component classes duplicate `ui-*` ones (`.vx-btn` vs `.ui-btn`, `.vx-status` vs `.ui-badge`, `.vx-table` vs `.ui-table`, `.vx-sk` vs `.ui-skeleton`). | Two vocabularies to maintain. | Phase 02: restyle the `ui-*` classes to the luxe look; keep `vx-*` only for genuinely new patterns |
| P5 | 5 hex values in `dashboard.component.scss` (feature-card trend greens and reds, dark tile text). | Breaks the "tokens only" rule. | Phase 05 |
| P6 | The skin is route-gated (`PrototypeSkinService.Routes`). | Fine for review; jarring if shipped part-way. | Phase 04 makes it global |
| P7 | Fonts are loaded from Google on every page; Plus Jakarta Sans is still loaded. | One extra request and an external dependency. | Phase 02 (self-host) / Phase 11 (drop Jakarta) |
| P8 | Temporary `preview` config and `environment.preview.ts`. | Must not be committed. | Phase 02, before the first commit |
| P9 | The dashboard makes 18 API calls; Recent enquiries downloads every upcoming open and tentative booking. | Scale risk at high volume. | Phase 05 (documented; any API change needs your approval) |

## 13. What the prototype does **not** define (gaps later phases must design within the system)

Text inputs, selects (native and ng-select), textareas, checkboxes, radios, date pickers · form layout and validation messages · tabs (`ui-tabs` / `role="tablist"`) · dialogs beyond the Ctrl K finder (header, body, footer, sizes) · SweetAlert2 confirmations and errors (still default blue) · toasts (success only) · row action menus (CDK menu) · pagination and "Load more" · filters and search bars · calendar grid · print documents (quote, invoice, receipt, function sheet) · login · customer portal and public enquiry page · notifications page · empty states (the existing `<app-empty-state>` is reused but not restyled) · the loading bar (hard-coded indigo `#4f46e5`).

Each gap is assigned to a phase in `VENEXA_UI_UX_IMPLEMENTATION_PLAN.md`, and is designed by **extending the tokens and patterns above**, not by inventing a new direction.
