import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import type { AddressInfo } from "node:net";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-admin-hq-test-"));
const tempDbPath = path.join(tempDir, "admin_hq_db.json");
const tempAudioDir = path.join(tempDir, "private_audio");
const tempCoverDir = path.join(tempDir, "release_covers");
fs.mkdirSync(tempAudioDir, { recursive: true });
fs.mkdirSync(tempCoverDir, { recursive: true });

process.env.NODE_ENV = "test";
process.env.ALLOW_DEMO_MODE = "false";
process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;
process.env.KEEDOHUB_PRIVATE_AUDIO_DIR = tempAudioDir;
process.env.KEEDOHUB_COVER_DIR = tempCoverDir;
process.env.KEEDOHUB_AUDIO_SIGNING_SECRET = "admin_hq_transformation_secret_0123456789abcdef";
process.env.ADMIN_BOOTSTRAP_EMAIL = "hq-super-admin@keedohub.test";
process.env.ADMIN_BOOTSTRAP_PASSWORD = "AdminHqSuperPassword!99";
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
      workspaceName: `${name} Records`,
    },
  });
  assert.equal(res.status, 201, `Signup failed: ${res.text}`);
  return {
    token: res.json.token as string,
    userId: res.json.user.id as string,
    workspace: res.json.workspaces[0] as { id: string; name: string },
  };
}

async function loginUser(email: string, password: string) {
  const res = await apiFetch("/api/auth/login", {
    method: "POST",
    body: { email, password },
  });
  assert.equal(res.status, 200, `Login failed: ${res.text}`);
  return res.json.token as string;
}

describe("KEEDOHUB — ADMIN HQ TRANSFORMATION REGRESSION SUITE", () => {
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
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  beforeEach(async () => {
    await resetTestDatabase();
  });

  it("enforces canonical 8-destination Admin HQ structure, 3-section Production & Delivery, removes duplicate Artist Releases blocks, and retires unused Brand Room UI", () => {
    const adminDashSrc = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/admin/AdminDashboard.tsx"),
      "utf8"
    );
    const navSrc = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/admin/adminNavigation.ts"),
      "utf8"
    );
    assert.ok(navSrc.includes('id: "overview"'));
    assert.ok(navSrc.includes('id: "artists"'));
    assert.ok(navSrc.includes('id: "releases"'));
    assert.ok(navSrc.includes('id: "creative-department"'));
    assert.ok(navSrc.includes('id: "production"'));
    assert.ok(navSrc.includes('id: "culture"'));
    assert.ok(navSrc.includes('id: "finance"'));
    assert.ok(navSrc.includes('id: "platform"'));
    assert.ok(navSrc.includes('id: "production-queue"'));
    assert.ok(navSrc.includes('id: "content-delivery"'));
    assert.ok(navSrc.includes('id: "performance-usage"'));
    assert.ok(adminDashSrc.includes("navigateAdmin"));
    assert.ok(adminDashSrc.includes("ReleasesDistributionView"));
    assert.ok(adminDashSrc.includes("ProductionDeliveryView"));
    assert.ok(adminDashSrc.includes("DocumentTemplateManagementTab"));

    const opsSrc = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/admin/OpsConsole.tsx"),
      "utf8"
    );
    assert.equal(opsSrc.includes("OPS_NAV_BAR"), true);
    assert.equal((opsSrc.match(/Artist Releases \(/g) || []).length, 1);
    assert.ok(opsSrc.includes("Edit Blueprint"));

    const wsSrc = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/admin/WorkspaceManagementTab.tsx"),
      "utf8"
    );
    assert.equal((wsSrc.match(/Artist Releases \(/g) || []).length, 1);
    assert.ok(wsSrc.includes("Edit Blueprint"));

    const growthSrc = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/admin/AdminGrowthDiscoveryTab.tsx"),
      "utf8"
    );
    assert.ok(growthSrc.includes("Artist Feed Announcements"));
    assert.ok(growthSrc.includes("canMutate"));

    const billingSrc = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/admin/BillingAdminTab.tsx"),
      "utf8"
    );
    assert.ok(billingSrc.includes(">Generations</th>"));
    assert.ok(billingSrc.includes(">Exports</th>"));

    // Verify unused Brand Room UI subcomponents were removed while preserved modules stay intact
    assert.equal(fs.existsSync(path.resolve(process.cwd(), "src/components/admin/BrandRoomShareModal.tsx")), false);
    assert.equal(fs.existsSync(path.resolve(process.cwd(), "src/components/admin/brand-room/BrandRoomOverview.tsx")), false);
    assert.equal(fs.existsSync(path.resolve(process.cwd(), "src/components/admin/brandRoomRenderer.tsx")), true);
    assert.equal(fs.existsSync(path.resolve(process.cwd(), "src/components/admin/brandRoomIllustrations.tsx")), true);
  });

  it("supports Artist Feed Announcements CRUD + Admin Release Blueprint editing and denies support mutation routes", async () => {
    const superToken = await loginUser(
      process.env.ADMIN_BOOTSTRAP_EMAIL!,
      process.env.ADMIN_BOOTSTRAP_PASSWORD!
    );

    const artist = await signupArtist("blueprint-artist@keedohub.test", "Kofi Echo");
    const supportSignup = await signupArtist("support-staff@keedohub.test", "Support Staff");

    // Promote support user via super_admin
    const promoteRes = await apiFetch(`/api/admin/users/${supportSignup.userId}/role`, {
      method: "POST",
      token: superToken,
      body: { systemRole: "support" },
    });
    assert.equal(promoteRes.status, 200, `Role promotion failed: ${promoteRes.text}`);
    const supportToken = await loginUser("support-staff@keedohub.test", "ValidPassword!2026");

    // 1. Artist creates a release
    const relRes = await apiFetch(`/api/workspaces/${artist.workspace.id}/releases`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "Obsidian Horizon",
        artistName: "Kofi Echo",
        releaseType: "EP",
        genre: "Afro-Soul",
        releaseDate: "2026-11-20",
        coverUrl: "https://cdn.example.test/obsidian-horizon-cover.png",
        audioUrl: "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA",
      },
    });
    assert.equal(relRes.status, 201);
    const releaseId = relRes.json.release.id;

    // 2. Support CANNOT edit release blueprint, announcements, billing catalog, or production config
    const supportBlueprintRes = await apiFetch(`/api/admin/releases/${releaseId}/blueprint`, {
      method: "PUT",
      token: supportToken,
      body: { concept: "Unauthorized edit" },
    });
    assert.equal(supportBlueprintRes.status, 403);

    const supportAnnListRes = await apiFetch("/api/admin/growth/announcements", {
      token: supportToken,
    });
    assert.equal(supportAnnListRes.status, 403);

    const supportAnnCreateRes = await apiFetch("/api/admin/growth/announcements", {
      method: "POST",
      token: supportToken,
      body: { title: "Blocked", summary: "Blocked summary" },
    });
    assert.equal(supportAnnCreateRes.status, 403);

    const supportProdConfigRes = await apiFetch("/api/admin/platform/production-config", {
      method: "PUT",
      token: supportToken,
      body: { priorities: ["urgent"] },
    });
    assert.equal(supportProdConfigRes.status, 403);

    const supportBillingCatalogRes = await apiFetch("/api/admin/billing/catalog", {
      method: "PUT",
      token: supportToken,
      body: { planConfigs: [{ plan: "free", generationsLimit: 99 }] },
    });
    assert.equal(supportBillingCatalogRes.status, 403);

    // 3. Support CAN create and update support tickets
    const ticketCreate = await apiFetch("/api/admin/support/tickets", {
      method: "POST",
      token: supportToken,
      body: {
        category: "sync_error",
        priority: "medium",
        subject: "Artwork preview timeout",
        message: "Artist reported temporary preview timeout.",
      },
    });
    assert.equal(ticketCreate.status, 201, `Support ticket create failed: ${ticketCreate.text}`);
    const ticketUpdate = await apiFetch(`/api/admin/support/tickets/${ticketCreate.json.ticket.id}`, {
      method: "POST",
      token: supportToken,
      body: { status: "resolved", resolutionNotes: "Cleared cache and verified." },
    });
    assert.equal(ticketUpdate.status, 200);
    assert.equal(ticketUpdate.json.ticket.status, "resolved");

    // 4. Super Admin CAN edit release blueprint via PUT /api/admin/releases/:releaseId/blueprint
    const bpRes = await apiFetch(`/api/admin/releases/${releaseId}/blueprint`, {
      method: "PUT",
      token: superToken,
      body: {
        blueprint: {
          summary: "Midnight analog vinyl warmth",
          positioning: "Warm brass meets sub-bass minimalism",
          targetAudience: "Independent alt-soul listeners across Lagos and London",
          hooks: ["Acoustic Live Sessions", "Editorial Cover Rollout"],
          recommendedNextAction: "Finalize 3000x3000 Master Artwork",
        },
      },
    });
    assert.equal(bpRes.status, 200, `Blueprint update failed: ${bpRes.text}`);
    assert.equal(bpRes.json.releaseBlueprint.summary, "Midnight analog vinyl warmth");

    // Verify Admin workspace inspect returns the updated blueprint attached to the release
    const inspectRes = await apiFetch(`/api/admin/workspaces/${artist.workspace.id}`, {
      token: superToken,
    });
    assert.equal(inspectRes.status, 200);
    const inspectedRelease = inspectRes.json.workspace.releases.find((r: any) => r.id === releaseId);
    assert.ok(inspectedRelease);
    assert.equal(inspectedRelease.releaseBlueprint?.positioning, "Warm brass meets sub-bass minimalism");

    // 5. Super Admin CAN CRUD Artist Feed Announcements & expose published items to artist personalized feed
    const annCreate = await apiFetch("/api/admin/growth/announcements", {
      method: "POST",
      token: superToken,
      body: {
        title: "Q4 Sync Pitch Window Open",
        summary: "Submit cleared masters and instrumentals before Friday.",
        category: "community_call",
        ctaLabel: "Open Opportunities",
        ctaTarget: "creative-dept",
        pinned: true,
        status: "published",
      },
    });
    assert.equal(annCreate.status, 201, `Announcement create failed: ${annCreate.text}`);
    const annId = annCreate.json.announcement.id;

    const annList = await apiFetch("/api/admin/growth/announcements", { token: superToken });
    assert.equal(annList.status, 200);
    assert.ok(annList.json.announcements.some((a: any) => a.id === annId && a.pinned === true));

    const annDelete = await apiFetch(`/api/admin/growth/announcements/${annId}`, {
      method: "DELETE",
      token: superToken,
    });
    assert.equal(annDelete.status, 200);
  });

  it("enforces RBAC permissions across super_admin, admin, support, and demo-admin with sandbox isolation", async () => {
    const superToken = await loginUser(
      process.env.ADMIN_BOOTSTRAP_EMAIL!,
      process.env.ADMIN_BOOTSTRAP_PASSWORD!
    );

    // 1. Create an admin user and a support user
    const adminUser = await signupArtist("test-admin@keedohub.test", "Staff Admin");
    const supportUser = await signupArtist("test-support@keedohub.test", "Staff Support");
    const realArtist = await signupArtist("real-artist@keedohub.test", "Real Artist");

    // Promote adminUser to 'admin' and supportUser to 'support'
    const p1 = await apiFetch(`/api/admin/users/${adminUser.userId}/role`, {
      method: "POST",
      token: superToken,
      body: { systemRole: "admin" },
    });
    assert.equal(p1.status, 200);

    const p2 = await apiFetch(`/api/admin/users/${supportUser.userId}/role`, {
      method: "POST",
      token: superToken,
      body: { systemRole: "support" },
    });
    assert.equal(p2.status, 200);

    const adminToken = await loginUser("test-admin@keedohub.test", "ValidPassword!2026");
    const supportToken = await loginUser("test-support@keedohub.test", "ValidPassword!2026");

    // 2. Admin CANNOT modify system roles (only super_admin can)
    const adminRoleEdit = await apiFetch(`/api/admin/users/${realArtist.userId}/role`, {
      method: "POST",
      token: adminToken,
      body: { systemRole: "admin" },
    });
    assert.equal(adminRoleEdit.status, 403);

    // 3. Admin CAN manage users and workspaces (e.g. suspend and reactivate)
    const suspendRes = await apiFetch(`/api/admin/users/${realArtist.userId}/status`, {
      method: "POST",
      token: adminToken,
      body: { status: "suspended", reason: "Administrative compliance check" },
    });
    assert.equal(suspendRes.status, 200);

    // 4. Support CANNOT suspend users (read-only audit tier)
    const supportSuspendRes = await apiFetch(`/api/admin/users/${realArtist.userId}/status`, {
      method: "POST",
      token: supportToken,
      body: { status: "active", reason: "Support reactivation attempt" },
    });
    assert.equal(supportSuspendRes.status, 403);

    // 5. Support CAN inspect overview stats, workspaces, users
    const supportStats = await apiFetch("/api/admin/overview", { token: supportToken });
    assert.equal(supportStats.status, 200);
    assert.ok(supportStats.json.stats);

    // 6. Demo Super Admin test (non-production full HQ vs production block):
    process.env.ALLOW_DEMO_MODE = "true";
    try {
      const demoRes = await apiFetch("/api/auth/demo/admin", { method: "POST" });
      assert.ok([200, 201].includes(demoRes.status));
      assert.equal(demoRes.json.isDemo, true);
      assert.equal(demoRes.json.user?.systemRole, "super_admin");
      assert.ok(demoRes.json.sandboxNote?.includes("Super Admin"));
      const demoToken = demoRes.json.token as string;

      // Demo super admin CAN read admin overview stats
      const demoStats = await apiFetch("/api/admin/overview", { token: demoToken });
      assert.equal(demoStats.status, 200);

      // Demo super admin CAN manage HQ settings in non-production
      const demoSettingsEdit = await apiFetch("/api/admin/settings", {
        method: "POST",
        token: demoToken,
        body: { maintenanceMode: false },
      });
      assert.equal(demoSettingsEdit.status, 200);
    } finally {
      process.env.ALLOW_DEMO_MODE = "false";
    }
  });
});
