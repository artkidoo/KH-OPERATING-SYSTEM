import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import type { AddressInfo } from "node:net";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-master-restructure-"));
const tempDbPath = path.join(tempDir, "master_restructure_db.json");
const tempAudioDir = path.join(tempDir, "private_audio");
const tempCoverDir = path.join(tempDir, "release_covers");
const tempArtworkDir = path.join(tempDir, "artist_artwork_private");
fs.mkdirSync(tempAudioDir, { recursive: true });
fs.mkdirSync(tempCoverDir, { recursive: true });
fs.mkdirSync(tempArtworkDir, { recursive: true });

process.env.NODE_ENV = "test";
process.env.ALLOW_DEMO_MODE = "false";
process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;
process.env.KEEDOHUB_PRIVATE_AUDIO_DIR = tempAudioDir;
process.env.KEEDOHUB_COVER_DIR = tempCoverDir;
process.env.KEEDOHUB_ARTWORK_STUDIO_DIR = tempArtworkDir;
process.env.KEEDOHUB_AUDIO_SIGNING_SECRET = "master_restructure_secret_0123456789abcdef";
process.env.ADMIN_BOOTSTRAP_EMAIL = "ops-admin-mr@keedohub.test";
process.env.ADMIN_BOOTSTRAP_PASSWORD = "MasterRestructurePass!99";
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

async function resetTestDatabase() {
  if (fs.existsSync(tempDbPath)) fs.unlinkSync(tempDbPath);
  setActiveStore(new JsonStore(tempDbPath));
  await db.reloadFromActiveStore();
  resetRateLimitBuckets();
}

async function signupArtist(email: string, name: string) {
  const res = await apiFetch("/api/auth/signup", {
    method: "POST",
    body: {
      email,
      password: "ValidPassword!2026",
      fullName: name,
      identityType: "artist",
      workspaceName: `${name} Studio`,
    },
  });
  assert.equal(res.status, 201, `Signup failed: ${res.text}`);
  return {
    token: res.json.token as string,
    user: res.json.user as { id: string; email: string; fullName: string },
    workspace: res.json.workspaces[0] as { id: string; name: string },
  };
}

async function loginAdmin(email?: string, password?: string) {
  const res = await apiFetch("/api/auth/login", {
    method: "POST",
    body: {
      email: email || process.env.ADMIN_BOOTSTRAP_EMAIL,
      password: password || process.env.ADMIN_BOOTSTRAP_PASSWORD,
    },
  });
  assert.equal(res.status, 200, `Admin login failed: ${res.text}`);
  return res.json.token as string;
}

describe("MASTER ARTIST WORKSPACE RESTRUCTURE & INTEGRATION", () => {
  before(async () => {
    const persistenceMod = await import("../server/db/persistence");
    JsonStore = persistenceMod.JsonStore;
    setActiveStore = persistenceMod.setActiveStore;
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
    await db.shutdown();
    if (fs.existsSync(tempDir)) fs.rmSync(tempDir, { recursive: true, force: true });
  });

  beforeEach(async () => {
    await resetTestDatabase();
  });

  it("enforces strict release vs non-release content ownership while preserving DB records and retiring artist bulk ZIP", async () => {
    const artist = await signupArtist("owner-test@keedohub.test", "Kofi Echo");
    const wsId = artist.workspace.id;

    // Create a release
    const relRes = await apiFetch(`/api/workspaces/${wsId}/releases`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "Midnight Signal",
        releaseType: "single",
        genre: "Afrobeats",
        coverUrl: "https://cdn.example.test/midnight-signal-cover.png",
        audioUrl: "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA",
      },
    });
    assert.equal(relRes.status, 201, `Release create failed: ${relRes.text}`);
    const releaseId = relRes.json.release.id as string;

    // Seed release-owned and non-release assets directly in DB store
    db.createAsset(wsId, {
      releaseId,
      name: "Midnight Cover.png",
      title: "Midnight Cover",
      category: "cover",
      url: "https://example.com/midnight-cover.png",
      status: "approved",
      uploadedBy: artist.user.id,
      tags: [],
      metadata: { source: "release_cover" },
    } as any);

    db.createAsset(wsId, {
      name: "Release Campaign Poster.png",
      title: "Release Campaign Poster",
      category: "social",
      url: "https://example.com/campaign-poster.png",
      status: "approved",
      uploadedBy: artist.user.id,
      tags: [],
      metadata: { source: "release_campaign_kit", campaignDeliverableKey: "ig_post_1" },
    } as any);

    db.createAsset(wsId, {
      name: "Artist Press Portrait.png",
      title: "Artist Press Portrait",
      category: "photo",
      url: "https://example.com/press-portrait.png",
      status: "approved",
      uploadedBy: artist.user.id,
      tags: [],
      metadata: { source: "direct_upload" },
    } as any);
    await db.flushPersistence();

    // 1. Non-release asset scope excludes release covers & campaign kit deliverables while keeping portrait
    const nonRelAssets = await apiFetch(`/api/workspaces/${wsId}/assets?scope=non_release`, {
      token: artist.token,
    });
    assert.equal(nonRelAssets.status, 200);
    const nonRelTitles = (nonRelAssets.json.assets || []).map((a: any) => a.title);
    assert.deepEqual(nonRelTitles, ["Artist Press Portrait"]);

    // 2. Historical records are NOT deleted — scope=all still returns all 3
    const allAssets = await apiFetch(`/api/workspaces/${wsId}/assets?scope=all`, {
      token: artist.token,
    });
    assert.equal(allAssets.status, 200);
    assert.equal((allAssets.json.assets || []).length, 3);

    // 3. Non-release promotion-deliverables excludes release-owned assets, promo packs, and releases
    const egRes = await apiFetch(`/api/workspaces/${wsId}/promotion-deliverables`, {
      token: artist.token,
    });
    assert.equal(egRes.status, 200);
    assert.equal(egRes.json.scope, "non_release");
    assert.deepEqual(egRes.json.promoPacks, []);
    assert.deepEqual(egRes.json.releases, []);
    const egTitles = (egRes.json.items || []).map((i: any) => i.title);
    assert.ok(!egTitles.includes("Midnight Cover"), "Release cover must never appear in Evergreen Engine");
    assert.ok(!egTitles.includes("Release Campaign Poster"), "Campaign kit deliverable must never appear in Evergreen Engine");

    // 4. Artist bulk ZIP route is retired with 410 ZIP_BUNDLE_REMOVED
    const zipRes = await apiFetch(`/api/workspaces/${wsId}/releases/${releaseId}/promo-pack/download-all`, {
      token: artist.token,
    });
    assert.equal(zipRes.status, 410);
    assert.equal(zipRes.json.code, "ZIP_BUNDLE_REMOVED");
  });

  it("enforces two-condition Evergreen access (Admin approval + Membership tier) and prevents self-approval or support mutations", async () => {
    const artist = await signupArtist("evergreen-gate@keedohub.test", "Amara Flux");
    const adminToken = await loginAdmin();
    const wsId = artist.workspace.id;

    // Create a support user via signup and assign support systemRole directly in DB
    const supportSignup = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "support-mr@keedohub.test",
        password: "SupportPass!2026",
        fullName: "Support Agent",
        identityType: "artist",
        workspaceName: "Support Temp",
      },
    });
    assert.equal(supportSignup.status, 201);
    const supportUser = db.getUserByEmail("support-mr@keedohub.test");
    assert.ok(supportUser);
    (supportUser as any).systemRole = "support";
    await db.flushPersistence();
    const supportToken = await loginAdmin("support-mr@keedohub.test", "SupportPass!2026");

    // Inspect default catalog for unapproved workspace
    const catLocked = await apiFetch(`/api/workspaces/${wsId}/creative-catalog`, {
      token: artist.token,
    });
    assert.equal(catLocked.status, 200);
    assert.equal(catLocked.json.evergreenAccess?.engineApproved, false);
    const productsLocked = catLocked.json.products as any[];
    assert.equal(productsLocked.length, 8, "Canonical 8 evergreen products preserved");
    assert.ok(
      productsLocked.every((p) => p.accessState === "locked_admin_approval" && p.adminApproved === false),
      "Unapproved artist must see all Evergreen products locked pending Admin approval"
    );

    const freeProd = productsLocked.find((p) => p.tierAccess === "free") || productsLocked[0];
    const proProd = productsLocked.find((p) => p.tierAccess === "pro") || productsLocked[1];

    // Artist cannot open locked product or bypass via studio/creative request endpoints
    const openLocked = await apiFetch(`/api/workspaces/${wsId}/evergreen/${freeProd.id}/open`, {
      method: "POST",
      token: artist.token,
    });
    assert.equal(openLocked.status, 403);
    assert.equal(openLocked.json.code, "EVERGREEN_APPROVAL_REQUIRED");

    const reqLocked1 = await apiFetch(`/api/workspaces/${wsId}/creative-requests`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "Bypass Test 1",
        serviceName: freeProd.serviceName,
        requestType: freeProd.requestType,
        briefDetails: "Attempting to request a locked Evergreen product before admin approval.",
        metadata: { evergreenEngine: true, catalogProductId: freeProd.id },
      },
    });
    assert.equal(reqLocked1.status, 403, `Expected 403 EVERGREEN_APPROVAL_REQUIRED, got ${reqLocked1.status}: ${reqLocked1.text}`);
    assert.equal(reqLocked1.json.code, "EVERGREEN_APPROVAL_REQUIRED");

    // Artist cannot self-approve via workspace settings PATCH/PUT
    await apiFetch(`/api/workspaces/${wsId}`, {
      method: "PUT",
      token: artist.token,
      body: {
        name: artist.workspace.name,
        settings: { evergreenAccess: { engineApproved: true, approvedProductIds: [freeProd.id] } },
      },
    });
    const stillLocked = await apiFetch(`/api/workspaces/${wsId}/evergreen/${freeProd.id}/open`, {
      method: "POST",
      token: artist.token,
    });
    assert.equal(stillLocked.status, 403, "Artist self-approval via workspace settings must be ignored");

    // Support role cannot mutate Evergreen access approvals
    const supportAttempt = await apiFetch(
      `/api/admin/artwork-studio/workspaces/${wsId}/evergreen-access`,
      {
        method: "PUT",
        token: supportToken,
        body: { engineApproved: true },
      }
    );
    assert.equal(supportAttempt.status, 403);

    // Admin hides one product -> hidden from artist and returns 404 on direct open
    const hideRes = await apiFetch(`/api/admin/artwork-studio/catalog/${freeProd.id}`, {
      method: "PUT",
      token: adminToken,
      body: { published: false },
    });
    assert.equal(hideRes.status, 200);
    const catAfterHide = await apiFetch(`/api/workspaces/${wsId}/creative-catalog`, {
      token: artist.token,
    });
    assert.ok(!(catAfterHide.json.products || []).some((p: any) => p.id === freeProd.id));
    const openHidden = await apiFetch(`/api/workspaces/${wsId}/evergreen/${freeProd.id}/open`, {
      method: "POST",
      token: artist.token,
    });
    assert.equal(openHidden.status, 404);
    assert.equal(openHidden.json.code, "CONTENT_STUDIO_PRODUCT_UNAVAILABLE");

    // Re-publish free product & ensure it's free tier
    await apiFetch(`/api/admin/artwork-studio/catalog/${freeProd.id}`, {
      method: "PUT",
      token: adminToken,
      body: { published: true, tierAccess: "free" },
    });
    await apiFetch(`/api/admin/artwork-studio/catalog/${proProd.id}`, {
      method: "PUT",
      token: adminToken,
      body: { published: true, tierAccess: "pro" },
    });

    // Full Admin approves engine for workspace (still on FREE tier)
    const approveRes = await apiFetch(
      `/api/admin/artwork-studio/workspaces/${wsId}/evergreen-access`,
      {
        method: "PUT",
        token: adminToken,
        body: { engineApproved: true },
      }
    );
    assert.equal(approveRes.status, 200);
    assert.equal(approveRes.json.evergreenAccess.engineApproved, true);

    // Free artist: free item is available, pro item requires upgrade
    const openFreeOk = await apiFetch(`/api/workspaces/${wsId}/evergreen/${freeProd.id}/open`, {
      method: "POST",
      token: artist.token,
    });
    assert.equal(openFreeOk.status, 200);

    const openProBlocked = await apiFetch(`/api/workspaces/${wsId}/evergreen/${proProd.id}/open`, {
      method: "POST",
      token: artist.token,
    });
    assert.equal(openProBlocked.status, 403);
    assert.equal(openProBlocked.json.code, "MEMBERSHIP_UPGRADE_REQUIRED");

    // Upgrade workspace to PRO via canonical admin billing override endpoint
    const upgradeRes = await apiFetch(`/api/admin/workspaces/${wsId}/membership`, {
      method: "POST",
      token: adminToken,
      body: { tier: "pro", reason: "Integration test Pro membership upgrade" },
    });
    assert.equal(upgradeRes.status, 200, `Membership upgrade failed: ${upgradeRes.text}`);

    const openProOk = await apiFetch(`/api/workspaces/${wsId}/evergreen/${proProd.id}/open`, {
      method: "POST",
      token: artist.token,
    });
    assert.equal(openProOk.status, 200);

    // Admin revokes just that single product -> blocked again despite engineApproved + pro tier
    const revokeOne = await apiFetch(
      `/api/admin/artwork-studio/workspaces/${wsId}/evergreen-access`,
      {
        method: "PUT",
        token: adminToken,
        body: { revokedProductIds: [proProd.id] },
      }
    );
    assert.equal(revokeOne.status, 200);

    const openRevoked = await apiFetch(`/api/workspaces/${wsId}/evergreen/${proProd.id}/open`, {
      method: "POST",
      token: artist.token,
    });
    assert.equal(openRevoked.status, 403);
    assert.equal(openRevoked.json.code, "EVERGREEN_APPROVAL_REQUIRED");
  });
});
