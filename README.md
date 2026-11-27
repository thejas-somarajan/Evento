# Golden Leaf

Golden Leaf is an event-management frontend, integrated with the Contract v1.2 staging API. It uses real HttpOnly-cookie sessions and backend data. There is no offline demo database.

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

See [the integration guide](Docs/integration-v1.2.md) for endpoint coverage, response conventions, and verified backend fixes. [The OpenAPI snapshot](Docs/openapi-v1.2.json), refreshed on 2026-11-26, is the source for generated TypeScript types, including screen responses and stock shortages. Run `npm run api:generate` after deliberately updating that snapshot. The shortage reader accepts both the current quantity fields and previous staging fields, with optional holder details.

The build uses Next's Webpack path. Plus Jakarta Sans and its OFL license are bundled locally, so builds do not need Google Fonts access.

The [salary-advance integration](Docs/salary-advances-v1.md) follows the published permanent-worker request, office approval/handover and salary alert APIs. Controls require `Session.features.salaryAdvancesV1` in the authenticated session. Run `npm run check:salary-api` for read-only contract/auth/CORS checks; it makes no financial writes. The original proposed OpenAPI and backend ZIP are historical artifacts; the handoff builder leaves them unchanged now that the operations are published. Authenticated salary accounting and reminder delivery still need live acceptance testing.

`npm run build` produces a complete Next.js server bundle in `.next/standalone`, including public files and browser assets. Start it with `HOSTNAME=0.0.0.0 PORT=3000 npm start`. Set `NEXT_PUBLIC_API_BASE_URL` **before building**; changing it at runtime does not change the browser bundle. See [deployment instructions](Docs/deployment.md) for hosting, packaging, and the backend origin handoff. No hosted deployment has been performed.

## Employee access controls

Owners can open **Staff → Manage access** for individual feature switches and timed grants. Controls remain unavailable until the API advertises access-control v1 enforcement and returns a matching catalog. The three permission endpoints and published contract were checked on staging on 2026-11-25; authenticated behavior remains for manual live acceptance testing. See [the backend handoff](Docs/employee-access-v1.md) for permission semantics, rollout requirements, validation, and verification limits.
