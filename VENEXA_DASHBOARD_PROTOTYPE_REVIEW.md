# Venexa dashboard prototype: Deep Teal × Sand × Champagne

**Status:** working prototype inside the real Angular app, ready for your review. Nothing is committed. No other page has been redesigned.
**Date:** 03 Dec 2026 · **Scope:** `/admin/dashboard` and the sidebar and header *while the dashboard is open*.

Screenshots are in [`prototype-review/screenshots/`](prototype-review/screenshots/) (all taken from the running app at exact viewport sizes).

| | |
|---|---|
| Desktop 1440 | [desktop-1440.png](prototype-review/screenshots/desktop-1440.png) |
| Laptop 1280 | [laptop-1280.png](prototype-review/screenshots/laptop-1280.png) |
| Tablet 768 | [tablet-768.png](prototype-review/screenshots/tablet-768.png) |
| Mobile 390 / 360 | [mobile-390.png](prototype-review/screenshots/mobile-390.png) · [mobile-360.png](prototype-review/screenshots/mobile-360.png) |
| Mobile menu open | [mobile-390-menu.png](prototype-review/screenshots/mobile-390-menu.png) |
| Sidebar collapsed (desktop rail) | [desktop-1440-collapsed.png](prototype-review/screenshots/desktop-1440-collapsed.png) |
| Dark mode | [desktop-1440-dark.png](prototype-review/screenshots/desktop-1440-dark.png) |
| Restricted role (sales seller) | [role-seller-1440.png](prototype-review/screenshots/role-seller-1440.png) |
| Another page, unchanged | [other-page-1440.png](prototype-review/screenshots/other-page-1440.png) |

---

## 1. Scores

These are my own scores for my own work. Treat them as a starting point for your review, not as an independent assessment.

| Area | Score | Why |
|---|---|---|
| **Overall visual design** | **8.5 / 10** | Clear hierarchy (editorial welcome → KPIs → analytics and today → sales table), calm density, consistent surfaces. Not yet a 9: the revenue chart is polished, but other sections lack a signature data visual. |
| **Luxury brand identity** | **8 / 10** | Serif greeting, champagne hairlines and lozenge dividers, a champagne active-nav bar, a Deep Teal anchor card. It reads as hospitality, not "admin template". The placeholder logo limits it. |
| **UI quality** | **8.5 / 10** | One card family (radius, border, shadow), quiet status pills (coloured dot, neutral pill), refined segmented control, tabular numerals. |
| **UX** | **8 / 10** | Answers "what needs me today?" first. Every figure links to the screen that acts on it. Empty, loading and permission states are handled. On phones, Attention and Upcoming come before Revenue. Search is the existing page finder, not a data search. |
| **Typography** | **8.5 / 10** | DM Serif Display used once (the greeting). Manrope for headings and numbers, Inter for UI and table text. Letter-spaced small-caps labels, tabular figures. |
| **Colour-system implementation** | **9 / 10** | Palette applied as tokens. Champagne kept to accents. Teal is the anchor without flooding the page. No random gradients. Two tones were darkened for contrast (see §6). |
| **Responsive design** | **8.5 / 10** | Checked at 1440, 1280, 768, 390 and 360: no sideways scrolling, the table becomes cards, KPIs go 2×2. Enquiry cards on phones are a little tall. |
| **Animation & interaction** | **8 / 10** | Staggered entrance, KPI count-up, chart draw-in, bar grow, dropdown pop, group expand, button press. All honour reduced motion. No loading-to-content crossfade yet. |
| **Accessibility** | **8 / 10** | The existing WCAG 2.2 AA e2e check (`a11y.spec.ts`) reports **0 contrast and focus findings in both themes**, the dashboard included. Not tested with a real screen reader. |

## 2. Performance observations

- **API calls on load: 18** (was 8). New ones: Insights (12-month revenue, and the next 30 days for utilisation), three bookings lists (confirmed, tentative, open) and three follow-up lists (overdue, today, upcoming). Each call is made only if the person's permissions allow it, and they run in parallel.
- On the dev server against the preview copy (unoptimised build), no single call exceeded **~170 ms**, and the page was settled in **~2.4–2.8 s** with LCP **~1.6–2.0 s**. A production build will be faster.
- No new npm dependencies. Count-up and all motion are CSS plus `requestAnimationFrame`. The chart uses the existing ApexCharts.
- Three Google Font families (Manrope, Inter, DM Serif Display) are added to the existing font `<link>`, so every page now downloads them, not just the dashboard. Self-hosting them, or dropping Plus Jakarta Sans once the skin is rolled out, would save a request.
- **Future scale:** "Recent enquiries" downloads every upcoming Open and Tentative booking, then sorts and takes 7 in the browser. The API has no "newest enquiries" query, and the brief ruled out API changes. Fine at today's volumes; at thousands of open enquiries it wants a small API endpoint.

## 3. Remaining improvements (suggested next steps)

1. Replace the placeholder mark (`assets/brand/venexa-mark-luxe.svg`) with the real logo; it is the biggest remaining gap for brand identity.
2. Decide the skin's scope. Today it switches on only for the dashboard, so the shell visibly changes when you leave it. Once you approve, roll it out page by page (see §8).
3. Give the dashboard a real "event name". The model has none, so the event *type* is used ("Wedding Reception"). Your live master data has types like "Veg" / "Non Veg", which will read oddly there.
4. Add an API endpoint for newest enquiries (see §2), and possibly one "dashboard summary" call to replace the 18.
5. A crossfade from skeleton to content, and a subtle sparkline on the Enquiries and Bookings KPIs once the API offers monthly counts.
6. Make the enquiry rows open the existing booking edit dialog (today they are read-only; the header links go to the full lists).
7. Self-host the fonts.

---

## 4. Files created or modified

**Created**

| File | Purpose |
|---|---|
| `src/assets/ui/luxe.css` | The skin. Every rule is scoped under `html.vx-luxe`: palette tokens (light and dark), theme.css tokens re-pointed, sidebar, header, dropdowns, dialog and chart-tooltip styling, motion keyframes. |
| `src/app/shared/services/prototype-skin.service.ts` | Puts `vx-luxe` on `<html>` only while the dashboard is the current page. Removing the skin = delete this, luxe.css and the `skin.active()` branches. |
| `src/app/components/apps/admin/dashboard/count-up.directive.ts` | `[appCountUp]`: KPI count-up (900 ms ease-out, instant with reduced motion) and ₹ lakh/crore formatting. |
| `src/assets/brand/venexa-mark-luxe.svg` | **Placeholder** teal-and-champagne mark (the current logo is also a placeholder). |
| `prototype-review/screenshots/*.png` | The screenshots above. |
| `VENEXA_DASHBOARD_PROTOTYPE_REVIEW.md` | This file. |
| `src/environments/environment.preview.ts` | **Temporary, remove after review.** Points the dev server at the isolated preview API (see §9). |

**Modified**

| File | Change |
|---|---|
| `dashboard/dashboard.component.{ts,html,scss}` | The redesigned dashboard. All data comes from the existing services. |
| `admin/admin.module.ts` | Imports `CountUpDirective`. |
| `shared/components/sidebar/sidebar.component.{ts,html}` | Adds the luxe variant (grouped, collapsible, user footer) behind `skin.active()`. The classic template is unchanged and still used on every other page. |
| `shared/components/header/header.component.{ts,html}` | On the dashboard only: breadcrumb and a Help & support menu. |
| `src/index.html` | Adds Manrope, Inter and DM Serif Display to the existing Google Fonts link. |
| `angular.json` | Adds `luxe.css` to the global styles. **Temporary:** a `preview` build and serve configuration (remove after review). |

## 5. Design decisions

- **Composition.** An editorial welcome sits directly on Warm Sand (no hero banner) and ends in a hairline with a champagne lozenge, the recurring "Venexa divider". Its right side is a "today ledger" (events today, follow-ups due, overdue). Below it are four KPIs, then a two-column body (Revenue and Needs attention | Upcoming events and Venue utilisation) with heights balanced at 1280–1440, then the enquiries table at full width so all six columns breathe.
- **One anchor.** Total Revenue is the only Deep Teal card: the row's focal point. The other cards are white, so the four still read as one family rather than four different colours.
- **Status language.** Statuses are a coloured dot in a neutral pill, not coloured badges. Open = information blue, Tentative = warning amber, Confirmed = success green, Lost = error red, matching the brief's supporting colours.
- **Numbers.** KPIs use lakh/crore compact form (₹36.9 L), with the exact amount in the tooltip and spoken label. The table, tooltips and attention items use full Indian grouping. All figures use tabular numerals.
- **Honest data.** The current month is labelled "month to date" so December doesn't look like a collapse. Billed and Received are defined under the chart. The revenue trend compares the last two *full* months.
- **Sidebar.** NavService's permission-filtered menu is shown as collapsible groups. Bookings is open by default, and the group holding the current page opens itself. Display names: Billing → **Finance**, Setup → **Settings** (sidebar only; NavService and Ctrl K are untouched). Your list of Enquiries / Bookings / Calendar / Customers / Sales / Finance / Event Operations / Reports / Settings maps onto the existing items. I didn't restructure the menu because that would change every page.
- **Dark mode** got a matching night-teal palette, because the app already has a theme switch. It's my proposal; the brief didn't specify one.

## 6. Colour deviations from the brief (for accessibility)

| Brief | Used for small text | Why |
|---|---|---|
| Secondary Text `#727D79` (4.2:1 on white, 3.8:1 on sand) | `#5E6966` (5.6:1 / 5.0:1) | WCAG AA needs 4.5:1. `#727D79` is kept for icons and large text. |
| Warning `#B77924` (3.3:1) | `#8A5A16` for warning *text* | Same reason. `#B77924` stays for dots and bars. |
| Muted Champagne | Never body text. Kickers use a darkened `#87693F` (4.9:1); the chart's Billed line uses `#9C7F55` (3.6:1, non-text) | Per the brief: champagne is not a functional text colour. |

## 7. Interactions and animations implemented

| Interaction | Timing |
|---|---|
| Page sections fade and rise in, staggered | 320 ms, 60 ms apart |
| KPI cards stagger in; values count up | 300 ms, 70 ms apart; count-up 900 ms ease-out |
| Revenue chart draws in; the 3M/6M/12M switch animates the change | 800 ms in, 500 ms change |
| Status-mix and utilisation bars grow | 900 ms |
| Card hover lift, link underline slide, arrow nudge | 150–200 ms |
| Button hover lift and press (scale .98) | 150 ms |
| Dropdowns (help, notifications, account) pop in; Esc and outside click close them (existing directive) | 180 ms |
| Sidebar group expand and collapse, rail collapse, phone drawer with blurred scrim | 250 ms |
| Ctrl K finder dialog entrance | 220 ms |
| Custom chart tooltip (month, both series, % collected) | instant |
| Loading skeletons in sand tones; empty states via the existing `<app-empty-state>` | 1.4 s shimmer |

`prefers-reduced-motion` turns all of these off (theme.css's global rule, plus the count-up and the chart check it themselves). Focus: 2px Rich Teal outline on the page, a light champagne outline on the sidebar.

## 8. Preserved functionality (confirmed)

- **No backend, API, database, migration, auth, JWT/refresh, guard, route or business-rule change.** The dashboard only calls existing services: `TodaysqueryService`, `InsightsService`, `ReportsService`, `PaymentsService`, `FollowUpsService`, `BillingService`, `SetupService`, `PrivacyService`.
- **Permissions:** every section and every API call is gated with `perm.has(...)`, as before. As the seller role (no payments, quotes or settings permissions), the dashboard showed 3 KPIs and **made no refused calls**. A calendar-only role is still redirected by the existing guard.
- **Everything the old dashboard showed is still there:** setup progress, failing background jobs (same wording, which `observability.spec.ts` checks), security alerts, quotes awaiting, follow-ups due and overdue, money to collect and overdue, today's events.
- **Other pages are untouched:** the classic shell is shown everywhere else (screenshot `other-page-1440`).
- **Tests and checks** (against an isolated preview stack, see §9):
  - `pages`, `a11y`, `observability` and `setup` e2e specs: **89 of 90 passed**. The one failure, `setup.spec › modules switched off…`, is on the classic Setup page. It failed on two different assertions in two runs, and it **passed 3 of 3** when repeated on its own, so I'm treating it as intermittent timing on the dev server, not a regression. Please keep an eye on it in your normal `run-e2e.ps1` run.
  - Accessibility report: **0 findings** in light and dark.
  - ESLint: no new findings in any touched file (the remaining ones are the known pre-existing style debt).
  - `ng build` and `ng build --configuration production` both compile.
  - Playwright at all 11 viewport and role combinations: **no horizontal overflow, no console errors, no failed API calls.**
- **Not run:** the full e2e suite through `run-e2e.ps1`. It needs ports 4200 and 5096, which your other dev server (school-erp) and your own running Venexa API were using; I didn't stop them.

## 9. How the prototype was run (and the prototype-only data)

- I didn't touch your running API (port 5096) or your real database. I restored a **throwaway copy, `VenexaPreview`**, the same way `run-e2e.ps1` does, and ran the API on **5097** with the e2e throwaway signing key. The app ran on **4300** via the temporary `preview` configuration.
- **Prototype-only data, in `VenexaPreview` only:** your copy had 1,585 historic enquiries but nothing upcoming and no money, which would have shown a page of empty states. I added 25 fictional bookings through the API (12 confirmed with quotes, payments, plans and invoices; 6 tentative holds; 7 open enquiries with follow-ups). All carry the comment `prototype preview data`. A few dates were back-dated in that copy only, to give the revenue chart history. Nothing in the app depends on this data, and your real database is unchanged.

## 10. Dependencies added

**None.** No npm packages. The only new external resource is the three font families on the existing Google Fonts link.

## 11. Known limitations

- The skin is dashboard-only by design for this review, so the shell changes when you navigate away. That is a trade-off for now, not intended behaviour after approval.
- The header search is the existing Ctrl K **page finder**, restyled. A search over bookings and customers doesn't exist in the API.
- "Total revenue" = money received in the last 12 months (calendar months, current month to date). "Total enquiries" and "Confirmed bookings" are for the current calendar year (the existing Analytics endpoint). If you prefer the April–March financial year, say so.
- Upcoming events = Confirmed (next 60 days) plus Tentative within 60 days. Open enquiries are listed in the table instead.
- Venue utilisation = booked venue × time-slot pairs over the next 30 days (the Insights definition), so values can look low for venues with several slots per day.
- In your Chrome (at ~70% zoom), the extension's screenshot capture timed out twice. Interactions (range switch, tooltip, help menu, sidebar groups, Esc, keyboard focus, leaving and returning) were checked in Chrome; visuals were captured with Playwright at exact sizes.
- The dark palette, the placeholder logo and the "Finance" / "Settings" display labels are proposals for you to confirm.
