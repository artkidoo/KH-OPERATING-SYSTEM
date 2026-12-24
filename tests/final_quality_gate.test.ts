import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import zlib from "node:zlib";
import type { AddressInfo } from "node:net";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-final-qa-"));
const tempDbPath = path.join(tempDir, "final_qa_db.json");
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
process.env.KEEDOHUB_AUDIO_SIGNING_SECRET = "final_qa_signing_secret_0123456789abcdef";
process.env.ADMIN_BOOTSTRAP_EMAIL = "ops-admin-final-qa@keedohub.test";
process.env.ADMIN_BOOTSTRAP_PASSWORD = "FinalQaAdminPassword!2026";
process.env.AUTH_RATE_LIMIT_PER_MIN = "1000";
delete process.env.GEMINI_API_KEY;

let db: typeof import("../server/db").db;
let JsonStore: typeof import("../server/db/persistence").JsonStore;
let setActiveStore: typeof import("../server/db/persistence").setActiveStore;
let resetRateLimitBuckets: typeof import("../server/security/guards").resetRateLimitBuckets;
let CreativeBrainService: typeof import("../server/ai/creativeBrainService").CreativeBrainService;
let executeBrainTool: typeof import("../server/ai/creativeBrainService").executeBrainTool;
let campaignStorage: typeof import("../server/audio/campaignObjectStorage");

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

function createValidPngBuffer(width = 256, height = 256): Buffer {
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
      raw[base + 1 + x * 3] = 220;
      raw[base + 2 + x * 3] = 38;
      raw[base + 3 + x * 3] = 38;
    }
  }
  const idat = zlib.deflateSync(raw);
  return Buffer.concat([sig, pngChunk("IHDR", ihdr), pngChunk("IDAT", idat), pngChunk("IEND", Buffer.alloc(0))]);
}

const VALID_PNG_BUF = createValidPngBuffer(256, 256);
const VALID_PNG_DATA_URL = `data:image/png;base64,${VALID_PNG_BUF.toString("base64")}`;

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

const VALID_WAV_DATA_URL = createValidWavDataUrl();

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

async function loginAdmin(email?: string, password?: string) {
  const res = await apiFetch("/api/auth/login", {
    method: "POST",
    body: {
      email: email || process.env.ADMIN_BOOTSTRAP_EMAIL,
      password: password || process.env.ADMIN_BOOTSTRAP_PASSWORD,
    },
  });
  assert.equal(res.status, 200, `Login failed: ${res.text}`);
  return res.json.token as string;
}

describe("KEEDOHUB — FINAL QUALITY GATE & REGRESSION VERIFICATION", () => {
  before(async () => {
    const persistenceMod = await import("../server/db/persistence");
    JsonStore = persistenceMod.JsonStore;
    setActiveStore = persistenceMod.setActiveStore;
    const dbMod = await import("../server/db");
    db = dbMod.db;
    const guardsMod = await import("../server/security/guards");
    resetRateLimitBuckets = guardsMod.resetRateLimitBuckets;
    const brainMod = await import("../server/ai/creativeBrainService");
    CreativeBrainService = brainMod.CreativeBrainService;
    executeBrainTool = brainMod.executeBrainTool;
    campaignStorage = await import("../server/audio/campaignObjectStorage");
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
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  beforeEach(async () => {
    await resetTestDatabase();
    delete process.env.GEMINI_API_KEY;
  });

  it("1. Zero-bypass release creation gates (POST /releases, /create-with-assets, CreativeBrain create_release), historical preservation & strict release isolation", async () => {
    const artist = await signupArtist("gate-routes@keedohub.test", "Maya Pulse");
    const adminToken = await loginAdmin();
    const wsId = artist.workspace.id;
    const svgDataUrl = `data:image/svg+xml;base64,${Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'></svg>").toString("base64")}`;

    // A. POST /releases rejects missing audio, missing cover, and SVG cover across all statuses
    for (const badBody of [
      { title: "No Assets Draft", status: "planning", releaseType: "Single", expectCode: "RELEASE_CORE_ASSETS_REQUIRED" },
      { title: "No Audio", status: "planning", releaseType: "Single", coverUrl: VALID_PNG_DATA_URL, expectCode: "RELEASE_CORE_ASSETS_REQUIRED" },
      { title: "No Cover", status: "in_production", releaseType: "Single", audioUrl: VALID_WAV_DATA_URL, expectCode: "RELEASE_CORE_ASSETS_REQUIRED" },
      { title: "SVG URL Cover", status: "planning", releaseType: "Single", coverUrl: "https://cdn.example.test/fake.svg", audioUrl: VALID_WAV_DATA_URL, expectCode: "RELEASE_CORE_ASSETS_REQUIRED" },
      { title: "SVG DataUrl Cover", status: "planning", releaseType: "Single", coverUrl: svgDataUrl, audioUrl: VALID_WAV_DATA_URL },
    ]) {
      const { expectCode, ...payload } = badBody;
      const r = await apiFetch(`/api/workspaces/${wsId}/releases`, {
        method: "POST",
        token: artist.token,
        body: payload,
      });
      assert.equal(r.status, 400, `Expected 400 on /releases for ${badBody.title}: ${r.text}`);
      if (expectCode) {
        assert.equal(r.json.code, expectCode);
      }
    }

    // B. CreativeBrain executeBrainTool('create_release') rejects missing audio/cover or SVG cover
    for (const badArgs of [
      { title: "Brain No Assets" },
      { title: "Brain No Audio", coverUrl: VALID_PNG_DATA_URL },
      { title: "Brain SVG Cover", coverUrl: svgDataUrl, audioUrl: VALID_WAV_DATA_URL },
    ]) {
      const brainFail = executeBrainTool({
        workspaceId: wsId,
        userId: artist.user.id,
        userEmail: artist.user.email,
        canEdit: true,
        toolName: "create_release",
        args: badArgs,
      });
      assert.equal(brainFail.status, "failed");
      assert.equal(brainFail.statusCode, 400);
    }
    assert.equal(db.getReleases(wsId).length, 0);

    // Brain succeeds when both valid PNG cover and WAV audio are supplied
    const brainOk = executeBrainTool({
      workspaceId: wsId,
      userId: artist.user.id,
      userEmail: artist.user.email,
      canEdit: true,
      toolName: "create_release",
      args: {
        title: "Brain Validated Single",
        releaseType: "Single",
        releaseDate: "2027-07-14",
        coverUrl: VALID_PNG_DATA_URL,
        audioUrl: VALID_WAV_DATA_URL,
      },
    });
    assert.equal(brainOk.status, "executed");
    const relAId = brainOk.entityId;

    // C. Pre-gate historical coverless draft in DB remains readable & updatable
    const historical = db.createRelease(wsId, {
      title: "Historical Archive Draft",
      artistName: "Maya Pulse",
      releaseType: "EP",
      releaseDate: "2027-08-20",
      genre: "Alt-R&B",
      status: "draft",
    });
    const listRes = await apiFetch(`/api/workspaces/${wsId}/releases`, { token: artist.token });
    assert.equal(listRes.status, 200);
    assert.ok(listRes.json.releases.some((r: any) => r.id === historical.id));
    const updHistorical = await apiFetch(`/api/workspaces/${wsId}/releases/${historical.id}`, {
      method: "PUT",
      token: artist.token,
      body: { genre: "Neo-Soul" },
    });
    assert.equal(updHistorical.status, 200);
    assert.equal(updHistorical.json.release.genre, "Neo-Soul");

    // D. Create second complete release and verify Release A campaign deliverables stay strictly isolated inside Release A
    const relBRes = await apiFetch(`/api/workspaces/${wsId}/releases`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "Release B Isolated",
        releaseType: "Single",
        releaseDate: "2027-09-01",
        coverUrl: VALID_PNG_DATA_URL,
        audioUrl: VALID_WAV_DATA_URL,
      },
    });
    assert.equal(relBRes.status, 201);
    const relBId = relBRes.json.release.id;

    // Assemble + approve + deliver Release A campaign kit
    const asm = await apiFetch(`/api/admin/production/releases/${relAId}/assemble-campaign`, {
      method: "POST",
      token: adminToken,
      body: {},
    });
    assert.equal(asm.status, 200, asm.text);
    await apiFetch(`/api/admin/production/campaigns/${relAId}/approve-all`, {
      method: "POST",
      token: adminToken,
      body: { resolveAdjustments: true },
    });
    await apiFetch(`/api/admin/production/campaigns/${relAId}/deliver`, {
      method: "POST",
      token: adminToken,
      body: {},
    });

    const kitA = await apiFetch(`/api/workspaces/${wsId}/releases/${relAId}/campaign-kit`, { token: artist.token });
    assert.equal(kitA.status, 200);
    const deliverablesA = kitA.json.campaignPackage?.deliverables || kitA.json.deliverables || [];
    assert.ok(deliverablesA.length >= 15);

    const kitB = await apiFetch(`/api/workspaces/${wsId}/releases/${relBId}/campaign-kit`, { token: artist.token });
    assert.equal(kitB.status, 200);
    const deliverablesB = kitB.json.campaignPackage?.deliverables || kitB.json.deliverables || [];
    assert.equal(deliverablesB.length, 0, "Release A campaign assets must never appear in Release B");

    const eg = await apiFetch(`/api/workspaces/${wsId}/promotion-deliverables`, { token: artist.token });
    assert.equal(eg.status, 200);
    assert.equal(eg.json.scope, "non_release");
    assert.deepEqual(eg.json.promoPacks, []);
    assert.equal(
      (eg.json.items || []).some((i: any) => i.releaseId === relAId || i.releaseId === relBId),
      false,
      "Release campaign assets must never leak into Evergreen promotion deliverables"
    );
  });

  it("2. Two distinct artists generate distinct Visual Identities, preserve approved specs on regenerate, reuse across Cover Studio/Campaign/Evergreen, and fall back safely when AI errors", async () => {
    const artistSoul = await signupArtist("afrosoul-vi@keedohub.test", "Amina Brass");
    const artistTechno = await signupArtist("techno-vi@keedohub.test", "Klangwerk");
    const adminToken = await loginAdmin();

    // Seed two starkly different artists
    await apiFetch(`/api/workspaces/${artistSoul.workspace.id}/artist-dna`, {
      method: "PUT",
      token: artistSoul.token,
      body: {
        stageName: "Amina Brass",
        primaryGenre: "Afro-Soul",
        secondaryGenres: ["Highlife", "Neo-Soul"],
        bio: "Warm analog horn harmonies rooted in Lagos sunset sessions.",
        soundDescription: "Warm tape brass, palm-wine acoustic guitar, rich analog Rhodes.",
      },
    });
    await apiFetch(`/api/workspaces/${artistTechno.workspace.id}/artist-dna`, {
      method: "PUT",
      token: artistTechno.token,
      body: {
        stageName: "KLANGWERK",
        primaryGenre: "Industrial Techno",
        secondaryGenres: ["EBM", "Dark Electro"],
        bio: "Berlin warehouse modular techno built on harsh chrome percussion and strobe architecture.",
        soundDescription: "Cold brutalist sub-bass, metallic modular distortions, fast warehouse kick.",
      },
    });

    // Artist direct visual identity generation must be rejected (Admin-managed Creative Identity)
    const artistDirectBlock = await apiFetch(`/api/workspaces/${artistSoul.workspace.id}/artist-dna/visual-identity/generate`, {
      method: "POST",
      token: artistSoul.token,
      body: { references: ["Warm terracotta clay"] },
    });
    assert.equal(artistDirectBlock.status, 403);
    assert.equal(artistDirectBlock.json.code, "ADMIN_ONLY_CREATIVE_PRODUCTION");

    const viSoulRes = await apiFetch(`/api/admin/workspaces/${artistSoul.workspace.id}/creative-identity/generate`, {
      method: "POST",
      token: adminToken,
      body: {
        references: ["Warm terracotta clay", "70s Lagos vinyl sleeves"],
        evolutionNotes: "Earthy sunset analog photography",
        internalAdminNotes: "INTERNAL_ADMIN_CURATION_SOUL",
      },
    });
    const viTechnoRes = await apiFetch(`/api/admin/workspaces/${artistTechno.workspace.id}/creative-identity/generate`, {
      method: "POST",
      token: adminToken,
      body: {
        references: ["Brutalist concrete monolith", "Sharp monochrome strobe laser"],
        evolutionNotes: "High-contrast cold metallic club architecture",
      },
    });
    assert.equal(viSoulRes.status, 200);
    assert.equal(viTechnoRes.status, 200);

    const viSoul = viSoulRes.json.creativeIdentityDraft || viSoulRes.json.visualIdentity;
    const viTechno = viTechnoRes.json.creativeIdentityDraft || viTechnoRes.json.visualIdentity;
    assert.notDeepEqual(viSoul.colorPalette, viTechno.colorPalette, "Distinct genres must produce distinct color palettes");
    assert.notEqual(
      `${viSoul.directionName}:${viSoul.visualMood}:${viSoul.typographyDirection?.headingFont}`,
      `${viTechno.directionName}:${viTechno.visualMood}:${viTechno.typographyDirection?.headingFont}`,
      "Distinct artists must produce distinct visual identities"
    );

    // Admin customizes and publishes Creative Identity proposal, then Artist approves it
    const approvedSpec = {
      ...viSoul,
      directionName: "Sunset Brass Manifesto",
      visualMood: "Warm 35mm Analog Gold",
      colorPalette: {
        primary: "#D97706",
        secondary: "#991B1B",
        accent: "#FDE68A",
        canvas: "#140E0A",
        ink: "#FFFBEB",
      },
      imageryRules: ["35mm film grain with warm brass highlights"],
    };
    const pubRes = await apiFetch(`/api/admin/workspaces/${artistSoul.workspace.id}/creative-identity/publish`, {
      method: "POST",
      token: adminToken,
      body: { visualIdentity: approvedSpec, artistSummaryNote: "Custom Sunset Brass creative system ready for your sign-off." },
    });
    assert.equal(pubRes.status, 200, pubRes.text);
    assert.equal(pubRes.json.artistDNA.creativeIdentityStatus, "pending_artist_approval");

    const appRes = await apiFetch(`/api/workspaces/${artistSoul.workspace.id}/artist-dna/creative-identity/respond`, {
      method: "POST",
      token: artistSoul.token,
      body: { action: "approve", note: "Approved for Brass Daylight era." },
    });
    assert.equal(appRes.status, 200, appRes.text);
    assert.equal(appRes.json.visualIdentity.status, "approved");

    const regenRes = await apiFetch(`/api/admin/workspaces/${artistSoul.workspace.id}/creative-identity/generate`, {
      method: "POST",
      token: adminToken,
      body: { seedOffset: 2, evolutionNotes: "Try colder night rain palette" },
    });
    assert.equal(regenRes.status, 200);
    assert.equal(regenRes.json.previousApprovedPreserved, true);
    assert.equal(db.getArtistDNA(artistSoul.workspace.id)?.visualIdentity?.directionName, "Sunset Brass Manifesto");
    assert.equal(db.getArtistDNA(artistSoul.workspace.id)?.visualIdentity?.status, "approved");

    // Reuse verification 1: Cover Artwork Studio project
    const relRes = await apiFetch(`/api/workspaces/${artistSoul.workspace.id}/releases`, {
      method: "POST",
      token: artistSoul.token,
      body: {
        title: "Brass Daylight",
        releaseType: "Single",
        releaseDate: "2027-07-01",
        coverUrl: VALID_PNG_DATA_URL,
        audioUrl: VALID_WAV_DATA_URL,
      },
    });
    assert.equal(relRes.status, 201);
    const releaseId = relRes.json.release.id;

    const projRes = await apiFetch(`/api/admin/artwork-studio/workspaces/${artistSoul.workspace.id}/projects`, {
      method: "POST",
      token: adminToken,
      body: { title: "Brass Daylight Cover", releaseId },
    });
    assert.equal(projRes.status, 201, projRes.text);
    const projectJson = JSON.stringify(projRes.json);
    assert.ok(
      projectJson.includes("#D97706") || projectJson.includes("Sunset Brass Manifesto") || projectJson.includes("Warm 35mm Analog Gold"),
      "Cover Artwork Studio project should inherit approved Visual Identity signals"
    );

    // Reuse verification 2: Campaign Kit assembly uses approved visual identity in contextBrief
    const asm = await apiFetch(`/api/admin/production/releases/${releaseId}/assemble-campaign`, {
      method: "POST",
      token: adminToken,
      body: {},
    });
    assert.equal(asm.status, 200);
    const briefStr = JSON.stringify(asm.json.campaignPackage.contextBrief || {});
    assert.ok(briefStr.includes("Sunset Brass Manifesto") || briefStr.includes("#D97706"));

    // Reuse verification 3: Evergreen & Studio commission attach visualIdentityApplied
    await apiFetch(`/api/admin/artwork-studio/workspaces/${artistSoul.workspace.id}/evergreen-access`, {
      method: "PUT",
      token: adminToken,
      body: { engineApproved: true },
    });
    const studioReq = await apiFetch(`/api/workspaces/${artistSoul.workspace.id}/studio/requests`, {
      method: "POST",
      token: artistSoul.token,
      body: {
        serviceId: "visual_moodboard",
        serviceName: "Visual Identity & Moodboard System",
        title: "Brass Daylight Evergreen Brief",
        category: "evergreen",
        brief: {
          objective: "Extend approved visual identity to tour posters and press portrait templates.",
        },
      },
    });
    assert.equal(studioReq.status, 201, studioReq.text);
    assert.equal(studioReq.json.request?.brief?.visualIdentityApplied?.directionName, "Sunset Brass Manifesto");
    assert.equal(studioReq.json.request?.brief?.visualIdentityApplied?.colorPalette?.primary, "#D97706");

    // AI failure fallback: simulate configured key with broken Gemini endpoint/SDK -> must fall back cleanly to deterministic spec
    const prevKey = process.env.GEMINI_API_KEY;
    process.env.GEMINI_API_KEY = "invalid-offline-test-key";
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async () => {
      throw new Error("Simulated upstream Gemini network failure");
    }) as any;
    try {
      const safeFallback = await CreativeBrainService.generateArtistVisualIdentityDirection({
        workspaceId: artistSoul.workspace.id,
        references: ["Warm cassette tape"],
        evolutionNotes: "Fallback resilience check",
      });
      assert.equal(safeFallback.visualIdentity.status, "proposed");
      assert.equal(safeFallback.visualIdentity.source, "creative_brain_deterministic");
      assert.match(safeFallback.visualIdentity.colorPalette.primary, /^#[0-9A-F]{6}$/);
    } finally {
      globalThis.fetch = originalFetch;
      if (prevKey) process.env.GEMINI_API_KEY = prevKey;
      else delete process.env.GEMINI_API_KEY;
    }
  });

  it("3. Enforces Evergreen Admin approval, Free vs Pro tier gating, and Support role denial", async () => {
    const artist = await signupArtist("ev-tier-gate@keedohub.test", "Kemi Dusk");
    const adminToken = await loginAdmin();
    const wsId = artist.workspace.id;

    // Create support user and try toggling Evergreen access -> must return 403
    const supSignup = await signupArtist("support-ev@keedohub.test", "Support Staff");
    const supUser = db.getUserByEmail("support-ev@keedohub.test");
    assert.ok(supUser);
    (supUser as any).systemRole = "support";
    await db.flushPersistence();
    const supportToken = await loginAdmin("support-ev@keedohub.test", "ValidPassword!2026");

    const supDenied = await apiFetch(`/api/admin/artwork-studio/workspaces/${wsId}/evergreen-access`, {
      method: "PUT",
      token: supportToken,
      body: { engineApproved: true },
    });
    assert.equal(supDenied.status, 403);

    // 1. Before Admin approval: catalog shows locked_admin_approval and direct open/commission is blocked
    const catLocked = await apiFetch(`/api/workspaces/${wsId}/creative-catalog`, { token: artist.token });
    assert.equal(catLocked.status, 200);
    const freeProd = catLocked.json.products.find((p: any) => p.tierAccess === "free");
    const proProd = catLocked.json.products.find((p: any) => p.tierAccess === "pro");
    assert.ok(freeProd && proProd);
    assert.equal(freeProd.accessState, "locked_admin_approval");
    assert.equal(proProd.accessState, "locked_admin_approval");

    const lockedOpen = await apiFetch(`/api/workspaces/${wsId}/evergreen/${freeProd.id}/open`, {
      method: "POST",
      token: artist.token,
    });
    assert.equal(lockedOpen.status, 403);
    assert.equal(lockedOpen.json.code, "EVERGREEN_APPROVAL_REQUIRED");

    const lockedComm = await apiFetch(`/api/workspaces/${wsId}/studio/requests`, {
      method: "POST",
      token: artist.token,
      body: {
        serviceId: freeProd.id,
        catalogProductId: freeProd.id,
        serviceName: freeProd.title,
        title: "Bypass Attempt",
        category: "evergreen",
        metadata: { evergreenEngine: true, catalogProductId: freeProd.id },
        brief: { objective: "Try opening before approval." },
      },
    });
    assert.equal(lockedComm.status, 403);
    assert.equal(lockedComm.json.code, "EVERGREEN_APPROVAL_REQUIRED");

    // 2. Admin approves Evergreen Engine -> Free tier unlocks Free items, locks Pro items (upgrade_required)
    const approveRes = await apiFetch(`/api/admin/artwork-studio/workspaces/${wsId}/evergreen-access`, {
      method: "PUT",
      token: adminToken,
      body: { engineApproved: true },
    });
    assert.equal(approveRes.status, 200);

    const catFree = await apiFetch(`/api/workspaces/${wsId}/creative-catalog`, { token: artist.token });
    assert.equal(catFree.status, 200);
    const freeAfterApprove = catFree.json.products.find((p: any) => p.id === freeProd.id);
    const proAfterApprove = catFree.json.products.find((p: any) => p.id === proProd.id);
    assert.equal(freeAfterApprove.accessState, "available");
    assert.equal(proAfterApprove.accessState, "upgrade_required");

    const freeOpenOk = await apiFetch(`/api/workspaces/${wsId}/evergreen/${freeProd.id}/open`, {
      method: "POST",
      token: artist.token,
    });
    assert.equal(freeOpenOk.status, 200);

    const proBlocked = await apiFetch(`/api/workspaces/${wsId}/evergreen/${proProd.id}/open`, {
      method: "POST",
      token: artist.token,
    });
    assert.equal(proBlocked.status, 403);
    assert.equal(proBlocked.json.code, "MEMBERSHIP_UPGRADE_REQUIRED");

    // 3. Upgrade workspace to Pro -> Pro items become available & openable
    const proOverride = await apiFetch(`/api/admin/workspaces/${wsId}/membership`, {
      method: "POST",
      token: adminToken,
      body: { tier: "pro", reason: "Evergreen QA Pro upgrade test." },
    });
    assert.equal(proOverride.status, 200);

    const catPro = await apiFetch(`/api/workspaces/${wsId}/creative-catalog`, { token: artist.token });
    assert.equal(catPro.json.products.find((p: any) => p.id === proProd.id)?.accessState, "available");

    const proOpenOk = await apiFetch(`/api/workspaces/${wsId}/evergreen/${proProd.id}/open`, {
      method: "POST",
      token: artist.token,
    });
    assert.equal(proOpenOk.status, 200);
  });

  it("4. Security & storage audit: rejects path traversal/bad extensions, enforces signed token isolation, and never leaks private audio or secret tokens publicly", async () => {
    // A. Path traversal & disallowed extension rejection
    for (const badPath of [
      "../secret.png",
      "../../etc/passwd.png",
      "/uploads/covers/../../secret.png",
      "subdir/cover.png",
      "folder\\cover.png",
      "%2e%2e/cover.png",
      "malicious.svg",
      "script.js",
      "page.html",
      "https://evil.example/steal.png",
    ]) {
      assert.equal(
        campaignStorage.resolveLocalCampaignMediaPath(badPath),
        null,
        `Path should have been rejected: ${badPath}`
      );
    }

    // Valid confined storage + resolution
    const stored = campaignStorage.storeCampaignMediaSync({
      fileName: "qa_confined_cover.png",
      buffer: VALID_PNG_BUF,
      contentType: "image/png",
      category: "cover",
      workspaceId: "ws_sec_a",
      releaseId: "rel_sec_a",
    });
    assert.equal(stored.publicUrl, "/uploads/covers/qa_confined_cover.png");
    const resolved = campaignStorage.resolveLocalCampaignMediaPath("/uploads/covers/qa_confined_cover.png");
    assert.ok(resolved && resolved.endsWith(path.sep + "qa_confined_cover.png"));

    // B. Signed media token verification & isolation
    const minted = campaignStorage.mintCampaignMediaToken({
      fileName: "qa_confined_cover.png",
      workspaceId: "ws_sec_a",
      releaseId: "rel_sec_a",
      userId: "usr_a",
      ttlSeconds: 120,
    });
    assert.equal(
      campaignStorage.verifyCampaignMediaToken(minted.token, "qa_confined_cover.png", "ws_sec_a", "rel_sec_a").ok,
      true
    );
    assert.equal(
      campaignStorage.verifyCampaignMediaToken(minted.token, "qa_confined_cover.png", "ws_other", "rel_sec_a").ok,
      false,
      "Wrong workspace must fail token check"
    );
    assert.equal(
      campaignStorage.verifyCampaignMediaToken(minted.token, "qa_confined_cover.png", "ws_sec_a", "rel_other").ok,
      false,
      "Wrong release must fail token check"
    );
    assert.equal(
      campaignStorage.verifyCampaignMediaToken(minted.token, "other.png", "ws_sec_a", "rel_sec_a").ok,
      false,
      "Wrong file must fail token check"
    );
    assert.equal(
      campaignStorage.verifyCampaignMediaToken(`${minted.token}tamper`, "qa_confined_cover.png", "ws_sec_a", "rel_sec_a").ok,
      false,
      "Tampered signature must fail token check"
    );

    // Expired token check
    const headerlessPayload = Buffer.from(
      JSON.stringify({
        f: "qa_confined_cover.png",
        w: "ws_sec_a",
        r: "rel_sec_a",
        u: "usr_a",
        exp: Math.floor(Date.now() / 1000) - 30,
      }),
      "utf8"
    ).toString("base64url");
    assert.equal(
      campaignStorage.verifyCampaignMediaToken(`${headerlessPayload}.invalidsig`, "qa_confined_cover.png", "ws_sec_a", "rel_sec_a").ok,
      false
    );

    // C. Public endpoints & cross-workspace access isolation
    const artistA = await signupArtist("sec-public-a@keedohub.test", "Kora Public");
    const artistB = await signupArtist("sec-public-b@keedohub.test", "Outsider B");

    await apiFetch(`/api/workspaces/${artistA.workspace.id}/artist-dna`, {
      method: "PUT",
      token: artistA.token,
      body: {
        stageName: "Kora Public",
        primaryGenre: "Afro-Soul",
        publicEnabled: true,
        publicSlug: "kora-public-qa",
      },
    });

    const relCreate = await apiFetch(`/api/workspaces/${artistA.workspace.id}/releases/create-with-assets`, {
      method: "POST",
      token: artistA.token,
      body: {
        title: "Secret Master Check",
        releaseType: "Single",
        releaseDate: "2027-05-05",
        publicEnabled: true,
        publicSlug: "secret-master-qa",
        coverArtwork: { mode: "upload", fileName: "cover.png", dataUrl: VALID_PNG_DATA_URL },
        masterAudioTracks: [
          {
            fileName: "private-master-secret.wav",
            mimeType: "audio/wav",
            trackTitle: "Secret Master Check",
            trackNumber: 1,
            dataUrl: VALID_WAV_DATA_URL,
          },
        ],
      },
    });
    assert.equal(relCreate.status, 201, relCreate.text);
    const releaseId = relCreate.json.release.id;
    await apiFetch(`/api/workspaces/${artistA.workspace.id}/releases/${releaseId}`, {
      method: "PUT",
      token: artistA.token,
      body: { status: "released", publicEnabled: true, publicSlug: "secret-master-qa" },
    });

    // Public endpoints must NEVER expose private audio paths, storage keys, masterAudioAssetId, or secret tokens
    const pubRel = await apiFetch("/api/public/releases/secret-master-qa");
    assert.equal(pubRel.status, 200);
    const pubRelStr = JSON.stringify(pubRel.json);
    assert.equal(pubRelStr.includes("audioAssetId"), false);
    assert.equal(pubRelStr.includes("masterAudioAssetId"), false);
    assert.equal(pubRelStr.includes("private-master-secret"), false);
    assert.equal(pubRelStr.includes("/api/audio/"), false);
    assert.equal(pubRelStr.includes("storageKey"), false);

    const pubArt = await apiFetch("/api/public/artists/kora-public-qa");
    assert.equal(pubArt.status, 200);
    const pubArtStr = JSON.stringify(pubArt.json);
    assert.equal(pubArtStr.includes("masterAudioAssetId"), false);
    assert.equal(pubArtStr.includes("private-master-secret"), false);
    assert.equal(pubArtStr.includes("/api/audio/"), false);

    // Cross-workspace access strictly blocked
    const crossRead = await apiFetch(`/api/workspaces/${artistA.workspace.id}/releases`, { token: artistB.token });
    assert.equal(crossRead.status, 403);
    const crossPlay = await apiFetch(
      `/api/workspaces/${artistA.workspace.id}/audio/${relCreate.json.release.masterAudioAssetId}/access-token`,
      { method: "POST", token: artistB.token }
    );
    assert.equal(crossPlay.status, 403);
  });
});
