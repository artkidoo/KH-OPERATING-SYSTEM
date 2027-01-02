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
fs.mkdirSync(tmpArtDir, { recursive: true });
process.env.NODE_ENV = "test";
process.env.ALLOW_DEMO_MODE = "false";
process.env.DB_ENGINE = "json";
process.env.KEEDOHUB_JSON_DB_PATH = tmpDbPath;
process.env.KEEDOHUB_ARTWORK_STUDIO_DIR = tmpArtDir;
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
  clearLyricsDraft,
  computeLyricsTextHash,
  evaluateDraftRecovery,
  getLyricsDraftStorageKey,
  readLyricsDraft,
  writeLyricsDraft,
  type LyricsDraftStorageLike,
} from "../src/utils/lyricsDraftStorage";

// Pure-Node 256×256 valid PNG generator (satisfies ≥ 200×200 cover inspector minimum)
function createValidPngDataUrl(width = 256, height = 256): string {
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
  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0)),
  ]);
  return `data:image/png;base64,${png.toString("base64")}`;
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

  it("exposes all 20 active canonical directions in Artist overview and rejects archived photo-composite directions on request", async () => {
    const artist = await signupArtist("twenty-dirs@keedohub.test", "Kemi Beats");
    const overview = await apiFetch(
      `/api/workspaces/${artist.workspaceId}/intelligence/overview`,
      { token: artist.token }
    );
    assert.equal(overview.status, 200, `Overview failed: ${overview.text}`);
    assert.equal(overview.json.directions.length, 20);
    const identityCount = overview.json.directions.filter(
      (d: any) => d.directionType === "identity"
    ).length;
    const releaseCount = overview.json.directions.filter(
      (d: any) => d.directionType === "release"
    ).length;
    assert.equal(identityCount, 15);
    assert.equal(releaseCount, 5);

    // Archived photo-composite direction rejected cleanly
    const rejected = await apiFetch(
      `/api/workspaces/${artist.workspaceId}/intelligence/cover-art-brain/request`,
      {
        method: "POST",
        token: artist.token,
        body: {
          releaseTitle: "Legacy Photo Test",
          directionId: "editorial_portrait",
        },
      }
    );
    assert.equal(rejected.status, 400);
    assert.equal(rejected.json.code, "ARCHIVED_DIRECTION_UNAVAILABLE");
  });

  it("enforces unified 8 MB reference upload validation, blocks spoofed MIME/malformed base64/SVG, and audits Admin metadata deletion with media retention", async () => {
    const artist = await signupArtist("upload-check@keedohub.test", "Seyi Vibe");
    const adminToken = await createAdminToken();

    // Spoofed MIME: declares image/jpeg while payload is valid PNG bytes
    const pngBase64 = VALID_PNG_DATA_URL.split(",")[1];
    const spoofed = await apiFetch("/api/admin/artwork-brain/references/upload", {
      method: "POST",
      token: adminToken,
      body: {
        dataUrl: `data:image/jpeg;base64,${pngBase64}`,
        fileName: "spoofed.jpg",
      },
    });
    assert.equal(spoofed.status, 400);
    assert.match(String(spoofed.json.error || ""), /does not match/i);

    // Malformed base64 (non-multiple of 4 / invalid chars)
    const malformed = await apiFetch("/api/admin/artwork-brain/references/upload", {
      method: "POST",
      token: adminToken,
      body: {
        dataUrl: "data:image/png;base64,ABC!",
        fileName: "bad.png",
      },
    });
    assert.equal(malformed.status, 400);

    // Oversized > 2 MB valid PNG succeeds via scoped 15 MB parser on Admin upload route
    const noisyPng = (() => {
      const width = 800;
      const height = 800;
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
      ihdr[8] = 8;
      ihdr[9] = 2;
      const rowLen = 1 + width * 3;
      const raw = Buffer.alloc(rowLen * height);
      let seed = 0x12345678;
      for (let y = 0; y < height; y++) {
        const base = y * rowLen;
        raw[base] = 0;
        for (let i = 1; i < rowLen; i++) {
          seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
          raw[base + i] = seed >>> 24;
        }
      }
      const idat = zlib.deflateSync(raw, { level: 1 });
      const png = Buffer.concat([
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
        chunk("IHDR", ihdr),
        chunk("IDAT", idat),
        chunk("IEND", Buffer.alloc(0)),
      ]);
      return `data:image/png;base64,${png.toString("base64")}`;
    })();
    assert.ok(noisyPng.length > 2 * 1024 * 1024, `Expected >2 MB base64 PNG, got ${noisyPng.length}`);
    const okBig = await apiFetch("/api/admin/artwork-brain/references/upload", {
      method: "POST",
      token: adminToken,
      body: { dataUrl: noisyPng, fileName: "large_valid.png" },
    });
    assert.equal(okBig.status, 201, `Large valid PNG failed: ${okBig.text}`);

    // Create + Delete metadata audit check + mediaRetained: true
    const created = await apiFetch("/api/admin/artwork-brain/references", {
      method: "POST",
      token: adminToken,
      body: {
        title: "Audit Delete Check Ref",
        category: "style_example",
        visualFamily: "pen-and-ink",
        directionId: "editorial-panorama-line-art",
        imageRef: okBig.json.imageRef,
        approvalStatus: "pending",
        visibility: "platform_shared",
      },
    });
    assert.equal(created.status, 201);
    const refId = created.json.reference.id;

    // Artist forbidden from deleting Admin reference
    const artistDel = await apiFetch(`/api/admin/artwork-brain/references/${refId}`, {
      method: "DELETE",
      token: artist.token,
    });
    assert.equal(artistDel.status, 403);

    const adminDel = await apiFetch(`/api/admin/artwork-brain/references/${refId}`, {
      method: "DELETE",
      token: adminToken,
    });
    assert.equal(adminDel.status, 200);
    assert.equal(adminDel.json.mediaRetained, true);

    const auditHit = db
      .getAdminAuditLogs(50)
      .find((log: any) => log.action === "ARTWORK_REFERENCE_DELETED" && log.targetId === refId);
    assert.ok(auditHit, "Expected ARTWORK_REFERENCE_DELETED audit log entry");
    assert.equal(auditHit.details?.mediaObjectRetained, true);
  });

  it("isolates Lyrics Studio local drafts per workspace/release and distinguishes recovery vs conflict", () => {
    const store = new Map<string, string>();
    const memoryStorage: LyricsDraftStorageLike = {
      getItem: (k) => store.get(k) ?? null,
      setItem: (k, v) => {
        store.set(k, v);
      },
      removeItem: (k) => {
        store.delete(k);
      },
    };

    const keyA = getLyricsDraftStorageKey("ws_one", "rel_1");
    const keyB = getLyricsDraftStorageKey("ws_two", "rel_1");
    assert.notEqual(keyA, keyB);

    const serverV1 = "[Verse]\nLines from server v1";
    const baseHash = computeLyricsTextHash(serverV1);

    writeLyricsDraft(
      {
        workspaceId: "ws_one",
        releaseId: "rel_1",
        rawLyrics: "[Verse]\nLocal unsaved edit",
        docStatus: "draft",
        baseServerHash: baseHash,
        baseServerUpdatedAt: null,
      },
      memoryStorage
    );

    // Cross-workspace isolation
    assert.equal(readLyricsDraft("ws_two", "rel_1", memoryStorage), null);

    // Uncontested recovery when server matches baseline hash
    const ws1Draft = readLyricsDraft("ws_one", "rel_1", memoryStorage);
    const uncontested = evaluateDraftRecovery({
      draft: ws1Draft,
      serverLyricsText: serverV1,
    });
    assert.equal(uncontested.kind, "uncontested_recovery");

    // Conflict when server changed since local draft fork
    const conflict = evaluateDraftRecovery({
      draft: ws1Draft,
      serverLyricsText: "[Verse]\nNewer server v2",
    });
    assert.equal(conflict.kind, "conflict");

    // Clear removes draft cleanly
    clearLyricsDraft("ws_one", "rel_1", memoryStorage);
    assert.equal(readLyricsDraft("ws_one", "rel_1", memoryStorage), null);
  });
});
