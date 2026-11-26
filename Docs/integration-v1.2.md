# Contract v1.2 integration guide

## Architecture and configuration

The frontend uses the staging API directly with `credentials: "include"`. Authentication is restored from `/auth/session`; passwords, session cookies, operational records, and image bytes are not persisted in browser storage. React Query holds role-scoped data in memory. Logout and expiry cancel and remove private queries.

`NEXT_PUBLIC_API_BASE_URL` is the only frontend API setting. Use `http://localhost:3000`; a different hostname or port needs backend CORS approval. No deployment was performed.

Requests use API category enums, integer paise, UTC `Z` timestamps, and IST date presentation. Authenticated POST operations outside `/auth/*` carry idempotency keys. Exact retries retain their identity; successful submissions reset it. Automatic mutation retries are disabled. Lists expose cursor-based Load more controls.

User-facing error text is translated centrally in `src/lib/errors.ts`. API codes, raw validation messages, internal field names, and request IDs are retained for debugging but not rendered in error banners. Field errors use familiar form labels and corrective instructions. Local form guidance uses `UserInputError`; unexpected exceptions receive a generic recovery message. Page-level error boundaries and missing-page screens provide recovery actions. Account phone numbers are normalized before submission; passwords are never trimmed or otherwise changed. Show/Hide controls and a login whitespace hint help users check what they entered.

`FeedbackProvider` lives above route content and query-cache resets. Each complete user action owns a two-second result banner through `useOperation`: forms encompass uploads and the final write, and shared buttons await returned action promises. `useWrite` retains error details but does not emit a second notification. Async buttons and submit buttons expose `aria-busy`, show a spinner with a progress label, and prevent duplicate submissions. A failed refresh/pagination query is treated as failure even though React Query resolves its promise with an error state. Native validation announces one failed attempt, rather than one banner per invalid field. Background reads do not produce success notifications; inline validation remains available after transient banners expire.

All dropdowns use `src/components/Select.tsx`, re-exported from the shared UI module. Its custom combobox/listbox uses the app theme and renders outside scrolling panels to avoid clipping. `FieldContext` provides stable label/hint associations. A hidden native select preserves existing `onChange` values, named form fields, browser-required validation, resets and disabled fieldsets. Menus support pointer/touch selection, arrows, Home/End, type-ahead, Enter/Space, Tab commit and Escape cancellation. Escape closes an open menu before its surrounding dialog. Keyboard interaction is based on the [WAI-ARIA select-only combobox pattern](https://www.w3.org/WAI/ARIA/apg/patterns/combobox/examples/combobox-select-only/); the application browser suite verifies the implemented interactions.

Standalone navigation actions use the shared `LinkButton` with the `soft` brand variant, rounded borders, icons and a 44-pixel minimum touch target. Gallery booking/preview actions share the page-header action group; booking links in attendance, ledger and cash records, map links and gallery share/preview links use the same treatment. External targets and safe link attributes are forwarded by the shared component. Buttons and button links share visible keyboard focus states.

Generated types come from `openapi-v1.2.json`, refreshed from staging on 2026-11-26. The published contract now contains 121 operations across 97 paths, including salary advances and a quantity-conversion operation. The frontend does not expose the latter while individual stock tracking remains paused. Successful responses include binary image streams and empty 204 responses. Screen types reference the generated response schemas; lightweight runtime envelope guards remain as defensive checks. `verified-responses-v1.2.json` contains historical staging samples with identifiers, phones, and guest tokens replaced; it is documentation, never runtime seed data.

## Design restoration audit

The visual reference is commit `54aa57d` (18 November 2026), including its inherited shared theme and earlier screens. The API-connected checkout was based on `19c70b2`; replacing its prototype routes lost the later layouts. The restoration adapts the reference components to current response schemas and server capabilities. It does not restore the prototype store, demo records, client-side permission calculations or operational calculations.

The main UI palette was updated on 25 November 2026 to the user's gold-and-white reference: white surfaces, warm gold accents and focus states, charcoal text and primary actions, and gold/silver chart series. Shared tokens live in `src/app/globals.css`; calendars, galleries, stock legends and app icons use the same palette. Logo paths and icon dimensions are retained. This update changes presentation colours and shadows while preserving the page structure, typography, spacing, navigation, responsive breakpoints and workflows. Semantic success/error colours remain available for operational feedback.

Theme validation passed 74 unit tests, all 152 production desktop/mobile browser checks, type checking, formatting, production build and whitespace checks. Global/gallery CSS layout declarations and logo geometry were compared with the prior version. Core text/background combinations meet a 4.5:1 contrast ratio. Desktop/mobile screenshots were reviewed for the dashboard, worker home, accounts and sign-in screens.

The subsequent theme revision replaces the brown/brass fills with saturated yellow-gold (`#e8ba2b`) on primary actions, active navigation, tabs, calendar selections and card icons. Charcoal labels provide contrast on these brighter fills, while small text and focus indicators use a deeper yellow-gold. Surfaces and borders are more neutral white, and the existing icon artwork uses a brighter gold gradient. Layout, typography and workflows are retained. The user approved this revision for GitHub publication on 25 November 2026.

Secondary action buttons, including the dashboard's New booking action, use a darker gold fill (`#d5a71d`) and a visible gold border to stand out on light surfaces. Soft action links have stronger gold outlines. The dashboard's previous borderless white-button override is removed; button sizes, labels and actions are retained.

The calendar revision uses the owner attendance month-grid pattern on mobile and desktop, including the dashboard's embedded calendar. Every date displays only its numeric non-cancelled booking count, without a booking label; selecting it lists that day's events and rentals in start-time order, with separate approved-leave cards. Bookings spanning multiple IST dates count on every overlapping day, excluding an exact midnight end from the following day. Month navigation, Today and date jumps preserve selection-based browsing; New booking and Add booking prefill the selected date. Workers continue to use only their assignment feed and see a partial-count notice and Load more when further pages remain. No backend write or deployment is required.

Calendar validation passed 74 unit tests, all 156 production desktop/mobile browser checks, TypeScript, formatting and the production build. New browser regressions cover daily counts, multiple booking cards, cancelled bookings, approved leave, IST midnight boundaries, keyboard selection, inclusive visible-grid queries, month/year navigation, date jumps and leap day. Screenshots use mocked calendar data; live staging verification remains with the user.

| Reference area | Restored live implementation |
| --- | --- |
| Shared theme, authentication, branding, cards, fields and tabs | Existing colour tokens, local font, split login layout, sidebar, rounded controls and typography retained; async buttons, friendly errors and custom select preserved |
| Shell and owner navigation | Five mobile destinations (Home, Calendar, Rentals, Accounts, More), role-aware More cards, desktop groups, avatar account card, date header, alert popover, contextual active links; Me remains reachable |
| Dashboard and calendar | Greeting hero, owner summary with icons, attention panel, compact bookings, manager check-in, embedded calendar; attendance-style month grid with daily booking counts and selected-date booking cards on mobile and desktop |
| Accounts overview | Income/expense/net cards, chart with table alternative, category disclosures, five summary/drill-down cards, income/expense/all ledger tabs and independent ledger month |
| Accounts details | Events, rentals, salaries, temp payments and temp expenses routes; month-preserving back links, rental category control, searchable lists, payment metrics/dialogs, linked entries and existing cash operations |
| Search and month controls | Search icon/clear action and themed month menus; earlier/later month expansion supports arbitrary API months; permitted detail pages retain All months |
| Attendance and leave | Active staff cards, person filter, month calendar, distinct-staff counts, selected-day shift cards, overnight/edited badges, correction dialog and leave tab |
| Today, schedule and assignment | Narrow worker layouts, compact venue/time/role cards, lead/logistics detail, upcoming/earlier groups, own-task checkboxes, grouped team tasks and removed-task history; temporary workers see a simple assignment plus their tasks |
| Booking detail and forms | Framed header, progress and next-action guidance, icon/count tabs, quick event advance and gallery access, staff rows/assignment dialog, existing WhatsApp preview; current create/edit payloads retained |
| Return checklist | Physical item checks, expandable damaged/missing counts, conditional photo evidence, checked progress and final confirmation; balanced counts, upload validation and legacy full-return safeguards retained |
| Stock and rentals | Date-window availability panel, free/held stock bars and compact stock rows; rental status tabs, due/returned dates, line statuses/exceptions and dispatch/return links |
| Staff, expenses and profile | Approval panel, searchable staff rows/avatars/payment dialogs and signup-link action; stacked worker cash/expense controls, personal check-in/history, leave and password controls |
| Infrastructure | Dedicated vehicle/company asset view, preserving live create/edit/retire/restore operations and existing access from other screens |
| Reports | Combined business overview, finance chart/table, category breakdown and booking, stock, damage/repair, attendance, payroll and vehicle panels; detailed report selection retained |
| Galleries | Compact collection list, event detail/back links, draft selection preview, exact reference mosaic CSS, full-screen keyboard photo viewer and gallery navigation; private previews use credentialed blob images |

The intentional omissions are recorded in the hidden-features PDF: individual stock tracking is paused (HF-001), profile photos lack an API (HF-002), audit history lacks a reader API (HF-003), and the duplicate booking Date shortcut is hidden (HF-004). Demo reset/storage warnings are obsolete after server integration. The gallery-list response has no cover photo, so the reference's image-icon fallback is used. Real API enum values, integer paise, stricter account/password validation, cursor pagination, authorization and canonical share URLs take precedence over prototype-only data assumptions. Paginated attendance counts explicitly identify partial loaded history.

Regression coverage includes desktop/mobile navigation and missing routes, month-aware accounts drill-downs, overnight attendance and exclusive date boundaries, draft/private and public gallery viewers, worker privacy/task completion, reports overview, return confirmation, shortages, image streams, uploads, authentication, notifications and dropdown interactions. `DESIGN_REVIEW=1` saves temporary screenshots from the browser checks for visual inspection.

Validation after restoration: 55 unit tests and 104 production browser checks passed across desktop and mobile, plus formatting, TypeScript, production build and whitespace checks. The real staging smoke passed all 17 office screens, including the restored routes. It only read operational data and revoked its verification session.

## Verified contract details

The salary-advance integration uses the published salary schemas and `Session.features.salaryAdvancesV1`; controls appear only when an authenticated session advertises that feature. Permanent workers get own-payroll and request/history controls on Today and Me, while authorized office users review and record actual handovers in Salaries. Approval never posts a payment. Salary due alerts link to the exact staff/month payroll dialog, including navigation from an already-open Salaries page. The [salary contract and verification status](salary-advances-v1.md) distinguish published/read-only checks from authenticated behavior still to be accepted manually. No financial records, backend deployment or GitHub push were performed during this frontend check.

- The live JSON now specifies **121 operations / 97 paths**, version **1.2.0**. The older PDF and 110-operation snapshot predate the salary and quantity-conversion additions.
- Upload purposes are `stock`, `gallery`, `work`, `damage`, and `bill`. The PDF mentions profile uploads, but the live request schema has no profile purpose or attachment operation. The signup photo control is removed.
- Success uses `{ data }`; paginated results use `{ data: [], nextCursor }`. `204` responses have no JSON.
- Worker Today and assignment lists contain rows with nested `booking`, capabilities, role information, logistics, and task progress. Full operational datasets are not loaded for workers.
- Dashboard and calendar bookings are summaries; they are not full booking-detail objects. Approved calendar leave contains `userId`, name and dates, without a leave ID or reason.
- Rental rows contain a nested `booking`, operational fields and allocation/return lines.
- Alerts contain `target: { type, id? }`, not a frontend URL. They are mapped to the appropriate app screen.
- Return reads contain `state`, `allocations`, and `checklist`; submitted checklists include lines and immutable evidence. Submission returns the completed booking and checklist. Returns require the backend return window to be open.
- Gallery reads contain photos and `publication`; publication uses `status`, `shareUrl`, and `publishedAt`. Guest photos use public `url` paths.
- Stock conflicts declare `error.shortages: ShortageItem[]` with `requestedQuantity`, `availableQuantity`, and `shortageQuantity`. The reader also normalizes previous staging `neededQty`/`availableQty` fields and preserves valid optional holder details. Malformed shortage details do not replace the original API error. Screens show needed, available, and missing quantities without requiring holders.
- `/attendance` uses an exclusive `to` boundary; the UI converts the chosen final IST date to the following date. Calendar, assignments and booking report date ranges include their final date.
- `/calendar` accepts IST dates with `from <= to` and a maximum 93-day span. The month grid requests inclusive dates covering every visible cell (including adjacent-month dates), at most 42 days. `/bookings` range filters require both UTC timestamps, with `to > from`.
- Booking bodies omit optional blank strings rejected by minimum-length/URI validation. Status transitions use dedicated operations.

## Temporary stock simplification

Individual stock tracking is hidden by `features.individualStockTracking = false` in `src/lib/features.ts`. New stock explicitly sends `isSerialised: false` and the entered `openingQty`. Counting units default to `pcs`; numbers alone are rejected in that descriptive field. Individual-unit management, new allocation choices and per-unit return selectors are hidden. Quantity-based stock, allocation and return flows remain available.

Existing individually tracked items are not migrated: they stay visible, with metadata/photos and retire/restore controls, but stock quantity edits and new allocations are unavailable in the simplified UI. Existing allocations retain dispatch/removal. Full undamaged returns remain supported; damaged/missing outcomes for those older allocations are unavailable until the individual workflow returns or a backend conversion path exists. Backend endpoints, unit identities and history are preserved. The current contract cannot patch an item's tracking mode.

The [hidden-features register](../output/pdf/evento-hidden-features.pdf) records this decision plus the previously omitted profile-photo and audit-history controls. Its editable source is `Docs/hidden-features.json`; regenerate it with `python3 scripts/generate-hidden-features-pdf.py` after future changes.

## Simplified booking date controls

`features.standaloneBookingDate = false` hides the duplicate Date-only shortcut in the shared event/rental creation and editing form. Start date and time is the date source for slot presets. Changing its calendar day shifts the End day by the same amount, retaining the end time and multi-day span; changing a slot applies its preset times to the current Start and End days. Calendar-prefilled dates still initialize the form. Both timestamps remain required and are submitted as UTC `startAt`/`endAt`; stored bookings and API schemas are unchanged. HF-004 in the hidden-features register records the reason, scope and restoration steps. Validation passed 55 unit tests, 108 production desktop/mobile browser checks, formatting, type checks and production build; all three updated PDF pages were rendered and visually reviewed.

## Backend fixes and deployment coordination

1. **Image streams:** successful private and public image streams now include credentialed CORS for `http://localhost:3000` and `Vary: Origin`. Both photo preflights return 204 before authentication. Tested 401/404 responses preserve CORS. `PrivateImage` uses a credentialed, no-store fetch and a blob URL; failed requests show an unavailable state. There is no native-image fallback or viewer/cache-busting query string. Blob URLs are revoked on release, and aborted requests cannot create stale previews.
2. **Image caching:** verified expense attachment bytes use `Cache-Control: private, no-store`; public gallery bytes use `no-store`. Ordinary authenticated gallery photos may use `private, max-age=300`; the frontend still requests `no-store`. The backend team also reports no-store treatment for other sensitive operational photos.
3. **Guest share origin:** backend `shareUrl` is computed from `PUBLIC_APP_URL` and the existing token on read. The current value still produces `https://stage.evento.pages.dev/g/...`. The frontend preserves that canonical URL and provides **Preview in this app** for local verification. Give the backend team the exact deployed origin for `PUBLIC_APP_URL` and `CORS_ALLOWED_ORIGINS`; existing galleries need no migration. Details are in [the deployment guide](deployment.md).
4. **Unsupported prototype UI:** no audit-log reader or profile-photo attachment endpoint exists. Both controls are removed. Owner bootstrap remains an infrastructure operation and has no frontend control.

## Validation evidence

Verified on staging using identifiable `Integration …` records and separate Manager, Permanent and Temporary accounts. The shared owner password was not changed. Test staff completed their own required password changes.

- Real browser owner login, cookie restoration, main operational screens and logout.
- Raw image upload → completion → attachment; authorized private image display; public photo display in a separate signed-out browser.
- Assignment/task creation, temporary-worker completion and supervisor reopening.
- Check-in/check-out, leave approval, payroll month/payment, fuel and booking reports.
- Cash request → handover → receipt settlement → approval → reopening → corrected settlement → approval.
- Quantity and serialized rental returns with damage/missing evidence, stock repair, purchase/void reversal, insufficient-stock confirmation and archival.
- Gallery selection, publication, rotation, revocation, and denial of the old token.
- Asset creation, retirement and restoration.

`npm test` covers transport, idempotency, cursor handling, error normalization, cache isolation, upload retries/context, session routing and preserved WhatsApp behavior. `npm run test:e2e` covers desktop/mobile screen flows with mocked APIs. `npm run smoke:staging` performs a read-only real-browser smoke with credentials supplied at runtime.

The 2026-11-21 backend update was checked with read-only API requests: owner login, dashboard, calendar, existing gallery metadata, successful private/public photo bytes, expense attachment cache policy, preflights, and unauthorized/missing-photo errors. An oversized calendar query returns 422. Verification sessions were revoked; no operational records were changed. New browser regressions exercise both shortage formats, blob previews, and HTTP/network image failures. `npm run test:e2e:production` runs the browser suite against the standalone production bundle.

## Endpoint-to-screen coverage

All application operations are connected below. Health is exercised by integration verification; bootstrap-owner is deliberately excluded from the UI. This table describes wiring, not a claim that every operation has an individual browser test.

### System

Health check / staging smoke

| Operation | Behavior |
|---|---|
| `GET /health` | API & Database health check |

### Identity

Login, signup, pending approval, password change, logout

| Operation | Behavior |
|---|---|
| `POST /auth/login` | Sign in with Indian phone number and password |
| `GET /auth/session` | Get current authenticated session (including pending & forced password reset) |
| `POST /auth/logout` | Sign out and revoke current session if present |
| `POST /auth/temp-signups` | Public self-registration for temporary workers (pending approval) |
| `POST /auth/password/change` | Change own password, clear mustChangePassword, revoke other sessions and rotate current session |
| `POST /auth/bootstrap-owner` | Infrastructure only; no bootstrap UI. |

### Staff

Staff / Settings → Users / Accounts → Salary

| Operation | Behavior |
|---|---|
| `GET /staff` | List staff accounts (salary omitted for managers) |
| `POST /staff` | Create an active manager or worker account (owner only, requires Idempotency-Key) |
| `PATCH /staff/{userId}/status` | Approve, reject, deactivate, or reactivate a staff account |
| `POST /staff/{userId}/password/reset` | Reset password for a manager or worker account (owner only, requires Idempotency-Key) |
| `PUT /staff/{userId}/salary` | Set monthly salary in INR paise for a manager or permanent worker (owner only) |
| `GET /assignment-roles` | List assignable job roles |
| `POST /assignment-roles` | Create a new assignable job role (owner only, requires Idempotency-Key) |
| `PATCH /assignment-roles/{roleId}` | Rename or toggle active state of an assignable job role (owner only) |

### Settings

Settings → Slot times & alerts

| Operation | Behavior |
|---|---|
| `GET /settings` | Get operational slot windows and return alert threshold |
| `PATCH /settings` | Update operational slot windows or notReturnedHours threshold (owner only) |

### Media

Stock, booking photos, bills, return evidence, settlement receipts

| Operation | Behavior |
|---|---|
| `POST /uploads` | Create a private upload intent bound to purpose and resource context |
| `PUT /uploads/{uploadId}/binary` | Upload raw binary image bytes for an active upload intent |
| `POST /uploads/{uploadId}/complete` | Verify uploaded bytes and mark photo ready for attachment |
| `GET /photos/{photoId}/content` | Stream authorized image bytes with private cache headers |
| `GET /bookings/{bookingId}/photos` | List booking gallery, work, or return damage photos (role-scoped) |
| `POST /bookings/{bookingId}/photos` | Attach ready gallery or work photos to a booking |
| `DELETE /bookings/{bookingId}/photos/{photoId}` | Delete a gallery or work photo (return evidence & bills are immutable) |

### Inventory

Stock, allocation, dispatch, repairs

| Operation | Behavior |
|---|---|
| `GET /stock/items` | List stock catalog items |
| `POST /stock/items` | Create a stock item (atomic opening movement for quantity-tracked stock) |
| `GET /stock/items/{itemId}` | Get a single stock item with photos and stock counts |
| `PATCH /stock/items/{itemId}` | Update stock item metadata |
| `PUT /stock/items/{itemId}/photos` | Replace ordered stock item photos |
| `GET /stock/availability` | Evaluate stock availability for a time window using unified reservation rules |
| `GET /stock/items/{itemId}/units` | List serialised units for a stock item |
| `POST /stock/items/{itemId}/units` | Add a serialised unit with an opening movement |
| `POST /stock/units/{unitId}/actions` | Transition a serialised unit (to_repair, repaired, write_off) |
| `GET /stock/items/{itemId}/movements` | List stock movements for an item |
| `POST /stock/items/{itemId}/movements` | Record a quantity-tracked stock adjustment, repair completion, or repair write-off |
| `PUT /bookings/{bookingId}/items/{itemId}` | Allocate quantity or serialised units to a booking |
| `DELETE /bookings/{bookingId}/items/{itemId}` | Remove an undispatched allocation from a booking |
| `PUT /bookings/{bookingId}/items/{itemId}/dispatch` | Mark an allocation dispatched or pending (rechecks stock on early dispatch) |

### Bookings

Calendar / booking details / rental category

| Operation | Behavior |
|---|---|
| `GET /bookings` | List bookings with overlap range, type/status filter, and search |
| `POST /bookings` | Create an event or rental booking (tentative or confirmed) |
| `GET /bookings/{bookingId}` | Get booking detail (full view for O/M; sanitized WorkerBooking for assigned P/T) |
| `PATCH /bookings/{bookingId}` | Edit booking fields (rechecks stock if confirmed and schedule/type changes) |
| `DELETE /bookings/{bookingId}` | Archive a booking (owner only; retains ledger & return history) |
| `PATCH /bookings/{bookingId}/rental-category` | Update or categorize a rental booking (Owner, Manager) |

### Scheduling

Calendar, Rentals, booking confirmation/cancellation and assignments

| Operation | Behavior |
|---|---|
| `POST /bookings/{bookingId}/confirm` | Confirm a tentative booking after validating all stock allocations |
| `POST /bookings/{bookingId}/cancel` | Cancel a booking and clear open holds |
| `PUT /bookings/{bookingId}/staff/{userId}` | Assign or update a worker on a booking (lead must be permanent) |
| `DELETE /bookings/{bookingId}/staff/{userId}` | Remove a staff assignment from a booking |
| `GET /calendar` | Get IST calendar bookings and approved staff leave (max 93-day span) |
| `GET /rentals` | List rental bookings by operational view (out_now, upcoming, returned) |

### Returns

Booking → Return checklist

| Operation | Behavior |
|---|---|
| `GET /bookings/{bookingId}/return-checklist` | Get return checklist status, allocations, and submitted record |
| `POST /bookings/{bookingId}/return-checklist` | Submit return checklist atomically updating stock, evidence, and booking completion |

### Finance

Accounts, Expenses, booking Money, payroll and vehicles

| Operation | Behavior |
|---|---|
| `GET /bookings/{bookingId}/accounts` | Get financial summary for a booking (role-scoped for managers) |
| `GET /ledger/entries` | List ledger entries (O sees all; M & P see own; includes voided in history) |
| `POST /ledger/entries` | Create an income or expense ledger entry (atomic stock & bill attachment) |
| `GET /ledger/booking-options` | Eligible booking choices for category-first forms (O, M, P field expenses) |
| `PATCH /ledger/entries/{entryId}` | Edit own unvoided non-purchase ledger entry within 24 hours |
| `DELETE /ledger/entries/{entryId}` | Soft-delete own unvoided non-purchase ledger entry within 24 hours |
| `POST /ledger/entries/{entryId}/void` | Void a ledger entry (owner only; safely reverses purchase inventory) |
| `GET /vehicles` | List vehicles (permanent workers receive active vehicles only) |
| `POST /vehicles` | Create a vehicle record |
| `PATCH /vehicles/{vehicleId}` | Update or retire a vehicle |
| `GET /payroll/permanent` | Monthly permanent staff & manager payroll summary (O all salaried; M permanent workers only) |
| `GET /payroll/temporary` | Temporary worker payout summary (O, M) |
| `GET /payroll/staff/{userId}` | Individual staff payroll card and payment capabilities (O; M eligible workers) |
| `GET /payroll/staff/{userId}/entries` | Payroll payment history for staff member (O; M eligible workers) |

### Customer Galleries

Galleries / booking Photos / public token route

| Operation | Behavior |
|---|---|
| `GET /bookings/{bookingId}/gallery` | Get completed event gallery photos and current publication state |
| `PUT /bookings/{bookingId}/gallery/selection` | Replace selected gallery photo IDs (empty list disables active publication link) |
| `POST /bookings/{bookingId}/gallery/publication` | Publish or rotate a revocable customer gallery guest link |
| `DELETE /bookings/{bookingId}/gallery/publication` | Revoke the active customer gallery guest link |
| `GET /galleries` | List completed event galleries with photo counts and publication status |
| `GET /public/galleries/{token}` | Public guest gallery metadata (no staff session required; no-store cache) |
| `GET /public/galleries/{token}/photos/{photoId}` | Public guest photo byte stream (revalidates token & selection on every request) |

### Tasks

Booking and assignment → Tasks

| Operation | Behavior |
|---|---|
| `GET /bookings/{bookingId}/tasks` | List individual worker tasks on a booking (own for workers, team for leads/managers/owners) |
| `POST /bookings/{bookingId}/tasks` | Assign a task to a worker on a confirmed booking (O, M, current Lead) |
| `PATCH /bookings/{bookingId}/tasks/{taskId}` | Edit uncompleted task instruction (O, M, current Lead) |
| `DELETE /bookings/{bookingId}/tasks/{taskId}` | Soft-remove a task (O, M, current Lead) |
| `PUT /bookings/{bookingId}/tasks/{taskId}/completion` | Toggle completion state of a task (worker marks complete; supervisors/leads can reopen) |

### Accounts

Accounts → Overview / Events / Rentals

| Operation | Behavior |
|---|---|
| `GET /accounts/dashboard` | Accounts dashboard summaries, trend, and category breakdown (Owner, Manager) |
| `GET /accounts/bookings` | Booking financial drilldowns (Owner, Manager) |

### Event Cash

Accounts and Expenses → Event cash; booking → Event cash

| Operation | Behavior |
|---|---|
| `GET /temp-expenses` | List event cash advances & requests (O/M all, P own, T denied) |
| `GET /temp-expenses/summary` | Event cash queue summary totals across all months (O/M all, P own) |
| `GET /temp-expenses/{cashId}` | Get single cash advance record with settlement and capabilities |
| `POST /temp-expenses/requests` | Assigned active permanent worker requests event cash advance |
| `POST /temp-expenses/issues` | Issue upfront cash advance to assigned worker (Owner, Manager) |
| `POST /temp-expenses/{cashId}/payment` | Record cash handover for pending request (Owner, Manager) |
| `POST /temp-expenses/{cashId}/rejection` | Reject pending cash request (Owner, Manager) |
| `POST /temp-expenses/{cashId}/settlement` | Submit cash settlement with receipts (Recipient permanent worker, or O/M for temporary worker) |
| `POST /temp-expenses/{cashId}/settlement/approval` | Approve cash settlement and atomically post temp_expense ledger entry (Owner, Manager) |
| `POST /temp-expenses/{cashId}/settlement/reopen` | Reopen settlement for correction, atomically voiding linked ledger entry (Owner, Manager) |

### Infrastructure

Stock → Company assets

| Operation | Behavior |
|---|---|
| `GET /infrastructure/assets` | List company assets (Owner, Manager) |
| `POST /infrastructure/assets` | Register a new company asset (Owner, Manager) |
| `PATCH /infrastructure/assets/{assetId}` | Update or retire/restore a company asset (Owner, Manager) |

### Staff Operations

Attendance, Today, leave requests

| Operation | Behavior |
|---|---|
| `GET /attendance` | List attendance records (O/M all; P/T own) |
| `POST /attendance/check-in` | Clock in for today (M, P, T; infers single assignment or requires choice) |
| `POST /attendance/check-out` | Clock out of an open attendance record (M, P, T) |
| `PATCH /attendance/{attendanceId}` | Correct attendance timestamps with an audit reason (O, M) |
| `GET /leave-requests` | List leave requests (O/M all; P own) |
| `POST /leave-requests` | Submit a leave request (permanent workers only) |
| `POST /leave-requests/{leaveId}/decision` | Approve or reject a pending leave request (O, M) |

### Screen Data

Home, Today, Schedule, Alerts

| Operation | Behavior |
|---|---|
| `GET /dashboard` | Operational home dashboard for owners and managers (IST date) |
| `GET /me/today` | Worker/manager Today screen with neutral titles, open attendance, and check-in choices |
| `GET /me/assignments` | Paginated confirmed and completed assignments for current staff member (ascending by startAt) |
| `GET /alerts` | List deduplicated active alerts scoped to viewer role |
| `POST /alerts/{alertId}/dismiss` | Dismiss a dismissible alert for the current viewer (O, M) |

### Reports

Owner → Reports

| Operation | Behavior |
|---|---|
| `GET /reports/finance` | Monthly finance totals, multi-month trend, and category breakdown (owner only) |
| `GET /reports/bookings` | Per-booking financial summary for bookings with live ledger entries (owner only) |
| `GET /reports/stock` | Stock utilisation, damage, or repair report (owner only) |
| `GET /reports/attendance` | Monthly attendance summary per staff member (owner only) |
| `GET /reports/vehicle-fuel` | Monthly vehicle fuel spend summary (owner only) |

## Employee access-control extension

The frontend now supports individual owner-managed permissions and scheduled grants. On 25 November 2026, all three permission operations were confirmed in staging's published OpenAPI and returned `401 UNAUTHORIZED` without a session, while a nonexistent route returned `404 NOT_FOUND`. Credentialed localhost CORS was present. The access-control schemas and operations in the local snapshot match the published staging contract. Authenticated catalog values, session enablement, permission writes, and enforcement remain for manual live acceptance testing. The editor stays unavailable without the enforcement handshake and matching catalog. See [employee access-control v1](employee-access-v1.md) for the contract and verification limits.

A subsequent read-only diagnostic in the affected signed-in worker browser confirmed `bookings.view: true` in an enforced v1 session, while `/calendar` and `/rentals` still returned `403 FORBIDDEN`. Worker calendars and rental lists therefore use the sanitized, paginated `/me/assignments` feed, with assignment-detail links; the office feeds remain in use for owners/managers. Workers can reach both views through More. Worker rental lists show assigned jobs and their booking status, while operational stock/return totals remain in the office rental feed. The calendar's mobile Add booking control also checks `bookings.create`. This frontend adaptation does not change backend grants or bypass server authorization.

Validation of this correction passed 74 unit tests, all 142 production desktop/mobile browser checks, type checking, formatting, the production build, and whitespace checks. Eight new browser checks cover permanent/temporary worker calendars, assignment pagination, worker rental filtering/history, mobile navigation, hidden booking creation, and denied permission reads. Browser regressions use mocked API responses; the live diagnostic above establishes the original authorization mismatch, not a post-deployment verification of the correction.

Employees with effective stock creation access now have an **Add stock item** shortcut on Today and in More. Both open `/stock/new`, which reuses the existing stock form, starting-quantity handling and photo upload flow; successful creation returns to Stock. Employees with viewing access also have a **View stock** shortcut on Today. The creation route, links and form all require `stock.create` with its `stock.view` prerequisite. Owner access management labels an enabled but currently blocked grant **Blocked** and explains the viewing prerequisite and employee entry points. No additional access is granted automatically. The affected employee's live session was unavailable during this follow-up, so verification uses the local production build with mocked permission APIs.

Stock-entry verification passed 74 unit tests and all 152 production desktop/mobile browser checks, plus type checking, formatting, production build and whitespace checks. Ten new browser checks cover creation from Today/More for both worker types, photo upload and opening quantity, view-only access, refreshed grants, revocation with an open form, and the owner's blocked-grant explanation.
