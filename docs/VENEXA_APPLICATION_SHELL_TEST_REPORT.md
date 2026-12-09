# Venexa application shell: test report

*Phase 04 · 03 Dec 2026 · Chrome (installed, via Playwright) against `ng serve` (preview configuration) → a throwaway API on port 5097 over `VenexaPreview`, a fresh copy of the local database. The owner's API (5096) and other dev servers were not touched. Nothing in this report is from the production build or the live API.*

## 1. Summary

| Check | Result |
|---|---|
| Shell and navigation checks (`shell.mjs`) | **52 / 52 passed** on the final code, no console or page errors |
| Route sweep, 47 routes × 1440 / 1024 / 768 / 390 / 360 | All clean after one fix (768 overflow) |
| Existing e2e suite (all specs except `perf`), first run | **123 passed, 9 failed** |
| …after fixes and a re-run of each failure on a fresh database | 8 of 9 pass; `credit.spec.ts` fails for a pre-existing reason (below) |
| `a11y.spec.ts` (contrast and focus on every menu page in both themes, plus keyboard) | 7 / 7, three runs in a row |
| `pages.spec.ts` (every page at 1366 and 390) | 80 / 80 after the fix, and again on the final code |
| `roles.spec.ts` on the fresh database (each standard role opens every page in its menu) | 5 / 6; the sales-manager test hit the API's known stall (skeletons > 15s) and passed on re-run |
| ESLint on changed files vs `HEAD` | One finding fewer, none new |
| Production build | Passes (styles 114 kB, 17.8 kB compressed); built to a scratch folder only, never served |

## 2. Shell and navigation checks (52)

37 named checks; the three role checks run for each of six users, which makes 52. They are listed as the script names them.

| Area | Checks | Result |
|---|---|---|
| Sign-in | The login page keeps its own look; signing in through the real form lands on the dashboard in the new shell | Pass |
| Menu (Admin) | Groups in order; all 40 items; Sales open by default on the dashboard; Enter on a heading opens it (`aria-expanded=true`); items of an open group reachable by Tab; Enter on an item navigates; active item has `aria-current` and its bar; a closed group's items leave the Tab order | Pass |
| Account | The menu shows name and role ("E2 / e2e_admin / Admin"); Esc closes it | Pass |
| Notifications | The bell label says "recent changes" with the count; the panel lists real items from the API | Pass |
| Finder | Ctrl K finds pages with their new group | Pass |
| Theme | Dark persists after a refresh, with dark surfaces (rgb 13, 26, 27) | Pass |
| Rail (1440) | Collapse slides the main area by transform (FLIP), the grid isn't transitioned; the rail is 76px and items carry a tooltip; expanded again, no tooltips | Pass |
| Print | Sidebar and header hidden on documents | Pass |
| Home links | The logo and the "Venexa" crumb go to the home page (**they went to the sign-in page before the fix**) | Pass |
| Log out | Back on the sign-in page, session cleared, classic look | Pass |
| Roles ×6 | Seller, viewer, Sales Manager, Accounts, Operations, Floor staff: menu = exactly the items their `GET /api/me` permissions allow (13, 2, 24, 16, 8, 6); no empty group headings; a direct URL to a forbidden page is turned away to their home page | Pass (18 checks) |
| 1024 | Opens with the icon rail | Pass |
| 390 | Drawer closed on arrival, compact header; Menu opens it (`aria-expanded=true`); Esc closes it and focus returns to Menu; tapping the scrim closes it; the header shows only the current page; no horizontal overflow | Pass |
| Narrowed window | Choosing a page closes the drawer (**was left open before the fix**) | Pass |
| Reduced motion | The rail collapses with no animation | Pass |
| Escape hatch | `?skin=classic` shows the classic shell; `?skin=luxe` returns | Pass |
| Speed | Rail toggle frame timing at 4× CPU (recorded, see §4) | Recorded |

Breadcrumbs, kickers, active items and refresh on detail pages were checked for all 47 routes by the sweep (see `VENEXA_RESPONSIVE_LAYOUT_VALIDATION.md`).

## 3. e2e failures and their classification

| Spec / test | First run | Cause | Now |
|---|---|---|---|
| `a11y` light theme | 3 findings | Control borders (2.7:1) on the sand page background, introduced by the design system going global. **Mine.** | Fixed (`--vx-control-border` #7F8885: 3.6:1 on white, 3.2:1 on sand); passes |
| `a11y` (later runs) | white on sand 1.14 / dark text on dark | The disabled primary button used `color-mix()`, which the checker caught mid-transition as transparent; and `h1–h4` forced `--text`, overriding a calendar heading's own white-on-teal. **Mine.** | Fixed (plain disabled colour token; headings inherit colour); 3 clean runs |
| `pages` Access Log at 390 | sideways scroll | Filter row in a card head did not wrap. **Mine** (global switch) | Fixed; passes |
| `flows` session renews / quote accepted and paid / floor team task / public enquiry | various | Data clashes ("Venue already booked on 03-Dec-2026") from many runs in the same day on one database, and the API's known ~20s stalls | Pass on a fresh database copy |
| `documents` agreement signing | "Expected 2, received 0" | Same booking-state clash | Passes on a fresh database |
| `people` cancelling a booking | Click timeout | Same | Passes on a fresh database |
| `credit` goodwill credit | 401 | Pre-existing: the spec calls `http://localhost:5096` directly (line 56), i.e. the owner's own API, with a token from the test database | Still fails; not touched (would need the spec changed to use `E2E_API_URL`) |

## 4. Performance

Rail toggle on a 4× throttled CPU (Chrome DevTools protocol), 1440 wide, the dashboard:

| | Worst frame |
|---|---|
| Phase 03 (grid-column transition) | 208–292 ms, 3–4 long frames |
| Phase 04 (FLIP) | 100–325 ms across four runs (final run: 100 ms, then 42 and 33 ms), **one** long frame per toggle: the single page re-layout; the slide itself runs on the compositor |

FLIP removed the repeated slow frames but not the one re-layout. The worst single frame varies with machine load and is not reliably better than before. On an unthrottled machine the toggle is smooth.

## 5. Not tested

- Safari and Firefox; browser zoom at 200%; screen readers (only names, roles and states were checked programmatically).
- Not scripted: Change password opening its dialog, the notification panel's "See all" link, the full header Tab order, and the page-entrance animation under reduced motion (only the rail was checked).
- The `perf.spec.ts` suite (it needs the real data plus a pilot venue's bookings and was left to the owner's normal run).
- `run-e2e.ps1` itself could not be used: it starts servers on 4200 and 5096, which are in use by the owner's own processes. The same specs were run directly against the preview servers.
