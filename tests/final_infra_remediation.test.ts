import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import express from "express";
import {
  createEmptyDatabase,
  PostgresStore,
  resetActiveStore,
  setActiveStore,
  type DatabaseStore,
} from "../server/db/persistence";
import { db } from "../server/db";
import { createApiApp } from "../server/app";
import { getServerlessApp, resetServerlessAppCache } from "../server/serverless";
import {
  setObjectStorageFetchOverride,
  createPresignedObjectUrl,
} from "../server/audio/objectStorageClient";
import {
  deletePrivateAudioResult,
  mintAudioAccessToken,
  streamPrivateAudioWithRange,
} from "../server/audio/audioStorage";
import { deleteStoredCoverDurable } from "../server/audio/imageInspector";
import { storeCampaignMediaDurable } from "../server/audio/campaignObjectStorage";
import { inspectStoredPrivateAudioFileDurable } from "../server/audio/audioInspector";
import { inspectReleaseDistributionReadinessDurable } from "../server/distribution/releaseReadinessInspector";

function createFakeWavBuffer(params: {
  sampleRate?: number;
  bitDepth?: number;
  channels?: number;
  dataBytes?: number;
} = {}): Buffer {
  const sampleRate = params.sampleRate ?? 44100;
  const bitDepth = params.bitDepth ?? 16;
  const channels = params.channels ?? 2;
  const dataBytes = params.dataBytes ?? 4096;
  const byteRate = (sampleRate * channels * bitDepth) / 8;
  const blockAlign = (channels * bitDepth) / 8;
  const buf = Buffer.alloc(44 + dataBytes);
  buf.write("RIFF", 0, "ascii");
  buf.writeUInt32LE(36 + dataBytes, 4);
  buf.write("WAVE", 8, "ascii");
  buf.write("fmt ", 12, "ascii");
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); // PCM
  buf.writeUInt16LE(channels, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(byteRate, 28);
  buf.writeUInt16LE(blockAlign, 32);
  buf.writeUInt16LE(bitDepth, 34);
  buf.write("data", 36, "ascii");
  buf.writeUInt32LE(dataBytes, 40);
  return buf;
}

/**
 * Minimal in-memory PostgreSQL Pool simulator matching PostgresStore's SQL queries
 * (advisory locks, kh_sync_state versioning, UNNEST upserts, targeted DELETE ANY()).
 */
function createMockPgPool() {
  const tables = new Map<string, Map<string, { id: string; workspace_id: string | null; payload: any }>>();
  const syncState = new Map<string, number>();

  const ensureTable = (name: string) => {
    if (!tables.has(name)) tables.set(name, new Map());
    return tables.get(name)!;
  };

  const runQuery = async (sql: string, params: any[] = []): Promise<{ rows: any[]; rowCount: number }> => {
    const q = sql.trim();
    if (
      q === "BEGIN" ||
      q === "COMMIT" ||
      q === "ROLLBACK" ||
      q.startsWith("SET LOCAL ") ||
      q.startsWith("SELECT pg_advisory_xact_lock") ||
      q.startsWith("CREATE ") ||
      q.startsWith("ALTER TABLE") ||
      q.startsWith("DROP POLICY")
    ) {
      return { rows: [], rowCount: 0 };
    }

    if (q.startsWith('SELECT version FROM "kh_sync_state" WHERE collection = $1')) {
      const col = String(params[0] ?? "");
      const ver = syncState.get(col);
      return ver !== undefined ? { rows: [{ version: String(ver) }], rowCount: 1 } : { rows: [], rowCount: 0 };
    }

    if (q.startsWith('SELECT collection, version FROM "kh_sync_state"')) {
      const filterCols: string[] | null = Array.isArray(params[0]) ? params[0] : null;
      const rows = [...syncState.entries()]
        .filter(([col]) => !filterCols || filterCols.includes(col))
        .map(([collection, version]) => ({ collection, version: String(version) }));
      return { rows, rowCount: rows.length };
    }

    if (q.startsWith('INSERT INTO "kh_sync_state"')) {
      if (!Array.isArray(params[0])) {
        const col = String(params[0] ?? "");
        const ver = Math.max(syncState.get(col) ?? 0, Number(params[1]) || 1);
        syncState.set(col, ver);
        return { rows: [{ collection: col, version: String(ver) }], rowCount: 1 };
      }
      const cols: string[] = params[0] || [];
      const rows = cols.map((col) => {
        const next = (syncState.get(col) ?? 0) + 1;
        syncState.set(col, next);
        return { collection: col, version: String(next) };
      });
      return { rows, rowCount: rows.length };
    }

    const delMatch = q.match(/^DELETE FROM "([^"]+)" WHERE id = ANY\(\$1::text\[\]\)/);
    if (delMatch) {
      const tbl = ensureTable(delMatch[1]);
      const ids: string[] = params[0] || [];
      let count = 0;
      for (const id of ids) {
        if (tbl.delete(id)) count++;
      }
      return { rows: [], rowCount: count };
    }

    const upsertBatchMatch = q.match(/^INSERT INTO "([^"]+)" \(id, workspace_id, payload, updated_at\)\s+SELECT/);
    if (upsertBatchMatch) {
      const tbl = ensureTable(upsertBatchMatch[1]);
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

    const psUpsert = q.match(/^INSERT INTO "kh_platform_settings"/);
    if (psUpsert) {
      ensureTable("kh_platform_settings").set("global", {
        id: "global",
        workspace_id: null,
        payload: JSON.parse(params[0]),
      });
      return { rows: [], rowCount: 1 };
    }

    const selectPs = q.match(/^SELECT (?:id, workspace_id, )?payload FROM "kh_platform_settings"/);
    if (selectPs) {
      const row = ensureTable("kh_platform_settings").get("global");
      return { rows: row ? [row] : [], rowCount: row ? 1 : 0 };
    }

    const selectAll = q.match(/^SELECT id, workspace_id, payload FROM "([^"]+)"$/);
    if (selectAll) {
      const rows = [...ensureTable(selectAll[1]).values()];
      return { rows, rowCount: rows.length };
    }

    return { rows: [], rowCount: 0 };
  };

  const pool = {
    query: runQuery,
    connect: async () => ({ query: runQuery, release: () => undefined }),
    end: async () => undefined,
  } as any;

  return { pool, tables, syncState };
}

function createMockR2() {
  const objects = new Map<string, { body: Buffer; contentType: string }>();
  const deleteCalls: string[] = [];
  const headCalls: string[] = [];
  let failPutMatching: ((key: string) => number | null) | null = null;
  let failDeleteMatching: ((key: string) => number | null) | null = null;
  let virtualSizeOverrides = new Map<string, number>();

  const extractKey = (input: URL | RequestInfo): string => {
    const url = input instanceof URL ? input : new URL(String(input));
    const parts = url.pathname.split("/").filter(Boolean);
    return parts.slice(1).map((p) => decodeURIComponent(p)).join("/");
  };

  const fetchMock: typeof fetch = async (input, init) => {
    const method = (init?.method || "GET").toUpperCase();
    const key = extractKey(input as URL);
    const headers = (init?.headers || {}) as Record<string, string>;

    if (method === "PUT") {
      const failStatus = failPutMatching?.(key);
      if (failStatus) return new Response("Simulated failure", { status: failStatus });
      const rawBody = init?.body ? Buffer.from(init.body as Uint8Array) : Buffer.alloc(0);
      objects.set(key, {
        body: rawBody,
        contentType: headers["Content-Type"] || "application/octet-stream",
      });
      return new Response(null, { status: 200, headers: { etag: `"etag-${rawBody.length}"` } });
    }

    if (method === "HEAD") {
      headCalls.push(key);
      const entry = objects.get(key);
      if (!entry) return new Response(null, { status: 404 });
      const reportedSize = virtualSizeOverrides.get(key) ?? entry.body.length;
      return new Response(null, {
        status: 200,
        headers: {
          "content-length": String(reportedSize),
          "content-type": entry.contentType,
          etag: `"etag-${reportedSize}"`,
        },
      });
    }

    if (method === "DELETE") {
      deleteCalls.push(key);
      const failStatus = failDeleteMatching?.(key);
      if (failStatus) return new Response("Simulated delete failure", { status: failStatus });
      const existed = objects.delete(key);
      return new Response(null, { status: existed ? 204 : 404 });
    }

    if (method === "GET") {
      const entry = objects.get(key);
      if (!entry) return new Response("Not Found", { status: 404 });
      const range = headers.Range || headers.range;
      if (range) {
        const m = /^bytes=(\d+)-(\d*)$/i.exec(range.trim());
        if (m) {
          const start = Number(m[1]);
          const end = m[2] ? Math.min(entry.body.length - 1, Number(m[2])) : entry.body.length - 1;
          if (start >= entry.body.length || start > end) {
            return new Response(null, {
              status: 416,
              headers: { "content-range": `bytes */${entry.body.length}` },
            });
          }
          const slice = entry.body.subarray(start, end + 1);
          return new Response(new Uint8Array(slice), {
            status: 206,
            headers: {
              "content-type": entry.contentType,
              "content-length": String(slice.length),
              "content-range": `bytes ${start}-${end}/${entry.body.length}`,
              "accept-ranges": "bytes",
            },
          });
        }
      }
      return new Response(new Uint8Array(entry.body), {
        status: 200,
        headers: {
          "content-type": entry.contentType,
          "content-length": String(entry.body.length),
          "accept-ranges": "bytes",
        },
      });
    }

    return new Response("Unsupported", { status: 405 });
  };

  return {
    objects,
    deleteCalls,
    headCalls,
    virtualSizeOverrides,
    setFailPut: (fn: ((key: string) => number | null) | null) => {
      failPutMatching = fn;
    },
    setFailDelete: (fn: ((key: string) => number | null) | null) => {
      failDeleteMatching = fn;
    },
    fetchMock,
  };
}

describe("Final Infrastructure Remediation — Regression Suite", () => {
  const envBackup: Record<string, string | undefined> = {};
  let tmpDir = "";

  const setEnv = (vars: Record<string, string | undefined>) => {
    for (const [k, v] of Object.entries(vars)) {
      if (!(k in envBackup)) envBackup[k] = process.env[k];
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  };

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "kh_final_rem_"));
    setEnv({
      KEEDOHUB_PRIVATE_AUDIO_DIR: path.join(tmpDir, "private_audio"),
      KEEDOHUB_COVER_DIR: path.join(tmpDir, "covers"),
      KEEDOHUB_JSON_DB_PATH: path.join(tmpDir, "db.json"),
      KEEDOHUB_AUDIO_SIGNING_SECRET: "a_very_strong_test_signing_secret_minimum_32_chars_long",
      SESSION_SECRET: "another_very_strong_session_secret_minimum_32_chars_long",
      CAMPAIGN_MEDIA_SIGNING_SECRET: "campaign_media_signing_secret_minimum_32_chars_long_1234",
      KEEDOHUB_OBJECT_STORAGE_DRIVER: "r2",
      OBJECT_STORAGE_ENDPOINT: "https://acct123.r2.cloudflarestorage.com",
      OBJECT_STORAGE_BUCKET: "keedohub-private-test",
      OBJECT_STORAGE_ACCESS_KEY_ID: "test-access-key",
      OBJECT_STORAGE_SECRET_ACCESS_KEY: "test-secret-key",
      OBJECT_STORAGE_REGION: undefined,
      ALLOW_EPHEMERAL_JSON_FALLBACK: "true",
    });
  });

  afterEach(() => {
    setObjectStorageFetchOverride(null);
    resetServerlessAppCache();
    resetActiveStore();
    for (const [k, v] of Object.entries(envBackup)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    for (const k of Object.keys(envBackup)) delete envBackup[k];
    if (tmpDir && fs.existsSync(tmpDir)) {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  describe("1. Neon PostgreSQL Concurrent Deletion & Merge Safety", () => {
    it("does NOT resurrect a row deleted by another instance when stale instance inserts a new row", async () => {
      const mockPg = createMockPgPool();
      const seedUser = { id: "usr_1", email: "one@example.com", fullName: "One" } as any;
      mockPg.tables.set("kh_users", new Map([["usr_1", { id: "usr_1", workspace_id: null, payload: seedUser }]]));
      mockPg.syncState.set("users", 1);

      const storeA = new PostgresStore("postgres://mock/neondb", mockPg.pool);
      const storeB = new PostgresStore("postgres://mock/neondb", mockPg.pool);
      await storeA.initialize();
      await storeB.initialize();

      // Instance B deletes usr_1
      const dataB = storeB.load();
      dataB.users = [];
      storeB.save(dataB);
      await storeB.flush();
      assert.equal(mockPg.tables.get("kh_users")!.has("usr_1"), false);

      // Stale Instance A (still holding usr_1 untouched) inserts usr_2
      const dataA = storeA.load();
      dataA.users.push({ id: "usr_2", email: "two@example.com", fullName: "Two" } as any);
      storeA.save(dataA);
      await storeA.flush();

      const finalUsers = mockPg.tables.get("kh_users")!;
      assert.equal(finalUsers.has("usr_1"), false, "usr_1 deleted by B must NOT be resurrected by stale A");
      assert.equal(finalUsers.has("usr_2"), true, "usr_2 inserted by A must be preserved");
    });

    it("preserves legitimate concurrent updates, inserts, and platform_settings merges", async () => {
      const mockPg = createMockPgPool();
      mockPg.tables.set(
        "kh_users",
        new Map([["usr_1", { id: "usr_1", workspace_id: null, payload: { id: "usr_1", fullName: "Original" } }]])
      );
      mockPg.syncState.set("users", 1);

      const storeA = new PostgresStore("postgres://mock/neondb", mockPg.pool);
      const storeB = new PostgresStore("postgres://mock/neondb", mockPg.pool);
      await storeA.initialize();
      await storeB.initialize();

      // B inserts usr_3 and updates maintenanceMode
      const dataB = storeB.load();
      dataB.users.push({ id: "usr_3", fullName: "Three" } as any);
      dataB.platform_settings.maintenanceMode = true;
      storeB.save(dataB);
      await storeB.flush();

      // A updates usr_1 and updates maxUploadSizeMb
      const dataA = storeA.load();
      dataA.users[0].fullName = "Updated By A";
      dataA.platform_settings.maxUploadSizeMb = 200;
      storeA.save(dataA);
      await storeA.flush();

      const finalUsers = mockPg.tables.get("kh_users")!;
      assert.equal(finalUsers.get("usr_1")?.payload.fullName, "Updated By A");
      assert.equal(finalUsers.get("usr_3")?.payload.fullName, "Three");
      const finalSettings = mockPg.tables.get("kh_platform_settings")!.get("global")!.payload;
      assert.equal(finalSettings.maintenanceMode, true);
      assert.equal(finalSettings.maxUploadSizeMb, 200);
    });
  });

  describe("2 & 3. Serverless DB Refresh Failure Handling & Lightweight /api/health", () => {
    it("skips sync on /api/health, fails closed with 503 DB_REFRESH_FAILED without leaking secrets, and lets /api/ready report degraded", async () => {
      let syncCalls = 0;
      const baseData = createEmptyDatabase();
      const failingStore: DatabaseStore = {
        kind: "postgres",
        label: "Failing PG Mock",
        initialize: async () => undefined,
        load: () => baseData,
        save: () => undefined,
        hasPendingWrites: () => false,
        syncIfChanged: async () => {
          syncCalls++;
          throw new Error("Connection refused to postgres://admin:SUPER_SECRET_PASSWORD@ep-neon.neon.tech/neondb");
        },
        healthCheck: async () => ({
          ok: false,
          engine: "postgres",
          latencyMs: 5,
          details: "connection refused",
        }),
        shutdown: async () => undefined,
      };
      setActiveStore(failingStore);
      resetServerlessAppCache();

      const app = await getServerlessApp();
      const server = http.createServer(app);
      await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
      const { port } = server.address() as any;

      try {
        // /api/health MUST stay 200 and MUST NOT call syncIfChanged
        const healthRes = await fetch(`http://127.0.0.1:${port}/api/health`);
        assert.equal(healthRes.status, 200);
        assert.equal(syncCalls, 0, "/api/health must not trigger PostgreSQL sync");

        // Mutating route MUST fail closed with 503 DB_REFRESH_FAILED and leak zero secrets
        const mutRes = await fetch(`http://127.0.0.1:${port}/api/auth/login`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: "a@b.com", password: "test" }),
        });
        assert.equal(mutRes.status, 503);
        const mutText = await mutRes.text();
        const mutJson = JSON.parse(mutText);
        assert.equal(mutJson.code, "DB_REFRESH_FAILED");
        assert.equal(mutText.includes("SUPER_SECRET_PASSWORD"), false);
        assert.equal(mutText.includes("postgres://"), false);
        assert.equal(syncCalls, 1);

        // /api/ready executes its own probe and returns structured 503 degraded
        const readyRes = await fetch(`http://127.0.0.1:${port}/api/ready`);
        assert.equal(readyRes.status, 503);
        const readyJson = await readyRes.json();
        assert.equal(readyJson.status, "degraded");
        assert.equal(readyJson.checks.persistence.ok, false);
      } finally {
        server.close();
      }
    });
  });

  describe("4 & 5. Direct-to-R2 Presigned Audio Uploads & Short-Lived GET Redirects", () => {
    it("enforces presign, actual size, expired cleanup, magic-byte rejection, completion, and authenticated 302 GET redirect", async () => {
      const r2 = createMockR2();
      setObjectStorageFetchOverride(r2.fetchMock);
      resetActiveStore();
      await db.initialize();

      const user = db.createUser(`presign_${Date.now()}@keedohub.test`, "StrongPass!2026", "Presign Artist");
      const session = db.createSession(user.id);
      const ws = db.createWorkspace(user.id, "Presign Records", "artist");
      const release = db.createRelease(ws.id, {
        title: "R2 Direct Master",
        format: "single",
        status: "draft",
      } as any);

      const app = createApiApp();
      const server = http.createServer(app);
      await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
      const { port } = server.address() as any;
      const base = `http://127.0.0.1:${port}`;
      const authHeaders = {
        Authorization: `Bearer ${session.token}`,
        "Content-Type": "application/json",
      };

      try {
        // 1. Valid presign intent
        const wavBuf = createFakeWavBuffer({ sampleRate: 44100, bitDepth: 16, channels: 2 });
        const presignRes = await fetch(`${base}/api/workspaces/${ws.id}/releases/${release.id}/audio/presign`, {
          method: "POST",
          headers: authHeaders,
          body: JSON.stringify({
            fileName: "master.wav",
            contentType: "audio/wav",
            fileSizeBytes: wavBuf.length,
          }),
        });
        assert.equal(presignRes.status, 201);
        const presign = await presignRes.json();
        assert.ok(presign.uploadId);
        assert.ok(presign.uploadUrl.includes("X-Amz-Signature="));
        assert.ok(presign.uploadUrl.includes("content-type"));
        assert.equal(presign.headers["Content-Type"], "audio/wav");

        // 2. Completing before uploading object returns 400 UPLOAD_OBJECT_MISSING
        const missingRes = await fetch(`${base}/api/workspaces/${ws.id}/releases/${release.id}/audio/complete`, {
          method: "POST",
          headers: authHeaders,
          body: JSON.stringify({ uploadId: presign.uploadId }),
        });
        assert.equal(missingRes.status, 400);
        assert.equal((await missingRes.json()).code, "UPLOAD_OBJECT_MISSING");

        // 3. Disguised PNG uploaded as .wav is rejected AND deleted from R2
        const pending1 = db.getPendingAudioUpload(presign.uploadId, ws.id)!;
        const fakePng = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64)]);
        r2.objects.set(pending1.objectKey, { body: fakePng, contentType: "audio/wav" });
        const badMagicRes = await fetch(`${base}/api/workspaces/${ws.id}/releases/${release.id}/audio/complete`, {
          method: "POST",
          headers: authHeaders,
          body: JSON.stringify({ uploadId: presign.uploadId }),
        });
        assert.equal(badMagicRes.status, 400);
        assert.equal((await badMagicRes.json()).code, "INVALID_AUDIO_SIGNATURE");
        assert.equal(r2.objects.has(pending1.objectKey), false, "Invalid upload must be cleaned up from R2");
        assert.equal(db.getPendingAudioUpload(presign.uploadId, ws.id)?.status, "rejected");

        // 4. Spoofed small declared size with oversized actual R2 object returns 413 AND deletes from R2
        const presignOversize = await (
          await fetch(`${base}/api/workspaces/${ws.id}/releases/${release.id}/audio/presign`, {
            method: "POST",
            headers: authHeaders,
            body: JSON.stringify({ fileName: "huge.wav", contentType: "audio/wav", fileSizeBytes: 1024 }),
          })
        ).json();
        const pendingOver = db.getPendingAudioUpload(presignOversize.uploadId, ws.id)!;
        r2.objects.set(pendingOver.objectKey, { body: wavBuf, contentType: "audio/wav" });
        r2.virtualSizeOverrides.set(pendingOver.objectKey, pendingOver.maxAllowedBytes + 1024);
        const overRes = await fetch(`${base}/api/workspaces/${ws.id}/releases/${release.id}/audio/complete`, {
          method: "POST",
          headers: authHeaders,
          body: JSON.stringify({ uploadId: presignOversize.uploadId }),
        });
        assert.equal(overRes.status, 413);
        assert.equal(r2.objects.has(pendingOver.objectKey), false, "Oversized upload must be cleaned up from R2");
        r2.virtualSizeOverrides.clear();

        // 5. Expired upload returns 410 UPLOAD_EXPIRED AND cleans up R2
        const presignExp = await (
          await fetch(`${base}/api/workspaces/${ws.id}/releases/${release.id}/audio/presign`, {
            method: "POST",
            headers: authHeaders,
            body: JSON.stringify({ fileName: "exp.wav", contentType: "audio/wav", fileSizeBytes: wavBuf.length }),
          })
        ).json();
        const pendingExp = db.getPendingAudioUpload(presignExp.uploadId, ws.id)!;
        r2.objects.set(pendingExp.objectKey, { body: wavBuf, contentType: "audio/wav" });
        db.updatePendingAudioUpload(presignExp.uploadId, ws.id, {
          expiresAt: new Date(Date.now() - 5000).toISOString(),
        });
        const expRes = await fetch(`${base}/api/workspaces/${ws.id}/releases/${release.id}/audio/complete`, {
          method: "POST",
          headers: authHeaders,
          body: JSON.stringify({ uploadId: presignExp.uploadId }),
        });
        assert.equal(expRes.status, 410);
        assert.equal(r2.objects.has(pendingExp.objectKey), false);

        // 6. Valid direct WAV upload finalizes cleanly, computes real SHA-256, and attaches to release
        const presignOk = await (
          await fetch(`${base}/api/workspaces/${ws.id}/releases/${release.id}/audio/presign`, {
            method: "POST",
            headers: authHeaders,
            body: JSON.stringify({ fileName: "final_master.wav", contentType: "audio/wav", fileSizeBytes: wavBuf.length }),
          })
        ).json();
        const pendingOk = db.getPendingAudioUpload(presignOk.uploadId, ws.id)!;
        r2.objects.set(pendingOk.objectKey, { body: wavBuf, contentType: "audio/wav" });
        const okRes = await fetch(`${base}/api/workspaces/${ws.id}/releases/${release.id}/audio/complete`, {
          method: "POST",
          headers: authHeaders,
          body: JSON.stringify({ uploadId: presignOk.uploadId }),
        });
        assert.equal(okRes.status, 201);
        const okJson = await okRes.json();
        assert.equal(okJson.verifiedSizeBytes, wavBuf.length);
        assert.equal(okJson.sha256Computed, true);
        assert.equal(okJson.asset.sha256, crypto.createHash("sha256").update(wavBuf).digest("hex"));

        // 7. Unauthenticated stream request MUST be rejected with 403 (never redirected)
        const unauthStream = await fetch(`${base}/api/audio/stream/${okJson.asset.id}?redirect=1`, {
          redirect: "manual",
        });
        assert.equal(unauthStream.status, 403);

        // 8. Authenticated signed stream with ?redirect=1 returns 302 to short-lived presigned R2 GET URL
        const minted = mintAudioAccessToken({
          assetId: okJson.asset.id,
          workspaceId: ws.id,
          userId: user.id,
        });
        const redirRes = await fetch(
          `${base}/api/audio/stream/${okJson.asset.id}?token=${encodeURIComponent(minted.token)}&redirect=1`,
          { redirect: "manual" }
        );
        assert.equal(redirRes.status, 302);
        const location = redirRes.headers.get("location") || "";
        assert.ok(location.includes("r2.cloudflarestorage.com"));
        assert.ok(location.includes("X-Amz-Expires=60"));
        assert.equal(redirRes.headers.get("cache-control"), "private, no-store");
        assert.equal(redirRes.headers.get("referrer-policy"), "no-referrer");
      } finally {
        server.close();
      }
    });
  });

  describe("6. Awaited R2 Deletions, Recoverable Failure Queue & Orphan Cleanup", () => {
    it("records failed R2 deletes in storage_delete_queue and resolves them on flushStorageDeletions()", async () => {
      const r2 = createMockR2();
      setObjectStorageFetchOverride(r2.fetchMock);
      resetActiveStore();
      await db.initialize();

      const audioKey = "ws_del/rel_del_1.wav";
      const coverKey = "ws_del_rel_del_cover.png";
      r2.objects.set(`private-audio/${audioKey}`, { body: createFakeWavBuffer(), contentType: "audio/wav" });
      r2.objects.set(coverKey, { body: Buffer.from([1, 2, 3]), contentType: "image/png" });

      // Simulate transient R2 500 on DELETE
      r2.setFailDelete(() => 500);
      const audioDel = await deletePrivateAudioResult(audioKey);
      assert.equal(audioDel.remoteOk, false);
      const coverDel = await deleteStoredCoverDurable(coverKey);
      assert.equal(coverDel.remoteOk, false);
      assert.equal(db.getStorageDeleteQueue().length, 2);

      // Recovery: once R2 accepts DELETE, flushStorageDeletions drains queue cleanly
      r2.setFailDelete(null);
      const flushed = await db.flushStorageDeletions();
      assert.equal(flushed.deleted, 2);
      assert.equal(flushed.failed, 0);
      assert.equal(db.getStorageDeleteQueue().length, 0);
      assert.equal(r2.objects.has(`private-audio/${audioKey}`), false);
      assert.equal(r2.objects.has(coverKey), false);
    });

    it("cleans up uploaded campaign media object if .meta/*.json upload fails", async () => {
      const r2 = createMockR2();
      setObjectStorageFetchOverride(r2.fetchMock);
      r2.setFailPut((key) => (key.startsWith(".meta/") ? 500 : null));

      await assert.rejects(() =>
        storeCampaignMediaDurable({
          fileName: "orphan_guard.mp4",
          buffer: Buffer.from("mp4-bytes"),
          contentType: "video/mp4",
          category: "campaign_motion",
          workspaceId: "ws_1",
          releaseId: "rel_1",
        })
      );
      assert.equal(r2.objects.has("orphan_guard.mp4"), false, "Orphan media object must be deleted on meta failure");
    });
  });

  describe("7. R2-Backed Durable Audio & Release Readiness Inspection", () => {
    it("inspects WAV audio metadata and SHA-256 directly from R2 without local files, and handles >64MB via Range", async () => {
      const r2 = createMockR2();
      setObjectStorageFetchOverride(r2.fetchMock);
      resetActiveStore();
      await db.initialize();

      const wavBuf = createFakeWavBuffer({ sampleRate: 48000, bitDepth: 24, channels: 2 });
      const wavSha = crypto.createHash("sha256").update(wavBuf).digest("hex");
      const storageKey = "ws_insp/rel_insp_master.wav";
      r2.objects.set(`private-audio/${storageKey}`, { body: wavBuf, contentType: "audio/wav" });

      const inspected = await inspectStoredPrivateAudioFileDurable(storageKey, wavSha);
      assert.equal(inspected.readable, true);
      assert.equal(inspected.fileExists, true);
      assert.equal(inspected.actualFormat, "WAV");
      assert.equal(inspected.lossless, true);
      assert.equal(inspected.sampleRateHz, 48000);
      assert.equal(inspected.bitDepth, 24);
      assert.equal(inspected.channels, 2);
      assert.equal(inspected.sha256Matches, true);

      // End-to-end release readiness inspector succeeds with zero local audio file
      const user = db.createUser(`insp_${Date.now()}@keedohub.test`, "StrongPass!2026", "Insp Artist");
      const ws = db.createWorkspace(user.id, "Insp Records", "artist");
      const rel = db.createRelease(ws.id, { title: "R2 Inspected Single", format: "single", status: "draft" } as any);
      const attached = db.attachReleaseMasterAudio(ws.id, rel.id, {
        name: "master_48_24.wav",
        category: "audio",
        url: "",
        size: wavBuf.length,
        mimeType: "audio/wav",
        fileExtension: ".wav",
        sha256: wavSha,
        storageKey,
        formatLabel: "WAV",
      });
      const report = await inspectReleaseDistributionReadinessDurable({
        release: attached.release,
        assets: db.getAssets(ws.id),
      });
      const trackCheck = report.audio.tracks[0];
      assert.ok(trackCheck);
      assert.equal(trackCheck.formatDetected, "WAV");
      assert.equal(trackCheck.sha256Matches, true);

      // >64 MB remote file uses Range header read and honestly skips full-file SHA-256
      r2.virtualSizeOverrides.set(`private-audio/${storageKey}`, 70 * 1024 * 1024);
      const largeInspected = await inspectStoredPrivateAudioFileDurable(storageKey, wavSha);
      assert.equal(largeInspected.readable, true);
      assert.equal(largeInspected.actualFormat, "WAV");
      assert.equal(largeInspected.sizeBytes, 70 * 1024 * 1024);
      assert.equal(largeInspected.sha256Matches, undefined);
      assert.ok(largeInspected.warnings.some((w) => w.includes("64 MB")));
    });
  });

  describe("Presigned URL Helper — Signed Content-Type & Response Headers", () => {
    it("signs content-type on PUT and response headers on GET", () => {
      const putSigned = createPresignedObjectUrl({
        method: "PUT",
        key: "private-audio/ws/test.wav",
        contentType: "audio/wav",
        expiresInSeconds: 300,
      });
      assert.ok(putSigned.url.includes("X-Amz-SignedHeaders=content-type%3Bhost"));
      assert.equal(putSigned.signedHeaders["Content-Type"], "audio/wav");

      const getSigned = createPresignedObjectUrl({
        method: "GET",
        key: "private-audio/ws/test.wav",
        expiresInSeconds: 60,
        responseContentType: "audio/wav",
        responseContentDisposition: 'inline; filename="test.wav"',
      });
      assert.ok(getSigned.url.includes("response-content-type=audio%2Fwav"));
      assert.ok(getSigned.url.includes("response-content-disposition="));
    });
  });
});
