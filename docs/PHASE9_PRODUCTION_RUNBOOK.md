# KeedoHub Production Operations Runbook (Phase 9)

Last updated: Phase 9 — Quality, Performance & Scale Audit and Hardening.

---

## 1. Runtime Architecture & Known Scaling Boundaries

- **Server Entrypoint:** `server.ts` -> Express API (`server/app.ts` + `server/routes.ts` + `server/billing/billingRoutes.ts`) + Vite dev middleware (dev) or static `dist/` bundle (production).
- **Persistence Modes (`server/db/persistence.ts`):**
  - **PostgreSQL (`DB_ENGINE=postgres` or `DATABASE_URL` configured):** Stores all KeedoHub collections (`ARRAY_COLLECTIONS` + `platform_settings`) inside JSONB tables (`kh_<collection>`) with `workspace_id` B-tree indexes (`idx_kh_<collection>_workspace_id`), PostgreSQL RLS helper policies (`kh_current_user_id()`, `kh_is_workspace_member()`), serialized coalesced async snapshot commits (`PostgresStore.runFlushLoop` + `commitSnapshot`) using parameterized `UNNEST` batch inserts, explicit flush error propagation (`await db.flushPersistence()` -> HTTP `503 PERSISTENCE_WRITE_FAILED` on critical auth/billing/production mutations), and graceful shutdown drain (`await db.shutdown()` drains in-flight and queued snapshots before closing `pool`). Note: standard table-owner/superuser PostgreSQL roles bypass RLS unless queries run as a non-owner role with session auth GUCs, so Express `requireWorkspaceAccess` and workspace-scoped DB lookups are the primary runtime isolation boundary.
  - **Local JSON File (`JsonStore`):** Used automatically in dev/test (`data/keedohub_db.json` or `KEEDOHUB_JSON_DB_PATH`). Uses atomic write-to-temp-file + `fs.renameSync` and tracks `lastWriteError` surfaced through `flushPersistence()`. When `NODE_ENV=production`, `server.ts` fails fast on configuration/persistence errors unless `ALLOW_EPHEMERAL_JSON_FALLBACK=true` is explicitly set for standalone preview containers.
- **Important Horizontal-Scaling Constraint (Current Architecture):**
  - `server/db.ts` (`Database`) maintains an authoritative **in-memory `DatabaseSchema` snapshot** loaded at startup and persisted via `JsonStore` / `PostgresStore.commitSnapshot`.
  - Additionally, the email outbox retry worker (`notificationService.startOutboxWorker`), auth rate limiters (`authRateLimit`), and server AI cooldown guards live in process memory.
  - **Operational Rule:** Deploy as a **single active replica (`minInstances=1, maxInstances=1`)** with persistent volume or Cloud SQL PostgreSQL until distributed storage/locking (`SELECT/INSERT/UPDATE` per-entity SQL queries + Redis/DB rate-limit store) is introduced. Running multiple concurrent replicas against `PostgresStore` will overwrite snapshots between instances.

---

## 2. Health, Readiness & Observability Probes

- **`GET /api/health` (Liveness Probe):**
  - Lightweight `200 OK` JSON response confirming the Express process is alive (`status: "online"`, `version`, `uptimeSeconds`, `requestId`, `aiConfigured`).
- **`GET /api/ready` (Readiness Probe):**
  - Evaluates deep subsystem readiness and returns `200 OK` (`status: "ready"`) or `503 Service Unavailable` (`status: "degraded"`):
    - `checks.productionRequirements`: In `NODE_ENV=production`, requires `persistence.engine === "postgres"` and a durable signing secret (`KEEDOHUB_AUDIO_SIGNING_SECRET` or `SESSION_SECRET`); missing essential production dependencies return `503 degraded`.
    - `checks.persistence`: DB connectivity (`SELECT 1` for PostgreSQL or R/W access check for JSON), latency ms, and safe aggregate counts (`users`, `workspaces`, `activeSessions`, `productionJobs`, `outboxPending`, `outboxFailed`, `outboxDeadLetter`).
    - `checks.audioStorage`: Verifies private master audio storage directory writability and whether a durable signing secret (`KEEDOHUB_AUDIO_SIGNING_SECRET` / `SESSION_SECRET`) is set.
    - `checks.emailDelivery`, `checks.ai`, `checks.billing`: Optional provider configuration booleans/modes and outbox queue stats (unconfigured optional integrations never falsely mark the app unavailable; zero secrets, keys, paths, or PII exposed).
- **Request Correlation & Log Hygiene (`server/app.ts`):**
  - Every response echoes an `X-Request-Id` header (preserving valid inbound caller `X-Request-Id` values or generating a UUID).
  - API request logs (`http_request` JSON lines in production or `KEEDOHUB_HTTP_LOGS=true`) strip/redact `?token=`, `authorization`, `cookie`, `secret`, `password`, and webhook signature fields via `sanitizeRequestPathForLogs` and `sanitizeLogContext`.

---

## 3. Environment Variable Checklist (Production Launch)

Configure all required secrets via platform secret manager (Cloud Run Secrets / KMS / `.env` outside git):

| Variable | Required in Production? | Purpose & Notes |
| --- | --- | --- |
| `NODE_ENV=production` | **Required** | Enables production static serving, CSP `script-src` hash, HSTS (on HTTPS), forbids `ALLOW_DEV_LOGIN=true` / `DISABLE_AUTH=true` / `DB_ENGINE=json`, and enforces fail-fast config validation unless `ALLOW_EPHEMERAL_JSON_FALLBACK=true` is explicitly set for preview mode. |
| `DATABASE_URL` | **Required** | PostgreSQL connection URI. Set `DB_ENGINE=postgres` explicitly to fail fast if omitted. |
| `APP_BASE_URL` | **Required** | Canonical origin (e.g. `https://app.keedohub.com`) for payment callback verification & links. |
| `SESSION_SECRET` | **Required** | Strong (>= 32 char, non-placeholder) server secret for session/token signing stability across restarts. |
| `KEEDOHUB_AUDIO_SIGNING_SECRET` | **Recommended** | Dedicated strong (>= 32 char) HMAC SHA-256 secret for short-lived signed audio URLs (`/api/assets/:id/audio?token=...`). Falls back to `SESSION_SECRET` only when omitted; weak values are rejected in production. |
| `KEEDOHUB_PRIVATE_AUDIO_DIR` | **Recommended** | Persistent mount path (e.g. GCS FUSE / persistent disk) outside public web root for master audio storage. |
| `RESEND_API_KEY` or `SENDGRID_API_KEY` | **Recommended** | Live transactional email delivery (`EMAIL_FROM` should match verified sender domain). |
| `PAYSTACK_SECRET_KEY` / `FLW_SECRET_KEY` + `FLW_SECRET_HASH` | **Required for Paid Billing** | Live payment gateway verification and webhook HMAC validation. |
| `GEMINI_API_KEY` (+ `GEMINI_TEXT_MODEL`) | Optional (AI Features) | Server-side `@google/genai` key; never exposed to browser bundles. |
| `ADMIN_BOOTSTRAP_EMAIL` / `_PASSWORD` | Optional | Initial super admin provisioning (use strong unique credentials and rotate/remove if managed directly). |

---

## 4. Database Migrations & Rollback Safety

- **Migration Runner:** `runDomainMigrations(db)` in `server/db/migrations.ts` executes deterministically on `db.initialize()` and `db.reloadFromActiveStore()`.
- **Current Version:** `v7` (tracks version in `platform_settings.schemaVersion`, all steps idempotent and additive — zero destructive drops or truncations).
- **Backup Before Upgrade / Migration Procedure:**
  1. Take a PostgreSQL snapshot / logical dump:
     ```bash
     pg_dump "$DATABASE_URL" --format=custom --no-owner -f "keedohub_pre_deploy_$(date -u +%Y%m%dT%H%M%SZ).dump"
     ```
  2. Snapshot the private audio storage directory (`$KEEDOHUB_PRIVATE_AUDIO_DIR`) alongside the database dump so `AssetRecord.privateAudio.storageKey` references stay synchronized with object storage.
  3. Deploy new application container (`npm run build && npm start`) -> `db.initialize()` runs schema `CREATE TABLE IF NOT EXISTS` / `CREATE INDEX IF NOT EXISTS` and idempotent domain migrations.
  4. Verify `GET /api/health` (`200`) and `GET /api/ready` (`200`, `checks.persistence.ok === true`, `checks.audioStorage.ok === true`).
  5. **Rollback:** Restore the previous container image; if application schema rollbacks are needed, restore the pre-deploy dump into a scratch/replacement database before cutting traffic over (`pg_restore`).

---

## 5. Outbox Failures, Dead-Letter Recovery & Audio Triage

- **Notification Outbox States (`server/notifications/notificationService.ts`):**
  - `pending` -> queued waiting for dispatch.
  - `processing` -> protected by per-record in-flight mutex (`inFlightOutboxIds`) preventing duplicate concurrent dispatches.
  - `failed` -> transient error (`429`, `5xx`, network/timeout > `EMAIL_FETCH_TIMEOUT_MS`), scheduled with exponential backoff (`nextAttemptAt = 2^attempts * 10s`) and picked up every 30s by `startOutboxWorker`.
  - `dead_letter` -> exhausted `maxAttempts` (`3`) or permanent non-retryable error (invalid recipient, `4xx` rejection). Does not churn retries automatically.
  - `disabled` -> email provider not configured (`unconfigured` mode).
- **Triage & Recovery:**
  - Inspect `GET /api/admin/notifications/health` (requires `super_admin` or `admin`) to view `stats.delivered`, `stats.failed`, `stats.deadLetter`, `stats.pending`, `stats.disabled`, and `workerActive`.
  - Trigger manual retry of `failed` items via `POST /api/admin/notifications/retry` once upstream provider incidents resolve.
  - For `dead_letter` records after fixing a bad recipient or provider outage, update or re-emit the underlying workflow event rather than blindly looping invalid addresses.

---

## 6. Known Deferred Items (Post-Phase 9 Roadmap)

1. Multi-instance horizontal scaling requires per-row PostgreSQL repository queries and externalized rate-limit/lock state (beyond Phase 9 single-instance snapshot store).
2. Private master audio is stored on local/mounted POSIX filesystem (`KEEDOHUB_PRIVATE_AUDIO_DIR`); cloud object storage (GCS/S3 signed streaming adapter) requires credentials and bucket provisioning.
3. Live external provider end-to-end verification (live PostgreSQL, Paystack, Flutterwave, Resend, SendGrid, Gemini API, and headless Playwright browser E2E against a built Chromium runtime) requires provisioning external runtime credentials/binaries in CI or staging.
