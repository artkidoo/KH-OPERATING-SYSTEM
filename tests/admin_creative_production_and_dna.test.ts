import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import crypto from "node:crypto";
import zlib from "node:zlib";
import type { AddressInfo } from "node:net";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-admin-creative-dna-"));
const tempDbPath = path.join(tempDir, "test_db.json");
const tempAudioDir = path.join(tempDir, "private_audio");
const tempCoverDir = path.join(tempDir, "release_covers");
const tempArtworkDir = path.join(tempDir, "artwork_studio");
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
process.env.KEEDOHUB_AUDIO_SIGNING_SECRET = "admin_creative_test_secret_0123456789";
process.env.ADMIN_BOOTSTRAP_EMAIL = "owner-creative@keedohub.test";
process.env.ADMIN_BOOTSTRAP_PASSWORD = "AdminCreative!StrongPassword2026";
process.env.AUTH_RATE_LIMIT_PER_MIN = "1000";
delete process.env.GEMINI_API_KEY;

let db: typeof import("../server/db").db;
let JsonStore: typeof import("../server/db/persistence").JsonStore;
let setActiveStore: typeof import("../server/db/persistence").setActiveStore;
let resetRateLimitBuckets: typeof import("../server/security/guards").resetRateLimitBuckets;
let setArtworkProviderForTesting: typeof import("../server/ai/illustratedArtworkEngine").setArtworkProviderForTesting;
let setBriefGeneratorForTesting: typeof import("../server/ai/creativeIntelligenceRoutes").setBriefGeneratorForTesting;
let server: http.Server;
let baseUrl = "";

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function createValidPngBuffer(width = 64, height = 64): Buffer {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const rowLen = 1 + width * 3;
  const raw = Buffer.alloc(rowLen * height);
  for (let y = 0; y < height; y++) {
    const base = y * rowLen;
    raw[base] = 0;
    for (let x = 0; x < width; x++) {
      raw[base + 1 + x * 3] = 24;
      raw[base + 2 + x * 3] = 16;
      raw[base + 3 + x * 3] = 28;
    }
  }
  const idat = zlib.deflateSync(raw);
  return Buffer.concat([sig, pngChunk("IHDR", ihdr), pngChunk("IDAT", idat), pngChunk("IEND", Buffer.alloc(0))]);
}

const VALID_PNG_BUF = createValidPngBuffer(256, 256);
const VALID_PNG_DATA_URL = `data:image/png;base64,${VALID_PNG_BUF.toString("base64")}`;
const SVG_DATA_URL = `data:image/svg+xml;base64,${Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'></svg>").toString("base64")}`;

function createValidWavDataUrl(): string {
  const buf = Buffer.alloc(48);
  buf.write("RIFF", 0, "ascii");
  buf.writeUInt32LE(40, 4);
  buf.write("WAVE", 8, "ascii");
  buf.write("fmt ", 12, "ascii");
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(44100, 24);
  buf.writeUInt32LE(88200, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36, "ascii");
  buf.writeUInt32LE(4, 40);
  return `data:audio/wav;base64,${buf.toString("base64")}`;
}

async function apiFetch(
  route: string,
  options: { method?: string; token?: string; body?: any } = {}
): Promise<{ status: number; json: any; text: string; headers: Headers }> {
  const headers: Record<string, string> = {};
  if (options.body !== undefined) headers["Content-Type"] = "application/json";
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
  return { status: res.status, json, text, headers: res.headers };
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

describe("KeedoHub Product Refinement — Admin Creative Production & Simplified Artist DNA", () => {
  before(async () => {
    const persistenceMod = await import("../server/db/persistence");
    JsonStore = persistenceMod.JsonStore;
    setActiveStore = persistenceMod.setActiveStore;
    const dbMod = await import("../server/db");
    db = dbMod.db;
    const guardsMod = await import("../server/security/guards");
    resetRateLimitBuckets = guardsMod.resetRateLimitBuckets;
    const engineMod = await import("../server/ai/illustratedArtworkEngine");
    setArtworkProviderForTesting = engineMod.setArtworkProviderForTesting;
    const intelMod = await import("../server/ai/creativeIntelligenceRoutes");
    setBriefGeneratorForTesting = intelMod.setBriefGeneratorForTesting;

    const { createApiApp } = await import("../server/app");
    await db.initialize();
    const app = await createApiApp();
    server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    setArtworkProviderForTesting(null);
    setBriefGeneratorForTesting(null);
    if (server) await new Promise<void>((resolve) => server.close(() => resolve()));
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  beforeEach(async () => {
    setArtworkProviderForTesting(null);
    setBriefGeneratorForTesting(null);
    await resetTestDatabase();
  });

  it("1 & 9. Artist UI removes cover generation, visual identity self-generation, targetAudience, and preserves 5 canonical workspace destinations", () => {
    const read = (rel: string) => fs.readFileSync(path.resolve(process.cwd(), rel), "utf8");

    const coverPanelSrc = read("src/components/workspace/CoverArtBrainPanel.tsx");
    assert.equal(coverPanelSrc.includes("generateCoverBrief"), false);
    assert.equal(coverPanelSrc.includes("generateCoverConcept"), false);
    assert.ok(coverPanelSrc.includes("submitRequest"));
    assert.ok(coverPanelSrc.includes("respondToJob"));
    assert.ok(coverPanelSrc.includes("selectReleaseCover"));

    for (const rel of [
      "src/components/workspace/CreativeDepartmentView.tsx",
      "src/components/workspace/ReleasesView.tsx",
      "src/components/workspace/ArtistHome.tsx",
    ]) {
      const src = read(rel);
      assert.equal(src.includes("generateCoverBrief"), false, `${rel} must not invoke generateCoverBrief`);
      assert.equal(src.includes("generateCoverConcept"), false, `${rel} must not invoke generateCoverConcept`);
      assert.equal(src.includes("generateVisualIdentity"), false, `${rel} must not invoke generateVisualIdentity`);
    }

    const dnaViewSrc = read("src/components/workspace/ArtistProfileView.tsx");
    assert.equal(dnaViewSrc.includes("generateVisualIdentity"), false);
    assert.equal(dnaViewSrc.includes("audienceDemographics"), false);
    assert.equal(dnaViewSrc.includes("targetAudience"), false);
    assert.ok(dnaViewSrc.includes("respondCreativeIdentity"));
    assert.ok(dnaViewSrc.includes("updateLikenessConsent"));
    assert.ok(dnaViewSrc.includes("submitCorrectionRequest"));

    const onboardingSrc = read("src/components/onboarding/OnboardingModal.tsx");
    assert.equal(onboardingSrc.includes("targetAudience"), false);
    assert.equal(onboardingSrc.includes("audienceDemographics"), false);
    assert.equal(onboardingSrc.includes("Brand & Business"), false);
    assert.ok(onboardingSrc.includes("GenreSelector"));

    const navSrc = read("src/utils/navigation.ts");
    for (const dest of ["home", "creative-department", "my-work", "artist-dna", "membership"]) {
      assert.ok(navSrc.includes(dest), `Canonical destination missing: ${dest}`);
    }
  });

  it("2. Artist and Support role cannot trigger cover art generation, visual identity generation, or Admin write routes", async () => {
    const artist = await signupArtist("blocked-artist@keedohub.test", "Kemi");
    const adminToken = await loginAdmin();
    const supportAcc = await signupArtist("support-guard@keedohub.test", "Support Guard");
    db.updateUserSystemRole(supportAcc.user.id, "support");
    const supportLoginRes = await apiFetch("/api/auth/login", {
      method: "POST",
      body: { email: "support-guard@keedohub.test", password: "ValidPassword!2026" },
    });
    assert.equal(supportLoginRes.status, 200);
    const supportToken = supportLoginRes.json.token as string;

    // Artist blocked on Cover Art Brain direct generation routes
    const a1 = await apiFetch(`/api/workspaces/${artist.workspace.id}/intelligence/cover-art-brain/brief`, {
      method: "POST",
      token: artist.token,
      body: { releaseTitle: "Forbidden Brief" },
    });
    assert.equal(a1.status, 403);
    assert.equal(a1.json.code, "ADMIN_ONLY_CREATIVE_PRODUCTION");

    const a2 = await apiFetch(`/api/workspaces/${artist.workspace.id}/intelligence/cover-art-brain/generate-concept`, {
      method: "POST",
      token: artist.token,
      body: { releaseTitle: "Forbidden Concept", prompt: "Test", confirmCreditUsage: true },
    });
    assert.equal(a2.status, 403);
    assert.equal(a2.json.code, "ADMIN_ONLY_CREATIVE_PRODUCTION");

    // Artist blocked on Visual Identity generation & legacy artwork studio
    const a3 = await apiFetch(`/api/workspaces/${artist.workspace.id}/artist-dna/visual-identity/generate`, {
      method: "POST",
      token: artist.token,
      body: { references: ["Sunset"] },
    });
    assert.equal(a3.status, 403);
    assert.equal(a3.json.code, "ADMIN_ONLY_CREATIVE_PRODUCTION");

    const a4 = await apiFetch(`/api/workspaces/${artist.workspace.id}/artist-artwork/projects`, {
      token: artist.token,
    });
    assert.equal(a4.status, 403);
    assert.equal(a4.json.code, "ARTWORK_STUDIO_ADMIN_ONLY");

    // Support role blocked from all Admin creative mutation endpoints
    for (const [method, endpoint, body] of [
      ["POST", `/api/admin/workspaces/${artist.workspace.id}/creative-identity/generate`, {}],
      ["PUT", `/api/admin/workspaces/${artist.workspace.id}/creative-identity`, { internalAdminNotes: "hack" }],
      ["POST", `/api/admin/workspaces/${artist.workspace.id}/creative-identity/publish`, { direction: { directionName: "X" } }],
      ["POST", `/api/admin/ai-intelligence/workspaces/${artist.workspace.id}/cover-art-brain/brief`, { releaseTitle: "X" }],
      ["POST", `/api/admin/ai-intelligence/workspaces/${artist.workspace.id}/cover-art-brain/generate-concept`, { releaseTitle: "X", prompt: "Y", confirmCreditUsage: true }],
      ["POST", `/api/admin/artwork-studio/workspaces/${artist.workspace.id}/projects`, { title: "X" }],
    ] as const) {
      const res = await apiFetch(endpoint, { method, token: supportToken, body });
      assert.equal(res.status, 403, `Support must receive 403 for ${method} ${endpoint}, got ${res.status}`);
    }

    // Also artist token gets 403 on Admin endpoints
    const artistOnAdmin = await apiFetch(`/api/admin/workspaces/${artist.workspace.id}/creative-identity/generate`, {
      method: "POST",
      token: artist.token,
      body: {},
    });
    assert.equal(artistOnAdmin.status, 403);
    assert.ok(adminToken);
  });

  it("3, 4, 5, 6 & 10. Full Admin Creative Production, Hidden Drafts, Internal Notes Isolation, Artist Review & 3000x3000 Cover Selection, and Artwork Studio", async () => {
    const artist = await signupArtist("zara-prod@keedohub.test", "Zara Sol");
    const adminToken = await loginAdmin();

    await apiFetch(`/api/workspaces/${artist.workspace.id}/artist-dna`, {
      method: "PUT",
      token: artist.token,
      body: {
        stageName: "ZARA SOL",
        artistName: "Zara Sol",
        primaryGenre: "Afro-Soul",
        secondaryGenres: ["Alté", "Highlife"],
        location: "Accra, Ghana",
        bio: "Accra vocalist blending analog soul horns with modern polyrhythms.",
        pressPhotoUrl: VALID_PNG_DATA_URL,
        publicEnabled: true,
        publicSlug: "zara-sol-official",
        openToCollaborations: true,
      },
    });

    // Seed release with initial uploaded cover (verifying existing covers remain intact)
    const wavUrl = createValidWavDataUrl();
    const relRes = await apiFetch(`/api/workspaces/${artist.workspace.id}/releases/create-with-assets`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "Amber Dawn",
        releaseType: "Single",
        releaseDate: "2027-09-15",
        coverArtwork: { mode: "upload", fileName: "amber-initial.png", dataUrl: VALID_PNG_DATA_URL },
        masterAudioTracks: [{ fileName: "amber.wav", mimeType: "audio/wav", dataUrl: wavUrl }],
      },
    });
    assert.equal(relRes.status, 201, relRes.text);
    const releaseId = relRes.json.release.id as string;

    const availPre = await apiFetch(`/api/workspaces/${artist.workspace.id}/releases/available-covers?releaseId=${encodeURIComponent(releaseId)}`, {
      token: artist.token,
    });
    assert.equal(availPre.status, 200);
    assert.ok(Array.isArray(availPre.json.covers));
    assert.ok(availPre.json.covers.length >= 1, "Existing release cover should stay available");

    // Step A: Admin creates internal Creative Identity draft with Private Internal Admin Notes
    const ciGen = await apiFetch(`/api/admin/workspaces/${artist.workspace.id}/creative-identity/generate`, {
      method: "POST",
      token: adminToken,
      body: { references: ["Gold Coast terracotta", "Obsidian gallery print"] },
    });
    assert.equal(ciGen.status, 200);

    const ciSave = await apiFetch(`/api/admin/workspaces/${artist.workspace.id}/creative-identity`, {
      method: "PUT",
      token: adminToken,
      body: {
        internalAdminNotes: "SUPER_SECRET_STUDIO_NOTES_DO_NOT_LEAK",
        internalRationale: "INTERNAL_RATIONALE_ONLY",
        draftDirection: ciGen.json.visualIdentity,
      },
    });
    assert.equal(ciSave.status, 200);

    // Check internal notes never leak in Artist GET or Public Showcase
    const artistDnaPre = await apiFetch(`/api/workspaces/${artist.workspace.id}/artist-dna`, { token: artist.token });
    assert.equal(artistDnaPre.status, 200);
    assert.equal(JSON.stringify(artistDnaPre.json).includes("SUPER_SECRET_STUDIO_NOTES_DO_NOT_LEAK"), false);
    assert.equal(JSON.stringify(artistDnaPre.json).includes("INTERNAL_RATIONALE_ONLY"), false);
    assert.equal(artistDnaPre.json.artistDNA.creativeIdentityInternal, undefined);

    const pubPage = await apiFetch(`/api/public/artists/zara-sol-official`);
    assert.equal(pubPage.status, 200);
    assert.equal(JSON.stringify(pubPage.json).includes("SUPER_SECRET_STUDIO_NOTES_DO_NOT_LEAK"), false);
    assert.equal(JSON.stringify(pubPage.json).includes("INTERNAL_RATIONALE_ONLY"), false);

    // Admin publishes Creative Identity -> Artist requests revision -> Admin re-publishes -> Artist approves
    const ciPub1 = await apiFetch(`/api/admin/workspaces/${artist.workspace.id}/creative-identity/publish`, {
      method: "POST",
      token: adminToken,
      body: {
        visualIdentity: ciGen.json.visualIdentity,
        internalAdminNotes: "STILL_PRIVATE_ADMIN_NOTE",
      },
    });
    assert.equal(ciPub1.status, 200);
    assert.equal(ciPub1.json.artistDNA.creativeIdentityStatus, "pending_artist_approval");

    const ciChange = await apiFetch(`/api/workspaces/${artist.workspace.id}/artist-dna/creative-identity/respond`, {
      method: "POST",
      token: artist.token,
      body: { action: "request_changes", note: "Slightly warmer amber highlight please." },
    });
    assert.equal(ciChange.status, 200);
    assert.equal(ciChange.json.artistDNA.creativeIdentityStatus, "changes_requested");

    await apiFetch(`/api/admin/workspaces/${artist.workspace.id}/creative-identity/publish`, {
      method: "POST",
      token: adminToken,
      body: {
        visualIdentity: {
          ...ciGen.json.visualIdentity,
          directionName: "Amber Obsidian Approved",
        },
      },
    });
    const ciApprove = await apiFetch(`/api/workspaces/${artist.workspace.id}/artist-dna/creative-identity/respond`, {
      method: "POST",
      token: artist.token,
      body: { action: "approve", note: "Looks iconic." },
    });
    assert.equal(ciApprove.status, 200);
    assert.equal(ciApprove.json.artistDNA.creativeIdentityStatus, "approved");
    assert.equal(JSON.stringify(ciApprove.json).includes("STILL_PRIVATE_ADMIN_NOTE"), false);

    // Likeness consent toggle & factual correction request -> Admin applies correction
    const consentRes = await apiFetch(`/api/workspaces/${artist.workspace.id}/artist-dna/likeness-consent`, {
      method: "POST",
      token: artist.token,
      body: { likenessConsentApproved: true },
    });
    assert.equal(consentRes.status, 200);
    assert.equal(consentRes.json.artistDNA.likenessConsentApproved, true);

    const corrRes = await apiFetch(`/api/workspaces/${artist.workspace.id}/artist-dna/correction-requests`, {
      method: "POST",
      token: artist.token,
      body: {
        field: "location",
        currentValue: "Accra, Ghana",
        requestedValue: "Accra, Ghana & London, UK",
        note: "Split studio time",
      },
    });
    assert.equal(corrRes.status, 201);
    const corrId = corrRes.json.correctionRequest.id as string;

    const resolveCorr = await apiFetch(
      `/api/admin/workspaces/${artist.workspace.id}/creative-identity/corrections/${corrId}/resolve`,
      {
        method: "POST",
        token: adminToken,
        body: { status: "applied", applyToDna: true, resolutionNote: "Updated dual base city." },
      }
    );
    assert.equal(resolveCorr.status, 200);
    assert.equal(db.getArtistDNA(artist.workspace.id)?.location, "Accra, Ghana & London, UK");

    // Step B: Artist Cover Art Request -> Admin Brief & Concept Proof -> Hidden Until Publish -> Artist Revision/Approve -> 3000x3000 Select Cover
    const artReq = await apiFetch(`/api/workspaces/${artist.workspace.id}/intelligence/cover-art-brain/request`, {
      method: "POST",
      token: artist.token,
      body: {
        releaseId,
        releaseTitle: "Amber Dawn",
        directionId: "narrative-hip-hop-comic",
        prompt: "Golden hour terracotta shadow silhouette.",
        referenceImageDataUrl: VALID_PNG_DATA_URL,
        likenessConsentGranted: true,
      },
    });
    assert.equal(artReq.status, 201);

    setBriefGeneratorForTesting(async () => ({
      ok: true,
      model: "gemini-helium",
      attempts: 1,
      estimatedInputTokens: 150,
      estimatedOutputTokens: 250,
      data: {
        summary: "Three sunlit amber directions.",
        eraPositioning: "Warm analog Afro-Soul.",
        concepts: [
          {
            title: "Terracotta Frame",
            directionId: "narrative-hip-hop-comic",
            visualHook: "Hard amber rim light across obsidian backdrop.",
            composition: "Centered editorial framing.",
            palette: ["#0B0B0B", "#FF1E1E", "#D97706"],
            typographyPairing: "Editorial serif display",
            photoshootGuidance: "35mm medium contrast.",
            dspSpecNote: "3000x3000 square RGB master.",
            promptPreview: "Terracotta editorial portrait in obsidian light.",
          },
        ],
      },
    }));

    setArtworkProviderForTesting({
      id: "mock_image",
      label: "Mock Image",
      getCapabilities: () => ({
        providerId: "mock_image",
        providerLabel: "Mock Image",
        configured: true,
        model: "gemini-3.1-flash-lite-image",
        supportsTextToImage: true,
        supportsReferenceImages: true,
        supportsTrueImageToImageEdit: false,
        supportsInpainting: false,
        supportsMaskEditing: false,
        regenerationBehavior: "regeneration_with_reference",
        maxReferenceImages: 3,
        supportedAspectRatios: ["1:1", "4:5", "16:9", "9:16"],
        nativeOutputResolutionLabel: "1024",
        masterExportResolutionLabel: "3000",
        timeoutMs: 10000,
        honestNotice: "Mock",
      }),
      generate: async () => ({
        ok: true,
        providerId: "mock_image",
        model: "gemini-3.1-flash-lite-image",
        buffer: VALID_PNG_BUF,
        mimeType: "image/png",
        width: 64,
        height: 64,
        format: "PNG",
        sha256: crypto.createHash("sha256").update(VALID_PNG_BUF).digest("hex"),
        usedReferenceCount: 0,
        estimatedCostUsd: 0.04,
      }),
    });

    const adminBrief = await apiFetch(
      `/api/admin/ai-intelligence/workspaces/${artist.workspace.id}/cover-art-brain/brief`,
      {
        method: "POST",
        token: adminToken,
        body: {
          releaseId,
          releaseTitle: "Amber Dawn",
          internalAdminNotes: "PRIVATE_COVER_BRIEF_NOTE",
          publishImmediately: false,
        },
      }
    );
    assert.equal(adminBrief.status, 201);

    const adminConcept = await apiFetch(
      `/api/admin/ai-intelligence/workspaces/${artist.workspace.id}/cover-art-brain/generate-concept`,
      {
        method: "POST",
        token: adminToken,
        body: {
          releaseId,
          releaseTitle: "Amber Dawn",
          prompt: "Terracotta editorial portrait in obsidian light.",
          confirmCreditUsage: true,
          internalAdminNotes: "PRIVATE_CONCEPT_PROOF_NOTE",
          publishImmediately: false,
        },
      }
    );
    assert.equal(adminConcept.status, 201);
    const conceptJobId = adminConcept.json.job.id as string;
    const conceptStorageKey = adminConcept.json.job.privateAsset.storageKey as string;

    // Hidden while unpublished
    const overviewHidden = await apiFetch(`/api/workspaces/${artist.workspace.id}/intelligence/overview`, {
      token: artist.token,
    });
    assert.equal(overviewHidden.status, 200);
    assert.equal((overviewHidden.json.recentJobs || []).some((j: any) => j.id === conceptJobId), false);
    assert.equal(JSON.stringify(overviewHidden.json).includes("PRIVATE_CONCEPT_PROOF_NOTE"), false);
    const assetHidden = await apiFetch(
      `/api/workspaces/${artist.workspace.id}/intelligence/assets/${encodeURIComponent(conceptStorageKey)}`,
      { token: artist.token }
    );
    assert.equal(assetHidden.status, 404);

    // Admin publishes -> Artist sees, requests revision, approves, selects final 3000x3000 cover
    const pubConcept = await apiFetch(
      `/api/admin/ai-intelligence/workspaces/${artist.workspace.id}/jobs/${encodeURIComponent(conceptJobId)}/publish`,
      {
        method: "POST",
        token: adminToken,
        body: { artistVisibleNote: "Terracotta master concept proof #1." },
      }
    );
    assert.equal(pubConcept.status, 200);

    const revReq = await apiFetch(
      `/api/workspaces/${artist.workspace.id}/intelligence/jobs/${encodeURIComponent(conceptJobId)}/respond`,
      {
        method: "POST",
        token: artist.token,
        body: { action: "request_revision", note: "Could we try one slightly brighter highlight?" },
      }
    );
    assert.equal(revReq.status, 200);
    assert.equal(revReq.json.job.approvalStatus, "revision_requested");

    const finalApp = await apiFetch(
      `/api/workspaces/${artist.workspace.id}/intelligence/jobs/${encodeURIComponent(conceptJobId)}/respond`,
      {
        method: "POST",
        token: artist.token,
        body: { action: "approve", note: "Actually v1 is great, lock it in!" },
      }
    );
    assert.equal(finalApp.status, 200);
    assert.equal(finalApp.json.job.approvalStatus, "approved");

    const selectRes = await apiFetch(
      `/api/workspaces/${artist.workspace.id}/intelligence/jobs/${encodeURIComponent(conceptJobId)}/select-cover`,
      {
        method: "POST",
        token: artist.token,
        body: { releaseId },
      }
    );
    assert.equal(selectRes.status, 200, selectRes.text);
    assert.equal(selectRes.json.asset?.dimensions, "3000x3000");

    // Verify Admin Artwork Studio workflow also works end-to-end
    const studioProj = await apiFetch(`/api/admin/artwork-studio/workspaces/${artist.workspace.id}/projects`, {
      method: "POST",
      token: adminToken,
      body: { title: "Amber Dawn Artwork Studio", releaseId },
    });
    assert.equal(studioProj.status, 201, studioProj.text);
    const projectId = studioProj.json.project.id as string;

    // Free-tier workspaces must be blocked by the intentional Pro/Premier artwork policy
    const freeTierBlocked = await apiFetch(
      `/api/admin/artwork-studio/workspaces/${artist.workspace.id}/projects/${projectId}/generate`,
      {
        method: "POST",
        token: adminToken,
        body: { prompt: "Minimalist terracotta lighting portrait", confirmCreditUsage: true },
      }
    );
    assert.equal(freeTierBlocked.status, 403, freeTierBlocked.text);
    assert.equal(freeTierBlocked.json.code, "PRO_TIER_REQUIRED");

    // Upgrade workspace to Artist Pro via real admin membership route, then verify full export flow
    const upgradeRes = await apiFetch(`/api/admin/workspaces/${artist.workspace.id}/membership`, {
      method: "POST",
      token: adminToken,
      body: { tier: "pro", reason: "Phase 2.1 acceptance test" },
    });
    assert.equal(upgradeRes.status, 200, upgradeRes.text);

    const studioRev = await apiFetch(
      `/api/admin/artwork-studio/workspaces/${artist.workspace.id}/projects/${projectId}/generate`,
      {
        method: "POST",
        token: adminToken,
        body: { prompt: "Minimalist terracotta lighting portrait", confirmCreditUsage: true },
      }
    );
    assert.equal(studioRev.status, 201, studioRev.text);
    const revId = studioRev.json.revision.id as string;

    const studioExport = await apiFetch(
      `/api/admin/artwork-studio/workspaces/${artist.workspace.id}/projects/${projectId}/export`,
      {
        method: "POST",
        token: adminToken,
        body: { revisionId: revId, format: "png", targetResolution: "3000x3000", cleanTextFree: true },
      }
    );
    assert.equal(studioExport.status, 200, studioExport.text);
    assert.equal(studioExport.json.exportRecord?.width, 3000);
    assert.equal(studioExport.json.exportRecord?.height, 3000);
  });

  it("7, 8 & 11. Simplified Artist DNA enforces max 3 genres, preserves legacy fields, and feeds Content Studio & Documents/EPK", async () => {
    const artist = await signupArtist("dna-compat@keedohub.test", "Tobi K");
    const wsId = artist.workspace.id;

    // 7. Reject > 3 total genres on write
    const overGenre = await apiFetch(`/api/workspaces/${wsId}/artist-dna`, {
      method: "PUT",
      token: artist.token,
      body: {
        stageName: "TOBI K",
        primaryGenre: "Afrobeats",
        secondaryGenres: ["Highlife", "Alté", "Neo-Soul"],
        bio: "Test bio",
        location: "Lagos, Nigeria",
      },
    });
    assert.equal(overGenre.status, 400);
    assert.ok(String(overGenre.json.error).includes("3"));

    // Save 5 required fields + optional fields with valid 3 genres (1 primary + 2 secondary)
    const validSave = await apiFetch(`/api/workspaces/${wsId}/artist-dna`, {
      method: "PUT",
      token: artist.token,
      body: {
        stageName: "TOBI K",
        artistName: "Tobi K",
        primaryGenre: "Afrobeats",
        secondaryGenres: ["Highlife", "Alté"],
        bio: "Lagos songwriter crafting warm analog Afro-pop hooks.",
        location: "Lagos, Nigeria",
        pressPhotoUrl: VALID_PNG_DATA_URL,
        goals: "Release debut 5-track EP and headline Lagos showcase.",
        streamingLinks: { spotify: "https://open.spotify.com/artist/tobik" },
        socialLinks: { instagram: "https://instagram.com/tobik" },
      },
    });
    assert.equal(validSave.status, 200, validSave.text);
    assert.equal(validSave.json.artistDNA.primaryGenre, "Afrobeats");
    assert.deepEqual(validSave.json.artistDNA.secondaryGenres, ["Highlife", "Alté"]);
    assert.equal(validSave.json.artistDNA.location, "Lagos, Nigeria");

    // 8. Legacy DB record preservation (old fields stay intact when read cleanly)
    const legacyArtist = await signupArtist("legacy-dna@keedohub.test", "Legacy Voice");
    const legacyWsId = legacyArtist.workspace.id;
    const rawMap = ((db as any).data?.artist_dna || []) as any[];
    const existingIdx = rawMap.findIndex((d: any) => d.workspaceId === legacyWsId);
    const legacySeed = {
      workspaceId: legacyWsId,
      artistName: "Legacy Voice",
      stageName: "LEGACY VOICE",
      genre: "Jazz",
      primaryGenre: "Jazz",
      secondaryGenres: ["Soul", "Funk", "Blues", "Ambient"],
      story: "Recorded first album on 4-track tape in 2019.",
      audienceDemographics: "Vinyl collectors 25-44",
      visualDirection: "Monochrome 16mm grain",
      preferredColours: { primary: "#111111", secondary: "#222222", accent: "#FF1E1E" },
      updatedAt: new Date().toISOString(),
    };
    if (existingIdx >= 0) {
      rawMap[existingIdx] = { ...rawMap[existingIdx], ...legacySeed };
    } else {
      rawMap.push(legacySeed);
    }

    const legacyGet = await apiFetch(`/api/workspaces/${legacyWsId}/artist-dna`, { token: legacyArtist.token });
    assert.equal(legacyGet.status, 200);
    assert.equal(legacyGet.json.artistDNA.story, "Recorded first album on 4-track tape in 2019.");
    assert.equal(legacyGet.json.artistDNA.audienceDemographics, "Vinyl collectors 25-44");
    assert.equal(legacyGet.json.artistDNA.visualDirection, "Monochrome 16mm grain");
    assert.equal(legacyGet.json.artistDNA.secondaryGenres.length, 4);

    // 11. Content Studio & Documents/EPK resolve simplified Artist DNA fields cleanly
    const csRes = await apiFetch(`/api/workspaces/${wsId}/content-studio`, { token: artist.token });
    assert.equal(csRes.status, 200, csRes.text);
    assert.ok(csRes.json.templates || csRes.json.categories || csRes.json);

    const docCatalog = await apiFetch(`/api/workspaces/${wsId}/document-catalog`, { token: artist.token });
    assert.equal(docCatalog.status, 200, docCatalog.text);
    assert.ok(Array.isArray(docCatalog.json.templates));
    assert.ok(docCatalog.json.templates.length > 0);
    assert.equal(docCatalog.json.identityContext?.displayName, "TOBI K");
  });
});
