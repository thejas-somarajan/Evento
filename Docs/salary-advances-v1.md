# Salary advances and salary-due reminders — backend handoff v1

Status: the backend team reports implementation. On 26 November 2026, staging's published OpenAPI was checked and contains all seven salary operations, `Session.features.salaryAdvancesV1`, the action capabilities and the three salary alert kinds. The frontend now uses the generated published types. Read-only checks passed for the contract, unauthenticated access denial on the three read routes, and credentialed CORS preflights for the four mutation routes. No login or financial POST was performed; actual session enablement, approvals, handovers, database atomicity, accounting, reminder timing and role/ownership enforcement remain subject to authenticated acceptance testing by the user/backend team.

The original `salary-advances-openapi-proposal.json` and backend ZIP are retained as historical handoff artifacts. The current source of truth is `Docs/openapi-v1.2.json` and generated `src/lib/api-schema.d.ts`. The handoff builder leaves the historical proposal/ZIP unchanged once salary operations are published. See `Docs/salary-api-verification.json` for the reproducible check report; run `npm run check:salary-api -- Docs/salary-api-verification.json` to repeat those read-only checks.

The published payloads and response envelopes match the prepared frontend. Its idempotency keys are always sent, although the published header parameter is optional. The reminder policy below remains the original design assumption; the frontend uses the server's returned due/reminder dates rather than deriving its own policy. No financial records were changed and no GitHub push was performed during this integration check.

Frontend verification on 26 November 2026 passed 94 unit tests, all 184 production desktop/mobile browser checks, TypeScript, formatting and production build, plus the 15 live read-only API checks. A new regression found and fixed same-page salary alert navigation: the selected staff/month now updates when already viewing Salaries, and closing the payroll dialog removes the staff query parameter so the alert can reopen it. Browser flow checks use mocked API data; live authenticated request/approval/payment and actual reminder delivery remain manual acceptance items.

## User flow and accounting

1. An active permanent worker opens Today or Me → My salary. They see their own salary month, monthly salary, salary payments, advances actually paid, remaining salary and due date. No office-finance grant or booking assignment is needed for this personal benefit. Temporary workers have no access to it.
2. Request salary advance accepts the salary month, a positive INR amount (at most two decimal places), and a reason. Store integer paise. Derive the requesting worker from the authenticated session; never accept an arbitrary `userId` from this endpoint.
3. An owner or permitted manager reviews pending requests under Accounts → Salaries → Salary advance requests, across all months. They can approve or reject, with a rejection reason. Approval creates no ledger entry and does not reduce the actual remaining salary.
4. After physically giving the approved amount to the worker (cash or bank transfer), the owner/manager records the money handover, payment date, payment method and optional reference. In one transaction, create exactly one `expense / staff_advance` ledger entry for the request's worker and **original salary month**, link it to the request, set the request to paid, and update payroll. Payment date and salary month may differ.
5. The worker sees the new status and reduced remaining salary. Existing owner/manager Record salary actions pay the remaining balance through the established ledger flow. Never auto-pay or auto-mark salary settled when an advance is approved.
6. Generate pending-request, approved-awaiting-payment, approaching-due-date and overdue-salary alerts for eligible office users. Paid or otherwise resolved obligations disappear from the active alerts.

Keep event cash (`temp-expenses`), event cash settlements, and salary advances separate. Salary requests require no booking ID or receipts settlement, and must never post event expenses. Preserve existing direct salary/advance ledger operations and include their non-voided payments in the same balances.

## Enablement

Extend `Session` (both session reads and login results) with the optional field:

```json
{ "features": { "salaryAdvancesV1": true } }
```

Only advertise `true` after the migration, every operation below, authorization, ledger integration and alerts are deployed and backend acceptance tests pass. If absent/false, the frontend exposes no salary-request controls and makes no requests to the proposed APIs; all existing features continue normally. This is a backend capability declaration, not a client-controlled permission grant. Serve session and payroll responses privately with `Cache-Control: no-store`.

## Operations

All routes are relative to `/api/v1`. Preserve cookie authentication, credentialed CORS, existing success/error envelopes, UTC timestamps, IST dates, and cursor pagination. Every POST requires the existing `Idempotency-Key` behavior.

| Method and route | Caller / behavior |
| --- | --- |
| `GET /me/payroll?month=YYYY-MM` | Active permanent worker only. Return their `MyPayroll` for that month. Never another worker's data. |
| `GET /me/salary-advances` | Active permanent worker's own requests, all months unless explicitly filtered. |
| `POST /me/salary-advances` | Request `{payrollMonth, amountPaise, reason}`. Return the persisted request in `{data}` with HTTP 201. |
| `POST /me/salary-advances/{advanceId}/cancellation` | Own pending request only; accept `{revision}`. Return updated request. |
| `GET /salary-advances` | Owner, or eligible manager with effective `finance.payroll` (including its `finance.view` prerequisite). Managers see permanent workers only; no manager/owner salary records. |
| `POST /salary-advances/{advanceId}/decision` | Same office authority. Accept `{revision, action: "approve" | "reject", note?}`. A non-blank note is required for rejection. Pending requests only. |
| `POST /salary-advances/{advanceId}/payment` | Same office authority. Approved requests only. Accept `{revision, entryDate, paymentMethod: "cash" | "bank_transfer", reference?}`. Amount, worker and salary month come from the approved stored request. |

List operations accept `status`, `cursor`, `limit` and return `{data: SalaryAdvance[], nextCursor: string | null}`. `status` may be an actual state or `outstanding` (pending + approved). Empty/absent means all. Use stable pagination order (newest first, ID tie-breaker), validate opaque cursors, and apply authorization and filters before pagination. No office grant enables a worker to read `/salary-advances`; workers use only the own-data routes.

Mutation results use `{data: SalaryAdvance}`. Required DTO fields and types are in the published OpenAPI and the generated aliases in `src/lib/salary.ts`, including all four action capability booleans. The server evaluates capabilities per caller, current state and current balance; frontend hiding is not authorization. Increment an opaque string `revision` on every transition.

`MyPayroll` contains `{summary: PermanentPay, dueDate: YYYY-MM-DD, reminderDate: YYYY-MM-DD, canRequestAdvance: boolean}`. Reuse the existing permanent-payroll calculation and salary-rate history. Return exactly the authenticated worker's own summary and never other staff rates or aggregates.

No new permission keys are introduced. Office routes map to `finance.payroll`. Personal routes are an active permanent-worker role entitlement independent of office-finance access. `src/lib/permissions.ts` contains the corresponding frontend request guards. Enforce equivalent rules server-side, including inactive sessions, forced password resets, time-window grants, expiry and prerequisites.

## State, money integrity and concurrency

- Allowed transitions: `pending → approved`, `pending → rejected`, own `pending → cancelled`, `approved → paid`. Paid/rejected/cancelled are terminal in v1. Do not accept arbitrary status patches.
- Validate positive safe-integer paise, a real calendar month, trimmed reason 1–1000 characters, real non-future payment date, valid payment method, optional reference up to 200 characters, and an active permanent-worker target. Reject advances against a closed/settled month.
- A request must not exceed the available unpaid salary for its chosen month. Approvals reserve amounts separately from actual paid totals; atomically prevent overlapping approvals from reserving more than the remaining salary. Recheck actual balance and reservation at payment in case direct salary payments/rate changes occurred. Do not silently overdraw, change approved amounts or move the payroll month.
- Use a persistent unique link from the request to its paid ledger entry, a database uniqueness constraint on salary-advance linkage, atomic revision compare-and-swap and a transaction for payment + ledger + status + audit. Two managers approving/paying concurrently must not produce two payments. A lost response and an idempotent replay return the original successful result before considering a now-stale submitted revision. Reusing a key with a different payload conflicts.
- Recompute each month's `advancesPaise` from non-voided paid staff-advance ledger entries, including existing directly recorded advances. Pending/approved/rejected/cancelled requests contribute zero to paid advances. `balancePaise = max(0, salaryPaise - paidPaise - advancesPaise)`; maintain the existing separate overpayment amount. Reuse one authoritative calculation for own payroll, office payroll, accounts totals and reminders.
- Preserve financial audit history (request, requester, decision actor/note/time, approved amount, payment actor/date/method/reference, revision, idempotency key and ledger link). Retain existing owner-only ledger-void safeguards. If a linked ledger payment is voided, retain its audit trail and paid request linkage, recompute balances and reactivate due alerts; do not allow re-paying the same request in v1.
- On failures roll back all payment effects. Never report paid if ledger posting failed. `409` revision/state/balance conflicts require a fresh record and explicit review. Existing frontend retry infrastructure retains the key for an unchanged failed submission and re-fetches queries on conflicts. Backend error payloads retain request IDs and field errors without leaking other staff data.

## Salary due dates and reminders

Reminder timing is a **provisional assumption awaiting the user's preference**: salary is due on the last IST calendar date of its salary month; reminders start three days earlier and continue while unpaid, becoming overdue on the next IST date. Store the policy server-side (configurable due day or month-end and lead days); use shorter-month and leap-year boundaries correctly. Return the actual dates in `MyPayroll`. If the user selects a different deadline, adjust this policy before enablement; do not hard-code the browser date as financial policy.

- Accrue/track obligations for each eligible salaried staff member and month using existing salary history and payroll eligibility. Do not limit reminders to workers who asked for advances.
- Owner sees all eligible unpaid salaried obligations. Manager sees only permanent workers they are allowed to pay and only while `finance.payroll` is effectively allowed. Workers never see another person's salary or office salary aggregates.
- Keep older unpaid salary months visible after month rollover, even if the current month's salary is fully paid. Calculate per worker/month. Do not erase outstanding salary on staff deactivation; preserve payable history and route any payment restrictions through the existing payroll capabilities.
- Generate/reconcile alerts on the backend, independently of whether any browser is open, and expose them through `/alerts`. Scheduled reconciliation and read-time checks must agree. This contract supplies in-app alerts; off-app SMS/email/push delivery is not assumed.
- `pending_salary_advances`: unresolved pending-request alert; target `{type:"salary_advances"}`.
- `approved_salary_advances`: unresolved approved-unpaid alert; same target.
- `salary_due`: one stable deduplicated ID per worker/month, e.g. `salary_due:{userId}:{YYYY-MM}`. Target `{type:"payroll", id:userId, month:"YYYY-MM"}`. Include the remaining amount, salary month and due date in the message. Level `info` before due, `warn` once overdue. Due reminders are non-dismissible while unpaid, or use an explicit server-managed snooze that cannot permanently hide an unpaid month.
- Include active salary alerts in dashboard open-alert counts and the existing notification feed; remove/reconcile them after payment/decision/void changes. Do not require client refresh to run financial calculations. The frontend links a salary-due alert to the exact worker and month, opening the existing payroll/payment dialog.

## Backend acceptance tests required before enabling

1. Permanent worker can request without a booking or office finance grant; temporary/inactive/pending/forced-reset users and other workers' IDs cannot bypass role or ownership checks.
2. Owner/eligible manager review; missing/expired payroll grant and manager access to managerial/owner salary data are denied. Apply authorization to lists, counts, cursor pages, mutations and alerts.
3. Pending, approved, rejected and cancelled requests leave paid salary/advances unchanged. Only confirmed handover posts a single salary advance against the requested month.
4. Concurrent approvals, concurrent handovers, stale revisions, reused keys with changed bodies, lost responses, retry keys and transaction failures cannot double-pay or partially post.
5. Partial salary payments and multiple advances reduce the same remaining balance exactly once. Direct legacy payments count too. Ledger voids restore balances and reminders while preserving the unique request/payment audit link.
6. Payment in December against November adjusts November, not December. Unpaid November remains actionable after December starts. Settled months, salary-rate history, inactive staff and short/leap months are handled consistently.
7. Before reminder date: no due reminder; at reminder date: approaching-due alert; after due date: overdue; after full payment: none. Deduplication and scope remain correct over repeated scheduled and read-time reconciliations.
8. Private no-store responses, credentialed CORS and all error envelopes match the existing API. Publish the updated OpenAPI only after staging validation, then advertise the session feature and run frontend live acceptance checks.

## Frontend review scope

Frontend tests cover personal request/cancellation, owner and manager approval, approval without salary deduction, mandatory handover acknowledgement, payment failure/retry key retention, unsupported-backend and temporary-worker guards, denied manager payroll reads and salary-alert routing to the exact month/worker. These are contract-mocked tests. They do not test real bank/cash transfer, backend scheduling, database atomicity, authorization, balances or delivery.

Local validation on 25 November 2026: 87 unit tests, all 176 production desktop/mobile browser checks, TypeScript, formatting, production build and whitespace checks passed. The proposed OpenAPI was parsed by `openapi-typescript`, and ZIP integrity and source contents were checked. Desktop/mobile screenshots of the worker salary card and office approval panel were reviewed. No GitHub push was performed for this feature.
