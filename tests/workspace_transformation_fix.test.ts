import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type http from "node:http";
import type { AddressInfo } from "node:net";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-ws-fix-test-"));
const tempDbPath = path.join(tempDir, "ws_fix_db.json");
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
process.env.KEEDOHUB_AUDIO_SIGNING_SECRET = "ws_fix_test_audio_secret_0123456789";
process.env.ADMIN_BOOTSTRAP_EMAIL = "ops-admin-wsfix@keedohub.test";
process.env.ADMIN_BOOTSTRAP_PASSWORD = "WsFixAdminPassword!2026";
process.env.AUTH_RATE_LIMIT_PER_MIN = "500";
delete process.env.GEMINI_API_KEY;

const { JsonStore, setActiveStore, resetActiveStore } = await import("../server/db/persistence");
const { db } = await import("../server/db");
const { createApiApp } = await import("../server/app");
const { resetRateLimitBuckets } = await import("../server/security/guards");
const {
  resolveCanonicalReleaseCover,
  dedupePromotionDeliverables,
} = await import("../src/utils/canonicalCover");

let server: http.Server;
let baseUrl = "";

function createMinimalPngBuffer(width = 3000, height = 3000): Buffer {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdrData = Buffer.alloc(13);
  ihdrData.writeUInt32BE(width, 0);
  ihdrData.writeUInt32BE(height, 4);
  ihdrData[8] = 8;
  ihdrData[9] = 2;
  const ihdrLen = Buffer.alloc(4);
  ihdrLen.writeUInt32BE(13, 0);
  const ihdrType = Buffer.from("IHDR", "ascii");
  const ihdrCrc = Buffer.alloc(4);
  const iend = Buffer.from([0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82]);
  return Buffer.concat([sig, ihdrLen, ihdrType, ihdrData, ihdrCrc, iend]);
}

async function apiFetch(
  route: string,
  options: { method?: string; token?: string; body?: unknown; rawBody?: Buffer; headers?: Record<string, string> } = {}
) {
  const headers: Record<string, string> = { ...(options.headers || {}) };
  if (options.rawBody === undefined && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }
  if (options.token) {
    headers["Authorization"] = `Bearer ${options.token}`;
  }
  const res = await fetch(`${baseUrl}${route}`, {
    method: options.method || "GET",
    headers,
    body:
      options.rawBody !== undefined
        ? (options.rawBody as any)
        : options.body !== undefined
        ? JSON.stringify(options.body)
        : undefined,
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

describe("Artist Workspace Transformation & Product Connection Fix", () => {
  let artistToken = "";
  let workspaceId = "";
  let adminToken = "";

  before(async () => {
    setActiveStore(new JsonStore(tempDbPath));
    await db.reloadFromActiveStore();
    await db.initialize();
    resetRateLimitBuckets();

    const app = createApiApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, "127.0.0.1", resolve);
    });
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

    const adminLogin = await apiFetch("/api/auth/login", {
      method: "POST",
      body: {
        email: process.env.ADMIN_BOOTSTRAP_EMAIL,
        password: process.env.ADMIN_BOOTSTRAP_PASSWORD,
      },
    });
    assert.equal(adminLogin.status, 200);
    adminToken = adminLogin.json.token;

    const artistSignup = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "wsfix-artist@keedohub.test",
        password: "ValidArtistPassword!2026",
        fullName: "Kofi Sol",
        workspaceName: "Kofi Sol Studio",
        identityType: "artist",
      },
    });
    assert.equal(artistSignup.status, 201);
    artistToken = artistSignup.json.token;
    workspaceId = artistSignup.json.workspaces[0].id;
  });

  after(async () => {
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
    await db.shutdown();
    resetActiveStore();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it("supersedes replaced release covers cleanly without duplicate cover assets or promo-tag mixing", async () => {
    const createRel = await apiFetch(`/api/workspaces/${workspaceId}/releases`, {
      method: "POST",
      token: artistToken,
      body: {
        title: "Solstice Drift",
        artistName: "Kofi Sol",
        releaseType: "Single",
        releaseDate: "2026-08-20",
        genre: "Alt-R&B",
        status: "planning",
        coverUrl: "https://cdn.example.com/solstice-drift-cover.png",
        audioUrl: "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA",
      },
    });
    assert.equal(createRel.status, 201);
    const releaseId = createRel.json.release.id as string;

    const png1 = createMinimalPngBuffer(3000, 3000);
    const upload1 = await apiFetch(`/api/workspaces/${workspaceId}/releases/${releaseId}/cover`, {
      method: "POST",
      token: artistToken,
      rawBody: png1,
      headers: {
        "Content-Type": "image/png",
        "X-Filename": "cover-v1.png",
      },
    });
    assert.equal(upload1.status, 201, `Cover 1 upload failed: ${upload1.text}`);
    const firstAssetId = upload1.json.asset.id as string;
    const firstCoverUrl = upload1.json.release.coverUrl as string;

    const png2 = createMinimalPngBuffer(3200, 3200);
    const upload2 = await apiFetch(`/api/workspaces/${workspaceId}/releases/${releaseId}/cover`, {
      method: "POST",
      token: artistToken,
      rawBody: png2,
      headers: {
        "Content-Type": "image/png",
        "X-Filename": "cover-v2.png",
      },
    });
    assert.equal(upload2.status, 201, `Cover 2 upload failed: ${upload2.text}`);
    const secondAssetId = upload2.json.asset.id as string;
    const secondCoverUrl = upload2.json.release.coverUrl as string;
    assert.notEqual(firstAssetId, secondAssetId);

    const promoRes = await apiFetch(
      `/api/workspaces/${workspaceId}/promotion-deliverables?releaseId=${releaseId}`,
      { token: artistToken }
    );
    assert.equal(promoRes.status, 200);
    const promoItems = promoRes.json.items as any[];
    assert.ok(
      !promoItems.some((item) => item.id === firstAssetId || item.downloadUrl === firstCoverUrl),
      "Superseded cover asset must not appear in promotion deliverables"
    );

    const resolved = resolveCanonicalReleaseCover({
      release: upload2.json.release,
      assets: [
        {
          id: firstAssetId,
          workspaceId,
          name: "Old Cover",
          category: "cover",
          url: firstCoverUrl,
          releaseId,
          archived: true,
          supersededByAssetId: secondAssetId,
          createdAt: "2026-01-01T00:00:00Z",
          size: "100 KB",
        } as any,
        {
          id: "promo_graphic_1",
          workspaceId,
          name: "Launch Teaser Graphic",
          category: "promo_pack",
          url: "/uploads/promo-graphic.png",
          releaseId,
          tags: ["social_promo"],
          createdAt: "2026-02-01T00:00:00Z",
          size: "200 KB",
        } as any,
        {
          id: secondAssetId,
          workspaceId,
          name: "Canonical Master Cover",
          category: "cover",
          url: secondCoverUrl,
          releaseId,
          createdAt: "2026-02-02T00:00:00Z",
          size: "120 KB",
        } as any,
      ],
      coverJob: {
        id: "job_cover_1",
        deliverables: [
          {
            id: "del_1",
            title: "Cover",
            versions: [
              {
                id: "ver_internal",
                title: "Internal AI Draft",
                versionNumber: 1,
                previewUrl: "/uploads/internal-draft.png",
                status: "internal",
                internalOnly: true,
                artifactOrigin: "ai_generated_draft",
              },
              {
                id: "ver_dup",
                title: "Same As Canonical",
                versionNumber: 2,
                previewUrl: secondCoverUrl,
                status: "approved",
              },
              {
                id: "ver_proof",
                title: "Studio Proof v1",
                versionNumber: 1,
                previewUrl: "/uploads/proof-v1.png",
                status: "delivered",
              },
            ],
          },
        ],
      } as any,
    });

    assert.equal(resolved.canonicalUrl, secondCoverUrl);
    assert.equal(resolved.revisionProofs.length, 1);
    assert.equal(resolved.revisionProofs[0].previewUrl, "/uploads/proof-v1.png");

    const deduped = dedupePromotionDeliverables([
      { id: "lib_1", sourceType: "library_asset", releaseId, previewUrl: "/assets/promo.png" },
      { id: "prod_1", sourceType: "production_deliverable", releaseId, previewUrl: "/assets/promo.png" },
    ]);
    assert.equal(deduped.length, 1);
    assert.equal(deduped[0].id, "prod_1");
  });

  it("syncs published creative catalog products with explicit access modes and exact 10-template document catalog", async () => {
    const catRes = await apiFetch(`/api/workspaces/${workspaceId}/creative-catalog`, {
      token: artistToken,
    });
    assert.equal(catRes.status, 200);
    assert.equal(catRes.json.products.length, 8);
    assert.ok(Array.isArray(catRes.json.selfServeTools) && catRes.json.selfServeTools.length >= 2);
    for (const prod of catRes.json.products) {
      assert.ok(["included_in_membership", "paid_product", "studio_service"].includes(prod.accessType));
      assert.ok(["open_tool", "upgrade", "commission", "locked"].includes(prod.actionMode));
      assert.ok(["available", "upgrade_required", "locked_admin_approval"].includes(prod.accessState));
      assert.ok(!("internalPrompt" in prod) && !("qcRules" in prod));
    }

    // Verify Admin approval unlocks eligible Evergreen products for artist workspace
    const approveEg = await apiFetch(`/api/admin/artwork-studio/workspaces/${workspaceId}/evergreen-access`, {
      method: "PUT",
      token: adminToken,
      body: { engineApproved: true, notes: "Approved for Evergreen Content Engine QA" },
    });
    assert.equal(approveEg.status, 200, approveEg.text);

    const catApproved = await apiFetch(`/api/workspaces/${workspaceId}/creative-catalog`, {
      token: artistToken,
    });
    assert.equal(catApproved.status, 200);
    assert.equal(catApproved.json.evergreenAccess?.engineApproved, true);
    for (const prod of catApproved.json.products) {
      assert.ok(["open_tool", "upgrade", "commission"].includes(prod.actionMode));
    }

    const docRes = await apiFetch(`/api/workspaces/${workspaceId}/document-catalog`, {
      token: artistToken,
    });
    assert.equal(docRes.status, 200);
    assert.equal(docRes.json.templates.length, 10);
    const evergreenCount = docRes.json.templates.filter((t: any) => t.scope === "evergreen").length;
    const releaseSpecificCount = docRes.json.templates.filter((t: any) => t.scope === "release_specific").length;
    assert.equal(evergreenCount, 7);
    assert.equal(releaseSpecificCount, 3);

    // Unpublishing from Admin hides product immediately from artist catalog
    const targetId = catRes.json.products[0].id as string;
    const unpub = await apiFetch(`/api/admin/artwork-studio/catalog/${targetId}`, {
      method: "PUT",
      token: adminToken,
      body: { published: false },
    });
    assert.equal(unpub.status, 200);

    const afterUnpub = await apiFetch(`/api/workspaces/${workspaceId}/creative-catalog`, {
      token: artistToken,
    });
    assert.equal(afterUnpub.status, 200);
    assert.equal(afterUnpub.json.products.length, 7);

    // Re-publish to keep state clean
    await apiFetch(`/api/admin/artwork-studio/catalog/${targetId}`, {
      method: "PUT",
      token: adminToken,
      body: { published: true },
    });
  });

  it("enforces ArtistHome, ArtistProfileView, ResourcesPage, and ReleasesView UI transformation rules", () => {
    const artistHomeSrc = fs.readFileSync(
      path.join(process.cwd(), "src/components/workspace/ArtistHome.tsx"),
      "utf8"
    );
    assert.ok(!artistHomeSrc.includes("Waiting On You"));
    assert.ok(!artistHomeSrc.includes("Ready for Approval"));
    assert.ok(!artistHomeSrc.includes("Recent Updates"));
    assert.ok(artistHomeSrc.includes("resolveCanonicalReleaseCover"));
    assert.ok(artistHomeSrc.includes("computeFactualReleaseReadiness"));
    assert.ok(artistHomeSrc.includes("Evergreen Content Engine"));
    assert.ok(artistHomeSrc.includes("Opportunity Highlight"));
    assert.ok(!artistHomeSrc.includes("Work Desk"));

    const dnaSrc = fs.readFileSync(
      path.join(process.cwd(), "src/components/workspace/ArtistProfileView.tsx"),
      "utf8"
    );
    assert.ok(!dnaSrc.includes("2. Creative & Release Direction"));
    assert.ok(dnaSrc.includes("Public Artist Showcase"));

    const resourcesSrc = fs.readFileSync(
      path.join(process.cwd(), "src/components/pages/ResourcesPage.tsx"),
      "utf8"
    );
    assert.ok(resourcesSrc.includes("grid-cols-2"));

    const vaultSrc = fs.readFileSync(
      path.join(process.cwd(), "src/components/workspace/PromotionDeliverablesView.tsx"),
      "utf8"
    );
    assert.ok(vaultSrc.includes("Evergreen Content Engine"));
    assert.ok(vaultSrc.includes("campaign_kit_deliverable"));

    const releasesSrc = fs.readFileSync(
      path.join(process.cwd(), "src/components/workspace/ReleasesView.tsx"),
      "utf8"
    );
    assert.ok(releasesSrc.includes("resolveCanonicalReleaseCover"));
    assert.ok(releasesSrc.includes("Revision Proof History"));
    assert.ok(!releasesSrc.includes("Rollout Timeline"));
    assert.ok(!releasesSrc.includes("Release Readiness Criteria"));
    assert.ok(!releasesSrc.includes("Tracklist & Master Audio"));
  });
});

