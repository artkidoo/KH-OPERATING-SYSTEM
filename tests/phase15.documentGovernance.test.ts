import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type http from "node:http";
import type { AddressInfo } from "node:net";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-phase15-"));
const tempDbPath = path.join(tempDir, "phase15_db.json");
const tempAudioDir = path.join(tempDir, "private_audio");
fs.mkdirSync(tempAudioDir, { recursive: true });

process.env.NODE_ENV = "test";
process.env.ALLOW_DEMO_MODE = "false";
process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;
process.env.KEEDOHUB_PRIVATE_AUDIO_DIR = tempAudioDir;
process.env.KEEDOHUB_AUDIO_SIGNING_SECRET = "phase15_test_audio_secret_0123456789";
process.env.ADMIN_BOOTSTRAP_EMAIL = "superadmin@keedohub.test";
process.env.ADMIN_BOOTSTRAP_PASSWORD = "Phase15SuperPassword!99";
process.env.AUTH_RATE_LIMIT_PER_MIN = "500";
delete process.env.GEMINI_API_KEY;

const { JsonStore, setActiveStore, createEmptyDatabase } = await import("../server/db/persistence");
const { db } = await import("../server/db");
const { runDomainMigrations } = await import("../server/db/migrations");
const { createApiApp } = await import("../server/app");
const { resetRateLimitBuckets } = await import("../server/security/guards");
const { seedDevelopmentData } = await import("../server/seed/devSeed");

let server: http.Server;
let baseUrl = "";
let adminToken = "";
let supportToken = "";
let artistToken = "";
let brandToken = "";
let artistWorkspaceId = "";
let brandWorkspaceId = "";
let historicalWorkspaceId = "";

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

describe("Phase 15 — Central Document Governance, Art-Directed System & Approval Lifecycle", () => {
  before(async () => {
    setActiveStore(new JsonStore(tempDbPath));
    await db.reloadFromActiveStore();
    await db.initialize();
    resetRateLimitBuckets();
    await seedDevelopmentData();

    // Create a support user to verify read-only RBAC on Document Studio
    const supportUser = db.createUser(
      "support-doc@keedohub.test",
      "SupportDocPassword!2026",
      "Support Reviewer"
    );
    db.updateUserSystemRole(supportUser.id, "support");
    const documentAdmin = db.createUser(
      "document-admin@keedohub.test",
      "DocumentAdminPassword!2026",
      "Document Admin"
    );
    db.updateUserSystemRole(documentAdmin.id, "super_admin");

    const app = createApiApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, "127.0.0.1", () => resolve());
    });
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;

    const adminLogin = await apiFetch("/api/auth/login", {
      method: "POST",
      body: {
        email: "document-admin@keedohub.test",
        password: "DocumentAdminPassword!2026",
      },
    });
    assert.equal(adminLogin.status, 200);
    adminToken = adminLogin.json.token;

    const supportLogin = await apiFetch("/api/auth/login", {
      method: "POST",
      body: {
        email: "support-doc@keedohub.test",
        password: "SupportDocPassword!2026",
      },
    });
    assert.equal(supportLogin.status, 200);
    supportToken = supportLogin.json.token;

    const artistLogin = await apiFetch("/api/auth/login", {
      method: "POST",
      body: {
        email: "artist@keedohub.local",
        password: "KeedoArtistDev!2026",
      },
    });
    assert.equal(artistLogin.status, 200);
    artistToken = artistLogin.json.token;
    artistWorkspaceId = artistLogin.json.workspaces?.[0]?.id;

    const historicalBrandWorkspace = db.createWorkspace(
      artistLogin.json.user.id,
      "Historical Brand Workspace",
      "brand"
    );
    historicalWorkspaceId = historicalBrandWorkspace.id;

    const otherArtist = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "other-artist-doc@keedohub.test",
        password: "OtherArtistPassword!2026",
        fullName: "Other Artist",
        identityType: "artist",
      },
    });
    assert.equal(otherArtist.status, 201);
    brandToken = otherArtist.json.token;
    brandWorkspaceId = otherArtist.json.workspaces[0].id;
  });

  after(async () => {
    process.env.NODE_ENV = "test";
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
    await db.shutdown();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it("verifies Admin Document Studio overview, CRUD, versioning, duplicate, and RBAC", async () => {
    const overviewRes = await apiFetch("/api/admin/document-studio/overview", { token: adminToken });
    assert.equal(overviewRes.status, 200);
    assert.equal(overviewRes.json.templates.length, 10);
    assert.ok(overviewRes.json.templates.every((t: any) => t.audience === "artist"));
    assert.equal(
      overviewRes.json.templates.filter((t: any) => t.scope === "evergreen").length,
      7
    );
    assert.equal(
      overviewRes.json.templates.filter((t: any) => t.scope === "release_specific").length,
      3
    );

    // Support can read overview, but receives 403 on mutations
    const supportRead = await apiFetch("/api/admin/document-studio/overview", { token: supportToken });
    assert.equal(supportRead.status, 200);

    const supportCreate = await apiFetch("/api/admin/document-studio/templates", {
      method: "POST",
      token: supportToken,
      body: { name: "Unauthorized Support Draft", audience: "shared" },
    });
    assert.equal(supportCreate.status, 403);

    // Create draft template -> verify excluded from public & workspace catalogs while draft
    const createRes = await apiFetch("/api/admin/document-studio/templates", {
      method: "POST",
      token: adminToken,
      body: {
        id: "tour-rider-draft",
        name: "Tour Technical Rider",
        description: "Stage plot and audio rider for headline touring artists.",
        category: "artist_press",
        documentType: "booking-agreement",
        audience: "artist",
        designFamily: "studio",
        lifecycle: "draft",
      },
    });
    assert.equal(createRes.status, 201);
    assert.equal(createRes.json.template.version, 1);

    const artistCatalogWhileDraft = await apiFetch(
      `/api/workspaces/${artistWorkspaceId}/document-catalog`,
      { token: artistToken }
    );
    assert.equal(artistCatalogWhileDraft.status, 200);
    assert.ok(
      !artistCatalogWhileDraft.json.templates.some((t: any) => t.id === "tour-rider-draft"),
      "Draft templates must never leak into workspace catalogs"
    );

    // Duplicate & publish lifecycle
    const dupRes = await apiFetch("/api/admin/document-studio/templates/tour-rider-draft/duplicate", {
      method: "POST",
      token: adminToken,
    });
    assert.equal(dupRes.status, 201);
    assert.ok(dupRes.json.template.name.includes("(Copy)"));

    const pubRes = await apiFetch("/api/admin/document-studio/templates/tour-rider-draft/lifecycle", {
      method: "PATCH",
      token: adminToken,
      body: { lifecycle: "published", note: "Approved for Artist workspaces" },
    });
    assert.equal(pubRes.status, 200);
    assert.equal(pubRes.json.template.lifecycle, "published");

    // Cleanly archive created drafts after verification so later assertions see the clean 10-template catalog
    await apiFetch(`/api/admin/document-studio/templates/${dupRes.json.template.id}/lifecycle`, {
      method: "PATCH",
      token: adminToken,
      body: { lifecycle: "archived" },
    });
    await apiFetch(`/api/admin/document-studio/templates/tour-rider-draft/lifecycle`, {
      method: "PATCH",
      token: adminToken,
      body: { lifecycle: "archived" },
    });
  });

  it("keeps Artist documents available and retires historical workspace document access", async () => {
    const artistCat = await apiFetch(`/api/workspaces/${artistWorkspaceId}/document-catalog`, {
      token: artistToken,
    });
    assert.equal(artistCat.status, 200);
    assert.ok(artistCat.json.identityContext.displayName);
    assert.equal(artistCat.json.templates.length, 10);
    const epkTpl = artistCat.json.templates.find((t: any) => t.id === "artist-epk");
    const onesheetTpl = artistCat.json.templates.find((t: any) => t.id === "artist-release-onesheet");
    assert.equal(epkTpl?.scope, "evergreen");
    assert.equal(onesheetTpl?.scope, "release_specific");
    assert.ok(
      !artistCat.json.templates.some((t: any) => t.id === "brand-company-profile"),
      "Brand-only templates must not appear in Artist workspace catalog"
    );

    const historicalCatalog = await apiFetch(`/api/workspaces/${historicalWorkspaceId}/document-catalog`, {
      token: artistToken,
    });
    assert.equal(historicalCatalog.status, 410);

    // Artist attempting to request Brand-only template directly returns 403
    const crossAudienceArtistReq = await apiFetch(
      `/api/workspaces/${artistWorkspaceId}/document-requests`,
      {
        method: "POST",
        token: artistToken,
        body: { templateId: "brand-company-profile" },
      }
    );
    assert.equal(crossAudienceArtistReq.status, 403);

    // Historical workspaces cannot submit document requests after retirement.
    const retiredWorkspaceReq = await apiFetch(
      `/api/workspaces/${historicalWorkspaceId}/document-requests`,
      {
        method: "POST",
        token: artistToken,
        body: { templateId: "artist-epk" },
      }
    );
    assert.equal(retiredWorkspaceReq.status, 410);
  });

  it("verifies full request workflow, needs_information loop, approval generation, version pinning, and download security", async () => {
    // 1. Artist submits request for Artist-native EPK
    const reqRes = await apiFetch(`/api/workspaces/${artistWorkspaceId}/document-requests`, {
      method: "POST",
      token: artistToken,
      body: {
        templateId: "artist-epk",
        requestDetails: "Need press one-sheet for autumn festival submissions.",
        requestedFields: {
          headline: "Live Audio & Autumn Showcase EPK",
          location: "Lagos / London",
          artistName: "SPOOFED NAME SHOULD NOT OVERWRITE VERIFIED IDENTITY",
        },
      },
    });
    assert.equal(reqRes.status, 201);
    const requestId = reqRes.json.request.id;
    assert.equal(reqRes.json.request.status, "requested");
    assert.notEqual(
      reqRes.json.request.requestedFields.artistName,
      "SPOOFED NAME SHOULD NOT OVERWRITE VERIFIED IDENTITY",
      "Locked verified identity fields must be enforced server-side"
    );

    // Duplicate open request blocked with 409
    const dupOpenRes = await apiFetch(`/api/workspaces/${artistWorkspaceId}/document-requests`, {
      method: "POST",
      token: artistToken,
      body: { templateId: "artist-epk" },
    });
    assert.equal(dupOpenRes.status, 409);

    // 2. Admin requests more info -> user clarifies -> Admin approves & generates v1 personalized doc
    const askInfoRes = await apiFetch(`/api/admin/document-studio/requests/${requestId}`, {
      method: "PATCH",
      token: adminToken,
      body: {
        status: "needs_information",
        infoPrompt: "Please confirm booking agent phone or press link.",
      },
    });
    assert.equal(askInfoRes.status, 200);
    assert.equal(askInfoRes.json.request.status, "needs_information");

    const userReplyRes = await apiFetch(
      `/api/workspaces/${artistWorkspaceId}/document-requests/${requestId}`,
      {
        method: "PATCH",
        token: artistToken,
        body: {
          action: "submit_info",
          infoResponse: "Booking handled via bookings@artist.local",
        },
      }
    );
    assert.equal(userReplyRes.status, 200);
    assert.equal(userReplyRes.json.request.status, "under_review");

    // Approve & generate
    const approveRes = await apiFetch(`/api/admin/document-studio/requests/${requestId}`, {
      method: "PATCH",
      token: adminToken,
      body: {
        status: "approved",
        adminNotes: "Approved and ready for press outreach.",
      },
    });
    assert.equal(approveRes.status, 200);
    assert.equal(approveRes.json.request.status, "approved");
    assert.ok(approveRes.json.generatedDocument?.id);
    const docId = approveRes.json.generatedDocument.id;
    assert.equal(approveRes.json.generatedDocument.templateVersion, 2);

    // Cannot cancel already approved request
    const badCancelRes = await apiFetch(
      `/api/workspaces/${artistWorkspaceId}/document-requests/${requestId}`,
      {
        method: "PATCH",
        token: artistToken,
        body: { action: "cancel" },
      }
    );
    assert.equal(badCancelRes.status, 400);

    // 3. Updating master template to v3 must NOT mutate already-approved generated document v2
    const v2Res = await apiFetch("/api/admin/document-studio/templates/artist-epk", {
      method: "PUT",
      token: adminToken,
      body: {
        name: "Electronic Press Kit v3 Renamed",
        versionNote: "Updated v3 layout",
      },
    });
    assert.equal(v2Res.status, 200);
    assert.equal(v2Res.json.template.version, 3);

    // 4. Download authorized endpoint works for owner, tracks count, and rejects cross-workspace Brand user
    const dlOk = await apiFetch(
      `/api/workspaces/${artistWorkspaceId}/generated-documents/${docId}/download`,
      { token: artistToken }
    );
    assert.equal(dlOk.status, 200);
    assert.equal(dlOk.json.document.templateVersion, 2);
    assert.equal(dlOk.json.document.templateName, "Artist EPK / Career Profile");
    assert.equal(dlOk.json.document.downloadCount, 1);
    assert.ok(dlOk.json.html.includes("Live Audio &amp; Autumn Showcase EPK"));

    const dlCrossWs = await apiFetch(
      `/api/workspaces/${brandWorkspaceId}/generated-documents/${docId}/download`,
      { token: artistToken }
    );
    assert.equal(dlCrossWs.status, 403);

    const dlWrongToken = await apiFetch(
      `/api/workspaces/${artistWorkspaceId}/generated-documents/${docId}/download`,
      { token: brandToken }
    );
    assert.equal(dlWrongToken.status, 403);

    // 5. Release-specific document request links explicitly to a selected release
    const relRes = await apiFetch(`/api/workspaces/${artistWorkspaceId}/releases`, {
      method: "POST",
      token: artistToken,
      body: {
        title: "Autumn Horizon",
        artistName: "Seeded Test Artist",
        releaseType: "Single",
        releaseDate: "2027-10-15",
        coverUrl: "https://cdn.example.test/autumn-cover.png",
        audioUrl: "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA",
      },
    });
    assert.equal(relRes.status, 201);
    const linkedReleaseId = relRes.json.release.id;

    const releaseDocReq = await apiFetch(`/api/workspaces/${artistWorkspaceId}/document-requests`, {
      method: "POST",
      token: artistToken,
      body: {
        templateId: "artist-release-onesheet",
        releaseId: linkedReleaseId,
        requestDetails: "Single one-sheet for DSP and radio outreach.",
      },
    });
    assert.equal(releaseDocReq.status, 201);
    assert.equal(releaseDocReq.json.request.scope, "release_specific");
    assert.equal(releaseDocReq.json.request.releaseId, linkedReleaseId);
    assert.equal(releaseDocReq.json.request.releaseTitle, "Autumn Horizon");
  });

  it("verifies v12 database migration idempotence and non-destructive preservation of legacy records", () => {
    const sampleDb: any = createEmptyDatabase();
    sampleDb.business_documents.push({
      id: "legacy_bdoc_1",
      workspaceId: "ws_legacy",
      title: "Legacy Company Profile",
      docType: "company_profile",
      content: { overview: "Existing copy" },
      createdAt: "2025-01-01T00:00:00.000Z",
      updatedAt: "2025-01-01T00:00:00.000Z",
    });
    sampleDb.document_requests.push({
      id: "legacy_dreq_1",
      workspaceId: "ws_legacy",
      userId: "u_legacy",
      templateId: "proposal",
      requestDetails: "Old proposal request",
      status: "requested",
      createdAt: "2025-01-01T00:00:00.000Z",
      updatedAt: "2025-01-01T00:00:00.000Z",
    });

    const firstPass = runDomainMigrations(sampleDb);
    assert.ok(firstPass.version >= 12);
    assert.equal(sampleDb.business_documents.length, 1);
    assert.equal(sampleDb.business_documents[0].title, "Legacy Company Profile");
    assert.ok(Array.isArray(sampleDb.platform_settings.businessDocumentTemplates));
    assert.equal(sampleDb.document_requests[0].templateName, "Business Proposal");

    // Running again must be idempotent
    const secondPass = runDomainMigrations(sampleDb);
    assert.equal(secondPass.changed, false);
  });

  it("persists Artist DNA Press Coverage, Highlights & Press Photos and syncs cleanly with Documents on refresh", async () => {
    const signup = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: `syncpress-${Date.now()}@keedohub.test`,
        password: "SyncPressPassword!2026",
        fullName: "SyncPress Artist",
        identityType: "artist",
      },
    });
    assert.equal(signup.status, 201);
    const localToken = signup.json.token as string;
    const workspaceId = signup.json.workspaces[0].id as string;

    // 1. Generate instant Artist EPK before adding Press/Highlights
    const genRes = await apiFetch(`/api/workspaces/${workspaceId}/generated-documents/generate`, {
      method: "POST",
      token: localToken,
      body: { templateId: "artist-epk" },
    });
    assert.equal(genRes.status, 201);
    const epkDocId = genRes.json.document.id;
    assert.equal(genRes.json.document.freshness?.isStale, false);

    // Manually customize headline on EPK document
    const patchDocRes = await apiFetch(`/api/workspaces/${workspaceId}/generated-documents/${epkDocId}`, {
      method: "PATCH",
      token: localToken,
      body: {
        values: { headline: "Custom Editorial Headline" },
      },
    });
    assert.equal(patchDocRes.status, 200);

    // 2. Update Artist DNA with Highlights, Press Coverage, Booking Contact & Press Photo
    const dnaUpdateRes = await apiFetch(`/api/workspaces/${workspaceId}/artist-dna`, {
      method: "PUT",
      token: localToken,
      body: {
        bio: "Independent Afro-soul vocalist and multi-instrumentalist based in Lagos.",
        shortBio: "Lagos Afro-soul voice blending analog warmth and percussion.",
        bookingContact: "Amara Management",
        pressEmail: "press@syncpress.test",
        pressPhotoUrl: "https://cdn.example.test/portrait-syncpress.jpg",
        highlights: ["Performed at Lagos Alt-Indie Night 2026", "BBC Radio 1Xtra Track of the Week"],
        pressCoverage: [
          {
            publication: "The Native",
            headline: "SyncPress crafts an intimate late-night debut",
            date: "Oct 2026",
            quote: "A remarkably poised debut.",
            url: "https://thenativemag.example.test/syncpress",
          },
        ],
      },
    });
    assert.equal(dnaUpdateRes.status, 200);
    assert.equal(dnaUpdateRes.json.artistDNA.highlights.length, 2);
    assert.equal(dnaUpdateRes.json.artistDNA.pressCoverage.length, 1);
    assert.equal(dnaUpdateRes.json.artistDNA.pressPhotoUrl, "https://cdn.example.test/portrait-syncpress.jpg");

    // 3. Catalog now flags EPK as stale because Highlights, Press Coverage & Press Photos changed
    const catRes = await apiFetch(`/api/workspaces/${workspaceId}/document-catalog`, {
      token: localToken,
    });
    assert.equal(catRes.status, 200);
    const staleDoc = catRes.json.generatedDocuments.find((d: any) => d.id === epkDocId);
    assert.ok(staleDoc?.freshness?.isStale, "EPK should detect Artist DNA Press/Highlights changes");
    assert.ok(
      staleDoc.freshness.changedFields.includes("Highlights") &&
        staleDoc.freshness.changedFields.includes("Press Coverage") &&
        staleDoc.freshness.changedFields.includes("Press Photos")
    );

    // 4. Refresh while preserving manual edits
    const refreshRes = await apiFetch(`/api/workspaces/${workspaceId}/generated-documents/${epkDocId}/refresh`, {
      method: "POST",
      token: localToken,
      body: { mode: "preserve_manual" },
    });
    assert.equal(refreshRes.status, 200);
    assert.equal(refreshRes.json.document.freshness?.isStale, false);
    assert.equal(refreshRes.json.document.resolvedValues.headline, "Custom Editorial Headline");
    assert.ok(refreshRes.json.document.resolvedValues.highlights.includes("BBC Radio 1Xtra"));
    assert.equal(refreshRes.json.document.identitySnapshot.pressCoverage.length, 1);
    assert.equal(refreshRes.json.document.identitySnapshot.logoUrl, "https://cdn.example.test/portrait-syncpress.jpg");
  });
});
