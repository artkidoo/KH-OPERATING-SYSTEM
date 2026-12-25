import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import type { AddressInfo } from "node:net";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-acs-v2-p4-"));
const tempDbPath = path.join(tempDir, "acs_v2_p4_db.json");
const tempArtDir = path.join(tempDir, "private_artwork");
fs.mkdirSync(tempDir, { recursive: true });
fs.mkdirSync(tempArtDir, { recursive: true });

process.env.NODE_ENV = "test";
process.env.ALLOW_DEMO_MODE = "false";
process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;
process.env.KEEDOHUB_ARTWORK_STUDIO_DIR = tempArtDir;
process.env.KEEDOHUB_AUDIO_SIGNING_SECRET = "acs_v2_phase4_secret_0123456789abcdef";
process.env.ADMIN_BOOTSTRAP_EMAIL = "ops-admin-acsv2-p4@keedohub.test";
process.env.ADMIN_BOOTSTRAP_PASSWORD = "AcsV2Phase4AdminPassword!99";
process.env.AUTH_RATE_LIMIT_PER_MIN = "2000";
delete process.env.GEMINI_API_KEY;

let db: typeof import("../server/db").db;
let JsonStore: typeof import("../server/db/persistence").JsonStore;
let setActiveStore: typeof import("../server/db/persistence").setActiveStore;
let resetRateLimitBuckets: typeof import("../server/security/guards").resetRateLimitBuckets;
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
  if (options.token) headers["Authorization"] = `Bearer ${options.token}`;
  const res = await fetch(`${baseUrl}${route}`, {
    method: options.method || "GET",
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const ct = res.headers.get("content-type") || "";
  if (ct.startsWith("image/")) {
    const ab = await res.arrayBuffer();
    return { status: res.status, headers: res.headers, buffer: Buffer.from(ab), json: null as any, text: "" };
  }
  const text = await res.text();
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: res.status, headers: res.headers, text, json, buffer: null as Buffer | null };
}

async function resetDb() {
  if (fs.existsSync(tempDbPath)) fs.unlinkSync(tempDbPath);
  setActiveStore(new JsonStore(tempDbPath));
  await db.reloadFromActiveStore();
  resetRateLimitBuckets();
}

async function setupActors() {
  const signupA = await apiFetch("/api/auth/signup", {
    method: "POST",
    body: {
      email: "artist-a-p4@keedohub.test",
      password: "ValidPassword!2026",
      fullName: "Ama Serwaa",
      identityType: "artist",
      workspaceName: "Ama Serwaa Collective",
    },
  });
  assert.equal(signupA.status, 201);
  const tokenA = signupA.json.token as string;
  const wsA = signupA.json.workspaces[0].id as string;

  const signupB = await apiFetch("/api/auth/signup", {
    method: "POST",
    body: {
      email: "artist-b-p4@keedohub.test",
      password: "ValidPassword!2026",
      fullName: "Artist Two",
      identityType: "artist",
      workspaceName: "Studio Two",
    },
  });
  assert.equal(signupB.status, 201);
  const tokenB = signupB.json.token as string;

  const adminLogin = await apiFetch("/api/auth/login", {
    method: "POST",
    body: {
      email: process.env.ADMIN_BOOTSTRAP_EMAIL,
      password: process.env.ADMIN_BOOTSTRAP_PASSWORD,
    },
  });
  assert.equal(adminLogin.status, 200);
  const adminToken = adminLogin.json.token as string;

  const supportUser = db.createUser("support-p4@keedohub.test", "SupportPassword!99", "Support Agent");
  supportUser.systemRole = "support";
  await db.flushPersistence();
  const supportLogin = await apiFetch("/api/auth/login", {
    method: "POST",
    body: { email: "support-p4@keedohub.test", password: "SupportPassword!99" },
  });
  assert.equal(supportLogin.status, 200);
  const supportToken = supportLogin.json.token as string;

  db.updateArtistDNA(wsA, {
    artistName: "Ama Serwaa",
    primaryGenre: "Afro-Soul",
    subgenres: ["Highlife", "Neo-Soul"],
    location: "Accra, Ghana",
    bio: "Ama Serwaa writes acoustic soul rooted in warm brass, late-night studio diaries, and intimate storytelling.",
    moodKeywords: ["warm", "soulful", "acoustic", "intimate"],
    catalogTracks: [
      { id: "tr_1", title: "Midnight Palm", year: "2024", isFeatured: true },
      { id: "tr_2", title: "Osu Breeze", year: "2025" },
    ],
  });
  await db.flushPersistence();

  return { tokenA, wsA, tokenB, adminToken, supportToken };
}

async function createAndDeliverItem(params: {
  tokenA: string;
  wsA: string;
  adminToken: string;
  title?: string;
  pillarId?: string;
  platform?: string;
  ratio?: "4:5" | "1:1" | "9:16";
  scheduledPublishDate?: string;
}) {
  const reqRes = await apiFetch(`/api/workspaces/${params.wsA}/content-studio/v2/requests`, {
    method: "POST",
    token: params.tokenA,
    body: {
      artistPrompt:
        params.title ||
        "Help me share the acoustic story behind Midnight Palm and invite listeners to reply with what lyric stayed with them.",
      goal: "spotlight_catalog",
      pillarId: params.pillarId || "catalog_discovery",
      targetPlatforms: [params.platform || "instagram"],
      preferredAspectRatios: [params.ratio || "4:5"],
      desiredPublishDate: params.scheduledPublishDate || "2026-12-28",
    },
  });
  assert.equal(reqRes.status, 201, `Request failed: ${reqRes.text}`);
  const reqId = reqRes.json.request.id as string;

  const startRes = await apiFetch(
    `/api/admin/content-studio/v2/workspaces/${params.wsA}/requests/${reqId}/start-production`,
    { method: "POST", token: params.adminToken, body: {} }
  );
  assert.ok(startRes.status === 200 || startRes.status === 201, `Start production failed: ${startRes.text}`);
  const itemId = startRes.json.item.id as string;

  const prodRes = await apiFetch(
    `/api/admin/content-studio/v2/workspaces/${params.wsA}/items/${itemId}/produce`,
    {
      method: "POST",
      token: params.adminToken,
      body: {
        mode: "smart_direction",
        visualFamily: "editorial_luxury",
        aspectRatio: params.ratio || "4:5",
      },
    }
  );
  assert.equal(prodRes.status, 200, `Produce failed: ${prodRes.text}`);

  const deliverRes = await apiFetch(
    `/api/admin/content-studio/v2/workspaces/${params.wsA}/items/${itemId}/deliver`,
    {
      method: "POST",
      token: params.adminToken,
      body: {
        title: params.title || "Midnight Palm — Acoustic Session Notes",
        captionDraft:
          "Before Midnight Palm ever left the room, it lived on a voice memo recorded after rain in Accra. Listen back tonight and tell us which verse still hits home.",
        ctaText: "Listen back & reply with your favorite line",
        hashtags: ["AmaSerwaa", "AfroSoul", "MidnightPalm", "LiveSessions", "AccraMusic"],
      },
    }
  );
  assert.equal(deliverRes.status, 200, `Deliver failed: ${deliverRes.text}`);
  return { reqId, itemId, assetId: prodRes.json.asset.id as string };
}

describe("Artist Content Studio 2.0 — Phase 4: My Content Library & Social Publishing Workflow", () => {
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
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  beforeEach(async () => {
    await resetDb();
  });

  it("1 & 2. Lists delivered items and saved ideas with full Content Details and persists across reload & re-login", async () => {
    const { tokenA, wsA, adminToken } = await setupActors();
    const { itemId } = await createAndDeliverItem({ tokenA, wsA, adminToken });

    // Artist saves an Idea directly into the library
    const ideaRes = await apiFetch(`/api/workspaces/${wsA}/content-studio/v2/items`, {
      method: "POST",
      token: tokenA,
      body: {
        title: "Voice Memo Studio Snippet",
        pillarId: "identity_story",
        conceptSummary: "Share a raw 15-second studio clip explaining the chord progression.",
        captionDraft: "Late night chords before the horns came in.",
        ctaText: "Would you keep the acoustic version?",
        targetPlatforms: ["instagram", "tiktok"],
        scheduledPublishDate: "2026-12-30",
      },
    });
    assert.equal(ideaRes.status, 201, ideaRes.text);
    assert.equal(ideaRes.json.item.status, "idea");
    const ideaId = ideaRes.json.item.id as string;

    // Fetch library + filter by status/pillar/platform/search
    const libRes = await apiFetch(`/api/workspaces/${wsA}/content-studio/v2/items`, { token: tokenA });
    assert.equal(libRes.status, 200);
    assert.equal(libRes.json.totalItemsCount, 2);
    assert.ok(libRes.json.insights);
    assert.ok(libRes.json.publishingReadiness);

    const deliveredItem = libRes.json.items.find((i: any) => i.id === itemId);
    assert.ok(deliveredItem);
    assert.equal(deliveredItem.pillarLabel, "Catalog Discovery");
    assert.equal(deliveredItem.visualFamilyLabel, "Editorial Luxury");
    assert.ok(deliveredItem.sourceRequest);
    assert.ok(deliveredItem.creativeBrief);
    assert.equal(deliveredItem.internalAdminNotes, undefined);
    assert.equal(deliveredItem.internalProductionRationale, undefined);

    const pillarFiltered = await apiFetch(
      `/api/workspaces/${wsA}/content-studio/v2/items?pillarId=identity_story&q=Voice`,
      { token: tokenA }
    );
    assert.equal(pillarFiltered.status, 200);
    assert.equal(pillarFiltered.json.filteredCount, 1);
    assert.equal(pillarFiltered.json.items[0].id, ideaId);

    // Verify sorting modes (?sort=title_asc / scheduled_asc / updated_asc / updated_desc)
    const sortTitleRes = await apiFetch(
      `/api/workspaces/${wsA}/content-studio/v2/items?sort=title_asc`,
      { token: tokenA }
    );
    assert.equal(sortTitleRes.status, 200);
    assert.equal(sortTitleRes.json.items[0].id, itemId); // "Midnight..." comes before "Voice..."
    const sortSchedRes = await apiFetch(
      `/api/workspaces/${wsA}/content-studio/v2/items?sort=scheduled_asc`,
      { token: tokenA }
    );
    assert.equal(sortSchedRes.status, 200);
    assert.equal(sortSchedRes.json.items[0].id, itemId); // 2026-12-28 comes before 2026-12-30

    // Full Content Details endpoint + all 8 platform destinations (including "other")
    const detailRes = await apiFetch(
      `/api/workspaces/${wsA}/content-studio/v2/items/${itemId}`,
      { token: tokenA }
    );
    assert.equal(detailRes.status, 200);
    assert.equal(detailRes.json.item.id, itemId);
    assert.equal(Object.keys(detailRes.json.item.platformPackages).length, 8);
    assert.ok(detailRes.json.item.platformPackages.other);

    const otherPrep = await apiFetch(
      `/api/workspaces/${wsA}/content-studio/v2/items/${itemId}/validate-platform`,
      { method: "POST", token: tokenA, body: { platform: "other" } }
    );
    assert.equal(otherPrep.status, 200);
    assert.equal(otherPrep.json.validation.package.platform, "other");
    assert.equal(otherPrep.json.validation.package.label, "Other Channel");

    // Simulate reload + re-login
    await db.reloadFromActiveStore();
    const reLogin = await apiFetch("/api/auth/login", {
      method: "POST",
      body: { email: "artist-a-p4@keedohub.test", password: "ValidPassword!2026" },
    });
    assert.equal(reLogin.status, 200);
    const libAfterReload = await apiFetch(`/api/workspaces/${wsA}/content-studio/v2/items`, {
      token: reLogin.json.token,
    });
    assert.equal(libAfterReload.status, 200);
    assert.equal(libAfterReload.json.totalItemsCount, 2);
  });

  it("3. Enforces cross-artist tenant isolation, hides private WIP drafts, enforces viewer read-only, and blocks support from Admin HQ", async () => {
    const { tokenA, wsA, tokenB, adminToken, supportToken } = await setupActors();
    const { itemId } = await createAndDeliverItem({ tokenA, wsA, adminToken });

    // Create a private WIP draft in wsA (not yet delivered)
    const wipReq = await apiFetch(`/api/workspaces/${wsA}/content-studio/v2/requests`, {
      method: "POST",
      token: tokenA,
      body: { artistPrompt: "Private WIP studio piece", goal: "share_story", pillarId: "identity_story" },
    });
    assert.equal(wipReq.status, 201, wipReq.text);
    const wipStart = await apiFetch(
      `/api/admin/content-studio/v2/workspaces/${wsA}/requests/${wipReq.json.request.id}/start-production`,
      { method: "POST", token: adminToken, body: {} }
    );
    assert.ok(wipStart.status === 200 || wipStart.status === 201);
    const wipId = wipStart.json.item.id as string;

    // Artist A cannot inspect private WIP via details endpoint while artistVisible is false
    const artistDetailWip = await apiFetch(`/api/workspaces/${wsA}/content-studio/v2/items/${wipId}`, {
      token: tokenA,
    });
    assert.equal(artistDetailWip.status, 404);

    // Artist B cannot access Artist A's library, details, status, or insights
    const bList = await apiFetch(`/api/workspaces/${wsA}/content-studio/v2/items`, { token: tokenB });
    assert.equal(bList.status, 403);
    const bDetail = await apiFetch(`/api/workspaces/${wsA}/content-studio/v2/items/${itemId}`, { token: tokenB });
    assert.equal(bDetail.status, 403);
    const bIdea = await apiFetch(`/api/workspaces/${wsA}/content-studio/v2/items`, {
      method: "POST",
      token: tokenB,
      body: { title: "Hijack" },
    });
    assert.equal(bIdea.status, 403);
    const bStatus = await apiFetch(`/api/workspaces/${wsA}/content-studio/v2/items/${itemId}/status`, {
      method: "PATCH",
      token: tokenB,
      body: { status: "archived" },
    });
    assert.equal(bStatus.status, 403);
    const bInsights = await apiFetch(`/api/workspaces/${wsA}/content-studio/v2/insights`, { token: tokenB });
    assert.equal(bInsights.status, 403);

    // Viewer membership in wsA is strictly blocked from Phase 4 mutations
    const viewerUser = db.createUser("viewer-p4@keedohub.test", "ViewerPass!2026", "Viewer");
    db.addWorkspaceMember(wsA, {
      userId: viewerUser.id,
      email: "viewer-p4@keedohub.test",
      name: "Viewer",
      role: "client",
      status: "active",
    });
    await db.flushPersistence();
    const viewerLogin = await apiFetch("/api/auth/login", {
      method: "POST",
      body: { email: "viewer-p4@keedohub.test", password: "ViewerPass!2026" },
    });
    const viewerIdea = await apiFetch(`/api/workspaces/${wsA}/content-studio/v2/items`, {
      method: "POST",
      token: viewerLogin.json.token,
      body: { title: "Viewer Attempt" },
    });
    assert.equal(viewerIdea.status, 403);

    // Support user cannot access Admin HQ Phase 4 endpoints
    const supportOverview = await apiFetch("/api/admin/content-studio/v2/overview", { token: supportToken });
    assert.equal(supportOverview.status, 403);
    const supportWs = await apiFetch(`/api/admin/content-studio/v2/workspaces/${wsA}`, { token: supportToken });
    assert.equal(supportWs.status, 403);
  });

  it("4 & 5. Enforces lifecycle status transitions, preserves revision & approval history, and blocks shortcut publish transitions", async () => {
    const { tokenA, wsA, adminToken } = await setupActors();
    const { itemId } = await createAndDeliverItem({ tokenA, wsA, adminToken });

    // Create standalone idea and verify invalid direct jumps fail
    const ideaRes = await apiFetch(`/api/workspaces/${wsA}/content-studio/v2/items`, {
      method: "POST",
      token: tokenA,
      body: { title: "Acoustic Story Note" },
    });
    const ideaId = ideaRes.json.item.id as string;

    const badJump = await apiFetch(`/api/workspaces/${wsA}/content-studio/v2/items/${ideaId}/status`, {
      method: "PATCH",
      token: tokenA,
      body: { status: "ready_to_publish" },
    });
    assert.equal(badJump.status, 409);
    assert.equal(badJump.json.code, "INVALID_CONTENT_STATUS_TRANSITION");

    // Cannot bypass explicit mark-published via PATCH /status
    const shortcutPub = await apiFetch(`/api/workspaces/${wsA}/content-studio/v2/items/${itemId}/status`, {
      method: "PATCH",
      token: tokenA,
      body: { status: "published" },
    });
    assert.equal(shortcutPub.status, 400);
    assert.equal(shortcutPub.json.code, "EXPLICIT_PUBLICATION_CONFIRMATION_REQUIRED");

    // Request revision via /review, re-deliver, then approve
    const revRes = await apiFetch(`/api/workspaces/${wsA}/content-studio/v2/items/${itemId}/review`, {
      method: "POST",
      token: tokenA,
      body: { decision: "revision_requested", note: "Make the opening hook slightly warmer." },
    });
    assert.equal(revRes.status, 200, revRes.text);
    assert.equal(revRes.json.item.status, "revision_requested");

    await apiFetch(`/api/admin/content-studio/v2/workspaces/${wsA}/items/${itemId}/deliver`, {
      method: "POST",
      token: adminToken,
      body: { captionDraft: "Recorded after rain in Accra — which line of Midnight Palm lives with you?" },
    });

    const approveRes = await apiFetch(`/api/workspaces/${wsA}/content-studio/v2/items/${itemId}/review`, {
      method: "POST",
      token: tokenA,
      body: { decision: "approved", note: "Ready for weekend posting." },
    });
    assert.equal(approveRes.status, 200, approveRes.text);
    assert.equal(approveRes.json.item.status, "approved");

    // Valid transition approved -> ready_to_publish -> archived -> idea
    const toReady = await apiFetch(`/api/workspaces/${wsA}/content-studio/v2/items/${itemId}/status`, {
      method: "PATCH",
      token: tokenA,
      body: { status: "ready_to_publish" },
    });
    assert.equal(toReady.status, 200);
    assert.equal(toReady.json.item.status, "ready_to_publish");

    const toArchive = await apiFetch(`/api/workspaces/${wsA}/content-studio/v2/items/${itemId}/status`, {
      method: "PATCH",
      token: tokenA,
      body: { status: "archived" },
    });
    assert.equal(toArchive.status, 200);
    assert.equal(toArchive.json.item.status, "archived");

    const restoreIdea = await apiFetch(`/api/workspaces/${wsA}/content-studio/v2/items/${itemId}/status`, {
      method: "PATCH",
      token: tokenA,
      body: { status: "idea" },
    });
    assert.equal(restoreIdea.status, 200);
    assert.equal(restoreIdea.json.item.status, "idea");

    // Confirm both revisions and approvals remained stored in details
    const detail = await apiFetch(`/api/workspaces/${wsA}/content-studio/v2/items/${itemId}`, { token: tokenA });
    assert.equal(detail.status, 200);
    assert.equal(detail.json.item.revisions.length, 1);
    assert.equal(detail.json.item.revisions[0].status, "addressed");
    assert.equal(detail.json.item.approvals.length, 2);
    assert.ok(detail.json.item.approvals.some((a: any) => a.decision === "revision_requested"));
    assert.ok(detail.json.item.approvals.some((a: any) => a.decision === "approved"));
  });

  it("6 & 7. Verifies actual rendered aspect ratios honestly and prepares tailored platform-specific captions & constraints", async () => {
    const { tokenA, wsA, adminToken } = await setupActors();
    // Deliver ONLY 4:5 portrait initially
    const { itemId } = await createAndDeliverItem({ tokenA, wsA, adminToken, ratio: "4:5" });

    // Instagram prefers 4:5 -> ideal format available
    const igPrep = await apiFetch(
      `/api/workspaces/${wsA}/content-studio/v2/items/${itemId}/validate-platform`,
      { method: "POST", token: tokenA, body: { platform: "instagram" } }
    );
    assert.equal(igPrep.status, 200);
    const igPkg = igPrep.json.validation.package;
    assert.deepEqual(igPkg.availableRatios, ["4:5"]);
    assert.equal(igPkg.hasIdealFormat, true);
    assert.equal(igPkg.missingFormatNotice, null);

    // WhatsApp Status prefers 9:16 -> honestly reports missing 9:16 until rendered
    const waPrepBefore = await apiFetch(
      `/api/workspaces/${wsA}/content-studio/v2/items/${itemId}/validate-platform`,
      { method: "POST", token: tokenA, body: { platform: "whatsapp_status" } }
    );
    assert.equal(waPrepBefore.status, 200);
    const waBeforePkg = waPrepBefore.json.validation.package;
    assert.equal(waBeforePkg.hasIdealFormat, false);
    assert.match(waBeforePkg.missingFormatNotice, /9:16/);
    assert.ok(waBeforePkg.fullPostText.length <= 220);
    assert.equal(waBeforePkg.preparedHashtags.length, 0);

    // X (Twitter) respects 280-char hard limit and differs from Instagram fullPostText
    const xPrep = await apiFetch(
      `/api/workspaces/${wsA}/content-studio/v2/items/${itemId}/validate-platform`,
      { method: "POST", token: tokenA, body: { platform: "x_twitter" } }
    );
    assert.equal(xPrep.status, 200);
    const xPkg = xPrep.json.validation.package;
    assert.ok(xPkg.fullPostText.length <= 280);
    assert.notEqual(xPkg.fullPostText, igPkg.fullPostText);

    // Facebook Page, Facebook Profile, YouTube Community each produce distinct tailored formatting
    const fbPage = await apiFetch(
      `/api/workspaces/${wsA}/content-studio/v2/items/${itemId}/validate-platform`,
      { method: "POST", token: tokenA, body: { platform: "facebook_page" } }
    );
    const fbProfile = await apiFetch(
      `/api/workspaces/${wsA}/content-studio/v2/items/${itemId}/validate-platform`,
      { method: "POST", token: tokenA, body: { platform: "facebook_profile" } }
    );
    const ytComm = await apiFetch(
      `/api/workspaces/${wsA}/content-studio/v2/items/${itemId}/validate-platform`,
      { method: "POST", token: tokenA, body: { platform: "youtube_community" } }
    );
    assert.notEqual(
      fbPage.json.validation.package.fullPostText,
      fbProfile.json.validation.package.fullPostText
    );
    assert.notEqual(
      ytComm.json.validation.package.fullPostText,
      igPkg.fullPostText
    );

    // Now produce and deliver 9:16 asset -> WhatsApp Status package updates to hasIdealFormat: true
    await apiFetch(`/api/admin/content-studio/v2/workspaces/${wsA}/items/${itemId}/produce`, {
      method: "POST",
      token: adminToken,
      body: { mode: "smart_direction", visualFamily: "editorial_luxury", aspectRatio: "9:16" },
    });
    await apiFetch(`/api/admin/content-studio/v2/workspaces/${wsA}/items/${itemId}/deliver`, {
      method: "POST",
      token: adminToken,
      body: {},
    });

    const waPrepAfter = await apiFetch(
      `/api/workspaces/${wsA}/content-studio/v2/items/${itemId}/validate-platform`,
      { method: "POST", token: tokenA, body: { platform: "whatsapp_status" } }
    );
    assert.equal(waPrepAfter.status, 200);
    const waAfterPkg = waPrepAfter.json.validation.package;
    assert.equal(waAfterPkg.hasIdealFormat, true);
    assert.ok(waAfterPkg.availableRatios.includes("9:16"));
  });

  it("8 & 9. Keeps download separate from publishing, blocks publishing unapproved items, and validates explicit publication URLs", async () => {
    const { tokenA, wsA, adminToken } = await setupActors();
    const { itemId, assetId } = await createAndDeliverItem({ tokenA, wsA, adminToken });

    // Downloading the PNG asset NEVER auto-publishes the item
    const downloadRes = await apiFetch(
      `/api/workspaces/${wsA}/content-studio/v2/assets/${assetId}/file?download=1`,
      { token: tokenA }
    );
    assert.equal(downloadRes.status, 200);
    assert.ok(downloadRes.buffer && downloadRes.buffer.length > 500);

    const checkAfterDl = await apiFetch(`/api/workspaces/${wsA}/content-studio/v2/items/${itemId}`, {
      token: tokenA,
    });
    assert.equal(checkAfterDl.json.item.status, "awaiting_artist_review");
    assert.equal(checkAfterDl.json.item.publications.length, 0);

    // Cannot mark published while still awaiting_artist_review
    const unapprovedPub = await apiFetch(
      `/api/workspaces/${wsA}/content-studio/v2/items/${itemId}/mark-published`,
      {
        method: "POST",
        token: tokenA,
        body: { platform: "instagram", publishedDate: "2026-12-24" },
      }
    );
    assert.equal(unapprovedPub.status, 409);
    assert.equal(unapprovedPub.json.code, "APPROVAL_REQUIRED_BEFORE_PUBLISH");

    // Approve first via /review
    const appRes = await apiFetch(`/api/workspaces/${wsA}/content-studio/v2/items/${itemId}/review`, {
      method: "POST",
      token: tokenA,
      body: { decision: "approved" },
    });
    assert.equal(appRes.status, 200);

    // Reject javascript: postUrl
    const badUrlPub = await apiFetch(
      `/api/workspaces/${wsA}/content-studio/v2/items/${itemId}/mark-published`,
      {
        method: "POST",
        token: tokenA,
        body: { platform: "instagram", postUrl: "javascript:alert(1)" },
      }
    );
    assert.equal(badUrlPub.status, 400);

    // Explicit manual mark-published succeeds across multiple platforms
    const pubIg = await apiFetch(
      `/api/workspaces/${wsA}/content-studio/v2/items/${itemId}/mark-published`,
      {
        method: "POST",
        token: tokenA,
        body: {
          platform: "instagram",
          assetId,
          publishedDate: "2026-12-24",
          postUrl: "https://www.instagram.com/p/C123456/",
          notes: "Posted at 6pm Accra time.",
        },
      }
    );
    assert.equal(pubIg.status, 200);
    assert.equal(pubIg.json.item.status, "published");
    assert.equal(pubIg.json.publication.platform, "instagram");
    assert.equal(pubIg.json.publication.aspectRatio, "4:5");

    const pubWa = await apiFetch(
      `/api/workspaces/${wsA}/content-studio/v2/items/${itemId}/mark-published`,
      {
        method: "POST",
        token: tokenA,
        body: {
          platform: "whatsapp_status",
          publishedDate: "2026-12-24",
          notes: "Shared vertical crop to close circle.",
        },
      }
    );
    assert.equal(pubWa.status, 200);
    assert.equal(pubWa.json.item.publications.length, 2);
  });

  it("10 & 11. Computes accurate workflow consistency insights with zero fake external social analytics and honest OAuth readiness", async () => {
    const { tokenA, wsA, adminToken } = await setupActors();
    const todayIso = new Date().toISOString().slice(0, 10);

    // Item 1: published
    const item1 = await createAndDeliverItem({
      tokenA,
      wsA,
      adminToken,
      title: "Midnight Palm Story",
      pillarId: "catalog_discovery",
      platform: "instagram",
      scheduledPublishDate: todayIso,
    });
    await apiFetch(`/api/workspaces/${wsA}/content-studio/v2/items/${item1.itemId}/review`, {
      method: "POST",
      token: tokenA,
      body: { decision: "approved" },
    });
    await apiFetch(`/api/workspaces/${wsA}/content-studio/v2/items/${item1.itemId}/mark-published`, {
      method: "POST",
      token: tokenA,
      body: { platform: "instagram", publishedDate: todayIso },
    });

    // Item 2: approved, unpublished
    const item2 = await createAndDeliverItem({
      tokenA,
      wsA,
      adminToken,
      title: "Studio Brass Notes",
      pillarId: "fan_engagement",
      platform: "tiktok",
      scheduledPublishDate: "2026-12-27",
    });
    await apiFetch(`/api/workspaces/${wsA}/content-studio/v2/items/${item2.itemId}/review`, {
      method: "POST",
      token: tokenA,
      body: { decision: "approved" },
    });

    // Item 3: awaiting review
    await createAndDeliverItem({
      tokenA,
      wsA,
      adminToken,
      title: "Accra Acoustic Reflection",
      pillarId: "identity_story",
      platform: "facebook_page",
      scheduledPublishDate: "2026-12-29",
    });

    const insightsRes = await apiFetch(`/api/workspaces/${wsA}/content-studio/v2/insights`, { token: tokenA });
    assert.equal(insightsRes.status, 200);
    const ins = insightsRes.json.insights;
    assert.equal(ins.totalContentProduced, 3);
    assert.equal(ins.publishedCount, 1);
    assert.equal(ins.approvedCount, 2); // 1 published + 1 unpublished approved
    assert.equal(ins.unpublishedApprovedCount, 1);
    assert.equal(ins.outstandingApprovalsCount, 1);
    assert.equal(ins.weeklyPostingConsistency.postsLast30Days, 1);
    assert.equal(ins.weeklyPostingConsistency.recentWeeks.length, 8);
    assert.equal(ins.dataTruthGuarantee.internalWorkflowMetricsOnly, true);
    assert.equal(ins.dataTruthGuarantee.externalEngagementAvailable, false);
    assert.equal(ins.dataTruthGuarantee.connectedAccountsCount, 0);

    // OAuth readiness is strictly informational and never fakes connected accounts
    const readiness = insightsRes.json.publishingReadiness;
    assert.equal(readiness.manualPublishingPermanent, true);
    assert.equal(readiness.autoPublishAvailable, false);
    assert.equal(readiness.connectedAccounts.length, 0);
    assert.ok(readiness.connectors.some((c: any) => c.tokenStoragePolicy === "encrypted_at_rest_aes_256_gcm"));
  });

  it("12. Gives full admins visibility into deliveries, approvals, published confirmations, and consistency in Admin HQ", async () => {
    const { tokenA, wsA, adminToken } = await setupActors();
    const { itemId } = await createAndDeliverItem({ tokenA, wsA, adminToken });

    await apiFetch(`/api/workspaces/${wsA}/content-studio/v2/items/${itemId}/review`, {
      method: "POST",
      token: tokenA,
      body: { decision: "approved", note: "Looks crisp." },
    });
    await apiFetch(`/api/workspaces/${wsA}/content-studio/v2/items/${itemId}/mark-published`, {
      method: "POST",
      token: tokenA,
      body: { platform: "instagram", publishedDate: "2026-12-24", notes: "Main feed" },
    });

    // Also add one standalone idea to verify totals reconcile across all 8 lifecycle states
    await apiFetch(`/api/workspaces/${wsA}/content-studio/v2/items`, {
      method: "POST",
      token: tokenA,
      body: { title: "Reconcile Check Idea" },
    });

    const overviewRes = await apiFetch("/api/admin/content-studio/v2/overview", { token: adminToken });
    assert.equal(overviewRes.status, 200);
    assert.equal(overviewRes.json.readiness.phase, "phase_4_library_publishing");
    const t = overviewRes.json.totals;
    assert.equal(t.published, 1);
    assert.equal(t.ideas, 1);
    assert.equal(
      t.ideas +
        t.inProduction +
        t.awaitingArtistReview +
        t.revisionRequested +
        t.approved +
        t.readyToPublish +
        t.published +
        t.archived,
      t.items
    );
    assert.equal(t.totalPublications, 1);
    assert.equal(overviewRes.json.recentApprovals.length, 1);
    assert.equal(overviewRes.json.recentPublications.length, 1);

    const wsAdminRes = await apiFetch(`/api/admin/content-studio/v2/workspaces/${wsA}`, {
      token: adminToken,
    });
    assert.equal(wsAdminRes.status, 200);
    assert.equal(wsAdminRes.json.approvals.length, 1);
    assert.equal(wsAdminRes.json.publications.length, 1);
    assert.equal(wsAdminRes.json.workflowInsights.publishedCount, 1);
  });

  it("13. Preserves Release Campaign Kit isolation across all Phase 4 routes", async () => {
    const { tokenA, wsA, adminToken } = await setupActors();
    const { itemId } = await createAndDeliverItem({ tokenA, wsA, adminToken });

    const ideaLinkAttempt = await apiFetch(`/api/workspaces/${wsA}/content-studio/v2/items`, {
      method: "POST",
      token: tokenA,
      body: { title: "Album Campaign Cover", releaseId: "rel_secret_123" },
    });
    assert.equal(ideaLinkAttempt.status, 400);
    assert.equal(ideaLinkAttempt.json.code, "CONTENT_STUDIO_RELEASE_LINK_FORBIDDEN");

    const statusLinkAttempt = await apiFetch(
      `/api/workspaces/${wsA}/content-studio/v2/items/${itemId}/status`,
      {
        method: "PATCH",
        token: tokenA,
        body: { status: "archived", campaignId: "camp_999" },
      }
    );
    assert.equal(statusLinkAttempt.status, 400);
    assert.equal(statusLinkAttempt.json.code, "CONTENT_STUDIO_RELEASE_LINK_FORBIDDEN");

    await apiFetch(`/api/workspaces/${wsA}/content-studio/v2/items/${itemId}/review`, {
      method: "POST",
      token: tokenA,
      body: { decision: "approved" },
    });
    const publishLinkAttempt = await apiFetch(
      `/api/workspaces/${wsA}/content-studio/v2/items/${itemId}/mark-published`,
      {
        method: "POST",
        token: tokenA,
        body: { platform: "instagram", releaseAssetKey: "cover_final" },
      }
    );
    assert.equal(publishLinkAttempt.status, 400);
    assert.equal(publishLinkAttempt.json.code, "CONTENT_STUDIO_RELEASE_LINK_FORBIDDEN");
  });
});
