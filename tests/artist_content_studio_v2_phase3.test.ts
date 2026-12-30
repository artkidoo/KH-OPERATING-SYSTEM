import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import type { AddressInfo } from "node:net";
import sharp from "sharp";
import { CONTENT_STUDIO_VISUAL_FAMILIES } from "../server/domain/artistContentStudioV2";
import { renderContentStudioDirectionPng } from "../server/domain/artistContentRenderer";
import {
  getWorkspaceDailyAiUsageSummary,
  setContentProducerImageGeneratorForTesting,
  setContentProducerTextGeneratorForTesting,
} from "../server/domain/artistContentProducer";
import { readPrivateArtworkBufferDurable } from "../server/audio/artworkStudioStorage";
import type { ContentStudioVisualFamily } from "../src/types";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-acs-v2-p3-"));
const tempDbPath = path.join(tempDir, "acs_v2_p3_db.json");
const tempArtDir = path.join(tempDir, "private_artwork");
fs.mkdirSync(tempDir, { recursive: true });
fs.mkdirSync(tempArtDir, { recursive: true });

process.env.NODE_ENV = "test";
process.env.ALLOW_DEMO_MODE = "false";
process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;
process.env.KEEDOHUB_ARTWORK_STUDIO_DIR = tempArtDir;
process.env.KEEDOHUB_AUDIO_SIGNING_SECRET = "acs_v2_phase3_secret_0123456789abcdef";
process.env.ADMIN_BOOTSTRAP_EMAIL = "ops-admin-acsv2-p3@keedohub.test";
process.env.ADMIN_BOOTSTRAP_PASSWORD = "AcsV2Phase3AdminPassword!99";
process.env.AUTH_RATE_LIMIT_PER_MIN = "2000";
delete process.env.GEMINI_API_KEY;

let db: typeof import("../server/db").db;
let JsonStore: typeof import("../server/db/persistence").JsonStore;
let setActiveStore: typeof import("../server/db/persistence").setActiveStore;
let resetRateLimitBuckets: typeof import("../server/security/guards").resetRateLimitBuckets;
let server: http.Server;
let baseUrl = "";

async function apiFetch(
  route: string,
  options: { method?: string; token?: string; body?: any; headers?: Record<string, string> } = {}
) {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers || {}),
  };
  if (options.token) headers["Authorization"] = `Bearer ${options.token}`;
  const res = await fetch(`${baseUrl}${route}`, {
    method: options.method || "GET",
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const ct = res.headers.get("content-type") || "";
  if (ct.startsWith("image/")) {
    const ab = await res.arrayBuffer();
    return { status: res.status, headers: res.headers, buffer: Buffer.from(ab), json: null as any, text: "" };
  }
  const text = await res.text();
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: res.status, headers: res.headers, text, json, buffer: null as Buffer | null };
}

async function resetDb() {
  setContentProducerTextGeneratorForTesting(null);
  setContentProducerImageGeneratorForTesting(null);
  if (fs.existsSync(tempDbPath)) fs.unlinkSync(tempDbPath);
  setActiveStore(new JsonStore(tempDbPath));
  await db.reloadFromActiveStore();
  resetRateLimitBuckets();
}

async function setupActors() {
  const signupA = await apiFetch("/api/auth/signup", {
    method: "POST",
    body: {
      email: "artist-a-p3@keedohub.test",
      password: "ValidPassword!2026",
      fullName: "Kofi Mensah",
      identityType: "artist",
      workspaceName: "Kofi Mensah Sound",
    },
  });
  assert.equal(signupA.status, 201);
  const tokenA = signupA.json.token as string;
  const wsA = signupA.json.workspaces[0].id as string;

  const signupB = await apiFetch("/api/auth/signup", {
    method: "POST",
    body: {
      email: "artist-b-p3@keedohub.test",
      password: "ValidPassword!2026",
      fullName: "Other Artist",
      identityType: "artist",
      workspaceName: "Other Studio",
    },
  });
  assert.equal(signupB.status, 201);
  const tokenB = signupB.json.token as string;

  const adminLogin = await apiFetch("/api/auth/login", {
    method: "POST",
    body: {
      email: process.env.ADMIN_BOOTSTRAP_EMAIL,
      password: process.env.ADMIN_BOOTSTRAP_PASSWORD,
    },
  });
  assert.equal(adminLogin.status, 200);
  const adminToken = adminLogin.json.token as string;

  const supportUser = db.createUser("support-p3@keedohub.test", "SupportPassword!99", "Support Agent");
  supportUser.systemRole = "support";
  await db.flushPersistence();
  const supportLogin = await apiFetch("/api/auth/login", {
    method: "POST",
    body: { email: "support-p3@keedohub.test", password: "SupportPassword!99" },
  });
  assert.equal(supportLogin.status, 200);
  const supportToken = supportLogin.json.token as string;

  // Populate rich verified Artist DNA
  db.updateArtistDNA(wsA, {
    stageName: "Kofi Mensah",
    primaryGenre: "Afro-Soul",
    genres: ["Afro-Soul", "Alté"],
    location: "Accra, Ghana",
    bio: "Accra-based vocalist and producer weaving warm analog percussion with late-night storytelling.",
    visualIdentity: {
      visualMood: "Warm analog editorial",
      colorPalette: {
        primary: "#FF1E1E",
        accent: "#E5B96F",
        secondary: "#F4EFE6",
        background: "#0B0B0E",
      },
    },
  });
  await db.flushPersistence();

  return { tokenA, wsA, tokenB, adminToken, supportToken };
}

describe("ARTIST CONTENT STUDIO 2.0 — PHASE 3 AI CONTENT PRODUCER & ADMIN PRODUCTION DEPARTMENT", () => {
  before(async () => {
    const persistenceMod = await import("../server/db/persistence");
    JsonStore = persistenceMod.JsonStore;
    setActiveStore = persistenceMod.setActiveStore;
    setActiveStore(new JsonStore(tempDbPath));
    const dbMod = await import("../server/db");
    db = dbMod.db;
    const guardsMod = await import("../server/security/guards");
    resetRateLimitBuckets = guardsMod.resetRateLimitBuckets;
    const { createApiApp } = await import("../server/app");
    await db.initialize();
    const app = await createApiApp();
    server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    setContentProducerTextGeneratorForTesting(null);
    setContentProducerImageGeneratorForTesting(null);
    if (server) await new Promise<void>((resolve) => server.close(() => resolve()));
    if (fs.existsSync(tempDir)) fs.rmSync(tempDir, { recursive: true, force: true });
  });

  beforeEach(async () => {
    await resetDb();
  });

  it("1 & 2. Turns natural-language prompts into grounded structured briefs with idempotency and release isolation", async () => {
    const { tokenA, wsA } = await setupActors();

    // Release linkage blocked cleanly
    const bad = await apiFetch(`/api/workspaces/${wsA}/content-studio/v2/requests`, {
      method: "POST",
      token: tokenA,
      body: {
        artistPrompt: "Help me promote my next release drop",
        releaseId: "rel_123",
      },
    });
    assert.equal(bad.status, 400);
    assert.equal(bad.json.code, "CONTENT_STUDIO_RELEASE_LINK_FORBIDDEN");

    const prompts = [
      "Create five professional posts for my social media this week.",
      "Help me introduce myself to new listeners.",
      "Help me bring attention back to my older songs.",
      "Create a storytelling series about my musical journey.",
      "I want to reconnect with my audience.",
      "Help me build a recognisable artist identity online.",
    ];

    for (const p of prompts) {
      const res = await apiFetch(`/api/workspaces/${wsA}/content-studio/v2/requests`, {
        method: "POST",
        token: tokenA,
        body: {
          artistPrompt: p,
          targetPlatforms: ["instagram", "whatsapp_status"],
          preferredAspectRatios: ["4:5", "9:16"],
        },
      });
      assert.equal(res.status, 201);
      const brief = res.json.request.structuredBrief;
      assert.ok(brief, `Missing structuredBrief for prompt: ${p}`);
      assert.ok(brief.objective && brief.objectiveLabel);
      assert.ok(brief.pillarId && brief.pillarLabel);
      assert.ok(brief.creativeConcept.length > 20);
      assert.ok(brief.proposedHeadline.length > 3);
      assert.ok(brief.captionDraft.length > 20);
      assert.ok(brief.visualDirection.length > 10);
      assert.ok(brief.visualFamily);
      assert.ok(brief.recommendedFormat);
      assert.ok(Array.isArray(brief.platformSuitability) && brief.platformSuitability.length === 2);
      assert.ok(Array.isArray(brief.requiredArtistMaterials));
      assert.ok(brief.recommendedProductionApproach);
      // Internal admin tracking stripped from artist DTO
      assert.equal(res.json.request.briefGenerationSource, undefined);
      assert.equal(res.json.request.briefModelUsed, undefined);
      assert.equal(res.json.request.internalAdminNotes, undefined);
      assert.equal(res.json.request.productionMethod, undefined);
    }

    // Idempotency key prevents duplicate requests
    const idem1 = await apiFetch(`/api/workspaces/${wsA}/content-studio/v2/requests`, {
      method: "POST",
      token: tokenA,
      body: {
        artistPrompt: "I want to reconnect with my audience before weekend shows.",
        clientRequestId: "idem-key-101",
      },
    });
    assert.equal(idem1.status, 201);

    const idem2 = await apiFetch(`/api/workspaces/${wsA}/content-studio/v2/requests`, {
      method: "POST",
      token: tokenA,
      body: {
        artistPrompt: "I want to reconnect with my audience before weekend shows.",
        clientRequestId: "idem-key-101",
      },
    });
    assert.equal(idem2.status, 200);
    assert.equal(idem2.json.reused, true);
    assert.equal(idem2.json.request.id, idem1.json.request.id);
  });

  it("3, 13 & 14. Distinguishes ai_gemini vs deterministic_fallback and enforces zero-credit failure guarantees", async () => {
    const { tokenA, wsA, adminToken } = await setupActors();

    // A) Gemini live structured brief via test hook -> tracks real token cost & source = 'ai_gemini'
    setContentProducerTextGeneratorForTesting(async () => ({
      ok: true,
      model: "gemini-helium",
      attempts: 1,
      estimatedInputTokens: 500,
      estimatedOutputTokens: 300,
      data: {
        objective: "introduce_myself",
        pillarId: "identity_story",
        creativeConcept: "Minimalist studio manifesto frame introducing Kofi Mensah's analog Afro-Soul roots.",
        proposedHeadline: "KOFI MENSAH // ACCRA NIGHTS",
        captionDraft: "Warm analog percussion straight from Accra. Tell me which city you are listening from.",
        captionAlternatives: ["Afro-Soul after midnight."],
        ctaText: "Drop your city",
        hashtags: ["#KofiMensah", "#AfroSoul"],
        visualDirection: "Editorial Luxury ivory card with high-contrast serif headline.",
        visualFamily: "editorial_luxury",
        recommendedFormat: "graphic_card",
        targetAspectRatio: "4:5",
        platformSuitabilityNotes: [{ platform: "instagram", suitabilityNote: "Ideal 4:5 portrait framing" }],
        requiredArtistMaterials: ["Verified Artist DNA"],
        missingMaterialsPrompt: "",
        recommendedProductionApproach: "SMART_TEMPLATE",
      },
    }));

    const aiReq = await apiFetch(`/api/workspaces/${wsA}/content-studio/v2/requests`, {
      method: "POST",
      token: tokenA,
      body: { artistPrompt: "Help me introduce myself to new listeners this week." },
    });
    assert.equal(aiReq.status, 201);
    assert.equal(aiReq.json.request.structuredBrief.proposedHeadline, "KOFI MENSAH // ACCRA NIGHTS");
    assert.equal(aiReq.json.request.briefGenerationSource, undefined); // stripped for artist

    // Start production as Admin
    const startRes = await apiFetch(
      `/api/admin/content-studio/v2/workspaces/${wsA}/requests/${aiReq.json.request.id}/start-production`,
      { method: "POST", token: adminToken, body: { productionMethod: "AI_ASSISTED" } }
    );
    assert.equal(startRes.status, 201);
    const itemId = startRes.json.item.id as string;

    const usageBeforeFailure = getWorkspaceDailyAiUsageSummary(wsA);
    assert.equal(usageBeforeFailure.usedRunsToday, 1);
    assert.ok(usageBeforeFailure.estimatedCostTodayUsd > 0);

    // B) Unconfigured Gemini AI image generation -> fails loudly, NEVER creates fake template labeled AI, $0 cost & no quota consumed!
    setContentProducerImageGeneratorForTesting(null);
    const failedAiImg = await apiFetch(
      `/api/admin/content-studio/v2/workspaces/${wsA}/items/${itemId}/produce`,
      {
        method: "POST",
        token: adminToken,
        body: { productionMethod: "AI_ASSISTED", mode: "ai_image", aspectRatio: "1:1" },
      }
    );
    assert.equal(failedAiImg.status, 503);
    assert.equal(failedAiImg.json.code, "PROVIDER_UNCONFIGURED");
    assert.equal(failedAiImg.json.job.stage, "failed");
    assert.equal(failedAiImg.json.job.estimatedCostUsd, 0);
    assert.equal(db.getArtistContentAssets(wsA, itemId).length, 0);

    const usageAfterFailure = getWorkspaceDailyAiUsageSummary(wsA);
    assert.equal(usageAfterFailure.usedRunsToday, 1); // quota NOT consumed on failure
    assert.equal(usageAfterFailure.failureCountTotal, 1);
    assert.equal(usageAfterFailure.estimatedCostTodayUsd, usageBeforeFailure.estimatedCostTodayUsd);

    // C) Live Gemini AI image generation succeeds cleanly when configured (via test hook returning real PNG)
    const samplePng = await sharp({
      create: { width: 512, height: 512, channels: 3, background: { r: 24, g: 24, b: 32 } },
    })
      .png()
      .toBuffer();

    setContentProducerImageGeneratorForTesting(async () => ({
      ok: true,
      mimeType: "image/png",
      buffer: samplePng,
      model: "gemini-3.1-flash-lite-image",
    }));

    const okAiImg = await apiFetch(
      `/api/admin/content-studio/v2/workspaces/${wsA}/items/${itemId}/produce`,
      {
        method: "POST",
        token: adminToken,
        body: { productionMethod: "AI_ASSISTED", mode: "ai_image", aspectRatio: "1:1" },
      }
    );
    assert.equal(okAiImg.status, 200);
    assert.equal(okAiImg.json.job.stage, "completed");
    assert.equal(okAiImg.json.asset.source, "ai_generated");
    assert.equal(okAiImg.json.asset.width, 512);
    assert.ok(okAiImg.json.job.estimatedCostUsd > 0);
    const savedBuf = await readPrivateArtworkBufferDurable(okAiImg.json.asset.storageKey);
    assert.ok(savedBuf && savedBuf.length > 100);
  });

  it("4, 5, 6 & 15. Executes all 6 Smart Template visual families, validates Designer uploads (blocks SVG), and renders with/without photo", async () => {
    const { tokenA, wsA, adminToken } = await setupActors();

    const photoPng = await sharp({
      create: { width: 600, height: 600, channels: 3, background: { r: 200, g: 90, b: 40 } },
    })
      .png()
      .toBuffer();

    // Render all 6 distinct visual directions directly & across 1:1, 4:5, 9:16
    const hashes = new Set<string>();
    const families: ContentStudioVisualFamily[] = CONTENT_STUDIO_VISUAL_FAMILIES.map((v) => v.id);
    for (const family of families) {
      const rendered = await renderContentStudioDirectionPng({
        visualFamily: family,
        aspectRatio: family === "editorial_luxury" ? "1:1" : family === "cinematic_portrait" ? "4:5" : "9:16",
        artistName: "Kofi Mensah",
        genre: "Afro-Soul",
        headline: "Between Drops Studio Reflection",
        subline: "Sharing acoustic songwriting notes straight from Accra.",
        ctaText: "LISTEN NOW",
        palette: { primaryHex: "#FF1E1E", accentHex: "#E5B96F", secondaryHex: "#F4EFE6" },
        artistPhotoBuffer: family === "cinematic_portrait" ? photoPng : null,
      });
      assert.equal(rendered.mimeType, "image/png");
      assert.ok(rendered.buffer.length > 2000);
      hashes.add(rendered.sha256);
    }
    assert.equal(hashes.size, 8, "All 8 visual families must produce distinct PNG artwork");

    const reqRes = await apiFetch(`/api/workspaces/${wsA}/content-studio/v2/requests`, {
      method: "POST",
      token: tokenA,
      body: { artistPrompt: "Build a recognisable artist identity card with high-contrast framing." },
    });
    assert.equal(reqRes.status, 201);

    const startRes = await apiFetch(
      `/api/admin/content-studio/v2/workspaces/${wsA}/requests/${reqRes.json.request.id}/start-production`,
      { method: "POST", token: adminToken }
    );
    assert.equal(startRes.status, 201);
    const itemId = startRes.json.item.id as string;

    // Smart direction render through durable production endpoint
    const smartRes = await apiFetch(
      `/api/admin/content-studio/v2/workspaces/${wsA}/items/${itemId}/produce`,
      {
        method: "POST",
        token: adminToken,
        body: {
          productionMethod: "SMART_TEMPLATE",
          mode: "smart_direction",
          visualFamily: "african_music_culture",
          aspectRatio: "4:5",
          idempotencyKey: "smart-job-idem-1",
        },
      }
    );
    assert.equal(smartRes.status, 200);
    assert.equal(smartRes.json.job.stage, "completed");
    assert.equal(smartRes.json.asset.source, "smart_template");
    assert.equal(smartRes.json.asset.width, 1080);
    assert.equal(smartRes.json.asset.height, 1350);

    // Idempotent retry returns the same completed job without re-rendering
    const smartRetry = await apiFetch(
      `/api/admin/content-studio/v2/workspaces/${wsA}/items/${itemId}/produce`,
      {
        method: "POST",
        token: adminToken,
        body: {
          productionMethod: "SMART_TEMPLATE",
          mode: "smart_direction",
          visualFamily: "african_music_culture",
          aspectRatio: "4:5",
          idempotencyKey: "smart-job-idem-1",
        },
      }
    );
    assert.equal(smartRetry.status, 200);
    assert.equal(smartRetry.json.reused, true);
    assert.equal(smartRetry.json.job.id, smartRes.json.job.id);

    // Designer upload blocks disguised SVG/HTML payload
    const fakeSvgB64 = Buffer.from("<svg><script>alert(1)</script></svg>").toString("base64");
    const blockedUpload = await apiFetch(
      `/api/admin/content-studio/v2/workspaces/${wsA}/items/${itemId}/assets/upload`,
      {
        method: "POST",
        token: adminToken,
        body: {
          dataUri: `data:image/png;base64,${fakeSvgB64}`,
          aspectRatio: "1:1",
        },
      }
    );
    assert.equal(blockedUpload.status, 400);
    assert.equal(blockedUpload.json.code, "INVALID_UPLOAD_IMAGE");

    // Valid PNG designer upload succeeds
    const designerPng = await sharp({
      create: { width: 1080, height: 1080, channels: 3, background: { r: 16, g: 16, b: 22 } },
    })
      .png()
      .toBuffer();

    const okUpload = await apiFetch(
      `/api/admin/content-studio/v2/workspaces/${wsA}/items/${itemId}/assets/upload`,
      {
        method: "POST",
        token: adminToken,
        body: {
          dataUri: `data:image/png;base64,${designerPng.toString("base64")}`,
          aspectRatio: "1:1",
          notes: "Custom designer master artwork",
        },
      }
    );
    assert.equal(okUpload.status, 201);
    assert.equal(okUpload.json.asset.source, "admin_upload");
    assert.equal(okUpload.json.asset.width, 1080);
    assert.equal(okUpload.json.job.productionMethod, "ADMIN_DESIGNED");
  });

  it("7, 8, 9, 10, 11 & 12. Full Admin delivery -> Artist preview -> Revision -> Updated delivery -> Approval -> Download (never marks published) & RBAC/Admin isolation", async () => {
    const { tokenA, wsA, tokenB, adminToken, supportToken } = await setupActors();

    // Unauthenticated & Support role checks
    const unauth = await apiFetch(`/api/workspaces/${wsA}/content-studio/v2/items`);
    assert.equal(unauth.status, 401);

    const supportOverview = await apiFetch("/api/admin/content-studio/v2/overview", { token: supportToken });
    assert.equal(supportOverview.status, 403);

    const supportStart = await apiFetch(
      `/api/admin/content-studio/v2/workspaces/${wsA}/requests/req_any/start-production`,
      { method: "POST", token: supportToken }
    );
    assert.equal(supportStart.status, 403);

    // Artist submits request
    const reqRes = await apiFetch(`/api/workspaces/${wsA}/content-studio/v2/requests`, {
      method: "POST",
      token: tokenA,
      body: { artistPrompt: "Create an editorial post sharing how I write vocal harmonies." },
    });
    assert.equal(reqRes.status, 201);

    // Admin starts production with private notes/rationale
    const startRes = await apiFetch(
      `/api/admin/content-studio/v2/workspaces/${wsA}/requests/${reqRes.json.request.id}/start-production`,
      {
        method: "POST",
        token: adminToken,
        body: {
          productionMethod: "SMART_TEMPLATE",
          internalAdminNotes: "TOP_SECRET_ADMIN_NOTE",
          internalProductionRationale: "PRIVATE_RATIONALE_FOR_EDITORIAL",
        },
      }
    );
    assert.equal(startRes.status, 201);
    const itemId = startRes.json.item.id as string;

    // Produce smart artwork draft v1 (still private: artistVisible = false)
    const prod1 = await apiFetch(
      `/api/admin/content-studio/v2/workspaces/${wsA}/items/${itemId}/produce`,
      {
        method: "POST",
        token: adminToken,
        body: { mode: "smart_direction", visualFamily: "editorial_luxury", aspectRatio: "1:1" },
      }
    );
    assert.equal(prod1.status, 200);
    const assetV1Id = prod1.json.asset.id as string;

    // Before Admin delivery: artist cannot see item or fetch private asset file
    const itemsBefore = await apiFetch(`/api/workspaces/${wsA}/content-studio/v2/items`, { token: tokenA });
    assert.equal(itemsBefore.status, 200);
    assert.equal(itemsBefore.json.items.length, 0);

    const hiddenAssetFetch = await apiFetch(`/api/workspaces/${wsA}/content-studio/v2/assets/${assetV1Id}/file`, {
      token: tokenA,
    });
    assert.equal(hiddenAssetFetch.status, 404);

    // Admin delivers draft v1 to Artist
    const deliver1 = await apiFetch(
      `/api/admin/content-studio/v2/workspaces/${wsA}/items/${itemId}/deliver`,
      { method: "POST", token: adminToken }
    );
    assert.equal(deliver1.status, 200);
    assert.equal(deliver1.json.item.status, "awaiting_artist_review");

    // Artist B is isolated (403)
    const artistBItems = await apiFetch(`/api/workspaces/${wsA}/content-studio/v2/items`, { token: tokenB });
    assert.equal(artistBItems.status, 403);
    const artistBAsset = await apiFetch(`/api/workspaces/${wsA}/content-studio/v2/assets/${assetV1Id}/file`, {
      token: tokenB,
    });
    assert.equal(artistBAsset.status, 403);

    // Artist A sees delivered item & ZERO leaked admin fields
    const itemsAfter = await apiFetch(`/api/workspaces/${wsA}/content-studio/v2/items`, { token: tokenA });
    assert.equal(itemsAfter.status, 200);
    assert.equal(itemsAfter.json.items.length, 1);
    const visibleItem = itemsAfter.json.items[0];
    assert.equal(visibleItem.internalAdminNotes, undefined);
    assert.equal(visibleItem.internalProductionRationale, undefined);
    assert.equal(visibleItem.productionMethod, undefined);
    assert.equal(visibleItem.estimatedCostUsd, undefined);
    assert.equal(visibleItem.generationSource, undefined);
    assert.equal(visibleItem.productionJobs, undefined);
    assert.equal(visibleItem.assets.length, 1);
    assert.equal(visibleItem.assets[0].storageKey, undefined);
    assert.equal(visibleItem.assets[0].providerId, undefined);

    // Artist previews private asset PNG
    const previewRes = await apiFetch(`/api/workspaces/${wsA}/content-studio/v2/assets/${assetV1Id}/file`, {
      token: tokenA,
    });
    assert.equal(previewRes.status, 200);
    assert.equal(previewRes.headers.get("x-content-type-options"), "nosniff");
    assert.ok(previewRes.buffer && previewRes.buffer.length > 2000);

    // Artist requests revision
    const revReq = await apiFetch(`/api/workspaces/${wsA}/content-studio/v2/items/${itemId}/review`, {
      method: "POST",
      token: tokenA,
      body: {
        decision: "revision_requested",
        note: "Please use Brutalist Typography and tighten the headline.",
      },
    });
    assert.equal(revReq.status, 200);
    assert.equal(revReq.json.item.status, "revision_requested");
    assert.equal(revReq.json.revision.status, "open");

    // Admin updates item & renders v2, then re-delivers
    await apiFetch(`/api/admin/content-studio/v2/workspaces/${wsA}/items/${itemId}`, {
      method: "PATCH",
      token: adminToken,
      body: { title: "HARMONIES AFTER MIDNIGHT", visualFamily: "brutalist_typography" },
    });
    const prod2 = await apiFetch(
      `/api/admin/content-studio/v2/workspaces/${wsA}/items/${itemId}/produce`,
      {
        method: "POST",
        token: adminToken,
        body: { mode: "smart_direction", visualFamily: "brutalist_typography", aspectRatio: "4:5" },
      }
    );
    assert.equal(prod2.status, 200);
    const assetV2Id = prod2.json.asset.id as string;

    const deliver2 = await apiFetch(
      `/api/admin/content-studio/v2/workspaces/${wsA}/items/${itemId}/deliver`,
      { method: "POST", token: adminToken }
    );
    assert.equal(deliver2.status, 200);
    assert.equal(deliver2.json.addressedRevisionsCount, 1);

    // Artist approves final draft & marks readyToPublish
    const approveRes = await apiFetch(`/api/workspaces/${wsA}/content-studio/v2/items/${itemId}/review`, {
      method: "POST",
      token: tokenA,
      body: { decision: "approved", readyToPublish: true, note: "Looks crisp and authentic." },
    });
    assert.equal(approveRes.status, 200);
    assert.equal(approveRes.json.item.status, "ready_to_publish");

    // Artist downloads v2 artwork -> download must NEVER mark item published!
    const dlRes = await apiFetch(
      `/api/workspaces/${wsA}/content-studio/v2/assets/${assetV2Id}/file?download=1`,
      { token: tokenA }
    );
    assert.equal(dlRes.status, 200);
    assert.ok((dlRes.headers.get("content-disposition") || "").includes("attachment"));

    const afterDlItems = await apiFetch(`/api/workspaces/${wsA}/content-studio/v2/items`, { token: tokenA });
    assert.equal(afterDlItems.json.items[0].status, "ready_to_publish");
    assert.equal(afterDlItems.json.items[0].publishedAt, undefined);

    // Explicit manual mark-published updates status cleanly
    const pubRes = await apiFetch(
      `/api/workspaces/${wsA}/content-studio/v2/items/${itemId}/mark-published`,
      { method: "POST", token: tokenA, body: { platform: "instagram" } }
    );
    assert.equal(pubRes.status, 200);
    assert.equal(pubRes.json.item.status, "published");
    assert.equal(pubRes.json.publication.source, "artist_manual");
  });
});
