import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type http from "node:http";
import type { AddressInfo } from "node:net";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-mi-"));
const tempDbPath = path.join(tempDir, "mi_db.json");
const tempAudioDir = path.join(tempDir, "private_audio");
fs.mkdirSync(tempAudioDir, { recursive: true });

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
process.env.KEEDOHUB_AUDIO_SIGNING_SECRET = "mi_test_signing_secret_0123456789abcdef";
process.env.CONNECTED_MUSIC_TOKEN_ENCRYPTION_KEY = crypto.randomBytes(32).toString("hex");
process.env.ADMIN_BOOTSTRAP_EMAIL = "superadmin.mi@keedohub.test";
process.env.ADMIN_BOOTSTRAP_PASSWORD = "MusicIntelAdmin!99";
process.env.AUTH_RATE_LIMIT_PER_MIN = "2000";
process.env.APP_BASE_URL = "https://kh-operating-system.vercel.app";

process.env.SPOTIFY_CLIENT_ID = "mi_spotify_client_id";
process.env.SPOTIFY_CLIENT_SECRET = "mi_spotify_client_secret";
process.env.SPOTIFY_APP_TIER = "business";

process.env.APPLE_MUSIC_TEAM_ID = "TEAMMI0001";
process.env.APPLE_MUSIC_KEY_ID = "KEYMI00001";
process.env.APPLE_MUSIC_PRIVATE_KEY = appleKeyPair.privateKey;
process.env.APPLE_MUSIC_STOREFRONT = "us";

process.env.YOUTUBE_CLIENT_ID = "mi_yt_client_id";
process.env.YOUTUBE_CLIENT_SECRET = "mi_yt_client_secret";
process.env.YOUTUBE_API_KEY = "mi_yt_public_api_key";

const { JsonStore, setActiveStore } = await import("../server/db/persistence");
const { db } = await import("../server/db");
const { createApiApp } = await import("../server/app");
const { resetRateLimitBuckets } = await import("../server/security/guards");
const { clearSpotifyAppTokenCacheForTest } = await import("../server/music/spotifyProvider");
const { clearYouTubeSearchCacheForTest } = await import("../server/music/youtubeMusicProvider");
const { resolveAppleMusicUrl } = await import("../server/music/appleMusicProvider");
const {
  clearMusicIntelligenceCacheForTest,
  classifyLinkRole,
  validateProviderHttpsUrl,
  musicIntelligenceService,
} = await import("../server/music/musicIntelligenceService");
const { buildAiAssistedEpkDraft } = await import("../server/domain/epkIntelligence");
const { encryptTokenPayload } = await import("../server/music/cryptoStore");

const realFetch = globalThis.fetch;
let mockExternalFetchHandler: ((url: string, init?: RequestInit) => Promise<Response>) | null = null;

globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
  if (
    url.startsWith("https://accounts.spotify.com") ||
    url.startsWith("https://api.spotify.com") ||
    url.startsWith("https://oauth2.googleapis.com") ||
    url.startsWith("https://www.googleapis.com") ||
    url.startsWith("https://www.youtube.com/oembed") ||
    url.startsWith("https://api.music.apple.com")
  ) {
    if (mockExternalFetchHandler) {
      return mockExternalFetchHandler(url, init);
    }
    return new Response(JSON.stringify({ error: { message: "Unexpected external fetch in Music Intelligence test" } }), {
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
  options: { method?: string; token?: string; body?: any } = {}
): Promise<{ status: number; json: any; text: string; headers: Headers }> {
  const headers: Record<string, string> = {};
  if (options.body !== undefined) headers["Content-Type"] = "application/json";
  if (options.token) headers["Authorization"] = `Bearer ${options.token}`;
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

describe("Centralized KeedoHub Music Intelligence", () => {
  let superAdminToken = "";
  let supportToken = "";
  let artistAToken = "";
  let artistAWorkspaceId = "";
  let artistBToken = "";
  let artistBWorkspaceId = "";
  let viewerAToken = "";
  let releaseAId = "";
  let releasePlainId = "";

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

    // Super admin login
    const adminLogin = await apiFetch("/api/auth/login", {
      method: "POST",
      body: {
        email: process.env.ADMIN_BOOTSTRAP_EMAIL,
        password: process.env.ADMIN_BOOTSTRAP_PASSWORD,
      },
    });
    assert.equal(adminLogin.status, 200);
    superAdminToken = adminLogin.json.token;

    // Create a support admin account for RBAC verification
    const supportSignup = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "support.mi@keedohub.test",
        password: "SupportPassword!99",
        fullName: "Support Reviewer",
        workspaceName: "Support Personal",
        identityType: "artist",
      },
    });
    assert.equal(supportSignup.status, 201);
    db.updateUserSystemRole(supportSignup.json.user.id, "support");
    const supportLogin = await apiFetch("/api/auth/login", {
      method: "POST",
      body: { email: "support.mi@keedohub.test", password: "SupportPassword!99" },
    });
    assert.equal(supportLogin.status, 200);
    supportToken = supportLogin.json.token;

    // Artist A (unique artist name)
    const sA = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "artiste.a@keedohub.test",
        password: "ArtistAPassword!99",
        fullName: "Zuri Kalani",
        workspaceName: "Zuri Kalani Studio",
        identityType: "artist",
      },
    });
    assert.equal(sA.status, 201);
    artistAToken = sA.json.token;
    artistAWorkspaceId = sA.json.workspaces[0].id;

    db.updateArtistDNA(artistAWorkspaceId, {
      stageName: "Zuri Kalani",
      primaryGenre: "Alt-R&B",
      bio: "Independent Alt-R&B vocalist and producer.",
    });

    // Artist B (short/common stage name to test ambiguity flagging & tenant isolation)
    const sB = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "artiste.b@keedohub.test",
        password: "ArtistBPassword!99",
        fullName: "Nova",
        workspaceName: "Nova Sound",
        identityType: "artist",
      },
    });
    assert.equal(sB.status, 201);
    artistBToken = sB.json.token;
    artistBWorkspaceId = sB.json.workspaces[0].id;

    // Viewer in Workspace A
    const sV = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "viewer.mi@keedohub.test",
        password: "ViewerPassword!99",
        fullName: "Viewer Guest",
        workspaceName: "Viewer Workspace",
        identityType: "artist",
      },
    });
    assert.equal(sV.status, 201);
    viewerAToken = sV.json.token;
    db.addWorkspaceMember(artistAWorkspaceId, {
      userId: sV.json.user.id,
      name: "Viewer Guest",
      email: "viewer.mi@keedohub.test",
      role: "viewer",
      status: "active",
    });

    // Release A with Spotify + Apple Music links supplied (YouTube missing for discovery)
    const relA = await apiFetch(`/api/workspaces/${artistAWorkspaceId}/releases`, {
      method: "POST",
      token: artistAToken,
      body: {
        title: "Velvet Horizon",
        artistName: "Zuri Kalani",
        releaseType: "Single",
        genre: "Alt-R&B",
        coverUrl: "https://cdn.example.test/velvet-horizon-cover.png",
        audioUrl: "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA",
      },
    });
    assert.equal(relA.status, 201);
    releaseAId = relA.json.release.id;
    db.updateRelease(releaseAId, artistAWorkspaceId, {
      smartLinks: {
        spotify: "https://open.spotify.com/track/spTrackVelvet1",
        appleMusic: "https://music.apple.com/us/album/velvet-horizon/99887766?i=11223344",
      },
    });

    // Plain release WITHOUT any DSP links (must succeed cleanly without blocking)
    const relPlain = await apiFetch(`/api/workspaces/${artistAWorkspaceId}/releases`, {
      method: "POST",
      token: artistAToken,
      body: {
        title: "Unreleased Demo Sketch",
        artistName: "Zuri Kalani",
        releaseType: "Single",
        genre: "Alt-R&B",
        coverUrl: "https://cdn.example.test/demo-sketch-cover.png",
        audioUrl: "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA",
      },
    });
    assert.equal(relPlain.status, 201);
    releasePlainId = relPlain.json.release.id;
  });

  beforeEach(() => {
    clearSpotifyAppTokenCacheForTest();
    clearYouTubeSearchCacheForTest();
    clearMusicIntelligenceCacheForTest();
    process.env.YOUTUBE_API_KEY = "mi_yt_public_api_key";
    mockExternalFetchHandler = null;
  });

  after(async () => {
    globalThis.fetch = realFetch;
    await new Promise<void>((resolve) => server.close(() => resolve()));
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it("validates SSRF rules and distinguishes distributor vs streaming URL roles", () => {
    assert.equal(classifyLinkRole("https://distrokid.com/hyperfollow/zurikalani/velvet-horizon"), "distributor");
    assert.equal(classifyLinkRole("https://open.spotify.com/track/abc123"), "streaming_destination");
    assert.equal(classifyLinkRole("https://music.apple.com/us/album/test/123"), "streaming_destination");

    assert.equal(validateProviderHttpsUrl("http://localhost:3000/track/1").ok, false);
    assert.equal(validateProviderHttpsUrl("https://127.0.0.1/spotify").ok, false);
    assert.equal(validateProviderHttpsUrl("https://evil.example.com/track/1", "spotify").ok, false);
    assert.equal(validateProviderHttpsUrl("https://open.spotify.com/artist/zuri123", "spotify").ok, true);
    assert.equal(resolveAppleMusicUrl("https://music.apple.com.evil.com/us/album/x/123"), null);
    assert.equal(resolveAppleMusicUrl("https://music.apple.com/us/album/velvet-horizon/123456")?.id, "123456");
  });

  it("rejects spoofed platform subdomain bypasses when attaching release destinations", async () => {
    const res = await apiFetch(
      `/api/workspaces/${artistAWorkspaceId}/connected-music/releases/${releaseAId}/attach-destination`,
      {
        method: "POST",
        token: artistAToken,
        body: {
          platform: "spotify",
          url: "https://spotify.com.evil.com/track/spoofed123",
        },
      }
    );
    assert.equal(res.status, 400);
  });

  it("matches artist identities centrally across Spotify, Apple Music & YouTube without artist OAuth", async () => {
    let spotifyClientCredsCalled = false;

    mockExternalFetchHandler = async (url, init) => {
      if (url === "https://accounts.spotify.com/api/token") {
        const bodyText = String(init?.body || "");
        if (bodyText.includes("grant_type=client_credentials")) {
          spotifyClientCredsCalled = true;
        }
        return new Response(JSON.stringify({ access_token: "sp_app_token_1", expires_in: 3600 }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (url.startsWith("https://api.spotify.com/v1/search")) {
        const u = new URL(url);
        const type = u.searchParams.get("type");
        if (type === "artist") {
          return new Response(
            JSON.stringify({
              artists: {
                items: [
                  {
                    id: "sp_artist_zuri",
                    name: "Zuri Kalani",
                    genres: ["alt-r&b", "soul"],
                    external_urls: { spotify: "https://open.spotify.com/artist/sp_artist_zuri" },
                    images: [{ url: "https://i.scdn.co/image/zuri.jpg" }],
                  },
                ],
              },
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        }
        return new Response(
          JSON.stringify({
            tracks: {
              items: [
                {
                  id: "spTrackVelvet1",
                  name: "Velvet Horizon",
                  artists: [{ id: "sp_artist_zuri", name: "Zuri Kalani" }],
                  external_urls: { spotify: "https://open.spotify.com/track/spTrackVelvet1" },
                },
              ],
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url.startsWith("https://api.music.apple.com/v1/catalog/us/search")) {
        const u = new URL(url);
        const types = u.searchParams.get("types");
        if (types === "artists") {
          return new Response(
            JSON.stringify({
              results: {
                artists: {
                  data: [
                    {
                      id: "am_artist_zuri",
                      attributes: {
                        name: "Zuri Kalani",
                        genreNames: ["R&B/Soul"],
                        url: "https://music.apple.com/us/artist/zuri-kalani/am_artist_zuri",
                      },
                    },
                  ],
                },
              },
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        }
        return new Response(
          JSON.stringify({
            results: {
              songs: {
                data: [
                  {
                    id: "11223344",
                    attributes: {
                      name: "Velvet Horizon",
                      artistName: "Zuri Kalani",
                      url: "https://music.apple.com/us/album/velvet-horizon/99887766?i=11223344",
                    },
                  },
                ],
              },
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url.startsWith("https://www.googleapis.com/youtube/v3/search")) {
        return new Response(
          JSON.stringify({
            items: [
              {
                id: { channelId: "UCzuriKalani99" },
                snippet: {
                  channelId: "UCzuriKalani99",
                  channelTitle: "Zuri Kalani",
                  title: "Zuri Kalani",
                  thumbnails: { high: { url: "https://yt3.ggpht.com/zuri.jpg" } },
                },
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response("{}", { status: 404 });
    };

    const matchRes = await apiFetch(
      `/api/workspaces/${artistAWorkspaceId}/music-intelligence/artist-match`,
      { method: "POST", token: artistAToken, body: {} }
    );
    assert.equal(matchRes.status, 200);
    assert.equal(spotifyClientCredsCalled, true, "Spotify must authenticate via server client_credentials");
    assert.equal(matchRes.json.identities.length, 3);

    const spId = matchRes.json.identities.find((i: any) => i.provider === "spotify");
    assert.ok(spId);
    assert.equal(spId.displayName, "Zuri Kalani");
    assert.ok(spId.confidenceScore >= 80);

    // Artist confirms Spotify identity -> syncs into Artist DNA and locks from overwrite
    const confirmRes = await apiFetch(
      `/api/workspaces/${artistAWorkspaceId}/music-intelligence/identities/spotify/respond`,
      {
        method: "POST",
        token: artistAToken,
        body: { action: "confirm" },
      }
    );
    assert.equal(confirmRes.status, 200);
    assert.equal(confirmRes.json.identity.status, "artist_confirmed");
    const dnaAfter = db.getArtistDNA(artistAWorkspaceId);
    assert.equal(dnaAfter?.preferences?.streamingLinks?.spotify, "https://open.spotify.com/artist/sp_artist_zuri");

    // Re-running artist-match MUST preserve artist_confirmed identity without overwriting it
    mockExternalFetchHandler = async (url) => {
      if (url === "https://accounts.spotify.com/api/token") {
        return new Response(JSON.stringify({ access_token: "sp_app_token_2", expires_in: 3600 }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response(JSON.stringify({ artists: { items: [] }, results: {}, items: [] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    };
    const reMatch = await apiFetch(
      `/api/workspaces/${artistAWorkspaceId}/music-intelligence/artist-match`,
      { method: "POST", token: artistAToken, body: { forceRefresh: true } }
    );
    assert.equal(reMatch.status, 200);
    const spAfterReMatch = reMatch.json.identities.find((i: any) => i.provider === "spotify");
    assert.equal(spAfterReMatch.status, "artist_confirmed");
    assert.equal(spAfterReMatch.externalUrl, "https://open.spotify.com/artist/sp_artist_zuri");

    // Flagging mismatch on YouTube marks rejected and avoids suggesting the rejected ID again
    const rejectRes = await apiFetch(
      `/api/workspaces/${artistAWorkspaceId}/music-intelligence/identities/youtube_music/respond`,
      {
        method: "POST",
        token: artistAToken,
        body: { action: "flag_mismatch", reason: "Different channel" },
      }
    );
    assert.equal(rejectRes.status, 200);
    assert.equal(rejectRes.json.identity.status, "rejected");
  });

  it("flags ambiguous or short artist stage names as needs_review", async () => {
    mockExternalFetchHandler = async (url) => {
      if (url === "https://accounts.spotify.com/api/token") {
        return new Response(JSON.stringify({ access_token: "sp_app_tok", expires_in: 3600 }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (url.startsWith("https://api.spotify.com/v1/search")) {
        return new Response(
          JSON.stringify({
            artists: {
              items: [
                {
                  id: "nova_1",
                  name: "Nova",
                  genres: [],
                  external_urls: { spotify: "https://open.spotify.com/artist/nova_1" },
                },
                {
                  id: "nova_2",
                  name: "Nova",
                  genres: [],
                  external_urls: { spotify: "https://open.spotify.com/artist/nova_2" },
                },
              ],
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response(JSON.stringify({ results: {}, items: [] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    };

    const res = await apiFetch(
      `/api/workspaces/${artistBWorkspaceId}/music-intelligence/artist-match`,
      {
        method: "POST",
        token: artistBToken,
        body: { providers: ["spotify"] },
      }
    );
    assert.equal(res.status, 200);
    const sp = res.json.identities.find((i: any) => i.provider === "spotify");
    assert.ok(sp);
    assert.equal(sp.ambiguityFlag, true);
    assert.equal(sp.status, "needs_review");
  });

  it("enforces workspace isolation so Workspace A YouTube OAuth token is never used for Workspace B", async () => {
    delete process.env.YOUTUBE_API_KEY;
    db.upsertConnectedMusicConnection(artistAWorkspaceId, "youtube_music", {
      connectedByUserId: "user-a",
      status: "connected",
      scopes: ["https://www.googleapis.com/auth/youtube.readonly"],
      encryptedPayload: encryptTokenPayload({
        accessToken: "wsA_secret_yt_oauth_token",
        expiresAt: new Date(Date.now() + 3600_000).toISOString(),
      }),
    });

    let capturedAuthHeaders: string[] = [];
    mockExternalFetchHandler = async (_url, init) => {
      const auth = (init?.headers as Record<string, string> | undefined)?.Authorization || "";
      if (auth) capturedAuthHeaders.push(auth);
      return new Response(JSON.stringify({ items: [] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    };

    try {
      const resB = await apiFetch(
        `/api/workspaces/${artistBWorkspaceId}/music-intelligence/artist-match`,
        {
          method: "POST",
          token: artistBToken,
          body: { providers: ["youtube_music"] },
        }
      );
      assert.equal(resB.status, 200);
      assert.equal(
        capturedAuthHeaders.some((h) => h.includes("wsA_secret_yt_oauth_token")),
        false,
        "Workspace B must NEVER receive Workspace A's OAuth token"
      );
    } finally {
      db.upsertConnectedMusicConnection(artistAWorkspaceId, "youtube_music", {
        status: "disconnected",
      });
    }
  });

  it("verifies release links, discovers missing YouTube link, handles unavailable/mismatch, and applies optional metadata safely", async () => {
    mockExternalFetchHandler = async (url) => {
      if (url === "https://accounts.spotify.com/api/token") {
        return new Response(JSON.stringify({ access_token: "sp_tok_rel", expires_in: 3600 }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (url === "https://api.spotify.com/v1/tracks/spTrackVelvet1") {
        return new Response(
          JSON.stringify({
            id: "spTrackVelvet1",
            name: "Velvet Horizon",
            artists: [{ id: "sp_artist_zuri", name: "Zuri Kalani" }],
            external_ids: { isrc: "USKEEDO26001" },
            external_urls: { spotify: "https://open.spotify.com/track/spTrackVelvet1" },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url.startsWith("https://api.music.apple.com/v1/catalog/us/songs/11223344")) {
        return new Response(
          JSON.stringify({
            data: [
              {
                id: "11223344",
                attributes: {
                  name: "Velvet Horizon",
                  artistName: "Zuri Kalani",
                  isrc: "USKEEDO26001",
                  releaseDate: "2026-11-15",
                  url: "https://music.apple.com/us/album/velvet-horizon/99887766?i=11223344",
                },
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url.startsWith("https://www.googleapis.com/youtube/v3/search")) {
        return new Response(
          JSON.stringify({
            items: [
              {
                id: { videoId: "ytVidVelvet9" },
                snippet: {
                  channelId: "UCzuriKalani99",
                  channelTitle: "Zuri Kalani - Topic",
                  title: "Velvet Horizon",
                  publishedAt: "2026-11-15T00:00:00Z",
                },
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response("{}", { status: 404 });
    };

    const verifyRes = await apiFetch(
      `/api/workspaces/${artistAWorkspaceId}/music-intelligence/releases/${releaseAId}/verify-links`,
      { method: "POST", token: artistAToken, body: {} }
    );
    assert.equal(verifyRes.status, 200);
    const report = verifyRes.json.report;
    assert.equal(report.destinations.spotify.intelligenceStatus, "verified");
    assert.equal(report.destinations.appleMusic.intelligenceStatus, "verified");
    assert.equal(report.optionalMetadataSuggestions.isrc, "USKEEDO26001");
    assert.ok(
      report.discoveredCandidates.some(
        (c: any) => c.platform === "youtubeMusic" && c.url.includes("ytVidVelvet9")
      ),
      "Should discover missing YouTube link candidate without OAuth"
    );

    // Ensure release record ISRC was NOT auto-overwritten before explicit user apply
    const beforeApplyRelease = db.getReleases(artistAWorkspaceId).find((r) => r.id === releaseAId);
    assert.equal(beforeApplyRelease?.isrc || "", "");
    const originalReleaseDate = beforeApplyRelease?.releaseDate;

    // Apply discovered YouTube link + optional ISRC (and verify existing releaseDate is never overwritten)
    const ytCand = report.discoveredCandidates.find((c: any) => c.platform === "youtubeMusic");
    const applyRes = await apiFetch(
      `/api/workspaces/${artistAWorkspaceId}/music-intelligence/releases/${releaseAId}/apply`,
      {
        method: "POST",
        token: artistAToken,
        body: {
          links: [
            {
              platform: "youtubeMusic",
              url: ytCand.url,
              externalId: ytCand.externalId,
              titleMatched: ytCand.title,
              source: "provider_verified",
            },
          ],
          metadata: {
            isrc: report.optionalMetadataSuggestions.isrc,
            releaseDate: "2026-11-15",
          },
        },
      }
    );
    assert.equal(applyRes.status, 200);
    assert.equal(applyRes.json.release.isrc, "USKEEDO26001");
    assert.equal(applyRes.json.release.releaseDate, originalReleaseDate, "Existing releaseDate must not be overwritten");
    assert.equal(applyRes.json.release.smartLinks.youtubeMusic, ytCand.url);

    // Verify oEmbed fallback works for YouTube URL verification when YOUTUBE_API_KEY is absent
    delete process.env.YOUTUBE_API_KEY;
    clearMusicIntelligenceCacheForTest();
    mockExternalFetchHandler = async (url) => {
      if (url.startsWith("https://www.youtube.com/oembed")) {
        return new Response(
          JSON.stringify({
            title: "Velvet Horizon",
            author_name: "Zuri Kalani",
            thumbnail_url: "https://i.ytimg.com/vi/ytVidVelvet9/hqdefault.jpg",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url === "https://accounts.spotify.com/api/token") {
        return new Response(JSON.stringify({ access_token: "sp_tok_rel2", expires_in: 3600 }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (url === "https://api.spotify.com/v1/tracks/spTrackVelvet1") {
        return new Response(JSON.stringify({ error: { message: "Not found" } }), { status: 404 });
      }
      if (url.startsWith("https://api.music.apple.com")) {
        return new Response(
          JSON.stringify({
            data: [
              {
                id: "11223344",
                attributes: { name: "Completely Wrong Song", artistName: "Other Artist" },
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response("{}", { status: 404 });
    };

    const fallbackCheck = await apiFetch(
      `/api/workspaces/${artistAWorkspaceId}/music-intelligence/releases/${releaseAId}/verify-links`,
      { method: "POST", token: artistAToken, body: { forceRefresh: true } }
    );
    assert.equal(fallbackCheck.status, 200);
    assert.equal(fallbackCheck.json.report.destinations.youtubeMusic.intelligenceStatus, "verified");
    assert.equal(fallbackCheck.json.report.destinations.spotify.intelligenceStatus, "unavailable");
    assert.equal(fallbackCheck.json.report.destinations.appleMusic.intelligenceStatus, "mismatch");

    // Plain release without DSP links returns clean report without failing
    const plainReport = await apiFetch(
      `/api/workspaces/${artistAWorkspaceId}/music-intelligence/releases/${releasePlainId}`,
      { token: artistAToken }
    );
    assert.equal(plainReport.status, 200);
    assert.equal(plainReport.json.report.releaseId, releasePlainId);
  });

  it("discovers public playlists & verifies track inclusion without artist OAuth", async () => {
    mockExternalFetchHandler = async (url) => {
      if (url === "https://accounts.spotify.com/api/token") {
        return new Response(JSON.stringify({ access_token: "sp_pl_tok", expires_in: 3600 }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (url.startsWith("https://api.spotify.com/v1/playlists/plMidnight99/items")) {
        return new Response(
          JSON.stringify({
            items: [{ track: { id: "spTrackVelvet1" } }],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url === "https://api.spotify.com/v1/playlists/plMidnight99") {
        return new Response(
          JSON.stringify({
            id: "plMidnight99",
            name: "Late Night Alt-R&B",
            owner: { display_name: "Independent Tastemakers" },
            description: "Moody late night R&B.",
            tracks: { total: 42 },
            external_urls: { spotify: "https://open.spotify.com/playlist/plMidnight99" },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url.startsWith("https://api.spotify.com/v1/search")) {
        return new Response(
          JSON.stringify({
            playlists: {
              items: [
                {
                  id: "plDiscover01",
                  name: "Alt-R&B Fresh Finds",
                  owner: { display_name: "Scene Radar" },
                  tracks: { total: 30 },
                  external_urls: { spotify: "https://open.spotify.com/playlist/plDiscover01" },
                },
              ],
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response(JSON.stringify({ items: [], results: {} }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    };

    const res = await apiFetch(
      `/api/workspaces/${artistAWorkspaceId}/music-intelligence/playlists/discover?provider=spotify&q=alt-r%26b&releaseId=${encodeURIComponent(
        releaseAId
      )}&playlistUrl=${encodeURIComponent("https://open.spotify.com/playlist/plMidnight99")}`,
      { token: artistAToken }
    );
    assert.equal(res.status, 200);
    assert.ok(res.json.disclaimer.includes("never guarantee"), "Must include honest non-guarantee disclaimer");
    const checked = res.json.results.find((r: any) => r.externalPlaylistId === "plMidnight99");
    assert.ok(checked);
    assert.equal(checked.provenance, "provider_discovered");
    assert.equal(checked.containsTrack, true);
  });

  it("returns stale cached data gracefully when upstream provider hits 429 rate limits", async () => {
    // 1. Prime cache cleanly
    mockExternalFetchHandler = async (url) => {
      if (url === "https://accounts.spotify.com/api/token") {
        return new Response(JSON.stringify({ access_token: "sp_cache_tok", expires_in: 3600 }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (url === "https://api.spotify.com/v1/tracks/spTrackVelvet1") {
        return new Response(
          JSON.stringify({
            id: "spTrackVelvet1",
            name: "Velvet Horizon",
            artists: [{ id: "sp_artist_zuri", name: "Zuri Kalani" }],
            external_urls: { spotify: "https://open.spotify.com/track/spTrackVelvet1" },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response(JSON.stringify({ items: [], data: [] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    };

    const first = await apiFetch(
      `/api/workspaces/${artistAWorkspaceId}/music-intelligence/releases/${releaseAId}/verify-links`,
      { method: "POST", token: artistAToken, body: {} }
    );
    assert.equal(first.status, 200);

    // 2. Force refresh while upstream returns 429 -> stale cache fallback triggers cleanly
    mockExternalFetchHandler = async (url) => {
      if (url === "https://accounts.spotify.com/api/token") {
        return new Response(JSON.stringify({ access_token: "sp_cache_tok", expires_in: 3600 }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (url.startsWith("https://api.spotify.com/v1/tracks/")) {
        return new Response(JSON.stringify({ error: { message: "Too Many Requests" } }), {
          status: 429,
          headers: { "Retry-After": "30", "Content-Type": "application/json" },
        });
      }
      return new Response(JSON.stringify({ items: [], data: [] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    };

    const staleRes = await apiFetch(
      `/api/workspaces/${artistAWorkspaceId}/music-intelligence/releases/${releaseAId}/verify-links`,
      { method: "POST", token: artistAToken, body: { forceRefresh: true } }
    );
    assert.equal(staleRes.status, 200);
    assert.equal(staleRes.json.report.staleFallbackUsed, true);
    assert.equal(staleRes.json.report.destinations.spotify.intelligenceStatus, "verified");
  });

  it("enforces workspace viewer RBAC, cross-tenant boundaries, and Admin support read-only controls", async () => {
    // Workspace viewer cannot run mutations or upstream triggers
    const viewerMatch = await apiFetch(
      `/api/workspaces/${artistAWorkspaceId}/music-intelligence/artist-match`,
      { method: "POST", token: viewerAToken, body: {} }
    );
    assert.equal(viewerMatch.status, 403);

    const viewerVerify = await apiFetch(
      `/api/workspaces/${artistAWorkspaceId}/music-intelligence/releases/${releaseAId}/verify-links`,
      { method: "POST", token: viewerAToken, body: {} }
    );
    assert.equal(viewerVerify.status, 403);

    // Cross-workspace isolation: Artist B cannot access Artist A summary
    const crossWs = await apiFetch(
      `/api/workspaces/${artistAWorkspaceId}/music-intelligence/summary`,
      { token: artistBToken }
    );
    assert.equal(crossWs.status, 403);

    // Support admin can GET overview, but receives 403 on config update & identity review
    const supportOverview = await apiFetch("/api/admin/music-intelligence/overview", {
      token: supportToken,
    });
    assert.equal(supportOverview.status, 200);
    assert.ok(Array.isArray(supportOverview.json.conflictQueue));

    const supportConfig = await apiFetch("/api/admin/music-intelligence/config", {
      method: "PUT",
      token: supportToken,
      body: { cacheTtlMinutes: 30 },
    });
    assert.equal(supportConfig.status, 403);

    // Super admin updates config and manually verifies/overrides an identity
    const adminConfig = await apiFetch("/api/admin/music-intelligence/config", {
      method: "PUT",
      token: superAdminToken,
      body: {
        cacheTtlMinutes: 45,
        capabilities: {
          artistMatching: true,
          releaseVerification: true,
          playlistDiscovery: true,
          epkPromotionContext: true,
        },
      },
    });
    assert.equal(adminConfig.status, 200);
    assert.equal(adminConfig.json.config.cacheTtlMinutes, 45);

    const ytIdentity = db.getMusicIntelligenceIdentity(artistAWorkspaceId, "youtube_music");
    assert.ok(ytIdentity);
    mockExternalFetchHandler = async () => new Response("{}", { status: 404 });
    const adminOverride = await apiFetch(
      `/api/admin/music-intelligence/identities/${ytIdentity!.id}/review`,
      {
        method: "POST",
        token: superAdminToken,
        body: {
          action: "override_url",
          overrideUrl: "https://music.youtube.com/channel/UCZuriOfficial99",
        },
      }
    );
    assert.equal(adminOverride.status, 200);
    assert.equal(adminOverride.json.identity.status, "admin_verified");
    assert.equal(
      adminOverride.json.identity.externalUrl,
      "https://music.youtube.com/channel/UCZuriOfficial99"
    );
  });

  it("grounds EPK drafts with confirmed streaming URLs while keeping Spotify catalog payloads out of AI training/prompts", async () => {
    const promoContext = musicIntelligenceService.getGroundedPromotionContext(
      artistAWorkspaceId,
      releaseAId
    );
    assert.equal(promoContext.enabled, true);
    assert.ok(promoContext.spotifyComplianceNote.includes("excluded from generative AI"));
    assert.ok(promoContext.confirmedArtistProfiles.some((p) => p.provider === "spotify"));
    assert.ok(promoContext.verifiedDestinationUrls.some((d) => d.url.includes("spTrackVelvet1")));

    const epk = await buildAiAssistedEpkDraft({
      workspaceId: artistAWorkspaceId,
      targetReleaseId: releaseAId,
      useAi: false,
    });
    assert.ok(
      epk.epkDraft.socialLinks.some((s) => s.url.includes("open.spotify.com/artist/sp_artist_zuri")),
      "EPK social links should include confirmed Spotify artist profile URL"
    );
    assert.ok(
      epk.evidenceLedger.some((e) => e.verifiedRecordRef.startsWith("music_identity:")),
      "EPK evidence ledger should cite verified music identity"
    );
  });
});
