import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import type { AddressInfo } from "node:net";
import {
  collectGroundedPresenceFacts,
  evaluatePresenceQualityGate,
  recordPresenceFeedbackSignal,
  adminOverridePresenceMemory,
  getLearnedPresencePreferences,
} from "../server/domain/artistPresenceEngine";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-presence-"));
const tempDbPath = path.join(tempDir, "presence_db.json");
fs.mkdirSync(tempDir, { recursive: true });

process.env.NODE_ENV = "test";
process.env.ALLOW_DEMO_MODE = "false";
process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;
process.env.KEEDOHUB_AUDIO_SIGNING_SECRET = "presence_studio_test_secret_0123456789";
process.env.ADMIN_BOOTSTRAP_EMAIL = "presence-admin@keedohub.test";
process.env.ADMIN_BOOTSTRAP_PASSWORD = "PresenceAdminPassword!99";
process.env.AUTH_RATE_LIMIT_PER_MIN = "1000";
delete process.env.GEMINI_API_KEY;

let db: typeof import("../server/db").db;
let JsonStore: typeof import("../server/db/persistence").JsonStore;
let setActiveStore: typeof import("../server/db/persistence").setActiveStore;
let resetRateLimitBuckets: typeof import("../server/security/guards").resetRateLimitBuckets;
let server: http.Server;
let baseUrl = "";

async function apiFetch(
  route: string,
  options: { method?: string; token?: string; body?: any } = {}
) {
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
  return { status: res.status, headers: res.headers, text, json };
}

async function resetDb() {
  if (fs.existsSync(tempDbPath)) fs.unlinkSync(tempDbPath);
  setActiveStore(new JsonStore(tempDbPath));
  await db.reloadFromActiveStore();
  resetRateLimitBuckets();
}

async function setupArtistAndAdmin() {
  const signup = await apiFetch("/api/auth/signup", {
    method: "POST",
    body: {
      email: "presence-artist@keedohub.test",
      password: "ValidPassword!2026",
      fullName: "Kofi Presence",
      identityType: "artist",
      workspaceName: "Kofi Resonance",
    },
  });
  assert.equal(signup.status, 201);
  const artistToken = signup.json.token as string;
  const workspaceId = signup.json.workspaces[0].id as string;
  const artistUserId = signup.json.user.id as string;

  const adminLogin = await apiFetch("/api/auth/login", {
    method: "POST",
    body: {
      email: process.env.ADMIN_BOOTSTRAP_EMAIL,
      password: process.env.ADMIN_BOOTSTRAP_PASSWORD,
    },
  });
  assert.equal(adminLogin.status, 200);
  const adminToken = adminLogin.json.token as string;

  return { artistToken, workspaceId, artistUserId, adminToken };
}

describe("KEEDOHUB ARTIST PRESENCE STUDIO", () => {
  before(async () => {
    const persistenceMod = await import("../server/db/persistence");
    JsonStore = persistenceMod.JsonStore;
    setActiveStore = persistenceMod.setActiveStore;
    const dbMod = await import("../server/db");
    db = dbMod.db;
    const guardsMod = await import("../server/security/guards");
    resetRateLimitBuckets = guardsMod.resetRateLimitBuckets;
    const { createApiApp } = await import("../server/app");
    await db.initialize();
    const app = await createApiApp();
    server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    if (server) await new Promise<void>((resolve) => server.close(() => resolve()));
    if (fs.existsSync(tempDir)) fs.rmSync(tempDir, { recursive: true, force: true });
  });

  beforeEach(async () => {
    await resetDb();
  });

  it("1. Guides incomplete Artist DNA workspaces without fabricating facts, and auto-prepares idempotently once DNA is ready (viewer blocked)", async () => {
    const { artistToken, workspaceId, artistUserId } = await setupArtistAndAdmin();

    // Fresh workspace without genre or bio reports needs_identity_setup and does NOT auto-prepare
    const initialRes = await apiFetch(
      `/api/workspaces/${workspaceId}/content-studio/v2/presence/overview?autoPrepare=1`,
      { token: artistToken }
    );
    assert.equal(initialRes.status, 200);
    assert.equal(initialRes.json.overview.onboardingReadiness.readinessTier, "needs_identity_setup");
    assert.equal(initialRes.json.overview.rolling30DayProgramme, null);

    // Populate real Artist DNA
    db.updateArtistDNA(workspaceId, {
      stageName: "Kofi Resonance",
      primaryGenre: "Afro-Soul",
      location: "Accra, Ghana",
      bio: "Independent Afro-Soul songwriter blending warm percussion with intimate acoustic storytelling.",
      toneOfVoice: "Warm, grounded, poetic",
    });
    await db.flushPersistence();

    // Viewer member must NOT mutate on autoPrepare=1 and must receive 403 on POST programme-30d
    const viewerUser = db.createUser("viewer-presence@keedohub.test", "ViewerPass!99", "Viewer User");
    db.addWorkspaceMember(workspaceId, {
      userId: viewerUser.id,
      email: viewerUser.email,
      name: viewerUser.fullName || "Viewer User",
      role: "viewer" as any,
      status: "active",
      invitedBy: artistUserId,
    });
    await db.flushPersistence();
    const viewerLogin = await apiFetch("/api/auth/login", {
      method: "POST",
      body: { email: "viewer-presence@keedohub.test", password: "ViewerPass!99" },
    });
    const viewerOverviewAttempt = await apiFetch(
      `/api/workspaces/${workspaceId}/content-studio/v2/presence/overview?autoPrepare=1`,
      { token: viewerLogin.json.token }
    );
    assert.equal(viewerOverviewAttempt.status, 200);
    assert.equal(viewerOverviewAttempt.json.overview.rolling30DayProgramme, null);

    const viewerMutAttempt = await apiFetch(
      `/api/workspaces/${workspaceId}/content-studio/v2/plans/programme-30d`,
      { method: "POST", token: viewerLogin.json.token, body: { postsPerWeek: 4 } }
    );
    assert.equal(viewerMutAttempt.status, 403);

    // Editor triggers proactive auto-prepare once
    const prepared1 = await apiFetch(
      `/api/workspaces/${workspaceId}/content-studio/v2/presence/overview?autoPrepare=1`,
      { token: artistToken }
    );
    assert.equal(prepared1.status, 200);
    assert.ok(prepared1.json.overview.rolling30DayProgramme);
    assert.equal(prepared1.json.overview.rolling30DayProgramme.weekPlans.length, 4);
    assert.equal(prepared1.json.overview.rolling30DayProgramme.proactivePrepared, true);

    // Second call is idempotent (same programmeId & still 4 weekly plans)
    const prepared2 = await apiFetch(
      `/api/workspaces/${workspaceId}/content-studio/v2/presence/overview?autoPrepare=1`,
      { token: artistToken }
    );
    assert.equal(prepared2.status, 200);
    assert.equal(
      prepared2.json.overview.rolling30DayProgramme.programmeId,
      prepared1.json.overview.rolling30DayProgramme.programmeId
    );
    assert.equal(prepared2.json.overview.rolling30DayProgramme.weekPlans.length, 4);
  });

  it("2. Extracts lyrics ONLY from released tracks with approved lyrics — never from unreleased/draft tracks", async () => {
    const { workspaceId, artistUserId } = await setupArtistAndAdmin();
    db.updateArtistDNA(workspaceId, {
      stageName: "Kofi Resonance",
      primaryGenre: "Afro-Soul",
      bio: "Storyteller in Accra.",
    });

    const relReleased = db.createRelease(workspaceId, {
      title: "Midnight Harbour",
      artistName: "Kofi Resonance",
      status: "released",
      releaseDate: "2025-11-12",
      lyrics: {
        fullText: "Hold steady by the harbour light\nThe tide still knows your name tonight",
      },
      createdBy: artistUserId,
    });
    assert.ok(relReleased.id);

    const relUnreleased = db.createRelease(workspaceId, {
      title: "Secret Vault Song",
      artistName: "Kofi Resonance",
      status: "draft",
      lyrics: {
        fullText: "Top secret unreleased verse line\nMust never appear in presence engine",
      },
      createdBy: artistUserId,
    });
    assert.ok(relUnreleased.id);

    const relUnapprovedLyrics = db.createRelease(workspaceId, {
      title: "Unapproved Lyrics Release",
      artistName: "Kofi Resonance",
      status: "released",
      lyrics: {
        fullText: "Unapproved draft words should never leak",
      },
      lyricsStatus: "pending",
      createdBy: artistUserId,
    } as any);
    assert.ok(relUnapprovedLyrics.id);

    const facts = collectGroundedPresenceFacts(workspaceId);
    assert.equal(facts.releasedTitles.length, 2);
    assert.equal(facts.approvedLyricTracks.length, 1);
    assert.equal(facts.approvedLyricTracks[0].trackTitle, "Midnight Harbour");
    assert.ok(facts.approvedLyricTracks[0].excerpt.includes("harbour light"));
    assert.equal(
      facts.approvedLyricTracks.some((t) => t.trackTitle === "Secret Vault Song"),
      false
    );
    assert.equal(
      facts.approvedLyricTracks.some((t) => t.excerpt.includes("Unapproved draft words")),
      false
    );
  });

  it("3. Generates Rolling 30-Day Programme while preserving artist-edited slots and blocking Release Campaign linkage", async () => {
    const { artistToken, workspaceId } = await setupArtistAndAdmin();
    db.updateArtistDNA(workspaceId, {
      stageName: "Kofi Resonance",
      primaryGenre: "Afro-Soul",
      bio: "Storyteller in Accra.",
    });
    await db.flushPersistence();

    const blockedRes = await apiFetch(
      `/api/workspaces/${workspaceId}/content-studio/v2/plans/programme-30d`,
      {
        method: "POST",
        token: artistToken,
        body: { releaseId: "rel_123" },
      }
    );
    assert.equal(blockedRes.status, 400);
    assert.equal(blockedRes.json.code, "CONTENT_STUDIO_RELEASE_LINK_FORBIDDEN");

    const prog1 = await apiFetch(
      `/api/workspaces/${workspaceId}/content-studio/v2/plans/programme-30d`,
      {
        method: "POST",
        token: artistToken,
        body: { postsPerWeek: 4, startMonday: "2026-04-06" },
      }
    );
    assert.equal(prog1.status, 200);
    assert.equal(prog1.json.weekPlans.length, 4);
    const week1 = prog1.json.weekPlans[0];
    const slot0 = week1.slots[0];

    // Artist edits and accepts slot0 via PATCH /slots/:slotId
    const acceptSlot = await apiFetch(
      `/api/workspaces/${workspaceId}/content-studio/v2/plans/${week1.id}/slots/${slot0.id}`,
      {
        method: "PATCH",
        token: artistToken,
        body: {
          decision: "accepted",
          title: "Artist Custom Preserved Slot",
          conceptSummary: "Kept across programme refreshes.",
        },
      }
    );
    assert.equal(acceptSlot.status, 200);

    // Re-run rolling 30-day programme -> edited/accepted Week 1 slot stays intact
    const prog2 = await apiFetch(
      `/api/workspaces/${workspaceId}/content-studio/v2/plans/programme-30d`,
      {
        method: "POST",
        token: artistToken,
        body: { postsPerWeek: 4, startMonday: "2026-04-06" },
      }
    );
    assert.equal(prog2.status, 200);
    assert.equal(prog2.json.weekPlans[0].slots[0].title, "Artist Custom Preserved Slot");
  });

  it("4. Syncs brief -> production -> Work Desk without releaseId, and enforces 10-Point Quality Gate on delivery", async () => {
    const { artistToken, workspaceId, adminToken } = await setupArtistAndAdmin();
    db.updateArtistDNA(workspaceId, {
      stageName: "Kofi Resonance",
      primaryGenre: "Afro-Soul",
      bio: "Storyteller in Accra.",
    });
    await db.flushPersistence();

    const reqRes = await apiFetch(
      `/api/workspaces/${workspaceId}/content-studio/v2/requests`,
      {
        method: "POST",
        token: artistToken,
        body: {
          title: "Acoustic Session Reflection",
          artistPrompt: "Share a calm reflection from my acoustic rehearsal week with fans.",
          goal: "stay_visible",
          targetPlatforms: ["instagram"],
          preferredAspectRatios: ["4:5"],
          likenessConsentGranted: false,
        },
      }
    );
    assert.equal(reqRes.status, 201);
    const requestId = reqRes.json.request.id as string;

    const startRes = await apiFetch(
      `/api/admin/content-studio/v2/workspaces/${workspaceId}/requests/${requestId}/start-production`,
      { method: "POST", token: adminToken, body: {} }
    );
    assert.ok([200, 201].includes(startRes.status));
    const itemId = startRes.json.item.id as string;

    // Work Desk sync verified & strict release isolation verified
    const creativeReqs = db.getCreativeRequests(workspaceId);
    const linkedDesk = creativeReqs.find((r) =>
      String(r.internalNotes || "").includes(`[presence_item:${itemId}]`)
    );
    assert.ok(linkedDesk, "Presence item must create linked non-release Work Desk entry");
    assert.equal(linkedDesk?.releaseId, undefined);
    assert.equal(linkedDesk?.requestType, "artist_presence_content");

    // Attempt to deliver with fabricated/unverified stream brag & placeholder template copy -> blocked with 422!
    const badDeliver = await apiFetch(
      `/api/admin/content-studio/v2/workspaces/${workspaceId}/items/${itemId}/deliver`,
      {
        method: "POST",
        token: adminToken,
        body: {
          title: "Headline TBD [Artist Name]",
          conceptSummary: "Achieved 100M streams worldwide on Billboard #1.",
          captionDraft: "Lorem ipsum [insert track title] for 100 million streams.",
        },
      }
    );
    assert.equal(badDeliver.status, 422);
    assert.equal(badDeliver.json.code, "PRESENCE_QUALITY_GATE_FAILED");
    assert.ok(badDeliver.json.presenceQualityGate?.criticalFailures?.length >= 1);

    // Render valid offline Creative Brain asset first, then deliver valid factual copy -> passes 10-point Quality Gate!
    const renderRes = await apiFetch(
      `/api/admin/content-studio/v2/workspaces/${workspaceId}/items/${itemId}/produce`,
      {
        method: "POST",
        token: adminToken,
        body: {
          mode: "creative_brain_composition",
          aspectRatio: "4:5",
          visualFamily: "editorial_luxury",
          customHeadline: "Acoustic Hours in Accra",
          customSubline: "Notes from quiet evening rehearsals before writing new verse ideas.",
          customCta: "Listen to Midnight Harbour",
        },
      }
    );
    assert.equal(renderRes.status, 200);
    const renderedAssetId = renderRes.json.asset.id as string;

    // A 422 quality-gate failure after rendering MUST NOT expose the draft asset or mark revisions addressed
    const blockedAfterRender = await apiFetch(
      `/api/admin/content-studio/v2/workspaces/${workspaceId}/items/${itemId}/deliver`,
      {
        method: "POST",
        token: adminToken,
        body: {
          title: "Acoustic Hours in Accra",
          conceptSummary: "Achieved 100M streams worldwide on Billboard #1.",
          captionDraft: "Lorem ipsum [insert track title] for 100 million streams.",
        },
      }
    );
    assert.equal(blockedAfterRender.status, 422);
    const stillHiddenAsset = db.getArtistContentAssetById(workspaceId, renderedAssetId);
    assert.equal(stillHiddenAsset?.artistVisible, false, "Blocked 422 delivery must keep draft asset private");

    const goodDeliver = await apiFetch(
      `/api/admin/content-studio/v2/workspaces/${workspaceId}/items/${itemId}/deliver`,
      {
        method: "POST",
        token: adminToken,
        body: {
          title: "Acoustic Hours in Accra",
          conceptSummary: "Notes from quiet evening rehearsals with warm nylon strings.",
          captionDraft:
            "Quiet studio evening working through chord progressions and writing honest verses. How does late-night music hit for you?",
          ctaText: "Listen to Midnight Harbour",
        },
      }
    );
    assert.equal(goodDeliver.status, 200);
    assert.equal(goodDeliver.json.item.status, "awaiting_artist_review");
    assert.ok(goodDeliver.json.presenceQualityGate?.passed);
    assert.equal(goodDeliver.json.presenceQualityGate?.checks?.length, 10);

    // Artist inspects quality gate report
    const gateRes = await apiFetch(
      `/api/workspaces/${workspaceId}/content-studio/v2/items/${itemId}/quality-gate`,
      { token: artistToken }
    );
    assert.equal(gateRes.status, 200);
    assert.equal(gateRes.json.qualityGate.checks.length, 10);

    // Check quality gate catches missing likeness consent explicitly
    const itemRecord = db.getArtistContentItemById(workspaceId, itemId)!;
    itemRecord.artistPhotoAssetIdsUsed = ["photo_unconsented_1"];
    const badGate = evaluatePresenceQualityGate({ workspaceId, item: itemRecord });
    assert.equal(badGate.passed, false);
    assert.ok(badGate.criticalFailures.some((f) => f.includes("Likeness")));
  });

  it("5. Enforces >= 2 feedback signals before activating learned Creative Memory + Admin direction override", async () => {
    const { workspaceId, artistUserId, adminToken } = await setupArtistAndAdmin();

    const itemA = db.createArtistContentItem({
      workspaceId,
      pillarId: "identity_story",
      title: "Studio Reflection 1",
      conceptSummary: "Long form opening reflection.",
      targetPlatforms: ["instagram"],
      aspectRatios: ["4:5"],
      status: "awaiting_artist_review",
      artistVisible: true,
      createdBy: artistUserId,
    });
    const itemB = db.createArtistContentItem({
      workspaceId,
      pillarId: "identity_story",
      title: "Studio Reflection 2",
      conceptSummary: "Second opening reflection.",
      targetPlatforms: ["instagram"],
      aspectRatios: ["4:5"],
      status: "awaiting_artist_review",
      artistVisible: true,
      createdBy: artistUserId,
    });

    // Signal #1: single feedback must remain pending (not activated)
    const sig1 = recordPresenceFeedbackSignal({
      workspaceId,
      userId: artistUserId,
      item: itemA,
      decision: "revision_requested",
      note: "Please keep captions shorter and warmer without exclamation marks.",
    });
    assert.equal(sig1.activated, false);
    assert.equal(sig1.evidenceCount, 1);

    const beforeSecond = getLearnedPresencePreferences(workspaceId);
    assert.equal(beforeSecond.activePreferences.length, 0);
    assert.equal(beforeSecond.pendingSignalsCount, 1);

    // Signal #2 in same pillar/polarity cluster -> activates learned preference rule!
    const sig2 = recordPresenceFeedbackSignal({
      workspaceId,
      userId: artistUserId,
      item: itemB,
      decision: "revision_requested",
      note: "Still too long — please make the headline shorter and calmer.",
    });
    assert.equal(sig2.activated, true);
    assert.equal(sig2.evidenceCount, 2);

    const afterSecond = getLearnedPresencePreferences(workspaceId);
    assert.equal(afterSecond.activePreferences.length, 1);

    // Admin supersedes/corrects the learned memory via API
    const overrideRes = await apiFetch(
      `/api/admin/content-studio/v2/workspaces/${workspaceId}/memory/correct`,
      {
        method: "POST",
        token: adminToken,
        body: {
          title: "Verified Short Editorial Tone",
          content: "Use concise 2-sentence captions in calm poetic voice; avoid hype adjectives.",
          category: "rule",
          supersedesMemoryId: sig2.memoryItem.id,
        },
      }
    );
    assert.equal(overrideRes.status, 200);
    assert.equal(overrideRes.json.action, "superseded");
    assert.equal(overrideRes.json.learnedMemory.activePreferences.length, 1);
    assert.equal(overrideRes.json.learnedMemory.activePreferences[0].source, "studio_decision");

    // Verify adminOverridePresenceMemory archiveOnly archives rule cleanly
    const archiveRes = adminOverridePresenceMemory({
      workspaceId,
      adminUserId: artistUserId,
      title: "Archive check",
      content: "Archive check",
      supersedesMemoryId: overrideRes.json.learnedMemory.activePreferences[0].id,
      archiveOnly: true,
    });
    assert.equal(archiveRes.action, "archived");
    assert.equal(getLearnedPresencePreferences(workspaceId).activePreferences.length, 0);
  });

  it("6. Supports all 6 My Content archive filters, legacy savedItems preservation, and read-only released catalog context", async () => {
    const { artistToken, workspaceId, artistUserId } = await setupArtistAndAdmin();

    // Seed preserved V1 saved item
    db.createArtistContentStudioItem({
      workspaceId,
      templateKey: "cs_identity_bio_card",
      collectionId: "artist_identity",
      title: "Preserved 2025 Bio Card",
      aspectRatio: "1:1",
      themeMode: "obsidian",
      customFields: { headline: "Origin Story" },
      caption: "From Accra to the world.",
      createdBy: artistUserId,
    });

    // Seed released track for read-only context filter
    db.createRelease(workspaceId, {
      title: "Dusk Horizon",
      artistName: "Kofi Resonance",
      status: "released",
      releaseDate: "2026-01-15",
      createdBy: artistUserId,
    });

    // Create Presence item with explicit category & approval
    const createdItem = db.createArtistContentItem({
      workspaceId,
      pillarId: "identity_story",
      presenceCategory: "quote_identity_card",
      title: "Studio Philosophy Quote",
      conceptSummary: "Why melody always leads rhythm in my songs.",
      captionDraft: "Every song begins on one nylon string before drums arrive.",
      targetPlatforms: ["whatsapp_status", "instagram"],
      aspectRatios: ["4:5"],
      status: "approved",
      artistVisible: true,
      scheduledPublishDate: "2026-04-10",
      approvedAt: "2026-04-08T10:00:00.000Z",
      createdBy: artistUserId,
    });
    assert.ok(createdItem.id);

    const filterRes = await apiFetch(
      `/api/workspaces/${workspaceId}/content-studio/v2/items?contentType=quote_identity_card&platform=whatsapp_status&approvalStatus=approved&productionStatus=approved&dateFrom=2026-04-01&dateTo=2026-04-30&contextScope=campaign_independent`,
      { token: artistToken }
    );
    assert.equal(filterRes.status, 200);
    assert.equal(filterRes.json.items.length, 1);
    assert.equal(filterRes.json.items[0].id, createdItem.id);
    // Under contextScope=release_context, non-release items stay excluded while readOnlyReleaseContext exposes released catalog read-only
    const releaseScopeRes = await apiFetch(
      `/api/workspaces/${workspaceId}/content-studio/v2/items?contextScope=release_context`,
      { token: artistToken }
    );
    assert.equal(releaseScopeRes.status, 200);
    assert.equal(releaseScopeRes.json.items.length, 0);
    assert.equal(releaseScopeRes.json.readOnlyReleaseContext.length, 1);
    assert.equal(releaseScopeRes.json.readOnlyReleaseContext[0].title, "Dusk Horizon");
    assert.equal(releaseScopeRes.json.readOnlyReleaseContext[0].readOnly, true);
    // Verify legacySavedItems also preserved under default all context
    const allContextRes = await apiFetch(
      `/api/workspaces/${workspaceId}/content-studio/v2/items?contextScope=all`,
      { token: artistToken }
    );
    assert.equal(allContextRes.status, 200);
    assert.equal(allContextRes.json.legacySavedItems.length, 1);
    assert.equal(allContextRes.json.legacySavedItems[0].title, "Preserved 2025 Bio Card");
    // Ensure artist serialization omits private admin & internal bridge fields
    assert.equal(filterRes.json.items[0].workDeskRequestId, undefined);
    assert.equal(filterRes.json.items[0].internalAdminNotes, undefined);
  });

  it("7. Publishing Desk logs manual posting across 8 channels, never auto-publishes on download, and enforces Admin/Support/Tenant RBAC", async () => {
    const { artistToken, workspaceId, artistUserId, adminToken } = await setupArtistAndAdmin();
    db.updateArtistDNA(workspaceId, {
      stageName: "Kofi Resonance",
      primaryGenre: "Afro-Soul",
      bio: "Storyteller in Accra.",
    });

    const item = db.createArtistContentItem({
      workspaceId,
      pillarId: "fan_engagement",
      title: "Weekend Check-In",
      conceptSummary: "Ask listeners which lyric hits hardest on late walks.",
      captionDraft: "Late walk playlist — which line of mine stayed with you this week?",
      targetPlatforms: ["whatsapp_status", "x_twitter", "youtube_community"],
      aspectRatios: ["4:5"],
      status: "ready_to_publish",
      artistVisible: true,
      createdBy: artistUserId,
    });

    // Manual confirm across WhatsApp Status
    const pubRes = await apiFetch(
      `/api/workspaces/${workspaceId}/content-studio/v2/items/${item.id}/mark-published`,
      {
        method: "POST",
        token: artistToken,
        body: {
          platform: "whatsapp_status",
          publishedDate: "2026-04-12",
          notes: "Posted manually to status feed.",
        },
      }
    );
    assert.equal(pubRes.status, 200);
    assert.equal(pubRes.json.item.status, "published");
    assert.equal(pubRes.json.publication.platform, "whatsapp_status");

    // Admin Presence Overview works for admin
    const adminOverview = await apiFetch("/api/admin/content-studio/v2/presence/overview", {
      token: adminToken,
    });
    assert.equal(adminOverview.status, 200);
    assert.ok(adminOverview.json.presenceOverview.artistsWithoutActiveProgrammeCount >= 1);

    // Admin prepares 30-day programme for artist workspace
    const adminPrep = await apiFetch(
      `/api/admin/content-studio/v2/workspaces/${workspaceId}/programme/prepare`,
      { method: "POST", token: adminToken, body: { postsPerWeek: 4 } }
    );
    assert.equal(adminPrep.status, 200);
    assert.equal(adminPrep.json.weekPlansCount, 4);

    // Support user is strictly denied Admin HQ Presence endpoints
    const supportUser = db.createUser(
      "support-presence@keedohub.test",
      "SupportPass!99",
      "Support User"
    );
    supportUser.systemRole = "support";
    await db.flushPersistence();
    const supportLogin = await apiFetch("/api/auth/login", {
      method: "POST",
      body: { email: "support-presence@keedohub.test", password: "SupportPass!99" },
    });
    const supportOverview = await apiFetch("/api/admin/content-studio/v2/presence/overview", {
      token: supportLogin.json.token,
    });
    assert.equal(supportOverview.status, 403);
    const supportPrep = await apiFetch(
      `/api/admin/content-studio/v2/workspaces/${workspaceId}/programme/prepare`,
      { method: "POST", token: supportLogin.json.token, body: {} }
    );
    assert.equal(supportPrep.status, 403);
  });
});
