# Employee access v2: backend implementation handoff

Implement this contract with the attached frontend registry/catalog and OpenAPI additions. The frontend is prepared on `codex/pastel-app-redesign`. Backend source is not in this repository. Do not advertise v2 until every rule below is enforced; the frontend deliberately retains v1 behavior until support is advertised.

## Compatibility and activation

- Keep `/api/v1` URLs, `accessControl.version: 1`, and the existing override, revision, expiry, error and idempotency formats.
- Advertise `Session.features.employeeAccessV2: true` on session, login and password-change responses only after deployment is complete. Both owner and employee sessions need this flag. Keep the existing salary feature flag independent.
- With v2 advertised, `GET /permissions/catalog` returns `{data:{version:2,permissions:[...]}}` matching the bundled `permission-catalog-v2.json` exactly for known keys, dependencies, audience, officeOnly and grantableTo. Preserve v1 support while deploying the frontend first.
- `audience` describes role defaults only. The legacy `officeOnly` field is retained for compatibility, but v2 eligibility comes from `grantableTo` (`manager`, `permanent_worker`, `temporary_worker`). Permanent workers are eligible for every listed key, including previously office-only operations. Temporary-worker restrictions remain unchanged.
- Existing roles, baseline functions and stored overrides do not change. Add `bookings.company.view` as false for worker baselines and true for office baselines. Missing keys deny access. Never derive a new grant from eligibility alone.
- Existing active-account/password-change requirements, permission revision concurrency, nextChangeAt evaluation, clock windows, dependencies, atomic authorization and audit logging still apply.

## Owner configuration

Keep `GET/PUT /staff/{userId}/permissions` owner-only. PUT remains an atomic complete replacement `{revision,overrides}`. Empty overrides restore the employee's official role defaults. An Off override denies access regardless of the baseline. An expired grant stays denied until explicitly replaced or reset. A prerequisite Off is allowed and blocks its dependent actions without deleting them.

Return a complete permission document after GET and successful PUT: correct userId, nonblank new revision, boolean baseline/effective maps covering every v2 catalog key, overrides and valid serverTime. Do not return only the changed rows. Reject invalid keys, duplicates, dates or incomplete prerequisite windows as 422 with fields such as `overrides[0].endsAt`; revision conflicts are 409. Include a requestId on errors, preferably also `X-Request-Id`, so the access error shown for Ansil can be correlated with backend logs. Do not report validation or a forbidden grant as an unhandled 500.

The frontend confirms expanded/sensitive grants before changing its draft, automatically includes prerequisites, and saves only after the owner presses Save access. Confirmation is presentation behavior, not a replacement for server authorization. No existing employee's actual grants should be changed during deployment.

## Company bookings and rentals

- New key `bookings.company.view` depends on `bookings.view`. Its eligible recipients are managers and permanent workers. `bookings.create` now depends on `bookings.company.view` (which transitively requires bookings.view).
- Without company scope, retain assigned-only worker lists, sanitized details and location-only edits. Today and `/me/assignments` always remain personal assignment feeds, even when company scope is granted.
- With an effective company grant, allow company-wide `/bookings`, `/calendar`, `/rentals`, and booking details for permanent workers. These include normal booking/customer details; company viewing does not grant stock, gallery, tasks, staff or money operations. Return only feature-authorized subresources and aggregate counts.
- With effective creation access, accept both event and rental POST `/bookings` using the existing input schema, date rules, stock conflicts and idempotency. Allow the creator to open the returned booking through company scope without requiring a fabricated event assignment.
- For company-scoped permanent workers, apply booking edit/status/allocation/dispatch/return permissions and server capabilities as for other authorized operators. Without company scope, retain the existing assigned-record limits. Archival stays owner-only.
- Recompute capabilities, including canManageStaff, from the current grants and record/workflow constraints on every request. A cached capability is never sufficient to authorize a write.

## Minimal form configuration

Add `GET /bookings/form-options` before the parameterized booking detail route. Require employeeAccessV2 support and effective `bookings.create` OR `bookings.edit`. Return only:

```json
{
  "data": {
    "timeZone": "Asia/Kolkata",
    "slots": {
      "breakfast": { "start": "06:00", "end": "11:00" },
      "lunch": { "start": "11:00", "end": "16:00" },
      "dinner": { "start": "16:00", "end": "23:00" }
    }
  }
}
```

Read actual company slot configuration; these example values are not defaults to hardcode. Keep GET and writes to `/settings` owner-only. This endpoint fixes the booking form's previous dependency on owner settings and supports both managers and delegated creators/editors.

## Other delegated functions

- Enforce `vehicles.view/manage` on vehicle reads/add/edit/retirement and `assets.view/manage` on company assets. Grants may operate independently of stock or booking permissions.
- Grant `staff.view/status/assign` to permanent workers when explicitly enabled. Permit existing staff and assignment screens/endpoints within the same target protections as managers. Keep account creation, passwords, salary rates and access management owner-only.
- Apply effective attendance correction, leave decision, cash issue/approval and payroll grants without rejecting solely because role=worker. Relevant feeds must return the records required to perform those operations, preserving existing target eligibility and business constraints.
- `cash.issue` allows issue/payment/rejection flows; `cash.request` still requests money for the employee. These are separate operations even when one employee has both grants. Preserve assigned-worker targets, settlement rules and server capabilities.
- `finance.payroll` allows the existing manager-eligible payroll targets and salary-advance review/payment. Approval does not reduce salary; confirmed money handover does. Own advance requests stay independent of delegated payroll access.
- Preserve finance ownership, eligible ledger categories, edit windows, amounts, salary calculations and payment idempotency. Ordinary worker expense grants do not become company-wide ledger or income authority. Payroll grants add only existing eligible payroll operations.
- Apply the same eligibility and scope to private photos, gallery/work uploads, tasks, allocations and returns. Check grants and resource scope at upload intent, completion and attachment, including revocation/expiry.

## Nondelegable administration

Permission management, account creation, password resets, salary-rate configuration, settings, assignment-role configuration, company reports, booking archival and ledger voiding remain owner-only. No catalog key grants these operations. Permanent workers retain their worker identity, personal attendance, salary benefits and assignment schedule.

## Acceptance and rollout

1. Verify no existing worker acquires company scope or sensitive access automatically; reset restores original role defaults.
2. As owner, grant permanent worker booking creation, observe prerequisite grants, create an event and rental as that worker, and open their returned detail pages without fetching settings.
3. Verify company calendar/rentals include unassigned jobs only with company scope; revocation immediately restores assigned-only visibility and removes cached private data.
4. Verify vehicle/asset creation and every formerly office-only key through positive and negative API tests, including inactive accounts, temporary workers and expired grants.
5. Verify staff, attendance/leave decisions, payroll/advance approval vs payment, cash issue vs request, and existing financial constraints.
6. Verify atomic PUT, complete response documents, 422 field errors, 409 conflicts, request IDs on 500s, and malformed-response recovery. Locate the failing Ansil access operation in backend logs; its previous generic UI message alone does not establish its cause.
7. Deploy the backend without changing employee policies, validate real owner/manager/permanent/temporary accounts, then advertise v2. Frontend browser tests use mocked APIs and cannot certify the deployed backend.
