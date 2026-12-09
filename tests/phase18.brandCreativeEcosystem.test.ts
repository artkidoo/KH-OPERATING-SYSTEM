import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type http from "node:http";
import type { AddressInfo } from "node:net";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-phase18-"));
const tempDbPath = path.join(tempDir, "phase18_db.json");
const tempAudioDir = path.join(tempDir, "private_audio");
fs.mkdirSync(tempAudioDir, { recursive: true });

process.env.NODE_ENV = "test";
process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;
process.env.KEEDOHUB_PRIVATE_AUDIO_DIR = tempAudioDir;
process.env.KEEDOHUB_AUDIO_SIGNING_SECRET = "phase18_test_audio_secret_0123456789abcdef";
process.env.ADMIN_BOOTSTRAP_EMAIL = "superadmin@keedohub.test";
process.env.ADMIN_BOOTSTRAP_PASSWORD = "Phase18SuperPassword!99";
process.env.AUTH_RATE_LIMIT_PER_MIN = "1000";
delete process.env.GEMINI_API_KEY;

const { JsonStore, setActiveStore, resetActiveStore } = await import("../server/db/persistence");
const { db } = await import("../server/db");
const { createApiApp } = await import("../server/app");
const { notificationService } = await import("../server/notifications/notificationService");
const { resetRateLimitBuckets } = await import("../server/security/guards");
const {
  BRAND_CREATIVE_FORMATS,
  BRAND_CREATIVE_TREATMENTS,
  DEFAULT_BRAND_CREATIVE_COLLECTIONS,
  DEFAULT_BRAND_CREATIVE_TEMPLATES,
} = await import("../server/domain/brandCreativeCatalog");
const {
  buildNeutralArtboardSvgMarkup,
  deriveMemberBrandPalettes,
} = await import("../src/utils/creativeArtboardEngine");
const { buildMemberArtboardConfig } = await import("../src/components/brand/memberBrandRenderer");
const { buildBrandRoomSvgMarkup } = await import("../src/components/admin/brandRoomRenderer");

// Valid 1x1 transparent PNG base64 URI for Save-to-My-Work raster tests
const SAMPLE_PNG_DATA_URL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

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

describe("Phase 18 — Brand Creative Ecosystem: Catalog Governance, Neutral Brand Renderer, Quotas & RBAC", () => {
  let superToken = "";
  let adminToken = "";
  let supportToken = "";
  let artistToken = "";
  let artistWorkspaceId = "";
  let brandToken = "";
  let brandWorkspaceId = "";
  let otherBrandToken = "";
  let otherBrandWorkspaceId = "";
  let brandViewerToken = "";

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
        password: "Phase18SuperPassword!99",
      },
    });
    assert.equal(superLogin.status, 200);
    superToken = superLogin.json.token;

    const artistSignup = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "artist.p18@keedohub.test",
        password: "ArtistPassword!18",
        fullName: "Nadia Sound",
        identityType: "artist",
      },
    });
    assert.equal(artistSignup.status, 201);
    artistToken = artistSignup.json.token;
    artistWorkspaceId = artistSignup.json.workspaces[0].id;

    const brandSignup = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "brand.p18@keedohub.test",
        password: "BrandPassword!18",
        fullName: "Zuri Bistro",
        identityType: "brand",
      },
    });
    assert.equal(brandSignup.status, 201);
    brandToken = brandSignup.json.token;
    brandWorkspaceId = brandSignup.json.workspaces[0].id;

    // Seed tenant Brand DNA so copy hydration & palette derivation are realistic
    const coreRes = await apiFetch(`/api/workspaces/${brandWorkspaceId}/brand-core`, {
      method: "PUT",
      token: brandToken,
      body: {
        brandName: "Zuri Bistro",
        tagline: "Wood-fired seasonal plates in Victoria Island",
        industry: "restaurant_hospitality",
        audience: "Design-forward diners & Friday supper club guests",
        positioning: "Editorial seasonal dining without formal stiffness",
        geographicMarket: "Lagos, Nigeria",
      },
    });
    assert.ok(coreRes.status === 200 || coreRes.status === 201);

    const dnaRes = await apiFetch(`/api/workspaces/${brandWorkspaceId}/brand-dna`, {
      method: "PUT",
      token: brandToken,
      body: {
        identity: "Zuri Bistro",
        tagline: "Wood-fired seasonal plates in Victoria Island",
        businessCategory: "restaurant_hospitality",
        audience: "Design-forward diners & Friday supper club guests",
        positioning: "Editorial seasonal dining without formal stiffness",
        geographicMarket: "Lagos, Nigeria",
        primaryColor: "#1E293B",
        secondaryColor: "#78350F",
        accentColor: "#D97706",
      },
    });
    assert.ok(dnaRes.status === 200 || dnaRes.status === 201);

    const otherBrandSignup = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "otherbrand.p18@keedohub.test",
        password: "OtherBrandPassword!18",
        fullName: "PayGrid Core",
        identityType: "brand",
      },
    });
    assert.equal(otherBrandSignup.status, 201);
    otherBrandToken = otherBrandSignup.json.token;
    otherBrandWorkspaceId = otherBrandSignup.json.workspaces[0].id;

    const viewerSignup = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "viewer.p18@keedohub.test",
        password: "ViewerPassword!18",
        fullName: "Zuri Viewer",
        identityType: "brand",
      },
    });
    assert.equal(viewerSignup.status, 201);
    brandViewerToken = viewerSignup.json.token;
    db.addWorkspaceMember(brandWorkspaceId, {
      userId: viewerSignup.json.user.id,
      name: viewerSignup.json.user.fullName,
      email: viewerSignup.json.user.email,
      role: "viewer",
      status: "active",
    });

    const adminSignup = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "ops.admin.p18@keedohub.test",
        password: "OpsAdminPassword!18",
        fullName: "Catalog Director",
        identityType: "brand",
      },
    });
    assert.equal(adminSignup.status, 201);

    const supportSignup = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "ops.support.p18@keedohub.test",
        password: "SupportPassword!18",
        fullName: "Catalog Reviewer",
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
      body: { email: "ops.admin.p18@keedohub.test", password: "OpsAdminPassword!18" },
    });
    adminToken = adminLogin.json.token;

    const supportLogin = await apiFetch("/api/auth/login", {
      method: "POST",
      body: { email: "ops.support.p18@keedohub.test", password: "SupportPassword!18" },
    });
    supportToken = supportLogin.json.token;
  });

  after(async () => {
    await notificationService.stopOutboxWorker();
    if (server) {
      server.closeAllConnections?.();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
    await db.shutdown().catch(() => undefined);
    resetActiveStore();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it("1. Enforces v16 migration idempotency and multi-tenant + Artist/Brand + role isolation", async () => {
    // Unauthenticated blocked
    const unauthCatalog = await apiFetch(`/api/workspaces/${brandWorkspaceId}/brand-creative/catalog`);
    assert.equal(unauthCatalog.status, 401);

    const unauthAdmin = await apiFetch("/api/admin/brand-catalog/overview");
    assert.equal(unauthAdmin.status, 401);

    // Artist workspace blocked from Brand Creative Studio
    const artistAttempt = await apiFetch(
      `/api/workspaces/${artistWorkspaceId}/brand-creative/catalog`,
      { token: artistToken }
    );
    assert.equal(artistAttempt.status, 403);

    // Cross-tenant brand user blocked from Zuri Bistro's studio
    const crossTenant = await apiFetch(
      `/api/workspaces/${brandWorkspaceId}/brand-creative/catalog`,
      { token: otherBrandToken }
    );
    assert.equal(crossTenant.status, 403);

    // Seed counts verified
    const memberCatalog = await apiFetch(
      `/api/workspaces/${brandWorkspaceId}/brand-creative/catalog`,
      { token: brandToken }
    );
    assert.equal(memberCatalog.status, 200);
    assert.ok(memberCatalog.json.collections.length >= DEFAULT_BRAND_CREATIVE_COLLECTIONS.length);
    assert.ok(memberCatalog.json.templates.length >= DEFAULT_BRAND_CREATIVE_TEMPLATES.length);

    // Viewer can read catalog, cannot create projects / save / export / run AI copy
    const viewerRead = await apiFetch(
      `/api/workspaces/${brandWorkspaceId}/brand-creative/catalog`,
      { token: brandViewerToken }
    );
    assert.equal(viewerRead.status, 200);

    const firstFreeTpl = memberCatalog.json.templates.find((t: any) => t.tierAccess === "free");
    assert.ok(firstFreeTpl);

    const viewerCreate = await apiFetch(
      `/api/workspaces/${brandWorkspaceId}/brand-creative/projects`,
      {
        method: "POST",
        token: brandViewerToken,
        body: { title: "Viewer Blocked Draft", templateId: firstFreeTpl.id },
      }
    );
    assert.equal(viewerCreate.status, 403);

    const viewerAi = await apiFetch(
      `/api/workspaces/${brandWorkspaceId}/brand-creative/ai-copy`,
      {
        method: "POST",
        token: brandViewerToken,
        body: { templateId: firstFreeTpl.id, focus: "Promo" },
      }
    );
    assert.equal(viewerAi.status, 403);

    // Support admin can inspect catalog overview read-only, blocked on mutations
    const supportOverview = await apiFetch("/api/admin/brand-catalog/overview", {
      token: supportToken,
    });
    assert.equal(supportOverview.status, 200);

    const supportMutate = await apiFetch("/api/admin/brand-catalog/collections", {
      method: "POST",
      token: supportToken,
      body: { name: "Blocked Collection" },
    });
    assert.equal(supportMutate.status, 403);
  });

  it("2. Isolates draft/staging/retired catalog directions from members and preserves admin edits across DB reloads", async () => {
    const createStagingRes = await apiFetch("/api/admin/brand-catalog/templates", {
      method: "POST",
      token: adminToken,
      body: {
        name: "Autumn Menu Tasting Drop",
        collectionId: DEFAULT_BRAND_CREATIVE_COLLECTIONS[1].id,
        objective: "promotion",
        contentType: "social_post",
        recommendedIndustries: ["restaurant_hospitality"],
        tierAccess: "free",
        status: "staging",
        layoutId: "swiss_editorial",
        defaultFormatId: "portrait_4_5",
        supportedFormats: ["sq_1_1", "portrait_4_5", "story_9_16"],
        defaultTreatmentId: "paper_grain",
        defaultCopy: {
          eyebrowTemplate: "{{BRAND_UPPER}} · SEASONAL MENU",
          headlineTemplate: "{{BRAND_NAME}}: Reserve {{PRODUCT_OR_TAGLINE}}",
          subheadlineTemplate: "Curated menu drop for {{AUDIENCE}}",
          ctaLabel: "Reserve Table",
          categoryLabel: "HOSPITALITY",
        },
      },
    });
    assert.equal(createStagingRes.status, 201);
    const tplId = createStagingRes.json.template.id;
    assert.equal(createStagingRes.json.template.status, "staging");

    // Member catalog must NOT include staging direction
    const catalogBeforePublish = await apiFetch(
      `/api/workspaces/${brandWorkspaceId}/brand-creative/catalog`,
      { token: brandToken }
    );
    assert.equal(
      catalogBeforePublish.json.templates.some((t: any) => t.id === tplId),
      false,
      "Staging templates must remain invisible to members"
    );

    // Creating a project from a staging template must be rejected (404)
    const blockedCreate = await apiFetch(
      `/api/workspaces/${brandWorkspaceId}/brand-creative/projects`,
      {
        method: "POST",
        token: brandToken,
        body: { title: "Should Fail", templateId: tplId },
      }
    );
    assert.equal(blockedCreate.status, 404);

    // Publish template via lifecycle transition
    const publishRes = await apiFetch(`/api/admin/brand-catalog/templates/${tplId}/status`, {
      method: "POST",
      token: adminToken,
      body: { status: "published", note: "Approved in multi-brand QA preview" },
    });
    assert.equal(publishRes.status, 200);
    assert.equal(publishRes.json.template.status, "published");
    assert.ok(publishRes.json.template.version >= 2);

    // Member catalog immediately displays newly published direction hydrated with Zuri Bistro DNA
    const catalogAfterPublish = await apiFetch(
      `/api/workspaces/${brandWorkspaceId}/brand-creative/catalog`,
      { token: brandToken }
    );
    const publishedCard = catalogAfterPublish.json.templates.find((t: any) => t.id === tplId);
    assert.ok(publishedCard);
    assert.ok(publishedCard.hydratedPreviewDesign.headline.includes("Zuri Bistro"));
    assert.ok(publishedCard.industryMatchScore >= 70);

    // Delete one seeded template & re-run DB initialization to confirm v16 migration does not resurrect deleted seeds
    const deletedSeedId = DEFAULT_BRAND_CREATIVE_TEMPLATES[0].id;
    const delSeedRes = await apiFetch(`/api/admin/brand-catalog/templates/${deletedSeedId}`, {
      method: "DELETE",
      token: adminToken,
    });
    assert.equal(delSeedRes.status, 200);

    await db.reloadFromActiveStore();
    await db.initialize();

    const adminAfterReload = await apiFetch("/api/admin/brand-catalog/overview", {
      token: adminToken,
    });
    assert.equal(
      adminAfterReload.json.templates.some((t: any) => t.id === deletedSeedId),
      false,
      "Deleted seeded template must not be resurrected by v16 migration"
    );
    assert.equal(
      adminAfterReload.json.templates.some((t: any) => t.id === tplId),
      true,
      "Published admin template must persist cleanly across reload"
    );

    // Retire the custom template and verify it hides from catalog
    const retireRes = await apiFetch(`/api/admin/brand-catalog/templates/${tplId}/status`, {
      method: "POST",
      token: adminToken,
      body: { status: "retired" },
    });
    assert.equal(retireRes.status, 200);
    const catalogAfterRetire = await apiFetch(
      `/api/workspaces/${brandWorkspaceId}/brand-creative/catalog`,
      { token: brandToken }
    );
    assert.equal(
      catalogAfterRetire.json.templates.some((t: any) => t.id === tplId),
      false
    );
  });

  it("keeps hidden directions out of AI copy while preserving saved project capabilities", async () => {
    const workspace = otherBrandWorkspaceId;
    const catalogPath = `/api/workspaces/${workspace}/brand-creative/catalog`;
    const projectPath = `/api/workspaces/${workspace}/brand-creative/projects`;
    const copyPath = `/api/workspaces/${workspace}/brand-creative/ai-copy`;
    const collection = await apiFetch("/api/admin/brand-catalog/collections", {
      method: "POST", token: adminToken, body: { name: "Private schedule test", status: "published" },
    });
    assert.equal(collection.status, 201);
    const collectionId = collection.json.collection.id;
    const createdTemplate = await apiFetch("/api/admin/brand-catalog/templates", {
      method: "POST", token: adminToken,
      body: {
        name: "Private schedule direction", collectionId, status: "published", tierAccess: "free",
        supportedFormats: ["sq_1_1", "portrait_4_5", "story_9_16"],
        defaultFormatId: "sq_1_1", supportsImageSlot: false,
        defaultCopy: { headlineTemplate: "SECRET UPCOMING COPY" },
      },
    });
    assert.equal(createdTemplate.status, 201);
    const template = createdTemplate.json.template;
    const makeProject = () => apiFetch(projectPath, {
      method: "POST", token: otherBrandToken, body: { title: "Saved direction", templateId: template.id },
    });
    const saved = await makeProject();
    const legacy = await makeProject();
    assert.equal(saved.status, 201);
    assert.equal(legacy.status, 201);
    assert.deepEqual(saved.json.project.templateCapabilities.supportedFormats, template.supportedFormats);
    db.updateBrandCreativeProject(legacy.json.project.id, workspace, { templateCapabilities: undefined });

    const patchCollection = (body: any) => apiFetch(`/api/admin/brand-catalog/collections/${collectionId}`, {
      method: "PATCH", token: adminToken, body,
    });
    const copy = (templateId: any) => apiFetch(copyPath, {
      method: "POST", token: otherBrandToken, body: { templateId },
    });
    const before = await apiFetch(catalogPath, { token: otherBrandToken });
    const beforeUsage = before.json.quota.generationsUsed;
    for (const change of [
      { status: "published", releaseAt: "2099-01-01T00:00:00Z" },
      { status: "published", releaseAt: "2000-01-01T00:00:00Z", retireAt: "2001-01-01T00:00:00Z" },
      { status: "draft", releaseAt: null, retireAt: null },
      { status: "retired" },
    ]) {
      const patched = await patchCollection(change);
      assert.equal(patched.status, 200);
      const rejected = await copy(template.id);
      assert.equal(rejected.status, 404);
      assert.equal(JSON.stringify(rejected.json).includes("SECRET UPCOMING COPY"), false);
    }
    assert.equal((await copy("not-a-template")).status, 404);
    const hiddenCatalog = await apiFetch(catalogPath, { token: otherBrandToken });
    assert.equal(hiddenCatalog.json.quota.generationsUsed, beforeUsage);
    assert.equal(hiddenCatalog.json.templates.some((item: any) => item.id === template.id), false);
    const savedView = hiddenCatalog.json.projects.find((p: any) => p.id === saved.json.project.id);
    const legacyView = hiddenCatalog.json.projects.find((p: any) => p.id === legacy.json.project.id);
    assert.deepEqual(savedView.templateCapabilities.supportedFormats, template.supportedFormats);
    assert.deepEqual(legacyView.templateCapabilities.supportedFormats, template.supportedFormats);
    assert.equal(JSON.stringify(legacyView.templateCapabilities).includes("SECRET UPCOMING COPY"), false);
    const { getProjectSupportedFormats } = await import("../src/utils/brandCreativeProject");
    assert.deepEqual(getProjectSupportedFormats(savedView, null, "sq_1_1"), template.supportedFormats);
    assert.deepEqual(getProjectSupportedFormats(legacyView, null, "sq_1_1"), template.supportedFormats);
    assert.equal((await apiFetch(catalogPath, { token: brandToken })).status, 403);
    const update = await apiFetch(`${projectPath}/${legacyView.id}`, {
      method: "PUT", token: otherBrandToken, body: { title: "Still editable" },
    });
    assert.deepEqual(update.json.project.templateCapabilities.supportedFormats, template.supportedFormats);
    const genericCopy = await apiFetch(copyPath, { method: "POST", token: otherBrandToken, body: {} });
    assert.equal(genericCopy.status, 200);

    await patchCollection({ status: "published", releaseAt: null, retireAt: null });
    const allowed = await copy(template.id);
    assert.equal(allowed.status, 200);
    assert.equal(allowed.json.copy.headline, "SECRET UPCOMING COPY");
    const pro = before.json.templates.find((item: any) => item.tierAccess === "pro");
    assert.equal((await copy(pro.id)).status, 403);
    await apiFetch(`/api/admin/workspaces/${workspace}/membership`, {
      method: "POST", token: adminToken, body: { tier: "pro", reason: "Saved project test" },
    });
    assert.equal((await copy(pro.id)).status, 200);
    await patchCollection({ status: "retired" });
    const batch = await apiFetch(`/api/workspaces/${workspace}/brand-creative/exports`, {
      method: "POST", token: otherBrandToken,
      body: { projectId: legacyView.id, exportType: "batch_pack", count: template.supportedFormats.length },
    });
    assert.equal(batch.status, 200);
    assert.deepEqual(batch.json.project.templateCapabilities.supportedFormats, template.supportedFormats);
    await apiFetch(`/api/admin/brand-catalog/templates/${template.id}`, { method: "DELETE", token: adminToken });
    const afterDeletion = await apiFetch(catalogPath, { token: otherBrandToken });
    assert.deepEqual(afterDeletion.json.projects.find((p: any) => p.id === savedView.id).templateCapabilities.supportedFormats, template.supportedFormats);
  });

  it("3. Enforces Pro gating, unsafe image URL sanitization, My Work raster saving, quotas & AI copy fallback", async () => {
    const catalogRes = await apiFetch(
      `/api/workspaces/${brandWorkspaceId}/brand-creative/catalog`,
      { token: brandToken }
    );
    assert.equal(catalogRes.status, 200);
    const freeTpl = catalogRes.json.templates.find((t: any) => t.tierAccess === "free");
    const proTpl = catalogRes.json.templates.find((t: any) => t.tierAccess === "pro");
    assert.ok(freeTpl);
    assert.ok(proTpl);
    assert.equal(proTpl.lockedByPlan, true);

    // Free plan blocked from Pro direction
    const proBlocked = await apiFetch(
      `/api/workspaces/${brandWorkspaceId}/brand-creative/projects`,
      {
        method: "POST",
        token: brandToken,
        body: { title: "Pro Locked Test", templateId: proTpl.id },
      }
    );
    assert.equal(proBlocked.status, 403);
    assert.equal(proBlocked.json.code, "PRO_PLAN_REQUIRED");

    // Free plan blocked from Pro multi-format batch_pack export
    const batchBlocked = await apiFetch(
      `/api/workspaces/${brandWorkspaceId}/brand-creative/exports`,
      {
        method: "POST",
        token: brandToken,
        body: { templateId: freeTpl.id, exportType: "batch_pack", count: 4 },
      }
    );
    assert.equal(batchBlocked.status, 403);
    assert.equal(batchBlocked.json.code, "PRO_PLAN_REQUIRED");

    // Unsafe imageUrl in design rejected (SVG XSS / javascript:)
    const unsafeImgCreate = await apiFetch(
      `/api/workspaces/${brandWorkspaceId}/brand-creative/projects`,
      {
        method: "POST",
        token: brandToken,
        body: {
          title: "Bad Image Draft",
          templateId: freeTpl.id,
          design: { imageUrl: "data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=" },
        },
      }
    );
    assert.equal(unsafeImgCreate.status, 400);

    // Valid Free project creation + update + My Work Save
    const createRes = await apiFetch(
      `/api/workspaces/${brandWorkspaceId}/brand-creative/projects`,
      {
        method: "POST",
        token: brandToken,
        body: {
          title: "Zuri Bistro Autumn Launch",
          templateId: freeTpl.id,
          activeFormatId: "portrait_4_5",
          design: {
            eyebrow: "ZURI BISTRO · VICTORIA ISLAND",
            headline: "Wood-Fired Fridays",
            subheadline: "Seasonal tasting menu & vinyl sets",
            ctaLabel: "Reserve Table",
            layoutId: "swiss_editorial",
            paletteVariant: "brand_dark",
            treatmentIds: ["paper_grain", "frame_rule"],
          },
        },
      }
    );
    assert.equal(createRes.status, 201);
    const projectId = createRes.json.project.id;
    assert.equal(createRes.json.quota.generationsUsed, 1);

    // Reject SVG payload when saving to My Work
    const badSave = await apiFetch(
      `/api/workspaces/${brandWorkspaceId}/brand-creative/projects/${projectId}/save-to-library`,
      {
        method: "POST",
        token: brandToken,
        body: {
          name: "Bad SVG Asset",
          imageDataUrl: "data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=",
        },
      }
    );
    assert.equal(badSave.status, 400);

    // Accept PNG raster payload and persist to My Work Asset Library
    const goodSave = await apiFetch(
      `/api/workspaces/${brandWorkspaceId}/brand-creative/projects/${projectId}/save-to-library`,
      {
        method: "POST",
        token: brandToken,
        body: {
          name: "Zuri Bistro Portrait Poster",
          formatId: "portrait_4_5",
          imageDataUrl: SAMPLE_PNG_DATA_URL,
        },
      }
    );
    assert.equal(goodSave.status, 201);
    assert.equal(goodSave.json.asset.category, "brand");
    assert.equal(goodSave.json.asset.metadata.source, "brand_creative_studio");
    assert.ok(goodSave.json.project.savedAssetIds.includes(goodSave.json.asset.id));

    const assetsRes = await apiFetch(`/api/workspaces/${brandWorkspaceId}/assets`, {
      token: brandToken,
    });
    assert.equal(assetsRes.status, 200);
    assert.ok(
      assetsRes.json.assets.some((a: any) => a.id === goodSave.json.asset.id),
      "Saved studio asset must appear inside workspace My Work assets"
    );

    // AI Copy Adaptor deterministic Brand DNA fallback when Gemini key absent
    const aiCopyRes = await apiFetch(
      `/api/workspaces/${brandWorkspaceId}/brand-creative/ai-copy`,
      {
        method: "POST",
        token: brandToken,
        body: {
          templateId: freeTpl.id,
          focus: "Friday Supper Club Table Reservations",
        },
      }
    );
    assert.equal(aiCopyRes.status, 200);
    assert.equal(aiCopyRes.json.source, "brand-dna-structured-fallback");
    assert.ok(aiCopyRes.json.copy.eyebrow.includes("ZURI BISTRO"));
    assert.ok(aiCopyRes.json.copy.headline.includes("Friday Supper Club"));
    assert.equal(aiCopyRes.json.quota.generationsUsed, 2);

    // Upgrade Zuri Bistro to Brand Pro via admin entitlement endpoint -> Pro template & batch_pack unlock
    const upgradeRes = await apiFetch(`/api/admin/workspaces/${brandWorkspaceId}/membership`, {
      method: "POST",
      token: adminToken,
      body: { tier: "pro", reason: "Phase 18 acceptance test" },
    });
    assert.equal(upgradeRes.status, 200);

    const proProjectRes = await apiFetch(
      `/api/workspaces/${brandWorkspaceId}/brand-creative/projects`,
      {
        method: "POST",
        token: brandToken,
        body: { title: "Pro Multi-Format Hero", templateId: proTpl.id },
      }
    );
    assert.equal(proProjectRes.status, 201);
    assert.equal(proProjectRes.json.quota.canUseProTemplates, true);

    const batchOk = await apiFetch(
      `/api/workspaces/${brandWorkspaceId}/brand-creative/exports`,
      {
        method: "POST",
        token: brandToken,
        body: { projectId, templateId: proTpl.id, exportType: "batch_pack", count: 4 },
      }
    );
    assert.equal(batchOk.status, 200);
    assert.equal(batchOk.json.quota.exportsUsed, 4);

    // Check generation quota enforcement by saturating remaining free/pro limit cleanly
    const proLimit = proProjectRes.json.quota.generationsLimit;
    const currentUsed = proProjectRes.json.quota.generationsUsed;
    for (let i = currentUsed; i < proLimit; i++) {
      db.recordBrandCreativeUsage({
        workspaceId: brandWorkspaceId,
        userId: "quota_test",
        kind: "generation",
        count: 1,
      });
    }
    const quotaExceeded = await apiFetch(
      `/api/workspaces/${brandWorkspaceId}/brand-creative/projects`,
      {
        method: "POST",
        token: brandToken,
        body: { title: "Over Quota Draft", templateId: freeTpl.id },
      }
    );
    assert.equal(quotaExceeded.status, 403);
    assert.equal(quotaExceeded.json.code, "GENERATION_QUOTA_EXCEEDED");

    // Verify Admin Catalog Audit Logs captured lifecycle transitions
    const adminOverview = await apiFetch("/api/admin/brand-catalog/overview", {
      token: adminToken,
    });
    assert.equal(adminOverview.status, 200);
    const actions = (adminOverview.json.auditLogs || []).map((l: any) => l.action);
    assert.ok(actions.includes("BRAND_CATALOG_TEMPLATE_CREATED"));
    assert.ok(actions.includes("BRAND_CATALOG_TEMPLATE_STATUS_CHANGED"));
    assert.ok(actions.includes("BRAND_CATALOG_TEMPLATE_DELETED"));

    // Verify Phase 15 Documents & Phase 16 Brand Room remain completely undisturbed
    const docStudio = await apiFetch("/api/admin/document-studio/overview", { token: superToken });
    assert.equal(docStudio.status, 200);
    const brandRoom = await apiFetch("/api/admin/brand-room/motion", { token: superToken });
    assert.equal(brandRoom.status, 200);
  });

  it("4. Renders neutral multi-format SVG exports for member brands with zero KeedoHub leaks & preserves Brand Room output", () => {
    const startMs = performance.now();

    const zuriPlan = {
      brandProfile: {
        brandName: "Zuri Bistro",
        tagline: "Wood-fired seasonal dining",
        industry: "restaurant_hospitality",
        industryLabel: "Restaurant & Hospitality",
        geographicMarket: "Lagos",
      },
      designTokens: {
        brandName: "Zuri Bistro",
        tagline: "Wood-fired seasonal dining",
        primaryColor: "#1E293B",
        secondaryColor: "#78350F",
        accentColor: "#D97706",
      },
    } as any;

    const palettes = deriveMemberBrandPalettes(zuriPlan.designTokens);
    assert.ok(palettes.brand_dark);
    assert.ok(palettes.brand_light);
    assert.ok(palettes.brand_primary);
    assert.ok(palettes.brand_secondary);

    for (const fmt of BRAND_CREATIVE_FORMATS) {
      const cfg = buildMemberArtboardConfig({
        design: {
          eyebrow: "ZURI BISTRO · SEASONAL EDIT",
          headline: "Friday Wood-Fired Tasting Table",
          subheadline: "Limited seats in Victoria Island.",
          bodyCopy: "Five hearth-cooked courses with natural pairings.",
          ctaLabel: "Reserve Table",
          categoryLabel: "HOSPITALITY",
          layoutId: "swiss_editorial",
          illustrationId: "abstract_editorial_sculpture",
          paletteVariant: "brand_dark",
          treatmentIds: BRAND_CREATIVE_TREATMENTS.map((t) => t.id),
          showLogo: true,
          showFooterContact: true,
        },
        format: fmt,
        plan: zuriPlan,
      });

      const svg = buildNeutralArtboardSvgMarkup(cfg.spec, cfg.format, cfg.palette, cfg.identity);
      assert.ok(svg.includes("<svg "));
      assert.ok(svg.includes(`viewBox="0 0 ${fmt.width} ${fmt.height}"`));
      assert.ok(svg.includes("ZURI BISTRO"));
      assert.ok(svg.includes("Reserve Table"));
      // Ensure zero KeedoHub marketing leaks inside member output
      assert.equal(
        /KEEDOHUB|ARTIST OS|keedohub\.com/i.test(svg),
        false,
        `Member SVG for ${fmt.id} must not leak KeedoHub branding`
      );
      // Verify composable treatment patterns injected
      assert.ok(svg.includes('id="grain"'));
      assert.ok(svg.includes('id="edgrid"'));
    }

    // Verify KeedoHub internal Brand Room adapter remains cleanly branded for internal marketing
    const brandRoomSvg = buildBrandRoomSvgMarkup(
      {
        eyebrow: "KEEDOHUB · RELEASE INFRASTRUCTURE",
        headline: "Ship Every Release Without Chaos",
        subheadline: "Unified workspace for artists and studios.",
        bodyCopy: "",
        ctaLabel: "Open KeedoHub",
        layoutId: "split_showcase",
        illustrationId: "creative_ops_pipeline",
        contactTreatment: "footer_strip",
        categoryLabel: "BRAND ROOM",
      },
      {
        id: "sq",
        label: "1:1",
        aspectRatio: "1:1",
        width: 1080,
        height: 1080,
        channelHint: "Social",
      },
      {
        id: "obsidian_violet",
        name: "Obsidian Violet",
        description: "Test",
        background: "#0B0D14",
        surface: "#151926",
        accent: "#7C3AED",
        textPrimary: "#F8FAFC",
        textMuted: "#94A3B8",
      }
    );
    assert.ok(brandRoomSvg.includes("<svg "));
    assert.ok(brandRoomSvg.includes("KEEDOHUB"));

    const elapsedMs = performance.now() - startMs;
    assert.ok(elapsedMs < 2000, `Multi-format SVG generation unexpectedly slow: ${elapsedMs.toFixed(1)}ms`);
    console.log(`[Phase 18 Benchmark] 6-format + multi-treatment SVG render duration: ${elapsedMs.toFixed(2)}ms`);
  });
});
