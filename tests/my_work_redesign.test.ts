import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import type { AddressInfo } from "node:net";

import {
  classifyLibraryMediaType,
  computeWorkStage,
  extractFileExtension,
  formatFileSize,
  inferDownloadFilename,
  isNonReleaseLibraryAsset,
  isNonReleaseWorkJob,
  isSafeAssetUrl,
  mediaTypeDisplayLabel,
  originKindLabel,
  resolveAssetOriginKind,
  resolveAssetVersionLabel,
} from "../src/components/workspace/myWorkHelpers";
import {
  ARTIST_WORKSPACE_NAV,
  getPathFromTab,
  getSectionFromPath,
  getTabFromPath,
} from "../src/utils/navigation";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-my-work-"));
const tempDbPath = path.join(tempDir, "my_work_db.json");

process.env.NODE_ENV = "test";
process.env.ALLOW_DEMO_MODE = "false";
process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;
process.env.KEEDOHUB_AUDIO_SIGNING_SECRET = "my_work_test_secret_0123456789abcdef";
process.env.ADMIN_BOOTSTRAP_EMAIL = "mywork-admin@keedohub.test";
process.env.ADMIN_BOOTSTRAP_PASSWORD = "MyWorkAdminPassword!99";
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

describe("My Work helpers — lifecycle accuracy & ownership scoping", () => {
  it("maps documented statuses to honest 5-stage lifecycle progress", () => {
    const submitted = computeWorkStage("SUBMITTED");
    assert.equal(submitted.stepIndex, 1);
    assert.equal(submitted.totalSteps, 5);
    assert.equal(submitted.needsAttention, false);

    const clarify = computeWorkStage("AWAITING_CLARIFICATION");
    assert.equal(clarify.stepIndex, 1);
    assert.equal(clarify.needsAttention, true);
    assert.equal(clarify.tone, "amber");

    const triaged = computeWorkStage("TRIAGED");
    assert.equal(triaged.stepIndex, 2);

    const prod = computeWorkStage("IN_PRODUCTION");
    assert.equal(prod.stepIndex, 3);
    assert.equal(prod.stageLabel, "In studio");

    const review = computeWorkStage("CLIENT_REVIEW");
    assert.equal(review.stepIndex, 4);
    assert.equal(review.needsAttention, true);
    assert.equal(review.statusLabel, "Awaiting approval");

    const revision = computeWorkStage("REVISION_REQUESTED");
    assert.equal(revision.stepIndex, 4);
    assert.equal(revision.needsAttention, true);
    assert.equal(revision.tone, "red");

    const delivered = computeWorkStage("DELIVERED");
    assert.equal(delivered.stepIndex, 5);
    assert.equal(delivered.isComplete, true);
    assert.equal(delivered.tone, "emerald");

    const cancelled = computeWorkStage("CANCELLED");
    assert.equal(cancelled.stepIndex, 0);
    assert.equal(cancelled.isComplete, true);
  });

  it("strictly excludes release-owned and Presence Studio jobs from Work Desk", () => {
    assert.equal(isNonReleaseWorkJob({ id: "j1", status: "CLIENT_REVIEW" }), true);
    assert.equal(isNonReleaseWorkJob({ id: "j2", releaseId: "rel-1" }), false);
    assert.equal(isNonReleaseWorkJob({ id: "j3", metadata: { evergreenEngine: true } }), false);
    assert.equal(isNonReleaseWorkJob({ id: "j4", metadata: { contentStudio: true } }), false);
    assert.equal(
      isNonReleaseWorkJob({ id: "j5", metadata: { source: "release_campaign_kit" } }),
      false
    );
    assert.equal(isNonReleaseWorkJob(null), false);
  });

  it("strictly excludes archived, superseded, and release-owned assets from Library", () => {
    assert.equal(
      isNonReleaseLibraryAsset({ id: "a1", name: "Press Photo.png", category: "photo" }),
      true
    );
    assert.equal(isNonReleaseLibraryAsset({ id: "a2", archived: true }), false);
    assert.equal(
      isNonReleaseLibraryAsset({ id: "a3", supersededByAssetId: "a9" }),
      false
    );
    assert.equal(isNonReleaseLibraryAsset({ id: "a4", releaseId: "rel-1" }), false);
    assert.equal(
      isNonReleaseLibraryAsset({
        id: "a5",
        metadata: { source: "release_campaign_kit" },
      }),
      false
    );
  });

  it("classifies media types, versions, provenance, and safe URLs without fabrication", () => {
    assert.equal(
      classifyLibraryMediaType({ category: "social", url: "https://cdn.test/post.png" }),
      "social"
    );
    assert.equal(
      classifyLibraryMediaType({ category: "press_photo", url: "https://cdn.test/shot.jpg" }),
      "photo"
    );
    assert.equal(
      classifyLibraryMediaType({ url: "https://cdn.test/teaser.mp4" }),
      "motion"
    );
    assert.equal(
      classifyLibraryMediaType({ url: "https://cdn.test/jingle.wav" }),
      "audio"
    );
    assert.equal(
      classifyLibraryMediaType({ url: "https://cdn.test/epk.pdf" }),
      "document"
    );
    assert.equal(mediaTypeDisplayLabel("motion"), "Motion & Video");

    assert.equal(resolveAssetVersionLabel({}), null);
    assert.equal(resolveAssetVersionLabel({ metadata: { versionNumber: 2 } }), "v2");
    assert.equal(resolveAssetVersionLabel({ version: "v3.1" }), "v3.1");

    assert.equal(resolveAssetOriginKind({}, false), "direct_upload");
    assert.equal(resolveAssetOriginKind({}, true), "studio_deliverable");
    assert.equal(
      resolveAssetOriginKind({ metadata: { contentStudio: true } }, false),
      "presence_studio"
    );
    assert.equal(originKindLabel("studio_deliverable"), "Studio deliverable");

    assert.equal(isSafeAssetUrl("https://cdn.keedohub.test/art.png"), true);
    assert.equal(isSafeAssetUrl("/api/files/123"), true);
    assert.equal(isSafeAssetUrl("//evil.example/a.js"), false);
    assert.equal(isSafeAssetUrl("javascript:alert(1)"), false);
    assert.equal(isSafeAssetUrl("data:text/html,<script>alert(1)</script>"), false);
    assert.equal(isSafeAssetUrl("data:image/png;base64,iVBOR"), true);

    assert.equal(
      inferDownloadFilename({ name: "Press Shot", url: "https://cdn.test/shot.webp?v=1" }),
      "Press-Shot.webp"
    );
    assert.equal(
      extractFileExtension({ name: "One Sheet", mimeType: "application/pdf" }),
      "PDF"
    );
    assert.equal(formatFileSize(undefined), null);
    assert.equal(formatFileSize(2048), "2.0 KB");
    assert.equal(formatFileSize(5 * 1024 * 1024), "5.0 MB");
  });
});

describe("My Work navigation & component contracts", () => {
  it("preserves the 5 canonical destinations and historical My Work routes", () => {
    assert.equal(ARTIST_WORKSPACE_NAV.length, 5);
    assert.deepEqual(
      ARTIST_WORKSPACE_NAV.map((n) => n.key),
      ["home", "creative-department", "my-work", "artist-dna", "membership"]
    );

    assert.equal(getSectionFromPath("/my-work"), "my-work");
    assert.equal(getSectionFromPath("/review"), "review");
    assert.equal(getSectionFromPath("/requests"), "requests");
    assert.equal(getSectionFromPath("/projects"), "projects");
    assert.equal(getSectionFromPath("/library"), "library");
    assert.equal(getSectionFromPath("/assets"), "library");
    assert.equal(getSectionFromPath("/resource-vault"), "library");

    assert.equal(getTabFromPath("/my-work"), "command-center");
    assert.equal(getTabFromPath("/library"), "command-center");
    assert.equal(getPathFromTab("resource-vault"), "/library");
    assert.equal(getPathFromTab("project-console"), "/projects");
  });

  it("enforces redesign architecture invariants in MyWorkView, LibraryView, and ClientReviewRoom", () => {
    const myWorkSrc = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/workspace/MyWorkView.tsx"),
      "utf8"
    );
    const librarySrc = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/workspace/LibraryView.tsx"),
      "utf8"
    );
    const reviewSrc = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/workspace/ClientReviewRoom.tsx"),
      "utf8"
    );

    // Dual-theme tokens (no legacy hardcoded dark card backgrounds)
    assert.equal(myWorkSrc.includes("bg-[#0B0B0B]"), false);
    assert.equal(myWorkSrc.includes("bg-[#0C0C0C]"), false);
    assert.equal(librarySrc.includes("bg-[#23232A]"), false);

    // Strictly 2 primary My Work tabs + nonReleaseOnly passed to ClientReviewRoom
    assert.ok(myWorkSrc.includes('label: "Work Desk"'));
    assert.ok(myWorkSrc.includes('label: "Library"'));
    assert.ok(myWorkSrc.includes("nonReleaseOnly={true}"));
    assert.ok(myWorkSrc.includes("initialJobId={reviewJobId}"));
    assert.ok(myWorkSrc.includes('onNavigateSection("releases")'));
    assert.ok(myWorkSrc.includes('onNavigateSection("content-studio")'));
    assert.ok(reviewSrc.includes("isNonReleaseWorkJob"));

    // Library features: search, filters, view toggle, fallback, safe URL, canEdit gating
    assert.ok(librarySrc.includes("isNonReleaseLibraryAsset"));
    assert.ok(librarySrc.includes("onError={() => setImgFailed(true)}"));
    assert.ok(librarySrc.includes("isSafeAssetUrl"));
    assert.ok(librarySrc.includes('activeWorkspace?.role !== "viewer"'));
    assert.ok(librarySrc.includes('aria-label="Search library"'));
    assert.ok(librarySrc.includes('aria-label="Grid view"'));
    assert.ok(librarySrc.includes('aria-label="List view"'));
    assert.ok(librarySrc.includes('referrerPolicy="no-referrer"'));
  });
});

describe("My Work backend isolation, release protection & viewer permissions", () => {
  before(async () => {
    const persMod = await import("../server/db/persistence");
    JsonStore = persMod.JsonStore;
    setActiveStore = persMod.setActiveStore;
    setActiveStore(new JsonStore(tempDbPath));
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

  async function signupArtist(email: string, name: string) {
    const res = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email,
        password: "ArtistTestPassword!123",
        fullName: name,
        workspaceName: `${name} Studio`,
        identityType: "artist",
      },
    });
    assert.equal(res.status, 201, res.text);
    return {
      token: res.json.token as string,
      user: res.json.user,
      workspaceId: res.json.workspaces[0].id as string,
    };
  }

  it("enforces tenant isolation, viewer read-only, and excludes release-owned assets from library scope", async () => {
    const owner = await signupArtist("owner-mw@keedohub.test", "Owner Artist");
    const outsider = await signupArtist("outsider-mw@keedohub.test", "Outsider Artist");
    const viewer = await signupArtist("viewer-mw@keedohub.test", "Viewer User");

    // Grant viewer read-only membership to owner's workspace
    db.addWorkspaceMember(owner.workspaceId, {
      userId: viewer.user.id,
      email: viewer.user.email,
      name: viewer.user.fullName || "Viewer User",
      role: "viewer" as any,
      status: "active",
      invitedBy: owner.user.id,
    });
    await db.flushPersistence();

    // Seed non-release asset and release-owned asset in owner workspace
    const nonReleaseRes = await apiFetch(`/api/workspaces/${owner.workspaceId}/assets`, {
      method: "POST",
      token: owner.token,
      body: {
        name: "Press-Portrait.png",
        title: "Press Portrait",
        category: "photo",
        url: "https://cdn.keedohub.test/press-portrait.png",
        status: "approved",
      },
    });
    assert.equal(nonReleaseRes.status, 201, nonReleaseRes.text);
    const nonReleaseId = nonReleaseRes.json.asset.id;

    db.data.assets.push({
      id: "asset-rel-locked",
      workspaceId: owner.workspaceId,
      releaseId: "rel-secret-1",
      name: "Locked-Campaign-Kit.png",
      title: "Locked Campaign Kit",
      category: "artwork",
      url: "https://cdn.keedohub.test/locked-kit.png",
      status: "approved",
      metadata: { source: "release_campaign_kit", releaseId: "rel-secret-1" },
      createdAt: new Date().toISOString(),
    } as any);
    await db.flushPersistence();

    // Library scope excludes release-owned asset and retains non-release asset
    const libRes = await apiFetch(
      `/api/workspaces/${owner.workspaceId}/assets?scope=library`,
      { token: owner.token }
    );
    assert.equal(libRes.status, 200, libRes.text);
    const returnedIds = (libRes.json.assets || []).map((a: any) => a.id);
    assert.ok(returnedIds.includes(nonReleaseId));
    assert.equal(returnedIds.includes("asset-rel-locked"), false);

    // Cross-workspace outsider receives 403 on assets & production jobs
    const outsiderAssets = await apiFetch(
      `/api/workspaces/${owner.workspaceId}/assets?scope=library`,
      { token: outsider.token }
    );
    assert.equal(outsiderAssets.status, 403);

    const outsiderJobs = await apiFetch(
      `/api/workspaces/${owner.workspaceId}/production-jobs`,
      { token: outsider.token }
    );
    assert.equal(outsiderJobs.status, 403);

    // Viewer can read library, cannot create/update/delete assets
    const viewerRead = await apiFetch(
      `/api/workspaces/${owner.workspaceId}/assets?scope=library`,
      { token: viewer.token }
    );
    assert.equal(viewerRead.status, 200);

    const viewerCreate = await apiFetch(`/api/workspaces/${owner.workspaceId}/assets`, {
      method: "POST",
      token: viewer.token,
      body: {
        name: "Unauthorized.png",
        url: "https://cdn.keedohub.test/no.png",
      },
    });
    assert.equal(viewerCreate.status, 403);

    const viewerUpdate = await apiFetch(
      `/api/workspaces/${owner.workspaceId}/assets/${nonReleaseId}`,
      {
        method: "PUT",
        token: viewer.token,
        body: { title: "Tampered" },
      }
    );
    assert.equal(viewerUpdate.status, 403);

    const viewerDelete = await apiFetch(
      `/api/workspaces/${owner.workspaceId}/assets/${nonReleaseId}`,
      {
        method: "DELETE",
        token: viewer.token,
      }
    );
    assert.equal(viewerDelete.status, 403);

    // Owner can rename non-release asset cleanly and it persists across reload (GET)
    const ownerRename = await apiFetch(
      `/api/workspaces/${owner.workspaceId}/assets/${nonReleaseId}`,
      {
        method: "PUT",
        token: owner.token,
        body: { name: "Press Portrait Final", title: "Press Portrait Final" },
      }
    );
    assert.equal(ownerRename.status, 200, ownerRename.text);
    assert.equal(ownerRename.json.asset.title, "Press Portrait Final");

    const reloadLib = await apiFetch(
      `/api/workspaces/${owner.workspaceId}/assets?scope=library`,
      { token: owner.token }
    );
    assert.equal(reloadLib.status, 200);
    const reloaded = (reloadLib.json.assets || []).find((a: any) => a.id === nonReleaseId);
    assert.ok(reloaded);
    assert.equal(reloaded.name, "Press Portrait Final");
    assert.equal(reloaded.title, "Press Portrait Final");

    // Viewer cannot submit brief clarifications on a production job (403)
    const viewerClarify = await apiFetch(
      `/api/workspaces/${owner.workspaceId}/production-jobs/job-test-1/clarify`,
      {
        method: "POST",
        token: viewer.token,
        body: { response: "Unauthorized clarification" },
      }
    );
    assert.equal(viewerClarify.status, 403);

    // MyWorkView uses real ProductionJob fields (serviceName, clarifications[].prompt, revisions, live linkedJob status)
    const myWorkSrc = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/workspace/MyWorkView.tsx"),
      "utf8"
    );
    assert.ok(myWorkSrc.includes("resolveJobDisplayTitle"));
    assert.ok(myWorkSrc.includes("job?.serviceName"));
    assert.ok(myWorkSrc.includes("job?.clarifications"));
    assert.ok(myWorkSrc.includes("extractRevisionSnippet"));
    assert.ok(myWorkSrc.includes("linkedJob?.status"));
  });
});
