import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type http from "node:http";
import type { AddressInfo } from "node:net";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-wave2-"));
const tempDbPath = path.join(tempDir, "wave2_db.json");
const tempAudioDir = path.join(tempDir, "private_audio");
fs.mkdirSync(tempAudioDir, { recursive: true });

process.env.NODE_ENV = "test";
process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;
process.env.KEEDOHUB_PRIVATE_AUDIO_DIR = tempAudioDir;
process.env.KEEDOHUB_AUDIO_SIGNING_SECRET = "wave2_test_secret_0123456789abcdef";
process.env.ADMIN_BOOTSTRAP_EMAIL = "superadmin.w2@keedohub.test";
process.env.ADMIN_BOOTSTRAP_PASSWORD = "Wave2SuperPassword!99";
process.env.AUTH_RATE_LIMIT_PER_MIN = "1000";

const { JsonStore, setActiveStore } = await import("../server/db/persistence");
const { db } = await import("../server/db");
const { createApiApp } = await import("../server/app");
const { resetRateLimitBuckets } = await import("../server/security/guards");

let server: http.Server;
let baseUrl = "";

async function apiFetch(
  route: string,
  options: { method?: string; token?: string; body?: any } = {}
): Promise<{ status: number; json: any; text: string }> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (options.token) headers["Authorization"] = `Bearer ${options.token}`;
  const res = await fetch(`${baseUrl}${route}`, {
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
  return { status: res.status, json, text };
}

describe("Wave 2 — Audience Hub, Fan CRM, Discovery Network & Verified Curators", () => {
  let superToken = "";
  let artistAToken = "";
  let artistAWorkspaceId = "";
  let artistBToken = "";
  let artistBWorkspaceId = "";
  let releaseAPublicId = "";
  let curatorProfileId = "";
  let curatorPlaylistId = "";
  let submissionId = "";
  let unsubscribeToken = "";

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

    const superLogin = await apiFetch("/api/auth/login", {
      method: "POST",
      body: {
        email: process.env.ADMIN_BOOTSTRAP_EMAIL,
        password: process.env.ADMIN_BOOTSTRAP_PASSWORD,
      },
    });
    assert.equal(superLogin.status, 200);
    superToken = superLogin.json.token;

    const aSignup = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "artistA.w2@keedohub.test",
        password: "Wave2Password!A",
        fullName: "Nadia Wave",
        workspaceName: "Nadia Wave Music",
        identityType: "artist",
      },
    });
    assert.equal(aSignup.status, 201);
    artistAToken = aSignup.json.token;
    artistAWorkspaceId = aSignup.json.workspaces[0].id;

    const bSignup = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "artistB.w2@keedohub.test",
        password: "Wave2Password!B",
        fullName: "Tunde Curate",
        workspaceName: "Tunde Sound",
        identityType: "artist",
      },
    });
    assert.equal(bSignup.status, 201);
    artistBToken = bSignup.json.token;
    artistBWorkspaceId = bSignup.json.workspaces[0].id;

    // Publish Artist A DNA with shows, announcements, featured links, and support CTA
    const dnaRes = await apiFetch(`/api/workspaces/${artistAWorkspaceId}/artist-dna`, {
      method: "PUT",
      token: artistAToken,
      body: {
        artistName: "Nadia Wave",
        stageName: "Nadia Wave",
        genre: "Alté",
        bio: "Independent Lagos vocalist and producer.",
        publicEnabled: true,
        publicSlug: "nadia-wave-w2",
        upcomingShows: [
          {
            id: "shw_1",
            title: "Lagos Rooftop Live",
            venue: "Freedom Park",
            city: "Lagos",
            date: "2026-12-30",
            ticketUrl: "https://tickets.example.com/nadia",
          },
        ],
        announcements: [
          {
            id: "ann_1",
            title: "Listening Room RSVP",
            body: "Join the intimate acoustic listening session.",
            createdAt: new Date().toISOString(),
          },
        ],
        featuredLinks: [{ id: "lnk_1", label: "Live Session", url: "https://youtu.be/example" }],
        supportCta: { label: "Buy Merch", url: "https://shop.example.com/nadia" },
      },
    });
    assert.equal(dnaRes.status, 200);

    // Create 1 public release and 1 private draft release for Artist A
    const pubRel = await apiFetch(`/api/workspaces/${artistAWorkspaceId}/releases`, {
      method: "POST",
      token: artistAToken,
      body: {
        title: "Palm Wine Echoes",
        artistName: "Nadia Wave",
        releaseType: "EP",
        genre: "Alté",
        status: "scheduled",
        coverUrl: "https://cdn.example.test/wave2-palm-cover.png",
        audioUrl: "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA",
      },
    });
    assert.equal(pubRel.status, 201);
    releaseAPublicId = pubRel.json.release.id;
    await apiFetch(`/api/workspaces/${artistAWorkspaceId}/releases/${releaseAPublicId}/blueprint`, {
      method: "PUT",
      token: artistAToken,
      body: { publicEnabled: true, publicSlug: "palm-wine-echoes-w2" },
    });

    const privRel = await apiFetch(`/api/workspaces/${artistAWorkspaceId}/releases`, {
      method: "POST",
      token: artistAToken,
      body: {
        title: "Secret Vault Demo",
        artistName: "Nadia Wave",
        releaseType: "Single",
        status: "draft",
        coverUrl: "https://cdn.example.test/wave2-secret-cover.png",
        audioUrl: "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA",
      },
    });
    assert.equal(privRel.status, 201);
  });

  after(async () => {
    await new Promise<void>((resolve) => server?.close(() => resolve()));
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it("exposes extended Public Artist Hub and persists Follow toggle counts", async () => {
    const pubRes = await apiFetch("/api/public/artists/nadia-wave-w2");
    assert.equal(pubRes.status, 200);
    assert.equal(pubRes.json.artist.upcomingShows.length, 1);
    assert.equal(pubRes.json.artist.announcements.length, 1);
    assert.equal(pubRes.json.artist.featuredLinks.length, 1);
    assert.equal(pubRes.json.artist.supportCta.label, "Buy Merch");

    const followRes = await apiFetch("/api/public/artists/nadia-wave-w2/follow", {
      method: "POST",
      body: { visitorKey: "visitor_abc_123" },
    });
    assert.equal(followRes.status, 200);
    assert.equal(followRes.json.following, true);
    assert.equal(followRes.json.followerCount, 1);

    const unfollowRes = await apiFetch("/api/public/artists/nadia-wave-w2/follow", {
      method: "POST",
      body: { visitorKey: "visitor_abc_123" },
    });
    assert.equal(unfollowRes.status, 200);
    assert.equal(unfollowRes.json.following, false);
    assert.equal(unfollowRes.json.followerCount, 0);
  });

  it("enforces explicit fan opt-in consent, enforces Fan CRM tenant isolation, queues alerts, and honors unsubscribe tokens", async () => {
    const badConsent = await apiFetch("/api/public/artists/nadia-wave-w2/fans", {
      method: "POST",
      body: { email: "fan1@example.com", consentMarketing: false },
    });
    assert.equal(badConsent.status, 400);

    const optIn = await apiFetch("/api/public/artists/nadia-wave-w2/fans", {
      method: "POST",
      body: {
        email: "fan1@example.com",
        name: "Chidi",
        city: "Lagos",
        consentMarketing: true,
        utmSource: "instagram",
      },
    });
    assert.equal(optIn.status, 201);

    // Tenant isolation: Artist B cannot read Artist A's fans
    const crossTenant = await apiFetch(`/api/workspaces/${artistAWorkspaceId}/fans`, {
      token: artistBToken,
    });
    assert.equal(crossTenant.status, 403);

    const listA = await apiFetch(`/api/workspaces/${artistAWorkspaceId}/fans`, {
      token: artistAToken,
    });
    assert.equal(listA.status, 200);
    assert.equal(listA.json.totalActive, 1);
    unsubscribeToken = listA.json.fans[0].unsubscribeToken;
    assert.ok(unsubscribeToken);

    const alertRes = await apiFetch(`/api/workspaces/${artistAWorkspaceId}/fans/release-alert`, {
      method: "POST",
      token: artistAToken,
      body: {
        subject: "Palm Wine Echoes out Friday",
        message: "Listen now via KeedoHub",
      },
    });
    assert.equal(alertRes.status, 201);
    assert.equal(alertRes.json.queuedCount, 1);

    // Public unsubscribe token removes fan from active list
    const unsubRes = await apiFetch("/api/public/fans/unsubscribe", {
      method: "POST",
      body: { token: unsubscribeToken },
    });
    assert.equal(unsubRes.status, 200);

    const listAfterUnsub = await apiFetch(`/api/workspaces/${artistAWorkspaceId}/fans`, {
      token: artistAToken,
    });
    assert.equal(listAfterUnsub.json.totalActive, 0);
    assert.equal(listAfterUnsub.json.totalUnsubscribed, 1);
  });

  it("keeps drafts/private entities out of Discovery and runs Curator Verification + Playlist Submission + Auto-Append on Accept", async () => {
    // Artist B registers as curator and creates a public playlist
    const curSave = await apiFetch("/api/curators/profile", {
      method: "POST",
      token: artistBToken,
      body: {
        displayName: "Tunde Alté Selector",
        bio: "Curating late-night Afro-Alté sounds.",
        genres: ["Alté", "Afrobeats"],
        acceptingSubmissions: true,
      },
    });
    assert.equal(curSave.status, 201);
    curatorProfileId = curSave.json.profile.id;
    assert.equal(curSave.json.profile.verificationStatus, "pending");

    const plCreate = await apiFetch(`/api/workspaces/${artistBWorkspaceId}/playlists`, {
      method: "POST",
      token: artistBToken,
      body: {
        title: "After Hours Lagos",
        description: "Editorial selection",
        genres: ["Alté"],
        visibility: "public",
        acceptingSubmissions: true,
      },
    });
    assert.equal(plCreate.status, 201);
    curatorPlaylistId = plCreate.json.playlist.id;

    // Artist A pitches a track to Artist B's playlist
    const subRes = await apiFetch(`/api/workspaces/${artistAWorkspaceId}/playlist-submissions`, {
      method: "POST",
      token: artistAToken,
      body: {
        playlistId: curatorPlaylistId,
        trackTitle: "Palm Wine Echoes",
        releaseId: releaseAPublicId,
        listenUrl: "https://open.spotify.com/track/demo123",
        pitchNote: "Warm live bass & nocturnal vocals",
      },
    });
    assert.equal(subRes.status, 201);
    submissionId = subRes.json.submission.id;

    // Unverified curator CANNOT accept/decline yet
    const blockedDecision = await apiFetch(`/api/curator/submissions/${submissionId}/decision`, {
      method: "PUT",
      token: artistBToken,
      body: { status: "accepted" },
    });
    assert.equal(blockedDecision.status, 403);
    assert.equal(blockedDecision.json.code, "CURATOR_VERIFICATION_REQUIRED");

    // Admin verifies curator and tests Sponsored separation on a second playlist
    const verifyRes = await apiFetch(`/api/admin/growth/curators/${curatorProfileId}/verify`, {
      method: "POST",
      token: superToken,
      body: { verified: true, featured: true },
    });
    assert.equal(verifyRes.status, 200);
    assert.equal(verifyRes.json.curator.verificationStatus, "verified");

    // Verified curator accepts submission -> auto-appends track to playlist
    const acceptRes = await apiFetch(`/api/curator/submissions/${submissionId}/decision`, {
      method: "PUT",
      token: artistBToken,
      body: { status: "accepted", feedbackNote: "Great groove" },
    });
    assert.equal(acceptRes.status, 200);
    assert.equal(acceptRes.json.submission.status, "accepted");
    assert.equal(acceptRes.json.playlist.tracks.length, 1);
    assert.equal(acceptRes.json.playlist.tracks[0].title, "Palm Wine Echoes");

    // Public Discovery includes public artist, public release, editorial playlists, and EXCLUDES private draft release
    const discRes = await apiFetch("/api/public/discovery");
    assert.equal(discRes.status, 200);
    assert.ok(discRes.json.artists.some((a: any) => a.slug === "nadia-wave-w2"));
    assert.ok(discRes.json.releases.some((r: any) => r.slug === "palm-wine-echoes-w2"));
    assert.ok(!discRes.json.releases.some((r: any) => r.title === "Secret Vault Demo"));
    assert.ok(discRes.json.editorialPlaylists.some((p: any) => p.id === curatorPlaylistId));
    assert.equal(
      discRes.json.sponsoredPlaylists.some((p: any) => p.id === curatorPlaylistId),
      false
    );
  });
});
