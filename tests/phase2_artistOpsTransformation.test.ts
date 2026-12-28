import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { workspaceNavFor } from "../src/utils/navigation";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-phase2-test-"));
const tempDbPath = path.join(tempDir, "phase2_db.json");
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
process.env.KEEDOHUB_AUDIO_SIGNING_SECRET = "phase2_artist_ops_secret_0123456789abcdef";
process.env.ADMIN_BOOTSTRAP_EMAIL = "ops-admin-p2@keedohub.test";
process.env.ADMIN_BOOTSTRAP_PASSWORD = "Phase2SuperPassword!99";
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
    workspace: res.json.workspaces[0] as { id: string; name: string },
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
  assert.equal(res.status, 200, `Admin login failed: ${res.text}`);
  return res.json.token as string;
}

describe("KEEDOHUB PHASE 2 — ARTIST PRODUCT & OPERATIONS TRANSFORMATION", () => {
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

  it("enforces 5-destination workspace navigation and retires Brand Room & legacy Brand UI surfaces", () => {
    const navKeys = workspaceNavFor().map((n) => n.key);
    assert.deepEqual(navKeys, ["home", "creative-department", "my-work", "artist-dna", "membership"]);

    const shellSrc = fs.readFileSync(path.resolve(process.cwd(), "src/components/workspace/WorkspaceShell.tsx"), "utf8");
    assert.equal(shellSrc.includes("BrandGuardNotice"), false);
    assert.equal(shellSrc.includes("handleBrandRequest"), false);

    const adminDashSrc = fs.readFileSync(path.resolve(process.cwd(), "src/components/admin/AdminDashboard.tsx"), "utf8");
    assert.equal(adminDashSrc.includes("<BrandRoomTab"), false);
    assert.equal(adminDashSrc.includes('label: "Brand Room Studio"'), false);

    const overviewSrc = fs.readFileSync(path.resolve(process.cwd(), "src/components/admin/AdminOverviewTab.tsx"), "utf8");
    assert.equal(overviewSrc.includes("Brand Room Studio"), false);

    const kitsSrc = fs.readFileSync(path.resolve(process.cwd(), "src/components/workspace/AssetKitsView.tsx"), "utf8");
    assert.equal(kitsSrc.includes("primaryGenre"), false);
    assert.equal(kitsSrc.includes("bannerUrl"), false);

    const creativeDeptSrc = fs.readFileSync(path.resolve(process.cwd(), "src/components/workspace/CreativeDepartmentView.tsx"), "utf8");
    assert.ok(creativeDeptSrc.includes("ReleasesView"));
    assert.ok(creativeDeptSrc.includes("ArtistContentStudioView"));
    assert.ok(creativeDeptSrc.includes("DocumentsHub"));
    assert.ok(creativeDeptSrc.includes("ArtistOpportunitiesPanel"));
    assert.equal(creativeDeptSrc.includes("ArtistCreativeCatalogView"), false);
    assert.equal(creativeDeptSrc.includes("ArtistContentEngineView"), false);
    assert.equal(creativeDeptSrc.includes("ArtistArtworkStudio"), false);
  });

  it("keeps Artist DNA baseline intact while saving distinct release-level visualDirectionOverride", async () => {
    const artist = await signupArtist("dna-continuity@keedohub.test", "Kofi Wave");

    const dnaUpdate = await apiFetch(`/api/workspaces/${artist.workspace.id}/artist-dna`, {
      method: "PUT",
      token: artist.token,
      body: {
        artistName: "Kofi Wave",
        genre: "Alt-R&B",
        bio: "Independent Lagos-born vocalist blending nocturnal synths and acoustic percussion.",
        preferences: {
          creativeDirection: {
            visualMood: "Warm film grain with amber highlights",
            preferredImagery: "Analog studio portraits",
            typographyCharacter: "Editorial Serif Display",
          },
          preferredReleaseStyle: "EP",
          allowPerReleaseVisualOverride: true,
        },
      },
    });
    assert.equal(dnaUpdate.status, 200);

    const relRes = await apiFetch(`/api/workspaces/${artist.workspace.id}/releases`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "Midnight Harmattan",
        artistName: "Kofi Wave",
        releaseType: "Single",
        genre: "Alt-R&B",
        releaseDate: "2026-10-15",
        coverUrl: "https://cdn.example.com/harmattan-cover.png",
        audioUrl: "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA",
        visualDirectionOverride: {
          visualMood: "Monochrome rainwashed neon",
          preferredImagery: "Architectural silhouettes",
          typographyCharacter: "Condensed Grotesk",
        },
      },
    });
    assert.equal(relRes.status, 201, `Release create failed: ${relRes.text}`);

    const relPut = await apiFetch(`/api/workspaces/${artist.workspace.id}/releases/${relRes.json.release.id}`, {
      method: "PUT",
      token: artist.token,
      body: {
        visualDirectionOverride: {
          visualMood: "Monochrome rainwashed neon",
          preferredImagery: "Architectural silhouettes",
          typographyCharacter: "Condensed Grotesk",
        },
      },
    });
    assert.equal(relPut.status, 200, `Release update failed: ${relPut.text}`);
    assert.equal(relPut.json.release.visualDirectionOverride.visualMood, "Monochrome rainwashed neon");

    const dnaVerify = await apiFetch(`/api/workspaces/${artist.workspace.id}/artist-dna`, {
      token: artist.token,
    });
    assert.equal(dnaVerify.status, 200);
    assert.equal(dnaVerify.json.artistDNA.preferences.creativeDirection.visualMood, "Warm film grain with amber highlights");
  });

  it("restricts Content Engine planning/batching to Admin while serving prepared promos safely", async () => {
    const artist = await signupArtist("content-engine@keedohub.test", "Temson");
    const adminToken = await loginAdmin();

    const relRes = await apiFetch(`/api/workspaces/${artist.workspace.id}/releases`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "Solar Echoes",
        artistName: "Temson",
        releaseType: "Single",
        genre: "Afro-Fusion",
        releaseDate: "2026-11-02",
        coverUrl: "https://cdn.example.com/solar-echoes-cover.png",
        audioUrl: "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA",
      },
    });
    assert.equal(relRes.status, 201);
    const releaseId = relRes.json.release.id;

    // Customer-side internal Content Engine endpoints are blocked for artists
    const artistGapsBlocked = await apiFetch(`/api/workspaces/${artist.workspace.id}/content-gaps`, {
      token: artist.token,
    });
    assert.equal(artistGapsBlocked.status, 403);
    assert.equal(artistGapsBlocked.json.code, "CONTENT_ENGINE_ADMIN_ONLY");

    const artistGenBlocked = await apiFetch(
      `/api/workspaces/${artist.workspace.id}/content-items/generate-opportunity-batch`,
      {
        method: "POST",
        token: artist.token,
        body: { releaseId, stage: "pre-release", platform: "tiktok", count: 2 },
      }
    );
    assert.equal(artistGenBlocked.status, 403);
    assert.equal(artistGenBlocked.json.code, "CONTENT_ENGINE_ADMIN_ONLY");

    // Admin prepares release-linked promo item via internal Content Engine
    const createItem = await apiFetch(
      `/api/admin/content-engine/workspaces/${artist.workspace.id}/items`,
      {
        method: "POST",
        token: adminToken,
        body: {
          title: "Chorus Hook Studio Teaser",
          platform: "instagram",
          contentType: "Pre-Save Momentum",
          contentPillar: "Studio & Process",
          hook: "How we layered the live kora over 808s",
          copy: "Drop 'SOLAR' below for pre-save access.",
          soundSnippet: "0:44 Chorus Hook",
          releaseId,
          releaseTitle: "Solar Echoes",
          scheduledDate: "2026-10-25",
          status: "ready",
        },
      }
    );
    assert.equal(createItem.status, 201, `Admin content create failed: ${createItem.text}`);
    const itemId = createItem.json.contentItem.id;

    const gapsRes = await apiFetch(
      `/api/admin/content-engine/workspaces/${artist.workspace.id}/content-gaps`,
      { token: adminToken }
    );
    assert.equal(gapsRes.status, 200);
    assert.ok(gapsRes.json.summary.totalContent >= 1);

    const updateRes = await apiFetch(
      `/api/admin/content-engine/workspaces/${artist.workspace.id}/items/${itemId}`,
      {
        method: "PUT",
        token: adminToken,
        body: { status: "approved" },
      }
    );
    assert.equal(updateRes.status, 200);
    assert.equal(updateRes.json.contentItem.status, "approved");

    // Artist release-linked item must NOT leak into non-release Evergreen feed, but MUST appear under its owning releaseId
    const promoRes = await apiFetch(
      `/api/workspaces/${artist.workspace.id}/promotion-deliverables`,
      { token: artist.token }
    );
    assert.equal(promoRes.status, 200);
    assert.equal(
      promoRes.json.items.some((i: any) => i.title === "Chorus Hook Studio Teaser"),
      false,
      "Release-linked item must remain scoped to its owning release"
    );

    const relScopedPromoRes = await apiFetch(
      `/api/workspaces/${artist.workspace.id}/promotion-deliverables?releaseId=${encodeURIComponent(releaseId)}`,
      { token: artist.token }
    );
    assert.equal(relScopedPromoRes.status, 200);
    assert.ok(relScopedPromoRes.json.items.some((i: any) => i.title === "Chorus Hook Studio Teaser"));

    // Non-release Evergreen item created by Admin IS delivered to non-release Promotion & Deliverables
    const evergreenItem = await apiFetch(
      `/api/admin/content-engine/workspaces/${artist.workspace.id}/items`,
      {
        method: "POST",
        token: adminToken,
        body: {
          title: "Evergreen Studio Series Teaser",
          platform: "instagram",
          contentType: "Behind the Scenes",
          contentPillar: "Studio & Process",
          hook: "Inside the analog vocal chain",
          copy: "Save this for your next session.",
          scheduledDate: "2026-11-02",
          status: "approved",
        },
      }
    );
    assert.equal(evergreenItem.status, 201, `Admin evergreen item failed: ${evergreenItem.text}`);
    const egAfter = await apiFetch(
      `/api/workspaces/${artist.workspace.id}/promotion-deliverables`,
      { token: artist.token }
    );
    assert.equal(egAfter.status, 200);
    assert.ok(egAfter.json.items.some((i: any) => i.title === "Evergreen Studio Series Teaser"));
  });

  it("returns artist opportunities radar cleanly and protects Admin workspace inspection with releases & DNA", async () => {
    const artist = await signupArtist("ops-inspect@keedohub.test", "Amara Sol");
    const adminToken = await loginAdmin();

    const oppRes = await apiFetch("/api/public/culture/radar?category=opportunity&track=artist");
    assert.equal(oppRes.status, 200);
    assert.equal(oppRes.json.success, true);
    assert.ok(Array.isArray(oppRes.json.items));

    const relRes = await apiFetch(`/api/workspaces/${artist.workspace.id}/releases`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "Velvet Dawn",
        artistName: "Amara Sol",
        releaseType: "EP",
        genre: "Soul",
        releaseDate: "2026-12-01",
        coverUrl: "https://cdn.example.com/velvet-dawn-cover.png",
        audioUrl: "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA",
      },
    });
    assert.equal(relRes.status, 201, relRes.text);

    const reqRes = await apiFetch(`/api/workspaces/${artist.workspace.id}/creative-requests`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "Velvet Dawn Cover Brief",
        requestType: "single_artwork",
        serviceName: "Cover Artwork",
        releaseId: relRes.json.release.id,
        briefDetails: "3000x3000 velvet dawn mood",
      },
    });
    assert.equal(reqRes.status, 201);

    // Non-admin blocked from Admin workspace inspection
    const forbiddenInspect = await apiFetch(`/api/admin/workspaces/${artist.workspace.id}`, {
      token: artist.token,
    });
    assert.equal(forbiddenInspect.status, 403);

    // Admin receives full artist inspection including releases and requests
    const adminInspect = await apiFetch(`/api/admin/workspaces/${artist.workspace.id}`, {
      token: adminToken,
    });
    assert.equal(adminInspect.status, 200);
    assert.ok(Array.isArray(adminInspect.json.workspace.releases));
    assert.equal(adminInspect.json.workspace.releases.length, 1);
    assert.equal(adminInspect.json.workspace.releases[0].title, "Velvet Dawn");
    assert.equal(adminInspect.json.workspace.counts.releases, 1);
    assert.ok(adminInspect.json.workspace.requests.length >= 1);
  });
});
