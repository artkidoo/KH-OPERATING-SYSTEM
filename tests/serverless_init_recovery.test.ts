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
});
