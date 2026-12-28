import test from "node:test";
import assert from "node:assert";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import type http from "node:http";

const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub_phase9_"));
const tempDbPath = path.join(tempRoot, "keedohub_phase9_db.json");
const tempAudioDir = path.join(tempRoot, "private_audio");
fs.mkdirSync(tempAudioDir, { recursive: true });

process.env.NODE_ENV = "test";
process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;
process.env.KEEDOHUB_PRIVATE_AUDIO_DIR = tempAudioDir;
process.env.KEEDOHUB_AUDIO_SIGNING_SECRET = "phase9_test_audio_secret_0123456789abcdef";

const { JsonStore, PostgresStore, createEmptyDatabase, setActiveStore, resetActiveStore } = await import("../server/db/persistence");
const { db } = await import("../server/db");
const { runDomainMigrations } = await import("../server/db/migrations");
const { createApiApp, sanitizeRequestPathForLogs, sanitizeLogContext } = await import("../server/app");
const { notificationService } = await import("../server/notifications/notificationService");
const { emailDeliveryService } = await import("../server/notifications/emailDeliveryService");
const { getAudioStorageReadiness, storePrivateAudioBuffer } = await import("../server/audio/audioStorage");

let server: http.Server;
let baseUrl = "";

async function apiJson(
  route: string,
  options: { method?: string; token?: string; body?: any; headers?: Record<string, string> } = {}
): Promise<{ status: number; headers: Headers; data: any }> {
  const res = await fetch(`${baseUrl}${route}`, {
    method: options.method || "GET",
    headers: {
      ...(options.body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
      ...(options.headers || {}),
    },
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const text = await res.text();
  let data: any = null;
  try {
    data = JSON.parse(text);
  } catch {
    data = text;
  }
  return { status: res.status, headers: res.headers, data };
}

test.before(async () => {
  setActiveStore(new JsonStore(tempDbPath));
  db.reloadFromActiveStore();

  const app = createApiApp();
  await new Promise<void>((resolve) => {
    server = app.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      if (addr && typeof addr === "object") {
        baseUrl = `http://127.0.0.1:${addr.port}`;
      }
      resolve();
    });
  });
});

test.after(async () => {
  await notificationService.stopOutboxWorker();
  emailDeliveryService.setTestMock(null);
  if (server) {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
  await db.shutdown().catch(() => undefined);
  resetActiveStore();
  try {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  } catch {
    /* ignore cleanup failure */
  }
});

test("KeedoHub Phase 9 — Persistence Durability, Migrations & Session Hygiene", async (t) => {
  await t.test("Atomic JsonStore writes persist cleanly with zero leftover tmp files", () => {
    const storeFile = path.join(tempRoot, "atomic_check.json");
    const store = new JsonStore(storeFile);
    store.initializeSync();
    for (let i = 0; i < 20; i++) {
      const snapshot = store.load();
      snapshot.activity_logs.push({
        id: `act_atomic_${i}`,
        workspaceId: "ws_atomic",
        userId: "usr_atomic",
        userEmail: "atomic@test.com",
        action: "ATOMIC_WRITE_TEST",
        entityType: "system",
        entityId: `e_${i}`,
        details: `Iteration ${i}`,
        createdAt: new Date().toISOString(),
      });
      store.save(snapshot);
    }
    const dirEntries = fs.readdirSync(tempRoot);
    assert.equal(dirEntries.some((name) => name.includes(".tmp")), false);
    const parsed = JSON.parse(fs.readFileSync(storeFile, "utf-8"));
    assert.equal(parsed.activity_logs.length, 20);
  });

  await t.test("Migration v7 idempotency across synthetic populated state", () => {
    const raw = (db as any).data;
    const firstPass = runDomainMigrations(raw);
    const secondPass = runDomainMigrations(raw);
    assert.equal(secondPass.changed, false);
    assert.equal(secondPass.appliedSteps.length, 0);
    assert.ok(firstPass.version >= 7);
  });

  await t.test("Global expired session TTL pruning cleans inactive stale tokens", () => {
    const raw = (db as any).data;
    const expiredHash = crypto.createHash("sha256").update("expired_tok_phase9").digest("hex");
    const validUser = db.createUser("session_hygiene_p9@test.com", "Password123!", "Session User");
    const validSession = db.createSession(validUser.id);
    raw.sessions.push({
      token: expiredHash,
      userId: "usr_inactive_old",
      expiresAt: new Date(Date.now() - 3600_000).toISOString(),
    });
    const pruned = db.pruneExpiredSessions();
    assert.ok(pruned >= 1);
    assert.equal(db.getSession(validSession.token)?.userId, validUser.id);
    assert.equal(db.getSession("expired_tok_phase9"), undefined);
  });
});

test("KeedoHub Phase 9 — High-Volume Pagination, Artist/Search Performance & Benchmarks", async (t) => {
  const client = db.createUser("scale_artist_p9@test.com", "Password123!", "Scale Artist Client");
  const ws = db.createWorkspace(client.id, "Phase 9 Scale Artist Studio", "artist");
  const session = db.createSession(client.id);
  const baselineNotifCount = db.getNotifications(ws.id, client.id, { limit: 1000 }).length;

  // Seed >1,000 realistic synthetic records into isolated workspace
  const nowIso = new Date().toISOString();
  const raw = (db as any).data;
  for (let i = 0; i < 300; i++) {
    raw.assets.push({
      id: `ast_p9_${i}`,
      workspaceId: ws.id,
      name: `Scale Artist Asset ${i}`,
      category: i % 2 === 0 ? "image" : "document",
      url: `/api/assets/placeholder_${i}.png`,
      size: 1024,
      mimeType: "image/png",
      status: "approved",
      tags: ["scale", "artist"],
      createdAt: nowIso,
    });
  }
  for (let i = 0; i < 200; i++) {
    const reqId = `req_p9_${i}`;
    raw.creative_requests.push({
      id: reqId,
      workspaceId: ws.id,
      userId: client.id,
      serviceId: "artist_identity",
      serviceName: "Artist Identity",
      title: `Scale Brief ${i}`,
      briefDetails: `Synthetic launch brief ${i} for performance test.`,
      description: `Synthetic launch brief ${i}`,
      status: "in_progress",
      lifecycleStatus: "IN_PRODUCTION",
      version: 1,
      revisionCount: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    raw.production_jobs.push({
      id: `pjob_p9_${i}`,
      workspaceId: ws.id,
      requestId: reqId,
      userId: client.id,
      customerName: client.fullName,
      customerEmail: client.email,
      identity: "artist",
      serviceId: "artist_identity",
      serviceName: "Artist Identity",
      status: "IN_PRODUCTION",
      version: 1,
      deliverables: [],
      revisions: [],
      approvals: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    });
  }
  for (let i = 0; i < 150; i++) {
    raw.notifications.unshift({
      id: `notif_p9_${i}`,
      workspaceId: ws.id,
      userId: client.id,
      title: `Scale Notification ${i}`,
      message: `Synthetic operational notice #${i}`,
      category: "production",
      severity: "low",
      type: "info",
      read: false,
      createdAt: nowIso,
    });
  }
  for (let i = 0; i < 100; i++) {
    raw.activity_logs.unshift({
      id: `act_p9_${i}`,
      workspaceId: ws.id,
      userId: client.id,
      userEmail: client.email,
      action: "SCALE_ACTION",
      entityType: "asset",
      entityId: `ast_p9_${i}`,
      details: `Activity log ${i}`,
      createdAt: nowIso,
    });
  }
  for (let i = 0; i < 50; i++) {
    raw.milestones.push({
      id: `ms_p9_${i}`,
      workspaceId: ws.id,
      title: `Business Moment ${i}`,
      targetDate: "2027-06-15",
      status: "pending",
      completed: false,
      momentCategory: "campaign",
      createdAt: nowIso,
      updatedAt: nowIso,
    });
  }

  const saveStart = performance.now();
  db.save();
  const saveMs = Math.round((performance.now() - saveStart) * 100) / 100;

  await t.test("Backward-compatible optional pagination on high-volume list routes", async () => {
    const t0 = performance.now();
    const assetsPage = await apiJson(`/api/workspaces/${ws.id}/assets?limit=25&offset=50`, {
      token: session.token,
    });
    const assetsMs = Math.round((performance.now() - t0) * 100) / 100;
    assert.equal(assetsPage.status, 200);
    assert.equal(assetsPage.data.assets.length, 25);
    assert.equal(assetsPage.data.total, 300);
    assert.deepStrictEqual(assetsPage.data.pagination, {
      total: 300,
      limit: 25,
      offset: 50,
      hasMore: true,
    });

    const fullAssets = await apiJson(`/api/workspaces/${ws.id}/assets`, { token: session.token });
    assert.equal(fullAssets.status, 200);
    assert.equal(fullAssets.data.assets.length, 300);

    const notifPage = await apiJson(`/api/workspaces/${ws.id}/notifications?limit=20&offset=10`, {
      token: session.token,
    });
    assert.equal(notifPage.status, 200);
    assert.equal(notifPage.data.notifications.length, 20);
    assert.equal(notifPage.data.total, baselineNotifCount + 150);
    assert.equal(notifPage.data.pagination.hasMore, true);

    const reqPage = await apiJson(`/api/workspaces/${ws.id}/creative-requests?limit=30&offset=0`, {
      token: session.token,
    });
    assert.equal(reqPage.status, 200);
    assert.equal(reqPage.data.requests.length, 30);
    assert.equal(reqPage.data.total, 200);

    const jobPage = await apiJson(`/api/workspaces/${ws.id}/production-jobs?limit=40&offset=160`, {
      token: session.token,
    });
    assert.equal(jobPage.status, 200);
    assert.equal(jobPage.data.jobs.length, 40);
    assert.equal(jobPage.data.pagination.hasMore, false);

    const tArtist = performance.now();
    const artistDna = await apiJson(`/api/workspaces/${ws.id}/artist-dna`, {
      token: session.token,
    });
    const artistDnaMs = Math.round((performance.now() - tArtist) * 100) / 100;
    assert.equal(artistDna.status, 200);
    assert.ok(artistDna.data.artistDNA);

    const tSearch = performance.now();
    const searchRes = await apiJson(`/api/workspaces/${ws.id}/search?q=Scale`, {
      token: session.token,
    });
    const searchMs = Math.round((performance.now() - tSearch) * 100) / 100;
    assert.equal(searchRes.status, 200);
    assert.ok(searchRes.data.results.length > 0);

    console.info(
      `[Phase9 Benchmark] save_1000_records=${saveMs}ms assets_page=${assetsMs}ms artist_dna=${artistDnaMs}ms search=${searchMs}ms`
    );
    assert.ok(saveMs < 1500, `Unexpected slow snapshot save (${saveMs}ms)`);
    assert.ok(assetsMs < 500 && artistDnaMs < 1000 && searchMs < 500);
  });
});

test("KeedoHub Phase 9 — Request Deduplication, Concurrency, Outbox & Timeouts", async (t) => {
  const artist = db.createUser("conc_artist_p9@test.com", "Password123!", "Concurrency Artist");
  const ws = db.createWorkspace(artist.id, "Phase 9 Studio", "artist");
  const session = db.createSession(artist.id);

  await t.test("Creative request creation emits single deduplicated notification (no double card)", async () => {
    const beforeCount = db.getNotifications(ws.id, artist.id, { limit: 100 }).length;
    const created = await apiJson(`/api/workspaces/${ws.id}/creative-requests`, {
      method: "POST",
      token: session.token,
      body: {
        serviceId: "visuals_social",
        serviceName: "Social Rollout Kit",
        title: "Single Dedup Check",
        briefDetails: "Coordinated 9:16 motion social cuts aligned to artist identity.",
      },
    });
    assert.equal(created.status, 201);
    await new Promise((r) => setTimeout(r, 20));
    const afterNotifs = db.getNotifications(ws.id, artist.id, { limit: 100 });
    assert.equal(afterNotifs.length - beforeCount, 1);
  });

  await t.test("Outbox in-flight lock, backoff retry, recovery, and dead-letter exhaustion", async () => {
    let callCount = 0;
    let shouldFail = true;
    emailDeliveryService.setTestMock(async () => {
      callCount++;
      await new Promise((r) => setTimeout(r, 25));
      if (shouldFail) {
        return {
          success: false,
          provider: "sandbox",
          status: "failed",
          error: "Transient 503",
          isRetryable: true,
        };
      }
      return { success: true, provider: "sandbox", status: "simulated", messageId: `msg_${callCount}` };
    });

    const outboxId = `outbox_p9_conc_${Date.now()}`;
    db.addNotificationOutboxRecord({
      id: outboxId,
      workspaceId: ws.id,
      userId: artist.id,
      recipientEmail: "conc@example.com",
      channel: "email",
      eventType: "release.created",
      title: "Outbox Concurrency",
      message: "Body",
      status: "pending",
      attempts: 0,
      maxAttempts: 3,
      idempotencyKey: `idem_conc_${outboxId}`,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    // Trigger 3 concurrent dispatches for same record; mutex guarantees 1 provider call
    await Promise.all([
      notificationService.dispatchOutboxRecord(outboxId),
      notificationService.dispatchOutboxRecord(outboxId),
      notificationService.dispatchOutboxRecord(outboxId),
    ]);
    assert.equal(callCount, 1);
    const failedRec = db.getNotificationOutboxRecordById(outboxId)!;
    assert.equal(failedRec.status, "failed");
    assert.ok(failedRec.nextAttemptAt);

    // Not due yet -> processDueRetries skips cleanly
    const earlyRun = await notificationService.processDueRetries(ws.id, Date.now());
    assert.equal(earlyRun.processed, 0);

    // Advance clock past nextAttemptAt and recover
    shouldFail = false;
    const dueMs = new Date(failedRec.nextAttemptAt!).getTime() + 1000;
    const recoveredRun = await notificationService.processDueRetries(ws.id, dueMs);
    assert.equal(recoveredRun.processed, 1);
    assert.equal(recoveredRun.succeeded, 1);
    assert.equal(db.getNotificationOutboxRecordById(outboxId)?.status, "simulated");

    // Exhausted retries transition cleanly to dead_letter
    emailDeliveryService.setTestMock(async () => ({
      success: false,
      provider: "sandbox",
      status: "failed",
      error: "Permanent bounce 400",
      isRetryable: false,
    }));
    const dlqId = `outbox_p9_dlq_${Date.now()}`;
    db.addNotificationOutboxRecord({
      id: dlqId,
      workspaceId: ws.id,
      userId: artist.id,
      recipientEmail: "bounce@example.com",
      channel: "email",
      eventType: "release.created",
      title: "Outbox DLQ",
      message: "Body",
      status: "pending",
      attempts: 0,
      maxAttempts: 3,
      idempotencyKey: `idem_dlq_${dlqId}`,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    const dlqResult = await notificationService.dispatchOutboxRecord(dlqId);
    assert.equal(dlqResult.status, "dead_letter");
    assert.equal(dlqResult.nextAttemptAt, undefined);
    assert.ok(notificationService.getAdminHealth().stats.deadLetter >= 1);

    emailDeliveryService.setTestMock(null);
  });

  await t.test("Email live fetch honors AbortController timeout bounds", async () => {
    const prevResend = process.env.RESEND_API_KEY;
    const prevFrom = process.env.EMAIL_FROM;
    const prevMode = process.env.EMAIL_DELIVERY_MODE;
    const prevTimeout = process.env.EMAIL_FETCH_TIMEOUT_MS;
    const originalFetch = globalThis.fetch;

    process.env.EMAIL_DELIVERY_MODE = "live";
    process.env.RESEND_API_KEY = "re_test_timeout_dummy";
    process.env.EMAIL_FROM = "KeedoHub <notifications@keedohub.example>";
    process.env.EMAIL_FETCH_TIMEOUT_MS = "500";
    emailDeliveryService.setTestMock(null);

    globalThis.fetch = ((_input: any, init?: RequestInit) =>
      new Promise((_resolve, reject) => {
        const sig = init?.signal;
        if (sig) {
          sig.addEventListener("abort", () => {
            const abortErr = new Error("Aborted");
            abortErr.name = "AbortError";
            reject(abortErr);
          });
        }
      })) as typeof fetch;

    try {
      const res = await emailDeliveryService.sendEmail({
        to: "timeout-check@example.com",
        subject: "Timeout Check",
        text: "Testing abort controller",
      });
      assert.equal(res.success, false);
      assert.equal(res.isRetryable, true);
      assert.ok(res.error?.includes("timed out"));
    } finally {
      globalThis.fetch = originalFetch;
      if (prevResend === undefined) delete process.env.RESEND_API_KEY;
      else process.env.RESEND_API_KEY = prevResend;
      if (prevFrom === undefined) delete process.env.EMAIL_FROM;
      else process.env.EMAIL_FROM = prevFrom;
      if (prevMode === undefined) delete process.env.EMAIL_DELIVERY_MODE;
      else process.env.EMAIL_DELIVERY_MODE = prevMode;
      if (prevTimeout === undefined) delete process.env.EMAIL_FETCH_TIMEOUT_MS;
      else process.env.EMAIL_FETCH_TIMEOUT_MS = prevTimeout;
    }
  });
});

test("KeedoHub Phase 9 — Audio Security, Observability & Log Redaction", async (t) => {
  await t.test("Audio readiness, atomic storage, Range streaming & signed token security", async () => {
    const readiness = getAudioStorageReadiness();
    assert.equal(readiness.ok, true);
    assert.equal(readiness.writable, true);
    assert.equal(readiness.configuredSecret, true);

    const artist = db.createUser("audio_p9@test.com", "Password123!", "Audio P9");
    const ws = db.createWorkspace(artist.id, "Audio Label P9", "artist");
    const session = db.createSession(artist.id);
    const rel = db.createRelease(ws.id, {
      title: "Waveform P9",
      artistName: "Audio P9",
      releaseType: "Single",
      releaseDate: "2027-07-01",
      genre: "Electronic",
      status: "planning",
    });

    // Valid WAV buffer
    const wavBuf = Buffer.concat([Buffer.from("RIFF\x24\x00\x00\x00WAVEfmt "), Buffer.alloc(64, 0x11)]);
    const stored = storePrivateAudioBuffer({
      workspaceId: ws.id,
      releaseId: rel.id,
      ext: ".wav",
      buffer: wavBuf,
    });
    assert.ok(stored.storageKey.endsWith(".wav"));
    assert.equal(
      fs.readdirSync(path.dirname(path.join(tempAudioDir, stored.storageKey))).some((f) => f.includes(".tmp")),
      false
    );

    const uploadRes = await fetch(`${baseUrl}/api/workspaces/${ws.id}/releases/${rel.id}/audio?fileName=master_p9.wav`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${session.token}`,
        "Content-Type": "audio/wav",
      },
      body: wavBuf,
    });
    assert.equal(uploadRes.status, 201);
    const uploaded = (await uploadRes.json()) as any;
    const assetId = uploaded.asset?.id;
    assert.ok(assetId);

    const urlRes = await apiJson(`/api/workspaces/${ws.id}/audio/${assetId}/access-token`, {
      method: "POST",
      token: session.token,
    });
    assert.equal(urlRes.status, 200);
    assert.ok(urlRes.data.streamUrl?.includes("?token="));

    const rangeRes = await fetch(`${baseUrl}${urlRes.data.streamUrl}`, {
      headers: { Range: "bytes=0-15" },
    });
    assert.equal(rangeRes.status, 206);
    assert.equal(rangeRes.headers.get("cache-control"), "private, no-store");
    assert.equal(rangeRes.headers.get("x-content-type-options"), "nosniff");
    const rangeBytes = Buffer.from(await rangeRes.arrayBuffer());
    assert.equal(rangeBytes.length, 16);

    const badRange = await fetch(`${baseUrl}${urlRes.data.streamUrl}`, {
      headers: { Range: "bytes=99999-100000" },
    });
    assert.equal(badRange.status, 416);
  });

  await t.test("X-Request-Id, /api/health, /api/ready & strict token/secret log redaction", async () => {
    const customId = "req_trace_phase9_123";
    const health = await apiJson("/api/health", {
      headers: { "X-Request-Id": customId },
    });
    assert.equal(health.status, 200);
    assert.equal(health.headers.get("x-request-id"), customId);
    assert.equal(health.data.status, "online");

    const ready = await apiJson("/api/ready");
    assert.equal(ready.status, 200);
    assert.equal(ready.data.status, "ready");
    assert.equal(ready.data.checks.persistence.ok, true);
    assert.equal(ready.data.checks.audioStorage.ok, true);
    assert.equal(ready.data.checks.audioStorage.durableSigningSecret, true);
    // Never leak internal filesystem directories or secrets
    const serializedReady = JSON.stringify(ready.data);
    assert.equal(serializedReady.includes("phase9_test_audio_secret"), false);
    assert.equal(serializedReady.includes(tempAudioDir), false);

    // Log redaction checks
    const sanitizedPath = sanitizeRequestPathForLogs(
      "/api/assets/ast_1/audio?token=super_secret_sig&limit=25&code=oauth_code"
    );
    assert.equal(sanitizedPath.includes("super_secret_sig"), false);
    assert.equal(sanitizedPath.includes("oauth_code"), false);
    assert.ok(sanitizedPath.includes("token=%5Bredacted%5D") || sanitizedPath.includes("token=[redacted]"));
    assert.ok(sanitizedPath.includes("limit=25"));

    const sanitizedObj = sanitizeLogContext({
      authorization: "Bearer kdh_sess_secret",
      nested: { secret: "shh", safeField: "ok" },
    });
    assert.equal(sanitizedObj.authorization, "[redacted]");
    assert.equal(sanitizedObj.nested.secret, "[redacted]");
    assert.equal(sanitizedObj.nested.safeField, "ok");
  });
});

test("KeedoHub Phase 9 — Final Safety Audit Checks (SQL Batching, Worker Recovery, Production Ready, Edge Pagination & Audio Revocation)", async (t) => {
  await t.test("PostgresStore isolated SQL-level validation (UNNEST, empty collections, null workspace_id, special chars, duplicate IDs, large chunks & ROLLBACK)", async () => {
    const executedQueries: Array<{ sql: string; params?: any[] }> = [];
    let failOnInsert = false;

    const mockClient = {
      query: async (sql: string, params?: any[]) => {
        executedQueries.push({ sql, params });
        if (failOnInsert && sql.includes("INSERT INTO \"kh_assets\"")) {
          throw new Error("Simulated SQL constraint failure");
        }
        return { rows: [] };
      },
      release: () => undefined,
    };

    const mockPool = {
      connect: async () => mockClient,
      query: async (sql: string) => {
        executedQueries.push({ sql });
        if (
          sql.includes("SELECT id, workspace_id, payload FROM") ||
          sql.includes('SELECT collection, version FROM "kh_sync_state"')
        ) {
          return { rows: [] };
        }
        return { rows: [{ "?column?": 1 }] };
      },
      end: async () => undefined,
    } as any;

    const pgStore = new PostgresStore("", mockPool);
    await pgStore.initialize();

    assert.ok(executedQueries.some((q) => q.sql.includes('CREATE INDEX IF NOT EXISTS "idx_kh_assets_workspace_id"')));
    assert.ok(executedQueries.some((q) => q.sql === "BEGIN"));
    assert.ok(executedQueries.some((q) => q.sql === "COMMIT"));

    // Populate snapshot with: empty collections, null workspaceId, special chars, duplicate IDs, and 2,500 assets (multi-chunk batching)
    executedQueries.length = 0;
    const snap = createEmptyDatabase();
    snap.users.push({
      id: "usr_sql_1",
      email: "sql'o\"connor+test@example.com",
      passwordHash: "hash",
      fullName: "O'Connor — Studio\nLine",
      avatarUrl: "",
      systemRole: "user",
      status: "active",
      createdAt: new Date().toISOString(),
    });
    // Duplicate ID in notifications (should deduplicate cleanly to 1 row)
    snap.notifications.push(
      {
        id: "notif_dup",
        workspaceId: "ws_sql_1",
        title: "First",
        message: "msg1",
        category: "system",
        severity: "low",
        type: "info",
        read: false,
        createdAt: new Date().toISOString(),
      },
      {
        id: "notif_dup",
        workspaceId: "ws_sql_1",
        title: "Duplicate",
        message: "msg2",
        category: "system",
        severity: "low",
        type: "info",
        read: false,
        createdAt: new Date().toISOString(),
      }
    );
    for (let i = 0; i < 2500; i++) {
      snap.assets.push({
        id: `ast_batch_${i}`,
        workspaceId: "ws_sql_1",
        name: `Asset '${i}' — Unicode 🎵`,
        category: "image",
        url: `/api/placeholder/${i}.png`,
        size: 100,
        mimeType: "image/png",
        createdAt: new Date().toISOString(),
      });
    }

    await (pgStore as any).commitSnapshot(JSON.stringify(snap));

    const userInsert = executedQueries.find((q) => q.sql.includes('INSERT INTO "kh_users"'));
    assert.ok(userInsert?.sql.includes("FROM UNNEST($1::text[], $2::text[], $3::text[])"));
    assert.deepStrictEqual(userInsert?.params?.[0], ["usr_sql_1"]);
    assert.deepStrictEqual(userInsert?.params?.[1], [null]); // users have null workspace_id
    assert.ok(userInsert?.params?.[2][0].includes("O'Connor"));

    const notifInsert = executedQueries.find((q) => q.sql.includes('INSERT INTO "kh_notifications"'));
    assert.equal(notifInsert?.params?.[0].length, 1); // duplicate ID deduplicated

    const assetInserts = executedQueries.filter((q) => q.sql.includes('INSERT INTO "kh_assets"'));
    assert.equal(assetInserts.length, 2); // 2500 rows chunked into 2000 + 500
    assert.equal(assetInserts[0].params?.[0].length, 2000);
    assert.equal(assetInserts[1].params?.[0].length, 500);

    // Unchanged empty collections issue neither full-table DELETE nor empty INSERT
    assert.equal(executedQueries.some((q) => q.sql === 'DELETE FROM "kh_releases"'), false);
    assert.equal(executedQueries.some((q) => q.sql.includes('INSERT INTO "kh_releases"')), false);

    // Query error on a dirty row insert triggers ROLLBACK
    executedQueries.length = 0;
    failOnInsert = true;
    snap.assets.push({
      id: "ast_rollback_probe",
      workspaceId: "ws_sql_1",
      name: "Rollback Probe",
      category: "image",
      url: "/api/placeholder/rollback.png",
      size: 100,
      mimeType: "image/png",
      createdAt: new Date().toISOString(),
    });
    await assert.rejects(() => (pgStore as any).commitSnapshot(JSON.stringify(snap)), /Simulated SQL constraint failure/);
    assert.ok(executedQueries.some((q) => q.sql === "ROLLBACK"));
    await pgStore.shutdown();
  });

  await t.test("Notification worker recovers stale 'processing' records and drains cleanly on stop", async () => {
    const staleId = `outbox_stale_${Date.now()}`;
    const staleExhaustedId = `outbox_stale_ex_${Date.now()}`;
    const pastIso = new Date(Date.now() - 300_000).toISOString();

    db.addNotificationOutboxRecord({
      id: staleId,
      workspaceId: "ws_stale_test",
      recipientEmail: "recover@example.com",
      channel: "email",
      eventType: "release.created",
      title: "Recovered",
      message: "Body",
      status: "processing",
      attempts: 1,
      maxAttempts: 3,
      idempotencyKey: `idem_${staleId}`,
      lastAttemptAt: pastIso,
      createdAt: pastIso,
      updatedAt: pastIso,
    });
    db.addNotificationOutboxRecord({
      id: staleExhaustedId,
      workspaceId: "ws_stale_test",
      recipientEmail: "exhausted@example.com",
      channel: "email",
      eventType: "release.created",
      title: "Exhausted",
      message: "Body",
      status: "processing",
      attempts: 3,
      maxAttempts: 3,
      idempotencyKey: `idem_${staleExhaustedId}`,
      lastAttemptAt: pastIso,
      createdAt: pastIso,
      updatedAt: pastIso,
    });

    const recovery = notificationService.recoverStaleProcessingRecords(120_000, Date.now());
    assert.ok(recovery.recovered >= 1);
    assert.ok(recovery.deadLettered >= 1);
    assert.equal(db.getNotificationOutboxRecordById(staleId)?.status, "failed");
    assert.equal(db.getNotificationOutboxRecordById(staleExhaustedId)?.status, "dead_letter");

    await notificationService.stopOutboxWorker();
  });

  await t.test("/api/ready rejects missing essential production dependencies (503) while /api/health stays 200", async () => {
    const prevNodeEnv = process.env.NODE_ENV;
    const prevAudioSecret = process.env.KEEDOHUB_AUDIO_SIGNING_SECRET;
    try {
      process.env.NODE_ENV = "production";
      delete process.env.KEEDOHUB_AUDIO_SIGNING_SECRET;
      const healthProd = await apiJson("/api/health");
      assert.equal(healthProd.status, 200);
      assert.equal(healthProd.data.status, "online");

      const readyProd = await apiJson("/api/ready");
      assert.equal(readyProd.status, 503);
      assert.equal(readyProd.data.status, "degraded");
      assert.equal(readyProd.data.checks.productionRequirements.enforced, true);
      assert.equal(readyProd.data.checks.productionRequirements.durablePersistence, false);
      assert.equal(readyProd.data.checks.productionRequirements.durableSigningSecret, false);
    } finally {
      process.env.NODE_ENV = prevNodeEnv;
      process.env.KEEDOHUB_AUDIO_SIGNING_SECRET = prevAudioSecret;
    }
  });

  await t.test("Pagination edge bounds, >1000 notifications count, cross-workspace isolation & live audio token revocation", async () => {
    const artistUser = db.createUser("audit_artist@test.com", "Password123!", "Audit Artist");
    const artistWs = db.createWorkspace(artistUser.id, "Audit Artist Label", "artist");
    const artistSess = db.createSession(artistUser.id);

    const otherArtist = db.createUser("audit_other_artist@test.com", "Password123!", "Other Artist");
    const otherArtistWs = db.createWorkspace(otherArtist.id, "Other Artist Studio", "artist");
    const otherArtistSess = db.createSession(otherArtist.id);

    // Seed > 1000 notifications in artistWs to confirm uncapped totalCount
    const raw = (db as any).data;
    const nowIso = new Date().toISOString();
    for (let i = 0; i < 1050; i++) {
      raw.notifications.unshift({
        id: `notif_audit_high_${i}`,
        workspaceId: artistWs.id,
        userId: artistUser.id,
        title: `Notice ${i}`,
        message: `Msg ${i}`,
        category: "system",
        severity: "low",
        type: "info",
        read: false,
        createdAt: nowIso,
      });
    }
    db.save();

    // Edge bounds: limit=0, offset=-5, limit=9999
    const edgeZero = await apiJson(`/api/workspaces/${artistWs.id}/notifications?limit=0&offset=-5`, {
      token: artistSess.token,
    });
    assert.equal(edgeZero.status, 200);
    assert.equal(edgeZero.data.pagination.limit, 1);
    assert.equal(edgeZero.data.pagination.offset, 0);
    assert.ok(edgeZero.data.total >= 1050);
    assert.equal(edgeZero.data.pagination.hasMore, true);

    const edgeHigh = await apiJson(`/api/workspaces/${artistWs.id}/notifications?limit=9999&offset=950`, {
      token: artistSess.token,
    });
    assert.equal(edgeHigh.status, 200);
    assert.equal(edgeHigh.data.pagination.limit, 250);
    assert.equal(edgeHigh.data.pagination.hasMore, false);

    // Cross-workspace isolation: another Artist cannot paginate this workspace.
    const crossTenant = await apiJson(`/api/workspaces/${artistWs.id}/notifications?limit=10`, {
      token: otherArtistSess.token,
    });
    assert.equal(crossTenant.status, 403);
    const otherArtistNotifs = await apiJson(`/api/workspaces/${otherArtistWs.id}/notifications?limit=10`, {
      token: otherArtistSess.token,
    });
    assert.equal(otherArtistNotifs.status, 200);
    assert.equal(otherArtistNotifs.data.notifications.some((n: any) => n.workspaceId === artistWs.id), false);

    // Audio playback live authorization revocation: upload WAV, mint token for member, then remove member & verify 403
    const memberUser = db.createUser("audit_member@test.com", "Password123!", "Audit Member");
    db.addWorkspaceMember(artistWs.id, {
      userId: memberUser.id,
      name: memberUser.fullName,
      email: memberUser.email,
      role: "editor",
      status: "active",
    });
    const memberSess = db.createSession(memberUser.id);
    const rel = db.createRelease(artistWs.id, {
      title: "Revocation Check",
      artistName: "Audit Artist",
      releaseType: "Single",
      releaseDate: "2027-08-01",
      genre: "Jazz",
      status: "planning",
    });
    const wavBuf = Buffer.concat([Buffer.from("RIFF\x24\x00\x00\x00WAVEfmt "), Buffer.alloc(64, 0x11)]);
    const upRes = await fetch(`${baseUrl}/api/workspaces/${artistWs.id}/releases/${rel.id}/audio?fileName=rev.wav`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${memberSess.token}`,
        "Content-Type": "audio/wav",
      },
      body: wavBuf,
    });
    assert.equal(upRes.status, 201);
    const upData = (await upRes.json()) as any;
    const tokRes = await apiJson(`/api/workspaces/${artistWs.id}/audio/${upData.asset.id}/access-token`, {
      method: "POST",
      token: memberSess.token,
    });
    assert.equal(tokRes.status, 200);

    // Works before removal
    const streamOk = await fetch(`${baseUrl}${tokRes.data.streamUrl}`);
    assert.equal(streamOk.status, 200);

    // Remove member from workspace -> existing valid signed URL is immediately blocked (403)
    raw.workspace_members = raw.workspace_members.filter(
      (m: any) => !(m.workspaceId === artistWs.id && m.userId === memberUser.id)
    );
    db.save();
    const streamRevoked = await fetch(`${baseUrl}${tokRes.data.streamUrl}`);
    assert.equal(streamRevoked.status, 403);

    // Also verify user suspension revokes an already-minted owner playback token immediately (403)
    const ownerTokRes = await apiJson(`/api/workspaces/${artistWs.id}/audio/${upData.asset.id}/access-token`, {
      method: "POST",
      token: artistSess.token,
    });
    assert.equal(ownerTokRes.status, 200);
    db.updateUserStatus(artistUser.id, "suspended", "Audit check");
    const streamSuspended = await fetch(`${baseUrl}${ownerTokRes.data.streamUrl}`);
    assert.equal(streamSuspended.status, 403);
  });
});

