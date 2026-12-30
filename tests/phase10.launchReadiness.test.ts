import test from "node:test";
import assert from "node:assert";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type http from "node:http";

const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub_phase10_"));
const tempDbPath = path.join(tempRoot, "keedohub_phase10_db.json");
const tempAudioDir = path.join(tempRoot, "private_audio");
const tempDistDir = path.join(tempRoot, "dist");
fs.mkdirSync(tempAudioDir, { recursive: true });
fs.mkdirSync(path.join(tempDistDir, "assets"), { recursive: true });

fs.writeFileSync(path.join(tempDistDir, "index.html"), "<!doctype html><html><body>keedohub-spa</body></html>");
fs.writeFileSync(path.join(tempDistDir, "assets", "app-test.js"), "console.log('ok');");
fs.writeFileSync(path.join(tempDistDir, "assets", "app-test.js.map"), "{\"mappings\":\"\"}");
fs.writeFileSync(path.join(tempDistDir, "server.cjs"), "/* bundled server code */");
fs.writeFileSync(path.join(tempDistDir, "server.cjs.map"), "{\"sources\":[\"server.ts\"]}");
fs.writeFileSync(path.join(tempDistDir, ".env"), "SECRET=do-not-expose");

process.env.NODE_ENV = "test";
process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;
process.env.KEEDOHUB_PRIVATE_AUDIO_DIR = tempAudioDir;
process.env.KEEDOHUB_AUDIO_SIGNING_SECRET = "phase10_test_audio_secret_0123456789abcdef";

const { JsonStore, setActiveStore, resetActiveStore } = await import("../server/db/persistence");
const { db } = await import("../server/db");
const { createApiApp, mountProductionStatic } = await import("../server/app");
const {
  validateProductionConfig,
  isStrongSecret,
  isStrongAdminPassword,
  resolveTrustProxySetting,
} = await import("../server/config/productionConfig");
const {
  AudioSigningConfigurationError,
  hasDurableAudioSigningSecret,
  mintAudioAccessToken,
  verifyAudioAccessToken,
  storePrivateAudioBuffer,
} = await import("../server/audio/audioStorage");
const { notificationService } = await import("../server/notifications/notificationService");
const { resetRateLimitBuckets } = await import("../server/security/guards");

let apiServer: http.Server;
let apiBaseUrl = "";
let prodStaticServer: http.Server;
let prodStaticBaseUrl = "";

test.before(async () => {
  setActiveStore(new JsonStore(tempDbPath));
  db.reloadFromActiveStore();

  const apiApp = createApiApp();
  await new Promise<void>((resolve) => {
    apiServer = apiApp.listen(0, "127.0.0.1", () => {
      const addr = apiServer.address();
      if (addr && typeof addr === "object") apiBaseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });

  const prodApp = createApiApp();
  mountProductionStatic(prodApp, tempDistDir);
  await new Promise<void>((resolve) => {
    prodStaticServer = prodApp.listen(0, "127.0.0.1", () => {
      const addr = prodStaticServer.address();
      if (addr && typeof addr === "object") prodStaticBaseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

test.after(async () => {
  await notificationService.stopOutboxWorker();
  if (apiServer) await new Promise<void>((resolve) => apiServer.close(() => resolve()));
  if (prodStaticServer) await new Promise<void>((resolve) => prodStaticServer.close(() => resolve()));
  await db.shutdown().catch(() => undefined);
  resetActiveStore();
  try {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  } catch {
    /* ignore cleanup failure */
  }
});

test("KeedoHub Phase 10 — Production Config & Secret Strength Validation", async (t) => {
  await t.test("Rejects missing/weak secrets, missing PostgreSQL, http APP_BASE_URL, weak admin password, and partial Flutterwave config in production", () => {
    assert.equal(isStrongSecret("short", 32), false);
    assert.equal(isStrongSecret("changeme".repeat(5), 32), true);
    assert.equal(isStrongSecret("changeme", 32), false);
    assert.equal(isStrongSecret("aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", 32), false);
    assert.equal(isStrongAdminPassword("password"), false);
    assert.equal(isStrongAdminPassword("StrongOpsPass!2026"), true);

    const weakSecretRaw = "weak_secret_value_do_not_leak";
    const badReport = validateProductionConfig({
      NODE_ENV: "production",
      STRICT_PRODUCTION_VALIDATION: "true",
      KEEDOHUB_AUDIO_SIGNING_SECRET: weakSecretRaw,
      APP_BASE_URL: "http://insecure.example.com",
      ADMIN_BOOTSTRAP_EMAIL: "ops@example.com",
      ADMIN_BOOTSTRAP_PASSWORD: "password",
      FLW_SECRET_KEY: "FLWSECK_TEST-123",
    } as NodeJS.ProcessEnv);

    assert.equal(badReport.strictProductionReady, false);
    assert.ok(badReport.errors.some((e) => e.includes("DATABASE_URL")));
    assert.ok(badReport.errors.some((e) => e.includes("32 characters")));
    assert.ok(badReport.errors.some((e) => e.includes("https://")));
    assert.ok(badReport.errors.some((e) => e.includes("ADMIN_BOOTSTRAP_PASSWORD")));
    // Flutterwave is retired (Paystack exclusive): legacy FLW_* vars must not trigger errors or activate Flutterwave.
    assert.equal(badReport.summary.flutterwaveConfigured, false);
    assert.ok(badReport.warnings.some((w) => w.includes("PAYSTACK_SECRET_KEY")));
    // Must never echo raw secrets inside validation diagnostics
    const serialized = JSON.stringify(badReport);
    assert.equal(serialized.includes(weakSecretRaw), false);
    assert.equal(serialized.includes("FLWSECK_TEST-123"), false);

    const validReport = validateProductionConfig({
      NODE_ENV: "production",
      STRICT_PRODUCTION_VALIDATION: "true",
      DB_ENGINE: "postgres",
      DATABASE_URL: "postgres://user:pass@db.internal:5432/keedohub",
      APP_BASE_URL: "https://app.keedohub.com",
      KEEDOHUB_AUDIO_SIGNING_SECRET: "prod_audio_signing_secret_0123456789abcdef",
      CAMPAIGN_MEDIA_SIGNING_SECRET: "prod_campaign_media_secret_0123456789abcdef",
      SESSION_SECRET: "prod_session_secret_0123456789abcdef_extra",
      ADMIN_BOOTSTRAP_EMAIL: "ops@keedohub.com",
      ADMIN_BOOTSTRAP_PASSWORD: "SuperStrongAdminPassword!2026",
    } as NodeJS.ProcessEnv);

    assert.equal(validReport.strictProductionReady, true);
    assert.equal(validReport.errors.length, 0);
  });

  await t.test("resolveTrustProxySetting supports defaults, hop counts, booleans, and disabled state", () => {
    assert.equal(resolveTrustProxySetting({} as NodeJS.ProcessEnv), 1);
    assert.equal(resolveTrustProxySetting({ TRUST_PROXY: "2" } as NodeJS.ProcessEnv), 2);
    assert.equal(resolveTrustProxySetting({ TRUST_PROXY: "false" } as NodeJS.ProcessEnv), false);
    assert.equal(resolveTrustProxySetting({ TRUST_PROXY: "loopback" } as NodeJS.ProcessEnv), "loopback");
  });
});

test("KeedoHub Phase 10 — Non-Ephemeral Audio Signing & Weak Bootstrap Guard in Production", async (t) => {
  await t.test("Prohibits ephemeral audio token signing/verification in NODE_ENV=production and returns 503 on audio endpoints", async () => {
    const artist = db.createUser("p10_audio@test.com", "Password123!", "Phase10 Audio Artist");
    const ws = db.createWorkspace(artist.id, "Phase10 Audio Studio", "artist");
    const sess = db.createSession(artist.id);
    const rel = db.createRelease(ws.id, {
      title: "Prod Secret Check",
      artistName: "Phase10 Audio Artist",
      releaseType: "Single",
      releaseDate: "2027-09-01",
      genre: "Afrobeats",
      status: "planning",
    });

    const wavBuf = Buffer.concat([Buffer.from("RIFF\x24\x00\x00\x00WAVEfmt "), Buffer.alloc(64, 0x22)]);
    const stored = storePrivateAudioBuffer({
      workspaceId: ws.id,
      releaseId: rel.id,
      ext: ".wav",
      buffer: wavBuf,
    });
    const attached = db.attachReleaseMasterAudio(ws.id, rel.id, {
      name: "p10_master.wav",
      category: "audio",
      url: "",
      size: stored.sizeBytes,
      mimeType: "audio/wav",
      fileExtension: ".wav",
      sha256: stored.sha256,
      storageKey: stored.storageKey,
      formatLabel: "WAV",
    });

    const prevEnv = process.env.NODE_ENV;
    const prevAudioSecret = process.env.KEEDOHUB_AUDIO_SIGNING_SECRET;
    const prevSessionSecret = process.env.SESSION_SECRET;
    try {
      process.env.NODE_ENV = "production";
      process.env.KEEDOHUB_AUDIO_SIGNING_SECRET = "too-short";
      delete process.env.SESSION_SECRET;

      assert.equal(hasDurableAudioSigningSecret(), false);
      assert.throws(
        () => mintAudioAccessToken({ assetId: attached.asset.id, workspaceId: ws.id, userId: artist.id }),
        AudioSigningConfigurationError
      );
      const validSyntaxToken = `abc.${"0".repeat(64)}`;
      assert.throws(
        () => verifyAudioAccessToken(validSyntaxToken, attached.asset.id),
        AudioSigningConfigurationError
      );

      const tokRes = await fetch(`${apiBaseUrl}/api/workspaces/${ws.id}/audio/${attached.asset.id}/access-token`, {
        method: "POST",
        headers: { Authorization: `Bearer ${sess.token}` },
      });
      assert.equal(tokRes.status, 503);
      const tokJson = (await tokRes.json()) as any;
      assert.equal(tokJson.code, "AUDIO_SIGNING_NOT_CONFIGURED");

      const streamRes = await fetch(`${apiBaseUrl}/api/audio/stream/${attached.asset.id}?token=${validSyntaxToken}`);
      assert.equal(streamRes.status, 503);
    } finally {
      process.env.NODE_ENV = prevEnv;
      if (prevAudioSecret !== undefined) process.env.KEEDOHUB_AUDIO_SIGNING_SECRET = prevAudioSecret;
      else delete process.env.KEEDOHUB_AUDIO_SIGNING_SECRET;
      if (prevSessionSecret !== undefined) process.env.SESSION_SECRET = prevSessionSecret;
      else delete process.env.SESSION_SECRET;
    }
  });

  await t.test("seedBootstrapAdmin refuses weak passwords in NODE_ENV=production", () => {
    const prevEnv = process.env.NODE_ENV;
    const prevEmail = process.env.ADMIN_BOOTSTRAP_EMAIL;
    const prevPass = process.env.ADMIN_BOOTSTRAP_PASSWORD;
    try {
      process.env.NODE_ENV = "production";
      process.env.ADMIN_BOOTSTRAP_EMAIL = "weak-admin@keedohub.test";
      process.env.ADMIN_BOOTSTRAP_PASSWORD = "password";
      assert.throws(() => db.seedBootstrapAdmin(), /ADMIN_BOOTSTRAP_PASSWORD/);
      assert.equal(db.getUserByEmail("weak-admin@keedohub.test"), undefined);
    } finally {
      process.env.NODE_ENV = prevEnv;
      if (prevEmail !== undefined) process.env.ADMIN_BOOTSTRAP_EMAIL = prevEmail;
      else delete process.env.ADMIN_BOOTSTRAP_EMAIL;
      if (prevPass !== undefined) process.env.ADMIN_BOOTSTRAP_PASSWORD = prevPass;
      else delete process.env.ADMIN_BOOTSTRAP_PASSWORD;
    }
  });
});

test("KeedoHub Phase 10 — Hardened Static Serving, Proxy Trust, API 404 & Webhook Rate Limits", async (t) => {
  await t.test("mountProductionStatic blocks /server.cjs, /server.cjs.map, *.map, and dotfiles while serving SPA and hashed assets safely", async () => {
    const blockedServer = await fetch(`${prodStaticBaseUrl}/server.cjs`);
    assert.equal(blockedServer.status, 404);

    const blockedMap = await fetch(`${prodStaticBaseUrl}/server.cjs.map`);
    assert.equal(blockedMap.status, 404);

    const blockedAssetMap = await fetch(`${prodStaticBaseUrl}/assets/app-test.js.map`);
    assert.equal(blockedAssetMap.status, 404);

    const blockedDotfile = await fetch(`${prodStaticBaseUrl}/.env`);
    assert.equal(blockedDotfile.status, 404);

    const okAsset = await fetch(`${prodStaticBaseUrl}/assets/app-test.js`);
    assert.equal(okAsset.status, 200);
    assert.equal(okAsset.headers.get("cache-control"), "public, max-age=31536000, immutable");
    assert.equal(await okAsset.text(), "console.log('ok');");

    const okSpa = await fetch(`${prodStaticBaseUrl}/artist-workspace/releases`);
    assert.equal(okSpa.status, 200);
    assert.equal(okSpa.headers.get("cache-control"), "no-cache");
    assert.ok((await okSpa.text()).includes("keedohub-spa"));

    const unknownApi = await fetch(`${prodStaticBaseUrl}/api/nonexistent-endpoint`);
    assert.equal(unknownApi.status, 404);
    assert.ok((unknownApi.headers.get("content-type") || "").includes("application/json"));
    const unknownJson = (await unknownApi.json()) as any;
    assert.equal(unknownJson.error, "API endpoint not found");
  });

  await t.test("trust proxy honors X-Forwarded-For per-client IP buckets for authRateLimit", async () => {
    resetRateLimitBuckets();
    const prevLimit = process.env.AUTH_RATE_LIMIT_PER_MIN;
    process.env.AUTH_RATE_LIMIT_PER_MIN = "2";
    try {
      const r1 = await fetch(`${apiBaseUrl}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Forwarded-For": "203.0.113.10" },
        body: JSON.stringify({ email: "nobody@test.com", password: "wrong" }),
      });
      assert.equal(r1.status, 401);

      const r2 = await fetch(`${apiBaseUrl}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Forwarded-For": "203.0.113.10" },
        body: JSON.stringify({ email: "nobody@test.com", password: "wrong" }),
      });
      assert.equal(r2.status, 401);

      const r3Blocked = await fetch(`${apiBaseUrl}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Forwarded-For": "203.0.113.10" },
        body: JSON.stringify({ email: "nobody@test.com", password: "wrong" }),
      });
      assert.equal(r3Blocked.status, 429);

      // Distinct client IP behind proxy is unaffected
      const otherClient = await fetch(`${apiBaseUrl}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Forwarded-For": "203.0.113.99" },
        body: JSON.stringify({ email: "nobody@test.com", password: "wrong" }),
      });
      assert.equal(otherClient.status, 401);
    } finally {
      resetRateLimitBuckets();
      if (prevLimit !== undefined) process.env.AUTH_RATE_LIMIT_PER_MIN = prevLimit;
      else delete process.env.AUTH_RATE_LIMIT_PER_MIN;
    }
  });

  await t.test("Billing webhooks enforce IP rate limiting against floods", async () => {
    resetRateLimitBuckets();
    let throttled = false;
    for (let i = 0; i < 125; i++) {
      const res = await fetch(`${apiBaseUrl}/api/webhooks/paystack`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Forwarded-For": "198.51.100.77" },
        body: JSON.stringify({ event: "charge.success" }),
      });
      if (res.status === 429) {
        throttled = true;
        break;
      }
    }
    assert.equal(throttled, true);
    resetRateLimitBuckets();
  });
});
