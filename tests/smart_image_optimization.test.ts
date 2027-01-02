import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import type { AddressInfo } from "node:net";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-smart-img-test-"));
const tempDbPath = path.join(tempDir, "test_smart_img_db.json");
const tempCoversDir = path.join(tempDir, "covers");
const tempArtworkDir = path.join(tempDir, "artwork");
fs.mkdirSync(tempCoversDir, { recursive: true });
fs.mkdirSync(tempArtworkDir, { recursive: true });

process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
delete process.env.GEMINI_API_KEY;
delete process.env.OBJECT_STORAGE_BUCKET;
delete process.env.R2_BUCKET_NAME;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;
process.env.KEEDOHUB_COVER_DIR = tempCoversDir;
process.env.KEEDOHUB_ARTWORK_STUDIO_DIR = tempArtworkDir;
process.env.NODE_ENV = "test";
process.env.ALLOW_DEMO_MODE = "true";
process.env.ADMIN_BOOTSTRAP_EMAIL = "admin-img@keedohub.test";
process.env.ADMIN_BOOTSTRAP_PASSWORD = "AdminStrongPassword!123";
process.env.AUTH_RATE_LIMIT_PER_MIN = "500";
process.env.CAMPAIGN_MEDIA_SIGNING_SECRET = "test-img-signing-secret-0123456789abcdef0123456789";

import {
  clearAuthorizedImageCache,
  fetchCachedAuthorizedImageUrl,
  getArtworkStyleThumbUrl,
  getAuthorizedImageCacheStats,
  withImageVariant,
} from "../src/utils/smartImage";
import {
  clearThumbnailCache,
  generateThumbnailDerivative,
  parseThumbnailVariant,
} from "../server/audio/thumbnailService";

describe("Smart Data-Saving Image Optimisation", () => {
  let db: typeof import("../server/db").db;
  let JsonStore: typeof import("../server/db/persistence").JsonStore;
  let setActiveStore: typeof import("../server/db/persistence").setActiveStore;
  let campaignStorage: typeof import("../server/audio/campaignObjectStorage");
  let storePrivateArtworkBufferDurable: typeof import("../server/audio/artworkStudioStorage").storePrivateArtworkBufferDurable;
  let server: http.Server;
  let baseUrl = "";
  let sampleSourceJpg: Buffer;

  let adminToken = "";
  let artistTokenA = "";
  let workspaceIdA = "";
  let artistTokenB = "";
  let workspaceIdB = "";
  let publicCoverFile = "";
  let privateCoverFile = "";
  let privateCoverReleaseId = "";
  let refStorageKey = "";
  let intelStorageKey = "";
  let cs2AssetId = "";

  before(async () => {
    const dbMod = await import("../server/db");
    db = dbMod.db;
    const pers = await import("../server/db/persistence");
    JsonStore = pers.JsonStore;
    setActiveStore = pers.setActiveStore;
    campaignStorage = await import("../server/audio/campaignObjectStorage");
    const artStorage = await import("../server/audio/artworkStudioStorage");
    storePrivateArtworkBufferDurable = artStorage.storePrivateArtworkBufferDurable;

    setActiveStore(new JsonStore(tempDbPath));
    await db.initialize();

    const { createApiApp } = await import("../server/app");
    const app = await createApiApp();
    server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;

    // Use a real large artwork style JPEG as source test media (>500 KB)
    const styleFiles = fs
      .readdirSync(path.resolve("public/artwork-styles"))
      .filter((f) => f.endsWith(".jpg"));
    assert.ok(styleFiles.length > 0, "Expected artwork style JPGs in public/artwork-styles");
    sampleSourceJpg = fs.readFileSync(path.resolve("public/artwork-styles", styleFiles[0]));
    assert.ok(sampleSourceJpg.length > 100_000, "Expected source JPG > 100 KB");

    const loginAdmin = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: process.env.ADMIN_BOOTSTRAP_EMAIL,
        password: process.env.ADMIN_BOOTSTRAP_PASSWORD,
      }),
    }).then((r) => r.json());
    adminToken = loginAdmin.token;

    const signupARes = await fetch(`${baseUrl}/api/auth/signup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: "Artist Alpha",
        workspaceName: "Artist Alpha Studio",
        email: "artist-alpha-img@keedohub.test",
        password: "StrongPassword!123",
        identityType: "artist",
      }),
    });
    assert.equal(signupARes.status, 201, "Expected Artist Alpha signup 201");
    const signupA = await signupARes.json();
    artistTokenA = signupA.token;
    workspaceIdA = signupA.workspaces?.[0]?.id || signupA.activeWorkspace?.id;

    const signupBRes = await fetch(`${baseUrl}/api/auth/signup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: "Artist Beta",
        workspaceName: "Artist Beta Studio",
        email: "artist-beta-img@keedohub.test",
        password: "StrongPassword!123",
        identityType: "artist",
      }),
    });
    assert.equal(signupBRes.status, 201, "Expected Artist Beta signup 201");
    const signupB = await signupBRes.json();
    artistTokenB = signupB.token;
    workspaceIdB = signupB.workspaces?.[0]?.id || signupB.activeWorkspace?.id;

    // Enable public artist profile for Artist Alpha
    db.updateArtistDNA(workspaceIdA, {
      artistName: "Artist Alpha",
      stageName: "Artist Alpha",
      publicEnabled: true,
      publicSlug: "artist-alpha-img-test",
    } as any);

    // Seed public approved cover + private draft cover with metadata
    publicCoverFile = "cover_public_thumb_test.jpg";
    privateCoverFile = "cover_private_thumb_test.jpg";
    campaignStorage.storeCampaignMediaSync({
      fileName: publicCoverFile,
      buffer: sampleSourceJpg,
      contentType: "image/jpeg",
      workspaceId: workspaceIdA,
      category: "release_cover",
    });
    campaignStorage.storeCampaignMediaSync({
      fileName: privateCoverFile,
      buffer: sampleSourceJpg,
      contentType: "image/jpeg",
      workspaceId: workspaceIdA,
      category: "release_cover",
    });

    const publicRelease = db.createRelease(workspaceIdA, {
      artistName: "Artist Alpha",
      title: "Public Thumb Test",
      releaseType: "Single",
      status: "released",
      releaseDate: "2026-01-01",
      coverUrl: `/uploads/covers/${publicCoverFile}`,
      publicEnabled: true,
      publicSlug: "public-thumb-test",
    } as any);
    (db.getReleaseByIdGlobal(publicRelease.id) as any).coverStatus = "approved";
    assert.ok(publicRelease.id);

    const privateRelease = db.createRelease(workspaceIdA, {
      artistName: "Artist Alpha",
      title: "Private Draft Test",
      releaseType: "Single",
      status: "draft",
      releaseDate: "2027-06-01",
      coverUrl: `/uploads/covers/${privateCoverFile}`,
      publicEnabled: false,
      publicSlug: "private-draft-test",
    } as any);
    (db.getReleaseByIdGlobal(privateRelease.id) as any).coverStatus = "draft";
    privateCoverReleaseId = privateRelease.id;

    // Seed admin reference image
    const refStored = await storePrivateArtworkBufferDurable({
      workspaceId: "platform",
      projectId: "artwork_brain_refs",
      kind: "ref",
      ext: ".jpg",
      buffer: sampleSourceJpg,
      contentType: "image/jpeg",
    });
    refStorageKey = refStored.storageKey;

    // Seed private intelligence artwork asset for workspace A
    const intelStored = await storePrivateArtworkBufferDurable({
      workspaceId: workspaceIdA,
      projectId: "intel_test",
      kind: "rev",
      ext: ".jpg",
      buffer: sampleSourceJpg,
      contentType: "image/jpeg",
    });
    intelStorageKey = intelStored.storageKey;
    db.createBrainExecutionRun({
      workspaceId: workspaceIdA,
      productId: "cover_art_brain",
      status: "completed",
      requestedByUserId: signupA.user.id,
      artistVisible: true,
      title: "Intel Thumb Concept",
      promptSummary: "Test",
      outputArtifact: {
        publishedToArtist: true,
        privateAsset: {
          storageKey: intelStorageKey,
          mimeType: "image/jpeg",
          width: 1024,
          height: 1024,
        },
      },
    } as any);

    // Seed Content Studio v2 asset for workspace A
    const cs2Stored = await storePrivateArtworkBufferDurable({
      workspaceId: workspaceIdA,
      projectId: "cs2_test",
      kind: "rev",
      ext: ".jpg",
      buffer: sampleSourceJpg,
      contentType: "image/jpeg",
    });
    const cs2Item = db.createArtistContentItem({
      workspaceId: workspaceIdA,
      title: "Thumb Studio Card",
      platform: "instagram",
      contentFormat: "single_post",
      status: "approved",
      artistVisible: true,
    } as any);
    const cs2Asset = db.createArtistContentAsset({
      workspaceId: workspaceIdA,
      contentItemId: cs2Item.id,
      storageKey: cs2Stored.storageKey,
      mimeType: "image/jpeg",
      aspectRatio: "1:1",
      version: 1,
      artistVisible: true,
    } as any);
    cs2AssetId = cs2Asset.id;

    await db.flushPersistence();
  });

  after(async () => {
    clearAuthorizedImageCache();
    clearThumbnailCache();
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it("1. Pre-generated artwork-styles thumbnails exist for all 36 originals and save >85% bandwidth", () => {
    const srcDir = path.resolve("public/artwork-styles");
    const thumbDir = path.resolve("public/artwork-styles/thumbs");
    const originals = fs.readdirSync(srcDir).filter((f) => f.endsWith(".jpg"));
    assert.equal(originals.length, 36, "Expected 36 original artwork-styles JPGs");

    let origTotal = 0;
    let thumbTotal = 0;
    for (const file of originals) {
      const origStat = fs.statSync(path.join(srcDir, file));
      const thumbPath = path.join(thumbDir, file);
      assert.ok(fs.existsSync(thumbPath), `Missing thumbnail for ${file}`);
      const thumbStat = fs.statSync(thumbPath);
      assert.ok(thumbStat.size > 0 && thumbStat.size < origStat.size, `Thumbnail not smaller for ${file}`);
      origTotal += origStat.size;
      thumbTotal += thumbStat.size;
    }

    const savingsPct = ((origTotal - thumbTotal) / origTotal) * 100;
    assert.ok(savingsPct > 85, `Expected >85% savings, got ${savingsPct.toFixed(1)}%`);
  });

  it("2. smartImage helpers map paths safely, preserve signed tokens, and skip download/external URLs", () => {
    assert.equal(
      getArtworkStyleThumbUrl("/artwork-styles/golden-aura.jpg"),
      "/artwork-styles/thumbs/golden-aura.jpg"
    );
    assert.equal(
      getArtworkStyleThumbUrl("/artwork-styles/thumbs/golden-aura.jpg"),
      "/artwork-styles/thumbs/golden-aura.jpg"
    );
    assert.equal(
      withImageVariant("/uploads/covers/foo.png?token=abc123", "thumb"),
      "/uploads/covers/foo.png?token=abc123&variant=thumb"
    );
    assert.equal(
      withImageVariant("/api/workspaces/w1/content-studio/v2/assets/a1/file?download=1", "thumb"),
      "/api/workspaces/w1/content-studio/v2/assets/a1/file?download=1"
    );
    assert.equal(
      withImageVariant("https://example.com/photo.jpg", "thumb"),
      "https://example.com/photo.jpg"
    );
    assert.equal(withImageVariant("blob:http://localhost/123", "thumb"), "blob:http://localhost/123");
    assert.equal(withImageVariant("data:image/png;base64,abc", "thumb"), "data:image/png;base64,abc");
  });

  it("3. fetchCachedAuthorizedImageUrl deduplicates concurrent requests and caches repeat calls", async () => {
    clearAuthorizedImageCache();
    let fetchCalls = 0;
    const fetcher = async () => {
      fetchCalls += 1;
      await new Promise((r) => setTimeout(r, 20));
      return new Blob(["img"], { type: "image/jpeg" });
    };

    const [u1, u2, u3] = await Promise.all([
      fetchCachedAuthorizedImageUrl("/api/test/img?variant=thumb", fetcher),
      fetchCachedAuthorizedImageUrl("/api/test/img?variant=thumb", fetcher),
      fetchCachedAuthorizedImageUrl("/api/test/img?variant=thumb", fetcher),
    ]);
    assert.equal(fetchCalls, 1, "Concurrent calls should share one network request");
    assert.equal(u1, u2);
    assert.equal(u2, u3);

    const u4 = await fetchCachedAuthorizedImageUrl("/api/test/img?variant=thumb", fetcher);
    assert.equal(fetchCalls, 1, "Repeat call should hit LRU cache");
    assert.equal(u4, u1);
    assert.equal(getAuthorizedImageCacheStats().cachedCount, 1);

    clearAuthorizedImageCache();
    assert.equal(getAuthorizedImageCacheStats().cachedCount, 0);
  });

  it("4. thumbnailService parses variants and generates cached smaller progressive JPEG derivatives", async () => {
    assert.equal(parseThumbnailVariant({ variant: "thumb" }), "thumb");
    assert.equal(parseThumbnailVariant({ variant: "card" }), "card");
    assert.equal(parseThumbnailVariant({ w: "320" }), "thumb");
    assert.equal(parseThumbnailVariant({ w: "640" }), "card");
    assert.equal(parseThumbnailVariant({ variant: "full" }), null);
    assert.equal(parseThumbnailVariant({}), null);

    clearThumbnailCache();
    const first = await generateThumbnailDerivative({
      sourceBuffer: sampleSourceJpg,
      sourceMimeType: "image/jpeg",
      cacheKey: "unit-test-key",
      variant: "thumb",
    });
    assert.equal(first.isDerivative, true);
    assert.equal(first.cacheHit, false);
    assert.equal(first.mimeType, "image/jpeg");
    assert.ok(first.buffer.length < sampleSourceJpg.length * 0.25, "Expected >75% reduction");

    const second = await generateThumbnailDerivative({
      sourceBuffer: sampleSourceJpg,
      sourceMimeType: "image/jpeg",
      cacheKey: "unit-test-key",
      variant: "thumb",
    });
    assert.equal(second.isDerivative, true);
    assert.equal(second.cacheHit, true);
    assert.equal(second.buffer.length, first.buffer.length);
  });

  it("5. /uploads/covers/:fileName preserves full-res cache headers, derives public thumbs, and enforces auth & signed tokens", async () => {
    // Public full-res keeps public, max-age=300
    const pubFull = await fetch(`${baseUrl}/uploads/covers/${publicCoverFile}`);
    const pubFullBuf = Buffer.from(await pubFull.arrayBuffer());
    assert.equal(pubFull.status, 200);
    assert.equal(pubFull.headers.get("cache-control"), "public, max-age=300");
    assert.equal(pubFullBuf.length, sampleSourceJpg.length);

    // Public ?variant=thumb returns smaller JPEG + long immutable cache
    const pubThumb = await fetch(`${baseUrl}/uploads/covers/${publicCoverFile}?variant=thumb`);
    const pubThumbBuf = Buffer.from(await pubThumb.arrayBuffer());
    assert.equal(pubThumb.status, 200);
    assert.equal(pubThumb.headers.get("cache-control"), "public, max-age=86400, immutable");
    assert.equal(pubThumb.headers.get("x-kh-image-variant"), "thumb");
    assert.equal(pubThumb.headers.get("x-kh-thumb-derived"), "true");
    assert.ok(pubThumbBuf.length < pubFullBuf.length * 0.25);

    // Private unauthorized cover with ?variant=thumb MUST still be 403
    const privUnauth = await fetch(`${baseUrl}/uploads/covers/${privateCoverFile}?variant=thumb`);
    assert.equal(privUnauth.status, 403);

    // Signed URL with &variant=thumb MUST validate HMAC and return derivative
    const minted = campaignStorage.mintCampaignMediaToken({
      fileName: privateCoverFile,
      workspaceId: workspaceIdA,
      releaseId: privateCoverReleaseId,
    });
    const privSigned = await fetch(
      `${baseUrl}/uploads/covers/${privateCoverFile}?token=${encodeURIComponent(minted.token)}&variant=thumb`
    );
    const privSignedBuf = Buffer.from(await privSigned.arrayBuffer());
    assert.equal(privSigned.status, 200);
    assert.equal(privSigned.headers.get("cache-control"), "private, max-age=300");
    assert.equal(privSigned.headers.get("x-kh-thumb-derived"), "true");
    assert.ok(privSignedBuf.length < sampleSourceJpg.length * 0.25);
  });

  it("6. Admin reference media enforces RBAC while serving cached thumbs only on ?variant=thumb", async () => {
    const artistDenied = await fetch(
      `${baseUrl}/api/admin/artwork-brain/references/media/${refStorageKey}?variant=thumb`,
      { headers: { Authorization: `Bearer ${artistTokenA}` } }
    );
    assert.equal(artistDenied.status, 403);

    const adminFull = await fetch(
      `${baseUrl}/api/admin/artwork-brain/references/media/${refStorageKey}`,
      { headers: { Authorization: `Bearer ${adminToken}` } }
    );
    assert.equal(adminFull.status, 200);
    assert.equal(adminFull.headers.get("cache-control"), "private, no-store");
    const fullLen = (await adminFull.arrayBuffer()).byteLength;

    const adminThumb = await fetch(
      `${baseUrl}/api/admin/artwork-brain/references/media/${refStorageKey}?variant=thumb`,
      { headers: { Authorization: `Bearer ${adminToken}` } }
    );
    assert.equal(adminThumb.status, 200);
    assert.equal(adminThumb.headers.get("cache-control"), "private, max-age=600");
    assert.equal(adminThumb.headers.get("x-kh-image-variant"), "thumb");
    const thumbLen = (await adminThumb.arrayBuffer()).byteLength;
    assert.ok(thumbLen < fullLen * 0.25);
  });

  it("7. Private intelligence & Content Studio v2 assets enforce tenant isolation and keep downloads/full-res no-store", async () => {
    // Intelligence asset: cross-tenant denied
    const crossIntel = await fetch(
      `${baseUrl}/api/workspaces/${workspaceIdB}/intelligence/assets/${intelStorageKey}?variant=thumb`,
      { headers: { Authorization: `Bearer ${artistTokenB}` } }
    );
    assert.equal(crossIntel.status, 404);

    // Intelligence asset: full-res no-store, thumb cached & smaller
    const intelFull = await fetch(
      `${baseUrl}/api/workspaces/${workspaceIdA}/intelligence/assets/${intelStorageKey}`,
      { headers: { Authorization: `Bearer ${artistTokenA}` } }
    );
    assert.equal(intelFull.status, 200);
    assert.equal(intelFull.headers.get("cache-control"), "private, no-store");

    const intelThumb = await fetch(
      `${baseUrl}/api/workspaces/${workspaceIdA}/intelligence/assets/${intelStorageKey}?variant=thumb`,
      { headers: { Authorization: `Bearer ${artistTokenA}` } }
    );
    assert.equal(intelThumb.status, 200);
    assert.equal(intelThumb.headers.get("cache-control"), "private, max-age=600");
    assert.ok((await intelThumb.arrayBuffer()).byteLength < sampleSourceJpg.length * 0.25);

    // Content Studio v2 asset: cross-tenant denied
    const crossCs2 = await fetch(
      `${baseUrl}/api/workspaces/${workspaceIdB}/content-studio/v2/assets/${cs2AssetId}/file?variant=thumb`,
      { headers: { Authorization: `Bearer ${artistTokenB}` } }
    );
    assert.equal(crossCs2.status, 404);

    // Content Studio v2 asset: ?download=1 ignores ?variant=thumb and stays private, no-store + full size
    const cs2Download = await fetch(
      `${baseUrl}/api/workspaces/${workspaceIdA}/content-studio/v2/assets/${cs2AssetId}/file?download=1&variant=thumb`,
      { headers: { Authorization: `Bearer ${artistTokenA}` } }
    );
    assert.equal(cs2Download.status, 200);
    assert.equal(cs2Download.headers.get("cache-control"), "private, no-store");
    assert.match(cs2Download.headers.get("content-disposition") || "", /^attachment;/);
    assert.equal((await cs2Download.arrayBuffer()).byteLength, sampleSourceJpg.length);

    // Content Studio v2 asset: ?variant=thumb returns smaller JPEG + private, max-age=600
    const cs2Thumb = await fetch(
      `${baseUrl}/api/workspaces/${workspaceIdA}/content-studio/v2/assets/${cs2AssetId}/file?variant=thumb`,
      { headers: { Authorization: `Bearer ${artistTokenA}` } }
    );
    assert.equal(cs2Thumb.status, 200);
    assert.equal(cs2Thumb.headers.get("cache-control"), "private, max-age=600");
    assert.equal(cs2Thumb.headers.get("x-kh-image-variant"), "thumb");
    assert.ok((await cs2Thumb.arrayBuffer()).byteLength < sampleSourceJpg.length * 0.25);
  });
});
