import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type http from "node:http";
import type { AddressInfo } from "node:net";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-phase28-"));
const tempDbPath = path.join(tempDir, "phase28_db.json");
const tempAudioDir = path.join(tempDir, "private_audio");
fs.mkdirSync(tempAudioDir, { recursive: true });

process.env.NODE_ENV = "test";
process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;
process.env.KEEDOHUB_PRIVATE_AUDIO_DIR = tempAudioDir;
process.env.KEEDOHUB_AUDIO_SIGNING_SECRET = "phase28_test_secret_0123456789abcdef";
process.env.ADMIN_BOOTSTRAP_EMAIL = "superadmin@keedohub.test";
process.env.ADMIN_BOOTSTRAP_PASSWORD = "Phase28SuperPassword!99";
process.env.AUTH_RATE_LIMIT_PER_MIN = "1000";
delete process.env.GEMINI_API_KEY;

const { JsonStore, setActiveStore } = await import("../server/db/persistence");
const { db } = await import("../server/db");
const { createApiApp } = await import("../server/app");
const { resetRateLimitBuckets } = await import("../server/security/guards");
const { PLAN_CAPABILITIES, hasCapability } = await import("../src/domain/membership");
const { ARTIST_FREE_CAPABILITIES, BRAND_FREE_CAPABILITIES } = await import("../server/domain/membershipBilling");

const SAMPLE_PNG_DATA_URL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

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

describe("Phase 28 — Creative Supply & Member Value Engine", () => {
  let superToken = "";
  let artistToken = "";
  let artistWorkspaceId = "";
  let brandToken = "";
  let brandWorkspaceId = "";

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

    const artistSignup = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "artist.p28@keedohub.test",
        password: "ArtistPassword!28",
        fullName: "Kofi Sound",
        workspaceName: "Kofi Sound Studio",
        identityType: "artist",
      },
    });
    assert.equal(artistSignup.status, 201);
    artistToken = artistSignup.json.token;
    artistWorkspaceId = artistSignup.json.workspaces[0].id;

    const brandSignup = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "brand.p28@keedohub.test",
        password: "BrandPassword!28",
        fullName: "Sankofa Roast",
        workspaceName: "Sankofa Roasters",
        identityType: "brand",
      },
    });
    assert.equal(brandSignup.status, 201);
    brandToken = brandSignup.json.token;
    brandWorkspaceId = brandSignup.json.workspaces[0].id;

    await apiFetch(`/api/workspaces/${brandWorkspaceId}/brand-dna`, {
      method: "PUT",
      token: brandToken,
      body: {
        identity: "Sankofa Roasters",
        businessCategory: "restaurant_hospitality",
        tagline: "Single-origin West African coffee bar",
        geographicMarket: "Accra, Ghana",
      },
    });
  });

  after(async () => {
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it("1. Aligns client and server capability entitlements across artist_free and brand_free", () => {
    assert.equal(hasCapability("artist_free", "release_builder"), true);
    assert.equal(PLAN_CAPABILITIES.artist_free.includes("release_builder"), true);
    assert.equal(ARTIST_FREE_CAPABILITIES.includes("release_builder"), true);
    assert.equal(hasCapability("brand_free", "release_builder"), false);
    assert.equal(PLAN_CAPABILITIES.brand_free.includes("release_builder"), false);
    assert.equal(BRAND_FREE_CAPABILITIES.includes("release_builder"), false);
  });

  it("2. Enforces Brand Creative Studio Pro gates on direct export & preserves acquired work after downgrade", async () => {
    const catalogRes = await apiFetch(`/api/workspaces/${brandWorkspaceId}/brand-creative/catalog`, {
      token: brandToken,
    });
    assert.equal(catalogRes.status, 200);
    const proTpl = catalogRes.json.templates.find((t: any) => t.tierAccess === "pro");
    const freeTpl = catalogRes.json.templates.find((t: any) => t.tierAccess === "free");
    assert.ok(proTpl, "Expected at least one published pro template");
    assert.ok(freeTpl, "Expected at least one published free template");

    // Free plan blocked from direct Pro template export without existing projectId
    const directExportBlocked = await apiFetch(
      `/api/workspaces/${brandWorkspaceId}/brand-creative/exports`,
      {
        method: "POST",
        token: brandToken,
        body: { templateId: proTpl.id, exportType: "png", count: 1 },
      }
    );
    assert.equal(directExportBlocked.status, 403);
    assert.equal(directExportBlocked.json.code, "PRO_PLAN_REQUIRED");

    // Free plan blocked from Pro AI copy adaptation
    const aiCopyBlocked = await apiFetch(
      `/api/workspaces/${brandWorkspaceId}/brand-creative/ai-copy`,
      {
        method: "POST",
        token: brandToken,
        body: { templateId: proTpl.id, focus: "Holiday launch" },
      }
    );
    assert.equal(aiCopyBlocked.status, 403);
    assert.equal(aiCopyBlocked.json.code, "PRO_PLAN_REQUIRED");

    // Upgrade to Brand Pro -> create Pro project and save master asset
    const upRes = await apiFetch(`/api/admin/workspaces/${brandWorkspaceId}/membership`, {
      method: "POST",
      token: superToken,
      body: { tier: "pro", reason: "Phase 28 Pro verification" },
    });
    assert.equal(upRes.status, 200);

    const createProProject = await apiFetch(
      `/api/workspaces/${brandWorkspaceId}/brand-creative/projects`,
      {
        method: "POST",
        token: brandToken,
        body: { title: "Pro Acquired Campaign", templateId: proTpl.id },
      }
    );
    assert.equal(createProProject.status, 201);
    const proProjectId = createProProject.json.project.id;

    const saveRes = await apiFetch(
      `/api/workspaces/${brandWorkspaceId}/brand-creative/projects/${proProjectId}/save-to-library`,
      {
        method: "POST",
        token: brandToken,
        body: { name: "Pro Campaign Master", imageDataUrl: SAMPLE_PNG_DATA_URL },
      }
    );
    assert.equal(saveRes.status, 201);

    // Downgrade back to Free -> new Pro project blocked, pre-existing acquired Pro project STILL exportable
    const downRes = await apiFetch(`/api/admin/workspaces/${brandWorkspaceId}/membership`, {
      method: "POST",
      token: superToken,
      body: { tier: "free", reason: "Phase 28 downgrade preservation check" },
    });
    assert.equal(downRes.status, 200);

    const newProBlocked = await apiFetch(
      `/api/workspaces/${brandWorkspaceId}/brand-creative/projects`,
      {
        method: "POST",
        token: brandToken,
        body: { title: "Post-Downgrade New Pro Blocked", templateId: proTpl.id },
      }
    );
    assert.equal(newProBlocked.status, 403);
    assert.equal(newProBlocked.json.code, "PRO_PLAN_REQUIRED");

    const preservedExport = await apiFetch(
      `/api/workspaces/${brandWorkspaceId}/brand-creative/exports`,
      {
        method: "POST",
        token: brandToken,
        body: { projectId: proProjectId, exportType: "png", count: 1 },
      }
    );
    assert.equal(preservedExport.status, 200);
  });

  it("3. Safely retires referenced Brand Catalog templates & collections without breaking saved member work", async () => {
    // Create dedicated collection & template via Admin
    const colCreate = await apiFetch("/api/admin/brand-catalog/collections", {
      method: "POST",
      token: superToken,
      body: {
        name: "Phase 28 Disposable Drop",
        seasonLabel: "Test Drop",
        description: "Collection with active member projects.",
        status: "published",
        recommendedIndustries: ["general_business"],
      },
    });
    assert.equal(colCreate.status, 201);
    const colId = colCreate.json.collection.id;

    const tplCreate = await apiFetch("/api/admin/brand-catalog/templates", {
      method: "POST",
      token: superToken,
      body: {
        collectionId: colId,
        name: "Phase 28 Referenced Direction",
        summary: "Test direction for safe retirement.",
        status: "published",
        tierAccess: "free",
        layoutId: "swiss_editorial",
        supportedFormats: ["sq_1_1"],
        defaultFormatId: "sq_1_1",
        recommendedIndustries: ["general_business"],
      },
    });
    assert.equal(tplCreate.status, 201);
    const tplId = tplCreate.json.template.id;

    // Brand creates a saved project using that template
    const projRes = await apiFetch(
      `/api/workspaces/${brandWorkspaceId}/brand-creative/projects`,
      {
        method: "POST",
        token: brandToken,
        body: { title: "Preserved Project Before Retirement", templateId: tplId },
      }
    );
    assert.equal(projRes.status, 201);
    const savedProjId = projRes.json.project.id;

    // Admin calls DELETE on template -> safely retired instead of hard-deleted
    const delTpl = await apiFetch(`/api/admin/brand-catalog/templates/${tplId}`, {
      method: "DELETE",
      token: superToken,
    });
    assert.equal(delTpl.status, 200);
    assert.equal(delTpl.json.retiredInsteadOfDeleted, true);
    assert.equal(delTpl.json.template.status, "retired");

    // Admin calls DELETE on collection -> safely retired instead of orphaning templates
    const delCol = await apiFetch(`/api/admin/brand-catalog/collections/${colId}`, {
      method: "DELETE",
      token: superToken,
    });
    assert.equal(delCol.status, 200);
    assert.equal(delCol.json.retiredInsteadOfDeleted, true);
    assert.equal(delCol.json.collection.status, "retired");

    // Retired template hidden from new discovery, yet saved project remains accessible & exportable
    const catalogAfter = await apiFetch(`/api/workspaces/${brandWorkspaceId}/brand-creative/catalog`, {
      token: brandToken,
    });
    assert.equal(catalogAfter.status, 200);
    assert.equal(
      catalogAfter.json.templates.some((t: any) => t.id === tplId),
      false
    );
    assert.ok(
      catalogAfter.json.projects.some((p: any) => p.id === savedProjId),
      "Pre-existing saved project must remain intact after catalog direction retirement"
    );

    const exportAfterRetire = await apiFetch(
      `/api/workspaces/${brandWorkspaceId}/brand-creative/exports`,
      {
        method: "POST",
        token: brandToken,
        body: { projectId: savedProjId, exportType: "png", count: 1 },
      }
    );
    assert.equal(exportAfterRetire.status, 200);
  });

  it("4. Enforces kit cross-tenant isolation, duplicate active brief prevention, and complete media delivery lifecycle", async () => {
    // Verify Brand OS Plan exposes request_required & tierAccess metadata on kits
    const brandPlanRes = await apiFetch(
      `/api/workspaces/${brandWorkspaceId}/brand-os/plan`,
      { token: brandToken }
    );
    assert.equal(brandPlanRes.status, 200);
    assert.ok(brandPlanRes.json.plan.kits.length >= 6);
    assert.equal(brandPlanRes.json.plan.kits[0].acquisitionMode, "request_required");
    assert.ok(
      ["included", "pro_recommended"].includes(brandPlanRes.json.plan.kits[0].tierAccess)
    );

    // Cross-tenant kit checks
    const artistBrandKitBlocked = await apiFetch(
      `/api/workspaces/${artistWorkspaceId}/creative-requests`,
      {
        method: "POST",
        token: artistToken,
        body: {
          title: "Invalid Cross Tenant",
          requestType: "brand_foundation_kit",
          description: "Should fail on artist workspace",
          metadata: { kitId: "brand-foundation-kit" },
        },
      }
    );
    assert.equal(artistBrandKitBlocked.status, 403);
    assert.equal(artistBrandKitBlocked.json.code, "CROSS_TENANT_KIT_FORBIDDEN");

    const brandArtistKitBlocked = await apiFetch(
      `/api/workspaces/${brandWorkspaceId}/creative-requests`,
      {
        method: "POST",
        token: brandToken,
        body: {
          title: "Invalid Cross Tenant",
          requestType: "epk_kit",
          description: "Should fail on brand workspace",
          metadata: { kitId: "epk-kit" },
        },
      }
    );
    assert.equal(brandArtistKitBlocked.status, 403);
    assert.equal(brandArtistKitBlocked.json.code, "CROSS_TENANT_KIT_FORBIDDEN");

    // Artist requests EPK Career Kit
    const epkReqRes = await apiFetch(
      `/api/workspaces/${artistWorkspaceId}/creative-requests`,
      {
        method: "POST",
        token: artistToken,
        body: {
          title: "Career Kit: Electronic Press Kit (EPK)",
          serviceId: "srv_epk-kit",
          serviceName: "Electronic Press Kit (EPK) Production",
          briefDetails: "Produce complete EPK PDF + Audio press master.",
          metadata: { kitId: "epk-kit", kitName: "Electronic Press Kit (EPK)" },
        },
      }
    );
    assert.equal(epkReqRes.status, 201);
    const jobId = epkReqRes.json.job.id;

    // Duplicate active request for same kitId must be blocked with 409
    const dupKitReq = await apiFetch(
      `/api/workspaces/${artistWorkspaceId}/creative-requests`,
      {
        method: "POST",
        token: artistToken,
        body: {
          title: "Duplicate EPK Brief",
          serviceId: "srv_epk-kit",
          briefDetails: "Duplicate attempt while active",
          metadata: { kitId: "epk-kit" },
        },
      }
    );
    assert.equal(dupKitReq.status, 409);
    assert.equal(dupKitReq.json.code, "DUPLICATE_ACTIVE_KIT_REQUEST");

    // Move job into IN_PRODUCTION -> add PDF deliverable + Audio deliverable -> upload versions -> reject unsafe SVG
    await apiFetch(`/api/admin/production/jobs/${jobId}/transition`, {
      method: "POST",
      token: superToken,
      body: { status: "TRIAGED" },
    });
    await apiFetch(`/api/admin/production/jobs/${jobId}/transition`, {
      method: "POST",
      token: superToken,
      body: { status: "IN_PRODUCTION" },
    });

    const delDoc = await apiFetch(`/api/admin/production/jobs/${jobId}/deliverables`, {
      method: "POST",
      token: superToken,
      body: {
        title: "Master EPK Dossier PDF",
        category: "document",
        format: "PDF",
        specs: "A4 Editorial Press Kit",
      },
    });
    assert.equal(delDoc.status, 201);
    const docDelId = delDoc.json.deliverable.id;

    const delAudio = await apiFetch(`/api/admin/production/jobs/${jobId}/deliverables`, {
      method: "POST",
      token: superToken,
      body: {
        title: "Press Private Preview Master",
        category: "audio",
        format: "MP3",
        specs: "320kbps MP3",
      },
    });
    assert.equal(delAudio.status, 201);
    const audioDelId = delAudio.json.deliverable.id;

    // Reject unsafe javascript: URL
    const unsafeVer = await apiFetch(
      `/api/admin/production/jobs/${jobId}/deliverables/${docDelId}/versions`,
      {
        method: "POST",
        token: superToken,
        body: {
          title: "Bad URL",
          previewUrl: "javascript:alert(1)",
          fileUrl: "javascript:alert(1)",
        },
      }
    );
    assert.equal(unsafeVer.status, 400);

    // Upload real PDF & Audio proof URLs
    const upDoc = await apiFetch(
      `/api/admin/production/jobs/${jobId}/deliverables/${docDelId}/versions`,
      {
        method: "POST",
        token: superToken,
        body: {
          title: "EPK Dossier v1",
          previewUrl: "https://cdn.keedohub.test/masters/kofi-epk-v1.pdf",
          fileUrl: "https://cdn.keedohub.test/masters/kofi-epk-v1.pdf",
          fileType: "application/pdf",
          fileSizeBytes: 245000,
          status: "client_review",
        },
      }
    );
    assert.equal(upDoc.status, 201);

    const upAudio = await apiFetch(
      `/api/admin/production/jobs/${jobId}/deliverables/${audioDelId}/versions`,
      {
        method: "POST",
        token: superToken,
        body: {
          title: "Audio Master v1",
          previewUrl: "https://cdn.keedohub.test/masters/kofi-snippet.mp3",
          fileUrl: "https://cdn.keedohub.test/masters/kofi-snippet.mp3",
          fileType: "audio/mpeg",
          fileSizeBytes: 512000,
          status: "client_review",
        },
      }
    );
    assert.equal(upAudio.status, 201);

    await apiFetch(`/api/admin/production/jobs/${jobId}/transition`, {
      method: "POST",
      token: superToken,
      body: { status: "INTERNAL_REVIEW" },
    });
    await apiFetch(`/api/admin/production/jobs/${jobId}/transition`, {
      method: "POST",
      token: superToken,
      body: { status: "CLIENT_REVIEW" },
    });

    // Client approves and triggers final delivery to Library
    const approveRes = await apiFetch(
      `/api/workspaces/${artistWorkspaceId}/production-jobs/${jobId}/approve`,
      {
        method: "POST",
        token: artistToken,
        body: { finalizeNow: true, note: "Looks & sounds sharp!" },
      }
    );
    assert.equal(approveRes.status, 200);

    const deliverRes = await apiFetch(`/api/admin/production/jobs/${jobId}/deliver`, {
      method: "POST",
      token: superToken,
      body: { note: "Final masters delivered", idempotencyKey: `p28-deliv-${jobId}` },
    });
    assert.equal(deliverRes.status, 201);
    assert.equal(deliverRes.json.job.status, "DELIVERED");
    assert.ok(deliverRes.json.createdAssets.length >= 2);

    // Retry delivery with same idempotencyKey -> no duplicate assets
    const deliverRetry = await apiFetch(`/api/admin/production/jobs/${jobId}/deliver`, {
      method: "POST",
      token: superToken,
      body: { note: "Retry check", idempotencyKey: `p28-deliv-${jobId}` },
    });
    assert.equal(deliverRetry.status, 201);

    const libraryRes = await apiFetch(`/api/workspaces/${artistWorkspaceId}/assets`, {
      token: artistToken,
    });
    assert.equal(libraryRes.status, 200);
    const epkAssets = libraryRes.json.assets.filter(
      (a: any) => a.metadata?.deliveryFromJobId === jobId
    );
    assert.equal(epkAssets.length, deliverRes.json.createdAssets.length);
    assert.ok(epkAssets.some((a: any) => String(a.url).endsWith(".pdf")));
    assert.ok(epkAssets.some((a: any) => String(a.url).endsWith(".mp3")));

    // After DELIVERED, requesting an updated EPK kit is permitted again
    const updateReqRes = await apiFetch(
      `/api/workspaces/${artistWorkspaceId}/creative-requests`,
      {
        method: "POST",
        token: artistToken,
        body: {
          title: "Career Kit: Electronic Press Kit (EPK) v2",
          serviceId: "srv_epk-kit",
          briefDetails: "Updated seasonal stats for Q4 press.",
          metadata: { kitId: "epk-kit" },
        },
      }
    );
    assert.equal(updateReqRes.status, 201);
  });

  it("5. Enforces Document Studio audience scoping, Pro gating, and preserves approved documents post-downgrade", async () => {
    // Artist catalog shows artist/shared published docs, excludes brand-only templates
    const artistCatalog = await apiFetch(
      `/api/workspaces/${artistWorkspaceId}/document-catalog`,
      { token: artistToken }
    );
    assert.equal(artistCatalog.status, 200);
    assert.ok(
      artistCatalog.json.templates.every(
        (t: any) =>
          (!t.audience || t.audience === "artist" || t.audience === "shared") &&
          (t.lifecycle ? t.lifecycle === "published" : t.enabled !== false)
      )
    );

    // Admin creates a draft Pro brand document template -> hidden from member discovery until published
    const draftDocCreate = await apiFetch("/api/admin/document-studio/templates", {
      method: "POST",
      token: superToken,
      body: {
        name: "Phase 28 Executive Investor Deck",
        description: "Pro-tier board & investor pitch dossier.",
        category: "presentations",
        documentType: "investor-deck",
        audience: "brand",
        accessTier: "pro",
        lifecycle: "draft",
      },
    });
    assert.equal(draftDocCreate.status, 201);
    const proDocTplId = draftDocCreate.json.template.id;

    const brandCatalogBeforePublish = await apiFetch(
      `/api/workspaces/${brandWorkspaceId}/document-catalog`,
      { token: brandToken }
    );
    assert.equal(brandCatalogBeforePublish.status, 200);
    assert.equal(
      brandCatalogBeforePublish.json.templates.some((t: any) => t.id === proDocTplId),
      false
    );

    // Publish the Pro brand document template -> appears in Brand catalog, hidden from Artist catalog
    const publishDocRes = await apiFetch(
      `/api/admin/document-studio/templates/${proDocTplId}/lifecycle`,
      {
        method: "PATCH",
        token: superToken,
        body: { lifecycle: "published", note: "Approved for Brand discovery" },
      }
    );
    assert.equal(publishDocRes.status, 200);

    const artistCatalogAfter = await apiFetch(
      `/api/workspaces/${artistWorkspaceId}/document-catalog`,
      { token: artistToken }
    );
    assert.equal(
      artistCatalogAfter.json.templates.some((t: any) => t.id === proDocTplId),
      false
    );

    const brandCatalog = await apiFetch(
      `/api/workspaces/${brandWorkspaceId}/document-catalog`,
      { token: brandToken }
    );
    assert.equal(brandCatalog.status, 200);
    const proBrandDocTpl = brandCatalog.json.templates.find((t: any) => t.id === proDocTplId);
    assert.ok(proBrandDocTpl && proBrandDocTpl.accessTier === "pro");

    // Brand is currently Free (downgraded in test 2) -> Pro document request blocked 403
    const docReqBlocked = await apiFetch(
      `/api/workspaces/${brandWorkspaceId}/document-requests`,
      {
        method: "POST",
        token: brandToken,
        body: {
          templateId: proBrandDocTpl.id,
          requestDetails: "Blocked while on Free plan",
        },
      }
    );
    assert.equal(docReqBlocked.status, 403);
    assert.equal(docReqBlocked.json.code, "PRO_PLAN_REQUIRED");

    // Upgrade Brand to Pro -> create document request -> Admin approves -> generates ready document
    await apiFetch(`/api/admin/workspaces/${brandWorkspaceId}/membership`, {
      method: "POST",
      token: superToken,
      body: { tier: "pro", reason: "Phase 28 Document Studio test" },
    });

    const docReqOk = await apiFetch(
      `/api/workspaces/${brandWorkspaceId}/document-requests`,
      {
        method: "POST",
        token: brandToken,
        body: {
          templateId: proBrandDocTpl.id,
          requestDetails: "Approved investor & partner dossier",
        },
      }
    );
    assert.equal(docReqOk.status, 201);
    const docReqId = docReqOk.json.request.id;

    const adminApproveDoc = await apiFetch(
      `/api/admin/document-studio/requests/${docReqId}`,
      {
        method: "PATCH",
        token: superToken,
        body: { status: "approved", adminNotes: "Verified & stamped" },
      }
    );
    assert.equal(adminApproveDoc.status, 200);
    const generatedDocId = adminApproveDoc.json.generatedDocument?.id;
    assert.ok(generatedDocId);

    // Downgrade Brand back to Free -> previously approved document remains downloadable!
    await apiFetch(`/api/admin/workspaces/${brandWorkspaceId}/membership`, {
      method: "POST",
      token: superToken,
      body: { tier: "free", reason: "Verify approved doc preserved after downgrade" },
    });

    const downloadRes = await apiFetch(
      `/api/workspaces/${brandWorkspaceId}/generated-documents/${generatedDocId}/download`,
      { token: brandToken }
    );
    assert.equal(downloadRes.status, 200);
  });
});
