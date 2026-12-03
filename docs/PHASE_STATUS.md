# KEEDOHUB — Phase Status Tracker

> **Purpose:** Persistent, evidence-based tracker for Phases 0–10 of the KeedoHub Master Plan.  
> **Rule:** Distinguish `Implemented`, `Partially Implemented`, `Planned`, `Blocked`, and `Unverified`. Mark items complete only with verified evidence.  
> **Master Plan:** [`KEEDOHUB_MASTER_PLAN.md`](./KEEDOHUB_MASTER_PLAN.md) · **ADRs:** [`ARCHITECTURE_DECISIONS.md`](./ARCHITECTURE_DECISIONS.md)

---

## Current Summary

| Metric | Value |
|---|---|
| **Active / Closing Phase** | Phase 1 — Security & Production Foundations |
| **Next Approved Phase** | **Phase 2 — Core Architecture & Canonical Workflows** |
| **Overall Codebase Baseline** | Vite + React + TypeScript + Express API (`server.ts`, `server/app.ts`, `server/routes.ts`) hardened for Phase 1; PostgreSQL required in production (`resolvePersistenceConfig`), clean empty dev fixture at `data/keedohub_db.json`, and 12/12 Phase 1 security tests passing |

---

## Phase-by-Phase Status Matrix

| Phase | Name | Status | Dependencies | Target Next Action |
|---|---|---|---|---|
| **Phase 0** | Product Constitution & Documentation | **Completed** | None | Constitution & ADRs locked |
| **Phase 1** | Security & Production Foundations | **Completed (Pending User Review)** | Phase 0 | Hand off to Phase 2 domain/route audit |
| **Phase 2** | Core Architecture & Canonical Workflows | **Planned (Next Approved)** | Phase 1 | Audit overlapping models & routes |
| **Phase 3** | Artist Release OS | **Planned** | Phase 2 | Cover-first release gate & rollout design |
| **Phase 4** | Brand Creative Department | **Planned** | Phase 2 | Brand DNA token injection & planning model |
| **Phase 5** | Creative Intelligence & Art Direction | **Planned** | Phases 2, 3, 4 | Creative memory & anti-repetition architecture |
| **Phase 6** | Studio Production Operations | **Planned** | Phases 1, 2, 3, 4 | Production queue, QA gates, & delivery hardening |
| **Phase 7** | Membership & Customer Experience | **Planned** | Phases 1, 2, 6 | Server-authoritative tiers & verified billing |
| **Phase 8** | Notifications & Connected Workflows | **Planned** | Phases 1, 3, 4, 6 | Consent-aware reminders & scoped integrations |
| **Phase 9** | Quality, Performance & Scale | **Planned** | Phases 1–8 | Test suite, CI, object storage, & observability |
| **Phase 10** | Launch Readiness | **Planned** | Phases 1–9 | Cross-system acceptance & production runbooks |

---

## Detailed Phase Records

### Phase 0 — Product Constitution & Documentation
- **Status:** `Implemented` (Documentation Lock complete)
- **Acceptance Criteria:**
  - [x] `README.md` updated to reflect vision, operating model, current architecture, roadmap, setup instructions, and doc links.
  - [x] `docs/KEEDOHUB_MASTER_PLAN.md` created with full product constitution, Artist/Brand/Studio visions, Creative Quality Principle, Canonical Lifecycle, Phases 0–10, and governance rules.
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
- **Status:** `Implemented` (Completed — Pending User Review)
- **Dependencies:** Phase 0 Documentation Lock.
- **Audit & Remediation Summary (Priorities A–F):**
  - **Priority A — Demo Auth & Privilege Escalation Prevention:**
    - Removed `"admin"` / privileged role creation from `POST /api/auth/demo` (`server/routes.ts`); non-customer demo requests (`admin`, `super_admin`, `support`) return `403`, invalid types return `400`, and customer demo identities (`artist`, `brand`) are strictly scoped to `systemRole = "user"`.
    - Disabled `POST /api/auth/demo` whenever `NODE_ENV=production` unless explicitly opted in with `ALLOW_DEMO_MODE=true` (`isDemoModeEnabled` in `server/security/guards.ts`, documented in `.env.example`).
    - Removed `"Admin Demo"` UI actions from `src/components/AuthModal.tsx` and `src/components/admin/AdminDashboard.tsx`, and restricted `AuthContext.demoLogin` & `api.auth.demo` types to `"artist" | "brand"`.
    - Hardened `POST /api/auth/signup` to ignore caller-supplied role fields and enforce `platform_settings.allowNewSignups`.
  - **Priority B — Committed Database & Demo Data Sanitization:**
    - Replaced populated credential/session/workspace state in `data/keedohub_db.json` with a clean empty fixture (`users: []`, `sessions: []`, `workspaces: []`) matching `data/keedohub_db.example.json`.
    - Updated `.gitignore` to ignore `data/*.json` (except `data/*.example.json`), `uploads/`, `*.sqlite`, and `*.db`.
    - **Credential / Session Invalidation & Upstream Git History Assessment:** The imported runtime container does not contain `.git` history; before public launch or on the upstream `artkidoo/KH-OPERATING-SYSTEM` Git repository, operators must purge prior revisions of `data/keedohub_db.json` (`git filter-repo --path data/keedohub_db.json --invert-paths` or BFG Repo-Cleaner followed by force-push), purge any active `sessions` rows referencing old tokens, and rotate `GEMINI_API_KEY`, `DATABASE_URL`, and `ADMIN_BOOTSTRAP_PASSWORD`.
  - **Priority C — Membership & Server-Authoritative Entitlements:**
    - Removed the self-service `"Try Pro"` client toggle from `src/components/MembershipView.tsx`; membership tier now renders as a read-only server-managed entitlement.
    - Blocked protected keys (`settings.membershipTier`, top-level `membershipTier`, `ownerId`, `identityType`, `status`) on `PUT /api/workspaces/:workspaceId` (`403`) and enforced an explicit allowlist in `db.updateWorkspace` / `sanitizeWorkspaceSettingsPatch`.
    - Computed `membershipEntitlement` server-side from workspace settings on `POST /api/workspaces/:workspaceId/creative-requests` (ignoring client-spoofed entitlements and statuses) and added audited `POST /api/admin/workspaces/:workspaceId/membership` for admin tier changes.
  - **Priority D — Fail-Fast Production Persistence:**
    - Added `resolvePersistenceConfig` in `server/db/persistence.ts`: `NODE_ENV=production` requires `DATABASE_URL` and forbids `DB_ENGINE=json`, and explicit `DB_ENGINE=postgres` requires `DATABASE_URL` with zero silent fallback to `JsonStore`.
    - Updated `server/db.ts` (`db.initialize()`, `seedBootstrapAdmin()`) and `server.ts` startup to await `db.initialize()` before accepting HTTP traffic.
  - **Priority E — AI Route Authentication, Bounds & Cost Controls:**
    - Consolidated and secured AI endpoints under `server/ai/aiRoutes.ts` and `server/routes.ts`, removing duplicated unauthenticated `/api/ai/*` handlers from `server.ts`.
    - Protected `/api/ai/epk-bio`, `/api/ai/audio-critique`, `/api/ai/artist-rollout`, `/api/ai/lyrics-assistant`, `/api/ai/dsp-pitch`, `/api/ai/brand-strategy`, `/api/ai/creative-brain*`, `/api/ai/campaign-builder`, `/api/onboarding/interpret`, `/api/ask-brain`, `/api/studio/ai-brief-assist`, and `/api/summarize-feedback` with `requireAuth`, `requireOptionalWorkspaceAccess` / `requireWorkspaceAccess`, bounded input validation (`validateBoundedString`), and sliding-window per-user `aiRateLimit` (`429` + `Retry-After`).
    - Standardized deprecated `gemini-3.7-flash` references to `gemini-2.5-flash` in `server/ai/aiRoutes.ts` and `server/ai/creativeBrainService.ts`, and attached `Authorization: Bearer` headers in `BrandCoreEditor.tsx`, `EPKBuilder.tsx`, and `MasteringSuite.tsx`.
  - **Priority F — Session Revocation, Workspace Isolation, RBAC & Headers:**
    - Enforced active-status checks during `POST /api/auth/login` (`403` for suspended users) and immediate session revocation (`revokeSessionsForUser`) upon suspension or system-role updates (`updateUserStatus`, `updateUserSystemRole`).
    - Added suspended-workspace checks and `param` vs. `body` `workspaceId` consistency checks in `requireWorkspaceAccess`; validated asset URLs via `isSafeAssetUrl`; tightened manager/owner RBAC on `POST/PATCH/DELETE /members*`, `PATCH/DELETE /approvals*`, and `POST /production-jobs/:jobId/finalize-delivery`; and hardened Express security headers in `server/app.ts` (`x-powered-by` disabled, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, iframe-compatible framing).
- **Acceptance Criteria:**
  - [x] Repository security audit completed and documented across Priorities A–F in `PHASE_STATUS.md` and `ARCHITECTURE_DECISIONS.md`.
  - [x] Every `/api/ai/*` and workspace route enforces authentication, workspace membership/role guards, input bounds, and rate limiting.
  - [x] Demo login (`POST /api/auth/demo`) blocks privileged roles (`403`), enforces `NODE_ENV=production` gating, and no longer exposes Admin Demo UI.
  - [x] `data/keedohub_db.json` sanitized and `data/*.json` ignored in `.gitignore` (excluding `data/*.example.json`).
  - [x] Fail-fast PostgreSQL enforcement verified; no silent `JsonStore` fallback in production.
  - [x] `npm test` (`12/12` passing security tests), `npm run lint` (`tsc --noEmit`), and `npm run build` (`vite build` + server bundle) pass cleanly.
- **Verification Evidence:**
  - `npm test` (`tests/security.phase1.test.ts`): **12/12 tests passed across 5 priority suites**.
  - `npm run lint` (`tsc --noEmit`): **passed with exit code 0**.
  - `npm run build` / `compile_applet`: **passed**.
  - Verified `data/keedohub_db.json` contains clean empty collections (`0` users, `0` sessions, `0` workspaces) and isolated test suite uses temporary `os.tmpdir()` storage via `KEEDOHUB_JSON_DB_PATH`.
