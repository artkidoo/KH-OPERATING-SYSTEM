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
| **Overall Codebase Baseline** | Vite + React + TypeScript + Express API (`server.ts`, `server/app.ts`, `server/routes.ts`); Phase 1 controls partially verified (`12/12` baseline security tests, `tsc --noEmit`, `npm run build` pass), but adversarial verification reopened Phase 1 for residual RBAC, asset URL, onboarding, and `support` entitlement bypasses |

---

## Phase-by-Phase Status Matrix

| Phase | Name | Status | Dependencies | Target Next Action |
|---|---|---|---|---|
| **Phase 0** | Product Constitution & Documentation | **Completed** | None | Constitution & ADRs locked |
| **Phase 1** | Security & Production Foundations | **Partially Implemented (Reopened — Verification Findings Open)** | Phase 0 | Remediate residual RBAC, URL validation, onboarding, & frontend auth gaps |
| **Phase 2** | Core Architecture & Canonical Workflows | **Blocked (Pending Phase 1 Re-Verification)** | Phase 1 | Audit overlapping models & routes after Phase 1 lock |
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
- **Status:** `Partially Implemented` (**Reopened** after independent adversarial verification)
- **Dependencies:** Phase 0 Documentation Lock.
- **Verified Implemented Controls (Priorities A–G):**
  - **Priority A — Demo Auth & Privilege Escalation Prevention (PASS):** `POST /api/auth/demo` (`server/routes.ts`) returns `403` for `admin`, `super_admin`, `support`, `400` for unrecognized/empty payloads, enforces `NODE_ENV=production` gating (`403` when `ALLOW_DEMO_MODE` is unset or `false`, customer-only `systemRole="user"` when `ALLOW_DEMO_MODE=true`), and `POST /api/auth/signup` ignores caller-supplied `systemRole`/`role` and enforces `allowNewSignups`. UI `"Admin Demo"` triggers were removed from `AuthModal.tsx` and `AdminDashboard.tsx`.
  - **Priority B — Committed Database & Demo Data Sanitization (PASS in repo; external history action open):** `data/keedohub_db.json` contains clean empty collections (`0` users, `0` sessions, `0` workspaces) matching `data/keedohub_db.example.json`; `.gitignore` excludes `data/*.json` (except `data/*.example.json`), `.env*` (except `.env.example`), `uploads/`, `*.sqlite`, and `*.db`. Upstream Git history purge, production session invalidation, and credential rotation remain external ops actions (`.git` is absent in container).
  - **Priority C — Membership & Server-Authoritative Entitlements (PARTIAL):** `MembershipView.tsx` removed `"Try Pro"`; `PUT /api/workspaces/:workspaceId` returns `403` for protected top-level and `settings` keys; `POST /api/workspaces/:workspaceId/creative-requests` computes `membershipEntitlement` server-side; `POST /api/admin/workspaces/:workspaceId/membership` restricts tier updates to `super_admin`/`admin`. *Residual gap:* `support` system role (when a workspace member) can overwrite `membershipEntitlement` / `lifecycleStatus` via `PUT /api/workspaces/:workspaceId/creative-requests/:requestId` (`isPrivilegedSystemRole`), and `POST /api/onboarding/initialize` can change an existing workspace's `identityType`.
  - **Priority D — Fail-Fast Production Persistence (PASS):** `resolvePersistenceConfig` (`server/db/persistence.ts`) throws when `NODE_ENV=production` lacks `DATABASE_URL` or sets `DB_ENGINE=json`, and when `DB_ENGINE=postgres` lacks `DATABASE_URL`; `server.ts` awaits `db.initialize()` before listening; `JsonStore` dev/test persistence functions via `KEEDOHUB_JSON_DB_PATH`.
  - **Priority E — AI Route Authentication, Bounds & Rate Limits (PARTIAL):** Unauthenticated `/api/ai/*` duplicates in `server.ts` were removed; all mounted AI routes (`/api/ai/epk-bio`, `/api/ai/audio-critique`, `/api/ai/artist-rollout`, `/api/ai/lyrics-assistant`, `/api/ai/dsp-pitch`, `/api/ai/brand-strategy`, `/api/ai/campaign-builder`, `/api/ai/creative-brain*`, `/api/onboarding/interpret`, `/api/workspaces/:workspaceId/studio/ai-brief-assist`, `/api/workspaces/:workspaceId/collaboration/summarize-feedback`, `/api/workspaces/:workspaceId/radar/signals/:signalId/ask-brain`) enforce `requireAuth`, workspace isolation (`403`), and `aiRateLimit` (`429`). *(Note: prior status claims naming `/api/ask-brain` and `/api/summarize-feedback` were inaccurate; those paths do not exist and return `404`.)* *Residual gap:* `POST /api/ai/creative-brain` bounds `message` (`8000` chars) but accepts unbounded `conversationHistory` item sizes and unvalidated `directActionRequest` payloads; `AnalyticsView.tsx` and `integrationService.ts` still omit `Authorization: Bearer` headers on fetch calls.
  - **Priority F — Session Revocation, Workspace Isolation, RBAC & Headers (FAIL — Residual High Bypasses):** `POST /api/auth/logout`, user suspension, and system-role updates revoke tokens (`401`), and `POST/PATCH/DELETE /members*`, `PATCH/DELETE /approvals*`, and `POST /production-jobs/:jobId/finalize-delivery` enforce manager/owner RBAC. However, adversarial testing confirmed:
    1. **Suspended Workspace & `identityType` Bypass:** `POST /api/onboarding/initialize` omits `requireWorkspaceAccess` and `status === "suspended"` checks, allowing suspended workspaces to be mutated and active workspaces to flip `identityType`.
    2. **Asset URL Validation Bypasses:** `isSafeAssetUrl` is enforced only on `POST /workspaces/:workspaceId/assets`; `POST /studio/deliverables` + `sync-to-vault` (`200`) and `POST /releases` (`201`) store `javascript:alert(1)` URIs, and `isSafeAssetUrl` permits `data:audio/svg+xml,<svg onload=alert(1)>` (`201`) and arbitrary `http://` URLs.
    3. **Incomplete Intra-Workspace RBAC:** `viewer` can approve/auto-deliver production jobs (`POST /production-jobs/:jobId/approve` -> `200`, `DELIVERED`) and delete projects/comments (`200`); `client` can overwrite owner comments and toggle `isInternal: true` (`PATCH /comments/:commentId` -> `200`) or self-create studio quotes (`POST /studio/quotes` -> `201`).
    4. **Security Headers:** `server/app.ts` disables `x-powered-by` and sets `X-Content-Type-Options: nosniff`, `Referrer-Policy`, and `Permissions-Policy` (iframe-compatible), but lacks `Strict-Transport-Security` and API/document `Content-Security-Policy`, and uses a global `50mb` JSON body limit.
- **Acceptance Criteria:**
  - [x] Repository security audit completed across Priorities A–G.
  - [x] Demo login (`POST /api/auth/demo`) blocks privileged roles (`403`), enforces `NODE_ENV=production` gating, and removes Admin Demo UI.
  - [x] `data/keedohub_db.json` sanitized and `data/*.json` ignored in `.gitignore` (excluding `data/*.example.json`).
  - [x] Fail-fast PostgreSQL enforcement verified; no silent `JsonStore` fallback in production.
  - [ ] Every workspace, asset, onboarding, and AI route enforces least-privilege RBAC, safe asset URL validation, bounded payloads, and `support`-safe entitlement isolation *(Open — reopened for remediation)*.
  - [x] Baseline suite (`npm test`: `12/12`), `npm run lint` (`tsc --noEmit`), and `npm run build` pass.
- **Verification Evidence:**
  - `npm test` (`tests/security.phase1.test.ts`): **12/12 tests passed**.
  - `npm run lint` (`tsc --noEmit`): **passed (exit 0)**.
  - `npm run build` (`vite build && esbuild server.ts ...`): **passed (exit 0)**.
  - Independent ephemeral adversarial probes (`os.tmpdir()` DB; `data/keedohub_db.json` verified untouched at `0` users/sessions/workspaces) confirmed the passing controls and the open bypasses above.
