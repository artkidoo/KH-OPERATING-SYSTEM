import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";

import { createApiApp } from "../server/app";
import { db } from "../server/db";
import { resetActiveStore } from "../server/db/persistence";
import { resetServerlessAppCache } from "../server/serverless";
import {
  buildSafeGenerationConfig,
  DEFAULT_GEMINI_REASONING_MODEL,
  DEFAULT_GEMINI_TEXT_MODEL,
  executeWithTimeoutAndRetry,
  getGeminiReasoningModel,
  getGeminiTextModel,
} from "../server/ai/geminiClient";
import { setArtworkProviderForTesting } from "../server/ai/illustratedArtworkEngine";
import { setBriefGeneratorForTesting } from "../server/ai/creativeIntelligenceRoutes";
import {
  deletePrivateArtworkFileDurable,
  PRIVATE_ARTWORK_R2_PREFIX,
  readPrivateArtworkBufferDurable,
  resolvePrivateArtworkPath,
  storePrivateArtworkBufferDurable,
} from "../server/audio/artworkStudioStorage";
import { setObjectStorageFetchOverride } from "../server/audio/objectStorageClient";

import zlib from "node:zlib";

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
      raw[base + 1 + x * 3] = 20;
      raw[base + 2 + x * 3] = 22;
      raw[base + 3 + x * 3] = 26;
    }
  }
  const idat = zlib.deflateSync(raw);
  return Buffer.concat([sig, pngChunk("IHDR", ihdr), pngChunk("IDAT", idat), pngChunk("IEND", Buffer.alloc(0))]);
}

const MINIMAL_PNG_BUF = createValidPngBuffer(256, 256);
const MINIMAL_PNG_DATA_URL = `data:image/png;base64,${MINIMAL_PNG_BUF.toString("base64")}`;
const SVG_DATA_URL = `data:image/svg+xml;base64,${Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'></svg>").toString("base64")}`;

function startServer(app: any): Promise<{ server: http.Server; baseUrl: string }> {
  return new Promise((resolve) => {
    const server = http.createServer(app);
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address() as { port: number };
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

function stopServer(server: http.Server): Promise<void> {
  return new Promise((resolve) => server.close(() => resolve()));
}

async function apiJson(
  baseUrl: string,
  urlPath: string,
  opts: { method?: string; token?: string; body?: any } = {}
) {
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method: opts.method || "GET",
    headers: {
      ...(opts.body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}),
    },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const text = await res.text();
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text };
  }
  return { status: res.status, json, headers: res.headers };
}

async function signupArtist(baseUrl: string, email: string, name: string) {
  const res = await apiJson(baseUrl, "/api/auth/signup", {
    method: "POST",
    body: {
      email,
      password: "StrongArtistPassword#2026!",
      fullName: name,
    },
  });
  assert.equal(res.status, 201, `Expected 201 signup for ${email}, got ${res.status}: ${JSON.stringify(res.json)}`);
  return {
    token: res.json.token as string,
    workspaceId: (res.json.workspaces?.[0]?.id || res.json.activeWorkspace?.id) as string,
    userId: res.json.user?.id as string,
  };
}

async function loginAdmin(baseUrl: string, email: string, password: string) {
  const res = await apiJson(baseUrl, "/api/auth/login", {
    method: "POST",
    body: { email, password },
  });
  assert.equal(res.status, 200, `Admin login failed: ${res.status}`);
  return res.json.token as string;
}

describe("Phase 4 — Creative Intelligence Infrastructure & Music Cover Art Brain", () => {
  const savedEnv = { ...process.env };
  const ADMIN_EMAIL = "owner-p4@keedohub.test";
  const ADMIN_PASSWORD = "SuperStrong#AdminPassword2026!";

  let tempDir: string;
  let artworkDir: string;
  let server: http.Server;
  let baseUrl: string;
  const r2Objects = new Map<string, { buffer: Buffer; contentType: string }>();

  beforeEach(async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "kh-p4-db-"));
    artworkDir = fs.mkdtempSync(path.join(os.tmpdir(), "kh-p4-art-"));
    r2Objects.clear();

    delete process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_TEXT_MODEL;
    delete process.env.GEMINI_REASONING_MODEL;
    delete process.env.GEMINI_IMAGE_MODEL;

    process.env.NODE_ENV = "test";
    process.env.DB_ENGINE = "json";
    process.env.ALLOW_EPHEMERAL_JSON_FALLBACK = "true";
    process.env.KEEDOHUB_JSON_DB_DIR = tempDir;
    process.env.KEEDOHUB_JSON_DB_PATH = path.join(tempDir, "keedohub_db.json");
    process.env.KEEDOHUB_ARTWORK_STUDIO_DIR = artworkDir;
    process.env.ADMIN_BOOTSTRAP_EMAIL = ADMIN_EMAIL;
    process.env.ADMIN_BOOTSTRAP_PASSWORD = ADMIN_PASSWORD;
    process.env.ADMIN_BOOTSTRAP_NAME = "KeedoHub Owner";

    // Configure mocked Cloudflare R2 storage
    process.env.KEEDOHUB_OBJECT_STORAGE_DRIVER = "s3_compatible";
    process.env.OBJECT_STORAGE_ENDPOINT = "https://acct123.r2.cloudflarestorage.com";
    process.env.OBJECT_STORAGE_BUCKET = "keedohub-private-test";
    process.env.OBJECT_STORAGE_ACCESS_KEY_ID = "test-access-key";
    process.env.OBJECT_STORAGE_SECRET_ACCESS_KEY = "test-secret-key";
    process.env.OBJECT_STORAGE_REGION = "auto";

    setObjectStorageFetchOverride(async (input, init) => {
      const url = new URL(String(input));
      const method = (init?.method || "GET").toUpperCase();
      const parts = url.pathname.split("/").filter(Boolean);
      const objectKey = decodeURIComponent(parts.slice(1).join("/"));

      if (method === "PUT") {
        const body = init?.body ? Buffer.from(init.body as Uint8Array) : Buffer.alloc(0);
        const ct = String((init?.headers as any)?.["Content-Type"] || "application/octet-stream");
        r2Objects.set(objectKey, { buffer: body, contentType: ct });
        return new Response(null, { status: 200, headers: { etag: `"${crypto.createHash("md5").update(body).digest("hex")}"` } });
      }
      if (method === "GET") {
        const found = r2Objects.get(objectKey);
        if (!found) return new Response("Not Found", { status: 404 });
        return new Response(new Uint8Array(found.buffer), {
          status: 200,
          headers: { "content-type": found.contentType, "content-length": String(found.buffer.length) },
        });
      }
      if (method === "DELETE") {
        r2Objects.delete(objectKey);
        return new Response(null, { status: 204 });
      }
      return new Response("Method Not Allowed", { status: 405 });
    });

    setArtworkProviderForTesting(null);
    setBriefGeneratorForTesting(null);
    resetServerlessAppCache();
    resetActiveStore();
    await db.reloadFromActiveStore();
    const started = await startServer(createApiApp());
    server = started.server;
    baseUrl = started.baseUrl;
  });

  afterEach(async () => {
    setArtworkProviderForTesting(null);
    setBriefGeneratorForTesting(null);
    setObjectStorageFetchOverride(null);
    await stopServer(server);
    resetServerlessAppCache();
    resetActiveStore();
    for (const key of Object.keys(process.env)) {
      if (!(key in savedEnv)) delete process.env[key];
    }
    Object.assign(process.env, savedEnv);
    fs.rmSync(tempDir, { recursive: true, force: true });
    fs.rmSync(artworkDir, { recursive: true, force: true });
  });

  it("1. Centralized model configuration strips unsupported params and retries only transient errors", async () => {
    assert.equal(getGeminiTextModel(), DEFAULT_GEMINI_TEXT_MODEL);
    assert.equal(getGeminiTextModel(), "gemini-helium");
    assert.equal(getGeminiReasoningModel(), DEFAULT_GEMINI_REASONING_MODEL);
    assert.equal(getGeminiReasoningModel(), "gemini-4-neon");

    const sanitizedHelium = buildSafeGenerationConfig("gemini-helium", {
      temperature: 0.8,
      topP: 0.9,
      top_p: 0.9,
      topK: 40,
      top_k: 40,
      responseMimeType: "application/json",
    });
    assert.equal("temperature" in (sanitizedHelium || {}), false);
    assert.equal("topP" in (sanitizedHelium || {}), false);
    assert.equal("top_p" in (sanitizedHelium || {}), false);
    assert.equal("topK" in (sanitizedHelium || {}), false);
    assert.equal("top_k" in (sanitizedHelium || {}), false);
    assert.equal(sanitizedHelium?.responseMimeType, "application/json");

    // Transient 503 retries and succeeds
    let calls = 0;
    const retryRes = await executeWithTimeoutAndRetry(
      async () => {
        calls++;
        if (calls === 1) throw Object.assign(new Error("temporarily unavailable"), { status: 503 });
        return "ok";
      },
      { maxRetries: 2, baseDelayMs: 10, timeoutMs: 500 }
    );
    assert.equal(retryRes.result, "ok");
    assert.equal(retryRes.attempts, 2);

    // Non-retryable 400 / 404 / 429 quota fail immediately without retry
    let badCalls = 0;
    await assert.rejects(async () => {
      await executeWithTimeoutAndRetry(
        async () => {
          badCalls++;
          throw Object.assign(new Error("bad request"), { status: 400 });
        },
        { maxRetries: 3, baseDelayMs: 10, timeoutMs: 500 }
      );
    });
    assert.equal(badCalls, 1);

    let quotaCalls = 0;
    await assert.rejects(async () => {
      await executeWithTimeoutAndRetry(
        async () => {
          quotaCalls++;
          throw Object.assign(new Error("RESOURCE_EXHAUSTED quota exceeded"), { status: 429 });
        },
        { maxRetries: 3, baseDelayMs: 10, timeoutMs: 500 }
      );
    });
    assert.equal(quotaCalls, 1);
  });

  it("2. Durable private artwork storage writes to R2 under private prefix and rejects path traversal", async () => {
    assert.equal(resolvePrivateArtworkPath("../secret.png"), null);
    assert.equal(resolvePrivateArtworkPath("foo/bar.png"), null);
    assert.equal(resolvePrivateArtworkPath("evil.svg"), null);

    const saved = await storePrivateArtworkBufferDurable({
      workspaceId: "ws_test_1",
      projectId: "proj_1",
      kind: "rev",
      ext: ".png",
      buffer: MINIMAL_PNG_BUF,
      contentType: "image/png",
    });
    assert.equal(saved.driver, "s3_compatible");
    assert.ok(saved.objectKey?.startsWith(PRIVATE_ARTWORK_R2_PREFIX));
    assert.ok(r2Objects.has(saved.objectKey!));

    const loaded = await readPrivateArtworkBufferDurable(saved.storageKey);
    assert.ok(loaded);
    assert.equal(loaded!.equals(MINIMAL_PNG_BUF), true);

    const deleted = await deletePrivateArtworkFileDurable(saved.storageKey);
    assert.equal(deleted, true);
    assert.equal(r2Objects.has(saved.objectKey!), false);
  });

  it("3. Catalog maps strictly to the 5 canonical destinations, never leaks secrets, and protects admin routes", async () => {
    const unauthCatalog = await apiJson(baseUrl, "/api/ai/intelligence/catalog");
    assert.equal(unauthCatalog.status, 401);

    const artist = await signupArtist(baseUrl, "cat-artist@keedohub.test", "Nova");
    const catRes = await apiJson(baseUrl, "/api/ai/intelligence/catalog", { token: artist.token });
    assert.equal(catRes.status, 200);
    assert.equal(catRes.json.products.length, 10);
    const allowed = new Set(["home", "creative-department", "my-work", "artist-dna", "membership"]);
    for (const p of catRes.json.products) {
      assert.ok(allowed.has(p.destination), `Unexpected destination: ${p.destination}`);
    }
    const rawCatalog = JSON.stringify(catRes.json);
    assert.equal(rawCatalog.includes("test-secret-key"), false);
    assert.equal(rawCatalog.includes("GEMINI_API_KEY"), false);

    // Non-admin blocked from admin AI routes
    const nonAdminOverview = await apiJson(baseUrl, "/api/admin/ai-intelligence/overview", {
      token: artist.token,
    });
    assert.equal(nonAdminOverview.status, 403);

    // Legacy artist-artwork route stays admin-only (existing contract preserved)
    const legacyRes = await apiJson(
      baseUrl,
      `/api/workspaces/${artist.workspaceId}/artist-artwork/projects`,
      { token: artist.token }
    );
    assert.equal(legacyRes.status, 403);
    assert.equal(legacyRes.json.code, "ARTWORK_STUDIO_ADMIN_ONLY");
  });

  it("4. Blocks artist direct generation (403) and enforces Admin confirmation gate, likeness consent, SVG blocking, support RBAC, and honest unconfigured errors without charging quota", async () => {
    const artist = await signupArtist(baseUrl, "guard-artist@keedohub.test", "Sola");
    const adminToken = await loginAdmin(baseUrl, ADMIN_EMAIL, ADMIN_PASSWORD);

    // Create a support user via signup + systemRole assignment + re-login to ensure support cannot perform Admin creative production
    const supportSignup = await apiJson(baseUrl, "/api/auth/signup", {
      method: "POST",
      body: { email: "support-login-p4@keedohub.test", password: "StrongPassword#2026!", fullName: "Support Two" },
    });
    assert.equal(supportSignup.status, 201);
    db.updateUserSystemRole(supportSignup.json.user.id, "support");
    const supportToken = await loginAdmin(baseUrl, "support-login-p4@keedohub.test", "StrongPassword#2026!");

    let providerCalls = 0;
    setArtworkProviderForTesting({
      id: "mock_image",
      label: "Mock Image",
      getCapabilities: () => ({
        providerId: "mock_image",
        providerLabel: "Mock Image",
        configured: true,
        model: "gemini-3.1-flash-lite-image",
        supportsTextToImage: true,
        supportsReferenceImages: true,
        supportsTrueImageToImageEdit: false,
        supportsInpainting: false,
        supportsMaskEditing: false,
        regenerationBehavior: "regeneration_with_reference",
        maxReferenceImages: 3,
        supportedAspectRatios: ["1:1", "4:5", "16:9", "9:16"],
        nativeOutputResolutionLabel: "1024",
        masterExportResolutionLabel: "3000",
        timeoutMs: 10000,
        honestNotice: "Mock",
      }),
      generate: async () => {
        providerCalls++;
        return {
          ok: false,
          configured: false,
          code: "PROVIDER_UNCONFIGURED",
          error: "GEMINI_API_KEY is not configured on the server.",
        };
      },
    });

    // Artist direct generation endpoints are strictly blocked
    const artistBriefBlock = await apiJson(
      baseUrl,
      `/api/workspaces/${artist.workspaceId}/intelligence/cover-art-brain/brief`,
      {
        method: "POST",
        token: artist.token,
        body: { releaseTitle: "Echoes", moodOrTheme: "Nocturnal" },
      }
    );
    assert.equal(artistBriefBlock.status, 403);
    assert.equal(artistBriefBlock.json.code, "ADMIN_ONLY_CREATIVE_PRODUCTION");

    const artistConceptBlock = await apiJson(
      baseUrl,
      `/api/workspaces/${artist.workspaceId}/intelligence/cover-art-brain/generate-concept`,
      {
        method: "POST",
        token: artist.token,
        body: { releaseTitle: "Echoes", prompt: "Editorial obsidian cover", confirmCreditUsage: true },
      }
    );
    assert.equal(artistConceptBlock.status, 403);
    assert.equal(artistConceptBlock.json.code, "ADMIN_ONLY_CREATIVE_PRODUCTION");

    // Support role cannot trigger Admin creative production
    const supportBlock = await apiJson(
      baseUrl,
      `/api/admin/ai-intelligence/workspaces/${artist.workspaceId}/cover-art-brain/generate-concept`,
      {
        method: "POST",
        token: supportToken,
        body: { releaseTitle: "Echoes", prompt: "Editorial obsidian cover", confirmCreditUsage: true },
      }
    );
    assert.equal(supportBlock.status, 403);

    // Artist creative request validates SVG & likeness consent
    const artistSvgReq = await apiJson(
      baseUrl,
      `/api/workspaces/${artist.workspaceId}/intelligence/cover-art-brain/request`,
      {
        method: "POST",
        token: artist.token,
        body: {
          releaseTitle: "Echoes",
          prompt: "Editorial portrait",
          referenceImageDataUrl: SVG_DATA_URL,
        },
      }
    );
    assert.equal(artistSvgReq.status, 400);
    assert.equal(artistSvgReq.json.code, "INVALID_REFERENCE_IMAGE");

    const artistConsentReq = await apiJson(
      baseUrl,
      `/api/workspaces/${artist.workspaceId}/intelligence/cover-art-brain/request`,
      {
        method: "POST",
        token: artist.token,
        body: {
          releaseTitle: "Echoes",
          prompt: "Editorial portrait",
          referenceImageDataUrl: MINIMAL_PNG_DATA_URL,
          useLikenessReference: true,
          likenessConsentGranted: false,
        },
      }
    );
    assert.equal(artistConsentReq.status, 400);
    assert.equal(artistConsentReq.json.code, "LIKENESS_CONSENT_REQUIRED");

    // Missing explicit confirmation on Admin generation blocks BEFORE calling provider
    const noConfirm = await apiJson(
      baseUrl,
      `/api/admin/ai-intelligence/workspaces/${artist.workspaceId}/cover-art-brain/generate-concept`,
      {
        method: "POST",
        token: adminToken,
        body: { releaseTitle: "Echoes", prompt: "Editorial obsidian cover" },
      }
    );
    assert.equal(noConfirm.status, 400);
    assert.equal(noConfirm.json.code, "CONFIRMATION_REQUIRED");
    assert.equal(providerCalls, 0);

    // Likeness reference without consent is blocked
    const noConsent = await apiJson(
      baseUrl,
      `/api/admin/ai-intelligence/workspaces/${artist.workspaceId}/cover-art-brain/generate-concept`,
      {
        method: "POST",
        token: adminToken,
        body: {
          releaseTitle: "Echoes",
          prompt: "Portrait in signal red light",
          confirmCreditUsage: true,
          referenceImageDataUrl: MINIMAL_PNG_DATA_URL,
          useLikenessReference: true,
          likenessConsentGranted: false,
        },
      }
    );
    assert.equal(noConsent.status, 400);
    assert.equal(noConsent.json.code, "LIKENESS_CONSENT_REQUIRED");
    assert.equal(providerCalls, 0);

    // SVG reference upload is rejected
    const svgRef = await apiJson(
      baseUrl,
      `/api/admin/ai-intelligence/workspaces/${artist.workspaceId}/cover-art-brain/generate-concept`,
      {
        method: "POST",
        token: adminToken,
        body: {
          releaseTitle: "Echoes",
          prompt: "Editorial portrait",
          confirmCreditUsage: true,
          referenceImageDataUrl: SVG_DATA_URL,
        },
      }
    );
    assert.equal(svgRef.status, 400);
    assert.equal(svgRef.json.code, "INVALID_REFERENCE_IMAGE");
    assert.equal(providerCalls, 0);

    // Unconfigured provider returns 503 honestly and does NOT deduct quota
    const unconfRes = await apiJson(
      baseUrl,
      `/api/admin/ai-intelligence/workspaces/${artist.workspaceId}/cover-art-brain/generate-concept`,
      {
        method: "POST",
        token: adminToken,
        body: {
          releaseTitle: "Echoes",
          prompt: "Editorial portrait",
          confirmCreditUsage: true,
        },
      }
    );
    assert.equal(unconfRes.status, 503);
    assert.equal(unconfRes.json.code, "PROVIDER_UNCONFIGURED");
    assert.equal(providerCalls, 1);

    const overview = await apiJson(
      baseUrl,
      `/api/workspaces/${artist.workspaceId}/intelligence/overview`,
      { token: artist.token }
    );
    assert.equal(overview.json.quotas.imageConcepts.used, 0);
  });

  it("5. Full Admin-controlled Cover Art Brain lifecycle: artist request, private R2 admin proof, hidden draft until publish, cross-tenant block, artist approval, 3000x3000 final cover selection, and telemetry", async () => {
    const artistA = await signupArtist(baseUrl, "artist-a@keedohub.test", "Kofi");
    const artistB = await signupArtist(baseUrl, "artist-b@keedohub.test", "Zara");
    const adminToken = await loginAdmin(baseUrl, ADMIN_EMAIL, ADMIN_PASSWORD);

    // Seed an active release for Artist A so they can attach the approved 3000x3000 final cover
    const wavBuf = Buffer.alloc(48);
    wavBuf.write("RIFF", 0, "ascii");
    wavBuf.writeUInt32LE(40, 4);
    wavBuf.write("WAVE", 8, "ascii");
    wavBuf.write("fmt ", 12, "ascii");
    wavBuf.writeUInt32LE(16, 16);
    wavBuf.writeUInt16LE(1, 20);
    wavBuf.writeUInt16LE(1, 22);
    wavBuf.writeUInt32LE(44100, 24);
    wavBuf.writeUInt32LE(88200, 28);
    wavBuf.writeUInt16LE(2, 32);
    wavBuf.writeUInt16LE(16, 34);
    wavBuf.write("data", 36, "ascii");
    wavBuf.writeUInt32LE(4, 40);
    const wavDataUrl = `data:audio/wav;base64,${wavBuf.toString("base64")}`;

    const relRes = await apiJson(
      baseUrl,
      `/api/workspaces/${artistA.workspaceId}/releases/create-with-assets`,
      {
        method: "POST",
        token: artistA.token,
        body: {
          title: "Midnight Signal",
          releaseType: "Single",
          releaseDate: "2027-08-01",
          coverArtwork: { mode: "upload", fileName: "temp-cover.png", dataUrl: MINIMAL_PNG_DATA_URL },
          masterAudioTracks: [{ fileName: "midnight.wav", mimeType: "audio/wav", dataUrl: wavDataUrl }],
        },
      }
    );
    assert.equal(relRes.status, 201, JSON.stringify(relRes.json));
    const releaseId = relRes.json.release.id as string;

    // 1. Artist submits creative brief request with consented PNG reference
    const reqRes = await apiJson(
      baseUrl,
      `/api/workspaces/${artistA.workspaceId}/intelligence/cover-art-brain/request`,
      {
        method: "POST",
        token: artistA.token,
        body: {
          releaseId,
          releaseTitle: "Midnight Signal",
          directionId: "narrative-hip-hop-comic",
          prompt: "Nocturnal Lagos studio portrait with subtle red rim lighting",
          referenceImageDataUrl: MINIMAL_PNG_DATA_URL,
          likenessConsentGranted: true,
        },
      }
    );
    assert.equal(reqRes.status, 201, JSON.stringify(reqRes.json));
    assert.equal(reqRes.json.job.approvalStatus, "requested");

    setBriefGeneratorForTesting(async () => ({
      ok: true,
      model: "gemini-helium",
      attempts: 1,
      estimatedInputTokens: 200,
      estimatedOutputTokens: 320,
      data: {
        summary: "Three editorial cover art concepts in Obsidian and Signal Red.",
        eraPositioning: "Nocturnal Afro-Alté precision.",
        concepts: [
          {
            title: "Signal Silhouette",
            directionId: "narrative-hip-hop-comic",
            visualHook: "Side-lit profile carved from obsidian shadow with a hairline red rim.",
            composition: "Centered square portrait with generous bottom safe zone for title.",
            palette: ["#0B0B0B", "#FF1E1E", "#F4EFE6"],
            typographyPairing: "Bold condensed sans title with minimal mono credit line.",
            photoshootGuidance: "Single hard strip light at 90 degrees with red gel.",
            dspSpecNote: "3000x3000 square RGB master.",
            promptPreview: "High-contrast obsidian studio silhouette lit by subtle signal red rim light.",
          },
        ],
      },
    }));

    // 2. Admin generates 3-concept brief (stays unpublished internal draft initially)
    const briefRes = await apiJson(
      baseUrl,
      `/api/admin/ai-intelligence/workspaces/${artistA.workspaceId}/cover-art-brain/brief`,
      {
        method: "POST",
        token: adminToken,
        body: {
          releaseId,
          releaseTitle: "Midnight Signal",
          moodOrTheme: "Nocturnal confidence",
          internalAdminNotes: "CONFIDENTIAL_INTERNAL_ART_DIRECTION_NOTE",
          publishImmediately: false,
        },
      }
    );
    assert.equal(briefRes.status, 201);
    assert.equal(briefRes.json.job.publishedToArtist, false);
    assert.equal(briefRes.json.job.internalAdminNotes, "CONFIDENTIAL_INTERNAL_ART_DIRECTION_NOTE");

    // Mock successful concept proof generation
    setArtworkProviderForTesting({
      id: "mock_image",
      label: "Mock Image",
      getCapabilities: () => ({
        providerId: "mock_image",
        providerLabel: "Mock Image",
        configured: true,
        model: "gemini-3.1-flash-lite-image",
        supportsTextToImage: true,
        supportsReferenceImages: true,
        supportsTrueImageToImageEdit: false,
        supportsInpainting: false,
        supportsMaskEditing: false,
        regenerationBehavior: "regeneration_with_reference",
        maxReferenceImages: 3,
        supportedAspectRatios: ["1:1", "4:5", "16:9", "9:16"],
        nativeOutputResolutionLabel: "1024",
        masterExportResolutionLabel: "3000",
        timeoutMs: 10000,
        honestNotice: "Mock",
      }),
      generate: async () => ({
        ok: true,
        providerId: "mock_image",
        model: "gemini-3.1-flash-lite-image",
        buffer: MINIMAL_PNG_BUF,
        mimeType: "image/png",
        width: 1,
        height: 1,
        format: "PNG",
        sha256: crypto.createHash("sha256").update(MINIMAL_PNG_BUF).digest("hex"),
        usedReferenceCount: 0,
        estimatedCostUsd: 0.04,
      }),
    });

    // 3. Admin generates raster proof (unpublished first)
    const genRes = await apiJson(
      baseUrl,
      `/api/admin/ai-intelligence/workspaces/${artistA.workspaceId}/cover-art-brain/generate-concept`,
      {
        method: "POST",
        token: adminToken,
        body: {
          releaseId,
          releaseTitle: "Midnight Signal",
          prompt: "High-contrast obsidian studio silhouette lit by subtle signal red rim light.",
          confirmCreditUsage: true,
          internalAdminNotes: "SECRET_PROMPT_TUNING_NOTE",
          publishImmediately: false,
        },
      }
    );
    assert.equal(genRes.status, 201);
    assert.equal(genRes.json.job.privateAsset.storageDriver, "s3_compatible");
    const storageKey = genRes.json.job.privateAsset.storageKey as string;
    const jobId = genRes.json.job.id as string;

    // Before publishing: Artist A cannot see unpublished draft job, private asset, or internalAdminNotes
    const artistOverviewPre = await apiJson(
      baseUrl,
      `/api/workspaces/${artistA.workspaceId}/intelligence/overview`,
      { token: artistA.token }
    );
    assert.equal(artistOverviewPre.status, 200);
    assert.equal(
      (artistOverviewPre.json.recentJobs || []).some((j: any) => j.id === jobId || j.id === briefRes.json.job.id),
      false,
      "Unpublished Admin drafts must stay hidden from Artist overview"
    );
    assert.equal(JSON.stringify(artistOverviewPre.json).includes("SECRET_PROMPT_TUNING_NOTE"), false);

    const hiddenAssetPre = await fetch(
      `${baseUrl}/api/workspaces/${artistA.workspaceId}/intelligence/assets/${encodeURIComponent(storageKey)}`,
      { headers: { Authorization: `Bearer ${artistA.token}` } }
    );
    assert.equal(hiddenAssetPre.status, 404);

    // Admin can read unpublished asset via Admin route
    const adminAsset = await fetch(
      `${baseUrl}/api/admin/ai-intelligence/assets/${artistA.workspaceId}/${encodeURIComponent(storageKey)}`,
      { headers: { Authorization: `Bearer ${adminToken}` } }
    );
    assert.equal(adminAsset.status, 200);

    // 4. Admin publishes concept proof to Artist A
    const pubRes = await apiJson(
      baseUrl,
      `/api/admin/ai-intelligence/workspaces/${artistA.workspaceId}/jobs/${encodeURIComponent(jobId)}/publish`,
      {
        method: "POST",
        token: adminToken,
        body: { artistVisibleNote: "Master square silhouette candidate for Midnight Signal." },
      }
    );
    assert.equal(pubRes.status, 200);
    assert.equal(pubRes.json.job.publishedToArtist, true);

    // Owner workspace can now read its published private asset
    const ownerAsset = await fetch(
      `${baseUrl}/api/workspaces/${artistA.workspaceId}/intelligence/assets/${encodeURIComponent(storageKey)}`,
      { headers: { Authorization: `Bearer ${artistA.token}` } }
    );
    assert.equal(ownerAsset.status, 200);
    assert.equal(ownerAsset.headers.get("x-content-type-options"), "nosniff");
    assert.equal(ownerAsset.headers.get("cache-control"), "private, no-store");

    // Cross-tenant Artist B is strictly blocked from Artist A's asset and workspace overview
    const crossWs = await apiJson(
      baseUrl,
      `/api/workspaces/${artistA.workspaceId}/intelligence/overview`,
      { token: artistB.token }
    );
    assert.equal(crossWs.status, 403);

    const crossAsset = await apiJson(
      baseUrl,
      `/api/workspaces/${artistB.workspaceId}/intelligence/assets/${encodeURIComponent(storageKey)}`,
      { token: artistB.token }
    );
    assert.equal(crossAsset.status, 404);

    // 5. Artist approves published artwork & selects it as final 3000x3000 release cover
    const approveRes = await apiJson(
      baseUrl,
      `/api/workspaces/${artistA.workspaceId}/intelligence/jobs/${encodeURIComponent(jobId)}/respond`,
      { method: "POST", token: artistA.token, body: { action: "approve", note: "Ready for release room." } }
    );
    assert.equal(approveRes.status, 200);
    assert.equal(approveRes.json.job.approvalStatus, "approved");

    const selectCoverRes = await apiJson(
      baseUrl,
      `/api/workspaces/${artistA.workspaceId}/intelligence/jobs/${encodeURIComponent(jobId)}/select-cover`,
      {
        method: "POST",
        token: artistA.token,
        body: { releaseId },
      }
    );
    assert.equal(selectCoverRes.status, 200, JSON.stringify(selectCoverRes.json));
    assert.equal(selectCoverRes.json.asset?.dimensions, "3000x3000");
    assert.ok(selectCoverRes.json.release?.coverUrl);

    // 6. Admin generates second proof immediately published; Admin overview sees accurate usage & cost, zero secrets
    const secondGen = await apiJson(
      baseUrl,
      `/api/admin/ai-intelligence/workspaces/${artistA.workspaceId}/cover-art-brain/generate-concept`,
      {
        method: "POST",
        token: adminToken,
        body: {
          releaseId,
          releaseTitle: "Midnight Signal v2",
          prompt: "Warm paper contrast",
          confirmCreditUsage: true,
          publishImmediately: true,
        },
      }
    );
    assert.equal(secondGen.status, 201);

    const adminOverview = await apiJson(baseUrl, "/api/admin/ai-intelligence/overview", {
      token: adminToken,
    });
    assert.equal(adminOverview.status, 200);
    assert.equal(adminOverview.json.usage30d.generations, 2);
    assert.equal(adminOverview.json.usage30d.briefsCompleted, 1);
    assert.ok(adminOverview.json.usage30d.totalEstimatedCostUsd > 0.08);
    assert.equal(JSON.stringify(adminOverview.json).includes("test-secret-key"), false);

    const adminHealth = await apiJson(baseUrl, "/api/admin/ai-intelligence/health", {
      token: adminToken,
    });
    assert.equal(adminHealth.status, 200);
    assert.equal(adminHealth.json.models.text, "gemini-helium");
    assert.equal(adminHealth.json.privateArtworkStorage.objectStorageConfigured, true);
  });
});
