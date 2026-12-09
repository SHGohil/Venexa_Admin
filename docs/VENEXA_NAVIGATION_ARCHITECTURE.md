# Venexa navigation architecture

*Phase 04 · 03 Dec 2026 · Source of truth: `NavService.allMenuItems` (`src/app/shared/services/nav.service.ts`). One list drives the sidebar, the Ctrl K page finder, the page kicker and the breadcrumb.*

## 1. Principles

- **Group by what the venue team is doing:** selling, holding dates, running the day, collecting money, reading the numbers, setting up, administering.
- **Nothing new, nothing removed:** the same 40 items, with the same paths, titles and permissions. A script compared the old and new lists before writing and refused to continue on any difference.
- **Permissions decide visibility, as before:** each item names its permission, and a heading shows only when at least one item under it is visible. No per-role menus.
- **No new routes, no renamed routes:** guards unchanged.

## 2. Final structure

| Group | Item | Route | Permission | Icon |
|---|---|---|---|---|
| *(top)* | Dashboard | `/admin/dashboard` | `dashboard.view` | home |
| **Sales** | New Enquiry | `/admin/daily-query` | `events.create` | edit |
| | Daily Report | `/admin/daily-report` | `reports.view` | bar-chart |
| | Follow-ups | `/admin/follow-ups` | `followups.view` | phone |
| | Customers | `/admin/customers` | `customers.view` | users |
| | Assistant | `/admin/assistant` | `assist.use` | star |
| | Messages | `/admin/messages` | `messages.view` | message |
| **Bookings** | Calendar | `/admin/calendar` | `calendar.view` | calendar |
| | Confirmed Events | `/admin/confirmed-events` | `events.view` | check-circle |
| | Change Requests | `/settings/approvals` | `changerequests.view` | git-pull *(new)* |
| **Event operations** | Today's Events | `/admin/todays-events` | `reports.view` | sun *(new)* |
| | Day Operations | `/admin/operations` | `operations.view` | activity |
| | Function Sheets | `/admin/function-sheets` | `functionsheets.view` | clipboard |
| **Finance** | Quotes | `/admin/quotes` | `quotes.view` | file |
| | Invoices | `/admin/invoices` | `invoices.view` | receipt |
| | Payments | `/admin/payments` | `payments.view` | wallet |
| | Cancellations | `/admin/cancellations` | `reports.view` | x-circle |
| | Accounts Export | `/admin/accounting` | `accounting.export` | book |
| **Insights** | Business Reports | `/admin/insights` | `reports.view` | trending |
| | Notification | `/admin/notification` | `notifications.view` | bell |
| **Settings** *(setup checklist order, T34)* | Getting Set Up | `/settings/setup` | `settings.manage` | list-check *(new)* |
| | Business Profile | `/settings/business` | `settings.manage` | briefcase |
| | Master Data | `/settings/master-data` | `lookups.manage` | database |
| | Rooms | `/settings/rooms` | `lookups.manage` | layers |
| | Rate Card | `/settings/rate-card` | `quotes.view` | tag |
| | Packages & Seasons | `/settings/pricing` | `quotes.view` | package *(new)* |
| | Cancellation Policy | `/settings/cancellation` | `settings.manage` | percent |
| | Privacy | `/settings/privacy` | `settings.manage` | lock |
| | Import from Excel | `/settings/import` | `settings.manage` | upload *(new)* |
| | Customer Portal | `/settings/portal` | `settings.manage` | globe |
| | Documents & Email | `/settings/documents` | `settings.manage` | mail *(new)* |
| | Website Enquiries | `/settings/public-enquiry` | `settings.manage` | monitor *(new)* |
| | Automations | `/settings/automations` | `settings.manage` | zap *(new)* |
| | Accounting & Calendar | `/settings/accounting` | `settings.manage` | link *(new)* |
| | Standard Checklist | `/settings/checklist` | `operations.view` | list *(new)* |
| | Assistant Settings | `/settings/assistant` | `settings.manage` | sliders |
| | Special Dates | `/settings/specials` | `specialdates.view` | gift *(new)* |
| **Administration** | Users | `/settings/users` | `users.view` | user |
| | Roles | `/settings/roles` | `roles.manage` | shield |
| | Access Log | `/settings/audit` | `audit.view` | eye *(new)* |

**What moved, and why**

| Before | After | Reason |
|---|---|---|
| Bookings: New Enquiry, Today's Events, Daily Report, Business Reports, Confirmed Events, Calendar, Day Operations, Function Sheets | Split into **Sales** (enquiry work), **Bookings** (dates held and confirmed), **Event operations** (the day itself), **Insights** (reports) | The old "Bookings" group mixed four different jobs |
| Billing | **Finance** | Wording; Accounts Export moved last |
| Setup | **Settings** | Wording; order unchanged (the checklist's order) |
| Admin: Users, Roles, Change Requests, Access Log, Notification | **Administration**: Users, Roles, Access Log; Change Requests → Bookings; Notification → Insights | Approving a booking change is booking work; the notification feed is activity reading |
| ≈ 9 duplicated icons (tag, inbox, globe, check-circle, clock, star, calendar, activity) | One distinct icon per item, same feather outline style (12 added to `<app-svg-icon>`) | Scanning the rail by icon |

The suggested IA in the brief was evaluated. "Run of Show", "Tasks", "Staff", "Rooms and Layouts", "Integrations" and "Analytics" are tabs or settings inside existing pages, not routes, so they were **not** added as menu entries (no fake destinations). "Rooms" is the existing settings page.

## 3. Sidebar behaviour

| State | Behaviour |
|---|---|
| Desktop ≥ 1280 | Full sidebar (252px), opens expanded |
| 992–1279 (small laptop, tablet landscape) | **Opens as the icon rail** (76px); the menu button expands it |
| < 992 (tablet portrait, phone) | Off-canvas drawer (280px) over a tinted scrim; closed on arrival |
| Groups | Collapsible; the group holding the current page opens itself, and on the dashboard the first group (Sales) does. Opened groups stay open while you move around (in memory; not persisted, as before). |
| Rail | All items as icons; group headings become thin dividers; each item has a native tooltip (`title`, rail only), which isn't clipped by the scrolling sidebar |
| Active item | `aria-current="page"`, white text, champagne icon and a 3px champagne bar: recognisable by shape and weight as well as colour |
| Keyboard | Group headings are buttons with `aria-expanded`/`aria-controls`; items of closed groups leave the Tab order (`tabindex=-1`, `visibility: hidden`) |
| Phone | Esc closes the drawer and returns focus to Menu; tapping the scrim closes it; **choosing a page closes it at any window width** (previously only if the app had been opened narrow) |
| Logo and breadcrumb root | Go to `PermissionService.homePath()`. **Previously they linked to `/`, which redirects to the sign-in page**, so a signed-in person clicking the logo landed on the login form. |

## 4. Where navigation context appears

| Place | Shows | Source |
|---|---|---|
| Sidebar | The group and the active item | `NavService` + `routerLinkActive` |
| Header breadcrumb | `Venexa ◇ Page`, or on a detail page `Venexa ◇ Page (link) ◇ Detail` | Longest menu path the URL starts with; the detail name is the route's own `title` (e.g. "Event payments · Venexa" → "Event payments") |
| Page kicker | The menu group ("Finance") above the page title | `PageHeaderComponent` derives it when a page sets none |
| Ctrl K finder | Each page with its group | Same list |

## 5. Role-based behaviour (verified)

| Test user (role) | Menu items shown = permitted items | Lands on | Forbidden URL `/settings/users` |
|---|---|---|---|
| e2e_admin (Admin) | 40 / 40 | Dashboard | allowed (Admin) |
| e2e_seller (E2E seller) | 13 / 13 | Dashboard | → Dashboard |
| e2e_viewer (calendar only) | 2 / 2 | Calendar | → Calendar |
| Sales Manager template | 24 / 24 | Dashboard | allowed (`users.view`) |
| Accounts template | 16 / 16 | Dashboard | → Dashboard |
| Operations template | 8 / 8 | Confirmed Events | → Confirmed Events |
| Floor staff template | 6 / 6 | Calendar | → Calendar |

No role shows an empty group heading. Expected lists were computed from each user's real `GET /api/me` permissions.
