# Frontend deployment

The frontend is a Next.js App Router application with dynamic gallery, booking, stock, and assignment routes. The prepared deployment target is a Node.js server. The existing `stage.evento.pages.dev` gallery origin is a backend configuration value, not evidence that this repository has a configured Cloudflare Pages deployment.

## Cloudflare Worker identity

The existing Cloudflare Workers Builds project is named `evento`. Keep the internal npm package name in `package.json` and both root name entries in `package-lock.json` set to `evento`. Golden Leaf is the displayed product brand; it does not require renaming the existing Worker.

This checkout does not contain a Wrangler/OpenNext configuration. When Workers Builds automatically configures Next.js through OpenNext, OpenNext derives the generated Worker name and self-reference binding from the package name. Changing that name to `golden-leaf` while deploying to the existing `evento` project produces the observed deployment failure: `WORKER_SELF_REFERENCE` references a `golden-leaf` Worker that does not exist. The application build can succeed before this deployment validation fails.

The package metadata now matches the existing Worker. On the next fresh build, confirm the generated binding reads `WORKER_SELF_REFERENCE (evento)` and deployment targets `evento`. If a persistent/generated Wrangler configuration is supplied elsewhere in CI, ensure both its top-level `name` and the `WORKER_SELF_REFERENCE` service target are `evento`. The corresponding configuration fragment is:

```json
{
  "name": "evento",
  "services": [{ "binding": "WORKER_SELF_REFERENCE", "service": "evento" }]
}
```

This fragment is not a complete deployment configuration. Preserve the adapter's entrypoint, assets, images, compatibility settings and any existing bindings. Do not create a second Worker merely to satisfy the stale self-reference.

Sources: [OpenNext configuration generator](https://github.com/opennextjs/opennextjs-cloudflare/blob/main/packages/cloudflare/src/cli/utils/create-wrangler-config.ts), [Cloudflare automatic configuration](https://developers.cloudflare.com/workers/framework-guides/automatic-configuration/).

## Build and verify

Use Node.js matching `^22.12.0 || ^24.0.0 || >=26.0.0`, the installed test runner's supported range (Next.js itself requires at least 20.9). Build on the target operating system/architecture when shipping the standalone bundle.

```bash
npm ci
NEXT_PUBLIC_API_BASE_URL=https://evento-backend-stage.evento-backend.workers.dev/api/v1 npm run build
npm test
npm run typecheck
npm run format:check
npm run test:e2e:production
```

Browser tests require Chrome or `npx playwright install chromium`. Keep localhost:3000 free for the production test server, or use `PLAYWRIGHT_PORT=3100 npm run test:e2e:production` alongside a development server. They mock backend responses and test both desktop and mobile layouts, including direct dynamic-route loads, shortages, private image success/failure states, password controls, and plain-language error recovery.

`NEXT_PUBLIC_API_BASE_URL` is embedded into browser JavaScript at build time. Configure it in the host's build environment; rebuild when changing APIs. The staging fallback exists for local development. Staging deployments must use staging; set the production API explicitly before a production build. The frontend does not need backend secrets or owner credentials.

## Run the prepared bundle

`npm run build` enables Next.js standalone output and copies `public` and `.next/static` into it. The entire `.next/standalone` directory is the deployable artifact, including hidden files and traced dependencies.

From the repository:

```bash
HOSTNAME=0.0.0.0 PORT=3000 npm start
```

Or copy the bundle to the server and run from its root:

```bash
HOSTNAME=0.0.0.0 PORT=3000 node server.js
```

Terminate HTTPS at the hosting platform or reverse proxy. Route all frontend paths to the Next.js server, including direct visits to `/g/{token}` and `/bookings/{id}`. A static-files-only upload does not support these runtime routes. Native Next.js hosts may use their framework integration; Cloudflare hosting requires its Next.js integration and separate platform configuration, which is not included in this Node bundle.

## Backend origin handoff

After obtaining the exact HTTPS frontend origin:

1. Give the backend team that origin (scheme and hostname, plus port only if non-default).
2. Set backend `PUBLIC_APP_URL` to that origin, without an app path, and add the same origin to `CORS_ALLOWED_ORIGINS`. Retain `http://localhost:3000` if local development is still needed.
3. Confirm credentialed JSON and image responses allow that exact origin with `Access-Control-Allow-Credentials: true` and `Vary: Origin`. Wildcard CORS is incompatible with this app's credentialed requests.
4. Read an existing gallery publication again. Its `shareUrl` should now use the live origin; no token migration or republishing is required. Previously copied links retain their old host.

`PUBLIC_APP_URL` and `CORS_ALLOWED_ORIGINS` belong to the backend; setting them on the frontend cannot change backend behavior. Sessions use backend-managed HttpOnly, Secure, SameSite=None cookies. Verify login on the chosen frontend origin in the browsers you intend to support.

## Hosted verification

- Load `/login` directly, sign in, refresh, and log out.
- Open a private image and a sensitive attachment; inspect final response CORS and cache headers.
- Open an existing `/g/{token}` directly in a signed-out browser, including an image. Confirm the URL uses the live frontend origin.
- Verify invalid/revoked guest links show the unavailable state.
- Check a stock conflict shows requested, available, and missing quantities without crashing.

The bundle and local production tests establish deployment readiness. Hosted cookie/CORS behavior and the backend origin handoff must be verified after deployment. No hosted URL has been created by this preparation.

## Preparation checks (2026-11-21)

- 55 unit tests passed, including current/previous shortage payloads, phone formatting, and plain-language errors with diagnostic details hidden.
- TypeScript and source formatting checks passed.
- Production build completed; standalone runtime, public files, fonts, and browser chunks were verified present.
- 88 desktop/mobile browser tests passed against the standalone production server, including stock workflows, action feedback/loading, and custom dropdown pointer/keyboard controls, required validation, submitted values, resets, disabled forms, long/async option lists, viewport fit and modal Escape behavior.
- Read-only staging browser smoke passed all 10 owner screens, session restoration, and logout.
- Live staging private gallery image decoded through the new credentialed blob loader; a separate signed-out browser loaded the public gallery route and image. Verification sessions were logged out.
- The supplied owner credentials were verified with both national and +91 phone formats, and again through the updated local login screen. Verification sessions were logged out; no passwords or operational records were changed.
- The hidden-features PDF was generated from its editable register, checked for text completeness, and visually reviewed on both pages. Its generator and restoration switch are documented in the README.
