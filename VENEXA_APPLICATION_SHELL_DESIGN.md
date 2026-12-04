# Venexa application shell

*Phase 04 · 03 Dec 2026 · Navigation: `VENEXA_NAVIGATION_ARCHITECTURE.md` · Responsive: `VENEXA_RESPONSIVE_LAYOUT_VALIDATION.md` · Tests: `VENEXA_APPLICATION_SHELL_TEST_REPORT.md`. Screens: `prototype-review/phase04/`.*

## 1. What changed in this phase

**The design system is now the default for the whole app.** Every page inside the shell (40 menu pages, plus detail and print pages) uses the new sidebar, header, page frame and `ui-*` components. Before this phase, only the dashboard and three representative pages did.

| Area | Before (classic, and the dashboard-only prototype) | After |
|---|---|---|
| Reach | New look on 4 routes; the classic navy shell elsewhere; switching pages switched shells | One shell on every route |
| Menu | 5 headings mixing jobs ("Bookings" held reports, operations and enquiries); 9 duplicated icons | 7 groups by job; one distinct icon per item |
| Tablet (992–1279) | Full 252px sidebar beside a cramped page | Opens as the icon rail |
| Phone drawer | Stayed open after choosing a page if the window had been narrowed | Always closes on navigation |
| Logo / root crumb | Linked to `/` → the sign-in page while signed in | Goes to your home page |
| Breadcrumb | Current page only | `Venexa ◇ Page ◇ Detail`, with the parent linked |
| Page title | Title + subtitle | Area kicker (group) + title + subtitle + actions on every page |
| Account menu | Two bare buttons | Name, role, then actions with icons; log out in red ink |
| Notifications | "Notifications" list | "Recent changes" with a count, the guest's name per change, status dot, link to all; the bell's label says how many |
| Rail animation | Grid-column transition (a page re-layout every frame) | FLIP: one re-layout, then a transform slide |

## 2. Anatomy

```
┌ sidebar ─────────────┬ header (68px, sand 84% + blur, sticky) ───────────────────────────────────────────┐
│ [V] Venexa           │ ☰  Venexa ◇ Payments ◇ Event payments        [Find a page… Ctrl K] ☾ ? 🔔² (SU)▾ │
│     VENUE MANAGEMENT ├─────────────────────────────────────────────────────────────────────────────────┤
│ ─ champagne hairline │ page frame: max 1480px · padding 32/40/56 (≤991: 24/20/48 · ≤600: 16/16/48)     │
│ ▣ Dashboard          │   FINANCE                                   ← kicker = menu group               │
│ SALES            ˅   │   Ananya & Vikram Rao                       [Record payment]  ← primary action  │
│   New Enquiry …      │   9840007919 · event on 03 Dec 2026         ← subtitle                         │
│ BOOKINGS         ›   │   ─ sections 28px apart, cards 24px apart ─                                    │
│ EVENT OPERATIONS ›   │                                                                                 │
│ FINANCE          ˅   │                                                                                 │
│ ▌ Payments (active)  │                                                                                 │
│ INSIGHTS › SETTINGS ›│                                                                                 │
│ ADMINISTRATION   ›   │                                                                                 │
│ ── (SU) Surya · Admin│                                                                                 │
└──────────────────────┴─────────────────────────────────────────────────────────────────────────────────┘
```

## 3. Layout standards (tokens)

| Measure | Value |
|---|---|
| Sidebar | 252px; rail 76px; drawer 280px |
| Header | 68px, sticky, `z-index` 20 |
| Content | max 1480px, centred; padding `--page-pad-top/-x/-bottom` = 32/40/56 → 24/20/48 (≤991) → 16/16/48 (≤600) |
| Section spacing | `--section-gap` 28 (24 / 20) |
| Card spacing | `--grid-gap` 24 (20 / 16) |
| Page header | `<app-page-header [kicker] title subtitle>` + projected actions (primary last, right-aligned, wraps under the title on phones). The kicker defaults to the menu group. |
| Breadcrumb | In the header, not the page: keeps the page's own vertical space for its work |

Pages keep their own internal composition: the shell gives them the frame, the title anatomy and the components, not a forced layout.

## 4. Sidebar design

- Deep Teal surface with a faint vertical tone; a 40px mark with its wordmark and "VENUE MANAGEMENT"; a champagne hairline under the brand; the user's name and role in the footer.
- Group headings: 11px caps, 0.14em tracking, `#A9BEBF` (5.0:1); a chevron rotates as a group opens and closes (`grid-template-rows` 250ms, expand easing).
- Items: 38px, 14px Inter 500, 18px icons at 1.75 stroke. Hover: 6% white. Active: 10% white, white 600 text, champagne icon, and a 3px champagne bar that grows in (300ms).
- Rail: icons centred, headings become hairline dividers, every group shown, native tooltips.

## 5. Header design

| Element | Detail |
|---|---|
| Menu button | Toggles rail (desktop) or drawer (phone); `aria-expanded` |
| Breadcrumb | Diamond separators in champagne; parent is a link; the current page fades in on navigation; root dropped below 1100px; only the current page on phones |
| Find a page | The existing Ctrl K finder (a real feature: searches every page the person may open, with its group); collapses to an icon on phones |
| Theme | The existing light/dark switch (stored in localStorage); tooltip "Dark mode" / "Light mode" |
| Help | Find any page, Getting set up (if allowed), support note |
| Notifications | Bell with a count of recent changes (the API has no read/unread state, so the badge does not claim "unread"); panel: "Recent changes", four latest with status dot, guest and event date, "See all notifications →" |
| Account | 34px teal avatar with a sand and champagne ring; panel: avatar, name, role; Change password; Log out (red ink) |

All menus are `.ui-dd`: click or tap to open, Esc or outside click to close, `aria-expanded`, a 180ms pop.

## 6. Motion used (Phase 03 tokens only)

Page fade-in (220ms) · active bar grows in (300ms) · group expand and chevron (250ms) · rail FLIP slide (250ms, expand easing; skipped under reduced motion) · drawer slide and scrim fade (250ms) · menus pop (180ms) · breadcrumb fade (200ms). Under `prefers-reduced-motion` everything is instant.

## 7. Files changed in Phase 04

| File | Change |
|---|---|
| `shared/services/nav.service.ts` | New grouping and order (same 40 items); rail by default 992–1279; the drawer closes on every navigation below 992 |
| `shared/services/prototype-skin.service.ts` | The design system is on for every shell route; sign-in, portal and enquiry excluded; `?skin=classic` escape hatch |
| `shared/components/sidebar/sidebar.component.{ts,html}` | Real group names; default open group; rail tooltips; logo → home |
| `shared/components/header/header.component.{ts,html}` | Detail-aware breadcrumb (parent link + route title); root → home |
| `shared/components/header/elements/my-account/*` | Account panel with name and role; icons |
| `shared/components/header/elements/notification/notification.component.html` | "Recent changes" panel; honest bell label; guest name; `track` by id |
| `shared/components/page-header/page-header.component.{ts,html}` | Kicker defaults to the menu group |
| `shared/components/layout/content/content.component.{ts,html}` | FLIP rail animation |
| `shared/components/svg-icon/svg-icon.component.html` | 14 icons added (12 menu, plus key and log-out) |
| `assets/ui/luxe/shell.css` | Grid transition removed; sidebar above the sliding main; account and notification panels; breadcrumb rules; page frame |
| `assets/ui/luxe/components.css` | `.ui-table-wrap` is a positioning context (fixes a 48px overflow at 768px); card-head toolbars wrap; headings take the type scale but inherit their colour; the disabled primary button uses a plain colour token |
| `assets/ui/luxe/tokens.css` | `--vx-control-border` #7F8885 (3.2:1 on sand as well as white); `--vx-primary-disabled` (light and dark) |
| `usermodule/{customers,followups,business-settings}/*.html` | Explicit kickers removed (now automatic) |

No API, route, guard, permission, service logic, validation or business rule changed. No dependency added.

## 8. Known limitations

- Sign-in, the customer portal and the public enquiry page are unchanged (Phase 10 decisions).
- Modules keep their inner layouts. A few show classic-era details inside the new frame: the Daily Report chart colours, and the Users table's last column clipped inside its scroll box at 1440 (Phases 07 and 10).
- The sidebar's collapsed state and open groups are not remembered across reloads (not supported before; not added).
- On a 4× throttled CPU the rail toggle still has one heavy frame (the single page re-layout); FLIP removed the repeated ones (see the test report).
- The `?skin=classic` escape hatch and the classic shell template stay until Phase 11.
