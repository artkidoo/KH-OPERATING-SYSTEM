import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { EventEmitter } from "node:events";

import {
  sanitizeDiagnosticMessage,
  classifyInitError,
  isTransientPgConnectError,
} from "../server/db/initDiagnostics";
import {
  PostgresStore,
  KH_SCHEMA_VERSION,
  SCHEMA_VERSION_KEY,
  buildPgPoolConfig,
  isPooledPgConnection,
  setActiveStore,
  resetActiveStore,
  resolvePersistenceConfig,
  createEmptyDatabase,
  type DatabaseStore,
} from "../server/db/persistence";
import { db } from "../server/db";
import serverlessHandler, {
  getLastServerlessInitDiagnostic,
  getServerlessApp,
  resetServerlessAppCache,
} from "../server/serverless";

function createMockResponse() {
  const emitter = new EventEmitter() as any;
  const headers: Record<string, string> = {};
  let body = "";
  emitter.statusCode = 200;
  emitter.headersSent = false;
  emitter.setHeader = (k: string, v: string) => {
    headers[k.toLowerCase()] = String(v);
  };
  emitter.getHeader = (k: string) => headers[k.toLowerCase()];
  emitter.end = (chunk?: any) => {
    if (chunk !== undefined) body += Buffer.isBuffer(chunk) ? chunk.toString("utf8") : String(chunk);
    emitter.headersSent = true;
    emitter.emit("finish");
    return emitter;
  };
  return {
    res: emitter,
    getStatus: () => emitter.statusCode,
    getHeaders: () => headers,
    getBody: () => body,
    getJson: () => (body ? JSON.parse(body) : null),
  };
}

function createMockRequest(method: string, url: string, headers: Record<string, string> = {}) {
  return {
    method,
    url,
    originalUrl: url,
    baseUrl: "",
    path: url.split("?")[0],
    headers,
  } as any;
}

describe("Serverless initialization recovery, diagnostics & Neon pooler safety", () => {
  const savedEnv = { ...process.env };
  let tempDir: string;

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "kh-init-recovery-"));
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

  it("sanitizes credentials, DSNs, bearer tokens, API keys, and env secrets from diagnostics", () => {
    process.env.DATABASE_URL = "postgresql://khuser:SuperSecretPass123@ep-test-pooler.us-east-2.aws.neon.tech/neondb?sslmode=require";
    const leaked =
      "connect failed for postgresql://khuser:SuperSecretPass123@ep-test-pooler.us-east-2.aws.neon.tech/neondb Bearer eyJhbGciOi.secret.sig password='myPassword!' sk_live_abc123456";
    const clean = sanitizeDiagnosticMessage(leaked);

    assert.equal(clean.includes("SuperSecretPass123"), false);
    assert.equal(clean.includes("khuser"), false);
    assert.equal(clean.includes("ep-test-pooler"), false);
    assert.equal(clean.includes("eyJhbGciOi"), false);
    assert.equal(clean.includes("myPassword"), false);
    assert.equal(clean.includes("sk_live_abc123456"), false);
    assert.ok(clean.includes("[redacted"));
  });

  it("classifies PostgreSQL startup errors accurately and prevents retrying fatal errors", () => {
    assert.equal(
      classifyInitError(Object.assign(new Error("password authentication failed for user"), { code: "28P01" }), "db_schema_check").category,
      "pg_auth_failed"
    );
    assert.equal(
      isTransientPgConnectError(Object.assign(new Error("password authentication failed"), { code: "28P01" })),
      false
    );

    assert.equal(
      classifyInitError(new Error("ERROR: unsupported startup parameter: statement_timeout"), "db_schema_check").category,
      "pg_startup_parameter_rejected"
    );
    assert.equal(
      isTransientPgConnectError(new Error("ERROR: unsupported startup parameter: statement_timeout")),
      false
    );

    assert.equal(
      classifyInitError(Object.assign(new Error("the database system is starting up"), { code: "57P03" }), "db_schema_check").category,
      "pg_server_starting"
    );
    assert.equal(
      isTransientPgConnectError(Object.assign(new Error("the database system is starting up"), { code: "57P03" })),
      true
    );

    assert.equal(
      classifyInitError(Object.assign(new Error("remaining connection slots are reserved"), { code: "53300" }), "db_schema_check").category,
      "pg_pool_exhausted"
    );
    assert.equal(
      isTransientPgConnectError(Object.assign(new Error("remaining connection slots are reserved"), { code: "53300" })),
      true
    );

    assert.equal(
      classifyInitError(new Error("SELF_SIGNED_CERT_IN_CHAIN certificate verify failed"), "db_schema_check").category,
      "pg_ssl_error"
    );
    assert.equal(
      classifyInitError(new Error("DATABASE_URL is required"), "persistence_config").category,
      "missing_database_url"
    );
  });

  it("omits startup statement_timeout on Neon PgBouncer -pooler endpoints while keeping client query_timeout & TLS", () => {
    const poolerUrl =
      "postgresql://user:pass@ep-bright-forest-123456-pooler.us-east-2.aws.neon.tech/neondb?sslmode=require&channel_binding=require";
    assert.equal(isPooledPgConnection(poolerUrl, { VERCEL: "1" }), true);

    const poolerCfg = buildPgPoolConfig(poolerUrl, { NODE_ENV: "production", VERCEL: "1" });
    assert.equal(poolerCfg.statement_timeout, undefined, "PgBouncer pooler must not receive startup statement_timeout");
    assert.equal((poolerCfg as any).query_timeout, 30_000, "Client-side query_timeout must remain active");
    assert.deepEqual(poolerCfg.ssl, { rejectUnauthorized: true });
    assert.equal(poolerCfg.max, 3);
    assert.equal(poolerCfg.allowExitOnIdle, true);

    const pgbouncerFlagUrl = "postgresql://user:pass@db.example.com:6543/app?pgbouncer=true";
    assert.equal(isPooledPgConnection(pgbouncerFlagUrl, { VERCEL: "1" }), true);
    assert.equal(buildPgPoolConfig(pgbouncerFlagUrl, { VERCEL: "1" }).statement_timeout, undefined);

    const directUrl = "postgresql://user:pass@ep-bright-forest-123456.us-east-2.aws.neon.tech/neondb?sslmode=require";
    assert.equal(isPooledPgConnection(directUrl, { VERCEL: "1" }), false);
    assert.equal(buildPgPoolConfig(directUrl, { VERCEL: "1" }).statement_timeout, 30_000);
  });

  it("automatically retries transient Neon resume errors and applies SET LOCAL statement_timeout during DDL", async () => {
    let connectAttempts = 0;
    const txSql: string[] = [];
    const pool: any = {
      on() {
        return this;
      },
      async connect() {
        connectAttempts++;
        if (connectAttempts <= 2) {
          throw Object.assign(new Error("the database system is starting up"), { code: "57P03" });
        }
        return {
          async query(sql: string) {
            txSql.push(sql.trim());
            if (sql.includes("SELECT version FROM")) {
              return { rows: [{ version: String(KH_SCHEMA_VERSION) }] };
            }
            return { rows: [] };
          },
          release() {},
        };
      },
      async query(sql: string) {
        if (sql.includes('SELECT collection, version FROM "kh_sync_state"')) {
          return { rows: [{ collection: SCHEMA_VERSION_KEY, version: String(KH_SCHEMA_VERSION) }] };
        }
        return { rows: [] };
      },
      async end() {},
    };

    const store = new PostgresStore(
      "postgresql://u:p@ep-test-pooler.us-east-2.aws.neon.tech/neondb?sslmode=require",
      pool,
      { NODE_ENV: "production", VERCEL: "1", PG_STATEMENT_TIMEOUT_MS: "25000" },
      { connectRetryAttempts: 3 }
    );

    await store.initialize();
    assert.equal(connectAttempts, 3, "Should recover automatically on 3rd attempt");
    assert.equal(store.isDbConnected(), true);
    assert.equal(store.getLastInitMetrics()?.schemaSkipped, true);

    // Confirm DDL transaction runs SET LOCAL statement_timeout
    const ddlSql: string[] = [];
    const ddlPool: any = {
      on() { return this; },
      async connect() {
        return {
          async query(sql: string) {
            ddlSql.push(sql.trim());
            if (sql.includes("SELECT version FROM")) {
              return { rows: [] };
            }
            return { rows: [] };
          },
          release() {},
        };
      },
      async query() { return { rows: [] }; },
      async end() {},
    };
    const ddlStore = new PostgresStore(
      "postgresql://u:p@ep-test-pooler.us-east-2.aws.neon.tech/neondb?sslmode=require",
      ddlPool,
      { NODE_ENV: "production", VERCEL: "1", PG_STATEMENT_TIMEOUT_MS: "25000" }
    );
    await ddlStore.initialize();
    assert.ok(ddlSql.some((s) => s === "SET LOCAL lock_timeout = '10s'"));
    assert.ok(ddlSql.some((s) => s === "SET LOCAL statement_timeout = '25000'"));
  });

  it("does NOT retry non-transient auth errors and fails fast with safe stage metadata", async () => {
    let attempts = 0;
    const authFailPool: any = {
      on() { return this; },
      async connect() {
        attempts++;
        throw Object.assign(
          new Error("password authentication failed for user 'secret_user' postgres://secret_user:pw@host/db"),
          { code: "28P01" }
        );
      },
      async query() { return { rows: [] }; },
      async end() {},
    };
    const store = new PostgresStore("postgresql://u:p@ep-test-pooler.neon.tech/neondb", authFailPool, { VERCEL: "1" }, { connectRetryAttempts: 3 });
    setActiveStore(store);

    await assert.rejects(() => db.initialize(), /authentication failed/i);
    assert.equal(attempts, 1, "Fatal 28P01 auth error must not be retried");

    const diag = db.getLastInitDiagnostic();
    assert.ok(diag);
    assert.equal(diag.stage, "db_schema_check");
    assert.equal(diag.category, "pg_auth_failed");
    assert.equal(diag.pgCode, "28P01");
    assert.equal(diag.retryable, false);
    assert.equal(diag.sanitizedMessage.includes("postgres://"), false);
  });

  it("resets poisoned store state if post-load cold-start flush fails, allowing clean retry", async () => {
    let initCalls = 0;
    let flushCalls = 0;
    let resetCalls = 0;
    const data = createEmptyDatabase();

    const poisonableStore: DatabaseStore = {
      kind: "postgres",
      label: "mock-pg-postload-fail",
      async initialize() {
        initCalls++;
      },
      load: () => data,
      save: () => {},
      hasPendingWrites: () => flushCalls === 0,
      async flush() {
        flushCalls++;
        if (flushCalls === 1) {
          throw Object.assign(new Error("transient flush failure"), { code: "PERSISTENCE_WRITE_FAILED" });
        }
      },
      resetForRetry() {
        resetCalls++;
      },
      isDbConnected: () => true,
      async shutdown() {},
    };

    setActiveStore(poisonableStore);
    await assert.rejects(() => db.initialize(), /transient flush failure/);
    assert.equal(resetCalls, 1, "db.initialize() must call resetForRetry() when post-load flush fails");
    assert.equal(db.getLastInitDiagnostic()?.stage, "db_flush");
    assert.equal(db.getLastInitDiagnostic()?.category, "persistence_write_failed");

    await db.initialize();
    assert.equal(initCalls, 2, "Retry must re-run store.initialize() cleanly");
    assert.equal(db.getLastInitDiagnostic(), null);
  });

  it("returns safe structured SERVERLESS_INIT_FAILED diagnostics and keeps /api/health reachable during init failure", async () => {
    let shouldFail = true;
    const data = createEmptyDatabase();
    const flakyStore: DatabaseStore = {
      kind: "postgres",
      label: "mock-serverless-flaky",
      async initialize() {
        if (shouldFail) {
          throw Object.assign(
            new Error("Connection refused postgres://admin:TopSecret@ep-neon-pooler.us-east-2.aws.neon.tech/neondb"),
            { code: "ECONNREFUSED" }
          );
        }
      },
      load: () => data,
      save: () => {},
      hasPendingWrites: () => false,
      async syncIfChanged() {
        return false;
      },
      async shutdown() {},
    };
    setActiveStore(flakyStore);

    // 1. Standard endpoint returns 503 with safe stage/category & zero secrets
    const apiMock = createMockResponse();
    await serverlessHandler(
      createMockRequest("POST", "/api/auth/login", { "x-request-id": "req-init-fail-1" }),
      apiMock.res
    );
    assert.equal(apiMock.getStatus(), 503);
    const apiJson = apiMock.getJson();
    assert.equal(apiJson.code, "SERVERLESS_INIT_FAILED");
    assert.equal(apiJson.stage, "store_init");
    assert.equal(apiJson.category, "pg_connection_refused");
    assert.equal(apiJson.retryable, true);
    assert.equal(apiJson.requestId, "req-init-fail-1");
    assert.equal(apiMock.getBody().includes("TopSecret"), false);
    assert.equal(apiMock.getBody().includes("postgres://"), false);

    // 2. /api/health stays reachable (200 degraded) with safe init stage metadata
    const healthMock = createMockResponse();
    await serverlessHandler(createMockRequest("GET", "/api/health"), healthMock.res);
    assert.equal(healthMock.getStatus(), 200);
    assert.equal(healthMock.getJson().initialized, false);
    assert.equal(healthMock.getJson().degraded, true);
    assert.equal(healthMock.getJson().init.category, "pg_connection_refused");

    // 3. /api/ready returns 503 degraded with safe diagnostic fields
    const readyMock = createMockResponse();
    await serverlessHandler(createMockRequest("GET", "/api/ready"), readyMock.res);
    assert.equal(readyMock.getStatus(), 503);
    assert.equal(readyMock.getJson().status, "degraded");
    assert.equal(readyMock.getJson().init.pgCode, "ECONNREFUSED");

    // 4. Once DB recovers, next request initializes cleanly and clears diagnostic
    shouldFail = false;
    const recoveredApp = await getServerlessApp();
    assert.ok(recoveredApp);
    assert.equal(getLastServerlessInitDiagnostic(), null);
  });

  it("refuses DB_ENGINE=json in production instead of silently falling back", () => {
    assert.throws(
      () => resolvePersistenceConfig({ NODE_ENV: "production", DB_ENGINE: "json" }),
      /JSON persistence \(DB_ENGINE=json\) is forbidden/i
    );
  });

  it("reproduces 42P01 with __kh_schema_version__=2 and additively creates ONLY missing post-v2 tables while preserving all existing records", async () => {
    const postV2Missing = new Set([
      "kh_product_research_records",
      "kh_product_opportunities",
      "kh_product_roadmap_items",
      "kh_character_profiles",
      "kh_character_versions",
      "kh_marketing_brand_governance",
      "kh_marketing_templates",
      "kh_marketing_carousels",
      "kh_marketing_motion_assets",
      "kh_marketing_publish_jobs",
      "kh_marketing_generated_media",
      "kh_pending_audio_uploads",
      "kh_storage_delete_queue",
      "kh_email_templates",
      "kh_email_template_versions",
      "kh_connected_music_oauth_states",
      "kh_music_intelligence_identities",
      "kh_music_intelligence_events",
    ]);

    const existingUsers = [
      { id: "usr_admin_live", workspace_id: null, payload: { id: "usr_admin_live", email: "admin@keedohub.com", fullName: "Owner Admin", systemRole: "super_admin", status: "active" } },
      { id: "usr_artist_live", workspace_id: null, payload: { id: "usr_artist_live", email: "artist@keedohub.com", fullName: "Aria Vance", systemRole: "user", status: "active" } },
    ];
    const existingReleases = [
      { id: "rel_live_1", workspace_id: "ws_live_1", payload: { id: "rel_live_1", workspaceId: "ws_live_1", title: "Live Single", type: "single", status: "released" } },
    ];
    const existingSubs = [
      { id: "sub_live_1", workspace_id: "ws_live_1", payload: { id: "sub_live_1", workspaceId: "ws_live_1", tier: "pro", status: "active" } },
    ];
    const existingTx = [
      { id: "tx_live_1", workspace_id: "ws_live_1", payload: { id: "tx_live_1", workspaceId: "ws_live_1", amount: 15000, currency: "NGN", status: "succeeded" } },
    ];

    // Seed catalog with every known table EXCEPT the 16 post-v2 tables
    const allTables = new Set<string>(["kh_sync_state", "kh_platform_settings"]);
    const persistenceSrc = fs.readFileSync("server/db/persistence.ts", "utf8");
    const arrMatch = persistenceSrc.match(/const ARRAY_COLLECTIONS = \[([\s\S]*?)\] as const;/);
    assert.ok(arrMatch);
    for (const m of arrMatch[1].matchAll(/"([^"]+)"/g)) {
      const tbl = `kh_${m[1]}`;
      if (!postV2Missing.has(tbl)) {
        allTables.add(tbl);
      }
    }

    const createdTables: string[] = [];
    const alteredTables: string[] = [];
    let advisoryLockChain = Promise.resolve();
    let advisoryLockAcquisitions = 0;

    const makeClusterPool = (): any => {
      const exec = async (sqlRaw: string, params: any[] = [], lockState?: { release?: () => void }) => {
        const sql = sqlRaw.trim();
        if (sql === "BEGIN") return { rows: [] };
        if (sql === "COMMIT" || sql === "ROLLBACK") {
          lockState?.release?.();
          if (lockState) lockState.release = undefined;
          return { rows: [] };
        }
        if (sql.startsWith("SET LOCAL ")) return { rows: [] };
        if (sql.startsWith("SELECT pg_advisory_xact_lock")) {
          advisoryLockAcquisitions++;
          const prev = advisoryLockChain;
          let rel!: () => void;
          advisoryLockChain = new Promise<void>((r) => (rel = r));
          await prev;
          if (lockState) lockState.release = rel;
          else rel();
          return { rows: [] };
        }
        if (/SELECT version FROM "kh_sync_state"/i.test(sql)) {
          return { rows: [{ version: String(KH_SCHEMA_VERSION) }] };
        }
        if (/FROM information_schema\.tables/i.test(sql)) {
          const wanted: string[] = params[0] || [];
          const rows = wanted.filter((t) => allTables.has(t)).map((table_name) => ({ table_name }));
          return { rows };
        }
        const createTbl = /^CREATE TABLE IF NOT EXISTS "([^"]+)"/i.exec(sql);
        if (createTbl) {
          if (createTbl[1] !== "kh_sync_state") {
            createdTables.push(createTbl[1]);
          }
          allTables.add(createTbl[1]);
          return { rows: [] };
        }
        const alterTbl = /^ALTER TABLE "([^"]+)" ENABLE ROW LEVEL SECURITY/i.exec(sql);
        if (alterTbl) {
          alteredTables.push(alterTbl[1]);
          return { rows: [] };
        }
        if (/SELECT collection, version FROM "kh_sync_state"/i.test(sql)) {
          return { rows: [{ collection: SCHEMA_VERSION_KEY, version: String(KH_SCHEMA_VERSION) }] };
        }
        const selMatch = /^SELECT id, workspace_id, payload FROM "([^"]+)"/i.exec(sql);
        if (selMatch) {
          const tbl = selMatch[1];
          if (!allTables.has(tbl)) {
            throw Object.assign(new Error(`relation "${tbl}" does not exist`), { code: "42P01" });
          }
          if (tbl === "kh_users") return { rows: existingUsers };
          if (tbl === "kh_releases") return { rows: existingReleases };
          if (tbl === "kh_subscriptions") return { rows: existingSubs };
          if (tbl === "kh_payment_transactions") return { rows: existingTx };
          return { rows: [] };
        }
        return { rows: [] };
      };

      return {
        on() { return this; },
        async query(sql: string, params?: any[]) { return exec(sql, params); },
        async connect() {
          const lockState: { release?: () => void } = {};
          return {
            query: (sql: string, params?: any[]) => exec(sql, params, lockState),
            release: () => {
              lockState.release?.();
              lockState.release = undefined;
            },
          };
        },
        async end() {},
      };
    };

    // Simulate two concurrent Vercel cold starts hitting the inconsistent v2 DB simultaneously
    const storeA = new PostgresStore("postgresql://u:p@ep-test-pooler.us-east-2.aws.neon.tech/neondb?sslmode=require", makeClusterPool(), { NODE_ENV: "production", VERCEL: "1" });
    const storeB = new PostgresStore("postgresql://u:p@ep-test-pooler.us-east-2.aws.neon.tech/neondb?sslmode=require", makeClusterPool(), { NODE_ENV: "production", VERCEL: "1" });
    await Promise.all([storeA.initialize(), storeB.initialize()]);

    // Only the 16 missing post-v2 tables were created/altered — zero DDL on existing core tables
    assert.deepEqual(new Set(createdTables), postV2Missing);
    assert.deepEqual(new Set(alteredTables), postV2Missing);
    assert.equal(createdTables.includes("kh_users"), false);
    assert.equal(createdTables.includes("kh_releases"), false);
    assert.equal(createdTables.includes("kh_subscriptions"), false);
    assert.equal(createdTables.includes("kh_payment_transactions"), false);
    assert.equal(createdTables.length, postV2Missing.size, "Concurrent second instance must re-check catalog inside lock and skip duplicate DDL");

    const skippedCount = [storeA, storeB].filter((s) => s.getLastInitMetrics()?.schemaSkipped).length;
    assert.equal(skippedCount, 1, "Exactly one concurrent instance skips DDL after lock re-check");
    assert.ok(advisoryLockAcquisitions >= 1);

    // Verify all existing records remain intact and loaded
    const loadedA = storeA.load();
    assert.equal(loadedA.users.length, 2);
    assert.equal(loadedA.users[0].email, "admin@keedohub.com");
    assert.equal(loadedA.users[1].email, "artist@keedohub.com");
    assert.equal(loadedA.releases.length, 1);
    assert.equal(loadedA.releases[0].title, "Live Single");
    assert.equal(loadedA.subscriptions.length, 1);
    assert.equal(loadedA.payment_transactions.length, 1);

    // Next cold start skips DDL and advisory locks completely
    const locksBeforeWarm = advisoryLockAcquisitions;
    const storeWarm = new PostgresStore("postgresql://u:p@ep-test-pooler.us-east-2.aws.neon.tech/neondb?sslmode=require", makeClusterPool(), { NODE_ENV: "production", VERCEL: "1" });
    await storeWarm.initialize();
    assert.equal(storeWarm.getLastInitMetrics()?.schemaSkipped, true);
    assert.equal(advisoryLockAcquisitions, locksBeforeWarm);
  });

  it("exposes allowlisted kh_* missingRelation in diagnostics and /api/ready when db_load encounters 42P01", async () => {
    const missingPool: any = {
      on() { return this; },
      async connect() {
        return {
          async query(sql: string) {
            if (/SELECT version FROM "kh_sync_state"/i.test(sql)) {
              return { rows: [{ version: String(KH_SCHEMA_VERSION) }] };
            }
            // Simulate schema-unaware catalog response so db_load hits the raw 42P01 directly
            return { rows: [] };
          },
          release() {},
        };
      },
      async query(sql: string) {
        if (/SELECT collection, version FROM "kh_sync_state"/i.test(sql)) {
          return { rows: [{ collection: SCHEMA_VERSION_KEY, version: String(KH_SCHEMA_VERSION) }] };
        }
        if (/FROM "kh_email_templates"/i.test(sql)) {
          throw Object.assign(
            new Error('relation "kh_email_templates" does not exist'),
            { code: "42P01" }
          );
        }
        return { rows: [] };
      },
      async end() {},
    };

    const store = new PostgresStore("postgresql://u:p@ep-test-pooler.neon.tech/neondb", missingPool, { VERCEL: "1" });
    setActiveStore(store);

    const readyMock = createMockResponse();
    await serverlessHandler(createMockRequest("GET", "/api/ready"), readyMock.res);
    assert.equal(readyMock.getStatus(), 503);
    const json = readyMock.getJson();
    assert.equal(json.init.stage, "db_load");
    assert.equal(json.init.pgCode, "42P01");
    assert.equal(json.init.missingRelation, "kh_email_templates");

    // Ensure unsafe/non-kh relation names are never emitted
    const unsafeMock = createMockResponse();
    resetServerlessAppCache();
    setActiveStore({
      kind: "postgres",
      label: "unsafe-42p01",
      async initialize() {
        throw Object.assign(new Error('relation "secret_user_table; DROP TABLE" does not exist'), { code: "42P01" });
      },
      load: () => createEmptyDatabase(),
      save: () => {},
      async shutdown() {},
    });
    await serverlessHandler(createMockRequest("GET", "/api/ready"), unsafeMock.res);
    assert.equal(unsafeMock.getStatus(), 503);
    assert.equal(unsafeMock.getJson().init.missingRelation, undefined);
  });
});
