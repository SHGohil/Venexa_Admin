# Venexa responsive layout validation

*Phase 04 · 03 Dec 2026 · Method: Playwright in installed Chrome against the dev server (`ng serve`, preview configuration → throwaway API on 5097 and a fresh copy of the local database), signed in as an Admin. Screens: `prototype-review/phase04/`.*

## 1. What was checked

Each of the **47 routes** (the 40 menu pages from `e2e-pw/helpers.ts` `ROUTES` plus 7 detail and print pages: an event's payments, a receipt, an invoice, a quote print, operations for an event, a function sheet, an assistant booking) was opened at each width. For every page the script recorded:

- sideways scroll (`scrollWidth − innerWidth`)
- console and page errors
- API calls answering ≥ 400
- whether the design system was on
- the active menu item, the visible breadcrumb, the page kicker, and the group that opened

At 390 and 360 the browser emulated a phone (`isMobile`, touch). The e2e `pages.spec.ts` separately checks 1366 and 390 as a narrow **desktop** window, which caught one more problem (§3).

## 2. Results

| Width | Represents | Shell state | Routes | Sideways scroll | Errors | Failed API calls |
|---|---|---|---|---|---|---|
| 1440 | Desktop | Full sidebar | 47 (+3 refreshes) | 0 | 0 | 0 |
| 1280 | Small laptop | Full sidebar (the rail starts below) | shell checks only | 0 | 0 | 0 |
| 1024 | Tablet landscape | Icon rail by default | 47 (+3 refreshes) | 0 | 0 | 0 |
| 768 | Tablet portrait | Drawer, closed | 47 (+3 refreshes) | **1 → 0** after the fix | 0 | 0 |
| 390 | Phone | Drawer, closed | 47 | 0 | 0 | 0 |
| 360 | Small phone | Drawer, closed | 47 | 0 | 0 | 0 |
| 1366 / 390 (e2e, narrow desktop window) | | | 40 × 2 | **1 → 0** after the fix | 0 | 0 |

Refreshing a detail page (payments, receipt, invoice) rebuilt the same active item and breadcrumb from the URL alone at every desktop and tablet width.

## 3. Problems found and fixed

| Where | What | Cause | Fix |
|---|---|---|---|
| Follow-ups, 768 | The page scrolled 48px sideways | A visually hidden "Actions" header label (absolutely positioned) inside the scrolling table was positioned against the page, not the table box | `.ui-table-wrap { position: relative }`: every hidden label now scrolls with its table. Re-swept at 768: 50/50 clean |
| Access Log, 390 (narrow window) | The page scrolled sideways | The five filter buttons in the card head sat on one unbreakable row | Card-head toolbars wrap (`.ui-card-head .ui-row { flex-wrap: wrap }`) |

## 4. Behaviour by width (verified)

| | ≥ 1280 | 992–1279 | < 992 |
|---|---|---|---|
| Sidebar | 252px, expanded | 76px rail, native tooltips | Off-canvas 280px drawer + scrim |
| Menu button | Rail ↔ full (FLIP slide) | Rail ↔ full | Opens or closes the drawer (`aria-expanded`) |
| Breadcrumb | `Venexa ◇ Page ◇ Detail` | Root dropped below 1100 | Current page only (≤ 640) |
| Find a page | Field with "Ctrl K" | Field | Icon only |
| Page padding | 32 / 40 / 56 | 24 / 20 / 48 (≤ 991) | 16 / 16 / 48 (≤ 600) |
| Choosing a page | — | — | Closes the drawer (also when the window was narrowed after opening; previously it stayed open) |

Phone drawer specifics, checked at 390: it opens with the menu button, Esc closes it and returns focus to Menu, a tap on the scrim closes it, the page doesn't scroll sideways while it is open, and the account and notification menus fit within the screen.

## 5. Not covered, or left for module phases

- Inside modules, content that is legitimately wider than a phone scrolls **inside** its card (tables, the calendar grid, the function sheet). That's intended, not page overflow. Their phone layouts are redesigned in Phases 06–10.
- The Users table's last column is clipped inside its scroll box at 1440 (it scrolls, but the cut-off isn't obvious): Phase 10.
- Landscape phones, browser zoom at 200%, and Safari or Firefox were not tested in this phase (Chrome only). Phase 11 adds zoom and the other engines.
