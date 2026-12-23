import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import express from "express";
import { isServerlessRuntime, resolveWritableStorageDir } from "../server/config/runtime";
import { validateProductionConfig } from "../server/config/productionConfig";
import {
  buildPgPoolConfig,
  createEmptyDatabase,
  PostgresStore,
  resetActiveStore,
} from "../server/db/persistence";
import {
  buildObjectUrl,
  createPresignedObjectUrl,
  getObjectStorageSummary,
  resolveObjectStorageConfig,
  setObjectStorageFetchOverride,
} from "../server/audio/objectStorageClient";
import {
  deletePrivateAudioDurable,
  getAudioStorageReadiness,
  privateAudioExists,
  storePrivateAudioDurable,
  streamPrivateAudioWithRange,
} from "../server/audio/audioStorage";
import {
  deleteCampaignMediaDurable,
  readCampaignMediaMetadataDurable,
  storeCampaignMediaDurable,
  streamCampaignMediaFromStorage,
} from "../server/audio/campaignObjectStorage";
import { storeCoverImageDurable } from "../server/audio/imageInspector";
import { getServerlessApp, resetServerlessAppCache } from "../server/serverless";
import { notificationService } from "../server/notifications/notificationService";

const ENV_KEYS = [
  "VERCEL",
  "VERCEL_ENV",
  "AWS_LAMBDA_FUNCTION_NAME",
  "SERVERLESS",
  "KEEDOHUB_OBJECT_STORAGE_DRIVER",
  "OBJECT_STORAGE_ENDPOINT",
  "OBJECT_STORAGE_BUCKET",
  "OBJECT_STORAGE_ACCESS_KEY_ID",
  "OBJECT_STORAGE_SECRET_ACCESS_KEY",
  "OBJECT_STORAGE_REGION",
  "KEEDOHUB_PRIVATE_AUDIO_DIR",
  "KEEDOHUB_COVER_DIR",
  "KEEDOHUB_JSON_DB_PATH",
  "NODE_ENV",
  "DB_ENGINE",
  "DATABASE_URL",
  "APP_BASE_URL",
  "SESSION_SECRET",
  "KEEDOHUB_AUDIO_SIGNING_SECRET",
  "CAMPAIGN_MEDIA_SIGNING_SECRET",
  "ALLOW_EPHEMERAL_JSON_FALLBACK",
] as const;

function createInMemoryPgBackend() {
  const tables = new Map<string, Map<string, { id: string; workspace_id: string | null; payload: any }>>();
  const syncState = new Map<string, number>();
  const queryLog: string[] = [];

  let lockChain = Promise.resolve();

  function getTable(name: string) {
    if (!tables.has(name)) tables.set(name, new Map());
    return tables.get(name)!;
  }

  function makePool(): any {
    const exec = async (text: string, values?: any[], txState?: { pending: Array<() => void> }) => {
      const sql = text.trim();
      queryLog.push(sql.split("\n")[0]);

      if (sql === "BEGIN" || sql === "COMMIT" || sql === "ROLLBACK" || sql.startsWith("SET LOCAL ")) {
        return { rows: [] };
      }
      if (sql.startsWith("SELECT pg_advisory_xact_lock")) {
        return { rows: [{ pg_advisory_xact_lock: "" }] };
      }
      if (sql === "SELECT 1") {
        return { rows: [{ "?column?": 1 }] };
      }
      if (sql.startsWith("CREATE TABLE") || sql.startsWith("CREATE INDEX") || sql.startsWith("CREATE OR REPLACE FUNCTION") || sql.startsWith("ALTER TABLE") || sql.startsWith("DROP POLICY") || sql.startsWith("CREATE POLICY")) {
        return { rows: [] };
      }

      // kh_sync_state SELECT single sentinel
      if (/^SELECT version FROM "kh_sync_state" WHERE collection = \$1/i.test(sql)) {
        const col = String(values?.[0] ?? "");
        const ver = syncState.get(col);
        return { rows: ver !== undefined ? [{ version: ver }] : [] };
      }

      // kh_sync_state SELECT all
      if (/^SELECT collection, version FROM "kh_sync_state"$/i.test(sql)) {
        const rows = Array.from(syncState.entries()).map(([collection, version]) => ({
          collection,
          version,
        }));
        return { rows };
      }

      // kh_sync_state SELECT filtered
      if (/SELECT collection, version FROM "kh_sync_state" WHERE collection = ANY/i.test(sql)) {
        const wanted = new Set<string>(values?.[0] || []);
        const rows = Array.from(syncState.entries())
          .filter(([c]) => wanted.has(c))
          .map(([collection, version]) => ({ collection, version }));
        return { rows };
      }

      // kh_sync_state bump or single-row sentinel upsert
      if (/INSERT INTO "kh_sync_state"/i.test(sql)) {
        if (!Array.isArray(values?.[0])) {
          const col = String(values?.[0] ?? "");
          const ver = Math.max(syncState.get(col) || 0, Number(values?.[1]) || 1);
          syncState.set(col, ver);
          return { rows: [{ collection: col, version: ver }] };
        }
        const cols: string[] = values?.[0] || [];
        const rows = cols.map((c) => {
          const next = (syncState.get(c) || 0) + 1;
          syncState.set(c, next);
          return { collection: c, version: next };
        });
        return { rows };
      }

      // platform_settings SELECT
      const psSel = /^SELECT .* FROM "kh_platform_settings"/i.exec(sql);
      if (psSel) {
        const t = getTable("kh_platform_settings");
        const row = t.get("global");
        return { rows: row ? [row] : [] };
      }

      // platform_settings UPSERT
      if (/INSERT INTO "kh_platform_settings"/i.test(sql)) {
        const payload = JSON.parse(values?.[0] || "{}");
        getTable("kh_platform_settings").set("global", {
          id: "global",
          workspace_id: null,
          payload,
        });
        return { rows: [] };
      }

      // Generic table SELECT
      const selMatch = /^SELECT id, workspace_id, payload FROM "(kh_[^"]+)"/i.exec(sql);
      if (selMatch) {
        const t = getTable(selMatch[1]);
        return { rows: Array.from(t.values()) };
      }

      // Targeted DELETE WHERE id = ANY(...)
      const delMatch = /^DELETE FROM "(kh_[^"]+)" WHERE id = ANY/i.exec(sql);
      if (delMatch) {
        const t = getTable(delMatch[1]);
        for (const id of values?.[0] || []) {
          t.delete(String(id));
        }
        return { rows: [] };
      }

      // Generic UNNEST UPSERT
      const insMatch = /^INSERT INTO "(kh_[^"]+)"/i.exec(sql);
      if (insMatch) {
        const t = getTable(insMatch[1]);
        const ids: string[] = values?.[0] || [];
        const wsIds: (string | null)[] = values?.[1] || [];
        const payloads: string[] = values?.[2] || [];
        for (let i = 0; i < ids.length; i++) {
          t.set(ids[i], {
            id: ids[i],
            workspace_id: wsIds[i] ?? null,
            payload: JSON.parse(payloads[i]),
          });
        }
        return { rows: [] };
      }

      void txState;
      return { rows: [] };
    };

    return {
      query: (text: string, values?: any[]) => exec(text, values),
      connect: async () => {
        let releaseLock!: () => void;
        const prev = lockChain;
        lockChain = new Promise<void>((res) => {
          releaseLock = res;
        });
        await prev;
        let released = false;
        return {
          query: (text: string, values?: any[]) => exec(text, values),
          release: () => {
            if (!released) {
              released = true;
              releaseLock();
            }
          },
        };
      },
      end: async () => {},
    };
  }

  return { tables, syncState, queryLog, makePool };
}

function createInMemoryR2Mock() {
  const objects = new Map<string, { body: Buffer; contentType: string; cacheControl: string; headers: Record<string, string> }>();
  const requests: Array<{ method: string; pathname: string; range?: string | null; cacheControl?: string | null }> = [];
  let failNextPut = false;

  const mockFetch: typeof fetch = async (input, init) => {
    const url = input instanceof URL ? input : new URL(String(input));
    const method = (init?.method || "GET").toUpperCase();
    const parts = url.pathname.split("/").filter(Boolean);
    const key = parts.slice(1).map(decodeURIComponent).join("/");
    const hdrs = new Headers(init?.headers as any);
    requests.push({
      method,
      pathname: url.pathname,
      range: hdrs.get("range"),
      cacheControl: hdrs.get("cache-control"),
    });

    if (method === "PUT") {
      if (failNextPut) {
        failNextPut = false;
        return new Response("Simulated R2 outage", { status: 503 });
      }
      const rawBody = init?.body;
      let buf: Buffer;
      if (rawBody instanceof Uint8Array) {
        buf = Buffer.from(rawBody);
      } else if (typeof rawBody === "string") {
        buf = Buffer.from(rawBody, "utf8");
      } else {
        buf = Buffer.alloc(0);
      }
      objects.set(key, {
        body: buf,
        contentType: hdrs.get("content-type") || "application/octet-stream",
        cacheControl: hdrs.get("cache-control") || "",
        headers: { etag: `"${crypto.createHash("md5").update(buf).digest("hex")}"` },
      });
      return new Response(null, { status: 200, headers: objects.get(key)!.headers });
    }

    if (method === "HEAD") {
      const obj = objects.get(key);
      if (!obj) return new Response(null, { status: 404 });
      return new Response(null, {
        status: 200,
        headers: {
          "content-length": String(obj.body.length),
          "content-type": obj.contentType,
          etag: obj.headers.etag,
        },
      });
    }

    if (method === "DELETE") {
      objects.delete(key);
      return new Response(null, { status: 204 });
    }

    if (method === "GET") {
      const obj = objects.get(key);
      if (!obj) return new Response(null, { status: 404 });
      const rangeHeader = hdrs.get("range");
      if (rangeHeader) {
        const m = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader.trim());
        if (!m) {
          return new Response(null, {
            status: 416,
            headers: { "content-range": `bytes */${obj.body.length}` },
          });
        }
        const start = m[1] === "" ? Math.max(0, obj.body.length - Number(m[2])) : Number(m[1]);
        const end = m[2] && m[1] !== "" ? Math.min(obj.body.length - 1, Number(m[2])) : obj.body.length - 1;
        if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end >= obj.body.length || start > end) {
          return new Response(null, {
            status: 416,
            headers: { "content-range": `bytes */${obj.body.length}` },
          });
        }
        const slice = obj.body.subarray(start, end + 1);
        return new Response(new Uint8Array(slice), {
          status: 206,
          headers: {
            "content-type": obj.contentType,
            "content-length": String(slice.length),
            "content-range": `bytes ${start}-${end}/${obj.body.length}`,
            "accept-ranges": "bytes",
          },
        });
      }
      return new Response(new Uint8Array(obj.body), {
        status: 200,
        headers: {
          "content-type": obj.contentType,
          "content-length": String(obj.body.length),
          "accept-ranges": "bytes",
        },
      });
    }

    return new Response("Method Not Allowed", { status: 405 });
  };

  return {
    objects,
    requests,
    mockFetch,
    setFailNextPut(val: boolean) {
      failNextPut = val;
    },
  };
}

describe("Production Infrastructure — Vercel, Neon PostgreSQL & Cloudflare R2", () => {
  let savedEnv: Record<string, string | undefined>;
  let tmpRoot: string;

  beforeEach(() => {
    savedEnv = {};
    for (const k of ENV_KEYS) {
      savedEnv[k] = process.env[k];
      delete process.env[k];
    }
    tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-infra-test-"));
    process.env.KEEDOHUB_PRIVATE_AUDIO_DIR = path.join(tmpRoot, "private_audio");
    process.env.KEEDOHUB_COVER_DIR = path.join(tmpRoot, "covers");
    process.env.KEEDOHUB_JSON_DB_PATH = path.join(tmpRoot, "db.json");
    setObjectStorageFetchOverride(null);
    resetServerlessAppCache();
    resetActiveStore();
  });

  afterEach(() => {
    setObjectStorageFetchOverride(null);
    resetServerlessAppCache();
    resetActiveStore();
    for (const k of ENV_KEYS) {
      if (savedEnv[k] === undefined) delete process.env[k];
      else process.env[k] = savedEnv[k];
    }
    try {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    } catch {
      /* ignore cleanup error */
    }
  });

  describe("Phase A — Vercel Serverless Runtime Compatibility", () => {
    it("detects serverless environments and redirects default storage dirs to os.tmpdir()", () => {
      assert.equal(isServerlessRuntime({}), false);
      assert.equal(isServerlessRuntime({ VERCEL: "1" }), true);
      assert.equal(isServerlessRuntime({ AWS_LAMBDA_FUNCTION_NAME: "fn" }), true);
      assert.equal(isServerlessRuntime({ SERVERLESS: "true" }), true);

      const serverlessDir = resolveWritableStorageDir("UNUSED_VAR", ["storage", "private_audio"], {
        VERCEL: "1",
      });
      assert.ok(serverlessDir.startsWith(os.tmpdir()), `Expected tmpdir prefix, got ${serverlessDir}`);
    });

    it("has valid vercel.json routing static frontend separately from serverless API", () => {
      const vercelPath = path.resolve(process.cwd(), "vercel.json");
      const raw = JSON.parse(fs.readFileSync(vercelPath, "utf8"));
      assert.equal(raw.buildCommand, "npm run build:client && npm run build:serverless");
      assert.equal(raw.outputDirectory, "dist");
      assert.ok(raw.functions?.["api/index.ts"]);
      assert.ok(
        String(raw.functions["api/index.ts"].includeFiles || "").includes("dist-serverless/index.cjs")
      );
      assert.ok(
        String(raw.functions["api/index.ts"].includeFiles || "").includes("server/assets/**")
      );
      const apiEntry = fs.readFileSync(path.resolve(process.cwd(), "api/index.ts"), "utf8");
      assert.ok(apiEntry.includes('"../dist-serverless/index.cjs"'));
      assert.ok(!apiEntry.includes('"../server/serverless"'));
      const destinations = (raw.rewrites || []).map((r: any) => `${r.source}->${r.destination}`);
      assert.ok(destinations.includes("/api/(.*)->/api/index"));
      assert.ok(destinations.includes("/uploads/covers/(.*)->/api/index"));
      assert.ok(destinations.includes("/robots.txt->/api/index"));
      assert.ok(destinations.includes("/sitemap.xml->/api/index"));
    });

    it("boots serverless Express app with /api/health, JSON 404, rawBody capture, and zero background workers", async () => {
      process.env.ALLOW_EPHEMERAL_JSON_FALLBACK = "true";
      const app = await getServerlessApp();
      const server = http.createServer(app);
      await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
      const { port } = server.address() as any;

      try {
        const healthRes = await fetch(`http://127.0.0.1:${port}/api/health`);
        assert.equal(healthRes.status, 200);
        const healthJson = await healthRes.json();
        assert.equal(healthJson.status, "online");

        const notFoundRes = await fetch(`http://127.0.0.1:${port}/api/does-not-exist`);
        assert.equal(notFoundRes.status, 404);
        const nfJson = await notFoundRes.json();
        assert.equal(nfJson.error, "API endpoint not found");

        // Ensure no background outbox worker was started in serverless mode
        assert.equal(notificationService.getAdminHealth().workerActive, false);

        // Verify Paystack webhook rejects invalid signature (401) and accepts valid rawBody HMAC (200)
        const prevPaystackSecret = process.env.PAYSTACK_SECRET_KEY;
        const testSecret = "sk_test_vercel_rawbody_check";
        process.env.PAYSTACK_SECRET_KEY = testSecret;
        try {
          const payload = JSON.stringify({ event: "noop.test", data: { id: "evt_raw_1" } });
          const badHookRes = await fetch(`http://127.0.0.1:${port}/api/webhooks/paystack`, {
            method: "POST",
            headers: { "Content-Type": "application/json", "x-paystack-signature": "invalid" },
            body: payload,
          });
          assert.equal(badHookRes.status, 401, `Expected 401 for invalid webhook signature, got ${badHookRes.status}`);

          const validSig = crypto.createHmac("sha512", testSecret).update(Buffer.from(payload, "utf8")).digest("hex");
          const okHookRes = await fetch(`http://127.0.0.1:${port}/api/webhooks/paystack`, {
            method: "POST",
            headers: { "Content-Type": "application/json", "x-paystack-signature": validSig },
            body: payload,
          });
          assert.equal(okHookRes.status, 200, `Expected 200 for valid rawBody webhook signature, got ${okHookRes.status}`);
          const okJson = await okHookRes.json();
          assert.equal(okJson.received, true);
        } finally {
          if (prevPaystackSecret === undefined) delete process.env.PAYSTACK_SECRET_KEY;
          else process.env.PAYSTACK_SECRET_KEY = prevPaystackSecret;
        }
      } finally {
        server.close();
      }
    });
  });

  describe("Phase B — Neon PostgreSQL Pool Safety & Concurrency", () => {
    it("configures Neon SSL, serverless pool limits, and cold-start timeouts properly", () => {
      const neonServerless = buildPgPoolConfig(
        "postgres://user:pass@ep-cool-1234.us-east-2.aws.neon.tech/keedohub?sslmode=require",
        { VERCEL: "1" }
      );
      assert.equal(neonServerless.max, 3);
      assert.equal(neonServerless.allowExitOnIdle, true);
      assert.equal(neonServerless.idleTimeoutMillis, 10_000);
      assert.equal(neonServerless.connectionTimeoutMillis, 10_000);
      assert.deepEqual(neonServerless.ssl, { rejectUnauthorized: true });
      assert.equal((neonServerless as any).statement_timeout, 30_000);

      const customLocal = buildPgPoolConfig("postgres://postgres:pw@127.0.0.1:5432/local?sslmode=disable", {
        PG_POOL_MAX: "8",
      });
      assert.equal(customLocal.max, 8);
      assert.equal(customLocal.allowExitOnIdle, false);
      assert.equal(customLocal.ssl, undefined);
    });

    it("prevents stale serverless snapshots from overwriting concurrent writes and preserves deletes", async () => {
      const pg = createInMemoryPgBackend();

      // Seed initial user usr_1
      pg.tables.set(
        "kh_users",
        new Map([
          [
            "usr_1",
            {
              id: "usr_1",
              workspace_id: null,
              payload: { id: "usr_1", email: "one@test.com", fullName: "One", systemRole: "user", status: "active" },
            },
          ],
        ])
      );
      pg.syncState.set("users", 1);

      const storeA = new PostgresStore("postgres://mock", pg.makePool());
      const storeB = new PostgresStore("postgres://mock", pg.makePool());
      await storeA.initialize();
      await storeB.initialize();

      // Verify advisory locks ran during schema init
      assert.ok(pg.queryLog.some((q) => q.includes("pg_advisory_xact_lock")));

      // Instance B adds usr_2 and commits
      const dataB = structuredClone(storeB.load());
      dataB.users.push({ id: "usr_2", email: "two@test.com", fullName: "Two", systemRole: "user", status: "active" } as any);
      storeB.save(dataB);
      await storeB.flush();
      assert.equal(pg.syncState.get("users"), 2);

      // Instance A (still holding stale view [usr_1]) adds usr_3 and commits
      const dataA = structuredClone(storeA.load());
      dataA.users.push({ id: "usr_3", email: "three@test.com", fullName: "Three", systemRole: "user", status: "active" } as any);
      storeA.save(dataA);
      await storeA.flush();

      // All three users MUST exist in PostgreSQL — zero full-table DELETE overwrite!
      const persistedUserIds = Array.from(pg.tables.get("kh_users")!.keys()).sort();
      assert.deepEqual(persistedUserIds, ["usr_1", "usr_2", "usr_3"]);
      assert.ok(
        !pg.queryLog.some((q) => q === 'DELETE FROM "kh_users"'),
        "Must never issue destructive full-table DELETE"
      );

      // Instance A's live data should now include usr_2 from the 3-way merge
      const aIds = storeA.load().users.map((u) => u.id).sort();
      assert.deepEqual(aIds, ["usr_1", "usr_2", "usr_3"]);

      // Instance B calls syncIfChanged() and picks up usr_3 cleanly
      const changed = await storeB.syncIfChanged();
      assert.equal(changed, true);
      assert.deepEqual(storeB.load().users.map((u) => u.id).sort(), ["usr_1", "usr_2", "usr_3"]);

      // Explicit deletion of usr_1 on Instance A deletes ONLY usr_1
      const afterDel = structuredClone(storeA.load());
      afterDel.users = afterDel.users.filter((u) => u.id !== "usr_1");
      storeA.save(afterDel);
      await storeA.flush();
      assert.deepEqual(Array.from(pg.tables.get("kh_users")!.keys()).sort(), ["usr_2", "usr_3"]);

      await storeA.shutdown();
      await storeB.shutdown();
    });

    it("merges concurrent platform_settings updates without dropping remote keys", async () => {
      const pg = createInMemoryPgBackend();
      const base = createEmptyDatabase().platform_settings;
      pg.tables.set("kh_platform_settings", new Map([["global", { id: "global", workspace_id: null, payload: base }]]));
      pg.syncState.set("platform_settings", 1);

      const storeA = new PostgresStore("postgres://mock", pg.makePool());
      const storeB = new PostgresStore("postgres://mock", pg.makePool());
      await storeA.initialize();
      await storeB.initialize();

      // Instance B updates maintenanceMessage
      const bData = structuredClone(storeB.load());
      bData.platform_settings.maintenanceMessage = "Scheduled maintenance window";
      storeB.save(bData);
      await storeB.flush();

      // Instance A updates maxUploadSizeMb from stale snapshot
      const aData = structuredClone(storeA.load());
      aData.platform_settings.maxUploadSizeMb = 95;
      storeA.save(aData);
      await storeA.flush();

      const saved = pg.tables.get("kh_platform_settings")!.get("global")!.payload;
      assert.equal(saved.maintenanceMessage, "Scheduled maintenance window");
      assert.equal(saved.maxUploadSizeMb, 95);

      await storeA.shutdown();
      await storeB.shutdown();
    });
  });

  describe("Phase C — Cloudflare R2 Storage (Private Audio, Covers & Campaign Media)", () => {
    const r2Env = () => {
      process.env.KEEDOHUB_OBJECT_STORAGE_DRIVER = "r2";
      process.env.OBJECT_STORAGE_ENDPOINT = "https://abc123.r2.cloudflarestorage.com";
      process.env.OBJECT_STORAGE_BUCKET = "keedohub-media-prod";
      process.env.OBJECT_STORAGE_ACCESS_KEY_ID = "test_access_key_id";
      process.env.OBJECT_STORAGE_SECRET_ACCESS_KEY = "test_secret_access_key_123456";
      delete process.env.OBJECT_STORAGE_REGION;
    };

    it("resolves R2 region as auto, accepts r2 driver in productionConfig, and signs presigned URLs", () => {
      r2Env();
      const cfg = resolveObjectStorageConfig();
      assert.ok(cfg);
      assert.equal(cfg.isR2, true);
      assert.equal(cfg.region, "auto");

      const summary = getObjectStorageSummary();
      assert.equal(summary.configured, true);
      assert.equal(summary.provider, "cloudflare_r2");

      const url = buildObjectUrl(cfg, "private-audio/ws_1/rel_1.mp3");
      assert.equal(
        url.toString(),
        "https://abc123.r2.cloudflarestorage.com/keedohub-media-prod/private-audio/ws_1/rel_1.mp3"
      );

      const presigned = createPresignedObjectUrl({
        method: "PUT",
        key: "private-audio/ws_1/master.wav",
        expiresInSeconds: 300,
      });
      assert.ok(presigned.url.includes("X-Amz-Algorithm=AWS4-HMAC-SHA256"));
      assert.ok(presigned.url.includes("X-Amz-Signature="));
      assert.ok(presigned.url.includes("auto%2Fs3%2Faws4_request"));

      const prodReport = validateProductionConfig({
        NODE_ENV: "production",
        DB_ENGINE: "postgres",
        DATABASE_URL: "postgres://u:p@ep-x.neon.tech/db?sslmode=require",
        APP_BASE_URL: "https://app.keedohub.com.ng",
        SESSION_SECRET: "strong_session_secret_0123456789abcdef_prod",
        KEEDOHUB_AUDIO_SIGNING_SECRET: "strong_audio_secret_0123456789abcdef_prod",
        CAMPAIGN_MEDIA_SIGNING_SECRET: "strong_campaign_secret_0123456789abcdef_prod",
        KEEDOHUB_OBJECT_STORAGE_DRIVER: "r2",
        OBJECT_STORAGE_ENDPOINT: "https://abc123.r2.cloudflarestorage.com",
        OBJECT_STORAGE_BUCKET: "keedohub-media-prod",
        OBJECT_STORAGE_ACCESS_KEY_ID: "ak_123",
        OBJECT_STORAGE_SECRET_ACCESS_KEY: "sk_456",
      } as NodeJS.ProcessEnv);
      assert.equal(prodReport.strictProductionReady, true);
      assert.equal(prodReport.summary.objectStorageConfigured, true);
      assert.ok(
        !prodReport.warnings.some((w) => w.includes("KEEDOHUB_PRIVATE_AUDIO_DIR")),
        "Should not warn about local audio dir when R2 is configured"
      );
    });

    it("stores, HEAD-checks, Range-streams (206 & 416), and deletes private release audio on R2", async () => {
      r2Env();
      const r2 = createInMemoryR2Mock();
      setObjectStorageFetchOverride(r2.mockFetch);

      const readiness = getAudioStorageReadiness();
      assert.equal(readiness.ok, true);
      assert.equal(readiness.driver, "s3_compatible");
      assert.equal(readiness.provider, "cloudflare_r2");

      const audioBuf = Buffer.from("ID3\x03\x00\x00\x00\x00\x00\x00" + "A".repeat(100), "binary");
      const stored = await storePrivateAudioDurable({
        workspaceId: "ws_r2",
        releaseId: "rel_r2",
        ext: ".mp3",
        buffer: audioBuf,
        contentType: "audio/mpeg",
      });

      assert.equal(stored.driver, "s3_compatible");
      const objectKey = `private-audio/${stored.storageKey}`;
      assert.ok(r2.objects.has(objectKey), "Private audio must be stored under private-audio/ prefix");
      assert.equal(r2.objects.get(objectKey)!.cacheControl, "private, no-store");

      // Confirm existence without touching local disk
      assert.equal(await privateAudioExists(stored.storageKey), true);
      assert.equal(fs.existsSync(path.join(process.env.KEEDOHUB_PRIVATE_AUDIO_DIR!, stored.storageKey)), false);

      // Verify remote PUT failure throws (no silent fallback to ephemeral disk)
      r2.setFailNextPut(true);
      await assert.rejects(
        () =>
          storePrivateAudioDurable({
            workspaceId: "ws_r2",
            releaseId: "rel_r2_fail",
            ext: ".mp3",
            buffer: audioBuf,
          }),
        /HTTP 503/
      );

      // Test live Range streaming (206 + 416) directly from R2 via Express
      const streamApp = express();
      streamApp.get("/", (req, res) => {
        void streamPrivateAudioWithRange(req, res, {
          storageKey: stored.storageKey,
          mimeType: "audio/mpeg",
          fileName: "master.mp3",
        });
      });
      const streamServer = http.createServer(streamApp);
      await new Promise<void>((resolve) => streamServer.listen(0, "127.0.0.1", resolve));
      const { port } = streamServer.address() as any;

      try {
        const rangeRes = await fetch(`http://127.0.0.1:${port}/`, {
          headers: { Range: "bytes=0-15" },
        });
        assert.equal(rangeRes.status, 206);
        assert.equal(rangeRes.headers.get("content-range"), `bytes 0-15/${audioBuf.length}`);
        assert.equal(rangeRes.headers.get("cache-control"), "private, no-store");
        assert.equal(rangeRes.headers.get("accept-ranges"), "bytes");
        const chunk = Buffer.from(await rangeRes.arrayBuffer());
        assert.deepEqual(chunk, audioBuf.subarray(0, 16));

        const badRangeRes = await fetch(`http://127.0.0.1:${port}/`, {
          headers: { Range: "bytes=99999-100000" },
        });
        assert.equal(badRangeRes.status, 416);
      } finally {
        streamServer.close();
      }

      // Delete from R2
      assert.equal(await deletePrivateAudioDurable(stored.storageKey), true);
      assert.equal(r2.objects.has(objectKey), false);
      assert.equal(await privateAudioExists(stored.storageKey), false);
    });

    it("replicates campaign media + metadata to R2, streams MP4 ranges, and stores covers on R2", async () => {
      r2Env();
      const r2 = createInMemoryR2Mock();
      setObjectStorageFetchOverride(r2.mockFetch);

      const mp4Buf = Buffer.from("0123456789abcdefghijklmnopqrstuvwxyz", "ascii");
      const storedCampaign = await storeCampaignMediaDurable({
        fileName: "ws_r2_rel_r2_clip.mp4",
        buffer: mp4Buf,
        contentType: "video/mp4",
        category: "campaign_motion",
        workspaceId: "ws_r2",
        releaseId: "rel_r2",
        retention: "delivered",
      });

      assert.equal(storedCampaign.driver, "s3_compatible");
      assert.equal(storedCampaign.replicatedRemote, true);
      assert.ok(r2.objects.has("ws_r2_rel_r2_clip.mp4"));
      assert.ok(r2.objects.has(".meta/ws_r2_rel_r2_clip.mp4.json"));

      // Wipe local scratch dir to simulate cold Vercel invocation
      fs.rmSync(process.env.KEEDOHUB_COVER_DIR!, { recursive: true, force: true });
      const recoveredMeta = await readCampaignMediaMetadataDurable("ws_r2_rel_r2_clip.mp4");
      assert.ok(recoveredMeta);
      assert.equal(recoveredMeta.workspaceId, "ws_r2");
      assert.equal(recoveredMeta.releaseId, "rel_r2");
      assert.equal(recoveredMeta.category, "campaign_motion");
      assert.equal(recoveredMeta.retention, "delivered");

      // Stream MP4 range directly from R2
      const mp4App = express();
      mp4App.get("/", (req, res) => {
        void streamCampaignMediaFromStorage(req, res, "ws_r2_rel_r2_clip.mp4", {
          contentType: "video/mp4",
          cacheControl: "private, max-age=300",
        }).then((ok) => {
          if (!ok && !res.headersSent) res.status(404).end();
        });
      });
      const mp4Server = http.createServer(mp4App);
      await new Promise<void>((resolve) => mp4Server.listen(0, "127.0.0.1", resolve));
      const { port } = mp4Server.address() as any;

      try {
        const res = await fetch(`http://127.0.0.1:${port}/`, {
          headers: { Range: "bytes=4-11" },
        });
        assert.equal(res.status, 206);
        assert.equal(res.headers.get("content-range"), `bytes 4-11/${mp4Buf.length}`);
        assert.equal(await res.text(), "456789ab");
      } finally {
        mp4Server.close();
      }

      // Delete removes both media and metadata from R2
      assert.equal(await deleteCampaignMediaDurable("ws_r2_rel_r2_clip.mp4"), true);
      assert.equal(r2.objects.has("ws_r2_rel_r2_clip.mp4"), false);
      assert.equal(r2.objects.has(".meta/ws_r2_rel_r2_clip.mp4.json"), false);

      // Cover upload writes straight to R2
      const coverBuf = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
      const storedCover = await storeCoverImageDurable({
        workspaceId: "ws_r2",
        releaseId: "rel_r2",
        ext: ".png",
        buffer: coverBuf,
        contentType: "image/png",
      });
      assert.equal(storedCover.driver, "s3_compatible");
      assert.ok(r2.objects.has(storedCover.fileName));
    });
  });
});
