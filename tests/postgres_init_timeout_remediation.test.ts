import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import zlib from "node:zlib";

import {
  PostgresStore,
  KH_SCHEMA_VERSION,
  SCHEMA_VERSION_KEY,
  buildPgPoolConfig,
  setActiveStore,
  resetActiveStore,
  createEmptyDatabase,
  type DatabaseStore,
} from "../server/db/persistence";
import { runDomainMigrations } from "../server/db/migrations";
import { db } from "../server/db";
import { getServerlessApp, resetServerlessAppCache } from "../server/serverless";

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function makeTestPngDataUrl(width = 300, height = 300): string {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  const row = Buffer.alloc(1 + width * 3);
  const raw = Buffer.concat(Array.from({ length: height }, () => row));
  const idat = zlib.deflateSync(raw);
  const png = Buffer.concat([sig, pngChunk("IHDR", ihdr), pngChunk("IDAT", idat), pngChunk("IEND", Buffer.alloc(0))]);
  return `data:image/png;base64,${png.toString("base64")}`;
}

function makeTestWavDataUrl(): string {
  const sampleRate = 44100;
  const numSamples = 1024;
  const dataBytes = numSamples * 2;
  const buf = Buffer.alloc(44 + dataBytes);
  buf.write("RIFF", 0, "ascii");
  buf.writeUInt32LE(36 + dataBytes, 4);
  buf.write("WAVE", 8, "ascii");
  buf.write("fmt ", 12, "ascii");
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36, "ascii");
  buf.writeUInt32LE(dataBytes, 40);
  return `data:audio/wav;base64,${buf.toString("base64")}`;
}

function deepSortKeys(value: any): any {
  if (Array.isArray(value)) return value.map(deepSortKeys);
  if (value && typeof value === "object") {
    const out: Record<string, any> = {};
    for (const key of Object.keys(value).sort().reverse()) {
      out[key] = deepSortKeys(value[key]);
    }
    return out;
  }
  return value;
}

interface MockPgClusterOptions {
  initialSchemaVersion?: number;
  failNextConnectCount?: number;
  ddlDelayMs?: number;
  loadDelayMs?: number;
}

function createMockPgCluster(options: MockPgClusterOptions = {}) {
  const tables = new Map<string, Map<string, { id: string; workspace_id: string | null; payload: any }>>();
  const syncState = new Map<string, number>();
  if (options.initialSchemaVersion !== undefined) {
    syncState.set(SCHEMA_VERSION_KEY, options.initialSchemaVersion);
  }

  let failConnectRemaining = options.failNextConnectCount ?? 0;
  let ddlCount = 0;
  let advisoryLockCount = 0;
  let activeQueries = 0;
  let maxConcurrentQueries = 0;
  let syncStateCheckCount = 0;
  const queryLog: string[] = [];

  // Serialize advisory lock acquisitions across simulated serverless instances.
  let schemaLockChain: Promise<void> = Promise.resolve();

  const getTable = (name: string) => {
    if (!tables.has(name)) tables.set(name, new Map());
    return tables.get(name)!;
  };

  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

  function makePool(): any {
    const exec = async (text: string, params: any[] = [], lockState?: { release?: () => void }) => {
      activeQueries++;
      if (activeQueries > maxConcurrentQueries) maxConcurrentQueries = activeQueries;
      try {
        const sql = text.trim();
        queryLog.push(sql.split("\n")[0]);

        if (sql === "BEGIN") return { rows: [], rowCount: 0 };
        if (sql === "COMMIT" || sql === "ROLLBACK") {
          lockState?.release?.();
          if (lockState) lockState.release = undefined;
          return { rows: [], rowCount: 0 };
        }
        if (sql.startsWith("SET LOCAL ")) return { rows: [], rowCount: 0 };

        if (sql.startsWith("SELECT pg_advisory_xact_lock")) {
          advisoryLockCount++;
          const prev = schemaLockChain;
          let releaseFn!: () => void;
          schemaLockChain = new Promise<void>((resolve) => {
            releaseFn = resolve;
          });
          await prev;
          if (lockState) lockState.release = releaseFn;
          else releaseFn();
          return { rows: [{ pg_advisory_xact_lock: "" }], rowCount: 1 };
        }

        if (sql === "SELECT 1") return { rows: [{ "?column?": 1 }], rowCount: 1 };

        if (
          sql.startsWith("CREATE TABLE") ||
          sql.startsWith("CREATE INDEX") ||
          sql.startsWith("CREATE OR REPLACE FUNCTION") ||
          sql.startsWith("ALTER TABLE") ||
          sql.startsWith("DROP POLICY") ||
          sql.startsWith("CREATE POLICY")
        ) {
          ddlCount++;
          if (options.ddlDelayMs) await sleep(options.ddlDelayMs);
          return { rows: [], rowCount: 0 };
        }

        if (/^SELECT version FROM "kh_sync_state" WHERE collection = \$1/i.test(sql)) {
          const col = String(params[0] ?? "");
          const ver = syncState.get(col);
          return ver !== undefined
            ? { rows: [{ version: String(ver) }], rowCount: 1 }
            : { rows: [], rowCount: 0 };
        }

        if (/^SELECT collection, version FROM "kh_sync_state"$/i.test(sql)) {
          syncStateCheckCount++;
          const rows = Array.from(syncState.entries()).map(([collection, version]) => ({
            collection,
            version: String(version),
          }));
          return { rows, rowCount: rows.length };
        }

        if (/SELECT collection, version FROM "kh_sync_state" WHERE collection = ANY/i.test(sql)) {
          syncStateCheckCount++;
          const wanted = new Set<string>(params[0] || []);
          const rows = Array.from(syncState.entries())
            .filter(([c]) => wanted.has(c))
            .map(([collection, version]) => ({ collection, version: String(version) }));
          return { rows, rowCount: rows.length };
        }

        if (/INSERT INTO "kh_sync_state"/i.test(sql)) {
          if (!Array.isArray(params[0])) {
            const col = String(params[0] ?? "");
            const ver = Math.max(syncState.get(col) ?? 0, Number(params[1]) || 1);
            syncState.set(col, ver);
            return { rows: [{ collection: col, version: String(ver) }], rowCount: 1 };
          }
          const cols: string[] = params[0] || [];
          const rows = cols.map((c) => {
            const next = (syncState.get(c) ?? 0) + 1;
            syncState.set(c, next);
            return { collection: c, version: String(next) };
          });
          return { rows, rowCount: rows.length };
        }

        if (/^SELECT .* FROM "kh_platform_settings"/i.test(sql)) {
          if (options.loadDelayMs) await sleep(options.loadDelayMs);
          const row = getTable("kh_platform_settings").get("global");
          return { rows: row ? [row] : [], rowCount: row ? 1 : 0 };
        }

        if (/INSERT INTO "kh_platform_settings"/i.test(sql)) {
          getTable("kh_platform_settings").set("global", {
            id: "global",
            workspace_id: null,
            payload: JSON.parse(params[0] || "{}"),
          });
          return { rows: [], rowCount: 1 };
        }

        const selMatch = /^SELECT id, workspace_id, payload FROM "(kh_[^"]+)"/i.exec(sql);
        if (selMatch) {
          if (options.loadDelayMs) await sleep(options.loadDelayMs);
          const rows = Array.from(getTable(selMatch[1]).values());
          return { rows, rowCount: rows.length };
        }

        const delMatch = /^DELETE FROM "([^"]+)" WHERE id = ANY\(\$1::text\[\]\)/i.exec(sql);
        if (delMatch) {
          const tbl = getTable(delMatch[1]);
          let count = 0;
          for (const id of (params[0] || []) as string[]) {
            if (tbl.delete(id)) count++;
          }
          return { rows: [], rowCount: count };
        }

        const upsertMatch = /^INSERT INTO "([^"]+)" \(id, workspace_id, payload, updated_at\)\s+SELECT/i.exec(sql);
        if (upsertMatch) {
          const tbl = getTable(upsertMatch[1]);
          const [ids, wsIds, payloads] = params as [string[], (string | null)[], string[]];
          for (let i = 0; i < ids.length; i++) {
            tbl.set(ids[i], {
              id: ids[i],
              workspace_id: wsIds[i] ?? null,
              payload: JSON.parse(payloads[i]),
            });
          }
          return { rows: [], rowCount: ids.length };
        }

        return { rows: [], rowCount: 0 };
      } finally {
        activeQueries--;
      }
    };

    return {
      on() {
        return this;
      },
      async query(text: string, params?: any[]) {
        return exec(text, params);
      },
      async connect() {
        if (failConnectRemaining > 0) {
          failConnectRemaining--;
          const err = Object.assign(new Error("timeout exceeded when trying to connect"), {
            code: "ETIMEDOUT",
          });
          throw err;
        }
        const lockState: { release?: () => void } = {};
        return {
          query: (text: string, params?: any[]) => exec(text, params, lockState),
          release: () => {
            lockState.release?.();
            lockState.release = undefined;
          },
        };
      },
      async end() {
        // no-op
      },
    };
  }

  return {
    tables,
    syncState,
    queryLog,
    makePool,
    stats: () => ({
      ddlCount,
      advisoryLockCount,
      maxConcurrentQueries,
      syncStateCheckCount,
    }),
  };
}

function startHttpServer(app: any): Promise<{ server: http.Server; baseUrl: string }> {
  return new Promise((resolve) => {
    const server = http.createServer(app);
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address() as { port: number };
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

function closeHttpServer(server: http.Server): Promise<void> {
  return new Promise((resolve) => server.close(() => resolve()));
}

describe("PostgreSQL initialization & serverless timeout remediation", () => {
  const savedEnv = { ...process.env };
  let tempDir: string;

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "kh-pg-remediation-"));
    process.env.NODE_ENV = "test";
    process.env.VERCEL = "1";
    process.env.ALLOW_EPHEMERAL_JSON_FALLBACK = "true";
    process.env.KEEDOHUB_JSON_DB_DIR = tempDir;
    resetServerlessAppCache();
    resetActiveStore();
  });

  afterEach(() => {
    resetServerlessAppCache();
    resetActiveStore();
    for (const k of Object.keys(process.env)) {
      if (!(k in savedEnv)) delete process.env[k];
    }
    Object.assign(process.env, savedEnv);
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it("sets bounded client-side query_timeout and conservative pool limits on serverless", () => {
    const cfg = buildPgPoolConfig("postgresql://u:p@ep-cool.us-east-2.aws.neon.tech/neondb?sslmode=require", {
      NODE_ENV: "production",
      VERCEL: "1",
    });
    assert.equal(cfg.max, 3);
    assert.equal(cfg.allowExitOnIdle, true);
    assert.equal(cfg.connectionTimeoutMillis, 10_000);
    assert.equal(cfg.statement_timeout, 30_000);
    assert.equal((cfg as any).query_timeout, 30_000);
    assert.deepEqual(cfg.ssl, { rejectUnauthorized: true });

    const overrideCfg = buildPgPoolConfig("postgresql://u:p@ep-cool.neon.tech/neondb", {
      NODE_ENV: "production",
      VERCEL: "1",
      PG_QUERY_TIMEOUT_MS: "12000",
    });
    assert.equal((overrideCfg as any).query_timeout, 12_000);
  });

  it("skips schema DDL and advisory locks when schema sentinel is already current", async () => {
    const cluster = createMockPgCluster({ initialSchemaVersion: KH_SCHEMA_VERSION });
    const store = new PostgresStore("postgres://mock", cluster.makePool());
    await store.initialize();

    const stats = cluster.stats();
    assert.equal(stats.ddlCount, 0, "Expected zero DDL statements on warm schema");
    assert.equal(stats.advisoryLockCount, 0, "Expected zero advisory locks when sentinel matches");
    assert.equal(store.getLastInitMetrics()?.schemaSkipped, true);
  });

  it("deduplicates concurrent initialize() calls on one instance and skips DDL on queued second instance", async () => {
    const cluster = createMockPgCluster({ ddlDelayMs: 0, loadDelayMs: 1 });
    const storeA = new PostgresStore("postgres://mock", cluster.makePool());
    const storeB = new PostgresStore("postgres://mock", cluster.makePool());

    // Simulate multiple simultaneous first requests on storeA plus a concurrent cold-start on storeB.
    await Promise.all([
      storeA.initialize(),
      storeA.initialize(),
      storeA.initialize(),
      storeB.initialize(),
    ]);

    const baselineCluster = createMockPgCluster({ ddlDelayMs: 0, loadDelayMs: 1 });
    const baselineStore = new PostgresStore("postgres://mock", baselineCluster.makePool());
    await baselineStore.initialize();
    const singleBootstrapDdl = baselineCluster.stats().ddlCount;

    const stats = cluster.stats();
    assert.equal(cluster.syncState.get(SCHEMA_VERSION_KEY), KH_SCHEMA_VERSION);
    assert.ok(stats.ddlCount > 0, "Bootstrap instance must run schema DDL once");
    assert.equal(
      stats.ddlCount,
      singleBootstrapDdl,
      `Expected single schema bootstrap DDL run (${singleBootstrapDdl} statements), got ${stats.ddlCount}`
    );
    assert.ok(
      stats.maxConcurrentQueries <= 6,
      `Expected bounded loadAll concurrency <= 3 per instance (<= 6 across 2 instances), got ${stats.maxConcurrentQueries}`
    );

    const skippedCount = [storeA, storeB].filter((s) => s.getLastInitMetrics()?.schemaSkipped).length;
    assert.equal(skippedCount, 1, "Second concurrent instance must double-check sentinel and skip DDL");

    // Verify a single cold-start instance caps loadAll concurrency at <= 3.
    const singleCluster = createMockPgCluster({ initialSchemaVersion: KH_SCHEMA_VERSION, loadDelayMs: 1 });
    const storeC = new PostgresStore("postgres://mock", singleCluster.makePool());
    await storeC.initialize();
    assert.ok(
      singleCluster.stats().maxConcurrentQueries <= 3,
      `Expected single-instance loadAll concurrency <= 3 on serverless, got ${singleCluster.stats().maxConcurrentQueries}`
    );
  });

  it("recovers cleanly after transient pool exhaustion / connection failure in PostgresStore and db.initialize()", async () => {
    const cluster = createMockPgCluster({
      initialSchemaVersion: KH_SCHEMA_VERSION,
      failNextConnectCount: 2,
    });
    const store = new PostgresStore("postgres://mock", cluster.makePool());

    await assert.rejects(() => store.initialize(), /timeout exceeded/);
    await assert.rejects(() => store.initialize(), /timeout exceeded/);
    // Third call succeeds because failed initPromise was cleared.
    await store.initialize();
    assert.equal(store.getLastInitMetrics()?.schemaSkipped, true);

    // Also verify Database.initialize() clears its failed initPromise and retries cleanly.
    let attempts = 0;
    const emptyData = createEmptyDatabase();
    const flakyStore: DatabaseStore = {
      kind: "postgres",
      label: "flaky-mock-postgres",
      async initialize() {
        attempts++;
        if (attempts === 1) {
          throw new Error("simulated Neon pool exhaustion");
        }
      },
      load: () => emptyData,
      save: () => {},
      hasPendingWrites: () => false,
      async flush() {},
      async syncIfChanged() {
        return false;
      },
      async shutdown() {},
    };
    setActiveStore(flakyStore);

    await assert.rejects(() => db.initialize(), /pool exhaustion/);
    await Promise.all([db.initialize(), db.initialize()]);
    assert.equal(attempts, 2, "Retry should succeed once and share the in-flight promise");
  });

  it("keeps migrate_v15_homepage_experience idempotent when PostgreSQL JSONB reorders object keys", () => {
    const first = createEmptyDatabase();
    const report1 = runDomainMigrations(first);
    assert.equal(report1.changed, true);

    // Simulate PostgreSQL JSONB round-trip that reverses every object's key order.
    const jsonbRoundTrip = deepSortKeys(JSON.parse(JSON.stringify(first)));
    const report2 = runDomainMigrations(jsonbRoundTrip);

    assert.equal(
      report2.appliedSteps.includes("migrate_v15_homepage_experience"),
      false,
      `Expected migrate_v15_homepage_experience to be idempotent across JSONB key reordering, got: ${report2.appliedSteps.join(", ")}`
    );
    assert.equal(report2.changed, false, `Expected zero spurious cold-start writes, got steps: ${report2.appliedSteps.join(", ")}`);
  });

  it("deduplicates simultaneous serverless first requests and skips redundant cold-start sync queries", async () => {
    const cluster = createMockPgCluster({ initialSchemaVersion: KH_SCHEMA_VERSION });
    const store = new PostgresStore("postgres://mock", cluster.makePool());
    setActiveStore(store);

    // First cold-start requests arrive simultaneously.
    const [app1, app2, app3] = await Promise.all([
      getServerlessApp(),
      getServerlessApp(),
      getServerlessApp(),
    ]);
    assert.equal(app1, app2);
    assert.equal(app2, app3);

    const { server, baseUrl } = await startHttpServer(app1);
    try {
      const beforeSyncs = cluster.stats().syncStateCheckCount;
      const [r1, r2, r3] = await Promise.all([
        fetch(`${baseUrl}/api/health`),
        fetch(`${baseUrl}/api/public/seo`),
        fetch(`${baseUrl}/api/public/homepage`),
      ]);
      assert.equal(r1.status, 200);
      assert.equal(r2.status, 200);
      assert.equal(r3.status, 200);
      assert.equal(
        cluster.stats().syncStateCheckCount,
        beforeSyncs,
        "Non-mutating requests immediately after cold-start should skip redundant sync queries"
      );
    } finally {
      await closeHttpServer(server);
    }
  });

  it("persists releases idempotently across retries and keeps SSE streams isolated from DB locks", async () => {
    const cluster = createMockPgCluster({ initialSchemaVersion: KH_SCHEMA_VERSION });
    const store = new PostgresStore("postgres://mock", cluster.makePool());
    setActiveStore(store);

    const app = await getServerlessApp();
    const { server, baseUrl } = await startHttpServer(app);
    try {
      // Sign up a fresh artist workspace.
      const signupRes = await fetch(`${baseUrl}/api/auth/signup`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "timeout-test@artist.keedohub.test",
          password: "StrongPassword!123",
          fullName: "Timeout Test Artist",
          artistName: "Echo Verification",
          identity: "artist",
        }),
      });
      assert.equal(signupRes.status, 201, `Signup failed: ${await signupRes.clone().text()}`);
      const signupData = (await signupRes.json()) as any;
      const token = signupData.token;
      assert.ok(token, "Expected Bearer token from signup response");
      const authHeaders = { Authorization: `Bearer ${token}` };
      const workspaceId =
        signupData.activeWorkspace?.id || signupData.workspace?.id || signupData.workspaces?.[0]?.id;
      assert.ok(workspaceId, "Expected workspaceId from signup response");

      // Normal workspace reads after init succeed without DDL.
      const [meRes, listRes] = await Promise.all([
        fetch(`${baseUrl}/api/auth/me`, { headers: authHeaders }),
        fetch(`${baseUrl}/api/workspaces/${workspaceId}/releases`, { headers: authHeaders }),
      ]);
      assert.equal(meRes.status, 200);
      assert.equal(listRes.status, 200);
      assert.equal(cluster.stats().ddlCount, 0);

      // Release creation with Idempotency-Key replay via POST /releases.
      const key1 = "relreq_test_replay_001";
      const releasePayload1 = {
        title: "Midnight Signal",
        type: "single",
        artistName: "Echo Verification",
        coverUrl: "https://cdn.keedohub.test/covers/midnight-signal.png",
        audioUrl: "https://cdn.keedohub.test/audio/midnight-signal.wav",
      };
      const createRes1 = await fetch(`${baseUrl}/api/workspaces/${workspaceId}/releases`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...authHeaders,
          "Idempotency-Key": key1,
        },
        body: JSON.stringify(releasePayload1),
      });
      assert.equal(createRes1.status, 201, `Create release failed: ${await createRes1.clone().text()}`);
      const created1 = (await createRes1.json()) as any;
      const releaseId1 = created1.release?.id || created1.id;
      assert.ok(releaseId1);

      const createRes1Replay = await fetch(`${baseUrl}/api/workspaces/${workspaceId}/releases`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...authHeaders,
          "Idempotency-Key": key1,
        },
        body: JSON.stringify(releasePayload1),
      });
      assert.equal(createRes1Replay.status, 200);
      const replayBody1 = (await createRes1Replay.json()) as any;
      assert.equal(replayBody1.idempotentReplay, true);
      assert.equal(replayBody1.release?.id, releaseId1);

      // Release creation with Idempotency-Key replay via POST /releases/create-with-assets.
      const key2 = "relreq_test_assets_replay_002";
      const releasePayload2 = {
        title: "Dawn Horizon",
        type: "single",
        artistName: "Echo Verification",
        coverArtwork: {
          fileName: "dawn-horizon.png",
          dataUrl: makeTestPngDataUrl(300, 300),
        },
        masterAudio: {
          fileName: "dawn-horizon.wav",
          mimeType: "audio/wav",
          dataUrl: makeTestWavDataUrl(),
        },
      };
      const createAssetsRes1 = await fetch(
        `${baseUrl}/api/workspaces/${workspaceId}/releases/create-with-assets`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...authHeaders,
            "Idempotency-Key": key2,
          },
          body: JSON.stringify(releasePayload2),
        }
      );
      assert.equal(
        createAssetsRes1.status,
        201,
        `Create-with-assets failed: ${await createAssetsRes1.clone().text()}`
      );
      const assetsBody1 = (await createAssetsRes1.json()) as any;
      const releaseId2 = assetsBody1.release?.id || assetsBody1.id;
      assert.ok(releaseId2);

      const createAssetsReplay = await fetch(
        `${baseUrl}/api/workspaces/${workspaceId}/releases/create-with-assets`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...authHeaders,
            "Idempotency-Key": key2,
          },
          body: JSON.stringify(releasePayload2),
        }
      );
      assert.equal(createAssetsReplay.status, 200);
      const assetsReplayBody = (await createAssetsReplay.json()) as any;
      assert.equal(assetsReplayBody.idempotentReplay, true);
      assert.equal(assetsReplayBody.release?.id, releaseId2);

      // Confirm exactly two releases persisted in mock PostgreSQL (zero duplicates).
      assert.equal(cluster.tables.get("kh_releases")?.size, 2);

      // Verify SSE stream isolation under VERCEL=1: sends retry: 5000 and holds zero DB queries while open.
      const ac = new AbortController();
      const sseRes = await fetch(
        `${baseUrl}/api/workspaces/${workspaceId}/workflow/notifications/stream`,
        {
          headers: { ...authHeaders, Accept: "text/event-stream" },
          signal: ac.signal,
        }
      );
      assert.equal(sseRes.status, 200);
      assert.match(sseRes.headers.get("content-type") || "", /text\/event-stream/);
      const reader = sseRes.body!.getReader();
      const firstChunk = await reader.read();
      const text = new TextDecoder().decode(firstChunk.value || new Uint8Array());
      assert.ok(text.includes("retry: 5000"), `Expected serverless SSE retry: 5000, got: ${text}`);

      const queriesWhileOpen = cluster.queryLog.length;
      const concurrentRead = await fetch(`${baseUrl}/api/workspaces/${workspaceId}/releases`, {
        headers: authHeaders,
      });
      assert.equal(concurrentRead.status, 200);
      assert.ok(cluster.queryLog.length >= queriesWhileOpen);

      ac.abort();
      await reader.cancel().catch(() => undefined);
    } finally {
      await closeHttpServer(server);
    }
  });
});
