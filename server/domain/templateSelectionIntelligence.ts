import crypto from "node:crypto";
import { db } from "../db.js";
import { getApprovedCreativeIdentity } from "./creativeIdentityGovernance.js";
import {
  DESIGN_MASTER_FAMILIES,
  DESIGN_MASTER_FAMILY_MAP,
  getAllActiveDesignMasters,
  getDesignMasterById,
  getDesignMasterUsageHistory,
  recordDesignMasterUsage,
  resolveActiveReplacementMaster,
  type DesignMasterAspectRatio,
  type DesignMasterFamilyId,
  type DesignMasterProductionType,
  type DesignMasterSpec,
} from "./designMasterRegistry.js";

export type CampaignObjective =
  | "launch_single"
  | "album_rollout"
  | "audience_growth"
  | "visual_storytelling"
  | "cultural_moment"
  | "press_editorial";

export interface CampaignSelectionRequest {
  workspaceId: string;
  releaseId?: string;
  productionType?: DesignMasterProductionType;
  objective?: CampaignObjective;
  genre?: string;
  moodHints?: string[];
  requiredAspectRatio?: DesignMasterAspectRatio;
  hasReleaseArtwork?: boolean;
  hasArtistPhoto?: boolean;
  deliverableKeys?: Array<{ key: string; stage?: "foundation" | "pre_release" | "release_day" | "post_release" | "evergreen" }>;
  overrideFamily?: DesignMasterFamilyId;
  overrideTemplateId?: string;
  seed?: number;
  repetitionLookbackCount?: number;
}

export interface FamilySelectionScore {
  familyId: DesignMasterFamilyId;
  familyName: string;
  score: number;
  recentUseCount: number;
  repetitionPenalty: number;
  reasons: string[];
}

export interface DeliverableMasterAssignment {
  key: string;
  stage: string;
  templateId: string;
  templateName: string;
  templateVersion: string;
  family: DesignMasterFamilyId;
  archetype: string;
  selectionMode: "intelligent_auto" | "admin_override" | "manual";
}

export interface CampaignDesignDirectionDecision {
  decisionId: string;
  workspaceId: string;
  releaseId?: string;
  productionType: DesignMasterProductionType;
  selectedFamily: DesignMasterFamilyId;
  selectedFamilyName: string;
  contentStudioFamilyId: string;
  leadMasterId: string;
  leadMasterName: string;
  leadMasterVersion: string;
  selectionMode: "intelligent_auto" | "admin_override" | "manual";
  identityStatus: "approved" | "fallback_no_approved_identity";
  approvedIdentityVersionId: string | null;
  approvedIdentityDirectionName: string | null;
  identityNotice: string;
  avoidedFamilies: DesignMasterFamilyId[];
  avoidedTemplateIds: string[];
  rationale: string[];
  familyScores: FamilySelectionScore[];
  deliverableAssignments: DeliverableMasterAssignment[];
  deterministicSignature: string;
  decidedAt: string;
}

export interface ProductionCostGovernanceConfig {
  maxDailyAiCallsGlobal: number;
  maxDailyAiCallsPerWorkspace: number;
  maxDailyTokensGlobal: number;
  maxDailyCostUsdGlobal: number;
  maxDailyRenderJobsPerWorkspace: number;
  maxRetriesPerJob: number;
  allowAiDirectionRecommendations: boolean;
}

export interface ProductionAiExecutionEvent {
  id: string;
  at: string;
  productId: string;
  workspaceId: string;
  outcome: "success" | "fallback" | "failure" | "blocked";
  provider: "gemini" | "openai" | "deterministic";
  durationMs?: number;
  retries?: number;
  estimatedTokens?: number;
  estimatedCostUsd?: number;
  note?: string;
}

export interface ProductionCostGovernanceUsage {
  dateKey: string;
  aiCallsGlobal: number;
  tokensGlobal: number;
  estimatedCostUsdGlobal: number;
  renderJobsGlobal: number;
  aiCallsByWorkspace: Record<string, number>;
  renderJobsByWorkspace: Record<string, number>;
  blockedCount: number;
  failuresGlobal: number;
  retriesGlobal: number;
  aiCallsByProduct: Record<string, number>;
  failuresByProduct: Record<string, number>;
  retriesByProduct: Record<string, number>;
  recentEvents: ProductionAiExecutionEvent[];
  updatedAt: string;
}

const DEFAULT_COST_CONFIG: ProductionCostGovernanceConfig = {
  maxDailyAiCallsGlobal: 250,
  maxDailyAiCallsPerWorkspace: 25,
  maxDailyTokensGlobal: 250_000,
  maxDailyCostUsdGlobal: 5.0,
  maxDailyRenderJobsPerWorkspace: 120,
  maxRetriesPerJob: 2,
  allowAiDirectionRecommendations: true,
};

function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function stableHashInt(input: string): number {
  const hex = crypto.createHash("sha256").update(input).digest("hex").slice(0, 8);
  return parseInt(hex, 16);
}

/**
 * Deterministic campaign-level template intelligence.
 * Always chooses ONE coherent design family at the campaign level, then rotates
 * complementary masters inside that family across deliverables.
 * Strictly respects Creative Identity approval — never silently fakes approval.
 */
export function selectCampaignDesignDirection(req: CampaignSelectionRequest): CampaignDesignDirectionDecision {
  const productionType: DesignMasterProductionType = req.productionType || "release_campaign";
  const objective: CampaignObjective = req.objective || "launch_single";
  const lookback = Math.max(5, Math.min(80, Number(req.repetitionLookbackCount) || 24));
  const artistDNA = db.getArtistDNA(req.workspaceId) as Record<string, any> | undefined;
  const approvedIdentityVersion = getApprovedCreativeIdentity(artistDNA);

  const identityStatus: "approved" | "fallback_no_approved_identity" = approvedIdentityVersion
    ? "approved"
    : "fallback_no_approved_identity";

  const identityNotice = approvedIdentityVersion
    ? `Locked to artist-approved Creative Identity (${approvedIdentityVersion.directionName || approvedIdentityVersion.id || "Approved"}).`
    : "No artist-approved Creative Identity found. Using explicit fallback selection based only on verified Artist DNA and release details.";

  const genreText = [
    req.genre || "",
    artistDNA?.genre || "",
    ...(Array.isArray(artistDNA?.genres) ? artistDNA.genres : []),
    ...(Array.isArray(artistDNA?.preferences?.subGenres) ? artistDNA.preferences.subGenres : []),
  ]
    .join(" ")
    .toLowerCase();

  const moodText = [
    ...(req.moodHints || []),
    approvedIdentityVersion?.directionName || "",
    approvedIdentityVersion?.designPersonality || "",
    approvedIdentityVersion?.visualStyle || "",
    artistDNA?.visualDirection || "",
    artistDNA?.soundDescription || "",
  ]
    .join(" ")
    .toLowerCase();

  const recentUsage = getDesignMasterUsageHistory({
    workspaceId: req.workspaceId,
    productionType,
    limit: lookback,
  });

  const recentFamilyCounts: Record<string, number> = {};
  const recentTemplateIds = new Set<string>();
  for (const u of recentUsage) {
    recentFamilyCounts[u.family] = (recentFamilyCounts[u.family] || 0) + 1;
    recentTemplateIds.add(u.templateId);
  }

  const activeMasters = getAllActiveDesignMasters().filter((m) =>
    m.supportedProductionTypes.includes(productionType)
  );
  const formatFiltered = req.requiredAspectRatio
    ? activeMasters.filter((m) => m.supportedDimensions.some((d) => d.aspectRatio === req.requiredAspectRatio))
    : activeMasters;
  const candidatePool = formatFiltered.length > 0 ? formatFiltered : activeMasters;

  const signatureSeed = [
    req.workspaceId,
    req.releaseId || "evergreen",
    productionType,
    objective,
    req.overrideFamily || "",
    req.overrideTemplateId || "",
    String(req.seed || 0),
    genreText.slice(0, 60),
    approvedIdentityVersion?.id || "unapproved",
  ].join("::");

  const familyScores: FamilySelectionScore[] = DESIGN_MASTER_FAMILIES.map((fam) => {
    const famMasters = candidatePool.filter((m) => m.family === fam.id);
    if (famMasters.length === 0) {
      return {
        familyId: fam.id,
        familyName: fam.name,
        score: -999,
        recentUseCount: recentFamilyCounts[fam.id] || 0,
        repetitionPenalty: 0,
        reasons: ["No compatible active masters for required format."],
      };
    }

    let score = 10;
    const reasons: string[] = [];

    // 1. Genre affinity match
    const genreMatches = fam.genreAffinities.filter((g) => genreText.includes(g.toLowerCase()));
    if (genreMatches.length > 0) {
      const pts = Math.min(24, genreMatches.length * 8);
      score += pts;
      reasons.push(`Genre match: ${genreMatches.slice(0, 3).join(", ")} (+${pts}).`);
    }

    // 2. Approved identity / visual direction mood match
    let moodHits = 0;
    for (const m of famMasters) {
      for (const kw of m.compatibility.moodAffinities) {
        if (moodText.includes(kw.toLowerCase())) moodHits += 1;
      }
    }
    if (moodHits > 0) {
      const pts = Math.min(18, moodHits * 3);
      score += pts;
      reasons.push(
        identityStatus === "approved"
          ? `Approved identity mood alignment (+${pts}).`
          : `Artist DNA mood alignment (+${pts}).`
      );
    }

    // 3. Campaign objective affinity
    const objSupport = famMasters.filter((m) => m.compatibility.campaignObjectives.includes(objective)).length;
    if (objSupport > 0) {
      const pts = Math.min(12, objSupport * 2);
      score += pts;
      reasons.push(`Supports objective "${objective}" (+${pts}).`);
    }

    // 4. Asset availability compatibility (avoid photo-heavy when no photo/artwork exists)
    const hasVisualAsset = Boolean(req.hasArtistPhoto || req.hasReleaseArtwork);
    if (!hasVisualAsset) {
      const typoReady = famMasters.filter((m) => m.compatibility.supportsTypographicOnly).length;
      if (typoReady > 0) {
        score += 8;
        reasons.push("Strong typographic fallback without photography (+8).");
      }
    }

    // 5. Repetition prevention
    const recentCount = recentFamilyCounts[fam.id] || 0;
    const penalty = recentCount > 0 ? Math.min(36, recentCount * 12) : 0;
    if (penalty > 0) {
      score -= penalty;
      reasons.push(`Repetition penalty: used ${recentCount}× recently (-${penalty}).`);
    }

    // 6. Deterministic SHA-256 tie-breaker
    const tieBreak = (stableHashInt(`${signatureSeed}::${fam.id}`) % 100) / 100;
    score = Number((score + tieBreak).toFixed(2));

    return {
      familyId: fam.id,
      familyName: fam.name,
      score,
      recentUseCount: recentCount,
      repetitionPenalty: penalty,
      reasons,
    };
  }).sort((a, b) => b.score - a.score);

  let selectedFamily: DesignMasterFamilyId = familyScores[0]?.familyId || "editorial_luxury";
  let selectionMode: CampaignDesignDirectionDecision["selectionMode"] = "intelligent_auto";
  let explicitLeadMaster: DesignMasterSpec | undefined;
  const rationale: string[] = [];

  if (req.overrideTemplateId) {
    const requested = getDesignMasterById(req.overrideTemplateId);
    if (!requested) {
      const err: any = new Error(`Override design master "${req.overrideTemplateId}" not found.`);
      err.statusCode = 404;
      throw err;
    }
    const resolved =
      requested.status === "deprecated" ? resolveActiveReplacementMaster(requested.id) || requested : requested;
    explicitLeadMaster = resolved;
    selectedFamily = resolved.family;
    selectionMode = "admin_override";
    rationale.push(`Admin override pinned master "${resolved.name}" (${resolved.id}@${resolved.version}).`);
    if (resolved.id !== requested.id) {
      rationale.push(`Followed deprecation pointer from "${requested.id}" to active replacement "${resolved.id}".`);
    }
  } else if (req.overrideFamily && DESIGN_MASTER_FAMILY_MAP.has(req.overrideFamily)) {
    selectedFamily = req.overrideFamily;
    selectionMode = "admin_override";
    rationale.push(`Admin override selected family "${DESIGN_MASTER_FAMILY_MAP.get(selectedFamily)!.name}".`);
  } else {
    const top = familyScores[0];
    if (top) {
      rationale.push(`Selected family "${top.familyName}" (score ${top.score}).`);
      rationale.push(...top.reasons);
    }
  }

  const familyMasters = candidatePool.filter((m) => m.family === selectedFamily);
  const poolForFamily = familyMasters.length > 0 ? familyMasters : candidatePool;

  // Prefer masters NOT recently used in this workspace
  const rankedMasters = [...poolForFamily].sort((a, b) => {
    const aRecent = recentTemplateIds.has(a.id) ? 1 : 0;
    const bRecent = recentTemplateIds.has(b.id) ? 1 : 0;
    if (aRecent !== bRecent) return aRecent - bRecent;
    return stableHashInt(`${signatureSeed}::${a.id}`) - stableHashInt(`${signatureSeed}::${b.id}`);
  });

  const leadMaster = explicitLeadMaster || rankedMasters[0] || getAllActiveDesignMasters()[0];

  const avoidedFamilies = familyScores
    .filter((f) => f.familyId !== selectedFamily && f.recentUseCount > 0)
    .map((f) => f.familyId);
  const avoidedTemplateIds = Array.from(recentTemplateIds).slice(0, 12);

  // Rotate complementary masters WITHIN the same coherent campaign family
  const deliverableAssignments: DeliverableMasterAssignment[] = (req.deliverableKeys || []).map((dk, idx) => {
    const stageCompatible = rankedMasters.filter((m) =>
      dk.stage ? m.compatibility.deliverableStages.includes(dk.stage) : true
    );
    const rotPool = stageCompatible.length > 0 ? stageCompatible : rankedMasters;
    const assigned =
      idx === 0 && explicitLeadMaster ? explicitLeadMaster : rotPool[idx % rotPool.length] || leadMaster;
    return {
      key: dk.key,
      stage: dk.stage || "evergreen",
      templateId: assigned.id,
      templateName: assigned.name,
      templateVersion: assigned.version,
      family: assigned.family,
      archetype: assigned.composition.archetype,
      selectionMode: idx === 0 && explicitLeadMaster ? "admin_override" : selectionMode,
    };
  });

  const deterministicSignature = crypto.createHash("sha256").update(signatureSeed).digest("hex").slice(0, 16);
  const familyMeta = DESIGN_MASTER_FAMILY_MAP.get(selectedFamily)!;

  return {
    decisionId: `dsel_${deterministicSignature}`,
    workspaceId: req.workspaceId,
    releaseId: req.releaseId,
    productionType,
    selectedFamily,
    selectedFamilyName: familyMeta.name,
    contentStudioFamilyId: familyMeta.contentStudioFamilyId,
    leadMasterId: leadMaster.id,
    leadMasterName: leadMaster.name,
    leadMasterVersion: leadMaster.version,
    selectionMode,
    identityStatus,
    approvedIdentityVersionId: approvedIdentityVersion?.id || null,
    approvedIdentityDirectionName: approvedIdentityVersion?.directionName || null,
    identityNotice,
    avoidedFamilies,
    avoidedTemplateIds,
    rationale,
    familyScores,
    deliverableAssignments,
    deterministicSignature,
    decidedAt: new Date().toISOString(),
  };
}

/**
 * Records a completed campaign selection decision in the shared usage ledger.
 */
export function recordCampaignSelectionUsage(
  decision: CampaignDesignDirectionDecision,
  actorId: string
): void {
  recordDesignMasterUsage({
    templateId: decision.leadMasterId,
    templateVersion: decision.leadMasterVersion,
    family: decision.selectedFamily,
    workspaceId: decision.workspaceId,
    releaseId: decision.releaseId,
    productionType: decision.productionType,
    selectionMode: decision.selectionMode,
    actorId,
  });
}

/**
 * Returns non-release template recommendations for Artist Content Studio V2
 * using the exact same shared 50-master foundation without introducing release/campaign IDs.
 */
export function recommendContentStudioMasters(params: {
  workspaceId: string;
  pillarId?: string;
  aspectRatio?: DesignMasterAspectRatio;
  hasArtistPhoto?: boolean;
  overrideFamily?: DesignMasterFamilyId;
  overrideTemplateId?: string;
  limit?: number;
}) {
  const objectiveMap: Record<string, CampaignObjective> = {
    identity_story: "visual_storytelling",
    catalog_discovery: "audience_growth",
    fan_engagement: "audience_growth",
    artist_lifestyle: "visual_storytelling",
    behind_the_music: "visual_storytelling",
    music_education: "press_editorial",
    throwbacks_memories: "visual_storytelling",
    community_culture: "cultural_moment",
    performance_career: "press_editorial",
  };
  const decision = selectCampaignDesignDirection({
    workspaceId: params.workspaceId,
    productionType: "content_studio",
    objective: (params.pillarId && objectiveMap[params.pillarId]) || "audience_growth",
    requiredAspectRatio: params.aspectRatio,
    hasArtistPhoto: params.hasArtistPhoto,
    hasReleaseArtwork: false,
    overrideFamily: params.overrideFamily,
    overrideTemplateId: params.overrideTemplateId,
  });

  const maxItems = Math.max(1, Math.min(12, Number(params.limit) || 6));
  const candidates = getAllActiveDesignMasters()
    .filter(
      (m) =>
        m.supportedProductionTypes.includes("content_studio") &&
        (!params.aspectRatio || m.supportedDimensions.some((d) => d.aspectRatio === params.aspectRatio)) &&
        m.family === decision.selectedFamily
    )
    .slice(0, maxItems)
    .map((m) => ({
      id: m.id,
      name: m.name,
      family: m.family,
      version: m.version,
      archetype: m.composition.archetype,
      description: m.description,
      supportedDimensions: m.supportedDimensions,
      contentStudioLayoutId: m.renderingSpec.contentStudioLayoutId,
      supportsTypographicOnly: m.compatibility.supportsTypographicOnly,
    }));

  return {
    decision,
    recommendedMasters: candidates,
  };
}

// ==================== AI & PRODUCTION COST GOVERNANCE ====================

export function getProductionCostGovernance(): {
  config: ProductionCostGovernanceConfig;
  usage: ProductionCostGovernanceUsage;
} {
  const ps = db.getPlatformSettings() as Record<string, any>;
  const rawCfg = ps.productionCostGovernanceConfig || {};
  const config: ProductionCostGovernanceConfig = {
    maxDailyAiCallsGlobal: Number(rawCfg.maxDailyAiCallsGlobal) || DEFAULT_COST_CONFIG.maxDailyAiCallsGlobal,
    maxDailyAiCallsPerWorkspace:
      Number(rawCfg.maxDailyAiCallsPerWorkspace) || DEFAULT_COST_CONFIG.maxDailyAiCallsPerWorkspace,
    maxDailyTokensGlobal: Number(rawCfg.maxDailyTokensGlobal) || DEFAULT_COST_CONFIG.maxDailyTokensGlobal,
    maxDailyCostUsdGlobal: Number(rawCfg.maxDailyCostUsdGlobal) || DEFAULT_COST_CONFIG.maxDailyCostUsdGlobal,
    maxDailyRenderJobsPerWorkspace:
      Number(rawCfg.maxDailyRenderJobsPerWorkspace) || DEFAULT_COST_CONFIG.maxDailyRenderJobsPerWorkspace,
    maxRetriesPerJob:
      rawCfg.maxRetriesPerJob !== undefined ? Math.max(0, Math.min(5, Number(rawCfg.maxRetriesPerJob))) : DEFAULT_COST_CONFIG.maxRetriesPerJob,
    allowAiDirectionRecommendations:
      typeof rawCfg.allowAiDirectionRecommendations === "boolean"
        ? rawCfg.allowAiDirectionRecommendations
        : DEFAULT_COST_CONFIG.allowAiDirectionRecommendations,
  };

  const rawUsage = ps.productionCostGovernanceUsage as Partial<ProductionCostGovernanceUsage> | undefined;
  const today = todayKey();
  const usage: ProductionCostGovernanceUsage =
    rawUsage && rawUsage.dateKey === today
      ? {
          dateKey: today,
          aiCallsGlobal: Number(rawUsage.aiCallsGlobal) || 0,
          tokensGlobal: Number(rawUsage.tokensGlobal) || 0,
          estimatedCostUsdGlobal: Number(rawUsage.estimatedCostUsdGlobal) || 0,
          renderJobsGlobal: Number(rawUsage.renderJobsGlobal) || 0,
          aiCallsByWorkspace: { ...(rawUsage.aiCallsByWorkspace || {}) },
          renderJobsByWorkspace: { ...(rawUsage.renderJobsByWorkspace || {}) },
          blockedCount: Number(rawUsage.blockedCount) || 0,
          failuresGlobal: Number(rawUsage.failuresGlobal) || 0,
          retriesGlobal: Number(rawUsage.retriesGlobal) || 0,
          aiCallsByProduct: { ...(rawUsage.aiCallsByProduct || {}) },
          failuresByProduct: { ...(rawUsage.failuresByProduct || {}) },
          retriesByProduct: { ...(rawUsage.retriesByProduct || {}) },
          recentEvents: Array.isArray(rawUsage.recentEvents) ? rawUsage.recentEvents.slice(0, 60) : [],
          updatedAt: rawUsage.updatedAt || new Date().toISOString(),
        }
      : {
          dateKey: today,
          aiCallsGlobal: 0,
          tokensGlobal: 0,
          estimatedCostUsdGlobal: 0,
          renderJobsGlobal: 0,
          aiCallsByWorkspace: {},
          renderJobsByWorkspace: {},
          blockedCount: 0,
          failuresGlobal: 0,
          retriesGlobal: 0,
          aiCallsByProduct: {},
          failuresByProduct: {},
          retriesByProduct: {},
          recentEvents: [],
          updatedAt: new Date().toISOString(),
        };

  return { config, usage };
}

export function updateProductionCostGovernance(
  patch: Partial<ProductionCostGovernanceConfig>
): ProductionCostGovernanceConfig {
  const { config } = getProductionCostGovernance();
  const next: ProductionCostGovernanceConfig = {
    maxDailyAiCallsGlobal: Math.max(1, Math.min(5000, Number(patch.maxDailyAiCallsGlobal ?? config.maxDailyAiCallsGlobal))),
    maxDailyAiCallsPerWorkspace: Math.max(1, Math.min(500, Number(patch.maxDailyAiCallsPerWorkspace ?? config.maxDailyAiCallsPerWorkspace))),
    maxDailyTokensGlobal: Math.max(1000, Math.min(10_000_000, Number(patch.maxDailyTokensGlobal ?? config.maxDailyTokensGlobal))),
    maxDailyCostUsdGlobal: Math.max(0.1, Math.min(250, Number(patch.maxDailyCostUsdGlobal ?? config.maxDailyCostUsdGlobal))),
    maxDailyRenderJobsPerWorkspace: Math.max(1, Math.min(1000, Number(patch.maxDailyRenderJobsPerWorkspace ?? config.maxDailyRenderJobsPerWorkspace))),
    maxRetriesPerJob: Math.max(0, Math.min(5, Number(patch.maxRetriesPerJob ?? config.maxRetriesPerJob))),
    allowAiDirectionRecommendations:
      typeof patch.allowAiDirectionRecommendations === "boolean"
        ? patch.allowAiDirectionRecommendations
        : config.allowAiDirectionRecommendations,
  };
  db.updatePlatformSettings({ productionCostGovernanceConfig: next } as any);
  return next;
}

export function checkAndRecordProductionUsage(params: {
  kind: "ai_call" | "render_job";
  workspaceId: string;
  productId?: string;
  estimatedTokens?: number;
  estimatedCostUsd?: number;
}): { allowed: boolean; reason?: string; usage: ProductionCostGovernanceUsage } {
  const { config, usage } = getProductionCostGovernance();
  const productId = String(params.productId || (params.kind === "render_job" ? "design_master_render" : "creative_direction")).trim();

  if (params.kind === "ai_call") {
    const wsCalls = usage.aiCallsByWorkspace[params.workspaceId] || 0;
    const estTokens = Math.max(0, Number(params.estimatedTokens) || 0);
    const estCost = Math.max(0, Number(params.estimatedCostUsd) || 0);

    const recordBlocked = (reason: string) => {
      usage.blockedCount += 1;
      usage.updatedAt = new Date().toISOString();
      usage.recentEvents = [
        {
          id: `aiev_${crypto.randomUUID().slice(0, 10)}`,
          at: usage.updatedAt,
          productId,
          workspaceId: params.workspaceId,
          outcome: "blocked" as const,
          provider: "deterministic" as const,
          note: reason.slice(0, 140),
        },
        ...usage.recentEvents,
      ].slice(0, 60);
      db.updatePlatformSettingsKey("productionCostGovernanceUsage", () => usage);
      return { allowed: false, reason, usage };
    };

    if (!config.allowAiDirectionRecommendations) {
      return recordBlocked("AI creative direction recommendations are disabled by platform cost policy.");
    }
    if (usage.aiCallsGlobal + 1 > config.maxDailyAiCallsGlobal) {
      return recordBlocked("Global daily AI call cap reached; falling back to deterministic selection.");
    }
    if (wsCalls + 1 > config.maxDailyAiCallsPerWorkspace) {
      return recordBlocked("Workspace daily AI call cap reached; falling back to deterministic selection.");
    }
    if (usage.tokensGlobal + estTokens > config.maxDailyTokensGlobal || usage.estimatedCostUsdGlobal + estCost > config.maxDailyCostUsdGlobal) {
      return recordBlocked("Daily AI token or spend budget reached; falling back to deterministic selection.");
    }
    usage.aiCallsGlobal += 1;
    usage.tokensGlobal += estTokens;
    usage.estimatedCostUsdGlobal = Number((usage.estimatedCostUsdGlobal + estCost).toFixed(6));
    usage.aiCallsByWorkspace[params.workspaceId] = wsCalls + 1;
    usage.aiCallsByProduct[productId] = (usage.aiCallsByProduct[productId] || 0) + 1;
  } else {
    const wsRenders = usage.renderJobsByWorkspace[params.workspaceId] || 0;
    if (wsRenders + 1 > config.maxDailyRenderJobsPerWorkspace) {
      usage.blockedCount += 1;
      usage.updatedAt = new Date().toISOString();
      db.updatePlatformSettingsKey("productionCostGovernanceUsage", () => usage);
      return { allowed: false, reason: "Workspace daily render job limit reached.", usage };
    }
    usage.renderJobsGlobal += 1;
    usage.renderJobsByWorkspace[params.workspaceId] = wsRenders + 1;
    usage.aiCallsByProduct[productId] = (usage.aiCallsByProduct[productId] || 0) + 1;
  }
  usage.updatedAt = new Date().toISOString();
  db.updatePlatformSettingsKey("productionCostGovernanceUsage", () => usage);
  return { allowed: true, usage };
}

export function recordProductionAiOutcome(params: {
  productId: string;
  workspaceId: string;
  outcome: "success" | "fallback" | "failure";
  provider: "gemini" | "openai" | "deterministic";
  durationMs?: number;
  retries?: number;
  estimatedTokens?: number;
  estimatedCostUsd?: number;
  note?: string;
}): ProductionCostGovernanceUsage {
  const { usage } = getProductionCostGovernance();
  const productId = String(params.productId || "creative_intelligence").trim();
  const retryCount = Math.max(0, Math.floor(Number(params.retries) || 0));

  usage.aiCallsByProduct[productId] = (usage.aiCallsByProduct[productId] || 0) + 1;
  if (params.outcome === "failure") {
    usage.failuresGlobal += 1;
    usage.failuresByProduct[productId] = (usage.failuresByProduct[productId] || 0) + 1;
  }
  if (retryCount > 0) {
    usage.retriesGlobal += retryCount;
    usage.retriesByProduct[productId] = (usage.retriesByProduct[productId] || 0) + retryCount;
  }
  if (params.estimatedTokens && params.estimatedTokens > 0) {
    usage.tokensGlobal += Math.floor(params.estimatedTokens);
  }
  if (params.estimatedCostUsd && params.estimatedCostUsd > 0) {
    usage.estimatedCostUsdGlobal = Number((usage.estimatedCostUsdGlobal + params.estimatedCostUsd).toFixed(6));
  }

  const at = new Date().toISOString();
  usage.updatedAt = at;
  usage.recentEvents = [
    {
      id: `aiev_${crypto.randomUUID().slice(0, 10)}`,
      at,
      productId,
      workspaceId: params.workspaceId,
      outcome: params.outcome,
      provider: params.provider,
      ...(params.durationMs !== undefined ? { durationMs: Math.max(0, Math.round(params.durationMs)) } : {}),
      ...(retryCount > 0 ? { retries: retryCount } : {}),
      ...(params.estimatedTokens !== undefined ? { estimatedTokens: Math.floor(params.estimatedTokens) } : {}),
      ...(params.estimatedCostUsd !== undefined ? { estimatedCostUsd: Number(params.estimatedCostUsd.toFixed(6)) } : {}),
      ...(params.note ? { note: String(params.note).slice(0, 160) } : {}),
    },
    ...usage.recentEvents,
  ].slice(0, 60);

  db.updatePlatformSettingsKey("productionCostGovernanceUsage", () => usage);
  return usage;
}

export function getAdminProductionAiAnalyticsSummary(params: {
  productsMeta: Array<{ id: string; name: string; status: string; minimumTier: string }>;
  providerSummary: { configured: boolean; activeTextModel: string; activeReasoningModel: string; activeImageModel: string };
}) {
  const { config, usage } = getProductionCostGovernance();
  const usageHistory = getDesignMasterUsageHistory({ limit: 250 });
  const familyUsageCounts: Record<string, number> = {};
  for (const h of usageHistory) {
    familyUsageCounts[h.family] = (familyUsageCounts[h.family] || 0) + 1;
  }

  const knownIds = new Set(params.productsMeta.map((p) => p.id));
  const extraProductIds = Object.keys(usage.aiCallsByProduct).filter((id) => !knownIds.has(id));
  const productBreakdown = [
    ...params.productsMeta.map((p) => ({
      productId: p.id,
      name: p.name,
      status: p.status,
      minimumTier: p.minimumTier,
      callsToday: usage.aiCallsByProduct[p.id] || 0,
      failuresToday: usage.failuresByProduct[p.id] || 0,
      retriesToday: usage.retriesByProduct[p.id] || 0,
    })),
    ...extraProductIds.map((id) => ({
      productId: id,
      name: id.replace(/_/g, " "),
      status: "active",
      minimumTier: "internal",
      callsToday: usage.aiCallsByProduct[id] || 0,
      failuresToday: usage.failuresByProduct[id] || 0,
      retriesToday: usage.retriesByProduct[id] || 0,
    })),
  ];

  const remainingBudgetUsd = Number(Math.max(0, config.maxDailyCostUsdGlobal - usage.estimatedCostUsdGlobal).toFixed(4));
  const remainingAiCalls = Math.max(0, config.maxDailyAiCallsGlobal - usage.aiCallsGlobal);

  return {
    generatedAt: new Date().toISOString(),
    provider: params.providerSummary,
    config,
    usage,
    remainingBudgetUsd,
    remainingAiCalls,
    productBreakdown,
    templateFamilyUsage: familyUsageCounts,
    recentEvents: usage.recentEvents.slice(0, 25),
  };
}
