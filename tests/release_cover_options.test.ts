import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import type { AddressInfo } from "node:net";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-cover-options-"));
const tempDbPath = path.join(tempDir, "cover_options_db.json");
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
process.env.KEEDOHUB_AUDIO_SIGNING_SECRET = "cover_options_signing_secret_0123456789";
process.env.AUTH_RATE_LIMIT_PER_MIN = "1000";
delete process.env.GEMINI_API_KEY;

import zlib from "node:zlib";

function createMinimalSquarePngDataUri(size = 300): string {
  const crcTable = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crcTable[n] = c >>> 0;
  }
  const crc32 = (buf: Buffer) => {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Buffer) => {
    const typeBuf = Buffer.from(type, "ascii");
    const lenBuf = Buffer.alloc(4);
    lenBuf.writeUInt32BE(data.length, 0);
    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
    return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  const rowLen = 1 + size * 3;
  const raw = Buffer.alloc(rowLen * size, 48);
  for (let y = 0; y < size; y++) raw[y * rowLen] = 0;
  const idat = zlib.deflateSync(raw);
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const png = Buffer.concat([sig, chunk("IHDR", ihdr), chunk("IDAT", idat), chunk("IEND", Buffer.alloc(0))]);
  return `data:image/png;base64,${png.toString("base64")}`;
}

const VALID_1X1_PNG_DATA_URI = createMinimalSquarePngDataUri(300);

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
    workspaceId: res.json.workspaces[0].id as string,
  };
}

describe("RELEASE COVER OPTIONS — REQUEST STUDIO COVER & DROPPED MUSIC COVER ART", () => {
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
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  after(async () => {
    if (server) await new Promise<void>((resolve) => server.close(() => resolve()));
    await db.shutdown();
    if (fs.existsSync(tempDir)) fs.rmSync(tempDir, { recursive: true, force: true });
  });

  beforeEach(async () => {
    if (fs.existsSync(tempDbPath)) fs.unlinkSync(tempDbPath);
    setActiveStore(new JsonStore(tempDbPath));
    await db.reloadFromActiveStore();
    resetRateLimitBuckets();
  });

  it("allows creating a release by requesting Cover Artwork (paused waiting for drop)", async () => {
    const artist = await signupArtist("wait-cover@keedohub.test", "Temson");

    // 1. Create release in planning state without uploading cover or audio
    const createRel = await apiFetch(`/api/workspaces/${artist.workspaceId}/releases`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "Silver Rain",
        artistName: "Temson",
        releaseType: "Single",
        genre: "Afro-Soul",
        releaseDate: "2026-08-15",
        status: "planning",
        coverStatus: "not_requested",
      },
    });
    assert.equal(createRel.status, 201, createRel.text);
    const releaseId = createRel.json.release.id as string;

    // 2. Submit Cover Artwork request linked to the release
    const reqCover = await apiFetch(`/api/workspaces/${artist.workspaceId}/creative-requests`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "Cover Artwork: Silver Rain",
        serviceId: "cover_artwork",
        serviceName: "Cover Artwork",
        requestType: "cover_artwork",
        releaseId,
        releaseAssetKey: "cover_artwork",
        assignedStudio: "artwork",
        briefDetails: "Moody twilight portrait with amber rim lighting.",
        metadata: {
          releaseId,
          releaseAssetKey: "cover_artwork",
          artworkPurpose: "cover_artwork",
        },
      },
    });
    assert.equal(reqCover.status, 201, reqCover.text);

    // 3. Verify release is paused on Milestone 1 with coverStatus === 'requested'
    const planRes = await apiFetch(
      `/api/workspaces/${artist.workspaceId}/releases/${releaseId}/plan`,
      { token: artist.token }
    );
    assert.equal(planRes.status, 200, planRes.text);
    assert.equal(planRes.json.plan.coverMilestone.status, "requested");
    assert.equal(planRes.json.plan.coverMilestone.coverUnlocked, false);
  });

  it("filters available-covers strictly to unused dropped music cover art in the same workspace and attaches cleanly", async () => {
    const artistA = await signupArtist("artist-a@keedohub.test", "Zola");
    const artistB = await signupArtist("artist-b@keedohub.test", "Kofi");

    // Seed eligible dropped music cover art in Artist A
    const droppedCover = db.createAsset(artistA.workspaceId, {
      name: "Midnight Echo — Dropped Master Cover",
      category: "artwork",
      assetKind: "cover",
      url: VALID_1X1_PNG_DATA_URI,
      dimensions: "3000x3000",
      mimeType: "image/png",
      size: 120,
      tags: ["illustrated-artwork-studio", "cover-artwork"],
      metadata: {
        source: "artist_artwork_studio",
        artworkPurpose: "cover_artwork",
      },
    });

    // Seed NON-cover assets in Artist A that MUST be filtered out
    const artistVisual = db.createAsset(artistA.workspaceId, {
      name: "Press Portrait Key Visual",
      category: "artwork",
      assetKind: "visual",
      url: VALID_1X1_PNG_DATA_URI,
      dimensions: "2048x2048",
      mimeType: "image/png",
      tags: ["illustrated-artwork-studio"],
      metadata: {
        source: "artist_artwork_studio",
        artworkPurpose: "artist_visual",
      },
    });

    db.createAsset(artistA.workspaceId, {
      name: "Release Day Promo Flyer",
      category: "artwork",
      assetKind: "visual",
      url: VALID_1X1_PNG_DATA_URI,
      dimensions: "1080x1080",
      mimeType: "image/png",
      tags: ["illustrated-artwork-studio"],
      metadata: {
        source: "artist_artwork_studio",
        artworkPurpose: "promotional_artwork",
      },
    });

    db.createAsset(artistA.workspaceId, {
      name: "Campaign Story Graphic",
      category: "artwork",
      assetKind: "campaign_deliverable",
      url: VALID_1X1_PNG_DATA_URI,
      mimeType: "image/png",
      tags: ["campaign-deliverable"],
      metadata: { source: "release_campaign_package" },
    });

    db.createAsset(artistA.workspaceId, {
      name: "One Sheet PDF",
      category: "document",
      assetKind: "document",
      url: "/uploads/docs/one-sheet.pdf",
      mimeType: "application/pdf",
      tags: ["epk"],
    });

    // Seed another workspace's dropped cover (tenant isolation check)
    const otherWorkspaceCover = db.createAsset(artistB.workspaceId, {
      name: "Artist B Cover",
      category: "cover",
      assetKind: "cover",
      url: VALID_1X1_PNG_DATA_URI,
      mimeType: "image/png",
      tags: ["cover-artwork"],
      metadata: { source: "artist_artwork_studio", artworkPurpose: "cover_artwork" },
    });

    // Verify GET /available-covers returns ONLY Artist A's unused dropped music cover art
    const availRes = await apiFetch(
      `/api/workspaces/${artistA.workspaceId}/releases/available-covers`,
      { token: artistA.token }
    );
    assert.equal(availRes.status, 200, availRes.text);
    assert.equal(availRes.json.covers.length, 1);
    assert.equal(availRes.json.covers[0].id, droppedCover.id);

    // Create Release 1 & Release 2 for Artist A
    const rel1Res = await apiFetch(`/api/workspaces/${artistA.workspaceId}/releases`, {
      method: "POST",
      token: artistA.token,
      body: { title: "Midnight Echo", artistName: "Zola", status: "planning" },
    });
    assert.equal(rel1Res.status, 201);
    const rel1Id = rel1Res.json.release.id as string;

    const rel2Res = await apiFetch(`/api/workspaces/${artistA.workspaceId}/releases`, {
      method: "POST",
      token: artistA.token,
      body: { title: "Second Drop", artistName: "Zola", status: "planning" },
    });
    assert.equal(rel2Res.status, 201);
    const rel2Id = rel2Res.json.release.id as string;

    // Cross-workspace or non-cover asset attachment must fail
    const crossTenantRes = await apiFetch(
      `/api/workspaces/${artistA.workspaceId}/releases/${rel1Id}/cover/from-asset`,
      {
        method: "POST",
        token: artistA.token,
        body: { assetId: otherWorkspaceCover.id },
      }
    );
    assert.equal(crossTenantRes.status, 400);

    const nonCoverRes = await apiFetch(
      `/api/workspaces/${artistA.workspaceId}/releases/${rel1Id}/cover/from-asset`,
      {
        method: "POST",
        token: artistA.token,
        body: { assetId: artistVisual.id },
      }
    );
    assert.equal(nonCoverRes.status, 400);

    // Attach valid dropped cover art to Release 1
    const attachRes = await apiFetch(
      `/api/workspaces/${artistA.workspaceId}/releases/${rel1Id}/cover/from-asset`,
      {
        method: "POST",
        token: artistA.token,
        body: { assetId: droppedCover.id },
      }
    );
    assert.equal(attachRes.status, 200, attachRes.text);
    assert.equal(attachRes.json.release.coverAssetId, droppedCover.id);
    assert.equal(attachRes.json.release.coverStatus, "approved");
    assert.ok(attachRes.json.release.coverUrl.startsWith("/uploads/covers/"));

    // Once claimed by Release 1, Release 2 must NOT see or claim that already-used cover
    const availAfter = await apiFetch(
      `/api/workspaces/${artistA.workspaceId}/releases/available-covers?releaseId=${rel2Id}`,
      { token: artistA.token }
    );
    assert.equal(availAfter.status, 200);
    assert.equal(availAfter.json.covers.length, 0);

    const doubleClaimRes = await apiFetch(
      `/api/workspaces/${artistA.workspaceId}/releases/${rel2Id}/cover/from-asset`,
      {
        method: "POST",
        token: artistA.token,
        body: { assetId: droppedCover.id },
      }
    );
    assert.equal(doubleClaimRes.status, 409);
  });
});
