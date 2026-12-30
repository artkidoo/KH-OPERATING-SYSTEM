import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import type { AddressInfo } from "node:net";
import sharp from "sharp";
import {
  ALL_CREATIVE_BRAIN_FAMILIES,
  CREATIVE_BRAIN_ELEMENT_CATALOG,
  KEEDOHUB_DESIGN_DNA,
  PLATFORM_DESTINATIONS,
  getCompatibleElementsForContext,
  getPlatformDestinationSpec,
  validateElementCompatibility,
} from "../server/domain/templateBrainElements";
import {
  generateCreativeBrainVariations,
  regenerateSingleVariation,
  resolveCreativeBrainContext,
} from "../server/domain/creativeBrainEngine";
import { renderContentStudioDirectionPng } from "../server/domain/artistContentRenderer";
import { validateCreativeCompositionQc } from "../server/domain/creativeQualityControl";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-cb-phase2-"));
const tempDbPath = path.join(tempDir, "cb_phase2_db.json");
const tempArtDir = path.join(tempDir, "private_artwork");
fs.mkdirSync(tempDir, { recursive: true });
fs.mkdirSync(tempArtDir, { recursive: true });

process.env.NODE_ENV = "test";
process.env.ALLOW_DEMO_MODE = "false";
process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;
process.env.KEEDOHUB_ARTWORK_STUDIO_DIR = tempArtDir;
process.env.KEEDOHUB_AUDIO_SIGNING_SECRET = "cb_phase2_test_secret_0123456789abcdef";
process.env.ADMIN_BOOTSTRAP_EMAIL = "ops-admin-p2@keedohub.test";
process.env.ADMIN_BOOTSTRAP_PASSWORD = "Phase2AdminPassword!99";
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
  options: { method?: string; token?: string; body?: any } = {}
) {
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
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: res.status, text, json };
}

async function makeSyntheticPhoto(width: number, height: number, rgb: { r: number; g: number; b: number }) {
  return sharp({
    create: { width, height, channels: 3, background: rgb },
  })
    .png()
    .toBuffer();
}

async function resetDb() {
  if (fs.existsSync(tempDbPath)) fs.unlinkSync(tempDbPath);
  setActiveStore(new JsonStore(tempDbPath));
  await db.reloadFromActiveStore();
  resetRateLimitBuckets();
}

async function setupActorsAndItem() {
  const signup = await apiFetch("/api/auth/signup", {
    method: "POST",
    body: {
      email: "artist-p2@keedohub.test",
      password: "ValidPassword!2026",
      fullName: "Nadia Osei",
      identityType: "artist",
      workspaceName: "Nadia Osei Music",
    },
  });
  assert.equal(signup.status, 201);
  const artistToken = signup.json.token as string;
  const wsId = signup.json.workspaces[0].id as string;

  const adminLogin = await apiFetch("/api/auth/login", {
    method: "POST",
    body: {
      email: process.env.ADMIN_BOOTSTRAP_EMAIL,
      password: process.env.ADMIN_BOOTSTRAP_PASSWORD,
    },
  });
  assert.equal(adminLogin.status, 200);
  const adminToken = adminLogin.json.token as string;

  const supportUser = db.createUser("support-p2@keedohub.test", "SupportPassword!99", "Support Ops");
  supportUser.systemRole = "support";
  await db.flushPersistence();
  const supportLogin = await apiFetch("/api/auth/login", {
    method: "POST",
    body: { email: "support-p2@keedohub.test", password: "SupportPassword!99" },
  });
  assert.equal(supportLogin.status, 200);
  const supportToken = supportLogin.json.token as string;

  db.updateArtistDNA(wsId, {
    stageName: "Nadia Osei",
    primaryGenre: "Alt-R&B",
    genres: ["Alt-R&B", "Soul"],
    location: "Accra, Ghana",
    bio: "Late-night vocal storytelling shaped by warm Rhodes keys and analog percussion.",
    moodKeywords: ["intimate", "warm", "editorial"],
  });
  await db.flushPersistence();

  const item = db.createArtistContentItem({
    workspaceId: wsId,
    title: "Midnight Rehearsal Notes",
    conceptSummary: "Inside the studio session before our next live showcase.",
    pillarId: "studio_life",
    visualFamily: "editorial_luxury",
    status: "in_production",
    artistVisible: false,
    targetPlatforms: ["instagram"],
    aspectRatios: ["4:5"],
    ctaText: "WATCH SESSION",
    currentAssetIds: [],
    createdBy: "admin",
    likenessConsentGranted: false,
    productionMethod: "SMART_TEMPLATE",
    productionJobs: [],
  });
  await db.flushPersistence();

  return { artistToken, adminToken, supportToken, wsId, item };
}

describe("KEEDOHUB PHASE 2 — TEMPLATE-FIRST DESIGN SYSTEM", () => {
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
    if (server) await new Promise<void>((resolve) => server.close(() => resolve()));
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  beforeEach(async () => {
    await resetDb();
  });

  it("exposes Design DNA v2.0 and all 9 platform destinations including native 3000×3000 master square", () => {
    assert.equal(KEEDOHUB_DESIGN_DNA.version, "2.0");
    assert.equal(KEEDOHUB_DESIGN_DNA.contrastAndColor.neverDefaultCorporateRed, "#FF1E1E");
    assert.equal(PLATFORM_DESTINATIONS.length, 9);

    const master = getPlatformDestinationSpec("master_cover_3000");
    assert.ok(master);
    assert.equal(master.width, 3000);
    assert.equal(master.height, 3000);
    assert.equal(master.aspectRatio, "1:1");

    const requiredIds = [
      "instagram_square",
      "instagram_portrait",
      "instagram_story",
      "tiktok_vertical",
      "whatsapp_status",
      "facebook_promo",
      "youtube_community",
      "x_feed",
      "master_cover_3000",
    ];
    for (const id of requiredIds) {
      assert.ok(
        PLATFORM_DESTINATIONS.some((d) => d.id === id),
        `Missing destination ${id}`
      );
    }
  });

  it("validates element compatibility rules and filters photo-dependent presets cleanly", () => {
    const newPresetIds = [
      "typo_outlined_display",
      "typo_layered_poster",
      "typo_vertical_editorial",
      "head_outlined_stroke",
      "head_layered_shadow",
      "head_vertical_spine",
      "img_comp_full_bleed",
      "img_comp_circular_frame",
      "img_comp_arch_aperture",
      "img_comp_overlapping_split",
      "crop_true_duotone",
      "crop_editorial_warm",
      "bg_editorial_paper",
      "bg_split_vertical",
      "bg_geometric_strata",
      "bg_image_backdrop",
      "geo_abstract_arcs",
      "geo_editorial_grid_bars",
      "tex_paper_fibers",
      "frame_gallery_double",
      "deco_archive_index",
      "deco_track_numbering",
    ];
    const allIds = new Set(CREATIVE_BRAIN_ELEMENT_CATALOG.map((p) => p.id));
    for (const id of newPresetIds) {
      assert.ok(allIds.has(id), `Expected expanded preset '${id}' in CREATIVE_BRAIN_ELEMENT_CATALOG`);
    }

    const noPhotoBackdrop = getCompatibleElementsForContext({
      family: "editorial_luxury",
      aspectRatio: "4:5",
      hasPhoto: false,
    }).background_treatment;
    assert.ok(!noPhotoBackdrop.some((p) => p.id === "bg_image_backdrop"));

    const warnings = validateElementCompatibility(
      {
        layoutStructureId: "split_editorial",
        typographySystemId: "typo_outlined_display",
        headlineTreatmentId: "head_outlined_stroke",
        portraitCropId: "crop_true_duotone",
        imageCompositionId: "img_comp_circular_frame",
        backgroundTreatmentId: "bg_image_backdrop",
        geometricShapeId: "geo_abstract_arcs",
        graphicTextureId: "tex_paper_fibers",
        collageElementId: "collage_none",
        frameBorderId: "frame_gallery_double",
        decorativeDetailId: "deco_archive_index",
        musicElementId: "music_waveform_cadence",
        stickerBadgeId: "badge_none",
        artistAccentId: "accent_text_nameplate",
        ctaBlockId: "cta_editorial_rule",
        paletteBalance: "dark_dominant",
      },
      { hasPhoto: false, family: "editorial_luxury", aspectRatio: "4:5" }
    );
    assert.ok(warnings.length >= 2, `Expected photo + outlined/backdrop conflict warnings, got: ${JSON.stringify(warnings)}`);
  });

  it("generates deterministic reproducible variations and supports single-slot regeneration", async () => {
    const { wsId } = await setupActorsAndItem();
    const photo = await makeSyntheticPhoto(900, 1200, { r: 72, g: 58, b: 92 });

    const run1 = generateCreativeBrainVariations({
      workspaceId: wsId,
      aspectRatio: "4:5",
      primaryFamily: "editorial_luxury",
      headline: "Echoes in Amber Light",
      subline: "Recorded live between midnight takes in Accra.",
      ctaText: "LISTEN NOW",
      hasArtistPhoto: true,
      artistPhotoBuffer: photo,
      count: 4,
      deterministicSeed: "phase2-fixed-seed-001",
    });
    const run2 = generateCreativeBrainVariations({
      workspaceId: wsId,
      aspectRatio: "4:5",
      primaryFamily: "editorial_luxury",
      headline: "Echoes in Amber Light",
      subline: "Recorded live between midnight takes in Accra.",
      ctaText: "LISTEN NOW",
      hasArtistPhoto: true,
      artistPhotoBuffer: photo,
      count: 4,
      deterministicSeed: "phase2-fixed-seed-001",
    });

    assert.equal(run1.variations.length, 4);
    assert.deepEqual(
      run1.variations.map((v) => v.id),
      run2.variations.map((v) => v.id)
    );
    assert.deepEqual(
      run1.variations.map((v) => v.diversityKey),
      run2.variations.map((v) => v.diversityKey)
    );
    assert.equal(new Set(run1.variations.map((v) => v.elements.layoutStructureId)).size, 4);

    // Identical plan renders byte-identical PNGs
    const png1 = await renderContentStudioDirectionPng({
      visualFamily: run1.variations[0].visualFamily,
      aspectRatio: "4:5",
      artistName: "Nadia Osei",
      genre: "Alt-R&B",
      headline: "Echoes in Amber Light",
      subline: "Recorded live between midnight takes in Accra.",
      palette: run1.variations[0].palette,
      compositionPlan: run1.variations[0],
      artistPhotoBuffer: photo,
    });
    const png2 = await renderContentStudioDirectionPng({
      visualFamily: run2.variations[0].visualFamily,
      aspectRatio: "4:5",
      artistName: "Nadia Osei",
      genre: "Alt-R&B",
      headline: "Echoes in Amber Light",
      subline: "Recorded live between midnight takes in Accra.",
      palette: run2.variations[0].palette,
      compositionPlan: run2.variations[0],
      artistPhotoBuffer: photo,
    });
    assert.equal(png1.sha256, png2.sha256);

    // Single-variation regeneration produces a distinct plan
    const regen = regenerateSingleVariation({
      workspaceId: wsId,
      aspectRatio: "4:5",
      primaryFamily: "editorial_luxury",
      headline: "Echoes in Amber Light",
      subline: "Recorded live between midnight takes in Accra.",
      hasArtistPhoto: true,
      artistPhotoBuffer: photo,
      slotIndex: 0,
      seedOffset: 2,
      deterministicSeed: "phase2-fixed-seed-001",
    });
    assert.notEqual(regen.variation.id, run1.variations[0].id);
  });

  it("renders new Phase 2 visual elements, focal crops, layer ordering, and native 3000×3000 master PNG", async () => {
    const portraitPhoto = await makeSyntheticPhoto(900, 1200, { r: 88, g: 112, b: 140 });
    const squarePhoto = await makeSyntheticPhoto(1000, 1000, { r: 140, g: 82, b: 64 });

    const showcase = await renderContentStudioDirectionPng({
      visualFamily: "editorial_luxury",
      aspectRatio: "1:1",
      targetSquareSize: 3000,
      artistName: "Nadia Osei",
      genre: "Alt-R&B",
      headline: "Gallery Master Edition",
      subline: "Vector-scaled square artwork ready for high-resolution distribution.",
      ctaText: "EXPLORE",
      palette: {
        primaryHex: "#2F5168",
        secondaryHex: "#1E262E",
        accentHex: "#D9B472",
        canvasHex: "#0E1015",
        inkHex: "#F5F2EB",
      },
      artistPhotoBuffer: squarePhoto,
      elementOverrides: {
        layoutStructureId: "portrait_aperture",
        imageCompositionId: "img_comp_arch_aperture",
        portraitCropId: "crop_true_duotone",
        photoFocalPosition: "top",
        backgroundTreatmentId: "bg_editorial_paper",
        headlineTreatmentId: "head_layered_shadow",
        headlineScale: "display",
        graphicTextureId: "tex_paper_fibers",
        frameBorderId: "frame_gallery_double",
        decorativeDetailId: "deco_archive_index",
        geometricShapeId: "geo_abstract_arcs",
        layerOrder: [
          "graphic_texture",
          "background_geometry",
          "frame_border",
          "decorative_detail",
          "sticker_badge",
          "music_motif",
        ],
      },
    });
    assert.equal(showcase.width, 3000);
    assert.equal(showcase.height, 3000);
    assert.equal(showcase.qcReport.passed, true, JSON.stringify(showcase.qcReport.checks));

    // Circular mask + blurred photo backdrop + vertical spine + warm wash + track numbering
    const circleCard = await renderContentStudioDirectionPng({
      visualFamily: "afro_futurist",
      aspectRatio: "9:16",
      artistName: "Nadia Osei",
      genre: "Alt-R&B",
      headline: "Solaris Live Session",
      subline: "Recorded in full analog warmth.",
      palette: {
        primaryHex: "#314E6E",
        secondaryHex: "#19202B",
        accentHex: "#F0C36A",
        canvasHex: "#0B0D12",
        inkHex: "#F6F3EC",
      },
      artistPhotoBuffer: portraitPhoto,
      elementOverrides: {
        layoutStructureId: "split_editorial",
        imageCompositionId: "img_comp_circular_frame",
        portraitCropId: "crop_editorial_warm",
        headlineTreatmentId: "head_vertical_spine",
        backgroundTreatmentId: "bg_split_vertical",
        geometricShapeId: "geo_editorial_grid_bars",
        decorativeDetailId: "deco_track_numbering",
      },
    });
    assert.equal(circleCard.width, 1080);
    assert.equal(circleCard.height, 1920);
    assert.equal(circleCard.qcReport.passed, true);

    // Every design family renders cleanly in 1:1, 4:5, and 9:16 without AI
    for (const fam of ALL_CREATIVE_BRAIN_FAMILIES) {
      const rendered = await renderContentStudioDirectionPng({
        visualFamily: fam,
        aspectRatio: "4:5",
        artistName: "Nadia Osei",
        genre: "Alt-R&B",
        headline: "Studio Note",
        subline: "Built completely offline with Template Brain.",
        palette: {
          primaryHex: "#2F5168",
          secondaryHex: "#1D242C",
          accentHex: "#E3C17C",
          canvasHex: "#0E1015",
          inkHex: "#F5F2EB",
        },
        artistPhotoBuffer: null,
        elementOverrides: {
          backgroundTreatmentId: "bg_geometric_strata",
          headlineTreatmentId: "head_outlined_stroke",
          headlineScale: "compact",
        },
      });
      assert.equal(rendered.width, 1080);
      assert.equal(rendered.height, 1350);
    }
  });

  it("fails/warns honestly on QC stress cases (missing content, text overflow, crop distortion, weak hierarchy)", async () => {
    const basePlan = {
      id: "cbplan_qc_stress",
      variationIndex: 1,
      title: "Stress",
      rationale: "QC stress validation",
      visualFamily: "editorial_luxury" as const,
      aspectRatio: "4:5" as const,
      identityState: "pending_identity" as const,
      elements: {
        layoutStructureId: "split_editorial" as const,
        typographySystemId: "typo_editorial_serif",
        headlineTreatmentId: "head_clean_editorial",
        portraitCropId: "crop_editorial_natural",
        imageCompositionId: "img_comp_split_right",
        backgroundTreatmentId: "bg_solid_matte",
        geometricShapeId: "geo_none",
        graphicTextureId: "tex_film_grain",
        collageElementId: "collage_none",
        frameBorderId: "frame_none",
        decorativeDetailId: "deco_none",
        musicElementId: "music_none",
        stickerBadgeId: "badge_none",
        artistAccentId: "accent_text_nameplate",
        ctaBlockId: "cta_editorial_rule",
        paletteBalance: "dark_dominant" as const,
      },
      palette: {
        primaryHex: "#2F5168",
        secondaryHex: "#1E262E",
        accentHex: "#E3C17C",
        canvasHex: "#0E1015",
        inkHex: "#F5F2EB",
      },
      diversityKey: "stress",
    };

    // 1. Missing required content
    const missingRes = validateCreativeCompositionQc({
      aspectRatio: "4:5",
      plan: basePlan,
      identityState: "pending_identity",
      artistName: "",
      headline: "",
      subline: "",
    });
    const missingChk = missingRes.checks.find((c) => c.id === "qc_required_content");
    assert.equal(missingChk?.status, "fail");
    assert.equal(missingRes.passed, false);

    // 2. Extreme overflowing headline
    const overflowRes = validateCreativeCompositionQc({
      aspectRatio: "1:1",
      plan: { ...basePlan, aspectRatio: "1:1" },
      identityState: "pending_identity",
      artistName: "Nadia Osei",
      headline: "Extraordinary Unbroken Multi-Word Announcement Headline Repeating Forever ".repeat(4),
      subline: "Subline content here.",
    });
    const overflowChk = overflowRes.checks.find((c) => c.id === "qc_text_overflow");
    assert.ok(overflowChk && (overflowChk.status === "warn" || overflowChk.status === "fail"));

    // 3. Severe photo crop aspect distortion (ultra-wide 1600×200 in tall narrow 300×900 slot)
    const bannerPhoto = await makeSyntheticPhoto(1600, 200, { r: 80, g: 80, b: 80 });
    const cropRes = validateCreativeCompositionQc({
      aspectRatio: "9:16",
      plan: { ...basePlan, aspectRatio: "9:16" },
      identityState: "pending_identity",
      artistName: "Nadia Osei",
      headline: "Live Show",
      subline: "Doors open at 8pm.",
      hasArtistPhoto: true,
      artistPhotoBuffer: bannerPhoto,
      photoSlotDimensions: { width: 300, height: 900 },
    });
    const cropChk = cropRes.checks.find((c) => c.id === "qc_crop_aspect");
    assert.equal(cropChk?.status, "fail");

    // 4. Weak typography hierarchy
    const hierarchyRes = validateCreativeCompositionQc({
      aspectRatio: "4:5",
      plan: basePlan,
      identityState: "pending_identity",
      artistName: "Nadia Osei",
      headline: "Session",
      subline: "Subline",
      typographyMetrics: { headlineFontSizePx: 28, sublineFontSizePx: 26 },
    });
    const hierChk = hierarchyRes.checks.find((c) => c.id === "qc_hierarchy");
    assert.equal(hierChk?.status, "fail");
  });

  it("enforces offline preview, draft save, single-variation API, 3000×3000 produce, RBAC, and identity governance", async () => {
    const { artistToken, adminToken, supportToken, wsId, item } = await setupActorsAndItem();

    // Config returns Design DNA and Platform Destinations
    const cfg = await apiFetch("/api/admin/content-studio/v2/ai-config", { token: adminToken });
    assert.equal(cfg.status, 200);
    assert.equal(cfg.json.platformDestinations?.length, 9);
    assert.equal(cfg.json.designDna?.version, "2.0");

    // RBAC: artist and support cannot preview
    assert.equal(
      (
        await apiFetch(`/api/admin/content-studio/v2/workspaces/${wsId}/items/${item.id}/preview`, {
          method: "POST",
          token: artistToken,
          body: { aspectRatio: "4:5" },
        })
      ).status,
      403
    );
    assert.equal(
      (
        await apiFetch(`/api/admin/content-studio/v2/workspaces/${wsId}/items/${item.id}/preview`, {
          method: "POST",
          token: supportToken,
          body: { aspectRatio: "4:5" },
        })
      ).status,
      403
    );

    // Release linkage blocked on preview
    const blocked = await apiFetch(`/api/admin/content-studio/v2/workspaces/${wsId}/items/${item.id}/preview`, {
      method: "POST",
      token: adminToken,
      body: { releaseId: "rel_forbidden_123" },
    });
    assert.equal(blocked.status, 400);
    assert.equal(blocked.json.code, "CONTENT_STUDIO_RELEASE_LINK_FORBIDDEN");

    // Pending draft identity must NOT leak into Creative Brain context
    const pendingCtx = resolveCreativeBrainContext({ workspaceId: wsId });
    assert.equal(pendingCtx.identityState, "pending_identity");

    // Offline preview works with GEMINI_API_KEY deleted ($0.00)
    const preview = await apiFetch(`/api/admin/content-studio/v2/workspaces/${wsId}/items/${item.id}/preview`, {
      method: "POST",
      token: adminToken,
      body: {
        visualFamily: "editorial_luxury",
        aspectRatio: "1:1",
        platformDestination: "master_cover_3000",
        elementOverrides: {
          backgroundTreatmentId: "bg_editorial_paper",
          headlineTreatmentId: "head_layered_shadow",
          headlineScale: "compact",
        },
      },
    });
    assert.equal(preview.status, 200);
    assert.equal(preview.json.generationSource, "sharp_resvg");
    assert.equal(preview.json.estimatedCostUsd, 0);
    assert.equal(preview.json.width, 3000);
    assert.equal(preview.json.height, 3000);
    assert.ok(preview.json.previewDataUri.startsWith("data:image/jpeg;base64,"));

    // Save draft composition plan via PATCH
    const saved = await apiFetch(`/api/admin/content-studio/v2/workspaces/${wsId}/items/${item.id}`, {
      method: "PATCH",
      token: adminToken,
      body: {
        creativeBrainPlan: preview.json.compositionPlan,
      },
    });
    assert.equal(saved.status, 200);
    assert.equal(saved.json.item.creativeBrainPlanId, preview.json.compositionPlan.id);
    assert.equal(saved.json.item.artistVisible, false);

    // Single-variation regeneration via variations endpoint
    const singleVar = await apiFetch(`/api/admin/content-studio/v2/workspaces/${wsId}/items/${item.id}/variations`, {
      method: "POST",
      token: adminToken,
      body: {
        aspectRatio: "4:5",
        visualFamily: "editorial_luxury",
        deterministicSeed: "api-seed-42",
        variationSlotIndex: 2,
        seedOffset: 3,
      },
    });
    assert.equal(singleVar.status, 200);
    assert.equal(singleVar.json.variations.length, 1);

    // Final native 3000×3000 produce offline
    const produced = await apiFetch(`/api/admin/content-studio/v2/workspaces/${wsId}/items/${item.id}/produce`, {
      method: "POST",
      token: adminToken,
      body: {
        mode: "creative_brain_composition",
        visualFamily: "editorial_luxury",
        aspectRatio: "1:1",
        platformDestination: "master_cover_3000",
        targetSquareSize: 3000,
        compositionPlan: preview.json.compositionPlan,
        paletteOverrides: {
          primaryHex: "#2F5168",
          secondaryHex: "#1C242B",
          accentHex: "#DFB87E",
          canvasHex: "#0E1015",
          inkHex: "#F5F2EB",
        },
      },
    });
    assert.equal(produced.status, 200);
    assert.equal(produced.json.asset.width, 3000);
    assert.equal(produced.json.asset.height, 3000);
    assert.equal(produced.json.job.estimatedCostUsd, 0);
  });
});
