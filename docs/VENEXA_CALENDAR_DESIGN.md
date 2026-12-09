# Venexa calendar: design

*Phase 07 · 04 Dec 2026 · Route `/admin/calendar` (`calendar.view`) · Component `usermodule/calenderdates` · Screens: `prototype-review/phase07/`*

## 1. What the calendar answers

"Which hall is taken, held or asked about on which day?" It does **not** answer "is this slot free?". Only a Confirmed booking takes a slot, per venue **and** time slot, and that question belongs to the server (`EventTimes/available`, asked on the enquiry form). The page says so in its subtitle and in the day panel.

## 2. Layout

1. **Page head:** Bookings kicker, title, the honest subtitle, **New enquiry** (`events.create`).
2. **Controls card:**
   - Previous / Today / Next. The buttons step a month in Month and Agenda views and a week in Week view; their names say which.
   - The period label (`.cal-month-label`; "30 Nov – 06 Dec 2026" in Week view).
   - View switch (`ui-seg`: Month · Week · Agenda) and the year list.
   - Month chips (Month and Agenda views).
   - **Halls** filter: one toggle per venue (`aria-pressed`). An excluded hall is faded and struck through, the last hall cannot be hidden, and **Show all halls** appears while a filter is on.
3. **This month** strip (Month and Agenda views): Confirmed, On hold (+ lapsed), Enquiries, Lost. Each booking is counted once, as the API states it, at the halls shown.
4. **The view:**
   - **Month:** hall rows × day columns.
     - Status by shape and colour (T38): confirmed filled, on hold half-filled, a lapsed hold the same shape in grey with a dashed edge, enquiry a ring, lost crossed out.
     - A small number where a hall has more than one booking that day; setup and clearing up hatched.
     - Today's column filled teal, the chosen day outlined, past days on a lighter ground.
     - Special dates in champagne with a lozenge (they used to be an alarm red).
     - The hall column sticks while the grid scrolls on narrow screens. Keyboard: one Tab stop, arrows move (`uiGridNav`), each cell speaks its hall, day and state.
   - **Week:** the same rows over seven days. Each booking is a named chip (guest, first slot, status edge and shape) that opens the booking. A week across a month end loads both months.
   - **Agenda:** the month as a list of days with bookings: date tile, guest, halls, slots, type, status badge, hold time, guests. **The phone's default.**
5. **Chosen day** panel: the day before, the day and the day after, with **New enquiry on <day>** (not for past days) and Close. The chosen day comes first on narrow screens.
6. **Key** (shapes and words), shared by all views.

The view and the hall filter are remembered on the device (`localStorage` `vx.calendar`). With nothing remembered, a screen 700px or narrower starts on Agenda.

## 3. States

| State | Month / Agenda | Week |
|---|---|---|
| Loading | Skeleton | Skeleton |
| Load failed | (month loads as before; the global error dialog) | "The week could not be loaded, so nothing can be said about these days." + Try again |
| Nothing this month | Agenda: empty state, with a different text when halls are filtered out | Blank cells (the key and the subtitle say what blank means) |
| Hold lapsed | Grey dashed shape, "Hold lapsed" badge, spoken as "hold lapsed" | Grey chip edge |

## 4. Decisions

- **No drag-and-drop:** a calendar gesture must never move a booking. Moving stays in **Move to another date…**, which previews and asks for a reason.
- **No "available" marking:** a blank cell is never labelled free (holds and enquiries do not block, and slots are per time of day).
- **Hold lapsed** is the one state the screen derives: Tentative with the server's `holdExpiresAt` in the past. It prevents a dead hold from looking live in the minutes before the server's sweep returns it to Open. No expiry is computed.
- **Hall filter is display-only:** it hides rows and filters the lists; it never changes a query.

## 5. Limits (API)

- A multi-day booking appears **on its first day only** (`Calenderview` groups events by `EventDate`). Its later days look blank. Fixing it needs the endpoint to place an event on every day it covers (gap C1 in `VENEXA_BOOKING_IMPLEMENTATION.md`).
- The payload has no pending-approval flag and only the lost reason's id, so the calendar cannot show "awaiting approval" or tell a cancelled booking from a lost enquiry (the key says "Lost or cancelled").
- Slots are named (Breakfast, Lunch …) without clock times, so there is no hour-by-hour day view.
