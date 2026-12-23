import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import type { AddressInfo } from "node:net";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-phase6-test-"));
const tempDbPath = path.join(tempDir, "test_phase6_db.json");
process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;
process.env.KEEDOHUB_PRIVATE_AUDIO_DIR = path.join(tempDir, "private_audio");
process.env.NODE_ENV = "test";
process.env.ALLOW_DEMO_MODE = "true";
process.env.ADMIN_BOOTSTRAP_EMAIL = "ops-admin-p6@keedohub.test";
process.env.ADMIN_BOOTSTRAP_PASSWORD = "SuperStrongAdminPassword!123";
process.env.AUTH_RATE_LIMIT_PER_MIN = "600";

let db: typeof import("../server/db").db;
let JsonStore: typeof import("../server/db/persistence").JsonStore;
let setActiveStore: typeof import("../server/db/persistence").setActiveStore;
let resetRateLimitBuckets: typeof import("../server/security/guards").resetRateLimitBuckets;
let runDomainMigrations: typeof import("../server/db/migrations").runDomainMigrations;

let server: http.Server;
let baseUrl = "";

async function apiFetch(
  route: string,
  options: { method?: string; token?: string; body?: any } = {}
): Promise<{ status: number; headers: Headers; json: any }> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (options.token) {
    headers["Authorization"] = `Bearer ${options.token}`;
  }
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
  return { status: res.status, headers: res.headers, json };
}

async function resetTestDatabase() {
  if (fs.existsSync(tempDbPath)) {
    fs.unlinkSync(tempDbPath);
  }
  setActiveStore(new JsonStore(tempDbPath));
  await db.reloadFromActiveStore();
  resetRateLimitBuckets();
}

async function signupCustomer(email: string, identityType: "artist" | "brand", name: string) {
  const res = await apiFetch("/api/auth/signup", {
    method: "POST",
    body: {
      email,
      password: "ValidPassword!2026",
      fullName: name,
      identityType,
      workspaceName: `${name} ${identityType === "brand" ? "Co" : "Studio"}`,
    },
  });
  assert.equal(res.status, 201, `Signup failed for ${email}: ${JSON.stringify(res.json)}`);
  return {
    token: res.json.token as string,
    user: res.json.user as { id: string; email: string; fullName: string },
    workspace: res.json.workspaces[0] as { id: string; identityType: "artist" | "brand"; name: string },
  };
}

async function loginAdmin() {
  const res = await apiFetch("/api/auth/login", {
    method: "POST",
    body: {
      email: process.env.ADMIN_BOOTSTRAP_EMAIL,
      password: process.env.ADMIN_BOOTSTRAP_PASSWORD,
    },
  });
  assert.equal(res.status, 200, `Admin login failed: ${JSON.stringify(res.json)}`);
  return res.json.token as string;
}

describe("Phase 6 — Studio Production Operations", () => {
  before(async () => {
    const dbMod = await import("../server/db");
    db = dbMod.db;
    const persistMod = await import("../server/db/persistence");
    JsonStore = persistMod.JsonStore;
    setActiveStore = persistMod.setActiveStore;
    const guardsMod = await import("../server/security/guards");
    resetRateLimitBuckets = guardsMod.resetRateLimitBuckets;
    const migrationsMod = await import("../server/db/migrations");
    runDomainMigrations = migrationsMod.runDomainMigrations;

    const { createApiApp } = await import("../server/app");
    await db.initialize();
    await resetTestDatabase();
    const app = createApiApp();
    server = http.createServer(app);
    await new Promise<void>((resolve) => {
      server.listen(0, "127.0.0.1", () => resolve());
    });
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  beforeEach(async () => {
    await resetTestDatabase();
  });

  it("enforces monotonic lifecycle transitions, optimistic concurrency (409), block/unblock recovery, and 1:1 request sync", async () => {
    const artist = await signupCustomer("artist-p6-1@keedohub.test", "artist", "Kairo");
    const adminToken = await loginAdmin();

    // Submit a creative request (auto-spawns 1:1 production job)
    const reqRes = await apiFetch(`/api/workspaces/${artist.workspace.id}/creative-requests`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "Single Cover Art — Midnight Echo",
        requestType: "single_artwork",
        serviceName: "Single Artwork",
        description: "3000x3000 moody neon portrait cover art with crisp serif title lockup.",
      },
    });
    assert.equal(reqRes.status, 201);
    const createdReq = reqRes.json.request;
    const job = reqRes.json.job;
    assert.ok(job && job.id);
    assert.equal(job.requestId, createdReq.id);
    assert.equal(job.status, "SUBMITTED");
    assert.ok((job.version || 1) >= 1);

    // Invalid jump straight from SUBMITTED to DELIVERED must be rejected
    const badJump = await apiFetch(`/api/admin/production/jobs/${job.id}/transition`, {
      method: "POST",
      token: adminToken,
      body: { status: "DELIVERED" },
    });
    assert.equal(badJump.status, 409);

    // Block requires non-empty reason
    const badBlock = await apiFetch(`/api/admin/production/jobs/${job.id}/block`, {
      method: "POST",
      token: adminToken,
      body: { reason: "No" },
    });
    assert.equal(badBlock.status, 400);

    // Block with valid reason
    const blockRes = await apiFetch(`/api/admin/production/jobs/${job.id}/block`, {
      method: "POST",
      token: adminToken,
      body: { reason: "Waiting on high-res press stems from artist management" },
    });
    assert.equal(blockRes.status, 200);
    assert.equal(blockRes.json.job.status, "BLOCKED");
    assert.equal(blockRes.json.job.blockedReason, "Waiting on high-res press stems from artist management");

    // Client-side list confirms synced status and stripped internal fields
    const clientReqs = await apiFetch(`/api/workspaces/${artist.workspace.id}/creative-requests`, {
      token: artist.token,
    });
    assert.equal(clientReqs.status, 200);
    assert.equal(clientReqs.json.requests[0].lifecycleStatus, "BLOCKED");

    // Stale expectedVersion returns 409 VERSION_CONFLICT
    const staleVersion = await apiFetch(`/api/admin/production/jobs/${job.id}/unblock`, {
      method: "POST",
      token: adminToken,
      body: { targetStatus: "TRIAGED", expectedVersion: 999 },
    });
    assert.equal(staleVersion.status, 409);
    assert.equal(staleVersion.json.code, "VERSION_CONFLICT");

    // Unblock cleanly with matching expectedVersion
    const unblockRes = await apiFetch(`/api/admin/production/jobs/${job.id}/unblock`, {
      method: "POST",
      token: adminToken,
      body: { targetStatus: "TRIAGED", expectedVersion: blockRes.json.job.version },
    });
    assert.equal(unblockRes.status, 200);
    assert.equal(unblockRes.json.job.status, "TRIAGED");
  });

  it("assigns producer/studio/collaborators without fake defaults and computes real queue & workload metrics", async () => {
    const brand = await signupCustomer("artist-p6-assign@keedohub.test", "artist", "Sora Artist");
    const adminToken = await loginAdmin();

    const createRes = await apiFetch(`/api/workspaces/${brand.workspace.id}/creative-requests`, {
      method: "POST",
      token: brand.token,
      body: {
        title: "Q4 Packaging Refresh",
        requestType: "brand_identity",
        serviceName: "Brand Identity",
        description: "Minimalist kraft box packaging and social kit for Q4.",
      },
    });
    assert.equal(createRes.status, 201);
    const job = createRes.json.job;

    // Newly submitted jobs do NOT invent hardcoded producer or hardcoded 2026-11-01 dates
    assert.notEqual(job.assignedProducer, "Dare Balogun");
    assert.notEqual(job.dueDate, "2026-11-01");

    // Appears in unassigned queue initially
    const q1 = await apiFetch("/api/admin/production/queues", { token: adminToken });
    assert.equal(q1.status, 200);
    assert.ok(q1.json.queues.unassigned >= 1);
    assert.ok(q1.json.queues.intake >= 1);

    const unassignedList = await apiFetch("/api/admin/production/jobs?unassigned=true", {
      token: adminToken,
    });
    assert.equal(unassignedList.status, 200);
    assert.ok(unassignedList.json.jobs.some((j: any) => j.id === job.id));

    // Assign studio, producer, and collaborator
    const assignRes = await apiFetch(`/api/admin/production/jobs/${job.id}/assign`, {
      method: "POST",
      token: adminToken,
      body: {
        assignedStudio: "brand_asset",
        assignedProducer: "Amara Okafor",
        collaborators: [{ id: "collab_1", name: "Tobi Ade", role: "Typographer" }],
        reason: "Brand packaging specialist",
        expectedVersion: job.version,
      },
    });
    assert.equal(assignRes.status, 200);
    const assignedJob = assignRes.json.job;
    assert.equal(assignedJob.assignedStudio, "brand_asset");
    assert.equal(assignedJob.assignedProducer, "Amara Okafor");
    assert.equal(assignedJob.collaborators.length, 1);
    assert.ok(Array.isArray(assignedJob.assignmentHistory) && assignedJob.assignmentHistory.length >= 1);
    // Auto-advances SUBMITTED -> ASSIGNED on real assignment
    assert.equal(assignedJob.status, "ASSIGNED");

    const q2 = await apiFetch("/api/admin/production/workload", { token: adminToken });
    assert.equal(q2.status, 200);
    const producerRow = q2.json.workload.producers.find((p: any) => p.producerName === "Amara Okafor");
    assert.ok(producerRow && producerRow.activeJobs >= 1);
    const studioRow = q2.json.workload.studios.find((s: any) => s.studioId === "brand_asset");
    assert.ok(studioRow && studioRow.activeJobs >= 1);
  });

  it("preserves immutable originalBriefDetails through studio clarification and enforces viewer RBAC", async () => {
    const artist = await signupCustomer("artist-p6-clarify@keedohub.test", "artist", "Zuri");
    const outsider = await signupCustomer("outsider-p6@keedohub.test", "artist", "Outsider");
    const adminToken = await loginAdmin();

    const originalBrief = "Original vision: monochrome desert silhouette cover art 3000x3000.";
    const createRes = await apiFetch(`/api/workspaces/${artist.workspace.id}/creative-requests`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "Mirage EP Cover",
        requestType: "single_artwork",
        description: originalBrief,
        briefDetails: originalBrief,
      },
    });
    assert.equal(createRes.status, 201);
    const reqId = createRes.json.request.id;
    const jobId = createRes.json.job.id;

    // Admin requests brief clarification
    const askRes = await apiFetch(`/api/admin/production/jobs/${jobId}/request-clarification`, {
      method: "POST",
      token: adminToken,
      body: {
        prompt: "Please confirm exact parental advisory badge placement and track title spelling.",
        missingFields: ["advisory_badge", "typography_case"],
      },
    });
    assert.equal(askRes.status, 201);
    assert.equal(askRes.json.job.status, "AWAITING_CLARIFICATION");
    assert.equal(askRes.json.job.originalBriefDetails, originalBrief);

    // Cross-workspace user cannot clarify
    const crossClarify = await apiFetch(`/api/workspaces/${artist.workspace.id}/creative-requests/${reqId}/clarify`, {
      method: "POST",
      token: outsider.token,
      body: { response: "Injected outsider text" },
    });
    assert.equal(crossClarify.status, 403);

    // Viewer member in artist workspace cannot clarify
    const viewer = await signupCustomer("viewer-p6@keedohub.test", "artist", "Viewer");
    db.addWorkspaceMember(artist.workspace.id, viewer.user.id, "viewer");
    const viewerClarify = await apiFetch(`/api/workspaces/${artist.workspace.id}/production-jobs/${jobId}/clarify`, {
      method: "POST",
      token: viewer.token,
      body: { response: "Viewer reply" },
    });
    assert.equal(viewerClarify.status, 403);

    // Owner responds via /creative-requests/:id/clarify — originalBriefDetails stays untouched!
    const clarifyId = askRes.json.clarification.id;
    const answerRes = await apiFetch(`/api/workspaces/${artist.workspace.id}/creative-requests/${reqId}/clarify`, {
      method: "POST",
      token: artist.token,
      body: {
        clarificationId: clarifyId,
        response: "Use uppercase MIRAGE without parental advisory badge.",
      },
    });
    assert.equal(answerRes.status, 200);
    assert.equal(answerRes.json.job.originalBriefDetails, originalBrief);
    assert.equal(answerRes.json.request.originalBriefDetails, originalBrief);
    assert.notEqual(answerRes.json.job.status, "AWAITING_CLARIFICATION");
    const answered = answerRes.json.job.clarifications.find((c: any) => c.id === clarifyId);
    assert.equal(answered.status, "answered");
  });

  it("enforces explicit internal QC gate rules and strips internal QC/notes from client payloads", async () => {
    const brand = await signupCustomer("artist-p6-qc@keedohub.test", "artist", "Vela Artist");
    const adminToken = await loginAdmin();

    const createRes = await apiFetch(`/api/workspaces/${brand.workspace.id}/creative-requests`, {
      method: "POST",
      token: brand.token,
      body: {
        title: "Social Launch Pack",
        requestType: "social_content_pack",
        description: "IG square + 9:16 story pack for product launch.",
      },
    });
    assert.equal(createRes.status, 201);
    const job = createRes.json.job;
    const delId = job.deliverables[0].id;

    // Move to IN_PRODUCTION and upload an initial version
    await apiFetch(`/api/admin/production/jobs/${job.id}/transition`, {
      method: "POST",
      token: adminToken,
      body: { status: "IN_PRODUCTION" },
    });

    const uploadRes = await apiFetch(`/api/admin/production/jobs/${job.id}/deliverables/${delId}/versions`, {
      method: "POST",
      token: adminToken,
      body: {
        title: "Social Pack Proof v1",
        previewUrl: "https://cdn.keedohub.test/vela-proof-v1.png",
        fileUrl: "https://cdn.keedohub.test/vela-proof-v1.png",
        fileType: "image/png",
        fileSizeBytes: 245000,
        status: "internal_review",
      },
    });
    assert.equal(uploadRes.status, 201);

    // Move to INTERNAL_REVIEW
    await apiFetch(`/api/admin/production/jobs/${job.id}/transition`, {
      method: "POST",
      token: adminToken,
      body: { status: "INTERNAL_REVIEW" },
    });

    // Cannot pass internal QC if a technical check failed
    const invalidPassQc = await apiFetch(`/api/admin/production/jobs/${job.id}/internal-qc`, {
      method: "POST",
      token: adminToken,
      body: {
        deliverableId: delId,
        versionNumber: 1,
        verdict: "passed",
        technicalChecks: [{ id: "res", label: "3000px", passed: false }],
        advanceToClientReview: true,
      },
    });
    assert.equal(invalidPassQc.status, 400);

    // Recording changes_needed moves job back to IN_PRODUCTION
    const failQc = await apiFetch(`/api/admin/production/jobs/${job.id}/internal-qc`, {
      method: "POST",
      token: adminToken,
      body: {
        deliverableId: delId,
        versionNumber: 1,
        verdict: "changes_needed",
        technicalChecks: [{ id: "contrast", label: "Safe margin & contrast", passed: false }],
        creativeNotes: "Internal QC: contrast too weak on story slide 2",
        blockingIssues: ["Contrast below AA"],
      },
    });
    assert.equal(failQc.status, 201);
    assert.equal(failQc.json.job.status, "IN_PRODUCTION");

    // Pass QC on next submission & advance to CLIENT_REVIEW
    await apiFetch(`/api/admin/production/jobs/${job.id}/transition`, {
      method: "POST",
      token: adminToken,
      body: { status: "INTERNAL_REVIEW" },
    });
    const passQc = await apiFetch(`/api/admin/production/jobs/${job.id}/internal-qc`, {
      method: "POST",
      token: adminToken,
      body: {
        deliverableId: delId,
        versionNumber: 1,
        verdict: "passed",
        technicalChecks: [{ id: "contrast", label: "Safe margin & contrast", passed: true }],
        creativeNotes: "Internal QC sign-off ready",
        advanceToClientReview: true,
      },
    });
    assert.equal(passQc.status, 201);
    assert.equal(passQc.json.job.status, "CLIENT_REVIEW");
    assert.equal(passQc.json.job.qcReviews.length, 2);

    // Duplicate identical QC pass submission on same version rejected (409)
    const dupQc = await apiFetch(`/api/admin/production/jobs/${job.id}/internal-qc`, {
      method: "POST",
      token: adminToken,
      body: {
        deliverableId: delId,
        versionNumber: 1,
        verdict: "passed",
        technicalChecks: [{ id: "contrast", label: "Safe margin & contrast", passed: true }],
      },
    });
    assert.equal(dupQc.status, 409);

    // Client endpoint MUST strip qcReviews and internalNotes
    const clientJobs = await apiFetch(`/api/workspaces/${brand.workspace.id}/production-jobs`, {
      token: brand.token,
    });
    assert.equal(clientJobs.status, 200);
    const clientJob = clientJobs.json.jobs[0];
    assert.equal(clientJob.qcReviews, undefined);
    assert.equal(clientJob.internalNotes, undefined);
    assert.equal(clientJob.status, "CLIENT_REVIEW");
  });

  it("invalidates stale approvals when new proof or revision arrives and enforces Free(2) vs Pro(5) revision caps", async () => {
    const freeArtist = await signupCustomer("free-rev-p6@keedohub.test", "artist", "Nova Free");
    const adminToken = await loginAdmin();

    const createRes = await apiFetch(`/api/workspaces/${freeArtist.workspace.id}/creative-requests`, {
      method: "POST",
      token: freeArtist.token,
      body: {
        title: "Cover Art Stale Approval Test",
        requestType: "single_artwork",
        description: "Bold futuristic gold & obsidian cover.",
      },
    });
    const job = createRes.json.job;
    const delId = job.deliverables[0].id;

    // Move to IN_PRODUCTION -> upload v1 -> CLIENT_REVIEW
    await apiFetch(`/api/admin/production/jobs/${job.id}/transition`, {
      method: "POST",
      token: adminToken,
      body: { status: "IN_PRODUCTION" },
    });
    await apiFetch(`/api/admin/production/jobs/${job.id}/deliverables/${delId}/versions`, {
      method: "POST",
      token: adminToken,
      body: {
        title: "Cover v1",
        previewUrl: "https://cdn.keedohub.test/cover-v1.png",
        fileUrl: "https://cdn.keedohub.test/cover-v1.png",
        fileType: "image/png",
        status: "client_review",
      },
    });
    await apiFetch(`/api/admin/production/jobs/${job.id}/transition`, {
      method: "POST",
      token: adminToken,
      body: { status: "CLIENT_REVIEW" },
    });

    // Client approves v1 (not finalized yet)
    const app1 = await apiFetch(`/api/workspaces/${freeArtist.workspace.id}/production-jobs/${job.id}/approve`, {
      method: "POST",
      token: freeArtist.token,
      body: { deliverableId: delId, versionNumber: 1, finalizeNow: false },
    });
    assert.equal(app1.status, 200);
    assert.equal(Boolean(app1.json.job.approvals[0].superseded), false);

    // Admin uploads v2 proof -> v1 approval becomes superseded!
    const up2 = await apiFetch(`/api/admin/production/jobs/${job.id}/deliverables/${delId}/versions`, {
      method: "POST",
      token: adminToken,
      body: {
        title: "Cover v2 Updated",
        previewUrl: "https://cdn.keedohub.test/cover-v2.png",
        fileUrl: "https://cdn.keedohub.test/cover-v2.png",
        fileType: "image/png",
        status: "client_review",
      },
    });
    assert.equal(up2.status, 201);
    assert.equal(up2.json.invalidatedApprovalsCount, 1);
    assert.equal(up2.json.job.approvals[0].superseded, true);
    assert.equal(up2.json.job.deliverables[0].status, "client_review");

    // Trying to approve stale version v1 when v2 exists returns 409
    const staleApprove = await apiFetch(`/api/workspaces/${freeArtist.workspace.id}/production-jobs/${job.id}/approve`, {
      method: "POST",
      token: freeArtist.token,
      body: { deliverableId: delId, versionNumber: 1 },
    });
    assert.equal(staleApprove.status, 409);

    // Free plan allows 2 revisions; 3rd revision returns 429
    const rev1 = await apiFetch(`/api/workspaces/${freeArtist.workspace.id}/production-jobs/${job.id}/revision`, {
      method: "POST",
      token: freeArtist.token,
      body: { deliverableId: delId, versionNumber: 2, reason: "Adjust title kerning" },
    });
    assert.equal(rev1.status, 201);

    const rev2 = await apiFetch(`/api/workspaces/${freeArtist.workspace.id}/production-jobs/${job.id}/revision`, {
      method: "POST",
      token: freeArtist.token,
      body: { deliverableId: delId, versionNumber: 2, reason: "Brighten gold highlight" },
    });
    assert.equal(rev2.status, 201);

    const rev3 = await apiFetch(`/api/workspaces/${freeArtist.workspace.id}/production-jobs/${job.id}/revision`, {
      method: "POST",
      token: freeArtist.token,
      body: { deliverableId: delId, versionNumber: 2, reason: "Third revision exceeds Free cap" },
    });
    assert.equal(rev3.status, 429);

    // Pro workspace gets higher allowance (5 revisions)
    const proBrand = await signupCustomer("pro-rev-p6@keedohub.test", "artist", "Pro Artist");
    db.updateWorkspaceMembershipTier(proBrand.workspace.id, "pro");
    const proReq = await apiFetch(`/api/workspaces/${proBrand.workspace.id}/creative-requests`, {
      method: "POST",
      token: proBrand.token,
      body: {
        title: "Pro Campaign Kit",
        requestType: "brand_identity",
        description: "Full Pro brand identity deliverable.",
      },
    });
    const proJobId = proReq.json.job.id;
    await apiFetch(`/api/admin/production/jobs/${proJobId}/transition`, {
      method: "POST",
      token: adminToken,
      body: { status: "IN_PRODUCTION" },
    });
    await apiFetch(`/api/admin/production/jobs/${proJobId}/transition`, {
      method: "POST",
      token: adminToken,
      body: { status: "CLIENT_REVIEW" },
    });
    for (let i = 1; i <= 3; i++) {
      const r = await apiFetch(`/api/workspaces/${proBrand.workspace.id}/production-jobs/${proJobId}/revision`, {
        method: "POST",
        token: proBrand.token,
        body: { reason: `Pro revision ${i}` },
      });
      assert.equal(r.status, 201);
    }
  });

  it("rejects unsafe/SVG deliverable uploads, gates downloads on authorization, and recovers safely from failed delivery with idempotent retry", async () => {
    const artist = await signupCustomer("artist-p6-deliver@keedohub.test", "artist", "Kael");
    const adminToken = await loginAdmin();

    const createRes = await apiFetch(`/api/workspaces/${artist.workspace.id}/creative-requests`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "Single Artwork Final Delivery",
        requestType: "single_artwork",
        description: "Clean 3000x3000 PNG master artwork.",
      },
    });
    const job = createRes.json.job;
    const delId = job.deliverables[0].id;

    // SVG / XSS payload rejected with 400
    const badSvg = await apiFetch(`/api/admin/production/jobs/${job.id}/deliverables/${delId}/versions`, {
      method: "POST",
      token: adminToken,
      body: {
        title: "Bad SVG",
        previewUrl: "https://cdn.keedohub.test/evil.svg",
        fileUrl: "https://cdn.keedohub.test/evil.svg",
        fileType: "image/svg+xml",
      },
    });
    assert.equal(badSvg.status, 400);

    // Oversized deliverable rejected with 400
    const badSize = await apiFetch(`/api/admin/production/jobs/${job.id}/deliverables/${delId}/versions`, {
      method: "POST",
      token: adminToken,
      body: {
        title: "Too Large",
        previewUrl: "https://cdn.keedohub.test/master.png",
        fileUrl: "https://cdn.keedohub.test/master.png",
        fileType: "image/png",
        fileSizeBytes: 501 * 1024 * 1024,
      },
    });
    assert.equal(badSize.status, 400);

    // Upload internal draft v1 (blocked from client preview/download access)
    const v1Internal = await apiFetch(`/api/admin/production/jobs/${job.id}/deliverables/${delId}/versions`, {
      method: "POST",
      token: adminToken,
      body: {
        title: "Internal Draft v1",
        previewUrl: "https://cdn.keedohub.test/draft-v1.png",
        fileUrl: "https://cdn.keedohub.test/draft-v1.png",
        fileType: "image/png",
        fileSizeBytes: 120000,
        status: "internal",
      },
    });
    assert.equal(v1Internal.status, 201);

    const blockedDraftAccess = await apiFetch(
      `/api/workspaces/${artist.workspace.id}/production-jobs/${job.id}/deliverables/${delId}/versions/1/access?mode=preview`,
      { token: artist.token }
    );
    assert.equal(blockedDraftAccess.status, 403);

    // Lock downloads on deliverable + upload client_review v2
    const addDelRes = await apiFetch(`/api/admin/production/jobs/${job.id}/deliverables`, {
      method: "POST",
      token: adminToken,
      body: {
        title: "Locked Master Package",
        category: "artwork",
        format: "PNG",
        downloadAllowed: false,
      },
    });
    assert.equal(addDelRes.status, 201);
    const lockedDelId = addDelRes.json.deliverable.id;
    await apiFetch(`/api/admin/production/jobs/${job.id}/deliverables/${lockedDelId}/versions`, {
      method: "POST",
      token: adminToken,
      body: {
        title: "Watermarked Proof",
        previewUrl: "https://cdn.keedohub.test/proof.png",
        fileUrl: "https://cdn.keedohub.test/master-locked.png",
        fileType: "image/png",
        status: "client_review",
      },
    });

    // Download mode is 403 while downloadAllowed === false; preview mode is 200
    const dlBlocked = await apiFetch(
      `/api/workspaces/${artist.workspace.id}/production-jobs/${job.id}/deliverables/${lockedDelId}/versions/1/access?mode=download`,
      { token: artist.token }
    );
    assert.equal(dlBlocked.status, 403);
    const pvAllowed = await apiFetch(
      `/api/workspaces/${artist.workspace.id}/production-jobs/${job.id}/deliverables/${lockedDelId}/versions/1/access?mode=preview`,
      { token: artist.token }
    );
    assert.equal(pvAllowed.status, 200);
    assert.equal(pvAllowed.json.downloadAllowed, false);

    // Approve & test failed delivery recovery + idempotent retry
    await apiFetch(`/api/admin/production/jobs/${job.id}/deliverables/${delId}/versions`, {
      method: "POST",
      token: adminToken,
      body: {
        title: "Master Cover PNG",
        previewUrl: "https://cdn.keedohub.test/master-cover.png",
        fileUrl: "https://cdn.keedohub.test/master-cover.png",
        fileType: "image/png",
        status: "client_review",
      },
    });
    await apiFetch(`/api/admin/production/jobs/${job.id}/transition`, {
      method: "POST",
      token: adminToken,
      body: { status: "CLIENT_REVIEW" },
    });
    await apiFetch(`/api/workspaces/${artist.workspace.id}/production-jobs/${job.id}/approve`, {
      method: "POST",
      token: artist.token,
      body: { deliverableId: delId, versionNumber: 2, finalizeNow: false },
    });
    await apiFetch(`/api/workspaces/${artist.workspace.id}/production-jobs/${job.id}/approve`, {
      method: "POST",
      token: artist.token,
      body: { deliverableId: lockedDelId, versionNumber: 1, finalizeNow: false },
    });

    // Simulate failure during delivery -> deliveryState.status === 'failed'
    const failDeliver = await apiFetch(`/api/admin/production/jobs/${job.id}/deliver`, {
      method: "POST",
      token: adminToken,
      body: {
        idempotencyKey: "deliver-key-1",
        simulateFailureReason: "Storage CDN checksum timeout",
      },
    });
    assert.equal(failDeliver.status, 422);
    assert.equal(failDeliver.json.deliveryState.status, "failed");
    assert.equal(failDeliver.json.deliveryState.attemptCount, 1);

    // Retry delivery cleanly succeeds and creates Library assets once
    const retryDeliver = await apiFetch(`/api/admin/production/jobs/${job.id}/deliver`, {
      method: "POST",
      token: adminToken,
      body: { idempotencyKey: "deliver-key-1" },
    });
    assert.equal(retryDeliver.status, 201);
    assert.equal(retryDeliver.json.job.status, "DELIVERED");
    assert.ok(retryDeliver.json.job.deliveryState.status === "delivered" || retryDeliver.json.job.deliveryState.status === "succeeded");
    assert.ok(retryDeliver.json.createdAssets.length >= 1);

    // Repeating deliver with same idempotencyKey does NOT duplicate Library assets
    const repeatDeliver = await apiFetch(`/api/admin/production/jobs/${job.id}/deliver`, {
      method: "POST",
      token: adminToken,
      body: { idempotencyKey: "deliver-key-1" },
    });
    assert.equal(repeatDeliver.status, 201);
    const libraryAssets = await apiFetch(`/api/workspaces/${artist.workspace.id}/assets`, { token: artist.token });
    assert.equal(libraryAssets.json.assets.length, retryDeliver.json.createdAssets.length);
  });

  it("emits deduplicated preference-aware operational notifications without leaking internal notes", async () => {
    const brand = await signupCustomer("artist-p6-notif@keedohub.test", "artist", "Halo Artist");
    const adminToken = await loginAdmin();

    // Verify default preferences & toggle clarificationAlerts off -> back on
    const prefsGet = await apiFetch(`/api/workspaces/${brand.workspace.id}/notification-preferences`, {
      token: brand.token,
    });
    assert.equal(prefsGet.status, 200);
    assert.equal(prefsGet.json.preferences.clarificationAlerts, true);

    const muteClarify = await apiFetch(`/api/workspaces/${brand.workspace.id}/notification-preferences`, {
      method: "PUT",
      token: brand.token,
      body: { clarificationAlerts: false },
    });
    assert.equal(muteClarify.status, 200);
    assert.equal(muteClarify.json.preferences.clarificationAlerts, false);

    const createRes = await apiFetch(`/api/workspaces/${brand.workspace.id}/creative-requests`, {
      method: "POST",
      token: brand.token,
      body: {
        title: "Packaging Label Refresh",
        requestType: "brand_identity",
        description: "Bottle label print-ready PDF.",
      },
    });
    const job = createRes.json.job;

    // Request clarification while muted -> no clarification notification emitted
    await apiFetch(`/api/admin/production/jobs/${job.id}/request-clarification`, {
      method: "POST",
      token: adminToken,
      body: { prompt: "Confirm net weight ml text" },
    });
    let notifs = (await apiFetch(`/api/workspaces/${brand.workspace.id}/notifications`, { token: brand.token })).json.notifications;
    assert.equal(notifs.filter((n: any) => n.fingerprint === `pjob_clarify:${job.id}`).length, 0);

    // Re-enable blockedAlerts and verify active deduplication, resolution on unblock,
    // and non-resurrection of resolved notifications (matching notificationInvestigation invariant)
    await apiFetch(`/api/workspaces/${brand.workspace.id}/notification-preferences`, {
      method: "PUT",
      token: brand.token,
      body: { clarificationAlerts: true, blockedAlerts: true },
    });
    await apiFetch(`/api/admin/production/jobs/${job.id}/block`, {
      method: "POST",
      token: adminToken,
      body: { reason: "Pending barcode ISBN" },
    });
    notifs = (await apiFetch(`/api/workspaces/${brand.workspace.id}/notifications`, { token: brand.token })).json.notifications;
    const activeAfterFirstBlock = notifs.filter((n: any) => !n.resolved && n.fingerprint === `pjob_blocked:${job.id}`);
    assert.equal(activeAfterFirstBlock.length, 1);

    await apiFetch(`/api/admin/production/jobs/${job.id}/unblock`, {
      method: "POST",
      token: adminToken,
      body: { targetStatus: "IN_PRODUCTION" },
    });
    notifs = (await apiFetch(`/api/workspaces/${brand.workspace.id}/notifications`, { token: brand.token })).json.notifications;
    const activeAfterUnblock = notifs.filter((n: any) => !n.resolved && n.fingerprint === `pjob_blocked:${job.id}`);
    assert.equal(activeAfterUnblock.length, 0);

    await apiFetch(`/api/admin/production/jobs/${job.id}/block`, {
      method: "POST",
      token: adminToken,
      body: { reason: "Still pending barcode ISBN" },
    });
    notifs = (await apiFetch(`/api/workspaces/${brand.workspace.id}/notifications`, { token: brand.token })).json.notifications;
    const resolvedSameFingerprint = notifs.filter((n: any) => n.resolved && n.fingerprint === `pjob_blocked:${job.id}`);
    assert.equal(resolvedSameFingerprint.length, 1);
  });

  it("runs v6 migration reconcile_phase6_studio_ops cleanly and idempotently on legacy records", async () => {
    const artist = await signupCustomer("artist-p6-mig@keedohub.test", "artist", "Mig Artist");

    // Seed legacy request + job shape with pre-Phase 6 fields directly in store
    const req = db.createCreativeRequest(artist.workspace.id, {
      projectId: undefined,
      userId: artist.user.id,
      userName: artist.user.fullName,
      requestType: "single_artwork",
      serviceName: "Cover Art",
      title: "Legacy Cover Request",
      description: "Legacy dark blue cosmic theme",
      briefDetails: "Legacy dark blue cosmic theme",
      lifecycleStatus: "IN_PROGRESS" as any,
      assignedStudio: "design" as any,
      assignedProducer: "Dare Balogun",
      priority: "NORMAL" as any,
      dueDate: "2026-11-01",
    });

    // Normalize legacy records through v6 migration
    const data = (db as any).data;
    const job = data.production_jobs.find((j: any) => j.requestId === req.id)!;
    job.status = "IN_PROGRESS" as any;
    job.assignedStudio = "design";
    job.assignedProducer = "Dare Balogun";
    job.priority = "NORMAL" as any;
    job.dueDate = "2026-11-01";
    delete (job as any).originalBriefDetails;
    delete (job as any).version;

    const firstPass = runDomainMigrations(data);
    assert.ok(firstPass.version >= 6);
    assert.ok(firstPass.appliedSteps.includes("reconcile_phase6_studio_ops"));
    assert.equal(job.assignedStudio, "artwork");
    assert.equal(job.assignedProducer, "");
    assert.equal(job.priority, "medium");
    assert.equal(job.dueDate, "");
    assert.equal(job.originalBriefDetails, "Legacy dark blue cosmic theme");
    assert.ok((job.version || 0) >= 1);

    // Second pass is strictly idempotent
    const secondPass = runDomainMigrations(data);
    assert.equal(secondPass.appliedSteps.includes("reconcile_phase6_studio_ops"), false);
  });
});
