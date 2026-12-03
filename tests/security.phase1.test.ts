import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import type { AddressInfo } from "node:net";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-sec-test-"));
const tempDbPath = path.join(tempDir, "test_db.json");
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;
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

  describe("Priority D — Fail-Fast Production Persistence Safety", () => {
    it("forbids JSON store and missing DATABASE_URL in production and never falls back silently", async () => {
      assert.throws(() => resolvePersistenceConfig({ NODE_ENV: "production" } as NodeJS.ProcessEnv), /DATABASE_URL/);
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

      // Explicitly verify Database.initialize() throws in production and explicit DB_ENGINE=postgres without silently creating JsonStore
      const isolatedDb = new Database();
      const prevEnv = process.env.NODE_ENV;
      const prevEngine = process.env.DB_ENGINE;
      const prevDbUrl = process.env.DATABASE_URL;
      try {
        resetActiveStore();
        process.env.NODE_ENV = "production";
        delete process.env.DB_ENGINE;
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
        body: { email: "aib@example.com", password: "ValidPassword!2026", fullName: "AI User B", identityType: "brand" },
      });

      const wsA = userA.json.activeWorkspace.id;
      const wsB = userB.json.activeWorkspace.id;

      // Cross-workspace AI calls denied with 403
      const crossBrain = await apiFetch("/api/ai/creative-brain", {
        method: "POST",
        token: userA.json.token,
        body: { workspaceId: wsB, message: "Read other brand data" },
      });
      assert.equal(crossBrain.status, 403);

      const crossStrategy = await apiFetch("/api/ai/brand-strategy", {
        method: "POST",
        token: userA.json.token,
        body: { workspaceId: wsB, prompt: "Strategy" },
      });
      assert.equal(crossStrategy.status, 403);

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

      const brandCoreOk = await apiFetch("/api/ai/brand-strategy", {
        method: "POST",
        token: userB.json.token,
        body: { workspaceId: wsB, brandName: "Studio B", industry: "Design" },
      });
      assert.equal(brandCoreOk.status, 200);
      assert.ok(brandCoreOk.json.data?.brandTagline);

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
    });
  });
});
