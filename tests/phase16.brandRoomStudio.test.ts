import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type http from "node:http";
import type { AddressInfo } from "node:net";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-phase16-"));
const tempDbPath = path.join(tempDir, "phase16_db.json");
const tempAudioDir = path.join(tempDir, "private_audio");
fs.mkdirSync(tempAudioDir, { recursive: true });

process.env.NODE_ENV = "test";
process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;
process.env.KEEDOHUB_PRIVATE_AUDIO_DIR = tempAudioDir;
process.env.KEEDOHUB_AUDIO_SIGNING_SECRET = "phase16_test_audio_secret_0123456789abcdef";
process.env.ADMIN_BOOTSTRAP_EMAIL = "superadmin@keedohub.test";
process.env.ADMIN_BOOTSTRAP_PASSWORD = "Phase16SuperPassword!99";
process.env.AUTH_RATE_LIMIT_PER_MIN = "500";
delete process.env.GEMINI_API_KEY;

const { JsonStore, setActiveStore, resetActiveStore } = await import("../server/db/persistence");
const { db } = await import("../server/db");
const { createApiApp } = await import("../server/app");
const { notificationService } = await import("../server/notifications/notificationService");
const { resetRateLimitBuckets } = await import("../server/security/guards");
const {
  BRAND_ROOM_CURATED_PILLARS,
  BRAND_ROOM_INDUSTRIES,
  BRAND_ROOM_MOTION_DIRECTIONS,
  BRAND_ROOM_MOTION_PRESETS,
  generateWeeklyContentPlanRecommendations,
  getMondayOfWeek,
} = await import("../server/domain/brandRoomStudio");

let server: http.Server;
let baseUrl = "";

async function apiFetch(
  route: string,
  options: { method?: string; token?: string; body?: any } = {}
): Promise<{ status: number; json: any }> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (options.token) headers["Authorization"] = `Bearer ${options.token}`;
  const res = await fetch(`${baseUrl}${route}`, {
    method: options.method || "GET",
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  let json: any = null;
  try {
    json = await res.json();
  } catch {
    json = null;
  }
  return { status: res.status, json };
}

describe("Phase 16 — Brand Room Creative Studio: Planner, Motion Creative & Curated Governance", () => {
  let superToken = "";
  let adminToken = "";
  let supportToken = "";
  let artistToken = "";
  let artistWorkspaceId = "";
  let brandToken = "";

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
        email: "superadmin@keedohub.test",
        password: "Phase16SuperPassword!99",
      },
    });
    assert.equal(superLogin.status, 200);
    superToken = superLogin.json.token;

    const artistSignup = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "artist.p16@keedohub.test",
        password: "ArtistPassword!16",
        fullName: "Kola Tempo",
        identityType: "artist",
      },
    });
    assert.equal(artistSignup.status, 201);
    artistToken = artistSignup.json.token;
    artistWorkspaceId = artistSignup.json.workspaces[0].id;

    const brandSignup = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "brand.p16@keedohub.test",
        password: "BrandPassword!16",
        fullName: "Sade Ventures",
        identityType: "brand",
      },
    });
    assert.equal(brandSignup.status, 201);
    brandToken = brandSignup.json.token;

    const adminSignup = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "ops.admin.p16@keedohub.test",
        password: "OpsAdminPassword!16",
        fullName: "Brand Room Director",
        identityType: "brand",
      },
    });
    assert.equal(adminSignup.status, 201);

    const supportSignup = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "ops.support.p16@keedohub.test",
        password: "SupportPassword!16",
        fullName: "Brand Room Reviewer",
        identityType: "brand",
      },
    });
    assert.equal(supportSignup.status, 201);

    await apiFetch(`/api/admin/users/${adminSignup.json.user.id}/role`, {
      method: "POST",
      token: superToken,
      body: { systemRole: "admin" },
    });

    await apiFetch(`/api/admin/users/${supportSignup.json.user.id}/role`, {
      method: "POST",
      token: superToken,
      body: { systemRole: "support" },
    });

    const adminLogin = await apiFetch("/api/auth/login", {
      method: "POST",
      body: { email: "ops.admin.p16@keedohub.test", password: "OpsAdminPassword!16" },
    });
    adminToken = adminLogin.json.token;

    const supportLogin = await apiFetch("/api/auth/login", {
      method: "POST",
      body: { email: "ops.support.p16@keedohub.test", password: "SupportPassword!16" },
    });
    supportToken = supportLogin.json.token;
  });

  after(async () => {
    await notificationService.stopOutboxWorker();
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
    await db.shutdown().catch(() => undefined);
    resetActiveStore();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it("1. Domain Engine: deduplicates 6 curated pillars & generates distinct Mon-Sun recommendations per industry", () => {
    assert.equal(BRAND_ROOM_CURATED_PILLARS.length, 6);
    assert.equal(BRAND_ROOM_INDUSTRIES.length, 8);
    assert.equal(BRAND_ROOM_MOTION_PRESETS.length, 6);
    assert.equal(BRAND_ROOM_MOTION_DIRECTIONS.length, 6);

    assert.equal(getMondayOfWeek("2026-04-08"), "2026-04-06"); // Wednesday -> Monday

    const keedoWeek = generateWeeklyContentPlanRecommendations({
      industry: "keedohub_platform",
      weekStartDate: "2026-04-08",
    });
    const musicWeek = generateWeeklyContentPlanRecommendations({
      industry: "music_entertainment",
      weekStartDate: "2026-04-08",
    });
    const saasLinkedIn = generateWeeklyContentPlanRecommendations({
      industry: "tech_saas",
      weekStartDate: "2026-04-08",
      platformFocus: "LinkedIn",
    });

    assert.equal(keedoWeek.weekStartDate, "2026-04-06");
    assert.equal(keedoWeek.recommendations.length, 7);
    assert.equal(keedoWeek.recommendations[0].dayOfWeek, "Monday");
    assert.equal(keedoWeek.recommendations[6].dayOfWeek, "Sunday");
    assert.equal(keedoWeek.recommendations[6].dateIso, "2026-04-12");

    assert.notEqual(
      keedoWeek.recommendations[0].hookHeadline,
      musicWeek.recommendations[0].hookHeadline,
      "Different industries must produce genuinely tailored recommendations"
    );

    for (const rec of saasLinkedIn.recommendations) {
      assert.equal(rec.platform, "LinkedIn");
      assert.equal(rec.formatId, "linkedin_post");
    }
  });

  it("2. Serves Phase 16 Brand Room metadata & enforces strict RBAC across planner & motion routes", async () => {
    // Unauthenticated rejected (401)
    assert.equal((await apiFetch("/api/admin/brand-room/planner")).status, 401);
    assert.equal((await apiFetch("/api/admin/brand-room/motion")).status, 401);

    // Artist & Brand customer users rejected (403)
    assert.equal((await apiFetch("/api/admin/brand-room/planner", { token: artistToken })).status, 403);
    assert.equal((await apiFetch("/api/admin/brand-room/motion", { token: brandToken })).status, 403);

    // Support read-only allowed on GET + recommendation preview, blocked on mutations
    const supMeta = await apiFetch("/api/admin/brand-room/meta", { token: supportToken });
    assert.equal(supMeta.status, 200);
    assert.equal(supMeta.json.curatedPillars.length, 6);
    assert.equal(supMeta.json.industries.length, 8);
    assert.equal(supMeta.json.motionPresets.length, 6);
    assert.equal(supMeta.json.motionDirections.length, 6);

    const supRecs = await apiFetch("/api/admin/brand-room/planner/recommendations", {
      method: "POST",
      token: supportToken,
      body: { industry: "fashion_apparel", weekStartDate: "2026-04-06" },
    });
    assert.equal(supRecs.status, 200);
    assert.equal(supRecs.json.recommendations.length, 7);

    const supCreatePlan = await apiFetch("/api/admin/brand-room/planner", {
      method: "POST",
      token: supportToken,
      body: { title: "Unauthorized Support Plan", scheduledDate: "2026-04-06" },
    });
    assert.equal(supCreatePlan.status, 403);

    const supCreateMotion = await apiFetch("/api/admin/brand-room/motion", {
      method: "POST",
      token: supportToken,
      body: { title: "Unauthorized Motion Piece" },
    });
    assert.equal(supCreateMotion.status, 403);
  });

  it("3. Content Planner: supports full weekly/monthly CRUD, workflow transitions, URL validation, and DB persistence", async () => {
    const createRes = await apiFetch("/api/admin/brand-room/planner", {
      method: "POST",
      token: adminToken,
      body: {
        title: "Wednesday Kinetic Product Teaser",
        scheduledDate: "2026-04-08",
        platform: "Instagram",
        industry: "keedohub_platform",
        formatId: "ig_feed",
        category: "feature_launch",
        status: "planned",
        objective: "Introduce Motion Creative Studio to Lagos creative leads",
        headline: "CREATIVE INFRASTRUCTURE IN MOTION.",
        creativeDirection: "Signal Red motion beam over Obsidian canvas",
        ctaLabel: "Explore Studio",
      },
    });
    assert.equal(createRes.status, 201);
    const planId = createRes.json.item.id;
    assert.equal(createRes.json.item.status, "planned");

    // Reject unsafe javascript: protocol on publishedUrl
    const badUrl = await apiFetch(`/api/admin/brand-room/planner/${planId}`, {
      method: "PUT",
      token: adminToken,
      body: { publishedUrl: "javascript:alert(1)" },
    });
    assert.equal(badUrl.status, 400);

    // Reject invalid workflow status
    const badStatus = await apiFetch(`/api/admin/brand-room/planner/${planId}`, {
      method: "PUT",
      token: adminToken,
      body: { status: "auto_posted" },
    });
    assert.equal(badStatus.status, 400);

    // Walk full status lifecycle to published with manual URL
    for (const nextStatus of ["draft", "in_production", "approved"] as const) {
      const stepRes = await apiFetch(`/api/admin/brand-room/planner/${planId}`, {
        method: "PUT",
        token: adminToken,
        body: { status: nextStatus },
      });
      assert.equal(stepRes.status, 200);
      assert.equal(stepRes.json.item.status, nextStatus);
    }

    const pubRes = await apiFetch(`/api/admin/brand-room/planner/${planId}`, {
      method: "PUT",
      token: adminToken,
      body: {
        status: "published",
        publishedUrl: "https://instagram.com/p/keedohub-phase16-teaser",
        notes: "Published manually via official Growth account",
      },
    });
    assert.equal(pubRes.status, 200);
    assert.equal(pubRes.json.item.status, "published");
    assert.equal(pubRes.json.item.publishedUrl, "https://instagram.com/p/keedohub-phase16-teaser");

    // Reload from disk store and confirm persistence + filters
    await db.reloadFromActiveStore();

    const filtered = await apiFetch(
      "/api/admin/brand-room/planner?status=published&platform=Instagram&fromDate=2026-04-01&toDate=2026-04-30",
      { token: adminToken }
    );
    assert.equal(filtered.status, 200);
    assert.ok(filtered.json.items.some((i: any) => i.id === planId));

    // Delete cleanly
    const delRes = await apiFetch(`/api/admin/brand-room/planner/${planId}`, {
      method: "DELETE",
      token: adminToken,
    });
    assert.equal(delRes.status, 200);

    const afterDel = await apiFetch("/api/admin/brand-room/planner", { token: adminToken });
    assert.equal(afterDel.json.items.some((i: any) => i.id === planId), false);
  });

  it("4. Motion Creative: seeds 3 starter compositions idempotently, supports create/edit/export/delete & reload persistence", async () => {
    const initialRes = await apiFetch("/api/admin/brand-room/motion", { token: adminToken });
    assert.equal(initialRes.status, 200);
    assert.equal(initialRes.json.compositions.length, 3, "Migration v14 seeds 3 starter motion compositions");

    const starterId = initialRes.json.compositions[0].id;

    // Create custom 9:16 composition
    const createRes = await apiFetch("/api/admin/brand-room/motion", {
      method: "POST",
      token: adminToken,
      body: {
        title: "Phase 16 Lagos Sound Drop Loop",
        directionId: "social_loop",
        presetId: "signal_pulse",
        aspectRatio: "9:16",
        paletteId: "signal_black",
        illustrationId: "african_creative_futures",
        eyebrow: "LAGOS EDITION",
        headline: "RHYTHM MEETS DISCIPLINE.",
        subheadline: "A vertical playable loop ready for Stories and HTML export.",
        kineticWords: ["SOUND", "CULTURE", "SIGNAL"],
        ctaLabel: "Open Release Engine",
        durationSec: 6,
        defaultSpeed: 1.5,
        loop: true,
        showBrandKitFooter: true,
        status: "draft",
      },
    });
    assert.equal(createRes.status, 201);
    const motionId = createRes.json.composition.id;
    assert.equal(createRes.json.composition.aspectRatio, "9:16");

    // Update ratio & status
    const updateRes = await apiFetch(`/api/admin/brand-room/motion/${motionId}`, {
      method: "PUT",
      token: adminToken,
      body: { aspectRatio: "4:5", status: "approved", presetId: "brutalist_stutter" },
    });
    assert.equal(updateRes.status, 200);
    assert.equal(updateRes.json.composition.aspectRatio, "4:5");
    assert.equal(updateRes.json.composition.status, "approved");

    // Log both real export types (html_motion + poster_png) & reject fake mp4
    const expHtml = await apiFetch(`/api/admin/brand-room/motion/${motionId}/export`, {
      method: "POST",
      token: adminToken,
      body: { format: "html_motion" },
    });
    assert.equal(expHtml.status, 200);
    assert.equal(expHtml.json.composition.exportHistory.length, 1);

    const expPoster = await apiFetch(`/api/admin/brand-room/motion/${motionId}/export`, {
      method: "POST",
      token: adminToken,
      body: { format: "poster_png" },
    });
    assert.equal(expPoster.status, 200);
    assert.equal(expPoster.json.composition.exportHistory.length, 2);

    const expBad = await apiFetch(`/api/admin/brand-room/motion/${motionId}/export`, {
      method: "POST",
      token: adminToken,
      body: { format: "mp4" },
    });
    assert.equal(expBad.status, 400);

    // Delete one starter composition and verify migration v14 respects brandRoomMotionInitialized across DB reload
    const delStarter = await apiFetch(`/api/admin/brand-room/motion/${starterId}`, {
      method: "DELETE",
      token: adminToken,
    });
    assert.equal(delStarter.status, 200);

    await db.reloadFromActiveStore();
    await db.initialize();

    const afterReload = await apiFetch("/api/admin/brand-room/motion", { token: adminToken });
    assert.equal(afterReload.status, 200);
    assert.equal(
      afterReload.json.compositions.some((c: any) => c.id === starterId),
      false,
      "Deleted starter motion composition must NOT be resurrected on re-initialization"
    );
    assert.equal(
      afterReload.json.compositions.some((c: any) => c.id === motionId),
      true,
      "Newly created motion composition must persist across DB reload"
    );
  });

  it("5. Keeps Brand Room isolated from customer workspaces, records audit logs, and preserves Phase 15 documents", async () => {
    // Customer workspace assets unaffected
    const custAssets = await apiFetch(`/api/workspaces/${artistWorkspaceId}/assets`, {
      token: artistToken,
    });
    assert.equal(custAssets.status, 200);
    assert.equal((custAssets.json.assets || []).length, 0);

    // Audit log records planner & motion events
    const auditRes = await apiFetch("/api/admin/audit-logs?limit=40", { token: superToken });
    assert.equal(auditRes.status, 200);
    const actions = (auditRes.json.logs || []).map((l: any) => l.action);
    assert.ok(actions.includes("BRAND_ROOM_PLAN_CREATED"));
    assert.ok(actions.includes("BRAND_ROOM_PLAN_UPDATED"));
    assert.ok(actions.includes("BRAND_ROOM_PLAN_DELETED"));
    assert.ok(actions.includes("BRAND_ROOM_MOTION_CREATED"));
    assert.ok(actions.includes("BRAND_ROOM_MOTION_UPDATED"));
    assert.ok(actions.includes("BRAND_ROOM_MOTION_DELETED"));

    // Phase 15 Central Document Studio remains untouched and operational
    const docOverview = await apiFetch("/api/admin/document-studio/overview", { token: superToken });
    assert.equal(docOverview.status, 200);
    assert.ok(docOverview.json.overview || docOverview.json.templates || docOverview.json.catalogue);
  });
});
