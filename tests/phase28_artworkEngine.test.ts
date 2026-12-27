import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import type { AddressInfo } from "node:net";

let hasImageMagick = true;
try {
  execFileSync("convert", ["-version"], { stdio: "ignore" });
} catch {
  hasImageMagick = false;
}

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-phase28-artwork-"));
const tempDbPath = path.join(tempDir, "phase28_artwork_db.json");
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
process.env.KEEDOHUB_AUDIO_SIGNING_SECRET = "phase28_artwork_signing_secret_0123456789";
process.env.ADMIN_BOOTSTRAP_EMAIL = "ops-admin-p28@keedohub.test";
process.env.ADMIN_BOOTSTRAP_PASSWORD = "Phase28SuperPassword!99";
process.env.AUTH_RATE_LIMIT_PER_MIN = "1000";
delete process.env.GEMINI_API_KEY;

let db: typeof import("../server/db").db;
let JsonStore: typeof import("../server/db/persistence").JsonStore;
let setActiveStore: typeof import("../server/db/persistence").setActiveStore;
let resetRateLimitBuckets: typeof import("../server/security/guards").resetRateLimitBuckets;
let setArtworkProviderForTesting: typeof import("../server/ai/illustratedArtworkEngine").setArtworkProviderForTesting;
let compileIllustratedArtworkSpec: typeof import("../server/ai/illustratedArtworkEngine").compileIllustratedArtworkSpec;
let resolveArtworkDirections: typeof import("../server/ai/illustratedArtworkEngine").resolveArtworkDirections;
let inspectCoverImageBuffer: typeof import("../server/audio/imageInspector").inspectCoverImageBuffer;
let server: http.Server;
let baseUrl = "";
let sampleSquarePng: Buffer;

function createSamplePngBuffer(width = 1024, height = 1024, bgHex = "#140F2D"): Buffer {
  try {
    return execFileSync(
      "convert",
      [
        "-size",
        `${width}x${height}`,
        `xc:${bgHex}`,
        "-fill",
        "#FF3D7F",
        "-draw",
        `circle ${Math.round(width / 2)},${Math.round(height / 2)} ${Math.round(width / 2)},${Math.round(height / 6)}`,
        "png:-",
      ],
      { timeout: 15_000, maxBuffer: 15 * 1024 * 1024 }
    );
  } catch {
    // Fallback minimal valid PNG if convert isn't used for small fixtures
    const buf = Buffer.alloc(33);
    buf.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
    buf.writeUInt32BE(13, 8);
    buf.write("IHDR", 12, "ascii");
    buf.writeUInt32BE(width, 16);
    buf.writeUInt32BE(height, 20);
    buf[24] = 8;
    buf[25] = 2;
    return buf;
  }
}

async function apiFetch(
  route: string,
  options: { method?: string; token?: string; body?: any; rawHeaders?: Record<string, string> } = {}
): Promise<{ status: number; headers: Headers; json: any; text: string; buffer: Buffer }> {
  const headers: Record<string, string> = {};
  if (!Buffer.isBuffer(options.body)) {
    headers["Content-Type"] = "application/json";
  }
  if (options.token) {
    headers["Authorization"] = `Bearer ${options.token}`;
  }
  if (options.rawHeaders) {
    Object.assign(headers, options.rawHeaders);
  }
  const res = await fetch(`${baseUrl}${route}`, {
    method: options.method || "GET",
    headers,
    body: Buffer.isBuffer(options.body)
      ? options.body
      : options.body !== undefined
      ? JSON.stringify(options.body)
      : undefined,
  });
  const arrayBuf = await res.arrayBuffer();
  const buffer = Buffer.from(arrayBuf);
  const text = buffer.toString("utf8");
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: res.status, headers: res.headers, json, text, buffer };
}

async function resetTestDatabase() {
  if (fs.existsSync(tempDbPath)) {
    fs.unlinkSync(tempDbPath);
  }
  setActiveStore(new JsonStore(tempDbPath));
  await db.reloadFromActiveStore();
  resetRateLimitBuckets();
  setArtworkProviderForTesting(null);
}

async function signupUser(
  email: string,
  name: string,
  identityType: "artist" | "brand" = "artist"
) {
  const res = await apiFetch("/api/auth/signup", {
    method: "POST",
    body: {
      email,
      password: "ValidPassword!2026",
      fullName: name,
      identityType,
      workspaceName: `${name} Studio`,
    },
  });
  assert.equal(res.status, 201, `Signup failed: ${res.text}`);
  return {
    token: res.json.token as string,
    user: res.json.user as { id: string; email: string; fullName: string },
    workspace: res.json.workspaces[0] as { id: string; identityType: string; name: string },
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

describe("KEEDOHUB PHASE 28 — ILLUSTRATED ARTWORK ENGINE & STUDIO", () => {
  before(async () => {
    sampleSquarePng = createSamplePngBuffer(1024, 1024, "#140F2D");

    const persistenceMod = await import("../server/db/persistence");
    JsonStore = persistenceMod.JsonStore;
    setActiveStore = persistenceMod.setActiveStore;

    const dbMod = await import("../server/db");
    db = dbMod.db;

    const guardsMod = await import("../server/security/guards");
    resetRateLimitBuckets = guardsMod.resetRateLimitBuckets;

    const engineMod = await import("../server/ai/illustratedArtworkEngine");
    setArtworkProviderForTesting = engineMod.setArtworkProviderForTesting;
    compileIllustratedArtworkSpec = engineMod.compileIllustratedArtworkSpec;
    resolveArtworkDirections = engineMod.resolveArtworkDirections;

    const inspectorMod = await import("../server/audio/imageInspector");
    inspectCoverImageBuffer = inspectorMod.inspectCoverImageBuffer;

    const { createApiApp } = await import("../server/app");
    await db.initialize();
    const app = await createApiApp();

    server = http.createServer(app);
    await new Promise<void>((resolve) => {
      server.listen(0, "127.0.0.1", () => resolve());
    });
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    setArtworkProviderForTesting(null);
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
    await db.shutdown();
    if (fs.existsSync(tempDir)) {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  beforeEach(async () => {
    await resetTestDatabase();
  });

  it("1. Enforces auth, admin-only boundary, cross-tenant isolation, and private reference storage", async () => {
    const adminToken = await loginAdmin();
    const artistA = await signupUser("artist-a-p28@keedohub.test", "Temson", "artist");
    const artistB = await signupUser("artist-b-p28@keedohub.test", "Rival", "artist");

    // Unauthenticated blocked
    const unauthCustomer = await apiFetch(
      `/api/workspaces/${artistA.workspace.id}/artist-artwork/overview`
    );
    assert.equal(unauthCustomer.status, 401);

    const unauthAdmin = await apiFetch(
      `/api/admin/artwork-studio/workspaces/${artistA.workspace.id}/overview`
    );
    assert.equal(unauthAdmin.status, 401);

    // Customer-facing Artwork Studio routes are strictly blocked for artists (admin-only in Phase 2)
    const artistCustomerOverview = await apiFetch(
      `/api/workspaces/${artistA.workspace.id}/artist-artwork/overview`,
      { token: artistA.token }
    );
    assert.equal(artistCustomerOverview.status, 403);
    assert.equal(artistCustomerOverview.json.code, "ARTWORK_STUDIO_ADMIN_ONLY");

    const artistCustomerCreate = await apiFetch(
      `/api/workspaces/${artistA.workspace.id}/artist-artwork/projects`,
      {
        method: "POST",
        token: artistA.token,
        body: { title: "Artist Self-Serve Attempt" },
      }
    );
    assert.equal(artistCustomerCreate.status, 403);
    assert.equal(artistCustomerCreate.json.code, "ARTWORK_STUDIO_ADMIN_ONLY");

    // Non-admin blocked from admin workspace artwork endpoints
    const nonAdminOverview = await apiFetch(
      `/api/admin/artwork-studio/workspaces/${artistA.workspace.id}/overview`,
      { token: artistA.token }
    );
    assert.equal(nonAdminOverview.status, 403);

    // Authorized admin creates project & uploads private reference
    const createRes = await apiFetch(
      `/api/admin/artwork-studio/workspaces/${artistA.workspace.id}/projects`,
      {
        method: "POST",
        token: adminToken,
        body: {
          title: "Midnight Lagos Cover",
          visualDirectionId: "surreal-comic-universe",
          brief: {
            projectTitle: "Midnight Lagos",
            artistName: "Temson",
            genre: "Afrobeats",
            mood: "Electric dusk",
            concept: "Floating rooftops above glowing neon danfo buses",
          },
        },
      }
    );
    assert.equal(createRes.status, 201, `Create failed: ${createRes.text}`);
    const projectId = createRes.json.project.id as string;

    const refDataUrl = `data:image/png;base64,${sampleSquarePng.toString("base64")}`;
    const refRes = await apiFetch(
      `/api/admin/artwork-studio/workspaces/${artistA.workspace.id}/projects/${projectId}/references`,
      {
        method: "POST",
        token: adminToken,
        body: {
          dataUrl: refDataUrl,
          fileName: "sketch-board.png",
          purpose: "style",
        },
      }
    );
    assert.equal(refRes.status, 201, `Ref upload failed: ${refRes.text}`);
    const refId = refRes.json.reference.id as string;

    // Verify stored inside private artwork directory and NOT public /uploads/covers/
    const privateFiles = fs.readdirSync(tempArtworkDir, { recursive: true });
    assert.ok(privateFiles.length >= 1, "Reference should exist in private artwork dir");
    const coverFiles = fs.readdirSync(tempCoverDir, { recursive: true });
    assert.equal(coverFiles.length, 0, "Private reference must never land in public cover dir");

    // Non-admin Artist B strictly blocked
    const bGet = await apiFetch(
      `/api/admin/artwork-studio/workspaces/${artistA.workspace.id}/projects/${projectId}`,
      { token: artistB.token }
    );
    assert.equal(bGet.status, 403);

    const bFile = await apiFetch(
      `/api/admin/artwork-studio/workspaces/${artistA.workspace.id}/projects/${projectId}/references/${refId}/file`,
      { token: artistB.token }
    );
    assert.equal(bFile.status, 403);

    // Admin authenticated file fetch succeeds
    const adminFile = await apiFetch(
      `/api/admin/artwork-studio/workspaces/${artistA.workspace.id}/projects/${projectId}/references/${refId}/file`,
      { token: adminToken }
    );
    assert.equal(adminFile.status, 200);
    assert.equal(adminFile.headers.get("content-type"), "image/png");
    assert.ok(adminFile.buffer.equals(sampleSquarePng));
  });

  it("2. Validates reference files (blocks SVG/corrupt payloads) and enforces likeness consent", async () => {
    const adminToken = await loginAdmin();
    const artist = await signupUser("refs-p28@keedohub.test", "Kofi Ink", "artist");
    const wsId = artist.workspace.id;

    const createRes = await apiFetch(`/api/admin/artwork-studio/workspaces/${wsId}/projects`, {
      method: "POST",
      token: adminToken,
      body: { title: "Reference Gate Test", visualDirectionId: "illustrated-rap-character" },
    });
    assert.equal(createRes.status, 201);
    const projectId = createRes.json.project.id as string;

    // Reject SVG
    const svgRes = await apiFetch(
      `/api/admin/artwork-studio/workspaces/${wsId}/projects/${projectId}/references`,
      {
        method: "POST",
        token: adminToken,
        body: {
          dataUrl: `data:image/svg+xml;base64,${Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'/>").toString("base64")}`,
          fileName: "vector.svg",
          purpose: "style",
        },
      }
    );
    assert.equal(svgRes.status, 400);

    // Reject malformed binary disguised as png
    const badRes = await apiFetch(
      `/api/admin/artwork-studio/workspaces/${wsId}/projects/${projectId}/references`,
      {
        method: "POST",
        token: adminToken,
        body: {
          dataUrl: `data:image/png;base64,${Buffer.from("not-an-image-at-all").toString("base64")}`,
          fileName: "fake.png",
          purpose: "style",
        },
      }
    );
    assert.equal(badRes.status, 400);

    // Reject likeness upload without explicit consent
    const validDataUrl = `data:image/png;base64,${sampleSquarePng.toString("base64")}`;
    const noConsentRes = await apiFetch(
      `/api/admin/artwork-studio/workspaces/${wsId}/projects/${projectId}/references`,
      {
        method: "POST",
        token: adminToken,
        body: {
          dataUrl: validDataUrl,
          fileName: "artist-face.png",
          purpose: "likeness",
          likenessConsentGranted: false,
        },
      }
    );
    assert.equal(noConsentRes.status, 400);
    assert.equal(noConsentRes.json.code, "LIKENESS_CONSENT_REQUIRED");

    // Accept likeness upload with consent & delete cleans disk file
    const okLikenessRes = await apiFetch(
      `/api/admin/artwork-studio/workspaces/${wsId}/projects/${projectId}/references`,
      {
        method: "POST",
        token: adminToken,
        body: {
          dataUrl: validDataUrl,
          fileName: "artist-face.png",
          purpose: "likeness",
          likenessConsentGranted: true,
        },
      }
    );
    assert.equal(okLikenessRes.status, 201);
    const refId = okLikenessRes.json.reference.id as string;

    const delRes = await apiFetch(
      `/api/admin/artwork-studio/workspaces/${wsId}/projects/${projectId}/references/${refId}`,
      { method: "DELETE", token: adminToken }
    );
    assert.equal(delRes.status, 200);
    assert.equal(delRes.json.project.references.length, 0);
  });

  it("3. Fails honestly with 503 PROVIDER_UNCONFIGURED without GEMINI_API_KEY and never deducts quota", async () => {
    const adminToken = await loginAdmin();
    const artist = await signupUser("honest-p28@keedohub.test", "Ayo Echo", "artist");
    const wsId = artist.workspace.id;

    const ov = await apiFetch(`/api/admin/artwork-studio/workspaces/${wsId}/overview`, {
      token: adminToken,
    });
    assert.equal(ov.status, 200);
    assert.equal(ov.json.capabilities.configured, false);
    assert.equal(ov.json.quota.generationsUsed, 0);

    const createRes = await apiFetch(`/api/admin/artwork-studio/workspaces/${wsId}/projects`, {
      method: "POST",
      token: adminToken,
      body: {
        title: "No Key Concept",
        visualDirectionId: "surreal-comic-universe",
        brief: { concept: "Astronaut drummer orbiting Accra rooftops in ink and halftone." },
      },
    });
    assert.equal(createRes.status, 201);
    const projectId = createRes.json.project.id as string;

    const freeBlocked = await apiFetch(
      `/api/admin/artwork-studio/workspaces/${wsId}/projects/${projectId}/generate`,
      { method: "POST", token: adminToken, body: {} }
    );
    assert.equal(freeBlocked.status, 403);
    assert.equal(freeBlocked.json.code, "PRO_TIER_REQUIRED");

    // Upgrade to Pro so the unconfigured-provider guard is exercised after entitlement checks
    const upRes = await apiFetch(`/api/admin/workspaces/${wsId}/membership`, {
      method: "POST",
      token: adminToken,
      body: { tier: "pro", reason: "Phase 28 unconfigured-provider verification" },
    });
    assert.equal(upRes.status, 200);

    const genRes = await apiFetch(
      `/api/admin/artwork-studio/workspaces/${wsId}/projects/${projectId}/generate`,
      {
        method: "POST",
        token: adminToken,
        body: {},
      }
    );
    assert.equal(genRes.status, 503);
    assert.equal(genRes.json.code, "PROVIDER_UNCONFIGURED");
    assert.equal(genRes.json.configured, false);
    assert.equal(genRes.json.quota.generationsUsed, 0, "Failed attempt must never deduct quota");
    assert.equal(genRes.json.project.revisions.length, 0, "Must never generate fake image");

    const usageLogs = db.getArtistArtworkUsageLogs({ workspaceId: wsId });
    assert.ok(usageLogs.some((l) => l.kind === "failure" && l.errorCode === "PROVIDER_UNCONFIGURED"));
  });

  it("4. Compiles Creative Intelligence specs from DNA + Release, preserves revision history & strips raw prompts", async () => {
    const adminToken = await loginAdmin();
    const artist = await signupUser("engine-p28@keedohub.test", "Zara Vibe", "artist");
    const wsId = artist.workspace.id;

    // Seed Artist DNA & Release
    await apiFetch(`/api/workspaces/${wsId}/artist-dna`, {
      method: "PUT",
      token: artist.token,
      body: {
        stageName: "Zara Vibe",
        genre: "Alté / Afro-Soul",
        thingsToAvoid: ["neon skulls", "plastic sheen"],
        preferences: {
          creativeDirection: {
            visualMood: "Warm hand-inked dreamlike surrealism",
            preferredImagery: "Floating brass horns, twilight mangroves, bold halftone silhouettes",
          },
        },
      },
    });

    const relRes = await apiFetch(`/api/workspaces/${wsId}/releases`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "Mangrove Echoes",
        artistName: "Zara Vibe",
        releaseType: "EP",
        genre: "Alté",
        releaseDate: "2026-10-15",
        songStory: "A midnight canoe drift beneath bioluminescent sky spirits.",
        coverUrl: "https://cdn.example.test/mangrove-cover.png",
        audioUrl: "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA",
      },
    });
    assert.equal(relRes.status, 201, `Release create failed: ${relRes.text}`);
    const releaseId = relRes.json.release.id as string;

    const capturedPrompts: string[] = [];
    const altPng = createSamplePngBuffer(1024, 1024, "#0F172A");
    let genCall = 0;

    setArtworkProviderForTesting({
      id: "gemini_image",
      label: "Mocked Gemini Studio Provider",
      getCapabilities: () => ({
        providerId: "gemini_image",
        providerLabel: "Mocked Gemini Studio Provider",
        configured: true,
        model: "gemini-2.5-flash-image",
        supportsTextToImage: true,
        supportsReferenceImages: true,
        supportsTrueImageToImageEdit: false,
        supportsInpainting: false,
        supportsMaskEditing: false,
        regenerationBehavior: "regeneration_with_reference",
        maxReferenceImages: 4,
        supportedAspectRatios: ["1:1", "4:5", "16:9", "9:16"],
        nativeOutputResolutionLabel: "1024×1024",
        masterExportResolutionLabel: "3000×3000 (Lanczos)",
        timeoutMs: 45_000,
        honestNotice: "Test provider active",
      }),
      generate: async (input) => {
        genCall += 1;
        capturedPrompts.push(input.prompt);
        const buf = genCall === 1 ? sampleSquarePng : altPng;
        const inspected = inspectCoverImageBuffer(buf);
        return {
          ok: true,
          providerId: "gemini_image",
          model: "gemini-2.5-flash-image",
          buffer: buf,
          mimeType: "image/png",
          width: inspected.width || 1024,
          height: inspected.height || 1024,
          format: "PNG",
          sha256: inspected.sha256 || crypto.createHash("sha256").update(buf).digest("hex"),
          usedReferenceCount: input.referenceImages?.length || 0,
          estimatedCostUsd: 0.04,
        };
      },
    });

    // Verify pure compiler output guarantees uniqueness & Artist DNA constraints
    const dir = resolveArtworkDirections().find((d) => d.id === "surreal-comic-universe")!;
    const spec = compileIllustratedArtworkSpec({
      direction: dir,
      artistContext: {
        artistName: "Zara Vibe",
        genre: "Alté",
        visualMood: "Dreamlike surrealism",
        thingsToAvoid: ["neon skulls"],
      },
      brief: {
        projectTitle: "Mangrove Echoes",
        artistName: "Zara Vibe",
        genre: "Alté",
        mood: "Dreamlike",
        concept: "Canoe floating among mangrove roots and electric moons",
        aspectRatio: "1:1",
        reserveTypographyZone: true,
        typographyPosition: "bottom",
      },
    });
    assert.ok(spec.providerPrompt.includes("Original illustrated music cover artwork"));
    assert.ok(spec.providerPrompt.includes("strictly NO embedded text"));
    assert.ok(spec.providerPrompt.includes("neon skulls"));
    assert.ok(spec.providerPrompt.includes("typography"));

    // Create project linked to release & generate v1 via admin artwork studio
    const projRes = await apiFetch(`/api/admin/artwork-studio/workspaces/${wsId}/projects`, {
      method: "POST",
      token: adminToken,
      body: {
        title: "Mangrove Echoes Artwork",
        releaseId,
        visualDirectionId: "surreal-comic-universe",
      },
    });
    assert.equal(projRes.status, 201);
    const projectId = projRes.json.project.id as string;

    const upRes4 = await apiFetch(`/api/admin/workspaces/${wsId}/membership`, {
      method: "POST",
      token: adminToken,
      body: { tier: "pro", reason: "Phase 28 revision workflow test" },
    });
    assert.equal(upRes4.status, 200);

    const g1 = await apiFetch(
      `/api/admin/artwork-studio/workspaces/${wsId}/projects/${projectId}/generate`,
      { method: "POST", token: adminToken, body: {} }
    );
    assert.equal(g1.status, 201, `v1 generation failed: ${g1.text}`);
    assert.equal(g1.json.revision.versionNumber, 1);
    assert.equal(g1.json.revision.rawProviderPrompt, undefined, "Raw provider prompt must be stripped");
    assert.equal(g1.json.revision.storageKey, undefined, "Storage key must be stripped");
    assert.ok(capturedPrompts[0].includes("Mangrove Echoes"));
    assert.ok(capturedPrompts[0].includes("bioluminescent"));
    const rev1Id = g1.json.revision.id as string;

    // Generate structured revision v2 referencing v1
    const g2 = await apiFetch(
      `/api/admin/artwork-studio/workspaces/${wsId}/projects/${projectId}/generate`,
      {
        method: "POST",
        token: adminToken,
        body: {
          parentRevisionId: rev1Id,
          revisionNotes: "Shift palette toward deep emerald twilight",
          adjustments: {
            paletteShift: "Emerald twilight and gold rim highlights",
            characterChange: "Raise the silhouetted figure with brass trumpet",
          },
        },
      }
    );
    assert.equal(g2.status, 201);
    assert.equal(g2.json.revision.versionNumber, 2);
    assert.equal(g2.json.revision.parentRevisionId, rev1Id);
    assert.ok(capturedPrompts[1].includes("Emerald twilight"));
    const rev2Id = g2.json.revision.id as string;

    // Roll back activeRevisionId to v1 and approve
    const rollbackRes = await apiFetch(
      `/api/admin/artwork-studio/workspaces/${wsId}/projects/${projectId}`,
      {
        method: "PUT",
        token: adminToken,
        body: { activeRevisionId: rev1Id },
      }
    );
    assert.equal(rollbackRes.status, 200);
    assert.equal(rollbackRes.json.project.activeRevisionId, rev1Id);
    assert.equal(rollbackRes.json.project.revisions.length, 2);

    const approveRes = await apiFetch(
      `/api/admin/artwork-studio/workspaces/${wsId}/projects/${projectId}/approve`,
      {
        method: "POST",
        token: adminToken,
        body: { revisionId: rev2Id },
      }
    );
    assert.equal(approveRes.status, 200);
    assert.equal(approveRes.json.project.status, "approved");
    assert.equal(approveRes.json.project.approvedRevisionId, rev2Id);
  });

  it(
    "5. Masters verified 3000×3000 PNG with typography, text-free JPEG, Library save & Release cover attachment",
    { skip: hasImageMagick ? false : "ImageMagick convert is required for raster export" },
    async () => {
    const adminToken = await loginAdmin();
    const artist = await signupUser("master-p28@keedohub.test", "Kelechi", "artist");
    const wsId = artist.workspace.id;

    setArtworkProviderForTesting({
      id: "gemini_image",
      label: "Mocked Master Provider",
      getCapabilities: () => ({
        providerId: "gemini_image",
        providerLabel: "Mocked Master Provider",
        configured: true,
        model: "gemini-2.5-flash-image",
        supportsTextToImage: true,
        supportsReferenceImages: true,
        supportsTrueImageToImageEdit: false,
        supportsInpainting: false,
        supportsMaskEditing: false,
        regenerationBehavior: "regeneration_with_reference",
        maxReferenceImages: 4,
        supportedAspectRatios: ["1:1", "4:5", "16:9", "9:16"],
        nativeOutputResolutionLabel: "1024×1024",
        masterExportResolutionLabel: "3000×3000 (Lanczos)",
        timeoutMs: 45_000,
        honestNotice: "Test provider active",
      }),
      generate: async () => {
        const inspected = inspectCoverImageBuffer(sampleSquarePng);
        return {
          ok: true,
          providerId: "gemini_image",
          model: "gemini-2.5-flash-image",
          buffer: sampleSquarePng,
          mimeType: "image/png",
          width: inspected.width || 1024,
          height: inspected.height || 1024,
          format: "PNG",
          sha256: inspected.sha256!,
          usedReferenceCount: 0,
          estimatedCostUsd: 0.04,
        };
      },
      }
    );

    const relRes = await apiFetch(`/api/workspaces/${wsId}/releases`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "Solar Drift",
        artistName: "Kelechi",
        releaseType: "Single",
        genre: "Afro-Pop",
        releaseDate: "2026-11-01",
        coverUrl: "https://cdn.example.test/solar-drift-28-cover.png",
        audioUrl: "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA",
      },
    });
    assert.equal(relRes.status, 201, `Release create failed: ${relRes.text}`);
    const releaseId = relRes.json.release.id as string;

    const projRes = await apiFetch(`/api/admin/artwork-studio/workspaces/${wsId}/projects`, {
      method: "POST",
      token: adminToken,
      body: {
        title: "Solar Drift Cover",
        releaseId,
        visualDirectionId: "illustrated-rap-character",
        brief: { concept: "Bronze-skinned DJ floating in amber comic clouds." },
      },
    });
    assert.equal(projRes.status, 201);
    const projectId = projRes.json.project.id as string;

    const upRes5 = await apiFetch(`/api/admin/workspaces/${wsId}/membership`, {
      method: "POST",
      token: adminToken,
      body: { tier: "pro", reason: "Phase 28 mastering export test" },
    });
    assert.equal(upRes5.status, 200);

    const genRes = await apiFetch(
      `/api/admin/artwork-studio/workspaces/${wsId}/projects/${projectId}/generate`,
      { method: "POST", token: adminToken, body: {} }
    );
    assert.equal(genRes.status, 201);
    const revId = genRes.json.revision.id as string;

    // 1. Export 3000x3000 PNG with Typography composited
    const expPng = await apiFetch(
      `/api/admin/artwork-studio/workspaces/${wsId}/projects/${projectId}/export?download=1`,
      {
        method: "POST",
        token: adminToken,
        body: {
          revisionId: revId,
          format: "png",
          targetResolution: "3000x3000",
          cleanTextFree: false,
          typography: {
            enabled: true,
            cleanTextFree: false,
            artistName: "KELECHI",
            releaseTitle: "SOLAR DRIFT",
            explicitAdvisory: true,
            position: "bottom",
            alignment: "center",
            fontStyle: "editorial_bold",
          },
        },
      }
    );
    assert.equal(expPng.status, 200, `PNG 3000 export failed: ${expPng.text}`);
    assert.equal(expPng.headers.get("content-type"), "image/png");
    assert.equal(expPng.headers.get("x-artwork-width"), "3000");
    assert.equal(expPng.headers.get("x-artwork-height"), "3000");
    assert.equal(expPng.headers.get("x-artwork-upscaled"), "true");
    const inspectedMaster = inspectCoverImageBuffer(expPng.buffer);
    assert.equal(inspectedMaster.ok, true);
    assert.equal(inspectedMaster.format, "PNG");
    assert.equal(inspectedMaster.width, 3000);
    assert.equal(inspectedMaster.height, 3000);

    // 2. Export clean text-free native JPEG
    const expCleanJpg = await apiFetch(
      `/api/admin/artwork-studio/workspaces/${wsId}/projects/${projectId}/export?download=1`,
      {
        method: "POST",
        token: adminToken,
        body: {
          revisionId: revId,
          format: "jpeg",
          targetResolution: "native",
          cleanTextFree: true,
        },
      }
    );
    assert.equal(expCleanJpg.status, 200, `Clean JPEG export failed: ${expCleanJpg.text}`);
    assert.equal(expCleanJpg.headers.get("content-type"), "image/jpeg");
    assert.equal(expCleanJpg.headers.get("x-artwork-upscaled"), "false");
    const inspectedClean = inspectCoverImageBuffer(expCleanJpg.buffer);
    assert.equal(inspectedClean.ok, true);
    assert.equal(inspectedClean.format, "JPEG");
    assert.equal(inspectedClean.width, 1024);
    assert.equal(inspectedClean.height, 1024);
    assert.notEqual(inspectedClean.sha256, inspectedMaster.sha256);

    // 3. Save clean artwork to My Work Library without attaching
    const libSaveRes = await apiFetch(
      `/api/admin/artwork-studio/workspaces/${wsId}/projects/${projectId}/save-to-library`,
      {
        method: "POST",
        token: adminToken,
        body: {
          revisionId: revId,
          format: "png",
          targetResolution: "3000x3000",
          cleanTextFree: true,
          applyToRelease: false,
        },
      }
    );
    assert.equal(libSaveRes.status, 201, `Library save failed: ${libSaveRes.text}`);
    assert.equal(libSaveRes.json.asset.category, "artwork");

    // 4. Save typeset 3000x3000 master & apply directly as Release cover
    const applyRes = await apiFetch(
      `/api/admin/artwork-studio/workspaces/${wsId}/projects/${projectId}/save-to-library`,
      {
        method: "POST",
        token: adminToken,
        body: {
          revisionId: revId,
          format: "png",
          targetResolution: "3000x3000",
          cleanTextFree: false,
          applyToRelease: true,
        },
      }
    );
    assert.equal(applyRes.status, 201, `Apply cover failed: ${applyRes.text}`);
    assert.ok(applyRes.json.release?.coverUrl?.startsWith("/uploads/covers/"));
    assert.equal(applyRes.json.release?.coverMetadata?.width, 3000);
    assert.equal(applyRes.json.release?.coverMetadata?.height, 3000);
    assert.equal(applyRes.json.release?.coverMetadata?.meetsSquareMaster, true);

    // Verify usage reflected on artwork overview quota and membership discovery
    const ovAfter = await apiFetch(`/api/admin/artwork-studio/workspaces/${wsId}/overview`, {
      token: adminToken,
    });
    assert.equal(ovAfter.status, 200);
    assert.ok(ovAfter.json.quota.generationsUsed >= 1);
    assert.ok(ovAfter.json.quota.exportsUsed >= 2);

    const discRes = await apiFetch(`/api/workspaces/${wsId}/membership-discovery`, {
      token: artist.token,
    });
    assert.equal(discRes.status, 200);
    const expectedGenerationsPct = Math.min(
      100,
      Math.round((ovAfter.json.quota.generationsUsed / ovAfter.json.quota.generationsLimit) * 100)
    );
    const expectedExportsPct = Math.min(
      100,
      Math.round((ovAfter.json.quota.exportsUsed / ovAfter.json.quota.exportsLimit) * 100)
    );
    assert.equal(discRes.json.discovery.usageHeadroom.generationsPct, expectedGenerationsPct);
    assert.equal(discRes.json.discovery.usageHeadroom.exportsPct, expectedExportsPct);
  });

  it("6. Enforces plan tier gating, daily throttles, blocked terms, admin controls, moderation & Art Console sync", async () => {
    const adminToken = await loginAdmin();
    const artist = await signupUser("admin-gate-p28@keedohub.test", "Mansa Flow", "artist");
    const wsId = artist.workspace.id;

    setArtworkProviderForTesting({
      id: "gemini_image",
      label: "Mocked Policy Provider",
      getCapabilities: () => ({
        providerId: "gemini_image",
        providerLabel: "Mocked Policy Provider",
        configured: true,
        model: "gemini-2.5-flash-image",
        supportsTextToImage: true,
        supportsReferenceImages: true,
        supportsTrueImageToImageEdit: false,
        supportsInpainting: false,
        supportsMaskEditing: false,
        regenerationBehavior: "regeneration_with_reference",
        maxReferenceImages: 4,
        supportedAspectRatios: ["1:1", "4:5", "16:9", "9:16"],
        nativeOutputResolutionLabel: "1024×1024",
        masterExportResolutionLabel: "3000×3000 (Lanczos)",
        timeoutMs: 45_000,
        honestNotice: "Test provider active",
      }),
      generate: async () => {
        const inspected = inspectCoverImageBuffer(sampleSquarePng);
        return {
          ok: true,
          providerId: "gemini_image",
          model: "gemini-2.5-flash-image",
          buffer: sampleSquarePng,
          mimeType: "image/png",
          width: inspected.width || 1024,
          height: inspected.height || 1024,
          format: "PNG",
          sha256: inspected.sha256!,
          usedReferenceCount: 0,
          estimatedCostUsd: 0.04,
        };
      },
    });

    // Non-admin blocked from admin artwork routes
    const artistAdminAttempt = await apiFetch("/api/admin/artwork-studio/overview", {
      token: artist.token,
    });
    assert.equal(artistAdminAttempt.status, 403);

    // Free tier workspace still respects Pro direction gate
    const projRes = await apiFetch(`/api/admin/artwork-studio/workspaces/${wsId}/projects`, {
      method: "POST",
      token: adminToken,
      body: {
        title: "Pro Gate Check",
        visualDirectionId: "psychedelic-fantasy",
        brief: { concept: "Astral botanical moon over desert dunes." },
      },
    });
    assert.equal(projRes.status, 201);
    const projectId = projRes.json.project.id as string;

    const freeProAttempt = await apiFetch(
      `/api/admin/artwork-studio/workspaces/${wsId}/projects/${projectId}/generate`,
      { method: "POST", token: adminToken, body: {} }
    );
    assert.equal(freeProAttempt.status, 403);
    assert.equal(freeProAttempt.json.code, "PRO_TIER_REQUIRED");

    // Admin updates blocked terms & creates custom direction
    const cfgRes = await apiFetch("/api/admin/artwork-studio/config", {
      method: "PUT",
      token: adminToken,
      body: {
        blockedTerms: ["forbidden_motif"],
        dailyThrottlePerWorkspace: 10,
      },
    });
    assert.equal(cfgRes.status, 200);

    const newDirRes = await apiFetch("/api/admin/artwork-studio/directions", {
      method: "POST",
      token: adminToken,
      body: {
        name: "Cel-Shaded Benin Bronze",
        familyLabel: "Cultural Fantasy",
        visualLanguage: "Bold cel-shaded royal bronze and comic ink aura",
        tierAccess: "free",
        enabled: true,
      },
    });
    assert.equal(newDirRes.status, 201);
    const customDirId = newDirRes.json.direction.id as string;

    // Upgrade artist to Pro and test blocked term rejection + normal generation + moderation flag
    const upgradeRes = await apiFetch(`/api/admin/workspaces/${wsId}/membership`, {
      method: "POST",
      token: adminToken,
      body: { tier: "pro", reason: "Phase 28 integration test upgrade" },
    });
    assert.equal(upgradeRes.status, 200);

    const blockedAttempt = await apiFetch(
      `/api/admin/artwork-studio/workspaces/${wsId}/projects/${projectId}/generate`,
      {
        method: "POST",
        token: adminToken,
        body: { concept: "Hero standing beside forbidden_motif shrine" },
      }
    );
    assert.equal(blockedAttempt.status, 400);
    assert.equal(blockedAttempt.json.code, "BLOCKED_TERM");

    // Pro generation now succeeds
    const proOk = await apiFetch(
      `/api/admin/artwork-studio/workspaces/${wsId}/projects/${projectId}/generate`,
      {
        method: "POST",
        token: adminToken,
        body: { concept: "Astral botanical moon over midnight ocean" },
      }
    );
    assert.equal(proOk.status, 201);
    const revId = proOk.json.revision.id as string;

    // Admin flags the revision; flagged revision cannot be exported/approved
    const modRes = await apiFetch(
      `/api/admin/artwork-studio/projects/${projectId}/revisions/${revId}/moderate`,
      {
        method: "POST",
        token: adminToken,
        body: { moderationStatus: "flagged", moderationNote: "Flagged in policy test" },
      }
    );
    assert.equal(modRes.status, 200);

    const flaggedExport = await apiFetch(
      `/api/admin/artwork-studio/workspaces/${wsId}/projects/${projectId}/export`,
      {
        method: "POST",
        token: adminToken,
        body: { revisionId: revId },
      }
    );
    assert.equal(flaggedExport.status, 403);
    assert.equal(flaggedExport.json.code, "REVISION_MODERATION_FLAGGED");

    // Verify Art Direction Console exposes illustrated directions including custom admin direction
    const job = db.createProductionJob(wsId, {
      customerName: "Mansa Flow",
      identity: "artist",
      serviceId: "srv_cover_art",
      serviceName: "Custom Cover Art",
      category: "Artwork",
      stage: "brief_received",
      status: "active",
      priority: "normal",
    } as any);
    const consoleRes = await apiFetch(
      `/api/admin/production/jobs/${job.id}/art-direction/console`,
      {
        token: adminToken,
      }
    );
    assert.equal(consoleRes.status, 200);
    const recipeIds = (consoleRes.json.console?.recipes || []).map((r: any) => r.id);
    assert.ok(recipeIds.includes("editorial-monochrome"));
    assert.ok(recipeIds.includes("surreal-comic-universe"));
    assert.ok(recipeIds.includes(customDirId));
  });
});
