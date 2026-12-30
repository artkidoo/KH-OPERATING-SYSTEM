import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import crypto from "node:crypto";
import type { AddressInfo } from "node:net";
import sharp from "sharp";
import { CONTENT_STUDIO_VISUAL_FAMILIES } from "../server/domain/artistContentStudioV2";
import { renderContentStudioDirectionPng } from "../server/domain/artistContentRenderer";
import {
  ALL_CREATIVE_BRAIN_FAMILIES,
  ALL_LAYOUT_STRUCTURES,
  CREATIVE_BRAIN_ELEMENT_CATALOG,
} from "../server/domain/templateBrainElements";
import {
  deriveOrganicArtistPalette,
  generateCreativeBrainVariations,
  resolveCreativeBrainContext,
} from "../server/domain/creativeBrainEngine";
import {
  computeLayoutBoundingBoxes,
  validateCreativeCompositionQc,
} from "../server/domain/creativeQualityControl";
import {
  generateStructuredContentBrief,
  setContentProducerImageGeneratorForTesting,
  setContentProducerTextGeneratorForTesting,
} from "../server/domain/artistContentProducer";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-creative-brain-"));
const tempDbPath = path.join(tempDir, "creative_brain_db.json");
const tempArtDir = path.join(tempDir, "private_artwork");
fs.mkdirSync(tempDir, { recursive: true });
fs.mkdirSync(tempArtDir, { recursive: true });

process.env.NODE_ENV = "test";
process.env.ALLOW_DEMO_MODE = "false";
process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;
process.env.KEEDOHUB_ARTWORK_STUDIO_DIR = tempArtDir;
process.env.KEEDOHUB_AUDIO_SIGNING_SECRET = "creative_brain_test_secret_0123456789abcdef";
process.env.ADMIN_BOOTSTRAP_EMAIL = "ops-admin-cb@keedohub.test";
process.env.ADMIN_BOOTSTRAP_PASSWORD = "CreativeBrainAdminPassword!99";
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
      email: "artist-a-cb@keedohub.test",
      password: "ValidPassword!2026",
      fullName: "Temson Cole",
      identityType: "artist",
      workspaceName: "Temson Cole Sound",
    },
  });
  assert.equal(signupA.status, 201);
  const tokenA = signupA.json.token as string;
  const wsA = signupA.json.workspaces[0].id as string;

  const signupB = await apiFetch("/api/auth/signup", {
    method: "POST",
    body: {
      email: "artist-b-cb@keedohub.test",
      password: "ValidPassword!2026",
      fullName: "Soraia Vale",
      identityType: "artist",
      workspaceName: "Soraia Vale Studio",
    },
  });
  assert.equal(signupB.status, 201);
  const tokenB = signupB.json.token as string;
  const wsB = signupB.json.workspaces[0].id as string;

  const adminLogin = await apiFetch("/api/auth/login", {
    method: "POST",
    body: {
      email: process.env.ADMIN_BOOTSTRAP_EMAIL,
      password: process.env.ADMIN_BOOTSTRAP_PASSWORD,
    },
  });
  assert.equal(adminLogin.status, 200);
  const adminToken = adminLogin.json.token as string;

  const supportUser = db.createUser("support-cb@keedohub.test", "SupportPassword!99", "Support Agent");
  supportUser.systemRole = "support";
  await db.flushPersistence();
  const supportLogin = await apiFetch("/api/auth/login", {
    method: "POST",
    body: { email: "support-cb@keedohub.test", password: "SupportPassword!99" },
  });
  assert.equal(supportLogin.status, 200);
  const supportToken = supportLogin.json.token as string;

  db.updateArtistDNA(wsA, {
    stageName: "Temson Cole",
    primaryGenre: "Afro-Soul",
    genres: ["Afro-Soul", "Alté"],
    location: "Lagos, Nigeria",
    bio: "Lagos vocalist weaving acoustic guitars and warm analog brass.",
    moodKeywords: ["warm", "nocturnal", "acoustic"],
  });
  db.updateArtistDNA(wsB, {
    stageName: "Soraia Vale",
    primaryGenre: "Indie Electronic",
    genres: ["Indie Electronic", "Synth-Pop"],
    location: "Berlin, Germany",
    bio: "Berlin synth producer creating icy architectural minimalism.",
    moodKeywords: ["cool", "minimal", "angular"],
  });
  await db.flushPersistence();

  return { tokenA, wsA, tokenB, wsB, adminToken, supportToken };
}

describe("KEEDOHUB CREATIVE BRAIN — INTELLIGENT TEMPLATE BRAIN & AI STUDIO", () => {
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

  it("1. Offline Template Brain runs without GEMINI_API_KEY, exposes 8 families, 8 layouts, 16 element categories, and generates 4 diverse variations ($0.00)", async () => {
    assert.equal(CONTENT_STUDIO_VISUAL_FAMILIES.length, 8);
    assert.equal(ALL_CREATIVE_BRAIN_FAMILIES.length, 8);
    assert.equal(ALL_LAYOUT_STRUCTURES.length, 8);
    const categories = new Set(CREATIVE_BRAIN_ELEMENT_CATALOG.map((e) => e.category));
    assert.equal(categories.size, 16);

    const { tokenA, wsA, adminToken } = await setupActors();

    // Artist submits request -> deterministic brief succeeds offline
    const reqRes = await apiFetch(`/api/workspaces/${wsA}/content-studio/v2/requests`, {
      method: "POST",
      token: tokenA,
      body: {
        title: "Midnight Studio Notes",
        artistPrompt: "Share a late-night acoustic writing reflection with listeners.",
        targetPlatforms: ["instagram", "whatsapp_status"],
        preferredAspectRatios: ["4:5", "1:1", "9:16"],
      },
    });
    assert.equal(reqRes.status, 201);
    const reqId = reqRes.json.request.id as string;

    const startRes = await apiFetch(
      `/api/admin/content-studio/v2/workspaces/${wsA}/requests/${reqId}/start-production`,
      { method: "POST", token: adminToken, body: {} }
    );
    assert.equal(startRes.status, 201);
    const itemId = startRes.json.item.id as string;

    // Generate 4 offline Creative Brain variations (ZERO external AI calls)
    const varRes = await apiFetch(
      `/api/admin/content-studio/v2/workspaces/${wsA}/items/${itemId}/variations`,
      {
        method: "POST",
        token: adminToken,
        body: { aspectRatio: "4:5", count: 4 },
      }
    );
    assert.equal(varRes.status, 200);
    assert.equal(varRes.json.variations.length, 4);

    const layoutSet = new Set(varRes.json.variations.map((v: any) => v.elements.layoutStructureId));
    const diversitySet = new Set(varRes.json.variations.map((v: any) => v.diversityKey));
    assert.ok(layoutSet.size >= 3, `Expected >=3 unique layout structures, got ${layoutSet.size}`);
    assert.equal(diversitySet.size, 4, "All 4 variations must have distinct diversityKeys");
    for (const v of varRes.json.variations) {
      assert.ok(String(v.previewDataUri || "").startsWith("data:image/jpeg;base64,"));
      assert.ok(v.qcSummary?.passed === true);
    }

    // Produce across 1:1, 4:5, and 9:16 completely offline with sharp_resvg
    const expectedDims: Record<string, [number, number]> = {
      "1:1": [1080, 1080],
      "4:5": [1080, 1350],
      "9:16": [1080, 1920],
    };
    const shaSet = new Set<string>();
    for (let idx = 0; idx < 3; idx++) {
      const ratio = (["1:1", "4:5", "9:16"] as const)[idx];
      const plan = varRes.json.variations[idx];
      const prodRes = await apiFetch(
        `/api/admin/content-studio/v2/workspaces/${wsA}/items/${itemId}/produce`,
        {
          method: "POST",
          token: adminToken,
          body: {
            mode: "creative_brain_composition",
            aspectRatio: ratio,
            visualFamily: plan.visualFamily,
            compositionPlan: { ...plan, aspectRatio: ratio },
          },
        }
      );
      assert.equal(prodRes.status, 200);
      assert.equal(prodRes.json.asset.providerId, "sharp_resvg");
      assert.equal(prodRes.json.asset.source, "smart_template");
      assert.equal(prodRes.json.job.generationSource, "sharp_resvg");
      assert.equal(prodRes.json.job.estimatedCostUsd, 0);
      assert.equal(prodRes.json.asset.width, expectedDims[ratio][0]);
      assert.equal(prodRes.json.asset.height, expectedDims[ratio][1]);
      assert.equal(prodRes.json.qcReport.passed, true);
      shaSet.add(prodRes.json.asset.sha256);
    }
    assert.equal(shaSet.size, 3);
  });

  it("2. Distinct artists get distinct organic palettes with zero #FF1E1E corporate bleed", async () => {
    const pAfro = deriveOrganicArtistPalette({
      workspaceId: "ws_lagos_afro",
      artistName: "Kelechi",
      primaryGenre: "Afro-Soul",
    });
    const pIndie = deriveOrganicArtistPalette({
      workspaceId: "ws_berlin_indie",
      artistName: "Klara",
      primaryGenre: "Indie Electronic",
    });
    const pHipHop = deriveOrganicArtistPalette({
      workspaceId: "ws_atl_hiphop",
      artistName: "Devon",
      primaryGenre: "Hip-Hop",
    });
    const pRnb = deriveOrganicArtistPalette({
      workspaceId: "ws_ldn_rnb",
      artistName: "Naomi",
      primaryGenre: "R&B Soul",
    });

    const palettes = [pAfro, pIndie, pHipHop, pRnb];
    for (const p of palettes) {
      assert.notEqual(p.primaryHex, "#FF1E1E");
      assert.notEqual(p.accentHex, "#FF1E1E");
      assert.notEqual(p.secondaryHex, "#FF1E1E");
    }
    const primarySet = new Set(palettes.map((p) => p.primaryHex));
    assert.ok(primarySet.size >= 3, "Distinct genres/artists must receive distinct primary palettes");
  });

  it("3 & 4. Unapproved Creative Identity is strictly ignored; Approved Identity (+ release-pinned version) is locked and applied", async () => {
    const { tokenA, wsA, adminToken } = await setupActors();

    // Seed an unapproved proposal directly with loud #FF1E1E corporate colors and unapproved marker
    db.updateArtistDNA(wsA, {
      creativeIdentityStatus: "pending_artist_approval",
      proposedVisualIdentity: {
        id: "vi_unapproved_draft",
        versionNumber: 1,
        directionName: "Unapproved Corporate Draft",
        colorPalette: {
          primary: "#FF1E1E",
          secondary: "#101010",
          accent: "#FF1E1E",
          background: "#0B0B0B",
        },
        preferredVisualFamilies: ["brutalist_typography"],
        avoidRules: ["Avoid bright magenta gradients"],
      },
    });
    await db.flushPersistence();

    const pendingCtx = resolveCreativeBrainContext({ workspaceId: wsA });
    assert.equal(pendingCtx.identityState, "pending_identity");
    assert.equal(pendingCtx.approvedIdentityVersionId, undefined);
    assert.notEqual(pendingCtx.palette.primaryHex, "#FF1E1E");
    assert.equal(pendingCtx.unapprovedDraftIdentityPresent, true);

    const pendingVars = generateCreativeBrainVariations({
      workspaceId: wsA,
      aspectRatio: "4:5",
      headline: "Organic Artist Test",
      subline: "Testing pending identity fallback.",
      count: 3,
    });
    assert.equal(pendingVars.context.identityState, "pending_identity");
    assert.notEqual(pendingVars.variations[0].palette.primaryHex, "#FF1E1E");

    // Verify brief generation also excludes unapproved identity draft
    let capturedInput = "";
    setContentProducerTextGeneratorForTesting(async ({ input }) => {
      capturedInput = input;
      return {
        ok: true,
        model: "mock-gemini-text",
        attempts: 1,
        estimatedInputTokens: 100,
        estimatedOutputTokens: 100,
        data: {
          objective: "stay_visible",
          pillarId: "identity_story",
          creativeConcept: "Acoustic studio diary concept",
          proposedHeadline: "Acoustic Diary",
          captionDraft: "Late session notes.",
          captionAlternatives: ["Studio update."],
          ctaText: "Listen now",
          hashtags: ["#AfroSoul"],
          visualDirection: "Warm gallery composition",
          visualFamily: "editorial_luxury",
          recommendedFormat: "graphic_card",
          targetAspectRatio: "4:5",
          platformSuitabilityNotes: [{ platform: "instagram", suitabilityNote: "Fits feed cleanly." }],
          requiredArtistMaterials: ["Artist bio"],
          missingMaterialsPrompt: "",
          recommendedProductionApproach: "SMART_TEMPLATE",
        },
      };
    });
    await generateStructuredContentBrief({
      workspaceId: wsA,
      userId: "u_test",
      title: "Studio Check",
      artistPrompt: "Introduce my acoustic direction to listeners.",
      targetPlatforms: ["instagram"],
      preferredAspectRatios: ["4:5"],
    });
    assert.ok(!capturedInput.includes("Unapproved Corporate Draft"));
    assert.ok(!capturedInput.includes("Avoid bright magenta gradients"));
    setContentProducerTextGeneratorForTesting(null);

    // Publish and Approve v1 via real Admin + Artist Governance endpoints
    const genRes = await apiFetch(`/api/admin/workspaces/${wsA}/creative-identity/generate`, {
      method: "POST",
      token: adminToken,
      body: {},
    });
    assert.equal(genRes.status, 200);
    const pubRes = await apiFetch(`/api/admin/workspaces/${wsA}/creative-identity/publish`, {
      method: "POST",
      token: adminToken,
      body: {
        direction: {
          ...genRes.json.visualIdentity,
          directionName: "Approved Terracotta Soul v1",
          colorPalette: {
            primary: "#C46D3B",
            secondary: "#261E1B",
            accent: "#E3B873",
            canvas: "#14100E",
          },
          preferredVisualFamilies: ["african_music_culture", "editorial_luxury"],
          imageryRules: ["Warm golden-hour editorial grain"],
          avoidRules: ["Avoid neon cyberpunk grids"],
        },
      },
    });
    assert.equal(pubRes.status, 200);

    // Artist approves via the real Creative Identity respond endpoint
    const approveRes = await apiFetch(`/api/workspaces/${wsA}/artist-dna/creative-identity/respond`, {
      method: "POST",
      token: tokenA,
      body: { decision: "approve", feedback: "Terracotta palette matches our vision." },
    });
    assert.equal(approveRes.status, 200);
    const versionId = approveRes.json.visualIdentity?.id;
    assert.ok(versionId);

    const approvedCtx = resolveCreativeBrainContext({
      workspaceId: wsA,
      pinnedIdentityVersionId: versionId,
    });
    assert.equal(approvedCtx.identityState, "approved");
    assert.equal(approvedCtx.approvedIdentityVersionId, versionId);
    assert.equal(approvedCtx.palette.primaryHex, "#C46D3B");
    assert.equal(approvedCtx.preferredVisualFamilies[0], "african_music_culture");
    assert.ok(approvedCtx.avoidRules.includes("Avoid neon cyberpunk grids"));
  });

  it("5. QC validator checks dimensions, contrast, empty headlines, 3000x3000 master exports, and unapproved identity locks", async () => {
    const rendered = await renderContentStudioDirectionPng({
      visualFamily: "contemporary_experimental",
      aspectRatio: "9:16",
      artistName: "Temson Cole",
      genre: "Afro-Soul",
      headline: "Lagos Late Night Acoustic",
      subline: "Recorded live on tape in Victoria Island.",
      ctaText: "LISTEN NOW",
      palette: {
        primaryHex: "#3E627A",
        secondaryHex: "#222B33",
        accentHex: "#DFB87E",
        canvasHex: "#0E1216",
        inkHex: "#F5F3EE",
      },
      identityState: "pending_identity",
    });
    assert.equal(rendered.width, 1080);
    assert.equal(rendered.height, 1920);
    assert.equal(rendered.qcReport.passed, true);

    // 3000x3000 master export QC check
    const masterBuf = await sharp({
      create: { width: 3000, height: 3000, channels: 4, background: { r: 16, g: 18, b: 22, alpha: 1 } },
    })
      .png()
      .toBuffer();
    const masterQc = validateCreativeCompositionQc({
      aspectRatio: "1:1",
      targetDimensions: { width: 3000, height: 3000 },
      identityState: "approved",
      approvedIdentityVersionId: "ci_v1",
      headline: "Master Album Cover",
      renderedBuffer: masterBuf,
    });
    assert.equal(masterQc.passed, true);
    assert.deepEqual(masterQc.actualDimensions, { width: 3000, height: 3000 });

    // Poor contrast + empty headline + pending identity missing lock should fail QC cleanly
    const badQc = validateCreativeCompositionQc({
      aspectRatio: "4:5",
      identityState: "pending_identity",
      approvedIdentityVersionId: "unapproved_draft_id",
      headline: "",
      plan: {
        id: "p_bad",
        variationIndex: 1,
        title: "Bad",
        rationale: "Bad",
        visualFamily: "editorial_luxury",
        aspectRatio: "4:5",
        identityState: "pending_identity",
        elements: {
          layoutStructureId: "split_editorial",
          typographySystemId: "typo_editorial_serif",
          headlineTreatmentId: "head_clean_editorial",
          imageCompositionId: "img_comp_typographic_void",
          portraitCropId: "crop_color_rich",
          backgroundTreatmentId: "bg_solid_matte",
          geometricShapeId: "geo_minimal_rules",
          graphicTextureId: "tex_film_grain",
          frameBorderId: "frame_hairline_inset",
          editorialGridId: "grid_12col_broadsheet",
          collageElementId: "col_none",
          stickerBadgeId: "badge_edition_stamp",
          musicElementId: "music_waveform_cadence",
          decorativeDetailId: "deco_crop_crosshairs",
          artistAccentId: "accent_monogram_rule",
          ctaBlockId: "cta_inline_rule",
          platformStructureId: "plat_4x5_portrait_feed",
          paletteBalance: "dark_dominant",
        },
        palette: {
          primaryHex: "#202020",
          secondaryHex: "#202020",
          accentHex: "#202020",
          canvasHex: "#181818",
          inkHex: "#242424", // Very low contrast against #181818!
        },
        diversityKey: "bad",
      },
    });
    assert.equal(badQc.passed, false);
    assert.ok(badQc.blockersCount >= 2);

    // Kinetic poster 1:1 WITH artist photo + 4-line headline: zero subline/music-motif overlap (AABB + rendered pixels)
    const testPhotoBuf = await sharp({
      create: { width: 800, height: 1000, channels: 4, background: { r: 64, g: 82, b: 96, alpha: 1 } },
    })
      .png()
      .toBuffer();
    const fourLineHeadline = "Midnight Acoustic Sessions Recorded Live In Lagos";
    const kpPlan = {
      id: "p_kp_stress",
      variationIndex: 1,
      title: "Kinetic Poster 1:1 Stress",
      rationale: "Stress test with photo and 4-line headline",
      visualFamily: "brutalist_typography" as const,
      aspectRatio: "1:1" as const,
      identityState: "approved" as const,
      approvedIdentityVersionId: "ci_v1",
      elements: {
        layoutStructureId: "kinetic_poster" as const,
        typographySystemId: "typo_condensed_grotesk" as const,
        headlineTreatmentId: "head_boxed_invert" as const,
        imageCompositionId: "img_comp_right_editorial" as const,
        portraitCropId: "crop_monochrome_contrast" as const,
        backgroundTreatmentId: "bg_diagonal_split" as const,
        geometricShapeId: "geo_angled_slabs" as const,
        graphicTextureId: "tex_halftone_dots" as const,
        frameBorderId: "frame_bold_poster" as const,
        editorialGridId: "grid_poster_asymmetric" as const,
        collageElementId: "col_none" as const,
        stickerBadgeId: "badge_edition_stamp" as const,
        musicElementId: "music_waveform_cadence" as const,
        decorativeDetailId: "deco_crop_crosshairs" as const,
        artistAccentId: "accent_monogram_rule" as const,
        ctaBlockId: "cta_solid_bar" as const,
        platformStructureId: "plat_1x1_album_square" as const,
        paletteBalance: "dark_dominant" as const,
      },
      palette: {
        primaryHex: "#1D6A59",
        secondaryHex: "#243832",
        accentHex: "#F7E7C4",
        canvasHex: "#0D1513",
        inkHex: "#F5F2EB",
      },
      diversityKey: "kp_stress_1x1",
    };
    const kpBoxes = computeLayoutBoundingBoxes({
      aspectRatio: "1:1",
      layoutStructureId: "kinetic_poster",
      musicElementId: "music_waveform_cadence",
      imageCompositionId: "img_comp_right_editorial",
      headline: fourLineHeadline,
      subline: "Recorded live on analog tape with brass and acoustic guitar in Victoria Island.",
      hasArtistPhoto: true,
    });
    const kpSub = kpBoxes.find((b) => b.id === "subline")!;
    const kpMotif = kpBoxes.find((b) => b.id === "music_motif")!;
    assert.ok(kpSub.y + kpSub.height < kpMotif.y, `Expected subline bottom (${kpSub.y + kpSub.height}) < musicMotif top (${kpMotif.y})`);

    const kpRendered = await renderContentStudioDirectionPng({
      visualFamily: "brutalist_typography",
      aspectRatio: "1:1",
      artistName: "Temson Cole",
      genre: "Afro-Soul",
      headline: fourLineHeadline,
      subline: "Recorded live on analog tape with brass and acoustic guitar in Victoria Island.",
      ctaText: "LISTEN NOW",
      palette: kpPlan.palette,
      artistPhotoBuffer: testPhotoBuf,
      compositionPlan: kpPlan,
      identityState: "approved",
      approvedIdentityVersionId: "ci_v1",
    });
    assert.equal(kpRendered.qcReport.passed, true, kpRendered.qcReport.summary);
    const kpBoundsCheck = kpRendered.qcReport.checks.find((c) => c.id === "qc_bounds");
    assert.equal(kpBoundsCheck?.status, "pass");

    // Verify rendered pixels in the music motif band contain no solid light subline-plate bleed
    const { data: kpPixels, info: kpInfo } = await sharp(kpRendered.buffer)
      .raw()
      .toBuffer({ resolveWithObject: true });
    let sublinePlatePixelsInMotifBand = 0;
    for (let y = kpMotif.y; y < kpMotif.y + kpMotif.height; y++) {
      for (let x = 72; x < kpInfo.width - 72; x++) {
        const idx = (y * kpInfo.width + x) * kpInfo.channels;
        const r = kpPixels[idx];
        const g = kpPixels[idx + 1];
        const b = kpPixels[idx + 2];
        // Subline plate fill is #F5F2EB (245, 242, 235); detect any large bright block inside the motif band
        if (Math.abs(r - 245) <= 4 && Math.abs(g - 242) <= 4 && Math.abs(b - 235) <= 4) {
          sublinePlatePixelsInMotifBand++;
        }
      }
    }
    assert.ok(
      sublinePlatePixelsInMotifBand < 1500,
      `Detected unexpected subline-plate pixels (${sublinePlatePixelsInMotifBand}) inside musicMotif band y=${kpMotif.y}..${kpMotif.y + kpMotif.height}`
    );

    // Explicit element bounding-box collision MUST fail qc_bounds
    const overlapQc = validateCreativeCompositionQc({
      aspectRatio: "1:1",
      identityState: "approved",
      approvedIdentityVersionId: "ci_v1",
      headline: "Overlap Test",
      plan: kpPlan,
      elementBoxes: [
        { id: "subline", label: "Subline Container", x: 58, y: 780, width: 948, height: 148 },
        { id: "music_motif", label: "Music Motif", x: 72, y: 874, width: 936, height: 52 },
      ],
    });
    assert.equal(overlapQc.passed, false);
    const overlapCheck = overlapQc.checks.find((c) => c.id === "qc_bounds");
    assert.equal(overlapCheck?.status, "fail");
    assert.match(overlapCheck?.detail || "", /overlaps/i);
    assert.match(overlapCheck?.detail || "", /Subline Container/);
    assert.match(overlapCheck?.detail || "", /Music Motif/);

    // Explicit canvas-overflow bounding box MUST fail qc_bounds
    const overflowQc = validateCreativeCompositionQc({
      aspectRatio: "1:1",
      identityState: "approved",
      approvedIdentityVersionId: "ci_v1",
      headline: "Overflow Test",
      plan: kpPlan,
      elementBoxes: [
        { id: "headline", label: "Headline Plate", x: 60, y: 980, width: 960, height: 160 },
      ],
    });
    assert.equal(overflowQc.passed, false);
    assert.equal(overflowQc.checks.find((c) => c.id === "qc_bounds")?.status, "fail");
    assert.match(overflowQc.checks.find((c) => c.id === "qc_bounds")?.detail || "", /exceeds 1080×1080/);

    // Low accent-on-primary contrast on kinetic_poster / bg_diagonal_split MUST fail QC
    const lowAccentPrimaryQc = validateCreativeCompositionQc({
      aspectRatio: "4:5",
      identityState: "approved",
      approvedIdentityVersionId: "ci_v1",
      headline: "Contrast Fail Accent",
      plan: {
        ...kpPlan,
        aspectRatio: "4:5",
        palette: {
          primaryHex: "#C85A32",
          secondaryHex: "#2C221E",
          accentHex: "#E4B363", // 2.2:1 against #C85A32 -> FAIL (< 3.0)
          canvasHex: "#120E0C",
          inkHex: "#F7F1E5",
        },
      },
    });
    assert.equal(lowAccentPrimaryQc.passed, false);
    assert.equal(lowAccentPrimaryQc.checks.find((c) => c.id === "qc_contrast_accent_primary")?.status, "fail");

    // Low white-on-primary contrast on experimental_modular / accent_initial_seal MUST fail QC
    const lowWhitePrimaryQc = validateCreativeCompositionQc({
      aspectRatio: "4:5",
      identityState: "approved",
      approvedIdentityVersionId: "ci_v1",
      headline: "Contrast Fail White",
      plan: {
        ...kpPlan,
        aspectRatio: "4:5",
        elements: {
          ...kpPlan.elements,
          layoutStructureId: "experimental_modular",
          backgroundTreatmentId: "bg_solid_matte",
          artistAccentId: "accent_initial_seal",
        },
        palette: {
          primaryHex: "#F5F0D0", // very light primary -> #FFFFFF text fails (< 3.0)
          secondaryHex: "#252A2E",
          accentHex: "#3E627A",
          canvasHex: "#0E1012",
          inkHex: "#F4F3F0",
        },
      },
    });
    assert.equal(lowWhitePrimaryQc.passed, false);
    assert.equal(lowWhitePrimaryQc.checks.find((c) => c.id === "qc_contrast_white_primary")?.status, "fail");
  });

  it("6. Simulated Gemini 429 Quota & 404 Model errors fail cleanly without retry storms, $0 cost, and offline fallback works", async () => {
    const { tokenA, wsA, adminToken } = await setupActors();

    const reqRes = await apiFetch(`/api/workspaces/${wsA}/content-studio/v2/requests`, {
      method: "POST",
      token: tokenA,
      body: {
        title: "Studio Session Update",
        artistPrompt: "Share a raw acoustic guitar clip story with listeners.",
        targetPlatforms: ["instagram"],
        preferredAspectRatios: ["4:5"],
      },
    });
    assert.equal(reqRes.status, 201);
    const startRes = await apiFetch(
      `/api/admin/content-studio/v2/workspaces/${wsA}/requests/${reqRes.json.request.id}/start-production`,
      { method: "POST", token: adminToken, body: {} }
    );
    const itemId = startRes.json.item.id as string;

    // 429 QUOTA_EXCEEDED check (1 attempt, zero retry storms, $0.00 recorded)
    let textAttempts = 0;
    setContentProducerTextGeneratorForTesting(async () => {
      textAttempts += 1;
      return {
        ok: false,
        configured: true,
        code: "QUOTA_EXCEEDED",
        status: 429,
        attempts: 1,
        error: "Gemini API quota exceeded (429 RESOURCE_EXHAUSTED). Please wait or check billing.",
      };
    });

    const aiCopyFail = await apiFetch(
      `/api/admin/content-studio/v2/workspaces/${wsA}/items/${itemId}/produce`,
      {
        method: "POST",
        token: adminToken,
        body: { mode: "ai_copy" },
      }
    );
    assert.equal(aiCopyFail.status, 429);
    assert.equal(aiCopyFail.json.code, "QUOTA_EXCEEDED");
    assert.equal(textAttempts, 1, "Must fail cleanly in 1 attempt without retry storm");

    // 404 MODEL_UNAVAILABLE check for AI image
    let imageAttempts = 0;
    setContentProducerImageGeneratorForTesting(async () => {
      imageAttempts += 1;
      return {
        ok: false,
        configured: true,
        code: "MODEL_UNAVAILABLE",
        status: 503,
        error: "Configured Gemini model not found or unavailable (404).",
      };
    });
    const aiImageFail = await apiFetch(
      `/api/admin/content-studio/v2/workspaces/${wsA}/items/${itemId}/produce`,
      {
        method: "POST",
        token: adminToken,
        body: { mode: "ai_image", aspectRatio: "4:5" },
      }
    );
    assert.equal(aiImageFail.status, 503);
    assert.equal(aiImageFail.json.code, "MODEL_UNAVAILABLE");
    assert.equal(imageAttempts, 1);

    // Offline Template Brain continues producing $0.00 deliverables seamlessly
    const offlineOk = await apiFetch(
      `/api/admin/content-studio/v2/workspaces/${wsA}/items/${itemId}/produce`,
      {
        method: "POST",
        token: adminToken,
        body: { mode: "creative_brain_composition", aspectRatio: "4:5" },
      }
    );
    assert.equal(offlineOk.status, 200);
    assert.equal(offlineOk.json.asset.providerId, "sharp_resvg");

    // Failed AI runs recorded $0.00 and did not consume daily run limit
    const wsInspect = await apiFetch(`/api/admin/content-studio/v2/workspaces/${wsA}`, {
      token: adminToken,
    });
    assert.equal(wsInspect.status, 200);
    assert.equal(wsInspect.json.aiUsageSummary.usedRunsToday, 0);
    assert.equal(wsInspect.json.aiUsageSummary.estimatedCostTodayUsd, 0);
    assert.equal(wsInspect.json.aiUsageSummary.failureCountTotal, 2);
  });

  it("7 & 8. AI governance config enforces toggles/RBAC, Artist DTOs strip internal Creative Brain fields, and release linkage is rejected", async () => {
    const { tokenA, wsA, tokenB, adminToken, supportToken } = await setupActors();

    // Support and Artist denied on /ai-config
    const supportCfg = await apiFetch(`/api/admin/content-studio/v2/ai-config`, { token: supportToken });
    assert.equal(supportCfg.status, 403);
    const artistCfg = await apiFetch(`/api/admin/content-studio/v2/ai-config`, { token: tokenA });
    assert.equal(artistCfg.status, 403);

    // Admin disables AI text generation cleanly
    const updateCfg = await apiFetch(`/api/admin/content-studio/v2/ai-config`, {
      method: "PUT",
      token: adminToken,
      body: { textGenerationEnabled: false, dailyRunLimitPerWorkspace: 5, dailyCostCapUsd: 1.0 },
    });
    assert.equal(updateCfg.status, 200);
    assert.equal(updateCfg.json.aiConfig.textGenerationEnabled, false);
    assert.equal(updateCfg.json.aiConfig.dailyRunLimitPerWorkspace, 5);

    // Create item -> produce via Creative Brain -> deliver -> inspect Artist DTOs
    const reqRes = await apiFetch(`/api/workspaces/${wsA}/content-studio/v2/requests`, {
      method: "POST",
      token: tokenA,
      body: {
        title: "Voice Memo Reflection",
        artistPrompt: "Turn a late night voice memo into an editorial graphic.",
        targetPlatforms: ["instagram"],
        preferredAspectRatios: ["4:5"],
      },
    });
    const startRes = await apiFetch(
      `/api/admin/content-studio/v2/workspaces/${wsA}/requests/${reqRes.json.request.id}/start-production`,
      { method: "POST", token: adminToken, body: {} }
    );
    const itemId = startRes.json.item.id as string;

    // Attempting ai_copy while paused returns 403 AI_TEXT_DISABLED cleanly
    const pausedCopy = await apiFetch(
      `/api/admin/content-studio/v2/workspaces/${wsA}/items/${itemId}/produce`,
      { method: "POST", token: adminToken, body: { mode: "ai_copy" } }
    );
    assert.equal(pausedCopy.status, 403);
    assert.equal(pausedCopy.json.code, "AI_TEXT_DISABLED");

    // Release linkage blocked on /variations
    const releaseBlock = await apiFetch(
      `/api/admin/content-studio/v2/workspaces/${wsA}/items/${itemId}/variations`,
      { method: "POST", token: adminToken, body: { releaseId: "rel_forbidden" } }
    );
    assert.equal(releaseBlock.status, 400);
    assert.equal(releaseBlock.json.code, "CONTENT_STUDIO_RELEASE_LINK_FORBIDDEN");

    // Render offline & deliver to artist
    await apiFetch(
      `/api/admin/content-studio/v2/workspaces/${wsA}/items/${itemId}/produce`,
      { method: "POST", token: adminToken, body: { mode: "creative_brain_composition", aspectRatio: "4:5" } }
    );
    await apiFetch(`/api/admin/content-studio/v2/workspaces/${wsA}/items/${itemId}/deliver`, {
      method: "POST",
      token: adminToken,
    });

    // Cross-workspace artist cannot read
    const crossList = await apiFetch(`/api/workspaces/${wsA}/content-studio/v2/items`, { token: tokenB });
    assert.ok(crossList.status === 403 || crossList.status === 404);

    // Artist DTO strips internal Creative Brain fields, QC reports, modelUsed, and costs
    const artistItems = await apiFetch(`/api/workspaces/${wsA}/content-studio/v2/items`, { token: tokenA });
    assert.equal(artistItems.status, 200);
    const dto = artistItems.json.items[0];
    assert.equal(dto.creativeBrainPlan, undefined);
    assert.equal(dto.creativeBrainPlanId, undefined);
    assert.equal(dto.lastQcReport, undefined);
    assert.equal(dto.estimatedCostUsd, undefined);
    assert.equal(dto.internalAdminNotes, undefined);
    assert.equal(dto.assets[0].qcReport, undefined);
    assert.equal(dto.assets[0].modelUsed, undefined);
    assert.equal(dto.qcPassed, true);

    const foundationRes = await apiFetch(`/api/workspaces/${wsA}/content-studio/v2/foundation`, {
      token: tokenA,
    });
    assert.equal(foundationRes.status, 200);
    assert.equal(foundationRes.json.creativeIdentityStatus, "pending_identity");
    assert.equal(foundationRes.json.visualFamilies.length, 8);
    assert.ok(crypto.createHash("sha256").update(dto.id).digest("hex").length === 64);
  });
});
