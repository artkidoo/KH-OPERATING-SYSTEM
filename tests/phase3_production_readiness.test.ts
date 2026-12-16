import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import type http from "node:http";
import type { AddressInfo } from "node:net";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-phase3-ready-"));
const tempDbPath = path.join(tempDir, "phase3_ready_db.json");
const tempAudioDir = path.join(tempDir, "private_audio");
const tempArtworkDir = path.join(tempDir, "artwork_studio");
fs.mkdirSync(tempAudioDir, { recursive: true });
fs.mkdirSync(tempArtworkDir, { recursive: true });

process.env.NODE_ENV = "test";
process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;
process.env.KEEDOHUB_PRIVATE_AUDIO_DIR = tempAudioDir;
process.env.KEEDOHUB_ARTWORK_STUDIO_DIR = tempArtworkDir;
process.env.KEEDOHUB_AUDIO_SIGNING_SECRET = "phase3_readiness_secret_0123456789ab";
process.env.ADMIN_BOOTSTRAP_EMAIL = "superadmin.p3@keedohub.test";
process.env.ADMIN_BOOTSTRAP_PASSWORD = "Phase3SuperPassword!99";
process.env.PAYSTACK_SECRET_KEY = "sk_test_phase3_hmac_secret_value";
process.env.AUTH_RATE_LIMIT_PER_MIN = "1000";

const { JsonStore, setActiveStore, createEmptyDatabase } = await import("../server/db/persistence");
const { db } = await import("../server/db");
const { runDomainMigrations } = await import("../server/db/migrations");
const { createApiApp } = await import("../server/app");
const { resetRateLimitBuckets } = await import("../server/security/guards");

let server: http.Server;
let baseUrl = "";

async function apiFetch(
  route: string,
  options: { method?: string; token?: string; body?: any; headers?: Record<string, string> } = {}
): Promise<{ status: number; json: any; text: string }> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers || {}),
  };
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

describe("Phase 3 — Production Readiness, Security PoCs & End-to-End Artist Journey", () => {
  let superToken = "";
  let supportToken = "";
  let artistToken = "";
  let artistUserId = "";
  let artistWorkspaceId = "";
  let outsiderToken = "";
  let outsiderWorkspaceId = "";

  before(async () => {
    resetRateLimitBuckets();
    const store = new JsonStore(tempDbPath);
    await setActiveStore(store);
    await db.initialize();

    const app = createApiApp();
    server = app.listen(0);
    await new Promise<void>((resolve) => server.once("listening", resolve));
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;

    const adminLogin = await apiFetch("/api/auth/login", {
      method: "POST",
      body: {
        email: "superadmin.p3@keedohub.test",
        password: "Phase3SuperPassword!99",
      },
    });
    assert.equal(adminLogin.status, 200);
    superToken = adminLogin.json.token;

    const supportEmail = "support.p3@keedohub.test";
    const supportSignup = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: supportEmail,
        password: "SupportPass!234",
        fullName: "Support Reviewer",
        identityType: "artist",
      },
    });
    assert.equal(supportSignup.status, 201);
    db.updateUserSystemRole(supportSignup.json.user.id, "support");
    const supportLogin = await apiFetch("/api/auth/login", {
      method: "POST",
      body: { email: supportEmail, password: "SupportPass!234" },
    });
    assert.equal(supportLogin.status, 200);
    supportToken = supportLogin.json.token;

    const artistSignup = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "artist.p3@keedohub.test",
        password: "ArtistPass!234",
        fullName: "Zuri Kora",
        workspaceName: "Zuri Kora Music",
        identityType: "artist",
      },
    });
    assert.equal(artistSignup.status, 201);
    artistToken = artistSignup.json.token;
    artistUserId = artistSignup.json.user.id;
    artistWorkspaceId = artistSignup.json.workspaces[0].id;

    const outsiderSignup = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "outsider.p3@keedohub.test",
        password: "OutsiderPass!234",
        fullName: "Outsider Artist",
        workspaceName: "Outsider Studio",
        identityType: "artist",
      },
    });
    assert.equal(outsiderSignup.status, 201);
    outsiderToken = outsiderSignup.json.token;
    outsiderWorkspaceId = outsiderSignup.json.workspaces[0].id;
  });

  after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it("PoC 1: prevents editorial playlistKind spoofing by standard workspace owners and unverified curators", async () => {
    // Non-curator artist attempts to spoof keedohub_editorial & curator_editorial
    const spoofRes = await apiFetch(`/api/workspaces/${artistWorkspaceId}/playlists`, {
      method: "POST",
      token: artistToken,
      body: {
        title: "Spoofed Editorial List",
        playlistKind: "keedohub_editorial",
        visibility: "public",
      },
    });
    assert.equal(spoofRes.status, 201);
    assert.equal(spoofRes.json.playlist.playlistKind, "artist_curated");

    const spoofCuratorRes = await apiFetch(`/api/workspaces/${artistWorkspaceId}/playlists`, {
      method: "POST",
      token: artistToken,
      body: {
        title: "Spoofed Curator Editorial",
        playlistKind: "curator_editorial",
        visibility: "public",
      },
    });
    assert.equal(spoofCuratorRes.status, 201);
    assert.equal(spoofCuratorRes.json.playlist.playlistKind, "artist_curated");

    // Unverified curator creates a playlist -> must not appear in editorialPlaylists publicly until verified
    const curSave = await apiFetch("/api/curators/profile", {
      method: "POST",
      token: outsiderToken,
      body: {
        displayName: "Unverified Selector",
        bio: "Pending curator",
        genres: ["Afro-Soul"],
        acceptingSubmissions: true,
      },
    });
    assert.equal(curSave.status, 201);

    const pendingPl = await apiFetch(`/api/workspaces/${outsiderWorkspaceId}/playlists`, {
      method: "POST",
      token: outsiderToken,
      body: {
        title: "Pending Curator Shelf",
        visibility: "public",
      },
    });
    assert.equal(pendingPl.status, 201);

    const discBefore = await apiFetch("/api/public/discovery");
    assert.equal(discBefore.status, 200);
    assert.equal(
      discBefore.json.editorialPlaylists.some(
        (p: any) =>
          p.id === spoofRes.json.playlist.id ||
          p.id === spoofCuratorRes.json.playlist.id ||
          p.id === pendingPl.json.playlist.id
      ),
      false
    );
  });

  it("PoC 2: rejects unsafe portfolio imageUrl values and prevents mass-assignment on PUT /admin/cms/portfolio/:id", async () => {
    const badCreate = await apiFetch("/api/admin/cms/portfolio", {
      method: "POST",
      token: superToken,
      body: {
        title: "Bad URL Study",
        imageUrl: "javascript:alert(1)",
      },
    });
    assert.equal(badCreate.status, 400);

    const svgCreate = await apiFetch("/api/admin/cms/portfolio", {
      method: "POST",
      token: superToken,
      body: {
        title: "SVG Study",
        imageUrl: "data:image/svg+xml;base64,PHN2Zy8+",
      },
    });
    assert.equal(svgCreate.status, 400);

    const goodCreate = await apiFetch("/api/admin/cms/portfolio", {
      method: "POST",
      token: superToken,
      body: {
        title: "Valid Studio Study",
        track: "artist",
        imageUrl: "https://cdn.example.com/cover.jpg",
        visibility: "public",
        clientApproval: true,
        status: "draft",
      },
    });
    assert.equal(goodCreate.status, 201);
    const studyId = goodCreate.json.item.id;
    const origCreatedAt = goodCreate.json.item.createdAt;
    const origCreatedBy = goodCreate.json.item.createdBy;

    // Support user cannot mutate portfolio
    const supportUpdate = await apiFetch(`/api/admin/cms/portfolio/${studyId}`, {
      method: "PUT",
      token: supportToken,
      body: { title: "Support Tamper" },
    });
    assert.equal(supportUpdate.status, 403);

    // Unsafe imageUrl blocked on PUT
    const badUpdate = await apiFetch(`/api/admin/cms/portfolio/${studyId}`, {
      method: "PUT",
      token: superToken,
      body: { imageUrl: "/uploads/../../etc/passwd" },
    });
    assert.equal(badUpdate.status, 400);

    // Mass-assignment attempt cannot overwrite id/createdAt/createdBy
    const tamperPut = await apiFetch(`/api/admin/cms/portfolio/${studyId}`, {
      method: "PUT",
      token: superToken,
      body: {
        id: "pcs_hijacked",
        createdAt: "1999-01-01T00:00:00.000Z",
        createdBy: "attacker@evil.test",
        status: "published",
      },
    });
    assert.equal(tamperPut.status, 200);
    assert.equal(tamperPut.json.item.id, studyId);
    assert.equal(tamperPut.json.item.createdAt, origCreatedAt);
    assert.equal(tamperPut.json.item.createdBy, origCreatedBy);
    assert.equal(tamperPut.json.item.status, "published");
  });

  it("PoC 3: whitelists workspace member PATCH updates and prevents immutable key tampering", async () => {
    const membersBefore = await apiFetch(`/api/workspaces/${artistWorkspaceId}/members`, {
      token: artistToken,
    });
    assert.equal(membersBefore.status, 200);
    const ownerMember = membersBefore.json.members[0];

    const origJoinedAt = ownerMember.joinedAt;

    // 1. Mismatched workspaceId in body is blocked by requireWorkspaceAccess
    const mismatchPatch = await apiFetch(
      `/api/workspaces/${artistWorkspaceId}/members/${ownerMember.id}`,
      {
        method: "PATCH",
        token: artistToken,
        body: {
          jobTitle: "Blocked Cross-Tenant Patch",
          workspaceId: outsiderWorkspaceId,
        },
      }
    );
    assert.equal(mismatchPatch.status, 400);

    // 2. Immutable fields (id, userId, joinedAt) are ignored by field whitelist
    const patchRes = await apiFetch(
      `/api/workspaces/${artistWorkspaceId}/members/${ownerMember.id}`,
      {
        method: "PATCH",
        token: artistToken,
        body: {
          jobTitle: "Lead Songwriter",
          id: "mem_hijack",
          userId: "usr_hijack",
          joinedAt: "1999-01-01T00:00:00.000Z",
        },
      }
    );
    assert.equal(patchRes.status, 200);
    assert.equal(patchRes.json.member.id, ownerMember.id);
    assert.equal(patchRes.json.member.workspaceId, artistWorkspaceId);
    assert.equal(patchRes.json.member.userId, artistUserId);
    assert.equal(patchRes.json.member.joinedAt, origJoinedAt);
    assert.equal(patchRes.json.member.jobTitle, "Lead Songwriter");
  });

  it("PoC 4: verifies Paystack webhook HMAC rejection, replay deduplication, and Artist-only SEO migration idempotency", async () => {
    const payload = JSON.stringify({
      event: "charge.success",
      data: {
        reference: "ref_phase3_unmatched_1",
        amount: 2900,
        currency: "USD",
      },
    });

    const badWebhook = await apiFetch("/api/webhooks/paystack", {
      method: "POST",
      headers: { "x-paystack-signature": "invalid-signature" },
      body: JSON.parse(payload),
    });
    assert.equal(badWebhook.status, 401);

    const validSig = crypto
      .createHmac("sha512", process.env.PAYSTACK_SECRET_KEY!)
      .update(payload)
      .digest("hex");

    const okWebhook = await apiFetch("/api/webhooks/paystack", {
      method: "POST",
      headers: { "x-paystack-signature": validSig },
      body: JSON.parse(payload),
    });
    assert.equal(okWebhook.status, 200);

    // Replay returns deduplicated ok
    const replayWebhook = await apiFetch("/api/webhooks/paystack", {
      method: "POST",
      headers: { "x-paystack-signature": validSig },
      body: JSON.parse(payload),
    });
    assert.equal(replayWebhook.status, 200);
    assert.equal(replayWebhook.json.duplicate, true);

    // Migration v26 updates legacy SEO string once and preserves custom SEO
    const legacyDb = createEmptyDatabase();
    legacyDb.platform_settings.seoConfig!.defaultTitle =
      "KeedoHub — Creative Operating System for Music Artists & Brands";
    legacyDb.platform_settings.seoConfig!.defaultDescription =
      "Dedicated creative department for independent artists and modern brands in Lagos, Nigeria and worldwide.";
    const firstRun = runDomainMigrations(legacyDb);
    assert.equal(firstRun.version, 26);
    assert.equal(
      legacyDb.platform_settings.seoConfig!.defaultTitle,
      "KeedoHub — Artist Career Operating Platform"
    );
    const secondRun = runDomainMigrations(legacyDb);
    assert.equal(secondRun.changed, false);

    legacyDb.platform_settings.seoConfig!.defaultTitle = "Custom Label SEO Title";
    runDomainMigrations(legacyDb);
    assert.equal(
      legacyDb.platform_settings.seoConfig!.defaultTitle,
      "Custom Label SEO Title"
    );
  });

  it("runs complete end-to-end Artist journey: DNA -> Release -> Starter Plan -> Content -> Fan Capture -> Journey/Feed -> Admin CMS", async () => {
    // 1. Artist DNA + Public Showcase
    const dnaRes = await apiFetch(`/api/workspaces/${artistWorkspaceId}/artist-dna`, {
      method: "PUT",
      token: artistToken,
      body: {
        artistName: "Zuri Kora",
        stageName: "Zuri Kora",
        genre: "Afro-Soul",
        bio: "Warm acoustic rhythms from Lagos and Accra.",
        publicEnabled: true,
        publicSlug: "zuri-kora-p3",
        openToCollaborations: true,
        collaborationRoles: ["Vocalist", "Songwriter"],
      },
    });
    assert.equal(dnaRes.status, 200);

    // 2. Create Release & Seed Starter Workflow
    const releaseDate = new Date(Date.now() + 21 * 86400000).toISOString().split("T")[0];
    const relRes = await apiFetch(`/api/workspaces/${artistWorkspaceId}/releases`, {
      method: "POST",
      token: artistToken,
      body: {
        title: "Golden Harmattan",
        artistName: "Zuri Kora",
        releaseType: "Single",
        genre: "Afro-Soul",
        releaseDate,
        publicEnabled: true,
        publicSlug: "golden-harmattan-p3",
        smartLinks: { spotify: "https://open.spotify.com/track/p3demo" },
      },
    });
    assert.equal(relRes.status, 201);
    const releaseId = relRes.json.release.id;

    // Cover-First gate blocks social promo commission before cover artwork
    const blockedPromo = await apiFetch(`/api/workspaces/${artistWorkspaceId}/creative-requests`, {
      method: "POST",
      token: artistToken,
      body: {
        type: "social_promo_pack",
        title: "TikTok Teaser Cutdowns",
        description: "Post-drop promo pack",
        releaseId,
        releaseAssetKey: "social_promo",
      },
    });
    assert.equal(blockedPromo.status, 409);

    const starterRes = await apiFetch(
      `/api/workspaces/${artistWorkspaceId}/releases/${releaseId}/starter-workflow`,
      { method: "POST", token: artistToken }
    );
    assert.equal(starterRes.status, 200);
    assert.ok((starterRes.json.createdMilestones || []).length > 0);
    assert.ok((starterRes.json.createdContentItems || []).length > 0);

    // 3. Public Artist Fan Capture & Showcase Verification
    const fanRes = await apiFetch("/api/public/artists/zuri-kora-p3/fans", {
      method: "POST",
      body: {
        email: "fan.p3@example.com",
        name: "Ayo Listener",
        consentMarketing: true,
        releaseId,
      },
    });
    assert.equal(fanRes.status, 201);

    const artistFans = await apiFetch(`/api/workspaces/${artistWorkspaceId}/fans`, {
      token: artistToken,
    });
    assert.equal(artistFans.status, 200);
    assert.equal(artistFans.json.totalActive, 1);

    // 4. Career Journey & Personalized Feed
    const journeyRes = await apiFetch(`/api/workspaces/${artistWorkspaceId}/career-journey`, {
      token: artistToken,
    });
    assert.equal(journeyRes.status, 200);
    assert.equal(journeyRes.json.journey.dimensions.length, 10);

    const feedRes = await apiFetch(`/api/workspaces/${artistWorkspaceId}/feed`, {
      token: artistToken,
    });
    assert.equal(feedRes.status, 200);
    assert.ok(Array.isArray(feedRes.json.feed.items));

    // 5. Draft Editorial Spotlight & Admin Review/Publish
    const spotlightDraft = await apiFetch(
      `/api/workspaces/${artistWorkspaceId}/releases/${releaseId}/editorial-draft`,
      { method: "POST", token: artistToken }
    );
    assert.equal(spotlightDraft.status, 200);
    const postId = spotlightDraft.json.post.id;
    assert.equal(spotlightDraft.json.post.status, "draft");

    // Non-admin artist cannot publish CMS post
    const artistPublishBlocked = await apiFetch(`/api/admin/cms/blog/${postId}`, {
      method: "PUT",
      token: artistToken,
      body: { status: "published" },
    });
    assert.equal(artistPublishBlocked.status, 403);

    // Admin publishes draft -> appears on /api/public/culture/feed
    const adminPublish = await apiFetch(`/api/admin/cms/blog/${postId}`, {
      method: "PUT",
      token: superToken,
      body: { status: "published" },
    });
    assert.equal(adminPublish.status, 200);

    const pubCulture = await apiFetch("/api/public/culture/feed?track=artist");
    assert.equal(pubCulture.status, 200);
    assert.ok(pubCulture.json.posts.some((p: any) => p.id === postId));
  });
});
