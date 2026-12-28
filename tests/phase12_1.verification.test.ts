import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import type { AddressInfo } from "node:net";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-p12_1-test-"));
const tempDbPath = path.join(tempDir, "test_p12_1_db.json");
process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;
process.env.KEEDOHUB_PRIVATE_AUDIO_DIR = path.join(tempDir, "private_audio");
process.env.NODE_ENV = "test";
process.env.ALLOW_DEMO_MODE = "true";
delete process.env.ADMIN_BOOTSTRAP_EMAIL;
delete process.env.ADMIN_BOOTSTRAP_PASSWORD;
process.env.AUTH_RATE_LIMIT_PER_MIN = "500";

let db: typeof import("../server/db").db;
let JsonStore: typeof import("../server/db/persistence").JsonStore;
let setActiveStore: typeof import("../server/db/persistence").setActiveStore;
let resetRateLimitBuckets: typeof import("../server/security/guards").resetRateLimitBuckets;
let seedDevelopmentData: typeof import("../server/seed/devSeed").seedDevelopmentData;
let resetDemoData: typeof import("../server/seed/devSeed").resetDemoData;
let BRAND_ROOM_FORMATS: typeof import("../server/domain/brandRoom").BRAND_ROOM_FORMATS;
let BRAND_ROOM_LAYOUTS: typeof import("../server/domain/brandRoom").BRAND_ROOM_LAYOUTS;
let BRAND_ROOM_PALETTES: typeof import("../server/domain/brandRoom").BRAND_ROOM_PALETTES;
let buildBrandRoomSvgMarkup: typeof import("../src/components/admin/brandRoomRenderer").buildBrandRoomSvgMarkup;

let server: http.Server;
let baseUrl = "";

async function apiFetch(
  route: string,
  options: { method?: string; token?: string; body?: any } = {}
): Promise<{ status: number; json: any }> {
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
  return { status: res.status, json };
}

async function resetDb() {
  if (fs.existsSync(tempDbPath)) fs.unlinkSync(tempDbPath);
  setActiveStore(new JsonStore(tempDbPath));
  await db.reloadFromActiveStore();
  resetRateLimitBuckets();
}

describe("KeedoHub Phase 12.1 Verification Suite", () => {
  before(async () => {
    const persistenceMod = await import("../server/db/persistence");
    JsonStore = persistenceMod.JsonStore;
    setActiveStore = persistenceMod.setActiveStore;

    const dbMod = await import("../server/db");
    db = dbMod.db;

    const guardsMod = await import("../server/security/guards");
    resetRateLimitBuckets = guardsMod.resetRateLimitBuckets;

    const seedMod = await import("../server/seed/devSeed");
    seedDevelopmentData = seedMod.seedDevelopmentData;
    resetDemoData = seedMod.resetDemoData;

    const brMod = await import("../server/domain/brandRoom");
    BRAND_ROOM_FORMATS = brMod.BRAND_ROOM_FORMATS;
    BRAND_ROOM_LAYOUTS = brMod.BRAND_ROOM_LAYOUTS;
    BRAND_ROOM_PALETTES = brMod.BRAND_ROOM_PALETTES;

    const rendererMod = await import("../src/components/admin/brandRoomRenderer");
    buildBrandRoomSvgMarkup = rendererMod.buildBrandRoomSvgMarkup;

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
    await resetDb();
  });

  it("allows single-use initial Owner Super Admin claim, then locks permanently", async () => {
    const initialStatus = await apiFetch("/api/auth/setup-status");
    assert.equal(initialStatus.status, 200);
    assert.equal(initialStatus.json.ownerAdminClaimed, false);
    assert.equal(initialStatus.json.allowFirstRunClaim, true);

    // Reject weak password (<12 chars)
    const weakClaim = await apiFetch("/api/auth/bootstrap-owner", {
      method: "POST",
      body: { email: "owner@keedohub.test", password: "short", fullName: "Platform Owner" },
    });
    assert.equal(weakClaim.status, 400);

    // Claim initial owner
    const claim = await apiFetch("/api/auth/bootstrap-owner", {
      method: "POST",
      body: {
        email: "owner@keedohub.test",
        password: "OwnerStrongPassword!2026",
        fullName: "Platform Owner",
      },
    });
    assert.equal(claim.status, 201);
    assert.equal(claim.json.user.systemRole, "super_admin");
    assert.ok(claim.json.token);

    // Confirm admin access works immediately
    const adminOverview = await apiFetch("/api/admin/overview", { token: claim.json.token });
    assert.equal(adminOverview.status, 200);

    // Confirm setup-status now blocks future first-run claims
    const afterStatus = await apiFetch("/api/auth/setup-status");
    assert.equal(afterStatus.json.ownerAdminClaimed, true);
    assert.equal(afterStatus.json.allowFirstRunClaim, false);

    // Second claim attempt must fail with 403
    const secondClaim = await apiFetch("/api/auth/bootstrap-owner", {
      method: "POST",
      body: {
        email: "attacker@keedohub.test",
        password: "AttackerStrongPassword!2026",
        fullName: "Attacker",
      },
    });
    assert.equal(secondClaim.status, 403);
  });

  it("recovers password securely via hashed single-use token and revokes prior sessions", async () => {
    const claim = await apiFetch("/api/auth/bootstrap-owner", {
      method: "POST",
      body: {
        email: "recover-owner@keedohub.test",
        password: "InitialOwnerPassword!2026",
        fullName: "Recover Owner",
      },
    });
    assert.equal(claim.status, 201);
    const oldToken = claim.json.token;

    // Request password reset
    const reqReset = await apiFetch("/api/auth/password-reset/request", {
      method: "POST",
      body: { email: "recover-owner@keedohub.test" },
    });
    assert.equal(reqReset.status, 200);
    assert.ok(reqReset.json.resetTokenPreview, "Expected resetTokenPreview in non-production test env");

    // Reject weak password for super_admin recovery (<12 chars)
    const weakConfirm = await apiFetch("/api/auth/password-reset/confirm", {
      method: "POST",
      body: {
        email: "recover-owner@keedohub.test",
        token: reqReset.json.resetTokenPreview,
        newPassword: "shortpass",
      },
    });
    assert.equal(weakConfirm.status, 400);

    // Valid password reset
    const confirm = await apiFetch("/api/auth/password-reset/confirm", {
      method: "POST",
      body: {
        email: "recover-owner@keedohub.test",
        token: reqReset.json.resetTokenPreview,
        newPassword: "RotatedOwnerPassword!2026",
      },
    });
    assert.equal(confirm.status, 200);

    // Old session token must be revoked (401)
    const oldMe = await apiFetch("/api/auth/me", { token: oldToken });
    assert.equal(oldMe.status, 401);

    // Token replay must fail (400)
    const replay = await apiFetch("/api/auth/password-reset/confirm", {
      method: "POST",
      body: {
        email: "recover-owner@keedohub.test",
        token: reqReset.json.resetTokenPreview,
        newPassword: "AnotherPassword!2026",
      },
    });
    assert.equal(replay.status, 400);

    // Login with new password succeeds
    const loginNew = await apiFetch("/api/auth/login", {
      method: "POST",
      body: {
        email: "recover-owner@keedohub.test",
        password: "RotatedOwnerPassword!2026",
      },
    });
    assert.equal(loginNew.status, 200);
    assert.equal(loginNew.json.user.systemRole, "super_admin");
  });

  it("seeds idempotent Artist and internal editorial data without a retired Brand demo account", async () => {
    const claim = await apiFetch("/api/auth/bootstrap-owner", {
      method: "POST",
      body: {
        email: "owner-seed@keedohub.test",
        password: "OwnerStrongPassword!2026",
        fullName: "Seed Owner",
      },
    });
    assert.equal(claim.status, 201);

    const firstSeed = await seedDevelopmentData();
    const secondSeed = await seedDevelopmentData();
    assert.ok(firstSeed.seededBrandRoomAssets >= 3);
    assert.equal(secondSeed.seededBrandRoomAssets, 0, "Second seed must be idempotent");

    // Verify Artist login + workspace + release + deliverable v1 proof
    const artistPassword = process.env.DEV_ARTIST_PASSWORD || "KeedoArtistDev!2026";
    const artistLogin = await apiFetch("/api/auth/login", {
      method: "POST",
      body: {
        email: firstSeed.artistEmail,
        password: artistPassword,
      },
    });
    assert.equal(artistLogin.status, 200);
    assert.equal(artistLogin.json.user.systemRole, "user");
    assert.ok(artistLogin.json.workspaces.length >= 1);
    assert.equal(artistLogin.json.workspaces[0].settings?.onboardingCompleted, true);

    // Standard Artist cannot access Admin HQ or Brand Room
    const artistAdminCheck = await apiFetch("/api/admin/overview", { token: artistLogin.json.token });
    assert.equal(artistAdminCheck.status, 403);
    const artistBrandRoomCheck = await apiFetch("/api/admin/brand-room/assets", { token: artistLogin.json.token });
    assert.equal(artistBrandRoomCheck.status, 403);

    assert.equal(db.getUserByEmail("brand@keedohub.local"), undefined);

    // Verify Demo login uses inline PNG data URI and no Dare Balogun / Unsplash strings
    const demoRes = await apiFetch("/api/auth/demo", {
      method: "POST",
      body: { demoType: "artist" },
    });
    assert.equal(demoRes.status, 201);
    const serializedDemo = JSON.stringify(demoRes.json);
    assert.ok(!serializedDemo.includes("unsplash.com"), "Demo workspace must not contain Unsplash URLs");
    assert.ok(!serializedDemo.includes("Dare Balogun"), "Demo workspace must not contain banned placeholder name");

    // Verify Demo Artist Identity Credential is seeded as Approved (v1)
    const demoWsId = demoRes.json.workspace?.id;
    const demoToken = demoRes.json.token;
    assert.ok(demoWsId && demoToken, "Demo workspace id and token required");
    const demoDnaRes = await apiFetch(`/api/workspaces/${demoWsId}/artist-dna`, {
      token: demoToken,
    });
    assert.equal(demoDnaRes.status, 200);
    const demoDna = demoDnaRes.json.artistDNA || demoDnaRes.json;
    assert.equal(demoDna.creativeIdentityStatus, "approved");
    assert.equal(demoDna.proposedVisualIdentity, null);
    assert.equal(demoDna.likenessConsentApproved, true);
    assert.equal(demoDna.visualIdentity?.status, "approved");
    assert.equal(demoDna.visualIdentity?.versionNumber, 1);
    assert.ok(demoDna.visualIdentity?.directionName, "Approved demo visual direction must have a name");
    assert.equal(demoDna.visualIdentity?.typographyDirection?.headingFont, "Space Grotesk");
    assert.ok(demoDna.visualIdentity?.motionIdentity, "Approved demo visual identity must include motion identity");

    // Reset demo sandbox and confirm @keedohub.local dev accounts & owner survive
    const resetRes = await apiFetch("/api/admin/demo/reset", {
      method: "POST",
      token: claim.json.token,
    });
    assert.equal(resetRes.status, 200);
    assert.ok(resetRes.json.removedUsers >= 1);

    const remainingArtist = await apiFetch("/api/auth/login", {
      method: "POST",
      body: { email: firstSeed.artistEmail, password: artistPassword },
    });
    assert.equal(remainingArtist.status, 200);
  });

  it("enforces allowNewSignups platform guardrail via admin control", async () => {
    const claim = await apiFetch("/api/auth/bootstrap-owner", {
      method: "POST",
      body: {
        email: "guardrail-owner@keedohub.test",
        password: "OwnerStrongPassword!2026",
        fullName: "Guardrail Owner",
      },
    });
    assert.equal(claim.status, 201);

    const disableRes = await apiFetch("/api/admin/settings", {
      method: "POST",
      token: claim.json.token,
      body: { allowNewSignups: false },
    });
    assert.equal(disableRes.status, 200);
    assert.equal(disableRes.json.settings.allowNewSignups, false);

    const blockedSignup = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "newuser-blocked@keedohub.test",
        password: "UserPassword!2026",
        fullName: "Blocked User",
        identityType: "artist",
      },
    });
    assert.equal(blockedSignup.status, 403);

    const enableRes = await apiFetch("/api/admin/settings", {
      method: "POST",
      token: claim.json.token,
      body: { allowNewSignups: true },
    });
    assert.equal(enableRes.status, 200);

    const openSignup = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "newuser-open@keedohub.test",
        password: "UserPassword!2026",
        fullName: "Open User",
        identityType: "artist",
      },
    });
    assert.equal(openSignup.status, 201);
  });

  it("renders valid, distinct SVG artboards across all 8 layouts and formats with zero NaN or // glitches", () => {
    const targetFormats = ["ig_feed", "ig_story", "x_post", "print_flyer"].map(
      (id) => BRAND_ROOM_FORMATS.find((f) => f.id === id)!
    );
    const palette = BRAND_ROOM_PALETTES[0];

    const layoutSignatures = new Set<string>();
    for (const layout of BRAND_ROOM_LAYOUTS) {
      for (const format of targetFormats) {
        const svg = buildBrandRoomSvgMarkup(
          {
            eyebrow: "KEEDOHUB · ARTIST OS",
            headline: "One Creative OS for Releases, Briefs & Brand Assets That Ship Fast",
            subheadline: "Connect persistent creative DNA, studio production, and master delivery.",
            bodyCopy: "Engineered for artists and high-growth businesses shipping serious work.",
            ctaLabel: "Launch Workspace",
            layoutId: layout.id,
            categoryLabel: "Platform Awareness",
          },
          format,
          palette
        );

        assert.ok(svg.startsWith("<?xml"), `Invalid XML header for ${layout.id}/${format.id}`);
        assert.ok(svg.includes(`width="${format.width}" height="${format.height}"`), `Wrong canvas dimensions for ${format.id}`);
        assert.ok(!svg.includes("NaN"), `NaN detected in SVG for ${layout.id}/${format.id}`);
        assert.ok(!svg.includes("undefined"), `undefined detected in SVG for ${layout.id}/${format.id}`);
        assert.ok(!svg.includes("// ") && !svg.includes("KEEDOHUB //"), `Unexpected // prefix detected in SVG for ${layout.id}/${format.id}`);

        if (format.id === "ig_feed") {
          layoutSignatures.add(svg.replace(/\s+/g, " "));
        }
      }
    }

    assert.equal(
      layoutSignatures.size,
      BRAND_ROOM_LAYOUTS.length,
      "All 8 Brand Room layouts must produce visually distinct SVG geometry"
    );
  });
});
