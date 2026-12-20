import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import crypto from "node:crypto";
import type { AddressInfo } from "node:net";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-phase7_5-test-"));
const tempDbPath = path.join(tempDir, "test_phase7_5_db.json");
const tempAudioDir = path.join(tempDir, "private_audio");
process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;
process.env.KEEDOHUB_PRIVATE_AUDIO_DIR = tempAudioDir;
process.env.KEEDOHUB_AUDIO_SIGNING_SECRET = "test-only-ephemeral-signing-secret-0123456789abcdef";
process.env.NODE_ENV = "test";
process.env.ALLOW_DEMO_MODE = "true";
process.env.AUTH_RATE_LIMIT_PER_MIN = "800";

let db: typeof import("../server/db").db;
let resetRateLimitBuckets: typeof import("../server/security/guards").resetRateLimitBuckets;
let runDomainMigrations: typeof import("../server/db/migrations").runDomainMigrations;
let resolveConfinedAudioPath: typeof import("../server/audio/audioStorage").resolveConfinedAudioPath;
let mintAudioAccessToken: typeof import("../server/audio/audioStorage").mintAudioAccessToken;

let server: http.Server;
let baseUrl = "";

function makeValidWavBuffer(size = 128): Buffer {
  const buf = Buffer.alloc(size, 0x11);
  buf.write("RIFF", 0, "ascii");
  buf.writeUInt32LE(size - 8, 4);
  buf.write("WAVE", 8, "ascii");
  buf.write("fmt ", 12, "ascii");
  return buf;
}

function makeValidMp3Buffer(size = 96): Buffer {
  const buf = Buffer.alloc(size, 0x22);
  buf.write("ID3", 0, "ascii");
  buf[3] = 0x03;
  buf[4] = 0x00;
  return buf;
}

function makeValidFlacBuffer(size = 96): Buffer {
  const buf = Buffer.alloc(size, 0x33);
  buf.write("fLaC", 0, "ascii");
  return buf;
}

function makeValidM4aBuffer(size = 96): Buffer {
  const buf = Buffer.alloc(size, 0x44);
  buf.writeUInt32BE(24, 0);
  buf.write("ftyp", 4, "ascii");
  buf.write("M4A ", 8, "ascii");
  return buf;
}

function makeValidAacBuffer(size = 96): Buffer {
  const buf = Buffer.alloc(size, 0x55);
  buf[0] = 0xff;
  buf[1] = 0xf1; // ADTS sync
  return buf;
}

async function apiJson(
  route: string,
  options: { method?: string; token?: string; body?: any } = {}
): Promise<{ status: number; json: any }> {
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
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { raw: text };
  }
  return { status: res.status, json };
}

async function uploadAudioRaw(params: {
  workspaceId: string;
  releaseId: string;
  token: string;
  fileName: string;
  contentType: string;
  buffer: Buffer;
}) {
  const res = await fetch(
    `${baseUrl}/api/workspaces/${encodeURIComponent(params.workspaceId)}/releases/${encodeURIComponent(params.releaseId)}/audio`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${params.token}`,
        "Content-Type": params.contentType,
        "x-file-name": encodeURIComponent(params.fileName),
      },
      body: new Uint8Array(params.buffer),
    }
  );
  const json = await res.json();
  return { status: res.status, json };
}

describe("KeedoHub Pre-Phase-8 Refinement Foundation", () => {
  let artistToken = "";
  let artistWorkspaceId = "";
  let brandToken = "";
  let brandWorkspaceId = "";
  let viewerToken = "";
  let artistReleaseId = "";

  before(async () => {
    const appMod = await import("../server/app");
    const dbMod = await import("../server/db");
    const guardMod = await import("../server/security/guards");
    const migMod = await import("../server/db/migrations");
    const audioMod = await import("../server/audio/audioStorage");

    db = dbMod.db;
    resetRateLimitBuckets = guardMod.resetRateLimitBuckets;
    runDomainMigrations = migMod.runDomainMigrations;
    resolveConfinedAudioPath = audioMod.resolveConfinedAudioPath;
    mintAudioAccessToken = audioMod.mintAudioAccessToken;

    resetRateLimitBuckets();

    const app = appMod.createApiApp();
    server = app.listen(0);
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;

    // Create Artist user & workspace
    const aSignup = await apiJson("/api/auth/signup", {
      method: "POST",
      body: {
        email: "artist-audio-p75@keedohub.test",
        password: "StrongPassword123!",
        fullName: "Nadia Sound",
        workspaceName: "Nadia Records",
        identityType: "artist",
      },
    });
    assert.equal(aSignup.status, 201);
    assert.equal(aSignup.json.isDemo, false);
    artistToken = aSignup.json.token;
    artistWorkspaceId = aSignup.json.workspaces[0].id;

    // Create Release
    const relRes = await apiJson(`/api/workspaces/${artistWorkspaceId}/releases`, {
      method: "POST",
      token: artistToken,
      body: {
        title: "Solar Echo",
        artistName: "Nadia Sound",
        genre: "Afro-Soul",
        releaseType: "Single",
        releaseDate: "2026-09-15",
        coverUrl: "https://cdn.example.test/p75-solar-cover.png",
        audioUrl: "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA",
      },
    });
    assert.equal(relRes.status, 201);
    artistReleaseId = relRes.json.release.id;

    // Create a second Artist workspace to verify tenant isolation.
    const bSignup = await apiJson("/api/auth/signup", {
      method: "POST",
      body: {
        email: "artist-audio-outsider-p75@keedohub.test",
        password: "StrongPassword123!",
        fullName: "Kofi Studio",
        workspaceName: "Kofi Studio",
        identityType: "artist",
      },
    });
    assert.equal(bSignup.status, 201);
    brandToken = bSignup.json.token;
    brandWorkspaceId = bSignup.json.workspaces[0].id;

    // Create a Viewer user added to artistWorkspaceId
    const vSignup = await apiJson("/api/auth/signup", {
      method: "POST",
      body: {
        email: "viewer-p75@keedohub.test",
        password: "StrongPassword123!",
        fullName: "Read Only Viewer",
        workspaceName: "Viewer WS",
        identityType: "artist",
      },
    });
    assert.equal(vSignup.status, 201);
    viewerToken = vSignup.json.token;
    db.addWorkspaceMember(artistWorkspaceId, vSignup.json.user.id, "viewer");
  });

  after(() => {
    server.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it("isolates isDemo flag strictly to demo sessions and never leaks it to regular accounts", async () => {
    const loginRes = await apiJson("/api/auth/login", {
      method: "POST",
      body: {
        email: "artist-audio-p75@keedohub.test",
        password: "StrongPassword123!",
      },
    });
    assert.equal(loginRes.status, 200);
    assert.equal(loginRes.json.isDemo, false);
    artistToken = loginRes.json.token;

    const meRes = await apiJson("/api/auth/me", { token: artistToken });
    assert.equal(meRes.status, 200);
    assert.equal(meRes.json.isDemo, false);

    const demoRes = await apiJson("/api/auth/demo", {
      method: "POST",
      body: { demoType: "artist" },
    });
    assert.ok(demoRes.status === 200 || demoRes.status === 201);
    assert.equal(demoRes.json.isDemo, true);

    const demoMeRes = await apiJson("/api/auth/me", { token: demoRes.json.token });
    assert.equal(demoMeRes.status, 200);
    assert.equal(demoMeRes.json.isDemo, true);
  });

  it("starts integrations clean with 0% readiness and returns honest metadata-only errors on test/sync", async () => {
    const listRes = await apiJson(`/api/workspaces/${artistWorkspaceId}/integrations`, {
      token: artistToken,
    });
    assert.equal(listRes.status, 200);
    assert.deepEqual(listRes.json.connections, []);
    assert.ok(listRes.json.capabilities);
    assert.equal(listRes.json.capabilities.workspaceConnectorsMode, "metadata_only");
    assert.equal(listRes.json.capabilities.externalOAuthConfigured, false);

    const logsRes = await apiJson(`/api/workspaces/${artistWorkspaceId}/integrations/logs`, {
      token: artistToken,
    });
    assert.equal(logsRes.status, 200);
    assert.deepEqual(logsRes.json.logs, []);

    const healthRes = await apiJson(`/api/workspaces/${artistWorkspaceId}/integrations/health`, {
      token: artistToken,
    });
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.json.health.launchReadinessScore, 0);
    assert.equal(healthRes.json.health.activeConnected, 0);
    assert.equal(healthRes.json.health.overallStatus, "attention_needed");

    const saveRes = await apiJson(`/api/workspaces/${artistWorkspaceId}/integrations/connect`, {
      method: "POST",
      token: artistToken,
      body: {
        providerId: "spotify_artists",
        config: { artistUri: "spotify:artist:abc" },
      },
    });
    assert.equal(saveRes.status, 200);
    assert.equal(saveRes.json.connection.status, "configuring");
    const connId = saveRes.json.connection.id;

    const testRes = await apiJson(`/api/workspaces/${artistWorkspaceId}/integrations/${connId}/test`, {
      method: "POST",
      token: artistToken,
    });
    assert.equal(testRes.status, 200);
    assert.equal(testRes.json.healthy, false);
    assert.equal(testRes.json.requiresExternalCredentials, true);

    const syncRes = await apiJson(`/api/workspaces/${artistWorkspaceId}/integrations/${connId}/sync`, {
      method: "POST",
      token: artistToken,
    });
    assert.equal(syncRes.status, 200);
    assert.equal(syncRes.json.success, false);
    assert.equal(syncRes.json.requiresExternalCredentials, true);
  });

  it("enforces Artist-only permissions, magic-byte validation, private storage, and signed Range playback", async () => {
    // 1. A different Artist cannot access a release by guessing its ID.
    const brandAttempt = await uploadAudioRaw({
      workspaceId: brandWorkspaceId,
      releaseId: artistReleaseId,
      token: brandToken,
      fileName: "master.wav",
      contentType: "audio/wav",
      buffer: makeValidWavBuffer(),
    });
    assert.equal(brandAttempt.status, 404);

    // 2. Viewer role cannot upload release audio
    const viewerAttempt = await uploadAudioRaw({
      workspaceId: artistWorkspaceId,
      releaseId: artistReleaseId,
      token: viewerToken,
      fileName: "master.wav",
      contentType: "audio/wav",
      buffer: makeValidWavBuffer(),
    });
    assert.equal(viewerAttempt.status, 403);

    // 3. Spoofed SVG / PNG renamed .mp3 rejected with 400
    const spoofedSvg = await uploadAudioRaw({
      workspaceId: artistWorkspaceId,
      releaseId: artistReleaseId,
      token: artistToken,
      fileName: "fake-track.mp3",
      contentType: "audio/mpeg",
      buffer: Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'><script>alert(1)</script></svg>"),
    });
    assert.equal(spoofedSvg.status, 400);

    const pngHeader = Buffer.alloc(64, 0x00);
    pngHeader[0] = 0x89;
    pngHeader[1] = 0x50;
    pngHeader[2] = 0x4e;
    pngHeader[3] = 0x47;
    const spoofedPng = await uploadAudioRaw({
      workspaceId: artistWorkspaceId,
      releaseId: artistReleaseId,
      token: artistToken,
      fileName: "picture.wav",
      contentType: "audio/wav",
      buffer: pngHeader,
    });
    assert.equal(spoofedPng.status, 400);

    // 4. Unsupported extension rejected with 400
    const badExt = await uploadAudioRaw({
      workspaceId: artistWorkspaceId,
      releaseId: artistReleaseId,
      token: artistToken,
      fileName: "script.exe",
      contentType: "application/octet-stream",
      buffer: makeValidWavBuffer(),
    });
    assert.equal(badExt.status, 400);

    // 5. Direct spoofing of masterAudio* fields on release PATCH blocked with 403
    const spoofReleaseRes = await apiJson(`/api/workspaces/${artistWorkspaceId}/releases/${artistReleaseId}`, {
      method: "PATCH",
      token: artistToken,
      body: { masterAudioAssetId: "ast_fake1234" },
    });
    assert.equal(spoofReleaseRes.status, 403);

    // 6. Valid uploads across all 5 supported formats
    const wavBuf = makeValidWavBuffer(256);
    const wavUpload = await uploadAudioRaw({
      workspaceId: artistWorkspaceId,
      releaseId: artistReleaseId,
      token: artistToken,
      fileName: "solar_echo_master.wav",
      contentType: "audio/wav",
      buffer: wavBuf,
    });
    assert.equal(wavUpload.status, 201);
    assert.equal(wavUpload.json.asset.storageKey, undefined);
    assert.equal(wavUpload.json.asset.isMasterAudio, true);
    assert.equal(wavUpload.json.asset.visibility, "workspace_private");
    assert.equal(wavUpload.json.release.masterAudioFormat, "WAV");
    assert.equal(wavUpload.json.release.masterAudioAssetId, wavUpload.json.asset.id);
    assert.ok(wavUpload.json.release.masterAudioSha256);

    // Stored privately in KEEDOHUB_PRIVATE_AUDIO_DIR, NOT in uploads/
    const internalAsset = db.getInternalAssetById(wavUpload.json.asset.id, artistWorkspaceId);
    assert.ok(internalAsset?.storageKey);
    const confined = resolveConfinedAudioPath(internalAsset!.storageKey!);
    assert.ok(confined && confined.startsWith(tempAudioDir + path.sep));
    assert.equal(fs.existsSync(confined!), true);

    // Verify signed streaming + Range support
    const streamTokenRes = await apiJson(
      `/api/workspaces/${artistWorkspaceId}/audio/${wavUpload.json.asset.id}/access-token`,
      { method: "POST", token: artistToken }
    );
    assert.equal(streamTokenRes.status, 200);
    assert.ok(streamTokenRes.json.streamUrl.startsWith("/api/audio/stream/"));

    // Full 200 stream
    const fullStream = await fetch(`${baseUrl}${streamTokenRes.json.streamUrl}`);
    assert.equal(fullStream.status, 200);
    assert.equal(fullStream.headers.get("accept-ranges"), "bytes");
    assert.equal(fullStream.headers.get("cache-control"), "private, no-store");
    assert.equal(fullStream.headers.get("x-content-type-options"), "nosniff");
    const streamedBytes = Buffer.from(await fullStream.arrayBuffer());
    assert.equal(Buffer.compare(streamedBytes, wavBuf), 0);

    // 206 Partial Content Range request
    const rangeStream = await fetch(`${baseUrl}${streamTokenRes.json.streamUrl}`, {
      headers: { Range: "bytes=0-15" },
    });
    assert.equal(rangeStream.status, 206);
    assert.equal(rangeStream.headers.get("content-range"), `bytes 0-15/${wavBuf.length}`);
    const rangeBytes = Buffer.from(await rangeStream.arrayBuffer());
    assert.equal(rangeBytes.length, 16);
    assert.equal(Buffer.compare(rangeBytes, wavBuf.subarray(0, 16)), 0);

    // Unauthenticated / tampered / wrong-asset / expired streaming requests fail with 403
    const noTokenRes = await fetch(`${baseUrl}/api/audio/stream/${wavUpload.json.asset.id}`);
    assert.equal(noTokenRes.status, 403);

    const tamperedRes = await fetch(`${baseUrl}${streamTokenRes.json.streamUrl}tamper`);
    assert.equal(tamperedRes.status, 403);

    // Genuine expired token signed with valid secret must return 403
    const expiredPayloadB64 = Buffer.from(
      JSON.stringify({
        a: wavUpload.json.asset.id,
        w: artistWorkspaceId,
        u: "usr_expired",
        e: Date.now() - 5000,
      }),
      "utf8"
    ).toString("base64url");
    const expiredSig = crypto
      .createHmac("sha256", process.env.KEEDOHUB_AUDIO_SIGNING_SECRET!)
      .update(expiredPayloadB64)
      .digest("hex");
    const expiredStreamRes = await fetch(
      `${baseUrl}/api/audio/stream/${wavUpload.json.asset.id}?token=${encodeURIComponent(`${expiredPayloadB64}.${expiredSig}`)}`
    );
    assert.equal(expiredStreamRes.status, 403);
    // Test remaining supported formats (.mp3, .flac, .m4a, .aac) — replacing also deletes unreferenced old file
    const mp3Up = await uploadAudioRaw({
      workspaceId: artistWorkspaceId,
      releaseId: artistReleaseId,
      token: artistToken,
      fileName: "solar_echo.mp3",
      contentType: "audio/mpeg",
      buffer: makeValidMp3Buffer(),
    });
    assert.equal(mp3Up.status, 201);
    assert.equal(mp3Up.json.release.masterAudioFormat, "MP3");
    // Unreferenced WAV file should have been cleaned up on disk
    assert.equal(fs.existsSync(confined!), false);

    for (const [ext, mime, buf, fmt] of [
      [".flac", "audio/flac", makeValidFlacBuffer(), "FLAC"],
      [".m4a", "audio/mp4", makeValidM4aBuffer(), "M4A"],
      [".aac", "audio/aac", makeValidAacBuffer(), "AAC"],
    ] as const) {
      const up = await uploadAudioRaw({
        workspaceId: artistWorkspaceId,
        releaseId: artistReleaseId,
        token: artistToken,
        fileName: `master${ext}`,
        contentType: mime,
        buffer: buf,
      });
      assert.equal(up.status, 201);
      assert.equal(up.json.release.masterAudioFormat, fmt);
    }
  });

  it("enforces maxUploadSizeMb (413), storage quota (403), and archives audio referenced by Creative Requests", async () => {
    const releasesList = await apiJson(`/api/workspaces/${artistWorkspaceId}/releases`, {
      token: artistToken,
    });
    const currentRelease = releasesList.json.releases.find((r: any) => r.id === artistReleaseId);
    const activeAudioId = currentRelease.masterAudioAssetId;
    assert.ok(activeAudioId);

    const activeInternal = db.getInternalAssetById(activeAudioId, artistWorkspaceId);
    const activeDiskPath = resolveConfinedAudioPath(activeInternal!.storageKey!);
    assert.ok(activeDiskPath && fs.existsSync(activeDiskPath));

    // Attach active master audio to a Creative Request (e.g. Motion Visualizer)
    const reqRes = await apiJson(`/api/workspaces/${artistWorkspaceId}/creative-requests`, {
      method: "POST",
      token: artistToken,
      body: {
        title: "Visualizer for Solar Echo",
        serviceId: "motion_animation",
        serviceName: "Motion Visualizer",
        sourceAudioAssetId: activeAudioId,
        briefDetails: "Kinetic loop synced to the uploaded master track.",
      },
    });
    assert.equal(reqRes.status, 201);
    assert.equal(reqRes.json.request.sourceAudioAssetId, activeAudioId);
    assert.equal(reqRes.json.job.sourceAudioAssetId, activeAudioId);

    // Unlink / remove from release -> since referenced by a ProductionJob, asset must be ARCHIVED cleanly
    const removeRes = await apiJson(
      `/api/workspaces/${artistWorkspaceId}/releases/${artistReleaseId}/audio`,
      { method: "DELETE", token: artistToken }
    );
    assert.equal(removeRes.status, 200);
    assert.equal(removeRes.json.archived, true);
    assert.equal(removeRes.json.release.masterAudioAssetId, undefined);
    // File preserved for the historical job, while omitted from default non-archived getAssets
    assert.equal(fs.existsSync(activeDiskPath!), true);
    const publicAssets = await apiJson(`/api/workspaces/${artistWorkspaceId}/assets`, { token: artistToken });
    assert.equal(
      publicAssets.json.assets.some((a: any) => a.id === activeAudioId),
      false
    );

    // Cancelled release rejects upload (409)
    const cancelRes = await apiJson(`/api/workspaces/${artistWorkspaceId}/releases/${artistReleaseId}`, {
      method: "PATCH",
      token: artistToken,
      body: { status: "cancelled" },
    });
    assert.equal(cancelRes.status, 200);
    const cancelledUp = await uploadAudioRaw({
      workspaceId: artistWorkspaceId,
      releaseId: artistReleaseId,
      token: artistToken,
      fileName: "blocked.wav",
      contentType: "audio/wav",
      buffer: makeValidWavBuffer(),
    });
    assert.equal(cancelledUp.status, 409);

    // Create a fresh active release to test 413 & quota limits cleanly
    const rel2 = await apiJson(`/api/workspaces/${artistWorkspaceId}/releases`, {
      method: "POST",
      token: artistToken,
      body: {
        title: "Quota Test Single",
        artistName: "Nadia Sound",
        genre: "Afrobeats",
        releaseType: "Single",
        releaseDate: "2026-10-01",
        coverUrl: "https://cdn.example.test/p75-quota-cover.png",
        audioUrl: "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA",
      },
    });
    assert.equal(rel2.status, 201);

    // Temporarily test 413 when payload exceeds maxUploadSizeMb
    const origMaxMb = db.getPlatformSettings().maxUploadSizeMb;
    db.updatePlatformSettings({ maxUploadSizeMb: 0.0001 } as any);
    try {
      const oversizeRes = await uploadAudioRaw({
        workspaceId: artistWorkspaceId,
        releaseId: rel2.json.release.id,
        token: artistToken,
        fileName: "too_large.wav",
        contentType: "audio/wav",
        buffer: makeValidWavBuffer(2048),
      });
      assert.equal(oversizeRes.status, 413);
    } finally {
      db.updatePlatformSettings({ maxUploadSizeMb: origMaxMb } as any);
    }

    // Test 403 STORAGE_QUOTA_EXCEEDED when workspace storageMB quota is exhausted
    const origConfigs = JSON.parse(JSON.stringify(db.getPlatformSettings().planConfigs || []));
    const tightConfigs = origConfigs.map((c: any) =>
      c.plan === "artist_free" ? { ...c, storageMB: 0.00001 } : c
    );
    db.updatePlatformSettings({ planConfigs: tightConfigs } as any);
    try {
      const quotaRes = await uploadAudioRaw({
        workspaceId: artistWorkspaceId,
        releaseId: rel2.json.release.id,
        token: artistToken,
        fileName: "over_quota.wav",
        contentType: "audio/wav",
        buffer: makeValidWavBuffer(1024),
      });
      assert.equal(quotaRes.status, 403);
      assert.equal(quotaRes.json.code, "STORAGE_QUOTA_EXCEEDED");
    } finally {
      db.updatePlatformSettings({ planConfigs: origConfigs } as any);
    }

    // Verify Migration v9+ runs cleanly & idempotently
    const mig1 = runDomainMigrations((db as any).data);
    assert.ok(mig1.version >= 9);
    const mig2 = runDomainMigrations((db as any).data);
    assert.equal(mig2.version, mig1.version);
    assert.equal(mig2.changed, false);
  });
});
