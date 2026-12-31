import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { execFileSync, spawnSync } from "node:child_process";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-motion-stage-test-"));
const tempDbPath = path.join(tempDir, "test_motion_db.json");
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
process.env.ADMIN_BOOTSTRAP_EMAIL = "founder-motion@keedohub.test";
process.env.ADMIN_BOOTSTRAP_PASSWORD = "SuperStrongFounderPassword!123";
process.env.AUTH_RATE_LIMIT_PER_MIN = "500";

import { makeInlineArtworkPngDataUri } from "../server/seed/devSeed";

function createWavBuffer(durationSeconds = 30): Buffer {
  const sampleRate = 22050;
  const numSamples = Math.floor(sampleRate * durationSeconds);
  const dataSize = numSamples * 2;
  const buf = Buffer.alloc(44 + dataSize);
  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write("WAVE", 8);
  buf.write("fmt ", 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(dataSize, 40);
  for (let i = 0; i < numSamples; i++) {
    const freq = i < numSamples / 2 ? 330 : 520;
    const val = Math.floor(Math.sin((2 * Math.PI * freq * i) / sampleRate) * 10000);
    buf.writeInt16LE(val, 44 + i * 2);
  }
  return buf;
}

function createValidCoverPngBuffer(): Buffer {
  const dataUri = makeInlineArtworkPngDataUri([26, 20, 38], [52, 24, 70], [255, 68, 44], 640);
  return Buffer.from(dataUri.split(",")[1], "base64");
}

let db: typeof import("../server/db").db;
let JsonStore: typeof import("../server/db/persistence").JsonStore;
let setActiveStore: typeof import("../server/db/persistence").setActiveStore;
let server: http.Server;
let baseUrl = "";

async function apiFetch(
  route: string,
  options: { method?: string; token?: string; body?: any; headers?: Record<string, string> } = {}
) {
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

describe("Stage Artboard Designs, Split-Audio Cuts, and Motion Studio", () => {
  let founderToken = "";
  let artistToken = "";
  let workspaceId = "";
  let releaseId = "";
  let hasImageMagick = false;
  let hasFfmpeg = false;

  before(async () => {
    fs.mkdirSync(tempPrivateAudioDir, { recursive: true });
    fs.mkdirSync(tempCoversDir, { recursive: true });
    fs.mkdirSync(tempObjectStorageDir, { recursive: true });

    try {
      hasImageMagick = spawnSync("convert", ["-version"], { stdio: "ignore" }).status === 0;
    } catch {
      hasImageMagick = false;
    }
    try {
      execFileSync("ffmpeg", ["-version"], { stdio: "ignore" });
      hasFfmpeg = true;
    } catch {
      hasFfmpeg = false;
    }

    const dbModule = await import("../server/db");
    db = dbModule.db;
    const persistenceModule = await import("../server/db/persistence");
    JsonStore = persistenceModule.JsonStore;
    setActiveStore = persistenceModule.setActiveStore;
    setActiveStore(new JsonStore(tempDbPath));
    await db.reloadFromActiveStore();

    const { createApiApp } = await import("../server/app");
    await db.initialize();
    const app = await createApiApp();
    server = http.createServer(app);
    await new Promise<void>((resolve) => {
      server.listen(0, "127.0.0.1", () => resolve());
    });
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;

    // Bootstrap Founder & Artist
    const fRes = await apiFetch("/api/auth/login", {
      method: "POST",
      body: {
        email: process.env.ADMIN_BOOTSTRAP_EMAIL,
        password: process.env.ADMIN_BOOTSTRAP_PASSWORD,
      },
    });
    assert.equal(fRes.status, 200);
    founderToken = fRes.json.token;

    const aRes = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        fullName: "Kora Pulse",
        email: `kora-${Date.now()}@artist.test`,
        password: "ArtistPassword!2026",
        workspaceName: "Kora Sounds",
        identityType: "artist",
        genre: "Alt R&B / Electronic",
      },
    });
    assert.equal(aRes.status, 201, `Signup failed: ${aRes.text}`);
    artistToken = aRes.json.token;
    const artistUserId = aRes.json.user.id;
    workspaceId = aRes.json.workspaces[0].id;

    // Create a Music Release
    const relRes = await apiFetch(`/api/workspaces/${workspaceId}/releases`, {
      method: "POST",
      token: artistToken,
      body: {
        title: "NEON HORIZON",
        artistName: "Kora Pulse",
        releaseType: "Single",
        genre: "Alt R&B / Electronic",
        releaseDate: "2026-10-16",
        status: "planning",
        coverUrl: "https://cdn.example.test/neon-horizon-cover.png",
        audioUrl: "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA",
        songStory: "Written in a late-night Lagos studio session.",
        lyrics: "Chasing midnight frequencies across the skyline.",
      },
    });
    assert.equal(relRes.status, 201, `Create release failed: ${relRes.text}`);
    releaseId = relRes.json.release.id;

    // Store cover PNG & 30s master WAV audio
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

    const audioFileName = `${releaseId}_master_audio.wav`;
    const audioFilePath = path.join(tempPrivateAudioDir, audioFileName);
    fs.writeFileSync(audioFilePath, createWavBuffer(30));

    const asset = db.createAsset(workspaceId, {
      name: "NEON HORIZON Master",
      category: "audio",
      url: `/api/workspaces/${workspaceId}/audio/${audioFileName}`,
      storageKey: audioFileName,
      size: fs.statSync(audioFilePath).size,
      mimeType: "audio/wav",
      tags: ["master", "stereo"],
      uploaderUserId: artistUserId,
      archived: false,
      metadata: {
        duration: 30,
        bitrate: 352800,
        sampleRate: 22050,
        channels: 1,
        format: "wav",
      },
    });

    db.updateRelease(releaseId, workspaceId, {
      coverUrl,
      audioAssetId: asset.id,
      primaryGenre: "Alt R&B / Electronic",
      splits: {
        masterAudioConfirmed: true,
        masterAudioAssetId: asset.id,
        sampleClearance: "all_original_no_samples",
      } as any,
    });
  });

  after(async () => {
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
    try {
      fs.rmSync(tempDir, { recursive: true, force: true });
    } catch {
      /* ignore */
    }
  });

  it("1. Renders distinct music-native stage artboards across Foundation, Pre-Release, Release Day, Streaming & Motion, and Post-Release", async () => {
    const { renderCampaignVariantPngBuffer } = await import("../server/domain/releaseCampaignEngine");
    const release = db.getReleases(workspaceId, { includeArchived: true }).find((r) => r.id === releaseId)!;
    assert.ok(release);

    const assembleRes = await apiFetch(`/api/admin/production/releases/${releaseId}/assemble-campaign`, {
      method: "POST",
      token: founderToken,
      body: { forceRegenerate: true },
    });
    assert.equal(assembleRes.status, 200, `Assemble failed: ${assembleRes.text}`);

    const pkg = db.getReleases(workspaceId, { includeArchived: true }).find((r) => r.id === releaseId)!.campaignPackage as any;
    assert.ok(pkg && Array.isArray(pkg.deliverables));

    if (!hasImageMagick) {
      console.warn("ImageMagick convert not available; skipping imagemagick_native raster artboard assertion");
      return;
    }

    const targetKeys = [
      "cover_art_direction",          // Foundation
      "release_date_announcement",    // Pre-Release
      "teaser_reel_storyboard_1",     // Pre-Release Motion
      "out_now_hero_poster",          // Release Day
      "spotify_canvas_vertical_loop", // Streaming & Motion
      "youtube_visualizer_thumb",     // Release Day / Streaming
      "lyric_spotlight_quote",        // Post-Release
      "storytelling_track_breakdown", // Post-Release
    ];

    for (const key of targetKeys) {
      const deliverable = pkg.deliverables.find((d: any) => d.key === key);
      assert.ok(deliverable, `Expected deliverable ${key}`);
      const rendered = renderCampaignVariantPngBuffer({ release, deliverable });
      assert.equal(rendered.rendererUsed, "imagemagick_native", `${key} should render via ImageMagick`);
      assert.ok(rendered.buffer.length > 4000, `${key} PNG buffer should be substantial`);
      // PNG magic bytes check
      assert.equal(rendered.buffer[0], 0x89);
      assert.equal(rendered.buffer[1], 0x50);
    }
  });

  it("2. Resolves split-audio section cuts (chorus, drop, verse, custom) and renders kinetic MP4s with partial image crops", async () => {
    const videoRenderer = await import("../server/audio/videoRenderer");

    const intro = videoRenderer.resolveAudioSliceWindow({
      trackDurationSec: 180,
      sliceDurationSec: 8,
      audioSection: "intro",
    });
    assert.equal(intro.startSeconds, 0);

    const chorus = videoRenderer.resolveAudioSliceWindow({
      trackDurationSec: 180,
      sliceDurationSec: 8,
      audioSection: "chorus",
    });
    assert.equal(chorus.startSeconds, 64.8);

    const customClamped = videoRenderer.resolveAudioSliceWindow({
      trackDurationSec: 30,
      sliceDurationSec: 10,
      audioSection: "custom",
      requestedStartSec: 999,
    });
    assert.equal(customClamped.startSeconds, 20);

    if (!hasFfmpeg) {
      console.warn("FFmpeg unavailable; skipping live MP4 motion crop assertions");
      return;
    }

    const coverPath = path.join(tempCoversDir, "test_crop_cover.png");
    fs.writeFileSync(coverPath, createValidCoverPngBuffer());
    const wavPath = path.join(tempPrivateAudioDir, "test_slice_audio.wav");
    fs.writeFileSync(wavPath, createWavBuffer(30));

    const combos: Array<{
      key: string;
      motionPreset: import("../server/audio/videoRenderer").MotionPreset;
      imageCropMode: import("../server/audio/videoRenderer").ImageCropMode;
      audioSection: import("../server/audio/videoRenderer").AudioSectionPreset;
      w: number;
      h: number;
      wf: boolean;
    }> = [
      { key: "test_beat_upper", motionPreset: "beat_pulse_cut", imageCropMode: "detail_upper", audioSection: "chorus", w: 720, h: 900, wf: true },
      { key: "test_vinyl_spin", motionPreset: "vinyl_spin_split", imageCropMode: "full_frame", audioSection: "drop", w: 720, h: 720, wf: true },
      { key: "test_macro_clean", motionPreset: "detail_macro_pan", imageCropMode: "detail_center", audioSection: "verse", w: 720, h: 1280, wf: false },
    ];

    for (const c of combos) {
      const res = await videoRenderer.renderVideoDeliverableMp4Async({
        workspaceId,
        releaseId,
        deliverableKey: c.key,
        coverPath,
        audioPath: wavPath,
        durationSeconds: 5,
        audioSection: c.audioSection,
        motionPreset: c.motionPreset,
        imageCropMode: c.imageCropMode,
        width: c.w,
        height: c.h,
        showWaveform: c.wf,
      });
      assert.equal(res.success, true, `Render failed for ${c.key}: ${res.error}`);
      assert.ok(res.outputPath && fs.existsSync(res.outputPath));
      assert.equal(res.hasAudio, true);
      assert.equal(res.audioSection, c.audioSection);
      assert.equal(res.motionPreset, c.motionPreset);
      assert.equal(res.imageCropMode, c.imageCropMode);

      const probe = await videoRenderer.probeMp4Video(res.outputPath);
      assert.equal(probe.valid, true);
      assert.equal(probe.hasVideo, true);
      assert.equal(probe.hasAudio, true);
      assert.equal(probe.width, c.w);
      assert.equal(probe.height, c.h);
    }
  });

  it("3. Supports interactive render-motion API endpoints for Campaign Deliverables & Promo Pack posters with validation", async () => {
    // Approve & deliver the kit as Founder first so artist can render custom motion cuts
    // and Test 4 can export post-Release-Day deliverables even when FFmpeg is unavailable.
    const approveRes = await apiFetch(`/api/admin/production/campaigns/${releaseId}/approve-all`, {
      method: "POST",
      token: founderToken,
      body: { deliveryMode: "deliver_now" },
    });
    assert.equal(approveRes.status, 200, `Approve-all failed: ${approveRes.text}`);

    if (!hasFfmpeg) {
      console.warn("FFmpeg unavailable; skipping route MP4 integration assertions");
      return;
    }

    // Verify campaign-kit response exposes masterAudioInfo accurately
    const kitRes = await apiFetch(`/api/workspaces/${workspaceId}/releases/${releaseId}/campaign-kit`, {
      token: artistToken,
    });
    assert.equal(kitRes.status, 200);
    assert.equal(kitRes.json.campaignPackage.masterAudioInfo.hasAudio, true);
    assert.equal(kitRes.json.campaignPackage.masterAudioInfo.rightsCleared, true);
    assert.ok(kitRes.json.campaignPackage.masterAudioInfo.durationSeconds >= 29);

    // Validation guard: reject invalid audioSection
    const badRes = await apiFetch(
      `/api/workspaces/${workspaceId}/releases/${releaseId}/campaign-kit/out_now_hero_poster/render-motion`,
      {
        method: "POST",
        token: artistToken,
        body: { audioSection: "invalid_part", motionPreset: "beat_pulse_cut" },
      }
    );
    assert.equal(badRes.status, 400);

    // Render Release Day Out Now Hero Poster as Vinyl Spin + Chorus MP4
    const renderDelivRes = await apiFetch(
      `/api/workspaces/${workspaceId}/releases/${releaseId}/campaign-kit/out_now_hero_poster/render-motion`,
      {
        method: "POST",
        token: artistToken,
        body: {
          audioSection: "chorus",
          durationSeconds: 6,
          motionPreset: "vinyl_spin_split",
          imageCropMode: "split_diptych",
          showWaveform: true,
        },
      }
    );
    assert.equal(renderDelivRes.status, 200, `Campaign render-motion failed: ${renderDelivRes.text}`);
    assert.equal(renderDelivRes.json.deliverable.videoStatus, "rendered_mp4");
    assert.equal(renderDelivRes.json.deliverable.videoHasAudio, true);
    assert.equal(renderDelivRes.json.deliverable.audioSection, "chorus");
    assert.equal(renderDelivRes.json.deliverable.motionPreset, "vinyl_spin_split");
    assert.equal(renderDelivRes.json.deliverable.imageCropMode, "split_diptych");

    // Render Promo Pack #05 (Out Now) as a custom Timestamp MP4 Reel and download via ?format=mp4
    const renderPromoRes = await apiFetch(
      `/api/workspaces/${workspaceId}/releases/${releaseId}/promo-pack/promo_05_out_now/render-motion`,
      {
        method: "POST",
        token: artistToken,
        body: {
          audioSection: "custom",
          startSeconds: 12,
          durationSeconds: 5,
          motionPreset: "beat_pulse_cut",
          imageCropMode: "detail_upper",
          showWaveform: true,
        },
      }
    );
    assert.equal(renderPromoRes.status, 200, `Promo render-motion failed: ${renderPromoRes.text}`);
    assert.equal(renderPromoRes.json.post.videoStatus, "rendered_mp4");
    assert.equal(renderPromoRes.json.post.videoHasAudio, true);
    assert.equal(renderPromoRes.json.post.audioStartSeconds, 12);

    const exportPromoMp4Res = await apiFetch(
      `/api/workspaces/${workspaceId}/releases/${releaseId}/promo-pack/promo_05_out_now/export?format=mp4`,
      { token: artistToken }
    );
    assert.equal(exportPromoMp4Res.status, 200);
    assert.equal(exportPromoMp4Res.headers.get("Content-Type"), "video/mp4");
    assert.ok(exportPromoMp4Res.buffer.length > 2000);
  });

  it("4. Suppresses release and post-release dates after Release Day while preserving Motion/Image classification helpers", async () => {
    const {
      isAfterReleaseDayDeliverable,
      isMotionDeliverableAsset,
      formatPlatformCaptionPack,
      resolveCanonicalReleaseLinks,
    } = await import("../src/utils/releaseOperations");
    const {
      buildArtboardInputForVariant,
      buildCampaignDeliverableTextExport,
    } = await import("../server/domain/releaseCampaignEngine");

    const release = db.getReleases(workspaceId, { includeArchived: true }).find((r) => r.id === releaseId)!;
    assert.ok(release && release.releaseDate);
    const pkg = release.campaignPackage as any;
    assert.ok(pkg && Array.isArray(pkg.deliverables));

    // Shared UI/Domain helpers accuracy
    assert.equal(isAfterReleaseDayDeliverable({ stage: "pre_release", dayOffset: -5, key: "release_date_announcement" }), false);
    assert.equal(isAfterReleaseDayDeliverable({ stage: "release_day", dayOffset: 0, key: "out_now_hero_poster" }), false);
    assert.equal(isAfterReleaseDayDeliverable({ stage: "release_day", dayOffset: 1, key: "visualizer_short_loop" }), true);
    assert.equal(isAfterReleaseDayDeliverable({ stage: "post_release", dayOffset: 4, key: "storytelling_track_breakdown" }), true);

    assert.equal(isMotionDeliverableAsset({ key: "spotify_canvas_vertical_loop" }), true);
    assert.equal(isMotionDeliverableAsset({ key: "apple_music_motion_artwork" }), true);
    assert.equal(isMotionDeliverableAsset({ key: "visualizer_short_loop" }), true);
    assert.equal(isMotionDeliverableAsset({ key: "teaser_reel_storyboard_1", deliverableKind: "storyboard" }), true);
    assert.equal(isMotionDeliverableAsset({ key: "out_now_hero_poster", videoStatus: "rendered_mp4" }), true);
    assert.equal(isMotionDeliverableAsset({ key: "cover_art_direction", deliverableKind: "poster" }), false);

    // Pre-release & Release Day keep releaseDate
    const preAnnouncement = pkg.deliverables.find((d: any) => d.key === "release_date_announcement");
    const releaseDayPoster = pkg.deliverables.find((d: any) => d.key === "out_now_hero_poster");
    assert.ok(preAnnouncement && releaseDayPoster);

    const preArtboard = buildArtboardInputForVariant({
      release,
      deliverable: preAnnouncement,
      overrides: { releaseDate: "2099-12-31" },
    });
    assert.equal(preArtboard.input.releaseDate, "2099-12-31");

    // After Release Day (visualizer_short_loop T+1d and all post_release deliverables) omit dates in TXT, PDF, captions, and artboard input
    const postItems = pkg.deliverables.filter((d: any) => isAfterReleaseDayDeliverable(d));
    assert.ok(postItems.length >= 4, "Expected visualizer_short_loop and post_release deliverables");

    for (const item of postItems) {
      // Internal DB record retains scheduledDate for calendar sorting
      assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(item.scheduledDate), `${item.key} keeps internal scheduledDate`);

      const artboardInput = buildArtboardInputForVariant({
        release,
        deliverable: item,
        overrides: { releaseDate: "2099-12-31" },
      });
      assert.equal(artboardInput.input.releaseDate, "", `${item.key} artboardInput.input.releaseDate must be suppressed`);

      const captionPack = formatPlatformCaptionPack({
        deliverableTitle: item.title,
        stage: item.stage,
        baseCaption: "",
        baseHashtags: item.hashtags,
        baseCta: item.cta,
        releaseTitle: release.title,
        artistName: release.artistName,
        genre: release.primaryGenre || release.genre,
        releaseDate: "",
        canonicalLinks: resolveCanonicalReleaseLinks(release, item.stage),
      });
      assert.equal(captionPack.platformCaptions.instagram.includes(release.releaseDate), false, `${item.key} IG caption omits releaseDate`);
      assert.equal(captionPack.platformCaptions.x.includes(release.releaseDate), false, `${item.key} X caption omits releaseDate`);

      const txt = buildCampaignDeliverableTextExport(item, release.title, release.artistName || "Artist");
      assert.equal(txt.includes(`Scheduled: ${item.scheduledDate}`), false, `${item.key} TXT must omit Scheduled date`);
      assert.equal(txt.includes(release.releaseDate), false, `${item.key} TXT must omit release.releaseDate`);

      // Advance prerequisite deliverables sequentially so this item is unlocked for export
      const latestKitRes = await apiFetch(
        `/api/workspaces/${workspaceId}/releases/${releaseId}/campaign-kit`,
        { token: artistToken }
      );
      const orderedItems: any[] = latestKitRes.json.campaignPackage.deliverables || [];
      for (const candidate of orderedItems) {
        if (candidate.key === item.key) break;
        if (candidate.artistStatus !== "posted") {
          // Shift any earlier posted step timestamps back by 1 day in test DB so this test respects the 1-post/day rule.
          const currentRel = db.getReleases(workspaceId, { includeArchived: true }).find((r: any) => r.id === releaseId);
          const delivs: any[] = currentRel?.campaignPackage?.deliverables || [];
          const yesterdayIso = new Date(Date.now() - 86_400_000).toISOString();
          for (const d of delivs) {
            if (d.artistStatus === "posted" && d.postedAt) {
              d.postedAt = yesterdayIso;
            }
          }
          const adv = await apiFetch(
            `/api/workspaces/${workspaceId}/releases/${releaseId}/campaign-kit/${candidate.key}/progress`,
            {
              method: "POST",
              token: artistToken,
              body: { artistStatus: "posted" },
            }
          );
          assert.equal(adv.status, 200);
        }
      }

      const txtExportRes = await apiFetch(
        `/api/workspaces/${workspaceId}/releases/${releaseId}/campaign-kit/${item.key}/export?format=txt`,
        { token: artistToken }
      );
      assert.equal(txtExportRes.status, 200);
      assert.equal(txtExportRes.text.includes(`Scheduled: ${item.scheduledDate}`), false);
      assert.equal(txtExportRes.text.includes(release.releaseDate), false);

      const pdfExportRes = await apiFetch(
        `/api/workspaces/${workspaceId}/releases/${releaseId}/campaign-kit/${item.key}/export?format=pdf`,
        { token: artistToken }
      );
      assert.equal(pdfExportRes.status, 200);
      assert.equal(pdfExportRes.headers.get("Content-Type"), "application/pdf");
      assert.equal(pdfExportRes.text.includes(`Scheduled: ${item.scheduledDate}`), false);
    }
  });

  it("5. Renders seamless looping MP4s across all 5 MotionPreset modes", async () => {
    if (!hasFfmpeg) {
      console.warn("FFmpeg unavailable; skipping all-presets loop render test");
      return;
    }

    const videoRenderer = await import("../server/audio/videoRenderer");
    const coverPath = path.join(tempCoversDir, "test_presets_cover.png");
    fs.writeFileSync(coverPath, createValidCoverPngBuffer());
    const wavPath = path.join(tempPrivateAudioDir, "test_presets_audio.wav");
    fs.writeFileSync(wavPath, createWavBuffer(20));

    const presets: import("../server/audio/videoRenderer").MotionPreset[] = [
      "slow_push",
      "beat_pulse_cut",
      "vinyl_spin_split",
      "detail_macro_pan",
      "widescreen_glide",
    ];

    for (const motionPreset of presets) {
      const w = motionPreset === "widescreen_glide" ? 1280 : 720;
      const h = motionPreset === "widescreen_glide" ? 720 : 1280;
      const res = await videoRenderer.renderVideoDeliverableMp4Async({
        workspaceId,
        releaseId,
        deliverableKey: `preset_loop_${motionPreset}`,
        coverPath,
        audioPath: wavPath,
        durationSeconds: 4,
        motionPreset,
        width: w,
        height: h,
        showWaveform: true,
      });
      assert.equal(res.success, true, `Preset ${motionPreset} failed: ${res.error}`);
      assert.ok(res.outputPath && fs.existsSync(res.outputPath));
      const probe = await videoRenderer.probeMp4Video(res.outputPath);
      assert.equal(probe.valid, true, `Probe failed for ${motionPreset}`);
      assert.equal(probe.width, w);
      assert.equal(probe.height, h);
      assert.equal(probe.hasVideo, true);
    }
  });
});

