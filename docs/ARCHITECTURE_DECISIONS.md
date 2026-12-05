# KEEDOHUB — Architecture Decisions Record (ADR)

> **Purpose:** Durable record of architectural decisions, repository boundaries, and reconciliations with legacy documentation.  
> **Rule:** Never silently reverse an approved ADR. Record any new decision or supersession here with rationale before implementing changes.

---

## ADR-001: Preserve Core Full-Stack TypeScript Architecture
- **Status:** Accepted (Locked in Phase 0)
- **Context:** The `artkidoo/KH-OPERATING-SYSTEM` repository runs a React 19 + TypeScript + Vite 6 frontend served alongside an Express API server (`server.ts`) with `@google/genai` server-side integration and Tailwind CSS v4 design tokens (`src/index.css`).
- **Decision:** Keep the existing React, TypeScript, Vite, Express stack and existing CSS/theme/typography design system (`Space Grotesk`, `Plus Jakarta Sans`, `JetBrains Mono`, 4 curated accent themes, Bento layout). Improve incrementally rather than rewriting or restyling into generic dashboard UI.
- **Consequences:** All future phases build cleanly on `src/` and `server/` without framework churn or visual identity loss.

## ADR-002: One Unified Workspace Shell with Strict Artist/Brand Separation
- **Status:** Accepted (Locked in Phase 0)
- **Context:** KeedoHub serves two distinct customer verticals—Artists and Brands—who need tailored workflows without splitting into separate products.
- **Decision:** Maintain **one** customer workspace shell (`WorkspaceShell`) where the active workspace's `identityType` (`'artist' | 'brand'`) governs navigation, views, queries, and data boundaries. Artist-only sections (`Releases`, `Asset Kits`, `Artist Profile`) and Brand-only sections (`Brand Profile`, `Marketing`, `Brand Kits`, `Documents`, `Presentations`) remain strictly isolated at UI, routing, API, and database layers.
- **Consequences:** Shared infrastructure (`Projects`, `Requests`, `Library`, `Membership`, `Profile`) avoids duplication while preventing cross-vertical or cross-workspace leakage.

## ADR-003: No Customer-Facing DIY Design Editor / Canvas; Studio Is Internal Operations
- **Status:** Accepted (Locked in Phase 0)
- **Context:** Earlier product iterations exposed customer-facing DIY tools (`Cover Studio`, `Lyrics Studio`, `Mastering Suite`, `DSP Pitcher`, `Programmed Brain`) that positioned KeedoHub as a self-service toolset rather than an outsourced creative department.
- **Decision:** Do not introduce customer-facing Canvas or DIY design-editor functionality. Customer workspaces express identity, needs, briefs, approvals, and asset management; **Studio / Admin** (`AdminDashboard`, `ProductionCenter`, internal production engines) is the internal production and QA operations layer—not a third customer product. Legacy customer-facing DIY routes remain routed to `RemovedTools` (`/removed`) unless explicitly re-scoped as brief/review workflows.
- **Consequences:** Every customer deliverable flows through `Brief -> Production -> QA -> Review/Approval -> Delivery -> Library`.

## ADR-004: Reconciling Legacy Documentation (`KEEDOHUB_BLUEPRINT_SPEC.md` & Prior `README.md`)
- **Status:** Accepted (Locked in Phase 0)
- **Context:** Inspection of `KEEDOHUB_BLUEPRINT_SPEC.md` (v2.0) and the prior `README.md` revealed three conflicts with the locked Phase 0 vision and current code:
  1. Legacy docs broadly rejected "campaign planning" and "DSP/rollout" language in absolute terms, whereas the permanent Product Constitution requires **personalized release-month/release-cycle planning** (teasers, countdowns, captions, posting recommendations, reminders) for Artists (Phase 3) and **meaningful ongoing creative planning** (promotions, launches, offers, events, seasonal moments) for Brands (Phase 4).
  2. `KEEDOHUB_BLUEPRINT_SPEC.md` (§21, §30) listed `/studio` as active and marked all acceptance checks `✅`, whereas `src/utils/navigation.ts` maps `/studio` to `/removed` and active production runs through `/production-center` and `/admin`.
  3. Prior `README.md` stated Node 18+, pnpm/npm, and "PostgreSQL/Supabase (planned persistence)", whereas the project runs Node 22 + npm and already contains `PostgresStore` + `JsonStore` (`server/db/persistence.ts`) alongside an unused `server/db/supabase_schema.sql`.
- **Decision:** `docs/KEEDOHUB_MASTER_PLAN.md`, `docs/PHASE_STATUS.md`, and `docs/ARCHITECTURE_DECISIONS.md` supersede conflicting statements in `KEEDOHUB_BLUEPRINT_SPEC.md`. `KEEDOHUB_BLUEPRINT_SPEC.md` is retained as a historical v2.0 technical reference with a supersession notice at the top.
- **Clarification on Planning vs. Generic Campaign Tools:** KeedoHub is **not** a generic campaign tracker or standalone DSP pitching tool; release/brand planning exists *in service of* producing and delivering real, DNA-aligned creative work through KeedoHub's production lifecycle.

## ADR-005: Canonical Product Lifecycle & Anti-Parallel-Model Consolidation Strategy
- **Status:** Accepted & Enforced (Implemented in Phase 2)
- **Context:** `server/db.ts` and `src/types.ts` contained overlapping structures from earlier iterations:
  - `creative_requests` + `production_jobs` alongside `studio_requests` + `studio_quotes` + `studio_projects` + `studio_deliverables`
  - `campaigns` (deprecated) alongside `projects`
  - `creative_memories` alongside `creative_memory_items`
  - `brand_dna` alongside `brand_cores`
- **Decision:** All product workflows converge onto one canonical lifecycle:
  `Customer Identity / Creative DNA -> Need, Release, or Business Moment -> Creative Strategy & Brief -> Plan & Deliverables -> AI-Assisted & Human Production -> Quality Assurance -> Customer Review & Approval -> Delivery & Asset Library -> Schedule, Share, Notify, and Learn`.
  Phase 2 consolidated overlapping models, routes, services, and state transitions via deterministic migrations (ADR-010 through ADR-012). No new parallel lifecycle tables or routes may be added without an ADR.
- **Consequences:** Eliminates split state between request, project, and studio job queues before building Phases 3–6.

## ADR-006: Cover-Artwork-First Gating for Artist Releases
- **Status:** Accepted & Enforced (Implemented in Phase 3)
- **Context:** Visually cohesive release rollouts depend on finalized cover art direction.
- **Decision:** In the Artist Release OS (`server/domain/artistReleaseOS.ts`), Cover Artwork is the mandatory Milestone 1 of a release (`Single`, `EP`, `Album`, `Mixtape`, `Remix`, or `Deluxe`). Downstream release-cycle planning and promotional/motion deliverables unlock only after backed Cover Artwork approval or delivery gates are satisfied (`canRequestReleaseAsset` returning `409 Conflict` across `POST /creative-requests`, `POST`/`PUT /studio/requests`, `POST /studio/quotes/:quoteId/status` approval, and Creative Brain `request_studio`), rejecting duplicate active cover commissions (`409`), downstream phrasing bypasses, server-derived `coverStatus` spoofing (`403`), internal-only draft approval/delivery (`409`), and mutations on cancelled releases (`409`).
- **Consequences:** Ensures visual consistency across announcement graphics, teasers, countdowns, Spotify Canvas/motion, social kits, and EPKs while synchronizing delivered assets to `AssetRecord.releaseId`.

## ADR-007: Brand DNA Token Integration & Anti-Template-Sameness Quality Principle
- **Status:** Accepted & Enforced (Phase 4 Brand DNA Token & Planning OS; Phase 5 Composition Families, Anti-Repetition & Quality Rubric)
- **Context:** Generic recolored templates or repetitive AI outputs undermine KeedoHub's promise as an outsourced creative department.
- **Decision:** Brand creative production consumes verified Brand DNA (logo, approved color palette, typography, voice, offers, positioning) and evaluates requests/jobs through distinct art-direction composition families, grounded anti-repetition analysis, retrieved creative memory, and advisory quality rubrics while preserving locked identity tokens as intentional continuity.
- **Consequences:** Implemented end-to-end across Phase 4 (`brandCreativeOS.ts`) and Phase 5 (`creativeIntelligence.ts`, `memoryRetrievalService.ts`, `creativeIntelligenceService.ts`).

## ADR-008: Security & Persistence Source of Truth Baseline
- **Status:** Accepted & Enforced (Locked in Phase 1)
- **Context:** Prior to Phase 1, `server/db/persistence.ts` fell back silently to `JsonStore` (`data/keedohub_db.json`), `server/routes.ts` exposed `POST /api/auth/demo` with admin escalation, `data/keedohub_db.json` held populated demo user hashes/sessions, and `server.ts` duplicated unauthenticated `/api/ai/*` routes outside `apiRouter`.
- **Decision:** Security, workspace isolation, authentic sessions, and server-side validation take precedence over convenience:
  1. Explicit `DB_ENGINE=postgres` **must** configure `DATABASE_URL` and fail fast on startup via `resolvePersistenceConfig` + `db.initialize()`, and explicit `DB_ENGINE=json` is forbidden when `NODE_ENV=production`. When `DATABASE_URL` and `DB_ENGINE` are omitted in standalone Cloud Run deployments, `resolvePersistenceConfig` falls back to `JsonStore` (writing to `data/keedohub_db.json` or `os.tmpdir()` if read-only) with a startup warning so the container binds and passes health checks.
  2. `data/*.json` (except `data/*.example.json`) is gitignored, and `data/keedohub_db.json` serves only as an empty baseline schema for local dev/test fallback.
  3. All HTTP/Express middleware and `/api` routes mount via `createApiApp()` (`server/app.ts`) with iframe-compatible security headers (`x-powered-by` disabled, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, `Content-Security-Policy`, conditional HTTPS production HSTS) and a compact `2mb` default body limit (`35mb` scoped exclusively to media upload/delivery routes).
- **Consequences:** Eliminates silent production data loss, committed runtime secrets/hashes, and bypassed security middleware. Phase 2/9 will evaluate migrating JSONB snapshot tables (`kh_*`) to normalized queries and external blob/object storage.

## ADR-009: Server-Authoritative Membership, Customer-Only Demo Gating, & Unified AI Security
- **Status:** Accepted & Enforced (Locked in Phase 1)
- **Context:** Client-controlled `"Try Pro"` toggles, permissive `PUT /api/workspaces/:id` settings merges, admin demo shortcuts, incomplete intra-workspace RBAC, unsafe SVG/traversal asset URIs, and fragmented AI endpoints created privilege-escalation and unauthenticated cost-abuse surfaces.
- **Decision:**
  1. **Customer-Only Demo Scope:** `POST /api/auth/demo` permits only `"artist"` and `"brand"` identities strictly bound to `systemRole = "user"`, rejects privileged roles (`403`), and is disabled in production unless `ALLOW_DEMO_MODE=true`. Admin bootstrap accounts (`ADMIN_BOOTSTRAP_EMAIL` / `ADMIN_BOOTSTRAP_PASSWORD`) originate exclusively at server startup.
  2. **Server-Authoritative Entitlements & Strict RBAC:** Client routes cannot mutate `membershipTier`, `ownerId`, `identityType`, or workspace `status` (`403`). `membershipEntitlement` is computed server-side on request creation, `support` cannot escalate into admin lifecycle/entitlement paths, studio quote pricing is server-derived, and centralized workspace RBAC enforces `viewer`, `client`, `collaborator`, and manager boundaries.
  3. **Unified AI Security Gateway & Safe Media Inputs:** All `/api/ai/*` and AI helper routes live behind `requireAuth`, workspace RBAC checks, bounded conversation/tool/prompt validation, sliding-window rate limits (`429`), and centralized Gemini model configuration (`server/ai/geminiClient.ts` via `GEMINI_TEXT_MODEL`, defaulting to `gemini-2.5-flash` with parameter sanitization for Gemini 4 models). Asset URLs across all upload/release/studio/collaboration routes require `http(s):` or base64-only safe raster/audio/video/PDF data URIs (blocking SVG/HTML XSS and path traversal).
  4. **Immediate Session & Workspace Enforcement:** Account suspension or system-role updates immediately revoke active sessions (`revokeSessionsForUser`); suspended accounts and suspended workspaces are blocked across login, onboarding, and scoped endpoints.
- **Consequences:** Establishes a verified multi-tenant security baseline for Phase 2 canonical workflow consolidation and Phase 7 paid billing integration.

## ADR-010: Canonical 1:1 Request-to-Production Lifecycle & Transition Guards
- **Status:** Accepted & Enforced (Implemented in Phase 2)
- **Context:** Previously, `creative_requests`, `production_jobs`, `/admin/production/requests/*`, `/admin/production/jobs/*`, and `/studio/quotes/:quoteId/respond` maintained loosely coupled records with duplicate revision increments, unguarded status jumps, and non-idempotent final deliveries.
- **Decision:**
  1. `creative_requests` (customer brief/intent) and `production_jobs` (studio deliverables, versions, revisions, approvals, final delivery) share a strict **1:1 pairing** enforced across `db.createCreativeRequest`, studio quote approval, `/api/auth/demo` seeders, and startup `db.ensureProductionJobs`.
  2. `server/domain/productionLifecycle.ts` defines canonical job statuses (`SUBMITTED`, `TRIAGED`, `ASSIGNED`, `IN_PRODUCTION`, `INTERNAL_REVIEW`, `CLIENT_REVIEW`, `REVISION_REQUESTED`, `APPROVED`, `DELIVERED`, `CANCELLED`), monotonic transition graphs (`canTransitionJob`, `canTransitionRequest`), and action gates (`canAcceptClientApproval`, `canAcceptRevision`). Invalid jumps or terminal-state mutations return `409`.
  3. Revision requests count once (`revisionCount` equals unique revision events) regardless of whether initiated on `/creative-requests/:id/revision`, `/production-jobs/:id/revision`, or `/admin/production/requests/:id/revisions`.
  4. `db.finalizeJobDelivery` and `/deliver` / `/finalize-delivery` routes are idempotent and deduplicated against `metadata.deliveryFromJobId` / `deliverableId` / `versionNumber`.
- **Consequences:** Prevents orphan jobs, double-counted revisions, skipped approvals, terminal-state resurrection, and duplicate delivered library assets.

## ADR-011: Canonical Projects Model & Non-Destructive Campaign Consolidation
- **Status:** Accepted & Enforced (Implemented in Phase 2)
- **Context:** Legacy `campaigns` overlapped with `projects` across overview metrics, Creative Radar, Analytics, Command Center search, Workflow Engine reminders, and AI recommendations.
- **Decision:**
  1. `projects` (with embedded `tasks` and linked `milestones`, `content_items`, `assets`, `creative_requests`) is the sole canonical container for ongoing creative/campaign initiatives.
  2. Campaign write endpoints (`POST`, `PUT`, `DELETE /api/workspaces/:workspaceId/campaigns*`) are deprecated and return `410` with a migration hint while read endpoints stay compatible.
  3. `db.migrateCampaignToProject()` (exposed at `POST /api/workspaces/:workspaceId/campaigns/:campaignId/migrate` and orchestrated in deterministic migrations) copies campaign `sprintDays` to project tasks, preserves `milestones`, budget, and platforms, links `ProjectRecord.migratedFromCampaignId`, and relinks `content_items`, `assets`, `creative_requests`, and `performance_metrics` idempotently without deleting legacy records.
  4. Domain services skip already-migrated campaigns (`!c.projectId`) to avoid double counting while still reading unmigrated legacy records during transition.
- **Consequences:** Eliminates split tracking across campaigns and projects without breaking or losing legacy workspace data.

## ADR-012: Strict Artist/Brand Separation, Bi-Directional Memory/Brand Sync & Deterministic Migrations
- **Status:** Accepted & Enforced (Implemented in Phase 2)
- **Context:** Legacy getters, overview builders, AI tools, Radar, Analytics, and frontend stores exposed Brand modules (`brand_cores`, `brand_dna`, `products`, `business_documents`) or Artist modules (`releases`, `artist_dna`) across workspace boundaries, while `brand_cores` / `brand_dna` and `creative_memories` / `creative_memory_items` could drift out of sync.
- **Decision:**
  1. Preserve `'artist' | 'brand'` as the only customer categories. Cross-identity routes enforce `requireWorkspaceIdentity` (`403`), DB getters validate workspace identity before returning identity-specific entities, and backend services (`CreativeBrainService`, `CreativeRadarService`, `AnalyticsService`, `CommandCenterService`, `WorkflowEngine`) + frontend `WorkspaceContext` / `MemoryPanel` strictly isolate Artist vs Brand data.
  2. `brand_cores` and `brand_dna` bidirectionally synchronize shared positioning, identity, voice, colors, typography, and audience attributes without recursion; `creative_memories` summary fields synchronize deterministically with structured `creative_memory_items` keyed by `metadata.originKey`.
  3. `server/db/migrations.ts` (`runDomainMigrations`) runs deterministically and idempotently on startup (`initialize` / `reloadFromActiveStore`) to normalize legacy request stages, pair orphaned requests/jobs, stamp `identityType` safely, backfill project tasks, and sync Brand/Memory collections without destroying existing data.
  4. `db.deleteWorkspace()` performs complete cascading cleanup across all dependent workspace collections.
- **Consequences:** Guarantees clean multi-vertical boundaries and consistent state prior to Phase 3 (Artist Release OS) and Phase 4 (Brand Creative Department).

## ADR-013: Phase 5 Creative Intelligence, Visual Composition Families, Anti-Repetition & Human Art Direction Authority
- **Status:** Accepted & Enforced (Implemented in Phase 5)
- **Context:** Phase 5 required making KeedoHub's Artist and Brand creative workflows more context-aware, compositionally diverse, original, and quality-consistent without introducing competing domain tables, DIY client Canvas tools, fabricated historical claims, or autonomous AI approvals/rejections.
- **Decision:**
  1. **Contextual Creative Memory (`server/ai/memoryRetrievalService.ts`):** Memory retrieval stays strictly scoped by `workspaceId` and `identityType`, distinguishes `confirmed` vs `inferred` provenance, flags opposing aesthetic directives (`conflicts`), honors `memory_block_rules`, redacts secrets/emails (`[REDACTED]`), excludes untouched workspace bootstrap defaults so sparse workspaces report `emptyHistory: true`, and captures real approval/revision outcomes automatically onto canonical `creative_memory_items`.
  2. **10-Family Visual Composition Architecture (`server/domain/creativeIntelligence.ts`):** Structured creative directions organize into 10 canonical `COMPOSITION_FAMILIES` with format/aspect constraints (`1:1`, `4:5`, `9:16`, `16:9`, `print_a4`), rejecting unsuitable/aspect-incompatible pairings explicitly in `rejectedOrUnsuitable`.
  3. **Grounded Continuity-Preserving Anti-Repetition:** `analyzeAntiRepetition` inspects deduplicated jobs, assets, requests, and active warnings with recency decay while keeping Brand/Artist locked palettes, typography systems, logo rules, and confirmed visual guardrails in `preservedIdentityConstants` exempt from repetition penalties.
  4. **Advisory Quality Rubrics & Audited Human Override Authority:** `evaluateCreativeQualityRubric` cleanly separates objective `technicalRequirements` from subjective `artDirectionJudgments`, remains strictly advisory (`advisoryOnly: true`, `autoDecisionPerformed: false`), restricts job art-direction selection (`PUT /api/admin/production/jobs/:jobId/art-direction`) and rubric overrides (`POST /api/admin/production/jobs/:jobId/rubric-override`) to `super_admin`/`admin` with audit logs (`PRODUCTION_ART_DIRECTION_UPDATED`, `PRODUCTION_RUBRIC_OVERRIDE`), and strips `intelligenceSnapshot` and `creativeDirection.selectedBy` from customer responses.
  5. **Centralized AI Provider Configuration & Migration v5 (`server/ai/geminiClient.ts`, `server/db/migrations.ts`):** All server AI calls resolve models through `getGeminiTextModel()` (`GEMINI_TEXT_MODEL`, default `gemini-2.5-flash`), and idempotent Migration `v5` backfills delivered asset composition metadata and normalizes memory tags/statuses.
- **Consequences:** Elevates creative consistency and Studio Art Direction tooling while preserving human creative authority and strict multi-tenant security ahead of Phase 6 Studio Production Operations.

## ADR-014: Studio Production Operations Engine, Optimistic Concurrency & Delivery Hardening
- **Status:** Accepted & Enforced (Implemented in Phase 6)
- **Context:** Studio production previously had gaps in monotonic state enforcement, optimistic concurrency for collaborative edits, brief readiness evaluation, internal QC gates, deliverable file safety, stale approval invalidation, preference-aware notifications, and real staff workload metrics (relying on legacy fallbacks like "Dare Balogun" or "2026-11-01").
- **Decision:**
  1. **Monotonic Lifecycle Transitions & Optimistic Concurrency (`server/domain/productionLifecycle.ts`, `server/db.ts`):** Canonical job statuses include `AWAITING_CLARIFICATION` and `BLOCKED` with explicit recovery paths. State transitions validate monotonically (`canTransitionProductionJob`), terminal jobs (`DELIVERED`, `CANCELLED`) reject modifications (`409`), and updates support optimistic concurrency via integer `version` field (returning `409 VERSION_CONFLICT` when `expectedVersion` does not match current state). Paired `creative_requests` and `production_jobs` sync status bidirectionally 1:1.
  2. **Immutable Brief Protection & Clarification Loop:** Creative requests and production jobs preserve an immutable `originalBriefDetails` baseline on submission. Studio clarification requests (`POST /production-jobs/:id/clarify` or `/creative-requests/:id/clarify`) move jobs into `AWAITING_CLARIFICATION` and append structured `clarifications` entries with question, answer, respondedAt, and timestamps without overwriting original brief details.
  3. **Real Producer/Studio Workload Metrics & Legacy Reconciliations:** Removed hardcoded staff fallbacks ("Dare Balogun") and placeholder dates ("2026-11-01"). `getProductionQueuesAndWorkload` (`GET /api/admin/production/queues` & `/workload`) computes real-time producer and studio queue distributions, active load counts, blocked/clarification queues, and overdue jobs directly from database records. Migration `v6` (`reconcile_phase6_studio_ops`) normalizes legacy records and clears fake fallbacks.
  4. **Dedicated Internal Studio QC Gate:** Implemented a mandatory pre-review studio QC gate (`POST /admin/production/jobs/:id/internal-qc`), cleanly separated from Phase 5 advisory rubrics. Internal QC reviews record passing/failing checklists across technical checks (MIME types, color profile, dimensions) and art direction checks. Rejection keeps jobs in internal review, while passing optionally auto-advances proofs to `CLIENT_REVIEW`. All internal QC records and internal notes are strictly sanitized (`sanitizeJobForClient`) before payload delivery to client surfaces.
  5. **Stale Approval Invalidation & Revision Caps:** When a new proof version is uploaded (`POST /admin/production/jobs/:id/deliverables/:id/versions`) or revision requested, prior unfinalized approvals are marked `superseded: true` (`supersededAt: ISO`). Stale approvals cannot finalize deliveries (`409`). Free workspaces are capped at 2 revision cycles; Pro workspaces receive 5 revision cycles (`429` on exceed).
  6. **Deliverable Media Safety & Resilient Delivery:** Deliverable uploads enforce strict MIME type allowlists (`image/png`, `image/jpeg`, `image/webp`, `audio/wav`, `audio/mpeg`, `video/mp4`, `video/quicktime`, `application/pdf`), reject unsafe vectors/SVGs and executable scripts (`400`), and bound file sizes to 500MB (`MAX_DELIVERABLE_SIZE_BYTES`). Client deliverable access checks enforce authenticated workspace membership (`GET /deliverables/:id/versions/:ver/access`). Final delivery (`finalizeJobDelivery`) features failure recording (`simulateFailureReason`), idempotent retry without asset duplication, and automatic propagation to Project & Library.
  7. **Deduplicated Preference-Aware Notifications:** Workspace settings store `notificationPreferences` (`statusChanges`, `revisionAlerts`, `deliverableProofs`, `clarificationRequests`, `digestFrequency`). Emitted operational notifications check recipient workspace preferences, prevent duplicate alerts within cooldown windows, and sanitize all internal administrative notes.
- **Consequences:** Provides a rock-solid, truthful studio production operations engine for human producers and creative clients with complete auditability, robust concurrency protection, and zero fabricated fallbacks.

## ADR-015: Server-Authoritative Membership Catalog, Verified Payment Gateways & Non-Destructive Lifecycle
- **Status:** Accepted & Enforced (Implemented in Phase 7)
- **Context:** Prior to Phase 7, workspace membership rested primarily on `settings.membershipTier` without canonical subscription records, persistent payment transactions, verified provider integrations (Paystack / Flutterwave), webhook signature validation, or customer/admin billing lifecycle governance.
- **Decision:**
  1. **Canonical Billing Entities & Single Source of Entitlements (`server/domain/membershipBilling.ts`, `server/db.ts`):** Introduced persistent collections (`subscriptions`, `payment_transactions`, `billing_webhook_events`, `billing_audit_logs`, `email_verifications`). Workspace capability and quota checks resolve dynamically through `evaluateSubscriptionEntitlementState()` -> `db.getWorkspaceEntitlements(workspaceId, true)`, combining active subscription status, expiry, 5-day grace window, period-end cancellation, and audited `manualOverride` with `platform_settings.planConfigs`.
  2. **Strict Separation of Artist & Brand Active Plans:** Only `artist_free` / `artist_pro` (Artist workspaces) and `brand_free` / `brand_pro` (Brand workspaces) are active and purchasable; future multi-seat tiers (`team`, `agency`, `label`, `enterprise`) remain explicitly marked `coming_soon` and are rejected at checkout (`400`).
  3. **Honest Gateway Readiness & Zero Fake Payments (`server/billing/paymentProviders.ts`, `server/billing/billingRoutes.ts`):** Payment checkouts execute strictly on the server via Paystack or Flutterwave REST APIs using runtime environment keys (`PAYSTACK_SECRET_KEY`, `FLW_SECRET_KEY`, `FLW_SECRET_HASH`). Unconfigured environments return `503 PROVIDER_NOT_CONFIGURED` cleanly without elevating entitlements. Redirect URLs (`?billingCallback=1`) never activate plans without server-side provider transaction verification matching expected currency, minor/major amount, and workspace metadata.
  4. **Exact-Byte Webhook Security & Idempotency (`server/app.ts`, `server/billing/billingRoutes.ts`):** Express JSON body parsers capture `req.rawBody` for timing-safe HMAC SHA-512 (`x-paystack-signature`) and `verif-hash` validation, replay-protect via `billing_webhook_events`, transition renewal failures to `grace_period`, and immediately revoke refunded/disputed subscriptions (`refunded` -> `free`).
  5. **Non-Destructive Downgrade, Quota Enforcement & Audited Admin Overrides:** Downgrades, expirations, and cancellations revert entitlements cleanly to Starter Free without ever deleting projects, releases, Brand DNA, or delivered assets. Storage bytes (`403`), rolling 30-day creative briefs (`429`), and Pro/Free revision limits (`429`) enforce canonical quotas. Admin overrides require explicit audit rationale (`>= 5` chars) logged to `billing_audit_logs` and `admin_audit_logs`, and Migration `v7` idempotently backfills legacy Pro workspaces.
- **Consequences:** Establishes production-grade payment integrity, transparent customer billing UX, and full operational auditability without exposing client secrets or trusting client flags.

## ADR-016: Production Runtime Config Validation, Reverse Proxy Trust & Hardened Static Serving
- **Status:** Accepted & Enforced (Implemented in Phase 10 Launch Readiness)
- **Context:** Pre-launch operational review of the Phase 9 build/server entrypoint revealed four deployment-readiness hazards:
  1. `npm run build` placed `server.cjs` and `server.cjs.map` directly inside `dist/`, while `server.ts` mounted `express.static(distPath)` in production without blocking server bundle artifacts or sourcemaps.
  2. `server/app.ts` lacked `app.set("trust proxy", ...)`, causing rate-limiters, audit IP logs, and fallback protocol detection behind load balancers/reverse proxies to see the proxy IP and `http` rather than client `X-Forwarded-For` / `X-Forwarded-Proto`.
  3. `server/audio/audioStorage.ts` still generated a process-level `EPHEMERAL_SIGNING_SECRET` on production startup and accepted arbitrarily short signing strings in `hasDurableAudioSigningSecret()`, while `/webhooks/paystack` & `/webhooks/flutterwave` lacked request rate limits and `seedBootstrapAdmin()` did not validate production password strength.
  4. Missing/misconfigured production environment checks needed an inspectable validator (`validateProductionConfig`) supporting `STRICT_PRODUCTION_VALIDATION=true` without breaking Phase 1–9 standalone container fallback tests.
- **Decision:**
  1. Added `server/config/productionConfig.ts` (`validateProductionConfig`, `isStrongSecret`, `isStrongAdminPassword`, `resolveTrustProxySetting`) enforcing 32+ char non-placeholder signing secrets, 12+ char non-default bootstrap admin passwords in production, valid `APP_BASE_URL` HTTPS origin, `DATABASE_URL` / `DB_ENGINE=postgres` checks, and optional fail-fast startup via `STRICT_PRODUCTION_VALIDATION=true`.
  2. Updated `server/audio/audioStorage.ts` so `NODE_ENV=production` never generates or signs with an ephemeral startup secret (`AudioSigningConfigurationError` -> `503` on audio endpoints) and enforces `>= 32` char strength in `hasDurableAudioSigningSecret()`.
  3. Configured `trust proxy` (`TRUST_PROXY`, default `1`) and JSON 404 fallback for unmatched `/api/*` routes in `server/app.ts`, added `mountProductionStatic()` blocking `/server.cjs`, `/server.cjs.map`, `*.map`, and dotfiles (`404`), wired `closeIdleConnections()` & single-shot shutdown safety in `server.ts`, and added IP rate limiting (`120`/min) to billing webhooks in `server/billing/billingRoutes.ts`.
  4. Documented all environment variables, staging provider verification, backup/restore (`pg_dump` / `pg_restore` + audio volume snapshot), RPO/RTO assumptions, alert thresholds, and staged rollback checklists in `docs/PRODUCTION_DEPLOYMENT_RUNBOOK.md`.
- **Consequences:** Resolves confirmed implementation-level production launch hazards while preserving Phases 1–9 contracts, UI, and single-instance operational transparency.
