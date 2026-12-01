# Permanent-worker operations and private finances: backend handoff

Status: **frontend integrated with the published v3 session/catalog schema; authenticated policy acceptance pending**. See `backend-integration-status-2026-12-01.md` and the captured `openapi-published-2026-12-01.json`. Published schema support does not certify runtime role enforcement.
This repository contains no backend source. Mocked frontend checks cannot certify server authorization.

## Artifacts and activation

- `permission-catalog-v3.json` is the exact catalog payload. `permission-baselines-v3.json` defines complete role baselines.
- `openapi-employee-access-v3.proposed.json` is a proposal copied from the published v1.2 snapshot, with the v3 feature/catalog changes and per-operation `x-access-v3` requirements. It is not evidence of deployed support.
- Regenerate these artifacts with Node 26 using `node scripts/build-access-v3-handoff.mjs`. Do not overwrite the historical `openapi-v1.2.json`. The backend has now published the added schema; frontend types are generated from the dated published snapshot with `npm run api:generate`.
- Keep URLs under `/api/v1`, `accessControl.version: 1`, complete effective maps, server time, revision conflicts, idempotency and audit logging.
- Advertise `Session.features.employeeAccessV3: true` consistently on session/login/password-change responses only after all rules below work. Retain `employeeAccessV2: true` for older clients and the independent salary feature flag. Return catalog version 3 to v3 clients. Roll out backend and frontend together; earlier clients reject v3 catalogs and should be upgraded.
- The new policy is gated by v3. V1/v2 clients retain their existing role defaults; the new frontend never ORs local defaults into a server-denied grant. Do not claim the new privacy policy is deployed until v3 is enabled.

## Defaults and migration

Apply the bundled baseline to **existing and new** permanent workers, including company booking/rental viewing and create/edit/status, items/allocation/dispatch/returns, tasks, staff viewing/assignment, stock viewing, and gallery/work uploads. Temporary-worker defaults stay unchanged. Inventory creation/editing, vehicle/asset management, gallery publishing and staff administration are not new defaults.

Preserve explicit Off overrides, dates and expired-grant denials. Empty overrides restore the new official baseline. Existing override records, revision concurrency and prerequisite checks remain authoritative. Baseline changes must invalidate effective revisions and active sessions/caches; preserve immutable before/after policy migration audit records.

`finance.payroll` is nondelegable under v3 (`grantableTo: []`); full payroll is owner-only even if an old effective map or stored override says true. New `salary_advances.manage` is grantable only to managers and enabled in their baseline. `cash.issue` and `cash.approve` are manager-only grants. Personal cash/expense grants do not imply approval rights.

Migrate managers' explicit `finance.payroll` policy to `salary_advances.manage`: Off remains Off, permanent On retains its period, and an expired grant remains denied. An absent override uses the new manager baseline. Archive old override/audit evidence and remove obsolete nondelegable grants from the live override document after migration, so editors can save valid v3 documents; never let an obsolete full-payroll grant authorize payroll reads. Permanent workers with old payroll/cash-approval grants must lose those operations under the nondelegable policy.

## Operational scope and sensitive data

- Company-scoped permanent workers use existing booking/calendar/rental APIs and `/bookings/form-options`; Today and `/me/assignments` remain personal. Require the operation's current permission AND normal resource/workflow constraints on every write, upload intent/completion and attachment.
- Staff assignment grants expose basic name/contact/status/role information only. Redact salaries, salary history/rates, payroll balances and administrative financial fields for every non-owner.
- Operational stock, vehicles, assets, booking/rental details, calendars, dashboards, exports and share payloads must omit financial fields (including Paise-valued cost/rate/valuation/income/expense/profit amounts). Return false for account/income/advance/damage-payment capabilities for non-owners. Expense submission is a separate authorized action.
- Client stock pricing and client invoicing have narrowly scoped exceptions described in `invoicing-v1.md`: dedicated stock-price reads/writes are available to owners, managers and permanent workers; client invoices are owner/manager-only. Additional-charge rates remain owner-controlled. Keep internal cost/company-finance fields out of operational responses; these exceptions do not grant general inventory editing, company accounts or payroll access.
- `/accounts/**`, `/payroll/**`, `/reports/**`, booking `/accounts`, booking `/damage-payments`, `/temp-expenses/summary`, company income, purchases affecting stock, salary-rate configuration and ledger voiding are owner-only. Reject direct requests rather than relying on absent UI controls.
- Restrict salary-balance/due alerts to the owner and the employee concerned. Managers receive actionable request alerts, not payroll balances or company aggregates. Do not leak totals through dashboards, pagination metadata, counts, downloads or notifications.

## Personal records and expense submission

- Non-owner `/ledger/entries` reads return only that caller's permitted expense submissions. Apply ownership in the query before pagination. Optional `createdBy=<self>` narrows scope; supplying another user never broadens it. Reject cross-user detail/bill-photo access.
- Non-owner creates require expense type and permitted categories (petrol/event_expense/other); the permanent-worker UI retains its petrol/event-expense shortcuts. Reject income, purchase, salary, wages, staff advances, forged staffUserId/userId/createdBy, and disallowed categories. Derive creator from the session. Validate booking eligibility, dates, amounts, receipt ownership, uploads and the existing 24-hour edit window server-side.
- Preserve `/me/payroll` and `/me/salary-advances/**` for permanent workers, independently of office finance permissions. These are personal benefits, not company payroll access. Under v3, extend `/me/payroll?month=YYYY-MM` with `payments` (including an empty array), containing only that employee’s salary/advance payment records for the selected month: id, entryDate, category (salary/staff_advance), amountPaise and optional paymentMethod/reference. This supplies personal payment history without access to full payroll.
- Cash reads are own-worker records unless the caller is a manager with cash.issue/cash.approve. Optional `workerId=<self>` supports the personal Expenses screen. Scope and paginate before responding, including settlement receipts.

## Manager approvals and handovers

The new `/approvals` route is frontend-only and uses existing APIs:

- `/salary-advances` lists and decision/payment writes require owner or effective salary_advances.manage. Return request recipient/amount/month/reason/status, revision, decision and handover details, and action capabilities; never include full payroll or salary balances. Preserve existing target eligibility and overpayment checks on the server.
- Cash issue, rejection, handover, settlement approval/reopening continue using their respective permissions. Return only the records required for these operations, with no company-wide summary.
- Approval alone never creates a payment or reduces salary. Only confirmed handover posts the existing ledger transaction. Keep atomic accounting, revision checks, payment idempotency and audit records. A conflict requires refresh/review before retrying.

## Acceptance and rollout checklist

1. Deploy the prepared frontend with v3 disabled. Confirm legacy v1/v2 behavior and salary features remain functional.
2. Implement the new catalog, baselines, migrated overrides, authorization and response redaction. Test with owner, manager, permanent and temporary accounts.
3. Verify a permanent worker without overrides can create both booking types, open unassigned jobs, assign staff, manage tasks, allocate/dispatch/return stock and upload photos. Verify Off, prerequisite Off and expired grants deny operations and reset restores v3 defaults.
4. Verify expense creation/bills/own history and personal salary/advance flows. Attempt forged income/payroll/other-user reads and bill downloads; expect denial with no returned financial payload.
5. Verify a manager can approve/reject and hand over salary advances/cash without company totals/full payroll. Test migration of an explicitly denied manager, concurrent decisions, duplicate payments and revocation between approval and handover.
6. Inspect raw responses, exports, notifications and caches for financial fields and other-user salary alerts. UI redaction is only defense in depth, not proof of backend privacy.
7. Run existing backend suites plus the frontend unit/browser suites. Perform authenticated acceptance on real staging accounts without changing production grants during verification.
8. Enable v3 only after acceptance; refresh sessions/revisions and verify all roles again. If rolled back, disable v3 and invalidate sessions/caches, preserving explicit overrides and audit history. No hosted deployment or live financial writes are performed by this frontend change.
