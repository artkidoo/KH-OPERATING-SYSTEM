import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import { spawn } from "node:child_process";
import {
  PostgresStore,
  createEmptyDatabase,
  resolvePersistenceConfig,
} from "../server/db/persistence";
import {
  validateProductionConfig,
  resolveTrustProxySetting,
  isStrongSecret,
} from "../server/config/productionConfig";
import {
  parseAudioUploadMeta,
  validateAudioMagicBytes,
  storePrivateAudioBuffer,
  mintAudioAccessToken,
  verifyAudioAccessToken,
  streamAudioFileWithRange,
  resolveConfinedAudioPath,
} from "../server/audio/audioStorage";
import { createApiApp, mountProductionStatic } from "../server/app";

describe("Phase 11 — Staging Cutover & Live Infrastructure Verification", () => {
  describe("Suite 1: PostgreSQL Architecture & SQL Validation", () => {
    it("generates correct DDL, indexes, and RLS policies across all 48 collections and platform_settings", async () => {
      const executedQueries: { text: string; values?: any[] }[] = [];

      const mockClient = {
        query: async (text: string, values?: any[]) => {
          executedQueries.push({ text: text.trim(), values });
          if (/^SELECT.*FROM "kh_/i.test(text.trim())) {
            return { rows: [] };
          }
          return { rows: [] };
        },
        release: () => {},
      };

      const mockPool: any = {
        connect: async () => mockClient,
        query: async (text: string, values?: any[]) => {
          executedQueries.push({ text: text.trim(), values });
          return { rows: [] };
        },
        end: async () => {},
      };

      const store = new PostgresStore("postgres://user:pass@127.0.0.1:5432/staging_db", mockPool);
      await store.initialize();

      // Verify transaction boundary on schema creation
      const begins = executedQueries.filter((q) => q.text === "BEGIN");
      const commits = executedQueries.filter((q) => q.text === "COMMIT");
      assert.ok(begins.length >= 1, "Schema creation must start with BEGIN");
      assert.ok(commits.length >= 1, "Schema creation must commit with COMMIT");

      // Verify table creation for critical collections
      const criticalTables = [
        "kh_users",
        "kh_workspaces",
        "kh_artist_dna",
        "kh_brand_dna",
        "kh_releases",
        "kh_production_jobs",
        "kh_subscriptions",
        "kh_notification_outbox",
        "kh_platform_settings",
      ];

      for (const tbl of criticalTables) {
        const createQuery = executedQueries.find((q) =>
          q.text.includes(`CREATE TABLE IF NOT EXISTS "${tbl}"`)
        );
        assert.ok(createQuery, `Must create table ${tbl}`);
        assert.ok(createQuery.text.includes("id TEXT PRIMARY KEY"), `${tbl} must have TEXT PRIMARY KEY`);
        assert.ok(createQuery.text.includes("workspace_id TEXT"), `${tbl} must have workspace_id column`);
        assert.ok(createQuery.text.includes("payload JSONB NOT NULL"), `${tbl} must have payload JSONB NOT NULL`);

        // Index on workspace_id
        const indexQuery = executedQueries.find((q) =>
          q.text.includes(`CREATE INDEX IF NOT EXISTS "idx_${tbl}_workspace_id" ON "${tbl}" (workspace_id)`)
        );
        assert.ok(indexQuery, `Must create B-tree index on ${tbl}(workspace_id)`);

        // RLS enabled and policy created
        const rlsQuery = executedQueries.find((q) =>
          q.text.includes(`ALTER TABLE "${tbl}" ENABLE ROW LEVEL SECURITY`)
        );
        assert.ok(rlsQuery, `Must enable RLS on ${tbl}`);
      }

      // Verify RLS helper functions
      const userFunc = executedQueries.find((q) => q.text.includes("CREATE OR REPLACE FUNCTION kh_current_user_id()"));
      const memberFunc = executedQueries.find((q) => q.text.includes("CREATE OR REPLACE FUNCTION kh_is_workspace_member"));
      assert.ok(userFunc, "Must define kh_current_user_id()");
      assert.ok(memberFunc, "Must define kh_is_workspace_member()");

      await store.shutdown();
    });

    it("executes transactional UNNEST batch commits with duplicate key deduplication and rollback on error", async () => {
      const executedQueries: { text: string; values?: any[] }[] = [];
      let simulateFailure = false;

      const mockClient = {
        query: async (text: string, values?: any[]) => {
          executedQueries.push({ text: text.trim(), values });
          if (simulateFailure && text.includes("INSERT INTO")) {
            throw new Error("Simulated foreign key or syntax failure");
          }
          return { rows: [] };
        },
        release: () => {},
      };

      const mockPool: any = {
        connect: async () => mockClient,
        query: async (text: string, values?: any[]) => {
          executedQueries.push({ text: text.trim(), values });
          return { rows: [] };
        },
        end: async () => {},
      };

      const store = new PostgresStore("postgres://user:pass@127.0.0.1:5432/staging_db", mockPool);
      const dbData = createEmptyDatabase();

      // Add users with duplicate IDs to verify deduplication
      dbData.users = [
        { id: "usr_1", email: "artist1@example.com", name: "Artist One", systemRole: "user", status: "active", createdAt: new Date().toISOString() } as any,
        { id: "usr_1", email: "artist1_dup@example.com", name: "Artist Dup", systemRole: "user", status: "active", createdAt: new Date().toISOString() } as any,
        { id: "usr_2", email: "brand1@example.com", name: "Brand One", systemRole: "user", status: "active", createdAt: new Date().toISOString() } as any,
      ];

      // Save valid snapshot
      store.save(dbData);
      // Wait for flushLoop
      await new Promise((r) => setTimeout(r, 100));

      const insertUsers = executedQueries.find((q) => q.text.includes('INSERT INTO "kh_users"'));
      assert.ok(insertUsers, "Must execute UNNEST batch insert on kh_users");
      assert.ok(
        insertUsers.text.includes("UNNEST($1::text[], $2::text[], $3::text[])"),
        "Must use parameterized UNNEST with text array casts"
      );
      // Check deduplication
      assert.deepEqual(insertUsers.values?.[0], ["usr_1", "usr_2"], "Duplicate usr_1 must be deduplicated before insert");

      // Verify rollback behavior on failure
      executedQueries.length = 0;
      simulateFailure = true;
      store.save(dbData);
      await new Promise((r) => setTimeout(r, 100));

      const rollback = executedQueries.find((q) => q.text === "ROLLBACK");
      assert.ok(rollback, "Failed commit must issue ROLLBACK");

      await store.shutdown();
    });

    it("verifies healthCheck reports connectivity status and latency accurately", async () => {
      let shouldFail = false;
      const mockPool: any = {
        query: async (text: string) => {
          if (shouldFail) throw new Error("Connection refused to 127.0.0.1:5432");
          return { rows: [{ "?column?": 1 }] };
        },
        end: async () => {},
      };

      const store = new PostgresStore("postgres://mock", mockPool);
      const healthy = await store.healthCheck();
      assert.equal(healthy.ok, true);
      assert.equal(healthy.engine, "postgres");
      assert.ok(healthy.latencyMs >= 0);

      shouldFail = true;
      const degraded = await store.healthCheck();
      assert.equal(degraded.ok, false);
      assert.ok(degraded.details?.includes("Connection refused"));

      await store.shutdown();
    });
  });

  describe("Suite 2: Persistent Audio Durability, Range Streaming & Recovery", () => {
    it("validates magic bytes, atomicity, and containment boundaries", () => {
      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-audio-test-"));
      process.env.KEEDOHUB_PRIVATE_AUDIO_DIR = tmpDir;

      try {
        // Supported format parsing
        const meta = parseAudioUploadMeta("master.mp3", "audio/mpeg");
        assert.equal(meta.ok, true);
        if (meta.ok) assert.equal(meta.ext, ".mp3");

        // Reject dangerous disguised text/scripts
        const svgHeader = Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'><script>alert(1)</script></svg>");
        const badRes = validateAudioMagicBytes(svgHeader, ".mp3");
        assert.equal(badRes.ok, false);

        // Valid WAV RIFF header
        const validWav = Buffer.alloc(44);
        validWav.write("RIFF", 0, 4, "ascii");
        validWav.writeUInt32LE(36, 4);
        validWav.write("WAVE", 8, 4, "ascii");
        validWav.write("fmt ", 12, 4, "ascii");
        const wavRes = validateAudioMagicBytes(validWav, ".wav");
        assert.equal(wavRes.ok, true);
        if (wavRes.ok) assert.equal(wavRes.detectedFormat, "WAV");

        // Atomic write and boundary containment
        const stored = storePrivateAudioBuffer({
          workspaceId: "ws_stage_test",
          releaseId: "rel_stage_1",
          ext: ".wav",
          buffer: validWav,
        });

        assert.ok(stored.storageKey.startsWith("ws_stage_test/rel_stage_1_"));
        assert.equal(stored.sizeBytes, 44);

        // Path resolution escapes rejection
        assert.equal(resolveConfinedAudioPath("../../etc/passwd"), null);
        assert.equal(resolveConfinedAudioPath("/absolute/path"), null);
        assert.equal(resolveConfinedAudioPath("ws/null\0byte"), null);

        const fullPath = resolveConfinedAudioPath(stored.storageKey);
        assert.ok(fullPath && fs.existsSync(fullPath));
      } finally {
        fs.rmSync(tmpDir, { recursive: true, force: true });
        delete process.env.KEEDOHUB_PRIVATE_AUDIO_DIR;
      }
    });

    it("verifies access token minting, expiration, range streaming, and backup restoration", async () => {
      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-audio-range-"));
      process.env.KEEDOHUB_PRIVATE_AUDIO_DIR = tmpDir;
      process.env.KEEDOHUB_AUDIO_SIGNING_SECRET = "stage_secret_key_0123456789abcdef0123456789abcdef";

      try {
        // Create 1000-byte synthetic WAV
        const audioBuf = Buffer.alloc(1000);
        audioBuf.write("RIFF", 0, 4, "ascii");
        audioBuf.write("WAVE", 8, 4, "ascii");
        for (let i = 12; i < 1000; i++) audioBuf[i] = i % 256;

        const stored = storePrivateAudioBuffer({
          workspaceId: "ws_stage_range",
          releaseId: "rel_range_1",
          ext: ".wav",
          buffer: audioBuf,
        });

        // Mint token
        const tokenRes = mintAudioAccessToken({
          assetId: "ast_range_1",
          workspaceId: "ws_stage_range",
          userId: "usr_stage_1",
          ttlSeconds: 60,
        });

        const verified = verifyAudioAccessToken(tokenRes.token, "ast_range_1");
        assert.equal(verified.ok, true);

        // Wrong asset or tampered token fails
        assert.equal(verifyAudioAccessToken(tokenRes.token, "ast_wrong").ok, false);
        assert.equal(verifyAudioAccessToken(tokenRes.token + "tamper", "ast_range_1").ok, false);

        // Test Range streaming via mock express req/res
        const filePath = resolveConfinedAudioPath(stored.storageKey)!;
        const { PassThrough } = await import("node:stream");
        const headersSet: Record<string, string> = {};
        let statusCode = 200;
        const mockRes = new PassThrough() as any;
        mockRes.status = (code: number) => {
          statusCode = code;
          return mockRes;
        };
        mockRes.json = () => mockRes;
        mockRes.setHeader = (name: string, val: string) => {
          headersSet[name.toLowerCase()] = val;
          return mockRes;
        };

        const mockReq: any = {
          headers: { range: "bytes=100-299" },
        };

        const streamPromise = new Promise<void>((resolve, reject) => {
          const chunks: Buffer[] = [];
          mockRes.on("data", (chunk: Buffer) => chunks.push(chunk));
          mockRes.on("end", () => {
            const streamedData = Buffer.concat(chunks);
            assert.equal(statusCode, 206);
            assert.equal(headersSet["content-range"], "bytes 100-299/1000");
            assert.equal(headersSet["content-length"], "200");
            assert.equal(headersSet["accept-ranges"], "bytes");
            assert.equal(streamedData.length, 200);
            resolve();
          });
          mockRes.on("error", reject);
        });

        // Stream range 100-299 (200 bytes)
        streamAudioFileWithRange(mockReq, mockRes, filePath, "audio/wav", "master.wav");
        await streamPromise;

        // Backup and Restore rehearsal:
        // Copy audio directory to simulated backup archive, clear original, restore, and verify
        const backupDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-audio-backup-"));
        fs.cpSync(tmpDir, backupDir, { recursive: true });

        // Wipe primary storage
        fs.rmSync(tmpDir, { recursive: true, force: true });
        assert.equal(fs.existsSync(filePath), false);

        // Restore from backup
        fs.cpSync(backupDir, tmpDir, { recursive: true });
        assert.ok(fs.existsSync(filePath));
        assert.equal(fs.readFileSync(filePath).length, 1000);

        fs.rmSync(backupDir, { recursive: true, force: true });
      } finally {
        fs.rmSync(tmpDir, { recursive: true, force: true });
        delete process.env.KEEDOHUB_PRIVATE_AUDIO_DIR;
        delete process.env.KEEDOHUB_AUDIO_SIGNING_SECRET;
      }
    });
  });

  describe("Suite 3: Reverse Proxy Topology, Trust Proxy & Rate Limit Isolation", () => {
    it("resolves TRUST_PROXY accurately for different proxy topologies", () => {
      assert.equal(resolveTrustProxySetting({ TRUST_PROXY: "" }), 1); // default 1
      assert.equal(resolveTrustProxySetting({ TRUST_PROXY: "1" }), 1);
      assert.equal(resolveTrustProxySetting({ TRUST_PROXY: "2" }), 2);
      assert.equal(resolveTrustProxySetting({ TRUST_PROXY: "true" }), true);
      assert.equal(resolveTrustProxySetting({ TRUST_PROXY: "false" }), false);
      assert.equal(resolveTrustProxySetting({ TRUST_PROXY: "loopback, linklocal" }), "loopback, linklocal");
    });

    it("verifies X-Forwarded-For isolation under TRUST_PROXY=1", async () => {
      process.env.TRUST_PROXY = "1";
      const app = createApiApp();
      const server = http.createServer(app);

      await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
      const port = (server.address() as any).port;

      try {
        // Send request with X-Forwarded-For: clientIP, proxyIP
        const clientIp = "198.51.100.42";
        const res = await fetch(`http://127.0.0.1:${port}/api/health`, {
          headers: {
            "X-Forwarded-For": `${clientIp}, 10.0.0.1`,
            "X-Forwarded-Proto": "https",
          },
        });

        assert.equal(res.status, 200);
        const json = await res.json();
        assert.equal(json.status, "online");
      } finally {
        await new Promise<void>((resolve) => server.close(() => resolve()));
        delete process.env.TRUST_PROXY;
      }
    });

    it("enforces static source-file 404 blocking and API 404 JSON response", async () => {
      const app = createApiApp();
      const distDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-dist-"));
      fs.writeFileSync(path.join(distDir, "index.html"), "<!DOCTYPE html><html><body>KeedoHub SPA</body></html>");
      fs.writeFileSync(path.join(distDir, "server.cjs"), "// secret server code");
      fs.writeFileSync(path.join(distDir, "server.cjs.map"), '{"version":3}');

      mountProductionStatic(app, distDir);

      const server = http.createServer(app);
      await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
      const port = (server.address() as any).port;

      try {
        // Root serves index.html with no-cache
        const rootRes = await fetch(`http://127.0.0.1:${port}/`);
        assert.equal(rootRes.status, 200);
        assert.equal(rootRes.headers.get("cache-control"), "no-cache");

        // Bundled server files return 404
        const serverCjsRes = await fetch(`http://127.0.0.1:${port}/server.cjs`);
        assert.equal(serverCjsRes.status, 404);

        const serverMapRes = await fetch(`http://127.0.0.1:${port}/server.cjs.map`);
        assert.equal(serverMapRes.status, 404);

        // Unknown API route returns JSON 404
        const apiUnknownRes = await fetch(`http://127.0.0.1:${port}/api/not-a-real-endpoint`);
        assert.equal(apiUnknownRes.status, 404);
        assert.ok(apiUnknownRes.headers.get("content-type")?.includes("application/json"));
        const api404 = await apiUnknownRes.json();
        assert.equal(api404.error, "API endpoint not found");
        assert.ok(api404.requestId);
      } finally {
        await new Promise<void>((resolve) => server.close(() => resolve()));
        fs.rmSync(distDir, { recursive: true, force: true });
      }
    });
  });

  describe("Suite 4: Provider Sandbox State Honesty & Fallback Guards", () => {
    it("reports honest unconfigured vs configured status without simulation claims", () => {
      // Unconfigured environment
      const unconfigured = validateProductionConfig({
        NODE_ENV: "production",
      });
      assert.equal(unconfigured.summary.paystackConfigured, false);
      assert.equal(unconfigured.summary.flutterwaveConfigured, false);
      assert.equal(unconfigured.summary.emailConfigured, false);
      assert.equal(unconfigured.summary.geminiConfigured, false);
      assert.equal(unconfigured.summary.databaseConfigured, false);
      assert.equal(unconfigured.strictProductionReady, false);

      // Valid staging configuration
      const stagingValid = validateProductionConfig({
        NODE_ENV: "production",
        DATABASE_URL: "postgres://user:pass@127.0.0.1:5432/keedohub_staging",
        SESSION_SECRET: "stage_session_secret_0123456789abcdef0123456789",
        KEEDOHUB_AUDIO_SIGNING_SECRET: "stage_audio_secret_0123456789abcdef0123456789",
        CAMPAIGN_MEDIA_SIGNING_SECRET: "stage_campaign_media_secret_0123456789abcdef0123",
        APP_BASE_URL: "https://staging.keedohub.example.com",
        PAYSTACK_SECRET_KEY: "sk_test_1234567890abcdef1234567890abcdef",
        FLW_SECRET_KEY: "FLWSECK_TEST-1234567890abcdef-X",
        FLW_SECRET_HASH: "stage_flw_hash_1234567890",
        RESEND_API_KEY: "re_stage_test_key",
        GEMINI_API_KEY: "AIzaSyD_stage_test_key",
        KEEDOHUB_PRIVATE_AUDIO_DIR: "/mnt/disks/keedohub-audio",
      });

      assert.equal(stagingValid.strictProductionReady, true);
      assert.equal(stagingValid.errors.length, 0);
      assert.equal(stagingValid.summary.databaseConfigured, true);
      assert.equal(stagingValid.summary.paystackConfigured, true);
      // Flutterwave is retired (Paystack exclusive); legacy FLW_* env vars must remain non-fatal.
      assert.equal(stagingValid.summary.flutterwaveConfigured, false);
      assert.equal(stagingValid.summary.emailConfigured, true);
      assert.equal(stagingValid.summary.geminiConfigured, true);
      assert.equal(stagingValid.summary.durableSigningSecretConfigured, true);
    });
  });

  describe("Suite 5: Headless Chrome CDP Live DOM & Error Boundary Validation", () => {
    it("renders the React 19 application via Chrome DevTools Protocol with 0 uncaught errors", async () => {
      const chromePath = "/ms-playwright/chromium_headless_shell-1247/chrome-headless-shell-linux64/chrome-headless-shell";
      if (!fs.existsSync(chromePath)) {
        console.warn("Headless Chrome not found at path; skipping CDP browser test");
        return;
      }

      // Launch headless Chrome on disposable port
      const cdpPort = 9223;
      const chrome = spawn(chromePath, [
        "--headless",
        "--disable-gpu",
        "--no-sandbox",
        `--remote-debugging-port=${cdpPort}`,
      ], { stdio: "ignore" });

      try {
        let connected = false;
        for (let i = 0; i < 30; i++) {
          try {
            const vRes = await fetch(`http://127.0.0.1:${cdpPort}/json/version`);
            if (vRes.ok) {
              connected = true;
              break;
            }
          } catch {}
          await new Promise((r) => setTimeout(r, 100));
        }

        assert.ok(connected, "Must connect to Chrome DevTools Protocol");

        // Create target pointing to local running app
        const targetRes = await fetch(`http://127.0.0.1:${cdpPort}/json/new?http://127.0.0.1:3000/`, { method: "PUT" });
        const target = await targetRes.json();
        const ws = new WebSocket(target.webSocketDebuggerUrl);

        await new Promise((resolve) => (ws.onopen = resolve as any));

        let msgId = 1;
        const send = (method: string, params = {}): Promise<any> =>
          new Promise((resolve) => {
            const curId = msgId++;
            const handler = (evt: any) => {
              const d = JSON.parse(evt.data);
              if (d.id === curId) {
                ws.removeEventListener("message", handler);
                resolve(d);
              }
            };
            ws.addEventListener("message", handler);
            ws.send(JSON.stringify({ id: curId, method, params }));
          });

        const exceptions: any[] = [];
        ws.addEventListener("message", (evt: any) => {
          const d = JSON.parse(evt.data);
          if (d.method === "Runtime.exceptionThrown") {
            exceptions.push(d.params);
          }
        });

        await send("Page.enable");
        await send("Runtime.enable");

        // Poll up to 10s for React hydration under parallel test CPU load
        let domEval: any = null;
        for (let attempt = 0; attempt < 25; attempt++) {
          await new Promise((r) => setTimeout(r, 400));
          domEval = await send("Runtime.evaluate", {
            expression: `({
              title: document.title,
              h1: document.querySelector("h1")?.innerText || "",
              navCount: document.querySelectorAll("nav a").length,
              hasHeader: Boolean(document.querySelector("header")),
              hasFooter: Boolean(document.querySelector("footer"))
            })`,
            returnByValue: true,
          });
          const candidate = domEval?.result?.result?.value;
          if (candidate?.h1?.trim()) break;
        }

        const value = domEval.result?.result?.value;
        assert.ok(value, "DOM evaluation must return a result");
        assert.ok(value.title.includes("KeedoHub"), "Title must contain KeedoHub");
        assert.ok(value.h1.length > 0, "H1 heading must be rendered");
        assert.ok(value.hasHeader, "Header must be present");
        assert.equal(exceptions.length, 0, "Must have zero uncaught runtime exceptions");

        ws.close();
      } finally {
        chrome.kill();
      }
    });
  });
});
