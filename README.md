# KEEDOHUB — Artist Career Operating Platform

> **System Architect:** Ojo Abdulkareem — Keedohub Studio  
> *An Artist Career Operating Platform helping independent and emerging musicians build identity, create and release music, develop audiences, manage career objectives, and pursue professional growth.*

---

## Authoritative Documentation

- **[Developer & AI-Agent Guide](AGENTS.md)** — Repository guardrails, Artist-only product rules, 5-destination navigation lock, persistence/security rules, and test commands.
- **[Current Status & Roadmap](docs/PHASE_STATUS.md)** — Authoritative current capability baseline (`v26`), active Artist Career Platform roadmap, and historical Phase 0–14 records.
- **[Architecture Decisions Record (ADR)](docs/ARCHITECTURE_DECISIONS.md)** — Durable engineering decisions, including **ADR-020** (Artist-only platform & non-destructive retirement) and **ADR-021** (Artist Career OS evolution).
- **[Production Deployment & Launch Runbook](docs/PRODUCTION_DEPLOYMENT_RUNBOOK.md)** — Authoritative environment inventory, PostgreSQL `v26` persistence/backup/restore, staging smoke validation, health probes, and rollback checklist.
- **[Integrations Inventory](docs/INTEGRATIONS_INVENTORY.md)** — Factual classification of credential-gated server integrations (Paystack, Flutterwave, Gemini, Resend/SendGrid) vs metadata-only Workspace Hub connectors.
- **[Artist-Only Retirement Record](docs/ARTIST_ONLY_RETIREMENT.md)** — Retired Brand/Business route boundaries (`410`/`404`), non-destructive historical data rules, and remaining code cleanup inventory.
- **[Production Readiness & Restore Checklist](docs/PRODUCTION_READINESS_CHECKLIST.md)** — Operator checklist for database inventory, backup/restore verification, and secret hygiene.
- **Historical Archive Specs (Superseded Wherever Conflicting):** [`docs/KEEDOHUB_MASTER_PLAN.md`](docs/KEEDOHUB_MASTER_PLAN.md) · [`docs/MILESTONE7_RELEASE_LAUNCH_ROOM.md`](docs/MILESTONE7_RELEASE_LAUNCH_ROOM.md) · [`docs/PHASE14_RECOVERY_PROGRESS.md`](docs/PHASE14_RECOVERY_PROGRESS.md) · [`KEEDOHUB_BLUEPRINT_SPEC.md`](KEEDOHUB_BLUEPRINT_SPEC.md)

---

## What Is KeedoHub?

**KeedoHub is an Artist Career Operating Platform.**

Artists establish their sonic and visual identity (**Artist DNA**), produce and approve cover-anchored music releases (**Release Launch Room** & **Artwork Studio**), manage creative requests and studio deliverables, cultivate direct fan relationships, pursue curated playlists/opportunities/collaborations, and track career objectives backed by deterministic **Next Actions** and **Growth Intelligence**.

KeedoHub operates as an integrated career workspace and studio production partner—not:
- A DIY Canva-style design editor
- A generic distributor promising guaranteed streams or automated playlist placements
- A collection of disconnected AI prompt boxes
- A multi-vertical Brand/Business SaaS (customer Brand/Business workflows are permanently retired under **ADR-020**)

---

## Core Architecture & Canonical Workspace

### Five Canonical Member Destinations

Every member workspace renders inside a single `WorkspaceShell` (`src/utils/navigation.ts`, `src/components/workspace/WorkspaceShell.tsx`) with five primary destinations:

1. **Home** (`ArtistHome`, `ArtistCareerJourneyView`, `ArtistPersonalizedFeedView`)
   - Overview dashboard with **Artist Career Map**, persistent career objectives & milestones, **Next Actions** (with persisted *Dismiss*, *Snooze*, *Complete*, and *Reopen* lifecycle), **Growth & Career Attribution** (`linkedReleases`, `attribution`, `unassignedActivity`), active release snapshot, and Culture Pulse.
   - **Career Journey** & **Personalized Feed** tabs providing daily creative momentum, return prompts, and streak/cadence signals even between release cycles.
2. **Creative Dept** (`CreativeDepartmentView`)
   - **Releases & Release Launch Room** (`ReleasesView`, `ReleaseLaunchRoom`, `ReleaseBuilder`, `ReleaseGrowthPlanPanel`): Cover-artwork-first gating, tracklist/private audio attachment, smart-link & public release pages, timeline milestones, content links, artist-entered outcomes, and release-to-career-goal connections.
   - **Artwork Studio** (`ArtistArtworkStudio`): Illustrated artwork briefs, style/composition references, Gemini/algorithmic generation, and master cover export (`server/ai/artistArtworkRoutes.ts`).
   - **Creative Catalog & Content Engine** (`ArtistCreativeCatalogView`, `ArtistContentEngineView`), **Growth Hub** (`ArtistGrowthHubView`: audience intelligence, Fan CRM & public signup/consent capture, discovery playlists, collaborator discovery), **Opportunities** (`ArtistOpportunitiesPanel`), **Career Kits** (`AssetKitsView`), and **Playbooks**.
3. **My Work** (`MyWorkView`)
   - **Requests** (`RequestsView`), **Review & Approvals** (`ClientReviewRoom`), **Projects** (`ProjectsView`), and **Library** (`LibraryView`, including private master audio storage and approved deliverables).
4. **Documents** (`DocumentsHub`)
   - Artist EPKs, bios, press releases, contracts, split/pitch briefs, and governed document generation (`server/domain/documentGovernance.ts`).
5. **Membership** (`MembershipView`)
   - Artist Free & Artist Pro tiers, entitlements, and Paystack/Flutterwave server-verified billing (`server/billing/billingRoutes.ts`).

> **Artist DNA & Settings:** `ArtistProfileView` and workspace/account settings remain directly accessible from profile, onboarding, and shell header/footer controls without expanding top-level navigation.

### Internal Studio & Admin Operations

`AdminDashboard`, `ProductionCenter`, production QA pipelines, Growth/Opportunity/Curator moderation, and internal KeedoHub Brand Room / CMS (`brand_room_*`, `cms_blog_posts`, `portfolio_case_studies`) operate strictly behind admin authentication and role boundaries (`super_admin`, `admin`, `support` read-scoped). Customer-facing DIY studio URLs resolve to `/removed` (`RemovedTools.tsx`).

---

## Technology Stack

| Layer | Technology |
|---|---|
| **Frontend** | React 19 + TypeScript + Vite 6 |
| **Server** | Express.js (`server.ts`, `server/app.ts`, `server/routes.ts`, `server/routes/*`) |
| **Styling** | Tailwind CSS v4 + CSS variable theming (`src/index.css`) |
| **Icons & Export** | `lucide-react`, `jspdf`, `html2canvas`, `canvas-confetti` |
| **AI** | `@google/genai` (server-side only for Creative Brain & Artwork Studio, with deterministic non-AI fallbacks when `GEMINI_API_KEY` is unset) |
| **Persistence** | PostgreSQL (`PostgresStore` via `pg` across `88` array collections + `platform_settings` JSONB `kh_*` tables when `DATABASE_URL` is configured) or isolated local `JsonStore` fallback in dev/test; `server/db/supabase_schema.sql` is an unwired historical SQL file |
| **Audio & Artwork Storage** | Private local/POSIX disk (`KEEDOHUB_PRIVATE_AUDIO_DIR`) with HMAC-signed Byte-Range streaming (`server/audio/audioStorage.ts`) & ImageMagick `convert` optional for raster artwork export |

---

## Repository Structure

```text
KH-OPERATING-SYSTEM/
├── AGENTS.md                        # Developer & AI-agent guardrails
├── README.md                        # Authoritative product overview & setup guide
├── docs/
│   ├── PHASE_STATUS.md              # Current status, active roadmap & historical phase archive
│   ├── ARCHITECTURE_DECISIONS.md    # ADRs (ADR-001 through ADR-021)
│   ├── ARTIST_ONLY_RETIREMENT.md    # Retired Brand/Business boundaries & cleanup tracking
│   ├── INTEGRATIONS_INVENTORY.md    # Core gateways vs metadata-only workspace catalog
│   ├── PRODUCTION_DEPLOYMENT_RUNBOOK.md # Production deployment, v26 schema, backup/restore & smoke flow
│   ├── PRODUCTION_READINESS_CHECKLIST.md# Operator database/secret/provider audit checklist
│   ├── KEEDOHUB_MASTER_PLAN.md      # Historical Phase 0–10 plan (superseded where noted)
│   ├── MILESTONE7_RELEASE_LAUNCH_ROOM.md# Historical Milestone 7 snapshot
│   └── PHASE14_RECOVERY_PROGRESS.md # Historical Phase 14/14.1 acceptance evidence
├── src/
│   ├── components/
│   │   ├── workspace/               # WorkspaceShell, ArtistHome, CreativeDepartmentView, ReleaseLaunchRoom, ArtistArtworkStudio, ArtistGrowthHubView, MyWorkView, DocumentsHub, etc.
│   │   ├── admin/                   # AdminDashboard, Operations/Moderation/CMS/BrandRoom tabs
│   │   ├── culture/                 # Culture Hub, Pulse & Native Promotions
│   │   ├── public/                  # Artist landing, public artist/release/smart-link pages, blog & portfolio
│   │   ├── MembershipView.tsx       # Membership tiers & checkout UI
│   │   └── RemovedTools.tsx         # Explicit wall for retired DIY tools
│   ├── context/                     # AuthContext, WorkspaceContext, CreativeBrainContext, ThemeContext
│   ├── integrations/                # Metadata-only providerRegistry (25 connectors) & client helpers
│   ├── services/                    # Client API client (src/services/api.ts)
│   └── utils/                       # Navigation (5-destination model), SEO & access helpers
├── server/
│   ├── routes.ts                    # Core Express router + retirement guards
│   ├── routes/                      # artistExperienceRoutes, audienceDiscoveryRoutes, careerNetworkRoutes, cultureRoutes, growthEngineRoutes, lifecycleRoutes
│   ├── domain/                      # artistExperienceEngine, artistGrowthEngine, artistGrowthIntelligence, artistReleaseOS, creativeIntelligence, documentGovernance, lifecycleIntelligence, membershipBilling, productionLifecycle, internal CMS/BrandRoom
│   ├── ai/                          # aiRoutes, artistArtworkRoutes, creativeBrainService, illustratedArtworkEngine, geminiClient, memoryRetrievalService, productionOrchestrator
│   ├── billing/                     # Paystack & Flutterwave checkout, verification & webhook routes
│   ├── audio/                       # Private audio & artwork image inspection/storage
│   ├── notifications/               # Outbox worker & Resend/SendGrid email adapter
│   ├── db.ts & server/db/           # Database facade, PostgresStore/JsonStore & v26 domain migrations
│   └── security/ & config/          # Tenant/RBAC guards, rate limits & production config validation
├── tests/                           # 47 Node test suites covering security, migrations, releases, growth intelligence, career attribution & UI boundaries
├── server.ts                        # Express + Vite middleware entrypoint (port 3000)
├── .env.example                     # Documented environment variable placeholders
└── package.json
```

---

## Development Setup

### Prerequisites

- **Node.js 22+** and **npm**
- Optional for production/staging: **PostgreSQL** (`DATABASE_URL`), **ImageMagick `convert`** (raster artwork master exports), and provider keys (`GEMINI_API_KEY`, `PAYSTACK_SECRET_KEY`, `FLW_SECRET_KEY` + `FLW_SECRET_HASH`, `RESEND_API_KEY` / `SENDGRID_API_KEY`).

### Local Setup

```bash
# Install dependencies
npm install

# Optional: copy environment template (boots with local JSON store if DATABASE_URL is unset)
cp .env.example .env

# Start development server (Express API + Vite middleware on http://0.0.0.0:3000)
npm run dev
```

### Build & Verification Commands

| Command | Description |
|---|---|
| `npm run dev` | Start Express + Vite development server on port `3000` |
| `npm run build` | Build Vite frontend (`dist/`) and bundle Express server (`dist/server.cjs`) |
| `npm run start` | Run production server (`node dist/server.cjs`) |
| `npm run lint` | Run TypeScript type checking (`tsc --noEmit`) |
| `npm test` | Run automated Node test suites (`node --import tsx --test tests/*.test.ts`) |

---

## Current Status & Roadmap

KeedoHub operates on schema migration **`v26`** with the full **Artist Career Operating Platform** workflow implemented in code (Artist DNA, Release Launch Room, Artwork Studio, Content Engine, Growth Intelligence, Next Action Lifecycle, Release-to-Career-Goal Attribution, Fan CRM/Public Capture, Discovery Playlists & Opportunities, Career Journey, Personalized Feed, and Membership Billing).

Live external infrastructure provisioning (managed PostgreSQL, persistent POSIX audio volume, live payment/email/Gemini sandbox validation, and staging browser audit) and optional future enhancements are tracked in **[`docs/PHASE_STATUS.md`](docs/PHASE_STATUS.md)** and **[`docs/PRODUCTION_DEPLOYMENT_RUNBOOK.md`](docs/PRODUCTION_DEPLOYMENT_RUNBOOK.md)**.

---

## License

KeedoHub — Artist Career Operating Platform.
