import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import type { AddressInfo } from "node:net";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-phase26_1-test-"));
const tempDbPath = path.join(tempDir, "phase26_1_db.json");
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
process.env.KEEDOHUB_AUDIO_SIGNING_SECRET = "phase26_1_audio_signing_secret_0123456789";
process.env.ADMIN_BOOTSTRAP_EMAIL = "ops-admin-p261@keedohub.test";
process.env.ADMIN_BOOTSTRAP_PASSWORD = "Phase261SuperPassword!99";
process.env.AUTH_RATE_LIMIT_PER_MIN = "1000";
delete process.env.GEMINI_API_KEY;

let db: typeof import("../server/db").db;
let JsonStore: typeof import("../server/db/persistence").JsonStore;
let setActiveStore: typeof import("../server/db/persistence").setActiveStore;
let resetRateLimitBuckets: typeof import("../server/security/guards").resetRateLimitBuckets;
let server: http.Server;
let baseUrl = "";

function makeValidWavBuffer(bytePayloadSize = 512): Buffer {
  const totalSize = 44 + bytePayloadSize;
  const buf = Buffer.alloc(totalSize);
  buf.write("RIFF", 0, "ascii");
  buf.writeUInt32LE(totalSize - 8, 4);
  buf.write("WAVE", 8, "ascii");
  buf.write("fmt ", 12, "ascii");
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(44100, 24);
  buf.writeUInt32LE(176400, 28);
  buf.writeUInt16LE(4, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36, "ascii");
  buf.writeUInt32LE(bytePayloadSize, 40);
  for (let i = 44; i < totalSize; i++) {
    buf[i] = (i * 17) % 256;
  }
  return buf;
}

function makePngWithDimensions(width: number, height: number): Buffer {
  // Valid PNG signature + IHDR chunk header so imageInspector reads exact width & height
  const buf = Buffer.alloc(33);
  buf.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  buf.writeUInt32BE(13, 8); // IHDR length
  buf.write("IHDR", 12, "ascii");
  buf.writeUInt32BE(width, 16);
  buf.writeUInt32BE(height, 20);
  buf[24] = 8; // bit depth
  buf[25] = 2; // color type RGB
  return buf;
}

async function apiFetch(
  route: string,
  options: { method?: string; token?: string; body?: any; rawHeaders?: Record<string, string> } = {}
): Promise<{ status: number; headers: Headers; json: any; text: string }> {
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
  const text = await res.text();
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: res.status, headers: res.headers, json, text };
}

async function resetTestDatabase() {
  if (fs.existsSync(tempDbPath)) {
    fs.unlinkSync(tempDbPath);
  }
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

describe("KEEDOHUB PHASE 26.1 — ARTIST OS RECONSTRUCTION", () => {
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
    await new Promise<void>((resolve) => {
      server.listen(0, "127.0.0.1", () => resolve());
    });
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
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

  it("1. Normalizes simplified Artist DNA with creativeDirection & preserves legacy color preferences", async () => {
    const artist = await signupArtist("dna-p261@keedohub.test", "Kofi Blaze");
    const wsId = artist.workspace.id;

    // Persist legacy preferredColours first, then update creativeDirection without sending colors
    const firstPut = await apiFetch(`/api/workspaces/${wsId}/artist-dna`, {
      method: "PUT",
      token: artist.token,
      body: {
        stageName: "Kofi Blaze",
        genre: "Afro-Fusion",
        preferences: {
          preferredColours: ["#111111", "#8B0000"],
        },
      },
    });
    assert.equal(firstPut.status, 200);

    const secondPatch = await apiFetch(`/api/workspaces/${wsId}/artist-dna`, {
      method: "PATCH",
      token: artist.token,
      body: {
        location: "Accra / London",
        bio: "Analog synth textures layered over live percussion.",
        publicEnabled: true,
        publicSlug: "kofi-blaze",
        preferences: {
          creativeDirection: {
            visualMood: "Warm nocturnal 35mm portraiture",
            preferredImagery: "Wet asphalt reflections, linen drape, studio shadow",
            typographyCharacter: "Crisp architectural grotesque",
            references: ["https://cdn.example.com/mood-board.jpg"],
            directionNotes: "Avoid sterile neon CGI.",
          },
          releaseInfoPreferences: {
            typicalFormats: ["Single", "EP"],
            primaryDistributionGoal: "Build pre-release momentum cleanly",
            rolloutPace: "4-6 weeks",
          },
        },
      },
    });
    assert.equal(secondPatch.status, 200);
    const dna = secondPatch.json.artistDNA;
    assert.equal(dna.stageName, "Kofi Blaze");
    assert.equal(dna.publicEnabled, true);
    assert.equal(dna.publicSlug, "kofi-blaze");
    assert.equal(dna.preferences.creativeDirection.visualMood, "Warm nocturnal 35mm portraiture");
    assert.deepEqual(dna.preferences.preferredColours, ["#111111", "#8B0000"]);
  });

  it("2. Supports multi-track audio upload, rename, reorder, replacement, deletion, and HTTP 206 Range streaming", async () => {
    const artist = await signupArtist("audio-p261@keedohub.test", "Nadia Keys");
    const wsId = artist.workspace.id;

    const relRes = await apiFetch(`/api/workspaces/${wsId}/releases`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "Midnight Tapes EP",
        artistName: "Nadia Keys",
        releaseType: "EP",
        releaseDate: "2027-08-15",
        genre: "Neo-Soul",
        coverUrl: "https://cdn.example.test/p261-midnight-cover.png",
        audioUrl: "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA",
      },
    });
    assert.equal(relRes.status, 201);
    const relId = relRes.json.release.id;

    // Upload Track 1 & Track 2
    const wav1 = makeValidWavBuffer(1024);
    const t1Res = await apiFetch(
      `/api/workspaces/${wsId}/releases/${relId}/tracks?title=${encodeURIComponent("Velvet Intro")}`,
      {
        method: "POST",
        token: artist.token,
        body: wav1,
        rawHeaders: {
          "Content-Type": "audio/wav",
          "X-File-Name": encodeURIComponent("velvet-intro.wav"),
        },
      }
    );
    assert.equal(t1Res.status, 201, `Track 1 failed: ${t1Res.text}`);

    const wav2 = makeValidWavBuffer(2048);
    const t2Res = await apiFetch(
      `/api/workspaces/${wsId}/releases/${relId}/tracks?title=${encodeURIComponent("Harbor Lights")}`,
      {
        method: "POST",
        token: artist.token,
        body: wav2,
        rawHeaders: {
          "Content-Type": "audio/wav",
          "X-File-Name": encodeURIComponent("harbor-lights.wav"),
        },
      }
    );
    assert.equal(t2Res.status, 201);
    assert.equal(t2Res.json.release.tracks.length, 2);
    const track1Id = t1Res.json.track.id;
    const track2Id = t2Res.json.track.id;

    // Rename Track 2
    const renameRes = await apiFetch(`/api/workspaces/${wsId}/releases/${relId}/tracks/${track2Id}`, {
      method: "PATCH",
      token: artist.token,
      body: { title: "Harbor Lights (Master)" },
    });
    assert.equal(renameRes.status, 200);

    // Reorder Track 2 ahead of Track 1 and verify legacy masterAudioAssetId syncs to Track 2
    const reorderRes = await apiFetch(`/api/workspaces/${wsId}/releases/${relId}/tracks/reorder`, {
      method: "POST",
      token: artist.token,
      body: { orderedTrackIds: [track2Id, track1Id] },
    });
    assert.equal(reorderRes.status, 200);
    assert.equal(reorderRes.json.release.tracks[0].id, track2Id);
    assert.equal(reorderRes.json.release.tracks[0].title, "Harbor Lights (Master)");
    assert.equal(reorderRes.json.release.tracks[0].trackNumber, 1);
    const track2AssetId = reorderRes.json.release.tracks[0].assetId;
    assert.equal(reorderRes.json.release.masterAudioAssetId, track2AssetId);

    // Replace Track 1 audio
    const replaceRes = await apiFetch(
      `/api/workspaces/${wsId}/releases/${relId}/tracks?trackId=${encodeURIComponent(track1Id)}&title=${encodeURIComponent("Velvet Intro (Rev2)")}`,
      {
        method: "POST",
        token: artist.token,
        body: makeValidWavBuffer(1536),
        rawHeaders: {
          "Content-Type": "audio/wav",
          "X-File-Name": encodeURIComponent("velvet-intro-v2.wav"),
        },
      }
    );
    assert.equal(replaceRes.status, 201);
    assert.equal(replaceRes.json.release.tracks.length, 2);
    assert.equal(replaceRes.json.release.tracks.find((t: any) => t.id === track1Id)?.title, "Velvet Intro (Rev2)");

    // Signed private audio access token & Range 206 playback
    const tokRes = await apiFetch(`/api/workspaces/${wsId}/audio/${track2AssetId}/access-token`, {
      method: "POST",
      token: artist.token,
    });
    assert.equal(tokRes.status, 200);
    const streamRes = await fetch(`${baseUrl}${tokRes.json.streamUrl}`, {
      headers: { Range: "bytes=0-63" },
    });
    assert.equal(streamRes.status, 206);
    assert.equal(streamRes.headers.get("accept-ranges"), "bytes");
    assert.ok((streamRes.headers.get("content-range") || "").startsWith("bytes 0-63/"));

    // Unsigned/forged stream denied cleanly
    const forgedStream = await fetch(`${baseUrl}/api/audio/stream/${track2AssetId}?token=bad.token.sig`);
    assert.equal(forgedStream.status, 403);

    // Remove Track 1 and verify Track 2 remains clean
    const removeRes = await apiFetch(`/api/workspaces/${wsId}/releases/${relId}/tracks/${track1Id}`, {
      method: "DELETE",
      token: artist.token,
    });
    assert.equal(removeRes.status, 200);
    assert.equal(removeRes.json.release.tracks.length, 1);
  });

  it("3. Inspects uploaded cover images with quality warnings vs hard rejections, and blocks duplicate active cover requests", async () => {
    const artist = await signupArtist("cover-p261@keedohub.test", "Tobi Sol");
    const wsId = artist.workspace.id;

    const r1 = await apiFetch(`/api/workspaces/${wsId}/releases`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "Glass Echoes",
        artistName: "Tobi Sol",
        releaseType: "Single",
        releaseDate: "2027-09-01",
        coverUrl: "https://cdn.example.test/p261-glass-cover.png",
        audioUrl: "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA",
      },
    });
    assert.equal(r1.status, 201);
    const rel1Id = r1.json.release.id;

    // Upload valid 800x600 PNG (accepted with quality warnings, NOT hard-rejected)
    const nonSquarePng = makePngWithDimensions(800, 600);
    const covRes = await apiFetch(`/api/workspaces/${wsId}/releases/${rel1Id}/cover`, {
      method: "POST",
      token: artist.token,
      body: nonSquarePng,
      rawHeaders: {
        "Content-Type": "image/png",
        "X-File-Name": encodeURIComponent("glass-echoes-cover.png"),
      },
    });
    assert.equal(covRes.status, 201, `Cover upload failed: ${covRes.text}`);
    assert.equal(covRes.json.release.coverStatus, "approved");
    assert.ok(covRes.json.release.coverUrl?.startsWith("/uploads/covers/"));
    assert.equal(covRes.json.inspection.width, 800);
    assert.equal(covRes.json.inspection.height, 600);
    assert.ok(covRes.json.inspection.warnings.length >= 2);
    assert.equal(covRes.json.asset.category, "cover");

    // Reject disguised SVG markup on /cover
    const svgRes = await apiFetch(`/api/workspaces/${wsId}/releases/${rel1Id}/cover`, {
      method: "POST",
      token: artist.token,
      body: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>', "utf8"),
      rawHeaders: {
        "Content-Type": "image/png",
        "X-File-Name": "evil.png",
      },
    });
    assert.equal(svgRes.status, 400);

    // Duplicate active cover commission guard
    const r2 = await apiFetch(`/api/workspaces/${wsId}/releases`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "Crimson Rain",
        artistName: "Tobi Sol",
        releaseType: "Single",
        releaseDate: "2027-10-01",
        coverUrl: "https://cdn.example.test/p261-crimson-cover.png",
        audioUrl: "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA",
      },
    });
    assert.equal(r2.status, 201);
    const rel2Id = r2.json.release.id;

    const req1 = await apiFetch(`/api/workspaces/${wsId}/creative-requests`, {
      method: "POST",
      token: artist.token,
      body: {
        releaseId: rel2Id,
        requestType: "Cover Artwork",
        serviceId: "cover-artwork",
        serviceName: "Cover Artwork Commission",
        title: "Crimson Rain Cover Art",
        briefDetails: "Moody red twilight silhouette cover concept for Crimson Rain.",
      },
    });
    assert.equal(req1.status, 201, `First cover request failed: ${req1.text}`);

    const req2 = await apiFetch(`/api/workspaces/${wsId}/creative-requests`, {
      method: "POST",
      token: artist.token,
      body: {
        releaseId: rel2Id,
        requestType: "Cover Artwork",
        serviceId: "cover-artwork",
        serviceName: "Cover Artwork Commission",
        title: "Duplicate Crimson Rain Cover",
        briefDetails: "Duplicate request should be prevented.",
      },
    });
    assert.equal(req2.status, 409);
    assert.equal(req2.json.code, "DUPLICATE_ACTIVE_COVER_REQUEST");
  });

  it("4. Enforces differentiated deletion, active-production cancellation, archive preservation, 4-stage rollout, blueprint & public discovery", async () => {
    const artist = await signupArtist("lifecycle-p261@keedohub.test", "Amina Dusk");
    const wsId = artist.workspace.id;

    // Opt in artist public profile
    await apiFetch(`/api/workspaces/${wsId}/artist-dna`, {
      method: "PATCH",
      token: artist.token,
      body: {
        stageName: "Amina Dusk",
        genre: "Alternative R&B",
        bio: "Late-night Lagos and Toronto soul recordings.",
        publicEnabled: true,
        publicSlug: "amina-dusk",
      },
    });

    // Clean draft -> DELETE removes cleanly
    const draftRes = await apiFetch(`/api/workspaces/${wsId}/releases`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "Scratch Draft",
        artistName: "Amina Dusk",
        releaseType: "Single",
        status: "draft",
        releaseDate: "2027-11-01",
        coverUrl: "https://cdn.example.test/p261-scratch-cover.png",
        audioUrl: "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA",
      },
    });
    assert.equal(draftRes.status, 201);
    const draftId = draftRes.json.release.id;
    const delDraft = await apiFetch(`/api/workspaces/${wsId}/releases/${draftId}`, {
      method: "DELETE",
      token: artist.token,
    });
    assert.equal(delDraft.status, 200);
    assert.equal(delDraft.json.action, "deleted");

    // Active production release -> DELETE blocked with 409 ACTIVE_PRODUCTION_EXISTS, then /cancel works
    const activeRel = await apiFetch(`/api/workspaces/${wsId}/releases`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "Silver Lining",
        artistName: "Amina Dusk",
        releaseType: "Single",
        releaseDate: "2027-12-01",
        coverUrl: "https://cdn.example.test/p261-silver-cover.png",
        audioUrl: "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA",
      },
    });
    assert.equal(activeRel.status, 201);
    const activeRelId = activeRel.json.release.id;

    // Upload private track + cover + create active cover request
    await apiFetch(`/api/workspaces/${wsId}/releases/${activeRelId}/tracks?title=Silver+Master`, {
      method: "POST",
      token: artist.token,
      body: makeValidWavBuffer(512),
      rawHeaders: { "Content-Type": "audio/wav", "X-File-Name": "silver.wav" },
    });
    await apiFetch(`/api/workspaces/${wsId}/releases/${activeRelId}/cover`, {
      method: "POST",
      token: artist.token,
      body: makePngWithDimensions(3000, 3000),
      rawHeaders: { "Content-Type": "image/png", "X-File-Name": "silver-cover.png" },
    });

    // Verify 4-stage rollout & editable blueprint before production cancellation
    const planRes = await apiFetch(`/api/workspaces/${wsId}/releases/${activeRelId}/plan`, {
      token: artist.token,
    });
    assert.equal(planRes.status, 200);
    assert.ok(Array.isArray(planRes.json.plan.stageGroups));
    assert.deepEqual(
      planRes.json.plan.stageGroups.map((s: any) => s.stage),
      ["foundation", "pre_release", "release_day", "post_release"]
    );
    assert.ok(planRes.json.plan.releaseBlueprint?.honestDisclosure);

    const bpSave = await apiFetch(`/api/workspaces/${wsId}/releases/${activeRelId}/blueprint`, {
      method: "PUT",
      token: artist.token,
      body: {
        blueprint: {
          summary: "Custom midnight live session narrative.",
          hooks: ["Acoustic bridge reveal", "Studio behind-the-scenes cut"],
        },
        smartLinks: { spotify: "https://open.spotify.com/album/silver-lining" },
        publicEnabled: true,
        publicSlug: "silver-lining-amina",
      },
    });
    assert.equal(bpSave.status, 200);
    assert.equal(bpSave.json.releaseBlueprint.source, "artist_edited");

    // Public endpoints expose metadata & tracklist ONLY (zero private audio asset or token leaks)
    const pubRel = await apiFetch("/api/public/releases/silver-lining-amina");
    assert.equal(pubRel.status, 200);
    assert.equal(pubRel.json.release.title, "Silver Lining");
    assert.equal(pubRel.json.release.tracks.length, 1);
    assert.equal(pubRel.json.release.tracks[0].title, "Silver Master");
    assert.equal(pubRel.text.includes("access-token"), false);
    assert.equal(pubRel.text.includes("masterAudioAssetId"), false);

    const pubArtist = await apiFetch("/api/public/artists/amina-dusk");
    assert.equal(pubArtist.status, 200);
    assert.equal(pubArtist.json.artist.releases.length, 1);

    const sitemapRes = await apiFetch("/sitemap.xml");
    assert.equal(sitemapRes.status, 200);
    assert.ok(sitemapRes.text.includes("/artist/amina-dusk"));
    assert.ok(sitemapRes.text.includes("/r/silver-lining-amina"));

    // Create active studio request -> direct DELETE must fail cleanly with ACTIVE_PRODUCTION_EXISTS
    const covCommission = await apiFetch(`/api/workspaces/${wsId}/creative-requests`, {
      method: "POST",
      token: artist.token,
      body: {
        releaseId: activeRelId,
        requestType: "Announcement Graphics",
        serviceId: "announcement-graphics",
        serviceName: "Announcement Graphics Pack",
        title: "Silver Lining Announcement",
        briefDetails: "Pre-release vertical announcement visuals.",
      },
    });
    assert.equal(covCommission.status, 201);

    const blockedDel = await apiFetch(`/api/workspaces/${wsId}/releases/${activeRelId}`, {
      method: "DELETE",
      token: artist.token,
    });
    assert.equal(blockedDel.status, 409);
    assert.equal(blockedDel.json.code, "ACTIVE_PRODUCTION_EXISTS");

    // Cancel safely -> cancels release + linked active requests/jobs
    const cancelRes = await apiFetch(`/api/workspaces/${wsId}/releases/${activeRelId}/cancel`, {
      method: "POST",
      token: artist.token,
      body: { reason: "Artist postponed indefinitely" },
    });
    assert.equal(cancelRes.status, 200);
    assert.equal(cancelRes.json.release.status, "cancelled");
    assert.equal(cancelRes.json.cancelledRequestsCount, 1);

    // Archive release -> hides from /releases, public showcase, and sitemap while preserving record internally
    const archiveRes = await apiFetch(`/api/workspaces/${wsId}/releases/${activeRelId}/archive`, {
      method: "POST",
      token: artist.token,
      body: { reason: "Archived after cancellation" },
    });
    assert.equal(archiveRes.status, 200);

    const activeList = await apiFetch(`/api/workspaces/${wsId}/releases`, { token: artist.token });
    assert.equal(activeList.status, 200);
    assert.equal(activeList.json.releases.length, 0);

    const archivedPubRel = await apiFetch("/api/public/releases/silver-lining-amina");
    assert.equal(archivedPubRel.status, 404);

    const updatedSitemap = await apiFetch("/sitemap.xml");
    assert.equal(updatedSitemap.text.includes("/r/silver-lining-amina"), false);
  });

  it("5. Enforces Admin-only Art Direction Console, honest missing Gemini key (503), and strips internal prompts/AI drafts from client jobs", async () => {
    const artist = await signupArtist("artconsole-p261@keedohub.test", "Seyi Vibe");
    const adminToken = await loginAdmin();
    const wsId = artist.workspace.id;

    const relRes = await apiFetch(`/api/workspaces/${wsId}/releases`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "Nocturne Tape",
        artistName: "Seyi Vibe",
        releaseType: "Single",
        releaseDate: "2027-11-20",
        coverUrl: "https://cdn.example.test/p261-nocturne-cover.png",
        audioUrl: "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA",
      },
    });
    assert.equal(relRes.status, 201);
    const relId = relRes.json.release.id;

    const reqRes = await apiFetch(`/api/workspaces/${wsId}/creative-requests`, {
      method: "POST",
      token: artist.token,
      body: {
        releaseId: relId,
        requestType: "Cover Artwork",
        serviceId: "cover-artwork",
        serviceName: "Cover Artwork Commission",
        title: "Nocturne Tape Cover",
        briefDetails: "Moody 35mm nocturnal studio portrait cover.",
      },
    });
    assert.equal(reqRes.status, 201);
    const jobId = reqRes.json.job.id;

    // Non-admin blocked cleanly
    const forbiddenConsole = await apiFetch(`/api/admin/production/jobs/${jobId}/art-direction/console`, {
      token: artist.token,
    });
    assert.equal(forbiddenConsole.status, 403);

    // Admin loads Art Direction Console state
    const consoleRes = await apiFetch(
      `/api/admin/production/jobs/${jobId}/art-direction/console?recipeId=atmospheric-35mm`,
      { token: adminToken }
    );
    assert.equal(consoleRes.status, 200);
    assert.equal(consoleRes.json.console.geminiConfigured, false);
    assert.equal(consoleRes.json.console.selectedRecipeId, "atmospheric-35mm");
    assert.ok(Array.isArray(consoleRes.json.console.recipes) && consoleRes.json.console.recipes.length >= 6);
    assert.ok(consoleRes.json.console.promptDraft.includes("Nocturne Tape"));

    // Attempting Gemini generation without GEMINI_API_KEY returns honest 503 (never faked)
    const genFail = await apiFetch(`/api/admin/production/jobs/${jobId}/art-direction/generate`, {
      method: "POST",
      token: adminToken,
      body: { recipeId: "atmospheric-35mm" },
    });
    assert.equal(genFail.status, 503);
    assert.equal(genFail.json.configured, false);

    // Ensure a deliverable slot exists on the job, then seed an internal AI draft proof
    const jobBefore = db.getProductionJobById(jobId)!;
    let targetDelId = jobBefore.deliverables[0]?.id;
    if (!targetDelId) {
      const delRes = await apiFetch(`/api/admin/production/jobs/${jobId}/deliverables`, {
        method: "POST",
        token: adminToken,
        body: {
          title: "Cover Artwork Package",
          category: "cover",
          format: "PNG / JPG",
          specs: "3000x3000px",
        },
      });
      assert.equal(delRes.status, 201, `Add deliverable failed: ${delRes.text}`);
      targetDelId = delRes.json.deliverable?.id || delRes.json.job.deliverables[0].id;
    }

    const addedDraft = db.addDeliverableVersion(jobId, targetDelId, {
      title: "Atmospheric Concept Draft",
      previewUrl: "/uploads/covers/internal-draft.png",
      fileUrl: "/uploads/covers/internal-draft.png",
      fileSizeBytes: 12000,
      fileType: "image/png",
      specsVerified: true,
      notes: "Internal AI draft prompt output",
      uploadedBy: "KeedoHub Art Director",
      actorId: "adm_1",
      status: "internal_review",
      artifactOrigin: "ai_generated_draft",
    });
    const draftVer = addedDraft.job.deliverables[0].versions.find((v) => v.id === addedDraft.version.id) as any;
    draftVer.internalPrompt = "TOP_SECRET_INTERNAL_ART_PROMPT";
    draftVer.recipeId = "atmospheric-35mm";
    draftVer.generationModel = "gemini-3.1-flash-lite-image";
    db.updateProductionJob(jobId, { deliverables: addedDraft.job.deliverables });

    // Artist client polling /production-jobs must NOT see ai_generated_draft or internalPrompt
    const clientJobsBefore = await apiFetch(`/api/workspaces/${wsId}/production-jobs`, {
      token: artist.token,
    });
    assert.equal(clientJobsBefore.status, 200);
    assert.equal(clientJobsBefore.text.includes("TOP_SECRET_INTERNAL_ART_PROMPT"), false);
    assert.equal(clientJobsBefore.text.includes("ai_generated_draft"), false);

    // Admin publishes curated proof -> now visible to client as client_review without internal prompt leakage
    const publishRes = await apiFetch(`/api/admin/production/jobs/${jobId}/art-direction/publish`, {
      method: "POST",
      token: adminToken,
      body: {
        deliverableId: targetDelId,
        versionId: addedDraft.version.id,
        clientNote: "Prepared for your cover review.",
      },
    });
    assert.equal(publishRes.status, 201);

    const clientJobsAfter = await apiFetch(`/api/workspaces/${wsId}/production-jobs/${jobId}`, {
      token: artist.token,
    });
    assert.equal(clientJobsAfter.status, 200);
    const clientVersions = clientJobsAfter.json.job.deliverables[0].versions;
    assert.equal(clientVersions.length, 1);
    assert.equal(clientVersions[0].status, "client_review");
    assert.equal(clientJobsAfter.text.includes("TOP_SECRET_INTERNAL_ART_PROMPT"), false);
  });

  it("6. Preserves legacy Artist DNA & master audio across Migration v22 and stays strictly idempotent", async () => {
    const { runDomainMigrations } = await import("../server/db/migrations");
    const snap = db.getDatabaseSnapshot();
    const clone = structuredClone(snap);
    (clone.platform_settings as any).artistOsReconstructionInitialized_v22 = false;
    (clone.artist_dna as any[]).push({
      id: "dna_legacy_p261",
      workspaceId: "ws_legacy_p261",
      artistIdentity: "Legacy Artist",
      genre: "Afropop",
      visualDirection: "Bold monochrome print",
      preferences: {
        preferredColours: ["#000000", "#AA1111"],
      },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    (clone.releases as any[]).push({
      id: "rel_legacy_p261",
      workspaceId: "ws_legacy_p261",
      title: "Legacy Single",
      artistName: "Legacy Artist",
      releaseType: "Single",
      releaseDate: "2025-05-01",
      genre: "Afropop",
      status: "ready",
      masterAudioAssetId: "ast_legacy_wav",
      masterAudioName: "legacy.wav",
      masterAudioMimeType: "audio/wav",
      masterAudioFormat: "WAV",
      masterAudioSizeBytes: 2048,
      masterAudioSha256: "abc123",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    const first = runDomainMigrations(clone);
    assert.ok(first.version >= 22);
    assert.equal(first.appliedSteps.includes("migrate_v22_artist_os_reconstruction"), true);

    const migratedDna: any = (clone.artist_dna as any[]).find((d) => d.id === "dna_legacy_p261");
    assert.deepEqual(migratedDna.preferences.preferredColours, ["#000000", "#AA1111"]);
    assert.ok(migratedDna.preferences.creativeDirection);
    assert.equal(migratedDna.preferences.creativeDirection.visualMood, "Bold monochrome print");

    const migratedRel: any = (clone.releases as any[]).find((r) => r.id === "rel_legacy_p261");
    assert.equal(Array.isArray(migratedRel.tracks), true);
    assert.equal(migratedRel.tracks.length, 1);
    assert.equal(migratedRel.tracks[0].assetId, "ast_legacy_wav");

    const second = runDomainMigrations(clone);
    assert.equal(second.version, first.version);
    assert.equal(second.changed, false);
  });
});
