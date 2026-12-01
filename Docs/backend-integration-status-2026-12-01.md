# Golden Leaf: published API integration and remaining backend work

**Later update:** the confirmed branding/version and nullability corrections below are now published in Golden Leaf API 1.3.0. See `backend-followup-verification-2026-12-01.md` for current evidence. The assessment below is retained as the pre-follow-up record; authenticated acceptance remains unverified.

The frontend now generates its API types from `openapi-published-2026-12-01.json`, captured from the staging `/api/v1/openapi.json`. The backend still labels this contract version 1.2.0. The older `openapi-v1.2.json` remains an unchanged historical baseline; proposed contracts remain design references.

## Connected in the frontend

| Capability                                    | Published API                                         | Frontend integration                                                                |
| --------------------------------------------- | ----------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Stock per-piece prices                        | Stock create/edit fields; dedicated GET/PATCH pricing | Owners/managers/permanent workers; price-only editing without inventory-edit grants |
| Additional-charge catalog and billing profile | Price-type and billing-profile APIs                   | Owner settings; manager fixed-rate selection                                        |
| Event and rental invoices                     | Draft, issue, list/history and export APIs            | Prepare, review, issue/replacement, history and sharing                             |
| Current client paid/balance                   | Canonical export payment fields and timestamp         | Same authenticated snapshot for WhatsApp text and actual branded PDF                |
| Employee policy v3                            | Session flag and catalog version 3                    | Server-effective operations, owner-only company finances, scoped manager Approvals  |
| Own salary history                            | Personal payroll `payments` array                     | Personal payment history without full-payroll access                                |

Feature controls remain conditional on real authenticated session flags. A published boolean field does **not** prove a user's session has it enabled. The frontend does not invent grants or force flags on. Existing authorization checks, revision conflicts, idempotency and payment-handover separation stay intact.

Generated invoice types use the published definitions. The frontend explicitly narrows issued/history/export invoice objects to non-null and validates them before caching. Malformed invoice payloads now produce `502 INVALID_RESPONSE` with request diagnostics, rather than a misleading `403 PERMISSION_DENIED`.

## Confirmed backend documentation/schema corrections

1. Rename the published API title/description to Golden Leaf and remove Kaifan Group branding. Publish an accurate release version for the added v3/pricing/invoice operations. Do not rename service URLs, cookie names or stored identifiers as part of metadata cleanup.
2. `ClientInvoiceSummary` is globally nullable. This makes successful issue responses, history elements and export.invoice nullable, while the frontend requires an actual issued invoice. Make the shared summary non-null and allow null only at `BookingClientInvoices.current`.
3. `ClientInvoiceDraft` is globally nullable. Successful preview responses require an object. Make the shared draft non-null and allow null only at `BookingClientInvoices.draft`.

The follow-up ZIP contains an illustrative JSON Patch for title/description and the two nullability corrections. It does not guess a release version or change any deployment. Apply equivalent corrections in the backend's schema source so regeneration retains them.

## Unverified backend acceptance — not established missing features

No authenticated test credentials were configured for this verification. Only public-contract reads, signed-out GETs and OPTIONS preflights were performed. No login, pricing save, invoice issue/export, permission change, money handover or other operational write was sent to staging.

The developer must verify these using dedicated backend test accounts/fixtures and fix only demonstrated failures:

- Active owner/manager/permanent-worker sessions expose `invoicingV1: true` only after full acceptance; employee policy sessions expose consistent `employeeAccessV3`, catalog v3 and valid effective maps. Check login, session refresh and password-change responses, including existing sessions.
- All three eligible roles can save/reload, edit, set zero and clear stock rates. Permanent workers can use price-only PATCH without `stock.edit`. Temporary/inactive/password-change-required users cannot. Price-only PATCH rejects inventory fields and stale revisions.
- Additional-charge writes and billing settings are owner-only; managers may select fixed charges. Workers cannot issue/export invoices or read additional-charge catalogs/company finance.
- Both booking types preserve dispatched/returned billable quantities, exclude removed pending lines, apply rates once per booking, and block missing prices. Real migrations keep historical unpriced stock distinct from free stock.
- Issued prices/header snapshots remain immutable; rate/allocation/customer/seller changes invalidate stale previews. Number allocation, concurrent replacement and issue idempotency are atomic, including replay after a lost response.
- Export snapshots refresh only eligible same-booking payments, excluding voided/damage/expense/unrelated entries; PDF/text amounts and `asOf` agree. Issue/export never creates income or implies money handover.
- Permanent-worker operational defaults, preserved Off/expired overrides, manager approval-permission migration, own-record scoping, raw financial redaction and cache/session revocation all pass authenticated checks.

Return a release/acceptance report distinguishing code implemented, deployed, enabled in actual sessions, and authenticated-verified. Do not request the already published endpoints to be built again solely because their runtime behavior remains unverified.

## Reproduction and deliverables

- `npm run api:generate`: regenerate frontend types from the captured published contract.
- `npm run check:backend-api -- Docs/backend-api-verification-2026-12-01.json`: rerun read-only contract/auth/CORS checks; no login or operational writes.
- `python3 scripts/build-backend-followup.py`: build the focused follow-up ZIP, preserving the original full handoff ZIP.
- `Docs/backend-api-verification-2026-12-01.json`: dated read-only evidence; it does not certify live accounting or role permissions.
- `Docs/golden-leaf-backend-followup-prompt.txt`: copy-ready developer instructions for the remaining work.
