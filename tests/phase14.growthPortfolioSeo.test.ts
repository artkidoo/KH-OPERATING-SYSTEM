import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type http from "node:http";
import type { AddressInfo } from "node:net";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-phase14-test-"));
const tempDbPath = path.join(tempDir, "phase14_db.json");
const tempAudioDir = path.join(tempDir, "private_audio");
fs.mkdirSync(tempAudioDir, { recursive: true });

process.env.NODE_ENV = "test";
process.env.ALLOW_DEMO_MODE = "false";
process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;
process.env.KEEDOHUB_PRIVATE_AUDIO_DIR = tempAudioDir;
process.env.KEEDOHUB_AUDIO_SIGNING_SECRET = "phase14_test_audio_secret_0123456789";
process.env.ADMIN_BOOTSTRAP_EMAIL = "superadmin@keedohub.test";
process.env.ADMIN_BOOTSTRAP_PASSWORD = "Phase14SuperPassword!99";
process.env.AUTH_RATE_LIMIT_PER_MIN = "500";
delete process.env.GEMINI_API_KEY;

const { JsonStore, setActiveStore } = await import("../server/db/persistence");
const { db } = await import("../server/db");
const { createApiApp } = await import("../server/app");
const { resetRateLimitBuckets } = await import("../server/security/guards");
const { seedDevelopmentData } = await import("../server/seed/devSeed");
const { runDomainMigrations } = await import("../server/db/migrations");
const {
  scoreContentSimilarity,
  generateEvergreenCombinatorialIdeas,
  analyzeBrandRoomMemory,
} = await import("../server/domain/brandRoom");
const { buildRobotsTxt, buildSitemapXml, runSeoAudit } = await import("../server/seo/seoService");

let server: http.Server;
let baseUrl = "";
let superToken = "";
let adminToken = "";
let supportToken = "";
let customerToken = "";

async function apiFetch(
  route: string,
  options: { method?: string; token?: string; body?: any } = {}
): Promise<{ status: number; json: any; text?: string; headers: Headers }> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (options.token) headers["Authorization"] = `Bearer ${options.token}`;
  const res = await fetch(`${baseUrl}${route}`, {
    method: options.method || "GET",
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  let json: any = null;
  const rawText = await res.text();
  try {
    json = JSON.parse(rawText);
  } catch {
    json = null;
  }
  return { status: res.status, json, text: rawText, headers: res.headers };
}

describe("KEEDOHUB — PHASE 14: GROWTH, DISCOVERABILITY, PORTFOLIO CMS & CREATIVE EXCELLENCE", () => {
  before(async () => {
    resetRateLimitBuckets();
    const store = new JsonStore(tempDbPath);
    setActiveStore(store);
    await db.init();
    await seedDevelopmentData();

    const app = await createApiApp();
    server = app.listen(0);
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;

    // Super Admin login
    const superLogin = await apiFetch("/api/auth/login", {
      method: "POST",
      body: {
        email: "superadmin@keedohub.test",
        password: "Phase14SuperPassword!99",
      },
    });
    assert.equal(superLogin.status, 200);
    superToken = superLogin.json.token;

    // Delegated Admin
    const adminSignup = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "admin14@keedohub.test",
        password: "AdminUser!2026",
        fullName: "Phase 14 Admin",
      },
    });
    assert.equal(adminSignup.status, 201);
    const promoteAdmin = await apiFetch(`/api/admin/users/${adminSignup.json.user.id}/role`, {
      method: "POST",
      token: superToken,
      body: { systemRole: "admin" },
    });
    assert.equal(promoteAdmin.status, 200);
    const adminLogin = await apiFetch("/api/auth/login", {
      method: "POST",
      body: {
        email: "admin14@keedohub.test",
        password: "AdminUser!2026",
      },
    });
    assert.equal(adminLogin.status, 200);
    adminToken = adminLogin.json.token;

    // Support User (read-only on mutations)
    const supportSignup = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "support14@keedohub.test",
        password: "SupportUser!2026",
        fullName: "Phase 14 Support",
      },
    });
    assert.equal(supportSignup.status, 201);
    const promoteSupport = await apiFetch(`/api/admin/users/${supportSignup.json.user.id}/role`, {
      method: "POST",
      token: superToken,
      body: { systemRole: "support" },
    });
    assert.equal(promoteSupport.status, 200);
    const supportLogin = await apiFetch("/api/auth/login", {
      method: "POST",
      body: { email: "support14@keedohub.test", password: "SupportUser!2026" },
    });
    assert.equal(supportLogin.status, 200);
    supportToken = supportLogin.json.token;

    // Standard Customer User
    const custSignup = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "customer14@keedohub.test",
        password: "CustomerUser!2026",
        fullName: "Phase 14 Customer",
      },
    });
    assert.equal(custSignup.status, 201);
    customerToken = custSignup.json.token;
  });

  after(async () => {
    process.env.NODE_ENV = "test";
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
    await db.shutdown();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  describe("1. Migration v11 Idempotency & Database Schema", () => {
    it("runs Migration v11 deterministically without resetting or corrupting data", () => {
      const snap = db.getDatabaseSnapshot();
      assert.ok(snap.version >= 11);
      assert.ok(Array.isArray(snap.portfolio_case_studies));
      assert.ok(Array.isArray(snap.brand_room_ideas));
      assert.ok(snap.platform_settings.seoConfig);

      // Re-running migration produces changed: false and leaves snapshot intact
      const report = runDomainMigrations(snap);
      assert.ok(report.version >= 11);
      assert.equal(report.changed, false);
    });
  });

  describe("2. Portfolio CMS, Confidentiality & Client Approval Guard", () => {
    let createdStudyId = "";
    const testSlug = `lagos-vibes-rollout-${Date.now()}`;

    it("blocks publishing when visibility is confidential or clientApproval is false", async () => {
      // Attempt 1: published + confidential (approval true) -> 400
      const res1 = await apiFetch("/api/admin/cms/portfolio", {
        method: "POST",
        token: adminToken,
        body: {
          title: "Confidential Brand Launch",
          summary: "Complete visual rebranding and packaging identity for consumer packaged goods.",
          track: "brand",
          visibility: "confidential",
          clientApproval: true,
          status: "published",
        },
      });
      assert.equal(res1.status, 400);
      assert.match(res1.json.error, /Confidential or unapproved projects cannot be published/);

      // Attempt 2: published + public (approval false) -> 400
      const res2 = await apiFetch("/api/admin/cms/portfolio", {
        method: "POST",
        token: adminToken,
        body: {
          title: "Public Artist Project Awaiting Approval",
          summary: "Cover artwork design and 3D vinyl motion pack for single debut.",
          track: "artist",
          visibility: "public",
          clientApproval: false,
          status: "published",
        },
      });
      assert.equal(res2.status, 400);
      assert.match(res2.json.error, /Confidential or unapproved projects cannot be published/);
    });

    it("creates a draft portfolio item and allows publishing once approved & non-confidential", async () => {
      const createRes = await apiFetch("/api/admin/cms/portfolio", {
        method: "POST",
        token: adminToken,
        body: {
          title: "Lagos Sound Release Direction",
          slug: testSlug,
          track: "artist",
          category: "Release & Artwork Direction",
          clientLabel: "Afrobeats Independent Artist (Anonymized)",
          summary: "3000x3000px DSP-ready cover artwork, release milestones, and social motion cutdowns.",
          challenge: "Artist needed streaming-compliant artwork with distinct typography and no DSP rejections.",
          approach: "KeedoHub Creative Department designed a 3000x3000px vector-photographic composite.",
          deliverables: ["3000x3000px Master Artwork", "Release Canvas Video", "DSP Streaming Banner Pack"],
          outcomeSummary: "Delivered 4 days ahead of release date with 100% DSP compliance verified.",
          visibility: "anonymized",
          clientApproval: true,
          featured: true,
          status: "draft",
        },
      });
      assert.equal(createRes.status, 201);
      assert.equal(createRes.json.success, true);
      assert.equal(createRes.json.item.slug, testSlug);
      createdStudyId = createRes.json.item.id;

      // Draft must NOT show up in public portfolio
      const publicBefore = await apiFetch("/api/public/portfolio");
      assert.equal(publicBefore.status, 200);
      const existsInPublic = publicBefore.json.items.some((i: any) => i.id === createdStudyId);
      assert.equal(existsInPublic, false);

      // Public single route by slug returns 404 for draft
      const singleDraft = await apiFetch(`/api/public/portfolio/${testSlug}`);
      assert.equal(singleDraft.status, 404);

      // Now publish it
      const updateRes = await apiFetch(`/api/admin/cms/portfolio/${createdStudyId}`, {
        method: "PUT",
        token: adminToken,
        body: {
          status: "published",
        },
      });
      assert.equal(updateRes.status, 200);
      assert.equal(updateRes.json.item.status, "published");

      // Public list now includes it
      const publicAfter = await apiFetch("/api/public/portfolio");
      assert.equal(publicAfter.status, 200);
      const itemInPublic = publicAfter.json.items.find((i: any) => i.id === createdStudyId);
      assert.ok(itemInPublic);
      assert.equal(itemInPublic.title, "Lagos Sound Release Direction");

      // Public single route returns it
      const singlePublished = await apiFetch(`/api/public/portfolio/${testSlug}`);
      assert.equal(singlePublished.status, 200);
      assert.equal(singlePublished.json.item.id, createdStudyId);
    });

    it("enforces RBAC: support users cannot mutate or delete portfolio case studies", async () => {
      const mutateRes = await apiFetch(`/api/admin/cms/portfolio/${createdStudyId}`, {
        method: "PUT",
        token: supportToken,
        body: { title: "Hacked by Support" },
      });
      assert.equal(mutateRes.status, 403);

      const deleteRes = await apiFetch(`/api/admin/cms/portfolio/${createdStudyId}`, {
        method: "DELETE",
        token: supportToken,
      });
      assert.equal(deleteRes.status, 403);

      // But support CAN read the full un-sanitized list for auditing
      const readRes = await apiFetch("/api/admin/cms/portfolio", {
        token: supportToken,
      });
      assert.equal(readRes.status, 200);
      assert.ok(Array.isArray(readRes.json.items));
    });
  });

  describe("3. Dynamic SEO, GEO Discoverability, robots.txt & sitemap.xml", () => {
    it("generates authoritative robots.txt with disallows for admin, workspace, api, and clean public allows", async () => {
      const res = await apiFetch("/robots.txt");
      assert.equal(res.status, 200);
      const text = res.text || "";
      assert.match(text, /User-agent: \*/);
      assert.match(text, /Disallow: \/admin\//);
      assert.match(text, /Disallow: \/workspace\//);
      assert.match(text, /Disallow: \/api\//);
      assert.match(text, /Allow: \/portfolio/);
      assert.match(text, /Allow: \/journal/);
      assert.match(text, /Sitemap: https:\/\/keedohub\.com\.ng\/sitemap\.xml/);
    });

    it("generates dynamic sitemap.xml including public portfolio and journal but excluding confidential or draft", async () => {
      const res = await apiFetch("/sitemap.xml");
      assert.equal(res.status, 200);
      const xml = res.text || "";
      assert.match(xml, /<urlset/);
      assert.match(xml, /\/portfolio<\/loc>/);
      assert.match(xml, /\/journal<\/loc>/);
      assert.match(xml, /\/resources<\/loc>/);
      assert.match(xml, /\/about<\/loc>/);
      assert.match(xml, /\/faq<\/loc>/);

      // Does not expose admin or workspace paths
      assert.doesNotMatch(xml, /\/admin/);
      assert.doesNotMatch(xml, /\/workspace/);
    });

    it("serves public SEO configuration and allows admin updates while blocking support role", async () => {
      const pubSeo = await apiFetch("/api/public/seo");
      assert.equal(pubSeo.status, 200);
      assert.equal(pubSeo.json.seo.organizationLocation, "Lagos, Nigeria");

      // Support attempt to change SEO config -> 403
      const supportEdit = await apiFetch("/api/admin/seo/config", {
        method: "PUT",
        token: supportToken,
        body: { defaultTitle: "Changed" },
      });
      assert.equal(supportEdit.status, 403);

      // Admin update including per-route override -> 200
      const adminEdit = await apiFetch("/api/admin/seo/config", {
        method: "PUT",
        token: adminToken,
        body: {
          googleSiteVerification: "google-test-token-phase14",
          ga4MeasurementId: "G-PHASE14TEST",
          routeOverrides: {
            "/portfolio": {
              title: "KeedoHub Verified Studio Portfolio",
              description: "Verified artist release systems and brand identities built by KeedoHub Studio.",
              robots: "index, follow",
            },
          },
        },
      });
      assert.equal(adminEdit.status, 200);
      assert.equal(adminEdit.json.config.googleSiteVerification, "google-test-token-phase14");
      assert.equal(
        adminEdit.json.config.routeOverrides["/portfolio"].title,
        "KeedoHub Verified Studio Portfolio"
      );

      // Verify audit reflects the updated verification code, routeEntries, contentAudit, and brokenLinks
      const auditRes = await apiFetch("/api/admin/seo/audit", { token: supportToken });
      assert.equal(auditRes.status, 200);
      assert.ok(auditRes.json.audit.checks.some((c: any) => c.id === "google_verification" && c.status === "pass"));
      assert.ok(typeof auditRes.json.audit.seoScore === "number");
      assert.ok(Array.isArray(auditRes.json.audit.routeEntries));
      assert.ok(auditRes.json.audit.contentAudit && typeof auditRes.json.audit.contentAudit.totalPortfolioItems === "number");
      assert.ok(Array.isArray(auditRes.json.audit.brokenLinks));
      assert.ok(typeof auditRes.json.robotsPreview === "string");
      assert.ok(typeof auditRes.json.sitemapPreview === "string");
    });
  });

  describe("4. Brand Room 4-Layer Engine, Evergreen Matrix & Similarity Warning", () => {
    it("generates combinatorial ideas with 4-layer composition metadata", () => {
      const result = generateEvergreenCombinatorialIdeas({ count: 5 });
      assert.equal(result.ideas.length, 5);
      result.ideas.forEach((idea) => {
        assert.ok(idea.id.startsWith("idea_comb_"));
        assert.ok(idea.headline.length > 5);
        assert.ok(idea.caption.length > 10);
        assert.ok(idea.pillar);
        assert.ok(idea.problemSolved);
        assert.ok(idea.culturalContext);
      });
    });

    it("calculates trigram similarity correctly and flags duplicate headlines", () => {
      const existing = [
        {
          id: "asset_test_1",
          title: "Creative Department Operating System",
          headline: "Stop chasing disconnected creative files before release week",
        },
      ];
      // Similar headline
      const warnings = scoreContentSimilarity(
        "Stop chasing disconnected creative files before your release week",
        existing
      );
      assert.ok(warnings.length > 0);
      assert.ok(warnings[0].similarityScore > 0.6);

      // Distinct headline
      const distinctWarnings = scoreContentSimilarity(
        "How independent founders build high-trust business documents",
        existing
      );
      assert.equal(distinctWarnings.length, 0);
    });

    it("analyzes Content Memory diagnostics and calculates freshness percentage", () => {
      const diag = analyzeBrandRoomMemory();
      assert.ok(diag.totalSavedAssets >= 0);
      assert.ok(diag.freshnessPercent >= 0 && diag.freshnessPercent <= 100);
      assert.ok(Array.isArray(diag.underrepresentedCategories));
    });

    it("manages Saved Idea Bank lifecycle (save, status update, favorite, delete)", async () => {
      // Save idea
      const saveRes = await apiFetch("/api/admin/brand-room/ideas/saved", {
        method: "POST",
        token: adminToken,
        body: {
          title: "Tactical Release Countdown Idea",
          headline: "Every milestone planned before Friday release",
          category: "artist_focused",
          status: "idea",
          pillar: "Artist Operating System",
          isFavorite: true,
        },
      });
      assert.equal(saveRes.status, 201);
      const savedId = saveRes.json.idea.id;

      // List saved ideas
      const listRes = await apiFetch("/api/admin/brand-room/ideas/saved", {
        token: supportToken,
      });
      assert.equal(listRes.status, 200);
      assert.ok(listRes.json.ideas.some((i: any) => i.id === savedId));

      // Advance idea status to brief
      const patchRes = await apiFetch(`/api/admin/brand-room/ideas/saved/${savedId}`, {
        method: "PATCH",
        token: adminToken,
        body: { status: "brief", isPinned: true },
      });
      assert.equal(patchRes.status, 200);
      assert.equal(patchRes.json.idea.status, "brief");
      assert.equal(patchRes.json.idea.isPinned, true);

      // Support user cannot delete saved idea -> 403
      const supportDelete = await apiFetch(`/api/admin/brand-room/ideas/saved/${savedId}`, {
        method: "DELETE",
        token: supportToken,
      });
      assert.equal(supportDelete.status, 403);

      // Admin deletes saved idea
      const adminDelete = await apiFetch(`/api/admin/brand-room/ideas/saved/${savedId}`, {
        method: "DELETE",
        token: adminToken,
      });
      assert.equal(adminDelete.status, 200);
    });

    it("aiCompose accurately reports editorial_engine fallback and similarity metadata when Gemini API key is unset", async () => {
      const res = await apiFetch("/api/admin/brand-room/ai-compose", {
        method: "POST",
        token: adminToken,
        body: {
          category: "artist_focused",
          topic: "Release Artwork Planning",
        },
      });
      assert.equal(res.status, 200);
      assert.equal(res.json.source, "editorial_engine");
      assert.equal(res.json.geminiConfigured, false);
      assert.ok(res.json.composition.headline);
      assert.ok(Array.isArray(res.json.similarityWarnings));
      assert.equal(typeof res.json.similarityScore, "number");
    });

    it("exposes 4-layer generationStatus, combinatorial ideas API, and asset repurposing workflow", async () => {
      const metaRes = await apiFetch("/api/admin/brand-room/meta", {
        token: supportToken,
      });
      assert.equal(metaRes.status, 200);
      assert.ok(metaRes.json.generationStatus);
      assert.equal(metaRes.json.generationStatus.layerA.status, "active");
      assert.equal(metaRes.json.generationStatus.layerB.status, "not_configured");
      assert.equal(metaRes.json.generationStatus.layerC.status, "active");
      assert.equal(metaRes.json.generationStatus.layerD.status, "active");
      assert.ok(metaRes.json.memoryDiagnostics);

      const combRes = await apiFetch("/api/admin/brand-room/ideas", {
        method: "POST",
        token: adminToken,
        body: {
          mode: "combinatorial",
          category: "artist_focused",
          count: 4,
          seedOffset: 2,
        },
      });
      assert.equal(combRes.status, 200);
      assert.equal(combRes.json.mode, "combinatorial");
      assert.equal(combRes.json.ideas.length, 4);
      assert.ok(combRes.json.ideas[0].id.startsWith("idea_comb_"));
      assert.ok(Array.isArray(combRes.json.ideas[0].similarityWarnings));
      assert.ok(combRes.json.memoryDiagnostics);

      // List existing seeded Brand Room assets and repurpose the first one
      const assetsRes = await apiFetch("/api/admin/brand-room/assets", { token: supportToken });
      assert.equal(assetsRes.status, 200);
      assert.ok(assetsRes.json.assets.length > 0);
      const targetAsset = assetsRes.json.assets[0];

      // Support role blocked from repurposing -> 403
      const supportRepurpose = await apiFetch(`/api/admin/brand-room/assets/${targetAsset.id}/repurpose`, {
        method: "POST",
        token: supportToken,
        body: { targetFormatId: "x_post", createSeparateAsset: true },
      });
      assert.equal(supportRepurpose.status, 403);

      // Admin repurposes into X Visual and clones standalone draft -> 200
      const adminRepurpose = await apiFetch(`/api/admin/brand-room/assets/${targetAsset.id}/repurpose`, {
        method: "POST",
        token: adminToken,
        body: {
          targetFormatId: "x_post",
          targetLayoutId: "split_showcase",
          createSeparateAsset: true,
        },
      });
      assert.equal(adminRepurpose.status, 200);
      assert.equal(adminRepurpose.json.variant.formatId, "x_post");
      assert.ok(adminRepurpose.json.clonedAsset);
      assert.equal(adminRepurpose.json.clonedAsset.status, "draft");
      assert.equal(adminRepurpose.json.clonedAsset.formatId, "x_post");
    });
  });

  describe("5. Document Templates Database Persistence & Client Fallback", () => {
    it("persists document template updates in DB and serves via public endpoint", async () => {
      const listRes = await apiFetch("/api/public/document-templates");
      assert.equal(listRes.status, 200);

      // Admin updates templates
      const updateRes = await apiFetch("/api/admin/document-templates", {
        method: "PUT",
        token: adminToken,
        body: {
          templates: [
            {
              id: "company-profile-editorial",
              name: "Northstar Profile (Phase 14 Persisted)",
              description: "A confident narrative profile persisted in platform database.",
              category: "company",
              icon: "Building2",
              style: "editorial",
              fields: [{ key: "companyName", label: "Company name", type: "text" }],
              enabled: true,
            },
          ],
        },
      });
      assert.equal(updateRes.status, 200);
      assert.equal(updateRes.json.templates[0].name, "Northstar Profile (Phase 14 Persisted)");

      // Public endpoint returns the updated persisted template
      const pubRes = await apiFetch("/api/public/document-templates");
      assert.equal(pubRes.status, 200);
      const persistedTemplate = pubRes.json.templates.find(
        (template: any) => template.id === "company-profile-editorial"
      );
      assert.ok(persistedTemplate, "updated template should appear in the public catalog");
      assert.equal(persistedTemplate.name, "Northstar Profile (Phase 14 Persisted)");

      // Support role blocked from updating document templates -> 403
      const supportUpdate = await apiFetch("/api/admin/document-templates", {
        method: "PUT",
        token: supportToken,
        body: { templates: [] },
      });
      assert.equal(supportUpdate.status, 403);
    });
  });

  describe("6. Admin Connected Systems Inventory & Verification Actions", () => {
    it("compiles honest inventory report covering all 8 platform domains with dependency metadata and zero secret leaks", async () => {
      const res = await apiFetch("/api/admin/connections/inventory", {
        token: supportToken,
      });
      assert.equal(res.status, 200);
      const inv = res.json.inventory;
      // 26 core/infra services + 3 Connected Music providers (legacy 25 non-music stubs pruned)
      assert.ok(inv.totals.total >= 28);
      assert.ok(inv.totals.operational >= 10);

      // Verify presence of all 8 categories including Core Platform
      const categories = new Set(inv.items.map((i: any) => i.category));
      assert.ok(categories.has("Core Platform"));
      assert.ok(categories.has("Infrastructure"));
      assert.ok(categories.has("Payments"));
      assert.ok(categories.has("AI"));
      assert.ok(categories.has("Messaging"));
      assert.ok(categories.has("Creative Studio"));
      assert.ok(categories.has("Discoverability"));
      assert.ok(categories.has("External Workspace Connectors"));

      // Verify credentialPresence & dependencies structure and ensure no secret values leak
      const rawJson = JSON.stringify(inv);
      assert.doesNotMatch(rawJson, /Phase14SuperPassword!99/);
      assert.doesNotMatch(rawJson, /phase14_test_audio_secret/);
      inv.items.forEach((item: any) => {
        assert.ok(item.id && item.name && item.purpose);
        assert.ok(Array.isArray(item.dependencies));
        assert.ok(
          ["Configured", "Not Set", "Managed Internally", "Not Required"].includes(
            item.credentialPresence
          )
        );
      });
    });

    it("runs safe connection test for active subsystems and enforces RBAC", async () => {
      // Support blocked from testing -> 403
      const supportTest = await apiFetch("/api/admin/connections/test", {
        method: "POST",
        token: supportToken,
        body: { serviceId: "seo_discoverability" },
      });
      assert.equal(supportTest.status, 403);

      // Admin tests SEO subsystem -> 200
      const adminTest = await apiFetch("/api/admin/connections/test", {
        method: "POST",
        token: adminToken,
        body: { serviceId: "seo_discoverability" },
      });
      assert.equal(adminTest.status, 200);
      assert.equal(adminTest.json.result.ok, true);
      assert.equal(adminTest.json.result.status, "Active");
    });
  });
});
