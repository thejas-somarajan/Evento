# Employee access v2 validation

Implemented on `codex/pastel-app-redesign` on 27 November 2026. Frontend implementation and backend handoff are complete; backend source and live staff-account changes are outside this checkout. Nothing has been pushed or deployed.

Passed against the production build:

- 101 unit tests.
- 226 browser checks across desktop and mobile, including 24 new delegation checks.
- TypeScript, source formatting, new contract/test formatting, production build and whitespace checks.

New coverage includes confirmation/cancellation, automatic viewing prerequisites, role-default reset, sensitive section grants, permission-related server/validation/malformed-response errors, retaining drafts through invalid refreshes, booking and rental creation without settings access, company calendar/rental scope and revocation, vehicle/asset creation, staff actions, leave decisions, payroll review and cash issuance. Existing temporary-worker, legacy backend, permission schedules, owner-only administration, finance and salary-handover regression checks remain passing.

Reproduce:

```sh
npm run test
npm run build
npm run typecheck
npm run format:check
PLAYWRIGHT_PORT=3014 DESIGN_REVIEW=1 npm run test:e2e:production
```

Browser checks use mocked backend responses; they do not verify the deployed v2 backend. The generic message previously seen for Ansil identifies a server/response error path, but the original request status, code and requestId were not available. The editor now retains the draft and displays a reference, and the handoff requires investigating that backend request and returning proper validation/conflict errors.

Send `Docs/employee-access-v2-backend-prompt.txt` together with `output/employee-access-v2-backend-handoff.zip` to the backend team. The ZIP includes the v2 implementation instructions, exact permission catalog, updated OpenAPI schema, and frontend contract/test references. Broader grants are gated by `Session.features.employeeAccessV2`; until the backend advertises it, v1 eligibility remains in force. Individual action grants include prerequisites on v1 as well, fixing the infrastructure/viewing dependency issue without backend schema changes.
