import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type http from "node:http";
import type { AddressInfo } from "node:net";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-phase17-"));
const tempDbPath = path.join(tempDir, "phase17_db.json");
const tempAudioDir = path.join(tempDir, "private_audio");
fs.mkdirSync(tempAudioDir, { recursive: true });

process.env.NODE_ENV = "test";
process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;
process.env.KEEDOHUB_PRIVATE_AUDIO_DIR = tempAudioDir;
process.env.KEEDOHUB_AUDIO_SIGNING_SECRET = "phase17_test_audio_secret_0123456789abcdef";
process.env.ADMIN_BOOTSTRAP_EMAIL = "superadmin@keedohub.test";
process.env.ADMIN_BOOTSTRAP_PASSWORD = "Phase17SuperPassword!99";
process.env.AUTH_RATE_LIMIT_PER_MIN = "500";
delete process.env.GEMINI_API_KEY;

const { JsonStore, createEmptyDatabase, setActiveStore, resetActiveStore } = await import("../server/db/persistence");
const { db } = await import("../server/db");
const { createApiApp } = await import("../server/app");
const { runDomainMigrations } = await import("../server/db/migrations");
const { notificationService } = await import("../server/notifications/notificationService");
const { resetRateLimitBuckets } = await import("../server/security/guards");

let server: http.Server;
let baseUrl = "";

async function apiFetch(
  route: string,
  options: { method?: string; token?: string; body?: any } = {}
): Promise<{ status: number; json: any; headers: Headers }> {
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
  return { status: res.status, json, headers: res.headers };
}

describe("Phase 17 — Homepage Experience Manager, Switchable Variants & Shared CMS Propagation", () => {
  let superToken = "";
  let supportToken = "";
  let artistToken = "";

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
        password: "Phase17SuperPassword!99",
      },
    });
    assert.equal(superLogin.status, 200);
    superToken = superLogin.json.token;

    const artistSignup = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "artist.p17@keedohub.test",
        password: "ArtistPassword!17",
        fullName: "Nia Echo",
        identityType: "artist",
      },
    });
    assert.equal(artistSignup.status, 201);
    artistToken = artistSignup.json.token;

    const supportSignup = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "support.p17@keedohub.test",
        password: "SupportPassword!17",
        fullName: "Support Staff",
        identityType: "artist",
      },
    });
    assert.equal(supportSignup.status, 201);
    const supportUserId = supportSignup.json.user.id;

    const promoteRes = await apiFetch(`/api/admin/users/${supportUserId}/role`, {
      method: "POST",
      token: superToken,
      body: { systemRole: "support" },
    });
    assert.equal(promoteRes.status, 200);

    const supportLogin = await apiFetch("/api/auth/login", {
      method: "POST",
      body: {
        email: "support.p17@keedohub.test",
        password: "SupportPassword!17",
      },
    });
    assert.equal(supportLogin.status, 200);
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

  it("serves Classic Studio OS as default active homepage and serves truthful empty portfolio + shared CMS bundles", async () => {
    const pubRes = await apiFetch("/api/public/homepage");
    assert.equal(pubRes.status, 200);
    assert.equal(pubRes.headers.get("cache-control"), "no-store");
    assert.equal(pubRes.json.activeVariantId, "studio_os_classic");
    assert.ok(pubRes.json.variantConfig);
    assert.equal(pubRes.json.variantConfig.id, "studio_os_classic");
    assert.ok(Array.isArray(pubRes.json.sharedContent.portfolio));
    assert.equal(pubRes.json.sharedContent.portfolio.length, 0);
    assert.ok(Array.isArray(pubRes.json.sharedContent.membershipPlans));
    assert.ok(pubRes.json.sharedContent.membershipPlans.length >= 4);
    assert.ok(Array.isArray(pubRes.json.sharedContent.studios));
    assert.ok(pubRes.json.sharedContent.studios.length >= 4);

    const adminState = await apiFetch("/api/admin/homepage", { token: superToken });
    assert.equal(adminState.status, 200);
    const variants = adminState.json.state.variants;
    assert.ok(variants.studio_os_classic);
    assert.ok(variants.cinematic_infrastructure);
    assert.ok(variants.experimental_culture);
    assert.equal(adminState.json.statuses.studio_os_classic, "active");
    assert.equal(adminState.json.statuses.cinematic_infrastructure, "draft");
    assert.equal(adminState.json.statuses.experimental_culture, "draft");
  });

  it("enforces strict RBAC across Admin Homepage Experience endpoints", async () => {
    const unauth = await apiFetch("/api/admin/homepage");
    assert.equal(unauth.status, 401);

    const artistBlocked = await apiFetch("/api/admin/homepage", { token: artistToken });
    assert.equal(artistBlocked.status, 403);

    const supportRead = await apiFetch("/api/admin/homepage", { token: supportToken });
    assert.equal(supportRead.status, 200);

    const supportPreview = await apiFetch("/api/admin/homepage/preview/experimental_culture", {
      token: supportToken,
    });
    assert.equal(supportPreview.status, 200);
    assert.equal(supportPreview.json.activeVariantId, "experimental_culture");

    const supportUpdateBlocked = await apiFetch(
      "/api/admin/homepage/variants/cinematic_infrastructure",
      {
        method: "PUT",
        token: supportToken,
        body: { artistHeadline: "Unauthorized edit" },
      }
    );
    assert.equal(supportUpdateBlocked.status, 403);

    const supportPublishBlocked = await apiFetch("/api/admin/homepage/publish", {
      method: "POST",
      token: supportToken,
      body: { variantId: "cinematic_infrastructure" },
    });
    assert.equal(supportPublishBlocked.status, 403);

    const supportRevertBlocked = await apiFetch("/api/admin/homepage/revert", {
      method: "POST",
      token: supportToken,
    });
    assert.equal(supportRevertBlocked.status, 403);
  });

  it("rejects invalid variant IDs cleanly without corrupting active homepage state", async () => {
    const badPreview = await apiFetch("/api/admin/homepage/preview/nonexistent_theme", {
      token: superToken,
    });
    assert.equal(badPreview.status, 400);

    const badUpdate = await apiFetch("/api/admin/homepage/variants/nonexistent_theme", {
      method: "PUT",
      token: superToken,
      body: { artistHeadline: "Should fail" },
    });
    assert.equal(badUpdate.status, 400);

    const badPublish = await apiFetch("/api/admin/homepage/publish", {
      method: "POST",
      token: superToken,
      body: { variantId: "nonexistent_theme" },
    });
    assert.equal(badPublish.status, 400);

    const pubCheck = await apiFetch("/api/public/homepage");
    assert.equal(pubCheck.json.activeVariantId, "studio_os_classic");
  });

  it("saves variant presentation edits, publishes safely, persists across DB reload, and supports revert", async () => {
    const updateRes = await apiFetch("/api/admin/homepage/variants/cinematic_infrastructure", {
      method: "PUT",
      token: superToken,
      body: {
        heroEyebrow: "KEEDOHUB ARCHITECTURAL PRODUCTION STUDIO",
        artistHeadline: "Widescreen release systems built for longevity.",
        motionIntensity: "expressive",
        featuredSections: ["tracks", "capabilities", "portfolio", "journal", "membership"],
      },
    });
    assert.equal(updateRes.status, 200);
    assert.equal(
      updateRes.json.state.variants.cinematic_infrastructure.heroEyebrow,
      "KEEDOHUB ARCHITECTURAL PRODUCTION STUDIO"
    );

    const pubV2 = await apiFetch("/api/admin/homepage/publish", {
      method: "POST",
      token: superToken,
      body: {
        variantId: "cinematic_infrastructure",
        note: "Launch Variant 02 showcase",
      },
    });
    assert.equal(pubV2.status, 200);
    assert.equal(pubV2.json.state.activeVariantId, "cinematic_infrastructure");
    assert.equal(pubV2.json.state.previousVariantId, "studio_os_classic");

    // Simulate server restart / DB reload from persistent store
    await db.reloadFromActiveStore();
    await db.initialize();

    const afterReloadPublic = await apiFetch("/api/public/homepage");
    assert.equal(afterReloadPublic.status, 200);
    assert.equal(afterReloadPublic.json.activeVariantId, "cinematic_infrastructure");
    assert.equal(
      afterReloadPublic.json.variantConfig.heroEyebrow,
      "KEEDOHUB ARCHITECTURAL PRODUCTION STUDIO"
    );
    assert.equal(afterReloadPublic.json.variantConfig.motionIntensity, "expressive");

    // Switch to Variant 03, then revert safely back to Variant 02
    const pubV3 = await apiFetch("/api/admin/homepage/publish", {
      method: "POST",
      token: superToken,
      body: { variantId: "experimental_culture", note: "Culture rollout" },
    });
    assert.equal(pubV3.status, 200);
    assert.equal(pubV3.json.state.activeVariantId, "experimental_culture");
    assert.equal(pubV3.json.state.previousVariantId, "cinematic_infrastructure");

    const revertRes = await apiFetch("/api/admin/homepage/revert", {
      method: "POST",
      token: superToken,
    });
    assert.equal(revertRes.status, 200);
    assert.equal(revertRes.json.state.activeVariantId, "cinematic_infrastructure");

    const pubAfterRevert = await apiFetch("/api/public/homepage");
    assert.equal(pubAfterRevert.json.activeVariantId, "cinematic_infrastructure");

    // Verify Admin Audit Logs include homepage transitions
    const auditLogs = await apiFetch("/api/admin/audit-logs?targetType=homepage", {
      token: superToken,
    });
    assert.equal(auditLogs.status, 200);
    const actions = (auditLogs.json.logs || []).map((l: any) => l.action);
    assert.ok(actions.includes("HOMEPAGE_VARIANT_CONFIG_UPDATED"));
    assert.ok(actions.includes("HOMEPAGE_VARIANT_PUBLISHED"));
    assert.ok(actions.includes("HOMEPAGE_VARIANT_REVERTED"));
  });

  it("propagates shared Portfolio and Blog CMS updates across all three homepage variants", async () => {
    const uniqueSlug = "phase17-lagos-sonic-archive";
    const createPortfolio = await apiFetch("/api/admin/cms/portfolio", {
      method: "POST",
      token: superToken,
      body: {
        slug: uniqueSlug,
        track: "artist",
        category: "Album Direction",
        title: "Lagos Midnight Sonic System",
        summary: "Unified vinyl jacket, canvas loops, and tour poster system.",
        challenge: "Align physical print and DSP visuals.",
        approach: "Built modular typographic grid.",
        deliverables: ["3000px Cover", "Canvas Loop"],
        outcomeSummary: "Cleared for campaign launch.",
        clientLabel: "KeedoHub Approved Artist",
        visibility: "public",
        clientApproval: true,
        status: "published",
        featured: true,
      },
    });
    assert.equal(createPortfolio.status, 201);

    const blogSlug = "phase17-creative-culture-essay";
    const createBlog = await apiFetch("/api/admin/cms/blog", {
      method: "POST",
      token: superToken,
      body: {
        slug: blogSlug,
        pillar: "creative_intelligence",
        pillarLabel: "Creative Intelligence",
        title: "Designing Reusable Visual Systems for Independent Labels",
        subtitle: "How modular creative foundations compress campaign turnaround.",
        readTime: "6 min read",
        publishedAt: "December 2026",
        excerpt: "Structured systems outperform one-off templates.",
        content: ["First editorial paragraph.", "Second editorial paragraph."],
        takeaways: ["Modular identity scales cleanly."],
        status: "published",
        author: { name: "Studio Editorial", role: "Creative Ops", initials: "SE" },
      },
    });
    assert.equal(createBlog.status, 201);

    const previewAll = await Promise.all([
      apiFetch("/api/admin/homepage/preview/studio_os_classic", { token: superToken }),
      apiFetch("/api/admin/homepage/preview/cinematic_infrastructure", { token: superToken }),
      apiFetch("/api/admin/homepage/preview/experimental_culture", { token: superToken }),
      apiFetch("/api/public/homepage"),
    ]);

    for (const res of previewAll) {
      assert.equal(res.status, 200);
      assert.ok(
        res.json.sharedContent.portfolio.some((item: any) => item.slug === uniqueSlug),
        `Expected ${uniqueSlug} in variant preview ${res.json.activeVariantId}`
      );
      assert.ok(
        res.json.sharedContent.journalPosts.some((post: any) => post.slug === blogSlug),
        `Expected ${blogSlug} in variant preview ${res.json.activeVariantId}`
      );
    }
  });

  it("ensures migration v15_homepage_experience and v17_classic_homepage_default are idempotent", () => {
    const rawDb = createEmptyDatabase();
    const first = runDomainMigrations(rawDb);
    const second = runDomainMigrations(rawDb);
    assert.ok(first.version >= 17);
    assert.ok(first.appliedSteps.includes("migrate_v15_homepage_experience"));
    assert.ok(first.appliedSteps.includes("migrate_v17_classic_homepage_default"));
    assert.equal(second.version, first.version);
    assert.equal(second.changed, false);
    assert.equal(second.appliedSteps.length, 0);
  });
});
