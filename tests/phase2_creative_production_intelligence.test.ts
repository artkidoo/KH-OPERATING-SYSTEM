import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it, before, after } from "node:test";
import sharp from "sharp";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "kh-phase2-cp-"));
const tempDbPath = path.join(tempDir, "phase2_db.json");
process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;
process.env.NODE_ENV = "test";
process.env.KEEDOHUB_PRIVATE_AUDIO_DIR = path.join(tempDir, "private_audio");

let db: typeof import("../server/db.js").db;
let resetActiveStore: typeof import("../server/db/persistence.js").resetActiveStore;
let BUILTIN_DESIGN_MASTERS: typeof import("../server/domain/designMasterRegistry.js").BUILTIN_DESIGN_MASTERS;
let DESIGN_MASTER_FAMILIES: typeof import("../server/domain/designMasterRegistry.js").DESIGN_MASTER_FAMILIES;
let getDesignMasterById: typeof import("../server/domain/designMasterRegistry.js").getDesignMasterById;
let getDesignMasterRegistrySummary: typeof import("../server/domain/designMasterRegistry.js").getDesignMasterRegistrySummary;
let getDesignMasterUsageHistory: typeof import("../server/domain/designMasterRegistry.js").getDesignMasterUsageHistory;
let queryDesignMasters: typeof import("../server/domain/designMasterRegistry.js").queryDesignMasters;
let registerCustomDesignMaster: typeof import("../server/domain/designMasterRegistry.js").registerCustomDesignMaster;
let resolveActiveReplacementMaster: typeof import("../server/domain/designMasterRegistry.js").resolveActiveReplacementMaster;
let updateDesignMasterStatus: typeof import("../server/domain/designMasterRegistry.js").updateDesignMasterStatus;
let validateDesignMasterSpec: typeof import("../server/domain/designMasterRegistry.js").validateDesignMasterSpec;
let checkAndRecordProductionUsage: typeof import("../server/domain/templateSelectionIntelligence.js").checkAndRecordProductionUsage;
let getProductionCostGovernance: typeof import("../server/domain/templateSelectionIntelligence.js").getProductionCostGovernance;
let recommendContentStudioMasters: typeof import("../server/domain/templateSelectionIntelligence.js").recommendContentStudioMasters;
let recordCampaignSelectionUsage: typeof import("../server/domain/templateSelectionIntelligence.js").recordCampaignSelectionUsage;
let selectCampaignDesignDirection: typeof import("../server/domain/templateSelectionIntelligence.js").selectCampaignDesignDirection;
let updateProductionCostGovernance: typeof import("../server/domain/templateSelectionIntelligence.js").updateProductionCostGovernance;

import {
  clearDesignMasterRenderCache,
  getDesignMasterRenderCacheStats,
  renderDesignMasterPngAsync,
} from "../server/domain/designMasterRenderer.js";
import { validateAssetProductionQc } from "../server/domain/creativeQualityControl.js";
import {
  detectReleaseLinkageInPayload,
  doesDownloadMarkContentPublished,
  getContentStudioFoundationReadiness,
} from "../server/domain/artistContentStudioV2.js";
import { inspectCoverImageBuffer } from "../server/audio/imageInspector.js";

describe("Phase 2 — Creative Production & Template Intelligence", () => {
  const wsId = "ws_phase2_artist_01";
  let samplePhotoPng: Buffer;

  before(async () => {
    const persistenceMod = await import("../server/db/persistence.js");
    resetActiveStore = persistenceMod.resetActiveStore;
    persistenceMod.setActiveStore(new persistenceMod.JsonStore(tempDbPath));
    db = (await import("../server/db.js")).db;
    const registryMod = await import("../server/domain/designMasterRegistry.js");
    BUILTIN_DESIGN_MASTERS = registryMod.BUILTIN_DESIGN_MASTERS;
    DESIGN_MASTER_FAMILIES = registryMod.DESIGN_MASTER_FAMILIES;
    getDesignMasterById = registryMod.getDesignMasterById;
    getDesignMasterRegistrySummary = registryMod.getDesignMasterRegistrySummary;
    getDesignMasterUsageHistory = registryMod.getDesignMasterUsageHistory;
    queryDesignMasters = registryMod.queryDesignMasters;
    registerCustomDesignMaster = registryMod.registerCustomDesignMaster;
    resolveActiveReplacementMaster = registryMod.resolveActiveReplacementMaster;
    updateDesignMasterStatus = registryMod.updateDesignMasterStatus;
    validateDesignMasterSpec = registryMod.validateDesignMasterSpec;
    const intelMod = await import("../server/domain/templateSelectionIntelligence.js");
    checkAndRecordProductionUsage = intelMod.checkAndRecordProductionUsage;
    getProductionCostGovernance = intelMod.getProductionCostGovernance;
    recommendContentStudioMasters = intelMod.recommendContentStudioMasters;
    recordCampaignSelectionUsage = intelMod.recordCampaignSelectionUsage;
    selectCampaignDesignDirection = intelMod.selectCampaignDesignDirection;
    updateProductionCostGovernance = intelMod.updateProductionCostGovernance;
    await db.initialize();
    samplePhotoPng = await sharp({
      create: { width: 900, height: 1200, channels: 4, background: { r: 64, g: 88, b: 120, alpha: 1 } },
    })
      .png()
      .toBuffer();

    db.updatePlatformSettings({ creativeProductionRegistry: undefined, productionCostGovernanceConfig: undefined, productionCostGovernanceUsage: undefined } as any);
    clearDesignMasterRenderCache();
  });

  after(() => {
    try {
      resetActiveStore?.();
      fs.rmSync(tempDir, { recursive: true, force: true });
    } catch {
      /* ignore cleanup */
    }
  });

  it("1. ships 50 distinct active Design Masters across 7 families with unique archetypes", () => {
    assert.equal(BUILTIN_DESIGN_MASTERS.length, 50);
    assert.equal(DESIGN_MASTER_FAMILIES.length, 7);

    const ids = new Set<string>();
    const archetypes = new Set<string>();
    const countsByFamily: Record<string, number> = {};

    for (const m of BUILTIN_DESIGN_MASTERS) {
      assert.ok(!ids.has(m.id), `Duplicate master id: ${m.id}`);
      ids.add(m.id);
      assert.ok(!archetypes.has(m.composition.archetype), `Duplicate archetype: ${m.composition.archetype}`);
      archetypes.add(m.composition.archetype);
      assert.equal(m.status, "active");
      assert.match(m.version, /^\d+\.\d+\.\d+$/);
      assert.ok(m.supportedDimensions.length > 0);
      assert.ok(m.supportedPlatforms.length > 0);
      assert.ok(m.fallbackBehavior.length > 15);
      countsByFamily[m.family] = (countsByFamily[m.family] || 0) + 1;
    }

    assert.equal(countsByFamily.editorial_luxury, 8);
    assert.equal(countsByFamily.cinematic_portrait, 8);
    assert.equal(countsByFamily.brutalist_typography, 8);
    assert.equal(countsByFamily.contemporary_collage, 8);
    assert.equal(countsByFamily.minimalist_music, 8);
    assert.equal(countsByFamily.african_music_culture, 5);
    assert.equal(countsByFamily.experimental_alternative, 5);
  });

  it("2. supports indexed pagination, custom registration, versioning, deprecation, and usage history", () => {
    const page1 = queryDesignMasters({ family: "editorial_luxury", page: 1, pageSize: 5 });
    assert.equal(page1.total, 8);
    assert.equal(page1.items.length, 5);
    assert.equal(page1.totalPages, 2);

    const badSpec = validateDesignMasterSpec({ id: "X", name: "a" });
    assert.equal(badSpec.valid, false);
    assert.ok(badSpec.errors.length >= 2);

    const custom = registerCustomDesignMaster(
      {
        ...BUILTIN_DESIGN_MASTERS[0],
        id: "custom_test_master_01",
        name: "Custom Studio Monograph",
        status: "draft",
        version: "1.0.0",
      },
      "admin_test"
    );
    assert.equal(custom.status, "draft");
    assert.equal(getDesignMasterById("custom_test_master_01")?.status, "draft");

    const bumped = updateDesignMasterStatus({
      templateId: "custom_test_master_01",
      status: "deprecated",
      deprecatedById: "ed_lux_01",
      bumpVersion: "minor",
      actorId: "admin_test",
      note: "Superseded by Atelier Broadsheet",
    });
    assert.equal(bumped.version, "1.1.0");
    assert.equal(bumped.status, "deprecated");
    assert.equal(resolveActiveReplacementMaster("custom_test_master_01")?.id, "ed_lux_01");

    const summary = getDesignMasterRegistrySummary();
    assert.equal(summary.totalMasters, 51);
    assert.equal(summary.countsByStatus.deprecated, 1);
  });

  it("3. selects deterministically at campaign level, honors identity fallback, prevents repetition, and supports overrides", () => {
    const deliverables = [
      { key: "cover_art_direction", stage: "foundation" as const },
      { key: "presave_smartlink_hero", stage: "foundation" as const },
      { key: "release_date_announcement", stage: "pre_release" as const },
      { key: "out_now_hero_poster", stage: "release_day" as const },
      { key: "lyric_spotlight_card", stage: "post_release" as const },
    ];

    const d1 = selectCampaignDesignDirection({
      workspaceId: wsId,
      releaseId: "rel_001",
      genre: "Afrobeats",
      objective: "launch_single",
      hasReleaseArtwork: true,
      deliverableKeys: deliverables,
    });
    const d2 = selectCampaignDesignDirection({
      workspaceId: wsId,
      releaseId: "rel_001",
      genre: "Afrobeats",
      objective: "launch_single",
      hasReleaseArtwork: true,
      deliverableKeys: deliverables,
    });

    // Deterministic reproducibility
    assert.equal(d1.decisionId, d2.decisionId);
    assert.equal(d1.selectedFamily, d2.selectedFamily);
    assert.equal(d1.leadMasterId, d2.leadMasterId);
    assert.equal(d1.identityStatus, "fallback_no_approved_identity");
    assert.match(d1.identityNotice, /No artist-approved Creative Identity/i);

    // Campaign-level coherence: all deliverables share ONE family with varied masters
    assert.equal(d1.deliverableAssignments.length, 5);
    assert.ok(d1.deliverableAssignments.every((a) => a.family === d1.selectedFamily));
    const uniqueAssigned = new Set(d1.deliverableAssignments.map((a) => a.templateId));
    assert.ok(uniqueAssigned.size >= 3, "Expected varied masters inside the same campaign family");

    // Idempotency: recording the exact same release run twice creates only one entry
    recordCampaignSelectionUsage(d1, "admin_test");
    recordCampaignSelectionUsage(d1, "admin_test");
    assert.equal(getDesignMasterUsageHistory({ workspaceId: wsId }).length, 1);

    // Repetition prevention: record 2 additional distinct campaigns using d1.selectedFamily -> next shifts away
    recordCampaignSelectionUsage({ ...d1, releaseId: "rel_hist_2" }, "admin_test");
    recordCampaignSelectionUsage({ ...d1, releaseId: "rel_hist_3" }, "admin_test");
    assert.ok(getDesignMasterUsageHistory({ workspaceId: wsId }).length >= 3);

    const dAfterRepeat = selectCampaignDesignDirection({
      workspaceId: wsId,
      releaseId: "rel_002",
      genre: "Afrobeats",
      objective: "launch_single",
      hasReleaseArtwork: true,
      deliverableKeys: deliverables,
    });
    assert.notEqual(dAfterRepeat.selectedFamily, d1.selectedFamily);
    assert.ok(dAfterRepeat.avoidedFamilies.includes(d1.selectedFamily));

    // Manual override following deprecation pointer
    const ov = selectCampaignDesignDirection({
      workspaceId: wsId,
      releaseId: "rel_003",
      overrideTemplateId: "custom_test_master_01",
      deliverableKeys: deliverables,
    });
    assert.equal(ov.selectionMode, "admin_override");
    assert.equal(ov.leadMasterId, "ed_lux_01");
  });

  it("4. renders real multi-format PNGs across all 7 families with caching, image fit, and unsupported-format guards", async () => {
    const samplePerFamily = [
      { id: "ed_lux_01", ratio: "4:5" as const, w: 1080, h: 1350 },
      { id: "cin_por_01", ratio: "9:16" as const, w: 1080, h: 1920 },
      { id: "bru_typ_01", ratio: "1:1" as const, w: 1080, h: 1080 },
      { id: "con_col_01", ratio: "4:5" as const, w: 1080, h: 1350 },
      { id: "min_mus_01", ratio: "16:9" as const, w: 1280, h: 720 },
      { id: "afr_cul_01", ratio: "4:5" as const, w: 1080, h: 1350 },
      { id: "exp_alt_02", ratio: "1:1" as const, w: 1080, h: 1080 },
    ];

    const renderInputBase = {
      artistName: "Tayo Adeyemi",
      headline: "Midnight Over Ikoyi",
      subline: "New single out Friday — live instrumentation & nocturnal groove.",
      ctaText: "Listen Now",
      palette: { bgHex: "#12151E", primaryHex: "#243044", secondaryHex: "#354663", accentHex: "#E2A958" },
      artistPhotoBuffer: samplePhotoPng,
      identityStatus: "approved" as const,
      approvedIdentityVersionId: "ci_v1",
    };

    for (const sample of samplePerFamily) {
      const rendered = await renderDesignMasterPngAsync({
        ...renderInputBase,
        templateId: sample.id,
        aspectRatio: sample.ratio,
      });
      const inspected = inspectCoverImageBuffer(rendered.buffer, { declaredMime: "image/png" });
      assert.equal(inspected.ok, true, `${sample.id} failed PNG inspection`);
      assert.equal(inspected.width, sample.w);
      assert.equal(inspected.height, sample.h);
      assert.equal(rendered.qcReport.passed, true, `${sample.id} failed QC: ${rendered.qcReport.summary}`);
    }

    // Cache hit verification
    const first = await renderDesignMasterPngAsync({
      ...renderInputBase,
      templateId: "afr_cul_01",
      aspectRatio: "4:5",
    });
    assert.equal(first.cacheHit, true);
    const stats = getDesignMasterRenderCacheStats();
    assert.ok(stats.hits >= 1);
    assert.ok(stats.totalRenders >= 7);

    // Unsupported format explicitly rejected (ed_lux_07 does not support 16:9)
    await assert.rejects(
      () =>
        renderDesignMasterPngAsync({
          ...renderInputBase,
          templateId: "ed_lux_07",
          aspectRatio: "16:9",
        }),
      (err: any) => err.code === "UNSUPPORTED_FORMAT" && err.statusCode === 400
    );

    // Deprecated template blocked for production unless allowNonActive=true
    await assert.rejects(
      () =>
        renderDesignMasterPngAsync({
          ...renderInputBase,
          templateId: "custom_test_master_01",
          aspectRatio: "4:5",
        }),
      (err: any) => err.code === "TEMPLATE_NOT_ACTIVE" && err.statusCode === 409
    );
  });

  it("5. runs deterministic 11-category production QC and blocks auto-approval by AI", () => {
    const qcFail = validateAssetProductionQc({
      templateId: "ed_lux_01",
      aspectRatio: "16:9",
      supportedAspectRatios: ["1:1", "4:5"],
      expectedWidth: 1080,
      expectedHeight: 1350,
      requiresAsset: true,
      hasAsset: false,
      artistName: "",
      headline: "",
      releaseTitle: "Wrong Title",
      expectedReleaseTitle: "Correct Title",
      bgHex: "#111111",
      inkHex: "#222222",
      safeMarginPct: { top: 2, right: 2, bottom: 2, left: 2 },
      aiSuggestions: ["Try brighter headline accent"],
    });
    assert.equal(qcFail.source, "deterministic");
    assert.equal(qcFail.autoApprovedByAi, false);
    assert.equal(qcFail.requiresHumanApproval, true);
    assert.equal(qcFail.passed, false);
    assert.ok(qcFail.blockersCount >= 5);
    assert.equal(qcFail.checks.length, 11);
    assert.deepEqual(qcFail.aiSuggestions, ["Try brighter headline accent"]);
  });

  it("6. integrates Artist Content Studio V2 without merging release/campaign records", () => {
    const readiness = getContentStudioFoundationReadiness();
    assert.ok(readiness.designMasterFoundation.totalMasters >= 50);
    assert.equal(readiness.designMasterFoundation.familyCount, 7);
    assert.equal(doesDownloadMarkContentPublished(), false);
    assert.equal(detectReleaseLinkageInPayload({ pillarId: "identity_story", headline: "Studio update" }), null);
    assert.equal(detectReleaseLinkageInPayload({ nested: { releaseId: "rel_123" } }), "releaseId");

    const rec = recommendContentStudioMasters({
      workspaceId: wsId,
      pillarId: "behind_the_music",
      aspectRatio: "4:5",
      hasArtistPhoto: true,
      limit: 4,
    });
    assert.ok(rec.recommendedMasters.length > 0);
    assert.equal(rec.decision.releaseId, undefined);
    assert.equal(rec.decision.productionType, "content_studio");
  });

  it("7. enforces AI and render-job cost governance caps", () => {
    updateProductionCostGovernance({
      maxDailyAiCallsGlobal: 2,
      maxDailyAiCallsPerWorkspace: 1,
      maxDailyRenderJobsPerWorkspace: 2,
      allowAiDirectionRecommendations: true,
    });
    assert.equal(checkAndRecordProductionUsage({ kind: "ai_call", workspaceId: "ws_cost_a", estimatedTokens: 500, estimatedCostUsd: 0.001 }).allowed, true);
    const wsBlocked = checkAndRecordProductionUsage({ kind: "ai_call", workspaceId: "ws_cost_a", estimatedTokens: 500, estimatedCostUsd: 0.001 });
    assert.equal(wsBlocked.allowed, false);
    assert.match(wsBlocked.reason || "", /Workspace daily AI call cap/i);

    assert.equal(checkAndRecordProductionUsage({ kind: "render_job", workspaceId: "ws_cost_b" }).allowed, true);
    assert.equal(checkAndRecordProductionUsage({ kind: "render_job", workspaceId: "ws_cost_b" }).allowed, true);
    assert.equal(checkAndRecordProductionUsage({ kind: "render_job", workspaceId: "ws_cost_b" }).allowed, false);

    const gov = getProductionCostGovernance();
    assert.ok(gov.usage.blockedCount >= 2);
  });
});
