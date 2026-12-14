import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import type { AddressInfo } from "node:net";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-sec-test-"));
const tempDbPath = path.join(tempDir, "test_db.json");
process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;
process.env.KEEDOHUB_PRIVATE_AUDIO_DIR = path.join(tempDir, "private_audio");
process.env.NODE_ENV = "test";
process.env.ALLOW_DEMO_MODE = "true";
process.env.ADMIN_BOOTSTRAP_EMAIL = "ops-admin@keedohub.test";
process.env.ADMIN_BOOTSTRAP_PASSWORD = "SuperStrongAdminPassword!123";
process.env.AUTH_RATE_LIMIT_PER_MIN = "500";

let db: typeof import("../server/db").db;
let Database: typeof import("../server/db").Database;
let JsonStore: typeof import("../server/db/persistence").JsonStore;
let resetActiveStore: typeof import("../server/db/persistence").resetActiveStore;
let resolvePersistenceConfig: typeof import("../server/db/persistence").resolvePersistenceConfig;
let setActiveStore: typeof import("../server/db/persistence").setActiveStore;
let resetRateLimitBuckets: typeof import("../server/security/guards").resetRateLimitBuckets;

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

describe("KeedoHub Phase 1 Security & Production Foundations", () => {
  before(async () => {
    const persistenceMod = await import("../server/db/persistence");
    JsonStore = persistenceMod.JsonStore;
    resetActiveStore = persistenceMod.resetActiveStore;
    resolvePersistenceConfig = persistenceMod.resolvePersistenceConfig;
    setActiveStore = persistenceMod.setActiveStore;

    const dbMod = await import("../server/db");
    db = dbMod.db;
    Database = dbMod.Database;

    const guardsMod = await import("../server/security/guards");
    resetRateLimitBuckets = guardsMod.resetRateLimitBuckets;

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
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
    await db.shutdown();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  beforeEach(async () => {
    await resetTestDatabase();
  });

  describe("Priority A — Demo Auth & Privilege Escalation Prevention", () => {
    it("rejects admin, super_admin, and support demo requests with 403", async () => {
      for (const role of ["admin", "super_admin", "support"]) {
        const res = await apiFetch("/api/auth/demo", {
          method: "POST",
          body: { demoType: role },
        });
        assert.equal(res.status, 403, `Expected 403 for demoType=${role}`);
        assert.equal(res.json?.token, undefined);

        const adminCheck = await apiFetch("/api/admin/overview");
        assert.equal(adminCheck.status, 401);
      }
    });

    it("rejects unrecognized demo types with 400", async () => {
      const res = await apiFetch("/api/auth/demo", {
        method: "POST",
        body: { demoType: "enterprise_owner" },
      });
      assert.equal(res.status, 400);
    });

    it("disables demo authentication in production unless explicitly opted in", async () => {
      const prevNodeEnv = process.env.NODE_ENV;
      const prevDemoFlag = process.env.ALLOW_DEMO_MODE;
      try {
        process.env.NODE_ENV = "production";
        delete process.env.ALLOW_DEMO_MODE;

        const blockedArtist = await apiFetch("/api/auth/demo", {
          method: "POST",
          body: { demoType: "artist" },
        });
        assert.equal(blockedArtist.status, 403);

        const blockedAdmin = await apiFetch("/api/auth/demo", {
          method: "POST",
          body: { demoType: "admin" },
        });
        assert.equal(blockedAdmin.status, 403);
      } finally {
        process.env.NODE_ENV = prevNodeEnv;
        process.env.ALLOW_DEMO_MODE = prevDemoFlag;
      }
    });

    it("permits customer artist/brand demo strictly with systemRole='user' and blocks admin API", async () => {
      const artistDemo = await apiFetch("/api/auth/demo", {
        method: "POST",
        body: { demoType: "artist" },
      });
      assert.equal(artistDemo.status, 201);
      assert.equal(artistDemo.json.user.systemRole, "user");
      assert.ok(artistDemo.json.token);

      const adminProbe = await apiFetch("/api/admin/overview", {
        token: artistDemo.json.token,
      });
      assert.equal(adminProbe.status, 403);
    });

    it("prevents role injection during signup and honors allowNewSignups platform flag", async () => {
      const signup = await apiFetch("/api/auth/signup", {
        method: "POST",
        body: {
          email: "creator@example.com",
          password: "ValidPassword!2026",
          fullName: "Ada Creator",
          identityType: "artist",
          systemRole: "super_admin",
          role: "super_admin",
        },
      });
      assert.equal(signup.status, 201);
      assert.equal(signup.json.user.systemRole, "user");

      const me = await apiFetch("/api/auth/me", { token: signup.json.token });
      assert.equal(me.status, 200);
      assert.equal(me.json.user.systemRole, "user");

      // Admin disables new signups
      const adminLogin = await apiFetch("/api/auth/login", {
        method: "POST",
        body: {
          email: process.env.ADMIN_BOOTSTRAP_EMAIL,
          password: process.env.ADMIN_BOOTSTRAP_PASSWORD,
        },
      });
      assert.equal(adminLogin.status, 200);

      await apiFetch("/api/admin/settings", {
        method: "POST",
        token: adminLogin.json.token,
        body: { allowNewSignups: false },
      });

      const blockedSignup = await apiFetch("/api/auth/signup", {
        method: "POST",
        body: {
          email: "second@example.com",
          password: "ValidPassword!2026",
          fullName: "Blocked User",
        },
      });
      assert.equal(blockedSignup.status, 403);
    });
  });

  describe("Priority C — Membership & Server-Authoritative Entitlements", () => {
    it("blocks client self-upgrade of membershipTier via PUT /api/workspaces/:id", async () => {
      const signup = await apiFetch("/api/auth/signup", {
        method: "POST",
        body: {
          email: "artist1@example.com",
          password: "ValidPassword!2026",
          fullName: "Artist One",
          identityType: "artist",
        },
      });
      const token = signup.json.token;
      const wsId = signup.json.activeWorkspace.id;

      const settingsAttempt = await apiFetch(`/api/workspaces/${wsId}`, {
        method: "PUT",
        token,
        body: { settings: { membershipTier: "pro" } },
      });
      assert.equal(settingsAttempt.status, 403);

      const topLevelAttempt = await apiFetch(`/api/workspaces/${wsId}`, {
        method: "PUT",
        token,
        body: { membershipTier: "pro", ownerId: "usr_fake" },
      });
      assert.equal(topLevelAttempt.status, 403);

      // Legitimate settings update succeeds and preserves free tier
      const legitUpdate = await apiFetch(`/api/workspaces/${wsId}`, {
        method: "PUT",
        token,
        body: { name: "Updated Studio", settings: { defaultCurrency: "GBP" } },
      });
      assert.equal(legitUpdate.status, 200);
      assert.equal(legitUpdate.json.workspace.name, "Updated Studio");
      assert.notEqual(legitUpdate.json.workspace.settings?.membershipTier, "pro");
    });

    it("computes membershipEntitlement server-side on creative requests and supports audited admin membership updates", async () => {
      const signup = await apiFetch("/api/auth/signup", {
        method: "POST",
        body: {
          email: "artist2@example.com",
          password: "ValidPassword!2026",
          fullName: "Artist Two",
          identityType: "artist",
        },
      });
      const token = signup.json.token;
      const wsId = signup.json.activeWorkspace.id;

      // Spoofed entitlement in request payload must be ignored
      const reqRes = await apiFetch(`/api/workspaces/${wsId}/creative-requests`, {
        method: "POST",
        token,
        body: {
          serviceId: "cover-art",
          serviceName: "Cover Art",
          briefDetails: "Minimalist monochrome sleeve",
          membershipEntitlement: "artist_pro",
          lifecycleStatus: "COMPLETED",
        },
      });
      assert.equal(reqRes.status, 201);
      assert.equal(reqRes.json.request.membershipEntitlement, "artist_free");
      assert.equal(reqRes.json.request.lifecycleStatus, "SUBMITTED");

      // Regular customer cannot use admin membership endpoint
      const deniedUpgrade = await apiFetch(`/api/admin/workspaces/${wsId}/membership`, {
        method: "POST",
        token,
        body: { tier: "pro" },
      });
      assert.equal(deniedUpgrade.status, 403);

      // Admin can upgrade workspace membership with audit record
      const adminLogin = await apiFetch("/api/auth/login", {
        method: "POST",
        body: {
          email: process.env.ADMIN_BOOTSTRAP_EMAIL,
          password: process.env.ADMIN_BOOTSTRAP_PASSWORD,
        },
      });
      const upgradeRes = await apiFetch(`/api/admin/workspaces/${wsId}/membership`, {
        method: "POST",
        token: adminLogin.json.token,
        body: { tier: "pro" },
      });
      assert.equal(upgradeRes.status, 200);
      assert.equal(upgradeRes.json.workspace.settings.membershipTier, "pro");

      const secondReq = await apiFetch(`/api/workspaces/${wsId}/creative-requests`, {
        method: "POST",
        token,
        body: {
          serviceId: "cover-art",
          serviceName: "Deluxe Sleeve",
          briefDetails: "Full album packaging",
        },
      });
      assert.equal(secondReq.status, 201);
      assert.equal(secondReq.json.request.membershipEntitlement, "artist_pro");
    });
  });

  describe("Priority D — Production Persistence Safety & Standalone Fallback", () => {
    it("forbids explicit DB_ENGINE=json in production, fails fast when DB_ENGINE=postgres lacks DATABASE_URL, and falls back to json when unconfigured", async () => {
      assert.deepEqual(resolvePersistenceConfig({ NODE_ENV: "production" } as NodeJS.ProcessEnv), {
        engine: "json",
      });
      assert.throws(
        () =>
          resolvePersistenceConfig({
            NODE_ENV: "production",
            DB_ENGINE: "postgres",
          } as NodeJS.ProcessEnv),
        /DATABASE_URL/
      );
      assert.throws(
        () =>
          resolvePersistenceConfig({
            NODE_ENV: "production",
            DB_ENGINE: "json",
            DATABASE_URL: "postgres://user:pass@localhost:5432/db",
          } as NodeJS.ProcessEnv),
        /DB_ENGINE=json/
      );
      assert.throws(
        () => resolvePersistenceConfig({ NODE_ENV: "development", DB_ENGINE: "postgres" } as NodeJS.ProcessEnv),
        /DATABASE_URL/
      );

      // Explicitly verify Database.initialize() throws when DB_ENGINE=postgres lacks DATABASE_URL without silently creating JsonStore
      const isolatedDb = new Database();
      const prevEnv = process.env.NODE_ENV;
      const prevEngine = process.env.DB_ENGINE;
      const prevDbUrl = process.env.DATABASE_URL;
      try {
        resetActiveStore();
        process.env.NODE_ENV = "production";
        process.env.DB_ENGINE = "postgres";
        delete process.env.DATABASE_URL;
        await assert.rejects(() => isolatedDb.initialize(), /DATABASE_URL/);

        resetActiveStore();
        process.env.NODE_ENV = "development";
        process.env.DB_ENGINE = "postgres";
        delete process.env.DATABASE_URL;
        await assert.rejects(() => isolatedDb.initialize(), /DATABASE_URL/);
      } finally {
        process.env.NODE_ENV = prevEnv;
        if (prevEngine !== undefined) process.env.DB_ENGINE = prevEngine;
        else delete process.env.DB_ENGINE;
        if (prevDbUrl !== undefined) process.env.DATABASE_URL = prevDbUrl;
        else delete process.env.DATABASE_URL;
        setActiveStore(new JsonStore(tempDbPath));
      }
    });
  });

  describe("Priority E — AI Route Authentication, Bounds & Rate Limits", () => {
    it("blocks all unauthenticated AI endpoints with 401", async () => {
      const aiPaths = [
        ["/api/ai/epk-bio", { artistName: "Test" }],
        ["/api/ai/audio-critique", { trackName: "Track", lufs: -14 }],
        ["/api/ai/artist-rollout", { trackTitle: "Track", artistName: "Artist" }],
        ["/api/ai/lyrics-assistant", { title: "Song" }],
        ["/api/ai/dsp-pitch", { trackTitle: "Track", artistName: "Artist" }],
        ["/api/ai/brand-strategy", { brandName: "Acme" }],
        ["/api/ai/creative-brain", { workspaceId: "ws_any", message: "hello" }],
      ] as const;

      for (const [route, payload] of aiPaths) {
        const res = await apiFetch(route, { method: "POST", body: payload });
        assert.equal(res.status, 401, `Expected 401 for unauthenticated POST ${route}`);
      }
    });

    it("enforces workspace access, input bounds, and rate limits on AI routes", async () => {
      const userA = await apiFetch("/api/auth/signup", {
        method: "POST",
        body: { email: "aia@example.com", password: "ValidPassword!2026", fullName: "AI User A", identityType: "artist" },
      });
      const userB = await apiFetch("/api/auth/signup", {
        method: "POST",
        body: { email: "aib@example.com", password: "ValidPassword!2026", fullName: "AI User B", identityType: "artist" },
      });

      const wsA = userA.json.activeWorkspace.id;
      const wsB = userB.json.activeWorkspace.id;

      // Cross-workspace AI calls denied with 403
      const crossBrain = await apiFetch("/api/ai/creative-brain", {
        method: "POST",
        token: userA.json.token,
        body: { workspaceId: wsB, message: "Read another artist's data" },
      });
      assert.equal(crossBrain.status, 403);

      const crossBrainAgain = await apiFetch("/api/ai/creative-brain", {
        method: "POST",
        token: userA.json.token,
        body: { workspaceId: wsB, message: "Read another artist's private workspace" },
      });
      assert.equal(crossBrainAgain.status, 403);

      // Oversized input rejected with 400
      const oversizedTitle = "X".repeat(250);
      const badRollout = await apiFetch("/api/ai/artist-rollout", {
        method: "POST",
        token: userA.json.token,
        body: { workspaceId: wsA, trackTitle: oversizedTitle, artistName: "AI User A" },
      });
      assert.equal(badRollout.status, 400);

      // Authenticated valid calls succeed
      const epkOk = await apiFetch("/api/ai/epk-bio", {
        method: "POST",
        token: userA.json.token,
        body: { workspaceId: wsA, artistName: "AI User A", genre: "Afro-Fusion" },
      });
      assert.equal(epkOk.status, 200);
      assert.ok(epkOk.json.data?.bioShort);

      // Rate limiting triggers 429 when exceeded
      const adminLogin = await apiFetch("/api/auth/login", {
        method: "POST",
        body: {
          email: process.env.ADMIN_BOOTSTRAP_EMAIL,
          password: process.env.ADMIN_BOOTSTRAP_PASSWORD,
        },
      });
      await apiFetch("/api/admin/settings", {
        method: "POST",
        token: adminLogin.json.token,
        body: { aiRateLimitPerMin: 2 },
      });
      resetRateLimitBuckets();

      const r1 = await apiFetch("/api/ai/audio-critique", {
        method: "POST",
        token: userA.json.token,
        body: { workspaceId: wsA, trackName: "Track 1", lufs: -14, truePeak: -1 },
      });
      const r2 = await apiFetch("/api/ai/audio-critique", {
        method: "POST",
        token: userA.json.token,
        body: { workspaceId: wsA, trackName: "Track 2", lufs: -14, truePeak: -1 },
      });
      const r3 = await apiFetch("/api/ai/audio-critique", {
        method: "POST",
        token: userA.json.token,
        body: { workspaceId: wsA, trackName: "Track 3", lufs: -14, truePeak: -1 },
      });
      assert.equal(r1.status, 200);
      assert.equal(r2.status, 200);
      assert.equal(r3.status, 429);
      assert.ok(r3.headers.get("retry-after"));
    });
  });

  describe("Priority F — Session Revocation, Workspace Isolation & RBAC Integrity", () => {
    it("blocks suspended accounts at login and revokes active tokens upon suspension or role change", async () => {
      const signup = await apiFetch("/api/auth/signup", {
        method: "POST",
        body: { email: "member@example.com", password: "ValidPassword!2026", fullName: "Member One" },
      });
      const userId = signup.json.user.id;
      const oldToken = signup.json.token;

      const adminLogin = await apiFetch("/api/auth/login", {
        method: "POST",
        body: {
          email: process.env.ADMIN_BOOTSTRAP_EMAIL,
          password: process.env.ADMIN_BOOTSTRAP_PASSWORD,
        },
      });
      const adminToken = adminLogin.json.token;

      // Suspend user -> old token immediately rejected + login blocked
      const suspendRes = await apiFetch(`/api/admin/users/${userId}/status`, {
        method: "POST",
        token: adminToken,
        body: { status: "suspended", reason: "Security test" },
      });
      assert.equal(suspendRes.status, 200);

      const afterSuspendMe = await apiFetch("/api/auth/me", { token: oldToken });
      assert.equal(afterSuspendMe.status, 401);

      const suspendedLogin = await apiFetch("/api/auth/login", {
        method: "POST",
        body: { email: "member@example.com", password: "ValidPassword!2026" },
      });
      assert.equal(suspendedLogin.status, 403);
      assert.equal(suspendedLogin.json.token, undefined);

      // Reactivate, obtain new token, then change role -> prior token revoked
      await apiFetch(`/api/admin/users/${userId}/status`, {
        method: "POST",
        token: adminToken,
        body: { status: "active" },
      });
      const activeLogin = await apiFetch("/api/auth/login", {
        method: "POST",
        body: { email: "member@example.com", password: "ValidPassword!2026" },
      });
      assert.equal(activeLogin.status, 200);
      const tokenBeforeRoleChange = activeLogin.json.token;

      const roleChange = await apiFetch(`/api/admin/users/${userId}/role`, {
        method: "POST",
        token: adminToken,
        body: { systemRole: "support" },
      });
      assert.equal(roleChange.status, 200);

      const staleSessionRes = await apiFetch("/api/auth/me", { token: tokenBeforeRoleChange });
      assert.equal(staleSessionRes.status, 401);
    });

    it("enforces tenant isolation, workspaceId consistency, asset URL validation, member/approval/delivery RBAC, and iframe-safe headers", async () => {
      const ownerSignup = await apiFetch("/api/auth/signup", {
        method: "POST",
        body: { email: "owner@example.com", password: "ValidPassword!2026", fullName: "Owner User" },
      });
      const otherSignup = await apiFetch("/api/auth/signup", {
        method: "POST",
        body: { email: "other@example.com", password: "ValidPassword!2026", fullName: "Other User" },
      });
      const clientSignup = await apiFetch("/api/auth/signup", {
        method: "POST",
        body: { email: "client@example.com", password: "ValidPassword!2026", fullName: "Client User" },
      });

      const ownerWsId = ownerSignup.json.activeWorkspace.id;
      const otherWsId = otherSignup.json.activeWorkspace.id;

      // Cross-workspace GET denied
      const crossWs = await apiFetch(`/api/workspaces/${ownerWsId}`, {
        token: otherSignup.json.token,
      });
      assert.equal(crossWs.status, 403);

      // Param vs body workspaceId mismatch rejected with 400
      const mismatchRes = await apiFetch(`/api/workspaces/${ownerWsId}/projects`, {
        method: "POST",
        token: ownerSignup.json.token,
        body: { workspaceId: otherWsId, title: "Mismatch Test" },
      });
      assert.equal(mismatchRes.status, 400);

      // Unsafe asset URI rejected
      const badAsset = await apiFetch(`/api/workspaces/${ownerWsId}/assets`, {
        method: "POST",
        token: ownerSignup.json.token,
        body: { name: "XSS Payload", url: "javascript:alert(1)" },
      });
      assert.equal(badAsset.status, 400);

      // Add client user explicitly as a 'client' member in ownerWsId
      const clientMember = db.addWorkspaceMember(ownerWsId, {
        userId: clientSignup.json.user.id,
        name: "Client User",
        email: "client@example.com",
        role: "client",
        status: "active",
      });

      // Client member cannot promote themselves to owner via PATCH /members
      const elevateMember = await apiFetch(`/api/workspaces/${ownerWsId}/members/${clientMember.id}`, {
        method: "PATCH",
        token: clientSignup.json.token,
        body: { role: "owner" },
      });
      assert.equal(elevateMember.status, 403);

      // Create approval & check client cannot PATCH status or metadata
      const approval = db.createApprovalRequest(ownerWsId, {
        entityType: "release",
        entityId: "rel_1",
        title: "Cover Signoff",
        requestedBy: { id: ownerSignup.json.user.id, name: "Owner User", email: "owner@example.com" },
        assignedReviewers: [],
      });
      const clientPatchApproval = await apiFetch(`/api/workspaces/${ownerWsId}/approvals/${approval.id}`, {
        method: "PATCH",
        token: clientSignup.json.token,
        body: { status: "approved" },
      });
      assert.equal(clientPatchApproval.status, 403);

      // Cross-workspace asset upload rejected with 403
      const crossAsset = await apiFetch(`/api/workspaces/${ownerWsId}/assets`, {
        method: "POST",
        token: otherSignup.json.token,
        body: { name: "Injected Asset", url: "https://example.com/asset.png" },
      });
      assert.equal(crossAsset.status, 403);

      // Client member cannot finalize delivery on owner workspace production job
      const ownerReq = await apiFetch(`/api/workspaces/${ownerWsId}/creative-requests`, {
        method: "POST",
        token: ownerSignup.json.token,
        body: { serviceId: "cover-art", serviceName: "Cover Art", briefDetails: "Minimalist cover" },
      });
      assert.equal(ownerReq.status, 201);
      const jobs = db.getProductionJobs(ownerWsId);
      assert.ok(jobs.length > 0);
      const clientFinalize = await apiFetch(`/api/workspaces/${ownerWsId}/production-jobs/${jobs[0].id}/finalize-delivery`, {
        method: "POST",
        token: clientSignup.json.token,
        body: { deliverToVault: true },
      });
      assert.equal(clientFinalize.status, 403);

      // Security headers check
      const health = await apiFetch("/api/health");
      assert.equal(health.status, 200);
      assert.equal(health.headers.get("x-content-type-options"), "nosniff");
      assert.equal(health.headers.get("x-powered-by"), null);
      assert.notEqual((health.headers.get("x-frame-options") || "").toUpperCase(), "DENY");
      const csp = health.headers.get("content-security-policy") || "";
      assert.match(csp, /object-src 'none'/);
      assert.match(csp, /frame-ancestors 'self' https:/);
    });
  });

  describe("Priority G — Phase 1 Final Remediation Regressions (RBAC, Onboarding, URLs, AI, Headers, Frontend Auth)", () => {
    it("enforces viewer, client, collaborator, and support RBAC boundaries on production, comments, quotes, and creative requests", async () => {
      const owner = await apiFetch("/api/auth/signup", {
        method: "POST",
        body: { email: "rbac-owner@example.com", password: "ValidPassword!2026", fullName: "Owner", identityType: "artist" },
      });
      const viewer = await apiFetch("/api/auth/signup", {
        method: "POST",
        body: { email: "rbac-viewer@example.com", password: "ValidPassword!2026", fullName: "Viewer", identityType: "artist" },
      });
      const client = await apiFetch("/api/auth/signup", {
        method: "POST",
        body: { email: "rbac-client@example.com", password: "ValidPassword!2026", fullName: "Client", identityType: "artist" },
      });
      const supportUser = await apiFetch("/api/auth/signup", {
        method: "POST",
        body: { email: "rbac-support@example.com", password: "ValidPassword!2026", fullName: "Support Ops", identityType: "artist" },
      });

      const wsId = owner.json.activeWorkspace.id;
      db.addWorkspaceMember(wsId, {
        userId: viewer.json.user.id,
        name: "Viewer",
        email: "rbac-viewer@example.com",
        role: "viewer",
        status: "active",
      });
      db.addWorkspaceMember(wsId, {
        userId: client.json.user.id,
        name: "Client",
        email: "rbac-client@example.com",
        role: "client",
        status: "active",
      });

      const adminLogin = await apiFetch("/api/auth/login", {
        method: "POST",
        body: {
          email: process.env.ADMIN_BOOTSTRAP_EMAIL,
          password: process.env.ADMIN_BOOTSTRAP_PASSWORD,
        },
      });
      const adminToken = adminLogin.json.token;

      // Elevate supportUser to systemRole='support' and get fresh token
      await apiFetch(`/api/admin/users/${supportUser.json.user.id}/role`, {
        method: "POST",
        token: adminToken,
        body: { systemRole: "support" },
      });
      const supportLogin = await apiFetch("/api/auth/login", {
        method: "POST",
        body: { email: "rbac-support@example.com", password: "ValidPassword!2026" },
      });
      const supportToken = supportLogin.json.token;

      // Create project, creative request, and production job
      const proj = await apiFetch(`/api/workspaces/${wsId}/projects`, {
        method: "POST",
        token: owner.json.token,
        body: { title: "Protected Release Project" },
      });
      assert.equal(proj.status, 201);
      const projectId = proj.json.project.id;

      const cReq = await apiFetch(`/api/workspaces/${wsId}/creative-requests`, {
        method: "POST",
        token: owner.json.token,
        body: { serviceId: "cover-art", serviceName: "Cover Art", briefDetails: "Bold sleeve" },
      });
      assert.equal(cReq.status, 201);
      const requestId = cReq.json.request.id;
      const job = db.getProductionJobs(wsId)[0];
      assert.ok(job);

      // 1. Viewer cannot approve production jobs (normal or finalizeNow) or delete projects
      const viewerApprove = await apiFetch(`/api/workspaces/${wsId}/production-jobs/${job.id}/approve`, {
        method: "POST",
        token: viewer.json.token,
        body: { notes: "Looks good" },
      });
      assert.equal(viewerApprove.status, 403);

      const viewerAutoDeliver = await apiFetch(`/api/workspaces/${wsId}/production-jobs/${job.id}/approve`, {
        method: "POST",
        token: viewer.json.token,
        body: { finalizeNow: true },
      });
      assert.equal(viewerAutoDeliver.status, 403);

      const viewerDeleteProj = await apiFetch(`/api/workspaces/${wsId}/projects/${projectId}`, {
        method: "DELETE",
        token: viewer.json.token,
      });
      assert.equal(viewerDeleteProj.status, 403);

      // 2. Client cannot finalizeNow even on approve, and cancelled job cannot be approved
      const cancelledJob = db.createProductionJob(wsId, {
        title: "Cancelled Job",
        serviceType: "cover_art",
        status: "CANCELLED" as any,
        clientName: "Owner",
        briefSummary: "Cancelled",
      });
      const approveCancelled = await apiFetch(`/api/workspaces/${wsId}/production-jobs/${cancelledJob.id}/approve`, {
        method: "POST",
        token: owner.json.token,
        body: { notes: "Force approve" },
      });
      assert.equal(approveCancelled.status, 409);

      // 3. Comments RBAC: viewer blocked, client cannot post internal notes or touch others' comments
      const viewerComment = await apiFetch(`/api/workspaces/${wsId}/comments`, {
        method: "POST",
        token: viewer.json.token,
        body: { entityType: "project", entityId: projectId, content: "Viewer note" },
      });
      assert.equal(viewerComment.status, 403);

      const clientInternalComment = await apiFetch(`/api/workspaces/${wsId}/comments`, {
        method: "POST",
        token: client.json.token,
        body: { entityType: "project", entityId: projectId, content: "Internal try", isInternal: true },
      });
      assert.equal(clientInternalComment.status, 403);

      const ownerComment = await apiFetch(`/api/workspaces/${wsId}/comments`, {
        method: "POST",
        token: owner.json.token,
        body: { entityType: "project", entityId: projectId, content: "Owner comment", isInternal: false },
      });
      assert.equal(ownerComment.status, 201);

      const clientEditOwnerComment = await apiFetch(`/api/workspaces/${wsId}/comments/${ownerComment.json.comment.id}`, {
        method: "PATCH",
        token: client.json.token,
        body: { content: "Tampered" },
      });
      assert.equal(clientEditOwnerComment.status, 403);

      const clientDeleteOwnerComment = await apiFetch(`/api/workspaces/${wsId}/comments/${ownerComment.json.comment.id}`, {
        method: "DELETE",
        token: client.json.token,
      });
      assert.equal(clientDeleteOwnerComment.status, 403);

      // Client CAN create and edit/delete their own public comment, but cannot flip it to internal
      const clientOwnComment = await apiFetch(`/api/workspaces/${wsId}/comments`, {
        method: "POST",
        token: client.json.token,
        body: { entityType: "project", entityId: projectId, content: "Client feedback" },
      });
      assert.equal(clientOwnComment.status, 201);

      const clientFlipInternal = await apiFetch(`/api/workspaces/${wsId}/comments/${clientOwnComment.json.comment.id}`, {
        method: "PATCH",
        token: client.json.token,
        body: { isInternal: true },
      });
      assert.equal(clientFlipInternal.status, 403);

      const clientEditOwn = await apiFetch(`/api/workspaces/${wsId}/comments/${clientOwnComment.json.comment.id}`, {
        method: "PATCH",
        token: client.json.token,
        body: { content: "Updated client feedback" },
      });
      assert.equal(clientEditOwn.status, 200);
      assert.equal(clientEditOwn.json.comment.content, "Updated client feedback");

      // 4. Studio quotes: client/customer cannot create quotes; client/viewer cannot approve quotes
      const clientCreateQuote = await apiFetch(`/api/workspaces/${wsId}/studio/quotes`, {
        method: "POST",
        token: client.json.token,
        body: { requestId, amount: 0, deliverables: ["Free Pack"] },
      });
      assert.equal(clientCreateQuote.status, 403);

      const ownerCreateQuote = await apiFetch(`/api/workspaces/${wsId}/studio/quotes`, {
        method: "POST",
        token: owner.json.token,
        body: { requestId, amount: 0, deliverables: ["Free Pack"] },
      });
      assert.equal(ownerCreateQuote.status, 403);

      // Admin issues official studio request + quote; client cannot approve, owner can approve
      const studioReq = await apiFetch(`/api/workspaces/${wsId}/studio/requests`, {
        method: "POST",
        token: owner.json.token,
        body: {
          serviceId: "cover_design",
          serviceName: "Cover Art Design",
          title: "Album Cover",
          brief: { goal: "Iconic vinyl sleeve", targetBudget: 1 },
        },
      });
      assert.equal(studioReq.status, 201);
      // Price must be server-derived catalog price (280), never brief.targetBudget (1)
      assert.equal(studioReq.json.quote.price, 280);
      assert.notEqual(studioReq.json.quote.price, 1);

      const quoteId = studioReq.json.quote.id;
      const clientApproveQuote = await apiFetch(`/api/workspaces/${wsId}/studio/quotes/${quoteId}/status`, {
        method: "POST",
        token: client.json.token,
        body: { status: "APPROVED" },
      });
      assert.equal(clientApproveQuote.status, 403);

      const ownerApproveQuote = await apiFetch(`/api/workspaces/${wsId}/studio/quotes/${quoteId}/status`, {
        method: "POST",
        token: owner.json.token,
        body: { status: "APPROVED" },
      });
      assert.equal(ownerApproveQuote.status, 200);
      assert.equal(ownerApproveQuote.json.quote.status, "APPROVED");

      // Support role cannot escalate into admin branch on creative request PUT
      const supportMutateReq = await apiFetch(`/api/workspaces/${wsId}/creative-requests/${requestId}`, {
        method: "PUT",
        token: supportToken,
        body: { membershipEntitlement: "artist_pro", lifecycleStatus: "COMPLETED" },
      });
      assert.equal(supportMutateReq.status, 403);

      const ownerInjectEntitlement = await apiFetch(`/api/workspaces/${wsId}/creative-requests/${requestId}`, {
        method: "PUT",
        token: owner.json.token,
        body: { membershipEntitlement: "artist_pro" },
      });
      assert.equal(ownerInjectEntitlement.status, 403);
    });

    it("protects onboarding against missing, suspended, unauthorized, or identityType-flipping workspace initialization", async () => {
      const owner = await apiFetch("/api/auth/signup", {
        method: "POST",
        body: { email: "onboard-owner@example.com", password: "ValidPassword!2026", fullName: "Onboard Owner", identityType: "artist" },
      });
      const viewer = await apiFetch("/api/auth/signup", {
        method: "POST",
        body: { email: "onboard-viewer@example.com", password: "ValidPassword!2026", fullName: "Onboard Viewer", identityType: "artist" },
      });
      const wsId = owner.json.activeWorkspace.id;

      db.addWorkspaceMember(wsId, {
        userId: viewer.json.user.id,
        name: "Onboard Viewer",
        email: "onboard-viewer@example.com",
        role: "viewer",
        status: "active",
      });

      // Non-existent workspaceId -> 404 (never silently creates a fresh workspace)
      const missingWs = await apiFetch("/api/onboarding/initialize", {
        method: "POST",
        token: owner.json.token,
        body: { workspaceId: "ws_does_not_exist", identityType: "artist", name: "Test" },
      });
      assert.equal(missingWs.status, 404);

      // Viewer cannot initialize owner's workspace
      const viewerInit = await apiFetch("/api/onboarding/initialize", {
        method: "POST",
        token: viewer.json.token,
        body: { workspaceId: wsId, identityType: "artist", name: "Hijacked" },
      });
      assert.equal(viewerInit.status, 403);

      // Artist onboarding rejects attempts to change workspace identity.
      const flipIdentity = await apiFetch("/api/onboarding/initialize", {
        method: "POST",
        token: owner.json.token,
        body: { workspaceId: wsId, identityType: "brand", name: "Actually A Brand" },
      });
      assert.equal(flipIdentity.status, 400);
      assert.equal(db.getWorkspaceById(wsId)?.identityType, "artist");

      // Valid same-identity onboarding succeeds
      const validInit = await apiFetch("/api/onboarding/initialize", {
        method: "POST",
        token: owner.json.token,
        body: { workspaceId: wsId, identityType: "artist", name: "Legit Artist", primaryGoal: "Release EP" },
      });
      assert.equal(validInit.status, 200);
      assert.equal(validInit.json.workspace.identityType, "artist");

      // Suspended workspace cannot be initialized
      db.updateWorkspaceStatus(wsId, "suspended", "Test suspension");
      const suspendedInit = await apiFetch("/api/onboarding/initialize", {
        method: "POST",
        token: owner.json.token,
        body: { workspaceId: wsId, identityType: "artist", name: "Suspended" },
      });
      assert.equal(suspendedInit.status, 403);
    });

    it("rejects unsafe SVG/traversal/metadata/javascript asset URLs across asset, deliverable, release, and member endpoints", async () => {
      const owner = await apiFetch("/api/auth/signup", {
        method: "POST",
        body: { email: "url-owner@example.com", password: "ValidPassword!2026", fullName: "URL Owner", identityType: "artist" },
      });
      const wsId = owner.json.activeWorkspace.id;

      const unsafeUrls = [
        "javascript:alert(1)",
        "data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9YWxlcnQoMSk+PC9zdmc+",
        "data:audio/svg+xml,<svg onload=alert(1)>",
        "data:video/svg+xml;base64,PHN2Zz4=",
        "/uploads/%2e%2e/secret.txt",
        "/uploads/../etc/passwd",
        "http://169.254.169.254/latest/meta-data/",
        "//evil.example.com/payload.png",
      ];

      for (const badUrl of unsafeUrls) {
        const res = await apiFetch(`/api/workspaces/${wsId}/assets`, {
          method: "POST",
          token: owner.json.token,
          body: { name: "Bad Asset", url: badUrl },
        });
        assert.equal(res.status, 400, `Expected 400 on /assets for url=${badUrl}`);

        const relRes = await apiFetch(`/api/workspaces/${wsId}/releases`, {
          method: "POST",
          token: owner.json.token,
          body: { title: "Bad Release", artistName: "URL Owner", releaseType: "Single", coverUrl: badUrl },
        });
        assert.equal(relRes.status, 400, `Expected 400 on /releases coverUrl=${badUrl}`);
      }

      // Safe raster image and MP3 data URIs succeed
      const safePng = await apiFetch(`/api/workspaces/${wsId}/assets`, {
        method: "POST",
        token: owner.json.token,
        body: { name: "Cover Art", url: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB" },
      });
      assert.equal(safePng.status, 201);

      const safeMp3 = await apiFetch(`/api/workspaces/${wsId}/releases`, {
        method: "POST",
        token: owner.json.token,
        body: {
          title: "Safe Single",
          artistName: "URL Owner",
          releaseType: "Single",
          coverUrl: "https://cdn.example.com/cover.jpg",
          audioUrl: "data:audio/mpeg;base64,SUQzBAAAAAA=",
        },
      });
      assert.equal(safeMp3.status, 201);
    });

    it("enforces Creative Brain conversation/tool/size bounds and viewer tool-execution blocking", async () => {
      const owner = await apiFetch("/api/auth/signup", {
        method: "POST",
        body: { email: "ai-owner@example.com", password: "ValidPassword!2026", fullName: "AI Owner", identityType: "artist" },
      });
      const viewer = await apiFetch("/api/auth/signup", {
        method: "POST",
        body: { email: "ai-viewer@example.com", password: "ValidPassword!2026", fullName: "AI Viewer", identityType: "artist" },
      });
      const wsId = owner.json.activeWorkspace.id;

      db.addWorkspaceMember(wsId, {
        userId: viewer.json.user.id,
        name: "AI Viewer",
        email: "ai-viewer@example.com",
        role: "viewer",
        status: "active",
      });

      // Oversized conversation history rejected
      const tooManyTurns = Array.from({ length: 25 }, (_, i) => ({ role: "user", text: `turn ${i}` }));
      const badHistory = await apiFetch("/api/ai/creative-brain", {
        method: "POST",
        token: owner.json.token,
        body: { workspaceId: wsId, message: "Plan my launch", conversationHistory: tooManyTurns },
      });
      assert.equal(badHistory.status, 400);

      // Unknown directActionRequest tool rejected with 400
      const badTool = await apiFetch("/api/ai/creative-brain/action", {
        method: "POST",
        token: owner.json.token,
        body: { workspaceId: wsId, toolName: "drop_database", args: {} },
      });
      assert.equal(badTool.status, 400);

      // Viewer cannot execute mutating Creative Brain tools
      const viewerBrainAction = await apiFetch("/api/ai/creative-brain/action", {
        method: "POST",
        token: viewer.json.token,
        body: { workspaceId: wsId, toolName: "create_task", args: { title: "Unauthorized task" } },
      });
      assert.equal(viewerBrainAction.status, 403);

      const viewerDirectBrain = await apiFetch("/api/ai/creative-brain", {
        method: "POST",
        token: viewer.json.token,
        body: {
          workspaceId: wsId,
          message: "Create task",
          directActionRequest: { toolName: "create_task", args: { title: "Unauthorized" } },
        },
      });
      assert.equal(viewerDirectBrain.status, 403);

      // Owner direct tool execution succeeds
      const ownerBrainAction = await apiFetch("/api/ai/creative-brain/action", {
        method: "POST",
        token: owner.json.token,
        body: { workspaceId: wsId, toolName: "create_task", args: { title: "Master Vinyl Pre-Order" } },
      });
      assert.equal(ownerBrainAction.status, 200);
    });

    it("enforces compact 2MB body limits on standard APIs while permitting scoped 35MB asset uploads and conditional HSTS", async () => {
      const owner = await apiFetch("/api/auth/signup", {
        method: "POST",
        body: { email: "limits-owner@example.com", password: "ValidPassword!2026", fullName: "Limits Owner", identityType: "artist" },
      });
      const wsId = owner.json.activeWorkspace.id;

      // >2MB payload on standard route rejected with 413
      const over2MbPayload = { email: "limits-owner@example.com", password: "x".repeat(2_200_000) };
      const largeLogin = await apiFetch("/api/auth/login", {
        method: "POST",
        body: over2MbPayload,
      });
      assert.equal(largeLogin.status, 413);

      // >2MB payload on scoped /assets upload route succeeds
      const largeValidDataUri = `data:image/png;base64,${"A".repeat(2_200_000)}`;
      const largeAsset = await apiFetch(`/api/workspaces/${wsId}/assets`, {
        method: "POST",
        token: owner.json.token,
        body: { name: "Hi-Res Artwork", url: largeValidDataUri },
      });
      assert.equal(largeAsset.status, 201);

      // HSTS is NOT sent over HTTP non-prod, and IS sent in NODE_ENV=production + HTTPS
      const nonProdRes = await apiFetch("/api/health");
      assert.equal(nonProdRes.headers.get("strict-transport-security"), null);

      const prevEnv = process.env.NODE_ENV;
      try {
        process.env.NODE_ENV = "production";
        const prodHttpsRes = await fetch(`${baseUrl}/api/health`, {
          headers: { "x-forwarded-proto": "https" },
        });
        assert.equal(
          prodHttpsRes.headers.get("strict-transport-security"),
          "max-age=31536000; includeSubDomains"
        );
      } finally {
        process.env.NODE_ENV = prevEnv;
      }
    });

    it("ensures AnalyticsView and integrationService route all API calls through authenticated apiRequest", () => {
      const analyticsSrc = fs.readFileSync(path.resolve(process.cwd(), "src/components/AnalyticsView.tsx"), "utf8");
      const integrationsSrc = fs.readFileSync(path.resolve(process.cwd(), "src/integrations/integrationService.ts"), "utf8");

      assert.equal(/\bfetch\s*\(/.test(analyticsSrc), false, "AnalyticsView must not use raw unauthenticated fetch()");
      assert.equal(/\bfetch\s*\(/.test(integrationsSrc), false, "integrationService must not use raw unauthenticated fetch()");
      assert.match(analyticsSrc, /\bapiRequest\b/);
      assert.match(integrationsSrc, /\bapiRequest\b/);
    });
  });

  describe("Artist-only workspace contract", () => {
    it("rejects new retired identities, hides preserved legacy workspaces, and keeps Artist routes operational", async () => {
      const retiredSignup = await apiFetch("/api/auth/signup", {
        method: "POST",
        body: {
          email: "retired-vertical@example.test",
          password: "ValidPassword!2026",
          fullName: "Retired Vertical",
          identityType: "brand",
        },
      });
      assert.equal(retiredSignup.status, 400);

      const signup = await apiFetch("/api/auth/signup", {
        method: "POST",
        body: {
          email: "artist-only@example.test",
          password: "ValidPassword!2026",
          fullName: "Artist Only",
        },
      });
      assert.equal(signup.status, 201);
      assert.equal(signup.json.activeWorkspace.identityType, "artist");

      const userId = signup.json.user.id;
      const legacyWorkspace = db.createWorkspace(
        userId,
        "Preserved legacy workspace",
        "brand",
        "Historical record retained for audit."
      );

      const listed = await apiFetch("/api/workspaces", { token: signup.json.token });
      assert.equal(listed.status, 200);
      assert.ok(listed.json.workspaces.length > 0);
      assert.ok(listed.json.workspaces.every((workspace: any) => workspace.identityType === "artist"));

      const blocked = await apiFetch(`/api/workspaces/${legacyWorkspace.id}/overview`, {
        token: signup.json.token,
      });
      assert.equal(blocked.status, 410);
      assert.equal(blocked.json.code, "LEGACY_WORKSPACE_RETIRED");

      const retiredStrategy = await apiFetch("/api/ai/brand-strategy", {
        method: "POST",
        token: signup.json.token,
        body: { workspaceId: legacyWorkspace.id, brandName: "Retired Customer" },
      });
      assert.equal(retiredStrategy.status, 410);

      const unscopedStrategy = await apiFetch("/api/ai/brand-strategy", {
        method: "POST",
        token: signup.json.token,
        body: { brandName: "Unscoped Customer" },
      });
      assert.equal(unscopedStrategy.status, 400);

      const artistOverview = await apiFetch(
        `/api/workspaces/${signup.json.activeWorkspace.id}/overview`,
        { token: signup.json.token }
      );
      assert.equal(artistOverview.status, 200);

      const brandDemo = await apiFetch("/api/auth/demo", {
        method: "POST",
        body: { demoType: "brand" },
      });
      assert.equal(brandDemo.status, 400);
    });

    it("does not mutate or generate retired Brand records during domain migrations", async () => {
      const legacyWorkspace = db.createWorkspace(
        "legacy_migration_owner",
        "Preserved legacy workspace",
        "brand",
        "Historical record retained for audit."
      );
      db.updateBrandDNA(legacyWorkspace.id, {
        identity: "Historical Identity",
        businessCategory: "historical_category",
      });
      const beforeDNA = structuredClone(db.getBrandDNA(legacyWorkspace.id));
      const data = (db as any).data;
      const beforeCatalogCounts = [
        data.brand_creative_collections.length,
        data.brand_creative_templates.length,
      ];

      const { runDomainMigrations } = await import("../server/db/migrations");
      runDomainMigrations(data);

      assert.deepEqual(db.getBrandDNA(legacyWorkspace.id), beforeDNA);
      assert.deepEqual(
        [
          data.brand_creative_collections.length,
          data.brand_creative_templates.length,
        ],
        beforeCatalogCounts
      );
    });
  });
});
