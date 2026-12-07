import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type http from "node:http";
import type { AddressInfo } from "node:net";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-phase13-"));
const tempDbPath = path.join(tempDir, "phase13_db.json");
const tempAudioDir = path.join(tempDir, "private_audio");
fs.mkdirSync(tempAudioDir, { recursive: true });

process.env.NODE_ENV = "test";
// Even when ALLOW_DEMO_MODE is false in container env, temporary dev demo must work in non-production
process.env.ALLOW_DEMO_MODE = "false";
process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;
process.env.KEEDOHUB_PRIVATE_AUDIO_DIR = tempAudioDir;
process.env.KEEDOHUB_AUDIO_SIGNING_SECRET = "phase13_test_audio_secret_0123456789abcdef";
process.env.ADMIN_BOOTSTRAP_EMAIL = "superadmin@keedohub.test";
process.env.ADMIN_BOOTSTRAP_PASSWORD = "Phase13SuperPassword!99";
process.env.AUTH_RATE_LIMIT_PER_MIN = "500";
delete process.env.GEMINI_API_KEY;

const { JsonStore, setActiveStore } = await import("../server/db/persistence");
const { db } = await import("../server/db");
const { createApiApp } = await import("../server/app");
const { resetRateLimitBuckets } = await import("../server/security/guards");
const { seedDevelopmentData, resetDemoData } = await import("../server/seed/devSeed");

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

describe("Phase 13 — Admin HQ Auth, Temporary Dev Demo Sandbox & Expanded Brand Room Seed", () => {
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
  });

  after(async () => {
    process.env.NODE_ENV = "test";
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
    await db.shutdown();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it("exposes dev demo flags via /api/auth/setup-status in non-production", async () => {
    const res = await apiFetch("/api/auth/setup-status");
    assert.equal(res.status, 200);
    assert.equal(res.json?.demoEnabled, true);
    assert.equal(res.json?.adminDemoEnabled, true);
  });

  it("seeds admin, artist, brand dev accounts, 16 Brand Room collections, and 36 assets idempotently", async () => {
    const first = await seedDevelopmentData();
    assert.equal(first.seededAdmin, true);
    assert.equal(first.seededArtist, true);
    assert.equal(first.seededBrand, true);
    assert.equal(first.seededBrandRoomCollections, 16);
    assert.equal(first.seededBrandRoomAssets, 36);

    const second = await seedDevelopmentData();
    assert.equal(second.seededAdmin, false);
    assert.equal(second.seededArtist, false);
    assert.equal(second.seededBrand, false);
    assert.equal(second.seededBrandRoomCollections, 0);
    assert.equal(second.seededBrandRoomAssets, 0);

    assert.equal(db.getBrandRoomCollections().length, 16);
    assert.equal(db.getBrandRoomAssets().length, 36);
  });

  it("allows seeded dev admin, artist, and brand login via standard /api/auth/login", async () => {
    const adminLogin = await apiFetch("/api/auth/login", {
      method: "POST",
      body: { email: "admin@keedohub.local", password: process.env.DEV_ADMIN_PASSWORD || "KeedoAdminDev!2026" },
    });
    assert.equal(adminLogin.status, 200);
    assert.equal(adminLogin.json?.user?.systemRole, "super_admin");
    assert.ok(adminLogin.json?.token);

    const artistLogin = await apiFetch("/api/auth/login", {
      method: "POST",
      body: { email: "artist@keedohub.local", password: process.env.DEV_ARTIST_PASSWORD || "KeedoArtistDev!2026" },
    });
    assert.equal(artistLogin.status, 200);
    assert.equal(artistLogin.json?.user?.systemRole, "user");
    assert.ok(artistLogin.json?.workspaces?.length > 0);
    assert.equal(artistLogin.json?.workspaces?.[0]?.identityType, "artist");

    const brandLogin = await apiFetch("/api/auth/login", {
      method: "POST",
      body: { email: "brand@keedohub.local", password: process.env.DEV_BRAND_PASSWORD || "KeedoBrandDev!2026" },
    });
    assert.equal(brandLogin.status, 200);
    assert.equal(brandLogin.json?.user?.systemRole, "user");
    assert.ok(brandLogin.json?.workspaces?.length > 0);
    assert.equal(brandLogin.json?.workspaces?.[0]?.identityType, "brand");
  });

  it("keeps /api/auth/demo blocked for admin/super_admin/support while allowing artist and brand", async () => {
    for (const role of ["admin", "super_admin", "support"]) {
      const blocked = await apiFetch("/api/auth/demo", { method: "POST", body: { demoType: role } });
      assert.equal(blocked.status, 403);
    }

    const artistDemo = await apiFetch("/api/auth/demo", { method: "POST", body: { demoType: "artist" } });
    assert.equal(artistDemo.status, 201);
    assert.equal(artistDemo.json?.user?.systemRole, "user");
    assert.equal(artistDemo.json?.user?.isDemo, true);

    const brandDemo = await apiFetch("/api/auth/demo", { method: "POST", body: { demoType: "brand" } });
    assert.equal(brandDemo.status, 201);
    assert.equal(brandDemo.json?.user?.systemRole, "user");
    assert.equal(brandDemo.json?.user?.isDemo, true);
  });

  it("issues sandboxed Admin Demo via /api/auth/demo/admin and enforces sandbox mutation isolation", async () => {
    const res = await apiFetch("/api/auth/demo/admin", { method: "POST" });
    assert.equal(res.status, 201);
    assert.equal(res.json?.user?.systemRole, "admin");
    assert.equal(res.json?.user?.isDemo, true);
    assert.ok(String(res.json?.user?.email || "").endsWith("@keedohub.demo"));
    const demoAdminToken = res.json?.token as string;
    assert.ok(demoAdminToken);

    // Allowed reads: Overview + Brand Room + Users
    const overview = await apiFetch("/api/admin/overview", { token: demoAdminToken });
    assert.equal(overview.status, 200);
    assert.ok(overview.json?.stats);

    const brCols = await apiFetch("/api/admin/brand-room/collections", { token: demoAdminToken });
    assert.equal(brCols.status, 200);
    assert.equal(brCols.json?.collections?.length, 16);

    const brAssets = await apiFetch("/api/admin/brand-room/assets", { token: demoAdminToken });
    assert.equal(brAssets.status, 200);
    assert.equal(brAssets.json?.assets?.length, 36);

    // Allowed studio sandbox write: Create Brand Room Collection & Asset
    const createdCol = await apiFetch("/api/admin/brand-room/collections", {
      method: "POST",
      token: demoAdminToken,
      body: {
        name: "Demo Admin Test Campaign",
        category: "launch_campaign",
        targetChannel: "Instagram",
      },
    });
    assert.equal(createdCol.status, 201);

    // Blocked dangerous mutations: global settings (RBAC super_admin), feature flags (demo sandbox), mutating real non-demo users (demo sandbox)
    const settingsRes = await apiFetch("/api/admin/settings", {
      method: "POST",
      token: demoAdminToken,
      body: { maintenanceMode: true },
    });
    assert.equal(settingsRes.status, 403);

    const flagsRes = await apiFetch("/api/admin/feature-flags/testFlag", {
      method: "POST",
      token: demoAdminToken,
      body: { enabled: true },
    });
    assert.equal(flagsRes.status, 403);
    assert.equal(flagsRes.json?.demoSandboxRestricted, true);

    const artistUser = db.getUserByEmail("artist@keedohub.local");
    assert.ok(artistUser);
    const suspendRealUser = await apiFetch(`/api/admin/users/${artistUser!.id}/status`, {
      method: "POST",
      token: demoAdminToken,
      body: { status: "suspended", reason: "test" },
    });
    assert.equal(suspendRealUser.status, 403);
    assert.equal(suspendRealUser.json?.demoSandboxRestricted, true);
    assert.equal(db.getUserByEmail("artist@keedohub.local")?.status, "active");
  });

  it("blocks /api/auth/demo/admin, /api/auth/demo, and seedDevelopmentData when NODE_ENV=production", async () => {
    const prevEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    try {
      const setup = await apiFetch("/api/auth/setup-status");
      assert.equal(setup.status, 200);
      assert.equal(setup.json?.adminDemoEnabled, false);
      assert.equal(setup.json?.demoEnabled, false);

      const adminDemoRes = await apiFetch("/api/auth/demo/admin", { method: "POST" });
      assert.equal(adminDemoRes.status, 403);

      const artistDemoRes = await apiFetch("/api/auth/demo", { method: "POST", body: { demoType: "artist" } });
      assert.equal(artistDemoRes.status, 403);

      await assert.rejects(() => seedDevelopmentData(), /production/i);
    } finally {
      process.env.NODE_ENV = prevEnv;
    }
  });

  it("resetDemoData purges @keedohub.demo accounts while preserving @keedohub.local accounts", async () => {
    const summary = await resetDemoData();
    assert.ok(summary.removedUsers >= 1);
    assert.ok(db.getUserByEmail("admin@keedohub.local"));
    assert.ok(db.getUserByEmail("artist@keedohub.local"));
    assert.ok(db.getUserByEmail("brand@keedohub.local"));
  });
});
