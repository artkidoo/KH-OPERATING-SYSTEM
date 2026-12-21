import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import type { AddressInfo } from "node:net";

import { runDomainMigrations } from "../server/db/migrations";
import { syncPublishedReleaseCultureAnnouncement } from "../server/domain/cultureEngine";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-phase2-culture-"));
const tempDbPath = path.join(tempDir, "phase2_culture_db.json");
const tempAudioDir = path.join(tempDir, "private_audio");
const tempCoverDir = path.join(tempDir, "release_covers");
const tempArtworkDir = path.join(tempDir, "artist_artwork_private");
fs.mkdirSync(tempAudioDir, { recursive: true });
fs.mkdirSync(tempCoverDir, { recursive: true });
fs.mkdirSync(tempArtworkDir, { recursive: true });

process.env.NODE_ENV = "test";
process.env.ALLOW_DEMO_MODE = "true";
process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;
process.env.KEEDOHUB_PRIVATE_AUDIO_DIR = tempAudioDir;
process.env.KEEDOHUB_COVER_DIR = tempCoverDir;
process.env.KEEDOHUB_ARTWORK_STUDIO_DIR = tempArtworkDir;
process.env.KEEDOHUB_AUDIO_SIGNING_SECRET = "phase2_audio_signing_secret_0123456789abcdef";
process.env.ADMIN_BOOTSTRAP_EMAIL = "p2-admin@keedohub.test";
process.env.ADMIN_BOOTSTRAP_PASSWORD = "Phase2AdminPassword!99";
process.env.AUTH_RATE_LIMIT_PER_MIN = "1000";

let db: typeof import("../server/db").db;
let JsonStore: typeof import("../server/db/persistence").JsonStore;
let setActiveStore: typeof import("../server/db/persistence").setActiveStore;
let createEmptyDatabase: typeof import("../server/db/persistence").createEmptyDatabase;
let server: http.Server;
let baseUrl = "";

async function apiFetch(
  route: string,
  options: { method?: string; token?: string; body?: any; headers?: Record<string, string> } = {}
) {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers || {}),
  };
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  const res = await fetch(`${baseUrl}${route}`, {
    method: options.method || "GET",
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const text = await res.text();
  let json: any = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    // non-json response
  }
  return { status: res.status, json, text };
}

describe("Phase 2: KH Culture & Artist Media (KH Sessions)", () => {
  let artistToken = "";
  let artistWorkspaceId = "";
  let adminToken = "";
  let supportToken = "";
  let episodeId = "";
  let episodeSlug = "";
  let characterId = "";
  let releaseId = "";

  before(async () => {
    const persistence = await import("../server/db/persistence");
    JsonStore = persistence.JsonStore;
    setActiveStore = persistence.setActiveStore;
    createEmptyDatabase = persistence.createEmptyDatabase;

    const dbMod = await import("../server/db");
    db = dbMod.db;
    const store = new JsonStore(tempDbPath);
    await store.initialize();
    setActiveStore(store);

    const { createApiApp } = await import("../server/app");
    const app = await createApiApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, "127.0.0.1", () => {
        const addr = server.address() as AddressInfo;
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });

    // Sign up real artist account
    const signupRes = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "phase2-artist@keedohub.test",
        password: "ArtistPassword!99",
        fullName: "Phase Two Artist",
        workspaceName: "Phase Two Sound",
        identityType: "artist",
      },
    });
    assert.equal(signupRes.status, 201, `Signup failed: ${signupRes.text}`);
    artistToken = signupRes.json.token;
    artistWorkspaceId =
      signupRes.json.activeWorkspace?.id || signupRes.json.workspaces?.[0]?.id;
    assert.ok(artistWorkspaceId, "Artist workspace id should exist");

    // Seed admin and support accounts
    const adminUser = db.createUser(
      "p2-super@keedohub.test",
      "Phase2Super!99",
      "Phase Two Admin"
    );
    db.updateUserSystemRole(adminUser.id, "super_admin");
    const adminLogin = await apiFetch("/api/auth/login", {
      method: "POST",
      body: { email: "p2-super@keedohub.test", password: "Phase2Super!99" },
    });
    assert.equal(adminLogin.status, 200, `Admin login failed: ${adminLogin.text}`);
    adminToken = adminLogin.json.token;

    const supportUser = db.createUser(
      "p2-support@keedohub.test",
      "Phase2Support!99",
      "Phase Two Support"
    );
    db.updateUserSystemRole(supportUser.id, "support");
    const supportLogin = await apiFetch("/api/auth/login", {
      method: "POST",
      body: { email: "p2-support@keedohub.test", password: "Phase2Support!99" },
    });
    assert.equal(supportLogin.status, 200, `Support login failed: ${supportLogin.text}`);
    supportToken = supportLogin.json.token;

    // Seed a legacy brand blog post + artist post to test public feed filtering
    db.createCmsBlogPost({
      slug: "legacy-brand-strategy-post",
      title: "Legacy Brand Post",
      subtitle: "Old brand vertical article",
      pillar: "brand",
      pillarLabel: "Brand Strategy",
      franchise: "fix_this_brand",
      status: "published",
      editorialStage: "published",
      excerpt: "Legacy brand content that should be hidden by default.",
      body: ["Legacy brand paragraph."],
      readTime: "3 min read",
      author: { name: "Editorial", role: "Desk", initials: "ED" },
      publishedAt: new Date().toISOString(),
    });

    db.createCmsBlogPost({
      slug: "artist-spotlight-feature",
      title: "Artist Spotlight Feature",
      subtitle: "Independent sound craft",
      pillar: "artist",
      pillarLabel: "Artist Stories",
      status: "published",
      editorialStage: "published",
      excerpt: "Real published artist editorial feature.",
      body: ["Artist feature body paragraph."],
      readTime: "4 min read",
      author: { name: "Editorial", role: "Desk", initials: "ED" },
      publishedAt: new Date().toISOString(),
    });
  });

  after(async () => {
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
    try {
      fs.rmSync(tempDir, { recursive: true, force: true });
    } catch {
      // ignore temp cleanup failure
    }
  });

  it("1. Migration v30 is additive and idempotent with founder host pending_reference", () => {
    const raw = createEmptyDatabase();
    delete (raw as any).kh_session_episodes;
    delete (raw as any).kh_session_characters;
    if (raw.platform_settings) {
      delete (raw.platform_settings as any).khSessionsHost;
    }
    const firstRun = runDomainMigrations(raw as any);
    assert.ok(Array.isArray(raw.kh_session_episodes));
    assert.ok(Array.isArray(raw.kh_session_characters));
    assert.equal(raw.kh_session_episodes.length, 0);
    assert.equal(raw.kh_session_characters.length, 0);
    assert.equal(
      raw.platform_settings.khSessionsHost?.approvalStatus,
      "pending_reference"
    );
    assert.ok(firstRun.version >= 30);
    assert.ok(firstRun.appliedSteps.includes("migrate_v30_kh_culture_sessions"));

    const secondRun = runDomainMigrations(raw as any);
    assert.ok(!secondRun.appliedSteps.includes("migrate_v30_kh_culture_sessions"));
    assert.equal(
      raw.platform_settings.khSessionsHost?.approvalStatus,
      "pending_reference"
    );
  });

  it("2. Default public culture feed excludes legacy brand / fix_this_brand posts while keeping DB records intact", async () => {
    const feed = await apiFetch("/api/public/culture/feed");
    assert.equal(feed.status, 200);
    assert.equal(feed.json.success, true);
    assert.ok(Array.isArray(feed.json.sessions), "feed must include sessions array");
    const slugs = (feed.json.posts || []).map((p: any) => p.slug);
    assert.ok(slugs.includes("artist-spotlight-feature"));
    assert.ok(!slugs.includes("legacy-brand-strategy-post"));

    const franchiseIds = (feed.json.franchises || []).map((f: any) => f.id);
    assert.ok(!franchiseIds.includes("fix_this_brand"));

    // Historical record remains intact in DB
    const legacyInDb = db.getCmsBlogPostBySlug("legacy-brand-strategy-post", false);
    assert.ok(legacyInDb, "Legacy record must remain preserved in DB");
  });

  it("3. Released record generates a DRAFT factual announcement (never auto-published or auto-selected)", () => {
    const release = db.createRelease(artistWorkspaceId, {
      title: "Midnight Signal",
      releaseType: "single",
      status: "planning",
      releaseDate: "2026-12-15",
      genre: "Afro-Fusion",
      description: "A factual test single release.",
    } as any);
    releaseId = release.id;

    // Transition release to released and sync
    const released = db.updateRelease(release.id, artistWorkspaceId, { status: "released" } as any);
    assert.ok(released, "Release should be updated");
    const syncRes = syncPublishedReleaseCultureAnnouncement(db, released!);
    assert.equal(syncRes.action, "created");
    const synced = syncRes.post;
    assert.ok(synced, "Draft announcement should be created");
    assert.equal(synced!.status, "draft");
    assert.equal(synced!.editorialStage, "editorial_review");
    assert.equal(synced!.editorialKind, "release_announcement");
    assert.equal(synced!.editorialSelected, false);
    assert.equal(synced!.announcementState, "draft_pending_review");

    // Re-sync is idempotent (no duplicate) and preserves editor publication
    const countBefore = db
      .getCmsBlogPosts(false)
      .filter((p) => p.sourceReleaseId === releaseId).length;
    assert.equal(countBefore, 1);

    db.updateCmsBlogPost(synced!.id, {
      status: "published",
      editorialStage: "published",
      announcementState: "published",
    });

    const resynced = syncPublishedReleaseCultureAnnouncement(db, released!);
    assert.equal(resynced.post!.id, synced!.id);
    assert.equal(resynced.post!.status, "published", "Must preserve editor publish state on re-sync");
    const countAfter = db
      .getCmsBlogPosts(false)
      .filter((p) => p.sourceReleaseId === releaseId).length;
    assert.equal(countAfter, 1, "Must not create duplicate announcement");

    // Withdrawing release withdraws announcement
    const cancelled = db.updateRelease(release.id, artistWorkspaceId, {
      status: "cancelled",
    } as any);
    const withdrawn = syncPublishedReleaseCultureAnnouncement(db, cancelled!);
    assert.equal(withdrawn.action, "unpublished");
    assert.equal(withdrawn.post!.status, "draft");
    assert.equal(withdrawn.post!.announcementState, "withdrawn");
  });

  it("4. Duplicate published slug is blocked with 409 DUPLICATE_PUBLISHED_SLUG", async () => {
    const secondDraft = db.createCmsBlogPost({
      slug: "artist-spotlight-feature",
      title: "Duplicate Spotlight Attempt",
      subtitle: "Testing uniqueness",
      pillar: "artist",
      pillarLabel: "Artist Stories",
      status: "draft",
      editorialStage: "editorial_review",
      excerpt: "Duplicate slug draft.",
      body: ["Draft body."],
      readTime: "2 min read",
      author: { name: "Editorial", role: "Desk", initials: "ED" },
    });

    const transition = await apiFetch(
      `/api/admin/cms/blog/${encodeURIComponent(secondDraft.id)}/transition`,
      {
        method: "POST",
        token: adminToken,
        body: { stage: "published" },
      }
    );
    assert.equal(transition.status, 409, `Expected 409, got ${transition.status}: ${transition.text}`);
    assert.equal(transition.json.code, "DUPLICATE_PUBLISHED_SLUG");
  });

  it("5. RBAC enforced on KH Sessions admin routes (support read-only, non-admin 403)", async () => {
    const unauth = await apiFetch("/api/admin/culture/sessions/overview");
    assert.equal(unauth.status, 401);

    const artistDenied = await apiFetch("/api/admin/culture/sessions/overview", {
      token: artistToken,
    });
    assert.equal(artistDenied.status, 403);

    const supportRead = await apiFetch("/api/admin/culture/sessions/overview", {
      token: supportToken,
    });
    assert.equal(supportRead.status, 200);
    assert.equal(supportRead.json.hostConfig.approvalStatus, "pending_reference");

    const supportMutate = await apiFetch("/api/admin/culture/sessions/episodes", {
      method: "POST",
      token: supportToken,
      body: { title: "Unauthorized Episode", workspaceId: artistWorkspaceId },
    });
    assert.equal(supportMutate.status, 403);
  });

  it("6. Admin invites artist to KH Sessions episode; artist accepts invitation", async () => {
    const createRes = await apiFetch("/api/admin/culture/sessions/episodes", {
      method: "POST",
      token: adminToken,
      body: {
        title: "Phase Two Sound — Studio Story",
        subtitle: "Inside the writing and release process",
        description: "Recorded interview exploring creative direction.",
        workspaceId: artistWorkspaceId,
        episodeNumber: 1,
        usesHostCharacter: true,
        interviewQuestions: ["What shaped this single?"],
      },
    });
    assert.equal(createRes.status, 201, `Episode create failed: ${createRes.text}`);
    episodeId = createRes.json.episode.id;
    episodeSlug = createRes.json.episode.slug;
    assert.equal(createRes.json.episode.productionStage, "invited");
    assert.equal(createRes.json.episode.status, "draft");

    const respondRes = await apiFetch(
      `/api/workspaces/${artistWorkspaceId}/culture/sessions/${episodeId}/respond`,
      {
        method: "POST",
        token: artistToken,
        body: { decision: "accept", note: "Happy to record this week." },
      }
    );
    assert.equal(respondRes.status, 200, `Respond failed: ${respondRes.text}`);
    assert.equal(respondRes.json.episode.productionStage, "confirmed");
    assert.equal(respondRes.json.episode.invitationResponse, "accepted");
  });

  it("7. Reference photo upload and concept upload NEVER grant public likeness permission", async () => {
    const refRes = await apiFetch(
      `/api/workspaces/${artistWorkspaceId}/culture/characters`,
      {
        method: "POST",
        token: artistToken,
        body: {
          characterLabel: "Phase Two Animated Persona",
          referenceImageUrls: ["https://cdn.example.com/private/artist-ref.jpg"],
          referenceNotes: "Private studio reference photo only.",
        },
      }
    );
    assert.equal(refRes.status, 201, `Ref upload failed: ${refRes.text}`);
    characterId = refRes.json.character.id;
    assert.equal(refRes.json.character.status, "reference_submitted");
    assert.equal(refRes.json.character.likenessPermissionGranted, false);

    // Link character to episode
    const linkRes = await apiFetch(`/api/admin/culture/sessions/episodes/${episodeId}`, {
      method: "PUT",
      token: adminToken,
      body: { artistCharacterId: characterId },
    });
    assert.equal(linkRes.status, 200);

    // Admin uploads concept — must stay awaiting_approval and likenessPermissionGranted: false
    const conceptRes = await apiFetch(
      `/api/admin/culture/sessions/characters/${characterId}/concept`,
      {
        method: "POST",
        token: adminToken,
        body: {
          conceptImageUrl: "https://cdn.example.com/concepts/phase2-concept.png",
          note: "Draft stylized character concept for review.",
        },
      }
    );
    assert.equal(conceptRes.status, 200);
    assert.equal(conceptRes.json.character.status, "awaiting_approval");
    assert.equal(conceptRes.json.character.likenessPermissionGranted, false);
  });

  it("8. Publication gate strictly blocks incomplete, unconsented, or unapproved-host episodes", async () => {
    const blocked = await apiFetch(
      `/api/admin/culture/sessions/episodes/${episodeId}/stage`,
      {
        method: "POST",
        token: adminToken,
        body: { stage: "published" },
      }
    );
    assert.equal(blocked.status, 422);
    assert.equal(blocked.json.code, "SESSION_PUBLICATION_BLOCKED");
    assert.ok(Array.isArray(blocked.json.blockers) && blocked.json.blockers.length >= 3);

    // Approving character WITHOUT likenessPermissionGranted must fail 400
    const badApprove = await apiFetch(
      `/api/workspaces/${artistWorkspaceId}/culture/characters/${characterId}/decision`,
      {
        method: "POST",
        token: artistToken,
        body: { decision: "approve", likenessPermissionGranted: false },
      }
    );
    assert.equal(badApprove.status, 400);

    // Draft episode must never appear publicly
    const pubList = await apiFetch("/api/public/culture/sessions");
    assert.equal(pubList.status, 200);
    assert.equal(pubList.json.episodes.length, 0);
    const pubDetail = await apiFetch(`/api/public/culture/sessions/${episodeSlug}`);
    assert.equal(pubDetail.status, 404);
  });

  it("9. After explicit consent, host approval, recording, cover, video, and artist review — publish succeeds cleanly", async () => {
    // 1) Artist explicitly approves character WITH likeness consent
    const approveChar = await apiFetch(
      `/api/workspaces/${artistWorkspaceId}/culture/characters/${characterId}/decision`,
      {
        method: "POST",
        token: artistToken,
        body: {
          decision: "approve",
          likenessPermissionGranted: true,
          likenessPermissionScope: "KH Sessions Episode 1 and official short clips",
          note: "Approved for episode 1.",
        },
      }
    );
    assert.equal(approveChar.status, 200);
    assert.equal(approveChar.json.character.status, "approved");
    assert.equal(approveChar.json.character.likenessPermissionGranted, true);

    // 2) Admin explicitly approves founder host config with reference + asset + explicitApprovalNote
    const approveHost = await apiFetch("/api/admin/culture/sessions/host", {
      method: "PUT",
      token: adminToken,
      body: {
        referenceImageUrl: "https://cdn.example.com/private/host-ref.jpg",
        approvedCharacterUrl: "https://cdn.example.com/public/host-approved.png",
        approvalStatus: "approved",
        explicitApprovalNote: "Founder approved permanent animated host character.",
      },
    });
    assert.equal(approveHost.status, 200);
    assert.equal(approveHost.json.hostConfig.approvalStatus, "approved");

    // 3) Admin adds private source recording, approved public cover, public video, captions
    const srcRec = await apiFetch(`/api/admin/culture/sessions/episodes/${episodeId}/assets`, {
      method: "POST",
      token: adminToken,
      body: {
        kind: "source_recording",
        title: "Raw Interview Recording",
        url: "https://private.example.com/recordings/ep1-raw.wav",
        visibility: "public", // server MUST force private!
        approvedForPublic: true,
      },
    });
    assert.equal(srcRec.status, 201);
    assert.equal(srcRec.json.asset.visibility, "private", "Source recording MUST be forced private");
    assert.equal(srcRec.json.asset.approvedForPublic, false);

    const covRes = await apiFetch(`/api/admin/culture/sessions/episodes/${episodeId}/assets`, {
      method: "POST",
      token: adminToken,
      body: {
        kind: "episode_cover",
        title: "Episode 1 Cover",
        url: "https://cdn.example.com/sessions/ep1-cover.jpg",
        visibility: "public",
        approvedForPublic: true,
      },
    });
    assert.equal(covRes.status, 201);

    const vidRes = await apiFetch(`/api/admin/culture/sessions/episodes/${episodeId}/assets`, {
      method: "POST",
      token: adminToken,
      body: {
        kind: "episode_video",
        title: "Episode 1 Final Video",
        url: "https://cdn.example.com/sessions/ep1-final.mp4",
        visibility: "public",
        approvedForPublic: true,
      },
    });
    assert.equal(vidRes.status, 201);

    const capRes = await apiFetch(`/api/admin/culture/sessions/episodes/${episodeId}/assets`, {
      method: "POST",
      token: adminToken,
      body: {
        kind: "captions_subtitles",
        title: "English Captions",
        url: "https://cdn.example.com/sessions/ep1.vtt",
        visibility: "public",
        approvedForPublic: true,
      },
    });
    assert.equal(capRes.status, 201);

    // 4) Add transcript notes and artist review approval
    const updNotes = await apiFetch(`/api/admin/culture/sessions/episodes/${episodeId}`, {
      method: "PUT",
      token: adminToken,
      body: { transcriptNotes: "Verified interview transcript for Episode 1." },
    });
    assert.equal(updNotes.status, 200);

    const artistReview = await apiFetch(
      `/api/workspaces/${artistWorkspaceId}/culture/sessions/${episodeId}/review`,
      {
        method: "POST",
        token: artistToken,
        body: { decision: "approve", approveTranscript: true, notes: "Ready to publish." },
      }
    );
    assert.equal(artistReview.status, 200);

    // 5) Publish episode
    const publishRes = await apiFetch(
      `/api/admin/culture/sessions/episodes/${episodeId}/stage`,
      {
        method: "POST",
        token: adminToken,
        body: { stage: "published", note: "Approved by editorial desk." },
      }
    );
    assert.equal(publishRes.status, 200, `Publish failed: ${publishRes.text}`);
    assert.equal(publishRes.json.episode.status, "published");

    // Character moves to published_usage
    const charAfter = db.getKhSessionCharacterById(characterId);
    assert.equal(charAfter?.status, "published_usage");
  });

  it("10. Public episode payload exposes approved media only and NEVER leaks private recordings or raw reference photos", async () => {
    const pubDetail = await apiFetch(`/api/public/culture/sessions/${episodeSlug}`);
    assert.equal(pubDetail.status, 200);
    const serialized = JSON.stringify(pubDetail.json);
    assert.ok(!serialized.includes("ep1-raw.wav"), "Must never leak private source recording URL");
    assert.ok(!serialized.includes("artist-ref.jpg"), "Must never leak private reference photo URL");
    assert.ok(!serialized.includes("phase2-concept.png"), "Must never leak unapproved concept URL");
    assert.ok(serialized.includes("ep1-final.mp4"), "Must expose approved public video");
    assert.ok(serialized.includes("ep1-cover.jpg"), "Must expose approved public cover");

    // Feed now includes the published episode
    const feed = await apiFetch("/api/public/culture/feed");
    assert.equal(feed.json.publishedSessionsCount, 1);
  });

  it("11. Artist revoking likeness permission clears likenessPermissionGranted and removes character from public view", async () => {
    const revokeRes = await apiFetch(
      `/api/workspaces/${artistWorkspaceId}/culture/characters/${characterId}/decision`,
      {
        method: "POST",
        token: artistToken,
        body: { decision: "revoke", note: "Withdrawing likeness permission." },
      }
    );
    assert.equal(revokeRes.status, 200);
    assert.equal(revokeRes.json.character.likenessPermissionGranted, false);
    assert.equal(revokeRes.json.character.status, "rejected");
    assert.ok(revokeRes.json.character.likenessRevokedAt);

    // Public episode endpoint should no longer expose approved character asset URL
    const pubDetail = await apiFetch(`/api/public/culture/sessions/${episodeSlug}`);
    assert.equal(pubDetail.status, 200);
    assert.equal(pubDetail.json.episode.approvedCharacterUrl, undefined);
  });

  it("12. Invalid javascript: media URL is rejected on upload", async () => {
    const badAsset = await apiFetch(`/api/admin/culture/sessions/episodes/${episodeId}/assets`, {
      method: "POST",
      token: adminToken,
      body: {
        kind: "episode_cover",
        title: "Unsafe Cover",
        url: "javascript:alert(1)",
        visibility: "public",
        approvedForPublic: true,
      },
    });
    assert.equal(badAsset.status, 400);
  });
});
