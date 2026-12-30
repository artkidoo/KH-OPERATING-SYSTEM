# Artist-Only Retirement and Reliability Record

This is the active record of the Artist-only boundary and the remaining work. Historical Brand/Business models remain in source and persistence for compatibility; they are not current customer features.

> **Current-state reconciliation (`v39`):** This document retains its historical Phase 3 snapshot below (`v26`, `51` tests). Current repository reality is migration **`v39`** (`122` array collections + `platform_settings` = `123` `kh_*` tables), **108** test files (see [`TEST_INVENTORY.md`](./TEST_INVENTORY.md)), **Paystack-only** billing (Flutterwave retired), **Resend-only** email (SendGrid not implemented), and **3** OAuth/MusicKit music connectors in `src/integrations/providerRegistry.ts` (`spotify`, `apple_music`, `youtube_music`; credential-gated, encrypted via AES-256-GCM).

## Canonical customer architecture

- Artist is the only supported customer identity for signup, demo sessions, onboarding, workspace creation/listing, membership and member workspace APIs.
- The member shell has five destinations: Home, Creative Department, My Work, Documents, and Membership.
- Artist DNA remains distinct from Artist visual branding. KeedoHub's own Brand Room/editorial content is internal platform infrastructure, not a second customer workspace.
- Server workspace access checks verify the authenticated user's ownership/membership before returning `410 LEGACY_WORKSPACE_RETIRED` for an authorized non-Artist workspace. Non-members receive `403` first so the response does not disclose another tenant's workspace.

## Route and API retirement inventory

| Surface | Classification | Current boundary |
|---|---|---|
| Artist signup, onboarding, DNA, releases, membership and creative requests | A — active Artist functionality | Retained and tested. |
| Brand Core/DNA, Brand OS moments/plans/products, business documents, Brand Creative projects, Brand AI, and scoped billing routes | C/B — retired routes over retained historical data | Workspace-scoped routes run `requireWorkspaceAccess`; authorized legacy workspace requests return `410`, unauthorized IDs return `403`. Routes are not reachable by changing navigation or calling an alternate scoped API. |
| Public Brand showcase `/api/public/brands/:slug` | C — retired public functionality | Returns `404`; Artist public routes remain available. |
| Public membership catalog with `identityType=brand` | C — retired public functionality | Returns `410 LEGACY_PRODUCT_RETIRED`; the default catalog is Artist-scoped. |
| Campaign migration/read compatibility | B — historical compatibility | Legacy campaign records are retained; writes are retired and migration to Projects remains idempotent. |
| `/api/admin/brand-room/*` and `/api/admin/cms/*` | D — internal KeedoHub editorial operations | Retained as platform-owned content/brand infrastructure, not customer workspaces. They remain protected by admin-role middleware. |
| `/api/admin/brand-catalog/*` and remaining Brand-domain admin controls | C — retired control plane | A first-match admin middleware returns `410 LEGACY_ADMIN_BRAND_CATALOG_RETIRED` before legacy handlers or mutations. The client has no Brand Catalog methods, and the admin UI has no Brand Catalog navigation or screen. Historical data is not exposed or modified. |
| Brand models, JSON/PostgreSQL snapshot collections, and legacy migration code | B/F — historical compatibility and remaining cleanup | Kept to read/preserve existing records. No schema/table deletion or automatic identity conversion is performed. |

### Object-level and administrative access

- Workspace-scoped routes check ownership/membership before returning the retirement response. Direct object identifiers under these routes therefore do not bypass the boundary.
- Full system administrators also receive the retirement response on legacy customer workspace routes; admin privilege does not enable customer workflow access.
- The workspace deletion endpoint is workspace-scoped and rejects a legacy workspace before invoking the cascading database deletion method.
- No dedicated administrative legacy-record recovery API was verified. Historical records remain in persistence but should be treated as inaccessible to ordinary application routes. Use a controlled database export/recovery procedure until a reviewed recovery interface exists.
- Internal Brand Room routes are distinct from customer Brand workspaces; they must not be used to expose or mutate historical customer workspace records.

## Persistence and migration safety

- No destructive migration was added. Existing `brand_dna`, `brand_cores`, `business_documents`, workspace, and related rows are not deleted or converted by the retirement change.
- Migration v23 is a no-data-change retirement marker: it sets an idempotency flag and does not backfill Brand DNA or public slugs.
- New lifecycle migration records are created only for Artist workspaces.
- Startup migrations still retain historical schemas and catalog compatibility. This repository's ignored local JSON store is a development/test fallback only; its contents are not evidence of production data or counts.
- `db.deleteWorkspace()` remains a destructive cascading operation for a workspace that is actually deleted. Do not call it as an archival mechanism.

### Required production inventory and backup checklist

Before any production schema/data deletion or archival migration:

1. Identify the deployed database engine, schema/version, workspace identity counts, and dependent rows by workspace ID. Do not infer this from local JSON or repository defaults.
2. Record the inventory query, execution time, operator, and export checksum; restrict access to any export containing personal data.
3. Take a verified, restorable database backup and test restoration in an isolated environment.
4. Export legacy workspaces with owner/user references, audit history, subscriptions, documents, assets, and dependent entity IDs; preserve referential integrity and retention/legal holds.
5. Obtain an explicit retention/deletion decision from the data owner, stage a reversible migration, monitor errors, and retain rollback instructions.
6. Only then consider dropping legacy data structures. No production inventory, backup, or restore test is asserted by this repository task.

## Integration truth table

| **Capability** | **Repository state** | **Live verification** |
|---|---|---|
| Paystack membership & release kit billing | Server checkout, verification, and HMAC-SHA512 webhook code exists (`server/billing/`); sole active gateway (Flutterwave retired, historical rows kept); credential-gated | Not live-connected or credential-verified for this task. |
| Gemini text & Artwork Studio (`@google/genai`) | Server SDK adapter exists (`geminiClient.ts`, `artistArtworkRoutes.ts`); credential-gated with non-AI fallback | No live provider response verified for this task. |
| Transactional email (Resend only) | Server outbox, Email Studio & delivery adapter exist (`server/notifications/`); SendGrid is not implemented; credential-gated with `disabled`/`sandbox` modes | No live provider response verified for this task. |
| Spotify, Apple Music, YouTube Music (`src/integrations/providerRegistry.ts`) | 3 server-side OAuth/MusicKit connectors exist in `server/music/`; AES-256-GCM encrypted token vault; credential-gated | Not live-connected or credential-verified for this task. |
| Cloudflare R2/S3 | S3-compatible SigV4 storage driver exists (`server/audio/audioStorage.ts`); credential-gated with POSIX disk fallback | Not live-connected or credential-verified for this task. |

Server keys being configured is not proof of a successful provider connection. Payment, email, and AI readiness indicators must be read as server configuration status, not verified live provider health.

## Existing Artist experience and Release Launch Room

- Regression coverage exercises Artist signup/onboarding, Artist DNA, releases, Launch Room 2.0, Artwork Studio, Growth Intelligence & Next Action lifecycle, Career Goal attribution, Fan CRM & public fan capture, Career Journey & Personalized Feed, creative request lifecycle, membership, and workspace isolation. It does not constitute a formal WCAG accessibility or visual audit of all five destinations.
- **What is implemented today:** Release Launch Room (`ReleaseLaunchRoom.tsx`) provides cover-first gating, tracklist/audio coordination, persisted release milestones, linked content plans, public smart-link pages & KeedoHub-measured view/click tracking (`growth_tracking_events`), public fan signup/consent (`POST /api/public/artists/:slug/fans`), collaborator & curator discovery (`careerNetworkRoutes.ts`, `audienceDiscoveryRoutes.ts`), artist-entered outcome metrics, and release-to-career-goal attribution (`artistGrowthIntelligence.ts`).
- **What remains unimplemented (do not claim otherwise):** Automatic social media publishing, bulk email blast campaigns, and live Spotify/Apple Music/YouTube DSP OAuth metric sync remain unsupported; destination links and artist-entered outcomes are persisted records rather than external DSP sync.

## Test baseline and environment

- Test runner: Node's built-in test runner via `node --import tsx --test tests/*.test.ts`; TypeScript check: `npm run lint` (`tsc --noEmit`); production bundle: `npm run build`.
- There is no repository `.github/workflows` CI configuration in the inspected checkout.
- The artwork-engine raster export test requires ImageMagick `convert` on `$PATH` (verified gracefully passing/skipping when `convert` is absent in the container).
- Migration version assertions follow the current migration version (`v26`).
- Phase 3 Production Readiness & Final Purification verification (`npm test` across 51 test files): **294 tests passed across 92 suites, 0 failed, 0 skipped**.
- Phase 3 purification updates verified: removed dead `src/components/workspace/BrandIdentity.tsx`; purified offline fallback blog posts (`src/data/journalArticlesData.ts`), default SEO metadata (`metadata.json`, `persistence.ts`, idempotent migration `v26`), CMS/Culture user-facing track labels (`CmsAdminTab.tsx`, `CultureParticipationHub.tsx`), public page props (`AuthGate.tsx`, `ForArtistsPage.tsx`, `HowItWorksPage.tsx`, `PortfolioPage.tsx`), and `systemInventoryService.ts` (`v26` schema tags + retired `core_brand_os` marked `Disabled`).
- `npm run lint` (`tsc --noEmit`), `npm run build` (`vite build && esbuild server.ts`), and `bun audit` (`0` vulnerabilities across 322 packages) passed cleanly.
- Migration preservation/idempotency and retired workspace API tests passed. No live external PostgreSQL database, production data inventory, or live provider credentials were inspected in the container sandbox.

## Remaining work

- Remove or formally re-scope the remaining dormant admin Brand Catalog / Brand OS server compatibility handlers and legacy types after confirming zero Artist/document-template dependency. Member access is blocked (`410`); retired endpoints are not historical recovery APIs.
- Complete a visual, keyboard-accessibility, and responsive audit of all five member destinations (`Home`, `Creative Dept`, `My Work`, `Documents`, `Membership`); automated regression coverage is not a substitute for formal accessibility review.
- Perform the production inventory/backup checklist (`docs/PRODUCTION_READINESS_CHECKLIST.md`) before any destructive cleanup.
- Validate live payment, Resend/SendGrid email, and Gemini connections only with authorized staging/production credentials; Spotify, Apple Music, YouTube, R2/S3 object storage, observability, and external analytics connectors remain unimplemented or metadata-only.

## Milestone 6 dependency and production inventory

### Admin Brand Catalog

- The customer-facing Brand Creative Catalog is retired. Admin Brand Catalog navigation, client methods, and the combined catalog screen have been removed.
- `/api/admin/brand-catalog/*` is protected by authentication and admin middleware and returns `410 LEGACY_ADMIN_BRAND_CATALOG_RETIRED` before any legacy catalog mutation or lookup.
- Retained Brand Creative models, database collections, migrations, and fixtures exist only for historical compatibility. They are not seed data for a current customer vertical.
- The Artist Artwork Engine remains separately available to authorized production administrators. It is not the retired customer Brand Catalog.
- Legacy Brand Room/CMS infrastructure remains valid only as KeedoHub-owned editorial platform infrastructure.

### Canonical Artist destinations

- Home, Creative Department, My Work, Documents, and Membership remain the only primary member destinations.
- Artist DNA and settings remain integrated with Artist profile/context surfaces rather than top-level workspace destinations.
- Legacy `/brand`, `/brand-profile`, `/business`, and Brand customer sections were removed from canonical workspace routing. Public `/brand/:slug` entries remain retirement aliases and do not expose customer data.
- Document Studio preserves Artist-only published templates and generated-document authorization. Legacy business document records remain historical compatibility only.

### Production readiness inventory

No production database inventory or backup evidence is available in this repository environment. Before production migration or archival work, an operator must inventory PostgreSQL schema versions and retained workspaces, verify a restorable backup, test restoration in isolation, export historical rows with referential and audit metadata, obtain retention approval, and stage a reversible migration plan.

Additional production blockers include: authorized payment credentials and webhook configuration, Gemini credentials, persistent object storage configuration, OAuth callback URLs and scopes, Resend or equivalent email configuration, TLS, monitoring/error reporting, rate-limit tuning, privacy/consent and data-retention decisions. No live provider or restore claim is asserted here.

## Milestone 6.1 legacy and verification record

### Legacy route handlers

- Workspace-family prefix guards now execute before Brand Core, Brand DNA, Brand OS, business-document, and Brand Creative handler registrations. Legacy workspaces receive `410 LEGACY_WORKSPACE_RETIRED`; Artist workspaces receive `403 ARTIST_BRAND_ROUTE_UNAVAILABLE`; unknown workspaces receive `404`.
- `/admin/brand-catalog/*` is guarded before every collection/template mutation and lookup with `410 LEGACY_ADMIN_BRAND_CATALOG_RETIRED`.
- The exact legacy Brand implementations remain registered only as source-level compatibility code behind prefix retirement middleware. They have no active client imports or navigation entry and cannot perform writes through these prefixes.
- Internal `/api/admin/brand-room/*` and `/api/admin/cms/*` routes remain because they operate KeedoHub-owned editorial infrastructure, not customer workspaces.

### Browser verification

Real Playwright browser verification completed against the built server:

| Viewport | Result |
|---|---|
| 360×800 | No document overflow; no negative SVG rect heights; stale Artist/Business copy absent |
| 390×844 | No document overflow; no negative SVG rect heights; stale Artist/Business copy absent |
| 768×1024 | No document overflow; no negative SVG rect heights; stale Artist/Business copy absent |
| 1440×900 | No document overflow; no negative SVG rect heights; stale Artist/Business copy absent |

The browser exposed and the implementation corrected:

- The public hero no longer renders stale “Artists and Businesses” positioning text.
- Editorial-thumbnail SVG bars no longer emit negative heights.
- Mobile header utility controls use mobile-safe sizing and no longer create the 360px header overflow.
- Artist workspace mobile navigation was rendered with the five canonical destinations.

Automated axe/WCAG tooling is not installed in this repository. Browser snapshots were used to verify landmarks, headings, control names, dialog presence, keyboard-focus behavior where exercised, and responsive layout. This is not a WCAG certification.

### Performance

- Admin Dashboard: 479.37 kB.
- `vendor-pdf`: 667.52 kB, isolated into a separate chunk.
- Artist routes do not import the admin dashboard directly; it remains route-lazy-loaded.
- Further splitting was not applied because the PDF vendor chunk is isolated and the admin dashboard is already below the 500 kB threshold.
