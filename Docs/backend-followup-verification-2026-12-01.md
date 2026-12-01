# Backend follow-up verified: Golden Leaf API 1.3.0

The deployed staging contract at `/api/v1/openapi.json` now publishes **Golden Leaf Backend API, version 1.3.0**. The captured release is `openapi-v1.3.json` and is now the source for `npm run api:generate` and the read-only backend checker.

## Confirmed deployed corrections

- API title and description use Golden Leaf and no longer mention Evento/Kaifan Group. The release version advanced from 1.2.0 to 1.3.0. Infrastructure URLs remain unchanged.
- Shared `ClientInvoiceSummary` and `ClientInvoiceDraft` schemas are non-null. Null is allowed only on `BookingClientInvoices.current` and `.draft`. Successful issue/preview responses, history records and export.invoice reference non-null objects.
- All 11 stock-pricing/invoice operations, stock price fields, employeeAccessV3/invoicingV1 flags, catalog v3 and personal payroll history remain compatible with the frontend.
- 58 read-only schema, signed-out authorization and credentialed CORS checks passed with no schema differences or documentation warnings. Evidence: `backend-api-verification-followup-2026-12-01.json`.

The frontend types have been regenerated from this release. Invoice aliases now use the published schemas directly; the temporary nullability type overrides are removed. Runtime financial allowlists and strict payload validation remain in place.

## Verification boundary

No authenticated test credentials were configured. No login, stock-rate save, invoice issue/export, permission change or financial write was performed against the backend. Actual per-user flags, role enforcement, price persistence, concurrency/idempotency, payment calculations and v3 financial redaction still require authenticated acceptance evidence from the backend developer or dedicated test accounts.

The existing app activates pricing/invoice controls when a refreshed authenticated session returns `invoicingV1: true`. The frontend does not force that flag. Publishing the flag in OpenAPI is not proof it is enabled for a user's session.

The original full handoff and focused follow-up ZIPs are historical artifacts. Their confirmed schema/branding requests are now satisfied; do not request those fixes again. The remaining acceptance checklist in the prior handoff remains relevant until authenticated evidence is supplied.
