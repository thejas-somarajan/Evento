# Employee access v2 validation

Implemented on `codex/pastel-app-redesign` on 27 November 2026. Frontend implementation and backend handoff are complete; backend source and live staff-account changes are outside this checkout.

Passed against the production build:

- 101 unit tests.
- 226 browser checks across desktop and mobile, including 24 new delegation checks.
- TypeScript, source formatting, new contract/test formatting, production build and whitespace checks.
- 38 read-only checks against the deployed staging backend: published v2 operations and schemas, signed-out authentication/error envelopes, and credentialed GET/write preflight CORS for localhost and the hosted app origin. See `employee-access-api-verification.json`.

New coverage includes confirmation/cancellation, automatic viewing prerequisites, role-default reset, sensitive section grants, permission-related server/validation/malformed-response errors, retaining drafts through invalid refreshes, booking and rental creation without settings access, company calendar/rental scope and revocation, vehicle/asset creation, staff actions, leave decisions, payroll review and cash issuance. Existing temporary-worker, legacy backend, permission schedules, owner-only administration, finance and salary-handover regression checks remain passing.

Reproduce:

```sh
npm run test
npm run build
npm run typecheck
npm run format:check
npm run check:employee-access-api
PLAYWRIGHT_PORT=3014 DESIGN_REVIEW=1 npm run test:e2e:production
```

Browser checks use mocked backend responses. The separate live API check confirms the deployed OpenAPI contract exposes the employeeAccessV2 flag, catalog v2 recipient metadata, minimal booking form options and complete permission-save document shape. The protected endpoints reject signed-out reads with standard error envelopes and request IDs, and CORS accepts both `http://localhost:3000` and `https://evento.evento-backend.workers.dev`.

No staging credentials were configured for this verification. The checks did not sign in, change permissions or create operational records. Actual signed-in feature-flag values, returned catalog contents, Ansil's saved grants, company record scoping and the original backend error still require an authenticated manual check. The editor retains drafts and shows a reference if that request fails again.

The backend handoff ZIP and prompt remain contract references. Broader grants are gated by `Session.features.employeeAccessV2`; until an authenticated backend session advertises it, v1 eligibility remains in force. Individual action grants include prerequisites on v1 as well, fixing the infrastructure/viewing dependency issue without backend schema changes.
