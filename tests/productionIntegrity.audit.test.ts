import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import type { AddressInfo } from "node:net";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-integrity-test-"));
const tempDbPath = path.join(tempDir, "test_db.json");
process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;
process.env.KEEDOHUB_PRIVATE_AUDIO_DIR = path.join(tempDir, "private_audio");
process.env.NODE_ENV = "test";
process.env.ALLOW_DEMO_MODE = "true";
process.env.ADMIN_BOOTSTRAP_EMAIL = "integrity-admin@keedohub.test";
process.env.ADMIN_BOOTSTRAP_PASSWORD = "SuperStrongAdminPassword!2026";
process.env.AUTH_RATE_LIMIT_PER_MIN = "500";
delete process.env.GEMINI_API_KEY;

let db: typeof import("../server/db").db;
let JsonStore: typeof import("../server/db/persistence").JsonStore;
let PostgresStore: typeof import("../server/db/persistence").PostgresStore;
let setActiveStore: typeof import("../server/db/persistence").setActiveStore;
let resetActiveStore: typeof import("../server/db/persistence").resetActiveStore;
let resetRateLimitBuckets: typeof import("../server/security/guards").resetRateLimitBuckets;
let lifecycleMod: typeof import("../server/domain/productionLifecycle");
let brainMod: typeof import("../server/ai/creativeBrainService");
let prodConfigMod: typeof import("../server/config/productionConfig");
let WorkflowEngine: typeof import("../server/workflow/workflowEngine").WorkflowEngine;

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

async function signup(email: string, identityType: "artist" | "brand", fullName: string) {
  const res = await apiFetch("/api/auth/signup", {
    method: "POST",
    body: {
      email,
      password: "ValidPassword!2026",
      fullName,
      identityType,
    },
  });
  assert.equal(res.status, 201, `Expected signup to succeed for ${email}`);
  return {
    token: res.json.token as string,
    user: res.json.user,
    workspace: res.json.activeWorkspace,
  };
}

async function loginAdmin(): Promise<string> {
  const res = await apiFetch("/api/auth/login", {
    method: "POST",
    body: {
      email: "integrity-admin@keedohub.test",
      password: "SuperStrongAdminPassword!2026",
    },
  });
  assert.equal(res.status, 200);
  return res.json.token as string;
}

describe("KeedoHub Production Integrity, Security & Tenant Isolation", () => {
  before(async () => {
    const persistenceMod = await import("../server/db/persistence");
    JsonStore = persistenceMod.JsonStore;
    PostgresStore = persistenceMod.PostgresStore;
    setActiveStore = persistenceMod.setActiveStore;
    resetActiveStore = persistenceMod.resetActiveStore;

    const dbMod = await import("../server/db");
    db = dbMod.db;

    const guardsMod = await import("../server/security/guards");
    resetRateLimitBuckets = guardsMod.resetRateLimitBuckets;

    lifecycleMod = await import("../server/domain/productionLifecycle");
    brainMod = await import("../server/ai/creativeBrainService");
    prodConfigMod = await import("../server/config/productionConfig");
    WorkflowEngine = (await import("../server/workflow/workflowEngine")).WorkflowEngine;

    const { createApiApp } = await import("../server/app");

    await db.initialize();
    const app = createApiApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, "127.0.0.1", () => resolve());
    });
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    const { notificationService } = await import("../server/notifications/notificationService");
    await notificationService.stopOutboxWorker();
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
    await db.shutdown().catch(() => undefined);
    resetActiveStore();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  beforeEach(async () => {
    await resetTestDatabase();
  });

  describe("Phase B: Production Lifecycle, Approval & Delivery Integrity", () => {
    it("fails closed on unknown stages and blocks internal-review client approvals and unapproved deliveries", async () => {
      assert.equal(lifecycleMod.tryNormalizeRequestStageToJobStatus("BOGUS_STAGE"), null);
      assert.equal(lifecycleMod.canTransitionJob("IN_PRODUCTION", "BOGUS_STAGE"), false);
      assert.equal(lifecycleMod.canTransitionRequest("IN_PRODUCTION", "BOGUS_STAGE"), false);
      assert.equal(lifecycleMod.canAcceptClientApproval("INTERNAL_REVIEW"), false);
      assert.equal(lifecycleMod.canAcceptRevision("INTERNAL_REVIEW"), false);

      const artist = await signup("phaseb-artist@keedohub.test", "artist", "Kairo");
      const adminToken = await loginAdmin();

      const createRes = await apiFetch(`/api/workspaces/${artist.workspace.id}/creative-requests`, {
        method: "POST",
        token: artist.token,
        body: {
          title: "Kairo Cover Artwork",
          requestType: "single_artwork",
          description: "3000x3000 master cover artwork.",
        },
      });
      assert.equal(createRes.status, 201);
      const jobId = createRes.json.job.id;
      const reqId = createRes.json.request.id;

      // Unknown target stage rejected with 400 on transition + PUT
      const badTransition = await apiFetch(`/api/admin/production/jobs/${jobId}/transition`, {
        method: "POST",
        token: adminToken,
        body: { status: "TOTALLY_INVALID" },
      });
      assert.equal(badTransition.status, 400);

      const badPut = await apiFetch(`/api/admin/production/jobs/${jobId}`, {
        method: "PUT",
        token: adminToken,
        body: { status: "NOT_A_STAGE" },
      });
      assert.equal(badPut.status, 400);

      // Move to INTERNAL_REVIEW -> client approve MUST fail with 409
      await apiFetch(`/api/admin/production/jobs/${jobId}/transition`, {
        method: "POST",
        token: adminToken,
        body: { status: "IN_PRODUCTION" },
      });
      await apiFetch(`/api/admin/production/jobs/${jobId}/transition`, {
        method: "POST",
        token: adminToken,
        body: { status: "INTERNAL_REVIEW" },
      });

      const approveDuringQc = await apiFetch(
        `/api/workspaces/${artist.workspace.id}/production-jobs/${jobId}/approve`,
        {
          method: "POST",
          token: artist.token,
          body: { note: "Premature approval" },
        }
      );
      assert.equal(approveDuringQc.status, 409);

      // Even in CLIENT_REVIEW, approving an empty shell with 0 client-visible deliverable versions fails (409)
      await apiFetch(`/api/admin/production/jobs/${jobId}/transition`, {
        method: "POST",
        token: adminToken,
        body: { status: "CLIENT_REVIEW" },
      });
      const approveEmptyShell = await apiFetch(
        `/api/workspaces/${artist.workspace.id}/production-jobs/${jobId}/approve`,
        {
          method: "POST",
          token: artist.token,
          body: { note: "Nothing uploaded yet" },
        }
      );
      assert.equal(approveEmptyShell.status, 409);

      // Delivery on legacy /admin/production/requests/:requestId/deliver is also blocked before approval
      const prematureReqDeliver = await apiFetch(`/api/admin/production/requests/${reqId}/deliver`, {
        method: "POST",
        token: adminToken,
        body: {
          assets: [{ name: "Premature Cover", url: "https://cdn.example.com/premature.png" }],
        },
      });
      assert.equal(prematureReqDeliver.status, 409);

      // Transitioning legacy request directly to DELIVERED without /deliver is blocked (409)
      const directReqTransition = await apiFetch(`/api/admin/production/requests/${reqId}/transition`, {
        method: "POST",
        token: adminToken,
        body: { to: "DELIVERED" },
      });
      assert.equal(directReqTransition.status, 409);

      // Sync-to-vault blocks unapproved deliverables and deliverables missing URLs
      const studioProj = db.createStudioProject(artist.workspace.id, {
        title: "Vault Test Studio Project",
        serviceType: "Cover Art",
        status: "in_production",
      } as any);
      const unapprovedDelRes = await apiFetch(
        `/api/workspaces/${artist.workspace.id}/studio/deliverables`,
        {
          method: "POST",
          token: artist.token,
          body: { projectId: studioProj.id, name: "Draft Proof" },
        }
      );
      assert.equal(unapprovedDelRes.status, 201);
      const delId = unapprovedDelRes.json.deliverable.id;

      const syncUnapproved = await apiFetch(
        `/api/workspaces/${artist.workspace.id}/studio/deliverables/${delId}/sync-to-vault`,
        { method: "POST", token: artist.token }
      );
      assert.equal(syncUnapproved.status, 409);

      db.updateStudioDeliverable(artist.workspace.id, delId, { status: "approved", approvalStatus: "approved" });
      const syncNoUrl = await apiFetch(
        `/api/workspaces/${artist.workspace.id}/studio/deliverables/${delId}/sync-to-vault`,
        { method: "POST", token: artist.token }
      );
      assert.equal(syncNoUrl.status, 400);
    });
  });

  describe("Phase C: Tenant Isolation, RBAC & Redaction", () => {
    it("blocks cross-workspace entity lookups/mutations and strips internal notes/drafts for support", async () => {
      const wsA = await signup("tenant-a@keedohub.test", "artist", "Tenant A");
      const wsB = await signup("tenant-b@keedohub.test", "artist", "Tenant B");
      const legacyWsB = db.createWorkspace(wsB.user.id, "Historical Tenant B Workspace", "brand");

      // Create entities in Workspace A
      const projA = db.createProject(wsA.workspace.id, {
        title: "Workspace A Project",
        description: "Private",
        category: "Music",
        status: "in-progress",
        priority: "high",
        budget: 500,
        currency: "USD",
        deadline: "2027-06-01",
        tags: [],
        tasks: [],
      });
      const relA = db.createRelease(wsA.workspace.id, {
        title: "A Single",
        artistName: "Tenant A",
        releaseType: "Single",
        releaseDate: "2027-07-01",
        genre: "Afrobeats",
        status: "planning",
      });
      const studioProjA = db.createStudioProject(wsA.workspace.id, {
        title: "Studio A",
        serviceType: "Cover",
        status: "client_review",
      } as any);
      const studioDelA = db.createStudioDeliverable(wsA.workspace.id, studioProjA.id, {
        name: "Deliverable A",
        description: "Proof",
        format: "PNG",
        version: "V1",
        status: "ready_for_review",
        approvalStatus: "pending",
      } as any);

      // Fixed cross-tenant DB helper
      assert.equal(db.getStudioDeliverableById(wsB.workspace.id, studioDelA.id), undefined);
      assert.ok(db.getStudioDeliverableById(wsA.workspace.id, studioDelA.id));

      // Cross-tenant WorkflowEngine approval rejection
      assert.throws(() => {
        WorkflowEngine.handleApprovalAction({
          workspaceId: wsB.workspace.id,
          userId: wsB.user.id,
          userName: "Tenant B",
          entityType: "studio_deliverable",
          entityId: studioDelA.id,
          action: "approved",
        });
      });

      // Cross-tenant POST /approvals rejected
      const crossApproval = await apiFetch(`/api/workspaces/${wsB.workspace.id}/approvals`, {
        method: "POST",
        token: wsB.token,
        body: {
          title: "Cross Tenant Hijack",
          entityType: "studio_deliverable",
          entityId: studioDelA.id,
        },
      });
      assert.equal(crossApproval.status, 404);

      // Retired customer routes remain inaccessible even for a retained workspace owner.
      const retiredMoment = await apiFetch(`/api/workspaces/${legacyWsB.id}/brand-os/moments`, {
        method: "POST",
        token: wsB.token,
        body: {
          title: "Moment Linked to Foreign Project",
          targetDate: "2027-08-01",
          projectId: projA.id,
        },
      });
      assert.equal(retiredMoment.status, 410);

      // Brand workspace cannot reference releaseId in content-items
      const crossReleaseContent = await apiFetch(`/api/workspaces/${wsB.workspace.id}/content-items`, {
        method: "POST",
        token: wsB.token,
        body: {
          title: "Brand Post Linked To Artist Release",
          platform: "instagram",
          contentType: "Reel",
          scheduledDate: "2027-08-01",
          releaseId: relA.id,
        },
      });
      assert.equal(crossReleaseContent.status, 404);

      // Non-member support system role MUST NOT bypass workspace membership, and workspace members get redacted jobs
      const adminToken = await loginAdmin();
      const jobRes = await apiFetch(`/api/workspaces/${wsA.workspace.id}/creative-requests`, {
        method: "POST",
        token: wsA.token,
        body: {
          title: "Sensitive Production Brief",
          requestType: "single_artwork",
          description: "Brief",
        },
      });
      const jobId = jobRes.json.job.id;
      const delId = jobRes.json.job.deliverables[0].id;
      await apiFetch(`/api/admin/production/jobs/${jobId}`, {
        method: "PUT",
        token: adminToken,
        body: { internalNotes: "TOP SECRET PRODUCER NOTE" },
      });
      await apiFetch(`/api/admin/production/jobs/${jobId}/deliverables/${delId}/versions`, {
        method: "POST",
        token: adminToken,
        body: {
          title: "Internal Only Draft",
          previewUrl: "https://cdn.example.com/internal-draft.png",
          fileUrl: "https://cdn.example.com/internal-draft-master.png",
          status: "internal_review",
        },
      });

      const supportUser = db.createUser("support-audit@keedohub.test", "SupportPass!2026", "Support Agent");
      db.updateUserSystemRole(supportUser.id, "support");
      const supportSession = db.createSession(supportUser.id);

      const supportJobGet = await apiFetch(
        `/api/workspaces/${wsA.workspace.id}/production-jobs/${jobId}`,
        { token: supportSession.token }
      );
      assert.equal(supportJobGet.status, 403);

      const viewerSignup = await signup("viewer-audit@keedohub.test", "artist", "Audit Viewer");
      db.addWorkspaceMember(wsA.workspace.id, {
        userId: viewerSignup.user.id,
        email: viewerSignup.user.email,
        name: viewerSignup.user.fullName,
        role: "viewer",
        status: "active",
      });
      const viewerJobGet = await apiFetch(
        `/api/workspaces/${wsA.workspace.id}/production-jobs/${jobId}`,
        { token: viewerSignup.token }
      );
      assert.equal(viewerJobGet.status, 200);
      assert.equal(viewerJobGet.json.job.internalNotes, undefined);
      assert.equal(viewerJobGet.json.job.deliverables[0].versions.length, 0);

      const internalVersionAccess = await apiFetch(
        `/api/workspaces/${wsA.workspace.id}/production-jobs/${jobId}/deliverables/${delId}/versions/1/access`,
        { token: wsA.token }
      );
      assert.equal(internalVersionAccess.status, 403);

      await apiFetch(`/api/admin/production/jobs/${jobId}/deliverables/${delId}/versions`, {
        method: "POST",
        token: adminToken,
        body: {
          title: "Client Review Draft",
          previewUrl: "https://cdn.example.com/client-review.png",
          fileUrl: "https://cdn.example.com/client-review-master.png",
          status: "client_review",
        },
      });
      const unapprovedDownload = await apiFetch(
        `/api/workspaces/${wsA.workspace.id}/production-jobs/${jobId}/deliverables/${delId}/versions/2/access?mode=download`,
        { token: wsA.token }
      );
      assert.equal(unapprovedDownload.status, 403);
    });
  });

  describe("Phase D: Creative Brain RBAC & Tool Security", () => {
    it("blocks viewer prefix actions and memory candidate writes, and validates workspace/identity refs", async () => {
      const ownerArtist = await signup("brain-artist@keedohub.test", "artist", "Brain Artist");
      const ownerBrand = {
        ...ownerArtist,
        workspace: db.createWorkspace(
          ownerArtist.user.id,
          "Historical Brain Workspace",
          "brand"
        ),
      };

      const viewerSignup = await signup("brain-viewer@keedohub.test", "artist", "Viewer");
      db.addWorkspaceMember(ownerArtist.workspace.id, {
        userId: viewerSignup.user.id,
        email: viewerSignup.user.email,
        name: viewerSignup.user.fullName,
        role: "viewer",
        status: "active",
      });

      // Viewer text-prefix mutation MUST return 403 and create 0 tasks/projects/memories
      const viewerPrefixTask = await apiFetch("/api/ai/creative-brain", {
        method: "POST",
        token: viewerSignup.token,
        body: {
          workspaceId: ownerArtist.workspace.id,
          message: "create task: Unauthorized viewer mutation",
        },
      });
      assert.equal(viewerPrefixTask.status, 403);
      assert.equal(db.getTasks(ownerArtist.workspace.id).length, 0);

      // Viewer read-only prompt containing memory heuristic phrasing must NOT persist memory candidates
      const viewerRead = await apiFetch("/api/ai/creative-brain", {
        method: "POST",
        token: viewerSignup.token,
        body: {
          workspaceId: ownerArtist.workspace.id,
          message: "Always remember our tone should be aggressive luxury",
        },
      });
      assert.equal(viewerRead.status, 200);
      assert.equal(viewerRead.json.potentialMemoryCandidate, undefined);
      assert.equal(db.getMemoryCandidates(ownerArtist.workspace.id).length, 0);

      // Foreign entity ID checks in executeBrainTool
      const foreignProject = db.createProject(ownerBrand.workspace.id, {
        title: "Foreign Brand Proj",
        description: "Foreign",
        category: "Brand",
        status: "planning",
        priority: "medium",
        budget: 100,
        currency: "USD",
        deadline: "2027-05-01",
        tags: [],
        tasks: [],
      });
      const crossProjTaskReceipt = brainMod.executeBrainTool({
        workspaceId: ownerArtist.workspace.id,
        userId: ownerArtist.user.id,
        userEmail: ownerArtist.user.email,
        canEdit: true,
        toolName: "create_task",
        args: { text: "Sneak into Brand project", projectId: foreignProject.id },
      });
      assert.equal(crossProjTaskReceipt.status, "failed");
      assert.equal(crossProjTaskReceipt.statusCode, 404);

      const foreignRelease = db.createRelease(ownerArtist.workspace.id, {
        title: "Artist Release",
        artistName: "Brain Artist",
        releaseType: "Single",
        releaseDate: "2027-08-01",
        genre: "Afrobeats",
        status: "planning",
      });
      const brandCreateReleaseReceipt = brainMod.executeBrainTool({
        workspaceId: ownerBrand.workspace.id,
        userId: ownerBrand.user.id,
        userEmail: ownerBrand.user.email,
        canEdit: true,
        toolName: "create_release",
        args: { title: "Illegal Brand Release", artistName: "Brand" },
      });
      assert.equal(brandCreateReleaseReceipt.status, "failed");
      assert.equal(brandCreateReleaseReceipt.statusCode, 403);

      const brandLinkReleaseContent = brainMod.executeBrainTool({
        workspaceId: ownerBrand.workspace.id,
        userId: ownerBrand.user.id,
        userEmail: ownerBrand.user.email,
        canEdit: true,
        toolName: "create_content_item",
        args: { title: "Reel", platform: "instagram", releaseId: foreignRelease.id },
      });
      assert.equal(brandLinkReleaseContent.status, "failed");
      assert.equal(brandLinkReleaseContent.statusCode, 403);
    });
  });

  describe("Phase E & F: PostgresStore Durability, Flush Error Propagation & Startup Validation", () => {
    it("commits transactional snapshots via mock Pool, surfaces flush() failure as HTTP 503, and drains before shutdown", async () => {
      let failCommit = false;
      let poolEnded = false;
      const executedSql: string[] = [];

      const mockPool: any = {
        connect: async () => ({
          query: async (sql: string) => {
            executedSql.push(sql.trim().split("\n")[0]);
            if (failCommit && sql.trim() === "COMMIT") {
              throw new Error("Simulated PG disk full on COMMIT");
            }
            if (sql.trim().startsWith("SELECT")) {
              return { rows: [] };
            }
            return { rows: [] };
          },
          release: () => undefined,
        }),
        query: async (sql: string) => {
          if (
            sql.includes("SELECT id, workspace_id, payload FROM") ||
            sql.includes('SELECT collection, version FROM "kh_sync_state"')
          ) {
            return { rows: [] };
          }
          return { rows: [{ ok: 1 }] };
        },
        end: async () => {
          poolEnded = true;
        },
      };

      const pgStore = new PostgresStore("postgres://mock:mock@127.0.0.1:5432/keedohub", mockPool);
      await pgStore.initialize();
      assert.ok(executedSql.some((q) => q.includes("CREATE TABLE IF NOT EXISTS")));

      setActiveStore(pgStore);
      await db.reloadFromActiveStore();

      // Failing PostgreSQL COMMIT must propagate as 503 on durable signup route
      failCommit = true;
      const failedSignup = await apiFetch("/api/auth/signup", {
        method: "POST",
        body: {
          email: "pg-fail@keedohub.test",
          password: "ValidPassword!2026",
          fullName: "PG Fail",
          identityType: "artist",
        },
      });
      assert.equal(failedSignup.status, 503);
      assert.equal(failedSignup.json.code, "PERSISTENCE_WRITE_FAILED");
      assert.ok(executedSql.includes("ROLLBACK"));

      // Recover COMMIT and confirm subsequent durable signup succeeds & drains cleanly on shutdown
      failCommit = false;
      const recoveredSignup = await apiFetch("/api/auth/signup", {
        method: "POST",
        body: {
          email: "pg-ok@keedohub.test",
          password: "ValidPassword!2026",
          fullName: "PG OK",
          identityType: "artist",
        },
      });
      assert.equal(recoveredSignup.status, 201);

      await pgStore.shutdown();
      assert.equal(poolEnded, true);
    });

    it("rejects weak SESSION_SECRET and dev auth bypass flags in production config validation", () => {
      const badReport = prodConfigMod.validateProductionConfig({
        NODE_ENV: "production",
        DB_ENGINE: "postgres",
        DATABASE_URL: "postgres://user:pass@db.internal:5432/keedohub",
        APP_BASE_URL: "https://app.keedohub.com",
        KEEDOHUB_AUDIO_SIGNING_SECRET: "strong_audio_secret_0123456789abcdef_extra",
        SESSION_SECRET: "weak",
        ALLOW_DEV_LOGIN: "true",
      } as NodeJS.ProcessEnv);

      assert.equal(badReport.strictProductionReady, false);
      assert.ok(badReport.errors.some((e) => e.includes("SESSION_SECRET")));
      assert.ok(badReport.errors.some((e) => e.includes("ALLOW_DEV_LOGIN")));
    });
  });
});
