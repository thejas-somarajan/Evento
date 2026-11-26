# Evento pastel redesign

Review branch: `codex/pastel-app-redesign`, based on `main` at `975940e`.

The supplied specification and reference image remain in this directory. Their visual language is adapted to Evento: event-management wording, the original E/sparkle logo geometry, current roles, permissions and destinations remain intact. The reference's health and wellness content is not part of the app.

## Shared system

- `src/app/globals.css` defines the canvas, charcoal controls, semantic colors, pastel washes, glass fallback, pill controls, rounded cards, typography and navigation geometry.
- `src/lib/appearance.ts` maps route families to their presentation tone without changing route eligibility.
- `src/components/Atmosphere.tsx` supplies hero headers, decorative sparkle/petals and category icons. Large centered heroes are limited to Dashboard, Today and authentication; operational screens use compact headers.
- `src/components/ui.tsx` and `Select.tsx` apply the same system to forms, dialogs, chips, buttons, empty states, validation and status badges. The current control behavior and API operations are preserved.
- `Shell.tsx` uses a floating glass sidebar on desktop and a labeled glass dock below 1024px. The role-specific destinations and permission filtering are unchanged. Main content reserves 132px plus safe-area clearance; browser scroll padding also accommodates the dock.
- `GalleryView.module.css` applies the apricot system to public/private gallery previews and preserves the mosaic and full-screen keyboard-controlled viewer.

| Tone     | Module families                                                                            |
| -------- | ------------------------------------------------------------------------------------------ |
| Lavender | Dashboard, Today, calendar, schedule, bookings, assignments                                |
| Mint     | Authentication, stock, rentals, staff, attendance, infrastructure, settings, profile, More |
| Apricot  | Accounts, expenses, payroll, salary advances, reports, galleries                           |

Plus Jakarta Sans remains bundled. Body text is 16px, metadata 14px, navigation labels 12px, and hero titles 30px with medium weight. Muted text is darker than the reference for readability. Primary white-on-charcoal text has a 17.39:1 contrast ratio; secondary text on white is 7.21:1 and muted text is 5.01:1. Category icons use darker glyphs for contrast against pastel fills. Input boundaries use a separate stronger token. Destructive, success and financial states retain distinct semantic colors and text labels.

Glass surfaces have an opaque fallback when backdrop filtering is unavailable. Reduced-motion preferences disable decorative/control transitions. Existing numeric calendar counts, selected-date lists, stock section master switches, and salary approval versus money-handover separation remain in place. App PNG icons and manifest colors have been regenerated from the recolored original logo.

## Review and validation

Completed on 26 November 2026: 94 unit tests, 202 production desktop/mobile browser checks, TypeScript, source/CSS/test formatting and the production build all pass. Screenshots were reviewed across every module family, authentication, role-specific views, empty/error states, long forms, access/salary dialogs, dropdowns and the gallery viewer.

The production browser suite includes the existing 184 checks and 18 additional redesign checks. New coverage exercises 320px, phone, tablet and desktop navigation; final-card clearance; keyboard sidebar navigation; operational route layouts; authentication states; and manager/permanent-worker/temporary-worker experiences. Existing checks cover owner access, permission changes, public galleries, uploads, tasks, allocations, returns, financial flows and salary advances.

The browser checks use mocked API responses against the production build. They do not replace a manual live-backend acceptance check with real accounts and data.

Reproduce locally:

```sh
npm run test
npm run build
npm run typecheck
npm run format:check
npx prettier --check src/app/globals.css src/components/GalleryView.module.css tests/integration.spec.ts
PLAYWRIGHT_PORT=3014 DESIGN_REVIEW=1 npm run test:e2e:production
```

Run the production build before the standalone TypeScript check; both use generated `.next/types` files and should not run concurrently. With `DESIGN_REVIEW=1`, the suite writes module and interaction screenshots to `/tmp/evento-restored-*.png`, alongside the existing salary/access screenshots. Selected viewport previews are included in `design/review/` for convenient visual review.

No backend schema, API contracts, financial calculations, feature gates or permission definitions were changed. This branch is for visual review; pushing, merging and deployment await a separate request.
