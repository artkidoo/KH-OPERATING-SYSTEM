# KeedoHub Release & Distribution Readiness (Phase 1)

This document details the real architecture, external partner dependencies, required environment variables, webhook contract, and verification status for KeedoHub's Phase 1 Release & Distribution Infrastructure.

## Architecture Overview

KeedoHub uses the canonical `Release` record as the single source of truth across:
- Preflight readiness validation (`server/distribution/releaseReadinessInspector.ts`)
- Distributor-ready provider abstraction (`server/distribution/distributorProvider.ts`)
- Idempotent submission, retry, and webhook ingestion (`server/distribution/distributionService.ts`)
- Public smart links (`/r/:slug`) and release-linked press kits (`/r/:slug/press-kit`)
- Connected music artist accounts & catalog verification (`server/music/*`)
- Post-release intelligence (`server/domain/releaseIntelligence.ts`)
- Admin operations & audit visibility (`/api/admin/distribution/*`)

## External Distributor Blocker (Honest Status)

KeedoHub **does not** ship a fake distributor adapter or simulate store deliveries.

Until an accredited DDEX/API distribution partner (e.g., an aggregator/white-label delivery API) is contracted and implemented as a registered `DistributorProviderAdapter`:
- Preparation snapshots (`POST /api/workspaces/:workspaceId/releases/:releaseId/distribution/prepare`) work end-to-end internally and persist idempotent metadata packages.
- Live submission (`POST /api/workspaces/:workspaceId/releases/:releaseId/distribution/submit`) honestly returns HTTP `503 PROVIDER_NOT_CONFIGURED`, records the operational event, and **never** marks a release as submitted or live.
- Verified streaming metrics (streams, listeners, saves, playlist adds) report `unavailable_no_verified_source` until an authorized analytics API is connected. KeedoHub never mixes smart-link clicks with stream counts.

## Required Server Environment Variables

Define these **server-side only** (never expose to client bundles):

```env
DISTRIBUTOR_PROVIDER=
DISTRIBUTOR_API_BASE_URL=
DISTRIBUTOR_API_KEY=
DISTRIBUTOR_WEBHOOK_SECRET=
DISTRIBUTOR_WEBHOOK_HEADER=x-keedohub-distributor-signature
```

## Partner Requirements to Enable Live Delivery

1. Commercial agreement with an accredited DDEX/API distributor partner supporting programmatic release ingestion and territory/DSP delivery.
2. Partner-issued sandbox & production credentials (`DISTRIBUTOR_API_BASE_URL`, `DISTRIBUTOR_API_KEY`).
3. Asset transfer spec confirmation (how lossless WAV/FLAC masters and 3000×3000 sRGB cover art are pulled via signed expiring URLs or uploaded directly).
4. Webhook signing secret (`DISTRIBUTOR_WEBHOOK_SECRET`) configured for `POST /api/webhooks/distribution/:provider` using HMAC-SHA256 over raw request bytes (`sha256=<hex>` or raw `<hex>`), verified via `crypto.timingSafeEqual`.
5. Replay protection: every webhook event must include a stable unique `externalEventId` so duplicates are safely ignored.

## Clear Separation of Concepts

- **Connected Artist Accounts** (`server/music/*`): OAuth / MusicKit access to Spotify, Apple Music, YouTube Music for identity & catalog lookup.
- **Public Destinations**: Verified or artist-supplied store URLs displayed on `/r/:slug` and `/r/:slug/press-kit`.
- **Smart Links**: KeedoHub-hosted `/r/:slug` landing pages with measured click/view tracking.
- **Distributor Delivery**: Audio/artwork/metadata delivery to stores via an accredited distributor partner (`server/distribution/*`).
- **Campaign & Promo Assets**: Exclusively owned by their parent release; never copied into My Work / Studio Library / Evergreen Content Engine, and never mark a release as distributed.

## Release-Linked Press Kit Privacy Rules

- Sourced strictly from Artist DNA, canonical `Release`, approved release-owned promo assets, and explicitly opted-in contact fields.
- Never includes private master audio URLs, internal storage keys, royalty splits, or unapproved notes/contacts.
- Zero bulk ZIP downloads; approved press assets download individually.
