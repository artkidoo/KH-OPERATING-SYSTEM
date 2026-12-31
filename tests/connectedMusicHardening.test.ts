import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type http from "node:http";
import type { AddressInfo } from "node:net";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-cm-hardening-"));
const tempDbPath = path.join(tempDir, "cm_hardening_db.json");
const tempAudioDir = path.join(tempDir, "private_audio");
fs.mkdirSync(tempAudioDir, { recursive: true });

const appleKeyPair = crypto.generateKeyPairSync("ec", {
  namedCurve: "prime256v1",
  publicKeyEncoding: { type: "spki", format: "pem" },
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
});

const DEDICATED_KEY_V1 = crypto.randomBytes(32).toString("hex");
const DEDICATED_KEY_V2 = crypto.randomBytes(32).toString("hex");
const LEGACY_AUDIO_KEY = "legacy_audio_signing_secret_0123456789abcdef";
const LEGACY_SESSION_KEY = "legacy_session_secret_0123456789abcdef";

process.env.NODE_ENV = "test";
process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;
process.env.KEEDOHUB_PRIVATE_AUDIO_DIR = tempAudioDir;
process.env.KEEDOHUB_AUDIO_SIGNING_SECRET = LEGACY_AUDIO_KEY;
process.env.SESSION_SECRET = LEGACY_SESSION_KEY;
process.env.CONNECTED_MUSIC_TOKEN_ENCRYPTION_KEY = DEDICATED_KEY_V2;
process.env.ADMIN_BOOTSTRAP_EMAIL = "superadmin.hardening@keedohub.test";
process.env.ADMIN_BOOTSTRAP_PASSWORD = "HardeningAdmin!99";
process.env.AUTH_RATE_LIMIT_PER_MIN = "1000";
process.env.APP_BASE_URL = "https://kh-operating-system.vercel.app";
delete process.env.APP_URL;

process.env.SPOTIFY_CLIENT_ID = "hardening_sp_client_id";
process.env.SPOTIFY_CLIENT_SECRET = "hardening_sp_client_secret";
process.env.SPOTIFY_APP_TIER = "business";

process.env.APPLE_MUSIC_TEAM_ID = "TEAMHARD01";
process.env.APPLE_MUSIC_KEY_ID = "KEYHARD001";
process.env.APPLE_MUSIC_PRIVATE_KEY = appleKeyPair.privateKey;
process.env.APPLE_MUSIC_STOREFRONT = "us";

process.env.YOUTUBE_CLIENT_ID = "hardening_yt_client_id";
process.env.YOUTUBE_CLIENT_SECRET = "hardening_yt_client_secret";

const { JsonStore, PostgresStore, setActiveStore } = await import("../server/db/persistence");
const { db } = await import("../server/db");
const { createApiApp } = await import("../server/app");
const { resetRateLimitBuckets } = await import("../server/security/guards");
const {
  encryptTokenPayload,
  decryptTokenPayloadWithMeta,
  getEncryptionReadiness,
  resolveCanonicalMusicOrigin,
  createPendingOAuthState,
  consumePendingOAuthState,
  getOAuthStateStoreReadiness,
} = await import("../server/music/cryptoStore");
const {
  createSpotifyPlaylist,
  exchangeSpotifyCode,
  refreshSpotifyToken,
} = await import("../server/music/spotifyProvider");
const {
  YOUTUBE_DEFAULT_SCOPES,
  getYouTubeMusicReadiness,
  clearYouTubeSearchCacheForTest,
} = await import("../server/music/youtubeMusicProvider");

const realFetch = globalThis.fetch;
let mockExternalFetchHandler: ((url: string, init?: RequestInit) => Promise<Response>) | null = null;

globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
  if (
    url.startsWith("https://accounts.spotify.com") ||
    url.startsWith("https://api.spotify.com") ||
    url.startsWith("https://oauth2.googleapis.com") ||
    url.startsWith("https://www.googleapis.com") ||
    url.startsWith("https://api.music.apple.com")
  ) {
    if (mockExternalFetchHandler) {
      return mockExternalFetchHandler(url, init);
    }
    return new Response(JSON.stringify({ error: { message: "Unexpected external fetch in hardening test" } }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
  return realFetch(input as any, init);
}) as typeof fetch;

function legacyEncryptV1(payload: Record<string, unknown>, rawSecret: string): string {
  const key = /^[0-9a-f]{64}$/i.test(rawSecret)
    ? Buffer.from(rawSecret, "hex")
    : crypto.createHash("sha256").update(rawSecret).digest();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const ct = Buffer.concat([cipher.update(JSON.stringify(payload), "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `enc:v1:gcm:${iv.toString("base64url")}:${tag.toString("base64url")}:${ct.toString("base64url")}`;
}

function createSharedMockOAuthPool() {
  const rows = new Map<
    string,
    { id: string; workspace_id: string; payload: any; expires_at: string; consumed_at: string | null }
  >();
  let failAllQueries = false;

  const query = async (sql: string, params: any[] = []) => {
    if (failAllQueries) {
      throw new Error("Simulated PostgreSQL outage");
    }
    const normalized = sql.replace(/\s+/g, " ").trim();
    if (normalized.startsWith('DELETE FROM "kh_connected_music_oauth_states"')) {
      const nowMs = Date.parse(params[0]);
      for (const [id, r] of rows.entries()) {
        if (Date.parse(r.expires_at) <= nowMs) rows.delete(id);
      }
      return { rows: [], rowCount: 0 };
    }
    if (normalized.startsWith('INSERT INTO "kh_connected_music_oauth_states"')) {
      const [id, workspaceId, payloadJson, expiresIso] = params;
      rows.set(id, {
        id,
        workspace_id: workspaceId,
        payload: JSON.parse(payloadJson),
        expires_at: expiresIso,
        consumed_at: null,
      });
      return { rows: [], rowCount: 1 };
    }
    if (normalized.startsWith('UPDATE "kh_connected_music_oauth_states"')) {
      const [id, provider, nowIso] = params;
      const nowMs = Date.parse(nowIso);
      const row = rows.get(id);
      if (
        row &&
        row.consumed_at === null &&
        Date.parse(row.expires_at) > nowMs &&
        row.payload?.provider === provider
      ) {
        row.consumed_at = nowIso;
        row.payload = { ...row.payload, consumedAt: nowIso };
        return { rows: [{ payload: { ...row.payload } }], rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    }
    if (normalized.startsWith('SELECT payload, consumed_at, expires_at FROM "kh_connected_music_oauth_states"')) {
      const row = rows.get(params[0]);
      if (!row) return { rows: [], rowCount: 0 };
      return { rows: [{ ...row }], rowCount: 1 };
    }
    return { rows: [], rowCount: 0 };
  };

  return {
    pool: {
      on() {
        return this;
      },
      query,
      async connect() {
        return { query, release() {} };
      },
      async end() {},
    },
    rows,
    setFail(fail: boolean) {
      failAllQueries = fail;
    },
  };
}

let server: http.Server;
let baseUrl = "";

async function apiFetch(
  route: string,
  options: { method?: string; token?: string; cookie?: string; body?: any } = {}
): Promise<{ status: number; json: any; text: string; headers: Headers }> {
  const headers: Record<string, string> = {};
  if (options.body !== undefined) headers["Content-Type"] = "application/json";
  if (options.token) headers["Authorization"] = `Bearer ${options.token}`;
  if (options.cookie) headers["Cookie"] = options.cookie;
  const res = await realFetch(`${baseUrl}${route}`, {
    method: options.method || "GET",
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const text = await res.text();
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: res.status, json, text, headers: res.headers };
}

function extractSetCookieValue(headers: Headers, cookieName: string): string {
  const raw = headers.get("set-cookie") || "";
  const match = new RegExp(`${cookieName}=([^;]+)`).exec(raw);
  return match ? `${cookieName}=${match[1]}` : "";
}

describe("Connected Music Hardening Suite (Phases 1–10)", () => {
  let adminToken = "";
  let artistToken = "";
  let artistWorkspaceId = "";
  let viewerToken = "";

  before(async () => {
    setActiveStore(new JsonStore(tempDbPath));
    await db.reloadFromActiveStore();
    await db.initialize();
    resetRateLimitBuckets();

    const app = createApiApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, "127.0.0.1", () => resolve());
    });
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;

    const adminLogin = await apiFetch("/api/auth/login", {
      method: "POST",
      body: {
        email: process.env.ADMIN_BOOTSTRAP_EMAIL,
        password: process.env.ADMIN_BOOTSTRAP_PASSWORD,
      },
    });
    assert.equal(adminLogin.status, 200);
    adminToken = adminLogin.json.token;

    const s1 = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "artist.hardening@keedohub.test",
        password: "HardeningArtist!99",
        fullName: "Ada Wave",
        workspaceName: "Ada Wave Studio",
        identityType: "artist",
      },
    });
    assert.equal(s1.status, 201);
    artistToken = s1.json.token;
    artistWorkspaceId = s1.json.workspaces[0].id;

    const vSignup = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "viewer.hardening@keedohub.test",
        password: "HardeningViewer!99",
        fullName: "Read Only Viewer",
        workspaceName: "Viewer Space",
        identityType: "artist",
      },
    });
    assert.equal(vSignup.status, 201);
    viewerToken = vSignup.json.token;

    db.addWorkspaceMember(artistWorkspaceId, {
      userId: vSignup.json.user.id,
      name: "Read Only Viewer",
      email: "viewer.hardening@keedohub.test",
      role: "viewer",
      status: "active",
    });
  });

  beforeEach(() => {
    clearYouTubeSearchCacheForTest();
  });

  after(async () => {
    globalThis.fetch = realFetch;
    await new Promise<void>((resolve) => server.close(() => resolve()));
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it("Phase 1: cross-instance durable PostgresStore OAuth state prevents races, replays, wrong provider, missing binding & fails closed on outage", async () => {
    const shared = createSharedMockOAuthPool();
    const instanceA = new PostgresStore("postgresql://u:p@host/db", shared.pool as any, { NODE_ENV: "production" });
    const instanceB = new PostgresStore("postgresql://u:p@host/db", shared.pool as any, { NODE_ENV: "production" });

    // Create on serverless instance A
    setActiveStore(instanceA);
    const created = await createPendingOAuthState({
      provider: "spotify",
      workspaceId: "ws_cross_1",
      userId: "user_cross_1",
      codeVerifier: "verifier_abc",
      scopes: ["user-read-email"],
      redirectUri: "https://kh-operating-system.vercel.app/api/connected-music/spotify/callback",
    });

    // Two concurrent callbacks hit serverless instance B & A simultaneously
    const [res1, res2] = await Promise.allSettled([
      (async () => {
        setActiveStore(instanceB);
        return consumePendingOAuthState({
          state: created.state,
          nonceCookie: created.nonce,
          provider: "spotify",
        });
      })(),
      (async () => {
        setActiveStore(instanceA);
        return consumePendingOAuthState({
          state: created.state,
          nonceCookie: created.nonce,
          provider: "spotify",
        });
      })(),
    ]);

    const fulfilled = [res1, res2].filter((r) => r.status === "fulfilled");
    const rejected = [res1, res2].filter((r) => r.status === "rejected");
    assert.equal(fulfilled.length, 1, "Exactly one concurrent callback may consume the OAuth state");
    assert.equal(rejected.length, 1);
    assert.equal((rejected[0] as PromiseRejectedResult).reason.code, "CSRF_INVALID");

    // Wrong provider fails
    const createdWrong = await createPendingOAuthState({
      provider: "youtube_music",
      workspaceId: "ws_cross_1",
      userId: "user_cross_1",
      codeVerifier: "verifier_yt",
      scopes: ["https://www.googleapis.com/auth/youtube.force-ssl"],
      redirectUri: "https://kh-operating-system.vercel.app/api/connected-music/youtube_music/callback",
    });
    await assert.rejects(
      () =>
        consumePendingOAuthState({
          state: createdWrong.state,
          nonceCookie: createdWrong.nonce,
          provider: "spotify",
        }),
      (err: any) => err.code === "CSRF_INVALID"
    );

    // Expired state fails
    const createdExp = await createPendingOAuthState({
      provider: "spotify",
      workspaceId: "ws_cross_1",
      userId: "user_cross_1",
      codeVerifier: "verifier_exp",
      scopes: ["user-read-email"],
      redirectUri: "https://kh-operating-system.vercel.app/api/connected-music/spotify/callback",
    });
    const expRow = shared.rows.get(crypto.createHash("sha256").update(createdExp.state).digest("hex"))!;
    expRow.expires_at = new Date(Date.now() - 5_000).toISOString();
    await assert.rejects(
      () =>
        consumePendingOAuthState({
          state: createdExp.state,
          nonceCookie: createdExp.nonce,
          provider: "spotify",
        }),
      (err: any) => err.code === "CSRF_INVALID"
    );

    // Outage fails closed with 503 OAUTH_STATE_STORE_UNAVAILABLE (no memory fallback)
    shared.setFail(true);
    await assert.rejects(
      () =>
        createPendingOAuthState({
          provider: "spotify",
          workspaceId: "ws_cross_1",
          userId: "user_cross_1",
          codeVerifier: "verifier_fail",
          scopes: ["user-read-email"],
          redirectUri: "https://kh-operating-system.vercel.app/api/connected-music/spotify/callback",
        }),
      (err: any) => err.code === "OAUTH_STATE_STORE_UNAVAILABLE" && err.statusCode === 503
    );

    // Production readiness fails closed when store is non-Postgres
    setActiveStore(new JsonStore(tempDbPath));
    const prevEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    try {
      const prodReadiness = getOAuthStateStoreReadiness();
      assert.equal(prodReadiness.ready, false);
      assert.equal(prodReadiness.durable, false);
      assert.equal(prodReadiness.mode, "unavailable");
    } finally {
      process.env.NODE_ENV = prevEnv;
    }
  });

  it("Phase 2: CSP allows exact Apple MusicKit CDN script & auth frames without broad wildcards or unsafe-eval in prod", async () => {
    const prevEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    const prodApp = createApiApp();
    let prodServer: http.Server | null = null;
    try {
      await new Promise<void>((resolve) => {
        prodServer = prodApp.listen(0, "127.0.0.1", () => resolve());
      });
      const port = (prodServer!.address() as AddressInfo).port;
      const res = await realFetch(`http://127.0.0.1:${port}/api/health`);
      const csp = res.headers.get("content-security-policy") || "";
      assert.match(csp, /script-src[^;]*https:\/\/js-cdn\.music\.apple\.com/);
      assert.match(csp, /frame-src[^;]*https:\/\/authorize\.music\.apple\.com/);
      assert.match(csp, /frame-src[^;]*https:\/\/idmsa\.apple\.com/);
      assert.equal(/script-src[^;]*unsafe-eval/.test(csp), false, "Prod script-src must not allow unsafe-eval");
      assert.equal(/script-src[^;]*\shttps:\s/.test(csp), false, "Prod script-src must not allow wildcard https:");
      assert.equal(/frame-src[^;]*\shttps:\s/.test(csp), false, "Prod frame-src must not allow wildcard https:");
    } finally {
      process.env.NODE_ENV = prevEnv;
      if (prodServer) await new Promise<void>((resolve) => prodServer!.close(() => resolve()));
    }
  });

  it("Phase 3: Spotify uses POST /v1/me/playlists, POST /v1/playlists/{id}/items, single Basic auth (no duplicate client_id), and maps 404/410", async () => {
    const calls: Array<{ url: string; method: string; body: string; auth: string }> = [];
    mockExternalFetchHandler = async (url, init) => {
      const headers = (init?.headers as Record<string, string>) || {};
      const bodyStr = init?.body ? String(init.body) : "";
      calls.push({ url, method: init?.method || "GET", body: bodyStr, auth: headers.Authorization || "" });

      if (url === "https://accounts.spotify.com/api/token") {
        return new Response(
          JSON.stringify({ access_token: "sp_tok_new", refresh_token: "sp_ref_new", expires_in: 3600 }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url === "https://api.spotify.com/v1/me/playlists") {
        return new Response(
          JSON.stringify({ id: "pl_feb2026", external_urls: { spotify: "https://open.spotify.com/playlist/pl_feb2026" } }),
          { status: 201, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url === "https://api.spotify.com/v1/playlists/pl_feb2026/items") {
        return new Response(JSON.stringify({ snapshot_id: "snap_1" }), {
          status: 201,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response("{}", { status: 404 });
    };

    await exchangeSpotifyCode({
      code: "abc",
      codeVerifier: "verif",
      redirectUri: "https://kh-operating-system.vercel.app/api/connected-music/spotify/callback",
    });
    await refreshSpotifyToken("sp_ref_old");

    const tokenCalls = calls.filter((c) => c.url === "https://accounts.spotify.com/api/token");
    assert.equal(tokenCalls.length, 2);
    for (const tc of tokenCalls) {
      assert.ok(tc.auth.startsWith("Basic "), "Spotify token calls must use HTTP Basic auth");
      assert.equal(tc.body.includes("client_id="), false, "RFC 6749: must not duplicate client_id in form body");
    }

    const pl = await createSpotifyPlaylist("sp_tok_new", undefined, {
      name: "Feb 2026 Compatible",
      description: "Test",
      isPublic: true,
      trackUris: ["spotify:track:111"],
    });
    assert.equal(pl.playlistId, "pl_feb2026");
    assert.equal(pl.addedCount, 1);
    assert.ok(calls.some((c) => c.url === "https://api.spotify.com/v1/me/playlists" && c.method === "POST"));
    assert.ok(calls.some((c) => c.url === "https://api.spotify.com/v1/playlists/pl_feb2026/items" && c.method === "POST"));
    assert.equal(calls.some((c) => c.url.includes("/users/")), false);
    assert.equal(calls.some((c) => c.url.includes("/tracks")), false);

    // 410 Gone maps cleanly
    mockExternalFetchHandler = async () =>
      new Response(JSON.stringify({ error: { status: 410, message: "Endpoint removed" } }), { status: 410 });
    await assert.rejects(
      () =>
        createSpotifyPlaylist("sp_tok_new", undefined, {
          name: "Gone Test",
          isPublic: false,
        }),
      (err: any) => err.code === "UPSTREAM_ERROR" && err.statusCode === 410
    );
  });

  it("Phase 4: Encryption enforces dedicated key in prod, supports v2 format, previous-key rotation, and decrypt-only v1 legacy fallbacks", () => {
    const sample = { accessToken: "secret_v2_tok", expiresAt: new Date(Date.now() + 3600_000).toISOString() };
    const envProdV2: NodeJS.ProcessEnv = {
      NODE_ENV: "production",
      CONNECTED_MUSIC_TOKEN_ENCRYPTION_KEY: DEDICATED_KEY_V2,
      CONNECTED_MUSIC_TOKEN_ENCRYPTION_PREVIOUS_KEYS: DEDICATED_KEY_V1,
      KEEDOHUB_AUDIO_SIGNING_SECRET: LEGACY_AUDIO_KEY,
      SESSION_SECRET: LEGACY_SESSION_KEY,
    };

    // Missing dedicated key in production MUST reject new encryptions
    const envMissing: NodeJS.ProcessEnv = {
      NODE_ENV: "production",
      KEEDOHUB_AUDIO_SIGNING_SECRET: LEGACY_AUDIO_KEY,
      SESSION_SECRET: LEGACY_SESSION_KEY,
    };
    const missingReadiness = getEncryptionReadiness(envMissing);
    assert.equal(missingReadiness.canEncryptNew, false);
    assert.equal(missingReadiness.state, "missing_dedicated_key");
    assert.equal(missingReadiness.legacyFallbackDecryptReady, true);
    assert.throws(() => encryptTokenPayload(sample, envMissing), /CONNECTED_MUSIC_TOKEN_ENCRYPTION_KEY/);

    // Short invalid key rejected in prod
    const envShort: NodeJS.ProcessEnv = {
      NODE_ENV: "production",
      CONNECTED_MUSIC_TOKEN_ENCRYPTION_KEY: "too_short_key",
    };
    assert.equal(getEncryptionReadiness(envShort).state, "invalid_key");
    assert.throws(() => encryptTokenPayload(sample, envShort));

    // New encryption writes enc:v2:gcm:<keyId>:...
    const cipherV2 = encryptTokenPayload(sample, envProdV2);
    assert.match(cipherV2, /^enc:v2:gcm:k_[0-9a-f]{8}:/);
    const decV2 = decryptTokenPayloadWithMeta(cipherV2, envProdV2)!;
    assert.deepEqual(decV2.payload, sample);
    assert.equal(decV2.format, "v2");
    assert.equal(decV2.usedLegacyFallback, false);
    assert.equal(decV2.needsReencrypt, false);

    // Tampered ciphertext rejected
    const parts = cipherV2.split(":");
    parts[parts.length - 1] = parts[parts.length - 1].slice(0, -2) + "AA";
    assert.equal(decryptTokenPayloadWithMeta(parts.join(":"), envProdV2), null);

    // Rotation: v2 encrypted with DEDICATED_KEY_V1 decrypts via PREVIOUS_KEYS & flags needsReencrypt
    const cipherPrev = encryptTokenPayload(sample, {
      NODE_ENV: "production",
      CONNECTED_MUSIC_TOKEN_ENCRYPTION_KEY: DEDICATED_KEY_V1,
    });
    const decPrev = decryptTokenPayloadWithMeta(cipherPrev, envProdV2)!;
    assert.deepEqual(decPrev.payload, sample);
    assert.equal(decPrev.keySource, "CONNECTED_MUSIC_TOKEN_ENCRYPTION_PREVIOUS_KEYS");
    assert.equal(decPrev.needsReencrypt, true);

    // Legacy v1 encrypted with KEEDOHUB_AUDIO_SIGNING_SECRET & SESSION_SECRET remain decryptable (decrypt-only)
    const legacyAudio = legacyEncryptV1(sample, LEGACY_AUDIO_KEY);
    const decAudio = decryptTokenPayloadWithMeta(legacyAudio, envProdV2)!;
    assert.deepEqual(decAudio.payload, sample);
    assert.equal(decAudio.format, "v1");
    assert.equal(decAudio.keySource, "KEEDOHUB_AUDIO_SIGNING_SECRET");
    assert.equal(decAudio.usedLegacyFallback, true);
    assert.equal(decAudio.needsReencrypt, true);

    const legacySession = legacyEncryptV1(sample, LEGACY_SESSION_KEY);
    const decSession = decryptTokenPayloadWithMeta(legacySession, envProdV2)!;
    assert.deepEqual(decSession.payload, sample);
    assert.equal(decSession.keySource, "SESSION_SECRET");

    // Readiness metadata NEVER leaks secret values
    const readinessJson = JSON.stringify(getEncryptionReadiness(envProdV2));
    assert.equal(readinessJson.includes(DEDICATED_KEY_V2), false);
    assert.equal(readinessJson.includes(DEDICATED_KEY_V1), false);
    assert.equal(readinessJson.includes(LEGACY_AUDIO_KEY), false);
    assert.equal(readinessJson.includes(LEGACY_SESSION_KEY), false);
  });

  it("Phase 5: Canonical origin rejects APP_URL vs APP_BASE_URL conflicts and missing APP_BASE_URL in production", () => {
    const conflict = resolveCanonicalMusicOrigin(undefined, {
      NODE_ENV: "production",
      APP_BASE_URL: "https://kh-operating-system.vercel.app",
      APP_URL: "https://evil-other-origin.example.com",
    });
    assert.equal(conflict.valid, false);
    assert.equal(conflict.conflict, true);
    assert.equal(conflict.source, "conflict");

    const ok = resolveCanonicalMusicOrigin(undefined, {
      NODE_ENV: "production",
      APP_BASE_URL: "https://kh-operating-system.vercel.app",
      APP_URL: "https://kh-operating-system.vercel.app/",
    });
    assert.equal(ok.valid, true);
    assert.equal(ok.conflict, false);
    assert.equal(ok.origin, "https://kh-operating-system.vercel.app");

    const missing = resolveCanonicalMusicOrigin(undefined, {
      NODE_ENV: "production",
      APP_URL: "https://only-legacy-app-url.example.com",
    });
    assert.equal(missing.valid, false);
    assert.equal(missing.source, "unset");
  });

  it("Phase 6: YouTube uses youtube.force-ssl default scope, flags GOOGLE_CLIENT_* fallback, maps true privacyStatus, and enforces read-only scope check", async () => {
    assert.deepEqual(YOUTUBE_DEFAULT_SCOPES, ["https://www.googleapis.com/auth/youtube.force-ssl"]);
    assert.equal(YOUTUBE_DEFAULT_SCOPES.includes("https://www.googleapis.com/auth/youtube"), false);
    assert.equal(YOUTUBE_DEFAULT_SCOPES.includes("https://www.googleapis.com/auth/youtube.readonly"), false);

    // Fallback diagnostics detection
    const origId = process.env.YOUTUBE_CLIENT_ID;
    const origSecret = process.env.YOUTUBE_CLIENT_SECRET;
    try {
      delete process.env.YOUTUBE_CLIENT_ID;
      delete process.env.YOUTUBE_CLIENT_SECRET;
      process.env.GOOGLE_CLIENT_ID = "deprecated_google_id";
      process.env.GOOGLE_CLIENT_SECRET = "deprecated_google_secret";
      const fbReadiness = getYouTubeMusicReadiness();
      assert.equal(fbReadiness.credentialSource, "google_fallback");
      assert.equal(fbReadiness.deprecatedFallbackActive, true);
    } finally {
      process.env.YOUTUBE_CLIENT_ID = origId;
      process.env.YOUTUBE_CLIENT_SECRET = origSecret;
      delete process.env.GOOGLE_CLIENT_ID;
      delete process.env.GOOGLE_CLIENT_SECRET;
    }

    // Connect YouTube with READ-ONLY scope and verify playlist write is rejected with 403 INSUFFICIENT_SCOPE
    const startRo = await apiFetch(
      `/api/workspaces/${artistWorkspaceId}/connected-music/youtube_music/oauth/start`,
      { method: "POST", token: artistToken, body: { scopes: ["https://www.googleapis.com/auth/youtube.readonly"] } }
    );
    assert.equal(startRo.status, 200);
    const cookieRo = extractSetCookieValue(startRo.headers, "kh_music_oauth_nonce");
    const stateRo = new URL(startRo.json.authorizeUrl).searchParams.get("state")!;
    mockExternalFetchHandler = async (url) => {
      if (url === "https://oauth2.googleapis.com/token") {
        return new Response(
          JSON.stringify({
            access_token: "yt_ro_access",
            refresh_token: "yt_ro_refresh",
            expires_in: 3600,
            scope: "https://www.googleapis.com/auth/youtube.readonly",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url.startsWith("https://www.googleapis.com/youtube/v3/channels")) {
        return new Response(
          JSON.stringify({ items: [{ id: "UC_HARD_1", snippet: { title: "Ada Wave" } }] }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response("{}", { status: 404 });
    };
    const cbRo = await apiFetch(
      `/api/connected-music/youtube_music/callback?code=ro_code&state=${encodeURIComponent(stateRo)}`,
      { cookie: cookieRo }
    );
    assert.equal(cbRo.status, 200);

    const deniedPl = await apiFetch(
      `/api/workspaces/${artistWorkspaceId}/connected-music/youtube_music/playlists`,
      { method: "POST", token: artistToken, body: { title: "Should Fail", privacyStatus: "private" } }
    );
    assert.equal(deniedPl.status, 403);
    assert.equal(deniedPl.json.code, "INSUFFICIENT_SCOPE");

    // Reconnect with full youtube.force-ssl scope and verify privacyStatus: private/unlisted/public + isPublic:false->private
    const startWrite = await apiFetch(
      `/api/workspaces/${artistWorkspaceId}/connected-music/youtube_music/oauth/start`,
      { method: "POST", token: artistToken }
    );
    const cookieWrite = extractSetCookieValue(startWrite.headers, "kh_music_oauth_nonce");
    const stateWrite = new URL(startWrite.json.authorizeUrl).searchParams.get("state")!;
    mockExternalFetchHandler = async (url) => {
      if (url === "https://oauth2.googleapis.com/token") {
        return new Response(
          JSON.stringify({
            access_token: "yt_write_access",
            refresh_token: "yt_write_refresh",
            expires_in: 3600,
            scope: "https://www.googleapis.com/auth/youtube.force-ssl",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url.startsWith("https://www.googleapis.com/youtube/v3/channels")) {
        return new Response(
          JSON.stringify({ items: [{ id: "UC_HARD_1", snippet: { title: "Ada Wave" } }] }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response("{}", { status: 404 });
    };
    const cbWrite = await apiFetch(
      `/api/connected-music/youtube_music/callback?code=w_code&state=${encodeURIComponent(stateWrite)}`,
      { cookie: cookieWrite }
    );
    assert.equal(cbWrite.status, 200);

    const capturedPrivacy: string[] = [];
    let searchHits = 0;
    mockExternalFetchHandler = async (url, init) => {
      if (url.startsWith("https://www.googleapis.com/youtube/v3/playlists")) {
        const body = JSON.parse(String(init?.body || "{}"));
        capturedPrivacy.push(body.status?.privacyStatus);
        return new Response(JSON.stringify({ id: `PL_${capturedPrivacy.length}` }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (url.startsWith("https://www.googleapis.com/youtube/v3/search")) {
        searchHits++;
        return new Response(
          JSON.stringify({
            items: [
              {
                id: { kind: "youtube#video", videoId: "vid_cache_1" },
                snippet: { title: "Cached Song", channelTitle: "Ada Wave" },
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response("{}", { status: 404 });
    };

    const plUnlisted = await apiFetch(
      `/api/workspaces/${artistWorkspaceId}/connected-music/youtube_music/playlists`,
      { method: "POST", token: artistToken, body: { title: "Unlisted Mix", privacyStatus: "unlisted" } }
    );
    assert.equal(plUnlisted.status, 201);
    assert.equal(plUnlisted.json.playlist.privacyStatus, "unlisted");
    assert.equal(plUnlisted.json.playlist.isPublic, false);

    const plPrivate = await apiFetch(
      `/api/workspaces/${artistWorkspaceId}/connected-music/youtube_music/playlists`,
      { method: "POST", token: artistToken, body: { title: "Private Mix", isPublic: false } }
    );
    assert.equal(plPrivate.status, 201);
    assert.equal(plPrivate.json.playlist.privacyStatus, "private");
    assert.deepEqual(capturedPrivacy, ["unlisted", "private"]);

    // Bounded per-workspace search cache avoids burning quota twice for identical query
    const s1 = await apiFetch(
      `/api/workspaces/${artistWorkspaceId}/connected-music/youtube_music/search?q=CachedSong&kind=track`,
      { token: artistToken }
    );
    const s2 = await apiFetch(
      `/api/workspaces/${artistWorkspaceId}/connected-music/youtube_music/search?q=CachedSong&kind=track`,
      { token: artistToken }
    );
    assert.equal(s1.status, 200);
    assert.equal(s2.status, 200);
    assert.equal(searchHits, 1, "Repeat search inside TTL must hit bounded per-workspace cache");
  });

  it("Phase 7 & 8: Failed reconnect preserves healthy Spotify & Apple connections; Apple ignores spoofed client storefront", async () => {
    // 1. Connect healthy Spotify
    const spStart1 = await apiFetch(
      `/api/workspaces/${artistWorkspaceId}/connected-music/spotify/oauth/start`,
      { method: "POST", token: artistToken }
    );
    const spCookie1 = extractSetCookieValue(spStart1.headers, "kh_music_oauth_nonce");
    const spState1 = new URL(spStart1.json.authorizeUrl).searchParams.get("state")!;
    mockExternalFetchHandler = async (url) => {
      if (url === "https://accounts.spotify.com/api/token") {
        return new Response(
          JSON.stringify({
            access_token: "sp_healthy_access",
            refresh_token: "sp_healthy_refresh",
            expires_in: 3600,
            scope: "user-read-email user-read-private playlist-modify-public",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url === "https://api.spotify.com/v1/me") {
        return new Response(JSON.stringify({ id: "sp_healthy_user", display_name: "Ada Wave" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response("{}", { status: 404 });
    };
    await apiFetch(
      `/api/connected-music/spotify/callback?code=healthy_1&state=${encodeURIComponent(spState1)}`,
      { cookie: spCookie1 }
    );
    const healthyBefore = db.getConnectedMusicConnection(artistWorkspaceId, "spotify")!;
    assert.equal(healthyBefore.status, "connected");
    const healthyCipherBefore = healthyBefore.encryptedPayload;

    // 2. Attempt Spotify reconnect that fails mid-exchange -> MUST preserve healthy connection!
    const spStart2 = await apiFetch(
      `/api/workspaces/${artistWorkspaceId}/connected-music/spotify/oauth/start`,
      { method: "POST", token: artistToken }
    );
    const spCookie2 = extractSetCookieValue(spStart2.headers, "kh_music_oauth_nonce");
    const spState2 = new URL(spStart2.json.authorizeUrl).searchParams.get("state")!;
    mockExternalFetchHandler = async () =>
      new Response(JSON.stringify({ error: "invalid_grant" }), { status: 400 });
    const failedReconnect = await apiFetch(
      `/api/connected-music/spotify/callback?code=bad_reconnect&state=${encodeURIComponent(spState2)}`,
      { cookie: spCookie2 }
    );
    assert.ok(failedReconnect.status >= 400);
    const healthyAfter = db.getConnectedMusicConnection(artistWorkspaceId, "spotify")!;
    assert.equal(healthyAfter.status, "connected", "Failed reconnect must NOT downgrade healthy connection");
    assert.equal(healthyAfter.encryptedPayload, healthyCipherBefore, "Healthy encrypted payload must remain intact");
    assert.equal(healthyAfter.externalAccountId, "sp_healthy_user");

    // 3. Apple MusicKit ignores spoofed storefront hint and records token lifecycle metadata
    mockExternalFetchHandler = async (url) => {
      if (url === "https://api.music.apple.com/v1/me/storefront") {
        return new Response(
          JSON.stringify({ data: [{ id: "gb", attributes: { name: "United Kingdom" } }] }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response("{}", { status: 404 });
    };
    const devTokenExp = new Date(Date.now() + 86400_000).toISOString();
    const mkOk = await apiFetch(
      `/api/workspaces/${artistWorkspaceId}/connected-music/apple_music/musickit-complete`,
      {
        method: "POST",
        token: artistToken,
        body: {
          musicUserToken: "apple_healthy_mut",
          storefront: "jp", // spoofed hint — must be ignored!
          developerTokenExpiresAt: devTokenExp,
        },
      }
    );
    assert.equal(mkOk.status, 200);
    assert.equal(mkOk.json.connection.countryOrStorefront, "gb");
    const rawAppleBefore = db.getConnectedMusicConnection(artistWorkspaceId, "apple_music")!;
    assert.equal(rawAppleBefore.metadata?.storefrontSource, "apple_verified_api");
    assert.equal(rawAppleBefore.metadata?.clientStorefrontHintIgnored, true);
    assert.equal(rawAppleBefore.metadata?.musicUserTokenExpiryKnown, false);
    assert.equal(rawAppleBefore.metadata?.developerTokenExpiresAt, devTokenExp);

    // 4. Failed Apple MusicKit reconnect preserves existing healthy Apple connection
    mockExternalFetchHandler = async () =>
      new Response(JSON.stringify({ errors: [{ title: "Unauthorized" }] }), { status: 401 });
    const mkFail = await apiFetch(
      `/api/workspaces/${artistWorkspaceId}/connected-music/apple_music/musickit-complete`,
      {
        method: "POST",
        token: artistToken,
        body: { musicUserToken: "bad_apple_mut_token_123456" },
      }
    );
    assert.equal(mkFail.status, 401);
    const rawAppleAfter = db.getConnectedMusicConnection(artistWorkspaceId, "apple_music")!;
    assert.equal(rawAppleAfter.status, "connected");
    assert.equal(rawAppleAfter.encryptedPayload, rawAppleBefore.encryptedPayload);

    const events = db.getConnectedMusicEvents(artistWorkspaceId, 50);
    assert.ok(events.some((e) => e.action === "oauth_reconnect_failed"));
    assert.ok(events.some((e) => e.action === "musickit_reconnect_failed"));
  });

  it("Phase 9 & 10: Viewer blocked on /verify & /search; Admin diagnostics expose safe metadata with zero secret/userId leaks", async () => {
    const viewerVerify = await apiFetch(
      `/api/workspaces/${artistWorkspaceId}/connected-music/spotify/verify`,
      { method: "POST", token: viewerToken }
    );
    assert.equal(viewerVerify.status, 403);

    const viewerSearch = await apiFetch(
      `/api/workspaces/${artistWorkspaceId}/connected-music/spotify/search?q=test`,
      { token: viewerToken }
    );
    assert.equal(viewerSearch.status, 403);

    const adminDiag = await apiFetch("/api/admin/connected-music/diagnostics", { token: adminToken });
    assert.equal(adminDiag.status, 200);
    const diag = adminDiag.json.diagnostics;
    assert.equal(diag.appOrigin, "https://kh-operating-system.vercel.app");
    assert.equal(diag.appOriginSource, "APP_BASE_URL");
    assert.equal(diag.encryption.state, "ready");
    assert.ok(diag.encryption.activeKeyId.startsWith("k_"));
    assert.equal(diag.csp.appleMusicKitScriptAllowed, true);
    assert.equal(diag.csp.appleMusicKitFrameAllowed, true);
    assert.ok(diag.oauthStateStore);
    for (const evt of diag.recentEvents) {
      assert.equal("userId" in evt, false, "Sanitized events must not expose userId");
      assert.equal("details" in evt, false, "Sanitized events must not expose raw details");
    }
    const rawText = adminDiag.text;
    assert.equal(rawText.includes(DEDICATED_KEY_V2), false);
    assert.equal(rawText.includes(LEGACY_AUDIO_KEY), false);
    assert.equal(rawText.includes(LEGACY_SESSION_KEY), false);
    assert.equal(rawText.includes("hardening_sp_client_secret"), false);
    assert.equal(rawText.includes("sp_healthy_access"), false);
    assert.equal(rawText.includes("apple_healthy_mut"), false);
  });
});
