import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import type { AddressInfo } from "node:net";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-phase2-consolidation-"));
const tempDbPath = path.join(tempDir, "phase2_consolidation_db.json");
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
process.env.KEEDOHUB_AUDIO_SIGNING_SECRET = "phase2_consolidation_secret_0123456789abcdef";
process.env.ADMIN_BOOTSTRAP_EMAIL = "ops-admin-p2c@keedohub.test";
process.env.ADMIN_BOOTSTRAP_PASSWORD = "Phase2ConsolPassword!99";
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

describe("PHASE 2 — CREATIVE DEPARTMENT & CANONICAL RELEASE CONSOLIDATION", () => {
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

  it("1. Simplifies Creative Department to 3 destinations & consolidates ReleasesView cleanly", () => {
    const creativeDeptSrc = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/workspace/CreativeDepartmentView.tsx"),
      "utf8"
    );
    assert.ok(creativeDeptSrc.includes("ReleasesView"));
    assert.ok(creativeDeptSrc.includes("PromotionDeliverablesView"));
    assert.ok(creativeDeptSrc.includes("ArtistOpportunitiesPanel"));
    const shellSrc = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/workspace/WorkspaceShell.tsx"),
      "utf8"
    );
    assert.ok(shellSrc.includes("Artist DNA"));

    for (const removed of [
      "ArtistArtworkStudio",
      "ArtistCreativeCatalogView",
      "ArtistContentEngineView",
      "ArtistGrowthHubView",
      "AssetKitsView",
    ]) {
      assert.equal(
        creativeDeptSrc.includes(removed),
        false,
        `CreativeDepartmentView must not expose ${removed}`
      );
    }

    const oppSrc = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/workspace/ArtistOpportunitiesPanel.tsx"),
      "utf8"
    );
    assert.equal(oppSrc.includes("onOpenCareerKits"), false);
    assert.equal(oppSrc.includes("Career Kits"), false);

    const releasesSrc = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/workspace/ReleasesView.tsx"),
      "utf8"
    );
    assert.equal(releasesSrc.includes("ReleaseLaunchRoom"), false, "Must not mount legacy ReleaseLaunchRoom");
    assert.equal(
      releasesSrc.includes("Release Blueprint & Per-Release Creative Direction"),
      false,
      "Customer Release Blueprint UI must be retired"
    );
    for (const section of [
      "FOCUSED RELEASE CREATIVE & ROLLOUT VIEW",
      "ReleaseCampaignKitPanel",
      "Revision Proof History",
    ]) {
      assert.ok(releasesSrc.includes(section), `ReleasesView detail should support ${section}`);
    }
    for (const retired of [
      "Links & Distribution",
      "Public Release Page & Additional Links",
      "Press & Documents",
      "Cover Artwork Production",
      "Creative Products & Release Tools",
    ]) {
      assert.equal(releasesSrc.includes(retired), false, `ReleasesView must not expose ${retired}`);
    }

    assert.equal(releasesSrc.includes("Distribution & Readiness"), false);
    assert.equal(releasesSrc.includes("Destinations & Press Kit"), false);
    assert.equal(releasesSrc.includes("ReleaseIntelligencePanel"), false);
    assert.equal(releasesSrc.includes("ReleaseDistributionReadinessPanel"), false);

    // Phase 1 underlying career/feed modules remain preserved while removed from Home sub-navigation
    const homeSrc = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/workspace/ArtistHome.tsx"),
      "utf8"
    );
    assert.equal(homeSrc.includes("Career Map"), false);
    assert.equal(homeSrc.includes("For You"), false);
    assert.ok(fs.existsSync(path.resolve(process.cwd(), "src/components/workspace/ArtistCareerJourneyView.tsx")));
    assert.ok(fs.existsSync(path.resolve(process.cwd(), "src/components/workspace/ArtistPersonalizedFeedView.tsx")));
  });

  it("2. Filters archived releases by default and includes them with ?includeArchived=true", async () => {
    const artist = await signupArtist("releases-filter@keedohub.test", "Kofi Echo");
    const wsId = artist.workspace.id;

    const r1 = await apiFetch(`/api/workspaces/${wsId}/releases`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "Active Horizons",
        artistName: "Kofi Echo",
        releaseType: "Single",
        genre: "Afrobeats",
        releaseDate: "2026-10-01",
        coverUrl: "https://cdn.example.test/active-horizons-cover.png",
        audioUrl: "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA",
      },
    });
    assert.equal(r1.status, 201);

    const r2 = await apiFetch(`/api/workspaces/${wsId}/releases`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "Archived Tape",
        artistName: "Kofi Echo",
        releaseType: "EP",
        genre: "Soul",
        releaseDate: "2025-05-12",
        coverUrl: "https://cdn.example.test/archived-tape-cover.png",
        audioUrl: "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA",
      },
    });
    assert.equal(r2.status, 201);
    const archivedId = r2.json.release.id;

    // Link a saved asset so DELETE preserves history via archiveRelease instead of hard deletion
    db.createAsset(wsId, {
      name: "Archived Tape Cover",
      category: "artwork",
      releaseId: archivedId,
      url: "https://example.com/cover.jpg",
      size: 1024,
      mimeType: "image/jpeg",
      tags: ["cover"],
    });

    const archiveRes = await apiFetch(`/api/workspaces/${wsId}/releases/${archivedId}`, {
      method: "DELETE",
      token: artist.token,
    });
    assert.equal(archiveRes.status, 200);
    assert.equal(archiveRes.json.action, "archived");

    const defaultList = await apiFetch(`/api/workspaces/${wsId}/releases`, {
      token: artist.token,
    });
    assert.equal(defaultList.status, 200);
    assert.equal(defaultList.json.releases.length, 1);
    assert.equal(defaultList.json.releases[0].title, "Active Horizons");

    const allList = await apiFetch(`/api/workspaces/${wsId}/releases?includeArchived=true`, {
      token: artist.token,
    });
    assert.equal(allList.status, 200);
    assert.equal(allList.json.releases.length, 2);
    assert.ok(allList.json.releases.some((r: any) => r.id === archivedId));
  });

  it("3. Enforces admin-only boundaries on Artwork Studio, Master Catalog, Content Engine & Staff Blueprints", async () => {
    const artist = await signupArtist("guards-p2c@keedohub.test", "Nadia Keys");
    const adminToken = await loginAdmin();
    const wsId = artist.workspace.id;

    const rel = await apiFetch(`/api/workspaces/${wsId}/releases`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "Nocturne Glass",
        artistName: "Nadia Keys",
        releaseType: "Single",
        genre: "R&B",
        releaseDate: "2026-11-20",
        coverUrl: "https://cdn.example.test/nocturne-glass-cover.png",
        audioUrl: "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA",
      },
    });
    assert.equal(rel.status, 201);
    const releaseId = rel.json.release.id;

    // Artist blocked from customer Artwork Studio endpoints
    const artOverview = await apiFetch(`/api/workspaces/${wsId}/artist-artwork/overview`, {
      token: artist.token,
    });
    assert.equal(artOverview.status, 403);
    assert.equal(artOverview.json.code, "ARTWORK_STUDIO_ADMIN_ONLY");

    // Artist blocked from customer Content Engine batch/gap endpoints
    for (const [method, url] of [
      ["GET", `/api/workspaces/${wsId}/content-gaps`],
      ["POST", `/api/workspaces/${wsId}/content-items/batch`],
      ["POST", `/api/workspaces/${wsId}/content-items/generate-opportunity-batch`],
    ] as const) {
      const blocked = await apiFetch(
        url,
        method === "GET" ? { method, token: artist.token } : { method, token: artist.token, body: {} }
      );
      assert.equal(blocked.status, 403);
      assert.equal(blocked.json.code, "CONTENT_ENGINE_ADMIN_ONLY");
    }

    // Artist blocked from Admin Studio / Admin Catalog / Staff Blueprint
    assert.equal(
      (await apiFetch("/api/admin/artwork-studio/catalog", { token: artist.token })).status,
      403
    );
    assert.equal(
      (await apiFetch("/api/admin/artwork-studio/workspaces", { token: artist.token })).status,
      403
    );
    assert.equal(
      (await apiFetch(`/api/admin/content-engine/workspaces/${wsId}/items`, { token: artist.token })).status,
      403
    );
    assert.equal(
      (
        await apiFetch(`/api/admin/releases/${releaseId}/blueprint`, {
          method: "PUT",
          token: artist.token,
          body: { blueprint: { summary: "Blocked" } },
        })
      ).status,
      403
    );

    // Admin succeeds on Master Catalog, Workspace Directory, and Staff Release Blueprint
    const catalogRes = await apiFetch("/api/admin/artwork-studio/catalog", { token: adminToken });
    assert.equal(catalogRes.status, 200);
    assert.equal(catalogRes.json.success, true);
    assert.ok(catalogRes.json.catalogTemplates.length >= 6);
    assert.ok(catalogRes.json.directions.length >= 1);

    const wsDirRes = await apiFetch("/api/admin/artwork-studio/workspaces", { token: adminToken });
    assert.equal(wsDirRes.status, 200);
    assert.ok(wsDirRes.json.workspaces.some((w: any) => w.id === wsId));

    const bpRes = await apiFetch(`/api/admin/releases/${releaseId}/blueprint`, {
      method: "PUT",
      token: adminToken,
      body: {
        blueprint: {
          summary: "Internal staff rollout plan for Nocturne Glass",
          recommendedNextAction: "Deliver teaser cuts 14 days before drop",
        },
      },
    });
    assert.equal(bpRes.status, 200);
    assert.equal(bpRes.json.releaseBlueprint.summary, "Internal staff rollout plan for Nocturne Glass");
  });

  it("4. Serves sanitized Promotion & Deliverables, stripping internalNotes & internal drafts and filtering by releaseId", async () => {
    const artist = await signupArtist("promo-deliv@keedohub.test", "Tobi Rain");
    const adminToken = await loginAdmin();
    const wsId = artist.workspace.id;

    const rA = await apiFetch(`/api/workspaces/${wsId}/releases`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "Sunrise Tape",
        artistName: "Tobi Rain",
        releaseType: "Single",
        genre: "Afro-Pop",
        releaseDate: "2026-10-10",
        coverUrl: "https://cdn.example.test/sunrise-tape-cover.png",
        audioUrl: "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA",
      },
    });
    const rB = await apiFetch(`/api/workspaces/${wsId}/releases`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "Moonlight Dub",
        artistName: "Tobi Rain",
        releaseType: "Single",
        genre: "Afro-Pop",
        releaseDate: "2026-12-01",
        coverUrl: "https://cdn.example.test/moonlight-dub-cover.png",
        audioUrl: "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA",
      },
    });
    const relAId = rA.json.release.id;
    const relBId = rB.json.release.id;

    // Seed production job with one internal-only version + one client-review version + internalNotes
    const job = db.createProductionJob(wsId, {
      requestId: "req_promo_test",
      customerName: "Tobi Rain",
      identity: "artist",
      releaseId: relAId,
      projectTitle: "Sunrise Tape Rollout Visuals",
      serviceId: "srv_cover_art",
      serviceName: "Cover & Teaser Suite",
      assignedStudio: "artwork",
      priority: "high",
      dueDate: "2026-10-05",
      status: "CLIENT_REVIEW",
      internalNotes: "SECRET_PRODUCER_NOTE_DO_NOT_LEAK",
      clientVisibleNotes: "Ready for your final artist sign-off",
      deliverables: [
        {
          id: "deliv_1",
          jobId: "pending",
          title: "Sunrise Cover Proof",
          category: "Cover Artwork",
          format: "3000x3000 PNG",
          specs: "300DPI Master",
          downloadAllowed: false,
          status: "client_review",
          currentVersionNumber: 2,
          versions: [
            {
              id: "ver_internal",
              deliverableId: "deliv_1",
              jobId: "pending",
              versionNumber: 1,
              title: "Internal AI Rough Concept",
              previewUrl: "/internal-only.png",
              fileUrl: "/internal-only.png",
              notes: "INTERNAL_SKETCH_SECRET",
              uploadedBy: "admin",
              uploadedAt: new Date().toISOString(),
              status: "internal",
              artifactOrigin: "ai_generated_draft",
            },
            {
              id: "ver_client",
              deliverableId: "deliv_1",
              jobId: "pending",
              versionNumber: 2,
              title: "Refined Master Proof v2",
              previewUrl: "/proof-v2.png",
              fileUrl: "/proof-v2.png",
              notes: "Polished typography & warm gold grain",
              uploadedBy: "producer",
              uploadedAt: new Date().toISOString(),
              status: "client_review",
              artifactOrigin: "human_refined_draft",
            },
          ],
        },
      ],
    } as any);
    assert.ok(job.id);

    // Seed internal draft content item (should be hidden) vs ready promo item for release B
    db.createContentItem(wsId, {
      title: "INTERNAL_DRAFT_DO_NOT_SHOW",
      platform: "tiktok",
      contentType: "Internal Idea",
      concept: "Secret internal brainstorming draft",
      captionHook: "Secret hook",
      scheduledDate: "2026-10-08",
      scheduledTime: "12:00",
      status: "draft",
      priority: "LOW",
      releaseId: relAId,
    });

    const promoCreate = await apiFetch(`/api/admin/content-engine/workspaces/${wsId}/items`, {
      method: "POST",
      token: adminToken,
      body: {
        title: "Moonlight Dub Pre-Save Reel Copy",
        platform: "instagram",
        contentType: "Pre-Save Announcement",
        hook: "Turn up the Midnight Dub preview",
        copy: "Tap link in bio to pre-save Moonlight Dub.",
        cta: "Pre-save now",
        releaseId: relBId,
        releaseTitle: "Moonlight Dub",
        scheduledDate: "2026-11-25",
        status: "approved",
      },
    });
    assert.equal(promoCreate.status, 201);

    // Un-scoped Evergreen Content Engine call strictly excludes release-owned items
    const nonRelPromoRes = await apiFetch(`/api/workspaces/${wsId}/promotion-deliverables`, {
      token: artist.token,
    });
    assert.equal(nonRelPromoRes.status, 200);
    assert.equal(nonRelPromoRes.json.scope, "non_release");
    assert.equal(
      nonRelPromoRes.json.items.some((i: any) => i.title === "Sunrise Cover Proof"),
      false,
      "Release-owned deliverable must be excluded from un-scoped Evergreen Content Engine"
    );
    assert.equal(
      nonRelPromoRes.json.items.some((i: any) => i.title === "Moonlight Dub Pre-Save Reel Copy"),
      false,
      "Release-owned promo copy must be excluded from un-scoped Evergreen Content Engine"
    );

    // Release-scoped calls return sanitized deliverables & never leak internal notes or drafts
    const filteredA = await apiFetch(
      `/api/workspaces/${wsId}/promotion-deliverables?releaseId=${encodeURIComponent(relAId)}`,
      { token: artist.token }
    );
    assert.equal(filteredA.status, 200);
    assert.equal(filteredA.text.includes("SECRET_PRODUCER_NOTE_DO_NOT_LEAK"), false);
    assert.equal(filteredA.text.includes("INTERNAL_DRAFT_DO_NOT_SHOW"), false);
    assert.equal(filteredA.text.includes("INTERNAL_SKETCH_SECRET"), false);
    const delivItem = filteredA.json.items.find((i: any) => i.title === "Sunrise Cover Proof");
    assert.ok(delivItem, "Should include deliverable in CLIENT_REVIEW inside owning release");
    assert.equal(delivItem.statusKey, "awaiting_review");
    assert.equal(delivItem.canReview, true);
    assert.equal(delivItem.versionNumber, 2);
    assert.equal(
      filteredA.json.items.some((i: any) => i.releaseId === relBId),
      false,
      "Release A filter must exclude Release B items"
    );

    const filteredB = await apiFetch(
      `/api/workspaces/${wsId}/promotion-deliverables?releaseId=${encodeURIComponent(relBId)}`,
      { token: artist.token }
    );
    assert.equal(filteredB.status, 200);
    const promoItem = filteredB.json.items.find((i: any) => i.title === "Moonlight Dub Pre-Save Reel Copy");
    assert.ok(promoItem, "Should include approved promo copy item inside owning release");
    assert.equal(promoItem.statusKey, "approved");
  });
});
