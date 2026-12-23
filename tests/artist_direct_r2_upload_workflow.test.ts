import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { db } from "../server/db";
import { resetActiveStore } from "../server/db/persistence";
import { createApiApp } from "../server/app";
import { resetServerlessAppCache } from "../server/serverless";
import { setObjectStorageFetchOverride } from "../server/audio/objectStorageClient";
import {
  AudioUploadStage,
  DIRECT_AUDIO_UPLOAD_THRESHOLD_BYTES,
  isPresignExpired,
  parseR2PutFailure,
  resetDirectUploadCompletionCache,
  runDirectR2AudioUpload,
  shouldUseDirectR2AudioUpload,
  shouldUseDirectR2ForCreateRelease,
  uploadBinaryViaXhrPut,
  validateAudioFileForUpload,
} from "../src/utils/audioUploadClient";
import { api, setStoredToken } from "../src/services/api";

function createFakeWavBuffer(dataBytes = 4096): Buffer {
  const sampleRate = 44100;
  const bitDepth = 16;
  const channels = 2;
  const byteRate = (sampleRate * channels * bitDepth) / 8;
  const blockAlign = (channels * bitDepth) / 8;
  const buf = Buffer.alloc(44 + dataBytes);
  buf.write("RIFF", 0, "ascii");
  buf.writeUInt32LE(36 + dataBytes, 4);
  buf.write("WAVE", 8, "ascii");
  buf.write("fmt ", 12, "ascii");
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(channels, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(byteRate, 28);
  buf.writeUInt16LE(blockAlign, 32);
  buf.writeUInt16LE(bitDepth, 34);
  buf.write("data", 36, "ascii");
  buf.writeUInt32LE(dataBytes, 40);
  return buf;
}

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let j = 0; j < 8; j++) {
      c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makePngChunk(type: string, data: Buffer): Buffer {
  const typeBuf = Buffer.from(type, "ascii");
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function createValidPngDataUrl(width = 240, height = 240): string {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  const rowSize = 1 + width * 3;
  const raw = Buffer.alloc(rowSize * height, 40);
  for (let y = 0; y < height; y++) raw[y * rowSize] = 0; // filter None
  const idat = zlib.deflateSync(raw);
  const png = Buffer.concat([
    sig,
    makePngChunk("IHDR", ihdr),
    makePngChunk("IDAT", idat),
    makePngChunk("IEND", Buffer.alloc(0)),
  ]);
  return `data:image/png;base64,${png.toString("base64")}`;
}

const VALID_COVER_PNG_DATA_URL = createValidPngDataUrl(240, 240);

function createMockR2Cluster() {
  const objects = new Map<string, { body: Buffer; contentType: string; receivedHeaders: Record<string, string> }>();
  const deleteCalls: string[] = [];
  const putCalls: Array<{ key: string; url: string; headers: Record<string, string>; size: number }> = [];
  const clientDirectPutUrls: string[] = [];
  let failPutResponse: ((key: string) => { status: number; body?: string } | null) | null = null;
  let forcePutNetworkError = false;
  let forcePutAbort = false;

  const extractKey = (urlStr: string): string => {
    const url = new URL(urlStr);
    const parts = url.pathname.split("/").filter(Boolean);
    return parts.slice(1).map((p) => decodeURIComponent(p)).join("/");
  };

  const fetchMock: typeof fetch = async (input, init) => {
    const urlStr = input instanceof URL ? input.toString() : String(input);
    const method = (init?.method || "GET").toUpperCase();
    const key = extractKey(urlStr);
    const headers = (init?.headers || {}) as Record<string, string>;

    if (method === "PUT") {
      if (forcePutNetworkError) {
        throw new TypeError("Simulated R2 network disconnect");
      }
      const fail = failPutResponse?.(key);
      if (fail) {
        return new Response(fail.body || "Simulated R2 failure", { status: fail.status });
      }
      const rawBody = init?.body ? Buffer.from(init.body as Uint8Array) : Buffer.alloc(0);
      putCalls.push({ key, url: urlStr, headers: { ...headers }, size: rawBody.length });
      objects.set(key, {
        body: rawBody,
        contentType: headers["Content-Type"] || headers["content-type"] || "application/octet-stream",
        receivedHeaders: { ...headers },
      });
      return new Response(null, { status: 200, headers: { etag: `"etag-${rawBody.length}"` } });
    }

    if (method === "HEAD") {
      const entry = objects.get(key);
      if (!entry) return new Response(null, { status: 404 });
      return new Response(null, {
        status: 200,
        headers: {
          "content-length": String(entry.body.length),
          "content-type": entry.contentType,
          etag: `"etag-${entry.body.length}"`,
        },
      });
    }

    if (method === "DELETE") {
      deleteCalls.push(key);
      const existed = objects.delete(key);
      return new Response(null, { status: existed ? 204 : 404 });
    }

    if (method === "GET") {
      const entry = objects.get(key);
      if (!entry) return new Response("Not Found", { status: 404 });
      return new Response(new Uint8Array(entry.body), {
        status: 200,
        headers: {
          "content-type": entry.contentType,
          "content-length": String(entry.body.length),
          "accept-ranges": "bytes",
        },
      });
    }

    return new Response("Method Not Allowed", { status: 405 });
  };

  return {
    objects,
    deleteCalls,
    putCalls,
    clientDirectPutUrls,
    setFailPut: (fn: ((key: string) => { status: number; body?: string } | null) | null) => {
      failPutResponse = fn;
    },
    setForcePutNetworkError: (v: boolean) => {
      forcePutNetworkError = v;
    },
    setForcePutAbort: (v: boolean) => {
      forcePutAbort = v;
    },
    shouldAbortPut: () => forcePutAbort,
    fetchMock,
  };
}

function createFakeFile(name: string, content: Buffer, mimeType = "audio/wav", spoofSize?: number): File {
  const file = new File([new Uint8Array(content)], name, { type: mimeType });
  if (typeof spoofSize === "number") {
    Object.defineProperty(file, "size", { value: spoofSize, configurable: true });
  }
  return file;
}

/**
 * Installs Node test shims for globalThis.fetch + globalThis.XMLHttpRequest + localStorage
 * routing `/api/*` directly to our ephemeral Express test server and presigned R2 URLs to mock R2.
 */
function installBrowserUploadShims(params: {
  apiBaseUrl: string;
  r2: ReturnType<typeof createMockR2Cluster>;
  onApiRequest?: (method: string, pathAndQuery: string) => void;
}) {
  const prevFetch = globalThis.fetch;
  const prevXhr = (globalThis as any).XMLHttpRequest;
  const prevStorage = (globalThis as any).localStorage;
  const prevWindow = (globalThis as any).window;

  const memStorage = new Map<string, string>();
  (globalThis as any).localStorage = {
    getItem: (k: string) => memStorage.get(k) ?? null,
    setItem: (k: string, v: string) => memStorage.set(k, String(v)),
    removeItem: (k: string) => memStorage.delete(k),
  };
  (globalThis as any).window = {
    dispatchEvent: () => true,
  };

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const rawUrl = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    if (rawUrl.startsWith("/api/")) {
      params.onApiRequest?.((init?.method || "GET").toUpperCase(), rawUrl);
      return prevFetch(`${params.apiBaseUrl}${rawUrl}`, init);
    }
    return prevFetch(input, init);
  }) as typeof fetch;

  class MockXMLHttpRequest {
    method = "GET";
    url = "";
    timeout = 0;
    status = 0;
    responseText = "";
    reqHeaders: Record<string, string> = {};
    upload: { onprogress: ((evt: any) => void) | null } = { onprogress: null };
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    onabort: (() => void) | null = null;
    ontimeout: (() => void) | null = null;

    open(method: string, url: string) {
      this.method = method.toUpperCase();
      this.url = url;
    }

    setRequestHeader(name: string, value: string) {
      this.reqHeaders[name] = value;
    }

    async send(body?: any) {
      try {
        let payloadBuf: Buffer;
        if (typeof body === "string") {
          payloadBuf = Buffer.from(body, "utf8");
        } else if (body && typeof body.arrayBuffer === "function") {
          payloadBuf = Buffer.from(await body.arrayBuffer());
        } else if (Buffer.isBuffer(body)) {
          payloadBuf = body;
        } else {
          payloadBuf = Buffer.alloc(0);
        }

        const isR2Target = this.url.includes(".r2.cloudflarestorage.com");
        if (isR2Target && params.r2.shouldAbortPut()) {
          this.onabort?.();
          return;
        }

        if (this.upload.onprogress) {
          const half = Math.max(1, Math.floor(payloadBuf.length / 2));
          this.upload.onprogress({ lengthComputable: true, loaded: half, total: Math.max(1, payloadBuf.length) });
          this.upload.onprogress({ lengthComputable: true, loaded: payloadBuf.length, total: Math.max(1, payloadBuf.length) });
        }

        if (isR2Target) {
          params.r2.clientDirectPutUrls.push(this.url);
          const res = await params.r2.fetchMock(this.url, {
            method: this.method,
            headers: this.reqHeaders,
            body: new Uint8Array(payloadBuf),
          });
          this.status = res.status;
          this.responseText = await res.text();
          this.onload?.();
          return;
        }

        const targetUrl = this.url.startsWith("/api/") ? `${params.apiBaseUrl}${this.url}` : this.url;
        if (this.url.startsWith("/api/")) {
          params.onApiRequest?.(this.method, this.url);
        }
        const res = await prevFetch(targetUrl, {
          method: this.method,
          headers: this.reqHeaders,
          body: payloadBuf,
        });
        this.status = res.status;
        this.responseText = await res.text();
        this.onload?.();
      } catch {
        this.status = 0;
        this.onerror?.();
      }
    }
  }

  (globalThis as any).XMLHttpRequest = MockXMLHttpRequest;

  return () => {
    setStoredToken(null);
    resetDirectUploadCompletionCache();
    globalThis.fetch = prevFetch;
    (globalThis as any).XMLHttpRequest = prevXhr;
    (globalThis as any).localStorage = prevStorage;
    (globalThis as any).window = prevWindow;
  };
}

describe("Artist Direct-to-R2 Release Audio Upload Workflow", () => {
  const envBackup: Record<string, string | undefined> = {};
  let tmpDir = "";
  let server: http.Server | null = null;
  let teardownShims: (() => void) | null = null;

  const setEnv = (vars: Record<string, string | undefined>) => {
    for (const [k, v] of Object.entries(vars)) {
      if (!(k in envBackup)) envBackup[k] = process.env[k];
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  };

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "kh_direct_r2_ui_"));
    resetDirectUploadCompletionCache();
    setEnv({
      KEEDOHUB_PRIVATE_AUDIO_DIR: path.join(tmpDir, "private_audio"),
      KEEDOHUB_COVER_DIR: path.join(tmpDir, "covers"),
      KEEDOHUB_JSON_DB_PATH: path.join(tmpDir, "db.json"),
      KEEDOHUB_AUDIO_SIGNING_SECRET: "a_very_strong_test_signing_secret_minimum_32_chars_long",
      SESSION_SECRET: "another_very_strong_session_secret_minimum_32_chars_long",
      CAMPAIGN_MEDIA_SIGNING_SECRET: "campaign_media_signing_secret_minimum_32_chars_long_1234",
      KEEDOHUB_OBJECT_STORAGE_DRIVER: "r2",
      OBJECT_STORAGE_ENDPOINT: "https://acct999.r2.cloudflarestorage.com",
      OBJECT_STORAGE_BUCKET: "keedohub-artist-audio-private",
      OBJECT_STORAGE_ACCESS_KEY_ID: "r2-test-key-id",
      OBJECT_STORAGE_SECRET_ACCESS_KEY: "r2-test-secret-key",
      OBJECT_STORAGE_REGION: "auto",
      ALLOW_EPHEMERAL_JSON_FALLBACK: "true",
    });
  });

  afterEach(async () => {
    if (teardownShims) {
      teardownShims();
      teardownShims = null;
    }
    if (server) {
      await new Promise<void>((resolve) => server!.close(() => resolve()));
      server = null;
    }
    setObjectStorageFetchOverride(null);
    resetServerlessAppCache();
    resetActiveStore();
    for (const [k, v] of Object.entries(envBackup)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    for (const k of Object.keys(envBackup)) delete envBackup[k];
    if (tmpDir && fs.existsSync(tmpDir)) {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  async function bootTestEnv() {
    const r2 = createMockR2Cluster();
    setObjectStorageFetchOverride(r2.fetchMock);
    resetActiveStore();
    await db.initialize();

    const owner = db.createUser(`artist_${Date.now()}@keedohub.test`, "StrongPass!2026", "Lead Artist");
    const ownerSession = db.createSession(owner.id);
    const ws = db.createWorkspace(owner.id, "Goldfinch Audio", "artist");
    const release = db.createRelease(ws.id, {
      title: "Midnight Master",
      format: "single",
      releaseType: "single",
      status: "draft",
      coverUrl: VALID_COVER_PNG_DATA_URL,
    } as any);

    const apiCalls: Array<{ method: string; path: string }> = [];
    const app = createApiApp();
    server = http.createServer(app);
    await new Promise<void>((resolve) => server!.listen(0, "127.0.0.1", resolve));
    const { port } = server.address() as any;
    const base = `http://127.0.0.1:${port}`;

    teardownShims = installBrowserUploadShims({
      apiBaseUrl: base,
      r2,
      onApiRequest: (method, p) => apiCalls.push({ method, path: p }),
    });
    setStoredToken(ownerSession.token);

    return { r2, owner, ownerSession, ws, release, base, apiCalls };
  }

  it("1. Executes direct-to-R2 master audio upload for large files with progress stages & no Bearer leak", async () => {
    const { r2, ws, release, apiCalls } = await bootTestEnv();
    const wavBuf = createFakeWavBuffer(16384);
    const file = createFakeFile("master-lead.wav", wavBuf, "audio/wav");

    const stages: AudioUploadStage[] = [];
    const progressValues: number[] = [];

    const result = await api.releases.uploadMasterAudio(ws.id, release.id, file, {
      directUploadThresholdBytes: 1024, // force direct R2 path deterministically
      onStageChange: (st) => stages.push(st),
      onProgress: (pct) => progressValues.push(pct),
    });

    assert.ok(result.asset?.id);
    assert.equal(result.asset.metadata?.uploadMethod, "r2_presigned_direct");
    assert.equal(result.release.masterAudioAssetId, result.asset.id);
    assert.ok(apiCalls.some((c) => c.path.includes("/audio/presign")));
    assert.ok(apiCalls.some((c) => c.path.includes("/audio/complete")));
    assert.equal(r2.putCalls.length, 1);

    // Verify private audio access-token + stream 302 redirect works cleanly
    const streamAccess = await api.releases.getMasterAudioStreamUrl(ws.id, result.asset.id);
    assert.ok(streamAccess.streamUrl);

    // Crucial security rule: presigned PUT to R2 must NEVER forward KeedoHub Authorization Bearer token
    const putHeaders = r2.putCalls[0].headers;
    assert.equal(
      Object.keys(putHeaders).some((k) => k.toLowerCase() === "authorization"),
      false,
      "Direct R2 PUT must never send KeedoHub Bearer authorization header"
    );
    assert.equal(putHeaders["Content-Type"], "audio/wav");

    // Stage lifecycle reached completed, and 100% happened only after /complete
    assert.deepEqual(stages, ["validating", "presigning", "uploading", "completing", "completed"]);
    assert.equal(progressValues[progressValues.length - 1], 100);
  });

  it("2. Supports direct-to-R2 additional tracks and targeted track replacement with R2 cleanup", async () => {
    const { r2, ws, release } = await bootTestEnv();
    const wav1 = createFakeWavBuffer(8192);
    const wav2 = createFakeWavBuffer(10240);
    const wav2Remix = createFakeWavBuffer(12288);

    const up1 = await api.releases.uploadTrack(ws.id, release.id, createFakeFile("track-01.wav", wav1, "audio/wav"), {
      trackTitle: "Track One",
      directUploadThresholdBytes: 1024,
    });
    assert.equal(up1.release.tracks?.length, 1);
    assert.equal(up1.track.title, "Track One");

    const up2 = await api.releases.uploadTrack(ws.id, release.id, createFakeFile("track-02.wav", wav2, "audio/wav"), {
      trackTitle: "Track Two",
      directUploadThresholdBytes: 1024,
    });
    assert.equal(up2.release.tracks?.length, 2);
    const oldTrack2ObjKey = r2.putCalls[1].key;
    assert.equal(r2.objects.has(oldTrack2ObjKey), true);

    // Replace Track Two specifically
    const rep2 = await api.releases.uploadTrack(
      ws.id,
      release.id,
      createFakeFile("track-02-v2.wav", wav2Remix, "audio/wav"),
      {
        trackId: up2.track.id,
        trackTitle: "Track Two Final",
        directUploadThresholdBytes: 1024,
      }
    );
    assert.equal(rep2.release.tracks?.length, 2, "Replacing trackId must not add a third track");
    assert.equal(rep2.track.id, up2.track.id);
    assert.equal(rep2.release.tracks![0].title, "Track One");
    assert.equal(r2.objects.has(oldTrack2ObjKey), false, "Superseded track audio must be deleted from R2");
    assert.equal(r2.objects.has(r2.putCalls[2].key), true);
  });

  it("3. Creates release with large audio tracks via directUpload without exceeding JSON body cap", async () => {
    const { r2, ws, apiCalls } = await bootTestEnv();
    const track1 = createFakeFile("anthem.wav", createFakeWavBuffer(12000), "audio/wav");
    const track2 = createFakeFile("reprise.wav", createFakeWavBuffer(9000), "audio/wav");
    const stages: AudioUploadStage[] = [];
    const progressMarks: number[] = [];

    const created = await api.releases.createWithAssets(
      ws.id,
      {
        title: "Aurora Direct Release",
        artistName: "Lead Artist",
        releaseType: "EP",
        releaseDate: "2026-08-15",
        genre: "Alternative",
        primaryGenre: "Alternative",
        autoSeedStarterWorkflow: true,
        coverArtwork: {
          mode: "upload",
          fileName: "cover.png",
          dataUrl: VALID_COVER_PNG_DATA_URL,
        },
        masterAudioTracks: [
          { fileName: track1.name, mimeType: "audio/wav", file: track1, trackTitle: "Anthem", trackNumber: 1 },
          { fileName: track2.name, mimeType: "audio/wav", file: track2, trackTitle: "Reprise", trackNumber: 2 },
        ],
      },
      {
        binaryThresholdBytes: 1024,
        onStageChange: (st) => stages.push(st),
        onProgress: (p) => progressMarks.push(p),
      }
    );

    assert.equal(created.release.title, "Aurora Direct Release");
    assert.equal(created.release.status, "in_production", "Release must finalize into in_production once all tracks finish");
    assert.equal(created.tracks.length, 2);
    assert.equal(r2.clientDirectPutUrls.length, 2);
    assert.equal(apiCalls.filter((c) => c.path.includes("/audio/presign")).length, 2);
    assert.equal(apiCalls.filter((c) => c.path.includes("/audio/complete")).length, 2);
    assert.equal(stages[stages.length - 1], "completed");
    assert.equal(progressMarks[progressMarks.length - 1], 100);
    // Starter workflow seeded once release finalized
    assert.ok(db.getMilestones(ws.id, undefined, created.release.id).length > 0);
  });

  it("4. Rolls back draft release cleanly when R2 upload or /complete fails during createWithAssets", async () => {
    const { r2, ws } = await bootTestEnv();
    const beforeCount = db.getReleases(ws.id).length;

    r2.setFailPut((key) => (/\.wav$/i.test(key) ? { status: 500, body: "R2 outage" } : null));
    const bigWav = createFakeWavBuffer(12000);

    await assert.rejects(
      () =>
        api.releases.createWithAssets(
          ws.id,
          {
            title: "Should Roll Back Release",
            artistName: "Lead Artist",
            releaseType: "Single",
            releaseDate: "2026-09-01",
            genre: "Pop",
            coverArtwork: { mode: "upload", fileName: "cover.png", dataUrl: VALID_COVER_PNG_DATA_URL },
            masterAudioTracks: [
              {
                fileName: "broken.wav",
                mimeType: "audio/wav",
                file: createFakeFile("broken.wav", bigWav, "audio/wav"),
                trackNumber: 1,
              },
            ],
          },
          { binaryThresholdBytes: 1024 }
        ),
      /Direct storage upload failed/i
    );

    assert.equal(db.getReleases(ws.id).length, beforeCount, "Draft release must be rolled back on failed track upload");
  });

  it("5. Rejects invalid client file extensions and spoofed server audio signatures with R2 cleanup", async () => {
    const { r2, ws, release, apiCalls } = await bootTestEnv();

    // Client blocks invalid extension before hitting /presign
    const badFile = createFakeFile("malware.exe", Buffer.from("MZ9090"), "application/octet-stream");
    await assert.rejects(
      () => api.releases.uploadTrack(ws.id, release.id, badFile),
      /Unsupported format/i
    );
    assert.equal(apiCalls.filter((c) => c.path.includes("/audio/presign")).length, 0);

    // Disguised PNG bytes with .wav extension fails server verification and cleans R2
    const fakePngAudio = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(4096)]);
    await assert.rejects(
      () =>
        api.releases.uploadTrack(ws.id, release.id, createFakeFile("disguised.wav", fakePngAudio, "audio/wav"), {
          directUploadThresholdBytes: 1024,
        }),
      (err: any) => err?.code === "INVALID_AUDIO_SIGNATURE" || /valid WAV/i.test(err?.message || "")
    );
    assert.equal(r2.objects.size, 0, "Rejected spoofed object must be deleted from R2");
  });

  it("6. Rejects files exceeding size limit cleanly on both client and server", async () => {
    const { r2, ws, release, apiCalls } = await bootTestEnv();

    // Client blocks > 50 MB without calling /presign
    const hugeSpyFile = createFakeFile("too-huge.wav", createFakeWavBuffer(128), "audio/wav", 52 * 1024 * 1024);
    assert.ok(validateAudioFileForUpload(hugeSpyFile));
    await assert.rejects(
      () => api.releases.uploadMasterAudio(ws.id, release.id, hugeSpyFile),
      /50 MB single-file upload limit/i
    );
    assert.equal(apiCalls.filter((c) => c.path.includes("/audio/presign")).length, 0);

    // Server rejects if actual uploaded size in R2 exceeds signed maxBytes (tampered upload)
    const realWav = createFakeWavBuffer(25000);
    const tamperedFile = createFakeFile("tampered.wav", realWav, "audio/wav", 5000); // claims 5 KB in /presign, uploads 25 KB
    // Test /presign directly against 5120 maxBytes? Check standard limit by temporarily overriding platform max or using presign contract
    const smallLimitSettings = db.getPlatformSettings();
    const prevMax = smallLimitSettings.maxUploadSizeMb;
    db.updatePlatformSettings({ maxUploadSizeMb: 0.01 } as any); // ~10.2 KB
    try {
      await assert.rejects(
        () =>
          api.releases.uploadMasterAudio(ws.id, release.id, createFakeFile("overcap.wav", realWav, "audio/wav", 2000), {
            directUploadThresholdBytes: 1024,
          }),
        (err: any) => err?.code === "UPLOAD_SIZE_LIMIT_EXCEEDED" || /limit/i.test(err?.message || "")
      );
      assert.equal(r2.objects.size, 0, "Oversized R2 upload must be cleaned up");
    } finally {
      db.updatePlatformSettings({ maxUploadSizeMb: prevMax } as any);
    }
  });

  it("7. Handles expired presigned URLs cleanly before PUT, on R2 403 ExpiredToken, and on server 410", async () => {
    const { r2, ws, release, base, ownerSession } = await bootTestEnv();
    const wavBuf = createFakeWavBuffer(8192);
    const file = createFakeFile("expiring.wav", wavBuf, "audio/wav");

    assert.equal(isPresignExpired(new Date(Date.now() - 1000).toISOString()), true);
    assert.equal(isPresignExpired(new Date(Date.now() + 60000).toISOString()), false);

    // Pre-flight expiration blocks PUT immediately
    await assert.rejects(
      () =>
        uploadBinaryViaXhrPut({
          url: "https://acct999.r2.cloudflarestorage.com/keedohub-artist-audio-private/x",
          headers: { "Content-Type": "audio/wav" },
          file,
          expiresAt: new Date(Date.now() - 5000).toISOString(),
        }),
      (err: any) => err?.code === "UPLOAD_EXPIRED" && err?.retryable === true
    );

    // R2 403 ExpiredToken parses cleanly
    const parsedExpired = parseR2PutFailure(403, "<Error><Code>ExpiredToken</Code><Message>Request has expired</Message></Error>");
    assert.equal(parsedExpired.code, "UPLOAD_EXPIRED");
    assert.equal(parsedExpired.retryable, true);

    // Server /audio/complete returns 410 UPLOAD_EXPIRED and cleans up R2 object
    const presignRes = await fetch(`${base}/api/workspaces/${ws.id}/releases/${release.id}/audio/presign`, {
      method: "POST",
      headers: { Authorization: `Bearer ${ownerSession.token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ fileName: "late.wav", contentType: "audio/wav", fileSizeBytes: wavBuf.length }),
    });
    const presign = await presignRes.json();
    const pending = db.getPendingAudioUpload(presign.uploadId, ws.id)!;
    pending.expiresAt = new Date(Date.now() - 1000).toISOString();
    r2.objects.set(pending.objectKey, { body: wavBuf, contentType: "audio/wav", receivedHeaders: {} });

    const lateComplete = await fetch(`${base}/api/workspaces/${ws.id}/releases/${release.id}/audio/complete`, {
      method: "POST",
      headers: { Authorization: `Bearer ${ownerSession.token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ uploadId: presign.uploadId }),
    });
    assert.equal(lateComplete.status, 410);
    assert.equal((await lateComplete.json()).code, "UPLOAD_EXPIRED");
    assert.equal(r2.objects.has(pending.objectKey), false);
  });

  it("8. Handles failed R2 PUT upload without calling /audio/complete and allows clean retry", async () => {
    const { r2, ws, release, apiCalls } = await bootTestEnv();
    const file = createFakeFile("retry-master.wav", createFakeWavBuffer(12000), "audio/wav");

    r2.setFailPut(() => ({ status: 500, body: "Upstream R2 error" }));
    await assert.rejects(
      () =>
        api.releases.uploadMasterAudio(ws.id, release.id, file, {
          directUploadThresholdBytes: 1024,
        }),
      /Direct storage upload failed/i
    );
    assert.equal(apiCalls.filter((c) => c.path.includes("/audio/complete")).length, 0, "Failed PUT must never invoke /complete");
    assert.equal(db.getReleases(ws.id).find((r) => r.id === release.id)?.masterAudioAssetId, undefined);

    // Retry succeeds cleanly with fresh presign + completion
    r2.setFailPut(null);
    const retryRes = await api.releases.uploadMasterAudio(ws.id, release.id, file, {
      directUploadThresholdBytes: 1024,
    });
    assert.ok(retryRes.asset.id);
    assert.equal(db.getReleases(ws.id).find((r) => r.id === release.id)?.masterAudioAssetId, retryRes.asset.id);
  });

  it("9. Fails cleanly when /audio/complete reports missing R2 object or rejects", async () => {
    const { ws, release } = await bootTestEnv();
    const file = createFakeFile("missing-obj.wav", createFakeWavBuffer(9000), "audio/wav");

    await assert.rejects(
      () =>
        runDirectR2AudioUpload({
          workspaceId: ws.id,
          releaseId: release.id,
          file,
          presign: (wsId, relId, body) => api.releases.presignAudio(wsId, relId, body),
          complete: (wsId, relId, body) => api.releases.completeAudio(wsId, relId, body),
          putBinary: async () => undefined, // pretends PUT succeeded without actually storing R2 object
        }),
      (err: any) => err?.code === "UPLOAD_OBJECT_MISSING"
    );
    assert.equal(db.getReleases(ws.id).find((r) => r.id === release.id)?.masterAudioAssetId, undefined);
  });

  it("10. Prevents duplicate completions via server 409 idempotency check and client uploadId coalescing", async () => {
    const { ws, release, base, ownerSession, apiCalls } = await bootTestEnv();
    const file = createFakeWavBuffer(9000);
    const wavFile = createFakeFile("coalesce.wav", file, "audio/wav");

    // Client coalesces rapid duplicate /complete invocations for the same uploadId
    const presignRes = await api.releases.presignAudio(ws.id, release.id, {
      fileName: wavFile.name,
      contentType: "audio/wav",
      fileSizeBytes: wavFile.size,
      mode: "master",
    });
    await uploadBinaryViaXhrPut({
      url: presignRes.uploadUrl,
      headers: presignRes.headers,
      file: wavFile,
      expiresAt: presignRes.expiresAt,
    });

    // Direct double POST to /audio/complete sequentially returns 201 then 409 UPLOAD_ALREADY_COMPLETED
    const first = await fetch(`${base}/api/workspaces/${ws.id}/releases/${release.id}/audio/complete`, {
      method: "POST",
      headers: { Authorization: `Bearer ${ownerSession.token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ uploadId: presignRes.uploadId }),
    });
    assert.equal(first.status, 201);

    const dup = await fetch(`${base}/api/workspaces/${ws.id}/releases/${release.id}/audio/complete`, {
      method: "POST",
      headers: { Authorization: `Bearer ${ownerSession.token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ uploadId: presignRes.uploadId }),
    });
    assert.equal(dup.status, 409);
    assert.equal((await dup.json()).code, "UPLOAD_ALREADY_COMPLETED");

    // Client runDirectR2AudioUpload dedupes repeat completions of same uploadId in memory
    resetDirectUploadCompletionCache();
    let completeHitCount = 0;
    const sharedPresign = await api.releases.presignAudio(ws.id, release.id, {
      fileName: "shared.wav",
      contentType: "audio/wav",
      fileSizeBytes: wavFile.size,
      mode: "master",
    });
    const opts = {
      workspaceId: ws.id,
      releaseId: release.id,
      file: wavFile,
      presign: async () => sharedPresign,
      complete: async (wId: string, rId: string, body: { uploadId: string }) => {
        completeHitCount++;
        return api.releases.completeAudio(wId, rId, body);
      },
      putBinary: async (p: any) => uploadBinaryViaXhrPut(p),
    };
    const [r1, r2Result] = await Promise.all([runDirectR2AudioUpload(opts), runDirectR2AudioUpload(opts)]);
    assert.equal(completeHitCount, 1, "In-memory cache must coalesce duplicate /complete calls for the same uploadId");
    assert.equal(r1.asset.id, r2Result.asset.id);
    assert.ok(apiCalls.length > 0);
  });

  it("11. Enforces release ownership, role restrictions (viewer & support), and initiator matching", async () => {
    const { ws, release, base, ownerSession } = await bootTestEnv();
    const outsider = db.createUser(`outsider_${Date.now()}@keedohub.test`, "StrongPass!2026", "Outsider");
    const outsiderSession = db.createSession(outsider.id);

    const viewer = db.createUser(`viewer_${Date.now()}@keedohub.test`, "StrongPass!2026", "Viewer");
    const viewerSession = db.createSession(viewer.id);
    db.addWorkspaceMember(ws.id, viewer.id, "viewer", "approved");

    const support = db.createUser(`support_${Date.now()}@keedohub.test`, "StrongPass!2026", "Support Staff");
    support.systemRole = "support";
    const supportSession = db.createSession(support.id);

    const adminEditor = db.createUser(`editor_${Date.now()}@keedohub.test`, "StrongPass!2026", "Workspace Admin");
    const adminEditorSession = db.createSession(adminEditor.id);
    db.addWorkspaceMember(ws.id, adminEditor.id, "admin", "approved");

    for (const badSession of [outsiderSession, viewerSession, supportSession]) {
      const res = await fetch(`${base}/api/workspaces/${ws.id}/releases/${release.id}/audio/presign`, {
        method: "POST",
        headers: { Authorization: `Bearer ${badSession.token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ fileName: "unauth.wav", contentType: "audio/wav", fileSizeBytes: 8192 }),
      });
      assert.equal(res.status, 403);
    }

    // Owner starts presign, second member in workspace cannot finalize owner's uploadId
    const pRes = await fetch(`${base}/api/workspaces/${ws.id}/releases/${release.id}/audio/presign`, {
      method: "POST",
      headers: { Authorization: `Bearer ${ownerSession.token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ fileName: "owner.wav", contentType: "audio/wav", fileSizeBytes: 8192 }),
    });
    assert.equal(pRes.status, 201);
    const presign = await pRes.json();

    const hijackRes = await fetch(`${base}/api/workspaces/${ws.id}/releases/${release.id}/audio/complete`, {
      method: "POST",
      headers: { Authorization: `Bearer ${adminEditorSession.token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ uploadId: presign.uploadId }),
    });
    assert.equal(hijackRes.status, 403);
  });

  it("12. Preserves existing small-file upload path without calling /presign when under threshold", async () => {
    const { ws, release, apiCalls, r2 } = await bootTestEnv();
    const smallWav = createFakeWavBuffer(2048);
    assert.equal(shouldUseDirectR2AudioUpload(smallWav.length), false);
    assert.equal(
      shouldUseDirectR2ForCreateRelease({
        audioFiles: [{ size: smallWav.length }],
        coverSizeBytes: 256,
      }),
      false
    );
    assert.equal(shouldUseDirectR2AudioUpload(DIRECT_AUDIO_UPLOAD_THRESHOLD_BYTES + 1), true);

    const res = await api.releases.uploadMasterAudio(ws.id, release.id, createFakeFile("small.wav", smallWav, "audio/wav"));
    assert.ok(res.asset?.id);
    assert.equal(apiCalls.filter((c) => c.path.includes("/audio/presign")).length, 0);
    assert.equal(r2.clientDirectPutUrls.length, 0, "Small-file server upload path should not execute client direct R2 PUT");

    const createSmall = await api.releases.createWithAssets(ws.id, {
      title: "Small Atomic Release",
      artistName: "Lead Artist",
      releaseType: "Single",
      releaseDate: "2026-10-01",
      genre: "Soul",
      coverArtwork: { mode: "upload", fileName: "c.png", dataUrl: VALID_COVER_PNG_DATA_URL },
      masterAudioTracks: [
        {
          fileName: "small-track.wav",
          mimeType: "audio/wav",
          file: createFakeFile("small-track.wav", smallWav, "audio/wav"),
          trackTitle: "Small Track",
          trackNumber: 1,
        },
      ],
    });
    assert.equal(createSmall.release.status, "in_production");
    assert.equal(apiCalls.filter((c) => c.path.includes("/audio/presign")).length, 0);
    assert.equal(r2.clientDirectPutUrls.length, 0);
  });

  it("13. Never references private R2 secrets or credentials in client src/ code", () => {
    const walk = (dir: string): string[] => {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      const files: string[] = [];
      for (const e of entries) {
        const full = path.join(dir, e.name);
        if (e.isDirectory()) files.push(...walk(full));
        else if (/\.(ts|tsx|js|jsx)$/.test(e.name)) files.push(full);
      }
      return files;
    };

    const clientFiles = walk(path.resolve("src"));
    for (const file of clientFiles) {
      const content = fs.readFileSync(file, "utf8");
      assert.equal(
        /OBJECT_STORAGE_ACCESS_KEY_ID|OBJECT_STORAGE_SECRET_ACCESS_KEY|r2-test-secret/i.test(content),
        false,
        `Client file ${file} must never reference R2 secret credentials`
      );
    }
  });
});
