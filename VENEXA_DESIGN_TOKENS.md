# Venexa design tokens

*Phase 02 · 03 Dec 2026 · Source of truth: `src/assets/ui/luxe/tokens.css`. Companion docs: `VENEXA_DESIGN_SYSTEM.md`, `VENEXA_COMPONENT_STANDARDS.md`.*

## 1. Architecture

| Layer | Selector | What it holds | Rule |
|---|---|---|---|
| **1. Scales** | `:root` | Spacing, type roles, radius, control and icon sizes, motion, z-index, containers | New names the classic theme never used, so they're safe on every page |
| **2. Palette** | `:root.vx-luxe` (+ dark blocks) | The approved brand primitives, `--vx-*` | Only tokens.css and the shell read these directly |
| **3. Semantic** | `:root.vx-luxe` (+ dark blocks) | theme.css's own names (`--bg`, `--surface`, `--text`, `--primary`, status…) re-pointed at the palette, plus new semantic names (`--accent`, `--hover`, `--selected`…) | **Components and screens read only this layer** |

- **Why `:root.vx-luxe`:** theme.css's dark blocks are `:root[data-theme="dark"]` (specificity 0,2,0). The luxe block must match that and load later to win in both themes. An `html.vx-luxe` selector (0,1,1) silently lost in dark mode; this was found and fixed during Phase 02 validation.
- **Dark mode:** `html.vx-luxe[data-theme="dark"]`, and the same block under `@media (prefers-color-scheme: dark)` for people who never chose. These two blocks must stay identical.
- **Scope:** layers 2 and 3 apply only while `vx-luxe` is on `<html>` (`PrototypeSkinService`). Phase 04 makes that permanent.
- **Breakpoints** can't be custom properties inside media queries. They are documented here, and the CSS uses the same literal values.

## 2. Colour

### 2.1 Palette (approved brand, light)

| Token | Value | Name | Use |
|---|---|---|---|
| `--vx-teal` | `#174B50` | Deep Teal | Primary brand: navigation, primary actions, anchors |
| `--vx-teal-2` | `#28666A` | Rich Teal | Hover, focus ring, chart gradient |
| `--vx-teal-3` | `#0F3A3E` | *(derived)* | Pressed primary |
| `--vx-champagne` | `#C4A77D` | Muted Champagne | Hairlines, the active nav bar, lozenges, icon accents on teal. **Never text or buttons.** |
| `--vx-sand` | `#F4F0E7` | Warm Sand | Page background |
| `--vx-surface` | `#FFFFFF` | White | Cards, tables, dialogs |
| `--vx-text` | `#253333` | Primary Text | |
| `--vx-text-2` | `#5E6966` | *(AA secondary)* | Small secondary text (the brief's `#727D79` is below AA; see §6) |
| `--vx-text-3` | `#727D79` | Secondary Text (brief) | Icons, large text, decoration |
| `--vx-border` | `#E7E5DE` | Border | Card edges |
| `--vx-border-soft` | `#EFEDE7` | *(derived)* | Inner dividers, table rows |
| `--vx-border-strong` | `#D9D5CA` | *(derived)* | Secondary button edge |
| `--vx-control-border` | `#8C9592` | *(derived)* | Text box and check box edges (3.1:1) |
| `--vx-soft-teal` | `#E8F0EF` | Soft Teal | Selected, icon tiles, avatars |
| `--vx-hover` | `#FAF8F3` | *(derived)* | Row and item hover, table header band, dialog footer |
| `--vx-sand-2` | `#EDE7DA` | *(derived)* | Skeleton base, empty tracks |
| `--vx-success` / `--vx-warning` / `--vx-error` / `--vx-info` | `#287A54` / `#B77924` / `#C34D4D` / `#3979A8` | Semantic | Dots, bars, icons, borders |
| `--vx-*-ink` | `#1F6545` / `#8A5A16` / `#A93F3F` / `#2F6590` | *(derived)* | **Text** in a semantic colour |
| `--vx-*-soft` | `#E7F2EC` / `#F8EFDF` / `#F8EAEA` / `#E8F0F7` | *(derived)* | Soft semantic fills |
| `--vx-champagne-ink` | `#87693F` | *(derived)* | 11px kickers only (5.1:1) |
| `--vx-champagne-soft` | `#F3ECE0` | *(derived)* | Rare accent fill |
| `--vx-chart-2` | `#9C7F55` | *(derived)* | Second chart series (3.8:1, non-text) |

### 2.2 Dark (night teal, not an inversion)

`--vx-teal #7EC0C0`, `--vx-teal-2 #9AD0CF`, `--vx-sand #0D1A1B` (page), `--vx-surface #132426`, `--vx-text #E7EEEC`, `--vx-text-2 #A7B6B2`, `--vx-border #22393B`, `--vx-control-border #6F8986`, `--vx-soft-teal #1A3436`; semantic colours are lightened (`#5CC293`, `#E0A852`, `#EE8080`, `#79B3DE`) with matching inks; soft fills are 14% alpha; `--sidebar-bg #0F3236`; primary buttons use dark text on light teal (`--on-primary #0D1A1B`).

### 2.3 Semantic tokens (what components use)

| Token | Light → | Purpose |
|---|---|---|
| `--bg` | sand | Page |
| `--surface` | white | Cards, inputs, dialogs |
| `--surface-2`, `--hover` | `#FAF8F3` | Hover rows, header bands, footers |
| `--selected` | soft teal | Selected item, icon tiles, ghost-button hover |
| `--border`, `--border-subtle`, `--border-strong` | | Outer edges, inner rules, secondary buttons |
| `--control-border` | `#8C9592` | Form control edges |
| `--text`, `--text-2` (= `--text-3`) | | Body, secondary |
| `--text-placeholder` | `#6A7470` | Placeholders (4.8:1) |
| `--text-on-brand`, `--on-primary` | white | Text on Deep Teal |
| `--primary`, `--primary-hover`, `--primary-soft`, `--primary-ink` | teal family | Actions, links, brand text |
| `--accent`, `--accent-ink`, `--accent-soft` | champagne family | Accents |
| `--focus-ring` | Rich Teal | 2px focus outline |
| `--focus` | 3px 18% teal glow | Extra cue on fields (never the only cue) |
| `--open/-soft/-ink`, `--tentative/…`, `--confirmed/…`, `--lost/…` | info / warning / success / error | Booking statuses (the app's existing names) |
| `--chart-1`, `--chart-2`, `--chart-grid`, `--chart-text` | teal, bronze, border, text-2 | Charts (read at runtime by TS) |
| `--overlay-scrim` | `rgba(13,38,40,.42)` | Dialog, drawer, SweetAlert backdrop |
| `--sidebar-bg`, `--sidebar-text`, `--nav-label` | | Shell |

## 3. Typography

**Families:** `--font-heading` Manrope · `--font-body` Inter · `--font-display` DM Serif Display · `--font-mono`. Each has system fallbacks (Segoe UI / system-ui / Roboto / Arial; Georgia for the serif).

| Token (`font:` shorthand) | Value | Tracking | Use |
|---|---|---|---|
| `--type-display` | 400 44px/1.08 DM Serif | -0.005em | The dashboard greeting only |
| `--type-page-title` | 700 26px/1.2 Manrope | `--ls-page-title` -0.02em | `<h1>` in `app-page-header` |
| `--type-section` | 700 19px/1.3 Manrope | -0.015em | Card and panel titles (h2), dialog titles |
| `--type-card-title` | 700 16px/1.35 Manrope | -0.01em | Form section titles (h3/h4) |
| `--type-body` | 400 14px/1.55 Inter | | All body text and inputs |
| `--type-body-lg` | 400 16px/1.6 Inter | | Intro paragraphs |
| `--type-label` | 600 13px/1.3 Inter | | Form labels |
| `--type-table-head` | 600 11px/1.2 Inter, caps | `--ls-caps` 0.08em | Table headers |
| `--type-table` | 400 14px/1.45 Inter | | Table cells |
| `--type-button` / `-sm` | 600 14px / 13px Inter | | Buttons |
| `--type-help` | 400 12px/1.45 Inter | | Help text, error text |
| `--type-caption` | 500 12px/1.4 Inter | | Meta, captions, pager |
| `--type-kicker` | 600 11px Inter, caps | `--ls-kicker` 0.16em | Small caps line above titles (champagne-ink) |
| `--type-kpi` | 600 36px/1.05 Manrope, tabular | `--ls-kpi` -0.035em | KPI values |
| `--type-stat` | 600 20px/1.2 Manrope, tabular | -0.02em | Summary figures |

Weights `--fw-regular/medium/semibold/bold` (400–700). Line heights `--lh-tight 1.15`, `--lh-snug 1.3`, `--lh-normal 1.5`, `--lh-relaxed 1.6`. Numbers always use `font-variant-numeric: tabular-nums` (`.ui-num`, `.ui-tabular`).

## 4. Spacing (4px base)

`--space-0` 0 · `-1` 4 · `-2` 8 · `-3` 12 · `-4` 16 · `-5` 20 · `-6` 24 · `-7` 28 · `-8` 32 · `-10` 40 · `-12` 48 · `-16` 64.

| Role | Desktop | ≤991px | ≤600px |
|---|---|---|---|
| `--page-pad-x` / `-top` / `-bottom` | 40 / 32 / 56 | 20 / 24 / 48 | 16 / 16 / 48 |
| `--section-gap` (between page sections) | 28 | 24 | 20 |
| `--grid-gap` (between cards) | 24 | 20 | 16 |
| `--card-pad` / `--card-pad-sm` | 24 / 16 | 20 | 16 |
| `--field-gap-y` / `--field-gap-x` / `--label-gap` | 16 / 20 / 6 | | 16 / 16 / 6 |
| `--nav-pad-x`, `--nav-item-gap` | 14, 1 | | |

## 5. Shape, elevation, size

| Token | Value | Use |
|---|---|---|
| `--radius-xs` | 6 | Tags, chips, kbd |
| `--radius-sm` | 8 | Segmented buttons, small buttons, menu items |
| `--radius-control` | 10 | Inputs, buttons |
| `--radius-md` | 12 | Dropdowns, menus, tooltips, tiles, toasts |
| `--radius-card` | 16 | Cards, KPI cards |
| `--radius-dialog` | 18 | Dialogs, drawers, SweetAlert |
| `--radius-lg` | 20 | Large hero containers (sparingly) |
| `--radius-pill` | 999 | Badges, counts, switches |
| `--shadow-xs` | 1–3px, 4% | Cards at rest, secondary buttons |
| `--shadow-sm` | + 28px teal-tinted 12% | Hover lift, ledger |
| `--shadow-md` | + 40px 20% | Dropdowns, menus, popovers, tooltips |
| `--shadow-lg` | + 56px 24% | Dialogs, SweetAlert, toasts |
| `--shadow-xl` | left-cast 56px | Drawers |
| `--control-h-sm` / `--control-h` / `--control-h-lg` | 32 / 40 / 44 (36 / 44 / 44 on touch) | Buttons and inputs |
| `--icon-xs` … `--icon-xl` | 14 / 16 / 18 / 20 / 24, stroke `--icon-stroke` 1.75 | Icons |

## 6. Motion, layers, containers

| Token | Value |
|---|---|
| `--dur-instant` / `-hover` / `-focus` / `-dropdown` / `-page` / `-modal` / `-nav` / `-chart` / `-count` | 100 / 150 / 150 / 180 / 220 / 220 / 250 / 800 / 900 ms |
| `--ease-standard` / `--ease-exit` | `cubic-bezier(.22,.8,.24,1)` / `cubic-bezier(.4,0,1,1)` |
| `--z-base 0` · `--z-raised 1` · `--z-sticky 20` (header) · `--z-scrim 30` · `--z-drawer-nav 40` · `--z-dropdown 50` · `--z-overlay 1000` (CDK) · `--z-toast 1100` · `--z-tooltip 1200` | Layering (SweetAlert uses 1060) |
| `--container-max 1480` · `--container-form 980` · `--container-narrow 720` | Widths |
| Breakpoints | 360 · 600 · 768 · 992 (rail ↔ drawer) · 1100 (two-column) · 1280 · 1440 |

Reduced motion: every animation and transition is switched off under `prefers-reduced-motion: reduce`.

## 7. Contrast (measured, WCAG 2.2 AA)

| Pair | Ratio | Need |
|---|---|---|
| text on white / sand | 13.1 / 11.5 | 4.5 |
| text-2 `#5E6966` on white / sand / hover band | 5.7 / 5.0 / 5.4 | 4.5 |
| *brief's* `#727D79` on white / sand | **4.3 / 3.8** (fails, so not used for small text) | 4.5 |
| placeholder `#6A7470` on white | 4.8 | 4.5 |
| white on Deep Teal / Rich Teal | 9.7 / 6.6 | 4.5 |
| teal on soft teal (tabs, avatars) | 8.4 | 4.5 |
| kicker champagne-ink on white | 5.1 | 4.5 |
| warning / error / success ink on its soft fill | 5.2 / 5.2 / 6.1 | 4.5 |
| control border on white | 3.1 | 3 |
| focus ring on white / sand | 6.6 / 5.8 | 3 |
| sidebar text / label on Deep Teal | 6.4 / 5.0 | 4.5 |
| Dark: text-2 / placeholder / teal link / error ink on surface | 7.6 / 5.4 / 7.8 / 7.0 | 4.5 |
| Dark: control border on surface | 4.3 | 3 |

Champagne on white is 2.3:1, which is why it is decoration only.
