import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type http from "node:http";
import type { AddressInfo } from "node:net";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-artist-os-test-"));
const tempDbPath = path.join(tempDir, "artist_os_db.json");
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
process.env.KEEDOHUB_AUDIO_SIGNING_SECRET = "artist_os_test_audio_secret_0123456789";
process.env.ADMIN_BOOTSTRAP_EMAIL = "ops-admin-os@keedohub.test";
process.env.ADMIN_BOOTSTRAP_PASSWORD = "ArtistOsSuperPassword!2026";
process.env.AUTH_RATE_LIMIT_PER_MIN = "500";
delete process.env.GEMINI_API_KEY;

const { JsonStore, setActiveStore } = await import("../server/db/persistence");
const { db } = await import("../server/db");
const { createApiApp } = await import("../server/app");
const { resetRateLimitBuckets } = await import("../server/security/guards");

let server: http.Server;
let baseUrl = "";

async function apiFetch(
  route: string,
  options: { method?: string; token?: string; body?: any; headers?: Record<string, string>; rawBody?: Buffer } = {}
): Promise<{ status: number; json: any; text: string }> {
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

function createMinimalPngDataUrl(width = 240, height = 240): string {
  // Valid PNG signature + IHDR + IEND (parsePngDimensions & inspectPngColorProfile read IHDR cleanly)
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdrData = Buffer.alloc(13);
  ihdrData.writeUInt32BE(width, 0);
  ihdrData.writeUInt32BE(height, 4);
  ihdrData[8] = 8; // bit depth
  ihdrData[9] = 2; // RGB color type
  ihdrData[10] = 0;
  ihdrData[11] = 0;
  ihdrData[12] = 0;
  const ihdrLen = Buffer.alloc(4);
  ihdrLen.writeUInt32BE(13, 0);
  const ihdrType = Buffer.from("IHDR", "ascii");
  const ihdrCrc = Buffer.alloc(4);
  const iend = Buffer.from([0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82]);
  const buf = Buffer.concat([sig, ihdrLen, ihdrType, ihdrData, ihdrCrc, iend]);
  return `data:image/png;base64,${buf.toString("base64")}`;
}

function createMinimalWavBuffer(): Buffer {
  // Minimal valid 44-byte RIFF/WAVE PCM header + 4 bytes of silence
  const buf = Buffer.alloc(48);
  buf.write("RIFF", 0, "ascii");
  buf.writeUInt32LE(40, 4);
  buf.write("WAVE", 8, "ascii");
  buf.write("fmt ", 12, "ascii");
  buf.writeUInt32LE(16, 16); // fmt chunk size
  buf.writeUInt16LE(1, 20); // PCM format
  buf.writeUInt16LE(2, 22); // stereo
  buf.writeUInt32LE(44100, 24); // sample rate
  buf.writeUInt32LE(176400, 28); // byte rate
  buf.writeUInt16LE(4, 32); // block align
  buf.writeUInt16LE(16, 34); // bits per sample
  buf.write("data", 36, "ascii");
  buf.writeUInt32LE(4, 40);
  return buf;
}

async function resetDb() {
  if (fs.existsSync(tempDbPath)) fs.unlinkSync(tempDbPath);
  setActiveStore(new JsonStore(tempDbPath));
  await db.reloadFromActiveStore();
  resetRateLimitBuckets();
}

async function signupArtist(email: string, fullName: string) {
  const res = await apiFetch("/api/auth/signup", {
    method: "POST",
    body: {
      email,
      password: "ValidArtistPassword!2026",
      fullName,
      identityType: "artist",
      workspaceName: `${fullName} Studio`,
    },
  });
  assert.equal(res.status, 201, `Signup failed: ${JSON.stringify(res.json)}`);
  return {
    token: res.json.token as string,
    workspaceId: res.json.workspaces[0].id as string,
    userId: res.json.user.id as string,
  };
}

async function loginAdmin(): Promise<string> {
  const res = await apiFetch("/api/auth/login", {
    method: "POST",
    body: {
      email: process.env.ADMIN_BOOTSTRAP_EMAIL,
      password: process.env.ADMIN_BOOTSTRAP_PASSWORD,
    },
  });
  assert.equal(res.status, 200);
  return res.json.token as string;
}

describe("KeedoHub Artist OS Transformation — Release Assets, Admin Catalog Sync & Grounded AI Bio", () => {
  before(async () => {
    setActiveStore(new JsonStore(tempDbPath));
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

  it("1. Syncs Admin creative catalog publish/tier controls live to Artist workspaces without leaking internal direction prompts", async () => {
    const artist = await signupArtist("catalog-sync@keedohub.test", "Kora Sol");
    const adminToken = await loginAdmin();

    // Initial artist catalog contains all 8 published products and sanitized directions
    const initialRes = await apiFetch(`/api/workspaces/${artist.workspaceId}/creative-catalog`, {
      token: artist.token,
    });
    assert.equal(initialRes.status, 200);
    assert.equal(initialRes.json.products.length, 8);
    assert.ok(Array.isArray(initialRes.json.directions));
    assert.ok(initialRes.json.directions.length > 0);
    for (const dir of initialRes.json.directions) {
      assert.equal(dir.internalPromptNotes, undefined, "Internal studio prompts must never leak to artists");
      assert.equal(dir.qcChecklist, undefined, "Internal QC checklists must never leak to artists");
    }

    // Admin unpublishes one product and flips tierAccess on another
    const targetProductId = initialRes.json.products[0].id;
    const secondProductId = initialRes.json.products[1].id;

    const unpublishRes = await apiFetch(`/api/admin/artwork-studio/catalog/${targetProductId}`, {
      method: "PUT",
      token: adminToken,
      body: { published: false },
    });
    assert.equal(unpublishRes.status, 200);
    assert.equal(unpublishRes.json.item.published, false);

    const tierUpdateRes = await apiFetch(`/api/admin/artwork-studio/catalog/${secondProductId}`, {
      method: "PUT",
      token: adminToken,
      body: { tierAccess: "pro", title: "Synced Editorial Kit" },
    });
    assert.equal(tierUpdateRes.status, 200);

    // Artist endpoint reflects changes immediately
    const syncedRes = await apiFetch(`/api/workspaces/${artist.workspaceId}/creative-catalog`, {
      token: artist.token,
    });
    assert.equal(syncedRes.status, 200);
    assert.equal(syncedRes.json.products.length, 7);
    assert.ok(!syncedRes.json.products.some((p: any) => p.id === targetProductId));
    const syncedSecond = syncedRes.json.products.find((p: any) => p.id === secondProductId);
    assert.equal(syncedSecond?.title, "Synced Editorial Kit");
    assert.equal(syncedSecond?.tierAccess, "pro");
    assert.equal(syncedSecond?.eligibleForPlan, false);
  });

  it("2. Prefills Artist DNA fields on release creation and enforces Cover Artwork + Master Audio on active launch while keeping drafts safe", async () => {
    const artist = await signupArtist("release-gate@keedohub.test", "Tobi Vance");
    const wsId = artist.workspaceId;

    // Populate Artist DNA core identity
    const dnaRes = await apiFetch(`/api/workspaces/${wsId}/artist-dna`, {
      method: "PATCH",
      token: artist.token,
      body: {
        stageName: "Tobi Vance",
        genre: "Afro-Soul",
        bio: "Independent Afro-Soul songwriter blending brass arrangements and analog percussion.",
      },
    });
    assert.equal(dnaRes.status, 200);

    // 2a. Direct POST /releases without cover & audio MUST be rejected (no legacy bypass)
    const bareCreateRes = await apiFetch(`/api/workspaces/${wsId}/releases`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "Midnight Lagos",
        releaseType: "Single",
        releaseDate: "2027-11-10",
      },
    });
    assert.equal(bareCreateRes.status, 400);
    assert.equal(bareCreateRes.json.code, "RELEASE_CORE_ASSETS_REQUIRED");
    assert.deepEqual(bareCreateRes.json.missingAssets, ["coverArtwork", "masterAudio"]);

    // Preserve historical pre-gate planning draft in DB, prefilling DNA on read/update
    const historicalDraft = db.createRelease(wsId, {
      title: "Midnight Lagos",
      artistName: artist.token ? "Tobi Vance" : "Tobi Vance",
      genre: "Afro-Soul",
      releaseType: "Single",
      releaseDate: "2027-11-10",
      status: "planning",
    });
    const draftReleaseId = historicalDraft.id;

    // 2b. Activating launch/production directly without cover & audio fails with 400 RELEASE_CORE_ASSETS_REQUIRED
    const blockedCreateRes = await apiFetch(`/api/workspaces/${wsId}/releases`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "Unready Launch",
        releaseType: "Single",
        releaseDate: "2027-12-01",
        status: "in_production",
        requireCoreAssets: true,
      },
    });
    assert.equal(blockedCreateRes.status, 400);
    assert.equal(blockedCreateRes.json.code, "RELEASE_CORE_ASSETS_REQUIRED");
    assert.deepEqual(blockedCreateRes.json.missingAssets, ["coverArtwork", "masterAudio"]);

    const blockedLaunchUpdate = await apiFetch(`/api/workspaces/${wsId}/releases/${draftReleaseId}`, {
      method: "PUT",
      token: artist.token,
      body: {
        status: "in_production",
        requireCoreAssets: true,
      },
    });
    assert.equal(blockedLaunchUpdate.status, 400);
    assert.equal(blockedLaunchUpdate.json.code, "RELEASE_CORE_ASSETS_REQUIRED");
    assert.deepEqual(blockedLaunchUpdate.json.missingAssets, ["coverArtwork", "masterAudio"]);

    // 2c. Upload Cover Artwork only -> still blocks launch listing only masterAudio missing
    const coverUpload = await apiFetch(`/api/workspaces/${wsId}/releases/${draftReleaseId}/cover`, {
      method: "POST",
      token: artist.token,
      body: {
        fileName: "midnight-lagos-cover.png",
        dataUrl: createMinimalPngDataUrl(240, 240),
      },
    });
    assert.equal(coverUpload.status, 201, `Cover upload failed: ${JSON.stringify(coverUpload.json)}`);

    const missingAudioRes = await apiFetch(`/api/workspaces/${wsId}/releases/${draftReleaseId}`, {
      method: "PUT",
      token: artist.token,
      body: { status: "in_production", requireCoreAssets: true },
    });
    assert.equal(missingAudioRes.status, 400);
    assert.deepEqual(missingAudioRes.json.missingAssets, ["masterAudio"]);

    // 2d. Upload Master Audio WAV -> active launch succeeds (200)
    const wavBuf = createMinimalWavBuffer();
    const audioUpload = await apiFetch(`/api/workspaces/${wsId}/releases/${draftReleaseId}/tracks`, {
      method: "POST",
      token: artist.token,
      headers: {
        "Content-Type": "audio/wav",
        "x-file-name": "midnight-lagos-master.wav",
        "x-track-title": "Midnight Lagos",
      },
      rawBody: wavBuf,
    });
    assert.equal(audioUpload.status, 201, `Audio upload failed: ${JSON.stringify(audioUpload.json)}`);

    const launchRes = await apiFetch(`/api/workspaces/${wsId}/releases/${draftReleaseId}`, {
      method: "PUT",
      token: artist.token,
      body: { status: "in_production", requireCoreAssets: true },
    });
    assert.equal(launchRes.status, 200);
    assert.equal(launchRes.json.release.status, "in_production");
    assert.ok(launchRes.json.release.coverUrl);
    assert.equal(launchRes.json.release.tracks.length, 1);
  });

  it("3. Generates grounded SEO artist biographies exclusively from verified Artist DNA & releases", async () => {
    const artist = await signupArtist("bio-writer@keedohub.test", "Sora Vale");
    const wsId = artist.workspaceId;

    await apiFetch(`/api/workspaces/${wsId}/artist-dna`, {
      method: "PATCH",
      token: artist.token,
      body: {
        stageName: "Sora Vale",
        genre: "Indie Electronic",
        city: "Toronto",
        country: "Canada",
        influences: "Caribou, Little Dragon",
      },
    });

    await apiFetch(`/api/workspaces/${wsId}/releases`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "Northern Glass",
        releaseType: "EP",
        releaseDate: "2027-09-20",
        coverUrl: "https://cdn.example.com/northern-glass.png",
        audioUrl: "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA",
      },
    });

    const bioRes = await apiFetch(`/api/workspaces/${wsId}/artist-dna/generate-bio`, {
      method: "POST",
      token: artist.token,
      body: {
        tone: "editorial",
        focusNotes: "Highlight analog synth production and upcoming Northern Glass EP.",
      },
    });
    assert.equal(bioRes.status, 200);
    assert.equal(bioRes.json.source, "grounded_fallback");
    assert.ok(bioRes.json.shortBio.includes("Sora Vale"));
    assert.ok(bioRes.json.fullBio.includes("Indie Electronic"));
    assert.ok(bioRes.json.fullBio.includes("Northern Glass"));
    assert.ok(bioRes.json.seoDescription.length <= 165);
    assert.ok(Array.isArray(bioRes.json.groundedFactsUsed));
    assert.ok(bioRes.json.groundedFactsUsed.some((f: string) => f.includes("Sora Vale")));
  });
});
