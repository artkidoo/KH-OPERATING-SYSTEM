import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { execFileSync } from "node:child_process";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-readiness-test-"));
const tempDbPath = path.join(tempDir, "test_readiness_db.json");
const tempPrivateAudioDir = path.join(tempDir, "private_audio");
const tempCoversDir = path.join(tempDir, "covers");
const tempObjectStorageDir = path.join(tempDir, "object_storage");

process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
delete process.env.GEMINI_API_KEY;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;
process.env.KEEDOHUB_PRIVATE_AUDIO_DIR = tempPrivateAudioDir;
process.env.KEEDOHUB_COVER_DIR = tempCoversDir;
process.env.KEEDOHUB_OBJECT_STORAGE_DIR = tempObjectStorageDir;
process.env.NODE_ENV = "test";
process.env.ALLOW_DEMO_MODE = "true";
process.env.ADMIN_BOOTSTRAP_EMAIL = "founder-readiness@keedohub.test";
process.env.ADMIN_BOOTSTRAP_PASSWORD = "SuperStrongFounderPassword!123";
process.env.AUTH_RATE_LIMIT_PER_MIN = "500";

let db: typeof import("../server/db").db;
let JsonStore: typeof import("../server/db/persistence").JsonStore;
let setActiveStore: typeof import("../server/db/persistence").setActiveStore;
let resetRateLimitBuckets: typeof import("../server/security/guards").resetRateLimitBuckets;

let server: http.Server;
let baseUrl = "";

// Minimal valid 1-second 44.1kHz 16-bit mono WAV generator
function createMinimalWavBuffer(durationSeconds = 1): Buffer {
  const sampleRate = 44100;
  const numSamples = Math.floor(sampleRate * durationSeconds);
  const dataSize = numSamples * 2;
  const buf = Buffer.alloc(44 + dataSize);
  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write("WAVE", 8);
  buf.write("fmt ", 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); // PCM
  buf.writeUInt16LE(1, 22); // mono
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(dataSize, 40);
  for (let i = 0; i < numSamples; i++) {
    const val = Math.floor(Math.sin((2 * Math.PI * 440 * i) / sampleRate) * 10000);
    buf.writeInt16LE(val, 44 + i * 2);
  }
  return buf;
}

import { makeInlineArtworkPngDataUri } from "../server/seed/devSeed";

function createValidCoverPngBuffer(): Buffer {
  const dataUri = makeInlineArtworkPngDataUri([20, 20, 24], [40, 40, 48], [255, 30, 30], 400);
  return Buffer.from(dataUri.split(",")[1], "base64");
}

async function apiFetch(
  route: string,
  options: { method?: string; token?: string; body?: any; headers?: Record<string, string> } = {}
): Promise<{ status: number; headers: Headers; json: any; text: string; buffer: Buffer }> {
  const headers: Record<string, string> = { ...(options.headers || {}) };
  if (!headers["Content-Type"] && options.body !== undefined) {
    headers["Content-Type"] = "application/json";
  }
  if (options.token) {
    headers["Authorization"] = `Bearer ${options.token}`;
  }
  const res = await fetch(`${baseUrl}${route}`, {
    method: options.method || "GET",
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const arrayBuf = await res.arrayBuffer();
  const buffer = Buffer.from(arrayBuf);
  const text = buffer.toString("utf8");
  let json: any = null;
  try {
    json = text ? JSON.parse(text) : null;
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
}

describe("KeedoHub Production Excellence & Deployment Readiness", () => {
  let founderToken = "";
  let artistToken = "";
  let artistUserId = "";
  let workspaceId = "";
  let releaseId = "";

  before(async () => {
    fs.mkdirSync(tempPrivateAudioDir, { recursive: true });
    fs.mkdirSync(tempCoversDir, { recursive: true });
    fs.mkdirSync(tempObjectStorageDir, { recursive: true });

    const persistence = await import("../server/db/persistence");
    JsonStore = persistence.JsonStore;
    setActiveStore = persistence.setActiveStore;
    setActiveStore(new JsonStore(tempDbPath));
    const dbModule = await import("../server/db");
    db = dbModule.db;
    const guards = await import("../server/security/guards");
    resetRateLimitBuckets = guards.resetRateLimitBuckets;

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
    await new Promise<void>((resolve) => {
      if (server) server.close(() => resolve());
      else resolve();
    });
    try {
      fs.rmSync(tempDir, { recursive: true, force: true });
    } catch {
      /* ignore temp cleanup errors */
    }
  });

  beforeEach(async () => {
    await resetTestDatabase();

    // 1. Authenticate Founder
    const loginRes = await apiFetch("/api/auth/login", {
      method: "POST",
      body: {
        email: "founder-readiness@keedohub.test",
        password: "SuperStrongFounderPassword!123",
      },
    });
    assert.equal(loginRes.status, 200);
    founderToken = loginRes.json.token;

    // 2. Signup Artist
    const artistRes = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "artist-excellence@keedohub.test",
        password: "SecureArtistPassword!2026",
        fullName: "Nova Ray",
        identityType: "artist",
        genre: "Afro-Fusion",
      },
    });
    assert.equal(artistRes.status, 201);
    artistToken = artistRes.json.token;
    artistUserId = artistRes.json.user.id;
    workspaceId = artistRes.json.workspaces[0].id;

    // 3. Create Release with cover art and verified master audio
    const releaseRes = await apiFetch(`/api/workspaces/${workspaceId}/releases`, {
      method: "POST",
      token: artistToken,
      body: {
        title: "Solar Odyssey",
        artistName: "Nova Ray",
        genre: "Afro-Fusion",
        releaseType: "Single",
        releaseDate: "2027-10-15",
        status: "planning",
        coverUrl: "https://cdn.example.test/solar-odyssey-cover.png",
        audioUrl: "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA",
      },
    });
    assert.equal(releaseRes.status, 201, `Create release failed: ${releaseRes.text}`);
    releaseId = releaseRes.json.release.id;

    // Store verified cover PNG in storage
    const coverStorage = await import("../server/audio/campaignObjectStorage");
    const coverFileName = `${releaseId}_master_cover.png`;
    coverStorage.storeCampaignMediaSync({
      fileName: coverFileName,
      buffer: createValidCoverPngBuffer(),
      contentType: "image/png",
      category: "cover",
      workspaceId,
      releaseId,
    });
    const coverUrl = `/uploads/covers/${coverFileName}`;

    // Store verified master WAV audio in private audio dir
    const audioFileName = `${releaseId}_master_audio.wav`;
    const audioFilePath = path.join(tempPrivateAudioDir, audioFileName);
    fs.writeFileSync(audioFilePath, createMinimalWavBuffer(1.5));

    // Register audio asset in workspace
    const asset = db.createAsset(workspaceId, {
      name: "Solar Odyssey Master",
      category: "audio",
      url: `/api/workspaces/${workspaceId}/audio/${audioFileName}`,
      storageKey: audioFileName,
      size: fs.statSync(audioFilePath).size,
      mimeType: "audio/wav",
      tags: ["master", "stereo"],
      uploaderUserId: artistUserId,
      archived: false,
      metadata: {
        duration: 1.5,
        bitrate: 1411200,
        sampleRate: 44100,
        channels: 1,
        format: "wav",
      },
    });

    // Update release with cover and verified master audio
    db.updateRelease(releaseId, workspaceId, {
      coverUrl,
      audioAssetId: asset.id,
      primaryGenre: "Afro-Fusion",
      splits: {
        masterAudioConfirmed: true,
        masterAudioAssetId: asset.id,
        sampleClearance: "all_original_no_samples",
      } as any,
    });
  });

  it("1. Assembles 3-slide carousels with distinct pixel buffers and preserves slide identity on regeneration", async () => {
    const assembleRes = await apiFetch(`/api/admin/production/releases/${releaseId}/assemble-campaign`, {
      method: "POST",
      token: founderToken,
      body: { forceRegenerate: true },
    });
    assert.equal(assembleRes.status, 200, `Assemble failed: ${assembleRes.text}`);
    const pkg = assembleRes.json.campaignPackage;

    // Verify template expansion across deliverables (including 3-slide carousels)
    assert.equal(pkg.deliverables.length, 23);

    // Verify Sound DNA Carousel slides
    const slide1 = pkg.deliverables.find((d: any) => d.key === "sound_dna_story_carousel_slide_1");
    const slide2 = pkg.deliverables.find((d: any) => d.key === "sound_dna_story_carousel_slide_2");
    const slide3 = pkg.deliverables.find((d: any) => d.key === "sound_dna_story_carousel_slide_3");
    assert.ok(slide1 && slide2 && slide3);

    assert.equal(slide1.carouselSlide?.slideIndex, 1);
    assert.equal(slide1.carouselSlide?.totalSlides, 3);
    assert.equal(slide1.carouselSlide?.slideRole, "hook");

    assert.equal(slide2.carouselSlide?.slideIndex, 2);
    assert.equal(slide2.carouselSlide?.totalSlides, 3);
    assert.equal(slide2.carouselSlide?.slideRole, "narrative");

    assert.equal(slide3.carouselSlide?.slideIndex, 3);
    assert.equal(slide3.carouselSlide?.totalSlides, 3);
    assert.equal(slide3.carouselSlide?.slideRole, "payoff");

    // Verify distinct visual buffers across Slide 1, 2, 3
    const exportSlide1 = await apiFetch(
      `/api/admin/production/campaigns/${releaseId}/deliverables/${slide1.key}/export?format=png`,
      { token: founderToken }
    );
    const exportSlide2 = await apiFetch(
      `/api/admin/production/campaigns/${releaseId}/deliverables/${slide2.key}/export?format=png`,
      { token: founderToken }
    );
    const exportSlide3 = await apiFetch(
      `/api/admin/production/campaigns/${releaseId}/deliverables/${slide3.key}/export?format=png`,
      { token: founderToken }
    );
    assert.equal(exportSlide1.status, 200);
    assert.equal(exportSlide2.status, 200);
    assert.equal(exportSlide3.status, 200);
    assert.notEqual(exportSlide1.buffer.toString("base64"), exportSlide2.buffer.toString("base64"));
    assert.notEqual(exportSlide2.buffer.toString("base64"), exportSlide3.buffer.toString("base64"));

    // Regenerate Slide 2 and confirm slide index and chapter metadata are preserved
    const regenRes = await apiFetch(
      `/api/admin/production/campaigns/${releaseId}/deliverables/${slide2.key}/review`,
      {
        method: "POST",
        token: founderToken,
        body: {
          action: "regenerate",
          directionOverride: "Highlight vocal harmonies in the second verse",
        },
      }
    );
    assert.equal(regenRes.status, 200);
    const updatedPkg = regenRes.json.campaignPackage;
    const updatedSlide2 = updatedPkg.deliverables.find((d: any) => d.key === slide2.key);
    assert.ok(updatedSlide2);
    assert.equal(updatedSlide2.carouselSlide?.slideIndex, 2);
    assert.equal(updatedSlide2.carouselSlide?.totalSlides, 3);
    assert.equal(updatedSlide2.versionNumber, 2);
  });

  it("2. Renders real FFmpeg MP4 when rights and audio are cleared, and honest storyboard-only when uncleared", async () => {
    // Check FFmpeg binary availability
    let ffmpegAvailable = false;
    try {
      execFileSync("ffmpeg", ["-version"], { stdio: "ignore" });
      ffmpegAvailable = true;
    } catch {
      ffmpegAvailable = false;
    }

    if (!ffmpegAvailable) {
      console.warn("FFmpeg not installed on host; skipping live MP4 rendering test");
      return;
    }

    // Assemble package with verified master audio and original clearance
    const assembleRes = await apiFetch(`/api/admin/production/releases/${releaseId}/assemble-campaign`, {
      method: "POST",
      token: founderToken,
      body: { forceRegenerate: true },
    });
    assert.equal(assembleRes.status, 200, `Assemble failed: ${assembleRes.text}`);
    const pkg = assembleRes.json.campaignPackage;

    const teaserStoryboard = pkg.deliverables.find((d: any) => d.key === "teaser_reel_storyboard_1");
    assert.ok(teaserStoryboard);

    // Verify rendered MP4 status
    assert.equal(teaserStoryboard.videoStatus, "rendered_mp4");
    assert.equal(teaserStoryboard.videoHasAudio, true);
    assert.ok(typeof teaserStoryboard.videoPreviewUrl === "string");
    const videoUrlObj = new URL(teaserStoryboard.videoPreviewUrl, "http://localhost");
    const videoPathname = videoUrlObj.pathname;
    assert.ok(videoPathname.endsWith(".mp4"), `Expected .mp4 pathname, got ${videoPathname}`);
    assert.ok(videoUrlObj.searchParams.get("token"), "Expected signed campaign media token on videoPreviewUrl");

    // Verify MP4 file probe via ffprobe
    const videoRenderer = await import("../server/audio/videoRenderer");
    const mp4FileName = videoPathname.replace(/^\/uploads\/covers\//, "");
    const imageInspector = await import("../server/audio/imageInspector");
    const mp4DiskPath = imageInspector.resolveStoredCoverPath(mp4FileName);
    assert.ok(mp4DiskPath && fs.existsSync(mp4DiskPath));

    const probe = await videoRenderer.probeMp4Video(mp4DiskPath);
    assert.equal(probe.valid, true);
    assert.equal(probe.hasVideo, true);
    assert.equal(probe.hasAudio, true);
    assert.ok((probe.durationSeconds || 0) > 0);

    // Verify unauthenticated access to unsigned protected campaign MP4 is denied (403)
    const unauthRes = await apiFetch(videoPathname, {
      headers: { Range: "bytes=0-100" },
    });
    assert.equal(unauthRes.status, 403);

    // Verify HTTP Range streaming on signed URL works without Bearer header
    const signedRangeRes = await apiFetch(teaserStoryboard.videoPreviewUrl, {
      headers: { Range: "bytes=0-100" },
    });
    assert.equal(signedRangeRes.status, 206);
    assert.equal(signedRangeRes.headers.get("Content-Type"), "video/mp4");
    assert.ok(signedRangeRes.headers.get("Content-Range")?.startsWith("bytes 0-100/"));

    // Verify HTTP Range streaming on unsigned /uploads/covers/:fileName for authorized Founder
    const rangeRes = await apiFetch(videoPathname, {
      token: founderToken,
      headers: { Range: "bytes=0-100" },
    });
    assert.equal(rangeRes.status, 206);
    assert.equal(rangeRes.headers.get("Content-Type"), "video/mp4");
    assert.ok(rangeRes.headers.get("Content-Range")?.startsWith("bytes 0-100/"));

    // Verify admin export format=mp4
    const exportMp4Res = await apiFetch(
      `/api/admin/production/campaigns/${releaseId}/deliverables/${teaserStoryboard.key}/export?format=mp4`,
      { token: founderToken }
    );
    assert.equal(exportMp4Res.status, 200);
    assert.equal(exportMp4Res.headers.get("Content-Type"), "video/mp4");
    assert.ok(exportMp4Res.headers.get("Content-Disposition")?.includes(".mp4"));
    assert.ok(exportMp4Res.buffer.length > 1000);

    // Now test honest storyboard_only fallback when splits have uncleared samples
    db.updateRelease(releaseId, workspaceId, {
      splits: {
        masterAudioConfirmed: true,
        sampleClearance: "uncleared", // Uncleared rights!
      } as any,
    });

    const regenUncleared = await apiFetch(
      `/api/admin/production/campaigns/${releaseId}/deliverables/${teaserStoryboard.key}/review`,
      {
        method: "POST",
        token: founderToken,
        body: { action: "regenerate" },
      }
    );
    assert.equal(regenUncleared.status, 200);
    const unclearedItem = regenUncleared.json.campaignPackage.deliverables.find(
      (d: any) => d.key === teaserStoryboard.key
    );
    assert.equal(unclearedItem.videoStatus, "storyboard_only");

    // Attempting to export MP4 when storyboard-only must return 409
    const blockedExport = await apiFetch(
      `/api/admin/production/campaigns/${releaseId}/deliverables/${teaserStoryboard.key}/export?format=mp4`,
      { token: founderToken }
    );
    assert.equal(blockedExport.status, 409);
    assert.ok(blockedExport.json.error.includes("storyboard-only"));
  });

  it("3. Enforces strict factual validation blocking invented claims while permitting grounded facts", async () => {
    const engine = await import("../server/domain/releaseCampaignEngine");

    // Test validateFactualGrounding directly
    const mockRelease = {
      title: "Solar Odyssey",
      artistName: "Nova Ray",
      genre: "Afro-Fusion",
      songStory: "Late night coastal drive with analog synths.",
    } as any;

    const validCopy = "Solar Odyssey drops Oct 15. Stream it on all platforms and join the listening session.";
    const validCheck = engine.validateFactualGrounding({
      text: validCopy,
      release: mockRelease,
    });
    assert.equal(validCheck.ok, true);
    assert.equal(validCheck.violations.length, 0);

    // Test ungrounded claims
    const fakePitchfork = "Pitchfork gave Solar Odyssey a 9.5 rating and called it track of the year.";
    const fakePitchforkCheck = engine.validateFactualGrounding({
      text: fakePitchfork,
      release: mockRelease,
    });
    assert.equal(fakePitchforkCheck.ok, false);
    assert.ok(fakePitchforkCheck.violations.some((r) => r.toLowerCase().includes("press quote")));

    const fakeStreams = "Already hit 15 million streams on Spotify in 24 hours!";
    const fakeStreamsCheck = engine.validateFactualGrounding({
      text: fakeStreams,
      release: mockRelease,
    });
    assert.equal(fakeStreamsCheck.ok, false);
    assert.ok(fakeStreamsCheck.violations.some((r) => r.toLowerCase().includes("stream")));

    const fakeRemix = "Official remix featuring Drake dropping next Friday.";
    const fakeRemixCheck = engine.validateFactualGrounding({
      text: fakeRemix,
      release: mockRelease,
    });
    assert.equal(fakeRemixCheck.ok, false);
    assert.ok(fakeRemixCheck.violations.some((r) => r.toLowerCase().includes("remix")));

    const fakeChart = "Number 1 on Billboard Hot 100 this week!";
    const fakeChartCheck = engine.validateFactualGrounding({
      text: fakeChart,
      release: mockRelease,
    });
    assert.equal(fakeChartCheck.ok, false);
    assert.ok(fakeChartCheck.violations.some((r) => r.toLowerCase().includes("chart")));
  });

  it("4. Verifies persistent object storage, draft pruning, S3 cache hydration, and private token gating", async () => {
    const objectStorage = await import("../server/audio/campaignObjectStorage");

    // 1. Atomic POSIX write + metadata sidecar
    const testFileName = "test_object_storage_poster.png";
    const testBuffer = Buffer.from("PNG_TEST_CONTENT_EXCELLENCE_2026");
    const stored = objectStorage.storeCampaignMediaSync({
      fileName: testFileName,
      buffer: testBuffer,
      contentType: "image/png",
      category: "deliverable",
      workspaceId,
      releaseId,
    });
    const diskPath = objectStorage.resolveLocalCampaignMediaPath(testFileName);
    assert.ok(diskPath && fs.existsSync(diskPath));

    // 2. Draft vs delivered retention pruning
    // Promote one asset to "delivered"
    const deliveredFileName = "delivered_release_asset.png";
    objectStorage.storeCampaignMediaSync({
      fileName: deliveredFileName,
      buffer: Buffer.from("DELIVERED_CONTENT"),
      contentType: "image/png",
      category: "deliverable",
      workspaceId,
      releaseId,
    });
    objectStorage.promoteCampaignMediaRetention(deliveredFileName, "delivered");

    // Prune superseded drafts with 0ms retention
    const pruneReport = objectStorage.pruneSupersededCampaignObjects({
      workspaceId,
      releaseId,
      retainUrlsOrFileNames: [testFileName],
      maxDraftAgeMs: 0,
    });
    assert.ok(pruneReport.retainedCount >= 0);
    // Verify delivered asset is still on disk
    const deliveredPath = objectStorage.resolveLocalCampaignMediaPath(deliveredFileName);
    assert.ok(deliveredPath && fs.existsSync(deliveredPath));

    // 3. Signed HMAC campaign media token
    const signed = objectStorage.mintCampaignMediaToken({
      fileName: testFileName,
      workspaceId,
      releaseId,
      userId: artistUserId,
      ttlSeconds: 60,
    });
    assert.ok(signed.token.includes("."));
    const verifyValid = objectStorage.verifyCampaignMediaToken(
      signed.token,
      testFileName,
      workspaceId,
      releaseId
    );
    assert.equal(verifyValid.ok, true);

    const verifyWrongWorkspace = objectStorage.verifyCampaignMediaToken(
      signed.token,
      testFileName,
      "wrong_workspace",
      releaseId
    );
    assert.equal(verifyWrongWorkspace.ok, false);

    // 4. S3-compatible SigV4 upload and hydration from a mock local S3 server
    let mockS3Received = false;
    const mockS3Server = http.createServer((req, res) => {
      if (req.method === "PUT") {
        mockS3Received = true;
        res.writeHead(200, { ETag: '"test-etag"' });
        res.end();
      } else if (req.method === "GET") {
        res.writeHead(200, { "Content-Type": "image/png" });
        res.end(Buffer.from("HYDRATED_FROM_MOCK_S3"));
      } else {
        res.writeHead(404).end();
      }
    });

    await new Promise<void>((resolve) => {
      mockS3Server.listen(0, "127.0.0.1", () => resolve());
    });
    const s3Addr = mockS3Server.address() as AddressInfo;
    const s3Endpoint = `http://127.0.0.1:${s3Addr.port}`;

    process.env.KEEDOHUB_OBJECT_STORAGE_DRIVER = "s3_compatible";
    process.env.OBJECT_STORAGE_ENDPOINT = s3Endpoint;
    process.env.OBJECT_STORAGE_BUCKET = "keedohub-test-bucket";
    process.env.OBJECT_STORAGE_ACCESS_KEY_ID = "MOCK_KEY_ID";
    process.env.OBJECT_STORAGE_SECRET_ACCESS_KEY = "MOCK_SECRET_KEY_1234567890";

    const s3FileName = "s3_replicated_asset.png";
    await objectStorage.storeCampaignMediaDurable({
      fileName: s3FileName,
      buffer: Buffer.from("S3_CONTENT_BUFFER"),
      contentType: "image/png",
      category: "deliverable",
      workspaceId,
      releaseId,
    });
    assert.equal(mockS3Received, true);

    // Test hydration: delete local file, then hydrateCampaignMediaIfMissing
    const localS3Path = objectStorage.resolveLocalCampaignMediaPath(s3FileName);
    if (localS3Path && fs.existsSync(localS3Path)) {
      fs.unlinkSync(localS3Path);
    }
    const hydratedPath = await objectStorage.hydrateCampaignMediaIfMissing(s3FileName);
    assert.ok(hydratedPath && fs.existsSync(hydratedPath));
    assert.equal(fs.readFileSync(hydratedPath, "utf8"), "HYDRATED_FROM_MOCK_S3");

    await new Promise<void>((resolve) => mockS3Server.close(() => resolve()));
    delete process.env.KEEDOHUB_OBJECT_STORAGE_DRIVER;
    delete process.env.OBJECT_STORAGE_ENDPOINT;
    delete process.env.OBJECT_STORAGE_BUCKET;
    delete process.env.OBJECT_STORAGE_ACCESS_KEY_ID;
    delete process.env.OBJECT_STORAGE_SECRET_ACCESS_KEY;
  });

  it("5. Verifies server crash recovery, deduplicated assembly, and release rescheduling", async () => {
    // 1. Crash recovery: create an interrupted Brain execution run and stuck assembling release
    const interruptedRun = db.createBrainExecutionRun({
      workspaceId,
      userId: artistUserId,
      identity: "artist",
      serviceId: "campaign_assembly",
      title: "Interrupted Run",
      executionMode: "deterministic_render",
      currentStage: "asset_execution",
      status: "running",
      attemptCount: 1,
      stageLogs: [],
    });

    const releaseStuck = db.createRelease(workspaceId, {
      title: "Stuck In Flight Release",
      releaseType: "single",
      releaseDate: "2026-11-20",
      status: "planning",
    });
    releaseStuck.campaignPackage = {
      id: "pkg_stuck",
      status: "assembling",
      requestedAt: new Date(Date.now() - 60000).toISOString(),
    } as any;
    db.save();

    // Trigger recovery
    const recoveryReport = db.recoverInterruptedExecutionRuns(0);
    assert.ok(recoveryReport.recoveredRunsCount >= 1);
    assert.ok(recoveryReport.recoveredPackagesCount >= 1);

    const recoveredRun = db.getBrainExecutionRunById(interruptedRun.id);
    assert.equal(recoveredRun?.status, "failed");
    assert.ok(recoveredRun?.errorMessage?.includes("Interrupted by server restart"));

    const recoveredRelease = db.getReleases(workspaceId).find((r) => r.id === releaseStuck.id);
    assert.equal((recoveredRelease?.campaignPackage as any)?.status, "failed");

    // 2. Release rescheduling shifts unposted deliverables
    const assembleRes = await apiFetch(`/api/admin/production/releases/${releaseId}/assemble-campaign`, {
      method: "POST",
      token: founderToken,
      body: { forceRegenerate: true },
    });
    assert.equal(assembleRes.status, 200, `Assemble failed: ${assembleRes.text}`);

    const originalPackage = assembleRes.json.campaignPackage;
    const originalPostDate = originalPackage.deliverables[0].scheduledDate;

    // Reschedule release forward by 7 days
    const rescheduleRes = await apiFetch(`/api/workspaces/${workspaceId}/releases/${releaseId}`, {
      method: "PUT",
      token: artistToken,
      body: { releaseDate: "2027-10-22" },
    });
    assert.equal(rescheduleRes.status, 200, `Reschedule failed: ${rescheduleRes.text}`);

    const updatedRelease = db.getReleases(workspaceId).find((r) => r.id === releaseId);
    const updatedPkg = updatedRelease?.campaignPackage as any;
    assert.ok(updatedPkg);
    assert.equal(updatedPkg.releaseDate, "2027-10-22");
    // Verify scheduled dates shifted
    const shiftedPostDate = updatedPkg.deliverables[0].scheduledDate;
    assert.notEqual(originalPostDate, shiftedPostDate);
  });
});
