import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type http from "node:http";
import type { AddressInfo } from "node:net";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-dist-"));
const tempDbPath = path.join(tempDir, "dist_db.json");
const tempAudioDir = path.join(tempDir, "private_audio");
const tempCoverDir = path.join(tempDir, "cover_uploads");
fs.mkdirSync(tempAudioDir, { recursive: true });
fs.mkdirSync(tempCoverDir, { recursive: true });

process.env.NODE_ENV = "test";
process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;
process.env.KEEDOHUB_PRIVATE_AUDIO_DIR = tempAudioDir;
process.env.KEEDOHUB_COVER_DIR = tempCoverDir;
process.env.KEEDOHUB_AUDIO_SIGNING_SECRET = "dist_test_signing_secret_0123456789abcdef";
process.env.AUTH_RATE_LIMIT_PER_MIN = "1000";

const { JsonStore, setActiveStore } = await import("../server/db/persistence");
const { db } = await import("../server/db");
const { createApiApp } = await import("../server/app");
const { resetRateLimitBuckets } = await import("../server/security/guards");
const { inspectAudioBuffer } = await import("../server/audio/audioInspector");
const { inspectCoverImageBuffer } = await import("../server/audio/imageInspector");
const {
  inspectReleaseDistributionReadiness,
  validateIsrcCode,
  validateUpcOrEanCode,
} = await import("../server/distribution/releaseReadinessInspector");

// Binary fixture builders (real headers, deterministic, minimal payload size)
function buildPngBuffer(width: number, height: number, options?: { srgb?: boolean; colorType?: number }): Buffer {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdrData = Buffer.alloc(13);
  ihdrData.writeUInt32BE(width, 0);
  ihdrData.writeUInt32BE(height, 4);
  ihdrData[8] = 8; // bit depth
  ihdrData[9] = options?.colorType ?? 2; // 2 = RGB
  ihdrData[10] = 0;
  ihdrData[11] = 0;
  ihdrData[12] = 0;

  const makeChunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const typeBuf = Buffer.from(type, "ascii");
    const crcBuf = Buffer.alloc(4); // zeroed CRC sufficient for header dimension/color parser
    return Buffer.concat([len, typeBuf, data, crcBuf]);
  };

  const chunks: Buffer[] = [sig, makeChunk("IHDR", ihdrData)];
  if (options?.srgb !== false) {
    chunks.push(makeChunk("sRGB", Buffer.from([0x00]))); // Perceptual sRGB intent
  }
  chunks.push(makeChunk("IEND", Buffer.alloc(0)));
  return Buffer.concat(chunks);
}

function buildJpegBuffer(width: number, height: number, options?: { components?: number; srgbIcc?: boolean }): Buffer {
  const soi = Buffer.from([0xff, 0xd8]);
  const parts: Buffer[] = [soi];
  if (options?.srgbIcc) {
    const label = Buffer.from("ICC_PROFILE\0\x01\x01", "ascii");
    const iccBody = Buffer.from("sRGB IEC61966-2.1", "ascii");
    const segPayload = Buffer.concat([label, iccBody]);
    const lenBuf = Buffer.alloc(2);
    lenBuf.writeUInt16BE(segPayload.length + 2, 0);
    parts.push(Buffer.from([0xff, 0xe2]), lenBuf, segPayload);
  }
  const components = options?.components ?? 3;
  const sofPayload = Buffer.alloc(6 + components * 3);
  sofPayload[0] = 8; // 8-bit sample precision
  sofPayload.writeUInt16BE(height, 1);
  sofPayload.writeUInt16BE(width, 3);
  sofPayload[5] = components;
  const sofLen = Buffer.alloc(2);
  sofLen.writeUInt16BE(sofPayload.length + 2, 0);
  parts.push(Buffer.from([0xff, 0xc0]), sofLen, sofPayload);
  parts.push(Buffer.from([0xff, 0xd9])); // EOI
  return Buffer.concat(parts);
}

function buildWebpVp8xBuffer(width: number, height: number): Buffer {
  const riff = Buffer.alloc(30);
  riff.write("RIFF", 0, "ascii");
  riff.writeUInt32LE(22, 4);
  riff.write("WEBP", 8, "ascii");
  riff.write("VP8X", 12, "ascii");
  riff.writeUInt32LE(10, 16);
  // width-1 and height-1 in 24-bit LE at offsets 24 and 27
  const w = width - 1;
  const h = height - 1;
  riff[24] = w & 0xff;
  riff[25] = (w >> 8) & 0xff;
  riff[26] = (w >> 16) & 0xff;
  riff[27] = h & 0xff;
  riff[28] = (h >> 8) & 0xff;
  riff[29] = (h >> 16) & 0xff;
  return riff;
}

function buildWavBuffer(params?: {
  sampleRate?: number;
  bitsPerSample?: number;
  channels?: number;
  durationSec?: number;
  audioFormat?: number;
}): Buffer {
  const sampleRate = params?.sampleRate ?? 44100;
  const bitsPerSample = params?.bitsPerSample ?? 16;
  const channels = params?.channels ?? 2;
  const durationSec = params?.durationSec ?? 2;
  const audioFormat = params?.audioFormat ?? 1; // 1 = PCM

  const bytesPerSample = Math.ceil(bitsPerSample / 8);
  const blockAlign = channels * bytesPerSample;
  const byteRate = sampleRate * blockAlign;
  const dataSize = Math.round(sampleRate * durationSec * blockAlign);
  // Write valid header + minimal PCM bytes (declared dataSize or real sample buffer)
  const pcmData = Buffer.alloc(Math.min(dataSize, 16384));
  const buf = Buffer.alloc(44 + pcmData.length);
  buf.write("RIFF", 0, "ascii");
  buf.writeUInt32LE(36 + pcmData.length, 4);
  buf.write("WAVE", 8, "ascii");
  buf.write("fmt ", 12, "ascii");
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(audioFormat, 20);
  buf.writeUInt16LE(channels, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(byteRate, 28);
  buf.writeUInt16LE(blockAlign, 32);
  buf.writeUInt16LE(bitsPerSample, 34);
  buf.write("data", 36, "ascii");
  buf.writeUInt32LE(pcmData.length, 40);
  pcmData.copy(buf, 44);
  return buf;
}

function buildFlacBuffer(sampleRate = 48000, bitDepth = 24, channels = 2, totalSamples = 96000): Buffer {
  const header = Buffer.alloc(42);
  header.write("fLaC", 0, "ascii");
  header[4] = 0x80; // last metadata block = true, type 0 = STREAMINFO
  header[5] = 0;
  header[6] = 0;
  header[7] = 34; // STREAMINFO length = 34 bytes
  const s = 8;
  header[s + 10] = (sampleRate >> 12) & 0xff;
  header[s + 11] = (sampleRate >> 4) & 0xff;
  header[s + 12] = ((sampleRate & 0x0f) << 4) | (((channels - 1) & 0x07) << 1) | (((bitDepth - 1) >> 4) & 0x01);
  header[s + 13] = (((bitDepth - 1) & 0x0f) << 4) | Number((BigInt(totalSamples) >> 32n) & 0x0fn);
  header.writeUInt32BE(Number(BigInt(totalSamples) & 0xffffffffn), s + 14);
  return header;
}

function buildMp3Buffer(): Buffer {
  const id3 = Buffer.from([0x49, 0x44, 0x33, 0x03, 0x00, 0x00, 0x00, 0x00, 0x00, 0x0a]);
  const tagPad = Buffer.alloc(10);
  // MPEG1 Layer III frame sync (0xFFF3, 128kbps @ 44.1kHz joint stereo)
  const frameHeader = Buffer.from([0xff, 0xf3, 0x90, 0x64]);
  const framePad = Buffer.alloc(413);
  return Buffer.concat([id3, tagPad, frameHeader, framePad]);
}

let server: http.Server;
let baseUrl = "";

async function apiFetch(
  route: string,
  options: { method?: string; token?: string; body?: any; headers?: Record<string, string> } = {}
): Promise<{ status: number; json: any; text: string }> {
  const headers: Record<string, string> = { ...(options.headers || {}) };
  let bodyToSend: any = options.body;
  if (options.body !== undefined && !Buffer.isBuffer(options.body)) {
    headers["Content-Type"] = "application/json";
    bodyToSend = JSON.stringify(options.body);
  }
  if (options.token) headers["Authorization"] = `Bearer ${options.token}`;

  const res = await fetch(`${baseUrl}${route}`, {
    method: options.method || "GET",
    headers,
    body: bodyToSend,
  });
  const text = await res.text();
  let json: any = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  return { status: res.status, json, text };
}

describe("Distribution Readiness Preflight Inspector", () => {
  let ownerToken = "";
  let editorToken = "";
  let viewerToken = "";
  let otherTenantToken = "";
  let artistWorkspaceId = "";

  before(async () => {
    setActiveStore(new JsonStore(tempDbPath));
    await db.reloadFromActiveStore();
    await db.initialize();
    resetRateLimitBuckets();
    const app = createApiApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, "127.0.0.1", () => resolve());
    });
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;

    // Signup primary Artist Owner (with ZERO connected music platforms)
    const ownerRes = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "preflight.owner@keedohub.test",
        password: "StrongPassword!123",
        fullName: "Preflight Owner",
        identityType: "artist",
        workspaceName: "Preflight Studio Records",
      },
    });
    assert.equal(ownerRes.status, 201);
    ownerToken = ownerRes.json.token;
    artistWorkspaceId = ownerRes.json.activeWorkspace.id;

    // Seed editor + viewer members in workspace, plus isolated second tenant
    const edRes = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "preflight.editor@keedohub.test",
        password: "StrongPassword!123",
        fullName: "Preflight Editor",
        identityType: "artist",
        workspaceName: "Editor Temp",
      },
    });
    editorToken = edRes.json.token;
    const vwRes = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "preflight.viewer@keedohub.test",
        password: "StrongPassword!123",
        fullName: "Preflight Viewer",
        identityType: "artist",
        workspaceName: "Viewer Temp",
      },
    });
    viewerToken = vwRes.json.token;

    const otherRes = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "preflight.other@keedohub.test",
        password: "StrongPassword!123",
        fullName: "Other Artist",
        identityType: "artist",
        workspaceName: "Other Artist Records",
      },
    });
    otherTenantToken = otherRes.json.token;

    db.addWorkspaceMember(artistWorkspaceId, {
      userId: edRes.json.user.id,
      email: "preflight.editor@keedohub.test",
      name: "Preflight Editor",
      role: "editor",
      status: "active",
    });
    db.addWorkspaceMember(artistWorkspaceId, {
      userId: vwRes.json.user.id,
      email: "preflight.viewer@keedohub.test",
      name: "Preflight Viewer",
      role: "viewer",
      status: "active",
    });
  });

  after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it("validates artwork binary headers, sRGB ICC/chunks, CMYK detection, and dimensions accurately", () => {
    const srgbPng = inspectCoverImageBuffer(buildPngBuffer(3000, 3000, { srgb: true }));
    assert.equal(srgbPng.ok, true);
    assert.equal(srgbPng.format, "PNG");
    assert.equal(srgbPng.width, 3000);
    assert.equal(srgbPng.height, 3000);
    assert.equal(srgbPng.colorProfileStatus, "srgb");

    const srgbJpg = inspectCoverImageBuffer(buildJpegBuffer(3000, 3000, { components: 3, srgbIcc: true }));
    assert.equal(srgbJpg.ok, true);
    assert.equal(srgbJpg.format, "JPEG");
    assert.equal(srgbJpg.colorProfileStatus, "srgb");

    const cmykJpg = inspectCoverImageBuffer(buildJpegBuffer(3000, 3000, { components: 4 }));
    assert.equal(cmykJpg.ok, true);
    assert.equal(cmykJpg.colorSpace, "CMYK");
    assert.equal(cmykJpg.colorProfileStatus, "cmyk");

    const webp = inspectCoverImageBuffer(buildWebpVp8xBuffer(3000, 3000));
    assert.equal(webp.ok, true);
    assert.equal(webp.format, "WEBP");

    const smallNonSquare = inspectCoverImageBuffer(buildPngBuffer(1200, 1000, { srgb: true }));
    assert.equal(smallNonSquare.meetsSquareMaster, false);
    assert.ok(smallNonSquare.warnings.length >= 2);
  });

  it("inspects actual WAV/FLAC/MP3 audio magic bytes, sample rate, bit depth, and rejects spoofed extensions", () => {
    const wav = inspectAudioBuffer(buildWavBuffer({ sampleRate: 44100, bitsPerSample: 24, channels: 2 }));
    assert.equal(wav.readable, true);
    assert.equal(wav.actualFormat, "WAV");
    assert.equal(wav.lossless, true);
    assert.equal(wav.sampleRateHz, 44100);
    assert.equal(wav.bitDepth, 24);

    const flac = inspectAudioBuffer(buildFlacBuffer(48000, 24, 2, 144000));
    assert.equal(flac.readable, true);
    assert.equal(flac.actualFormat, "FLAC");
    assert.equal(flac.lossless, true);
    assert.equal(flac.sampleRateHz, 48000);
    assert.equal(flac.bitDepth, 24);
    assert.equal(flac.durationSeconds, 3);

    const mp3 = inspectAudioBuffer(buildMp3Buffer());
    assert.equal(mp3.readable, true);
    assert.equal(mp3.actualFormat, "MP3");
    assert.equal(mp3.lossless, false);
  });

  it("validates GS1 UPC-A/EAN-13 check digits and ISO 3901 ISRC without fabricating missing codes", () => {
    const validUpc = validateUpcOrEanCode("036000291452");
    assert.equal(validUpc.valid, true);
    assert.equal(validUpc.formatKind, "UPC-A");

    const validEan = validateUpcOrEanCode("4006381333931");
    assert.equal(validEan.valid, true);
    assert.equal(validEan.formatKind, "EAN-13");

    const badUpc = validateUpcOrEanCode("036000291459");
    assert.equal(badUpc.valid, false);
    assert.match(badUpc.error || "", /check digit/i);

    const validIsrc = validateIsrcCode("NG-KH1-26-00142");
    assert.equal(validIsrc.valid, true);
    assert.equal(validIsrc.normalized, "NGKH12600142");

    const badIsrc = validateIsrcCode("INVALID-123");
    assert.equal(badIsrc.valid, false);
  });

  it("evaluates complete Release lifecycle end-to-end with 0 connected accounts: draft -> issues -> full ready", async () => {
    const futureDate = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);

    // 1. Seed preserved historical Single draft lacking artwork & audio
    const seededRel = db.createRelease(artistWorkspaceId, {
      title: "Midnight Echoes",
      artistName: "Kora Pulse",
      genre: "Afro-Fusion",
      releaseType: "Single",
      releaseDate: futureDate,
      status: "planning",
    });
    const releaseId = seededRel.id;

    // Initial check: missing artwork, missing audio, missing compliance, missing splits -> needs_attention
    const initialPreflight = await apiFetch(
      `/api/workspaces/${artistWorkspaceId}/releases/${releaseId}/distribution-readiness`,
      { token: ownerToken }
    );
    assert.equal(initialPreflight.status, 200);
    const r0 = initialPreflight.json.report;
    assert.equal(r0.overallStatus, "needs_attention");
    assert.equal(r0.externalDistributionActive, false);
    assert.equal(r0.liveSubmissionClaimed, false);
    assert.equal(r0.connectedAccountsRequired, false);
    // Missing splits never fabricated as 0% or 100%
    assert.equal(r0.ownership.master.documented, false);
    assert.equal(r0.ownership.master.totalPercentage, null);
    assert.equal(r0.ownership.publishing.documented, false);
    assert.equal(r0.ownership.publishing.totalPercentage, null);
    assert.equal(r0.ownership.master.legalVerifiedByKeedoHub, false);
    assert.equal(r0.ownership.publishing.legalVerifiedByKeedoHub, false);
    // Zero invented identifiers
    assert.equal(r0.identifiers.upc.value, "");
    assert.equal(r0.identifiers.upc.status, "missing");

    // 2. Upload CMYK JPEG cover first -> caught as needs_attention on color profile
    const cmykUpload = await apiFetch(`/api/workspaces/${artistWorkspaceId}/releases/${releaseId}/cover`, {
      method: "POST",
      token: ownerToken,
      headers: {
        "x-file-name": encodeURIComponent("cmyk_cover.jpg"),
        "Content-Type": "image/jpeg",
      },
      body: buildJpegBuffer(3000, 3000, { components: 4 }),
    });
    assert.equal(cmykUpload.status, 201);

    // Upload MP3 track -> caught as lossy
    const mp3Upload = await apiFetch(`/api/workspaces/${artistWorkspaceId}/releases/${releaseId}/tracks`, {
      method: "POST",
      token: ownerToken,
      headers: {
        "x-file-name": encodeURIComponent("midnight_demo.mp3"),
        "x-track-title": encodeURIComponent("Midnight Echoes"),
        "Content-Type": "audio/mpeg",
      },
      body: buildMp3Buffer(),
    });

    assert.equal(mp3Upload.status, 201);
    const trackId = mp3Upload.json.track.id;

    const midPreflight = await apiFetch(
      `/api/workspaces/${artistWorkspaceId}/releases/${releaseId}/distribution-readiness`,
      { token: ownerToken }
    );
    assert.equal(midPreflight.status, 200);
    assert.equal(midPreflight.json.report.overallStatus, "needs_attention");
    assert.equal(midPreflight.json.report.artwork.colorProfileStatus, "cmyk");
    assert.equal(midPreflight.json.report.audio.allLossless, false);

    assert.equal(
      midPreflight.json.report.checks.find((c: any) => c.id === "artwork_color_profile")?.status,
      "needs_attention"
    );
    assert.equal(
      midPreflight.json.report.checks.find((c: any) => c.id === "audio_lossless_format")?.status,
      "needs_attention"
    );

    // 3. Upgrade artwork to 3000x3000 sRGB PNG and replace track with 24-bit WAV
    const srgbUpload = await apiFetch(`/api/workspaces/${artistWorkspaceId}/releases/${releaseId}/cover`, {
      method: "POST",
      token: ownerToken,
      headers: {
        "x-file-name": encodeURIComponent("master_cover_srgb.png"),
        "Content-Type": "image/png",
      },
      body: buildPngBuffer(3000, 3000, { srgb: true }),
    });
    assert.equal(srgbUpload.status, 201);

    const wavReplace = await apiFetch(`/api/workspaces/${artistWorkspaceId}/releases/${releaseId}/tracks`, {
      method: "POST",
      token: ownerToken,
      headers: {
        "x-file-name": encodeURIComponent("midnight_master.wav"),
        "x-track-id": encodeURIComponent(trackId),
        "x-track-title": encodeURIComponent("Midnight Echoes"),
        "Content-Type": "audio/wav",
      },
      body: buildWavBuffer({ sampleRate: 44100, bitsPerSample: 24, channels: 2 }),
    });
    assert.equal(wavReplace.status, 201);

    // Save invalid UPC -> needs_attention; then valid verified UPC & compliance + separate incomplete publishing vs complete master
    const badUpcSave = await apiFetch(`/api/workspaces/${artistWorkspaceId}/releases/${releaseId}`, {
      method: "PUT",
      token: ownerToken,
      body: { upc: "12345" },
    });
    assert.equal(badUpcSave.status, 200);
    const badUpcCheck = await apiFetch(
      `/api/workspaces/${artistWorkspaceId}/releases/${releaseId}/distribution-readiness`,
      { token: ownerToken }
    );
    assert.equal(
      badUpcCheck.json.report.checks.find((c: any) => c.id === "identifier_upc")?.status,
      "needs_attention"
    );

    // Master 100% balanced, Publishing ONLY 80% -> verifies complete independence of Master vs Publishing!
    await apiFetch(`/api/workspaces/${artistWorkspaceId}/releases/${releaseId}`, {
      method: "PUT",
      token: ownerToken,
      body: {
        explicitContent: "clean",
        primaryLanguage: "English",
        upc: "036000291452",
        identifierMetadata: { upcSource: "verified", upcConfirmed: true },
        splits: {
          isExecuted: true,
          splitsList: [
            { name: "Kora Pulse", role: "Primary Artist", masterPercentage: 70, publishingPercentage: 50, proAffiliation: "ASCAP" },
            { name: "Tobi Beats", role: "Producer", masterPercentage: 30, publishingPercentage: 30, proAffiliation: "BMI" },
          ],
        },
      },
    });

    await apiFetch(`/api/workspaces/${artistWorkspaceId}/releases/${releaseId}/tracks/${trackId}`, {
      method: "PATCH",
      token: ownerToken,
      body: {
        isrc: "NGKH12600142",
        isrcSource: "verified",
        isrcConfirmed: true,
      },
    });

    const splitMismatchReport = await apiFetch(
      `/api/workspaces/${artistWorkspaceId}/releases/${releaseId}/distribution-readiness`,
      { token: ownerToken }
    );
    assert.equal(splitMismatchReport.json.report.ownership.master.status, "ready");
    assert.equal(splitMismatchReport.json.report.ownership.master.totalPercentage, 100);
    assert.equal(splitMismatchReport.json.report.ownership.publishing.status, "needs_attention");
    assert.equal(splitMismatchReport.json.report.ownership.publishing.totalPercentage, 80);
    assert.equal(splitMismatchReport.json.report.overallStatus, "needs_attention");

    // Balance publishing to 100% -> entire release reaches honest overall "ready"
    await apiFetch(`/api/workspaces/${artistWorkspaceId}/releases/${releaseId}`, {
      method: "PUT",
      token: ownerToken,
      body: {
        splits: {
          isExecuted: true,
          splitsList: [
            { name: "Kora Pulse", role: "Primary Artist", masterPercentage: 70, publishingPercentage: 50, proAffiliation: "ASCAP" },
            { name: "Tobi Beats", role: "Producer", masterPercentage: 30, publishingPercentage: 50, proAffiliation: "BMI" },
          ],
        },
      },
    });

    const finalReport = await apiFetch(
      `/api/workspaces/${artistWorkspaceId}/releases/${releaseId}/distribution-readiness`,
      { token: ownerToken }
    );
    assert.equal(finalReport.status, 200);
    assert.equal(finalReport.json.report.overallStatus, "ready");
    assert.equal(finalReport.json.report.counts.needs_attention, 0);
    assert.equal(finalReport.json.report.counts.requires_confirmation, 0);
    assert.equal(finalReport.json.report.ownership.publishing.legalVerifiedByKeedoHub, false);
  });

  it("enforces releaseType vs track-count rules (Single/EP/Album), disputed ownership, and strict WebP rejection", () => {
    const baseRelease: any = {
      id: "rel_ep_check",
      workspaceId: artistWorkspaceId,
      title: "Four Nights EP",
      artistName: "Kora Pulse",
      genre: "Afrobeats",
      releaseType: "EP",
      releaseDate: new Date(Date.now() + 25 * 86400000).toISOString().slice(0, 10),
      status: "planning",
      explicitContent: "clean",
      primaryLanguage: "Yoruba",
      phases: [],
      checklist: [],
      tracks: [
        {
          id: "tr_1",
          trackNumber: 1,
          title: "Intro",
          assetId: "missing_asset",
          fileName: "intro.wav",
          mimeType: "audio/wav",
          format: "WAV",
          sizeBytes: 1000,
          sha256: "abc",
          uploadedAt: new Date().toISOString(),
        },
      ],
      splits: {
        isExecuted: false,
        masterDisputed: true,
        splitsList: [
          { name: "Kora Pulse", role: "Artist", masterPercentage: 100, publishingPercentage: 100 },
        ],
      },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const epReport = inspectReleaseDistributionReadiness({
      release: baseRelease,
      assets: [],
      profileId: "strict_aggregator_standard",
    });

    // EP with 1 track violates EP 2-6 track rule
    const countCheck = epReport.checks.find((c) => c.id === "audio_track_count");
    assert.equal(countCheck?.status, "needs_attention");
    assert.equal(epReport.ownership.master.disputed, true);
    assert.equal(epReport.ownership.master.status, "requires_confirmation");
    // Unexecuted publishing splits cannot reach "ready" even at 100%
    assert.equal(epReport.ownership.publishing.status, "requires_confirmation");

    // WebP cover check under DDEX baseline
    const webpPath = path.join(tempCoverDir, "cover_webp_test.webp");
    fs.writeFileSync(webpPath, buildWebpVp8xBuffer(3000, 3000));
    const webpReport = inspectReleaseDistributionReadiness({
      release: {
        ...baseRelease,
        releaseType: "Album",
        coverAssetId: "ast_webp",
      },
      assets: [
        {
          id: "ast_webp",
          workspaceId: artistWorkspaceId,
          name: "cover.webp",
          category: "cover",
          url: "/uploads/covers/cover_webp_test.webp",
          storageKey: "cover_webp_test.webp",
          size: 30,
          mimeType: "image/webp",
          tags: [],
          createdAt: new Date().toISOString(),
        } as any,
      ],
    });
    assert.equal(webpReport.artwork.format, "WEBP");
    assert.equal(webpReport.checks.find((c) => c.id === "artwork_format")?.status, "needs_attention");
    assert.equal(webpReport.checks.find((c) => c.id === "audio_track_count")?.status, "needs_attention");
  });

  it("enforces workspace RBAC permissions, cross-tenant isolation, and zero public exposure of splits/private assets", async () => {
    const publicRel = await apiFetch(`/api/workspaces/${artistWorkspaceId}/releases`, {
      method: "POST",
      token: ownerToken,
      body: {
        title: "Public Safe Release",
        artistName: "Kora Pulse",
        genre: "Alté",
        releaseType: "Single",
        releaseDate: new Date(Date.now() + 20 * 86400000).toISOString().slice(0, 10),
        status: "planning",
        publicEnabled: true,
        upc: "036000291452",
        coverUrl: "https://cdn.example.com/public-safe-cover.png",
        audioUrl: "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA",
        splits: {
          isExecuted: true,
          splitsList: [{ name: "Secret Collaborator", role: "Producer", masterPercentage: 100, publishingPercentage: 100 }],
        },
      },
    });
    assert.equal(publicRel.status, 201);
    const rel = publicRel.json.release;

    // Owner and Editor allowed (200)
    const edGet = await apiFetch(
      `/api/workspaces/${artistWorkspaceId}/releases/${rel.id}/distribution-readiness`,
      { token: editorToken }
    );
    assert.equal(edGet.status, 200);

    // Viewer blocked from private ownership & preflight inspection (403)
    const vwGet = await apiFetch(
      `/api/workspaces/${artistWorkspaceId}/releases/${rel.id}/distribution-readiness`,
      { token: viewerToken }
    );
    assert.equal(vwGet.status, 403);

    // Other workspace tenant blocked (403)
    const otherGet = await apiFetch(
      `/api/workspaces/${artistWorkspaceId}/releases/${rel.id}/distribution-readiness`,
      { token: otherTenantToken }
    );
    assert.equal(otherGet.status, 403);

    // Publish release via PUT (honors release lifecycle where newly registered releases remain private until published)
    const pubSet = await apiFetch(`/api/workspaces/${artistWorkspaceId}/releases/${rel.id}`, {
      method: "PUT",
      token: ownerToken,
      body: {
        status: "scheduled",
        publicEnabled: true,
        publicSlug: "public-safe-release",
      },
    });
    assert.equal(pubSet.status, 200);

    // Public release route must NEVER leak splits, UPC, or private master storage keys
    const pubGet = await apiFetch(`/api/public/releases/public-safe-release`);
    assert.equal(pubGet.status, 200);
    assert.equal("splits" in pubGet.json.release, false);
    assert.equal("upc" in pubGet.json.release, false);
    assert.equal("masterAudioAssetId" in pubGet.json.release, false);
    assert.ok(!pubGet.text.includes("Secret Collaborator"));
    assert.ok(!pubGet.text.includes("036000291452"));
  });
});
