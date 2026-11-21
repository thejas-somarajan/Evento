# Evento staging walkthrough

This app uses the real staging backend. Browser tests use separate mocked responses; production screens do not load test fixtures.

1. Sign in with the staging Owner account supplied by the backend team.
2. Add stock, assignment roles, vehicles, and test staff under Stock, Settings, Accounts, and Staff.
3. Create an event or rental from Calendar/Rentals. Allocate stock and assign a permanent lead and workers. Confirm the booking; shortages display requested, available, and missing quantities, with holder details when supplied.
4. Staff sign in with their own phone/password. Pending signups wait for approval; forced password changes appear before operational screens.
5. Open a booking/assignment for Tasks, dispatch, event photos, and applicable event cash actions. Workers only receive sanitized assigned-booking data.
6. For a booking whose return window has opened, submit balanced return counts, serialized-unit outcomes, and required damage evidence. The backend completes the booking and updates stock atomically.
7. In Accounts, review backend totals, booking drilldowns, payroll months, payment history, and Event cash. A permanent worker can request and settle cash; supervisors record handover, approve, and reopen settlements.
8. In a completed event gallery, select photos and publish a guest link. Use **Preview in this app** for localhost verification. A separate signed-out browser can open the token route. Rotating or revoking the link invalidates old metadata and photo access.
9. Open Stock → Company assets to add, edit, retire, or restore equipment outside rental inventory.
10. Review Reports and attendance. All amounts are integer paise on the wire; displayed dates/times are IST.

Identifiable records named `Integration …` may exist from staging verification. No shared owner password was changed. Do not use staging for production records.
