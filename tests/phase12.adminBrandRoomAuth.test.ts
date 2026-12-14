import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type http from "node:http";
import type { AddressInfo } from "node:net";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-phase12-"));
const tempDbPath = path.join(tempDir, "phase12_db.json");
const tempAudioDir = path.join(tempDir, "private_audio");
fs.mkdirSync(tempAudioDir, { recursive: true });

process.env.NODE_ENV = "test";
process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;
process.env.KEEDOHUB_PRIVATE_AUDIO_DIR = tempAudioDir;
process.env.KEEDOHUB_AUDIO_SIGNING_SECRET = "phase12_test_audio_secret_0123456789abcdef";
process.env.ADMIN_BOOTSTRAP_EMAIL = "superadmin@keedohub.test";
process.env.ADMIN_BOOTSTRAP_PASSWORD = "Phase12SuperPassword!99";
process.env.AUTH_RATE_LIMIT_PER_MIN = "500";
delete process.env.GEMINI_API_KEY;

const { JsonStore, setActiveStore, resetActiveStore } = await import("../server/db/persistence");
const { db } = await import("../server/db");
const { createApiApp } = await import("../server/app");
const { notificationService } = await import("../server/notifications/notificationService");
const { resetRateLimitBuckets } = await import("../server/security/guards");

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

describe("Phase 12 — Admin HQ, Brand Room Studio, Blog CMS & Streamlined Auth", () => {
  let superToken = "";
  let adminToken = "";
  let supportToken = "";
  let customerToken = "";
  let customerWorkspaceId = "";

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

    // Login bootstrapped super_admin
    const superLogin = await apiFetch("/api/auth/login", {
      method: "POST",
      body: {
        email: "superadmin@keedohub.test",
        password: "Phase12SuperPassword!99",
      },
    });
    assert.equal(superLogin.status, 200);
    superToken = superLogin.json.token;

    // Create customer account via streamlined 4-field signup (no workspaceName / genreOrNiche)
    const custSignup = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "artist.streamlined@keedohub.test",
        password: "ArtistPassword!99",
        fullName: "Nia Nova",
        identityType: "artist",
      },
    });
    assert.equal(custSignup.status, 201);
    customerToken = custSignup.json.token;
    customerWorkspaceId = custSignup.json.workspaces[0].id;

    // Create delegated admin + support user and promote via super_admin RBAC
    const adminSignup = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "ops.admin@keedohub.test",
        password: "OpsAdminPassword!99",
        fullName: "Ops Manager",
        identityType: "artist",
      },
    });
    assert.equal(adminSignup.status, 201);
    const adminUserId = adminSignup.json.user.id;

    const supportSignup = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "ops.support@keedohub.test",
        password: "SupportPassword!99",
        fullName: "Support Lead",
        identityType: "artist",
      },
    });
    assert.equal(supportSignup.status, 201);
    const supportUserId = supportSignup.json.user.id;

    const promoteAdmin = await apiFetch(`/api/admin/users/${adminUserId}/role`, {
      method: "POST",
      token: superToken,
      body: { systemRole: "admin" },
    });
    assert.equal(promoteAdmin.status, 200);

    const promoteSupport = await apiFetch(`/api/admin/users/${supportUserId}/role`, {
      method: "POST",
      token: superToken,
      body: { systemRole: "support" },
    });
    assert.equal(promoteSupport.status, 200);

    const adminLogin = await apiFetch("/api/auth/login", {
      method: "POST",
      body: { email: "ops.admin@keedohub.test", password: "OpsAdminPassword!99" },
    });
    adminToken = adminLogin.json.token;

    const supportLogin = await apiFetch("/api/auth/login", {
      method: "POST",
      body: { email: "ops.support@keedohub.test", password: "SupportPassword!99" },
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

  it("completes onboarding after 4-field signup cleanly", async () => {
    const onboarding = await apiFetch("/api/onboarding/initialize", {
      method: "POST",
      token: customerToken,
      body: {
        workspaceId: customerWorkspaceId,
        identityType: "artist",
        name: "Nia Nova Sound Lab",
        genreOrNiche: "Alté R&B",
        positioning: "Atmospheric nocturnal R&B storytelling.",
      },
    });
    assert.equal(onboarding.status, 200);
    assert.equal(onboarding.json.workspace.name, "Nia Nova Sound Lab");
  });

  it("serves real queues, alerts, and honest null AI latency on Admin Overview and Health", async () => {
    const overview = await apiFetch("/api/admin/overview", { token: superToken });
    assert.equal(overview.status, 200);
    const stats = overview.json.stats;
    assert.ok(stats.operationalQueues, "operationalQueues must be present");
    assert.ok(Array.isArray(stats.operationalAlerts), "operationalAlerts must be an array");
    assert.ok(stats.brandRoomSummary, "brandRoomSummary must be present");
    assert.ok(stats.catalogHealth, "catalogHealth must be present");
    assert.equal(stats.systemHealth.aiLatencyMs, null, "unconfigured AI latency must be null");
    assert.equal(stats.systemHealth.dbEngine, "json");

    const health = await apiFetch("/api/admin/system/health", { token: superToken });
    assert.equal(health.status, 200);
    assert.equal(health.json.health.aiLatencyMs, null);
    assert.equal(health.json.health.aiStatus, "unconfigured");

    // Regular customer must be denied admin endpoints
    const custDenied = await apiFetch("/api/admin/overview", { token: customerToken });
    assert.equal(custDenied.status, 403);
  });

  it("enforces Brand Room RBAC, supports full marketing lifecycle, and stays isolated from customer assets", async () => {
    // Customer blocked
    const custBlocked = await apiFetch("/api/admin/brand-room/assets", { token: customerToken });
    assert.equal(custBlocked.status, 403);

    // Support can read meta & assets, but is blocked from mutations
    const supMeta = await apiFetch("/api/admin/brand-room/meta", { token: supportToken });
    assert.equal(supMeta.status, 200);
    assert.equal(supMeta.json.categories.length, 16);
    assert.equal(supMeta.json.formats.length, 12);
    assert.equal(supMeta.json.layouts.length, 12);
    assert.equal(supMeta.json.palettes.length, 6);

    const supCreateDenied = await apiFetch("/api/admin/brand-room/assets", {
      method: "POST",
      token: supportToken,
      body: { title: "Unauthorized Asset", category: "platform_awareness" },
    });
    assert.equal(supCreateDenied.status, 403);

    // Admin creates collection
    const colRes = await apiFetch("/api/admin/brand-room/collections", {
      method: "POST",
      token: adminToken,
      body: {
        name: "Phase 12 Launch Campaign",
        category: "launch_campaign",
        targetChannel: "Instagram & X",
      },
    });
    assert.equal(colRes.status, 201);
    const collectionId = colRes.json.collection.id;

    // Admin invokes AI / Editorial Compose
    const composeRes = await apiFetch("/api/admin/brand-room/ai-compose", {
      method: "POST",
      token: adminToken,
      body: {
        category: "artist_focused",
        topic: "Release Readiness Without Chaos",
        targetAudience: "Independent Musicians",
        keyMessage: "Connect your Artist DNA, releases, and studio deliverables inside KeedoHub.",
      },
    });
    assert.equal(composeRes.status, 200);
    assert.equal(composeRes.json.source, "editorial_engine");
    assert.ok(composeRes.json.composition.variants.length >= 4);

    // Admin saves asset draft
    const createRes = await apiFetch("/api/admin/brand-room/assets", {
      method: "POST",
      token: adminToken,
      body: {
        title: "Artist Release Readiness Card",
        collectionId,
        category: "artist_focused",
        formatId: "ig_feed",
        layoutId: composeRes.json.composition.recommendedLayoutId,
        paletteId: composeRes.json.composition.recommendedPaletteId,
        eyebrow: composeRes.json.composition.eyebrow,
        headline: composeRes.json.composition.headline,
        subheadline: composeRes.json.composition.subheadline,
        bodyCopy: composeRes.json.composition.bodyCopy,
        ctaLabel: composeRes.json.composition.ctaLabel,
        caption: composeRes.json.composition.caption,
        hashtags: composeRes.json.composition.hashtags,
        variants: composeRes.json.composition.variants,
      },
    });
    assert.equal(createRes.status, 201);
    const assetId = createRes.json.asset.id;
    assert.equal(createRes.json.asset.status, "draft");

    // Support cannot mutate asset status
    const supStatusDenied = await apiFetch(`/api/admin/brand-room/assets/${assetId}/status`, {
      method: "POST",
      token: supportToken,
      body: { status: "approved" },
    });
    assert.equal(supStatusDenied.status, 403);

    // Workflow transition: draft -> in_review -> approved
    const reviewRes = await apiFetch(`/api/admin/brand-room/assets/${assetId}/status`, {
      method: "POST",
      token: adminToken,
      body: { status: "in_review", reviewNotes: "Copy verified" },
    });
    assert.equal(reviewRes.status, 200);
    assert.equal(reviewRes.json.asset.status, "in_review");

    const approveRes = await apiFetch(`/api/admin/brand-room/assets/${assetId}/status`, {
      method: "POST",
      token: adminToken,
      body: { status: "approved", reviewNotes: "Approved for Instagram & X" },
    });
    assert.equal(approveRes.status, 200);
    assert.equal(approveRes.json.asset.status, "approved");

    // Record PNG export
    const exportRes = await apiFetch(`/api/admin/brand-room/assets/${assetId}/export`, {
      method: "POST",
      token: adminToken,
      body: { format: "png", width: 1080, height: 1080 },
    });
    assert.equal(exportRes.status, 200);
    assert.equal(exportRes.json.asset.exportHistory.length, 1);

    // Manual publication URL rejects unsafe protocols and accepts valid https URLs
    const unsafePub = await apiFetch(`/api/admin/brand-room/assets/${assetId}/publish`, {
      method: "POST",
      token: adminToken,
      body: {
        platform: "Instagram",
        status: "published_manual",
        publishedUrl: "javascript:alert(1)",
      },
    });
    assert.equal(unsafePub.status, 400);

    const safePub = await apiFetch(`/api/admin/brand-room/assets/${assetId}/publish`, {
      method: "POST",
      token: adminToken,
      body: {
        platform: "Instagram",
        status: "published_manual",
        publishedUrl: "https://instagram.com/p/keedohub-release-test",
        notes: "Posted by growth lead",
      },
    });
    assert.equal(safePub.status, 200);
    assert.equal(safePub.json.asset.publicationLog.length, 1);

    // Confirm total isolation from customer workspace assets
    const custAssets = await apiFetch(`/api/workspaces/${customerWorkspaceId}/assets`, {
      token: customerToken,
    });
    assert.equal(custAssets.status, 200);
    const leaked = (custAssets.json.assets || []).some((a: any) => a.id === assetId);
    assert.equal(leaked, false, "Brand Room assets must never leak into customer workspace assets");

    // Delete asset cleanly
    const delRes = await apiFetch(`/api/admin/brand-room/assets/${assetId}`, {
      method: "DELETE",
      token: adminToken,
    });
    assert.equal(delRes.status, 200);
  });

  it("manages public /blog articles via CMS RBAC and writes audit logs for config & outbox mutations", async () => {
    // Public blog initially serves default published posts
    const pubBefore = await apiFetch("/api/public/blog");
    assert.equal(pubBefore.status, 200);
    assert.ok(pubBefore.json.posts.length >= 4);

    // Support blocked from CMS creation
    const supCmsDenied = await apiFetch("/api/admin/cms/blog", {
      method: "POST",
      token: supportToken,
      body: { title: "Blocked Support Post", content: ["No access"] },
    });
    assert.equal(supCmsDenied.status, 403);

    // Admin creates draft post (invisible publicly)
    const draftRes = await apiFetch("/api/admin/cms/blog", {
      method: "POST",
      token: adminToken,
      body: {
        title: "Phase 12 Brand Room Playbook",
        subtitle: "Inside KeedoHub's creative studio workflows",
        pillar: "creative_intelligence",
        pillarLabel: "Creative Intelligence",
        status: "draft",
        content: ["Internal growth workflows keep brand language sharp."],
        takeaways: ["Keep every asset anchored to core narrative."],
      },
    });
    assert.equal(draftRes.status, 201);
    const postId = draftRes.json.post.id;

    const pubWhileDraft = await apiFetch("/api/public/blog");
    assert.equal(
      pubWhileDraft.json.posts.some((p: any) => p.id === postId),
      false,
      "Draft CMS posts must not appear on /api/public/blog"
    );

    // Admin publishes post -> visible on /api/public/blog
    const publishPost = await apiFetch(`/api/admin/cms/blog/${postId}`, {
      method: "PUT",
      token: adminToken,
      body: { status: "published" },
    });
    assert.equal(publishPost.status, 200);

    const pubAfter = await apiFetch("/api/public/blog");
    assert.equal(
      pubAfter.json.posts.some((p: any) => p.id === postId),
      true,
      "Published CMS post must appear on /api/public/blog"
    );

    // Integrations summary + outbox retry audit check
    const intRes = await apiFetch("/api/admin/integrations/summary", { token: supportToken });
    assert.equal(intRes.status, 200);
    assert.equal(intRes.json.summary.socialAutoPublishSupported, false);

    const retrySupDenied = await apiFetch("/api/admin/notifications/retry", {
      method: "POST",
      token: supportToken,
    });
    assert.equal(retrySupDenied.status, 403);

    const retryAdmin = await apiFetch("/api/admin/notifications/retry", {
      method: "POST",
      token: adminToken,
    });
    assert.equal(retryAdmin.status, 200);

    // Plan config update creates audit record
    const planCfg = await apiFetch("/api/admin/platform/plan-config", { token: superToken });
    assert.equal(planCfg.status, 200);
    const planUpdate = await apiFetch("/api/admin/platform/plan-config", {
      method: "PUT",
      token: superToken,
      body: { planConfigs: planCfg.json.planConfigs },
    });
    assert.equal(planUpdate.status, 200);

    // Audit log stream contains Brand Room, CMS, Outbox retry & Plan config logs
    const auditRes = await apiFetch("/api/admin/audit-logs?limit=40", { token: superToken });
    assert.equal(auditRes.status, 200);
    const actions = (auditRes.json.logs || []).map((l: any) => l.action);
    assert.ok(actions.includes("BRAND_ROOM_ASSET_CREATED"));
    assert.ok(actions.includes("BRAND_ROOM_ASSET_STATUS"));
    assert.ok(actions.includes("CMS_BLOG_CREATED"));
    assert.ok(actions.includes("NOTIFICATION_OUTBOX_RETRY"));
    assert.ok(actions.includes("PLAN_CONFIG_UPDATED"));
  });
});
