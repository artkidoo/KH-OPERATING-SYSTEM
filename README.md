# KeedoHub — Artist Career Operating Platform

> **System Architect:** Ojo Abdulkareem — Keedohub Studio  
> *An Artist Career Operating Platform helping independent and emerging musicians build identity, create and release music, develop audiences, manage career objectives, and pursue professional growth.*

---

## 1. What Is KeedoHub?

**KeedoHub is an Artist Career Operating Platform.**

Independent and emerging music artists face severe fragmentation after distributing a song: they need cover art, promotional content, editorial visibility, playlist pitching, curator discovery, direct fan CRM, and a connected system to maintain momentum between releases.

KeedoHub replaces scattered toolsets with a unified artist career workspace and outsourced studio production partner.

### Artist-Only Product Positioning (ADR-020)
- KeedoHub is exclusively for music artists.
- Customer signups, demo sessions, workspace creation, onboarding, and workspace APIs support **Artist** workspaces only.
- Corporate Brand/Business customer verticals are retired. Legacy workspace routes return `410 LEGACY_WORKSPACE_RETIRED` (or `403` for non-members), and admin Brand Catalog controls return `410`.
- KeedoHub's internal platform Brand Room / CMS (`/api/admin/brand-room/*`) belongs strictly to KeedoHub editorial/operations staff, never customer workspaces.

---

## 2. Core Artist Capabilities (RELEASE → CREATE → PROMOTE → DISCOVER → GROW)

1. **Artist DNA & Profile:** Establish sonic identity, genre, bio, visual mood, press highlights, gallery photos, streaming/social links, and public showcase parameters (`ArtistProfileView`, accessible via profile/account triggers).
2. **Releases (`ReleasesView`):** One canonical release experience consolidating cover-artwork-first gating (`ADR-006`), release metadata, tracklist & private audio attachment, smart-link pages (`/r/:slug`), promo rollout packs, readiness checks, and automatic **KH Culture** release announcement publishing when status becomes `released`.
3. **Artist Content Studio (`ArtistContentStudioView`) & Opportunities (`ArtistOpportunitiesPanel`):** Permanent artist content collections, migrated editorial templates, direct 1:1/4:5/9:16 customization & export, studio services, and curated discovery opportunities.
4. **Documents (`DocumentsHub`):** Two clean destinations (**Artist Identity** and **Release Press Kits**) populated directly from Artist DNA and canonical releases, with editorial EPKs, press kits, status-aware workflows, and approved PDF/HTML/Print export.
5. **Membership (`MembershipView`):** Collapsible billing and quota management across **Artist Pro** (`$14.99/mo` / `₦20,000/mo`) and **Artist Premier** (`$24.99/mo` / `₦34,000/mo`) tiers plus separate per-release campaign activation (`$10` / `$15` / `$20` / From `$30`), integrated with Paystack/Flutterwave server-verified checkout.
6. **Home & Career Journey (`ArtistHome`, `ArtistCareerJourneyView`, `ArtistPersonalizedFeedView`):** Dismissible session welcome-back greeting, active release readiness, daily cadence signals, persisted next actions, and grid-first responsive layout.

---

## 3. Main Application Architecture

### Five Canonical Member Destinations (`WorkspaceShell`)
Every member workspace renders inside a single unified workspace shell with 5 primary destinations:
1. **Home** (`ArtistHome`, `ArtistCareerJourneyView`, `ArtistPersonalizedFeedView`, `ArtistCareerMapPanel`): Active release readiness, career objectives, milestones, persistent Next Actions, and culture pulse.
2. **Creative Dept** (`CreativeDepartmentView`): Streamlined into 3 artist destinations — **Releases** (`ReleasesView`), **Artist Content Studio** (`ArtistContentStudioView`), and **Opportunities** (`ArtistOpportunitiesPanel`). Internal production/artwork tooling stays admin-only (`ArtistArtworkAdminPanel`).
3. **My Work** (`MyWorkView`): Creative Requests, Review & Approvals, Projects, and Library (master audio and deliverables).
4. **Documents** (`DocumentsHub`): Artist Identity EPKs & agreements alongside Release Press Kits synced from Artist DNA.
5. **Membership** (`MembershipView`): Artist Pro & Premier tiers, per-release activation pricing, infrastructure usage meters, collapsible billing/history panels, and Paystack/Flutterwave billing.

> **Artist DNA & Settings:** Reachable via profile, onboarding, and shell header/footer triggers without expanding top-level navigation tabs.

---

## 4. Technology Stack

| Layer | Technology |
|---|---|
| **Frontend** | React 19 + TypeScript + Vite 6 + Tailwind CSS v4 (`src/index.css`) |
| **Backend** | Express.js (`server.ts`, `server/app.ts`, `server/routes.ts`, `server/routes/*`) running on Node.js 22+ |
| **Styling & UI** | Tailwind CSS v4, Lucide icons (`lucide-react`), canvas-confetti, html2canvas, jspdf |
| **AI** | `@google/genai` (server-side only for Creative Brain & Artwork Studio, with deterministic non-AI fallbacks when `GEMINI_API_KEY` is unset) |
| **Persistence** | PostgreSQL (`PostgresStore` via `pg` across `99` array collections + `platform_settings` JSONB `kh_*` tables when `DATABASE_URL` is configured) or isolated local `JsonStore` fallback in dev/test; `server/db/supabase_schema.sql` is an unwired historical SQL file |
| **Audio & Artwork Storage** | Private local/POSIX disk (`KEEDOHUB_PRIVATE_AUDIO_DIR`) with HMAC-signed Byte-Range streaming (`server/audio/audioStorage.ts`) & ImageMagick `convert` optional for raster artwork export |

---

## 5. Project Structure

```text
KH-OPERATING-SYSTEM/
├── AGENTS.md                        # Developer & AI-agent guardrails
├── README.md                        # Authoritative product overview & setup guide
├── docs/                            # Structured documentation
│   ├── ARCHITECTURE_DECISIONS.md    # ADRs (ADR-001 through ADR-022)
│   ├── ARTIST_ONLY_RETIREMENT.md    # Retired Brand/Business boundaries & cleanup tracking
│   ├── INTEGRATIONS_INVENTORY.md    # Core gateways vs metadata-only workspace catalog
│   ├── PHASE_STATUS.md              # Current status, active roadmap & historical phase archive
│   ├── PRODUCTION_DEPLOYMENT_RUNBOOK.md # Production deployment, schema, backup/restore & smoke flow
│   └── PRODUCTION_READINESS_CHECKLIST.md# Operator database/secret/provider audit checklist
├── src/
│   ├── components/
│   │   ├── workspace/               # WorkspaceShell, ArtistHome, CreativeDepartmentView, ReleasesView, ArtistContentStudioView, DocumentsHub, etc.
│   │   ├── admin/                   # AdminDashboard, ArtistArtworkAdminPanel, Operations/Moderation/CMS & KH / MARKETING Studio tabs
│   │   ├── culture/                 # Editorial culture cards, thumbnails & pulse
│   │   ├── pages/                   # Artist landing sections, public discovery, documentation, pricing & simplified Culture journal
│   │   └── MembershipView.tsx       # Membership tiers & checkout UI
│   ├── context/                     # AuthContext, WorkspaceContext, CreativeBrainContext, ThemeContext
│   ├── integrations/                # Metadata-only providerRegistry (25 connectors) & client helpers
│   ├── services/                    # Client API service (src/services/api.ts)
│   └── utils/                       # Navigation (5-destination model), SEO & access helpers
├── server/
│   ├── routes.ts                    # Core Express router + retirement guards
│   ├── routes/                      # artistExperienceRoutes, audienceDiscoveryRoutes, careerNetworkRoutes, cultureRoutes, growthEngineRoutes, khMarketingRoutes, lifecycleRoutes
│   ├── domain/                      # artistExperienceEngine, artistGrowthEngine, artistGrowthIntelligence, artistReleaseOS, khMarketingEngine, khMarketingRenderer, documentGovernance, lifecycleIntelligence, membershipBilling, productionLifecycle
│   ├── ai/                          # aiRoutes, artistArtworkRoutes, creativeBrainService, illustratedArtworkEngine, geminiClient, memoryRetrievalService, productionOrchestrator
│   ├── billing/                     # Paystack & Flutterwave checkout, verification & webhook routes
│   ├── audio/                       # Private audio & artwork image inspection/storage
│   ├── notifications/               # Outbox worker & Resend/SendGrid email adapter
│   ├── db.ts & server/db/           # Database facade, PostgresStore/JsonStore & v35 domain migrations
│   └── security/ & config/          # Tenant/RBAC guards, rate limits & production config validation
├── tests/                           # 77 Node test suites covering security, migrations, releases, KH Marketing, growth intelligence, career attribution & UI boundaries
├── server.ts                        # Express + Vite middleware entrypoint (port 3000)
├── .env.example                     # Documented environment variable placeholders
└── package.json
```

---

## 6. Local Development Setup

### Prerequisites
- **Node.js 22+** and **npm**
- Optional for production/staging: **PostgreSQL** (`DATABASE_URL`), **ImageMagick `convert`** (raster artwork master exports), and provider keys (`GEMINI_API_KEY`, `PAYSTACK_SECRET_KEY`, `FLW_SECRET_KEY` + `FLW_SECRET_HASH`, `RESEND_API_KEY` / `SENDGRID_API_KEY`).

### Getting Started
```bash
# 1. Install dependencies
npm install

# 2. Copy environment template (boots with local JSON store if DATABASE_URL is unset)
cp .env.example .env

# 3. Start development server (Express API + Vite middleware on http://0.0.0.0:3000)
npm run dev
```

---

## 7. Required Environment Variables

Key variables from `.env.example`:
- `NODE_ENV`: `development` or `production`.
- `PORT`: HTTP bind port (default `3000`).
- `DATABASE_URL`: PostgreSQL connection string (when `DB_ENGINE=postgres`).
- `APP_BASE_URL`: Canonical HTTPS origin for payment callbacks.
- `SESSION_SECRET`: Server signing secret (>= 32 chars in production).
- `KEEDOHUB_AUDIO_SIGNING_SECRET`: HMAC signing secret for private audio streams (>= 32 chars in production).
- `KEEDOHUB_PRIVATE_AUDIO_DIR`: POSIX directory path for private master audio files.
- `PAYSTACK_SECRET_KEY` / `FLW_SECRET_KEY`: Payment gateway credentials.
- `GEMINI_API_KEY`: Server-side Gemini AI credential.
- `RESEND_API_KEY` / `SENDGRID_API_KEY`: Transactional email credentials.
- `SPOTIFY_CLIENT_ID` / `APPLE_MUSIC_KEY_ID` / `YOUTUBE_CLIENT_ID` & `CONNECTED_MUSIC_TOKEN_ENCRYPTION_KEY`: Optional Connected Music OAuth & MusicKit credentials (see [`docs/INTEGRATIONS.md`](docs/INTEGRATIONS.md)).

---

## 8. Database Setup & Migrations

- Production persistence uses PostgreSQL (`PostgresStore`) across `99` array collections + `platform_settings` (`100` `kh_*` JSONB tables).
- Startup domain migrations (`runDomainMigrations` in `server/db/migrations.ts`, currently at version **`v35`**) execute automatically and idempotently on server startup.
- `JsonStore` (`data/keedohub_db.json`) is strictly a dev/test/unconfigured fallback and remains clean empty baseline in Git.

---

## 9. Testing & Build Commands

| Command | Description |
|---|---|
| `npm run dev` | Start Express + Vite development server on port `3000` |
| `npm run build` | Build Vite frontend (`dist/`) and bundle Express server (`dist/server.cjs`) |
| `npm run start` | Run production server (`node dist/server.cjs`) |
| `npm run lint` | Run TypeScript type checking (`tsc --noEmit`) |
| `npm test` | Run automated Node test suites (`node --import tsx --test tests/*.test.ts`) |

---

## 10. Authentication & Security Overview

- **Tenant Isolation:** Workspace access middleware (`requireAuth`, `requireWorkspaceAccess`, `requireWorkspaceIdentity("artist")`) enforces strict user ownership and workspace membership.
- **Role-Based Access Control (RBAC):** Gated permissions across `owner`, `admin`, `editor`, `member`, `collaborator`, `client`, and `viewer` roles. `support` role users cannot mutate workspaces or bypass tenant membership.
- **Input Validation:** Strict asset URL sanitization (`isSafeAssetUrl`, `validateAssetUrlField`) blocks traversal, SVG/HTML XSS, and metadata host access.
- **Security Headers:** Iframe-safe CSP (`object-src 'none'`, `frame-ancestors 'self' https:`), `nosniff`, `Referrer-Policy`, and conditional HSTS.

---

## 11. External Integration Status

- **Core Gateways (Credential-Gated):** Paystack and Flutterwave membership billing, Google Gemini (`@google/genai`), and Resend/SendGrid transactional email outbox are implemented with honest fallback/sandbox states when unconfigured.
- **Workspace Hub Connectors (25 Entries):** `src/integrations/providerRegistry.ts` operates strictly as a **metadata-only configuration registry** (`supportsAutoSync: false`). Saved links are references only; no live OAuth sync or automated social posting is claimed.

---

## 12. Production Deployment Requirements

- Single-active-replica deployment (`minInstances=1, maxInstances=1`) with an attached PostgreSQL database and mounted persistent POSIX volume for `KEEDOHUB_PRIVATE_AUDIO_DIR`.
- See **[Production Deployment Runbook](docs/PRODUCTION_DEPLOYMENT_RUNBOOK.md)** for complete pre-deploy backups (`pg_dump`), staging rehearsal, health probes (`GET /api/health`, `GET /api/ready`), and staged rollback checklists.

---

## 13. Essential Documentation Links

- **[Developer & AI-Agent Guide](AGENTS.md)**
- **[Current Status & Roadmap](docs/PHASE_STATUS.md)**
- **[Architecture Decisions Record (ADR)](docs/ARCHITECTURE_DECISIONS.md)**
- **[Production Deployment Runbook](docs/PRODUCTION_DEPLOYMENT_RUNBOOK.md)**
- **[Connected Music Architecture & OAuth Setup](docs/INTEGRATIONS.md)**
- **[Integrations Inventory](docs/INTEGRATIONS_INVENTORY.md)**
- **[Artist-Only Retirement Record](docs/ARTIST_ONLY_RETIREMENT.md)**
- **[Production Readiness & Restore Checklist](docs/PRODUCTION_READINESS_CHECKLIST.md)**

---

## License

KeedoHub — Artist Career Operating Platform.
