# KEEDOHUB — Current Status, Active Roadmap & Phase History

> **Purpose:** Authoritative tracker for KeedoHub's current **Artist Career Operating Platform** state, active priorities, and historical Phase 0–14 build records.  
> **Rule:** Distinguish `Implemented in Code`, `Credential-Gated / Unverified Externally`, `Planned`, and `Retired / Archived`.  
> **Companion Docs:** [`README.md`](../README.md) · [`AGENTS.md`](../AGENTS.md) · [`ARCHITECTURE_DECISIONS.md`](./ARCHITECTURE_DECISIONS.md) · [`ARTIST_ONLY_RETIREMENT.md`](./ARTIST_ONLY_RETIREMENT.md)

---

## Current Platform Status & Active Roadmap

| Metric | Current Truth |
|---|---|
| **Product Focus** | **Artist-Only Career Operating Platform** (Brand/Business customer verticals retired under **ADR-020**) |
| **Canonical Navigation** | **5 Artist Destinations:** `Home` (Career Journey, Overview, Personalized Feed), `Creative Dept` (`Releases`, `Artist Presence Studio`, `Opportunities`), `My Work`, `Documents`, `Membership`. **Unified Profile:** `Artist Profile`, `Creative Identity`, and `Approval` under `Artist DNA` trigger. **Admin HQ:** **9 operational domains** (`Command Centre`, `KH Marketing`, `Artist Management`, `Releases & Distribution`, `Creative Department`, `Studio Production`, `KH Culture`, `Finance & Billing`, `Platform & Security` including **Email Studio** and **Integrations & Music OAuth**). |
| **Schema / Migration Version** | **`v39`** (`runDomainMigrations` in `server/db/migrations.ts`: `v32` KH / Marketing engine, `v33` Artist Content Studio separation, `v34` Pro/Premier & release activation pricing, `v35` 7-day KeedoHub Launch Pack, `v36` Artist Presence Studio V2 foundation, `v37` strategic & character intelligence, `v38` KH Marketing OS upgrade, `v39` Email Studio foundation `email_templates` & `email_template_versions`) |
| **Database Layout** | `PostgresStore` (`126` array collections + `platform_settings` = `127` `kh_*` JSONB tables) when `DATABASE_URL` is configured (PostgreSQL / Neon); isolated `JsonStore` dev/test fallback |
| **Current Verified Capabilities** | **Implemented in code & automated-test verified:** 5-destination Artist OS, **Unified Paystack-only Billing Experience** (`UnifiedCheckoutSummaryModal` + shared receipt/history distinguishing recurring memberships vs one-time release campaign kits, showing discount & final payable amount; historical Flutterwave ledger preserved read-only), **Admin HQ Email Studio** (`EmailStudioPanel` across 6 categories, live sandboxed Desktop/Mobile preview, versioning & rollback, RBAC read-only for `support`, `EMAIL_TEST_RECIPIENT`-locked test sending, **Resend-only** delivery monitor), 9-desk **KH Marketing OS**, **Editorial Launch** default campaign suite (`vector_blueprint` retained as legacy), **Manual Creative Review** default policy, **Currency Preference Initialization** (`USD`/`NGN`), illustrated **Artist Identity Credential**, **Artist Presence Studio**, **116** categorized automated tests ([`TEST_INVENTORY.md`](./TEST_INVENTORY.md)), and GitHub Actions CI (`.github/workflows/ci.yml` matching `bun.lock`). *(Note: Backend/domain identifiers retain `Artist Content Studio` naming for compatibility while artist navigation displays `Artist Presence Studio`.)* |
| **Next Approved Operational & Product Priorities** | 1. **Live Staging Provisioning & External Verification:** Managed PostgreSQL/Neon (`DATABASE_URL`), Cloudflare R2, strong 32+ char secrets, and live sandbox checks for Paystack, **Resend** (`RESEND_API_KEY`, `EMAIL_TEST_RECIPIENT`), and Gemini (`GEMINI_API_KEY`) per [`PRODUCTION_DEPLOYMENT_RUNBOOK.md`](./PRODUCTION_DEPLOYMENT_RUNBOOK.md). **SendGrid is not implemented.**<br>2. **Social & Search Connectors:** Meta Graph, X, TikTok, YouTube publishing, and Google Search Console remain unconfigured (`manual_handoff` / `not_configured`). Connected Music (`spotify`, `apple_music`, `youtube_music`) server adapters exist in `server/music/` and are credential-gated.<br>3. **Background Scheduler:** Unattended autonomous planning for Artist Presence Studio is not yet backed by a persistent job scheduler.<br>4. **Browser QA:** Execute desktop & mobile interactive visual QA in a live browser environment. |

---

## Historical Build Phase Matrix (Phases 0–14 Archive)

> **Historical Note:** The matrix and phase logs below document Phases 0–14 prior to and through the Artist-only transition (`ADR-020`) and subsequent Artist Career OS milestones (`ADR-021`). Retained for engineering traceability.


| Phase | Name | Status | Dependencies | Target Next Action |
|---|---|---|---|---|
| **Phase 0** | Product Constitution & Documentation | **Completed** | None | Constitution & ADRs locked |
| **Phase 1** | Security & Production Foundations | **Completed & Locked** | Phase 0 | Security baseline preserved & verified |
| **Phase 2** | Core Architecture & Canonical Workflows | **Completed** | Phase 1 | Domain models, migrations, & lifecycle consolidated (`ADR-010`–`ADR-012`) |
| **Phase 3** | Artist Release OS | **Completed** | Phase 2 | Cover-first milestone gating (`ADR-006`) & release planning OS |
| **Phase 4** | Brand Creative Department | **Completed** | Phase 2 | Brand DNA token injection, 11-industry taxonomy, Moments, Kits & Brand Planning OS (`ADR-007`) |
| **Phase 5** | Creative Intelligence & Art Direction | **Completed** | Phases 2, 3, 4 | Contextual Memory, 10 Composition Families, Anti-Repetition, Quality Rubrics & Human Art Direction Authority (`ADR-013`) |
| **Phase 6** | Studio Production Operations | **Completed** | Phases 1, 2, 3, 4, 5 | Monotonic lifecycle, brief clarification, internal QC gate, stale approval invalidation, 500MB media bounds, workload queues & delivery recovery (`ADR-014`) |
| **Phase 7** | Membership & Customer Experience | **Completed** | Phases 1, 2, 6 | Server-authoritative subscriptions, Paystack/Flutterwave checkout & verified webhooks, canonical quota enforcement, onboarding/account polish & admin billing console (`ADR-015`) |
| **Phase 8** | Notifications & Connected Workflows | **Completed** | Phases 1, 3, 4, 6, 7 | Outbox delivery, notification preferences & admin health stats |
| **Phase 9** | Quality, Performance & Scale | **Accepted with Caveats** | Phases 1–8 | Atomic stores, UNNEST batching, retry worker, `/api/ready` & bundle split |
| **Phase 10** | Launch Readiness | **Accepted with Caveats** | Phases 1–9 | Hardened runtime, runbooks & launch checklist verified |
| **Phase 11** | Staging Cutover & Live Infra Verification | **Accepted with Caveats / Blocked for Live Traffic** | Phases 1–10 | Automated SQL DDL/UNNEST/RLS test, audio range/backup verification, CDP headless Chrome smoke test, reverse proxy audit (`ADR-017`); external infra unverified |
| **Phase 12** | Admin HQ, Platform Control & Brand Room Studio | **Completed** | Phases 1–11 | Consolidated Admin HQ + real action queues, isolated Brand Room Growth Studio with real exports, Blog & Banner CMS, Outbox console & streamlined Auth (`ADR-018`) |
| **Phase 14** | Growth, Discoverability, Portfolio CMS & Creative Excellence | **Completed & Verified** | Phases 1–12 | Complete 8-domain Admin HQ Inventory, live `<SeoHead>` + route metadata/audit, Portfolio Case Studies CMS, 4-Layer Brand Room Engine & Share Kit, My Work skeletons, orphan cleanup (`167/167` tests + Chrome CDP verified) |
| **Hardening** | Production Integrity, Security & Tenant Isolation Milestone | **Completed & Verified** | Phases 1–14 | Fail-closed lifecycle & delivery gates, cross-tenant & `support` isolation, Creative Brain RBAC/tool validation, `PostgresStore` `flushPersistence()` `503` propagation & startup fail-fast (`ADR-019`; `180/180` tests passing) |

---

## Detailed Phase Records

### Phase 0 — Product Constitution & Documentation
- **Status:** `Implemented` (Documentation Lock complete)
- **Acceptance Criteria:**
  - [x] `README.md` updated to reflect vision, operating model, current architecture, roadmap, setup instructions, and doc links.
  - [x] `docs/KEEDOHUB_MASTER_PLAN.md` *(historical Phase 0 reference — file no longer present in this repository checkout; superseded by `README.md`, `PHASE_STATUS.md`, and `ARCHITECTURE_DECISIONS.md`)* created with full product constitution, Artist/Brand/Studio visions, Creative Quality Principle, Canonical Lifecycle, Phases 0–10, and governance rules.
  - [x] `docs/PHASE_STATUS.md` created with persistent phase tracker, evidence, blockers, and next approved action.
  - [x] `docs/ARCHITECTURE_DECISIONS.md` created capturing durable ADRs and legacy spec reconciliations.
  - [x] Legacy specification (`KEEDOHUB_BLUEPRINT_SPEC.md`) inspected and reconciled with cross-reference banner.
  - [x] Zero application code or runtime behavior modified during Phase 0.
- **Evidence:**
  - Inspected `README.md`, `KEEDOHUB_BLUEPRINT_SPEC.md`, `package.json`, `server.ts`, `server/routes.ts`, `server/db.ts`, `server/db/persistence.ts`, `server/db/supabase_schema.sql`, `src/types.ts`, `src/utils/navigation.ts`, `src/components/workspace/WorkspaceShell.tsx`, `src/components/RemovedTools.tsx`, `src/context/AuthContext.tsx`, `src/domain/membership.ts`, `src/components/MembershipView.tsx`.
  - Created/updated documentation files only.
- **Unresolved Issues / Contradictions Surfaced for Later Phases:**
  1. Legacy `KEEDOHUB_BLUEPRINT_SPEC.md` marked all §30 criteria `✅` and listed `/studio` as active, whereas `src/utils/navigation.ts` routes `/studio` to `RemovedTools` (`/removed`) and operations run via `/admin` and `/production-center`.
  2. `server/routes.ts` exposes `POST /api/auth/demo` (`AuthContext.demoLogin`), and `src/components/MembershipView.tsx` has a self-service `"Try Pro"` toggle — both require Phase 1 / Phase 7 remediation before production.
  3. Overlapping domain entities exist in `server/db.ts` (`creative_requests` + `production_jobs` vs `studio_requests` + `studio_quotes` + `studio_projects` + `studio_deliverables`; `campaigns` vs `projects`; `creative_memories` vs `creative_memory_items`; `brand_dna` vs `brand_cores`) — scheduled for Phase 2 audit and consolidation.
  4. `server.ts` defines `/api/ai/*` endpoints separately from `server/routes.ts` (`apiRouter`) and references `gemini-3.7-flash` in `server.ts` / `server/ai/creativeBrainService.ts` while `server/routes.ts` / `server/radar/creativeRadarService.ts` use `gemini-2.5-flash` — needs Phase 1/2 security & AI audit.
  5. `server/db/persistence.ts` implements JSONB-per-collection `kh_*` tables in PostgreSQL (plus `JsonStore` fallback), while `server/db/supabase_schema.sql` defines a separate normalized relational schema not wired to runtime code — needs Phase 2/9 persistence decision.

---

### Pre-Phase 1 Repository Baseline (Verified Facts vs. Unverified Areas)

> This baseline records what currently exists in the repository so Phases 1–10 do not rely on stale claims in legacy docs.

| Area | Current State | Verification Level | Notes / Evidence |
|---|---|---|---|
| **Build & TypeScript Compilation** | `Implemented` (Compiles) | Verified in prior migration setup | `vite build`, `esbuild server.ts`, and `tsc --noEmit` passed prior to Phase 0 docs lock; dev server responded `200` on `/api/health` and `/` |
| **Unified Workspace Shell** | `Implemented` | Inspected in code | `src/components/workspace/WorkspaceShell.tsx` & `src/utils/navigation.ts` enforce Artist vs Brand navigation and `BrandGuardNotice` |
| **Authentication & Sessions** | `Partially Implemented` | Inspected in code | `scrypt` password hashing & SHA-256 session tokens in `server/db.ts`; however `POST /api/auth/demo` exists and rate-limiting / full route security audit is pending (Phase 1) |
| **Persistence Layer** | `Partially Implemented` | Inspected in code | `PostgresStore` (`kh_*` JSONB snapshot tables) + `JsonStore` (`data/keedohub_db.json`) in `server/db/persistence.ts`; full snapshot rewrite on save will need scalability/migration review |
| **Artist Release Journey** | `Partially Implemented` | Inspected in code | `ReleasesView`, `ReleaseBuilder`, `AssetKitsView` exist, but mandatory cover-first gating and full Phase 3 release-cycle workflow are not yet enforced |
| **Brand Creative Department** | `Partially Implemented` | Inspected in code | `BrandProfileView`, `BrandMarketingView`, `DocumentsHub`, `BrandPresentationsView`, `BrandKitsView` exist; true Brand DNA token injection into art-directed production & industry-aware planning is Phase 4 |
| **Creative Memory & Radar** | `Partially Implemented` | Inspected in code | `CreativeMemoryService` / `MemoryRetrievalService` / `CreativeRadarService` exist on server; anti-repetition & art-direction quality rubric belong to Phase 5 |
| **Studio Production Operations** | `Partially Implemented` | Inspected in code | `AdminDashboard`, `ProductionCenter`, `creative_requests`, `production_jobs`, `studio_*` models exist with overlapping lifecycles to consolidate in Phase 2 & harden in Phase 6 |
| **Membership & Billing** | `Partially Implemented` | Inspected in code | `src/domain/membership.ts` defines capabilities; `MembershipView.tsx` currently uses a self-service `"Try Pro"` toggle with no real payment gateway (Phase 7) |
| **Notifications & Integrations** | `Partially Implemented` | Inspected in code | `notifications` endpoints & `IntegrationsHub` exist; consent controls, calendar sync, and live external OAuth/connectors need Phase 8 audit |
| **Automated Test Suite & CI** | `Planned` (Missing) | Inspected `package.json` | No test runner (`vitest`/`jest`/`playwright`) or CI workflow configured yet (Phase 9) |

---

### Phase 1 — Security & Production Foundations
- **Status:** `Implemented` (**Completed & Locked**)
- **Dependencies:** Phase 0 Documentation Lock.
- **Verified Implemented Controls (Priorities A–H):**
  - **Priority A — Demo Auth & Privilege Escalation Prevention (PASS):** `POST /api/auth/demo` (`server/routes.ts`) returns `403` for `admin`, `super_admin`, `support`, `400` for unrecognized/empty payloads, enforces `NODE_ENV=production` gating (`403` when `ALLOW_DEMO_MODE` is unset or `false`, customer-only `systemRole="user"` when `ALLOW_DEMO_MODE=true`), and `POST /api/auth/signup` ignores caller-supplied `systemRole`/`role` and enforces `allowNewSignups`. UI `"Admin Demo"` triggers were removed from `AuthModal.tsx` and `AdminDashboard.tsx`.
  - **Priority B — Committed Database & Demo Data Sanitization (PASS in repo; external history action tracked below):** `data/keedohub_db.json` contains clean empty collections (`0` users, `0` sessions, `0` workspaces) matching `data/keedohub_db.example.json`; `.gitignore` excludes `data/*.json` (except `data/*.example.json`), `.env*` (except `.env.example`), `uploads/`, `*.sqlite`, and `*.db`.
  - **Priority C — Membership, `support` Role & Server-Authoritative Entitlements (PASS):** `MembershipView.tsx` removed `"Try Pro"`; `PUT /api/workspaces/:workspaceId` blocks protected top-level and `settings` keys (`403`); `POST /api/workspaces/:workspaceId/creative-requests` computes `membershipEntitlement` server-side; `POST /api/admin/workspaces/:workspaceId/membership` restricts tier updates to `super_admin`/`admin`; `PUT /api/workspaces/:workspaceId/creative-requests/:requestId` enforces `isFullSystemAdmin` (`support` cannot enter the admin branch) and rejects client `membershipEntitlement` / lifecycle injection (`403`). Studio quote prices derive from server catalog pricing (`POST /studio/requests`) and quote creation (`POST /studio/quotes`) is restricted to `super_admin`/`admin`.
  - **Priority D — Fail-Fast Production Persistence (PASS):** `resolvePersistenceConfig` (`server/db/persistence.ts`) throws when `NODE_ENV=production` lacks `DATABASE_URL` or sets `DB_ENGINE=json`, and when `DB_ENGINE=postgres` lacks `DATABASE_URL`; `server.ts` awaits `db.initialize()` before listening; `JsonStore` dev/test persistence functions via `KEEDOHUB_JSON_DB_PATH`.
  - **Priority E — AI Route Authentication, Bounds, Tool RBAC & Frontend Auth (PASS):** Unauthenticated `/api/ai/*` duplicates in `server.ts` were removed; all mounted AI routes (`/api/ai/epk-bio`, `/api/ai/audio-critique`, `/api/ai/artist-rollout`, `/api/ai/lyrics-assistant`, `/api/ai/dsp-pitch`, `/api/ai/brand-strategy`, `/api/ai/campaign-builder`, `/api/ai/creative-brain*`, `/api/onboarding/interpret`, `/api/workspaces/:workspaceId/studio/ai-brief-assist`, `/api/workspaces/:workspaceId/collaboration/summarize-feedback`, `/api/workspaces/:workspaceId/radar/signals/:signalId/ask-brain`, `/api/workspaces/:workspaceId/content-items/generate-opportunity-batch`) enforce `requireAuth`, workspace access + edit RBAC (`403`), bounded payloads (`validateConversationHistory`, `validateDirectActionRequest`, `validatePinnedContext`, bounded batch counts), `ALLOWED_CREATIVE_BRAIN_TOOLS` tool allowlist, and `aiRateLimit` (`429`). `AnalyticsView.tsx` and `integrationService.ts` route all API requests through authenticated `apiRequest` (injecting Bearer headers and triggering `AUTH_EXPIRED_EVENT` on `401`).
  - **Priority F — Session Revocation, Workspace Isolation, Intra-Workspace RBAC & Onboarding Integrity (PASS):** `POST /api/auth/logout`, user suspension, and system-role updates revoke tokens (`401`). Centralized RBAC helpers (`canEditWorkspaceContent`, `canDeleteWorkspaceContent`, `canApproveInWorkspace`, `canRequestRevisionsInWorkspace`, `canCommentInWorkspace`, `canViewInternalNotesInWorkspace`, `canManageWorkspace`) block `viewer` from approvals/auto-delivery/deletions/mutations/comments (`403`), block `client` from internal comments, modifying/deleting others' comments, quote creation/approval, and auto-delivery (`403`), and block `CANCELLED` job approvals (`409`). `POST /api/onboarding/initialize` verifies workspace existence (`404`), non-suspended status (`403`), `canManageWorkspace` (`403`), and rejects changing `identityType` on existing workspaces (`403`).
  - **Priority G — Asset URL & Data URI Safety (PASS):** `isSafeAssetUrl` + `validateAssetUrlField` enforce a strict base64-only raster image/audio/video/PDF data-URI allowlist (blocking `image/svg+xml`, `audio/svg+xml`, `video/svg+xml`, HTML, `javascript:`, protocol-relative `//`, `/uploads/` traversal/percent-encoded traversal, embedded URL credentials, and metadata/link-local hosts) across `assets`, `releases`, `brand-core`, `products`, `creative-requests`, `production-jobs/revision`, `admin/production/*`, `studio/*`, `members`, `comments`, `approvals`, `revisions`, and `workspaces`.
  - **Priority H — Request Body Limits, CSP & Conditional HSTS (PASS):** `server/app.ts` replaces global `50mb` limits with a compact `2mb` JSON/urlencoded parser, scopes `35mb` JSON limit solely to media upload/delivery paths, adds `Content-Security-Policy` (`object-src 'none'`, `frame-ancestors 'self' https:`, SHA-256 inline-script hash in production), and emits `Strict-Transport-Security: max-age=31536000; includeSubDomains` exclusively in HTTPS production mode.
- **Acceptance Criteria:**
  - [x] Repository security audit completed across Priorities A–H.
  - [x] Demo login (`POST /api/auth/demo`) blocks privileged roles (`403`), enforces `NODE_ENV=production` gating, and removes Admin Demo UI.
  - [x] `data/keedohub_db.json` sanitized and `data/*.json` ignored in `.gitignore` (excluding `data/*.example.json`).
  - [x] Fail-fast PostgreSQL enforcement verified; no silent `JsonStore` fallback in production.
  - [x] Every workspace, asset, onboarding, studio, comment, and AI route enforces least-privilege RBAC, safe asset URL/data-URI validation, bounded payloads, and `support`-safe entitlement isolation.
  - [x] Security suite (`npm test`: `18/18` passing across 7 suites), `npm run lint` (`tsc --noEmit`), `npm run build`, and `bun audit` (`0` vulnerabilities across 322 packages) verified cleanly.
- **Verification Evidence:**
  - `npm test` (`tests/security.phase1.test.ts`): **18/18 tests passed** (7 suites, 0 failed).
  - `npm run lint` (`tsc --noEmit`): **passed (exit 0)**.
  - `npm run build` (`vite build && esbuild server.ts --bundle --platform=node --format=cjs --packages=external --sourcemap --outfile=dist/server.cjs`): **passed (exit 0)**.
  - `bun audit`: **No vulnerabilities found (checked 322 packages)**.
  - `data/keedohub_db.json` verified untouched at `0` users, `0` sessions, `0` workspaces.
- **Residual Risks (Scoped for Later Phases / External Ops):**
  - **Blob/Object Storage:** Media uploads use base64 data URIs or `/uploads/` URLs inside the `kh_*` JSONB store (scoped `35mb` parser on upload endpoints); migrating binary media to external object storage belongs to Phase 6/9.
  - **In-Process Rate Limiter:** `aiRateLimit` / auth rate limiting uses in-memory per-instance sliding windows (`server/security/guards.ts`); multi-instance horizontal scaling should adopt a shared store (Redis/Postgres) in Phase 9.
  - **Integration Offline Cache:** `src/integrations/integrationService.ts` retains local `localStorage` cache fallback when offline, gated behind authenticated `apiRequest` sync when signed in; live OAuth connectors move to Phase 8.
- **External Deployment Prerequisites (Outside Codebase):**
  - Purge historical commits containing legacy `data/keedohub_db.json` / demo password hashes from upstream Git history if repo history is public or shared.
  - Provision PostgreSQL (`DATABASE_URL`), set `NODE_ENV=production`, configure `GEMINI_API_KEY`, leave `ALLOW_DEMO_MODE` unset/false, configure `ADMIN_BOOTSTRAP_EMAIL` + strong `ADMIN_BOOTSTRAP_PASSWORD`, and rotate any previously exposed credentials/sessions.

---

### Phase 2 — Core Architecture & Canonical Workflows (Domain & Workflow Consolidation)
- **Status:** `Implemented` (**Completed**)
- **Dependencies:** Phase 1 Security & Production Foundations.
- **Implemented Consolidations (`ADR-010`, `ADR-011`, `ADR-012`):**
  1. **Canonical 1:1 Request-to-Production Lifecycle (`server/domain/productionLifecycle.ts`, `server/db.ts`, `server/routes.ts`):**
     - `creative_requests` and `production_jobs` pair 1:1 across request submission, `/studio/quotes/:quoteId/status` approval, demo seeders, and startup reconciliation.
     - Validated transition guards (`canTransitionJob`, `canTransitionRequest`, `canAcceptClientApproval`, `canAcceptRevision`) reject invalid jumps and post-delivery / post-cancellation edits (`409`), count revisions once (`revisionCount`), and execute idempotent library delivery (`finalizeJobDelivery`).
  2. **Campaigns → Projects Consolidation (`server/db.ts`, `server/routes.ts`, `src/services/api.ts`):**
     - Legacy `campaigns` write endpoints return `410`; `migrateCampaignToProject()` copies `sprintDays` → tasks, milestones, platforms, and budget into `ProjectRecord` (`migratedFromCampaignId`) and idempotently relinks `content_items`, `assets`, `creative_requests`, and `performance_metrics` without deleting legacy data.
     - Domain services (`CreativeRadarService`, `AnalyticsService`, `CommandCenterService`, `WorkflowEngine`, `CreativeBrainService`, `/overview`) skip already-migrated campaigns (`!c.projectId`).
  3. **Strict Artist vs Brand Separation (`'artist' | 'brand'`):**
     - Cross-identity route guards (`requireWorkspaceIdentity` / `requireOptionalWorkspaceIdentity` -> `403`), DB getters, AI Brain context/tools, Creative Radar, Analytics, Command Center, Workflow Engine, and frontend `WorkspaceContext` / `MemoryPanel` strictly isolate `releases` + `artist_dna` (Artist) from `brand_cores` + `brand_dna` + `products` + `business_documents` (Brand).
  4. **Bidirectional Brand & Memory Sync + Deterministic Migrations (`server/db/migrations.ts`):**
     - `brand_cores` ↔ `brand_dna` synchronize bidirectionally without recursion; `creative_memories` narrative/guardrails synchronize deterministically into `creative_memory_items` (`metadata.originKey`).
     - `runDomainMigrations()` runs deterministically and idempotently on `db.initialize()` / `db.reloadFromActiveStore()`, and `db.deleteWorkspace()` cascades across all dependent workspace collections.
  5. **Frontend Alignment (`src/types.ts`, `src/domain/*`, `WorkspaceContext.tsx`, `MemoryPanel.tsx`, `ProductionCenter.tsx`, `RequestsView.tsx`, `ClientReviewRoom.tsx`, `OpsConsole.tsx`):**
     - Updated canonical stages/transitions (`CANCELLED`, `TRIAGED`, `INTERNAL_REVIEW`, `APPROVED`), gated customer/admin review & delivery controls against terminal states, and scoped workspace data loads by `identityType`.
- **Verification Evidence:**
  - `tests/security.phase1.test.ts` (unmodified): **18/18 tests passed**.
  - `tests/phase2.consolidation.test.ts`: **7/7 tests passed**.
  - Combined `npm test`: **25/25 tests passed (12 suites, 0 failed)**.

---

### Phase 3 — Artist Release OS
- **Status:** `Implemented` (**Completed**) — **Phase 4 has NOT started.**
- **Dependencies:** Phase 2 Core Architecture & Canonical Workflows (`ADR-005`, `ADR-006`, `ADR-010`–`ADR-012`).
- **Implemented Capabilities:**
  1. **Canonical Artist Identity & Progressive Context (`server/db.ts`, `server/routes.ts`, `src/components/workspace/ArtistProfileView.tsx`):**
     - `artist_dna` serves as the single authoritative store for artist stage name, genre, subgenres, visual direction, visual references, preferred platforms, release preferences, and artistic goals; hydrated on signup/onboarding without creating a second profile table.
     - Bidirectional `PATCH`/`PUT /api/workspaces/:workspaceId/artist-dna` normalization keeps artist profile fields synchronized and rejects unsafe URLs via `validateAssetUrlField`.
     - `db.createTask` preserves `releaseId` so onboarding-seeded tasks link directly to the artist's initial release.
  2. **Validated Release Lifecycle, Rescheduling & Postponement/Cancellation (`server/domain/artistReleaseOS.ts`, `server/db.ts`, `server/routes.ts`):**
     - Supports `Single`, `EP`, `Album`, `Mixtape`, `Remix`, and `Deluxe` releases with strict ISO calendar-date validation (`validateReleaseDateInput`, `400` on invalid dates like `2027-02-30` and `400` on invalid statuses; past/catalog dates supported cleanly).
     - Complete REST CRUD (`GET`/`POST` `/releases`, `GET`/`PUT`/`PATCH`/`DELETE` `/releases/:releaseId`), rejecting server-derived field spoofing (`coverStatus`, `assetKitStatus`, `cancelledAt`, `rescheduledAt`, `previousReleaseDate` -> `403`).
     - `POST /api/workspaces/:workspaceId/releases/:releaseId/reschedule` (and `updateRelease`) shifts pending release phases, incomplete checklist items, pending release-linked `milestones`, and incomplete release-linked `tasks` by date delta while keeping completed/achieved milestones anchored cleanly to their completion dates.
     - Graceful postponement (`status: "postponed"`, `postponedReason`, resumable to `"planning"`) and cancellation (`status: "cancelled"`, `cancelledAt`, blocking reschedules and new release commissions with `409 Conflict`), while filtering cancelled releases out of Command Center active/upcoming readouts.
  3. **Cover-First Milestone Gating (`ADR-006`) Across All Commission Paths (`server/domain/artistReleaseOS.ts`, `server/routes.ts`, `server/db.ts`, `server/ai/creativeBrainService.ts`):**
     - `resolveCoverMilestoneState` + `canRequestReleaseAsset` enforce Cover Artwork as Milestone 1 before downstream rollout/motion/social/promo/press requests across `POST /creative-requests`, `POST` & `PUT` `/studio/requests`, `POST /studio/quotes/:quoteId/status` (`APPROVED`), and Creative Brain `request_studio` (`POST /ai/creative-brain/action` & `/ai/creative-brain`), returning `409 Conflict` until verified Cover Artwork approval/delivery, and rejecting duplicate active cover commissions (`409 DUPLICATE_ACTIVE_COVER_REQUEST`).
     - Keyword matching excludes downstream promo/reveal/social requests referencing `"cover art"` from impersonating Milestone 1 cover requests, and `ensureProductionJobs` propagates `releaseId` + `releaseAssetKey` onto Brain-created jobs.
  4. **Artist-Safe Review & Delivery Integration (`server/domain/artistReleaseOS.ts`, `server/routes.ts`, `server/db.ts`):**
     - `sanitizeJobForArtistClient` strips `internalNotes`, `assignedAdminId`, `internal`/`internal_review` draft versions, and `internal` comments across `/releases/:releaseId/plan`, `/production-jobs`, revision requests, approvals, and final delivery responses.
     - `addJobApproval` and `finalizeJobDelivery` reject approval/delivery when only `internal`/`internal_review` drafts exist (`409`) and never copy internal draft versions into customer Library `AssetRecord`s.
     - `finalizeJobDelivery` and admin `/deliver` propagate `releaseId` and `releaseAssetKey` onto delivered Library `AssetRecord`s and auto-update `release.coverStatus`, `release.coverUrl`, `release.coverAssetId`, and `release.assetKitStatus`.
     - Free vs Pro revision limits (`2` vs `5` cycles, returning `429` when exceeded) remain server-enforced.
  5. **Real Server-Driven Artist Workspace UI & Grounded AI Strategy (`src/components/workspace/*`, `server/db/migrations.ts`):**
     - `GET /api/workspaces/:workspaceId/releases/:releaseId/plan` powers `ReleasesView.tsx`, `ArtistHome.tsx`, and `AssetKitsView.tsx` (removing hardcoded counts/statuses, enforcing Cover-First locks and cancelled-release guards) with inline Edit Details, Cover Milestone proof preview, `clientVisibleNotes`, Approve / Request Revision workflow, Reschedule / Postpone / Resume / Cancel release controls, and unlocked/locked deliverable stages.
     - `GET /api/workspaces/:workspaceId/releases/:releaseId/ai-recommendations` returns release-grounded creative angles and facts (`groundedFactsUsed`), `LibraryView.tsx` supports filtering and labeling by release, `ReleaseBuilder.tsx` initializes releases cleanly in `"planning"` and links uploaded covers via `releaseId`, and `RequestCoverArtworkModal.tsx` commissions canonical cover briefs.
     - Migration `v3` (`server/db/migrations.ts`) deterministically and idempotently normalizes release types, `coverStatus`, `releaseId`, and `releaseAssetKey` across legacy records.
- **Verification Evidence:**
  - `tests/security.phase1.test.ts` (unmodified): **18/18 tests passed**.
  - `tests/phase2.consolidation.test.ts`: **7/7 tests passed**.
  - `tests/phase3.artistReleaseOS.test.ts`: **8/8 tests passed** (covering Artist DNA, lifecycle/reschedule/postpone/cancel, Cover-First gating, internal leakage/delivery blocking, adversarial spoofing/phrase/duplicate bypasses, cross-workspace/identity/RBAC matrix, CRUD/catalog dates, AI Brain date validation, migration v3 idempotency, and production persistence fail-fast).
  - Combined `npm test`: **33/33 tests passed (13 suites, 0 failed)**.
  - `npm run build` (`vite build && esbuild server.ts`), `compile_applet`, and `lint_applet` (`tsc --noEmit`): **passed (exit 0)**.

---

### Phase 4 — Brand Creative Department OS
- **Status:** `Implemented` (**Completed**) — **Phase 5 has NOT started.**
- **Dependencies:** Phase 2 Core Architecture & Canonical Workflows (`ADR-005`, `ADR-007`, `ADR-010`–`ADR-012`).
- **Implemented Capabilities:**
  1. **Canonical Brand DNA & Bi-Directional `brand_cores` ↔ `brand_dna` Synchronization (`server/domain/brandCreativeOS.ts`, `server/db.ts`, `server/routes.ts`, `src/components/brand/BrandProfileView.tsx`):**
     - `normalizeBrandDnaRecord`, `applyBrandDnaPatch`, and `extractBrandTokenSnapshot` unify business identity, 11-industry classification (`BRAND_INDUSTRIES` + fuzzy `normalizeBrandIndustry`), sub-industry, geographic market, business model, ICP/audience, positioning, brand voice traits, preferred terms, things to avoid, logo URL/variants, hex color tokens, typography pairing, objectives, and promotional priorities with immutable-field protection (`403`) and safe URL validation (`400`).
     - Bidirectional `syncBrandCoreToDNA` ↔ `syncBrandDNAToCore` preserves one canonical source of truth without recursion; auto-seeded DiceBear placeholder avatars and signup boilerplate strings are excluded from readiness checks so Brand DNA Readiness (`score`, `missingItems`) stays truthful (`BrandProfileView.tsx` shows live readiness and guarded hex inputs).
  2. **Continuous Creative Planning, Business Moments & Products Integration (`server/domain/brandCreativeOS.ts`, `server/routes.ts`, `src/components/brand/BrandMarketingView.tsx`, `src/components/brand/BrandHome.tsx`, `src/components/brand/BrandKitsView.tsx`, `src/components/brand/ProductServiceSystem.tsx`):**
     - `buildBrandCreativePlan` generates industry-fit opportunities, active product/offer spotlights, upcoming Business Moment packages (`MomentCategory`: `anniversary`, `product_launch`, `menu_collection`, `seasonal`, `holiday`, `promotion`, `event`, `customer_appreciation`, `recurring`, `business_milestone`), and industry-prioritized turnkey `BrandKitPlanItem` rows mapped strictly to `CANONICAL_BRAND_KITS` (`brand-foundation-kit`, `business-essentials-kit`, `social-media-kit`, `marketing-kit`, `presentation-kit`, `digital-brand-kit`).
     - Opportunities distinguish `suggested_opportunity`, `planned`, `deferred`, `dismissed`, `requested`, `in_production`, `awaiting_review`, `revision_requested`, `approved`, and `delivered` cleanly via `POST /api/workspaces/:workspaceId/brand-os/opportunities/:opportunityKey/decision` (`plan`, `defer`, `dismiss`, `restore`, `pursue`).
     - Business Moments store on canonical `milestones` (`releaseId` unset) via `/api/workspaces/:workspaceId/brand-os/moments*` with ISO calendar-date validation (`validateBrandMomentDate` -> `400`), monotonic state transitions (`isValidBrandMomentTransition`), cancelled-moment commission blocking (`409 CANCELLED_MOMENT_COMMISSION_BLOCKED` across Brand OS pursue, `/creative-requests`, and `/studio/requests`), and clean link removal on `deleteProduct`.
     - Zero customer-facing DIY Canvas/editor UI and zero fake downloadable kits.
  3. **Canonical Brand Production Lifecycle, Grounded AI, Radar & Command Center (`server/db.ts`, `server/routes.ts`, `server/radar/creativeRadarService.ts`, `server/command/commandCenterService.ts`, `server/ai/creativeBrainService.ts`, `server/db/migrations.ts`):**
     - Brand commission routes enrich request briefs via `buildGroundedBrandRequestBrief`, attach Brand DNA snapshots/metadata (`momentId`, `productId`, `brandOpportunityKey`, `kitId`), sanitize client jobs via `sanitizeJobForClient` (stripping `internalNotes`, `assignedAdminId`, `internal`/`internal_review` drafts, and `internal` comments), enforce viewer/client/cross-tenant/cross-identity RBAC (`403` including `/brand-os/ai-recommendations`), and propagate Brand metadata onto delivered Library `AssetRecord`s and `product.assetIds`.
     - `CreativeRadarService` emits `brand_dna_incomplete` and `brand_moment_uncovered` signals; `CommandCenterService` surfaces `brandPlanSummary` and Brand OS `nextActions`; `CreativeBrainService` (`compileWorkspaceContext`, `generateAlgorithmicBrainResponse`, and `gemini-2.5-flash` grounded prompts — with zero remaining `gemini-4-hydrogen` references in `server/` or `src/`) grounds brand guidance with zero silent request/job creation.
     - Migration `v4` (`runDomainMigrations` in `server/db/migrations.ts`) deterministically and idempotently normalizes `brand_dna`, Business Moments, job `momentId`/`productId`/`brandOpportunityKey`/`metadata.kitId`, and linked asset metadata (including `deliveryFromJobId` matches).
- **Verification Evidence:**
  - `npm test` (full Phases 1–4 regression suite): **49/49 tests passed across 14 suites (0 failed)**:
    - `tests/security.phase1.test.ts`: **18/18 passed** (6 suites).
    - `tests/phase2.consolidation.test.ts`: **7/7 passed**.
    - `tests/phase3.artistReleaseOS.test.ts`: **8/8 passed** (preserving Phases 1–3 contracts).
    - `tests/phase4.brandCreativeOS.test.ts`: **16/16 passed** (covering 11-industry taxonomy, Moment date/transition validation, Brand/Artist isolation, Moments CRUD + sync, Brand Token extraction & brief enrichment, Opportunity state machine, Cancelled-moment commission guard `409`, Client job sanitization, Grounded AI & deterministic fallback, Taxonomy API, Bidirectional BrandCore↔DNA sync & immutable field guard, RBAC viewer & cross-tenant isolation, Studio request cancelled-moment/identity guard, End-to-end delivery metadata propagation & product unlinking, Radar/Command Center/Creative Brain grounding, and Migration `v4` idempotency).
  - `compile_applet` (`npm run build`) and `lint_applet` (`tsc --noEmit`): **passed (0 errors)**.
  - Live Playwright Chromium E2E validation on `http://127.0.0.1:3000`: verified Brand UI signup, `BrandHome` initial truthful readiness & Artist-nav exclusion, `BrandProfileView` 8/8 Brand DNA save, `BrandMarketingView` opportunity planning, advisory-only AI Strategy Brief (zero silent requests), Business Moment creation, Brand Kits priority & honest status display, Opportunity commission to Studio Requests, hard-reload state persistence, zero HTTP `>=400` API responses, zero page/console errors, and `0px` horizontal overflow on mobile (`390x844`) across BrandHome, BrandProfile, and MyMarketing.

---

### Pre-Phase 5 Milestone — Public Website Clarity & Conversion Finalization
- **Status:** `Implemented` (**Accepted**) — **Phase 5 remains `Planned` (not started).**
- **Dependencies:** Completed Phases 0–4 foundation preserved without modifying backend domain/security boundaries.
- **Implemented Refinements & Fixes:**
  1. **Critical Runtime & Navigation Fixes (`Header.tsx`, `BriefModal.tsx`, `src/utils/navigation.ts`, `DocumentationPage.tsx`):**
     - Eliminated infinite recursion crash in `Header.tsx` (`openAuthModal` calling itself on click of Sign in / Join) and fixed React Rules-of-Hooks crash in `BriefModal.tsx` (`useEffect` placed before `if (!isOpen) return null;`).
     - Added missing `case "vision": return "/vision";` in `getPathFromTab` (`src/utils/navigation.ts`) and added `#brand-os` / `#creative-brain` section targets matching sidebar anchor navigation in `DocumentationPage.tsx`.
  2. **Header, Navigation & Honest Utility Cluster (`Header.tsx`, `NotificationCenterModal.tsx`):**
     - Changed desktop `<nav>` from `hidden 2xl:flex` to normal flow `hidden lg:flex` (`1024px+`) so desktop visitors see `Home`, `Artists`, `Businesses`, `How it works`, `Resources`, `Journal`, and `Contact` on `1024px`, `1280px`, and `1440px` without wrapping, clipping, or overlapping; tightened `< sm` mobile spacing so `375px` renders with `0px` overflow.
     - Added restrained ghost icon triggers in the top-right utility cluster: auth-aware **Notification Bell** (`NotificationCenterModal` displays an honest guest sign-in prompt when unauthenticated with zero fabricated counts/alerts, and real workspace alerts when signed in) and persisted **Dark / Light Theme Toggle** (`Sun`/`Moon`, synced to `localStorage["keedohub_theme_mode"]`, OS preference listener when unset); moved Accent Palette into signed-in Account menu.
  3. **Light & Dark Mode Contrast + UTF-8 Hygiene (`index.html`, `src/index.css`, `ThemeContext.tsx`, `ThemeSelectorModal.tsx`, `ContactPage.tsx`, `FAQPage.tsx`, `JournalPage.tsx`, `AuthGate.tsx`):**
     - Replaced dark-only body classes in `index.html` with theme CSS tokens (`var(--bento-bg)` / `var(--bento-text)`), fixed `@custom-variant dark`, strengthened `html.light` contrast (preserving white text on `.bg-theme-accent` / semantic colored buttons and inside `.dark-surface-preserve` laptop showcase frames), fixed `var(--accent-btn-text)` -> `var(--accent-text)` in `ThemeSelectorModal.tsx`, migrated `JournalPage` & `AuthGate` to CSS tokens, and removed UTF-8 mojibake across `ContactPage` and `FAQPage`.
  4. **Homepage Clarity & Footer Container Alignment (`HeroStudioOS.tsx`, `Footer.tsx`):**
     - Removed redundant nested `max-w-7xl px-*` container inside `HeroStudioOS` so Header, Hero/Main sections, and Footer share identical horizontal margins (`16px` mobile, `24px` tablet, `32px` 1024/1280, `max-w-7xl` centered on 1440px).
     - Refined `HeroStudioOS` copy around `"The Creative Infrastructure for Artists and Businesses"`, fixed `"Create an artist workspace"` grammar, and added direct `"Explore resources"` navigation to `/resources`.
     - Rebalanced `Footer.tsx` grid (`grid-cols-1 lg:grid-cols-12`: 4-col Brand summary + 8-col `grid-cols-2 sm:grid-cols-4` evenly across Product, Company, Resources, and Legal), fixed `hidden xs:inline` on WhatsApp CTA text, and preserved all existing footer content and destinations.
- **Verification Evidence:**
  - `npm test`: **53/53 passed across 15 suites** (including expanded `tests/publicNavigation.test.ts` 4/4).
  - `compile_applet` (`npm run build`) and `lint_applet` (`tsc --noEmit`): verified cleanly after final edits.
  - Live Playwright Chromium verification across `375x812`, `390x844`, `768x1024`, `1024x768`, `1280x800`, and `1440x900` in both Light & Dark mode: verified `0px` horizontal overflow across homepage, mobile drawer, and all 17 public/AuthGate routes; symmetric container bounds; working `AuthModal`, `NotificationCenterModal`, `BriefModal`, role toggle, `/resources` & footer routing, theme reload persistence, and zero page/console errors.

---

### Pre-Phase 5 Milestone — Experience Architecture, User Workspace Refinement & Public Website Enhancement
- **Status:** `Implemented` (**Completed**) — **Phase 5 remains `Planned` (Paused).**
- **Dependencies:** Completed Phases 0–4 security, consolidation, Artist Release OS, and Brand Creative Department foundations preserved without starting Phase 5.
- **Implemented Refinements:**
  1. **Unified Five-Destination Workspace Shell & Strict Track Isolation (`src/utils/navigation.ts`, `src/components/workspace/WorkspaceShell.tsx`, `src/components/workspace/CreativeDepartmentView.tsx`, `src/components/workspace/MyWorkView.tsx`, `src/App.tsx`):**
     - Consolidated signed-in primary navigation into 5 cohesive destinations (`home`, `creative-department`, `my-work`, `documents`, `membership`, plus `Artist DNA` / `Brand DNA` account access) with single responsive mobile bottom bar and zero duplicate mobile bars.
     - Consolidated `/releases`, `/asset-kits`, `/brand-marketing`, `/brand-kits`, `/products`, and `/presentations` under `CreativeDepartmentView` tabs and `/projects`, `/requests`, and `/library` under `MyWorkView` tabs while preserving backward-compatible path resolution and strict `BrandGuardNotice` blocking of `/releases` and `/asset-kits` for Brand workspaces.
     - Resolved `1024px` (`lg`) signed-in header overflow in `Header.tsx` (`lg:hidden xl:block` on redundant workspace switcher badge/pill and compact `lg` nav padding).
  2. **Light & Dark Theme Parity Across Workspace Surfaces (`src/components/workspace/*`, `src/components/brand/*`):**
     - Harmonized `WorkspaceShell`, `CreativeDepartmentView`, `MyWorkView`, `DocumentsHub`, `BrandProfileView`, `BrandPresentationsView`, `BrandCreativeView`, `SmartSearch`, `RequestCoverArtworkModal`, `BrandIdentity`, and `StudioAdmin` to semantic `.bento-card`, `.bg-theme-accent`, and `var(--bento-*)` tokens.
  3. **Document Library Cleanse & Track Filtering (`src/domain/documentTemplates.ts`, `src/components/workspace/DocumentsHub.tsx`):**
     - Added explicit `tracks: ("artist" | "brand")[]` filtering so Artist workspaces receive Artist starter packs (`epk`, `schedule`, `press_kit`, shared agreements/guidelines) without corporate `Official Invoice` clutter, while Brand workspaces receive corporate templates (`quotation`, `invoice`, `company_profile`, `brand_guidelines`, etc.).
     - Stripped fabricated currency, traction, and testimonial strings (`$4,500`, `$3,800.00`, `250K+ Monthly Impressions`, `25+ fast-growth ventures`, `1M+ Global Streams`) and replaced hardcoded Unsplash/Picsum/name placeholders with monogram fallbacks and honest placeholders.
  4. **Public Website Studio Specimen Gallery & Honest Content (`src/assets/images/*.jpg`, `src/components/HeroStudioOS.tsx`, `src/components/pages/JournalPage.tsx`, `src/components/pages/TrendingPage.tsx`, `src/components/pages/ForumPage.tsx`, `src/components/Footer.tsx`, `src/components/pages/DocumentationPage.tsx`):**
     - Added static studio format specimen visuals (`cover_art_direction`, `release_campaign_system`, `brand_identity_system`, `executive_dossier_system`) clearly labeled as illustrative studio output benchmarks in `HeroStudioOS.tsx`.
     - Replaced fabricated MoM metrics, reply counts, Unsplash avatars, `"Dare Balogun"`, and pulsing dots across `JournalPage`, `TrendingPage`, `ForumPage`, `Footer`, and `DocumentationPage`.
- **Verification Evidence:**
  - `npm test`: **56/56 passed across 15 suites** (including `tests/publicNavigation.test.ts` 7/7 verifying 5-destination workspace navigation, track template isolation, and banned placeholder/claim scan across `src/`).
  - `compile_applet` (`npm run build`) and `lint_applet` (`tsc --noEmit`): **passed (0 errors)**.
  - Live Playwright Chromium sweep (`244/244` checks, `0` failures, `0` console/page/HTTP `>=500` errors) across `375x812`, `390x844`, `768x1024`, `1024x768`, `1280x800`, and `1440x900` in Light & Dark modes covering public pages, Artist & Brand 5-destination workspaces, Document template isolation, and `BrandGuardNotice` on `/releases` & `/asset-kits`.
  - `data/keedohub_db.json` restored to clean empty state (`0` users, `0` sessions, `0` workspaces).

---

### Pre-Phase 5 Milestone — Final Grid Consistency & Skeleton Loading Pass
- **Status:** `Implemented` (**Completed**) — **Phase 5 remains `Planned` (Paused).**
- **Dependencies:** Completed Phases 0–4 foundation and Experience Architecture refinement preserved without starting Phase 5.
- **Implemented Refinements:**
  1. **Responsive Card Grids Across Homepage, Portfolio & Public Pages (`HeroStudioOS.tsx`, `TrendingPage.tsx`, `AboutPage.tsx`, `DocumentationPage.tsx`, `VisionPage.tsx`):**
     - Replaced mobile-stacking `grid-cols-1 sm:grid-cols-2 lg:grid-cols-4` grids with intentional 2-column mobile grids (`grid-cols-2 sm:grid-cols-2 lg:grid-cols-4` with proportional mobile padding, `aspect-[4/3]` cards, and bounded `line-clamp-*` typography) across `#studio-specimens` (Portfolio), `#creative-resources` (Role-aware Resources & Services), `#how-it-works` (4-step process), `#artists`/`#businesses` feature lists, and an explicit 2-column `#membership` Offerings comparison grid (`Free Workspace` vs `Pro Creative Infrastructure`).
     - Harmonized public card sections in `TrendingPage.tsx`, `AboutPage.tsx`, `DocumentationPage.tsx` (7-pillar matrix), and `VisionPage.tsx` to clean 2-column mobile grids.
  2. **Workspace Responsive Card Grids (`MembershipView.tsx`, `ProjectsView.tsx`, `LibraryView.tsx`, `ReleasesView.tsx`, `BrandHome.tsx`):**
     - Aligned project cards, project/library asset cards, release plan deliverables, brand kits readiness buttons, and membership plan tiers to consistent 2-column mobile grids (`grid-cols-2` on `<640px`, scaling cleanly to 2–5 columns on tablet/desktop) with proportional spacing.
  3. **Reusable Skeleton Components, Error States & Reduced-Motion Support (`src/components/skeletons/ModuleSkeletons.tsx`, `src/index.css`, `RequestsView.tsx`, `ProjectsView.tsx`, `LibraryView.tsx`, `ReleasesView.tsx`, `HeroStudioOS.tsx`):**
     - Added geometry-matched grid skeletons (`PortfolioGridSkeleton`, `ResourceCardGridSkeleton`, `ProjectGridSkeleton`, `AssetGridSkeleton`, `RequestListSkeleton`, `DeliverablesGridSkeleton`, `MembershipGridSkeleton`) preserving column counts and Light/Dark CSS tokens (`--bento-card`, `--bento-elevated`).
     - Added explicit `@media (prefers-reduced-motion: reduce)` rules in `src/index.css` (`animation: none !important; animation-name: none !important`) and `motion-reduce:animate-none` classes across skeleton primitives.
     - Wired skeleton loading states and retryable error feedback into `RequestsView`, `ProjectsView`, `LibraryView`, `ReleasesView`, and `HeroStudioOS`.
- **Verification Evidence:**
  - `npm test`: **56/56 passed across 15 suites (0 failed)**.
  - `compile_applet` (`npm run build`) and `lint_applet` (`tsc --noEmit`): **passed (0 errors)**.
  - Live Playwright Chromium verification across `375x812`, `390x844`, `768x1024`, `1024x768`, `1280x800`, and `1440x900` in Light & Dark modes: verified 2-column mobile / 2-column tablet / 4-column desktop portfolio, resource, and process grids, loaded specimen imagery, `0px` horizontal overflow across homepage and workspace, and `animation: none` under `prefers-reduced-motion: reduce`.
  - `data/keedohub_db.json` restored to clean empty state (`0` users, `0` sessions, `0` workspaces).

---

### Phase 5 — Creative Intelligence & Art Direction
- **Status:** `Implemented` (**Completed**) — **Phase 6 has NOT started.**
- **Dependencies:** Verified Phases 1–4 baseline (`ADR-001`–`ADR-012`), Public Website & Experience Architecture milestones.
- **Implemented Capabilities:**
  1. **Contextual Creative Memory Retrieval (`server/ai/memoryRetrievalService.ts`, `server/db.ts`):**
     - Workspace-isolated and Artist-vs-Brand separated retrieval combining structured `creative_memory_items` with canonical Brand Core / Brand DNA / Artist DNA rules and production approval/revision outcomes (`recordProductionOutcome`, automatic capture in `addJobApproval` and `addJobRevision` without duplicating entries).
     - Explicitly separates `confirmed` provenance (explicit rules, pinned items, approved directions) vs `inferred` provenance (extracted feedback/patterns), detects opposing style/tone directives (`OPPOSING_DIRECTIVE_PAIRS`), skips untouched bootstrap defaults so empty workspaces report `emptyHistory: true` honestly without fabricating history, honors `memory_block_rules`, and redacts credentials/secret keys/emails to `[REDACTED]`.
  2. **Structured Visual Composition Families (`server/domain/creativeIntelligence.ts`, `src/types.ts`):**
     - Defines the 10-family `COMPOSITION_FAMILIES` catalog (`subject_centered_hero`, `typography_led_editorial`, `asymmetric_editorial`, `negative_space_minimal`, `modular_grid_system`, `layered_collage_texture`, `geometric_framing`, `product_spotlight_macro`, `narrative_photographic`, `high_impact_typographic`) with `aspectRatios`, `supportedFormats`, `unsuitableFormats`, and 5-part `visualGrammar`.
     - `inferTargetFormatAndAspect` and `selectCompositionDirections` honor target geometry (including square `1:1` DSP covers and `9:16` vertical safe zones) and explicitly place unsuitable/aspect-incompatible families in `rejectedOrUnsuitable`.
  3. **Grounded Anti-Repetition Intelligence (`server/domain/creativeIntelligence.ts`):**
     - `analyzeAntiRepetition` inspects deduplicated `ProductionJobRecord`s, `AssetRecord`s, requests, and active memory warnings with recency decay, flags repetitive composition families and recurring conceptual motifs, surfaces up to 3 `suggestedAlternatives`, and explicitly protects Brand/Artist locked palettes, typography pairings, logo rules, and confirmed visual rules inside `preservedIdentityConstants` so brand/artist continuity is never penalized as repetition.
  4. **Creative Quality Rubrics & Human Art Direction Authority (`server/domain/creativeIntelligence.ts`, `server/routes.ts`):**
     - `evaluateCreativeQualityRubric` strictly separates objective `technicalRequirements` (brief completeness, format/aspect resolution, identity baseline, Cover-First readiness, deliverable package & safe-media validity) from subjective `artDirectionJudgments` (composition suitability, identity avoid guardrails, memory conflicts, originality diversity).
     - Strictly advisory (`advisoryOnly: true`, `autoDecisionPerformed: false`): never auto-approves or auto-rejects jobs/deliverables. Studio Admins save job art direction (`PUT /api/admin/production/jobs/:jobId/art-direction`) and record audited human decisions (`POST /api/admin/production/jobs/:jobId/rubric-override` logging `PRODUCTION_ART_DIRECTION_UPDATED` / `PRODUCTION_RUBRIC_OVERRIDE`).
     - Client endpoints strip `intelligenceSnapshot`, `internalNotes`, `assignedAdminId`, and `creativeDirection.selectedBy` (`sanitizeJobForArtistClient`, `sanitizeJobForClient`).
  5. **Centralized AI Model Config & Lifecycle/UI Integration (`server/ai/geminiClient.ts`, `server/ai/creativeIntelligenceService.ts`, `server/ai/creativeBrainService.ts`, `server/radar/creativeRadarService.ts`, `server/db/migrations.ts`, `SystemHealthTab.tsx`, `ProductionCenter.tsx`, `RequestsView.tsx`):**
     - All `@google/genai` client creation and model resolution consolidate in `server/ai/geminiClient.ts` (`GEMINI_TEXT_MODEL` env var, defaulting to `gemini-2.5-flash`; zero hardcoded `gemini-2.5-flash` strings outside `geminiClient.ts`), with `buildSafeGenerationConfig` stripping unsupported sampling flags for Gemini 4 models and `SystemHealthTab` rendering `activeTextModel` dynamically.
     - Creative Brain (`compileWorkspaceContext`, `generateAlgorithmicBrainResponse`, prompt guidance) and Creative Radar inject retrieved creative memory, composition direction, and anti-repetition checks without inventing claims or silently creating requests.
     - `ProductionCenter.tsx` includes the internal **Art Direction & Quality Intelligence** workspace (composition catalog & grammar inspector, anti-repetition + preserved constants, confirmed/inferred memory citations, technical vs subjective rubric cards, and human override controls). `RequestsView.tsx` includes client-safe optional **"Preview Direction"** (`POST /api/workspaces/:workspaceId/intelligence/brief-direction`).
     - Migration `v5` (`runDomainMigrations` in `server/db/migrations.ts`) deterministically and idempotently backfills `compositionFamilyId`/`compositionFamilyName`/`aspectRatio` onto delivered `AssetRecord`s and normalizes `creative_memory_items` status/tags.
- **Verification Evidence:**
  - `npm test` (Phases 1–5 + Public Navigation full suite): **61/61 tests passed across 16 suites (0 failed)**:
    - `tests/security.phase1.test.ts`: **18/18 passed** (6 suites).
    - `tests/phase2.consolidation.test.ts`: **7/7 passed**.
    - `tests/phase3.artistReleaseOS.test.ts`: **8/8 passed** (Cover-First gating & release OS non-regression verified).
    - `tests/phase4.brandCreativeOS.test.ts`: **16/16 passed** (Brand OS, Moments, Kits, Sync & Migration v4+ compatibility verified).
    - `tests/publicNavigation.test.ts`: **7/7 passed**.
    - `tests/phase5.creativeIntelligence.test.ts`: **5/5 passed** (Memory retrieval isolation/provenance/conflicts/empty-history/redaction; 10-family selection & aspect/format rejection; anti-repetition continuity preservation & pattern detection; advisory rubric & admin-only audited human override; centralized `GEMINI_TEXT_MODEL` & Gemini 4 config sanitization, client snapshot redaction, delivery tag indexing, post-delivery memory capture, Cover-First non-regression, Brain no-silent-write check, and Migration `v5` idempotency).
  - `compile_applet` (`npm run build`) and `lint_applet` (`tsc --noEmit`): **passed (0 errors)**.
  - Live HTTP health & SPA check against restarted dev server (`http://127.0.0.1:3000/api/health` and `/`): responded `200`; `data/keedohub_db.json` verified untouched at `0` users, `0` sessions, `0` workspaces. (Note: headless browser binary is not installed in this container sandbox; interactive React/UI rendering is verified by `tsc --noEmit`, Vite bundle compilation, and API contract tests.)

---

### Phase 6 — Studio Production Operations
- **Status:** `Implemented` (**Completed & Accepted**) — **Phase 7 has NOT started.**
- **Dependencies:** Verified Phases 1–5 baseline (`ADR-001`–`ADR-013`).
- **Implemented Capabilities:**
  1. **Monotonic Lifecycle Reliability & Concurrency Protection (`server/domain/productionLifecycle.ts`, `server/db.ts`, `server/routes.ts`):**
     - Canonical statuses include `AWAITING_CLARIFICATION` and `BLOCKED` with clean recovery transitions (`canTransitionProductionJob`).
     - Terminal status guards strictly prevent transitions or mutations out of `DELIVERED` and `CANCELLED` (`409`).
     - Optimistic concurrency control via integer `version` property on `ProductionJobRecord` and `CreativeRequestRecord`, returning `409 VERSION_CONFLICT` when `expectedVersion` mismatches current database state.
     - Pair-linked `creative_requests` and `production_jobs` stay synchronized 1:1 across transitions, revision requests, approvals, and deliveries.
  2. **Brief Readiness & Client Clarification Loop (`server/domain/productionLifecycle.ts`, `server/db.ts`, `server/routes.ts`, `RequestsView.tsx`, `ProductionCenter.tsx`):**
     - Brief completeness score computed deterministically from objective criteria (`deliverableScope`, `visualDirection`, `targetAudience`, `technicalRequirements`, `deadlineBudget`).
     - Creative requests and production jobs preserve immutable `originalBriefDetails` baseline on submission.
     - Studio producers can request client clarification (`POST /api/admin/production/jobs/:id/request-clarification`), placing jobs into `AWAITING_CLARIFICATION`.
     - Clients respond via `POST /api/workspaces/:workspaceId/production-jobs/:id/clarify` or `POST /api/workspaces/:workspaceId/creative-requests/:id/clarify`, appending structured clarification audit trails and returning jobs to active triage/production without mutating `originalBriefDetails`.
  3. **Producer & Studio Assignment with Real Database Workload Metrics (`server/db.ts`, `server/routes.ts`, `ProductionCenter.tsx`):**
     - Replaced legacy hardcoded fallbacks ("Dare Balogun", "2026-11-01") with verified staff and studio queues.
     - `getProductionQueuesAndWorkload` (`GET /api/admin/production/queues` & `/workload`) calculates real-time distribution across active studios (`artwork`, `motion`, `brand_asset`, `content`, `epk`, `document`), active job counts per producer, blocked queue items, pending clarification items, and overdue jobs directly from database records.
     - `POST /api/admin/production/jobs/:id/assign` logs assignment history (`assignedAt`, `assignedBy`, `assignedByName`, `previousProducer`) and updates job/request collaborator rosters.
  4. **Dedicated Internal Studio QC Gate (`server/db.ts`, `server/routes.ts`, `ProductionCenter.tsx`):**
     - Implemented a mandatory pre-review studio QC gate (`POST /api/admin/production/jobs/:id/internal-qc`), cleanly separated from Phase 5 advisory rubrics.
     - Internal QC checks evaluate technical items (MIME type, aspect ratio, safe color space, resolution) and art direction alignment.
     - Passing QC optionally auto-advances proofs to `CLIENT_REVIEW`; failing QC keeps proofs internal with actionable revision notes.
     - All internal QC records and internal administrative notes are stripped (`sanitizeJobForClient`) before delivery to client payloads.
  5. **Stale Approval Invalidation & Revision Caps (`server/db.ts`, `server/routes.ts`, `ClientReviewRoom.tsx`):**
     - Uploading a new proof version (`POST /api/admin/production/jobs/:id/deliverables/:id/versions`) or requesting a revision automatically marks prior unfinalized approvals as `superseded: true` (`supersededAt: ISO`).
     - Stale approvals cannot finalize deliveries (`409`).
     - Server-authoritative revision allowances enforce Free workspace limit (2 revisions) and Pro workspace limit (5 revisions), returning `429` on exceed.
  6. **Deliverable Media Safety, Client Access & Delivery Recovery (`server/security/guards.ts`, `server/db.ts`, `server/routes.ts`):**
     - Deliverable proofs enforce strict MIME type allowlists (`SAFE_DELIVERABLE_MIME_TYPES`), reject unsafe vectors/SVGs and executable scripts (`400`), and bound file sizes to 500MB (`MAX_DELIVERABLE_SIZE_BYTES`).
     - `GET /api/workspaces/:workspaceId/deliverables/:deliverableId/versions/:versionNumber/access` verifies authenticated tenant access before allowing deliverable download.
     - Final delivery (`finalizeJobDelivery`) features failure recording (`simulateFailureReason`), idempotent retry without asset duplication, and automatic propagation to Project & Library.
  7. **Deduplicated Preference-Aware Operational Notifications (`server/db.ts`, `server/routes.ts`, `NotificationCenterModal.tsx`, `ProfileView.tsx`):**
     - Workspace settings store `notificationPreferences` (`statusChanges`, `revisionAlerts`, `deliverableProofs`, `clarificationRequests`, `digestFrequency`).
     - Emitted operational notifications check recipient workspace preferences, prevent duplicate alerts within cooldown windows, and sanitize all internal administrative notes.
  8. **Migration v6 (`server/db/migrations.ts`):**
     - `reconcile_phase6_studio_ops` normalizes legacy jobs and requests: seeds `version: 1`, copies `originalBriefDetails`, clears fake "Dare Balogun" and "2026-11-01" fallbacks, maps legacy studio names ("design" -> "artwork"), and initializes `deliveryState` and empty arrays (`clarifications`, `collaborators`, `assignmentHistory`, `qcReviews`).
- **Verification Evidence:**
  - `npm test` (Full Phases 1–6 suite): **69/69 tests passed across 17 suites (0 failed)**.
  - `compile_applet` (`npm run build`) and `lint_applet` (`tsc --noEmit`): **passed (0 errors)**.

---

### Phase 7 — Membership & Customer Experience
- **Status:** `Implemented` (**Completed**) — **Phase 8 has NOT started.**
- **Dependencies:** Verified Phases 1–6 baseline (`ADR-001`–`ADR-014`).
- **Implemented Capabilities:**
  1. **Canonical Membership Catalog & Subscription Domain (`server/domain/membershipBilling.ts`, `server/db.ts`, `server/db/persistence.ts`):**
     - Defines canonical Artist (`artist_free`, `artist_pro`) and Brand (`brand_free`, `brand_pro`) infrastructure plans alongside unpurchasable `coming_soon` tiers (`team`, `agency`, `label`, `enterprise`) with monthly/annual USD & NGN pricing, storage caps (`2048 MB` Free / `51200 MB` Pro), 30-day brief allowances (`3` Free / `100` Pro), and revision limits (`2` Free / `5` Pro).
     - Adds persistent `subscriptions`, `payment_transactions`, `billing_webhook_events`, `billing_audit_logs`, and `email_verifications` collections with automatic runtime evaluation (`evaluateSubscriptionEntitlementState`) covering expiry, 5-day grace window, scheduled period-end cancellation, suspension, refund revocation, and audited `manualOverride` with non-destructive downgrade to Free.
  2. **Payment Provider Gateway Reliability & Signature-Verified Webhooks (`server/billing/paymentProviders.ts`, `server/billing/billingRoutes.ts`, `server/app.ts`):**
     - Supports server-authoritative Paystack and Flutterwave checkout initiation (`POST /api/workspaces/:workspaceId/billing/checkout`), explicit `503 PROVIDER_NOT_CONFIGURED` errors when runtime gateway credentials (`PAYSTACK_SECRET_KEY`, `FLW_SECRET_KEY`) are absent, verified redirect callback URL generation (`APP_BASE_URL` / request host), and strict server transaction verification (`POST /api/workspaces/:workspaceId/billing/verify`) checking status, currency, amount >= expected, and workspace metadata binding.
     - Preserves raw JSON request bytes in `server/app.ts` (`req.rawBody`) for timing-safe HMAC SHA-512 Paystack (`x-paystack-signature`) and Flutterwave (`verif-hash`) webhook validation, replay deduplication (`billing_webhook_events`), renewal grace transitions (`charge.failed`), and immediate refund revocation (`refund.processed` / `charge.refunded`).
  3. **Canonical Quota Enforcement, Account Verification & Onboarding Resilience (`server/routes.ts`, `server/db.ts`, `OnboardingModal.tsx`, `ProfileView.tsx`):**
     - Enforces workspace storage byte limits (`403 STORAGE_QUOTA_EXCEEDED`), 30-day rolling brief request quotas (`429 PRODUCTION_REQUEST_QUOTA_EXCEEDED`), and canonical Pro/Free revision limits (`429`).
     - Adds idempotent workspace onboarding (`idempotencyKey`), Brand `mainOffer` onboarding persistence, `localStorage` draft auto-save/restore, self-service profile name updates (`PATCH /api/auth/me` rejecting `systemRole`/`emailVerified` spoofing), and timing-safe account email verification (`POST /api/auth/verification/request` & `/confirm`).
  4. **Customer Membership UX, Admin Billing Governance & Migration v7 (`MembershipView.tsx`, `BillingAdminTab.tsx`, `AdminDashboard.tsx`, `WorkspaceManagementTab.tsx`, `server/db/migrations.ts`):**
     - `MembershipView.tsx` surfaces real subscription state, storage & request usage meters, Membership vs Studio production separation clarity, honest provider availability notices, checkout/callback verification recovery, and data-preserving downgrade/cancel flows.
     - `BillingAdminTab.tsx` (in `AdminDashboard.tsx` `"billing"`) and `WorkspaceManagementTab.tsx` empower `super_admin`/`admin` (and read-only `support`) to monitor provider health, reconcile transactions against live gateways, edit catalog pricing/quotas, inspect audit trails, and grant/clear audited Pro overrides with mandatory rationale.
     - Migration `v7` idempotently initializes new collections, normalizes plan catalog pricing without clobbering custom admin quotas, and backfills canonical `SubscriptionRecord`s for legacy Pro workspaces.
- **Verification Evidence:**
  - `npm test` (Full Phases 1–7 suite): **77/77 tests passed across 18 suites (0 failed)**:
    - `tests/phase7.membershipBilling.test.ts`: **8/8 passed** (Catalog separation & unconfigured gateway honesty; Paystack checkout, tamper rejection & idempotent verification; Flutterwave checkout & verification; raw-body HMAC/verif-hash webhook validation, replay protection, grace period & refund revocation; expiry fallback, quota caps & data-preserving downgrade/cancel; onboarding idempotency, Brand `mainOffer`, profile edit guard & email verification; admin billing RBAC, catalog updates, provider reconciliation & audited overrides; Migration `v7` backfill & idempotency).
  - `compile_applet` (`npm run build`) and `lint_applet` (`tsc --noEmit`): **passed (0 errors)**.
  - Live HTTP verification against restarted dev server (`http://127.0.0.1:3000/api/health`, `/api/membership/catalog`, `/`): responded `200`; `data/keedohub_db.json` restored cleanly to 0 users, 0 sessions, 0 workspaces. (Note: headless Chromium binary is not installed in this container sandbox.)

---

### Phase 8 — Notifications & Connected Workflows
- **Status:** `Implemented` (**Completed & Accepted**)
- **Dependencies:** Verified Phases 1–7 baseline.
- **Implemented Capabilities:**
  - Canonical event catalog and centralized dispatcher (`server/notifications/notificationService.ts`), preference enforcement with mandatory transactional/security overrides, workspace & Artist/Brand tenant segregation, outbox persistence (`notification_outbox`), and email provider abstraction (`server/notifications/emailDeliveryService.ts` supporting Resend, SendGrid, sandbox, and truthful unconfigured disabled states).
  - Admin notifications & outbox health endpoints (`GET /api/admin/notifications/health`, `POST /api/admin/notifications/retry`) and customer preference management.
- **Verification Evidence:**
  - `tests/phase8.notifications.test.ts`: verified email delivery abstraction, idempotency, Artist/Brand event segregation, billing/release event emissions, and admin health stats (**87/87 tests passed across 19 suites prior to Phase 9**).

---

### Phase 9 — Quality, Performance & Scale (Audit & Targeted Hardening)
- **Status:** `Implemented` (**Accepted with Explicit External-Environment Caveats — Followed by Phase 10 Launch Readiness**)
- **Dependencies:** Verified Phases 1–8 baseline; preserves Phase 1 security, Phase 2 domain consolidation, Phase 3 Artist Release OS, Phase 4 Brand Creative Department, and Phase 5–8 systems without UI redesign or new product modules.
- **Targeted Hardening & Optimizations Implemented:**
  1. **Persistence Durability & Postgres Scalability (`server/db/persistence.ts`, `server/db.ts`):**
     - Replaced direct `fs.writeFileSync` in `JsonStore` with crash-safe atomic write-to-temp-file + `fs.renameSync`.
     - Added `workspace_id` B-tree indexes (`idx_kh_<collection>_workspace_id`) in `PostgresStore.ensureSchema()`, converted `commitSnapshot()` from serial row-by-row `INSERT`s to parameterized `UNNEST` batch inserts, and added `healthCheck()` (`SELECT 1` for Postgres, R/W access check for JSON).
     - Added global `pruneExpiredSessions()` executed on DB initialization/reload and `getPersistenceHealth()`.
  2. **Audio Storage Hardening (`server/audio/audioStorage.ts`):**
     - Switched `storePrivateAudioBuffer()` to atomic temp-file + `fs.renameSync` writes, added startup warning when `NODE_ENV=production` lacks `KEEDOHUB_AUDIO_SIGNING_SECRET`/`SESSION_SECRET`, and exported `getAudioStorageReadiness()`.
  3. **Notification Outbox & Delivery Reliability (`server/notifications/notificationService.ts`, `server/notifications/emailDeliveryService.ts`, `server.ts`, `server/routes.ts`):**
     - Added bounded `AbortController` fetch timeouts (`EMAIL_FETCH_TIMEOUT_MS`, default 10s) to live Resend/SendGrid calls returning retryable errors on timeout.
     - Added per-record in-flight mutex (`inFlightOutboxIds`) preventing duplicate concurrent dispatches, `nextAttemptAt`-aware `processDueRetries()`, `dead_letter` status transitions upon exhausted/permanent failures, background interval worker (`startOutboxWorker`/`stopOutboxWorker` wired into `server.ts` graceful shutdown), and eliminated duplicate notification emission in `POST /api/workspaces/:workspaceId/creative-requests`.
  4. **API Observability, Readiness & Backward-Compatible Pagination (`server/app.ts`, `server/routes.ts`):**
     - Added `X-Request-Id` correlation middleware and structured JSON HTTP logging with strict query/header secret redaction (`sanitizeRequestPathForLogs`, `sanitizeLogContext` redacting `?token=`, `authorization`, `cookie`, `secret`, signatures).
     - Enriched `GET /api/health` and added deep `GET /api/ready` readiness check (persistence connectivity, audio storage writability/signing state, email outbox stats, AI & billing config status — zero secrets or disk paths exposed).
     - Added backward-compatible optional `limit`/`offset` pagination metadata across high-volume list endpoints (`/assets`, `/notifications`, `/activity-logs`, `/creative-requests`, `/production-jobs`, `/admin/users`, `/admin/workspaces`).
  5. **Frontend Bundle Code-Splitting, Request Coalescing & Modal Accessibility (`vite.config.ts`, `src/App.tsx`, `src/components/workspace/WorkspaceShell.tsx`, `CreativeDepartmentView.tsx`, `MyWorkView.tsx`, `WorkspaceContext.tsx`, modal components):**
     - Split PDF tooling into `vendor-pdf` and lazy-loaded secondary public/workspace views with `<Suspense>`, slashing `WorkspaceShell` JS from **737.42 kB -> 115.22 kB** (`-84.4%`, gzip `16.36 kB`) and `index` JS from **561.71 kB -> 344.79 kB** (`-38.6%`, gzip `59.82 kB`), eliminating all >500 kB Vite chunk warnings.
     - Added `inFlightFetchRef` coalescing in `WorkspaceContext.fetchWorkspaceData()` and `role="dialog"` / `aria-modal="true"` / `Escape`-to-close handlers on `RequestCoverArtworkModal`, `ClientReviewRoom`, `LibraryView`, `ProjectsView`, and `ReleasesView`.
  6. **Operational Runbook (`.env.example`, consolidated into [`PRODUCTION_DEPLOYMENT_RUNBOOK.md`](./PRODUCTION_DEPLOYMENT_RUNBOOK.md)):**
     - Documented single-instance scaling boundaries, backup/restore procedures, health/readiness probes, env var checklist, migration safety, and outbox DLQ triage (originally drafted in the Phase 9 runbook, later superseded and merged into Phase 10's `PRODUCTION_DEPLOYMENT_RUNBOOK.md`).
- **Verification Evidence:**
  - `npm test`: **100/100 tests passed across 19 suites (0 failures)**, including `tests/phase9.qualityScale.test.ts` (**13/13 subtests passed** in isolated `os.tmpdir()` storage).
  - Phase 9 isolated 1,000+ record synthetic benchmark: `save_1000_records=4.73ms`, paginated `/assets?limit=25&offset=50=71.9ms`, `/brand-os/plan=34.61ms`, `/search=7.5ms`.
  - `tsc --noEmit` (`npm run lint`) and `npm run build`: **passed (0 errors, 0 chunk-size warnings)**.
  - **External Sandbox Limits:** No PostgreSQL instance, live Stripe/Paystack/Flutterwave/Resend/SendGrid/Gemini credentials, deployed Cloud Run URL, or Playwright/Chromium browser binary are present in this container sandbox; those live external integrations remain unverified in runtime and require staging/production credentials per `docs/PRODUCTION_DEPLOYMENT_RUNBOOK.md`.

---

### Phase 10 — Production Deployment & Launch Readiness
- **Status:** `Implemented` (**Accepted with Explicit External-Environment Caveats — Conditional-Go for Staging Cutover; No-Go for Unattended Live Traffic Until Staging & External Infra Gates Pass**)
- **Dependencies:** Verified Phases 1–9 baseline (`ADR-001`–`ADR-015`). Preserves existing UI, routes, domain logic, and locked security guarantees without adding unrelated features.
- **Implemented Hardening & Operational Deliverables (`ADR-016`):**
  1. **Production Static & API Boundary Hardening (`server/app.ts`, `server.ts`):**
     - Exported `mountProductionStatic(app, distPath)` which blocks `GET /server.cjs`, `GET /server.cjs.map`, `*.map`, and hidden dotfiles with `404` before `express.static`, applies `Cache-Control: no-cache` on `index.html` and `Cache-Control: public, max-age=31536000, immutable` on `/assets/*`, and serves SPA fallback solely outside `/api/`.
     - Added JSON `404` catch-all on `/api` (`{ error: "API endpoint not found", requestId }`) instead of returning SPA HTML for missing API endpoints.
     - Configured `app.set("trust proxy", resolveTrustProxySetting())` (default `1`, configurable via `TRUST_PROXY`) so rate limiting and origin checks observe real client IPs behind a reverse proxy.
     - Validated server `PORT` (`1..65535`), guarded `SIGTERM`/`SIGINT` against duplicate signals, and added `server.closeIdleConnections?.()` during shutdown.
  2. **Strict Startup Config Validation & Fail-Closed Production Secrets (`server/config/productionConfig.ts`, `server/audio/audioStorage.ts`, `server/routes.ts`, `server/db.ts`, `.env.example`):**
     - Added `validateProductionConfig()` evaluating `DATABASE_URL`/`DB_ENGINE`, `KEEDOHUB_AUDIO_SIGNING_SECRET`/`SESSION_SECRET` (>= 32 chars non-placeholder), `APP_BASE_URL` (valid `https://` in production), `ADMIN_BOOTSTRAP_PASSWORD` (>= 12 chars non-placeholder), `TRUST_PROXY`, `ALLOW_DEMO_MODE`, plus non-fatal capability warnings (`GEMINI_API_KEY`, `RESEND_API_KEY`/`SENDGRID_API_KEY`, `PAYSTACK_SECRET_KEY`/`FLW_SECRET_KEY`). Logs actionable notices/warnings with zero secret exposure and aborts startup when `STRICT_PRODUCTION_VALIDATION=true` has errors.
     - Enriched `GET /api/ready` `checks.productionRequirements` with `appBaseUrlValid` and `strictValidationReady`.
     - Eliminated ephemeral fallback audio signing secrets in `NODE_ENV=production`: `getAudioSigningSecret()` throws `AudioSigningConfigurationError` unless a strong durable secret (>= 32 chars) is present, and `/audio/:assetId/access-token` + `/audio/stream/:assetId` return `503 AUDIO_SIGNING_NOT_CONFIGURED`.
     - Hardened `seedBootstrapAdmin()` to reject weak/default `ADMIN_BOOTSTRAP_PASSWORD` values in `NODE_ENV=production`.
  3. **Payment Webhook Rate Limiting (`server/billing/billingRoutes.ts`):**
     - Applied `webhookRateLimit` (`120 req/min` per client IP) to `POST /api/billing/webhooks/paystack` and `POST /api/billing/webhooks/flutterwave` prior to signature verification.
  4. **Authoritative Launch, Recovery & Architecture Docs (`docs/PRODUCTION_DEPLOYMENT_RUNBOOK.md`, `docs/ARCHITECTURE_DECISIONS.md`, `README.md`):**
     - Created `docs/PRODUCTION_DEPLOYMENT_RUNBOOK.md` documenting single-replica stateful constraints, the complete 28-variable environment inventory, PostgreSQL `v9` schema & `pg_dump`/`pg_restore` + audio volume backup/restore procedures, sandbox provider verification, `/api/health` vs `/api/ready` alerting, 15+ item staged launch & rollback checklists, and explicit known limitations. Added `ADR-016` and updated `README.md`.
- **Verification Evidence:**
  - `tests/phase10.launchReadiness.test.ts` (**7/7 subtests across 3 suites passed**) + full regression `npm test`: **115/115 tests passed across 19 suites (0 failures)**.
  - `compile_applet` (`npm run build`), `lint_applet` (`tsc --noEmit`), and `bun audit` (`0` vulnerabilities): **passed**.
  - Standalone `node dist/server.cjs` production verification (disposable port `3917`, `os.tmpdir()` isolated DB & audio dirs):
    - `STRICT_PRODUCTION_VALIDATION=true` without required prod env exited `1` with actionable `[Keedohub Config Error]` diagnostics and zero leaked secrets.
    - Standalone production boot served `GET /` (`200`, `Cache-Control: no-cache`, CSP headers), `GET /assets/*` (`200`, `immutable`), returned `404` for `/server.cjs` and `/server.cjs.map`, returned `404` JSON on `/api/unknown`, returned `200` on `/api/health` and `503 degraded` on `/api/ready`, and exited `0` cleanly on `SIGTERM`.
  - `data/keedohub_db.json` verified untouched (`sha256sum`: `236fed86d9a8d0e57bd9263d757afb1136866de6f795682e51d8a1369009604d`, `0` users, `0` sessions, `0` workspaces).
- **Unverified External Infrastructure (Requires Staging/Production Execution):**
  - Live managed PostgreSQL instance (`psql`/`pg_isready`/`pg_dump`), real Paystack/Flutterwave webhook delivery, real Resend/SendGrid email delivery, live Gemini API quota behavior, TLS ingress/custom domain termination, persistent container volume survival across restarts for private audio, and live headless Chromium browser verification against the staging domain.

---

### Phase 11 — Staging Cutover & Live Infrastructure Verification
- **Status:** `Accepted with Caveats for Codebase/Staging Preparedness; Blocked for Live Traffic Pending Operator-Supplied Infrastructure` — **Phase 12 has NOT started.**
- **Dependencies:** Verified Phases 1–10 baseline (`ADR-001`–`ADR-016`). Preserves all existing business logic, UI, responsive styling, navigation, and security boundaries.
- **Implemented Verification & Infrastructure Validation (`ADR-017`):**
  1. **PostgreSQL Isolated Integration & SQL Validation (`tests/phase11.stagingCutover.test.ts`):**
     - Verified table DDL generation for all 48 `kh_<collection>` tables + `kh_platform_settings` with `TEXT PRIMARY KEY`, `workspace_id TEXT`, and `payload JSONB NOT NULL`.
     - Verified `workspace_id` B-tree index generation across all collections.
     - Verified RLS functions (`kh_current_user_id()`, `kh_is_workspace_member()`), `ENABLE ROW LEVEL SECURITY`, and policy attachment.
     - Verified transactional `BEGIN`/`COMMIT` semantics, chunked `UNNEST($1::text[], $2::text[], $3::text[])` parameterized batch insertion, in-flight duplicate key deduplication, and transactional `ROLLBACK` on database error.
     - Verified `healthCheck()` reporting of latency and connectivity errors.
  2. **Persistent Audio Durability, Range Streaming & Recovery Rehearsal (`tests/phase11.stagingCutover.test.ts`):**
     - Verified magic byte validation for `.mp3`, `.wav`, `.flac`, `.m4a`, `.aac`, rejecting dangerous disguised markup (SVG, HTML, XML, scripts) and binary executables.
     - Verified atomic temporary file writes + renaming and path traversal rejection (`../`, absolute paths, null bytes).
     - Verified HMAC-SHA256 token minting, expiry rejection, and signature tamper rejection.
     - Verified RFC 7233 byte-range streaming (`HTTP 206 Partial Content`, `Content-Range: bytes 100-299/1000`, `Content-Length: 200`, `Accept-Ranges: bytes`).
     - Rehearsed simulated backup, wipe, and restore from archive, confirming complete asset survival and readability.
  3. **Reverse Proxy Topology, Trust Proxy & Rate Limit Isolation (`tests/phase11.stagingCutover.test.ts`):**
     - Verified `resolveTrustProxySetting()` across topologies (`1`, `2`, `true`, `false`, `loopback`).
     - Verified `X-Forwarded-For` per-client rate limit isolation under `TRUST_PROXY=1`.
     - Verified `mountProductionStatic()` blocking of `/server.cjs`, `/server.cjs.map`, `*.map`, and hidden files (`404`) with `no-cache` on `index.html` and structured JSON `404` on unmatched `/api/*` endpoints.
  4. **Provider Sandbox Classification Honesty (`tests/phase11.stagingCutover.test.ts`):**
     - Verified that unconfigured environments truthfully report `paystackConfigured=false`, `flutterwaveConfigured=false`, `emailConfigured=false`, `geminiConfigured=false`, and `databaseConfigured=false` (`strictProductionReady=false`) with zero simulated success claims.
     - Verified that fully configured staging environments pass `validateProductionConfig()` with `strictProductionReady=true` and 0 errors.
  5. **Headless Chrome CDP Browser Smoke Test (`tests/phase11.stagingCutover.test.ts`):**
     - Automated Chrome DevTools Protocol (CDP) session with `HeadlessChrome` (`Google Chrome for Testing 155.0.8059.12`) against the running application.
     - Verified React 19 DOM hydration, `<title>`, `<h1>`, `<header>`, and `<nav>` rendering with **0 uncaught exceptions**.
     - Verified layout rendering across mobile (`390x844`) and desktop (`1280x800`) with **0px horizontal overflow** (`scrollWidth <= innerWidth`).
- **Verification Evidence:**
  - `npm test`: **125/125 tests passed across 25 suites (0 failures)**.
  - `compile_applet` (`npm run build`) and `lint_applet` (`tsc --noEmit`): **passed (0 errors)**.
  - `bun audit`: **0 vulnerabilities across 322 packages**.
  - `data/keedohub_db.json`: untouched clean empty state (`sha256`: `236fed86d9a8d0e57bd9263d757afb1136866de6f795682e51d8a1369009604d`).
- **External Infrastructure Blockers (Operator Action Required Before Live Cutover):**
  1. **PostgreSQL Database:** Provision managed PostgreSQL server (e.g., Cloud SQL / Supabase / Neon / RDS) and supply `DATABASE_URL` + `DB_ENGINE=postgres`.
  2. **Persistent Audio Storage:** Attach a persistent POSIX volume (or NFS mount) to `KEEDOHUB_PRIVATE_AUDIO_DIR` so uploaded audio files survive container restarts and redeployments.
  3. **Gateway Sandbox Credentials:** Supply `PAYSTACK_SECRET_KEY=sk_test_...` and `FLW_SECRET_KEY=FLWSECK_TEST-...` + `FLW_SECRET_HASH` for payment verification.
  4. **Transactional Email Credentials:** Supply `RESEND_API_KEY` (or `SENDGRID_API_KEY`) and verified sender `EMAIL_FROM`.
  5. **Gemini API Credential:** Supply `GEMINI_API_KEY` for live Creative Brain responses.
  6. **Public Domain & Ingress:** Configure custom domain DNS with valid HTTPS TLS certificate and reverse proxy pointing to KeedoHub container with `APP_BASE_URL=https://<domain>` and `TRUST_PROXY=1`.

---

### Phase 12 — Admin HQ, Platform Control & Brand Room Growth Studio
- **Status:** `Implemented` (**Completed**)
- **Dependencies:** Phases 1–11 baseline (`ADR-001`–`ADR-017`).
- **Implemented Capabilities (`ADR-018`):**
  1. **Admin HQ Navigation Consolidation, Real Action Center & Audited Platform Controls (`AdminDashboard.tsx`, `AdminOverviewTab.tsx`, `SystemHealthTab.tsx`, `OutboxIntegrationsTab.tsx`, `server/routes.ts`, `server/db.ts`):**
     - Consolidated duplicate sidebar navigation entries into 5 coherent operational groups while preserving every `SUB_TAB_PATH` deep link.
     - Transformed `/api/admin/overview` and `AdminOverviewTab` into a real operational control center displaying pending work queues (unassigned requests, QC pending, client review, blocked/overdue jobs, failed payments, grace/past-due plans, outbox failures), actionable alerts, Brand Room/CMS summary, recent admin audit logs, and honest telemetry (`aiLatencyMs: null` when unconfigured, exact `dbEngine` labeling).
     - Added Outbox & Integrations management tab (`/api/admin/integrations/summary`, `POST /api/admin/notifications/retry`) and audit logs across config updates, retries, CMS edits, and Brand Room mutations.
  2. **Isolated Internal Brand Room Growth Studio (`server/domain/brandRoom.ts`, `BrandRoomTab.tsx`, `brandRoomRenderer.ts`):**
     - Implemented `brand_room_collections` and `brand_room_assets` (Migration `v10`), completely isolated from customer workspaces/assets and protected by server RBAC (`super_admin` & `admin` mutate; `support` read-only; customer `403`).
     - Added 16 marketing categories, guided brief composer + Gemini / deterministic Editorial Engine direction assist + multi-channel variants, 8 art-directed compositions, 6 KeedoHub color palettes, 10 social/print formats (`ig_feed` through `print_flyer`), client-side PNG/JPEG/SVG/PDF export engine, status approval workflow (`draft -> in_review -> approved -> archived`), and honest Manual Distribution Tracker rejecting unsafe URL schemes (`400`).
  3. **Public Blog & Banner CMS (`CmsAdminTab.tsx`, `/api/admin/cms/blog`, `/api/public/blog`, `JournalPage.tsx`):**
     - Enabled admins to create, edit, publish/unpublish, and delete `/blog` editorial posts synced directly to `JournalPage`, plus manage public announcement banners.
  4. **Simplified Auth Modal & Blog Terminology (`AuthModal.tsx`, `AuthGate.tsx`):**
     - Unified AuthModal scrolling across login form and sandbox demo preview cards, reduced signup to 4 essential fields (delegating workspace personalization to `OnboardingModal`), added show/hide password toggle + validation hints + login help guidance, and renamed `Journal` to `Blog` on `AuthGate.tsx`.

---

### Phase 14 & Phase 14.1 — Growth, Discoverability, Portfolio CMS & Creative Studio Excellence (Remediated & Accepted)
- **Status:** `Implemented` (**Completed, Remediated & Accepted**)
- **Dependencies:** Phases 1–12 verified foundations (`ADR-001`–`ADR-018`).
- **Implemented & Remediated Deliverables:**
  1. **Admin HQ & 8-Domain System Inventory (`server/integrations/systemInventoryService.ts`, `SystemInventoryTab.tsx`, `AdminOverviewTab.tsx`, `AdminDashboard.tsx`):** Unified 8 operational domains with 55 discovered subsystem items and 3 documented support modules (100% accounting for all 11 previously omitted server modules), grounded environment variable names (`KEEDOHUB_AUDIO_SIGNING_SECRET`, `PAYSTACK_SECRET_KEY`, `FLW_SECRET_KEY` & `FLW_SECRET_HASH`, `EMAIL_DELIVERY_MODE`, no phantom `JWT_SECRET`), truthful `operationalState` and `healthCheckMethod`, and safe read-only verification probes.
  2. **SEO, GEO & Discoverability with Validated Gated GA4 (`server/seo/seoService.ts`, `SeoHead.tsx`, `SeoDiscoverabilityTab.tsx`, `server/app.ts`, `server/routes.ts`):** Dynamic `<title>`, canonical links, OG/Twitter tags, Schema.org JSON-LD graph, per-route metadata override editor (`routeOverrides`), `noindex` protection and analytics script stripping on private/admin/auth/removed routes, live `/robots.txt` & `/sitemap.xml`, content completeness audit, broken internal link scanner, strict regex validation for `G-XXXXXXXXXX` IDs and canonical URLs, and consent-gated GA4 injection (`#keedohub-ga4-script`) honoring Do-Not-Track.
  3. **Phase 13.2 Production Readiness & Official Email Gating (`server/routes.ts`, `SystemHealthTab.tsx`, `src/hooks/usePublicBrandContact.ts`, `Footer.tsx`, `ContactPage.tsx`, `PrivacyPolicyPage.tsx`, `SecurityPage.tsx`, `BriefModal.tsx`):** Structured `/api/admin/system/health` telemetry separating code-verified controls from environment deployment blockers and optional owner integrations; unconfirmed official brand email is completely suppressed from public pages until confirmed by the owner in Brand Kit.
  4. **Public Portfolio Showcase & Confidentiality-Safe CMS (`CmsAdminTab.tsx`, `PortfolioPage.tsx`, `HeroStudioOS.tsx`):** Public `/portfolio` & `/portfolio/:slug` showcase alongside Case Study CMS CRUD enforcing `clientApproval === true` and `visibility !== "confidential"` prior to publication.
  5. **Brand Room 4-Layer Studio, Saved Idea Bank & Share Kit (`server/domain/brandRoom.ts`, `BrandRoomTab.tsx`, `BrandRoomShareModal.tsx`):** 4-layer architecture diagnostics, Combinatorial Matrix generation, Saved Idea Bank lifecycle filters, live trigram similarity warnings, `POST /api/admin/brand-room/assets/:assetId/repurpose`, and capability-aware PNG/JPEG/SVG/PDF + Copy Pack + manual channel compose handoff modal.
  6. **My Work Skeletons & Safe Repository Hygiene (`ModuleSkeletons.tsx`, `MyWorkView.tsx`, `ClientReviewRoom.tsx`):** Added `ReviewRoomSkeleton` and `WorkspaceModuleSkeleton` with reduced-motion support, deleted 10 verified unreferenced orphan component/domain files with 0 broken imports, and wrapped Admin category pills for 0px mobile overflow.
- **Verification Evidence:**
  - `npm test`: **175/175 tests passed across 42 suites (0 failed)** (`tests/phase14.growthPortfolioSeo.test.ts` 16/16 + `tests/phase14_1.remediation.test.ts` 8/8).
  - `npx tsc --noEmit` (`lint_applet`) & `npm run build` (`compile_applet`): **passed (0 errors)**.
  - Live Headless Chromium CDP Verification: Seeded Admin HQ, public gated contact, consent-gated GA4, and multi-viewport checks (`1440×900`, `390×844`) passed with 0 runtime exceptions, 0 HTTP `>=500` errors, and 0px horizontal overflow.
  - Clean Empty Database: `data/keedohub_db.json` verified restored to pristine template (0 users, 0 sessions, 0 workspaces).

---

### Production Integrity, Security & Tenant Isolation Milestone (`ADR-019`)
- **Status:** `Implemented` (**Completed & Verified**)
- **Dependencies:** Phases 1–14 verified foundations (`ADR-001`–`ADR-018`).
- **Implemented Audit Remediations:**
  1. **Fail-Closed Production Lifecycle, Approval & Delivery Gates (`server/domain/productionLifecycle.ts`, `server/db.ts`, `server/routes.ts`):**
     - `tryNormalizeRequestStageToJobStatus`, `canTransitionJob`, and `canTransitionRequest` fail closed (`null`/`false`) on unknown stages; `/admin/production/jobs/:jobId`, `.../transition`, `.../unblock`, and legacy `/admin/production/requests/:requestId/*` return `400`/`409` on invalid or direct-`DELIVERED` transitions.
     - Removed `"INTERNAL_REVIEW"` / `"INTERNAL_QC"` from `canAcceptClientApproval` and `canAcceptRevision`; `addJobApproval` and `submitApprovalDecision` enforce tenant scoping, block internal-only draft approvals and 0-version proof shells (`409`), and preserve multi-deliverable unused template slots safely; `finalizeJobDelivery` and legacy `/admin/production/requests/:requestId/deliver` enforce `job.status === "APPROVED"` (`409`); `/production-jobs/.../versions/:versionNumber/access` enforces `isApprovedOrDelivered` (`403`) on master downloads (`?mode=download`); studio `sync-to-vault` rejects unapproved deliverables (`409`) and removes Unsplash fallback URLs.
  2. **Tenant Isolation & Least-Privilege RBAC (`server/db.ts`, `server/workflow/workflowEngine.ts`, `server/routes.ts`):**
     - Fixed `getStudioDeliverableById(workspaceId, deliverableId)` cross-tenant short-circuit and enforced workspace ownership in `WorkflowEngine.handleApprovalAction` and `validateWorkspaceEntityReferences` (`tasks`, `assets`, `content_items`, `creative_requests`, `brand-os/moments`, `studio/deliverables`, admin job edits).
     - Replaced `["super_admin", "admin", "support"]` with `isFullSystemAdmin(req.user!.systemRole)` on workspace access and production/Brand-OS decisions so uninvited `support` accounts cannot bypass tenant membership (`403`) or view internal notes/drafts.
  3. **Creative Brain & AI Prompt/Tool Security (`server/ai/creativeBrainService.ts`, `server/ai/aiRoutes.ts`):**
     - Wired explicit `canEdit` enforcement (`403`) across `directActionRequest`, offline prefix mutations (`create task:`, `create project:`, `create release:`, `create campaign:`, etc.), `executeBrainTool`, and `createMemoryCandidate` writes (both Gemini and algorithmic paths).
     - Added bounded string/enum/budget validation and workspace + `artist`/`brand` ownership verification across all 8 `executeBrainTool` actions; separated `config.systemInstruction` and `<untrusted_user_message>` / `<untrusted_user_input>` delimiters across `CreativeBrainService` and `aiRoutes.ts`.
  4. **PostgreSQL Durability, Flush Error Propagation & Startup Fail-Fast (`server/db/persistence.ts`, `server/db.ts`, `server/billing/billingRoutes.ts`, `server/routes.ts`, `server/config/productionConfig.ts`, `server.ts`, `server/db/supabase_schema.sql`):**
     - Replaced swallowed `.catch(...)` in `PostgresStore` with serialized `runFlushLoop()`, `flushPromise`, retry-safe `pendingSnapshot`, `shutdown()` drain prior to `pool.end()`, and `Database.flushPersistence()` surfaced as HTTP `503 PERSISTENCE_WRITE_FAILED` on critical auth, production approval/delivery, and billing/webhook mutations; `JsonStore` similarly tracks `lastWriteError`.
     - Updated `supabase_schema.sql` header comments truthfully noting owner connections bypass PostgreSQL RLS unless using non-owner roles, so Express `requireWorkspaceAccess` + tenant scoping remain the primary runtime isolation layer.
     - Enforced explicit `SESSION_SECRET` / `KEEDOHUB_AUDIO_SIGNING_SECRET` strength and `ALLOW_DEV_LOGIN`/`DISABLE_AUTH` rejection in `NODE_ENV=production` (`productionConfig.ts`), and made `server.ts` fail fast on `configReport.errors` in `NODE_ENV=production` unless `ALLOW_EPHEMERAL_JSON_FALLBACK=true` is explicitly configured for standalone preview containers.
- **Verification Evidence:**
  - `npm run lint` (`tsc --noEmit`): **passed (exit 0)**.
  - `npm test`: **180/180 tests passed across 47 suites (0 failed)** across all 21 test files (including `tests/productionIntegrity.audit.test.ts` 5/5).
  - `npm run build` (`vite build && esbuild server.ts ...`): **passed (exit 0)**.
  - **Scope Note:** Container sandbox has no live external PostgreSQL server running; `PostgresStore` SQL generation, `COMMIT`/`ROLLBACK` transaction handling, `flush()` `503` propagation, and `shutdown()` drain were verified against a mock `pg.Pool` harness in `tests/productionIntegrity.audit.test.ts` and `tests/phase11.stagingCutover.test.ts`.

# Historical implementation record

This tracker includes work completed for the retired Brand/Business customer vertical. It is retained as historical evidence, not as a statement of current product direction. ADR-020 in [`ARCHITECTURE_DECISIONS.md`](./ARCHITECTURE_DECISIONS.md) supersedes those product requirements; do not use this document to reintroduce them.

