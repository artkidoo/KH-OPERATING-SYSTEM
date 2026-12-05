# KEEDOHUB — The Creative Infrastructure for Artists and Businesses

> **System Architect:** Ojo Abdulkareem — Keedohub Studio  
> *A world-class creative partner and outsourced creative department for artists and businesses.*

---

## Detailed Documentation

- **[Master Plan & Product Constitution](docs/KEEDOHUB_MASTER_PLAN.md)** — Authoritative product vision, Artist/Brand/Studio goals, creative quality principles, canonical lifecycle, preservation rules, and Phases 0–10 roadmap.
- **[Phase Status Tracker](docs/PHASE_STATUS.md)** — Persistent phase tracker with verified implementation evidence, test coverage, and external-environment caveats across Phases 0–10.
- **[Production Deployment & Launch Runbook](docs/PRODUCTION_DEPLOYMENT_RUNBOOK.md)** — Authoritative Phase 10 environment inventory, PostgreSQL backup/restore, staging sandbox verification, observability, and launch/rollback checklist.
- **[Architecture Decisions Record (ADR)](docs/ARCHITECTURE_DECISIONS.md)** — Durable architectural decisions (`ADR-001` through `ADR-016`) and legacy documentation reconciliations.
- **[Integrations Inventory](docs/INTEGRATIONS_INVENTORY.md)** — Factual audit of live credential-gated gateways vs metadata-only workspace connector registries.
- **[Legacy Blueprint Spec (v2.0)](KEEDOHUB_BLUEPRINT_SPEC.md)** — Historical technical specification; superseded wherever it conflicts with `docs/KEEDOHUB_MASTER_PLAN.md` and `docs/ARCHITECTURE_DECISIONS.md`.

---

## What Is KeedoHub?

**KeedoHub is the Creative Infrastructure for Artists and Businesses.**

It is a creative operations and production platform combining creative intelligence, personalized planning, AI-assisted workflows, professional production, human creative direction and quality control, membership, delivery, and ongoing creative support.

KeedoHub operates like an **outsourced creative department**, not:
- A DIY design editor or Canva clone
- A generic AI dashboard or collection of disconnected AI prompt tools
- A generic campaign manager, CRM, ERP, or Office replacement

---

## Core Architecture & Operating Model

### One Workspace, Two Customer Experiences, Internal Studio Operations

```text
                             KEEDOHUB
                                │
             ┌──────────────────┴──────────────────┐
             │                                     │
    CUSTOMER WORKSPACE                   ADMIN / STUDIO OPS
   (Single WorkspaceShell)              (Internal Production)
             │                                     │
      ┌──────┴──────┐                     ┌────────┴────────┐
      │             │                     │                 │
   ARTIST         BRAND               PRODUCTION         CREATIVE &
 EXPERIENCE     EXPERIENCE              QUEUE            AUDIO QA
```

- **Artist & Brand** are the two primary customer experiences inside one shared `WorkspaceShell` (`src/components/workspace/WorkspaceShell.tsx`), isolated at routing, navigation, UI state, API validation, and persistence layers.
- **Admin / Studio** (`AdminDashboard`, `ProductionCenter`, and internal production services) is the internal production and operations side—not a third customer product and not a customer-facing DIY editor.

### Canonical Product Lifecycle (Target End-to-End Model)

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

---

## Customer Experiences (Target & Current State)

### Artist Experience
- **Implemented Today:** Workspace home, `ArtistProfileView`, `ReleasesView` / `ReleaseBuilder`, `AssetKitsView`, `ProjectsView`, `RequestsView`, and workspace-scoped `LibraryView`.
- **Target Evolution (Phases 2–5):** Cover-artwork-first milestone gating (brief, production, review, and approval before unlocking downstream release assets), personalized release-cycle planning (teasers, countdowns, captions, posting recommendations, reminders, sharing), and continuous creative learning without repeating stale compositions.

### Brand Experience
- **Implemented Today:** Workspace home, `BrandProfileView`, `BrandMarketingView` / `BrandKitsView` / `BrandPresentationsView`, `DocumentsHub`, `ProjectsView`, `RequestsView`, and workspace-scoped `LibraryView` (with `BrandGuardNotice` blocking artist-only tools).
- **Target Evolution (Phases 2–5):** Brand DNA token/palette/typography injection directly into deliverables, industry-aware ongoing creative planning around real business moments (launches, offers, promotions, events, seasonal opportunities), and distinct art-direction families instead of recolored templates.

### Studio Operations & Creative Quality
- **Implemented Today:** `AdminDashboard`, `ProductionCenter`, `creative_requests` / `production_jobs` / `studio_*` routes, Creative Memory & Radar services, and `/removed` (`RemovedTools.tsx`) wall for retired DIY tools.
- **Target Evolution (Phases 1–6):** Consolidated single production pipeline (Phase 2), human creative QA gates, anti-repetition art-direction controls (Phase 5), and full production orchestration & auditability (Phase 6).

---

## Technology Stack

| Layer | Technology |
|---|---|
| **Frontend** | React 19 + TypeScript + Vite 6 |
| **Server** | Express.js (`server.ts`, `server/routes.ts`) |
| **Styling** | Tailwind CSS v4 + CSS variable theming (`src/index.css`) |
| **Icons & Motion** | `lucide-react`, `motion` |
| **PDF & Export** | `jspdf`, `html2canvas` |
| **AI** | `@google/genai` (server-side only, with algorithmic fallbacks when unconfigured) |
| **Persistence** | `pg` (`PostgresStore` JSONB snapshot tables when `DATABASE_URL` is configured) or local `JsonStore` (`data/keedohub_db.json`) fallback; `server/db/supabase_schema.sql` also present in repo (unwired) |

---

## Repository Structure

```text
KH-OPERATING-SYSTEM/
├── docs/
│   ├── KEEDOHUB_MASTER_PLAN.md     # Permanent constitution & 10-phase roadmap
│   ├── PHASE_STATUS.md             # Persistent phase tracker & baseline evidence
│   └── ARCHITECTURE_DECISIONS.md   # Durable ADRs & legacy spec reconciliations
├── src/
│   ├── components/
│   │   ├── workspace/              # WorkspaceShell, WorkspaceHome, ProjectsView, ReleasesView, LibraryView, etc.
│   │   ├── artist/                 # ArtistOperatingEnvironment
│   │   ├── brand/                  # BrandProfileView, BrandMarketingView, BrandKitsView, BrandPresentationsView
│   │   ├── admin/                  # AdminDashboard, OpsConsole, production/platform tabs
│   │   ├── RequestsView.tsx        # Creative Requests view
│   │   ├── MembershipView.tsx      # Membership & tier view
│   │   └── RemovedTools.tsx        # Wall for retired customer-facing DIY tools
│   ├── context/                    # AuthContext, WorkspaceContext, CreativeBrainContext, ThemeContext
│   ├── domain/                     # Domain configs, membership capabilities, templates, palettes
│   ├── services/                   # Client API client (src/services/api.ts)
│   └── utils/                      # Navigation & admin access helpers
├── server/
│   ├── routes.ts                   # Main Express /api router
│   ├── db.ts                       # Core in-memory + store-backed Database facade
│   ├── db/                         # persistence.ts (PostgresStore / JsonStore), models.ts, supabase_schema.sql
│   ├── ai/                         # CreativeBrainService, MemoryRetrievalService
│   ├── radar/                      # CreativeRadarService
│   ├── workflow/                   # WorkflowEngine
│   ├── analytics/                  # AnalyticsService
│   ├── command/                    # CommandCenterService
│   └── integrations/               # ServerIntegrationService
├── server.ts                       # Express + Vite middleware entry point (port 3000)
├── .env.example                    # Documented environment variables
└── package.json
```

---

## Development Setup

### Prerequisites

- **Node.js 22+**
- **npm**

### Local Setup

```bash
# Install dependencies
npm install

# Optional: copy environment template and configure keys (app boots with local JSON store if DATABASE_URL is unset)
cp .env.example .env

# Start development server (Express API + Vite middleware on http://0.0.0.0:3000)
npm run dev
```

### Build & Checks

| Command | Description |
|---|---|
| `npm run dev` | Start Express + Vite development server on port `3000` |
| `npm run build` | Build Vite frontend (`dist/`) and bundle Express server (`dist/server.cjs`) |
| `npm run start` | Run production server (`node dist/server.cjs`) |
| `npm run lint` | Run TypeScript type checking (`tsc --noEmit`) |
| `npm test` | Run automated Node test suites across `tests/*.test.ts` |

---

## Roadmap & Current Status

KeedoHub is governed by the **10-Phase Master Plan** ([`docs/KEEDOHUB_MASTER_PLAN.md`](docs/KEEDOHUB_MASTER_PLAN.md)). See [`docs/PHASE_STATUS.md`](docs/PHASE_STATUS.md) and [`docs/PRODUCTION_DEPLOYMENT_RUNBOOK.md`](docs/PRODUCTION_DEPLOYMENT_RUNBOOK.md) for verified implementation evidence and remaining external staging/infrastructure prerequisites.

| Phase | Title | Status |
|---|---|---|
| **Phase 0** | Product Constitution & Documentation | Completed (Documentation Lock) |
| **Phase 1** | Security & Production Foundations | Completed & Locked |
| **Phase 2** | Core Architecture & Canonical Workflows | Completed |
| **Phase 3** | Artist Release OS | Completed |
| **Phase 4** | Brand Creative Department | Completed |
| **Phase 5** | Creative Intelligence & Art Direction | Completed |
| **Phase 6** | Studio Production Operations | Completed |
| **Phase 7** | Membership & Customer Experience | Completed |
| **Phase 8** | Notifications & Connected Workflows | Completed |
| **Phase 9** | Quality, Performance & Scale | Accepted with External-Infra Caveats |
| **Phase 10** | Launch Readiness | Hardened & Accepted with Caveats |
| **Phase 11** | Staging Cutover & Live Infra Verification | Staging Prepared / Blocked for Live Traffic Pending Infra Provisioning |

---

## License

KeedoHub — Creative Infrastructure for Artists and Businesses.
