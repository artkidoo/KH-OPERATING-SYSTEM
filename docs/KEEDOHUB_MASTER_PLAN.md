# KEEDOHUB — Master Plan & Product Constitution

> **Status:** Historical Phase 0–10 Plan (Superseded by ADR-020 & ADR-021 for active product direction)  
> **Repository:** `artkidoo/KH-OPERATING-SYSTEM`  
> **Authoritative Current Docs:** [`README.md`](../README.md) · [`AGENTS.md`](../AGENTS.md) · [`PHASE_STATUS.md`](./PHASE_STATUS.md) · [`ARCHITECTURE_DECISIONS.md`](./ARCHITECTURE_DECISIONS.md)
>
> **Historical Document Notice:** This plan predates the Artist-only product consolidation (**ADR-020**) and Artist Career OS evolution (**ADR-021**). Every Brand/Business customer-vertical requirement below is retired/superseded. Do not use this document to reintroduce retired verticals; consult `README.md` and `docs/PHASE_STATUS.md` for current scope and roadmap.

---

## 1. Product Constitution & Vision

**KeedoHub is: The Creative Infrastructure for Artists and Businesses.**

It is a premium creative operations and production platform that combines creative intelligence, personalized planning, AI-assisted workflows, professional production, human creative direction and quality control, membership, delivery, and ongoing creative support.

KeedoHub must feel like a **world-class creative partner and outsourced creative department**—not a generic AI dashboard, Canva clone, generic campaign manager, collection of disconnected AI tools, or DIY design editor.

The long-term ambition is a globally scalable platform with meaningful recurring revenue, exceptional customer retention, and professional creative output. KeedoHub must never promise financial outcomes or sacrifice creative quality, security, or data integrity for growth.

### Core Positioning Boundaries

| KeedoHub IS | KeedoHub IS NOT |
|---|---|
| An outsourced creative department & production partner | A DIY design editor or Canva clone |
| Identity-driven creative intelligence + human direction | A collection of disconnected AI prompt tools |
| Personalized release & brand planning tied to real production | A generic project/campaign tracker detached from output |
| One unified Workspace with strict Artist/Brand separation | Separate fragmented apps or exposed internal Studio engines |

---

## 2. Repository Preservation Rules

1. **Stack Preservation:** Preserve the existing **React 19, TypeScript, Vite 6, Express (`server.ts`)** architecture unless a later approved phase establishes a compelling migration need.
2. **Design System Preservation:** Preserve and respect the existing CSS (`src/index.css`), typography (`Space Grotesk`, `Plus Jakarta Sans`, `JetBrains Mono`), 4 curated themes (`keedohub-red`, `flame-gold`, `neon-emerald`, `royal-amethyst`), dark/light mode tokens, and Bento card UI language. Improve incrementally; do not replace with generic dashboard styling.
3. **Anti-Duplication:** Avoid unnecessary rewrites, duplicated navigation, duplicate workflows, parallel domain models, and superficial AI-generated UI.
4. **No Customer DIY Canvas:** Do not introduce customer-facing Canvas or DIY design-editor functionality. KeedoHub produces creative work for customers. Internal production tools may exist only inside Studio/Admin when justified by actual operational requirements.
5. **Two Customer Experiences, One Operations Engine:**
   - **Artist** and **Brand** are the two primary customer experiences, sharing `WorkspaceShell` while maintaining strict data, navigation, and creative separation.
   - **Admin / Studio** (`AdminDashboard`, `ProductionCenter`, internal engines) is the production and operations side—not a third customer product.
6. **Backward Compatibility & Migrations:** Maintain backward compatibility and explicit data migrations whenever modifying persisted data shapes or domain models.
7. **Non-Negotiable Foundations:** Security, privacy, workspace isolation, professional creative quality, accessibility, and responsive behavior are core requirements across every phase.

---

## 3. Product Experience Visions

### 3.1 Artist Product Vision

KeedoHub must understand an artist's identity, genre, audience, story, visual DNA, goals, release history, and approved creative direction.

**Canonical Artist Release Target Journey (to be implemented across Phases 2–6):**

1. **Artist Identity & Creative DNA:** Capture artist identity, sound, story, audience, references, and visual direction.
2. **Release Creation:** Create a single, EP, or album release with title, format, release date, metadata, and goals.
3. **Cover Artwork as Mandatory First Milestone:** Brief, develop, review, and approve the cover artwork as the foundational creative anchor.
4. **Gated Downstream Unlock:** Unlock downstream release planning and production once required artwork approval gates are satisfied.
5. **Personalized Release-Cycle Strategy:** Generate a tailored release-month or release-cycle strategy grounded in the artist's DNA and release goals.
6. **Full Deliverable Suite:** Develop teasers, countdowns, announcements, release-day assets, follow-up content, ads, motion, social variations, EPKs, and other relevant deliverables.
7. **Execution Support:** Provide posting dates, channel recommendations, captions, reminders, and sharing workflows.
8. **Production & QA Loop:** Coordinate AI-assisted + human production, creative QA, customer review/approval, delivery, and permanent Library organization.
9. **Continuous Creative Learning:** Learn from approved work and customer feedback without repeating stale compositions.

### 3.2 Brand Product Vision

KeedoHub must understand each business's identity, industry, audience, offers, products, services, tone, brand story, visual references, logo, typography, and approved color palette.

**Canonical Brand Experience Target (to be implemented across Phases 2–6):**

1. **Brand DNA Source of Truth:** Reliable business identity, visual system, voice/tone, offers, and positioning stored and respected everywhere.
2. **System-Integrated Creative Outputs:** Brand-specific colors, typography, and approved design-system rules applied directly into actual deliverables.
3. **Meaningful Ongoing Creative Planning:** Plan around real business moments—promotions, product/service launches, offers, events, seasonal opportunities, social assets, motion, business documents, presentations, and industry-specific creative.
4. **Distinct Art Direction:** Multiple composition families and art-direction approaches rather than recoloring a single template across customers.
5. **End-to-End Delivery:** Professional production, review, approval, delivery, notifications, and a searchable brand Asset Library.
6. **Industry Awareness on a Unified Platform:** Tailor creative needs by industry while preserving the single KeedoHub platform architecture.

> **Quality Guardrail:** Generic monthly greetings or low-effort holiday graphics do **not** constitute a meaningful Brand creative strategy.

### 3.3 Creative Quality Principle

KeedoHub must produce work that feels **individually art-directed**.

The platform must actively avoid:
- Repeated layouts with only text or color swapped
- Generic AI-looking compositions
- Stock-template sameness
- Unapproved use of brand assets
- Fabricated claims, metrics, or business information
- Delivering unfinished, placeholder, or fake files as production-ready assets

Creative intelligence must progressively account for **identity, audience, purpose, channel, visual hierarchy, composition, art direction, variation, and previous approved output**. AI accelerates research, planning, ideation, copy, organization, and production assistance; human creative direction and quality control remain available and operationally meaningful.

---

## 4. Canonical Product Lifecycle

Subject to Phase 2 codebase validation and architectural consolidation, the intended end-to-end product lifecycle is:

```text
Customer Identity / Creative DNA
   ↓
Need, Release, or Business Moment
   ↓
Creative Strategy and Brief
   ↓
Plan and Deliverables
   ↓
AI-Assisted and Human Production
   ↓
Quality Assurance
   ↓
Customer Review and Approval
   ↓
Delivery and Asset Library
   ↓
Schedule, Share, Notify, and Learn
```

**Rule:** Do not create parallel systems for the same lifecycle without documenting a clear architectural decision in [`ARCHITECTURE_DECISIONS.md`](./ARCHITECTURE_DECISIONS.md).

---

## 5. Master Implementation Phases (Phases 0–10)

### Phase 0 — Product Constitution & Documentation *(Active / Closing in this deliverable)*
- **Objective:** Establish the permanent product constitution, current-state baseline, architecture decisions, phase tracker, and execution governance before modifying application behavior.
- **Deliverables:** Updated `README.md`, `docs/KEEDOHUB_MASTER_PLAN.md`, `docs/PHASE_STATUS.md`, `docs/ARCHITECTURE_DECISIONS.md`, and cross-reference reconciliation in `KEEDOHUB_BLUEPRINT_SPEC.md`.
- **Dependencies:** Repository inspection.
- **Risks:** Documentation drifting from codebase reality if not anchored in inspected files.
- **Out of Scope:** Any code edits, UI changes, schema edits, dependency changes, or runtime behavior modifications.
- **Acceptance Criteria:** Docs accurately describe vision, architecture, current implementation status, setup instructions, and Phase 1 entry point with zero code changes.

### Phase 1 — Security & Production Foundations
- **Objective:** Audit and remediate authentication, authorization, demo access, data exposure, entitlements, persistence configuration, rate limiting, secrets, and production safeguards.
- **Scope & Key Deliverables:**
  - Full audit of `server.ts`, `server/routes.ts`, `server/db.ts`, `server/db/persistence.ts`, `src/context/AuthContext.tsx`, and admin access controls.
  - Remediate or gate `POST /api/auth/demo` and any unauthenticated/privileged fallback paths for production safety.
  - Enforce server-side authorization, workspace isolation checks across every route (including `/api/ai/*` in `server.ts`), and role verification.
  - Audit persistence startup (`PostgresStore` vs `JsonStore`), upload validation/size/path safety, secret handling, CORS/headers, and API rate limiting.
  - Ensure server-side entitlement checks match client capability definitions.
- **Dependencies:** Phase 0 locked.
- **Risks:** Breaking existing dev workflows or legacy client payloads if auth/validation changes aren't tested against active UI flows.
- **Out of Scope:** New Artist/Brand product features, UI redesigns, billing provider rollout (Phase 7), or CI/scale overhaul (Phase 9).
- **Acceptance Criteria:** Security audit report recorded; auth, workspace isolation, demo/admin boundaries, rate limiting, upload safety, and persistence guards verified by tests/checks.

### Phase 2 — Core Architecture & Canonical Workflows
- **Objective:** Audit and consolidate overlapping models, routes, release/request/project/production flows, state transitions, persistence, and migrations while preserving compatibility.
- **Scope & Key Deliverables:**
  - Audit overlapping backend/frontend models: `creative_requests` + `production_jobs` vs `studio_requests` + `studio_quotes` + `studio_projects` + `studio_deliverables`; `campaigns` vs `projects`; `creative_memories` vs `creative_memory_items`; `brand_dna` vs `brand_cores`.
  - Unify canonical state transitions along the single Product Lifecycle (`Need/Release -> Brief -> Plan/Deliverables -> Production -> QA -> Review/Approval -> Delivery -> Library`).
  - Consolidate duplicate `/api/ai/*` routes in `server.ts` and `server/routes.ts`, plus legacy/unused persistence helpers.
  - Implement idempotent data migration utilities for existing JSON/Postgres records.
- **Dependencies:** Phase 1 complete.
- **Risks:** Regressing existing workspace data or breaking persisted JSON/Postgres records without backward-compatible migrations.
- **Out of Scope:** Visual redesign of `WorkspaceShell`, new AI art-direction engines (Phase 5), or payment processing (Phase 7).
- **Acceptance Criteria:** Single canonical request/project/production/delivery flow documented and enforced; legacy records migrate cleanly; typecheck/build/smoke checks pass.

### Phase 3 — Artist Release OS
- **Objective:** Implement a validated cover-first release journey, release planning, creative deliverables, promotional timeline, posting recommendations, reminders, approvals, and library integration.
- **Scope & Key Deliverables:**
  - Artist DNA & identity completeness feeding release briefs.
  - Release creation (Single, EP, Album) with format, release date, metadata, and goals.
  - Mandatory Cover Artwork milestone with brief, production, customer review, and approval gate before unlocking downstream release rollout assets.
  - Personalized release-cycle strategy, deliverable checklist (teasers, countdowns, release-day, follow-up, motion, social, EPK), posting schedule, captions, reminders, sharing, and Library archiving.
- **Dependencies:** Phase 2 canonical workflows.
- **Risks:** Re-introducing legacy DIY tools (`Cover Studio`, `DSP Pitcher`, `Mastering Inspector`) instead of routing through the request/brief/production/approval model.
- **Out of Scope:** Customer-facing DIY cover/lyric editors, standalone DSP pitching tools, or Brand-specific flows (Phase 4).
- **Acceptance Criteria:** End-to-end cover-gated release lifecycle works with Artist workspace isolation, Studio production handoff, approval gates, and Library delivery.

### Phase 4 — Brand Creative Department
- **Objective:** Implement Brand DNA integration, identity-aware creative output, ongoing creative planning, industry-aware needs, promotional workflows, and quality-controlled brand assets.
- **Scope & Key Deliverables:**
  - Brand DNA source of truth (identity, industry, offers/products/services, voice/tone, logo, typography, approved color palette, visual references).
  - Industry-aware creative needs and meaningful business-moment planning (launches, promotions, offers, events, seasonal moments, business documents, presentations).
  - Direct integration of Brand DNA tokens/assets into Studio production briefs, deliverables, and brand Asset Library.
- **Dependencies:** Phase 2 canonical workflows.
- **Risks:** Generic holiday-graphic bloat or cross-contamination with Artist-only views/models.
- **Out of Scope:** Artist release features, DIY Canva-style editor, or full accounting/ERP features.
- **Acceptance Criteria:** Brand workspaces manage Brand DNA, offers, documents, presentations, and meaningful creative plans with strict Brand/Artist separation and Studio delivery.

### Phase 5 — Creative Intelligence & Art Direction
- **Objective:** Improve personalization, creative memory, concept diversity, composition selection, creative direction, anti-repetition controls, and measurable quality review.
- **Scope & Key Deliverables:**
  - Upgrade Creative Memory retrieval and learning from approved/rejected deliverables and feedback.
  - Multi-family art direction & composition selection rules (preventing template sameness and color-swapped clones).
  - Anti-repetition checks, grounded business/artist facts (zero fabricated claims), and structured creative quality rubric before QA/delivery.
- **Dependencies:** Phases 3 and 4 domain signals; Phase 2 consolidated memory model.
- **Risks:** Over-reliance on unvalidated LLM outputs without deterministic guardrails or human direction hooks.
- **Out of Scope:** Exposing uncurated "Ask AI" gimmick chat widgets detached from creative workflows.
- **Acceptance Criteria:** Creative briefs, plans, and internal Studio generation incorporate verified DNA + memory, avoid recent repetition, and pass quality rubric checks.

### Phase 6 — Studio Production Operations
- **Objective:** Establish dependable production orchestration, AI/human handoffs, assignments, briefs, review, revision, QA, approval, delivery, and auditability.
- **Scope & Key Deliverables:**
  - Harden `AdminDashboard` / `ProductionCenter` queue, producer/admin assignment, brief completeness checks, internal production engines, and Audio/Visual QA gates.
  - Versioned deliverable uploads, internal vs. client-visible comments, revision limits per tier, explicit customer approval, and atomic delivery into customer Library.
  - Full audit log trail for every production transition and delivery event.
- **Dependencies:** Phases 1, 2, 3, 4.
- **Risks:** Internal production engines leaking to customer routes or incomplete files reaching customer delivery.
- **Out of Scope:** Customer-facing admin tools or unverified auto-delivery bypassing QA.
- **Acceptance Criteria:** Studio team can triage, produce (AI-assisted + human), QA, send for review, iterate revisions, and deliver verified final files into the customer's Library.

### Phase 7 — Membership & Customer Experience
- **Objective:** Establish authoritative membership tiers, verified payment/entitlement lifecycle, service access, customer profile/identity, and membership value.
- **Scope & Key Deliverables:**
  - Replace self-service demo tier toggling (`MembershipView`) with authoritative server-backed subscription/entitlement state.
  - Integrate verified payment/webhook lifecycle (e.g., Paystack/Stripe per target market, finalized in ADR before implementation), usage credits, revision allowances, storage quotas, and service entitlements.
  - Refine customer profile, workspace settings, onboarding clarity, and tier value communication.
- **Dependencies:** Phases 1, 2, 6.
- **Risks:** Client-side entitlement bypasses or webhook replay/spoofing vulnerabilities.
- **Out of Scope:** Unverified client-only "Try Pro" toggles in production.
- **Acceptance Criteria:** Entitlements are enforced server-side from verified subscription state; upgrades, downgrades, usage limits, and customer profile flows work reliably.

### Phase 8 — Notifications & Connected Workflows
- **Objective:** Implement consent-aware notifications, creative calendars, sharing, reminders, and integrations with secure authorization.
- **Scope & Key Deliverables:**
  - Consent-aware in-app/email/reminder notifications tied to real milestones, approvals, and deadlines.
  - Unified creative calendar & external share links (`SharePanel`) with expiry/access controls.
  - Secure OAuth/token-scoped third-party integrations (`IntegrationsHub` / `serverIntegrationService`) replacing stubbed/placeholder connectors where enabled.
- **Dependencies:** Phases 1, 3, 4, 6.
- **Risks:** Notification spam, leaked share links, or insecure OAuth token storage.
- **Out of Scope:** Unsolicited automated posting without explicit user authorization.
- **Acceptance Criteria:** Notifications, calendar reminders, scoped share links, and authorized integrations operate with explicit user consent and security verification.

### Phase 9 — Quality, Performance & Scale
- **Objective:** Testing, CI, observability, resilience, performance, storage, accessibility, data retention, and scalable operations.
- **Scope & Key Deliverables:**
  - Automated unit, integration, and end-to-end test suite covering auth, workspace isolation, lifecycle transitions, and UI flows.
  - CI pipeline (`lint`, `build`, test gates), structured logging, health/readiness probes, and error tracking.
  - Object/blob storage strategy for uploads/assets (replacing ephemeral container disk reliance), bundle/query optimization, WCAG accessibility pass, and data retention/backup policies.
- **Dependencies:** Phases 1–8 core functionality.
- **Risks:** Ephemeral local disk or large JSON snapshot serialization becoming a bottleneck under real load.
- **Out of Scope:** Feature expansion unrelated to reliability, performance, accessibility, or scale.
- **Acceptance Criteria:** Automated test suite and CI gates pass; relational/object storage scales cleanly; accessibility and performance budgets verified.

### Phase 10 — Launch Readiness
- **Objective:** Cross-system acceptance, security review, billing validation, production deployment checks, operational runbooks, recovery, and release criteria.
- **Scope & Key Deliverables:**
  - Full cross-system acceptance testing across Artist, Brand, and Studio/Admin journeys.
  - Final security penetration/audit checklist, billing/webhook dry runs, environment/secret verification, and PostgreSQL migration verification.
  - Operational runbooks (incident response, backup/restore, rollback procedures) and go/no-go launch sign-off.
- **Dependencies:** Phases 1–9 complete.
- **Risks:** Launching with unverified mock fallbacks, missing backups, or unresolved security findings.
- **Out of Scope:** Post-launch feature backlog items.
- **Acceptance Criteria:** Every mandatory release gate is verified with recorded evidence and signed off for production deployment.

---

## 6. Phase Governance & Execution Protocol

1. **Audit First:** Every phase must begin with a repository audit and explicit acceptance criteria.
2. **Scoped Increments:** Work in small, reviewable increments. Every phase has defined scope, deliverables, dependencies, risks, and out-of-scope items. No unrelated cleanup or scope creep.
3. **Decision Integrity:** Do not silently alter product direction or previously approved decisions. If a codebase discovery requires a roadmap or architecture change, update [`KEEDOHUB_MASTER_PLAN.md`](./KEEDOHUB_MASTER_PLAN.md), [`ARCHITECTURE_DECISIONS.md`](./ARCHITECTURE_DECISIONS.md), and [`PHASE_STATUS.md`](./PHASE_STATUS.md) with rationale before proceeding.
4. **Honest Reporting:** Mark work complete **only** when implementation exists and relevant tests/checks pass. Explicitly distinguish: `Implemented`, `Partially Implemented`, `Planned`, `Blocked`, and `Unverified`.
5. **Verification Truthfulness:** Never claim a test, build, visual inspection, or security check was run unless it actually was executed and observed.
6. **Change Traceability:** Record changed files, migrations, commands, test outcomes, unresolved issues, and rollback considerations in [`PHASE_STATUS.md`](./PHASE_STATUS.md).
7. **Design & Security Discipline:** Preserve the current design system and working functionality. Never treat AI-generated output as automatically correct or production-ready. Prefer security and data integrity over convenience.
