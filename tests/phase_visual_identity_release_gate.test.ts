import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import type { AddressInfo } from "node:net";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-vi-gate-test-"));
const tempDbPath = path.join(tempDir, "vi_gate_db.json");
const tempAudioDir = path.join(tempDir, "private_audio");
const tempCoverDir = path.join(tempDir, "release_covers");
const tempCampaignMediaDir = path.join(tempDir, "campaign_media");
fs.mkdirSync(tempAudioDir, { recursive: true });
fs.mkdirSync(tempCoverDir, { recursive: true });
fs.mkdirSync(tempCampaignMediaDir, { recursive: true });

process.env.NODE_ENV = "test";
process.env.ALLOW_DEMO_MODE = "false";
process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;
process.env.KEEDOHUB_PRIVATE_AUDIO_DIR = tempAudioDir;
process.env.KEEDOHUB_COVER_DIR = tempCoverDir;
process.env.KEEDOHUB_CAMPAIGN_MEDIA_DIR = tempCampaignMediaDir;
process.env.KEEDOHUB_AUDIO_SIGNING_SECRET = "vi_gate_test_signing_secret_0123456789";
process.env.ADMIN_BOOTSTRAP_EMAIL = "ops-admin-vi-gate@keedohub.test";
process.env.ADMIN_BOOTSTRAP_PASSWORD = "ViGateSuperPassword!99";
process.env.AUTH_RATE_LIMIT_PER_MIN = "1000";
delete process.env.GEMINI_API_KEY;

let db: typeof import("../server/db").db;
let JsonStore: typeof import("../server/db/persistence").JsonStore;
let setActiveStore: typeof import("../server/db/persistence").setActiveStore;
let resetRateLimitBuckets: typeof import("../server/security/guards").resetRateLimitBuckets;
let server: http.Server;
let baseUrl = "";

import zlib from "node:zlib";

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

function createValidPngDataUrl(width = 256, height = 256): string {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB color
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const rowLen = 1 + width * 3;
  const raw = Buffer.alloc(rowLen * height);
  for (let y = 0; y < height; y++) {
    const base = y * rowLen;
    raw[base] = 0; // filter none
    for (let x = 0; x < width; x++) {
      raw[base + 1 + x * 3] = 20;
      raw[base + 2 + x * 3] = 22;
      raw[base + 3 + x * 3] = 26;
    }
  }
  const idat = zlib.deflateSync(raw);
  const png = Buffer.concat([sig, pngChunk("IHDR", ihdr), pngChunk("IDAT", idat), pngChunk("IEND", Buffer.alloc(0))]);
  return `data:image/png;base64,${png.toString("base64")}`;
}

const VALID_PNG_DATA_URL = createValidPngDataUrl(256, 256);

// Valid minimal PCM WAV header + silent sample frame (48 bytes total)
function createValidWavDataUrl(): string {
  const buf = Buffer.alloc(48);
  buf.write("RIFF", 0, "ascii");
  buf.writeUInt32LE(40, 4);
  buf.write("WAVE", 8, "ascii");
  buf.write("fmt ", 12, "ascii");
  buf.writeUInt32LE(16, 16); // PCM chunk size
  buf.writeUInt16LE(1, 20); // PCM format
  buf.writeUInt16LE(1, 22); // mono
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

describe("KEEDOHUB — VISUAL IDENTITY CREATIVE BRAIN & MANDATORY RELEASE ASSET GATE", () => {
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

  it("1. Admin Creative Identity generates grounded proposals, preserves prior approved spec until artist approval, strips internal notes, and feeds Creative Memory & Releases", async () => {
    const { token, workspace } = await signupArtist("ziko-visual@keedohub.test", "Ziko Lomoyen");
    const adminToken = await loginAdmin();

    // Seed Artist DNA essentials
    const dnaSave = await apiFetch(`/api/workspaces/${workspace.id}/artist-dna`, {
      method: "PUT",
      token,
      body: {
        stageName: "Ziko Lomoyen",
        primaryGenre: "Afro-Fusion",
        secondaryGenres: ["Alté", "Soul"],
        bio: "Lagos-born vocalist fusing nocturnal West African percussion with architectural soul.",
        location: "Lagos, Nigeria",
        pressPhotoUrl: VALID_PNG_DATA_URL,
        thingsToAvoid: ["Neon cartoon mascot art"],
      },
    });
    assert.equal(dnaSave.status, 200, dnaSave.text);

    // Artist direct visual identity generation is forbidden
    const directBlock = await apiFetch(`/api/workspaces/${workspace.id}/artist-dna/visual-identity/generate`, {
      method: "POST",
      token,
      body: { references: ["Obsidian vinyl sleeves"] },
    });
    assert.equal(directBlock.status, 403);
    assert.equal(directBlock.json.code, "ADMIN_ONLY_CREATIVE_PRODUCTION");

    // Admin generates internal Creative Identity proposal #1
    const gen1 = await apiFetch(`/api/admin/workspaces/${workspace.id}/creative-identity/generate`, {
      method: "POST",
      token: adminToken,
      body: {
        references: ["Fela shrine bronze", "Obsidian vinyl sleeves"],
        evolutionNotes: "Architectural shadows with crimson brass highlights",
        internalAdminNotes: "INTERNAL_ADMIN_ONLY_CURATION",
      },
    });
    assert.equal(gen1.status, 200, gen1.text);
    assert.equal(gen1.json.artistDNA.creativeIdentityStatus, "draft_internal");
    const draftSpec = gen1.json.visualIdentity;
    assert.ok(draftSpec.directionName);
    assert.ok(draftSpec.colorPalette?.primary);
    assert.ok(draftSpec.typographyDirection?.headingFont);
    assert.ok(Array.isArray(draftSpec.groundedSignalsUsed));
    assert.equal(gen1.json.previousApprovedPreserved, false);

    // Internal notes & unpublished draft never appear in artist GET
    const prePubCheck = await apiFetch(`/api/workspaces/${workspace.id}/artist-dna`, { token });
    assert.equal(prePubCheck.status, 200);
    assert.equal(JSON.stringify(prePubCheck.json).includes("INTERNAL_ADMIN_ONLY_CURATION"), false);
    assert.equal(prePubCheck.json.artistDNA.creativeIdentityInternal, undefined);

    // Admin publishes customized Creative Identity #1 for artist approval
    const customSpec = {
      ...draftSpec,
      directionName: "Nocturne Obsidian",
      colorPalette: {
        primary: "#FF1E1E",
        secondary: "#C4A35A",
        accent: "#F4F1EA",
        canvas: "#0A0A0C",
        ink: "#FFFFFF",
      },
    };
    const pub1 = await apiFetch(`/api/admin/workspaces/${workspace.id}/creative-identity/publish`, {
      method: "POST",
      token: adminToken,
      body: {
        visualIdentity: customSpec,
        artistSummaryNote: "Custom Nocturne Obsidian visual identity prepared for Ziko.",
        internalAdminNotes: "INTERNAL_ADMIN_ONLY_CURATION",
      },
    });
    assert.equal(pub1.status, 200, pub1.text);
    assert.equal(pub1.json.artistDNA.creativeIdentityStatus, "pending_artist_approval");

    // Artist approves published Creative Identity
    const app1 = await apiFetch(`/api/workspaces/${workspace.id}/artist-dna/creative-identity/respond`, {
      method: "POST",
      token,
      body: { action: "approve", note: "Approved Nocturne Obsidian." },
    });
    assert.equal(app1.status, 200, app1.text);
    assert.equal(app1.json.visualIdentity.status, "approved");
    assert.equal(app1.json.visualIdentity.directionName, "Nocturne Obsidian");
    assert.equal(app1.json.artistDNA.visualIdentity.status, "approved");

    // Verify Creative Memory captured visual item and brandColors
    const mem = db.getCreativeMemory(workspace.id);
    assert.ok(mem, "CreativeMemory should exist after visual identity approval");
    const visualMemItems = db.getCreativeMemoryItems(workspace.id).filter((i) => (i.tags || []).includes("visual-identity"));
    assert.ok(visualMemItems.length >= 1, "Visual memory item should be recorded");
    assert.ok((mem.brandColors || []).some((c) => c.hex === "#FF1E1E"));

    // Admin generates internal proposal #2 — MUST NOT overwrite approved #1 in stored Artist DNA!
    const gen2 = await apiFetch(`/api/admin/workspaces/${workspace.id}/creative-identity/generate`, {
      method: "POST",
      token: adminToken,
      body: {
        seedOffset: 1,
        evolutionNotes: "Daylight brutalist limestone textures",
      },
    });
    assert.equal(gen2.status, 200, gen2.text);
    assert.equal(gen2.json.previousApprovedPreserved, true);

    const dnaCheck = await apiFetch(`/api/workspaces/${workspace.id}/artist-dna`, { token });
    assert.equal(dnaCheck.status, 200);
    assert.equal(dnaCheck.json.artistDNA.visualIdentity.status, "approved");
    assert.equal(dnaCheck.json.artistDNA.visualIdentity.directionName, "Nocturne Obsidian");
    assert.equal(JSON.stringify(dnaCheck.json).includes("INTERNAL_ADMIN_ONLY_CURATION"), false);
  });

  it("2. Atomic create-with-assets rejects missing audio, missing cover, and SVG covers with zero partial DB releases, then succeeds atomically with valid PNG + WAV", async () => {
    const { token, workspace } = await signupArtist("atomic-rel@keedohub.test", "Temson");
    const wavDataUrl = createValidWavDataUrl();

    // Case A: Missing Master Audio -> 400 RELEASE_CORE_ASSETS_REQUIRED & zero releases created
    const missingAudioRes = await apiFetch(`/api/workspaces/${workspace.id}/releases/create-with-assets`, {
      method: "POST",
      token,
      body: {
        title: "No Audio Release",
        releaseType: "Single",
        releaseDate: "2026-10-10",
        coverArtwork: { mode: "upload", fileName: "cover.png", dataUrl: VALID_PNG_DATA_URL },
        masterAudioTracks: [],
      },
    });
    assert.equal(missingAudioRes.status, 400, missingAudioRes.text);
    assert.equal(missingAudioRes.json.code, "RELEASE_CORE_ASSETS_REQUIRED");
    assert.ok(missingAudioRes.json.fieldErrors?.masterAudio);
    assert.equal(db.getReleases(workspace.id).length, 0);

    // Case B: Missing Cover Artwork -> 400 RELEASE_CORE_ASSETS_REQUIRED & zero releases created
    const missingCoverRes = await apiFetch(`/api/workspaces/${workspace.id}/releases/create-with-assets`, {
      method: "POST",
      token,
      body: {
        title: "No Cover Release",
        releaseType: "Single",
        releaseDate: "2026-10-10",
        masterAudioTracks: [{ fileName: "master.wav", mimeType: "audio/wav", dataUrl: wavDataUrl }],
      },
    });
    assert.equal(missingCoverRes.status, 400, missingCoverRes.text);
    assert.equal(missingCoverRes.json.code, "RELEASE_CORE_ASSETS_REQUIRED");
    assert.ok(missingCoverRes.json.fieldErrors?.coverArtwork);
    assert.equal(db.getReleases(workspace.id).length, 0);

    // Case C: SVG Cover Rejected -> 400 & zero releases created
    const svgDataUrl = `data:image/svg+xml;base64,${Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>').toString("base64")}`;
    const svgRes = await apiFetch(`/api/workspaces/${workspace.id}/releases/create-with-assets`, {
      method: "POST",
      token,
      body: {
        title: "SVG Disguised Release",
        releaseType: "Single",
        releaseDate: "2026-10-10",
        coverArtwork: { mode: "upload", fileName: "fake.svg", dataUrl: svgDataUrl },
        masterAudioTracks: [{ fileName: "master.wav", mimeType: "audio/wav", dataUrl: wavDataUrl }],
      },
    });
    assert.equal(svgRes.status, 400, svgRes.text);
    assert.equal(svgRes.json.code, "RELEASE_CORE_ASSETS_REQUIRED");
    assert.equal(db.getReleases(workspace.id).length, 0);

    // Case D: Valid PNG Cover + Valid WAV Audio -> 201 created atomically with cover + tracks + masterAudio
    const okRes = await apiFetch(`/api/workspaces/${workspace.id}/releases/create-with-assets`, {
      method: "POST",
      token,
      body: {
        title: "Midnight Harbour",
        releaseType: "Single",
        releaseDate: "2026-11-20",
        primaryGenre: "Afro-Fusion",
        secondaryGenres: ["Alté"],
        coverArtwork: { mode: "upload", fileName: "midnight-harbour.png", dataUrl: VALID_PNG_DATA_URL },
        masterAudioTracks: [
          {
            fileName: "midnight-harbour-master.wav",
            mimeType: "audio/wav",
            trackTitle: "Midnight Harbour",
            trackNumber: 1,
            dataUrl: wavDataUrl,
          },
        ],
      },
    });
    assert.equal(okRes.status, 201, okRes.text);
    assert.equal(okRes.json.release.title, "Midnight Harbour");
    assert.ok(okRes.json.release.coverUrl);
    assert.ok(okRes.json.release.masterAudioAssetId);
    assert.equal(okRes.json.release.masterAudioName, "midnight-harbour-master.wav");
    assert.equal((okRes.json.release.tracks || []).length, 1);
    assert.equal(db.getReleases(workspace.id).length, 1);
  });

  it("3. Structural UI invariants enforce Simplified Artist DNA, Admin-only visual identity controls, mandatory release creation, 2-column Evergreen mobile grid, and 100% preloader", () => {
    const read = (rel: string) => fs.readFileSync(path.resolve(process.cwd(), rel), "utf8");

    const dnaSrc = read("src/components/workspace/ArtistProfileView.tsx");
    for (const heading of [
      "1. Artist Essentials &amp; Profile Photograph",
      "2. Music Genre &amp; Sound",
      "3. Artist Biography",
      "4. Artist Links",
      'label: "Creative Identity"',
      'label: "Approval"',
    ]) {
      assert.ok(dnaSrc.includes(heading), `Artist DNA missing section: ${heading}`);
    }
    assert.equal(dnaSrc.includes("VISUAL_VIBE_PRESETS"), false);
    assert.equal(dnaSrc.includes("TYPOGRAPHY_MOOD_OPTIONS"), false);
    assert.equal(dnaSrc.includes("2. Creative & Release Direction"), false);
    assert.equal(dnaSrc.includes("generateVisualIdentity"), false);
    assert.equal(dnaSrc.includes("audienceDemographics"), false);
    assert.ok(dnaSrc.includes("Public Artist Showcase"));
    assert.ok(dnaSrc.includes("GenreSelector"));
    assert.ok(dnaSrc.includes("respondCreativeIdentity"));
    assert.ok(dnaSrc.includes("submitCorrectionRequest"));

    const releasesSrc = read("src/components/workspace/ReleasesView.tsx");
    assert.ok(releasesSrc.includes("createWithAssets"));
    assert.equal(releasesSrc.includes("Save as Draft"), false);
    assert.equal(releasesSrc.includes("Request Studio Cover"), false);
    assert.ok(releasesSrc.includes("resolveCanonicalReleaseCover"));

    const builderSrc = read("src/components/workspace/ReleaseBuilder.tsx");
    assert.ok(builderSrc.includes("createWithAssets"));
    assert.ok(builderSrc.includes("<audio controls"));

    const kitSrc = read("src/components/workspace/ReleaseCampaignKitPanel.tsx");
    assert.ok(kitSrc.includes("grid-cols-2 lg:grid-cols-3"));
    assert.ok(kitSrc.includes("previewItem"));

    const evergreenSrc = read("src/components/workspace/ArtistContentStudioView.tsx");
    assert.ok(evergreenSrc.includes("grid-cols-2 lg:grid-cols-4"));
    assert.ok(evergreenSrc.includes("Artist Presence Studio"));
    assert.ok(evergreenSrc.includes("My Plan"));
    assert.ok(evergreenSrc.includes("Publishing Desk"));

    const skeletonSrc = read("src/components/skeletons/ModuleSkeletons.tsx");
    assert.ok(skeletonSrc.includes("opacity-100"));
    assert.ok(skeletonSrc.includes("Loading..."));
    assert.ok(skeletonSrc.includes("#FF1E1E"));
  });
});
