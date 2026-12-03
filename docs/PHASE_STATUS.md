# KEEDOHUB — Phase Status Tracker

> **Purpose:** Persistent, evidence-based tracker for Phases 0–10 of the KeedoHub Master Plan.  
> **Rule:** Distinguish `Implemented`, `Partially Implemented`, `Planned`, `Blocked`, and `Unverified`. Mark items complete only with verified evidence.  
> **Master Plan:** [`KEEDOHUB_MASTER_PLAN.md`](./KEEDOHUB_MASTER_PLAN.md) · **ADRs:** [`ARCHITECTURE_DECISIONS.md`](./ARCHITECTURE_DECISIONS.md)

---

## Current Summary

| Metric | Value |
|---|---|
| **Active / Closing Phase** | Phase 0 — Product Constitution & Documentation |
| **Next Approved Phase** | **Phase 1 — Security & Production Foundations** |
| **Overall Codebase Baseline** | Imported Vite + React + TypeScript + Express app boots and compiles on port `3000` with local JSON store fallback (`data/keedohub_db.json`) |

---

## Phase-by-Phase Status Matrix

| Phase | Name | Status | Dependencies | Target Next Action |
|---|---|---|---|---|
| **Phase 0** | Product Constitution & Documentation | **Completed (Pending User Review)** | None | Hand off to Phase 1 audit |
| **Phase 1** | Security & Production Foundations | **Planned (Next Approved)** | Phase 0 | Repository security, auth, demo, & persistence audit |
| **Phase 2** | Core Architecture & Canonical Workflows | **Planned** | Phase 1 | Audit overlapping models & routes |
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

### Phase 1 — Security & Production Foundations *(Next Approved Action)*
- **Status:** `Planned`
- **Dependencies:** Phase 0 Documentation Lock.
- **Entry Gate:** Perform full repository security audit covering auth, demo access, workspace scoping across all `server.ts` + `server/routes.ts` endpoints, admin RBAC, upload limits/storage safety, secrets, rate limiting, and persistence safety before writing remediation code.
- **Acceptance Criteria:**
  - [ ] Full security audit findings documented in `PHASE_STATUS.md` / ADR.
  - [ ] Every API route enforces authentication, workspace ownership/membership, or admin RBAC where required (including `/api/ai/*` in `server.ts`).
  - [ ] Demo login (`POST /api/auth/demo`) and any unauthenticated/mock fallbacks are strictly disabled or gated in production.
  - [ ] Rate limiting, input/upload validation, and security headers verified.
  - [ ] `npm run lint` and `npm run build` pass with runtime verification checks recorded.
