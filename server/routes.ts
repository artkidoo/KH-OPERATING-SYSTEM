import crypto from "crypto";
import fs from "fs";
import path from "path";
import { Router, Request, Response, NextFunction } from "express";
import { db, sanitizeArtistDnaForClient, IdentityType, MemberRole, UserRecord, SessionRecord, AssetCategory, CreativeMemoryCategory, CreativeMemoryScope, ProductionDeliverableRecord } from "./db";
import type { AdminAuditLogRecord, ArtistDnaCorrectionRequest, ContentPlatform, WorkspaceGoalCategory, WorkspaceGoalRecord, WorkspaceGoalStatus } from "./db";
import { getGeminiClient, getGeminiProviderSummary, generateGeminiContent, isGeminiConfigured } from "./ai/geminiClient";
import {
  getAiProvidersStatusSnapshot,
  getGeminiHealthCheckSnapshot,
  testAiProviderConnectivity,
} from "./ai/aiOrchestrator";
import { isValidAiTaskId } from "./ai/aiTaskRegistry";
import {
  PUBLIC_ROUTE_DEFAULTS,
  buildRobotsTxt,
  buildSitemapXml,
  runSeoAudit,
  validateGa4MeasurementId,
  validateSeoSiteUrl,
} from "./seo/seoService";
import { validateProductionConfig } from "./config/productionConfig";
import { isServerlessRuntime } from "./config/runtime";
import { getAudioStorageReadiness } from "./audio/audioStorage";
import { resolveStoredCoverPath } from "./audio/imageInspector";
import {
  hydrateCampaignMediaIfMissing,
  isReleaseCoverPubliclyEligible,
  mintCampaignMediaToken,
  streamCampaignMediaFromStorage,
} from "./audio/campaignObjectStorage";
import {
  emitAdminNotificationChange,
  emitWorkspaceNotificationChange,
  subscribeAdminNotifications,
  subscribeWorkspaceNotifications,
} from "./notifications/liveNotificationHub";
import { registerEmailStudioRoutes } from "./routes/emailStudioRoutes";
import { validateReleaseDateInput } from "./domain/artistReleaseOS";
import {
  buildCreativeIdentityGuidanceSummary,
  buildRevisionHistoryEvent,
  computeNextCreativeIdentityVersionNumber,
  getApprovedCreativeIdentity,
  getCreativeIdentityStatusLabel,
  normalizeCreativeIdentitySpec,
} from "./domain/creativeIdentityGovernance";
import { VALID_DISTRIBUTION_STATUSES, resolveCanonicalReleaseLinks } from "../src/utils/releaseOperations";
import { getSystemConnectionsInventory, testConnectionService } from "./integrations/systemInventoryService";
import {
  defaultBusinessDocumentTemplates,
  normalizeDocumentTemplate,
} from "../src/data/businessDocuments";
import {
  buildCanonicalDocumentPrefill,
  buildResolvedDocumentValues,
  computeDocumentSourceHash,
  evaluateDocumentFreshness,
  generateAuthorizedDocumentHtml,
  getMasterTemplatesCatalog,
  isTemplatePublished,
  isTemplateVisibleToIdentity,
  isValidDocumentRequestTransition,
  mergeRefreshPreservingEdits,
  resolveMasterTemplate,
  resolveWorkspaceDocumentIdentity,
} from "./domain/documentGovernance";
import {
  deriveVariantStatuses,
  isValidHomepageVariantId,
} from "./domain/homepageManager";
import { CreativeBrainService, compileWorkspaceContext, executeBrainTool } from "./ai/creativeBrainService";
import {
  buildInitialJobOrchestrationSummary,
  cancelOrchestrationRun,
  retryOrchestrationRun,
  sanitizeBrainRunForClient,
  startOrchestrationRun,
} from "./ai/productionOrchestrator";
import { MemoryRetrievalService } from "./ai/memoryRetrievalService";
import { evaluateBriefDirection, buildAdminJobIntelligence } from "./ai/creativeIntelligenceService";
import { COMPOSITION_FAMILIES } from "./domain/creativeIntelligence";
import { creativeRadarService } from "./radar/creativeRadarService";
import { commandCenterService } from "./command/commandCenterService";
import { analyticsService } from "./analytics/analyticsService";
import { WorkflowEngine } from "./workflow/workflowEngine";
import { serverIntegrationService } from "./integrations/serverIntegrationService";
import { registerBillingRoutes } from "./billing/billingRoutes";
import { registerCultureRoutes } from "./routes/cultureRoutes";
import { registerLifecycleRoutes } from "./routes/lifecycleRoutes";
import { registerArtistArtworkRoutes } from "./ai/artistArtworkRoutes";
import { registerCreativeIntelligenceRoutes } from "./ai/creativeIntelligenceRoutes";
import { registerGrowthEngineRoutes, sanitizeContentPerformancePayload } from "./routes/growthEngineRoutes";
import { registerKhSessionsRoutes } from "./routes/khSessionsRoutes";
import { registerKhMarketingRoutes } from "./routes/khMarketingRoutes";
import { registerArtistContentStudioRoutes } from "./routes/artistContentStudioRoutes";
import { registerCreativeProductionRoutes } from "./routes/creativeProductionRoutes";
import { registerAudienceDiscoveryRoutes } from "./routes/audienceDiscoveryRoutes";
import { registerCareerNetworkRoutes } from "./routes/careerNetworkRoutes";
import { registerArtistExperienceRoutes } from "./routes/artistExperienceRoutes";
import { registerProductIntelligenceRoutes } from "./routes/productIntelligenceRoutes";
import { registerCharacterVisualRoutes } from "./routes/characterVisualRoutes";
import { registerConnectedMusicRoutes } from "./music/musicRoutes";
import { registerMusicIntelligenceRoutes } from "./music/musicIntelligenceRoutes";
import { musicConnectionManager } from "./music/musicConnectionManager";
import { resolveArtworkDirections } from "./ai/illustratedArtworkEngine";
import {
  MASTER_SELF_SERVE_TOOLS,
  evaluateEvergreenProductAccess,
  isReleaseOwnedAsset,
  normalizeEvergreenAccess,
  resolveArtistCreativeCatalog,
  sanitizeDirectionsForArtist,
} from "./domain/artistProductCatalog";
import { generateGroundedArtistBio } from "./ai/artistBioGenerator";
import { buildAiAssistedEpkDraft } from "./domain/epkIntelligence";
import {
  inspectAudioIntelligenceBuffer,
  inspectStoredAudioIntelligenceDurable,
} from "./audio/audioIntelligence";
import {
  CULTURE_CONTENT_TYPES,
  CULTURE_FRANCHISES,
  EDITORIAL_STAGES,
  buildSourceCitationList,
  sanitizeBlogCoverUrl,
  sanitizeMultilineText,
  sanitizePlainText,
  syncPublishedReleaseCultureAnnouncement,
} from "./domain/cultureEngine";
import { getPaymentProviderStatuses } from "./billing/paymentProviders";
import { getDatabaseStore } from "./db/persistence";
import {
  BRAND_ROOM_CATEGORIES,
  BRAND_ROOM_CONTACT_TREATMENTS,
  BRAND_ROOM_FORMATS,
  BRAND_ROOM_ILLUSTRATIONS,
  BRAND_ROOM_LAYOUTS,
  BRAND_ROOM_PALETTES,
  BRAND_ROOM_SERIES,
  analyzeBrandRoomMemory,
  composeBrandRoomBrief,
  generateBrandRoomIdeas,
  generateEvergreenCombinatorialIdeas,
  isValidBrandRoomCategory,
  isValidBrandRoomContactTreatment,
  isValidBrandRoomFormat,
  isValidBrandRoomIllustration,
  isValidBrandRoomLayout,
  isValidBrandRoomPalette,
  pickDefaultContactForCategory,
  pickDefaultIllustrationForCategory,
  scoreContentSimilarity,
} from "./domain/brandRoom";
import {
  BRAND_ROOM_CURATED_PILLARS,
  BRAND_ROOM_INDUSTRIES,
  BRAND_ROOM_MOTION_DIRECTIONS,
  BRAND_ROOM_MOTION_PRESETS,
  BRAND_ROOM_PLAN_STATUSES,
  BRAND_ROOM_PLATFORMS,
  generateWeeklyContentPlanRecommendations,
  isValidContentPlanStatus,
  isValidIndustryType,
  isValidMotionAspectRatio,
  isValidMotionDirectionId,
  isValidMotionPresetId,
  isValidPlatformChannel,
  normalizeIsoDate,
} from "./domain/brandRoomStudio";
import { notificationService } from "./notifications/notificationService";
import {
  emailDeliveryService,
  resolveAuthorizedTestEmailRecipient,
} from "./notifications/emailDeliveryService";
import { buildTransactionalEmail } from "./notifications/emailTemplates";
import { makeInlineArtworkPngDataUri, resetDemoData } from "./seed/devSeed";
import { isAdminDemoEnabled, isProductionEnv } from "./config/devDemoConfig";
import {
  buildReleaseActivationCatalog,
  evaluateReleaseCampaignAccess,
  getDefaultCanonicalPlan,
  inferReleaseActivationTier,
  sanitizePlanConfigUpdates,
} from "./domain/membershipBilling";
import {
  AudioSigningConfigurationError,
  buildPrivateAudioStorageKey,
  mintAudioAccessToken,
  parseAudioUploadMeta,
  privateAudioExists,
  resolveConfinedAudioPath,
  storePrivateAudioBuffer,
  storePrivateAudioDurable,
  streamAudioFileWithRange,
  streamPrivateAudioWithRange,
  toPrivateAudioObjectKey,
  validateAudioMagicBytes,
  verifyAudioAccessToken,
} from "./audio/audioStorage";
import {
  createPresignedObjectUrl,
  deleteObject,
  getObjectBuffer,
  headObject,
  isObjectStorageConfigured,
} from "./audio/objectStorageClient";
import {
  inspectCoverImageBuffer,
  storeCoverImageBuffer,
  storeCoverImageDurable,
} from "./audio/imageInspector";
import { generateGeminiCoverArtwork } from "./ai/geminiClient";
import { buildAdminArtConsoleState, buildArtDirectionPromptDraft } from "./ai/artDirectionConsole";
import {
  resolveServerWorkspacePlan,
  isDemoModeEnabled,
  createRateLimiter,
  validateBoundedString,
  isValidEmailFormat,
  isSafeAssetUrl,
  validateAssetUrlField,
  validateDeliverableFileSpec,
  validateConversationHistory,
  validateDirectActionRequest,
  validatePinnedContext,
  ALLOWED_CREATIVE_BRAIN_TOOLS,
  isPrivilegedSystemRole,
  isFullSystemAdmin,
} from "./security/guards";
import {
  canRequestReleaseAsset,
  isCoverArtworkRequest,
  isEligibleDroppedMusicCoverAsset,
  extractReleaseAssetKeyFromInput,
  buildArtistReleasePlan,
  buildEditableReleaseBlueprint,
  buildGroundedReleaseStrategyFallback,
  sanitizeJobForArtistClient,
  syncReleaseStarterWorkflow,
} from "./domain/artistReleaseOS.js";
import {
  assembleReleaseCampaignPackage,
  reviewCampaignDeliverable,
  approveAllCampaignDeliverables,
  deliverCampaignPackageToArtist,
  sanitizeCampaignPackageForArtist,
  updateArtistDeliverableProgress,
  buildCampaignDeliverableTextExport,
  buildCampaignDeliverablePdfBuffer,
  buildCampaignZipBuffer,
  renderCampaignVariantPngBufferAsync,
  type CampaignVariantRenderOverrides,
  renderCustomCampaignDeliverableMotionAsync,
  renderCustomPromoPackMotionAsync,
  updatePromoPackDetails,
  reviewPromoPackPost,
  approveAllPromoPackPosts,
  buildPromoPackZipArchive,
  readPromoPackContactSheetBuffer,
  readPromoPackPostPngBuffer,
  attachSequentialProgressionToPackage,
  computeSequentialDeliverableProgression,
} from "./domain/releaseCampaignEngine.js";
import { applyPrepWatermarkToPngBuffer } from "./audio/serverlessImageRenderer.js";
import {
  VALID_AUDIO_SECTIONS,
  VALID_IMAGE_CROP_MODES,
  VALID_MOTION_PRESETS,
  type AudioSectionPreset,
  type ImageCropMode,
  type MotionPreset,
} from "./audio/videoRenderer.js";
import {
  CAMPAIGN_TEMPLATE_LIBRARY_VERSION,
  CAMPAIGN_TEMPLATE_SUITES,
  CAMPAIGN_TEMPLATES,
  PROMO_PACK_LIBRARY_VERSION,
  PROMO_PACK_TEMPLATES,
  getCampaignTemplateSuiteMeta,
  normalizeCampaignTemplateSuiteId,
} from "./domain/campaignTemplates.js";
import {
  BRAND_INDUSTRIES,
  MOMENT_CATEGORIES,
  RESERVED_BRAND_PUBLIC_SLUGS,
  buildBrandCreativePlan,
  buildGroundedBrandRequestBrief,
  buildGroundedBrandStrategyFallback,
  extractBrandTokenSnapshot,
  getIndustryDefinition,
  isValidBrandMomentTransition,
  normalizeBrandIndustry,
  normalizeBrandPublicSlug,
  sanitizeJobForClient,
  validateBrandMomentDate,
  type BrandMomentCategory,
  type BrandOpportunityDecisionAction,
} from "./domain/brandCreativeOS.js";
import {
  BRAND_CREATIVE_FORMATS,
  VALID_FORMAT_IDS,
  VALID_TEMPLATE_STATUSES,
  VALID_TREATMENT_IDS,
  buildMemberCatalogView,
  getBrandCreativeCatalogMetadata,
  getBrandCreativeFormatById,
  hydrateTemplateCopyWithBrandPlan,
  isCreativeCollectionAvailable,
} from "./domain/brandCreativeCatalog";
import { registerDomainAiRoutes } from "./ai/aiRoutes";
import {
  canAcceptClientApproval,
  canAcceptRevision,
  canTransitionJob,
  canTransitionRequest,
  isTerminalJobStatus,
  isTerminalRequestStatus,
  normalizeJobStatusToLegacyRequestStatus,
  normalizeRequestStageToJobStatus,
  tryNormalizeRequestStageToJobStatus,
} from "./domain/productionLifecycle";
import dotenv from "dotenv";

dotenv.config();

const VALID_MEMBER_ROLES = new Set<MemberRole>([
  "owner",
  "admin",
  "editor",
  "member",
  "collaborator",
  "client",
  "viewer",
]);

const PROTECTED_WORKSPACE_TOP_KEYS = new Set([
  "id",
  "ownerId",
  "identityType",
  "systemRole",
  "status",
  "suspendedReason",
  "suspendedAt",
  "membershipTier",
  "plan",
  "tier",
  "entitlements",
  "billing",
  "subscription",
  "credits",
  "quota",
  "storageLimitMb",
]);

const PROTECTED_WORKSPACE_SETTINGS_KEYS = new Set([
  "membershipTier",
  "plan",
  "tier",
  "entitlements",
  "billing",
  "subscription",
  "credits",
  "quota",
  "storageLimitMb",
]);

function validateWorkspaceEntityReferences(
  workspaceId: string,
  refs: {
    projectId?: string;
    releaseId?: string;
    campaignId?: string;
    productId?: string;
    folderId?: string;
    assetId?: string;
    assetIds?: unknown;
    studioProjectId?: string;
    studioDeliverableId?: string;
  }
): { ok: true; status?: never; error?: never } | { ok: false; status: number; error: string } {
  const ws = db.getWorkspaceById(workspaceId);
  if (refs.projectId) {
    const exists = db.getProjects(workspaceId).some((p) => p.id === refs.projectId);
    if (!exists) return { ok: false, status: 404, error: "Referenced project not found in this workspace" };
  }
  if (refs.releaseId) {
    if (ws && ws.identityType !== "artist") {
      return { ok: false, status: 403, error: "Release references are restricted to Artist workspaces" };
    }
    const exists = db.getReleases(workspaceId).some((r) => r.id === refs.releaseId);
    if (!exists) return { ok: false, status: 404, error: "Referenced release not found in this workspace" };
  }
  if (refs.campaignId) {
    const exists = db.getCampaigns(workspaceId).some((c) => c.id === refs.campaignId);
    if (!exists) return { ok: false, status: 404, error: "Referenced campaign not found in this workspace" };
  }
  if (refs.productId) {
    if (ws && ws.identityType !== "brand") {
      return { ok: false, status: 403, error: "Product references are restricted to Brand workspaces" };
    }
    const exists = db.getProductById(String(refs.productId), workspaceId);
    if (!exists) return { ok: false, status: 404, error: "Referenced product not found in this workspace" };
  }
  if (refs.folderId) {
    const exists = db.getFolders(workspaceId).some((f) => f.id === refs.folderId);
    if (!exists) return { ok: false, status: 404, error: "Referenced folder not found in this workspace" };
  }
  if (refs.assetId) {
    const exists = db.getAssets(workspaceId).some((a) => a.id === refs.assetId);
    if (!exists) return { ok: false, status: 404, error: "Referenced asset not found in this workspace" };
  }
  if (Array.isArray(refs.assetIds) && refs.assetIds.length > 0) {
    const validIds = new Set(db.getAssets(workspaceId).map((a) => a.id));
    for (const id of refs.assetIds) {
      if (typeof id !== "string" || !validIds.has(id)) {
        return { ok: false, status: 404, error: "One or more referenced assetIds do not belong to this workspace" };
      }
    }
  }
  if (refs.studioProjectId) {
    const proj = db.getStudioProjectById(refs.studioProjectId);
    if (!proj || proj.workspaceId !== workspaceId) {
      return { ok: false, status: 404, error: "Referenced studio project not found in this workspace" };
    }
  }
  if (refs.studioDeliverableId) {
    const del = db.getStudioDeliverableById(workspaceId, refs.studioDeliverableId);
    if (!del) {
      return { ok: false, status: 404, error: "Referenced studio deliverable not found in this workspace" };
    }
  }
  return { ok: true };
}

function canManageWorkspace(user: UserRecord, workspaceId: string): boolean {
  if (isFullSystemAdmin(user.systemRole)) return true;
  const ws = db.getWorkspaceById(workspaceId);
  if (!ws) return false;
  if (ws.ownerId === user.id) return true;
  const member = db.getWorkspaceMember(workspaceId, user.id);
  return member?.role === "owner" || member?.role === "admin";
}

function isWorkspaceOwnerOrAdmin(user: UserRecord, workspaceId: string): boolean {
  if (isFullSystemAdmin(user.systemRole)) return true;
  const ws = db.getWorkspaceById(workspaceId);
  if (!ws) return false;
  if (ws.ownerId === user.id) return true;
  const member = db.getWorkspaceMember(workspaceId, user.id);
  return member?.role === "owner";
}

function getEffectiveWorkspaceMember(user: UserRecord, workspaceId: string) {
  return db.getWorkspaceMember(workspaceId, user.id);
}

function canEditWorkspaceContent(user: UserRecord, workspaceId: string): boolean {
  if (isFullSystemAdmin(user.systemRole)) return true;
  const ws = db.getWorkspaceById(workspaceId);
  if (!ws) return false;
  if (ws.ownerId === user.id) return true;
  const member = db.getWorkspaceMember(workspaceId, user.id);
  if (!member) return false;
  if (member.role === "viewer" || member.role === "client") return false;
  if (member.role === "collaborator") {
    return Boolean(member.permissions?.canEditAll || member.permissions?.canCreateProjects);
  }
  return member.role === "owner" || member.role === "admin" || member.role === "editor" || member.role === "member";
}

function canDeleteWorkspaceContent(user: UserRecord, workspaceId: string): boolean {
  if (isFullSystemAdmin(user.systemRole)) return true;
  const ws = db.getWorkspaceById(workspaceId);
  if (!ws) return false;
  if (ws.ownerId === user.id) return true;
  const member = db.getWorkspaceMember(workspaceId, user.id);
  if (!member) return false;
  return member.role === "owner" || member.role === "admin" || member.role === "editor" || member.role === "member";
}

function canApproveInWorkspace(user: UserRecord, workspaceId: string): boolean {
  if (isFullSystemAdmin(user.systemRole)) return true;
  const ws = db.getWorkspaceById(workspaceId);
  if (!ws) return false;
  if (ws.ownerId === user.id) return true;
  const member = db.getWorkspaceMember(workspaceId, user.id);
  if (!member || member.role === "viewer") return false;
  return member.permissions?.canApprove ?? (member.role === "owner" || member.role === "admin" || member.role === "client");
}

function canRequestRevisionsInWorkspace(user: UserRecord, workspaceId: string): boolean {
  if (isFullSystemAdmin(user.systemRole)) return true;
  const ws = db.getWorkspaceById(workspaceId);
  if (!ws) return false;
  if (ws.ownerId === user.id) return true;
  const member = db.getWorkspaceMember(workspaceId, user.id);
  if (!member || member.role === "viewer") return false;
  return member.permissions?.canRequestRevisions ?? true;
}

function canCommentInWorkspace(user: UserRecord, workspaceId: string): boolean {
  if (isFullSystemAdmin(user.systemRole)) return true;
  const ws = db.getWorkspaceById(workspaceId);
  if (!ws) return false;
  if (ws.ownerId === user.id) return true;
  const member = db.getWorkspaceMember(workspaceId, user.id);
  if (!member || member.role === "viewer") return false;
  return member.permissions?.canComment ?? true;
}

function canViewInternalNotesInWorkspace(user: UserRecord, workspaceId: string): boolean {
  if (isFullSystemAdmin(user.systemRole)) return true;
  const ws = db.getWorkspaceById(workspaceId);
  if (!ws) return false;
  if (ws.ownerId === user.id) return true;
  const member = db.getWorkspaceMember(workspaceId, user.id);
  if (!member) return false;
  if (member.role === "viewer" || member.role === "client" || member.role === "collaborator") {
    return false;
  }
  return member.permissions?.canViewInternalNotes ?? true;
}

const authRateLimit = createRateLimiter({
  namespace: "auth",
  windowMs: 60_000,
  getLimit: () => {
    const parsed = Number(process.env.AUTH_RATE_LIMIT_PER_MIN || 30);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 30;
  },
  errorMessage: "Too many authentication attempts. Please wait a moment and try again.",
});

const aiRateLimit = createRateLimiter({
  namespace: "ai",
  windowMs: 60_000,
  getLimit: () => {
    const setting = db.getPlatformSettings()?.aiRateLimitPerMin;
    return typeof setting === "number" && setting > 0 ? setting : 60;
  },
  errorMessage: "AI rate limit exceeded. Please wait before submitting another AI request.",
});


export interface AuthenticatedRequest extends Request {
  user?: UserRecord;
  session?: SessionRecord;
}

// Authentication Middleware: Strictly requires a valid authenticated session
export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  let token = "";
  if (authHeader && authHeader.startsWith("Bearer ")) {
    token = authHeader.split(" ")[1]?.trim() || "";
  }

  // Treat string "undefined", "null", or empty values as missing token
  if (token === "undefined" || token === "null" || !token) {
    return res.status(401).json({ error: "Unauthorized: Missing authentication token" });
  }

  const session = db.getSession(token);
  if (!session) {
    return res.status(401).json({ error: "Unauthorized: Invalid or expired session token" });
  }

  const user = db.getUserById(session.userId);
  if (!user) {
    return res.status(401).json({ error: "Unauthorized: User not found for session" });
  }

  if (user.status === "suspended") {
    return res.status(403).json({ error: "Forbidden: Account is suspended" });
  }

  req.user = user;
  req.session = session;
  return next();
}

export function resolveOptionalUser(req: Request): UserRecord | undefined {
  const authHeader = req.headers.authorization;
  let token = "";
  if (authHeader && authHeader.startsWith("Bearer ")) {
    token = authHeader.split(" ")[1]?.trim() || "";
  }
  if (!token || token === "undefined" || token === "null") return undefined;
  const session = db.getSession(token);
  if (!session) return undefined;
  const user = db.getUserById(session.userId);
  if (!user || user.status === "suspended") return undefined;
  return user;
}

// Workspace Access Verification Middleware
export function requireWorkspaceAccess(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const paramWsId = typeof req.params.workspaceId === "string" ? req.params.workspaceId.trim() : "";
  const bodyWsId = typeof req.body?.workspaceId === "string" ? req.body.workspaceId.trim() : "";
  const queryWsId = typeof req.query?.workspaceId === "string" ? req.query.workspaceId.trim() : "";

  if (paramWsId && ((bodyWsId && bodyWsId !== paramWsId) || (queryWsId && queryWsId !== paramWsId))) {
    return res.status(400).json({ error: "Workspace ID mismatch between route parameter and payload" });
  }

  const workspaceId = paramWsId || bodyWsId || queryWsId;
  if (!workspaceId) {
    return res.status(400).json({ error: "Workspace ID is required" });
  }

  const wsExists = db.getWorkspaceById(workspaceId);
  if (!wsExists) {
    return res.status(404).json({ error: "Workspace not found" });
  }

  if (!req.user) {
    return res.status(401).json({ error: "Unauthorized: Active session required" });
  }

  if (wsExists.status === "suspended" && !isPrivilegedSystemRole(req.user.systemRole)) {
    return res.status(403).json({ error: "Forbidden: Workspace is suspended" });
  }

  const hasWorkspaceAccess =
    req.user.systemRole === "super_admin" ||
    req.user.systemRole === "admin" ||
    wsExists.ownerId === req.user.id ||
    db.getWorkspacesForUser(req.user.id).some((w) => w.id === workspaceId);
  if (!hasWorkspaceAccess) {
    return res.status(403).json({ error: "Forbidden: You do not have access to this workspace" });
  }

  if (wsExists.identityType !== "artist") {
    return res.status(410).json({
      error: "This legacy workspace type is retired. Its records are preserved and are not available through the Artist platform.",
      code: "LEGACY_WORKSPACE_RETIRED",
    });
  }

  next();
}

// Optional workspace access check for AI routes that accept an optional workspaceId
export function requireOptionalWorkspaceAccess(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const hasWorkspaceId =
    (typeof req.params.workspaceId === "string" && req.params.workspaceId.trim().length > 0) ||
    (typeof req.body?.workspaceId === "string" && req.body.workspaceId.trim().length > 0) ||
    (typeof req.query?.workspaceId === "string" && req.query.workspaceId.trim().length > 0);
  if (!hasWorkspaceId) {
    return next();
  }
  return requireWorkspaceAccess(req, res, next);
}

export function requireWorkspaceIdentity(expected: IdentityType) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const workspaceId =
      (typeof req.params.workspaceId === "string" && req.params.workspaceId.trim()) ||
      (typeof req.body?.workspaceId === "string" && req.body.workspaceId.trim()) ||
      (typeof req.query?.workspaceId === "string" && req.query.workspaceId.trim()) ||
      "";
    const ws = workspaceId ? db.getWorkspaceById(workspaceId) : undefined;
    if (!ws) {
      return res.status(404).json({ error: "Workspace not found" });
    }
    if (ws.identityType !== expected) {
      return res.status(403).json({
        error: `Forbidden: This domain resource is restricted to ${expected === "artist" ? "Artist" : "Brand"} workspaces`,
        expectedIdentity: expected,
        actualIdentity: ws.identityType,
      });
    }
    return next();
  };
}

export function requireOptionalWorkspaceIdentity(expected: IdentityType) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const workspaceId =
      (typeof req.params.workspaceId === "string" && req.params.workspaceId.trim()) ||
      (typeof req.body?.workspaceId === "string" && req.body.workspaceId.trim()) ||
      (typeof req.query?.workspaceId === "string" && req.query.workspaceId.trim()) ||
      "";
    if (!workspaceId) return next();
    const ws = db.getWorkspaceById(workspaceId);
    if (ws && ws.identityType !== expected) {
      return res.status(403).json({
        error: `Forbidden: This tool is restricted to ${expected === "artist" ? "Artist" : "Brand"} workspaces`,
        expectedIdentity: expected,
        actualIdentity: ws.identityType,
      });
    }
    return next();
  };
}

// Admin Authorization Middleware (Least-Privilege Roles: super_admin, admin, support)
export function requireAdmin(allowedRoles: ('super_admin' | 'admin' | 'support')[] = ['super_admin', 'admin', 'support']) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ error: "Unauthorized: Authentication required" });
    }

    if (req.user.status === 'suspended') {
      return res.status(403).json({ error: "Forbidden: Account is suspended" });
    }

    const currentRole = req.user.systemRole || "user";

    if (currentRole === "user" || !allowedRoles.includes(currentRole as any)) {
      db.createAdminAuditLog({
        adminUserId: req.user.id,
        adminEmail: req.user.email,
        adminName: req.user.fullName,
        adminRole: currentRole as any,
        action: "UNAUTHORIZED_ADMIN_ATTEMPT",
        targetType: "security",
        targetId: req.path,
        targetName: "Admin Endpoint",
        details: { attemptedRole: currentRole, requiredRoles: allowedRoles, method: req.method, path: req.path },
        ipAddress: req.ip || "127.0.0.1",
        result: "denied"
      });

      return res.status(403).json({
        error: "Forbidden: Insufficient administrative privileges",
        requiredRoles: allowedRoles,
        currentRole
      });
    }

    // Note: Production is strictly blocked from creating demo sessions; in non-production
    // sandboxes, Demo Super Admin operates with full Admin HQ sandbox capabilities.
    next();
  };
}

export const apiRouter = Router();

registerDomainAiRoutes(apiRouter, {
  requireAuth,
  requireOptionalWorkspaceAccess,
  requireOptionalWorkspaceIdentity,
  aiRateLimit,
});

// --- Auth Routes ---
apiRouter.get("/auth/setup-status", (_req: Request, res: Response) => {
  const hasSuperAdmin = db.hasSuperAdmin();
  const envBootstrapConfigured = db.isEnvAdminBootstrapConfigured();
  res.json({
    ownerAdminClaimed: hasSuperAdmin,
    envBootstrapConfigured,
    allowFirstRunClaim: !hasSuperAdmin && !envBootstrapConfigured,
    demoEnabled: isDemoModeEnabled(),
    adminDemoEnabled: isAdminDemoEnabled(),
  });
});

apiRouter.post("/auth/bootstrap-owner", authRateLimit, async (req: Request, res: Response) => {
  if (db.hasSuperAdmin()) {
    return res.status(403).json({
      error: "Forbidden: Platform owner administrator has already been claimed.",
    });
  }
  if (db.isEnvAdminBootstrapConfigured()) {
    return res.status(403).json({
      error: "Forbidden: Administrator provisioning is managed by server environment configuration.",
    });
  }

  const { email, password, fullName } = req.body || {};
  if (!isValidEmailFormat(email)) {
    return res.status(400).json({ error: "A valid email address is required" });
  }
  const nameCheck = validateBoundedString(fullName, "fullName", {
    required: true,
    minLength: 2,
    maxLength: 120,
  });
  if (!nameCheck.ok) {
    return res.status(400).json({ error: nameCheck.error });
  }
  if (typeof password !== "string" || password.length < 12 || password.length > 256) {
    return res.status(400).json({
      error: "Owner password must be between 12 and 256 non-default characters",
    });
  }

  try {
    const { user, session } = db.claimInitialOwnerAdmin({
      email,
      password,
      fullName: nameCheck.value,
      ipAddress: req.ip || "127.0.0.1",
    });
    await db.flushPersistence();
    res.status(201).json({
      message: "Owner administrator account created successfully",
      token: session.token,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        avatarUrl: user.avatarUrl,
        defaultWorkspaceId: user.defaultWorkspaceId,
        systemRole: user.systemRole,
        status: user.status || "active",
        emailVerified: true,
        emailVerifiedAt: user.emailVerifiedAt || null,
      },
      workspaces: [],
      activeWorkspace: null,
      isDemo: false,
    });
  } catch (err: any) {
    if (err?.code === "PERSISTENCE_WRITE_FAILED") {
      return res.status(503).json({ error: "Persistence write failed; please retry shortly.", code: "PERSISTENCE_WRITE_FAILED" });
    }
    const msg = err?.message || "Failed to provision initial owner administrator";
    const status = msg.toLowerCase().includes("already") ? 403 : 400;
    res.status(status).json({ error: msg });
  }
});

apiRouter.post("/auth/password-reset/request", authRateLimit, async (req: Request, res: Response) => {
  const { email } = req.body || {};
  if (!isValidEmailFormat(email)) {
    return res.status(400).json({ error: "A valid email address is required" });
  }

  const isProd = (process.env.NODE_ENV || "").toLowerCase().trim() === "production";
  const result = db.createPasswordResetToken(email, 30);

  if (result.issued) {
    try {
      await db.flushPersistence();
    } catch {
      return res.status(503).json({ error: "Persistence write failed; please retry shortly.", code: "PERSISTENCE_WRITE_FAILED" });
    }
  }

  if (result.issued && result.user && result.rawToken && result.record) {
    void notificationService.sendPasswordResetEmail({
      userId: result.user.id,
      workspaceId: result.user.defaultWorkspaceId,
      recipientEmail: result.user.email,
      recipientName: result.user.fullName,
      rawToken: result.rawToken,
      tokenRecordId: result.record.id,
      expiresMinutes: 30,
    });
    if (result.user.defaultWorkspaceId) {
      void notificationService.emit({
        workspaceId: result.user.defaultWorkspaceId,
        eventType: "security.profile_updated",
        title: "Password Recovery Requested",
        message: `A password reset link was issued for ${result.user.email}. If this was not you, contact your administrator immediately.`,
        category: "security",
        severity: "high",
        type: "warning",
        userId: result.user.id,
        entityType: "user",
        entityId: result.user.id,
        actionTab: "profile",
        actionLabel: "Account Security",
        idempotencyKey: `security.pwd_reset_alert:${result.user.id}:${result.record.id}`,
        channels: ["in_app"],
      });
    }
  }

  res.json({
    ok: true,
    message:
      "If an active account matches that email address, recovery instructions and a temporary reset code have been issued.",
    ...(!isProd && result.issued && result.rawToken
      ? {
          resetTokenPreview: result.rawToken,
          expiresAt: result.record?.expiresAt,
        }
      : {}),
  });
});

apiRouter.post("/auth/password-reset/confirm", authRateLimit, async (req: Request, res: Response) => {
  const { token, newPassword } = req.body || {};
  if (typeof token !== "string" || !token.trim()) {
    return res.status(400).json({ error: "Reset token is required" });
  }
  if (typeof newPassword !== "string" || newPassword.length < 8 || newPassword.length > 256) {
    return res.status(400).json({ error: "New password must be between 8 and 256 characters" });
  }

  const result = db.confirmPasswordResetToken(token, newPassword);
  if (!result.ok || !result.user) {
    return res.status(400).json({ error: result.reason || "Invalid or expired reset token" });
  }

  try {
    await db.flushPersistence();
  } catch {
    return res.status(503).json({ error: "Persistence write failed; please retry shortly.", code: "PERSISTENCE_WRITE_FAILED" });
  }

  res.json({
    ok: true,
    message: "Password updated successfully. All prior sessions have been signed out.",
  });
});

apiRouter.post("/auth/bootstrap-status", requireAuth, requireAdmin(["super_admin"]), (req, res) => { res.json({ bootstrapConfigured: db.isEnvAdminBootstrapConfigured(), ownerAdminClaimed: db.hasSuperAdmin() }); });
apiRouter.post("/auth/signup", authRateLimit, async (req: Request, res: Response) => {
  const settings = db.getPlatformSettings();
  if (settings?.maintenanceMode) {
    return res.status(503).json({ error: "Platform is temporarily in maintenance mode" });
  }
  if (settings && settings.allowNewSignups === false) {
    return res.status(403).json({ error: "New account registration is currently disabled" });
  }

  const { email, password, fullName, identityType, workspaceName, bio, genreOrNiche } = req.body || {};
  if (!isValidEmailFormat(email)) {
    return res.status(400).json({ error: "A valid email address is required" });
  }
  const nameCheck = validateBoundedString(fullName, "fullName", { required: true, minLength: 2, maxLength: 120 });
  if (!nameCheck.ok) {
    return res.status(400).json({ error: nameCheck.error });
  }
  if (typeof password !== "string" || password.length < 8 || password.length > 256) {
    return res.status(400).json({ error: "Password must be between 8 and 256 characters" });
  }

  if (identityType !== undefined && identityType !== "artist") {
    return res.status(400).json({ error: "KeedoHub accounts are for artists only." });
  }
  const wsNameCheck = validateBoundedString(workspaceName, "workspaceName", { maxLength: 120 });
  if (!wsNameCheck.ok) {
    return res.status(400).json({ error: wsNameCheck.error });
  }
  const bioCheck = validateBoundedString(bio, "bio", { maxLength: 1000 });
  if (!bioCheck.ok) {
    return res.status(400).json({ error: bioCheck.error });
  }
  const nicheCheck = validateBoundedString(genreOrNiche, "genreOrNiche", { maxLength: 120 });
  if (!nicheCheck.ok) {
    return res.status(400).json({ error: nicheCheck.error });
  }

  try {
    const user = db.createUser(email, password, nameCheck.value);
    db.recordUserLogin(user.id);
    const session = db.createSession(user.id);
    
    // Create initial workspace for new user
    const initialType: IdentityType = "artist";
    const initialName = wsNameCheck.value || nameCheck.value;
    const workspace = db.createWorkspace(user.id, initialName, initialType, bioCheck.value, nicheCheck.value);
    db.recordLifecycleEvent({
      userId: user.id,
      workspaceId: workspace.id,
      identityType: initialType,
      eventType: "member.registered",
      source: req.body?.attributionSource ? String(req.body.attributionSource).slice(0, 80) : "signup",
      idempotencyKey: `signup:${user.id}:${workspace.id}`,
      entityType: "workspace",
      entityId: workspace.id,
      attribution:
        req.body?.attribution && typeof req.body.attribution === "object"
          ? req.body.attribution
          : undefined,
    });
    db.evaluateAndPersistWorkspaceLifecycle(workspace.id, user.id);
    const verif = db.createEmailVerificationToken(user.id, user.email);
    await db.flushPersistence();
    const isProd = (process.env.NODE_ENV || "").toLowerCase().trim() === "production";
    const verifEmailResult = await notificationService
      .sendVerificationEmail({
        userId: user.id,
        workspaceId: workspace.id,
        recipientEmail: user.email,
        recipientName: user.fullName,
        rawToken: verif.rawToken,
        tokenRecordId: verif.record.id,
        expiresHours: 24,
      })
      .catch(() => ({
        success: false,
        provider: "none" as const,
        status: "failed" as const,
        isTestMode: false,
        error: "Verification email dispatch failed.",
      }));

    res.status(201).json({
      message: "Account created successfully",
      token: session.token,
      verificationRequired: true,
      emailVerificationStatus: "pending",
      verificationEmailStatus: verifEmailResult.status,
      verificationEmailDelivered: verifEmailResult.status === "delivered",
      ...(verifEmailResult.isTestMode ? { verificationEmailTestMode: true } : {}),
      ...(!isProd ? { verificationTokenPreview: verif.rawToken } : {}),
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        avatarUrl: user.avatarUrl,
        defaultWorkspaceId: workspace.id,
        systemRole: "user",
        status: user.status || "active",
        emailVerified: Boolean(user.emailVerified),
        emailVerifiedAt: user.emailVerifiedAt || null,
        isDemo: false,
      },
      activeWorkspace: workspace,
      workspaces: [{ ...workspace, role: "owner" }],
      isDemo: false,
    });
  } catch (err: any) {
    if (err?.code === "PERSISTENCE_WRITE_FAILED") {
      return res.status(503).json({ error: "Persistence write failed; please retry shortly.", code: "PERSISTENCE_WRITE_FAILED" });
    }
    res.status(400).json({ error: err.message || "Failed to create account" });
  }
});

apiRouter.post("/auth/login", authRateLimit, (req: Request, res: Response) => {
  const { email, password } = req.body || {};
  if (typeof email !== "string" || typeof password !== "string" || !email.trim() || !password) {
    return res.status(400).json({ error: "Email and password are required" });
  }

  const user = db.getUserByEmail(email);
  if (!user || !db.verifyPassword(user, password)) {
    return res.status(401).json({ error: "Invalid email or password" });
  }

  if (user.status === "suspended") {
    return res.status(403).json({ error: "Forbidden: Account is suspended" });
  }

  db.recordUserLogin(user.id);
  const session = db.createSession(user.id);
  const workspaces = db.getWorkspacesForUser(user.id).filter((workspace) => workspace.identityType === "artist");
  const activeWorkspace = workspaces.find((w) => w.id === user.defaultWorkspaceId) || workspaces[0] || null;

  res.json({
    message: "Logged in successfully",
    token: session.token,
    user: {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      avatarUrl: user.avatarUrl,
      defaultWorkspaceId: user.defaultWorkspaceId,
      systemRole: user.systemRole || "user",
      status: user.status || "active",
      emailVerified: Boolean(user.emailVerified),
      emailVerifiedAt: user.emailVerifiedAt || null,
      isDemo: false,
    },
    workspaces,
    activeWorkspace,
    isDemo: false,
  });
});

apiRouter.get("/auth/me", requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const user = req.user!;
  const workspaces = db.getWorkspacesForUser(user.id).filter((workspace) => workspace.identityType === "artist");
  const activeWorkspace = workspaces.find((w) => w.id === user.defaultWorkspaceId) || workspaces[0] || null;
  const isDemoSession = Boolean(user.email?.toLowerCase().endsWith("@keedohub.demo"));

  // Echo the raw bearer token as-is so the client can refresh its copy.
  const rawHeader = req.headers.authorization || "";
  const rawToken = rawHeader.startsWith("Bearer ") ? rawHeader.slice(7).trim() : "";

  res.json({
    token: rawToken,
    user: {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      avatarUrl: user.avatarUrl,
      defaultWorkspaceId: user.defaultWorkspaceId,
      systemRole: user.systemRole || "user",
      status: user.status || "active",
      emailVerified: Boolean(user.emailVerified),
      emailVerifiedAt: user.emailVerifiedAt || null,
      isDemo: isDemoSession,
    },
    workspaces,
    activeWorkspace,
    isDemo: isDemoSession,
  });
});

apiRouter.patch("/auth/me", requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const body = req.body || {};
  const disallowed = ["systemRole", "role", "status", "emailVerified", "emailVerifiedAt", "defaultWorkspaceId", "passwordHash", "id", "email"];
  for (const key of disallowed) {
    if (body[key] !== undefined) {
      return res.status(403).json({ error: `Forbidden: '${key}' cannot be modified via self-service profile` });
    }
  }
  const { fullName, avatarUrl } = body;
  const nameCheck = fullName !== undefined
    ? validateBoundedString(fullName, "fullName", { required: true, minLength: 2, maxLength: 120 })
    : null;
  if (nameCheck && !nameCheck.ok) {
    return res.status(400).json({ error: nameCheck.error });
  }
  const avatarCheck = avatarUrl !== undefined ? validateAssetUrlField(avatarUrl, "avatarUrl") : null;
  if (avatarCheck && !avatarCheck.ok) {
    return res.status(400).json({ error: avatarCheck.error });
  }
  const updated = db.updateUserProfileSelf(req.user!.id, {
    ...(nameCheck ? { fullName: nameCheck.value } : {}),
    ...(avatarCheck && avatarCheck.value ? { avatarUrl: avatarCheck.value } : {}),
  });
  if (!updated) return res.status(404).json({ error: "User not found" });
  res.json({
    user: {
      id: updated.id,
      email: updated.email,
      fullName: updated.fullName,
      avatarUrl: updated.avatarUrl,
      defaultWorkspaceId: updated.defaultWorkspaceId,
      systemRole: updated.systemRole || "user",
      status: updated.status || "active",
      emailVerified: Boolean(updated.emailVerified),
      emailVerifiedAt: updated.emailVerifiedAt || null,
    },
  });
});

apiRouter.post("/auth/verification/request", requireAuth, authRateLimit, async (req: AuthenticatedRequest, res: Response) => {
  const user = req.user!;
  if (user.emailVerified) {
    return res.json({ alreadyVerified: true, emailVerified: true, message: "Email address is already verified." });
  }
  const verif = db.createEmailVerificationToken(user.id, user.email);
  const emailResult = await notificationService
    .sendVerificationEmail({
      userId: user.id,
      workspaceId: user.defaultWorkspaceId,
      recipientEmail: user.email,
      recipientName: user.fullName,
      rawToken: verif.rawToken,
      tokenRecordId: verif.record.id,
      expiresHours: 24,
    })
    .catch(() => ({
      success: false,
      provider: "none" as const,
      status: "failed" as const,
      isTestMode: false,
      error: "Verification email dispatch failed.",
    }));
  if (user.defaultWorkspaceId) {
    void notificationService.emit({
      workspaceId: user.defaultWorkspaceId,
      eventType: "security.email_verification",
      title: "Email Verification Link Issued",
      message: `A verification link was requested for account email ${user.email}. Complete verification to secure your workspace.`,
      category: "security",
      severity: "medium",
      type: "info",
      userId: user.id,
      entityType: "user",
      entityId: user.id,
      actionTab: "profile",
      actionLabel: "Verify Email",
      idempotencyKey: `security.email_verif_alert:${user.id}:${verif.record.id}`,
      channels: ["in_app"],
    });
  }
  const isProd = (process.env.NODE_ENV || "").toLowerCase().trim() === "production";
  const delivered = emailResult.status === "delivered";
  res.status(201).json({
    emailVerified: false,
    expiresAt: verif.record.expiresAt,
    emailDeliveryStatus: emailResult.status,
    emailDelivered: delivered,
    ...(emailResult.isTestMode ? { emailTestMode: true } : {}),
    message: delivered
      ? "Verification link sent to your email address."
      : emailResult.status === "test_sent"
      ? "Verification email dispatched in Resend test mode (redirected to the configured test inbox)."
      : emailResult.status === "simulated"
      ? "Verification link created in sandbox mode (no external email sent)."
      : "Verification link created, but outbound email could not be delivered right now.",
    ...(!isProd ? { verificationTokenPreview: verif.rawToken } : {}),
  });
});

apiRouter.post("/auth/verification/confirm", authRateLimit, async (req: Request, res: Response) => {
  const { token } = req.body || {};
  if (typeof token !== "string" || !token.trim()) {
    return res.status(400).json({ error: "Verification token is required" });
  }
  const result = db.confirmEmailVerificationToken(token);
  if (!result.ok || !result.user) {
    return res.status(400).json({ error: result.reason || "Invalid or expired verification token" });
  }
  try {
    await db.flushPersistence();
  } catch {
    return res.status(503).json({ error: "Persistence write failed; please retry shortly.", code: "PERSISTENCE_WRITE_FAILED" });
  }
  res.json({
    verified: true,
    emailVerified: true,
    emailVerifiedAt: result.user.emailVerifiedAt,
    message: "Email address verified successfully.",
  });
});

apiRouter.post("/auth/logout", requireAuth, (req: AuthenticatedRequest, res: Response) => {
  if (req.session) {
    db.deleteSession(req.session.token);
  }
  res.json({ message: "Logged out successfully" });
});

// --- Demo Preview Mode (Customer identities only; disabled in production) ---
apiRouter.post("/auth/demo", authRateLimit, async (req: Request, res: Response) => {
  if (!isDemoModeEnabled()) {
    return res.status(403).json({ error: "Demo authentication is disabled in this environment." });
  }

  const { demoType, demoTier: rawDemoTier } = req.body || {};

  if (demoType === "admin" || demoType === "super_admin" || demoType === "support") {
    return res.status(403).json({
      error: "Forbidden: Demo authentication cannot grant administrative or privileged roles.",
    });
  }

  if (demoType !== "artist") {
    return res.status(400).json({ error: "KeedoHub demos are for artists only." });
  }

  const demoTier: "pro" | "premier" = rawDemoTier === "premier" ? "premier" : "pro";
  const demoPlanCode = demoTier === "premier" ? "artist_premier" : "artist_pro";

  try {
    const demoName = "Ziko Lomoyen";
    const demoEmail = `demo.artist.${Date.now()}.${crypto.randomBytes(3).toString("hex")}@keedohub.demo`;

    const demoPassword = crypto.randomBytes(24).toString("hex");
    const createdDemoUser = db.createUser(demoEmail, demoPassword, demoName);
    db.updateUserSystemRole(createdDemoUser.id, "user");
    db.updateUserStatus(createdDemoUser.id, "active");
    db.recordUserLogin(createdDemoUser.id);
    const persistedDemoUser = db.getUserById(createdDemoUser.id)!;

    // Create demo session
    const session = db.createSession(persistedDemoUser.id);

    // Create demo workspace
    const demoWorkspace = db.createWorkspace(
      persistedDemoUser.id,
      "Ziko Lomoyen",
      "artist",
      "Afro-Fusion & Contemporary African Pop artist building intentional sonic and visual worlds.",
      "Afro-Fusion / Contemporary African Pop",
      "",
    );
    
    // Set as default workspace
    db.updateDefaultWorkspaceId(persistedDemoUser.id, demoWorkspace.id);
    persistedDemoUser.defaultWorkspaceId = demoWorkspace.id;

    const nowDemoIso = new Date().toISOString();
    const demoCoverPng = makeInlineArtworkPngDataUri([11, 12, 18], [28, 16, 36], [225, 29, 72]);
    const demoPromoPng = makeInlineArtworkPngDataUri([16, 24, 39], [28, 25, 42], [245, 158, 11]);
    const demoPortraitPng = makeInlineArtworkPngDataUri([18, 14, 12], [58, 34, 16], [217, 119, 6]);

    db.updateArtistDNA(demoWorkspace.id, {
      artistIdentity: "Ziko Lomoyen",
      artistName: "Ziko Lomoyen",
      stageName: "Ziko Lomoyen",
      bio: "Ziko Lomoyen is a Lagos-born Afro-Fusion and Contemporary African Pop artist weaving warm highlife guitar grooves, resonant vocal storytelling, and intentional nocturnal visual worlds.",
      story: "Ziko Lomoyen is a Lagos-born Afro-Fusion and Contemporary African Pop artist weaving warm highlife guitar grooves, resonant vocal storytelling, and intentional nocturnal visual worlds.",
      genre: "Afro-Fusion",
      primaryGenre: "Afro-Fusion",
      secondaryGenres: ["Contemporary African Pop", "Alté"],
      subgenre: "Warm rhythmic percussion, resonant vocal delivery, and syncopated highlife guitar grooves.",
      soundDescription: "Warm rhythmic percussion, resonant vocal delivery, and syncopated highlife guitar grooves.",
      location: "Lagos, Nigeria",
      goals: "Scale ENU WIRE globally across editorial playlists, visual rollouts, and press.",
      audienceDemographics: "Contemporary African music listeners, global Afro-fusion curators, diaspora tastemakers.",
      visualDirection: "Warm amber highlights cutting through deep obsidian grain, tactile editorial portraiture, and disciplined brutalist display typography.",
      pressPhotoUrl: demoPortraitPng,
      portraitUrl: demoPortraitPng,
      contentPillars: ["Studio Sessions", "Lyric Storytelling", "Visual Worldbuilding"],
      platforms: ["Spotify", "Apple Music", "Instagram", "TikTok"],
      likenessConsentApproved: true,
      likenessConsentUpdatedAt: nowDemoIso,
      creativeIdentityRevisionHistory: [
        buildRevisionHistoryEvent({
          versionId: "vi_demo_ziko_v1",
          versionNumber: 1,
          event: "published",
          actorName: "KeedoHub Creative Dept",
          actorRole: "admin",
          note: "Published v1 'Obsidian Amber Nocturne' for artist review.",
          at: nowDemoIso,
        }),
      ],
    });

    CreativeBrainService.approveArtistVisualIdentityDirection({
      workspaceId: demoWorkspace.id,
      actorName: "Ziko Lomoyen",
      feedback: "Approved visual direction for the ENU WIRE era.",
      spec: {
        id: "vi_demo_ziko_v1",
        versionNumber: 1,
        visualDirectionId: "experimental-afrofuturist",
        directionName: "Obsidian Amber Nocturne",
        directionSummary:
          "Warm amber highlights cutting through deep obsidian grain, tactile editorial portraiture, and disciplined brutalist typography tailored for modern Afro-Fusion storytelling.",
        visualMood: "Nocturnal · Warm Amber · Editorial Contrast",
        themeMode: "dark",
        colorPalette: {
          primary: "#D97706",
          secondary: "#1C1917",
          accent: "#E11D48",
          canvas: "#0B0D12",
          ink: "#F5EFE6",
        },
        typographyDirection: {
          headingFont: "Space Grotesk",
          bodyFont: "Plus Jakarta Sans",
          mood: "brutalist_narrow",
          treatmentNotes:
            "Tight uppercase display titles paired with generous tabular metadata and warm ivory body legibility.",
        },
        imageryRules: [
          "Anchor key frames in warm amber rim light against deep obsidian shadow.",
          "Foreground authentic studio instruments, vinyl tactility, and Lagos twilight architecture.",
          "Keep artist portraiture editorial and strictly distinct from single cover illustrations.",
        ],
        compositionRules: [
          "Use asymmetric rule-of-thirds framing with disciplined negative space for bold headlines.",
          "Reserve crisp hairline rules and monospaced coordinates for track and era metadata.",
        ],
        avoidRules: [
          "Avoid sterile neon-purple gradients or stock concert silhouettes.",
          "Never crowd headlines over focal portrait eyes or warm highlights.",
        ],
        photographyTreatment:
          "Low-key studio and dusk street portraiture with warm amber rim lighting, subtle 35mm grain, and shallow depth of field.",
        graphicElements: [
          "Hairline framing rules",
          "Monospace coordinate stamps",
          "Warm analog film grain",
          "Amber keyline accents",
        ],
        motionIdentity:
          "Measured percussive drift with slow editorial push-ins, smooth cross-dissolves, and crisp kinetic title holds synced to Afro-fusion tempo.",
        preferredVisualFamilies: ["editorial_portrait", "kinetic_typography", "dark_cinema"],
        genreCulturalInfluences: ["Lagos Alté Editorial", "Modern Highlife Vinyl", "Contemporary Afro-Fusion"],
        consistencyRules: [
          "Maintain #0B0D12 obsidian ground and #D97706 amber focal contrast across pre-release and drop kits.",
        ],
        groundedSignalsUsed: [
          "Artist Name: Ziko Lomoyen",
          "Genre: Afro-Fusion · Contemporary African Pop",
          "Location: Lagos, Nigeria",
          "Likeness Consent: Approved",
        ],
        createdBy: "KeedoHub Creative Dept",
        reviewedBy: "KeedoHub Studio Director",
        reviewedAt: nowDemoIso,
        publishedBy: "KeedoHub Creative Dept",
        publishedAt: nowDemoIso,
      },
    });

    db.updateArtistDNA(demoWorkspace.id, {
      creativeIdentityStatus: "approved",
      proposedVisualIdentity: null,
      artistIdentityFeedback: "",
      artistIdentityRespondedAt: nowDemoIso,
      brandBriefPendingReview: false,
      likenessConsentApproved: true,
      likenessConsentUpdatedAt: nowDemoIso,
    });

    db.upsertWorkspaceSubscription(demoWorkspace.id, {
      userId: persistedDemoUser.id,
      tier: demoTier,
      status: "active",
      planCode: demoPlanCode,
      provider: "manual",
    });
    db.updateWorkspaceMembershipTier(demoWorkspace.id, demoTier);
    
    // Seed demo data (self-contained inline artwork — zero external hotlinks)
    const project = db.createProject(demoWorkspace.id, {
      title: "ENU WIRE 2026 Rollout",
      description: "New Afro-fusion single with full creative package",
      category: "music",
      status: "in-progress",
      priority: "high",
      budget: 0,
      currency: "USD",
      deadline: "2026-11-30",
      tags: ["release", "music"],
      tasks: [],
    });
      
      const demoRelease = db.createRelease(demoWorkspace.id, {
        title: "ENU WIRE",
        artistName: "Ziko Lomoyen",
        genre: "Afro-Fusion",
        releaseType: "Single",
        releaseDate: "2026-12-15",
        status: "ready",
        coverUrl: demoCoverPng,
        narrative: "A vibrant contemporary Afro-fusion exploration of rhythm, heritage, and connection.",
        songStory: "A vibrant contemporary Afro-fusion exploration of rhythm, heritage, and connection.",
        preSaveUrl: "https://keedohub.com/pre-save/ziko-lomoyen-enu-wire",
        smartLinkUrl: "https://keedohub.com/ziko-lomoyen/enu-wire",
        dspLinks: { spotify: "https://open.spotify.com/album/enu-wire-demo" },
        phases: [],
        checklist: [],
        campaignActivation: {
          status: "demo_sandbox",
          packageKey: "single",
          activatedAt: nowDemoIso,
          updatedAt: nowDemoIso,
          source: "demo_sandbox",
        },
      } as any);

      // Attach real playable sample MP3 master audio for demo sessions
      try {
        const sampleMp3Path = path.resolve(process.cwd(), "server/assets/demo-sample-master.mp3");
        if (fs.existsSync(sampleMp3Path)) {
          const sampleBuf = fs.readFileSync(sampleMp3Path);
          const storedSample = await storePrivateAudioDurable({
            workspaceId: demoWorkspace.id,
            releaseId: demoRelease.id,
            ext: ".mp3",
            buffer: sampleBuf,
          });
          db.attachReleaseMasterAudio(demoWorkspace.id, demoRelease.id, {
            name: "ENU_WIRE_Demo_Master.mp3",
            category: "audio",
            url: "",
            size: storedSample.sizeBytes,
            mimeType: "audio/mpeg",
            fileExtension: ".mp3",
            sha256: storedSample.sha256,
            storageKey: storedSample.storageKey,
            formatLabel: "MP3",
            tags: ["master-audio", "MP3", "demo-sample", demoRelease.title],
            metadata: {
              releaseId: demoRelease.id,
              releaseTitle: demoRelease.title,
              uploadedByUserId: persistedDemoUser.id,
              isDemoSample: true,
            },
          });
        }
      } catch (sampleErr) {
        console.warn("Could not attach demo sample MP3:", sampleErr);
      }
      
      db.createAsset(demoWorkspace.id, {
        name: "ENU WIRE Cover Art",
        category: "cover",
        url: demoCoverPng,
        size: 184000,
        mimeType: "image/png",
        tags: ["cover", "artwork"],
        metadata: { approved: true, favorite: true },
        assetKind: "cover",
      });
      
      db.createAsset(demoWorkspace.id, {
        name: "Social Media Kit",
        category: "image",
        url: demoPromoPng,
        size: 142000,
        mimeType: "image/png",
        tags: ["social", "promotion"],
        metadata: { approved: false },
      });

    db.createCreativeRequest(demoWorkspace.id, {
      userId: persistedDemoUser.id,
      serviceId: "cover-art",
      serviceName: "Cover Artwork",
      budget: 50,
      currency: "USD",
      deadline: "Flexible",
      briefDetails: "Professional cover artwork for ENU WIRE single release",
      status: "completed",
      title: "Album Cover Request",
      requestType: "artwork",
      lifecycleStatus: "COMPLETED",
      membershipEntitlement: "artist_free",
      priority: "medium",
    });

      // Paired canonical request + active Production Job for Client Review Room demo
    const activeArtistReq = db.createCreativeRequest(demoWorkspace.id, {
      userId: persistedDemoUser.id,
      projectId: project.id,
      serviceId: "cover-art",
      serviceName: "Master Cover Artwork & Single Packaging",
      budget: 280,
      currency: "USD",
      deadline: "2026-11-25",
      briefDetails: "High-impact 3000x3000px single packaging artwork and social kit.",
      status: "review",
      title: "Master Cover Artwork & Single Packaging",
      requestType: "artwork",
      lifecycleStatus: "CLIENT_REVIEW",
      membershipEntitlement: "artist_free",
      assignedStudio: "artwork",
      assignedProducer: "KeedoHub Studio Director",
      priority: "high",
      clientVisibleNotes: "Version 1 sleeve concept is now ready for your review. Please inspect lighting, title typography, and let us know if revisions are required.",
    });
    const seededArtistJob = db.getProductionJobByRequestId(activeArtistReq.id);
    if (seededArtistJob) {
      db.updateProductionJob(seededArtistJob.id, {
        dueDate: new Date(Date.now() + 10 * 86400000).toISOString().split("T")[0],
        clientVisibleNotes: "Version 1 sleeve concept is now ready for your review. Please inspect lighting, title typography, and let us know if revisions are required.",
      });
      if (seededArtistJob.deliverables[0]) {
        db.addDeliverableVersion(seededArtistJob.id, seededArtistJob.deliverables[0].id, {
          title: "ENU WIRE — Cover v1 Proof",
          previewUrl: demoCoverPng,
          fileUrl: demoCoverPng,
          fileType: "image/png",
          fileSize: "1.84 MB",
          notes: "Studio proof v1 prepared for client review.",
          uploadedBy: "KeedoHub Studio Director",
          status: "client_review",
        });
      }
    }

    db.save();
    
    res.status(201).json({
      token: session.token,
      user: {
        id: persistedDemoUser.id,
        email: persistedDemoUser.email,
        fullName: persistedDemoUser.fullName,
        defaultWorkspaceId: persistedDemoUser.defaultWorkspaceId,
        systemRole: persistedDemoUser.systemRole,
        isDemo: true,
      },
      workspace: demoWorkspace,
      isDemo: true,
      demoType: demoType,
      demoTier,
      planCode: demoPlanCode,
    });
  } catch (err) {
    console.error("Demo login error:", err);
    res.status(500).json({ error: "Failed to create demo session" });
  }
});

// --- Isolated Demo Artist Tier Switch (Pro <-> Premier; demo sessions only, disabled in production) ---
apiRouter.post("/auth/demo/switch-tier", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  if (!isDemoModeEnabled()) {
    return res.status(403).json({ error: "Demo mode is disabled in this environment." });
  }
  const userEmail = String(req.user?.email || "").toLowerCase();
  if (!userEmail.endsWith("@keedohub.demo")) {
    return res.status(403).json({
      error: "Only isolated demo preview accounts can switch demo tiers.",
      code: "DEMO_ONLY_ACTION",
    });
  }
  const rawTier = req.body?.demoTier;
  if (rawTier !== "pro" && rawTier !== "premier") {
    return res.status(400).json({ error: "demoTier must be 'pro' or 'premier'." });
  }
  const workspaceId = req.user?.defaultWorkspaceId;
  const ws = workspaceId ? db.getWorkspaceById(workspaceId) : undefined;
  if (!ws || ws.ownerId !== req.user!.id || ws.identityType !== "artist") {
    return res.status(403).json({ error: "No isolated demo artist workspace found for this session." });
  }
  const planCode = rawTier === "premier" ? "artist_premier" : "artist_pro";
  const subscription = db.upsertWorkspaceSubscription(ws.id, {
    userId: req.user!.id,
    tier: rawTier,
    planCode,
    status: "active",
    provider: "manual",
    cancelAtPeriodEnd: false,
  });
  db.updateWorkspaceMembershipTier(ws.id, rawTier);
  const entitlements = db.getWorkspaceEntitlements(ws.id, true);
  await db.flushPersistence();
  return res.json({
    success: true,
    demoTier: rawTier,
    planCode,
    subscription,
    entitlements,
  });
});

// --- Temporary Development Super Admin Demo (strictly disabled in NODE_ENV=production) ---
apiRouter.post("/auth/demo/admin", authRateLimit, (req: Request, res: Response) => {
  if (isProductionEnv() || !isAdminDemoEnabled()) {
    return res.status(403).json({
      error: "Forbidden: Temporary Admin Demo authentication is disabled in production.",
    });
  }

  try {
    const demoEmail = `demo.admin.${Date.now()}.${crypto.randomBytes(3).toString("hex")}@keedohub.demo`;
    const demoPassword = crypto.randomBytes(24).toString("hex");
    const createdAdmin = db.createUser(demoEmail, demoPassword, "KeedoHub Demo Super Admin");
    db.updateUserSystemRole(createdAdmin.id, "super_admin");
    db.updateUserStatus(createdAdmin.id, "active");
    createdAdmin.emailVerified = true;
    createdAdmin.emailVerifiedAt = new Date().toISOString();
    db.recordUserLogin(createdAdmin.id);

    const persistedAdmin = db.getUserById(createdAdmin.id)!;
    const session = db.createSession(persistedAdmin.id);

    db.createAdminAuditLog({
      adminUserId: persistedAdmin.id,
      adminEmail: persistedAdmin.email,
      adminName: persistedAdmin.fullName,
      adminRole: "super_admin",
      action: "DEMO_ADMIN_SESSION_STARTED",
      targetType: "security",
      targetId: persistedAdmin.id,
      targetName: persistedAdmin.email,
      details: { sandboxMode: true, role: "super_admin" },
      ipAddress: req.ip || "127.0.0.1",
      result: "success",
    });

    db.save();

    res.status(201).json({
      token: session.token,
      user: {
        id: persistedAdmin.id,
        email: persistedAdmin.email,
        fullName: persistedAdmin.fullName,
        avatarUrl: persistedAdmin.avatarUrl,
        defaultWorkspaceId: persistedAdmin.defaultWorkspaceId,
        systemRole: "super_admin",
        status: "active",
        emailVerified: true,
        emailVerifiedAt: persistedAdmin.emailVerifiedAt || null,
        isDemo: true,
      },
      workspaces: [],
      activeWorkspace: null,
      isDemo: true,
      demoType: "admin",
      sandboxNote:
        "Temporary Dev Super Admin session. Full non-production Admin HQ and Production Brain authority enabled; strictly disabled in production.",
    });
  } catch (err) {
    console.error("Demo Admin login error:", err);
    res.status(500).json({ error: "Failed to create temporary admin demo session" });
  }
});

// --- Workspace Routes ---
apiRouter.post("/onboarding/initialize", requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const { 
    workspaceId,
    identityType, 
    name, 
    genreOrNiche, 
    stage,
    primaryGoal, 
    targetAudience, 
    positioning, 
    platforms,
    upcomingRelease,
    currentProject,
    mainOffer,
    saveAsMemory,
    rawDescription,
    location,
    careerInterests,
    enablePublicHub,
  } = req.body || {};

  if (identityType !== "artist") {
    return res.status(400).json({ error: "Artist identity and name are required for onboarding setup." });
  }
  const nameCheck = validateBoundedString(name, "name", { required: true, maxLength: 160 });
  if (!nameCheck.ok) {
    return res.status(400).json({ error: "Identity type and name are required for onboarding setup" });
  }
  const nicheCheck = validateBoundedString(genreOrNiche, "genreOrNiche", { maxLength: 160 });
  const stageCheck = validateBoundedString(stage, "stage", { maxLength: 120 });
  const goalCheck = validateBoundedString(primaryGoal, "primaryGoal", { maxLength: 1000 });
  const audienceCheck = validateBoundedString(targetAudience, "targetAudience", { maxLength: 1000 });
  const posCheck = validateBoundedString(positioning, "positioning", { maxLength: 2000 });
  const offerCheck = validateBoundedString(mainOffer, "mainOffer", { maxLength: 300 });
  const descCheck = validateBoundedString(rawDescription, "rawDescription", { maxLength: 4000 });
  const locCheck = validateBoundedString(location, "location", { maxLength: 160 });
  if (!nicheCheck.ok || !stageCheck.ok || !goalCheck.ok || !audienceCheck.ok || !posCheck.ok || !offerCheck.ok || !descCheck.ok || !locCheck.ok) {
    return res.status(400).json({ error: "Onboarding input exceeds allowed field bounds" });
  }

  let resolvedWorkspaceId: string | undefined;
  if (workspaceId !== undefined && workspaceId !== null && workspaceId !== "") {
    if (typeof workspaceId !== "string" || !workspaceId.trim()) {
      return res.status(400).json({ error: "Invalid workspaceId" });
    }
    resolvedWorkspaceId = workspaceId.trim();
    const ws = db.getWorkspaceById(resolvedWorkspaceId);
    if (!ws) {
      return res.status(404).json({ error: "Workspace not found" });
    }
    if (ws.status === "suspended" && !isFullSystemAdmin(req.user!.systemRole)) {
      return res.status(403).json({ error: "Forbidden: Suspended workspace cannot be initialized" });
    }
    if (!canManageWorkspace(req.user!, resolvedWorkspaceId)) {
      return res.status(403).json({ error: "Forbidden: Only workspace owners or admins can re-initialize this workspace" });
    }
    if (ws.identityType !== identityType) {
      return res.status(403).json({ error: "Forbidden: Existing workspace identityType cannot be modified via onboarding" });
    }
  }

  try {
    const { idempotencyKey } = req.body || {};
    const idemCheck = validateBoundedString(idempotencyKey, "idempotencyKey", { maxLength: 120 });
    if (!idemCheck.ok) {
      return res.status(400).json({ error: idemCheck.error });
    }
    const result = db.initializeOnboardedWorkspace(req.user!.id, {
      workspaceId: resolvedWorkspaceId,
      identityType,
      name: nameCheck.value,
      genreOrNiche: nicheCheck.value || undefined,
      stage: stageCheck.value || undefined,
      primaryGoal: goalCheck.value || undefined,
      targetAudience: audienceCheck.value || undefined,
      positioning: posCheck.value || undefined,
      platforms: Array.isArray(platforms) ? platforms.slice(0, 20).map((p) => String(p).slice(0, 60)) : undefined,
      upcomingRelease,
      currentProject,
      mainOffer: offerCheck.value || undefined,
      saveAsMemory,
      rawDescription: descCheck.value || undefined,
      location: locCheck.value || undefined,
      careerInterests: Array.isArray(careerInterests)
        ? careerInterests.slice(0, 12).map((c) => String(c).trim().slice(0, 80)).filter(Boolean)
        : undefined,
      enablePublicHub: typeof enablePublicHub === "boolean" ? enablePublicHub : undefined,
      idempotencyKey: idemCheck.value || undefined,
    });

    const role = getEffectiveWorkspaceMember(req.user!, result.workspace.id)?.role || "owner";
    res.status(200).json({
      message: "Creative Operating System initialized successfully",
      workspace: { ...result.workspace, role },
      initializedEntities: result.initializedEntities,
      deduplicated: Boolean(result.deduplicated),
    });
  } catch (err: any) {
    const msg = err?.message || "Failed to initialize workspace onboarding";
    if (msg.startsWith("Forbidden")) {
      return res.status(403).json({ error: msg });
    }
    if (msg.includes("not found")) {
      return res.status(404).json({ error: msg });
    }
    console.error("[Onboarding Initialize Error]", err?.name || "OnboardingError");
    res.status(400).json({ error: msg });
  }
});

apiRouter.post("/onboarding/interpret", requireAuth, requireOptionalWorkspaceAccess, aiRateLimit, async (req: AuthenticatedRequest, res: Response) => {
  const { prompt } = req.body || {};
  const promptCheck = validateBoundedString(prompt, "prompt", { required: true, maxLength: 4000 });
  if (!promptCheck.ok) {
    return res.status(400).json({ error: promptCheck.error });
  }

  const p = promptCheck.value.toLowerCase();
  const extractedGenreOrNiche = p.includes("drill")
    ? "UK Drill"
    : p.includes("afrobeats") || p.includes("afrobeat")
      ? "Afrobeats"
      : p.includes("hip-hop") || p.includes("rap") || p.includes("hip hop")
        ? "Hip-Hop"
        : p.includes("indie")
          ? "Indie Pop"
          : p.includes("r&b") || p.includes("rnb")
            ? "R&B / Soul"
            : p.includes("electronic") || p.includes("house") || p.includes("techno") || p.includes("edm")
              ? "Electronic"
              : "Contemporary Music";
  const extractedMilestone = {
    title: p.includes("ep") ? "Debut EP" : p.includes("album") ? "New Album" : "Lead Single",
    format: p.includes("ep") ? "EP" : p.includes("album") ? "Album" : "Single",
    targetDate: new Date(Date.now() + 21 * 86400000).toISOString().split("T")[0],
  };

  res.json({
    interpreted: {
      identityType: "artist",
      suggestedGenreOrNiche: extractedGenreOrNiche,
      suggestedGoal: promptCheck.value,
      suggestedMilestone: extractedMilestone,
      suggestedPlatforms: ["spotify", "instagram", "tiktok", "youtube"],
      reasoning: "Structured for an Artist workspace.",
    },
  });
});

apiRouter.get("/workspaces", requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const workspaces = db
    .getWorkspacesForUser(req.user!.id)
    .filter((workspace) => workspace.identityType === "artist");
  res.json({ workspaces });
});

apiRouter.post("/workspaces", requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const { name, identityType, bio, genreOrNiche, avatarUrl } = req.body || {};
  const nameCheck = validateBoundedString(name, "Workspace name", { required: true, maxLength: 160 });
  if (!nameCheck.ok || (identityType !== undefined && identityType !== "artist")) {
    return res.status(400).json({ error: "Workspace name is required and workspaces are Artist-only." });
  }
  const avatarCheck = validateAssetUrlField(avatarUrl, "avatarUrl");
  if (!avatarCheck.ok) {
    return res.status(400).json({ error: avatarCheck.error });
  }
  try {
    const ws = db.createWorkspace(req.user!.id, nameCheck.value, "artist", bio, genreOrNiche, avatarCheck.value);
    res.status(201).json({ workspace: { ...ws, role: "owner" } });
  } catch (err: any) {
    res.status(400).json({ error: err.message || "Failed to create workspace" });
  }
});

apiRouter.get("/workspaces/:workspaceId", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  const ws = db.getWorkspaceById(req.params.workspaceId);
  if (!ws) return res.status(404).json({ error: "Workspace not found" });
  res.json({ workspace: ws });
});

apiRouter.put("/workspaces/:workspaceId", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  const { workspaceId } = req.params;
  if (!canManageWorkspace(req.user!, workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Only workspace owners or admins can update workspace settings" });
  }

  const body = req.body && typeof req.body === "object" ? req.body : {};
  for (const key of Object.keys(body)) {
    if (PROTECTED_WORKSPACE_TOP_KEYS.has(key)) {
      return res.status(403).json({
        error: "Forbidden: Protected workspace membership, billing, or ownership fields cannot be modified by clients.",
      });
    }
  }
  if (body.settings && typeof body.settings === "object") {
    for (const settingKey of Object.keys(body.settings)) {
      if (PROTECTED_WORKSPACE_SETTINGS_KEYS.has(settingKey)) {
        return res.status(403).json({
          error: "Forbidden: Workspace membership tier and billing settings are server-managed.",
        });
      }
    }
  }
  const avatarCheck = validateAssetUrlField(body.avatarUrl, "avatarUrl");
  if (!avatarCheck.ok) {
    return res.status(400).json({ error: avatarCheck.error });
  }

  try {
    const updated = db.updateWorkspace(workspaceId, body);
    db.logActivity(
      workspaceId,
      req.user!.id,
      req.user!.email,
      "UPDATE_WORKSPACE",
      "workspace",
      workspaceId,
      `Updated settings for workspace '${updated.name}'`
    );
    res.json({ workspace: updated });
  } catch (err: any) {
    res.status(400).json({ error: err.message || "Failed to update workspace" });
  }
});

apiRouter.delete("/workspaces/:workspaceId", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  if (!isWorkspaceOwnerOrAdmin(req.user!, req.params.workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Only workspace owners can delete a workspace" });
  }
  try {
    const success = db.deleteWorkspace(req.params.workspaceId, req.user!.id);
    if (!success) {
      return res.status(404).json({ error: "Workspace not found" });
    }
    res.json({ message: "Workspace deleted successfully" });
  } catch (err: any) {
    res.status(403).json({ error: err.message || "Failed to delete workspace" });
  }
});

// Workspace Consolidated Hub / Overview
apiRouter.get("/workspaces/:workspaceId/overview", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  const { workspaceId } = req.params;
  const workspace = db.getWorkspaceById(workspaceId);
  if (!workspace) return res.status(404).json({ error: "Workspace not found" });

  const isArtist = workspace.identityType === "artist";
  const isBrand = workspace.identityType === "brand";

  const projects = db.getProjects(workspaceId);
  const assets = db.getAssets(workspaceId);
  const releases = isArtist ? db.getReleases(workspaceId) : [];
  const campaigns = db.getCampaigns(workspaceId).filter((c) => !c.projectId);
  const contentItems = db.getContentItems(workspaceId);
  const memory = db.getCreativeMemory(workspaceId);
  const brandCore = isBrand ? db.getBrandCore(workspaceId) : undefined;
  const products = isBrand ? db.getProducts(workspaceId) : [];
  const notifications = db.getNotifications(workspaceId, req.user?.id);
  const activity = db.getActivityLogs(workspaceId);
  const folders = db.getFolders(workspaceId);
  const milestones = db.getMilestones(workspaceId);
  const tasks = db.getTasks(workspaceId);
  const attentionItems = db.getAttentionItems(workspaceId);
  const recommendations = db.getRecommendations(workspaceId);

  // Compute stats
  const activeProjectsCount = projects.filter((p) => p.status === "in-progress" || p.status === "planning").length;
  const pendingTasksCount = tasks.filter((t) => !t.completed).length;
  const scheduledReleasesCount = releases.filter((r) => r.status === "scheduled").length;
  const activeCampaignsCount = campaigns.filter((c) => c.status === "active" || c.status === "planning").length;
  const upcomingContentCount = contentItems.filter((c) => c.status === "ready" || c.status === "drafted").length;

  res.json({
    workspace,
    stats: {
      totalProjects: projects.length,
      activeProjects: activeProjectsCount,
      pendingTasks: pendingTasksCount,
      totalAssets: assets.length,
      totalReleases: releases.length,
      scheduledReleases: scheduledReleasesCount,
      totalCampaigns: campaigns.length,
      activeCampaigns: activeCampaignsCount,
      totalProducts: products.length,
      totalContentItems: contentItems.length,
      upcomingContent: upcomingContentCount,
      totalFolders: folders.length,
      totalMilestones: milestones.length,
    },
    brandCore,
    products,
    latestRelease: releases[0] || null,
    latestProject: projects[0] || null,
    latestCampaign: campaigns[0] || null,
    activeCampaign: campaigns.find((c) => c.status === "active") || campaigns[0] || null,
    recentAssets: assets.slice(0, 6),
    upcomingContent: contentItems.slice(0, 5),
    creativeMemory: memory,
    unreadNotificationsCount: notifications.filter((n) => !n.read).length,
    recentActivity: activity.slice(0, 10),
    attentionItems,
    recommendations,
    milestones: milestones.slice(0, 5),
    pendingTasks: tasks.filter((t) => !t.completed).slice(0, 8),
    folders: folders.slice(0, 6),
    artistDna: isArtist ? sanitizeArtistDnaForClient(db.getArtistDNA(workspaceId)) : undefined,
  });
});

// Published Artist Content Studio & Creative Catalog (single source of truth from Admin + per-workspace approval)
apiRouter.get(
  "/workspaces/:workspaceId/creative-catalog",
  requireAuth,
  requireWorkspaceAccess,
  requireWorkspaceIdentity("artist"),
  (req: AuthenticatedRequest, res: Response) => {
    const wsId = req.params.workspaceId;
    const settings = db.getPlatformSettings();
    const entitlements = db.getWorkspaceEntitlements(wsId, true);
    const effectiveTier = entitlements?.effectiveTier || "free";
    const evergreenAccess = db.getWorkspaceEvergreenAccess(wsId);

    const allProducts = resolveArtistCreativeCatalog(settings?.artistCreativeCatalog);
    const products = allProducts
      .filter((item) => item.published !== false)
      .map((item) => {
        const evalResult = evaluateEvergreenProductAccess({
          product: item,
          evergreenAccess,
          effectiveTier,
        });
        return {
          ...item,
          adminApproved: evalResult.adminApproved,
          planEligible: evalResult.planEligible,
          eligibleForPlan: evalResult.eligibleForPlan,
          accessState: evalResult.accessState,
          accessReason: evalResult.accessReason,
          accessType: evalResult.accessType,
          actionMode: evalResult.actionMode,
          accessLabel: evalResult.accessLabel,
          destinationSection: item.destinationSection || "content-studio",
        };
      });

    const resolvedDirections = resolveArtworkDirections(settings?.artistArtworkDirections);
    const directions = sanitizeDirectionsForArtist(resolvedDirections).map((dir) => ({
      ...dir,
      eligibleForPlan: effectiveTier === "pro" || effectiveTier === "premier" || dir.tierAccess === "free",
    }));

    const availableCount = products.filter((p) => p.accessState === "available").length;
    const upgradeCount = products.filter((p) => p.accessState === "upgrade_required").length;
    const lockedCount = products.filter((p) => p.accessState === "locked_admin_approval").length;

    res.json({
      success: true,
      effectiveTier,
      evergreenAccess: {
        engineApproved: evergreenAccess.engineApproved,
        approvedProductIds: evergreenAccess.approvedProductIds,
        revokedProductIds: evergreenAccess.revokedProductIds,
        updatedAt: evergreenAccess.updatedAt,
        availableCount,
        upgradeCount,
        lockedCount,
      },
      products,
      selfServeTools: MASTER_SELF_SERVE_TOOLS,
      directions,
    });
  }
);

// Server-verified Artist Content Studio product open/use endpoint (enforces published + Admin approval + membership tier)
apiRouter.post(
  ["/workspaces/:workspaceId/content-studio/products/:productId/open", "/workspaces/:workspaceId/evergreen/:productId/open"],
  requireAuth,
  requireWorkspaceAccess,
  requireWorkspaceIdentity("artist"),
  (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId, productId } = req.params;
    const settings = db.getPlatformSettings();
    const allProducts = resolveArtistCreativeCatalog(settings?.artistCreativeCatalog);
    const product = allProducts.find((item) => item.id === productId);
    if (!product || product.published === false) {
      return res.status(404).json({
        error: "Artist Content Studio item is not published or unavailable.",
        code: "CONTENT_STUDIO_PRODUCT_UNAVAILABLE",
      });
    }
    const entitlements = db.getWorkspaceEntitlements(workspaceId, true);
    const effectiveTier = entitlements?.effectiveTier || "free";
    const evergreenAccess = db.getWorkspaceEvergreenAccess(workspaceId);
    const access = evaluateEvergreenProductAccess({
      product,
      evergreenAccess,
      effectiveTier,
    });

    if (!access.adminApproved) {
      return res.status(403).json({
        error: access.accessReason,
        code: "EVERGREEN_APPROVAL_REQUIRED",
        accessState: access.accessState,
      });
    }
    if (!access.planEligible) {
      return res.status(403).json({
        error: access.accessReason,
        code: "MEMBERSHIP_UPGRADE_REQUIRED",
        accessState: access.accessState,
        requiredTier: product.tierAccess,
      });
    }

    const relatedRequests = db
      .getCreativeRequests(workspaceId)
      .filter(
        (r) =>
          !r.releaseId &&
          r.status !== "cancelled" &&
          ((r as any).metadata?.catalogProductId === product.id ||
            (r.serviceName || "").toLowerCase() === product.title.toLowerCase())
      )
      .map((r) => ({
        id: r.id,
        title: r.title || r.serviceName,
        status: r.status,
        lifecycleStatus: r.lifecycleStatus,
        createdAt: r.createdAt,
        updatedAt: r.updatedAt,
      }));

    return res.json({
      success: true,
      product: {
        ...product,
        adminApproved: access.adminApproved,
        planEligible: access.planEligible,
        accessState: access.accessState,
        accessReason: access.accessReason,
        accessType: access.accessType,
        actionMode: access.actionMode,
        accessLabel: access.accessLabel,
      },
      relatedRequests,
    });
  }
);

// --- Tasks Routes ---
apiRouter.get("/workspaces/:workspaceId/tasks", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  const tasks = db.getTasks(req.params.workspaceId);
  res.json({ tasks });
});

apiRouter.post("/workspaces/:workspaceId/tasks", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  if (!canEditWorkspaceContent(req.user!, req.params.workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Insufficient permissions to create tasks" });
  }
  const { text, projectId, priority, deadline, category, assignedTo } = req.body;
  if (!text) {
    return res.status(400).json({ error: "Task text is required" });
  }
  const refCheck = validateWorkspaceEntityReferences(req.params.workspaceId, { projectId });
  if (!refCheck.ok) {
    return res.status(refCheck.status).json({ error: refCheck.error });
  }

  const task = db.createTask(req.params.workspaceId, {
    text,
    projectId,
    priority,
    deadline,
    category,
    assignedTo,
  });

  res.status(201).json({ task });
});

apiRouter.put("/workspaces/:workspaceId/tasks/:taskId", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  if (!canEditWorkspaceContent(req.user!, req.params.workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Insufficient permissions to update tasks" });
  }
  try {
    const updated = db.updateTask(req.params.taskId, req.params.workspaceId, req.body);
    res.json({ task: updated });
  } catch (err: any) {
    res.status(400).json({ error: err.message || "Failed to update task" });
  }
});

apiRouter.delete("/workspaces/:workspaceId/tasks/:taskId", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  if (!canDeleteWorkspaceContent(req.user!, req.params.workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Insufficient permissions to delete tasks" });
  }
  const deleted = db.deleteTask(req.params.taskId, req.params.workspaceId);
  if (!deleted) return res.status(404).json({ error: "Task not found" });
  res.json({ message: "Task deleted successfully" });
});

// --- Folders Routes ---
apiRouter.get("/workspaces/:workspaceId/folders", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  const folders = db.getFolders(req.params.workspaceId);
  res.json({ folders });
});

apiRouter.post("/workspaces/:workspaceId/folders", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  if (!canEditWorkspaceContent(req.user!, req.params.workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Insufficient permissions to create folders" });
  }
  const { name, color, icon, category } = req.body;
  if (!name) {
    return res.status(400).json({ error: "Folder name is required" });
  }

  const folder = db.createFolder(req.params.workspaceId, {
    name,
    color: color || "#EF4444",
    icon: icon || "Folder",
    category,
  });

  res.status(201).json({ folder });
});

apiRouter.put("/workspaces/:workspaceId/folders/:folderId", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  if (!canEditWorkspaceContent(req.user!, req.params.workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Insufficient permissions to update folders" });
  }
  try {
    const updated = db.updateFolder(req.params.folderId, req.params.workspaceId, req.body);
    res.json({ folder: updated });
  } catch (err: any) {
    res.status(400).json({ error: err.message || "Failed to update folder" });
  }
});

apiRouter.delete("/workspaces/:workspaceId/folders/:folderId", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  if (!canDeleteWorkspaceContent(req.user!, req.params.workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Insufficient permissions to delete folders" });
  }
  const deleted = db.deleteFolder(req.params.folderId, req.params.workspaceId);
  if (!deleted) return res.status(404).json({ error: "Folder not found" });
  res.json({ message: "Folder deleted successfully" });
});

// --- Milestones Routes ---
apiRouter.get("/workspaces/:workspaceId/milestones", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  const milestones = db.getMilestones(
    req.params.workspaceId,
    req.query.projectId as string | undefined,
    req.query.releaseId as string | undefined
  );
  res.json({ milestones });
});

apiRouter.post("/workspaces/:workspaceId/milestones", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  if (!canEditWorkspaceContent(req.user!, req.params.workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Insufficient permissions to create milestones" });
  }
  const { title, targetDate, projectId, projectTitle, releaseId, goalId, status, deliverables, notes, completed, momentCategory, recurrence, linkedProductId } = req.body || {};
  const titleCheck = validateBoundedString(title, "Milestone title", { required: true, maxLength: 200 });
  if (!titleCheck.ok || !targetDate) {
    return res.status(400).json({ error: "Milestone title and target date are required" });
  }
  const notesCheck = validateBoundedString(notes, "Milestone notes", { maxLength: 1000 });
  if (!notesCheck.ok) {
    return res.status(400).json({ error: notesCheck.error });
  }
  if (releaseId) {
    const release = db.getReleases(req.params.workspaceId).find((r) => r.id === String(releaseId));
    if (!release) return res.status(404).json({ error: "Release not found in this workspace" });
  }
  let resolvedGoalId: string | undefined;
  if (goalId) {
    const goal = db.getWorkspaceGoalById(req.params.workspaceId, String(goalId).trim());
    if (!goal) return res.status(404).json({ error: "Career goal not found in this workspace" });
    resolvedGoalId = goal.id;
  }
  const ws = db.getWorkspaceById(req.params.workspaceId);
  if (ws?.identityType === "brand" || momentCategory !== undefined) {
    const dateCheck = validateBrandMomentDate(targetDate, { required: true });
    if (!dateCheck.ok) {
      return res.status(400).json({ error: (dateCheck as { ok: false; error: string }).error });
    }
  }
  if (linkedProductId) {
    const prod = db.getProductById(String(linkedProductId), req.params.workspaceId);
    if (!prod) {
      return res.status(404).json({ error: "Linked product not found in this workspace" });
    }
  }

  const milestone = db.createMilestone(req.params.workspaceId, {
    title: titleCheck.value,
    targetDate: String(targetDate).trim(),
    projectId,
    projectTitle,
    releaseId: releaseId ? String(releaseId).trim() : undefined,
    goalId: resolvedGoalId,
    status: status || "pending",
    deliverables: Array.isArray(deliverables) ? deliverables : [],
    notes: notesCheck.value || "",
    completed: Boolean(completed),
    momentCategory: momentCategory && MOMENT_CATEGORIES.includes(momentCategory) ? momentCategory : (ws?.identityType === "brand" && !releaseId ? "business_milestone" : undefined),
    recurrence,
    linkedProductId,
  });

  res.status(201).json({ milestone });
});

apiRouter.put("/workspaces/:workspaceId/milestones/:milestoneId", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  if (!canEditWorkspaceContent(req.user!, req.params.workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Insufficient permissions to update milestones" });
  }
  const existing = db.getMilestones(req.params.workspaceId).find((m) => m.id === req.params.milestoneId);
  if (!existing) {
    return res.status(404).json({ error: "Milestone not found" });
  }
  const body = req.body || {};
  const ws = db.getWorkspaceById(req.params.workspaceId);
  if (body.title !== undefined) {
    const titleCheck = validateBoundedString(body.title, "Milestone title", { required: true, maxLength: 200 });
    if (!titleCheck.ok) {
      return res.status(400).json({ error: titleCheck.error });
    }
  }
  if (body.releaseId !== undefined && body.releaseId !== null && String(body.releaseId).trim() !== "") {
    const release = db.getReleases(req.params.workspaceId).find((r) => r.id === String(body.releaseId).trim());
    if (!release) {
      return res.status(404).json({ error: "Release not found in this workspace" });
    }
  }
  if (body.goalId !== undefined && body.goalId !== null && String(body.goalId).trim() !== "") {
    const goal = db.getWorkspaceGoalById(req.params.workspaceId, String(body.goalId).trim());
    if (!goal) {
      return res.status(404).json({ error: "Career goal not found in this workspace" });
    }
  }
  if (body.targetDate !== undefined && (ws?.identityType === "brand" || existing.momentCategory)) {
    const dateCheck = validateBrandMomentDate(body.targetDate, { required: true });
    if (!dateCheck.ok) {
      return res.status(400).json({ error: (dateCheck as { ok: false; error: string }).error });
    }
  }
  if (body.status !== undefined && ws?.identityType === "brand" && !existing.releaseId) {
    const hasNewTargetDate = Boolean(body.targetDate && body.targetDate !== existing.targetDate);
    const transitionCheck = isValidBrandMomentTransition(existing.status, body.status, { hasNewTargetDate });
    if (!transitionCheck.ok) {
      return res.status(409).json({ error: (transitionCheck as { ok: false; error: string }).error });
    }
  }
  const safeUpdates: Record<string, any> = {};
  if (body.title !== undefined) safeUpdates.title = String(body.title).trim();
  if (body.targetDate !== undefined) safeUpdates.targetDate = String(body.targetDate).trim();
  if (body.status !== undefined) safeUpdates.status = body.status;
  if (body.completed !== undefined) safeUpdates.completed = Boolean(body.completed);
  if (body.notes !== undefined) safeUpdates.notes = String(body.notes || "").trim().slice(0, 1000);
  if (body.deliverables !== undefined && Array.isArray(body.deliverables)) safeUpdates.deliverables = body.deliverables;
  if (body.releaseId !== undefined) safeUpdates.releaseId = body.releaseId ? String(body.releaseId).trim() : undefined;
  if (body.goalId !== undefined) safeUpdates.goalId = body.goalId ? String(body.goalId).trim() : undefined;
  if (body.projectId !== undefined) safeUpdates.projectId = body.projectId ? String(body.projectId).trim() : undefined;
  if (body.projectTitle !== undefined) safeUpdates.projectTitle = body.projectTitle ? String(body.projectTitle).trim() : undefined;
  if (body.postponedReason !== undefined) safeUpdates.postponedReason = String(body.postponedReason || "").trim().slice(0, 400);

  try {
    const updated = db.updateMilestone(req.params.milestoneId, req.params.workspaceId, safeUpdates);
    res.json({ milestone: updated });
  } catch (err: any) {
    res.status(400).json({ error: err.message || "Failed to update milestone" });
  }
});

apiRouter.delete("/workspaces/:workspaceId/milestones/:milestoneId", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  if (!canDeleteWorkspaceContent(req.user!, req.params.workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Insufficient permissions to delete milestones" });
  }
  const deleted = db.deleteMilestone(req.params.milestoneId, req.params.workspaceId);
  if (!deleted) return res.status(404).json({ error: "Milestone not found" });
  res.json({ message: "Milestone deleted successfully" });
});

// --- Global Search & Intelligent Dash Routes ---
apiRouter.get("/workspaces/:workspaceId/search", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  const query = (req.query.q as string) || "";
  const results = db.searchWorkspace(req.params.workspaceId, query);
  res.json({ results });
});

apiRouter.get("/workspaces/:workspaceId/attention", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  const attention = db.getAttentionItems(req.params.workspaceId);
  res.json({ attention });
});

apiRouter.get("/workspaces/:workspaceId/recommendations", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  const recommendations = db.getRecommendations(req.params.workspaceId);
  res.json({ recommendations });
});

// --- Projects Routes ---
apiRouter.get("/workspaces/:workspaceId/projects", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  const projects = db.getProjects(req.params.workspaceId);
  res.json({ projects });
});

apiRouter.post("/workspaces/:workspaceId/projects", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  if (!canEditWorkspaceContent(req.user!, req.params.workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Insufficient permissions to create projects" });
  }
  const { title, description, category, status, priority, budget, currency, deadline, clientName, tags, tasks } = req.body;
  if (!title) {
    return res.status(400).json({ error: "Project title is required" });
  }

  const project = db.createProject(req.params.workspaceId, {
    title,
    description: description || "",
    category: category || "Creative Production",
    status: status || "planning",
    priority: priority || "medium",
    budget: Number(budget) || 0,
    currency: currency || "USD",
    deadline: deadline || new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split("T")[0],
    clientName,
    tags: tags || [],
    tasks: tasks || [],
  });

  db.logActivity(
    req.params.workspaceId,
    req.user!.id,
    req.user!.email,
    "CREATE_PROJECT",
    "project",
    project.id,
    `Created project '${project.title}'`
  );

  db.emitOperationalNotification(req.params.workspaceId, {
    eventType: "lifecycleUpdates",
    fingerprint: `project_created:${project.id}`,
    title: `Project Created: ${project.title}`,
    message: `New project logged under ${project.category}. Target deadline: ${project.deadline}`,
    category: "production",
    severity: "low",
    type: "info",
    actionTab: "projects",
    actionLabel: "Open Projects",
    entityType: "project",
    entityId: project.id,
    entityTitle: project.title,
    userId: req.user!.id,
  });

  res.status(201).json({ project });
});

apiRouter.put("/workspaces/:workspaceId/projects/:projectId", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  if (!canEditWorkspaceContent(req.user!, req.params.workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Insufficient permissions to update projects" });
  }
  try {
    const updated = db.updateProject(req.params.projectId, req.params.workspaceId, req.body);
    db.logActivity(
      req.params.workspaceId,
      req.user!.id,
      req.user!.email,
      "UPDATE_PROJECT",
      "project",
      updated.id,
      `Updated project '${updated.title}' (${updated.status})`
    );
    res.json({ project: updated });
  } catch (err: any) {
    res.status(400).json({ error: err.message || "Failed to update project" });
  }
});

apiRouter.delete("/workspaces/:workspaceId/projects/:projectId", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  if (!canDeleteWorkspaceContent(req.user!, req.params.workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Insufficient permissions to delete projects" });
  }
  const success = db.deleteProject(req.params.projectId, req.params.workspaceId);
  if (!success) return res.status(404).json({ error: "Project not found" });
  res.json({ message: "Project deleted successfully" });
});

function applyOptionalPagination<T>(
  items: T[],
  query: Record<string, any> | undefined
): {
  items: T[];
  pagination: { total: number; limit: number; offset: number; hasMore: boolean };
} {
  const hasPaging = query?.limit !== undefined || query?.offset !== undefined;
  if (!hasPaging) {
    return {
      items,
      pagination: { total: items.length, limit: items.length, offset: 0, hasMore: false },
    };
  }
  const parsedLimit = Number.parseInt(String(query?.limit ?? "50"), 10);
  const parsedOffset = Number.parseInt(String(query?.offset ?? "0"), 10);
  const limit = Number.isFinite(parsedLimit) ? Math.min(250, Math.max(1, parsedLimit)) : 50;
  const offset = Number.isFinite(parsedOffset) ? Math.max(0, parsedOffset) : 0;
  const paged = items.slice(offset, offset + limit);
  return {
    items: paged,
    pagination: {
      total: items.length,
      limit,
      offset,
      hasMore: offset + paged.length < items.length,
    },
  };
}

// --- Assets Routes ---
apiRouter.get("/workspaces/:workspaceId/assets", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  const scope = typeof req.query.scope === "string" ? req.query.scope.trim().toLowerCase() : "all";
  let allAssets = db.getAssets(req.params.workspaceId);
  if (scope === "non_release" || scope === "library") {
    allAssets = allAssets.filter((a) => !isReleaseOwnedAsset(a));
  } else if (scope === "release") {
    allAssets = allAssets.filter((a) => isReleaseOwnedAsset(a));
  }
  const paged = applyOptionalPagination(allAssets, req.query as Record<string, any>);
  res.json({ assets: paged.items, total: paged.pagination.total, pagination: paged.pagination });
});

apiRouter.post("/workspaces/:workspaceId/assets", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  if (!canEditWorkspaceContent(req.user!, req.params.workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Insufficient permissions to upload assets" });
  }
  const { name, category, url, size, mimeType, dimensions, tags, metadata, projectId, releaseId, folderId, folderName } = req.body || {};
  const nameCheck = validateBoundedString(name, "Asset name", { required: true, maxLength: 200 });
  if (!nameCheck.ok) {
    return res.status(400).json({ error: nameCheck.error });
  }
  if (!url || !isSafeAssetUrl(url)) {
    return res.status(400).json({ error: "A valid asset URL or supported media data URI is required" });
  }
  const refCheck = validateWorkspaceEntityReferences(req.params.workspaceId, {
    projectId,
    releaseId,
    folderId,
  });
  if (!refCheck.ok) {
    return res.status(refCheck.status).json({ error: refCheck.error });
  }

  const maxMb = db.getPlatformSettings()?.maxUploadSizeMb || 50;
  const maxBytes = maxMb * 1024 * 1024;
  const parsedSize = Number(size) || 0;
  if (parsedSize < 0 || parsedSize > maxBytes || (typeof url === "string" && url.length > maxBytes * 1.4)) {
    return res.status(413).json({ error: `Asset exceeds maximum workspace upload limit of ${maxMb} MB` });
  }

  const entitlements = db.getWorkspaceEntitlements(req.params.workspaceId, true);
  if (entitlements) {
    const usage = db.getWorkspaceUsageMetrics(req.params.workspaceId);
    const estimatedIncoming =
      parsedSize > 0
        ? parsedSize
        : typeof url === "string" && url.startsWith("data:")
        ? Math.round(url.length * 0.75)
        : 0;
    if (usage.storageBytesUsed + estimatedIncoming > entitlements.limits.storageBytes) {
      return res.status(403).json({
        error: `Workspace storage limit (${entitlements.limits.storageMB} MB) reached on ${entitlements.effectivePlanCode}. Upgrade to Pro to unlock expanded asset storage.`,
        code: "STORAGE_QUOTA_EXCEEDED",
        limitMB: entitlements.limits.storageMB,
      });
    }
  }

  const asset = db.createAsset(req.params.workspaceId, {
    name: nameCheck.value,
    category: category || "image",
    url: url.trim(),
    size: parsedSize,
    mimeType: mimeType || "image/png",
    dimensions: dimensions || "3000x3000",
    tags: Array.isArray(tags) ? tags.slice(0, 25).map((t) => String(t).slice(0, 60)) : [],
    metadata: metadata && typeof metadata === "object" ? metadata : {},
    projectId,
    releaseId,
    folderId,
    folderName,
  });

  db.logActivity(
    req.params.workspaceId,
    req.user!.id,
    req.user!.email,
    "UPLOAD_ASSET",
    "asset",
    asset.id,
    `Saved asset '${asset.name}' to workspace (${asset.category})`
  );

  res.status(201).json({ asset });
});

apiRouter.put("/workspaces/:workspaceId/assets/:assetId", requireAuth, requireWorkspaceAccess, async (req: AuthenticatedRequest, res: Response) => {
  if (!canEditWorkspaceContent(req.user!, req.params.workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Insufficient permissions to update assets" });
  }
  const { name, title, category, tags, metadata, projectId, releaseId, folderId, folderName, archived } = req.body || {};
  const updates: Record<string, any> = {};
  if (name !== undefined) {
    const nameCheck = validateBoundedString(name, "Asset name", { required: true, maxLength: 200 });
    if (!nameCheck.ok) {
      return res.status(400).json({ error: nameCheck.error });
    }
    updates.name = nameCheck.value;
  }
  if (title !== undefined) {
    const titleCheck = validateBoundedString(title, "Asset title", { required: true, maxLength: 200 });
    if (!titleCheck.ok) {
      return res.status(400).json({ error: titleCheck.error });
    }
    updates.title = titleCheck.value;
  }
  const refCheck = validateWorkspaceEntityReferences(req.params.workspaceId, {
    projectId,
    releaseId,
    folderId,
  });
  if (!refCheck.ok) {
    return res.status(refCheck.status).json({ error: refCheck.error });
  }
  if (category !== undefined) updates.category = String(category).slice(0, 80);
  if (Array.isArray(tags)) updates.tags = tags.slice(0, 25).map((t) => String(t).slice(0, 60));
  if (metadata && typeof metadata === "object") updates.metadata = metadata;
  if (projectId !== undefined) updates.projectId = projectId || undefined;
  if (releaseId !== undefined) updates.releaseId = releaseId || undefined;
  if (folderId !== undefined) updates.folderId = folderId || undefined;
  if (folderName !== undefined) updates.folderName = folderName ? String(folderName).slice(0, 120) : undefined;
  if (typeof archived === "boolean") updates.archived = archived;

  const updated = db.updateAsset(req.params.assetId, req.params.workspaceId, updates);
  if (!updated) {
    return res.status(404).json({ error: "Asset not found" });
  }

  db.logActivity(
    req.params.workspaceId,
    req.user!.id,
    req.user!.email,
    "UPDATE_ASSET",
    "asset",
    updated.id,
    `Updated asset '${updated.name}'`
  );
  await db.flushPersistence();

  return res.json({ asset: updated });
});

apiRouter.delete("/workspaces/:workspaceId/assets/:assetId", requireAuth, requireWorkspaceAccess, async (req: AuthenticatedRequest, res: Response) => {
  if (!canDeleteWorkspaceContent(req.user!, req.params.workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Insufficient permissions to delete assets" });
  }
  const success = db.deleteAsset(req.params.assetId, req.params.workspaceId);
  if (!success) return res.status(404).json({ error: "Asset not found" });
  const cleanup = await db.flushStorageDeletions();
  res.json({
    message: "Asset deleted successfully",
    ...(cleanup.failed > 0 || cleanup.pending > 0
      ? { storageCleanupPending: true, storageCleanupFailed: cleanup.failed }
      : {}),
  });
});

// --- Releases Routes (Strictly Artist Workspaces) ---
apiRouter.get("/workspaces/:workspaceId/releases", requireAuth, requireWorkspaceAccess, requireWorkspaceIdentity("artist"), (req: AuthenticatedRequest, res: Response) => {
  const includeArchived = String(req.query.includeArchived || "").toLowerCase() === "true";
  const releases = db.getReleases(req.params.workspaceId, { includeArchived }).map((r) => ({
    ...r,
    coverUrl: signReleaseCoverUrlForViewer(r, req.user?.id),
    campaignPackage: projectReleaseCampaignPackage(r, req.user?.id),
  }));
  res.json({ releases });
});

const SERVERLESS_SSE_MAX_DURATION_MS = 25_000;
const IDEMPOTENCY_KEY_RE = /^[a-zA-Z0-9._:-]{8,128}$/;

function extractIdempotencyKey(req: Request): string | undefined {
  const headerVal = req.headers["idempotency-key"];
  const rawHeader = Array.isArray(headerVal) ? headerVal[0] : headerVal;
  const rawBody = typeof req.body?.clientRequestId === "string" ? req.body.clientRequestId : "";
  const candidate = String(rawHeader || rawBody || "").trim();
  if (!candidate || !IDEMPOTENCY_KEY_RE.test(candidate)) return undefined;
  return candidate;
}

function findExistingReleaseByIdempotencyKey(workspaceId: string, idempotencyKey: string | undefined) {
  if (!idempotencyKey) return undefined;
  return db
    .getReleases(workspaceId, { includeArchived: true })
    .find((r: any) => r?.metadata?.idempotencyKey === idempotencyKey);
}

function logReleaseCreateTiming(params: {
  route: "/releases" | "/releases/create-with-assets";
  req: Request;
  workspaceId: string;
  status: number;
  reusedIdempotent?: boolean;
  timingsMs: Record<string, number>;
}): void {
  const level = params.status >= 500 ? "error" : params.status >= 400 ? "warn" : "info";
  const payload = {
    level,
    type: "release_create_timing",
    route: params.route,
    requestId: (params.req as Request & { requestId?: string }).requestId,
    workspaceId: params.workspaceId,
    status: params.status,
    reusedIdempotent: Boolean(params.reusedIdempotent),
    timingsMs: params.timingsMs,
  };
  if (level === "error") console.error(JSON.stringify(payload));
  else if (level === "warn") console.warn(JSON.stringify(payload));
  else console.log(JSON.stringify(payload));
}

apiRouter.post("/workspaces/:workspaceId/releases", requireAuth, requireWorkspaceAccess, requireWorkspaceIdentity("artist"), (req: AuthenticatedRequest, res: Response) => {
  const reqStart = Date.now();
  if (!canEditWorkspaceContent(req.user!, req.params.workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Insufficient permissions to create releases" });
  }
  const idempotencyKey = extractIdempotencyKey(req);
  const existingIdempotent = findExistingReleaseByIdempotencyKey(req.params.workspaceId, idempotencyKey);
  if (existingIdempotent) {
    logReleaseCreateTiming({
      route: "/releases",
      req,
      workspaceId: req.params.workspaceId,
      status: 200,
      reusedIdempotent: true,
      timingsMs: { total: Date.now() - reqStart },
    });
    return res.status(200).json({ release: existingIdempotent, idempotentReplay: true });
  }
  const { 
    title, artistName, genre, primaryGenre, secondaryGenres, subgenres, releaseType, releaseDate, status, 
    coverUrl, coverAssetId, audioUrl, audioAssetId, phases, checklist, 
    dspPitch, presaveSlug, presaveData, lyrics, splits, epkData, 
    masterAudioDetails, upc, isrc, narrative, marketingBudget, currency, projectId,
    featuredArtists, producer, songwriter, songStory, goals, targetPlatforms,
    streamingLink, preSaveLink, smartLinkUrl, preSaveUrl,
    distributionPath, distributionStatus, distributionNotes,
    referenceImages, creativeNotes, postponedReason,
    coverStatus, assetKitStatus
  } = req.body || {};
  
  const artistDna = db.getArtistDNA(req.params.workspaceId);
  const workspaceRecord = db.getWorkspaceById(req.params.workspaceId);
  const resolvedArtistName =
    (typeof artistName === "string" ? artistName.trim() : "") ||
    artistDna?.stageName ||
    artistDna?.artistName ||
    artistDna?.artistIdentity ||
    workspaceRecord?.name ||
    "";
  const resolvedGenre =
    (typeof primaryGenre === "string" ? primaryGenre.trim() : "") ||
    (typeof genre === "string" ? genre.trim() : "") ||
    artistDna?.primaryGenre ||
    artistDna?.genre ||
    workspaceRecord?.genreOrNiche ||
    "Afro-Fusion";
  const rawSecondaryGenres = Array.isArray(secondaryGenres)
    ? secondaryGenres
    : Array.isArray(subgenres)
    ? subgenres
    : Array.isArray(artistDna?.secondaryGenres)
    ? artistDna.secondaryGenres
    : Array.isArray(artistDna?.subgenres)
    ? artistDna.subgenres
    : [];
  const resolvedSecondaryGenres = Array.from(
    new Set(
      rawSecondaryGenres
        .map((g: unknown) => String(g || "").trim())
        .filter((g: string) => g && g.toLowerCase() !== resolvedGenre.toLowerCase())
    )
  );

  if (!title || !resolvedArtistName) {
    return res.status(400).json({ error: "Track title and artist name are required" });
  }
  if (coverStatus !== undefined && coverStatus !== "not_requested") {
    return res.status(403).json({ error: "Forbidden: coverStatus is server-derived from Milestone 1 cover review and cannot be spoofed" });
  }
  if (assetKitStatus !== undefined && typeof assetKitStatus === "object" && assetKitStatus !== null && Object.keys(assetKitStatus).length > 0) {
    return res.status(403).json({ error: "Forbidden: assetKitStatus is server-derived and cannot be spoofed" });
  }
  const serverDerivedCreateFields = [
    "masterAudioAssetId",
    "masterAudioName",
    "masterAudioMimeType",
    "masterAudioFormat",
    "masterAudioSizeBytes",
    "masterAudioSha256",
    "masterAudioUploadedAt",
    "tracks",
    "archived",
    "archivedAt",
    "archiveReason",
    "archivedBy",
    "distributionReadinessStage",
    "distributionProviderId",
    "distributionExternalId",
    "distributionSubmittedAt",
    "distributionVerifiedAt",
    "distributionVerifiedBy",
    "distributionLastError",
  ];
  for (const field of serverDerivedCreateFields) {
    if (req.body && field in req.body) {
      return res.status(403).json({ error: `Forbidden: '${field}' is server-derived and cannot be supplied during release creation` });
    }
  }
  const coverCheck = validateAssetUrlField(coverUrl, "coverUrl");
  if (!coverCheck.ok) return res.status(400).json({ error: coverCheck.error });
  const audioCheck = validateAssetUrlField(audioUrl, "audioUrl");
  if (!audioCheck.ok) return res.status(400).json({ error: audioCheck.error });
  const epkCoverCheck = validateAssetUrlField(epkData?.coverUrl, "epkData.coverUrl");
  if (!epkCoverCheck.ok) return res.status(400).json({ error: epkCoverCheck.error });
  const streamCheck = validateAssetUrlField(streamingLink, "streamingLink");
  if (!streamCheck.ok) return res.status(400).json({ error: streamCheck.error });
  const smartLinkCheck = validateAssetUrlField(smartLinkUrl, "smartLinkUrl");
  if (!smartLinkCheck.ok) return res.status(400).json({ error: smartLinkCheck.error });
  const preSaveCheck = validateAssetUrlField(preSaveLink, "preSaveLink");
  if (!preSaveCheck.ok) return res.status(400).json({ error: preSaveCheck.error });
  const preSaveUrlCheck = validateAssetUrlField(preSaveUrl, "preSaveUrl");
  if (!preSaveUrlCheck.ok) return res.status(400).json({ error: preSaveUrlCheck.error });
  const normalizedDistPath =
    distributionPath === "independent" || distributionPath === "keedohub_assisted"
      ? distributionPath
      : undefined;
  const normalizedDistStatus =
    typeof distributionStatus === "string" && distributionStatus.trim()
      ? distributionStatus.trim().toLowerCase()
      : undefined;
  if (normalizedDistStatus && !VALID_DISTRIBUTION_STATUSES.has(normalizedDistStatus)) {
    return res.status(400).json({ error: "Invalid distributionStatus value." });
  }
  if (normalizedDistStatus === "live") {
    const createLinks = resolveCanonicalReleaseLinks({
      streamingLink: streamCheck.value,
      smartLinkUrl: smartLinkCheck.value,
      preSaveLink: preSaveCheck.value,
      preSaveUrl: preSaveUrlCheck.value,
    });
    if (!createLinks.hasMainReleaseLink) {
      return res.status(400).json({
        error: "A Main Release Link is required before marking this release publicly live.",
        code: "MAIN_RELEASE_LINK_REQUIRED",
      });
    }
  }
  if (Array.isArray(referenceImages)) {
    for (const refImg of referenceImages) {
      if (refImg && !isSafeAssetUrl(refImg)) {
        return res.status(400).json({ error: "Reference image URL contains an unsafe URL scheme" });
      }
    }
  }

  if (releaseDate !== undefined && releaseDate !== null && String(releaseDate).trim() !== "") {
    const dateValidation = validateReleaseDateInput(releaseDate);
    if (dateValidation.ok === false && "error" in dateValidation) {
      return res.status(400).json({ error: dateValidation.error });
    }
  }

  const normalizedCoverUrl = coverCheck.value ? coverCheck.value.trim() : "";
  const normalizedCoverAssetId = typeof coverAssetId === "string" ? coverAssetId.trim() : "";
  const normalizedAudioUrl = audioCheck.value ? audioCheck.value.trim() : "";
  const normalizedAudioAssetId = typeof audioAssetId === "string" ? audioAssetId.trim() : "";

  const ownedCoverAsset = normalizedCoverAssetId
    ? db.getAssets(req.params.workspaceId).find((a) => a.id === normalizedCoverAssetId && !a.archived && a.url)
    : undefined;
  const ownedAudioAsset = normalizedAudioAssetId
    ? db.getAssets(req.params.workspaceId).find((a) => a.id === normalizedAudioAssetId && !a.archived && a.category === "audio")
    : undefined;

  const isNonSvgCoverUrl = (u: string): boolean =>
    Boolean(u) &&
    !/^data:image\/svg\+xml/i.test(u) &&
    !/\.svg(?:[?#]|$)/i.test(u) &&
    /^(https?:\/\/|\/uploads\/|data:image\/(?:png|jpeg|jpg|webp);base64,)/i.test(u);

  const isValidAudioUrl = (u: string): boolean =>
    Boolean(u) &&
    /^(https?:\/\/|\/api\/workspaces\/|data:audio\/(?:wav|x-wav|mpeg|mp3|flac|mp4|aac|m4a);base64,)/i.test(u);

  const hasValidCover =
    Boolean(ownedCoverAsset && isNonSvgCoverUrl(ownedCoverAsset.url)) ||
    isNonSvgCoverUrl(normalizedCoverUrl);
  const hasValidAudio =
    Boolean(ownedAudioAsset) ||
    isValidAudioUrl(normalizedAudioUrl);

  const missingAssets: string[] = [];
  if (!hasValidCover) missingAssets.push("coverArtwork");
  if (!hasValidAudio) missingAssets.push("masterAudio");
  if (missingAssets.length > 0) {
    return res.status(400).json({
      error: "Both Cover Artwork (PNG/JPG/WEBP) and Master Audio (WAV/MP3/FLAC/M4A/AAC) are required to create a release.",
      code: "RELEASE_CORE_ASSETS_REQUIRED",
      missingAssets,
    });
  }

  try {
    const dbCreateStart = Date.now();
    const release = db.createRelease(req.params.workspaceId, {
      title,
      artistName: resolvedArtistName,
      genre: resolvedGenre,
      primaryGenre: resolvedGenre,
      secondaryGenres: resolvedSecondaryGenres,
      subgenres: resolvedSecondaryGenres,
      releaseType: releaseType || "Single",
      releaseDate: releaseDate || new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split("T")[0],
      status: status || "planning",
      coverUrl: coverCheck.value,
      coverAssetId,
      audioUrl: audioCheck.value,
      audioAssetId,
      phases: phases || [],
      checklist: checklist || [],
      dspPitch,
      presaveSlug,
      presaveData,
      lyrics,
      splits,
      epkData,
      masterAudioDetails,
      upc,
      isrc,
      narrative,
      marketingBudget,
      currency,
      projectId,
      featuredArtists: Array.isArray(featuredArtists) ? featuredArtists : [],
      producer,
      songwriter,
      songStory,
      goals,
      targetPlatforms: Array.isArray(targetPlatforms) ? targetPlatforms : [],
      streamingLink: streamCheck.value || smartLinkCheck.value,
      smartLinkUrl: smartLinkCheck.value || streamCheck.value,
      preSaveLink: preSaveCheck.value || preSaveUrlCheck.value,
      preSaveUrl: preSaveUrlCheck.value || preSaveCheck.value,
      ...(normalizedDistPath ? { distributionPath: normalizedDistPath } : {}),
      ...(normalizedDistStatus ? { distributionStatus: normalizedDistStatus as any } : {}),
      ...(typeof distributionNotes === "string" ? { distributionNotes: distributionNotes.trim().slice(0, 1000) } : {}),
      referenceImages: Array.isArray(referenceImages) ? referenceImages : [],
      creativeNotes,
      postponedReason,
      ...(idempotencyKey ? { metadata: { idempotencyKey } } : {}),
    } as any);
    const dbCreateMs = Date.now() - dbCreateStart;

    const activityStart = Date.now();
    db.logActivity(
      req.params.workspaceId,
      req.user!.id,
      req.user!.email,
      "CREATE_RELEASE",
      "release",
      release.id,
      `Created release '${release.title}' by ${release.artistName}`
    );
    const activityLogMs = Date.now() - activityStart;

    void notificationService.emit({
      workspaceId: req.params.workspaceId,
      eventType: "release.created",
      title: `Release Created: ${release.title}`,
      message: `Artist release '${release.title}' planned for ${release.releaseDate}.`,
      category: "release",
      severity: "low",
      type: "info",
      identityContext: "artist",
      userId: req.user!.id,
      entityType: "release",
      entityId: release.id,
      entityTitle: release.title,
      actionTab: "releases",
      actionLabel: "View Release",
      idempotencyKey: `release.created:${release.id}`,
      channels: ["in_app"],
    }).catch(() => undefined);

    let starterWorkflow:
      | ReturnType<typeof syncReleaseStarterWorkflow>
      | undefined;
    const workflowStart = Date.now();
    if (req.body?.autoSeedStarterWorkflow) {
      try {
        starterWorkflow = syncReleaseStarterWorkflow(db, req.params.workspaceId, release.id, {
          includeMilestones: true,
          includeContent: true,
        });
      } catch {
        // Starter seeding is additive; do not fail release creation if optional sync throws
      }
    }
    const workflowSeedMs = Date.now() - workflowStart;

    try {
      syncPublishedReleaseCultureAnnouncement(db, release);
    } catch {
      // Editorial sync should never block release creation
    }

    logReleaseCreateTiming({
      route: "/releases",
      req,
      workspaceId: req.params.workspaceId,
      status: 201,
      timingsMs: {
        total: Date.now() - reqStart,
        dbCreate: dbCreateMs,
        activityLog: activityLogMs,
        workflowSeed: workflowSeedMs,
      },
    });

    res.status(201).json({
      release,
      ...(starterWorkflow ? { starterWorkflow } : {}),
    });
  } catch (err: any) {
    logReleaseCreateTiming({
      route: "/releases",
      req,
      workspaceId: req.params.workspaceId,
      status: 400,
      timingsMs: { total: Date.now() - reqStart },
    });
    res.status(400).json({ error: err.message || "Failed to create release" });
  }
});

// Atomic release creation requiring BOTH validated cover artwork and master audio before any DB write
apiRouter.post(
  "/workspaces/:workspaceId/releases/create-with-assets",
  requireAuth,
  requireWorkspaceAccess,
  requireWorkspaceIdentity("artist"),
  async (req: AuthenticatedRequest, res: Response) => {
    const reqStart = Date.now();
    const { workspaceId } = req.params;
    if (!canEditWorkspaceContent(req.user!, workspaceId)) {
      return res.status(403).json({ error: "Forbidden: Insufficient permissions to create releases" });
    }

    const idempotencyKey = extractIdempotencyKey(req);
    const existingIdempotent = findExistingReleaseByIdempotencyKey(workspaceId, idempotencyKey);
    if (existingIdempotent) {
      const existingAsset = existingIdempotent.coverAssetId
        ? db.getAssets(workspaceId).find((a) => a.id === existingIdempotent.coverAssetId)
        : undefined;
      logReleaseCreateTiming({
        route: "/releases/create-with-assets",
        req,
        workspaceId,
        status: 200,
        reusedIdempotent: true,
        timingsMs: { total: Date.now() - reqStart },
      });
      return res.status(200).json({
        release: existingIdempotent,
        asset: existingAsset,
        tracks: existingIdempotent.tracks || [],
        awaitingDirectAudio: Boolean((existingIdempotent as any)?.metadata?.pendingDirectReleaseMeta),
        idempotentReplay: true,
      });
    }

    const validationStart = Date.now();
    const body = req.body || {};
    const fieldErrors: Record<string, string> = {};
    const titleCheck = validateBoundedString(body.title, "Release Title", { required: true, maxLength: 160 });
    if (!titleCheck.ok) {
      fieldErrors.title = "Release title is required (max 160 characters).";
    }

    const workspaceRecord = db.getWorkspaceById(workspaceId);
    const artistDna = db.getArtistDNA(workspaceId);
    const resolvedArtistName = String(
      body.artistName ||
        artistDna?.stageName ||
        artistDna?.artistName ||
        artistDna?.artistIdentity ||
        workspaceRecord?.name ||
        ""
    ).trim();
    if (!resolvedArtistName) {
      fieldErrors.artistName = "Artist name is required.";
    }

    const resolvedGenre = String(
      body.primaryGenre ||
        body.genre ||
        artistDna?.primaryGenre ||
        artistDna?.genre ||
        workspaceRecord?.genreOrNiche ||
        "Afro-Fusion"
    ).trim();
    const rawSecondaryGenres = Array.isArray(body.secondaryGenres)
      ? body.secondaryGenres
      : Array.isArray(body.subgenres)
      ? body.subgenres
      : [];
    const resolvedSecondaryGenres: string[] = Array.from(
      new Set<string>(
        rawSecondaryGenres
          .map((g: unknown) => String(g || "").trim())
          .filter((g: string) => Boolean(g) && g.toLowerCase() !== resolvedGenre.toLowerCase())
      )
    );

    const streamCheck = validateAssetUrlField(body.streamingLink, "streamingLink");
    if (!streamCheck.ok) fieldErrors.streamingLink = streamCheck.error;
    const smartLinkCheck = validateAssetUrlField(body.smartLinkUrl, "smartLinkUrl");
    if (!smartLinkCheck.ok) fieldErrors.smartLinkUrl = smartLinkCheck.error;
    const preSaveCheck = validateAssetUrlField(body.preSaveLink, "preSaveLink");
    if (!preSaveCheck.ok) fieldErrors.preSaveLink = preSaveCheck.error;

    // 1. Validate Cover Artwork (uploaded image OR dropped studio cover asset) BEFORE creating release
    const coverPayload = body.coverArtwork && typeof body.coverArtwork === "object" ? body.coverArtwork : null;
    type PreparedUploadCover = {
      mode: "upload";
      buffer: Buffer;
      fileName: string;
      inspected: ReturnType<typeof inspectCoverImageBuffer>;
    };
    type PreparedAssetCover = {
      mode: "asset";
      assetId: string;
      asset: NonNullable<ReturnType<typeof db.getInternalAssetById>>;
      decodedDataUrlBuffer?: { buffer: Buffer; inspected: ReturnType<typeof inspectCoverImageBuffer> };
    };
    type PreparedRequestCover = {
      mode: "request";
      brief?: string;
    };
    let preparedCover: PreparedUploadCover | PreparedAssetCover | PreparedRequestCover | null = null;

    if (!coverPayload) {
      fieldErrors.coverArtwork = "Official Cover Artwork (PNG, JPEG, WEBP) or an Artwork Request is required.";
    } else if (coverPayload.mode === "request") {
      preparedCover = {
        mode: "request",
        brief: typeof coverPayload.brief === "string" ? coverPayload.brief.trim().slice(0, 1000) || undefined : undefined,
      };
    } else if (coverPayload.mode === "asset") {
      const assetId = String(coverPayload.assetId || "").trim();
      const existingAsset = assetId ? db.getInternalAssetById(assetId, workspaceId) : undefined;
      if (!existingAsset || !isEligibleDroppedMusicCoverAsset(existingAsset)) {
        fieldErrors.coverArtwork = "Selected cover asset is missing or ineligible for a music release.";
      } else {
        const claimed = db
          .getReleases(workspaceId)
          .some((r) => !r.archived && r.status !== "cancelled" && r.coverAssetId === existingAsset.id);
        if (claimed) {
          fieldErrors.coverArtwork = "Selected studio cover artwork is already attached to another release.";
        } else {
          let decodedDataUrlBuffer: PreparedAssetCover["decodedDataUrlBuffer"] | undefined;
          if (typeof existingAsset.url === "string" && existingAsset.url.startsWith("data:image/")) {
            const m = existingAsset.url.match(/^data:([^;]+);base64,([A-Za-z0-9+/=\s]+)$/);
            if (m) {
              const buffer = Buffer.from(m[2].replace(/\s+/g, ""), "base64");
              const inspected = inspectCoverImageBuffer(buffer, { declaredMime: m[1] });
              if (inspected.ok && inspected.ext && inspected.mimeType && inspected.width && inspected.height) {
                decodedDataUrlBuffer = { buffer, inspected };
              }
            }
          }
          preparedCover = { mode: "asset", assetId, asset: existingAsset, decodedDataUrlBuffer };
        }
      }
    } else {
      const dataUrl = typeof coverPayload.dataUrl === "string" ? coverPayload.dataUrl : "";
      const fileName = String(coverPayload.fileName || "cover-artwork").slice(0, 160);
      const match = dataUrl.match(/^data:([^;]+);base64,([A-Za-z0-9+/=\s]+)$/);
      if (!match) {
        fieldErrors.coverArtwork = "Cover artwork must be a valid PNG, JPEG, or WEBP image file.";
      } else {
        const buffer = Buffer.from(match[2].replace(/\s+/g, ""), "base64");
        if (!buffer || buffer.length === 0) {
          fieldErrors.coverArtwork = "Cover artwork file is empty.";
        } else {
          const inspected = inspectCoverImageBuffer(buffer, { declaredMime: match[1] });
          if (!inspected.ok || !inspected.ext || !inspected.mimeType || !inspected.width || !inspected.height) {
            fieldErrors.coverArtwork =
              inspected.technicalErrors[0] || "Cover artwork image failed validation (SVG and corrupt files are not allowed).";
          } else {
            preparedCover = { mode: "upload", buffer, fileName, inspected };
          }
        }
      }
    }

    // 2. Validate Master Audio (>= 1 valid audio file) BEFORE creating release
    const rawTracks: any[] = Array.isArray(body.masterAudioTracks)
      ? body.masterAudioTracks
      : body.masterAudio && typeof body.masterAudio === "object"
      ? [body.masterAudio]
      : [];

    const maxMb = db.getPlatformSettings()?.maxUploadSizeMb || 50;
    const maxBytes = maxMb * 1024 * 1024;
    const preparedTracks: Array<{
      mode: "inline" | "direct";
      buffer?: Buffer;
      fileSizeBytes: number;
      metaCheck: Extract<ReturnType<typeof parseAudioUploadMeta>, { ok: true }>;
      trackTitle: string;
      trackNumber: number;
    }> = [];
    let totalNewAudioBytes = 0;
    let hasDirectUploadTracks = false;

    if (rawTracks.length === 0) {
      fieldErrors.masterAudio = "At least one Master Audio file (WAV, MP3, FLAC, M4A, or AAC) is required.";
    } else {
      for (let idx = 0; idx < rawTracks.length; idx++) {
        const item = rawTracks[idx] || {};
        const fileName = String(item.fileName || "").trim();
        const declaredMime = String(item.mimeType || item.contentType || "");
        const isDirect = Boolean(item.directUpload);
        const metaCheck = parseAudioUploadMeta(fileName, declaredMime || undefined);
        if (metaCheck.ok === false) {
          fieldErrors.masterAudio = metaCheck.error;
          break;
        }
        const derivedTrackTitle = sanitizePlainText(
          String(
            item.trackTitle ||
              metaCheck.safeName.replace(/\.[a-z0-9]{2,5}$/i, "").replace(/[-_]+/g, " ").trim() ||
              `Track ${idx + 1}`
          )
        )
          .trim()
          .slice(0, 140);
        const trackNumber =
          Number.isFinite(Number(item.trackNumber)) && Number(item.trackNumber) > 0
            ? Math.min(200, Math.floor(Number(item.trackNumber)))
            : idx + 1;

        if (isDirect) {
          if (!isObjectStorageConfigured()) {
            return res.status(503).json({
              error: "Direct-to-R2 presigned uploads require Cloudflare R2 / S3-compatible object storage configuration.",
              code: "OBJECT_STORAGE_NOT_CONFIGURED",
            });
          }
          const declaredSizeBytes = Number(item.fileSizeBytes ?? item.sizeBytes);
          if (!Number.isInteger(declaredSizeBytes) || declaredSizeBytes <= 0) {
            fieldErrors.masterAudio = `Audio file '${fileName}' must have a positive fileSizeBytes.`;
            break;
          }
          if (declaredSizeBytes > maxBytes) {
            return res.status(413).json({
              error: `'${fileName}' exceeds workspace upload limit of ${maxMb} MB.`,
              code: "UPLOAD_SIZE_LIMIT_EXCEEDED",
            });
          }
          hasDirectUploadTracks = true;
          totalNewAudioBytes += declaredSizeBytes;
          preparedTracks.push({
            mode: "direct",
            fileSizeBytes: declaredSizeBytes,
            metaCheck,
            trackTitle: derivedTrackTitle,
            trackNumber,
          });
        } else {
          const rawPayload = String(item.dataBase64 || item.dataUrl || "");
          const b64 = rawPayload.includes(";base64,") ? rawPayload.split(";base64,")[1] || "" : rawPayload;
          if (!fileName || !b64) {
            fieldErrors.masterAudio = `Audio file #${idx + 1} is missing file data or filename.`;
            break;
          }
          const buffer = Buffer.from(b64.replace(/\s+/g, ""), "base64");
          if (!buffer || buffer.length === 0) {
            fieldErrors.masterAudio = `Audio file '${fileName}' is empty or unreadable.`;
            break;
          }
          if (buffer.length > maxBytes) {
            fieldErrors.masterAudio = `'${fileName}' exceeds workspace upload limit of ${maxMb} MB.`;
            break;
          }
          const magicCheck = validateAudioMagicBytes(buffer, metaCheck.ext);
          if (magicCheck.ok === false) {
            fieldErrors.masterAudio = magicCheck.error;
            break;
          }
          totalNewAudioBytes += buffer.length;
          preparedTracks.push({
            mode: "inline",
            buffer,
            fileSizeBytes: buffer.length,
            metaCheck,
            trackTitle: derivedTrackTitle,
            trackNumber,
          });
        }
      }
    }

    const entitlements = db.getWorkspaceEntitlements(workspaceId, true);
    if (entitlements && totalNewAudioBytes > 0) {
      const usage = db.getWorkspaceUsageMetrics(workspaceId);
      const pendingBytes = db.getActivePendingAudioBytes(workspaceId);
      const coverBytes = preparedCover?.mode === "upload" ? preparedCover.buffer.length : 0;
      if (usage.storageBytesUsed + pendingBytes + totalNewAudioBytes + coverBytes > entitlements.limits.storageBytes) {
        return res.status(403).json({
          error: `Workspace storage limit (${entitlements.limits.storageMB} MB) would be exceeded on ${entitlements.effectivePlanCode}.`,
          code: "STORAGE_QUOTA_EXCEEDED",
        });
      }
    }

    if (Object.keys(fieldErrors).length > 0 || !titleCheck.ok || !preparedCover || preparedTracks.length === 0) {
      const primaryError =
        fieldErrors.coverArtwork ||
        fieldErrors.masterAudio ||
        fieldErrors.title ||
        fieldErrors.artistName ||
        "Both Cover Artwork and Master Audio are required before creating a release.";
      return res.status(400).json({
        error: primaryError,
        code: "RELEASE_CORE_ASSETS_REQUIRED",
        fieldErrors,
      });
    }

    const validationMs = Date.now() - validationStart;

    // All validation passed — perform release + cover + track persistence cleanly
    try {
      const dbCreateStart = Date.now();
      const createdRelease = db.createRelease(workspaceId, {
        title: titleCheck.value,
        artistName: resolvedArtistName,
        genre: resolvedGenre || "Afro-Fusion",
        primaryGenre: resolvedGenre || "Afro-Fusion",
        secondaryGenres: resolvedSecondaryGenres,
        subgenres: resolvedSecondaryGenres,
        releaseType: body.releaseType || "Single",
        releaseDate: body.releaseDate || new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split("T")[0],
        status: hasDirectUploadTracks || preparedCover.mode === "request" ? "draft" : "in_production",
        phases: Array.isArray(body.phases) ? body.phases : [],
        checklist: Array.isArray(body.checklist) ? body.checklist : [],
        projectId: typeof body.projectId === "string" ? body.projectId : undefined,
        featuredArtists: Array.isArray(body.featuredArtists) ? body.featuredArtists : [],
        producer: typeof body.producer === "string" ? body.producer.trim() : undefined,
        songwriter: typeof body.songwriter === "string" ? body.songwriter.trim() : undefined,
        songStory: typeof body.songStory === "string" ? body.songStory.trim() : undefined,
        creativeNotes: typeof body.creativeNotes === "string" ? body.creativeNotes.trim() : undefined,
        targetPlatforms: Array.isArray(body.targetPlatforms) ? body.targetPlatforms : [],
        streamingLink: streamCheck.value || smartLinkCheck.value,
        smartLinkUrl: smartLinkCheck.value || streamCheck.value,
        preSaveLink: preSaveCheck.value,
        preSaveUrl: preSaveCheck.value,
        upc: typeof body.upc === "string" ? body.upc.trim() : undefined,
        isrc: typeof body.isrc === "string" ? body.isrc.trim() : undefined,
        ...(hasDirectUploadTracks || idempotencyKey || preparedCover.mode === "request"
          ? {
              metadata: {
                ...(idempotencyKey ? { idempotencyKey } : {}),
                ...(preparedCover.mode === "request"
                  ? { awaitingCoverArtwork: true }
                  : {}),
                ...(hasDirectUploadTracks
                  ? {
                      pendingDirectReleaseMeta: {
                        targetStatus: preparedCover.mode === "request" ? "draft" : "in_production",
                        autoSeedStarterWorkflow: body.autoSeedStarterWorkflow !== false,
                        expectedTrackCount: preparedTracks.length,
                      },
                    }
                  : {}),
              },
            }
          : {}),
      } as any);
      const dbCreateMs = Date.now() - dbCreateStart;

      const coverPersistStart = Date.now();
      let attachedCoverAsset: any = undefined;
      if (preparedCover.mode === "upload") {
        const storedCover = await storeCoverImageDurable({
          workspaceId,
          releaseId: createdRelease.id,
          ext: preparedCover.inspected.ext!,
          buffer: preparedCover.buffer,
        });
        const covRes = db.attachUploadedReleaseCover(
          workspaceId,
          createdRelease.id,
          {
            name: preparedCover.fileName || storedCover.fileName,
            category: "cover",
            assetKind: "cover",
            url: storedCover.publicPath,
            size: storedCover.sizeBytes,
            mimeType: preparedCover.inspected.mimeType!,
            dimensions: `${preparedCover.inspected.width}x${preparedCover.inspected.height}`,
            fileExtension: preparedCover.inspected.ext!,
            sha256: storedCover.sha256,
            storageKey: storedCover.storageKey,
            tags: ["cover-artwork", createdRelease.title],
            metadata: {
              releaseId: createdRelease.id,
              releaseTitle: createdRelease.title,
              uploadedByUserId: req.user!.id,
            },
          },
          {
            width: preparedCover.inspected.width!,
            height: preparedCover.inspected.height!,
            aspectRatio: preparedCover.inspected.aspectRatio!,
            format: preparedCover.inspected.format || "PNG",
            mimeType: preparedCover.inspected.mimeType!,
            sizeBytes: storedCover.sizeBytes,
            warnings: preparedCover.inspected.warnings,
            meetsSquareMaster: preparedCover.inspected.meetsSquareMaster,
            source: "uploaded",
            updatedAt: new Date().toISOString(),
          }
        );
        attachedCoverAsset = covRes.asset;
      } else if (preparedCover.mode === "asset") {
        let overrides: any = undefined;
        if (preparedCover.decodedDataUrlBuffer) {
          const { buffer, inspected } = preparedCover.decodedDataUrlBuffer;
          const storedCover = await storeCoverImageDurable({
            workspaceId,
            releaseId: createdRelease.id,
            ext: inspected.ext!,
            buffer,
          });
          overrides = {
            storedUrl: storedCover.publicPath,
            storedStorageKey: storedCover.storageKey,
            storedSha256: storedCover.sha256,
            storedSizeBytes: storedCover.sizeBytes,
            coverMetadata: {
              width: inspected.width,
              height: inspected.height,
              aspectRatio: inspected.aspectRatio,
              format: inspected.format || "PNG",
              mimeType: inspected.mimeType,
              sizeBytes: storedCover.sizeBytes,
              warnings: inspected.warnings,
              meetsSquareMaster: inspected.meetsSquareMaster,
            },
          };
        }
        const covRes = db.attachExistingCoverAssetToRelease(workspaceId, createdRelease.id, preparedCover.assetId, overrides);
        attachedCoverAsset = covRes.asset;
      }
      const coverPersistMs = Date.now() - coverPersistStart;

      const audioPersistStart = Date.now();
      let latestRelease = createdRelease;
      let attachedInlineCount = 0;
      for (let i = 0; i < preparedTracks.length; i++) {
        const tr = preparedTracks[i];
        if (tr.mode === "direct" || !tr.buffer) continue;
        const storedAudio = await storePrivateAudioDurable({
          workspaceId,
          releaseId: createdRelease.id,
          ext: tr.metaCheck.ext,
          buffer: tr.buffer,
        });
        const trackRes = db.attachReleaseTrackAudio(
          workspaceId,
          createdRelease.id,
          { title: tr.trackTitle, trackNumber: tr.trackNumber },
          {
            name: tr.metaCheck.safeName,
            category: "audio",
            url: "",
            size: storedAudio.sizeBytes,
            mimeType: tr.metaCheck.canonicalMime,
            fileExtension: tr.metaCheck.ext,
            sha256: storedAudio.sha256,
            storageKey: storedAudio.storageKey,
            formatLabel: tr.metaCheck.formatLabel,
            tags: ["master-audio", tr.metaCheck.formatLabel, createdRelease.title],
            metadata: {
              releaseId: createdRelease.id,
              releaseTitle: createdRelease.title,
              uploadedByUserId: req.user!.id,
            },
          }
        );
        attachedInlineCount += 1;
        latestRelease = trackRes.release;
        if (attachedInlineCount === 1 && !hasDirectUploadTracks) {
          const masterRes = db.attachReleaseMasterAudio(workspaceId, createdRelease.id, {
            name: tr.metaCheck.safeName,
            category: "audio",
            url: "",
            size: storedAudio.sizeBytes,
            mimeType: tr.metaCheck.canonicalMime,
            fileExtension: tr.metaCheck.ext,
            sha256: storedAudio.sha256,
            storageKey: storedAudio.storageKey,
            formatLabel: tr.metaCheck.formatLabel,
            tags: ["master-audio", tr.metaCheck.formatLabel, createdRelease.title],
            metadata: {
              releaseId: createdRelease.id,
              releaseTitle: createdRelease.title,
              uploadedByUserId: req.user!.id,
            },
          });
          latestRelease = masterRes.release;
        }
      }

      const audioPersistMs = Date.now() - audioPersistStart;

      const workflowStart = Date.now();
      if (!hasDirectUploadTracks && body.autoSeedStarterWorkflow !== false) {
        try {
          syncReleaseStarterWorkflow(db, workspaceId, createdRelease.id, {
            includeMilestones: true,
            includeContent: true,
          });
          latestRelease = db.getReleases(workspaceId).find((r) => r.id === createdRelease.id) || latestRelease;
        } catch {
          // Non-blocking
        }
      }
      const workflowSeedMs = Date.now() - workflowStart;

      const activityStart = Date.now();
      db.logActivity(
        workspaceId,
        req.user!.id,
        req.user!.email,
        "CREATE_RELEASE",
        "release",
        latestRelease.id,
        hasDirectUploadTracks
          ? preparedCover.mode === "request"
            ? `Initialized release '${latestRelease.title}' awaiting requested cover artwork and ${preparedTracks.length} direct-to-storage audio upload(s)`
            : `Initialized release '${latestRelease.title}' with cover artwork awaiting ${preparedTracks.length} direct-to-storage audio upload(s)`
          : preparedCover.mode === "request"
          ? `Created draft release '${latestRelease.title}' awaiting requested cover artwork with ${preparedTracks.length} master track(s)`
          : `Created release '${latestRelease.title}' with cover artwork and ${preparedTracks.length} master track(s)`
      );
      const activityLogMs = Date.now() - activityStart;

      const flushStart = Date.now();
      await db.flushPersistence();
      const flushMs = Date.now() - flushStart;

      logReleaseCreateTiming({
        route: "/releases/create-with-assets",
        req,
        workspaceId,
        status: 201,
        timingsMs: {
          total: Date.now() - reqStart,
          validation: validationMs,
          dbCreate: dbCreateMs,
          coverPersist: coverPersistMs,
          audioPersist: audioPersistMs,
          workflowSeed: workflowSeedMs,
          activityLog: activityLogMs,
          flush: flushMs,
        },
      });

      return res.status(201).json({
        release: latestRelease,
        asset: attachedCoverAsset,
        tracks: latestRelease.tracks || [],
        awaitingDirectAudio: hasDirectUploadTracks,
        awaitingCoverArtwork: preparedCover.mode === "request",
      });
    } catch (err: any) {
      logReleaseCreateTiming({
        route: "/releases/create-with-assets",
        req,
        workspaceId,
        status: 500,
        timingsMs: {
          total: Date.now() - reqStart,
          validation: validationMs,
        },
      });
      return res.status(500).json({ error: err?.message || "Failed to create release with assets" });
    }
  }
);

apiRouter.get(
  "/workspaces/:workspaceId/releases/available-covers",
  requireAuth,
  requireWorkspaceAccess,
  requireWorkspaceIdentity("artist"),
  (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId } = req.params;
    const targetReleaseId =
      typeof req.query.releaseId === "string" && req.query.releaseId.trim()
        ? req.query.releaseId.trim()
        : undefined;

    const activeReleases = db
      .getReleases(workspaceId)
      .filter((r) => !r.archived && r.status !== "cancelled");
    const claimedCoverAssetToRelease = new Map<string, { id: string; title: string }>();
    for (const rel of activeReleases) {
      if (rel.coverAssetId) {
        claimedCoverAssetToRelease.set(rel.coverAssetId, { id: rel.id, title: rel.title });
      }
    }

    const assets = db.getAssets(workspaceId);
    const covers = assets
      .filter((asset) => {
        if (!isEligibleDroppedMusicCoverAsset(asset)) return false;
        if (!isSafeAssetUrl(asset.url)) return false;
        const claimedBy = claimedCoverAssetToRelease.get(asset.id);
        if (claimedBy && claimedBy.id !== targetReleaseId) return false;
        return true;
      })
      .map((asset) => ({
        id: asset.id,
        name: asset.name,
        url: asset.url,
        dimensions: asset.dimensions || "3000x3000",
        mimeType: asset.mimeType || "image/png",
        size: asset.size || 0,
        createdAt: asset.createdAt,
        source:
          asset.metadata?.source === "artist_artwork_studio"
            ? "artwork_studio"
            : asset.metadata?.deliveryFromRequestId
            ? "studio_delivery"
            : "cover_vault",
        artworkPurpose: asset.metadata?.artworkPurpose || "cover_artwork",
        attachedReleaseId: claimedCoverAssetToRelease.get(asset.id)?.id || undefined,
      }));

    res.json({ covers });
  }
);

apiRouter.route("/workspaces/:workspaceId/releases/:releaseId")
  .get(requireAuth, requireWorkspaceAccess, requireWorkspaceIdentity("artist"), (req: AuthenticatedRequest, res: Response) => {
    const release = db.getReleases(req.params.workspaceId).find((r) => r.id === req.params.releaseId);
    if (!release) return res.status(404).json({ error: "Release not found" });
    res.json({
      release: {
        ...release,
        coverUrl: signReleaseCoverUrlForViewer(release, req.user?.id),
      },
    });
  })
  .put(requireAuth, requireWorkspaceAccess, requireWorkspaceIdentity("artist"), handleUpdateRelease)
  .patch(requireAuth, requireWorkspaceAccess, requireWorkspaceIdentity("artist"), handleUpdateRelease);

function handleUpdateRelease(req: AuthenticatedRequest, res: Response) {
  if (!canEditWorkspaceContent(req.user!, req.params.workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Insufficient permissions to update releases" });
  }
  const serverDerivedFields = [
    "coverStatus",
    "assetKitStatus",
    "previousReleaseDate",
    "rescheduledAt",
    "cancelledAt",
    "masterAudioAssetId",
    "masterAudioName",
    "masterAudioMimeType",
    "masterAudioFormat",
    "masterAudioSizeBytes",
    "masterAudioSha256",
    "masterAudioUploadedAt",
    "tracks",
    "archived",
    "archivedAt",
    "archiveReason",
    "archivedBy",
    "distributionReadinessStage",
    "distributionProviderId",
    "distributionExternalId",
    "distributionSubmittedAt",
    "distributionVerifiedAt",
    "distributionVerifiedBy",
    "distributionLastError",
  ];
  for (const field of serverDerivedFields) {
    if (req.body && field in req.body) {
      return res.status(403).json({ error: `Forbidden: '${field}' is server-derived and cannot be modified directly` });
    }
  }
  const coverCheck = validateAssetUrlField(req.body?.coverUrl, "coverUrl");
  if (!coverCheck.ok) return res.status(400).json({ error: coverCheck.error });
  const audioCheck = validateAssetUrlField(req.body?.audioUrl, "audioUrl");
  if (!audioCheck.ok) return res.status(400).json({ error: audioCheck.error });
  const epkCoverCheck = validateAssetUrlField(req.body?.epkData?.coverUrl, "epkData.coverUrl");
  if (!epkCoverCheck.ok) return res.status(400).json({ error: epkCoverCheck.error });
  const streamCheck = validateAssetUrlField(req.body?.streamingLink, "streamingLink");
  if (!streamCheck.ok) return res.status(400).json({ error: streamCheck.error });
  const preSaveCheck = validateAssetUrlField(req.body?.preSaveLink, "preSaveLink");
  if (!preSaveCheck.ok) return res.status(400).json({ error: preSaveCheck.error });
  const preSaveUrlCheck = validateAssetUrlField(req.body?.preSaveUrl, "preSaveUrl");
  if (!preSaveUrlCheck.ok) return res.status(400).json({ error: preSaveUrlCheck.error });
  const smartLinkUrlCheck = validateAssetUrlField(req.body?.smartLinkUrl, "smartLinkUrl");
  if (!smartLinkUrlCheck.ok) return res.status(400).json({ error: smartLinkUrlCheck.error });
  if (req.body?.distributionStatus !== undefined) {
    if (!VALID_DISTRIBUTION_STATUSES.has(req.body.distributionStatus)) {
      return res.status(400).json({
        error: "Invalid distributionStatus. Expected 'not_submitted', 'submitted', 'processing', 'delayed', 'rejected', or 'live'.",
      });
    }
  }
  if (req.body?.distributionPath !== undefined && req.body.distributionPath !== "" && req.body.distributionPath !== null) {
    if (req.body.distributionPath !== "independent" && req.body.distributionPath !== "keedohub_assisted") {
      return res.status(400).json({
        error: "Invalid distributionPath. Expected 'independent' or 'keedohub_assisted'.",
      });
    }
  }
  if (req.body?.distributionNotes !== undefined) {
    req.body.distributionNotes = sanitizePlainText(String(req.body.distributionNotes || "")).slice(0, 600);
  }
  if (req.body?.distributionRequestId !== undefined) {
    req.body.distributionRequestId = sanitizePlainText(String(req.body.distributionRequestId || "")).slice(0, 80) || undefined;
  }
  if (req.body?.distributionStatus === "live") {
    const existingRel = db
      .getReleases(req.params.workspaceId, { includeArchived: true })
      .find((r) => r.id === req.params.releaseId);
    const mergedForLinkCheck = {
      ...(existingRel || {}),
      ...(req.body || {}),
      dspLinks: { ...(existingRel?.dspLinks || {}), ...(req.body?.dspLinks || {}) },
      smartLinks: { ...(existingRel?.smartLinks || {}), ...(req.body?.smartLinks || {}) },
    };
    if (!resolveCanonicalReleaseLinks(mergedForLinkCheck).hasMainReleaseLink) {
      return res.status(400).json({
        error: "A valid Main Release Link is required before marking this release publicly live.",
        code: "MAIN_RELEASE_LINK_REQUIRED",
      });
    }
  }
  if (req.body?.dspLinks !== undefined) {
    if (!req.body.dspLinks || typeof req.body.dspLinks !== "object" || Array.isArray(req.body.dspLinks)) {
      return res.status(400).json({ error: "dspLinks must be an object" });
    }
    const sanitizedDspLinks: Record<string, string> = {};
    for (const dspKey of ["spotify", "appleMusic", "youtube", "audiomack", "boomplay", "deezer", "tidal", "distributorUrl"]) {
      const rawVal = (req.body.dspLinks as any)[dspKey];
      if (rawVal === undefined) continue;
      const trimmed = typeof rawVal === "string" ? rawVal.trim() : "";
      if (trimmed) {
        const chk = validateAssetUrlField(trimmed, `dspLinks.${dspKey}`);
        if (!chk.ok) return res.status(400).json({ error: chk.error });
        sanitizedDspLinks[dspKey] = trimmed;
      } else {
        sanitizedDspLinks[dspKey] = "";
      }
    }
    req.body.dspLinks = sanitizedDspLinks;
  }
  if (req.body?.playlistPitches !== undefined) {
    if (!Array.isArray(req.body.playlistPitches)) {
      return res.status(400).json({ error: "playlistPitches must be an array" });
    }
    const validPitchStatuses = new Set(["planned", "pitched", "added", "declined"]);
    req.body.playlistPitches = req.body.playlistPitches
      .filter((p: any) => p && typeof p === "object" && String(p.targetPlaylist || "").trim())
      .slice(0, 40)
      .map((p: any) => ({
        id: sanitizePlainText(String(p.id || `pitch_${Date.now()}`)).slice(0, 64),
        targetPlaylist: sanitizePlainText(String(p.targetPlaylist || "")).slice(0, 140),
        ...(p.curatorOrChannel ? { curatorOrChannel: sanitizePlainText(String(p.curatorOrChannel)).slice(0, 120) } : {}),
        pitchAngle: sanitizePlainText(String(p.pitchAngle || "")).slice(0, 320),
        status: validPitchStatuses.has(p.status) ? p.status : "planned",
        ...(p.notes ? { notes: sanitizePlainText(String(p.notes)).slice(0, 500) } : {}),
        updatedAt: new Date().toISOString(),
      }));
  }
  if (req.body?.collaboratorCredits !== undefined) {
    if (!Array.isArray(req.body.collaboratorCredits)) {
      return res.status(400).json({ error: "collaboratorCredits must be an array" });
    }
    const validShareStatuses = new Set(["pending", "ready", "shared"]);
    req.body.collaboratorCredits = req.body.collaboratorCredits
      .filter((c: any) => c && typeof c === "object" && String(c.name || "").trim())
      .slice(0, 30)
      .map((c: any) => ({
        id: sanitizePlainText(String(c.id || `collab_${Date.now()}`)).slice(0, 64),
        name: sanitizePlainText(String(c.name || "")).slice(0, 120),
        role: sanitizePlainText(String(c.role || "Collaborator")).slice(0, 80),
        ...(c.handle ? { handle: sanitizePlainText(String(c.handle)).slice(0, 80) } : {}),
        shareStatus: validShareStatuses.has(c.shareStatus) ? c.shareStatus : "pending",
        ...(c.platform ? { platform: sanitizePlainText(String(c.platform)).slice(0, 60) } : {}),
      }));
  }
  if (req.body?.audioHookAngle !== undefined) {
    const rawHook = req.body.audioHookAngle;
    if (!rawHook || typeof rawHook !== "object" || Array.isArray(rawHook)) {
      return res.status(400).json({ error: "audioHookAngle must be an object" });
    }
    const durationNum = Number(rawHook.hookDurationSec);
    req.body.audioHookAngle = {
      ...(rawHook.hookTimestamp !== undefined ? { hookTimestamp: sanitizePlainText(String(rawHook.hookTimestamp || "")).slice(0, 32) } : {}),
      ...(Number.isFinite(durationNum) && durationNum > 0 && durationNum <= 180 ? { hookDurationSec: Math.round(durationNum) } : {}),
      ...(rawHook.hookLine !== undefined ? { hookLine: sanitizePlainText(String(rawHook.hookLine || "")).slice(0, 280) } : {}),
      ...(rawHook.campaignAngle !== undefined ? { campaignAngle: sanitizePlainText(String(rawHook.campaignAngle || "")).slice(0, 360) } : {}),
      ...(rawHook.beatNotes !== undefined ? { beatNotes: sanitizePlainText(String(rawHook.beatNotes || "")).slice(0, 360) } : {}),
    };
  }
  if (Array.isArray(req.body?.referenceImages)) {
    for (const refImg of req.body.referenceImages) {
      if (refImg && !isSafeAssetUrl(refImg)) {
        return res.status(400).json({ error: "Reference image URL contains an unsafe URL scheme" });
      }
    }
  }

  if (req.body?.smartLinks && typeof req.body.smartLinks === "object") {
    for (const key of ["spotify", "appleMusic", "youtubeMusic", "audiomack", "boomplay", "youtube", "presave", "custom"]) {
      const v = (req.body.smartLinks as any)[key];
      if (typeof v === "string" && v.trim()) {
        const chk = validateAssetUrlField(v.trim(), `smartLinks.${key}`);
        if (!chk.ok) return res.status(400).json({ error: chk.error });
      }
    }
  }

  // Validate readiness compliance & identifier metadata fields without permitting server-derived spoofing
  if (req.body?.explicitContent !== undefined) {
    const validExplicit = new Set(["clean", "explicit", "unknown"]);
    if (!validExplicit.has(req.body.explicitContent)) {
      return res.status(400).json({ error: "Invalid explicitContent value. Expected 'clean', 'explicit', or 'unknown'." });
    }
  }
  if (req.body?.primaryLanguage !== undefined) {
    req.body.primaryLanguage = sanitizePlainText(String(req.body.primaryLanguage || "")).slice(0, 64);
  }
  if (req.body?.upc !== undefined) {
    req.body.upc = sanitizePlainText(String(req.body.upc || "")).slice(0, 32);
  }
  if (req.body?.isrc !== undefined) {
    req.body.isrc = sanitizePlainText(String(req.body.isrc || "")).slice(0, 32);
  }
  if (req.body?.identifierMetadata !== undefined) {
    const rawMeta = req.body.identifierMetadata;
    if (!rawMeta || typeof rawMeta !== "object") {
      return res.status(400).json({ error: "identifierMetadata must be an object" });
    }
    const allowedOrigin = new Set(["artist_supplied", "distributor_assigned", "verified"]);
    const existingMeta =
      db.getReleases(req.params.workspaceId).find((r) => r.id === req.params.releaseId)?.identifierMetadata || {};
    const sanitizedTracks: Record<string, any> = { ...(existingMeta.tracks || {}) };
    if (rawMeta.tracks && typeof rawMeta.tracks === "object") {
      for (const [tid, tVal] of Object.entries(rawMeta.tracks as Record<string, any>)) {
        if (!tVal || typeof tVal !== "object") continue;
        sanitizedTracks[tid] = {
          ...(allowedOrigin.has(tVal.isrcSource) ? { isrcSource: tVal.isrcSource } : {}),
          ...(typeof tVal.isrcConfirmed === "boolean" ? { isrcConfirmed: tVal.isrcConfirmed } : {}),
        };
      }
    }
    req.body.identifierMetadata = {
      ...existingMeta,
      ...(allowedOrigin.has(rawMeta.upcSource) ? { upcSource: rawMeta.upcSource } : {}),
      ...(typeof rawMeta.upcConfirmed === "boolean" ? { upcConfirmed: rawMeta.upcConfirmed } : {}),
      ...(allowedOrigin.has(rawMeta.isrcSource) ? { isrcSource: rawMeta.isrcSource } : {}),
      ...(typeof rawMeta.isrcConfirmed === "boolean" ? { isrcConfirmed: rawMeta.isrcConfirmed } : {}),
      tracks: sanitizedTracks,
    };
  }

  const existingRelease = db.getReleases(req.params.workspaceId).find((r) => r.id === req.params.releaseId);
  if (!existingRelease) {
    return res.status(404).json({ error: "Release not found" });
  }
  const nextStatus = String(req.body?.status || existingRelease.status || "planning").toLowerCase();
  const requiresCoreOnUpdate =
    Boolean(req.body?.requireCoreAssets) ||
    (req.body?.status !== undefined &&
      ["in_production", "in-production", "rollout_active", "ready-to-distribute"].includes(nextStatus));
  if (requiresCoreOnUpdate) {
    const finalCover =
      (coverCheck.value !== undefined ? coverCheck.value : existingRelease.coverUrl) ||
      req.body?.coverAssetId ||
      existingRelease.coverAssetId;
    const hasCover = Boolean(finalCover && String(finalCover).trim());
    const hasAudio = Boolean(
      (Array.isArray(existingRelease.tracks) && existingRelease.tracks.length > 0) ||
        existingRelease.masterAudioAssetId ||
        existingRelease.audioAssetId ||
        existingRelease.audioUrl ||
        audioCheck.value
    );
    const missingAssets: string[] = [];
    if (!hasCover) missingAssets.push("coverArtwork");
    if (!hasAudio) missingAssets.push("masterAudio");
    if (missingAssets.length > 0) {
      return res.status(400).json({
        error: "Both Cover Artwork and Master Audio are required before activating production on this release.",
        code: "RELEASE_CORE_ASSETS_REQUIRED",
        missingAssets,
      });
    }
  }

  try {
    const updated = db.updateRelease(req.params.releaseId, req.params.workspaceId, req.body);
    try {
      const cultureSync = syncPublishedReleaseCultureAnnouncement(db, updated);
      if (cultureSync.action !== "skipped") {
        db.flushPersistence().catch(() => {});
      }
    } catch {
      // Editorial sync should never block release updates
    }
    if (updated.coverStatus === "approved") {
      void notificationService.emit({
        workspaceId: req.params.workspaceId,
        eventType: "release.cover_approved",
        title: `Release Cover Approved: ${updated.title}`,
        message: `Milestone 1 cover artwork approved for '${updated.title}'. Asset kit production unlocked.`,
        category: "release",
        severity: "medium",
        type: "success",
        identityContext: "artist",
        userId: req.user!.id,
        entityType: "release",
        entityId: updated.id,
        entityTitle: updated.title,
        actionTab: "releases",
        actionLabel: "View Release",
        idempotencyKey: `release.cover_approved:${updated.id}`,
        channels: ["in_app"],
      });
    } else {
      void notificationService.emit({
        workspaceId: req.params.workspaceId,
        eventType: "release.updated",
        title: `Release Updated: ${updated.title}`,
        message: `Release details updated for '${updated.title}'.`,
        category: "release",
        severity: "low",
        type: "info",
        identityContext: "artist",
        userId: req.user!.id,
        entityType: "release",
        entityId: updated.id,
        entityTitle: updated.title,
        actionTab: "releases",
        actionLabel: "View Release",
        idempotencyKey: `release.updated:${updated.id}:${new Date().toISOString().slice(0, 10)}`,
        channels: ["in_app"],
      });
    }
    res.json({
      release: {
        ...updated,
        campaignPackage: projectReleaseCampaignPackage(updated, req.user?.id),
      },
    });
  } catch (err: any) {
    const status =
      err?.message === "Release not found"
        ? 404
        : err?.message?.includes("Cannot reschedule a cancelled release")
        ? 409
        : 400;
    res.status(status).json({ error: err.message || "Failed to update release" });
  }
}

apiRouter.put(
  "/workspaces/:workspaceId/releases/:releaseId/lyrics",
  requireAuth,
  requireWorkspaceAccess,
  requireWorkspaceIdentity("artist"),
  async (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId, releaseId } = req.params;
    if (!canEditWorkspaceContent(req.user!, workspaceId) && !isFullSystemAdmin(req.user!.systemRole)) {
      return res.status(403).json({ error: "Forbidden: Insufficient permissions to update release lyrics" });
    }
    const existing = db.getReleases(workspaceId, { includeArchived: true }).find((r) => r.id === releaseId);
    if (!existing) {
      return res.status(404).json({ error: "Release not found" });
    }

    const rawFullText = typeof req.body?.fullText === "string" ? req.body.fullText : "";
    if (rawFullText.length > 25000) {
      return res.status(400).json({ error: "Lyrics exceed maximum length of 25,000 characters" });
    }
    const fullText = rawFullText.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
    const language = sanitizePlainText(String(req.body?.language || "English")).slice(0, 64) || "English";
    const writersRaw = Array.isArray(req.body?.writers) ? req.body.writers : [];
    const writers = writersRaw
      .map((w: unknown) => sanitizePlainText(String(w || "")).slice(0, 100))
      .filter(Boolean)
      .slice(0, 20);
    const bpmNum = Number(req.body?.bpm);
    const bpm = Number.isFinite(bpmNum) && bpmNum >= 40 && bpmNum <= 240 ? Math.round(bpmNum) : undefined;
    const explicit = typeof req.body?.explicit === "boolean" ? req.body.explicit : undefined;

    const rawLines = Array.isArray(req.body?.lines) ? req.body.lines : [];
    const lines = rawLines
      .filter((l: any) => l && typeof l === "object" && typeof l.text === "string" && l.text.trim().length > 0)
      .slice(0, 400)
      .map((l: any) => {
        const ms = Number.isFinite(Number(l.timeMs)) && Number(l.timeMs) >= 0 ? Math.round(Number(l.timeMs)) : 0;
        const mins = Math.floor(ms / 60000);
        const secs = Math.floor((ms % 60000) / 1000);
        const cs = Math.floor((ms % 1000) / 10);
        const formatted = `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}.${String(cs).padStart(2, "0")}`;
        return {
          timeMs: ms,
          timeFormatted:
            typeof l.timeFormatted === "string" && /^\d{2}:\d{2}\.\d{2}$/.test(l.timeFormatted.trim())
              ? l.timeFormatted.trim()
              : formatted,
          text: String(l.text).slice(0, 400),
          ...(typeof l.section === "string" && l.section.trim()
            ? { section: sanitizePlainText(l.section).slice(0, 40) }
            : {}),
        };
      });

    const synced = lines.length >= 2 && lines.filter((l: any) => l.timeMs > 0).length >= 2;
    const lrcText =
      typeof req.body?.lrcText === "string" && req.body.lrcText.length <= 30000
        ? req.body.lrcText
        : lines.map((l: any) => `[${l.timeFormatted}]${l.text}`).join("\n");

    const now = new Date().toISOString();
    const updatedLyrics = {
      ...(existing.lyrics && typeof existing.lyrics === "object" ? existing.lyrics : {}),
      fullText,
      plainText: fullText,
      lrcText,
      synced,
      language,
      writers,
      ...(bpm !== undefined ? { bpm } : {}),
      ...(explicit !== undefined ? { explicit } : {}),
      lines,
      updatedAt: now,
      updatedBy: req.user!.email || req.user!.id,
    };

    try {
      const updated = db.updateRelease(workspaceId, releaseId, {
        lyrics: updatedLyrics,
        ...(explicit !== undefined ? { explicitContent: explicit ? "explicit" : "clean" } : {}),
        ...(writers.length > 0 && !existing.songwriter ? { songwriter: writers.join(", ") } : {}),
        updatedAt: now,
      } as any);
      await db.flushPersistence();
      return res.json({
        success: true,
        release: {
          ...updated,
          campaignPackage: projectReleaseCampaignPackage(updated, req.user?.id),
        },
      });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || "Failed to save release lyrics" });
    }
  }
);

apiRouter.delete("/workspaces/:workspaceId/releases/:releaseId", requireAuth, requireWorkspaceAccess, requireWorkspaceIdentity("artist"), async (req: AuthenticatedRequest, res: Response) => {
  if (!canDeleteWorkspaceContent(req.user!, req.params.workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Insufficient permissions to delete releases" });
  }
  const { workspaceId, releaseId } = req.params;
  const safety = db.inspectReleaseDeletionSafety(releaseId, workspaceId);
  if (safety.mode === "not_found") {
    return res.status(404).json({ error: "Release not found" });
  }
  if (safety.mode === "blocked_payment") {
    return res.status(409).json({
      error: safety.reason,
      code: "RELEASE_OBLIGATION_ACTIVE",
      safety,
    });
  }
  if (safety.mode === "requires_cancellation") {
    return res.status(409).json({
      error: safety.reason,
      code: "ACTIVE_PRODUCTION_EXISTS",
      safety,
    });
  }
  if (safety.mode === "archive_preserve") {
    try {
      const archiveReason =
        typeof req.body?.reason === "string" && req.body.reason.trim() ? req.body.reason.trim() : safety.reason;
      const archivedRelease = db.archiveRelease(releaseId, workspaceId, req.user!.id, archiveReason);
      try {
        syncPublishedReleaseCultureAnnouncement(db, archivedRelease);
      } catch {
        // Ignore optional editorial sync failure on archive
      }
      db.logActivity(
        workspaceId,
        req.user!.id,
        req.user!.email,
        "ARCHIVE_RELEASE",
        "release",
        releaseId,
        `Archived release '${archivedRelease.title}' while preserving studio & delivery records`
      );
      return res.json({
        action: "archived",
        message: "Release archived safely while preserving production, asset, and billing history.",
        release: archivedRelease,
      });
    } catch (err: any) {
      return res.status(400).json({ error: err?.message || "Failed to archive release" });
    }
  }
  const success = db.deleteRelease(releaseId, workspaceId);
  if (!success) return res.status(404).json({ error: "Release not found" });
  const cleanup = await db.flushStorageDeletions();
  db.logActivity(
    workspaceId,
    req.user!.id,
    req.user!.email,
    "DELETE_RELEASE",
    "release",
    releaseId,
    "Deleted clean draft release"
  );
  res.json({
    action: "deleted",
    message: "Release deleted successfully",
    ...(cleanup.failed > 0 || cleanup.pending > 0
      ? { storageCleanupPending: true, storageCleanupFailed: cleanup.failed }
      : {}),
  });
});

apiRouter.post("/workspaces/:workspaceId/releases/:releaseId/archive", requireAuth, requireWorkspaceAccess, requireWorkspaceIdentity("artist"), (req: AuthenticatedRequest, res: Response) => {
  if (!canDeleteWorkspaceContent(req.user!, req.params.workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Insufficient permissions to archive releases" });
  }
  const { workspaceId, releaseId } = req.params;
  const safety = db.inspectReleaseDeletionSafety(releaseId, workspaceId);
  if (safety.mode === "not_found") return res.status(404).json({ error: "Release not found" });
  if (safety.mode === "blocked_payment") {
    return res.status(409).json({ error: safety.reason, code: "RELEASE_OBLIGATION_ACTIVE", safety });
  }
  if (safety.mode === "requires_cancellation") {
    return res.status(409).json({ error: safety.reason, code: "ACTIVE_PRODUCTION_EXISTS", safety });
  }
  try {
    const archiveReason = typeof req.body?.reason === "string" ? req.body.reason.trim() : undefined;
    const release = db.archiveRelease(releaseId, workspaceId, req.user!.id, archiveReason);
    try {
      syncPublishedReleaseCultureAnnouncement(db, release);
    } catch {
      // Ignore optional editorial sync failure on archive
    }
    db.logActivity(workspaceId, req.user!.id, req.user!.email, "ARCHIVE_RELEASE", "release", releaseId, `Archived release '${release.title}'`);
    res.json({ release, message: "Release archived cleanly." });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || "Failed to archive release" });
  }
});

apiRouter.post("/workspaces/:workspaceId/releases/:releaseId/cancel", requireAuth, requireWorkspaceAccess, requireWorkspaceIdentity("artist"), (req: AuthenticatedRequest, res: Response) => {
  if (!canEditWorkspaceContent(req.user!, req.params.workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Insufficient permissions to cancel releases" });
  }
  const { workspaceId, releaseId } = req.params;
  const safety = db.inspectReleaseDeletionSafety(releaseId, workspaceId);
  if (safety.mode === "not_found") return res.status(404).json({ error: "Release not found" });
  if (safety.mode === "blocked_payment") {
    return res.status(409).json({ error: safety.reason, code: "RELEASE_OBLIGATION_ACTIVE", safety });
  }
  try {
    const cancelReason = typeof req.body?.reason === "string" ? req.body.reason.trim() : undefined;
    const result = db.cancelReleaseSafely(releaseId, workspaceId, req.user!.id, cancelReason);
    try {
      syncPublishedReleaseCultureAnnouncement(db, result.release);
    } catch {
      // Ignore optional editorial sync failure on cancel
    }
    db.logActivity(
      workspaceId,
      req.user!.id,
      req.user!.email,
      "CANCEL_RELEASE",
      "release",
      releaseId,
      `Cancelled release '${result.release.title}' (${result.cancelledRequestsCount} active requests cancelled)`
    );
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ error: err?.message || "Failed to cancel release" });
  }
});

apiRouter.get("/workspaces/:workspaceId/releases/:releaseId/plan", requireAuth, requireWorkspaceAccess, requireWorkspaceIdentity("artist"), (req: AuthenticatedRequest, res: Response) => {
  try {
    const { workspaceId, releaseId } = req.params;
    const release = db.getReleases(workspaceId).find((r) => r.id === releaseId);
    if (!release) return res.status(404).json({ error: "Release not found" });
    const artistDNA = db.getArtistDNA(workspaceId);
    const memoryItems = db.getCreativeMemoryItems(workspaceId);
    const requests = db.getCreativeRequests(workspaceId);
    const jobs = db.getProductionJobs(workspaceId);
    const assets = db.getAssets(workspaceId);
    const ws = db.getWorkspaceById(workspaceId);
    const planTier = resolveServerWorkspacePlan(ws, db.getWorkspaceEntitlements(workspaceId, true)?.effectiveTier);
    const plan = buildArtistReleasePlan({
      release,
      artistDNA,
      creativeMemoryItems: memoryItems,
      requests,
      jobs,
      assets,
      planTier,
    });
    res.json({ plan });
  } catch (err: any) {
    console.error("RELEASE PLAN ERROR:", err);
    res.status(500).json({ error: err.message || "Failed to build release plan" });
  }
});

// --- Private Artist Release Master Audio Upload, Removal, & Signed Streaming ---
apiRouter.post(
  "/workspaces/:workspaceId/releases/:releaseId/audio",
  requireAuth,
  requireWorkspaceAccess,
  requireWorkspaceIdentity("artist"),
  async (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId, releaseId } = req.params;
    if (!canEditWorkspaceContent(req.user!, workspaceId)) {
      return res.status(403).json({ error: "Forbidden: Insufficient permissions to upload release master audio" });
    }

    const release = db.getReleases(workspaceId).find((r) => r.id === releaseId);
    if (!release) {
      return res.status(404).json({ error: "Release not found in this workspace" });
    }
    if (release.status === "cancelled") {
      return res.status(409).json({
        error: "Cannot upload master audio to a cancelled release.",
        code: "CANCELLED_RELEASE_AUDIO_BLOCKED",
      });
    }

    if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
      return res.status(400).json({ error: "Audio file payload is empty or invalid" });
    }

    const maxMb = db.getPlatformSettings()?.maxUploadSizeMb || 50;
    const maxBytes = maxMb * 1024 * 1024;
    if (req.body.length > maxBytes) {
      return res.status(413).json({
        error: `Master audio exceeds maximum workspace upload limit of ${maxMb} MB`,
        code: "UPLOAD_SIZE_LIMIT_EXCEEDED",
      });
    }

    const rawFileNameHeader = Array.isArray(req.headers["x-file-name"])
      ? req.headers["x-file-name"][0]
      : req.headers["x-file-name"];
    let decodedName = "";
    try {
      decodedName = rawFileNameHeader ? decodeURIComponent(String(rawFileNameHeader)) : String(req.query.fileName || "");
    } catch {
      decodedName = String(rawFileNameHeader || req.query.fileName || "");
    }

    const metaCheck = parseAudioUploadMeta(decodedName, String(req.headers["content-type"] || ""));
    if (metaCheck.ok === false) {
      return res.status(400).json({ error: metaCheck.error });
    }

    const magicCheck = validateAudioMagicBytes(req.body, metaCheck.ext);
    if (magicCheck.ok === false) {
      return res.status(400).json({ error: magicCheck.error });
    }

    const entitlements = db.getWorkspaceEntitlements(workspaceId, true);
    if (entitlements) {
      const usage = db.getWorkspaceUsageMetrics(workspaceId);
      const existingMasterId = release.masterAudioAssetId || release.audioAssetId;
      const existingMaster = existingMasterId ? db.getInternalAssetById(existingMasterId, workspaceId) : undefined;
      const existingReclaimable =
        existingMaster && !existingMaster.archived ? Number(existingMaster.size || 0) : 0;
      const projectedStorage = Math.max(0, usage.storageBytesUsed - existingReclaimable) + req.body.length;
      if (projectedStorage > entitlements.limits.storageBytes) {
        return res.status(403).json({
          error: `Workspace storage limit (${entitlements.limits.storageMB} MB) reached on ${entitlements.effectivePlanCode}. Upgrade to Pro to unlock expanded master audio storage.`,
          code: "STORAGE_QUOTA_EXCEEDED",
          limitMB: entitlements.limits.storageMB,
        });
      }
    }

    let stored: Awaited<ReturnType<typeof storePrivateAudioDurable>>;
    try {
      stored = await storePrivateAudioDurable({
        workspaceId,
        releaseId,
        ext: metaCheck.ext,
        buffer: req.body,
        contentType: metaCheck.canonicalMime,
      });
    } catch (err: any) {
      console.error("[AudioUpload] Durable storage write failed:", err?.message || err);
      return res.status(502).json({
        error: "Failed to persist master audio to durable object storage.",
        code: "AUDIO_STORAGE_WRITE_FAILED",
      });
    }

    const result = db.attachReleaseMasterAudio(workspaceId, releaseId, {
      name: metaCheck.safeName,
      category: "audio",
      url: "",
      size: stored.sizeBytes,
      mimeType: metaCheck.canonicalMime,
      fileExtension: metaCheck.ext,
      sha256: stored.sha256,
      storageKey: stored.storageKey,
      formatLabel: metaCheck.formatLabel,
      tags: ["master-audio", metaCheck.formatLabel, release.title],
      metadata: {
        releaseId,
        releaseTitle: release.title,
        uploadedByUserId: req.user!.id,
      },
    });

    db.logActivity(
      workspaceId,
      req.user!.id,
      req.user!.email,
      "UPLOAD_MASTER_AUDIO",
      "release",
      releaseId,
      `Uploaded ${metaCheck.formatLabel} master audio '${metaCheck.safeName}' for '${release.title}'`
    );

    void notificationService.emit({
      workspaceId,
      eventType: "release.audio_uploaded",
      title: "Master Audio Track Uploaded",
      message: `Master audio '${metaCheck.safeName}' (${metaCheck.formatLabel}, ${(stored.sizeBytes / (1024 * 1024)).toFixed(1)} MB) attached to '${release.title}'.`,
      category: "release",
      severity: "low",
      type: "success",
      identityContext: "artist",
      userId: req.user!.id,
      entityType: "release",
      entityId: release.id,
      entityTitle: release.title,
      actionTab: "music",
      actionLabel: "View Release",
      idempotencyKey: `release.audio:${release.id}:${result.asset.id}`,
      channels: ["in_app"],
    });

    const cleanup = await db.flushStorageDeletions();
    res.status(201).json({
      asset: result.asset,
      release: result.release,
      supersededAssetId: result.supersededAssetId,
      ...(cleanup.failed > 0 || cleanup.pending > 0 ? { storageCleanupPending: true } : {}),
    });
  }
);

// Demo-only helper to attach the bundled playable sample MP3 to a demo release
apiRouter.post(
  "/workspaces/:workspaceId/releases/:releaseId/audio/demo-sample",
  requireAuth,
  requireWorkspaceAccess,
  requireWorkspaceIdentity("artist"),
  async (req: AuthenticatedRequest, res: Response) => {
    const isDemoUser = Boolean(req.user?.email?.toLowerCase().endsWith("@keedohub.demo"));
    if (!isDemoModeEnabled() || !isDemoUser) {
      return res.status(403).json({
        error: "Sample demo audio is only available inside demo sessions.",
      });
    }
    const { workspaceId, releaseId } = req.params;
    if (!canEditWorkspaceContent(req.user!, workspaceId)) {
      return res.status(403).json({ error: "Forbidden: Insufficient permissions to attach release audio" });
    }
    const release = db.getReleases(workspaceId).find((r) => r.id === releaseId);
    if (!release) {
      return res.status(404).json({ error: "Release not found in this workspace" });
    }
    const sampleMp3Path = path.resolve(process.cwd(), "server/assets/demo-sample-master.mp3");
    if (!fs.existsSync(sampleMp3Path)) {
      return res.status(404).json({ error: "Demo sample MP3 asset is not available." });
    }
    const sampleBuf = fs.readFileSync(sampleMp3Path);
    let stored: Awaited<ReturnType<typeof storePrivateAudioDurable>>;
    try {
      stored = await storePrivateAudioDurable({
        workspaceId,
        releaseId,
        ext: ".mp3",
        buffer: sampleBuf,
        contentType: "audio/mpeg",
      });
    } catch (err: any) {
      console.error("[AudioUpload] Demo sample storage write failed:", err?.message || err);
      return res.status(502).json({
        error: "Failed to persist demo sample audio.",
        code: "AUDIO_STORAGE_WRITE_FAILED",
      });
    }
    const fileLabel = `${(release.title || "demo_track").replace(/[^a-zA-Z0-9_-]+/g, "_").slice(0, 40)}_Demo_Master.mp3`;
    const result = db.attachReleaseMasterAudio(workspaceId, releaseId, {
      name: fileLabel,
      category: "audio",
      url: "",
      size: stored.sizeBytes,
      mimeType: "audio/mpeg",
      fileExtension: ".mp3",
      sha256: stored.sha256,
      storageKey: stored.storageKey,
      formatLabel: "MP3",
      tags: ["master-audio", "MP3", "demo-sample", release.title],
      metadata: {
        releaseId,
        releaseTitle: release.title,
        uploadedByUserId: req.user!.id,
        isDemoSample: true,
      },
    });
    const cleanup = await db.flushStorageDeletions();
    res.status(201).json({
      asset: result.asset,
      release: result.release,
      track: result.track,
      ...(cleanup.failed > 0 || cleanup.pending > 0 ? { storageCleanupPending: true } : {}),
    });
  }
);

// Direct-to-R2 presigned upload intent (bypasses Vercel's 4.5 MB request body cap for large WAV/FLAC masters).
apiRouter.post(
  "/workspaces/:workspaceId/releases/:releaseId/audio/presign",
  requireAuth,
  requireWorkspaceAccess,
  requireWorkspaceIdentity("artist"),
  async (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId, releaseId } = req.params;
    if (!canEditWorkspaceContent(req.user!, workspaceId)) {
      return res.status(403).json({ error: "Forbidden: Insufficient permissions to upload release master audio" });
    }
    if (!isObjectStorageConfigured()) {
      return res.status(503).json({
        error: "Direct-to-R2 presigned uploads require Cloudflare R2 / S3-compatible object storage configuration.",
        code: "OBJECT_STORAGE_NOT_CONFIGURED",
      });
    }

    const release = db.getReleases(workspaceId).find((r) => r.id === releaseId);
    if (!release) {
      return res.status(404).json({ error: "Release not found in this workspace" });
    }
    if (release.status === "cancelled") {
      return res.status(409).json({
        error: "Cannot upload master audio to a cancelled release.",
        code: "CANCELLED_RELEASE_AUDIO_BLOCKED",
      });
    }

    const fileName = String(req.body?.fileName || "").trim();
    const contentType = String(req.body?.contentType || "").trim();
    const declaredSizeBytes = Number(req.body?.fileSizeBytes ?? req.body?.sizeBytes);
    const requestedTrackId =
      typeof req.body?.trackId === "string" && req.body.trackId.trim()
        ? req.body.trackId.trim().slice(0, 120)
        : undefined;
    const requestedTrackTitle =
      typeof req.body?.trackTitle === "string" && req.body.trackTitle.trim()
        ? sanitizePlainText(req.body.trackTitle).trim().slice(0, 140)
        : undefined;
    const rawTrackNum = Number(req.body?.trackNumber);
    const requestedTrackNumber =
      Number.isFinite(rawTrackNum) && rawTrackNum > 0
        ? Math.min(200, Math.floor(rawTrackNum))
        : undefined;
    const uploadTarget: "master" | "track" =
      req.body?.mode === "track" ||
      Boolean(requestedTrackId || requestedTrackTitle || requestedTrackNumber)
        ? "track"
        : "master";

    if (!fileName) {
      return res.status(400).json({ error: "fileName is required" });
    }
    if (!Number.isInteger(declaredSizeBytes) || declaredSizeBytes <= 0) {
      return res.status(400).json({ error: "fileSizeBytes must be a positive integer" });
    }

    let replacingTrackAssetId: string | undefined;
    if (requestedTrackId) {
      const existingTrack = (release.tracks || []).find((t) => t.id === requestedTrackId);
      if (!existingTrack) {
        return res.status(404).json({ error: "Target track not found on this release", code: "TRACK_NOT_FOUND" });
      }
      replacingTrackAssetId = existingTrack.assetId;
    }

    const maxMb = db.getPlatformSettings()?.maxUploadSizeMb || 50;
    const maxBytes = maxMb * 1024 * 1024;
    if (declaredSizeBytes > maxBytes) {
      return res.status(413).json({
        error: `Master audio exceeds maximum workspace upload limit of ${maxMb} MB`,
        code: "UPLOAD_SIZE_LIMIT_EXCEEDED",
      });
    }

    const metaCheck = parseAudioUploadMeta(fileName, contentType || undefined);
    if (metaCheck.ok === false) {
      return res.status(400).json({ error: metaCheck.error });
    }

    const entitlements = db.getWorkspaceEntitlements(workspaceId, true);
    if (entitlements) {
      const usage = db.getWorkspaceUsageMetrics(workspaceId);
      const pendingBytes = db.getActivePendingAudioBytes(workspaceId);
      let reclaimTargetId: string | undefined;
      if (requestedTrackId) {
        reclaimTargetId = replacingTrackAssetId;
      } else if (uploadTarget === "master" || ((release.tracks || []).length === 0 && (requestedTrackNumber ?? 1) === 1)) {
        reclaimTargetId = release.masterAudioAssetId || release.audioAssetId;
      }
      const existingAsset = reclaimTargetId ? db.getInternalAssetById(reclaimTargetId, workspaceId) : undefined;
      const existingReclaimable =
        existingAsset && !existingAsset.archived ? Number(existingAsset.size || 0) : 0;
      const projectedStorage =
        Math.max(0, usage.storageBytesUsed - existingReclaimable) + pendingBytes + declaredSizeBytes;
      if (projectedStorage > entitlements.limits.storageBytes) {
        return res.status(403).json({
          error: `Workspace storage limit (${entitlements.limits.storageMB} MB) reached on ${entitlements.effectivePlanCode}. Upgrade to Pro to unlock expanded master audio storage.`,
          code: "STORAGE_QUOTA_EXCEEDED",
          limitMB: entitlements.limits.storageMB,
        });
      }
    }

    const storageKey = buildPrivateAudioStorageKey(workspaceId, releaseId, metaCheck.ext);
    const objectKey = toPrivateAudioObjectKey(storageKey);
    const presigned = createPresignedObjectUrl({
      method: "PUT",
      key: objectKey,
      expiresInSeconds: 300,
      contentType: metaCheck.canonicalMime,
    });

    const uploadId = `upla_${crypto.randomUUID().slice(0, 12)}`;
    const now = new Date().toISOString();
    db.createPendingAudioUpload({
      id: uploadId,
      workspaceId,
      releaseId,
      userId: req.user!.id,
      fileName: metaCheck.safeName,
      ext: metaCheck.ext,
      canonicalMime: metaCheck.canonicalMime,
      formatLabel: metaCheck.formatLabel,
      storageKey,
      objectKey,
      declaredSizeBytes,
      maxAllowedBytes: maxBytes,
      ...(requestedTrackId ? { trackId: requestedTrackId } : {}),
      ...(requestedTrackNumber ? { trackNumber: requestedTrackNumber } : {}),
      ...(requestedTrackTitle ? { trackTitle: requestedTrackTitle } : {}),
      uploadTarget,
      status: "pending",
      createdAt: now,
      expiresAt: presigned.expiresAt,
    });

    try {
      await db.flushPersistence();
    } catch {
      return res.status(503).json({
        error: "Persistence write failed; please retry upload initiation.",
        code: "PERSISTENCE_WRITE_FAILED",
      });
    }

    return res.status(201).json({
      uploadId,
      uploadUrl: presigned.url,
      method: "PUT",
      headers: presigned.signedHeaders,
      expiresAt: presigned.expiresAt,
      maxBytes,
      canonicalMime: metaCheck.canonicalMime,
    });
  }
);

// Completes a direct-to-R2 presigned master audio upload after verifying existence, actual size, quota, and audio magic bytes.
apiRouter.post(
  "/workspaces/:workspaceId/releases/:releaseId/audio/complete",
  requireAuth,
  requireWorkspaceAccess,
  requireWorkspaceIdentity("artist"),
  async (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId, releaseId } = req.params;
    if (!canEditWorkspaceContent(req.user!, workspaceId)) {
      return res.status(403).json({ error: "Forbidden: Insufficient permissions to finalize release master audio" });
    }
    if (!isObjectStorageConfigured()) {
      return res.status(503).json({
        error: "Object storage is not configured on this server.",
        code: "OBJECT_STORAGE_NOT_CONFIGURED",
      });
    }

    const uploadId = String(req.body?.uploadId || "").trim();
    if (!uploadId) {
      return res.status(400).json({ error: "uploadId is required" });
    }

    const pending = db.getPendingAudioUpload(uploadId, workspaceId);
    if (!pending || pending.releaseId !== releaseId) {
      return res.status(404).json({ error: "Pending audio upload not found for this release" });
    }
    if (pending.userId !== req.user!.id && !isFullSystemAdmin(req.user!.systemRole)) {
      return res.status(403).json({ error: "Forbidden: Upload intent belongs to another user" });
    }
    if (pending.status === "completed") {
      return res.status(409).json({
        error: "This upload has already been finalized.",
        code: "UPLOAD_ALREADY_COMPLETED",
        assetId: pending.assetId,
      });
    }
    if (pending.status !== "pending") {
      return res.status(410).json({
        error: `Upload intent is no longer active (${pending.status}).`,
        code: "UPLOAD_NOT_PENDING",
      });
    }

    const cleanupRejectedObject = async (status: "rejected" | "expired", reason: string) => {
      const del = await deleteObject({ key: pending.objectKey }).catch((err) => ({
        ok: false,
        status: 0,
        error: (err as Error)?.message,
      }));
      if (!del.ok && del.status !== 404) {
        db.enqueueStorageDelete({
          kind: "private_audio",
          storageKey: pending.storageKey,
          error: `Rejected upload cleanup failed (HTTP ${del.status})`,
        });
      }
      db.updatePendingAudioUpload(uploadId, workspaceId, {
        status,
        rejectionReason: reason,
      });
      await db.flushPersistence().catch(() => undefined);
    };

    if (Date.now() > new Date(pending.expiresAt).getTime()) {
      await cleanupRejectedObject("expired", "Presigned upload expired before completion.");
      return res.status(410).json({
        error: "Upload intent has expired. Please initiate a new upload.",
        code: "UPLOAD_EXPIRED",
      });
    }

    const release = db.getReleases(workspaceId).find((r) => r.id === releaseId);
    if (!release) {
      await cleanupRejectedObject("rejected", "Release no longer exists.");
      return res.status(404).json({ error: "Release not found in this workspace" });
    }
    if (release.status === "cancelled") {
      await cleanupRejectedObject("rejected", "Release was cancelled before upload completion.");
      return res.status(409).json({
        error: "Cannot attach master audio to a cancelled release.",
        code: "CANCELLED_RELEASE_AUDIO_BLOCKED",
      });
    }

    let replacingTrackAssetId: string | undefined;
    if (pending.trackId) {
      const targetTrack = (release.tracks || []).find((t) => t.id === pending.trackId);
      if (!targetTrack) {
        await cleanupRejectedObject("rejected", "Target track was removed before upload completion.");
        return res.status(404).json({
          error: "Target track was removed from this release before upload completion.",
          code: "TRACK_NOT_FOUND",
        });
      }
      replacingTrackAssetId = targetTrack.assetId;
    }

    // Verify object existence and actual uploaded byte size directly from R2 (never trust client size).
    let head: Awaited<ReturnType<typeof headObject>>;
    try {
      head = await headObject({ key: pending.objectKey });
    } catch (err: any) {
      return res.status(502).json({
        error: "Failed to verify uploaded audio object in storage.",
        code: "AUDIO_STORAGE_VERIFY_FAILED",
      });
    }
    if (!head.ok) {
      return res.status(502).json({
        error: "Object storage verification failed.",
        code: "AUDIO_STORAGE_VERIFY_FAILED",
      });
    }
    if (!head.exists) {
      return res.status(400).json({
        error: "Uploaded audio object was not found in storage. Complete the direct upload before finalizing.",
        code: "UPLOAD_OBJECT_MISSING",
      });
    }

    const actualSizeBytes = Number(head.sizeBytes || 0);
    if (!Number.isFinite(actualSizeBytes) || actualSizeBytes <= 0) {
      await cleanupRejectedObject("rejected", "Uploaded audio object is empty.");
      return res.status(400).json({ error: "Uploaded audio file is empty.", code: "INVALID_AUDIO_FILE" });
    }
    if (actualSizeBytes > pending.maxAllowedBytes) {
      await cleanupRejectedObject("rejected", `Actual file size (${actualSizeBytes} bytes) exceeded upload limit.`);
      return res.status(413).json({
        error: "Uploaded master audio exceeds maximum allowed size and has been removed.",
        code: "UPLOAD_SIZE_LIMIT_EXCEEDED",
      });
    }

    const entitlements = db.getWorkspaceEntitlements(workspaceId, true);
    if (entitlements) {
      const usage = db.getWorkspaceUsageMetrics(workspaceId);
      const isMasterReplace =
        !pending.trackId &&
        (pending.uploadTarget !== "track" || ((release.tracks || []).length === 0 && (pending.trackNumber ?? 1) === 1));
      const reclaimTargetId = pending.trackId
        ? replacingTrackAssetId
        : isMasterReplace
        ? release.masterAudioAssetId || release.audioAssetId
        : undefined;
      const existingTarget = reclaimTargetId ? db.getInternalAssetById(reclaimTargetId, workspaceId) : undefined;
      const existingReclaimable =
        existingTarget && !existingTarget.archived ? Number(existingTarget.size || 0) : 0;
      const projectedStorage = Math.max(0, usage.storageBytesUsed - existingReclaimable) + actualSizeBytes;
      if (projectedStorage > entitlements.limits.storageBytes) {
        await cleanupRejectedObject("rejected", "Actual uploaded size exceeded workspace storage quota.");
        return res.status(403).json({
          error: `Workspace storage limit (${entitlements.limits.storageMB} MB) exceeded by actual uploaded file size.`,
          code: "STORAGE_QUOTA_EXCEEDED",
        });
      }
    }

    // Fetch header bytes from R2 to validate real audio magic bytes (reject disguised non-audio payloads).
    const headerRes = await getObjectBuffer({ key: pending.objectKey, range: "bytes=0-255" });
    if (!headerRes.ok || headerRes.buffer.length < 16) {
      await cleanupRejectedObject("rejected", "Unable to verify uploaded audio file header bytes.");
      return res.status(400).json({
        error: "Uploaded audio file is empty or unreadable.",
        code: "INVALID_AUDIO_HEADER",
      });
    }

    const magicCheck = validateAudioMagicBytes(headerRes.buffer, pending.ext);
    if (magicCheck.ok === false) {
      await cleanupRejectedObject("rejected", magicCheck.error);
      return res.status(400).json({
        error: magicCheck.error,
        code: "INVALID_AUDIO_SIGNATURE",
      });
    }

    // Compute real SHA-256 directly when <= 32 MB; for larger direct R2 masters avoid loading the
    // full file into serverless RAM and honestly omit sha256 rather than inventing a hash.
    let sha256: string | undefined;
    if (actualSizeBytes <= 32 * 1024 * 1024) {
      const fullRes = await getObjectBuffer({ key: pending.objectKey });
      if (fullRes.ok && fullRes.buffer.length > 0) {
        sha256 = crypto.createHash("sha256").update(fullRes.buffer).digest("hex");
      }
    }

    const assetPayload = {
      name: pending.fileName,
      category: "audio" as const,
      url: "",
      size: actualSizeBytes,
      mimeType: pending.canonicalMime,
      fileExtension: pending.ext,
      ...(sha256 ? { sha256 } : {}),
      storageKey: pending.storageKey,
      formatLabel: pending.formatLabel,
      tags: ["master-audio", pending.formatLabel, release.title],
      metadata: {
        releaseId,
        releaseTitle: release.title,
        uploadedByUserId: req.user!.id,
        uploadMethod: "r2_presigned_direct",
        uploadId,
        ...(head.etag ? { storageEtag: head.etag } : {}),
        sha256Status: sha256 ? "server_computed" : "deferred_large_direct_upload",
      },
    };

    const isTrackAttach =
      pending.uploadTarget === "track" ||
      Boolean(pending.trackId || pending.trackTitle || pending.trackNumber);

    const result = isTrackAttach
      ? db.attachReleaseTrackAudio(
          workspaceId,
          releaseId,
          {
            trackId: pending.trackId,
            trackNumber: pending.trackNumber,
            title:
              pending.trackTitle ||
              pending.fileName.replace(/\.[a-z0-9]{2,5}$/i, "").replace(/[-_]+/g, " ").trim() ||
              `Track ${(release.tracks?.length || 0) + 1}`,
          },
          assetPayload
        )
      : db.attachReleaseMasterAudio(workspaceId, releaseId, assetPayload);

    let finalizedRelease = result.release;
    const pendingCreateMeta = (finalizedRelease as any)?.metadata?.pendingDirectReleaseMeta;
    const expectedTrackCount = Number(pendingCreateMeta?.expectedTrackCount || 0);
    const shouldFinalizeDirectRelease =
      Boolean(pendingCreateMeta) &&
      (Boolean(req.body?.finalizeReleaseCreation) ||
        (expectedTrackCount > 0 && (finalizedRelease.tracks?.length || 0) >= expectedTrackCount));

    if (shouldFinalizeDirectRelease) {
      const nextMetadata = { ...((finalizedRelease as any).metadata || {}) };
      delete nextMetadata.pendingDirectReleaseMeta;
      finalizedRelease = db.updateRelease(releaseId, workspaceId, {
        status: pendingCreateMeta?.targetStatus || "in_production",
        metadata: nextMetadata,
      } as any);
      if (pendingCreateMeta?.autoSeedStarterWorkflow !== false) {
        try {
          syncReleaseStarterWorkflow(db, workspaceId, releaseId, {
            includeMilestones: true,
            includeContent: true,
          });
          finalizedRelease = db.getReleases(workspaceId).find((r) => r.id === releaseId) || finalizedRelease;
        } catch {
          // Non-blocking
        }
      }
    }

    db.updatePendingAudioUpload(uploadId, workspaceId, {
      status: "completed",
      assetId: result.asset.id,
      completedAt: new Date().toISOString(),
    });

    db.logActivity(
      workspaceId,
      req.user!.id,
      req.user!.email,
      isTrackAttach ? "UPLOAD_RELEASE_TRACK" : "UPLOAD_MASTER_AUDIO",
      "release",
      releaseId,
      isTrackAttach
        ? `Uploaded ${pending.formatLabel} track '${result.track?.title || pending.fileName}' directly to durable storage for '${finalizedRelease.title}'`
        : `Uploaded ${pending.formatLabel} master audio '${pending.fileName}' directly to durable storage for '${finalizedRelease.title}'`
    );

    const cleanup = await db.flushStorageDeletions();
    try {
      await db.flushPersistence();
    } catch {
      return res.status(503).json({
        error: "Persistence write failed while finalizing audio upload; please retry.",
        code: "PERSISTENCE_WRITE_FAILED",
      });
    }

    return res.status(201).json({
      asset: result.asset,
      release: finalizedRelease,
      ...(result.track ? { track: result.track } : {}),
      supersededAssetId: result.supersededAssetId,
      verifiedSizeBytes: actualSizeBytes,
      sha256Computed: Boolean(sha256),
      ...(cleanup.failed > 0 || cleanup.pending > 0 ? { storageCleanupPending: true } : {}),
    });
  }
);

apiRouter.delete(
  "/workspaces/:workspaceId/releases/:releaseId/audio",
  requireAuth,
  requireWorkspaceAccess,
  requireWorkspaceIdentity("artist"),
  async (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId, releaseId } = req.params;
    if (!canEditWorkspaceContent(req.user!, workspaceId)) {
      return res.status(403).json({ error: "Forbidden: Insufficient permissions to remove release master audio" });
    }
    const release = db.getReleases(workspaceId).find((r) => r.id === releaseId);
    if (!release) {
      return res.status(404).json({ error: "Release not found in this workspace" });
    }
    const result = db.unlinkReleaseMasterAudio(workspaceId, releaseId);
    const cleanup = await db.flushStorageDeletions();
    db.logActivity(
      workspaceId,
      req.user!.id,
      req.user!.email,
      "REMOVE_MASTER_AUDIO",
      "release",
      releaseId,
      `Removed master audio from '${release.title}'${result.archived ? " (archived for existing production brief)" : ""}`
    );
    res.json({
      success: true,
      ...result,
      ...(cleanup.failed > 0 || cleanup.pending > 0
        ? { storageCleanupPending: true, storageCleanupFailed: cleanup.failed }
        : {}),
    });
  }
);

// Phase 3: Artist Audio Intelligence (Objective signal, headroom, clipping, silence & DSP compliance inspection)
apiRouter.get(
  "/workspaces/:workspaceId/releases/:releaseId/audio-intelligence",
  requireAuth,
  requireWorkspaceAccess,
  requireWorkspaceIdentity("artist"),
  async (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId, releaseId } = req.params;
    const release = db.getReleases(workspaceId).find((r) => r.id === releaseId);
    if (!release) {
      return res.status(404).json({ error: "Release not found in this workspace" });
    }
    const tracks = Array.isArray(release.tracks) ? release.tracks : [];
    const results: Array<{
      trackId: string;
      trackNumber: number;
      title: string;
      fileName: string;
      report: Awaited<ReturnType<typeof inspectStoredAudioIntelligenceDurable>>;
    }> = [];

    if (tracks.length > 0) {
      for (const track of tracks) {
        const asset = track.assetId ? db.getInternalAssetById(track.assetId, workspaceId) : undefined;
        const report = await inspectStoredAudioIntelligenceDurable({
          storageKey: asset?.storageKey,
          expectedSha256: track.sha256 || asset?.sha256,
          fileName: track.fileName || track.title,
        });
        results.push({
          trackId: track.id,
          trackNumber: track.trackNumber,
          title: track.title,
          fileName: track.fileName || asset?.name || `${track.title}.wav`,
          report,
        });
      }
    } else {
      const legacyAssetId = release.masterAudioAssetId || release.audioAssetId;
      const legacyAsset = legacyAssetId ? db.getInternalAssetById(legacyAssetId, workspaceId) : undefined;
      if (legacyAsset?.storageKey) {
        const report = await inspectStoredAudioIntelligenceDurable({
          storageKey: legacyAsset.storageKey,
          expectedSha256: release.masterAudioSha256 || legacyAsset.sha256,
          fileName: release.masterAudioName || release.title,
        });
        results.push({
          trackId: release.id,
          trackNumber: 1,
          title: release.title,
          fileName: release.masterAudioName || legacyAsset.name || `${release.title}.wav`,
          report,
        });
      }
    }

    return res.json({
      success: true,
      releaseId: release.id,
      releaseTitle: release.title,
      trackCount: results.length,
      tracks: results,
      distinctionNotice:
        "Audio Intelligence reports objective signal measurements (format, peak, clipping, loudness, silence) separately from subjective artistic evaluation.",
    });
  }
);

apiRouter.post(
  "/workspaces/:workspaceId/releases/:releaseId/audio-intelligence",
  requireAuth,
  requireWorkspaceAccess,
  requireWorkspaceIdentity("artist"),
  async (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId, releaseId } = req.params;
    const release = db.getReleases(workspaceId).find((r) => r.id === releaseId);
    if (!release) {
      return res.status(404).json({ error: "Release not found in this workspace" });
    }
    const { audioBase64, fileName, trackId } = req.body || {};
    if (typeof audioBase64 === "string" && audioBase64.trim().length > 0) {
      const clean = audioBase64.replace(/^data:[^;]+;base64,/, "").replace(/\s+/g, "");
      if (clean.length > 16 * 1024 * 1024) {
        return res.status(400).json({ error: "Direct audio payload exceeds 12 MB inspection cap; upload master file directly to release tracks." });
      }
      const buf = Buffer.from(clean, "base64");
      const report = inspectAudioIntelligenceBuffer(buf, {
        fileName: fileName ? String(fileName).slice(0, 120) : `${release.title}.wav`,
      });
      return res.json({ success: true, releaseId: release.id, mode: "buffer_preview", report });
    }

    const tracks = Array.isArray(release.tracks) ? release.tracks : [];
    const targetTrack = trackId ? tracks.find((t) => t.id === trackId) : tracks[0];
    const assetId = targetTrack?.assetId || release.masterAudioAssetId || release.audioAssetId;
    const asset = assetId ? db.getInternalAssetById(assetId, workspaceId) : undefined;
    const report = await inspectStoredAudioIntelligenceDurable({
      storageKey: asset?.storageKey,
      expectedSha256: targetTrack?.sha256 || asset?.sha256 || release.masterAudioSha256,
      fileName: targetTrack?.fileName || release.masterAudioName || release.title,
    });
    return res.json({
      success: true,
      releaseId: release.id,
      trackId: targetTrack?.id || null,
      mode: "stored_master",
      report,
    });
  }
);

// --- Phase 26.1 Multi-Track Release Audio & Uploaded Cover Artwork ---
apiRouter.post(
  "/workspaces/:workspaceId/releases/:releaseId/tracks",
  requireAuth,
  requireWorkspaceAccess,
  requireWorkspaceIdentity("artist"),
  async (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId, releaseId } = req.params;
    if (!canEditWorkspaceContent(req.user!, workspaceId)) {
      return res.status(403).json({ error: "Forbidden: Insufficient permissions to upload release tracks" });
    }
    const release = db.getReleases(workspaceId).find((r) => r.id === releaseId);
    if (!release) return res.status(404).json({ error: "Release not found in this workspace" });
    if (release.status === "cancelled") {
      return res.status(409).json({
        error: "Cannot upload tracks to a cancelled release.",
        code: "CANCELLED_RELEASE_AUDIO_BLOCKED",
      });
    }
    if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
      return res.status(400).json({ error: "Audio file payload is empty or invalid" });
    }

    const maxMb = db.getPlatformSettings()?.maxUploadSizeMb || 50;
    const maxBytes = maxMb * 1024 * 1024;
    if (req.body.length > maxBytes) {
      return res.status(413).json({
        error: `Audio track exceeds maximum workspace upload limit of ${maxMb} MB`,
        code: "UPLOAD_SIZE_LIMIT_EXCEEDED",
      });
    }

    const headerVal = (name: string): string => {
      const v = req.headers[name];
      const raw = Array.isArray(v) ? v[0] : v;
      if (!raw) return "";
      try {
        return decodeURIComponent(String(raw));
      } catch {
        return String(raw);
      }
    };

    const decodedName = headerVal("x-file-name") || String(req.query.fileName || "");
    const trackTitle = (headerVal("x-track-title") || String(req.query.trackTitle || req.query.title || "")).trim();
    const trackId = (headerVal("x-track-id") || String(req.query.trackId || "")).trim() || undefined;
    const rawNum = Number(headerVal("x-track-number") || req.query.trackNumber);
    const trackNumber = Number.isFinite(rawNum) && rawNum > 0 ? Math.floor(rawNum) : undefined;

    const metaCheck = parseAudioUploadMeta(decodedName, String(req.headers["content-type"] || ""));
    if (metaCheck.ok === false) return res.status(400).json({ error: metaCheck.error });

    const magicCheck = validateAudioMagicBytes(req.body, metaCheck.ext);
    if (magicCheck.ok === false) return res.status(400).json({ error: magicCheck.error });

    const entitlements = db.getWorkspaceEntitlements(workspaceId, true);
    if (entitlements) {
      const usage = db.getWorkspaceUsageMetrics(workspaceId);
      const projectedStorage = usage.storageBytesUsed + req.body.length;
      if (projectedStorage > entitlements.limits.storageBytes) {
        return res.status(403).json({
          error: `Workspace storage limit (${entitlements.limits.storageMB} MB) reached on ${entitlements.effectivePlanCode}.`,
          code: "STORAGE_QUOTA_EXCEEDED",
        });
      }
    }

    let stored: Awaited<ReturnType<typeof storePrivateAudioDurable>>;
    try {
      stored = await storePrivateAudioDurable({
        workspaceId,
        releaseId,
        ext: metaCheck.ext,
        buffer: req.body,
        contentType: metaCheck.canonicalMime,
      });
    } catch (err: any) {
      console.error("[AudioUpload] Track storage write failed:", err?.message || err);
      return res.status(502).json({
        error: "Failed to persist track audio to durable object storage.",
        code: "AUDIO_STORAGE_WRITE_FAILED",
      });
    }

    const derivedTitle =
      trackTitle ||
      metaCheck.safeName.replace(/\.[a-z0-9]{2,5}$/i, "").replace(/[-_]+/g, " ").trim() ||
      `Track ${(release.tracks?.length || 0) + 1}`;

    const result = db.attachReleaseTrackAudio(
      workspaceId,
      releaseId,
      { trackId, title: derivedTitle, trackNumber },
      {
        name: metaCheck.safeName,
        category: "audio",
        url: "",
        size: stored.sizeBytes,
        mimeType: metaCheck.canonicalMime,
        fileExtension: metaCheck.ext,
        sha256: stored.sha256,
        storageKey: stored.storageKey,
        formatLabel: metaCheck.formatLabel,
        tags: ["master-audio", metaCheck.formatLabel, release.title],
        metadata: {
          releaseId,
          releaseTitle: release.title,
          uploadedByUserId: req.user!.id,
        },
      }
    );

    db.logActivity(
      workspaceId,
      req.user!.id,
      req.user!.email,
      "UPLOAD_RELEASE_TRACK",
      "release",
      releaseId,
      `Uploaded track '${result.track.title}' (${metaCheck.formatLabel}) to '${release.title}'`
    );

    res.status(201).json(result);
  }
);

apiRouter.patch(
  "/workspaces/:workspaceId/releases/:releaseId/tracks/:trackId",
  requireAuth,
  requireWorkspaceAccess,
  requireWorkspaceIdentity("artist"),
  (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId, releaseId, trackId } = req.params;
    if (!canEditWorkspaceContent(req.user!, workspaceId)) {
      return res.status(403).json({ error: "Forbidden: Insufficient permissions to update track metadata" });
    }
    const { title, trackNumber, notes, isrc, explicitContent, isrcSource, isrcConfirmed } = req.body || {};
    if (title !== undefined && (!String(title).trim() || String(title).trim().length > 140)) {
      return res.status(400).json({ error: "Track title must be between 1 and 140 characters" });
    }
    if (
      explicitContent !== undefined &&
      explicitContent !== "clean" &&
      explicitContent !== "explicit" &&
      explicitContent !== "unknown"
    ) {
      return res.status(400).json({ error: "Invalid track explicitContent flag" });
    }
    try {
      let updatedRelease = db.updateReleaseTrack(workspaceId, releaseId, trackId, {
        ...(title !== undefined ? { title: String(title).trim() } : {}),
        ...(trackNumber !== undefined ? { trackNumber: Number(trackNumber) } : {}),
        ...(notes !== undefined ? { notes: String(notes).slice(0, 500) } : {}),
        ...(isrc !== undefined ? { isrc: sanitizePlainText(String(isrc)).trim().slice(0, 32) } : {}),
        ...(explicitContent !== undefined ? { explicitContent } : {}),
      });
      if (isrcSource !== undefined || isrcConfirmed !== undefined) {
        const allowedOrigin = new Set(["artist_supplied", "distributor_assigned", "verified"]);
        const existingMeta = updatedRelease.identifierMetadata || {};
        const existingTracks = existingMeta.tracks || {};
        updatedRelease = db.updateRelease(releaseId, workspaceId, {
          identifierMetadata: {
            ...existingMeta,
            tracks: {
              ...existingTracks,
              [trackId]: {
                ...(existingTracks[trackId] || {}),
                ...(allowedOrigin.has(isrcSource) ? { isrcSource } : {}),
                ...(typeof isrcConfirmed === "boolean" ? { isrcConfirmed } : {}),
              },
            },
          },
        });
      }
      const track = (updatedRelease.tracks || []).find((t) => t.id === trackId);
      res.json({ track, release: updatedRelease });
    } catch (err: any) {
      res.status(404).json({ error: err?.message || "Track not found" });
    }
  }
);

apiRouter.post(
  "/workspaces/:workspaceId/releases/:releaseId/tracks/reorder",
  requireAuth,
  requireWorkspaceAccess,
  requireWorkspaceIdentity("artist"),
  (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId, releaseId } = req.params;
    if (!canEditWorkspaceContent(req.user!, workspaceId)) {
      return res.status(403).json({ error: "Forbidden: Insufficient permissions to reorder tracks" });
    }
    const orderedIds = Array.isArray(req.body?.orderedTrackIds) ? req.body.orderedTrackIds : null;
    if (!orderedIds || orderedIds.length === 0) {
      return res.status(400).json({ error: "orderedTrackIds array is required" });
    }
    try {
      const release = db.reorderReleaseTracks(workspaceId, releaseId, orderedIds);
      res.json({ release });
    } catch (err: any) {
      res.status(404).json({ error: err?.message || "Failed to reorder tracks" });
    }
  }
);

apiRouter.delete(
  "/workspaces/:workspaceId/releases/:releaseId/tracks/:trackId",
  requireAuth,
  requireWorkspaceAccess,
  requireWorkspaceIdentity("artist"),
  async (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId, releaseId, trackId } = req.params;
    if (!canEditWorkspaceContent(req.user!, workspaceId)) {
      return res.status(403).json({ error: "Forbidden: Insufficient permissions to remove release tracks" });
    }
    try {
      const result = db.removeReleaseTrack(workspaceId, releaseId, trackId);
      const cleanup = await db.flushStorageDeletions();
      db.logActivity(
        workspaceId,
        req.user!.id,
        req.user!.email,
        "REMOVE_RELEASE_TRACK",
        "release",
        releaseId,
        `Removed track ${trackId} from release`
      );
      res.json({
        success: true,
        ...result,
        ...(cleanup.failed > 0 || cleanup.pending > 0
          ? { storageCleanupPending: true, storageCleanupFailed: cleanup.failed }
          : {}),
      });
    } catch (err: any) {
      res.status(404).json({ error: err?.message || "Track not found" });
    }
  }
);

apiRouter.post(
  "/workspaces/:workspaceId/releases/:releaseId/cover",
  requireAuth,
  requireWorkspaceAccess,
  requireWorkspaceIdentity("artist"),
  async (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId, releaseId } = req.params;
    if (!canEditWorkspaceContent(req.user!, workspaceId)) {
      return res.status(403).json({ error: "Forbidden: Insufficient permissions to upload cover artwork" });
    }
    const release = db.getReleases(workspaceId).find((r) => r.id === releaseId);
    if (!release) {
      return res.status(404).json({ error: "Release not found in this workspace" });
    }
    if (release.status === "cancelled") {
      return res.status(409).json({
        error: "Cannot attach cover artwork to a cancelled release.",
        code: "CANCELLED_RELEASE_COVER_BLOCKED",
      });
    }

    let buffer: Buffer | null = null;
    let fileName = "";
    let declaredMime = String(req.headers["content-type"] || "");

    if (Buffer.isBuffer(req.body)) {
      buffer = req.body;
      const rawHeaderName = Array.isArray(req.headers["x-file-name"])
        ? req.headers["x-file-name"][0]
        : req.headers["x-file-name"];
      try {
        fileName = rawHeaderName ? decodeURIComponent(String(rawHeaderName)) : "";
      } catch {
        fileName = String(rawHeaderName || "");
      }
    } else if (req.body && typeof req.body === "object" && typeof req.body.dataUrl === "string") {
      fileName = String(req.body.fileName || "cover-artwork");
      const m = req.body.dataUrl.match(/^data:([^;]+);base64,([A-Za-z0-9+/=\s]+)$/);
      if (!m) {
        return res.status(400).json({ error: "Invalid image dataUrl encoding. Use PNG, JPEG, or WEBP." });
      }
      declaredMime = m[1];
      buffer = Buffer.from(m[2].replace(/\s+/g, ""), "base64");
    }

    if (!buffer || buffer.length === 0) {
      return res.status(400).json({ error: "Cover artwork file is empty or invalid." });
    }

    const inspected = inspectCoverImageBuffer(buffer, { declaredMime });
    if (inspected.ok === false || !inspected.ext || !inspected.mimeType || !inspected.width || !inspected.height) {
      return res.status(400).json({
        error: inspected.technicalErrors[0] || "Cover artwork image validation failed.",
        code: "INVALID_COVER_IMAGE",
      });
    }

    let stored: Awaited<ReturnType<typeof storeCoverImageDurable>>;
    try {
      stored = await storeCoverImageDurable({
        workspaceId,
        releaseId,
        ext: inspected.ext,
        buffer,
        contentType: inspected.mimeType,
      });
    } catch (err: any) {
      console.error("[CoverUpload] Durable storage write failed:", err?.message || err);
      return res.status(502).json({
        error: "Failed to persist cover artwork to durable object storage.",
        code: "COVER_STORAGE_WRITE_FAILED",
      });
    }

    const result = db.attachUploadedReleaseCover(
      workspaceId,
      releaseId,
      {
        name: fileName || stored.fileName,
        category: "cover",
        assetKind: "cover",
        url: stored.publicPath,
        size: stored.sizeBytes,
        mimeType: inspected.mimeType,
        dimensions: `${inspected.width}x${inspected.height}`,
        fileExtension: inspected.ext,
        sha256: stored.sha256,
        storageKey: stored.storageKey,
        tags: ["cover-artwork", release.title],
        metadata: {
          releaseId,
          releaseTitle: release.title,
          uploadedByUserId: req.user!.id,
        },
      },
      {
        width: inspected.width,
        height: inspected.height,
        aspectRatio: inspected.aspectRatio,
        format: inspected.format || "PNG",
        mimeType: inspected.mimeType,
        sizeBytes: stored.sizeBytes,
        warnings: inspected.warnings,
        meetsSquareMaster: inspected.meetsSquareMaster,
        source: "uploaded",
        updatedAt: new Date().toISOString(),
      }
    );

    db.logActivity(
      workspaceId,
      req.user!.id,
      req.user!.email,
      "UPLOAD_RELEASE_COVER",
      "release",
      releaseId,
      `Uploaded release cover artwork (${inspected.width}x${inspected.height}px ${inspected.format}) for '${release.title}'`
    );

    const cleanup = await db.flushStorageDeletions();
    res.status(201).json({
      release: {
        ...result.release,
        coverUrl: signReleaseCoverUrlForViewer(result.release, req.user?.id),
      },
      asset: result.asset,
      inspection: {
        format: inspected.format,
        mimeType: inspected.mimeType,
        width: inspected.width,
        height: inspected.height,
        aspectRatio: inspected.aspectRatio,
        sizeBytes: stored.sizeBytes,
        warnings: inspected.warnings,
      },
      ...(cleanup.failed > 0 || cleanup.pending > 0 ? { storageCleanupPending: true } : {}),
    });
  }
);

apiRouter.post(
  "/workspaces/:workspaceId/releases/:releaseId/cover/from-asset",
  requireAuth,
  requireWorkspaceAccess,
  requireWorkspaceIdentity("artist"),
  async (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId, releaseId } = req.params;
    if (!canEditWorkspaceContent(req.user!, workspaceId)) {
      return res.status(403).json({ error: "Forbidden: Insufficient permissions to update cover artwork" });
    }
    const assetCheck = validateBoundedString(req.body?.assetId, "assetId", {
      required: true,
      maxLength: 120,
    });
    if (!assetCheck.ok) {
      return res.status(400).json({ error: assetCheck.error });
    }

    const existingAsset = db.getInternalAssetById(assetCheck.value, workspaceId);
    if (!existingAsset || !isEligibleDroppedMusicCoverAsset(existingAsset)) {
      return res.status(400).json({
        error: "Selected asset is not an available dropped music cover artwork in this workspace.",
        code: "INVALID_DROPPED_COVER_ASSET",
      });
    }

    let storedOverrides:
      | {
          storedUrl?: string;
          storedStorageKey?: string;
          storedSha256?: string;
          storedSizeBytes?: number;
          coverMetadata?: Record<string, any>;
        }
      | undefined;

    if (typeof existingAsset.url === "string" && existingAsset.url.startsWith("data:image/")) {
      const m = existingAsset.url.match(/^data:([^;]+);base64,([A-Za-z0-9+/=\s]+)$/);
      if (m) {
        const buffer = Buffer.from(m[2].replace(/\s+/g, ""), "base64");
        const inspected = inspectCoverImageBuffer(buffer, { declaredMime: m[1] });
        if (inspected.ok && inspected.ext && inspected.mimeType && inspected.width && inspected.height) {
          const stored = await storeCoverImageDurable({
            workspaceId,
            releaseId,
            ext: inspected.ext,
            buffer,
            contentType: inspected.mimeType,
          });
          storedOverrides = {
            storedUrl: stored.publicPath,
            storedStorageKey: stored.storageKey,
            storedSha256: stored.sha256,
            storedSizeBytes: stored.sizeBytes,
            coverMetadata: {
              width: inspected.width,
              height: inspected.height,
              aspectRatio: inspected.aspectRatio,
              format: inspected.format || "PNG",
              mimeType: inspected.mimeType,
              sizeBytes: stored.sizeBytes,
              warnings: inspected.warnings,
              meetsSquareMaster: inspected.meetsSquareMaster,
            },
          };
        }
      }
    }

    try {
      const result = db.attachExistingCoverAssetToRelease(
        workspaceId,
        releaseId,
        assetCheck.value,
        storedOverrides
      );
      await db.flushPersistence();

      db.logActivity(
        workspaceId,
        req.user!.id,
        req.user!.email,
        "ATTACH_DROPPED_RELEASE_COVER",
        "release",
        releaseId,
        `Attached dropped studio cover artwork '${result.asset.name}' to release '${result.release.title}'`
      );

      return res.status(200).json({
        release: {
          ...result.release,
          coverUrl: signReleaseCoverUrlForViewer(result.release, req.user?.id),
        },
        asset: result.asset,
      });
    } catch (err: any) {
      return res.status(err?.statusCode || 400).json({
        error: err?.message || "Failed to attach dropped cover artwork",
        code: err?.code,
      });
    }
  }
);

apiRouter.put(
  "/workspaces/:workspaceId/releases/:releaseId/blueprint",
  requireAuth,
  requireWorkspaceAccess,
  requireWorkspaceIdentity("artist"),
  (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId, releaseId } = req.params;
    if (!canEditWorkspaceContent(req.user!, workspaceId)) {
      return res.status(403).json({ error: "Forbidden: Insufficient permissions to update release blueprint" });
    }
    const release = db.getReleases(workspaceId).find((r) => r.id === releaseId);
    if (!release) return res.status(404).json({ error: "Release not found" });

    const {
      blueprint,
      forceRefresh,
      smartLinks,
      publicEnabled,
      publicSlug,
      visualDirectionOverride,
    } = req.body || {};

    const artistDNA = db.getArtistDNA(workspaceId);
    const patch: Record<string, any> = {};

    if (forceRefresh) {
      const requests = db.getCreativeRequests(workspaceId);
      const jobs = db.getProductionJobs(workspaceId);
      const assets = db.getAssets(workspaceId);
      const plan = buildArtistReleasePlan({
        release,
        artistDNA,
        creativeMemoryItems: db.getCreativeMemoryItems(workspaceId),
        requests,
        jobs,
        assets,
        planTier: resolveServerWorkspacePlan(
          db.getWorkspaceById(workspaceId),
          db.getWorkspaceEntitlements(workspaceId, true)?.effectiveTier
        ),
      });
      patch.releaseBlueprint = buildEditableReleaseBlueprint({
        release,
        artistDNA,
        coverMilestone: plan.coverMilestone,
        daysUntilRelease: plan.daysUntilRelease,
        platforms: plan.personalizationContext.platforms,
        forceRefresh: true,
      });
    } else if (blueprint && typeof blueprint === "object") {
      const current = buildEditableReleaseBlueprint({ release, artistDNA });
      patch.releaseBlueprint = {
        ...current,
        ...(typeof blueprint.summary === "string" ? { summary: blueprint.summary.trim().slice(0, 1200) } : {}),
        ...(typeof blueprint.positioning === "string" ? { positioning: blueprint.positioning.trim().slice(0, 1200) } : {}),
        ...(typeof blueprint.targetAudience === "string" ? { targetAudience: blueprint.targetAudience.trim().slice(0, 600) } : {}),
        ...(Array.isArray(blueprint.hooks)
          ? { hooks: blueprint.hooks.map((h: any) => String(h || "").trim()).filter(Boolean).slice(0, 8) }
          : {}),
        ...(blueprint.stageFocus && typeof blueprint.stageFocus === "object"
          ? {
              stageFocus: {
                foundation: String(blueprint.stageFocus.foundation ?? current.stageFocus.foundation).trim().slice(0, 400),
                pre_release: String(blueprint.stageFocus.pre_release ?? current.stageFocus.pre_release).trim().slice(0, 400),
                release_day: String(blueprint.stageFocus.release_day ?? current.stageFocus.release_day).trim().slice(0, 400),
                post_release: String(blueprint.stageFocus.post_release ?? current.stageFocus.post_release).trim().slice(0, 400),
              },
            }
          : {}),
        ...(typeof blueprint.recommendedNextAction === "string"
          ? { recommendedNextAction: blueprint.recommendedNextAction.trim().slice(0, 500) }
          : {}),
        updatedAt: new Date().toISOString(),
        source: "artist_edited",
      };
    }

    if (smartLinks && typeof smartLinks === "object") {
      const cleanLinks: Record<string, string> = {};
      for (const key of ["spotify", "appleMusic", "youtubeMusic", "audiomack", "boomplay", "youtube", "presave", "custom"]) {
        const val = (smartLinks as any)[key];
        if (typeof val === "string" && val.trim()) {
          const chk = validateAssetUrlField(val.trim(), `smartLinks.${key}`);
          if (!chk.ok) return res.status(400).json({ error: chk.error });
          if (chk.value) cleanLinks[key] = chk.value;
        }
      }
      patch.smartLinks = cleanLinks;
    }

    if (publicEnabled !== undefined) {
      patch.publicEnabled = Boolean(publicEnabled);
    }
    if (typeof publicSlug === "string" && publicSlug.trim()) {
      const normalized = publicSlug
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 60);
      if (normalized) patch.publicSlug = normalized;
    }
    if (visualDirectionOverride && typeof visualDirectionOverride === "object") {
      patch.visualDirectionOverride = {
        visualMood: String(visualDirectionOverride.visualMood || "").trim().slice(0, 200),
        preferredImagery: String(visualDirectionOverride.preferredImagery || "").trim().slice(0, 300),
        typographyCharacter: String(visualDirectionOverride.typographyCharacter || "").trim().slice(0, 200),
        directionNotes: String(visualDirectionOverride.directionNotes || "").trim().slice(0, 600),
      };
    }

    const updated = db.updateRelease(releaseId, workspaceId, patch);
    res.json({ release: updated, releaseBlueprint: updated.releaseBlueprint });
  }
);

apiRouter.get(
  "/admin/releases",
  requireAuth,
  requireAdmin(["super_admin", "admin", "support"]),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const search = typeof req.query.search === "string" ? req.query.search.trim().toLowerCase() : "";
      const statusFilter = typeof req.query.status === "string" ? req.query.status.trim().toLowerCase() : "all";
      const distFilter = typeof req.query.distributionStatus === "string" ? req.query.distributionStatus.trim().toLowerCase() : "all";
      const workspaceFilter = typeof req.query.workspaceId === "string" ? req.query.workspaceId.trim() : "";

      const allWorkspaces = db.getAllWorkspaces();
      const rows: any[] = [];
      let totalAll = 0;
      let readyCount = 0;
      let attentionCount = 0;
      let liveCount = 0;
      let activeCampaignsCount = 0;

      for (const ws of allWorkspaces) {
        if (workspaceFilter && ws.id !== workspaceFilter) continue;
        const owner = ws.ownerId ? db.getUserById(ws.ownerId) : undefined;
        const releases = db.getReleases(ws.id, { includeArchived: true });
        for (const rel of releases) {
          totalAll += 1;
          const tracks = Array.isArray(rel.tracks) ? rel.tracks : [];
          const hasCover = Boolean(rel.coverUrl || rel.coverAssetId);
          const hasAudio = Boolean(
            rel.masterAudioAssetId ||
              rel.audioAssetId ||
              rel.audioUrl ||
              tracks.some((t: any) => Boolean(t?.audioAssetId || t?.audioUrl || t?.masterAudioAssetId))
          );
          const resolvedLinks = resolveCanonicalReleaseLinks(rel);
          const distStatus = String(rel.distributionStatus || "not_submitted").toLowerCase();
          const relStatus = String(rel.status || "draft").toLowerCase();
          const isCampaignActive = Boolean(
            (rel as any).campaignActivated ||
              (rel as any).campaignPackage?.activated ||
              (rel as any).campaignKitStatus === "active"
          );
          const deliverables = Array.isArray((rel as any).campaignDeliverables)
            ? (rel as any).campaignDeliverables
            : Array.isArray((rel as any).campaignPackage?.deliverables)
            ? (rel as any).campaignPackage.deliverables
            : [];
          const postedDeliverables = deliverables.filter(
            (d: any) => d?.status === "posted" || d?.postedAt || d?.completed
          ).length;

          if (hasCover && hasAudio) readyCount += 1;
          if (!hasCover || !hasAudio || distStatus === "failed" || distStatus === "rejected" || distStatus === "delayed") {
            attentionCount += 1;
          }
          if (distStatus === "live") liveCount += 1;
          if (isCampaignActive) activeCampaignsCount += 1;

          const row = {
            id: rel.id,
            title: rel.title || "Untitled Release",
            artistName: rel.artistName || ws.name || "Artist",
            workspaceId: ws.id,
            workspaceName: ws.name || "Artist Workspace",
            ownerEmail: owner?.email || "",
            releaseType: rel.releaseType || "Single",
            releaseDate: rel.releaseDate || "",
            genre: rel.primaryGenre || rel.genre || "",
            status: rel.status || "draft",
            archived: Boolean(rel.archived),
            coverUrl: rel.coverUrl || "",
            hasCover,
            hasAudio,
            trackCount: tracks.length,
            distributionStatus: rel.distributionStatus || "not_submitted",
            distributionPath: rel.distributionPath || "",
            distributionNotes: (rel as any).distributionNotes || "",
            hasMainReleaseLink: Boolean(resolvedLinks.hasMainReleaseLink),
            smartLinkUrl: rel.smartLinkUrl || rel.streamingLink || "",
            preSaveUrl: rel.preSaveUrl || rel.preSaveLink || "",
            dspLinks: rel.dspLinks || {},
            campaignActivated: isCampaignActive,
            campaignDeliverablesTotal: deliverables.length,
            campaignDeliverablesPosted: postedDeliverables,
            releaseBlueprint: rel.releaseBlueprint || null,
            updatedAt: rel.updatedAt || rel.createdAt || "",
            createdAt: rel.createdAt || "",
          };

          if (search) {
            const hay = `${row.title} ${row.artistName} ${row.workspaceName} ${row.ownerEmail} ${row.genre}`.toLowerCase();
            if (!hay.includes(search)) continue;
          }
          if (statusFilter !== "all") {
            if (statusFilter === "archived" && !row.archived) continue;
            if (statusFilter === "draft" && (row.archived || relStatus !== "draft")) continue;
            if (statusFilter === "active" && (row.archived || relStatus === "draft" || relStatus === "cancelled")) continue;
            if (statusFilter === "needs_assets" && row.hasCover && row.hasAudio) continue;
            if (statusFilter !== "archived" && statusFilter !== "draft" && statusFilter !== "active" && statusFilter !== "needs_assets" && relStatus !== statusFilter) {
              continue;
            }
          }
          if (distFilter !== "all" && distStatus !== distFilter) continue;

          rows.push(row);
        }
      }

      rows.sort((a, b) => String(b.updatedAt || b.createdAt || "").localeCompare(String(a.updatedAt || a.createdAt || "")));
      const paged = applyOptionalPagination(rows, req.query as Record<string, any>);
      res.json({
        success: true,
        releases: paged.items,
        total: rows.length,
        summary: {
          totalAll,
          readyCount,
          attentionCount,
          liveCount,
          activeCampaignsCount,
        },
        pagination: paged.pagination,
      });
    } catch (err: any) {
      console.error("[Admin Releases List Error]", err);
      res.status(500).json({ error: "Failed to retrieve releases" });
    }
  }
);

apiRouter.put(
  "/admin/releases/:releaseId/blueprint",
  requireAuth,
  requireAdmin(["super_admin", "admin"]),
  async (req: AuthenticatedRequest, res: Response) => {
    const { releaseId } = req.params;
    const allWorkspaces = db.getAllWorkspaces();
    let targetRelease: any = null;
    let workspaceId = "";
    for (const ws of allWorkspaces) {
      const found = db.getReleases(ws.id, { includeArchived: true }).find((r) => r.id === releaseId);
      if (found) {
        targetRelease = found;
        workspaceId = ws.id;
        break;
      }
    }
    if (!targetRelease || !workspaceId) {
      return res.status(404).json({ error: "Release not found" });
    }
    const blueprint = req.body?.blueprint;
    const artistDNA = db.getArtistDNA(workspaceId);
    const current = buildEditableReleaseBlueprint({ release: targetRelease, artistDNA });
    const nextBlueprint =
      blueprint && typeof blueprint === "object"
        ? {
            ...current,
            ...(typeof blueprint.summary === "string" ? { summary: blueprint.summary.trim().slice(0, 1200) } : {}),
            ...(typeof blueprint.positioning === "string" ? { positioning: blueprint.positioning.trim().slice(0, 1200) } : {}),
            ...(typeof blueprint.targetAudience === "string" ? { targetAudience: blueprint.targetAudience.trim().slice(0, 600) } : {}),
            ...(Array.isArray(blueprint.hooks)
              ? { hooks: blueprint.hooks.map((h: any) => String(h || "").trim()).filter(Boolean).slice(0, 8) }
              : {}),
            ...(typeof blueprint.recommendedNextAction === "string"
              ? { recommendedNextAction: blueprint.recommendedNextAction.trim().slice(0, 500) }
              : {}),
            updatedAt: new Date().toISOString(),
            source: "staff_updated",
          }
        : current;
    const existingBp = (targetRelease.releaseBlueprint || {}) as Record<string, any>;
    const updated = db.updateRelease(releaseId, workspaceId, {
      releaseBlueprint: {
        ...existingBp,
        id: existingBp.id || `bp_${releaseId}`,
        userEdited: true,
        ...nextBlueprint,
      } as any,
    });
    db.createAdminAuditLog({
      adminUserId: req.user!.id,
      adminEmail: req.user!.email,
      adminName: req.user!.fullName,
      adminRole: req.user!.systemRole || "admin",
      action: "RELEASE_BLUEPRINT_UPDATED",
      targetType: "workspace",
      targetId: releaseId,
      targetName: targetRelease.title || releaseId,
      details: {
        workspaceId,
        updatedFields: blueprint && typeof blueprint === "object" ? Object.keys(blueprint) : [],
      },
      ipAddress: req.ip || "127.0.0.1",
      result: "success",
    });
    try {
      await db.flushPersistence();
    } catch {
      return res.status(503).json({ error: "Persistence write failed", code: "PERSISTENCE_WRITE_FAILED" });
    }
    res.json({ success: true, release: updated, releaseBlueprint: updated.releaseBlueprint });
  }
);

apiRouter.put(
  "/admin/releases/:releaseId/distribution",
  requireAuth,
  requireAdmin(["super_admin", "admin"]),
  async (req: AuthenticatedRequest, res: Response) => {
    const { releaseId } = req.params;
    const allWorkspaces = db.getAllWorkspaces();
    let targetRelease: any = null;
    let workspaceId = "";
    for (const ws of allWorkspaces) {
      const found = db.getReleases(ws.id, { includeArchived: true }).find((r) => r.id === releaseId);
      if (found) {
        targetRelease = found;
        workspaceId = ws.id;
        break;
      }
    }
    if (!targetRelease || !workspaceId) {
      return res.status(404).json({ error: "Release not found" });
    }

    const body = req.body || {};
    if (body.distributionStatus !== undefined && !VALID_DISTRIBUTION_STATUSES.has(body.distributionStatus)) {
      return res.status(400).json({ error: "Invalid distributionStatus" });
    }
    if (body.distributionPath !== undefined && body.distributionPath !== "" && body.distributionPath !== null) {
      if (body.distributionPath !== "independent" && body.distributionPath !== "keedohub_assisted") {
        return res.status(400).json({ error: "Invalid distributionPath" });
      }
    }
    const preSaveCheck = validateAssetUrlField(body.preSaveUrl, "preSaveUrl");
    if (!preSaveCheck.ok) return res.status(400).json({ error: preSaveCheck.error });
    const smartLinkCheck = validateAssetUrlField(body.smartLinkUrl, "smartLinkUrl");
    if (!smartLinkCheck.ok) return res.status(400).json({ error: smartLinkCheck.error });

    const sanitizedDspLinks: Record<string, string> = {};
    if (body.dspLinks !== undefined) {
      if (!body.dspLinks || typeof body.dspLinks !== "object" || Array.isArray(body.dspLinks)) {
        return res.status(400).json({ error: "dspLinks must be an object" });
      }
      for (const dspKey of ["spotify", "appleMusic", "youtube", "audiomack", "boomplay", "deezer", "tidal", "distributorUrl"]) {
        const rawVal = body.dspLinks[dspKey];
        if (rawVal === undefined) continue;
        const trimmed = typeof rawVal === "string" ? rawVal.trim() : "";
        if (trimmed) {
          const chk = validateAssetUrlField(trimmed, `dspLinks.${dspKey}`);
          if (!chk.ok) return res.status(400).json({ error: chk.error });
          sanitizedDspLinks[dspKey] = trimmed;
        } else {
          sanitizedDspLinks[dspKey] = "";
        }
      }
    }

    if (body.distributionStatus === "live") {
      const mergedCheck = {
        ...targetRelease,
        ...(body.smartLinkUrl !== undefined ? { smartLinkUrl: smartLinkCheck.value || "" } : {}),
        dspLinks: { ...(targetRelease.dspLinks || {}), ...(body.dspLinks !== undefined ? sanitizedDspLinks : {}) },
      };
      if (!resolveCanonicalReleaseLinks(mergedCheck).hasMainReleaseLink) {
        return res.status(400).json({
          error: "A valid Main Release Link is required before marking this release publicly live.",
          code: "MAIN_RELEASE_LINK_REQUIRED",
        });
      }
    }

    const updated = db.updateRelease(releaseId, workspaceId, {
      ...(body.distributionStatus !== undefined ? { distributionStatus: body.distributionStatus } : {}),
      ...(body.distributionPath !== undefined ? { distributionPath: body.distributionPath || undefined } : {}),
      ...(body.distributionNotes !== undefined ? { distributionNotes: sanitizePlainText(String(body.distributionNotes || "")).slice(0, 600) } : {}),
      ...(body.distributionRequestId !== undefined ? { distributionRequestId: sanitizePlainText(String(body.distributionRequestId || "")).slice(0, 80) || undefined } : {}),
      ...(body.preSaveUrl !== undefined ? { preSaveUrl: preSaveCheck.value || "" } : {}),
      ...(body.smartLinkUrl !== undefined ? { smartLinkUrl: smartLinkCheck.value || "" } : {}),
      ...(body.dspLinks !== undefined ? { dspLinks: sanitizedDspLinks } : {}),
      distributionVerifiedAt: new Date().toISOString(),
      distributionVerifiedBy: req.user!.fullName || req.user!.email || "KeedoHub Admin",
    });

    try {
      syncPublishedReleaseCultureAnnouncement(db, updated);
    } catch {
      // Non-blocking culture announcement sync
    }

    db.createAdminAuditLog({
      adminUserId: req.user!.id,
      adminEmail: req.user!.email,
      adminName: req.user!.fullName,
      adminRole: req.user!.systemRole || "admin",
      action: "RELEASE_DISTRIBUTION_VERIFIED",
      targetType: "release",
      targetId: releaseId,
      targetName: updated.title,
      details: {
        workspaceId,
        distributionStatus: updated.distributionStatus,
        dspKeys: Object.keys(updated.dspLinks || {}).filter((k) => Boolean((updated.dspLinks as any)?.[k])),
      },
      ipAddress: req.ip || "127.0.0.1",
      result: "success",
    });

    try {
      await db.flushPersistence();
    } catch {
      return res.status(503).json({ error: "Persistence write failed", code: "PERSISTENCE_WRITE_FAILED" });
    }
    return res.json({ success: true, release: updated });
  }
);

apiRouter.post(
  "/workspaces/:workspaceId/audio/:assetId/access-token",
  requireAuth,
  requireWorkspaceAccess,
  requireWorkspaceIdentity("artist"),
  async (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId, assetId } = req.params;
    const asset = db.getInternalAssetById(assetId, workspaceId);
    if (!asset || !asset.storageKey || asset.category !== "audio") {
      return res.status(404).json({ error: "Private master audio asset not found" });
    }
    const exists = await privateAudioExists(asset.storageKey);
    if (!exists) {
      return res.status(404).json({ error: "Private audio file unavailable" });
    }
    let minted: ReturnType<typeof mintAudioAccessToken>;
    try {
      minted = mintAudioAccessToken({
        assetId: asset.id,
        workspaceId,
        userId: req.user!.id,
        ttlSeconds: 600,
      });
    } catch (err) {
      if (err instanceof AudioSigningConfigurationError) {
        return res.status(503).json({
          error: "Private audio streaming is unavailable: durable signing secret is not configured in production.",
          code: "AUDIO_SIGNING_NOT_CONFIGURED",
        });
      }
      throw err;
    }
    res.json({
      streamUrl: `/api/audio/stream/${encodeURIComponent(asset.id)}?token=${encodeURIComponent(minted.token)}`,
      expiresAt: minted.expiresAt,
      mimeType: asset.mimeType,
      fileName: asset.name,
      size: asset.size,
    });
  }
);

apiRouter.get("/audio/stream/:assetId", async (req: Request, res: Response) => {
  const { assetId } = req.params;
  const token = typeof req.query.token === "string" ? req.query.token : "";
  let verified: ReturnType<typeof verifyAudioAccessToken>;
  try {
    verified = verifyAudioAccessToken(token, assetId);
  } catch (err) {
    if (err instanceof AudioSigningConfigurationError) {
      return res.status(503).json({
        error: "Private audio streaming is unavailable: durable signing secret is not configured in production.",
        code: "AUDIO_SIGNING_NOT_CONFIGURED",
      });
    }
    throw err;
  }
  if (verified.ok === false) {
    return res.status(403).json({ error: verified.reason });
  }
  const user = db.getUserById(verified.userId);
  if (!user || user.status === "suspended") {
    return res.status(403).json({ error: "Forbidden: User account is not authorized for audio playback" });
  }
  const ws = db.getWorkspaceById(verified.workspaceId);
  if (!ws || ws.identityType !== "artist") {
    return res.status(403).json({ error: "Private audio streaming is restricted to Artist workspaces" });
  }
  if (ws.status === "suspended" && !isPrivilegedSystemRole(user.systemRole)) {
    return res.status(403).json({ error: "Forbidden: Workspace is suspended" });
  }
  const hasWorkspaceAccess =
    user.systemRole === "super_admin" ||
    user.systemRole === "admin" ||
    ws.ownerId === user.id ||
    db.getWorkspacesForUser(user.id).some((w) => w.id === ws.id);
  if (!hasWorkspaceAccess) {
    return res.status(403).json({ error: "Forbidden: User no longer has access to this workspace" });
  }
  const asset = db.getInternalAssetById(assetId, verified.workspaceId);
  if (!asset || !asset.storageKey || asset.category !== "audio") {
    return res.status(404).json({ error: "Audio asset not found" });
  }
  return streamPrivateAudioWithRange(req, res, {
    storageKey: asset.storageKey,
    mimeType: asset.mimeType,
    fileName: asset.name,
    knownSizeBytes: asset.size,
    preferPresignedRedirect: req.query.redirect === "1",
    redirectExpiresInSeconds: 60,
  });
});

apiRouter.post("/workspaces/:workspaceId/releases/:releaseId/reschedule", requireAuth, requireWorkspaceAccess, requireWorkspaceIdentity("artist"), async (req: AuthenticatedRequest, res: Response) => {
  if (!canEditWorkspaceContent(req.user!, req.params.workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Insufficient permissions to reschedule release" });
  }
  const { workspaceId, releaseId } = req.params;
  const { releaseDate } = req.body || {};
  if (!releaseDate) {
    return res.status(400).json({ error: "releaseDate is required" });
  }
  const release = db.getReleases(workspaceId).find((r) => r.id === releaseId);
  if (!release) return res.status(404).json({ error: "Release not found" });
  if (release.status === "cancelled") {
    return res.status(409).json({ error: "Cannot reschedule a cancelled release" });
  }

  try {
    const updated = db.updateRelease(releaseId, workspaceId, { releaseDate });
    await db.flushPersistence();
    res.json({
      release: {
        ...updated,
        campaignPackage: projectReleaseCampaignPackage(updated, req.user?.id),
      },
    });
  } catch (err: any) {
    res.status(400).json({ error: err.message || "Failed to reschedule release" });
  }
});

// --- Artist 30-Day Release Campaign Kit Routes ---
function signCampaignMediaUrl(
  rawUrl: unknown,
  workspaceId: string,
  releaseId: string,
  userId?: string,
  options?: { adminView?: boolean; watermarked?: boolean }
): string | undefined {
  if (typeof rawUrl !== "string" || !rawUrl.trim()) return undefined;
  const clean = rawUrl.trim();
  if (!clean.startsWith("/uploads/covers/")) return clean;
  const basePath = clean.split("?")[0];
  const fileName = basePath.slice("/uploads/covers/".length);
  if (!fileName) return undefined;
  const isWm = !options?.adminView && Boolean(options?.watermarked);
  try {
    const { token } = mintCampaignMediaToken({
      fileName,
      workspaceId,
      releaseId,
      userId,
      adminView: options?.adminView,
      watermarked: isWm,
      ttlSeconds: 3600,
    });
    return `${basePath}?token=${encodeURIComponent(token)}${isWm ? "&wm=1" : ""}`;
  } catch {
    return basePath;
  }
}

function signReleaseCoverUrlForViewer(
  release: {
    id: string;
    workspaceId: string;
    coverUrl?: string;
    status?: string;
    publicEnabled?: boolean;
    archived?: boolean;
    coverStatus?: string;
  },
  userId?: string,
  options?: { adminView?: boolean; restrictNonAdmin?: boolean }
): string | undefined {
  const raw = typeof release.coverUrl === "string" ? release.coverUrl.trim() : "";
  if (!raw) return undefined;
  if (!raw.startsWith("/uploads/covers/")) return raw;
  const ws = db.getWorkspaceById(release.workspaceId);
  if (isReleaseCoverPubliclyEligible(release, ws)) {
    return raw.split("?")[0];
  }
  if (options?.restrictNonAdmin && !options?.adminView) {
    return undefined;
  }
  return signCampaignMediaUrl(raw, release.workspaceId, release.id, userId, {
    adminView: options?.adminView,
  });
}

function signCampaignPackageMediaUrls(
  pkg: any,
  workspaceId: string,
  releaseId: string,
  userId?: string,
  options?: { adminView?: boolean }
) {
  if (!pkg) return pkg;
  return {
    ...pkg,
    deliverables: Array.isArray(pkg.deliverables)
      ? pkg.deliverables.map((d: any) => ({
          ...d,
          visualPreviewUrl: signCampaignMediaUrl(d.visualPreviewUrl, workspaceId, releaseId, userId, options),
          videoPreviewUrl: signCampaignMediaUrl(d.videoPreviewUrl, workspaceId, releaseId, userId, options),
          variants: Array.isArray(d.variants)
            ? d.variants.map((v: any) => ({
                ...v,
                previewUrl: signCampaignMediaUrl(v.previewUrl, workspaceId, releaseId, userId, options),
                url: signCampaignMediaUrl(v.url, workspaceId, releaseId, userId, options),
              }))
            : d.variants,
        }))
      : pkg.deliverables,
    promoPack: pkg.promoPack
      ? {
          ...pkg.promoPack,
          contactSheetUrl: signCampaignMediaUrl(
            pkg.promoPack.contactSheetUrl,
            workspaceId,
            releaseId,
            userId,
            options
          ),
          posts: Array.isArray(pkg.promoPack.posts)
            ? pkg.promoPack.posts.map((p: any) => ({
                ...p,
                visualPreviewUrl: signCampaignMediaUrl(p.visualPreviewUrl, workspaceId, releaseId, userId, options),
                videoPreviewUrl: signCampaignMediaUrl(p.videoPreviewUrl, workspaceId, releaseId, userId, options),
              }))
            : pkg.promoPack.posts,
        }
      : pkg.promoPack,
  };
}

function projectCampaignPackageForAccess(
  pkg: any,
  params: {
    unlocked: boolean;
    workspaceId: string;
    releaseId: string;
    userId?: string;
  }
) {
  if (!pkg) return pkg;
  const { unlocked, workspaceId, releaseId, userId } = params;
  if (!unlocked) {
    return {
      ...pkg,
      locked: true,
      deliverables: Array.isArray(pkg.deliverables)
        ? pkg.deliverables.map((d: any) => ({
            key: d.key,
            title: d.title,
            stage: d.stage,
            channel: d.channel,
            format: d.format,
            aspectRatio: d.aspectRatio,
            approvalStatus: d.approvalStatus,
            summary: d.summary || d.headline || d.purpose || d.copy?.headline || "",
            captionExcerpt: (() => {
              const rawCap = typeof d.caption === "string" ? d.caption : d.copy?.caption;
              return typeof rawCap === "string"
                ? `${rawCap.slice(0, 90)}${rawCap.length > 90 ? "…" : ""}`
                : undefined;
            })(),
            locked: true,
            previewOnly: true,
          }))
        : [],
      promoPack: pkg.promoPack
        ? {
            version: pkg.promoPack.version,
            status: pkg.promoPack.status,
            locked: true,
            postCount: Array.isArray(pkg.promoPack.posts) ? pkg.promoPack.posts.length : 0,
            posts: Array.isArray(pkg.promoPack.posts)
              ? pkg.promoPack.posts.map((p: any) => ({
                  key: p.key,
                  id: p.id,
                  index: p.index,
                  title: p.title,
                  slotLabel: p.slotLabel,
                  format: p.format,
                  approvalStatus: p.approvalStatus,
                  locked: true,
                  previewOnly: true,
                }))
              : [],
          }
        : undefined,
    };
  }

  return {
    ...signCampaignPackageMediaUrls(pkg, workspaceId, releaseId, userId),
    locked: false,
  };
}

function projectReleaseCampaignPackage(release: any, userId?: string) {
  if (!release?.campaignPackage) return release?.campaignPackage;
  const sanitized = sanitizeCampaignPackageForArtist(release.campaignPackage);
  const access = evaluateReleaseCampaignAccess({ workspaceId: release.workspaceId, release });
  const baseForProjection =
    access.unlocked &&
    sanitized &&
    (!Array.isArray(sanitized.deliverables) || sanitized.deliverables.length === 0) &&
    Array.isArray((release.campaignPackage as any)?.deliverables) &&
    (release.campaignPackage as any).deliverables.length > 0
      ? attachSequentialProgressionToPackage({
          ...sanitized,
          deliverables: (release.campaignPackage as any).deliverables,
        })
      : sanitized;
  return projectCampaignPackageForAccess(baseForProjection, {
    unlocked: access.unlocked,
    workspaceId: release.workspaceId,
    releaseId: release.id,
    userId,
  });
}

const SERVER_LINK_DEPENDENT_DELIVERABLES = [
  "presave_smartlink_hero",
  "pre_save_24h_reminder",
  "release_date_announcement",
  "out_now_hero_poster",
  "dsp_curator_pitch_pack",
  "streaming_canvas_banners",
  "dsp_vector_banner",
  "presave_schematic",
] as const;

function evaluateReleaseCampaignPrerequisitesServer(release: any) {
  const coverDone = Boolean(
    (typeof release?.coverUrl === "string" && release.coverUrl.trim().length > 0) ||
      release?.coverAssetId ||
      release?.coverStatus === "approved" ||
      release?.coverStatus === "delivered"
  );
  const audioDone = Boolean(
    (Array.isArray(release?.tracks) && release.tracks.length > 0) ||
      release?.masterAudioAssetId ||
      release?.audioAssetId ||
      (typeof release?.audioUrl === "string" && release.audioUrl.trim().length > 0)
  );
  const storyText = String(
    release?.songStory || release?.narrative || release?.description || ""
  ).trim();
  const storyDone = storyText.length >= 10;
  const linksDone = Boolean(
    (typeof release?.preSaveUrl === "string" && release.preSaveUrl.trim().length > 0) ||
      (typeof release?.preSaveLink === "string" && release.preSaveLink.trim().length > 0) ||
      (typeof release?.smartLinkUrl === "string" && release.smartLinkUrl.trim().length > 0) ||
      (typeof release?.streamingLink === "string" && release.streamingLink.trim().length > 0) ||
      Object.values(release?.dspLinks || {}).some(
        (v) => typeof v === "string" && v.trim().length > 0
      ) ||
      Object.values(release?.smartLinks || {}).some(
        (v) => typeof v === "string" && v.trim().length > 0
      )
  );

  const coreMissingFields: string[] = [];
  const coreMissingLabels: string[] = [];
  if (!coverDone) {
    coreMissingFields.push("cover_artwork");
    coreMissingLabels.push("Cover Artwork");
  }
  if (!audioDone) {
    coreMissingFields.push("master_audio");
    coreMissingLabels.push("Master Audio");
  }
  if (!storyDone) {
    coreMissingFields.push("story_narrative");
    coreMissingLabels.push("Release Story");
  }

  const missingFields = [...coreMissingFields];
  const missingLabels = [...coreMissingLabels];
  if (!linksDone) {
    missingFields.push("release_links");
    missingLabels.push("Pre-Save / Streaming Link");
  }
  const coreReady = coreMissingFields.length === 0;
  const ready = missingFields.length === 0;
  return {
    ready,
    coreReady,
    canPrepareCampaign: coreReady,
    coverDone,
    audioDone,
    storyDone,
    linksDone,
    step1Ready: coverDone && audioDone,
    step2Ready: storyDone && linksDone,
    missingFields,
    missingLabels,
    coreMissingFields,
    coreMissingLabels,
    linkDependentDeliverables: [...SERVER_LINK_DEPENDENT_DELIVERABLES],
    summaryText: ready
      ? "All required release info complete."
      : coreReady
      ? "Cover, Master Audio, and Release Story complete. Add a Pre-Save / Streaming URL before posting link-dependent deliverables."
      : `Complete ${coreMissingLabels.join(", ")} before campaign production begins.`,
  };
}

apiRouter.get(
  "/workspaces/:workspaceId/releases/:releaseId/campaign-kit",
  requireAuth,
  requireWorkspaceAccess,
  requireWorkspaceIdentity("artist"),
  (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId, releaseId } = req.params;
    const release = db.getReleases(workspaceId, { includeArchived: true }).find((r) => r.id === releaseId);
    if (!release) return res.status(404).json({ error: "Release not found" });
    const prerequisites = evaluateReleaseCampaignPrerequisitesServer(release);
    const sanitized = sanitizeCampaignPackageForArtist(release.campaignPackage);
    const access = evaluateReleaseCampaignAccess({ workspaceId, release });
    const isDemo = Boolean(
      workspaceId.startsWith("ws_demo_") || req.user?.email?.toLowerCase().endsWith("@keedohub.demo")
    );
    const activationCatalog = buildReleaseActivationCatalog(
      db.getPlatformSettings()?.releaseActivationPricing
    );
    const trackCount = Array.isArray((release as any).tracks) ? (release as any).tracks.length : 1;
    const inferredPackageKey = inferReleaseActivationTier({
      releaseType: release.releaseType,
      tracks: Array.isArray((release as any).tracks) ? (release as any).tracks : undefined,
      trackCount,
    });
    const baseForProjection =
      access.unlocked &&
      sanitized &&
      (!Array.isArray(sanitized.deliverables) || sanitized.deliverables.length === 0) &&
      Array.isArray((release.campaignPackage as any)?.deliverables) &&
      (release.campaignPackage as any).deliverables.length > 0
        ? attachSequentialProgressionToPackage({
            ...sanitized,
            deliverables: (release.campaignPackage as any).deliverables,
          })
        : sanitized;
    const projected = projectCampaignPackageForAccess(baseForProjection, {
      unlocked: access.unlocked,
      workspaceId,
      releaseId,
      userId: req.user?.id,
    });
    const expectedSuiteMeta = sanitized
      ? getCampaignTemplateSuiteMeta(sanitized.templateSuiteId)
      : getCampaignTemplateSuiteMeta("classic_rollout");
    const needsVisualUpgrade = Boolean(
      access.unlocked && sanitized && sanitized.templateLibraryVersion !== expectedSuiteMeta.version
    );
    return res.json({
      success: true,
      templateLibraryVersion: expectedSuiteMeta.version,
      needsVisualUpgrade,
      isActivated: access.unlocked,
      activationAccess: access,
      activation: (release as any).campaignActivation || null,
      activationCatalog,
      inferredPackageKey,
      isDemo,
      prerequisites,
      distributionNote: "DSP distribution is separate and not included in release activation.",
      campaignPackage: projected,
    });
  }
);

apiRouter.post(
  "/workspaces/:workspaceId/releases/:releaseId/request-campaign-kit",
  requireAuth,
  requireWorkspaceAccess,
  requireWorkspaceIdentity("artist"),
  async (req: AuthenticatedRequest, res: Response) => {
    if (!canEditWorkspaceContent(req.user!, req.params.workspaceId)) {
      return res.status(403).json({ error: "Forbidden: Insufficient permissions to request campaign kit" });
    }
    const { workspaceId, releaseId } = req.params;
    const release = db.getReleases(workspaceId).find((r) => r.id === releaseId);
    if (!release) return res.status(404).json({ error: "Release not found" });

    const prerequisites = evaluateReleaseCampaignPrerequisitesServer(release);
    if (req.body?.requireComplete === true && !prerequisites.coreReady) {
      return res.status(409).json({
        code: "RELEASE_PREREQUISITES_INCOMPLETE",
        error: prerequisites.summaryText,
        prerequisites,
      });
    }

    try {
      const forceRegenerate = Boolean(req.body?.forceRegenerate);
      const remixSeed =
        typeof req.body?.remixSeed === "number" && Number.isFinite(req.body.remixSeed)
          ? Math.trunc(req.body.remixSeed)
          : undefined;
      const ps = db.getPlatformSettings();
      const baseAutoApprove =
        typeof ps?.productionConfig?.autoApproveSelfServeCampaigns === "boolean"
          ? ps.productionConfig.autoApproveSelfServeCampaigns
          : false;
      // Cover + Audio + Story allow preparing campaign assets; link-dependent posts remain flagged until DSP/Pre-Save link is saved
      const autoApprove = prerequisites.coreReady ? baseAutoApprove : false;

      const result = await assembleReleaseCampaignPackage({
        releaseId,
        forceRegenerate,
        remixSeed,
        autoApprove,
        actor: {
          id: req.user!.id,
          name: req.user!.fullName || req.user!.email || "Artist",
          role: "artist",
        },
      });
      await db.flushPersistence();
      const updatedRel = db.getReleases(workspaceId, { includeArchived: true }).find((r) => r.id === releaseId) || release;
      return res.json({
        success: true,
        reused: result.reused,
        prerequisites,
        campaignPackage: projectReleaseCampaignPackage(
          { ...updatedRel, campaignPackage: result.campaignPackage },
          req.user?.id
        ),
      });
    } catch (err: any) {
      return res.status(err?.statusCode || 500).json({
        error: err?.message || "Failed to assemble release campaign kit",
      });
    }
  }
);

apiRouter.post(
  "/workspaces/:workspaceId/releases/:releaseId/campaign-kit/:deliverableKey/progress",
  requireAuth,
  requireWorkspaceAccess,
  requireWorkspaceIdentity("artist"),
  async (req: AuthenticatedRequest, res: Response) => {
    if (!canEditWorkspaceContent(req.user!, req.params.workspaceId)) {
      return res.status(403).json({ error: "Forbidden: Insufficient permissions to update campaign progress" });
    }
    const { workspaceId, releaseId, deliverableKey } = req.params;
    const { artistStatus, artistNote } = req.body || {};
    const validStatuses = new Set(["not_started", "in_progress", "posted"]);
    if (!validStatuses.has(artistStatus)) {
      return res.status(400).json({ error: "Invalid artistStatus; expected not_started, in_progress, or posted" });
    }
    const release = db.getReleases(workspaceId, { includeArchived: true }).find((r) => r.id === releaseId);
    if (!release) {
      return res.status(404).json({ error: "Release not found" });
    }
    const access = evaluateReleaseCampaignAccess({ workspaceId, release });
    if (!access.unlocked) {
      return res.status(402).json({
        error:
          access.reason === "refunded"
            ? "Campaign activation was refunded. Reactivate this release to track or post campaign steps."
            : access.reason === "revoked"
            ? "Campaign access has been revoked by an administrator."
            : "Activate this release campaign before posting or tracking campaign execution.",
        code: "RELEASE_ACTIVATION_REQUIRED",
        activationAccess: access,
      });
    }
    try {
      const updated = updateArtistDeliverableProgress({
        workspaceId,
        releaseId,
        deliverableKey,
        artistStatus,
        artistNote: typeof artistNote === "string" ? artistNote : undefined,
        allowActivatedExecution: false,
      });
      await db.flushPersistence();
      const updatedRel = db.getReleases(workspaceId, { includeArchived: true }).find((r) => r.id === releaseId);
      return res.json({
        success: true,
        campaignPackage: updatedRel
          ? projectReleaseCampaignPackage(updatedRel, req.user?.id)
          : updated,
      });
    } catch (err: any) {
      return res.status(err?.statusCode || 400).json({
        error: err?.message || "Failed to update campaign progress",
        ...(err?.code ? { code: err.code } : {}),
        ...(err?.prerequisiteDeliverableKey ? { prerequisiteDeliverableKey: err.prerequisiteDeliverableKey } : {}),
        ...(err?.prerequisiteDeliverableTitle ? { prerequisiteDeliverableTitle: err.prerequisiteDeliverableTitle } : {}),
        ...(err?.nextPostEligibleDate ? { nextPostEligibleDate: err.nextPostEligibleDate } : {}),
        ...(typeof err?.dailyLimit === "number" ? { dailyLimit: err.dailyLimit } : {}),
        ...(typeof err?.postedTodayCount === "number" ? { postedTodayCount: err.postedTodayCount } : {}),
      });
    }
  }
);

function parseCampaignOverridesFromQuery(query: Record<string, any>): CampaignVariantRenderOverrides {
  const themeRaw = typeof query.themeMode === "string" ? query.themeMode.trim().toLowerCase() : "";
  const themeMode =
    themeRaw === "dna" || themeRaw === "obsidian" || themeRaw === "ivory"
      ? themeRaw
      : undefined;
  const safeHex = (val: unknown) =>
    typeof val === "string" && /^#[0-9a-fA-F]{6}$/.test(val.trim())
      ? val.trim().toUpperCase()
      : undefined;
  const safeStr = (val: unknown, max: number) =>
    typeof val === "string" && val.trim().length > 0 ? val.trim().slice(0, max) : undefined;
  return {
    themeMode,
    accentColor: safeHex(query.accentColor),
    primaryColor: safeHex(query.primaryColor),
    headline: safeStr(query.headline, 96),
    releaseDate: safeStr(query.releaseDate, 32),
    cta: safeStr(query.cta, 36),
  };
}

apiRouter.get(
  "/workspaces/:workspaceId/releases/:releaseId/campaign-kit/export-zip",
  requireAuth,
  requireWorkspaceAccess,
  requireWorkspaceIdentity("artist"),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { workspaceId, releaseId } = req.params;
      const release = db.getReleases(workspaceId, { includeArchived: true }).find((r) => r.id === releaseId);
      if (!release || !release.campaignPackage) {
        return res.status(404).json({ error: "Delivered campaign kit not found" });
      }
      const access = evaluateReleaseCampaignAccess({ workspaceId, release });
      if (!access.unlocked) {
        return res.status(402).json({
          error:
            access.reason === "refunded"
              ? "Campaign activation was refunded. Reactivate this release to download campaign kit files."
              : "Activate this release campaign to download the full campaign kit ZIP archive.",
          code: "RELEASE_ACTIVATION_REQUIRED",
          activationAccess: access,
        });
      }
      const pkg = release.campaignPackage as any;
      const allDeliverables: any[] = Array.isArray(pkg.deliverables) ? pkg.deliverables : [];
      const approvedDeliverables =
        pkg.status === "delivered" || access.unlocked
          ? allDeliverables
          : allDeliverables.filter((d) => d.approvalStatus === "approved");
      if (approvedDeliverables.length === 0) {
        return res.status(409).json({
          error: "Campaign kit ZIP export becomes available after Founder approval and delivery.",
        });
      }

      // Enforce sequential progression + daily pace gate: export only currently active or posted deliverables (exclude prep-locked).
      const progression = computeSequentialDeliverableProgression(approvedDeliverables);
      const unlockedDeliverables = approvedDeliverables.filter((d) => {
        const meta = progression.byKey.get(d.key);
        return Boolean(meta?.sequenceUnlocked) && !(meta?.dailyPaceLocked && d.artistStatus !== "posted");
      });

      const stageFilter = typeof req.query.stage === "string" ? req.query.stage.trim().toLowerCase() : "all";
      const matchesStageFilter = (d: any) => {
        if (!stageFilter || stageFilter === "all") return true;
        const st = String(d.stage || "").toLowerCase();
        if (stageFilter === "pre_release") return st.includes("pre") || st.includes("foundation");
        if (stageFilter === "launch") return st.includes("launch") || st.includes("release_day");
        if (stageFilter === "post_release") return st.includes("post");
        if (stageFilter === "streaming_motion") {
          const k = String(d.key || "").toLowerCase();
          return (
            k === "spotify_canvas_vertical_loop" ||
            k === "apple_music_motion_artwork" ||
            k === "visualizer_short_loop" ||
            k === "streaming_canvas_banners" ||
            k === "youtube_visualizer_thumb" ||
            k === "vb_spotify_canvas_hud" ||
            k === "vb_apple_spatial_vector" ||
            k === "vb_visualizer_oscilloscope" ||
            k === "vb_tiktok_kinetic_loop" ||
            k === "vb_youtube_waveform_banner"
          );
        }
        return true;
      };
      const filtered = unlockedDeliverables.filter(matchesStageFilter);
      if (filtered.length === 0) {
        const hasDailyLockedInStage = approvedDeliverables.some((d) => {
          const meta = progression.byKey.get(d.key);
          return Boolean(meta?.sequenceUnlocked && meta?.dailyPaceLocked) && matchesStageFilter(d);
        });
        if (hasDailyLockedInStage) {
          return res.status(409).json({
            error: `Daily campaign pace reached (1 post per day). Clean asset exports for this stage unlock on ${progression.summary.nextPostEligibleDate || "tomorrow"}.`,
            code: "DAILY_POST_LIMIT_REACHED",
            nextPostEligibleDate: progression.summary.nextPostEligibleDate,
          });
        }
        const prereq = progression.summary.currentDeliverableTitle;
        return res.status(409).json({
          error: prereq
            ? `No unlocked deliverables in this stage yet. Complete and mark "${prereq}" as posted to unlock the next step.`
            : "No campaign deliverables match the selected stage.",
          code: "SEQUENTIAL_UNLOCK_LOCKED",
          prerequisiteDeliverableKey: progression.summary.currentDeliverableKey,
          prerequisiteDeliverableTitle: prereq,
        });
      }

      const variantRatio =
        typeof req.query.variantRatio === "string" ? req.query.variantRatio.trim() : undefined;
      const includeAllFormats =
        req.query.includeAllFormats === "1" || req.query.includeAllFormats === "true";
      const overrides = parseCampaignOverridesFromQuery(req.query as Record<string, any>);

      const zipResult = await buildCampaignZipBuffer({
        release,
        deliverables: filtered,
        stageLabel: stageFilter === "all" ? "full_kit" : stageFilter,
        variantRatio,
        includeAllFormats,
        overrides,
      });

      res.setHeader("Content-Type", "application/zip");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Content-Disposition", `attachment; filename="${zipResult.filename}"`);
      return res.send(zipResult.buffer);
    } catch (err: any) {
      return res.status(err?.statusCode || 500).json({
        error: err?.message || "Failed to generate campaign kit ZIP archive",
      });
    }
  }
);

apiRouter.get(
  "/workspaces/:workspaceId/releases/:releaseId/campaign-kit/:deliverableKey/export",
  requireAuth,
  requireWorkspaceAccess,
  requireWorkspaceIdentity("artist"),
  async (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId, releaseId, deliverableKey } = req.params;
    const format = String(req.query.format || "txt").toLowerCase();
    const variantId = typeof req.query.variantId === "string" ? req.query.variantId.trim() : undefined;
    const release = db.getReleases(workspaceId, { includeArchived: true }).find((r) => r.id === releaseId);
    if (!release || !release.campaignPackage) {
      return res.status(404).json({ error: "Delivered campaign kit not found" });
    }
    const access = evaluateReleaseCampaignAccess({ workspaceId, release });
    if (!access.unlocked) {
      return res.status(402).json({
        error:
          access.reason === "refunded"
            ? "Campaign activation was refunded. Reactivate this release to download deliverable assets."
            : access.reason === "revoked"
            ? "Campaign access has been revoked by an administrator."
            : "Activate this release campaign to download full-resolution deliverable assets.",
        code: "RELEASE_ACTIVATION_REQUIRED",
        activationAccess: access,
      });
    }
    const pkg = release.campaignPackage as any;
    const deliverable = (pkg.deliverables || []).find((d: any) => d.key === deliverableKey);
    if (!deliverable) return res.status(404).json({ error: "Deliverable not found" });
    if (
      pkg.status !== "delivered" &&
      deliverable.approvalStatus !== "approved" &&
      access.reason !== "active_activation" &&
      access.reason !== "admin_granted" &&
      access.reason !== "demo_sandbox"
    ) {
      return res.status(409).json({ error: "Campaign kit deliverables become downloadable after Founder approval and delivery." });
    }

    // Enforce sequential campaign progression before exporting locked future deliverables.
    const eligibleForSequence =
      pkg.status === "delivered" || access.unlocked
        ? Array.isArray(pkg.deliverables) ? pkg.deliverables : []
        : (Array.isArray(pkg.deliverables) ? pkg.deliverables : []).filter((d: any) => d.approvalStatus === "approved");
    const seqProgression = computeSequentialDeliverableProgression(eligibleForSequence);
    const seqMeta = seqProgression.byKey.get(deliverableKey);
    if (seqMeta && !seqMeta.sequenceUnlocked) {
      const prereqTitle = seqMeta.prerequisiteDeliverableTitle || "the previous campaign step";
      return res.status(409).json({
        error: `Complete and mark "${prereqTitle}" as posted before exporting "${deliverable.title}".`,
        code: "SEQUENTIAL_UNLOCK_LOCKED",
        prerequisiteDeliverableKey: seqMeta.prerequisiteDeliverableKey,
        prerequisiteDeliverableTitle: seqMeta.prerequisiteDeliverableTitle,
      });
    }

    const isPrepDailyLocked = Boolean(
      seqMeta && seqMeta.dailyPaceLocked && deliverable.artistStatus !== "posted"
    );
    const isPreviewPngRequest =
      format === "png" && (req.query.preview === "1" || req.query.preview === "true");
    if (isPrepDailyLocked && ((format === "png" && !isPreviewPngRequest) || format === "mp4")) {
      const nextDate = seqMeta?.nextPostEligibleDate || "tomorrow";
      return res.status(409).json({
        error: `"${deliverable.title}" is in Ready to Prep mode. Clean downloads and sharing unlock on ${nextDate}.`,
        code: "DAILY_POST_LIMIT_REACHED",
        nextPostEligibleDate: seqMeta?.nextPostEligibleDate || null,
      });
    }

    const safeFilePrefix = `${release.id}_${deliverable.key}`.replace(/[^a-zA-Z0-9_-]/g, "_");
    if (format === "mp4") {
      if (deliverable.videoStatus !== "rendered_mp4" || !deliverable.videoPreviewUrl) {
        return res.status(409).json({
          error: "MP4 video export is unavailable because this item is storyboard-only until cleared master audio and cover artwork are rendered.",
        });
      }
      const mp4FileName = String(deliverable.videoPreviewUrl).replace(/^\/uploads\/covers\//, "");
      const streamed = await streamCampaignMediaFromStorage(req, res, mp4FileName, {
        contentType: "video/mp4",
        cacheControl: "private, no-store",
        disposition: `attachment; filename="${safeFilePrefix}.mp4"`,
        preferPresignedRedirect: req.query.redirect === "1",
        redirectExpiresInSeconds: 60,
      });
      if (streamed) return;
      const hydratedPath = await hydrateCampaignMediaIfMissing(mp4FileName);
      const diskPath = hydratedPath || resolveStoredCoverPath(mp4FileName);
      if (!diskPath || !fs.existsSync(diskPath)) {
        return res.status(404).json({ error: "Rendered MP4 file could not be found in storage." });
      }
      res.setHeader("Content-Type", "video/mp4");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Content-Disposition", `attachment; filename="${safeFilePrefix}.mp4"`);
      return res.sendFile(diskPath);
    }
    if (format === "png") {
      const overrides = parseCampaignOverridesFromQuery(req.query as Record<string, any>);
      const variantPng = await renderCampaignVariantPngBufferAsync({
        release,
        deliverable,
        variantId,
        overrides,
      });
      const pngBuffer = isPrepDailyLocked
        ? await applyPrepWatermarkToPngBuffer(variantPng.buffer, {
            unlockDate: seqMeta?.nextPostEligibleDate || null,
          })
        : variantPng.buffer;
      res.setHeader("Content-Type", "image/png");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Cache-Control", isPrepDailyLocked ? "private, no-store" : "private, max-age=3600");
      res.setHeader(
        "Content-Disposition",
        isPreviewPngRequest
          ? `inline; filename="${safeFilePrefix}_${variantPng.variantLabel}_preview.png"`
          : `attachment; filename="${safeFilePrefix}_${variantPng.variantLabel}.png"`
      );
      return res.send(pngBuffer);
    }

    if (format === "json") {
      const sanitized = sanitizeCampaignPackageForArtist(pkg)?.deliverables?.find((d: any) => d.key === deliverableKey);
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${safeFilePrefix}_brief.json"`
      );
      return res.send(JSON.stringify(sanitized, null, 2));
    }

    if (format === "pdf") {
      const overrides = parseCampaignOverridesFromQuery(req.query as Record<string, any>);
      const pdfBuf = buildCampaignDeliverablePdfBuffer(
        deliverable,
        pkg.releaseTitle,
        pkg.artistName,
        overrides.accentColor || pkg.contextBrief?.visualPalette?.[2]
      );
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${safeFilePrefix}_brief.pdf"`
      );
      return res.send(pdfBuf);
    }

    const txt = buildCampaignDeliverableTextExport(deliverable, pkg.releaseTitle, pkg.artistName);
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${safeFilePrefix}_brief.txt"`
    );
    return res.send(txt);
  }
);

apiRouter.post(
  "/workspaces/:workspaceId/releases/:releaseId/campaign-kit/:deliverableKey/render-motion",
  requireAuth,
  requireWorkspaceAccess,
  requireWorkspaceIdentity("artist"),
  async (req: AuthenticatedRequest, res: Response) => {
    if (!canEditWorkspaceContent(req.user!, req.params.workspaceId)) {
      return res.status(403).json({ error: "Forbidden: Insufficient permissions to render motion reels" });
    }
    const { workspaceId, releaseId, deliverableKey } = req.params;
    const targetRelease = db.getReleases(workspaceId, { includeArchived: true }).find((r) => r.id === releaseId);
    if (!targetRelease) {
      return res.status(404).json({ error: "Release not found" });
    }
    const motionAccess = evaluateReleaseCampaignAccess({ workspaceId, release: targetRelease });
    if (!motionAccess.unlocked) {
      return res.status(402).json({
        error: "Activate this release campaign to render custom Motion MP4 reels.",
        code: "RELEASE_ACTIVATION_REQUIRED",
        activationAccess: motionAccess,
      });
    }
    const body = req.body || {};

    const audioSection =
      typeof body.audioSection === "string" && VALID_AUDIO_SECTIONS.has(body.audioSection as AudioSectionPreset)
        ? (body.audioSection as AudioSectionPreset)
        : undefined;
    if (body.audioSection !== undefined && !audioSection) {
      return res.status(400).json({ error: "Invalid audioSection selection" });
    }

    const motionPreset =
      typeof body.motionPreset === "string" && VALID_MOTION_PRESETS.has(body.motionPreset as MotionPreset)
        ? (body.motionPreset as MotionPreset)
        : undefined;
    if (body.motionPreset !== undefined && !motionPreset) {
      return res.status(400).json({ error: "Invalid motionPreset selection" });
    }

    const imageCropMode =
      typeof body.imageCropMode === "string" && VALID_IMAGE_CROP_MODES.has(body.imageCropMode as ImageCropMode)
        ? (body.imageCropMode as ImageCropMode)
        : undefined;
    if (body.imageCropMode !== undefined && !imageCropMode) {
      return res.status(400).json({ error: "Invalid imageCropMode selection" });
    }

    const startSeconds =
      typeof body.startSeconds === "number" && Number.isFinite(body.startSeconds)
        ? Math.max(0, Math.min(3600, body.startSeconds))
        : undefined;
    const durationSeconds =
      typeof body.durationSeconds === "number" && Number.isFinite(body.durationSeconds)
        ? Math.max(4, Math.min(18, Math.round(body.durationSeconds)))
        : undefined;
    const showWaveform = typeof body.showWaveform === "boolean" ? body.showWaveform : undefined;
    const variantId = typeof body.variantId === "string" ? body.variantId.trim() : undefined;
    const overrides = parseCampaignOverridesFromQuery((body.overrides as Record<string, any>) || {});

    try {
      const rendered = await renderCustomCampaignDeliverableMotionAsync({
        workspaceId,
        releaseId,
        deliverableKey,
        audioSection,
        startSeconds,
        durationSeconds,
        motionPreset,
        imageCropMode,
        showWaveform,
        variantId,
        overrides,
      });
      await db.flushPersistence();
      const updatedRel = db.getReleases(workspaceId, { includeArchived: true }).find((r) => r.id === releaseId);
      return res.json({
        success: true,
        campaignPackage: updatedRel
          ? projectReleaseCampaignPackage(
              { ...updatedRel, campaignPackage: rendered.campaignPackage },
              req.user?.id
            )
          : rendered.campaignPackage,
        deliverable: rendered.deliverable
          ? {
              ...rendered.deliverable,
              visualPreviewUrl: signCampaignMediaUrl(rendered.deliverable.visualPreviewUrl, workspaceId, releaseId, req.user?.id),
              videoPreviewUrl: signCampaignMediaUrl(rendered.deliverable.videoPreviewUrl, workspaceId, releaseId, req.user?.id),
            }
          : rendered.deliverable,
      });
    } catch (err: any) {
      return res.status(err?.statusCode || 500).json({
        error: err?.message || "Failed to render campaign motion MP4",
      });
    }
  }
);

// --- Artist 10-Post Promo Pack Routes (Strict Pre-Approval Gate, Non-Blocking Individual Unlock) ---
apiRouter.put(
  "/workspaces/:workspaceId/releases/:releaseId/promo-pack/details",
  requireAuth,
  requireWorkspaceAccess,
  requireWorkspaceIdentity("artist"),
  async (req: AuthenticatedRequest, res: Response) => {
    if (!canEditWorkspaceContent(req.user!, req.params.workspaceId)) {
      return res.status(403).json({ error: "Forbidden: Insufficient permissions to update promo pack details" });
    }
    const { workspaceId, releaseId } = req.params;
    const release = db.getReleases(workspaceId, { includeArchived: true }).find((r) => r.id === releaseId);
    if (!release || !release.campaignPackage) {
      return res.status(404).json({ error: "Campaign kit not found for this release" });
    }
    const promoAccess = evaluateReleaseCampaignAccess({ workspaceId, release });
    if (!promoAccess.unlocked) {
      return res.status(402).json({
        error: "Activate this release campaign to customize or update Promo Pack details.",
        code: "RELEASE_ACTIVATION_REQUIRED",
        activationAccess: promoAccess,
      });
    }
    const pkg = release.campaignPackage as any;
    const hasApprovedPromo = Array.isArray(pkg.promoPack?.posts) && pkg.promoPack.posts.some((p: any) => p.approvalStatus === "approved");
    if (pkg.status !== "delivered" && !hasApprovedPromo) {
      return res.status(409).json({
        error: "Promo Pack customization is unlocked after Founder approval and delivery.",
      });
    }
    try {
      const updatedPkg = await updatePromoPackDetails({
        releaseId,
        details: req.body?.details || req.body || {},
        preserveApprovals: true,
        actor: {
          id: req.user!.id,
          name: req.user!.fullName || req.user!.email || "Artist",
          role: "artist",
        },
      });
      await db.flushPersistence();
      return res.json({
        success: true,
        campaignPackage: projectReleaseCampaignPackage(
          { ...release, campaignPackage: updatedPkg },
          req.user?.id
        ),
      });
    } catch (err: any) {
      return res.status(err?.statusCode || 400).json({ error: err?.message || "Failed to update promo details" });
    }
  }
);

apiRouter.get(
  "/workspaces/:workspaceId/releases/:releaseId/promo-pack/contact-sheet",
  requireAuth,
  requireWorkspaceAccess,
  requireWorkspaceIdentity("artist"),
  (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId, releaseId } = req.params;
    const release = db.getReleases(workspaceId, { includeArchived: true }).find((r) => r.id === releaseId);
    if (!release || !release.campaignPackage) {
      return res.status(404).json({ error: "Campaign kit not found" });
    }
    const access = evaluateReleaseCampaignAccess({ workspaceId, release });
    if (!access.unlocked) {
      return res.status(402).json({
        error: "Activate this release campaign to download the Promo Pack contact sheet.",
        code: "RELEASE_ACTIVATION_REQUIRED",
      });
    }
    const pkg = release.campaignPackage as any;
    const hasApprovedPromo = Array.isArray(pkg.promoPack?.posts) && pkg.promoPack.posts.some((p: any) => p.approvalStatus === "approved");
    if (
      pkg.status !== "delivered" &&
      !hasApprovedPromo &&
      access.reason !== "active_activation" &&
      access.reason !== "admin_granted" &&
      access.reason !== "demo_sandbox"
    ) {
      return res.status(409).json({ error: "Promo Pack contact sheet becomes downloadable after Founder approval and delivery." });
    }
    const buf = readPromoPackContactSheetBuffer(pkg);
    if (!buf) return res.status(404).json({ error: "Contact sheet PNG not found" });
    const safePrefix = `${release.id}_promo_pack`.replace(/[^a-zA-Z0-9_-]/g, "_");
    res.setHeader("Content-Type", "image/png");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Disposition", `attachment; filename="${safePrefix}_contact_sheet.png"`);
    return res.send(buf);
  }
);

apiRouter.get(
  "/workspaces/:workspaceId/releases/:releaseId/promo-pack/download-all",
  requireAuth,
  requireWorkspaceAccess,
  requireWorkspaceIdentity("artist"),
  (_req: AuthenticatedRequest, res: Response) => {
    return res.status(410).json({
      error:
        "Bulk ZIP downloads have been retired. Please preview, copy, share, or download individual release assets from your release launch room.",
      code: "ZIP_BUNDLE_REMOVED",
    });
  }
);

apiRouter.post(
  "/workspaces/:workspaceId/releases/:releaseId/promo-pack/:postKey/render-motion",
  requireAuth,
  requireWorkspaceAccess,
  requireWorkspaceIdentity("artist"),
  async (req: AuthenticatedRequest, res: Response) => {
    if (!canEditWorkspaceContent(req.user!, req.params.workspaceId)) {
      return res.status(403).json({ error: "Forbidden: Insufficient permissions to render promo motion" });
    }
    const { workspaceId, releaseId, postKey } = req.params;
    const promoMotionRel = db.getReleases(workspaceId, { includeArchived: true }).find((r) => r.id === releaseId);
    if (!promoMotionRel) {
      return res.status(404).json({ error: "Release not found" });
    }
    const promoMotionAccess = evaluateReleaseCampaignAccess({ workspaceId, release: promoMotionRel });
    if (!promoMotionAccess.unlocked) {
      return res.status(402).json({
        error: "Activate this release campaign to render Promo Pack Motion MP4 reels.",
        code: "RELEASE_ACTIVATION_REQUIRED",
        activationAccess: promoMotionAccess,
      });
    }
    const body = req.body || {};

    const audioSection =
      typeof body.audioSection === "string" && VALID_AUDIO_SECTIONS.has(body.audioSection as AudioSectionPreset)
        ? (body.audioSection as AudioSectionPreset)
        : undefined;
    if (body.audioSection !== undefined && !audioSection) {
      return res.status(400).json({ error: "Invalid audioSection selection" });
    }

    const motionPreset =
      typeof body.motionPreset === "string" && VALID_MOTION_PRESETS.has(body.motionPreset as MotionPreset)
        ? (body.motionPreset as MotionPreset)
        : undefined;
    if (body.motionPreset !== undefined && !motionPreset) {
      return res.status(400).json({ error: "Invalid motionPreset selection" });
    }

    const imageCropMode =
      typeof body.imageCropMode === "string" && VALID_IMAGE_CROP_MODES.has(body.imageCropMode as ImageCropMode)
        ? (body.imageCropMode as ImageCropMode)
        : undefined;
    if (body.imageCropMode !== undefined && !imageCropMode) {
      return res.status(400).json({ error: "Invalid imageCropMode selection" });
    }

    const startSeconds =
      typeof body.startSeconds === "number" && Number.isFinite(body.startSeconds)
        ? Math.max(0, Math.min(3600, body.startSeconds))
        : undefined;
    const durationSeconds =
      typeof body.durationSeconds === "number" && Number.isFinite(body.durationSeconds)
        ? Math.max(4, Math.min(18, Math.round(body.durationSeconds)))
        : undefined;
    const showWaveform = typeof body.showWaveform === "boolean" ? body.showWaveform : undefined;

    try {
      const rendered = await renderCustomPromoPackMotionAsync({
        workspaceId,
        releaseId,
        postKey,
        audioSection,
        startSeconds,
        durationSeconds,
        motionPreset,
        imageCropMode,
        showWaveform,
      });
      await db.flushPersistence();
      const updatedRel = db.getReleases(workspaceId, { includeArchived: true }).find((r) => r.id === releaseId);
      return res.json({
        success: true,
        campaignPackage: updatedRel
          ? projectReleaseCampaignPackage(
              { ...updatedRel, campaignPackage: rendered.campaignPackage },
              req.user?.id
            )
          : rendered.campaignPackage,
        post: rendered.post
          ? {
              ...rendered.post,
              visualPreviewUrl: signCampaignMediaUrl(rendered.post.visualPreviewUrl, workspaceId, releaseId, req.user?.id),
              videoPreviewUrl: signCampaignMediaUrl(rendered.post.videoPreviewUrl, workspaceId, releaseId, req.user?.id),
            }
          : rendered.post,
      });
    } catch (err: any) {
      return res.status(err?.statusCode || 500).json({
        error: err?.message || "Failed to render promo motion MP4",
      });
    }
  }
);

apiRouter.get(
  "/workspaces/:workspaceId/releases/:releaseId/promo-pack/:postKey/export",
  requireAuth,
  requireWorkspaceAccess,
  requireWorkspaceIdentity("artist"),
  async (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId, releaseId, postKey } = req.params;
    const format = String(req.query.format || "png").toLowerCase();
    const release = db.getReleases(workspaceId, { includeArchived: true }).find((r) => r.id === releaseId);
    if (!release || !release.campaignPackage) {
      return res.status(404).json({ error: "Campaign kit not found" });
    }
    const access = evaluateReleaseCampaignAccess({ workspaceId, release });
    if (!access.unlocked) {
      return res.status(402).json({
        error: "Activate this release campaign to download Promo Pack assets.",
        code: "RELEASE_ACTIVATION_REQUIRED",
      });
    }
    const pkg = release.campaignPackage as any;
    const post = (pkg.promoPack?.posts || []).find((p: any) => p.key === postKey || p.id === postKey);
    if (!post) return res.status(404).json({ error: "Promo Pack post not found" });
    if (
      pkg.status !== "delivered" &&
      post.approvalStatus !== "approved" &&
      access.reason !== "active_activation" &&
      access.reason !== "admin_granted" &&
      access.reason !== "demo_sandbox"
    ) {
      return res.status(409).json({ error: "Promo Pack posters become downloadable after Founder approval and delivery." });
    }
    const safePrefix = `${release.id}_${String(post.index).padStart(2, "0")}_${post.key}`.replace(/[^a-zA-Z0-9_-]/g, "_");
    if (format === "mp4") {
      if (post.videoStatus !== "rendered_mp4" || !post.videoPreviewUrl) {
        return res.status(409).json({
          error: "Promo Motion MP4 has not been rendered for this post yet. Open the Motion & Audio Studio to render it.",
        });
      }
      const mp4FileName = String(post.videoPreviewUrl).replace(/^\/uploads\/covers\//, "");
      const streamed = await streamCampaignMediaFromStorage(req, res, mp4FileName, {
        contentType: "video/mp4",
        cacheControl: "private, no-store",
        disposition: `attachment; filename="${safePrefix}_motion.mp4"`,
        preferPresignedRedirect: req.query.redirect === "1",
        redirectExpiresInSeconds: 60,
      });
      if (streamed) return;
      const hydratedPath = await hydrateCampaignMediaIfMissing(mp4FileName);
      const diskPath = hydratedPath || resolveStoredCoverPath(mp4FileName);
      if (!diskPath || !fs.existsSync(diskPath)) {
        return res.status(404).json({ error: "Rendered Promo MP4 file could not be found in storage." });
      }
      res.setHeader("Content-Type", "video/mp4");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Content-Disposition", `attachment; filename="${safePrefix}_motion.mp4"`);
      return res.sendFile(diskPath);
    }

    const buf = readPromoPackPostPngBuffer(workspaceId, post);
    if (!buf) return res.status(404).json({ error: "Promo Pack poster PNG missing on disk" });
    res.setHeader("Content-Type", "image/png");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Disposition", `attachment; filename="${safePrefix}_1080x1080.png"`);
    return res.send(buf);
  }
);

const handleReleaseAiRecommendations = (req: AuthenticatedRequest, res: Response) => {
  try {
    const { workspaceId, releaseId } = req.params;
    const release = db.getReleases(workspaceId).find((r) => r.id === releaseId);
    if (!release) return res.status(404).json({ error: "Release not found" });
    const artistDNA = db.getArtistDNA(workspaceId);
    const memoryItems = db.getCreativeMemoryItems(workspaceId);
    const requests = db.getCreativeRequests(workspaceId);
    const jobs = db.getProductionJobs(workspaceId);
    const assets = db.getAssets(workspaceId);
    const ws = db.getWorkspaceById(workspaceId);
    const planTier = resolveServerWorkspacePlan(ws, db.getWorkspaceEntitlements(workspaceId, true)?.effectiveTier);
    const plan = buildArtistReleasePlan({
      release,
      artistDNA,
      creativeMemoryItems: memoryItems,
      requests,
      jobs,
      assets,
      planTier,
    });
    const recommendations = buildGroundedReleaseStrategyFallback(plan, release);
    const artDirection = evaluateBriefDirection(workspaceId, {
      title: release.title,
      briefText: [artistDNA?.visualDirection, artistDNA?.preferredVisualDirection, release.genre].filter(Boolean).join(" "),
      serviceType: release.coverStatus === "approved" || release.coverStatus === "delivered" ? "campaign_kit" : "cover_design",
      releaseId: release.id,
    });
    res.json({
      recommendations: {
        ...recommendations,
        artDirection,
      },
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message || "Failed to build AI recommendations" });
  }
};

apiRouter.get("/workspaces/:workspaceId/releases/:releaseId/ai-recommendations", requireAuth, requireWorkspaceAccess, requireWorkspaceIdentity("artist"), handleReleaseAiRecommendations);
apiRouter.post("/workspaces/:workspaceId/releases/:releaseId/ai-recommendations", requireAuth, requireWorkspaceAccess, requireWorkspaceIdentity("artist"), handleReleaseAiRecommendations);

apiRouter.post(
  "/workspaces/:workspaceId/releases/:releaseId/starter-workflow",
  requireAuth,
  requireWorkspaceAccess,
  requireWorkspaceIdentity("artist"),
  (req: AuthenticatedRequest, res: Response) => {
    if (!canEditWorkspaceContent(req.user!, req.params.workspaceId)) {
      return res.status(403).json({ error: "Forbidden: Insufficient permissions to update release workflows" });
    }
    const { workspaceId, releaseId } = req.params;
    const includeMilestones = req.body?.includeMilestones !== false;
    const includeContent = req.body?.includeContent !== false;
    try {
      const result = syncReleaseStarterWorkflow(db, workspaceId, releaseId, {
        includeMilestones,
        includeContent,
      });
      db.logActivity(
        workspaceId,
        req.user!.id,
        req.user!.email,
        "SYNC_RELEASE_STARTER_WORKFLOW",
        "release",
        releaseId,
        `Generated starter rollout workflow (${result.createdMilestones.length} milestones, ${result.createdContentItems.length} promo drafts)`
      );
      return res.json({
        success: true,
        createdMilestones: result.createdMilestones,
        createdContentItems: result.createdContentItems,
      });
    } catch (err: any) {
      return res.status(404).json({ error: err?.message || "Release not found" });
    }
  }
);

apiRouter.get(
  "/workspaces/:workspaceId/releases/:releaseId/editorial-draft",
  requireAuth,
  requireWorkspaceAccess,
  requireWorkspaceIdentity("artist"),
  (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId, releaseId } = req.params;
    const release = db.getReleases(workspaceId).find((r) => r.id === releaseId);
    if (!release) {
      return res.status(404).json({ error: "Release not found" });
    }
    const slug = `release-spotlight-${release.id.replace(/[^a-zA-Z0-9_-]/g, "")}`.slice(0, 88);
    const existing = db.getCmsBlogPostBySlug(slug, false);
    if (!existing) {
      return res.json({
        exists: false,
        status: null,
        editorialStage: null,
        slug,
        url: null,
        updatedAt: null,
      });
    }
    return res.json({
      exists: true,
      status: existing.status,
      editorialStage: existing.editorialStage || (existing.status === "published" ? "published" : "draft"),
      slug: existing.slug,
      url: existing.status === "published" ? `/journal/${encodeURIComponent(existing.slug)}` : null,
      updatedAt: existing.updatedAt,
    });
  }
);

apiRouter.post(
  "/workspaces/:workspaceId/releases/:releaseId/editorial-draft",
  requireAuth,
  requireWorkspaceAccess,
  requireWorkspaceIdentity("artist"),
  async (req: AuthenticatedRequest, res: Response) => {
    if (!canEditWorkspaceContent(req.user!, req.params.workspaceId)) {
      return res.status(403).json({ error: "Forbidden: Insufficient permissions to generate editorial drafts" });
    }
    const { workspaceId, releaseId } = req.params;
    const release = db.getReleases(workspaceId).find((r) => r.id === releaseId);
    if (!release) {
      return res.status(404).json({ error: "Release not found" });
    }
    if (release.archived || release.status === "archived" || release.status === "cancelled") {
      return res.status(409).json({ error: "Archived or cancelled releases cannot create spotlight drafts." });
    }

    const cleanTitle = sanitizePlainText(release.title || "", 120);
    const cleanArtist = sanitizePlainText(release.artistName || "", 90);
    const cleanStory = sanitizeMultilineText(release.songStory || "", 2400);
    const cleanNotes = sanitizeMultilineText(release.creativeNotes || "", 1200);
    const cleanGenre = sanitizePlainText(release.genre || "", 60);
    const hasCover = Boolean(release.coverUrl && release.coverUrl.trim());
    const hasNarrativeOrGenre = cleanStory.length >= 12 || cleanGenre.length >= 2;

    if (cleanTitle.length < 2 || cleanArtist.length < 2 || (!hasCover && !hasNarrativeOrGenre)) {
      return res.status(400).json({
        error: "Add release cover art or a song story/genre before creating a KH Culture spotlight draft.",
      });
    }

    const slug = `release-spotlight-${release.id.replace(/[^a-zA-Z0-9_-]/g, "")}`.slice(0, 88);
    const releaseLabel = sanitizePlainText(release.releaseType || "Single", 30);
    const dateLabel = sanitizePlainText(release.releaseDate || "Upcoming Release", 40);
    const trackCount = Array.isArray(release.tracks)
      ? release.tracks.length
      : release.masterAudioAssetId || release.audioAssetId
      ? 1
      : 0;
    const publicReleaseLink =
      release.publicEnabled && release.publicSlug
        ? `/r/${sanitizePlainText(release.publicSlug, 80)}`
        : undefined;

    const excerpt = cleanStory
      ? `${cleanArtist} introduces "${cleanTitle}" (${releaseLabel}${cleanGenre ? ` · ${cleanGenre}` : ""}): ${cleanStory.slice(0, 220)}`
      : `${cleanArtist} prepares "${cleanTitle}" (${releaseLabel}${cleanGenre ? ` · ${cleanGenre}` : ""}) for release on ${dateLabel}.`;

    const paragraphs: string[] = [
      `${cleanArtist} is preparing "${cleanTitle}" (${releaseLabel}${cleanGenre ? `, ${cleanGenre}` : ""}), scheduled for ${dateLabel}${trackCount > 0 ? ` across ${trackCount} registered track${trackCount === 1 ? "" : "s"}` : ""}.`,
      ...(cleanStory ? [cleanStory] : []),
      ...(cleanNotes ? [`Creative Direction Notes: ${cleanNotes}`] : []),
      ...(publicReleaseLink ? [`Official Release Page: ${publicReleaseLink}`] : []),
    ];

    const draftPayload = {
      slug,
      pillar: "artist" as const,
      pillarLabel: "Artist Operating System",
      title: `${cleanArtist} — "${cleanTitle}" Release Spotlight`,
      subtitle: `${releaseLabel}${cleanGenre ? ` · ${cleanGenre}` : ""} · ${dateLabel}`,
      readTime: "3 min read",
      publishedAt: dateLabel,
      thumbnailSvg: "release" as const,
      author: { name: "KeedoHub", role: "Editorial Draft", initials: "KH" },
      tags: ["Next Up", cleanGenre || "Independent Music", releaseLabel].filter(Boolean).slice(0, 6),
      excerpt,
      content: paragraphs,
      takeaways: [
        `Artist: ${cleanArtist}`,
        `Release format: ${releaseLabel}${cleanGenre ? ` (${cleanGenre})` : ""}`,
        "Status: Draft saved from Releases — requires editorial approval before publication.",
      ],
      ctaText: "Explore Artist Profile",
      ctaAction: "artist_signup" as const,
      featured: false,
      status: "draft" as const,
      franchise: "next_up" as const,
      contentType: "community" as const,
      editorialStage: "draft" as const,
      coverImageKey: "lead_release" as const,
      ...(hasCover ? { coverImageUrl: release.coverUrl!.trim(), thumbnailStyle: "editorial_photo" as const } : { thumbnailStyle: "generated" as const }),
    };

    try {
      const existing = db.getCmsBlogPostBySlug(slug, false);
      const post = existing
        ? db.updateCmsBlogPost(existing.id, { ...draftPayload, status: "draft", editorialStage: "draft" })
        : db.createCmsBlogPost(draftPayload);

      await db.flushPersistence();
      return res.json({
        success: true,
        post,
        message: "Saved as a KH Culture editorial draft. An editor can review and publish it from Admin CMS.",
      });
    } catch (err: any) {
      return res.status(503).json({
        error: err?.message || "Could not persist editorial draft right now.",
      });
    }
  }
);

// --- Brand Core Routes (Strictly Brand Workspaces) ---
apiRouter.use(
  "/workspaces/:workspaceId/brand-core",
  requireAuth,
  requireWorkspaceAccess,
  (req: AuthenticatedRequest, res: Response) => {
    const workspace = db.getWorkspaceById(req.params.workspaceId);
    if (!workspace) return res.status(404).json({ error: "Workspace not found" });
    return res.status(workspace.identityType === "brand" ? 410 : 403).json({
      error: workspace.identityType === "brand"
        ? "Legacy Brand workspace capability is retired"
        : "Retired Brand workspace capability",
      code: workspace.identityType === "brand"
        ? "LEGACY_WORKSPACE_RETIRED"
        : "ARTIST_BRAND_ROUTE_UNAVAILABLE",
    });
  }
);
apiRouter.get("/workspaces/:workspaceId/brand-core", requireAuth, requireWorkspaceAccess, requireWorkspaceIdentity("brand"), (req: AuthenticatedRequest, res: Response) => {
  const brandCore = db.getBrandCore(req.params.workspaceId);
  res.json({ brandCore });
});

const handleUpdateBrandCore = (req: AuthenticatedRequest, res: Response) => {
  if (!canEditWorkspaceContent(req.user!, req.params.workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Insufficient permissions to update Brand Core" });
  }
  const body = req.body || {};
  if (body.identityType !== undefined && body.identityType !== "brand") {
    return res.status(403).json({ error: "Forbidden: Workspace identityType cannot be modified via Brand Core" });
  }
  for (const logoKey of ["primaryLogoUrl", "secondaryLogoUrl", "darkLogoUrl", "iconMarkUrl", "faviconUrl"] as const) {
    const logoCheck = validateAssetUrlField(body?.logoAssets?.[logoKey], `logoAssets.${logoKey}`);
    if (!logoCheck.ok) return res.status(400).json({ error: logoCheck.error });
  }
  if (body?.visualTokens?.logoUrl) {
    const vCheck = validateAssetUrlField(body.visualTokens.logoUrl, "visualTokens.logoUrl");
    if (!vCheck.ok) return res.status(400).json({ error: vCheck.error });
  }
  if (body?.logoUrl) {
    const lCheck = validateAssetUrlField(body.logoUrl, "logoUrl");
    if (!lCheck.ok) return res.status(400).json({ error: lCheck.error });
  }
  try {
    const updated = db.updateBrandCore(req.params.workspaceId, body);
    res.json({ brandCore: updated });
  } catch (err: any) {
    res.status(400).json({ error: err.message || "Failed to update brand core" });
  }
};

apiRouter.put("/workspaces/:workspaceId/brand-core", requireAuth, requireWorkspaceAccess, requireWorkspaceIdentity("brand"), handleUpdateBrandCore);
apiRouter.patch("/workspaces/:workspaceId/brand-core", requireAuth, requireWorkspaceAccess, requireWorkspaceIdentity("brand"), handleUpdateBrandCore);

// --- Artist DNA Routes (Strictly Artist Workspaces) ---
apiRouter.get("/workspaces/:workspaceId/artist-dna", requireAuth, requireWorkspaceAccess, requireWorkspaceIdentity("artist"), (req: AuthenticatedRequest, res: Response) => {
  const dna = sanitizeArtistDnaForClient(db.getArtistDNA(req.params.workspaceId));
  res.json({ artistDNA: dna });
});

function validateArtistDnaPayload(body: Record<string, any>): { ok: true; error?: undefined } | { ok: false; error: string } {
  const primaryGenreVal = String(body.primaryGenre ?? body.genre ?? "").trim();
  const rawSecondaryList = Array.isArray(body.secondaryGenres)
    ? body.secondaryGenres
    : Array.isArray(body.subgenres)
    ? body.subgenres
    : null;
  if (rawSecondaryList !== null) {
    const distinctSecondary = Array.from(
      new Set(
        rawSecondaryList
          .map((g: unknown) => String(g || "").trim())
          .filter((g: string) => Boolean(g) && g.toLowerCase() !== primaryGenreVal.toLowerCase())
      )
    );
    const maxSecondary = primaryGenreVal ? 2 : 3;
    if (distinctSecondary.length > maxSecondary) {
      return { ok: false, error: "Select up to 3 music genres maximum (1 primary + up to 2 secondary)." };
    }
  }
  const logoCheck = validateAssetUrlField(body.logoUrl, "logoUrl");
  if (!logoCheck.ok) return { ok: false, error: (logoCheck as { ok: false; error: string }).error };
  const pressPhotoCheck = validateAssetUrlField(body.pressPhotoUrl, "pressPhotoUrl");
  if (!pressPhotoCheck.ok) return { ok: false, error: (pressPhotoCheck as { ok: false; error: string }).error };
  const portraitCheck = validateAssetUrlField(body.portraitUrl, "portraitUrl");
  if (!portraitCheck.ok) return { ok: false, error: (portraitCheck as { ok: false; error: string }).error };
  const websiteCheck = validateAssetUrlField(body.website, "website");
  if (!websiteCheck.ok) return { ok: false, error: (websiteCheck as { ok: false; error: string }).error };

  if (Array.isArray(body.pressCoverage)) {
    for (const mention of body.pressCoverage) {
      if (mention?.url) {
        const c = validateAssetUrlField(mention.url, "pressCoverage.url");
        if (!c.ok) return { ok: false, error: (c as { ok: false; error: string }).error };
      }
    }
  }

  for (const listKey of ["visualReferences", "moodReferences", "photography"] as const) {
    if (Array.isArray(body[listKey])) {
      for (const item of body[listKey]) {
        if (item && typeof item === "string" && (item.includes("://") || item.startsWith("data:") || item.startsWith("javascript:") || item.startsWith("//") || item.startsWith("/uploads"))) {
          if (!isSafeAssetUrl(item)) {
            return { ok: false, error: `${listKey} contains an unsafe URL scheme` };
          }
        }
      }
    }
  }

  for (const mapKey of ["streamingLinks", "socialLinks"] as const) {
    if (body[mapKey] && typeof body[mapKey] === "object") {
      for (const [k, v] of Object.entries(body[mapKey])) {
        if (typeof v === "string" && v.trim() && (v.includes("://") || v.includes(":") || v.startsWith("//"))) {
          if (!isSafeAssetUrl(v.trim())) {
            return { ok: false, error: `${mapKey}.${k} contains an unsafe URL scheme` };
          }
        }
      }
    }
  }

  if (Array.isArray(body.upcomingShows)) {
    for (const show of body.upcomingShows) {
      if (show?.ticketUrl) {
        const c = validateAssetUrlField(show.ticketUrl, "upcomingShows.ticketUrl");
        if (!c.ok) return { ok: false, error: (c as { ok: false; error: string }).error };
      }
    }
  }
  if (Array.isArray(body.announcements)) {
    for (const ann of body.announcements) {
      if (ann?.linkUrl) {
        const c = validateAssetUrlField(ann.linkUrl, "announcements.linkUrl");
        if (!c.ok) return { ok: false, error: (c as { ok: false; error: string }).error };
      }
    }
  }
  if (Array.isArray(body.featuredLinks)) {
    for (const lnk of body.featuredLinks) {
      if (lnk?.url) {
        const c = validateAssetUrlField(lnk.url, "featuredLinks.url");
        if (!c.ok) return { ok: false, error: (c as { ok: false; error: string }).error };
      }
    }
  }
  if (body.supportCta?.url) {
    const c = validateAssetUrlField(body.supportCta.url, "supportCta.url");
    if (!c.ok) return { ok: false, error: (c as { ok: false; error: string }).error };
  }
  return { ok: true };
}

const handleUpdateArtistDna = (req: AuthenticatedRequest, res: Response) => {
  if (!canEditWorkspaceContent(req.user!, req.params.workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Insufficient permissions to update Artist DNA" });
  }
  const body = req.body || {};
  const validation = validateArtistDnaPayload(body);
  if (!validation.ok) return res.status(400).json({ error: validation.error });

  try {
    const previousDna = db.getArtistDNA(req.params.workspaceId);
    const prevPrimaryGenre = String(previousDna?.primaryGenre || previousDna?.genre || "").trim().toLowerCase();

    // Strip Admin-controlled Creative Identity & internal note fields so artists cannot self-author or leak them
    const safeArtistPatch: Record<string, any> = { ...body };
    delete safeArtistPatch.creativeIdentityInternal;
    delete safeArtistPatch.internalAdminNotes;
    delete safeArtistPatch.internalRationale;
    delete safeArtistPatch.draftDirection;
    delete safeArtistPatch.creativeIdentityStatus;
    delete safeArtistPatch.proposedVisualIdentity;
    delete safeArtistPatch.visualIdentity;
    delete safeArtistPatch.creativeIdentityHistory;
    delete safeArtistPatch.creativeIdentityRevisionHistory;
    delete safeArtistPatch.factualCorrectionRequests;
    delete safeArtistPatch.brandBriefPendingReview;
    delete safeArtistPatch.brandBriefSubmittedAt;
    delete safeArtistPatch.brandBriefNote;
    if (safeArtistPatch.preferences && typeof safeArtistPatch.preferences === "object") {
      const pCopy = { ...safeArtistPatch.preferences };
      delete pCopy.creativeIdentityInternal;
      delete pCopy.internalAdminNotes;
      delete pCopy.internalRationale;
      delete pCopy.draftDirection;
      delete pCopy.creativeIdentityStatus;
      delete pCopy.proposedVisualIdentity;
      delete pCopy.visualIdentity;
      delete pCopy.creativeIdentityHistory;
      delete pCopy.creativeIdentityRevisionHistory;
      delete pCopy.factualCorrectionRequests;
      delete pCopy.brandBriefPendingReview;
      delete pCopy.brandBriefSubmittedAt;
      delete pCopy.brandBriefNote;
      safeArtistPatch.preferences = pCopy;
    }

    const updatedRaw = db.updateArtistDNA(req.params.workspaceId, safeArtistPatch);
    const updated = sanitizeArtistDnaForClient(updatedRaw);
    const nextPrimaryGenre = String(updated?.primaryGenre || updated?.genre || "").trim();
    const nextSecondaryGenres = Array.isArray(updated?.secondaryGenres) ? updated.secondaryGenres : [];
    let syncedReleasesCount = 0;

    if (body.syncGenreToActiveReleases === true && nextPrimaryGenre) {
      const releases = db.getReleases(req.params.workspaceId);
      for (const rel of releases) {
        if (rel.archived || rel.status === "cancelled" || rel.status === "released") continue;
        const relGenre = String(rel.primaryGenre || rel.genre || "").trim().toLowerCase();
        const shouldSync = body.forceSyncGenres === true || !relGenre || (prevPrimaryGenre && relGenre === prevPrimaryGenre);
        if (shouldSync) {
          db.updateRelease(rel.id, req.params.workspaceId, {
            genre: nextPrimaryGenre,
            primaryGenre: nextPrimaryGenre,
            secondaryGenres: nextSecondaryGenres,
            subgenres: nextSecondaryGenres,
          });
          syncedReleasesCount++;
        }
      }
    }

    res.json({ artistDNA: updated, syncedReleasesCount });
  } catch (err: any) {
    res.status(400).json({ error: err.message || "Failed to update Artist DNA" });
  }
};

apiRouter.put("/workspaces/:workspaceId/artist-dna", requireAuth, requireWorkspaceAccess, requireWorkspaceIdentity("artist"), handleUpdateArtistDna);
apiRouter.patch("/workspaces/:workspaceId/artist-dna", requireAuth, requireWorkspaceAccess, requireWorkspaceIdentity("artist"), handleUpdateArtistDna);

apiRouter.post(
  "/workspaces/:workspaceId/artist-dna/generate-bio",
  requireAuth,
  requireWorkspaceAccess,
  requireWorkspaceIdentity("artist"),
  aiRateLimit,
  async (req: AuthenticatedRequest, res: Response) => {
    if (!canEditWorkspaceContent(req.user!, req.params.workspaceId)) {
      return res.status(403).json({ error: "Forbidden: Insufficient permissions to generate Artist DNA bio" });
    }
    const ws = db.getWorkspaceById(req.params.workspaceId);
    if (!ws) return res.status(404).json({ error: "Workspace not found" });

    const dna = (db.getArtistDNA(ws.id) || {}) as Record<string, any>;
    const releases = db.getReleases(ws.id).filter((r) => !r.archived && r.status !== "cancelled");
    const body = req.body || {};

    const artistName = String(
      body.artistName || dna.artistName || dna.stageName || dna.artistIdentity || ws.name || ""
    ).trim();
    const genre = String(body.genre || dna.genre || ws.genreOrNiche || "").trim();

    if (!artistName) {
      return res.status(400).json({ error: "Artist name is required before generating an SEO bio." });
    }

    const focusCheck = validateBoundedString(body.focusNotes, "focusNotes", { maxLength: 500 });
    if (!focusCheck.ok) return res.status(400).json({ error: focusCheck.error });

    const allowedTones = new Set(["editorial", "warm", "minimal", "press"]);
    const tone = allowedTones.has(body.tone) ? body.tone : "editorial";

    const resolvedInfluences = Array.isArray(body.influences)
      ? body.influences
      : Array.isArray(dna.influences)
      ? dna.influences
      : typeof dna.influences === "string"
      ? dna.influences
          .split(",")
          .map((s: string) => s.trim())
          .filter(Boolean)
      : undefined;

    const resolvedLocation =
      typeof body.location === "string"
        ? body.location
        : dna.location || [dna.city, dna.country].filter(Boolean).join(", ") || dna.preferences?.location;

    try {
      const result = await generateGroundedArtistBio({
        artistName,
        genre: genre || "Contemporary Music",
        subgenre:
          typeof body.subgenre === "string"
            ? body.subgenre
            : dna.subgenre || (Array.isArray(dna.subgenres) ? dna.subgenres[0] : undefined),
        location: resolvedLocation,
        stage: typeof body.stage === "string" ? body.stage : dna.stage,
        influences: resolvedInfluences,
        soundDescription:
          typeof body.soundDescription === "string" ? body.soundDescription : dna.soundDescription,
        currentBio:
          typeof body.currentBio === "string"
            ? body.currentBio
            : dna.story || dna.bio || dna.preferences?.bio,
        goals: typeof body.goals === "string" ? body.goals : dna.goals,
        focusNotes: focusCheck.value,
        tone,
        releases: releases.slice(0, 4).map((r) => ({
          title: r.title,
          releaseType: r.releaseType,
          releaseDate: r.releaseDate,
        })),
      });
      res.json({ success: true, ...result });
    } catch (err: any) {
      console.error("[Artist Bio Generator Error]", err);
      res.status(500).json({ error: "Failed to generate grounded artist bio draft" });
    }
  }
);

apiRouter.post(
  "/workspaces/:workspaceId/artist-dna/visual-identity/generate",
  requireAuth,
  requireWorkspaceAccess,
  requireWorkspaceIdentity("artist"),
  (_req: AuthenticatedRequest, res: Response) => {
    return res.status(403).json({
      error: "Creative Identity direction generation is managed by KeedoHub Studio admins. Review proposed directions or request updates in Artist DNA.",
      code: "ADMIN_ONLY_CREATIVE_PRODUCTION",
    });
  }
);

const handleArtistCreativeIdentityResponse = async (req: AuthenticatedRequest, res: Response) => {
  const { workspaceId } = req.params;
  if (!canEditWorkspaceContent(req.user!, workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Insufficient permissions to review Creative Identity" });
  }
  const existingDna = db.getArtistDNA(workspaceId);
  if (!existingDna) {
    return res.status(404).json({ error: "Artist DNA record not found." });
  }

  const actionRaw = String(req.body?.action || "approve").trim().toLowerCase();
  const action: "approve" | "request_changes" | "reject" =
    actionRaw === "request_changes" || actionRaw === "request_revision"
      ? "request_changes"
      : actionRaw === "reject"
      ? "reject"
      : "approve";
  const feedback = String(req.body?.feedback || req.body?.note || "").trim().slice(0, 1000);
  const now = new Date().toISOString();
  const actorName = req.user!.fullName || req.user!.email || "Artist";

  if (action === "request_changes" || action === "reject") {
    if (!existingDna.proposedVisualIdentity && !existingDna.visualIdentity) {
      return res.status(400).json({
        error: "No Creative Identity proposal is currently published for review.",
        code: "NO_PUBLISHED_CREATIVE_IDENTITY_PROPOSAL",
      });
    }
    const targetProposal = existingDna.proposedVisualIdentity || existingDna.visualIdentity;
    const prevEvents = Array.isArray(existingDna.creativeIdentityRevisionHistory)
      ? existingDna.creativeIdentityRevisionHistory
      : [];
    const nextFeedback =
      feedback ||
      (action === "reject"
        ? "Artist declined the proposed Creative Identity direction."
        : "Artist requested revisions to the proposed direction.");
    const nextEvents = [
      buildRevisionHistoryEvent({
        versionId: targetProposal?.id,
        versionNumber: targetProposal?.versionNumber,
        event: "revision_requested",
        actorName,
        actorRole: "artist",
        note: nextFeedback,
        at: now,
      }),
      ...prevEvents,
    ].slice(0, 100);
    // Active approved visualIdentity (if any) remains untouched until a new version is approved.
    const updatedRaw = db.updateArtistDNA(workspaceId, {
      creativeIdentityStatus: "changes_requested",
      artistIdentityFeedback: nextFeedback,
      artistIdentityRespondedAt: now,
      creativeIdentityRevisionHistory: nextEvents,
    });
    db.logActivity(
      workspaceId,
      req.user!.id,
      req.user!.email,
      "REQUEST_CREATIVE_IDENTITY_REVISION",
      "artist_dna",
      workspaceId,
      `Artist requested Creative Identity revisions${feedback ? `: ${feedback}` : ""}`
    );
    await db.flushPersistence();
    emitAdminNotificationChange();
    return res.json({
      success: true,
      artistDNA: sanitizeArtistDnaForClient(updatedRaw),
      visualIdentity:
        updatedRaw.visualIdentity?.status === "approved" ? updatedRaw.visualIdentity : null,
    });
  }

  const publishedProposal = existingDna.proposedVisualIdentity;
  const isAwaitingApproval = existingDna.creativeIdentityStatus === "pending_artist_approval";
  if (!publishedProposal || typeof publishedProposal !== "object" || !isAwaitingApproval) {
    return res.status(403).json({
      error: "Creative Identity approval requires an Admin-published Creative Identity proposal awaiting artist approval.",
      code: "NO_PUBLISHED_CREATIVE_IDENTITY_PROPOSAL",
    });
  }

  try {
    const likenessPatch =
      typeof req.body?.likenessConsentApproved === "boolean"
        ? {
            likenessConsentApproved: req.body.likenessConsentApproved,
            likenessConsentUpdatedAt: now,
          }
        : {};
    const result = CreativeBrainService.approveArtistVisualIdentityDirection({
      workspaceId,
      actorName,
      spec: publishedProposal,
      feedback: feedback || undefined,
    });
    const finalizedRaw = db.updateArtistDNA(workspaceId, {
      creativeIdentityStatus: "approved",
      proposedVisualIdentity: null,
      artistIdentityFeedback: feedback || "",
      artistIdentityRespondedAt: now,
      ...likenessPatch,
    });
    db.logActivity(
      workspaceId,
      req.user!.id,
      req.user!.email,
      "APPROVE_VISUAL_IDENTITY",
      "artist_dna",
      workspaceId,
      `Approved KeedoHub Creative Identity '${result.visualIdentity.directionName}'`
    );
    await db.flushPersistence();
    emitAdminNotificationChange();
    return res.json({
      success: true,
      artistDNA: sanitizeArtistDnaForClient(finalizedRaw),
      visualIdentity: result.visualIdentity,
    });
  } catch (err: any) {
    console.error("[Visual Identity Approve Error]", err);
    return res.status(500).json({ error: err?.message || "Failed to approve Creative Identity" });
  }
};

apiRouter.post(
  "/workspaces/:workspaceId/artist-dna/visual-identity/approve",
  requireAuth,
  requireWorkspaceAccess,
  requireWorkspaceIdentity("artist"),
  handleArtistCreativeIdentityResponse
);

apiRouter.post(
  "/workspaces/:workspaceId/artist-dna/creative-identity/respond",
  requireAuth,
  requireWorkspaceAccess,
  requireWorkspaceIdentity("artist"),
  handleArtistCreativeIdentityResponse
);

apiRouter.post(
  "/workspaces/:workspaceId/artist-dna/creative-identity/submit-brief",
  requireAuth,
  requireWorkspaceAccess,
  requireWorkspaceIdentity("artist"),
  async (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId } = req.params;
    if (!canEditWorkspaceContent(req.user!, workspaceId)) {
      return res.status(403).json({ error: "Forbidden: Insufficient permissions to submit identity brief" });
    }
    const existingDna = db.getArtistDNA(workspaceId);
    const note = String(req.body?.note || "").trim().slice(0, 600);
    const now = new Date().toISOString();
    const actorName = req.user!.fullName || req.user!.email || "Artist";

    const prevEvents = Array.isArray(existingDna?.creativeIdentityRevisionHistory)
      ? existingDna!.creativeIdentityRevisionHistory!
      : [];
    const nextEvents = [
      buildRevisionHistoryEvent({
        event: "brief_submitted",
        actorName,
        actorRole: "artist",
        note: note || "Submitted updated 3D Brand & Visual Identity brief for Admin approval.",
        at: now,
      }),
      ...prevEvents,
    ].slice(0, 100);

    // Note: Never mutates active visualIdentity or creativeIdentityStatus — strictly flags Admin HQ for review.
    const updatedRaw = db.updateArtistDNA(workspaceId, {
      brandBriefPendingReview: true,
      brandBriefSubmittedAt: now,
      brandBriefNote: note,
      creativeIdentityRevisionHistory: nextEvents,
    });
    db.logActivity(
      workspaceId,
      req.user!.id,
      req.user!.email,
      "SUBMIT_CREATIVE_IDENTITY_BRIEF",
      "artist_dna",
      workspaceId,
      `Submitted 3D Brand & Visual Identity brief for Admin Studio review${note ? `: ${note}` : ""}`
    );
    await db.flushPersistence();
    emitAdminNotificationChange();
    return res.json({
      success: true,
      artistDNA: sanitizeArtistDnaForClient(updatedRaw),
    });
  }
);

apiRouter.post(
  "/workspaces/:workspaceId/artist-dna/likeness-consent",
  requireAuth,
  requireWorkspaceAccess,
  requireWorkspaceIdentity("artist"),
  async (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId } = req.params;
    if (!canEditWorkspaceContent(req.user!, workspaceId)) {
      return res.status(403).json({ error: "Forbidden: Insufficient permissions to update likeness consent" });
    }
    const approved = Boolean(req.body?.likenessConsentApproved);
    const updatedRaw = db.updateArtistDNA(workspaceId, {
      likenessConsentApproved: approved,
      likenessConsentUpdatedAt: new Date().toISOString(),
    });
    db.logActivity(
      workspaceId,
      req.user!.id,
      req.user!.email,
      "UPDATE_LIKENESS_CONSENT",
      "artist_dna",
      workspaceId,
      `Updated artist photo likeness consent to ${approved ? "granted" : "withdrawn"}`
    );
    await db.flushPersistence();
    return res.json({ success: true, artistDNA: sanitizeArtistDnaForClient(updatedRaw) });
  }
);

apiRouter.post(
  "/workspaces/:workspaceId/artist-dna/correction-requests",
  requireAuth,
  requireWorkspaceAccess,
  requireWorkspaceIdentity("artist"),
  async (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId } = req.params;
    if (!canEditWorkspaceContent(req.user!, workspaceId)) {
      return res.status(403).json({ error: "Forbidden: Insufficient permissions to submit correction requests" });
    }
    const fieldCheck = validateBoundedString(req.body?.field, "field", { required: true, maxLength: 80 });
    if (!fieldCheck.ok) return res.status(400).json({ error: fieldCheck.error });
    const valueCheck = validateBoundedString(req.body?.requestedValue, "requestedValue", { required: true, maxLength: 1000 });
    if (!valueCheck.ok) return res.status(400).json({ error: valueCheck.error });
    const noteCheck = validateBoundedString(req.body?.note, "note", { maxLength: 600 });
    if (!noteCheck.ok) return res.status(400).json({ error: noteCheck.error });

    const existing = db.getArtistDNA(workspaceId);
    const prevList = Array.isArray(existing?.factualCorrectionRequests) ? existing!.factualCorrectionRequests! : [];
    const reqRecord: ArtistDnaCorrectionRequest = {
      id: `corr_${crypto.randomUUID().slice(0, 8)}`,
      field: fieldCheck.value,
      currentValue: String(req.body?.currentValue || "").trim().slice(0, 400) || undefined,
      requestedValue: valueCheck.value,
      note: noteCheck.value || undefined,
      status: "pending",
      requestedBy: req.user!.email || req.user!.fullName || req.user!.id,
      requestedAt: new Date().toISOString(),
    };
    const updatedRaw = db.updateArtistDNA(workspaceId, {
      factualCorrectionRequests: [reqRecord, ...prevList].slice(0, 50),
    });
    db.logActivity(
      workspaceId,
      req.user!.id,
      req.user!.email,
      "SUBMIT_DNA_CORRECTION_REQUEST",
      "artist_dna",
      reqRecord.id,
      `Submitted factual correction request for '${fieldCheck.value}'`
    );
    await db.flushPersistence();
    emitAdminNotificationChange();
    return res.status(201).json({
      success: true,
      correctionRequest: reqRecord,
      artistDNA: sanitizeArtistDnaForClient(updatedRaw),
    });
  }
);

function retireLegacyWorkspaceRoute(req: AuthenticatedRequest, res: Response) {
  const workspace = db.getWorkspaceById(req.params.workspaceId);
  if (!workspace) return res.status(404).json({ error: "Workspace not found" });
  return res.status(workspace.identityType === "brand" ? 410 : 403).json({
    error: workspace.identityType === "brand"
      ? "Legacy Brand workspace capability is retired"
      : "Retired Brand workspace capability",
    code: workspace.identityType === "brand"
      ? "LEGACY_WORKSPACE_RETIRED"
      : "ARTIST_BRAND_ROUTE_UNAVAILABLE",
  });
}

apiRouter.use("/workspaces/:workspaceId/brand-dna", requireAuth, requireWorkspaceAccess, retireLegacyWorkspaceRoute);
apiRouter.use("/workspaces/:workspaceId/brand-os", requireAuth, requireWorkspaceAccess, retireLegacyWorkspaceRoute);
apiRouter.use("/workspaces/:workspaceId/business-documents", requireAuth, requireWorkspaceAccess, retireLegacyWorkspaceRoute);
apiRouter.use("/workspaces/:workspaceId/brand-creative", requireAuth, requireWorkspaceAccess, retireLegacyWorkspaceRoute);

// --- Retained legacy Brand DNA handlers are unreachable behind the retirement guard ---
apiRouter.get("/workspaces/:workspaceId/brand-dna", requireAuth, requireWorkspaceAccess, requireWorkspaceIdentity("brand"), (req: AuthenticatedRequest, res: Response) => {
  const dna = db.getBrandDNA(req.params.workspaceId);
  res.json({ brandDNA: dna });
});

const handleUpdateBrandDna = (req: AuthenticatedRequest, res: Response) => {
  if (!canEditWorkspaceContent(req.user!, req.params.workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Insufficient permissions to update Brand DNA" });
  }
  const body = req.body || {};
  if (body.identityType !== undefined && body.identityType !== "brand") {
    return res.status(403).json({ error: "Forbidden: Workspace identityType cannot be modified via Brand DNA" });
  }
  const logoCheck = validateAssetUrlField(body.logoUrl, "logoUrl");
  if (!logoCheck.ok) return res.status(400).json({ error: logoCheck.error });
  const websiteCheck = validateAssetUrlField(body.website, "website");
  if (!websiteCheck.ok) return res.status(400).json({ error: websiteCheck.error });
  if (typeof body.refs === "string" && body.refs.trim()) {
    for (const part of body.refs.split(/[\s,]+/).filter(Boolean)) {
      if ((part.includes("://") || part.startsWith("data:") || part.startsWith("javascript:") || part.startsWith("//") || part.startsWith("/uploads")) && !isSafeAssetUrl(part)) {
        return res.status(400).json({ error: "refs contains an unsafe URL scheme" });
      }
    }
  }
  for (const [field, maxLen] of [
    ["identity", 160],
    ["tagline", 280],
    ["description", 3000],
    ["positioning", 2000],
    ["audience", 1200],
    ["geographicMarket", 200],
    ["subIndustry", 160],
  ] as const) {
    const check = validateBoundedString(body[field], field, { maxLength: maxLen });
    if (!check.ok) return res.status(400).json({ error: check.error });
  }

  if (typeof body.publicSlug === "string" && body.publicSlug.trim()) {
    const cleanSlug = normalizeBrandPublicSlug(body.publicSlug);
    if (!cleanSlug || RESERVED_BRAND_PUBLIC_SLUGS.has(cleanSlug)) {
      return res.status(400).json({ error: "Please choose a valid, non-reserved public brand URL slug." });
    }
  }

  try {
    const updated = db.updateBrandDNA(req.params.workspaceId, body);
    res.json({ brandDNA: updated });
  } catch (err: any) {
    if (err?.code === "SLUG_CONFLICT") {
      return res.status(409).json({ error: err.message || "Public brand slug is already taken." });
    }
    res.status(400).json({ error: err.message || "Failed to update Brand DNA" });
  }
};

apiRouter.put("/workspaces/:workspaceId/brand-dna", requireAuth, requireWorkspaceAccess, requireWorkspaceIdentity("brand"), handleUpdateBrandDna);
apiRouter.patch("/workspaces/:workspaceId/brand-dna", requireAuth, requireWorkspaceAccess, requireWorkspaceIdentity("brand"), handleUpdateBrandDna);

// ==========================================
// PHASE 4: BRAND CREATIVE DEPARTMENT OS
// ==========================================

function computeWorkspaceBrandPlan(workspaceId: string) {
  const ws = db.getWorkspaceById(workspaceId)!;
  const planTier = resolveServerWorkspacePlan(ws, db.getWorkspaceEntitlements(workspaceId, true)?.effectiveTier);
  const brandCore = db.getBrandCore(workspaceId);
  const brandDNA = db.getBrandDNA(workspaceId);
  const products = db.getProducts(workspaceId);
  const milestones = db.getMilestones(workspaceId);
  const requests = db.getCreativeRequests(workspaceId);
  const jobs = db.getProductionJobs(workspaceId);
  const assets = db.getAssets(workspaceId);
  const creativeMemoryItems = db.getCreativeMemoryItems(workspaceId);
  return buildBrandCreativePlan({
    workspace: ws,
    brandCore,
    brandDNA,
    products,
    milestones,
    requests,
    jobs,
    assets,
    creativeMemoryItems,
    planTier,
    capabilities: [],
  });
}

apiRouter.get("/workspaces/:workspaceId/brand-os/taxonomy", requireAuth, requireWorkspaceAccess, requireWorkspaceIdentity("brand"), (_req: AuthenticatedRequest, res: Response) => {
  res.json({
    totalIndustries: BRAND_INDUSTRIES.length,
    industries: BRAND_INDUSTRIES,
    momentCategories: MOMENT_CATEGORIES,
  });
});

apiRouter.get("/workspaces/:workspaceId/brand-os/plan", requireAuth, requireWorkspaceAccess, requireWorkspaceIdentity("brand"), (req: AuthenticatedRequest, res: Response) => {
  try {
    const plan = computeWorkspaceBrandPlan(req.params.workspaceId);
    res.json({ plan });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to build Brand Creative OS plan" });
  }
});

apiRouter.post("/workspaces/:workspaceId/brand-os/opportunities/:opportunityId/decision", requireAuth, requireWorkspaceAccess, requireWorkspaceIdentity("brand"), (req: AuthenticatedRequest, res: Response) => {
  if (!canEditWorkspaceContent(req.user!, req.params.workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Insufficient permissions to manage Brand creative opportunities" });
  }
  const { workspaceId, opportunityId } = req.params;
  const resolvedAction: BrandOpportunityDecisionAction = (req.body?.action || req.body?.decision) as BrandOpportunityDecisionAction;
  const { deferredUntil, note, briefOverride, deadline, budget, assignedStudio, momentId } = req.body || {};
  const validActions: BrandOpportunityDecisionAction[] = ["pursue", "plan", "defer", "dismiss", "restore"];
  if (!validActions.includes(resolvedAction)) {
    return res.status(400).json({ error: "action must be one of pursue, plan, defer, dismiss, or restore" });
  }

  const plan = computeWorkspaceBrandPlan(workspaceId);
  const opp = plan.creativeOpportunities.find((o) => o.key === opportunityId || (o as any).id === opportunityId);
  if (!opp) {
    return res.status(404).json({ error: "Creative opportunity not found in this workspace" });
  }

  if (deferredUntil !== undefined && deferredUntil !== "") {
    const dateCheck = validateBrandMomentDate(deferredUntil, { required: false });
    if (!dateCheck.ok) {
      return res.status(400).json({ error: (dateCheck as { ok: false; error: string }).error });
    }
  }
  const noteCheck = validateBoundedString(note, "note", { maxLength: 1000 });
  if (!noteCheck.ok) return res.status(400).json({ error: noteCheck.error });

  const dna = db.getBrandDNA(workspaceId);
  const existingStates = { ...((dna?.preferences?.opportunityStates as Record<string, any>) || {}) };

  if (resolvedAction === "pursue") {
    if (["requested", "in_production", "awaiting_review", "revision_requested"].includes(opp.status)) {
      return res.status(409).json({
        error: `Opportunity '${opp.title}' already has an active production request in progress.`,
        code: "DUPLICATE_ACTIVE_OPPORTUNITY_REQUEST",
      });
    }
    const momentIdToCheck = opp.linkedMomentId || momentId;
    const linkedMoment = momentIdToCheck
      ? db.getMilestones(workspaceId).find((m) => m.id === momentIdToCheck && !m.releaseId)
      : undefined;
    if (linkedMoment && linkedMoment.status === "cancelled") {
      return res.status(400).json({
        error: "Cannot commission creative production for a cancelled Business Moment.",
        code: "CANCELLED_MOMENT_COMMISSION_BLOCKED",
      });
    }
    const linkedProduct = opp.linkedProductId
      ? db.getProductById(opp.linkedProductId, workspaceId)
      : undefined;

    const rawBrief =
      typeof briefOverride === "string" && briefOverride.trim()
        ? briefOverride.trim()
        : `${opp.title}: ${opp.rationale}\nTarget Format: ${opp.format}\nPlatforms: ${opp.recommendedPlatforms.join(", ")}\n${opp.briefHint}`;

    const tokens = extractBrandTokenSnapshot(db.getBrandCore(workspaceId), dna, db.getWorkspaceById(workspaceId));
    const grounded = buildGroundedBrandRequestBrief({
      rawBrief,
      tokens,
      product: linkedProduct,
      moment: linkedMoment,
    });

    const ws = db.getWorkspaceById(workspaceId)!;
    const entitlements = db.getWorkspaceEntitlements(workspaceId, true);
    if (entitlements) {
      const usage = db.getWorkspaceUsageMetrics(workspaceId);
      if (usage.requestsUsedThisCycle >= entitlements.limits.productionRequests) {
        return res.status(429).json({
          error: `Monthly studio brief allowance reached (${usage.requestsUsedThisCycle}/${entitlements.limits.productionRequests}) on your current plan. Upgrade to Pro for expanded brief volume.`,
          code: "PRODUCTION_REQUEST_QUOTA_EXCEEDED",
        });
      }
    }
    const serverEntitlement =
      entitlements?.effectivePlanCode || resolveServerWorkspacePlan(ws, entitlements?.effectiveTier);
    const parsedBudget = Number(budget);
    const safeBudget = Number.isFinite(parsedBudget) && parsedBudget >= 0 ? parsedBudget : 0;

    const creativeRequest = db.createCreativeRequest(workspaceId, {
      userId: req.user!.id,
      serviceId: opp.serviceId,
      serviceName: opp.serviceName,
      budget: safeBudget,
      currency: "USD",
      deadline: deadline || linkedMoment?.targetDate || "Flexible",
      briefDetails: grounded.enrichedBrief,
      status: "pending",
      title: opp.title,
      description: grounded.enrichedBrief,
      requestType: opp.requestType,
      momentId: linkedMoment?.id,
      productId: linkedProduct?.id,
      brandOpportunityKey: opp.key,
      brandTokenSnapshot: tokens,
      metadata: {
        ...grounded.metadata,
        brandOpportunityKey: opp.key,
        brandTokenSnapshot: tokens,
      },
      priority: "medium",
      membershipEntitlement: serverEntitlement,
      lifecycleStatus: "SUBMITTED",
      assignedStudio: assignedStudio || opp.assignedStudio,
      revisionCount: 0,
      approvals: [],
      deliverableIds: [],
      updatedAt: new Date().toISOString(),
    } as any);

    const job = db.createProductionJob(workspaceId, {
      requestId: creativeRequest.id,
      userId: req.user!.id,
      customerName: req.user!.fullName || "Customer",
      customerEmail: req.user!.email,
      identity: "brand",
      momentId: linkedMoment?.id,
      productId: linkedProduct?.id,
      brandOpportunityKey: opp.key,
      metadata: {
        ...grounded.metadata,
        brandOpportunityKey: opp.key,
      },
      serviceId: opp.serviceId,
      serviceName: opp.serviceName,
      deliverables: [],
      assignedStudio: (assignedStudio || opp.assignedStudio || "content") as any,
      assignedProducer: "Dare Balogun",
      priority: "medium",
      dueDate: deadline || linkedMoment?.targetDate || "Flexible",
      status: "SUBMITTED",
      internalNotes: "New studio request created from Brand Creative OS opportunity.",
      clientVisibleNotes: "Your Brand Creative request has been received and queued for production.",
      revisions: [],
      approvals: [],
    } as any);

    delete existingStates[opp.key];
    db.updateBrandDNA(workspaceId, {
      preferences: {
        ...(dna?.preferences || {}),
        opportunityStates: existingStates,
      },
    });

    db.logActivity(
      workspaceId,
      req.user!.id,
      req.user!.email,
      "PURSUE_BRAND_OPPORTUNITY",
      "creative_request",
      creativeRequest.id,
      `Commissioned Brand opportunity '${opp.title}'`
    );

    const updatedPlan = computeWorkspaceBrandPlan(workspaceId);
    const isAdmin = isFullSystemAdmin(req.user!.systemRole);
    return res.status(200).json({
      plan: updatedPlan,
      request: creativeRequest,
      creativeRequest,
      job: isAdmin ? job : sanitizeJobForClient(job),
      productionJob: isAdmin ? job : sanitizeJobForClient(job),
      opportunity: updatedPlan.creativeOpportunities.find((o) => o.key === opp.key) || { ...opp, status: "commissioned" },
    });
  }

  if (resolvedAction === "restore") {
    delete existingStates[opp.key];
  } else {
    const mappedStatus = resolvedAction === "plan" ? "planned" : resolvedAction === "defer" ? "deferred" : "dismissed";
    existingStates[opp.key] = {
      status: mappedStatus,
      ...(deferredUntil ? { deferredUntil: String(deferredUntil).trim() } : {}),
      ...(noteCheck.value ? { note: noteCheck.value } : {}),
      updatedAt: new Date().toISOString(),
    };
  }

  db.updateBrandDNA(workspaceId, {
    preferences: {
      ...(dna?.preferences || {}),
      opportunityStates: existingStates,
    },
  });

  const updatedPlan = computeWorkspaceBrandPlan(workspaceId);
  const updatedOpp = updatedPlan.creativeOpportunities.find((o) => o.key === opp.key);
  return res.json({
    plan: updatedPlan,
    opportunity: updatedOpp || {
      ...opp,
      status: resolvedAction === "restore" ? "open" : resolvedAction === "plan" ? "planned" : resolvedAction === "defer" ? "deferred" : "dismissed",
    },
  });
});

apiRouter.get("/workspaces/:workspaceId/brand-os/moments", requireAuth, requireWorkspaceAccess, requireWorkspaceIdentity("brand"), (req: AuthenticatedRequest, res: Response) => {
  const plan = computeWorkspaceBrandPlan(req.params.workspaceId);
  res.json({ moments: plan.moments });
});

apiRouter.post("/workspaces/:workspaceId/brand-os/moments", requireAuth, requireWorkspaceAccess, requireWorkspaceIdentity("brand"), (req: AuthenticatedRequest, res: Response) => {
  if (!canEditWorkspaceContent(req.user!, req.params.workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Insufficient permissions to create Business Moments" });
  }
  const { workspaceId } = req.params;
  const { title, targetDate, momentCategory, recurrence, linkedProductId, notes, deliverables, projectId } = req.body || {};

  const titleCheck = validateBoundedString(title, "Business Moment title", { required: true, maxLength: 200 });
  if (!titleCheck.ok) return res.status(400).json({ error: titleCheck.error });

  const dateCheck = validateBrandMomentDate(targetDate, { required: true });
  if (!dateCheck.ok) return res.status(400).json({ error: (dateCheck as { ok: false; error: string }).error });

  const category: BrandMomentCategory =
    momentCategory && MOMENT_CATEGORIES.includes(momentCategory) ? momentCategory : "business_milestone";

  if (linkedProductId) {
    const prod = db.getProductById(String(linkedProductId), workspaceId);
    if (!prod) return res.status(404).json({ error: "Linked product not found in this workspace" });
  }

  if (projectId !== undefined && projectId !== null && projectId !== "") {
    if (typeof projectId !== "string") {
      return res.status(400).json({ error: "Invalid projectId" });
    }
    const projRefCheck = validateWorkspaceEntityReferences(workspaceId, { projectId });
    if (!projRefCheck.ok) {
      return res.status(projRefCheck.status).json({ error: projRefCheck.error });
    }
  }

  const notesCheck = validateBoundedString(notes, "notes", { maxLength: 2000 });
  if (!notesCheck.ok) return res.status(400).json({ error: notesCheck.error });

  const milestone = db.createMilestone(workspaceId, {
    title: titleCheck.value,
    targetDate: dateCheck.value!,
    projectId: typeof projectId === "string" && projectId ? projectId : undefined,
    status: "pending",
    deliverables: Array.isArray(deliverables) ? deliverables.slice(0, 20).map((d) => String(d).slice(0, 160)) : [],
    notes: notesCheck.value || "",
    completed: false,
    momentCategory: category,
    recurrence: recurrence || "one_time",
    linkedProductId: linkedProductId || undefined,
  });

  db.logActivity(workspaceId, req.user!.id, req.user!.email, "CREATE_BRAND_MOMENT", "milestone", milestone.id, `Scheduled Business Moment '${milestone.title}' for ${milestone.targetDate}`);

  const plan = computeWorkspaceBrandPlan(workspaceId);
  res.status(201).json({ moment: plan.moments.find((m) => m.id === milestone.id) || milestone, plan });
});

apiRouter.patch("/workspaces/:workspaceId/brand-os/moments/:milestoneId", requireAuth, requireWorkspaceAccess, requireWorkspaceIdentity("brand"), (req: AuthenticatedRequest, res: Response) => {
  if (!canEditWorkspaceContent(req.user!, req.params.workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Insufficient permissions to update Business Moments" });
  }
  const { workspaceId, milestoneId } = req.params;
  const existing = db.getMilestones(workspaceId).find((m) => m.id === milestoneId && !m.releaseId);
  if (!existing) {
    return res.status(404).json({ error: "Business Moment not found in this workspace" });
  }

  const { title, targetDate, status, postponedReason, notes, momentCategory, recurrence, linkedProductId } = req.body || {};
  const patch: Record<string, any> = {};

  if (title !== undefined) {
    const titleCheck = validateBoundedString(title, "Business Moment title", { required: true, maxLength: 200 });
    if (!titleCheck.ok) return res.status(400).json({ error: titleCheck.error });
    patch.title = titleCheck.value;
  }

  let hasNewTargetDate = false;
  if (targetDate !== undefined) {
    const dateCheck = validateBrandMomentDate(targetDate, { required: true });
    if (!dateCheck.ok) return res.status(400).json({ error: (dateCheck as { ok: false; error: string }).error });
    patch.targetDate = dateCheck.value;
    hasNewTargetDate = dateCheck.value !== existing.targetDate;
  }

  if (status !== undefined) {
    const transitionCheck = isValidBrandMomentTransition(existing.status, status, { hasNewTargetDate, targetDate: patch.targetDate, postponedReason });
    if (!transitionCheck.ok) {
      return res.status(400).json({
        error: transitionCheck.error || transitionCheck.reason,
        code: "ILLEGAL_STATUS_TRANSITION",
      });
    }
    patch.status = status;
    if (status === "postponed" || (hasNewTargetDate && existing.targetDate)) {
      patch.previousTargetDate = existing.targetDate;
    }
    if (status === "achieved") {
      patch.completed = true;
    } else {
      patch.completed = false;
    }
    if (status === "cancelled") {
      patch.cancelledAt = new Date().toISOString();
    }
  } else if (hasNewTargetDate && existing.targetDate) {
    patch.previousTargetDate = existing.targetDate;
  }

  if (postponedReason !== undefined) {
    const reasonCheck = validateBoundedString(postponedReason, "postponedReason", { maxLength: 600 });
    if (!reasonCheck.ok) return res.status(400).json({ error: reasonCheck.error });
    patch.postponedReason = reasonCheck.value;
  }

  if (notes !== undefined) {
    const notesCheck = validateBoundedString(notes, "notes", { maxLength: 2000 });
    if (!notesCheck.ok) return res.status(400).json({ error: notesCheck.error });
    patch.notes = notesCheck.value;
  }

  if (momentCategory !== undefined) {
    if (!MOMENT_CATEGORIES.includes(momentCategory)) {
      return res.status(400).json({ error: "Invalid momentCategory" });
    }
    patch.momentCategory = momentCategory;
  }

  if (recurrence !== undefined) patch.recurrence = recurrence;

  if (linkedProductId !== undefined) {
    if (linkedProductId) {
      const prod = db.getProductById(String(linkedProductId), workspaceId);
      if (!prod) return res.status(404).json({ error: "Linked product not found in this workspace" });
      patch.linkedProductId = prod.id;
    } else {
      patch.linkedProductId = undefined;
    }
  }

  const updated = db.updateMilestone(milestoneId, workspaceId, patch);
  const plan = computeWorkspaceBrandPlan(workspaceId);
  res.json({ moment: plan.moments.find((m) => m.id === updated.id) || updated, plan });
});

apiRouter.delete("/workspaces/:workspaceId/brand-os/moments/:milestoneId", requireAuth, requireWorkspaceAccess, requireWorkspaceIdentity("brand"), (req: AuthenticatedRequest, res: Response) => {
  if (!canDeleteWorkspaceContent(req.user!, req.params.workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Insufficient permissions to delete Business Moments" });
  }
  const { workspaceId, milestoneId } = req.params;
  const existing = db.getMilestones(workspaceId).find((m) => m.id === milestoneId && !m.releaseId);
  if (!existing) {
    return res.status(404).json({ error: "Business Moment not found in this workspace" });
  }
  db.deleteMilestone(milestoneId, workspaceId);
  const plan = computeWorkspaceBrandPlan(workspaceId);
  res.json({ success: true, deleted: true, plan });
});

const handleBrandAiRecommendations = async (req: AuthenticatedRequest, res: Response) => {
  const { workspaceId } = req.params;
  if (!canEditWorkspaceContent(req.user!, workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Insufficient permissions to generate Brand AI recommendations" });
  }
  const focus = typeof (req.body?.focus ?? req.query?.focus) === "string"
    ? String(req.body?.focus ?? req.query?.focus).slice(0, 300)
    : undefined;

  try {
    const plan = computeWorkspaceBrandPlan(workspaceId);
    const fallback = buildGroundedBrandStrategyFallback(plan, focus);
    const artDirection = evaluateBriefDirection(workspaceId, {
      title: focus || plan.brandProfile.brandName,
      briefText: `${plan.brandProfile.industryLabel} ${plan.brandProfile.tagline || ""} ${focus || ""}`.trim(),
      serviceType: "brand_identity",
    });
    const buildReturnPayload = (rec: any) => ({
      success: true,
      recommendations: { ...rec, artDirection },
      recommendation: {
        ...rec,
        artDirection,
        statusSummary: rec.positioningStatement || rec.tagline || "Brand Creative Strategy",
        topOpportunities: rec.recommendations || [],
        immediateAction: rec.actionableSteps?.[0] || "Pursue your top recommended opportunity",
        productionGuidelines: rec.actionableSteps || [],
      },
      industry: plan.brandProfile.industry,
    });

    const ai = getGeminiClient();
    if (!ai) {
      return res.json(buildReturnPayload(fallback));
    }

    try {
      const prompt = `You are KeedoHub's Brand Creative Director. Provide grounded, practical creative recommendations for this Brand workspace ONLY using the real workspace facts below. Do not invent fake products, metrics, or approvals.
Brand: ${plan.brandProfile.brandName}
Industry: ${plan.brandProfile.industryLabel} ${plan.brandProfile.subIndustry ? `(${plan.brandProfile.subIndustry})` : ""}
Market: ${plan.brandProfile.geographicMarket || "Unspecified"}
Audience: ${plan.brandProfile.audience || "Unspecified"}
Voice: ${plan.brandProfile.voiceTraits.join(", ") || "Unspecified"}
Avoid: ${plan.brandProfile.thingsToAvoid.join(", ") || "None"}
Products: ${plan.products.map((p) => p.name).join(", ") || "None yet"}
Upcoming Moments: ${plan.moments.filter((m) => m.status !== "cancelled" && m.status !== "achieved").map((m) => `${m.title} (${m.targetDate}, ${m.creativeCoverageStatus})`).join("; ") || "None scheduled"}
Top Suggested Opportunities: ${plan.creativeOpportunities.slice(0, 4).map((o) => `${o.key}: ${o.title} [${o.status}]`).join("; ")}
Readiness Missing: ${plan.readiness.missingItems.join(", ") || "None"}
Recommended Composition Family: ${artDirection.composition.recommended.family.name} (${artDirection.composition.recommended.rationale.join(" ")})
Anti-Repetition Notes: ${artDirection.antiRepetition.explanations[0] || "Distinct"}
Focus: ${focus || "General Creative Operations"}

Return strictly valid JSON:
{
  "tagline": "string",
  "positioningStatement": "string",
  "suggestedTraits": ["string"],
  "recommendations": [{ "priority": "high" | "medium", "title": "string", "rationale": "string", "opportunityKey": "string?", "actionType": "string" }],
  "actionableSteps": ["string"]
}`;
      const response = await generateGeminiContent({
        taskId: "legacy_brand_ai_assist",
        workspaceId,
        allowOpenAiFallback: false,
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        config: {
          responseMimeType: "application/json",
          temperature: 0.4,
        },
      });
      const parsed = JSON.parse(response.text || "{}");
      return res.json(
        buildReturnPayload({
          ...fallback,
          source: "gemini-brand-creative-os",
          tagline: parsed.tagline || fallback.tagline,
          positioningStatement: parsed.positioningStatement || fallback.positioningStatement,
          suggestedTraits: Array.isArray(parsed.suggestedTraits) && parsed.suggestedTraits.length ? parsed.suggestedTraits : fallback.suggestedTraits,
          recommendations: Array.isArray(parsed.recommendations) && parsed.recommendations.length ? parsed.recommendations : fallback.recommendations,
          actionableSteps: Array.isArray(parsed.actionableSteps) && parsed.actionableSteps.length ? parsed.actionableSteps : fallback.actionableSteps,
        })
      );
    } catch (_aiErr) {
      return res.json(buildReturnPayload(fallback));
    }
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to generate Brand Creative recommendations" });
  }
};

apiRouter.get("/workspaces/:workspaceId/brand-os/ai-recommendations", requireAuth, requireWorkspaceAccess, requireWorkspaceIdentity("brand"), aiRateLimit, handleBrandAiRecommendations);
apiRouter.post("/workspaces/:workspaceId/brand-os/ai-recommendations", requireAuth, requireWorkspaceAccess, requireWorkspaceIdentity("brand"), aiRateLimit, handleBrandAiRecommendations);

// --- Products & Services Routes (Strictly Brand Workspaces) ---
apiRouter.get("/workspaces/:workspaceId/products", requireAuth, requireWorkspaceAccess, requireWorkspaceIdentity("brand"), (req: AuthenticatedRequest, res: Response) => {
  const products = db.getProducts(req.params.workspaceId);
  res.json({ products });
});

apiRouter.post("/workspaces/:workspaceId/products", requireAuth, requireWorkspaceAccess, requireWorkspaceIdentity("brand"), (req: AuthenticatedRequest, res: Response) => {
  if (!canEditWorkspaceContent(req.user!, req.params.workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Insufficient permissions to create products" });
  }
  const { name, type, tagline, description, category, pricing, targetAudience, keyFeatures, benefits, uniqueSellingPoints, heroImageUrl, status, launchDate } = req.body || {};
  if (!name) {
    return res.status(400).json({ error: "Product name is required" });
  }
  const heroCheck = validateAssetUrlField(heroImageUrl, "heroImageUrl");
  if (!heroCheck.ok) return res.status(400).json({ error: heroCheck.error });

  const product = db.createProduct(req.params.workspaceId, {
    name,
    type: type || "product",
    tagline: tagline || "",
    description: description || "",
    category: category || "General",
    pricing: pricing || { amount: 0, currency: "USD", billingInterval: "one_time" },
    targetAudience: targetAudience || "",
    keyFeatures: keyFeatures || [],
    benefits: benefits || [],
    uniqueSellingPoints: uniqueSellingPoints || [],
    heroImageUrl: heroCheck.value || "",
    status: status || "draft",
    launchDate: launchDate || "",
  });

  db.logActivity(
    req.params.workspaceId,
    req.user!.id,
    req.user!.email,
    "CREATE_PRODUCT",
    "product",
    product.id,
    `Added product: ${name}`
  );

  res.status(201).json({ product });
});

apiRouter.put("/workspaces/:workspaceId/products/:productId", requireAuth, requireWorkspaceAccess, requireWorkspaceIdentity("brand"), (req: AuthenticatedRequest, res: Response) => {
  if (!canEditWorkspaceContent(req.user!, req.params.workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Insufficient permissions to update products" });
  }
  const heroCheck = validateAssetUrlField(req.body?.heroImageUrl, "heroImageUrl");
  if (!heroCheck.ok) return res.status(400).json({ error: heroCheck.error });
  try {
    const updated = db.updateProduct(req.params.productId, req.params.workspaceId, req.body);
    res.json({ product: updated });
  } catch (err: any) {
    res.status(400).json({ error: err.message || "Failed to update product" });
  }
});

apiRouter.delete("/workspaces/:workspaceId/products/:productId", requireAuth, requireWorkspaceAccess, requireWorkspaceIdentity("brand"), (req: AuthenticatedRequest, res: Response) => {
  if (!canDeleteWorkspaceContent(req.user!, req.params.workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Insufficient permissions to delete products" });
  }
  const success = db.deleteProduct(req.params.productId, req.params.workspaceId);
  if (!success) return res.status(404).json({ error: "Product not found" });
  res.json({ message: "Product deleted successfully" });
});

// --- Campaigns Routes ---
// Phase 1: legacy campaign READS remain for legacy data compatibility.
// Campaign writes are DEPRECATED (410 + migration hint) — new work belongs in Projects.
apiRouter.get("/workspaces/:workspaceId/campaigns", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  const campaigns = db.getCampaigns(req.params.workspaceId);
  res.json({ campaigns });
});

apiRouter.post("/workspaces/:workspaceId/campaigns", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  void req;
  return res.status(410).json({ error: "Campaign creation is deprecated. Create a Project instead; legacy campaigns migrate via /api/workspaces/:workspaceId/campaigns/:campaignId/migrate." });
});

apiRouter.put("/workspaces/:workspaceId/campaigns/:campaignId", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  void req;
  return res.status(410).json({ error: "Campaign editing is deprecated. Migrate this campaign to a Project first." });
});

apiRouter.delete("/workspaces/:workspaceId/campaigns/:campaignId", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  void req;
  return res.status(410).json({ error: "Campaign deletion is deprecated. Legacy campaign data is never destroyed — migrate to a Project via /api/workspaces/:workspaceId/campaigns/:campaignId/migrate." });
});

// --- Content Pillars Routes ---
apiRouter.get("/workspaces/:workspaceId/content-pillars", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  const pillars = db.getContentPillars(req.params.workspaceId);
  res.json({ contentPillars: pillars });
});

apiRouter.post("/workspaces/:workspaceId/content-pillars", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  if (!canEditWorkspaceContent(req.user!, req.params.workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Insufficient permissions to create content pillars" });
  }
  const { name, description, color, icon, targetRatio } = req.body;
  if (!name) return res.status(400).json({ error: "Pillar name is required" });

  const pillar = db.createContentPillar(req.params.workspaceId, {
    name,
    description,
    color,
    icon,
    targetRatio: targetRatio !== undefined ? Number(targetRatio) : 20,
  });

  db.logActivity(
    req.params.workspaceId,
    req.user!.id,
    req.user!.email,
    "CREATE_PILLAR",
    "content_pillar",
    pillar.id,
    `Added content pillar: "${name}"`
  );

  res.status(201).json({ contentPillar: pillar });
});

apiRouter.put("/workspaces/:workspaceId/content-pillars/:pillarId", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  if (!canEditWorkspaceContent(req.user!, req.params.workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Insufficient permissions to update content pillars" });
  }
  try {
    const updated = db.updateContentPillar(req.params.pillarId, req.params.workspaceId, req.body);
    res.json({ contentPillar: updated });
  } catch (err: any) {
    res.status(400).json({ error: err.message || "Failed to update content pillar" });
  }
});

apiRouter.delete("/workspaces/:workspaceId/content-pillars/:pillarId", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  if (!canDeleteWorkspaceContent(req.user!, req.params.workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Insufficient permissions to delete content pillars" });
  }
  const success = db.deleteContentPillar(req.params.pillarId, req.params.workspaceId);
  if (!success) return res.status(404).json({ error: "Content pillar not found" });
  res.json({ message: "Content pillar deleted successfully" });
});

// --- Business Documents Routes (Strictly Brand Workspaces) ---
apiRouter.get("/workspaces/:workspaceId/business-documents", requireAuth, requireWorkspaceAccess, requireWorkspaceIdentity("brand"), (req: AuthenticatedRequest, res: Response) => {
  const documents = db.getBusinessDocuments(req.params.workspaceId);
  res.json({ documents });
});

apiRouter.get("/workspaces/:workspaceId/business-documents/:documentId", requireAuth, requireWorkspaceAccess, requireWorkspaceIdentity("brand"), (req: AuthenticatedRequest, res: Response) => {
  const document = db.getBusinessDocumentById(req.params.documentId, req.params.workspaceId);
  if (!document) return res.status(404).json({ error: "Document not found" });
  res.json({ document });
});

apiRouter.post("/workspaces/:workspaceId/business-documents", requireAuth, requireWorkspaceAccess, requireWorkspaceIdentity("brand"), (req: AuthenticatedRequest, res: Response) => {
  if (!canEditWorkspaceContent(req.user!, req.params.workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Insufficient permissions to create business documents" });
  }
  const { documentType, title, status, recipientName, recipientCompany, recipientEmail, content } = req.body;
  if (!documentType || !title) {
    return res.status(400).json({ error: "Document type and title are required" });
  }
  try {
    const doc = db.createBusinessDocument(req.params.workspaceId, {
      documentType,
      title,
      status,
      recipientName,
      recipientCompany,
      recipientEmail,
      content,
      createdBy: req.user!.id,
    });
    res.status(201).json({ document: doc });
  } catch (err: any) {
    res.status(400).json({ error: err.message || "Failed to create document" });
  }
});

apiRouter.put("/workspaces/:workspaceId/business-documents/:documentId", requireAuth, requireWorkspaceAccess, requireWorkspaceIdentity("brand"), (req: AuthenticatedRequest, res: Response) => {
  if (!canEditWorkspaceContent(req.user!, req.params.workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Insufficient permissions to update business documents" });
  }
  try {
    const updated = db.updateBusinessDocument(req.params.documentId, req.params.workspaceId, req.body);
    res.json({ document: updated });
  } catch (err: any) {
    res.status(400).json({ error: err.message || "Failed to update document" });
  }
});

apiRouter.delete("/workspaces/:workspaceId/business-documents/:documentId", requireAuth, requireWorkspaceAccess, requireWorkspaceIdentity("brand"), (req: AuthenticatedRequest, res: Response) => {
  if (!canDeleteWorkspaceContent(req.user!, req.params.workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Insufficient permissions to delete business documents" });
  }
  const success = db.deleteBusinessDocument(req.params.documentId, req.params.workspaceId);
  if (!success) return res.status(404).json({ error: "Document not found" });
  res.json({ message: "Document deleted successfully" });
});

// --- Content Items Routes ---
apiRouter.get("/workspaces/:workspaceId/content-items", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  const contentItems = db.getContentItems(req.params.workspaceId);
  res.json({ contentItems });
});

apiRouter.post("/workspaces/:workspaceId/content-items", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  if (!canEditWorkspaceContent(req.user!, req.params.workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Insufficient permissions to create content items" });
  }
  const { 
    title, platform, contentType, concept, hook, captionHook, copy, caption,
    soundSnippet, scheduledDate, scheduledTime, cta, notes, status, priority, 
    releaseId, releaseTitle, campaignId, campaignTitle, projectId, productId, productName,
    contentPillar, assetId, assetIds, aiMetadata 
  } = req.body;

  if (!title || !platform) {
    return res.status(400).json({ error: "Title and platform are required" });
  }
  const refCheck = validateWorkspaceEntityReferences(req.params.workspaceId, {
    projectId,
    releaseId,
    campaignId,
    productId,
    assetId,
    assetIds,
  });
  if (!refCheck.ok) {
    return res.status(refCheck.status).json({ error: refCheck.error });
  }
  const perfCheck = sanitizeContentPerformancePayload(req.body);
  if ("error" in perfCheck) {
    return res.status(400).json({ error: perfCheck.error });
  }

  const item = db.createContentItem(req.params.workspaceId, {
    title,
    platform,
    contentType: contentType || "Post",
    concept: concept || "",
    hook: hook || captionHook || "",
    captionHook: captionHook || hook || "",
    copy: copy || caption || "",
    caption: caption || copy || "",
    soundSnippet,
    scheduledDate: scheduledDate || new Date().toISOString().split("T")[0],
    scheduledTime: scheduledTime || "12:00",
    cta,
    notes,
    status: status || "idea",
    priority: priority || "MEDIUM",
    releaseId,
    releaseTitle,
    campaignId,
    campaignTitle,
    projectId,
    productId,
    productName,
    contentPillar,
    assetId,
    assetIds,
    aiMetadata,
    ...(perfCheck.publicationUrl !== undefined ? { publicationUrl: perfCheck.publicationUrl } : {}),
    ...(perfCheck.platformFormat !== undefined ? { platformFormat: perfCheck.platformFormat } : {}),
    ...(perfCheck.publishedAt !== undefined ? { publishedAt: perfCheck.publishedAt } : {}),
    ...(perfCheck.performanceLog !== undefined ? { performanceLog: perfCheck.performanceLog } : {}),
  });

  db.logActivity(
    req.params.workspaceId,
    req.user!.id,
    req.user!.email,
    "CREATE_CONTENT",
    "content_item",
    item.id,
    `Created ${platform} content: "${title}" (${status || 'idea'})`
  );

  res.status(201).json({ contentItem: item });
});

apiRouter.post("/workspaces/:workspaceId/content-items/batch", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  if (!isFullSystemAdmin(req.user!.systemRole)) {
    return res.status(403).json({
      error: "Forbidden: Content Engine batch planning is restricted to KeedoHub Studio staff.",
      code: "CONTENT_ENGINE_ADMIN_ONLY",
    });
  }
  const { items } = req.body;
  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: "Items array is required" });
  }
  if (items.length > 50) {
    return res.status(400).json({ error: "Batch content items cannot exceed 50 records" });
  }

  const createdItems = db.createContentItemsBatch(req.params.workspaceId, items);

  db.logActivity(
    req.params.workspaceId,
    req.user!.id,
    req.user!.email,
    "BATCH_CREATE_CONTENT",
    "content_item",
    createdItems[0]?.id || "",
    `Batch created ${createdItems.length} content items`
  );

  res.status(201).json({ contentItems: createdItems });
});

apiRouter.post("/workspaces/:workspaceId/content-items/:itemId/duplicate", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  if (!isFullSystemAdmin(req.user!.systemRole)) {
    return res.status(403).json({
      error: "Forbidden: Content Engine duplication is restricted to KeedoHub Studio staff.",
      code: "CONTENT_ENGINE_ADMIN_ONLY",
    });
  }
  try {
    const duplicated = db.duplicateContentItem(req.params.itemId, req.params.workspaceId);
    db.logActivity(
      req.params.workspaceId,
      req.user!.id,
      req.user!.email,
      "DUPLICATE_CONTENT",
      "content_item",
      duplicated.id,
      `Duplicated content item: "${duplicated.title}"`
    );
    res.status(201).json({ contentItem: duplicated });
  } catch (err: any) {
    res.status(400).json({ error: err.message || "Failed to duplicate content item" });
  }
});

apiRouter.put("/workspaces/:workspaceId/content-items/:itemId", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  if (!canEditWorkspaceContent(req.user!, req.params.workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Insufficient permissions to update content items" });
  }
  const perfCheck = sanitizeContentPerformancePayload(req.body);
  if ("error" in perfCheck) {
    return res.status(400).json({ error: perfCheck.error });
  }
  try {
    const nextUpdates = {
      ...req.body,
      ...(req.body?.publicationUrl !== undefined ? { publicationUrl: perfCheck.publicationUrl } : {}),
      ...(req.body?.platformFormat !== undefined ? { platformFormat: perfCheck.platformFormat } : {}),
      ...(req.body?.publishedAt !== undefined ? { publishedAt: perfCheck.publishedAt } : {}),
      ...(req.body?.performanceLog !== undefined ? { performanceLog: perfCheck.performanceLog } : {}),
    };
    const updated = db.updateContentItem(req.params.itemId, req.params.workspaceId, nextUpdates);
    res.json({ contentItem: updated });
  } catch (err: any) {
    res.status(400).json({ error: err.message || "Failed to update content item" });
  }
});

apiRouter.delete("/workspaces/:workspaceId/content-items/:itemId", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  if (!canDeleteWorkspaceContent(req.user!, req.params.workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Insufficient permissions to delete content items" });
  }
  const success = db.deleteContentItem(req.params.itemId, req.params.workspaceId);
  if (!success) return res.status(404).json({ error: "Content item not found" });
  res.json({ message: "Content item deleted successfully" });
});

function computeWorkspaceContentGaps(workspaceId: string) {
  const ws = db.getWorkspaceById(workspaceId);
  const isArtist = ws?.identityType === "artist";
  const releases = isArtist ? db.getReleases(workspaceId) : [];
  const campaigns = db.getCampaigns(workspaceId).filter((c) => !c.projectId);
  const assets = db.getAssets(workspaceId);
  const contentItems = db.getContentItems(workspaceId);
  const pillars = db.getContentPillars(workspaceId);
  const brandCore = ws?.identityType === "brand" ? db.getBrandCore(workspaceId) : undefined;

  const studioItems = isArtist ? db.getArtistContentItems(workspaceId) : [];

  const gaps: any[] = [];
  const qualityIssues: any[] = [];

  // 1. Release Gaps Check
  releases.forEach((rel) => {
    const relItems = contentItems.filter((c) => c.releaseId === rel.id);
    const relStudioItems = studioItems.filter((si: any) => si.releaseId === rel.id);
    const relDate = rel.releaseDate ? new Date(rel.releaseDate) : null;
    const now = new Date();
    const relAccess = evaluateReleaseCampaignAccess({ workspaceId, release: rel });
    const kitDeliverables = Array.isArray((rel as any).campaignPackage?.deliverables)
      ? (rel as any).campaignPackage.deliverables
      : [];
    const hasActivatedKit = relAccess.unlocked || kitDeliverables.length > 0;
    const kitHasPhase = (matcher: (phase: string, dayOffset: number | null) => boolean) =>
      kitDeliverables.some((d: any) => {
        const phase = String(d?.phase || d?.stage || d?.category || "").toLowerCase();
        const dayOffset = typeof d?.dayOffset === "number" ? d.dayOffset : null;
        return matcher(phase, dayOffset);
      });

    // Check Pre-Release
    const hasPreRelease =
      hasActivatedKit ||
      relStudioItems.length > 0 ||
      kitHasPhase((phase, dayOffset) => phase.includes("pre") || phase.includes("teaser") || (dayOffset !== null && dayOffset < 0)) ||
      relItems.some((c) => {
        if (!c.scheduledDate || !relDate) return false;
        return new Date(c.scheduledDate) < relDate;
      });
    if (!hasPreRelease && relDate && relDate > now) {
      const whatIsMissing = `Zero teaser, studio memo, or artwork reveal content scheduled before ${rel.releaseDate}.`;
      gaps.push({
        id: `gap_pre_${rel.id}`,
        type: 'release_content',
        title: `No Pre-Release Teaser for "${rel.title}"`,
        description: whatIsMissing,
        entityType: 'release',
        entityId: rel.id,
        entityTitle: rel.title,
        whatIsMissing,
        whyItMatters: `Pre-save and DSP editorial momentum require early creator sound waves and community anticipation at least 7-14 days prior to drop.`,
        whatToDoNext: `Schedule 2 teaser posts (Behind-The-Scenes studio clip and Cover Artwork reveal) to build momentum.`,
        priority: 'critical',
        suggestedPlatform: 'tiktok',
        suggestedContentType: 'Reel / Short Video',
        suggestedPillar: 'Behind The Scenes',
        suggestedDate: new Date(Date.now() + 2 * 86400000).toISOString().split('T')[0],
        suggestedHook: `When the melody hits before you even write the words...`,
        suggestedConcept: `Studio mixing desk reaction as bassline drops with unreleased sound snippet.`,
        suggestedCta: `Pre-save link in bio`,
      });
    }

    // Check Launch Day
    const hasLaunchDay =
      hasActivatedKit ||
      kitHasPhase((phase, dayOffset) => phase.includes("release_day") || phase.includes("launch") || phase.includes("drop") || dayOffset === 0) ||
      relItems.some((c) => {
        if (!c.scheduledDate || !relDate) return false;
        return c.scheduledDate === rel.releaseDate;
      }) ||
      relStudioItems.some((si: any) => si.scheduledDate === rel.releaseDate || si.plannedDate === rel.releaseDate);
    if (!hasLaunchDay && relDate) {
      const whatIsMissing = `No official launch post scheduled on release date (${rel.releaseDate}).`;
      gaps.push({
        id: `gap_launch_${rel.id}`,
        type: 'release_content',
        title: `Missing Launch-Day Velocity Blast for "${rel.title}"`,
        description: whatIsMissing,
        entityType: 'release',
        entityId: rel.id,
        entityTitle: rel.title,
        whatIsMissing,
        whyItMatters: `Streaming algorithms heavily weight Day-1 first-listen velocity and playlist saves within the first 24 hours of dropping.`,
        whatToDoNext: `Schedule an "Out Now Worldwide" multi-platform announcement with direct streaming links.`,
        priority: 'critical',
        suggestedPlatform: 'instagram',
        suggestedContentType: 'Out Now Announcement',
        suggestedPillar: 'Music & Drops',
        suggestedDate: rel.releaseDate,
        suggestedHook: `OUT NOW EVERYWHERE Stream '${rel.title}' on all DSPs!`,
        suggestedConcept: `High-impact visual blast with kinetic typography snippet and direct streaming links.`,
        suggestedCta: `Stream now on Spotify, Apple Music & Audiomack`,
      });
    }

    // Check Post-Release
    const hasPostRelease =
      hasActivatedKit ||
      kitHasPhase((phase, dayOffset) => phase.includes("post") || phase.includes("momentum") || phase.includes("streaming") || (dayOffset !== null && dayOffset > 0)) ||
      relItems.some((c) => {
        if (!c.scheduledDate || !relDate) return false;
        return new Date(c.scheduledDate) > relDate;
      }) ||
      relStudioItems.some((si: any) => {
        const dStr = si.scheduledDate || si.plannedDate;
        return Boolean(dStr && relDate && new Date(dStr) > relDate);
      });
    if (!hasPostRelease) {
      const whatIsMissing = `No follow-up content scheduled after drop week (acoustic take, fan reaction, producer breakdown).`;
      gaps.push({
        id: `gap_post_${rel.id}`,
        type: 'release_content',
        title: `Post-Release Momentum Coverage for "${rel.title}"`,
        description: whatIsMissing,
        entityType: 'release',
        entityId: rel.id,
        entityTitle: rel.title,
        whatIsMissing,
        whyItMatters: `70% of long-tail streaming traction happens between Day 7 and Day 30 through lifestyle clips and creator audio adoption.`,
        whatToDoNext: `Plan a lyric breakdown or POV lifestyle clip for week 2.`,
        priority: 'high',
        suggestedPlatform: 'tiktok',
        suggestedContentType: 'POV Lifestyle / Audio Hook',
        suggestedPillar: 'Lifestyle & Culture',
        suggestedDate: relDate ? new Date(relDate.getTime() + 5 * 86400000).toISOString().split('T')[0] : new Date().toISOString().split('T')[0],
        suggestedHook: `This track was made for late night city drives.`,
        suggestedConcept: `Cinematic night drive clip showcasing the vibe of '${rel.title}'.`,
        suggestedCta: `Use this sound in your videos`,
      });
    }
  });

  // 2. Unused Vault Assets Check (honors content items, Studio items, and active release attachments)
  const attachedAssetIds = new Set<string>();
  contentItems.forEach((c) => {
    if (c.assetId) attachedAssetIds.add(c.assetId);
    if (Array.isArray(c.assetIds)) c.assetIds.forEach((id) => attachedAssetIds.add(id));
  });
  studioItems.forEach((si: any) => {
    if (si?.assetId) attachedAssetIds.add(si.assetId);
    if (Array.isArray(si?.linkedAssetIds)) si.linkedAssetIds.forEach((id: string) => attachedAssetIds.add(id));
  });
  releases.forEach((rel: any) => {
    if (rel.coverAssetId) attachedAssetIds.add(rel.coverAssetId);
    if (rel.artworkAssetId) attachedAssetIds.add(rel.artworkAssetId);
    if (rel.audioAssetId) attachedAssetIds.add(rel.audioAssetId);
    if (rel.masterAudioAssetId) attachedAssetIds.add(rel.masterAudioAssetId);
    if (Array.isArray(rel.tracks)) {
      rel.tracks.forEach((t: any) => {
        if (t?.audioAssetId) attachedAssetIds.add(t.audioAssetId);
      });
    }
  });

  const isAssetActiveOnRelease = (asset: any) => {
    const relId = asset.releaseId;
    if (relId && releases.some((r) => r.id === relId)) return true;
    const assetUrl = typeof asset.url === "string" ? asset.url : "";
    if (assetUrl && releases.some((r: any) => r.coverUrl === assetUrl)) return true;
    const lowerName = String(asset.name || "").toLowerCase();
    if (asset.category === "cover" || asset.assetKind === "cover") {
      return releases.some((r: any) => {
        const titleLower = String(r.title || "").trim().toLowerCase();
        const relHasCover = Boolean(r.coverUrl || r.coverStatus === "approved");
        return relHasCover && (Boolean(asset.metadata?.approved) || (titleLower.length >= 3 && lowerName.includes(titleLower)));
      });
    }
    return false;
  };

  const unusedHighValueAssets = assets.filter(
    (a) =>
      !attachedAssetIds.has(a.id) &&
      !isAssetActiveOnRelease(a) &&
      (a.category === 'cover' || a.category === 'audio' || a.category === 'epk')
  );
  if (unusedHighValueAssets.length > 0) {
    const topUnused = unusedHighValueAssets[0];
    const whatIsMissing = `High-fidelity ${topUnused.category} asset in Resource Vault has 0 connected releases or content pieces.`;
    gaps.push({
      id: `gap_asset_${topUnused.id}`,
      type: 'unused_asset',
      title: `Unactivated Vault Asset: "${topUnused.name}"`,
      description: whatIsMissing,
      entityType: 'asset',
      entityId: topUnused.id,
      entityTitle: topUnused.name,
      whatIsMissing,
      whyItMatters: `Every polished master asset created should be leveraged across visual reveals, teasers, or editorial pitches.`,
      whatToDoNext: `Instantiate a carousel or video spotlight utilizing this asset.`,
      priority: 'medium',
      suggestedAssetId: topUnused.id,
      suggestedPlatform: topUnused.category === 'cover' ? 'instagram' : 'tiktok',
      suggestedContentType: topUnused.category === 'cover' ? 'Artwork Spotlight' : 'Audio Snippet',
      suggestedPillar: 'Identity & Vibe',
      suggestedDate: new Date(Date.now() + 86400000).toISOString().split('T')[0],
      suggestedHook: `The visual aesthetic behind the sound.`,
      suggestedConcept: `High-resolution visual breakdown of ${topUnused.name}.`,
      suggestedCta: `Check out the full release in bio`,
    });
  }

  // 3. Campaign Coverage Gaps
  campaigns.forEach((camp) => {
    const campItems = contentItems.filter((c) => c.campaignId === camp.id);
    if (campItems.length < 2) {
      gaps.push({
        id: `gap_camp_${camp.id}`,
        type: 'campaign_content',
        title: `Campaign "${camp.title}" Needs Content Pipeline`,
        entityType: 'campaign',
        entityId: camp.id,
        entityTitle: camp.title,
        whatIsMissing: `Campaign has only ${campItems.length} content items assigned.`,
        whyItMatters: `Structured campaigns require continuous touchpoints across target channels to achieve impression & conversion goals.`,
        whatToDoNext: `Generate a 3-part content sprint for this campaign.`,
        priority: 'high',
        suggestedPlatform: 'instagram',
        suggestedContentType: 'Campaign Spotlight',
        suggestedDate: camp.startDate || new Date().toISOString().split('T')[0],
        suggestedHook: `${camp.title}: Engineered for high impact.`,
        suggestedConcept: `Spotlight on the core value proposition and offering behind this campaign.`,
        suggestedCta: `Learn more via link in bio`,
      });
    }
  });

  // 4. Quality Audits
  contentItems.forEach((c) => {
    if (!c.hook && !c.captionHook) {
      qualityIssues.push({
        id: `qual_hook_${c.id}`,
        contentId: c.id,
        type: 'missing_hook',
        severity: 'warning',
        message: `Content "${c.title}" is missing a strong opening hook`,
        fixHint: `Add a 1-sentence hook to capture attention in the first 3 seconds.`,
      });
    }
    if (!c.cta) {
      qualityIssues.push({
        id: `qual_cta_${c.id}`,
        contentId: c.id,
        type: 'missing_cta',
        severity: 'suggestion',
        message: `"${c.title}" does not specify a clear Call-to-Action (CTA)`,
        fixHint: `Provide a direct action (e.g., 'Pre-save in bio', 'Stream on Spotify', 'Claim pre-order').`,
      });
    }
    if (!c.releaseId && !c.campaignId && !c.productId) {
      qualityIssues.push({
        id: `qual_rel_${c.id}`,
        contentId: c.id,
        type: 'missing_relationship',
        severity: 'suggestion',
        message: `"${c.title}" is unlinked (not connected to a Release, Campaign, or Product)`,
        fixHint: `Link this item to a release or campaign to maximize ecosystem compounding.`,
      });
    }
  });

  const scheduledCount = contentItems.filter((c) => c.status === 'scheduled').length;
  const publishedCount = contentItems.filter((c) => c.status === 'published').length;

  return {
    gaps,
    qualityIssues,
    summary: {
      totalContent: contentItems.length,
      scheduledCount,
      publishedCount,
      gapCount: gaps.length,
      qualityIssueCount: qualityIssues.length,
    },
  };
}

apiRouter.get("/workspaces/:workspaceId/content-gaps", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  if (!isFullSystemAdmin(req.user!.systemRole)) {
    return res.status(403).json({
      error: "Forbidden: Content Engine gap planning is restricted to KeedoHub Studio staff.",
      code: "CONTENT_ENGINE_ADMIN_ONLY",
    });
  }
  return res.json(computeWorkspaceContentGaps(req.params.workspaceId));
});

function buildWorkspaceContentBatchSuggestions(
  workspaceId: string,
  params: { stage?: string; releaseId?: string; campaignId?: string; productId?: string; platform?: string; count: number }
) {
  const { stage, releaseId, campaignId, productId, platform, count } = params;
  const ws = db.getWorkspaceById(workspaceId);
  const isArtist = ws?.identityType === "artist";
  const isBrand = ws?.identityType === "brand";
  const brandCore = isBrand ? db.getBrandCore(workspaceId) : undefined;
  const releases = isArtist ? db.getReleases(workspaceId) : [];
  const campaigns = db.getCampaigns(workspaceId).filter((c) => !c.projectId);
  const products = isBrand ? db.getProducts(workspaceId) : [];
  const assets = db.getAssets(workspaceId);
  const pillars = db.getContentPillars(workspaceId);

  const targetRelease = releaseId ? releases.find((r) => r.id === releaseId) : releases[0];
  const targetCampaign = campaignId ? campaigns.find((c) => c.id === campaignId) : campaigns[0];
  const targetProduct = productId ? products.find((p) => p.id === productId) : products[0];

  const brandName = brandCore?.brandName || ws?.name || "Keedohub Creator";
  const identityType = ws?.identityType || "artist";
  const releaseTitle = targetRelease?.title || (identityType === "artist" ? "Upcoming Single" : "");
  const releaseDate = targetRelease?.releaseDate || new Date(Date.now() + 14 * 86400000).toISOString().split('T')[0];

  const suggestions: any[] = [];

  // Deterministic high-craft templates with contextual dynamic synthesis
  if (stage === 'pre-release' || (!stage && identityType === 'artist')) {
    suggestions.push({
      title: `${releaseTitle ? `'${releaseTitle}' ` : ''}Studio Late Night Vocal & Bassline Memo`,
      platform: platform || 'tiktok',
      contentType: 'Reel / Short Video',
      contentPillar: pillars.find((p) => p.name.includes("Behind") || p.name.includes("Process"))?.name || "Behind The Scenes",
      hook: "When the rhythm hits before you even write the words...",
      captionHook: "When the rhythm hits before you even write the words... Out soon! Pre-save in bio 🎵",
      copy: `We spent hours rebuilding the bass groove until 3 AM. When the vocal pocket locked in, we knew this had to be the lead single.\n\n'${releaseTitle || 'New Track'}' drops ${releaseDate}.\n\nPre-save link active now in bio 🔗\n#StudioVibes #${brandName.replace(/\s+/g, '')} #NewMusicDrop`,
      cta: "Pre-save via link in bio",
      soundSnippet: "Verse 1 intro pocket (0:00 - 0:15)",
      releaseId: targetRelease?.id,
      releaseTitle: targetRelease?.title,
      campaignId: targetCampaign?.id,
      campaignTitle: targetCampaign?.title,
      assetId: targetRelease?.coverAssetId || assets.find((a) => a.category === 'cover')?.id,
      scheduledDate: new Date(Date.now() + 3 * 86400000).toISOString().split('T')[0],
      scheduledTime: "18:30",
      status: "idea",
      priority: "CRITICAL",
      aiMetadata: {
        generatedByBrain: true,
        stage: "pre-release",
        suggestedReason: `Build pre-release sonic anticipation for ${releaseTitle || 'upcoming drop'}.`,
      }
    });

    suggestions.push({
      title: `3D Master Artwork & Packaging Reveal`,
      platform: platform || 'instagram',
      contentType: 'Carousel / Visual Reveal',
      contentPillar: pillars.find((p) => p.name.includes("Identity") || p.name.includes("Vibe"))?.name || "Identity & Vibe",
      hook: `The official visual identity of '${releaseTitle || 'our new era'}'.`,
      captionHook: `Official Artwork for '${releaseTitle || 'New Drop'}'. Swipe to explore details.`,
      copy: `Crafted with uncompromising visual fidelity. Every texture on this 3000x3000px master artwork reflects the energy of this project.\n\nDrop a 💿 if you have your notifications turned on.\n\n#CoverArtwork #VisualDirection #${brandName.replace(/\s+/g, '')}`,
      cta: "Comment your favorite detail below",
      releaseId: targetRelease?.id,
      releaseTitle: targetRelease?.title,
      assetId: targetRelease?.coverAssetId || assets.find((a) => a.category === 'cover')?.id,
      scheduledDate: new Date(Date.now() + 6 * 86400000).toISOString().split('T')[0],
      scheduledTime: "19:00",
      status: "idea",
      priority: "HIGH",
      aiMetadata: {
        generatedByBrain: true,
        stage: "pre-release",
        suggestedReason: `Activate visual aesthetic milestone and drive Instagram save/share actions.`,
      }
    });

    suggestions.push({
      title: `Fan Chorus Duet & Vocal Stems Challenge`,
      platform: platform || 'tiktok',
      contentType: 'Interactive Duet / Sound Hook',
      contentPillar: pillars.find((p) => p.name.includes("Community") || p.name.includes("Music"))?.name || "Community & Superfans",
      hook: "Sing or rap the second verse with me 🎙️",
      captionHook: "Open verse challenge for the unreleased track! Best duet gets featured on drop week.",
      copy: `Leaving this 16-bar pocket completely open. Show me what you hear on this groove.\n\nTap 'Use Sound' and duet this video!\n\n#OpenVerse #AfrobeatsDuet #DuetThis`,
      cta: "Tap Use Sound to duet this clip",
      soundSnippet: "Chorus + 16 Bar Open Pocket",
      releaseId: targetRelease?.id,
      releaseTitle: targetRelease?.title,
      scheduledDate: new Date(Date.now() + 9 * 86400000).toISOString().split('T')[0],
      scheduledTime: "17:00",
      status: "idea",
      priority: "MEDIUM",
      aiMetadata: {
        generatedByBrain: true,
        stage: "pre-release",
        suggestedReason: `Drive user-generated sound creation and community engagement before drop day.`,
      }
    });
  } else if (stage === 'launch') {
    suggestions.push({
      title: `OUT NOW Everywhere: '${releaseTitle || 'Drop Day'}' Official Streaming Blast`,
      platform: platform || 'instagram',
      contentType: 'Launch Announcement Video',
      contentPillar: pillars.find((p) => p.name.includes("Music") || p.name.includes("Product"))?.name || "Music & Drops",
      hook: `IT'S MIDNIGHT. '${releaseTitle || 'The Project'}' IS OFFICIALLY OUT NOW 🌍`,
      captionHook: `'${releaseTitle || 'The Track'}' is out now on Spotify, Apple Music & all platforms!`,
      copy: `The wait is over. '${releaseTitle || 'Our new work'}' is streaming everywhere worldwide.\n\nThank you to everyone who supported through the making of this project.\n\nListen, add to your favorite playlist, and share with someone who needs this vibe today.\n\n#OutNow #NewRelease #${brandName.replace(/\s+/g, '')}`,
      cta: "Stream now via link in bio",
      releaseId: targetRelease?.id,
      releaseTitle: targetRelease?.title,
      campaignId: targetCampaign?.id,
      campaignTitle: targetCampaign?.title,
      assetId: targetRelease?.coverAssetId || assets[0]?.id,
      scheduledDate: releaseDate,
      scheduledTime: "00:01",
      status: "idea",
      priority: "CRITICAL",
      aiMetadata: {
        generatedByBrain: true,
        stage: "launch",
        suggestedReason: "Mandatory Day-1 streaming algorithmic surge.",
      }
    });

    suggestions.push({
      title: `Official Kinetic Lyrics & Visualizer Premiere on YouTube`,
      platform: platform || 'youtube',
      contentType: 'Kinetic Lyric Video (.LRC)',
      contentPillar: pillars.find((p) => p.name.includes("Music"))?.name || "Music & Drops",
      hook: `Watch the full official synchronized lyrics visualizer now.`,
      captionHook: `Full official kinetic lyric visualizer playing now on YouTube!`,
      copy: `Sing along with every word. Full official lyric video for '${releaseTitle || 'the track'}' is live now on our official channel.\n\nDrop a comment with your favorite line!\n\n#LyricVideo #${brandName.replace(/\s+/g, '')}`,
      cta: "Watch full visualizer on YouTube",
      releaseId: targetRelease?.id,
      releaseTitle: targetRelease?.title,
      scheduledDate: releaseDate,
      scheduledTime: "12:00",
      status: "idea",
      priority: "HIGH",
      aiMetadata: {
        generatedByBrain: true,
        stage: "launch",
        suggestedReason: "Long-form search & lyric indexing on YouTube.",
      }
    });
  } else {
    // Post-release / Sprint / Evergreen
    suggestions.push({
      title: `POV: Late Night Drive Listening Experience`,
      platform: platform || 'tiktok',
      contentType: 'POV Lifestyle Clip',
      contentPillar: pillars.find((p) => p.name.includes("Lifestyle") || p.name.includes("Culture"))?.name || "Lifestyle & Culture",
      hook: "This track was literally recorded for late night highway drives.",
      captionHook: "Lagos at 4 AM hits different with this track playing. Save this sound 🏎️",
      copy: `Driving through the city lights with '${releaseTitle || 'this track'}' playing.\n\nSave this sound to your favorites.\n\n#NightDrive #CityVibes #${brandName.replace(/\s+/g, '')}`,
      cta: "Save and use this sound in your clips",
      soundSnippet: "Chorus & Drop (0:45 - 1:15)",
      releaseId: targetRelease?.id,
      releaseTitle: targetRelease?.title,
      scheduledDate: new Date(Date.now() + 12 * 86400000).toISOString().split('T')[0],
      scheduledTime: "21:00",
      status: "idea",
      priority: "MEDIUM",
      aiMetadata: {
        generatedByBrain: true,
        stage: "post-release",
        suggestedReason: "Cultivate long-tail lifestyle sound virality.",
      }
    });

    if (targetProduct) {
      suggestions.push({
        title: `Collector Showcase: ${targetProduct.name}`,
        platform: platform || 'instagram',
        contentType: 'Product Reel / Showcase',
        contentPillar: pillars.find((p) => p.name.includes("Community") || p.name.includes("Product"))?.name || "Community & Superfans",
        hook: `Crafted for collectors. Inside the ${targetProduct.name}.`,
        captionHook: `Limited physical editions of ${targetProduct.name} are shipping now.`,
        copy: `Engineered for pure craftsmanship. Includes master quality materials, custom packaging, and exclusive access.\n\nSecure yours via the link in bio.\n\n#CollectorEdition #${brandName.replace(/\s+/g, '')}`,
        cta: "Order via link in bio",
        productId: targetProduct.id,
        productName: targetProduct.name,
        scheduledDate: new Date(Date.now() + 15 * 86400000).toISOString().split('T')[0],
        scheduledTime: "16:00",
        status: "idea",
        priority: "HIGH",
        aiMetadata: {
          generatedByBrain: true,
          stage: "post-release",
          suggestedReason: "Superfan physical merchandise monetization.",
        }
      });
    }
  }

  return suggestions.slice(0, count);
}

apiRouter.post("/workspaces/:workspaceId/content-items/generate-opportunity-batch", requireAuth, requireWorkspaceAccess, aiRateLimit, async (req: AuthenticatedRequest, res: Response) => {
  if (!isFullSystemAdmin(req.user!.systemRole)) {
    return res.status(403).json({
      error: "Forbidden: Content Engine batch generation is restricted to KeedoHub Studio staff.",
      code: "CONTENT_ENGINE_ADMIN_ONLY",
    });
  }
  const workspaceId = req.params.workspaceId;
  const { stage, releaseId, campaignId, productId, platform, count = 3, customGoal } = req.body || {};
  const goalCheck = validateBoundedString(customGoal, "customGoal", { maxLength: 500 });
  if (!goalCheck.ok) return res.status(400).json({ error: goalCheck.error });
  const parsedCount = Number(count);
  if (!Number.isInteger(parsedCount) || parsedCount < 1 || parsedCount > 10) {
    return res.status(400).json({ error: "count must be an integer between 1 and 10" });
  }
  return res.json({
    suggestions: buildWorkspaceContentBatchSuggestions(workspaceId, {
      stage,
      releaseId,
      campaignId,
      productId,
      platform,
      count: parsedCount,
    }),
  });
});

// --- Artist-Safe Non-Release Deliverables Route (strictly excludes release-owned kits/assets unless ?releaseId is passed) ---
apiRouter.get(
  "/workspaces/:workspaceId/promotion-deliverables",
  requireAuth,
  requireWorkspaceAccess,
  requireWorkspaceIdentity("artist"),
  (req: AuthenticatedRequest, res: Response) => {
    const workspaceId = req.params.workspaceId;
    const filterReleaseId = typeof req.query.releaseId === "string" ? req.query.releaseId.trim() : "";
    const scopeParam = typeof req.query.scope === "string" ? req.query.scope.trim().toLowerCase() : "";
    const isReleaseScopedQuery = Boolean(filterReleaseId) && scopeParam !== "non_release" && scopeParam !== "evergreen";

    const releases = db.getReleases(workspaceId, { includeArchived: true });
    const releaseMap = new Map(releases.map((r) => [r.id, r]));
    const jobs = db.getProductionJobs(workspaceId).map((j) => sanitizeJobForClient(j));
    const requests = db.getCreativeRequests(workspaceId);
    const contentItems = db.getContentItems(workspaceId);
    const assets = db.getAssets(workspaceId);

    const items: any[] = [];
    const seenAssetIds = new Set<string>();
    const seenUrls = new Set<string>();
    const normalizeUrl = (u?: string) => (u ? String(u).trim().split("#")[0] : "");
    const handledRequestIds = new Set<string>();

    const mapJobToArtistStatus = (job: any, deliv?: any, ver?: any) => {
      const jobStatus = job.status;
      if (ver?.status === "revision_requested" || deliv?.status === "revision_requested" || jobStatus === "REVISION_REQUESTED") {
        return { key: "revision_requested", label: "Revision requested" };
      }
      if (jobStatus === "CLIENT_REVIEW" || deliv?.status === "client_review" || ver?.status === "client_review") {
        return { key: "awaiting_review", label: "Awaiting artist review" };
      }
      if (jobStatus === "DELIVERED" || deliv?.status === "delivered" || ver?.status === "delivered") {
        return { key: "ready_to_download", label: "Ready to download" };
      }
      if (jobStatus === "APPROVED" || deliv?.status === "approved" || ver?.status === "approved") {
        return { key: "approved", label: "Approved" };
      }
      return { key: "in_production", label: "In production" };
    };

    for (const job of jobs) {
      if (job.status === "CANCELLED") continue;
      if (job.requestId) handledRequestIds.add(job.requestId);
      const linkedReq = job.requestId ? requests.find((r) => r.id === job.requestId) : undefined;
      const releaseId = job.releaseId || linkedReq?.releaseId || undefined;
      // Canonical ownership: never leak release-owned production work into Evergreen / non-release feeds
      if (isReleaseScopedQuery) {
        if (releaseId !== filterReleaseId) continue;
      } else if (releaseId) {
        continue;
      }
      const release = releaseId ? releaseMap.get(releaseId) : undefined;
      const jobTitle = job.projectTitle || job.serviceName || linkedReq?.title || "Creative Deliverable";
      const jobReleaseTitle = release?.title || (job as any).releaseTitle || "";
      const latestRevisionReason = Array.isArray(job.revisions) && job.revisions.length > 0
        ? job.revisions[job.revisions.length - 1]?.reason
        : undefined;

      const deliverables = Array.isArray(job.deliverables) ? job.deliverables : [];
      if (deliverables.length > 0) {
        for (const d of deliverables) {
          const visibleVersions = (Array.isArray(d.versions) ? d.versions : []).filter(
            (v: any) => !v?.internalOnly && v?.status !== "internal" && v?.status !== "internal_review"
          );
          const latestVer = visibleVersions.length > 0 ? visibleVersions[visibleVersions.length - 1] : undefined;
          const status = mapJobToArtistStatus(job, d, latestVer);
          const linkedAssetId = (latestVer as any)?.libraryAssetId;
          if (linkedAssetId) seenAssetIds.add(linkedAssetId);
          for (const rawU of [latestVer?.previewUrl, latestVer?.fileUrl]) {
            const norm = normalizeUrl(rawU);
            if (norm) seenUrls.add(`${releaseId || "ws"}::${norm}`);
          }

          items.push({
            id: `deliv:${job.id}:${d.id}`,
            sourceType: "production_deliverable",
            title: d.title || jobTitle,
            category: d.category || job.serviceName || "Creative Deliverable",
            format: d.format || latestVer?.fileType || "",
            specs: d.specs || "",
            statusKey: status.key,
            statusLabel: status.label,
            releaseId,
            releaseTitle: jobReleaseTitle,
            jobId: job.id,
            deliverableId: d.id,
            requestId: job.requestId,
            catalogProductId: (linkedReq as any)?.metadata?.catalogProductId || undefined,
            versionNumber: latestVer?.versionNumber,
            previewUrl:
              latestVer
                ? `/api/workspaces/${encodeURIComponent(workspaceId)}/production-jobs/${encodeURIComponent(
                    job.id
                  )}/deliverables/${encodeURIComponent(d.id)}/versions/${latestVer.versionNumber}/access?mode=preview`
                : undefined,
            downloadUrl:
              latestVer && (status.key === "ready_to_download" || status.key === "approved" || status.key === "completed")
                ? `/api/workspaces/${encodeURIComponent(workspaceId)}/production-jobs/${encodeURIComponent(
                    job.id
                  )}/deliverables/${encodeURIComponent(d.id)}/versions/${latestVer.versionNumber}/access?mode=download`
                : undefined,
            canReview: status.key === "awaiting_review",
            artistNotes: latestRevisionReason || latestVer?.notes || job.clientVisibleNotes || undefined,
            updatedAt: latestVer?.uploadedAt || job.updatedAt || job.createdAt,
          });
        }
      } else {
        const status = mapJobToArtistStatus(job);
        items.push({
          id: `job:${job.id}`,
          sourceType: "production_request",
          title: jobTitle,
          category: job.serviceName || "Creative Production",
          format: "",
          statusKey: status.key,
          statusLabel: status.label,
          releaseId,
          releaseTitle: jobReleaseTitle,
          jobId: job.id,
          requestId: job.requestId,
          catalogProductId: (linkedReq as any)?.metadata?.catalogProductId || undefined,
          canReview: false,
          artistNotes: job.clientVisibleNotes || linkedReq?.clientVisibleNotes || linkedReq?.briefDetails || undefined,
          updatedAt: job.updatedAt || job.createdAt,
        });
      }
    }

    for (const reqItem of requests) {
      if (handledRequestIds.has(reqItem.id) || reqItem.status === "cancelled") continue;
      if (isReleaseScopedQuery) {
        if (reqItem.releaseId !== filterReleaseId) continue;
      } else if (reqItem.releaseId) {
        continue;
      }
      const release = reqItem.releaseId ? releaseMap.get(reqItem.releaseId) : undefined;
      const mappedStatus =
        reqItem.status === "review"
          ? { key: "awaiting_review", label: "Awaiting artist review" }
          : reqItem.status === "revision"
          ? { key: "revision_requested", label: "Revision requested" }
          : reqItem.status === "completed"
          ? { key: "completed", label: "Completed" }
          : { key: "in_production", label: "In production" };
      items.push({
        id: `req:${reqItem.id}`,
        sourceType: "creative_request",
        title: reqItem.title || reqItem.serviceName || "Creative Request",
        category: reqItem.serviceName || reqItem.requestType || "Creative Brief",
        format: "",
        statusKey: mappedStatus.key,
        statusLabel: mappedStatus.label,
        releaseId: reqItem.releaseId,
        releaseTitle: release?.title || "",
        requestId: reqItem.id,
        catalogProductId: (reqItem as any)?.metadata?.catalogProductId || undefined,
        canReview: false,
        artistNotes: reqItem.clientVisibleNotes || reqItem.briefDetails || reqItem.description || undefined,
        updatedAt: reqItem.updatedAt || reqItem.createdAt,
      });
    }

    // Approved/ready/scheduled/published non-release promotional items (exclude release-scoped items unless queried directly for that release)
    for (const ci of contentItems) {
      if (ci.status === "archived" || ci.status === "idea" || ci.status === "draft" || ci.status === "drafted") {
        continue;
      }
      if (isReleaseScopedQuery) {
        if (ci.releaseId !== filterReleaseId) continue;
      } else if (ci.releaseId) {
        continue;
      }
      const release = ci.releaseId ? releaseMap.get(ci.releaseId) : undefined;
      const mappedStatus =
        ci.status === "published"
          ? { key: "completed", label: "Completed" }
          : ci.status === "approved" || ci.status === "ready" || ci.status === "scheduled"
          ? { key: "approved", label: "Approved" }
          : { key: "in_production", label: "In production" };
      items.push({
        id: `promo:${ci.id}`,
        sourceType: "promotional_item",
        title: ci.title,
        category: `${ci.platform || "Promo"} · ${ci.contentType || "Promotional Copy"}`,
        format: ci.platformFormat || ci.platform || "",
        statusKey: mappedStatus.key,
        statusLabel: mappedStatus.label,
        releaseId: ci.releaseId,
        releaseTitle: release?.title || ci.releaseTitle || "",
        platform: ci.platform,
        scheduledDate: ci.scheduledDate,
        hook: ci.hook || ci.captionHook || undefined,
        copy: ci.copy || ci.caption || undefined,
        cta: ci.cta || undefined,
        publicationUrl: ci.publicationUrl || undefined,
        canReview: false,
        updatedAt: ci.updatedAt || ci.createdAt,
      });
    }

    // Strictly non-release delivered assets when not querying a single release
    for (const asset of assets) {
      if ((asset as any).archived === true || (asset as any).supersededByAssetId) continue;
      if (seenAssetIds.has(asset.id)) continue;
      if (asset.category === "audio") continue;
      const relId = asset.releaseId || asset.metadata?.releaseId;
      if (isReleaseScopedQuery) {
        if (relId !== filterReleaseId) continue;
      } else if (isReleaseOwnedAsset(asset)) {
        continue;
      }
      const release = relId ? releaseMap.get(relId) : undefined;
      const normUrl = normalizeUrl(asset.url);
      if (normUrl && seenUrls.has(`${relId || "ws"}::${normUrl}`)) {
        continue;
      }
      if (normUrl) seenUrls.add(`${relId || "ws"}::${normUrl}`);
      items.push({
        id: `asset:${asset.id}`,
        sourceType: "library_asset",
        title: asset.name,
        category: asset.category === "cover" ? "Release Cover Master" : "Delivered Visual Asset",
        format: asset.dimensions || asset.fileExtension || asset.mimeType || "",
        statusKey: "ready_to_download",
        statusLabel: "Ready to download",
        releaseId: relId,
        releaseTitle: release?.title || "",
        previewUrl: asset.url,
        downloadUrl: asset.url,
        canReview: false,
        updatedAt: asset.createdAt,
      });
    }

    // Campaign Kit deliverables & promo packs are STRICTLY owned by their release.
    // Never include them in the general Evergreen / non-release response.
    if (isReleaseScopedQuery) {
      const targetRel = releaseMap.get(filterReleaseId);
      const pkg = targetRel?.campaignPackage as any;
      if (targetRel && pkg && Array.isArray(pkg.deliverables)) {
        const isDelivered = pkg.status === "delivered";
        for (const deliv of pkg.deliverables) {
          if (!isDelivered && deliv.approvalStatus !== "approved") continue;
          items.push({
            id: `campkit:${targetRel.id}:${deliv.key}`,
            sourceType: "campaign_kit_deliverable",
            title: `${deliv.offsetLabel} · ${deliv.title}`,
            category: `${deliv.stageLabel} · ${deliv.category}`,
            format: deliv.primaryDimensions?.label || "",
            specs: deliv.provenanceLabel,
            statusKey: deliv.artistStatus === "posted" ? "completed" : "ready_to_download",
            statusLabel:
              deliv.artistStatus === "posted"
                ? "Posted"
                : isDelivered
                ? "Ready in Campaign Kit"
                : "Approved / Ready to Download",
            releaseId: targetRel.id,
            releaseTitle: targetRel.title,
            platform: deliv.platformVariants?.[0]?.platform || "Instagram",
            scheduledDate: deliv.scheduledDate,
            hook: deliv.headline,
            copy: deliv.caption,
            cta: deliv.cta,
            hashtags: deliv.hashtags,
            smartLinkUrl: deliv.smartLinkUrl,
            previewUrl: signCampaignMediaUrl(deliv.visualPreviewUrl, workspaceId, targetRel.id, req.user?.id),
            downloadUrl: `/api/workspaces/${encodeURIComponent(workspaceId)}/releases/${encodeURIComponent(targetRel.id)}/campaign-kit/${encodeURIComponent(deliv.key)}/export?format=png`,
            storyboard: deliv.storyboard,
            deliverableKey: deliv.key,
            artistStatus: deliv.artistStatus,
            deliveryNature: deliv.deliveryNature,
            canReview: false,
            updatedAt: deliv.artistUpdatedAt || deliv.reviewedAt || pkg.deliveredAt || pkg.updatedAt,
          });
        }
      }
    }

    items.sort((a, b) => String(b.updatedAt || "").localeCompare(String(a.updatedAt || "")));

    const promoPacks = isReleaseScopedQuery
      ? releases
          .filter((rel) => rel.id === filterReleaseId)
          .filter((rel) => {
            const pkg = rel.campaignPackage as any;
            if (!pkg?.promoPack) return false;
            return (
              pkg.status === "delivered" ||
              (Array.isArray(pkg.promoPack.posts) &&
                pkg.promoPack.posts.some((p: any) => p.approvalStatus === "approved"))
            );
          })
          .map((rel) => {
            const sanitized = sanitizeCampaignPackageForArtist(rel.campaignPackage as any);
            const signed = sanitized
              ? signCampaignPackageMediaUrls(sanitized, workspaceId, rel.id, req.user?.id)
              : null;
            return signed?.promoPack && (signed.promoPack.posts?.length || 0) > 0
              ? {
                  releaseId: rel.id,
                  releaseTitle: rel.title,
                  artistName: signed.artistName,
                  releaseDate: rel.releaseDate,
                  deliveredAt: signed.deliveredAt,
                  ...signed.promoPack,
                }
              : null;
          })
          .filter(Boolean)
      : [];

    res.json({
      success: true,
      scope: isReleaseScopedQuery ? "release" : "non_release",
      items,
      promoPacks,
      releases: isReleaseScopedQuery
        ? releases.filter((r) => !r.archived).map((r) => ({ id: r.id, title: r.title }))
        : [],
    });
  }
);

// --- Admin Internal Content Engine Routes (Moved Out of Artist Dept in Phase 2) ---
apiRouter.get(
  "/admin/content-engine/workspaces/:workspaceId/items",
  requireAuth,
  requireAdmin(["super_admin", "admin", "support"]),
  (req: AuthenticatedRequest, res: Response) => {
    const ws = db.getWorkspaceById(req.params.workspaceId);
    if (!ws) return res.status(404).json({ error: "Workspace not found" });
    const contentItems = db.getContentItems(req.params.workspaceId);
    const releases = db.getReleases(req.params.workspaceId).map((r) => ({
      id: r.id,
      title: r.title,
      releaseDate: r.releaseDate,
      status: r.status,
    }));
    res.json({ success: true, contentItems, releases });
  }
);

apiRouter.get(
  "/admin/content-engine/workspaces/:workspaceId/content-gaps",
  requireAuth,
  requireAdmin(["super_admin", "admin", "support"]),
  (req: AuthenticatedRequest, res: Response) => {
    const ws = db.getWorkspaceById(req.params.workspaceId);
    if (!ws) return res.status(404).json({ error: "Workspace not found" });
    res.json(computeWorkspaceContentGaps(req.params.workspaceId));
  }
);

apiRouter.post(
  "/admin/content-engine/workspaces/:workspaceId/items",
  requireAuth,
  requireAdmin(["super_admin", "admin"]),
  (req: AuthenticatedRequest, res: Response) => {
    const workspaceId = req.params.workspaceId;
    const ws = db.getWorkspaceById(workspaceId);
    if (!ws) return res.status(404).json({ error: "Workspace not found" });
    const b = req.body || {};
    if (!b.title || !b.platform) {
      return res.status(400).json({ error: "Title and platform are required" });
    }
    const refCheck = validateWorkspaceEntityReferences(workspaceId, {
      projectId: b.projectId,
      releaseId: b.releaseId,
      campaignId: b.campaignId,
      productId: b.productId,
      assetId: b.assetId,
      assetIds: b.assetIds,
    });
    if (!refCheck.ok) return res.status(refCheck.status).json({ error: refCheck.error });
    const allowedPlatforms = new Set<ContentPlatform>([
      "instagram",
      "tiktok",
      "youtube",
      "facebook",
      "twitter",
      "x",
      "linkedin",
      "threads",
      "spotify",
      "website",
      "blog",
      "other",
    ]);
    const rawPlatform = String(b.platform).trim().toLowerCase();
    const safePlatform: ContentPlatform = allowedPlatforms.has(rawPlatform as ContentPlatform)
      ? (rawPlatform as ContentPlatform)
      : "other";
    const item = db.createContentItem(workspaceId, {
      title: String(b.title).trim().slice(0, 180),
      platform: safePlatform,
      contentType: b.contentType || "Promotional Post",
      concept: b.concept || "",
      hook: b.hook || b.captionHook || "",
      captionHook: b.captionHook || b.hook || "",
      copy: b.copy || b.caption || "",
      caption: b.caption || b.copy || "",
      soundSnippet: b.soundSnippet,
      scheduledDate: b.scheduledDate || new Date().toISOString().split("T")[0],
      scheduledTime: b.scheduledTime || "12:00",
      cta: b.cta,
      status: b.status || "ready",
      priority: b.priority || "MEDIUM",
      releaseId: b.releaseId,
      releaseTitle: b.releaseTitle,
      contentPillar: b.contentPillar,
      assetId: b.assetId,
      assetIds: b.assetIds,
    });
    db.createAdminAuditLog({
      adminUserId: req.user!.id,
      adminEmail: req.user!.email,
      adminName: req.user!.fullName,
      adminRole: req.user!.systemRole || "admin",
      action: "ADMIN_CONTENT_ITEM_CREATED",
      targetType: "workspace",
      targetId: workspaceId,
      targetName: item.title,
      details: { contentItemId: item.id, workspaceId, releaseId: b.releaseId, status: item.status },
      ipAddress: req.ip || "127.0.0.1",
      result: "success",
    });
    res.status(201).json({ success: true, contentItem: item });
  }
);

apiRouter.put(
  "/admin/content-engine/workspaces/:workspaceId/items/:itemId",
  requireAuth,
  requireAdmin(["super_admin", "admin"]),
  (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId, itemId } = req.params;
    try {
      const updated = db.updateContentItem(itemId, workspaceId, req.body || {});
      res.json({ success: true, contentItem: updated });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || "Failed to update content item" });
    }
  }
);

apiRouter.delete(
  "/admin/content-engine/workspaces/:workspaceId/items/:itemId",
  requireAuth,
  requireAdmin(["super_admin", "admin"]),
  (req: AuthenticatedRequest, res: Response) => {
    const success = db.deleteContentItem(req.params.itemId, req.params.workspaceId);
    if (!success) return res.status(404).json({ error: "Content item not found" });
    res.json({ success: true });
  }
);

apiRouter.post(
  "/admin/content-engine/workspaces/:workspaceId/generate-opportunity-batch",
  requireAuth,
  requireAdmin(["super_admin", "admin"]),
  aiRateLimit,
  (req: AuthenticatedRequest, res: Response) => {
    const workspaceId = req.params.workspaceId;
    const ws = db.getWorkspaceById(workspaceId);
    if (!ws) return res.status(404).json({ error: "Workspace not found" });
    const { stage, releaseId, campaignId, productId, platform, count = 3 } = req.body || {};
    const parsedCount = Math.max(1, Math.min(10, Number(count) || 3));
    res.json({
      success: true,
      suggestions: buildWorkspaceContentBatchSuggestions(workspaceId, {
        stage,
        releaseId,
        campaignId,
        productId,
        platform,
        count: parsedCount,
      }),
    });
  }
);

// --- Creative Memory Routes (Phase 8 Multi-Scope Creative Memory System) ---
apiRouter.get("/workspaces/:workspaceId/creative-memory", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  const memory = db.getCreativeMemory(req.params.workspaceId);
  res.json({ creativeMemory: memory });
});

apiRouter.put("/workspaces/:workspaceId/creative-memory", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  if (!canEditWorkspaceContent(req.user!, req.params.workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Insufficient permissions to update creative memory" });
  }
  try {
    const updated = db.updateCreativeMemory(req.params.workspaceId, req.body);
    db.logActivity(
      req.params.workspaceId,
      req.user!.id,
      req.user!.email,
      "UPDATE_MEMORY",
      "creative_memory",
      updated.id,
      "Updated workspace creative memory & brand identity tokens"
    );
    res.json({ creativeMemory: updated });
  } catch (err: any) {
    res.status(400).json({ error: err.message || "Failed to update creative memory" });
  }
});

// Phase 8: Get Scoped Structured Memory Items
apiRouter.get("/workspaces/:workspaceId/memory/items", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  const { category, scope, status, entityType, entityId, search } = req.query as Record<string, string>;
  const items = db.getCreativeMemoryItems(req.params.workspaceId, {
    category: category as CreativeMemoryCategory,
    scope: scope as CreativeMemoryScope,
    status: status as any,
    entityType: entityType as any,
    entityId,
    search,
  });
  res.json({ items });
});

// Phase 8: Create Structured Memory Item
apiRouter.post("/workspaces/:workspaceId/memory/items", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  if (!canEditWorkspaceContent(req.user!, req.params.workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Insufficient permissions to create memory items" });
  }
  const { title, content, category, scope, entityType, entityId, entityName, tags, source, confidence, isPinned } = req.body;
  if (!content || !category) {
    return res.status(400).json({ error: "Content and category are required" });
  }

  const memoryItem = db.createCreativeMemoryItem(req.params.workspaceId, {
    userId: req.user!.id,
    title: title || `${category.toUpperCase()}: ${content.substring(0, 40)}...`,
    content,
    category,
    scope: scope || "workspace",
    entityType,
    entityId,
    entityName,
    tags: tags || [],
    source: source || "user_explicit",
    confidence: confidence !== undefined ? confidence : 100,
    status: "active",
    isPinned: Boolean(isPinned),
  });

  db.logActivity(
    req.params.workspaceId,
    req.user!.id,
    req.user!.email,
    "CREATE_MEMORY_ITEM",
    "creative_memory",
    memoryItem.id,
    `Added memory item: "${memoryItem.title}"`
  );

  res.status(201).json({ item: memoryItem });
});

// Phase 8: Update Structured Memory Item
apiRouter.put("/workspaces/:workspaceId/memory/items/:itemId", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  if (!canEditWorkspaceContent(req.user!, req.params.workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Insufficient permissions to update memory items" });
  }
  try {
    const updated = db.updateCreativeMemoryItem(req.params.workspaceId, req.params.itemId, req.body);
    if (!updated) {
      return res.status(404).json({ error: "Memory item not found" });
    }

    db.logActivity(
      req.params.workspaceId,
      req.user!.id,
      req.user!.email,
      "UPDATE_MEMORY_ITEM",
      "creative_memory",
      updated.id,
      `Updated memory item: "${updated.title}"`
    );

    res.json({ item: updated });
  } catch (err: any) {
    res.status(404).json({ error: err.message || "Memory item not found" });
  }
});

// Phase 8: Delete Structured Memory Item
apiRouter.delete("/workspaces/:workspaceId/memory/items/:itemId", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  if (!canDeleteWorkspaceContent(req.user!, req.params.workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Insufficient permissions to delete memory items" });
  }
  const success = db.deleteCreativeMemoryItem(req.params.workspaceId, req.params.itemId);
  if (!success) {
    return res.status(404).json({ error: "Memory item not found" });
  }

  db.logActivity(
    req.params.workspaceId,
    req.user!.id,
    req.user!.email,
    "DELETE_MEMORY_ITEM",
    "creative_memory",
    req.params.itemId,
    `Deleted memory item ${req.params.itemId}`
  );

  res.json({ success: true });
});

// Phase 8: Supersede Memory Item (Evolution Handling)
apiRouter.post("/workspaces/:workspaceId/memory/items/:itemId/supersede", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  if (!canEditWorkspaceContent(req.user!, req.params.workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Insufficient permissions to supersede memory items" });
  }
  const { title, content, category, tags, reason } = req.body;
  if (!content) {
    return res.status(400).json({ error: "New memory content is required to supersede" });
  }

  const existing = db.getCreativeMemoryItemById(req.params.workspaceId, req.params.itemId);
  if (!existing) {
    return res.status(404).json({ error: "Target memory item not found or unauthorized" });
  }

  const result = db.supersedeCreativeMemory(req.params.workspaceId, req.params.itemId, {
    userId: req.user!.id,
    title: title || `${existing.title} (Updated)`,
    content,
    category: category || existing.category,
    scope: existing.scope,
    entityType: existing.entityType,
    entityId: existing.entityId,
    entityName: existing.entityName,
    tags: tags || existing.tags,
    source: "user_explicit",
    confidence: existing.confidence || 95,
    status: "active",
    isPinned: existing.isPinned,
    metadata: {
      supersedeReason: reason || "Creative evolution",
      previousVersionId: req.params.itemId,
    },
  });

  db.logActivity(
    req.params.workspaceId,
    req.user!.id,
    req.user!.email,
    "SUPERSEDE_MEMORY",
    "creative_memory",
    result.newMemory.id,
    `Superseded memory item ${req.params.itemId} with new evolution "${result.newMemory.title}"`
  );

  res.status(201).json({ item: result.newMemory, oldItem: result.oldMemory });
});

// Phase 8: Pin / Unpin Memory Item
apiRouter.post("/workspaces/:workspaceId/memory/items/:itemId/pin", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  if (!canEditWorkspaceContent(req.user!, req.params.workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Insufficient permissions to pin memory items" });
  }
  const isPinned = Boolean(req.body.isPinned);
  const updated = db.updateCreativeMemoryItem(req.params.workspaceId, req.params.itemId, { isPinned });
  if (!updated) {
    return res.status(404).json({ error: "Memory item not found" });
  }
  res.json({ item: updated });
});

// Phase 8: Memory Candidates (AI Proposed Knowledge)
apiRouter.get("/workspaces/:workspaceId/memory/candidates", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  const candidates = db.getMemoryCandidates(req.params.workspaceId);
  res.json({ candidates });
});

apiRouter.post("/workspaces/:workspaceId/memory/candidates/:candidateId/resolve", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  if (!canEditWorkspaceContent(req.user!, req.params.workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Insufficient permissions to resolve memory candidates" });
  }
  const { action, editedData } = req.body; // action: 'approve' | 'reject' | 'edit'
  if (!action || !['approve', 'reject', 'edit', 'save', 'dismiss'].includes(action)) {
    return res.status(400).json({ error: "Valid action ('approve' | 'reject' | 'edit') is required" });
  }

  const dbAction = (action === 'reject' || action === 'dismiss') ? 'dismiss' : 'save';
  const result = db.resolveMemoryCandidate(req.params.workspaceId, req.params.candidateId, dbAction, editedData);
  if (!result) {
    return res.status(404).json({ error: "Candidate not found or already resolved" });
  }

  db.logActivity(
    req.params.workspaceId,
    req.user!.id,
    req.user!.email,
    "RESOLVE_MEMORY_CANDIDATE",
    "creative_memory",
    req.params.candidateId,
    `Resolved AI memory candidate: ${action}`
  );

  res.json({ success: true, createdItem: result.savedMemory, candidate: result.candidate });
});

// Phase 8: Memory Block Rules (Privacy & Exclusions)
apiRouter.get("/workspaces/:workspaceId/memory/block-rules", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  const rules = db.getMemoryBlockRules(req.params.workspaceId);
  res.json({ rules });
});

apiRouter.post("/workspaces/:workspaceId/memory/block-rules", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  if (!canEditWorkspaceContent(req.user!, req.params.workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Insufficient permissions to create memory block rules" });
  }
  const { pattern, reason } = req.body;
  if (!pattern) {
    return res.status(400).json({ error: "Pattern/keyword is required" });
  }

  const rule = db.createMemoryBlockRule(req.params.workspaceId, {
    pattern,
    reason: reason || 'User specified exclusion rule',
  });

  db.logActivity(
    req.params.workspaceId,
    req.user!.id,
    req.user!.email,
    "CREATE_MEMORY_BLOCK_RULE",
    "creative_memory",
    rule.id,
    `Created memory block rule for pattern: "${pattern}"`
  );

  res.status(201).json({ rule });
});

apiRouter.delete("/workspaces/:workspaceId/memory/block-rules/:ruleId", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  if (!canDeleteWorkspaceContent(req.user!, req.params.workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Insufficient permissions to delete memory block rules" });
  }
  const success = db.deleteMemoryBlockRule(req.params.ruleId, req.params.workspaceId);
  if (!success) {
    return res.status(404).json({ error: "Block rule not found" });
  }
  res.json({ success: true });
});

// Phase 8: Targeted Memory Retrieval Test & Verification
apiRouter.post("/workspaces/:workspaceId/memory/retrieve", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  const { query, category, scope, entityType, entityId, identityType, serviceType, limit } = req.body || {};
  const result = MemoryRetrievalService.retrieve(req.params.workspaceId, {
    query,
    category,
    scope,
    entityType,
    entityId,
    identityType,
    serviceType,
    limit: limit || 10,
  });
  res.json(result);
});

// ==========================================
// PHASE 9: CREATIVE RADAR API ENDPOINTS
// ==========================================

// Get Radar Signals (with filtering)
apiRouter.get("/workspaces/:workspaceId/radar/signals", requireAuth, requireWorkspaceAccess, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { category, severity, status, entityType, entityId, search, includeArchived, autoEvaluate } = req.query;
    
    // If no signals exist yet or autoEvaluate requested, trigger background scan
    const existing = db.getRadarSignals(req.params.workspaceId, { includeArchived: true });
    if (existing.length === 0 || autoEvaluate === "true") {
      await creativeRadarService.evaluateWorkspace(req.params.workspaceId);
    }

    const signals = db.getRadarSignals(req.params.workspaceId, {
      category: category as string,
      severity: severity as string,
      status: status as string,
      entityType: entityType as string,
      entityId: entityId as string,
      search: search as string,
      includeArchived: includeArchived === "true",
    });

    res.json({ signals });
  } catch (err: any) {
    console.error("[Radar Signals Error]", err);
    res.status(500).json({ error: err.message || "Failed to fetch radar signals", signals: [] });
  }
});

// Proactively Evaluate / Refresh Workspace Radar
apiRouter.post("/workspaces/:workspaceId/radar/evaluate", requireAuth, requireWorkspaceAccess, async (req: AuthenticatedRequest, res: Response) => {
  if (!canEditWorkspaceContent(req.user!, req.params.workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Insufficient permissions to evaluate creative radar" });
  }
  try {
    const result = await creativeRadarService.evaluateWorkspace(req.params.workspaceId);
    
    db.logActivity(
      req.params.workspaceId,
      req.user!.id,
      req.user!.email,
      "EVALUATE_CREATIVE_RADAR",
      "radar",
      req.params.workspaceId,
      `Executed proactive radar evaluation: ${result.signals.length} active signals, ${result.stats.bySeverity.critical} critical`
    );

    res.json(result);
  } catch (err: any) {
    console.error("[Radar Route Error]", err);
    res.status(500).json({ error: err.message || "Failed to evaluate radar" });
  }
});

// Get Workspace Radar Executive Digest
apiRouter.get("/workspaces/:workspaceId/radar/digest", requireAuth, requireWorkspaceAccess, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const result = await creativeRadarService.evaluateWorkspace(req.params.workspaceId);
    res.json({ digest: result.digest, stats: result.stats });
  } catch (err: any) {
    res.status(500).json({ error: err.message || "Failed to generate radar digest" });
  }
});

// Get Workspace Radar Stats
apiRouter.get("/workspaces/:workspaceId/radar/stats", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  const activeSignals = db.getRadarSignals(req.params.workspaceId, { includeArchived: false });
  const allSignals = db.getRadarSignals(req.params.workspaceId, { includeArchived: true });

  const stats = {
    totalActive: activeSignals.length,
    bySeverity: {
      critical: activeSignals.filter((s) => s.severity === "critical").length,
      high: activeSignals.filter((s) => s.severity === "high").length,
      medium: activeSignals.filter((s) => s.severity === "medium").length,
      low: activeSignals.filter((s) => s.severity === "low").length,
    },
    byCategory: {
      release: activeSignals.filter((s) => s.category === "release").length,
      campaign: activeSignals.filter((s) => s.category === "campaign").length,
      project: activeSignals.filter((s) => s.category === "project").length,
      content: activeSignals.filter((s) => s.category === "content").length,
      asset: activeSignals.filter((s) => s.category === "asset").length,
      studio: activeSignals.filter((s) => s.category === "studio").length,
    },
    byStatus: {
      new: allSignals.filter((s) => s.status === "new").length,
      acknowledged: allSignals.filter((s) => s.status === "acknowledged").length,
      actioned: allSignals.filter((s) => s.status === "actioned").length,
      dismissed: allSignals.filter((s) => s.status === "dismissed").length,
    },
  };

  res.json({ stats });
});

// Acknowledge a Radar Signal
apiRouter.post("/workspaces/:workspaceId/radar/signals/:signalId/acknowledge", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  if (!canEditWorkspaceContent(req.user!, req.params.workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Insufficient permissions to update radar signals" });
  }
  const signal = db.updateRadarSignalStatus(req.params.workspaceId, req.params.signalId, "acknowledged");
  if (!signal) {
    return res.status(404).json({ error: "Radar signal not found" });
  }

  db.logActivity(
    req.params.workspaceId,
    req.user!.id,
    req.user!.email,
    "ACKNOWLEDGE_RADAR_SIGNAL",
    "radar_signal",
    signal.id,
    `Acknowledged radar signal: "${signal.title}"`
  );

  res.json({ success: true, signal });
});

// Dismiss a Radar Signal
apiRouter.post("/workspaces/:workspaceId/radar/signals/:signalId/dismiss", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  if (!canEditWorkspaceContent(req.user!, req.params.workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Insufficient permissions to dismiss radar signals" });
  }
  const signal = db.updateRadarSignalStatus(req.params.workspaceId, req.params.signalId, "dismissed");
  if (!signal) {
    return res.status(404).json({ error: "Radar signal not found" });
  }

  db.logActivity(
    req.params.workspaceId,
    req.user!.id,
    req.user!.email,
    "DISMISS_RADAR_SIGNAL",
    "radar_signal",
    signal.id,
    `Dismissed radar signal: "${signal.title}"`
  );

  res.json({ success: true, signal });
});

// Action / Resolve a Radar Signal
apiRouter.post("/workspaces/:workspaceId/radar/signals/:signalId/action", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  if (!canEditWorkspaceContent(req.user!, req.params.workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Insufficient permissions to action radar signals" });
  }
  const signal = db.updateRadarSignalStatus(req.params.workspaceId, req.params.signalId, "actioned");
  if (!signal) {
    return res.status(404).json({ error: "Radar signal not found" });
  }

  db.logActivity(
    req.params.workspaceId,
    req.user!.id,
    req.user!.email,
    "ACTION_RADAR_SIGNAL",
    "radar_signal",
    signal.id,
    `Actioned & resolved radar signal: "${signal.title}"`
  );

  res.json({ success: true, signal });
});

// Batch Update Radar Signals
apiRouter.post("/workspaces/:workspaceId/radar/signals/batch", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  if (!canEditWorkspaceContent(req.user!, req.params.workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Insufficient permissions to update radar signals" });
  }
  const { signalIds, status } = req.body;
  if (!Array.isArray(signalIds) || !status) {
    return res.status(400).json({ error: "Array of signalIds and target status are required" });
  }

  const result = db.batchUpdateRadarSignals(req.params.workspaceId, signalIds, status);
  res.json(result);
});

// Ask Creative Brain to Diagnose & Plan Solution for a Radar Signal
apiRouter.post("/workspaces/:workspaceId/radar/signals/:signalId/ask-brain", requireAuth, requireWorkspaceAccess, aiRateLimit, async (req: AuthenticatedRequest, res: Response) => {
  const { query } = req.body || {};
  const queryCheck = validateBoundedString(query, "query", { maxLength: 2000 });
  if (!queryCheck.ok) {
    return res.status(400).json({ error: queryCheck.error });
  }
  try {
    const diagnostic = await creativeRadarService.explainAndSolveSignal(
      req.params.workspaceId,
      req.params.signalId,
      queryCheck.value || undefined
    );
    res.json(diagnostic);
  } catch (err: any) {
    console.error("[Radar Ask Brain Error]", err?.name || "RadarError");
    res.status(500).json({ error: "Failed to process AI diagnostic" });
  }
});

// --- Notifications & Activity Routes ---
export function computeEntityEtag(data: unknown): string {
  const hash = crypto.createHash("sha256").update(JSON.stringify(data)).digest("hex").slice(0, 16);
  return `"${hash}"`;
}

export function handleConditionalGet(
  req: Request,
  res: Response,
  data: unknown,
  etag?: string
): boolean {
  res.setHeader("Cache-Control", "private, no-cache");
  res.setHeader("Vary", "Authorization, Accept-Encoding");
  const resolvedEtag = etag || computeEntityEtag(data);
  res.setHeader("ETag", resolvedEtag);

  const ifNoneMatch = req.headers["if-none-match"];
  if (ifNoneMatch) {
    const rawMatch = ifNoneMatch.replace(/^W\//, "").replace(/"/g, "").trim();
    const cleanEtag = resolvedEtag.replace(/^W\//, "").replace(/"/g, "").trim();
    if (rawMatch === cleanEtag || ifNoneMatch.includes(cleanEtag)) {
      res.status(304).end();
      return true;
    }
  }
  return false;
}

apiRouter.get("/workspaces/:workspaceId/notifications", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  const q = req.query as Record<string, any>;
  const hasPaging = q?.limit !== undefined || q?.offset !== undefined;
  const parsedLimit = Number.parseInt(String(q?.limit ?? "50"), 10);
  const parsedOffset = Number.parseInt(String(q?.offset ?? "0"), 10);
  const limit = hasPaging ? (Number.isFinite(parsedLimit) ? Math.min(250, Math.max(1, parsedLimit)) : 50) : 80;
  const offset = hasPaging ? (Number.isFinite(parsedOffset) ? Math.max(0, parsedOffset) : 0) : 0;
  const notifications = db.getNotifications(req.params.workspaceId, req.user?.id, { limit, offset });
  const totalCount = db.getNotificationCount(req.params.workspaceId, req.user?.id);
  const payload = {
    notifications,
    total: totalCount,
    pagination: {
      total: totalCount,
      limit,
      offset,
      hasMore: offset + notifications.length < totalCount,
    },
  };
  if (handleConditionalGet(req, res, payload)) return;
  res.json(payload);
});

apiRouter.post("/workspaces/:workspaceId/notifications/:notifId/read", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  const success = db.markNotificationRead(req.params.notifId, req.params.workspaceId);
  res.json({ success });
});

apiRouter.get("/workspaces/:workspaceId/notification-preferences", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  const preferences = db.getWorkspaceNotificationPreferences(req.params.workspaceId);
  const payload = { preferences };
  if (handleConditionalGet(req, res, payload)) return;
  res.json(payload);
});

apiRouter.put("/workspaces/:workspaceId/notification-preferences", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  if (!canEditWorkspaceContent(req.user!, req.params.workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Insufficient permissions to update notification preferences" });
  }
  try {
    const preferences = db.updateWorkspaceNotificationPreferences(req.params.workspaceId, req.body || {});
    res.json({ preferences });
  } catch (err: any) {
    res.status(404).json({ error: err.message || "Workspace not found" });
  }
});

apiRouter.get("/workspaces/:workspaceId/activity-logs", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  const allLogs = db.getActivityLogs(req.params.workspaceId);
  const paged = applyOptionalPagination(allLogs, req.query as Record<string, any>);
  res.json({ activityLogs: paged.items, total: paged.pagination.total, pagination: paged.pagination });
});

// --- Creative Studio Service Brief Requests ---
apiRouter.get("/workspaces/:workspaceId/creative-requests", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  const requests = db.getCreativeRequests(req.params.workspaceId);
  // Security: internal production fields are never sent to customers or read-only support users.
  const isAdmin = isFullSystemAdmin(req.user!.systemRole);
  const sanitized = requests.map((r: any) => {
    const copy: any = { ...r };
    if (!isAdmin) {
      delete copy.internalNotes;
      delete copy.assignedAdminId;
      delete copy.assignedProducer;
      delete copy.productionStage;
      delete copy.qcReviews;
      // Customers see their own revision requests but never internal resolution data.
      if (copy.revisions?.length) {
        copy.revisions = copy.revisions.map((rv: any) => ({
          revisionNumber: rv.revisionNumber,
          reason: rv.reason,
          instructions: rv.instructions,
          status: rv.status,
          createdAt: rv.createdAt,
        }));
      }
      if (copy.approvals) {
        copy.approvals = copy.approvals.map((a: any) => ({ by: a.by, at: a.at, note: a.note }));
      }
    }
    return copy;
  });
  const paged = applyOptionalPagination(sanitized, req.query as Record<string, any>);
  res.json({ requests: paged.items, total: paged.pagination.total, pagination: paged.pagination });
});

apiRouter.post("/workspaces/:workspaceId/creative-requests", requireAuth, requireWorkspaceAccess, async (req: AuthenticatedRequest, res: Response) => {
  if (req.user?.email?.toLowerCase().endsWith("@keedohub.demo")) {
    return res.status(403).json({
      error: "Demo preview accounts cannot submit real KeedoHub Studio production orders.",
      code: "DEMO_ACTION_BLOCKED",
    });
  }
  if (!canEditWorkspaceContent(req.user!, req.params.workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Insufficient permissions to submit creative requests" });
  }
  const {
    serviceId,
    serviceName,
    budget,
    currency,
    deadline,
    briefDetails,
    title,
    description,
    requestType,
    projectId,
    releaseId,
    releaseAssetKey,
    sourceAudioAssetId,
    momentId,
    productId,
    brandOpportunityKey,
    instructions,
    references,
    assetIds,
    priority,
    assignedStudio,
    idempotencyKey,
  } = req.body || {};
  const idempotencyCheck = validateBoundedString(idempotencyKey, "idempotencyKey", { maxLength: 120 });
  if (!idempotencyCheck.ok) {
    return res.status(400).json({ error: idempotencyCheck.error });
  }
  const resolvedIdempotencyKey = idempotencyCheck.value || undefined;
  if (resolvedIdempotencyKey) {
    const existingReq = db.getCreativeRequestByIdempotencyKey(req.params.workspaceId, resolvedIdempotencyKey);
    if (existingReq) {
      const existingJob = db.getProductionJobs(req.params.workspaceId).find((j) => j.requestId === existingReq.id);
      const isAdmin = isFullSystemAdmin(req.user!.systemRole);
      return res.status(200).json({
        request: existingReq,
        ...(existingJob ? { job: isAdmin ? existingJob : sanitizeJobForClient(existingJob) } : {}),
        deduplicated: true,
      });
    }
  }
  const label = serviceName || title || requestType;
  const details = briefDetails || description;
  const labelCheck = validateBoundedString(label, "serviceName", { required: true, maxLength: 200 });
  if (!labelCheck.ok) {
    return res.status(400).json({ error: "Service name and brief details are required" });
  }
  const detailsCheck = validateBoundedString(details, "briefDetails", { required: true, maxLength: 10_000 });
  if (!detailsCheck.ok) {
    return res.status(400).json({ error: "Service name and brief details are required" });
  }

  const ws = db.getWorkspaceById(req.params.workspaceId);

  // Server-side Artist Content Studio access enforcement (Admin approval + plan tier)
  const reqCatalogProductId =
    typeof req.body?.metadata?.catalogProductId === "string" && req.body.metadata.catalogProductId.trim()
      ? req.body.metadata.catalogProductId.trim()
      : undefined;
  const isEvergreenRequest =
    req.body?.metadata?.evergreenEngine === true ||
    req.body?.metadata?.contentStudio === true ||
    Boolean(reqCatalogProductId && reqCatalogProductId.startsWith("evergreen-"));
  if (isEvergreenRequest || reqCatalogProductId) {
    const resolvedCatalog = resolveArtistCreativeCatalog(db.getPlatformSettings()?.artistCreativeCatalog);
    const catalogItem = reqCatalogProductId
      ? resolvedCatalog.find((c) => c.id === reqCatalogProductId)
      : resolvedCatalog.find(
          (c) =>
            c.title.toLowerCase() === String(labelCheck.value || "").toLowerCase() ||
            c.serviceName.toLowerCase() === String(labelCheck.value || "").toLowerCase()
        );
    if (isEvergreenRequest && (!catalogItem || catalogItem.published === false)) {
      return res.status(404).json({
        error: "This Artist Content Studio product is not published or unavailable.",
        code: "EVERGREEN_PRODUCT_UNAVAILABLE",
      });
    }
    if (catalogItem) {
      if (catalogItem.published === false) {
        return res.status(404).json({
          error: "This Artist Content Studio product is not published or unavailable.",
          code: "EVERGREEN_PRODUCT_UNAVAILABLE",
        });
      }
      const ent = db.getWorkspaceEntitlements(req.params.workspaceId, true);
      const effectiveTier = ent?.effectiveTier || "free";
      const access = evaluateEvergreenProductAccess({
        product: catalogItem,
        evergreenAccess: db.getWorkspaceEvergreenAccess(req.params.workspaceId),
        effectiveTier,
      });
      if (!access.adminApproved) {
        return res.status(403).json({
          error: access.accessReason,
          code: "EVERGREEN_APPROVAL_REQUIRED",
        });
      }
      if (!access.planEligible) {
        return res.status(403).json({
          error: access.accessReason,
          code: "MEMBERSHIP_UPGRADE_REQUIRED",
          requiredTier: catalogItem.tierAccess,
        });
      }
    }
  }

  let resolvedReleaseAssetKey = releaseAssetKey;
  if (releaseId) {
    if (ws && ws.identityType !== "artist") {
      return res.status(403).json({ error: "Release-linked creative requests are restricted to Artist workspaces" });
    }
    const release = db.getReleases(req.params.workspaceId).find((r) => r.id === releaseId);
    if (!release) {
      return res.status(404).json({ error: "Release not found in this workspace" });
    }
    resolvedReleaseAssetKey =
      releaseAssetKey ||
      extractReleaseAssetKeyFromInput({
        serviceId,
        serviceName: labelCheck.value,
        requestType,
        metadata: req.body.metadata,
      });
    const gateCheck = canRequestReleaseAsset(
      release,
      { serviceId, serviceName: labelCheck.value, requestType, releaseAssetKey: resolvedReleaseAssetKey, metadata: req.body.metadata },
      db.getCreativeRequests(req.params.workspaceId),
      db.getProductionJobs(req.params.workspaceId),
      db.getAssets(req.params.workspaceId)
    );
    if (!gateCheck.allowed) {
      const errCheck = gateCheck as { allowed: false; code: string; reason: string };
      return res.status(409).json({ error: errCheck.reason, code: errCheck.code });
    }
  }

  let validatedSourceAudioAssetId: string | undefined;
  const requestedSourceAudioId =
    typeof sourceAudioAssetId === "string" && sourceAudioAssetId.trim()
      ? sourceAudioAssetId.trim()
      : typeof req.body?.metadata?.sourceAudioAssetId === "string" && req.body.metadata.sourceAudioAssetId.trim()
      ? req.body.metadata.sourceAudioAssetId.trim()
      : undefined;
  if (requestedSourceAudioId) {
    if (ws && ws.identityType !== "artist") {
      return res.status(403).json({ error: "Source audio attachment is restricted to Artist workspaces" });
    }
    const audioAsset = db.getInternalAssetById(requestedSourceAudioId, req.params.workspaceId);
    if (!audioAsset || audioAsset.archived || audioAsset.category !== "audio") {
      return res.status(400).json({ error: "Referenced sourceAudioAssetId is not an active audio asset in this workspace" });
    }
    validatedSourceAudioAssetId = audioAsset.id;
  }

  const resolvedOpportunityKey: string | undefined =
    brandOpportunityKey || req.body?.metadata?.brandOpportunityKey || undefined;
  const resolvedMomentId: string | undefined =
    momentId || req.body?.metadata?.momentId || undefined;
  const resolvedProductId: string | undefined =
    productId || req.body?.metadata?.productId || undefined;

  if (resolvedMomentId || resolvedOpportunityKey) {
    if (ws && ws.identityType !== "brand") {
      return res.status(403).json({ error: "Brand opportunity or moment creative requests are restricted to Brand workspaces" });
    }
  }

  let linkedMoment: ReturnType<typeof db.getMilestones>[number] | undefined;
  if (resolvedMomentId) {
    linkedMoment = db.getMilestones(req.params.workspaceId).find((m) => m.id === resolvedMomentId && !m.releaseId);
    if (!linkedMoment) {
      return res.status(404).json({ error: "Business Moment not found in this workspace" });
    }
    if (linkedMoment.status === "cancelled") {
      return res.status(409).json({
        error: "Cannot commission new creative work for a cancelled Business Moment.",
        code: "CANCELLED_MOMENT_COMMISSION_BLOCKED",
      });
    }
  }

  if (projectId) {
    const projExists = db.getProjects(req.params.workspaceId).some((p) => p.id === projectId);
    if (!projExists) {
      return res.status(404).json({ error: "Referenced project not found in this workspace" });
    }
  }
  if (Array.isArray(assetIds) && assetIds.length > 0) {
    const assetRefCheck = validateWorkspaceEntityReferences(req.params.workspaceId, { assetIds });
    if (!assetRefCheck.ok) {
      return res.status(assetRefCheck.status).json({ error: assetRefCheck.error });
    }
  }

  let linkedProduct: ReturnType<typeof db.getProductById> | undefined;
  if (resolvedProductId) {
    if (ws && ws.identityType !== "brand") {
      return res.status(403).json({ error: "Product-linked creative requests are restricted to Brand workspaces" });
    }
    linkedProduct = db.getProductById(resolvedProductId, req.params.workspaceId);
    if (!linkedProduct) {
      return res.status(404).json({ error: "Product or service not found in this workspace" });
    }
  }

  if (ws?.identityType === "brand" && resolvedOpportunityKey) {
    const existingJobs = db.getProductionJobs(req.params.workspaceId);
    const activeMatch = db.getCreativeRequests(req.params.workspaceId).find((r) => {
      if (r.status === "cancelled") return false;
      const rOpp = (r as any).brandOpportunityKey || (r as any).metadata?.brandOpportunityKey;
      if (rOpp !== resolvedOpportunityKey) return false;
      const job = existingJobs.find((j) => j.requestId === r.id);
      if (job && (job.status === "DELIVERED" || job.status === "CANCELLED")) return false;
      return true;
    });
    if (activeMatch) {
      return res.status(409).json({
        error: `An active studio request already exists for opportunity '${resolvedOpportunityKey}'.`,
        code: "DUPLICATE_ACTIVE_OPPORTUNITY_REQUEST",
      });
    }
  }

  const resolvedKitId: string | undefined =
    typeof req.body?.metadata?.kitId === "string" && req.body.metadata.kitId.trim()
      ? req.body.metadata.kitId.trim()
      : undefined;
  if (resolvedKitId) {
    const BRAND_KIT_IDS = new Set([
      "brand-foundation-kit",
      "business-essentials-kit",
      "social-media-kit",
      "marketing-kit",
      "presentation-kit",
      "digital-brand-kit",
    ]);
    const ARTIST_KIT_IDS = new Set([
      "epk-kit",
      "artist-bio-kit",
      "booking-onesheet-kit",
      "press-media-kit",
      "brand-kit",
      "website-landing-kit",
      "merch-graphics-kit",
      "performance-promo-kit",
      "career-presentation-kit",
    ]);
    if (ws?.identityType === "artist" && BRAND_KIT_IDS.has(resolvedKitId)) {
      return res.status(403).json({
        error: "Brand kits are restricted to Brand workspaces.",
        code: "CROSS_TENANT_KIT_FORBIDDEN",
      });
    }
    if (ws?.identityType === "brand" && ARTIST_KIT_IDS.has(resolvedKitId)) {
      return res.status(403).json({
        error: "Artist career kits are restricted to Artist workspaces.",
        code: "CROSS_TENANT_KIT_FORBIDDEN",
      });
    }
    const existingJobs = db.getProductionJobs(req.params.workspaceId);
    const activeKitMatch = db.getCreativeRequests(req.params.workspaceId).find((r) => {
      if (r.status === "cancelled") return false;
      const rKit = (r as any).metadata?.kitId || (r as any).brandOpportunityKey;
      if (rKit !== resolvedKitId) return false;
      const job = existingJobs.find((j) => j.requestId === r.id);
      if (job && (job.status === "DELIVERED" || job.status === "CANCELLED")) return false;
      return true;
    });
    if (activeKitMatch) {
      return res.status(409).json({
        error: `An active studio request already exists for kit '${resolvedKitId}'.`,
        code: "DUPLICATE_ACTIVE_KIT_REQUEST",
      });
    }
  }

  if (Array.isArray(references)) {
    for (const refItem of references) {
      const candidate = typeof refItem === "string" ? refItem : refItem?.url;
      if (candidate && !isSafeAssetUrl(candidate)) {
        return res.status(400).json({ error: "Reference URL contains an unsupported or unsafe URL scheme" });
      }
    }
  }

  let finalBrief = detailsCheck.value;
  let finalMetadata: Record<string, any> | undefined =
    req.body?.metadata && typeof req.body.metadata === "object" ? { ...req.body.metadata } : undefined;

  if (ws?.identityType === "brand") {
    const brandCore = db.getBrandCore(req.params.workspaceId);
    const brandDNA = db.getBrandDNA(req.params.workspaceId);
    const tokens = extractBrandTokenSnapshot(brandCore, brandDNA, ws);
    const grounded = buildGroundedBrandRequestBrief({
      rawBrief: detailsCheck.value,
      tokens,
      product: linkedProduct,
      moment: linkedMoment,
    });
    finalBrief = grounded.enrichedBrief;
    finalMetadata = {
      ...(finalMetadata || {}),
      ...grounded.metadata,
      ...(resolvedOpportunityKey ? { brandOpportunityKey: resolvedOpportunityKey } : {}),
    };
  } else if (ws?.identityType === "artist") {
    const artistDna = db.getArtistDNA(req.params.workspaceId);
    const vi = getApprovedCreativeIdentity(artistDna);
    const isCampaignOrArtworkRequest =
      String(req.body?.serviceId || "").toLowerCase().includes("artwork") ||
      String(req.body?.serviceId || "").toLowerCase().includes("campaign") ||
      String(req.body?.requestType || "").toLowerCase().includes("campaign");
    if (vi && typeof vi === "object" && (isEvergreenRequest || !releaseId || isCampaignOrArtworkRequest)) {
      finalMetadata = {
        ...(finalMetadata || {}),
        visualIdentityApplied: {
          versionId: vi.id,
          versionNumber: vi.versionNumber || 1,
          directionName: vi.directionName,
          status: vi.status,
          visualMood: vi.visualMood,
          colorPalette: vi.colorPalette,
          typographyDirection: vi.typographyDirection,
          imageryRules: vi.imageryRules,
          photographyTreatment: vi.photographyTreatment,
          graphicElements: vi.graphicElements,
          consistencyRules: vi.consistencyRules,
          avoidRules: vi.avoidRules,
        },
      };
      if (!finalBrief.includes("Visual Identity Direction:")) {
        const guidance = buildCreativeIdentityGuidanceSummary(vi);
        if (guidance) {
          finalBrief = `${finalBrief}\n\nVisual Identity Direction: ${guidance}`;
        }
      }
    }
  }

  const entitlements = db.getWorkspaceEntitlements(req.params.workspaceId, true);
  if (entitlements) {
    const usage = db.getWorkspaceUsageMetrics(req.params.workspaceId);
    if (usage.requestsUsedThisCycle >= entitlements.limits.productionRequests) {
      return res.status(429).json({
        error: `Monthly studio brief allowance reached (${usage.requestsUsedThisCycle}/${entitlements.limits.productionRequests}) on your current plan. Upgrade to Pro for expanded capacity.`,
        code: "PRODUCTION_REQUEST_QUOTA_EXCEEDED",
      });
    }
  }

  const serverEntitlement =
    entitlements?.effectivePlanCode || resolveServerWorkspacePlan(ws, entitlements?.effectiveTier);
  const parsedBudget = Number(budget);
  const safeBudget = Number.isFinite(parsedBudget) && parsedBudget >= 0 ? parsedBudget : 0;

  const creativeRequest = db.createCreativeRequest(req.params.workspaceId, {
    userId: req.user!.id,
    serviceId: serviceId || "custom-studio-request",
    serviceName: labelCheck.value,
    budget: safeBudget,
    currency: currency || "USD",
    deadline: deadline || linkedMoment?.targetDate || "Flexible",
    briefDetails: finalBrief,
    status: "pending",
    title: title || labelCheck.value,
    description: description ? finalBrief : finalBrief,
    requestType: requestType || serviceName || "custom",
    projectId,
    releaseId,
    releaseAssetKey: resolvedReleaseAssetKey,
    ...(validatedSourceAudioAssetId ? { sourceAudioAssetId: validatedSourceAudioAssetId } : {}),
    momentId: linkedMoment?.id,
    productId: linkedProduct?.id,
    brandOpportunityKey: resolvedOpportunityKey,
    metadata: finalMetadata,
    instructions,
    references,
    assetIds,
    priority: priority || "medium",
    membershipEntitlement: serverEntitlement,
    lifecycleStatus: "SUBMITTED",
    assignedStudio,
    revisionCount: 0,
    approvals: [],
    deliverableIds: [],
    ...(resolvedIdempotencyKey ? { idempotencyKey: resolvedIdempotencyKey } : {}),
    updatedAt: new Date().toISOString(),
  } as any);

  // Sync to canonical Production Job engine with initial Creative Brain orchestration brief & route
  const proj = projectId ? db.getProjects(req.params.workspaceId).find((p) => p.id === projectId) : undefined;
  const resolvedIdentity: "artist" | "brand" = (ws?.identityType as any) || (serviceId?.startsWith("brand") ? "brand" : "artist");
  const initialOrchestration = buildInitialJobOrchestrationSummary({
    workspaceId: req.params.workspaceId,
    identity: resolvedIdentity,
    serviceId: serviceId || "custom-studio-request",
    serviceName: labelCheck.value,
    requestType: requestType || serviceName || "custom",
    briefDetails: finalBrief,
    releaseId,
    productId: linkedProduct?.id,
  });
  const createdJob = db.createProductionJob(req.params.workspaceId, {
    requestId: creativeRequest.id,
    userId: req.user!.id,
    customerName: req.user!.fullName || "Customer",
    customerEmail: req.user!.email,
    identity: resolvedIdentity,
    projectId,
    releaseId,
    releaseAssetKey: resolvedReleaseAssetKey,
    ...(validatedSourceAudioAssetId ? { sourceAudioAssetId: validatedSourceAudioAssetId } : {}),
    momentId: linkedMoment?.id,
    productId: linkedProduct?.id,
    brandOpportunityKey: resolvedOpportunityKey,
    metadata: finalMetadata,
    projectTitle: proj?.title,
    serviceId: serviceId || "custom-studio-request",
    serviceName: labelCheck.value,
    deliverables: [],
    assignedStudio: (assignedStudio as any) || initialOrchestration.recommendedStudio || "artwork",
    assignedProducer: undefined,
    assignedAdminId: undefined,
    priority: priority || "medium",
    dueDate: deadline || linkedMoment?.targetDate || "Flexible",
    status: "SUBMITTED",
    originalBriefDetails: finalBrief,
    orchestrationSummary: initialOrchestration,
    internalNotes: "New studio request submitted. Pending triage.",
    clientVisibleNotes: "Your request has been received and added to the studio intake queue.",
    revisions: [],
    approvals: [],
  } as any);

  try {
    const isBrand = ws?.identityType === "brand";
    void notificationService.emit({
      workspaceId: req.params.workspaceId,
      eventType: isBrand ? "brand.request_submitted" : "production.request_submitted",
      title: isBrand ? "Brand Creative Brief Submitted" : "Creative Request Submitted",
      message: `Your request for '${labelCheck.value}' was received and queued for studio production.`,
      category: isBrand ? "brand" : "production",
      severity: "low",
      type: "info",
      identityContext: isBrand ? "brand" : "artist",
      userId: req.user!.id,
      entityType: "creative_request",
      entityId: creativeRequest.id,
      entityTitle: labelCheck.value,
      actionTab: "requests",
      actionLabel: "View Request",
      link: projectId ? `/projects?id=${projectId}` : "/requests",
      idempotencyKey: `${isBrand ? "brand" : "production"}.submitted:${creativeRequest.id}`,
      channels: ["in_app", "email"],
      metadata: { productionJobId: createdJob.id },
    });
  } catch (_err) {
    // Non-fatal
  }

  db.logActivity(
    req.params.workspaceId,
    req.user!.id,
    req.user!.email,
    "SUBMIT_STUDIO_BRIEF",
    "creative_request",
    creativeRequest.id,
    `Submitted custom studio request for '${labelCheck.value}'`
  );

  try {
    await db.flushPersistence();
  } catch {
    return res.status(503).json({
      error: "Persistence write failed; please retry shortly.",
      code: "PERSISTENCE_WRITE_FAILED",
    });
  }

  const isAdmin = isFullSystemAdmin(req.user!.systemRole);
  res.status(201).json({
    request: creativeRequest,
    job: isAdmin ? createdJob : sanitizeJobForClient(createdJob),
  });
});

// Phase 1 & 6: request lifecycle update (customer visible status + full-admin production routing).
apiRouter.put("/workspaces/:workspaceId/creative-requests/:requestId", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  const list = db.getCreativeRequests(req.params.workspaceId);
  const found: any = list.find((r: any) => r.id === req.params.requestId);
  if (!found) return res.status(404).json({ error: "Request not found" });

  // Strictly only full system admins (super_admin | admin) may touch production routing; support is read-only.
  const isAdmin = isFullSystemAdmin(req.user!.systemRole);
  const pairedJob = db.getProductionJobByRequestId(found.id);
  if (isAdmin) {
    const blocked = new Set(["id", "workspaceId", "userId", "createdAt", "membershipEntitlement", "originalBriefDetails"]);
    const allowedAdminKeys = new Set([
      "priority",
      "instructions",
      "references",
      "requestType",
      "title",
      "description",
      "lifecycleStatus",
      "assignedStudio",
      "assignedProducer",
      "assignedAdminId",
      "internalNotes",
      "clientVisibleNotes",
      "deadline",
      "deliverableIds",
      "productionStage",
      "blockedReason",
    ]);
    const safeAdminPatch: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(req.body || {})) {
      if (blocked.has(k)) {
        return res.status(403).json({ error: `Forbidden: Field '${k}' is immutable or server-derived` });
      }
      if (allowedAdminKeys.has(k) && v !== undefined) {
        safeAdminPatch[k] = v;
      }
    }
    if (safeAdminPatch.lifecycleStatus !== undefined) {
      const requestedTarget = String(safeAdminPatch.lifecycleStatus).trim().toUpperCase();
      const prevStatus = (found.lifecycleStatus || "SUBMITTED").toUpperCase();
      if (!canTransitionRequest(prevStatus, requestedTarget)) {
        return res.status(409).json({ error: `Invalid request lifecycle transition: ${prevStatus} → ${requestedTarget}` });
      }
      const mappedJobStatus = tryNormalizeRequestStageToJobStatus(requestedTarget);
      if (!mappedJobStatus) {
        return res.status(400).json({ error: `Unknown lifecycleStatus '${requestedTarget}'` });
      }
      if (mappedJobStatus === "DELIVERED" && (!pairedJob || (pairedJob.status !== "APPROVED" && pairedJob.status !== "DELIVERED"))) {
        return res.status(409).json({ error: "Cannot mark request delivered before client approval and final delivery via /deliver." });
      }
      if (pairedJob && !canTransitionJob(pairedJob.status, mappedJobStatus)) {
        return res.status(409).json({ error: `Invalid production job transition: ${pairedJob.status} → ${mappedJobStatus}` });
      }
      safeAdminPatch.lifecycleStatus = requestedTarget;
      safeAdminPatch.status = normalizeJobStatusToLegacyRequestStatus(mappedJobStatus);
    }
    Object.assign(found, safeAdminPatch, { updatedAt: new Date().toISOString() });
  } else {
    if (!canEditWorkspaceContent(req.user!, req.params.workspaceId)) {
      return res.status(403).json({ error: "Forbidden: Insufficient permissions to update creative requests" });
    }
    // Reject attempts to alter server-managed entitlement or production lifecycle fields.
    const protectedCustomerFields = ["membershipEntitlement", "lifecycleStatus", "status", "assignedStudio", "assignedProducer", "assignedAdminId", "internalNotes", "deliverableIds", "revisions", "approvals", "originalBriefDetails"];
    for (const pf of protectedCustomerFields) {
      if (req.body && pf in req.body) {
        return res.status(403).json({ error: `Forbidden: '${pf}' is server-managed and cannot be modified by workspace users` });
      }
    }
    // Customers may only adjust non-lifecycle brief fields.
    const whitelist = ["priority", "instructions", "references", "requestType", "title", "description"];
    const patch: Record<string, unknown> = {};
    for (const k of whitelist) {
      if (req.body && k in req.body) patch[k] = req.body[k];
    }
    Object.assign(found, patch, { updatedAt: new Date().toISOString() });
  }

  // Keep paired production_job synchronized on admin metadata/status updates
  if (pairedJob && isAdmin) {
    const jobPatch: Record<string, any> = {};
    if (found.lifecycleStatus) jobPatch.status = normalizeRequestStageToJobStatus(found.lifecycleStatus);
    if (found.assignedStudio) jobPatch.assignedStudio = found.assignedStudio;
    if ("assignedProducer" in found) jobPatch.assignedProducer = found.assignedProducer;
    if ("assignedAdminId" in found) jobPatch.assignedAdminId = found.assignedAdminId;
    if (found.priority) jobPatch.priority = found.priority;
    if (found.deadline) jobPatch.dueDate = found.deadline;
    if (found.internalNotes !== undefined) jobPatch.internalNotes = found.internalNotes;
    if (found.clientVisibleNotes !== undefined) jobPatch.clientVisibleNotes = found.clientVisibleNotes;
    if (found.blockedReason !== undefined) jobPatch.blockedReason = found.blockedReason;
    if (Object.keys(jobPatch).length > 0) {
      db.updateProductionJob(pairedJob.id, jobPatch, {
        actor: { id: req.user!.id, name: req.user!.fullName || req.user!.email, role: req.user!.systemRole || "admin" },
      });
    }
  } else {
    db.save();
  }
  res.json({ request: found });
});

// Phase 6: Client clarification response preserving original brief
apiRouter.post("/workspaces/:workspaceId/creative-requests/:requestId/clarify", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  if (!canEditWorkspaceContent(req.user!, req.params.workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Insufficient permissions to submit brief clarifications" });
  }
  const { clarificationId, response } = req.body || {};
  const respCheck = validateBoundedString(response, "response", { required: true, minLength: 2, maxLength: 5000 });
  if (!respCheck.ok) {
    return res.status(400).json({ error: respCheck.error });
  }
  const found = db.getCreativeRequests(req.params.workspaceId).find((r) => r.id === req.params.requestId);
  if (!found) return res.status(404).json({ error: "Request not found" });

  const pairedJob = db.getProductionJobByRequestId(found.id);
  if (!pairedJob) return res.status(404).json({ error: "Production job not found for this request" });

  try {
    const result = db.submitClarificationResponse(pairedJob.id, {
      clarificationId,
      response: respCheck.value,
      actor: { id: req.user!.id, name: req.user!.fullName || req.user!.email, role: "client" },
    });
    db.resolveNotificationsByFingerprintPrefix(req.params.workspaceId, `pjob_clarify:${pairedJob.id}`);
    void notificationService.emit({
      workspaceId: req.params.workspaceId,
      eventType: "production.clarification_received",
      title: "Brief Clarification Received",
      message: `Clarification response submitted for '${pairedJob.serviceName}'. Production queue resumed.`,
      category: "production",
      severity: "low",
      type: "info",
      userId: req.user!.id,
      entityType: "production_job",
      entityId: pairedJob.id,
      entityTitle: pairedJob.serviceName,
      actionTab: "requests",
      actionLabel: "View Request",
      idempotencyKey: `pjob_clarify_recv:${pairedJob.id}:${result.clarification.id}`,
      channels: ["in_app"],
    });
    db.logActivity(
      req.params.workspaceId,
      req.user!.id,
      req.user!.email,
      "SUBMIT_BRIEF_CLARIFICATION",
      "production_job",
      pairedJob.id,
      `Submitted clarification response for '${pairedJob.serviceName}'`
    );
    const isAdmin = isFullSystemAdmin(req.user!.systemRole);
    res.json({
      success: true,
      clarification: result.clarification,
      request: db.getCreativeRequestById(found.id),
      job: isAdmin ? result.job : sanitizeJobForClient(result.job),
    });
  } catch (err: any) {
    res.status(err.statusCode || 409).json({ error: err.message || "Unable to submit clarification" });
  }
});

// Customer revision request — guarded by plan revision allowance, synced 1:1 with paired production job without double-counting.
apiRouter.post("/workspaces/:workspaceId/creative-requests/:requestId/revision", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  if (!canRequestRevisionsInWorkspace(req.user!, req.params.workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Insufficient permissions to request revisions" });
  }
  const { reason, instructions } = req.body || {};
  if (!reason || typeof reason !== "string" || !reason.trim()) {
    return res.status(400).json({ error: "A short reason for the revision is required" });
  }
  const found: any = db.getCreativeRequests(req.params.workspaceId).find((r: any) => r.id === req.params.requestId);
  if (!found) return res.status(404).json({ error: "Request not found" });
  const stage = found.lifecycleStatus || "SUBMITTED";
  if (!canAcceptRevision(stage)) {
    return res.status(409).json({ error: "This request is not in a review state yet. Revisions open when work moves into review." });
  }
  const ws = db.getWorkspaceById(req.params.workspaceId);
  const entitlements = db.getWorkspaceEntitlements(req.params.workspaceId, true);
  const resolvedPlan = ws
    ? resolveServerWorkspacePlan(ws, entitlements?.effectiveTier)
    : ((found.membershipEntitlement as string) || "artist_free");
  const revLimit = entitlements
    ? entitlements.limits.revisions
    : resolvedPlan.endsWith("_premier") || resolvedPlan === "premier"
    ? 8
    : resolvedPlan.endsWith("_pro") ||
      resolvedPlan === "pro" ||
      resolvedPlan === "agency" ||
      resolvedPlan === "label" ||
      resolvedPlan === "enterprise"
    ? 5
    : 2;
  const used = Math.max(found.revisionCount || 0, found.revisions?.length || 0);
  if (used >= revLimit) {
    const upgradeHint =
      resolvedPlan.endsWith("_premier") || resolvedPlan === "premier"
        ? "Contact Studio support if you need additional rounds."
        : resolvedPlan.endsWith("_pro") || resolvedPlan === "pro"
        ? "Upgrade to Premier for a higher allowance."
        : "Upgrade to Pro or Premier for a higher allowance.";
    return res.status(429).json({
      error: `Revision limit reached for your current membership (${used}/${revLimit}). ${upgradeHint}`,
    });
  }
  // db.addCreativeRequestRevision syncs status and revision record onto the paired production_job in one atomic step
  const revision = db.addCreativeRequestRevision(found.id, {
    requestedByUserId: req.user!.id,
    requestedByName: req.user!.fullName || req.user!.email,
    feedbackNotes: instructions && typeof instructions === "string" && instructions.trim()
      ? `${reason.trim()} — ${instructions.trim()}`
      : reason.trim(),
    revisionNumber: used + 1,
    reason: reason.trim(),
    instructions: (instructions || "").trim(),
    previousDeliverableId: found.deliverableIds?.[found.deliverableIds.length - 1],
    status: "OPEN",
    requestedBy: "customer",
  } as any);

  try {
    db.emitOperationalNotification(req.params.workspaceId, {
      eventType: "revisionAlerts",
      fingerprint: `pjob_revision:${found.id}:rev:${used + 1}`,
      title: "Revision Requested",
      message: `Revision #${used + 1} for '${found.title || found.serviceName}' has been submitted to the production team.`,
      category: "studio",
      severity: "medium",
      type: "info",
      actionTab: "requests",
      actionLabel: "View Revision Status",
      entityType: "creative_request",
      entityId: found.id,
      entityTitle: found.title || found.serviceName,
      link: found.projectId ? `/projects?id=${found.projectId}` : "/requests",
    });
  } catch {
    // Non-fatal
  }

  db.logActivity(
    req.params.workspaceId,
    req.user!.id,
    req.user!.email,
    "REQUEST_REVISION",
    "creative_request",
    found.id,
    `Customer requested revision #${used + 1} on '${found.title || found.serviceName}'`
  );
  res.status(201).json({ revision, request: db.getCreativeRequestById(found.id) });
});

// ==========================================
// PRODUCTION JOB ENGINE (Customer & Project Review Room)
// ==========================================

apiRouter.get("/workspaces/:workspaceId/production-jobs", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  const { projectId } = req.query;
  const jobs = db.getProductionJobs(req.params.workspaceId, projectId as string | undefined);
  const isAdmin = isFullSystemAdmin(req.user!.systemRole);
  const sanitized = jobs.map((job) =>
    isAdmin ? job : job.identity === "artist" ? sanitizeJobForArtistClient(job) : sanitizeJobForClient(job)
  );
  const paged = applyOptionalPagination(sanitized, req.query as Record<string, any>);
  res.json({ jobs: paged.items, total: paged.pagination.total, pagination: paged.pagination });
});

apiRouter.get("/workspaces/:workspaceId/production-jobs/:jobId", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  const job = db.getProductionJobById(req.params.jobId);
  if (!job || job.workspaceId !== req.params.workspaceId) {
    return res.status(404).json({ error: "Production job not found" });
  }
  const isAdmin = isFullSystemAdmin(req.user!.systemRole);
  res.json({
    job: isAdmin ? job : job.identity === "artist" ? sanitizeJobForArtistClient(job) : sanitizeJobForClient(job),
  });
});

apiRouter.post("/workspaces/:workspaceId/production-jobs/:jobId/clarify", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  if (!canEditWorkspaceContent(req.user!, req.params.workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Insufficient permissions to submit brief clarifications" });
  }
  const { clarificationId, response } = req.body || {};
  const respCheck = validateBoundedString(response, "response", { required: true, minLength: 2, maxLength: 5000 });
  if (!respCheck.ok) {
    return res.status(400).json({ error: respCheck.error });
  }
  const job = db.getProductionJobById(req.params.jobId);
  if (!job || job.workspaceId !== req.params.workspaceId) {
    return res.status(404).json({ error: "Production job not found" });
  }
  try {
    const result = db.submitClarificationResponse(job.id, {
      clarificationId,
      response: respCheck.value,
      actor: { id: req.user!.id, name: req.user!.fullName || req.user!.email, role: "client" },
    });
    db.resolveNotificationsByFingerprintPrefix(req.params.workspaceId, `pjob_clarify:${job.id}`);
    void notificationService.emit({
      workspaceId: req.params.workspaceId,
      eventType: "production.clarification_received",
      title: "Brief Clarification Received",
      message: `Clarification response submitted for '${job.serviceName}'. Production queue resumed.`,
      category: "production",
      severity: "low",
      type: "info",
      userId: req.user!.id,
      entityType: "production_job",
      entityId: job.id,
      entityTitle: job.serviceName,
      actionTab: "my-work",
      actionLabel: "View Job",
      idempotencyKey: `pjob_clarify_recv:${job.id}:${result.clarification.id}`,
      channels: ["in_app"],
    });
    db.logActivity(
      req.params.workspaceId,
      req.user!.id,
      req.user!.email,
      "SUBMIT_BRIEF_CLARIFICATION",
      "production_job",
      job.id,
      `Submitted clarification for '${job.serviceName}'`
    );
    const isAdmin = isFullSystemAdmin(req.user!.systemRole);
    res.json({ success: true, clarification: result.clarification, job: isAdmin ? result.job : sanitizeJobForClient(result.job) });
  } catch (err: any) {
    res.status(err.statusCode || 409).json({ error: err.message || "Unable to submit clarification" });
  }
});

// Phase 6: Workspace-authorized deliverable access & download gate check
apiRouter.get(
  "/workspaces/:workspaceId/production-jobs/:jobId/deliverables/:deliverableId/versions/:versionNumber/access",
  requireAuth,
  requireWorkspaceAccess,
  (req: AuthenticatedRequest, res: Response) => {
    const job = db.getProductionJobById(req.params.jobId);
    if (!job || job.workspaceId !== req.params.workspaceId) {
      return res.status(404).json({ error: "Production job not found" });
    }
    const deliverable = (job.deliverables || []).find((d) => d.id === req.params.deliverableId);
    if (!deliverable) {
      return res.status(404).json({ error: "Deliverable not found" });
    }
    const verNum = Number(req.params.versionNumber);
    const version = (deliverable.versions || []).find((v) => v.versionNumber === verNum);
    if (!version) {
      return res.status(404).json({ error: "Deliverable version not found" });
    }
    const isAdmin = isFullSystemAdmin(req.user!.systemRole);
    if (!isAdmin && ((version.status as string) === "internal" || version.status === "internal_review")) {
      return res.status(403).json({ error: "Forbidden: Internal draft versions are restricted to studio staff." });
    }
    const isApprovedOrDelivered =
      deliverable.status === "approved" ||
      version.status === "approved" ||
      job.status === "DELIVERED";
    const canDownload = isAdmin || (Boolean(deliverable.downloadAllowed) && isApprovedOrDelivered);
    const wantDownload = req.query.mode === "download";
    if (wantDownload && !canDownload) {
      return res.status(403).json({ error: "Forbidden: Source file downloads are disabled until final approval or unlock." });
    }
    res.json({
      allowed: true,
      deliverableId: deliverable.id,
      deliverableTitle: deliverable.title,
      versionNumber: version.versionNumber,
      downloadAllowed: canDownload,
      previewUrl: version.previewUrl,
      fileUrl: canDownload ? version.fileUrl : version.previewUrl,
      fileType: version.fileType,
      fileSize: version.fileSize,
      fileSizeBytes: version.fileSizeBytes,
      specsVerified: version.specsVerified ?? true,
    });
  }
);

apiRouter.post(["/workspaces/:workspaceId/production-jobs/:jobId/revision", "/workspaces/:workspaceId/production-jobs/:jobId/revisions"], requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  if (!canRequestRevisionsInWorkspace(req.user!, req.params.workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Insufficient permissions to request revisions" });
  }
  const { deliverableId, deliverableTitle, versionNumber, reason, requestedChanges, referenceUrl } = req.body || {};
  const reasonCheck = validateBoundedString(reason, "reason", { required: true, maxLength: 3000 });
  if (!reasonCheck.ok) {
    return res.status(400).json({ error: "A clear reason for the revision is required" });
  }
  const refCheck = validateAssetUrlField(referenceUrl, "referenceUrl");
  if (!refCheck.ok) {
    return res.status(400).json({ error: refCheck.error });
  }

  const job = db.getProductionJobById(req.params.jobId);
  if (!job || job.workspaceId !== req.params.workspaceId) {
    return res.status(404).json({ error: "Production job not found" });
  }
  if (isTerminalJobStatus(job.status) || (!canAcceptRevision(job.status) && job.status !== "REVISION_REQUESTED")) {
    return res.status(409).json({ error: `Cannot request revisions while production job is in status '${job.status}'` });
  }

  const ws = db.getWorkspaceById(req.params.workspaceId);
  const linkedReq = job.requestId ? db.getCreativeRequestById(job.requestId) : undefined;
  const entitlements = db.getWorkspaceEntitlements(req.params.workspaceId, true);
  const resolvedPlan = ws
    ? resolveServerWorkspacePlan(ws, entitlements?.effectiveTier)
    : (linkedReq?.membershipEntitlement || "artist_free");
  const revLimit = entitlements
    ? entitlements.limits.revisions
    : resolvedPlan.endsWith("_premier") || resolvedPlan === "premier"
    ? 8
    : resolvedPlan.endsWith("_pro") ||
      resolvedPlan === "pro" ||
      resolvedPlan === "agency" ||
      resolvedPlan === "label" ||
      resolvedPlan === "enterprise"
    ? 5
    : 2;
  const used = Math.max(linkedReq?.revisionCount || 0, job.revisions?.length || 0);
  if (used >= revLimit) {
    const upgradeHint =
      resolvedPlan.endsWith("_premier") || resolvedPlan === "premier"
        ? "Contact Studio support if you need additional rounds."
        : resolvedPlan.endsWith("_pro") || resolvedPlan === "pro"
        ? "Upgrade to Premier for a higher allowance."
        : "Upgrade to Pro or Premier for a higher allowance.";
    return res.status(429).json({
      error: `Revision limit reached for your current membership (${used}/${revLimit}). ${upgradeHint}`,
    });
  }

  const result = db.addJobRevision(job.id, {
    deliverableId,
    deliverableTitle,
    versionNumber: Number(versionNumber) || undefined,
    reason: reasonCheck.value,
    requestedChanges: typeof requestedChanges === "string" && requestedChanges.trim() ? requestedChanges.trim().slice(0, 5000) : reasonCheck.value,
    referenceUrl: refCheck.value,
    requestedBy: req.user!.fullName || "Client",
    requesterId: req.user!.id,
  });

  db.logActivity(
    req.params.workspaceId,
    req.user!.id,
    req.user!.email,
    "REQUEST_REVISION",
    "production_job",
    job.id,
    `Revision requested on '${job.serviceName}': ${reasonCheck.value}`
  );

  try {
    db.emitOperationalNotification(req.params.workspaceId, {
      eventType: "revisionAlerts",
      fingerprint: `pjob_revision:${job.id}:${result.revision.id}`,
      title: "Revision Requested",
      message: `Your revision request for '${job.serviceName}' has been submitted and queued with the production team.`,
      category: "studio",
      severity: "medium",
      type: "info",
      actionTab: "requests",
      actionLabel: "View Requests",
      entityType: "production_job",
      entityId: job.id,
      entityTitle: job.serviceName,
      link: job.projectId ? `/projects?id=${job.projectId}` : "/requests",
    });
  } catch (_err) {
    // Non-fatal
  }

  const isAdmin = isFullSystemAdmin(req.user!.systemRole);
  res.status(201).json({ success: true, job: isAdmin ? result.job : sanitizeJobForClient(result.job), revision: result.revision });
});

apiRouter.post("/workspaces/:workspaceId/production-jobs/:jobId/approve", requireAuth, requireWorkspaceAccess, async (req: AuthenticatedRequest, res: Response) => {
  if (!canApproveInWorkspace(req.user!, req.params.workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Insufficient permissions to approve production deliverables" });
  }
  const { deliverableId, versionNumber, note, finalizeNow } = req.body || {};
  if (finalizeNow && !canManageWorkspace(req.user!, req.params.workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Only workspace owners or admins can auto-finalize delivery" });
  }

  const job = db.getProductionJobById(req.params.jobId);
  if (!job || job.workspaceId !== req.params.workspaceId) {
    return res.status(404).json({ error: "Production job not found" });
  }
  if (isTerminalJobStatus(job.status) || !canAcceptClientApproval(job.status)) {
    return res.status(409).json({ error: `Production job in status '${job.status}' cannot be approved` });
  }

  let result: ReturnType<typeof db.addJobApproval>;
  let createdAssets: any[] = [];
  try {
    result = db.addJobApproval(job.id, {
      deliverableId,
      versionNumber: Number(versionNumber) || undefined,
      approvedBy: req.user!.id,
      approvedByName: req.user!.fullName || "Client",
      note,
    });

    // Only managers/owners may explicitly auto-finalize, or auto-deliver once all deliverables are approved by an authorized approver (unless finalizeNow is explicitly false)
    if (finalizeNow !== false && ((finalizeNow && canManageWorkspace(req.user!, req.params.workspaceId)) || result.job.status === "APPROVED")) {
      const finalResult = db.finalizeJobDelivery(job.id, {
        deliveredBy: req.user!.id,
        deliveredByName: req.user!.fullName || "Client Approved",
        note: note || "Client approved deliverables. Assets created and dispatched to Project & Library.",
      });
      createdAssets = finalResult.createdAssets;
      result.job = finalResult.job;
    }
  } catch (err: any) {
    return res.status(409).json({ error: err.message || "Cannot approve production deliverable" });
  }

  db.resolveNotificationsByFingerprintPrefix(req.params.workspaceId, `pjob_client_review:${job.id}`);
  db.logActivity(
    req.params.workspaceId,
    req.user!.id,
    req.user!.email,
    "APPROVE_PRODUCTION",
    "production_job",
    job.id,
    `Approved deliverable on '${job.serviceName}'`
  );

  try {
    db.emitOperationalNotification(req.params.workspaceId, {
      eventType: "deliveryAlerts",
      fingerprint: `pjob_delivered:${job.id}`,
      title: "Creative Work Approved",
      message: `You approved '${job.serviceName}'. Deliverables have been finalized and placed in your Project and Library.`,
      category: "studio",
      severity: "low",
      type: "success",
      actionTab: "library",
      actionLabel: "Open Asset Library",
      entityType: "production_job",
      entityId: job.id,
      entityTitle: job.serviceName,
      link: job.projectId ? `/projects?id=${job.projectId}` : "/library",
    });
  } catch (_err) {
    // Non-fatal
  }

  try {
    await db.flushPersistence();
  } catch {
    return res.status(503).json({ error: "Persistence write failed; please retry shortly.", code: "PERSISTENCE_WRITE_FAILED" });
  }

  const isAdmin = isFullSystemAdmin(req.user!.systemRole);
  res.json({ success: true, job: isAdmin ? result.job : sanitizeJobForClient(result.job), createdAssets });
});

apiRouter.post("/workspaces/:workspaceId/production-jobs/:jobId/comments", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  if (!canCommentInWorkspace(req.user!, req.params.workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Insufficient permissions to comment on deliverables" });
  }
  const { deliverableId, versionNumber, content } = req.body || {};
  const contentCheck = validateBoundedString(content, "content", { required: true, maxLength: 5000 });
  if (!deliverableId || !contentCheck.ok) {
    return res.status(400).json({ error: "deliverableId and comment content are required" });
  }

  const job = db.getProductionJobById(req.params.jobId);
  if (!job || job.workspaceId !== req.params.workspaceId) {
    return res.status(404).json({ error: "Production job not found" });
  }

  const isAdmin = isFullSystemAdmin(req.user!.systemRole);
  const comment = db.addDeliverableComment(job.id, deliverableId, Number(versionNumber) || 1, {
    authorId: req.user!.id,
    authorName: req.user!.fullName || "User",
    authorRole: isAdmin ? "admin" : "client",
    content: contentCheck.value,
  });

  res.status(201).json({ success: true, comment });
});

apiRouter.post("/workspaces/:workspaceId/production-jobs/:jobId/finalize-delivery", requireAuth, requireWorkspaceAccess, async (req: AuthenticatedRequest, res: Response) => {
  if (!canManageWorkspace(req.user!, req.params.workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Only workspace owners, admins, or studio staff can finalize delivery" });
  }

  const job = db.getProductionJobById(req.params.jobId);
  if (!job || job.workspaceId !== req.params.workspaceId) {
    return res.status(404).json({ error: "Production job not found" });
  }

  const { note } = req.body || {};
  try {
    const { job: updatedJob, createdAssets } = db.finalizeJobDelivery(job.id, {
      deliveredBy: req.user!.id,
      deliveredByName: req.user!.fullName || "Delivery Manager",
      note,
    });

    db.resolveNotificationsByFingerprintPrefix(req.params.workspaceId, `pjob_client_review:${job.id}`);
    db.logActivity(
      req.params.workspaceId,
      req.user!.id,
      req.user!.email,
      "FINALIZE_DELIVERY",
      "production_job",
      job.id,
      `Finalized delivery for '${job.serviceName}' (${createdAssets.length} assets created)`
    );

    try {
      db.emitOperationalNotification(req.params.workspaceId, {
        eventType: "deliveryAlerts",
        fingerprint: `pjob_delivered:${job.id}`,
        title: "Final Delivery Ready",
        message: `Final assets for '${job.serviceName}' are now ready in your Project and Library.`,
        category: "studio",
        severity: "low",
        type: "success",
        actionTab: "library",
        actionLabel: "View Delivered Assets",
        entityType: "production_job",
        entityId: job.id,
        entityTitle: job.serviceName,
        link: job.projectId ? `/projects?id=${job.projectId}` : "/library",
      });
    } catch (_err) {
      // Non-fatal
    }

    await db.flushPersistence();

    const isAdmin = isFullSystemAdmin(req.user!.systemRole);
    res.json({ success: true, job: isAdmin ? updatedJob : sanitizeJobForClient(updatedJob), createdAssets });
  } catch (err: any) {
    if (err?.code === "PERSISTENCE_WRITE_FAILED") {
      return res.status(503).json({ error: "Persistence write failed; please retry shortly.", code: "PERSISTENCE_WRITE_FAILED" });
    }
    res.status(err.statusCode || 409).json({ error: err.message || "Cannot finalize delivery for this job" });
  }
});

// ==========================================
// PHASE 3 — ADMIN PRODUCTION CENTER (admin-only, cross-workspace)
// ==========================================

// Unified Production Lifecycle Transitions powered by server/domain/productionLifecycle.ts

function enrichProductionRequest(r: any) {
  const ws = db.getWorkspaceById(r.workspaceId);
  const user = r.userId ? db.getUserById(r.userId) : undefined;
  const proj = r.projectId ? db.getProjects(r.workspaceId).find((p) => p.id === r.projectId) : undefined;
  return {
    ...r,
    customerName: user?.fullName || r.requesterId || "Customer",
    workspaceName: ws?.name || "Workspace",
    workspaceIdentity: ws?.identityType || "artist",
    projectTitle: proj?.title || null,
  };
}

// §33 Admin Action Audit Log — every sensitive production mutation performed by
// an operations admin is recorded (Admin, Action, Target, Workspace, Timestamp).
function logProductionAudit(
  req: AuthenticatedRequest,
  action: string,
  targetType: AdminAuditLogRecord["targetType"],
  targetId: string,
  targetName: string,
  details: string | Record<string, any>
) {
  try {
    db.createAdminAuditLog({
      adminUserId: req.user!.id,
      adminEmail: req.user!.email,
      adminName: req.user!.fullName,
      adminRole: (req.user!.systemRole || "admin") as AdminAuditLogRecord["adminRole"],
      action,
      targetType,
      targetId,
      targetName,
      details,
      ipAddress: req.ip || "127.0.0.1",
      result: "success",
    });
  } catch (err) {
    console.error("[Production Audit Log Error]", err);
  }
}

apiRouter.get("/admin/production/requests", requireAuth, requireAdmin(["super_admin", "admin"]), (req: AuthenticatedRequest, res: Response) => {
  const q = req.query as Record<string, string | undefined>;
  let requests = db.getAllCreativeRequests().map(enrichProductionRequest);
  if (q.status) requests = requests.filter((r) => (r.lifecycleStatus || "SUBMITTED") === q.status);
  if (q.studio) requests = requests.filter((r) => (r.assignedStudio || "") === q.studio);
  if (q.priority) requests = requests.filter((r) => (r.priority || "") === q.priority);
  if (q.identity) requests = requests.filter((r) => r.workspaceIdentity === q.identity);
  if (q.membership) requests = requests.filter((r) => (r.membershipEntitlement || "") === q.membership);
  if (q.project) requests = requests.filter((r) => (r.projectId || "") === q.project);
  res.json({ requests });
});

// Phase 6: Operational Queue Counts & Real Persisted Team Workload
apiRouter.get(["/admin/production/queues", "/admin/production/workload"], requireAuth, requireAdmin(["super_admin", "admin"]), (_req: AuthenticatedRequest, res: Response) => {
  res.json(db.getProductionQueuesAndWorkload());
});

// Admin Production Jobs (Unified lifecycle & version engine)
apiRouter.get("/admin/production/jobs", requireAuth, requireAdmin(["super_admin", "admin"]), (req: AuthenticatedRequest, res: Response) => {
  const q = req.query as Record<string, string | undefined>;
  let jobs = db.getProductionJobs();
  const nowMs = Date.now();
  const isOverdue = (j: any) => {
    if (isTerminalJobStatus(j.status)) return false;
    if (!j.dueDate || j.dueDate === "Flexible") return false;
    const ms = new Date(j.dueDate).getTime();
    return Number.isFinite(ms) && ms < nowMs;
  };
  if (q.status) jobs = jobs.filter((j) => (j.status || "SUBMITTED") === q.status);
  if (q.studio) jobs = jobs.filter((j) => (j.assignedStudio || "") === q.studio);
  if (q.priority) jobs = jobs.filter((j) => (j.priority || "") === q.priority);
  if (q.identity) jobs = jobs.filter((j) => j.identity === q.identity);
  if (q.producer) jobs = jobs.filter((j) => (j.assignedProducer || "") === q.producer || (j.assignedAdminId || "") === q.producer);
  if (q.unassigned === "true") jobs = jobs.filter((j) => !isTerminalJobStatus(j.status) && !j.assignedProducer && !j.assignedAdminId);
  if (q.overdue === "true") jobs = jobs.filter(isOverdue);
  if (q.queue && q.queue !== "all") {
    switch (q.queue) {
      case "intake": jobs = jobs.filter((j) => j.status === "SUBMITTED" || j.status === "TRIAGED"); break;
      case "awaiting_clarification": jobs = jobs.filter((j) => j.status === "AWAITING_CLARIFICATION"); break;
      case "unassigned": jobs = jobs.filter((j) => !isTerminalJobStatus(j.status) && !j.assignedProducer && !j.assignedAdminId); break;
      case "in_production": jobs = jobs.filter((j) => j.status === "ASSIGNED" || j.status === "IN_PRODUCTION"); break;
      case "internal_review": jobs = jobs.filter((j) => j.status === "INTERNAL_REVIEW"); break;
      case "client_review": jobs = jobs.filter((j) => j.status === "CLIENT_REVIEW"); break;
      case "revisions": jobs = jobs.filter((j) => j.status === "REVISION_REQUESTED"); break;
      case "delivery_ready": jobs = jobs.filter((j) => j.status === "APPROVED" || j.deliveryState?.status === "failed"); break;
      case "blocked": jobs = jobs.filter((j) => j.status === "BLOCKED"); break;
      case "overdue": jobs = jobs.filter(isOverdue); break;
      case "delivered": jobs = jobs.filter((j) => j.status === "DELIVERED"); break;
    }
  }
  if (q.search) {
    const s = q.search.toLowerCase();
    jobs = jobs.filter((j) =>
      j.serviceName.toLowerCase().includes(s) ||
      (j.customerName || "").toLowerCase().includes(s) ||
      (j.projectTitle || "").toLowerCase().includes(s) ||
      (j.assignedProducer || "").toLowerCase().includes(s)
    );
  }
  res.json({ jobs });
});

apiRouter.get("/admin/production/jobs/:jobId", requireAuth, requireAdmin(["super_admin", "admin"]), (req: AuthenticatedRequest, res: Response) => {
  const job = db.getProductionJobById(req.params.jobId);
  if (!job) return res.status(404).json({ error: "Production job not found" });
  res.json({ job });
});

apiRouter.put("/admin/production/jobs/:jobId", requireAuth, requireAdmin(["super_admin", "admin"]), (req: AuthenticatedRequest, res: Response) => {
  const job = db.getProductionJobById(req.params.jobId);
  if (!job) return res.status(404).json({ error: "Production job not found" });
  const body = req.body && typeof req.body === "object" ? req.body : {};
  const { expectedVersion, status: rawStatus, ...rest } = body;

  const allowedUpdates = new Set([
    "assignedStudio",
    "assignedProducer",
    "assignedAdminId",
    "collaborators",
    "priority",
    "dueDate",
    "internalNotes",
    "clientVisibleNotes",
    "projectId",
    "blockedReason",
    "deliverables",
  ]);

  const safePatch: Record<string, any> = {};
  for (const [k, v] of Object.entries(rest)) {
    if (allowedUpdates.has(k) && v !== undefined) {
      safePatch[k] = v;
    }
  }

  if (safePatch.priority && !["low", "medium", "high", "urgent"].includes(String(safePatch.priority))) {
    return res.status(400).json({ error: "priority must be one of: low, medium, high, urgent" });
  }

  if (safePatch.projectId !== undefined && safePatch.projectId !== null && safePatch.projectId !== "") {
    const projRefCheck = validateWorkspaceEntityReferences(job.workspaceId, { projectId: String(safePatch.projectId) });
    if (!projRefCheck.ok) {
      return res.status(projRefCheck.status).json({ error: projRefCheck.error });
    }
  }

  if (safePatch.deliverables !== undefined) {
    if (!Array.isArray(safePatch.deliverables)) {
      return res.status(400).json({ error: "deliverables must be an array" });
    }
    if (isTerminalJobStatus(job.status)) {
      return res.status(409).json({ error: `Cannot modify deliverables on job in terminal status '${job.status}'` });
    }
    for (const del of safePatch.deliverables) {
      if (!del || typeof del !== "object") {
        return res.status(400).json({ error: "Each deliverable must be an object" });
      }
      if (Array.isArray(del.versions)) {
        for (const ver of del.versions) {
          if (!ver || typeof ver !== "object") {
            return res.status(400).json({ error: "Each deliverable version must be an object" });
          }
          const pCheck = validateAssetUrlField(ver.previewUrl, "previewUrl");
          if (!pCheck.ok) return res.status(400).json({ error: pCheck.error });
          const fCheck = validateAssetUrlField(ver.fileUrl, "fileUrl");
          if (!fCheck.ok) return res.status(400).json({ error: fCheck.error });
          const sCheck = validateDeliverableFileSpec({
            fileType: ver.fileType,
            fileSizeBytes: ver.fileSizeBytes,
            previewUrl: pCheck.value,
            fileUrl: fCheck.value,
          });
          if (!sCheck.ok) return res.status(400).json({ error: "error" in sCheck ? sCheck.error : "Invalid deliverable specification" });
        }
      }
    }
  }

  if (rawStatus !== undefined) {
    const targetStatus = tryNormalizeRequestStageToJobStatus(String(rawStatus));
    if (!targetStatus) {
      return res.status(400).json({ error: `Unknown production job status '${String(rawStatus)}'` });
    }
    if (targetStatus === "DELIVERED" && job.status !== "DELIVERED") {
      return res.status(409).json({ error: "Use POST /admin/production/jobs/:jobId/deliver to finalize delivery and publish approved assets." });
    }
    if (!canTransitionJob(job.status, targetStatus)) {
      return res.status(409).json({ error: `Invalid job transition: ${job.status} → ${targetStatus}` });
    }
    safePatch.status = targetStatus;
  }

  try {
    const updated = db.updateProductionJob(job.id, safePatch, {
      expectedVersion: expectedVersion !== undefined ? Number(expectedVersion) : undefined,
      actor: { id: req.user!.id, name: req.user!.fullName || req.user!.email, role: req.user!.systemRole || "admin" },
      historyAction: "JOB_UPDATED",
      historyNote: "Updated studio production job details",
      visibility: "internal",
    });
    logProductionAudit(req, "PRODUCTION_JOB_UPDATED", "production_job", job.id, job.serviceName, { fields: Object.keys(safePatch), workspaceId: job.workspaceId });
    res.json({ job: updated });
  } catch (err: any) {
    return res.status(err.statusCode || 409).json({ error: err.message, code: err.code });
  }
});

apiRouter.post("/admin/production/jobs/:jobId/transition", requireAuth, requireAdmin(["super_admin", "admin"]), (req: AuthenticatedRequest, res: Response) => {
  const job = db.getProductionJobById(req.params.jobId);
  if (!job) return res.status(404).json({ error: "Production job not found" });
  const { status: rawStatus, expectedVersion, note, blockedReason } = req.body || {};
  if (!rawStatus || typeof rawStatus !== "string") {
    return res.status(400).json({ error: "Status is required" });
  }
  const previousStatus = job.status;
  const targetStatus = tryNormalizeRequestStageToJobStatus(rawStatus);
  if (!targetStatus) {
    return res.status(400).json({ error: `Unknown production job status '${rawStatus}'` });
  }
  if (targetStatus === "DELIVERED" && previousStatus !== "DELIVERED") {
    return res.status(409).json({ error: `Invalid job transition: ${previousStatus} → DELIVERED. Use POST /admin/production/jobs/:jobId/deliver after client approval.` });
  }
  if (!canTransitionJob(previousStatus, targetStatus)) {
    return res.status(409).json({ error: `Invalid job transition: ${previousStatus} → ${targetStatus}` });
  }
  if (targetStatus === "BLOCKED" && !(blockedReason || job.blockedReason)) {
    return res.status(400).json({ error: "blockedReason is required when transitioning to BLOCKED" });
  }

  try {
    const updated = db.updateProductionJob(
      job.id,
      {
        status: targetStatus,
        ...(targetStatus === "BLOCKED" ? { blockedReason: String(blockedReason || job.blockedReason).trim(), blockedAt: new Date().toISOString(), blockedBy: req.user!.id } : {}),
        ...(previousStatus === "BLOCKED" && targetStatus !== "BLOCKED" ? { blockedReason: undefined, blockedAt: undefined, blockedBy: undefined } : {}),
      },
      {
        expectedVersion: expectedVersion !== undefined ? Number(expectedVersion) : undefined,
        actor: { id: req.user!.id, name: req.user!.fullName || req.user!.email, role: req.user!.systemRole || "admin" },
        historyAction: "STATUS_TRANSITION",
        historyNote: typeof note === "string" && note.trim() ? note.trim() : `${previousStatus} → ${targetStatus}`,
        visibility: targetStatus === "INTERNAL_REVIEW" ? "internal" : "client",
      }
    );
    logProductionAudit(req, "PRODUCTION_JOB_TRANSITION", "production_job", job.id, job.serviceName, { from: previousStatus, to: targetStatus, workspaceId: job.workspaceId });

    if (targetStatus === "CLIENT_REVIEW") {
      try {
        db.emitOperationalNotification(job.workspaceId, {
          eventType: "reviewReadyAlerts",
          fingerprint: `pjob_client_review:${job.id}`,
          title: "Creative Deliverables Ready for Review",
          message: `New deliverables for '${job.serviceName}' are ready for your review in My Work.`,
          category: "approval",
          severity: "high",
          type: "request",
          actionTab: "review",
          actionLabel: "Open Review Room",
          entityType: "production_job",
          entityId: job.id,
          entityTitle: job.serviceName,
          link: job.projectId ? `/projects?id=${job.projectId}` : "/requests",
        });
      } catch (_err) {
        // Non-fatal
      }
    } else if (targetStatus === "BLOCKED") {
      try {
        db.emitOperationalNotification(job.workspaceId, {
          eventType: "blockedAlerts",
          fingerprint: `pjob_blocked:${job.id}`,
          title: `Production On Hold: ${job.serviceName}`,
          message: updated.blockedReason || "Production requires client or studio action to continue.",
          category: "studio",
          severity: "high",
          type: "warning",
          actionTab: "requests",
          actionLabel: "View Status",
          entityType: "production_job",
          entityId: job.id,
          entityTitle: job.serviceName,
        });
      } catch (_err) {
        // Non-fatal
      }
    }

    res.json({ job: updated });
  } catch (err: any) {
    res.status(err.statusCode || 409).json({ error: err.message, code: err.code });
  }
});

// Phase 6: Explicit Producer / Collaborator Assignment & Workload Tracking
apiRouter.post("/admin/production/jobs/:jobId/assign", requireAuth, requireAdmin(["super_admin", "admin"]), (req: AuthenticatedRequest, res: Response) => {
  const job = db.getProductionJobById(req.params.jobId);
  if (!job) return res.status(404).json({ error: "Production job not found" });
  const { assignedStudio, assignedProducer, assignedAdminId, collaborators, reason, expectedVersion } = req.body || {};
  if (!assignedStudio || typeof assignedStudio !== "string") {
    return res.status(400).json({ error: "assignedStudio is required" });
  }
  try {
    const updated = db.assignProductionJob(job.id, {
      assignedStudio: assignedStudio.trim(),
      assignedProducer: typeof assignedProducer === "string" && assignedProducer.trim() ? assignedProducer.trim() : undefined,
      assignedAdminId: typeof assignedAdminId === "string" && assignedAdminId.trim() ? assignedAdminId.trim() : undefined,
      collaborators: Array.isArray(collaborators) ? collaborators : undefined,
      reason: typeof reason === "string" ? reason.trim().slice(0, 500) : undefined,
      expectedVersion: expectedVersion !== undefined ? Number(expectedVersion) : undefined,
      actor: { id: req.user!.id, name: req.user!.fullName || req.user!.email, role: req.user!.systemRole || "admin" },
    });
    logProductionAudit(req, "PRODUCTION_JOB_ASSIGNED", "production_job", job.id, job.serviceName, {
      workspaceId: job.workspaceId,
      assignedStudio: updated.assignedStudio,
      assignedProducer: updated.assignedProducer || null,
      collaboratorCount: updated.collaborators?.length || 0,
    });
    res.json({ success: true, job: updated });
  } catch (err: any) {
    res.status(err.statusCode || 409).json({ error: err.message, code: err.code });
  }
});

// Phase 6: Admin Brief Clarification Request (preserves original brief)
apiRouter.post("/admin/production/jobs/:jobId/request-clarification", requireAuth, requireAdmin(["super_admin", "admin"]), (req: AuthenticatedRequest, res: Response) => {
  const job = db.getProductionJobById(req.params.jobId);
  if (!job) return res.status(404).json({ error: "Production job not found" });
  const { prompt, missingFields, expectedVersion } = req.body || {};
  const promptCheck = validateBoundedString(prompt, "prompt", { required: true, minLength: 3, maxLength: 3000 });
  if (!promptCheck.ok) return res.status(400).json({ error: promptCheck.error });

  try {
    const result = db.requestJobClarification(job.id, {
      prompt: promptCheck.value,
      missingFields: Array.isArray(missingFields) ? missingFields : [],
      expectedVersion: expectedVersion !== undefined ? Number(expectedVersion) : undefined,
      actor: { id: req.user!.id, name: req.user!.fullName || req.user!.email, role: req.user!.systemRole || "admin" },
    });
    logProductionAudit(req, "PRODUCTION_CLARIFICATION_REQUESTED", "production_job", job.id, job.serviceName, {
      workspaceId: job.workspaceId,
      clarificationId: result.clarification.id,
    });
    try {
      db.emitOperationalNotification(job.workspaceId, {
        eventType: "clarificationAlerts",
        fingerprint: `pjob_clarify:${job.id}`,
        title: `Clarification Needed: ${job.serviceName}`,
        message: promptCheck.value,
        category: "studio",
        severity: "high",
        type: "warning",
        actionTab: "requests",
        actionLabel: "Respond to Studio",
        entityType: "production_job",
        entityId: job.id,
        entityTitle: job.serviceName,
      });
    } catch {
      // Non-fatal
    }
    res.status(201).json({ success: true, job: result.job, clarification: result.clarification });
  } catch (err: any) {
    res.status(err.statusCode || 409).json({ error: err.message, code: err.code });
  }
});

// Phase 6: Internal Production QC / Review Gate (distinct from Phase 5 advisory rubrics)
apiRouter.post("/admin/production/jobs/:jobId/internal-qc", requireAuth, requireAdmin(["super_admin", "admin"]), (req: AuthenticatedRequest, res: Response) => {
  const job = db.getProductionJobById(req.params.jobId);
  if (!job) return res.status(404).json({ error: "Production job not found" });
  const { deliverableId, versionNumber, verdict, technicalChecks, creativeNotes, blockingIssues, advanceToClientReview } = req.body || {};
  if (verdict !== "passed" && verdict !== "changes_needed") {
    return res.status(400).json({ error: "verdict must be 'passed' or 'changes_needed'" });
  }
  const checks = Array.isArray(technicalChecks) ? technicalChecks : [];
  try {
    const result = db.recordInternalQcReview(job.id, {
      deliverableId,
      versionNumber: versionNumber ? Number(versionNumber) : undefined,
      verdict,
      technicalChecks: checks,
      creativeNotes: typeof creativeNotes === "string" ? creativeNotes.trim().slice(0, 3000) : undefined,
      blockingIssues: Array.isArray(blockingIssues) ? blockingIssues.map((x: any) => String(x).trim()).filter(Boolean) : undefined,
      advanceToClientReview: Boolean(advanceToClientReview),
      actor: { id: req.user!.id, name: req.user!.fullName || req.user!.email, role: req.user!.systemRole || "admin" },
    });
    logProductionAudit(req, "PRODUCTION_INTERNAL_QC", "production_job", job.id, job.serviceName, {
      workspaceId: job.workspaceId,
      qcId: result.qcReview.id,
      verdict,
      advanceToClientReview: Boolean(advanceToClientReview),
    });
    if (result.job.status === "CLIENT_REVIEW") {
      try {
        db.emitOperationalNotification(job.workspaceId, {
          eventType: "reviewReadyAlerts",
          fingerprint: `pjob_client_review:${job.id}`,
          title: "Ready for Client Review",
          message: `Deliverables for '${job.serviceName}' passed internal studio QC and are ready for your review.`,
          category: "approval",
          severity: "high",
          type: "request",
          actionTab: "review",
          actionLabel: "Open Review Room",
          entityType: "production_job",
          entityId: job.id,
          entityTitle: job.serviceName,
        });
      } catch {
        // Non-fatal
      }
    }
    res.status(201).json({ success: true, job: result.job, qcReview: result.qcReview });
  } catch (err: any) {
    res.status(err.statusCode || 409).json({ error: err.message, code: err.code });
  }
});

// Phase 6: Explicit Blocked & Recovery Actions
apiRouter.post("/admin/production/jobs/:jobId/block", requireAuth, requireAdmin(["super_admin", "admin"]), (req: AuthenticatedRequest, res: Response) => {
  const job = db.getProductionJobById(req.params.jobId);
  if (!job) return res.status(404).json({ error: "Production job not found" });
  const reasonCheck = validateBoundedString(req.body?.reason, "reason", { required: true, minLength: 3, maxLength: 1000 });
  if (!reasonCheck.ok) return res.status(400).json({ error: reasonCheck.error });
  try {
    const updated = db.blockProductionJob(job.id, {
      reason: reasonCheck.value,
      expectedVersion: req.body?.expectedVersion !== undefined ? Number(req.body.expectedVersion) : undefined,
      actor: { id: req.user!.id, name: req.user!.fullName || req.user!.email, role: req.user!.systemRole || "admin" },
    });
    logProductionAudit(req, "PRODUCTION_JOB_BLOCKED", "production_job", job.id, job.serviceName, { workspaceId: job.workspaceId, reason: reasonCheck.value });
    try {
      db.emitOperationalNotification(job.workspaceId, {
        eventType: "blockedAlerts",
        fingerprint: `pjob_blocked:${job.id}`,
        title: `Production On Hold: ${job.serviceName}`,
        message: reasonCheck.value,
        category: "studio",
        severity: "high",
        type: "warning",
        actionTab: "requests",
        actionLabel: "View Request",
        entityType: "production_job",
        entityId: job.id,
        entityTitle: job.serviceName,
      });
    } catch {
      // Non-fatal
    }
    res.json({ success: true, job: updated });
  } catch (err: any) {
    res.status(err.statusCode || 409).json({ error: err.message, code: err.code });
  }
});

apiRouter.post("/admin/production/jobs/:jobId/unblock", requireAuth, requireAdmin(["super_admin", "admin"]), (req: AuthenticatedRequest, res: Response) => {
  const job = db.getProductionJobById(req.params.jobId);
  if (!job) return res.status(404).json({ error: "Production job not found" });
  let resolvedTarget: ReturnType<typeof tryNormalizeRequestStageToJobStatus> = null;
  if (req.body?.targetStatus !== undefined && req.body?.targetStatus !== null && req.body?.targetStatus !== "") {
    resolvedTarget = tryNormalizeRequestStageToJobStatus(String(req.body.targetStatus));
    if (!resolvedTarget || !canTransitionJob("BLOCKED", resolvedTarget)) {
      return res.status(400).json({ error: `Invalid unblock targetStatus '${String(req.body.targetStatus)}'` });
    }
  }
  try {
    const updated = db.unblockProductionJob(job.id, {
      targetStatus: resolvedTarget || undefined,
      note: typeof req.body?.note === "string" ? req.body.note.trim() : undefined,
      expectedVersion: req.body?.expectedVersion !== undefined ? Number(req.body.expectedVersion) : undefined,
      actor: { id: req.user!.id, name: req.user!.fullName || req.user!.email, role: req.user!.systemRole || "admin" },
    });
    db.resolveNotificationsByFingerprintPrefix(job.workspaceId, `pjob_blocked:${job.id}`);
    logProductionAudit(req, "PRODUCTION_JOB_UNBLOCKED", "production_job", job.id, job.serviceName, { workspaceId: job.workspaceId, targetStatus: updated.status });
    res.json({ success: true, job: updated });
  } catch (err: any) {
    res.status(err.statusCode || 409).json({ error: err.message, code: err.code });
  }
});

apiRouter.post("/admin/production/jobs/:jobId/deliverables/:deliverableId/versions", requireAuth, requireAdmin(["super_admin", "admin"]), (req: AuthenticatedRequest, res: Response) => {
  const job = db.getProductionJobById(req.params.jobId);
  if (!job) return res.status(404).json({ error: "Production job not found" });
  if (isTerminalJobStatus(job.status)) {
    return res.status(409).json({ error: `Cannot upload new deliverable versions for job in status '${job.status}'` });
  }
  const { title, previewUrl, fileUrl, fileSize, fileSizeBytes, fileType, checksum, specsVerified, validationSummary, notes, status, artifactOrigin, executionRunId } = req.body || {};
  if (!previewUrl && !fileUrl) {
    return res.status(400).json({ error: "previewUrl or fileUrl is required" });
  }
  const previewCheck = validateAssetUrlField(previewUrl, "previewUrl");
  if (!previewCheck.ok) return res.status(400).json({ error: previewCheck.error });
  const fileCheck = validateAssetUrlField(fileUrl, "fileUrl");
  if (!fileCheck.ok) return res.status(400).json({ error: fileCheck.error });

  const specCheck = validateDeliverableFileSpec({ fileType, fileSizeBytes, previewUrl: previewCheck.value, fileUrl: fileCheck.value });
  if (!specCheck.ok) {
    return res.status(400).json({ error: "error" in specCheck ? specCheck.error : "Invalid deliverable specification" });
  }

  const resolvedArtifactOrigin =
    artifactOrigin === "ai_generated_draft" || artifactOrigin === "deterministic_render" || artifactOrigin === "human_refined_draft"
      ? artifactOrigin
      : "human_refined_draft";

  const result = db.addDeliverableVersion(job.id, req.params.deliverableId, {
    title,
    previewUrl: previewCheck.value || fileCheck.value!,
    fileUrl: fileCheck.value || previewCheck.value!,
    fileSize,
    fileSizeBytes: specCheck.fileSizeBytes,
    fileType: specCheck.fileType || fileType,
    checksum: typeof checksum === "string" ? checksum.trim().slice(0, 128) : undefined,
    specsVerified: typeof specsVerified === "boolean" ? specsVerified : true,
    validationSummary: typeof validationSummary === "string" ? validationSummary.trim().slice(0, 240) : undefined,
    notes,
    uploadedBy: req.user!.fullName || "Studio Producer",
    actorId: req.user!.id,
    status: status || "client_review",
    artifactOrigin: resolvedArtifactOrigin,
    executionRunId: typeof executionRunId === "string" ? executionRunId.trim() : undefined,
  });
  logProductionAudit(req, "PRODUCTION_VERSION_UPLOADED", "production_job", job.id, job.serviceName, {
    deliverableId: req.params.deliverableId,
    version: result.version.versionNumber,
    invalidatedApprovalsCount: result.invalidatedApprovalsCount,
    workspaceId: job.workspaceId,
  });

  if (status === "client_review" || !status) {
    try {
      db.emitOperationalNotification(job.workspaceId, {
        eventType: "reviewReadyAlerts",
        fingerprint: `pjob_client_review:${job.id}`,
        title: "Deliverable Updated",
        message: `Version ${result.version.versionNumber} for '${result.version.title}' is ready for client review.`,
        category: "approval",
        severity: "high",
        type: "request",
        actionTab: "review",
        actionLabel: "Review Deliverable",
        entityType: "production_job",
        entityId: job.id,
        entityTitle: result.version.title,
        link: job.projectId ? `/projects?id=${job.projectId}` : "/requests",
      });
    } catch (_err) {
      // Non-fatal
    }
  }

  res.status(201).json({
    success: true,
    job: result.job,
    version: result.version,
    invalidatedApprovalsCount: result.invalidatedApprovalsCount,
  });
});

apiRouter.post("/admin/production/jobs/:jobId/deliver", requireAuth, requireAdmin(["super_admin", "admin"]), async (req: AuthenticatedRequest, res: Response) => {
  const job = db.getProductionJobById(req.params.jobId);
  if (!job) return res.status(404).json({ error: "Production job not found" });
  const { note, idempotencyKey, simulateFailureReason } = req.body || {};
  try {
    const { job: updatedJob, createdAssets } = db.finalizeJobDelivery(job.id, {
      deliveredBy: req.user!.id,
      deliveredByName: req.user!.fullName || "Studio Admin",
      note,
      idempotencyKey: typeof idempotencyKey === "string" ? idempotencyKey.trim().slice(0, 120) : undefined,
      simulateFailureReason: typeof simulateFailureReason === "string" && simulateFailureReason.trim() ? simulateFailureReason.trim() : undefined,
    });
    db.resolveNotificationsByFingerprintPrefix(job.workspaceId, `pjob_client_review:${job.id}`);
    logProductionAudit(req, "PRODUCTION_JOB_DELIVERED", "production_job", job.id, job.serviceName, { workspaceId: job.workspaceId, assetCount: createdAssets.length, assetIds: createdAssets.map((a) => a.id) });

    try {
      db.emitOperationalNotification(job.workspaceId, {
        eventType: "deliveryAlerts",
        fingerprint: `pjob_delivered:${job.id}`,
        title: "Studio Assets Delivered",
        message: `Final assets for '${job.serviceName}' have been delivered to your Project and Workspace Library.`,
        category: "studio",
        severity: "low",
        type: "success",
        actionTab: "library",
        actionLabel: "Open Library",
        entityType: "production_job",
        entityId: job.id,
        entityTitle: job.serviceName,
        link: job.projectId ? `/projects?id=${job.projectId}` : "/library",
      });
    } catch (_err) {
      // Non-fatal
    }

    await db.flushPersistence();

    res.status(201).json({ success: true, job: updatedJob, createdAssets });
  } catch (err: any) {
    if (err?.code === "PERSISTENCE_WRITE_FAILED") {
      return res.status(503).json({
        error: "Persistence write failed; please retry delivery.",
        code: "PERSISTENCE_WRITE_FAILED",
      });
    }
    const refreshed = db.getProductionJobById(job.id);
    res.status(err.statusCode || 409).json({
      error: err.message || "Cannot deliver production job",
      code: err.code,
      deliveryState: refreshed?.deliveryState,
    });
  }
});

apiRouter.post("/admin/production/jobs/:jobId/deliverables", requireAuth, requireAdmin(["super_admin", "admin"]), (req: AuthenticatedRequest, res: Response) => {
  const job = db.getProductionJobById(req.params.jobId);
  if (!job) return res.status(404).json({ error: "Production job not found" });
  const { title, category, format, specs, downloadAllowed } = req.body || {};
  if (!title) return res.status(400).json({ error: "Deliverable title is required" });

  const newDel: ProductionDeliverableRecord = {
    id: `del_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    jobId: job.id,
    title: title.trim(),
    category: category || "artwork",
    format: format || "JPG",
    specs: specs || "3000x3000px 300DPI",
    downloadAllowed: downloadAllowed !== false,
    status: "in_production",
    currentVersionNumber: 0,
    versions: [],
  };

  job.deliverables.push(newDel);
  const updated = db.updateProductionJob(job.id, { deliverables: job.deliverables });
  logProductionAudit(req, "PRODUCTION_DELIVERABLE_CREATED", "production_job", job.id, job.serviceName, { deliverableId: newDel.id, title: newDel.title, workspaceId: job.workspaceId });
  res.status(201).json({ success: true, job: updated, deliverable: newDel });
});

apiRouter.post("/admin/production/jobs/:jobId/revisions/:revisionId/resolve", requireAuth, requireAdmin(["super_admin", "admin"]), (req: AuthenticatedRequest, res: Response) => {
  const job = db.getProductionJobById(req.params.jobId);
  if (!job) return res.status(404).json({ error: "Production job not found" });

  const rev = job.revisions.find((r) => r.id === req.params.revisionId);
  if (!rev) return res.status(404).json({ error: "Revision not found" });

  rev.status = "RESOLVED";
  rev.resolvedAt = new Date().toISOString();
  const updated = db.updateProductionJob(job.id, { revisions: job.revisions });
  logProductionAudit(req, "PRODUCTION_REVISION_RESOLVED", "production_job", job.id, job.serviceName, { revisionId: rev.id, workspaceId: job.workspaceId });
  res.json({ success: true, job: updated, revision: rev });
});

// Phase 5: Admin Production Art Direction & Creative Intelligence Inspection
apiRouter.get("/admin/production/jobs/:jobId/intelligence", requireAuth, requireAdmin(["super_admin", "admin"]), (req: AuthenticatedRequest, res: Response) => {
  const job = db.getProductionJobById(req.params.jobId);
  if (!job) return res.status(404).json({ error: "Production job not found" });
  try {
    const intelligence = buildAdminJobIntelligence(job.id);
    return res.json({ success: true, intelligence });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to evaluate job intelligence" });
  }
});

// Phase 23: Admin Approval Provenance Checkpoint (distinct from Internal QC and Client Approval)
apiRouter.post("/admin/production/jobs/:jobId/admin-approve", requireAuth, requireAdmin(["super_admin", "admin"]), (req: AuthenticatedRequest, res: Response) => {
  const job = db.getProductionJobById(req.params.jobId);
  if (!job) return res.status(404).json({ error: "Production job not found" });
  const { deliverableId, note } = req.body || {};
  try {
    const updated = db.recordAdminJobApproval(job.id, {
      deliverableId: typeof deliverableId === "string" ? deliverableId : undefined,
      note: typeof note === "string" ? note.trim().slice(0, 1000) : undefined,
      actor: {
        id: req.user!.id,
        name: req.user!.fullName || req.user!.email || "Studio Admin",
        role: req.user!.systemRole || "admin",
      },
    });
    logProductionAudit(req, "PRODUCTION_ADMIN_APPROVED", "production_job", job.id, job.serviceName, {
      workspaceId: job.workspaceId,
      deliverableId,
    });
    return res.json({ success: true, job: updated });
  } catch (err: any) {
    return res.status(err.statusCode || 409).json({ error: err.message });
  }
});

// Phase 23: Admin Production Orchestration Runs Inspection, Retry & Cancellation
apiRouter.get("/admin/production/orchestration/runs", requireAuth, requireAdmin(["super_admin", "admin", "support"]), (req: AuthenticatedRequest, res: Response) => {
  const workspaceId = typeof req.query.workspaceId === "string" ? req.query.workspaceId : undefined;
  const runs = db.getBrainExecutionRuns(workspaceId);
  const summary = {
    totalRuns: runs.length,
    completedRuns: runs.filter((r) => r.status === "completed").length,
    failedRuns: runs.filter((r) => r.status === "failed").length,
    cancelledRuns: runs.filter((r) => r.status === "cancelled").length,
    totalEstimatedCostUsd: Number(runs.reduce((acc, r) => acc + (r.costMetrics?.estimatedCostUsd || 0), 0).toFixed(6)),
    totalGeminiCalls: runs.reduce((acc, r) => acc + (r.costMetrics?.geminiCallsCount || 0), 0),
  };
  return res.json({ success: true, runs, summary });
});

apiRouter.post("/admin/production/orchestration/runs/:runId/retry", requireAuth, requireAdmin(["super_admin", "admin"]), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const run = await retryOrchestrationRun(req.params.runId, {
      simulateFailureAtStage: req.body?.simulateFailureAtStage,
    });
    return res.json({ success: true, run });
  } catch (err: any) {
    return res.status(409).json({ error: err.message || "Failed to retry execution run" });
  }
});

apiRouter.post("/admin/production/orchestration/runs/:runId/cancel", requireAuth, requireAdmin(["super_admin", "admin"]), (req: AuthenticatedRequest, res: Response) => {
  try {
    const run = cancelOrchestrationRun(
      req.params.runId,
      { id: req.user!.id, name: req.user!.fullName || req.user!.email || "Studio Admin" },
      typeof req.body?.reason === "string" ? req.body.reason.trim() : undefined
    );
    return res.json({ success: true, run });
  } catch (err: any) {
    return res.status(409).json({ error: err.message || "Failed to cancel execution run" });
  }
});

// --- Production Intelligence: 30-Day Release Campaign Package & Founder Approval Routes ---
apiRouter.get(
  "/admin/production/campaigns",
  requireAuth,
  requireAdmin(["super_admin", "admin", "support"]),
  (_req: AuthenticatedRequest, res: Response) => {
    const adminUserId = _req.user?.id;
    const allWorkspaces = db.getAllWorkspaces();
    const wsMap = new Map(allWorkspaces.map((w) => [w.id, w]));
    const allReleases = db.getAllReleases().filter((r: any) => !r.archived && r.status !== "archived");

    const isFullAdmin = isFullSystemAdmin(_req.user?.systemRole);
    const campaigns = allReleases
      .map((r: any) => {
        const ws = wsMap.get(r.workspaceId);
        return {
          releaseId: r.id,
          workspaceId: r.workspaceId,
          workspaceName: ws?.name || r.artistName || "Artist Workspace",
          releaseTitle: r.title,
          artistName: r.artistName || ws?.name || "Artist",
          releaseType: r.releaseType,
          releaseDate: r.releaseDate,
          releaseStatus: r.status,
          distributionStatus: r.distributionStatus || "not_submitted",
          distributionPath: r.distributionPath || undefined,
          distributionNotes: r.distributionNotes || undefined,
          distributionRequestId: r.distributionRequestId || undefined,
          preSaveUrl: r.preSaveUrl || r.preSaveLink || r.smartLinks?.presave,
          smartLinkUrl: r.smartLinkUrl || r.streamingLink || r.smartLinks?.custom,
          dspLinks: r.dspLinks || {},
          hasCover: Boolean(r.coverUrl),
          coverUrl: signReleaseCoverUrlForViewer(r, adminUserId, {
            adminView: isFullAdmin,
            restrictNonAdmin: true,
          }),
          hasPackage: Boolean(r.campaignPackage),
          campaignPackage: r.campaignPackage
            ? isFullAdmin
              ? signCampaignPackageMediaUrls(r.campaignPackage, r.workspaceId, r.id, adminUserId, { adminView: true })
              : projectCampaignPackageForAccess(r.campaignPackage, {
                  unlocked: false,
                  workspaceId: r.workspaceId,
                  releaseId: r.id,
                  userId: adminUserId,
                })
            : null,
          updatedAt: r.campaignPackage?.updatedAt || r.updatedAt || r.createdAt,
        };
      })
      .sort((a: any, b: any) => {
        const score = (c: any) => {
          const st = c.campaignPackage?.status;
          if (st === "pending_founder_review" || st === "changes_requested") return 0;
          if (st === "approved_ready_to_deliver") return 1;
          if (st === "delivered") return 2;
          return 3;
        };
        const diff = score(a) - score(b);
        if (diff !== 0) return diff;
        return String(b.updatedAt || "").localeCompare(String(a.updatedAt || ""));
      });

    const summary = {
      totalReleases: campaigns.length,
      totalPackages: campaigns.filter((c: any) => c.hasPackage).length,
      pendingFounderReview: campaigns.filter(
        (c: any) => c.campaignPackage?.status === "pending_founder_review"
      ).length,
      changesRequested: campaigns.filter(
        (c: any) => c.campaignPackage?.status === "changes_requested"
      ).length,
      approvedReadyToDeliver: campaigns.filter(
        (c: any) => c.campaignPackage?.status === "approved_ready_to_deliver"
      ).length,
      delivered: campaigns.filter(
        (c: any) => c.campaignPackage?.status === "delivered"
      ).length,
      eligibleUnassembled: campaigns.filter(
        (c: any) => !c.hasPackage && c.releaseStatus !== "cancelled"
      ).length,
      templateLibraryVersion: CAMPAIGN_TEMPLATE_LIBRARY_VERSION,
      templatesCount: CAMPAIGN_TEMPLATES.length,
      templateSuites: CAMPAIGN_TEMPLATE_SUITES,
    };

    return res.json({ success: true, campaigns, summary });
  }
);

apiRouter.post(
  "/admin/production/releases/:releaseId/assemble-campaign",
  requireAuth,
  requireAdmin(["super_admin", "admin"]),
  async (req: AuthenticatedRequest, res: Response) => {
    const { releaseId } = req.params;
    const { forceRegenerate, simulateAiFailure, runAiCopyEnrichment, remixSeed, templateSuiteId } = req.body || {};
    const resolvedSuiteId = templateSuiteId
      ? normalizeCampaignTemplateSuiteId(templateSuiteId)
      : undefined;
    try {
      const result = await assembleReleaseCampaignPackage({
        releaseId,
        forceRegenerate: Boolean(forceRegenerate),
        simulateAiFailure: Boolean(simulateAiFailure),
        runAiCopyEnrichment: runAiCopyEnrichment !== false,
        remixSeed:
          typeof remixSeed === "number" && Number.isFinite(remixSeed)
            ? Math.trunc(remixSeed)
            : undefined,
        templateSuiteId: resolvedSuiteId,
        autoApprove: false,
        actor: {
          id: req.user!.id,
          name: req.user!.fullName || req.user!.email || "Founder Studio Admin",
          role: req.user!.systemRole || "admin",
        },
      });
      logProductionAudit(
        req,
        "RELEASE_CAMPAIGN_ASSEMBLED",
        "release_campaign",
        result.campaignPackage.id,
        result.campaignPackage.releaseTitle,
        {
          releaseId,
          reused: result.reused,
          templateSuiteId: result.campaignPackage.templateSuiteId || "classic_rollout",
          deliverablesCount: result.campaignPackage.deliverables.length,
        }
      );
      await db.flushPersistence();
      return res.json({
        success: true,
        reused: result.reused,
        campaignPackage: signCampaignPackageMediaUrls(
          result.campaignPackage,
          result.campaignPackage.workspaceId,
          releaseId,
          req.user?.id,
          { adminView: true }
        ),
        run: result.run,
      });
    } catch (err: any) {
      return res.status(err?.statusCode || 500).json({
        error: err?.message || "Failed to assemble release campaign package",
        runId: err?.runId,
      });
    }
  }
);

apiRouter.post(
  "/admin/production/campaigns/:releaseId/deliverables/:deliverableKey/review",
  requireAuth,
  requireAdmin(["super_admin", "admin"]),
  async (req: AuthenticatedRequest, res: Response) => {
    const { releaseId, deliverableKey } = req.params;
    const { action, note, directionOverride } = req.body || {};
    if (!["approve", "request_adjustment", "regenerate"].includes(action)) {
      return res.status(400).json({
        error: "Invalid review action; expected approve, request_adjustment, or regenerate",
      });
    }
    try {
      const campaignPackage = await reviewCampaignDeliverable({
        releaseId,
        deliverableKey,
        action,
        note: typeof note === "string" ? note : undefined,
        directionOverride: typeof directionOverride === "string" ? directionOverride : undefined,
        actor: {
          id: req.user!.id,
          name: req.user!.fullName || req.user!.email || "Founder",
          role: req.user!.systemRole || "admin",
        },
      });
      logProductionAudit(
        req,
        `RELEASE_CAMPAIGN_DELIVERABLE_${String(action).toUpperCase()}`,
        "release_campaign",
        campaignPackage.id,
        `${campaignPackage.releaseTitle} · ${deliverableKey}`,
        { releaseId, deliverableKey, action }
      );
      await db.flushPersistence();
      return res.json({
        success: true,
        campaignPackage: signCampaignPackageMediaUrls(
          campaignPackage,
          campaignPackage.workspaceId,
          releaseId,
          req.user?.id,
          { adminView: true }
        ),
      });
    } catch (err: any) {
      return res.status(err?.statusCode || 400).json({ error: err?.message || "Review action failed" });
    }
  }
);

apiRouter.post(
  "/admin/production/campaigns/:releaseId/approve-all",
  requireAuth,
  requireAdmin(["super_admin", "admin"]),
  async (req: AuthenticatedRequest, res: Response) => {
    const { releaseId } = req.params;
    const { resolveAdjustments } = req.body || {};
    try {
      const result = approveAllCampaignDeliverables({
        releaseId,
        resolveAdjustments: Boolean(resolveAdjustments),
        actor: {
          id: req.user!.id,
          name: req.user!.fullName || req.user!.email || "Founder",
          role: req.user!.systemRole || "admin",
        },
      });
      logProductionAudit(
        req,
        "RELEASE_CAMPAIGN_APPROVE_ALL",
        "release_campaign",
        result.campaignPackage.id,
        result.campaignPackage.releaseTitle,
        {
          releaseId,
          approvedNowCount: result.approvedNowCount,
          remainingBlockedCount: result.remainingBlockedCount,
        }
      );
      await db.flushPersistence();
      return res.json({
        success: true,
        ...result,
        campaignPackage: signCampaignPackageMediaUrls(
          result.campaignPackage,
          result.campaignPackage.workspaceId,
          releaseId,
          req.user?.id,
          { adminView: true }
        ),
      });
    } catch (err: any) {
      return res.status(err?.statusCode || 400).json({ error: err?.message || "Approve all failed" });
    }
  }
);

apiRouter.post(
  "/admin/production/campaigns/:releaseId/deliver",
  requireAuth,
  requireAdmin(["super_admin", "admin"]),
  async (req: AuthenticatedRequest, res: Response) => {
    const { releaseId } = req.params;
    try {
      const result = deliverCampaignPackageToArtist({
        releaseId,
        actor: {
          id: req.user!.id,
          name: req.user!.fullName || req.user!.email || "Founder",
          role: req.user!.systemRole || "admin",
        },
      });
      logProductionAudit(
        req,
        "RELEASE_CAMPAIGN_DELIVERED",
        "release_campaign",
        result.campaignPackage.id,
        result.campaignPackage.releaseTitle,
        {
          releaseId,
          createdAssetCount: result.createdAssetIds.length,
          createdContentItemCount: result.createdContentItemIds.length,
        }
      );
      await db.flushPersistence();
      return res.json({
        success: true,
        ...result,
        campaignPackage: signCampaignPackageMediaUrls(
          result.campaignPackage,
          result.campaignPackage.workspaceId,
          releaseId,
          req.user?.id,
          { adminView: true }
        ),
      });
    } catch (err: any) {
      return res.status(err?.statusCode || 409).json({
        error: err?.message || "Campaign delivery blocked",
        code: err?.code,
        blockingKeys: err?.blockingKeys,
      });
    }
  }
);

apiRouter.get(
  "/admin/production/campaigns/:releaseId/deliverables/:deliverableKey/export",
  requireAuth,
  requireAdmin(["super_admin", "admin", "support"]),
  async (req: AuthenticatedRequest, res: Response) => {
    const { releaseId, deliverableKey } = req.params;
    const format = String(req.query.format || "txt").toLowerCase();
    const variantId = typeof req.query.variantId === "string" ? req.query.variantId.trim() : undefined;
    const release = db.getReleaseByIdGlobal(releaseId);
    if (!release || !release.campaignPackage) {
      return res.status(404).json({ error: "Campaign package not found" });
    }
    const pkg = release.campaignPackage as any;
    const deliv = (pkg.deliverables || []).find((d: any) => d.key === deliverableKey);
    if (!deliv) return res.status(404).json({ error: "Deliverable not found" });

    const safeFilePrefix = `${release.id}_${deliv.key}`.replace(/[^a-zA-Z0-9_-]/g, "_");
    if (format === "mp4") {
      if (deliv.videoStatus !== "rendered_mp4" || !deliv.videoPreviewUrl) {
        return res.status(409).json({
          error: "MP4 export unavailable: this deliverable is storyboard-only until cleared master audio and cover artwork are rendered.",
        });
      }
      const mp4FileName = String(deliv.videoPreviewUrl).replace(/^\/uploads\/covers\//, "");
      const streamed = await streamCampaignMediaFromStorage(req, res, mp4FileName, {
        contentType: "video/mp4",
        cacheControl: "private, no-store",
        disposition: `attachment; filename="${safeFilePrefix}.mp4"`,
        preferPresignedRedirect: req.query.redirect === "1",
        redirectExpiresInSeconds: 60,
      });
      if (streamed) return;
      const hydratedPath = await hydrateCampaignMediaIfMissing(mp4FileName);
      const diskPath = hydratedPath || resolveStoredCoverPath(mp4FileName);
      if (!diskPath || !fs.existsSync(diskPath)) {
        return res.status(404).json({ error: "Rendered MP4 file could not be found in storage." });
      }
      res.setHeader("Content-Type", "video/mp4");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Content-Disposition", `attachment; filename="${safeFilePrefix}.mp4"`);
      return res.sendFile(diskPath);
    }
    if (format === "png") {
      const variantPng = await renderCampaignVariantPngBufferAsync({
        release,
        deliverable: deliv,
        variantId,
      });
      res.setHeader("Content-Type", "image/png");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${safeFilePrefix}_${variantPng.variantLabel}.png"`
      );
      return res.send(variantPng.buffer);
    }

    if (format === "json") {
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.setHeader("Content-Disposition", `attachment; filename="${safeFilePrefix}_studio.json"`);
      return res.send(JSON.stringify(deliv, null, 2));
    }
    if (format === "pdf") {
      const pdfBuf = buildCampaignDeliverablePdfBuffer(
        deliv,
        pkg.releaseTitle,
        pkg.artistName,
        pkg.contextBrief?.visualPalette?.[2]
      );
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Content-Disposition", `attachment; filename="${safeFilePrefix}_brief.pdf"`);
      return res.send(pdfBuf);
    }

    const txt = buildCampaignDeliverableTextExport(deliv, pkg.releaseTitle, pkg.artistName);
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${safeFilePrefix}_studio.txt"`);
    return res.send(txt);
  }
);

// --- Admin 10-Post 1080x1080 Artist Promo Pack Routes ---
apiRouter.put(
  "/admin/production/campaigns/:releaseId/promo-pack/details",
  requireAuth,
  requireAdmin(["super_admin", "admin"]),
  async (req: AuthenticatedRequest, res: Response) => {
    const { releaseId } = req.params;
    try {
      const campaignPackage = await updatePromoPackDetails({
        releaseId,
        details: req.body?.details || req.body || {},
        actor: {
          id: req.user!.id,
          name: req.user!.fullName || req.user!.email || "Founder Studio Admin",
          role: req.user!.systemRole || "admin",
        },
      });
      logProductionAudit(
        req,
        "PROMO_PACK_DETAILS_UPDATED",
        "release_campaign",
        campaignPackage.id,
        campaignPackage.releaseTitle,
        { releaseId }
      );
      await db.flushPersistence();
      return res.json({ success: true, campaignPackage });
    } catch (err: any) {
      return res.status(err?.statusCode || 400).json({ error: err?.message || "Failed to update Promo Pack details" });
    }
  }
);

apiRouter.post(
  "/admin/production/campaigns/:releaseId/promo-pack/:postKey/review",
  requireAuth,
  requireAdmin(["super_admin", "admin"]),
  async (req: AuthenticatedRequest, res: Response) => {
    const { releaseId, postKey } = req.params;
    const { action, note, directionOverride, detailsOverride } = req.body || {};
    if (!["approve", "request_adjustment", "regenerate"].includes(action)) {
      return res.status(400).json({
        error: "Invalid review action; expected approve, request_adjustment, or regenerate",
      });
    }
    try {
      const campaignPackage = await reviewPromoPackPost({
        releaseId,
        postKey,
        action,
        note: typeof note === "string" ? note : undefined,
        directionOverride: typeof directionOverride === "string" ? directionOverride : undefined,
        detailsOverride: detailsOverride && typeof detailsOverride === "object" ? detailsOverride : undefined,
        actor: {
          id: req.user!.id,
          name: req.user!.fullName || req.user!.email || "Founder Studio Admin",
          role: req.user!.systemRole || "admin",
        },
      });
      logProductionAudit(
        req,
        `PROMO_PACK_POST_${String(action).toUpperCase()}`,
        "release_campaign",
        campaignPackage.id,
        `${campaignPackage.releaseTitle} · ${postKey}`,
        { releaseId, postKey, action }
      );
      await db.flushPersistence();
      return res.json({ success: true, campaignPackage });
    } catch (err: any) {
      return res.status(err?.statusCode || 400).json({ error: err?.message || "Promo post review failed" });
    }
  }
);

apiRouter.post(
  "/admin/production/campaigns/:releaseId/promo-pack/approve-all",
  requireAuth,
  requireAdmin(["super_admin", "admin"]),
  async (req: AuthenticatedRequest, res: Response) => {
    const { releaseId } = req.params;
    const { resolveAdjustments } = req.body || {};
    try {
      const result = approveAllPromoPackPosts({
        releaseId,
        resolveAdjustments: Boolean(resolveAdjustments),
        actor: {
          id: req.user!.id,
          name: req.user!.fullName || req.user!.email || "Founder Studio Admin",
          role: req.user!.systemRole || "admin",
        },
      });
      logProductionAudit(
        req,
        "PROMO_PACK_APPROVE_ALL",
        "release_campaign",
        result.campaignPackage.id,
        result.campaignPackage.releaseTitle,
        {
          releaseId,
          approvedNowCount: result.approvedNowCount,
          remainingBlockedCount: result.remainingBlockedCount,
        }
      );
      await db.flushPersistence();
      return res.json({ success: true, ...result });
    } catch (err: any) {
      return res.status(err?.statusCode || 400).json({ error: err?.message || "Approve all promo posts failed" });
    }
  }
);

apiRouter.get(
  "/admin/production/campaigns/:releaseId/promo-pack/contact-sheet",
  requireAuth,
  requireAdmin(["super_admin", "admin", "support"]),
  (req: AuthenticatedRequest, res: Response) => {
    const release = db.getReleaseByIdGlobal(req.params.releaseId);
    if (!release || !release.campaignPackage) {
      return res.status(404).json({ error: "Campaign package not found" });
    }
    const buf = readPromoPackContactSheetBuffer(release.campaignPackage as any);
    if (!buf) return res.status(404).json({ error: "Promo pack contact sheet not found" });
    const safePrefix = `${release.id}_promo_pack`.replace(/[^a-zA-Z0-9_-]/g, "_");
    res.setHeader("Content-Type", "image/png");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Disposition", `attachment; filename="${safePrefix}_contact_sheet_studio.png"`);
    return res.send(buf);
  }
);

apiRouter.get(
  "/admin/production/campaigns/:releaseId/promo-pack/download-all",
  requireAuth,
  requireAdmin(["super_admin", "admin", "support"]),
  (req: AuthenticatedRequest, res: Response) => {
    const release = db.getReleaseByIdGlobal(req.params.releaseId);
    if (!release || !release.campaignPackage) {
      return res.status(404).json({ error: "Campaign package not found" });
    }
    const pkg = release.campaignPackage as any;
    const zipBuf = buildPromoPackZipArchive(pkg);
    const safePrefix = `${pkg.artistName || "artist"}_${pkg.releaseTitle || release.id}_studio_promo_pack`
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, "_");
    res.setHeader("Content-Type", "application/zip");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Disposition", `attachment; filename="${safePrefix}.zip"`);
    return res.send(zipBuf);
  }
);

apiRouter.get(
  "/admin/production/campaigns/:releaseId/promo-pack/:postKey/export",
  requireAuth,
  requireAdmin(["super_admin", "admin", "support"]),
  (req: AuthenticatedRequest, res: Response) => {
    const { releaseId, postKey } = req.params;
    const release = db.getReleaseByIdGlobal(releaseId);
    if (!release || !release.campaignPackage) {
      return res.status(404).json({ error: "Campaign package not found" });
    }
    const pkg = release.campaignPackage as any;
    const post = (pkg.promoPack?.posts || []).find((p: any) => p.key === postKey || p.id === postKey);
    if (!post) return res.status(404).json({ error: "Promo Pack post not found" });
    const buf = readPromoPackPostPngBuffer(release.workspaceId, post);
    if (!buf) return res.status(404).json({ error: "Promo Pack poster PNG missing on disk" });
    const safePrefix = `${release.id}_${String(post.index).padStart(2, "0")}_${post.key}`.replace(/[^a-zA-Z0-9_-]/g, "_");
    res.setHeader("Content-Type", "image/png");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Disposition", `attachment; filename="${safePrefix}_1080x1080_studio.png"`);
    return res.send(buf);
  }
);

// Phase 5: Admin Art Director assigns/updates Composition Family & Visual Grammar for a Production Job
apiRouter.put("/admin/production/jobs/:jobId/art-direction", requireAuth, requireAdmin(["super_admin", "admin"]), (req: AuthenticatedRequest, res: Response) => {
  const job = db.getProductionJobById(req.params.jobId);
  if (!job) return res.status(404).json({ error: "Production job not found" });

  const { compositionFamilyId, aspectRatio, rationale, motifTags } = req.body || {};
  const famIdCheck = validateBoundedString(compositionFamilyId, "compositionFamilyId", { required: true, maxLength: 80 });
  if (!famIdCheck.ok) return res.status(400).json({ error: famIdCheck.error });

  const family = COMPOSITION_FAMILIES.find((f) => f.id === famIdCheck.value);
  if (!family) {
    return res.status(400).json({ error: "Unsupported compositionFamilyId" });
  }

  const ratioCheck = validateBoundedString(aspectRatio, "aspectRatio", { maxLength: 32 });
  if (!ratioCheck.ok) return res.status(400).json({ error: ratioCheck.error });

  const rationaleCheck = validateBoundedString(rationale, "rationale", { maxLength: 1000 });
  if (!rationaleCheck.ok) return res.status(400).json({ error: rationaleCheck.error });

  let safeMotifs: string[] = [];
  if (Array.isArray(motifTags)) {
    safeMotifs = motifTags
      .map((t) => String(t || "").trim())
      .filter((t) => t.length > 0 && t.length <= 60)
      .slice(0, 12);
  }

  const now = new Date().toISOString();
  const creativeDirection = {
    compositionFamilyId: family.id,
    compositionFamilyName: family.name,
    aspectRatio: ratioCheck.value || family.aspectRatios[0],
    rationale: rationaleCheck.value || family.summary,
    motifTags: safeMotifs,
    selectedBy: req.user!.fullName || req.user!.email,
    selectedAt: now,
  };

  db.updateProductionJob(job.id, { creativeDirection });
  const intelligence = buildAdminJobIntelligence(job.id);
  const existingSnapshot = (db.getProductionJobById(job.id)?.intelligenceSnapshot || {}) as any;
  const updatedJob = db.updateProductionJob(job.id, {
    intelligenceSnapshot: {
      ...existingSnapshot,
      recommendedFamilyId: intelligence.composition.recommended.family.id,
      antiRepetitionRisk: intelligence.antiRepetition.repetitionRisk,
      readinessVerdict: intelligence.rubric.readinessVerdict,
      evaluatedAt: now,
    },
  });

  logProductionAudit(req, "PRODUCTION_ART_DIRECTION_UPDATED", "production_job", job.id, job.serviceName, {
    workspaceId: job.workspaceId,
    compositionFamilyId: family.id,
    aspectRatio: creativeDirection.aspectRatio,
  });

  return res.json({ success: true, job: updatedJob, intelligence });
});

// Phase 26.1: Internal Admin KeedoHub Art Direction Console (Never exposed to client workspace endpoints)
apiRouter.get(
  "/admin/production/jobs/:jobId/art-direction/console",
  requireAuth,
  requireAdmin(["super_admin", "admin"]),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const recipeId = typeof req.query.recipeId === "string" ? req.query.recipeId : undefined;
      const state = buildAdminArtConsoleState(req.params.jobId, recipeId);
      return res.json({ success: true, console: state });
    } catch (err: any) {
      return res.status(404).json({ error: err?.message || "Production job not found" });
    }
  }
);

apiRouter.post(
  "/admin/production/jobs/:jobId/art-direction/generate",
  requireAuth,
  requireAdmin(["super_admin", "admin"]),
  async (req: AuthenticatedRequest, res: Response) => {
    const job = db.getProductionJobById(req.params.jobId);
    if (!job) return res.status(404).json({ error: "Production job not found" });
    if (isTerminalJobStatus(job.status)) {
      return res.status(409).json({ error: `Cannot generate drafts when job is '${job.status}'` });
    }

    const { recipeId, customPrompt, customDirectionNotes, includeTypography, deliverableId } = req.body || {};
    const release = job.releaseId
      ? db.getReleases(job.workspaceId, { includeArchived: true }).find((r) => r.id === job.releaseId) || null
      : null;

    const draftMeta = buildArtDirectionPromptDraft({
      job,
      release,
      recipeId: typeof recipeId === "string" ? recipeId : undefined,
      customDirectionNotes: typeof customDirectionNotes === "string" ? customDirectionNotes : undefined,
      includeTypography: Boolean(includeTypography),
    });

    const finalPrompt =
      typeof customPrompt === "string" && customPrompt.trim().length >= 12
        ? customPrompt.trim().slice(0, 2000)
        : draftMeta.prompt;

    const gen = await generateGeminiCoverArtwork({
      prompt: finalPrompt,
      aspectRatio: "1:1",
    });

    if (gen.ok === false) {
      return res.status(gen.configured ? 502 : 503).json({
        success: false,
        configured: gen.configured,
        error: gen.error,
      });
    }

    const inspected = inspectCoverImageBuffer(gen.buffer, {
      declaredMime: gen.mimeType,
    });

    if (inspected.ok === false || !inspected.ext || !inspected.mimeType) {
      return res.status(422).json({
        success: false,
        configured: true,
        error: `Generated asset failed image technical validation: ${inspected.technicalErrors[0] || "Invalid image output"}`,
      });
    }

    const stored = await storeCoverImageDurable({
      workspaceId: job.workspaceId,
      releaseId: job.releaseId || job.id,
      ext: inspected.ext,
      buffer: gen.buffer,
      contentType: inspected.mimeType,
    });

    const targetDeliverable =
      (deliverableId && (job.deliverables || []).find((d) => d.id === deliverableId)) ||
      (job.deliverables || []).find((d) => d.category === "cover") ||
      (job.deliverables || [])[0];

    if (!targetDeliverable) {
      return res.status(400).json({ error: "No deliverable slot available on this job to store proof" });
    }

    const added = db.addDeliverableVersion(job.id, targetDeliverable.id, {
      title: `${draftMeta.recipe.name} Concept Draft`,
      previewUrl: stored.publicPath,
      fileUrl: stored.publicPath,
      fileSizeBytes: stored.sizeBytes,
      fileType: inspected.mimeType,
      checksum: stored.sha256,
      specsVerified: inspected.warnings.length === 0,
      validationSummary: `${inspected.width}×${inspected.height}px ${inspected.format}${inspected.warnings.length ? ` • Warnings: ${inspected.warnings.join("; ")}` : " • Technical check clear"}`,
      notes: `Internal Art Direction proof via ${gen.model} (${draftMeta.recipe.name}). Review internally before publishing to client.`,
      uploadedBy: req.user!.fullName || req.user!.email || "KeedoHub Art Director",
      actorId: req.user!.id,
      status: "internal_review",
      artifactOrigin: "ai_generated_draft",
    });

    // Attach internal-only trace metadata on the version (stripped by sanitizeJobForArtistClient)
    const verRef = added.job.deliverables
      .find((d) => d.id === targetDeliverable.id)
      ?.versions.find((v) => v.id === added.version.id) as any;
    if (verRef) {
      verRef.recipeId = draftMeta.recipe.id;
      verRef.generationModel = gen.model;
      verRef.internalPrompt = finalPrompt;
      db.updateProductionJob(job.id, { deliverables: added.job.deliverables });
    }

    logProductionAudit(req, "ADMIN_ART_CONSOLE_DRAFT_GENERATED", "production_job", job.id, job.serviceName, {
      workspaceId: job.workspaceId,
      recipeId: draftMeta.recipe.id,
      model: gen.model,
      dimensions: `${inspected.width}x${inspected.height}`,
    });

    return res.status(201).json({
      success: true,
      version: added.version,
      inspection: {
        format: inspected.format,
        width: inspected.width,
        height: inspected.height,
        aspectRatio: inspected.aspectRatio,
        warnings: inspected.warnings,
      },
      console: buildAdminArtConsoleState(job.id, draftMeta.recipe.id),
    });
  }
);

apiRouter.post(
  "/admin/production/jobs/:jobId/art-direction/publish",
  requireAuth,
  requireAdmin(["super_admin", "admin"]),
  (req: AuthenticatedRequest, res: Response) => {
    const job = db.getProductionJobById(req.params.jobId);
    if (!job) return res.status(404).json({ error: "Production job not found" });
    if (isTerminalJobStatus(job.status)) {
      return res.status(409).json({ error: `Cannot publish proof when job is '${job.status}'` });
    }
    const { deliverableId, versionId, clientNote } = req.body || {};
    const targetDel = (job.deliverables || []).find((d) => d.id === deliverableId);
    const sourceVer = targetDel?.versions.find((v) => v.id === versionId);
    if (!targetDel || !sourceVer) {
      return res.status(404).json({ error: "Draft version not found on job" });
    }

    const published = db.addDeliverableVersion(job.id, targetDel.id, {
      title: sourceVer.title.replace(/\s*Concept Draft$/i, "") + " Proof",
      previewUrl: sourceVer.previewUrl,
      fileUrl: sourceVer.fileUrl,
      fileSizeBytes: sourceVer.fileSizeBytes,
      fileType: sourceVer.fileType,
      checksum: sourceVer.checksum,
      specsVerified: sourceVer.specsVerified,
      validationSummary: sourceVer.validationSummary,
      notes: typeof clientNote === "string" && clientNote.trim() ? clientNote.trim() : "Ready for your review in KeedoHub Studio.",
      uploadedBy: req.user!.fullName || "KeedoHub Art Director",
      actorId: req.user!.id,
      status: "client_review",
      artifactOrigin: "human_refined_draft",
    });

    logProductionAudit(req, "ADMIN_ART_CONSOLE_PROOF_PUBLISHED", "production_job", job.id, job.serviceName, {
      workspaceId: job.workspaceId,
      sourceVersionId: sourceVer.id,
      publishedVersionNumber: published.version.versionNumber,
    });

    return res.status(201).json({
      success: true,
      job: published.job,
      version: published.version,
    });
  }
);

// Phase 5: Explicit Human Art Director Rubric Override (Never Auto-Approves Deliverables)
apiRouter.post("/admin/production/jobs/:jobId/rubric-override", requireAuth, requireAdmin(["super_admin", "admin"]), (req: AuthenticatedRequest, res: Response) => {
  const job = db.getProductionJobById(req.params.jobId);
  if (!job) return res.status(404).json({ error: "Production job not found" });

  const { decision, rationale } = req.body || {};
  if (!["approved_by_human", "revision_directed_by_human", "override_warnings"].includes(decision)) {
    return res.status(400).json({ error: "decision must be 'approved_by_human', 'revision_directed_by_human', or 'override_warnings'" });
  }
  const rationaleCheck = validateBoundedString(rationale, "rationale", { required: true, minLength: 5, maxLength: 1000 });
  if (!rationaleCheck.ok) return res.status(400).json({ error: rationaleCheck.error });

  const now = new Date().toISOString();
  const humanOverride = {
    decision: decision as "approved_by_human" | "revision_directed_by_human" | "override_warnings",
    rationale: rationaleCheck.value,
    decidedBy: req.user!.id,
    decidedByName: req.user!.fullName || req.user!.email,
    decidedByRole: req.user!.systemRole || "admin",
    decidedAt: now,
  };

  const prevSnapshot = (job.intelligenceSnapshot || {}) as any;
  db.updateProductionJob(job.id, {
    intelligenceSnapshot: {
      ...prevSnapshot,
      evaluatedAt: now,
      humanOverride,
    },
  });

  const intelligence = buildAdminJobIntelligence(job.id);
  const updatedJob = db.updateProductionJob(job.id, {
    intelligenceSnapshot: {
      ...prevSnapshot,
      recommendedFamilyId: intelligence.composition.recommended.family.id,
      antiRepetitionRisk: intelligence.antiRepetition.repetitionRisk,
      readinessVerdict: intelligence.rubric.readinessVerdict,
      evaluatedAt: now,
      humanOverride,
    },
  });

  logProductionAudit(req, "PRODUCTION_RUBRIC_OVERRIDE", "production_job", job.id, job.serviceName, {
    workspaceId: job.workspaceId,
    decision,
    rationale: rationaleCheck.value,
  });

  return res.json({ success: true, job: updatedJob, intelligence });
});

// Phase 5: Client-Safe Pre-Production Brief & Art-Direction Readiness Guidance
apiRouter.post("/workspaces/:workspaceId/intelligence/brief-direction", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  const { workspaceId } = req.params;
  if (!canEditWorkspaceContent(req.user!, workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Insufficient permissions to evaluate creative brief direction" });
  }
  const body = req.body || {};
  const titleCheck = validateBoundedString(body.title, "title", { maxLength: 300 });
  if (!titleCheck.ok) return res.status(400).json({ error: titleCheck.error });
  const briefCheck = validateBoundedString(body.briefText, "briefText", { maxLength: 4000 });
  if (!briefCheck.ok) return res.status(400).json({ error: briefCheck.error });
  const serviceCheck = validateBoundedString(body.serviceType, "serviceType", { maxLength: 120 });
  if (!serviceCheck.ok) return res.status(400).json({ error: serviceCheck.error });
  const formatCheck = validateBoundedString(body.format, "format", { maxLength: 120 });
  if (!formatCheck.ok) return res.status(400).json({ error: formatCheck.error });
  const ratioCheck = validateBoundedString(body.aspectRatio, "aspectRatio", { maxLength: 40 });
  if (!ratioCheck.ok) return res.status(400).json({ error: ratioCheck.error });

  try {
    const assist = evaluateBriefDirection(workspaceId, {
      title: titleCheck.value,
      briefText: briefCheck.value,
      serviceType: serviceCheck.value,
      format: formatCheck.value,
      aspectRatio: ratioCheck.value,
      platform: typeof body.platform === "string" ? body.platform.slice(0, 80) : undefined,
      releaseId: typeof body.releaseId === "string" ? body.releaseId.slice(0, 120) : undefined,
      productId: typeof body.productId === "string" ? body.productId.slice(0, 120) : undefined,
      momentId: typeof body.momentId === "string" ? body.momentId.slice(0, 120) : undefined,
      projectId: typeof body.projectId === "string" ? body.projectId.slice(0, 120) : undefined,
      candidateFamilyId: typeof body.candidateFamilyId === "string" ? body.candidateFamilyId.slice(0, 80) : undefined,
    });
    return res.json({ success: true, direction: assist });
  } catch (err: any) {
    return res.status(400).json({ error: err?.message || "Failed to evaluate brief direction" });
  }
});

apiRouter.get("/admin/production/requests/:requestId", requireAuth, requireAdmin(["super_admin", "admin"]), (req: AuthenticatedRequest, res: Response) => {
  const found = db.getCreativeRequestById(req.params.requestId);
  if (!found) return res.status(404).json({ error: "Request not found" });
  res.json({ request: enrichProductionRequest(found) });
});

apiRouter.post("/admin/production/requests/:requestId/transition", requireAuth, requireAdmin(["super_admin", "admin"]), (req: AuthenticatedRequest, res: Response) => {
  const found = db.getCreativeRequestById(req.params.requestId);
  if (!found) return res.status(404).json({ error: "Request not found" });
  const to = String((req.body || {}).to || "").trim().toUpperCase();
  const from = (found.lifecycleStatus || "SUBMITTED").toUpperCase();
  if (!to) return res.status(400).json({ error: "Transition target 'to' is required" });
  if (!canTransitionRequest(from, to)) {
    return res.status(409).json({ error: `Invalid transition: ${from} → ${to}` });
  }
  const jobStatus = tryNormalizeRequestStageToJobStatus(to);
  if (!jobStatus) {
    return res.status(400).json({ error: `Unknown target stage '${to}'` });
  }
  if (jobStatus === "DELIVERED" && from !== "DELIVERED" && from !== "DELIVERY" && from !== "LIBRARY" && from !== "COMPLETED") {
    return res.status(409).json({ error: `Invalid transition: ${from} → ${to}. Use /deliver after client approval.` });
  }
  const pairedJob = db.getProductionJobByRequestId(found.id);
  if (pairedJob && !canTransitionJob(pairedJob.status, jobStatus)) {
    return res.status(409).json({ error: `Invalid paired job transition: ${pairedJob.status} → ${jobStatus}` });
  }
  if (jobStatus === "APPROVED" && pairedJob && pairedJob.status !== "APPROVED" && pairedJob.status !== "DELIVERED") {
    return res.status(409).json({ error: "Client approval via /approve is required before moving a request to APPROVED." });
  }
  const updated = db.updateCreativeRequestById(found.id, {
    lifecycleStatus: to,
    status: normalizeJobStatusToLegacyRequestStatus(jobStatus),
  });
  if (pairedJob) {
    db.updateProductionJob(pairedJob.id, { status: jobStatus });
  }
  db.logActivity(found.workspaceId, req.user!.id, req.user!.email, "PRODUCTION_TRANSITION", "creative_request", found.id, `Production: ${from} → ${to}`);
  logProductionAudit(req, "PRODUCTION_TRANSITION", "creative_request", found.id, found.title || "Request", { from, to, workspaceId: found.workspaceId });
  res.json({ request: enrichProductionRequest(updated) });
});

apiRouter.post("/admin/production/requests/:requestId/assign", requireAuth, requireAdmin(["super_admin", "admin"]), (req: AuthenticatedRequest, res: Response) => {
  const found = db.getCreativeRequestById(req.params.requestId);
  if (!found) return res.status(404).json({ error: "Request not found" });
  if (isTerminalRequestStatus(found.lifecycleStatus)) {
    return res.status(409).json({ error: `Cannot assign request in terminal status '${found.lifecycleStatus}'` });
  }
  const { assignedStudio, assignedProducer, assignedAdminId } = req.body || {};
  if (!assignedStudio) return res.status(400).json({ error: "assignedStudio is required" });
  const updated = db.updateCreativeRequestById(found.id, {
    assignedStudio,
    assignedProducer: assignedProducer || req.user!.fullName,
    assignedAdminId: assignedAdminId || req.user!.id,
    lifecycleStatus: "ASSIGNED",
    status: "in-production",
  });
  const pairedJob = db.getProductionJobByRequestId(found.id);
  if (pairedJob) {
    db.updateProductionJob(pairedJob.id, {
      assignedStudio,
      assignedProducer: assignedProducer || req.user!.fullName,
      assignedAdminId: assignedAdminId || req.user!.id,
      status: "ASSIGNED",
    });
  }
  db.logActivity(found.workspaceId, req.user!.id, req.user!.email, "PRODUCTION_ASSIGN", "creative_request", found.id, `Assigned to ${assignedProducer || "producer"} @ ${assignedStudio}`);
  logProductionAudit(req, "PRODUCTION_ASSIGN", "creative_request", found.id, found.title || "Request", { assignedStudio, assignedProducer: assignedProducer || null, workspaceId: found.workspaceId });
  res.json({ request: enrichProductionRequest(updated) });
});

apiRouter.post("/admin/production/requests/:requestId/notes", requireAuth, requireAdmin(["super_admin", "admin"]), (req: AuthenticatedRequest, res: Response) => {
  const found = db.getCreativeRequestById(req.params.requestId);
  if (!found) return res.status(404).json({ error: "Request not found" });
  const { internalNotes, clientVisibleNotes } = req.body || {};
  const updates: Record<string, string> = {};
  if (typeof internalNotes === "string") updates.internalNotes = internalNotes;
  if (typeof clientVisibleNotes === "string") updates.clientVisibleNotes = clientVisibleNotes;
  const updated = db.updateCreativeRequestById(found.id, updates);
  const pairedJob = db.getProductionJobByRequestId(found.id);
  if (pairedJob && Object.keys(updates).length > 0) {
    db.updateProductionJob(pairedJob.id, updates);
  }
  logProductionAudit(req, "PRODUCTION_NOTES_UPDATED", "creative_request", found.id, found.title || "Request", { fields: Object.keys(updates), workspaceId: found.workspaceId });
  res.json({ request: enrichProductionRequest(updated) });
});

apiRouter.post("/admin/production/requests/:requestId/revisions", requireAuth, requireAdmin(["super_admin", "admin"]), (req: AuthenticatedRequest, res: Response) => {
  const found: any = db.getCreativeRequestById(req.params.requestId);
  if (!found) return res.status(404).json({ error: "Request not found" });
  if (isTerminalRequestStatus(found.lifecycleStatus)) {
    return res.status(409).json({ error: `Cannot open revision on request in status '${found.lifecycleStatus}'` });
  }
  const { reason, instructions } = req.body || {};
  if (!reason || !reason.trim()) return res.status(400).json({ error: "reason is required" });
  const used = Math.max(found.revisionCount || 0, found.revisions?.length || 0);
  // Single canonical revision increment synced atomically to paired production job
  const revision = db.addCreativeRequestRevision(found.id, {
    requestedByUserId: req.user!.id,
    requestedByName: req.user!.fullName || req.user!.email,
    feedbackNotes: instructions && typeof instructions === "string" && instructions.trim()
      ? `${reason.trim()} — ${instructions.trim()}`
      : reason.trim(),
    revisionNumber: used + 1,
    reason: reason.trim(),
    instructions: (instructions || "").trim(),
    status: "OPEN",
    requestedBy: "admin",
  } as any);
  logProductionAudit(req, "PRODUCTION_REVISION_REQUESTED", "creative_request", found.id, found.title || "Request", { revisionNumber: used + 1, reason: reason.trim(), workspaceId: found.workspaceId });
  res.status(201).json({ revision, request: enrichProductionRequest(db.getCreativeRequestById(found.id)) });
});

// Delivery: creates real assets in the customer's project/library, records the
// delivery dispatch, and moves both request & paired production job to DELIVERED idempotently.
apiRouter.post("/admin/production/requests/:requestId/deliver", requireAuth, requireAdmin(["super_admin", "admin"]), async (req: AuthenticatedRequest, res: Response) => {
  const found: any = db.getCreativeRequestById(req.params.requestId);
  if (!found) return res.status(404).json({ error: "Request not found" });
  if (String(found.lifecycleStatus || "").toUpperCase() === "CANCELLED") {
    return res.status(409).json({ error: "Cannot deliver a cancelled creative request" });
  }

  // Idempotent reuse when already delivered
  const existingDelivered = db.getAssets(found.workspaceId).filter((a) => a.metadata?.deliveryFromRequestId === found.id);
  if (found.lifecycleStatus === "DELIVERED" && existingDelivered.length > 0) {
    return res.status(200).json({ assets: existingDelivered, request: enrichProductionRequest(found) });
  }

  const pairedJob = db.getProductionJobByRequestId(found.id);
  const requestStageNorm = String(found.lifecycleStatus || "").toUpperCase();
  const isApprovedForDelivery = pairedJob
    ? pairedJob.status === "APPROVED" || pairedJob.status === "DELIVERED"
    : ["APPROVED", "FINAL_APPROVAL", "READY_FOR_DELIVERY"].includes(requestStageNorm);
  if (!isApprovedForDelivery) {
    return res.status(409).json({
      error: `Request cannot be delivered while in stage '${pairedJob?.status || found.lifecycleStatus || "SUBMITTED"}'. Client approval is required first.`,
    });
  }

  const { assets, note } = req.body || {};
  if (!Array.isArray(assets) || assets.length === 0) {
    return res.status(400).json({ error: "At least one asset is required to deliver" });
  }
  for (const a of assets) {
    if (a?.url && !isSafeAssetUrl(a.url)) {
      return res.status(400).json({ error: "Delivery asset URL must be a valid http(s) URL, /uploads/ path, or supported media data URI" });
    }
  }

  const created: any[] = [];
  const jobDirection = pairedJob?.creativeDirection;
  const resolvedMomentId = found.momentId || found.metadata?.momentId;
  const resolvedProductId = found.productId || found.metadata?.productId;
  const resolvedOppKey = found.brandOpportunityKey || found.metadata?.brandOpportunityKey;
  const resolvedKitId = found.metadata?.kitId;
  for (const a of assets) {
    if (!a.name || !a.url) continue;
    const mergedTags = Array.from(
      new Set([
        ...(Array.isArray(a.tags) ? a.tags : ["delivery"]),
        ...(jobDirection?.compositionFamilyId ? [`composition:${jobDirection.compositionFamilyId}`] : []),
        ...(Array.isArray(jobDirection?.motifTags) ? jobDirection.motifTags : []),
      ])
    );
    const asset = db.createAsset(found.workspaceId, {
      projectId: found.projectId,
      releaseId: found.releaseId,
      name: a.name,
      category: (a.category as any) || "artwork",
      url: String(a.url).trim(),
      size: Number(a.size) || 0,
      mimeType: a.mimeType || "image/png",
      tags: mergedTags,
      folderName: "Deliveries",
      metadata: {
        deliveryFromRequestId: found.id,
        ...(pairedJob ? { deliveryFromJobId: pairedJob.id } : {}),
        releaseId: found.releaseId,
        releaseAssetKey: found.releaseAssetKey,
        ...(resolvedMomentId ? { momentId: resolvedMomentId } : {}),
        ...(resolvedProductId ? { productId: resolvedProductId } : {}),
        ...(resolvedOppKey ? { brandOpportunityKey: resolvedOppKey } : {}),
        ...(resolvedKitId ? { kitId: resolvedKitId } : {}),
        ...(jobDirection?.compositionFamilyId
          ? {
              compositionFamilyId: jobDirection.compositionFamilyId,
              compositionFamilyName: jobDirection.compositionFamilyName,
              aspectRatio: jobDirection.aspectRatio,
            }
          : {}),
        approved: true,
        ...(a.metadata || {}),
      },
    } as any);
    created.push(asset);
  }
  if (created.length === 0) {
    return res.status(400).json({ error: "No valid assets in the delivery" });
  }
  if (resolvedProductId) {
    const prod = db.getProductById(resolvedProductId, found.workspaceId);
    if (prod) {
      db.updateProduct(prod.id, found.workspaceId, {
        assetIds: Array.from(new Set([...(prod.assetIds || []), ...created.map((c) => c.id)])),
      });
    }
  }
  db.addCreativeRequestDelivery(found.id, {
    assetIds: created.map((a) => a.id),
    note: note || "",
    deliveredBy: req.user!.id,
    deliveredByName: req.user!.fullName,
  });
  const updated = db.updateCreativeRequestById(found.id, { lifecycleStatus: "DELIVERED", status: "completed" });
  if (found.releaseId) {
    const rel = db.getReleases(found.workspaceId).find((r) => r.id === found.releaseId);
    if (rel) {
      const assetKey =
        found.releaseAssetKey ||
        extractReleaseAssetKeyFromInput({ serviceId: found.serviceId, serviceName: found.serviceName, requestType: found.requestType });
      const patch: Record<string, any> = {};
      if (isCoverArtworkRequest({ serviceId: found.serviceId, serviceName: found.serviceName, releaseAssetKey: assetKey })) {
        patch.coverStatus = "delivered";
        if (created[0]?.url) patch.coverUrl = created[0].url;
        if (created[0]?.id) patch.coverAssetId = created[0].id;
      }
      if (assetKey) {
        patch.assetKitStatus = { ...(rel.assetKitStatus || {}), [assetKey]: "Delivered" };
      }
      if (Object.keys(patch).length > 0) {
        db.updateRelease(rel.id, found.workspaceId, patch);
      }
    }
  }
  if (pairedJob && pairedJob.status !== "DELIVERED") {
    db.updateProductionJob(pairedJob.id, {
      status: "DELIVERED",
      finalDelivery: {
        deliveredAt: new Date().toISOString(),
        deliveredBy: req.user!.id,
        deliveredByName: req.user!.fullName || "Studio Admin",
        note: note || "Delivered to Project & Library.",
        createdAssetIds: created.map((a) => a.id),
      },
    });
  }
  db.logActivity(found.workspaceId, req.user!.id, req.user!.email, "PRODUCTION_DELIVER", "creative_request", found.id, `Delivered ${created.length} assets`);
  logProductionAudit(req, "PRODUCTION_DELIVERED", "creative_request", found.id, found.title || "Request", { workspaceId: found.workspaceId, assetCount: created.length, assetIds: created.map((a) => a.id), deliveredAt: new Date().toISOString(), deliveredBy: req.user!.email });
  try {
    await db.flushPersistence();
  } catch {
    return res.status(503).json({ error: "Persistence write failed; please retry delivery.", code: "PERSISTENCE_WRITE_FAILED" });
  }
  res.status(201).json({ assets: created, request: enrichProductionRequest(updated) });
});

apiRouter.get("/admin/production/usage", requireAuth, requireAdmin(["super_admin", "admin"]), (_req: AuthenticatedRequest, res: Response) => {
  res.json({ usage: db.getProductionUsageOverview() });
});

// ==========================================
// ADMIN STUDIO OPERATIONS — Projects (§13) / Library (§27) / Search (§28)
// ==========================================

// §13 Projects — every authorized customer project with customer context.
apiRouter.get("/admin/projects", requireAuth, requireAdmin(["super_admin", "admin"]), (req: AuthenticatedRequest, res: Response) => {
  const q = req.query as Record<string, string | undefined>;
  let projects = db.getAllProjectsAdmin();
  if (q.search) {
    const s = q.search.toLowerCase();
    projects = projects.filter((p) =>
      (p.title || "").toLowerCase().includes(s) ||
      (p.workspaceName || "").toLowerCase().includes(s) ||
      (p.customerName || "").toLowerCase().includes(s)
    );
  }
  if (q.identity) projects = projects.filter((p) => p.workspaceIdentity === q.identity);
  if (q.status) projects = projects.filter((p) => (p.status || "") === q.status);
  res.json({ projects, total: projects.length });
});

// §27 LIBRARY → Assets — global delivery/asset ledger with ownership context.
apiRouter.get("/admin/assets", requireAuth, requireAdmin(["super_admin", "admin"]), (req: AuthenticatedRequest, res: Response) => {
  const q = req.query as Record<string, string | undefined>;
  let assets = db.getAllAssetsAdmin();
  if (q.search) {
    const s = q.search.toLowerCase();
    assets = assets.filter((a) =>
      (a.name || "").toLowerCase().includes(s) ||
      (a.workspaceName || "").toLowerCase().includes(s) ||
      (a.customerName || "").toLowerCase().includes(s)
    );
  }
  if (q.identity) assets = assets.filter((a) => a.workspaceIdentity === q.identity);
  if (q.workspaceId) assets = assets.filter((a) => a.workspaceId === q.workspaceId);
  assets.sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
  res.json({ assets: assets.slice(0, 500), total: assets.length });
});

// §28 Admin Search — scoped, authorization-respecting search. Admin-only and
// limited result sets; NOT an insecure global database dump.
apiRouter.get("/admin/search", requireAuth, requireAdmin(["super_admin", "admin", "support"]), (req: AuthenticatedRequest, res: Response) => {
  const q = ((req.query as Record<string, string | undefined>).q || "").trim().toLowerCase();
  if (!q) return res.json({ query: "", results: { requests: [], projects: [], workspaces: [], users: [], assets: [] } });

  const limit = 10;
  const requests = db.getAllCreativeRequests()
    .filter((r) => (r.title || "").toLowerCase().includes(q) || (r.serviceName || "").toLowerCase().includes(q))
    .map(enrichProductionRequest)
    .slice(0, limit)
    .map((r) => ({ id: r.id, title: r.title, status: r.lifecycleStatus || "SUBMITTED", customerName: r.customerName, workspaceId: r.workspaceId, workspaceName: r.workspaceName, identity: r.workspaceIdentity }));
  const projects = db.getAllProjectsAdmin()
    .filter((p) => (p.title || "").toLowerCase().includes(q) || (p.workspaceName || "").toLowerCase().includes(q))
    .slice(0, limit)
    .map((p) => ({ id: p.id, title: p.title, status: (p as any).status || null, workspaceId: p.workspaceId, workspaceName: p.workspaceName, customerName: p.customerName, identity: p.workspaceIdentity }));
  const workspaces = db.getAllAdminWorkspaces({ search: q })
    .slice(0, limit)
    .map((w) => ({ id: w.id, name: w.name, identity: w.identityType, customerName: w.ownerName, status: w.status }));
  const users = db.getAllAdminUsers({ search: q })
    .slice(0, limit)
    .map((u) => ({ id: u.id, fullName: u.fullName, email: u.email, systemRole: u.systemRole, status: u.status }));
  const assets = db.getAllAssetsAdmin()
    .filter((a) => (a.name || "").toLowerCase().includes(q) || (a.workspaceName || "").toLowerCase().includes(q))
    .slice(0, limit)
    .map((a) => ({ id: a.id, name: a.name, workspaceId: a.workspaceId, workspaceName: a.workspaceName, customerName: a.customerName, identity: a.workspaceIdentity }));

  // Record that an admin performed a cross-customer search (sensitive read).
  logProductionAudit(req, "ADMIN_SEARCH", "system", q, "scoped search", { query: q });

  res.json({ query: q, results: { requests, projects, workspaces, users, assets } });
});

// --- Admin configurable production / plans (persisted in platform_settings) ---
apiRouter.get("/admin/platform/plan-config", requireAuth, requireAdmin(["super_admin", "admin"]), (_req: AuthenticatedRequest, res: Response) => {
  const ps = db.getPlatformSettings();
  res.json({ planConfigs: ps.planConfigs || [] });
});

apiRouter.put("/admin/platform/plan-config", requireAuth, requireAdmin(["super_admin", "admin"]), (req: AuthenticatedRequest, res: Response) => {
  const { planConfigs } = req.body || {};
  if (!Array.isArray(planConfigs) || planConfigs.length === 0) {
    return res.status(400).json({ error: "planConfigs array is required" });
  }
  const existing = db.getPlatformSettings().planConfigs || [];
  const sanitized = sanitizePlanConfigUpdates(planConfigs, existing);
  const ps = db.updatePlatformSettings({ planConfigs: sanitized, updatedBy: req.user!.id });
  db.createAdminAuditLog({
    adminUserId: req.user!.id,
    adminEmail: req.user!.email,
    adminName: req.user!.fullName,
    adminRole: req.user!.systemRole || "admin",
    action: "PLAN_CONFIG_UPDATED",
    targetType: "system",
    targetId: "plan_config",
    targetName: "Membership Plan Configuration",
    details: { planCount: sanitized.length },
    ipAddress: req.ip || "127.0.0.1",
    result: "success",
  });
  res.json({ planConfigs: ps.planConfigs || [] });
});

apiRouter.get("/admin/platform/production-config", requireAuth, requireAdmin(["super_admin", "admin"]), (_req: AuthenticatedRequest, res: Response) => {
  const ps = db.getPlatformSettings();
  res.json({ productionConfig: ps.productionConfig || null });
});

apiRouter.put("/admin/platform/production-config", requireAuth, requireAdmin(["super_admin", "admin"]), (req: AuthenticatedRequest, res: Response) => {
  const { productionConfig } = req.body || {};
  if (!productionConfig || typeof productionConfig !== "object") {
    return res.status(400).json({ error: "productionConfig object is required" });
  }
  const ps = db.updatePlatformSettings({ productionConfig, updatedBy: req.user!.id });
  db.createAdminAuditLog({
    adminUserId: req.user!.id,
    adminEmail: req.user!.email,
    adminName: req.user!.fullName,
    adminRole: req.user!.systemRole || "admin",
    action: "PRODUCTION_CONFIG_UPDATED",
    targetType: "system",
    targetId: "production_config",
    targetName: "Studio Production Configuration",
    details: { keys: Object.keys(productionConfig) },
    ipAddress: req.ip || "127.0.0.1",
    result: "success",
  });
  res.json({ productionConfig: ps.productionConfig || null });
});


// Phase 1: campaign writes are deprecated — canonical 410 handlers are registered
// with the campaigns routes above. Legacy campaigns migrate to Projects below.

// Phase 2: idempotent, child-link-preserving campaign -> project migration (never destroys source data).
apiRouter.post("/workspaces/:workspaceId/campaigns/:campaignId/migrate", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  if (!canEditWorkspaceContent(req.user!, req.params.workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Insufficient permissions to migrate campaigns" });
  }
  try {
    const result = db.migrateCampaignToProject(req.params.workspaceId, req.params.campaignId);
    res.status(result.alreadyMigrated ? 200 : 201).json({
      project: result.project,
      migratedFrom: result.campaign.id,
      alreadyMigrated: result.alreadyMigrated,
      relinkedCount: result.relinkedCount,
    });
  } catch (err: any) {
    return res.status(404).json({ error: err.message || "Campaign not found" });
  }
});

// ==========================================
// PHASE 7: KEEDOHUB STUDIO PRODUCTION ROUTES
// ==========================================

// 1. Studio Requests
apiRouter.get("/workspaces/:workspaceId/studio/requests", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  const requests = db.getStudioRequests(req.params.workspaceId);
  res.json({ requests });
});

apiRouter.post("/workspaces/:workspaceId/studio/requests", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  if (req.user?.email?.toLowerCase().endsWith("@keedohub.demo")) {
    return res.status(403).json({
      error: "Demo preview accounts cannot submit real KeedoHub Studio production orders.",
      code: "DEMO_ACTION_BLOCKED",
    });
  }
  if (!canEditWorkspaceContent(req.user!, req.params.workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Insufficient permissions to create studio requests" });
  }
  const { serviceId, serviceName, title, brief, origin, releaseId, releaseAssetKey, releaseTitle, sourceAudioAssetId, campaignId, campaignTitle, momentId, productId, brandOpportunityKey } = req.body || {};
  
  if (!serviceId || !serviceName || !title || !brief) {
    return res.status(400).json({ error: "serviceId, serviceName, title, and brief are required" });
  }

  const wsForStudioReq = db.getWorkspaceById(req.params.workspaceId);
  const studioCatalogProductId =
    typeof req.body?.catalogProductId === "string" && req.body.catalogProductId.trim()
      ? req.body.catalogProductId.trim()
      : typeof req.body?.metadata?.catalogProductId === "string" && req.body.metadata.catalogProductId.trim()
      ? req.body.metadata.catalogProductId.trim()
      : undefined;
  const isStudioEvergreen =
    req.body?.metadata?.evergreenEngine === true ||
    Boolean(studioCatalogProductId && studioCatalogProductId.startsWith("evergreen-"));
  if (isStudioEvergreen || studioCatalogProductId) {
    const resolvedCatalog = resolveArtistCreativeCatalog(db.getPlatformSettings()?.artistCreativeCatalog);
    const catalogItem = studioCatalogProductId
      ? resolvedCatalog.find((c) => c.id === studioCatalogProductId)
      : undefined;
    if (isStudioEvergreen && (!catalogItem || catalogItem.published === false)) {
      return res.status(404).json({
        error: "This Artist Content Studio product is not published or unavailable.",
        code: "EVERGREEN_PRODUCT_UNAVAILABLE",
      });
    }
    if (catalogItem) {
      if (catalogItem.published === false) {
        return res.status(404).json({
          error: "This Artist Content Studio product is not published or unavailable.",
          code: "EVERGREEN_PRODUCT_UNAVAILABLE",
        });
      }
      const ent = db.getWorkspaceEntitlements(req.params.workspaceId, true);
      const access = evaluateEvergreenProductAccess({
        product: catalogItem,
        evergreenAccess: db.getWorkspaceEvergreenAccess(req.params.workspaceId),
        effectiveTier: ent?.effectiveTier || "free",
      });
      if (!access.adminApproved) {
        return res.status(403).json({
          error: access.accessReason,
          code: "EVERGREEN_APPROVAL_REQUIRED",
        });
      }
      if (!access.planEligible) {
        return res.status(403).json({
          error: access.accessReason,
          code: "MEMBERSHIP_UPGRADE_REQUIRED",
          requiredTier: catalogItem.tierAccess,
        });
      }
    }
  }
  let resolvedStudioReleaseAssetKey = releaseAssetKey;
  if (releaseId) {
    if (wsForStudioReq && wsForStudioReq.identityType !== "artist") {
      return res.status(403).json({ error: "Release-linked studio requests are restricted to Artist workspaces" });
    }
    const release = db.getReleases(req.params.workspaceId).find((r) => r.id === releaseId);
    if (!release) {
      return res.status(404).json({ error: "Release not found in this workspace" });
    }
    resolvedStudioReleaseAssetKey =
      releaseAssetKey || extractReleaseAssetKeyFromInput({ serviceId, serviceName });
    const gateCheck = canRequestReleaseAsset(
      release,
      { serviceId, serviceName, releaseAssetKey: resolvedStudioReleaseAssetKey },
      db.getCreativeRequests(req.params.workspaceId),
      db.getProductionJobs(req.params.workspaceId),
      db.getAssets(req.params.workspaceId)
    );
    if (!gateCheck.allowed) {
      const errCheck = gateCheck as { allowed: false; code: string; reason: string };
      return res.status(409).json({ error: errCheck.reason, code: errCheck.code });
    }
  }
  let validatedStudioSourceAudioId: string | undefined;
  if (typeof sourceAudioAssetId === "string" && sourceAudioAssetId.trim()) {
    if (wsForStudioReq && wsForStudioReq.identityType !== "artist") {
      return res.status(403).json({ error: "Source audio attachment is restricted to Artist workspaces" });
    }
    const audioAsset = db.getInternalAssetById(sourceAudioAssetId.trim(), req.params.workspaceId);
    if (!audioAsset || audioAsset.archived || audioAsset.category !== "audio") {
      return res.status(400).json({ error: "Referenced sourceAudioAssetId is not an active audio asset in this workspace" });
    }
    validatedStudioSourceAudioId = audioAsset.id;
  }
  if (momentId || productId || brandOpportunityKey) {
    if (wsForStudioReq && wsForStudioReq.identityType !== "brand") {
      return res.status(403).json({ error: "Brand moment or opportunity studio requests are restricted to Brand workspaces" });
    }
    if (momentId) {
      const linkedMoment = db.getMilestones(req.params.workspaceId).find((m) => m.id === momentId && !m.releaseId);
      if (!linkedMoment) {
        return res.status(404).json({ error: "Business Moment not found in this workspace" });
      }
      if (linkedMoment.status === "cancelled") {
        return res.status(409).json({
          error: "Cannot commission new creative work for a cancelled Business Moment.",
          code: "CANCELLED_MOMENT_COMMISSION_BLOCKED",
        });
      }
    }
    if (productId && !db.getProductById(String(productId), req.params.workspaceId)) {
      return res.status(404).json({ error: "Product or service not found in this workspace" });
    }
  }
  if (Array.isArray(brief?.referenceLinks)) {
    for (const refLink of brief.referenceLinks) {
      if (refLink && !isSafeAssetUrl(refLink)) {
        return res.status(400).json({ error: "Invalid reference link URL in studio brief" });
      }
    }
  }

  const entitlements = db.getWorkspaceEntitlements(req.params.workspaceId, true);
  if (entitlements) {
    const usage = db.getWorkspaceUsageMetrics(req.params.workspaceId);
    if (usage.requestsUsedThisCycle >= entitlements.limits.productionRequests) {
      return res.status(429).json({
        error: `Monthly studio brief allowance reached (${usage.requestsUsedThisCycle}/${entitlements.limits.productionRequests}) on your current plan. Upgrade to Pro for expanded capacity.`,
        code: "PRODUCTION_REQUEST_QUOTA_EXCEEDED",
      });
    }
  }

  let studioBrief = brief && typeof brief === "object" ? { ...brief } : {};
  if (wsForStudioReq?.identityType === "artist") {
    const artistDna = db.getArtistDNA(req.params.workspaceId);
    const vi = getApprovedCreativeIdentity(artistDna);
    const isStudioArtworkOrCampaign =
      String(serviceId || "").toLowerCase().includes("cover") ||
      String(serviceId || "").toLowerCase().includes("artwork") ||
      String(serviceId || "").toLowerCase().includes("campaign");
    if (vi && typeof vi === "object" && (isStudioEvergreen || !releaseId || isStudioArtworkOrCampaign)) {
      studioBrief = {
        ...studioBrief,
        visualIdentityApplied: {
          versionId: vi.id,
          versionNumber: vi.versionNumber || 1,
          directionName: vi.directionName,
          status: vi.status,
          visualMood: vi.visualMood,
          colorPalette: vi.colorPalette,
          typographyDirection: vi.typographyDirection,
          imageryRules: vi.imageryRules,
          photographyTreatment: vi.photographyTreatment,
          graphicElements: vi.graphicElements,
          consistencyRules: vi.consistencyRules,
          avoidRules: vi.avoidRules,
        },
      };
    }
  }

  const newRequest = db.createStudioRequest(req.params.workspaceId, {
    userId: req.user!.id,
    serviceId,
    serviceName,
    title,
    origin: origin || "direct",
    releaseId,
    releaseTitle,
    ...(validatedStudioSourceAudioId ? { sourceAudioAssetId: validatedStudioSourceAudioId } as any : {}),
    campaignId,
    campaignTitle,
    brief: studioBrief,
    status: "REQUEST",
  });

  // Server-authoritative catalog pricing (never allow client targetBudget to set quote price)
  const estimatedPrice =
    serviceId === "brand_identity" ? 450 :
    serviceId === "cover_design" ? 280 :
    serviceId === "web_ui_ux" ? 650 :
    serviceId === "motion_animation" ? 380 :
    serviceId === "social_media" ? 220 : 300;

  const quote = db.createStudioQuote(req.params.workspaceId, {
    requestId: newRequest.id,
    serviceName: `${serviceName} Production Suite`,
    scopeSummary: `Full end-to-end creative production for "${title}". Includes initial concept exploration, hi-res master rendering, and full commercial copyright transfer.`,
    deliverables: brief.requiredDeliverables && brief.requiredDeliverables.length > 0 
      ? brief.requiredDeliverables 
      : ["Master Hi-Res Asset Package", "Social Format Cuts", "Source Files & Commercial License"],
    price: estimatedPrice,
    currency: brief.currency || "USD",
    timeline: serviceId === "cover_design" ? "48-72 Hours" : "3-5 Business Days",
    revisionAllowance: 3,
    notes: "Keedohub Studio Lead Producer assigned. 100% satisfaction guarantee with structured revision cycles.",
    expirationDate: new Date(Date.now() + 14 * 86400000).toISOString().split("T")[0],
    status: "SENT",
  });

  db.logActivity(
    req.params.workspaceId,
    req.user!.id,
    req.user!.email,
    "CREATE_STUDIO_REQUEST",
    "studio_request",
    newRequest.id,
    `Submitted Studio request for '${title}' (${serviceName})`
  );

  db.emitOperationalNotification(req.params.workspaceId, {
    eventType: "lifecycleUpdates",
    fingerprint: `studio_req:${newRequest.id}`,
    title: "Studio Request & Quote Ready",
    message: `Your request for '${title}' has been received and Quote #${quote.id.substring(0, 8)} is ready for review.`,
    category: "studio",
    severity: "medium",
    type: "request",
    actionTab: "requests",
    actionLabel: "View Request",
    entityType: "studio_request",
    entityId: newRequest.id,
    entityTitle: title,
    userId: req.user!.id,
  });

  res.status(201).json({ request: newRequest, quote });
});

apiRouter.get("/workspaces/:workspaceId/studio/requests/:requestId", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  const request = db.getStudioRequestById(req.params.requestId);
  if (!request || request.workspaceId !== req.params.workspaceId) {
    return res.status(404).json({ error: "Studio request not found" });
  }
  res.json({ request });
});

apiRouter.put("/workspaces/:workspaceId/studio/requests/:requestId", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  if (!canEditWorkspaceContent(req.user!, req.params.workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Insufficient permissions to update studio requests" });
  }
  const existingReq = db.getStudioRequestById(req.params.requestId);
  if (!existingReq || existingReq.workspaceId !== req.params.workspaceId) {
    return res.status(404).json({ error: "Studio request not found" });
  }
  if (Array.isArray(req.body?.brief?.referenceLinks)) {
    for (const refLink of req.body.brief.referenceLinks) {
      if (refLink && !isSafeAssetUrl(refLink)) {
        return res.status(400).json({ error: "Invalid reference link URL in studio brief" });
      }
    }
  }
  const targetReleaseId = req.body && "releaseId" in req.body ? req.body.releaseId : existingReq.releaseId;
  if (targetReleaseId) {
    const ws = db.getWorkspaceById(req.params.workspaceId);
    if (ws && ws.identityType !== "artist") {
      return res.status(403).json({ error: "Release-linked studio requests are restricted to Artist workspaces" });
    }
    const release = db.getReleases(req.params.workspaceId).find((r) => r.id === targetReleaseId);
    if (!release) {
      return res.status(404).json({ error: "Release not found in this workspace" });
    }
    if (req.body && "releaseId" in req.body && req.body.releaseId !== existingReq.releaseId) {
      const gateCheck = canRequestReleaseAsset(
        release,
        {
          serviceId: existingReq.serviceId,
          serviceName: existingReq.serviceName,
          releaseAssetKey: extractReleaseAssetKeyFromInput({
            serviceId: existingReq.serviceId,
            serviceName: existingReq.serviceName,
          }),
        },
        db.getCreativeRequests(req.params.workspaceId),
        db.getProductionJobs(req.params.workspaceId),
        db.getAssets(req.params.workspaceId)
      );
      if (!gateCheck.allowed) {
        const errCheck = gateCheck as { allowed: false; code: string; reason: string };
        return res.status(409).json({ error: errCheck.reason, code: errCheck.code });
      }
    }
  }

  try {
    const allowedPatch: Record<string, unknown> = {};
    for (const k of ["title", "brief", "releaseId", "releaseTitle", "campaignId", "campaignTitle"]) {
      if (req.body && k in req.body) allowedPatch[k] = req.body[k];
    }
    const updated = db.updateStudioRequest(req.params.workspaceId, req.params.requestId, allowedPatch);
    res.json({ request: updated });
  } catch (err: any) {
    res.status(404).json({ error: err.message || "Failed to update request" });
  }
});

apiRouter.delete("/workspaces/:workspaceId/studio/requests/:requestId", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  if (!canDeleteWorkspaceContent(req.user!, req.params.workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Insufficient permissions to delete studio requests" });
  }
  const deleted = db.deleteStudioRequest(req.params.workspaceId, req.params.requestId);
  if (!deleted) return res.status(404).json({ error: "Request not found" });
  res.json({ success: true });
});

// 2. Studio Quotes
apiRouter.get("/workspaces/:workspaceId/studio/quotes", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  const requestId = typeof req.query.requestId === "string" ? req.query.requestId : undefined;
  const quotes = db.getStudioQuotes(req.params.workspaceId, requestId);
  res.json({ quotes });
});

apiRouter.post("/workspaces/:workspaceId/studio/quotes", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  if (!isFullSystemAdmin(req.user!.systemRole)) {
    return res.status(403).json({ error: "Forbidden: Only authorized studio administrators can issue custom studio quotes" });
  }
  const quote = db.createStudioQuote(req.params.workspaceId, req.body);
  res.status(201).json({ quote });
});

apiRouter.post("/workspaces/:workspaceId/studio/quotes/:quoteId/status", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  if (!canManageWorkspace(req.user!, req.params.workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Only workspace owners or admins can approve or modify studio quotes" });
  }
  const { status, declinedReason, clarificationNotes } = req.body || {};
  if (!status) return res.status(400).json({ error: "Status is required" });

  const preQuote = db.getStudioQuoteById(req.params.quoteId);
  const preReq = preQuote ? db.getStudioRequestById(preQuote.requestId) : undefined;
  const preAssetKey = preReq
    ? extractReleaseAssetKeyFromInput({ serviceId: preReq.serviceId, serviceName: preReq.serviceName })
    : undefined;

  if (status === "APPROVED" && preReq?.releaseId) {
    const ws = db.getWorkspaceById(req.params.workspaceId);
    if (ws && ws.identityType !== "artist") {
      return res.status(403).json({ error: "Release-linked quotes are restricted to Artist workspaces" });
    }
    const rel = db.getReleases(req.params.workspaceId).find((r) => r.id === preReq.releaseId);
    if (!rel) {
      return res.status(404).json({ error: "Linked release not found" });
    }
    const gateCheck = canRequestReleaseAsset(
      rel,
      { serviceId: preReq.serviceId, serviceName: preReq.serviceName, releaseAssetKey: preAssetKey },
      db.getCreativeRequests(req.params.workspaceId),
      db.getProductionJobs(req.params.workspaceId),
      db.getAssets(req.params.workspaceId)
    );
    if (!gateCheck.allowed) {
      const errCheck = gateCheck as { allowed: false; code: string; reason: string };
      return res.status(409).json({ error: errCheck.reason, code: errCheck.code });
    }
  }

  try {
    const result = db.updateStudioQuoteStatus(req.params.workspaceId, req.params.quoteId, status, {
      approvedBy: req.user!.fullName || req.user!.email,
      declinedReason,
      clarificationNotes,
    });

    if (status === "APPROVED") {
      // Pair approved studio quote cleanly into canonical Creative Request + Production Job pipeline
      const existingReq = db.getCreativeRequests(req.params.workspaceId).find((r: any) => r.studioQuoteId === req.params.quoteId);
      if (!existingReq) {
        const ws = db.getWorkspaceById(req.params.workspaceId);
        const sReq = db.getStudioRequestById(result.quote.requestId);
        db.createCreativeRequest(req.params.workspaceId, {
          userId: req.user!.id,
          projectId: result.project?.id,
          releaseId: sReq?.releaseId,
          releaseAssetKey: sReq?.releaseId ? extractReleaseAssetKeyFromInput({ serviceId: sReq.serviceId, serviceName: sReq.serviceName }) : undefined,
          ...((sReq as any)?.sourceAudioAssetId ? { sourceAudioAssetId: (sReq as any).sourceAudioAssetId } : {}),
          serviceId: sReq?.serviceId || "custom-studio-request",
          serviceName: result.quote.serviceName,
          budget: result.quote.price,
          currency: result.quote.currency || "USD",
          deadline: result.quote.timeline || "Flexible",
          briefDetails: result.quote.scopeSummary,
          status: "in-production",
          title: result.project?.title || result.quote.serviceName,
          requestType: sReq?.serviceName || "studio",
          lifecycleStatus: "IN_PRODUCTION",
          membershipEntitlement: resolveServerWorkspacePlan(
            ws,
            db.getWorkspaceEntitlements(req.params.workspaceId, true)?.effectiveTier
          ),
          priority: "high",
          studioQuoteId: result.quote.id,
        } as any);
      }

      db.logActivity(
        req.params.workspaceId,
        req.user!.id,
        req.user!.email,
        "APPROVE_STUDIO_QUOTE",
        "studio_quote",
        req.params.quoteId,
        `Approved quote for '${result.quote.serviceName}' ($${result.quote.price})`
      );

      db.emitOperationalNotification(req.params.workspaceId, {
        eventType: "lifecycleUpdates",
        fingerprint: `studio_quote_approved:${req.params.quoteId}`,
        title: "Studio Project Activated",
        message: `Quote approved! '${result.project?.title || result.quote.serviceName}' is now active in Studio production.`,
        category: "studio",
        severity: "low",
        type: "success",
        actionTab: "requests",
        actionLabel: "Open Requests",
        entityType: "studio_quote",
        entityId: req.params.quoteId,
        entityTitle: result.project?.title || result.quote.serviceName,
        userId: req.user!.id,
      });
    } else if (status === "DECLINED") {
      db.logActivity(
        req.params.workspaceId,
        req.user!.id,
        req.user!.email,
        "DECLINE_STUDIO_QUOTE",
        "studio_quote",
        req.params.quoteId,
        `Declined quote #${req.params.quoteId}`
      );
    }

    res.json(result);
  } catch (err: any) {
    res.status(400).json({ error: err.message || "Failed to update quote status" });
  }
});

// 3. Studio Projects
apiRouter.get("/workspaces/:workspaceId/studio/projects", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  const projects = db.getStudioProjects(req.params.workspaceId);
  res.json({ projects });
});

apiRouter.get("/workspaces/:workspaceId/studio/projects/:projectId", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  const project = db.getStudioProjectById(req.params.projectId);
  if (!project || project.workspaceId !== req.params.workspaceId) {
    return res.status(404).json({ error: "Studio project not found" });
  }
  res.json({ project });
});

apiRouter.put("/workspaces/:workspaceId/studio/projects/:projectId", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  if (!canManageWorkspace(req.user!, req.params.workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Only workspace owners or admins can update studio projects" });
  }
  try {
    const updated = db.updateStudioProject(req.params.workspaceId, req.params.projectId, req.body);
    res.json({ project: updated });
  } catch (err: any) {
    res.status(404).json({ error: err.message || "Failed to update project" });
  }
});

// 4. Studio Deliverables
apiRouter.get("/workspaces/:workspaceId/studio/deliverables", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  const projectId = typeof req.query.projectId === "string" ? req.query.projectId : undefined;
  const deliverables = db.getStudioDeliverables(req.params.workspaceId, projectId);
  res.json({ deliverables });
});

apiRouter.post("/workspaces/:workspaceId/studio/deliverables", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  if (!canManageWorkspace(req.user!, req.params.workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Insufficient permissions to create studio deliverables" });
  }
  const { projectId, name, description, format, version, dueDate, previewUrl, assetUrl } = req.body || {};
  if (!projectId || !name) return res.status(400).json({ error: "projectId and name are required" });
  const studioProjCheck = validateWorkspaceEntityReferences(req.params.workspaceId, { studioProjectId: String(projectId) });
  if (!studioProjCheck.ok) {
    return res.status(studioProjCheck.status).json({ error: studioProjCheck.error });
  }
  const previewCheck = validateAssetUrlField(previewUrl, "previewUrl");
  if (!previewCheck.ok) return res.status(400).json({ error: previewCheck.error });
  const assetCheck = validateAssetUrlField(assetUrl, "assetUrl");
  if (!assetCheck.ok) return res.status(400).json({ error: assetCheck.error });

  const deliverable = db.createStudioDeliverable(req.params.workspaceId, projectId, {
    name,
    description: description || "",
    format: format || "Master Asset",
    version: version || "V1",
    status: "ready_for_review",
    dueDate: dueDate || new Date().toISOString().split("T")[0],
    previewUrl: previewCheck.value,
    assetUrl: assetCheck.value,
    approvalStatus: "pending",
  });

  res.status(201).json({ deliverable });
});

apiRouter.put("/workspaces/:workspaceId/studio/deliverables/:deliverableId", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  if (!canManageWorkspace(req.user!, req.params.workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Insufficient permissions to update studio deliverables" });
  }
  const previewCheck = validateAssetUrlField(req.body?.previewUrl, "previewUrl");
  if (!previewCheck.ok) return res.status(400).json({ error: previewCheck.error });
  const assetCheck = validateAssetUrlField(req.body?.assetUrl, "assetUrl");
  if (!assetCheck.ok) return res.status(400).json({ error: assetCheck.error });
  try {
    const updated = db.updateStudioDeliverable(req.params.workspaceId, req.params.deliverableId, req.body);
    res.json({ deliverable: updated });
  } catch (err: any) {
    res.status(404).json({ error: err.message || "Failed to update deliverable" });
  }
});

// Sync approved Studio deliverable directly to Workspace Asset Vault
apiRouter.post("/workspaces/:workspaceId/studio/deliverables/:deliverableId/sync-to-vault", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  if (!canManageWorkspace(req.user!, req.params.workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Insufficient permissions to sync deliverables to Asset Vault" });
  }
  const deliverables = db.getStudioDeliverables(req.params.workspaceId);
  const del = deliverables.find((d) => d.id === req.params.deliverableId);
  if (!del) return res.status(404).json({ error: "Deliverable not found" });

  if (del.status !== "approved" && del.approvalStatus !== "approved" && del.status !== "delivered") {
    return res.status(409).json({ error: "Deliverable must be approved before syncing to the Asset Vault" });
  }

  const resolvedUrl = del.assetUrl || del.previewUrl;
  if (!resolvedUrl || !isSafeAssetUrl(resolvedUrl)) {
    return res.status(400).json({ error: "Deliverable must have a valid, safe assetUrl or previewUrl before archiving to Asset Vault" });
  }

  // Map category
  const category: AssetCategory = del.name.toLowerCase().includes("cover") || del.name.toLowerCase().includes("artwork")
    ? "cover"
    : del.name.toLowerCase().includes("logo") || del.name.toLowerCase().includes("brand")
    ? "brand"
    : del.name.toLowerCase().includes("video") || del.name.toLowerCase().includes("motion")
    ? "video"
    : "image";

  const asset = db.createAsset(req.params.workspaceId, {
    name: del.name,
    category,
    url: resolvedUrl,
    size: del.fileSize || 3500000,
    mimeType: del.format?.toLowerCase().includes("mp4") ? "video/mp4" : "image/png",
    dimensions: "3000x3000px",
    tags: ["studio-delivered", "approved", category],
    metadata: {
      projectId: del.projectId,
      deliverableId: del.id,
      version: del.version || "V1",
      deliveredBy: "Keedohub Studio",
      approvedBy: req.user!.email,
      approvedAt: new Date().toISOString(),
    },
  });

  db.updateStudioDeliverable(req.params.workspaceId, del.id, {
    assetId: asset.id,
    approvalStatus: "approved",
    status: "delivered",
    deliveredAt: new Date().toISOString(),
  });

  db.logActivity(
    req.params.workspaceId,
    req.user!.id,
    req.user!.email,
    "SYNC_STUDIO_DELIVERABLE_TO_VAULT",
    "asset",
    asset.id,
    `Archived Studio deliverable '${del.name}' into Asset Vault`
  );

  res.json({ success: true, asset });
});

// 5. Studio Revisions
apiRouter.get("/workspaces/:workspaceId/studio/revisions", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  const projectId = typeof req.query.projectId === "string" ? req.query.projectId : undefined;
  const deliverableId = typeof req.query.deliverableId === "string" ? req.query.deliverableId : undefined;
  const revisions = db.getStudioRevisions(req.params.workspaceId, projectId, deliverableId);
  res.json({ revisions });
});

apiRouter.post("/workspaces/:workspaceId/studio/revisions", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  if (!canRequestRevisionsInWorkspace(req.user!, req.params.workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Insufficient permissions to log studio revisions" });
  }
  const { projectId, deliverableId, deliverableName, version, reason, requestedChanges } = req.body;
  if (!projectId || !deliverableId || !requestedChanges) {
    return res.status(400).json({ error: "projectId, deliverableId, and requestedChanges are required" });
  }
  const studioRefCheck = validateWorkspaceEntityReferences(req.params.workspaceId, {
    studioProjectId: String(projectId),
    studioDeliverableId: String(deliverableId),
  });
  if (!studioRefCheck.ok) {
    return res.status(studioRefCheck.status).json({ error: studioRefCheck.error });
  }

  const revision = db.createStudioRevision(req.params.workspaceId, {
    projectId,
    deliverableId,
    deliverableName: deliverableName || "Studio Deliverable",
    userId: req.user!.id,
    version: version || "V1",
    reason: reason || "Adjustment requested",
    requestedChanges,
    status: "OPEN",
  });

  // Post automatic studio message notification
  db.createStudioMessage(req.params.workspaceId, {
    projectId,
    senderId: req.user!.id,
    senderName: req.user!.fullName || req.user!.email,
    senderRole: "client",
    content: `[Revision Logged for ${revision.deliverableName}] Reason: ${reason}. Changes requested: ${requestedChanges}`,
  });

  db.logActivity(
    req.params.workspaceId,
    req.user!.id,
    req.user!.email,
    "LOG_STUDIO_REVISION",
    "studio_revision",
    revision.id,
    `Logged revision for '${revision.deliverableName}'`
  );

  res.status(201).json({ revision });
});

apiRouter.put("/workspaces/:workspaceId/studio/revisions/:revisionId/status", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  if (!canManageWorkspace(req.user!, req.params.workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Only workspace owners or admins can update revision status" });
  }
  const { status } = req.body;
  if (!status) return res.status(400).json({ error: "Status is required" });

  try {
    const updated = db.updateStudioRevisionStatus(req.params.workspaceId, req.params.revisionId, status);
    res.json({ revision: updated });
  } catch (err: any) {
    res.status(404).json({ error: err.message || "Failed to update revision" });
  }
});

// 6. Studio Messages
apiRouter.get("/workspaces/:workspaceId/studio/messages", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  const projectId = typeof req.query.projectId === "string" ? req.query.projectId : undefined;
  const requestId = typeof req.query.requestId === "string" ? req.query.requestId : undefined;
  const messages = db.getStudioMessages(req.params.workspaceId, projectId, requestId);
  res.json({ messages });
});

apiRouter.post("/workspaces/:workspaceId/studio/messages", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  if (!canCommentInWorkspace(req.user!, req.params.workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Insufficient permissions to send studio messages" });
  }
  const { projectId, requestId, content, attachments } = req.body || {};
  const msgCheck = validateBoundedString(content, "content", { required: true, maxLength: 5000 });
  if (!msgCheck.ok) return res.status(400).json({ error: "Message content is required" });
  if (Array.isArray(attachments)) {
    for (const att of attachments) {
      if (att?.url && !isSafeAssetUrl(att.url)) {
        return res.status(400).json({ error: "Attachment URL must be a valid safe asset URL" });
      }
    }
  }

  const msg = db.createStudioMessage(req.params.workspaceId, {
    projectId,
    requestId,
    senderId: req.user!.id,
    senderName: req.user!.fullName || req.user!.email,
    senderRole: "client",
    content: msgCheck.value,
    attachments,
  });

  res.status(201).json({ message: msg });
});

// 7. AI-Assisted Brief Optimizer & Clarification Engine
apiRouter.post("/workspaces/:workspaceId/studio/ai-brief-assist", requireAuth, requireWorkspaceAccess, aiRateLimit, async (req: AuthenticatedRequest, res: Response) => {
  const { serviceCategory, draftBrief } = req.body || {};
  const catCheck = validateBoundedString(serviceCategory, "serviceCategory", { maxLength: 100 });
  if (!catCheck.ok) {
    return res.status(400).json({ error: catCheck.error });
  }
  if (draftBrief !== undefined && draftBrief !== null) {
    if (typeof draftBrief !== "object" || Array.isArray(draftBrief)) {
      return res.status(400).json({ error: "draftBrief must be an object" });
    }
    if (JSON.stringify(draftBrief).length > 12_000) {
      return res.status(400).json({ error: "draftBrief exceeds maximum payload size" });
    }
  }
  const memory = db.getCreativeMemory(req.params.workspaceId);
  const wsBrief = db.getWorkspaceById(req.params.workspaceId);
  const brandCore = wsBrief?.identityType === "brand" ? db.getBrandCore(req.params.workspaceId) : undefined;

  try {
    let aiResponse = {
      refinedConcept: draftBrief?.concept || "High-impact creative execution tailored to your audience.",
      suggestedVisualDirection: draftBrief?.visualDirection || (memory?.visualRules?.join(", ") || "High-contrast dark modern aesthetic with bold accent highlights."),
      suggestedDeliverables: draftBrief?.requiredDeliverables || [
        "Master High-Res Package (300 DPI)",
        "Digital Social Formats (Feed, Story)",
        "Raw Working Files (PSD / Figma)"
      ],
      missingElements: [] as string[],
      clarifyingQuestions: [
        "What is the primary mood or emotion your audience should feel within the first 2 seconds?",
        "Are there any specific color codes or typography constraints we must strictly follow?",
        "Do you require custom 3D motion assets alongside the static deliverable?"
      ],
      estimatedDays: serviceCategory === "cover_design" ? "2-3 days" : "4-6 days",
      confidenceScore: 94,
    };

    const directionAssist = req.body?.workspaceId
      ? evaluateBriefDirection(req.body.workspaceId, {
          title: typeof draftBrief?.title === "string" ? draftBrief.title : catCheck.value,
          briefText: typeof draftBrief?.concept === "string" ? draftBrief.concept : JSON.stringify(draftBrief || {}).slice(0, 1500),
          serviceType: catCheck.value,
        })
      : undefined;

    if (directionAssist) {
      aiResponse.suggestedVisualDirection = `${directionAssist.composition.recommended.family.name}: ${directionAssist.composition.recommended.rationale.join(" ")}`;
      if (directionAssist.antiRepetition.detectedPatterns.length > 0) {
        aiResponse.clarifyingQuestions = [
          ...directionAssist.antiRepetition.explanations.slice(0, 2),
          ...aiResponse.clarifyingQuestions.slice(0, 1),
        ];
      }
    }

    if (getGeminiClient()) {
      const prompt = `You are the Executive Creative Director of Keedohub Studio, assisting a creator with their professional creative brief.
Workspace Identity:
- Name: ${brandCore?.brandName || "Creative Workspace"}
- Narrative: ${memory?.coreNarrative || "Modern Cultural Artistry"}
- Tone: ${memory?.toneTraits?.join(", ") || "Bold, Magnetic"}
- Service Category: ${catCheck.value}
${directionAssist ? `- Recommended Composition Family: ${directionAssist.composition.recommended.family.name} (${directionAssist.composition.recommended.family.summary})
- Anti-Repetition Status: ${directionAssist.antiRepetition.explanations[0] || "Clear"}` : ""}
- Current Brief Details: ${JSON.stringify(draftBrief || {}).slice(0, 4000)}

Analyze the brief and output strict JSON with:
{
  "refinedConcept": "string (clear, inspiring 2-sentence creative angle)",
  "suggestedVisualDirection": "string (concrete lighting, palette, framing guidance)",
  "suggestedDeliverables": ["string", "string", "string"],
  "missingElements": ["string (e.g. Dimensions not specified, Reference links missing)"],
  "clarifyingQuestions": ["string", "string", "string"],
  "estimatedDays": "string"
}`;

      const response = await generateGeminiContent({
        taskId: "legacy_studio_brief_assist",
        workspaceId: typeof req.body?.workspaceId === "string" ? req.body.workspaceId : undefined,
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        config: {
          responseMimeType: "application/json",
          temperature: 0.2,
        },
      });

      const parsed = JSON.parse(response.text || "{}");
      aiResponse = {
        refinedConcept: parsed.refinedConcept || aiResponse.refinedConcept,
        suggestedVisualDirection: parsed.suggestedVisualDirection || aiResponse.suggestedVisualDirection,
        suggestedDeliverables: parsed.suggestedDeliverables || aiResponse.suggestedDeliverables,
        missingElements: parsed.missingElements || [],
        clarifyingQuestions: parsed.clarifyingQuestions || aiResponse.clarifyingQuestions,
        estimatedDays: parsed.estimatedDays || aiResponse.estimatedDays,
        confidenceScore: 98,
      };
    }

    res.json({ assist: { ...aiResponse, direction: directionAssist } });
  } catch (err: any) {
    console.error("[Studio AI Brief Assist Error]", err?.name || "AIError");
    res.json({
      assist: {
        refinedConcept: draftBrief?.concept || "High-impact creative production aligned with your workspace identity.",
        suggestedVisualDirection: "Clean high-contrast aesthetic with sharp typography and signature color highlights.",
        suggestedDeliverables: ["Master Deliverable (PNG/WAV/MP4)", "Social Format Exports", "Commercial License"],
        missingElements: [],
        clarifyingQuestions: [
          "What is the priority launch date for this asset?",
          "Would you like an animated 9:16 vertical companion cut included?",
          "Are there specific competitor or visual references you want our lead designer to inspect?"
        ],
        estimatedDays: "3-5 business days",
        confidenceScore: 90,
      }
    });
  }
});

// --- Contextual Creative Brain (AI + Workspace Memory Engine & Real Tools) ---
apiRouter.post("/ai/creative-brain", requireAuth, requireWorkspaceAccess, aiRateLimit, async (req: AuthenticatedRequest, res: Response) => {
  const { workspaceId, message, conversationHistory, pinnedContext, directActionRequest } = req.body || {};
  if (!message && !directActionRequest) {
    return res.status(400).json({ error: "Message prompt or directActionRequest is required" });
  }

  const msgCheck = validateBoundedString(message, "message", { maxLength: 8000 });
  if (!msgCheck.ok) {
    return res.status(400).json({ error: msgCheck.error });
  }
  const historyCheck = validateConversationHistory(conversationHistory);
  if (!historyCheck.ok) {
    return res.status(400).json({ error: historyCheck.error });
  }
  const pinnedCheck = validatePinnedContext(pinnedContext);
  if (!pinnedCheck.ok) {
    return res.status(400).json({ error: pinnedCheck.error });
  }
  const actionCheck = validateDirectActionRequest(directActionRequest);
  if (!actionCheck.ok) {
    return res.status(400).json({ error: actionCheck.error });
  }
  if (actionCheck.value && !canEditWorkspaceContent(req.user!, workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Insufficient permissions to execute Creative Brain workspace actions" });
  }

  const userId = req.user!.id;
  const userEmail = req.user!.email;

  try {
    const result = await CreativeBrainService.processRequest({
      workspaceId,
      userId,
      userEmail,
      canEdit: canEditWorkspaceContent(req.user!, workspaceId),
      message: msgCheck.value,
      conversationHistory: historyCheck.value,
      pinnedContext: pinnedCheck.value as any,
      directActionRequest: actionCheck.value,
    });

    res.json(result);
  } catch (err: any) {
    if (err?.statusCode === 409 || err?.code === "COVER_APPROVAL_REQUIRED" || err?.code === "RELEASE_CANCELLED") {
      return res.status(409).json({ error: err.message, code: err.code, coverMilestone: err.coverMilestone });
    }
    if (err?.statusCode === 400 || err?.statusCode === 403 || err?.statusCode === 404) {
      return res.status(err.statusCode).json({ error: err.message });
    }
    console.error("[CreativeBrain Route Error]", err?.name || "BrainError");
    res.status(500).json({ error: "Failed to process Creative Brain request" });
  }
});

// Direct Tool Action Execution from Creative Brain
apiRouter.post("/ai/creative-brain/action", requireAuth, requireWorkspaceAccess, aiRateLimit, async (req: AuthenticatedRequest, res: Response) => {
  const { workspaceId, toolName, args } = req.body || {};
  if (!canEditWorkspaceContent(req.user!, workspaceId)) {
    return res.status(403).json({ error: "Forbidden: Insufficient permissions to execute Creative Brain actions" });
  }
  const toolCheck = validateBoundedString(toolName, "toolName", { required: true, maxLength: 100 });
  if (!toolCheck.ok) {
    return res.status(400).json({ error: toolCheck.error });
  }
  if (!ALLOWED_CREATIVE_BRAIN_TOOLS.has(toolCheck.value)) {
    return res.status(400).json({ error: "Unsupported Creative Brain toolName" });
  }
  if (args !== undefined && (typeof args !== "object" || args === null || Array.isArray(args))) {
    return res.status(400).json({ error: "args must be an object" });
  }
  if (args && JSON.stringify(args).length > 16_000) {
    return res.status(400).json({ error: "args exceeds maximum payload size" });
  }

  const userId = req.user!.id;
  const userEmail = req.user!.email;

  try {
    const receipt = executeBrainTool({
      workspaceId,
      userId,
      userEmail,
      canEdit: true,
      toolName: toolCheck.value,
      args: (args as Record<string, any>) || {},
    });

    if (
      receipt.status === "failed" &&
      (receipt.statusCode === 409 ||
        receipt.code === "COVER_APPROVAL_REQUIRED" ||
        receipt.code === "RELEASE_CANCELLED")
    ) {
      return res.status(409).json({
        error: receipt.error || "Action blocked by release milestone gating",
        code: receipt.code,
        coverMilestone: receipt.coverMilestone,
        receipt,
      });
    }
    if (receipt.status === "failed" && (receipt.statusCode === 403 || receipt.statusCode === 404 || receipt.statusCode === 400)) {
      return res.status(receipt.statusCode).json({ error: receipt.error || "Failed to execute Brain action", receipt });
    }

    res.json({ receipt });
  } catch (err: any) {
    if (err?.statusCode === 409 || err?.code === "COVER_APPROVAL_REQUIRED" || err?.code === "RELEASE_CANCELLED") {
      return res.status(409).json({ error: err.message, code: err.code, coverMilestone: err.coverMilestone });
    }
    if (err?.statusCode === 400 || err?.statusCode === 403 || err?.statusCode === 404) {
      return res.status(err.statusCode).json({ error: err.message });
    }
    console.error("[CreativeBrain Action Error]", err?.name || "BrainActionError");
    res.status(500).json({ error: "Failed to execute Brain action" });
  }
});

// Compiled Context for Creative Brain (with 7-Pillar Readiness)
apiRouter.get("/ai/creative-brain/context", requireAuth, requireWorkspaceAccess, async (req: AuthenticatedRequest, res: Response) => {
  const workspaceId = req.query.workspaceId as string;
  const contextType = req.query.contextType as any;
  const contextId = req.query.contextId as string | undefined;

  const context = compileWorkspaceContext(
    workspaceId,
    contextType ? { type: contextType, id: contextId } : undefined
  );

  res.json({ context });
});

// Phase 23: Workspace-Scoped Creative Brain Orchestration Pipeline Runs
apiRouter.post("/workspaces/:workspaceId/brain/orchestrate", requireAuth, requireWorkspaceAccess, aiRateLimit, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { title, prompt, jobId, serviceId, executionModeOverride, idempotencyKey, simulateFailureAtStage } = req.body || {};
    const titleCheck = validateBoundedString(title, "title", { required: true, minLength: 2, maxLength: 180 });
    if (!titleCheck.ok) return res.status(400).json({ error: titleCheck.error });

    if (jobId) {
      const targetJob = db.getProductionJobById(String(jobId));
      if (!targetJob || targetJob.workspaceId !== req.params.workspaceId) {
        return res.status(404).json({ error: "Target production job not found in this workspace" });
      }
    }

    const isAdmin = req.user?.systemRole === "admin" || req.user?.systemRole === "super_admin";
    const result = await startOrchestrationRun({
      workspaceId: req.params.workspaceId,
      userId: req.user!.id,
      jobId: jobId ? String(jobId) : undefined,
      serviceId: serviceId ? String(serviceId) : undefined,
      title: titleCheck.value,
      prompt: typeof prompt === "string" ? prompt : undefined,
      executionModeOverride,
      idempotencyKey: typeof idempotencyKey === "string" ? idempotencyKey : undefined,
      simulateFailureAtStage: isAdmin ? simulateFailureAtStage : undefined,
    });

    res.status(result.idempotentReplay ? 200 : 201).json({
      success: true,
      idempotentReplay: result.idempotentReplay,
      run: isAdmin ? result.run : sanitizeBrainRunForClient(result.run),
    });
  } catch (err: any) {
    res.status(400).json({ error: err.message || "Failed to run Creative Brain orchestration" });
  }
});

apiRouter.get("/workspaces/:workspaceId/brain/runs", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  const isAdmin = req.user?.systemRole === "admin" || req.user?.systemRole === "super_admin";
  const runs = db.getBrainExecutionRuns(req.params.workspaceId).map((r) => (isAdmin ? r : sanitizeBrainRunForClient(r)));
  res.json({ success: true, runs });
});

apiRouter.get("/workspaces/:workspaceId/brain/runs/:runId", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  const run = db.getBrainExecutionRunById(req.params.runId);
  if (!run || run.workspaceId !== req.params.workspaceId) {
    return res.status(404).json({ error: "Execution run not found in this workspace" });
  }
  const isAdmin = req.user?.systemRole === "admin" || req.user?.systemRole === "super_admin";
  res.json({ success: true, run: isAdmin ? run : sanitizeBrainRunForClient(run) });
});

apiRouter.post("/workspaces/:workspaceId/brain/runs/:runId/retry", requireAuth, requireWorkspaceAccess, async (req: AuthenticatedRequest, res: Response) => {
  const existing = db.getBrainExecutionRunById(req.params.runId);
  if (!existing || existing.workspaceId !== req.params.workspaceId) {
    return res.status(404).json({ error: "Execution run not found in this workspace" });
  }
  const isAdmin = req.user?.systemRole === "admin" || req.user?.systemRole === "super_admin";
  try {
    const run = await retryOrchestrationRun(existing.id);
    res.json({ success: true, run: isAdmin ? run : sanitizeBrainRunForClient(run) });
  } catch (err: any) {
    res.status(409).json({ error: err.message || "Failed to retry execution run" });
  }
});

apiRouter.post("/workspaces/:workspaceId/brain/runs/:runId/cancel", requireAuth, requireWorkspaceAccess, (req: AuthenticatedRequest, res: Response) => {
  const existing = db.getBrainExecutionRunById(req.params.runId);
  if (!existing || existing.workspaceId !== req.params.workspaceId) {
    return res.status(404).json({ error: "Execution run not found in this workspace" });
  }
  const isAdmin = req.user?.systemRole === "admin" || req.user?.systemRole === "super_admin";
  try {
    const run = cancelOrchestrationRun(
      existing.id,
      { id: req.user!.id, name: req.user!.fullName || req.user!.email || "Workspace Member" },
      typeof req.body?.reason === "string" ? req.body.reason.trim() : undefined
    );
    res.json({ success: true, run: isAdmin ? run : sanitizeBrainRunForClient(run) });
  } catch (err: any) {
    res.status(409).json({ error: err.message || "Failed to cancel execution run" });
  }
});

// Strategic Recommendations Feed
apiRouter.get("/ai/creative-brain/recommendations", requireAuth, requireWorkspaceAccess, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const workspaceId = req.query.workspaceId as string;
    const context = compileWorkspaceContext(workspaceId);
    if (!context) {
      return res.status(404).json({ error: "Workspace not found" });
    }

    const recommendations: any[] = [];

    // Release blockers (7 Pillars)
    (context.releases || []).forEach((rel) => {
      (rel.readiness?.missingItems || []).forEach((item) => {
        recommendations.push({
          id: `rec_rel_${rel.id}_${item.id}`,
          title: `${rel.title}: ${item.label}`,
          category: 'Release Blocker',
          priority: item.priority || 'high',
          whatIsMissing: item.label,
          whyItMatters: item.reason || 'Required for standard release readiness',
          recommendedAction: `Resolve in ${item.actionLabel || 'Studio'} before drop day`,
          actionTab: item.actionTab || 'command-center',
          actionLabel: item.actionLabel || 'Open Tool',
          executableTool: item.id === 'req_artwork' ? { toolName: 'create_task', args: { text: `Render 3000x3000px Cover for ${rel.title}`, category: 'Artwork', priority: 'high' } } : undefined,
        });
      });
    });

    // Campaign blockers (7 Pillars)
    (context.campaigns || []).forEach((cmp) => {
      (cmp.readiness?.missingItems || []).forEach((item) => {
        recommendations.push({
          id: `rec_cmp_${cmp.id}_${item.id}`,
          title: `${cmp.title}: ${item.label}`,
          category: 'Campaign Blocker',
          priority: item.priority || 'high',
          whatIsMissing: item.label,
          whyItMatters: item.reason || 'Required for campaign readiness',
          recommendedAction: `Navigate to ${item.actionLabel || 'Brand OS'} to complete setup`,
          actionTab: item.actionTab || 'brand-os',
          actionLabel: item.actionLabel || 'Open Tool',
          executableTool: item.id === 'req_hero_assets' ? { toolName: 'create_task', args: { text: `Select Vault Hero Visual for ${cmp.title}`, category: 'Hero Visual', priority: 'high' } } : undefined,
        });
      });
    });

    // Urgent project tasks
    (context.urgentTasks || []).forEach((task) => {
      recommendations.push({
        id: `rec_task_${task.id}`,
        title: `Critical Task: ${task.text}`,
        category: 'Urgent Task',
        priority: 'critical',
        whatIsMissing: `Task pending in "${task.projectTitle || 'Workspace'}"`,
        whyItMatters: `High priority deliverable deadline approaching`,
        recommendedAction: `Execute task in Project Console`,
        actionTab: 'project-console',
        actionLabel: 'Open Project Console',
      });
    });

    res.json({ recommendations });
  } catch (err: any) {
    console.error("[CreativeBrain Recommendations Error]", err);
    res.status(500).json({ error: err.message || "Failed to load recommendations", recommendations: [] });
  }
});

// --- AI Brand Strategy & Positioning Architect (Strictly Brand-scoped when workspaceId provided) ---
apiRouter.post("/ai/brand-strategy", requireAuth, requireWorkspaceAccess, requireWorkspaceIdentity("brand"), aiRateLimit, async (req: AuthenticatedRequest, res: Response) => {
  const { workspaceId, prompt, focusArea, brandName, industry, brandVibe, targetAudience, primaryGoal } = req.body || {};

  const promptCheck = validateBoundedString(prompt, "prompt", { maxLength: 3000 });
  if (!promptCheck.ok) return res.status(400).json({ error: promptCheck.error });

  const focusCheck = validateBoundedString(focusArea, "focusArea", { maxLength: 300 });
  if (!focusCheck.ok) return res.status(400).json({ error: focusCheck.error });

  const brandNameCheck = validateBoundedString(brandName, "brandName", { maxLength: 200 });
  if (!brandNameCheck.ok) return res.status(400).json({ error: brandNameCheck.error });

  const industryCheck = validateBoundedString(industry, "industry", { maxLength: 200 });
  if (!industryCheck.ok) return res.status(400).json({ error: industryCheck.error });

  const vibeCheck = validateBoundedString(brandVibe, "brandVibe", { maxLength: 300 });
  if (!vibeCheck.ok) return res.status(400).json({ error: vibeCheck.error });

  const audienceCheck = validateBoundedString(targetAudience, "targetAudience", { maxLength: 500 });
  if (!audienceCheck.ok) return res.status(400).json({ error: audienceCheck.error });

  const goalCheck = validateBoundedString(primaryGoal, "primaryGoal", { maxLength: 500 });
  if (!goalCheck.ok) return res.status(400).json({ error: goalCheck.error });

  const isBrandCoreMode = Boolean(brandNameCheck.value && !promptCheck.value && !focusCheck.value);
  if (isBrandCoreMode) {
    const safeBrand = brandNameCheck.value;
    const safeIndustry = industryCheck.value || "Modern Creative & Enterprise";
    const fallbackData = {
      brandTagline: `${safeBrand} — Engineered for Visionaries`,
      brandArchetype: "The Creator & Ruler (Pioneering, Precise, Commanding)",
      voiceAndTone: {
        traits: ["Bold & Unapologetic", "Meticulously Crafted", "Modern Authority", "Action-Oriented"],
        doSay: ["Engineered for maximum cultural impact.", "Crafted with architectural precision."],
        dontSay: ["Generic buzzwords", "Cheap and easy solutions"],
      },
      colorPalette: [
        { name: "Keedohub Crimson", hex: "#9B1B1B", role: "Primary brand mark & high-energy action triggers" },
        { name: "Carbon Obsidian", hex: "#0A0A0C", role: "Dominant dark foundation and canvas" },
        { name: "Solar Amber", hex: "#F5A623", role: "Badges, verifications, and warm accent glows" },
        { name: "Crisp Pure White", hex: "#FFFFFF", role: "Primary heading typography & contrast" },
        { name: "Technical Gray", hex: "#7E7E8E", role: "Monospace metadata, borders, and subtext" },
      ],
      typographyPairing: {
        heading: "Space Grotesk (Bold, 700)",
        body: "Plus Jakarta Sans (Regular & Semi-Bold, 400-600)",
        monospace: "JetBrains Mono (Code, metadata stamps, pricing)",
      },
      marketPositioningStatement: `${safeBrand} is a standout brand ecosystem in ${safeIndustry}, delivering disciplined design architecture and reliable creative systems.`,
      launchSprint: [
        { day: "Day 1 - 3", task: "Finalize master vector monogram, primary wordmark, and tokenized styleguide." },
        { day: "Day 4 - 7", task: "Build and deploy responsive flagship presence with clear brand tokens." },
        { day: "Day 8 - 10", task: "Produce core marketing suite: social kit, motion openers, pitch deck." },
        { day: "Day 11 - 14", task: "Execute synchronized rollout and client onboarding pipeline activation." },
      ],
    };

    const ai = getGeminiClient();
    if (!ai) {
      return res.json({ source: "fallback-algorithmic", data: fallbackData });
    }

    try {
      const brandPrompt = `You are a Senior Brand Strategist and Creative Director at Keedohub Studio.
Craft a comprehensive Brand Architecture for:
- Brand Name: "${safeBrand}"
- Industry: ${safeIndustry}
- Aesthetic Vibe: ${vibeCheck.value || "Modern, Premium, Bold"}
- Target Audience: ${audienceCheck.value || "Discerning creators and modern buyers"}
- Primary Goal: ${goalCheck.value || "Market authority & customer trust"}

Return ONLY valid JSON with keys: brandTagline, brandArchetype, voiceAndTone ({traits, doSay, dontSay}), colorPalette ([{name, hex, role}]), typographyPairing ({heading, body, monospace}), marketPositioningStatement, launchSprint ([{day, task}]).`;

      const response = await generateGeminiContent({
        taskId: "legacy_brand_ai_assist",
        allowOpenAiFallback: false,
        contents: [{ role: "user", parts: [{ text: brandPrompt }] }],
        config: {
          responseMimeType: "application/json",
          temperature: 0.7,
        },
      });

      const parsed = JSON.parse(response.text || "{}");
      return res.json({ source: "gemini-ai", data: parsed });
    } catch (err: any) {
      console.warn("[AI Brand Architecture Error]", err?.name || "AIError");
      return res.json({ source: "fallback-algorithmic", data: fallbackData });
    }
  }

  if (!workspaceId) {
    return res.status(400).json({ error: "workspaceId or brandName is required" });
  }

  const workspace = db.getWorkspaceById(workspaceId);
  const brandCore = db.getBrandCore(workspaceId);
  const products = db.getProducts(workspaceId);
  const brandPlan = computeWorkspaceBrandPlan(workspaceId);
  const groundedFallback = buildGroundedBrandStrategyFallback(brandPlan, promptCheck.value || focusCheck.value || undefined);

  const ai = getGeminiClient();
  if (!ai) {
    return res.json({ strategy: groundedFallback });
  }

  try {
    const promptText = `You are the Keedohub Brand Strategy Engine. Formulate a precise, grounded brand positioning and strategy framework for:
Brand Name: ${brandPlan.brandProfile.brandName}
Industry/Niche: ${brandPlan.brandProfile.industryLabel} ${brandPlan.brandProfile.subIndustry ? `(${brandPlan.brandProfile.subIndustry})` : ""}
Market: ${brandPlan.brandProfile.geographicMarket || "Global"}
Audience: ${brandPlan.brandProfile.audience || "General"}
Existing Tagline: ${brandCore?.tagline || brandPlan.brandProfile.tagline || ""}
Products in Catalog: ${products.map(p => p.name).join(", ") || "N/A"}
Upcoming Business Moments: ${brandPlan.moments.filter(m => m.status !== "cancelled" && m.status !== "achieved").map(m => `${m.title} (${m.targetDate})`).join(", ") || "None"}
User Request / Focus: ${promptCheck.value || focusCheck.value || "General Brand Optimization"}

Provide a clean JSON response with:
{
  "tagline": "string",
  "positioningStatement": "string",
  "archetype": "string",
  "valueProposition": "string",
  "suggestedTraits": ["string", "string", "string", "string"],
  "dos": ["string", "string", "string"],
  "donts": ["string", "string", "string"],
  "actionableSteps": ["string", "string", "string"]
}`;

    const response = await generateGeminiContent({
      taskId: "legacy_brand_ai_assist",
      workspaceId,
      allowOpenAiFallback: false,
      contents: [{ role: "user", parts: [{ text: promptText }] }],
      config: {
        responseMimeType: "application/json",
      },
    });

    const parsed = JSON.parse(response.text || "{}");
    res.json({
      strategy: {
        ...groundedFallback,
        ...parsed,
        groundedFactsUsed: groundedFallback.groundedFactsUsed,
      },
    });
  } catch (err: any) {
    console.error("[AI Brand Strategy Error]", err?.name || "AIError");
    res.json({ strategy: groundedFallback });
  }
});

// --- AI Campaign Architect (Strictly Brand Workspaces) ---
apiRouter.post("/ai/campaign-builder", requireAuth, requireWorkspaceAccess, requireWorkspaceIdentity("brand"), aiRateLimit, async (req: AuthenticatedRequest, res: Response) => {
  const { workspaceId, campaignObjective, selectedProductId, targetBudget, platforms } = req.body || {};
  const objCheck = validateBoundedString(campaignObjective, "campaignObjective", { maxLength: 1000 });
  if (!objCheck.ok) return res.status(400).json({ error: objCheck.error });
  const prodCheck = validateBoundedString(selectedProductId, "selectedProductId", { maxLength: 120 });
  if (!prodCheck.ok) return res.status(400).json({ error: prodCheck.error });
  if (targetBudget !== undefined && (!Number.isFinite(Number(targetBudget)) || Number(targetBudget) < 0)) {
    return res.status(400).json({ error: "targetBudget must be a valid non-negative number" });
  }
  if (platforms !== undefined && (!Array.isArray(platforms) || platforms.length > 15)) {
    return res.status(400).json({ error: "platforms must be an array of at most 15 items" });
  }
  const workspace = db.getWorkspaceById(workspaceId);
  const brandCore = db.getBrandCore(workspaceId);
  const product = prodCheck.value ? db.getProductById(prodCheck.value, workspaceId) : undefined;
  const campaignDirection = evaluateBriefDirection(workspaceId, {
    title: product ? `${product.name} Launch Campaign` : `${workspace?.name || "Brand"} Campaign`,
    briefText: campaignObjective || product?.tagline || "",
    serviceType: product ? "product_launch" : "campaign_kit",
    productId: product?.id,
  });

  const ai = getGeminiClient();
  if (!ai) {
    return res.json({
      plan: {
        title: `${product?.name ? product.name + ' Launch Campaign' : (workspace?.name || 'Brand') + ' Q3 Growth Campaign'}`,
        objective: campaignObjective || "Establish brand authority and launch creative coverage",
        creativeDirection: {
          theme: campaignDirection.composition.recommended.family.name,
          visualGuidelines: campaignDirection.composition.recommended.family.visualGrammar.focalPoint,
          coreHook: campaignDirection.composition.recommended.rationale.join(" "),
          compositionFamilyId: campaignDirection.composition.recommended.family.id,
          antiRepetitionNote: campaignDirection.antiRepetition.explanations[0] || "Distinct direction",
        },
        sprintDays: [
          { day: "Phase 1 (Days 1-7)", task: "Seed teaser clips, deploy product landing page, verify tracking" },
          { day: "Phase 2 (Days 8-14)", task: "Launch campaign visual rollout across priority social formats" },
          { day: "Phase 3 (Days 15-21)", task: "Publish product spotlight and customer proof deliverables" },
          { day: "Phase 4 (Days 22-30)", task: "Complete campaign wrap-up and library archival" }
        ],
        milestones: [
          { id: "cm_1", title: "Hero Product Visuals & Mockups Rendered", deadline: "Day 3", completed: false, category: "creative" },
          { id: "cm_2", title: "Landing Page & Conversion Tracking Verified", deadline: "Day 6", completed: false, category: "production" },
          { id: "cm_3", title: "Short-Form Social Formats Delivered", deadline: "Day 10", completed: false, category: "content" },
          { id: "cm_4", title: "Launch Day Multi-Channel Broadcast", deadline: "Day 15", completed: false, category: "launch" }
        ],
        contentConcepts: [
          { title: "Macro Texture Breakdown", platform: "tiktok", contentType: "Product Spotlight", concept: "Close-up macro shots showcasing product material quality with crisp kinetic typography." },
          { title: "Founder Vision & Problem Statement", platform: "linkedin", contentType: "Thought Leadership", concept: "The story behind how this offering serves customers." },
          { title: "3D Feature Exploded View", platform: "instagram", contentType: "Visual Reveal", concept: "Carousel sequence showing key differentiators." }
        ]
      }
    });
  }

  try {
    const promptText = `You are the Keedohub Campaign Architect. You build comprehensive, production-ready marketing and product launch campaigns for:
Brand Name: ${brandCore?.brandName || workspace?.name}
Identity Type: ${brandCore?.identityType || workspace?.identityType}
Product to Launch: ${product ? `${product.name} ($${product.pricing.amount} - ${product.tagline})` : "General Brand Launch"}
Product Features: ${product?.keyFeatures?.join(", ") || "N/A"}
Campaign Objective: ${campaignObjective}
Recommended Composition Family: ${campaignDirection.composition.recommended.family.name} (${campaignDirection.composition.recommended.rationale.join(" ")})
Anti-Repetition Check: ${campaignDirection.antiRepetition.explanations[0] || "Distinct direction"}
Budget: $${targetBudget || 2500}
Target Platforms: ${(platforms || ["Instagram", "TikTok", "LinkedIn"]).join(", ")}
Brand Voice: ${brandCore?.voiceAndTone?.traits?.join(", ") || "Confident, Clear"}

Generate a complete, production-ready Campaign Plan JSON formatted as:
{
  "title": "string",
  "objective": "string",
  "creativeDirection": {
    "theme": "string",
    "visualGuidelines": "string",
    "coreHook": "string"
  },
  "sprintDays": [
    { "day": "Phase 1: Pre-Launch (Days 1-7)", "task": "string" },
    { "day": "Phase 2: Launch Drop (Days 8-14)", "task": "string" },
    { "day": "Phase 3: Velocity & Social Proof (Days 15-21)", "task": "string" },
    { "day": "Phase 4: Conversion & Retention (Days 22-30)", "task": "string" }
  ],
  "milestones": [
    { "id": "cm_1", "title": "string", "deadline": "Day 3", "completed": false, "category": "creative" },
    { "id": "cm_2", "title": "string", "deadline": "Day 7", "completed": false, "category": "production" },
    { "id": "cm_3", "title": "string", "deadline": "Day 12", "completed": false, "category": "content" },
    { "id": "cm_4", "title": "string", "deadline": "Day 15", "completed": false, "category": "launch" }
  ],
  "contentConcepts": [
    { "title": "string", "platform": "tiktok", "contentType": "string", "concept": "string" },
    { "title": "string", "platform": "instagram", "contentType": "string", "concept": "string" },
    { "title": "string", "platform": "linkedin", "contentType": "string", "concept": "string" }
  ]
}`;

    const response = await generateGeminiContent({
      taskId: "legacy_brand_ai_assist",
      workspaceId,
      allowOpenAiFallback: false,
      contents: [{ role: "user", parts: [{ text: promptText }] }],
      config: {
        responseMimeType: "application/json",
      },
    });

    const parsed = JSON.parse(response.text || "{}");
    res.json({ plan: parsed });
  } catch (err: any) {
    console.error("[AI Campaign Builder Error]", err);
    res.json({
      plan: {
        title: `${workspace?.name} Flagship Campaign`,
        objective: campaignObjective || "Drive conversions and elevate brand stature",
        creativeDirection: {
          theme: "High Impact Visuals",
          visualGuidelines: "Dark mode high contrast typography",
          coreHook: "Engineered for excellence."
        },
        sprintDays: [
          { day: "Days 1-7", task: "Assets & landing page deployment" },
          { day: "Days 8-14", task: "Multi-channel launch rollout" }
        ],
        milestones: [
          { id: "cm_1", title: "Assets finalized", deadline: "Day 3", completed: false, category: "creative" }
        ],
        contentConcepts: []
      }
    });
  }
});

// ==========================================
// PHASE 10: UNIFIED COMMAND CENTER & SEARCH ROUTES
// ==========================================

// Get Consolidated Command Center Data
apiRouter.get(
  "/workspaces/:workspaceId/command-center",
  requireAuth,
  requireWorkspaceAccess,
  async (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId } = req.params;
    try {
      const data = await commandCenterService.getCommandCenterData(workspaceId, req.user!.id);
      res.json({ data });
    } catch (err: any) {
      console.error("[Command Center Error]", err);
      res.status(500).json({ error: err.message || "Failed to load Command Center data" });
    }
  }
);

// Global Workspace Search
apiRouter.get(
  "/workspaces/:workspaceId/search",
  requireAuth,
  requireWorkspaceAccess,
  (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId } = req.params;
    const query = (req.query.q as string) || "";
    try {
      const results = commandCenterService.performGlobalSearch(workspaceId, query);
      res.json({ results, query });
    } catch (err: any) {
      console.error("[Global Search Error]", err);
      res.status(500).json({ error: err.message || "Search failed" });
    }
  }
);

// Get Real Workspace Activity Stream
apiRouter.get(
  "/workspaces/:workspaceId/activity-stream",
  requireAuth,
  requireWorkspaceAccess,
  (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId } = req.params;
    const limit = parseInt(req.query.limit as string) || 30;
    try {
      const activities = db.getActivityLogs(workspaceId).slice(0, limit);
      res.json({ activities });
    } catch (err: any) {
      console.error("[Activity Stream Error]", err);
      res.status(500).json({ error: err.message || "Failed to load activities" });
    }
  }
);

// ==========================================
// PHASE 11: ANALYTICS & GROWTH INTELLIGENCE ROUTES
// ==========================================

// Get Unified Analytics Summary Dashboard
apiRouter.get(
  "/workspaces/:workspaceId/analytics/summary",
  requireAuth,
  requireWorkspaceAccess,
  (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId } = req.params;
    try {
      const summary = analyticsService.getAnalyticsSummary(workspaceId);
      res.json({ summary });
    } catch (err: any) {
      console.error("[Analytics Summary Error]", err);
      res.status(500).json({ error: err.message || "Failed to load analytics summary" });
    }
  }
);

// Get Raw Performance Metrics List
apiRouter.get(
  "/workspaces/:workspaceId/analytics/metrics",
  requireAuth,
  requireWorkspaceAccess,
  (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId } = req.params;
    const filters = {
      entityType: req.query.entityType as string,
      entityId: req.query.entityId as string,
      platform: req.query.platform as string,
      source: req.query.source as string,
      format: req.query.format as string,
      startDate: req.query.startDate as string,
      endDate: req.query.endDate as string,
    };
    try {
      const metrics = db.getPerformanceMetrics(workspaceId, filters);
      res.json({ metrics });
    } catch (err: any) {
      console.error("[Get Metrics Error]", err);
      res.status(500).json({ error: err.message || "Failed to load metrics" });
    }
  }
);

// Create / Log a Performance Metric
apiRouter.post(
  "/workspaces/:workspaceId/analytics/metrics",
  requireAuth,
  requireWorkspaceAccess,
  (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId } = req.params;
    if (!canEditWorkspaceContent(req.user!, workspaceId)) {
      return res.status(403).json({ error: "Forbidden: Insufficient permissions to log analytics metrics" });
    }
    const { entityType, entityId, entityTitle, platform, format, metricDate, source, metrics, notes } = req.body;

    if (!entityTitle || !platform) {
      return res.status(400).json({ error: "Entity title and platform are required" });
    }

    try {
      const created = db.createPerformanceMetric(workspaceId, {
        entityType: entityType || "content",
        entityId: entityId || "custom_" + Date.now(),
        entityTitle,
        platform,
        format: format || "Standard",
        metricDate: metricDate || new Date().toISOString().substring(0, 10),
        source: source || "manual",
        isVerified: source === "api",
        metrics: metrics || {},
        notes,
      });

      // Log activity
      db.logActivity(
        workspaceId,
        req.user!.id,
        req.user!.email,
        "LOGGED_METRIC",
        "metric",
        created.id,
        `Recorded performance metric for "${entityTitle}" (${platform})`
      );

      res.status(201).json({ metric: created });
    } catch (err: any) {
      console.error("[Create Metric Error]", err);
      res.status(500).json({ error: err.message || "Failed to log metric" });
    }
  }
);

// Update a Performance Metric
apiRouter.put(
  "/workspaces/:workspaceId/analytics/metrics/:metricId",
  requireAuth,
  requireWorkspaceAccess,
  (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId, metricId } = req.params;
    if (!canEditWorkspaceContent(req.user!, workspaceId)) {
      return res.status(403).json({ error: "Forbidden: Insufficient permissions to update analytics metrics" });
    }
    try {
      const updated = db.updatePerformanceMetric(workspaceId, metricId, req.body);
      if (!updated) {
        return res.status(404).json({ error: "Performance metric not found" });
      }
      res.json({ metric: updated });
    } catch (err: any) {
      console.error("[Update Metric Error]", err);
      res.status(500).json({ error: err.message || "Failed to update metric" });
    }
  }
);

// Delete a Performance Metric
apiRouter.delete(
  "/workspaces/:workspaceId/analytics/metrics/:metricId",
  requireAuth,
  requireWorkspaceAccess,
  (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId, metricId } = req.params;
    if (!canDeleteWorkspaceContent(req.user!, workspaceId)) {
      return res.status(403).json({ error: "Forbidden: Insufficient permissions to delete analytics metrics" });
    }
    try {
      const deleted = db.deletePerformanceMetric(workspaceId, metricId);
      res.json({ success: deleted });
    } catch (err: any) {
      console.error("[Delete Metric Error]", err);
      res.status(500).json({ error: err.message || "Failed to delete metric" });
    }
  }
);

// Batch Import Performance Metrics (CSV / external payload)
apiRouter.post(
  "/workspaces/:workspaceId/analytics/metrics/batch",
  requireAuth,
  requireWorkspaceAccess,
  (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId } = req.params;
    if (!canEditWorkspaceContent(req.user!, workspaceId)) {
      return res.status(403).json({ error: "Forbidden: Insufficient permissions to import analytics metrics" });
    }
    const { items } = req.body;

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: "Items array is required for batch import" });
    }

    try {
      const createdList = items.map((item) =>
        db.createPerformanceMetric(workspaceId, {
          entityType: item.entityType || "content",
          entityId: item.entityId || "imported_" + crypto.randomUUID().substring(0, 8),
          entityTitle: item.entityTitle || "Imported Item",
          platform: item.platform || "other",
          format: item.format || "Standard",
          metricDate: item.metricDate || new Date().toISOString().substring(0, 10),
          source: item.source || "imported",
          isVerified: item.source === "api",
          metrics: item.metrics || {},
          notes: item.notes,
        })
      );

      // Log activity
      db.logActivity(
        workspaceId,
        req.user!.id,
        req.user!.email,
        "BATCH_IMPORT_METRICS",
        "metric",
        createdList[0]?.id || "batch",
        `Imported ${createdList.length} performance metric records into workspace`
      );

      res.status(201).json({ count: createdList.length, metrics: createdList });
    } catch (err: any) {
      console.error("[Batch Import Metrics Error]", err);
      res.status(500).json({ error: err.message || "Failed to import metrics" });
    }
  }
);

// Get Growth Insights
apiRouter.get(
  "/workspaces/:workspaceId/analytics/insights",
  requireAuth,
  requireWorkspaceAccess,
  (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId } = req.params;
    const filters = {
      category: req.query.category as string,
      confidence: req.query.confidence as string,
      status: req.query.status as string,
    };
    try {
      const insights = db.getGrowthInsights(workspaceId, filters);
      res.json({ insights });
    } catch (err: any) {
      console.error("[Get Insights Error]", err);
      res.status(500).json({ error: err.message || "Failed to load insights" });
    }
  }
);

// Generate AI Growth Insights (Evaluating Current Workspace Performance)
apiRouter.post(
  "/workspaces/:workspaceId/analytics/insights/generate",
  requireAuth,
  requireWorkspaceAccess,
  (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId } = req.params;
    if (!canEditWorkspaceContent(req.user!, workspaceId)) {
      return res.status(403).json({ error: "Forbidden: Insufficient permissions to generate analytics insights" });
    }
    try {
      const generated = analyticsService.generateGrowthInsights(workspaceId);
      const allInsights = db.getGrowthInsights(workspaceId);
      res.json({ generated, count: generated.length, insights: allInsights });
    } catch (err: any) {
      console.error("[Generate Insights Error]", err);
      res.status(500).json({ error: err.message || "Failed to generate growth insights" });
    }
  }
);

// Update Growth Insight Status (e.g. applied, dismissed)
apiRouter.put(
  "/workspaces/:workspaceId/analytics/insights/:insightId",
  requireAuth,
  requireWorkspaceAccess,
  (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId, insightId } = req.params;
    if (!canEditWorkspaceContent(req.user!, workspaceId)) {
      return res.status(403).json({ error: "Forbidden: Insufficient permissions to update growth insights" });
    }
    try {
      const updated = db.updateGrowthInsight(workspaceId, insightId, req.body);
      if (!updated) {
        return res.status(404).json({ error: "Growth insight not found" });
      }
      res.json({ insight: updated });
    } catch (err: any) {
      console.error("[Update Insight Error]", err);
      res.status(500).json({ error: err.message || "Failed to update insight" });
    }
  }
);

// Save Growth Insight to Creative Memory (Learning Loop)
apiRouter.post(
  "/workspaces/:workspaceId/analytics/insights/:insightId/save-memory",
  requireAuth,
  requireWorkspaceAccess,
  (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId, insightId } = req.params;
    if (!canEditWorkspaceContent(req.user!, workspaceId)) {
      return res.status(403).json({ error: "Forbidden: Insufficient permissions to save insights to memory" });
    }
    try {
      const result = analyticsService.saveInsightToMemory(workspaceId, req.user!.id, insightId);

      // Log activity
      db.logActivity(
        workspaceId,
        req.user!.id,
        req.user!.email,
        "SAVED_MEMORY_INSIGHT",
        "memory",
        result.memoryId,
        `Promoted insight "${result.insight.title}" into Creative Memory`
      );

      res.json({ success: true, memoryId: result.memoryId, insight: result.insight });
    } catch (err: any) {
      console.error("[Save Insight to Memory Error]", err);
      res.status(500).json({ error: err.message || "Failed to promote insight to Creative Memory" });
    }
  }
);

// Get Workspace Goals
apiRouter.get(
  "/workspaces/:workspaceId/analytics/goals",
  requireAuth,
  requireWorkspaceAccess,
  (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId } = req.params;
    const filters = {
      category: req.query.category as string,
      status: req.query.status as string,
    };
    try {
      const goals = db.getWorkspaceGoals(workspaceId, filters);
      res.json({ goals });
    } catch (err: any) {
      console.error("[Get Goals Error]", err);
      res.status(500).json({ error: err.message || "Failed to load goals" });
    }
  }
);

const VALID_GOAL_CATEGORIES = new Set<WorkspaceGoalCategory>([
  "release",
  "campaign",
  "content",
  "engagement",
  "conversion",
  "audience",
  "creative",
  "identity",
  "opportunities",
  "live",
  "custom",
]);
const VALID_GOAL_STATUSES = new Set<WorkspaceGoalStatus>(["on_track", "at_risk", "behind", "achieved"]);
const VALID_GOAL_METRICS = new Set<WorkspaceGoalRecord["targetMetric"]>([
  "views",
  "streams",
  "content_count",
  "engagement_rate",
  "conversions",
  "reach",
  "revenue",
  "milestones",
  "fans",
  "releases",
  "custom",
]);

// Create a Workspace Goal
apiRouter.post(
  "/workspaces/:workspaceId/analytics/goals",
  requireAuth,
  requireWorkspaceAccess,
  (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId } = req.params;
    if (!canEditWorkspaceContent(req.user!, workspaceId)) {
      return res.status(403).json({ error: "Forbidden: Insufficient permissions to create goals" });
    }
    const body = req.body || {};
    const titleCheck = validateBoundedString(body.title, "Goal title", { required: true, maxLength: 200 });
    if (!titleCheck.ok) {
      return res.status(400).json({ error: titleCheck.error });
    }

    const rawMetric = body.targetMetric || "milestones";
    const targetMetric: WorkspaceGoalRecord["targetMetric"] = VALID_GOAL_METRICS.has(rawMetric)
      ? rawMetric
      : "custom";

    const rawTargetVal = body.targetValue !== undefined && body.targetValue !== null && body.targetValue !== ""
      ? Number(body.targetValue)
      : 100;
    const rawCurrentVal = body.currentValue !== undefined && body.currentValue !== null && body.currentValue !== ""
      ? Number(body.currentValue)
      : 0;
    if (!Number.isFinite(rawTargetVal) || rawTargetVal < 0 || !Number.isFinite(rawCurrentVal) || rawCurrentVal < 0) {
      return res.status(400).json({ error: "targetValue and currentValue must be non-negative numbers" });
    }

    const category: WorkspaceGoalCategory = VALID_GOAL_CATEGORIES.has(body.category)
      ? body.category
      : "custom";
    const status: WorkspaceGoalStatus = VALID_GOAL_STATUSES.has(body.status)
      ? body.status
      : "on_track";

    const rawReleaseId =
      body.releaseId !== undefined && body.releaseId !== null && String(body.releaseId).trim() !== ""
        ? String(body.releaseId).trim()
        : body.entityType === "release" && body.entityId
        ? String(body.entityId).trim()
        : undefined;
    if (rawReleaseId) {
      const release = db.getReleases(workspaceId).find((r) => r.id === rawReleaseId);
      if (!release) {
        return res.status(404).json({ error: "Linked release not found in this workspace" });
      }
    }

    const targetOutcomeCheck = validateBoundedString(body.targetOutcome, "Target outcome", { maxLength: 400 });
    const timeframeCheck = validateBoundedString(body.timeframe, "Timeframe", { maxLength: 120 });
    const areaCheck = validateBoundedString(body.objectiveArea, "Objective area", { maxLength: 120 });
    const notesCheck = validateBoundedString(body.notes, "Goal notes", { maxLength: 1000 });
    if (!targetOutcomeCheck.ok) return res.status(400).json({ error: targetOutcomeCheck.error });
    if (!timeframeCheck.ok) return res.status(400).json({ error: timeframeCheck.error });
    if (!areaCheck.ok) return res.status(400).json({ error: areaCheck.error });
    if (!notesCheck.ok) return res.status(400).json({ error: notesCheck.error });

    try {
      const goal = db.createWorkspaceGoal(workspaceId, {
        title: titleCheck.value,
        category,
        targetMetric,
        targetValue: rawTargetVal,
        currentValue: rawCurrentVal,
        unit: body.unit ? String(body.unit).trim().slice(0, 60) : targetMetric === "milestones" ? "milestones" : "",
        deadline: body.deadline ? String(body.deadline).trim().slice(0, 40) : undefined,
        timeframe: timeframeCheck.value || undefined,
        targetOutcome: targetOutcomeCheck.value || undefined,
        objectiveArea: areaCheck.value || undefined,
        notes: notesCheck.value || undefined,
        releaseId: rawReleaseId,
        entityId: rawReleaseId || (body.entityId ? String(body.entityId).trim() : undefined),
        entityType: rawReleaseId ? "release" : body.entityType,
        status,
        completedAt: status === "achieved" ? new Date().toISOString() : undefined,
      });

      db.logActivity(
        workspaceId,
        req.user!.id,
        req.user!.email,
        "CREATED_GOAL",
        "workspace",
        goal.id,
        `Set career goal "${goal.title}"`
      );

      res.status(201).json({ goal });
    } catch (err: any) {
      console.error("[Create Goal Error]", err);
      res.status(500).json({ error: err.message || "Failed to create goal" });
    }
  }
);

// Update a Workspace Goal
apiRouter.put(
  "/workspaces/:workspaceId/analytics/goals/:goalId",
  requireAuth,
  requireWorkspaceAccess,
  (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId, goalId } = req.params;
    if (!canEditWorkspaceContent(req.user!, workspaceId)) {
      return res.status(403).json({ error: "Forbidden: Insufficient permissions to update goals" });
    }
    const existing = db.getWorkspaceGoalById(workspaceId, goalId);
    if (!existing) {
      return res.status(404).json({ error: "Goal not found" });
    }

    const body = req.body || {};
    const updates: Partial<WorkspaceGoalRecord> = {};

    if (body.title !== undefined) {
      const titleCheck = validateBoundedString(body.title, "Goal title", { required: true, maxLength: 200 });
      if (!titleCheck.ok) return res.status(400).json({ error: titleCheck.error });
      updates.title = titleCheck.value;
    }
    if (body.category !== undefined) {
      if (!VALID_GOAL_CATEGORIES.has(body.category)) {
        return res.status(400).json({ error: "Invalid goal category" });
      }
      updates.category = body.category;
    }
    if (body.status !== undefined) {
      if (!VALID_GOAL_STATUSES.has(body.status)) {
        return res.status(400).json({ error: "Invalid goal status" });
      }
      updates.status = body.status;
    }
    if (body.targetMetric !== undefined) {
      updates.targetMetric = VALID_GOAL_METRICS.has(body.targetMetric) ? body.targetMetric : "custom";
    }
    if (body.targetValue !== undefined) {
      const n = Number(body.targetValue);
      if (!Number.isFinite(n) || n < 0) return res.status(400).json({ error: "targetValue must be a non-negative number" });
      updates.targetValue = n;
    }
    if (body.currentValue !== undefined) {
      const n = Number(body.currentValue);
      if (!Number.isFinite(n) || n < 0) return res.status(400).json({ error: "currentValue must be a non-negative number" });
      updates.currentValue = n;
    }
    if (body.unit !== undefined) updates.unit = String(body.unit || "").trim().slice(0, 60);
    if (body.deadline !== undefined) updates.deadline = body.deadline ? String(body.deadline).trim().slice(0, 40) : undefined;
    if (body.timeframe !== undefined) {
      const c = validateBoundedString(body.timeframe, "Timeframe", { maxLength: 120 });
      if (!c.ok) return res.status(400).json({ error: c.error });
      updates.timeframe = c.value || undefined;
    }
    if (body.targetOutcome !== undefined) {
      const c = validateBoundedString(body.targetOutcome, "Target outcome", { maxLength: 400 });
      if (!c.ok) return res.status(400).json({ error: c.error });
      updates.targetOutcome = c.value || undefined;
    }
    if (body.objectiveArea !== undefined) {
      const c = validateBoundedString(body.objectiveArea, "Objective area", { maxLength: 120 });
      if (!c.ok) return res.status(400).json({ error: c.error });
      updates.objectiveArea = c.value || undefined;
    }
    if (body.notes !== undefined) {
      const c = validateBoundedString(body.notes, "Goal notes", { maxLength: 1000 });
      if (!c.ok) return res.status(400).json({ error: c.error });
      updates.notes = c.value || undefined;
    }
    if (body.releaseId !== undefined) {
      const rawRelId = body.releaseId ? String(body.releaseId).trim() : "";
      if (!rawRelId) {
        updates.releaseId = undefined;
        if (existing.entityType === "release") {
          updates.entityId = undefined;
          updates.entityType = undefined;
        }
      } else {
        const rel = db.getReleases(workspaceId).find((r) => r.id === rawRelId);
        if (!rel) return res.status(404).json({ error: "Linked release not found in this workspace" });
        updates.releaseId = rel.id;
        updates.entityId = rel.id;
        updates.entityType = "release";
      }
    }

    try {
      const updated = db.updateWorkspaceGoal(workspaceId, goalId, updates);
      if (!updated) {
        return res.status(404).json({ error: "Goal not found" });
      }
      res.json({ goal: updated });
    } catch (err: any) {
      console.error("[Update Goal Error]", err);
      res.status(500).json({ error: err.message || "Failed to update goal" });
    }
  }
);

// Delete a Workspace Goal
apiRouter.delete(
  "/workspaces/:workspaceId/analytics/goals/:goalId",
  requireAuth,
  requireWorkspaceAccess,
  (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId, goalId } = req.params;
    if (!canDeleteWorkspaceContent(req.user!, workspaceId)) {
      return res.status(403).json({ error: "Forbidden: Insufficient permissions to delete goals" });
    }
    try {
      const deleted = db.deleteWorkspaceGoal(workspaceId, goalId);
      res.json({ success: deleted });
    } catch (err: any) {
      console.error("[Delete Goal Error]", err);
      res.status(500).json({ error: err.message || "Failed to delete goal" });
    }
  }
);

// ==========================================
// PHASE 14: WORKFLOW & NOTIFICATION ENGINE
// ==========================================

// 1. Workflow Executive Summary
apiRouter.get(
  "/workspaces/:workspaceId/workflow/summary",
  requireAuth,
  requireWorkspaceAccess,
  (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId } = req.params;
    try {
      const summary = WorkflowEngine.getWorkflowSummary(workspaceId);
      res.json({ summary });
    } catch (err: any) {
      console.error("[Workflow Summary Error]", err);
      res.status(500).json({ error: err.message || "Failed to generate workflow summary" });
    }
  }
);

// 2. Unified Tasks List (with rich filters)
apiRouter.get(
  "/workspaces/:workspaceId/workflow/tasks",
  requireAuth,
  requireWorkspaceAccess,
  (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId } = req.params;
    const { status, priority, entityType, assignee, isOverdue } = req.query;
    try {
      let tasks = db.getTasks(workspaceId);

      if (status) {
        tasks = tasks.filter(t => (t.status || (t.completed ? 'completed' : 'todo')) === status);
      }
      if (priority) {
        tasks = tasks.filter(t => (t.priority || 'medium') === priority);
      }
      if (entityType) {
        tasks = tasks.filter(t => t.entityType === entityType);
      }
      if (assignee) {
        tasks = tasks.filter(t => t.assignedTo?.toLowerCase().includes(String(assignee).toLowerCase()));
      }
      if (isOverdue === 'true') {
        const now = Date.now();
        tasks = tasks.filter(t => !t.completed && t.deadline && new Date(t.deadline).getTime() < now);
      }

      res.json({ tasks });
    } catch (err: any) {
      console.error("[Workflow Tasks Error]", err);
      res.status(500).json({ error: err.message || "Failed to fetch workflow tasks" });
    }
  }
);

// 3. Create Unified Task
apiRouter.post(
  "/workspaces/:workspaceId/workflow/tasks",
  requireAuth,
  requireWorkspaceAccess,
  (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId } = req.params;
    if (!canEditWorkspaceContent(req.user!, workspaceId)) {
      return res.status(403).json({ error: "Forbidden: Insufficient permissions to create workflow tasks" });
    }
    const { 
      text, description, projectId, priority, deadline, category, 
      assignedTo, entityType, entityId, entityTitle, actionTab, actionLabel, tags 
    } = req.body;

    if (!text || typeof text !== "string" || !text.trim()) {
      return res.status(400).json({ error: "Task text is required" });
    }
    const wfRefCheck = validateWorkspaceEntityReferences(workspaceId, { projectId });
    if (!wfRefCheck.ok) {
      return res.status(wfRefCheck.status).json({ error: wfRefCheck.error });
    }

    try {
      const task = db.createTask(workspaceId, {
        text: text.trim(),
        projectId,
        priority: priority || "medium",
        deadline,
        category: category || (entityType ? entityType.toUpperCase() : "General"),
        assignedTo: assignedTo || (req.user?.fullName || req.user?.email),
      });

      // Enrich with entity links
      if (entityType || description || tags || actionTab) {
        const enriched = db.updateTask(task.id, workspaceId, {
          description,
          entityType,
          entityId,
          entityTitle,
          actionTab,
          actionLabel,
          tags: tags || [],
          status: 'pending',
        });
        db.logActivity(
          workspaceId,
          req.user!.id,
          req.user!.email,
          "CREATE_WORKFLOW_TASK",
          "task",
          task.id,
          `Created task: "${task.text}" (Assigned: ${assignedTo || req.user?.fullName || 'Unassigned'})`
        );
        return res.status(201).json({ task: enriched });
      }

      db.logActivity(
        workspaceId,
        req.user!.id,
        req.user!.email,
        "CREATE_WORKFLOW_TASK",
        "task",
        task.id,
        `Created task: "${task.text}"`
      );

      res.status(201).json({ task });
    } catch (err: any) {
      console.error("[Create Task Error]", err);
      res.status(500).json({ error: err.message || "Failed to create workflow task" });
    }
  }
);

// 4. Update Unified Task
apiRouter.put(
  "/workspaces/:workspaceId/workflow/tasks/:taskId",
  requireAuth,
  requireWorkspaceAccess,
  (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId, taskId } = req.params;
    if (!canEditWorkspaceContent(req.user!, workspaceId)) {
      return res.status(403).json({ error: "Forbidden: Insufficient permissions to update workflow tasks" });
    }
    try {
      const updated = db.updateTask(taskId, workspaceId, req.body);
      
      // Auto-resolve notifications if task is completed
      if (updated.completed || updated.status === 'completed') {
        const notifs = db.getNotifications(workspaceId);
        for (const n of notifs) {
          if ((n.entityId === taskId || n.fingerprint === `task_overdue:${taskId}`) && !n.resolved) {
            n.resolved = true;
            n.resolvedAt = new Date().toISOString();
          }
        }
        db.save();
      }

      res.json({ task: updated });
    } catch (err: any) {
      console.error("[Update Task Error]", err);
      res.status(500).json({ error: err.message || "Failed to update workflow task" });
    }
  }
);

// 5. Workflow State Transition (Pending -> In Progress -> Review -> Approved -> Completed)
apiRouter.post(
  "/workspaces/:workspaceId/workflow/tasks/:taskId/transition",
  requireAuth,
  requireWorkspaceAccess,
  (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId, taskId } = req.params;
    if (!canEditWorkspaceContent(req.user!, workspaceId)) {
      return res.status(403).json({ error: "Forbidden: Insufficient permissions to transition workflow tasks" });
    }
    const { status } = req.body;

    if (!status) {
      return res.status(400).json({ error: "Target status is required" });
    }

    try {
      const actor = req.user ? { id: req.user.id, email: req.user.email, name: req.user.fullName } : undefined;
      const updated = WorkflowEngine.transitionTaskStatus(workspaceId, taskId, status, actor);
      res.json({ task: updated });
    } catch (err: any) {
      console.error("[Task Transition Error]", err);
      res.status(500).json({ error: err.message || "Failed to transition task state" });
    }
  }
);

// 6. Delete Unified Task
apiRouter.delete(
  "/workspaces/:workspaceId/workflow/tasks/:taskId",
  requireAuth,
  requireWorkspaceAccess,
  (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId, taskId } = req.params;
    if (!canDeleteWorkspaceContent(req.user!, workspaceId)) {
      return res.status(403).json({ error: "Forbidden: Insufficient permissions to delete workflow tasks" });
    }
    try {
      const deleted = db.deleteTask(taskId, workspaceId);
      if (!deleted) return res.status(404).json({ error: "Task not found" });

      db.logActivity(
        workspaceId,
        req.user!.id,
        req.user!.email,
        "DELETE_WORKFLOW_TASK",
        "task",
        taskId,
        `Deleted task ID ${taskId}`
      );

      res.json({ success: true });
    } catch (err: any) {
      console.error("[Delete Task Error]", err);
      res.status(500).json({ error: err.message || "Failed to delete task" });
    }
  }
);

// 7. Workflow Notifications Center (with auto-sync & deduplication)
apiRouter.get(
  "/workspaces/:workspaceId/workflow/notifications",
  requireAuth,
  requireWorkspaceAccess,
  (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId } = req.params;
    const { category, severity, unreadOnly, resolved } = req.query;

    try {
      // Run intelligent sync
      const notifications = WorkflowEngine.syncWorkspaceNotifications(workspaceId);
      
      let filtered = notifications;
      if (category) {
        filtered = filtered.filter(n => n.category === category);
      }
      if (severity) {
        filtered = filtered.filter(n => n.severity === severity);
      }
      if (unreadOnly === 'true') {
        filtered = filtered.filter(n => !n.read);
      }
      if (resolved === 'false') {
        filtered = filtered.filter(n => !n.resolved);
      } else if (resolved === 'true') {
        filtered = filtered.filter(n => n.resolved);
      }

      const unreadCount = notifications.filter(n => !n.read && !n.resolved).length;
      const payload = { notifications: filtered, unreadCount };
      if (handleConditionalGet(req, res, payload)) return;
      res.json(payload);
    } catch (err: any) {
      console.error("[Workflow Notifications Error]", err);
      res.status(500).json({ error: err.message || "Failed to retrieve notifications" });
    }
  }
);

// 7b. Live SSE Stream for Workspace Notifications (header-authenticated, no token in URL)
apiRouter.get(
  "/workspaces/:workspaceId/workflow/notifications/stream",
  requireAuth,
  requireWorkspaceAccess,
  (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId } = req.params;
    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Content-Encoding", "identity");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    res.setHeader("Vary", "Authorization");
    req.socket?.setTimeout?.(0);
    req.socket?.setNoDelay?.(true);
    res.flushHeaders?.();

    let closed = false;
    const flushable = res as Response & { flush?: () => void };
    const safeWrite = (chunk: string) => {
      if (closed || res.writableEnded || res.destroyed) return;
      try {
        res.write(chunk);
        flushable.flush?.();
      } catch {
        cleanup();
      }
    };

    const isServerless = isServerlessRuntime();
    safeWrite(isServerless ? "retry: 5000\n\n: connected\n\n" : "retry: 1000\n\n: connected\n\n");

    const unsubscribe = subscribeWorkspaceNotifications(workspaceId, () => {
      safeWrite(`event: notifications\ndata: ${JSON.stringify({ ts: Date.now() })}\n\n`);
    });

    const heartbeat = setInterval(() => {
      safeWrite(": ping\n\n");
    }, 15000);
    heartbeat.unref?.();

    const recycleTimer = isServerless
      ? setTimeout(() => {
          safeWrite(`event: reconnect\ndata: ${JSON.stringify({ reason: "serverless_recycle" })}\n\n`);
          cleanup();
        }, SERVERLESS_SSE_MAX_DURATION_MS)
      : null;
    recycleTimer?.unref?.();

    const cleanup = () => {
      if (closed) return;
      closed = true;
      clearInterval(heartbeat);
      if (recycleTimer) clearTimeout(recycleTimer);
      unsubscribe();
      if (!res.writableEnded && !res.destroyed) {
        try {
          res.end();
        } catch {
          // ignore
        }
      }
    };

    req.on("aborted", cleanup);
    req.on("close", cleanup);
    res.on("close", cleanup);
  }
);

// 8. Mark Notification Read
apiRouter.post(
  "/workspaces/:workspaceId/workflow/notifications/:notifId/read",
  requireAuth,
  requireWorkspaceAccess,
  (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId, notifId } = req.params;
    try {
      const success = db.markNotificationRead(notifId, workspaceId);
      res.json({ success });
    } catch (err: any) {
      res.status(500).json({ error: err.message || "Failed to mark notification read" });
    }
  }
);

// 9. Mark Notification Resolved
apiRouter.post(
  "/workspaces/:workspaceId/workflow/notifications/:notifId/resolve",
  requireAuth,
  requireWorkspaceAccess,
  (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId, notifId } = req.params;
    try {
      const notifs = db.getNotifications(workspaceId);
      const target = notifs.find(n => n.id === notifId);
      if (!target) return res.status(404).json({ error: "Notification not found" });

      target.resolved = true;
      target.resolvedAt = new Date().toISOString();
      target.read = true;
      db.save();
      emitWorkspaceNotificationChange(workspaceId);

      res.json({ success: true, notification: target });
    } catch (err: any) {
      res.status(500).json({ error: err.message || "Failed to resolve notification" });
    }
  }
);

// 10. Mark All Notifications Read
apiRouter.post(
  "/workspaces/:workspaceId/workflow/notifications/mark-all-read",
  requireAuth,
  requireWorkspaceAccess,
  (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId } = req.params;
    try {
      const notifs = db.getNotifications(workspaceId);
      let changed = false;
      for (const n of notifs) {
        if (!n.read) {
          n.read = true;
          changed = true;
        }
      }
      if (changed) {
        db.save();
        emitWorkspaceNotificationChange(workspaceId);
      }
      res.json({ success: true, count: notifs.length });
    } catch (err: any) {
      res.status(500).json({ error: err.message || "Failed to mark all read" });
    }
  }
);

// 11. Dismiss / Resolve All Active Notifications
apiRouter.post(
  "/workspaces/:workspaceId/workflow/notifications/dismiss-all",
  requireAuth,
  requireWorkspaceAccess,
  (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId } = req.params;
    try {
      const notifs = db.getNotifications(workspaceId);
      const now = new Date().toISOString();
      let count = 0;
      for (const n of notifs) {
        if (!n.resolved) {
          n.resolved = true;
          n.resolvedAt = now;
          n.read = true;
          count++;
        }
      }
      if (count > 0) {
        db.save();
        emitWorkspaceNotificationChange(workspaceId);
      }
      res.json({ success: true, count });
    } catch (err: any) {
      res.status(500).json({ error: err.message || "Failed to dismiss notifications" });
    }
  }
);

// 12. Deadline Engine Reminders
apiRouter.get(
  "/workspaces/:workspaceId/workflow/deadlines",
  requireAuth,
  requireWorkspaceAccess,
  (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId } = req.params;
    try {
      const reminders = WorkflowEngine.getDeadlineReminders(workspaceId);
      res.json({ reminders });
    } catch (err: any) {
      console.error("[Workflow Deadlines Error]", err);
      res.status(500).json({ error: err.message || "Failed to get deadline reminders" });
    }
  }
);

// 13. Activity Timeline with Entity Metadata
apiRouter.get(
  "/workspaces/:workspaceId/workflow/timeline",
  requireAuth,
  requireWorkspaceAccess,
  (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId } = req.params;
    const { limit, entityType } = req.query;
    try {
      let activities = db.getActivityLogs(workspaceId);
      if (entityType) {
        activities = activities.filter(a => a.entityType === entityType);
      }
      const maxLimit = Math.min(Number(limit) || 50, 100);
      res.json({ activities: activities.slice(0, maxLimit) });
    } catch (err: any) {
      console.error("[Workflow Timeline Error]", err);
      res.status(500).json({ error: err.message || "Failed to get activity timeline" });
    }
  }
);

// 14. One-Click Approval Action (Studio Quotes, Deliverables, Campaign Sprints)
apiRouter.post(
  "/workspaces/:workspaceId/workflow/approvals/:approvalId/action",
  requireAuth,
  requireWorkspaceAccess,
  (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId, approvalId } = req.params;
    const { approvalType, action, notes } = req.body || {};

    if (!approvalType || !action) {
      return res.status(400).json({ error: "approvalType and action are required" });
    }
    if (approvalType === "studio_quote") {
      if (!canManageWorkspace(req.user!, workspaceId)) {
        return res.status(403).json({ error: "Forbidden: Only workspace owners or admins can approve or decline studio quotes" });
      }
    } else if (!canApproveInWorkspace(req.user!, workspaceId)) {
      return res.status(403).json({ error: "Forbidden: Insufficient permissions to submit approval decisions" });
    }

    try {
      const actor = req.user ? { id: req.user.id, email: req.user.email, name: req.user.fullName } : undefined;
      const result = WorkflowEngine.handleApprovalAction(
        workspaceId,
        approvalType,
        approvalId,
        action,
        notes,
        actor
      );

      db.logActivity(
        workspaceId,
        req.user!.id,
        req.user!.email,
        `APPROVAL_${action.toUpperCase()}`,
        approvalType,
        approvalId,
        `Actioned ${approvalType} approval: ${action.toUpperCase()} (${notes || 'No notes'})`
      );

      res.json({ result });
    } catch (err: any) {
      console.error("[Approval Action Error]", err);
      res.status(500).json({ error: err.message || "Failed to process approval action" });
    }
  }
);

// ==========================================
// PHASE 15: COLLABORATION & APPROVALS LAYER
// ==========================================

// --- 1. Workspace Members & Access Scope ---
apiRouter.get(
  "/workspaces/:workspaceId/members",
  requireAuth,
  requireWorkspaceAccess,
  (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId } = req.params;
    try {
      const members = db.getWorkspaceMembers(workspaceId);
      res.json({ members });
    } catch (err: any) {
      console.error("[Get Members Error]", err);
      res.status(500).json({ error: err.message || "Failed to get workspace members" });
    }
  }
);

apiRouter.get(
  "/workspaces/:workspaceId/members/me",
  requireAuth,
  requireWorkspaceAccess,
  (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId } = req.params;
    const userId = req.user!.id;
    try {
      let member = db.getWorkspaceMember(workspaceId, userId);
      res.json({
        member: member || {
          id: "mem_guest",
          workspaceId,
          userId,
          name: req.user?.fullName || "Collaborator",
          email: req.user!.email || "",
          role: "member",
          permissions: {
            canManageWorkspace: false,
            canCreateProjects: true,
            canEditAll: true,
            canViewInternalNotes: true,
            canApprove: true,
            canComment: true,
            canRequestRevisions: true,
          },
          accessScope: { isWorkspaceWide: true },
        },
      });
    } catch (err: any) {
      console.error("[Get Me Member Error]", err);
      res.status(500).json({ error: err.message || "Failed to get current member profile" });
    }
  }
);

apiRouter.post(
  "/workspaces/:workspaceId/members",
  requireAuth,
  requireWorkspaceAccess,
  (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId } = req.params;
    const { name, email, role, jobTitle, avatarUrl, permissions, accessScope } = req.body || {};

    if (!name || !email || !role) {
      return res.status(400).json({ error: "Name, email, and role are required" });
    }
    if (!isValidEmailFormat(email)) {
      return res.status(400).json({ error: "A valid member email address is required" });
    }
    if (!VALID_MEMBER_ROLES.has(role)) {
      return res.status(400).json({ error: "Invalid workspace member role" });
    }
    const avatarCheck = validateAssetUrlField(avatarUrl, "avatarUrl");
    if (!avatarCheck.ok) {
      return res.status(400).json({ error: avatarCheck.error });
    }

    try {
      if (!canManageWorkspace(req.user!, workspaceId)) {
        return res.status(403).json({ error: "Only workspace owners and admins can invite members" });
      }
      if (role === "owner" && !isWorkspaceOwnerOrAdmin(req.user!, workspaceId)) {
        return res.status(403).json({ error: "Only a workspace owner or system admin can assign the owner role" });
      }

      const newMember = db.addWorkspaceMember(workspaceId, {
        userId: "usr_" + crypto.randomUUID().substring(0, 8),
        name,
        email,
        role,
        jobTitle: jobTitle || (role === "client" ? "Client Partner" : role === "collaborator" ? "Creative Collaborator" : "Team Member"),
        avatarUrl: avatarCheck.value || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(email)}`,
        status: "active",
        permissions,
        accessScope,
      });

      db.logActivity(
        workspaceId,
        req.user!.id,
        req.user!.email,
        "MEMBER_INVITED",
        "member",
        newMember.id,
        `Invited ${name} (${email}) as ${role.toUpperCase()}`
      );

      const inviteWs = db.getWorkspaceById(workspaceId);
      void notificationService.sendWorkspaceInvitationEmail({
        workspaceId,
        workspaceName: inviteWs?.name || "KeedoHub Workspace",
        recipientEmail: email,
        recipientName: name,
        inviterName: req.user!.fullName || req.user!.email,
        role,
        memberId: newMember.id,
      });

      db.emitOperationalNotification(workspaceId, {
        eventType: "lifecycleUpdates",
        fingerprint: `member_invited:${newMember.id}`,
        title: `Team Member Invited: ${name}`,
        message: `${name} (${email}) has been granted ${role.toUpperCase()} access.`,
        category: "system",
        severity: "low",
        type: "info",
        actionTab: "home",
        actionLabel: "Open Home",
        entityType: "member",
        entityId: newMember.id,
        entityTitle: name,
        userId: req.user?.id,
      });

      res.status(201).json({ member: newMember });
    } catch (err: any) {
      console.error("[Add Member Error]", err?.name || "MemberError");
      res.status(500).json({ error: "Failed to invite member" });
    }
  }
);

apiRouter.patch(
  "/workspaces/:workspaceId/members/:memberId",
  requireAuth,
  requireWorkspaceAccess,
  (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId, memberId } = req.params;
    const updates = req.body || {};

    if (!canManageWorkspace(req.user!, workspaceId)) {
      return res.status(403).json({ error: "Forbidden: Only workspace owners or admins can modify member roles and permissions" });
    }
    const avatarCheck = validateAssetUrlField(updates.avatarUrl, "avatarUrl");
    if (!avatarCheck.ok) {
      return res.status(400).json({ error: avatarCheck.error });
    }

    const existing = db.getWorkspaceMember(workspaceId, memberId);
    if (!existing) {
      return res.status(404).json({ error: "Member not found" });
    }
    if (updates.role !== undefined) {
      if (!VALID_MEMBER_ROLES.has(updates.role)) {
        return res.status(400).json({ error: "Invalid workspace member role" });
      }
      if ((updates.role === "owner" || existing.role === "owner") && !isWorkspaceOwnerOrAdmin(req.user!, workspaceId)) {
        return res.status(403).json({ error: "Forbidden: Only workspace owners or system admins can modify owner membership" });
      }
    }

    try {
      const safeMemberUpdates: Record<string, any> = {};
      for (const key of ["role", "jobTitle", "status", "permissions", "accessScope", "name"] as const) {
        if (updates[key] !== undefined) {
          safeMemberUpdates[key] = updates[key];
        }
      }
      const updated = db.updateWorkspaceMember(workspaceId, memberId, safeMemberUpdates);
      if (!updated) {
        return res.status(404).json({ error: "Member not found" });
      }

      db.logActivity(
        workspaceId,
        req.user!.id,
        req.user!.email,
        "MEMBER_UPDATED",
        "member",
        memberId,
        `Updated permissions and access scope for member ${updated.name}`
      );

      res.json({ member: updated });
    } catch (err: any) {
      console.error("[Update Member Error]", err?.name || "MemberError");
      res.status(500).json({ error: "Failed to update member" });
    }
  }
);

apiRouter.delete(
  "/workspaces/:workspaceId/members/:memberId",
  requireAuth,
  requireWorkspaceAccess,
  (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId, memberId } = req.params;
    if (!canManageWorkspace(req.user!, workspaceId)) {
      return res.status(403).json({ error: "Forbidden: Only workspace owners or admins can remove members" });
    }
    try {
      const member = db.getWorkspaceMember(workspaceId, memberId);
      if (member?.role === "owner") {
        return res.status(400).json({ error: "Cannot remove workspace owner" });
      }

      const deleted = db.removeWorkspaceMember(workspaceId, memberId);
      if (!deleted) {
        return res.status(404).json({ error: "Member not found" });
      }

      db.logActivity(
        workspaceId,
        req.user!.id,
        req.user!.email,
        "MEMBER_REMOVED",
        "member",
        memberId,
        `Removed member ${member?.name || memberId} from workspace`
      );

      res.json({ success: true });
    } catch (err: any) {
      console.error("[Delete Member Error]", err?.name || "MemberError");
      res.status(500).json({ error: "Failed to remove member" });
    }
  }
);

// --- 2. Threaded Comments & Entity Feedback ---
apiRouter.get(
  "/workspaces/:workspaceId/comments",
  requireAuth,
  requireWorkspaceAccess,
  (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId } = req.params;
    const { entityType, entityId, parentId } = req.query;

    try {
      const canViewInternal = canViewInternalNotesInWorkspace(req.user!, workspaceId);

      const comments = db.getComments(workspaceId, {
        entityType: entityType as string,
        entityId: entityId as string,
        parentId: parentId !== undefined ? (parentId as string) : undefined,
        includeInternal: canViewInternal,
      });

      res.json({ comments });
    } catch (err: any) {
      console.error("[Get Comments Error]", err);
      res.status(500).json({ error: err.message || "Failed to fetch comments" });
    }
  }
);

apiRouter.post(
  "/workspaces/:workspaceId/comments",
  requireAuth,
  requireWorkspaceAccess,
  (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId } = req.params;
    if (!canCommentInWorkspace(req.user!, workspaceId)) {
      return res.status(403).json({ error: "Forbidden: Insufficient permissions to post comments" });
    }

    const {
      entityType,
      entityId,
      entityTitle,
      parentId,
      content,
      isInternal,
      versionTag,
      attachments,
    } = req.body || {};

    const contentCheck = validateBoundedString(content, "content", { required: true, maxLength: 5000 });
    if (!entityType || !entityId || !contentCheck.ok) {
      return res.status(400).json({ error: "entityType, entityId, and valid content are required" });
    }
    if (Array.isArray(attachments)) {
      for (const att of attachments) {
        if (att?.url && !isSafeAssetUrl(att.url)) {
          return res.status(400).json({ error: "Comment attachment URL must be a safe asset URL" });
        }
      }
    }

    try {
      const userId = req.user!.id;
      const member = db.getWorkspaceMember(workspaceId, userId);
      const authorRole = member?.role || "owner";
      const canSetInternal = canViewInternalNotesInWorkspace(req.user!, workspaceId);

      if (Boolean(isInternal) && !canSetInternal) {
        return res.status(403).json({ error: "Forbidden: Client, collaborator, and viewer roles cannot post internal notes" });
      }
      const finalIsInternal = canSetInternal ? Boolean(isInternal) : false;

      const comment = db.createComment(workspaceId, {
        entityType,
        entityId,
        entityTitle: entityTitle || `${entityType.toUpperCase()} Item`,
        parentId: parentId || undefined,
        authorId: userId,
        authorName: req.user?.fullName || member?.name || "Keedohub Team Member",
        authorEmail: req.user!.email || member?.email || "",
        authorAvatar: member?.avatarUrl || req.user?.avatarUrl || "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150",
        authorRole,
        content: contentCheck.value,
        isInternal: finalIsInternal,
        resolved: false,
        versionTag: versionTag || undefined,
        attachments: attachments || [],
        reactions: [],
      });

      // Log activity
      db.logActivity(
        workspaceId,
        userId,
        req.user!.email,
        finalIsInternal ? "COMMENT_INTERNAL" : "COMMENT_POSTED",
        entityType,
        entityId,
        `Posted ${finalIsInternal ? "internal " : ""}comment on ${entityTitle || entityType}: "${contentCheck.value.substring(0, 60)}..."`
      );

      // Create notification for team
      if (!finalIsInternal) {
        db.emitOperationalNotification(workspaceId, {
          eventType: "lifecycleUpdates",
          fingerprint: `comment:${entityType}:${entityId}`,
          title: `New Feedback on ${entityTitle || entityType}`,
          message: `${req.user?.fullName || "A team member"} commented: "${contentCheck.value.substring(0, 80)}"`,
          category: entityType === "studio_deliverable" ? "approval" : "production",
          severity: "low",
          type: "info",
          actionTab: entityType === "studio_deliverable" ? "review" : entityType === "release" ? "releases" : "projects",
          actionLabel: entityType === "studio_deliverable" ? "Open Review" : entityType === "release" ? "Open Releases" : "Open Projects",
          entityType,
          entityId,
          entityTitle: entityTitle || entityType,
          userId,
        });
      }

      res.status(201).json({ comment });
    } catch (err: any) {
      console.error("[Create Comment Error]", err);
      res.status(500).json({ error: err.message || "Failed to create comment" });
    }
  }
);

apiRouter.patch(
  "/workspaces/:workspaceId/comments/:commentId",
  requireAuth,
  requireWorkspaceAccess,
  (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId, commentId } = req.params;
    if (!canCommentInWorkspace(req.user!, workspaceId)) {
      return res.status(403).json({ error: "Forbidden: Insufficient permissions to modify comments" });
    }
    const existing = db.getCommentById(workspaceId, commentId);
    if (!existing) {
      return res.status(404).json({ error: "Comment not found" });
    }
    const isAuthor = existing.authorId === req.user!.id;
    const isManager = canManageWorkspace(req.user!, workspaceId);
    if (!isAuthor && !isManager) {
      return res.status(403).json({ error: "Forbidden: You can only edit your own comments unless you manage the workspace" });
    }
    const canInternal = canViewInternalNotesInWorkspace(req.user!, workspaceId);
    if (existing.isInternal && !canInternal) {
      return res.status(403).json({ error: "Forbidden: Cannot modify internal comments" });
    }

    const { content, isInternal } = req.body || {};
    if (isInternal !== undefined && !canInternal) {
      return res.status(403).json({ error: "Forbidden: Client, collaborator, and viewer roles cannot set internal visibility on comments" });
    }

    const safeUpdate: { content?: string; isInternal?: boolean } = {};
    if (content !== undefined) {
      const contentCheck = validateBoundedString(content, "content", { required: true, maxLength: 5000 });
      if (!contentCheck.ok) {
        return res.status(400).json({ error: contentCheck.error });
      }
      safeUpdate.content = contentCheck.value;
    }
    if (isInternal !== undefined && canInternal) {
      safeUpdate.isInternal = Boolean(isInternal);
    }

    try {
      const updated = db.updateComment(workspaceId, commentId, safeUpdate);
      if (!updated) {
        return res.status(404).json({ error: "Comment not found" });
      }
      res.json({ comment: updated });
    } catch (err: any) {
      console.error("[Update Comment Error]", err);
      res.status(500).json({ error: err.message || "Failed to update comment" });
    }
  }
);

apiRouter.delete(
  "/workspaces/:workspaceId/comments/:commentId",
  requireAuth,
  requireWorkspaceAccess,
  (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId, commentId } = req.params;
    if (!canCommentInWorkspace(req.user!, workspaceId)) {
      return res.status(403).json({ error: "Forbidden: Insufficient permissions to delete comments" });
    }
    const existing = db.getCommentById(workspaceId, commentId);
    if (!existing) {
      return res.status(404).json({ error: "Comment not found" });
    }
    if (existing.authorId !== req.user!.id && !canManageWorkspace(req.user!, workspaceId)) {
      return res.status(403).json({ error: "Forbidden: You can only delete your own comments unless you manage the workspace" });
    }
    try {
      const deleted = db.deleteComment(workspaceId, commentId);
      if (!deleted) {
        return res.status(404).json({ error: "Comment not found" });
      }
      res.json({ success: true });
    } catch (err: any) {
      console.error("[Delete Comment Error]", err);
      res.status(500).json({ error: err.message || "Failed to delete comment" });
    }
  }
);

apiRouter.post(
  "/workspaces/:workspaceId/comments/:commentId/resolve",
  requireAuth,
  requireWorkspaceAccess,
  (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId, commentId } = req.params;
    if (!canCommentInWorkspace(req.user!, workspaceId)) {
      return res.status(403).json({ error: "Forbidden: Viewers cannot resolve comment threads" });
    }
    const existing = db.getCommentById(workspaceId, commentId);
    if (!existing) {
      return res.status(404).json({ error: "Comment not found" });
    }
    if (existing.isInternal && !canViewInternalNotesInWorkspace(req.user!, workspaceId)) {
      return res.status(403).json({ error: "Forbidden: Cannot access internal comment thread" });
    }
    const userId = req.user!.id;
    try {
      const resolved = db.resolveComment(workspaceId, commentId, userId);
      if (!resolved) {
        return res.status(404).json({ error: "Comment not found" });
      }

      db.logActivity(
        workspaceId,
        userId,
        req.user!.email,
        resolved.resolved ? "COMMENT_RESOLVED" : "COMMENT_REOPENED",
        resolved.entityType,
        resolved.entityId,
        `${resolved.resolved ? "Resolved" : "Reopened"} feedback thread on ${resolved.entityTitle}`
      );

      res.json({ comment: resolved });
    } catch (err: any) {
      console.error("[Resolve Comment Error]", err);
      res.status(500).json({ error: err.message || "Failed to toggle comment resolution" });
    }
  }
);

apiRouter.post(
  "/workspaces/:workspaceId/comments/:commentId/react",
  requireAuth,
  requireWorkspaceAccess,
  (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId, commentId } = req.params;
    const existing = db.getCommentById(workspaceId, commentId);
    if (!existing) {
      return res.status(404).json({ error: "Comment not found" });
    }
    if (existing.isInternal && !canViewInternalNotesInWorkspace(req.user!, workspaceId)) {
      return res.status(403).json({ error: "Forbidden: Cannot react to internal comments" });
    }
    const { emoji } = req.body;
    const userId = req.user!.id;

    if (!emoji) {
      return res.status(400).json({ error: "Emoji is required" });
    }

    try {
      const updated = db.reactToComment(workspaceId, commentId, emoji, userId);
      if (!updated) {
        return res.status(404).json({ error: "Comment not found" });
      }
      res.json({ comment: updated });
    } catch (err: any) {
      console.error("[React Comment Error]", err);
      res.status(500).json({ error: err.message || "Failed to react to comment" });
    }
  }
);

// --- 3. Formal Approval Requests ---
apiRouter.get(
  "/workspaces/:workspaceId/approvals",
  requireAuth,
  requireWorkspaceAccess,
  (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId } = req.params;
    const { entityType, entityId, status, reviewerId } = req.query;

    try {
      const canIncludeInternal = canViewInternalNotesInWorkspace(req.user!, workspaceId);

      const requests = db.getApprovalRequests(workspaceId, {
        entityType: entityType as string,
        entityId: entityId as string,
        status: status as any,
        reviewerId: reviewerId as string,
        includeInternalOnly: canIncludeInternal,
      });

      res.json({ approvalRequests: requests });
    } catch (err: any) {
      console.error("[Get Approvals Error]", err);
      res.status(500).json({ error: err.message || "Failed to fetch approval requests" });
    }
  }
);

apiRouter.get(
  "/workspaces/:workspaceId/approvals/:approvalId",
  requireAuth,
  requireWorkspaceAccess,
  (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId, approvalId } = req.params;
    try {
      const request = db.getApprovalRequestById(workspaceId, approvalId);
      if (!request) {
        return res.status(404).json({ error: "Approval request not found" });
      }
      res.json({ approvalRequest: request });
    } catch (err: any) {
      console.error("[Get Approval By Id Error]", err);
      res.status(500).json({ error: err.message || "Failed to fetch approval request" });
    }
  }
);

apiRouter.post(
  "/workspaces/:workspaceId/approvals",
  requireAuth,
  requireWorkspaceAccess,
  (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId } = req.params;
    if (!canEditWorkspaceContent(req.user!, workspaceId)) {
      return res.status(403).json({ error: "Forbidden: Insufficient permissions to create approval requests" });
    }
    const {
      entityType,
      entityId,
      entityTitle,
      title,
      description,
      dueDate,
      assignedReviewers,
      currentVersion,
      isClientVisible,
      deliverableUrl,
      deliverableThumbnail,
      deliverableFormat,
    } = req.body || {};

    if (!entityType || !entityId || !title) {
      return res.status(400).json({ error: "entityType, entityId, and title are required" });
    }
    const urlCheck = validateAssetUrlField(deliverableUrl, "deliverableUrl");
    if (!urlCheck.ok) return res.status(400).json({ error: urlCheck.error });
    const thumbCheck = validateAssetUrlField(deliverableThumbnail, "deliverableThumbnail");
    if (!thumbCheck.ok) return res.status(400).json({ error: thumbCheck.error });

    // Enforce workspace ownership for target approval entity
    const entityExistsInWs = (() => {
      switch (entityType) {
        case "studio_deliverable":
          return Boolean(db.getStudioDeliverableById(workspaceId, entityId));
        case "studio_quote": {
          const q = db.getStudioQuoteById(entityId);
          return Boolean(q && q.workspaceId === workspaceId);
        }
        case "studio_project": {
          const p = db.getStudioProjectById(entityId);
          return Boolean(p && p.workspaceId === workspaceId);
        }
        case "project": {
          const p = db.getProjectById(entityId);
          return Boolean(p && p.workspaceId === workspaceId);
        }
        case "release":
          return db.getReleases(workspaceId).some((r) => r.id === entityId);
        case "campaign":
          return db.getCampaigns(workspaceId).some((c) => c.id === entityId);
        case "content_item":
          return db.getContentItems(workspaceId).some((c) => c.id === entityId);
        case "asset":
          return db.getAssets(workspaceId).some((a) => a.id === entityId);
        case "production_job": {
          const j = db.getProductionJobById(entityId);
          return Boolean(j && j.workspaceId === workspaceId);
        }
        case "creative_request": {
          const cr = db.getCreativeRequestById(entityId);
          return Boolean(cr && cr.workspaceId === workspaceId);
        }
        default:
          return false;
      }
    })();
    if (!entityExistsInWs) {
      return res.status(404).json({ error: `Referenced ${entityType} not found in this workspace` });
    }

    try {
      const userId = req.user!.id;
      const member = db.getWorkspaceMember(workspaceId, userId);

      const newRequest = db.createApprovalRequest(workspaceId, {
        entityType,
        entityId,
        entityTitle: entityTitle || title,
        title,
        description: description || "Sign-off required for master milestone deliverable.",
        requestedBy: {
          id: userId,
          name: req.user?.fullName || member?.name || "Workspace Lead",
          email: req.user!.email || member?.email || "",
          avatarUrl: member?.avatarUrl || req.user?.avatarUrl,
          role: member?.role || "owner",
        },
        requestedAt: new Date().toISOString(),
        dueDate: dueDate || new Date(Date.now() + 5 * 86400000).toISOString().split("T")[0],
        status: "pending",
        currentVersion: currentVersion || "v1",
        isClientVisible: isClientVisible ?? true,
        deliverableUrl: urlCheck.value,
        deliverableThumbnail: thumbCheck.value,
        deliverableFormat,
        assignedReviewers: assignedReviewers || [
          {
            id: userId,
            email: req.user!.email,
            name: req.user?.fullName || "Lead Artist",
            role: member?.role || "owner",
            status: "pending",
          },
        ],
        reviews: [],
      });

      db.logActivity(
        workspaceId,
        userId,
        req.user!.email,
        "APPROVAL_REQUESTED",
        entityType,
        entityId,
        `Created approval request: "${title}" (${currentVersion || 'v1'})`
      );

      db.emitOperationalNotification(workspaceId, {
        eventType: "reviewReadyAlerts",
        fingerprint: `approval_req:${newRequest.id}`,
        title: `Approval Requested: ${title}`,
        message: `A sign-off request has been opened for ${entityTitle || title}. Due ${newRequest.dueDate}.`,
        category: "approval",
        severity: "high",
        type: "warning",
        actionTab: "review",
        actionLabel: "Open Review Room",
        entityType: "approval",
        entityId: newRequest.id,
        entityTitle: entityTitle || title,
        userId,
      });

      res.status(201).json({ approvalRequest: newRequest });
    } catch (err: any) {
      console.error("[Create Approval Request Error]", err);
      res.status(500).json({ error: err.message || "Failed to create approval request" });
    }
  }
);

apiRouter.post(
  "/workspaces/:workspaceId/approvals/:approvalId/review",
  requireAuth,
  requireWorkspaceAccess,
  (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId, approvalId } = req.params;
    const { status, notes, requestedChanges } = req.body;

    if (!status || (status !== "approved" && status !== "changes_requested")) {
      return res.status(400).json({ error: "Status must be 'approved' or 'changes_requested'" });
    }

    try {
      const userId = req.user!.id;
      const member = db.getWorkspaceMember(workspaceId, userId);

      // Check permission: Creative Brain and viewer role NEVER approve
      if (!canApproveInWorkspace(req.user!, workspaceId)) {
        return res.status(403).json({ error: "You do not have permission to submit official approval decisions" });
      }

      const result = db.submitApprovalDecision(workspaceId, approvalId, {
        reviewerId: userId,
        reviewerName: req.user?.fullName || member?.name || "Reviewer",
        reviewerEmail: req.user!.email || member?.email || "",
        reviewerRole: member?.role || "owner",
        status,
        notes: notes || (status === "approved" ? "Deliverable approved." : "Changes requested."),
        requestedChanges: requestedChanges || [],
      });

      db.logActivity(
        workspaceId,
        userId,
        req.user!.email,
        status === "approved" ? "APPROVAL_GRANTED" : "APPROVAL_CHANGES_REQUESTED",
        result.request.entityType,
        result.request.entityId,
        `${status === "approved" ? "Approved" : "Requested changes for"} "${result.request.title}" (${result.request.currentVersion})`
      );

      db.resolveNotificationsByFingerprintPrefix(workspaceId, `approval_req:${approvalId}`);
      db.emitOperationalNotification(workspaceId, {
        eventType: status === "approved" ? "deliveryAlerts" : "revisionAlerts",
        fingerprint: `approval_dec:${approvalId}:${status}`,
        title: status === "approved" ? `Approved: ${result.request.title}` : `Changes Requested: ${result.request.title}`,
        message: `${req.user?.fullName || "Reviewer"} marked "${result.request.title}" as ${status.replace("_", " ")}${notes ? `: ${notes}` : "."}`,
        category: "approval",
        severity: status === "approved" ? "low" : "medium",
        type: status === "approved" ? "success" : "warning",
        actionTab: "review",
        actionLabel: "Open Review Room",
        entityType: "approval",
        entityId: approvalId,
        entityTitle: result.request.title,
        userId,
      });

      res.json(result);
    } catch (err: any) {
      console.error("[Submit Approval Review Error]", err);
      res.status(500).json({ error: err.message || "Failed to submit approval review" });
    }
  }
);

apiRouter.patch(
  "/workspaces/:workspaceId/approvals/:approvalId",
  requireAuth,
  requireWorkspaceAccess,
  (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId, approvalId } = req.params;
    if (!canManageWorkspace(req.user!, workspaceId)) {
      return res.status(403).json({ error: "Forbidden: Only workspace owners or admins can update approval metadata" });
    }
    const updates = req.body || {};
    if ("status" in updates || "reviews" in updates || "completedAt" in updates) {
      return res.status(403).json({ error: "Forbidden: Use the decision endpoint to submit approval decisions." });
    }
    const urlCheck = validateAssetUrlField(updates.deliverableUrl, "deliverableUrl");
    if (!urlCheck.ok) return res.status(400).json({ error: urlCheck.error });
    const thumbCheck = validateAssetUrlField(updates.deliverableThumbnail, "deliverableThumbnail");
    if (!thumbCheck.ok) return res.status(400).json({ error: thumbCheck.error });
    try {
      const updated = db.updateApprovalRequest(workspaceId, approvalId, updates);
      if (!updated) {
        return res.status(404).json({ error: "Approval request not found" });
      }
      res.json({ approvalRequest: updated });
    } catch (err: any) {
      console.error("[Update Approval Error]", err?.name || "ApprovalError");
      res.status(500).json({ error: "Failed to update approval request" });
    }
  }
);

apiRouter.delete(
  "/workspaces/:workspaceId/approvals/:approvalId",
  requireAuth,
  requireWorkspaceAccess,
  (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId, approvalId } = req.params;
    if (!canManageWorkspace(req.user!, workspaceId)) {
      return res.status(403).json({ error: "Forbidden: Only workspace owners or admins can delete approval requests" });
    }
    try {
      const deleted = db.deleteApprovalRequest(workspaceId, approvalId);
      if (!deleted) {
        return res.status(404).json({ error: "Approval request not found" });
      }
      res.json({ success: true });
    } catch (err: any) {
      console.error("[Delete Approval Error]", err?.name || "ApprovalError");
      res.status(500).json({ error: "Failed to delete approval request" });
    }
  }
);

// --- 4. Revisions Tracking ---
apiRouter.get(
  "/workspaces/:workspaceId/revisions",
  requireAuth,
  requireWorkspaceAccess,
  (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId } = req.params;
    const { entityType, entityId } = req.query;

    try {
      const userId = req.user!.id;
      const member = db.getWorkspaceMember(workspaceId, userId);
      const isClientOrCollab = member?.role === "client" || member?.role === "collaborator";

      const revisions = db.getRevisions(workspaceId, {
        entityType: entityType as string,
        entityId: entityId as string,
        isClientVisible: isClientOrCollab ? true : undefined,
      });

      res.json({ revisions });
    } catch (err: any) {
      console.error("[Get Revisions Error]", err);
      res.status(500).json({ error: err.message || "Failed to fetch revisions" });
    }
  }
);

apiRouter.post(
  "/workspaces/:workspaceId/revisions",
  requireAuth,
  requireWorkspaceAccess,
  (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId } = req.params;
    if (!canEditWorkspaceContent(req.user!, workspaceId)) {
      return res.status(403).json({ error: "Forbidden: Insufficient permissions to create revision versions" });
    }
    const {
      entityType,
      entityId,
      entityTitle,
      versionNumber,
      versionTag,
      title,
      changelog,
      assetUrl,
      isClientVisible,
    } = req.body || {};

    if (!entityType || !entityId || !versionNumber) {
      return res.status(400).json({ error: "entityType, entityId, and versionNumber are required" });
    }
    const assetCheck = validateAssetUrlField(assetUrl, "assetUrl");
    if (!assetCheck.ok) {
      return res.status(400).json({ error: assetCheck.error });
    }

    try {
      const userId = req.user!.id;
      const member = db.getWorkspaceMember(workspaceId, userId);

      const revision = db.createRevision(workspaceId, {
        entityType,
        entityId,
        entityTitle: entityTitle || `${entityType} v${versionNumber}`,
        versionNumber: Number(versionNumber),
        versionTag: versionTag || `v${versionNumber}`,
        title: title || `Version ${versionNumber} Upload`,
        changelog: changelog || "New iteration rendered and uploaded",
        assetUrl: assetCheck.value,
        createdBy: {
          id: userId,
          name: req.user?.fullName || member?.name || "Creator",
          avatarUrl: member?.avatarUrl || req.user?.avatarUrl,
          role: member?.role || "owner",
        },
        status: "pending_review",
        isClientVisible: isClientVisible ?? true,
      });

      db.logActivity(
        workspaceId,
        userId,
        req.user!.email,
        "REVISION_CREATED",
        entityType,
        entityId,
        `Logged new revision ${revision.versionTag} for "${entityTitle || entityId}": ${changelog || 'No changelog'}`
      );

      res.status(201).json({ revision });
    } catch (err: any) {
      console.error("[Create Revision Error]", err);
      res.status(500).json({ error: err.message || "Failed to create revision" });
    }
  }
);

// --- 5. Creative Brain Feedback Summarizer ---
apiRouter.post(
  "/workspaces/:workspaceId/collaboration/summarize-feedback",
  requireAuth,
  requireWorkspaceAccess,
  aiRateLimit,
  async (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId } = req.params;
    const { entityType, entityId, approvalId } = req.body || {};

    try {
      const comments = db.getComments(workspaceId, {
        entityType: entityType || undefined,
        entityId: entityId || undefined,
        includeInternal: true,
      });

      const approval = approvalId ? db.getApprovalRequestById(workspaceId, approvalId) : undefined;
      const revisions = db.getRevisions(workspaceId, {
        entityType: entityType || undefined,
        entityId: entityId || undefined,
      });

      const clientComments = comments.filter((c) => !c.isInternal);
      const internalComments = comments.filter((c) => c.isInternal);

      const ai = getGeminiClient();
      let summaryText = "";
      let actionItems: string[] = [];
      let consensusVerdict = "Feedback review in progress";

      if (ai) {
        try {
          const prompt = `You are Keedohub Creative Brain, an elite creative agency operating strategist.
Summarize the following feedback and review requests into a concise, actionable creative briefing.

CRITICAL DIRECTIVE: You are an intelligence summarizer. You MUST NOT approve or reject work on behalf of the user. Only human workspace stakeholders can make binding approval decisions.

Entity: ${entityType || 'General Deliverable'} (ID: ${entityId || 'N/A'})
Approval Request: ${approval ? JSON.stringify(approval.reviews) : 'N/A'}
Client Feedback: ${clientComments.map((c) => `${c.authorName} (${c.authorRole}): ${c.content}`).join("\n")}
Internal Team Notes: ${internalComments.map((c) => `${c.authorName}: ${c.content}`).join("\n")}
Revision History: ${revisions.map((r) => `${r.versionTag} (${r.status}): ${r.changelog}`).join("\n")}

Respond strictly in JSON format with this structure:
{
  "consensusVerdict": "Summary phrase of overall stakeholder consensus",
  "clientFeedbackSummary": "2-3 sentences synthesizing client requests and aesthetic preferences",
  "internalTeamSummary": "2-3 sentences synthesizing production checks and file packaging requirements",
  "keyActionItems": ["Specific edit 1", "Specific edit 2", "Specific edit 3"],
  "recommendedNextVersion": "v3 or next tag",
  "disclaimer": "Creative Brain summary generated for human review. Official sign-off requires workspace member authorization."
}`;

          const response = await generateGeminiContent({
            taskId: "review_feedback_summary",
            workspaceId,
            contents: prompt,
            config: {
              responseMimeType: "application/json",
            },
          });

          const parsed = JSON.parse(response.text || "{}");
          return res.json({
            success: true,
            summary: parsed,
            totalCommentsAnalyzed: comments.length,
            totalRevisionsAnalyzed: revisions.length,
          });
        } catch (geminiErr) {
          console.warn("[Creative Brain Summarizer Fallback]", geminiErr);
        }
      }

      // Rule-based fallback if Gemini is offline or unconfigured
      const changeRequestsNotes = approval?.reviews
        .filter((r) => r.status === "changes_requested")
        .map((r) => r.notes || "")
        .filter(Boolean) || [];

      res.json({
        success: true,
        summary: {
          consensusVerdict: approval?.status === "approved" ? "Deliverable approved across primary reviewers" : "Refinement iteration in progress with active revisions",
          clientFeedbackSummary: clientComments.length > 0
            ? clientComments.map((c) => `${c.authorName}: "${c.content}"`).join(" • ")
            : "No client notes logged yet.",
          internalTeamSummary: internalComments.length > 0
            ? internalComments.map((c) => `${c.authorName}: "${c.content}"`).join(" • ")
            : "All internal engineering specifications aligned.",
          keyActionItems: [
            ...changeRequestsNotes,
            "Verify color space (sRGB for web, CMYK/AdobeRGB for physical merch)",
            "Ensure typography tracking and bleed margins adhere to release spec guidelines"
          ].filter(Boolean),
          recommendedNextVersion: `v${revisions.length + 1}`,
          disclaimer: "Creative Brain summary generated for human review. Official sign-off requires workspace member authorization.",
        },
        totalCommentsAnalyzed: comments.length,
        totalRevisionsAnalyzed: revisions.length,
      });
    } catch (err: any) {
      console.error("[Summarize Feedback Error]", err?.name || "SummarizeError");
      res.status(500).json({ error: "Failed to summarize feedback" });
    }
  }
);

// ==========================================
// PHASE 16: ADMIN CONTROL CENTER API ROUTES
// ==========================================

// 1. Admin Overview & Platform Pulse
apiRouter.get(
  "/admin/overview",
  requireAuth,
  requireAdmin(["super_admin", "admin", "support"]),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const stats = db.getAdminOverviewStats();
      res.json({ success: true, stats });
    } catch (err: any) {
      console.error("[Admin Overview Error]", err);
      res.status(500).json({ error: "Failed to retrieve admin overview stats" });
    }
  }
);

// 2. User Management — List & Search
apiRouter.get(
  "/admin/users",
  requireAuth,
  requireAdmin(["super_admin", "admin", "support"]),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const { search, systemRole, status } = req.query;
      const users = db.getAllAdminUsers({
        search: search as string,
        systemRole: systemRole as string,
        status: status as string,
      });
      const paged = applyOptionalPagination(users, req.query as Record<string, any>);
      res.json({ success: true, users: paged.items, total: users.length, pagination: paged.pagination });
    } catch (err: any) {
      console.error("[Admin Users List Error]", err);
      res.status(500).json({ error: "Failed to retrieve users" });
    }
  }
);

// 3. User Inspector — Detailed Profile & Memberships
apiRouter.get(
  "/admin/users/:userId",
  requireAuth,
  requireAdmin(["super_admin", "admin", "support"]),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const summary = db.getAdminUserSummaryById(req.params.userId);
      if (!summary) {
        return res.status(404).json({ error: "User not found" });
      }

      // Log inspection in audit log
      db.createAdminAuditLog({
        adminUserId: req.user!.id,
        adminEmail: req.user!.email,
        adminName: req.user!.fullName,
        adminRole: req.user!.systemRole || "super_admin",
        action: "USER_INSPECTED",
        targetType: "user",
        targetId: summary.id,
        targetName: summary.fullName,
        details: `Inspected user account and ${summary.workspaceCount} workspace memberships`,
        ipAddress: req.ip || "127.0.0.1",
        result: "success",
      });

      res.json({ success: true, user: summary });
    } catch (err: any) {
      console.error("[Admin User Summary Error]", err);
      res.status(500).json({ error: "Failed to retrieve user details" });
    }
  }
);

// 4. User Status — Suspend / Reactivate (Admin & Super Admin)
apiRouter.post(
  "/admin/users/:userId/status",
  requireAuth,
  requireAdmin(["super_admin", "admin"]),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const { status, reason } = req.body;
      if (!status || !["active", "suspended"].includes(status)) {
        return res.status(400).json({ error: "Status must be 'active' or 'suspended'" });
      }

      const targetUser = db.getUserById(req.params.userId);
      if (!targetUser) {
        return res.status(404).json({ error: "User not found" });
      }

      // Safeguard: Cannot suspend super_admin unless caller is super_admin
      if (targetUser.systemRole === "super_admin" && req.user!.systemRole !== "super_admin") {
        return res.status(403).json({ error: "Forbidden: Cannot modify Super Admin status" });
      }

      const updated = db.updateUserStatus(req.params.userId, status, reason);
      if (!updated) {
        return res.status(500).json({ error: "Failed to update user status" });
      }

      // Create Admin Audit Record
      db.createAdminAuditLog({
        adminUserId: req.user!.id,
        adminEmail: req.user!.email,
        adminName: req.user!.fullName,
        adminRole: req.user!.systemRole || "super_admin",
        action: status === "suspended" ? "USER_SUSPENDED" : "USER_REACTIVATED",
        targetType: "user",
        targetId: targetUser.id,
        targetName: targetUser.fullName,
        details: { previousStatus: targetUser.status || "active", newStatus: status, reason: reason || "No reason provided" },
        ipAddress: req.ip || "127.0.0.1",
        result: "success",
      });

      res.json({ success: true, message: `User status updated to ${status}` });
    } catch (err: any) {
      console.error("[Admin User Status Error]", err);
      res.status(500).json({ error: "Failed to update user status" });
    }
  }
);

// 5. User System Role — Promote / Demote (Super Admin Only)
apiRouter.post(
  "/admin/users/:userId/role",
  requireAuth,
  requireAdmin(["super_admin"]),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const { systemRole } = req.body;
      if (!systemRole || !["super_admin", "admin", "support", "user"].includes(systemRole)) {
        return res.status(400).json({ error: "Invalid system role" });
      }

      const targetUser = db.getUserById(req.params.userId);
      if (!targetUser) {
        return res.status(404).json({ error: "User not found" });
      }

      const prevRole = targetUser.systemRole || "user";
      const updated = db.updateUserSystemRole(req.params.userId, systemRole);
      if (!updated) {
        return res.status(500).json({ error: "Failed to update user role" });
      }

      // Create Audit Log
      db.createAdminAuditLog({
        adminUserId: req.user!.id,
        adminEmail: req.user!.email,
        adminName: req.user!.fullName,
        adminRole: "super_admin",
        action: "USER_ROLE_CHANGED",
        targetType: "user",
        targetId: targetUser.id,
        targetName: targetUser.fullName,
        details: { previousRole: prevRole, newRole: systemRole },
        ipAddress: req.ip || "127.0.0.1",
        result: "success",
      });

      res.json({ success: true, message: `User role updated to ${systemRole}` });
    } catch (err: any) {
      console.error("[Admin User Role Error]", err);
      res.status(500).json({ error: "Failed to update user role" });
    }
  }
);

// 6. Workspace Management — List & Search
apiRouter.get(
  "/admin/workspaces",
  requireAuth,
  requireAdmin(["super_admin", "admin", "support"]),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const { search, identityType, status } = req.query;
      const workspaces = db.getAllAdminWorkspaces({
        search: search as string,
        identityType: identityType as string,
        status: status as string,
      });
      const paged = applyOptionalPagination(workspaces, req.query as Record<string, any>);
      res.json({ success: true, workspaces: paged.items, total: workspaces.length, pagination: paged.pagination });
    } catch (err: any) {
      console.error("[Admin Workspaces List Error]", err);
      res.status(500).json({ error: "Failed to retrieve workspaces" });
    }
  }
);

// 7. Workspace Inspector — Detailed Entity & Member View
apiRouter.get(
  "/admin/workspaces/:workspaceId",
  requireAuth,
  requireAdmin(["super_admin", "admin", "support"]),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const summary = db.getAdminWorkspaceSummaryById(req.params.workspaceId);
      if (!summary) {
        return res.status(404).json({ error: "Workspace not found" });
      }

      // Log inspection
      db.createAdminAuditLog({
        adminUserId: req.user!.id,
        adminEmail: req.user!.email,
        adminName: req.user!.fullName,
        adminRole: req.user!.systemRole || "super_admin",
        action: "WORKSPACE_INSPECTED",
        targetType: "workspace",
        targetId: summary.workspace.id,
        targetName: summary.workspace.name,
        details: `Inspected workspace status, member roster, and entity metrics`,
        ipAddress: req.ip || "127.0.0.1",
        result: "success",
      });

      res.json({ success: true, workspace: summary });
    } catch (err: any) {
      console.error("[Admin Workspace Summary Error]", err);
      res.status(500).json({ error: "Failed to retrieve workspace details" });
    }
  }
);

// 7b. Authoritative Artist DNA — Admin Read & Audited Update
apiRouter.get(
  "/admin/workspaces/:workspaceId/artist-dna",
  requireAuth,
  requireAdmin(["super_admin", "admin", "support"]),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const ws = db.getWorkspaceById(req.params.workspaceId);
      if (!ws) {
        return res.status(404).json({ error: "Workspace not found" });
      }
      if (ws.identityType === "brand") {
        return res.status(410).json({
          error: "Legacy Brand workspace does not have an active Artist DNA profile",
          code: "LEGACY_WORKSPACE_RETIRED",
        });
      }
      const artistDNA = db.getArtistDNA(ws.id);
      const isFullAdmin = isFullSystemAdmin(req.user?.systemRole);
      const releases = db
        .getReleases(ws.id)
        .filter((r) => !r.archived && r.status !== "cancelled")
        .slice(0, 10)
        .map((r) => ({
          id: r.id,
          title: r.title,
          releaseType: r.releaseType || "Single",
          releaseDate: r.releaseDate || "",
          status: r.status || "planning",
          coverUrl: signReleaseCoverUrlForViewer(r, req.user?.id, {
            adminView: isFullAdmin,
            restrictNonAdmin: true,
          }),
        }));
      const approvedPhotos = db
        .getAssets(ws.id)
        .filter((a) => String(a.mimeType || "").startsWith("image/") && (a.category === "image" || a.category === "cover" || a.assetKind === "cover"))
        .slice(0, 10)
        .map((a) => ({
          id: a.id,
          name: a.name,
          url:
            typeof a.url === "string" && a.url.startsWith("/uploads/covers/")
              ? isFullAdmin
                ? signCampaignMediaUrl(a.url, ws.id, a.releaseId || a.id, req.user?.id, { adminView: true })
                : undefined
              : a.url,
          category: a.category,
        }));
      res.json({
        success: true,
        artistDNA,
        workspace: { id: ws.id, name: ws.name, identityType: ws.identityType },
        workspaceContext: {
          releasesCount: releases.length,
          releases,
          approvedPhotos,
        },
      });
    } catch (err: any) {
      console.error("[Admin Artist DNA Read Error]", err);
      res.status(500).json({ error: "Failed to retrieve Artist DNA" });
    }
  }
);

const handleAdminUpdateArtistDna = async (req: AuthenticatedRequest, res: Response) => {
  try {
    const ws = db.getWorkspaceById(req.params.workspaceId);
    if (!ws) {
      return res.status(404).json({ error: "Workspace not found" });
    }
    if (ws.identityType === "brand") {
      return res.status(410).json({
        error: "Legacy Brand workspace Artist DNA mutation is retired",
        code: "LEGACY_WORKSPACE_RETIRED",
      });
    }
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const validation = validateArtistDnaPayload(body);
    if (!validation.ok) {
      return res.status(400).json({ error: validation.error });
    }
    const updated = db.updateArtistDNA(ws.id, body);
    const updatedKeys = Object.keys(body).filter((k) => body[k] !== undefined).slice(0, 30);
    db.createAdminAuditLog({
      adminUserId: req.user!.id,
      adminEmail: req.user!.email,
      adminName: req.user!.fullName,
      adminRole: req.user!.systemRole || "admin",
      action: "ARTIST_DNA_UPDATED",
      targetType: "workspace",
      targetId: ws.id,
      targetName: ws.name,
      details: { updatedKeys },
      ipAddress: req.ip || "127.0.0.1",
      result: "success",
    });
    try {
      await db.flushPersistence();
    } catch {
      return res.status(503).json({ error: "Persistence write failed", code: "PERSISTENCE_WRITE_FAILED" });
    }
    res.json({ success: true, artistDNA: updated });
  } catch (err: any) {
    console.error("[Admin Artist DNA Update Error]", err);
    res.status(400).json({ error: err?.message || "Failed to update Artist DNA" });
  }
};

apiRouter.put(
  "/admin/workspaces/:workspaceId/artist-dna",
  requireAuth,
  requireAdmin(["super_admin", "admin"]),
  handleAdminUpdateArtistDna
);
apiRouter.patch(
  "/admin/workspaces/:workspaceId/artist-dna",
  requireAuth,
  requireAdmin(["super_admin", "admin"]),
  handleAdminUpdateArtistDna
);

// 7c. Admin-Managed Creative Identity Studio (Overview, Generate AI Proposal, Save Internal Draft / Internal Review, Publish to Artist, Resolve Corrections)
apiRouter.get(
  "/admin/creative-identities/overview",
  requireAuth,
  requireAdmin(["super_admin", "admin", "support"]),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const fullAdmin = isFullSystemAdmin(req.user!.systemRole);
      const workspaces = db
        .getAllWorkspaces()
        .filter((w) => w.identityType !== "brand" && w.status !== "archived");

      const counts = {
        unassigned: 0,
        draft_internal: 0,
        internal_review: 0,
        pending_artist_approval: 0,
        changes_requested: 0,
        approved: 0,
        totalArtists: workspaces.length,
      };

      const rows = workspaces.map((ws) => {
        const dna = db.getArtistDNA(ws.id);
        const status = (dna?.creativeIdentityStatus ||
          (dna?.visualIdentity?.status === "approved"
            ? "approved"
            : dna?.proposedVisualIdentity
            ? "pending_artist_approval"
            : dna?.creativeIdentityInternal?.draftDirection
            ? "draft_internal"
            : "unassigned")) as keyof typeof counts;

        if (status in counts && status !== "totalArtists") {
          counts[status] += 1;
        } else {
          counts.unassigned += 1;
        }

        const approvedVi = getApprovedCreativeIdentity(dna);
        const pendingVi =
          dna?.proposedVisualIdentity && typeof dna.proposedVisualIdentity === "object"
            ? dna.proposedVisualIdentity
            : null;
        const pendingCorrectionsCount = Array.isArray(dna?.factualCorrectionRequests)
          ? dna!.factualCorrectionRequests!.filter((c) => c.status === "pending").length
          : 0;
        const pbs = dna?.personalBrandSystem;
        const hasPersonalBrand = Boolean(
          pbs &&
            (pbs.humanBeing?.archetype ||
              pbs.humanBeing?.tagline ||
              pbs.artist?.manifesto ||
              pbs.artist?.sonicAesthetic ||
              pbs.citizen?.missionStatement)
        );
        const brandBriefPendingReview = Boolean(
          dna?.brandBriefPendingReview ?? dna?.preferences?.brandBriefPendingReview
        );

        return {
          workspaceId: ws.id,
          workspaceName: ws.name,
          artistName: dna?.stageName || dna?.artistName || ws.name,
          primaryGenre: dna?.primaryGenre || dna?.genre || ws.genreOrNiche || "",
          status,
          statusLabel: getCreativeIdentityStatusLabel(status),
          hasActiveApprovedVersion: Boolean(approvedVi),
          activeVersionNumber: approvedVi?.versionNumber || (approvedVi ? 1 : null),
          activeDirectionName: approvedVi?.directionName || null,
          pendingVersionNumber: pendingVi?.versionNumber || null,
          versionsCount:
            (approvedVi ? 1 : 0) +
            (Array.isArray(dna?.creativeIdentityHistory) ? dna!.creativeIdentityHistory!.length : 0),
          artistFeedback: dna?.artistIdentityFeedback || "",
          pendingCorrectionsCount,
          brandBriefPendingReview,
          brandBriefNote: dna?.brandBriefNote || dna?.preferences?.brandBriefNote || "",
          likenessConsentApproved: Boolean(dna?.likenessConsentApproved),
          hasPersonalBrand,
          updatedAt: dna?.updatedAt || ws.updatedAt,
          ...(fullAdmin
            ? {
                hasInternalNotes: Boolean(dna?.creativeIdentityInternal?.internalAdminNotes),
              }
            : {}),
        };
      });

      const priorityOrder: Record<string, number> = {
        changes_requested: 0,
        internal_review: 1,
        pending_artist_approval: 2,
        draft_internal: 3,
        unassigned: 4,
        approved: 5,
      };
      rows.sort((a, b) => {
        if (a.brandBriefPendingReview !== b.brandBriefPendingReview) {
          return a.brandBriefPendingReview ? -1 : 1;
        }
        const pa = priorityOrder[a.status] ?? 9;
        const pb = priorityOrder[b.status] ?? 9;
        if (pa !== pb) return pa - pb;
        return String(b.updatedAt || "").localeCompare(String(a.updatedAt || ""));
      });

      return res.json({
        success: true,
        counts,
        items: rows,
      });
    } catch (err: any) {
      console.error("[Admin Creative Identity Overview Error]", err);
      return res.status(500).json({ error: "Failed to load Creative Identity overview" });
    }
  }
);

apiRouter.post(
  "/admin/workspaces/:workspaceId/creative-identity/generate",
  requireAuth,
  requireAdmin(["super_admin", "admin"]),
  aiRateLimit,
  async (req: AuthenticatedRequest, res: Response) => {
    const ws = db.getWorkspaceById(req.params.workspaceId);
    if (!ws) return res.status(404).json({ error: "Workspace not found" });
    if (ws.identityType === "brand") {
      return res.status(410).json({ error: "Legacy Brand workspace retired", code: "LEGACY_WORKSPACE_RETIRED" });
    }
    const body = req.body || {};
    const evoCheck = validateBoundedString(body.evolutionNotes, "evolutionNotes", { maxLength: 600 });
    if (!evoCheck.ok) return res.status(400).json({ error: evoCheck.error });
    const focusCheck = validateBoundedString(body.focusPrompt, "focusPrompt", { maxLength: 400 });
    if (!focusCheck.ok) return res.status(400).json({ error: focusCheck.error });

    const refs = Array.isArray(body.references)
      ? body.references.map((r: unknown) => String(r || "").trim()).filter(Boolean).slice(0, 8)
      : typeof body.references === "string"
      ? body.references.split(/[\n,;]+/).map((r: string) => r.trim()).filter(Boolean).slice(0, 8)
      : [];

    try {
      const existingDna = db.getArtistDNA(ws.id);
      const generated = await CreativeBrainService.generateArtistVisualIdentityDirection({
        workspaceId: ws.id,
        references: refs,
        evolutionNotes: evoCheck.value,
        focusPrompt: focusCheck.value,
        seedOffset: Number.isFinite(Number(body.seedOffset)) ? Number(body.seedOffset) : 0,
        artistDNAOverride: body.artistDNAOverride && typeof body.artistDNAOverride === "object" ? body.artistDNAOverride : undefined,
      });

      const now = new Date().toISOString();
      const actorName = req.user!.fullName || req.user!.email || "KeedoHub Admin";
      const draftWithMeta = {
        ...generated.visualIdentity,
        versionNumber: computeNextCreativeIdentityVersionNumber(existingDna),
        createdBy: actorName,
      };

      const nextStatus =
        existingDna?.creativeIdentityStatus === "approved" ||
        existingDna?.creativeIdentityStatus === "pending_artist_approval"
          ? existingDna.creativeIdentityStatus
          : "draft_internal";
      const prevEvents = Array.isArray(existingDna?.creativeIdentityRevisionHistory)
        ? existingDna!.creativeIdentityRevisionHistory!
        : [];
      const nextEvents = [
        buildRevisionHistoryEvent({
          versionId: draftWithMeta.id,
          versionNumber: draftWithMeta.versionNumber,
          event: "created",
          actorName,
          actorRole: "admin",
          note: `Prepared AI-assisted proposal draft '${draftWithMeta.directionName}'`,
          at: now,
        }),
        ...prevEvents,
      ].slice(0, 100);

      const updatedDna = db.updateArtistDNA(ws.id, {
        creativeIdentityStatus: nextStatus,
        creativeIdentityInternal: {
          ...(existingDna?.creativeIdentityInternal || {}),
          draftDirection: draftWithMeta,
          updatedAt: now,
          updatedBy: req.user!.email || req.user!.fullName,
        },
        creativeIdentityRevisionHistory: nextEvents,
      });

      db.createAdminAuditLog({
        adminUserId: req.user!.id,
        adminEmail: req.user!.email,
        adminName: req.user!.fullName,
        adminRole: req.user!.systemRole || "admin",
        action: "ADMIN_GENERATE_CREATIVE_IDENTITY",
        targetType: "workspace",
        targetId: ws.id,
        targetName: ws.name,
        details: {
          directionName: draftWithMeta.directionName,
          source: draftWithMeta.source,
          versionNumber: draftWithMeta.versionNumber,
        },
        ipAddress: req.ip || "127.0.0.1",
        result: "success",
      });
      await db.flushPersistence();

      return res.json({
        success: true,
        visualIdentity: draftWithMeta,
        artistDNA: updatedDna,
        previousApprovedPreserved: Boolean(existingDna?.visualIdentity?.status === "approved"),
      });
    } catch (err: any) {
      console.error("[Admin Creative Identity Generate Error]", err);
      return res.status(500).json({ error: err?.message || "Failed to generate Creative Identity proposal" });
    }
  }
);

apiRouter.put(
  "/admin/workspaces/:workspaceId/creative-identity",
  requireAuth,
  requireAdmin(["super_admin", "admin"]),
  async (req: AuthenticatedRequest, res: Response) => {
    const ws = db.getWorkspaceById(req.params.workspaceId);
    if (!ws) return res.status(404).json({ error: "Workspace not found" });
    if (ws.identityType === "brand") {
      return res.status(410).json({ error: "Legacy Brand workspace retired", code: "LEGACY_WORKSPACE_RETIRED" });
    }
    const body = req.body || {};
    const existingDna = db.getArtistDNA(ws.id);
    const notesCheck = validateBoundedString(body.internalAdminNotes, "internalAdminNotes", { maxLength: 3000 });
    if (!notesCheck.ok) return res.status(400).json({ error: notesCheck.error });
    const rationaleCheck = validateBoundedString(body.internalRationale, "internalRationale", { maxLength: 2000 });
    if (!rationaleCheck.ok) return res.status(400).json({ error: rationaleCheck.error });

    const now = new Date().toISOString();
    const actorName = req.user!.fullName || req.user!.email || "KeedoHub Admin";
    const requestedInternalStage =
      body.status === "internal_review"
        ? "internal_review"
        : body.status === "draft_internal"
        ? "draft_internal"
        : null;

    const normalizedDraft =
      body.draftDirection && typeof body.draftDirection === "object"
        ? {
            ...normalizeCreativeIdentitySpec(body.draftDirection, {
              status: "proposed",
              fallbackName: `${ws.name} Creative Direction`,
              fallbackPalette: existingDna?.visualIdentity?.colorPalette || existingDna?.preferredColours || {},
              versionNumber:
                Number.isFinite(Number(body.draftDirection.versionNumber)) &&
                Number(body.draftDirection.versionNumber) >= 1
                  ? Math.floor(Number(body.draftDirection.versionNumber))
                  : computeNextCreativeIdentityVersionNumber(existingDna),
              actorName,
              nowIso: now,
              preserveTimestamps: true,
            }),
            ...(requestedInternalStage === "internal_review"
              ? { reviewedBy: actorName, reviewedAt: now }
              : {}),
          }
        : undefined;

    const nextInternal = {
      ...(existingDna?.creativeIdentityInternal || {}),
      ...(body.internalAdminNotes !== undefined ? { internalAdminNotes: notesCheck.value } : {}),
      ...(body.internalRationale !== undefined ? { internalRationale: rationaleCheck.value } : {}),
      ...(normalizedDraft ? { draftDirection: normalizedDraft } : {}),
      updatedAt: now,
      updatedBy: req.user!.email || req.user!.fullName,
    };

    const nextStatus = requestedInternalStage
      ? requestedInternalStage
      : existingDna?.creativeIdentityStatus === "approved" ||
        existingDna?.creativeIdentityStatus === "pending_artist_approval" ||
        existingDna?.creativeIdentityStatus === "internal_review"
      ? existingDna.creativeIdentityStatus
      : "draft_internal";

    const prevEvents = Array.isArray(existingDna?.creativeIdentityRevisionHistory)
      ? existingDna!.creativeIdentityRevisionHistory!
      : [];
    const nextEvents =
      requestedInternalStage === "internal_review"
        ? [
            buildRevisionHistoryEvent({
              versionId: normalizedDraft?.id || existingDna?.creativeIdentityInternal?.draftDirection?.id,
              versionNumber:
                normalizedDraft?.versionNumber ||
                existingDna?.creativeIdentityInternal?.draftDirection?.versionNumber,
              event: "submitted_internal_review",
              actorName,
              actorRole: "admin",
              note: "Moved proposed Creative Identity into Internal Review.",
              at: now,
            }),
            ...prevEvents,
          ].slice(0, 100)
        : prevEvents;

    // Active approved visualIdentity and published proposedVisualIdentity stay untouched here.
    const updated = db.updateArtistDNA(ws.id, {
      creativeIdentityStatus: nextStatus,
      creativeIdentityInternal: nextInternal,
      ...(requestedInternalStage === "internal_review" ? { brandBriefPendingReview: false } : {}),
      ...(nextEvents !== prevEvents ? { creativeIdentityRevisionHistory: nextEvents } : {}),
    });
    db.createAdminAuditLog({
      adminUserId: req.user!.id,
      adminEmail: req.user!.email,
      adminName: req.user!.fullName,
      adminRole: req.user!.systemRole || "admin",
      action:
        requestedInternalStage === "internal_review"
          ? "ADMIN_SUBMIT_CREATIVE_IDENTITY_REVIEW"
          : "ADMIN_UPDATE_CREATIVE_IDENTITY_DRAFT",
      targetType: "workspace",
      targetId: ws.id,
      targetName: ws.name,
      details: {
        status: nextStatus,
        hasDraft: Boolean(nextInternal.draftDirection),
        hasInternalNotes: Boolean(nextInternal.internalAdminNotes),
      },
      ipAddress: req.ip || "127.0.0.1",
      result: "success",
    });
    await db.flushPersistence();
    emitAdminNotificationChange();
    return res.json({ success: true, artistDNA: updated });
  }
);

apiRouter.post(
  "/admin/workspaces/:workspaceId/creative-identity/publish",
  requireAuth,
  requireAdmin(["super_admin", "admin"]),
  async (req: AuthenticatedRequest, res: Response) => {
    const ws = db.getWorkspaceById(req.params.workspaceId);
    if (!ws) return res.status(404).json({ error: "Workspace not found" });
    if (ws.identityType === "brand") {
      return res.status(410).json({ error: "Legacy Brand workspace retired", code: "LEGACY_WORKSPACE_RETIRED" });
    }
    const existingDna = db.getArtistDNA(ws.id);
    const body = req.body || {};
    const rawDir = body.direction || body.visualIdentity || existingDna?.creativeIdentityInternal?.draftDirection;
    if (!rawDir || typeof rawDir !== "object") {
      return res.status(400).json({ error: "A Creative Identity direction is required before publishing to the artist." });
    }

    const now = new Date().toISOString();
    const actorName = req.user!.fullName || req.user!.email || "KeedoHub Admin";
    const nextVersionNumber = computeNextCreativeIdentityVersionNumber(existingDna);
    const activeApprovedId =
      existingDna?.visualIdentity?.status === "approved" ? existingDna.visualIdentity.id : null;

    // If republishing over an already-approved identity, mint a fresh version ID so history is never mutated
    const rawSpecId = String(rawDir.id || "").trim();
    const proposalId =
      !rawSpecId || rawSpecId === activeApprovedId
        ? `vi_${Date.now().toString(36)}`
        : rawSpecId.slice(0, 80);

    const publishedSpec = {
      ...normalizeCreativeIdentitySpec(
        { ...rawDir, id: proposalId },
        {
          status: "proposed",
          fallbackName: `${ws.name} Creative Direction`,
          fallbackPalette: existingDna?.visualIdentity?.colorPalette || existingDna?.preferredColours || {},
          versionNumber: nextVersionNumber,
          actorName,
          nowIso: now,
          preserveTimestamps: false,
        }
      ),
      id: proposalId,
      status: "proposed" as const,
      versionNumber: nextVersionNumber,
      createdBy: String(rawDir.createdBy || actorName).slice(0, 120),
      reviewedBy: String(rawDir.reviewedBy || actorName).slice(0, 120),
      reviewedAt: String(rawDir.reviewedAt || now),
      publishedAt: now,
      publishedBy: actorName,
    };

    const nextInternal = {
      ...(existingDna?.creativeIdentityInternal || {}),
      ...(body.internalAdminNotes !== undefined
        ? { internalAdminNotes: String(body.internalAdminNotes || "").trim().slice(0, 3000) }
        : {}),
      draftDirection: publishedSpec,
      updatedAt: now,
      updatedBy: req.user!.email || req.user!.fullName,
    };

    const prevEvents = Array.isArray(existingDna?.creativeIdentityRevisionHistory)
      ? existingDna!.creativeIdentityRevisionHistory!
      : [];
    const nextEvents = [
      buildRevisionHistoryEvent({
        versionId: publishedSpec.id,
        versionNumber: publishedSpec.versionNumber,
        event: "published",
        actorName,
        actorRole: "admin",
        note: `Published v${publishedSpec.versionNumber} '${publishedSpec.directionName}' for artist review.`,
        at: now,
      }),
      ...prevEvents,
    ].slice(0, 100);

    // Note: existingDna.visualIdentity (if approved) remains active & untouched until artist approves!
    const updatedDna = db.updateArtistDNA(ws.id, {
      creativeIdentityStatus: "pending_artist_approval",
      proposedVisualIdentity: publishedSpec,
      creativeIdentityInternal: nextInternal,
      creativeIdentityRevisionHistory: nextEvents,
      artistIdentityFeedback: "",
      brandBriefPendingReview: false,
    });

    db.emitOperationalNotification(ws.id, {
      eventType: "clarificationAlerts",
      fingerprint: `creative_identity_proposal:${publishedSpec.id}`,
      title: "Creative Identity Proposal Ready",
      message: `KeedoHub Studio published '${publishedSpec.directionName}' (v${publishedSpec.versionNumber}) for your review and approval in Creative Dept · Visual Identity.`,
      category: "studio",
      severity: "medium",
      type: "info",
      actionTab: "visual-identity",
      actionLabel: "Review Creative Identity",
      entityType: "artist_dna",
      entityId: ws.id,
      entityTitle: publishedSpec.directionName,
    });

    db.createAdminAuditLog({
      adminUserId: req.user!.id,
      adminEmail: req.user!.email,
      adminName: req.user!.fullName,
      adminRole: req.user!.systemRole || "admin",
      action: "ADMIN_PUBLISH_CREATIVE_IDENTITY",
      targetType: "workspace",
      targetId: ws.id,
      targetName: ws.name,
      details: { directionName: publishedSpec.directionName, proposalId: publishedSpec.id },
      ipAddress: req.ip || "127.0.0.1",
      result: "success",
    });
    await db.flushPersistence();
    emitAdminNotificationChange();

    return res.json({
      success: true,
      proposedVisualIdentity: publishedSpec,
      artistDNA: updatedDna,
    });
  }
);

apiRouter.post(
  "/admin/workspaces/:workspaceId/creative-identity/corrections/:requestId/resolve",
  requireAuth,
  requireAdmin(["super_admin", "admin"]),
  async (req: AuthenticatedRequest, res: Response) => {
    const ws = db.getWorkspaceById(req.params.workspaceId);
    if (!ws) return res.status(404).json({ error: "Workspace not found" });
    const dna = db.getArtistDNA(ws.id);
    if (!dna) return res.status(404).json({ error: "Artist DNA not found" });

    const list = Array.isArray(dna.factualCorrectionRequests) ? dna.factualCorrectionRequests : [];
    const idx = list.findIndex((c) => c.id === req.params.requestId);
    if (idx === -1) return res.status(404).json({ error: "Correction request not found" });

    const status: "applied" | "dismissed" =
      req.body?.status === "dismissed" ? "dismissed" : "applied";
    const resolutionNote = String(req.body?.resolutionNote || "").trim().slice(0, 500);
    const now = new Date().toISOString();

    const targetItem = list[idx];
    const nextList = list.map((item, i) =>
      i === idx
        ? {
            ...item,
            status,
            resolvedBy: req.user!.email || req.user!.fullName,
            resolvedAt: now,
            ...(resolutionNote ? { resolutionNote } : {}),
          }
        : item
    );

    const patch: Record<string, any> = { factualCorrectionRequests: nextList };
    if (status === "applied" && req.body?.applyValue !== false) {
      const f = String(targetItem.field || "").toLowerCase();
      if (f === "stagename" || f === "stage name") patch.stageName = targetItem.requestedValue;
      else if (f === "artistname" || f === "artist name") patch.artistName = targetItem.requestedValue;
      else if (f === "location" || f === "country") patch.location = targetItem.requestedValue;
      else if (f === "bio" || f === "biography") {
        patch.bio = targetItem.requestedValue;
        patch.story = targetItem.requestedValue;
      }
    }

    const updatedDna = db.updateArtistDNA(ws.id, patch);
    db.createAdminAuditLog({
      adminUserId: req.user!.id,
      adminEmail: req.user!.email,
      adminName: req.user!.fullName,
      adminRole: req.user!.systemRole || "admin",
      action: "ADMIN_RESOLVE_DNA_CORRECTION",
      targetType: "workspace",
      targetId: ws.id,
      targetName: ws.name,
      details: { requestId: targetItem.id, field: targetItem.field, status },
      ipAddress: req.ip || "127.0.0.1",
      result: "success",
    });
    await db.flushPersistence();
    emitAdminNotificationChange();

    return res.json({ success: true, artistDNA: updatedDna });
  }
);

// 8. Workspace Status — Active / Archived / Suspended (Admin & Super Admin)
apiRouter.post(
  "/admin/workspaces/:workspaceId/status",
  requireAuth,
  requireAdmin(["super_admin", "admin"]),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const { status, reason } = req.body;
      if (!status || !["active", "archived", "suspended"].includes(status)) {
        return res.status(400).json({ error: "Status must be 'active', 'archived', or 'suspended'" });
      }

      const ws = db.getWorkspaceById(req.params.workspaceId);
      if (!ws) {
        return res.status(404).json({ error: "Workspace not found" });
      }

      const prevStatus = ws.status || "active";
      const updated = db.updateWorkspaceStatus(req.params.workspaceId, status, reason);
      if (!updated) {
        return res.status(500).json({ error: "Failed to update workspace status" });
      }

      // Audit Log
      db.createAdminAuditLog({
        adminUserId: req.user!.id,
        adminEmail: req.user!.email,
        adminName: req.user!.fullName,
        adminRole: req.user!.systemRole || "super_admin",
        action: "WORKSPACE_STATUS_CHANGED",
        targetType: "workspace",
        targetId: ws.id,
        targetName: ws.name,
        details: { previousStatus: prevStatus, newStatus: status, reason: reason || "No reason provided" },
        ipAddress: req.ip || "127.0.0.1",
        result: "success",
      });

      res.json({ success: true, message: `Workspace status updated to ${status}` });
    } catch (err: any) {
      console.error("[Admin Workspace Status Error]", err);
      res.status(500).json({ error: "Failed to update workspace status" });
    }
  }
);

// 8b. Workspace Membership Tier — Server-managed entitlement (Admin & Super Admin)
apiRouter.post(
  "/admin/workspaces/:workspaceId/membership",
  requireAuth,
  requireAdmin(["super_admin", "admin"]),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const { tier, reason, expiresAt } = req.body || {};
      if (tier !== "free" && tier !== "pro" && tier !== "premier") {
        return res.status(400).json({ error: "Membership tier must be 'free', 'pro', or 'premier'" });
      }

      const ws = db.getWorkspaceById(req.params.workspaceId);
      if (!ws) {
        return res.status(404).json({ error: "Workspace not found" });
      }

      const existingSub = db.getSubscriptionByWorkspace(ws.id);
      const rawPrevTier = (ws.settings as any)?.membershipTier;
      const prevTier = rawPrevTier === "premier" ? "premier" : rawPrevTier === "pro" ? "pro" : "free";
      const prevPlan = existingSub?.planCode || getDefaultCanonicalPlan(ws.identityType, prevTier);
      const prevStatus = existingSub?.status || "inactive";
      const targetPlan = getDefaultCanonicalPlan(ws.identityType, tier);
      const isPaidTier = tier === "pro" || tier === "premier";
      const cleanReason =
        typeof reason === "string" && reason.trim()
          ? reason.trim().slice(0, 500)
          : `Admin manual entitlement override (${prevTier} -> ${tier})`;
      const nowIso = new Date().toISOString();
      const validExp =
        typeof expiresAt === "string" && expiresAt.trim() && !Number.isNaN(new Date(expiresAt).getTime())
          ? new Date(expiresAt).toISOString()
          : undefined;

      const subscription = db.upsertWorkspaceSubscription(ws.id, {
        userId: ws.ownerId,
        planCode: targetPlan,
        tier,
        status: isPaidTier ? "active" : "cancelled",
        provider: existingSub?.provider || "manual",
        manualOverride:
          isPaidTier
            ? {
                tier,
                planCode: targetPlan,
                reason: cleanReason,
                grantedByUserId: req.user!.id,
                grantedByEmail: req.user!.email,
                grantedAt: nowIso,
                ...(validExp ? { expiresAt: validExp } : {}),
              }
            : null,
        cancelAtPeriodEnd: false,
      });

      const updated = db.updateWorkspaceMembershipTier(ws.id, tier);

      db.createBillingAuditLog({
        workspaceId: ws.id,
        subscriptionId: subscription.id,
        actorUserId: req.user!.id,
        actorEmail: req.user!.email,
        actorRole: req.user!.systemRole || "super_admin",
        action:
          tier === "premier"
            ? "ADMIN_MANUAL_PREMIER_OVERRIDE"
            : tier === "pro"
            ? "ADMIN_MANUAL_PRO_OVERRIDE"
            : "ADMIN_MANUAL_DOWNGRADE_FREE",
        previousPlan: prevPlan,
        newPlan: targetPlan,
        previousStatus: prevStatus,
        newStatus: subscription.status,
        reason: cleanReason,
        metadata: { previousTier: prevTier, newTier: tier, ...(validExp ? { expiresAt: validExp } : {}) },
      });

      db.createAdminAuditLog({
        adminUserId: req.user!.id,
        adminEmail: req.user!.email,
        adminName: req.user!.fullName,
        adminRole: req.user!.systemRole || "super_admin",
        action: "WORKSPACE_MEMBERSHIP_UPDATED",
        targetType: "workspace",
        targetId: ws.id,
        targetName: ws.name,
        details: { previousTier: prevTier, newTier: tier, reason: cleanReason },
        ipAddress: req.ip || "127.0.0.1",
        result: "success",
      });

      res.json({
        success: true,
        workspace: updated,
        subscription,
        entitlements: db.getWorkspaceEntitlements(ws.id, true),
      });
    } catch (err: any) {
      console.error("[Admin Workspace Membership Error]", err?.name || "AdminError");
      res.status(500).json({ error: "Failed to update workspace membership tier" });
    }
  }
);

// 9. Workspace Diagnostic Health Runner
apiRouter.post(
  "/admin/workspaces/:workspaceId/diagnostic",
  requireAuth,
  requireAdmin(["super_admin", "admin", "support"]),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const report = db.runWorkspaceDiagnostic(req.params.workspaceId);
      if (!report) {
        return res.status(404).json({ error: "Workspace not found" });
      }

      // Audit Log
      db.createAdminAuditLog({
        adminUserId: req.user!.id,
        adminEmail: req.user!.email,
        adminName: req.user!.fullName,
        adminRole: req.user!.systemRole || "super_admin",
        action: "WORKSPACE_DIAGNOSTIC_RUN",
        targetType: "workspace",
        targetId: report.workspaceId,
        targetName: report.workspaceName,
        details: `Diagnostic complete: overall health is ${report.overallHealth} with ${report.checks.length} checks run.`,
        ipAddress: req.ip || "127.0.0.1",
        result: "success",
      });

      res.json({ success: true, report });
    } catch (err: any) {
      console.error("[Admin Workspace Diagnostic Error]", err);
      res.status(500).json({ error: "Failed to run workspace diagnostic" });
    }
  }
);

// 10. Platform Unified Activity & Event Stream
apiRouter.get(
  "/admin/activity",
  requireAuth,
  requireAdmin(["super_admin", "admin", "support"]),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const { workspaceId, limit } = req.query;
      const activityLogs = db.getPlatformActivityLogs({
        workspaceId: workspaceId as string,
        limit: limit ? parseInt(limit as string, 10) : 100,
      });

      const auditLogs = db.getAdminAuditLogs({
        limit: limit ? parseInt(limit as string, 10) : 100,
      });

      res.json({ success: true, activityLogs, auditLogs });
    } catch (err: any) {
      console.error("[Admin Activity Error]", err);
      res.status(500).json({ error: "Failed to retrieve activity stream" });
    }
  }
);

// 11. Dedicated Admin Audit Log Query
apiRouter.get(
  "/admin/audit-logs",
  requireAuth,
  requireAdmin(["super_admin", "admin"]),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const { targetType, action, adminUserId, limit } = req.query;
      const logs = db.getAdminAuditLogs({
        targetType: targetType as string,
        action: action as string,
        adminUserId: adminUserId as string,
        limit: limit ? parseInt(limit as string, 10) : 100,
      });

      res.json({ success: true, logs, total: logs.length });
    } catch (err: any) {
      console.error("[Admin Audit Logs Error]", err);
      res.status(500).json({ error: "Failed to retrieve audit logs" });
    }
  }
);

// 12. Support Tickets — List & Search
apiRouter.get(
  "/admin/support/tickets",
  requireAuth,
  requireAdmin(["super_admin", "admin", "support"]),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const { status, priority, category } = req.query;
      const tickets = db.getSupportTickets({
        status: status as string,
        priority: priority as string,
        category: category as string,
      });

      res.json({ success: true, tickets, total: tickets.length });
    } catch (err: any) {
      console.error("[Admin Support Tickets Error]", err);
      res.status(500).json({ error: "Failed to retrieve support tickets" });
    }
  }
);

// 13. Support Ticket — Detail
apiRouter.get(
  "/admin/support/tickets/:ticketId",
  requireAuth,
  requireAdmin(["super_admin", "admin", "support"]),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const ticket = db.getSupportTicketById(req.params.ticketId);
      if (!ticket) {
        return res.status(404).json({ error: "Support ticket not found" });
      }

      res.json({ success: true, ticket });
    } catch (err: any) {
      console.error("[Admin Support Ticket Detail Error]", err);
      res.status(500).json({ error: "Failed to retrieve ticket details" });
    }
  }
);

// 14. Support Ticket — Update Status & Resolution Notes
apiRouter.post(
  "/admin/support/tickets/:ticketId",
  requireAuth,
  requireAdmin(["super_admin", "admin", "support"]),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const { status, resolutionNotes, assignedToAdmin, assignedAdminName } = req.body;
      const ticket = db.updateSupportTicket(req.params.ticketId, {
        ...(status && { status }),
        ...(resolutionNotes !== undefined && { resolutionNotes }),
        ...(assignedToAdmin && { assignedToAdmin }),
        ...(assignedAdminName && { assignedAdminName }),
      });

      if (!ticket) {
        return res.status(404).json({ error: "Support ticket not found" });
      }

      // Audit Log
      db.createAdminAuditLog({
        adminUserId: req.user!.id,
        adminEmail: req.user!.email,
        adminName: req.user!.fullName,
        adminRole: req.user!.systemRole || "support",
        action: "SUPPORT_TICKET_UPDATED",
        targetType: "support",
        targetId: ticket.id,
        targetName: ticket.ticketNumber,
        details: { status: ticket.status, assignedTo: ticket.assignedAdminName, notes: resolutionNotes },
        ipAddress: req.ip || "127.0.0.1",
        result: "success",
      });

      if (ticket.workspaceId && db.getWorkspaceById(ticket.workspaceId)) {
        void notificationService.emit({
          workspaceId: ticket.workspaceId,
          eventType: "support.ticket_updated",
          title: `Support Update (${ticket.ticketNumber}): ${ticket.subject}`,
          message:
            resolutionNotes?.trim() ||
            `Support ticket status moved to ${String(ticket.status).replace(/_/g, " ")}.`,
          category: "support",
          severity: ticket.status === "resolved" ? "low" : "medium",
          type: ticket.status === "resolved" ? "success" : "info",
          userId: ticket.userId,
          entityType: "support_ticket",
          entityId: ticket.id,
          entityTitle: ticket.subject,
          actionTab: "home",
          actionLabel: "Open Home",
          idempotencyKey: `support_upd:${ticket.id}:${ticket.status}:${Date.now()}`,
          channels: ["in_app"],
        });
      }

      res.json({ success: true, ticket });
    } catch (err: any) {
      console.error("[Admin Update Ticket Error]", err);
      res.status(500).json({ error: "Failed to update support ticket" });
    }
  }
);

// 15. Support Ticket — Create (User-Facing / Workspace Direct)
apiRouter.post(
  "/admin/support/tickets",
  requireAuth,
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const { workspaceId, category, priority, subject, message, diagnosticData } = req.body;
      if (!subject || !message) {
        return res.status(400).json({ error: "Subject and message are required" });
      }

      const targetWorkspaceId = workspaceId || req.user!.defaultWorkspaceId;
      const ws = targetWorkspaceId ? db.getWorkspaceById(targetWorkspaceId) : undefined;

      // Support tickets must be scoped to a workspace the requester can access.
      if (targetWorkspaceId && ws) {
        const accessible = db
          .getWorkspacesForUser(req.user!.id)
          .some((w) => w.id === targetWorkspaceId);
        if (!accessible) {
          return res.status(403).json({ error: "Forbidden: You do not have access to this workspace" });
        }
      }

      const ticket = db.createSupportTicket({
        workspaceId: ws?.id || "",
        workspaceName: ws?.name || "Workspace",
        userId: req.user!.id,
        userEmail: req.user!.email,
        userName: req.user!.fullName,
        category: category || "sync_error",
        priority: priority || "medium",
        subject,
        message,
        status: "open",
        diagnosticData,
      });

      res.status(201).json({ success: true, ticket });
    } catch (err: any) {
      console.error("[Create Support Ticket Error]", err);
      res.status(500).json({ error: "Failed to submit support ticket" });
    }
  }
);

// Live Admin Operational Notification Feed
apiRouter.get(
  "/admin/notifications",
  requireAuth,
  requireAdmin(["super_admin", "admin", "support"]),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const canAccessProduction = isFullSystemAdmin(req.user!.systemRole);
      const data = db.getAdminNotifications(req.user!.id, { canAccessProduction });
      const payload = { success: true, ...data };
      if (handleConditionalGet(req, res, payload)) return;
      res.json(payload);
    } catch (err: any) {
      console.error("[Admin Notifications Feed Error]", err);
      res.status(500).json({ error: "Failed to load admin notifications" });
    }
  }
);

// Live SSE Stream for Admin Notifications (header-authenticated, no token in URL)
apiRouter.get(
  "/admin/notifications/stream",
  requireAuth,
  requireAdmin(["super_admin", "admin", "support"]),
  (req: AuthenticatedRequest, res: Response) => {
    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Content-Encoding", "identity");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    res.setHeader("Vary", "Authorization");
    req.socket?.setTimeout?.(0);
    req.socket?.setNoDelay?.(true);
    res.flushHeaders?.();

    let closed = false;
    const flushable = res as Response & { flush?: () => void };
    const safeWrite = (chunk: string) => {
      if (closed || res.writableEnded || res.destroyed) return;
      try {
        res.write(chunk);
        flushable.flush?.();
      } catch {
        cleanup();
      }
    };

    const isServerless = isServerlessRuntime();
    safeWrite(isServerless ? "retry: 5000\n\n: connected\n\n" : "retry: 1000\n\n: connected\n\n");

    const unsubscribe = subscribeAdminNotifications(() => {
      safeWrite(`event: notifications\ndata: ${JSON.stringify({ ts: Date.now() })}\n\n`);
    });

    const heartbeat = setInterval(() => {
      safeWrite(": ping\n\n");
    }, 15000);
    heartbeat.unref?.();

    const recycleTimer = isServerless
      ? setTimeout(() => {
          safeWrite(`event: reconnect\ndata: ${JSON.stringify({ reason: "serverless_recycle" })}\n\n`);
          cleanup();
        }, SERVERLESS_SSE_MAX_DURATION_MS)
      : null;
    recycleTimer?.unref?.();

    const cleanup = () => {
      if (closed) return;
      closed = true;
      clearInterval(heartbeat);
      if (recycleTimer) clearTimeout(recycleTimer);
      unsubscribe();
      if (!res.writableEnded && !res.destroyed) {
        try {
          res.end();
        } catch {
          // ignore
        }
      }
    };

    req.on("aborted", cleanup);
    req.on("close", cleanup);
    res.on("close", cleanup);
  }
);

apiRouter.post(
  "/admin/notifications/read",
  requireAuth,
  requireAdmin(["super_admin", "admin", "support"]),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const { ids, all } = req.body || {};
      const canAccessProduction = isFullSystemAdmin(req.user!.systemRole);
      const unreadCount = db.markAdminNotificationsRead(
        req.user!.id,
        Array.isArray(ids) ? ids : undefined,
        Boolean(all),
        { canAccessProduction }
      );
      res.json({ success: true, unreadCount });
    } catch (err: any) {
      console.error("[Admin Notifications Read Error]", err);
      res.status(500).json({ error: "Failed to update admin notifications" });
    }
  }
);

// 22. Admin Notification & Outbox Telemetry HQ (Phase 8)
apiRouter.get(
  "/admin/notifications/health",
  requireAuth,
  requireAdmin(["super_admin", "admin", "support"]),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const health = notificationService.getAdminHealth();
      const outboxRecords = db.getAllNotificationOutboxRecords().slice(0, 100);
      res.json({ success: true, health, outboxRecords });
    } catch (err: any) {
      console.error("[Admin Notification Health Error]", err);
      res.status(500).json({ error: "Failed to retrieve notification telemetry" });
    }
  }
);

apiRouter.post(
  "/admin/notifications/retry",
  requireAuth,
  requireAdmin(["super_admin", "admin"]),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const result = await notificationService.retryFailedDeliveries();
      db.createAdminAuditLog({
        adminUserId: req.user!.id,
        adminEmail: req.user!.email,
        adminName: req.user!.fullName,
        adminRole: req.user!.systemRole || "admin",
        action: "NOTIFICATION_OUTBOX_RETRY",
        targetType: "system",
        targetId: "notification_outbox",
        targetName: "Notification Outbox",
        details: result as unknown as Record<string, any>,
        ipAddress: req.ip || "127.0.0.1",
        result: "success",
      });
      res.json({
        success: true,
        ...result,
        sent: result.succeeded,
        failed: result.deadLettered,
      });
    } catch (err: any) {
      console.error("[Admin Retry Deliveries Error]", err);
      res.status(500).json({ error: "Failed to retry outbox deliveries" });
    }
  }
);

apiRouter.post(
  "/admin/notifications/test",
  requireAuth,
  requireAdmin(["super_admin", "admin"]),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const recipientGuard = resolveAuthorizedTestEmailRecipient(req.body?.to);
      if (recipientGuard.ok === false) {
        return res.status(recipientGuard.status).json({
          error: recipientGuard.error,
          code: recipientGuard.code,
        });
      }
      const requestedTo = recipientGuard.recipient;
      const rendered = buildTransactionalEmail({
        eventType: "security.admin_action",
        title: "KeedoHub Resend Diagnostic Test",
        message:
          "This is a diagnostic transactional email sent from KeedoHub Admin to verify Resend configuration and delivery.",
        recipientName: req.user!.fullName || "Administrator",
        actionUrl: emailDeliveryService.getConfig().appBaseUrl || null,
        actionLabel: "Open KeedoHub",
      });
      const sendResult = await emailDeliveryService.sendEmail({
        to: requestedTo,
        subject: rendered.subject,
        text: rendered.text,
        html: rendered.html,
        idempotencyKey: `admin_email_test:${req.user!.id}:${Date.now()}`,
        metadata: { eventType: "security.admin_action", triggeredBy: req.user!.id },
      });

      db.createAdminAuditLog({
        adminUserId: req.user!.id,
        adminEmail: req.user!.email,
        adminName: req.user!.fullName,
        adminRole: req.user!.systemRole || "admin",
        action: "NOTIFICATION_TEST_EMAIL",
        targetType: "system",
        targetId: "email_delivery",
        targetName: sendResult.deliveredTo || requestedTo,
        details: {
          provider: sendResult.provider,
          status: sendResult.status,
          isTestMode: Boolean(sendResult.isTestMode),
          messageId: sendResult.messageId || null,
          error: sendResult.error || null,
        },
        ipAddress: req.ip || "127.0.0.1",
        result: sendResult.success ? "success" : "failed",
      });

      res.status(sendResult.success ? 200 : 502).json({
        success: sendResult.success,
        result: sendResult,
        readiness: emailDeliveryService.getReadiness(),
      });
    } catch (err: any) {
      console.error("[Admin Test Email Error]", err?.message || err);
      res.status(500).json({ error: "Failed to run email delivery test" });
    }
  }
);

// 16. Feature Flags — List
apiRouter.get(
  "/admin/feature-flags",
  requireAuth,
  requireAdmin(["super_admin", "admin", "support"]),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const flags = db.getFeatureFlags();
      res.json({ success: true, flags });
    } catch (err: any) {
      console.error("[Admin Feature Flags List Error]", err);
      res.status(500).json({ error: "Failed to retrieve feature flags" });
    }
  }
);

// 17. Feature Flags — Update (Admin & Super Admin)
apiRouter.post(
  "/admin/feature-flags/:flagId",
  requireAuth,
  requireAdmin(["super_admin", "admin"]),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const { enabled, rolloutPercentage, allowedIdentities } = req.body;
      const updated = db.updateFeatureFlag(req.params.flagId, {
        ...(enabled !== undefined && { enabled }),
        ...(rolloutPercentage !== undefined && { rolloutPercentage: Math.max(0, Math.min(100, rolloutPercentage)) }),
        ...(allowedIdentities !== undefined && { allowedIdentities }),
        updatedBy: req.user!.id,
      });

      if (!updated) {
        return res.status(404).json({ error: "Feature flag not found" });
      }

      // Audit Log
      db.createAdminAuditLog({
        adminUserId: req.user!.id,
        adminEmail: req.user!.email,
        adminName: req.user!.fullName,
        adminRole: req.user!.systemRole || "super_admin",
        action: "FEATURE_FLAG_UPDATED",
        targetType: "feature_flag",
        targetId: updated.id,
        targetName: updated.name,
        details: { enabled: updated.enabled, rolloutPercentage: updated.rolloutPercentage },
        ipAddress: req.ip || "127.0.0.1",
        result: "success",
      });

      res.json({ success: true, flag: updated });
    } catch (err: any) {
      console.error("[Admin Update Feature Flag Error]", err);
      res.status(500).json({ error: "Failed to update feature flag" });
    }
  }
);

// 18. Platform Settings — Get
apiRouter.get(
  "/admin/settings",
  requireAuth,
  requireAdmin(["super_admin", "admin", "support"]),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const settings = db.getPlatformSettings();
      res.json({ success: true, settings });
    } catch (err: any) {
      console.error("[Admin Get Settings Error]", err);
      res.status(500).json({ error: "Failed to retrieve platform settings" });
    }
  }
);

// 19. Platform Settings — Update (Super Admin Only)
apiRouter.post(
  "/admin/settings",
  requireAuth,
  requireAdmin(["super_admin"]),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const {
        maintenanceMode,
        maintenanceMessage,
        allowNewSignups,
        systemNoticeBanner,
        maxUploadSizeMb,
        aiRateLimitPerMin,
        auditRetentionDays,
      } = req.body;

      const updated = db.updatePlatformSettings({
        ...(maintenanceMode !== undefined && { maintenanceMode }),
        ...(maintenanceMessage !== undefined && { maintenanceMessage }),
        ...(allowNewSignups !== undefined && { allowNewSignups }),
        ...(systemNoticeBanner !== undefined && { systemNoticeBanner }),
        ...(maxUploadSizeMb !== undefined && { maxUploadSizeMb }),
        ...(aiRateLimitPerMin !== undefined && { aiRateLimitPerMin }),
        ...(auditRetentionDays !== undefined && { auditRetentionDays }),
        updatedBy: req.user!.id,
      });

      // Audit Log
      db.createAdminAuditLog({
        adminUserId: req.user!.id,
        adminEmail: req.user!.email,
        adminName: req.user!.fullName,
        adminRole: "super_admin",
        action: "PLATFORM_SETTINGS_UPDATED",
        targetType: "system",
        targetId: "global_settings",
        targetName: "Platform Settings",
        details: {
          maintenanceMode: updated.maintenanceMode,
          allowNewSignups: updated.allowNewSignups,
          maxUploadSizeMb: updated.maxUploadSizeMb,
          aiRateLimitPerMin: updated.aiRateLimitPerMin,
        },
        ipAddress: req.ip || "127.0.0.1",
        result: "success",
      });

      res.json({ success: true, settings: updated });
    } catch (err: any) {
      console.error("[Admin Update Settings Error]", err);
      res.status(500).json({ error: "Failed to update platform settings" });
    }
  }
);

// 20. Prune Unused Demo Accounts & Workspaces (Super Admin Only)
apiRouter.post(
  "/admin/maintenance/prune-demos",
  requireAuth,
  requireAdmin(["super_admin"]),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const result = db.pruneUnusedDemoAccounts();
      db.createAdminAuditLog({
        adminUserId: req.user!.id,
        adminEmail: req.user!.email,
        adminName: req.user!.fullName,
        adminRole: req.user!.systemRole || "super_admin",
        action: "PRUNE_UNUSED_DEMOS",
        targetType: "system",
        targetId: "demos",
        targetName: "Unused Demo Accounts & Workspaces",
        details: result,
        ipAddress: req.ip || "127.0.0.1",
        result: "success",
      });
      res.json({
        success: true,
        ...result,
        message: `Successfully pruned ${result.prunedUsers} unused demo account(s) and ${result.prunedWorkspaces} workspace(s).`,
      });
    } catch (err: any) {
      console.error("[Prune Demos Error]", err);
      res.status(500).json({ error: "Failed to prune unused demo accounts" });
    }
  }
);

// 20. System Health & Deep Telemetry
apiRouter.get(
  "/admin/system/health",
  requireAuth,
  requireAdmin(["super_admin", "admin", "support"]),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const stats = db.getAdminOverviewStats();

      // Report configured state + cached verification/circuit status without firing paid generation calls on page load
      const providerSummary = getGeminiProviderSummary();
      const { aiStatus, aiLatencyMs: aiLatency } = getGeminiHealthCheckSnapshot(providerSummary.configured);
      const aiProvidersStatus = getAiProvidersStatusSnapshot(providerSummary);
      const openAiRuntime = aiProvidersStatus.providers.find((p) => p.provider === "openai");

      const store = getDatabaseStore();
      const prodConfig = validateProductionConfig();
      const audioReadiness = getAudioStorageReadiness();
      const emailHealth = notificationService.getAdminHealth();
      const paymentStatuses = getPaymentProviderStatuses();
      const seoCfg = db.getSeoConfig();
      const brandKit = db.getBrandRoomBrandKit();

      const deploymentBlockers: Array<{ id: string; label: string; detail: string; severity: "blocker" | "warning" }> = [];
      if (prodConfig.summary.persistenceEngine !== "postgres") {
        deploymentBlockers.push({
          id: "db_postgres",
          label: "PostgreSQL Database (DATABASE_URL)",
          detail: "Currently running local JSON fallback; production requires PostgreSQL (DATABASE_URL & DB_ENGINE=postgres).",
          severity: "blocker",
        });
      }
      if (!audioReadiness.configuredSecret) {
        deploymentBlockers.push({
          id: "audio_signing_secret",
          label: "Durable Signing Secret (KEEDOHUB_AUDIO_SIGNING_SECRET / SESSION_SECRET)",
          detail: "Ephemeral signing secret active; configure a >= 32-character secret for production stability.",
          severity: "blocker",
        });
      }
      if (!prodConfig.summary.appBaseUrlValid) {
        deploymentBlockers.push({
          id: "app_base_url",
          label: "Canonical HTTPS App Base URL (APP_BASE_URL)",
          detail: "APP_BASE_URL is unset or non-HTTPS; required for verified payment callbacks and canonical origins.",
          severity: "blocker",
        });
      }
      if (!prodConfig.summary.privateAudioDirConfigured) {
        deploymentBlockers.push({
          id: "audio_persistent_volume",
          label: "Persistent Audio Mount (KEEDOHUB_PRIVATE_AUDIO_DIR)",
          detail: "Defaulting to local storage directory; ensure a persistent POSIX volume mount or object store in production containers.",
          severity: "warning",
        });
      }
      if (!brandKit.emailConfirmedByOwner) {
        deploymentBlockers.push({
          id: "owner_email_confirmation",
          label: "Owner Official Email Confirmation",
          detail: "Brand Kit email (official_keedohub@gmail.com) is pending owner verification and suppressed from public pages.",
          severity: "warning",
        });
      }

      const codeVerifiedControls = [
        "scrypt authentication, session revocation & super_admin/admin/support RBAC isolation",
        "Strict Artist vs Brand workspace boundary & Cover-First Milestone 1 guards",
        "Monotonic 1:1 request-to-production lifecycle with internal QC & confidential proof stripping",
        "Confined Private Audio Vault with HMAC-SHA256 Range streaming",
        "Scoped CSP (script-src allowlist), conditional HSTS & payload size limits",
        "Server-authoritative billing entitlements with Paystack webhook HMAC-SHA512 verification",
        "Portfolio clientApproval & confidentiality guards + dynamic /robots.txt & /sitemap.xml",
      ];

      const optionalOwnerIntegrations = [
        {
          id: "gemini_ai",
          label: "Gemini AI (GEMINI_API_KEY)",
          configured: prodConfig.summary.geminiConfigured,
          detail: prodConfig.summary.geminiConfigured
            ? `Key present (${providerSummary.activeTextModel}) — status=${aiStatus}`
            : "Unset — deterministic editorial engines handle AI workflows",
        },
        {
          id: "openai_fallback",
          label: "OpenAI Optional Fallback (OPENAI_API_KEY)",
          configured: Boolean(openAiRuntime?.configured),
          detail: openAiRuntime?.configured
            ? `${openAiRuntime.enabled ? "Enabled" : "Disabled"} (${openAiRuntime.models.text}) — circuit=${openAiRuntime.circuitState}`
            : "Unset — optional text/JSON fallback disabled",
        },
        {
          id: "transactional_email",
          label: "Email Delivery (Resend)",
          configured: emailHealth.providerReadiness === "ready" || emailHealth.providerReadiness === "test_mode",
          detail:
            emailHealth.providerReadiness === "ready"
              ? `Resend live mode (${emailHealth.fromAddress})`
              : emailHealth.providerReadiness === "test_mode"
              ? `Resend test mode (${emailHealth.fromAddress} → EMAIL_TEST_RECIPIENT)`
              : emailHealth.issues?.[0] || `Outbox mode=${emailHealth.mode} (external delivery disabled)`,
        },
        {
          id: "paystack",
          label: "Paystack Checkout (PAYSTACK_SECRET_KEY)",
          configured: Boolean(paymentStatuses.find((p) => p.provider === "paystack")?.configured),
          detail:
            paymentStatuses.find((p) => p.provider === "paystack")?.summary ||
            "PAYSTACK_SECRET_KEY unset",
        },
        {
          id: "seo_search_tokens",
          label: "Google Search Console & GA4",
          configured: Boolean((seoCfg.googleSiteVerification || "").trim() && (seoCfg.ga4MeasurementId || "").trim()),
          detail: `GSC=${seoCfg.googleSiteVerification ? "set" : "unset"}, GA4=${
            seoCfg.ga4MeasurementId ? seoCfg.ga4MeasurementId : "unset"
          }`,
        },
      ];

      res.json({
        success: true,
        health: {
          ...stats.systemHealth,
          dbEngine: store.kind,
          dbLabel: store.label,
          aiStatus,
          activeTextModel: providerSummary.activeTextModel,
          aiLatencyMs: aiLatency,
          timestamp: new Date().toISOString(),
          productionReadiness: {
            runtimeMode: prodConfig.mode,
            strictProductionReady: prodConfig.strictProductionReady,
            errors: prodConfig.errors,
            warnings: prodConfig.warnings,
            codeVerifiedControls,
            deploymentBlockers,
            optionalOwnerIntegrations,
          },
        },
      });
    } catch (err: any) {
      console.error("[Admin System Health Error]", err);
      res.status(500).json({ error: "Failed to retrieve system health" });
    }
  }
);

// 21. (Removed) Demo Role Switcher — privilege-escalation backdoor removed
// for production. Role changes must go through controlled admin endpoints
// guarded by requireAdmin with full audit logging.

// ==========================================
// EXTERNAL INTEGRATION FRAMEWORK (PHASE: LAUNCH READINESS)
// ==========================================

apiRouter.get(
  "/workspaces/:workspaceId/integrations",
  requireAuth,
  requireWorkspaceAccess,
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const { workspaceId } = req.params;
      const connections = serverIntegrationService.getConnections(workspaceId);
      const capabilities = serverIntegrationService.getCapabilities();
      res.json({ connections, capabilities });
    } catch (err: any) {
      res.status(500).json({ error: "Failed to fetch workspace integrations" });
    }
  }
);

apiRouter.post(
  "/workspaces/:workspaceId/integrations/connect",
  requireAuth,
  requireWorkspaceAccess,
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const { workspaceId } = req.params;
      if (!canManageWorkspace(req.user!, workspaceId)) {
        return res.status(403).json({ error: "Forbidden: Only workspace owners or admins can connect integrations" });
      }
      const connection = serverIntegrationService.saveConnection(workspaceId, req.body);
      res.json({
        connection,
        message: "Connector metadata saved. Live sync remains disabled until external OAuth/API credentials are configured.",
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message || "Failed to connect provider" });
    }
  }
);

apiRouter.post(
  "/workspaces/:workspaceId/integrations/:connectionId/disconnect",
  requireAuth,
  requireWorkspaceAccess,
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const { workspaceId, connectionId } = req.params;
      if (!canManageWorkspace(req.user!, workspaceId)) {
        return res.status(403).json({ error: "Forbidden: Only workspace owners or admins can disconnect integrations" });
      }
      const success = serverIntegrationService.disconnect(workspaceId, connectionId);
      if (!success) {
        return res.status(404).json({ error: "Integration connection not found" });
      }
      res.json({ success: true, message: "Connector metadata disabled safely." });
    } catch (err: any) {
      res.status(500).json({ error: "Failed to disconnect provider" });
    }
  }
);

apiRouter.post(
  "/workspaces/:workspaceId/integrations/:connectionId/reconnect",
  requireAuth,
  requireWorkspaceAccess,
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const { workspaceId, connectionId } = req.params;
      if (!canManageWorkspace(req.user!, workspaceId)) {
        return res.status(403).json({ error: "Forbidden: Only workspace owners or admins can reconnect integrations" });
      }
      const connection = serverIntegrationService.reconnect(workspaceId, connectionId);
      if (!connection) {
        return res.status(404).json({ error: "Integration connection not found" });
      }
      res.json({
        connection,
        message: "Connector metadata re-enabled. External OAuth/API credentials are required for live sync.",
      });
    } catch (err: any) {
      res.status(500).json({ error: "Failed to reconnect provider" });
    }
  }
);

apiRouter.post(
  "/workspaces/:workspaceId/integrations/:connectionId/test",
  requireAuth,
  requireWorkspaceAccess,
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const { workspaceId, connectionId } = req.params;
      if (!canEditWorkspaceContent(req.user!, workspaceId)) {
        return res.status(403).json({ error: "Forbidden: Insufficient permissions to run integration diagnostics" });
      }
      const result = serverIntegrationService.testConnection(workspaceId, connectionId);
      res.json(result);
    } catch (err: any) {
      res.status(500).json({ error: "Failed to run diagnostics" });
    }
  }
);

apiRouter.post(
  "/workspaces/:workspaceId/integrations/:connectionId/sync",
  requireAuth,
  requireWorkspaceAccess,
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const { workspaceId, connectionId } = req.params;
      if (!canEditWorkspaceContent(req.user!, workspaceId)) {
        return res.status(403).json({ error: "Forbidden: Insufficient permissions to trigger integration sync" });
      }
      const result = serverIntegrationService.syncConnection(workspaceId, connectionId);
      res.json(result);
    } catch (err: any) {
      res.status(500).json({ error: err.message || "Failed to sync provider data" });
    }
  }
);

apiRouter.get(
  "/workspaces/:workspaceId/integrations/logs",
  requireAuth,
  requireWorkspaceAccess,
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const { workspaceId } = req.params;
      const logs = serverIntegrationService.getSyncLogs(workspaceId);
      res.json({ logs });
    } catch (err: any) {
      res.status(500).json({ error: "Failed to fetch sync logs" });
    }
  }
);

apiRouter.get(
  "/workspaces/:workspaceId/integrations/health",
  requireAuth,
  requireWorkspaceAccess,
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const { workspaceId } = req.params;
      const health = serverIntegrationService.getHealth(workspaceId);
      const capabilities = serverIntegrationService.getCapabilities();
      res.json({ health, capabilities });
    } catch (err: any) {
      res.status(500).json({ error: "Failed to calculate integration health" });
    }
  }
);

registerConnectedMusicRoutes(apiRouter, {
  requireAuth,
  requireWorkspaceAccess,
  requireWorkspaceIdentity,
  requireAdmin,
  canManageWorkspace,
  canEditWorkspaceContent,
});

registerMusicIntelligenceRoutes(apiRouter, {
  requireAuth,
  requireWorkspaceAccess,
  requireWorkspaceIdentity,
  requireAdmin,
  canEditWorkspaceContent,
});

registerBillingRoutes(apiRouter, {
  requireAuth,
  requireWorkspaceAccess,
  requireAdmin,
  canManageWorkspace,
  authRateLimit,
});

// ==========================================
// PHASE 12: PUBLIC BLOG & CMS + INTEGRATIONS SUMMARY
// ==========================================

apiRouter.get("/public/blog", (_req: Request, res: Response) => {
  const posts = db.getCmsBlogPosts(true);
  const ps = db.getPlatformSettings();
  res.json({
    success: true,
    posts,
    systemNoticeBanner: ps.systemNoticeBanner?.enabled ? ps.systemNoticeBanner : null,
  });
});

apiRouter.get(
  "/admin/integrations/summary",
  requireAuth,
  requireAdmin(["super_admin", "admin", "support"]),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const paymentProviders = getPaymentProviderStatuses();
      const aiProvider = getGeminiProviderSummary();
      const aiProviders = getAiProvidersStatusSnapshot(aiProvider);
      const emailHealth = notificationService.getAdminHealth();
      const outboxRecords = db.getAllNotificationOutboxRecords().slice(0, 100);
      const connectedMusic = musicConnectionManager.getAdminDiagnostics(req);
      res.json({
        success: true,
        summary: {
          paymentProviders,
          aiProvider,
          aiProviders,
          emailHealth,
          outboxRecords,
          connectedMusic,
          socialAutoPublishSupported: false,
          socialAutoPublishNote:
            "Automated social posting requires platform OAuth credentials per destination; Brand Room tracks verified exports and manual schedule/live URLs.",
        },
      });
    } catch (err: any) {
      console.error("[Admin Integrations Summary Error]", err);
      res.status(500).json({ error: "Failed to load platform integrations summary" });
    }
  }
);

// Provider-Independent AI Governance (Admin HQ — Read for Support, Mutate for Admin/Super Admin)
apiRouter.get(
  "/admin/ai/providers/status",
  requireAuth,
  requireAdmin(["super_admin", "admin", "support"]),
  (_req: AuthenticatedRequest, res: Response) => {
    try {
      const status = getAiProvidersStatusSnapshot(getGeminiProviderSummary());
      res.json({ success: true, ...status });
    } catch (err: any) {
      console.error("[Admin AI Providers Status Error]", err?.name || "AIError");
      res.status(500).json({ error: "Failed to load AI provider status" });
    }
  }
);

apiRouter.put(
  "/admin/ai/providers/config",
  requireAuth,
  requireAdmin(["super_admin", "admin"]),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const body = req.body || {};
      const updates: Record<string, any> = {};

      if (body.openAiFallbackEnabled !== undefined) {
        if (typeof body.openAiFallbackEnabled !== "boolean") {
          return res.status(400).json({ error: "openAiFallbackEnabled must be a boolean." });
        }
        updates.openAiFallbackEnabled = body.openAiFallbackEnabled;
      }
      if (body.allowFallbackOnQuotaExhausted !== undefined) {
        if (typeof body.allowFallbackOnQuotaExhausted !== "boolean") {
          return res.status(400).json({ error: "allowFallbackOnQuotaExhausted must be a boolean." });
        }
        updates.allowFallbackOnQuotaExhausted = body.allowFallbackOnQuotaExhausted;
      }
      if (body.allowFallbackOnBillingErrors !== undefined) {
        if (typeof body.allowFallbackOnBillingErrors !== "boolean") {
          return res.status(400).json({ error: "allowFallbackOnBillingErrors must be a boolean." });
        }
        updates.allowFallbackOnBillingErrors = body.allowFallbackOnBillingErrors;
      }
      if (body.allowedFallbackTaskIds !== undefined) {
        if (!Array.isArray(body.allowedFallbackTaskIds)) {
          return res.status(400).json({ error: "allowedFallbackTaskIds must be an array." });
        }
        updates.allowedFallbackTaskIds = body.allowedFallbackTaskIds
          .map((t: unknown) => String(t || "").trim())
          .filter((t: string) => isValidAiTaskId(t))
          .slice(0, 60);
      }
      if (body.disabledFallbackTaskIds !== undefined) {
        if (!Array.isArray(body.disabledFallbackTaskIds)) {
          return res.status(400).json({ error: "disabledFallbackTaskIds must be an array." });
        }
        updates.disabledFallbackTaskIds = body.disabledFallbackTaskIds
          .map((t: unknown) => String(t || "").trim())
          .filter((t: string) => isValidAiTaskId(t))
          .slice(0, 60);
      }
      if (body.maxPrimaryRetries !== undefined) {
        const n = Number(body.maxPrimaryRetries);
        if (!Number.isFinite(n) || n < 0 || n > 2) {
          return res.status(400).json({ error: "maxPrimaryRetries must be between 0 and 2." });
        }
        updates.maxPrimaryRetries = Math.floor(n);
      }
      if (body.cooldownSeconds !== undefined) {
        const n = Number(body.cooldownSeconds);
        if (!Number.isFinite(n) || n < 15 || n > 600) {
          return res.status(400).json({ error: "cooldownSeconds must be between 15 and 600." });
        }
        updates.cooldownSeconds = Math.floor(n);
      }
      if (body.requestTimeoutMs !== undefined) {
        const n = Number(body.requestTimeoutMs);
        if (!Number.isFinite(n) || n < 5000 || n > 45000) {
          return res.status(400).json({ error: "requestTimeoutMs must be between 5000 and 45000." });
        }
        updates.requestTimeoutMs = Math.floor(n);
      }

      const config = db.updateAiProviderConfig(updates, req.user!.id);
      await db.flushPersistence();

      db.createAdminAuditLog({
        adminUserId: req.user!.id,
        adminEmail: req.user!.email,
        adminName: req.user!.fullName,
        adminRole: req.user!.systemRole === "super_admin" ? "super_admin" : "admin",
        action: "AI_PROVIDER_CONFIG_UPDATED",
        targetType: "system",
        targetId: "ai_providers",
        targetName: "AI Provider Governance",
        details: {
          openAiFallbackEnabled: config.openAiFallbackEnabled,
          allowFallbackOnQuotaExhausted: config.allowFallbackOnQuotaExhausted,
          allowFallbackOnBillingErrors: config.allowFallbackOnBillingErrors,
          maxPrimaryRetries: config.maxPrimaryRetries,
          cooldownSeconds: config.cooldownSeconds,
          requestTimeoutMs: config.requestTimeoutMs,
          allowedTaskCount: config.allowedFallbackTaskIds?.length ?? null,
          disabledTaskCount: config.disabledFallbackTaskIds?.length ?? 0,
        },
        ipAddress: req.ip || "127.0.0.1",
        result: "success",
      });

      const snapshot = getAiProvidersStatusSnapshot(getGeminiProviderSummary());
      res.json({ success: true, ...snapshot });
    } catch (err: any) {
      console.error("[Admin AI Provider Config Error]", err?.name || "AIError");
      res.status(500).json({ error: "Failed to update AI provider governance config" });
    }
  }
);

apiRouter.post(
  "/admin/ai/providers/test",
  requireAuth,
  requireAdmin(["super_admin", "admin"]),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const rawTarget = String(req.body?.provider || "all").trim();
      const target: "all" | "google_gemini" | "openai" =
        rawTarget === "google_gemini" || rawTarget === "openai" ? rawTarget : "all";
      const results = await testAiProviderConnectivity(target);

      db.createAdminAuditLog({
        adminUserId: req.user!.id,
        adminEmail: req.user!.email,
        adminName: req.user!.fullName,
        adminRole: req.user!.systemRole === "super_admin" ? "super_admin" : "admin",
        action: "AI_PROVIDER_CONNECTIVITY_TEST",
        targetType: "system",
        targetId: target,
        targetName: "AI Provider Connectivity Check",
        details: {
          geminiOk: results.google_gemini?.ok ?? null,
          openAiOk: results.openai?.ok ?? null,
        },
        ipAddress: req.ip || "127.0.0.1",
        result: "success",
      });

      const snapshot = getAiProvidersStatusSnapshot(getGeminiProviderSummary());
      res.json({ success: true, results, ...snapshot });
    } catch (err: any) {
      console.error("[Admin AI Connectivity Test Error]", err?.name || "AIError");
      res.status(500).json({ error: "Failed to run AI provider connectivity check" });
    }
  }
);

apiRouter.get(
  "/admin/cms/blog",
  requireAuth,
  requireAdmin(["super_admin", "admin", "support"]),
  (_req: AuthenticatedRequest, res: Response) => {
    const posts = db.getCmsBlogPosts(false);
    res.json({ success: true, posts, total: posts.length });
  }
);

apiRouter.post(
  "/admin/cms/blog",
  requireAuth,
  requireAdmin(["super_admin", "admin"]),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const body = req.body || {};
      const titleCheck = validateBoundedString(body.title, "title", { required: true, minLength: 4, maxLength: 180 });
      if (!titleCheck.ok) return res.status(400).json({ error: titleCheck.error });
      const subCheck = validateBoundedString(body.subtitle, "subtitle", { required: true, minLength: 4, maxLength: 280 });
      if (!subCheck.ok) return res.status(400).json({ error: subCheck.error });

      const pillar = ["artist", "brand", "creative_intelligence"].includes(body.pillar)
        ? (body.pillar as "artist" | "brand" | "creative_intelligence")
        : "artist";
      const pillarLabel =
        validateBoundedString(body.pillarLabel, "pillarLabel", { maxLength: 60 }).value ||
        (pillar === "artist"
          ? "Artist Operating System"
          : pillar === "brand"
          ? "Brand Operating System"
          : "Creative Intelligence");
      const thumb = ["release", "dsp", "brand", "ai"].includes(body.thumbnailSvg)
        ? (body.thumbnailSvg as "release" | "dsp" | "brand" | "ai")
        : pillar === "brand"
        ? "brand"
        : pillar === "creative_intelligence"
        ? "ai"
        : "release";

      const rawAuthor = body.author && typeof body.author === "object" ? body.author : {};
      const authorName = validateBoundedString(rawAuthor.name, "author.name", { maxLength: 80 }).value || req.user!.fullName;
      const authorRole = validateBoundedString(rawAuthor.role, "author.role", { maxLength: 80 }).value || "Keedohub Editorial";
      const initials =
        authorName
          .split(/\s+/)
          .filter(Boolean)
          .slice(0, 2)
          .map((part) => part[0]?.toUpperCase() || "")
          .join("") || "KH";

      const content = Array.isArray(body.content)
        ? body.content.map((p: unknown) => String(p || "").trim()).filter(Boolean).slice(0, 20)
        : [subCheck.value];
      const takeaways = Array.isArray(body.takeaways)
        ? body.takeaways.map((t: unknown) => String(t || "").trim()).filter(Boolean).slice(0, 10)
        : [];
      const tags = Array.isArray(body.tags)
        ? body.tags.map((t: unknown) => String(t || "").trim()).filter(Boolean).slice(0, 8)
        : [];

      const slugBase = titleCheck.value
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 72);

      const validFranchiseIds = new Set<string>(CULTURE_FRANCHISES.map((f) => f.id));
      const validStages = new Set<string>(EDITORIAL_STAGES);
      const validContentTypes = new Set<string>(CULTURE_CONTENT_TYPES);
      const validCovers = new Set<string>([
        "lead_release",
        "creative_autopsy",
        "next_up",
        "creative_futures",
        "brand_architecture",
      ]);

      const franchise = validFranchiseIds.has(String(body.franchise))
        ? body.franchise
        : pillar === "brand"
        ? "fix_this_brand"
        : pillar === "creative_intelligence"
        ? "creative_futures"
        : "next_up";

      const explicitStatus = body.status === "draft" ? "draft" : "published";
      const editorialStage = validStages.has(String(body.editorialStage))
        ? body.editorialStage
        : explicitStatus === "published"
        ? "published"
        : "draft";
      const contentType = validContentTypes.has(String(body.contentType))
        ? body.contentType
        : "education";
      const coverImageKey = validCovers.has(String(body.coverImageKey))
        ? body.coverImageKey
        : pillar === "brand"
        ? "brand_architecture"
        : pillar === "creative_intelligence"
        ? "creative_futures"
        : "lead_release";

      const coverUrlCheck = sanitizeBlogCoverUrl(body.coverImageUrl);
      if (!coverUrlCheck.ok) {
        return res.status(400).json({ error: coverUrlCheck.error || "Invalid coverImageUrl" });
      }
      const validThumbnailStyles = new Set(["auto", "generated", "editorial_photo"]);
      const thumbnailStyle = validThumbnailStyles.has(String(body.thumbnailStyle))
        ? (body.thumbnailStyle as "auto" | "generated" | "editorial_photo")
        : "auto";
      const coverCaption = body.coverCaption ? sanitizePlainText(body.coverCaption, 220) : undefined;

      const post = db.createCmsBlogPost({
        slug: validateBoundedString(body.slug, "slug", { maxLength: 90 }).value || slugBase || `article-${Date.now()}`,
        pillar,
        pillarLabel,
        title: sanitizePlainText(titleCheck.value, 180),
        subtitle: sanitizePlainText(subCheck.value, 280),
        readTime: validateBoundedString(body.readTime, "readTime", { maxLength: 30 }).value || "5 min read",
        publishedAt:
          validateBoundedString(body.publishedAt, "publishedAt", { maxLength: 40 }).value ||
          new Date().toLocaleDateString("en-US", { month: "long", year: "numeric" }),
        thumbnailSvg: thumb,
        author: { name: "KeedoHub", role: "Editorial", initials: "KH" },
        tags: tags.map((t: string) => sanitizePlainText(t, 40)).filter(Boolean),
        excerpt: sanitizePlainText(validateBoundedString(body.excerpt, "excerpt", { maxLength: 500 }).value || subCheck.value, 500),
        content: (content.length > 0 ? content : [subCheck.value]).map((p: string) => sanitizeMultilineText(p, 4000)).filter(Boolean),
        takeaways: takeaways.map((t: string) => sanitizePlainText(t, 280)).filter(Boolean),
        ctaText:
          sanitizePlainText(validateBoundedString(body.ctaText, "ctaText", { maxLength: 100 }).value, 100) ||
          (pillar === "brand" ? "Open Brand Workspace" : "Launch Artist Workspace"),
        ctaAction: body.ctaAction === "brand_signup" || pillar === "brand" ? "brand_signup" : "artist_signup",
        status: explicitStatus,
        franchise,
        editorialStage,
        contentType,
        featured: Boolean(body.featured),
        coverImageKey,
        coverImageUrl: coverUrlCheck.url || undefined,
        coverCaption: coverCaption || undefined,
        thumbnailStyle,
        viewCount: 0,
        uniqueViewCount: 0,
        scheduledFor: typeof body.scheduledFor === "string" && body.scheduledFor ? body.scheduledFor : undefined,
        expiresAt: typeof body.expiresAt === "string" && body.expiresAt ? body.expiresAt : undefined,
        lastVerifiedAt:
          typeof body.lastVerifiedAt === "string" && body.lastVerifiedAt
            ? body.lastVerifiedAt
            : new Date().toISOString(),
        sources: buildSourceCitationList(body.sources),
        seoTitle: body.seoTitle ? sanitizePlainText(body.seoTitle, 120) : undefined,
        seoDescription: body.seoDescription ? sanitizePlainText(body.seoDescription, 220) : undefined,
        relatedSlugs: Array.isArray(body.relatedSlugs)
          ? body.relatedSlugs.map((s: unknown) => sanitizePlainText(s, 90)).filter(Boolean)
          : undefined,
        linkedToolId: typeof body.linkedToolId === "string" ? (body.linkedToolId as any) : undefined,
        sourceOrigin:
          body.sourceOrigin === "ai_assisted_human_reviewed" ? "ai_assisted_human_reviewed" : "editorial",
        updatedBy: req.user!.id,
      });

      db.createAdminAuditLog({
        adminUserId: req.user!.id,
        adminEmail: req.user!.email,
        adminName: req.user!.fullName,
        adminRole: req.user!.systemRole || "admin",
        action: "CMS_BLOG_CREATED",
        targetType: "cms",
        targetId: post.id,
        targetName: post.title,
        details: { status: post.status, pillar: post.pillar, franchise: post.franchise, editorialStage: post.editorialStage },
        ipAddress: req.ip || "127.0.0.1",
        result: "success",
      });

      res.status(201).json({ success: true, post });
    } catch (err: any) {
      console.error("[Admin CMS Create Error]", err);
      res.status(500).json({ error: "Failed to create blog article" });
    }
  }
);

apiRouter.put(
  "/admin/cms/blog/:postId",
  requireAuth,
  requireAdmin(["super_admin", "admin"]),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const existing = db.getCmsBlogPostById(req.params.postId);
      if (!existing) {
        return res.status(404).json({ error: "Blog article not found" });
      }
      const body = req.body || {};
      const updates: Record<string, any> = { updatedBy: req.user!.id };

      if (body.slug !== undefined) {
        const cleanSlug = sanitizePlainText(body.slug, 90)
          .toLowerCase()
          .replace(/[^a-z0-9-]+/g, "-")
          .replace(/^-|-$/g, "");
        if (cleanSlug.length >= 3) {
          updates.slug = cleanSlug;
        }
      }
      if (body.title !== undefined) {
        const c = validateBoundedString(body.title, "title", { required: true, minLength: 4, maxLength: 180 });
        if (!c.ok) return res.status(400).json({ error: c.error });
        updates.title = sanitizePlainText(c.value, 180);
      }
      if (body.subtitle !== undefined) {
        const c = validateBoundedString(body.subtitle, "subtitle", { required: true, minLength: 4, maxLength: 280 });
        if (!c.ok) return res.status(400).json({ error: c.error });
        updates.subtitle = sanitizePlainText(c.value, 280);
      }
      if (body.excerpt !== undefined) {
        const c = validateBoundedString(body.excerpt, "excerpt", { maxLength: 500 });
        if (!c.ok) return res.status(400).json({ error: c.error });
        updates.excerpt = sanitizePlainText(c.value, 500);
      }
      if (body.pillar !== undefined && ["artist", "brand", "creative_intelligence"].includes(body.pillar)) {
        updates.pillar = body.pillar;
      }
      if (body.pillarLabel !== undefined) {
        const c = validateBoundedString(body.pillarLabel, "pillarLabel", { maxLength: 60 });
        if (!c.ok) return res.status(400).json({ error: c.error });
        updates.pillarLabel = sanitizePlainText(c.value, 60);
      }
      if (body.thumbnailSvg !== undefined && ["release", "dsp", "brand", "ai"].includes(body.thumbnailSvg)) {
        updates.thumbnailSvg = body.thumbnailSvg;
      }
      if (body.readTime !== undefined) {
        updates.readTime = validateBoundedString(body.readTime, "readTime", { maxLength: 30 }).value || existing.readTime;
      }
      if (body.publishedAt !== undefined) {
        updates.publishedAt = validateBoundedString(body.publishedAt, "publishedAt", { maxLength: 40 }).value || existing.publishedAt;
      }
      if (Array.isArray(body.content)) {
        updates.content = body.content.map((p: unknown) => sanitizeMultilineText(p, 4000)).filter(Boolean).slice(0, 24);
      }
      if (Array.isArray(body.takeaways)) {
        updates.takeaways = body.takeaways.map((t: unknown) => sanitizePlainText(t, 280)).filter(Boolean).slice(0, 12);
      }
      if (Array.isArray(body.tags)) {
        updates.tags = body.tags.map((t: unknown) => sanitizePlainText(t, 40)).filter(Boolean).slice(0, 10);
      }
      if (body.ctaText !== undefined) {
        updates.ctaText = sanitizePlainText(validateBoundedString(body.ctaText, "ctaText", { maxLength: 100 }).value || existing.ctaText, 100);
      }
      if (body.ctaAction === "artist_signup" || body.ctaAction === "brand_signup") {
        updates.ctaAction = body.ctaAction;
      }
      if (body.status === "published" || body.status === "draft") {
        updates.status = body.status;
        if (!EDITORIAL_STAGES.includes(body.editorialStage)) {
          updates.editorialStage =
            body.status === "published"
              ? "published"
              : existing.editorialStage === "archived"
              ? "archived"
              : "draft";
        }
      }
      if (CULTURE_FRANCHISES.some((f) => f.id === body.franchise)) {
        updates.franchise = body.franchise;
      }
      if (EDITORIAL_STAGES.includes(body.editorialStage)) {
        updates.editorialStage = body.editorialStage;
      }
      if (CULTURE_CONTENT_TYPES.includes(body.contentType)) {
        updates.contentType = body.contentType;
      }
      if (typeof body.featured === "boolean") {
        updates.featured = body.featured;
      }
      if (
        ["lead_release", "creative_autopsy", "next_up", "creative_futures", "brand_architecture"].includes(
          String(body.coverImageKey)
        )
      ) {
        updates.coverImageKey = body.coverImageKey;
      }
      if (body.coverImageUrl !== undefined) {
        const coverUrlCheck = sanitizeBlogCoverUrl(body.coverImageUrl);
        if (!coverUrlCheck.ok) {
          return res.status(400).json({ error: coverUrlCheck.error || "Invalid coverImageUrl" });
        }
        updates.coverImageUrl = coverUrlCheck.url || undefined;
      }
      if (body.coverCaption !== undefined) {
        updates.coverCaption = sanitizePlainText(body.coverCaption, 220) || undefined;
      }
      if (["auto", "generated", "editorial_photo"].includes(String(body.thumbnailStyle))) {
        updates.thumbnailStyle = body.thumbnailStyle;
      }
      if (body.scheduledFor !== undefined) updates.scheduledFor = body.scheduledFor || undefined;
      if (body.expiresAt !== undefined) updates.expiresAt = body.expiresAt || undefined;
      if (body.lastVerifiedAt !== undefined) updates.lastVerifiedAt = body.lastVerifiedAt || new Date().toISOString();
      if (body.sources !== undefined) updates.sources = buildSourceCitationList(body.sources);
      if (body.seoTitle !== undefined) updates.seoTitle = sanitizePlainText(body.seoTitle, 120) || undefined;
      if (body.seoDescription !== undefined) updates.seoDescription = sanitizePlainText(body.seoDescription, 220) || undefined;
      if (Array.isArray(body.relatedSlugs)) {
        updates.relatedSlugs = body.relatedSlugs.map((s: unknown) => sanitizePlainText(s, 90)).filter(Boolean);
      }
      if (body.linkedToolId !== undefined) updates.linkedToolId = body.linkedToolId || undefined;
      if (body.sourceOrigin === "editorial" || body.sourceOrigin === "ai_assisted_human_reviewed") {
        updates.sourceOrigin = body.sourceOrigin;
      }

      const updated = db.updateCmsBlogPost(req.params.postId, updates);
      db.createAdminAuditLog({
        adminUserId: req.user!.id,
        adminEmail: req.user!.email,
        adminName: req.user!.fullName,
        adminRole: req.user!.systemRole || "admin",
        action: "CMS_BLOG_UPDATED",
        targetType: "cms",
        targetId: req.params.postId,
        targetName: updated?.title || existing.title,
        details: { status: updated?.status, franchise: updated?.franchise, editorialStage: updated?.editorialStage },
        ipAddress: req.ip || "127.0.0.1",
        result: "success",
      });
      res.json({ success: true, post: updated });
    } catch (err: any) {
      console.error("[Admin CMS Update Error]", err);
      res.status(500).json({ error: "Failed to update blog article" });
    }
  }
);

apiRouter.delete(
  "/admin/cms/blog/:postId",
  requireAuth,
  requireAdmin(["super_admin", "admin"]),
  (req: AuthenticatedRequest, res: Response) => {
    const existing = db.getCmsBlogPostById(req.params.postId);
    if (!existing) return res.status(404).json({ error: "Blog article not found" });
    const removed = db.deleteCmsBlogPost(req.params.postId);
    if (!removed) return res.status(404).json({ error: "Blog article not found" });
    db.createAdminAuditLog({
      adminUserId: req.user!.id,
      adminEmail: req.user!.email,
      adminName: req.user!.fullName,
      adminRole: req.user!.systemRole || "admin",
      action: "CMS_BLOG_DELETED",
      targetType: "cms",
      targetId: existing.id,
      targetName: existing.title,
      details: { slug: existing.slug },
      ipAddress: req.ip || "127.0.0.1",
      result: "success",
    });
    res.json({ success: true });
  }
);

// ==========================================
// PHASE 12: KEEDOHUB BRAND ROOM (ISOLATED INTERNAL STUDIO)
// Strict separation from customer tenants & workspace assets.
// ==========================================

apiRouter.get(
  "/admin/brand-room/meta",
  requireAuth,
  requireAdmin(["super_admin", "admin", "support"]),
  (_req: AuthenticatedRequest, res: Response) => {
    const geminiConfigured = isGeminiConfigured();
    const memoryDiagnostics = analyzeBrandRoomMemory(
      db.getBrandRoomAssets(),
      db.getBrandRoomIdeas()
    );
    res.json({
      success: true,
      categories: BRAND_ROOM_CATEGORIES,
      formats: BRAND_ROOM_FORMATS,
      layouts: BRAND_ROOM_LAYOUTS,
      palettes: BRAND_ROOM_PALETTES,
      illustrations: BRAND_ROOM_ILLUSTRATIONS,
      contactTreatments: BRAND_ROOM_CONTACT_TREATMENTS,
      series: BRAND_ROOM_SERIES,
      curatedPillars: BRAND_ROOM_CURATED_PILLARS,
      industries: BRAND_ROOM_INDUSTRIES,
      platforms: BRAND_ROOM_PLATFORMS,
      planStatuses: BRAND_ROOM_PLAN_STATUSES,
      motionPresets: BRAND_ROOM_MOTION_PRESETS,
      motionDirections: BRAND_ROOM_MOTION_DIRECTIONS,
      brandKit: db.getBrandRoomBrandKit(),
      generationStatus: {
        layerA: {
          label: "Curated Editorial & Combinatorial Idea Engine",
          status: "active",
        },
        layerB: {
          label: "Gemini AI Creative Director",
          status: geminiConfigured ? "active" : "not_configured",
          detail: geminiConfigured
            ? "Live GEMINI_API_KEY configured for AI-assisted art direction"
            : "GEMINI_API_KEY not set — deterministic Editorial Engine active",
        },
        layerC: {
          label: "Brand Kit & Vector Layout Renderer",
          status: "active",
        },
        layerD: {
          label: "Memory Freshness & Multi-Format Export Engine",
          status: "active",
        },
        activeSource: geminiConfigured ? "gemini" : "editorial_engine",
        geminiConfigured,
      },
      memoryDiagnostics,
    });
  }
);

apiRouter.get(
  "/admin/brand-room/brand-kit",
  requireAuth,
  requireAdmin(["super_admin", "admin", "support"]),
  (_req: AuthenticatedRequest, res: Response) => {
    res.json({
      success: true,
      brandKit: db.getBrandRoomBrandKit(),
    });
  }
);

apiRouter.put(
  "/admin/brand-room/brand-kit",
  requireAuth,
  requireAdmin(["super_admin", "admin"]),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const b = req.body || {};
      const patch: Record<string, any> = {};

      if (b.brandName !== undefined) {
        const c = validateBoundedString(b.brandName, "brandName", { required: true, minLength: 2, maxLength: 60 });
        if (!c.ok) return res.status(400).json({ error: c.error });
        patch.brandName = c.value;
      }
      if (b.tagline !== undefined) {
        const c = validateBoundedString(b.tagline, "tagline", { maxLength: 140 });
        if (!c.ok) return res.status(400).json({ error: c.error });
        patch.tagline = c.value;
      }
      if (b.officialEmail !== undefined) {
        const rawEmail = String(b.officialEmail || "").trim();
        if (rawEmail && !isValidEmailFormat(rawEmail)) {
          return res.status(400).json({ error: "Official email must be valid or blank" });
        }
        patch.officialEmail = rawEmail;
      }
      if (b.emailConfirmedByOwner !== undefined) {
        patch.emailConfirmedByOwner = Boolean(b.emailConfirmedByOwner);
      }
      for (const [k, maxLen] of [
        ["phoneNumber", 40],
        ["whatsappNumber", 40],
        ["location", 80],
        ["instagramHandle", 60],
        ["xHandle", 60],
        ["linkedinHandle", 80],
        ["youtubeHandle", 60],
      ] as const) {
        if (b[k] !== undefined) {
          const c = validateBoundedString(b[k], k, { maxLength: maxLen });
          if (!c.ok) return res.status(400).json({ error: c.error });
          patch[k] = c.value;
        }
      }
      for (const urlField of ["whatsappUrl", "websiteUrl", "customLogoUrl"] as const) {
        if (b[urlField] !== undefined) {
          const rawUrl = String(b[urlField] || "").trim();
          if (rawUrl) {
            const urlCheck = validateAssetUrlField(rawUrl, urlField, { required: false });
            if (!urlCheck.ok) return res.status(400).json({ error: urlCheck.error });
            patch[urlField] = urlCheck.value;
          } else {
            patch[urlField] = "";
          }
        }
      }
      if (b.logoVariant !== undefined) {
        if (!["official_kh", "official_kh_light", "official_kh_dark"].includes(b.logoVariant)) {
          return res.status(400).json({ error: "Invalid logoVariant" });
        }
        patch.logoVariant = b.logoVariant;
      }

      const brandKit = db.updateBrandRoomBrandKit(patch, req.user!.email);
      db.createAdminAuditLog({
        adminUserId: req.user!.id,
        adminEmail: req.user!.email,
        adminName: req.user!.fullName,
        adminRole: req.user!.systemRole || "admin",
        action: "BRAND_ROOM_BRAND_KIT_UPDATED",
        targetType: "brand_room",
        targetId: "brand_kit",
        targetName: brandKit.brandName,
        details: { updatedFields: Object.keys(patch) },
        ipAddress: req.ip || "127.0.0.1",
        result: "success",
      });
      res.json({ success: true, brandKit });
    } catch (err: any) {
      console.error("[Brand Kit Update Error]", err);
      res.status(500).json({ error: "Failed to update Brand Kit settings" });
    }
  }
);

apiRouter.post(
  "/admin/brand-room/ideas",
  requireAuth,
  requireAdmin(["super_admin", "admin", "support"]),
  (req: AuthenticatedRequest, res: Response) => {
    const b = req.body || {};
    const existingAssets = db.getBrandRoomAssets();
    const existingIdeas = db.getBrandRoomIdeas();
    const existingCorpus = [
      ...existingAssets.map((a) => ({ id: a.id, title: a.title, headline: a.headline })),
      ...existingIdeas.map((i) => ({ id: i.id, title: i.title, headline: i.headline })),
    ];
    const existingHeadlines = existingCorpus.map((item) => item.headline);
    const mode = b.mode === "combinatorial" ? "combinatorial" : "curated_library";

    const rawIdeas =
      mode === "combinatorial"
        ? generateEvergreenCombinatorialIdeas({
            category: b.category,
            targetAudience: b.targetAudience,
            formatId: b.formatId,
            count: b.count,
            seedOffset: b.seedOffset,
          }).ideas
        : generateBrandRoomIdeas({
            category: b.category,
            seriesTitle: b.seriesTitle,
            targetAudience: b.targetAudience,
            formatId: b.formatId,
            count: b.count,
            existingHeadlines,
          });

    const scoredIdeas = rawIdeas.map((idea) => {
      const similarityWarnings = scoreContentSimilarity(idea.headline, existingCorpus);
      const similarityScore = similarityWarnings.length > 0 ? similarityWarnings[0].similarityScore : 0;
      return {
        ...idea,
        source: (idea as any).source || (mode === "combinatorial" ? "combinatorial_engine" : "curated_library"),
        similarityScore,
        similarityWarnings,
      };
    });

    const memoryDiagnostics = analyzeBrandRoomMemory(existingAssets, existingIdeas);
    res.json({
      success: true,
      ideas: scoredIdeas,
      total: scoredIdeas.length,
      mode,
      memoryDiagnostics,
    });
  }
);

apiRouter.get(
  "/admin/brand-room/collections",
  requireAuth,
  requireAdmin(["super_admin", "admin", "support"]),
  (_req: AuthenticatedRequest, res: Response) => {
    const collections = db.getBrandRoomCollections();
    res.json({ success: true, collections, total: collections.length });
  }
);

apiRouter.post(
  "/admin/brand-room/collections",
  requireAuth,
  requireAdmin(["super_admin", "admin"]),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const { name, category, description, targetChannel } = req.body || {};
      const nameCheck = validateBoundedString(name, "name", { required: true, minLength: 2, maxLength: 100 });
      if (!nameCheck.ok) return res.status(400).json({ error: nameCheck.error });
      if (!isValidBrandRoomCategory(category)) {
        return res.status(400).json({ error: "Valid Brand Room category is required" });
      }
      const descCheck = validateBoundedString(description, "description", { maxLength: 400 });
      if (!descCheck.ok) return res.status(400).json({ error: descCheck.error });

      const collection = db.createBrandRoomCollection({
        name: nameCheck.value,
        category,
        description: descCheck.value,
        targetChannel: validateBoundedString(targetChannel, "targetChannel", { maxLength: 60 }).value || undefined,
        createdBy: req.user!.id,
      });

      db.createAdminAuditLog({
        adminUserId: req.user!.id,
        adminEmail: req.user!.email,
        adminName: req.user!.fullName,
        adminRole: req.user!.systemRole || "admin",
        action: "BRAND_ROOM_COLLECTION_CREATED",
        targetType: "brand_room",
        targetId: collection.id,
        targetName: collection.name,
        details: { category: collection.category },
        ipAddress: req.ip || "127.0.0.1",
        result: "success",
      });

      res.status(201).json({ success: true, collection });
    } catch (err: any) {
      console.error("[Brand Room Collection Create Error]", err);
      res.status(500).json({ error: "Failed to create Brand Room collection" });
    }
  }
);

apiRouter.delete(
  "/admin/brand-room/collections/:collectionId",
  requireAuth,
  requireAdmin(["super_admin", "admin"]),
  (req: AuthenticatedRequest, res: Response) => {
    const existing = db.getBrandRoomCollectionById(req.params.collectionId);
    if (!existing) return res.status(404).json({ error: "Collection not found" });
    db.deleteBrandRoomCollection(existing.id);
    db.createAdminAuditLog({
      adminUserId: req.user!.id,
      adminEmail: req.user!.email,
      adminName: req.user!.fullName,
      adminRole: req.user!.systemRole || "admin",
      action: "BRAND_ROOM_COLLECTION_DELETED",
      targetType: "brand_room",
      targetId: existing.id,
      targetName: existing.name,
      details: {},
      ipAddress: req.ip || "127.0.0.1",
      result: "success",
    });
    res.json({ success: true });
  }
);

apiRouter.get(
  "/admin/brand-room/assets",
  requireAuth,
  requireAdmin(["super_admin", "admin", "support"]),
  (req: AuthenticatedRequest, res: Response) => {
    const q = req.query as Record<string, string | undefined>;
    const assets = db.getBrandRoomAssets({
      category: q.category,
      status: q.status,
      collectionId: q.collectionId,
      formatId: q.formatId,
      illustrationId: q.illustrationId,
      search: q.search,
    });
    res.json({ success: true, assets, total: assets.length });
  }
);

apiRouter.post(
  "/admin/brand-room/ai-compose",
  requireAuth,
  requireAdmin(["super_admin", "admin"]),
  aiRateLimit,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { category, topic, objective, targetAudience, keyMessage, formatId, layoutId } = req.body || {};
      const safeCategory = isValidBrandRoomCategory(category) ? category : "platform_awareness";
      const safeTopic = validateBoundedString(topic, "topic", { maxLength: 160 }).value || "KeedoHub Creative Operating System";
      const safeObjective = validateBoundedString(objective, "objective", { maxLength: 240 }).value;
      const safeAudience = validateBoundedString(targetAudience, "targetAudience", { maxLength: 120 }).value;
      const safeMessage = validateBoundedString(keyMessage, "keyMessage", { maxLength: 320 }).value;
      const safeFormat = isValidBrandRoomFormat(formatId) ? formatId : "ig_feed";
      const safeLayout = isValidBrandRoomLayout(layoutId) ? layoutId : undefined;

      const baseline = composeBrandRoomBrief({
        category: safeCategory,
        topic: safeTopic,
        objective: safeObjective || undefined,
        targetAudience: safeAudience || undefined,
        keyMessage: safeMessage || undefined,
        formatId: safeFormat,
        layoutId: safeLayout,
      });

      const existingCorpus = [
        ...db.getBrandRoomAssets().map((a) => ({ id: a.id, title: a.title, headline: a.headline })),
        ...db.getBrandRoomIdeas().map((i) => ({ id: i.id, title: i.title, headline: i.headline })),
      ];

      const ai = getGeminiClient();
      if (ai) {
        try {
          const prompt = [
            "You are the internal Creative Director for KeedoHub (Creative Operating System for Music Artists and Brands).",
            "Generate sharp, contemporary, editorial marketing copy and art direction for an internal Brand Room asset.",
            "Avoid generic corporate buzzwords or AI slop. Keep headlines crisp and authoritative.",
            `Category: ${safeCategory}`,
            `Topic: ${safeTopic}`,
            `Objective: ${safeObjective || baseline.bodyCopy}`,
            `Target Audience: ${safeAudience || "Artists and Brands"}`,
            `Core Message: ${safeMessage || baseline.subheadline}`,
            `Target Format: ${safeFormat}`,
            'Return strict JSON with keys: "eyebrow" (max 45 chars), "headline" (max 64 chars), "subheadline" (max 130 chars), "bodyCopy" (max 220 chars), "ctaLabel" (max 32 chars), "caption" (social caption up to 600 chars), "hashtags" (array of 4-6 strings), "artDirectionNote" (max 200 chars).',
          ].join("\n");

          const response = await generateGeminiContent({
            taskId: "brand_room_ai_compose",
            contents: prompt,
            config: { responseMimeType: "application/json" },
          });
          const text = (response.text || "").trim();
          const parsed = text ? JSON.parse(text) : null;
          if (parsed && typeof parsed.headline === "string" && parsed.headline.trim()) {
            const finalComposition = {
              ...baseline,
              eyebrow: String(parsed.eyebrow || baseline.eyebrow).slice(0, 60),
              headline: String(parsed.headline).slice(0, 100),
              subheadline: String(parsed.subheadline || baseline.subheadline).slice(0, 180),
              bodyCopy: String(parsed.bodyCopy || baseline.bodyCopy).slice(0, 320),
              ctaLabel: String(parsed.ctaLabel || baseline.ctaLabel).slice(0, 48),
              caption: String(parsed.caption || baseline.caption).slice(0, 1200),
              hashtags: Array.isArray(parsed.hashtags)
                ? parsed.hashtags.map((h: unknown) => String(h).trim()).filter(Boolean).slice(0, 8)
                : baseline.hashtags,
              artDirectionNote: String(parsed.artDirectionNote || baseline.artDirectionNote).slice(0, 260),
            };
            const similarityWarnings = scoreContentSimilarity(finalComposition.headline, existingCorpus);
            const similarityScore = similarityWarnings.length > 0 ? similarityWarnings[0].similarityScore : 0;
            return res.json({
              success: true,
              source: "gemini",
              geminiConfigured: true,
              similarityScore,
              similarityWarnings,
              composition: finalComposition,
            });
          }
        } catch {
          // Graceful fallback to deterministic Brand Room composition engine
        }
      }

      const similarityWarnings = scoreContentSimilarity(baseline.headline, existingCorpus);
      const similarityScore = similarityWarnings.length > 0 ? similarityWarnings[0].similarityScore : 0;
      return res.json({
        success: true,
        source: "editorial_engine",
        geminiConfigured: isGeminiConfigured(),
        similarityScore,
        similarityWarnings,
        composition: baseline,
      });
    } catch (err: any) {
      console.error("[Brand Room Compose Error]", err);
      res.status(500).json({ error: "Failed to compose Brand Room creative brief" });
    }
  }
);

apiRouter.post(
  "/admin/brand-room/assets",
  requireAuth,
  requireAdmin(["super_admin", "admin"]),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const b = req.body || {};
      const titleCheck = validateBoundedString(b.title, "title", { required: true, minLength: 2, maxLength: 140 });
      if (!titleCheck.ok) return res.status(400).json({ error: titleCheck.error });
      if (!isValidBrandRoomCategory(b.category)) {
        return res.status(400).json({ error: "Valid Brand Room category is required" });
      }
      if (!isValidBrandRoomFormat(b.formatId)) {
        return res.status(400).json({ error: "Valid social or print formatId is required" });
      }
      if (!isValidBrandRoomLayout(b.layoutId)) {
        return res.status(400).json({ error: "Valid art-direction layoutId is required" });
      }
      const paletteId = isValidBrandRoomPalette(b.paletteId) ? b.paletteId : BRAND_ROOM_PALETTES[0].id;
      const headlineCheck = validateBoundedString(b.headline, "headline", { required: true, minLength: 2, maxLength: 140 });
      if (!headlineCheck.ok) return res.status(400).json({ error: headlineCheck.error });

      const bgUrlCheck = validateAssetUrlField(b.backgroundImageUrl, "backgroundImageUrl", { required: false });
      if (!bgUrlCheck.ok) return res.status(400).json({ error: bgUrlCheck.error });

      if (b.collectionId && !db.getBrandRoomCollectionById(String(b.collectionId))) {
        return res.status(404).json({ error: "Referenced Brand Room collection not found" });
      }

      const asset = db.createBrandRoomAsset({
        title: titleCheck.value,
        collectionId: b.collectionId ? String(b.collectionId) : undefined,
        category: b.category,
        objective: validateBoundedString(b.objective, "objective", { maxLength: 240 }).value || "Platform Growth",
        targetAudience: validateBoundedString(b.targetAudience, "targetAudience", { maxLength: 120 }).value || "Artists & Brands",
        topic: validateBoundedString(b.topic, "topic", { maxLength: 160 }).value || titleCheck.value,
        keyMessage: validateBoundedString(b.keyMessage, "keyMessage", { maxLength: 320 }).value || "",
        formatId: b.formatId,
        layoutId: b.layoutId,
        illustrationId: isValidBrandRoomIllustration(b.illustrationId)
          ? b.illustrationId
          : pickDefaultIllustrationForCategory(b.category),
        contactTreatment: isValidBrandRoomContactTreatment(b.contactTreatment)
          ? b.contactTreatment
          : pickDefaultContactForCategory(b.category),
        paletteId,
        eyebrow: validateBoundedString(b.eyebrow, "eyebrow", { maxLength: 80 }).value || "KEEDOHUB STUDIO",
        headline: headlineCheck.value,
        subheadline: validateBoundedString(b.subheadline, "subheadline", { maxLength: 240 }).value || "",
        bodyCopy: validateBoundedString(b.bodyCopy, "bodyCopy", { maxLength: 500 }).value || "",
        ctaLabel: validateBoundedString(b.ctaLabel, "ctaLabel", { maxLength: 60 }).value || "Explore KeedoHub",
        visualAccent: validateBoundedString(b.visualAccent, "visualAccent", { maxLength: 80 }).value || undefined,
        backgroundImageUrl: bgUrlCheck.value,
        caption: validateBoundedString(b.caption, "caption", { maxLength: 2200 }).value || "",
        hashtags: Array.isArray(b.hashtags)
          ? b.hashtags.map((h: unknown) => String(h || "").trim()).filter(Boolean).slice(0, 15)
          : ["#KeedoHub"],
        altText: validateBoundedString(b.altText, "altText", { maxLength: 240 }).value || undefined,
        seriesTitle: validateBoundedString(b.seriesTitle, "seriesTitle", { maxLength: 100 }).value || undefined,
        suggestedTiming: validateBoundedString(b.suggestedTiming, "suggestedTiming", { maxLength: 80 }).value || undefined,
        scheduledDate: validateBoundedString(b.scheduledDate, "scheduledDate", { maxLength: 32 }).value || undefined,
        status: b.status === "in_review" ? "in_review" : "draft",
        aiAssisted: Boolean(b.aiAssisted),
        aiSource: b.aiSource === "gemini" || b.aiSource === "editorial_engine" ? b.aiSource : "manual",
        variants: Array.isArray(b.variants) ? b.variants.slice(0, 12) : [],
        exportHistory: [],
        publicationLog: [],
        createdBy: req.user!.id,
        createdByName: req.user!.fullName,
      });

      db.createAdminAuditLog({
        adminUserId: req.user!.id,
        adminEmail: req.user!.email,
        adminName: req.user!.fullName,
        adminRole: req.user!.systemRole || "admin",
        action: "BRAND_ROOM_ASSET_CREATED",
        targetType: "brand_room",
        targetId: asset.id,
        targetName: asset.title,
        details: { category: asset.category, formatId: asset.formatId, layoutId: asset.layoutId },
        ipAddress: req.ip || "127.0.0.1",
        result: "success",
      });

      res.status(201).json({ success: true, asset });
    } catch (err: any) {
      console.error("[Brand Room Asset Create Error]", err);
      res.status(500).json({ error: "Failed to create Brand Room asset" });
    }
  }
);

apiRouter.put(
  "/admin/brand-room/assets/:assetId",
  requireAuth,
  requireAdmin(["super_admin", "admin"]),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const existing = db.getBrandRoomAssetById(req.params.assetId);
      if (!existing) return res.status(404).json({ error: "Brand Room asset not found" });
      const b = req.body || {};
      const updates: Record<string, any> = {};

      if (b.title !== undefined) {
        const c = validateBoundedString(b.title, "title", { required: true, minLength: 2, maxLength: 140 });
        if (!c.ok) return res.status(400).json({ error: c.error });
        updates.title = c.value;
      }
      if (b.category !== undefined) {
        if (!isValidBrandRoomCategory(b.category)) return res.status(400).json({ error: "Invalid Brand Room category" });
        updates.category = b.category;
      }
      if (b.formatId !== undefined) {
        if (!isValidBrandRoomFormat(b.formatId)) return res.status(400).json({ error: "Invalid formatId" });
        updates.formatId = b.formatId;
      }
      if (b.layoutId !== undefined) {
        if (!isValidBrandRoomLayout(b.layoutId)) return res.status(400).json({ error: "Invalid layoutId" });
        updates.layoutId = b.layoutId;
      }
      if (b.paletteId !== undefined) {
        if (!isValidBrandRoomPalette(b.paletteId)) return res.status(400).json({ error: "Invalid paletteId" });
        updates.paletteId = b.paletteId;
      }
      if (b.illustrationId !== undefined) {
        if (!isValidBrandRoomIllustration(b.illustrationId)) return res.status(400).json({ error: "Invalid illustrationId" });
        updates.illustrationId = b.illustrationId;
      }
      if (b.contactTreatment !== undefined) {
        if (!isValidBrandRoomContactTreatment(b.contactTreatment)) return res.status(400).json({ error: "Invalid contactTreatment" });
        updates.contactTreatment = b.contactTreatment;
      }
      if (b.collectionId !== undefined) {
        if (b.collectionId && !db.getBrandRoomCollectionById(String(b.collectionId))) {
          return res.status(404).json({ error: "Referenced Brand Room collection not found" });
        }
        updates.collectionId = b.collectionId || undefined;
      }
      if (b.backgroundImageUrl !== undefined) {
        const bgCheck = validateAssetUrlField(b.backgroundImageUrl, "backgroundImageUrl", { required: false });
        if (!bgCheck.ok) return res.status(400).json({ error: bgCheck.error });
        updates.backgroundImageUrl = bgCheck.value;
      }
      for (const [k, maxLen] of [
        ["objective", 240],
        ["targetAudience", 120],
        ["topic", 160],
        ["keyMessage", 320],
        ["eyebrow", 80],
        ["headline", 140],
        ["subheadline", 240],
        ["bodyCopy", 500],
        ["ctaLabel", 60],
        ["visualAccent", 80],
        ["caption", 2200],
        ["altText", 240],
        ["seriesTitle", 100],
        ["suggestedTiming", 80],
        ["scheduledDate", 32],
      ] as const) {
        if (b[k] !== undefined) {
          const check = validateBoundedString(b[k], k, { maxLength: maxLen });
          if (!check.ok) return res.status(400).json({ error: check.error });
          updates[k] = check.value;
        }
      }
      if (Array.isArray(b.hashtags)) {
        updates.hashtags = b.hashtags.map((h: unknown) => String(h || "").trim()).filter(Boolean).slice(0, 15);
      }
      if (Array.isArray(b.variants)) {
        updates.variants = b.variants.slice(0, 12);
      }

      const updated = db.updateBrandRoomAsset(existing.id, updates);
      db.createAdminAuditLog({
        adminUserId: req.user!.id,
        adminEmail: req.user!.email,
        adminName: req.user!.fullName,
        adminRole: req.user!.systemRole || "admin",
        action: "BRAND_ROOM_ASSET_UPDATED",
        targetType: "brand_room",
        targetId: existing.id,
        targetName: updated?.title || existing.title,
        details: { updatedFields: Object.keys(updates) },
        ipAddress: req.ip || "127.0.0.1",
        result: "success",
      });
      res.json({ success: true, asset: updated });
    } catch (err: any) {
      console.error("[Brand Room Asset Update Error]", err);
      res.status(500).json({ error: "Failed to update Brand Room asset" });
    }
  }
);

apiRouter.post(
  "/admin/brand-room/assets/:assetId/status",
  requireAuth,
  requireAdmin(["super_admin", "admin"]),
  (req: AuthenticatedRequest, res: Response) => {
    const existing = db.getBrandRoomAssetById(req.params.assetId);
    if (!existing) return res.status(404).json({ error: "Brand Room asset not found" });
    const { status, reviewNotes } = req.body || {};
    if (!["draft", "in_review", "approved", "archived"].includes(status)) {
      return res.status(400).json({ error: "status must be draft, in_review, approved, or archived" });
    }
    const notesCheck = validateBoundedString(reviewNotes, "reviewNotes", { maxLength: 500 });
    if (!notesCheck.ok) return res.status(400).json({ error: notesCheck.error });

    const updated = db.updateBrandRoomAsset(existing.id, {
      status,
      ...(notesCheck.value ? { reviewNotes: notesCheck.value } : {}),
      ...(status === "approved"
        ? { approvedBy: req.user!.fullName, approvedAt: new Date().toISOString() }
        : {}),
    });

    db.createAdminAuditLog({
      adminUserId: req.user!.id,
      adminEmail: req.user!.email,
      adminName: req.user!.fullName,
      adminRole: req.user!.systemRole || "admin",
      action: "BRAND_ROOM_ASSET_STATUS",
      targetType: "brand_room",
      targetId: existing.id,
      targetName: existing.title,
      details: { previousStatus: existing.status, newStatus: status, reviewNotes: notesCheck.value },
      ipAddress: req.ip || "127.0.0.1",
      result: "success",
    });
    res.json({ success: true, asset: updated });
  }
);

apiRouter.post(
  "/admin/brand-room/assets/:assetId/export",
  requireAuth,
  requireAdmin(["super_admin", "admin"]),
  (req: AuthenticatedRequest, res: Response) => {
    const existing = db.getBrandRoomAssetById(req.params.assetId);
    if (!existing) return res.status(404).json({ error: "Brand Room asset not found" });
    const { format, width, height } = req.body || {};
    if (!["png", "jpeg", "svg", "pdf", "copy_pack"].includes(format)) {
      return res.status(400).json({ error: "Export format must be png, jpeg, svg, pdf, or copy_pack" });
    }
    const updated = db.recordBrandRoomExport(existing.id, {
      format,
      width: typeof width === "number" ? width : undefined,
      height: typeof height === "number" ? height : undefined,
      exportedBy: req.user!.id,
      exportedByEmail: req.user!.email,
    });
    db.createAdminAuditLog({
      adminUserId: req.user!.id,
      adminEmail: req.user!.email,
      adminName: req.user!.fullName,
      adminRole: req.user!.systemRole || "admin",
      action: "BRAND_ROOM_ASSET_EXPORTED",
      targetType: "brand_room",
      targetId: existing.id,
      targetName: existing.title,
      details: { format, width, height },
      ipAddress: req.ip || "127.0.0.1",
      result: "success",
    });
    res.json({ success: true, asset: updated });
  }
);

apiRouter.post(
  "/admin/brand-room/assets/:assetId/publish",
  requireAuth,
  requireAdmin(["super_admin", "admin"]),
  (req: AuthenticatedRequest, res: Response) => {
    const existing = db.getBrandRoomAssetById(req.params.assetId);
    if (!existing) return res.status(404).json({ error: "Brand Room asset not found" });
    const { platform, status, scheduledFor, publishedUrl, notes } = req.body || {};

    const platformCheck = validateBoundedString(platform, "platform", { required: true, minLength: 2, maxLength: 60 });
    if (!platformCheck.ok) return res.status(400).json({ error: platformCheck.error });
    if (status !== "scheduled_manual" && status !== "published_manual") {
      return res.status(400).json({ error: "status must be scheduled_manual or published_manual" });
    }

    let safeUrl: string | undefined;
    if (publishedUrl !== undefined && publishedUrl !== null && String(publishedUrl).trim() !== "") {
      const rawUrl = String(publishedUrl).trim();
      if (!isSafeAssetUrl(rawUrl) || !/^https?:\/\//i.test(rawUrl)) {
        return res.status(400).json({ error: "publishedUrl must be a valid http(s) URL" });
      }
      safeUrl = rawUrl;
    }

    const updated = db.recordBrandRoomPublication(existing.id, {
      platform: platformCheck.value,
      status,
      scheduledFor: validateBoundedString(scheduledFor, "scheduledFor", { maxLength: 60 }).value || undefined,
      publishedUrl: safeUrl,
      notes: validateBoundedString(notes, "notes", { maxLength: 400 }).value || undefined,
      recordedBy: req.user!.fullName,
    });

    db.createAdminAuditLog({
      adminUserId: req.user!.id,
      adminEmail: req.user!.email,
      adminName: req.user!.fullName,
      adminRole: req.user!.systemRole || "admin",
      action: "BRAND_ROOM_PUBLICATION_LOGGED",
      targetType: "brand_room",
      targetId: existing.id,
      targetName: existing.title,
      details: { platform: platformCheck.value, status, publishedUrl: safeUrl },
      ipAddress: req.ip || "127.0.0.1",
      result: "success",
    });
    res.json({ success: true, asset: updated });
  }
);

apiRouter.post(
  "/admin/brand-room/assets/:assetId/repurpose",
  requireAuth,
  requireAdmin(["super_admin", "admin"]),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const existing = db.getBrandRoomAssetById(req.params.assetId);
      if (!existing) return res.status(404).json({ error: "Brand Room asset not found" });
      const { targetFormatId, targetLayoutId, createSeparateAsset } = req.body || {};
      if (!isValidBrandRoomFormat(targetFormatId)) {
        return res.status(400).json({ error: "Valid targetFormatId is required" });
      }
      const nextLayout = isValidBrandRoomLayout(targetLayoutId) ? targetLayoutId : existing.layoutId;
      const newVariant = {
        id: `var_${Math.random().toString(36).slice(2, 8)}`,
        formatId: targetFormatId,
        layoutId: nextLayout,
        illustrationId: existing.illustrationId,
        headline: existing.headline,
        subheadline: existing.subheadline,
        ctaLabel: existing.ctaLabel,
        caption: existing.caption,
        createdAt: new Date().toISOString(),
      };

      const nextVariants = [
        ...(existing.variants || []).filter((v) => v.formatId !== targetFormatId),
        newVariant,
      ].slice(0, 12);

      const updated = db.updateBrandRoomAsset(existing.id, { variants: nextVariants });

      let clonedAsset = null;
      if (createSeparateAsset) {
        const targetFmtMeta = BRAND_ROOM_FORMATS.find((f) => f.id === targetFormatId);
        clonedAsset = db.createBrandRoomAsset({
          title: `${existing.title} (${targetFmtMeta?.aspectRatio || targetFormatId})`,
          collectionId: existing.collectionId,
          category: existing.category,
          objective: existing.objective,
          targetAudience: existing.targetAudience,
          topic: existing.topic,
          keyMessage: existing.keyMessage,
          formatId: targetFormatId,
          layoutId: nextLayout,
          illustrationId: existing.illustrationId,
          contactTreatment: existing.contactTreatment,
          paletteId: existing.paletteId,
          eyebrow: existing.eyebrow,
          headline: existing.headline,
          subheadline: existing.subheadline,
          bodyCopy: existing.bodyCopy,
          ctaLabel: existing.ctaLabel,
          visualAccent: existing.visualAccent,
          backgroundImageUrl: existing.backgroundImageUrl,
          caption: existing.caption,
          hashtags: existing.hashtags,
          altText: existing.altText,
          seriesTitle: existing.seriesTitle,
          suggestedTiming: existing.suggestedTiming,
          status: "draft",
          aiAssisted: existing.aiAssisted,
          aiSource: existing.aiSource,
          variants: [],
          exportHistory: [],
          publicationLog: [],
          createdBy: req.user!.id,
          createdByName: req.user!.fullName,
        });
      }

      db.createAdminAuditLog({
        adminUserId: req.user!.id,
        adminEmail: req.user!.email,
        adminName: req.user!.fullName,
        adminRole: req.user!.systemRole || "admin",
        action: "BRAND_ROOM_ASSET_REPURPOSED",
        targetType: "brand_room",
        targetId: existing.id,
        targetName: existing.title,
        details: { targetFormatId, targetLayoutId: nextLayout, createSeparateAsset: Boolean(createSeparateAsset) },
        ipAddress: req.ip || "127.0.0.1",
        result: "success",
      });

      res.json({ success: true, asset: updated || existing, variant: newVariant, clonedAsset });
    } catch (err: any) {
      console.error("[Brand Room Repurpose Error]", err);
      res.status(500).json({ error: "Failed to repurpose Brand Room asset" });
    }
  }
);

apiRouter.delete(
  "/admin/brand-room/assets/:assetId",
  requireAuth,
  requireAdmin(["super_admin", "admin"]),
  (req: AuthenticatedRequest, res: Response) => {
    const existing = db.getBrandRoomAssetById(req.params.assetId);
    if (!existing) return res.status(404).json({ error: "Brand Room asset not found" });
    db.deleteBrandRoomAsset(existing.id);
    db.createAdminAuditLog({
      adminUserId: req.user!.id,
      adminEmail: req.user!.email,
      adminName: req.user!.fullName,
      adminRole: req.user!.systemRole || "admin",
      action: "BRAND_ROOM_ASSET_DELETED",
      targetType: "brand_room",
      targetId: existing.id,
      targetName: existing.title,
      details: { category: existing.category },
      ipAddress: req.ip || "127.0.0.1",
      result: "success",
    });
    res.json({ success: true });
  }
);

// ==========================================
// PHASE 16: BRAND ROOM CONTENT PLANNER & MOTION CREATIVE STUDIO
// ==========================================

apiRouter.get(
  "/admin/brand-room/planner",
  requireAuth,
  requireAdmin(["super_admin", "admin", "support"]),
  (req: AuthenticatedRequest, res: Response) => {
    const q = req.query as Record<string, string | undefined>;
    const items = db.getBrandRoomContentPlans({
      status: q.status,
      platform: q.platform,
      industry: q.industry,
      fromDate: q.fromDate,
      toDate: q.toDate,
    });
    res.json({ success: true, items, total: items.length });
  }
);

apiRouter.post(
  "/admin/brand-room/planner/recommendations",
  requireAuth,
  requireAdmin(["super_admin", "admin", "support"]),
  (req: AuthenticatedRequest, res: Response) => {
    const b = req.body || {};
    const result = generateWeeklyContentPlanRecommendations({
      industry: b.industry,
      weekStartDate: b.weekStartDate,
      platformFocus: b.platformFocus,
    });
    res.json({ success: true, ...result });
  }
);

apiRouter.post(
  "/admin/brand-room/planner",
  requireAuth,
  requireAdmin(["super_admin", "admin"]),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const b = req.body || {};
      const titleCheck = validateBoundedString(b.title, "title", { required: true, minLength: 2, maxLength: 140 });
      if (!titleCheck.ok) return res.status(400).json({ error: titleCheck.error });

      const scheduledDate = normalizeIsoDate(b.scheduledDate);
      const platform = isValidPlatformChannel(b.platform) ? b.platform : "Instagram";
      const industry = isValidIndustryType(b.industry) ? b.industry : "keedohub_platform";
      const formatId = isValidBrandRoomFormat(b.formatId) ? b.formatId : "ig_feed";
      const category = isValidBrandRoomCategory(b.category) ? b.category : "platform_awareness";
      const status = isValidContentPlanStatus(b.status) ? b.status : "planned";

      if (b.linkedAssetId && !db.getBrandRoomAssetById(String(b.linkedAssetId))) {
        return res.status(404).json({ error: "Referenced Brand Room asset not found" });
      }
      if (b.linkedMotionId && !db.getBrandRoomMotionCompositionById(String(b.linkedMotionId))) {
        return res.status(404).json({ error: "Referenced motion composition not found" });
      }

      let safePublishedUrl: string | undefined;
      if (b.publishedUrl && String(b.publishedUrl).trim()) {
        const u = validateAssetUrlField(b.publishedUrl, "publishedUrl", { required: false });
        if (!u.ok) return res.status(400).json({ error: u.error });
        safePublishedUrl = u.value || undefined;
      }

      const item = db.createBrandRoomContentPlan({
        title: titleCheck.value,
        scheduledDate,
        platform,
        industry,
        formatId,
        category,
        status,
        objective: validateBoundedString(b.objective, "objective", { maxLength: 240 }).value || "Drive consistent brand cadence",
        headline: validateBoundedString(b.headline, "headline", { maxLength: 160 }).value || titleCheck.value,
        creativeDirection: validateBoundedString(b.creativeDirection, "creativeDirection", { maxLength: 500 }).value || "",
        visualNote: validateBoundedString(b.visualNote, "visualNote", { maxLength: 400 }).value || "",
        caption: validateBoundedString(b.caption, "caption", { maxLength: 2200 }).value || "",
        ctaLabel: validateBoundedString(b.ctaLabel, "ctaLabel", { maxLength: 60 }).value || "Explore",
        linkedAssetId: b.linkedAssetId ? String(b.linkedAssetId) : undefined,
        linkedMotionId: b.linkedMotionId ? String(b.linkedMotionId) : undefined,
        recommendationId: b.recommendationId ? String(b.recommendationId) : undefined,
        publishedUrl: safePublishedUrl,
        notes: validateBoundedString(b.notes, "notes", { maxLength: 600 }).value || undefined,
        createdBy: req.user!.id,
      });

      db.createAdminAuditLog({
        adminUserId: req.user!.id,
        adminEmail: req.user!.email,
        adminName: req.user!.fullName,
        adminRole: req.user!.systemRole || "admin",
        action: "BRAND_ROOM_PLAN_CREATED",
        targetType: "brand_room",
        targetId: item.id,
        targetName: item.title,
        details: { scheduledDate: item.scheduledDate, platform: item.platform, status: item.status },
        ipAddress: req.ip || "127.0.0.1",
        result: "success",
      });

      res.status(201).json({ success: true, item });
    } catch (err: any) {
      console.error("[Brand Room Planner Create Error]", err);
      res.status(500).json({ error: "Failed to create content plan entry" });
    }
  }
);

apiRouter.put(
  "/admin/brand-room/planner/:itemId",
  requireAuth,
  requireAdmin(["super_admin", "admin"]),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const existing = db.getBrandRoomContentPlanById(req.params.itemId);
      if (!existing) return res.status(404).json({ error: "Content plan entry not found" });

      const b = req.body || {};
      const updates: Record<string, any> = { updatedBy: req.user!.id };

      if (b.title !== undefined) {
        const tc = validateBoundedString(b.title, "title", { required: true, minLength: 2, maxLength: 140 });
        if (!tc.ok) return res.status(400).json({ error: tc.error });
        updates.title = tc.value;
      }
      if (b.scheduledDate !== undefined) updates.scheduledDate = normalizeIsoDate(b.scheduledDate);
      if (b.platform !== undefined) {
        if (!isValidPlatformChannel(b.platform)) return res.status(400).json({ error: "Invalid platform" });
        updates.platform = b.platform;
      }
      if (b.industry !== undefined) {
        if (!isValidIndustryType(b.industry)) return res.status(400).json({ error: "Invalid industry" });
        updates.industry = b.industry;
      }
      if (b.formatId !== undefined) {
        if (!isValidBrandRoomFormat(b.formatId)) return res.status(400).json({ error: "Invalid formatId" });
        updates.formatId = b.formatId;
      }
      if (b.category !== undefined) {
        if (!isValidBrandRoomCategory(b.category)) return res.status(400).json({ error: "Invalid category" });
        updates.category = b.category;
      }
      if (b.status !== undefined) {
        if (!isValidContentPlanStatus(b.status)) {
          return res.status(400).json({ error: "status must be planned, draft, in_production, approved, or published" });
        }
        updates.status = b.status;
      }
      if (b.linkedAssetId !== undefined) {
        if (b.linkedAssetId && !db.getBrandRoomAssetById(String(b.linkedAssetId))) {
          return res.status(404).json({ error: "Referenced Brand Room asset not found" });
        }
        updates.linkedAssetId = b.linkedAssetId || undefined;
      }
      if (b.linkedMotionId !== undefined) {
        if (b.linkedMotionId && !db.getBrandRoomMotionCompositionById(String(b.linkedMotionId))) {
          return res.status(404).json({ error: "Referenced motion composition not found" });
        }
        updates.linkedMotionId = b.linkedMotionId || undefined;
      }
      if (b.publishedUrl !== undefined) {
        const u = validateAssetUrlField(b.publishedUrl, "publishedUrl", { required: false });
        if (!u.ok) return res.status(400).json({ error: u.error });
        updates.publishedUrl = u.value || undefined;
      }

      for (const [k, maxLen] of [
        ["objective", 240],
        ["headline", 160],
        ["creativeDirection", 500],
        ["visualNote", 400],
        ["caption", 2200],
        ["ctaLabel", 60],
        ["notes", 600],
      ] as const) {
        if (b[k] !== undefined) {
          const check = validateBoundedString(b[k], k, { maxLength: maxLen });
          if (!check.ok) return res.status(400).json({ error: check.error });
          updates[k] = check.value;
        }
      }

      const updated = db.updateBrandRoomContentPlan(existing.id, updates);
      db.createAdminAuditLog({
        adminUserId: req.user!.id,
        adminEmail: req.user!.email,
        adminName: req.user!.fullName,
        adminRole: req.user!.systemRole || "admin",
        action: "BRAND_ROOM_PLAN_UPDATED",
        targetType: "brand_room",
        targetId: existing.id,
        targetName: updated?.title || existing.title,
        details: { updatedFields: Object.keys(updates), status: updated?.status },
        ipAddress: req.ip || "127.0.0.1",
        result: "success",
      });

      res.json({ success: true, item: updated });
    } catch (err: any) {
      console.error("[Brand Room Planner Update Error]", err);
      res.status(500).json({ error: "Failed to update content plan entry" });
    }
  }
);

apiRouter.delete(
  "/admin/brand-room/planner/:itemId",
  requireAuth,
  requireAdmin(["super_admin", "admin"]),
  (req: AuthenticatedRequest, res: Response) => {
    const existing = db.getBrandRoomContentPlanById(req.params.itemId);
    if (!existing) return res.status(404).json({ error: "Content plan entry not found" });
    db.deleteBrandRoomContentPlan(existing.id);
    db.createAdminAuditLog({
      adminUserId: req.user!.id,
      adminEmail: req.user!.email,
      adminName: req.user!.fullName,
      adminRole: req.user!.systemRole || "admin",
      action: "BRAND_ROOM_PLAN_DELETED",
      targetType: "brand_room",
      targetId: existing.id,
      targetName: existing.title,
      details: { scheduledDate: existing.scheduledDate },
      ipAddress: req.ip || "127.0.0.1",
      result: "success",
    });
    res.json({ success: true });
  }
);

apiRouter.get(
  "/admin/brand-room/motion",
  requireAuth,
  requireAdmin(["super_admin", "admin", "support"]),
  (req: AuthenticatedRequest, res: Response) => {
    const q = req.query as Record<string, string | undefined>;
    const compositions = db.getBrandRoomMotionCompositions({
      directionId: q.directionId,
      presetId: q.presetId,
      aspectRatio: q.aspectRatio,
      status: q.status,
    });
    res.json({ success: true, compositions, total: compositions.length });
  }
);

apiRouter.post(
  "/admin/brand-room/motion",
  requireAuth,
  requireAdmin(["super_admin", "admin"]),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const b = req.body || {};
      const titleCheck = validateBoundedString(b.title, "title", { required: true, minLength: 2, maxLength: 140 });
      if (!titleCheck.ok) return res.status(400).json({ error: titleCheck.error });

      const directionId = isValidMotionDirectionId(b.directionId) ? b.directionId : "kinetic_typo_ad";
      const presetId = isValidMotionPresetId(b.presetId) ? b.presetId : "kinetic_typography";
      const aspectRatio = isValidMotionAspectRatio(b.aspectRatio) ? b.aspectRatio : "4:5";
      const paletteId = isValidBrandRoomPalette(b.paletteId) ? b.paletteId : "signal_black";
      const illustrationId = isValidBrandRoomIllustration(b.illustrationId)
        ? b.illustrationId
        : "brand_identity_architecture";

      const durationSec = Math.max(3, Math.min(15, Number(b.durationSec) || 6));
      const defaultSpeed: 0.5 | 1 | 1.5 =
        b.defaultSpeed === 0.5 || b.defaultSpeed === 1.5 ? b.defaultSpeed : 1;
      const status = ["draft", "in_review", "approved", "archived"].includes(b.status)
        ? b.status
        : "draft";

      const kineticWords = Array.isArray(b.kineticWords)
        ? b.kineticWords.map((w: unknown) => String(w || "").trim().slice(0, 28)).filter(Boolean).slice(0, 6)
        : ["DIRECTION", "PRECISION", "CADENCE"];

      const composition = db.createBrandRoomMotionComposition({
        title: titleCheck.value,
        directionId,
        presetId,
        aspectRatio,
        paletteId,
        illustrationId,
        eyebrow: validateBoundedString(b.eyebrow, "eyebrow", { maxLength: 60 }).value || "KEEDOHUB STUDIO",
        headline: validateBoundedString(b.headline, "headline", { maxLength: 140 }).value || titleCheck.value.toUpperCase(),
        subheadline: validateBoundedString(b.subheadline, "subheadline", { maxLength: 240 }).value || "",
        kineticWords,
        ctaLabel: validateBoundedString(b.ctaLabel, "ctaLabel", { maxLength: 48 }).value || "Open Workspace",
        durationSec,
        defaultSpeed,
        loop: b.loop !== false,
        showBrandKitFooter: b.showBrandKitFooter !== false,
        status,
        linkedPlanId: b.linkedPlanId ? String(b.linkedPlanId) : undefined,
        exportHistory: [],
        createdBy: req.user!.id,
      });

      db.createAdminAuditLog({
        adminUserId: req.user!.id,
        adminEmail: req.user!.email,
        adminName: req.user!.fullName,
        adminRole: req.user!.systemRole || "admin",
        action: "BRAND_ROOM_MOTION_CREATED",
        targetType: "brand_room",
        targetId: composition.id,
        targetName: composition.title,
        details: { directionId: composition.directionId, presetId: composition.presetId, aspectRatio: composition.aspectRatio },
        ipAddress: req.ip || "127.0.0.1",
        result: "success",
      });

      res.status(201).json({ success: true, composition });
    } catch (err: any) {
      console.error("[Brand Room Motion Create Error]", err);
      res.status(500).json({ error: "Failed to save motion composition" });
    }
  }
);

apiRouter.put(
  "/admin/brand-room/motion/:id",
  requireAuth,
  requireAdmin(["super_admin", "admin"]),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const existing = db.getBrandRoomMotionCompositionById(req.params.id);
      if (!existing) return res.status(404).json({ error: "Motion composition not found" });

      const b = req.body || {};
      const updates: Record<string, any> = { updatedBy: req.user!.id };

      if (b.title !== undefined) {
        const tc = validateBoundedString(b.title, "title", { required: true, minLength: 2, maxLength: 140 });
        if (!tc.ok) return res.status(400).json({ error: tc.error });
        updates.title = tc.value;
      }
      if (b.directionId !== undefined) {
        if (!isValidMotionDirectionId(b.directionId)) return res.status(400).json({ error: "Invalid directionId" });
        updates.directionId = b.directionId;
      }
      if (b.presetId !== undefined) {
        if (!isValidMotionPresetId(b.presetId)) return res.status(400).json({ error: "Invalid presetId" });
        updates.presetId = b.presetId;
      }
      if (b.aspectRatio !== undefined) {
        if (!isValidMotionAspectRatio(b.aspectRatio)) return res.status(400).json({ error: "Invalid aspectRatio" });
        updates.aspectRatio = b.aspectRatio;
      }
      if (b.paletteId !== undefined) {
        if (!isValidBrandRoomPalette(b.paletteId)) return res.status(400).json({ error: "Invalid paletteId" });
        updates.paletteId = b.paletteId;
      }
      if (b.illustrationId !== undefined) {
        if (!isValidBrandRoomIllustration(b.illustrationId)) return res.status(400).json({ error: "Invalid illustrationId" });
        updates.illustrationId = b.illustrationId;
      }
      if (b.status !== undefined) {
        if (!["draft", "in_review", "approved", "archived"].includes(b.status)) {
          return res.status(400).json({ error: "Invalid status" });
        }
        updates.status = b.status;
      }
      if (b.durationSec !== undefined) {
        updates.durationSec = Math.max(3, Math.min(15, Number(b.durationSec) || existing.durationSec));
      }
      if (b.defaultSpeed !== undefined) {
        updates.defaultSpeed = b.defaultSpeed === 0.5 || b.defaultSpeed === 1.5 ? b.defaultSpeed : 1;
      }
      if (b.loop !== undefined) updates.loop = Boolean(b.loop);
      if (b.showBrandKitFooter !== undefined) updates.showBrandKitFooter = Boolean(b.showBrandKitFooter);
      if (Array.isArray(b.kineticWords)) {
        updates.kineticWords = b.kineticWords.map((w: unknown) => String(w || "").trim().slice(0, 28)).filter(Boolean).slice(0, 6);
      }

      for (const [k, maxLen] of [
        ["eyebrow", 60],
        ["headline", 140],
        ["subheadline", 240],
        ["ctaLabel", 48],
      ] as const) {
        if (b[k] !== undefined) {
          const check = validateBoundedString(b[k], k, { maxLength: maxLen });
          if (!check.ok) return res.status(400).json({ error: check.error });
          updates[k] = check.value;
        }
      }

      const updated = db.updateBrandRoomMotionComposition(existing.id, updates);
      db.createAdminAuditLog({
        adminUserId: req.user!.id,
        adminEmail: req.user!.email,
        adminName: req.user!.fullName,
        adminRole: req.user!.systemRole || "admin",
        action: "BRAND_ROOM_MOTION_UPDATED",
        targetType: "brand_room",
        targetId: existing.id,
        targetName: updated?.title || existing.title,
        details: { updatedFields: Object.keys(updates) },
        ipAddress: req.ip || "127.0.0.1",
        result: "success",
      });

      res.json({ success: true, composition: updated });
    } catch (err: any) {
      console.error("[Brand Room Motion Update Error]", err);
      res.status(500).json({ error: "Failed to update motion composition" });
    }
  }
);

apiRouter.post(
  "/admin/brand-room/motion/:id/export",
  requireAuth,
  requireAdmin(["super_admin", "admin"]),
  (req: AuthenticatedRequest, res: Response) => {
    const existing = db.getBrandRoomMotionCompositionById(req.params.id);
    if (!existing) return res.status(404).json({ error: "Motion composition not found" });
    const format = req.body?.format;
    if (!["html_motion", "poster_png", "svg_frame"].includes(format)) {
      return res.status(400).json({ error: "format must be html_motion, poster_png, or svg_frame" });
    }
    const updated = db.recordBrandRoomMotionExport(existing.id, {
      format,
      exportedBy: req.user!.email,
    });
    res.json({ success: true, composition: updated });
  }
);

apiRouter.delete(
  "/admin/brand-room/motion/:id",
  requireAuth,
  requireAdmin(["super_admin", "admin"]),
  (req: AuthenticatedRequest, res: Response) => {
    const existing = db.getBrandRoomMotionCompositionById(req.params.id);
    if (!existing) return res.status(404).json({ error: "Motion composition not found" });
    db.deleteBrandRoomMotionComposition(existing.id);
    db.createAdminAuditLog({
      adminUserId: req.user!.id,
      adminEmail: req.user!.email,
      adminName: req.user!.fullName,
      adminRole: req.user!.systemRole || "admin",
      action: "BRAND_ROOM_MOTION_DELETED",
      targetType: "brand_room",
      targetId: existing.id,
      targetName: existing.title,
      details: { directionId: existing.directionId },
      ipAddress: req.ip || "127.0.0.1",
      result: "success",
    });
    res.json({ success: true });
  }
);

apiRouter.post(
  "/admin/demo/reset",
  requireAuth,
  requireAdmin(["super_admin"]),
  async (req: AuthenticatedRequest, res: Response) => {
    if (!isDemoModeEnabled()) {
      return res.status(403).json({ error: "Demo mode is disabled in this environment." });
    }
    try {
      const result = await resetDemoData();
      db.createAdminAuditLog({
        adminUserId: req.user!.id,
        adminEmail: req.user!.email,
        adminName: req.user!.fullName,
        adminRole: req.user!.systemRole || "super_admin",
        action: "DEMO_SANDBOX_RESET",
        targetType: "system",
        targetId: "demo_sandbox",
        targetName: "Ephemeral Demo Users",
        details: result,
        ipAddress: req.ip || "127.0.0.1",
        result: "success",
      });
      res.json({ success: true, ...result });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || "Failed to reset demo data" });
    }
  }
);

// =============================================================================
// PHASE 14 — PUBLIC PORTFOLIO & CMS SHOWCASE
// =============================================================================
apiRouter.get("/public/portfolio", (_req: Request, res: Response) => {
  const items = db.getPortfolioCaseStudies(true);
  res.json({ success: true, items, total: items.length });
});

apiRouter.get("/public/portfolio/:slug", (req: Request, res: Response) => {
  const item = db.getPortfolioCaseStudyBySlug(req.params.slug);
  if (!item || item.status !== "published" || item.visibility === "confidential" || !item.clientApproval) {
    return res.status(404).json({ error: "Portfolio case study not found or not published" });
  }
  res.json({ success: true, item });
});

// Phase 26.1: Opt-In Public Artist Showcase & Public Release Landing Pages (Strictly public metadata, never master audio or drafts)
apiRouter.get("/public/artists/:slug", (req: Request, res: Response) => {
  const artistPayload = db.getPublicArtistBySlug(req.params.slug);
  if (!artistPayload) {
    return res.status(404).json({ error: "Public artist profile not found or not enabled" });
  }
  res.json({ success: true, ...artistPayload });
});

apiRouter.get("/public/releases/:slug", (req: Request, res: Response) => {
  const releasePayload = db.getPublicReleaseBySlug(req.params.slug);
  if (!releasePayload) {
    return res.status(404).json({ error: "Public release page not found or not enabled" });
  }
  res.json({ success: true, ...releasePayload });
});

// Retired Brand public showcase route (Phase 1-3 Artist-Only Transformation)
apiRouter.get("/public/brands/:slug", (_req: Request, res: Response) => {
  return res.status(404).json({ error: "Public showcase page not found" });
});

apiRouter.get(
  "/admin/cms/portfolio",
  requireAuth,
  requireAdmin(["super_admin", "admin", "support"]),
  (_req: AuthenticatedRequest, res: Response) => {
    const items = db.getPortfolioCaseStudies(false);
    res.json({ success: true, items, total: items.length });
  }
);

apiRouter.post(
  "/admin/cms/portfolio",
  requireAuth,
  requireAdmin(["super_admin", "admin"]),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const b = req.body || {};
      const { title, summary, track, visibility, clientApproval, status } = b;

      if (!title || typeof title !== "string" || !title.trim()) {
        return res.status(400).json({ error: "Title is required" });
      }

      const imageCheck = validateAssetUrlField(b.imageUrl, "imageUrl");
      if (!imageCheck.ok) {
        return res.status(400).json({ error: imageCheck.error });
      }

      const validVisibility =
        b.visibility === "confidential" || b.visibility === "anonymized" || b.visibility === "public"
          ? b.visibility
          : "public";
      const validStatus = b.status === "published" || b.status === "draft" ? b.status : "draft";

      // Confidentiality & Client Approval Guard
      if (validStatus === "published" && (validVisibility === "confidential" || !clientApproval)) {
        return res.status(400).json({
          error: "Confidential or unapproved projects cannot be published to the public showcase.",
        });
      }

      const item = db.createPortfolioCaseStudy({
        title: title.trim(),
        slug: typeof b.slug === "string" ? b.slug.trim() : undefined,
        track: track === "brand" ? "brand" : "artist",
        category: typeof b.category === "string" && b.category.trim() ? b.category.trim() : "General Direction",
        clientLabel: typeof b.clientLabel === "string" && b.clientLabel.trim() ? b.clientLabel.trim() : "Client Project",
        summary: typeof summary === "string" ? summary : "",
        challenge: typeof b.challenge === "string" ? b.challenge : "",
        approach: typeof b.approach === "string" ? b.approach : "",
        deliverables: Array.isArray(b.deliverables) ? b.deliverables.map((d: any) => String(d)) : [],
        outcomeSummary: typeof b.outcomeSummary === "string" ? b.outcomeSummary : undefined,
        imageUrl: typeof b.imageUrl === "string" ? b.imageUrl.trim() : undefined,
        tags: Array.isArray(b.tags) ? b.tags.map((t: any) => String(t)) : [],
        visibility: validVisibility,
        clientApproval: Boolean(b.clientApproval),
        featured: Boolean(b.featured),
        displayOrder: typeof b.displayOrder === "number" ? b.displayOrder : 0,
        status: validStatus,
        createdBy: req.user!.email,
      });

      db.createAdminAuditLog({
        adminUserId: req.user!.id,
        adminEmail: req.user!.email,
        adminName: req.user!.fullName,
        adminRole: req.user!.systemRole || "admin",
        action: "PORTFOLIO_CASE_STUDY_CREATED",
        targetType: "cms",
        targetId: item.id,
        targetName: item.title,
        details: { track: item.track, status: item.status, visibility: item.visibility },
        ipAddress: req.ip || "127.0.0.1",
        result: "success",
      });

      res.status(201).json({ success: true, item });
    } catch (err: any) {
      console.error("[Portfolio Create Error]", err);
      res.status(500).json({ error: "Failed to create portfolio case study" });
    }
  }
);

apiRouter.put(
  "/admin/cms/portfolio/:id",
  requireAuth,
  requireAdmin(["super_admin", "admin"]),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const existing = db.getPortfolioCaseStudyById(req.params.id);
      if (!existing) {
        return res.status(404).json({ error: "Portfolio case study not found" });
      }

      const b = req.body || {};
      const imageCheck = validateAssetUrlField(b.imageUrl, "imageUrl");
      if (!imageCheck.ok) {
        return res.status(400).json({ error: imageCheck.error });
      }

      const targetVisibility =
        b.visibility === "public" || b.visibility === "anonymized" || b.visibility === "confidential"
          ? b.visibility
          : existing.visibility;
      const targetApproval = b.clientApproval !== undefined ? Boolean(b.clientApproval) : existing.clientApproval;
      const targetStatus =
        b.status === "published" || b.status === "draft" ? b.status : existing.status;

      if (targetStatus === "published" && (targetVisibility === "confidential" || !targetApproval)) {
        return res.status(400).json({
          error: "Confidential or unapproved projects cannot be published to the public showcase.",
        });
      }

      const safeUpdates: Record<string, any> = {
        updatedBy: req.user!.email,
      };
      if (typeof b.title === "string" && b.title.trim()) safeUpdates.title = b.title.trim();
      if (typeof b.slug === "string" && b.slug.trim()) safeUpdates.slug = b.slug.trim();
      if (b.track === "artist" || b.track === "brand") safeUpdates.track = b.track;
      if (typeof b.category === "string") safeUpdates.category = b.category.trim();
      if (typeof b.clientLabel === "string") safeUpdates.clientLabel = b.clientLabel.trim();
      if (typeof b.summary === "string") safeUpdates.summary = b.summary;
      if (typeof b.challenge === "string") safeUpdates.challenge = b.challenge;
      if (typeof b.approach === "string") safeUpdates.approach = b.approach;
      if (Array.isArray(b.deliverables)) safeUpdates.deliverables = b.deliverables.map((d: any) => String(d));
      if (b.outcomeSummary !== undefined) safeUpdates.outcomeSummary = typeof b.outcomeSummary === "string" ? b.outcomeSummary : undefined;
      if (b.imageUrl !== undefined) safeUpdates.imageUrl = typeof b.imageUrl === "string" ? b.imageUrl.trim() : undefined;
      if (Array.isArray(b.tags)) safeUpdates.tags = b.tags.map((t: any) => String(t));
      if (b.visibility === "public" || b.visibility === "anonymized" || b.visibility === "confidential") {
        safeUpdates.visibility = b.visibility;
      }
      if (b.clientApproval !== undefined) safeUpdates.clientApproval = Boolean(b.clientApproval);
      if (b.featured !== undefined) safeUpdates.featured = Boolean(b.featured);
      if (typeof b.displayOrder === "number" && Number.isFinite(b.displayOrder)) safeUpdates.displayOrder = b.displayOrder;
      if (b.status === "published" || b.status === "draft") safeUpdates.status = b.status;

      const updated = db.updatePortfolioCaseStudy(req.params.id, safeUpdates);

      db.createAdminAuditLog({
        adminUserId: req.user!.id,
        adminEmail: req.user!.email,
        adminName: req.user!.fullName,
        adminRole: req.user!.systemRole || "admin",
        action: "PORTFOLIO_CASE_STUDY_UPDATED",
        targetType: "cms",
        targetId: req.params.id,
        targetName: updated?.title || existing.title,
        details: { updates: Object.keys(b) },
        ipAddress: req.ip || "127.0.0.1",
        result: "success",
      });

      res.json({ success: true, item: updated });
    } catch (err: any) {
      console.error("[Portfolio Update Error]", err);
      res.status(500).json({ error: "Failed to update portfolio case study" });
    }
  }
);

apiRouter.delete(
  "/admin/cms/portfolio/:id",
  requireAuth,
  requireAdmin(["super_admin", "admin"]),
  (req: AuthenticatedRequest, res: Response) => {
    const existing = db.getPortfolioCaseStudyById(req.params.id);
    if (!existing) {
      return res.status(404).json({ error: "Portfolio case study not found" });
    }

    db.deletePortfolioCaseStudy(req.params.id);

    db.createAdminAuditLog({
      adminUserId: req.user!.id,
      adminEmail: req.user!.email,
      adminName: req.user!.fullName,
      adminRole: req.user!.systemRole || "admin",
      action: "PORTFOLIO_CASE_STUDY_DELETED",
      targetType: "cms",
      targetId: req.params.id,
      targetName: existing.title,
      details: {},
      ipAddress: req.ip || "127.0.0.1",
      result: "success",
    });

    res.json({ success: true });
  }
);

// =============================================================================
// PHASE 14 — DYNAMIC SEO, GEO DISCOVERABILITY & AUDIT
// =============================================================================
apiRouter.get("/public/seo", (_req: Request, res: Response) => {
  const seo = db.getSeoConfig();
  const kit = db.getBrandRoomBrandKit();
  const emailConfirmedByOwner = Boolean(kit.emailConfirmedByOwner);
  const whatsappClean = (kit.whatsappNumber || "+234-810-446-5924").trim();
  const whatsappDigits = whatsappClean.replace(/[^0-9]/g, "") || "2348104465924";
  res.json({
    success: true,
    seo,
    routeDefaults: PUBLIC_ROUTE_DEFAULTS,
    publicContact: {
      emailConfirmedByOwner,
      officialEmail: emailConfirmedByOwner ? (kit.officialEmail || "").trim() || null : null,
      whatsappNumber: whatsappClean,
      whatsappHref: `https://wa.me/${whatsappDigits}`,
      websiteUrl: (kit.websiteUrl || "https://keedohub.com.ng").trim(),
      location: seo.organizationLocation || "Lagos, Nigeria",
    },
  });
});

apiRouter.get(
  "/admin/seo/audit",
  requireAuth,
  requireAdmin(["super_admin", "admin", "support"]),
  (req: AuthenticatedRequest, res: Response) => {
    const requestOrigin = req.get("host") ? `${req.protocol}://${req.get("host")}` : undefined;
    const config = db.getSeoConfig();
    const audit = runSeoAudit(requestOrigin);
    const robotsPreview = buildRobotsTxt(requestOrigin);
    const sitemapPreview = buildSitemapXml(requestOrigin);
    res.json({ success: true, config, audit, robotsPreview, sitemapPreview });
  }
);

apiRouter.put(
  "/admin/seo/config",
  requireAuth,
  requireAdmin(["super_admin", "admin"]),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const b = req.body || {};
      const patch: Record<string, any> = { ...b };

      if (b.ga4MeasurementId !== undefined) {
        const ga4Check = validateGa4MeasurementId(b.ga4MeasurementId);
        if (!ga4Check.valid) {
          return res.status(400).json({ error: ga4Check.error });
        }
        patch.ga4MeasurementId = ga4Check.normalized;
      }

      if (b.siteUrl !== undefined) {
        const urlCheck = validateSeoSiteUrl(b.siteUrl);
        if (!urlCheck.valid) {
          return res.status(400).json({ error: urlCheck.error });
        }
        patch.siteUrl = urlCheck.normalized;
      }

      const updated = db.updateSeoConfig(patch, req.user!.email);
      const requestOrigin = req.get("host") ? `${req.protocol}://${req.get("host")}` : undefined;
      const audit = runSeoAudit(requestOrigin);
      const robotsPreview = buildRobotsTxt(requestOrigin);
      const sitemapPreview = buildSitemapXml(requestOrigin);

      db.createAdminAuditLog({
        adminUserId: req.user!.id,
        adminEmail: req.user!.email,
        adminName: req.user!.fullName,
        adminRole: req.user!.systemRole || "admin",
        action: "SEO_CONFIG_UPDATED",
        targetType: "system",
        targetId: "seo_config",
        targetName: "Platform SEO Configuration",
        details: { updatedKeys: Object.keys(b) },
        ipAddress: req.ip || "127.0.0.1",
        result: "success",
      });

      res.json({ success: true, config: updated, audit, robotsPreview, sitemapPreview });
    } catch (err: any) {
      console.error("[SEO Config Update Error]", err);
      res.status(500).json({ error: "Failed to update SEO configuration" });
    }
  }
);

// =============================================================================
// PHASE 14 — BRAND ROOM SAVED IDEAS BANK
// =============================================================================
apiRouter.get(
  "/admin/brand-room/ideas/saved",
  requireAuth,
  requireAdmin(["super_admin", "admin", "support"]),
  (req: AuthenticatedRequest, res: Response) => {
    const q = req.query as Record<string, string | undefined>;
    const ideas = db.getBrandRoomIdeas({
      category: q.category,
      status: q.status,
      onlyFavorites: q.onlyFavorites === "true",
    });
    const memoryDiagnostics = analyzeBrandRoomMemory(db.getBrandRoomAssets(), db.getBrandRoomIdeas());
    res.json({ success: true, ideas, total: ideas.length, memoryDiagnostics });
  }
);

apiRouter.post(
  "/admin/brand-room/ideas/saved",
  requireAuth,
  requireAdmin(["super_admin", "admin"]),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const b = req.body || {};
      const titleCheck = validateBoundedString(b.title, "title", { required: true, minLength: 2, maxLength: 160 });
      if (!titleCheck.ok) return res.status(400).json({ error: titleCheck.error });
      const headlineCheck = validateBoundedString(b.headline, "headline", { required: true, minLength: 2, maxLength: 200 });
      if (!headlineCheck.ok) return res.status(400).json({ error: headlineCheck.error });

      const idea = db.createBrandRoomIdea({
        ...b,
        title: titleCheck.value,
        headline: headlineCheck.value,
        createdBy: req.user!.email,
      });

      db.createAdminAuditLog({
        adminUserId: req.user!.id,
        adminEmail: req.user!.email,
        adminName: req.user!.fullName,
        adminRole: req.user!.systemRole || "admin",
        action: "BRAND_ROOM_IDEA_SAVED",
        targetType: "brand_room",
        targetId: idea.id,
        targetName: idea.title,
        details: { category: idea.category, status: idea.status },
        ipAddress: req.ip || "127.0.0.1",
        result: "success",
      });

      res.status(201).json({ success: true, idea });
    } catch (err: any) {
      console.error("[Brand Room Idea Save Error]", err);
      res.status(500).json({ error: "Failed to save Brand Room idea" });
    }
  }
);

apiRouter.patch(
  "/admin/brand-room/ideas/saved/:id",
  requireAuth,
  requireAdmin(["super_admin", "admin"]),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const existing = db.getBrandRoomIdeaById(req.params.id);
      if (!existing) {
        return res.status(404).json({ error: "Saved idea not found" });
      }

      const updated = db.updateBrandRoomIdea(req.params.id, {
        ...req.body,
        updatedBy: req.user!.email,
      });

      res.json({ success: true, idea: updated });
    } catch (err: any) {
      console.error("[Brand Room Idea Patch Error]", err);
      res.status(500).json({ error: "Failed to update saved idea" });
    }
  }
);

apiRouter.delete(
  "/admin/brand-room/ideas/saved/:id",
  requireAuth,
  requireAdmin(["super_admin", "admin"]),
  (req: AuthenticatedRequest, res: Response) => {
    const existing = db.getBrandRoomIdeaById(req.params.id);
    if (!existing) {
      return res.status(404).json({ error: "Saved idea not found" });
    }

    db.deleteBrandRoomIdea(req.params.id);
    res.json({ success: true });
  }
);

// =============================================================================
// PHASE 14 & 15 — DOCUMENT TEMPLATES DB PERSISTENCE & CENTRAL GOVERNANCE
// =============================================================================
apiRouter.get("/public/document-templates", (_req: Request, res: Response) => {
  const templates = getMasterTemplatesCatalog(db.getBusinessDocumentTemplatesOverride()).filter(
    isTemplatePublished
  );
  res.json({ success: true, templates });
});

apiRouter.get(
  "/admin/document-templates",
  requireAuth,
  requireAdmin(["super_admin", "admin", "support"]),
  (_req: AuthenticatedRequest, res: Response) => {
    const templates = getMasterTemplatesCatalog(db.getBusinessDocumentTemplatesOverride());
    res.json({ success: true, templates });
  }
);

apiRouter.put(
  "/admin/document-templates",
  requireAuth,
  requireAdmin(["super_admin", "admin"]),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const { templates } = req.body || {};
      if (!Array.isArray(templates)) {
        return res.status(400).json({ error: "Templates array is required" });
      }

      const normalized = templates.map((t: any) =>
        normalizeDocumentTemplate({
          ...t,
          updatedAt: new Date().toISOString(),
          updatedBy: req.user!.email,
        })
      );
      const updated = db.updateBusinessDocumentTemplates(normalized, req.user!.email);

      db.createAdminAuditLog({
        adminUserId: req.user!.id,
        adminEmail: req.user!.email,
        adminName: req.user!.fullName,
        adminRole: req.user!.systemRole || "admin",
        action: "DOCUMENT_TEMPLATES_UPDATED",
        targetType: "document_template",
        targetId: "business_document_templates",
        targetName: "Master Document Templates",
        details: { count: updated.length },
        ipAddress: req.ip || "127.0.0.1",
        result: "success",
      });

      res.json({ success: true, templates: updated });
    } catch (err: any) {
      console.error("[Document Templates Update Error]", err);
      res.status(500).json({ error: "Failed to update business document templates" });
    }
  }
);

// =============================================================================
// PHASE 15 — CENTRAL DOCUMENT STUDIO (ADMIN CONTROL CENTER)
// =============================================================================
apiRouter.get(
  "/admin/document-studio/overview",
  requireAuth,
  requireAdmin(["super_admin", "admin", "support"]),
  (_req: AuthenticatedRequest, res: Response) => {
    const templates = getMasterTemplatesCatalog(db.getBusinessDocumentTemplatesOverride());
    const requests = db.getDocumentRequests().map((r) => {
      const ws = db.getWorkspaceById(r.workspaceId);
      const u = db.getUserById(r.userId);
      return {
        ...r,
        workspaceName: ws?.name || r.identitySnapshot?.displayName || r.workspaceId,
        workspaceIdentityType: ws?.identityType || r.audience || "brand",
        requesterName: u?.fullName || r.identitySnapshot?.ownerName || "Member",
        requesterEmail: u?.email || r.identitySnapshot?.email || "",
      };
    });
    const generatedDocuments = db.getGeneratedDocuments().map((d) => {
      const ws = db.getWorkspaceById(d.workspaceId);
      return {
        ...d,
        workspaceName: ws?.name || d.identitySnapshot?.displayName || d.workspaceId,
        workspaceIdentityType: ws?.identityType || "brand",
      };
    });
    const versions = db.getDocumentTemplateVersions();
    const auditLogs = db
      .getAdminAuditLogs({ limit: 100 })
      .filter(
        (l) =>
          l.targetType === "document_template" ||
          l.targetType === "document_request" ||
          l.targetType === "generated_document" ||
          String(l.action || "").includes("DOCUMENT")
      );

    res.json({
      success: true,
      templates,
      requests,
      generatedDocuments,
      versions,
      auditLogs,
    });
  }
);

apiRouter.post(
  "/admin/document-studio/templates",
  requireAuth,
  requireAdmin(["super_admin", "admin"]),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const payload = req.body || {};
      if (!payload.name || !String(payload.name).trim()) {
        return res.status(400).json({ error: "Template name is required" });
      }
      const catalog = getMasterTemplatesCatalog(db.getBusinessDocumentTemplatesOverride());
      const id =
        payload.id && String(payload.id).trim()
          ? String(payload.id).trim()
          : `tpl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      if (catalog.some((t) => t.id === id)) {
        return res.status(409).json({ error: "A master template with this ID already exists" });
      }
      const now = new Date().toISOString();
      const created = normalizeDocumentTemplate({
        ...payload,
        id,
        isCustom: true,
        version: 1,
        lifecycle: payload.lifecycle || "draft",
        enabled: (payload.lifecycle || "draft") === "published",
        updatedAt: now,
        updatedBy: req.user!.email,
        versionHistory: [
          {
            version: 1,
            updatedAt: now,
            updatedBy: req.user!.email,
            note: payload.versionNote || "Initial master template creation",
          },
        ],
      });

      const nextCatalog = [...catalog, created];
      db.updateBusinessDocumentTemplates(nextCatalog, req.user!.email);
      db.addDocumentTemplateVersion({
        templateId: created.id,
        version: created.version || 1,
        note: "Initial master template created",
        updatedBy: req.user!.email,
        snapshot: created,
      });
      db.createAdminAuditLog({
        adminUserId: req.user!.id,
        adminEmail: req.user!.email,
        adminName: req.user!.fullName,
        adminRole: req.user!.systemRole || "admin",
        action: "DOCUMENT_TEMPLATE_CREATED",
        targetType: "document_template",
        targetId: created.id,
        targetName: created.name,
        details: { audience: created.audience, lifecycle: created.lifecycle, designFamily: created.designFamily },
        ipAddress: req.ip || "127.0.0.1",
        result: "success",
      });

      res.status(201).json({ success: true, template: created, templates: nextCatalog });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || "Failed to create template" });
    }
  }
);

apiRouter.put(
  "/admin/document-studio/templates/:templateId",
  requireAuth,
  requireAdmin(["super_admin", "admin"]),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const { templateId } = req.params;
      const catalog = getMasterTemplatesCatalog(db.getBusinessDocumentTemplatesOverride());
      const idx = catalog.findIndex((t) => t.id === templateId);
      if (idx === -1) {
        return res.status(404).json({ error: "Master template not found" });
      }
      const existing = catalog[idx];
      const patch = req.body || {};
      const shouldBump = patch.bumpVersion !== false;
      const nextVersion = shouldBump ? (existing.version || 1) + 1 : existing.version || 1;
      const now = new Date().toISOString();
      const note = String(patch.versionNote || "Updated master template schema & design settings").trim();

      const updated = normalizeDocumentTemplate({
        ...existing,
        ...patch,
        id: existing.id,
        version: nextVersion,
        updatedAt: now,
        updatedBy: req.user!.email,
        versionHistory: [
          { version: nextVersion, updatedAt: now, updatedBy: req.user!.email, note },
          ...(existing.versionHistory || []),
        ].slice(0, 30),
      });

      const nextCatalog = [...catalog];
      nextCatalog[idx] = updated;
      db.updateBusinessDocumentTemplates(nextCatalog, req.user!.email);
      db.addDocumentTemplateVersion({
        templateId: updated.id,
        version: updated.version || nextVersion,
        note,
        updatedBy: req.user!.email,
        snapshot: updated,
      });
      db.createAdminAuditLog({
        adminUserId: req.user!.id,
        adminEmail: req.user!.email,
        adminName: req.user!.fullName,
        adminRole: req.user!.systemRole || "admin",
        action: "DOCUMENT_TEMPLATE_UPDATED",
        targetType: "document_template",
        targetId: updated.id,
        targetName: updated.name,
        details: { version: updated.version, lifecycle: updated.lifecycle, audience: updated.audience, note },
        ipAddress: req.ip || "127.0.0.1",
        result: "success",
      });

      res.json({ success: true, template: updated, templates: nextCatalog });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || "Failed to update template" });
    }
  }
);

apiRouter.post(
  "/admin/document-studio/templates/:templateId/duplicate",
  requireAuth,
  requireAdmin(["super_admin", "admin"]),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const { templateId } = req.params;
      const catalog = getMasterTemplatesCatalog(db.getBusinessDocumentTemplatesOverride());
      const source = catalog.find((t) => t.id === templateId);
      if (!source) {
        return res.status(404).json({ error: "Source template not found" });
      }
      const now = new Date().toISOString();
      const clone = normalizeDocumentTemplate({
        ...source,
        id: `${source.id}-copy-${Date.now().toString(36)}`,
        name: `${source.name} (Copy)`,
        isCustom: true,
        lifecycle: "draft",
        enabled: false,
        version: 1,
        updatedAt: now,
        updatedBy: req.user!.email,
        versionHistory: [
          {
            version: 1,
            updatedAt: now,
            updatedBy: req.user!.email,
            note: `Duplicated from ${source.name} (v${source.version || 1})`,
          },
        ],
      });
      const nextCatalog = [...catalog, clone];
      db.updateBusinessDocumentTemplates(nextCatalog, req.user!.email);
      db.addDocumentTemplateVersion({
        templateId: clone.id,
        version: 1,
        note: `Duplicated from ${source.id}`,
        updatedBy: req.user!.email,
        snapshot: clone,
      });
      db.createAdminAuditLog({
        adminUserId: req.user!.id,
        adminEmail: req.user!.email,
        adminName: req.user!.fullName,
        adminRole: req.user!.systemRole || "admin",
        action: "DOCUMENT_TEMPLATE_DUPLICATED",
        targetType: "document_template",
        targetId: clone.id,
        targetName: clone.name,
        details: { sourceId: source.id },
        ipAddress: req.ip || "127.0.0.1",
        result: "success",
      });

      res.status(201).json({ success: true, template: clone, templates: nextCatalog });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || "Failed to duplicate template" });
    }
  }
);

apiRouter.patch(
  "/admin/document-studio/templates/:templateId/lifecycle",
  requireAuth,
  requireAdmin(["super_admin", "admin"]),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const { templateId } = req.params;
      const { lifecycle, note } = req.body || {};
      if (!["draft", "review", "published", "unpublished", "archived"].includes(lifecycle)) {
        return res.status(400).json({ error: "Invalid lifecycle status" });
      }
      const catalog = getMasterTemplatesCatalog(db.getBusinessDocumentTemplatesOverride());
      const idx = catalog.findIndex((t) => t.id === templateId);
      if (idx === -1) {
        return res.status(404).json({ error: "Master template not found" });
      }
      const existing = catalog[idx];
      const now = new Date().toISOString();
      const updated = normalizeDocumentTemplate({
        ...existing,
        lifecycle,
        enabled: lifecycle === "published",
        updatedAt: now,
        updatedBy: req.user!.email,
      });
      const nextCatalog = [...catalog];
      nextCatalog[idx] = updated;
      db.updateBusinessDocumentTemplates(nextCatalog, req.user!.email);
      db.createAdminAuditLog({
        adminUserId: req.user!.id,
        adminEmail: req.user!.email,
        adminName: req.user!.fullName,
        adminRole: req.user!.systemRole || "admin",
        action: `DOCUMENT_TEMPLATE_${String(lifecycle).toUpperCase()}`,
        targetType: "document_template",
        targetId: updated.id,
        targetName: updated.name,
        details: { previousLifecycle: existing.lifecycle, nextLifecycle: lifecycle, note },
        ipAddress: req.ip || "127.0.0.1",
        result: "success",
      });

      res.json({ success: true, template: updated, templates: nextCatalog });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || "Failed to update lifecycle" });
    }
  }
);

apiRouter.get(
  "/admin/document-studio/requests",
  requireAuth,
  requireAdmin(["super_admin", "admin", "support"]),
  (_req: AuthenticatedRequest, res: Response) => {
    const requests = db.getDocumentRequests().map((r) => {
      const ws = db.getWorkspaceById(r.workspaceId);
      const u = db.getUserById(r.userId);
      return {
        ...r,
        workspaceName: ws?.name || r.identitySnapshot?.displayName || r.workspaceId,
        workspaceIdentityType: ws?.identityType || r.audience || "brand",
        requesterName: u?.fullName || r.identitySnapshot?.ownerName || "Member",
        requesterEmail: u?.email || r.identitySnapshot?.email || "",
      };
    });
    res.json({ success: true, requests });
  }
);

apiRouter.patch(
  "/admin/document-studio/requests/:requestId",
  requireAuth,
  requireAdmin(["super_admin", "admin"]),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const existing = db.getDocumentRequestById(req.params.requestId);
      if (!existing) {
        return res.status(404).json({ error: "Document request not found" });
      }
      const { status, adminNotes, infoPrompt, generatedDocumentId } = req.body || {};
      const nextStatus = status || existing.status;

      if (!isValidDocumentRequestTransition(existing.status, nextStatus)) {
        return res.status(400).json({
          error: `Invalid request transition from '${existing.status}' to '${nextStatus}'`,
        });
      }

      const now = new Date().toISOString();
      const ws = db.getWorkspaceById(existing.workspaceId);
      const requester = db.getUserById(existing.userId);
      const templates = getMasterTemplatesCatalog(db.getBusinessDocumentTemplatesOverride());
      const tpl =
        (existing.templateSnapshot as any) ||
        resolveMasterTemplate(existing.templateId, db.getBusinessDocumentTemplatesOverride()) ||
        templates[0];

      let generatedDoc: any = existing.generatedDocumentId
        ? db.getGeneratedDocumentById(existing.generatedDocumentId)
        : undefined;
      let finalGeneratedDocId = generatedDocumentId || existing.generatedDocumentId;

      if ((nextStatus === "approved" || nextStatus === "ready") && !generatedDoc && ws) {
        const wsReleases = ws.identityType === "artist" ? db.getReleases(ws.id) : [];
        const identityCtx = resolveWorkspaceDocumentIdentity({
          workspace: ws,
          user: requester,
          brandCore: ws.identityType === "brand" ? db.getBrandCore(ws.id) : undefined,
          brandDna: ws.identityType === "brand" ? db.getBrandDNA(ws.id) : null,
          artistDna: ws.identityType === "artist" ? db.getArtistDNA(ws.id) : null,
          releases: wsReleases,
          releaseId: existing.releaseId,
        });

        const resolvedValues = buildResolvedDocumentValues(
          tpl,
          identityCtx,
          existing.requestedFields || {}
        );

        const docTitle =
          resolvedValues.title ||
          resolvedValues.subject ||
          resolvedValues.headline ||
          resolvedValues.trackTitle ||
          tpl.name;

        generatedDoc = db.createGeneratedDocument({
          requestId: existing.id,
          workspaceId: existing.workspaceId,
          userId: existing.userId,
          templateId: tpl.id,
          templateName: tpl.name,
          templateCategory: tpl.category,
          documentType: tpl.documentType || "epk",
          scope: existing.scope || tpl.scope || "evergreen",
          releaseId: existing.releaseId,
          releaseTitle: existing.releaseTitle || identityCtx.releaseTitle,
          templateVersion: existing.templateVersion || tpl.version || 1,
          templateSnapshot: JSON.parse(JSON.stringify(tpl)),
          title: docTitle,
          designFamily: existing.designFamily || tpl.designFamily || "editorial",
          pageFormat: existing.pageFormat || tpl.pageFormat || "A4",
          identitySnapshot: identityCtx,
          resolvedValues,
          approvedBy: req.user!.id,
          approvedByName: req.user!.fullName,
          approvedAt: now,
          downloadAllowed: true,
          status: "ready",
        });
        finalGeneratedDocId = generatedDoc.id;
      }

      const historyEntry = {
        status: nextStatus,
        actorId: req.user!.id,
        actorName: req.user!.fullName,
        note: infoPrompt || adminNotes || `Request updated to ${nextStatus}`,
        at: now,
      };

      const updated = db.updateDocumentRequest(existing.id, {
        status: nextStatus,
        adminNotes: adminNotes !== undefined ? adminNotes : existing.adminNotes,
        infoPrompt: infoPrompt !== undefined ? infoPrompt : existing.infoPrompt,
        generatedDocumentId: finalGeneratedDocId,
        templateSnapshot: existing.templateSnapshot || JSON.parse(JSON.stringify(tpl)),
        reviewedBy: req.user!.id,
        reviewedByName: req.user!.fullName,
        reviewedAt: now,
        approvedAt:
          nextStatus === "approved" || nextStatus === "ready"
            ? existing.approvedAt || now
            : existing.approvedAt,
        readyAt:
          nextStatus === "ready" || (nextStatus === "approved" && generatedDoc)
            ? existing.readyAt || now
            : existing.readyAt,
        history: [...(existing.history || []), historyEntry],
      });

      db.createAdminAuditLog({
        adminUserId: req.user!.id,
        adminEmail: req.user!.email,
        adminName: req.user!.fullName,
        adminRole: req.user!.systemRole || "admin",
        action: `DOCUMENT_REQUEST_${String(nextStatus).toUpperCase()}`,
        targetType: "document_request",
        targetId: updated.id,
        targetName: tpl.name,
        details: {
          workspaceId: updated.workspaceId,
          templateId: updated.templateId,
          generatedDocumentId: finalGeneratedDocId,
          adminNotes,
          infoPrompt,
        },
        ipAddress: req.ip || "127.0.0.1",
        result: "success",
      });

      if (ws) {
        const msg =
          nextStatus === "needs_information"
            ? `Admin requested additional details for ${tpl.name}: ${infoPrompt || adminNotes || "Please review."}`
            : nextStatus === "approved" || nextStatus === "ready"
            ? `${tpl.name} is approved and ready for preview & export.`
            : nextStatus === "rejected"
            ? `Your request for ${tpl.name} was not approved. ${adminNotes || ""}`
            : `${tpl.name} request moved to ${nextStatus.replace(/_/g, " ")}.`;

        if (nextStatus === "needs_information") {
          db.emitOperationalNotification(ws.id, {
            eventType: "clarificationAlerts",
            fingerprint: `doc_req_info:${updated.id}`,
            title: `Info Needed: ${tpl.name}`,
            message: msg,
            category: "documents",
            severity: "high",
            type: "warning",
            actionTab: "documents",
            actionLabel: "Open Documents",
            entityType: "document_request",
            entityId: updated.id,
            entityTitle: tpl.name,
            userId: existing.userId,
          });
        } else {
          if (nextStatus === "approved" || nextStatus === "ready" || nextStatus === "rejected") {
            db.resolveNotificationsByFingerprintPrefix(ws.id, `doc_req_info:${updated.id}`);
          }
          void notificationService.emit({
            workspaceId: ws.id,
            eventType: nextStatus === "approved" || nextStatus === "ready" ? "documents.ready" : "documents.request_updated",
            title: nextStatus === "approved" || nextStatus === "ready" ? `Document Ready: ${tpl.name}` : `Document Update: ${tpl.name}`,
            message: msg,
            category: "documents",
            severity: nextStatus === "approved" || nextStatus === "ready" ? "medium" : "low",
            type: nextStatus === "approved" || nextStatus === "ready" ? "success" : "info",
            userId: existing.userId,
            entityType: "document_request",
            entityId: updated.id,
            entityTitle: tpl.name,
            actionTab: "documents",
            actionLabel: "Open Documents",
            idempotencyKey: `doc_req_upd:${updated.id}:${nextStatus}:${now}`,
            channels: ["in_app"],
          });
        }
      }

      res.json({ success: true, request: updated, generatedDocument: generatedDoc || null });
    } catch (err: any) {
      res.status(400).json({ error: err.message || "Failed to update document request" });
    }
  }
);

function sanitizeDocumentRequestForArtist(reqObj: any) {
  if (!reqObj || typeof reqObj !== "object") return reqObj;
  const { adminNotes: _adminNotes, history, ...safeFields } = reqObj;
  const safeHistory = Array.isArray(history)
    ? history.map((entry: any) => {
        const isCustomerVisibleNote =
          entry?.actorId === reqObj.userId || entry?.status === "needs_information";
        return {
          status: entry?.status,
          actorName: entry?.actorName,
          at: entry?.at,
          note: isCustomerVisibleNote
            ? entry?.note
            : `Status updated to ${String(entry?.status || "updated").replace(/_/g, " ")}.`,
        };
      })
    : [];
  return {
    ...safeFields,
    history: safeHistory,
  };
}

// Workspace Document Catalog, Requests & Authorized Personalized Downloads
apiRouter.get(
  "/workspaces/:workspaceId/document-catalog",
  requireAuth,
  requireWorkspaceAccess,
  (req: AuthenticatedRequest, res: Response) => {
    const ws = db.getWorkspaceById(req.params.workspaceId);
    if (!ws) return res.status(404).json({ error: "Workspace not found" });

    const user = db.getUserById(req.user!.id);
    const allTemplates = getMasterTemplatesCatalog(db.getBusinessDocumentTemplatesOverride());
    const visibleTemplates = allTemplates.filter(
      (t) => isTemplatePublished(t) && isTemplateVisibleToIdentity(t, ws.identityType)
    );
    const wsReleases = ws.identityType === "artist" ? db.getReleases(ws.id) : [];
    const wsAssets = db.getAssets(ws.id);
    const requestedReleaseId =
      typeof req.query.releaseId === "string" && req.query.releaseId.trim()
        ? req.query.releaseId.trim()
        : undefined;
    const validReleaseId =
      requestedReleaseId && wsReleases.some((r) => r.id === requestedReleaseId)
        ? requestedReleaseId
        : undefined;

    const artistDna = ws.identityType === "artist" ? db.getArtistDNA(ws.id) : null;
    const identityContext = resolveWorkspaceDocumentIdentity({
      workspace: ws,
      user,
      brandCore: ws.identityType === "brand" ? db.getBrandCore(ws.id) : undefined,
      brandDna: ws.identityType === "brand" ? db.getBrandDNA(ws.id) : null,
      artistDna,
      releases: wsReleases,
      assets: wsAssets,
      releaseId: validReleaseId,
    });

    const entitlements = db.getWorkspaceEntitlements(ws.id, true);
    const requests = db.getDocumentRequests(ws.id).map(sanitizeDocumentRequestForArtist);
    const generatedDocuments = db.getGeneratedDocuments(ws.id).map((doc) => {
      const targetCtx =
        doc.scope === "release_specific" && doc.releaseId
          ? resolveWorkspaceDocumentIdentity({
              workspace: ws,
              user,
              artistDna,
              releases: wsReleases,
              assets: wsAssets,
              releaseId: doc.releaseId,
              strictReleaseScope: true,
            })
          : identityContext;
      const freshness = evaluateDocumentFreshness(doc, targetCtx);
      return {
        ...doc,
        freshness,
      };
    });
    const legacyBusinessDocuments =
      ws.identityType === "brand" ? db.getBusinessDocuments(ws.id) : [];

    res.json({
      success: true,
      identityContext,
      templates: visibleTemplates,
      requests,
      generatedDocuments,
      legacyBusinessDocuments,
      releasesSummary: wsReleases
        .filter((r: any) => r && !r.archived && r.status !== "cancelled")
        .map((r: any) => ({
          id: r.id,
          title: r.title,
          artistName: r.artistName || identityContext.displayName,
          releaseType: r.releaseType || "Release",
          releaseDate: r.releaseDate || "",
          status: r.status || "draft",
          hasCover: Boolean(r.coverUrl),
          trackCount: Array.isArray(r.tracks) ? r.tracks.length : 0,
        })),
      eligibility: {
        effectiveTier: entitlements?.effectiveTier || "free",
        identityType: ws.identityType,
      },
    });
  }
);

apiRouter.get(
  "/workspaces/:workspaceId/document-requests",
  requireAuth,
  requireWorkspaceAccess,
  (req: AuthenticatedRequest, res: Response) => {
    const requests = db.getDocumentRequests(req.params.workspaceId).map(sanitizeDocumentRequestForArtist);
    res.json({ success: true, requests });
  }
);

apiRouter.post(
  "/workspaces/:workspaceId/document-requests",
  requireAuth,
  requireWorkspaceAccess,
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const ws = db.getWorkspaceById(req.params.workspaceId);
      if (!ws) return res.status(404).json({ error: "Workspace not found" });
      if (!canEditWorkspaceContent(req.user!, ws.id)) {
        return res.status(403).json({ error: "Forbidden: Insufficient permissions to submit document requests" });
      }

      const { templateId, requestDetails, requestedFields, allowDuplicate, releaseId } = req.body || {};
      if (!templateId) {
        return res.status(400).json({ error: "templateId is required" });
      }

      if (String(templateId).trim().startsWith("brand-")) {
        return res.status(403).json({
          error: "Brand-only templates are retired; select an active artist document template.",
        });
      }

      const tpl = resolveMasterTemplate(String(templateId), db.getBusinessDocumentTemplatesOverride());
      if (!tpl) {
        return res.status(404).json({ error: "Master template not found" });
      }
      if (!isTemplatePublished(tpl)) {
        return res.status(403).json({ error: "This document template is not published for workspace requests" });
      }
      if (!isTemplateVisibleToIdentity(tpl, ws.identityType)) {
        return res.status(403).json({
          error: `Template '${tpl.name}' is restricted to ${tpl.audience} workspaces`,
        });
      }

      const entitlements = db.getWorkspaceEntitlements(ws.id, true);
      if (
        tpl.accessTier === "pro" &&
        entitlements?.effectiveTier !== "pro" &&
        entitlements?.effectiveTier !== "premier"
      ) {
        return res.status(403).json({
          error: `${tpl.name} requires a Pro or Premier workspace plan before requesting production.`,
          code: "PRO_PLAN_REQUIRED",
        });
      }

      const wsReleases = ws.identityType === "artist" ? db.getReleases(ws.id) : [];
      const resolvedReleaseId =
        typeof releaseId === "string" && releaseId.trim() ? releaseId.trim() : undefined;
      let linkedRelease: any = undefined;
      if (resolvedReleaseId) {
        linkedRelease = wsReleases.find((r) => r.id === resolvedReleaseId);
        if (!linkedRelease) {
          return res.status(404).json({ error: "Referenced release not found in this workspace" });
        }
      }

      const existingReqs = db.getDocumentRequests(ws.id);
      const duplicateOpen = existingReqs.find(
        (r) =>
          r.templateId === tpl.id &&
          (!resolvedReleaseId || r.releaseId === resolvedReleaseId) &&
          ["requested", "under_review", "needs_information", "in_production"].includes(r.status)
      );
      if (duplicateOpen && !allowDuplicate) {
        return res.status(409).json({
          error: "An active request for this template is already pending review. Update or await its decision before submitting another.",
          existingRequestId: duplicateOpen.id,
        });
      }

      const user = db.getUserById(req.user!.id);
      const identityCtx = resolveWorkspaceDocumentIdentity({
        workspace: ws,
        user,
        brandCore: ws.identityType === "brand" ? db.getBrandCore(ws.id) : undefined,
        brandDna: ws.identityType === "brand" ? db.getBrandDNA(ws.id) : null,
        artistDna: ws.identityType === "artist" ? db.getArtistDNA(ws.id) : null,
        releases: wsReleases,
        releaseId: linkedRelease?.id,
      });

      const resolvedFields = buildResolvedDocumentValues(
        tpl,
        identityCtx,
        requestedFields && typeof requestedFields === "object" ? requestedFields : {}
      );

      const reqObj = db.createDocumentRequest(ws.id, {
        userId: req.user!.id,
        templateId: tpl.id,
        templateName: tpl.name,
        templateCategory: tpl.category,
        audience: tpl.audience || "artist",
        scope: tpl.scope || "evergreen",
        releaseId: linkedRelease?.id,
        releaseTitle: linkedRelease?.title,
        designFamily: tpl.designFamily || "editorial",
        pageFormat: tpl.pageFormat || "A4",
        templateVersion: tpl.version || 1,
        requestDetails: typeof requestDetails === "string" ? requestDetails.trim() : "",
        requestedFields: resolvedFields,
        identitySnapshot: identityCtx,
        verifiedFields: identityCtx.verifiedFields,
        missingIdentityFields: identityCtx.missingProfileFields.map((m) => m.key),
        templateSnapshot: JSON.parse(JSON.stringify(tpl)),
      });

      void notificationService.emit({
        workspaceId: ws.id,
        eventType: "documents.request_submitted",
        title: `Document Requested: ${tpl.name}`,
        message: `Your request for '${tpl.name}' has been queued for admin review.`,
        category: "documents",
        severity: "low",
        type: "info",
        userId: req.user!.id,
        entityType: "document_request",
        entityId: reqObj.id,
        entityTitle: tpl.name,
        actionTab: "documents",
        actionLabel: "Open Documents",
        idempotencyKey: `doc_req_sub:${reqObj.id}`,
        channels: ["in_app"],
      });

      res.status(201).json({ success: true, request: sanitizeDocumentRequestForArtist(reqObj) });
    } catch (err: any) {
      res.status(400).json({ error: err.message || "Failed to create document request" });
    }
  }
);

apiRouter.patch(
  "/workspaces/:workspaceId/document-requests/:requestId",
  requireAuth,
  requireWorkspaceAccess,
  (req: AuthenticatedRequest, res: Response) => {
    try {
      if (!canEditWorkspaceContent(req.user!, req.params.workspaceId)) {
        return res.status(403).json({ error: "Forbidden: Insufficient permissions to update document requests" });
      }
      const existing = db.getDocumentRequestById(req.params.requestId);
      if (!existing || existing.workspaceId !== req.params.workspaceId) {
        return res.status(404).json({ error: "Document request not found in this workspace" });
      }

      const { action, infoResponse, requestedFields, requestDetails } = req.body || {};
      const now = new Date().toISOString();
      const user = db.getUserById(req.user!.id);

      if (action === "cancel") {
        if (!["requested", "under_review", "needs_information"].includes(existing.status)) {
          return res.status(400).json({ error: "Only pending requests can be cancelled" });
        }
        const updated = db.updateDocumentRequest(existing.id, {
          status: "cancelled",
          history: [
            ...(existing.history || []),
            {
              status: "cancelled",
              actorId: req.user!.id,
              actorName: user?.fullName || "Workspace Member",
              note: "Cancelled by workspace requester.",
              at: now,
            },
          ],
        });
        return res.json({ success: true, request: sanitizeDocumentRequestForArtist(updated) });
      }

      if (action === "submit_info" || existing.status === "needs_information") {
        if (!["needs_information", "requested", "under_review"].includes(existing.status)) {
          return res.status(400).json({ error: "This request cannot accept field updates right now" });
        }
        const mergedFields = {
          ...(existing.requestedFields || {}),
          ...(requestedFields && typeof requestedFields === "object" ? requestedFields : {}),
        };
        const updated = db.updateDocumentRequest(existing.id, {
          status: "under_review",
          infoResponse: typeof infoResponse === "string" ? infoResponse.trim() : existing.infoResponse,
          requestDetails: typeof requestDetails === "string" ? requestDetails.trim() : existing.requestDetails,
          requestedFields: mergedFields,
          history: [
            ...(existing.history || []),
            {
              status: "under_review",
              actorId: req.user!.id,
              actorName: user?.fullName || "Workspace Member",
              note: infoResponse || "Submitted updated information for review.",
              at: now,
            },
          ],
        });
        db.resolveNotificationsByFingerprintPrefix(req.params.workspaceId, `doc_req_info:${existing.id}`);
        void notificationService.emit({
          workspaceId: req.params.workspaceId,
          eventType: "documents.request_updated",
          title: `Document Details Submitted: ${existing.templateName}`,
          message: `Updated details for '${existing.templateName}' sent back for review.`,
          category: "documents",
          severity: "low",
          type: "info",
          userId: req.user!.id,
          entityType: "document_request",
          entityId: existing.id,
          entityTitle: existing.templateName,
          actionTab: "documents",
          actionLabel: "Open Documents",
          idempotencyKey: `doc_req_info_recv:${existing.id}:${Date.now()}`,
          channels: ["in_app"],
        });

        return res.json({ success: true, request: sanitizeDocumentRequestForArtist(updated) });
      }

      return res.status(400).json({ error: "Unsupported request update action" });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || "Failed to update request" });
    }
  }
);

apiRouter.get(
  "/workspaces/:workspaceId/generated-documents",
  requireAuth,
  requireWorkspaceAccess,
  (req: AuthenticatedRequest, res: Response) => {
    const documents = db.getGeneratedDocuments(req.params.workspaceId);
    res.json({ success: true, documents });
  }
);

apiRouter.get(
  "/workspaces/:workspaceId/generated-documents/:docId",
  requireAuth,
  requireWorkspaceAccess,
  (req: AuthenticatedRequest, res: Response) => {
    const doc = db.getGeneratedDocumentById(req.params.docId);
    if (!doc || doc.workspaceId !== req.params.workspaceId) {
      return res.status(404).json({ error: "Generated document not found" });
    }
    res.json({ success: true, document: doc });
  }
);

// Phase 3: AI-Assisted EPK Builder grounded strictly in Artist DNA, releases, and approved assets
apiRouter.post(
  "/workspaces/:workspaceId/documents/epk-assist",
  requireAuth,
  requireWorkspaceAccess,
  requireWorkspaceIdentity("artist"),
  aiRateLimit,
  async (req: AuthenticatedRequest, res: Response) => {
    const wsId = req.params.workspaceId;
    if (!canEditWorkspaceContent(req.user!, wsId)) {
      return res.status(403).json({ error: "Forbidden: Editor permissions required to generate EPK drafts." });
    }
    try {
      const result = await buildAiAssistedEpkDraft({
        workspaceId: wsId,
        targetReleaseId: req.body?.releaseId ? String(req.body.releaseId) : undefined,
        focusTone:
          req.body?.focusTone === "concise_press" || req.body?.focusTone === "booking_pitch"
            ? req.body.focusTone
            : "editorial",
        saveAsDocumentDraft: Boolean(req.body?.saveAsDocumentDraft),
        actorName: req.user?.fullName || req.user?.email || "Artist",
        useAi: Boolean(req.body?.useAi),
      });
      await db.flushPersistence();
      return res.json({ success: true, ...result });
    } catch (err: any) {
      return res.status(err?.statusCode || 400).json({ error: err?.message || "EPK assist generation failed." });
    }
  }
);

apiRouter.post(
  "/workspaces/:workspaceId/generated-documents/generate",
  requireAuth,
  requireWorkspaceAccess,
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const ws = db.getWorkspaceById(req.params.workspaceId);
      if (!ws) return res.status(404).json({ error: "Workspace not found" });
      if (!canEditWorkspaceContent(req.user!, ws.id)) {
        return res.status(403).json({ error: "Forbidden: Insufficient permissions to generate documents" });
      }
      const { templateId, releaseId, overrides } = req.body || {};
      if (!templateId || typeof templateId !== "string") {
        return res.status(400).json({ error: "templateId is required" });
      }
      const tpl = resolveMasterTemplate(templateId, db.getBusinessDocumentTemplatesOverride());
      if (!tpl || !isTemplatePublished(tpl) || !isTemplateVisibleToIdentity(tpl, ws.identityType)) {
        return res.status(404).json({ error: "Document template not available for this workspace" });
      }
      const entitlements = db.getWorkspaceEntitlements(ws.id, true);
      if (
        tpl.accessTier === "pro" &&
        entitlements?.effectiveTier !== "pro" &&
        entitlements?.effectiveTier !== "premier"
      ) {
        return res.status(403).json({
          error: `${tpl.name} requires an active Pro or Premier plan.`,
          code: "PRO_PLAN_REQUIRED",
        });
      }

      const wsReleases = ws.identityType === "artist" ? db.getReleases(ws.id) : [];
      const wsAssets = db.getAssets(ws.id);
      const isReleaseScoped = tpl.scope === "release_specific";
      let linkedRelease: any = undefined;
      if (isReleaseScoped) {
        if (!releaseId || typeof releaseId !== "string") {
          return res.status(400).json({ error: "Select a release before generating a release-specific document." });
        }
        linkedRelease = wsReleases.find((r) => r.id === releaseId.trim());
        if (!linkedRelease) {
          return res.status(404).json({ error: "Selected release not found in this workspace" });
        }
      }

      const user = db.getUserById(req.user!.id);
      const artistDna = ws.identityType === "artist" ? db.getArtistDNA(ws.id) : null;
      const identityCtx = resolveWorkspaceDocumentIdentity({
        workspace: ws,
        user,
        artistDna,
        releases: wsReleases,
        assets: wsAssets,
        releaseId: linkedRelease?.id,
        strictReleaseScope: isReleaseScoped,
      });

      const baseValues = buildCanonicalDocumentPrefill(tpl, identityCtx);
      const safeOverrides: Record<string, string> = {};
      const manualKeys: string[] = [];
      if (overrides && typeof overrides === "object") {
        for (const [k, v] of Object.entries(overrides as Record<string, unknown>)) {
          if (typeof v === "string" && v.trim() !== "") {
            safeOverrides[k] = v.trim();
            if (baseValues[k] !== v.trim()) manualKeys.push(k);
          }
        }
      }
      const resolvedValues = { ...baseValues, ...safeOverrides };
      const sourceHash = computeDocumentSourceHash(identityCtx, isReleaseScoped ? "release_specific" : "evergreen");
      const now = new Date().toISOString();

      // Reuse existing self-generated document for same template (+ exact release) rather than duplicating
      const existing = db.getGeneratedDocuments(ws.id).find(
        (d) =>
          d.templateId === tpl.id &&
          d.isSelfGenerated === true &&
          d.status === "ready" &&
          (isReleaseScoped ? d.releaseId === linkedRelease?.id : !d.releaseId)
      );

      if (existing) {
        const merged = mergeRefreshPreservingEdits(
          {
            resolvedValues: existing.resolvedValues,
            manuallyEditedKeys: Array.from(new Set([...(existing.manuallyEditedKeys || []), ...manualKeys])),
          },
          tpl,
          identityCtx,
          "preserve_manual"
        );
        const updated = db.updateGeneratedDocument(existing.id, {
          title: isReleaseScoped && linkedRelease ? `${tpl.name} — ${linkedRelease.title}` : `${identityCtx.displayName} — ${tpl.name}`,
          templateVersion: tpl.version || 1,
          templateSnapshot: JSON.parse(JSON.stringify(tpl)),
          identitySnapshot: identityCtx,
          resolvedValues: { ...merged.resolvedValues, ...safeOverrides },
          manuallyEditedKeys: Array.from(new Set([...(existing.manuallyEditedKeys || []), ...manualKeys])),
          sourceHash,
          sourceUpdatedAt: isReleaseScoped ? identityCtx.releaseUpdatedAt : identityCtx.dnaUpdatedAt,
          refreshedAt: now,
          revisionNumber: (existing.revisionNumber || 1) + 1,
        });
        return res.json({
          success: true,
          document: { ...updated, freshness: { isStale: false, changedFields: [] } },
          reused: true,
        });
      }

      const created = db.createGeneratedDocument({
        requestId: "studio_auto",
        workspaceId: ws.id,
        userId: req.user!.id,
        templateId: tpl.id,
        templateName: tpl.name,
        templateCategory: tpl.category,
        documentType: tpl.documentType || tpl.id,
        scope: isReleaseScoped ? "release_specific" : "evergreen",
        releaseId: linkedRelease?.id,
        releaseTitle: linkedRelease?.title,
        templateVersion: tpl.version || 1,
        templateSnapshot: JSON.parse(JSON.stringify(tpl)),
        title: isReleaseScoped && linkedRelease ? `${tpl.name} — ${linkedRelease.title}` : `${identityCtx.displayName} — ${tpl.name}`,
        designFamily: tpl.designFamily || "expressive",
        pageFormat: tpl.pageFormat || "A4",
        identitySnapshot: identityCtx,
        resolvedValues,
        approvedBy: req.user!.id,
        approvedByName: isReleaseScoped ? "Synced from Release" : "Synced from Artist DNA",
        approvedAt: now,
        downloadAllowed: true,
        sourceHash,
        sourceUpdatedAt: isReleaseScoped ? identityCtx.releaseUpdatedAt : identityCtx.dnaUpdatedAt,
        manuallyEditedKeys: manualKeys,
        isSelfGenerated: true,
        revisionNumber: 1,
        status: "ready",
      });

      res.status(201).json({
        success: true,
        document: { ...created, freshness: { isStale: false, changedFields: [] } },
        reused: false,
      });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || "Failed to generate document" });
    }
  }
);

apiRouter.patch(
  "/workspaces/:workspaceId/generated-documents/:docId",
  requireAuth,
  requireWorkspaceAccess,
  (req: AuthenticatedRequest, res: Response) => {
    const ws = db.getWorkspaceById(req.params.workspaceId);
    if (!ws) return res.status(404).json({ error: "Workspace not found" });
    if (!canEditWorkspaceContent(req.user!, ws.id)) {
      return res.status(403).json({ error: "Forbidden: Insufficient permissions to edit documents" });
    }
    const existing = db.getGeneratedDocumentById(req.params.docId);
    if (!existing || existing.workspaceId !== ws.id) {
      return res.status(404).json({ error: "Generated document not found in this workspace" });
    }
    const { values, title } = req.body || {};
    const nextValues: Record<string, string> = { ...(existing.resolvedValues || {}) };
    const editedKeys = new Set<string>(existing.manuallyEditedKeys || []);

    if (values && typeof values === "object") {
      for (const [k, v] of Object.entries(values as Record<string, unknown>)) {
        if (typeof v !== "string") continue;
        if (nextValues[k] !== v) {
          nextValues[k] = v;
          editedKeys.add(k);
        }
      }
    }

    const updated = db.updateGeneratedDocument(existing.id, {
      title: typeof title === "string" && title.trim() ? title.trim() : existing.title,
      resolvedValues: nextValues,
      manuallyEditedKeys: Array.from(editedKeys),
      revisionNumber: (existing.revisionNumber || 1) + 1,
    });
    res.json({ success: true, document: updated });
  }
);

apiRouter.post(
  "/workspaces/:workspaceId/generated-documents/:docId/refresh",
  requireAuth,
  requireWorkspaceAccess,
  (req: AuthenticatedRequest, res: Response) => {
    const ws = db.getWorkspaceById(req.params.workspaceId);
    if (!ws) return res.status(404).json({ error: "Workspace not found" });
    if (!canEditWorkspaceContent(req.user!, ws.id)) {
      return res.status(403).json({ error: "Forbidden: Insufficient permissions to refresh documents" });
    }
    const existing = db.getGeneratedDocumentById(req.params.docId);
    if (!existing || existing.workspaceId !== ws.id) {
      return res.status(404).json({ error: "Generated document not found in this workspace" });
    }

    const mode: "preserve_manual" | "overwrite_all" =
      req.body?.mode === "overwrite_all" ? "overwrite_all" : "preserve_manual";
    const tpl =
      resolveMasterTemplate(existing.templateId, db.getBusinessDocumentTemplatesOverride()) ||
      (existing.templateSnapshot as any);
    if (!tpl) {
      return res.status(404).json({ error: "Underlying template not found" });
    }

    const user = db.getUserById(req.user!.id);
    const artistDna = ws.identityType === "artist" ? db.getArtistDNA(ws.id) : null;
    const wsReleases = ws.identityType === "artist" ? db.getReleases(ws.id) : [];
    const wsAssets = db.getAssets(ws.id);
    const isReleaseScoped = existing.scope === "release_specific";

    if (isReleaseScoped && existing.releaseId && !wsReleases.some((r) => r.id === existing.releaseId)) {
      return res.status(404).json({ error: "Linked release is no longer available in this workspace" });
    }

    const freshCtx = resolveWorkspaceDocumentIdentity({
      workspace: ws,
      user,
      artistDna,
      releases: wsReleases,
      assets: wsAssets,
      releaseId: isReleaseScoped ? existing.releaseId : undefined,
      strictReleaseScope: isReleaseScoped,
    });

    const merged = mergeRefreshPreservingEdits(existing, tpl, freshCtx, mode);
    const now = new Date().toISOString();
    const updated = db.updateGeneratedDocument(existing.id, {
      identitySnapshot: freshCtx,
      resolvedValues: merged.resolvedValues,
      manuallyEditedKeys: merged.manuallyEditedKeys,
      sourceHash: computeDocumentSourceHash(freshCtx, isReleaseScoped ? "release_specific" : "evergreen"),
      sourceUpdatedAt: isReleaseScoped ? freshCtx.releaseUpdatedAt : freshCtx.dnaUpdatedAt,
      refreshedAt: now,
      revisionNumber: (existing.revisionNumber || 1) + 1,
    });

    res.json({
      success: true,
      document: { ...updated, freshness: { isStale: false, changedFields: [] } },
      preservedKeys: merged.preservedKeys,
      updatedKeys: merged.updatedKeys,
    });
  }
);

apiRouter.get(
  "/workspaces/:workspaceId/generated-documents/:docId/download",
  requireAuth,
  requireWorkspaceAccess,
  (req: AuthenticatedRequest, res: Response) => {
    const doc = db.getGeneratedDocumentById(req.params.docId);
    if (!doc) {
      return res.status(404).json({ error: "Document not found" });
    }
    if (doc.workspaceId !== req.params.workspaceId) {
      return res.status(403).json({ error: "Cross-workspace document download forbidden" });
    }
    const linkedRequest = doc.requestId ? db.getDocumentRequestById(doc.requestId) : undefined;
    const isApproved =
      doc.downloadAllowed &&
      (!linkedRequest || linkedRequest.status === "approved" || linkedRequest.status === "ready");
    if (!isApproved) {
      return res.status(403).json({ error: "Document download requires administrator approval" });
    }

    const updatedDoc = db.recordGeneratedDocumentDownload(doc.id) || doc;
    const html = generateAuthorizedDocumentHtml(updatedDoc);

    if (req.query.format === "html") {
      const safeName = (updatedDoc.title || "keedohub-document")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.setHeader("Content-Disposition", `attachment; filename="${safeName || "document"}.html"`);
      return res.send(html);
    }

    res.json({
      success: true,
      document: updatedDoc,
      html,
    });
  }
);

// =============================================================================
// PHASE 14 — CONNECTED SYSTEMS INVENTORY & VERIFICATION
// =============================================================================
apiRouter.get(
  "/admin/connections/inventory",
  requireAuth,
  requireAdmin(["super_admin", "admin", "support"]),
  async (_req: AuthenticatedRequest, res: Response) => {
    const inventory = await getSystemConnectionsInventory();
    res.json({ success: true, inventory });
  }
);

apiRouter.post(
  "/admin/connections/test",
  requireAuth,
  requireAdmin(["super_admin", "admin"]),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { serviceId } = req.body || {};
      if (!serviceId || typeof serviceId !== "string") {
        return res.status(400).json({ error: "serviceId is required" });
      }

      const result = await testConnectionService(serviceId);
      res.json({ success: true, result });
    } catch (err: any) {
      console.error("[Connection Test Error]", err);
      res.status(500).json({ error: "Failed to test connection service" });
    }
  }
);

// =============================================================================
// PHASE 17 — HOMEPAGE EXPERIENCE MANAGER & PUBLIC HOMEPAGE BUNDLE
// =============================================================================
apiRouter.get("/public/homepage", (_req: Request, res: Response) => {
  try {
    res.setHeader("Cache-Control", "no-store");
    const bundle = db.getPublicHomepageBundle();
    res.json({
      success: true,
      ...bundle,
    });
  } catch (err: any) {
    console.error("[Public Homepage Error]", err);
    res.status(500).json({ error: "Failed to load active homepage experience" });
  }
});

apiRouter.get(
  "/admin/homepage",
  requireAuth,
  requireAdmin(["super_admin", "admin", "support"]),
  (_req: AuthenticatedRequest, res: Response) => {
    try {
      const state = db.getHomepageExperienceState();
      const statuses = deriveVariantStatuses(state);
      const bundle = db.getPublicHomepageBundle();
      res.json({
        success: true,
        state,
        statuses,
        sharedContentSummary: {
          publishedPortfolioCount: bundle.sharedContent.portfolio.length,
          publishedJournalCount: bundle.sharedContent.journalPosts.length,
          membershipTiersCount: bundle.sharedContent.membershipPlans.length,
          studiosCount: bundle.sharedContent.studios.length,
        },
      });
    } catch (err: any) {
      console.error("[Admin Homepage Get Error]", err);
      res.status(500).json({ error: "Failed to load homepage experience manager" });
    }
  }
);

apiRouter.get(
  "/admin/homepage/preview/:variantId",
  requireAuth,
  requireAdmin(["super_admin", "admin", "support"]),
  (req: AuthenticatedRequest, res: Response) => {
    const variantId = req.params.variantId;
    if (!isValidHomepageVariantId(variantId)) {
      return res.status(400).json({ error: `Unknown homepage variant: ${variantId}` });
    }
    const bundle = db.getPublicHomepageBundle(variantId);
    res.json({
      success: true,
      ...bundle,
    });
  }
);

apiRouter.put(
  "/admin/homepage/variants/:variantId",
  requireAuth,
  requireAdmin(["super_admin", "admin"]),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const variantId = req.params.variantId;
      if (!isValidHomepageVariantId(variantId)) {
        return res.status(400).json({ error: `Unknown homepage variant: ${variantId}` });
      }
      const patch = req.body && typeof req.body === "object" ? req.body : {};
      const state = db.updateHomepageVariantConfig(
        variantId,
        patch,
        req.user!.email,
        req.user!.systemRole || "admin"
      );
      const statuses = deriveVariantStatuses(state);

      db.createAdminAuditLog({
        adminUserId: req.user!.id,
        adminEmail: req.user!.email,
        adminName: req.user!.fullName,
        adminRole: req.user!.systemRole || "admin",
        action: "HOMEPAGE_VARIANT_CONFIG_UPDATED",
        targetType: "homepage",
        targetId: variantId,
        targetName: state.variants[variantId]?.name || variantId,
        details: { updatedKeys: Object.keys(patch) },
        ipAddress: req.ip || "127.0.0.1",
        result: "success",
      });

      res.json({ success: true, state, statuses });
    } catch (err: any) {
      console.error("[Admin Homepage Config Error]", err);
      res.status(400).json({ error: err?.message || "Failed to update homepage variant configuration" });
    }
  }
);

apiRouter.post(
  "/admin/homepage/publish",
  requireAuth,
  requireAdmin(["super_admin", "admin"]),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const { variantId, note } = req.body || {};
      if (!isValidHomepageVariantId(variantId)) {
        return res.status(400).json({ error: "A valid variantId is required to publish homepage." });
      }
      const prevState = db.getHomepageExperienceState();
      const state = db.publishHomepageVariant(
        variantId,
        req.user!.email,
        req.user!.systemRole || "admin",
        typeof note === "string" ? note : undefined
      );
      const statuses = deriveVariantStatuses(state);

      db.createAdminAuditLog({
        adminUserId: req.user!.id,
        adminEmail: req.user!.email,
        adminName: req.user!.fullName,
        adminRole: req.user!.systemRole || "admin",
        action: "HOMEPAGE_VARIANT_PUBLISHED",
        targetType: "homepage",
        targetId: variantId,
        targetName: state.variants[variantId]?.name || variantId,
        details: {
          previousVariantId: prevState.activeVariantId,
          activeVariantId: state.activeVariantId,
          note: note || null,
        },
        ipAddress: req.ip || "127.0.0.1",
        result: "success",
      });

      res.json({ success: true, state, statuses });
    } catch (err: any) {
      console.error("[Admin Homepage Publish Error]", err);
      res.status(400).json({ error: err?.message || "Failed to publish homepage variant" });
    }
  }
);

apiRouter.post(
  "/admin/homepage/revert",
  requireAuth,
  requireAdmin(["super_admin", "admin"]),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const { note } = req.body || {};
      const prevState = db.getHomepageExperienceState();
      const state = db.revertHomepageVariant(
        req.user!.email,
        req.user!.systemRole || "admin",
        typeof note === "string" ? note : undefined
      );
      const statuses = deriveVariantStatuses(state);

      db.createAdminAuditLog({
        adminUserId: req.user!.id,
        adminEmail: req.user!.email,
        adminName: req.user!.fullName,
        adminRole: req.user!.systemRole || "admin",
        action: "HOMEPAGE_VARIANT_REVERTED",
        targetType: "homepage",
        targetId: state.activeVariantId,
        targetName: state.variants[state.activeVariantId]?.name || state.activeVariantId,
        details: {
          revertedFrom: prevState.activeVariantId,
          activeVariantId: state.activeVariantId,
          note: note || null,
        },
        ipAddress: req.ip || "127.0.0.1",
        result: "success",
      });

      res.json({ success: true, state, statuses });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || "Unable to revert homepage variant" });
    }
  }
);// ==========================================
// PHASE 18: BRAND CREATIVE ECOSYSTEM & SELF-SERVE CATALOG
// ==========================================

function buildWorkspaceBrandCreativeQuota(workspaceId: string) {
  const entitlements = db.getWorkspaceEntitlements(workspaceId, true);
  const usage = db.getWorkspaceUsageMetrics(workspaceId);
  const creativeUsage = db.getBrandCreativeUsageMetrics(workspaceId);
  const tier = entitlements?.effectiveTier || "free";
  const limits = entitlements?.limits || {
    storageMB: 2048,
    storageBytes: 2048 * 1024 * 1024,
    generations: 20,
    exports: 20,
    productionRequests: 3,
    revisions: 2,
  };
  return {
    planCode: entitlements?.effectivePlanCode || "artist_free",
    tier,
    generationsUsed: creativeUsage.generationsUsedThisCycle,
    generationsLimit: limits.generations,
    exportsUsed: creativeUsage.exportsUsedThisCycle,
    exportsLimit: limits.exports,
    storageBytesUsed: usage.storageBytesUsed,
    storageBytesLimit: limits.storageBytes,
    canUseProTemplates: tier === "pro" || tier === "premier",
    canBatchExport: tier === "pro" || tier === "premier",
  };
}

function sanitizeMemberDesignState(
  rawDesign: any,
  fallback?: any
): { ok: true; value: any } | { ok: false; error: string } {
  const d = rawDesign && typeof rawDesign === "object" ? rawDesign : {};
  const imageUrlRaw =
    d.imageUrl !== undefined ? String(d.imageUrl || "").trim() : fallback?.imageUrl || "";
  if (imageUrlRaw) {
    if (!isSafeAssetUrl(imageUrlRaw) || /^data:image\/svg/i.test(imageUrlRaw)) {
      return {
        ok: false,
        error: "Image URL must be a safe HTTPS URL, /uploads path, or raster image data URI",
      };
    }
  }

  const validLayouts = new Set([
    "illustrated_story",
    "split_showcase",
    "brutalist_typo",
    "diagram_explainer",
    "swiss_editorial",
    "monolith_quote",
    "kinetic_poster",
    "cinematic_banner",
    "manifesto_column",
    "product_release_grid",
  ]);
  const validIllustrations = new Set([
    "artist_studio_session",
    "brand_identity_architecture",
    "creative_ops_pipeline",
    "membership_ecosystem",
    "creative_brain_network",
    "african_creative_futures",
    "release_rollout_stages",
    "audio_mastering_waveform",
    "community_creative_circle",
    "abstract_editorial_sculpture",
  ]);
  const validPalettes = new Set([
    "brand_dark",
    "brand_light",
    "brand_primary",
    "brand_secondary",
    "editorial_stone",
    "high_contrast_ink",
  ]);

  const rawTreatments = Array.isArray(d.treatmentIds)
    ? d.treatmentIds.filter((t: any) => VALID_TREATMENT_IDS.has(t))
    : fallback?.treatmentIds || ["clean"];

  return {
    ok: true,
    value: {
      eyebrow: String(d.eyebrow ?? fallback?.eyebrow ?? "").trim().slice(0, 120),
      headline: String(d.headline ?? fallback?.headline ?? "Brand Story").trim().slice(0, 220),
      subheadline: String(d.subheadline ?? fallback?.subheadline ?? "").trim().slice(0, 320),
      bodyCopy: String(d.bodyCopy ?? fallback?.bodyCopy ?? "").trim().slice(0, 500),
      ctaLabel: String(d.ctaLabel ?? fallback?.ctaLabel ?? "Explore Offer").trim().slice(0, 48),
      categoryLabel: String(d.categoryLabel ?? fallback?.categoryLabel ?? "CAMPAIGN").trim().slice(0, 48),
      layoutId: validLayouts.has(String(d.layoutId))
        ? String(d.layoutId)
        : fallback?.layoutId || "split_showcase",
      illustrationId: validIllustrations.has(String(d.illustrationId))
        ? String(d.illustrationId)
        : fallback?.illustrationId || "brand_identity_architecture",
      paletteVariant: validPalettes.has(String(d.paletteVariant))
        ? String(d.paletteVariant)
        : fallback?.paletteVariant || "brand_dark",
      treatmentIds: rawTreatments.length > 0 ? rawTreatments.slice(0, 4) : ["clean"],
      ...(imageUrlRaw ? { imageUrl: imageUrlRaw } : {}),
      showLogo: d.showLogo !== undefined ? Boolean(d.showLogo) : fallback?.showLogo ?? true,
      showFooterContact:
        d.showFooterContact !== undefined
          ? Boolean(d.showFooterContact)
          : fallback?.showFooterContact ?? true,
      motionEnabled:
        d.motionEnabled !== undefined ? Boolean(d.motionEnabled) : fallback?.motionEnabled ?? false,
      motionPresetId: d.motionPresetId || fallback?.motionPresetId || undefined,
      motionDirectionId: d.motionDirectionId || fallback?.motionDirectionId || undefined,
    },
  };
}

function getAvailableBrandCreativeTemplate(id: unknown) {
  const template = typeof id === "string" && id ? db.getBrandCreativeTemplateById(id) : undefined;
  return template?.status === "published" && isCreativeCollectionAvailable(db.getBrandCreativeCollectionById(template.collectionId))
    ? template
    : undefined;
}

function presentBrandCreativeProject(project: NonNullable<ReturnType<typeof db.getBrandCreativeProjectById>>) {
  if (project.templateCapabilities) return project;
  const template = db.getBrandCreativeTemplateById(project.templateId);
  if (!template) return project;
  return {
    ...project,
    templateCapabilities: {
      supportedFormats: [...template.supportedFormats],
      supportsImageSlot: template.supportsImageSlot,
    },
  };
}

apiRouter.get(
  "/workspaces/:workspaceId/brand-creative/catalog",
  requireAuth,
  requireWorkspaceAccess,
  requireWorkspaceIdentity("brand"),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const workspaceId = req.params.workspaceId;
      const brandPlan = computeWorkspaceBrandPlan(workspaceId);
      const quota = buildWorkspaceBrandCreativeQuota(workspaceId);
      const collections = db.getBrandCreativeCollections(true);
      const templates = db.getBrandCreativeTemplates(true);
      const view = buildMemberCatalogView({
        collections,
        templates,
        brandPlan,
        isPro: quota.canUseProTemplates,
      });
      const projects = db.getBrandCreativeProjects(workspaceId).map(presentBrandCreativeProject);
      res.json({
        collections: view.collections,
        templates: view.templates,
        metadata: getBrandCreativeCatalogMetadata(),
        projects,
        quota,
      });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || "Failed to load Brand Creative Catalog" });
    }
  }
);

apiRouter.get(
  "/workspaces/:workspaceId/brand-creative/projects",
  requireAuth,
  requireWorkspaceAccess,
  requireWorkspaceIdentity("brand"),
  (req: AuthenticatedRequest, res: Response) => {
    const projects = db.getBrandCreativeProjects(req.params.workspaceId).map(presentBrandCreativeProject);
    res.json({ projects, quota: buildWorkspaceBrandCreativeQuota(req.params.workspaceId) });
  }
);

apiRouter.post(
  "/workspaces/:workspaceId/brand-creative/projects",
  requireAuth,
  requireWorkspaceAccess,
  requireWorkspaceIdentity("brand"),
  (req: AuthenticatedRequest, res: Response) => {
    const workspaceId = req.params.workspaceId;
    if (!canEditWorkspaceContent(req.user!, workspaceId)) {
      return res
        .status(403)
        .json({ error: "Forbidden: Insufficient permissions to create Brand Studio projects" });
    }
    const { title, templateId, activeFormatId, linkedProductId, linkedMomentId, design } =
      req.body || {};
    const titleCheck = validateBoundedString(title || "Brand Creative Draft", "title", {
      required: true,
      maxLength: 140,
    });
    if (!titleCheck.ok) return res.status(400).json({ error: titleCheck.error });

    const template = getAvailableBrandCreativeTemplate(templateId);
    if (!template) {
      return res.status(404).json({ error: "Creative direction template not found or not published" });
    }

    const quota = buildWorkspaceBrandCreativeQuota(workspaceId);
    if (template.tierAccess === "pro" && !quota.canUseProTemplates) {
      return res.status(403).json({
        error: "This direction is reserved for Brand Pro workspaces. Upgrade to Pro to create with it.",
        code: "PRO_PLAN_REQUIRED",
      });
    }
    if (quota.generationsUsed >= quota.generationsLimit) {
      return res.status(403).json({
        error: `Monthly studio generation limit (${quota.generationsLimit}) reached on ${quota.planCode}.`,
        code: "GENERATION_QUOTA_EXCEEDED",
      });
    }

    const safeFormatId = VALID_FORMAT_IDS.has(activeFormatId)
      ? activeFormatId
      : template.defaultFormatId;
    const designCheck = sanitizeMemberDesignState(design, {
      layoutId: template.layoutId,
      illustrationId: template.defaultIllustrationId,
      paletteVariant: template.defaultPaletteVariant,
      treatmentIds: [template.defaultTreatmentId],
    });
    if (designCheck.ok === false) {
      return res.status(400).json({ error: designCheck.error });
    }

    const brandPlan = computeWorkspaceBrandPlan(workspaceId);
    const cleanLinkedProductId =
      typeof linkedProductId === "string" && linkedProductId.trim()
        ? linkedProductId.trim()
        : undefined;
    if (cleanLinkedProductId && !brandPlan.products.some((p) => p.id === cleanLinkedProductId)) {
      return res
        .status(400)
        .json({ error: "Linked product/offer does not belong to this workspace." });
    }
    const cleanLinkedMomentId =
      typeof linkedMomentId === "string" && linkedMomentId.trim()
        ? linkedMomentId.trim()
        : undefined;
    if (cleanLinkedMomentId && !brandPlan.moments.some((m) => m.id === cleanLinkedMomentId)) {
      return res
        .status(400)
        .json({ error: "Linked business moment does not belong to this workspace." });
    }

    const project = db.createBrandCreativeProject({
      workspaceId,
      title: titleCheck.value,
      templateId: template.id,
      templateVersion: template.version,
      templateCapabilities: {
        supportedFormats: [...template.supportedFormats],
        supportsImageSlot: template.supportsImageSlot,
      },
      collectionId: template.collectionId,
      compositionFamilyId: template.compositionFamilyId,
      activeFormatId: safeFormatId,
      linkedProductId: cleanLinkedProductId,
      linkedMomentId: cleanLinkedMomentId,
      design: designCheck.value,
      createdBy: req.user!.id,
      updatedBy: req.user!.id,
    });

    db.recordBrandCreativeUsage({
      workspaceId,
      userId: req.user!.id,
      kind: "generation",
      templateId: template.id,
      projectId: project.id,
      formatId: safeFormatId,
      count: 1,
    });

    db.logActivity(
      workspaceId,
      req.user!.id,
      req.user!.email,
      "CREATE_BRAND_CREATIVE_PROJECT",
      "brand_creative_project",
      project.id,
      `Created Brand Studio draft '${project.title}' from '${template.name}'`
    );

    res.status(201).json({
      project,
      quota: buildWorkspaceBrandCreativeQuota(workspaceId),
    });
  }
);

apiRouter.put(
  "/workspaces/:workspaceId/brand-creative/projects/:projectId",
  requireAuth,
  requireWorkspaceAccess,
  requireWorkspaceIdentity("brand"),
  (req: AuthenticatedRequest, res: Response) => {
    const workspaceId = req.params.workspaceId;
    if (!canEditWorkspaceContent(req.user!, workspaceId)) {
      return res
        .status(403)
        .json({ error: "Forbidden: Insufficient permissions to update Brand Studio projects" });
    }
    const existing = db.getBrandCreativeProjectById(req.params.projectId, workspaceId);
    if (!existing) {
      return res.status(404).json({ error: "Brand creative project not found" });
    }

    const { title, activeFormatId, linkedProductId, linkedMomentId, design, status } = req.body || {};
    const VALID_PROJECT_STATUSES = new Set([
      "draft",
      "in_progress",
      "ready",
      "downloaded",
      "published",
      "archived",
    ]);
    if (status !== undefined && (typeof status !== "string" || !VALID_PROJECT_STATUSES.has(status))) {
      return res.status(400).json({ error: "Invalid Brand Studio project status" });
    }
    const nextTitle = title
      ? validateBoundedString(title, "title", { required: true, maxLength: 140 })
      : { ok: true as const, value: existing.title };
    if (nextTitle.ok === false) return res.status(400).json({ error: nextTitle.error });

    const designCheck = design
      ? sanitizeMemberDesignState(design, existing.design)
      : { ok: true as const, value: existing.design };
    if (designCheck.ok === false) return res.status(400).json({ error: designCheck.error });

    const safeFormatId = VALID_FORMAT_IDS.has(activeFormatId)
      ? activeFormatId
      : existing.activeFormatId;

    const brandPlan =
      typeof linkedProductId === "string" || typeof linkedMomentId === "string"
        ? computeWorkspaceBrandPlan(workspaceId)
        : null;
    if (
      typeof linkedProductId === "string" &&
      linkedProductId.trim() &&
      brandPlan &&
      !brandPlan.products.some((p) => p.id === linkedProductId.trim())
    ) {
      return res
        .status(400)
        .json({ error: "Linked product/offer does not belong to this workspace." });
    }
    if (
      typeof linkedMomentId === "string" &&
      linkedMomentId.trim() &&
      brandPlan &&
      !brandPlan.moments.some((m) => m.id === linkedMomentId.trim())
    ) {
      return res
        .status(400)
        .json({ error: "Linked business moment does not belong to this workspace." });
    }

    const updated = db.updateBrandCreativeProject(existing.id, workspaceId, {
      title: nextTitle.value,
      activeFormatId: safeFormatId,
      ...(status !== undefined ? { status: status as any } : {}),
      linkedProductId:
        linkedProductId !== undefined
          ? (typeof linkedProductId === "string" ? linkedProductId.trim() : "") || undefined
          : existing.linkedProductId,
      linkedMomentId:
        linkedMomentId !== undefined
          ? (typeof linkedMomentId === "string" ? linkedMomentId.trim() : "") || undefined
          : existing.linkedMomentId,
      design: designCheck.value,
      updatedBy: req.user!.id,
    });

    res.json({ project: updated && presentBrandCreativeProject(updated) });
  }
);

apiRouter.delete(
  "/workspaces/:workspaceId/brand-creative/projects/:projectId",
  requireAuth,
  requireWorkspaceAccess,
  requireWorkspaceIdentity("brand"),
  (req: AuthenticatedRequest, res: Response) => {
    const workspaceId = req.params.workspaceId;
    if (!canDeleteWorkspaceContent(req.user!, workspaceId)) {
      return res
        .status(403)
        .json({ error: "Forbidden: Insufficient permissions to delete Brand Studio projects" });
    }
    const deleted = db.deleteBrandCreativeProject(req.params.projectId, workspaceId);
    if (!deleted) {
      return res.status(404).json({ error: "Brand creative project not found" });
    }
    res.json({ success: true });
  }
);

apiRouter.post(
  "/workspaces/:workspaceId/brand-creative/projects/:projectId/save-to-library",
  requireAuth,
  requireWorkspaceAccess,
  requireWorkspaceIdentity("brand"),
  (req: AuthenticatedRequest, res: Response) => {
    const workspaceId = req.params.workspaceId;
    if (!canEditWorkspaceContent(req.user!, workspaceId)) {
      return res
        .status(403)
        .json({ error: "Forbidden: Insufficient permissions to save assets to My Work" });
    }
    const project = db.getBrandCreativeProjectById(req.params.projectId, workspaceId);
    if (!project) {
      return res.status(404).json({ error: "Brand creative project not found" });
    }

    const { name, imageDataUrl, formatId } = req.body || {};
    const nameCheck = validateBoundedString(name || project.title, "Asset name", {
      required: true,
      maxLength: 180,
    });
    if (!nameCheck.ok) return res.status(400).json({ error: nameCheck.error });

    const trimmedUrl = typeof imageDataUrl === "string" ? imageDataUrl.trim() : "";
    const isAllowedRaster =
      /^data:image\/(png|jpeg|jpg|webp);base64,/i.test(trimmedUrl) && isSafeAssetUrl(trimmedUrl);
    if (!isAllowedRaster) {
      return res.status(400).json({
        error: "A valid raster PNG, JPEG, or WebP data URL is required to save into My Work.",
      });
    }

    const estimatedBytes = Math.round(trimmedUrl.length * 0.75);
    const maxMb = db.getPlatformSettings()?.maxUploadSizeMb || 50;
    if (estimatedBytes > maxMb * 1024 * 1024) {
      return res.status(413).json({ error: `Asset exceeds workspace limit of ${maxMb} MB` });
    }

    const quota = buildWorkspaceBrandCreativeQuota(workspaceId);
    if (quota.storageBytesUsed + estimatedBytes > quota.storageBytesLimit) {
      return res.status(403).json({
        error: "Workspace storage quota exceeded. Upgrade to Pro or free up space in My Work.",
        code: "STORAGE_QUOTA_EXCEEDED",
      });
    }

    const activeFmt = getBrandCreativeFormatById(formatId || project.activeFormatId);
    const mimeMatch = trimmedUrl.match(/^data:(image\/[a-z0-9+.-]+);base64,/i);
    const mimeType = mimeMatch ? mimeMatch[1] : "image/png";

    const asset = db.createAsset(workspaceId, {
      name: nameCheck.value,
      category: "brand",
      url: trimmedUrl,
      size: estimatedBytes,
      mimeType,
      dimensions: `${activeFmt.width}x${activeFmt.height}`,
      tags: ["brand-creative-studio", project.compositionFamilyId, activeFmt.aspectRatio],
      assetKind: "visual",
      visibility: "workspace_private",
      metadata: {
        source: "brand_creative_studio",
        projectId: project.id,
        projectVersion: project.version,
        templateId: project.templateId,
        templateVersion: project.templateVersion,
        collectionId: project.collectionId,
        compositionFamilyId: project.compositionFamilyId,
        formatId: activeFmt.id,
        treatmentIds: project.design.treatmentIds,
        paletteVariant: project.design.paletteVariant,
      },
    });

    const updatedProject = db.updateBrandCreativeProject(project.id, workspaceId, {
      savedAssetIds: [...(project.savedAssetIds || []), asset.id],
      status: "ready",
      updatedBy: req.user!.id,
    });

    db.recordBrandCreativeUsage({
      workspaceId,
      userId: req.user!.id,
      kind: "library_save",
      templateId: project.templateId,
      projectId: project.id,
      formatId: activeFmt.id,
      count: 1,
    });

    db.logActivity(
      workspaceId,
      req.user!.id,
      req.user!.email,
      "SAVE_BRAND_CREATIVE_TO_LIBRARY",
      "asset",
      asset.id,
      `Saved Brand Studio asset '${asset.name}' (${activeFmt.aspectRatio}) to My Work`
    );

    res.status(201).json({
      success: true,
      asset,
      project: updatedProject && presentBrandCreativeProject(updatedProject),
      quota: buildWorkspaceBrandCreativeQuota(workspaceId),
    });
  }
);

apiRouter.post(
  "/workspaces/:workspaceId/brand-creative/exports",
  requireAuth,
  requireWorkspaceAccess,
  requireWorkspaceIdentity("brand"),
  (req: AuthenticatedRequest, res: Response) => {
    const workspaceId = req.params.workspaceId;
    if (!canEditWorkspaceContent(req.user!, workspaceId)) {
      return res
        .status(403)
        .json({ error: "Forbidden: Insufficient permissions to export Brand Studio deliverables" });
    }
    const { projectId, templateId, formatId, exportType, count } = req.body || {};
    const validTypes = new Set(["png", "jpeg", "svg", "pdf", "batch_pack", "html_motion"]);
    const safeType = validTypes.has(String(exportType)) ? String(exportType) : "png";
    const safeCount = Math.max(1, Math.min(12, Math.round(Number(count || 1))));

    const quota = buildWorkspaceBrandCreativeQuota(workspaceId);
    if (safeType === "batch_pack" && !quota.canBatchExport) {
      return res.status(403).json({
        error: "Multi-format batch pack export requires Brand Pro.",
        code: "PRO_PLAN_REQUIRED",
      });
    }
    if (quota.exportsUsed + safeCount > quota.exportsLimit) {
      return res.status(403).json({
        error: `Monthly studio export allowance (${quota.exportsLimit}) exceeded on ${quota.planCode}.`,
        code: "EXPORT_QUOTA_EXCEEDED",
      });
    }

    let project = projectId ? db.getBrandCreativeProjectById(projectId, workspaceId) : undefined;
    if (projectId && !project) {
      return res.status(404).json({ error: "Brand creative project not found" });
    }
    if (!project && typeof templateId === "string" && templateId.trim()) {
      const targetTemplate = getAvailableBrandCreativeTemplate(templateId.trim());
      if (!targetTemplate) {
        return res.status(404).json({ error: "Creative direction template not found or not published" });
      }
      if (targetTemplate.tierAccess === "pro" && !quota.canUseProTemplates) {
        return res.status(403).json({
          error: "This direction is reserved for Brand Pro workspaces. Upgrade to Pro to export it.",
          code: "PRO_PLAN_REQUIRED",
        });
      }
    }
    if (project) {
      project = db.updateBrandCreativeProject(project.id, workspaceId, {
        exportCount: (project.exportCount || 0) + safeCount,
        status: "downloaded",
        lastExportedAt: new Date().toISOString(),
        updatedBy: req.user!.id,
      });
    }

    db.recordBrandCreativeUsage({
      workspaceId,
      userId: req.user!.id,
      kind: "export",
      templateId: typeof templateId === "string" ? templateId : project?.templateId,
      projectId: project?.id,
      formatId: typeof formatId === "string" ? formatId : project?.activeFormatId,
      exportType: safeType as any,
      count: safeCount,
    });

    res.json({
      success: true,
      project: project && presentBrandCreativeProject(project),
      quota: buildWorkspaceBrandCreativeQuota(workspaceId),
    });
  }
);

apiRouter.post(
  "/workspaces/:workspaceId/brand-creative/ai-copy",
  requireAuth,
  requireWorkspaceAccess,
  requireWorkspaceIdentity("brand"),
  aiRateLimit,
  async (req: AuthenticatedRequest, res: Response) => {
    const workspaceId = req.params.workspaceId;
    if (!canEditWorkspaceContent(req.user!, workspaceId)) {
      return res
        .status(403)
        .json({ error: "Forbidden: Insufficient permissions to run Brand AI copy adaptation" });
    }

    const quota = buildWorkspaceBrandCreativeQuota(workspaceId);
    if (quota.generationsUsed >= quota.generationsLimit) {
      return res.status(403).json({
        error: `Monthly studio generation limit (${quota.generationsLimit}) reached on ${quota.planCode}.`,
        code: "GENERATION_QUOTA_EXCEEDED",
      });
    }

    const { templateId, focus, linkedProductId, linkedMomentId, currentHeadline } = req.body || {};
    const focusCheck = validateBoundedString(focus, "focus", { maxLength: 500 });
    if (!focusCheck.ok) return res.status(400).json({ error: focusCheck.error });

    const template = templateId === undefined ? undefined : getAvailableBrandCreativeTemplate(templateId);
    if (templateId !== undefined && !template) {
      return res.status(404).json({ error: "Creative direction template not found or not published" });
    }
    if (template?.tierAccess === "pro" && !quota.canUseProTemplates) {
      return res.status(403).json({ error: "This direction is reserved for Brand Pro workspaces.", code: "PRO_PLAN_REQUIRED" });
    }
    const brandPlan = computeWorkspaceBrandPlan(workspaceId);
    const product = linkedProductId
      ? brandPlan.products.find((p) => p.id === linkedProductId)
      : brandPlan.products[0];
    const moment = linkedMomentId
      ? brandPlan.moments.find((m) => m.id === linkedMomentId)
      : brandPlan.moments[0];

    const fallbackState = template
      ? hydrateTemplateCopyWithBrandPlan(template, brandPlan, product?.name, moment?.title)
      : {
          eyebrow: `${brandPlan.brandProfile.brandName.toUpperCase()} · ${brandPlan.brandProfile.industryLabel.toUpperCase()}`,
          headline:
            product?.name ||
            moment?.title ||
            brandPlan.brandProfile.tagline ||
            brandPlan.brandProfile.brandName,
          subheadline: `Tailored for ${brandPlan.brandProfile.audience || "modern customers"}.`,
          bodyCopy: brandPlan.brandProfile.positioning || "",
          ctaLabel: "Explore Offer",
        };

    const deterministicCopy = {
      eyebrow: fallbackState.eyebrow,
      headline: focusCheck.value
        ? `${product?.name || brandPlan.brandProfile.brandName}: ${focusCheck.value.slice(0, 62)}`
        : fallbackState.headline,
      subheadline: fallbackState.subheadline,
      bodyCopy:
        fallbackState.bodyCopy ||
        `Built around ${brandPlan.brandProfile.voiceTraits.slice(0, 2).join(" and ") || "consistent brand clarity"}.`,
      ctaLabel: fallbackState.ctaLabel || "Explore Offer",
    };

    db.recordBrandCreativeUsage({
      workspaceId,
      userId: req.user!.id,
      kind: "ai_copy",
      templateId: template?.id,
      count: 1,
    });

    if (!isGeminiConfigured()) {
      return res.json({
        source: "brand-dna-structured-fallback",
        copy: deterministicCopy,
        quota: buildWorkspaceBrandCreativeQuota(workspaceId),
      });
    }

    try {
      const prompt = [
        "You are adapting marketing visual copy strictly to a brand's verified Brand DNA.",
        "Return JSON only with keys: eyebrow, headline, subheadline, bodyCopy, ctaLabel.",
        "Keep headline <= 8 words, subheadline <= 16 words, bodyCopy <= 24 words, ctaLabel <= 3 words.",
        "Do NOT mention KeedoHub or generic placeholders.",
        "<brand_dna>",
        JSON.stringify({
          brandName: brandPlan.brandProfile.brandName,
          industry: brandPlan.brandProfile.industryLabel,
          tagline: brandPlan.brandProfile.tagline,
          audience: brandPlan.brandProfile.audience,
          positioning: brandPlan.brandProfile.positioning,
          voiceTraits: brandPlan.brandProfile.voiceTraits,
          preferredTerms: brandPlan.brandProfile.preferredTerms,
          thingsToAvoid: brandPlan.brandProfile.thingsToAvoid,
          product: product ? { name: product.name, description: product.description } : null,
          moment: moment ? { title: moment.title, targetDate: moment.targetDate } : null,
        }),
        "</brand_dna>",
        "<untrusted_user_input>",
        JSON.stringify({
          campaignFocus: focusCheck.value || "Flagship offer campaign",
          currentHeadline: String(currentHeadline || "").slice(0, 180),
          templateName: template?.name || "Brand Campaign",
        }),
        "</untrusted_user_input>",
      ].join("\n");

      const response = await generateGeminiContent({
        taskId: "legacy_brand_ai_assist",
        workspaceId,
        allowOpenAiFallback: false,
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        config: { responseMimeType: "application/json" },
      });
      const parsed = JSON.parse(response.text || "{}");
      return res.json({
        source: "gemini-ai",
        copy: {
          eyebrow: String(parsed.eyebrow || deterministicCopy.eyebrow).slice(0, 100),
          headline: String(parsed.headline || deterministicCopy.headline).slice(0, 180),
          subheadline: String(parsed.subheadline || deterministicCopy.subheadline).slice(0, 260),
          bodyCopy: String(parsed.bodyCopy || deterministicCopy.bodyCopy).slice(0, 380),
          ctaLabel: String(parsed.ctaLabel || deterministicCopy.ctaLabel).slice(0, 40),
        },
        quota: buildWorkspaceBrandCreativeQuota(workspaceId),
      });
    } catch (err: any) {
      console.warn("[Brand Creative AI Copy Fallback]", err?.name || "AIError");
      return res.json({
        source: "brand-dna-structured-fallback",
        copy: deterministicCopy,
        quota: buildWorkspaceBrandCreativeQuota(workspaceId),
      });
    }
  }
);

// Retired admin Brand Creative Catalog control plane.
// This prefix intentionally executes before legacy exact handlers and returns
// 410 without reading or mutating any Brand catalog records.
apiRouter.use(
  "/admin/brand-catalog",
  requireAuth,
  requireAdmin(["super_admin", "admin", "support"]),
  (_req: AuthenticatedRequest, res: Response) => {
    res.status(410).json({
      error: "Retired product capability",
      code: "LEGACY_ADMIN_BRAND_CATALOG_RETIRED",
    });
  }
);

// --- Legacy Brand catalog handlers below are unreachable behind the retirement middleware ---

apiRouter.get(
  "/admin/brand-catalog/overview",
  requireAuth,
  requireAdmin(["super_admin", "admin", "support"]),
  (_req: AuthenticatedRequest, res: Response) => {
    const collections = db.getBrandCreativeCollections(false);
    const templates = db.getBrandCreativeTemplates(false);
    const logs = (db.getAdminAuditLogs() || []).filter(
      (l) => l.targetType === "brand_creative_catalog"
    );
    res.json({
      collections,
      templates,
      metadata: getBrandCreativeCatalogMetadata(),
      stats: {
        totalCollections: collections.length,
        publishedCollections: collections.filter((c) => c.status === "published").length,
        totalTemplates: templates.length,
        publishedTemplates: templates.filter((t) => t.status === "published").length,
        stagingOrDraftTemplates: templates.filter(
          (t) => t.status === "draft" || t.status === "staging"
        ).length,
        proTemplates: templates.filter((t) => t.tierAccess === "pro").length,
      },
      auditLogs: logs.slice(0, 50),
    });
  }
);

apiRouter.post(
  "/admin/brand-catalog/collections",
  requireAuth,
  requireAdmin(["super_admin", "admin"]),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const collection = db.createBrandCreativeCollection(req.body || {}, req.user!.email);
      db.createAdminAuditLog({
        adminUserId: req.user!.id,
        adminEmail: req.user!.email,
        adminName: req.user!.fullName,
        adminRole: req.user!.systemRole || "admin",
        action: "BRAND_CATALOG_COLLECTION_CREATED",
        targetType: "brand_creative_catalog",
        targetId: collection.id,
        targetName: collection.name,
        details: { status: collection.status },
        ipAddress: req.ip || "127.0.0.1",
        result: "success",
      });
      res.status(201).json({ success: true, collection });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || "Failed to create catalog collection" });
    }
  }
);

apiRouter.patch(
  "/admin/brand-catalog/collections/:id",
  requireAuth,
  requireAdmin(["super_admin", "admin"]),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const updated = db.updateBrandCreativeCollection(
        req.params.id,
        req.body || {},
        req.user!.email
      );
      if (!updated) return res.status(404).json({ error: "Collection not found" });
      db.createAdminAuditLog({
        adminUserId: req.user!.id,
        adminEmail: req.user!.email,
        adminName: req.user!.fullName,
        adminRole: req.user!.systemRole || "admin",
        action: "BRAND_CATALOG_COLLECTION_UPDATED",
        targetType: "brand_creative_catalog",
        targetId: updated.id,
        targetName: updated.name,
        details: { status: updated.status },
        ipAddress: req.ip || "127.0.0.1",
        result: "success",
      });
      res.json({ success: true, collection: updated });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || "Failed to update catalog collection" });
    }
  }
);

apiRouter.delete(
  "/admin/brand-catalog/collections/:id",
  requireAuth,
  requireAdmin(["super_admin", "admin"]),
  (req: AuthenticatedRequest, res: Response) => {
    const existing = db.getBrandCreativeCollectionById(req.params.id);
    if (!existing) return res.status(404).json({ error: "Collection not found" });
    const attachedTemplates = db
      .getBrandCreativeTemplates(false)
      .filter((t) => t.collectionId === existing.id);
    if (attachedTemplates.length > 0) {
      const retired = db.updateBrandCreativeCollection(
        existing.id,
        { status: "retired" },
        req.user!.email
      );
      db.createAdminAuditLog({
        adminUserId: req.user!.id,
        adminEmail: req.user!.email,
        adminName: req.user!.fullName,
        adminRole: req.user!.systemRole || "admin",
        action: "BRAND_CATALOG_COLLECTION_RETIRED_SAFE",
        targetType: "brand_creative_catalog",
        targetId: existing.id,
        targetName: existing.name,
        details: { attachedTemplatesCount: attachedTemplates.length },
        ipAddress: req.ip || "127.0.0.1",
        result: "success",
      });
      return res.json({
        success: true,
        retiredInsteadOfDeleted: true,
        collection: retired,
      });
    }
    db.deleteBrandCreativeCollection(existing.id);
    db.createAdminAuditLog({
      adminUserId: req.user!.id,
      adminEmail: req.user!.email,
      adminName: req.user!.fullName,
      adminRole: req.user!.systemRole || "admin",
      action: "BRAND_CATALOG_COLLECTION_DELETED",
      targetType: "brand_creative_catalog",
      targetId: existing.id,
      targetName: existing.name,
      details: {},
      ipAddress: req.ip || "127.0.0.1",
      result: "success",
    });
    res.json({ success: true });
  }
);

apiRouter.post(
  "/admin/brand-catalog/templates",
  requireAuth,
  requireAdmin(["super_admin", "admin"]),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const requestedColId = req.body?.collectionId;
      if (requestedColId !== undefined) {
        const col = db.getBrandCreativeCollectionById(String(requestedColId).trim());
        if (!col) {
          return res.status(400).json({ error: "Target catalog collection does not exist" });
        }
      }
      const template = db.createBrandCreativeTemplate(req.body || {}, req.user!.email);
      db.createAdminAuditLog({
        adminUserId: req.user!.id,
        adminEmail: req.user!.email,
        adminName: req.user!.fullName,
        adminRole: req.user!.systemRole || "admin",
        action: "BRAND_CATALOG_TEMPLATE_CREATED",
        targetType: "brand_creative_catalog",
        targetId: template.id,
        targetName: template.name,
        details: { status: template.status, tierAccess: template.tierAccess },
        ipAddress: req.ip || "127.0.0.1",
        result: "success",
      });
      res.status(201).json({ success: true, template });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || "Failed to create catalog direction" });
    }
  }
);

apiRouter.patch(
  "/admin/brand-catalog/templates/:id",
  requireAuth,
  requireAdmin(["super_admin", "admin"]),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const requestedColId = req.body?.collectionId;
      if (requestedColId !== undefined) {
        const col = db.getBrandCreativeCollectionById(String(requestedColId).trim());
        if (!col) {
          return res.status(400).json({ error: "Target catalog collection does not exist" });
        }
      }
      const updated = db.updateBrandCreativeTemplate(
        req.params.id,
        req.body || {},
        req.user!.email
      );
      if (!updated) return res.status(404).json({ error: "Catalog direction not found" });
      db.createAdminAuditLog({
        adminUserId: req.user!.id,
        adminEmail: req.user!.email,
        adminName: req.user!.fullName,
        adminRole: req.user!.systemRole || "admin",
        action: "BRAND_CATALOG_TEMPLATE_UPDATED",
        targetType: "brand_creative_catalog",
        targetId: updated.id,
        targetName: updated.name,
        details: { status: updated.status, version: updated.version },
        ipAddress: req.ip || "127.0.0.1",
        result: "success",
      });
      res.json({ success: true, template: updated });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || "Failed to update catalog direction" });
    }
  }
);

apiRouter.post(
  "/admin/brand-catalog/templates/:id/status",
  requireAuth,
  requireAdmin(["super_admin", "admin"]),
  (req: AuthenticatedRequest, res: Response) => {
    const nextStatus = String(req.body?.status || "");
    if (!VALID_TEMPLATE_STATUSES.has(nextStatus as any)) {
      return res.status(400).json({ error: "Invalid template lifecycle status" });
    }
    const updated = db.transitionBrandCreativeTemplateStatus(
      req.params.id,
      nextStatus as any,
      req.user!.email,
      typeof req.body?.note === "string" ? req.body.note : undefined
    );
    if (!updated) return res.status(404).json({ error: "Catalog direction not found" });
    db.createAdminAuditLog({
      adminUserId: req.user!.id,
      adminEmail: req.user!.email,
      adminName: req.user!.fullName,
      adminRole: req.user!.systemRole || "admin",
      action: "BRAND_CATALOG_TEMPLATE_STATUS_CHANGED",
      targetType: "brand_creative_catalog",
      targetId: updated.id,
      targetName: updated.name,
      details: { status: updated.status, version: updated.version },
      ipAddress: req.ip || "127.0.0.1",
      result: "success",
    });
    res.json({ success: true, template: updated });
  }
);

apiRouter.delete(
  "/admin/brand-catalog/templates/:id",
  requireAuth,
  requireAdmin(["super_admin", "admin"]),
  (req: AuthenticatedRequest, res: Response) => {
    const existing = db.getBrandCreativeTemplateById(req.params.id);
    if (!existing) return res.status(404).json({ error: "Catalog direction not found" });
    const hasMemberProjects = db
      .getAllAdminWorkspaces()
      .some((ws) =>
        db.getBrandCreativeProjects(ws.id).some((p) => p.templateId === existing.id)
      );
    if (hasMemberProjects) {
      const retired = db.transitionBrandCreativeTemplateStatus(
        existing.id,
        "retired",
        req.user!.email,
        "Safely retired to preserve existing member projects"
      );
      db.createAdminAuditLog({
        adminUserId: req.user!.id,
        adminEmail: req.user!.email,
        adminName: req.user!.fullName,
        adminRole: req.user!.systemRole || "admin",
        action: "BRAND_CATALOG_TEMPLATE_RETIRED_SAFE",
        targetType: "brand_creative_catalog",
        targetId: existing.id,
        targetName: existing.name,
        details: { reason: "member_projects_exist", version: retired?.version },
        ipAddress: req.ip || "127.0.0.1",
        result: "success",
      });
      return res.json({
        success: true,
        retiredInsteadOfDeleted: true,
        template: retired,
      });
    }
    db.deleteBrandCreativeTemplate(existing.id);
    db.createAdminAuditLog({
      adminUserId: req.user!.id,
      adminEmail: req.user!.email,
      adminName: req.user!.fullName,
      adminRole: req.user!.systemRole || "admin",
      action: "BRAND_CATALOG_TEMPLATE_DELETED",
      targetType: "brand_creative_catalog",
      targetId: existing.id,
      targetName: existing.name,
      details: {},
      ipAddress: req.ip || "127.0.0.1",
      result: "success",
    });
    res.json({ success: true });
  }
);

registerCultureRoutes(apiRouter, {
  requireAuth,
  requireWorkspaceAccess,
  requireAdmin,
  rateLimitPublic: authRateLimit,
  resolveOptionalUser,
});

registerLifecycleRoutes(apiRouter, {
  requireAuth,
  requireWorkspaceAccess,
  requireAdmin,
});

registerArtistArtworkRoutes(apiRouter, {
  requireAuth,
  requireWorkspaceAccess,
  requireWorkspaceIdentity,
  requireAdmin,
  aiRateLimit,
  canEditWorkspaceContent,
  canDeleteWorkspaceContent,
  validateBoundedString,
});

registerGrowthEngineRoutes(apiRouter, {
  requireAuth,
  requireWorkspaceAccess,
  requireWorkspaceIdentity,
  canEditWorkspaceContent,
});

registerAudienceDiscoveryRoutes(apiRouter, {
  requireAuth,
  requireWorkspaceAccess,
  requireWorkspaceIdentity,
  rateLimitPublic: authRateLimit,
  resolveOptionalUser,
  canEditWorkspaceContent,
  canDeleteWorkspaceContent,
});

registerCareerNetworkRoutes(apiRouter, {
  requireAuth,
  requireWorkspaceAccess,
  requireWorkspaceIdentity,
  requireAdmin,
  rateLimitPublic: authRateLimit,
  canEditWorkspaceContent,
});

registerArtistExperienceRoutes(apiRouter, {
  requireAuth,
  requireWorkspaceAccess,
  requireWorkspaceIdentity,
  requireAdmin,
  canEditWorkspaceContent,
});

registerKhSessionsRoutes(apiRouter, {
  requireAuth,
  requireWorkspaceAccess,
  requireWorkspaceIdentity,
  requireAdmin,
  isFullSystemAdmin,
});

registerKhMarketingRoutes(apiRouter, {
  requireAuth,
  requireAdmin,
  isFullSystemAdmin,
});

registerArtistContentStudioRoutes(apiRouter, {
  requireAuth,
  requireWorkspaceAccess,
  requireWorkspaceIdentity,
  requireAdmin,
  isFullSystemAdmin,
  canEditWorkspaceContent,
});

registerCreativeIntelligenceRoutes(apiRouter, {
  requireAuth,
  requireWorkspaceAccess,
  requireWorkspaceIdentity,
  requireAdmin,
  aiRateLimit,
  canEditWorkspaceContent,
  canApproveInWorkspace,
});

registerCreativeProductionRoutes(apiRouter, {
  requireAuth,
  requireSystemAdmin: requireAdmin(["super_admin", "admin"]),
  requireWorkspaceAccess,
  requireWorkspaceIdentity,
  aiRateLimit,
  canEditWorkspaceContent,
});

registerProductIntelligenceRoutes(apiRouter, {
  requireAuth,
  requireAdmin,
  aiRateLimit,
});

registerCharacterVisualRoutes(apiRouter, {
  requireAuth,
  requireAdmin,
  requireWorkspaceAccess,
  requireWorkspaceIdentity,
  aiRateLimit,
  canEditWorkspaceContent,
});

registerEmailStudioRoutes(apiRouter, {
  requireAuth,
  requireAdmin,
  isFullSystemAdmin,
});

