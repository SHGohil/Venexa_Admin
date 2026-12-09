# Venexa availability and holds: validation

*Phase 07 · 04 Dec 2026 · How the screens present availability, holds and conflicts, and how each claim was checked. Rules: `VENEXA_BOOKING_WORKFLOW_MAPPING.md` §1.*

## 1. Principles applied

1. **The server decides availability.** Only a Confirmed booking takes a slot, per venue and time slot (`Bookings` primary key, `BookingConflicts`, 409). No screen marks a day or slot "available".
2. **A blank calendar cell is not "free".** It means nothing is recorded there. The calendar subtitle and the day panel say so, and the day panel points to the enquiry form, where `EventTimes/available` answers which slots are free.
3. **A failed check is never read as "free".** New Enquiry used to offer every slot, unmarked, when the free-slot call failed. It now says "Could not check which slots are free on that date. Check the Calendar before promising one." The calendar's week view says "nothing can be said about these days" on failure. The Daily Report and booking page say a load failed instead of showing an empty list.
4. **Holds are shown as holds.** "On hold" (half-filled shape, amber), never as booked. A hold whose server expiry has passed is shown as **Hold lapsed** (grey, dashed) until the server's sweep returns it to Open. The screen compares `holdExpiresAt`, sent in UTC with a `Z`, with the clock; it computes no expiry. Extending stays the existing `POST Events/{id}/hold/extend` (`holds.manage`).
5. **No gesture changes a booking.** No drag-and-drop; Move previews on the server and needs a reason; edits follow the edit rule (approval by permission).

## 2. Checks

| # | Claim | How checked | Result |
|---|---|---|---|
| 1 | The calendar asks only the existing endpoints, and fewer of them | Network log on load (Playwright, preview stack): `Calenderview/2026/12`, `Eventdetailsforcalender/0`, `SpecialDates`, plus `LeadSources` and `LostReasons` (still loaded by its `ngOnInit`; candidates for removal) and the shell's `me` and `EventNotifications`. Before: also `Calenderview/2026` (the whole year), venues, types, statuses and food types, and the month twice | Pass |
| 2 | Week view across a month end asks both months | 30 Nov – 06 Dec 2026 showed Monday 30 Nov from the November answer | Pass (screen `cal-week-*`) |
| 3 | Free slots on a calendar-started enquiry come from the server | `bookings.spec` "a chosen day starts a new enquiry …" waits for `GET EventTimes/available` after a venue is chosen | See `VENEXA_BOOKING_UI_VALIDATION.md` |
| 4 | Booked slots are still marked "(booked)" and cannot be picked | `a11y.spec` New Enquiry test (unchanged) | See validation report |
| 5 | A clash on save is refused by the server and shown in the dialog | `flows.spec` "editing a booking" 409 test (unchanged) | See validation report |
| 6 | Move refuses a date another confirmed booking holds | `postpone.spec` (unchanged) | See validation report |
| 7 | An active hold shows its server expiry; a lapsed one is not shown as active | Active: holds with a future `holdExpiresAt` showed "held until …" (list, agenda, booking page). Lapsed: one hold in the throwaway preview copy was back-dated two hours by SQL and the booking page opened before the server's sweep: "Hold lapsed" badge, the warning note ("ran out on 04 Dec 2026, 10:24 am … goes back to Open on the server's next check unless the hold is extended"), and the hold panel's "Hold lapsed" line with Extend still offered | Pass (screens `lapsed-page.png`) |
| 8 | The hold panel's Extend hold still works | On the booking page of a Tentative booking (preview copy): **Extend hold** sent `POST Events/1819/hold/extend`; the panel moved from "06 Dec, 11:24 pm" to "09 Dec, 11:24 pm" and the toast said "It now lasts until 09 Dec 2026" | Pass (manual, scripted) |
| 9 | Cancelled shows as Cancelled, not as a free day | Booking table and page read Lost + reason "Booking cancelled" (`BookingCancellations.cs:183`); `people.spec` cancels a booking | See validation report |
| 10 | Approving a change re-checks conflicts; declining changes nothing | API behaviour, unchanged; `sharing.spec` covers the request path | See validation report |

## 3. Not verifiable from the screens

- Releasing a hold: there is no release action in the app; a hold ends when the status changes or the server's sweep lapses it.
- Double-booking prevention itself (the database key). It is covered by the API's own tests, not re-run here.
- The 15-minute hold sweep. It is a server job; the preview API was started with the e2e settings.
