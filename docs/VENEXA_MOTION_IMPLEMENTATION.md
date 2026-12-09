# Venexa motion: implementation record

*Phase 03 · 03 Dec 2026 · Companion: `VENEXA_MOTION_DESIGN_SYSTEM.md` (principles, tokens, patterns), `VENEXA_MOTION_VALIDATION.md` (evidence).*

## 1. Starting point (what existed)

| Source | Found | Action |
|---|---|---|
| Phase 00 prototype + Phase 02 | ~15 hard-coded durations (`.32s`, `.9s`, `.7s`, `1.4s`, `250ms`, `.15s`, `.25s`…), mixed easings, `fill-mode: both` everywhere | All moved to tokens; entrances use `backwards` |
| `theme.css` (classic) | Global `prefers-reduced-motion` rule switching off all animation and transition; skeleton shimmer by animated background | Kept for classic pages; luxe pages get the targeted rule and a compositor-only shimmer |
| `@angular/animations` + `BrowserAnimationsModule` | Imported in `AppModule`, **no `trigger()` used anywhere** | Untouched (removing it is out of scope); not used for new motion |
| Angular 22 | Built-in `animate.enter` / `animate.leave` (no dependency) | Used for the toast exit and revealed fields |
| `ng-apexcharts` 3.2 | **Recreates the chart when any structural input changes**; the dashboard rebuilt all options on every range switch | Options built once; range switch uses `ChartComponent.updateOptions` (morph) |
| `CountUpDirective` | `requestAnimationFrame` inside Angular's zone (one change-detection pass per frame); counted on every visit | Runs outside the zone; counts only when the value changed; duration from `--motion-count` |
| SweetAlert2 11.26 | Bouncy `swal2-show` (scale .7 → 1.05 → .95 → 1) and animated icons | Its `--swal2-*-animation` variables set to the dialog motion; icon animations off |
| CDK overlay | Backdrop opacity 400ms | 220ms (`--dur-modal`) |
| Dialog and dropdown close | Instant (CDK and `UiDropdownDirective`) | **Kept instant on purpose**: no exit delay on routine actions |

## 2. Changes by file

| File | Change |
|---|---|
| `src/assets/ui/luxe/tokens.css` | Motion tokens: base durations, five easings, distances, scale, delays, loop timings, role aliases, composite transitions; reduced-motion overrides (1ms, zero distance) |
| `src/assets/ui/luxe/components.css` | Every transition and animation reads tokens. New MOTION section: keyframes on distance tokens; page entrance (`.ui-content > router-outlet + *`); section reveal; table `tbody` fade; `.ui-enter` for `animate.enter`; breadcrumb fade; validation message entrance; badge status cross-fade (`@property --c`); CDK backdrop timing; ng-select panel and spinner; SweetAlert variables and icons; toast leave; `.ui-collapse` and `<details>` expand; touch rules (`hover: none`); reduced-motion block (busy spinner exempt). Button press scale; skeleton shimmer rebuilt on transform; entrances `backwards`. |
| `src/assets/ui/luxe/shell.css` | Sidebar rail, groups, chevron, nav items, drawer, scrim and header controls on tokens; active-nav bar grows in (`ui-indicator-in`) |
| `src/app/components/apps/admin/dashboard/count-up.directive.ts` | Outside `NgZone`; duration from the `--motion-count` token; `vxKey` remembers the last value per figure in the tab, so it counts only on the first view or a change; reduced motion writes the value at once |
| `src/app/components/apps/admin/dashboard/dashboard.component.ts` | `@ViewChild(ChartComponent)`; `setRange` morphs via `updateOptions` (series, categories, axis ceiling); tooltip reads the current range; chart timings from `--motion-data` / `--dur-expand`; `seriesFor()`, `motionMs()` helpers. **No data or calculation changed.** |
| `src/app/components/apps/admin/dashboard/dashboard.component.{html,scss}` | `vxKey` on the four KPIs; KPI stagger on tokens |
| `src/app/shared/components/toast-container/toast-container.component.html` | `animate.leave="ui-toast-leave"` on each toast |
| `src/app/shared/components/header/header.component.html` | Breadcrumb's current item keyed on the title (`@for … track`), so it fades in on navigation |
| `src/app/components/apps/admin/usermodule/followups/followups.component.html` | `animate.enter="ui-enter"` on the "Plan the next follow-up" fields |

No service, API call, route, guard, permission, validator or calculation changed. No dependency was added.

## 3. How to use motion in a screen

```html
<!-- first-paint stagger on a hub page (max ~5 steps) -->
<section class="ui-card ui-reveal" style="--d:1">…</section>

<!-- content revealed by a choice -->
@if (form.value.planNext) { <div class="ui-formgrid" animate.enter="ui-enter">…</div> }

<!-- smooth expand without measuring -->
<div class="ui-collapse" [class.ui-open]="open"><div>…</div></div>

<!-- a figure that counts when it changes -->
<span class="ui-kpi-value" aria-hidden="true" [appCountUp]="total" vxKey="area.total"></span>

<!-- busy button -->
<button class="ui-btn ui-btn-primary" [attr.aria-busy]="saving || null" [disabled]="saving">Save</button>
```

```scss
// a screen's own transition: always tokens
.my-thing { transition: var(--transition-colors); }
.my-panel { animation: ui-rise var(--motion-emphasis) var(--ease-enter) backwards; }
```

Don't: animate rows one by one, add exit animations to dialogs, use `both` fill on entrances, write raw `ms` or `cubic-bezier` values, or rely on hover for anything functional.

## 4. Known limitations

- **CDK dialogs and the drawer have no exit animation.** CDK detaches the pane at once; adding one would delay the next action. The backdrop still fades out.
- **Dropdowns close instantly**, by the same reasoning and because `UiDropdownDirective` toggles `display`.
- **The chart's colours are read when it is first built:** toggling the theme while on the dashboard keeps the old chart colours until the page is reopened (pre-existing behaviour).
- **Motion applies on luxe routes only** (Dashboard, Follow-ups, Customers, Business profile) until Phase 04. Classic pages keep their own small transitions. The global toast exit animation and CDK backdrop timing in `components.css` are scoped to `html.vx-luxe`, so they also apply only there.
- **ApexCharts cross-fades its axis labels during a morph**, so one or two frames show overlapping month names (library behaviour).
- `BrowserAnimationsModule` is imported but unused (a pre-existing leftover; Phase 11 clean-up).
