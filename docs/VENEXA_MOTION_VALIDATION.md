# Venexa motion: validation (Phase 03)

*03 Dec 2026. All checks ran in the real Angular app (dev server :4300) against the isolated preview API (:5097) and a **fresh** throwaway copy of the local database (`VenexaPreview`, rebuilt during this phase, then re-seeded with the fictional preview bookings). Motion was verified from the browser's own state (`document.getAnimations()`, computed transitions), not from the CSS source. Evidence images: `prototype-review/phase03/`.*

## 1. Summary

| Check | Result |
|---|---|
| Motion behaviour checks in the running app (Playwright, `motion.mjs`) | ✅ **46 / 46** |
| Reduced motion (`reducedMotion: 'reduce'`) | ✅ nothing animates; values and dialogs appear at once; busy spinner still turns slowly |
| Phone (390px, touch): nav drawer, customer drawer, navigation, overflow | ✅ |
| `ng build` and `ng build --configuration production` | ✅ compile (CSS 112 kB raw / 17.5 kB gzip, +1 kB gzip) |
| ESLint on changed files | ✅ identical findings per file and rule to `HEAD` (none new) |
| Full e2e suite except `perf` (132 tests, reused DB) | 126 passed; the 6 failures are all explained below as data, test or environment, none caused by motion |
| Luxe-related specs on the fresh DB (125 tests) | 119 passed; the 6 failures were re-run and classified (§4) |
| Console | ✅ no errors in any motion run; the dev-mode NG0956 warning caused by my first breadcrumb approach was found and removed |

## 2. Motion checks (in the running app)

| # | Check | Result |
|---|---|---|
| 1 | KPI counts up on the first visit | ✅ `8 → 61` |
| 2 | Nothing still animating or lingering after load (no loops; entrance fills don't persist) | ✅ none |
| 3 | Chart range switch keeps the **same ApexCharts instance** (morph, not destroy + redraw) | ✅ |
| 4 | Chart shows 12 months after the switch; the tooltip still works | ✅ ✅ |
| 5 | Page entrance on in-app navigation | ✅ `ui-page-in` 220ms on the routed component |
| 6 | Breadcrumb current page fades in | ✅ Web Animations, 200ms |
| 7 | Active nav indicator grows in | ✅ `ui-indicator-in` 300ms on `::before` |
| 8 | Table content fades in as one block after a tab switch (no per-row stagger) | ✅ `tbody` 200ms |
| 9 | Dialog enters; backdrop fades | ✅ `ui-modal-in` 220ms; backdrop opacity 220ms |
| 10 | Focus moves into the dialog; Esc closes it **without waiting** | ✅ closed in 20ms |
| 11 | Field validation border and ring transition | ✅ 150ms |
| 12 | Revealed fields ease in (`animate.enter`) | ✅ `ui-rise` 200ms |
| 13 | Confirmation uses the dialog motion instead of SweetAlert's bounce; Cancel deletes nothing | ✅ ✅ |
| 14 | Dropdown pops in | ✅ `ui-pop` 180ms |
| 15 | Tooltip fades after a delay | ✅ 300ms delay, 200ms in |
| 16 | Drawer slides in from the right | ✅ `ui-drawer-in` 300ms |
| 17 | Sidebar rail and group expand transitions; collapse works | ✅ 250ms; rail < 100px |
| 18 | KPI **does not** count again on an in-app revisit with the same value | ✅ `61 / 61` |
| 19 | Toast leaves with an exit animation, then is removed | ✅ `animate.leave` → `ui-toast-out`; removed after 150ms |
| 20 | Skeleton shimmers while a slow list loads; it is transform-only | ✅ `ui-shimmer` 1.4s on `::after` |
| 21 | Skeleton gone once data arrives; **a failed request also ends it** (no endless shimmer) | ✅ ✅ (API aborted: error pop-up shown, no skeleton) |
| 22–27 | Reduced motion: no animations or transitions; KPI final at once; no chart draw-in; dialog appears with no motion, fully opaque; spinner still turns at 1.6s | ✅ all |
| 28–32 | Phone 390: nav drawer slide 250ms; drawer on screen; navigating closes it; customer drawer full width; no overflow | ✅ all |
| — | No console errors (desktop, reduced, phone) | ✅ |

Frame strips (`strip-chart-0…4.png`, `strip-drawer-0…3.png`) show the chart curves morphing from 6 to 12 months over about 300ms, and the drawer gliding in. One mid-morph frame shows ApexCharts cross-fading the axis labels.

## 3. Performance

Measured with `requestAnimationFrame` deltas on a 120Hz display (8.3ms per frame), 1280×800, three repetitions each. **The machine was 33–50% busy with other applications throughout**, so an idle baseline was measured in the same session.

| Scenario | 1× CPU: worst frame | 4× CPU slowdown: worst frame | 4× with **motion off**: worst frame |
|---|---|---|---|
| Idle (nothing happening) | 15–18ms | 25–33ms | 9–17ms |
| Sidebar collapse / expand | 33–58ms | 208–292ms (3–4 frames > 34ms) | 267–383ms (1–3 frames > 34ms) |
| Chart range morph | 34–158ms (first switch only) | 308–592ms | 192–342ms |
| Dialog open | 25–92ms (first open only) | 284–442ms | 200–275ms |

**Reading:**
- **At normal speed, motion is smooth.** The only long frames are the first time each action runs, which is code and template preparation.
- **At 4×, the long frames come from the work underneath, not from the animation:** building the dialog's view, ApexCharts redrawing its SVG, and the main column re-laying out. Switching motion off leaves them about the same size.
- **The one place motion adds cost is the sidebar rail.** Animating `grid-template-columns` re-lays out the page on each frame of the 250ms, so with motion on there are 3–4 slow frames instead of 1–3. The same animation already existed in the classic theme. Phase 04 (shell) should animate the rail as an overlay with `transform` and reflow the content once.

**Fixed in this phase:**
- **Count-up:** now runs outside Angular's zone. Before, each frame of every KPI triggered a full app change-detection pass (about 54 per KPI per load).
- **Chart:** no longer destroyed and recreated on every range switch.
- **Skeleton shimmer:** now compositor-only (a transform), where it used to repaint its background every frame.
- **Entrances:** use `backwards` fill, so finished animations don't stay alive in the page.

## 4. Regression tests

**Full suite except `perf` (reused DB): 126/132.** Six failures, all classified:

| Test | Error | Cause | Evidence |
|---|---|---|---|
| a11y › New Enquiry keyboard | `Venue already booked on 12-Nov-2028` | Test data: a fixed-date booking left by an earlier run | ✅ passes on the fresh DB |
| flows › floor team ticks a task | `Venue already booked on 03-Dec-2026` | Test data: today's slots taken by the seed and earlier runs | ✅ passes on the fresh DB |
| flows › public enquiry page | no free day offered | Test data and settings state | ✅ passes on the fresh DB |
| flows › customer pays; booking confirms itself | not confirmed by the advance | Environment: my first preview API lacked `Portal__BaseUrl` (which `run-e2e.ps1` sets); afterwards, state left by other specs | ✅ passes on the fresh DB with the setting; fails again late in a long run in the same DB |
| sharing › send the customer their link | WhatsApp not disabled as expected | Settings state from other specs | ✅ passes on the fresh DB |
| credit › goodwill credit | HTTP 401 | **Test portability:** `credit.spec.ts:56` hard-codes `http://localhost:5096/api` instead of the configured API; on this machine that is **your own running API**, which rightly refused the test token (a read-only GET; nothing changed) | Would pass under `run-e2e.ps1` |

**Luxe-related specs on the fresh DB (after re-seeding): 119/125.** Six failures:

| Test | Cause | Evidence |
|---|---|---|
| roles › sales-manager / accounts; setup › modules switched off (3) | **Server-side stall:** Confirmed Events' request took 25s on the API, and the tests wait 15s for skeletons to clear | API log: at 19:16:43, seven unrelated endpoints (Audit, Insights, Payments, Events ×3) all answered in 18–25 seconds at once, so the server or database paused. Directly, the same call takes 13–41ms; three repeats of the exact path pass. The page clears its skeleton when the data arrives (at 28s). Same symptom as in Phase 02, before any motion work. |
| flows › session renews itself | Timing | ✅ passes when re-run alone |
| flows › customer pays… | DB state (as above) | Passed on the fresh DB earlier |
| flows › floor team… | Today's venues booked by the seed and earlier runs | Passed on the fresh DB earlier |

**Conclusion:** no failure is caused by the motion work. Recommended for the API side (outside this phase): investigate the periodic 20-second stalls (background jobs or SQL Express locking), and change `credit.spec.ts` to use `API`.

## 5. Responsive behaviour

| Width | Verified |
|---|---|
| 1440 / 1280 | All desktop motion checks; frame timing at 1280 |
| 1024 / 768 | Same CSS paths (no breakpoint-specific motion except the drawer nav below 992px); Phase 02 layout sweep unchanged |
| 390 | Nav drawer slide and scrim, navigation closes the drawer, customer drawer full width, no overflow, touch taps |
| 360 | Covered by Phase 02's sweep; motion adds no width or layout of its own |

Touch: hover lifts are cancelled on `hover: none` devices, tooltips are hidden there, and nothing functional depends on hover.

## 6. Not verified

- A physical low-end phone (4× CPU throttling on desktop Chrome was used as a proxy).
- Screen-reader announcements during motion (no motion hides or delays content from the accessibility tree; dialogs keep CDK focus handling).
- Video capture (needs Playwright's ffmpeg download; not done without your permission). Frame strips were used instead.
- Firefox and Safari: `<details>` height animation uses `::details-content` (Chrome 131+); other browsers open it without animation.
