> The v1 behavior below remains supported. The coordinated [employee access v2 update](employee-access-v2.md) supersedes worker eligibility and company-booking scope only when the backend advertises `features.employeeAccessV2`.

# Employee access control v1 — backend handoff

Status: frontend implemented; the backend team reports implementation. On 25 November 2026, the three permission operations were confirmed in staging's published OpenAPI contract and through unauthenticated endpoint checks. The permission schemas in `openapi-v1.2.json` match that published contract. Authenticated behavior, catalog values, session enablement, and end-to-end enforcement remain subject to live acceptance testing. No backend or operational records were changed by this frontend implementation or availability check.

## Enablement and compatibility

Each permission section has a master switch in the frontend access editor. Turning it on grants every eligible function immediately without an expiry and enables any required prerequisite permissions, including prerequisites in other sections. Turning it off writes explicit undated off overrides for every eligible function in that section, clearing its scheduled grants and overriding enabled role defaults. Unrelated choices are retained; functions in another section can become blocked when a shared prerequisite is off. Ineligible/owner-only functions stay unavailable. Header status distinguishes all-on, partial, scheduled, blocked, off and unavailable sections, with the usable count. Individual controls and durations remain available. These are draft changes until Save access; they use the existing revision-checked PUT with no new backend endpoint or permission keys.

Validation on 26 November 2026 passed 94 unit tests and all 50 production desktop/mobile permission browser checks, plus TypeScript, formatting, build and whitespace checks. Bulk regressions cover enabling all stock functions, explicit off overrides over role defaults, cancelling schedules, preserving unrelated choices, prerequisites and account eligibility. A pre-existing future-scheduling test now pins both browser and mock-server clocks so its fixed IST timestamps remain deterministic. Browser checks use mocked APIs and do not change live staff permissions. The user approved publication of this change to GitHub on 26 November 2026.

The frontend keeps the existing role-based behavior when `Session.accessControl` is absent. Staff → Manage access then explains that access management is unavailable and makes no permission writes. Enablement requires an authenticated session with `accessControl.version = 1`, `enforced = true`, and a matching owner-only catalog. Do not advertise `enforced: true` until every endpoint, media stage, and aggregate response obeys this contract and the acceptance checks below pass. A catalog alone cannot enable the controls.

Keep the existing `{ data }` envelope, cookie authentication, credentialed CORS, UTC timestamps, integer paise, and cursor pagination. All permission responses must be private and `Cache-Control: no-store`.

## Interfaces

### GET /permissions/catalog (owner only)

Return `{ data: { version: 1, permissions: PermissionDefinition[] } }`. Definitions must match `permissionRegistry` in `src/lib/permissions.ts`: `key`, `label`, `group`, `audience`, `dependencies`, and `officeOnly`. The audience describes the legacy role default, not a new authorization decision. The frontend requires every known key and matching eligibility/dependency metadata before enabling the editor. Unknown future keys must not receive grants implicitly.

### GET /staff/{userId}/permissions (owner only)

Return `{ data: PermissionDocument }`:

```json
{
  "data": {
    "userId": "usr_employee",
    "revision": "7",
    "serverTime": "2026-11-24T12:00:00.000Z",
    "baseline": { "stock.view": false, "stock.create": false },
    "effective": { "stock.view": true, "stock.create": true },
    "overrides": [
      { "key": "stock.view", "mode": "on", "startsAt": null, "endsAt": null },
      {
        "key": "stock.create",
        "mode": "on",
        "startsAt": null,
        "endsAt": "2026-11-27T12:30:00.000Z"
      }
    ]
  }
}
```

The example shows only two keys; real baseline/effective maps must include every catalog key. Baseline comes from existing authorization behavior, including permanent/temporary distinctions. `revision` is an opaque string changed on every saved policy change. Return the correct target ID, even for inactive or pending staff. Reject attempts to manage an owner account.

### PUT /staff/{userId}/permissions (owner only)

Accept `{ revision: string, overrides: PermissionOverride[] }`. Atomically compare the submitted revision with storage, validate the complete replacement override list, replace it, increment the revision, and return the updated `PermissionDocument`. No partial saves. An empty list restores role defaults. Repeating the request with its old revision must conflict rather than overwrite another owner's update.

- `403 FORBIDDEN`: caller is not an active owner; never allow staff to edit their own policy.
- `404 NOT_FOUND`: target is absent. A missing endpoint or `501` is treated as unavailable by the frontend.
- `409 PERMISSION_REVISION_CONFLICT`: revision changed. The frontend retains the draft and requires explicit reload/review.
- `422 VALIDATION_FAILED`: unknown/duplicate keys, invalid mode/dates, ineligible staff type, or uncovered prerequisites. Include existing field-error and request-ID conventions.
- Preserve durable audit information: actor, target, previous/new policy, timestamp, and revision. No audit-reader UI is introduced.

### Session extension

Add optional `accessControl` to every `Session` returned by login and `/auth/session` once enforcement is enabled:

```json
{
  "accessControl": {
    "version": 1,
    "enforced": true,
    "revision": "7",
    "serverTime": "2026-11-24T12:00:00.000Z",
    "nextChangeAt": "2026-11-27T12:30:00.000Z",
    "effective": { "stock.view": true, "stock.create": true }
  }
}
```

`effective` is the authoritative server-evaluated feature map for the signed-in employee. Missing keys deny access. `nextChangeAt` is the earliest future start/end boundary affecting any permission, or null; never return a past boundary. Keep the revision stable when time alone changes effective access. Return fresh server time on every response. Owner sessions also advertise support, with owner access retained.

The client polls every 30 seconds while visible, refreshes on focus/visibility and permission-related 403s, and refreshes exactly at the next boundary. It compensates for browser clock skew. At a boundary it blocks delegated features until a fresh decision arrives. Changed permission identity cancels in-flight private queries and removes their cache before displaying the new session. Use `403 PERMISSION_DENIED`, `PERMISSION_EXPIRED`, or `ACCESS_REVOKED` for permission changes; ordinary record-scope denials should use `FORBIDDEN`.

## Evaluation and eligibility

1. Require an active account and a completed mandatory password change. Deactivation overrides all feature grants.
2. Owners retain exclusive control of permissions, account creation, password resets, salary rates, settings, assignment-role configuration, company reports, booking archival, and ledger voiding. No feature key delegates these endpoints.
3. Without an override, preserve existing role authorization. Baselines for contextual rights must preserve existing lead dispatch, return, gallery and task privileges wherever current capabilities allow them; the catalog audience is only a default hint. Continue applying record-level capabilities to each action. An explicit `off` always denies its key.
4. An `on` override grants its key only for `startsAt <= serverNow < endsAt`; null start means immediate, null end means permanent. A scheduled start requires an end. Off overrides must have null dates. Validate real UTC ISO timestamps and end strictly after start.
5. Outside an explicit on window, deny the key. Retain expired overrides; deleting them would incorrectly restore manager defaults.
6. Require the key's prerequisites. A prerequisite's allowed window must cover the full action window. Explicitly switching a prerequisite off is permitted and blocks its saved dependent grants without deleting them. The editor explains this blocked state.
7. Apply employee eligibility, record ownership, assignment restrictions, and all existing workflow/quantity/financial rules. Permission grants replace feature-level role checks; they do not remove record-level or business constraints.

For workers, all event lists, calendar, rental lists, details, galleries, photos, tasks, allocations, and returns are limited to current assigned events. Continue returning sanitized worker data without customer/private office fields. `bookings.edit` for a worker permits only `venueName`, `venueAddress`, and `mapUrl` on assigned events; reject other fields. Workers cannot create company bookings or manage the staff directory/status/assignments. Enabling stock grants access to the company catalog and its counts, independent of event assignment. Serialised-stock UI remains hidden under its existing feature flag.

Maintain existing finance ownership, eligible categories, 24-hour editing limits, payroll target restrictions, and permanent-worker-only cash/leave eligibility. Temporary workers cannot receive finance/cash/leave permissions. Attendance corrections and leave decisions, payroll, staff operations, cash issuance and settlement approval remain manager operations that the owner can switch off or time-limit. They are not newly delegated to workers. Vehicle and asset management may be granted independently.

### Actions and endpoint mapping

`requestPermission(method, path, body)` in `src/lib/permissions.ts` is the shared frontend endpoint map. It covers the existing protected catalog, booking, gallery, task, staff, finance, attendance, cash, vehicle, and asset operations. The following rules clarify contextual cases that must be enforced on the server:

- Stock creation → `stock.create`; item metadata/active state → `stock.edit`; existing photo replacement → `stock.photos`; quantity/unit/repair writes → `stock.adjust`; catalog/availability/history reads → `stock.view`.
- Booking list/detail/calendar/rentals → `bookings.view`; creation → `bookings.create`; edits/rental category → `bookings.edit`; confirm/cancel → `bookings.status`; allocation writes → `bookings.allocate`; dispatch → `bookings.dispatch`; return submission/evidence → `bookings.return`.
- Gallery/work photo reads → `galleries.view`; attaching/removing gallery photos → `galleries.upload`; work photos → `galleries.work`; selection/publication/rotation/revocation → `galleries.publish`. Look up the stored photo kind on deletion; never trust a client-supplied kind for authorization.
- Task reads → `tasks.view`; create/edit/delete/reopen → `tasks.manage`; mark own task complete → `tasks.complete`. Preserve per-booking lead/team/ownership capabilities.
- Staff directory → `staff.view`; status actions → `staff.status`; event assignment writes → `staff.assign`. Salary/account/password operations remain owner-only.
- Accounts/ledger reads → `finance.view`; ledger creation → `finance.create`; own eligible edit/delete → `finance.edit`. Salary, temporary wage, and staff-advance entries additionally require `finance.payroll` and existing payroll target eligibility. Ledger voiding remains owner-only.
- Cash reads → `cash.view`; requests → `cash.request`; issue/payment/reject → `cash.issue`; settlements → `cash.settle`; approve/reopen → `cash.approve`.
- Attendance reads → `attendance.view`; clock actions → `attendance.clock`; corrections → `attendance.edit`. Leave reads/requests/decisions → `leave.view`, `leave.request`, `leave.decide` respectively.
- Vehicle reads/writes → `vehicles.view` / `vehicles.manage`; company assets → `assets.view` / `assets.manage`.

Global permissions must be intersected with contextual capabilities in booking details, Today/assignment views, cash details, payroll cards, and finance responses. Add the proposed `Capabilities.canManageStaff` boolean to booking details when enforcement is advertised: it combines `staff.assign` with contextual assignment rules independently of `canEdit`. Legacy responses may omit it. Recompute capabilities after policy changes; stale embedded capabilities cannot authorize a mutation. Aggregate endpoints (`/dashboard`, `/me/today`, `/alerts`) must omit summaries, counts, check-in choices, links, and records for features the user cannot view while preserving a usable personal home. The frontend hides denied sections too, but this does not replace server filtering.

### Media and atomicity

Recheck the current feature permission at upload intent, binary acceptance where controlled, completion, and final attachment/mutation. Bind each intent and completed photo to the uploader, purpose, and eligible resource. `stock` with no item requires `stock.create`; an existing item requires `stock.photos`; `gallery`/`work` use their corresponding keys; damage evidence requires `bookings.return`; settlement bills require `cash.settle`; other bills require appropriate finance creation/payroll authorization. Validate the specific ledger category again at attachment. Private photo bytes require current resource authorization, including feature permission and assignment/ownership.

An upload URL or completed photo must never extend access beyond expiry. The frontend rechecks before resuming a ready photo, before completion, and before the final mutation. The server must perform the authoritative permission/time check and operational write in the same transaction, preserving existing idempotency behavior and rejecting cross-user/cross-purpose IDs. Bytes accepted by a previously issued storage URL confer no authority; unreferenced bytes remain subject to existing cleanup.

## Rollout and acceptance

No migration changes anyone's existing role or grants. Add override storage keyed by employee and permission plus a per-employee revision; derive the baseline from current role rules. Deploy storage, enforcement, session data and endpoints before advertising support. Until that final step the frontend remains compatible and the editor unavailable.

Before setting `enforced: true`, verify against the real backend with owner, manager, permanent and temporary accounts:

- Existing access is unchanged with no overrides. Cross-employee updates, owner targets and every owner-only endpoint are denied correctly.
- A worker can add quantity-tracked stock with opening quantity and photos, but cannot edit existing metadata/photos/quantities without separate grants.
- Start is inclusive and end exclusive; manager expiry stays denied. Clock skew, hidden tabs, manual API requests, and expired sessions do not extend access.
- A blocked prerequisite disables dependent actions. Invalid or insufficient schedules return 422. Concurrent owners get 409 without lost changes.
- Worker event access remains assigned-only and sanitized across list, detail, photo streams and aggregates. Finance/attendance/cash ownership and business rules remain intact.
- Expiry/revocation during upload or before attachment rejects the operation, including reuse of ready photos, without partial stock or ledger writes.
- Already-open clients refresh access, cancel requests, clear private cached records and remove denied controls. Public gallery sessions remain independent.

Repository checks: `npm test`, `npm run typecheck`, `npm run format:check`, `npm run build`, and `npm run test:e2e:production`. Browser regressions mock the proposed backend contract; they are not evidence that staging supports it.

Local verification on 24 November 2026: 74 unit tests and all 134 production desktop/mobile browser checks passed, including 26 access-control checks. Type checking, formatting, production build, and whitespace checks passed. Access editor screenshots were reviewed at both viewport sizes. These checks used mocked permission APIs; real backend acceptance remains required before enablement.

### Staging endpoint availability — 25 November 2026

The staging `/api/v1/health` endpoint reported `status: ok` and `database: connected`. Its published `/api/v1/openapi.json` contains `GET /permissions/catalog`, `GET /staff/{userId}/permissions`, and `PUT /staff/{userId}/permissions`, along with `Session.accessControl` and `Capabilities.canManageStaff`. Published permission schemas were compared with the frontend contract and the local access-control definitions/types refreshed; no incompatible API shapes were found.

All three permission operations returned `401 UNAUTHORIZED` without a session. A deliberately nonexistent endpoint returned `404 NOT_FOUND`, distinguishing missing routes from authentication-protected operations. Employee probes used a nonexistent target; no policy or operational records were changed. Responses included `Access-Control-Allow-Origin: http://localhost:3000`, `Access-Control-Allow-Credentials: true`, and `Vary: Origin`.

This confirms endpoint availability and published contract compatibility. Owner/staff responses, exact catalog contents, permission writes, session enforcement advertisement, and enforcement/expiry behavior were not exercised. The user will perform authenticated live acceptance testing manually.

Frontend revalidation on 25 November 2026 passed all 74 unit tests and 134 production desktop/mobile browser checks, including 26 access-control checks, along with type checking, formatting, the production build, and whitespace checks. Browser permission responses were mocked. After refreshing the published access-control contract and generated types, type checking and formatting were repeated.
