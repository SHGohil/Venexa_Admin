# Venexa motion design system

*Phase 03 · 03 Dec 2026 · Tokens in `src/assets/ui/luxe/tokens.css` · patterns in `src/assets/ui/luxe/components.css` (MOTION section) and `shell.css`. Implementation details: `VENEXA_MOTION_IMPLEMENTATION.md`. Evidence: `VENEXA_MOTION_VALIDATION.md`.*

## 1. Personality

**Elegant, subtle, confident, minimal.** Motion in Venexa behaves like good hotel service: it is there when it helps you, and you barely notice it.

Every animation must do one of four jobs, or it is not added:

| Job | Examples |
|---|---|
| **Feedback**: "that registered" | Button press, focus ring, hover tint, validation message, toast |
| **Continuity**: "this came from there" | Dropdown from its button, drawer from the right edge, dialog from the page, chart morphing between ranges |
| **Attention**: "look here, once" | First-paint section reveal, KPI count-up when a figure changed, the active-nav bar arriving |
| **State**: "this is busy or changed" | Skeleton shimmer, busy spinner, a status badge cross-fading |

**Never:** bounce, overshoot, spin for decoration, pulsing, parallax, large slides, zooms, background animation, per-row table staggers, delays before something becomes usable, animations that replay on every visit, exit animations that hold up the next action.

## 2. Rules

1. **Only opacity and transform move.** The two exceptions are the sidebar rail and the grid-row expand, which animate layout briefly when you toggle them (see §6).
2. **Arrivals decelerate; departures accelerate and are shorter.** Exits are at most `--motion-fast` (150ms), or none at all.
3. **Distances are small:** 2–8px for content, 48px for a drawer. Scale stays at 0.98 or above.
4. **Entrances use `animation-fill-mode: backwards`:** the first frame applies during any delay, then the element is just itself. Nothing lingers in `getAnimations()` or on the compositor.
5. **Nothing loops** except a loading skeleton and a busy spinner, and both stop when loading stops (including on failure).
6. **Durations come from tokens.** No component writes `300ms` or `cubic-bezier(…)` itself.
7. **Reduced motion is a first-class mode:** no travel, no scale, no count-up, no chart draw-in. State still changes, instantly. A busy spinner still turns, slowly, because "working" is information.
8. **Touch first:** nothing depends on hover. Hover lifts don't stick after a tap. Tooltips are hidden on touch devices.

## 3. Tokens

### Durations

| Token | Value | Use |
|---|---|---|
| `--motion-instant` | 100ms | Press feedback, colour snaps |
| `--motion-fast` | 150ms | Hover, focus, small state changes, all exits |
| `--motion-standard` | 200ms | Fades, tooltips, revealed fields, table content swap |
| `--motion-emphasis` | 300ms | Section entrances, drawers, toasts, badge cross-fade |
| `--motion-layout` | 350ms | Larger layout changes: expand and collapse, chart morph |
| `--motion-data` | 800ms | Chart draw-in on first render |
| `--motion-count` | 900ms | KPI count-up, bars growing |

Role aliases (from the brief's timings): `--dur-hover` 150 · `--dur-focus` 150 · `--dur-dropdown` 180 · `--dur-tooltip` 200 · `--dur-page` 220 · `--dur-modal` 220 · `--dur-modal-exit` 150 · `--dur-nav` 250 · `--dur-drawer` 300 · `--dur-expand` 350 · `--dur-chart` 800 · `--dur-count` 900. Loops: `--motion-spin` 700, `--motion-shimmer` 1400.

### Easing

| Token | Curve | Use |
|---|---|---|
| `--ease-standard` | `cubic-bezier(.2, 0, 0, 1)` | State changes that stay on screen (seg control, switch thumb, badge) |
| `--ease-enter` | `cubic-bezier(.16, 1, .3, 1)` | Arrivals: decelerate into place (page, dialog, drawer, dropdown, toast, reveal) |
| `--ease-exit` | `cubic-bezier(.4, 0, 1, 1)` | Departures: accelerate away (toast out, SweetAlert hide, tooltip out) |
| `--ease-expand` | `cubic-bezier(.65, 0, .35, 1)` | Symmetric: expand and collapse, sidebar rail, chevrons |
| `--ease-hover` | `cubic-bezier(.25, .1, .25, 1)` | Hover and focus colour feedback |

### Distance, scale, opacity, delay

`--motion-shift-xs` 2px (hover lift, error message) · `-sm` 4px (page, dropdown) · `-md` 8px (dialog, section, toast) · `-lg` 16px · `--motion-shift-drawer` 48px · `--motion-scale-in` .98 · `--motion-press-scale` .98 · `--motion-fade-from` 0 · `--motion-stagger` 60ms · `--motion-delay-content` 80ms · `--motion-delay-tooltip` 300ms · `--motion-delay-bars` 250ms.

### Composite transitions

| Token | Expands to |
|---|---|
| `--transition-colors` | colour, background, border and underline at `fast` / `ease-hover` |
| `--transition-focus` | border and box-shadow at `fast` / `ease-hover` |
| `--transition-elevation` | box-shadow at `standard` + border at `fast` |
| `--transition-transform` | transform at `standard` / `ease-standard` |
| `--transition-opacity` | opacity at `standard` / `ease-standard` |

## 4. Patterns

| Pattern | Motion | Duration / easing | Notes |
|---|---|---|---|
| **Page** | Routed screen fades in, rising 4px | 220ms `enter` | Only on route change; content is usable immediately |
| **Section reveal** (`.ui-reveal`, `--d`) | Fade and rise 8px, staggered | 300ms `enter`, 60ms steps + 80ms | First paint of hub pages only (dashboard); ≤ 5 steps |
| **Table content** | The new `tbody` fades in as one block | 200ms | After loading or a tab switch; rows never stagger |
| **Revealed fields** (`animate.enter="ui-enter"`) | Fade and rise 8px | 200ms `enter` | E.g. "Plan the next follow-up" |
| **Button** | Colour and border tint on hover; press scales to .98 | 150ms / 100ms | No movement on hover; spinner on `aria-busy` |
| **Interactive card / KPI** | Border tint, shadow deepens, lifts 2px | 200ms | Only `a.ui-card`, `a.ui-kpi`, `.ui-clickable`; never informational cards; no lift on touch |
| **Form field** | Border and focus ring transition; invalid ring transitions | 150ms `hover` | Input text never animates |
| **Validation message** | Eases in 2px under the field | 150ms `enter` | |
| **Status badge** | Dot, text and fill cross-fade when the status changes | 300ms | Uses a registered `--c` colour property; never pulses |
| **Dropdown / menu / ng-select panel** | Fade, 4px drop and .98 scale from its trigger | 180ms `enter` | Closes instantly (Esc and outside click unchanged) |
| **Tooltip** | Fade and 2px settle after a delay | 300ms delay, 200ms in, 150ms out | Hidden on touch screens |
| **Dialog** | Fade, rise 8px, scale .98 → 1; backdrop fades | 220ms `enter` | Closes immediately (no exit delay); focus handling unchanged |
| **Drawer** | Slides 48px in from the right edge while fading in | 300ms `enter` | Same dialog behaviour |
| **Confirmation (SweetAlert)** | Same as a dialog (replaces its bounce); icon fades in | 220ms in / 150ms out | Its spinning and bouncing icon animations are off |
| **Toast** | Drops 8px in; leaves with a 4px lift, fade and scale | 300ms in / 150ms out (`animate.leave`) | |
| **Sidebar** | Rail collapse (grid column) and groups expand (grid rows), chevron rotates; active bar grows in | 250ms `expand`; bar 300ms `enter` | Phone drawer slides 250ms over a fading scrim |
| **Breadcrumb** | Current page name fades in on navigation | 200ms | |
| **Expand / collapse** (`.ui-collapse`, `<details>`) | Height via `grid-template-rows` / `::details-content` | 350ms `expand` | No measuring in JavaScript |
| **KPI count-up** | Counts to the figure, ease-out | 900ms | First view and when the value changed; **not on a revisit with the same value** |
| **Bars** (progress, status mix) | Grow from the left after their card appears | 900ms after 250ms | |
| **Chart** | Draws in once; morphs between ranges | 800ms draw, 350ms morph | Same chart instance; tooltips keep working |
| **Skeleton** | A highlight slides across (transform only) | 1.4s loop | Ends when data arrives or the request fails |

## 5. Reduced motion (`prefers-reduced-motion: reduce`)

| What | Behaviour |
|---|---|
| All CSS animations and transitions on luxe pages | Off (`animation: none`, `transition: none`); the motion tokens collapse to 1ms with zero distance |
| Page, section, dialog, drawer, dropdown, toast | Appear instantly, fully opaque |
| KPI count-up | Final value shown at once (checked in TypeScript) |
| Chart | No draw-in and no morph (`animations.enabled = false`) |
| Skeleton | Static sand block (no shimmer) |
| Busy spinner | Still turns, at 1.6s per turn |
| Focus, hover, validation, status | Change instantly; nothing is lost |

## 6. Performance budget

- Opacity and transform only for movement. The skeleton shimmer was moved from an animated background (a repaint every frame) to a translating highlight (compositor only).
- **Accepted layout animations:** the sidebar rail (`grid-template-columns`, 250ms) and nav group expand (`grid-template-rows`), only when you toggle them. Measured at 4× CPU slowdown: 1 frame over 34ms.
- **No JavaScript animation runs inside Angular's zone:** the count-up runs outside it, so its per-frame writes trigger no change detection. Before, it ran up to ~54 app-wide change-detection passes per KPI per load.
- **Charts are not recreated:** the range switch morphs the existing ApexCharts instance. Before, every switch destroyed the chart and drew a new one.
- No new dependencies. Angular's built-in `animate.enter` / `animate.leave` (core since v20.2) and CSS do everything; `@angular/animations` is not used by any motion here.
