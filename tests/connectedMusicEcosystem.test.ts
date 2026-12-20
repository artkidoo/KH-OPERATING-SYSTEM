import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type http from "node:http";
import type { AddressInfo } from "node:net";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-cm-"));
const tempDbPath = path.join(tempDir, "cm_db.json");
const tempAudioDir = path.join(tempDir, "private_audio");
fs.mkdirSync(tempAudioDir, { recursive: true });

// Generate EC P-256 keypair in-memory for Apple MusicKit ES256 verification
const appleKeyPair = crypto.generateKeyPairSync("ec", {
  namedCurve: "prime256v1",
  publicKeyEncoding: { type: "spki", format: "pem" },
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
});

process.env.NODE_ENV = "test";
process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;
process.env.KEEDOHUB_PRIVATE_AUDIO_DIR = tempAudioDir;
process.env.KEEDOHUB_AUDIO_SIGNING_SECRET = "cm_test_signing_secret_0123456789abcdef";
process.env.CONNECTED_MUSIC_TOKEN_ENCRYPTION_KEY = "cm_aes_gcm_encryption_key_0123456789abcdef";
process.env.ADMIN_BOOTSTRAP_EMAIL = "superadmin.cm@keedohub.test";
process.env.ADMIN_BOOTSTRAP_PASSWORD = "ConnectedMusicAdmin!99";
process.env.AUTH_RATE_LIMIT_PER_MIN = "1000";
process.env.APP_URL = "https://ais-dev-hrzveptl7l2uwq7ifvutfc-640039436607.europe-west1.run.app";

process.env.SPOTIFY_CLIENT_ID = "test_spotify_client_id";
process.env.SPOTIFY_CLIENT_SECRET = "test_spotify_client_secret";
process.env.SPOTIFY_APP_TIER = "personal";
process.env.SPOTIFY_PERSONAL_ALLOWLIST_EMAILS = "artist1.cm@keedohub.test";

process.env.APPLE_MUSIC_TEAM_ID = "TEAM123456";
process.env.APPLE_MUSIC_KEY_ID = "KEY987654";
process.env.APPLE_MUSIC_PRIVATE_KEY = appleKeyPair.privateKey;
process.env.APPLE_MUSIC_STOREFRONT = "us";

process.env.YOUTUBE_CLIENT_ID = "test_yt_client_id";
process.env.YOUTUBE_CLIENT_SECRET = "test_yt_client_secret";

const { JsonStore, setActiveStore } = await import("../server/db/persistence");
const { db } = await import("../server/db");
const { createApiApp } = await import("../server/app");
const { resetRateLimitBuckets } = await import("../server/security/guards");
const { encryptTokenPayload, decryptTokenPayload } = await import("../server/music/cryptoStore");
const { generateAppleDeveloperToken } = await import("../server/music/appleMusicProvider");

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
    return new Response(JSON.stringify({ error: { message: "Unexpected external fetch in test" } }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
  return realFetch(input as any, init);
}) as typeof fetch;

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

describe("KeedoHub Connected Music Ecosystem (Spotify, Apple Music & YouTube Music)", () => {
  let adminToken = "";
  let artist1Token = "";
  let artist1WorkspaceId = "";
  let artist2Token = "";
  let artist2WorkspaceId = "";
  let viewerToken = "";
  let release1Id = "";
  let release1Slug = "";
  let revokedYouTubeCalled = false;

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
        email: "artist1.cm@keedohub.test",
        password: "Artist1Password!99",
        fullName: "Nia Sol",
        workspaceName: "Nia Sol Music",
        identityType: "artist",
      },
    });
    assert.equal(s1.status, 201);
    artist1Token = s1.json.token;
    artist1WorkspaceId = s1.json.workspaces[0].id;

    const s2 = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "artist2.cm@keedohub.test",
        password: "Artist2Password!99",
        fullName: "Kofi Blaze",
        workspaceName: "Kofi Sound",
        identityType: "artist",
      },
    });
    assert.equal(s2.status, 201);
    artist2Token = s2.json.token;
    artist2WorkspaceId = s2.json.workspaces[0].id;

    // Create a release in artist1WorkspaceId and enable public showcase
    const relRes = await apiFetch(`/api/workspaces/${artist1WorkspaceId}/releases`, {
      method: "POST",
      token: artist1Token,
      body: {
        title: "Midnight Signals",
        artistName: "Nia Sol",
        releaseType: "Single",
        releaseDate: "2026-12-20",
        genre: "Alt-R&B",
        coverUrl: "https://cdn.example.test/midnight-signals-cover.png",
        audioUrl: "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA",
      },
    });
    assert.equal(relRes.status, 201);
    release1Id = relRes.json.release.id;
    const blueprintRes = await apiFetch(
      `/api/workspaces/${artist1WorkspaceId}/releases/${release1Id}/blueprint`,
      {
        method: "PUT",
        token: artist1Token,
        body: {
          publicEnabled: true,
          publicSlug: "midnight-signals-cm-test",
        },
      }
    );
    assert.equal(blueprintRes.status, 200);
    release1Slug = blueprintRes.json?.release?.publicSlug || "midnight-signals-cm-test";

    // Invite/add a viewer user in artist1WorkspaceId
    const vSignup = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "viewer.cm@keedohub.test",
        password: "ViewerPassword!99",
        fullName: "Guest Viewer",
        workspaceName: "Viewer Solo",
        identityType: "artist",
      },
    });
    assert.equal(vSignup.status, 201);
    viewerToken = vSignup.json.token;

    db.addWorkspaceMember(artist1WorkspaceId, {
      userId: vSignup.json.user.id,
      name: "Guest Viewer",
      email: "viewer.cm@keedohub.test",
      role: "viewer",
      status: "active",
    });
  });

  after(async () => {
    globalThis.fetch = realFetch;
    await new Promise<void>((resolve) => server.close(() => resolve()));
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it("AES-256-GCM token vault encrypts/decrypts tokens securely and keeps ciphertexts distinct", () => {
    const sample = {
      accessToken: "sp_secret_access_12345",
      refreshToken: "sp_secret_refresh_98765",
      expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    };
    const enc1 = encryptTokenPayload(sample);
    const enc2 = encryptTokenPayload(sample);
    assert.ok(enc1.startsWith("enc:v1:gcm:"));
    assert.notEqual(enc1, enc2, "Random IV must produce unique ciphertext each call");
    assert.ok(!enc1.includes("sp_secret_access_12345"));

    const dec = decryptTokenPayload(enc1);
    assert.deepEqual(dec, sample);
    assert.equal(decryptTokenPayload("tampered:data"), null);
  });

  it("cryptographically signs valid Apple Music ES256 Developer Token JWTs", () => {
    const devToken = generateAppleDeveloperToken();
    const parts = devToken.token.split(".");
    assert.equal(parts.length, 3);

    const header = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8"));
    const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
    assert.equal(header.alg, "ES256");
    assert.equal(header.kid, "KEY987654");
    assert.equal(payload.iss, "TEAM123456");
    assert.ok(payload.exp > payload.iat);

    const verified = crypto.verify(
      "sha256",
      Buffer.from(`${parts[0]}.${parts[1]}`),
      { key: appleKeyPair.publicKey, dsaEncoding: "ieee-p1363" },
      Buffer.from(parts[2], "base64url")
    );
    assert.equal(verified, true);
  });

  it("returns strictly 3 music providers and works cleanly with 0 connected accounts", async () => {
    const dash = await apiFetch(`/api/workspaces/${artist1WorkspaceId}/connected-music`, {
      token: artist1Token,
    });
    assert.equal(dash.status, 200);
    assert.equal(dash.json.providers.length, 3);
    assert.deepEqual(
      dash.json.providers.map((p: any) => p.provider),
      ["spotify", "apple_music", "youtube_music"]
    );
    assert.equal(dash.json.providers[0].tierMode, "personal");
    assert.equal(dash.json.providers[0].publicProductionAllowed, false);
    assert.equal(dash.json.connections.length, 0);

    // Public release page and manual link attachment work with 0 connected providers
    const attach = await apiFetch(
      `/api/workspaces/${artist1WorkspaceId}/connected-music/releases/${release1Id}/attach-destination`,
      {
        method: "POST",
        token: artist1Token,
        body: {
          platform: "youtubeMusic",
          url: "https://music.youtube.com/watch?v=dQw4w9WgXcQ",
          source: "artist_supplied",
        },
      }
    );
    assert.equal(attach.status, 200);
    assert.equal(
      attach.json.release.smartLinks.youtubeMusic,
      "https://music.youtube.com/watch?v=dQw4w9WgXcQ"
    );
    assert.equal(attach.json.release.destinationMetadata.youtubeMusic.source, "artist_supplied");

    const pub = await apiFetch(`/api/public/releases/${release1Slug}`);
    assert.equal(pub.status, 200);
    assert.equal(
      pub.json.release.smartLinks.youtubeMusic,
      "https://music.youtube.com/watch?v=dQw4w9WgXcQ"
    );
  });

  it("enforces OAuth CSRF state + cookie binding, PKCE, and Spotify Personal Dev Mode allowlist", async () => {
    // 1. Start Spotify OAuth
    const startRes = await apiFetch(
      `/api/workspaces/${artist1WorkspaceId}/connected-music/spotify/oauth/start`,
      { method: "POST", token: artist1Token }
    );
    assert.equal(startRes.status, 200);
    const cookie = extractSetCookieValue(startRes.headers, "kh_music_oauth_nonce");
    assert.ok(cookie.startsWith("kh_music_oauth_nonce="));

    const authUrl = new URL(startRes.json.authorizeUrl);
    assert.equal(authUrl.searchParams.get("code_challenge_method"), "S256");
    assert.equal(
      authUrl.searchParams.get("redirect_uri"),
      `${process.env.APP_URL}/api/connected-music/spotify/callback`
    );
    const state = authUrl.searchParams.get("state")!;
    assert.ok(state.length >= 20);

    // 2. Reject callback missing CSRF cookie (state is also consumed single-use)
    const missingCookieRes = await apiFetch(
      `/api/connected-music/spotify/callback?code=auth_code_1&state=${encodeURIComponent(state)}`
    );
    assert.equal(missingCookieRes.status, 400);
    assert.match(missingCookieRes.text, /CSRF|cookie|expired/i);

    // 3. Reject Spotify Personal Dev Mode user NOT on KeedoHub allowlist at OAuth start (403)
    const nonAllowlistedStart = await apiFetch(
      `/api/workspaces/${artist2WorkspaceId}/connected-music/spotify/oauth/start`,
      { method: "POST", token: artist2Token }
    );
    assert.equal(nonAllowlistedStart.status, 403);
    assert.equal(nonAllowlistedStart.json.code, "ALLOWLIST_RESTRICTED");
    assert.match(nonAllowlistedStart.json.error, /Development Mode|allowlist/i);

    // Also verify upstream Spotify 403 allowlist error propagates cleanly if Spotify Dashboard blocks an unlisted account
    const startUnlistedCb = await apiFetch(
      `/api/workspaces/${artist1WorkspaceId}/connected-music/spotify/oauth/start`,
      { method: "POST", token: artist1Token }
    );
    assert.equal(startUnlistedCb.status, 200);
    const cookieUnlisted = extractSetCookieValue(startUnlistedCb.headers, "kh_music_oauth_nonce");
    const stateUnlisted = new URL(startUnlistedCb.json.authorizeUrl).searchParams.get("state")!;
    mockExternalFetchHandler = async (url) => {
      if (url === "https://accounts.spotify.com/api/token") {
        return new Response(
          JSON.stringify({
            access_token: "sp_access_unlisted",
            refresh_token: "sp_refresh_unlisted",
            expires_in: 3600,
            scope: "user-read-email user-read-private playlist-modify-public",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url === "https://api.spotify.com/v1/me") {
        return new Response(
          JSON.stringify({
            error: { status: 403, message: "User not registered in the Developer Dashboard" },
          }),
          { status: 403, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response("{}", { status: 404 });
    };

    const blockedCallback = await apiFetch(
      `/api/connected-music/spotify/callback?code=auth_code_unlisted&state=${encodeURIComponent(stateUnlisted)}`,
      { cookie: cookieUnlisted }
    );
    assert.equal(blockedCallback.status, 403);
    assert.match(blockedCallback.text, /Developer Dashboard|ALLOWLIST_RESTRICTED/i);

    // 4. Complete valid allowlisted Spotify OAuth flow
    const start2 = await apiFetch(
      `/api/workspaces/${artist1WorkspaceId}/connected-music/spotify/oauth/start`,
      { method: "POST", token: artist1Token }
    );
    assert.equal(start2.status, 200);
    const cookie2 = extractSetCookieValue(start2.headers, "kh_music_oauth_nonce");
    const state2 = new URL(start2.json.authorizeUrl).searchParams.get("state")!;

    let tokenCalls = 0;
    mockExternalFetchHandler = async (url) => {
      if (url === "https://accounts.spotify.com/api/token") {
        tokenCalls++;
        return new Response(
          JSON.stringify({
            access_token: "sp_access_nia_1",
            refresh_token: "sp_refresh_nia_1",
            expires_in: 3600,
            scope: "user-read-email user-read-private playlist-modify-public playlist-modify-private",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url === "https://api.spotify.com/v1/me") {
        return new Response(
          JSON.stringify({
            id: "sp_user_nia",
            display_name: "Nia Sol Official",
            email: "artist1.cm@keedohub.test",
            country: "NG",
            external_urls: { spotify: "https://open.spotify.com/user/sp_user_nia" },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response("{}", { status: 404 });
    };

    const okCallback = await apiFetch(
      `/api/connected-music/spotify/callback?code=auth_code_nia&state=${encodeURIComponent(state2)}`,
      { cookie: cookie2 }
    );
    assert.equal(okCallback.status, 200);
    assert.equal(tokenCalls, 1);
    assert.match(okCallback.text, /OAUTH_AUTH_SUCCESS/);
    // Must enforce strict sha256 CSP on callback HTML without leaking tokens
    const cspHeader = okCallback.headers.get("content-security-policy") || "";
    assert.match(cspHeader, /script-src 'sha256-/);
    assert.ok(!okCallback.text.includes("sp_access_nia_1"));
    assert.ok(!okCallback.text.includes("sp_refresh_nia_1"));

    // 5. Verify replay of used OAuth state fails
    const replayRes = await apiFetch(
      `/api/connected-music/spotify/callback?code=auth_code_nia&state=${encodeURIComponent(state2)}`,
      { cookie: cookie2 }
    );
    assert.equal(replayRes.status, 400);

    // 6. Verify dashboard shows connected account and NEVER leaks encryptedPayload or tokens
    const dashAfter = await apiFetch(`/api/workspaces/${artist1WorkspaceId}/connected-music`, {
      token: artist1Token,
    });
    assert.equal(dashAfter.status, 200);
    const spConn = dashAfter.json.connections.find((c: any) => c.provider === "spotify");
    assert.equal(spConn.status, "connected");
    assert.equal(spConn.accountDisplayName, "Nia Sol Official");
    assert.equal(spConn.encryptedPayload, undefined);
    assert.ok(!dashAfter.text.includes("sp_access_nia_1"));
    assert.ok(!dashAfter.text.includes("sp_refresh_nia_1"));
  });

  it("handles Spotify catalog search, 429 rate limit Retry-After, and attaches verified release link", async () => {
    // 1. 429 Retry-After propagation
    mockExternalFetchHandler = async () =>
      new Response(JSON.stringify({ error: { status: 429, message: "Rate limit" } }), {
        status: 429,
        headers: { "Retry-After": "12", "Content-Type": "application/json" },
      });

    const rateRes = await apiFetch(
      `/api/workspaces/${artist1WorkspaceId}/connected-music/spotify/search?q=Midnight&kind=track`,
      { token: artist1Token }
    );
    assert.equal(rateRes.status, 429);
    assert.equal(rateRes.json.code, "RATE_LIMITED");
    assert.equal(rateRes.json.retryAfterSeconds, 12);

    // 2. Successful catalog lookup + attach verified release link
    mockExternalFetchHandler = async (url) => {
      if (url.startsWith("https://api.spotify.com/v1/search")) {
        return new Response(
          JSON.stringify({
            tracks: {
              items: [
                {
                  id: "sp_trk_midnight",
                  uri: "spotify:track:sp_trk_midnight",
                  name: "Midnight Signals",
                  artists: [{ name: "Nia Sol" }],
                  external_urls: { spotify: "https://open.spotify.com/track/sp_trk_midnight" },
                  external_ids: { isrc: "USKEEDO26001" },
                  album: { release_date: "2026-12-20", images: [{ url: "https://i.scdn.co/image/1" }] },
                },
              ],
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response("{}", { status: 404 });
    };

    const searchRes = await apiFetch(
      `/api/workspaces/${artist1WorkspaceId}/connected-music/spotify/search?q=Midnight&kind=track`,
      { token: artist1Token }
    );
    assert.equal(searchRes.status, 200);
    assert.equal(searchRes.json.items.length, 1);
    assert.equal(searchRes.json.items[0].url, "https://open.spotify.com/track/sp_trk_midnight");

    const attachVerified = await apiFetch(
      `/api/workspaces/${artist1WorkspaceId}/connected-music/releases/${release1Id}/attach-destination`,
      {
        method: "POST",
        token: artist1Token,
        body: {
          platform: "spotify",
          url: searchRes.json.items[0].url,
          source: "provider_verified",
          externalId: searchRes.json.items[0].externalId,
          titleMatched: "Midnight Signals — Nia Sol",
        },
      }
    );
    assert.equal(attachVerified.status, 200);
    assert.equal(attachVerified.json.release.destinationMetadata.spotify.source, "provider_verified");
    assert.equal(
      attachVerified.json.release.destinationMetadata.spotify.verificationStatus,
      "verified"
    );
  });

  it("enforces Free vs Pro playlist entitlements and handles YouTube quota + revocation on disconnect", async () => {
    // Connect YouTube Music cleanly via OAuth start/callback
    const ytStart = await apiFetch(
      `/api/workspaces/${artist1WorkspaceId}/connected-music/youtube_music/oauth/start`,
      { method: "POST", token: artist1Token }
    );
    assert.equal(ytStart.status, 200);
    const ytCookie = extractSetCookieValue(ytStart.headers, "kh_music_oauth_nonce");
    const ytState = new URL(ytStart.json.authorizeUrl).searchParams.get("state")!;

    mockExternalFetchHandler = async (url) => {
      if (url === "https://oauth2.googleapis.com/token") {
        return new Response(
          JSON.stringify({
            access_token: "yt_access_1",
            refresh_token: "yt_refresh_1",
            expires_in: 3600,
            scope: "https://www.googleapis.com/auth/youtube https://www.googleapis.com/auth/youtube.readonly",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url.startsWith("https://www.googleapis.com/youtube/v3/channels")) {
        return new Response(
          JSON.stringify({
            items: [
              {
                id: "UC_NIA_SOL_01",
                snippet: {
                  title: "Nia Sol Topic & Channel",
                  customUrl: "@niasol",
                  country: "NG",
                },
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response("{}", { status: 404 });
    };

    const ytCb = await apiFetch(
      `/api/connected-music/youtube_music/callback?code=yt_code_1&state=${encodeURIComponent(ytState)}`,
      { cookie: ytCookie }
    );
    assert.equal(ytCb.status, 200);
    assert.match(ytCb.text, /OAUTH_AUTH_SUCCESS/);

    // Verify YouTube search returns both music.youtube.com and youtube.com links, and handles quotaExceeded
    mockExternalFetchHandler = async (url) => {
      if (url.startsWith("https://www.googleapis.com/youtube/v3/search")) {
        return new Response(
          JSON.stringify({
            items: [
              {
                id: { kind: "youtube#video", videoId: "vid_12345" },
                snippet: {
                  title: "Midnight Signals (Official Audio)",
                  channelTitle: "Nia Sol",
                  publishedAt: "2026-12-20T00:00:00Z",
                },
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url.startsWith("https://www.googleapis.com/youtube/v3/playlists")) {
        return new Response(
          JSON.stringify({
            id: "PL_KEEDOHUB_1",
            snippet: { title: "Nia Sol Rotation", description: "Launch mix" },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url.startsWith("https://www.googleapis.com/youtube/v3/playlistItems")) {
        return new Response(JSON.stringify({ id: "PLI_1" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (url.startsWith("https://oauth2.googleapis.com/revoke")) {
        revokedYouTubeCalled = true;
        return new Response("", { status: 200 });
      }
      return new Response("{}", { status: 404 });
    };

    const ytSearch = await apiFetch(
      `/api/workspaces/${artist1WorkspaceId}/connected-music/youtube_music/search?q=Midnight&kind=track`,
      { token: artist1Token }
    );
    assert.equal(ytSearch.status, 200);
    assert.equal(ytSearch.json.items[0].url, "https://music.youtube.com/watch?v=vid_12345");
    assert.equal(ytSearch.json.items[0].secondaryUrl, "https://www.youtube.com/watch?v=vid_12345");

    // Free tier allows 2 monthly playlist creations
    for (let i = 1; i <= 2; i++) {
      const pl = await apiFetch(
        `/api/workspaces/${artist1WorkspaceId}/connected-music/youtube_music/playlists`,
        {
          method: "POST",
          token: artist1Token,
          body: { title: `Playlist Wave ${i}`, itemIds: ["vid_12345"], isPublic: true },
        }
      );
      assert.equal(pl.status, 201);
      assert.equal(pl.json.playlist.addedCount, 1);
    }

    // 3rd playlist creation blocked on Free tier
    const pl3 = await apiFetch(
      `/api/workspaces/${artist1WorkspaceId}/connected-music/youtube_music/playlists`,
      {
        method: "POST",
        token: artist1Token,
        body: { title: "Playlist Wave 3", isPublic: true },
      }
    );
    assert.equal(pl3.status, 403);
    assert.equal(pl3.json.code, "ENTITLEMENT_LIMIT");

    // QuotaExceeded mapping check on search
    mockExternalFetchHandler = async () =>
      new Response(
        JSON.stringify({
          error: {
            code: 403,
            message: "The request cannot be completed because you have exceeded your quota.",
            errors: [{ reason: "quotaExceeded" }],
          },
        }),
        { status: 403, headers: { "Content-Type": "application/json" } }
      );
    const quotaRes = await apiFetch(
      `/api/workspaces/${artist1WorkspaceId}/connected-music/youtube_music/search?q=QuotaTest`,
      { token: artist1Token }
    );
    assert.equal(quotaRes.status, 429);
    assert.equal(quotaRes.json.code, "QUOTA_EXCEEDED");

    // Restore revoke mock & disconnect YouTube Music -> must call upstream Google revoke
    mockExternalFetchHandler = async (url) => {
      if (url.startsWith("https://oauth2.googleapis.com/revoke")) {
        revokedYouTubeCalled = true;
        return new Response("", { status: 200 });
      }
      return new Response("{}", { status: 404 });
    };
    const disc = await apiFetch(
      `/api/workspaces/${artist1WorkspaceId}/connected-music/youtube_music/disconnect`,
      { method: "POST", token: artist1Token }
    );
    assert.equal(disc.status, 200);
    assert.equal(disc.json.connection.status, "disconnected");
    assert.equal(revokedYouTubeCalled, true);
  });

  it("supports Apple MusicKit user-token completion and blocks cross-tenant/viewer unauthorized mutations", async () => {
    // 1. Apple MusicKit config & complete
    const mkCfg = await apiFetch(
      `/api/workspaces/${artist1WorkspaceId}/connected-music/apple_music/musickit-config`,
      { token: artist1Token }
    );
    assert.equal(mkCfg.status, 200);
    assert.ok(mkCfg.json.developerToken.split(".").length === 3);

    mockExternalFetchHandler = async (url) => {
      if (url === "https://api.music.apple.com/v1/me/storefront") {
        return new Response(
          JSON.stringify({ data: [{ id: "gb", attributes: { name: "United Kingdom" } }] }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response("{}", { status: 404 });
    };

    const mkDone = await apiFetch(
      `/api/workspaces/${artist1WorkspaceId}/connected-music/apple_music/musickit-complete`,
      {
        method: "POST",
        token: artist1Token,
        body: { musicUserToken: "apple_mut_secret_token_999" },
      }
    );
    assert.equal(mkDone.status, 200);
    assert.equal(mkDone.json.connection.status, "connected");
    assert.equal(mkDone.json.connection.countryOrStorefront, "gb");

    // 2. Promo draft pack generation works from release data (1 pack on Free, 2nd blocked)
    const pack1 = await apiFetch(
      `/api/workspaces/${artist1WorkspaceId}/connected-music/releases/${release1Id}/campaign-drafts`,
      { method: "POST", token: artist1Token }
    );
    assert.equal(pack1.status, 201);
    assert.equal(pack1.json.drafts.length, 3);
    assert.equal(pack1.json.drafts[0].status, "draft");

    const pack2 = await apiFetch(
      `/api/workspaces/${artist1WorkspaceId}/connected-music/releases/${release1Id}/campaign-drafts`,
      { method: "POST", token: artist1Token }
    );
    assert.equal(pack2.status, 403);
    assert.equal(pack2.json.code, "ENTITLEMENT_LIMIT");

    // 3. Cross-tenant isolation: artist2 cannot view or mutate artist1's Connected Music
    const crossRead = await apiFetch(`/api/workspaces/${artist1WorkspaceId}/connected-music`, {
      token: artist2Token,
    });
    assert.ok(crossRead.status === 403 || crossRead.status === 404);

    // 4. Viewer role cannot start OAuth or attach release destinations
    const viewerStart = await apiFetch(
      `/api/workspaces/${artist1WorkspaceId}/connected-music/spotify/oauth/start`,
      { method: "POST", token: viewerToken }
    );
    assert.equal(viewerStart.status, 403);

    const viewerAttach = await apiFetch(
      `/api/workspaces/${artist1WorkspaceId}/connected-music/releases/${release1Id}/attach-destination`,
      {
        method: "POST",
        token: viewerToken,
        body: { platform: "spotify", url: "https://open.spotify.com/track/123" },
      }
    );
    assert.equal(viewerAttach.status, 403);

    // 5. Reject mismatched DSP URL domain
    const badUrl = await apiFetch(
      `/api/workspaces/${artist1WorkspaceId}/connected-music/releases/${release1Id}/attach-destination`,
      {
        method: "POST",
        token: artist1Token,
        body: { platform: "spotify", url: "https://evil.example.com/track/123" },
      }
    );
    assert.equal(badUrl.status, 400);
  });

  it("exposes sanitized Connected Music diagnostics in Admin HQ while preserving core billing/AI/email diagnostics", async () => {
    const adminDiag = await apiFetch("/api/admin/connected-music/diagnostics", { token: adminToken });
    assert.equal(adminDiag.status, 200);
    assert.equal(adminDiag.json.diagnostics.providers.length, 3);
    assert.equal(adminDiag.json.diagnostics.encryptionKeyConfigured, true);
    assert.ok(!adminDiag.text.includes("sp_access_nia_1"));
    assert.ok(!adminDiag.text.includes("apple_mut_secret_token_999"));
    assert.ok(!adminDiag.text.includes("test_spotify_client_secret"));

    const adminSummary = await apiFetch("/api/admin/integrations/summary", { token: adminToken });
    assert.equal(adminSummary.status, 200);
    assert.ok(Array.isArray(adminSummary.json.summary.paymentProviders));
    assert.ok(adminSummary.json.summary.aiProvider);
    assert.ok(adminSummary.json.summary.emailHealth);
    assert.ok(adminSummary.json.summary.connectedMusic);
  });

  it("recovers mid-session 401 via token refresh, marks revoked refresh tokens cleanly, handles 429 QUOTA_EXCEEDED, and clamps callback 502", async () => {
    // 1. Growth Hub integrations reflects live Spotify + Apple Music Connected state
    const growthBefore = await apiFetch(
      `/api/workspaces/${artist1WorkspaceId}/growth/integrations`,
      { token: artist1Token }
    );
    assert.equal(growthBefore.status, 200);
    const spGrowthBefore = growthBefore.json.integrations.find(
      (i: any) => i.id === "spotify_for_artists"
    );
    assert.equal(spGrowthBefore.status, "Connected");

    // 2. Spotify structured 429 QUOTA_EXCEEDED JSON body mapping
    mockExternalFetchHandler = async () =>
      new Response(
        JSON.stringify({
          error: { status: 429, reason: "QUOTA_EXCEEDED", message: "Personal quota exceeded" },
        }),
        { status: 429, headers: { "Retry-After": "30", "Content-Type": "application/json" } }
      );
    const spQuota = await apiFetch(
      `/api/workspaces/${artist1WorkspaceId}/connected-music/spotify/search?q=Signals`,
      { token: artist1Token }
    );
    assert.equal(spQuota.status, 429);
    assert.equal(spQuota.json.code, "QUOTA_EXCEEDED");
    assert.equal(spQuota.json.retryAfterSeconds, 30);

    // 3. Reactive 401 -> transparent refresh -> retry succeeds without failing caller
    let searchAttempts = 0;
    let refreshUsed = false;
    mockExternalFetchHandler = async (url, init) => {
      if (url.startsWith("https://api.spotify.com/v1/search")) {
        searchAttempts++;
        const auth = (init?.headers as Record<string, string> | undefined)?.Authorization || "";
        if (searchAttempts === 1) {
          return new Response(
            JSON.stringify({ error: { status: 401, message: "The access token expired" } }),
            { status: 401, headers: { "Content-Type": "application/json" } }
          );
        }
        assert.equal(auth, "Bearer sp_access_refreshed_2");
        return new Response(
          JSON.stringify({
            tracks: {
              items: [
                {
                  id: "sp_trk_recovered",
                  uri: "spotify:track:sp_trk_recovered",
                  name: "Recovered Track",
                  artists: [{ name: "Nia Sol" }],
                  external_urls: { spotify: "https://open.spotify.com/track/sp_trk_recovered" },
                  album: { images: [] },
                },
              ],
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url === "https://accounts.spotify.com/api/token") {
        refreshUsed = true;
        return new Response(
          JSON.stringify({
            access_token: "sp_access_refreshed_2",
            refresh_token: "sp_refresh_nia_2",
            expires_in: 3600,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response("{}", { status: 404 });
    };

    const recovered = await apiFetch(
      `/api/workspaces/${artist1WorkspaceId}/connected-music/spotify/search?q=Recovered`,
      { token: artist1Token }
    );
    assert.equal(recovered.status, 200);
    assert.equal(searchAttempts, 2);
    assert.equal(refreshUsed, true);
    assert.equal(recovered.json.items[0].title, "Recovered Track");

    // 4. Revoked refresh token (invalid_grant) -> transitions to "revoked", scrubs encryptedPayload, alerts Growth Hub & Admin
    mockExternalFetchHandler = async (url) => {
      if (url.startsWith("https://api.spotify.com/v1/search")) {
        return new Response(
          JSON.stringify({ error: { status: 401, message: "Token expired" } }),
          { status: 401, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url === "https://accounts.spotify.com/api/token") {
        return new Response(
          JSON.stringify({ error: "invalid_grant", error_description: "Refresh token revoked" }),
          { status: 400, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response("{}", { status: 404 });
    };
    const revokedRes = await apiFetch(
      `/api/workspaces/${artist1WorkspaceId}/connected-music/spotify/search?q=Revoked`,
      { token: artist1Token }
    );
    assert.equal(revokedRes.status, 401);

    const rawConn = db.getConnectedMusicConnection(artist1WorkspaceId, "spotify");
    assert.equal(rawConn?.status, "revoked");
    assert.equal(rawConn?.encryptedPayload, undefined);
    assert.equal("encryptedPayload" in (rawConn || {}), false);

    const growthAfter = await apiFetch(
      `/api/workspaces/${artist1WorkspaceId}/growth/integrations`,
      { token: artist1Token }
    );
    const spGrowthAfter = growthAfter.json.integrations.find(
      (i: any) => i.id === "spotify_for_artists"
    );
    assert.equal(spGrowthAfter.status, "Needs authorization");

    const adminDiag = await apiFetch("/api/admin/connected-music/diagnostics", { token: adminToken });
    const spDiag = adminDiag.json.diagnostics.providers.find((p: any) => p.provider === "spotify");
    assert.ok(spDiag.errorOrExpiredCount >= 1);

    // 5. Trailing-slash OAuth callback works & clamps upstream 502 away from 502/503/504 proxy intercept codes
    const startSlash = await apiFetch(
      `/api/workspaces/${artist1WorkspaceId}/connected-music/spotify/oauth/start`,
      { method: "POST", token: artist1Token }
    );
    assert.equal(startSlash.status, 200);
    const cookieSlash = extractSetCookieValue(startSlash.headers, "kh_music_oauth_nonce");
    const stateSlash = new URL(startSlash.json.authorizeUrl).searchParams.get("state")!;
    mockExternalFetchHandler = async () =>
      new Response(JSON.stringify({ error: "bad_gateway" }), {
        status: 502,
        headers: { "Content-Type": "application/json" },
      });
    const cbSlash = await apiFetch(
      `/api/connected-music/spotify/callback/?code=test_502&state=${encodeURIComponent(stateSlash)}`,
      { cookie: cookieSlash }
    );
    assert.equal(cbSlash.status, 500);
    assert.match(cbSlash.text, /OAUTH_AUTH_ERROR/);
  });
});
