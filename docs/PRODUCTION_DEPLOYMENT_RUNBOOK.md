# KeedoHub Production Deployment, Recovery & Launch Runbook

> **Scope:** Authoritative operational runbook for deploying, configuring, monitoring, backing up, and rolling back the **KeedoHub Artist Career Operating Platform** in production.  
> **Companion Docs:** [`PHASE_STATUS.md`](./PHASE_STATUS.md) · [`ARCHITECTURE_DECISIONS.md`](./ARCHITECTURE_DECISIONS.md) · [`INTEGRATIONS_INVENTORY.md`](./INTEGRATIONS_INVENTORY.md) · [`PRODUCTION_READINESS_CHECKLIST.md`](./PRODUCTION_READINESS_CHECKLIST.md)

---

## 1. Runtime & Build Architecture

- **Runtime:** Node.js `22.x` (`v22.23.5` verified locally).
- **Entrypoint:** `server.ts` -> bundled to `dist/server.cjs` via `npm run build` and executed via `npm run start` (`node dist/server.cjs`).
- **Build Output (`npm run build`):**
  - `vite build`: compiles the React 19 SPA into `dist/index.html` and hashed chunks in `dist/assets/` (client source maps disabled by default).
  - `esbuild server.ts`: bundles the Express server to `dist/server.cjs` + `dist/server.cjs.map`.
  - **Static Security Boundary (`mountProductionStatic` in `server/app.ts`):** Because `server.cjs` and `server.cjs.map` reside inside `dist/`, production middleware explicitly blocks `/server.cjs`, `/server.cjs.map`, any `*.map` file, and dotfiles (`404`) **before** `express.static(distPath)`, sets `Cache-Control: no-cache` on `index.html`, and returns structured JSON `404` for unmatched `/api/*` paths.
- **Reverse Proxy Posture (`TRUST_PROXY`):**
  - `server/app.ts` configures `app.set("trust proxy", resolveTrustProxySetting())` (default `1` single upstream proxy hop).
  - Accurate `req.ip` and `req.protocol` keep IP-keyed rate limiters (`authRateLimit`, `webhookRateLimit`), `admin_audit_logs`, HTTPS detection for `Strict-Transport-Security`, and payment callback URLs accurate behind TLS-terminating reverse proxies (Nginx, Caddy, ALB, Cloud Run, Fly.io, Render, etc.).

### Single-Instance Architecture Constraint (Important)
- `server/db.ts` maintains an **in-memory `DatabaseSchema` snapshot** persisted via coalesced full-snapshot commits in `PostgresStore` (`server/db/persistence.ts`).
- The notification email retry worker (`notificationService.startOutboxWorker`), auth/AI/webhook rate limiters, and AI request guards also run in process memory.
- **Deployment Rule:** Deploy as **1 active replica (`minInstances=1, maxInstances=1`)** with an attached PostgreSQL instance and a mounted persistent volume for `KEEDOHUB_PRIVATE_AUDIO_DIR`. Horizontal multi-replica scaling requires future per-row SQL repositories and Redis/DB distributed locks/rate limits.

---

## 2. Environment Variable Inventory

All environment variables below are catalogued cleanly in `.env.example` (empty placeholders; never commit live secrets).

| Variable | Required in Prod | Secret? | Default / Fallback | Purpose & Validation Rules |
|---|---|---|---|---|
| `NODE_ENV` | **Required** (`production`) | No | `development` | Enables production static serving, CSP SHA-256 `script-src`, HTTPS HSTS, disables signup verification token previews, disables demo auth by default, and forbids `DB_ENGINE=json`. |
| `PORT` | Platform-supplied / `3000` | No | `3000` | HTTP bind port on `0.0.0.0` (validated integer `1..65535`). Ignored if `NGINX_PORT` is set unless `DEFAULT_APP_PORT` is specified. |
| `STRICT_PRODUCTION_VALIDATION` | **Recommended** (`true`) | No | `false` | When `true`, `server.ts` fails fast on startup if `validateProductionConfig()` reports any production errors (missing `DATABASE_URL`, weak/missing signing secret, invalid/missing `APP_BASE_URL`, weak admin bootstrap password, incomplete Flutterwave webhook hash). |
| `DATABASE_URL` | **Required** | **Yes** | Unset | PostgreSQL connection string (`postgres://...`). Required by `DB_ENGINE=postgres` and `/api/ready` (`checks.productionRequirements.durablePersistence`). |
| `DB_ENGINE` | **Recommended** (`postgres`) | No | Auto (`postgres` if `DATABASE_URL` set) | Explicit `DB_ENGINE=postgres` fails fast if `DATABASE_URL` is absent. Explicit `DB_ENGINE=json` is forbidden in `NODE_ENV=production`. |
| `APP_BASE_URL` | **Required** | No | Request host fallback | Canonical HTTPS origin (e.g. `https://app.keedohub.com`) used for verified Paystack/Flutterwave redirect callbacks; must be `https://` in production. |
| `TRUST_PROXY` | Optional | No | `1` | Express `trust proxy` setting (`1`, `2`, `true`, `false`, `loopback`, or CIDR) matching proxy hop count between internet and Node.js. |
| `KEEDOHUB_AUDIO_SIGNING_SECRET` | **Required** (or `SESSION_SECRET`) | **Yes** | Falls back to `SESSION_SECRET` | HMAC-SHA256 signing key (`>= 32` non-placeholder chars) for short-lived private audio stream URLs. **Production never uses ephemeral startup keys** (missing/weak key returns `503` on audio playback/token minting and `503` on `/api/ready`). |
| `SESSION_SECRET` | **Required** | **Yes** | None | Server secret (`>= 32` non-placeholder chars) and signing fallback. Note: opaque session tokens are 32-byte random tokens stored as SHA-256 hashes in DB (`sessions`). |
| `SESSION_TTL_DAYS` | Optional | No | `30` | Session lifetime in days; stale expired sessions are pruned on startup/reload and access. |
| `KEEDOHUB_PRIVATE_AUDIO_DIR` | **Required for Audio Persistence** | No | `./storage/private_audio` | Mount point for private artist master audio uploads (persistent disk / NFS / POSIX volume outside `dist/`). Ephemeral container storage loses uploaded audio across deploys. |
| `KEEDOHUB_COVER_DIR` | Recommended for Persistent Covers | No | `./storage/covers` | Mount point for verified PNG/JPEG/WEBP cover artwork files served safely via `/uploads/covers/*`. |
| `KEEDOHUB_OBJECT_STORAGE_DRIVER` | Optional | No | `filesystem` | Persistent campaign media driver (`filesystem` or `s3_compatible`). |
| `KEEDOHUB_OBJECT_STORAGE_DIR` | Recommended for Durable Media | No | `./storage/covers` | Directory for atomic POSIX campaign media writes, sidecar metadata, and local S3 hydration cache. |
| `KEEDOHUB_ASSET_RETENTION_DAYS` | Optional | No | `30` | Minimum retention period (days) before superseded campaign drafts are pruned. Delivered assets are promoted and preserved. |
| `OBJECT_STORAGE_ENDPOINT` | Required if `s3_compatible` | No | Unset | HTTPS endpoint for S3-compatible object storage (Cloudflare R2, AWS S3, MinIO, Wasabi, GCP Cloud Storage). |
| `OBJECT_STORAGE_BUCKET` | Required if `s3_compatible` | No | Unset | S3 bucket name for off-cluster persistent campaign media replication. |
| `OBJECT_STORAGE_REGION` | Optional | No | `auto` | AWS / S3 region identifier for SigV4 signing. |
| `OBJECT_STORAGE_ACCESS_KEY_ID` | Required if `s3_compatible` | **Yes** | Unset | S3-compatible access key credential. |
| `OBJECT_STORAGE_SECRET_ACCESS_KEY` | Required if `s3_compatible` | **Yes** | Unset | S3-compatible secret access key for AWS SigV4 `AWS4-HMAC-SHA256` request signing. |
| `KEEDOHUB_ARTWORK_STUDIO_DIR` | Recommended for Artwork Studio | No | `./storage/artwork_studio` | Mount point for Artwork Studio generated masters and reference artwork assets. |
| `ALLOW_DEMO_MODE` | Keep unset / `false` | No | `false` in prod | Keep disabled in production. Demo auth never grants `admin`/`super_admin`/`support`. |
| `ADMIN_BOOTSTRAP_EMAIL` | Optional (Initial Seed) | Partial | Unset | Seeds initial `super_admin` on startup when paired with `ADMIN_BOOTSTRAP_PASSWORD`. Remove or rotate after provisioning. |
| `ADMIN_BOOTSTRAP_PASSWORD` | Optional (Initial Seed) | **Yes** | Unset | Must be `>= 12` non-default characters in `NODE_ENV=production` (`server/db.ts` + `validateProductionConfig()`). |
| `ADMIN_BOOTSTRAP_NAME` | Optional | No | `"KeedoHub Operations"` | Display name for initial bootstrapped super admin. |
| `AUTH_RATE_LIMIT_PER_MIN` | Optional | No | `30` | Sliding-window request cap per IP on `/api/auth/*`, `/billing/checkout`, and `/billing/verify`. |
| `FORCE_HSTS` | Optional | No | `false` | Forces `Strict-Transport-Security` header in production even if upstream proxy strips `X-Forwarded-Proto`. |
| `KEEDOHUB_HTTP_LOGS` | Optional | No | `true` in non-test | Enables structured JSON `http_request` logs with `X-Request-Id` and automatic query/header secret redaction. |
| `GEMINI_API_KEY` | Optional (AI Features) | **Yes** | Unset | Server-side `@google/genai` credential. Never bundled into `dist/assets/`. When absent, AI flows use deterministic non-AI fallbacks cleanly. |
| `GEMINI_TEXT_MODEL` | Optional | No | `gemini-2.5-flash` | Overrides server Gemini text model centrally (`server/ai/geminiClient.ts`). |
| `GEMINI_IMAGE_MODEL` | Optional | No | `gemini-2.5-flash-image` | Overrides server Gemini image generation model for Artwork Studio and cover direction (`server/ai/geminiClient.ts`). |
| `RESEND_API_KEY` | Optional (Email Live Mode) | **Yes** | Unset | Enables live email delivery via Resend REST API. |
| `SENDGRID_API_KEY` | Optional (Email Live Mode) | **Yes** | Unset | Enables live email delivery via SendGrid v3 API when `RESEND_API_KEY` is unset. |
| `EMAIL_FROM` | Optional | No | `KeedoHub <no-reply@keedohub.com>` | Verified sender address matching Resend/SendGrid domain SPF/DKIM records. |
| `EMAIL_DELIVERY_MODE` | Optional | No | Auto (`live` / `disabled`) | Set `sandbox` only in non-production/staging testing; keep unset or `disabled` in prod until live keys are configured. |
| `EMAIL_FETCH_TIMEOUT_MS` | Optional | No | `10000` | Bounded `AbortController` timeout (`500..60000` ms) for email provider API requests. |
| `PAYSTACK_SECRET_KEY` | Required for Paystack | **Yes** | Unset | Server secret for Paystack checkout initialization, `/verify`, and HMAC SHA-512 webhook verification (`x-paystack-signature`). |
| `PAYSTACK_PUBLIC_KEY` | Optional | No | Unset | Public key metadata (if needed by client extensions); never required for server verification. |
| `FLW_SECRET_KEY` | Required for Flutterwave | **Yes** | Unset | Server secret for Flutterwave v3 checkout and transaction verification. |
| `FLW_SECRET_HASH` | Required with `FLW_SECRET_KEY` | **Yes** | Unset | Secret hash for Flutterwave `verif-hash` webhook validation. Must be set whenever `FLW_SECRET_KEY` is present in production. |
| `FLW_PUBLIC_KEY` | Optional | No | Unset | Public key metadata (never used for server verification). |
| `CONNECTED_MUSIC_TOKEN_ENCRYPTION_KEY` | Recommended with Connected Music | **Yes** | Unset (falls back in dev only) | 32+ char AES-256-GCM key protecting stored Spotify, Apple Music, and YouTube Music provider tokens. |
| `SPOTIFY_CLIENT_ID` / `SPOTIFY_CLIENT_SECRET` / `SPOTIFY_APP_TIER` | Optional | **Secret** | `personal` | Spotify OAuth 2.0 + PKCE credentials (`personal` enforces `SPOTIFY_PERSONAL_ALLOWLIST_EMAILS`). |
| `APPLE_MUSIC_TEAM_ID` / `APPLE_MUSIC_KEY_ID` / `APPLE_MUSIC_PRIVATE_KEY` | Optional | **Private Key** | Unset | Apple MusicKit ES256 JWT signing configuration for Developer Tokens. |
| `YOUTUBE_CLIENT_ID` / `YOUTUBE_CLIENT_SECRET` | Optional | **Secret** | Unset | Google OAuth 2.0 + YouTube Data API v3 credentials for YouTube Music links & playlists. |
| `KEEDOHUB_JSON_DB_PATH` | Test/Dev Only | No | `./data/keedohub_db.json` | Custom JSON file path for isolated dev/test runs. Forbidden as `DB_ENGINE=json` in production. |

---

## 3. Database Schema, Migrations & Backup / Restore Procedures

### Schema Architecture
- `PostgresStore` (`server/db/persistence.ts`) stores all **`88` array collections** (`ARRAY_COLLECTIONS`) plus **`platform_settings`** (**`89`** `kh_<collection>` JSONB tables) with:
  - Primary key `id TEXT PRIMARY KEY`
  - Workspace index `idx_kh_<collection>_workspace_id` on `workspace_id`
  - Row-Level Security policies (`kh_current_user_id()`, `kh_is_workspace_member()`)
  - Transactional `BEGIN` / `UNNEST` batch inserts (`2000` rows/chunk) / `COMMIT` with `ROLLBACK` on error.
- Note: `server/db/supabase_schema.sql` is a historical relational SQL schema **not wired** to runtime persistence. Do not apply it against the active `PostgresStore` database expecting runtime tables (`kh_*`) to map to it.

### Domain Migrations (`server/db/migrations.ts`)
- Current migration version: **`v26`** (`runDomainMigrations`, deterministic, additive, idempotent; covers `v23` Brand OS retirement marker, `v24` Artist Artwork Studio, `v25` Artist Growth Engine, and `v26` Artist Experience).
- Executes automatically before HTTP traffic starts inside `db.initialize()`.
- Re-running against an already-migrated dataset yields `changed: false` and `appliedSteps: []`.

### Pre-Deploy Backup & Restore Runbook

> **Recovery Targets (Current Single-Instance Postgres + POSIX Volume Architecture):**  
> - **RPO (Recovery Point Objective):** Determined by backup frequency + managed PostgreSQL WAL/PITR (recommended: managed Postgres automated daily snapshots + continuous PITR/WAL archiving, plus hourly/pre-deploy `pg_dump` and daily/pre-deploy audio volume sync).  
> - **RTO (Recovery Time Objective):** Target `< 15 minutes` for container rollback or scratch-DB `pg_restore` + audio volume re-mount (dependent on total DB dump size and `KEEDOHUB_PRIVATE_AUDIO_DIR` volume size).

1. **Pre-Deploy Logical Backup (PostgreSQL + Private Audio):**
   ```bash
   STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
   pg_dump "$DATABASE_URL" --format=custom --no-owner --no-privileges -f "keedohub_backup_${STAMP}.dump"
   tar -czf "keedohub_audio_${STAMP}.tar.gz" -C "$KEEDOHUB_PRIVATE_AUDIO_DIR" .
   ```
2. **Staging Migration Rehearsal (Before Production):**
   - Restore the pre-deploy dump into an isolated staging PostgreSQL database (`pg_restore --clean --if-exists --dbname="$STAGING_DATABASE_URL" keedohub_backup_${STAMP}.dump`).
   - Point staging instance at that DB + staged copy of audio directory and boot `STRICT_PRODUCTION_VALIDATION=true NODE_ENV=production npm run start`.
   - Confirm `GET /api/health` (`200`), `GET /api/ready` (`200`), zero startup errors, and verify core workspace reads + audio playback token flow.
3. **Full Restore Procedure (Disaster Recovery):**
   - Stop active KeedoHub container (`SIGTERM` drains outbox worker and PostgreSQL pool cleanly within 15s).
   - Restore PostgreSQL into a clean target database:
     ```bash
     pg_restore --clean --if-exists --no-owner --no-privileges --dbname="$TARGET_DATABASE_URL" "keedohub_backup_${STAMP}.dump"
     ```
   - Restore `KEEDOHUB_PRIVATE_AUDIO_DIR` from the matching timestamped audio archive so `AssetRecord.storageKey` references resolve cleanly.
   - Re-point `DATABASE_URL` / container and start single-replica instance; verify `GET /api/ready` returns `200` and counts in `checks.persistence.counts` match expectations.
4. **Migration Rollback Limits:**
   - Because `v1`–`v26` domain migrations are additive/non-destructive, rolling back the application container image generally remains compatible with migrated JSONB payloads.
   - If a future code release introduces incompatible data mutations, **do not truncate tables live**; restore the pre-deploy `pg_dump` + audio snapshot to a clean database/volume and redeploy the previous known-good container tag.

---

## 4. Provider Sandbox Verification Guide (Pre-Cutover)

None of the external providers can be verified in offline/credential-free sandboxes. Before opening paid checkout or live transactional email in production, verify each provider in **test/sandbox mode** in staging:

1. **Paystack (Test Mode `sk_test_...`):**
   - Configure `PAYSTACK_SECRET_KEY=sk_test_...` and `APP_BASE_URL=https://staging.example.com`.
   - Confirm `GET /api/membership/catalog` reports `paystack.configured === true` and `mode === "test"`.
   - Execute checkout -> complete Paystack test card flow -> verify `?billingCallback=1` calls `POST /api/workspaces/:id/billing/verify` and upgrades entitlements only after server verification.
   - Configure Paystack Dashboard Webhook URL to `https://staging.example.com/api/webhooks/paystack`; send test `charge.success`, `charge.failed`, and `refund.processed` events and verify `billing_webhook_events` deduplicates replays and updates status cleanly.
2. **Flutterwave (Test Mode `FLWSECK_TEST-...`):**
   - Configure both `FLW_SECRET_KEY` and `FLW_SECRET_HASH`.
   - Point Flutterwave Webhook URL to `https://staging.example.com/api/webhooks/flutterwave` with matching `verif-hash`.
   - Verify test checkout, server `/verify`, invalid `verif-hash` rejection (`401`), and replay idempotency.
3. **Resend / SendGrid Email Delivery:**
   - Verify sender DNS (SPF, DKIM, DMARC) for `EMAIL_FROM` domain.
   - Set `RESEND_API_KEY` (or `SENDGRID_API_KEY`) and remove `EMAIL_DELIVERY_MODE=sandbox`.
   - Trigger `/api/auth/verification/request` and check `GET /api/admin/notifications/health` (`providerReadiness.mode === "live"`, `outbox.delivered` incremented, inbox delivery confirmed).
4. **Google Gemini (`@google/genai`):**
   - Set `GEMINI_API_KEY` (and optional `GEMINI_TEXT_MODEL=gemini-2.5-flash`).
   - Authenticate and run `POST /api/ai/creative-brain` on a staging workspace; confirm model response succeeds and `GEMINI_API_KEY` is never present in `dist/assets/*.js` or client network responses.

---

## 5. Health, Readiness, Observability & Incident Triage

| Endpoint / Signal | Purpose | Expected Healthy Output | Action on Failure |
|---|---|---|---|
| `GET /api/health` | Process liveness probe | `200 OK` `{ status: "online", uptimeSeconds, requestId }` | Restart container if unresponsive; verify `PORT` and fatal boot logs. |
| `GET /api/ready` | Deep readiness probe (LB / deploy gate) | `200 OK` `{ status: "ready", checks.persistence.ok: true, checks.audioStorage.writable: true, checks.audioStorage.durableSigningSecret: true, checks.objectStorage.writable: true }` | **`503 degraded`**: Inspect `checks.productionRequirements` (`durablePersistence`, `durableSigningSecret`), `checks.audioStorage.writable`, and `checks.objectStorage.writable`. Do not route production traffic until `200`. |
| `GET /api/admin/notifications/health` | Outbox & email health (`super_admin`/`admin`) | `workerActive: true`, low `failed`/`deadLetter` | Run `POST /api/admin/notifications/retry` after provider outage recovers; audit `dead_letter` recipients for bounce/domain issues. |
| Structured HTTP Logs | Correlated via `X-Request-Id` header | JSON `http_request` entries (`method`, sanitized `path`, `statusCode`, `durationMs`) | Filter by `requestId` for 5xx/403 spikes; tokens/secrets/passwords are redacted automatically. |

### Alert Thresholds (Recommended Initial Production Monitors)
- **Readiness / Liveness:** `GET /api/ready != 200` for > 60s, or `GET /api/health != 200` for > 30s.
- **5xx Spike:** `statusCode >= 500` > 1% of `/api/*` responses over 5m.
- **Webhook Security:** Spike in `401` on `/api/webhooks/paystack` or `/api/webhooks/flutterwave`, or `429` throttling.
- **Email Outbox Backlog:** `outboxDeadLetter > 0` or `outboxFailed` growing across consecutive 5m checks.
- **Disk Capacity:** `KEEDOHUB_PRIVATE_AUDIO_DIR` volume utilization > 80%.

---

## 6. Staged Production Launch & Rollback Checklist

### Pre-Launch Security & Build Gate
- [ ] Confirm `npm run lint` (`tsc --noEmit`), `npm test`, `npm run build`, and `bun audit` pass cleanly.
- [ ] Confirm `ALLOW_DEMO_MODE` is unset or `false`.
- [ ] Confirm `STRICT_PRODUCTION_VALIDATION=true`, `NODE_ENV=production`, `DB_ENGINE=postgres`, `DATABASE_URL` (with TLS/SSL), and `APP_BASE_URL=https://...` are set in secret manager.
- [ ] Confirm strong `SESSION_SECRET` (`>= 32` chars) and `KEEDOHUB_AUDIO_SIGNING_SECRET` (`>= 32` chars) are provisioned in secret manager (never ephemeral).
- [ ] Confirm persistent disk is mounted at `KEEDOHUB_PRIVATE_AUDIO_DIR` and single-replica scaling (`min=1, max=1`) is enforced.
- [ ] Confirm `ADMIN_BOOTSTRAP_EMAIL` / strong `ADMIN_BOOTSTRAP_PASSWORD` (>= 12 chars) if bootstrapping first `super_admin`, and rotate/unset once seeded.

### Staging Validation & Live Cutover
- [ ] Deploy release candidate to **staging** with live PostgreSQL + sandbox provider keys (`sk_test_`, `FLWSECK_TEST`, verified sandbox email).
- [ ] Verify `GET /api/ready` returns `200`, `GET /server.cjs` and `GET /server.cjs.map` return `404`, and `dist/assets/*.js` loads cleanly with valid CSP headers and HSTS.
- [ ] Run manual Playwright/browser smoke flow in staging: signup -> email verification -> Artist DNA + Career Goal -> Artist release cover gate, Launch Room & private audio upload/Range playback -> creative request + Admin QC & delivery -> retired Brand route `410 LEGACY_WORKSPACE_RETIRED` verification -> Sandbox checkout & webhook confirmation -> `SIGTERM` graceful restart persistence check.
- [ ] Take pre-cutover PostgreSQL `pg_dump` + private audio backup snapshot.
- [ ] Promote release image to **production** (`min=1, max=1`), verify `GET /api/health` & `GET /api/ready` (`200`), and monitor error logs, webhook traffic, and outbox health for 30 minutes.

### Immediate Rollback Plan
1. Stop routing traffic or shift load balancer back to previous verified container image revision.
2. Redeploy the previous container image tag (`min=1, max=1`).
3. If database corruption/incompatible writes occurred during failed release, halt writes (`maintenanceMode` or scale 0), `pg_restore` the pre-cutover `.dump` and matching audio volume archive, restart, and re-verify `GET /api/ready === 200`.

---

## 7. Known Post-Phase 10 Architecture Limitations

1. **Single-Replica Persistence:** `PostgresStore` uses in-memory snapshot state + full transactional `UNNEST` snapshot replacement on save; multi-instance auto-scaling is unsafe until normalized per-row SQL repositories and Redis/DB distributed locks are built.
2. **POSIX Audio & Persistent Campaign Object Storage:** Private master audio uploads reside in `KEEDOHUB_PRIVATE_AUDIO_DIR`. Campaign promotional deliverables (PNG, MP4, contact sheets) use the dual-driver campaign object storage architecture (`server/audio/campaignObjectStorage.ts`) with atomic POSIX writes + transient EBUSY/EIO retries, optional AWS SigV4 S3-compatible bucket replication with automatic cache hydration, private HMAC-signed tokens (`verifyCampaignMediaToken`), and draft vs delivered retention pruning.
3. **Connected Music Integrations (3 Canonical Music Providers):** Spotify, Apple Music, and YouTube Music connectors live in `server/music/*` and `src/integrations/providerRegistry.ts` (25 legacy non-music catalog entries retired). Live external calls are credential-gated (`SPOTIFY_*`, `APPLE_MUSIC_*`, `YOUTUBE_*`); see [`INTEGRATIONS.md`](./INTEGRATIONS.md) and [`INTEGRATIONS_INVENTORY.md`](./INTEGRATIONS_INVENTORY.md).
4. **Live Environment Verification Pending:** PostgreSQL live execution, payment/email/Gemini API live calls, real reverse proxy TLS termination, and headless Chromium E2E against staging must be executed inside the target staging infrastructure where those binaries and credentials exist.
5. **Media Rendering Pipelines & Honest Labeling:** High-resolution PNGs and 1080×1080 promotional packs use ImageMagick (`convert`) with deterministic Node PNG fallbacks. Real MP4 video rendering uses FFmpeg (`libx264` + `aac` with blurred background and cover card motion) conditioned on verified rights and master audio availability; unrendered items remain honestly badged and exported as `storyboard_only`.
6. **Server Crash Recovery:** `db.recoverInterruptedExecutionRuns()` runs automatically on startup and active store reloads, marking any interrupted `running` or `queued` execution runs and `assembling` campaign packages as cleanly `failed` with safe retry messages so the UI never hangs indefinitely.

---

## 8. Cloudflare R2 Private Bucket & Direct Browser Upload CORS

Large release master audio files (> 4 MB binary or > 3.25 MB combined release-creation JSON) bypass Vercel's 4.5 MB request-body cap by uploading directly from the artist's browser to Cloudflare R2 using short-lived AWS SigV4 presigned `PUT` URLs issued by `POST /api/workspaces/:workspaceId/releases/:releaseId/audio/presign`, followed by server-side verification and database attachment via `POST /audio/complete`.

### Bucket Privacy Requirements
- **Keep the R2 bucket strictly private:** Never enable `r2.dev` public bucket access, custom public read domains, or anonymous `s3:GetObject` bucket policies.
- Playback and downloads are mediated exclusively through authenticated KeedoHub endpoints that issue short-lived signed `GET` redirects (`GET /api/audio/:assetId/stream?...`).
- Only `OBJECT_STORAGE_ENDPOINT`, `OBJECT_STORAGE_BUCKET`, `OBJECT_STORAGE_ACCESS_KEY_ID`, `OBJECT_STORAGE_SECRET_ACCESS_KEY`, and `OBJECT_STORAGE_REGION=auto` live in server environment variables; **never** expose R2 credentials in `VITE_*` or client code.

### Required R2 Bucket CORS Policy
Configure the following CORS policy in **Cloudflare Dashboard → R2 → `<bucket>` → Settings → CORS Policy** so browser preflight (`OPTIONS`) and direct binary `PUT` uploads succeed cleanly from your production and preview origins:

```json
[
  {
    "AllowedOrigins": [
      "https://app.keedohub.com",
      "https://*.vercel.app"
    ],
    "AllowedMethods": [
      "PUT",
      "GET",
      "HEAD"
    ],
    "AllowedHeaders": [
      "Content-Type"
    ],
    "ExposeHeaders": [
      "ETag"
    ],
    "MaxAgeSeconds": 3600
  }
]
```

> Replace `"https://app.keedohub.com"` with your exact `APP_BASE_URL` (and restrict `"https://*.vercel.app"` to your exact Vercel staging/preview domain if preferred). Do not use `AllowedOrigins: ["*"]` in production.

