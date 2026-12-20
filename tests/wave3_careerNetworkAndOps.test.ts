import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type http from "node:http";
import type { AddressInfo } from "node:net";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-wave3-"));
const tempDbPath = path.join(tempDir, "wave3_db.json");
const tempAudioDir = path.join(tempDir, "private_audio");
fs.mkdirSync(tempAudioDir, { recursive: true });

process.env.NODE_ENV = "test";
process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;
process.env.KEEDOHUB_PRIVATE_AUDIO_DIR = tempAudioDir;
process.env.KEEDOHUB_AUDIO_SIGNING_SECRET = "wave3_test_secret_0123456789abcdef";
process.env.ADMIN_BOOTSTRAP_EMAIL = "superadmin.w3@keedohub.test";
process.env.ADMIN_BOOTSTRAP_PASSWORD = "Wave3SuperPassword!99";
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

describe("Wave 3 — Verified Opportunities, UTM Attribution, Collab Opt-In, Free vs Pro & Admin Ops", () => {
  let superToken = "";
  let freeArtistToken = "";
  let freeWorkspaceId = "";
  let proArtistToken = "";
  let proWorkspaceId = "";
  let proReleaseId = "";
  let oppId = "";
  let publicPlaylistId = "";
  let reportId = "";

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

    const freeSignup = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "free.artist.w3@keedohub.test",
        password: "Wave3FreePassword!9",
        fullName: "Starter Artist",
        workspaceName: "Starter Studio",
        identityType: "artist",
      },
    });
    assert.equal(freeSignup.status, 201);
    freeArtistToken = freeSignup.json.token;
    freeWorkspaceId = freeSignup.json.workspaces[0].id;

    const proSignup = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "pro.artist.w3@keedohub.test",
        password: "Wave3ProPassword!9",
        fullName: "Pro Collaborator",
        workspaceName: "Pro Studio",
        identityType: "artist",
      },
    });
    assert.equal(proSignup.status, 201);
    proArtistToken = proSignup.json.token;
    proWorkspaceId = proSignup.json.workspaces[0].id;

    // Upgrade Pro workspace via Admin membership endpoint
    const upgradeRes = await apiFetch(`/api/admin/workspaces/${proWorkspaceId}/membership`, {
      method: "POST",
      token: superToken,
      body: { tier: "pro", reason: "Wave 3 verification test" },
    });
    assert.equal(upgradeRes.status, 200);

    // Setup DNA on Starter (private collab) & Pro (public + collab opt-in)
    await apiFetch(`/api/workspaces/${freeWorkspaceId}/artist-dna`, {
      method: "PUT",
      token: freeArtistToken,
      body: {
        artistName: "Starter Artist",
        genre: "Afrobeats",
        bio: "Independent Afrobeats songwriter and recording artist based in Accra.",
        location: "Accra",
        publicEnabled: true,
        publicSlug: "starter-artist-w3",
        openToCollaborations: false,
      },
    });

    await apiFetch(`/api/workspaces/${proWorkspaceId}/artist-dna`, {
      method: "PUT",
      token: proArtistToken,
      body: {
        artistName: "Pro Collaborator",
        genre: "Afrobeats",
        bio: "Pro producer open for vocal collaborations.",
        location: "Lagos",
        publicEnabled: true,
        publicSlug: "pro-collab-w3",
        openToCollaborations: true,
        collaborationRoles: ["Producer", "Mixing Engineer"],
        collaborationNote: "Seeking Alté and Afrobeats vocalists.",
      },
    });

    const proRel = await apiFetch(`/api/workspaces/${proWorkspaceId}/releases`, {
      method: "POST",
      token: proArtistToken,
      body: {
        title: "Golden Echo",
        artistName: "Pro Collaborator",
        releaseType: "Single",
        genre: "Afrobeats",
        status: "released",
        coverUrl: "https://cdn.example.test/wave3-golden-cover.png",
        audioUrl: "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA",
      },
    });
    assert.equal(proRel.status, 201);
    proReleaseId = proRel.json.release.id;
    await apiFetch(`/api/workspaces/${proWorkspaceId}/releases/${proReleaseId}/blueprint`, {
      method: "PUT",
      token: proArtistToken,
      body: { publicEnabled: true, publicSlug: "golden-echo-w3" },
    });
  });

  after(async () => {
    await new Promise<void>((resolve) => server?.close(() => resolve()));
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it("creates Admin-verified opportunities, ranks artist match scores, tracks Save/Applied, and enforces fraud report moderation", async () => {
    const createOpp = await apiFetch("/api/admin/growth/opportunities", {
      method: "POST",
      token: superToken,
      body: {
        title: "West Africa Independent Artist Grant 2026",
        organizer: "Lagos Arts Fund",
        opportunityType: "grant",
        summary: "Micro-grants for studio production and release rollout.",
        genres: ["Afrobeats", "Alté"],
        location: "Accra & Global",
        verified: true,
      },
    });
    assert.equal(createOpp.status, 201);
    oppId = createOpp.json.opportunity.id;

    const listRes = await apiFetch(`/api/workspaces/${freeWorkspaceId}/opportunities`, {
      token: freeArtistToken,
    });
    assert.equal(listRes.status, 200);
    const matched = listRes.json.opportunities.find((o: any) => o.id === oppId);
    assert.ok(matched);
    assert.ok(matched.matchScore >= 75);

    const saveApp = await apiFetch(
      `/api/workspaces/${freeWorkspaceId}/opportunities/${oppId}/application`,
      {
        method: "POST",
        token: freeArtistToken,
        body: { status: "applied", note: "Submitted EPK" },
      }
    );
    assert.equal(saveApp.status, 200);
    assert.equal(saveApp.json.application.status, "applied");

    // Report and resolve via admin moderation with hideTarget: true
    const repRes = await apiFetch(`/api/workspaces/${freeWorkspaceId}/moderation/report`, {
      method: "POST",
      token: freeArtistToken,
      body: {
        targetType: "opportunity",
        targetId: oppId,
        targetTitle: "West Africa Independent Artist Grant 2026",
        reason: "Testing moderation hide workflow",
      },
    });
    assert.equal(repRes.status, 201);
    reportId = repRes.json.report.id;

    const resolveRes = await apiFetch(`/api/admin/growth/reports/${reportId}/resolve`, {
      method: "POST",
      token: superToken,
      body: { status: "action_taken", hideTarget: true, resolutionNote: "Archived in test" },
    });
    assert.equal(resolveRes.status, 200);
    assert.equal(resolveRes.json.report.status, "action_taken");

    // Hidden/flagged opportunity disappears from artist feed
    const afterList = await apiFetch(`/api/workspaces/${freeWorkspaceId}/opportunities`, {
      token: freeArtistToken,
    });
    assert.equal(afterList.json.opportunities.some((o: any) => o.id === oppId), false);
  });

  it("records measured UTM clicks, isolates measured vs artist-entered attribution, and enforces Pro feature gates", async () => {
    const trackView = await apiFetch("/api/public/growth/track", {
      method: "POST",
      body: {
        targetType: "release",
        targetSlug: "golden-echo-w3",
        eventType: "page_view",
        utmSource: "tiktok",
        utmCampaign: "launch_week",
      },
    });
    assert.equal(trackView.status, 201);

    const trackClick = await apiFetch("/api/public/growth/track", {
      method: "POST",
      body: {
        targetType: "release",
        targetSlug: "golden-echo-w3",
        eventType: "smart_link_click",
        platform: "spotify",
        utmSource: "tiktok",
        utmCampaign: "launch_week",
      },
    });
    assert.equal(trackClick.status, 201);

    // Starter workspace: Fan CSV export & attribution CSV import blocked with 403 PRO_UPGRADE_REQUIRED
    const freeCsvExport = await apiFetch(`/api/workspaces/${freeWorkspaceId}/fans/export`, {
      token: freeArtistToken,
    });
    assert.equal(freeCsvExport.status, 403);
    assert.equal(freeCsvExport.json.code, "PRO_UPGRADE_REQUIRED");

    const freeAttrImport = await apiFetch(
      `/api/workspaces/${freeWorkspaceId}/growth/attribution/import-csv`,
      {
        method: "POST",
        token: freeArtistToken,
        body: { releaseId: proReleaseId, streamsEntered: 500 },
      }
    );
    assert.equal(freeAttrImport.status, 403);
    assert.equal(freeAttrImport.json.code, "PRO_UPGRADE_REQUIRED");

    // Pro workspace: imports manual DSP metrics and reads unlocked UTM breakdown
    const proAttrImport = await apiFetch(
      `/api/workspaces/${proWorkspaceId}/growth/attribution/import-csv`,
      {
        method: "POST",
        token: proArtistToken,
        body: { releaseId: proReleaseId, streamsEntered: 9200, preSavesEntered: 410 },
      }
    );
    assert.equal(proAttrImport.status, 200);

    const proAttr = await apiFetch(`/api/workspaces/${proWorkspaceId}/growth/attribution`, {
      token: proArtistToken,
    });
    assert.equal(proAttr.status, 200);
    assert.equal(proAttr.json.measuredEvents.provenance, "measured");
    assert.equal(proAttr.json.measuredEvents.advancedBreakdownLocked, false);
    assert.equal(proAttr.json.measuredEvents.byEventType.smart_link_click, 1);
    assert.equal(proAttr.json.measuredEvents.topSources[0].source, "tiktok");
    assert.equal(proAttr.json.artistEnteredSummary.provenance, "artist_entered");
    assert.equal(proAttr.json.artistEnteredSummary.releases.streamsEntered, 9200);

    // Starter monthly playlist submission limit (3 free, 4th blocked with 403 PRO_UPGRADE_REQUIRED)
    const plRes = await apiFetch(`/api/workspaces/${proWorkspaceId}/playlists`, {
      method: "POST",
      token: proArtistToken,
      body: { title: "Pro Discovery List", visibility: "public", acceptingSubmissions: true },
    });
    assert.equal(plRes.status, 201);
    publicPlaylistId = plRes.json.playlist.id;

    for (let i = 1; i <= 3; i++) {
      const s = await apiFetch(`/api/workspaces/${freeWorkspaceId}/playlist-submissions`, {
        method: "POST",
        token: freeArtistToken,
        body: { playlistId: publicPlaylistId, trackTitle: `Starter Track ${i}` },
      });
      assert.equal(s.status, 201);
    }
    const fourthSub = await apiFetch(`/api/workspaces/${freeWorkspaceId}/playlist-submissions`, {
      method: "POST",
      token: freeArtistToken,
      body: { playlistId: publicPlaylistId, trackTitle: "Starter Track 4" },
    });
    assert.equal(fourthSub.status, 403);
    assert.equal(fourthSub.json.code, "PRO_UPGRADE_REQUIRED");
  });

  it("discovers only opt-in collaborators and updates honest integration statuses & admin growth config", async () => {
    const collabRes = await apiFetch(
      `/api/workspaces/${freeWorkspaceId}/collaborations/discover?role=Producer`,
      { token: freeArtistToken }
    );
    assert.equal(collabRes.status, 200);
    assert.equal(collabRes.json.collaborators.length, 1);
    assert.equal(collabRes.json.collaborators[0].slug, "pro-collab-w3");

    // Non-opted-in Starter artist does NOT appear when Pro searches
    const collabNone = await apiFetch(`/api/workspaces/${proWorkspaceId}/collaborations/discover`, {
      token: proArtistToken,
    });
    assert.equal(collabNone.status, 200);
    assert.equal(collabNone.json.collaborators.some((c: any) => c.slug === "starter-artist-w3"), false);

    // Honest integrations status
    const intRes = await apiFetch(`/api/workspaces/${freeWorkspaceId}/growth/integrations`, {
      token: freeArtistToken,
    });
    assert.equal(intRes.status, 200);
    const spotifyInt = intRes.json.integrations.find((i: any) => i.id === "spotify_for_artists");
    assert.equal(spotifyInt.status, "Not connected");

    // Admin growth config + audit log check
    const cfgRes = await apiFetch("/api/admin/growth/config", {
      method: "PUT",
      token: superToken,
      body: { freeMaxFans: 300, freeMonthlySubmissions: 4 },
    });
    assert.equal(cfgRes.status, 200);
    assert.equal(cfgRes.json.config.freeMaxFans, 300);

    const logs = db.getAdminAuditLogs(10);
    assert.ok(logs.some((l) => l.action === "UPDATE_GROWTH_CONFIG"));
  });
});
