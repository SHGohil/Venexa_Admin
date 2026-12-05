# Screen timings (2026-12-05T08:31)

118 API calls over 44 pages. Server time: p50 4 ms, p95 123 ms, worst 178 ms.

## Slowest endpoints (server ms)

| Endpoint | Worst ms | Worst db commands | Calls | Pages |
|---|---|---|---|---|
| GET /Operations/day?date={date}&mine=false | 178 | 13 | 2 | /admin/operations, (direct) |
| GET /Events/{id}/status?exact=true&when=upcoming | 143 | 9 | 3 | /admin/dashboard, /admin/daily-report |
| GET /Setup/checklist | 137 | 9 | 2 | /admin/dashboard, /settings/setup |
| GET /FollowUps?view=upcoming&page={n}&pageSize={n} | 133 | 2 | 2 | /admin/dashboard, (direct) |
| GET /FollowUps?view=overdue&page={n}&pageSize={n} | 132 | 2 | 1 | /admin/dashboard |
| GET /Calenderview/{id}/{id} | 123 | 8 | 2 | /admin/calendar, (direct) |
| GET /Eventdetailsforcalender/{id}?date={date}T00:00:00 | 85 | 7 | 1 | /admin/calendar |
| GET /Insights?from={date}&to={date} | 67 | 20 | 6 | /admin/dashboard, /admin/insights, (direct) |
| GET /Insights/filters | 41 | 3 | 1 | /admin/insights |
| GET /Audit/alerts?days={n} | 36 | 2 | 1 | /admin/dashboard |
| GET /LostReasons | 36 | 1 | 3 | /admin/daily-report, /admin/calendar, /settings/approvals |
| GET /LeadSources | 32 | 1 | 4 | /admin/daily-query, /admin/daily-report, /admin/calendar, /settings/approvals |
| GET /Payments/outstanding | 28 | 7 | 3 | /admin/dashboard, /admin/payments, (direct) |
| GET /SpecialDates | 27 | 1 | 3 | /admin/daily-report, /admin/calendar, /settings/specials |
| GET /Reports?date={date}T08:31:21 | 26 | 9 | 1 | /admin/dashboard |
| GET /Operations/event/{id} | 26 | 12 | 1 | /admin/operations/event/1809 |
| GET /Privacy/due | 23 | 5 | 2 | /settings/privacy, (direct) |
| GET /Accounting/preview?from={date}&to={date} | 17 | 8 | 2 | /admin/accounting, (direct) |
| GET /FunctionSheets/event/{id} | 17 | 8 | 1 | /admin/function-sheets/event/1809 |
| GET /Quotes?page={n}&pageSize={n}&status=Sent | 15 | 2 | 1 | /admin/dashboard |
| GET /Events/{id}/status?page={n}&pageSize={n} | 10 | 11 | 2 | /admin/confirmed-events, (direct) |
| GET /EventNotifications | 10 | 8 | 2 | /admin/notification, (direct) |
| GET /FollowUps?view=today&page={n}&pageSize={n} | 9 | 2 | 2 | /admin/dashboard, /admin/follow-ups |
| GET /Assist/attention | 8 | 4 | 1 | /admin/assistant |
| GET /Quotes?page={n}&pageSize={n} | 8 | 2 | 1 | /admin/quotes |
| GET /Reports?date={date}T08:31:22 | 7 | 9 | 1 | /admin/todays-events |
| GET /Events/{id}/status?exact=true&from={date}&to={date} | 6 | 9 | 1 | /admin/dashboard |
| GET /FollowUps/summary | 6 | 1 | 2 | /admin/dashboard, /admin/follow-ups |
| GET /Invoices?page={n}&pageSize={n} | 6 | 2 | 1 | /admin/invoices |
| GET /Calenderview/{id} | 6 | 8 | 1 | (direct) |

## Most database commands per call

| Endpoint | Worst ms | Worst db commands | Calls | Pages |
|---|---|---|---|---|
| GET /Insights?from={date}&to={date} | 67 | 20 | 6 | /admin/dashboard, /admin/insights, (direct) |
| GET /Operations/day?date={date}&mine=false | 178 | 13 | 2 | /admin/operations, (direct) |
| GET /Operations/event/{id} | 26 | 12 | 1 | /admin/operations/event/1809 |
| GET /Events/{id}/status?page={n}&pageSize={n} | 10 | 11 | 2 | /admin/confirmed-events, (direct) |
| GET /Users | 5 | 10 | 1 | /settings/users |
| GET /Events/{id}/status?exact=true&when=upcoming | 143 | 9 | 3 | /admin/dashboard, /admin/daily-report |
| GET /Setup/checklist | 137 | 9 | 2 | /admin/dashboard, /settings/setup |
| GET /Reports?date={date}T08:31:21 | 26 | 9 | 1 | /admin/dashboard |
| GET /Reports?date={date}T08:31:22 | 7 | 9 | 1 | /admin/todays-events |
| GET /Events/{id}/status?exact=true&from={date}&to={date} | 6 | 9 | 1 | /admin/dashboard |
| GET /Payments/event/{id} | 4 | 9 | 1 | /admin/payments/event/1809 |
| GET /Calenderview/{id}/{id} | 123 | 8 | 2 | /admin/calendar, (direct) |
| GET /Accounting/preview?from={date}&to={date} | 17 | 8 | 2 | /admin/accounting, (direct) |
| GET /FunctionSheets/event/{id} | 17 | 8 | 1 | /admin/function-sheets/event/1809 |
| GET /EventNotifications | 10 | 8 | 2 | /admin/notification, (direct) |
| GET /Calenderview/{id} | 6 | 8 | 1 | (direct) |
| GET /Eventdetailsforcalender/{id}?date={date}T00:00:00 | 85 | 7 | 1 | /admin/calendar |
| GET /Payments/outstanding | 28 | 7 | 3 | /admin/dashboard, /admin/payments, (direct) |
| GET /EventChangeRequests?status=pending | 5 | 7 | 1 | /settings/approvals |
| GET /Privacy/due | 23 | 5 | 2 | /settings/privacy, (direct) |
| GET /Rooms | 5 | 5 | 1 | /settings/rooms |
| GET /Assist/attention | 8 | 4 | 1 | /admin/assistant |
| GET /FunctionSheets?from={date}&to={date} | 4 | 4 | 1 | /admin/function-sheets |
| GET /Insights/filters | 41 | 3 | 1 | /admin/insights |
| GET /Settings/business | 5 | 3 | 2 | /admin/quotes, /settings/business |
| GET /FollowUps?view=upcoming&page={n}&pageSize={n} | 133 | 2 | 2 | /admin/dashboard, (direct) |
| GET /FollowUps?view=overdue&page={n}&pageSize={n} | 132 | 2 | 1 | /admin/dashboard |
| GET /Audit/alerts?days={n} | 36 | 2 | 1 | /admin/dashboard |
| GET /Quotes?page={n}&pageSize={n}&status=Sent | 15 | 2 | 1 | /admin/dashboard |
| GET /FollowUps?view=today&page={n}&pageSize={n} | 9 | 2 | 2 | /admin/dashboard, /admin/follow-ups |
