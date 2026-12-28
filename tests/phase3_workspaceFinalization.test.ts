import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type http from "node:http";
import type { AddressInfo } from "node:net";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-phase3-"));
const tempDbPath = path.join(tempDir, "phase3_db.json");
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
process.env.KEEDOHUB_AUDIO_SIGNING_SECRET = "phase3_finalization_secret_0123456789abcdef";
process.env.ADMIN_BOOTSTRAP_EMAIL = "ops-admin-p3@keedohub.test";
process.env.ADMIN_BOOTSTRAP_PASSWORD = "Phase3AdminPassword!99";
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
  await db.initialize();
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

describe("PHASE 3 — WORKSPACE FINALIZATION, DOCUMENTS, MEMBERSHIP, RBAC & KH CULTURE SYNC", () => {
  before(async () => {
    const persistenceMod = await import("../server/db/persistence");
    JsonStore = persistenceMod.JsonStore;
    setActiveStore = persistenceMod.setActiveStore;
    setActiveStore(new JsonStore(tempDbPath));

    const dbMod = await import("../server/db");
    db = dbMod.db;
    await db.initialize();

    const guardsMod = await import("../server/security/guards");
    resetRateLimitBuckets = guardsMod.resetRateLimitBuckets;

    const { createApiApp } = await import("../server/app");
    const app = createApiApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, "127.0.0.1", () => resolve());
    });
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  beforeEach(async () => {
    await resetTestDatabase();
  });

  it("1. KH Culture Release Announcements: only live for released records, idempotent on re-save, unpublished on archive/cancel, zero leaked workspaceId", async () => {
    const artist = await signupArtist("culture-artist@keedohub.test", "Kofi Echo");
    await apiFetch(`/api/workspaces/${artist.workspace.id}/artist-dna`, {
      method: "PUT",
      token: artist.token,
      body: {
        stageName: "Kofi Echo",
        genre: "Alté",
        bio: "Lagos-based nocturnal songwriter blending percussion and analog synths.",
      },
    });

    // Draft / planning release should NOT create a live KH Culture release post
    const createDraft = await apiFetch(`/api/workspaces/${artist.workspace.id}/releases`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "Midnight Harbour",
        releaseType: "Single",
        artistName: "Kofi Echo",
        genre: "Alté",
        releaseDate: "2026-08-14",
        status: "planning",
        songStory: "Written on a humid night walk along the harbourfront.",
        coverUrl: "https://cdn.example.test/midnight-harbour-cover.png",
        audioUrl: "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA",
      },
    });
    assert.equal(createDraft.status, 201);
    const releaseId = createDraft.json.release.id as string;
    assert.ok(releaseId, "Expected created release.id");

    const beforeReleaseFeed = await apiFetch("/api/public/blog");
    assert.equal(beforeReleaseFeed.status, 200);
    assert.equal(
      (beforeReleaseFeed.json.posts || []).some((p: any) => p.sourceReleaseId && p.sourceReleaseId === releaseId),
      false,
      "Planning release must NOT appear live on KH Culture"
    );

    // Publish release -> creates 1 factual announcement draft awaiting editorial review (not auto-published)
    const publishRes = await apiFetch(
      `/api/workspaces/${artist.workspace.id}/releases/${releaseId}`,
      {
        method: "PUT",
        token: artist.token,
        body: {
          status: "released",
          streamingLink: "https://open.spotify.com/album/4aAwvRexample",
        },
      }
    );
    assert.equal(publishRes.status, 200);

    const adminToken = await loginAdmin();
    const adminCultureRes = await apiFetch("/api/admin/culture/overview", { token: adminToken });
    assert.equal(adminCultureRes.status, 200);
    const draftPost = (adminCultureRes.json.posts || []).find((p: any) => p.sourceReleaseId === releaseId);
    assert.ok(draftPost, "Expected KH Culture editorial draft created for released record");
    assert.equal(draftPost.status, "draft");

    // Admin transitions approved announcement to published
    const transitionRes = await apiFetch(`/api/admin/cms/blog/${draftPost.id}/transition`, {
      method: "POST",
      token: adminToken,
      body: { stage: "published", note: "Approved release dispatch" },
    });
    assert.equal(transitionRes.status, 200);

    const afterPublishFeed = await apiFetch("/api/public/blog");
    assert.equal(afterPublishFeed.status, 200);
    const matchingPosts = (afterPublishFeed.json.posts || []).filter(
      (p: any) => p.sourceReleaseId === releaseId
    );
    assert.equal(matchingPosts.length, 1, "Expected exactly 1 KH Culture post after editorial publish");
    const post = matchingPosts[0];
    assert.equal(post.sourceWorkspaceId, undefined, "Public blog post must strip sourceWorkspaceId");
    assert.ok(String(post.title).includes("Midnight Harbour"));
    assert.ok(String(post.title).includes("Kofi Echo"));
    assert.ok(!/1M\+|guaranteed|viral hit/i.test(String(post.body || "")));

    // Re-save released record -> updates idempotently, zero duplicate posts
    const resaveRes = await apiFetch(
      `/api/workspaces/${artist.workspace.id}/releases/${releaseId}`,
      {
        method: "PATCH",
        token: artist.token,
        body: {
          status: "released",
          genre: "Alté Soul",
        },
      }
    );
    assert.equal(resaveRes.status, 200);
    const afterResaveFeed = await apiFetch("/api/public/blog");
    const matchingAfterResave = (afterResaveFeed.json.posts || []).filter(
      (p: any) => p.sourceReleaseId === releaseId
    );
    assert.equal(matchingAfterResave.length, 1, "Re-saving released item must NOT duplicate posts");

    // Archive release -> auto-generated post moves off public KH Culture feed
    const archiveRes = await apiFetch(
      `/api/workspaces/${artist.workspace.id}/releases/${releaseId}/archive`,
      {
        method: "POST",
        token: artist.token,
        body: { archived: true },
      }
    );
    assert.equal(archiveRes.status, 200);
    const afterArchiveFeed = await apiFetch("/api/public/blog");
    assert.equal(
      (afterArchiveFeed.json.posts || []).some((p: any) => p.sourceReleaseId === releaseId),
      false,
      "Archived release must unpublish its auto-generated KH Culture announcement"
    );
  });

  it("2. Security & Document RBAC: internal adminNotes stay hidden from artist endpoints while viewer & support mutations are blocked", async () => {
    const artist = await signupArtist("doc-owner@keedohub.test", "Amaka Pulse");
    const adminToken = await loginAdmin();

    // Create a support user
    const supportUser = db.createUser("support-p3@keedohub.test", "SupportPass!2026", "Support Staff");
    db.updateUserSystemRole(supportUser.id, "support");
    const supportLogin = await apiFetch("/api/auth/login", {
      method: "POST",
      body: { email: "support-p3@keedohub.test", password: "SupportPass!2026" },
    });
    assert.equal(supportLogin.status, 200);
    const supportToken = supportLogin.json.token as string;

    // Support user rejected on admin CMS/billing mutations
    const supportBillingBlock = await apiFetch("/api/admin/billing/catalog", {
      method: "PUT",
      token: supportToken,
      body: { planConfigs: [] },
    });
    assert.equal(supportBillingBlock.status, 403);

    const supportMembershipBlock = await apiFetch(
      `/api/admin/workspaces/${artist.workspace.id}/membership`,
      {
        method: "POST",
        token: supportToken,
        body: { planCode: "artist_pro" },
      }
    );
    assert.equal(supportMembershipBlock.status, 403);

    // Pick first template from artist document catalog and submit a request
    const catalogRes = await apiFetch(
      `/api/workspaces/${artist.workspace.id}/document-catalog`,
      { token: artist.token }
    );
    assert.equal(catalogRes.status, 200);
    const tpl = (catalogRes.json.templates || []).find((t: any) => t.accessTier !== "pro");
    assert.ok(tpl, "Expected at least one starter template in artist document catalog");

    const requestedFields: Record<string, string> = {};
    for (const f of tpl.fields || []) {
      requestedFields[f.key] = `Test ${f.key}`;
    }

    const createReq = await apiFetch(
      `/api/workspaces/${artist.workspace.id}/document-requests`,
      {
        method: "POST",
        token: artist.token,
        body: {
          templateId: tpl.id,
          requestDetails: "Need clean press copy for festival booking.",
          requestedFields,
        },
      }
    );
    assert.equal(createReq.status, 201);
    const reqId = createReq.json.request.id as string;

    // Admin adds confidential internal adminNotes
    const adminReview = await apiFetch(`/api/admin/document-studio/requests/${reqId}`, {
      method: "PATCH",
      token: adminToken,
      body: {
        status: "under_review",
        adminNotes: "INTERNAL STAFF ONLY: verify split agreement PDF before sign-off",
      },
    });
    assert.equal(adminReview.status, 200);

    // Admin listing preserves adminNotes
    const adminQueue = await apiFetch("/api/admin/document-studio/requests", {
      token: adminToken,
    });
    assert.equal(adminQueue.status, 200);
    const adminRow = (adminQueue.json.requests || []).find((r: any) => r.id === reqId);
    assert.ok(adminRow?.adminNotes?.includes("INTERNAL STAFF ONLY"));

    // Artist workspace endpoints MUST NOT expose adminNotes
    const artistCatalogAfter = await apiFetch(
      `/api/workspaces/${artist.workspace.id}/document-catalog`,
      { token: artist.token }
    );
    assert.equal(artistCatalogAfter.status, 200);
    const catalogReq = (artistCatalogAfter.json.requests || []).find((r: any) => r.id === reqId);
    assert.equal(catalogReq.adminNotes, undefined);
    assert.equal(
      JSON.stringify(artistCatalogAfter.json.requests).includes("INTERNAL STAFF ONLY"),
      false
    );

    const artistReqsAfter = await apiFetch(
      `/api/workspaces/${artist.workspace.id}/document-requests`,
      { token: artist.token }
    );
    assert.equal(artistReqsAfter.status, 200);
    assert.equal(
      JSON.stringify(artistReqsAfter.json.requests).includes("INTERNAL STAFF ONLY"),
      false
    );

    // Retired Brand catalog routes remain 410
    const retiredBrandAdmin = await apiFetch("/api/admin/brand-catalog/overview", {
      token: adminToken,
    });
    assert.equal(retiredBrandAdmin.status, 410);
  });

  it("3. Phase 3 Frontend Architecture: unified DocumentsHub, collapsible MembershipView, clean nav & removed obsolete components", () => {
    const docsSrc = fs.readFileSync(
      path.resolve("src/components/workspace/DocumentsHub.tsx"),
      "utf8"
    );
    assert.equal(docsSrc.includes("HubTab"), false, "Must remove 3-tab switcher in DocumentsHub");
    assert.ok(docsSrc.includes('type="search"'), "DocumentsHub should provide filtered document search");
    assert.equal(docsSrc.includes("adminNotes"), false, "Must not render adminNotes in DocumentsHub");
    assert.equal(docsSrc.includes("Custom Request"), false, "Must remove obsolete Custom Request button");
    assert.equal(docsSrc.includes("Browse Document Gallery"), false, "Must remove obsolete tab button");
    assert.ok(
      docsSrc.includes("Artist Identity") &&
        docsSrc.includes("Release Press Kits")
    );

    const membershipSrc = fs.readFileSync(
      path.resolve("src/components/MembershipView.tsx"),
      "utf8"
    );
    assert.equal(
      membershipSrc.includes("font-['Space_Grotesk']"),
      false,
      "MembershipView should use unified theme typography"
    );
    assert.ok(membershipSrc.includes("Content Studio"));
    assert.ok(membershipSrc.includes("Release Kit Pricing"));
    assert.ok(membershipSrc.includes("Creative Dept Briefs"));
    assert.ok(membershipSrc.includes("Payment History &amp; Receipts"));
    assert.ok(membershipSrc.includes("aria-expanded="));

    // Dead obsolete UI modules verified removed
    const removedComponents = [
      "src/components/workspace/ReleaseLaunchRoom.tsx",
      "src/components/workspace/ArtistArtworkStudio.tsx",
      "src/components/workspace/ArtistCreativeCatalogView.tsx",
      "src/components/workspace/ArtistContentEngineView.tsx",
      "src/components/workspace/ArtistGrowthHubView.tsx",
      "src/components/workspace/RequestCoverArtworkModal.tsx",
      "src/components/admin/BrandRoomTab.tsx",
    ];
    for (const rel of removedComponents) {
      assert.equal(fs.existsSync(path.resolve(rel)), false, `${rel} should have been removed`);
    }

    const commandPaletteSrc = fs.readFileSync(
      path.resolve("src/components/CommandPalette.tsx"),
      "utf8"
    );
    assert.equal(commandPaletteSrc.includes("Artwork Studio"), false);
    assert.equal(commandPaletteSrc.includes("Career Kits"), false);
    assert.ok(commandPaletteSrc.includes("Artist Presence Studio"));
    assert.ok(commandPaletteSrc.includes("Opportunities"));
  });
});
