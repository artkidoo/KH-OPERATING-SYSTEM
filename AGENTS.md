# AGENTS.md — Developer & AI-Agent Guidance for KeedoHub

> **Canonical Product:** KeedoHub is an **Artist Career Operating Platform** helping independent and emerging music artists build identity, create and release music, develop audiences, manage career objectives, and pursue professional growth.  
> **Companion Docs:** [`README.md`](./README.md) · [`docs/PHASE_STATUS.md`](./docs/PHASE_STATUS.md) · [`docs/ARCHITECTURE_DECISIONS.md`](./docs/ARCHITECTURE_DECISIONS.md) · [`docs/ARTIST_ONLY_RETIREMENT.md`](./docs/ARTIST_ONLY_RETIREMENT.md)

---

## 1. Non-Negotiable Product & Scope Boundaries

1. **Artist-Only Customer Platform (ADR-020):**
   - Artist is the sole active customer identity for signup, demo sessions, workspace creation, onboarding, membership, and workspace APIs.
   - **Never reintroduce Brand, Business, or Company customer verticals**, customer `/brand` routes, or `POST /api/public/brands/:slug` responses. Legacy workspace-scoped Brand routes intentionally return `410 LEGACY_WORKSPACE_RETIRED` (or `403` for non-members) and admin Brand Catalog endpoints return `410 LEGACY_ADMIN_BRAND_CATALOG_RETIRED`.
   - Internal platform Brand Room / CMS (`/api/admin/brand-room/*`, `/api/admin/cms/*`) belongs strictly to KeedoHub editorial/operations staff (`admin` / `super_admin`), never customer workspaces.
2. **Preserve the 5 Canonical Member Destinations:**
   - Primary workspace navigation (`src/utils/navigation.ts`, `src/components/workspace/WorkspaceShell.tsx`) must remain **5 destinations**:
     1. `Home` (Welcome-back banner, Overview, Career Journey, Personalized Feed)
     2. `Creative Dept` (`ReleasesView` & `ReleaseLaunchRoom`, `ArtistContentStudioView`, `ArtistOpportunitiesPanel`)
     3. `My Work` (Requests, Review & Approvals, Projects, Library)
     4. `Documents` (Artist Identity EPKs, press kits & standing docs; Release Press Kits)
     5. `Membership` (Artist Pro & Premier plans, per-release activation pricing, billing)
   - Keep `Artist DNA` (`ArtistProfileView`) and account/workspace settings reachable via profile/account/toolbar triggers without adding extra top-level sidebar tabs.
   - Keep workspace & admin labels user-centered (avoid exposing internal build phases or developer jargon in member or operator UI).
   - Never expose customer-facing DIY canvas/design-editor tabs or re-enable routes under `STUDIO_TABS` / `RemovedTools` (`/removed`).
3. **Reuse Before Creating:**
   - Extend existing domain modules (`server/domain/*`), route modules (`server/routes/*`, `server/ai/*`, `server/billing/*`), workspace components (`src/components/workspace/*`), and `src/services/api.ts` rather than introducing parallel dashboards or duplicate entity models.

---

## 2. Architecture, Persistence & Security Rules

1. **Persistence (`server/db.ts`, `server/db/persistence.ts`, `server/db/migrations.ts`):**
   - Production uses PostgreSQL (`PostgresStore`) storing **122** array collections + `platform_settings` (`123` `kh_*` JSONB tables). `server/db/supabase_schema.sql` is an unwired historical SQL file; do not assume runtime tables map to it.
   - `JsonStore` (`data/keedohub_db.json`) is strictly a dev/test/unconfigured standalone fallback. **Never commit user/workspace/demo data to `data/keedohub_db.json`** (`users`, `sessions`, `workspaces`, and customer records must remain empty; only platform-owned CMS/Culture/KH Marketing editorial seed items are populated at startup).
   - Startup domain migrations (`runDomainMigrations` in `server/db/migrations.ts`, currently **`v39`**) must remain deterministic, additive, and idempotent. Never write destructive migrations that drop or convert historical Brand/Business rows without an explicit retention/export process (`docs/PRODUCTION_READINESS_CHECKLIST.md`).
   - Run `await db.flushPersistence()` on critical state transitions so persistence errors surface cleanly (`503 PERSISTENCE_WRITE_FAILED`).
2. **Authorization & Tenant Isolation:**
   - All workspace routes must enforce `requireAuth`, `requireWorkspaceAccess`, and (for Artist customer endpoints) `requireWorkspaceIdentity("artist")` plus intra-workspace capability helpers (`canEditWorkspaceContent`, `canApproveInWorkspace`, etc.).
   - Use `isFullSystemAdmin(req.user!.systemRole)`—never allow `support` role users to mutate workspaces, bypass tenant membership, or enter internal admin mutation branches.
   - Public endpoints (`/api/public/artists/:slug/*`, `/api/public/releases/:slug`, `/api/public/growth/track`) must never leak private workspace records, private master audio, or secret tokens.
3. **AI, Media & Integration Honesty:**
   - Keep `@google/genai` strictly server-side (`server/ai/*`, `GEMINI_API_KEY`) with deterministic non-AI fallbacks when unconfigured; enforce `aiRateLimit`, bounded inputs, and explicit `canEdit` checks for AI tool mutations.
   - Never render untrusted HTML/SVG via `dangerouslySetInnerHTML`; keep media/asset URLs validated through `server/security/guards.ts`.
   - `src/integrations/providerRegistry.ts` lists **3** canonical Connected Music providers (`spotify`, `apple_music`, `youtube_music`) backed by credential-gated server-side OAuth/MusicKit flows (`server/music/*`, AES-256-GCM encrypted token vault). Never fabricate private DSP analytics or claim live sync when credentials are unset.
   - **Billing** is **Paystack-only** (Flutterwave retired; historical ledger records preserved read-only). **Transactional Email** is **Resend-only** (SendGrid is not implemented); Email Studio test sends are strictly locked to `EMAIL_TEST_RECIPIENT`.

---

## 3. Codebase Map (Quick Reference)

- **Frontend (`src/`):** `App.tsx`, `context/` (`AuthContext`, `WorkspaceContext`, `CreativeBrainContext`, `ThemeContext`), `components/HeroStudioOS.tsx`, `components/pages/` (`JournalPage`, `ForArtistsPage`, `HowItWorksPage`, `DocumentationPage`, `FAQPage`, `StoryPage`), `components/workspace/` (`WorkspaceShell`, `ArtistHome`, `ArtistCareerJourneyView`, `ArtistPersonalizedFeedView`, `ArtistCareerMapPanel`, `CreativeDepartmentView`, `ReleaseLaunchRoom`, `ReleasesView`, `ArtistContentStudioView`, `ArtistOpportunitiesPanel`, `MyWorkView`, `ClientReviewRoom`, `DocumentsHub`, `AssetKitsView`, `ArtistProfileView`), `components/admin/` (`AdminDashboard`, `marketing/KhMarketingStudio`, `marketing/MarketingOverviewView`), `services/api.ts`, `utils/navigation.ts`.
- **Backend (`server/`):** `server.ts`, `app.ts`, `db.ts`, `db/persistence.ts`, `db/migrations.ts`, `routes.ts`, `routes/` (`artistExperienceRoutes`, `audienceDiscoveryRoutes`, `careerNetworkRoutes`, `cultureRoutes`, `growthEngineRoutes`, `khMarketingRoutes`, `lifecycleRoutes`), `domain/` (`artistExperienceEngine`, `artistGrowthEngine`, `artistGrowthIntelligence`, `artistReleaseOS`, `khMarketingEngine`, `khMarketingRenderer`, `documentGovernance`, `lifecycleIntelligence`, `membershipBilling`, `productionLifecycle`, internal `homepageManager`/`cultureEngine`/`brandRoom`), `ai/` (`aiRoutes`, `artistArtworkRoutes`, `creativeBrainService`, `illustratedArtworkEngine`, `geminiClient`, `memoryRetrievalService`, `productionOrchestrator`, `artDirectionConsole`), `billing/`, `audio/`, `notifications/`, `security/`, `config/`.

---

## 4. Required Verification Commands

Run these checks from the repository root after code changes:

```bash
npm run lint     # TypeScript typecheck (tsc --noEmit)
npm run build    # Vite client bundle + esbuild server/server.ts -> dist/server.cjs
npm test         # Node test runner across tests/*.test.ts (108 test files; see docs/TEST_INVENTORY.md)
```

> **Environment note:** Raster artwork export tests (`tests/phase28_artworkEngine.test.ts`) require system ImageMagick (`convert`) on `$PATH` and skip/fail cleanly when absent. External PostgreSQL, payment gateways, email providers, and live Gemini responses are not present in offline sandboxes and must not be claimed as live-verified without real staging credentials.
