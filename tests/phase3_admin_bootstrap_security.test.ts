import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

import { createApiApp } from "../server/app";
import { db } from "../server/db";
import { resetActiveStore } from "../server/db/persistence";
import { validateProductionConfig } from "../server/config/productionConfig";
import { resetServerlessAppCache } from "../server/serverless";

function startServer(app: any): Promise<{ server: http.Server; baseUrl: string }> {
  return new Promise((resolve) => {
    const server = http.createServer(app);
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address() as { port: number };
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

function stopServer(server: http.Server): Promise<void> {
  return new Promise((resolve) => server.close(() => resolve()));
}

async function apiJson(
  baseUrl: string,
  urlPath: string,
  opts: { method?: string; token?: string; body?: any } = {}
) {
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method: opts.method || "GET",
    headers: {
      ...(opts.body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}),
    },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const text = await res.text();
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text };
  }
  return { status: res.status, json };
}

describe("Phase 3 — Secure Admin Bootstrap & Admin Acceptance", () => {
  const savedEnv = { ...process.env };
  let tempDir: string;
  let server: http.Server;
  let baseUrl: string;

  beforeEach(async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "kh-admin-sec-"));
    delete process.env.ADMIN_BOOTSTRAP_EMAIL;
    delete process.env.ADMIN_BOOTSTRAP_PASSWORD;
    delete process.env.ADMIN_BOOTSTRAP_NAME;
    process.env.NODE_ENV = "test";
    process.env.DB_ENGINE = "json";
    process.env.ALLOW_EPHEMERAL_JSON_FALLBACK = "true";
    process.env.KEEDOHUB_JSON_DB_DIR = tempDir;
    process.env.KEEDOHUB_JSON_DB_PATH = path.join(tempDir, "keedohub_db.json");
    resetServerlessAppCache();
    resetActiveStore();
    await db.reloadFromActiveStore();
    const started = await startServer(createApiApp());
    server = started.server;
    baseUrl = started.baseUrl;
  });

  afterEach(async () => {
    await stopServer(server);
    resetServerlessAppCache();
    resetActiveStore();
    for (const key of Object.keys(process.env)) {
      if (!(key in savedEnv)) delete process.env[key];
    }
    Object.assign(process.env, savedEnv);
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it("blocks unauthenticated access and prevents artists from escalating via signup, profile patch, or admin routes", async () => {
    // 1. Unauthenticated admin access denied
    const unauthOverview = await apiJson(baseUrl, "/api/admin/overview");
    assert.equal(unauthOverview.status, 401);

    // 2. Artist signup trying to inject privileged fields is forced to ordinary user
    const signup = await apiJson(baseUrl, "/api/auth/signup", {
      method: "POST",
      body: {
        email: "artist-existing@example.com",
        password: "ArtistPassword!2026",
        fullName: "Existing Artist",
        systemRole: "super_admin",
        role: "admin",
        emailVerified: true,
        status: "active",
      },
    });
    assert.equal(signup.status, 201);
    assert.equal(signup.json.user.systemRole, "user");
    assert.equal(signup.json.user.emailVerified, false);
    const artistToken = signup.json.token as string;
    const artistId = signup.json.user.id as string;

    // 3. Self-service PATCH /api/auth/me blocks privilege/verification field tampering
    for (const payload of [
      { systemRole: "super_admin" },
      { role: "admin" },
      { emailVerified: true },
      { status: "active" },
    ]) {
      const patchRes = await apiJson(baseUrl, "/api/auth/me", {
        method: "PATCH",
        token: artistToken,
        body: payload,
      });
      assert.equal(patchRes.status, 403, `Expected 403 for payload ${JSON.stringify(payload)}`);
    }

    // 4. Ordinary artist denied on admin endpoints and audit log records the attempt
    for (const [method, urlPath, body] of [
      ["GET", "/api/admin/overview", undefined],
      ["GET", "/api/admin/users", undefined],
      ["POST", "/api/auth/bootstrap-status", undefined],
      ["POST", `/api/admin/users/${artistId}/role`, { systemRole: "super_admin" }],
    ] as const) {
      const denied = await apiJson(baseUrl, urlPath, { method, token: artistToken, body });
      assert.equal(denied.status, 403, `Expected 403 on ${method} ${urlPath}`);
    }

    const deniedLogs = db.getAdminAuditLogs({ action: "UNAUTHORIZED_ADMIN_ATTEMPT" });
    assert.ok(deniedLogs.length >= 4, "Expected UNAUTHORIZED_ADMIN_ATTEMPT audit entries");

    // 5. Production disables temporary admin demo endpoint
    process.env.NODE_ENV = "production";
    const prodDemoAdmin = await apiJson(baseUrl, "/api/auth/demo/admin", { method: "POST" });
    assert.equal(prodDemoAdmin.status, 403);
  });

  it("validates partial and weak ADMIN_BOOTSTRAP_* variables consistently in production", () => {
    // Partial config: email only -> warning & no-op
    process.env.NODE_ENV = "production";
    process.env.ADMIN_BOOTSTRAP_EMAIL = "ops@keedohub.test";
    const partialReport = validateProductionConfig(process.env);
    assert.ok(
      partialReport.warnings.some((w) => w.includes("Partial admin bootstrap configuration")),
      "Expected partial bootstrap warning when only email is set"
    );
    assert.equal(db.seedBootstrapAdmin(), null);
    assert.equal(db.getUserByEmail("ops@keedohub.test"), undefined);

    // Partial config: password only -> warning & no-op
    delete process.env.ADMIN_BOOTSTRAP_EMAIL;
    process.env.ADMIN_BOOTSTRAP_PASSWORD = "StrongBootstrapPassword!2026";
    const partialReport2 = validateProductionConfig(process.env);
    assert.ok(
      partialReport2.warnings.some((w) => w.includes("Partial admin bootstrap configuration")),
      "Expected partial bootstrap warning when only password is set"
    );
    assert.equal(db.seedBootstrapAdmin(), null);

    // Weak passwords rejected by both config validator and seedBootstrapAdmin
    process.env.ADMIN_BOOTSTRAP_EMAIL = "ops@keedohub.test";
    for (const weak of ["short", "password123!", "supersecret", "changeme123456"]) {
      process.env.ADMIN_BOOTSTRAP_PASSWORD = weak;
      const report = validateProductionConfig(process.env);
      assert.ok(
        report.errors.some((e) => e.includes("ADMIN_BOOTSTRAP_PASSWORD")),
        `Expected productionConfig error for weak password '${weak}'`
      );
      assert.throws(() => db.seedBootstrapAdmin(), /ADMIN_BOOTSTRAP_PASSWORD/);
      assert.equal(db.getUserByEmail("ops@keedohub.test"), undefined);
    }
  });

  it("refuses to silently elevate an existing ordinary artist account via ADMIN_BOOTSTRAP_EMAIL", async () => {
    const signup = await apiJson(baseUrl, "/api/auth/signup", {
      method: "POST",
      body: {
        email: "existing-artist@keedohub.test",
        password: "ArtistSafePassword!2026",
        fullName: "Existing Artist",
      },
    });
    assert.equal(signup.status, 201);
    const artistWorkspaceId = signup.json.activeWorkspace.id as string;

    process.env.NODE_ENV = "production";
    process.env.ADMIN_BOOTSTRAP_EMAIL = "existing-artist@keedohub.test";
    process.env.ADMIN_BOOTSTRAP_PASSWORD = "StrongOpsPassword!2026";

    assert.throws(() => db.seedBootstrapAdmin(), /Refusing to silently elevate/);

    const preservedUser = db.getUserByEmail("existing-artist@keedohub.test")!;
    assert.equal(preservedUser.systemRole, "user");
    assert.ok(db.getWorkspaceById(artistWorkspaceId), "Existing artist workspace must remain untouched");
  });

  it("provisions the first super_admin safely, locks bootstrap-owner, protects repeat bootstrap, and survives env removal", async () => {
    // Seed an existing artist first and confirm it stays untouched throughout
    const artistSignup = await apiJson(baseUrl, "/api/auth/signup", {
      method: "POST",
      body: {
        email: "live-artist@keedohub.test",
        password: "LiveArtistPassword!2026",
        fullName: "Live Artist",
      },
    });
    assert.equal(artistSignup.status, 201);
    const artistWsId = artistSignup.json.activeWorkspace.id as string;

    // Configure bootstrap env vars for a dedicated admin email
    process.env.ADMIN_BOOTSTRAP_EMAIL = "owner-ops@keedohub.test";
    process.env.ADMIN_BOOTSTRAP_PASSWORD = "OwnerOpsStrongPassword!2026";
    process.env.ADMIN_BOOTSTRAP_NAME = "KeedoHub Owner Ops";

    // While env vars are set, public first-run claim is locked even before seeding
    const preStatus = await apiJson(baseUrl, "/api/auth/setup-status");
    assert.equal(preStatus.status, 200);
    assert.equal(preStatus.json.envBootstrapConfigured, true);
    assert.equal(preStatus.json.allowFirstRunClaim, false);
    const blockedClaim = await apiJson(baseUrl, "/api/auth/bootstrap-owner", {
      method: "POST",
      body: {
        email: "attacker@keedohub.test",
        password: "AttackerStrongPassword!2026",
        fullName: "Attacker",
      },
    });
    assert.equal(blockedClaim.status, 403);

    // Run bootstrap seed
    const seeded = db.seedBootstrapAdmin();
    assert.ok(seeded);
    assert.equal(seeded.systemRole, "super_admin");
    assert.equal(seeded.emailVerified, true);
    assert.equal(seeded.status, "active");
    const originalPasswordHash = seeded.passwordHash;
    assert.ok(db.getAdminAuditLogs({ action: "OWNER_ADMIN_BOOTSTRAPPED" }).length >= 1);

    // Repeat bootstrap with same email does NOT overwrite password hash
    process.env.ADMIN_BOOTSTRAP_PASSWORD = "DifferentNewPassword!2026";
    const repeatSame = db.seedBootstrapAdmin();
    assert.equal(repeatSame?.id, seeded.id);
    assert.equal(repeatSame?.passwordHash, originalPasswordHash);

    // Repeat bootstrap with a DIFFERENT email is automatically disabled once super_admin exists
    process.env.ADMIN_BOOTSTRAP_EMAIL = "second-admin@keedohub.test";
    const repeatOther = db.seedBootstrapAdmin();
    assert.equal(repeatOther, null);
    assert.equal(db.getUserByEmail("second-admin@keedohub.test"), undefined);

    // Suspended super_admin is NOT silently reactivated on repeat bootstrap
    process.env.ADMIN_BOOTSTRAP_EMAIL = "owner-ops@keedohub.test";
    db.updateUserStatus(seeded.id, "suspended");
    db.seedBootstrapAdmin();
    assert.equal(db.getUserById(seeded.id)?.status, "suspended");
    db.updateUserStatus(seeded.id, "active");

    // Unset env vars after first-run provisioning (recommended production cleanup)
    delete process.env.ADMIN_BOOTSTRAP_EMAIL;
    delete process.env.ADMIN_BOOTSTRAP_PASSWORD;
    delete process.env.ADMIN_BOOTSTRAP_NAME;

    // Owner remains permanently claimed and bootstrap-owner stays locked
    const postStatus = await apiJson(baseUrl, "/api/auth/setup-status");
    assert.equal(postStatus.json.ownerAdminClaimed, true);
    assert.equal(postStatus.json.envBootstrapConfigured, false);
    assert.equal(postStatus.json.allowFirstRunClaim, false);

    const postClaimAttempt = await apiJson(baseUrl, "/api/auth/bootstrap-owner", {
      method: "POST",
      body: {
        email: "late-attacker@keedohub.test",
        password: "LateAttackerPassword!2026",
        fullName: "Late Attacker",
      },
    });
    assert.equal(postClaimAttempt.status, 403);

    // Login as bootstrapped super_admin works and unlocks admin APIs
    const adminLogin = await apiJson(baseUrl, "/api/auth/login", {
      method: "POST",
      body: {
        email: "owner-ops@keedohub.test",
        password: "OwnerOpsStrongPassword!2026",
      },
    });
    assert.equal(adminLogin.status, 200);
    assert.equal(adminLogin.json.user.systemRole, "super_admin");
    const superToken = adminLogin.json.token as string;

    const overview = await apiJson(baseUrl, "/api/admin/overview", { token: superToken });
    assert.equal(overview.status, 200);

    const bootstrapStatus = await apiJson(baseUrl, "/api/auth/bootstrap-status", {
      method: "POST",
      token: superToken,
    });
    assert.equal(bootstrapStatus.status, 200);
    assert.equal(bootstrapStatus.json.ownerAdminClaimed, true);
    assert.equal(bootstrapStatus.json.bootstrapConfigured, false);

    // Verify existing artist user & workspace remained completely untouched
    const untouchedArtist = db.getUserByEmail("live-artist@keedohub.test")!;
    assert.equal(untouchedArtist.systemRole, "user");
    assert.ok(db.getWorkspaceById(artistWsId));

    // Create a support user via admin role promotion & verify RBAC + session revocation on demotion
    const staffSignup = await apiJson(baseUrl, "/api/auth/signup", {
      method: "POST",
      body: {
        email: "staff-member@keedohub.test",
        password: "StaffSafePassword!2026",
        fullName: "Support Staff",
      },
    });
    assert.equal(staffSignup.status, 201);
    const staffId = staffSignup.json.user.id as string;

    const promoteSupport = await apiJson(baseUrl, `/api/admin/users/${staffId}/role`, {
      method: "POST",
      token: superToken,
      body: { systemRole: "support" },
    });
    assert.equal(promoteSupport.status, 200);

    const staffLogin = await apiJson(baseUrl, "/api/auth/login", {
      method: "POST",
      body: { email: "staff-member@keedohub.test", password: "StaffSafePassword!2026" },
    });
    assert.equal(staffLogin.status, 200);
    const staffToken = staffLogin.json.token as string;

    // Support CANNOT promote roles (super_admin only)
    const supportEscalate = await apiJson(baseUrl, `/api/admin/users/${staffId}/role`, {
      method: "POST",
      token: staffToken,
      body: { systemRole: "super_admin" },
    });
    assert.equal(supportEscalate.status, 403);

    // Demoting staff invalidates their active session immediately
    const demoteStaff = await apiJson(baseUrl, `/api/admin/users/${staffId}/role`, {
      method: "POST",
      token: superToken,
      body: { systemRole: "user" },
    });
    assert.equal(demoteStaff.status, 200);

    const staleSessionAttempt = await apiJson(baseUrl, "/api/admin/overview", {
      token: staffToken,
    });
    assert.equal(staleSessionAttempt.status, 401);
  });
});
