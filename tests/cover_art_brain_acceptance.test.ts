import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import zlib from "node:zlib";

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-art-accept-"));
const tmpDbPath = path.join(tmpDir, "db.json");
const tmpArtDir = path.join(tmpDir, "art");
const tmpCoverDir = path.join(tmpDir, "covers");
const tmpAudioDir = path.join(tmpDir, "audio");
fs.mkdirSync(tmpArtDir, { recursive: true });
fs.mkdirSync(tmpCoverDir, { recursive: true });
fs.mkdirSync(tmpAudioDir, { recursive: true });
process.env.NODE_ENV = "test";
process.env.ALLOW_DEMO_MODE = "false";
process.env.DB_ENGINE = "json";
process.env.KEEDOHUB_JSON_DB_PATH = tmpDbPath;
process.env.KEEDOHUB_ARTWORK_STUDIO_DIR = tmpArtDir;
process.env.KEEDOHUB_COVER_DIR = tmpCoverDir;
process.env.KEEDOHUB_PRIVATE_AUDIO_DIR = tmpAudioDir;
process.env.JWT_SECRET = "test-secret-acceptance-1234567890";
process.env.ADMIN_BOOTSTRAP_EMAIL = "admin-acc@keedohub.test";
process.env.ADMIN_BOOTSTRAP_PASSWORD = "AdminStrongPassword!2027";
process.env.AUTH_RATE_LIMIT_PER_MIN = "1000";
delete process.env.DATABASE_URL;
delete process.env.GEMINI_API_KEY;
delete process.env.OBJECT_STORAGE_BUCKET;
delete process.env.R2_BUCKET_NAME;

let db: typeof import("../server/db").db;
let buildCentralCoverArtBrief: typeof import("../server/ai/coverArtBrainService").buildCentralCoverArtBrief;
let retrieveRelevantArtworkReferences: typeof import("../server/ai/coverArtBrainService").retrieveRelevantArtworkReferences;
let getActiveArtworkProvider: typeof import("../server/ai/illustratedArtworkEngine").getActiveArtworkProvider;
import {
  CANONICAL_STYLE_MAPPINGS,
  resolveCanonicalDirectionId,
} from "../src/data/canonicalArtworkRegistry";
import {
  ACTIVE_RELEASE_COVER_DIRECTIONS_META,
  ARCHIVED_RELEASE_COVER_DIRECTIONS_META,
  ILLUSTRATED_IDENTITY_DIRECTIONS,
  KNOWN_DIRECTION_IDS,
  resolveActiveArtistVisualIdentity,
} from "../src/components/workspace/artworkCatalog";
import {
  UNIFIED_CREATIVE_IDENTITY_STYLES,
  generateCreativeIdentityRecipe,
} from "../src/utils/creativeIdentityScale";
import { buildUnicodeLyricsPdf } from "../src/utils/lyricsPdf";
import {
  buildLyricsContentHash,
  buildLyricsDraftStorageKey,
  clearScopedLyricsDraft,
  evaluateDraftRecovery,
  loadScopedLyricsDraft,
  saveScopedLyricsDraft,
  type LyricsEditableStateSnapshot,
  type StorageLike,
} from "../src/utils/lyricsDraftStorage";

function createValidPngBuffer(width = 256, height = 256, exactTotalBytes?: number): Buffer {
  const crcTable = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crcTable[n] = c >>> 0;
  }
  const crc32 = (buf: Buffer): number => {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Buffer): Buffer => {
    const typeBuf = Buffer.from(type, "ascii");
    const lenBuf = Buffer.alloc(4);
    lenBuf.writeUInt32BE(data.length, 0);
    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
    return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  const rowLen = 1 + width * 3;
  const raw = Buffer.alloc(rowLen * height, 42);
  for (let y = 0; y < height; y++) raw[y * rowLen] = 0;
  const idat = zlib.deflateSync(raw);
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdrChunk = chunk("IHDR", ihdr);
  const idatChunk = chunk("IDAT", idat);
  const iendChunk = chunk("IEND", Buffer.alloc(0));
  const baseSize = sig.length + ihdrChunk.length + idatChunk.length + iendChunk.length;
  if (typeof exactTotalBytes === "number" && exactTotalBytes > baseSize + 16) {
    const padDataLen = exactTotalBytes - baseSize - 12;
    const padData = Buffer.alloc(padDataLen, 0x41);
    Buffer.from("pad\0", "ascii").copy(padData, 0);
    const textChunk = chunk("tEXt", padData);
    return Buffer.concat([sig, ihdrChunk, textChunk, idatChunk, iendChunk]);
  }
  return Buffer.concat([sig, ihdrChunk, idatChunk, iendChunk]);
}

// Pure-Node 256×256 valid PNG generator (satisfies ≥ 200×200 cover inspector minimum)
function createValidPngDataUrl(width = 256, height = 256): string {
  return `data:image/png;base64,${createValidPngBuffer(width, height).toString("base64")}`;
}
const VALID_PNG_DATA_URL = createValidPngDataUrl(256, 256);

let server: http.Server;
let baseUrl = "";

async function apiFetch(
  route: string,
  opts: { method?: string; token?: string; body?: unknown } = {}
): Promise<{ status: number; json: any; text: string; headers: Headers; buffer: Buffer }> {
  const headers: Record<string, string> = {};
  if (opts.body !== undefined) headers["Content-Type"] = "application/json";
  if (opts.token) headers["Authorization"] = `Bearer ${opts.token}`;
  const res = await fetch(`${baseUrl}${route}`, {
    method: opts.method || "GET",
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const ab = await res.arrayBuffer();
  const buffer = Buffer.from(ab);
  const text = buffer.toString("utf8");
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: res.status, json, text, headers: res.headers, buffer };
}

async function signupArtist(email: string, name: string) {
  const res = await apiFetch("/api/auth/signup", {
    method: "POST",
    body: {
      email,
      password: "StrongPassword123!",
      fullName: name,
      identityType: "artist",
      workspaceName: `${name} Studio`,
    },
  });
  assert.equal(res.status, 201, `Signup failed: ${res.text}`);
  return {
    token: res.json.token as string,
    userId: res.json.user.id as string,
    workspaceId: res.json.workspaces[0].id as string,
  };
}

async function createAdminToken() {
  const login = await apiFetch("/api/auth/login", {
    method: "POST",
    body: {
      email: process.env.ADMIN_BOOTSTRAP_EMAIL,
      password: process.env.ADMIN_BOOTSTRAP_PASSWORD,
    },
  });
  assert.equal(login.status, 200, `Admin login failed: ${login.text}`);
  return login.json.token as string;
}

before(async () => {
  const dbMod = await import("../server/db");
  const persMod = await import("../server/db/persistence");
  const appMod = await import("../server/app");
  const brainMod = await import("../server/ai/coverArtBrainService");
  const engineMod = await import("../server/ai/illustratedArtworkEngine");

  db = dbMod.db;
  buildCentralCoverArtBrief = brainMod.buildCentralCoverArtBrief;
  retrieveRelevantArtworkReferences = brainMod.retrieveRelevantArtworkReferences;
  getActiveArtworkProvider = engineMod.getActiveArtworkProvider;

  persMod.setActiveStore(new persMod.JsonStore(tmpDbPath));
  await db.init();
  const app = appMod.createApiApp();
  server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address() as any;
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

after(async () => {
  if (server) {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

describe("COVER ART BRAIN & LYRICS STUDIO FINAL ACCEPTANCE", () => {
  it("enforces single-registry counts and metadata derivation across frontend modules", () => {
    assert.equal(ILLUSTRATED_IDENTITY_DIRECTIONS.length, 15);
    assert.equal(ACTIVE_RELEASE_COVER_DIRECTIONS_META.length, 5);
    assert.equal(ARCHIVED_RELEASE_COVER_DIRECTIONS_META.length, 3);
    assert.equal(UNIFIED_CREATIVE_IDENTITY_STYLES.length, 20);

    const expectedPrimaryIds = CANONICAL_STYLE_MAPPINGS.filter((m) => m.isPrimaryDirection).map(
      (m) => m.id
    );
    assert.deepEqual(KNOWN_DIRECTION_IDS, expectedPrimaryIds);

    for (const dir of UNIFIED_CREATIVE_IDENTITY_STYLES) {
      assert.ok(dir.visualFamily, `Missing visualFamily on ${dir.id}`);
      assert.ok(dir.visualFamilyName, `Missing visualFamilyName on ${dir.id}`);
      assert.equal(dir.status, "active");
      assert.equal(dir.artistFacing, true);
    }

    // Legacy aliases resolve cleanly in both Creative Identity recipe engine & visual identity resolver
    const recipeFromLegacy = generateCreativeIdentityRecipe("Dara Flow", "cartoon-block-sunset");
    assert.equal(recipeFromLegacy.archetype.id, "underground-hip-hop-art");
    assert.equal(recipeFromLegacy.archetype.visualFamily, "street-illustration");

    const resolvedFromLegacy = resolveActiveArtistVisualIdentity({
      visualIdentity: {
        status: "approved",
        visualDirectionId: "cartoon-lounge-sofa",
        directionName: "Narrative Comic",
      },
    });
    assert.equal(resolvedFromLegacy.directionId, "narrative-hip-hop-comic");
    assert.equal(resolvedFromLegacy.styleItem?.visualFamily, "graphic-novel");
  });

  it("selects relevant references per brief, excludes unrelated/draft/cross-tenant items, enforces anti-copy & approved DNA, and reports provider honesty", async () => {
    const streetRef = db.createArtworkReference({
      title: "Lagos Alley Spray Mural Benchmark",
      category: "style_example",
      imageRef: "/api/admin/artwork-brain/references/media/ref_platform_artwork_brain_refs_street.png",
      visualFamily: "street-illustration",
      directionId: "underground-hip-hop-art",
      illustrationTechnique: "Paint-marker contours & halftone screenprint",
      lineworkCharacteristics: "Heavy angular black contours",
      compositionCharacteristics: "Fisheye street low angle",
      colorLanguage: "Asphalt black, brick red, sodium yellow",
      textureAndRendering: "Wheatpaste poster grit",
      characterTreatment: "Grounded street posture",
      moodAndAtmosphere: "Raw nocturnal Lagos hip-hop energy",
      suitableApplications: ["Single Cover", "Mixtape"],
      tags: ["lagos", "hip-hop", "street", "alley", "mural"],
      approvalStatus: "approved",
      visibility: "platform_shared",
      workspaceId: null,
      projectId: null,
      releaseId: null,
      createdBy: "admin@keedohub.test",
      approvedBy: "admin@keedohub.test",
      approvedAt: new Date().toISOString(),
    });

    const penRef = db.createArtworkReference({
      title: "Crowquill Acoustic Ballad Benchmark",
      category: "style_example",
      imageRef: "/api/admin/artwork-brain/references/media/ref_platform_artwork_brain_refs_ink.png",
      visualFamily: "pen-and-ink",
      directionId: "hand-inked-underground",
      illustrationTechnique: "Crowquill nib pen & warm paper wash",
      lineworkCharacteristics: "Delicate fine crosshatching",
      compositionCharacteristics: "Quiet centered silhouette",
      colorLanguage: "Cotton bone paper, India ink, muted amber",
      textureAndRendering: "Cold-press rag tooth",
      characterTreatment: "Intimate contemplative framing",
      moodAndAtmosphere: "Acoustic soul reflection and stillness",
      suitableApplications: ["Acoustic EP", "Vinyl Sleeve"],
      tags: ["acoustic", "soul", "ballad", "quiet", "ink"],
      approvalStatus: "approved",
      visibility: "platform_shared",
      workspaceId: null,
      projectId: null,
      releaseId: null,
      createdBy: "admin@keedohub.test",
      approvedBy: "admin@keedohub.test",
      approvedAt: new Date().toISOString(),
    });

    const streetMatches = retrieveRelevantArtworkReferences({
      workspaceId: "ws_alpha",
      visualFamily: "street-illustration",
      directionId: "underground-hip-hop-art",
      briefText: "Lagos night hip-hop alley mural energy",
      limit: 3,
    });
    assert.ok(streetMatches.some((r) => r.id === streetRef.id));
    assert.ok(!streetMatches.some((r) => r.id === penRef.id));
    assert.match(streetMatches[0].antiCopyNotice, /without copying/i);

    const inkMatches = retrieveRelevantArtworkReferences({
      workspaceId: "ws_alpha",
      visualFamily: "pen-and-ink",
      directionId: "hand-inked-underground",
      briefText: "Intimate acoustic soul ballad in quiet ink",
      limit: 3,
    });
    assert.ok(inkMatches.some((r) => r.id === penRef.id));
    assert.ok(!inkMatches.some((r) => r.id === streetRef.id));

    // Seed workspace + approved DNA for Kola Blaze and unapproved draft DNA for Adéọlá
    const kola = await signupArtist("kola-blaze@keedohub.test", "Kola Blaze");
    db.updateArtistDNA(kola.workspaceId, {
      stageName: "Kola Blaze",
      primaryGenre: "Hip-Hop",
      visualIdentity: {
        id: "vi_kola_1",
        versionNumber: 1,
        status: "approved",
        directionName: "Underground Hip-Hop Art",
        visualDirectionId: "underground-hip-hop-art",
        colorPalette: { primary: "#1C1917", accent: "#EA580C" },
      } as any,
    });
    const ade = await signupArtist("adeola-soul@keedohub.test", "Adéọlá");
    db.updateArtistDNA(ade.workspaceId, {
      stageName: "Adéọlá",
      primaryGenre: "Soul",
      visualIdentity: {
        id: "vi_ade_draft",
        versionNumber: 1,
        status: "draft_internal",
        directionName: "UNAPPROVED_DRAFT_STYLE",
        visualDirectionId: "cartoon-pop-surrealism",
      } as any,
    });

    // Brief generation respects approved DNA only and produces distinct directions
    const streetBrief = buildCentralCoverArtBrief({
      workspaceId: kola.workspaceId,
      directionId: "cartoon-block-sunset", // legacy alias -> underground-hip-hop-art
      projectTitle: "Danfo Midnight",
      mood: "Raw nocturnal Lagos hustle",
      concept: "Late-night Lagos street alley hustle with bold mural energy",
    });
    const inkBrief = buildCentralCoverArtBrief({
      workspaceId: ade.workspaceId,
      directionId: "hand-inked-underground",
      projectTitle: "Ifẹ́ Nígbà Gbogbo",
      mood: "Quiet acoustic reflection",
      concept: "Intimate acoustic soul ballad on warm rag paper",
    });

    assert.equal(streetBrief.direction.id, "underground-hip-hop-art");
    assert.equal(streetBrief.visualFamily.id, "street-illustration");
    assert.equal(streetBrief.approvedIdentityUsed, true);
    assert.equal(inkBrief.direction.id, "hand-inked-underground");
    assert.equal(inkBrief.visualFamily.id, "pen-and-ink");
    assert.equal(inkBrief.approvedIdentityUsed, false);
    assert.notEqual(streetBrief.direction.id, inkBrief.direction.id);
    assert.match(streetBrief.compiled.providerPrompt, /never copy/i);
    assert.ok(!JSON.stringify(inkBrief).includes("UNAPPROVED_DRAFT_STYLE"));
    assert.equal(streetBrief.references[0]?.id, streetRef.id);
    assert.equal(inkBrief.references[0]?.id, penRef.id);
    assert.equal(resolveCanonicalDirectionId("cartoon-block-sunset"), "underground-hip-hop-art");

    // Honest provider reporting when GEMINI_API_KEY is unset
    const provider = getActiveArtworkProvider();
    const caps = provider.getCapabilities();
    assert.equal(caps.configured, false);
    assert.equal(caps.supportsTrueImageToImageEdit, false);
    assert.equal(caps.supportsInpainting, false);
    assert.equal(caps.supportsMaskEditing, false);
    const failedGen = await provider.generate({
      prompt: streetBrief.compiled.providerPrompt,
      aspectRatio: "1:1",
    });
    assert.equal(failedGen.ok, false);
    assert.equal(failedGen.configured, false);
    assert.equal(failedGen.code, "PROVIDER_UNCONFIGURED");
  });

  it("secures Admin Reference Library upload, media streaming preview, approval, archive, and restore with RBAC and audit trail", async () => {
    const artist = await signupArtist("artist-ref-rbac@keedohub.test", "Tobi Wave");
    const adminToken = await createAdminToken();

    // Artist blocked from Admin upload
    const artistUpload = await apiFetch("/api/admin/artwork-brain/references/upload", {
      method: "POST",
      token: artist.token,
      body: { dataUrl: VALID_PNG_DATA_URL, fileName: "sample.png" },
    });
    assert.equal(artistUpload.status, 403);

    // SVG rejected by Admin upload
    const svgUpload = await apiFetch("/api/admin/artwork-brain/references/upload", {
      method: "POST",
      token: adminToken,
      body: {
        dataUrl: "data:image/svg+xml;base64," + Buffer.from("<svg></svg>").toString("base64"),
        fileName: "bad.svg",
      },
    });
    assert.equal(svgUpload.status, 400);

    // Valid PNG upload succeeds through existing private artwork storage pipeline
    const goodUpload = await apiFetch("/api/admin/artwork-brain/references/upload", {
      method: "POST",
      token: adminToken,
      body: { dataUrl: VALID_PNG_DATA_URL, fileName: "benchmark.png" },
    });
    assert.equal(goodUpload.status, 201, `Upload failed: ${goodUpload.text}`);
    assert.match(goodUpload.json.imageRef, /^\/api\/admin\/artwork-brain\/references\/media\/ref_platform_artwork_brain_refs_/);

    // Traversal / foreign key blocked
    const badMedia = await apiFetch(
      "/api/admin/artwork-brain/references/media/ref_other_ws_secret.png",
      { token: adminToken }
    );
    assert.equal(badMedia.status, 400);

    // Authenticated Admin preview streams exact PNG with nosniff & private no-store
    const preview = await apiFetch(goodUpload.json.imageRef, { token: adminToken });
    assert.equal(preview.status, 200);
    assert.equal(preview.headers.get("content-type"), "image/png");
    assert.equal(preview.headers.get("x-content-type-options"), "nosniff");
    assert.equal(preview.headers.get("cache-control"), "private, no-store");
    assert.ok(preview.buffer.length > 0);

    // Create -> Approve -> Archive -> Restore lifecycle
    const created = await apiFetch("/api/admin/artwork-brain/references", {
      method: "POST",
      token: adminToken,
      body: {
        title: "Uploaded Ink Benchmark",
        category: "style_example",
        visualFamily: "pen-and-ink",
        directionId: "editorial-panorama-line-art",
        imageRef: goodUpload.json.imageRef,
        illustrationTechnique: "Fountain pen linework",
        approvalStatus: "pending",
        visibility: "platform_shared",
      },
    });
    assert.equal(created.status, 201);
    const refId = created.json.reference.id;

    // Pending reference excluded from Brain retrieval
    const pendingCheck = retrieveRelevantArtworkReferences({
      workspaceId: artist.workspaceId,
      visualFamily: "pen-and-ink",
      briefText: "Fountain pen linework",
      limit: 10,
    });
    assert.ok(!pendingCheck.some((r) => r.id === refId));

    // Approve -> now Brain-eligible
    const approved = await apiFetch(`/api/admin/artwork-brain/references/${refId}`, {
      method: "PUT",
      token: adminToken,
      body: { approvalStatus: "approved" },
    });
    assert.equal(approved.status, 200);
    assert.equal(approved.json.reference.approvalStatus, "approved");

    const approvedCheck = retrieveRelevantArtworkReferences({
      workspaceId: artist.workspaceId,
      visualFamily: "pen-and-ink",
      briefText: "Fountain pen linework",
      limit: 10,
    });
    assert.ok(approvedCheck.some((r) => r.id === refId));

    // Archive -> excluded from Brain again
    const archived = await apiFetch(`/api/admin/artwork-brain/references/${refId}`, {
      method: "PUT",
      token: adminToken,
      body: { approvalStatus: "archived" },
    });
    assert.equal(archived.status, 200);
    assert.equal(archived.json.reference.approvalStatus, "archived");

    const archivedCheck = retrieveRelevantArtworkReferences({
      workspaceId: artist.workspaceId,
      visualFamily: "pen-and-ink",
      briefText: "Fountain pen linework",
      limit: 10,
    });
    assert.ok(!archivedCheck.some((r) => r.id === refId));

    // Restore -> pending
    const restored = await apiFetch(`/api/admin/artwork-brain/references/${refId}`, {
      method: "PUT",
      token: adminToken,
      body: { approvalStatus: "pending" },
    });
    assert.equal(restored.status, 200);
    assert.equal(restored.json.reference.approvalStatus, "pending");
  });

  it("generates a real Unicode Identity-H PDF lyric sheet using bundled SIL OFL Noto Sans fonts for Nigerian languages", () => {
    const regularPath = path.join(process.cwd(), "public", "fonts", "NotoSans-Regular.ttf");
    const boldPath = path.join(process.cwd(), "public", "fonts", "NotoSans-Bold.ttf");
    assert.ok(fs.existsSync(regularPath), "NotoSans-Regular.ttf must exist in public/fonts");
    assert.ok(fs.existsSync(boldPath), "NotoSans-Bold.ttf must exist in public/fonts");

    const fonts = {
      regularBase64: fs.readFileSync(regularPath).toString("base64"),
      boldBase64: fs.readFileSync(boldPath).toString("base64"),
    };

    const multilingualLyrics = [
      "[Verse 1 — Nigerian English & Pidgin]",
      "We rise before the morning bus hits Third Mainland Bridge",
      "Ọmọ abeg no wahala, we dey shine through every storm",
      "[Chorus — Yorùbá]",
      "Ẹ̀kọ́ òní bọ̀, Ṣàngó light the midnight road",
      "Ifẹ́ ni ọkàn wa, àwọn èèyàn ń rìn pẹ̀lú wa",
      "[Verse 2 — Igbo & Hausa]",
      "Ịhụnanya na-achị n'ụlọ anyị, Chineke bụ ọkụ",
      "Ɓangare guda na ɗaki, ƙasa mai ƴanci da gaskiya",
      // Decomposed NFD test (must normalize cleanly to NFC)
      "NFD check: " + "Ọmọ Ẹ̀kọ́ Ịhụnanya".normalize("NFD"),
    ].join("\n");

    const pdf = buildUnicodeLyricsPdf(
      {
        songTitle: "Èkó Ịhụnanya — Gaskiya",
        artistName: "Adéọlá × Chịdị",
        language: "English / Pidgin / Yorùbá / Igbo / Hausa",
        bpm: 112,
        explicit: false,
        docStatus: "draft",
        timingStatusLabel: "Estimated (Unverified)",
        writers: "Adéọlá, Chịdị, Sani Ƙ.",
        rawLyrics: multilingualLyrics,
      },
      fonts
    );

    const bytes = Buffer.from(pdf.output("arraybuffer"));
    const pdfAscii = bytes.toString("latin1");

    assert.ok(pdfAscii.startsWith("%PDF-"), "Output must be a valid PDF header");
    assert.ok(pdfAscii.includes("NotoSansUnicode"), "PDF must register embedded NotoSansUnicode font");
    assert.ok(pdfAscii.includes("Identity-H"), "PDF must use Identity-H Unicode encoding");
    assert.ok(pdfAscii.includes("/FontFile2"), "PDF must embed TrueType font stream (/FontFile2)");
    // Verify the active text drawing stream actually uses the embedded Unicode fonts (not /F1 Helvetica)
    assert.ok(!/\/F1\s+[\d.]+\s+Tf/.test(pdfAscii), "Text drawing stream must not use Helvetica (/F1)");
    assert.ok(/\/F1[56]\s+[\d.]+\s+Tf/.test(pdfAscii), "Text drawing stream must use NotoSansUnicode (/F15 or /F16)");
    assert.ok(bytes.length > 20000, `Embedded Unicode PDF should include font subset (got ${bytes.length} bytes)`);
  });

  it("exposes all 20 active canonical directions in Artist overview, rejects archived photo-composite choices, and never mutates Artist DNA on brief request", async () => {
    const artist = await signupArtist("artist-20dir@keedohub.test", "Temson Vibe");
    db.updateArtistDNA(artist.workspaceId, {
      stageName: "Temson Vibe",
      primaryGenre: "Afrobeats",
      visualIdentity: {
        id: "vi_temson_locked",
        versionNumber: 1,
        status: "approved",
        directionName: "Afro-Griot Painted",
        visualDirectionId: "afro-griot-painted",
      } as any,
    });
    const beforeDna = JSON.stringify(db.getArtistDNA(artist.workspaceId));

    const overview = await apiFetch(`/api/workspaces/${artist.workspaceId}/intelligence/overview`, {
      token: artist.token,
    });
    assert.equal(overview.status, 200);
    assert.equal(overview.json.visualFamilies.length, 5);
    assert.equal(overview.json.directions.length, 20);
    assert.equal(overview.json.visualIdentityDirections.length, 15);
    assert.equal(overview.json.releaseCoverDirections.length, 5);

    const activeIds = new Set<string>(overview.json.directions.map((d: any) => d.id));
    for (const archivedId of ["editorial-portrait-cover", "analog-35mm-film", "chrome-modern-pop"]) {
      assert.ok(!activeIds.has(archivedId), `Archived direction ${archivedId} must not appear in Artist overview`);
    }

    // Legacy alias request resolves cleanly and never mutates Artist DNA
    const legacyReq = await apiFetch(
      `/api/workspaces/${artist.workspaceId}/intelligence/cover-art-brain/request`,
      {
        method: "POST",
        token: artist.token,
        body: {
          releaseTitle: "Sunrise Bus",
          moodOrTheme: "Warm Lagos sunset street energy",
          directionId: "cartoon-block-sunset",
        },
      }
    );
    assert.equal(legacyReq.status, 201, `Expected 201 on alias brief request: ${legacyReq.text}`);
    assert.equal(legacyReq.json.job.directionId, "underground-hip-hop-art");
    assert.equal(JSON.stringify(db.getArtistDNA(artist.workspaceId)), beforeDna);

    // Explicit archived photo-composite direction rejected for new requests
    const archivedReq = await apiFetch(
      `/api/workspaces/${artist.workspaceId}/intelligence/cover-art-brain/request`,
      {
        method: "POST",
        token: artist.token,
        body: {
          releaseTitle: "Old Film",
          moodOrTheme: "35mm photo",
          directionId: "editorial-portrait-cover",
        },
      }
    );
    assert.equal(archivedReq.status, 400);
    assert.equal(archivedReq.json.code, "ARCHIVED_DIRECTION_UNAVAILABLE");
  });

  it("enforces Admin-only Reference Library deletion with R2/media retention, audit logging, and pending status on restore", async () => {
    const artist = await signupArtist("artist-del-check@keedohub.test", "Kachi");
    const supportAcc = await signupArtist("support-del-check@keedohub.test", "Support Ops");
    assert.equal(db.updateUserSystemRole(supportAcc.userId, "support"), true);
    const supportLogin = await apiFetch("/api/auth/login", {
      method: "POST",
      body: { email: "support-del-check@keedohub.test", password: "StrongPassword123!" },
    });
    assert.equal(supportLogin.status, 200);
    const supportToken = supportLogin.json.token as string;
    const adminToken = await createAdminToken();

    const upload = await apiFetch("/api/admin/artwork-brain/references/upload", {
      method: "POST",
      token: adminToken,
      body: { dataUrl: VALID_PNG_DATA_URL, fileName: "retained-ref.png" },
    });
    assert.equal(upload.status, 201);
    const imageRef = upload.json.imageRef as string;

    const created = await apiFetch("/api/admin/artwork-brain/references", {
      method: "POST",
      token: adminToken,
      body: {
        title: "Deletable Benchmark Metadata",
        category: "style_example",
        visualFamily: "pen-and-ink",
        directionId: "hand-inked-underground",
        imageRef,
        approvalStatus: "approved",
        visibility: "platform_shared",
      },
    });
    assert.equal(created.status, 201);
    const refId = created.json.reference.id as string;

    // Artist and Support blocked from deleting reference metadata
    const artistDel = await apiFetch(`/api/admin/artwork-brain/references/${refId}`, {
      method: "DELETE",
      token: artist.token,
    });
    assert.equal(artistDel.status, 403);

    const supportDel = await apiFetch(`/api/admin/artwork-brain/references/${refId}`, {
      method: "DELETE",
      token: supportToken,
    });
    assert.equal(supportDel.status, 403);

    // Admin permanent metadata delete removes record, retains underlying media object, and logs audit event
    const adminDel = await apiFetch(`/api/admin/artwork-brain/references/${refId}`, {
      method: "DELETE",
      token: adminToken,
    });
    assert.equal(adminDel.status, 200, `Expected 200 on Admin DELETE: ${adminDel.text}`);
    assert.equal(adminDel.json.deletedId, refId);
    assert.equal(adminDel.json.mediaRetained, true);
    assert.equal(db.getArtworkReferenceById(refId), undefined);

    const retainedMedia = await apiFetch(imageRef, { token: adminToken });
    assert.equal(retainedMedia.status, 200, "Stored private/R2 media object must be retained");

    const auditLogs = db.getAdminAuditLogs({ action: "ARTWORK_REFERENCE_DELETED", limit: 20 });
    const matchedAudit = auditLogs.find((l) => l.targetId === refId);
    assert.ok(matchedAudit, "ARTWORK_REFERENCE_DELETED audit log must be recorded");
    assert.equal((matchedAudit.details as any)?.mediaObjectRetained, true);
  });

  it("unifies 8 MB image upload validation, 15 MB Express JSON limit, MIME-spoofing, and malformed base64 checks across Artist and Admin routes", async () => {
    const artist = await signupArtist("artist-upload-val@keedohub.test", "Bola Beats");
    const adminToken = await createAdminToken();

    const exact8MbPng = createValidPngBuffer(256, 256, 8 * 1024 * 1024);
    assert.equal(exact8MbPng.length, 8 * 1024 * 1024);
    const exact8MbDataUrl = `data:image/png;base64,${exact8MbPng.toString("base64")}`;

    const over8MbPng = createValidPngBuffer(256, 256, 8 * 1024 * 1024 + 1);
    assert.equal(over8MbPng.length, 8 * 1024 * 1024 + 1);
    const over8MbDataUrl = `data:image/png;base64,${over8MbPng.toString("base64")}`;

    // Exact 8 MB succeeds on BOTH Admin upload and Artist Cover Art request (proving 15 MB body limit accommodates base64 expansion)
    const admin8Mb = await apiFetch("/api/admin/artwork-brain/references/upload", {
      method: "POST",
      token: adminToken,
      body: { dataUrl: exact8MbDataUrl, fileName: "exact-8mb.png" },
    });
    assert.equal(admin8Mb.status, 201, `Admin 8 MB PNG should pass: ${admin8Mb.text}`);

    const artist8Mb = await apiFetch(
      `/api/workspaces/${artist.workspaceId}/intelligence/cover-art-brain/request`,
      {
        method: "POST",
        token: artist.token,
        body: {
          releaseTitle: "Eight Megs",
          moodOrTheme: "Exact limit reference",
          directionId: "afro-griot-painted",
          referenceImageDataUrl: exact8MbDataUrl,
        },
      }
    );
    assert.equal(artist8Mb.status, 201, `Artist 8 MB PNG should pass: ${artist8Mb.text}`);

    // 8 MB + 1 byte fails on BOTH
    const adminOver8Mb = await apiFetch("/api/admin/artwork-brain/references/upload", {
      method: "POST",
      token: adminToken,
      body: { dataUrl: over8MbDataUrl, fileName: "over-8mb.png" },
    });
    assert.equal(adminOver8Mb.status, 400);

    const artistOver8Mb = await apiFetch(
      `/api/workspaces/${artist.workspaceId}/intelligence/cover-art-brain/request`,
      {
        method: "POST",
        token: artist.token,
        body: {
          releaseTitle: "Too Heavy",
          directionId: "afro-griot-painted",
          referenceImageDataUrl: over8MbDataUrl,
        },
      }
    );
    assert.equal(artistOver8Mb.status, 400);

    // >15 MB JSON body returns 413 Payload Too Large on both
    const hugeBodyStr = "A".repeat(15 * 1024 * 1024 + 50000);
    const admin413 = await apiFetch("/api/admin/artwork-brain/references/upload", {
      method: "POST",
      token: adminToken,
      body: { dataUrl: `data:image/png;base64,${hugeBodyStr}` },
    });
    assert.equal(admin413.status, 413);

    const artist413 = await apiFetch(
      `/api/workspaces/${artist.workspaceId}/intelligence/cover-art-brain/request`,
      {
        method: "POST",
        token: artist.token,
        body: {
          releaseTitle: "Huge Body",
          referenceImageDataUrl: `data:image/png;base64,${hugeBodyStr}`,
        },
      }
    );
    assert.equal(artist413.status, 413);

    // Malformed, empty, SVG, spoofed MIME, and corrupt non-image payloads rejected on BOTH
    const rawPngBase64 = createValidPngBuffer(256, 256).toString("base64");
    const badPayloads = [
      { label: "malformed base64 chars", dataUrl: "data:image/png;base64,!@#$%^&*()" },
      { label: "bad base64 alignment", dataUrl: "data:image/png;base64,abc" },
      { label: "empty base64 payload", dataUrl: "data:image/png;base64," },
      {
        label: "svg data url",
        dataUrl: `data:image/svg+xml;base64,${Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'></svg>").toString("base64")}`,
      },
      {
        label: "disguised svg in png header",
        dataUrl: `data:image/png;base64,${Buffer.from("<svg><script>alert(1)</script></svg>").toString("base64")}`,
      },
      {
        label: "spoofed mime (PNG bytes labeled JPEG)",
        dataUrl: `data:image/jpeg;base64,${rawPngBase64}`,
      },
      {
        label: "corrupt random bytes",
        dataUrl: `data:image/png;base64,${Buffer.from("deadbeef01020304corruptimage").toString("base64")}`,
      },
    ];

    for (const bad of badPayloads) {
      const aRes = await apiFetch("/api/admin/artwork-brain/references/upload", {
        method: "POST",
        token: adminToken,
        body: { dataUrl: bad.dataUrl, fileName: "bad.png" },
      });
      assert.equal(aRes.status, 400, `Admin upload should reject ${bad.label}, got ${aRes.status}`);

      const wRes = await apiFetch(
        `/api/workspaces/${artist.workspaceId}/intelligence/cover-art-brain/request`,
        {
          method: "POST",
          token: artist.token,
          body: {
            releaseTitle: "Validation Check",
            directionId: "afro-griot-painted",
            referenceImageDataUrl: bad.dataUrl,
          },
        }
      );
      assert.equal(wRes.status, 400, `Artist request should reject ${bad.label}, got ${wRes.status}`);
    }
  });

  it("isolates Lyrics Studio drafts per workspace/release and surfaces explicit recovery vs conflict without silent overwrites", () => {
    const storeMap = new Map<string, string>();
    const memStorage: StorageLike = {
      getItem: (k) => (storeMap.has(k) ? storeMap.get(k)! : null),
      setItem: (k, v) => {
        storeMap.set(k, v);
      },
      removeItem: (k) => {
        storeMap.delete(k);
      },
    };

    const makeSnapshot = (rawLyrics: string, songTitle = "Midnight Bridge"): LyricsEditableStateSnapshot => ({
      songTitle,
      artistName: "Adéọlá",
      language: "English / Yorùbá",
      bpm: 112,
      explicit: false,
      writersText: "Adéọlá",
      rawLyrics,
      docStatus: "draft",
      timedLines: [],
    });

    assert.equal(buildLyricsDraftStorageKey("ws_1", "rel_1"), "kh_lyrics_draft_ws_1_rel_1");
    assert.equal(buildLyricsDraftStorageKey("ws_1", null), "kh_lyrics_draft_ws_1_standalone");

    const emptyServer = makeSnapshot("");
    const serverHashEmpty = buildLyricsContentHash(emptyServer);

    saveScopedLyricsDraft(
      {
        workspaceId: "ws_1",
        releaseId: "rel_1",
        baseServerHash: serverHashEmpty,
        snapshot: makeSnapshot("Line one in local draft\nLine two in local draft"),
      },
      memStorage
    );

    // Cross-workspace and cross-release isolation
    assert.equal(loadScopedLyricsDraft("ws_2", "rel_1", memStorage), null);
    assert.equal(loadScopedLyricsDraft("ws_1", "rel_2", memStorage), null);
    assert.equal(loadScopedLyricsDraft("ws_1", null, memStorage), null);

    const saved = loadScopedLyricsDraft("ws_1", "rel_1", memStorage);
    assert.ok(saved);

    // Same content -> no banner
    assert.equal(
      evaluateDraftRecovery(saved, makeSnapshot("Line one in local draft\nLine two in local draft")).mode,
      "none"
    );

    // Empty server + local draft -> uncontested recovery
    const uncontested = evaluateDraftRecovery(saved, emptyServer);
    assert.equal(uncontested.mode, "uncontested_recovery");

    // Non-empty or updated server -> explicit conflict (never silent overwrite)
    const serverVersion = makeSnapshot("Server verse line one\nServer verse line two");
    const conflict = evaluateDraftRecovery(saved, serverVersion);
    assert.equal(conflict.mode, "conflict");
    if (conflict.mode === "conflict") {
      assert.deepEqual(conflict.localPreviewLines, [
        "Line one in local draft",
        "Line two in local draft",
      ]);
      assert.deepEqual(conflict.serverPreviewLines, [
        "Server verse line one",
        "Server verse line two",
      ]);
    }

    // Save a standalone draft in ws_1 and ensure clearing rel_1 does not remove standalone
    saveScopedLyricsDraft(
      {
        workspaceId: "ws_1",
        releaseId: null,
        baseServerHash: serverHashEmpty,
        snapshot: makeSnapshot("Standalone hook"),
      },
      memStorage
    );
    clearScopedLyricsDraft("ws_1", "rel_1", memStorage);
    assert.equal(loadScopedLyricsDraft("ws_1", "rel_1", memStorage), null);
    assert.ok(loadScopedLyricsDraft("ws_1", null, memStorage));
  });
});

