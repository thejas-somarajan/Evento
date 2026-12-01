# Golden Leaf

Golden Leaf is an event-management frontend integrated with the staging API, including its published v3 employee policy and pricing/invoice contract captured on 1 December 2026. It uses real HttpOnly-cookie sessions and backend data. There is no offline demo database.

```bash
npm ci
cp .env.example .env.local
npm run dev
```

Open **http://localhost:3000**. This exact origin is already allowed by staging CORS. Sign in using a backend account; credentials are never bundled with the app. New and reset passwords require 12–128 characters. Owner-created staff may need to change their temporary password before using the app. Temporary self-signups wait for approval.

```bash
npm test
npm run typecheck
npm run build
npm run format:check
npm run test:e2e:production
```

Browser tests use Chrome when installed on macOS, or a Playwright Chromium installation (`npx playwright install chromium`). Set `PLAYWRIGHT_CHROME_PATH` to use a different Chrome executable. They mock the API and never modify staging. `test:e2e:production` starts the built standalone server and checks desktop and mobile flows. Set `PLAYWRIGHT_PORT=3100` to test alongside an existing local server on port 3000. `npm run test:e2e` uses the development server instead.

Account forms accept a 10-digit Indian number or an international number with its country code, and normalize formatting before sending it. Password fields have Show/Hide controls; the login page points out leading/trailing spaces without changing the password. Error banners give plain-language guidance. Backend messages and request IDs remain on the error object for debugging and are not displayed to users.

Completed actions show a success or failure banner for two seconds. Shared forms and async buttons show a spinner, disable repeat clicks while working, and report one result for the complete action (including uploads). Banners survive dialog closure and navigation; helpful field errors stay inline after a failure banner disappears. Refresh, pagination, approval checks, clipboard actions and photo selection use the same feedback system. Navigation, tabs and opening a form do not claim a save has succeeded.

Dropdowns use a shared Golden Leaf-themed control with purple selection highlights, checkmarks, keyboard navigation and type-ahead. Menus fit the viewport and work inside dialogs. A hidden native form control preserves submitted values, required-field checks, resets and disabled states; users interact with the custom dropdown.

Stock currently uses simple quantities. New items have a **Starting quantity** and default counting unit `pcs`. Individual tracking is temporarily hidden through `src/lib/features.ts`; existing individually tracked records are preserved with limited actions. The [hidden-features PDF](output/pdf/evento-hidden-features.pdf) records affected screens, existing-record limits, earlier omitted controls, and restoration steps. Update `Docs/hidden-features.json` when hiding or restoring features, then run `python3 scripts/generate-hidden-features-pdf.py` (requires ReportLab) to regenerate it.

For a real, read-only staging browser smoke, start the app on localhost:3000, set `EVENTO_STAGING_PHONE` and `EVENTO_STAGING_PASSWORD` in your shell, then run `npm run smoke:staging`. This creates and revokes a login session and reads role-appropriate screens. It does not create operational records or change passwords.

The API URL is configured with `NEXT_PUBLIC_API_BASE_URL`; it defaults to the supplied staging endpoint. This is a public address, not a credential. Backend data and sessions are kept out of localStorage. The old `evento-demo-v2` key is removed on startup.

See [the integration guide](Docs/integration-v1.2.md) for endpoint coverage, response conventions, and verified backend fixes. [The published API v1.3 snapshot](Docs/openapi-v1.3.json), captured on 2026-12-01, is the source for generated TypeScript types, including pricing/invoices, session flags and personal payroll history. The older [v1.2 baseline](Docs/openapi-v1.2.json) remains historical. Run `npm run api:generate` after deliberately updating the published snapshot. The shortage reader accepts both the current quantity fields and previous staging fields, with optional holder details.

The build uses Next's Webpack path. Plus Jakarta Sans and its OFL license are bundled locally, so builds do not need Google Fonts access.

The internal npm package/Cloudflare Worker identifier remains `evento` to match the existing Workers Builds project and its generated self-reference binding. The displayed app brand is Golden Leaf. See [deployment identity notes](Docs/deployment.md#cloudflare-worker-identity) before changing infrastructure names.

The [salary-advance integration](Docs/salary-advances-v1.md) follows the published permanent-worker request, office approval/handover and salary alert APIs. Controls require `Session.features.salaryAdvancesV1` in the authenticated session. Run `npm run check:salary-api` for read-only contract/auth/CORS checks; it makes no financial writes. The original proposed OpenAPI and backend ZIP are historical artifacts; the handoff builder leaves them unchanged now that the operations are published. Authenticated salary accounting and reminder delivery still need live acceptance testing.

`npm run build` produces a complete Next.js server bundle in `.next/standalone`, including public files and browser assets. Start it with `HOSTNAME=0.0.0.0 PORT=3000 npm start`. Set `NEXT_PUBLIC_API_BASE_URL` **before building**; changing it at runtime does not change the browser bundle. See [deployment instructions](Docs/deployment.md) for hosting, packaging, and the backend origin handoff. No hosted deployment has been performed.

## Employee access controls

Owners can open **Staff → Manage access** for individual feature switches and timed grants. Controls remain unavailable until the API advertises access-control v1 enforcement and returns a matching catalog. The three permission endpoints and published contract were checked on staging on 2026-11-25; authenticated behavior remains for manual live acceptance testing. See [the backend handoff](Docs/employee-access-v1.md) for permission semantics, rollout requirements, validation, and verification limits.

## Permanent-worker operations policy v3

The frontend supports server-advertised `employeeAccessV3`: permanent-worker event/rental defaults, private personal expenses, owner-only company finances, and a manager Approvals screen. The backend now publishes the v3 session/catalog schema; authenticated policy enforcement and actual flag activation still require acceptance. See [the v3 backend handoff](Docs/employee-access-v3.md), including migration and authenticated acceptance requirements. The bundled proposed OpenAPI is not a verified deployment snapshot. Changes remain local until explicitly pushed.

## Client prices and invoices

`Session.features.invoicingV1` enables stock per-piece prices managed by owners, managers and permanent workers, **Settings → Pricing & invoices** for fixed additional charges and billing details, and an **Invoice** tab in event/rental details for owners and managers. Drafts use server-calculated rates and quantities; issuance locks prices, while each new sharing preview refreshes booking payments. The same authenticated export snapshot supplies WhatsApp text and an actual Golden Leaf PDF, rendered locally with the bundled logo/font. PDF sharing supports native file sharing and download/manual attachment. Permanent workers can add/edit stock prices through a dedicated price-only control even without inventory-edit permission. Additional-charge rates remain owner-controlled. Temporary workers cannot access prices; invoice preparation/sharing remains owner/manager-only, and managers retain no company-account access through this feature.

The backend is external and now publishes the required pricing/invoice operations. Complete [the authenticated acceptance checklist](Docs/invoicing-v1.md) before treating the flag as activated and the feature as live. Generate the complete proposed contract with `node scripts/build-invoicing-handoff.mjs`; it extends the proposed v3 contract without changing the published API snapshot. Browser tests mock the new API and do not verify deployed backend accounting or authorization.

The [original full backend ZIP](output/golden-leaf-backend-handoff.zip) and [original implementation prompt](Docs/golden-leaf-backend-prompt.txt) are retained as historical handoff artifacts. Use the focused follow-up below for remaining work after the API publication. Rebuild the package with `python3 scripts/build-backend-handoff.py`; it includes pricing/invoices, v3 access policy, exact contracts/catalogs, fictitious examples and a verified SHA-256 manifest. Earlier v2/salary ZIPs remain historical.

## Published API integration and backend follow-up

The frontend now uses the actual published API definitions, with strict validation of issued invoice records. Pricing, price types, billing, invoices/exports, v3 access and personal payroll history are wired behind the real server session flags. The frontend does not override absent/disabled flags. Run `npm run check:backend-api -- Docs/backend-api-verification-2026-12-01.json` for read-only contract, signed-out authorization and CORS checks.

The earlier [integration status](Docs/backend-integration-status-2026-12-01.md), [follow-up ZIP](output/golden-leaf-backend-followup-2026-12-01.zip) and [developer prompt](Docs/golden-leaf-backend-followup-prompt.txt) are retained as the pre-1.3.0 handoff. Their confirmed schema/branding fixes are now published; use the latest release verification below for current status and authenticated acceptance limits. Rebuild it with `python3 scripts/build-backend-followup.py`. The original full handoff ZIP is retained; do not ask to rebuild the already published endpoints solely because authenticated checks remain pending.

## Backend follow-up release 1.3.0

The backend follow-up now publishes Golden Leaf branding/version metadata and correct field-scoped invoice nullability. Frontend types use [the released contract](Docs/openapi-v1.3.json) directly, without temporary nullability overrides. [Verification notes](Docs/backend-followup-verification-2026-12-01.md) and [read-only results](Docs/backend-api-verification-followup-2026-12-01.json) record the completed public checks and remaining authenticated acceptance limits. Earlier follow-up ZIPs remain historical; their schema/branding tasks should not be requested again. Actual pricing/invoice availability still follows the authenticated server session flags.
