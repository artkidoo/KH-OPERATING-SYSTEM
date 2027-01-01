import fs from "fs";
import path from "path";
import crypto from "crypto";
import dotenv from "dotenv";
import { createEmptyDatabase, getDatabaseStore, resolvePersistenceConfig } from "./db/persistence";
import {
  attachInitDiagnostic,
  buildInitDiagnostic,
  readAttachedInitStage,
  type InitDiagnostic,
  type InitStage,
} from "./db/initDiagnostics";
import { isStrongAdminPassword } from "./config/productionConfig";
import { runDomainMigrations } from "./db/migrations";
import { emitAdminNotificationChange, emitWorkspaceNotificationChange } from "./notifications/liveNotificationHub";
import {
  canAcceptClientApproval,
  canAcceptRevision,
  isTerminalJobStatus,
  isTerminalRequestStatus,
  normalizeJobStatusToLegacyRequestStatus,
  normalizeRequestStageToJobStatus,
} from "./domain/productionLifecycle";
import {
  addDaysToIsoDate,
  extractReleaseAssetKeyFromInput,
  isCoverArtworkRequest,
  isEligibleDroppedMusicCoverAsset,
  normalizeReleaseType,
  validateReleaseDateInput,
} from "./domain/artistReleaseOS";
import {
  resolveCanonicalReleaseLinks,
  resolveSafeTimezone,
} from "../src/utils/releaseOperations";
import {
  RESERVED_BRAND_PUBLIC_SLUGS,
  applyBrandDnaPatch,
  normalizeBrandDnaRecord,
  normalizeBrandPublicSlug,
} from "./domain/brandCreativeOS";
import {
  CanonicalPlanCode,
  CanonicalSubscriptionRecord,
  BillingInterval,
  EvaluatedEntitlementState,
  SubscriptionStatus,
  buildMergedPlanCatalog,
  buildReleaseActivationCatalog,
  evaluateSubscriptionEntitlementState,
  getDefaultCanonicalPlan,
} from "./domain/membershipBilling";
import type { BillingCurrency, PaymentProviderId } from "./billing/paymentProviders";
import { EvergreenAccessConfig, normalizeEvergreenAccess } from "./domain/artistProductCatalog";
import {
  deletePrivateAudioFile,
  setAudioDeleteQueueHook,
  toPrivateAudioObjectKey,
} from "./audio/audioStorage";
import { deleteStoredCoverFile, setCoverDeleteQueueHook } from "./audio/imageInspector";
import { isReleaseCoverPubliclyEligible, setCampaignMediaDeleteQueueHook } from "./audio/campaignObjectStorage";
import { deleteObject, isObjectStorageConfigured } from "./audio/objectStorageClient";
import { getGeminiTextModel } from "./ai/geminiClient";
import {
  registerAiOrchestratorStore,
  type AiExecutionTelemetryEvent,
  type AiProviderGovernanceConfig,
} from "./ai/aiOrchestrator";
import {
  sanitizeVisualIdentityForArtist,
  type CreativeIdentityRevisionEvent,
} from "./domain/creativeIdentityGovernance";
import type {
  BrandRoomAsset,
  BrandRoomBrandKit,
  BrandRoomCollection,
  BrandRoomExportEntry,
  BrandRoomPublicationEntry,
  CmsBlogPost,
  PortfolioCaseStudy,
  BrandRoomIdeaRecord,
  BrandRoomContentPlanItem,
  BrandRoomMotionComposition,
  BrandRoomMotionExportEntry,
  SeoPlatformConfig,
  KhSessionCharacterRecord,
  KhSessionEpisodeRecord,
  MarketingCampaignRecord,
  MarketingContentItemRecord,
  MarketingKitRecord,
  MarketingBrandGovernanceRecord,
  MarketingTemplateRecord,
  MarketingCarouselRecord,
  MarketingMotionAssetRecord,
  MarketingPublishJobRecord,
  MarketingGeneratedMediaRecord,
  ArtistContentStudioSavedItem,
  ArtistContentRequestRecord,
  ArtistContentPlanRecord,
  ArtistContentItemRecord,
  ArtistContentAssetRecord,
  ArtistContentRevisionRecord,
  ArtistContentApprovalRecord,
  ArtistContentPublicationRecord,
  ArtistContentGenerationUsageRecord,
  ContentStudioAiGovernanceConfig,
  ProductResearchRecord,
  ProductOpportunityRecord,
  ProductRoadmapItemRecord,
  CharacterProfileRecord,
  CharacterVersionRecord,
  KhSessionHostConfig,
  HomepageExperienceState,
  HomepageVariantConfig,
  HomepageVariantId,
  PublicHomepageBundle,
  BrandCreativeCollection,
  BrandCreativeTemplate,
  BrandCreativeTemplateStatus,
  BrandCreativeProject,
  BrandCreativeUsageLog,
  CultureRadarItem,
  CultureSubmission,
  CultureChallengeBrief,
  CultureResourceDrop,
  NativePromotionCampaign,
  NativePromotionEventRecord,
  NewsletterSubscriber,
  UserCulturePreferences,
  ArticleViewEventRecord,
  OnboardingDraftRecord,
  PendingPublicHandoff,
  LifecycleStateRecord,
  LifecycleEventRecord,
  LifecycleAttributionContext,
  GuidanceDismissalRecord,
  LifecycleWorkspaceSummary,
  MembershipDiscoverySummary,
  AdminLifecycleOverview,
} from "../src/types";
import { DEFAULT_BRAND_KIT, DEFAULT_CMS_BLOG_POSTS } from "./domain/brandRoom";
import {
  computeRadarFreshness,
  generateUnsubscribeToken,
  isArticlePubliclyVisible,
  isRadarPubliclyActive,
  evaluateCultureInteractiveTool,
  sanitizePublicBlogPost,
  selectEligibleNativePromotions,
} from "./domain/cultureEngine";
import { DEFAULT_BRAND_ROOM_MOTION_COMPOSITIONS } from "./domain/brandRoomStudio";
import {
  buildDefaultVariantConfigs,
  createInitialHomepageExperienceState,
  isValidHomepageVariantId,
  normalizeHomepageExperienceState,
  normalizeHomepageVariantConfig,
} from "./domain/homepageManager";
import {
  normalizeBrandCreativeCollectionInput,
  normalizeBrandCreativeTemplateInput,
} from "./domain/brandCreativeCatalog";
import {
  buildAdminLifecycleOverview,
  buildMembershipDiscoverySummary,
  buildWorkspaceLifecycleSummary,
} from "./domain/lifecycleIntelligence";

dotenv.config();

const getJsonFilePath = () => {
  const custom = (process.env.KEEDOHUB_JSON_DB_PATH || "").trim();
  return custom ? path.resolve(custom) : path.join(process.cwd(), "data", "keedohub_db.json");
};

function stripImmutableFields<T extends Record<string, any>>(
  updates: Partial<T> | undefined | null,
  extraDisallowed: string[] = []
): Record<string, any> {
  if (!updates || typeof updates !== "object") return {};
  const blocked = new Set(["id", "workspaceId", "userId", "ownerId", "createdAt", ...extraDisallowed]);
  const safe: Record<string, any> = {};
  for (const [k, v] of Object.entries(updates)) {
    if (!blocked.has(k) && v !== undefined) {
      safe[k] = v;
    }
  }
  return safe;
}

const PROTECTED_SETTINGS_KEYS = new Set([
  "membershipTier",
  "plan",
  "tier",
  "entitlements",
  "billing",
  "subscription",
  "credits",
  "quota",
  "storageLimitMb",
  "evergreenAccess",
]);

const ALLOWED_WORKSPACE_SETTINGS_KEYS = new Set([
  "defaultCurrency",
  "currency",
  "timezone",
  "brandColor",
  "language",
  "notifications",
  "notificationPreferences",
  "onboardingCompleted",
  "onboardingSkipped",
  "onboardingSkippedAt",
  "onboardingStep",
  "onboardingProfile",
  "theme",
  "accentTheme",
]);

export function sanitizeWorkspaceSettingsPatch(
  existingSettings: Record<string, any> | undefined,
  incomingSettings: Record<string, any> | undefined
): Record<string, any> {
  const base = existingSettings && typeof existingSettings === "object" ? { ...existingSettings } : {};
  if (!incomingSettings || typeof incomingSettings !== "object") {
    return base;
  }
  for (const [k, v] of Object.entries(incomingSettings)) {
    if (PROTECTED_SETTINGS_KEYS.has(k)) continue;
    if (ALLOWED_WORKSPACE_SETTINGS_KEYS.has(k) && v !== undefined) {
      base[k] = v;
    }
  }
  return base;
}

export type IdentityType = 'artist' | 'brand';
export type MemberRole = 'owner' | 'admin' | 'editor' | 'member' | 'collaborator' | 'client' | 'viewer';
export type ProjectStatus = 'planning' | 'in-progress' | 'review' | 'completed';
export type ProjectPriority = 'low' | 'medium' | 'high' | 'urgent';
export type AssetCategory = 'cover' | 'audio' | 'image' | 'video' | 'document' | 'epk' | 'brand' | 'artwork';
export type ReleaseStatus = 
  | 'draft' 
  | 'planning' 
  | 'preparing' 
  | 'ready'
  | 'ready-to-distribute'
  | 'in_production'
  | 'in-production'
  | 'rollout_active'
  | 'launching' 
  | 'released' 
  | 'post-release' 
  | 'scheduled' 
  | 'in-progress'
  | 'cancelled'
  | 'postponed'
  | 'archived';
export type TaskPriority = 'urgent' | 'high' | 'medium' | 'low';
export type TaskStatus = 'todo' | 'in-progress' | 'in_progress' | 'pending' | 'review' | 'approved' | 'completed' | 'blocked' | 'cancelled';
export type SystemAdminRole = 'super_admin' | 'admin' | 'support' | 'user';

export interface UserRecord {
  id: string;
  email: string;
  passwordHash: string;
  fullName: string;
  avatarUrl: string;
  defaultWorkspaceId?: string;
  systemRole?: SystemAdminRole;
  status?: 'active' | 'suspended';
  suspendedReason?: string;
  suspendedAt?: string;
  lastLoginAt?: string;
  emailVerified?: boolean;
  emailVerifiedAt?: string;
  createdAt: string;
}

export interface SessionRecord {
  token: string;
  userId: string;
  expiresAt: string;
}

export interface WorkspaceRecord {
  id: string;
  name: string;
  slug: string;
  ownerId: string;
  identityType: IdentityType;
  avatarUrl: string;
  bio?: string;
  genreOrNiche?: string;
  website?: string;
  status?: 'active' | 'archived' | 'suspended';
  suspendedReason?: string;
  settings?: Record<string, any>;
  createdAt: string;
  updatedAt: string;
}

export interface AdminAuditLogRecord {
  id: string;
  adminUserId: string;
  adminEmail: string;
  adminName: string;
  adminRole: SystemAdminRole;
  action: string;
  targetType: 'user' | 'workspace' | 'feature_flag' | 'system' | 'support' | 'security' | 'brand_room' | 'brand_creative_catalog' | 'cms' | 'homepage' | 'creative_request' | 'production_job' | 'asset' | 'billing' | 'document_template' | 'document_request' | 'generated_document' | 'culture_radar' | 'culture_submission' | 'culture_drop' | 'culture_challenge' | 'native_promotion' | 'newsletter' | 'artist_artwork_studio' | 'artist_artwork_direction' | 'artist_artwork_revision' | 'growth_engine' | 'curator_profile' | 'discovery_playlist' | 'playlist_submission' | 'artist_opportunity' | 'moderation_report' | 'collaboration' | 'release' | 'release_campaign' | 'kh_sessions_host' | 'kh_session_episode' | 'product_research' | 'product_intelligence' | 'product_opportunity' | 'product_roadmap_item' | 'character_profile' | 'character_version' | 'marketing_brand_governance' | 'marketing_template' | 'marketing_carousel' | 'marketing_motion_asset' | 'marketing_publish_job' | 'marketing_generated_media' | 'marketing_campaign';
  targetId: string;
  targetName?: string;
  details: string | Record<string, any>;
  ipAddress?: string;
  result: 'success' | 'denied' | 'failed';
  createdAt: string;
}

export interface FeatureFlagRecord {
  id: string;
  key: string;
  name: string;
  description: string;
  category: 'ai' | 'studio' | 'core' | 'distribution' | 'growth' | 'security';
  enabled: boolean;
  rolloutPercentage: number;
  allowedIdentities?: IdentityType[];
  requiresRole?: SystemAdminRole;
  updatedAt: string;
  updatedBy?: string;
}

export interface SupportTicketRecord {
  id: string;
  ticketNumber: string;
  workspaceId: string;
  workspaceName: string;
  userId: string;
  userEmail: string;
  userName: string;
  category: 'sync_error' | 'asset_storage' | 'approval_stuck' | 'billing' | 'account_access' | 'feature_inquiry';
  priority: 'critical' | 'high' | 'medium' | 'low';
  subject: string;
  message: string;
  status: 'open' | 'in_progress' | 'resolved';
  diagnosticData?: Record<string, any>;
  assignedToAdmin?: string;
  assignedAdminName?: string;
  resolutionNotes?: string;
  createdAt: string;
  resolvedAt?: string;
}

export interface PlatformSettingsRecord {
  id: string;
  maintenanceMode: boolean;
  maintenanceMessage: string;
  allowNewSignups: boolean;
  systemNoticeBanner: {
    enabled: boolean;
    type: 'info' | 'warning' | 'critical';
    text: string;
  };
  maxUploadSizeMb: number;
  aiRateLimitPerMin: number;
  auditRetentionDays: number;
  updatedAt: string;
  updatedBy?: string;
  // ---- Phase 3 — admin-configurable production + plans (persisted) ----
  planConfigs?: ProductionPlanConfigRecord[];
  releaseActivationPricing?: Record<string, { priceUSD?: number; priceNGN?: number }>;
  paystackPlanCodes?: Record<string, string>;
  productionConfig?: ProductionConfigRecord;
  cmsBlogInitialized?: boolean;
  brandRoomKit?: BrandRoomBrandKit;
  seoConfig?: SeoPlatformConfig;
  businessDocumentTemplates?: any[] | null;
  homepageExperience?: HomepageExperienceState | null;
  brandCreativeCatalogInitialized?: boolean;
  adminAlertReads?: Record<string, string[]>;
  artistArtworkDirections?: any[];
  artistCreativeCatalog?: any[];
  artistArtworkConfig?: AdminArtworkStudioConfigRecord;
  contentStudioAiConfig?: ContentStudioAiGovernanceConfig;
  growthEngineConfig?: GrowthEngineConfigRecord;
  khSessionsHost?: KhSessionHostConfig;
  artistFeedAnnouncements?: Array<{
    id: string;
    title: string;
    summary: string;
    category: 'platform_update' | 'editorial_spotlight' | 'community_call' | 'career_guide';
    ctaLabel?: string;
    ctaTarget?: string;
    genres?: string[];
    stages?: string[];
    pinned?: boolean;
    status: 'draft' | 'published' | 'archived';
    createdAt: string;
    updatedAt: string;
    createdBy?: string;
  }>;
  artistFeedConfig?: {
    digestCooldownHours: number;
    dormantThresholdDays: number;
    maxActiveReturnNudges: number;
    updatedAt?: string;
  };
  musicIntelligenceConfig?: MusicIntelligenceConfigRecord;
  aiProviderConfig?: AiProviderGovernanceConfig;
}

export interface MusicIntelligenceConfigRecord {
  capabilities: {
    artistMatching: boolean;
    releaseVerification: boolean;
    playlistDiscovery: boolean;
    epkPromotionContext: boolean;
  };
  providers: {
    spotify: boolean;
    apple_music: boolean;
    youtube_music: boolean;
  };
  cacheTtlMinutes: number;
  updatedAt?: string;
  updatedBy?: string;
}

export interface GrowthEngineConfigRecord {
  freeMaxFans: number;
  freeMonthlySubmissions: number;
  requireCuratorVerification: boolean;
  autoPublishVerifiedOpportunities: boolean;
  updatedAt?: string;
  updatedBy?: string;
}

export interface AdminArtworkStudioConfigRecord {
  enabled: boolean;
  activeProviderId: string;
  preferredModel: string;
  allowReferenceUpload: boolean;
  allowFreeTierGeneration: boolean;
  maxRefUploadsPerProject: number;
  dailyThrottlePerWorkspace: number;
  blockedTerms: string[];
  requireModerationBeforePublic: boolean;
  updatedAt?: string;
  updatedBy?: string;
}

export interface MemberPermissions {
  canManageWorkspace: boolean;
  canCreateProjects: boolean;
  canEditAll: boolean;
  canViewInternalNotes: boolean;
  canApprove: boolean;
  canComment: boolean;
  canRequestRevisions: boolean;
}

export interface MemberAccessScope {
  isWorkspaceWide: boolean;
  projectIds?: string[];
  releaseIds?: string[];
  campaignIds?: string[];
  studioProjectIds?: string[];
  deliverableIds?: string[];
}

export interface WorkspaceMemberRecord {
  id: string;
  workspaceId: string;
  userId: string;
  name?: string;
  email?: string;
  avatarUrl?: string;
  jobTitle?: string;
  role: MemberRole;
  status?: 'active' | 'invited' | 'disabled';
  invitedBy?: string;
  inviteToken?: string;
  lastActiveAt?: string;
  permissions?: MemberPermissions;
  accessScope?: MemberAccessScope;
  joinedAt: string;
}

export interface TaskItem {
  id: string;
  workspaceId?: string;
  projectId?: string;
  projectTitle?: string;
  releaseId?: string;
  campaignId?: string;
  studioId?: string;
  entityType?: 'release' | 'campaign' | 'project' | 'content' | 'studio' | 'radar' | 'asset' | 'custom';
  entityId?: string;
  entityTitle?: string;
  actionTab?: string;
  actionLabel?: string;
  text: string;
  description?: string;
  completed: boolean;
  priority?: TaskPriority;
  status?: TaskStatus;
  category?: string;
  assignedTo?: string;
  assignedAvatar?: string;
  assignedRole?: string;
  tags?: string[];
  deadline?: string;
  createdAt?: string;
  completedAt?: string;
}

export interface MilestoneRecord {
  id: string;
  workspaceId: string;
  projectId?: string;
  projectTitle?: string;
  releaseId?: string;
  goalId?: string;
  title: string;
  targetDate: string;
  status: 'pending' | 'in-progress' | 'achieved' | 'postponed' | 'cancelled';
  deliverables?: string[];
  notes?: string;
  completed: boolean;
  createdAt: string;
  momentCategory?: string;
  recurrence?: string;
  linkedProductId?: string;
  previousTargetDate?: string;
  postponedReason?: string;
  rescheduledAt?: string;
  cancelledAt?: string;
}


export interface FolderRecord {
  id: string;
  workspaceId: string;
  name: string;
  color?: string;
  icon?: string;
  category?: AssetCategory;
  createdAt: string;
}

export interface ProjectRecord {
  id: string;
  workspaceId: string;
  releaseId?: string;
  campaignId?: string;
  migratedFromCampaignId?: string;
  title: string;
  description: string;
  category: string;
  status: ProjectStatus;
  priority: ProjectPriority;
  budget: number;
  currency: string;
  deadline: string;
  clientName?: string;
  tags: string[];
  tasks: TaskItem[];
  milestones?: MilestoneRecord[];
  createdAt: string;
  updatedAt: string;
}

export interface AssetRecord {
  id: string;
  workspaceId: string;
  projectId?: string;
  releaseId?: string;
  campaignId?: string;
  folderId?: string;
  folderName?: string;
  name: string;
  title?: string;
  category: AssetCategory;
  url: string; // Base64 data URI, safe media URL, or protected stream endpoint
  size: number;
  mimeType: string;
  dimensions?: string;
  tags: string[];
  metadata?: Record<string, any>;
  assetKind?: "cover" | "master_audio" | "visual" | "document" | "deliverable" | "other";
  visibility?: "workspace_private" | "workspace_shared" | "public_share";
  isMasterAudio?: boolean;
  archived?: boolean;
  archivedAt?: string;
  supersededByAssetId?: string;
  fileExtension?: string;
  sha256?: string;
  storageKey?: string;
  createdAt: string;
}

export function sanitizeAssetRecord(asset: AssetRecord): AssetRecord {
  if (!asset) return asset;
  const { storageKey: _omitted, ...safe } = asset;
  return safe as AssetRecord;
}

export interface ReleaseTrackRecord {
  id: string;
  trackNumber: number;
  title: string;
  assetId: string;
  fileName: string;
  mimeType: string;
  format: string;
  sizeBytes: number;
  sha256: string;
  uploadedAt: string;
  durationSeconds?: number;
  isrc?: string;
  explicitContent?: 'clean' | 'explicit' | 'unknown';
}

export interface ReleaseCoverMetadata {
  width: number;
  height: number;
  aspectRatio?: number;
  format: string;
  mimeType?: string;
  sizeBytes?: number;
  warnings: string[];
  meetsSquareMaster: boolean;
  source: 'uploaded' | 'commissioned';
  updatedAt: string;
}

export interface ReleaseBlueprintSection {
  id: string;
  summary: string;
  positioning: string;
  targetAudience: string;
  hooks: string[];
  stageFocus: {
    foundation: string;
    pre_release: string;
    release_day: string;
    post_release: string;
  };
  honestDisclosure: string;
  userEdited: boolean;
  updatedAt: string;
  updatedBy?: string;
}

export interface ReleaseRecord {
  id: string;
  workspaceId: string;
  projectId?: string;
  campaignId?: string;
  title: string;
  artistName: string;
  genre: string;
  primaryGenre?: string;
  secondaryGenres?: string[];
  subgenres?: string[];
  releaseType: string;
  releaseDate: string;
  status: ReleaseStatus;
  coverAssetId?: string;
  coverUrl?: string;
  coverMetadata?: ReleaseCoverMetadata;
  audioAssetId?: string;
  audioUrl?: string;
  masterAudioAssetId?: string;
  masterAudioName?: string;
  masterAudioMimeType?: string;
  masterAudioFormat?: string;
  masterAudioSizeBytes?: number;
  masterAudioSha256?: string;
  masterAudioUploadedAt?: string;
  tracks?: ReleaseTrackRecord[];
  upc?: string;
  isrc?: string;
  explicitContent?: 'clean' | 'explicit' | 'unknown';
  primaryLanguage?: string;
  identifierMetadata?: {
    upcSource?: 'artist_supplied' | 'distributor_assigned' | 'verified';
    upcConfirmed?: boolean;
    isrcSource?: 'artist_supplied' | 'distributor_assigned' | 'verified';
    isrcConfirmed?: boolean;
    tracks?: Record<
      string,
      {
        isrcSource?: 'artist_supplied' | 'distributor_assigned' | 'verified';
        isrcConfirmed?: boolean;
      }
    >;
  };
  narrative?: string;
  marketingBudget?: number;
  currency?: string;
  phases: any[];
  checklist: any[];
  dspPitch?: any;
  presaveSlug?: string;
  presaveData?: any;
  lyrics?: any;
  splits?: any;
  epkData?: any;
  masterAudioDetails?: any;
  featuredArtists?: string[];
  producer?: string;
  songwriter?: string;
  songStory?: string;
  goals?: string;
  targetPlatforms?: string[];
  streamingLink?: string;
  preSaveLink?: string;
  distributionStatus?: 'not_started' | 'not_submitted' | 'pending_delivery' | 'submitted' | 'processing' | 'accepted' | 'scheduled' | 'live' | 'rejected' | 'failed' | 'delayed';
  distributionPath?: 'independent' | 'keedohub_assisted';
  distributionNotes?: string;
  distributionRequestId?: string;
  distributionReadinessStage?: 'missing_info' | 'validation_error' | 'ready_for_distribution' | 'submitted' | 'accepted' | 'rejected' | 'scheduled' | 'live' | 'failed';
  distributionProviderId?: string;
  distributionExternalId?: string;
  distributionSubmittedAt?: string;
  distributionScheduledFor?: string;
  distributionLastError?: string;
  pressKitConfig?: {
    enabled: boolean;
    headlineNote?: string;
    approvedContactName?: string;
    approvedContactEmail?: string;
    approvedContactRole?: string;
    approvedAssetUrls?: string[];
    showArtistBio?: boolean;
    showSongStory?: boolean;
    showTracklist?: boolean;
    showCredits?: boolean;
    showSocialLinks?: boolean;
    updatedAt?: string;
    updatedBy?: string;
  };
  preSaveUrl?: string;
  smartLinkUrl?: string;
  dspLinks?: {
    spotify?: string;
    appleMusic?: string;
    youtube?: string;
    audiomack?: string;
    boomplay?: string;
    deezer?: string;
    tidal?: string;
    distributorUrl?: string;
  };
  distributionVerifiedAt?: string;
  distributionVerifiedBy?: string;
  playlistPitches?: Array<{
    id: string;
    targetPlaylist: string;
    curatorOrChannel?: string;
    pitchAngle: string;
    status: 'planned' | 'pitched' | 'added' | 'declined';
    notes?: string;
    updatedAt?: string;
  }>;
  collaboratorCredits?: Array<{
    id: string;
    name: string;
    role: string;
    handle?: string;
    shareStatus: 'pending' | 'ready' | 'shared';
    platform?: string;
  }>;
  audioHookAngle?: {
    hookTimestamp?: string;
    hookDurationSec?: number;
    hookLine?: string;
    campaignAngle?: string;
    beatNotes?: string;
  };
  smartLinks?: Record<string, string>;
  destinationMetadata?: Record<string, {
    url: string;
    source: "artist_supplied" | "provider_verified";
    verificationStatus: "unverified" | "verified" | "mismatch";
    intelligenceStatus?: "supplied" | "resolved" | "verified" | "unavailable" | "mismatch" | "needs_review";
    linkRole?: "distributor" | "streaming_destination" | "release_discovery" | "campaign_listening_link";
    confidenceScore?: number;
    externalId?: string;
    titleMatched?: string;
    artistMatched?: string;
    mismatchReason?: string;
    releaseDateDiscovered?: string;
    isrcDiscovered?: string;
    upcDiscovered?: string;
    trackCountDiscovered?: number;
    artworkUrlDiscovered?: string;
    checkedVia?: string;
    lastCheckedAt?: string;
  }>;
  referenceImages?: string[];
  creativeNotes?: string;
  visualDirectionOverride?: {
    visualMood?: string;
    preferredImagery?: string;
    typographyCharacter?: string;
    references?: string;
    directionNotes?: string;
  };
  releaseBlueprint?: ReleaseBlueprintSection;
  publicEnabled?: boolean;
  publicSlug?: string;
  coverStatus?: 'not_requested' | 'requested' | 'in_production' | 'awaiting_review' | 'revision_requested' | 'approved' | 'delivered';
  assetKitStatus?: Record<string, string>;
  campaignPackage?: any;
  campaignActivation?: {
    status: 'active' | 'admin_granted' | 'demo_sandbox' | 'refunded' | 'revoked';
    packageKey: 'single' | 'two_track' | 'ep' | 'album';
    amountPaid?: number;
    currency?: 'USD' | 'NGN';
    provider?: 'paystack' | 'flutterwave' | 'manual' | 'demo';
    reference?: string;
    transactionId?: string;
    paymentMode?: 'live' | 'test';
    isTestEntitlement?: boolean;
    activatedAt: string;
    grantedByUserId?: string;
    grantedByEmail?: string;
    grantReason?: string;
    revokedAt?: string;
    revokedByUserId?: string;
    revokedByEmail?: string;
    revokeReason?: string;
  };
  postponedReason?: string;
  previousReleaseDate?: string;
  rescheduledAt?: string;
  cancelledAt?: string;
  archived?: boolean;
  archivedAt?: string;
  archiveReason?: string;
  archivedBy?: string;
  growthPlan?: {
    careerGoalId?: string;
    targetAudiencePersona?: string;
    primaryGoal?: string;
    campaignStartDate?: string;
    campaignEndDate?: string;
    keyThemes?: string[];
    coreHooks?: string[];
    channels?: string[];
    budgetNotes?: string;
    actualOutcomeNotes?: string;
    actualReachSummary?: {
      streamsEntered?: number;
      preSavesEntered?: number;
      playlistAddsEntered?: number;
      sharesEntered?: number;
      entrySource: 'artist_entered';
      updatedAt: string;
    };
    experiments?: Array<{
      id: string;
      title: string;
      hypothesis: string;
      variantA: string;
      variantB: string;
      status: 'planned' | 'running' | 'completed';
      winner?: 'A' | 'B' | 'inconclusive';
      outcomeNote?: string;
      createdAt: string;
      updatedAt: string;
    }>;
    updatedAt?: string;
  };
  createdAt: string;
  updatedAt: string;
}

export interface BrandCoreRecord {
  id: string;
  workspaceId: string;
  brandName: string;
  tagline: string;
  industry: string;
  identityType?: 'artist' | 'brand';
  archetype: string;
  logoAssets: {
    primaryLogoUrl: string;
    darkLogoUrl?: string;
    iconMarkUrl?: string;
    faviconUrl?: string;
  };
  colorPalette: { name: string; hex: string; role: string }[];
  typographyPairing: {
    heading: string;
    body: string;
    monospace: string;
  };
  visualDirection: {
    aestheticKeywords: string[];
    moodSummary: string;
    imageryGuidelines: string;
    dos: string[];
    donts: string[];
  };
  voiceAndTone: {
    traits: string[];
    doSay: string[];
    dontSay: string[];
    vocabulary: string[];
    communicationPrinciples: string[];
  };
  audience: {
    primaryICP: string;
    targetSegments: string[];
    painPoints: string[];
    coreDesires: string[];
    demographics?: string;
  };
  positioning: {
    marketCategory: string;
    valueProposition: string;
    uniqueSellingPoints: string[];
    competitorDifferentiators: string[];
    positioningStatement: string;
  };
  brandGuidelinesText?: string;
  updatedAt: string;
}

export interface ProductServiceRecord {
  id: string;
  workspaceId: string;
  name: string;
  type: 'product' | 'service' | 'offer' | 'digital_good' | 'subscription' | 'merch';
  tagline: string;
  description: string;
  category: string;
  pricing: {
    amount: number;
    currency: string;
    billingInterval?: 'one_time' | 'monthly' | 'annually' | 'tiered';
    tierName?: string;
  };
  targetAudience: string;
  keyFeatures: string[];
  benefits: string[];
  uniqueSellingPoints: string[];
  heroAssetId?: string;
  heroImageUrl?: string;
  assetIds?: string[];
  status: 'draft' | 'active' | 'launching' | 'archived';
  launchDate?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CampaignRecord {
  id: string;
  workspaceId: string;
  releaseId?: string;
  projectId?: string;
  productId?: string;
  productName?: string;
  title: string;
  slug?: string;
  goal: string;
  objective?: 'product_launch' | 'lead_generation' | 'brand_awareness' | 'rebrand' | 'seasonal_promo' | 'growth_sprint' | 'event_announcement';
  targetAudience?: string;
  audienceSegments?: string[];
  startDate: string;
  endDate: string;
  status: 'planning' | 'preparing' | 'ready' | 'active' | 'completed' | 'paused';
  platforms: string[];
  budget: number;
  currency: string;
  leadOwner?: string;
  
  // Creative Direction
  creativeDirection?: {
    themeName: string;
    visualStyle: string;
    coreMessage: string;
    heroHeadline: string;
    subHeadline: string;
    keyHashtags: string[];
    moodboardUrls?: string[];
  };

  // Assets Attached
  heroAssetId?: string;
  heroAssetUrl?: string;
  assetIds?: string[];

  // Timeline & Sprint Days
  sprintDays: { day: string; task: string; completed?: boolean }[];
  milestones?: { id: string; title: string; date: string; completed: boolean }[];

  // Approvals Workflow
  approvals?: {
    creativeApproved: boolean;
    creativeApprovedBy?: string;
    budgetApproved: boolean;
    budgetApprovedBy?: string;
    launchApproved: boolean;
    launchApprovedBy?: string;
    signoffNotes?: string;
  };

  // Results & Goals Architecture
  goals?: {
    targetImpressions?: number;
    targetLeadsOrSales?: number;
    targetRevenue?: number;
    actualImpressions?: number;
    actualLeadsOrSales?: number;
    actualRevenue?: number;
  };

  // Studio Request Link
  studioRequestId?: string;

  createdAt: string;
  updatedAt: string;
}

export type ContentStatus = 
  | 'idea' 
  | 'draft' 
  | 'drafted' 
  | 'review' 
  | 'approved' 
  | 'ready' 
  | 'scheduled' 
  | 'published' 
  | 'archived';

export type ContentPlatform = 
  | 'instagram' 
  | 'tiktok' 
  | 'youtube' 
  | 'facebook' 
  | 'twitter' 
  | 'x' 
  | 'linkedin' 
  | 'threads' 
  | 'spotify' 
  | 'website' 
  | 'blog' 
  | 'other';

export interface ContentPillarRecord {
  id: string;
  workspaceId: string;
  name: string;
  description?: string;
  color: string;
  icon?: string;
  targetRatio?: number;
  createdAt: string;
}

export interface ContentItemRecord {
  id: string;
  workspaceId: string;
  releaseId?: string;
  releaseTitle?: string;
  campaignId?: string;
  campaignTitle?: string;
  projectId?: string;
  productId?: string;
  productName?: string;
  contentPillar?: string;
  title: string;
  concept: string;
  hook?: string;
  captionHook: string;
  copy?: string;
  caption?: string;
  contentType: string;
  platform: ContentPlatform;
  status: ContentStatus;
  priority: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
  scheduledDate?: string;
  scheduledTime?: string;
  cta?: string;
  notes?: string;
  soundSnippet?: string;
  assetId?: string;
  assetIds?: string[];
  publicationUrl?: string;
  platformFormat?: string;
  publishedAt?: string;
  performanceLog?: {
    views?: number;
    likes?: number;
    saves?: number;
    clicks?: number;
    shares?: number;
    comments?: number;
    notes?: string;
    entrySource: 'artist_entered';
    loggedAt: string;
  };
  aiMetadata?: {
    generatedByBrain?: boolean;
    promptUsed?: string;
    stage?: 'pre-release' | 'launch' | 'post-release' | 'sprint' | 'evergreen';
    suggestedReason?: string;
  };
  createdAt: string;
  updatedAt?: string;
}

export interface CreativeMemoryRecord {
  id: string;
  workspaceId: string;
  identitySummary: string;
  coreNarrative: string;
  toneTraits: string[];
  visualRules: string[];
  audioSignatures: string[];
  doSay: string[];
  dontSay: string[];
  brandColors?: { name: string; hex: string; role: string }[];
  recentLearnings: string[];
  keyMilestones: string[];
  keyDecisions?: { id: string; decision: string; category?: string; timestamp: string }[];
  recurringGoals?: string[];
  audienceInsights?: string[];
  updatedAt: string;
}

// ==========================================
// PHASE 8: CREATIVE MEMORY & LONG-TERM INTEL RECORDS
// ==========================================

export type CreativeMemoryCategory = 
  | 'identity'
  | 'preference'
  | 'strategy'
  | 'project'
  | 'asset'
  | 'rule';

export type CreativeMemoryScope = 
  | 'workspace'
  | 'identity'
  | 'release'
  | 'campaign'
  | 'project'
  | 'content'
  | 'studio_project';

export type CreativeMemorySource = 
  | 'user_explicit'
  | 'ai_extracted'
  | 'studio_decision'
  | 'system_inferred';

export interface CreativeMemoryItemRecord {
  id: string;
  workspaceId: string;
  userId?: string;
  category: CreativeMemoryCategory;
  scope: CreativeMemoryScope;
  entityType?: 'release' | 'campaign' | 'project' | 'studio_project' | 'identity' | 'product' | 'asset';
  entityId?: string;
  entityName?: string;
  title: string;
  content: string;
  tags: string[];
  source: CreativeMemorySource;
  confidence: number;
  status: 'active' | 'archived';
  isPinned: boolean;
  supersedesMemoryId?: string;
  supersededByMemoryId?: string;
  assetReferenceId?: string;
  assetReferenceName?: string;
  assetReferenceUrl?: string;
  metadata?: Record<string, any>;
  createdAt: string;
  updatedAt: string;
}

export interface MemoryCandidateRecord {
  id: string;
  workspaceId: string;
  title: string;
  content: string;
  category: CreativeMemoryCategory;
  scope: CreativeMemoryScope;
  entityType?: string;
  entityId?: string;
  entityName?: string;
  sourceContext: string;
  confidence: number;
  tags: string[];
  status: 'pending' | 'saved' | 'dismissed';
  createdAt: string;
}

export interface MemoryBlockRuleRecord {
  id: string;
  workspaceId: string;
  pattern: string;
  reason: string;
  createdAt: string;
}

// ==========================================
// PHASE 9: CREATIVE RADAR & PROACTIVE INTELLIGENCE
// ==========================================

export type RadarSeverity = 'critical' | 'high' | 'medium' | 'low';
export type RadarSignalStatus = 'new' | 'acknowledged' | 'actioned' | 'dismissed' | 'expired';
export type RadarCategory = 'release' | 'campaign' | 'project' | 'content' | 'asset' | 'studio' | 'system';

export type RadarSignalType =
  | 'release_approaching'
  | 'release_readiness_blocker'
  | 'release_content_gap'
  | 'release_asset_gap'
  | 'release_task_deadline'
  | 'release_studio_dependency'
  | 'release_momentum_slowing'
  | 'campaign_launch_approaching'
  | 'campaign_readiness_blocker'
  | 'campaign_hero_asset_missing'
  | 'campaign_content_gap'
  | 'campaign_milestone_incomplete'
  | 'campaign_approval_pending'
  | 'campaign_task_overdue'
  | 'campaign_product_unlinked'
  | 'campaign_studio_blocker'
  | 'campaign_underperforming_target'
  | 'campaign_objective_stalled'
  | 'project_task_overdue'
  | 'project_milestone_blocked'
  | 'project_deadline_approaching'
  | 'project_pending_review'
  | 'project_revision_pending'
  | 'project_inactive'
  | 'content_pipeline_empty'
  | 'content_stuck_draft'
  | 'content_gap'
  | 'content_unutilized_asset'
  | 'content_schedule_conflict'
  | 'content_format_underperforming'
  | 'strong_content_pattern_detected'
  | 'growth_opportunity_detected'
  | 'asset_missing_connection'
  | 'asset_missing_requirement'
  | 'asset_approval_pending'
  | 'asset_duplicate_detected'
  | 'studio_request_unreviewed'
  | 'studio_quote_pending_approval'
  | 'studio_feedback_pending'
  | 'studio_revision_in_progress'
  | 'studio_deliverable_approaching'
  | 'studio_delivery_pending_approval'
  | 'brand_dna_incomplete'
  | 'brand_moment_uncovered'
  | 'system_configuration_needed';

export interface RadarAffectedEntityRecord {
  type: 'release' | 'campaign' | 'project' | 'content' | 'asset' | 'milestone' | 'studio_request' | 'studio_quote' | 'studio_project' | 'studio_deliverable' | 'workspace';
  id: string;
  name: string;
  secondaryInfo?: string;
}

export interface RadarRecommendedActionRecord {
  type: 'navigate_tab' | 'open_modal' | 'ask_brain' | 'create_task' | 'generate_content' | 'request_studio';
  label: string;
  targetTab?: string;
  actionDescription?: string;
  payload?: Record<string, any>;
}

export interface RadarSignalRecord {
  id: string;
  workspaceId: string;
  fingerprint: string;
  category: RadarCategory;
  type: RadarSignalType;
  severity: RadarSeverity;
  priority: number;
  title: string;
  explanation: string;
  details?: string;
  affectedEntity: RadarAffectedEntityRecord;
  recommendedAction: RadarRecommendedActionRecord;
  status: RadarSignalStatus;
  createdAt: string;
  updatedAt: string;
  expiresAt?: string;
  acknowledgedAt?: string;
  actionedAt?: string;
  dismissedAt?: string;
  metadata?: Record<string, any>;
}

export interface NotificationRecord {
  id: string;
  workspaceId: string;
  userId?: string;
  identityContext?: 'artist' | 'brand' | 'all';
  eventType?: string;
  fingerprint?: string;
  title: string;
  message: string;
  category?: string;
  severity?: 'critical' | 'high' | 'medium' | 'low';
  type: 'info' | 'success' | 'warning' | 'request' | 'critical';
  read: boolean;
  resolved?: boolean;
  resolvedAt?: string;
  actionTab?: string;
  actionLabel?: string;
  entityType?: string;
  entityId?: string;
  entityTitle?: string;
  link?: string;
  expiresAt?: string;
  deliveryChannels?: ('in_app' | 'email')[];
  deliveryStatus?: {
    in_app: 'delivered';
    email?: 'pending' | 'sent' | 'failed' | 'disabled' | 'skipped';
  };
  metadata?: Record<string, any>;
  createdAt: string;
}

export interface NotificationOutboxRecord {
  id: string;
  workspaceId: string;
  notificationId?: string;
  userId?: string;
  recipientEmail?: string;
  recipientName?: string;
  channel: 'in_app' | 'email';
  eventType: string;
  title: string;
  message: string;
  status: 'pending' | 'processing' | 'delivered' | 'test_sent' | 'simulated' | 'failed' | 'dead_letter' | 'disabled' | 'skipped';
  provider?: string;
  providerMessageId?: string;
  isTestMode?: boolean;
  originalRecipient?: string;
  deliveredTo?: string;
  attempts: number;
  maxAttempts: number;
  nextAttemptAt?: string;
  lastAttemptAt?: string;
  deliveredAt?: string;
  lastError?: string;
  idempotencyKey: string;
  metadata?: Record<string, any>;
  createdAt: string;
  updatedAt: string;
}

export interface EmailTemplateOverrideRecord {
  id: string; // matches templateId for 1:1 lookup
  templateId: string;
  subject: string;
  preheader?: string;
  headline: string;
  body: string;
  ctaLabel?: string;
  footerNote?: string;
  versionNumber: number;
  status: 'published' | 'draft';
  updatedByUserId: string;
  updatedByEmail: string;
  updatedByName?: string;
  changeNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface EmailTemplateVersionRecord {
  id: string;
  templateId: string;
  versionNumber: number;
  subject: string;
  preheader?: string;
  headline: string;
  body: string;
  ctaLabel?: string;
  footerNote?: string;
  status: 'published' | 'rolled_back_snapshot';
  action: 'publish' | 'rollback' | 'reset_default';
  changeNote?: string;
  savedByUserId: string;
  savedByEmail: string;
  savedByName?: string;
  createdAt: string;
}

export interface ActivityLogRecord {
  id: string;
  workspaceId: string;
  userId: string;
  userEmail: string;
  actorName?: string;
  actorRole?: string;
  action: string;
  entityType: string;
  entityId: string;
  entityTitle?: string;
  details: string;
  isInternal?: boolean;
  clientVisible?: boolean;
  createdAt: string;
}

// ==========================================
// PHASE 15: COLLABORATION, APPROVALS & REVISIONS
// ==========================================

export interface CommentAttachment {
  id: string;
  name: string;
  url: string;
  size?: number;
  mimeType?: string;
}

export interface CommentReaction {
  emoji: string;
  count: number;
  userIds: string[];
}

export interface CommentRecord {
  id: string;
  workspaceId: string;
  entityType: 'studio_deliverable' | 'studio_quote' | 'studio_project' | 'project' | 'release' | 'campaign' | 'content_item' | 'task' | 'asset' | 'custom';
  entityId: string;
  entityTitle: string;
  parentId?: string; // If set, this is a reply to another comment
  authorId: string;
  authorName: string;
  authorEmail: string;
  authorAvatar?: string;
  authorRole: MemberRole;
  content: string;
  isInternal: boolean; // true = internal team only, false = client/collaborator visible
  resolved: boolean;
  resolvedBy?: string;
  resolvedAt?: string;
  versionTag?: string; // e.g. "v1", "v2"
  attachments?: CommentAttachment[];
  reactions?: CommentReaction[];
  createdAt: string;
  updatedAt: string;
}

export type ApprovalStatus = 'pending' | 'in_review' | 'approved' | 'changes_requested' | 'declined';

export interface AssignedReviewer {
  id?: string;
  email: string;
  name: string;
  role: string;
  status: 'pending' | 'approved' | 'changes_requested' | 'declined';
  decisionNotes?: string;
  decidedAt?: string;
}

export interface ApprovalReviewDecision {
  id: string;
  reviewerId: string;
  reviewerName: string;
  reviewerEmail: string;
  reviewerRole: string;
  status: 'approved' | 'changes_requested' | 'declined';
  notes: string;
  version: string;
  timestamp: string;
  requestedChanges?: string[];
}

export interface ApprovalRequestRecord {
  id: string;
  workspaceId: string;
  entityType: 'studio_deliverable' | 'studio_quote' | 'studio_project' | 'project' | 'release' | 'campaign' | 'content_item' | 'asset' | 'production_job' | 'creative_request';
  entityId: string;
  entityTitle: string;
  title: string;
  description: string;
  requestedBy: {
    id: string;
    name: string;
    email: string;
    avatarUrl?: string;
    role: string;
  };
  requestedAt: string;
  dueDate?: string;
  status: ApprovalStatus;
  currentVersion: string;
  isClientVisible: boolean;
  assignedReviewers: AssignedReviewer[];
  reviews: ApprovalReviewDecision[];
  deliverableUrl?: string;
  deliverableThumbnail?: string;
  deliverableFormat?: string;
  completedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface RevisionRecord {
  id: string;
  workspaceId: string;
  entityType: 'studio_deliverable' | 'studio_quote' | 'studio_project' | 'asset' | 'project' | 'release' | 'campaign' | 'content_item' | 'task' | 'custom' | 'production_job' | 'creative_request';
  entityId: string;
  entityTitle: string;
  versionNumber: number;
  versionTag: string; // 'v1', 'v2', 'v3'
  title: string;
  changelog: string;
  assetUrl?: string;
  previewUrl?: string;
  fileSize?: number;
  mimeType?: string;
  createdBy: {
    id: string;
    name: string;
    avatarUrl?: string;
    role?: string;
  };
  createdAt: string;
  status: 'draft' | 'pending_review' | 'changes_requested' | 'approved';
  approvalRequestId?: string;
  changeRequestsSummary?: string;
  isClientVisible: boolean;
}

export interface WorkspaceNotificationPreferences {
  lifecycleUpdates: boolean;
  clarificationAlerts: boolean;
  reviewReadyAlerts: boolean;
  revisionAlerts: boolean;
  deliveryAlerts: boolean;
  blockedAlerts: boolean;
  billingAlerts?: boolean;
  releaseAlerts?: boolean;
  opportunityAlerts?: boolean;
  careerJourneyAlerts?: boolean;
  emailNotifications?: boolean;
  weeklyDigestOptIn?: boolean;
  digestFrequency?: "daily" | "weekly" | "biweekly" | "off";
  resourceDropAlerts?: boolean;
  quietMode?: boolean;
  maxWeeklyLifecycleEmails?: number;
  unsubscribedAt?: string | null;
}

export const DEFAULT_NOTIFICATION_PREFERENCES: WorkspaceNotificationPreferences = {
  lifecycleUpdates: true,
  clarificationAlerts: true,
  reviewReadyAlerts: true,
  revisionAlerts: true,
  deliveryAlerts: true,
  blockedAlerts: true,
  billingAlerts: true,
  releaseAlerts: true,
  opportunityAlerts: true,
  careerJourneyAlerts: true,
  emailNotifications: false,
  weeklyDigestOptIn: false,
  digestFrequency: "weekly",
  resourceDropAlerts: true,
  quietMode: false,
  maxWeeklyLifecycleEmails: 2,
  unsubscribedAt: null,
};

export interface BriefClarificationRecord {
  id: string;
  prompt: string;
  missingFields: string[];
  requestedBy: string;
  requestedByName: string;
  requestedAt: string;
  response?: string;
  respondedBy?: string;
  respondedByName?: string;
  respondedAt?: string;
  status: 'open' | 'answered' | 'resolved';
}

export interface BriefReadinessSummary {
  status: 'complete' | 'missing_required' | 'clarification_requested';
  missingFields: string[];
  optionalRecommendations: string[];
  confirmedAt?: string;
}

export interface ProductionCollaboratorRecord {
  userId?: string;
  name: string;
  role?: string;
}

export interface AssignmentHistoryRecord {
  id: string;
  studio: string;
  producer?: string;
  adminId?: string;
  collaborators?: ProductionCollaboratorRecord[];
  assignedBy: string;
  assignedByName: string;
  assignedAt: string;
  reason?: string;
}

export interface ProductionLifecycleEventRecord {
  id: string;
  action: string;
  fromStatus?: string;
  toStatus?: string;
  actorId: string;
  actorName: string;
  actorRole: string;
  visibility: 'client' | 'internal';
  note?: string;
  metadata?: Record<string, any>;
  createdAt: string;
}

export interface InternalQcCheckItem {
  id: string;
  label: string;
  type: 'technical' | 'creative';
  passed: boolean;
  note?: string;
}

export interface InternalQcReviewRecord {
  id: string;
  jobId: string;
  deliverableId?: string;
  versionNumber?: number;
  reviewerId: string;
  reviewerName: string;
  reviewerRole: string;
  verdict: 'passed' | 'changes_needed';
  technicalChecks: InternalQcCheckItem[];
  creativeNotes?: string;
  blockingIssues?: string[];
  createdAt: string;
}

export interface ProductionDeliveryState {
  status: 'idle' | 'ready' | 'failed' | 'delivered';
  attemptCount: number;
  lastAttemptAt?: string;
  lastError?: string;
  lastErrorCode?: string;
  idempotencyKey?: string;
}

export interface CreativeRequestRecord {
  id: string;
  workspaceId: string;
  userId: string;
  serviceId: string;
  serviceName: string;
  budget: number;
  currency: string;
  deadline: string;
  briefDetails: string;
  originalBriefDetails?: string;
  briefReadiness?: BriefReadinessSummary;
  clarifications?: BriefClarificationRecord[];
  status: 'pending' | 'quoted' | 'in-production' | 'review' | 'revision' | 'completed' | 'cancelled';
  createdAt: string;
  // ---- Phase 1 foundation (workspace-scoped creative requests) ----
  projectId?: string;
  releaseId?: string;
  releaseAssetKey?: string;
  sourceAudioAssetId?: string;
  requesterId?: string;
  requestType?: string;
  title?: string;
  description?: string;
  instructions?: string;
  references?: string[];
  assetIds?: string[];
  priority?: 'low' | 'medium' | 'high' | 'urgent';
  membershipEntitlement?: string;
  lifecycleStatus?: string;
  assignedStudio?: 'artwork' | 'content' | 'motion' | 'lyrics' | 'epk' | 'document' | 'brand_asset' | 'template_engine' | 'export_engine';
  assignedAdminId?: string;
  assignedProducer?: string;
  collaborators?: ProductionCollaboratorRecord[];
  blockedReason?: string;
  productionStage?: string;
  internalNotes?: string;
  clientVisibleNotes?: string;
  revisionCount?: number;
  approvals?: { by: string; at: string; note?: string }[];
  deliverableIds?: string[];
  idempotencyKey?: string;
  version?: number;
  updatedAt?: string;
  // ---- Phase 3 — internal production (private to admin surfaces) ----
  revisions?: CreativeRequestRevisionRecord[];
  deliveries?: CreativeRequestDeliveryRecord[];
}

/** One revision request against a creative request. */
export interface CreativeRequestRevisionRecord {
  id: string;
  requestId: string;
  revisionNumber: number;
  reason: string;
  instructions: string;
  previousDeliverableId?: string;
  newDeliverableId?: string;
  status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'REJECTED';
  requestedBy: 'customer' | 'admin';
  requestedByUserId?: string;
  requestedByName?: string;
  feedbackNotes?: string;
  referenceUrl?: string;
  createdAt: string;
  resolvedAt?: string;
}

/** One delivery dispatch — produces real assets in the customer's project/library. */
export interface CreativeRequestDeliveryRecord {
  id: string;
  requestId: string;
  assetIds: string[];
  note?: string;
  deliveredBy: string;
  deliveredByName: string;
  createdAt: string;
}

// ==========================================
// PRODUCTION JOB ENGINE RECORDS (Lifecycle: Submission -> Delivery)
// Generic production model supporting every Studio Service
// ==========================================

export type ProductionJobStatus =
  | 'SUBMITTED'
  | 'AWAITING_CLARIFICATION'
  | 'TRIAGED'
  | 'ASSIGNED'
  | 'IN_PRODUCTION'
  | 'BLOCKED'
  | 'INTERNAL_REVIEW'
  | 'CLIENT_REVIEW'
  | 'REVISION_REQUESTED'
  | 'APPROVED'
  | 'DELIVERED'
  | 'CANCELLED';

export interface DeliverableCommentRecord {
  id: string;
  authorId: string;
  authorName: string;
  authorRole: 'client' | 'producer' | 'admin';
  content: string;
  createdAt: string;
}

export type DeliverableArtifactOrigin =
  | 'ai_generated_draft'
  | 'human_refined_draft'
  | 'deterministic_render';

export type DeliverableProvenanceStage =
  | 'ai_generated_draft'
  | 'human_refined_draft'
  | 'internal_qc_approved'
  | 'admin_approved'
  | 'client_approved'
  | 'final_delivery';

export type BrainExecutionStage =
  | 'context_resolution'
  | 'creative_brief'
  | 'planning'
  | 'execution_routing'
  | 'asset_execution'
  | 'internal_qc'
  | 'review_ready'
  | 'delivered';

export type BrainExecutionMode =
  | 'ai_image_or_copy'
  | 'deterministic_render'
  | 'human_production';

export interface BrainExecutionStageLog {
  stage: BrainExecutionStage;
  status: 'completed' | 'failed' | 'skipped';
  summary: string;
  at: string;
}

export interface BrainExecutionRunRecord {
  id: string;
  workspaceId: string;
  userId: string;
  identity: 'artist' | 'brand';
  jobId?: string;
  serviceId: string;
  title: string;
  prompt?: string;
  executionMode: BrainExecutionMode;
  currentStage: BrainExecutionStage;
  status: 'queued' | 'running' | 'completed' | 'failed' | 'cancelled';
  attemptCount: number;
  idempotencyKey?: string;
  failedStage?: BrainExecutionStage;
  errorMessage?: string;
  cancelledAt?: string;
  cancelledBy?: string;
  startedAt?: string;
  completedAt?: string;
  stageLogs: BrainExecutionStageLog[];
  failureHistory?: Array<{ attempt: number; stage: BrainExecutionStage; error: string; at: string }>;
  uniquenessCheck?: {
    passed: boolean;
    antiRepetitionRisk: 'low' | 'moderate' | 'high';
    collisionCount: number;
    explanations: string[];
  };
  costMetrics?: {
    estimatedInputTokens: number;
    estimatedOutputTokens: number;
    estimatedCostUsd: number;
    geminiCallsCount: number;
    modelUsed: string;
  };
  outputArtifact?: {
    brief: string;
    contextDigest: string;
    compositionFamilyId: string;
    compositionFamilyName: string;
    aspectRatio: string;
    executionMode: BrainExecutionMode;
    aiDraftCopy?: string;
    checklist: string[];
  };
  createdAt: string;
  updatedAt: string;
}

export interface ProductionDeliverableVersionRecord {
  id: string;
  deliverableId: string;
  jobId: string;
  versionNumber: number;
  title: string;
  previewUrl: string;
  fileUrl: string;
  fileSize?: string;
  fileSizeBytes?: number;
  fileType?: string;
  checksum?: string;
  specsVerified?: boolean;
  validationSummary?: string;
  notes?: string;
  uploadedBy: string;
  uploadedAt: string;
  status: 'internal' | 'internal_review' | 'client_review' | 'revision_requested' | 'approved' | 'delivered';
  artifactOrigin?: DeliverableArtifactOrigin;
  provenanceStage?: DeliverableProvenanceStage;
  executionRunId?: string;
  qcApprovedAt?: string;
  qcApprovedBy?: string;
  qcApprovedByName?: string;
  adminApprovedAt?: string;
  adminApprovedBy?: string;
  adminApprovedByName?: string;
  clientApprovedAt?: string;
  clientApprovedBy?: string;
  clientApprovedByName?: string;
  finalDeliveredAt?: string;
  immutableSnapshotHash?: string;
  comments?: DeliverableCommentRecord[];
}

export interface ProductionDeliverableRecord {
  id: string;
  jobId: string;
  title: string;
  category: string;
  format: string;
  specs: string;
  downloadAllowed: boolean;
  status: 'pending' | 'in_production' | 'internal_review' | 'client_review' | 'revision_requested' | 'approved' | 'delivered';
  currentVersionNumber: number;
  versions: ProductionDeliverableVersionRecord[];
}

export interface ProductionRevisionRecord {
  id: string;
  jobId: string;
  deliverableId?: string;
  deliverableTitle?: string;
  versionNumber?: number;
  reason: string;
  requestedChanges: string;
  referenceUrl?: string;
  requestedBy: string;
  requesterId: string;
  status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED';
  createdAt: string;
  resolvedAt?: string;
}

export interface ProductionApprovalRecord {
  id: string;
  jobId: string;
  deliverableId?: string;
  versionNumber?: number;
  approvedBy: string;
  approvedByName: string;
  note?: string;
  superseded?: boolean;
  supersededAt?: string;
  supersededByVersionNumber?: number;
  createdAt: string;
}

export interface ProductionFinalDeliveryRecord {
  deliveredAt: string;
  deliveredBy: string;
  deliveredByName: string;
  note?: string;
  createdAssetIds: string[];
}

export interface ProductionJobRecord {
  id: string;
  requestId: string;
  workspaceId: string;
  userId: string;
  customerName: string;
  customerEmail?: string;
  identity: 'artist' | 'brand';
  projectId?: string;
  releaseId?: string;
  releaseAssetKey?: string;
  sourceAudioAssetId?: string;
  projectTitle?: string;
  serviceId: string;
  serviceName: string;
  deliverables: ProductionDeliverableRecord[];
  assignedStudio: string;
  assignedProducer?: string;
  assignedAdminId?: string;
  collaborators?: ProductionCollaboratorRecord[];
  assignmentHistory?: AssignmentHistoryRecord[];
  priority: 'low' | 'medium' | 'high' | 'urgent';
  dueDate: string;
  status: ProductionJobStatus;
  version?: number;
  originalBriefDetails?: string;
  briefReadiness?: BriefReadinessSummary;
  clarifications?: BriefClarificationRecord[];
  blockedReason?: string;
  blockedAt?: string;
  blockedBy?: string;
  qcReviews?: InternalQcReviewRecord[];
  history?: ProductionLifecycleEventRecord[];
  deliveryState?: ProductionDeliveryState;
  internalNotes?: string;
  clientVisibleNotes?: string;
  revisions: ProductionRevisionRecord[];
  approvals: ProductionApprovalRecord[];
  finalDelivery?: ProductionFinalDeliveryRecord;
  executionRunId?: string;
  orchestrationSummary?: {
    executionMode: BrainExecutionMode;
    routeRationale: string;
    recommendedStudio: string;
    briefSummary: string;
    recommendedCompositionId: string;
    recommendedCompositionName: string;
    antiRepetitionRisk: 'low' | 'moderate' | 'high';
    uniquenessScore: number;
    generatedAt: string;
  };
  adminApproval?: {
    approvedAt: string;
    approvedBy: string;
    approvedByName: string;
    note?: string;
  };
  creativeDirection?: {
    compositionFamilyId: string;
    compositionFamilyName: string;
    aspectRatio?: string;
    rationale?: string;
    motifTags?: string[];
    typographyTreatment?: string;
    colorDirection?: string;
    selectedAt?: string;
    selectedBy?: string;
  };
  intelligenceSnapshot?: {
    retrievedMemoryIds?: string[];
    antiRepetitionRisk?: 'low' | 'moderate' | 'high';
    qualityRubricVerdict?: string;
    humanOverride?: {
      decision: 'approved_by_human' | 'revision_directed_by_human' | 'override_warnings';
      decidedBy: string;
      decidedByName: string;
      decidedByRole: string;
      decidedAt: string;
      rationale: string;
      overriddenCheckIds?: string[];
    };
  };
  createdAt: string;
  updatedAt: string;
}

// ==========================================
// PHASE 3 — ADMIN CONFIGURABLE PRODUCTION + PLANS
// ==========================================

export interface ProductionPlanConfigRecord {
  plan: string;
  label: string;
  blurb: string;
  storageMB: number;
  generations: number;
  exports: number;
  productionRequests: number;
  revisions: number;
  capabilities: string[];
}

export interface ProductionStudioConfigRecord {
  studio: string;
  label: string;
  description: string;
  categories: string[];
}

export interface ProductionConfigRecord {
  studios: ProductionStudioConfigRecord[];
  priorities: string[];
  requestCategories: string[];
  assetDefinitionHints: { category: string; count: number }[];
  revisionLimits: { plan: string; limit: number }[];
  autoApproveSelfServeCampaigns?: boolean;
}

export const DEFAULT_PRODUCTION_PLAN_CONFIGS: ProductionPlanConfigRecord[] = [
  { plan: "artist_free", label: "Artist Starter (Legacy)", blurb: "Historical free workspace tier preserved for existing records.", storageMB: 2048, generations: 20, exports: 20, productionRequests: 3, revisions: 2, capabilities: ["basic_workspace", "project_creation", "asset_library", "basic_creative_tools"] },
  { plan: "artist_pro", label: "Artist Pro", blurb: "Full Artist OS for active independent artists releasing and growing consistently.", storageMB: 51200, generations: 1000, exports: 1000, productionRequests: 10, revisions: 5, capabilities: ["basic_workspace", "project_creation", "asset_library", "basic_creative_tools", "release_builder", "advanced_templates", "motion_tools", "epk_tools", "bulk_export", "secure_sharing", "premium_templates", "advanced_storage"] },
  { plan: "artist_premier", label: "Artist Premier", blurb: "Higher-capacity Artist OS with expanded Content Studio allowances, priority intake, and team controls.", storageMB: 153600, generations: 3000, exports: 3000, productionRequests: 30, revisions: 8, capabilities: ["basic_workspace", "project_creation", "asset_library", "basic_creative_tools", "release_builder", "advanced_templates", "motion_tools", "epk_tools", "bulk_export", "secure_sharing", "premium_templates", "advanced_storage", "expanded_capacity", "premier_studio_collections", "team_collaboration"] },
  { plan: "brand_free", label: "Brand Free", blurb: "Retired legacy brand workspace record.", storageMB: 2048, generations: 20, exports: 20, productionRequests: 3, revisions: 2, capabilities: ["basic_workspace", "project_creation", "asset_library", "basic_creative_tools"] },
  { plan: "brand_pro", label: "Brand Pro", blurb: "Retired legacy brand workspace record.", storageMB: 51200, generations: 1000, exports: 1000, productionRequests: 100, revisions: 5, capabilities: ["basic_workspace", "project_creation", "asset_library", "basic_creative_tools", "advanced_templates", "advanced_documents", "bulk_export", "secure_sharing", "team_collaboration", "premium_templates", "advanced_storage"] },
  { plan: "team", label: "Team (soon)", blurb: "Shared seats + review flows.", storageMB: 204800, generations: 5000, exports: 5000, productionRequests: 500, revisions: 8, capabilities: [] },
  { plan: "agency", label: "Agency (soon)", blurb: "Multi-client production.", storageMB: 512000, generations: 20000, exports: 20000, productionRequests: 2000, revisions: 10, capabilities: [] },
  { plan: "label", label: "Label (soon)", blurb: "Roster-wide creative ops.", storageMB: 512000, generations: 20000, exports: 20000, productionRequests: 2000, revisions: 10, capabilities: [] },
  { plan: "enterprise", label: "Enterprise (soon)", blurb: "SSO, audit, dedicated capacity.", storageMB: 2097152, generations: 100000, exports: 100000, productionRequests: 10000, revisions: 15, capabilities: [] },
];

export const DEFAULT_PRODUCTION_CONFIG: ProductionConfigRecord = {
  studios: [
    { studio: "artwork", label: "Artwork Studio", description: "Covers, artwork systems, visual identity.", categories: ["artwork", "cover", "album art"] },
    { studio: "content", label: "Content Studio", description: "Social packages, posts, captions, short-form.", categories: ["social", "content", "package"] },
    { studio: "motion", label: "Motion Studio", description: "Visualizers, animation, video edits.", categories: ["motion", "visualizer", "video", "animation"] },
    { studio: "lyrics", label: "Lyrics Studio", description: "Lyric videos, lyric sheets.", categories: ["lyrics"] },
    { studio: "epk", label: "EPK Studio", description: "Press kits, EPK dossiers.", categories: ["epk", "press kit"] },
    { studio: "document", label: "Document Studio", description: "Contracts, proposals, invoices, NDAs.", categories: ["document", "contract", "proposal", "invoice", "nda", "agreement"] },
    { studio: "brand_asset", label: "Brand Asset Studio", description: "Logos, brand systems, guidelines.", categories: ["brand", "logo", "brand asset"] },
    { studio: "template_engine", label: "Template Engine", description: "Template-driven asset generation.", categories: ["template"] },
    { studio: "export_engine", label: "Export Engine", description: "Bulk export and delivery packaging.", categories: ["export", "bulk export"] },
  ],
  priorities: ["low", "medium", "high", "urgent"],
  requestCategories: ["artwork", "social package", "visualizer", "EPK", "release package", "presentation", "brand asset", "business document", "custom creative work"],
  assetDefinitionHints: [
    { category: "SOCIAL", count: 34 }, { category: "STREAMING", count: 14 }, { category: "MOTION", count: 12 },
    { category: "PRINT", count: 10 }, { category: "PRESS", count: 9 }, { category: "MERCH", count: 8 },
    { category: "DIGITAL", count: 8 }, { category: "COPY", count: 10 },
  ],
  revisionLimits: [
    { plan: "artist_free", limit: 2 }, { plan: "artist_pro", limit: 5 },
    { plan: "brand_free", limit: 2 }, { plan: "brand_pro", limit: 5 },
    { plan: "team", limit: 8 }, { plan: "agency", limit: 10 }, { plan: "label", limit: 10 }, { plan: "enterprise", limit: 15 },
  ],
};

// ==========================================
// PHASE 7: KEEDOHUB STUDIO (CREATIVE SERVICES OS)
// ==========================================

export type StudioServiceCategory = 
  | 'brand_identity'
  | 'cover_design'
  | 'web_ui_ux'
  | 'social_media'
  | 'print_design'
  | 'motion_animation'
  | 'artist_promotion'
  | 'digital_marketing'
  | 'content_creation'
  | 'custom_creative';

export type StudioRequestStatus = 
  | 'REQUEST'
  | 'BRIEF'
  | 'REVIEW'
  | 'QUOTE_PENDING'
  | 'QUOTE_SENT'
  | 'CLIENT_APPROVED'
  | 'PROJECT_ACTIVE'
  | 'IN_PRODUCTION'
  | 'DELIVERABLE_REVIEW'
  | 'REVISION_REQUESTED'
  | 'APPROVED'
  | 'DELIVERED'
  | 'COMPLETED'
  | 'DECLINED'
  | 'CANCELLED';

export type StudioQuoteStatus = 
  | 'DRAFT'
  | 'SENT'
  | 'VIEWED'
  | 'APPROVED'
  | 'DECLINED'
  | 'EXPIRED';

export type StudioProjectStatus = 
  | 'PLANNING'
  | 'PRODUCTION'
  | 'REVIEW'
  | 'REVISION'
  | 'APPROVAL'
  | 'DELIVERY'
  | 'COMPLETED';

export type StudioDeliverableStatus = 
  | 'in_progress'
  | 'ready_for_review'
  | 'revision_requested'
  | 'approved'
  | 'delivered';

export type StudioRevisionStatus = 
  | 'OPEN'
  | 'IN_PROGRESS'
  | 'READY_FOR_REVIEW'
  | 'ACCEPTED';

export interface StudioBriefRecord {
  serviceCategory: StudioServiceCategory;
  title: string;
  artistOrBrandName?: string;
  releaseTitle?: string;
  genreOrIndustry?: string;
  concept?: string;
  visualDirection?: string;
  references?: string[];
  dimensions?: string;
  targetAudience?: string;
  positioning?: string;
  personalityTraits?: string[];
  identityAssetsRequired?: string[];
  durationSeconds?: number;
  motionFormat?: string;
  aspectRatio?: string;
  scriptOrHook?: string;
  requiredDeliverables?: string[];
  deadline?: string;
  targetBudget?: number;
  currency?: 'USD' | 'NGN';
  additionalNotes?: string;
  aiAssisted?: boolean;
  aiSuggestedQuestions?: string[];
  aiClarifications?: string[];
  missingElementsDetected?: string[];
}

export interface StudioRequestRecord {
  id: string;
  workspaceId: string;
  userId: string;
  serviceId: StudioServiceCategory;
  serviceName: string;
  title: string;
  origin: 'direct' | 'artist_release' | 'brand_campaign' | 'brain_assisted';
  releaseId?: string;
  releaseTitle?: string;
  campaignId?: string;
  campaignTitle?: string;
  brief: StudioBriefRecord;
  status: StudioRequestStatus;
  quoteId?: string;
  projectId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface StudioQuoteRecord {
  id: string;
  workspaceId: string;
  requestId: string;
  projectId?: string;
  serviceName: string;
  scopeSummary: string;
  deliverables: string[];
  price: number;
  currency: 'USD' | 'NGN';
  timeline: string;
  revisionAllowance: number;
  notes: string;
  expirationDate: string;
  status: StudioQuoteStatus;
  approvedAt?: string;
  approvedBy?: string;
  declinedAt?: string;
  declinedReason?: string;
  clarificationNotes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface StudioDeliverableRecord {
  id: string;
  projectId: string;
  workspaceId: string;
  name: string;
  description: string;
  format: string;
  version: string;
  status: StudioDeliverableStatus;
  assetId?: string;
  assetUrl?: string;
  previewUrl?: string;
  fileSize?: number;
  dueDate: string;
  approvalStatus: 'pending' | 'approved' | 'rejected' | 'changes_requested' | 'in_review';
  approvedAt?: string;
  deliveredAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface StudioRevisionRecord {
  id: string;
  projectId: string;
  deliverableId: string;
  deliverableName?: string;
  workspaceId: string;
  userId: string;
  version: string;
  reason: string;
  requestedChanges: string;
  status: StudioRevisionStatus;
  createdAt: string;
  resolvedAt?: string;
}

export interface StudioMessageRecord {
  id: string;
  workspaceId: string;
  projectId?: string;
  requestId?: string;
  senderId: string;
  senderName: string;
  senderRole: 'client' | 'producer' | 'lead_designer' | 'studio_admin';
  content: string;
  attachments?: { id: string; name: string; url: string; category?: string }[];
  createdAt: string;
}

export interface StudioProjectRecord {
  id: string;
  workspaceId: string;
  requestId: string;
  quoteId: string;
  releaseId?: string;
  campaignId?: string;
  title: string;
  serviceCategory: StudioServiceCategory;
  status: StudioProjectStatus;
  budget: number;
  currency: 'USD' | 'NGN';
  deadline: string;
  brief: StudioBriefRecord;
  milestones: { id: string; title: string; targetDate: string; completed: boolean }[];
  leadProducer: { name: string; role: string; avatarUrl: string };
  createdAt: string;
  updatedAt: string;
}

// ==========================================
// PHASE 11: ANALYTICS & GROWTH INTELLIGENCE RECORDS
// ==========================================

export type PerformanceMetricSource = 'manual' | 'imported' | 'api' | 'calculated';

export interface PerformanceMetricsData {
  views?: number | null;
  reach?: number | null;
  impressions?: number | null;
  engagement?: number | null;
  likes?: number | null;
  comments?: number | null;
  shares?: number | null;
  saves?: number | null;
  clicks?: number | null;
  conversions?: number | null;
  streams?: number | null;
  downloads?: number | null;
  revenue?: number | null;
  spend?: number | null;
}

export interface PerformanceMetricRecord {
  id: string;
  workspaceId: string;
  entityType: 'content' | 'release' | 'campaign' | 'project' | 'product' | 'studio' | 'platform';
  entityId: string;
  projectId?: string;
  entityTitle: string;
  platform: ContentPlatform;
  format?: string;
  metricDate: string;
  source: PerformanceMetricSource;
  isVerified: boolean;
  metrics: PerformanceMetricsData;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export type GrowthInsightConfidence = 'high' | 'medium' | 'experimental';
export type GrowthInsightStatus = 'active' | 'applied' | 'saved_to_memory' | 'dismissed';
export type GrowthInsightCategory = 
  | 'content_format' 
  | 'platform_momentum' 
  | 'campaign_roi' 
  | 'release_velocity' 
  | 'audience_behavior' 
  | 'growth_opportunity';

export interface GrowthInsightRecord {
  id: string;
  workspaceId: string;
  title: string;
  explanation: string;
  evidence: string;
  relatedEntity: {
    type: 'content' | 'campaign' | 'release' | 'platform' | 'pillar' | 'format' | 'product' | 'workspace';
    id?: string;
    name: string;
  };
  confidence: GrowthInsightConfidence;
  category: GrowthInsightCategory;
  status: GrowthInsightStatus;
  recommendedAction: {
    label: string;
    actionType: 'navigate_tab' | 'create_content' | 'adjust_campaign' | 'save_memory' | 'ask_brain';
    targetTab?: string;
    payload?: Record<string, any>;
  };
  savedMemoryId?: string;
  generatedAt: string;
}

export type WorkspaceGoalCategory = 'release' | 'campaign' | 'content' | 'engagement' | 'conversion' | 'audience' | 'creative' | 'identity' | 'opportunities' | 'live' | 'custom';
export type WorkspaceGoalStatus = 'on_track' | 'at_risk' | 'behind' | 'achieved';

export interface WorkspaceGoalRecord {
  id: string;
  workspaceId: string;
  title: string;
  category: WorkspaceGoalCategory;
  targetMetric: 'views' | 'streams' | 'content_count' | 'engagement_rate' | 'conversions' | 'reach' | 'revenue' | 'milestones' | 'fans' | 'releases' | 'custom';
  targetValue: number;
  currentValue: number;
  unit: string;
  deadline?: string;
  timeframe?: string;
  targetOutcome?: string;
  objectiveArea?: string;
  releaseId?: string;
  notes?: string;
  completedAt?: string;
  entityId?: string;
  entityType?: 'release' | 'campaign' | 'platform' | 'workspace';
  status: WorkspaceGoalStatus;
  createdAt: string;
  updatedAt: string;
}

export type CreativeIdentityStatus =
  | "unassigned"
  | "draft_internal"
  | "internal_review"
  | "pending_artist_approval"
  | "approved"
  | "changes_requested"
  | "superseded";

export interface ArtistDnaCorrectionRequest {
  id: string;
  field: string;
  currentValue?: string;
  requestedValue: string;
  note?: string;
  status: "pending" | "applied" | "dismissed";
  requestedBy: string;
  requestedAt: string;
  resolvedBy?: string;
  resolvedAt?: string;
  resolutionNote?: string;
}

export interface ArtistCreativeIdentityInternal {
  internalAdminNotes?: string;
  internalRationale?: string;
  draftDirection?: Record<string, any> | null;
  updatedAt?: string;
  updatedBy?: string;
}

export interface ArtistDNARecord {
  id: string;
  workspaceId: string;
  artistIdentity: string;
  story: string;
  genre: string;
  primaryGenre?: string;
  secondaryGenres?: string[];
  soundDescription: string;
  audienceDemographics: string;
  voiceAndLanguage: string;
  visualDirection: string;
  visualIdentity?: Record<string, any> | null;
  creativeIdentityStatus?: CreativeIdentityStatus;
  proposedVisualIdentity?: Record<string, any> | null;
  creativeIdentityHistory?: Array<Record<string, any>>;
  creativeIdentityRevisionHistory?: CreativeIdentityRevisionEvent[];
  creativeIdentityInternal?: ArtistCreativeIdentityInternal | null;
  artistIdentityFeedback?: string;
  artistIdentityRespondedAt?: string;
  likenessConsentApproved?: boolean;
  likenessConsentUpdatedAt?: string;
  factualCorrectionRequests?: ArtistDnaCorrectionRequest[];
  contentPillars: string[];
  recurringThemes: string[];
  highlights?: string[];
  pressCoverage?: Array<{
    id: string;
    publication: string;
    headline: string;
    date?: string;
    quote?: string;
    url?: string;
  }>;
  goals: string;
  positioning: string;
  platforms: string[];
  preferences: Record<string, any>;
  thingsToAvoid: string[];
  personalBrandSystem?: {
    humanBeing?: {
      archetype?: string;
      coreValues?: string;
      brandMyth?: string;
      tagline?: string;
    };
    artist?: {
      manifesto?: string;
      livePromise?: string;
      brandVoice?: string;
      sonicAesthetic?: string;
    };
    citizen?: {
      missionStatement?: string;
      listenerCommunity?: string;
      brandPromise?: string;
      partnerCollabs?: string;
    };
  };
  brandBriefPendingReview?: boolean;
  brandBriefSubmittedAt?: string;
  brandBriefNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface BrandDNARecord {
  id: string;
  workspaceId: string;
  identity: string;
  positioning: string;
  businessCategory: string;
  audience: string;
  valueProposition: string;
  offers: Array<{ id: string; name: string; price: string; type?: string; description?: string }>;
  voice: string;
  visualIdentity: string;
  competitivePositioning: string;
  contentPillars: string[];
  growthGoals: string[];
  businessModel: string;
  marketingPriorities: string[];
  platforms: string[];
  preferences: Record<string, any>;
  thingsToAvoid: string[];
  publicEnabled?: boolean;
  publishContactInfo?: boolean;
  publicSlug?: string;
  createdAt: string;
  updatedAt: string;
}

export interface BusinessDocumentRecord {
  id: string;
  workspaceId: string;
  documentType: 'proposal' | 'quotation' | 'company_letter' | 'invoice' | 'receipt' | 'company_profile' | 'business_letter';
  title: string;
  status: 'draft' | 'sent' | 'accepted' | 'rejected' | 'expired';
  recipientName?: string;
  recipientCompany?: string;
  recipientEmail?: string;
  content: Record<string, any>;
  createdBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentRequestRecord {
  id: string;
  workspaceId: string;
  userId: string;
  templateId: string;
  templateName?: string;
  templateCategory?: string;
  audience?: 'artist' | 'brand' | 'shared';
  scope?: 'evergreen' | 'release_specific';
  releaseId?: string;
  releaseTitle?: string;
  designFamily?: string;
  pageFormat?: string;
  templateVersion?: number;
  status: 'not_requested' | 'requested' | 'under_review' | 'needs_information' | 'approved' | 'in_production' | 'ready' | 'rejected' | 'cancelled';
  requestDetails?: string;
  requestedFields?: Record<string, string>;
  identitySnapshot?: Record<string, any>;
  verifiedFields?: string[];
  missingIdentityFields?: string[];
  infoPrompt?: string;
  infoResponse?: string;
  adminNotes?: string;
  reviewedBy?: string;
  reviewedByName?: string;
  reviewedAt?: string;
  approvedAt?: string;
  readyAt?: string;
  generatedDocumentId?: string;
  templateSnapshot?: Record<string, any>;
  history?: Array<{
    status: string;
    actorId: string;
    actorName: string;
    note?: string;
    at: string;
  }>;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentTemplateVersionRecord {
  id: string;
  templateId: string;
  version: number;
  note: string;
  updatedBy: string;
  snapshot: Record<string, any>;
  createdAt: string;
}

export interface GeneratedDocumentRecord {
  id: string;
  requestId: string;
  workspaceId: string;
  userId: string;
  templateId: string;
  templateName: string;
  templateCategory: string;
  documentType: string;
  scope?: 'evergreen' | 'release_specific';
  releaseId?: string;
  releaseTitle?: string;
  templateVersion: number;
  templateSnapshot: Record<string, any>;
  title: string;
  designFamily: string;
  pageFormat: string;
  identitySnapshot: Record<string, any>;
  resolvedValues: Record<string, string>;
  approvedBy: string;
  approvedByName: string;
  approvedAt: string;
  downloadAllowed: boolean;
  downloadCount: number;
  lastDownloadedAt?: string;
  sourceHash?: string;
  sourceUpdatedAt?: string;
  manuallyEditedKeys?: string[];
  isSelfGenerated?: boolean;
  refreshedAt?: string;
  revisionNumber?: number;
  status: 'ready' | 'archived';
  createdAt: string;
  updatedAt: string;
}

export type SubscriptionRecord = CanonicalSubscriptionRecord;

export interface PaymentTransactionRecord {
  id: string;
  reference: string;
  providerReference?: string;
  workspaceId: string;
  userId: string;
  subscriptionId?: string;
  purchaseType?: "membership" | "release_activation";
  releaseId?: string;
  activationPackageKey?: "single" | "two_track" | "ep" | "album";
  planCode: CanonicalPlanCode;
  billingInterval: BillingInterval;
  provider: PaymentProviderId;
  amount: number;
  currency: BillingCurrency;
  status: "pending" | "succeeded" | "failed" | "abandoned" | "refunded" | "disputed";
  paymentMode?: "live" | "test";
  isTestTransaction?: boolean;
  entitlementDisposition?: "pending" | "granted" | "test_isolated" | "withheld" | "revoked";
  entitlementNote?: string;
  failureReason?: string;
  verifiedAt?: string;
  webhookEventId?: string;
  metadata?: Record<string, any>;
  createdAt: string;
  updatedAt: string;
}

export interface BillingWebhookEventRecord {
  id: string;
  provider: PaymentProviderId;
  eventId: string;
  eventType: string;
  reference?: string;
  paymentMode?: "live" | "test";
  domain?: string;
  signatureVerified: boolean;
  processingStatus: "processed" | "ignored_duplicate" | "rejected" | "failed";
  rejectionReason?: string;
  rawSummary: string;
  receivedAt: string;
  processedAt?: string;
}

export interface BillingAuditLogRecord {
  id: string;
  workspaceId: string;
  subscriptionId?: string;
  actorUserId: string;
  actorEmail: string;
  actorRole: string;
  action: string;
  previousPlan?: string;
  newPlan?: string;
  previousStatus?: string;
  newStatus?: string;
  reason: string;
  metadata?: Record<string, any>;
  createdAt: string;
}

export interface EmailVerificationRecord {
  id: string;
  userId: string;
  email: string;
  tokenHash: string;
  status: "pending" | "verified" | "expired";
  expiresAt: string;
  verifiedAt?: string;
  createdAt: string;
}

export interface PasswordResetRecord {
  id: string;
  userId: string;
  email: string;
  tokenHash: string;
  status: "pending" | "used" | "expired";
  expiresAt: string;
  usedAt?: string;
  createdAt: string;
}

export interface ArtistArtworkProjectRecord {
  id: string;
  workspaceId: string;
  releaseId?: string;
  title: string;
  visualDirectionId: string;
  aspectRatio: "1:1" | "4:5" | "16:9" | "9:16";
  status:
    | "brief"
    | "direction"
    | "generating"
    | "concept_review"
    | "refinement"
    | "approved"
    | "exported"
    | "archived";
  brief: {
    artworkPurpose?: "cover_artwork" | "artist_visual" | "promotional_artwork";
    projectTitle: string;
    artistName: string;
    genre: string;
    mood: string;
    concept: string;
    characterSubject?: string;
    environmentMood?: string;
    colorFocus?: string;
    colorPaletteId?: string;
    symbolism?: string;
    customStyleNotes?: string;
    avoidList: string[];
    allowLikenessReference: boolean;
  };
  typography: {
    enabled: boolean;
    cleanTextFree: boolean;
    artistName: string;
    releaseTitle: string;
    subtitle?: string;
    explicitAdvisory: boolean;
    position: "top" | "center" | "bottom" | "split_top_bottom";
    alignment: "left" | "center" | "right";
    fontStyle: "editorial_bold" | "comic_display" | "classic_serif" | "mono_street";
    titleSizeScale: number;
    artistSizeScale: number;
    textColor: string;
    accentColor: string;
    contrastMode: "scrim_dark" | "scrim_light" | "solid_strip" | "shadow_only";
    uppercase: boolean;
  };
  references: Array<{
    id: string;
    fileName: string;
    mimeType: string;
    width: number;
    height: number;
    sizeBytes: number;
    sha256: string;
    storageKey: string;
    purpose: "style" | "likeness" | "composition" | "palette";
    likenessConsentGranted: boolean;
    consentTimestamp?: string;
    uploadedAt: string;
  }>;
  revisions: Array<{
    id: string;
    versionNumber: number;
    parentRevisionId?: string;
    directionId: string;
    directionName: string;
    structuredSpecSummary: {
      artistContextSummary: string;
      releaseContextSummary: string;
      briefSummary: string;
      styleSummary: string;
      compositionSummary: string;
      negativeConstraints: string;
      revisionDeltaSummary?: string;
    };
    rawProviderPrompt?: string;
    providerId: string;
    model: string;
    generationMode: "initial" | "reference_guided" | "full_regeneration" | "edit";
    referenceIdsUsed: string[];
    storageKey: string;
    mimeType: string;
    format: string;
    width: number;
    height: number;
    sizeBytes: number;
    sha256: string;
    revisionNotes?: string;
    adjustments?: {
      paletteShift?: string;
      sceneChange?: string;
      characterChange?: string;
      compositionChange?: string;
      lightingChange?: string;
      addRemoveElements?: string;
    };
    moderationStatus: "clear" | "flagged" | "approved";
    moderationNote?: string;
    createdAt: string;
    createdBy: string;
  }>;
  activeRevisionId?: string;
  approvedRevisionId?: string;
  generationJob: {
    status: "idle" | "queued" | "generating" | "succeeded" | "failed" | "cancelled";
    requestId?: string;
    startedAt?: string;
    finishedAt?: string;
    errorMessage?: string;
    errorCode?: string;
    providerId?: string;
    model?: string;
    cancelRequested?: boolean;
  };
  savedAssetIds: string[];
  releaseCoverAppliedAt?: string;
  exportHistory: Array<{
    id: string;
    revisionId: string;
    format: "png" | "jpeg";
    targetResolution: "native" | "3000x3000";
    textFree: boolean;
    typographyIncluded: boolean;
    width: number;
    height: number;
    nativeWidth: number;
    nativeHeight: number;
    upscaled: boolean;
    sizeBytes: number;
    sha256: string;
    createdAt: string;
    createdBy: string;
  }>;
  createdBy: string;
  updatedBy: string;
  createdAt: string;
  updatedAt: string;
}

export type ArtistArtworkReferenceRecord = ArtistArtworkProjectRecord["references"][number];
export type ArtistArtworkRevisionRecord = ArtistArtworkProjectRecord["revisions"][number];

export interface ArtistArtworkUsageLogRecord {
  id: string;
  workspaceId: string;
  userId: string;
  projectId?: string;
  revisionId?: string;
  kind: "generation" | "export" | "library_save" | "failure";
  providerId?: string;
  model?: string;
  count: number;
  estimatedCostUsd?: number;
  errorCode?: string;
  errorMessage?: string;
  createdAt: string;
}

export interface GrowthRecommendationStateRecord {
  id: string;
  workspaceId: string;
  recommendationId: string;
  status: "active" | "snoozed" | "completed" | "dismissed";
  snoozedUntil?: string;
  conditionSignature?: string;
  completedAt?: string;
  dismissedAt?: string;
  reopenedAt?: string;
  updatedBy?: string;
  updatedAt: string;
}

export interface ArtistFanRecord {
  id: string;
  workspaceId: string;
  email: string;
  name?: string;
  phone?: string;
  city?: string;
  country?: string;
  tags: string[];
  consentMarketing: boolean;
  consentSms: boolean;
  consentTextVersion: string;
  consentTimestamp: string;
  status: "subscribed" | "unsubscribed";
  unsubscribeToken: string;
  unsubscribedAt?: string;
  sourcePage: "artist_profile" | "release_page" | "manual_import" | "workspace_entry";
  sourceSlug?: string;
  releaseId?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  utmContent?: string;
  referrer?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ArtistFollowRecord {
  id: string;
  artistWorkspaceId: string;
  artistSlug: string;
  followerUserId?: string;
  followerVisitorKey?: string;
  createdAt: string;
}

export interface DiscoveryPlaylistTrackItem {
  id: string;
  title: string;
  artistName: string;
  releaseId?: string;
  releaseSlug?: string;
  coverUrl?: string;
  streamUrl?: string;
  durationLabel?: string;
  addedByUserId?: string;
  addedAt: string;
}

export interface DiscoveryPlaylistRecord {
  id: string;
  workspaceId: string;
  curatorId?: string;
  curatorName?: string;
  title: string;
  slug: string;
  description: string;
  moodTags: string[];
  genres: string[];
  coverUrl?: string;
  visibility: "private" | "public";
  playlistKind: "artist_curated" | "curator_editorial" | "keedohub_editorial";
  sourceType?: "keedohub_editorial" | "curator_verified" | "artist_curated" | "provider_discovered" | "sponsored_disclosed";
  externalPlaylistId?: string;
  externalProvider?: ConnectedMusicProviderId;
  acceptingSubmissions?: boolean;
  featured?: boolean;
  sponsored?: boolean;
  sponsorLabel?: string;
  verificationStatus?: "unverified" | "verified" | "pending_review" | "inactive" | "flagged" | "archived";
  lastCheckedAt?: string;
  submissionRequirements?: string;
  officialDestinationUrl?: string;
  status: "active" | "hidden" | "archived";
  tracks: DiscoveryPlaylistTrackItem[];
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface CuratorProfileRecord {
  id: string;
  workspaceId?: string;
  userId: string;
  displayName: string;
  bio: string;
  genres: string[];
  location?: string;
  websiteUrl?: string;
  socialUrl?: string;
  officialSubmissionUrl?: string;
  contactRequirement?: string;
  submissionGuidelines?: string;
  verificationStatus: "pending" | "pending_review" | "unverified" | "verified" | "inactive" | "flagged" | "suspended";
  verificationNotes?: string;
  lastCheckedAt?: string;
  lastCheckedBy?: string;
  featured?: boolean;
  verifiedBy?: string;
  verifiedAt?: string;
  acceptingSubmissions: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PlaylistSubmissionRecord {
  id: string;
  artistWorkspaceId: string;
  artistName: string;
  releaseId: string;
  releaseTitle: string;
  trackTitle: string;
  trackStreamUrl?: string;
  genre: string;
  moodTags: string[];
  pitchNote: string;
  playlistId: string;
  playlistTitle: string;
  curatorProfileId: string;
  curatorDisplayName: string;
  status: "pending" | "under_review" | "accepted" | "declined";
  isSponsored: boolean;
  disclosureLabel?: string;
  curatorFeedback?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export type ArtistOpportunityType =
  | "live_show"
  | "grant"
  | "commission"
  | "competition"
  | "collaboration"
  | "press"
  | "sync"
  | "open_call"
  | "local_event"
  | "development_program";

export interface ArtistOpportunityRecord {
  id: string;
  sourceRadarId?: string;
  title: string;
  organizer: string;
  sourceName?: string;
  opportunityType: ArtistOpportunityType;
  summary: string;
  eligibilityNotes?: string;
  genres: string[];
  location?: string;
  deadline?: string;
  applicationUrl?: string;
  actionLabel?: string;
  verificationStatus: "unverified" | "verified" | "pending_review" | "inactive" | "flagged" | "archived";
  verifiedBy?: string;
  verifiedAt?: string;
  lastCheckedAt?: string;
  lastCheckedBy?: string;
  expiryStatus?: "active" | "closing_soon" | "expired";
  status: "draft" | "published" | "archived";
  readinessRequirements: string[];
  tags: string[];
  createdBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ArtistOpportunityApplicationRecord {
  id: string;
  workspaceId: string;
  opportunityId: string;
  status: "saved" | "applied" | "shortlisted" | "rejected" | "archived";
  notes?: string;
  releaseId?: string;
  followUpDate?: string;
  outcomeSummary?: string;
  appliedAt?: string;
  updatedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface GrowthTrackingEventRecord {
  id: string;
  workspaceId: string;
  releaseId?: string;
  artistSlug?: string;
  eventType:
    | "artist_page_view"
    | "release_page_view"
    | "smart_link_click"
    | "fan_signup"
    | "artist_follow"
    | "playlist_view";
  channelLabel?: string;
  targetUrl?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  utmContent?: string;
  referrer?: string;
  visitorKey?: string;
  entrySource: "measured";
  createdAt: string;
}

export interface ModerationReportRecord {
  id: string;
  reporterUserId?: string;
  reporterEmail?: string;
  targetType: "opportunity" | "playlist" | "curator" | "artist_page" | "submission" | "collaboration" | "collaborator";
  targetId: string;
  targetTitle?: string;
  reason: string;
  details?: string;
  status: "open" | "reviewed" | "action_taken" | "dismissed";
  resolutionNote?: string;
  resolvedBy?: string;
  resolvedAt?: string;
  createdAt: string;
}

export interface CollaborationRequestRecord {
  id: string;
  senderWorkspaceId: string;
  senderArtistName: string;
  senderArtistSlug?: string;
  recipientWorkspaceId: string;
  recipientArtistName: string;
  recipientArtistSlug?: string;
  collaborationType: string;
  projectTitle?: string;
  message: string;
  releaseId?: string;
  releaseTitle?: string;
  senderSharedContact?: string;
  recipientSharedContact?: string;
  status: "pending" | "accepted" | "declined" | "withdrawn" | "hidden_by_moderation";
  responseNote?: string;
  respondedAt?: string;
  respondedBy?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export type ConnectedMusicProviderId = "spotify" | "apple_music" | "youtube_music";

export interface ConnectedMusicConnectionRecord {
  id: string;
  workspaceId: string;
  userId: string;
  provider: ConnectedMusicProviderId;
  status: "connected" | "disconnected" | "expired" | "revoked" | "error" | "config_required";
  authMethod: "oauth2_pkce" | "musickit_jwt" | "google_oauth2";
  accountDisplayName?: string;
  accountHandle?: string;
  externalAccountId?: string;
  externalProfileUrl?: string;
  avatarUrl?: string;
  countryOrStorefront?: string;
  grantedScopes: string[];
  tierMode?: "personal" | "business";
  encryptedPayload?: string;
  tokenExpiresAt?: string;
  hasRefreshToken?: boolean;
  connectedAt?: string;
  lastVerifiedAt?: string;
  lastSyncAt?: string;
  lastErrorCode?: string;
  lastErrorMessage?: string;
  metadata?: Record<string, any>;
  createdAt: string;
  updatedAt: string;
}

export interface ConnectedMusicEventRecord {
  id: string;
  workspaceId: string;
  userId?: string;
  provider: ConnectedMusicProviderId | "system";
  action: string;
  status: "success" | "error" | "info";
  message: string;
  details?: Record<string, any>;
  createdAt: string;
}

export type MusicIdentityStatus =
  | "suggested"
  | "needs_review"
  | "artist_confirmed"
  | "admin_verified"
  | "rejected";

export interface MusicIntelligenceIdentityRecord {
  id: string;
  workspaceId: string;
  provider: ConnectedMusicProviderId;
  externalId: string;
  externalUrl: string;
  displayName: string;
  handle?: string;
  avatarUrl?: string;
  genres?: string[];
  confidenceScore: number;
  confidenceLevel: "high" | "medium" | "low";
  ambiguityFlag: boolean;
  matchBasis: string[];
  status: MusicIdentityStatus;
  mismatchReason?: string;
  matchedByUserId?: string;
  verifiedByAdminId?: string;
  lastCheckedAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface MusicIntelligenceEventRecord {
  id: string;
  workspaceId: string;
  provider: ConnectedMusicProviderId | "system";
  capability: "artist_matching" | "release_verification" | "playlist_discovery" | "epk_context" | "admin_config";
  action: string;
  status: "success" | "error" | "info" | "stale";
  message: string;
  createdAt: string;
}

export interface DatabaseSchema {
  users: UserRecord[];
  sessions: SessionRecord[];
  workspaces: WorkspaceRecord[];
  workspace_members: WorkspaceMemberRecord[];
  artist_dna: ArtistDNARecord[];
  brand_dna: BrandDNARecord[];
  brand_cores: BrandCoreRecord[];
  products: ProductServiceRecord[];
  projects: ProjectRecord[];
  folders: FolderRecord[];
  milestones: MilestoneRecord[];
  assets: AssetRecord[];
  releases: ReleaseRecord[];
  campaigns: CampaignRecord[];
  content_pillars: ContentPillarRecord[];
  content_items: ContentItemRecord[];
  business_documents: BusinessDocumentRecord[];
  document_requests: DocumentRequestRecord[];
  document_template_versions: DocumentTemplateVersionRecord[];
  generated_documents: GeneratedDocumentRecord[];
  creative_memories: CreativeMemoryRecord[];
  creative_memory_items: CreativeMemoryItemRecord[];
  memory_candidates: MemoryCandidateRecord[];
  memory_block_rules: MemoryBlockRuleRecord[];
  notifications: NotificationRecord[];
  activity_logs: ActivityLogRecord[];
  creative_requests: CreativeRequestRecord[];
  studio_requests: StudioRequestRecord[];
  studio_quotes: StudioQuoteRecord[];
  studio_projects: StudioProjectRecord[];
  studio_deliverables: StudioDeliverableRecord[];
  studio_revisions: StudioRevisionRecord[];
  studio_messages: StudioMessageRecord[];
  radar_signals: RadarSignalRecord[];
  performance_metrics: PerformanceMetricRecord[];
  growth_insights: GrowthInsightRecord[];
  workspace_goals: WorkspaceGoalRecord[];
  comments: CommentRecord[];
  approval_requests: ApprovalRequestRecord[];
  revisions: RevisionRecord[];
  admin_audit_logs: AdminAuditLogRecord[];
  feature_flags: FeatureFlagRecord[];
  support_tickets: SupportTicketRecord[];
  production_jobs: ProductionJobRecord[];
  subscriptions: SubscriptionRecord[];
  payment_transactions: PaymentTransactionRecord[];
  billing_webhook_events: BillingWebhookEventRecord[];
  billing_audit_logs: BillingAuditLogRecord[];
  email_verifications: EmailVerificationRecord[];
  password_resets: PasswordResetRecord[];
  notification_outbox: NotificationOutboxRecord[];
  brand_room_collections: BrandRoomCollection[];
  brand_room_assets: BrandRoomAsset[];
  cms_blog_posts: CmsBlogPost[];
  portfolio_case_studies: PortfolioCaseStudy[];
  brand_room_ideas: BrandRoomIdeaRecord[];
  brand_room_content_plans: BrandRoomContentPlanItem[];
  brand_room_motion_compositions: BrandRoomMotionComposition[];
  brand_creative_collections: BrandCreativeCollection[];
  brand_creative_templates: BrandCreativeTemplate[];
  brand_creative_projects: BrandCreativeProject[];
  brand_creative_usage_logs: BrandCreativeUsageLog[];
  brain_execution_runs: BrainExecutionRunRecord[];
  culture_radar_items: CultureRadarItem[];
  culture_submissions: CultureSubmission[];
  culture_challenges: CultureChallengeBrief[];
  culture_resource_drops: CultureResourceDrop[];
  native_promotions: NativePromotionCampaign[];
  native_promotion_events: NativePromotionEventRecord[];
  newsletter_subscribers: NewsletterSubscriber[];
  user_culture_preferences: UserCulturePreferences[];
  article_view_events: ArticleViewEventRecord[];
  onboarding_drafts: OnboardingDraftRecord[];
  lifecycle_states: LifecycleStateRecord[];
  lifecycle_events: LifecycleEventRecord[];
  guidance_dismissals: GuidanceDismissalRecord[];
  artist_artwork_projects: ArtistArtworkProjectRecord[];
  artist_artwork_usage_logs: ArtistArtworkUsageLogRecord[];
  growth_recommendation_states: GrowthRecommendationStateRecord[];
  artist_fans: ArtistFanRecord[];
  artist_follows: ArtistFollowRecord[];
  discovery_playlists: DiscoveryPlaylistRecord[];
  curator_profiles: CuratorProfileRecord[];
  playlist_submissions: PlaylistSubmissionRecord[];
  artist_opportunities: ArtistOpportunityRecord[];
  artist_opportunity_applications: ArtistOpportunityApplicationRecord[];
  growth_tracking_events: GrowthTrackingEventRecord[];
  moderation_reports: ModerationReportRecord[];
  connected_music_connections: ConnectedMusicConnectionRecord[];
  connected_music_events: ConnectedMusicEventRecord[];
  music_intelligence_identities: MusicIntelligenceIdentityRecord[];
  music_intelligence_events: MusicIntelligenceEventRecord[];
  distribution_submissions: DistributionSubmissionRecord[];
  distribution_events: DistributionEventRecord[];
  kh_session_episodes: KhSessionEpisodeRecord[];
  kh_session_characters: KhSessionCharacterRecord[];
  collaboration_requests: CollaborationRequestRecord[];
  marketing_campaigns: MarketingCampaignRecord[];
  marketing_kits: MarketingKitRecord[];
  marketing_content_items: MarketingContentItemRecord[];
  marketing_brand_governance: MarketingBrandGovernanceRecord[];
  marketing_templates: MarketingTemplateRecord[];
  marketing_carousels: MarketingCarouselRecord[];
  marketing_motion_assets: MarketingMotionAssetRecord[];
  marketing_publish_jobs: MarketingPublishJobRecord[];
  marketing_generated_media: MarketingGeneratedMediaRecord[];
  artist_content_studio_items: ArtistContentStudioSavedItem[];
  artist_content_requests: ArtistContentRequestRecord[];
  artist_content_plans: ArtistContentPlanRecord[];
  artist_content_items: ArtistContentItemRecord[];
  artist_content_assets: ArtistContentAssetRecord[];
  artist_content_revisions: ArtistContentRevisionRecord[];
  artist_content_approvals: ArtistContentApprovalRecord[];
  artist_content_publications: ArtistContentPublicationRecord[];
  artist_content_generation_usage: ArtistContentGenerationUsageRecord[];
  product_research_records: ProductResearchRecord[];
  product_opportunities: ProductOpportunityRecord[];
  product_roadmap_items: ProductRoadmapItemRecord[];
  character_profiles: CharacterProfileRecord[];
  character_versions: CharacterVersionRecord[];
  pending_audio_uploads: PendingAudioUploadRecord[];
  storage_delete_queue: StorageDeleteQueueRecord[];
  email_templates: EmailTemplateOverrideRecord[];
  email_template_versions: EmailTemplateVersionRecord[];
  ai_execution_events: AiExecutionTelemetryEvent[];
  artwork_reference_items: ArtworkReferenceItemRecord[];
  platform_settings: PlatformSettingsRecord;
}

export interface ArtworkReferenceItemRecord {
  id: string;
  title: string;
  category:
    | "reference_image"
    | "approved_identity_artwork"
    | "style_example"
    | "generated_concept"
    | "final_production_artwork";
  imageRef: string;
  visualFamily:
    | "character-illustration"
    | "graphic-novel"
    | "pen-and-ink"
    | "surreal-illustration"
    | "street-illustration";
  directionId: string;
  illustrationTechnique: string;
  lineworkCharacteristics: string;
  compositionCharacteristics: string;
  colorLanguage: string;
  textureAndRendering: string;
  characterTreatment: string;
  moodAndAtmosphere: string;
  suitableApplications: string[];
  tags: string[];
  approvalStatus: "pending" | "approved" | "archived";
  visibility: "admin_only" | "workspace_private" | "platform_shared";
  workspaceId: string | null;
  projectId: string | null;
  releaseId: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  approvedBy?: string | null;
  approvedAt?: string | null;
}

export interface PendingAudioUploadRecord {
  id: string;
  workspaceId: string;
  releaseId: string;
  userId: string;
  fileName: string;
  ext: ".mp3" | ".wav" | ".flac" | ".m4a" | ".aac";
  canonicalMime: string;
  formatLabel: string;
  storageKey: string;
  objectKey: string;
  declaredSizeBytes: number;
  maxAllowedBytes: number;
  trackId?: string;
  trackNumber?: number;
  trackTitle?: string;
  uploadTarget?: "master" | "track";
  status: "pending" | "completed" | "rejected" | "expired";
  assetId?: string;
  rejectionReason?: string;
  createdAt: string;
  expiresAt: string;
  completedAt?: string;
}

export interface StorageDeleteQueueRecord {
  id: string;
  kind: "private_audio" | "cover" | "campaign_media";
  storageKey: string;
  objectKey: string;
  status: "pending" | "failed";
  attempts: number;
  lastError?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DistributionSubmissionRecord {
  id: string;
  workspaceId: string;
  releaseId: string;
  providerId: string;
  idempotencyKey: string;
  payloadHash: string;
  status: 'prepared' | 'submitted' | 'processing' | 'accepted' | 'scheduled' | 'live' | 'rejected' | 'failed';
  providerSubmissionId?: string;
  attemptCount: number;
  retryable: boolean;
  lastErrorCode?: string;
  lastErrorMessage?: string;
  scheduledFor?: string;
  snapshot: Record<string, unknown>;
  snapshotSummary?: {
    title: string;
    artistName: string;
    releaseType: string;
    releaseDate: string;
    trackCount: number;
    hasCover: boolean;
    upc?: string;
    explicitContent?: string;
    primaryLanguage?: string;
    destinationTargets: string[];
  };
  preparedAt: string;
  submittedAt?: string;
  updatedAt: string;
  preparedBy?: string;
}

export interface DistributionEventRecord {
  id: string;
  workspaceId: string;
  releaseId: string;
  submissionId?: string;
  providerId?: string;
  eventType: string;
  severity: 'info' | 'warning' | 'error';
  message: string;
  actorType: 'artist' | 'admin' | 'webhook' | 'system';
  actorLabel?: string;
  externalEventId?: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

// -----------------------------------------------------------------------------
// Password hashing — scrypt KDF (salted, memory-hard).
// Legacy SHA-256 hashes with a static salt are intentionally NOT accepted.
// -----------------------------------------------------------------------------
const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const KEY_LENGTH = 64;

function scryptDerive(
  password: string,
  salt: Buffer,
  keyLength: number,
  N: number,
  r: number,
  p: number
): Buffer {
  return crypto.scryptSync(password, salt, keyLength, { N, r, p, maxmem: 128 * 1024 * 1024 });
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16);
  const derived = scryptDerive(password, salt, KEY_LENGTH, SCRYPT_N, SCRYPT_R, SCRYPT_P);
  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt.toString("base64")}$${derived.toString("base64")}`;
}

function verifyPasswordWithHash(password: string, stored: string): boolean {
  if (!stored || typeof stored !== "string") return false;
  const parts = stored.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return false;
  const [, nStr, rStr, pStr, saltB64, hashB64] = parts;
  const N = parseInt(nStr, 10);
  const r = parseInt(rStr, 10);
  const p = parseInt(pStr, 10);
  if (!N || !r || !p) return false;
  try {
    const salt = Buffer.from(saltB64, "base64");
    const expected = Buffer.from(hashB64, "base64");
    const derived = scryptDerive(password, salt, expected.length, N, r, p);
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

// Session tokens: only a one-way hash of the opaque token is stored at rest.
function hashSessionToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

function generateSessionToken(): string {
  return "kdh_sess_" + crypto.randomBytes(32).toString("hex");
}

function getSessionTtlMs(): number {
  const days = parseInt(process.env.SESSION_TTL_DAYS || "30", 10);
  const safe = Number.isFinite(days) && days > 0 ? days : 30;
  return safe * 24 * 60 * 60 * 1000;
}

export class Database {
  private data: DatabaseSchema;
  private initPromise: Promise<void> | null = null;
  private initializedStore: ReturnType<typeof getDatabaseStore> | null = null;

  constructor() {
    this.data = createEmptyDatabase();
    const store = getDatabaseStore();
    if (store.kind === "json") {
      store.initializeSync?.();
      this.data = store.load();
    }
  }

  public async init(): Promise<void> {
    return this.initialize();
  }

  public getDatabaseSnapshot(): DatabaseSchema & { version: number } {
    return {
      ...this.data,
      version: 12,
    };
  }

  private lastInitDiagnostic: InitDiagnostic | null = null;

  public getLastInitDiagnostic(): InitDiagnostic | null {
    return this.lastInitDiagnostic;
  }

  /**
   * Async bootstrap required for the PostgreSQL engine and startup configuration.
   * Deduplicates concurrent callers per active store instance, resets poisoned
   * store state on post-load failures, and records safe secret-free diagnostics.
   */
  public async initialize(): Promise<void> {
    const totalStart = Date.now();
    let stage: InitStage = "persistence_config";
    let engine: "postgres" | "json" | undefined;
    let dbConnected = false;

    try {
      const resolved = resolvePersistenceConfig();
      engine = resolved.engine;
    } catch (err) {
      const diag = buildInitDiagnostic(stage, err, {
        durationMs: Date.now() - totalStart,
        engine,
        dbConnected: false,
      });
      this.lastInitDiagnostic = diag;
      console.error(JSON.stringify({ level: "error", type: "db_init_error", ...diag }));
      throw attachInitDiagnostic(err, diag);
    }

    const store = getDatabaseStore();
    engine = store.kind;
    if (this.initializedStore === store && this.initPromise) {
      return this.initPromise;
    }

    let storeInitialized = false;
    this.initializedStore = store;
    const currentPromise = (async () => {
      stage = "store_init";
      if (store.kind === "postgres") {
        console.log(`[DB] Initializing PostgreSQL store (${store.label})…`);
        await store.initialize();
        storeInitialized = true;
        dbConnected = store.isDbConnected?.() ?? true;
        this.data = store.load();
        console.log(
          `[DB] PostgreSQL store ready — ${this.data.users.length} user(s), ${this.data.workspaces.length} workspace(s).`
        );
      } else {
        store.initializeSync?.();
        storeInitialized = true;
        dbConnected = true;
        this.data = store.load();
        console.warn(`[DB] Active store: ${store.label}.`);
      }

      const queueHook = (entry: {
        kind: "private_audio" | "cover" | "campaign_media";
        storageKey: string;
        error?: string;
      }) => {
        this.enqueueStorageDelete(entry);
      };
      setAudioDeleteQueueHook(queueHook);
      setCoverDeleteQueueHook(queueHook);
      setCampaignMediaDeleteQueueHook(queueHook);

      stage = "admin_bootstrap";
      try {
        this.seedBootstrapAdmin();
      } catch (err: any) {
        console.warn("[DB] Admin bootstrap skipped:", err?.message || "invalid configuration");
      }

      stage = "domain_migrations";
      const migrationStart = Date.now();
      const migrationReport = runDomainMigrations(this.data);
      const migrationsMs = Date.now() - migrationStart;
      if (migrationReport.changed) {
        console.log(
          `[DB Migration v${migrationReport.version}] Applied steps: ${migrationReport.appliedSteps.join(", ") || "normalization"}`
        );
        this.save();
      }

      stage = "session_prune";
      this.pruneExpiredSessions();

      let flushMs = 0;
      if (store.kind === "postgres" && store.flush && (store.hasPendingWrites?.() ?? false)) {
        stage = "db_flush";
        const flushStart = Date.now();
        await store.flush();
        flushMs = Date.now() - flushStart;
      }

      this.lastInitDiagnostic = null;
      const metrics = (store as any).getLastInitMetrics?.();
      console.log(
        JSON.stringify({
          level: "info",
          type: "db_init",
          engine: store.kind,
          totalMs: Date.now() - totalStart,
          ensureSchemaMs: metrics?.ensureSchemaMs ?? 0,
          loadAllMs: metrics?.loadAllMs ?? 0,
          schemaSkipped: Boolean(metrics?.schemaSkipped),
          migrationsMs,
          migrationStepsCount: migrationReport.appliedSteps.length,
          flushMs,
          users: this.data.users.length,
          workspaces: this.data.workspaces.length,
        })
      );
    })().catch((err) => {
      const attached = readAttachedInitStage(err);
      const effectiveStage: InitStage =
        attached.stage ||
        (stage === "store_init" && store.getLastInitStage ? store.getLastInitStage() : stage);
      const effectiveConnected =
        attached.dbConnected !== undefined
          ? attached.dbConnected
          : store.isDbConnected?.() ?? dbConnected;

      // Never leave a store marked initialized or latched with lastWriteError
      // if a post-load bootstrap step (migrations, session prune, initial flush) fails.
      if (storeInitialized) {
        store.resetForRetry?.();
      }
      if (this.initPromise === currentPromise) {
        this.initPromise = null;
        this.initializedStore = null;
      }
      const diag = buildInitDiagnostic(effectiveStage, err, {
        durationMs: Date.now() - totalStart,
        engine,
        dbConnected: effectiveConnected,
      });
      this.lastInitDiagnostic = diag;
      console.error(JSON.stringify({ level: "error", type: "db_init_error", ...diag }));
      throw attachInitDiagnostic(err, diag);
    });

    this.initPromise = currentPromise;
    return currentPromise;
  }

  public reloadFromActiveStore(): void {
    const store = getDatabaseStore();
    store.initializeSync?.();
    this.data = store.load();
    try {
      this.seedBootstrapAdmin();
    } catch {
      // Skip if invalid bootstrap config
    }
    const migrationReport = runDomainMigrations(this.data);
    if (migrationReport.changed) {
      this.save();
    }
    this.pruneExpiredSessions();
  }

  public pruneExpiredSessions(): number {
    const now = Date.now();
    const current = this.data.sessions || [];
    const active = current.filter((s) => {
      const exp = new Date(s.expiresAt).getTime();
      return Number.isFinite(exp) && exp > now;
    });
    const removed = current.length - active.length;
    if (removed > 0) {
      this.data.sessions = active;
      this.save();
    }
    return removed;
  }

  public async getPersistenceHealth() {
    const store = getDatabaseStore();
    const check = store.healthCheck
      ? await store.healthCheck()
      : { ok: true, engine: store.kind, latencyMs: 0 };
    const now = Date.now();
    const activeSessions = (this.data.sessions || []).filter((s) => new Date(s.expiresAt).getTime() > now).length;
    const outbox = this.data.notification_outbox || [];
    return {
      ...check,
      label: store.label,
      counts: {
        users: (this.data.users || []).length,
        workspaces: (this.data.workspaces || []).length,
        activeSessions,
        productionJobs: (this.data.production_jobs || []).length,
        outboxPending: outbox.filter((o) => o.status === "pending" || o.status === "processing").length,
        outboxFailed: outbox.filter((o) => o.status === "failed").length,
        outboxDeadLetter: outbox.filter((o) => o.status === "dead_letter").length,
      },
    };
  }

  public async shutdown(): Promise<void> {
    await getDatabaseStore().shutdown();
  }

  public async flushPersistence(): Promise<void> {
    const store = getDatabaseStore();
    if (store.flush) {
      await store.flush();
    }
  }

  public hasPendingWrites(): boolean {
    const store = getDatabaseStore();
    return Boolean(store.hasPendingWrites?.());
  }

  public async syncFromStoreIfStale(): Promise<boolean> {
    const store = getDatabaseStore();
    if (!store.syncIfChanged) return false;
    const changed = await store.syncIfChanged();
    if (changed) {
      this.data = store.load();
    }
    return changed;
  }

  // --- Durable Direct-to-R2 Pending Audio Uploads ---
  public createPendingAudioUpload(rec: PendingAudioUploadRecord): PendingAudioUploadRecord {
    if (!Array.isArray(this.data.pending_audio_uploads)) {
      this.data.pending_audio_uploads = [];
    }
    this.data.pending_audio_uploads.unshift(rec);
    this.save();
    return rec;
  }

  public getPendingAudioUpload(
    uploadId: string,
    workspaceId: string
  ): PendingAudioUploadRecord | undefined {
    return (this.data.pending_audio_uploads || []).find(
      (u) => u.id === uploadId && u.workspaceId === workspaceId
    );
  }

  public updatePendingAudioUpload(
    uploadId: string,
    workspaceId: string,
    patch: Partial<PendingAudioUploadRecord>
  ): PendingAudioUploadRecord | undefined {
    const list = this.data.pending_audio_uploads || [];
    const target = list.find((u) => u.id === uploadId && u.workspaceId === workspaceId);
    if (!target) return undefined;
    Object.assign(target, patch);
    this.save();
    return target;
  }

  public getActivePendingAudioBytes(workspaceId: string): number {
    const nowMs = Date.now();
    return (this.data.pending_audio_uploads || [])
      .filter(
        (u) =>
          u.workspaceId === workspaceId &&
          u.status === "pending" &&
          new Date(u.expiresAt).getTime() > nowMs
      )
      .reduce((sum, u) => sum + (Number(u.declaredSizeBytes) || 0), 0);
  }

  // --- Recoverable Remote Object Storage Deletion Queue ---
  public enqueueStorageDelete(entry: {
    kind: "private_audio" | "cover" | "campaign_media";
    storageKey: string;
    error?: string;
  }): StorageDeleteQueueRecord | null {
    const key = String(entry.storageKey || "").trim();
    if (!key) return null;
    if (!Array.isArray(this.data.storage_delete_queue)) {
      this.data.storage_delete_queue = [];
    }
    const existing = this.data.storage_delete_queue.find(
      (q) => q.kind === entry.kind && q.storageKey === key
    );
    const now = new Date().toISOString();
    if (existing) {
      if (entry.error) existing.lastError = entry.error;
      existing.status = "pending";
      existing.updatedAt = now;
      this.save();
      return existing;
    }

    let objectKey = key;
    if (entry.kind === "private_audio") {
      try {
        objectKey = toPrivateAudioObjectKey(key);
      } catch {
        return null;
      }
    }

    const rec: StorageDeleteQueueRecord = {
      id: `sdel_${crypto.randomUUID().slice(0, 12)}`,
      kind: entry.kind,
      storageKey: key,
      objectKey,
      status: "pending",
      attempts: 0,
      ...(entry.error ? { lastError: entry.error } : {}),
      createdAt: now,
      updatedAt: now,
    };
    this.data.storage_delete_queue.unshift(rec);
    this.save();
    return rec;
  }

  public getStorageDeleteQueue(): StorageDeleteQueueRecord[] {
    return [...(this.data.storage_delete_queue || [])];
  }

  /**
   * Awaits remote R2 deletions recorded during synchronous DB mutations so
   * serverless handlers complete deletes before responding and retain any
   * failures inside storage_delete_queue for recovery.
   */
  public async flushStorageDeletions(maxItems = 25): Promise<{
    attempted: number;
    deleted: number;
    failed: number;
    pending: number;
  }> {
    const queue = this.data.storage_delete_queue || [];
    if (queue.length === 0 || !isObjectStorageConfigured()) {
      return { attempted: 0, deleted: 0, failed: 0, pending: queue.length };
    }

    const batch = queue.slice(0, Math.max(1, maxItems));
    const resolvedIds = new Set<string>();
    let attempted = 0;
    let deleted = 0;
    let failed = 0;

    for (const item of batch) {
      attempted++;
      const now = new Date().toISOString();
      try {
        const res = await deleteObject({ key: item.objectKey });
        if (res.ok) {
          if (item.kind === "campaign_media") {
            await deleteObject({ key: `.meta/${item.storageKey}.json` }).catch(() => undefined);
          }
          resolvedIds.add(item.id);
          deleted++;
        } else {
          item.attempts += 1;
          item.status = "failed";
          item.lastError = `R2 DELETE returned HTTP ${res.status}`;
          item.updatedAt = now;
          failed++;
        }
      } catch (err: any) {
        item.attempts += 1;
        item.status = "failed";
        item.lastError = err?.message || "Object storage DELETE failed";
        item.updatedAt = now;
        failed++;
      }
    }

    if (resolvedIds.size > 0) {
      this.data.storage_delete_queue = (this.data.storage_delete_queue || []).filter(
        (q) => !resolvedIds.has(q.id)
      );
    }
    this.save();

    return {
      attempted,
      deleted,
      failed,
      pending: (this.data.storage_delete_queue || []).length,
    };
  }

  private persist(dataToSave?: DatabaseSchema) {
    getDatabaseStore().save(dataToSave || this.data);
  }

  public save() {
    this.persist();
  }


  // --- Auth & Users ---
  public getUserByEmail(email: string): UserRecord | undefined {
    return this.data.users.find((u) => u.email.toLowerCase() === email.toLowerCase());
  }

  public getUserById(id: string): UserRecord | undefined {
    return this.data.users.find((u) => u.id === id);
  }

  public createUser(email: string, password: string, fullName: string, avatarUrl?: string): UserRecord {
    const existing = this.getUserByEmail(email);
    if (existing) {
      throw new Error("A user with this email address already exists.");
    }
    const user: UserRecord = {
      id: "usr_" + crypto.randomUUID().substring(0, 8),
      email: email.toLowerCase().trim(),
      passwordHash: hashPassword(password),
      fullName: fullName.trim(),
      avatarUrl: avatarUrl || `https://api.dicebear.com/7.x/shapes/svg?seed=${encodeURIComponent(fullName)}`,
      systemRole: "user",
      status: "active",
      emailVerified: false,
      createdAt: new Date().toISOString(),
    };
    this.data.users.push(user);
    this.save();
    return user;
  }

  public verifyPassword(user: UserRecord, password: string): boolean {
    return verifyPasswordWithHash(password, user.passwordHash);
  }

  public recordUserLogin(userId: string): void {
    const user = this.data.users.find((u) => u.id === userId);
    if (user) {
      user.lastLoginAt = new Date().toISOString();
      this.save();
    }
  }

  public revokeSessionsForUser(userId: string): number {
    const before = (this.data.sessions || []).length;
    this.data.sessions = (this.data.sessions || []).filter((s) => s.userId !== userId);
    const removed = before - this.data.sessions.length;
    if (removed > 0) {
      this.save();
    }
    return removed;
  }

  public createSession(userId: string): SessionRecord {
    const rawToken = generateSessionToken();
    const session: SessionRecord = {
      token: hashSessionToken(rawToken), // only the one-way hash is persisted
      userId,
      expiresAt: new Date(Date.now() + getSessionTtlMs()).toISOString(),
    };
    const now = Date.now();
    // Prune expired sessions and rotate prior sessions for this user.
    this.data.sessions = (this.data.sessions || []).filter(
      (s) => s.userId !== userId && new Date(s.expiresAt).getTime() > now
    );
    this.data.sessions.push(session);
    this.save();
    // The raw token is returned to the caller exactly once.
    return { ...session, token: rawToken };
  }

  public getSession(token: string): SessionRecord | undefined {
    const tokenHash = hashSessionToken((token || "").trim());
    const session = this.data.sessions.find((s) => s.token === tokenHash);
    if (!session) return undefined;
    if (new Date(session.expiresAt) < new Date()) {
      this.data.sessions = this.data.sessions.filter((s) => s.token !== tokenHash);
      this.save();
      return undefined;
    }
    return session;
  }

  public deleteSession(token: string) {
    const cryptoMod = crypto;
    let tokenHash = token;
    try { tokenHash = cryptoMod.createHash("sha256").update(token).digest("hex"); } catch (e) {}
    this.data.sessions = this.data.sessions.filter((s) => s.token !== tokenHash && s.token !== token);
    this.save();
  }

  public updateDefaultWorkspaceId(userId: string, workspaceId: string): boolean {
    const user = this.data.users.find((u) => u.id === userId);
    if (!user) return false;
    user.defaultWorkspaceId = workspaceId;
    this.save();
    return true;
  }

  public pruneUnusedDemoAccounts(): { prunedUsers: number; prunedWorkspaces: number } {
    const keepEmails = [
      "artist@keedohub.local",
      (process.env.ADMIN_BOOTSTRAP_EMAIL || "").toLowerCase().trim(),
    ].filter(Boolean);

    const usersToPrune = (this.data.users || []).filter((u) => {
      const email = (u.email || "").toLowerCase();
      if (keepEmails.includes(email)) return false;
      if (u.systemRole === "super_admin" || u.systemRole === "admin") return false;
      if (email.endsWith("@keedohub.demo") || email.startsWith("demo.artist.") || email.startsWith("demo.admin.")) {
        return true;
      }
      return false;
    });

    const userIdsToPrune = new Set(usersToPrune.map((u) => u.id));
    if (userIdsToPrune.size === 0) {
      return { prunedUsers: 0, prunedWorkspaces: 0 };
    }

    const prunedUsersCount = userIdsToPrune.size;
    this.data.users = (this.data.users || []).filter((u) => !userIdsToPrune.has(u.id));

    const workspacesToPrune = (this.data.workspaces || []).filter((ws) => userIdsToPrune.has(ws.ownerId));
    const workspaceIdsToPrune = new Set(workspacesToPrune.map((ws) => ws.id));
    const prunedWorkspacesCount = workspaceIdsToPrune.size;

    this.data.workspaces = (this.data.workspaces || []).filter((ws) => !workspaceIdsToPrune.has(ws.id));
    this.data.sessions = (this.data.sessions || []).filter((s) => !userIdsToPrune.has(s.userId));
    if (this.data.workspace_members) {
      this.data.workspace_members = this.data.workspace_members.filter((m) => !workspaceIdsToPrune.has(m.workspaceId) && !userIdsToPrune.has(m.userId));
    }
    if (this.data.projects) {
      this.data.projects = this.data.projects.filter((p) => !workspaceIdsToPrune.has(p.workspaceId));
    }
    if (this.data.releases) {
      this.data.releases = this.data.releases.filter((r) => !workspaceIdsToPrune.has(r.workspaceId));
    }
    if (this.data.assets) {
      this.data.assets = this.data.assets.filter((a) => !workspaceIdsToPrune.has(a.workspaceId));
    }
    if (this.data.creative_requests) {
      this.data.creative_requests = this.data.creative_requests.filter((cr) => !workspaceIdsToPrune.has(cr.workspaceId));
    }
    if (this.data.business_documents) {
      this.data.business_documents = this.data.business_documents.filter((bd) => !workspaceIdsToPrune.has(bd.workspaceId));
    }
    if (this.data.artist_dna) {
      this.data.artist_dna = this.data.artist_dna.filter((dna) => !workspaceIdsToPrune.has(dna.workspaceId));
    }

    this.save();
    return { prunedUsers: prunedUsersCount, prunedWorkspaces: prunedWorkspacesCount };
  }

  public hasSuperAdmin(): boolean {
    return (this.data.users || []).some(
      (u) => u.systemRole === "super_admin" && u.status !== "suspended"
    );
  }

  public isEnvAdminBootstrapConfigured(): boolean {
    return Boolean(
      (process.env.ADMIN_BOOTSTRAP_EMAIL || "").trim() &&
        (process.env.ADMIN_BOOTSTRAP_PASSWORD || "").trim()
    );
  }

  public seedBootstrapAdmin(): UserRecord | null {
    const email = (process.env.ADMIN_BOOTSTRAP_EMAIL || "").toLowerCase().trim();
    const password = process.env.ADMIN_BOOTSTRAP_PASSWORD || "";
    if (!email || !password) return null;
    const isProd = (process.env.NODE_ENV || "").toLowerCase().trim() === "production";
    if (isProd && !isStrongAdminPassword(password)) {
      throw new Error("ADMIN_BOOTSTRAP_PASSWORD does not meet production strength requirements (>= 12 non-default chars).");
    }
    const existing = this.data.users.find((u) => u.email === email);
    if (existing) {
      if (existing.systemRole !== "super_admin") {
        throw new Error(
          `Refusing to silently elevate existing ordinary account '${email}' via ADMIN_BOOTSTRAP_EMAIL. Use a dedicated administrator email address.`
        );
      }
      // Idempotent no-op: never overwrite password hash or silently reactivate a suspended admin.
      return existing;
    }
    // Automatically disabled once an active platform super_admin already exists.
    if (this.hasSuperAdmin()) {
      return null;
    }
    const created = this.createUser(email, password, process.env.ADMIN_BOOTSTRAP_NAME || "KeedoHub Operations");
    created.systemRole = "super_admin";
    created.status = "active";
    created.emailVerified = true;
    created.emailVerifiedAt = new Date().toISOString();
    this.createAdminAuditLog({
      adminUserId: created.id,
      adminEmail: created.email,
      adminName: created.fullName,
      adminRole: "super_admin",
      action: "OWNER_ADMIN_BOOTSTRAPPED",
      targetType: "security",
      targetId: created.id,
      targetName: created.email,
      details: { mechanism: "env_bootstrap" },
      ipAddress: "127.0.0.1",
      result: "success",
    });
    this.save();
    return created;
  }

  /**
   * First-run atomic initial owner provisioning.
   * Allowed ONLY when:
   * - zero super_admin accounts exist in the active store
   * - ADMIN_BOOTSTRAP_EMAIL/PASSWORD env vars are not controlling bootstrap
   * - the email does not belong to an existing ordinary user (never silently elevates)
   */
  public claimInitialOwnerAdmin(input: {
    email: string;
    password: string;
    fullName: string;
    ipAddress?: string;
  }): { user: UserRecord; session: SessionRecord } {
    if (this.hasSuperAdmin()) {
      throw new Error("Platform owner administrator has already been provisioned.");
    }
    if (this.isEnvAdminBootstrapConfigured()) {
      throw new Error("Administrator provisioning is controlled by server environment configuration.");
    }
    const normalizedEmail = String(input.email || "").toLowerCase().trim();
    const cleanName = String(input.fullName || "").trim();
    const rawPassword = String(input.password || "");
    const weakList = new Set([
      "password",
      "password123",
      "password1234",
      "admin",
      "admin1234567",
      "changeme",
      "changeme1234",
      "12345678",
      "123456789012",
      "superadmin123",
      "keedohub1234",
    ]);
    if (
      rawPassword.length < 12 ||
      rawPassword.length > 256 ||
      weakList.has(rawPassword.toLowerCase().trim()) ||
      !isStrongAdminPassword(rawPassword)
    ) {
      throw new Error("Owner password must be at least 12 non-default characters.");
    }
    if (this.getUserByEmail(normalizedEmail)) {
      throw new Error("An ordinary account with this email already exists and cannot be elevated via first-run setup.");
    }

    const nowIso = new Date().toISOString();
    const user: UserRecord = {
      id: "usr_" + crypto.randomUUID().substring(0, 8),
      email: normalizedEmail,
      passwordHash: hashPassword(rawPassword),
      fullName: cleanName || "KeedoHub Owner",
      avatarUrl: `https://api.dicebear.com/7.x/shapes/svg?seed=${encodeURIComponent(cleanName || "Owner")}`,
      systemRole: "super_admin",
      status: "active",
      emailVerified: true,
      emailVerifiedAt: nowIso,
      lastLoginAt: nowIso,
      createdAt: nowIso,
    };
    this.data.users.push(user);
    this.save();

    const session = this.createSession(user.id);
    this.createAdminAuditLog({
      adminUserId: user.id,
      adminEmail: user.email,
      adminName: user.fullName,
      adminRole: "super_admin",
      action: "OWNER_ADMIN_CLAIMED",
      targetType: "security",
      targetId: user.id,
      targetName: user.email,
      details: { mechanism: "first_run_bootstrap" },
      ipAddress: input.ipAddress || "127.0.0.1",
      result: "success",
    });

    return { user, session };
  }

  /**
   * Local CLI-only super_admin provisioning helper for platform operators.
   * Never silently elevates an existing regular user unless forceResetPassword is false/explicit.
   */
  public provisionSuperAdminFromCli(input: {
    email: string;
    password: string;
    fullName?: string;
  }): { user: UserRecord; created: boolean } {
    const email = String(input.email || "").toLowerCase().trim();
    const password = String(input.password || "");
    if (!email || !password || password.length < 12) {
      throw new Error("Valid email and password (>= 12 chars) are required to provision a Super Admin.");
    }
    const existing = this.getUserByEmail(email);
    if (existing) {
      if (existing.systemRole !== "super_admin") {
        throw new Error(
          `Refusing to silently elevate existing ordinary account '${email}'. Use a dedicated admin email address.`
        );
      }
      existing.passwordHash = hashPassword(password);
      existing.status = "active";
      existing.emailVerified = true;
      existing.emailVerifiedAt = existing.emailVerifiedAt || new Date().toISOString();
      if (input.fullName?.trim()) existing.fullName = input.fullName.trim();
      this.revokeSessionsForUser(existing.id);
      this.save();
      return { user: existing, created: false };
    }

    const nowIso = new Date().toISOString();
    const user: UserRecord = {
      id: "usr_" + crypto.randomUUID().substring(0, 8),
      email,
      passwordHash: hashPassword(password),
      fullName: (input.fullName || "KeedoHub Platform Owner").trim(),
      avatarUrl: `https://api.dicebear.com/7.x/shapes/svg?seed=${encodeURIComponent(input.fullName || "Owner")}`,
      systemRole: "super_admin",
      status: "active",
      emailVerified: true,
      emailVerifiedAt: nowIso,
      createdAt: nowIso,
    };
    this.data.users.push(user);
    this.save();
    return { user, created: true };
  }

  // --- Workspaces ---
  public getWorkspacesForUser(userId: string): (WorkspaceRecord & { role: MemberRole })[] {
    const memberships = this.data.workspace_members.filter((m) => m.userId === userId);
    return memberships
      .map((m) => {
        const ws = this.data.workspaces.find((w) => w.id === m.workspaceId);
        if (!ws) return null;
        return { ...ws, role: m.role };
      })
      .filter(Boolean) as (WorkspaceRecord & { role: MemberRole })[];
  }

  public getWorkspaceById(id: string): WorkspaceRecord | undefined {
    return this.data.workspaces.find((w) => w.id === id);
  }

  public createWorkspace(
    userId: string,
    name: string,
    identityType: IdentityType,
    bio?: string,
    genreOrNiche?: string,
    avatarUrl?: string
  ): WorkspaceRecord {
    const workspaceId = "ws_" + crypto.randomUUID().substring(0, 8);
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "workspace";
    
    const ws: WorkspaceRecord = {
      id: workspaceId,
      name,
      slug: `${slug}-${workspaceId.substring(3)}`,
      ownerId: userId,
      identityType,
      avatarUrl: avatarUrl || `https://api.dicebear.com/7.x/identicon/svg?seed=${encodeURIComponent(name)}`,
      bio: bio || `Creative OS workspace for ${name}`,
      genreOrNiche: genreOrNiche || "",
      settings: { defaultCurrency: "USD" },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    this.data.workspaces.push(ws);

    // Add owner membership
    const member: WorkspaceMemberRecord = {
      id: "mem_" + crypto.randomUUID().substring(0, 8),
      workspaceId,
      userId,
      role: "owner",
      joinedAt: new Date().toISOString(),
    };
    this.data.workspace_members.push(member);

    // Initialize creative memory for workspace
    const memory: CreativeMemoryRecord = {
      id: "mem_" + crypto.randomUUID().substring(0, 8),
      workspaceId,
      identitySummary: `${name} is an active ${identityType} operating on Keedohub Creative OS.`,
      coreNarrative: bio || "Building distinct creative vision with high-impact production and consistency.",
      toneTraits: ["Authentic", "Impactful", "Bold", "Professional"],
      visualRules: ["High-contrast typography", "Refined visual hierarchy", "Clean asset specifications"],
      audioSignatures: [],
      doSay: ["Authentic craftsmanship", "Creative momentum"],
      dontSay: ["Generic clichés"],
      brandColors: [
        { name: "Primary Brand Token", hex: "#EF4444", role: "Primary Accent" },
        { name: "Canvas Neutral", hex: "#09090B", role: "Background" },
        { name: "Elevated Surface", hex: "#18181B", role: "Container" }
      ],
      recentLearnings: ["Initialized new Keedohub workspace"],
      keyMilestones: ["Created workspace"],
      updatedAt: new Date().toISOString(),
    };
    this.data.creative_memories.push(memory);

    // Strictly separate domain initialization between Artist and Brand workspaces
    if (identityType === "brand") {
      const brandCore: BrandCoreRecord = {
        id: "bc_" + crypto.randomUUID().substring(0, 8),
        workspaceId,
        brandName: name,
        tagline: bio || "The Official Brand Operating Center",
        industry: genreOrNiche || "Creative Business",
        identityType: "brand",
        archetype: "Ruler / Architect",
        logoAssets: {
          primaryLogoUrl: avatarUrl || `https://api.dicebear.com/7.x/identicon/svg?seed=${encodeURIComponent(name)}`,
        },
        colorPalette: [
          { name: "Brand Accent", hex: "#EF4444", role: "Primary Interactive" },
          { name: "Secondary Highlight", hex: "#F59E0B", role: "Energy & Warmth" },
          { name: "Canvas Neutral", hex: "#09090B", role: "Background Canvas" },
          { name: "Elevated Surface", hex: "#18181B", role: "Card Surface" },
          { name: "Muted Text", hex: "#71717A", role: "Secondary Typography" }
        ],
        typographyPairing: {
          heading: "Space Grotesk (Bold 800)",
          body: "Plus Jakarta Sans (Medium 500)",
          monospace: "JetBrains Mono"
        },
        visualDirection: {
          aestheticKeywords: ["High Contrast", "Precision Hierarchy", "Clean Geometry", "Deliberate Spacing"],
          moodSummary: "A clean architectural workspace with clear visual priority and zero visual clutter.",
          imageryGuidelines: "High-resolution 3000x3000px assets with crisp focal points and deep negative space.",
          dos: ["Keep outer padding ≥ inner padding", "Ensure contrast meets WCAG AA (4.5:1+)", "Maintain tight line-height on headings"],
          donts: ["Never use blurry low-res imagery", "Avoid generic corporate stock cliches"]
        },
        voiceAndTone: {
          traits: ["Direct", "Confident", "High-Impact", "Authentic"],
          doSay: ["Craftsmanship", "Operational momentum", "High fidelity"],
          dontSay: ["Synergy", "Paradigm shift", "Supercharge"],
          vocabulary: ["Architecture", "Precision", "Master Object", "Ecosystem"],
          communicationPrinciples: [
            "Demonstrate value through authentic execution.",
            "Keep communications concise, clear, and direct."
          ]
        },
        audience: {
          primaryICP: `Target audience for ${name} in the ${genreOrNiche || "creative"} sector.`,
          targetSegments: ["Core clients / buyers", "Strategic partners", "Community advocates"],
          painPoints: ["Fragmented workflows", "Slow turnarounds", "Low brand distinction"],
          coreDesires: ["Premium quality", "Reliability", "Direct access"]
        },
        positioning: {
          marketCategory: "Brand Operating System",
          valueProposition: "Delivering world-class creative output and seamless project execution.",
          uniqueSellingPoints: [
            "Project as Canonical Container",
            "Brand Core & DNA Synchronization",
            "Keedohub Studio production request integration"
          ],
          competitorDifferentiators: [
            "Integrated full-stack creative operating environment",
            "Zero mock data, authentic database persistence"
          ],
          positioningStatement: `For demanding audiences, ${name} delivers focused creative excellence.`
        },
        brandGuidelinesText: `# ${name} Brand Guidelines\n\n- Primary Accent: #EF4444\n- Background: #09090B\n- Typography: Space Grotesk / Plus Jakarta Sans`,
        updatedAt: new Date().toISOString()
      };
      this.data.brand_cores.push(brandCore);

      const initialProduct: ProductServiceRecord = {
        id: "prd_" + crypto.randomUUID().substring(0, 8),
        workspaceId,
        name: `${name} Flagship Offering`,
        type: "product",
        tagline: `Premier ${genreOrNiche || "creative"} offering`,
        description: `The core flagship offering for ${name} designed for high market impact.`,
        category: genreOrNiche || "Creative Services",
        pricing: {
          amount: 49,
          currency: "USD",
          billingInterval: "one_time",
          tierName: "Standard"
        },
        targetAudience: `Primary customer segment for ${name}.`,
        keyFeatures: ["Master-grade quality", "Instant digital delivery", "Dedicated support"],
        benefits: ["High-impact results", "Time savings", "Distinctive quality"],
        uniqueSellingPoints: ["Engineered on Keedohub Core architecture"],
        status: "active",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      this.data.products.push(initialProduct);
    } else {
      // Artist workspace initializes Artist DNA rather than Brand Core/Products
      if (!this.data.artist_dna) this.data.artist_dna = [];
      const nowIso = new Date().toISOString();
      this.data.artist_dna.push({
        id: "adna_" + crypto.randomUUID().substring(0, 8),
        workspaceId,
        artistIdentity: name,
        story: bio || "",
        genre: genreOrNiche || "",
        soundDescription: "",
        audienceDemographics: "",
        voiceAndLanguage: "Authentic, bold, storytelling-driven",
        visualDirection: "",
        contentPillars: [],
        recurringThemes: [],
        goals: "",
        positioning: "",
        platforms: [],
        preferences: {},
        thingsToAvoid: [],
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    }

    // Update user default workspace if not set
    const user = this.getUserById(userId);
    if (user && !user.defaultWorkspaceId) {
      user.defaultWorkspaceId = workspaceId;
    }

    // Add activity log
    this.logActivity(workspaceId, userId, user?.email || "system", "CREATE_WORKSPACE", "workspace", workspaceId, `Created workspace: ${name}`);

    this.save();
    return ws;
  }

  public initializeOnboardedWorkspace(
    userId: string,
    data: {
      workspaceId?: string;
      identityType: IdentityType;
      name: string;
      genreOrNiche?: string;
      stage?: string;
      primaryGoal?: string;
      targetAudience?: string;
      positioning?: string;
      platforms?: string[];
      upcomingRelease?: {
        title?: string;
        releaseDate?: string;
        format?: string;
      };
      currentProject?: {
        title?: string;
        description?: string;
        targetDate?: string;
      };
      mainOffer?: string;
      saveAsMemory?: boolean;
      rawDescription?: string;
      location?: string;
      careerInterests?: string[];
      enablePublicHub?: boolean;
      idempotencyKey?: string;
    }
  ): {
    workspace: WorkspaceRecord;
    initializedEntities: {
      releases: number;
      campaigns: number;
      projects: number;
      pillars: number;
      memories: number;
    };
    deduplicated?: boolean;
  } {
    let ws: WorkspaceRecord;
    const initialCounts = { releases: 0, campaigns: 0, projects: 0, pillars: 0, memories: 0 };

    if (!data.workspaceId && data.idempotencyKey) {
      const cleanKey = data.idempotencyKey.trim();
      if (cleanKey) {
        const existingMatch = (this.data.workspaces || []).find(
          (w) =>
            w.ownerId === userId &&
            (w.settings as any)?.onboardingIdempotencyKey === cleanKey
        );
        if (existingMatch) {
          return {
            workspace: existingMatch,
            initializedEntities: initialCounts,
            deduplicated: true,
          };
        }
      }
    }

    if (data.workspaceId) {
      const existing = this.getWorkspaceById(data.workspaceId);
      if (!existing) {
        throw new Error("Target workspace not found");
      }
      if (existing.status === "suspended") {
        throw new Error("Forbidden: Suspended workspace cannot be initialized");
      }
      if (data.identityType && existing.identityType !== data.identityType) {
        throw new Error("Forbidden: Existing workspace identityType cannot be modified via onboarding");
      }
      ws = existing;
      ws.name = data.name || ws.name;
      ws.genreOrNiche = data.genreOrNiche || ws.genreOrNiche;
      ws.bio = data.positioning || data.rawDescription || ws.bio;
      ws.settings = {
        ...(ws.settings || {}),
        onboardingCompleted: true,
        onboardingSkipped: false,
        onboardingCompletedAt: (ws.settings as any)?.onboardingCompletedAt || new Date().toISOString(),
        ...(data.idempotencyKey ? { onboardingIdempotencyKey: data.idempotencyKey.trim() } : {}),
        stage: data.stage,
        location: data.location,
        careerInterests: Array.isArray(data.careerInterests) ? data.careerInterests.slice(0, 12) : undefined,
        primaryGoal: data.primaryGoal,
        targetAudience: data.targetAudience,
        platforms: Array.isArray(data.platforms) ? data.platforms.slice(0, 20) : [],
      };
      ws.updatedAt = new Date().toISOString();
    } else {
      ws = this.createWorkspace(
        userId,
        data.name,
        data.identityType,
        data.positioning || data.rawDescription,
        data.genreOrNiche
      );
      ws.settings = {
        ...(ws.settings || {}),
        onboardingCompleted: true,
        onboardingSkipped: false,
        onboardingCompletedAt: new Date().toISOString(),
        ...(data.idempotencyKey ? { onboardingIdempotencyKey: data.idempotencyKey.trim() } : {}),
        stage: data.stage,
        location: data.location,
        careerInterests: Array.isArray(data.careerInterests) ? data.careerInterests.slice(0, 12) : undefined,
        primaryGoal: data.primaryGoal,
        targetAudience: data.targetAudience,
        platforms: Array.isArray(data.platforms) ? data.platforms.slice(0, 20) : [],
      };
    }

    const resolvedIdentity = ws.identityType;

    const workspaceId = ws.id;

    // 1. Setup specific Pillars if not already configured
    const existingPillars = this.getContentPillars(workspaceId);
    if (existingPillars.length === 0) {
      let defaultPillars: Array<{ name: string; description: string; color: string; icon: string; targetRatio: number }> = [];

      if (resolvedIdentity === "artist") {
        defaultPillars = [
          { name: "Behind The Music & Studio", description: "Production process, songwriting clips, stem walkthroughs", color: "#EF4444", icon: "Music", targetRatio: 30 },
          { name: "Hooks & Snippet Teasers", description: "Catchy 15s chorus hooks, visualizer snippets, beat drops", color: "#F59E0B", icon: "Sparkles", targetRatio: 30 },
          { name: "Lyric Stories & Meaning", description: "Lyrical breakdown, vulnerability, inspirations", color: "#8B5CF6", icon: "FileText", targetRatio: 20 },
          { name: "Direct To Fan & Performance", description: "Acoustic takes, live rehearsals, community Q&A", color: "#10B981", icon: "Radio", targetRatio: 20 },
        ];
      } else {
        defaultPillars = [
          { name: "Brand Manifesto & Vision", description: "Core philosophy, design codes, lifestyle aesthetic", color: "#3B82F6", icon: "Building2", targetRatio: 25 },
          { name: "Product & Craftsmanship", description: "Materials, key benefits, feature deep-dives", color: "#EF4444", icon: "Sparkles", targetRatio: 35 },
          { name: "Customer Proof & UGC", description: "Customer reviews, testimonials, real-world styling", color: "#10B981", icon: "Award", targetRatio: 25 },
          { name: "Behind the Scenes", description: "Founder story, development journey, studio days", color: "#F59E0B", icon: "Video", targetRatio: 15 },
        ];
      }

      for (const p of defaultPillars) {
        this.createContentPillar(workspaceId, p);
        initialCounts.pillars++;
      }
    }

    // 2. Identity-Specific Master Entity Creation
    if (resolvedIdentity === "artist") {
      const existingDna = this.getArtistDNA(workspaceId);
      const artistPlatforms = Array.isArray(data.platforms) && data.platforms.length > 0 ? data.platforms.slice(0, 20) : ["Spotify", "Apple Music", "Instagram", "TikTok"];
      const resolvedBio = data.rawDescription || data.positioning || existingDna?.bio || existingDna?.story || "";
      const resolvedStageName = existingDna?.stageName || data.name || existingDna?.artistName || ws.name;
      const resolvedGenre = data.genreOrNiche || existingDna?.genre || ws.genreOrNiche || "Contemporary";
      if (data.genreOrNiche && !ws.genreOrNiche) ws.genreOrNiche = data.genreOrNiche;
      if (resolvedBio && !ws.bio) ws.bio = resolvedBio.slice(0, 600);

      const dnaPatch: Partial<ArtistDNARecord> & Record<string, any> = {
        artistIdentity: data.name || existingDna?.artistIdentity || ws.name,
        artistName: data.name || existingDna?.artistName || existingDna?.artistIdentity || ws.name,
        stageName: resolvedStageName,
        genre: resolvedGenre,
        location: data.location !== undefined ? data.location : existingDna?.location || existingDna?.preferences?.location,
        audienceDemographics: data.targetAudience || existingDna?.audienceDemographics || "",
        positioning: data.positioning || existingDna?.positioning || "",
        goals: data.primaryGoal || existingDna?.goals || "",
        platforms: artistPlatforms,
        targetPlatforms: artistPlatforms,
        bio: resolvedBio,
        story: resolvedBio,
        careerStage: data.stage || existingDna?.careerStage || existingDna?.preferences?.careerStage || existingDna?.preferences?.stage,
        careerInterests: Array.isArray(data.careerInterests)
          ? data.careerInterests.slice(0, 12)
          : existingDna?.preferences?.careerInterests || [],
        ...(typeof data.enablePublicHub === "boolean" ? { publicEnabled: data.enablePublicHub } : {}),
        preferences: {
          ...(existingDna?.preferences || {}),
          stage: data.stage || existingDna?.preferences?.stage,
          careerStage: data.stage || existingDna?.preferences?.careerStage || existingDna?.preferences?.stage,
          primaryGoal: data.primaryGoal || existingDna?.preferences?.primaryGoal,
          preferredReleaseStyle: data.upcomingRelease?.format
            ? `${normalizeReleaseType(data.upcomingRelease.format)}-focused rollout`
            : existingDna?.preferences?.preferredReleaseStyle,
        },
      };
      this.updateArtistDNA(workspaceId, dnaPatch);

      if (data.upcomingRelease?.title) {
        const targetDate = data.upcomingRelease.releaseDate || new Date(Date.now() + 45 * 86400000).toISOString().split("T")[0];
        const release = this.createRelease(workspaceId, {
          title: data.upcomingRelease.title,
          artistName: resolvedStageName || data.name || "Artist",
          releaseType: normalizeReleaseType(data.upcomingRelease.format || "Single"),
          genre: resolvedGenre || "Music",
          releaseDate: targetDate,
          status: "planning",
          targetPlatforms: artistPlatforms,
          phases: [],
          checklist: [],
          narrative: data.primaryGoal || "Strategic single release rollout targeting flagship DSP editorial placement.",
        });
        initialCounts.releases++;

        // Add initial release preparation tasks linked to the release
        this.createTask(workspaceId, {
          text: `Finalize master audio for "${release.title}" & check LUFS`,
          priority: "high",
          category: "audio",
          releaseId: release.id,
        });
        this.createTask(workspaceId, {
          text: `Request 3000x3000px master cover artwork from KeedoHub Studio`,
          priority: "high",
          category: "studio-request",
          releaseId: release.id,
        });
        this.createTask(workspaceId, {
          text: `Prepare KeedoHub Studio production request for "${release.title}"`,
          priority: "medium",
          category: "studio-request",
          releaseId: release.id,
        });
      }
    } else {
      // Brand OS Master Entity Creation (populates Brand DNA + Brand Core strictly from user-provided fields)
      const brandPlatforms = Array.isArray(data.platforms)
        ? data.platforms.slice(0, 20)
        : [];
      const brandCore = this.getBrandCore(workspaceId);
      if (brandCore) {
        if (data.name) brandCore.brandName = data.name;
        if (data.genreOrNiche) brandCore.industry = data.genreOrNiche;
        if (data.targetAudience) {
          brandCore.audience = {
            ...brandCore.audience,
            primaryICP: data.targetAudience,
          };
        }
        if (data.positioning) {
          brandCore.positioning = {
            ...brandCore.positioning,
            positioningStatement: data.positioning,
            ...(data.primaryGoal ? { valueProposition: data.primaryGoal } : {}),
          };
        } else if (data.primaryGoal) {
          brandCore.positioning = {
            ...brandCore.positioning,
            valueProposition: data.primaryGoal,
          };
        }
        brandCore.updatedAt = new Date().toISOString();
      }

      const existingBrandDna = this.getBrandDNA(workspaceId);
      const nextOffers = [...(existingBrandDna?.offers || [])];
      if (data.mainOffer && !nextOffers.some((o) => o.name.toLowerCase() === data.mainOffer!.trim().toLowerCase())) {
        nextOffers.unshift({
          id: "off_" + crypto.randomUUID().slice(0, 8),
          name: data.mainOffer.trim(),
          price: "Custom",
          type: "offer",
          description: data.positioning || "",
        });
      }
      this.updateBrandDNA(workspaceId, {
        identity: data.name || existingBrandDna?.identity || ws.name,
        businessCategory: data.genreOrNiche || existingBrandDna?.businessCategory || ws.genreOrNiche || "",
        positioning: data.positioning || existingBrandDna?.positioning || "",
        audience: data.targetAudience || existingBrandDna?.audience || "",
        valueProposition: data.primaryGoal || existingBrandDna?.valueProposition || "",
        offers: nextOffers,
        growthGoals: data.primaryGoal
          ? Array.from(new Set([data.primaryGoal, ...(existingBrandDna?.growthGoals || [])]))
          : existingBrandDna?.growthGoals || [],
        platforms: brandPlatforms.length > 0 ? brandPlatforms : existingBrandDna?.platforms || [],
      });

      if (data.mainOffer) {
        const products = this.getProducts(workspaceId);
        if (products.length > 0) {
          this.updateProduct(products[0].id, workspaceId, {
            name: data.mainOffer,
            tagline: data.positioning || products[0].tagline || "",
            targetAudience: data.targetAudience || products[0].targetAudience,
          });
        }
      }

      if (data.currentProject?.title) {
        const targetDate =
          data.currentProject.targetDate ||
          new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString().split("T")[0];
        this.createProject(workspaceId, {
          title: data.currentProject.title,
          description:
            data.currentProject.description ||
            data.primaryGoal ||
            "Brand creative project managed by KeedoHub.",
          category: "Brand Creative",
          status: "planning",
          priority: "medium",
          budget: 0,
          currency: "USD",
          deadline: targetDate,
          tags: [data.identityType, "onboarding"],
          tasks: [],
        });
        initialCounts.projects++;
      }
    }

    // 3. Store foundational Creative Memory Item if approved or default
    if (data.saveAsMemory !== false) {
      const memoryContent = [
        `Identity: ${data.name} (${data.identityType.toUpperCase()})`,
        data.genreOrNiche ? `Niche/Genre: ${data.genreOrNiche}` : "",
        data.stage ? `Stage: ${data.stage}` : "",
        data.primaryGoal ? `Primary Goal: ${data.primaryGoal}` : "",
        data.targetAudience ? `Audience: ${data.targetAudience}` : "",
        data.positioning ? `Positioning: ${data.positioning}` : "",
        data.platforms && data.platforms.length > 0 ? `Primary Platforms: ${data.platforms.join(", ")}` : "",
        data.rawDescription ? `Context Notes: ${data.rawDescription}` : "",
      ]
        .filter(Boolean)
        .join("\n");

      this.createCreativeMemoryItem(workspaceId, {
        category: "identity",
        scope: "workspace",
        title: `${data.name} — Creative Identity & Strategic Direction`,
        content: memoryContent,
        tags: [data.identityType, "onboarding", "core-identity", data.genreOrNiche || "creative"].filter(Boolean),
        confidence: 100,
        source: "user_explicit",
        status: "active",
        isPinned: true,
      });
      initialCounts.memories++;
    }

    // 4. Record Activity Log
    this.logActivity(
      workspaceId,
      userId,
      "authenticated_user",
      "ONBOARDING_INITIALIZE",
      "workspace",
      workspaceId,
      `Completed onboarding initialization for ${data.name} as ${data.identityType.toUpperCase()}`
    );

    this.markOnboardingDraftCompleted(userId, workspaceId);
    this.recordLifecycleEvent({
      userId,
      workspaceId,
      identityType: resolvedIdentity,
      eventType: "onboarding.completed",
      source: "onboarding",
      idempotencyKey: `onb_completed:${workspaceId}:${data.idempotencyKey || "latest"}`,
      entityType: "workspace",
      entityId: workspaceId,
      payload: {
        name: ws.name,
        identityType: resolvedIdentity,
        initializedEntities: initialCounts,
      },
    });
    this.evaluateAndPersistWorkspaceLifecycle(workspaceId, userId);
    this.save();
    return { workspace: ws, initializedEntities: initialCounts };
  }

  public getWorkspaceMembers(workspaceId: string): WorkspaceMemberRecord[] {
    return (this.data.workspace_members || []).filter((m) => m.workspaceId === workspaceId);
  }

  public updateWorkspace(workspaceId: string, updates: Partial<WorkspaceRecord>): WorkspaceRecord {
    const ws = this.getWorkspaceById(workspaceId);
    if (!ws) throw new Error("Workspace not found");

    const allowedTopLevel = ["name", "bio", "genreOrNiche", "avatarUrl", "website"] as const;
    const safePatch: Partial<WorkspaceRecord> = {};
    for (const key of allowedTopLevel) {
      if ((updates as any)[key] !== undefined) {
        (safePatch as any)[key] = (updates as any)[key];
      }
    }

    if (updates.settings && typeof updates.settings === "object") {
      safePatch.settings = sanitizeWorkspaceSettingsPatch(ws.settings, updates.settings);
    }

    Object.assign(ws, safePatch, { updatedAt: new Date().toISOString() });
    this.save();
    return ws;
  }

  public updateWorkspaceMembershipTier(workspaceId: string, tier: "free" | "pro" | "premier"): WorkspaceRecord {
    const ws = this.getWorkspaceById(workspaceId);
    if (!ws) throw new Error("Workspace not found");
    ws.settings = {
      ...(ws.settings || {}),
      membershipTier: tier,
    };
    ws.updatedAt = new Date().toISOString();
    this.save();
    return ws;
  }

  public getWorkspaceEvergreenAccess(workspaceId: string): EvergreenAccessConfig {
    const ws = this.getWorkspaceById(workspaceId);
    return normalizeEvergreenAccess((ws?.settings as any)?.evergreenAccess);
  }

  public updateWorkspaceEvergreenAccess(
    workspaceId: string,
    patch: Partial<EvergreenAccessConfig>,
    updatedBy: string
  ): { workspace: WorkspaceRecord; evergreenAccess: EvergreenAccessConfig } {
    const ws = this.getWorkspaceById(workspaceId);
    if (!ws) throw new Error("Workspace not found");
    const current = normalizeEvergreenAccess((ws.settings as any)?.evergreenAccess);
    const nextApproved = normalizeEvergreenAccess({
      engineApproved:
        typeof patch.engineApproved === "boolean"
          ? patch.engineApproved
          : current.engineApproved,
      approvedProductIds: Array.isArray(patch.approvedProductIds)
        ? patch.approvedProductIds
        : current.approvedProductIds,
      revokedProductIds: Array.isArray(patch.revokedProductIds)
        ? patch.revokedProductIds
        : current.revokedProductIds,
      notes: patch.notes !== undefined ? patch.notes : current.notes,
      updatedAt: new Date().toISOString(),
      updatedBy,
    });
    // Ensure a product isn't simultaneously in approved and revoked lists
    if (Array.isArray(patch.approvedProductIds)) {
      const approvedSet = new Set(nextApproved.approvedProductIds);
      nextApproved.revokedProductIds = nextApproved.revokedProductIds.filter(
        (id) => !approvedSet.has(id)
      );
    }
    if (Array.isArray(patch.revokedProductIds)) {
      const revokedSet = new Set(nextApproved.revokedProductIds);
      nextApproved.approvedProductIds = nextApproved.approvedProductIds.filter(
        (id) => !revokedSet.has(id)
      );
    }
    ws.settings = {
      ...(ws.settings || {}),
      evergreenAccess: nextApproved,
    };
    ws.updatedAt = nextApproved.updatedAt!;
    this.save();
    return { workspace: ws, evergreenAccess: nextApproved };
  }

  public deleteWorkspace(workspaceId: string, userId: string): boolean {
    const ws = this.getWorkspaceById(workspaceId);
    if (!ws) throw new Error("Workspace not found");

    const memberships = this.data.workspace_members.filter((m) => m.workspaceId === workspaceId);
    const userMember = memberships.find((m) => m.userId === userId);
    if (ws.ownerId !== userId && (!userMember || userMember.role !== "owner")) {
      throw new Error("Only the workspace owner can delete this workspace");
    }

    // Comprehensive multi-collection purge to eliminate cross-tenant residue
    this.data.workspaces = this.data.workspaces.filter((w) => w.id !== workspaceId);
    this.data.workspace_members = (this.data.workspace_members || []).filter((m) => m.workspaceId !== workspaceId);
    this.data.artist_dna = (this.data.artist_dna || []).filter((d) => d.workspaceId !== workspaceId);
    this.data.brand_dna = (this.data.brand_dna || []).filter((d) => d.workspaceId !== workspaceId);
    this.data.brand_cores = (this.data.brand_cores || []).filter((b) => b.workspaceId !== workspaceId);
    this.data.products = (this.data.products || []).filter((p) => p.workspaceId !== workspaceId);
    this.data.projects = (this.data.projects || []).filter((p) => p.workspaceId !== workspaceId);
    this.data.folders = (this.data.folders || []).filter((f) => f.workspaceId !== workspaceId);
    this.data.milestones = (this.data.milestones || []).filter((m) => m.workspaceId !== workspaceId);
    this.data.assets = (this.data.assets || []).filter((a) => a.workspaceId !== workspaceId);
    this.data.releases = (this.data.releases || []).filter((r) => r.workspaceId !== workspaceId);
    this.data.campaigns = (this.data.campaigns || []).filter((c) => c.workspaceId !== workspaceId);
    this.data.content_pillars = (this.data.content_pillars || []).filter((p) => p.workspaceId !== workspaceId);
    this.data.content_items = (this.data.content_items || []).filter((c) => c.workspaceId !== workspaceId);
    this.data.business_documents = (this.data.business_documents || []).filter((d) => d.workspaceId !== workspaceId);
    this.data.document_requests = (this.data.document_requests || []).filter((r) => r.workspaceId !== workspaceId);
    this.data.generated_documents = (this.data.generated_documents || []).filter((d) => d.workspaceId !== workspaceId);
    this.data.creative_memories = (this.data.creative_memories || []).filter((m) => m.workspaceId !== workspaceId);
    this.data.creative_memory_items = (this.data.creative_memory_items || []).filter((m) => m.workspaceId !== workspaceId);
    this.data.memory_candidates = (this.data.memory_candidates || []).filter((m) => m.workspaceId !== workspaceId);
    this.data.memory_block_rules = (this.data.memory_block_rules || []).filter((r) => r.workspaceId !== workspaceId);
    this.data.notifications = (this.data.notifications || []).filter((n) => n.workspaceId !== workspaceId);
    this.data.activity_logs = (this.data.activity_logs || []).filter((a) => a.workspaceId !== workspaceId);
    this.data.creative_requests = (this.data.creative_requests || []).filter((r) => r.workspaceId !== workspaceId);
    this.data.production_jobs = (this.data.production_jobs || []).filter((j) => j.workspaceId !== workspaceId);
    this.data.studio_requests = (this.data.studio_requests || []).filter((r) => r.workspaceId !== workspaceId);
    this.data.studio_quotes = (this.data.studio_quotes || []).filter((q) => q.workspaceId !== workspaceId);
    this.data.studio_projects = (this.data.studio_projects || []).filter((p) => p.workspaceId !== workspaceId);
    this.data.studio_deliverables = (this.data.studio_deliverables || []).filter((d) => d.workspaceId !== workspaceId);
    this.data.studio_revisions = (this.data.studio_revisions || []).filter((r) => r.workspaceId !== workspaceId);
    this.data.studio_messages = (this.data.studio_messages || []).filter((m) => m.workspaceId !== workspaceId);
    this.data.radar_signals = (this.data.radar_signals || []).filter((s) => s.workspaceId !== workspaceId);
    this.data.performance_metrics = (this.data.performance_metrics || []).filter((pm) => pm.workspaceId !== workspaceId);
    this.data.growth_insights = (this.data.growth_insights || []).filter((gi) => gi.workspaceId !== workspaceId);
    this.data.workspace_goals = (this.data.workspace_goals || []).filter((g) => g.workspaceId !== workspaceId);
    this.data.comments = (this.data.comments || []).filter((c) => c.workspaceId !== workspaceId);
    this.data.approval_requests = (this.data.approval_requests || []).filter((a) => a.workspaceId !== workspaceId);
    this.data.revisions = (this.data.revisions || []).filter((r) => r.workspaceId !== workspaceId);
    this.data.support_tickets = (this.data.support_tickets || []).filter((t) => t.workspaceId !== workspaceId);
    this.data.subscriptions = (this.data.subscriptions || []).filter((s) => s.workspaceId !== workspaceId);
    this.data.onboarding_drafts = (this.data.onboarding_drafts || []).filter((d) => d.workspaceId !== workspaceId);
    this.data.lifecycle_states = (this.data.lifecycle_states || []).filter((s) => s.workspaceId !== workspaceId);
    this.data.lifecycle_events = (this.data.lifecycle_events || []).filter((e) => e.workspaceId !== workspaceId);
    this.data.guidance_dismissals = (this.data.guidance_dismissals || []).filter((g) => g.workspaceId !== workspaceId);

    // Update user default workspace if it was deleted
    this.data.users.forEach((u) => {
      if (u.defaultWorkspaceId === workspaceId) {
        const remaining = this.getWorkspacesForUser(u.id);
        u.defaultWorkspaceId = remaining[0]?.id || "";
      }
    });

    this.save();
    return true;
  }

  // --- Projects ---
  public getProjects(workspaceId: string): ProjectRecord[] {
    return this.data.projects.filter((p) => p.workspaceId === workspaceId);
  }

  public getProjectById(id: string): ProjectRecord | undefined {
    return (this.data.projects || []).find((p) => p.id === id);
  }

  public createProject(workspaceId: string, projectData: Omit<ProjectRecord, "id" | "workspaceId" | "createdAt" | "updatedAt">): ProjectRecord {
    const project: ProjectRecord = {
      id: "proj_" + crypto.randomUUID().substring(0, 8),
      workspaceId,
      ...projectData,
      tasks: projectData.tasks || [],
      tags: projectData.tags || [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    this.data.projects.unshift(project);
    this.save();
    return project;
  }

  public updateProject(projectId: string, workspaceId: string, updates: Partial<ProjectRecord>): ProjectRecord {
    const project = this.data.projects.find((p) => p.id === projectId && p.workspaceId === workspaceId);
    if (!project) throw new Error("Project not found");
    Object.assign(project, stripImmutableFields(updates), { updatedAt: new Date().toISOString() });
    this.save();
    return project;
  }

  public deleteProject(projectId: string, workspaceId: string): boolean {
    const initialLen = this.data.projects.length;
    this.data.projects = this.data.projects.filter((p) => !(p.id === projectId && p.workspaceId === workspaceId));
    const deleted = this.data.projects.length < initialLen;
    if (deleted) {
      // Cascade unlinks and associated milestone cleanups
      if (this.data.milestones) {
        this.data.milestones = this.data.milestones.filter((m) => !(m.projectId === projectId && m.workspaceId === workspaceId));
      }
      if (this.data.content_items) {
        this.data.content_items.forEach((c) => {
          if (c.workspaceId === workspaceId && c.projectId === projectId) {
            delete c.projectId;
          }
        });
      }
      if (this.data.assets) {
        this.data.assets.forEach((a) => {
          if (a.workspaceId === workspaceId && a.projectId === projectId) {
            delete a.projectId;
          }
        });
      }
      if (this.data.radar_signals) {
        this.data.radar_signals.forEach((s) => {
          if (s.workspaceId === workspaceId && s.affectedEntity && s.affectedEntity.id === projectId) {
            s.status = 'dismissed';
          }
        });
      }
      this.save();
    }
    return deleted;
  }

  public addTask(workspaceId: string, projectId: string | undefined, taskData: { text?: string; priority?: TaskPriority; deadline?: string; category?: string; assignedTo?: string; releaseId?: string }): TaskItem {
    return this.createTask(workspaceId, {
      text: taskData.text || "New Task",
      projectId,
      priority: taskData.priority,
      deadline: taskData.deadline,
      category: taskData.category,
      assignedTo: taskData.assignedTo,
    });
  }

  // --- Assets ---
  public getAssets(workspaceId: string, options?: { includeArchived?: boolean }): AssetRecord[] {
    const includeArchived = Boolean(options?.includeArchived);
    return this.data.assets
      .filter((a) => a.workspaceId === workspaceId && (includeArchived || a.archived !== true))
      .map(sanitizeAssetRecord);
  }

  public getInternalAssetById(assetId: string, workspaceId?: string): AssetRecord | undefined {
    return (this.data.assets || []).find(
      (a) => a.id === assetId && (!workspaceId || a.workspaceId === workspaceId)
    );
  }

  private isAssetReferencedInProduction(assetId: string, workspaceId: string): boolean {
    const jobs = (this.data.production_jobs || []).some(
      (j) =>
        j.workspaceId === workspaceId &&
        (j.sourceAudioAssetId === assetId || (j as any).metadata?.sourceAudioAssetId === assetId)
    );
    if (jobs) return true;
    return (this.data.creative_requests || []).some(
      (r) =>
        r.workspaceId === workspaceId &&
        (r.sourceAudioAssetId === assetId ||
          (Array.isArray(r.assetIds) && r.assetIds.includes(assetId)) ||
          (r as any).metadata?.sourceAudioAssetId === assetId)
    );
  }

  public createAsset(workspaceId: string, assetData: Omit<AssetRecord, "id" | "workspaceId" | "createdAt">): AssetRecord {
    const asset: AssetRecord = {
      id: "ast_" + crypto.randomUUID().substring(0, 8),
      workspaceId,
      visibility: "workspace_shared",
      ...assetData,
      tags: assetData.tags || [],
      createdAt: new Date().toISOString(),
    };
    this.data.assets.unshift(asset);
    this.save();
    return sanitizeAssetRecord(asset);
  }

  public updateAsset(
    assetId: string,
    workspaceId: string,
    updates: Partial<AssetRecord>
  ): AssetRecord | null {
    const asset = (this.data.assets || []).find(
      (a) => a.id === assetId && a.workspaceId === workspaceId
    );
    if (!asset) return null;

    if (updates.name !== undefined) asset.name = updates.name;
    if (updates.title !== undefined) asset.title = updates.title;
    if (updates.category !== undefined) asset.category = updates.category;
    if (updates.url !== undefined) asset.url = updates.url;
    if (updates.dimensions !== undefined) asset.dimensions = updates.dimensions;
    if (updates.tags !== undefined) asset.tags = updates.tags;
    if (updates.projectId !== undefined) asset.projectId = updates.projectId;
    if (updates.releaseId !== undefined) asset.releaseId = updates.releaseId;
    if (updates.folderId !== undefined) asset.folderId = updates.folderId;
    if (updates.folderName !== undefined) asset.folderName = updates.folderName;
    if (updates.archived !== undefined) asset.archived = updates.archived;
    if (updates.metadata && typeof updates.metadata === "object") {
      asset.metadata = {
        ...(asset.metadata || {}),
        ...updates.metadata,
      };
    }

    this.save();
    return sanitizeAssetRecord(asset);
  }

  private syncPrimaryTrackToReleaseLegacyFields(release: ReleaseRecord): void {
    const tracks = Array.isArray(release.tracks) ? [...release.tracks].sort((a, b) => a.trackNumber - b.trackNumber) : [];
    release.tracks = tracks.map((t, idx) => ({ ...t, trackNumber: idx + 1 }));
    const primary = release.tracks[0];
    if (primary) {
      release.masterAudioAssetId = primary.assetId;
      release.masterAudioName = primary.fileName;
      release.masterAudioMimeType = primary.mimeType;
      release.masterAudioFormat = primary.format;
      release.masterAudioSizeBytes = primary.sizeBytes;
      release.masterAudioSha256 = primary.sha256;
      release.masterAudioUploadedAt = primary.uploadedAt;
      release.audioAssetId = primary.assetId;
      delete release.audioUrl;
    } else {
      delete release.masterAudioAssetId;
      delete release.masterAudioName;
      delete release.masterAudioMimeType;
      delete release.masterAudioFormat;
      delete release.masterAudioSizeBytes;
      delete release.masterAudioSha256;
      delete release.masterAudioUploadedAt;
      delete release.audioAssetId;
      delete release.audioUrl;
    }
  }

  public attachReleaseMasterAudio(
    workspaceId: string,
    releaseId: string,
    assetInput: Omit<AssetRecord, "id" | "workspaceId" | "createdAt"> & { formatLabel?: string }
  ): { asset: AssetRecord; release: ReleaseRecord; supersededAssetId?: string; track?: ReleaseTrackRecord } {
    const release = (this.data.releases || []).find((r) => r.id === releaseId && r.workspaceId === workspaceId);
    if (!release) throw new Error("Release not found");

    const tracks = Array.isArray(release.tracks) ? [...release.tracks].sort((a, b) => a.trackNumber - b.trackNumber) : [];
    const primaryTrack = tracks[0];
    if (primaryTrack) {
      const res = this.attachReleaseTrackAudio(
        workspaceId,
        releaseId,
        {
          trackId: primaryTrack.id,
          trackNumber: 1,
          title: primaryTrack.title || release.title || assetInput.name,
        },
        assetInput
      );
      return {
        asset: res.asset,
        release: res.release,
        supersededAssetId: res.supersededAssetId,
        track: res.track,
      };
    }

    const res = this.attachReleaseTrackAudio(
      workspaceId,
      releaseId,
      {
        trackNumber: 1,
        title: release.title || assetInput.name.replace(/\.[^/.]+$/, ""),
      },
      assetInput
    );
    return {
      asset: res.asset,
      release: res.release,
      supersededAssetId: res.supersededAssetId,
      track: res.track,
    };
  }

  public attachReleaseTrackAudio(
    workspaceId: string,
    releaseId: string,
    trackInput: {
      trackId?: string;
      trackNumber?: number;
      title?: string;
      isrc?: string;
      durationSeconds?: number;
    },
    assetInput: Omit<AssetRecord, "id" | "workspaceId" | "createdAt"> & { formatLabel?: string }
  ): { asset: AssetRecord; release: ReleaseRecord; track: ReleaseTrackRecord; supersededAssetId?: string } {
    const release = (this.data.releases || []).find((r) => r.id === releaseId && r.workspaceId === workspaceId);
    if (!release) throw new Error("Release not found");

    const now = new Date().toISOString();
    const newAssetId = "ast_" + crypto.randomUUID().substring(0, 8);
    const { formatLabel, ...restAsset } = assetInput;

    const newAsset: AssetRecord = {
      ...restAsset,
      id: newAssetId,
      workspaceId,
      releaseId,
      projectId: release.projectId || restAsset.projectId,
      category: "audio",
      assetKind: "master_audio",
      visibility: "workspace_private",
      isMasterAudio: true,
      url: `/api/workspaces/${encodeURIComponent(workspaceId)}/audio/${encodeURIComponent(newAssetId)}/access-token`,
      tags: restAsset.tags || ["master-audio", release.title],
      createdAt: now,
    };

    const existingTracks = Array.isArray(release.tracks) ? [...release.tracks] : [];
    const replacingIdx = trackInput.trackId
      ? existingTracks.findIndex((t) => t.id === trackInput.trackId)
      : existingTracks.length === 0 && (release.masterAudioAssetId || release.audioAssetId)
      ? 0
      : -1;

    let prevAssetId: string | undefined;
    if (replacingIdx >= 0 && existingTracks[replacingIdx]) {
      prevAssetId = existingTracks[replacingIdx].assetId;
    } else if (trackInput.trackNumber === 1 && !trackInput.trackId && existingTracks.length === 0) {
      prevAssetId = release.masterAudioAssetId || release.audioAssetId;
    }

    let supersededAssetId: string | undefined;
    if (prevAssetId && prevAssetId !== newAssetId) {
      const prevAsset = (this.data.assets || []).find((a) => a.id === prevAssetId && a.workspaceId === workspaceId);
      if (prevAsset) {
        supersededAssetId = prevAsset.id;
        if (this.isAssetReferencedInProduction(prevAsset.id, workspaceId)) {
          prevAsset.archived = true;
          prevAsset.archivedAt = now;
          prevAsset.supersededByAssetId = newAssetId;
        } else {
          this.data.assets = (this.data.assets || []).filter((a) => a.id !== prevAsset.id);
          deletePrivateAudioFile(prevAsset.storageKey);
        }
      }
    }

    this.data.assets.unshift(newAsset);

    const fmtLabel =
      formatLabel || (newAsset.fileExtension ? newAsset.fileExtension.replace(/^\./, "").toUpperCase() : "AUDIO");
    const cleanTitle =
      String(trackInput.title || "").trim() ||
      (replacingIdx >= 0 ? existingTracks[replacingIdx].title : "") ||
      newAsset.name.replace(/\.[^/.]+$/, "") ||
      release.title;

    const newTrack: ReleaseTrackRecord = {
      id: replacingIdx >= 0 ? existingTracks[replacingIdx].id : `trk_${crypto.randomUUID().substring(0, 8)}`,
      trackNumber:
        replacingIdx >= 0
          ? existingTracks[replacingIdx].trackNumber
          : typeof trackInput.trackNumber === "number" && trackInput.trackNumber >= 1
          ? Math.round(trackInput.trackNumber)
          : existingTracks.length + 1,
      title: cleanTitle,
      assetId: newAsset.id,
      fileName: newAsset.name,
      mimeType: newAsset.mimeType,
      format: fmtLabel,
      sizeBytes: Number(newAsset.size || 0),
      sha256: String(newAsset.sha256 || ""),
      uploadedAt: now,
      ...(typeof trackInput.durationSeconds === "number" && trackInput.durationSeconds > 0
        ? { durationSeconds: trackInput.durationSeconds }
        : replacingIdx >= 0 && existingTracks[replacingIdx].durationSeconds
        ? { durationSeconds: existingTracks[replacingIdx].durationSeconds }
        : {}),
      ...(typeof trackInput.isrc === "string" && trackInput.isrc.trim()
        ? { isrc: trackInput.isrc.trim().slice(0, 32) }
        : replacingIdx >= 0 && existingTracks[replacingIdx].isrc
        ? { isrc: existingTracks[replacingIdx].isrc }
        : {}),
    };

    if (replacingIdx >= 0) {
      existingTracks[replacingIdx] = newTrack;
    } else {
      existingTracks.push(newTrack);
    }

    release.tracks = existingTracks;
    this.syncPrimaryTrackToReleaseLegacyFields(release);
    release.updatedAt = now;
    this.save();

    return {
      asset: sanitizeAssetRecord(newAsset),
      release,
      track: release.tracks.find((t) => t.id === newTrack.id) || newTrack,
      supersededAssetId,
    };
  }

  public updateReleaseTrack(
    workspaceId: string,
    releaseId: string,
    trackId: string,
    patch: { title?: string; isrc?: string; durationSeconds?: number; trackNumber?: number; explicitContent?: 'clean' | 'explicit' | 'unknown' }
  ): ReleaseRecord {
    const release = (this.data.releases || []).find((r) => r.id === releaseId && r.workspaceId === workspaceId);
    if (!release) throw new Error("Release not found");
    const tracks = Array.isArray(release.tracks) ? [...release.tracks] : [];
    const idx = tracks.findIndex((t) => t.id === trackId);
    if (idx === -1) throw new Error("Track not found on this release");

    const updated = { ...tracks[idx] };
    if (typeof patch.title === "string" && patch.title.trim()) {
      updated.title = patch.title.trim().slice(0, 140);
    }
    if (typeof patch.isrc === "string") {
      updated.isrc = patch.isrc.trim().slice(0, 32) || undefined;
    }
    if (patch.explicitContent === "clean" || patch.explicitContent === "explicit" || patch.explicitContent === "unknown") {
      updated.explicitContent = patch.explicitContent;
    }
    if (typeof patch.durationSeconds === "number" && Number.isFinite(patch.durationSeconds) && patch.durationSeconds > 0) {
      updated.durationSeconds = Math.round(patch.durationSeconds);
    }
    tracks[idx] = updated;

    if (typeof patch.trackNumber === "number" && Number.isFinite(patch.trackNumber) && patch.trackNumber >= 1) {
      const targetIdx = Math.max(0, Math.min(tracks.length - 1, Math.round(patch.trackNumber) - 1));
      const [moved] = tracks.splice(idx, 1);
      tracks.splice(targetIdx, 0, moved);
    }

    release.tracks = tracks.map((t, i) => ({ ...t, trackNumber: i + 1 }));
    this.syncPrimaryTrackToReleaseLegacyFields(release);
    release.updatedAt = new Date().toISOString();
    this.save();
    return release;
  }

  public reorderReleaseTracks(workspaceId: string, releaseId: string, orderedTrackIds: string[]): ReleaseRecord {
    const release = (this.data.releases || []).find((r) => r.id === releaseId && r.workspaceId === workspaceId);
    if (!release) throw new Error("Release not found");
    const tracks = Array.isArray(release.tracks) ? [...release.tracks] : [];
    const byId = new Map(tracks.map((t) => [t.id, t]));
    const reordered: ReleaseTrackRecord[] = [];
    for (const id of orderedTrackIds) {
      const match = byId.get(id);
      if (match) {
        reordered.push(match);
        byId.delete(id);
      }
    }
    for (const leftover of tracks) {
      if (byId.has(leftover.id)) {
        reordered.push(leftover);
      }
    }
    release.tracks = reordered.map((t, i) => ({ ...t, trackNumber: i + 1 }));
    this.syncPrimaryTrackToReleaseLegacyFields(release);
    release.updatedAt = new Date().toISOString();
    this.save();
    return release;
  }

  public removeReleaseTrack(
    workspaceId: string,
    releaseId: string,
    trackId: string
  ): { release: ReleaseRecord; removedAssetId?: string; archived?: boolean } {
    const release = (this.data.releases || []).find((r) => r.id === releaseId && r.workspaceId === workspaceId);
    if (!release) throw new Error("Release not found");
    const tracks = Array.isArray(release.tracks) ? [...release.tracks] : [];
    const idx = tracks.findIndex((t) => t.id === trackId);
    if (idx === -1) throw new Error("Track not found on this release");

    const now = new Date().toISOString();
    const targetAssetId = tracks[idx].assetId;
    let archived = false;

    if (targetAssetId) {
      const existing = (this.data.assets || []).find((a) => a.id === targetAssetId && a.workspaceId === workspaceId);
      if (existing) {
        if (this.isAssetReferencedInProduction(existing.id, workspaceId)) {
          existing.archived = true;
          existing.archivedAt = now;
          archived = true;
        } else {
          this.data.assets = (this.data.assets || []).filter((a) => a.id !== existing.id);
          deletePrivateAudioFile(existing.storageKey);
        }
      }
    }

    tracks.splice(idx, 1);
    release.tracks = tracks.map((t, i) => ({ ...t, trackNumber: i + 1 }));
    this.syncPrimaryTrackToReleaseLegacyFields(release);
    release.updatedAt = now;
    this.save();
    return { release, removedAssetId: targetAssetId, archived };
  }

  public unlinkReleaseMasterAudio(workspaceId: string, releaseId: string): { release: ReleaseRecord; removedAssetId?: string; archived?: boolean } {
    const release = (this.data.releases || []).find((r) => r.id === releaseId && r.workspaceId === workspaceId);
    if (!release) throw new Error("Release not found");

    const now = new Date().toISOString();
    const tracks = Array.isArray(release.tracks) ? [...release.tracks] : [];
    const targetAssetId = release.masterAudioAssetId || release.audioAssetId || tracks[0]?.assetId;
    let archived = false;

    if (tracks.length > 0 && targetAssetId) {
      const targetTrack = tracks.find((t) => t.assetId === targetAssetId) || tracks[0];
      if (targetTrack) {
        return this.removeReleaseTrack(workspaceId, releaseId, targetTrack.id);
      }
    }

    if (targetAssetId) {
      const existing = (this.data.assets || []).find((a) => a.id === targetAssetId && a.workspaceId === workspaceId);
      if (existing) {
        if (this.isAssetReferencedInProduction(existing.id, workspaceId)) {
          existing.archived = true;
          existing.archivedAt = now;
          archived = true;
        } else {
          this.data.assets = (this.data.assets || []).filter((a) => a.id !== existing.id);
          deletePrivateAudioFile(existing.storageKey);
        }
      }
    }

    delete release.masterAudioAssetId;
    delete release.masterAudioName;
    delete release.masterAudioMimeType;
    delete release.masterAudioFormat;
    delete release.masterAudioSizeBytes;
    delete release.masterAudioSha256;
    delete release.masterAudioUploadedAt;
    delete release.audioAssetId;
    delete release.audioUrl;
    release.tracks = [];
    release.updatedAt = now;

    this.save();
    return { release, removedAssetId: targetAssetId, archived };
  }

  public attachUploadedReleaseCover(
    workspaceId: string,
    releaseId: string,
    assetInput: Omit<AssetRecord, "id" | "workspaceId" | "createdAt">,
    coverMetadata: ReleaseCoverMetadata
  ): { asset: AssetRecord; release: ReleaseRecord; replacedAssetId?: string } {
    const release = (this.data.releases || []).find((r) => r.id === releaseId && r.workspaceId === workspaceId);
    if (!release) throw new Error("Release not found");

    const now = new Date().toISOString();
    const newId = "ast_" + crypto.randomUUID().substring(0, 8);
    const newAsset: AssetRecord = {
      ...assetInput,
      id: newId,
      workspaceId,
      releaseId,
      projectId: release.projectId || assetInput.projectId,
      category: "cover",
      assetKind: "cover",
      visibility: "workspace_shared",
      tags: assetInput.tags || ["cover-artwork", release.title],
      createdAt: now,
    };

    let replacedAssetId: string | undefined;
    if (release.coverAssetId) {
      const prevCover = (this.data.assets || []).find(
        (a) => a.id === release.coverAssetId && a.workspaceId === workspaceId
      );
      if (prevCover) {
        replacedAssetId = prevCover.id;
        if (this.isAssetReferencedInProduction(prevCover.id, workspaceId)) {
          prevCover.archived = true;
          prevCover.archivedAt = now;
          prevCover.supersededByAssetId = newId;
        } else {
          this.data.assets = (this.data.assets || []).filter((a) => a.id !== prevCover.id);
          if (prevCover.storageKey) deleteStoredCoverFile(prevCover.storageKey);
        }
      }
    }

    this.data.assets.unshift(newAsset);
    release.coverAssetId = newAsset.id;
    release.coverUrl = newAsset.url;
    release.coverStatus = "approved";
    release.coverMetadata = {
      ...coverMetadata,
      source: "uploaded",
      updatedAt: now,
    };
    release.updatedAt = now;
    this.save();

    return {
      asset: sanitizeAssetRecord(newAsset),
      release,
      replacedAssetId,
    };
  }

  public attachExistingCoverAssetToRelease(
    workspaceId: string,
    releaseId: string,
    assetId: string,
    overrides?: {
      storedUrl?: string;
      storedStorageKey?: string;
      storedSha256?: string;
      storedSizeBytes?: number;
      coverMetadata?: Partial<ReleaseCoverMetadata>;
    }
  ): { asset: AssetRecord; release: ReleaseRecord; replacedAssetId?: string } {
    const release = (this.data.releases || []).find(
      (r) => r.id === releaseId && r.workspaceId === workspaceId
    );
    if (!release) {
      throw Object.assign(new Error("Release not found in this workspace"), { statusCode: 404 });
    }
    if (release.status === "cancelled" || release.archived) {
      throw Object.assign(
        new Error("Cannot attach cover artwork to a cancelled or archived release."),
        { statusCode: 409, code: "CANCELLED_RELEASE_COVER_BLOCKED" }
      );
    }

    const asset = (this.data.assets || []).find(
      (a) => a.id === assetId && a.workspaceId === workspaceId
    );
    if (!asset || !isEligibleDroppedMusicCoverAsset(asset)) {
      throw Object.assign(
        new Error("Selected asset is not an available dropped music cover artwork in this workspace."),
        { statusCode: 400, code: "INVALID_DROPPED_COVER_ASSET" }
      );
    }

    const claimingRelease = (this.data.releases || []).find(
      (r) =>
        r.workspaceId === workspaceId &&
        r.id !== releaseId &&
        !r.archived &&
        r.status !== "cancelled" &&
        r.coverAssetId === asset.id
    );
    if (claimingRelease) {
      throw Object.assign(
        new Error(`This dropped cover artwork is already attached to "${claimingRelease.title}".`),
        { statusCode: 409, code: "COVER_ASSET_ALREADY_ASSIGNED" }
      );
    }

    const now = new Date().toISOString();
    let replacedAssetId: string | undefined;
    if (release.coverAssetId && release.coverAssetId !== asset.id) {
      const prevCover = (this.data.assets || []).find(
        (a) => a.id === release.coverAssetId && a.workspaceId === workspaceId
      );
      if (prevCover) {
        replacedAssetId = prevCover.id;
        if (this.isAssetReferencedInProduction(prevCover.id, workspaceId)) {
          prevCover.archived = true;
          prevCover.archivedAt = now;
          prevCover.supersededByAssetId = asset.id;
        } else {
          this.data.assets = (this.data.assets || []).filter((a) => a.id !== prevCover.id);
          if (prevCover.storageKey) deleteStoredCoverFile(prevCover.storageKey);
        }
      }
    }

    if (overrides?.storedUrl) asset.url = overrides.storedUrl;
    if (overrides?.storedStorageKey) asset.storageKey = overrides.storedStorageKey;
    if (overrides?.storedSha256) asset.sha256 = overrides.storedSha256;
    if (typeof overrides?.storedSizeBytes === "number" && overrides.storedSizeBytes > 0) {
      asset.size = overrides.storedSizeBytes;
    }

    asset.releaseId = releaseId;
    asset.projectId = release.projectId || asset.projectId;
    asset.category = "cover";
    asset.assetKind = "cover";
    asset.visibility = "workspace_shared";
    asset.metadata = {
      ...(asset.metadata || {}),
      releaseId,
      releaseTitle: release.title,
      attachedAsReleaseCoverAt: now,
    };

    const dimParts = String(asset.dimensions || "")
      .toLowerCase()
      .split("x")
      .map((n) => parseInt(n.trim(), 10));
    const parsedWidth =
      overrides?.coverMetadata?.width || (Number.isFinite(dimParts[0]) && dimParts[0] > 0 ? dimParts[0] : 3000);
    const parsedHeight =
      overrides?.coverMetadata?.height || (Number.isFinite(dimParts[1]) && dimParts[1] > 0 ? dimParts[1] : 3000);
    const meetsSquareMaster =
      overrides?.coverMetadata?.meetsSquareMaster ??
      (parsedWidth >= 3000 && parsedHeight >= 3000 && parsedWidth === parsedHeight);

    release.coverAssetId = asset.id;
    release.coverUrl = asset.url;
    release.coverStatus = "approved";
    release.coverMetadata = {
      width: parsedWidth,
      height: parsedHeight,
      aspectRatio:
        overrides?.coverMetadata?.aspectRatio ||
        Math.round((parsedWidth / Math.max(1, parsedHeight)) * 100) / 100,
      format:
        overrides?.coverMetadata?.format ||
        (String(asset.mimeType || "").includes("jpeg") ? "JPEG" : "PNG"),
      mimeType: overrides?.coverMetadata?.mimeType || asset.mimeType || "image/png",
      sizeBytes: overrides?.coverMetadata?.sizeBytes || asset.size || 0,
      warnings: overrides?.coverMetadata?.warnings || [],
      meetsSquareMaster,
      source: "commissioned",
      updatedAt: now,
    };
    release.updatedAt = now;
    this.save();

    return {
      asset: sanitizeAssetRecord(asset),
      release,
      replacedAssetId,
    };
  }

  public deleteAsset(assetId: string, workspaceId: string): boolean {
    const existing = (this.data.assets || []).find((a) => a.id === assetId && a.workspaceId === workspaceId);
    if (!existing) return false;

    const now = new Date().toISOString();
    if (existing.isMasterAudio && this.isAssetReferencedInProduction(assetId, workspaceId)) {
      existing.archived = true;
      existing.archivedAt = now;
    } else {
      this.data.assets = this.data.assets.filter((a) => !(a.id === assetId && a.workspaceId === workspaceId));
      if (existing.storageKey) {
        if (existing.category === "cover" || existing.assetKind === "cover") {
          deleteStoredCoverFile(existing.storageKey);
        } else {
          deletePrivateAudioFile(existing.storageKey);
        }
      }
    }

    // Unlink from releases
    if (this.data.releases) {
      this.data.releases.forEach((r) => {
        if (r.workspaceId === workspaceId) {
          if (r.coverAssetId === assetId) {
            delete r.coverAssetId;
            delete r.coverUrl;
            delete r.coverMetadata;
            r.coverStatus = "not_requested";
          }
          if (Array.isArray(r.tracks)) {
            const nextTracks = r.tracks.filter((t) => t.assetId !== assetId);
            if (nextTracks.length !== r.tracks.length) {
              r.tracks = nextTracks.map((t, idx) => ({ ...t, trackNumber: idx + 1 }));
              this.syncPrimaryTrackToReleaseLegacyFields(r);
            }
          }
          if (r.audioAssetId === assetId || r.masterAudioAssetId === assetId) {
            delete r.audioAssetId;
            delete r.audioUrl;
            delete r.masterAudioAssetId;
            delete r.masterAudioName;
            delete r.masterAudioMimeType;
            delete r.masterAudioFormat;
            delete r.masterAudioSizeBytes;
            delete r.masterAudioSha256;
            delete r.masterAudioUploadedAt;
          }
        }
      });
    }
    // Unlink from campaigns
    if (this.data.campaigns) {
      this.data.campaigns.forEach((c) => {
        if (c.workspaceId === workspaceId && c.heroAssetId === assetId) {
          delete c.heroAssetId;
          delete c.heroAssetUrl;
        }
      });
    }
    // Unlink from content items
    if (this.data.content_items) {
      this.data.content_items.forEach((c) => {
        if (c.workspaceId === workspaceId) {
          if (c.assetId === assetId) delete c.assetId;
          if (Array.isArray(c.assetIds)) {
            c.assetIds = c.assetIds.filter((id) => id !== assetId);
          }
        }
      });
    }
    // Unlink from products
    if (this.data.products) {
      this.data.products.forEach((p) => {
        if (p.workspaceId === workspaceId && Array.isArray(p.assetIds)) {
          p.assetIds = p.assetIds.filter((id) => id !== assetId);
        }
      });
    }
    // Unlink from creative memory items
    if (this.data.creative_memory_items) {
      this.data.creative_memory_items.forEach((m) => {
        if (m.workspaceId === workspaceId && m.assetReferenceId === assetId) {
          delete m.assetReferenceId;
          delete m.assetReferenceName;
          delete m.assetReferenceUrl;
        }
      });
    }
    this.save();
    return true;
  }

  // --- Releases ---
  public getAllWorkspaces(): WorkspaceRecord[] {
    return this.data.workspaces || [];
  }

  public getAllReleases(): ReleaseRecord[] {
    return this.data.releases || [];
  }

  public getReleases(workspaceId: string, options?: { includeArchived?: boolean }): ReleaseRecord[] {
    const includeArchived = Boolean(options?.includeArchived);
    return this.data.releases.filter(
      (r) =>
        r.workspaceId === workspaceId &&
        (includeArchived || (r.archived !== true && r.status !== "archived"))
    );
  }

  public getReleaseByIdGlobal(releaseId: string): ReleaseRecord | undefined {
    return (this.data.releases || []).find((r) => r.id === releaseId);
  }

  public setReleaseCampaignPackage(releaseId: string, workspaceId: string, pkg: any): ReleaseRecord {
    const release = (this.data.releases || []).find(
      (r) => r.id === releaseId && r.workspaceId === workspaceId
    );
    if (!release) throw new Error("Release not found");
    release.campaignPackage = pkg;
    release.updatedAt = new Date().toISOString();
    this.save();
    return release;
  }

  public setReleaseCampaignActivation(
    releaseId: string,
    workspaceId: string,
    activation: ReleaseRecord["campaignActivation"]
  ): ReleaseRecord {
    const release = (this.data.releases || []).find(
      (r) => r.id === releaseId && r.workspaceId === workspaceId
    );
    if (!release) throw new Error("Release not found");
    release.campaignActivation = activation;
    release.updatedAt = new Date().toISOString();
    this.save();
    return release;
  }

  private buildUniqueReleasePublicSlug(title: string, workspaceId: string, excludeReleaseId?: string): string {
    const base =
      String(title || "release")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 56) || "release";
    let candidate = base;
    let counter = 2;
    while (
      (this.data.releases || []).some(
        (r) => r.id !== excludeReleaseId && (r.publicSlug || "").toLowerCase() === candidate
      )
    ) {
      candidate = `${base}-${counter}`;
      counter += 1;
    }
    return candidate;
  }

  public createRelease(workspaceId: string, releaseData: Omit<ReleaseRecord, "id" | "workspaceId" | "createdAt" | "updatedAt">): ReleaseRecord {
    const allowedStatuses = new Set(["draft", "planning", "scheduled", "ready", "ready-to-distribute", "in_production", "in-production", "rollout_active", "postponed", "released", "cancelled"]);
    if (releaseData.status && !allowedStatuses.has(releaseData.status)) {
      throw new Error(`Invalid release status: ${releaseData.status}`);
    }
    const validatedDate = validateReleaseDateInput(releaseData.releaseDate);
    if (validatedDate.ok === false && "error" in validatedDate) {
      throw new Error(validatedDate.error);
    }
    const safeReleaseDate =
      validatedDate.value || new Date(Date.now() + 30 * 86400000).toISOString().split("T")[0];
    const normalizedType = normalizeReleaseType(releaseData.releaseType);

    let verifiedCoverUrl = releaseData.coverUrl;
    let verifiedCoverAssetId = releaseData.coverAssetId;
    if (verifiedCoverAssetId && !verifiedCoverUrl) {
      const linkedAsset = (this.data.assets || []).find(
        (a) =>
          a.id === verifiedCoverAssetId &&
          a.workspaceId === workspaceId &&
          a.archived !== true &&
          (a as any).status !== "needs_revision" &&
          (a as any).status !== "in_review"
      );
      if (linkedAsset?.url) {
        verifiedCoverUrl = linkedAsset.url;
      } else {
        verifiedCoverAssetId = undefined;
      }
    }

    let verifiedAudioAssetId = releaseData.audioAssetId;
    if (verifiedAudioAssetId) {
      const audioAsset = (this.data.assets || []).find(
        (a) => a.id === verifiedAudioAssetId && a.workspaceId === workspaceId && a.archived !== true && a.category === "audio"
      );
      if (!audioAsset) {
        verifiedAudioAssetId = undefined;
      }
    }

    const normalizedPrimaryGenre = String(
      releaseData.primaryGenre || releaseData.genre || ""
    ).trim();
    const normalizedSecondaryGenres = Array.from(
      new Set(
        (Array.isArray(releaseData.secondaryGenres)
          ? releaseData.secondaryGenres
          : Array.isArray(releaseData.subgenres)
          ? releaseData.subgenres
          : []
        )
          .map((g) => String(g || "").trim())
          .filter((g) => g && g.toLowerCase() !== normalizedPrimaryGenre.toLowerCase())
      )
    );

    const releaseId = "rel_" + crypto.randomUUID().substring(0, 8);
    const mergedSmartLinks: Record<string, string> = { ...(releaseData.smartLinks || {}) };
    const mergedDspLinks: NonNullable<ReleaseRecord["dspLinks"]> = {
      ...(releaseData.dspLinks || {}),
    };
    const resolvedPreSaveUrl = String(
      releaseData.preSaveUrl || releaseData.preSaveLink || mergedSmartLinks.presave || ""
    ).trim() || undefined;
    const resolvedSmartLinkUrl = String(
      releaseData.smartLinkUrl || releaseData.streamingLink || mergedSmartLinks.custom || ""
    ).trim() || undefined;
    if (mergedDspLinks.spotify && !mergedSmartLinks.spotify) mergedSmartLinks.spotify = mergedDspLinks.spotify;
    else if (mergedSmartLinks.spotify && !mergedDspLinks.spotify) mergedDspLinks.spotify = mergedSmartLinks.spotify;
    if (mergedDspLinks.appleMusic && !mergedSmartLinks.appleMusic) mergedSmartLinks.appleMusic = mergedDspLinks.appleMusic;
    else if (mergedSmartLinks.appleMusic && !mergedDspLinks.appleMusic) mergedDspLinks.appleMusic = mergedSmartLinks.appleMusic;
    if (mergedDspLinks.youtube && !mergedSmartLinks.youtube) mergedSmartLinks.youtube = mergedDspLinks.youtube;
    else if ((mergedSmartLinks.youtube || mergedSmartLinks.youtubeMusic) && !mergedDspLinks.youtube) mergedDspLinks.youtube = mergedSmartLinks.youtube || mergedSmartLinks.youtubeMusic;
    if (mergedDspLinks.audiomack && !mergedSmartLinks.audiomack) mergedSmartLinks.audiomack = mergedDspLinks.audiomack;
    else if (mergedSmartLinks.audiomack && !mergedDspLinks.audiomack) mergedDspLinks.audiomack = mergedSmartLinks.audiomack;
    if (mergedDspLinks.boomplay && !mergedSmartLinks.boomplay) mergedSmartLinks.boomplay = mergedDspLinks.boomplay;
    else if (mergedSmartLinks.boomplay && !mergedDspLinks.boomplay) mergedDspLinks.boomplay = mergedSmartLinks.boomplay;
    if (resolvedPreSaveUrl) mergedSmartLinks.presave = resolvedPreSaveUrl;
    if (resolvedSmartLinkUrl && !mergedSmartLinks.custom) mergedSmartLinks.custom = resolvedSmartLinkUrl;

    const release: ReleaseRecord = {
      id: releaseId,
      workspaceId,
      ...releaseData,
      genre: normalizedPrimaryGenre || releaseData.genre || "Afro-Fusion",
      primaryGenre: normalizedPrimaryGenre || releaseData.genre || "Afro-Fusion",
      secondaryGenres: normalizedSecondaryGenres,
      releaseType: normalizedType,
      releaseDate: safeReleaseDate,
      coverUrl: verifiedCoverUrl,
      coverAssetId: verifiedCoverAssetId,
      audioAssetId: verifiedAudioAssetId,
      tracks: Array.isArray(releaseData.tracks) ? releaseData.tracks : [],
      featuredArtists: Array.isArray(releaseData.featuredArtists) ? releaseData.featuredArtists : [],
      subgenres: normalizedSecondaryGenres,
      targetPlatforms: Array.isArray(releaseData.targetPlatforms) ? releaseData.targetPlatforms : [],
      referenceImages: Array.isArray(releaseData.referenceImages) ? releaseData.referenceImages : [],
      distributionStatus:
        releaseData.distributionStatus ||
        (resolvedPreSaveUrl
          ? "submitted"
          : "not_submitted"),
      distributionPath: releaseData.distributionPath,
      distributionNotes: releaseData.distributionNotes,
      distributionRequestId: releaseData.distributionRequestId,
      preSaveUrl: resolvedPreSaveUrl,
      preSaveLink: resolvedPreSaveUrl || releaseData.preSaveLink,
      smartLinkUrl: resolvedSmartLinkUrl,
      streamingLink: resolvedSmartLinkUrl || releaseData.streamingLink || mergedDspLinks.spotify,
      dspLinks: mergedDspLinks,
      smartLinks: mergedSmartLinks,
      playlistPitches: Array.isArray(releaseData.playlistPitches) ? releaseData.playlistPitches : [],
      collaboratorCredits: Array.isArray(releaseData.collaboratorCredits) ? releaseData.collaboratorCredits : [],
      publicEnabled: Boolean(releaseData.publicEnabled),
      publicSlug:
        (typeof releaseData.publicSlug === "string" && releaseData.publicSlug.trim())
          ? this.buildUniqueReleasePublicSlug(releaseData.publicSlug, workspaceId, releaseId)
          : this.buildUniqueReleasePublicSlug(releaseData.title || releaseId, workspaceId, releaseId),
      coverStatus: verifiedCoverUrl ? "approved" : "not_requested",
      assetKitStatus: {},
      phases: releaseData.phases || [],
      checklist: releaseData.checklist || [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    this.data.releases.unshift(release);
    this.save();
    emitWorkspaceNotificationChange(workspaceId);
    return release;
  }

  public updateRelease(releaseId: string, workspaceId: string, updates: Partial<ReleaseRecord>): ReleaseRecord {
    const release = this.data.releases.find((r) => r.id === releaseId && r.workspaceId === workspaceId);
    if (!release) throw new Error("Release not found");
    const safeUpdates: Record<string, any> = stripImmutableFields(updates, [
      "coverStatus",
      "assetKitStatus",
      "previousReleaseDate",
      "rescheduledAt",
      "cancelledAt",
      "archived",
      "archivedAt",
      "archiveReason",
      "archivedBy",
      "masterAudioAssetId",
      "masterAudioName",
      "masterAudioMimeType",
      "masterAudioFormat",
      "masterAudioSizeBytes",
      "masterAudioSha256",
      "masterAudioUploadedAt",
      "tracks",
      "campaignPackage",
      "campaignActivation",
    ]);
    const now = new Date().toISOString();

    const allowedStatuses = new Set(["draft", "planning", "scheduled", "ready", "ready-to-distribute", "in_production", "in-production", "rollout_active", "postponed", "released", "cancelled", "archived"]);
    if (safeUpdates.status !== undefined && !allowedStatuses.has(safeUpdates.status)) {
      throw new Error(`Invalid release status: ${safeUpdates.status}`);
    }

    if (release.status === "cancelled" && safeUpdates.releaseDate !== undefined) {
      throw new Error("Cannot reschedule a cancelled release");
    }

    if (safeUpdates.releaseType !== undefined) {
      safeUpdates.releaseType = normalizeReleaseType(safeUpdates.releaseType);
    }

    if (safeUpdates.primaryGenre !== undefined || safeUpdates.genre !== undefined) {
      const nextPrimary = String(safeUpdates.primaryGenre ?? safeUpdates.genre ?? "").trim();
      if (nextPrimary) {
        safeUpdates.primaryGenre = nextPrimary;
        safeUpdates.genre = nextPrimary;
      }
    }

    if (safeUpdates.secondaryGenres !== undefined || safeUpdates.subgenres !== undefined) {
      const currentPrimary = String(safeUpdates.primaryGenre ?? safeUpdates.genre ?? release.primaryGenre ?? release.genre ?? "").trim().toLowerCase();
      const rawSec = Array.isArray(safeUpdates.secondaryGenres)
        ? safeUpdates.secondaryGenres
        : Array.isArray(safeUpdates.subgenres)
        ? safeUpdates.subgenres
        : [];
      const cleanSec = Array.from(
        new Set(
          rawSec
            .map((g: unknown) => String(g || "").trim())
            .filter((g: string) => g && g.toLowerCase() !== currentPrimary)
        )
      );
      safeUpdates.secondaryGenres = cleanSec;
      safeUpdates.subgenres = cleanSec;
    }

    if (safeUpdates.publicSlug !== undefined && typeof safeUpdates.publicSlug === "string") {
      safeUpdates.publicSlug = this.buildUniqueReleasePublicSlug(safeUpdates.publicSlug, workspaceId, releaseId);
    }

    // Bidirectional synchronization across distribution links, legacy streamingLink/preSaveLink, and smartLinks
    if (
      safeUpdates.preSaveUrl !== undefined ||
      safeUpdates.preSaveLink !== undefined ||
      safeUpdates.smartLinkUrl !== undefined ||
      safeUpdates.streamingLink !== undefined ||
      safeUpdates.dspLinks !== undefined ||
      safeUpdates.smartLinks !== undefined
    ) {
      const nextSmartLinks: Record<string, string> = {
        ...(release.smartLinks || {}),
        ...(safeUpdates.smartLinks && typeof safeUpdates.smartLinks === "object" ? safeUpdates.smartLinks : {}),
      };
      const nextDspLinks: NonNullable<ReleaseRecord["dspLinks"]> = {
        ...(release.dspLinks || {}),
        ...(safeUpdates.dspLinks && typeof safeUpdates.dspLinks === "object" ? safeUpdates.dspLinks : {}),
      };

      const dspPairMap: Array<[keyof NonNullable<ReleaseRecord["dspLinks"]>, string]> = [
        ["spotify", "spotify"],
        ["appleMusic", "appleMusic"],
        ["youtube", "youtube"],
        ["audiomack", "audiomack"],
        ["boomplay", "boomplay"],
      ];
      for (const [dspKey, smartKey] of dspPairMap) {
        const fromDsp = safeUpdates.dspLinks && typeof safeUpdates.dspLinks[dspKey] === "string" ? safeUpdates.dspLinks[dspKey].trim() : undefined;
        const fromSmart = safeUpdates.smartLinks && typeof safeUpdates.smartLinks[smartKey] === "string" ? safeUpdates.smartLinks[smartKey].trim() : undefined;
        if (fromDsp !== undefined) {
          if (fromDsp) {
            nextDspLinks[dspKey] = fromDsp;
            nextSmartLinks[smartKey] = fromDsp;
          } else {
            delete nextDspLinks[dspKey];
            delete nextSmartLinks[smartKey];
          }
        } else if (fromSmart !== undefined) {
          if (fromSmart) {
            nextSmartLinks[smartKey] = fromSmart;
            nextDspLinks[dspKey] = fromSmart;
          } else {
            delete nextSmartLinks[smartKey];
            delete nextDspLinks[dspKey];
          }
        }
      }
      for (const extraKey of ["deezer", "tidal", "distributorUrl"] as const) {
        if (safeUpdates.dspLinks && typeof safeUpdates.dspLinks[extraKey] === "string") {
          const v = safeUpdates.dspLinks[extraKey].trim();
          if (v) nextDspLinks[extraKey] = v;
          else delete nextDspLinks[extraKey];
        }
      }

      const incomingPreSave =
        safeUpdates.preSaveUrl !== undefined
          ? String(safeUpdates.preSaveUrl || "").trim()
          : safeUpdates.preSaveLink !== undefined
          ? String(safeUpdates.preSaveLink || "").trim()
          : safeUpdates.smartLinks?.presave !== undefined
          ? String(safeUpdates.smartLinks.presave || "").trim()
          : undefined;
      if (incomingPreSave !== undefined) {
        safeUpdates.preSaveUrl = incomingPreSave || undefined;
        safeUpdates.preSaveLink = incomingPreSave || undefined;
        if (incomingPreSave) nextSmartLinks.presave = incomingPreSave;
        else delete nextSmartLinks.presave;
      }

      const incomingSmart =
        safeUpdates.smartLinkUrl !== undefined
          ? String(safeUpdates.smartLinkUrl || "").trim()
          : safeUpdates.streamingLink !== undefined
          ? String(safeUpdates.streamingLink || "").trim()
          : safeUpdates.smartLinks?.custom !== undefined
          ? String(safeUpdates.smartLinks.custom || "").trim()
          : undefined;
      if (incomingSmart !== undefined) {
        safeUpdates.smartLinkUrl = incomingSmart || undefined;
        safeUpdates.streamingLink = incomingSmart || nextDspLinks.spotify || undefined;
        if (incomingSmart) nextSmartLinks.custom = incomingSmart;
        else delete nextSmartLinks.custom;
      } else if (!release.streamingLink && nextDspLinks.spotify) {
        safeUpdates.streamingLink = nextDspLinks.spotify;
      }

      safeUpdates.dspLinks = nextDspLinks;
      safeUpdates.smartLinks = nextSmartLinks;
    }

    if (safeUpdates.audioAssetId) {
      const linkedAudio = (this.data.assets || []).find(
        (a) => a.id === safeUpdates.audioAssetId && a.workspaceId === workspaceId && a.archived !== true && a.category === "audio"
      );
      if (!linkedAudio) {
        throw new Error("Referenced audio asset not found in this workspace");
      }
    }

    if (safeUpdates.coverAssetId && !safeUpdates.coverUrl) {
      const linkedAsset = (this.data.assets || []).find(
        (a) =>
          a.id === safeUpdates.coverAssetId &&
          a.workspaceId === workspaceId &&
          a.archived !== true &&
          (a as any).status !== "needs_revision" &&
          (a as any).status !== "in_review"
      );
      if (!linkedAsset) {
        throw new Error("Referenced cover asset not found or not yet approved in this workspace");
      }
      safeUpdates.coverUrl = linkedAsset.url;
    }

    if (safeUpdates.releaseDate !== undefined) {
      const dateCheck = validateReleaseDateInput(safeUpdates.releaseDate, { required: true });
      if (dateCheck.ok === false && "error" in dateCheck) {
        throw new Error(dateCheck.error);
      }
      const nextDate = dateCheck.value!;
      if (nextDate !== release.releaseDate) {
        const oldDate = release.releaseDate;
        safeUpdates.previousReleaseDate = oldDate;
        safeUpdates.rescheduledAt = now;
        const oldMs = oldDate ? Date.parse(`${oldDate}T00:00:00Z`) : NaN;
        const newMs = Date.parse(`${nextDate}T00:00:00Z`);
        const deltaDays =
          !Number.isNaN(oldMs) && !Number.isNaN(newMs)
            ? Math.round((newMs - oldMs) / 86400000)
            : 0;

        if (deltaDays !== 0 && Array.isArray(release.phases) && release.phases.length > 0) {
          safeUpdates.phases = release.phases.map((p: any) => {
            const isCompleted = p?.status === "completed" || p?.completed === true;
            if (isCompleted || !p?.targetDate) return p;
            return {
              ...p,
              targetDate: addDaysToIsoDate(p.targetDate, deltaDays) || p.targetDate,
            };
          });
        }
        if (deltaDays !== 0 && Array.isArray(release.checklist) && release.checklist.length > 0) {
          safeUpdates.checklist = release.checklist.map((item: any) => {
            if (item?.completed || item?.done || !item?.dueDate) return item;
            return {
              ...item,
              dueDate: addDaysToIsoDate(item.dueDate, deltaDays) || item.dueDate,
            };
          });
        }
        if (deltaDays !== 0 && Array.isArray(this.data.milestones)) {
          this.data.milestones.forEach((m: any) => {
            if (m.workspaceId !== workspaceId || m.releaseId !== releaseId) return;
            const isDone = m.completed === true || m.status === "achieved";
            if (isDone || !m.targetDate) return;
            const shifted = addDaysToIsoDate(m.targetDate, deltaDays);
            if (shifted) m.targetDate = shifted;
          });
        }
        if (deltaDays !== 0) {
          for (const proj of this.data.projects) {
            if (proj.workspaceId !== workspaceId || !Array.isArray(proj.tasks)) continue;
            for (const t of proj.tasks) {
              if (t.releaseId !== releaseId) continue;
              const isDone = t.completed === true || t.status === "completed";
              if (isDone) continue;
              if (t.deadline) {
                const shifted = addDaysToIsoDate(t.deadline, deltaDays);
                if (shifted) t.deadline = shifted;
              }
            }
          }
        }
        if (deltaDays !== 0 && release.campaignPackage && Array.isArray(release.campaignPackage.deliverables)) {
          const shiftedDeliverables = release.campaignPackage.deliverables.map((d: any) => {
            if (d?.artistStatus === "posted" || !d?.scheduledDate) return d;
            return {
              ...d,
              scheduledDate: addDaysToIsoDate(d.scheduledDate, deltaDays) || d.scheduledDate,
            };
          });
          const sortedShifted = shiftedDeliverables.map((d: any) => d.scheduledDate).sort();
          safeUpdates.campaignPackage = {
            ...release.campaignPackage,
            releaseDate: nextDate,
            earliestScheduledDate: sortedShifted[0] || release.campaignPackage.earliestScheduledDate,
            latestScheduledDate:
              sortedShifted[sortedShifted.length - 1] || release.campaignPackage.latestScheduledDate,
            deliverables: shiftedDeliverables,
            updatedAt: now,
          };

          const unpostedContentItemIds = new Set(
            shiftedDeliverables
              .filter((d: any) => d?.artistStatus !== "posted" && d?.deliveredContentItemId)
              .map((d: any) => String(d.deliveredContentItemId))
          );
          if (Array.isArray(this.data.content_items)) {
            this.data.content_items.forEach((item: any) => {
              if (item.workspaceId !== workspaceId || item.releaseId !== releaseId) return;
              if (item.status === "published" || !item.scheduledDate) return;
              const isCampaignItem =
                unpostedContentItemIds.has(item.id) ||
                Boolean(item.aiMetadata?.promptUsed?.startsWith(`release_campaign_package:${releaseId}:`));
              if (!isCampaignItem) return;
              const shiftedDate = addDaysToIsoDate(item.scheduledDate, deltaDays);
              if (shiftedDate) {
                item.scheduledDate = shiftedDate;
                item.updatedAt = now;
              }
            });
          }
        }
        if (release.status === "postponed" && !safeUpdates.status) {
          safeUpdates.status = "planning";
        }
      }
      safeUpdates.releaseDate = nextDate;
    }

    if (safeUpdates.status === "cancelled" && release.status !== "cancelled") {
      safeUpdates.cancelledAt = now;
      safeUpdates.publicEnabled = false;
    }

    if (safeUpdates.coverUrl && (!release.coverStatus || release.coverStatus === "not_requested")) {
      safeUpdates.coverStatus = "approved";
    }

    Object.assign(release, safeUpdates, { updatedAt: now });
    this.save();
    return release;
  }

  public inspectReleaseDeletionSafety(releaseId: string, workspaceId: string): {
    found: boolean;
    release?: ReleaseRecord;
    mode: "not_found" | "delete_clean" | "requires_cancellation" | "archive_preserve" | "blocked_payment";
    hasActiveProduction: boolean;
    hasDeliveredOrCompletedHistory: boolean;
    hasFinancialRecords: boolean;
    hasUnpaidFinancialObligation: boolean;
    activeJobIds: string[];
    reason: string;
  } {
    const release = (this.data.releases || []).find(
      (r) => r.id === releaseId && r.workspaceId === workspaceId
    );
    if (!release) {
      return {
        found: false,
        mode: "not_found",
        hasActiveProduction: false,
        hasDeliveredOrCompletedHistory: false,
        hasFinancialRecords: false,
        hasUnpaidFinancialObligation: false,
        activeJobIds: [],
        reason: "Release not found",
      };
    }

    const linkedRequests = (this.data.creative_requests || []).filter(
      (r) => r.workspaceId === workspaceId && r.releaseId === releaseId
    );
    const linkedJobs = (this.data.production_jobs || []).filter(
      (j) => j.workspaceId === workspaceId && j.releaseId === releaseId
    );
    const linkedAssets = (this.data.assets || []).filter(
      (a) => a.workspaceId === workspaceId && a.releaseId === releaseId && a.category !== "audio" && a.assetKind !== "cover"
    );
    const linkedQuotes = (this.data.studio_quotes || []).filter(
      (q: any) =>
        q.workspaceId === workspaceId &&
        (q.releaseId === releaseId ||
          linkedRequests.some((lr) => lr.id === q.requestId) ||
          linkedJobs.some((lj) => lj.id === q.productionJobId))
    );
    const linkedPayments = (this.data.payment_transactions || []).filter(
      (p: any) =>
        p.workspaceId === workspaceId &&
        (p.metadata?.releaseId === releaseId ||
          linkedRequests.some((lr) => lr.id === p.metadata?.requestId))
    );

    const activeJobs = linkedJobs.filter(
      (j) => !isTerminalJobStatus(j.status) && j.status !== "DELIVERED"
    );
    const activeRequests = linkedRequests.filter(
      (r) => !isTerminalRequestStatus(r.lifecycleStatus)
    );
    const deliveredJobs = linkedJobs.filter((j) => j.status === "DELIVERED");
    const unpaidObligations = linkedQuotes.some(
      (q: any) => q.status === "sent" || q.status === "accepted" || q.status === "pending_payment"
    );

    const hasActiveProduction = activeJobs.length > 0 || activeRequests.length > 0;
    const hasDeliveredOrCompletedHistory =
      deliveredJobs.length > 0 ||
      linkedAssets.length > 0 ||
      release.status === "released" ||
      release.status === "post-release" ||
      Boolean(release.publicEnabled);
    const hasFinancialRecords = linkedPayments.length > 0 || linkedQuotes.length > 0;

    if (unpaidObligations) {
      return {
        found: true,
        release,
        mode: "blocked_payment",
        hasActiveProduction,
        hasDeliveredOrCompletedHistory,
        hasFinancialRecords: true,
        hasUnpaidFinancialObligation: true,
        activeJobIds: activeJobs.map((j) => j.id),
        reason: "Release has an active or accepted commission quote/payment obligation and cannot be deleted.",
      };
    }

    if (hasActiveProduction) {
      return {
        found: true,
        release,
        mode: "requires_cancellation",
        hasActiveProduction: true,
        hasDeliveredOrCompletedHistory,
        hasFinancialRecords,
        hasUnpaidFinancialObligation: false,
        activeJobIds: activeJobs.map((j) => j.id),
        reason: "Release has active studio production requests or jobs. Cancel or archive safely instead of hard deletion.",
      };
    }

    if (hasDeliveredOrCompletedHistory || hasFinancialRecords || linkedJobs.length > 0 || linkedRequests.length > 0) {
      return {
        found: true,
        release,
        mode: "archive_preserve",
        hasActiveProduction: false,
        hasDeliveredOrCompletedHistory,
        hasFinancialRecords,
        hasUnpaidFinancialObligation: false,
        activeJobIds: [],
        reason: "Completed, published, or billed releases are archived from active views while preserving production and financial history.",
      };
    }

    return {
      found: true,
      release,
      mode: "delete_clean",
      hasActiveProduction: false,
      hasDeliveredOrCompletedHistory: false,
      hasFinancialRecords: false,
      hasUnpaidFinancialObligation: false,
      activeJobIds: [],
      reason: "Draft release has no production or financial records and can be cleanly deleted.",
    };
  }

  public archiveRelease(
    releaseId: string,
    workspaceId: string,
    actorId: string,
    reason?: string
  ): ReleaseRecord {
    const release = (this.data.releases || []).find(
      (r) => r.id === releaseId && r.workspaceId === workspaceId
    );
    if (!release) throw new Error("Release not found");
    const now = new Date().toISOString();
    release.archived = true;
    release.archivedAt = now;
    release.archivedBy = actorId;
    if (reason && reason.trim()) {
      release.archiveReason = reason.trim().slice(0, 300);
    }
    release.publicEnabled = false;
    release.status = "archived";
    release.updatedAt = now;

    if (this.data.radar_signals) {
      this.data.radar_signals.forEach((s) => {
        if (s.workspaceId === workspaceId && s.affectedEntity?.id === releaseId) {
          s.status = "dismissed";
        }
      });
    }
    if (Array.isArray(this.data.growth_recommendation_states)) {
      this.data.growth_recommendation_states = this.data.growth_recommendation_states.filter(
        (s) => !(s.workspaceId === workspaceId && s.recommendationId.endsWith(`_${releaseId}`))
      );
    }
    this.save();
    return release;
  }

  public cancelReleaseSafely(
    releaseId: string,
    workspaceId: string,
    actorId: string,
    reason?: string
  ): { release: ReleaseRecord; cancelledRequestsCount: number; cancelledJobsCount: number } {
    const release = (this.data.releases || []).find(
      (r) => r.id === releaseId && r.workspaceId === workspaceId
    );
    if (!release) throw new Error("Release not found");
    const now = new Date().toISOString();
    release.status = "cancelled";
    release.cancelledAt = now;
    release.publicEnabled = false;
    if (reason && reason.trim()) {
      release.postponedReason = reason.trim().slice(0, 300);
    }
    release.updatedAt = now;

    let cancelledRequestsCount = 0;
    let cancelledJobsCount = 0;

    (this.data.creative_requests || []).forEach((req) => {
      if (
        req.workspaceId === workspaceId &&
        req.releaseId === releaseId &&
        !isTerminalRequestStatus(req.lifecycleStatus)
      ) {
        req.lifecycleStatus = "CANCELLED";
        req.updatedAt = now;
        cancelledRequestsCount += 1;
      }
    });

    (this.data.production_jobs || []).forEach((job) => {
      if (
        job.workspaceId === workspaceId &&
        job.releaseId === releaseId &&
        !isTerminalJobStatus(job.status) &&
        job.status !== "DELIVERED"
      ) {
        const prevStatus = job.status;
        job.status = "CANCELLED";
        job.updatedAt = now;
        job.history = Array.isArray(job.history) ? job.history : [];
        job.history.push({
          id: `hist_${crypto.randomUUID().substring(0, 8)}`,
          action: "RELEASE_CANCELLED",
          fromStatus: prevStatus,
          toStatus: "CANCELLED",
          actorId,
          actorName: "Artist Workspace",
          actorRole: "client",
          visibility: "client",
          note: reason?.trim() || "Parent release was cancelled safely by artist.",
          createdAt: now,
        });
        cancelledJobsCount += 1;
      }
    });

    this.save();
    return { release, cancelledRequestsCount, cancelledJobsCount };
  }

  public deleteRelease(releaseId: string, workspaceId: string): boolean {
    const initialLen = this.data.releases.length;
    const target = this.data.releases.find((r) => r.id === releaseId && r.workspaceId === workspaceId);
    if (!target) return false;

    this.data.releases = this.data.releases.filter((r) => !(r.id === releaseId && r.workspaceId === workspaceId));
    const deleted = this.data.releases.length < initialLen;
    if (deleted) {
      // Unlink from content items
      if (this.data.content_items) {
        this.data.content_items.forEach((c) => {
          if (c.workspaceId === workspaceId && c.releaseId === releaseId) {
            delete c.releaseId;
            delete c.releaseTitle;
          }
        });
      }
      // Clean up private audio/cover files attached strictly to this deleted draft
      if (this.data.assets) {
        const remainingAssets: AssetRecord[] = [];
        for (const a of this.data.assets) {
          if (a.workspaceId === workspaceId && a.releaseId === releaseId) {
            if (a.storageKey && (a.category === "audio" || a.isMasterAudio) && !this.isAssetReferencedInProduction(a.id, workspaceId)) {
              deletePrivateAudioFile(a.storageKey);
              continue;
            }
            if (a.storageKey && (a.category === "cover" || a.assetKind === "cover") && !this.isAssetReferencedInProduction(a.id, workspaceId)) {
              deleteStoredCoverFile(a.storageKey);
              continue;
            }
            delete a.releaseId;
          }
          remainingAssets.push(a);
        }
        this.data.assets = remainingAssets;
      }
      // Cleanup radar signals
      if (this.data.radar_signals) {
        this.data.radar_signals.forEach((s) => {
          if (s.workspaceId === workspaceId && s.affectedEntity && s.affectedEntity.id === releaseId) {
            s.status = 'dismissed';
          }
        });
      }
      // Cleanup performance metrics
      if (this.data.performance_metrics) {
        this.data.performance_metrics = this.data.performance_metrics.filter(
          (pm) => !(pm.workspaceId === workspaceId && pm.entityId === releaseId && pm.entityType === 'release')
        );
      }
      // Cleanup workspace goals
      if (this.data.workspace_goals) {
        this.data.workspace_goals.forEach((g) => {
          if (g.workspaceId === workspaceId && (g.entityId === releaseId || g.releaseId === releaseId)) {
            delete g.entityId;
            delete g.releaseId;
          }
        });
      }
      // Cleanup recommendation states anchored to this release
      if (Array.isArray(this.data.growth_recommendation_states)) {
        this.data.growth_recommendation_states = this.data.growth_recommendation_states.filter(
          (s) => !(s.workspaceId === workspaceId && s.recommendationId.endsWith(`_${releaseId}`))
        );
      }
      this.save();
    }
    return deleted;
  }

  // --- Public Artist & Release Discovery (Strictly Opt-In, Non-Draft, Non-Archived, Never Private Master Audio) ---
  public getPublicReleaseBySlug(slug: string): {
    release: {
      id: string;
      slug: string;
      title: string;
      artistName: string;
      featuredArtists: string[];
      releaseType: string;
      genre: string;
      primaryGenre: string;
      secondaryGenres: string[];
      releaseDate: string;
      coverUrl?: string;
      songStory?: string;
      tracks: Array<{ trackNumber: number; title: string; durationSeconds?: number }>;
      streamingLink?: string;
      preSaveLink?: string;
      distributionStatus?: ReleaseRecord["distributionStatus"];
      preSaveUrl?: string;
      smartLinkUrl?: string;
      dspLinks: NonNullable<ReleaseRecord["dspLinks"]>;
      collaboratorCredits: Array<{ id: string; name: string; role: string; handle?: string; platform?: string }>;
      smartLinks: Record<string, string>;
      destinationVerification: Record<string, { source: "artist_supplied" | "provider_verified"; verificationStatus: "unverified" | "verified" | "mismatch" }>;
      artistPublicSlug?: string;
      artistBio?: string;
      location?: string;
    };
  } | null {
    const normSlug = String(slug || "").trim().toLowerCase();
    if (!normSlug) return null;
    const rel = (this.data.releases || []).find(
      (r) =>
        (r.publicSlug || "").toLowerCase() === normSlug &&
        r.publicEnabled === true &&
        r.archived !== true &&
        r.status !== "draft" &&
        r.status !== "cancelled" &&
        r.status !== "archived"
    );
    if (!rel) return null;
    const ws = this.getWorkspaceById(rel.workspaceId);
    if (!ws || ws.identityType !== "artist" || ws.status === "suspended") return null;
    const dna = this.getArtistDNA(rel.workspaceId);
    const artistSlug =
      dna?.publicEnabled && dna?.publicSlug ? String(dna.publicSlug) : undefined;
    const tracks = Array.isArray(rel.tracks)
      ? [...rel.tracks]
          .sort((a, b) => a.trackNumber - b.trackNumber)
          .map((t) => ({
            trackNumber: t.trackNumber,
            title: t.title,
            ...(t.durationSeconds ? { durationSeconds: t.durationSeconds } : {}),
          }))
      : [];

    const primaryGenre = rel.primaryGenre || rel.genre || dna?.genre || "";
    const secondaryGenres = Array.isArray(rel.secondaryGenres)
      ? rel.secondaryGenres
      : Array.isArray(rel.subgenres)
      ? rel.subgenres
      : [];
    const mergedSmartLinks: Record<string, string> = { ...(rel.smartLinks || {}) };
    const mergedDspLinks: NonNullable<ReleaseRecord["dspLinks"]> = {
      ...(rel.dspLinks || {}),
      ...(mergedSmartLinks.spotify && !rel.dspLinks?.spotify ? { spotify: mergedSmartLinks.spotify } : {}),
      ...(mergedSmartLinks.appleMusic && !rel.dspLinks?.appleMusic ? { appleMusic: mergedSmartLinks.appleMusic } : {}),
      ...((mergedSmartLinks.youtube || mergedSmartLinks.youtubeMusic) && !rel.dspLinks?.youtube
        ? { youtube: mergedSmartLinks.youtube || mergedSmartLinks.youtubeMusic }
        : {}),
      ...(mergedSmartLinks.audiomack && !rel.dspLinks?.audiomack ? { audiomack: mergedSmartLinks.audiomack } : {}),
      ...(mergedSmartLinks.boomplay && !rel.dspLinks?.boomplay ? { boomplay: mergedSmartLinks.boomplay } : {}),
    };
    const destinationVerification: Record<
      string,
      { source: "artist_supplied" | "provider_verified"; verificationStatus: "unverified" | "verified" | "mismatch" }
    > = {};
    if (rel.destinationMetadata && typeof rel.destinationMetadata === "object") {
      for (const [k, meta] of Object.entries(rel.destinationMetadata)) {
        if (meta && typeof meta === "object") {
          destinationVerification[k] = {
            source: meta.source === "provider_verified" ? "provider_verified" : "artist_supplied",
            verificationStatus:
              meta.verificationStatus === "verified" || meta.verificationStatus === "mismatch"
                ? meta.verificationStatus
                : "unverified",
          };
        }
      }
    }
    const resolvedSlug = rel.publicSlug || normSlug;

    return {
      release: {
        id: rel.id,
        slug: resolvedSlug,
        title: rel.title,
        artistName: rel.artistName,
        featuredArtists: rel.featuredArtists || [],
        releaseType: rel.releaseType,
        genre: primaryGenre,
        primaryGenre,
        secondaryGenres,
        releaseDate: rel.releaseDate,
        coverUrl:
          rel.coverUrl &&
          (!rel.coverUrl.startsWith("/uploads/covers/") || isReleaseCoverPubliclyEligible(rel, ws))
            ? rel.coverUrl
            : undefined,
        songStory: rel.songStory || undefined,
        tracks,
        streamingLink: resolveCanonicalReleaseLinks({ ...rel, dspLinks: mergedDspLinks, smartLinks: mergedSmartLinks }).mainReleaseLink || rel.smartLinkUrl || rel.streamingLink || mergedDspLinks.spotify || undefined,
        preSaveLink: resolveCanonicalReleaseLinks({ ...rel, dspLinks: mergedDspLinks, smartLinks: mergedSmartLinks }).preSaveLink || rel.preSaveUrl || rel.preSaveLink || mergedSmartLinks.presave || undefined,
        distributionStatus: rel.distributionStatus || "not_submitted",
        preSaveUrl: resolveCanonicalReleaseLinks({ ...rel, dspLinks: mergedDspLinks, smartLinks: mergedSmartLinks }).preSaveLink || rel.preSaveUrl || rel.preSaveLink || mergedSmartLinks.presave || undefined,
        smartLinkUrl: resolveCanonicalReleaseLinks({ ...rel, dspLinks: mergedDspLinks, smartLinks: mergedSmartLinks }).mainReleaseLink || rel.smartLinkUrl || rel.streamingLink || mergedSmartLinks.custom || undefined,
        dspLinks: mergedDspLinks,
        collaboratorCredits: Array.isArray(rel.collaboratorCredits)
          ? rel.collaboratorCredits.map((c) => ({
              id: c.id,
              name: c.name,
              role: c.role,
              ...(c.handle ? { handle: c.handle } : {}),
              ...(c.platform ? { platform: c.platform } : {}),
            }))
          : [],
        smartLinks: mergedSmartLinks,
        destinationVerification,
        artistPublicSlug: artistSlug,
        artistBio: dna?.bio || undefined,
        location: dna?.location || undefined,
      },
    };
  }

  public getPublicArtistBySlug(slug: string): {
    artist: {
      workspaceId: string;
      slug: string;
      name: string;
      stageName: string;
      tagline?: string;
      genre: string;
      primaryGenre: string;
      secondaryGenres: string[];
      subgenre?: string;
      location?: string;
      bio?: string;
      visualMood?: string;
      highlights?: string[];
      pressCoverage?: Array<{
        id?: string;
        publication: string;
        headline: string;
        date?: string;
        quote?: string;
        url?: string;
      }>;
      socialLinks: Record<string, string>;
      streamingLinks: Record<string, string>;
      website?: string;
      followerCount: number;
      upcomingShows: Array<{ id: string; title: string; venue: string; city: string; date: string; ticketUrl?: string }>;
      announcements: Array<{ id: string; title: string; body: string; createdAt: string; linkUrl?: string }>;
      featuredLinks: Array<{ id: string; label: string; url: string }>;
      supportCta?: { label: string; url: string; note?: string } | null;
      openToCollaborations?: boolean;
      collaborationNote?: string;
      releases: Array<{
        id: string;
        slug: string;
        title: string;
        releaseType: string;
        releaseDate: string;
        genre: string;
        primaryGenre?: string;
        secondaryGenres?: string[];
        coverUrl?: string;
        streamingLink?: string;
        preSaveLink?: string;
        distributionStatus?: ReleaseRecord["distributionStatus"];
        preSaveUrl?: string;
        smartLinkUrl?: string;
        dspLinks?: ReleaseRecord["dspLinks"];
      }>;
      cultureStories: Array<{
        id: string;
        slug: string;
        title: string;
        subtitle: string;
        editorialKind?: string;
        publishedAt: string;
        readTime: string;
      }>;
      khSessions: Array<{
        id: string;
        slug: string;
        episodeNumber?: number;
        title: string;
        subtitle?: string;
        publishedAt: string;
        durationLabel?: string;
        coverImageUrl?: string;
      }>;
    };
  } | null {
    const normSlug = String(slug || "").trim().toLowerCase();
    if (!normSlug) return null;
    const dnaRows = this.data.artist_dna || [];
    for (const row of dnaRows) {
      const ws = this.getWorkspaceById(row.workspaceId);
      if (!ws || ws.identityType !== "artist" || ws.status === "suspended") continue;
      const norm = normalizeArtistDnaRecord(row, ws);
      if (norm.publicEnabled === true && String(norm.publicSlug || "").toLowerCase() === normSlug) {
        const publicReleases = (this.data.releases || [])
          .filter(
            (r) =>
              r.workspaceId === row.workspaceId &&
              r.publicEnabled === true &&
              r.archived !== true &&
              r.status !== "draft" &&
              r.status !== "cancelled" &&
              r.status !== "archived" &&
              Boolean(r.publicSlug)
          )
          .map((r) => ({
            id: r.id,
            slug: String(r.publicSlug),
            title: r.title,
            releaseType: r.releaseType,
            releaseDate: r.releaseDate,
            genre: r.primaryGenre || r.genre,
            primaryGenre: r.primaryGenre || r.genre,
            secondaryGenres: r.secondaryGenres || r.subgenres || [],
            coverUrl:
              r.coverUrl &&
              (!r.coverUrl.startsWith("/uploads/covers/") || isReleaseCoverPubliclyEligible(r, ws))
                ? r.coverUrl
                : undefined,
            streamingLink: resolveCanonicalReleaseLinks(r).mainReleaseLink || r.smartLinkUrl || r.streamingLink || r.dspLinks?.spotify || undefined,
            preSaveLink: resolveCanonicalReleaseLinks(r).preSaveLink || r.preSaveUrl || r.preSaveLink || r.smartLinks?.presave || undefined,
            distributionStatus: r.distributionStatus || "not_submitted",
            preSaveUrl: resolveCanonicalReleaseLinks(r).preSaveLink || r.preSaveUrl || r.preSaveLink || r.smartLinks?.presave || undefined,
            smartLinkUrl: resolveCanonicalReleaseLinks(r).mainReleaseLink || r.smartLinkUrl || r.streamingLink || r.smartLinks?.custom || undefined,
            dspLinks: r.dspLinks || {},
          }));
        const releaseIdSet = new Set(publicReleases.map((r) => r.id));
        const cultureStories = this.getCmsBlogPosts(true)
          .filter((post) => {
            if (post.status !== "published") return false;
            if (post.sourceWorkspaceId && post.sourceWorkspaceId === row.workspaceId) return true;
            if (post.artistSlug && post.artistSlug.toLowerCase() === normSlug) return true;
            if (post.sourceReleaseId && releaseIdSet.has(post.sourceReleaseId)) return true;
            return false;
          })
          .slice(0, 6)
          .map((post) => ({
            id: post.id,
            slug: post.slug,
            title: post.title,
            subtitle: post.subtitle,
            editorialKind: post.editorialKind,
            publishedAt: post.publishedAt,
            readTime: post.readTime,
          }));
        const khSessions = this.getKhSessionEpisodes({
          workspaceId: row.workspaceId,
          onlyPublished: true,
        })
          .slice(0, 6)
          .map((ep) => ({
            id: ep.id,
            slug: ep.slug,
            episodeNumber: ep.episodeNumber,
            title: ep.title,
            subtitle: ep.subtitle,
            publishedAt: ep.publishedAt || ep.updatedAt || ep.createdAt,
            durationLabel: ep.durationLabel,
            coverImageUrl: ep.coverImageUrl,
          }));
        const followerCount = this.getArtistFollowCount(row.workspaceId);
        const primaryGenre = norm.primaryGenre || norm.genre || "";
        const secondaryGenres = Array.isArray(norm.secondaryGenres)
          ? norm.secondaryGenres
          : norm.subgenre
          ? String(norm.subgenre).split(/[,/•]/).map((s) => s.trim()).filter(Boolean)
          : [];
        return {
          artist: {
            workspaceId: row.workspaceId,
            slug: String(norm.publicSlug),
            name: norm.artistName || ws.name,
            stageName: norm.stageName || norm.artistName || ws.name,
            tagline: norm.tagline || undefined,
            genre: primaryGenre,
            primaryGenre,
            secondaryGenres,
            subgenre: norm.subgenre || secondaryGenres.join(", ") || undefined,
            location: norm.location || undefined,
            bio: norm.bio || undefined,
            visualMood: norm.creativeDirection?.visualMood || norm.visualPersonality || undefined,
            highlights: Array.isArray(norm.highlights) ? norm.highlights.slice(0, 10) : [],
            pressCoverage: Array.isArray(norm.pressCoverage)
              ? norm.pressCoverage
                  .filter((p: any) => p && (p.publication || p.headline))
                  .slice(0, 8)
                  .map((p: any) => ({
                    id: p.id,
                    publication: String(p.publication || ""),
                    headline: String(p.headline || ""),
                    date: p.date ? String(p.date) : undefined,
                    quote: p.quote ? String(p.quote) : undefined,
                    url: typeof p.url === "string" && /^https?:\/\//i.test(p.url.trim()) ? p.url.trim() : undefined,
                  }))
              : [],
            socialLinks: norm.socialLinks || {},
            streamingLinks: norm.streamingLinks || {},
            website: norm.website || undefined,
            followerCount,
            upcomingShows: Array.isArray(norm.upcomingShows) ? norm.upcomingShows : [],
            announcements: Array.isArray(norm.announcements) ? norm.announcements : [],
            featuredLinks: Array.isArray(norm.featuredLinks) ? norm.featuredLinks : [],
            supportCta: norm.supportCta || null,
            openToCollaborations: Boolean(norm.openToCollaborations),
            collaborationNote: norm.collaborationNote || undefined,
            releases: publicReleases,
            cultureStories,
            khSessions,
          },
        };
      }
    }
    return null;
  }

  public getPublicBrandBySlug(slug: string): {
    brand: {
      slug: string;
      name: string;
      businessCategory?: string;
      industryLabel?: string;
      geographicMarket?: string;
      location?: string;
      tagline?: string;
      description?: string;
      mission?: string;
      website?: string;
      email?: string;
      phone?: string;
      socials?: string;
      primaryColor?: string;
      secondaryColor?: string;
      accentColor?: string;
      headingFont?: string;
      bodyFont?: string;
      logoUrl?: string;
      tone?: string;
      products?: Array<{ id: string; name: string; description?: string; category?: string; priceLabel?: string; priceRange?: string; status?: string }>;
      showcaseAssets?: Array<{ id: string; title: string; format?: string; previewUrl?: string }>;
    };
  } | null {
    const rawLower = String(slug || "").toLowerCase().trim();
    const cleanSlug = normalizeBrandPublicSlug(rawLower);
    if (!cleanSlug || rawLower !== cleanSlug || RESERVED_BRAND_PUBLIC_SLUGS.has(cleanSlug)) {
      return null;
    }
    const isSafePublicHttpUrl = (val: unknown): val is string =>
      typeof val === "string" && /^https?:\/\//i.test(val.trim());

    for (const row of this.data.brand_dna || []) {
      const ws = this.getWorkspaceById(row.workspaceId);
      if (!ws || ws.identityType !== "brand" || ws.status === "suspended" || ws.status === "archived") continue;
      const core = this.getBrandCore(row.workspaceId);
      const norm = normalizeBrandDnaRecord(row, core, ws);
      if (norm.publicEnabled === true && normalizeBrandPublicSlug(String(norm.publicSlug || "")) === cleanSlug) {
        const products = (this.data.products || [])
          .filter((p: any) => p.workspaceId === row.workspaceId && (p.status === "active" || p.status === "launching"))
          .map((p: any) => {
            let priceLabel: string | undefined = undefined;
            if (
              p.pricing &&
              typeof p.pricing === "object" &&
              p.pricing.amount !== undefined &&
              p.pricing.amount !== null &&
              p.pricing.amount !== ""
            ) {
              const cur = String(p.pricing.currency || "USD").toUpperCase();
              const interval =
                p.pricing.billingInterval && p.pricing.billingInterval !== "one_time"
                  ? ` / ${String(p.pricing.billingInterval).replace(/_/g, " ")}`
                  : "";
              priceLabel = `${cur} ${Number(p.pricing.amount).toLocaleString("en-US")}${interval}`;
            } else if (typeof (p.priceRange || p.price) === "string" && (p.priceRange || p.price).trim()) {
              priceLabel = String(p.priceRange || p.price).trim();
            }
            return {
              id: p.id,
              name: p.name || p.title,
              description: p.description || undefined,
              category: p.category || undefined,
              ...(priceLabel ? { priceLabel, priceRange: priceLabel } : {}),
              status: p.status,
            };
          });
        const showcaseAssets = (this.data.brand_creative_projects || [])
          .filter((p: any) => p.workspaceId === row.workspaceId && p.status === "published")
          .slice(0, 12)
          .map((p: any) => {
            const candidateMedia = p.design?.imageUrl || p.design?.backgroundMediaUrl;
            const safePreview = isSafePublicHttpUrl(candidateMedia) ? candidateMedia.trim() : undefined;
            return {
              id: p.id,
              title: p.title,
              format: p.activeFormatId,
              ...(safePreview ? { previewUrl: safePreview } : {}),
            };
          });

        return {
          brand: {
            slug: String(norm.publicSlug),
            name: norm.identity || ws.name,
            businessCategory: norm.businessCategory || undefined,
            industryLabel: norm.industryLabel || undefined,
            geographicMarket: norm.geographicMarket || norm.location || undefined,
            location: norm.location || norm.geographicMarket || undefined,
            tagline: norm.tagline || undefined,
            description: norm.description || undefined,
            mission: norm.mission || undefined,
            website: isSafePublicHttpUrl(norm.website) ? norm.website.trim() : undefined,
            email: norm.publishContactInfo === true && norm.email ? norm.email : undefined,
            phone: norm.publishContactInfo === true && norm.phone ? norm.phone : undefined,
            socials: norm.socials || undefined,
            primaryColor: norm.primaryColor || undefined,
            secondaryColor: norm.secondaryColor || undefined,
            accentColor: norm.accentColor || undefined,
            headingFont: norm.headingFont || undefined,
            bodyFont: norm.bodyFont || undefined,
            logoUrl: isSafePublicHttpUrl(norm.logoUrl) ? norm.logoUrl.trim() : undefined,
            tone: norm.voice || undefined,
            products,
            showcaseAssets,
          },
        };
      }
    }
    return null;
  }

  public getPublicDiscoverySitemapEntries(): {
    artists: Array<{ slug: string; updatedAt: string }>;
    releases: Array<{ slug: string; updatedAt: string }>;
    brands: Array<{ slug: string; updatedAt: string }>;
  } {
    const artists: Array<{ slug: string; updatedAt: string }> = [];
    const releases: Array<{ slug: string; updatedAt: string }> = [];
    const brands: Array<{ slug: string; updatedAt: string }> = [];
    for (const row of this.data.artist_dna || []) {
      const ws = this.getWorkspaceById(row.workspaceId);
      if (!ws || ws.identityType !== "artist" || ws.status === "suspended") continue;
      const norm = normalizeArtistDnaRecord(row, ws);
      if (norm.publicEnabled === true && norm.publicSlug) {
        artists.push({
          slug: String(norm.publicSlug),
          updatedAt: (row.updatedAt || row.createdAt || "").slice(0, 10),
        });
      }
    }
    for (const rel of this.data.releases || []) {
      const ws = this.getWorkspaceById(rel.workspaceId);
      if (!ws || ws.identityType !== "artist" || ws.status === "suspended") continue;
      if (
        rel.publicEnabled === true &&
        rel.publicSlug &&
        rel.archived !== true &&
        rel.status !== "draft" &&
        rel.status !== "cancelled" &&
        rel.status !== "archived"
      ) {
        releases.push({
          slug: String(rel.publicSlug),
          updatedAt: (rel.updatedAt || rel.createdAt || "").slice(0, 10),
        });
      }
    }
    for (const row of this.data.brand_dna || []) {
      const ws = this.getWorkspaceById(row.workspaceId);
      if (!ws || ws.identityType !== "brand" || ws.status === "suspended" || ws.status === "archived") continue;
      const core = this.getBrandCore(row.workspaceId);
      const norm = normalizeBrandDnaRecord(row, core, ws);
      const brandSlug = normalizeBrandPublicSlug(String(norm.publicSlug || ""));
      if (norm.publicEnabled === true && brandSlug && !RESERVED_BRAND_PUBLIC_SLUGS.has(brandSlug)) {
        brands.push({
          slug: brandSlug,
          updatedAt: (row.updatedAt || row.createdAt || "").slice(0, 10),
        });
      }
    }
    return { artists, releases, brands };
  }

  // --- Brand Core (Strictly Brand Workspaces) ---
  public getBrandCore(workspaceId: string): BrandCoreRecord | undefined {
    const ws = this.getWorkspaceById(workspaceId);
    if (ws && ws.identityType === "artist") {
      return undefined;
    }
    let core = this.data.brand_cores.find((b) => b.workspaceId === workspaceId);
    if (!core && ws && ws.identityType === "brand") {
      core = {
        id: "bc_" + crypto.randomUUID().substring(0, 8),
        workspaceId,
        brandName: ws.name || "Keedohub Brand",
        tagline: "High Impact Creative Operating System",
        industry: ws.genreOrNiche || "Creative Business",
        identityType: "brand",
        archetype: "Creator / Architect",
        logoAssets: {
          primaryLogoUrl: ws.avatarUrl || "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=800&auto=format&fit=crop&q=80",
        },
        colorPalette: [
          { name: "Brand Primary", hex: "#EF4444", role: "Primary Accent & CTA" },
          { name: "Warm Gold", hex: "#F59E0B", role: "Highlight & Energy" },
          { name: "Obsidian Canvas", hex: "#09090B", role: "Canvas Background" },
          { name: "Surface Neutral", hex: "#18181B", role: "Card Surface" },
          { name: "Text Secondary", hex: "#71717A", role: "Muted Typography" }
        ],
        typographyPairing: {
          heading: "Syne / Space Grotesk (Bold 800)",
          body: "Plus Jakarta Sans (Medium 500)",
          monospace: "JetBrains Mono"
        },
        visualDirection: {
          aestheticKeywords: ["High Contrast", "Polished Editorial", "Modernist Typography", "Deliberate Spacing"],
          moodSummary: "Refined, dark-mode architectural precision paired with vibrant accent triggers.",
          imageryGuidelines: "High-resolution 3000x3000px assets with intentional negative space. Avoid generic clip-art.",
          dos: ["Maintain generous padding (24px+)", "Use single-line labels in badges", "Keep step scales at 1.25+"],
          donts: ["Never mix contrasting border-radii unnecessarily", "Never use generic low-contrast gray text on accents"]
        },
        voiceAndTone: {
          traits: ["Confident", "Craft-Focused", "Clear", "Sophisticated", "Direct"],
          doSay: ["Craftsmanship", "Operational clarity", "High fidelity", "Momentum"],
          dontSay: ["Synergy", "Paradigm shift", "Supercharge"],
          vocabulary: ["Architecture", "Precision", "Master Object", "Ecosystem"],
          communicationPrinciples: [
            "Demonstrate tangible value before conceptual fluff.",
            "Write with crisp active verbs and clear calls to action."
          ]
        },
        audience: {
          primaryICP: "Discerning creative professionals, founders, and collectors aged 22-45.",
          targetSegments: ["High-intent buyers", "Creative partners", "Brand superfans"],
          painPoints: ["Fragmented tooling", "Inconsistent branding", "Slow production cycles"],
          coreDesires: ["World-class brand authority", "Seamless digital commerce", "Rapid multi-channel rollout"],
        },
        positioning: {
          marketCategory: "Premium Creative Operating Ecosystem",
          valueProposition: "Unifying brand strategy, product management, and campaign rollouts into a single high-craft workspace.",
          uniqueSellingPoints: [
            "Unified Campaign as Master Object architecture",
            "7-Pillar Launch Readiness Engine",
            "Direct Keedohub Studio Creative Request bridge"
          ],
          competitorDifferentiators: [
            "No fragmented tools or disconnected spreadsheets",
            "Zero mock data — authentic persistent state engine"
          ],
          positioningStatement: `For ambitious operators, ${ws.name || "Keedohub"} provides the operating infrastructure to execute world-class campaigns.`
        },
        brandGuidelinesText: `# ${ws.name || "Brand"} Guidelines\n\n- Primary Accent: #EF4444\n- Background: #09090B\n- Typography: Space Grotesk / Plus Jakarta Sans`,
        updatedAt: new Date().toISOString()
      };
      this.data.brand_cores.push(core);
      this.save();
    }
    return core;
  }

  private syncBrandCoreToDNA(workspaceId: string, core: BrandCoreRecord): void {
    const now = new Date().toISOString();
    let dna = this.data.brand_dna.find((d) => d.workspaceId === workspaceId);
    const derivedVoice = core.voiceAndTone?.traits?.length ? core.voiceAndTone.traits.join(", ") : undefined;
    const derivedVisual = core.visualDirection?.imageryGuidelines || core.visualDirection?.moodSummary || undefined;
    const derivedComp = core.positioning?.competitorDifferentiators?.length
      ? core.positioning.competitorDifferentiators.join("; ")
      : undefined;

    if (!dna) {
      dna = {
        id: "bdna_" + crypto.randomUUID().substring(0, 8),
        workspaceId,
        identity: core.brandName || "",
        positioning: core.positioning?.positioningStatement || "",
        businessCategory: core.industry || "",
        audience: core.audience?.primaryICP || "",
        valueProposition: core.positioning?.valueProposition || "",
        offers: [],
        voice: derivedVoice || "",
        visualIdentity: derivedVisual || "",
        competitivePositioning: derivedComp || "",
        contentPillars: [],
        growthGoals: [],
        businessModel: "",
        marketingPriorities: [],
        platforms: [],
        preferences: {},
        thingsToAvoid: core.voiceAndTone?.dontSay ? [...core.voiceAndTone.dontSay] : [],
        createdAt: now,
        updatedAt: now,
      };
      this.data.brand_dna.push(dna);
      return;
    }

    if (core.brandName) dna.identity = core.brandName;
    if (core.industry) dna.businessCategory = core.industry;
    if (core.tagline) (dna as any).tagline = core.tagline;
    if (core.positioning?.positioningStatement) dna.positioning = core.positioning.positioningStatement;
    if (core.positioning?.valueProposition) dna.valueProposition = core.positioning.valueProposition;
    if (core.audience?.primaryICP) dna.audience = core.audience.primaryICP;
    if (derivedVoice) dna.voice = derivedVoice;
    if (derivedVisual) dna.visualIdentity = derivedVisual;
    if (derivedComp) dna.competitivePositioning = derivedComp;
    const coreAny = core as any;
    if (coreAny.subIndustry) (dna as any).subIndustry = coreAny.subIndustry;
    if (coreAny.geographicMarket) {
      (dna as any).geographicMarket = coreAny.geographicMarket;
      (dna as any).location = coreAny.geographicMarket;
    }
    const coreLogo = coreAny.visualTokens?.logoUrl || core.logoAssets?.primaryLogoUrl;
    if (coreLogo) (dna as any).logoUrl = coreLogo;
    if (Array.isArray(core.colorPalette)) {
      if (core.colorPalette[0]?.hex) (dna as any).primaryColor = core.colorPalette[0].hex;
      if (core.colorPalette[1]?.hex) (dna as any).secondaryColor = core.colorPalette[1].hex;
      if (core.colorPalette[2]?.hex) (dna as any).accentColor = core.colorPalette[2].hex;
    }
    if (core.typographyPairing?.heading) (dna as any).headingFont = core.typographyPairing.heading;
    if (core.typographyPairing?.body) (dna as any).bodyFont = core.typographyPairing.body;
    if (Array.isArray(core.voiceAndTone?.vocabulary) && core.voiceAndTone.vocabulary.length > 0) {
      (dna as any).preferredTerms = core.voiceAndTone.vocabulary.join(", ");
    }
    const coreVoiceAny = coreAny.brandVoice;
    if (coreVoiceAny) {
      if (coreVoiceAny.tone) dna.voice = coreVoiceAny.tone;
      if (Array.isArray(coreVoiceAny.preferredTerms)) {
        (dna as any).preferredTerms = coreVoiceAny.preferredTerms.join(", ");
      }
      if (Array.isArray(coreVoiceAny.thingsToAvoid)) {
        dna.thingsToAvoid = [...coreVoiceAny.thingsToAvoid];
      }
    }
    if (Array.isArray(core.voiceAndTone?.dontSay) && (!dna.thingsToAvoid || dna.thingsToAvoid.length === 0)) {
      dna.thingsToAvoid = [...core.voiceAndTone.dontSay];
    }
    dna.updatedAt = now;
  }

  private syncBrandDNAToCore(workspaceId: string, dna: BrandDNARecord & Record<string, any>): void {
    const core = this.getBrandCore(workspaceId);
    if (!core) return;
    if (dna.identity) core.brandName = dna.identity;
    if (dna.businessCategory) core.industry = dna.businessCategory;
    if (dna.tagline) core.tagline = dna.tagline;
    if (dna.subIndustry) (core as any).subIndustry = dna.subIndustry;
    if (dna.geographicMarket || dna.location) {
      (core as any).geographicMarket = dna.geographicMarket || dna.location;
    }
    if (dna.logoUrl !== undefined) {
      core.logoAssets = { ...(core.logoAssets || {}), primaryLogoUrl: dna.logoUrl };
    }
    if (dna.primaryColor || dna.secondaryColor || dna.accentColor) {
      const palette = Array.isArray(core.colorPalette) ? [...core.colorPalette] : [];
      if (dna.primaryColor) {
        palette[0] = { name: palette[0]?.name || "Primary", hex: dna.primaryColor, role: palette[0]?.role || "Primary Interactive" };
      }
      if (dna.secondaryColor) {
        palette[1] = { name: palette[1]?.name || "Secondary", hex: dna.secondaryColor, role: palette[1]?.role || "Background Canvas" };
      }
      if (dna.accentColor) {
        palette[2] = { name: palette[2]?.name || "Accent", hex: dna.accentColor, role: palette[2]?.role || "Accent Highlight" };
      }
      core.colorPalette = palette.filter(Boolean);
    }
    if (dna.headingFont || dna.bodyFont) {
      core.typographyPairing = {
        ...(core.typographyPairing || { heading: "Space Grotesk", body: "Plus Jakarta Sans", monospace: "JetBrains Mono" }),
        ...(dna.headingFont ? { heading: dna.headingFont } : {}),
        ...(dna.bodyFont ? { body: dna.bodyFont } : {}),
      };
    }
    if (dna.positioning) {
      core.positioning = { ...core.positioning, positioningStatement: dna.positioning };
    }
    if (dna.valueProposition) {
      core.positioning = { ...core.positioning, valueProposition: dna.valueProposition };
    }
    if (dna.competitivePositioning) {
      core.positioning = {
        ...core.positioning,
        competitorDifferentiators: dna.competitivePositioning.split(";").map((s) => s.trim()).filter(Boolean),
      };
    }
    if (dna.audience) {
      core.audience = { ...core.audience, primaryICP: dna.audience };
    }
    if (dna.voice) {
      core.voiceAndTone = {
        ...core.voiceAndTone,
        traits: dna.voice.split(",").map((s) => s.trim()).filter(Boolean),
      };
    }
    if (dna.preferredTerms !== undefined) {
      const vocab = Array.isArray(dna.preferredTerms)
        ? dna.preferredTerms.map((s: any) => String(s).trim()).filter(Boolean)
        : String(dna.preferredTerms || "").split(",").map((s) => s.trim()).filter(Boolean);
      core.voiceAndTone = { ...core.voiceAndTone, vocabulary: vocab };
    }
    if (dna.visualIdentity) {
      core.visualDirection = { ...core.visualDirection, imageryGuidelines: dna.visualIdentity };
    }
    if (Array.isArray(dna.thingsToAvoid)) {
      core.voiceAndTone = { ...core.voiceAndTone, dontSay: [...dna.thingsToAvoid] };
    }
    core.updatedAt = new Date().toISOString();
  }

  public updateBrandCore(workspaceId: string, updates: Partial<BrandCoreRecord> & { brandVoice?: any }): BrandCoreRecord {
    const ws = this.getWorkspaceById(workspaceId);
    if (ws && ws.identityType === "artist") {
      throw new Error("Brand Core is restricted to Brand workspaces");
    }
    const core = this.getBrandCore(workspaceId);
    if (!core) {
      throw new Error("Brand Core not found for workspace");
    }
    const stripped = stripImmutableFields(updates);
    if (updates.brandVoice) {
      (core as any).brandVoice = updates.brandVoice;
      if (Array.isArray(updates.brandVoice.thingsToAvoid)) {
        core.voiceAndTone = {
          traits: core.voiceAndTone?.traits || [],
          doSay: core.voiceAndTone?.doSay || [],
          dontSay: [...updates.brandVoice.thingsToAvoid],
          vocabulary: Array.isArray(updates.brandVoice.preferredTerms) ? [...updates.brandVoice.preferredTerms] : (core.voiceAndTone?.vocabulary || []),
          communicationPrinciples: core.voiceAndTone?.communicationPrinciples || [],
        };
      }
    }
    Object.assign(core, stripped, { updatedAt: new Date().toISOString() });
    this.syncBrandCoreToDNA(workspaceId, core);
    this.save();
    return core;
  }

  // --- Artist DNA (Strictly Artist Workspaces) ---
  public getArtistDNA(workspaceId: string): (ArtistDNARecord & Record<string, any>) | null {
    const ws = this.getWorkspaceById(workspaceId);
    if (ws && ws.identityType === "brand") {
      return null;
    }
    const existing = this.data.artist_dna.find((d) => d.workspaceId === workspaceId);
    return existing ? normalizeArtistDnaRecord(existing, ws) : null;
  }

  public createArtistDNA(workspaceId: string, data: Partial<ArtistDNARecord> & Record<string, any>): ArtistDNARecord & Record<string, any> {
    const ws = this.getWorkspaceById(workspaceId);
    if (ws && ws.identityType === "brand") {
      throw new Error("Artist DNA is restricted to Artist workspaces");
    }
    const now = new Date().toISOString();
    const base: ArtistDNARecord = {
      id: "adna_" + crypto.randomUUID().substring(0, 8),
      workspaceId,
      artistIdentity: data.artistIdentity || data.artistName || data.stageName || ws?.name || "",
      story: data.story || data.bio || "",
      genre: data.genre || "",
      soundDescription: data.soundDescription || data.subgenre || "",
      audienceDemographics: data.audienceDemographics || "",
      voiceAndLanguage: data.voiceAndLanguage || "",
      visualDirection: data.visualDirection || data.preferredVisualDirection || data.visualPersonality || "",
      contentPillars: data.contentPillars || [],
      recurringThemes: data.recurringThemes || [],
      goals: data.goals || "",
      positioning: data.positioning || data.designDirection || "",
      platforms: data.platforms || data.targetPlatforms || [],
      preferences: data.preferences || {},
      thingsToAvoid: data.thingsToAvoid || data.contentTone?.donts || [],
      createdAt: now,
      updatedAt: now,
    };
    const merged = applyArtistDnaProfilePatch(base, data);
    this.data.artist_dna.push(merged);
    this.save();
    return normalizeArtistDnaRecord(merged, ws);
  }

  public updateArtistDNA(workspaceId: string, updates: Partial<ArtistDNARecord> & Record<string, any>): ArtistDNARecord & Record<string, any> {
    const ws = this.getWorkspaceById(workspaceId);
    if (ws && ws.identityType === "brand") {
      throw new Error("Artist DNA is restricted to Artist workspaces");
    }
    let dna = this.data.artist_dna.find((d) => d.workspaceId === workspaceId) || null;
    if (!dna) {
      return this.createArtistDNA(workspaceId, updates);
    }
    const safeUpdates = stripImmutableFields(updates);
    applyArtistDnaProfilePatch(dna, safeUpdates);
    dna.updatedAt = new Date().toISOString();
    if (dna.genre && ws && ws.genreOrNiche !== dna.genre) {
      ws.genreOrNiche = dna.genre;
      ws.updatedAt = dna.updatedAt;
    }
    this.save();
    return normalizeArtistDnaRecord(dna, ws);
  }

  // --- Brand DNA (Strictly Brand Workspaces) ---
  public getBrandDNA(workspaceId: string): (BrandDNARecord & Record<string, any>) | null {
    const ws = this.getWorkspaceById(workspaceId);
    if (ws && ws.identityType === "artist") {
      return null;
    }
    const existing = this.data.brand_dna.find((d) => d.workspaceId === workspaceId);
    return existing ? normalizeBrandDnaRecord(existing, this.getBrandCore(workspaceId), ws) : null;
  }

  private findBrandSlugConflict(workspaceId: string, candidateSlug: string): boolean {
    const cleanSlug = normalizeBrandPublicSlug(candidateSlug);
    if (!cleanSlug) return true;
    for (const row of this.data.brand_dna || []) {
      if (row.workspaceId === workspaceId) continue;
      const ws = this.getWorkspaceById(row.workspaceId);
      if (!ws || ws.identityType !== "brand" || ws.status === "archived") continue;
      const rawExplicit = row.publicSlug || row.preferences?.publicSlug;
      const otherSlug = rawExplicit
        ? normalizeBrandPublicSlug(String(rawExplicit))
        : Boolean(row.publicEnabled ?? row.preferences?.publicEnabled)
          ? normalizeBrandPublicSlug(ws.slug || row.identity || "")
          : "";
      if (otherSlug && otherSlug === cleanSlug) {
        return true;
      }
    }
    return false;
  }

  private resolveValidatedBrandSlugPatch(
    workspaceId: string,
    payload: Record<string, any>,
    existing?: BrandDNARecord & Record<string, any>,
    ws?: WorkspaceRecord | null
  ): string | undefined {
    if (typeof payload.publicSlug === "string" && payload.publicSlug.trim()) {
      const clean = normalizeBrandPublicSlug(payload.publicSlug);
      if (!clean || RESERVED_BRAND_PUBLIC_SLUGS.has(clean)) {
        const err: any = new Error("Please choose a valid, non-reserved public brand URL slug.");
        err.code = "INVALID_PUBLIC_SLUG";
        throw err;
      }
      if (this.findBrandSlugConflict(workspaceId, clean)) {
        const err: any = new Error("This public brand slug is already taken by another business. Please choose another.");
        err.code = "SLUG_CONFLICT";
        throw err;
      }
      return clean;
    }

    if (payload.publicEnabled === true) {
      const currentRaw =
        existing?.publicSlug ||
        existing?.preferences?.publicSlug ||
        ws?.slug ||
        payload.identity ||
        existing?.identity ||
        ws?.name ||
        "";
      let candidate = normalizeBrandPublicSlug(String(currentRaw));
      if (!candidate || RESERVED_BRAND_PUBLIC_SLUGS.has(candidate)) {
        candidate = normalizeBrandPublicSlug(`brand-${workspaceId.slice(-6)}`);
      }
      if (this.findBrandSlugConflict(workspaceId, candidate)) {
        candidate = normalizeBrandPublicSlug(`${candidate}-${workspaceId.slice(-4)}`);
      }
      return candidate;
    }

    return undefined;
  }

  public createBrandDNA(workspaceId: string, data: Partial<BrandDNARecord> & Record<string, any>): BrandDNARecord & Record<string, any> {
    const ws = this.getWorkspaceById(workspaceId);
    if (ws && ws.identityType === "artist") {
      throw new Error("Brand DNA is restricted to Brand workspaces");
    }
    const cleanData = stripImmutableFields(data);
    const resolvedSlug = this.resolveValidatedBrandSlugPatch(workspaceId, cleanData, undefined, ws);
    if (resolvedSlug) {
      cleanData.publicSlug = resolvedSlug;
    }
    const now = new Date().toISOString();
    const base: BrandDNARecord = {
      id: "bdna_" + crypto.randomUUID().substring(0, 8),
      workspaceId,
      identity: data.identity || ws?.name || "",
      positioning: data.positioning || "",
      businessCategory: data.businessCategory || ws?.genreOrNiche || "",
      audience: data.audience || "",
      valueProposition: data.valueProposition || "",
      offers: data.offers || [],
      voice: data.voice || "",
      visualIdentity: data.visualIdentity || "",
      competitivePositioning: data.competitivePositioning || "",
      contentPillars: data.contentPillars || [],
      growthGoals: data.growthGoals || [],
      businessModel: data.businessModel || "",
      marketingPriorities: data.marketingPriorities || [],
      platforms: data.platforms || [],
      preferences: data.preferences || {},
      thingsToAvoid: data.thingsToAvoid || [],
      createdAt: now,
      updatedAt: now,
    };
    const merged = applyBrandDnaPatch(base as any, cleanData);
    this.data.brand_dna.push(merged);
    this.syncBrandDNAToCore(workspaceId, merged);
    this.save();
    return normalizeBrandDnaRecord(merged, this.getBrandCore(workspaceId), ws);
  }

  public updateBrandDNA(workspaceId: string, updates: Partial<BrandDNARecord> & Record<string, any>): BrandDNARecord & Record<string, any> {
    const ws = this.getWorkspaceById(workspaceId);
    if (ws && ws.identityType === "artist") {
      throw new Error("Brand DNA is restricted to Brand workspaces");
    }
    const existing = this.data.brand_dna.find((d) => d.workspaceId === workspaceId) || null;
    if (!existing) {
      return this.createBrandDNA(workspaceId, updates);
    }
    const cleanUpdates = stripImmutableFields(updates);
    const resolvedSlug = this.resolveValidatedBrandSlugPatch(workspaceId, cleanUpdates, existing, ws);
    if (resolvedSlug) {
      cleanUpdates.publicSlug = resolvedSlug;
    }
    applyBrandDnaPatch(existing as any, cleanUpdates);
    existing.updatedAt = new Date().toISOString();
    this.syncBrandDNAToCore(workspaceId, existing);
    this.save();
    return normalizeBrandDnaRecord(existing, this.getBrandCore(workspaceId), ws);
  }

  // --- Products & Services ---
  public getProducts(workspaceId: string): ProductServiceRecord[] {
    return this.data.products.filter((p) => p.workspaceId === workspaceId);
  }

  public getProductById(productId: string, workspaceId: string): ProductServiceRecord | undefined {
    return this.data.products.find((p) => p.id === productId && p.workspaceId === workspaceId);
  }

  public createProduct(
    workspaceId: string,
    productData: Omit<ProductServiceRecord, "id" | "workspaceId" | "createdAt" | "updatedAt">
  ): ProductServiceRecord {
    const product: ProductServiceRecord = {
      id: "prd_" + crypto.randomUUID().substring(0, 8),
      workspaceId,
      ...productData,
      keyFeatures: productData.keyFeatures || [],
      benefits: productData.benefits || [],
      uniqueSellingPoints: productData.uniqueSellingPoints || [],
      assetIds: productData.assetIds || [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    this.data.products.unshift(product);
    this.save();
    return product;
  }

  public updateProduct(productId: string, workspaceId: string, updates: Partial<ProductServiceRecord>): ProductServiceRecord {
    const product = this.data.products.find((p) => p.id === productId && p.workspaceId === workspaceId);
    if (!product) throw new Error("Product not found");
    Object.assign(product, stripImmutableFields(updates), { updatedAt: new Date().toISOString() });
    this.save();
    return product;
  }

  public deleteProduct(productId: string, workspaceId: string): boolean {
    const initialLen = this.data.products.length;
    this.data.products = this.data.products.filter((p) => !(p.id === productId && p.workspaceId === workspaceId));
    const deleted = this.data.products.length < initialLen;
    if (deleted) {
      // Unlink from campaigns
      if (this.data.campaigns) {
        this.data.campaigns.forEach((c) => {
          if (c.workspaceId === workspaceId && c.productId === productId) {
            delete c.productId;
          }
        });
      }
      // Unlink from content items
      if (this.data.content_items) {
        this.data.content_items.forEach((c) => {
          if (c.workspaceId === workspaceId && c.productId === productId) {
            delete c.productId;
            delete c.productName;
          }
        });
      }
      // Unlink from Business Moments (milestones)
      if (this.data.milestones) {
        this.data.milestones.forEach((m: any) => {
          if (m.workspaceId === workspaceId && m.linkedProductId === productId) {
            delete m.linkedProductId;
          }
        });
      }
      // Unlink from Creative Requests & Production Jobs
      if (this.data.creative_requests) {
        this.data.creative_requests.forEach((r: any) => {
          if (r.workspaceId === workspaceId && r.productId === productId) {
            delete r.productId;
          }
        });
      }
      if (this.data.production_jobs) {
        this.data.production_jobs.forEach((j: any) => {
          if (j.workspaceId === workspaceId && j.productId === productId) {
            delete j.productId;
          }
        });
      }
      this.save();
    }
    return deleted;
  }

  // --- Campaigns ---
  public getCampaigns(workspaceId: string): CampaignRecord[] {
    return this.data.campaigns.filter((c) => c.workspaceId === workspaceId);
  }

  public getCampaignById(workspaceId: string, campaignId: string): CampaignRecord | undefined {
    return this.data.campaigns.find((c) => c.id === campaignId && c.workspaceId === workspaceId);
  }

  public createCampaign(workspaceId: string, campaignData: Omit<CampaignRecord, "id" | "workspaceId" | "createdAt" | "updatedAt">): CampaignRecord {
    const campaign: CampaignRecord = {
      id: "cmp_" + crypto.randomUUID().substring(0, 8),
      workspaceId,
      ...campaignData,
      platforms: campaignData.platforms || ["Instagram", "TikTok", "LinkedIn"],
      sprintDays: campaignData.sprintDays || [],
      milestones: campaignData.milestones || [],
      approvals: campaignData.approvals || {
        creativeApproved: false,
        budgetApproved: false,
        launchApproved: false,
      },
      goals: campaignData.goals || {
        targetImpressions: 100000,
        targetLeadsOrSales: 250,
        targetRevenue: 5000,
        actualImpressions: 0,
        actualLeadsOrSales: 0,
        actualRevenue: 0,
      },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    this.data.campaigns.unshift(campaign);
    this.save();
    return campaign;
  }

  public updateCampaign(campaignId: string, workspaceId: string, updates: Partial<CampaignRecord>): CampaignRecord {
    const campaign = this.data.campaigns.find((c) => c.id === campaignId && c.workspaceId === workspaceId);
    if (!campaign) throw new Error("Campaign not found");
    Object.assign(campaign, updates, { updatedAt: new Date().toISOString() });
    this.save();
    return campaign;
  }

  public deleteCampaign(campaignId: string, workspaceId: string): boolean {
    const initialLen = this.data.campaigns.length;
    this.data.campaigns = this.data.campaigns.filter((c) => !(c.id === campaignId && c.workspaceId === workspaceId));
    const deleted = this.data.campaigns.length < initialLen;
    if (deleted) {
      // Unlink from content items
      if (this.data.content_items) {
        this.data.content_items.forEach((c) => {
          if (c.workspaceId === workspaceId && c.campaignId === campaignId) {
            delete c.campaignId;
            delete c.campaignTitle;
          }
        });
      }
      // Cleanup radar signals
      if (this.data.radar_signals) {
        this.data.radar_signals.forEach((s) => {
          if (s.workspaceId === workspaceId && s.affectedEntity && s.affectedEntity.id === campaignId) {
            s.status = 'dismissed';
          }
        });
      }
      // Cleanup performance metrics
      if (this.data.performance_metrics) {
        this.data.performance_metrics = this.data.performance_metrics.filter(
          (pm) => !(pm.workspaceId === workspaceId && pm.entityId === campaignId && pm.entityType === 'campaign')
        );
      }
      // Cleanup workspace goals
      if (this.data.workspace_goals) {
        this.data.workspace_goals.forEach((g) => {
          if (g.workspaceId === workspaceId && g.entityId === campaignId) {
            delete g.entityId;
          }
        });
      }
      this.save();
    }
    return deleted;
  }

  public migrateCampaignToProject(
    workspaceId: string,
    campaignId: string
  ): { project: ProjectRecord; campaign: CampaignRecord; alreadyMigrated: boolean; relinkedCount: number } {
    const camp = this.getCampaignById(workspaceId, campaignId);
    if (!camp) {
      throw new Error("Campaign not found");
    }

    const relinkChildren = (projectId: string): number => {
      let count = 0;
      for (const item of this.data.content_items || []) {
        if (item.workspaceId === workspaceId && item.campaignId === campaignId && !item.projectId) {
          item.projectId = projectId;
          count += 1;
        }
      }
      for (const asset of this.data.assets || []) {
        if (asset.workspaceId === workspaceId && asset.campaignId === campaignId && !asset.projectId) {
          asset.projectId = projectId;
          count += 1;
        }
      }
      for (const req of this.data.creative_requests || []) {
        if (req.workspaceId === workspaceId && (req as any).campaignId === campaignId && !req.projectId) {
          req.projectId = projectId;
          count += 1;
        }
      }
      for (const metric of this.data.performance_metrics || []) {
        if (metric.workspaceId === workspaceId && metric.entityType === "campaign" && metric.entityId === campaignId && !metric.projectId) {
          metric.projectId = projectId;
          count += 1;
        }
      }
      return count;
    };

    const existing =
      (camp.projectId ? this.data.projects.find((p) => p.id === camp.projectId && p.workspaceId === workspaceId) : undefined) ||
      this.data.projects.find(
        (p) => p.workspaceId === workspaceId && (p.migratedFromCampaignId === campaignId || p.campaignId === campaignId)
      );

    if (existing) {
      let changed = false;
      if (camp.projectId !== existing.id) {
        camp.projectId = existing.id;
        changed = true;
      }
      if (!existing.migratedFromCampaignId) {
        existing.migratedFromCampaignId = campaignId;
        changed = true;
      }
      const relinkedCount = relinkChildren(existing.id);
      if (changed || relinkedCount > 0) {
        this.save();
      }
      return { project: existing, campaign: camp, alreadyMigrated: true, relinkedCount };
    }

    const now = new Date().toISOString();
    const statusMap: Record<CampaignRecord["status"], ProjectStatus> = {
      completed: "completed",
      active: "in-progress",
      ready: "in-progress",
      preparing: "in-progress",
      paused: "planning",
      planning: "planning",
    };

    const projectId = "proj_" + crypto.randomUUID().substring(0, 8);

    const tasks: TaskItem[] = (camp.sprintDays || []).map((sprint, idx) => ({
      id: "task_" + crypto.randomUUID().substring(0, 8),
      workspaceId,
      projectId,
      projectTitle: camp.title,
      campaignId: camp.id,
      entityType: "project",
      entityId: projectId,
      entityTitle: camp.title,
      text: sprint.day ? `[${sprint.day}] ${sprint.task}` : sprint.task || `Sprint Step ${idx + 1}`,
      completed: !!sprint.completed,
      status: sprint.completed ? "completed" : "todo",
      priority: "medium",
      category: "campaign-sprint",
      createdAt: now,
      completedAt: sprint.completed ? now : undefined,
    }));

    const createdMilestones: MilestoneRecord[] = (camp.milestones || []).map((m) => ({
      id: "mls_" + crypto.randomUUID().substring(0, 8),
      workspaceId,
      projectId,
      projectTitle: camp.title,
      releaseId: camp.releaseId,
      title: m.title,
      targetDate: m.date || camp.endDate || now.split("T")[0],
      status: m.completed ? "achieved" : "pending",
      deliverables: [],
      completed: !!m.completed,
      createdAt: now,
    }));

    if (createdMilestones.length > 0) {
      this.data.milestones.push(...createdMilestones);
    }

    const project: ProjectRecord = {
      id: projectId,
      workspaceId,
      releaseId: camp.releaseId,
      campaignId: camp.id,
      migratedFromCampaignId: camp.id,
      title: camp.title,
      description: camp.goal || camp.creativeDirection?.coreMessage || "Migrated Campaign Project",
      category: "Campaign",
      status: statusMap[camp.status] || "planning",
      priority: "high",
      budget: camp.budget || 0,
      currency: camp.currency || "USD",
      deadline: camp.endDate || new Date(Date.now() + 30 * 86400000).toISOString().split("T")[0],
      tags: Array.from(new Set(["migrated-campaign", ...(camp.platforms || []), camp.objective || "campaign"].filter(Boolean))),
      tasks,
      milestones: createdMilestones,
      createdAt: camp.createdAt || now,
      updatedAt: now,
    };

    this.data.projects.unshift(project);
    camp.projectId = project.id;
    camp.updatedAt = now;

    const relinkedCount = relinkChildren(project.id);
    this.save();
    return { project, campaign: camp, alreadyMigrated: false, relinkedCount };
  }

  // --- Business Documents ---
  public getBusinessDocuments(workspaceId: string): BusinessDocumentRecord[] {
    return this.data.business_documents.filter((d) => d.workspaceId === workspaceId);
  }

  public getBusinessDocumentById(documentId: string, workspaceId: string): BusinessDocumentRecord | undefined {
    return this.data.business_documents.find((d) => d.id === documentId && d.workspaceId === workspaceId);
  }

  public createBusinessDocument(workspaceId: string, data: Partial<BusinessDocumentRecord> & { title: string; documentType: BusinessDocumentRecord['documentType'] }): BusinessDocumentRecord {
    const now = new Date().toISOString();
    const doc: BusinessDocumentRecord = {
      id: "doc_" + crypto.randomUUID().substring(0, 8),
      workspaceId,
      documentType: data.documentType,
      title: data.title,
      status: data.status || 'draft',
      recipientName: data.recipientName,
      recipientCompany: data.recipientCompany,
      recipientEmail: data.recipientEmail,
      content: data.content || {},
      createdBy: data.createdBy,
      createdAt: now,
      updatedAt: now,
    };
    this.data.business_documents.push(doc);
    this.save();
    return doc;
  }

  public updateBusinessDocument(documentId: string, workspaceId: string, updates: Partial<BusinessDocumentRecord>): BusinessDocumentRecord {
    const doc = this.getBusinessDocumentById(documentId, workspaceId);
    if (!doc) throw new Error("Business document not found");
    Object.assign(doc, stripImmutableFields(updates), { updatedAt: new Date().toISOString() });
    this.save();
    return doc;
  }

  public deleteBusinessDocument(documentId: string, workspaceId: string): boolean {
    const initialLen = this.data.business_documents.length;
    this.data.business_documents = this.data.business_documents.filter((d) => !(d.id === documentId && d.workspaceId === workspaceId));
    const deleted = this.data.business_documents.length < initialLen;
    if (deleted) {
      this.save();
    }
    return deleted;
  }

  // --- Document Requests & Generated Documents (Phase 15) ---
  public getDocumentRequests(workspaceId?: string): DocumentRequestRecord[] {
    if (!this.data.document_requests) this.data.document_requests = [];
    const list = workspaceId
      ? this.data.document_requests.filter((r) => r.workspaceId === workspaceId)
      : [...this.data.document_requests];
    return list.sort((a, b) => (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt));
  }

  public getDocumentRequestById(id: string): DocumentRequestRecord | undefined {
    if (!this.data.document_requests) this.data.document_requests = [];
    return this.data.document_requests.find((r) => r.id === id);
  }

  public createDocumentRequest(
    workspaceId: string,
    data: Omit<DocumentRequestRecord, 'id' | 'workspaceId' | 'createdAt' | 'updatedAt' | 'status'> & {
      status?: DocumentRequestRecord['status'];
    }
  ): DocumentRequestRecord {
    if (!this.data.document_requests) this.data.document_requests = [];
    const now = new Date().toISOString();
    const req: DocumentRequestRecord = {
      id: 'dreq_' + crypto.randomUUID().substring(0, 8),
      workspaceId,
      userId: data.userId,
      templateId: data.templateId,
      templateName: data.templateName,
      templateCategory: data.templateCategory,
      audience: data.audience,
      scope: data.scope || 'evergreen',
      releaseId: data.releaseId,
      releaseTitle: data.releaseTitle,
      designFamily: data.designFamily,
      pageFormat: data.pageFormat,
      templateVersion: data.templateVersion || 1,
      status: data.status || 'requested',
      requestDetails: data.requestDetails,
      requestedFields: data.requestedFields || {},
      identitySnapshot: data.identitySnapshot,
      verifiedFields: data.verifiedFields || [],
      missingIdentityFields: data.missingIdentityFields || [],
      templateSnapshot: data.templateSnapshot,
      history: data.history || [
        {
          status: data.status || 'requested',
          actorId: data.userId,
          actorName: data.identitySnapshot?.ownerName || 'Workspace Member',
          note: data.requestDetails || 'Submitted document generation request.',
          at: now,
        },
      ],
      createdAt: now,
      updatedAt: now,
    };
    this.data.document_requests.push(req);
    this.save();
    emitAdminNotificationChange();
    return req;
  }

  public updateDocumentRequest(id: string, updates: Partial<DocumentRequestRecord>): DocumentRequestRecord {
    if (!this.data.document_requests) this.data.document_requests = [];
    const req = this.getDocumentRequestById(id);
    if (!req) throw new Error('Document request not found');
    Object.assign(req, stripImmutableFields(updates), { updatedAt: new Date().toISOString() });
    this.save();
    emitAdminNotificationChange();
    return req;
  }

  public getGeneratedDocuments(workspaceId?: string): GeneratedDocumentRecord[] {
    if (!this.data.generated_documents) this.data.generated_documents = [];
    const list = workspaceId
      ? this.data.generated_documents.filter((d) => d.workspaceId === workspaceId)
      : [...this.data.generated_documents];
    return list.sort((a, b) => (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt));
  }

  public getGeneratedDocumentById(id: string): GeneratedDocumentRecord | undefined {
    if (!this.data.generated_documents) this.data.generated_documents = [];
    return this.data.generated_documents.find((d) => d.id === id);
  }

  public createGeneratedDocument(
    data: Omit<GeneratedDocumentRecord, 'id' | 'createdAt' | 'updatedAt' | 'downloadCount'>
  ): GeneratedDocumentRecord {
    if (!this.data.generated_documents) this.data.generated_documents = [];
    const now = new Date().toISOString();
    const doc: GeneratedDocumentRecord = {
      ...data,
      id: 'gdoc_' + crypto.randomUUID().substring(0, 8),
      downloadCount: 0,
      createdAt: now,
      updatedAt: now,
    };
    this.data.generated_documents.push(doc);
    this.save();
    return doc;
  }

  public updateGeneratedDocument(
    id: string,
    updates: Partial<GeneratedDocumentRecord>
  ): GeneratedDocumentRecord | undefined {
    const doc = this.getGeneratedDocumentById(id);
    if (!doc) return undefined;
    Object.assign(doc, stripImmutableFields(updates), {
      updatedAt: new Date().toISOString(),
    });
    this.save();
    return doc;
  }

  public recordGeneratedDocumentDownload(id: string): GeneratedDocumentRecord | undefined {
    const doc = this.getGeneratedDocumentById(id);
    if (!doc) return undefined;
    doc.downloadCount = (doc.downloadCount || 0) + 1;
    doc.lastDownloadedAt = new Date().toISOString();
    doc.updatedAt = doc.lastDownloadedAt;
    this.save();
    return doc;
  }

  public getDocumentTemplateVersions(templateId?: string): DocumentTemplateVersionRecord[] {
    if (!this.data.document_template_versions) this.data.document_template_versions = [];
    const rows = templateId
      ? this.data.document_template_versions.filter((v) => v.templateId === templateId)
      : [...this.data.document_template_versions];
    return rows.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  }

  public addDocumentTemplateVersion(
    entry: Omit<DocumentTemplateVersionRecord, 'id' | 'createdAt'>
  ): DocumentTemplateVersionRecord {
    if (!this.data.document_template_versions) this.data.document_template_versions = [];
    const rec: DocumentTemplateVersionRecord = {
      ...entry,
      id: 'dtv_' + crypto.randomUUID().substring(0, 8),
      createdAt: new Date().toISOString(),
    };
    this.data.document_template_versions.unshift(rec);
    if (this.data.document_template_versions.length > 500) {
      this.data.document_template_versions = this.data.document_template_versions.slice(0, 500);
    }
    this.save();
    return rec;
  }

  // --- Content Pillars ---
  public getContentPillars(workspaceId: string): ContentPillarRecord[] {
    return this.data.content_pillars.filter((p) => p.workspaceId === workspaceId);
  }

  public createContentPillar(workspaceId: string, pillarData: Partial<ContentPillarRecord> & { name: string }): ContentPillarRecord {
    const pillar: ContentPillarRecord = {
      id: "pil_" + crypto.randomUUID().substring(0, 8),
      workspaceId,
      name: pillarData.name,
      description: pillarData.description || "",
      color: pillarData.color || "#EF4444",
      icon: pillarData.icon || "Sparkles",
      targetRatio: pillarData.targetRatio ?? 20,
      createdAt: new Date().toISOString(),
    };
    this.data.content_pillars.push(pillar);
    this.save();
    return pillar;
  }

  public updateContentPillar(pillarId: string, workspaceId: string, updates: Partial<ContentPillarRecord>): ContentPillarRecord {
    const pillar = this.data.content_pillars.find((p) => p.id === pillarId && p.workspaceId === workspaceId);
    if (!pillar) throw new Error("Content pillar not found");
    Object.assign(pillar, stripImmutableFields(updates));
    this.save();
    return pillar;
  }

  public deleteContentPillar(pillarId: string, workspaceId: string): boolean {
    const initialLen = this.data.content_pillars.length;
    this.data.content_pillars = this.data.content_pillars.filter((p) => !(p.id === pillarId && p.workspaceId === workspaceId));
    const deleted = this.data.content_pillars.length < initialLen;
    if (deleted) this.save();
    return deleted;
  }

  // --- Content Items ---
  public getContentItems(workspaceId: string): ContentItemRecord[] {
    const items = this.data.content_items.filter((c) => c.workspaceId === workspaceId);
    const releases = this.data.releases.filter((r) => r.workspaceId === workspaceId);
    const campaigns = this.data.campaigns.filter((c) => c.workspaceId === workspaceId);
    const products = this.data.products.filter((p) => p.workspaceId === workspaceId);
    const assets = this.data.assets.filter((a) => a.workspaceId === workspaceId);

    return items.map((item) => {
      const release = item.releaseId ? releases.find((r) => r.id === item.releaseId) : undefined;
      const campaign = item.campaignId ? campaigns.find((c) => c.id === item.campaignId) : undefined;
      const product = item.productId ? products.find((p) => p.id === item.productId) : undefined;

      const attachedAssetIds = new Set<string>();
      if (item.assetId) attachedAssetIds.add(item.assetId);
      if (Array.isArray(item.assetIds)) item.assetIds.forEach((id) => attachedAssetIds.add(id));

      const attachedAssets = Array.from(attachedAssetIds)
        .map((id) => assets.find((a) => a.id === id))
        .filter(Boolean);

      return {
        ...item,
        releaseTitle: item.releaseTitle || release?.title,
        campaignTitle: item.campaignTitle || campaign?.title,
        productName: item.productName || product?.name,
        attachedAssets: attachedAssets as any,
      };
    });
  }

  public createContentItem(workspaceId: string, itemData: Omit<ContentItemRecord, "id" | "workspaceId" | "createdAt">): ContentItemRecord {
    const releases = this.data.releases.filter((r) => r.workspaceId === workspaceId);
    const campaigns = this.data.campaigns.filter((c) => c.workspaceId === workspaceId);
    const products = this.data.products.filter((p) => p.workspaceId === workspaceId);

    const release = itemData.releaseId ? releases.find((r) => r.id === itemData.releaseId) : undefined;
    const campaign = itemData.campaignId ? campaigns.find((c) => c.id === itemData.campaignId) : undefined;
    const product = itemData.productId ? products.find((p) => p.id === itemData.productId) : undefined;

    const item: ContentItemRecord = {
      id: "cnt_" + crypto.randomUUID().substring(0, 8),
      workspaceId,
      ...itemData,
      releaseTitle: itemData.releaseTitle || release?.title,
      campaignTitle: itemData.campaignTitle || campaign?.title,
      productName: itemData.productName || product?.name,
      status: itemData.status || "idea",
      priority: itemData.priority || "MEDIUM",
      captionHook: itemData.captionHook || itemData.hook || itemData.concept || "",
      hook: itemData.hook || itemData.captionHook || "",
      copy: itemData.copy || itemData.caption || "",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    this.data.content_items.unshift(item);
    this.save();
    return item;
  }

  public createContentItemsBatch(workspaceId: string, items: Array<Omit<ContentItemRecord, "id" | "workspaceId" | "createdAt">>): ContentItemRecord[] {
    const createdList: ContentItemRecord[] = [];
    for (const itemData of items) {
      const created = this.createContentItem(workspaceId, itemData);
      createdList.push(created);
    }
    return createdList;
  }

  public duplicateContentItem(itemId: string, workspaceId: string): ContentItemRecord {
    const item = this.data.content_items.find((c) => c.id === itemId && c.workspaceId === workspaceId);
    if (!item) throw new Error("Content item not found");
    const cloneData = {
      ...item,
      title: `${item.title} (Copy)`,
      status: "draft" as ContentStatus,
    };
    delete (cloneData as any).id;
    delete (cloneData as any).createdAt;
    delete (cloneData as any).updatedAt;
    return this.createContentItem(workspaceId, cloneData);
  }

  public updateContentItem(itemId: string, workspaceId: string, updates: Partial<ContentItemRecord>): ContentItemRecord {
    const item = this.data.content_items.find((c) => c.id === itemId && c.workspaceId === workspaceId);
    if (!item) throw new Error("Content item not found");

    if (updates.releaseId && !updates.releaseTitle) {
      const rel = this.data.releases.find((r) => r.id === updates.releaseId && r.workspaceId === workspaceId);
      if (rel) updates.releaseTitle = rel.title;
    }
    if (updates.campaignId && !updates.campaignTitle) {
      const camp = this.data.campaigns.find((c) => c.id === updates.campaignId && c.workspaceId === workspaceId);
      if (camp) updates.campaignTitle = camp.title;
    }
    if (updates.productId && !updates.productName) {
      const prod = this.data.products.find((p) => p.id === updates.productId && p.workspaceId === workspaceId);
      if (prod) updates.productName = prod.name;
    }

    Object.assign(item, stripImmutableFields(updates), { updatedAt: new Date().toISOString() });
    this.save();
    return item;
  }

  public deleteContentItem(itemId: string, workspaceId: string): boolean {
    const initialLen = this.data.content_items.length;
    this.data.content_items = this.data.content_items.filter((c) => !(c.id === itemId && c.workspaceId === workspaceId));
    const deleted = this.data.content_items.length < initialLen;
    if (deleted) this.save();
    return deleted;
  }

  // --- Creative Memory ---
  public getCreativeMemory(workspaceId: string): CreativeMemoryRecord | undefined {
    return this.data.creative_memories.find((m) => m.workspaceId === workspaceId);
  }

  public updateCreativeMemory(workspaceId: string, updates: Partial<CreativeMemoryRecord>): CreativeMemoryRecord {
    let memory = this.getCreativeMemory(workspaceId);
    if (!memory) {
      memory = {
        id: "mem_" + crypto.randomUUID().substring(0, 8),
        workspaceId,
        identitySummary: "Keedohub Creative OS Profile",
        coreNarrative: "Building high-impact work",
        toneTraits: ["Bold", "Authentic"],
        visualRules: [],
        audioSignatures: [],
        doSay: [],
        dontSay: [],
        recentLearnings: [],
        keyMilestones: [],
        updatedAt: new Date().toISOString(),
      };
      this.data.creative_memories.push(memory);
    }
    const now = new Date().toISOString();
    Object.assign(memory, stripImmutableFields(updates), { updatedAt: now });

    // Sync narrative & guardrails to structured creative_memory_items via deterministic originKey
    if (!this.data.creative_memory_items) {
      this.data.creative_memory_items = [];
    }
    if (typeof updates.coreNarrative === "string" && updates.coreNarrative.trim()) {
      const narrativeItem = this.data.creative_memory_items.find(
        (m) => m.workspaceId === workspaceId && m.metadata?.originKey === "summary:narrative"
      );
      if (narrativeItem) {
        narrativeItem.content = updates.coreNarrative.trim();
        narrativeItem.updatedAt = now;
      } else {
        this.data.creative_memory_items.unshift({
          id: "mem_mig_" + crypto.createHash("sha1").update(`${workspaceId}:narrative`).digest("hex").slice(0, 10),
          workspaceId,
          category: "identity",
          scope: "workspace",
          title: "Core Narrative & Creative Identity",
          content: updates.coreNarrative.trim(),
          tags: ["narrative", "identity"],
          source: "user_explicit",
          confidence: 95,
          status: "active",
          isPinned: true,
          metadata: { originKey: "summary:narrative", memoryId: memory.id },
          createdAt: now,
          updatedAt: now,
        });
      }
    }
    if (Array.isArray(updates.dontSay) && updates.dontSay.length > 0) {
      const cleaned = updates.dontSay.map((d) => String(d).trim()).filter(Boolean);
      if (cleaned.length > 0) {
        const dontsItem = this.data.creative_memory_items.find(
          (m) => m.workspaceId === workspaceId && m.metadata?.originKey === "summary:donts"
        );
        if (dontsItem) {
          dontsItem.content = cleaned.join("; ");
          dontsItem.updatedAt = now;
        } else {
          this.data.creative_memory_items.unshift({
            id: "mem_mig_" + crypto.createHash("sha1").update(`${workspaceId}:donts`).digest("hex").slice(0, 10),
            workspaceId,
            category: "rule",
            scope: "workspace",
            title: "Things to Avoid (Voice & Style Guardrails)",
            content: cleaned.join("; "),
            tags: ["guardrail"],
            source: "user_explicit",
            confidence: 95,
            status: "active",
            isPinned: true,
            metadata: { originKey: "summary:donts", memoryId: memory.id },
            createdAt: now,
            updatedAt: now,
          });
        }
      }
    }

    this.save();
    return memory;
  }

  // ==========================================
  // PHASE 8: STRUCTURED CREATIVE MEMORY METHODS
  // ==========================================

  public getCreativeMemoryItems(
    workspaceId: string,
    options?: {
      category?: CreativeMemoryCategory;
      scope?: CreativeMemoryScope;
      entityType?: string;
      entityId?: string;
      status?: 'active' | 'archived';
      isPinned?: boolean;
      search?: string;
    }
  ): CreativeMemoryItemRecord[] {
    let items = (this.data.creative_memory_items || []).filter(
      (m) => m.workspaceId === workspaceId
    );

    if (options?.category) {
      items = items.filter((m) => m.category === options.category);
    }
    if (options?.scope) {
      items = items.filter((m) => m.scope === options.scope);
    }
    if (options?.entityType) {
      items = items.filter((m) => m.entityType === options.entityType);
    }
    if (options?.entityId) {
      items = items.filter((m) => m.entityId === options.entityId);
    }
    if (options?.status) {
      items = items.filter((m) => m.status === options.status);
    }
    if (options?.isPinned !== undefined) {
      items = items.filter((m) => m.isPinned === options.isPinned);
    }
    if (options?.search && options.search.trim()) {
      const q = options.search.toLowerCase().trim();
      items = items.filter(
        (m) =>
          m.title.toLowerCase().includes(q) ||
          m.content.toLowerCase().includes(q) ||
          (m.tags && m.tags.some((t) => t.toLowerCase().includes(q))) ||
          (m.entityName && m.entityName.toLowerCase().includes(q))
      );
    }

    return items.sort((a, b) => {
      // Pinned first, then newest
      if (a.isPinned && !b.isPinned) return -1;
      if (!a.isPinned && b.isPinned) return 1;
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    });
  }

  public getCreativeMemoryItemById(
    workspaceId: string,
    memoryId: string
  ): CreativeMemoryItemRecord | undefined {
    return (this.data.creative_memory_items || []).find(
      (m) => m.workspaceId === workspaceId && m.id === memoryId
    );
  }

  public createCreativeMemoryItem(
    workspaceId: string,
    data: Omit<CreativeMemoryItemRecord, 'id' | 'workspaceId' | 'createdAt' | 'updatedAt'>
  ): CreativeMemoryItemRecord {
    if (!this.data.creative_memory_items) {
      this.data.creative_memory_items = [];
    }

    const item: CreativeMemoryItemRecord = {
      id: "mem_" + crypto.randomUUID().substring(0, 8),
      workspaceId,
      userId: data.userId,
      category: data.category || 'preference',
      scope: data.scope || 'workspace',
      entityType: data.entityType,
      entityId: data.entityId,
      entityName: data.entityName,
      title: data.title,
      content: data.content,
      tags: data.tags || [],
      source: data.source || 'user_explicit',
      confidence: data.confidence !== undefined ? data.confidence : 100,
      status: data.status || 'active',
      isPinned: !!data.isPinned,
      supersedesMemoryId: data.supersedesMemoryId,
      supersededByMemoryId: data.supersededByMemoryId,
      assetReferenceId: data.assetReferenceId,
      assetReferenceName: data.assetReferenceName,
      assetReferenceUrl: data.assetReferenceUrl,
      metadata: data.metadata,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    // If supersedes another memory, update the parent memory to point to this new one
    if (item.supersedesMemoryId) {
      const oldMem = this.getCreativeMemoryItemById(workspaceId, item.supersedesMemoryId);
      if (oldMem) {
        oldMem.supersededByMemoryId = item.id;
        oldMem.updatedAt = new Date().toISOString();
      }
    }

    this.data.creative_memory_items.unshift(item);
    this.save();
    return item;
  }

  public updateCreativeMemoryItem(
    workspaceId: string,
    memoryId: string,
    updates: Partial<CreativeMemoryItemRecord>
  ): CreativeMemoryItemRecord {
    const item = this.getCreativeMemoryItemById(workspaceId, memoryId);
    if (!item) {
      throw new Error(`Creative memory item ${memoryId} not found in workspace ${workspaceId}`);
    }

    const now = new Date().toISOString();
    Object.assign(item, stripImmutableFields(updates), {
      updatedAt: now,
    });

    if (typeof updates.content === "string") {
      const originKey = item.metadata?.originKey;
      const summaryMem = this.getCreativeMemory(workspaceId);
      if (summaryMem && originKey === "summary:narrative") {
        summaryMem.coreNarrative = updates.content.trim();
        summaryMem.updatedAt = now;
      } else if (summaryMem && originKey === "summary:donts") {
        summaryMem.dontSay = updates.content.split(";").map((s) => s.trim()).filter(Boolean);
        summaryMem.updatedAt = now;
      }
    }

    this.save();
    return item;
  }

  public deleteCreativeMemoryItem(workspaceId: string, memoryId: string): boolean {
    if (!this.data.creative_memory_items) return false;
    const initialLen = this.data.creative_memory_items.length;
    this.data.creative_memory_items = this.data.creative_memory_items.filter(
      (m) => !(m.workspaceId === workspaceId && m.id === memoryId)
    );
    if (this.data.creative_memory_items.length !== initialLen) {
      this.save();
      return true;
    }
    return false;
  }

  public archiveCreativeMemoryItem(
    workspaceId: string,
    memoryId: string,
    archive: boolean = true
  ): CreativeMemoryItemRecord {
    return this.updateCreativeMemoryItem(workspaceId, memoryId, {
      status: archive ? 'archived' : 'active',
    });
  }

  public togglePinCreativeMemoryItem(
    workspaceId: string,
    memoryId: string
  ): CreativeMemoryItemRecord {
    const item = this.getCreativeMemoryItemById(workspaceId, memoryId);
    if (!item) {
      throw new Error(`Creative memory item ${memoryId} not found`);
    }
    return this.updateCreativeMemoryItem(workspaceId, memoryId, {
      isPinned: !item.isPinned,
    });
  }

  public supersedeCreativeMemory(
    workspaceId: string,
    oldMemoryId: string,
    newMemoryData: Omit<CreativeMemoryItemRecord, 'id' | 'workspaceId' | 'createdAt' | 'updatedAt'>
  ): { oldMemory: CreativeMemoryItemRecord; newMemory: CreativeMemoryItemRecord } {
    const oldMem = this.getCreativeMemoryItemById(workspaceId, oldMemoryId);
    if (!oldMem) {
      throw new Error(`Old memory item ${oldMemoryId} not found to supersede`);
    }

    const newMem = this.createCreativeMemoryItem(workspaceId, {
      ...newMemoryData,
      supersedesMemoryId: oldMemoryId,
    });

    oldMem.supersededByMemoryId = newMem.id;
    oldMem.updatedAt = new Date().toISOString();
    this.save();

    return { oldMemory: oldMem, newMemory: newMem };
  }

  // --- Memory Candidates (AI Inferences awaiting confirmation) ---
  public getMemoryCandidates(
    workspaceId: string,
    status?: 'pending' | 'saved' | 'dismissed'
  ): MemoryCandidateRecord[] {
    let list = (this.data.memory_candidates || []).filter(
      (c) => c.workspaceId === workspaceId
    );
    if (status) {
      list = list.filter((c) => c.status === status);
    }
    return list.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }

  public createMemoryCandidate(
    workspaceId: string,
    data: Omit<MemoryCandidateRecord, 'id' | 'workspaceId' | 'createdAt'>
  ): MemoryCandidateRecord {
    if (!this.data.memory_candidates) {
      this.data.memory_candidates = [];
    }

    const candidate: MemoryCandidateRecord = {
      id: "mcand_" + crypto.randomUUID().substring(0, 8),
      workspaceId,
      title: data.title,
      content: data.content,
      category: data.category || 'preference',
      scope: data.scope || 'workspace',
      entityType: data.entityType,
      entityId: data.entityId,
      entityName: data.entityName,
      sourceContext: data.sourceContext || 'Creative Brain Intelligence',
      confidence: data.confidence !== undefined ? data.confidence : 85,
      tags: data.tags || [],
      status: data.status || 'pending',
      createdAt: new Date().toISOString(),
    };

    this.data.memory_candidates.unshift(candidate);
    this.save();
    return candidate;
  }

  public resolveMemoryCandidate(
    workspaceId: string,
    candidateId: string,
    action: 'save' | 'dismiss',
    edits?: Partial<CreativeMemoryItemRecord>
  ): { candidate: MemoryCandidateRecord; savedMemory?: CreativeMemoryItemRecord } {
    const candidate = (this.data.memory_candidates || []).find(
      (c) => c.workspaceId === workspaceId && c.id === candidateId
    );
    if (!candidate) {
      throw new Error(`Candidate ${candidateId} not found in workspace`);
    }

    if (action === 'dismiss') {
      candidate.status = 'dismissed';
      this.save();
      return { candidate };
    }

    // Save as active memory
    candidate.status = 'saved';
    const savedMemory = this.createCreativeMemoryItem(workspaceId, {
      title: edits?.title || candidate.title,
      content: edits?.content || candidate.content,
      category: edits?.category || candidate.category,
      scope: edits?.scope || candidate.scope,
      entityType: (edits?.entityType || candidate.entityType) as any,
      entityId: edits?.entityId || candidate.entityId,
      entityName: edits?.entityName || candidate.entityName,
      tags: edits?.tags || candidate.tags,
      source: 'ai_extracted',
      confidence: candidate.confidence,
      status: 'active',
      isPinned: edits?.isPinned !== undefined ? edits.isPinned : false,
      metadata: {
        candidateId: candidate.id,
        sourceContext: candidate.sourceContext,
      },
    });

    this.save();
    return { candidate, savedMemory };
  }

  // --- Memory Block Rules (Guardrails) ---
  public getMemoryBlockRules(workspaceId: string): MemoryBlockRuleRecord[] {
    return (this.data.memory_block_rules || []).filter(
      (r) => r.workspaceId === workspaceId
    );
  }

  public createMemoryBlockRule(
    workspaceId: string,
    data: { pattern: string; reason: string }
  ): MemoryBlockRuleRecord {
    if (!this.data.memory_block_rules) {
      this.data.memory_block_rules = [];
    }

    const rule: MemoryBlockRuleRecord = {
      id: "mblock_" + crypto.randomUUID().substring(0, 8),
      workspaceId,
      pattern: data.pattern,
      reason: data.reason,
      createdAt: new Date().toISOString(),
    };

    this.data.memory_block_rules.unshift(rule);
    this.save();
    return rule;
  }

  public deleteMemoryBlockRule(workspaceId: string, ruleId: string): boolean {
    if (!this.data.memory_block_rules) return false;
    const initialLen = this.data.memory_block_rules.length;
    this.data.memory_block_rules = this.data.memory_block_rules.filter(
      (r) => !(r.workspaceId === workspaceId && r.id === ruleId)
    );
    if (this.data.memory_block_rules.length !== initialLen) {
      this.save();
      return true;
    }
    return false;
  }

  // --- Notifications & Activity ---
  public getWorkspaceNotificationPreferences(workspaceId: string): WorkspaceNotificationPreferences {
    const ws = this.getWorkspaceById(workspaceId);
    const saved = (ws?.settings as any)?.notificationPreferences;
    return {
      ...DEFAULT_NOTIFICATION_PREFERENCES,
      ...(saved && typeof saved === "object" ? saved : {}),
    };
  }

  public updateWorkspaceNotificationPreferences(
    workspaceId: string,
    patch: Partial<WorkspaceNotificationPreferences>
  ): WorkspaceNotificationPreferences {
    const ws = this.getWorkspaceById(workspaceId);
    if (!ws) throw new Error("Workspace not found");
    const current = this.getWorkspaceNotificationPreferences(workspaceId);
    const next: WorkspaceNotificationPreferences = {
      lifecycleUpdates: typeof patch.lifecycleUpdates === "boolean" ? patch.lifecycleUpdates : current.lifecycleUpdates,
      clarificationAlerts: typeof patch.clarificationAlerts === "boolean" ? patch.clarificationAlerts : current.clarificationAlerts,
      reviewReadyAlerts: typeof patch.reviewReadyAlerts === "boolean" ? patch.reviewReadyAlerts : current.reviewReadyAlerts,
      revisionAlerts: typeof patch.revisionAlerts === "boolean" ? patch.revisionAlerts : current.revisionAlerts,
      deliveryAlerts: typeof patch.deliveryAlerts === "boolean" ? patch.deliveryAlerts : current.deliveryAlerts,
      blockedAlerts: typeof patch.blockedAlerts === "boolean" ? patch.blockedAlerts : current.blockedAlerts,
      billingAlerts: typeof patch.billingAlerts === "boolean" ? patch.billingAlerts : current.billingAlerts ?? true,
      releaseAlerts: typeof patch.releaseAlerts === "boolean" ? patch.releaseAlerts : current.releaseAlerts ?? true,
      opportunityAlerts:
        typeof patch.opportunityAlerts === "boolean" ? patch.opportunityAlerts : current.opportunityAlerts ?? true,
      careerJourneyAlerts:
        typeof patch.careerJourneyAlerts === "boolean"
          ? patch.careerJourneyAlerts
          : current.careerJourneyAlerts ?? true,
      emailNotifications: typeof patch.emailNotifications === "boolean" ? patch.emailNotifications : current.emailNotifications ?? false,
      weeklyDigestOptIn: typeof patch.weeklyDigestOptIn === "boolean" ? patch.weeklyDigestOptIn : current.weeklyDigestOptIn ?? false,
      digestFrequency:
        patch.digestFrequency === "daily" ||
        patch.digestFrequency === "weekly" ||
        patch.digestFrequency === "biweekly" ||
        patch.digestFrequency === "off"
          ? patch.digestFrequency
          : current.digestFrequency ?? "weekly",
      resourceDropAlerts: typeof patch.resourceDropAlerts === "boolean" ? patch.resourceDropAlerts : current.resourceDropAlerts ?? true,
      quietMode: typeof patch.quietMode === "boolean" ? patch.quietMode : current.quietMode ?? false,
      maxWeeklyLifecycleEmails:
        typeof patch.maxWeeklyLifecycleEmails === "number" && Number.isFinite(patch.maxWeeklyLifecycleEmails)
          ? Math.max(0, Math.min(7, Math.round(patch.maxWeeklyLifecycleEmails)))
          : current.maxWeeklyLifecycleEmails ?? 2,
      unsubscribedAt:
        patch.unsubscribedAt !== undefined ? patch.unsubscribedAt : current.unsubscribedAt ?? null,
    };
    ws.settings = {
      ...(ws.settings || {}),
      notificationPreferences: next,
    };
    ws.updatedAt = new Date().toISOString();
    // Synchronize workspace owner email opt-out with newsletter subscribers & culture prefs
    if (ws.ownerId) {
      const owner = this.getUserById(ws.ownerId);
      if (owner?.email) {
        const sub = (this.data.newsletter_subscribers || []).find(
          (n) => n.email.toLowerCase() === owner.email.toLowerCase()
        );
        if (sub && next.unsubscribedAt) {
          sub.status = "unsubscribed";
          sub.updatedAt = ws.updatedAt;
        } else if (sub && typeof patch.weeklyDigestOptIn === "boolean") {
          sub.status = patch.weeklyDigestOptIn && !next.unsubscribedAt ? "active" : "unsubscribed";
          if (next.digestFrequency === "weekly" || next.digestFrequency === "biweekly") {
            sub.frequency = next.digestFrequency;
          } else if (next.digestFrequency === "daily") {
            sub.frequency = "weekly";
          }
          sub.updatedAt = ws.updatedAt;
        }
      }
      if (typeof patch.weeklyDigestOptIn === "boolean" || next.unsubscribedAt) {
        this.updateUserCulturePreferences(ws.ownerId, {
          weeklyDigestOptIn: Boolean(!next.unsubscribedAt && next.weeklyDigestOptIn),
          ...(next.digestFrequency === "weekly" || next.digestFrequency === "biweekly"
            ? { digestFrequency: next.digestFrequency }
            : next.digestFrequency === "daily"
            ? { digestFrequency: "weekly" }
            : {}),
        });
      }
    }
    this.save();
    return next;
  }

  public getSavedFeedIds(workspaceId: string): string[] {
    const ws = this.getWorkspaceById(workspaceId);
    const ids = (ws?.settings as any)?.savedFeedIds;
    return Array.isArray(ids) ? ids.filter((id: unknown) => typeof id === "string") : [];
  }

  public setFeedItemSaved(workspaceId: string, itemId: string, saved: boolean): string[] {
    const ws = this.getWorkspaceById(workspaceId);
    if (!ws) throw new Error("Workspace not found");
    const current = this.getSavedFeedIds(workspaceId);
    const next = saved
      ? Array.from(new Set([itemId, ...current])).slice(0, 120)
      : current.filter((id) => id !== itemId);
    ws.settings = {
      ...(ws.settings || {}),
      savedFeedIds: next,
    };
    ws.updatedAt = new Date().toISOString();
    this.save();
    return next;
  }

  public getFeedAnnouncements(): Array<{
    id: string;
    title: string;
    summary: string;
    category: 'platform_update' | 'editorial_spotlight' | 'community_call' | 'career_guide';
    ctaLabel?: string;
    ctaTarget?: string;
    genres?: string[];
    stages?: string[];
    pinned?: boolean;
    status: 'draft' | 'published' | 'archived';
    createdAt: string;
    updatedAt: string;
    createdBy?: string;
  }> {
    const list = (this.data.platform_settings as any)?.artistFeedAnnouncements;
    return Array.isArray(list) ? list : [];
  }

  public upsertFeedAnnouncement(
    payload: {
      id?: string;
      title: string;
      summary: string;
      category: 'platform_update' | 'editorial_spotlight' | 'community_call' | 'career_guide';
      ctaLabel?: string;
      ctaTarget?: string;
      genres?: string[];
      stages?: string[];
      pinned?: boolean;
      status?: 'draft' | 'published' | 'archived';
      createdBy?: string;
    }
  ) {
    const settings: any = this.data.platform_settings || {};
    if (!Array.isArray(settings.artistFeedAnnouncements)) {
      settings.artistFeedAnnouncements = [];
    }
    const now = new Date().toISOString();
    const existing = payload.id
      ? settings.artistFeedAnnouncements.find((a: any) => a.id === payload.id)
      : null;
    if (existing) {
      existing.title = payload.title.trim();
      existing.summary = payload.summary.trim();
      existing.category = payload.category;
      existing.ctaLabel = payload.ctaLabel?.trim() || undefined;
      existing.ctaTarget = payload.ctaTarget?.trim() || undefined;
      existing.genres = Array.isArray(payload.genres) ? payload.genres : [];
      existing.stages = Array.isArray(payload.stages) ? payload.stages : [];
      existing.pinned = Boolean(payload.pinned);
      existing.status = payload.status || existing.status || "published";
      existing.updatedAt = now;
      this.save();
      return existing;
    }
    const created = {
      id: "ann_" + crypto.randomUUID().substring(0, 8),
      title: payload.title.trim(),
      summary: payload.summary.trim(),
      category: payload.category,
      ctaLabel: payload.ctaLabel?.trim() || undefined,
      ctaTarget: payload.ctaTarget?.trim() || undefined,
      genres: Array.isArray(payload.genres) ? payload.genres : [],
      stages: Array.isArray(payload.stages) ? payload.stages : [],
      pinned: Boolean(payload.pinned),
      status: payload.status || "published",
      createdAt: now,
      updatedAt: now,
      createdBy: payload.createdBy,
    };
    settings.artistFeedAnnouncements.unshift(created);
    this.data.platform_settings = settings;
    this.save();
    return created;
  }

  public deleteFeedAnnouncement(id: string): boolean {
    const settings: any = this.data.platform_settings || {};
    if (!Array.isArray(settings.artistFeedAnnouncements)) return false;
    const before = settings.artistFeedAnnouncements.length;
    settings.artistFeedAnnouncements = settings.artistFeedAnnouncements.filter((a: any) => a.id !== id);
    if (settings.artistFeedAnnouncements.length !== before) {
      this.save();
      return true;
    }
    return false;
  }

  public getNotifications(
    workspaceId: string,
    userId?: string,
    options?: {
      category?: string;
      severity?: string;
      unreadOnly?: boolean;
      resolved?: boolean;
      limit?: number;
      offset?: number;
    }
  ): NotificationRecord[] {
    let list = (this.data.notifications || []).filter(
      (n) => n.workspaceId === workspaceId && (!n.userId || !userId || n.userId === userId)
    );

    if (options?.category) {
      list = list.filter((n) => n.category === options.category);
    }
    if (options?.severity) {
      list = list.filter((n) => n.severity === options.severity);
    }
    if (options?.unreadOnly === true) {
      list = list.filter((n) => !n.read);
    }
    if (options?.resolved !== undefined) {
      list = list.filter((n) => Boolean(n.resolved) === options.resolved);
    }

    list.sort((a, b) => {
      const aMs = Date.parse((a as any).timestamp || a.createdAt || "") || 0;
      const bMs = Date.parse((b as any).timestamp || b.createdAt || "") || 0;
      return bMs - aMs;
    });

    const offset = Math.max(0, options?.offset || 0);
    const limit = Math.min(1000, Math.max(1, options?.limit || 80));
    return list.slice(offset, offset + limit);
  }

  public getNotificationCount(
    workspaceId: string,
    userId?: string,
    options?: {
      category?: string;
      severity?: string;
      unreadOnly?: boolean;
      resolved?: boolean;
    }
  ): number {
    let list = (this.data.notifications || []).filter(
      (n) => n.workspaceId === workspaceId && (!n.userId || !userId || n.userId === userId)
    );
    if (options?.category) list = list.filter((n) => n.category === options.category);
    if (options?.severity) list = list.filter((n) => n.severity === options.severity);
    if (options?.unreadOnly === true) list = list.filter((n) => !n.read);
    if (options?.resolved !== undefined) list = list.filter((n) => Boolean(n.resolved) === options.resolved);
    return list.length;
  }

  public getNotificationOutbox(workspaceId: string): NotificationOutboxRecord[] {
    if (!this.data.notification_outbox) this.data.notification_outbox = [];
    return this.data.notification_outbox.filter((o) => o.workspaceId === workspaceId);
  }

  public getAllNotificationOutboxRecords(): NotificationOutboxRecord[] {
    if (!this.data.notification_outbox) this.data.notification_outbox = [];
    return this.data.notification_outbox;
  }

  public getNotificationOutboxRecordById(id: string): NotificationOutboxRecord | undefined {
    if (!this.data.notification_outbox) this.data.notification_outbox = [];
    return this.data.notification_outbox.find((o) => o.id === id);
  }

  public addNotificationOutboxRecord(record: NotificationOutboxRecord): void {
    if (!this.data.notification_outbox) this.data.notification_outbox = [];
    this.data.notification_outbox.unshift(record);
    if (this.data.notification_outbox.length > 500) {
      this.data.notification_outbox = this.data.notification_outbox.slice(0, 500);
    }
    this.save();
    if (record.status === "failed") {
      emitAdminNotificationChange();
    }
  }

  public updateNotificationOutboxRecord(
    id: string,
    patch: Partial<NotificationOutboxRecord>
  ): NotificationOutboxRecord | undefined {
    if (!this.data.notification_outbox) this.data.notification_outbox = [];
    const item = this.data.notification_outbox.find((o) => o.id === id);
    if (item) {
      Object.assign(item, patch, { updatedAt: new Date().toISOString() });
      this.save();
      return item;
    }
    return undefined;
  }

  // ---- Email Studio Template Overrides & Version History ----
  public listEmailTemplateOverrides(): EmailTemplateOverrideRecord[] {
    if (!this.data.email_templates) this.data.email_templates = [];
    return [...this.data.email_templates];
  }

  public getEmailTemplateOverride(templateId: string): EmailTemplateOverrideRecord | undefined {
    if (!this.data.email_templates) this.data.email_templates = [];
    return this.data.email_templates.find((t) => t.templateId === templateId);
  }

  public saveEmailTemplateOverride(params: {
    templateId: string;
    subject: string;
    preheader?: string;
    headline: string;
    body: string;
    ctaLabel?: string;
    footerNote?: string;
    action?: 'publish' | 'rollback';
    changeNote?: string;
    actorUserId: string;
    actorEmail: string;
    actorName?: string;
  }): { override: EmailTemplateOverrideRecord; version: EmailTemplateVersionRecord } {
    if (!this.data.email_templates) this.data.email_templates = [];
    if (!this.data.email_template_versions) this.data.email_template_versions = [];

    const now = new Date().toISOString();
    const existingVersions = this.data.email_template_versions.filter(
      (v) => v.templateId === params.templateId
    );
    const maxVersion = existingVersions.reduce((m, v) => Math.max(m, v.versionNumber || 0), 0);
    const nextVersion = maxVersion + 1;

    const existing = this.data.email_templates.find((t) => t.templateId === params.templateId);
    let override: EmailTemplateOverrideRecord;
    if (existing) {
      override = {
        ...existing,
        subject: params.subject,
        preheader: params.preheader,
        headline: params.headline,
        body: params.body,
        ctaLabel: params.ctaLabel,
        footerNote: params.footerNote,
        versionNumber: nextVersion,
        status: 'published',
        updatedByUserId: params.actorUserId,
        updatedByEmail: params.actorEmail,
        updatedByName: params.actorName,
        changeNote: params.changeNote,
        updatedAt: now,
      };
      const idx = this.data.email_templates.findIndex((t) => t.templateId === params.templateId);
      this.data.email_templates[idx] = override;
    } else {
      override = {
        id: params.templateId,
        templateId: params.templateId,
        subject: params.subject,
        preheader: params.preheader,
        headline: params.headline,
        body: params.body,
        ctaLabel: params.ctaLabel,
        footerNote: params.footerNote,
        versionNumber: nextVersion,
        status: 'published',
        updatedByUserId: params.actorUserId,
        updatedByEmail: params.actorEmail,
        updatedByName: params.actorName,
        changeNote: params.changeNote,
        createdAt: now,
        updatedAt: now,
      };
      this.data.email_templates.push(override);
    }

    const version: EmailTemplateVersionRecord = {
      id: `emv_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`,
      templateId: params.templateId,
      versionNumber: nextVersion,
      subject: params.subject,
      preheader: params.preheader,
      headline: params.headline,
      body: params.body,
      ctaLabel: params.ctaLabel,
      footerNote: params.footerNote,
      status: 'published',
      action: params.action || 'publish',
      changeNote: params.changeNote,
      savedByUserId: params.actorUserId,
      savedByEmail: params.actorEmail,
      savedByName: params.actorName,
      createdAt: now,
    };
    this.data.email_template_versions.unshift(version);
    // Keep up to 100 versions per template to avoid unbounded growth
    const forThisTemplate = this.data.email_template_versions.filter(
      (v) => v.templateId === params.templateId
    );
    if (forThisTemplate.length > 100) {
      const keepIds = new Set(forThisTemplate.slice(0, 100).map((v) => v.id));
      this.data.email_template_versions = this.data.email_template_versions.filter(
        (v) => v.templateId !== params.templateId || keepIds.has(v.id)
      );
    }
    this.save();
    return { override, version };
  }

  public resetEmailTemplateOverride(params: {
    templateId: string;
    actorUserId: string;
    actorEmail: string;
    actorName?: string;
    reason?: string;
  }): boolean {
    if (!this.data.email_templates) this.data.email_templates = [];
    if (!this.data.email_template_versions) this.data.email_template_versions = [];
    const idx = this.data.email_templates.findIndex((t) => t.templateId === params.templateId);
    if (idx === -1) return false;
    const removed = this.data.email_templates[idx];
    const now = new Date().toISOString();
    const maxVersion = this.data.email_template_versions
      .filter((v) => v.templateId === params.templateId)
      .reduce((m, v) => Math.max(m, v.versionNumber || 0), 0);

    this.data.email_template_versions.unshift({
      id: `emv_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`,
      templateId: params.templateId,
      versionNumber: maxVersion + 1,
      subject: removed.subject,
      preheader: removed.preheader,
      headline: removed.headline,
      body: removed.body,
      ctaLabel: removed.ctaLabel,
      footerNote: removed.footerNote,
      status: 'rolled_back_snapshot',
      action: 'reset_default',
      changeNote: params.reason || 'Reset to built-in default template',
      savedByUserId: params.actorUserId,
      savedByEmail: params.actorEmail,
      savedByName: params.actorName,
      createdAt: now,
    });
    this.data.email_templates.splice(idx, 1);
    this.save();
    return true;
  }

  public listEmailTemplateVersions(templateId: string): EmailTemplateVersionRecord[] {
    if (!this.data.email_template_versions) this.data.email_template_versions = [];
    return this.data.email_template_versions
      .filter((v) => v.templateId === templateId)
      .sort((a, b) => b.versionNumber - a.versionNumber);
  }

  public getEmailTemplateVersionById(versionId: string): EmailTemplateVersionRecord | undefined {
    if (!this.data.email_template_versions) this.data.email_template_versions = [];
    return this.data.email_template_versions.find((v) => v.id === versionId);
  }

  public emitOperationalNotification(
    workspaceId: string,
    params: {
      eventType:
        | 'lifecycleUpdates'
        | 'clarificationAlerts'
        | 'reviewReadyAlerts'
        | 'revisionAlerts'
        | 'deliveryAlerts'
        | 'blockedAlerts'
        | 'releaseAlerts'
        | 'opportunityAlerts'
        | 'careerJourneyAlerts';
      fingerprint: string;
      title: string;
      message: string;
      category?: string;
      severity?: 'critical' | 'high' | 'medium' | 'low';
      type?: 'info' | 'success' | 'warning' | 'request' | 'critical';
      actionTab?: string;
      actionLabel?: string;
      entityType?: string;
      entityId?: string;
      entityTitle?: string;
      link?: string;
      userId?: string;
    }
  ): NotificationRecord | null {
    const prefs = this.getWorkspaceNotificationPreferences(workspaceId);
    const prefKey = params.eventType as keyof WorkspaceNotificationPreferences;
    if (prefKey && prefKey in prefs && prefs[prefKey] === false) {
      return null;
    }
    if (
      prefs.quietMode &&
      (params.eventType === "lifecycleUpdates" ||
        params.eventType === "opportunityAlerts" ||
        params.eventType === "careerJourneyAlerts")
    ) {
      return null;
    }

    const existing = this.data.notifications.find(
      (n) => n.workspaceId === workspaceId && n.fingerprint === params.fingerprint
    );
    const now = new Date().toISOString();
    if (existing) {
      if (existing.resolved) {
        return existing;
      }
      existing.title = params.title;
      existing.message = params.message;
      existing.read = false;
      existing.createdAt = now;
      if (params.actionTab) existing.actionTab = params.actionTab;
      if (params.actionLabel) existing.actionLabel = params.actionLabel;
      if (params.link) existing.link = params.link;
      const existingIdx = this.data.notifications.indexOf(existing);
      if (existingIdx > 0) {
        this.data.notifications.splice(existingIdx, 1);
        this.data.notifications.unshift(existing);
      }
      this.save();
      emitWorkspaceNotificationChange(workspaceId);
      return existing;
    }

    const notif: NotificationRecord = {
      id: "notif_" + crypto.randomUUID().substring(0, 8),
      workspaceId,
      userId: params.userId,
      fingerprint: params.fingerprint,
      title: params.title,
      message: params.message,
      category: params.category || "production",
      severity: params.severity || "medium",
      type: params.type || "info",
      read: false,
      resolved: false,
      actionTab: params.actionTab || "my-work",
      actionLabel: params.actionLabel || "Open My Work",
      entityType: params.entityType || "production_job",
      entityId: params.entityId,
      entityTitle: params.entityTitle,
      link: params.link,
      createdAt: now,
    };
    this.data.notifications.unshift(notif);
    this.save();
    emitWorkspaceNotificationChange(workspaceId);
    return notif;
  }

  public resolveNotificationsByFingerprintPrefix(workspaceId: string, prefix: string): void {
    const now = new Date().toISOString();
    let changed = false;
    for (const n of this.data.notifications) {
      if (n.workspaceId === workspaceId && !n.resolved && n.fingerprint && n.fingerprint.startsWith(prefix)) {
        n.resolved = true;
        n.resolvedAt = now;
        changed = true;
      }
    }
    if (changed) {
      this.save();
      emitWorkspaceNotificationChange(workspaceId);
    }
  }

  public addNotification(
    workspaceId: string,
    title: string,
    message: string,
    type: 'info' | 'success' | 'warning' | 'request' = 'info',
    link?: string,
    userId?: string
  ): NotificationRecord {
    const notif: NotificationRecord = {
      id: "notif_" + crypto.randomUUID().substring(0, 8),
      workspaceId,
      userId,
      title,
      message,
      type,
      read: false,
      link,
      createdAt: new Date().toISOString(),
    };
    this.data.notifications.unshift(notif);
    this.save();
    emitWorkspaceNotificationChange(workspaceId);
    return notif;
  }

  public markNotificationRead(notifId: string, workspaceId: string): boolean {
    const notif = this.data.notifications.find((n) => n.id === notifId && n.workspaceId === workspaceId);
    if (notif) {
      if (!notif.read) {
        notif.read = true;
        this.save();
        emitWorkspaceNotificationChange(workspaceId);
      }
      return true;
    }
    return false;
  }

  public getActivityLogs(workspaceId: string): ActivityLogRecord[] {
    return this.data.activity_logs.filter((a) => a.workspaceId === workspaceId).slice(0, 50);
  }

  public logActivity(
    workspaceId: string,
    userId: string,
    userEmail: string,
    action: string,
    entityType: string,
    entityId: string,
    details: string
  ): ActivityLogRecord {
    const log: ActivityLogRecord = {
      id: "act_" + crypto.randomUUID().substring(0, 8),
      workspaceId,
      userId,
      userEmail,
      action,
      entityType,
      entityId,
      details,
      createdAt: new Date().toISOString(),
    };
    this.data.activity_logs.unshift(log);
    this.save();
    return log;
  }

  // --- Creative Studio Brief Requests ---
  // ==========================================
  // PHASE 3 — ADMIN PRODUCTION CENTER (cross-workspace, admin only)
  // ==========================================

  public getAllCreativeRequests(): CreativeRequestRecord[] {
    return [...(this.data.creative_requests || [])].sort(
      (a, b) => (b.createdAt || "").localeCompare(a.createdAt || "")
    );
  }

  public getCreativeRequestById(id: string): CreativeRequestRecord | undefined {
    return (this.data.creative_requests || []).find((r) => r.id === id);
  }

  public updateCreativeRequestById(id: string, updates: Partial<CreativeRequestRecord>): CreativeRequestRecord {
    const req = (this.data.creative_requests || []).find((r) => r.id === id);
    if (!req) throw new Error("Creative request not found");
    Object.assign(req, updates, { updatedAt: new Date().toISOString() });
    this.save();
    return req;
  }

  public addCreativeRequestRevision(
    requestId: string,
    revision: Omit<CreativeRequestRevisionRecord, "id" | "requestId" | "createdAt">,
    options?: { syncFromJob?: boolean }
  ): CreativeRequestRevisionRecord {
    const req = (this.data.creative_requests || []).find((r) => r.id === requestId);
    if (!req) throw new Error("Creative request not found");
    if (isTerminalRequestStatus(req.lifecycleStatus)) {
      throw new Error(`Cannot add revision in terminal status ${req.lifecycleStatus}`);
    }
    if (!req.revisions) req.revisions = [];
    const now = new Date().toISOString();
    const created: CreativeRequestRevisionRecord = {
      id: "rev_" + crypto.randomUUID().substring(0, 8),
      requestId,
      createdAt: now,
      ...revision,
    };
    req.revisions.unshift(created);
    req.revisionCount = (req.revisionCount || 0) + 1;
    req.lifecycleStatus = "REVISION_REQUESTED";
    req.status = "revision";
    req.updatedAt = now;

    if (!options?.syncFromJob) {
      const pairedJob = (this.data.production_jobs || []).find((j) => j.requestId === req.id || j.id === "pjob_" + req.id);
      if (pairedJob && !isTerminalJobStatus(pairedJob.status)) {
        pairedJob.revisions = pairedJob.revisions || [];
        pairedJob.revisions.unshift({
          id: "prev_" + crypto.randomUUID().substring(0, 8),
          jobId: pairedJob.id,
          reason: revision.reason || "Client Revision Request",
          requestedChanges: revision.feedbackNotes || revision.instructions || revision.reason || "Changes requested",
          referenceUrl: revision.referenceUrl,
          requestedBy: revision.requestedByName || (revision.requestedBy === "admin" ? "Studio Admin" : "Client"),
          requesterId: revision.requestedByUserId || req.userId,
          status: "OPEN",
          createdAt: now,
        });
        for (const ap of pairedJob.approvals || []) {
          if (!ap.superseded) {
            ap.superseded = true;
            ap.supersededAt = now;
          }
        }
        for (const del of pairedJob.deliverables || []) {
          if (del.status === "approved") del.status = "revision_requested";
        }
        pairedJob.status = "REVISION_REQUESTED";
        pairedJob.version = (pairedJob.version || 1) + 1;
        pairedJob.history = pairedJob.history || [];
        pairedJob.history.unshift({
          id: "evt_" + crypto.randomUUID().substring(0, 8),
          action: "REVISION_REQUESTED",
          toStatus: "REVISION_REQUESTED",
          actorId: revision.requestedByUserId || req.userId,
          actorName: revision.requestedByName || "Client",
          actorRole: revision.requestedBy === "admin" ? "admin" : "client",
          visibility: "client",
          note: revision.reason || "Revision requested",
          createdAt: now,
        });
        pairedJob.updatedAt = now;
        req.version = pairedJob.version;
      }
    }

    this.save();
    return created;
  }

  public addCreativeRequestDelivery(
    requestId: string,
    delivery: Omit<CreativeRequestDeliveryRecord, "id" | "requestId" | "createdAt">
  ): CreativeRequestDeliveryRecord {
    const req = (this.data.creative_requests || []).find((r) => r.id === requestId);
    if (!req) throw new Error("Creative request not found");
    if (!req.deliveries) req.deliveries = [];
    const created: CreativeRequestDeliveryRecord = {
      id: "del_" + crypto.randomUUID().substring(0, 8),
      requestId,
      createdAt: new Date().toISOString(),
      ...delivery,
    };
    req.deliveries.push(created);
    req.deliverableIds = Array.from(new Set([...(req.deliverableIds || []), ...delivery.assetIds]));
    req.updatedAt = new Date().toISOString();
    this.save();
    return created;
  }

  public getProductionUsageOverview() {
    const requests = this.data.creative_requests || [];
    const countsByStatus: Record<string, number> = {};
    const countsByStudio: Record<string, number> = {};
    requests.forEach((r) => {
      const st = r.lifecycleStatus || "SUBMITTED";
      countsByStatus[st] = (countsByStatus[st] || 0) + 1;
      const stu = r.assignedStudio || "unassigned";
      countsByStudio[stu] = (countsByStudio[stu] || 0) + 1;
    });
    const revisions = requests.reduce((sum, r) => sum + (r.revisionCount || 0), 0);
    const deliveries = requests.reduce((sum, r) => sum + (r.deliveries?.length || 0), 0);
    const deliveredAssets = requests.reduce((sum, r) => sum + (r.deliverableIds?.length || 0), 0);
    return {
      totalRequests: requests.length,
      openRequests: requests.filter((r) => !["COMPLETED", "CANCELLED", "DELIVERED", "LIBRARY"].includes(r.lifecycleStatus || "")).length,
      deliveredAssets,
      deliveries,
      revisions,
      countsByStatus,
      countsByStudio,
      totalAssets: this.data.assets?.length || 0,
      workspacesInProduction: new Set(requests.map((r) => r.workspaceId)).size,
    };
  }

  public getCreativeRequests(workspaceId: string): CreativeRequestRecord[] {
    return this.data.creative_requests ? this.data.creative_requests.filter((r) => r.workspaceId === workspaceId) : [];
  }

  public getCreativeRequestByIdempotencyKey(
    workspaceId: string,
    idempotencyKey: string
  ): CreativeRequestRecord | undefined {
    const clean = (idempotencyKey || "").trim();
    if (!clean || !this.data.creative_requests) return undefined;
    return this.data.creative_requests.find(
      (r) => r.workspaceId === workspaceId && r.idempotencyKey === clean
    );
  }

  public createCreativeRequest(
    workspaceId: string,
    data: Omit<CreativeRequestRecord, "id" | "workspaceId" | "createdAt">
  ): CreativeRequestRecord {
    if (!this.data.creative_requests) {
      this.data.creative_requests = [];
    }
    const cleanIdempotencyKey =
      typeof data.idempotencyKey === "string" && data.idempotencyKey.trim()
        ? data.idempotencyKey.trim()
        : undefined;
    if (cleanIdempotencyKey) {
      const existing = this.getCreativeRequestByIdempotencyKey(workspaceId, cleanIdempotencyKey);
      if (existing) {
        this.ensureProductionJobs();
        return existing;
      }
    }
    const readiness = data.briefReadiness || this.computeBriefReadiness({
      briefDetails: data.briefDetails || data.description,
      deadline: data.deadline,
      serviceId: data.serviceId,
      references: data.references,
      clarifications: data.clarifications,
    });
    const request: CreativeRequestRecord = {
      id: "req_" + crypto.randomUUID().substring(0, 8),
      workspaceId,
      ...data,
      ...(cleanIdempotencyKey ? { idempotencyKey: cleanIdempotencyKey } : {}),
      originalBriefDetails: data.originalBriefDetails || data.briefDetails || data.description || "",
      briefReadiness: readiness,
      clarifications: data.clarifications || [],
      collaborators: data.collaborators || [],
      version: data.version || 1,
      createdAt: new Date().toISOString(),
    };
    this.data.creative_requests.unshift(request);
    this.ensureProductionJobs();
    this.save();
    emitAdminNotificationChange();
    return request;
  }

  // ==========================================
  // PHASE 7: KEEDOHUB STUDIO PRODUCTION METHODS
  // ==========================================

  // --- Studio Requests ---
  public getStudioRequests(workspaceId: string): StudioRequestRecord[] {
    if (!this.data.studio_requests) this.data.studio_requests = [];
    return this.data.studio_requests.filter((r) => r.workspaceId === workspaceId);
  }

  public getStudioRequestById(id: string): StudioRequestRecord | undefined {
    if (!this.data.studio_requests) this.data.studio_requests = [];
    return this.data.studio_requests.find((r) => r.id === id);
  }

  public createStudioRequest(
    workspaceId: string,
    data: Omit<StudioRequestRecord, "id" | "workspaceId" | "createdAt" | "updatedAt">
  ): StudioRequestRecord {
    if (!this.data.studio_requests) this.data.studio_requests = [];
    const newRequest: StudioRequestRecord = {
      id: "sreq_" + crypto.randomUUID().substring(0, 8),
      workspaceId,
      ...data,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    this.data.studio_requests.unshift(newRequest);
    this.save();
    return newRequest;
  }

  public updateStudioRequest(
    workspaceId: string,
    requestId: string,
    updates: Partial<StudioRequestRecord>
  ): StudioRequestRecord {
    if (!this.data.studio_requests) this.data.studio_requests = [];
    const req = this.data.studio_requests.find((r) => r.id === requestId && r.workspaceId === workspaceId);
    if (!req) throw new Error("Studio request not found");
    Object.assign(req, stripImmutableFields(updates), { updatedAt: new Date().toISOString() });
    this.save();
    return req;
  }

  public deleteStudioRequest(workspaceId: string, requestId: string): boolean {
    if (!this.data.studio_requests) return false;
    const initialLen = this.data.studio_requests.length;
    this.data.studio_requests = this.data.studio_requests.filter((r) => !(r.id === requestId && r.workspaceId === workspaceId));
    const deleted = this.data.studio_requests.length < initialLen;
    if (deleted) this.save();
    return deleted;
  }

  // --- Studio Quotes ---
  public getStudioQuotes(workspaceId: string, requestId?: string): StudioQuoteRecord[] {
    if (!this.data.studio_quotes) this.data.studio_quotes = [];
    return this.data.studio_quotes.filter(
      (q) => q.workspaceId === workspaceId && (!requestId || q.requestId === requestId)
    );
  }

  public getStudioQuoteById(id: string): StudioQuoteRecord | undefined {
    if (!this.data.studio_quotes) this.data.studio_quotes = [];
    return this.data.studio_quotes.find((q) => q.id === id);
  }

  public createStudioQuote(
    workspaceId: string,
    data: Omit<StudioQuoteRecord, "id" | "workspaceId" | "createdAt" | "updatedAt">
  ): StudioQuoteRecord {
    if (!this.data.studio_quotes) this.data.studio_quotes = [];
    const quote: StudioQuoteRecord = {
      id: "squote_" + crypto.randomUUID().substring(0, 8),
      workspaceId,
      ...data,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    this.data.studio_quotes.unshift(quote);

    // Update associated request with quoteId and status
    const req = this.getStudioRequestById(data.requestId);
    if (req && req.workspaceId === workspaceId) {
      req.quoteId = quote.id;
      req.status = "QUOTE_SENT";
      req.updatedAt = new Date().toISOString();
    }

    this.save();
    emitWorkspaceNotificationChange(workspaceId);
    return quote;
  }

  public updateStudioQuoteStatus(
    workspaceId: string,
    quoteId: string,
    status: StudioQuoteStatus,
    payload?: { approvedBy?: string; declinedReason?: string; clarificationNotes?: string }
  ): { quote: StudioQuoteRecord; project?: StudioProjectRecord } {
    if (!this.data.studio_quotes) this.data.studio_quotes = [];
    const quote = this.data.studio_quotes.find((q) => q.id === quoteId && q.workspaceId === workspaceId);
    if (!quote) throw new Error("Quote not found");
    if (!["SENT", "APPROVED", "DECLINED", "REVISION_REQUESTED"].includes(status)) {
      throw new Error("Invalid quote status");
    }
    if (quote.status === "APPROVED" || quote.status === "DECLINED") {
      throw new Error(`Quote is already ${quote.status.toLowerCase()} and cannot be modified`);
    }

    quote.status = status;
    quote.updatedAt = new Date().toISOString();

    let createdProject: StudioProjectRecord | undefined;

    if (status === "APPROVED") {
      quote.approvedAt = new Date().toISOString();
      quote.approvedBy = payload?.approvedBy || "Client Workspace";

      const req = this.getStudioRequestById(quote.requestId);
      if (req) {
        req.status = "PROJECT_ACTIVE";
        req.updatedAt = new Date().toISOString();

        // Automatically activate dedicated Studio Project connected to workspace
        if (!quote.projectId) {
          const projId = "sproj_" + crypto.randomUUID().substring(0, 8);
          quote.projectId = projId;
          req.projectId = projId;

          createdProject = {
            id: projId,
            workspaceId,
            requestId: req.id,
            quoteId: quote.id,
            releaseId: req.releaseId,
            campaignId: req.campaignId,
            title: req.title,
            serviceCategory: req.serviceId,
            status: "PRODUCTION",
            budget: quote.price,
            currency: quote.currency,
            deadline: req.brief.deadline || new Date(Date.now() + 7 * 86400000).toISOString().split("T")[0],
            brief: req.brief,
            milestones: [
              { id: "mil_1", title: "Creative Brief Audit & Direction Lock", targetDate: new Date().toISOString().split("T")[0], completed: true },
              { id: "mil_2", title: "V1 Production & Draft Deliverables", targetDate: new Date(Date.now() + 2 * 86400000).toISOString().split("T")[0], completed: false },
              { id: "mil_3", title: "Client Review & Precision Revisions", targetDate: new Date(Date.now() + 4 * 86400000).toISOString().split("T")[0], completed: false },
              { id: "mil_4", title: "Final Master Delivery & Asset Vault Archive", targetDate: new Date(Date.now() + 6 * 86400000).toISOString().split("T")[0], completed: false },
            ],
            leadProducer: {
              name: "Dare Balogun",
              role: "Executive Creative Director @ Keedohub Studio",
              avatarUrl: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80",
            },
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          };

          if (!this.data.studio_projects) this.data.studio_projects = [];
          this.data.studio_projects.unshift(createdProject);

          // Create initial deliverables based on quote scope
          if (!this.data.studio_deliverables) this.data.studio_deliverables = [];
          (quote.deliverables || ["Primary Master Asset Deliverable"]).forEach((delName, idx) => {
            this.data.studio_deliverables.push({
              id: "sdel_" + crypto.randomUUID().substring(0, 8),
              projectId: projId,
              workspaceId,
              name: delName,
              description: `High-fidelity deliverable asset for ${req.serviceName}`,
              format: req.serviceId === "cover_design" ? "PNG 3000x3000px (300 DPI)" : "Production Master",
              version: "V1",
              status: idx === 0 ? "in_progress" : "in_progress",
              dueDate: createdProject!.deadline,
              approvalStatus: "pending",
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            });
          });

          // Add welcome message from producer
          if (!this.data.studio_messages) this.data.studio_messages = [];
          this.data.studio_messages.push({
            id: "smsg_" + crypto.randomUUID().substring(0, 8),
            workspaceId,
            projectId: projId,
            requestId: req.id,
            senderId: "usr_studio_director",
            senderName: "Dare Balogun",
            senderRole: "producer",
            content: `Hello! Your quote has been approved and project "${req.title}" is now active in Keedohub Studio production queue. Our lead creative specialist is reviewing the assets and drafting V1.`,
            createdAt: new Date().toISOString(),
          });
        }
      }
    } else if (status === "DECLINED") {
      quote.declinedAt = new Date().toISOString();
      quote.declinedReason = payload?.declinedReason || "Client declined quote";
      const req = this.getStudioRequestById(quote.requestId);
      if (req) {
        req.status = "DECLINED";
        req.updatedAt = new Date().toISOString();
      }
    } else if (payload?.clarificationNotes) {
      quote.clarificationNotes = payload.clarificationNotes;
    }

    this.save();
    emitWorkspaceNotificationChange(workspaceId);
    return { quote, project: createdProject };
  }

  // --- Studio Projects ---
  public getStudioProjects(workspaceId: string): StudioProjectRecord[] {
    if (!this.data.studio_projects) this.data.studio_projects = [];
    return this.data.studio_projects.filter((p) => p.workspaceId === workspaceId);
  }

  public getStudioProjectById(id: string): StudioProjectRecord | undefined {
    if (!this.data.studio_projects) this.data.studio_projects = [];
    return this.data.studio_projects.find((p) => p.id === id);
  }

  public createStudioProject(
    workspaceId: string,
    data: Omit<StudioProjectRecord, "id" | "workspaceId" | "createdAt" | "updatedAt">
  ): StudioProjectRecord {
    if (!this.data.studio_projects) this.data.studio_projects = [];
    const proj: StudioProjectRecord = {
      id: "sproj_" + crypto.randomUUID().substring(0, 8),
      workspaceId,
      ...data,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    this.data.studio_projects.unshift(proj);
    this.save();
    return proj;
  }

  public updateStudioProject(
    workspaceId: string,
    projectId: string,
    updates: Partial<StudioProjectRecord>
  ): StudioProjectRecord {
    if (!this.data.studio_projects) this.data.studio_projects = [];
    const proj = this.data.studio_projects.find((p) => p.id === projectId && p.workspaceId === workspaceId);
    if (!proj) throw new Error("Studio project not found");
    Object.assign(proj, stripImmutableFields(updates), { updatedAt: new Date().toISOString() });
    this.save();
    return proj;
  }

  // --- Studio Deliverables ---
  public getStudioDeliverables(workspaceId: string, projectId?: string): StudioDeliverableRecord[] {
    if (!this.data.studio_deliverables) this.data.studio_deliverables = [];
    return this.data.studio_deliverables.filter(
      (d) => d.workspaceId === workspaceId && (!projectId || d.projectId === projectId)
    );
  }

  public getStudioDeliverableById(workspaceId: string, deliverableId: string): StudioDeliverableRecord | undefined {
    if (!this.data.studio_deliverables) this.data.studio_deliverables = [];
    if (!workspaceId || !deliverableId) return undefined;
    return this.data.studio_deliverables.find(
      (d) => d.id === deliverableId && d.workspaceId === workspaceId
    );
  }

  public createStudioDeliverable(
    workspaceId: string,
    projectId: string,
    data: Omit<StudioDeliverableRecord, "id" | "workspaceId" | "projectId" | "createdAt" | "updatedAt">
  ): StudioDeliverableRecord {
    if (!this.data.studio_deliverables) this.data.studio_deliverables = [];
    const del: StudioDeliverableRecord = {
      id: "sdel_" + crypto.randomUUID().substring(0, 8),
      workspaceId,
      projectId,
      ...data,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    this.data.studio_deliverables.push(del);
    this.save();
    emitWorkspaceNotificationChange(workspaceId);
    return del;
  }

  public updateStudioDeliverable(
    workspaceId: string,
    deliverableId: string,
    updates: Partial<StudioDeliverableRecord>
  ): StudioDeliverableRecord {
    if (!this.data.studio_deliverables) this.data.studio_deliverables = [];
    const del = this.data.studio_deliverables.find((d) => d.id === deliverableId && d.workspaceId === workspaceId);
    if (!del) throw new Error("Deliverable not found");
    const safeUpdates = stripImmutableFields(updates, ["projectId"]);
    Object.assign(del, safeUpdates, { updatedAt: new Date().toISOString() });

    // If deliverable approved, check if all are approved to mark project complete
    if (safeUpdates.approvalStatus === "approved") {
      del.status = "approved";
      del.approvedAt = new Date().toISOString();
    }

    this.save();
    emitWorkspaceNotificationChange(workspaceId);
    return del;
  }

  // --- Studio Revisions ---
  public getStudioRevisions(workspaceId: string, projectId?: string, deliverableId?: string): StudioRevisionRecord[] {
    if (!this.data.studio_revisions) this.data.studio_revisions = [];
    return this.data.studio_revisions.filter(
      (r) =>
        r.workspaceId === workspaceId &&
        (!projectId || r.projectId === projectId) &&
        (!deliverableId || r.deliverableId === deliverableId)
    );
  }

  public createStudioRevision(
    workspaceId: string,
    data: Omit<StudioRevisionRecord, "id" | "workspaceId" | "createdAt">
  ): StudioRevisionRecord {
    if (!this.data.studio_revisions) this.data.studio_revisions = [];
    const rev: StudioRevisionRecord = {
      id: "srev_" + crypto.randomUUID().substring(0, 8),
      workspaceId,
      ...data,
      createdAt: new Date().toISOString(),
    };
    this.data.studio_revisions.unshift(rev);

    // Update deliverable status to revision_requested
    const del = this.data.studio_deliverables.find((d) => d.id === data.deliverableId && d.workspaceId === workspaceId);
    if (del) {
      del.status = "revision_requested";
      del.updatedAt = new Date().toISOString();
    }

    // Update project status to REVISION
    const proj = this.getStudioProjectById(data.projectId);
    if (proj && proj.workspaceId === workspaceId) {
      proj.status = "REVISION";
      proj.updatedAt = new Date().toISOString();
    }

    this.save();
    return rev;
  }

  public updateStudioRevisionStatus(
    workspaceId: string,
    revisionId: string,
    status: StudioRevisionStatus
  ): StudioRevisionRecord {
    if (!this.data.studio_revisions) this.data.studio_revisions = [];
    const rev = this.data.studio_revisions.find((r) => r.id === revisionId && r.workspaceId === workspaceId);
    if (!rev) throw new Error("Revision not found");
    rev.status = status;
    if (status === "ACCEPTED") {
      rev.resolvedAt = new Date().toISOString();
    }
    this.save();
    return rev;
  }

  // --- Studio Messages ---
  public getStudioMessages(workspaceId: string, projectId?: string, requestId?: string): StudioMessageRecord[] {
    if (!this.data.studio_messages) this.data.studio_messages = [];
    return this.data.studio_messages.filter(
      (m) =>
        m.workspaceId === workspaceId &&
        (!projectId || m.projectId === projectId) &&
        (!requestId || m.requestId === requestId)
    );
  }

  public createStudioMessage(
    workspaceId: string,
    data: Omit<StudioMessageRecord, "id" | "workspaceId" | "createdAt">
  ): StudioMessageRecord {
    if (!this.data.studio_messages) this.data.studio_messages = [];
    const msg: StudioMessageRecord = {
      id: "smsg_" + crypto.randomUUID().substring(0, 8),
      workspaceId,
      ...data,
      createdAt: new Date().toISOString(),
    };
    this.data.studio_messages.push(msg);
    this.save();
    return msg;
  }

  // --- Folders ---
  public getFolders(workspaceId: string): (FolderRecord & { assetCount: number })[] {
    const assets = this.getAssets(workspaceId);
    const folders = this.data.folders.filter((f) => f.workspaceId === workspaceId);
    return folders.map((f) => ({
      ...f,
      assetCount: assets.filter((a) => a.folderId === f.id || (f.category && a.category === f.category)).length,
    }));
  }

  public createFolder(workspaceId: string, folderData: Omit<FolderRecord, "id" | "workspaceId" | "createdAt">): FolderRecord {
    const folder: FolderRecord = {
      id: "fld_" + crypto.randomUUID().substring(0, 8),
      workspaceId,
      ...folderData,
      createdAt: new Date().toISOString(),
    };
    this.data.folders.unshift(folder);
    this.save();
    return folder;
  }

  public updateFolder(folderId: string, workspaceId: string, updates: Partial<FolderRecord>): FolderRecord {
    const folder = this.data.folders.find((f) => f.id === folderId && f.workspaceId === workspaceId);
    if (!folder) throw new Error("Folder not found");
    Object.assign(folder, stripImmutableFields(updates));
    this.save();
    return folder;
  }

  public deleteFolder(folderId: string, workspaceId: string): boolean {
    const initialLen = this.data.folders.length;
    this.data.folders = this.data.folders.filter((f) => !(f.id === folderId && f.workspaceId === workspaceId));
    // Reset folderId on assets
    this.data.assets.forEach((a) => {
      if (a.workspaceId === workspaceId && a.folderId === folderId) {
        delete a.folderId;
      }
    });
    const deleted = this.data.folders.length < initialLen;
    if (deleted) this.save();
    return deleted;
  }

  // --- Milestones ---
  public getMilestones(workspaceId: string, projectId?: string, releaseId?: string): MilestoneRecord[] {
    return this.data.milestones.filter(
      (m) =>
        m.workspaceId === workspaceId &&
        (!projectId || m.projectId === projectId) &&
        (!releaseId || m.releaseId === releaseId)
    );
  }

  public createMilestone(workspaceId: string, milestoneData: Omit<MilestoneRecord, "id" | "workspaceId" | "createdAt">): MilestoneRecord {
    let projectTitle = milestoneData.projectTitle;
    if (milestoneData.projectId && !projectTitle) {
      const proj = this.data.projects.find((p) => p.id === milestoneData.projectId);
      if (proj) projectTitle = proj.title;
    }

    const milestone: MilestoneRecord = {
      id: "mls_" + crypto.randomUUID().substring(0, 8),
      workspaceId,
      ...milestoneData,
      projectTitle,
      deliverables: milestoneData.deliverables || [],
      completed: milestoneData.completed || milestoneData.status === 'achieved',
      createdAt: new Date().toISOString(),
    };
    this.data.milestones.push(milestone);
    this.save();
    return milestone;
  }

  public updateMilestone(milestoneId: string, workspaceId: string, updates: Partial<MilestoneRecord>): MilestoneRecord {
    const milestone = this.data.milestones.find((m) => m.id === milestoneId && m.workspaceId === workspaceId);
    if (!milestone) throw new Error("Milestone not found");
    const safeUpdates = stripImmutableFields(updates);
    if (safeUpdates.completed !== undefined && safeUpdates.status === undefined) {
      safeUpdates.status = safeUpdates.completed ? 'achieved' : 'in-progress';
    }
    if (safeUpdates.status === 'achieved') {
      safeUpdates.completed = true;
    }
    Object.assign(milestone, safeUpdates);
    this.save();
    return milestone;
  }

  public deleteMilestone(milestoneId: string, workspaceId: string): boolean {
    const initialLen = this.data.milestones.length;
    this.data.milestones = this.data.milestones.filter((m) => !(m.id === milestoneId && m.workspaceId === workspaceId));
    const deleted = this.data.milestones.length < initialLen;
    if (deleted) {
      if (Array.isArray(this.data.growth_recommendation_states)) {
        this.data.growth_recommendation_states = this.data.growth_recommendation_states.filter(
          (s) => !(s.workspaceId === workspaceId && s.recommendationId.endsWith(`_${milestoneId}`))
        );
      }
      this.save();
    }
    return deleted;
  }

  // --- Tasks (Unified Workspace Task Engine) ---
  public getTasks(workspaceId: string): TaskItem[] {
    const projects = this.getProjects(workspaceId);
    const tasks: TaskItem[] = [];

    for (const p of projects) {
      for (const t of p.tasks || []) {
        tasks.push({
          ...t,
          workspaceId,
          projectId: p.id,
          projectTitle: p.title,
          priority: t.priority || (p.priority === 'urgent' ? 'urgent' : p.priority === 'high' ? 'high' : 'medium'),
          status: t.completed ? 'completed' : 'todo',
        });
      }
    }

    return tasks;
  }

  public createTask(workspaceId: string, taskData: { text: string; projectId?: string; releaseId?: string; campaignId?: string; priority?: TaskPriority; deadline?: string; category?: string; assignedTo?: string }): TaskItem {
    let project = taskData.projectId
      ? this.data.projects.find((p) => p.id === taskData.projectId && p.workspaceId === workspaceId)
      : this.data.projects.find((p) => p.workspaceId === workspaceId);

    if (!project) {
      // Auto-create a default project for the workspace if none exists
      project = this.createProject(workspaceId, {
        title: "Workspace Master Operations",
        description: "Primary operational container for tasks and creative sprint milestones.",
        category: "Operations",
        status: "in-progress",
        priority: "medium",
        budget: 0,
        currency: "USD",
        deadline: new Date(Date.now() + 30 * 86400000).toISOString().split("T")[0],
        tags: ["Operations", "Tasks"],
        tasks: [],
      });
    }

    const newTask: TaskItem = {
      id: "task_" + crypto.randomUUID().substring(0, 8),
      workspaceId,
      projectId: project.id,
      projectTitle: project.title,
      releaseId: taskData.releaseId,
      campaignId: taskData.campaignId,
      text: taskData.text,
      completed: false,
      priority: taskData.priority || "medium",
      status: "todo",
      category: taskData.category || "General",
      assignedTo: taskData.assignedTo,
      deadline: taskData.deadline,
      createdAt: new Date().toISOString(),
    };

    project.tasks.push(newTask);
    project.updatedAt = new Date().toISOString();
    this.save();
    emitWorkspaceNotificationChange(workspaceId);
    return newTask;
  }

  public updateTask(taskId: string, workspaceId: string, updates: Partial<TaskItem>): TaskItem {
    const projects = this.getProjects(workspaceId);
    let foundTask: TaskItem | undefined;

    for (const p of projects) {
      const idx = (p.tasks || []).findIndex((t) => t.id === taskId);
      if (idx !== -1) {
        const current = p.tasks[idx];
        const updated = { ...current, ...updates };
        if (updates.completed !== undefined) {
          updated.status = updates.completed ? 'completed' : 'todo';
        }
        p.tasks[idx] = updated;
        p.updatedAt = new Date().toISOString();
        foundTask = {
          ...updated,
          workspaceId,
          projectId: p.id,
          projectTitle: p.title,
        };
        break;
      }
    }

    if (!foundTask) throw new Error("Task not found");
    this.save();
    emitWorkspaceNotificationChange(workspaceId);
    return foundTask;
  }

  public deleteTask(taskId: string, workspaceId: string): boolean {
    const projects = this.getProjects(workspaceId);
    let deleted = false;

    for (const p of projects) {
      const initial = p.tasks.length;
      p.tasks = p.tasks.filter((t) => t.id !== taskId);
      if (p.tasks.length < initial) {
        p.updatedAt = new Date().toISOString();
        deleted = true;
        break;
      }
    }

    if (deleted) this.save();
    return deleted;
  }

  // --- Global Search ---
  public searchWorkspace(workspaceId: string, query: string) {
    const q = (query || "").trim().toLowerCase();
    if (!q) return [];

    const results: any[] = [];

    // Projects
    this.getProjects(workspaceId).forEach((p) => {
      if (p.title.toLowerCase().includes(q) || p.description?.toLowerCase().includes(q) || p.tags?.some((t) => t.toLowerCase().includes(q))) {
        results.push({
          id: p.id,
          title: p.title,
          subtitle: `${p.category} • ${p.status.toUpperCase()} • ${p.tasks.length} tasks`,
          type: "project",
          tab: "projects",
          meta: `Priority: ${p.priority}`,
        });
      }
    });

    // Assets
    this.getAssets(workspaceId).forEach((a) => {
      if (a.name.toLowerCase().includes(q) || a.category.toLowerCase().includes(q) || a.tags?.some((t) => t.toLowerCase().includes(q))) {
        results.push({
          id: a.id,
          title: a.name,
          subtitle: `${a.category.toUpperCase()} • ${(a.size / 1024 / 1024).toFixed(2)} MB`,
          type: "asset",
          tab: "assets",
          meta: a.dimensions || "Asset",
        });
      }
    });

    // Releases
    this.getReleases(workspaceId).forEach((r) => {
      if (r.title.toLowerCase().includes(q) || r.artistName?.toLowerCase().includes(q) || r.genre?.toLowerCase().includes(q)) {
        results.push({
          id: r.id,
          title: r.title,
          subtitle: `${r.artistName} • ${r.releaseType} • ${r.releaseDate}`,
          type: "release",
          tab: "releases",
          meta: `Status: ${r.status}`,
        });
      }
    });

    // Campaigns
    this.getCampaigns(workspaceId).forEach((c) => {
      if (c.title.toLowerCase().includes(q) || c.goal?.toLowerCase().includes(q) || c.platforms?.some((p) => p.toLowerCase().includes(q))) {
        results.push({
          id: c.id,
          title: c.title,
          subtitle: `${c.goal} • ${c.platforms.join(", ")}`,
          type: "campaign",
          tab: "campaigns",
          meta: `Status: ${c.status}`,
        });
      }
    });

    // Content Items
    this.getContentItems(workspaceId).forEach((c) => {
      if (c.title.toLowerCase().includes(q) || c.captionHook?.toLowerCase().includes(q) || c.platform.toLowerCase().includes(q) || c.concept?.toLowerCase().includes(q)) {
        results.push({
          id: c.id,
          title: c.title,
          subtitle: `${c.platform.toUpperCase()} • ${c.contentType} • ${c.status}`,
          type: "content",
          tab: "content",
          meta: c.scheduledDate ? `Scheduled: ${c.scheduledDate}` : "Draft",
        });
      }
    });

    // Tasks
    this.getTasks(workspaceId).forEach((t) => {
      if (t.text.toLowerCase().includes(q) || t.projectTitle?.toLowerCase().includes(q)) {
        results.push({
          id: t.id,
          title: t.text,
          subtitle: `${t.projectTitle || 'Workspace'} • ${t.completed ? 'Completed' : 'Pending'}`,
          type: "task",
          tab: "tasks",
          meta: t.priority ? `Priority: ${t.priority}` : undefined,
        });
      }
    });

    // Folders
    this.getFolders(workspaceId).forEach((f) => {
      if (f.name.toLowerCase().includes(q)) {
        results.push({
          id: f.id,
          title: f.name,
          subtitle: `${f.assetCount} assets inside • ${f.category || 'general'}`,
          type: "folder",
          tab: "folders",
          meta: "Folder",
        });
      }
    });

    return results;
  }

  // --- Intelligent Dashboard: Attention Items ---
  public getAttentionItems(workspaceId: string) {
    const attention: any[] = [];
    const releases = this.getReleases(workspaceId);
    const tasks = this.getTasks(workspaceId);
    const assets = this.getAssets(workspaceId);
    const content = this.getContentItems(workspaceId);

    // 1. Check Releases
    releases.forEach((r) => {
      if (r.status === 'scheduled' || r.status === 'in-progress') {
        const incompleteChecklist = (r.checklist || []).filter((c: any) => !c.completed);
        if (incompleteChecklist.length > 0) {
          attention.push({
            id: `att_rel_chk_${r.id}`,
            title: `${r.title}: ${incompleteChecklist.length} Launch Checklist Items Pending`,
            description: `Key pre-drop deliverables including "${incompleteChecklist[0].task}" must be checked prior to release date (${r.releaseDate}).`,
            level: incompleteChecklist.length > 2 ? 'critical' : 'warning',
            category: 'release',
            actionLabel: 'Open Release Hub',
            actionTab: 'releases',
            entityId: r.id,
          });
        }

        if (!r.coverUrl && !r.coverAssetId) {
          attention.push({
            id: `att_rel_cov_${r.id}`,
            title: `${r.title} is Missing Master Artwork`,
            description: 'Spotify, Apple Music, and Amazon require 3000x3000px 300DPI square artwork with no borders.',
            level: 'critical',
            category: 'artwork',
            actionLabel: 'Request Cover Design',
            actionTab: 'studio',
            entityId: r.id,
          });
        }

        if (!r.dspPitch || !r.dspPitch.editorialNote) {
          attention.push({
            id: `att_rel_dsp_${r.id}`,
            title: `Editorial Pitch Missing for ${r.title}`,
            description: 'Submit an editorial pitch at least 14 days before drop date to qualify for New Music Friday & algorithmic playlists.',
            level: 'warning',
            category: 'release',
            actionLabel: 'Submit Editorial Pitch',
            actionTab: 'studio',
            entityId: r.id,
          });
        }
      }
    });

    // 2. Check Urgent / Pending Tasks
    const urgentPendingTasks = tasks.filter((t) => !t.completed && (t.priority === 'urgent' || t.priority === 'high'));
    if (urgentPendingTasks.length > 0) {
      attention.push({
        id: 'att_urgent_tasks',
        title: `${urgentPendingTasks.length} High-Priority Tasks Require Action`,
        description: `Top item: "${urgentPendingTasks[0].text}" (${urgentPendingTasks[0].projectTitle || 'Workspace'}).`,
        level: urgentPendingTasks.some((t) => t.priority === 'urgent') ? 'critical' : 'warning',
        category: 'task',
        actionLabel: 'Review Tasks',
        actionTab: 'tasks',
      });
    }

    // 3. Check Content Pipeline
    const draftContent = content.filter((c) => c.status === 'idea' || c.status === 'drafted');
    if (draftContent.length > 0) {
      attention.push({
        id: 'att_draft_content',
        title: `${draftContent.length} Social Content Pieces Awaiting Final Polish`,
        description: `Ready concepts across ${Array.from(new Set(draftContent.map((c) => c.platform))).join(', ')} need scheduling.`,
        level: 'info',
        category: 'campaign',
        actionLabel: 'Open Content Engine',
        actionTab: 'content',
      });
    }

    return attention;
  }

  // --- Intelligent Dashboard: Creative Recommendations ---
  public getRecommendations(workspaceId: string) {
    const ws = this.getWorkspaceById(workspaceId);
    const identity = ws?.identityType || 'artist';
    const releases = this.getReleases(workspaceId);
    const assets = this.getAssets(workspaceId);

    const recs: any[] = [];

    if (identity === 'artist') {
      recs.push({
        id: 'rec_art_1',
        title: 'Deploy Pre-Save SmartLink with Lead Capture',
        insight: 'Releases with a dedicated pre-save hub gain 4.2x higher Day-1 streams and algorithm placement on Spotify and Apple Music.',
        benefit: 'Capture verified fan emails and auto-trigger DSP saves.',
        actionLabel: 'Setup Pre-Save Campaign',
        actionTab: 'command-center',
        tags: ['Streaming Velocity', 'Fan Capture', 'Spotify'],
      });

      recs.push({
        id: 'rec_art_2',
        title: 'Generate 30-Day Multi-Platform Rollout Calendar',
        insight: 'Consistent 3x weekly studio behind-the-scenes snippets before release date increase track retention by 58%.',
        benefit: 'Turn raw studio session voice memos into engaging TikTok hooks and IG Reels.',
        actionLabel: 'Open Content Engine',
        actionTab: 'content-engine',
        tags: ['Content Strategy', 'TikTok', 'Reels'],
      });

      recs.push({
        id: 'rec_art_3',
        title: 'Audit Audio Loudness & Dynamic Range',
        insight: 'Streaming platforms normalize tracks to -14 LUFS; master between -9 and -11 LUFS for optimal club punch without harsh limiting.',
        benefit: 'Professional loudness calibration tailored for streaming DSPs.',
        actionLabel: 'Request Audio Mastering',
        actionTab: 'studio',
        tags: ['Audio Master', 'LUFS Meter', 'Sound Quality'],
      });
    } else {
      recs.push({
        id: 'rec_biz_1',
        title: 'Sync Brand Narrative & Visual Guidelines to Creative Memory',
        insight: 'Teams with documented tone and aesthetic rules produce assets 3x faster with zero brand drift.',
        benefit: 'Keep all generated copy, cover visuals, and campaign decks perfectly aligned.',
        actionLabel: 'Review Brand OS',
        actionTab: 'brand-os',
        tags: ['Brand Guidelines', 'Consistency', 'Creative Memory'],
      });

      recs.push({
        id: 'rec_biz_2',
        title: 'Organize Campaign Assets into Tagged Workspace Folders',
        insight: 'Centralizing raw deliverables into categorised folders reduces project turnaround times by 40%.',
        benefit: 'Instant search and cross-team sharing with verified download links.',
        actionLabel: 'Manage Asset Folders',
        actionTab: 'folders',
        tags: ['Asset Organization', 'Media Library'],
      });
    }

    return recs;
  }

  // ==========================================
  // PHASE 9: CREATIVE RADAR DATABASE METHODS
  // ==========================================

  public getRadarSignals(
    workspaceId: string,
    filters?: {
      category?: string;
      severity?: string;
      status?: string;
      entityType?: string;
      entityId?: string;
      search?: string;
      includeArchived?: boolean;
    }
  ): RadarSignalRecord[] {
    let signals = (this.data.radar_signals || []).filter((s) => s.workspaceId === workspaceId);

    if (filters) {
      if (filters.category && filters.category !== "all") {
        signals = signals.filter((s) => s.category === filters.category);
      }
      if (filters.severity && filters.severity !== "all") {
        signals = signals.filter((s) => s.severity === filters.severity);
      }
      if (filters.status && filters.status !== "all") {
        signals = signals.filter((s) => s.status === filters.status);
      } else if (!filters.includeArchived) {
        // By default, exclude dismissed and actioned unless specified
        signals = signals.filter((s) => s.status === "new" || s.status === "acknowledged");
      }
      if (filters.entityType) {
        signals = signals.filter((s) => s.affectedEntity.type === filters.entityType);
      }
      if (filters.entityId) {
        signals = signals.filter((s) => s.affectedEntity.id === filters.entityId);
      }
      if (filters.search && filters.search.trim()) {
        const q = filters.search.toLowerCase().trim();
        signals = signals.filter(
          (s) =>
            s.title.toLowerCase().includes(q) ||
            s.explanation.toLowerCase().includes(q) ||
            s.affectedEntity.name.toLowerCase().includes(q) ||
            (s.details && s.details.toLowerCase().includes(q))
        );
      }
    }

    // Sort by: priority DESC (100 -> 0), then severity (critical -> high -> medium -> low), then createdAt DESC
    const severityWeight: Record<RadarSeverity, number> = {
      critical: 4,
      high: 3,
      medium: 2,
      low: 1,
    };

    return signals.sort((a, b) => {
      if (b.priority !== a.priority) return b.priority - a.priority;
      const weightDiff = (severityWeight[b.severity] || 0) - (severityWeight[a.severity] || 0);
      if (weightDiff !== 0) return weightDiff;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }

  public getRadarSignalById(workspaceId: string, signalId: string): RadarSignalRecord | undefined {
    return (this.data.radar_signals || []).find((s) => s.workspaceId === workspaceId && s.id === signalId);
  }

  public getRadarSignalByFingerprint(workspaceId: string, fingerprint: string): RadarSignalRecord | undefined {
    return (this.data.radar_signals || []).find((s) => s.workspaceId === workspaceId && s.fingerprint === fingerprint);
  }

  public upsertRadarSignal(
    signalData: Omit<RadarSignalRecord, "id" | "createdAt" | "updatedAt"> & { id?: string; createdAt?: string }
  ): { signal: RadarSignalRecord; isNew: boolean } {
    if (!this.data.radar_signals) {
      this.data.radar_signals = [];
    }

    const existingIndex = this.data.radar_signals.findIndex(
      (s) => s.workspaceId === signalData.workspaceId && s.fingerprint === signalData.fingerprint
    );

    const now = new Date().toISOString();

    if (existingIndex >= 0) {
      const existing = this.data.radar_signals[existingIndex];
      // Keep existing status if it was acknowledged, otherwise keep or refresh
      const preservedStatus = existing.status === "dismissed" ? "dismissed" : existing.status;
      
      const updated: RadarSignalRecord = {
        ...existing,
        title: signalData.title,
        explanation: signalData.explanation,
        details: signalData.details,
        severity: signalData.severity,
        priority: signalData.priority,
        affectedEntity: signalData.affectedEntity,
        recommendedAction: signalData.recommendedAction,
        metadata: { ...existing.metadata, ...signalData.metadata },
        updatedAt: now,
        status: preservedStatus,
      };

      this.data.radar_signals[existingIndex] = updated;
      this.persist();
      return { signal: updated, isNew: false };
    } else {
      const newSignal: RadarSignalRecord = {
        id: signalData.id || "sig_" + crypto.randomUUID().substring(0, 9),
        workspaceId: signalData.workspaceId,
        fingerprint: signalData.fingerprint,
        category: signalData.category,
        type: signalData.type,
        severity: signalData.severity,
        priority: signalData.priority,
        title: signalData.title,
        explanation: signalData.explanation,
        details: signalData.details,
        affectedEntity: signalData.affectedEntity,
        recommendedAction: signalData.recommendedAction,
        status: signalData.status || "new",
        createdAt: signalData.createdAt || now,
        updatedAt: now,
        expiresAt: signalData.expiresAt,
        metadata: signalData.metadata || {},
      };

      this.data.radar_signals.unshift(newSignal);
      this.persist();
      return { signal: newSignal, isNew: true };
    }
  }

  public updateRadarSignalStatus(
    workspaceId: string,
    signalId: string,
    status: RadarSignalStatus,
    extra?: {
      acknowledgedAt?: string;
      actionedAt?: string;
      dismissedAt?: string;
      expiresAt?: string;
    }
  ): RadarSignalRecord | undefined {
    const signal = this.getRadarSignalById(workspaceId, signalId);
    if (!signal) return undefined;

    const now = new Date().toISOString();
    signal.status = status;
    signal.updatedAt = now;

    if (status === "acknowledged") {
      signal.acknowledgedAt = extra?.acknowledgedAt || now;
    } else if (status === "actioned") {
      signal.actionedAt = extra?.actionedAt || now;
    } else if (status === "dismissed") {
      signal.dismissedAt = extra?.dismissedAt || now;
    } else if (status === "expired") {
      signal.expiresAt = extra?.expiresAt || now;
    }

    this.persist();
    return signal;
  }

  public batchUpdateRadarSignals(
    workspaceId: string,
    signalIds: string[],
    status: RadarSignalStatus
  ): { updatedCount: number } {
    if (!this.data.radar_signals) return { updatedCount: 0 };
    const now = new Date().toISOString();
    let count = 0;

    for (const signal of this.data.radar_signals) {
      if (signal.workspaceId === workspaceId && signalIds.includes(signal.id)) {
        signal.status = status;
        signal.updatedAt = now;
        if (status === "acknowledged") signal.acknowledgedAt = now;
        if (status === "actioned") signal.actionedAt = now;
        if (status === "dismissed") signal.dismissedAt = now;
        count++;
      }
    }

    if (count > 0) {
      this.persist();
    }
    return { updatedCount: count };
  }

  public autoResolveMissingFingerprints(
    workspaceId: string,
    activeFingerprints: Set<string>
  ): { resolvedCount: number } {
    if (!this.data.radar_signals) return { resolvedCount: 0 };
    const now = new Date().toISOString();
    let count = 0;

    for (const signal of this.data.radar_signals) {
      if (
        signal.workspaceId === workspaceId &&
        (signal.status === "new" || signal.status === "acknowledged") &&
        !activeFingerprints.has(signal.fingerprint)
      ) {
        // Condition was resolved! Auto-transition to actioned/resolved
        signal.status = "actioned";
        signal.actionedAt = now;
        signal.updatedAt = now;
        signal.metadata = {
          ...signal.metadata,
          autoResolvedReason: "Condition no longer detected during proactive radar sweep",
        };
        count++;
      }
    }

    if (count > 0) {
      this.persist();
    }
    return { resolvedCount: count };
  }

  // ==========================================
  // PHASE 11: ANALYTICS & GROWTH INTELLIGENCE METHODS
  // ==========================================

  // --- Performance Metrics ---
  public getPerformanceMetrics(
    workspaceId: string,
    filters?: {
      entityType?: string;
      entityId?: string;
      platform?: string;
      source?: string;
      format?: string;
      startDate?: string;
      endDate?: string;
    }
  ): PerformanceMetricRecord[] {
    let metrics = (this.data.performance_metrics || []).filter((m) => m.workspaceId === workspaceId);

    if (filters) {
      if (filters.entityType && filters.entityType !== "all") {
        metrics = metrics.filter((m) => m.entityType === filters.entityType);
      }
      if (filters.entityId) {
        metrics = metrics.filter((m) => m.entityId === filters.entityId);
      }
      if (filters.platform && filters.platform !== "all") {
        metrics = metrics.filter((m) => m.platform === filters.platform);
      }
      if (filters.source && filters.source !== "all") {
        metrics = metrics.filter((m) => m.source === filters.source);
      }
      if (filters.format && filters.format !== "all") {
        metrics = metrics.filter((m) => m.format === filters.format);
      }
      if (filters.startDate) {
        metrics = metrics.filter((m) => m.metricDate >= filters.startDate!);
      }
      if (filters.endDate) {
        metrics = metrics.filter((m) => m.metricDate <= filters.endDate!);
      }
    }

    return metrics.sort((a, b) => new Date(b.metricDate).getTime() - new Date(a.metricDate).getTime());
  }

  public getPerformanceMetricById(workspaceId: string, id: string): PerformanceMetricRecord | undefined {
    return (this.data.performance_metrics || []).find((m) => m.workspaceId === workspaceId && m.id === id);
  }

  public createPerformanceMetric(
    workspaceId: string,
    metricData: Omit<PerformanceMetricRecord, "id" | "workspaceId" | "createdAt" | "updatedAt">
  ): PerformanceMetricRecord {
    if (!this.data.performance_metrics) {
      this.data.performance_metrics = [];
    }

    const now = new Date().toISOString();
    const newMetric: PerformanceMetricRecord = {
      id: "pm_" + crypto.randomUUID().substring(0, 9),
      workspaceId,
      ...metricData,
      isVerified: metricData.source === "api",
      createdAt: now,
      updatedAt: now,
    };

    this.data.performance_metrics.unshift(newMetric);
    this.persist();
    return newMetric;
  }

  public updatePerformanceMetric(
    workspaceId: string,
    id: string,
    updates: Partial<PerformanceMetricRecord>
  ): PerformanceMetricRecord | undefined {
    const metric = this.getPerformanceMetricById(workspaceId, id);
    if (!metric) return undefined;

    Object.assign(metric, updates, {
      updatedAt: new Date().toISOString(),
      isVerified: (updates.source || metric.source) === "api",
    });

    this.persist();
    return metric;
  }

  public deletePerformanceMetric(workspaceId: string, id: string): boolean {
    if (!this.data.performance_metrics) return false;
    const initialLen = this.data.performance_metrics.length;
    this.data.performance_metrics = this.data.performance_metrics.filter(
      (m) => !(m.id === id && m.workspaceId === workspaceId)
    );
    const deleted = this.data.performance_metrics.length < initialLen;
    if (deleted) this.persist();
    return deleted;
  }

  // --- Growth Insights ---
  public getGrowthInsights(
    workspaceId: string,
    filters?: {
      category?: string;
      confidence?: string;
      status?: string;
    }
  ): GrowthInsightRecord[] {
    let insights = (this.data.growth_insights || []).filter((i) => i.workspaceId === workspaceId);

    if (filters) {
      if (filters.category && filters.category !== "all") {
        insights = insights.filter((i) => i.category === filters.category);
      }
      if (filters.confidence && filters.confidence !== "all") {
        insights = insights.filter((i) => i.confidence === filters.confidence);
      }
      if (filters.status && filters.status !== "all") {
        insights = insights.filter((i) => i.status === filters.status);
      } else {
        // Exclude dismissed insights by default
        insights = insights.filter((i) => i.status !== "dismissed");
      }
    }

    return insights.sort((a, b) => new Date(b.generatedAt).getTime() - new Date(a.generatedAt).getTime());
  }

  public getGrowthInsightById(workspaceId: string, id: string): GrowthInsightRecord | undefined {
    return (this.data.growth_insights || []).find((i) => i.workspaceId === workspaceId && i.id === id);
  }

  public createGrowthInsight(
    workspaceId: string,
    insightData: Omit<GrowthInsightRecord, "id" | "workspaceId" | "generatedAt">
  ): GrowthInsightRecord {
    if (!this.data.growth_insights) {
      this.data.growth_insights = [];
    }

    const newInsight: GrowthInsightRecord = {
      id: "gi_" + crypto.randomUUID().substring(0, 9),
      workspaceId,
      ...insightData,
      generatedAt: new Date().toISOString(),
    };

    this.data.growth_insights.unshift(newInsight);
    this.persist();
    return newInsight;
  }

  public updateGrowthInsight(
    workspaceId: string,
    id: string,
    updates: Partial<GrowthInsightRecord>
  ): GrowthInsightRecord | undefined {
    const insight = this.getGrowthInsightById(workspaceId, id);
    if (!insight) return undefined;

    Object.assign(insight, updates);
    this.persist();
    return insight;
  }

  public deleteGrowthInsight(workspaceId: string, id: string): boolean {
    if (!this.data.growth_insights) return false;
    const initialLen = this.data.growth_insights.length;
    this.data.growth_insights = this.data.growth_insights.filter(
      (i) => !(i.id === id && i.workspaceId === workspaceId)
    );
    const deleted = this.data.growth_insights.length < initialLen;
    if (deleted) this.persist();
    return deleted;
  }

  // --- Workspace Goals ---
  public getWorkspaceGoals(
    workspaceId: string,
    filters?: {
      category?: string;
      status?: string;
    }
  ): WorkspaceGoalRecord[] {
    let goals = (this.data.workspace_goals || []).filter((g) => g.workspaceId === workspaceId);

    if (filters) {
      if (filters.category && filters.category !== "all") {
        goals = goals.filter((g) => g.category === filters.category);
      }
      if (filters.status && filters.status !== "all") {
        goals = goals.filter((g) => g.status === filters.status);
      }
    }

    return goals.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  public getWorkspaceGoalById(workspaceId: string, id: string): WorkspaceGoalRecord | undefined {
    return (this.data.workspace_goals || []).find((g) => g.workspaceId === workspaceId && g.id === id);
  }

  public createWorkspaceGoal(
    workspaceId: string,
    goalData: Omit<WorkspaceGoalRecord, "id" | "workspaceId" | "createdAt" | "updatedAt">
  ): WorkspaceGoalRecord {
    if (!this.data.workspace_goals) {
      this.data.workspace_goals = [];
    }

    const now = new Date().toISOString();
    const newGoal: WorkspaceGoalRecord = {
      id: "goal_" + crypto.randomUUID().substring(0, 9),
      workspaceId,
      ...goalData,
      createdAt: now,
      updatedAt: now,
    };

    this.data.workspace_goals.unshift(newGoal);
    this.persist();
    return newGoal;
  }

  public updateWorkspaceGoal(
    workspaceId: string,
    id: string,
    updates: Partial<WorkspaceGoalRecord>
  ): WorkspaceGoalRecord | undefined {
    const goal = this.getWorkspaceGoalById(workspaceId, id);
    if (!goal) return undefined;

    const safeUpdates = stripImmutableFields(updates);
    if (safeUpdates.status === "achieved" && !goal.completedAt && !safeUpdates.completedAt) {
      safeUpdates.completedAt = new Date().toISOString();
    } else if (safeUpdates.status && safeUpdates.status !== "achieved") {
      safeUpdates.completedAt = undefined;
    }
    Object.assign(goal, safeUpdates, { updatedAt: new Date().toISOString() });
    this.persist();
    return goal;
  }

  public deleteWorkspaceGoal(workspaceId: string, id: string): boolean {
    if (!this.data.workspace_goals) return false;
    const initialLen = this.data.workspace_goals.length;
    this.data.workspace_goals = this.data.workspace_goals.filter(
      (g) => !(g.id === id && g.workspaceId === workspaceId)
    );
    const deleted = this.data.workspace_goals.length < initialLen;
    if (deleted) {
      if (Array.isArray(this.data.milestones)) {
        this.data.milestones.forEach((m) => {
          if (m.workspaceId === workspaceId && m.goalId === id) {
            delete m.goalId;
          }
        });
      }
      if (Array.isArray(this.data.releases)) {
        this.data.releases.forEach((r) => {
          if (r.workspaceId === workspaceId && r.growthPlan?.careerGoalId === id) {
            delete r.growthPlan.careerGoalId;
          }
        });
      }
      if (Array.isArray(this.data.growth_recommendation_states)) {
        this.data.growth_recommendation_states = this.data.growth_recommendation_states.filter(
          (s) => !(s.workspaceId === workspaceId && s.recommendationId.endsWith(`_${id}`))
        );
      }
      this.persist();
    }
    return deleted;
  }

  // --- Collaboration & Members ---
  public getWorkspaceMember(workspaceId: string, userIdOrMemberId: string): WorkspaceMemberRecord | undefined {
    return (this.data.workspace_members || []).find(
      (m) => m.workspaceId === workspaceId && (m.userId === userIdOrMemberId || m.id === userIdOrMemberId)
    );
  }

  public addWorkspaceMember(
    workspaceId: string,
    memberData: Omit<WorkspaceMemberRecord, "id" | "workspaceId" | "joinedAt">
  ): WorkspaceMemberRecord {
    if (!this.data.workspace_members) {
      this.data.workspace_members = [];
    }

    const newMember: WorkspaceMemberRecord = {
      id: "mem_" + crypto.randomUUID().substring(0, 9),
      workspaceId,
      ...memberData,
      permissions: memberData.permissions || {
        canManageWorkspace: memberData.role === "owner" || memberData.role === "admin",
        canCreateProjects: memberData.role !== "client",
        canEditAll: memberData.role === "owner" || memberData.role === "admin",
        canViewInternalNotes: memberData.role !== "client" && memberData.role !== "collaborator",
        canApprove: memberData.role === "owner" || memberData.role === "admin" || memberData.role === "client",
        canComment: true,
        canRequestRevisions: true,
      },
      accessScope: memberData.accessScope || { isWorkspaceWide: memberData.role !== "client" && memberData.role !== "collaborator" },
      joinedAt: new Date().toISOString(),
      lastActiveAt: new Date().toISOString(),
    };

    this.data.workspace_members.push(newMember);
    this.persist();
    return newMember;
  }

  public updateWorkspaceMember(
    workspaceId: string,
    memberId: string,
    updates: Partial<WorkspaceMemberRecord>
  ): WorkspaceMemberRecord | undefined {
    const member = (this.data.workspace_members || []).find(
      (m) => m.workspaceId === workspaceId && (m.id === memberId || m.userId === memberId)
    );
    if (!member) return undefined;

    const allowedKeys = ["role", "jobTitle", "status", "permissions", "accessScope", "name"] as const;
    for (const key of allowedKeys) {
      if ((updates as any)[key] !== undefined) {
        (member as any)[key] = (updates as any)[key];
      }
    }
    this.persist();
    return member;
  }

  public removeWorkspaceMember(workspaceId: string, memberId: string): boolean {
    if (!this.data.workspace_members) return false;
    const initialLen = this.data.workspace_members.length;
    this.data.workspace_members = this.data.workspace_members.filter(
      (m) => !(m.workspaceId === workspaceId && (m.id === memberId || m.userId === memberId))
    );
    const deleted = this.data.workspace_members.length < initialLen;
    if (deleted) this.persist();
    return deleted;
  }

  public checkUserEntityAccess(
    workspaceId: string,
    userId: string,
    entityType: string,
    entityId: string
  ): {
    hasAccess: boolean;
    role: MemberRole;
    canApprove: boolean;
    canComment: boolean;
    canEdit: boolean;
    canViewInternalNotes: boolean;
    member?: WorkspaceMemberRecord;
  } {
    const member = this.getWorkspaceMember(workspaceId, userId);
    if (!member) {
      return {
        hasAccess: false,
        role: "viewer",
        canApprove: false,
        canComment: false,
        canEdit: false,
        canViewInternalNotes: false,
      };
    }

    // Owners and Admins have full access to everything
    if (member.role === "owner" || member.role === "admin" || member.accessScope?.isWorkspaceWide) {
      return {
        hasAccess: true,
        role: member.role,
        canApprove: member.permissions?.canApprove ?? (member.role === "owner" || member.role === "admin" || member.role === "client"),
        canComment: member.permissions?.canComment ?? true,
        canEdit: member.permissions?.canEditAll ?? (member.role === "owner" || member.role === "admin"),
        canViewInternalNotes: member.permissions?.canViewInternalNotes ?? (member.role !== "client" && member.role !== "collaborator"),
        member,
      };
    }

    // Scoped access check for Collaborators and Clients
    const scope = member.accessScope;
    let hasAccess = false;
    if (scope) {
      if (entityType === "project" && scope.projectIds?.includes(entityId)) hasAccess = true;
      else if (entityType === "release" && scope.releaseIds?.includes(entityId)) hasAccess = true;
      else if (entityType === "campaign" && scope.campaignIds?.includes(entityId)) hasAccess = true;
      else if (entityType === "studio_deliverable" && (scope.deliverableIds?.includes(entityId) || scope.studioProjectIds?.length)) hasAccess = true;
      else if (entityType === "studio_project" && scope.studioProjectIds?.includes(entityId)) hasAccess = true;
      else if (!entityType || !entityId) hasAccess = true;
    }

    return {
      hasAccess,
      role: member.role,
      canApprove: member.permissions?.canApprove ?? (member.role === "client"),
      canComment: member.permissions?.canComment ?? true,
      canEdit: member.permissions?.canEditAll ?? false,
      canViewInternalNotes: member.permissions?.canViewInternalNotes ?? false,
      member,
    };
  }

  // --- Threaded Comments ---
  public getComments(
    workspaceId: string,
    filters?: {
      entityType?: string;
      entityId?: string;
      parentId?: string;
      includeInternal?: boolean;
    }
  ): CommentRecord[] {
    let comments = (this.data.comments || []).filter((c) => c.workspaceId === workspaceId);

    if (filters) {
      if (filters.entityType && filters.entityType !== "all") {
        comments = comments.filter((c) => c.entityType === filters.entityType);
      }
      if (filters.entityId && filters.entityId !== "all") {
        comments = comments.filter((c) => c.entityId === filters.entityId);
      }
      if (filters.parentId !== undefined) {
        if (filters.parentId === "") {
          comments = comments.filter((c) => !c.parentId);
        } else {
          comments = comments.filter((c) => c.parentId === filters.parentId);
        }
      }
      if (filters.includeInternal === false) {
        comments = comments.filter((c) => !c.isInternal);
      }
    }

    return comments.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  }

  public getCommentById(workspaceId: string, id: string): CommentRecord | undefined {
    return (this.data.comments || []).find((c) => c.workspaceId === workspaceId && c.id === id);
  }

  public createComment(
    workspaceId: string,
    commentData: Omit<CommentRecord, "id" | "workspaceId" | "createdAt" | "updatedAt">
  ): CommentRecord {
    if (!this.data.comments) {
      this.data.comments = [];
    }

    const now = new Date().toISOString();
    const newComment: CommentRecord = {
      id: "cmt_" + crypto.randomUUID().substring(0, 9),
      workspaceId,
      ...commentData,
      createdAt: now,
      updatedAt: now,
    };

    this.data.comments.push(newComment);
    this.persist();
    return newComment;
  }

  public updateComment(
    workspaceId: string,
    id: string,
    updates: { content?: string; isInternal?: boolean }
  ): CommentRecord | undefined {
    const comment = this.getCommentById(workspaceId, id);
    if (!comment) return undefined;

    if (typeof updates.content === "string") {
      comment.content = updates.content;
    }
    if (typeof updates.isInternal === "boolean") {
      comment.isInternal = updates.isInternal;
    }
    comment.updatedAt = new Date().toISOString();
    this.persist();
    return comment;
  }

  public deleteComment(workspaceId: string, id: string): boolean {
    if (!this.data.comments) return false;
    const initialLen = this.data.comments.length;
    this.data.comments = this.data.comments.filter(
      (c) => !(c.id === id && c.workspaceId === workspaceId)
    );
    const deleted = this.data.comments.length < initialLen;
    if (deleted) this.persist();
    return deleted;
  }

  public resolveComment(workspaceId: string, id: string, resolvedBy: string): CommentRecord | undefined {
    const comment = this.getCommentById(workspaceId, id);
    if (!comment) return undefined;

    comment.resolved = !comment.resolved;
    if (comment.resolved) {
      comment.resolvedBy = resolvedBy;
      comment.resolvedAt = new Date().toISOString();
    } else {
      comment.resolvedBy = undefined;
      comment.resolvedAt = undefined;
    }
    comment.updatedAt = new Date().toISOString();

    this.persist();
    return comment;
  }

  public reactToComment(workspaceId: string, id: string, emoji: string, userId: string): CommentRecord | undefined {
    const comment = this.getCommentById(workspaceId, id);
    if (!comment) return undefined;

    if (!comment.reactions) {
      comment.reactions = [];
    }

    const existingReaction = comment.reactions.find((r) => r.emoji === emoji);
    if (existingReaction) {
      if (existingReaction.userIds.includes(userId)) {
        // Toggle off
        existingReaction.userIds = existingReaction.userIds.filter((uid) => uid !== userId);
        existingReaction.count = existingReaction.userIds.length;
        if (existingReaction.count === 0) {
          comment.reactions = comment.reactions.filter((r) => r.emoji !== emoji);
        }
      } else {
        // Toggle on
        existingReaction.userIds.push(userId);
        existingReaction.count = existingReaction.userIds.length;
      }
    } else {
      comment.reactions.push({
        emoji,
        count: 1,
        userIds: [userId],
      });
    }

    comment.updatedAt = new Date().toISOString();
    this.persist();
    return comment;
  }

  // --- Approval Requests ---
  public getApprovalRequests(
    workspaceId: string,
    filters?: {
      entityType?: string;
      entityId?: string;
      status?: ApprovalStatus;
      reviewerId?: string;
      includeInternalOnly?: boolean;
    }
  ): ApprovalRequestRecord[] {
    let requests = (this.data.approval_requests || []).filter((r) => r.workspaceId === workspaceId);

    if (filters) {
      if (filters.entityType && filters.entityType !== "all") {
        requests = requests.filter((r) => r.entityType === filters.entityType);
      }
      if (filters.entityId && filters.entityId !== "all") {
        requests = requests.filter((r) => r.entityId === filters.entityId);
      }
      if (filters.status && filters.status !== ("all" as any)) {
        requests = requests.filter((r) => r.status === filters.status);
      }
      if (filters.reviewerId) {
        requests = requests.filter((r) => r.assignedReviewers?.some((rev) => rev.id === filters.reviewerId || rev.email === filters.reviewerId));
      }
      if (filters.includeInternalOnly === false) {
        requests = requests.filter((r) => r.isClientVisible);
      }
    }

    return requests.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  public getApprovalRequestById(workspaceId: string, id: string): ApprovalRequestRecord | undefined {
    return (this.data.approval_requests || []).find((r) => r.workspaceId === workspaceId && r.id === id);
  }

  public createApprovalRequest(
    workspaceId: string,
    data: Omit<ApprovalRequestRecord, "id" | "workspaceId" | "createdAt" | "updatedAt">
  ): ApprovalRequestRecord {
    if (!this.data.approval_requests) {
      this.data.approval_requests = [];
    }

    const now = new Date().toISOString();
    const newRequest: ApprovalRequestRecord = {
      id: "appr_" + crypto.randomUUID().substring(0, 9),
      workspaceId,
      ...data,
      reviews: data.reviews || [],
      assignedReviewers: data.assignedReviewers || [],
      createdAt: now,
      updatedAt: now,
    };

    this.data.approval_requests.unshift(newRequest);
    this.persist();
    return newRequest;
  }

  public updateApprovalRequest(
    workspaceId: string,
    id: string,
    updates: Partial<ApprovalRequestRecord>
  ): ApprovalRequestRecord | undefined {
    const req = this.getApprovalRequestById(workspaceId, id);
    if (!req) return undefined;

    const allowedKeys = ["title", "description", "dueDate", "assignedReviewers", "isClientVisible"] as const;
    for (const key of allowedKeys) {
      if ((updates as any)[key] !== undefined) {
        (req as any)[key] = (updates as any)[key];
      }
    }
    req.updatedAt = new Date().toISOString();
    this.persist();
    return req;
  }

  public submitApprovalDecision(
    workspaceId: string,
    approvalId: string,
    decision: {
      reviewerId: string;
      reviewerName: string;
      reviewerEmail: string;
      reviewerRole: string;
      status: "approved" | "changes_requested";
      notes?: string;
      requestedChanges?: string[];
    }
  ): { request: ApprovalRequestRecord; revision?: RevisionRecord } {
    const req = this.getApprovalRequestById(workspaceId, approvalId);
    if (!req) throw new Error("Approval request not found");

    const now = new Date().toISOString();
    const reviewId = "rev_dec_" + crypto.randomUUID().substring(0, 8);

    // Pre-validate workspace-scoped target entity and lifecycle transitions before mutating approval state
    let scopedDeliverable: StudioDeliverableRecord | undefined;
    let scopedJob: ProductionJobRecord | undefined;
    if (req.entityType === "studio_deliverable") {
      scopedDeliverable = this.getStudioDeliverableById(workspaceId, req.entityId);
      if (!scopedDeliverable) {
        throw new Error("Referenced studio deliverable not found in workspace");
      }
    } else if (req.entityType === "production_job" || req.entityType === "creative_request") {
      const candidate = this.getProductionJobById(req.entityId) || this.getProductionJobByRequestId(req.entityId);
      if (candidate) {
        if (candidate.workspaceId !== workspaceId) {
          throw new Error("Referenced production job does not belong to this workspace");
        }
        if (isTerminalJobStatus(candidate.status)) {
          throw new Error(`Cannot record decision on production job in terminal status '${candidate.status}'`);
        }
        scopedJob = candidate;
      }
    }

    const willApprove =
      decision.status !== "changes_requested" &&
      (req.assignedReviewers.every((r) => r.id === decision.reviewerId || r.email === decision.reviewerEmail || r.status === "approved") ||
        req.assignedReviewers.length <= 1);
    const willRequestChanges = decision.status === "changes_requested";

    if (scopedJob) {
      if (willApprove && !canAcceptClientApproval(scopedJob.status)) {
        throw new Error(`Production job in status '${scopedJob.status}' is not ready for client approval`);
      }
      if (willRequestChanges && !canAcceptRevision(scopedJob.status)) {
        throw new Error(`Production job in status '${scopedJob.status}' cannot accept revision requests`);
      }
    }

    const reviewEntry: ApprovalReviewDecision = {
      id: reviewId,
      reviewerId: decision.reviewerId,
      reviewerName: decision.reviewerName,
      reviewerEmail: decision.reviewerEmail,
      reviewerRole: decision.reviewerRole,
      status: decision.status,
      notes: decision.notes || "",
      version: req.currentVersion,
      timestamp: now,
      requestedChanges: decision.requestedChanges,
    };

    // Execute canonical entity transition before marking approval record complete (so invalid jobs throw cleanly)
    if (scopedJob) {
      if (willApprove) {
        this.addJobApproval(scopedJob.id, {
          approvedBy: decision.reviewerId,
          approvedByName: decision.reviewerName,
          note: decision.notes,
        });
      } else if (willRequestChanges) {
        this.addJobRevision(scopedJob.id, {
          reason: "Review Changes Requested",
          requestedChanges: decision.notes || "Changes requested during review cycle",
          requestedBy: decision.reviewerName,
          requesterId: decision.reviewerId,
        });
      }
    }

    req.reviews.push(reviewEntry);

    // Update assigned reviewer status
    const assigned = req.assignedReviewers.find(
      (r) => r.id === decision.reviewerId || r.email === decision.reviewerEmail
    );
    if (assigned) {
      assigned.status = decision.status;
      assigned.decidedAt = now;
      assigned.decisionNotes = decision.notes;
    }

    // Determine overall status
    if (willRequestChanges) {
      req.status = "changes_requested";
    } else {
      const allApproved = req.assignedReviewers.every((r) => r.status === "approved");
      if (allApproved || req.assignedReviewers.length <= 1) {
        req.status = "approved";
        req.completedAt = now;
      } else {
        req.status = "in_review";
      }
    }
    req.updatedAt = now;

    if (scopedDeliverable) {
      scopedDeliverable.approvalStatus =
        req.status === "approved"
          ? "approved"
          : req.status === "changes_requested"
          ? "changes_requested"
          : "in_review";
      if (req.status === "approved") {
        scopedDeliverable.status = "approved";
      } else if (req.status === "changes_requested") {
        scopedDeliverable.status = "revision_requested";
      }
    }

    // Create or update revision tracking record
    let newRevision: RevisionRecord | undefined;
    if (decision.status === "changes_requested") {
      newRevision = this.createRevision(workspaceId, {
        entityType: req.entityType,
        entityId: req.entityId,
        entityTitle: req.entityTitle,
        versionNumber: parseInt(req.currentVersion.replace(/\D/g, "") || "1", 10),
        versionTag: req.currentVersion,
        title: `Revision Request — ${req.title}`,
        changelog: decision.notes || "Changes requested during review cycle",
        createdBy: {
          id: decision.reviewerId,
          name: decision.reviewerName,
          role: decision.reviewerRole,
        },
        status: "changes_requested",
        changeRequestsSummary: decision.notes,
        isClientVisible: req.isClientVisible,
      });
    }

    this.persist();
    return { request: req, revision: newRevision };
  }

  public deleteApprovalRequest(workspaceId: string, id: string): boolean {
    if (!this.data.approval_requests) return false;
    const initialLen = this.data.approval_requests.length;
    this.data.approval_requests = this.data.approval_requests.filter(
      (r) => !(r.id === id && r.workspaceId === workspaceId)
    );
    const deleted = this.data.approval_requests.length < initialLen;
    if (deleted) this.persist();
    return deleted;
  }

  // --- Revisions ---
  public getRevisions(
    workspaceId: string,
    filters?: {
      entityType?: string;
      entityId?: string;
      isClientVisible?: boolean;
    }
  ): RevisionRecord[] {
    let revisions = (this.data.revisions || []).filter((r) => r.workspaceId === workspaceId);

    if (filters) {
      if (filters.entityType && filters.entityType !== "all") {
        revisions = revisions.filter((r) => r.entityType === filters.entityType);
      }
      if (filters.entityId && filters.entityId !== "all") {
        revisions = revisions.filter((r) => r.entityId === filters.entityId);
      }
      if (filters.isClientVisible !== undefined) {
        revisions = revisions.filter((r) => r.isClientVisible === filters.isClientVisible);
      }
    }

    return revisions.sort((a, b) => b.versionNumber - a.versionNumber);
  }

  public getRevisionById(workspaceId: string, id: string): RevisionRecord | undefined {
    return (this.data.revisions || []).find((r) => r.workspaceId === workspaceId && r.id === id);
  }

  public createRevision(
    workspaceId: string,
    revisionData: Omit<RevisionRecord, "id" | "workspaceId" | "createdAt">
  ): RevisionRecord {
    if (!this.data.revisions) {
      this.data.revisions = [];
    }

    const newRev: RevisionRecord = {
      id: "rev_" + crypto.randomUUID().substring(0, 9),
      workspaceId,
      ...revisionData,
      createdAt: new Date().toISOString(),
    };

    this.data.revisions.unshift(newRev);
    this.persist();
    return newRev;
  }

  public updateRevision(
    workspaceId: string,
    id: string,
    updates: Partial<RevisionRecord>
  ): RevisionRecord | undefined {
    const rev = this.getRevisionById(workspaceId, id);
    if (!rev) return undefined;

    Object.assign(rev, updates);
    this.persist();
    return rev;
  }

  public createActivityLog(logData: {
    workspaceId: string;
    userId: string;
    userEmail: string;
    action: string;
    entityType: string;
    entityId: string;
    details: string;
  }): ActivityLogRecord {
    if (!this.data.activity_logs) {
      this.data.activity_logs = [];
    }
    const newLog: ActivityLogRecord = {
      id: "act_" + crypto.randomUUID().substring(0, 9),
      ...logData,
      createdAt: new Date().toISOString(),
    };
    this.data.activity_logs.unshift(newLog);
    this.persist();
    return newLog;
  }

  // ==========================================
  // PHASE 16: ADMIN CONTROL CENTER METHODS
  // ==========================================

  public getAllAdminUsers(filter?: { search?: string; systemRole?: string; status?: string }) {
    let users = this.data.users || [];

    if (filter?.search) {
      const q = filter.search.toLowerCase();
      users = users.filter(
        (u) =>
          u.fullName?.toLowerCase().includes(q) ||
          u.email?.toLowerCase().includes(q) ||
          u.id.toLowerCase().includes(q)
      );
    }

    if (filter?.systemRole && filter.systemRole !== "all") {
      users = users.filter((u) => u.systemRole === filter.systemRole);
    }

    if (filter?.status && filter.status !== "all") {
      users = users.filter((u) => (u.status || "active") === filter.status);
    }

    return users.map((u) => {
      // Find workspace memberships
      const memberships = (this.data.workspace_members || []).filter((m) => m.userId === u.id);
      const workspaces = memberships.map((m) => {
        const ws = (this.data.workspaces || []).find((w) => w.id === m.workspaceId);
        return {
          id: m.workspaceId,
          name: ws?.name || "Workspace",
          slug: ws?.slug || "workspace",
          role: m.role,
          identityType: ws?.identityType || "artist",
          status: ws?.status || "active",
        };
      });

      return {
        id: u.id,
        email: u.email,
        fullName: u.fullName,
        avatarUrl: u.avatarUrl,
        systemRole: u.systemRole || "user",
        status: u.status || "active",
        suspendedReason: u.suspendedReason,
        suspendedAt: u.suspendedAt,
        workspaceCount: workspaces.length,
        workspaces,
        createdAt: u.createdAt || new Date().toISOString(),
        lastLoginAt: u.lastLoginAt,
      };
    });
  }

  public getAdminUserSummaryById(id: string) {
    const u = (this.data.users || []).find((user) => user.id === id);
    if (!u) return null;

    const memberships = (this.data.workspace_members || []).filter((m) => m.userId === u.id);
    const workspaces = memberships.map((m) => {
      const ws = (this.data.workspaces || []).find((w) => w.id === m.workspaceId);
      return {
        id: m.workspaceId,
        name: ws?.name || "Workspace",
        slug: ws?.slug || "workspace",
        role: m.role,
        identityType: ws?.identityType || "artist",
        status: ws?.status || "active",
      };
    });

    const recentLogs = (this.data.activity_logs || [])
      .filter((l) => l.userId === u.id)
      .slice(0, 15);

    return {
      id: u.id,
      email: u.email,
      fullName: u.fullName,
      avatarUrl: u.avatarUrl,
      systemRole: u.systemRole || "user",
      status: u.status || "active",
      suspendedReason: u.suspendedReason,
      suspendedAt: u.suspendedAt,
      workspaceCount: workspaces.length,
      workspaces,
      recentActivity: recentLogs,
      createdAt: u.createdAt || new Date().toISOString(),
      lastLoginAt: u.lastLoginAt,
    };
  }

  public updateUserStatus(id: string, status: "active" | "suspended", reason?: string): boolean {
    const user = (this.data.users || []).find((u) => u.id === id);
    if (!user) return false;

    user.status = status;
    if (status === "suspended") {
      user.suspendedReason = reason || "Suspended by Administrator";
      user.suspendedAt = new Date().toISOString();
      // Immediately revoke active sessions for suspended accounts
      this.data.sessions = (this.data.sessions || []).filter((s) => s.userId !== id);
    } else {
      user.suspendedReason = undefined;
      user.suspendedAt = undefined;
    }

    this.persist();
    return true;
  }

  public updateUserSystemRole(id: string, role: SystemAdminRole): boolean {
    const user = (this.data.users || []).find((u) => u.id === id);
    if (!user) return false;

    if (user.systemRole !== role) {
      user.systemRole = role;
      // Invalidate existing sessions on role change so stale privileges never persist
      this.data.sessions = (this.data.sessions || []).filter((s) => s.userId !== id);
    }
    this.persist();
    return true;
  }

  public getAllAdminWorkspaces(filter?: { search?: string; identityType?: string; status?: string }) {
    let workspaces = this.data.workspaces || [];

    if (filter?.search) {
      const q = filter.search.toLowerCase();
      workspaces = workspaces.filter(
        (w) =>
          w.name.toLowerCase().includes(q) ||
          w.slug.toLowerCase().includes(q) ||
          w.id.toLowerCase().includes(q)
      );
    }

    if (filter?.identityType && filter.identityType !== "all") {
      workspaces = workspaces.filter((w) => w.identityType === filter.identityType);
    }

    if (filter?.status && filter.status !== "all") {
      workspaces = workspaces.filter((w) => (w.status || "active") === filter.status);
    }

    return workspaces.map((w) => {
      const owner = (this.data.users || []).find((u) => u.id === w.ownerId);
      const members = (this.data.workspace_members || []).filter((m) => m.workspaceId === w.id);
      const projects = (this.data.projects || []).filter((p) => p.workspaceId === w.id);
      const releases = (this.data.releases || []).filter((r) => r.workspaceId === w.id);
      const campaigns = (this.data.campaigns || []).filter((c) => c.workspaceId === w.id);
      const deliverables = (this.data.studio_deliverables || []).filter((d) => d.workspaceId === w.id);
      const assets = (this.data.assets || []).filter((a) => a.workspaceId === w.id);
      const memories = (this.data.creative_memories || []).filter((m) => m.workspaceId === w.id);

      return {
        id: w.id,
        name: w.name,
        slug: w.slug,
        identityType: w.identityType,
        ownerId: w.ownerId,
        ownerEmail: owner?.email || "unknown@keedohub.com",
        ownerName: owner?.fullName || "Workspace Owner",
        memberCount: members.length,
        projectCount: projects.length,
        releaseCount: releases.length,
        campaignCount: campaigns.length,
        deliverableCount: deliverables.length,
        assetCount: assets.length,
        memoryCount: memories.length,
        requestCount: (this.data.creative_requests || []).filter((r) => r.workspaceId === w.id).length,
        status: w.status || "active",
        suspendedReason: w.suspendedReason,
        createdAt: w.createdAt,
        updatedAt: w.updatedAt,
      };
    });
  }

  // Admin Studio Operations — global project list (§13 Projects). Returns every
  // project with customer/workspace context. Admin-only; customers keep using
  // the workspaceId-scoped getProjects().
  public getAllProjectsAdmin() {
    const workspaces = new Map((this.data.workspaces || []).map((w) => [w.id, w]));
    const users = new Map((this.data.users || []).map((u) => [u.id, u]));
    return (this.data.projects || []).map((p) => {
      const w = workspaces.get(p.workspaceId);
      const owner = w ? users.get(w.ownerId) : undefined;
      return {
        ...p,
        workspaceName: w?.name || "Workspace",
        workspaceIdentity: w?.identityType || "artist",
        customerName: owner?.fullName || "Customer",
      };
    });
  }

  // Admin Studio Operations — global asset list (§27 Library). Every asset with
  // ownership context so Admin can verify delivery/library flow.
  public getAllAssetsAdmin() {
    const workspaces = new Map((this.data.workspaces || []).map((w) => [w.id, w]));
    const users = new Map((this.data.users || []).map((u) => [u.id, u]));
    return (this.data.assets || []).map((a) => {
      const w = workspaces.get(a.workspaceId);
      const owner = w ? users.get(w.ownerId) : undefined;
      return {
        ...a,
        workspaceName: w?.name || "Workspace",
        workspaceIdentity: w?.identityType || "artist",
        customerName: owner?.fullName || "Customer",
      };
    });
  }

  public getAdminWorkspaceSummaryById(id: string) {
    const w = (this.data.workspaces || []).find((ws) => ws.id === id);
    if (!w) return null;

    const owner = (this.data.users || []).find((u) => u.id === w.ownerId);
    const members = (this.data.workspace_members || []).filter((m) => m.workspaceId === w.id);
    const projects = (this.data.projects || []).filter((p) => p.workspaceId === w.id);
    const releases = (this.data.releases || []).filter((r) => r.workspaceId === w.id);
    const campaigns = (this.data.campaigns || []).filter((c) => c.workspaceId === w.id);
    const contentItems = (this.data.content_items || []).filter((ci) => ci.workspaceId === w.id);
    const deliverables = (this.data.studio_deliverables || []).filter((d) => d.workspaceId === w.id);
    const assets = (this.data.assets || []).filter((a) => a.workspaceId === w.id);
    const approvalRequests = (this.data.approval_requests || []).filter((ar) => ar.workspaceId === w.id);
    const recentActivity = (this.data.activity_logs || [])
      .filter((l) => l.workspaceId === w.id)
      .slice(0, 20);

    // Production context for the Admin Studio (§10 Workspace Operations, §21/§22 DNA).
    const artistDNA = this.getArtistDNA(w.id);
    const brandDNA = this.getBrandDNA(w.id);
    const requests = this.getAllCreativeRequests()
      .filter((r) => r.workspaceId === w.id)
      .sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
    const requestAssets = assets.slice(-50).reverse();

    return {
      workspace: w,
      owner: owner ? { id: owner.id, email: owner.email, fullName: owner.fullName } : null,
      members,
      artistDNA,
      brandDNA,
      requests,
      projects,
      releases,
      assets: requestAssets,
      counts: {
        members: members.length,
        projects: projects.length,
        releases: releases.length,
        campaigns: campaigns.length,
        contentItems: contentItems.length,
        deliverables: deliverables.length,
        assets: assets.length,
        approvalRequests: approvalRequests.length,
        requests: requests.length,
      },
      recentActivity,
    };
  }

  public updateWorkspaceStatus(
    id: string,
    status: "active" | "archived" | "suspended",
    reason?: string
  ): boolean {
    const ws = (this.data.workspaces || []).find((w) => w.id === id);
    if (!ws) return false;

    ws.status = status;
    if (status === "suspended") {
      ws.suspendedReason = reason || "Suspended by Administrator";
    } else {
      ws.suspendedReason = undefined;
    }
    ws.updatedAt = new Date().toISOString();

    this.persist();
    return true;
  }

  public getAdminOverviewStats() {
    const users = this.data.users || [];
    const workspaces = this.data.workspaces || [];
    const releases = this.data.releases || [];
    const campaigns = this.data.campaigns || [];
    const projects = this.data.projects || [];
    const assets = this.data.assets || [];
    const deliverables = this.data.studio_deliverables || [];
    const approvals = this.data.approval_requests || [];
    const supportTickets = this.data.support_tickets || [];
    const auditLogs = this.data.admin_audit_logs || [];
    const requests = this.data.creative_requests || [];
    const productionJobs = this.data.production_jobs || [];
    const transactions = this.data.payment_transactions || [];
    const subscriptions = this.data.subscriptions || [];
    const outbox = this.data.notification_outbox || [];
    const documentRequests = this.data.document_requests || [];
    const brandRoomAssets = this.data.brand_room_assets || [];
    const brandRoomCollections = this.data.brand_room_collections || [];
    const products = this.data.products || [];
    const flags = this.data.feature_flags || [];

    const activeUsers = users.filter((u) => (u.status || "active") === "active").length;
    const suspendedUsers = users.filter((u) => u.status === "suspended").length;

    const sevenDaysAgo = Date.now() - 7 * 86400000;
    const thirtyDaysAgo = Date.now() - 30 * 86400000;

    const newUsersLast7Days = users.filter(
      (u) => new Date(u.createdAt).getTime() > sevenDaysAgo
    ).length;
    const newUsersLast30Days = users.filter(
      (u) => new Date(u.createdAt).getTime() > thirtyDaysAgo
    ).length;

    const activeWorkspaces = workspaces.filter((w) => (w.status || "active") === "active").length;
    const suspendedWorkspaces = workspaces.filter((w) => w.status === "suspended").length;

    const workspacesByIdentity: Record<IdentityType, number> = {
      artist: workspaces.filter((w) => w.identityType === "artist").length,
      brand: workspaces.filter((w) => w.identityType === "brand" || (w.identityType as any) !== "artist").length,
    };

    const pendingApprovals = approvals.filter((a) => a.status === "pending" || a.status === "in_review").length;
    const openSupportTickets = supportTickets.filter((t) => t.status === "open" || t.status === "in_progress").length;
    const criticalTicketsCount = supportTickets.filter((t) => t.priority === "critical" && t.status !== "resolved").length;

    // Actionable operational queues derived strictly from real records
    const unassignedRequests = requests.filter(
      (r) => !isTerminalRequestStatus(r.lifecycleStatus || r.status) && !r.assignedAdminId && !r.assignedProducer
    ).length;
    const pendingQcJobs = productionJobs.filter((j) => j.status === "INTERNAL_REVIEW").length;
    const clientReviewJobs = productionJobs.filter((j) => j.status === "CLIENT_REVIEW").length;
    const blockedJobs = productionJobs.filter(
      (j) => j.status === "BLOCKED" || j.status === "AWAITING_CLARIFICATION"
    ).length;
    const nowMs = Date.now();
    const overdueJobs = productionJobs.filter((j) => {
      if (isTerminalJobStatus(j.status) || !j.dueDate || j.dueDate === "Flexible") return false;
      const dueMs = new Date(j.dueDate).getTime();
      return Number.isFinite(dueMs) && dueMs < nowMs;
    }).length;

    const failedPayments = transactions.filter((t) => t.status === "failed" || t.status === "disputed").length;
    const pendingPayments = transactions.filter((t) => t.status === "pending").length;
    const graceSubscriptions = subscriptions.filter((s) => s.status === "grace_period").length;
    const pastDueSubscriptions = subscriptions.filter((s) => s.status === "past_due").length;

    const outboxFailed = outbox.filter((o) => o.status === "failed" || o.status === "dead_letter").length;
    const outboxPending = outbox.filter((o) => o.status === "pending" || o.status === "processing").length;
    const pendingDocumentRequests = documentRequests.filter(
      (d) => d.status === "requested" || d.status === "under_review" || d.status === "needs_information"
    ).length;

    const brandRoomDrafts = brandRoomAssets.filter((a) => a.status === "draft" || a.status === "in_review").length;
    const brandRoomApproved = brandRoomAssets.filter((a) => a.status === "approved").length;
    const manualPublishedCount = brandRoomAssets.reduce(
      (acc, a) => acc + (Array.isArray(a.publicationLog) ? a.publicationLog.length : 0),
      0
    );
    const cmsPublishedPosts = this.getCmsBlogPosts(true).length;

    const operationalAlerts: Array<{
      id: string;
      severity: "critical" | "warning" | "info";
      title: string;
      detail: string;
      targetTab: string;
      count: number;
    }> = [];

    if (criticalTicketsCount > 0) {
      operationalAlerts.push({
        id: "alert_critical_tickets",
        severity: "critical",
        title: `${criticalTicketsCount} critical support ticket${criticalTicketsCount === 1 ? "" : "s"}`,
        detail: "Open customer escalations marked critical require triage.",
        targetTab: "support",
        count: criticalTicketsCount,
      });
    }
    if (failedPayments > 0 || pastDueSubscriptions > 0) {
      operationalAlerts.push({
        id: "alert_billing_issues",
        severity: "critical",
        title: `${failedPayments + pastDueSubscriptions} billing & subscription alert${failedPayments + pastDueSubscriptions === 1 ? "" : "s"}`,
        detail: `${failedPayments} failed/disputed payment(s), ${pastDueSubscriptions} past-due plan(s).`,
        targetTab: "billing",
        count: failedPayments + pastDueSubscriptions,
      });
    }
    if (unassignedRequests > 0) {
      operationalAlerts.push({
        id: "alert_unassigned_requests",
        severity: "warning",
        title: `${unassignedRequests} unassigned production brief${unassignedRequests === 1 ? "" : "s"}`,
        detail: "Creative briefs waiting for studio producer assignment.",
        targetTab: "requests",
        count: unassignedRequests,
      });
    }
    if (pendingQcJobs > 0 || blockedJobs > 0 || overdueJobs > 0) {
      operationalAlerts.push({
        id: "alert_production_attention",
        severity: overdueJobs > 0 || blockedJobs > 0 ? "warning" : "info",
        title: `${pendingQcJobs} in QC · ${blockedJobs} blocked · ${overdueJobs} overdue`,
        detail: "Review deliverables awaiting internal QC or resolve blocked briefs.",
        targetTab: "attention",
        count: pendingQcJobs + blockedJobs + overdueJobs,
      });
    }
    if (pendingDocumentRequests > 0) {
      operationalAlerts.push({
        id: "alert_pending_documents",
        severity: "warning",
        title: `${pendingDocumentRequests} pending document request${pendingDocumentRequests === 1 ? "" : "s"}`,
        detail: "Workspace document requests awaiting admin review or approval.",
        targetTab: "document-templates",
        count: pendingDocumentRequests,
      });
    }
    if (outboxFailed > 0) {
      operationalAlerts.push({
        id: "alert_outbox_failures",
        severity: "warning",
        title: `${outboxFailed} failed notification delivery item${outboxFailed === 1 ? "" : "s"}`,
        detail: "Email/notification outbox contains failed or dead-letter jobs.",
        targetTab: "comms-integrations",
        count: outboxFailed,
      });
    }
    if (suspendedUsers > 0 || suspendedWorkspaces > 0) {
      operationalAlerts.push({
        id: "alert_suspensions",
        severity: "info",
        title: `${suspendedUsers} suspended user(s) · ${suspendedWorkspaces} suspended workspace(s)`,
        detail: "Inspect account or tenant suspension status in Account & Workspace governance.",
        targetTab: "users",
        count: suspendedUsers + suspendedWorkspaces,
      });
    }

    // Database entity count
    let dbRecordsCount = 0;
    Object.values(this.data).forEach((collection) => {
      if (Array.isArray(collection)) {
        dbRecordsCount += collection.length;
      }
    });

    const store = getDatabaseStore();
    let dbSizeKb = 0;
    try {
      const jsonFilePath = getJsonFilePath();
      if (store.kind === "json" && fs.existsSync(jsonFilePath)) {
        const stat = fs.statSync(jsonFilePath);
        dbSizeKb = Math.round(stat.size / 1024);
      }
    } catch {
      dbSizeKb = 0;
    }

    const memoryUsage = process.memoryUsage();
    const settings = this.getPlatformSettings();

    return {
      totalUsers: users.length,
      activeUsers,
      suspendedUsers,
      newUsersLast7Days,
      newUsersLast30Days,
      totalWorkspaces: workspaces.length,
      activeWorkspaces,
      workspacesByIdentity,
      activeReleases: releases.length,
      activeCampaigns: campaigns.length,
      activeProjects: projects.length,
      totalAssets: assets.length,
      totalDeliverables: deliverables.length,
      pendingApprovals,
      openSupportTickets,
      criticalTicketsCount,
      totalAuditEventsCount: auditLogs.length,
      operationalQueues: {
        unassignedRequests,
        pendingQcJobs,
        clientReviewJobs,
        blockedJobs,
        overdueJobs,
        failedPayments,
        pendingPayments,
        graceSubscriptions,
        pastDueSubscriptions,
        suspendedUsers,
        suspendedWorkspaces,
        outboxFailed,
        outboxPending,
        pendingDocumentRequests,
        brandRoomDrafts,
        brandRoomApproved,
        cmsPublishedPosts,
      },
      operationalAlerts,
      recentAuditLogs: auditLogs.slice(0, 12),
      brandRoomSummary: {
        totalAssets: brandRoomAssets.length,
        approvedAssets: brandRoomApproved,
        draftAssets: brandRoomDrafts,
        collectionsCount: brandRoomCollections.length,
        manualPublishedCount,
      },
      catalogHealth: {
        totalProductsServices: products.length,
        publishedBlogPosts: cmsPublishedPosts,
        activeFeatureFlags: flags.filter((f) => f.enabled).length,
      },
      systemHealth: {
        status: settings.maintenanceMode ? ("maintenance" as const) : ("operational" as const),
        uptimeSeconds: Math.floor(process.uptime()),
        memoryUsageMb: Math.round(memoryUsage.rss / (1024 * 1024)),
        dbRecordsCount,
        lastPingAt: new Date().toISOString(),
        aiStatus: process.env.GEMINI_API_KEY ? ("healthy" as const) : ("unconfigured" as const),
        aiLatencyMs: null,
        activeTextModel: getGeminiTextModel(),
        dbEngine: store.kind,
        databaseSizeKb: dbSizeKb,
        nodeVersion: process.version,
      },
    };
  }

  public getAdminNotifications(
    adminUserId: string,
    options: { canAccessProduction?: boolean } = {}
  ): {
    notifications: Array<{
      id: string;
      title: string;
      message: string;
      severity: "critical" | "high" | "medium" | "low";
      category: "production" | "approval" | "documents" | "support" | "billing" | "system";
      targetTab: string;
      actionLabel: string;
      workspaceId?: string;
      workspaceName?: string;
      jobId?: string;
      entityId?: string;
      createdAt: string;
      read: boolean;
    }>;
    unreadCount: number;
  } {
    const canAccessProduction = options.canAccessProduction !== false;
    const settings = this.getPlatformSettings();
    const readSet = new Set<string>(settings.adminAlertReads?.[adminUserId] || []);
    const workspacesById = new Map((this.data.workspaces || []).map((w) => [w.id, w]));
    const nowMs = Date.now();
    const items: Array<{
      id: string;
      title: string;
      message: string;
      severity: "critical" | "high" | "medium" | "low";
      category: "production" | "approval" | "documents" | "support" | "billing" | "system";
      targetTab: string;
      actionLabel: string;
      workspaceId?: string;
      workspaceName?: string;
      jobId?: string;
      entityId?: string;
      createdAt: string;
      read: boolean;
    }> = [];

    if (canAccessProduction) {
      const jobs = this.data.production_jobs || [];
      const requests = this.data.creative_requests || [];
      const jobsByReqId = new Map(jobs.map((j) => [j.requestId, j]));

      for (const job of jobs) {
        if (isTerminalJobStatus(job.status)) continue;
        const ws = workspacesById.get(job.workspaceId);
        const wsName = ws?.name || "Workspace";
        const ts = job.updatedAt || job.createdAt || new Date().toISOString();

        if (job.status === "REVISION_REQUESTED") {
          const latestRev = job.revisions?.[job.revisions.length - 1];
          const id = `adm_job_rev:${job.id}:${latestRev?.id || ts}`;
          items.push({
            id,
            title: `Revision requested: ${job.serviceName}`,
            message: latestRev?.reason || `${wsName} requested changes on current deliverable.`,
            severity: "high",
            category: "production",
            targetTab: "production-jobs",
            actionLabel: "Open job",
            workspaceId: job.workspaceId,
            workspaceName: wsName,
            jobId: job.id,
            entityId: job.id,
            createdAt: latestRev?.createdAt || ts,
            read: readSet.has(id),
          });
        } else if (job.status === "INTERNAL_REVIEW") {
          const id = `adm_job_qc:${job.id}:${ts}`;
          items.push({
            id,
            title: `Internal QC pending: ${job.serviceName}`,
            message: `${wsName} deliverable is awaiting studio quality sign-off.`,
            severity: "high",
            category: "approval",
            targetTab: "review",
            actionLabel: "Review QC",
            workspaceId: job.workspaceId,
            workspaceName: wsName,
            jobId: job.id,
            entityId: job.id,
            createdAt: ts,
            read: readSet.has(id),
          });
        } else if (job.status === "BLOCKED") {
          const id = `adm_job_blocked:${job.id}:${job.blockedAt || ts}`;
          items.push({
            id,
            title: `Production blocked: ${job.serviceName}`,
            message: job.blockedReason || `${wsName} job requires studio unblock action.`,
            severity: "critical",
            category: "production",
            targetTab: "attention",
            actionLabel: "Resolve blocker",
            workspaceId: job.workspaceId,
            workspaceName: wsName,
            jobId: job.id,
            entityId: job.id,
            createdAt: job.blockedAt || ts,
            read: readSet.has(id),
          });
        } else if (job.dueDate && job.dueDate !== "Flexible") {
          const dueMs = new Date(job.dueDate).getTime();
          if (Number.isFinite(dueMs) && dueMs < nowMs) {
            const id = `adm_job_overdue:${job.id}:${job.dueDate}`;
            items.push({
              id,
              title: `Overdue job: ${job.serviceName}`,
              message: `${wsName} target date (${job.dueDate}) has passed.`,
              severity: "high",
              category: "production",
              targetTab: "attention",
              actionLabel: "Open attention",
              workspaceId: job.workspaceId,
              workspaceName: wsName,
              jobId: job.id,
              entityId: job.id,
              createdAt: ts,
              read: readSet.has(id),
            });
          }
        }
      }

      for (const req of requests) {
        if (isTerminalRequestStatus(req.lifecycleStatus || req.status)) continue;
        if (req.assignedAdminId || req.assignedProducer) continue;
        const linkedJob = jobsByReqId.get(req.id);
        const ws = workspacesById.get(req.workspaceId);
        const wsName = ws?.name || "Workspace";
        const ts = req.updatedAt || req.createdAt || new Date().toISOString();
        const id = `adm_req_unassigned:${req.id}:${ts}`;
        items.push({
          id,
          title: `Unassigned brief: ${req.title || req.serviceName}`,
          message: `${wsName} brief is queued for studio producer assignment.`,
          severity: "medium",
          category: "production",
          targetTab: "requests",
          actionLabel: "Assign brief",
          workspaceId: req.workspaceId,
          workspaceName: wsName,
          jobId: linkedJob?.id,
          entityId: req.id,
          createdAt: ts,
          read: readSet.has(id),
        });
      }

      for (const dna of this.data.artist_dna || []) {
        const ws = workspacesById.get(dna.workspaceId);
        if (!ws || ws.identityType === "brand" || ws.status === "archived") continue;
        const prefs = dna.preferences && typeof dna.preferences === "object" ? dna.preferences : {};
        const wsName = prefs.stageName || prefs.artistName || dna.artistIdentity || ws.name || "Artist";
        const ciStatus = dna.creativeIdentityStatus || prefs.creativeIdentityStatus || "unassigned";
        const ts = dna.updatedAt || dna.createdAt || new Date().toISOString();

        if (ciStatus === "changes_requested") {
          const feedback = dna.artistIdentityFeedback || prefs.artistIdentityFeedback || "";
          const id = `adm_ci_rev:${ws.id}:${dna.artistIdentityRespondedAt || ts}`;
          items.push({
            id,
            title: `Creative Identity revision requested: ${wsName}`,
            message: feedback || `${wsName} requested updates to the published Creative Identity proposal.`,
            severity: "high",
            category: "approval",
            targetTab: "creative-identity",
            actionLabel: "Review Identity",
            workspaceId: ws.id,
            workspaceName: ws.name,
            entityId: ws.id,
            createdAt: dna.artistIdentityRespondedAt || ts,
            read: readSet.has(id),
          });
        } else if (ciStatus === "internal_review") {
          const id = `adm_ci_internal:${ws.id}:${ts}`;
          items.push({
            id,
            title: `Creative Identity awaits Admin review: ${wsName}`,
            message: `${wsName} visual direction is staged in Internal Review before publishing to the artist.`,
            severity: "medium",
            category: "approval",
            targetTab: "creative-identity",
            actionLabel: "Approve & Publish",
            workspaceId: ws.id,
            workspaceName: ws.name,
            entityId: ws.id,
            createdAt: ts,
            read: readSet.has(id),
          });
        }

        const briefPending = Boolean(dna.brandBriefPendingReview ?? prefs.brandBriefPendingReview);
        if (briefPending) {
          const submittedAt = dna.brandBriefSubmittedAt || prefs.brandBriefSubmittedAt || ts;
          const briefNote = dna.brandBriefNote || prefs.brandBriefNote || "";
          const id = `adm_ci_brief:${ws.id}:${submittedAt}`;
          items.push({
            id,
            title: `Artist Brand Brief awaiting Admin review: ${wsName}`,
            message: briefNote || `${wsName} submitted their 3D Brand & Visual Identity brief for Admin approval.`,
            severity: "medium",
            category: "approval",
            targetTab: "creative-identity",
            actionLabel: "Review Brief",
            workspaceId: ws.id,
            workspaceName: ws.name,
            entityId: ws.id,
            createdAt: submittedAt,
            read: readSet.has(id),
          });
        }

        const pendingCorrections = Array.isArray(dna.factualCorrectionRequests)
          ? dna.factualCorrectionRequests.filter((c) => c.status === "pending")
          : [];
        if (pendingCorrections.length > 0) {
          const latest = pendingCorrections[0];
          const id = `adm_dna_corr:${ws.id}:${latest.id}`;
          items.push({
            id,
            title: `DNA correction request: ${wsName}`,
            message: `${latest.field}: requested update to "${latest.requestedValue}".`,
            severity: "medium",
            category: "approval",
            targetTab: "creative-identity",
            actionLabel: "Resolve DNA",
            workspaceId: ws.id,
            workspaceName: ws.name,
            entityId: latest.id,
            createdAt: latest.requestedAt || ts,
            read: readSet.has(id),
          });
        }
      }
    }

    for (const docReq of this.data.document_requests || []) {
      if (!["requested", "under_review", "needs_information"].includes(docReq.status)) continue;
      const ws = workspacesById.get(docReq.workspaceId);
      const wsName = ws?.name || "Workspace";
      const ts = docReq.updatedAt || docReq.createdAt || new Date().toISOString();
      const id = `adm_doc_req:${docReq.id}:${docReq.status}:${ts}`;
      items.push({
        id,
        title: `Document request: ${docReq.templateName}`,
        message:
          docReq.status === "needs_information"
            ? `${wsName} has not yet submitted requested brief updates.`
            : `${wsName} requested generation & approval.`,
        severity: docReq.status === "requested" ? "high" : "medium",
        category: "documents",
        targetTab: "document-templates",
        actionLabel: "Review docs",
        workspaceId: docReq.workspaceId,
        workspaceName: wsName,
        entityId: docReq.id,
        createdAt: ts,
        read: readSet.has(id),
      });
    }

    for (const ticket of this.data.support_tickets || []) {
      if (ticket.status !== "open" && ticket.status !== "in_progress") continue;
      const ts = ticket.resolvedAt || ticket.createdAt || new Date().toISOString();
      const id = `adm_ticket:${ticket.id}:${ticket.status}:${ts}`;
      items.push({
        id,
        title: `Ticket ${ticket.ticketNumber}: ${ticket.subject}`,
        message: `${ticket.workspaceName || "Workspace"} (${ticket.priority}) awaits support action.`,
        severity: ticket.priority === "critical" ? "critical" : ticket.priority === "high" ? "high" : "medium",
        category: "support",
        targetTab: "support",
        actionLabel: "Open support",
        workspaceId: ticket.workspaceId,
        workspaceName: ticket.workspaceName || "Workspace",
        entityId: ticket.id,
        createdAt: ts,
        read: readSet.has(id),
      });
    }

    for (const tx of this.data.payment_transactions || []) {
      if (tx.status !== "failed" && tx.status !== "disputed") continue;
      const ws = tx.workspaceId ? workspacesById.get(tx.workspaceId) : undefined;
      const ts = tx.updatedAt || tx.createdAt || new Date().toISOString();
      const id = `adm_pay:${tx.id}:${tx.status}`;
      items.push({
        id,
        title: `Payment ${tx.status}: ${ws?.name || "Workspace"}`,
        message: `${tx.currency || "USD"} ${tx.amount} transaction flagged ${tx.status}.`,
        severity: "critical",
        category: "billing",
        targetTab: "billing",
        actionLabel: "Open billing",
        workspaceId: tx.workspaceId,
        workspaceName: ws?.name,
        entityId: tx.id,
        createdAt: ts,
        read: readSet.has(id),
      });
    }

    for (const sub of this.data.subscriptions || []) {
      if (sub.status !== "past_due" && sub.status !== "grace_period") continue;
      const ws = workspacesById.get(sub.workspaceId);
      const ts = sub.updatedAt || sub.createdAt || new Date().toISOString();
      const id = `adm_sub:${sub.workspaceId}:${sub.status}:${ts}`;
      items.push({
        id,
        title: `Subscription ${sub.status.replace(/_/g, " ")}: ${ws?.name || "Workspace"}`,
        message: `${sub.tier} plan requires billing follow-up.`,
        severity: sub.status === "past_due" ? "critical" : "high",
        category: "billing",
        targetTab: "billing",
        actionLabel: "Review plan",
        workspaceId: sub.workspaceId,
        workspaceName: ws?.name,
        entityId: sub.workspaceId,
        createdAt: ts,
        read: readSet.has(id),
      });
    }

    const failedOutbox = (this.data.notification_outbox || []).filter(
      (o) => o.status === "failed" || o.status === "dead_letter"
    );
    if (failedOutbox.length > 0) {
      const latestOutbox = failedOutbox[0];
      const ts = latestOutbox.updatedAt || latestOutbox.createdAt || new Date().toISOString();
      const id = `adm_outbox_failed:${failedOutbox.length}:${latestOutbox.id}`;
      items.push({
        id,
        title: `${failedOutbox.length} failed email delivery item${failedOutbox.length === 1 ? "" : "s"}`,
        message: "Outbox contains failed or dead-letter notification deliveries.",
        severity: "medium",
        category: "system",
        targetTab: "comms-integrations",
        actionLabel: "Open outbox",
        createdAt: ts,
        read: readSet.has(id),
      });
    }

    const severityRank: Record<string, number> = { critical: 0, high: 1, medium: 2, low: 3 };
    items.sort((a, b) => {
      const timeDiff = (Date.parse(b.createdAt || "") || 0) - (Date.parse(a.createdAt || "") || 0);
      if (timeDiff !== 0) return timeDiff;
      if (a.read !== b.read) return a.read ? 1 : -1;
      return (severityRank[a.severity] ?? 3) - (severityRank[b.severity] ?? 3);
    });

    const unreadCount = items.filter((i) => !i.read).length;
    return { notifications: items.slice(0, 60), unreadCount };
  }

  public markAdminNotificationsRead(
    adminUserId: string,
    ids?: string[],
    all?: boolean,
    options: { canAccessProduction?: boolean } = {}
  ): number {
    const { notifications } = this.getAdminNotifications(adminUserId, options);
    const activeIds = new Set(notifications.map((n) => n.id));
    const settings = this.getPlatformSettings();
    const map = { ...(settings.adminAlertReads || {}) };
    const nextRead = new Set<string>((map[adminUserId] || []).filter((id) => activeIds.has(id)));

    if (all) {
      for (const n of notifications) nextRead.add(n.id);
    } else if (Array.isArray(ids)) {
      for (const id of ids) {
        if (typeof id === "string" && activeIds.has(id)) {
          nextRead.add(id);
        }
      }
    }

    map[adminUserId] = Array.from(nextRead).slice(-250);
    this.updatePlatformSettings({ adminAlertReads: map });
    emitAdminNotificationChange();
    return notifications.filter((n) => !nextRead.has(n.id)).length;
  }

  public getAdminAuditLogs(filter?: {
    adminUserId?: string;
    targetType?: string;
    action?: string;
    limit?: number;
  }) {
    let logs = this.data.admin_audit_logs || [];

    if (filter?.adminUserId) {
      logs = logs.filter((l) => l.adminUserId === filter.adminUserId);
    }
    if (filter?.targetType && filter.targetType !== "all") {
      logs = logs.filter((l) => l.targetType === filter.targetType);
    }
    if (filter?.action && filter.action !== "all") {
      logs = logs.filter((l) => l.action.toLowerCase().includes(filter.action!.toLowerCase()));
    }

    const limit = filter?.limit || 100;
    return logs.slice(0, limit);
  }

  public createAdminAuditLog(log: Omit<AdminAuditLogRecord, "id" | "createdAt">): AdminAuditLogRecord {
    if (!this.data.admin_audit_logs) {
      this.data.admin_audit_logs = [];
    }

    const newLog: AdminAuditLogRecord = {
      id: "a-log-" + crypto.randomUUID().substring(0, 8),
      ...log,
      createdAt: new Date().toISOString(),
    };

    this.data.admin_audit_logs.unshift(newLog);
    this.persist();
    return newLog;
  }

  // ==========================================
  // PHASE 12: BRAND ROOM (ISOLATED INTERNAL STUDIO)
  // ==========================================

  public getBrandRoomCollections(): BrandRoomCollection[] {
    return [...(this.data.brand_room_collections || [])].sort((a, b) =>
      (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt)
    );
  }

  public getBrandRoomCollectionById(id: string): BrandRoomCollection | undefined {
    return (this.data.brand_room_collections || []).find((c) => c.id === id);
  }

  public createBrandRoomCollection(
    input: Omit<BrandRoomCollection, "id" | "createdAt" | "updatedAt">
  ): BrandRoomCollection {
    if (!this.data.brand_room_collections) this.data.brand_room_collections = [];
    const now = new Date().toISOString();
    const record: BrandRoomCollection = {
      id: "brc_" + crypto.randomUUID().substring(0, 8),
      ...input,
      createdAt: now,
      updatedAt: now,
    };
    this.data.brand_room_collections.unshift(record);
    this.persist();
    return record;
  }

  public deleteBrandRoomCollection(id: string): boolean {
    const before = (this.data.brand_room_collections || []).length;
    this.data.brand_room_collections = (this.data.brand_room_collections || []).filter((c) => c.id !== id);
    if (this.data.brand_room_collections.length === before) return false;
    (this.data.brand_room_assets || []).forEach((a) => {
      if (a.collectionId === id) a.collectionId = undefined;
    });
    this.persist();
    return true;
  }

  public getBrandRoomAssets(filter?: {
    category?: string;
    status?: string;
    collectionId?: string;
    formatId?: string;
    illustrationId?: string;
    search?: string;
  }): BrandRoomAsset[] {
    let list = [...(this.data.brand_room_assets || [])];
    if (filter?.category && filter.category !== "all") {
      list = list.filter((a) => a.category === filter.category);
    }
    if (filter?.status && filter.status !== "all") {
      list = list.filter((a) => a.status === filter.status);
    }
    if (filter?.collectionId && filter.collectionId !== "all") {
      list = list.filter((a) => a.collectionId === filter.collectionId);
    }
    if (filter?.formatId && filter.formatId !== "all") {
      list = list.filter((a) => a.formatId === filter.formatId);
    }
    if (filter?.illustrationId && filter.illustrationId !== "all") {
      list = list.filter((a) => a.illustrationId === filter.illustrationId);
    }
    if (filter?.search && filter.search.trim()) {
      const q = filter.search.trim().toLowerCase();
      list = list.filter(
        (a) =>
          a.title.toLowerCase().includes(q) ||
          a.headline.toLowerCase().includes(q) ||
          a.topic.toLowerCase().includes(q) ||
          a.caption.toLowerCase().includes(q) ||
          (a.seriesTitle || "").toLowerCase().includes(q)
      );
    }
    return list.sort((a, b) => (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt));
  }

  public getBrandRoomBrandKit(): BrandRoomBrandKit {
    const stored = this.getPlatformSettings().brandRoomKit;
    return {
      ...DEFAULT_BRAND_KIT,
      ...(stored || {}),
    };
  }

  public updateBrandRoomBrandKit(
    patch: Partial<BrandRoomBrandKit>,
    updatedBy?: string
  ): BrandRoomBrandKit {
    const current = this.getBrandRoomBrandKit();
    const next: BrandRoomBrandKit = {
      ...current,
      ...patch,
      updatedAt: new Date().toISOString(),
      updatedBy: updatedBy || current.updatedBy,
    };
    this.updatePlatformSettings({ brandRoomKit: next, updatedBy });
    return next;
  }

  public getBrandRoomAssetById(id: string): BrandRoomAsset | undefined {
    return (this.data.brand_room_assets || []).find((a) => a.id === id);
  }

  public createBrandRoomAsset(
    input: Omit<BrandRoomAsset, "id" | "createdAt" | "updatedAt">
  ): BrandRoomAsset {
    if (!this.data.brand_room_assets) this.data.brand_room_assets = [];
    const now = new Date().toISOString();
    const record: BrandRoomAsset = {
      id: "bra_" + crypto.randomUUID().substring(0, 8),
      ...input,
      variants: input.variants || [],
      exportHistory: input.exportHistory || [],
      publicationLog: input.publicationLog || [],
      createdAt: now,
      updatedAt: now,
    };
    this.data.brand_room_assets.unshift(record);
    this.persist();
    return record;
  }

  public updateBrandRoomAsset(
    id: string,
    updates: Partial<Omit<BrandRoomAsset, "id" | "createdAt" | "createdBy">>
  ): BrandRoomAsset | undefined {
    const existing = this.getBrandRoomAssetById(id);
    if (!existing) return undefined;
    Object.assign(existing, updates, { updatedAt: new Date().toISOString() });
    this.persist();
    return existing;
  }

  public recordBrandRoomExport(
    id: string,
    entry: Omit<BrandRoomExportEntry, "id" | "exportedAt">
  ): BrandRoomAsset | undefined {
    const existing = this.getBrandRoomAssetById(id);
    if (!existing) return undefined;
    existing.exportHistory = [
      {
        id: "brexp_" + crypto.randomUUID().substring(0, 8),
        ...entry,
        exportedAt: new Date().toISOString(),
      },
      ...(existing.exportHistory || []),
    ].slice(0, 40);
    existing.updatedAt = new Date().toISOString();
    this.persist();
    return existing;
  }

  public recordBrandRoomPublication(
    id: string,
    entry: Omit<BrandRoomPublicationEntry, "id" | "recordedAt">
  ): BrandRoomAsset | undefined {
    const existing = this.getBrandRoomAssetById(id);
    if (!existing) return undefined;
    existing.publicationLog = [
      {
        id: "brpub_" + crypto.randomUUID().substring(0, 8),
        ...entry,
        recordedAt: new Date().toISOString(),
      },
      ...(existing.publicationLog || []),
    ].slice(0, 40);
    existing.updatedAt = new Date().toISOString();
    this.persist();
    return existing;
  }

  public deleteBrandRoomAsset(id: string): boolean {
    const before = (this.data.brand_room_assets || []).length;
    this.data.brand_room_assets = (this.data.brand_room_assets || []).filter((a) => a.id !== id);
    if (this.data.brand_room_assets.length === before) return false;
    this.persist();
    return true;
  }

  // ==========================================
  // PHASE 12: PUBLIC BLOG CMS
  // ==========================================

  private ensureCmsBlogSeededForMutation(): void {
    const ps = this.getPlatformSettings();
    if (!Array.isArray(this.data.cms_blog_posts)) {
      this.data.cms_blog_posts = [];
    }
    if (this.data.cms_blog_posts.length === 0 && !ps.cmsBlogInitialized) {
      this.data.cms_blog_posts = DEFAULT_CMS_BLOG_POSTS.map((p) => ({ ...p }));
      this.updatePlatformSettings({ cmsBlogInitialized: true });
    } else if (!ps.cmsBlogInitialized) {
      this.updatePlatformSettings({ cmsBlogInitialized: true });
    }
  }

  public getCmsBlogPosts(onlyPublished = false): CmsBlogPost[] {
    const ps = this.getPlatformSettings();
    const raw = this.data.cms_blog_posts || [];
    const list =
      raw.length === 0 && !ps.cmsBlogInitialized
        ? DEFAULT_CMS_BLOG_POSTS.map((p) => ({ ...p }))
        : [...raw];
    const filtered = onlyPublished ? list.filter((p) => isArticlePubliclyVisible(p)) : list;
    const sorted = filtered.sort((a, b) => (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt));
    return onlyPublished
      ? sorted.map((p) => sanitizePublicBlogPost(p))
      : sorted.map((p) => ({
          ...p,
          viewCount: typeof p.viewCount === "number" && Number.isFinite(p.viewCount) ? Math.max(0, p.viewCount) : 0,
          uniqueViewCount:
            typeof p.uniqueViewCount === "number" && Number.isFinite(p.uniqueViewCount)
              ? Math.max(0, p.uniqueViewCount)
              : 0,
        }));
  }

  public getCmsBlogPostById(id: string): CmsBlogPost | undefined {
    return this.getCmsBlogPosts(false).find((p) => p.id === id);
  }

  public getCmsBlogPostBySlug(slug: string, onlyPublished = false): CmsBlogPost | undefined {
    return this.getCmsBlogPosts(onlyPublished).find((p) => p.slug === slug);
  }

  public recordArticleView(
    slugOrId: string,
    options: { visitorKey: string; excludeAdmin?: boolean; now?: Date }
  ): {
    post?: CmsBlogPost;
    viewCount: number;
    uniqueViewCount: number;
    recorded: boolean;
    deduplicated: boolean;
  } {
    this.ensureCmsBlogSeededForMutation();
    const post = (this.data.cms_blog_posts || []).find(
      (p) => p.slug === slugOrId || p.id === slugOrId
    );
    if (!post || !isArticlePubliclyVisible(post)) {
      return { viewCount: 0, uniqueViewCount: 0, recorded: false, deduplicated: false };
    }

    const currentViews =
      typeof post.viewCount === "number" && Number.isFinite(post.viewCount) ? Math.max(0, post.viewCount) : 0;
    const currentUnique =
      typeof post.uniqueViewCount === "number" && Number.isFinite(post.uniqueViewCount)
        ? Math.max(0, post.uniqueViewCount)
        : 0;

    if (options.excludeAdmin) {
      return {
        post: sanitizePublicBlogPost(post),
        viewCount: currentViews,
        uniqueViewCount: currentUnique,
        recorded: false,
        deduplicated: true,
      };
    }

    if (!Array.isArray(this.data.article_view_events)) {
      this.data.article_view_events = [];
    }

    const now = options.now || new Date();
    const nowIso = now.toISOString();
    const nowMs = now.getTime();
    const dayKey = nowIso.slice(0, 10);
    const cleanVisitor = String(options.visitorKey || "anon").trim().slice(0, 80) || "anon";

    const visitorEvents = this.data.article_view_events.filter(
      (ev) => ev.postId === post.id && ev.visitorKey === cleanVisitor
    );
    const hasViewedToday = visitorEvents.some((ev) => ev.dayKey === dayKey);
    const viewedWithinThrottleWindow = visitorEvents.some((ev) => {
      const ts = Date.parse(ev.createdAt);
      return !Number.isNaN(ts) && Math.abs(nowMs - ts) < 15 * 60 * 1000;
    });

    if (viewedWithinThrottleWindow) {
      return {
        post: sanitizePublicBlogPost(post),
        viewCount: currentViews,
        uniqueViewCount: currentUnique,
        recorded: false,
        deduplicated: true,
      };
    }

    post.viewCount = currentViews + 1;
    post.uniqueViewCount = hasViewedToday ? currentUnique : currentUnique + 1;
    post.lastViewedAt = nowIso;

    this.data.article_view_events.unshift({
      id: "av_" + crypto.randomUUID().slice(0, 8),
      postId: post.id,
      slug: post.slug,
      visitorKey: cleanVisitor,
      dayKey,
      createdAt: nowIso,
    });
    if (this.data.article_view_events.length > 20000) {
      this.data.article_view_events = this.data.article_view_events.slice(0, 20000);
    }

    this.persist();
    return {
      post: sanitizePublicBlogPost(post),
      viewCount: post.viewCount,
      uniqueViewCount: post.uniqueViewCount,
      recorded: true,
      deduplicated: hasViewedToday,
    };
  }

  public createCmsBlogPost(
    input: Omit<CmsBlogPost, "id" | "createdAt" | "updatedAt">
  ): CmsBlogPost {
    this.ensureCmsBlogSeededForMutation();
    const now = new Date().toISOString();
    const post: CmsBlogPost = {
      id: "blog_" + crypto.randomUUID().substring(0, 8),
      ...input,
      createdAt: now,
      updatedAt: now,
    };
    this.data.cms_blog_posts.unshift(post);
    this.persist();
    return post;
  }

  public updateCmsBlogPost(
    id: string,
    updates: Partial<Omit<CmsBlogPost, "id" | "createdAt">>
  ): CmsBlogPost | undefined {
    this.ensureCmsBlogSeededForMutation();
    const post = (this.data.cms_blog_posts || []).find((p) => p.id === id);
    if (!post) return undefined;
    Object.assign(post, updates, { updatedAt: new Date().toISOString() });
    this.persist();
    return post;
  }

  public deleteCmsBlogPost(id: string): boolean {
    this.ensureCmsBlogSeededForMutation();
    const before = (this.data.cms_blog_posts || []).length;
    this.data.cms_blog_posts = (this.data.cms_blog_posts || []).filter((p) => p.id !== id);
    if (this.data.cms_blog_posts.length === before) return false;
    this.persist();
    return true;
  }

  // ---------------------------------------------------------------------------
  // Phase 14 — Portfolio CMS & Case Studies
  // ---------------------------------------------------------------------------
  public getPortfolioCaseStudies(onlyPublic = false): PortfolioCaseStudy[] {
    const list = this.data.portfolio_case_studies || [];
    const filtered = onlyPublic
      ? list.filter((item) => item.status === "published" && item.visibility !== "confidential" && item.clientApproval)
      : list;
    return [...filtered].sort((a, b) => {
      if (a.displayOrder !== b.displayOrder) return a.displayOrder - b.displayOrder;
      return (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt);
    });
  }

  public getPortfolioCaseStudyById(id: string): PortfolioCaseStudy | null {
    return (this.data.portfolio_case_studies || []).find((item) => item.id === id) || null;
  }

  public getPortfolioCaseStudyBySlug(slug: string): PortfolioCaseStudy | null {
    return (this.data.portfolio_case_studies || []).find((item) => item.slug === slug) || null;
  }

  public createPortfolioCaseStudy(
    input: Omit<PortfolioCaseStudy, "id" | "createdAt" | "updatedAt">
  ): PortfolioCaseStudy {
    if (!this.data.portfolio_case_studies) this.data.portfolio_case_studies = [];
    const now = new Date().toISOString();
    const slugBase = input.slug || input.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
    let finalSlug = slugBase || `study-${Date.now()}`;
    let count = 1;
    while (this.data.portfolio_case_studies.some((p) => p.slug === finalSlug)) {
      finalSlug = `${slugBase}-${++count}`;
    }

    const record: PortfolioCaseStudy = {
      ...input,
      id: "pcs_" + crypto.randomUUID().substring(0, 8),
      slug: finalSlug,
      deliverables: Array.isArray(input.deliverables) ? input.deliverables : [],
      tags: Array.isArray(input.tags) ? input.tags : [],
      displayOrder: typeof input.displayOrder === "number" ? input.displayOrder : 0,
      createdAt: now,
      updatedAt: now,
    };
    this.data.portfolio_case_studies.unshift(record);
    this.persist();
    return record;
  }

  public updatePortfolioCaseStudy(
    id: string,
    updates: Partial<PortfolioCaseStudy>
  ): PortfolioCaseStudy | null {
    const item = (this.data.portfolio_case_studies || []).find((p) => p.id === id);
    if (!item) return null;
    Object.assign(item, updates, { updatedAt: new Date().toISOString() });
    this.persist();
    return item;
  }

  public deletePortfolioCaseStudy(id: string): boolean {
    const before = (this.data.portfolio_case_studies || []).length;
    this.data.portfolio_case_studies = (this.data.portfolio_case_studies || []).filter((p) => p.id !== id);
    if (this.data.portfolio_case_studies.length === before) return false;
    this.persist();
    return true;
  }

  // ---------------------------------------------------------------------------
  // Phase 14 — Brand Room Idea Bank (4-layer Content Architecture)
  // ---------------------------------------------------------------------------
  public getBrandRoomIdeas(params?: {
    category?: string;
    status?: string;
    onlyFavorites?: boolean;
  }): BrandRoomIdeaRecord[] {
    let list = [...(this.data.brand_room_ideas || [])];
    if (params?.category && params.category !== "all") {
      list = list.filter((i) => i.category === params.category);
    }
    if (params?.status && params.status !== "all") {
      list = list.filter((i) => i.status === params.status);
    }
    if (params?.onlyFavorites) {
      list = list.filter((i) => Boolean(i.isFavorite));
    }
    return list.sort((a, b) => {
      if (Boolean(b.isPinned) !== Boolean(a.isPinned)) {
        return (b.isPinned ? 1 : 0) - (a.isPinned ? 1 : 0);
      }
      return (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt);
    });
  }

  public getBrandRoomIdeaById(id: string): BrandRoomIdeaRecord | null {
    return (this.data.brand_room_ideas || []).find((i) => i.id === id) || null;
  }

  public createBrandRoomIdea(item: Partial<BrandRoomIdeaRecord>): BrandRoomIdeaRecord {
    if (!this.data.brand_room_ideas) this.data.brand_room_ideas = [];
    const now = new Date().toISOString();
    const record: BrandRoomIdeaRecord = {
      id: item.id || "idea_" + crypto.randomUUID().substring(0, 8),
      category: item.category || "artist_focused",
      title: item.title || "Untitled Brand Room Idea",
      seriesTitle: item.seriesTitle || "Platform Narrative",
      angle: item.angle || "editorial",
      objective: item.objective || "",
      targetAudience: item.targetAudience || "Artists and Brands",
      topic: item.topic || item.title || "Brand Room Direction",
      keyMessage: item.keyMessage || item.headline || "",
      formatId: item.formatId || "ig_feed",
      layoutId: item.layoutId || "swiss_editorial",
      illustrationId: item.illustrationId || "artist_studio_session",
      paletteId: item.paletteId || "lagos_noir",
      contactTreatment: item.contactTreatment || "website_strip",
      eyebrow: item.eyebrow || "KEEDOHUB",
      headline: item.headline || "",
      subheadline: item.subheadline || "",
      bodyCopy: item.bodyCopy || "",
      ctaLabel: item.ctaLabel || "Learn More",
      caption: item.caption || "",
      hashtags: Array.isArray(item.hashtags) ? item.hashtags : [],
      suggestedTiming: item.suggestedTiming || "Immediate",
      status: item.status || "idea",
      pillar: item.pillar,
      problemSolved: item.problemSolved,
      featureSpotlight: item.featureSpotlight,
      culturalContext: item.culturalContext,
      isFavorite: Boolean(item.isFavorite),
      isPinned: Boolean(item.isPinned),
      similarityScore: item.similarityScore,
      similarityWarnings: item.similarityWarnings || [],
      linkedAssetId: item.linkedAssetId,
      source: item.source || "manual",
      createdBy: item.createdBy || "system",
      updatedBy: item.updatedBy,
      createdAt: now,
      updatedAt: now,
    };
    this.data.brand_room_ideas.unshift(record);
    this.persist();
    return record;
  }

  public updateBrandRoomIdea(
    id: string,
    updates: Partial<BrandRoomIdeaRecord>
  ): BrandRoomIdeaRecord | null {
    const item = (this.data.brand_room_ideas || []).find((i) => i.id === id);
    if (!item) return null;
    Object.assign(item, updates, { updatedAt: new Date().toISOString() });
    this.persist();
    return item;
  }

  public deleteBrandRoomIdea(id: string): boolean {
    const before = (this.data.brand_room_ideas || []).length;
    this.data.brand_room_ideas = (this.data.brand_room_ideas || []).filter((i) => i.id !== id);
    if (this.data.brand_room_ideas.length === before) return false;
    this.persist();
    return true;
  }

  // ---------------------------------------------------------------------------
  // Phase 16 — Brand Room Content Planner & Motion Creative Persistence
  // ---------------------------------------------------------------------------
  public getBrandRoomContentPlans(filter?: {
    status?: string;
    platform?: string;
    industry?: string;
    fromDate?: string;
    toDate?: string;
  }): BrandRoomContentPlanItem[] {
    let list = [...(this.data.brand_room_content_plans || [])];
    if (filter?.status && filter.status !== "all") {
      list = list.filter((p) => p.status === filter.status);
    }
    if (filter?.platform && filter.platform !== "all") {
      list = list.filter((p) => p.platform === filter.platform);
    }
    if (filter?.industry && filter.industry !== "all") {
      list = list.filter((p) => p.industry === filter.industry);
    }
    if (filter?.fromDate) {
      list = list.filter((p) => p.scheduledDate >= filter.fromDate!);
    }
    if (filter?.toDate) {
      list = list.filter((p) => p.scheduledDate <= filter.toDate!);
    }
    return list.sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate) || b.updatedAt.localeCompare(a.updatedAt));
  }

  public getBrandRoomContentPlanById(id: string): BrandRoomContentPlanItem | undefined {
    return (this.data.brand_room_content_plans || []).find((p) => p.id === id);
  }

  public createBrandRoomContentPlan(
    input: Omit<BrandRoomContentPlanItem, "id" | "createdAt" | "updatedAt">
  ): BrandRoomContentPlanItem {
    if (!this.data.brand_room_content_plans) this.data.brand_room_content_plans = [];
    const now = new Date().toISOString();
    const record: BrandRoomContentPlanItem = {
      id: "brp_" + crypto.randomUUID().substring(0, 8),
      ...input,
      createdAt: now,
      updatedAt: now,
    };
    this.data.brand_room_content_plans.unshift(record);
    this.persist();
    return record;
  }

  public updateBrandRoomContentPlan(
    id: string,
    updates: Partial<Omit<BrandRoomContentPlanItem, "id" | "createdAt" | "createdBy">>
  ): BrandRoomContentPlanItem | undefined {
    const existing = this.getBrandRoomContentPlanById(id);
    if (!existing) return undefined;
    Object.assign(existing, updates, { updatedAt: new Date().toISOString() });
    this.persist();
    return existing;
  }

  public deleteBrandRoomContentPlan(id: string): boolean {
    const before = (this.data.brand_room_content_plans || []).length;
    this.data.brand_room_content_plans = (this.data.brand_room_content_plans || []).filter((p) => p.id !== id);
    if (this.data.brand_room_content_plans.length === before) return false;
    this.persist();
    return true;
  }

  private ensureBrandRoomMotionSeeded(): void {
    const ps = this.getPlatformSettings() as any;
    if (!Array.isArray(this.data.brand_room_motion_compositions)) {
      this.data.brand_room_motion_compositions = [];
    }
    if (!ps.brandRoomMotionInitialized && this.data.brand_room_motion_compositions.length === 0) {
      this.data.brand_room_motion_compositions = DEFAULT_BRAND_ROOM_MOTION_COMPOSITIONS.map((item) => ({
        ...item,
        kineticWords: [...item.kineticWords],
        exportHistory: [...(item.exportHistory || [])],
      }));
      this.updatePlatformSettings({ brandRoomMotionInitialized: true } as any);
    }
  }

  public getBrandRoomMotionCompositions(filter?: {
    directionId?: string;
    presetId?: string;
    aspectRatio?: string;
    status?: string;
  }): BrandRoomMotionComposition[] {
    this.ensureBrandRoomMotionSeeded();
    let list = [...(this.data.brand_room_motion_compositions || [])];
    if (filter?.directionId && filter.directionId !== "all") {
      list = list.filter((m) => m.directionId === filter.directionId);
    }
    if (filter?.presetId && filter.presetId !== "all") {
      list = list.filter((m) => m.presetId === filter.presetId);
    }
    if (filter?.aspectRatio && filter.aspectRatio !== "all") {
      list = list.filter((m) => m.aspectRatio === filter.aspectRatio);
    }
    if (filter?.status && filter.status !== "all") {
      list = list.filter((m) => m.status === filter.status);
    }
    return list.sort((a, b) => (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt));
  }

  public getBrandRoomMotionCompositionById(id: string): BrandRoomMotionComposition | undefined {
    this.ensureBrandRoomMotionSeeded();
    return (this.data.brand_room_motion_compositions || []).find((m) => m.id === id);
  }

  public createBrandRoomMotionComposition(
    input: Omit<BrandRoomMotionComposition, "id" | "createdAt" | "updatedAt">
  ): BrandRoomMotionComposition {
    this.ensureBrandRoomMotionSeeded();
    const ps = this.getPlatformSettings() as any;
    if (!ps.brandRoomMotionInitialized) {
      this.updatePlatformSettings({ brandRoomMotionInitialized: true } as any);
    }
    const now = new Date().toISOString();
    const record: BrandRoomMotionComposition = {
      id: "brm_" + crypto.randomUUID().substring(0, 8),
      ...input,
      kineticWords: Array.isArray(input.kineticWords) ? input.kineticWords : [],
      exportHistory: Array.isArray(input.exportHistory) ? input.exportHistory : [],
      createdAt: now,
      updatedAt: now,
    };
    this.data.brand_room_motion_compositions.unshift(record);
    this.persist();
    return record;
  }

  public updateBrandRoomMotionComposition(
    id: string,
    updates: Partial<Omit<BrandRoomMotionComposition, "id" | "createdAt" | "createdBy">>
  ): BrandRoomMotionComposition | undefined {
    this.ensureBrandRoomMotionSeeded();
    const existing = this.getBrandRoomMotionCompositionById(id);
    if (!existing) return undefined;
    Object.assign(existing, updates, { updatedAt: new Date().toISOString() });
    this.persist();
    return existing;
  }

  public recordBrandRoomMotionExport(
    id: string,
    entry: Omit<BrandRoomMotionExportEntry, "id" | "exportedAt">
  ): BrandRoomMotionComposition | undefined {
    const existing = this.getBrandRoomMotionCompositionById(id);
    if (!existing) return undefined;
    existing.exportHistory = [
      {
        id: "brmexp_" + crypto.randomUUID().substring(0, 8),
        ...entry,
        exportedAt: new Date().toISOString(),
      },
      ...(existing.exportHistory || []),
    ].slice(0, 30);
    existing.updatedAt = new Date().toISOString();
    this.persist();
    return existing;
  }

  public deleteBrandRoomMotionComposition(id: string): boolean {
    this.ensureBrandRoomMotionSeeded();
    const ps = this.getPlatformSettings() as any;
    if (!ps.brandRoomMotionInitialized) {
      this.updatePlatformSettings({ brandRoomMotionInitialized: true } as any);
    }
    const before = (this.data.brand_room_motion_compositions || []).length;
    this.data.brand_room_motion_compositions = (this.data.brand_room_motion_compositions || []).filter(
      (m) => m.id !== id
    );
    if (this.data.brand_room_motion_compositions.length === before) return false;
    this.persist();
    return true;
  }

  // ---------------------------------------------------------------------------
  // Phase 14 — SEO & Discoverability Config
  // ---------------------------------------------------------------------------
  public getSeoConfig(): SeoPlatformConfig {
    const ps = this.getPlatformSettings();
    if (ps.seoConfig) return ps.seoConfig;
    const defaultConfig: SeoPlatformConfig = {
      siteUrl: "https://keedohub.com.ng",
      defaultTitle: "KeedoHub — Creative Operating System for Music Artists & Brands",
      defaultDescription: "Dedicated creative department for independent artists and modern brands in Lagos, Nigeria and worldwide.",
      ogImageUrl: "/keedohub-card.png",
      googleSiteVerification: "",
      bingSiteVerification: "",
      ga4MeasurementId: "",
      organizationName: "KeedoHub",
      organizationLocation: "Lagos, Nigeria",
      updatedAt: new Date().toISOString(),
    };
    this.updatePlatformSettings({ seoConfig: defaultConfig });
    return defaultConfig;
  }

  public updateSeoConfig(
    patch: Partial<SeoPlatformConfig>,
    updatedBy?: string
  ): SeoPlatformConfig {
    const current = this.getSeoConfig();
    const updated: SeoPlatformConfig = {
      ...current,
      ...patch,
      updatedAt: new Date().toISOString(),
      updatedBy: updatedBy || current.updatedBy,
    };
    this.updatePlatformSettings({ seoConfig: updated, updatedBy });
    return updated;
  }

  // ---------------------------------------------------------------------------
  // Phase 14 — Business Document Templates Override Persistence
  // ---------------------------------------------------------------------------
  public getBusinessDocumentTemplatesOverride(): any[] | null {
    const ps = this.getPlatformSettings();
    return Array.isArray(ps.businessDocumentTemplates) ? ps.businessDocumentTemplates : null;
  }

  public updateBusinessDocumentTemplates(templates: any[], updatedBy?: string): any[] {
    const safeTemplates = Array.isArray(templates) ? templates : [];
    this.updatePlatformSettings({ businessDocumentTemplates: safeTemplates, updatedBy });
    return safeTemplates;
  }

  // ---------------------------------------------------------------------------
  // Phase 17 — Homepage Experience Manager & Public Bundle
  // ---------------------------------------------------------------------------
  public getHomepageExperienceState(): HomepageExperienceState {
    const ps = this.getPlatformSettings();
    if (ps.homepageExperience && typeof ps.homepageExperience === "object") {
      return normalizeHomepageExperienceState(ps.homepageExperience);
    }
    const initial = createInitialHomepageExperienceState();
    this.updatePlatformSettings({ homepageExperience: initial });
    return initial;
  }

  public updateHomepageVariantConfig(
    variantId: HomepageVariantId,
    patch: Partial<HomepageVariantConfig>,
    actorEmail: string,
    actorRole: string
  ): HomepageExperienceState {
    if (!isValidHomepageVariantId(variantId)) {
      throw new Error(`Invalid homepage variant ID: ${String(variantId)}`);
    }
    const state = this.getHomepageExperienceState();
    const defaults = buildDefaultVariantConfigs();
    const nowIso = new Date().toISOString();
    const merged = normalizeHomepageVariantConfig(
      variantId,
      {
        ...state.variants[variantId],
        ...patch,
        id: variantId,
        updatedAt: nowIso,
        updatedBy: actorEmail,
      },
      defaults
    );
    const nextState: HomepageExperienceState = {
      ...state,
      variants: {
        ...state.variants,
        [variantId]: merged,
      },
      history: [
        {
          id: "hp_hist_" + crypto.randomUUID().slice(0, 8),
          variantId,
          action: "config_updated" as const,
          actorEmail,
          actorRole,
          note: `Updated presentation configuration for ${merged.name}.`,
          timestamp: nowIso,
        },
        ...(state.history || []),
      ].slice(0, 40),
      updatedAt: nowIso,
      updatedBy: actorEmail,
    };
    this.updatePlatformSettings({ homepageExperience: nextState, updatedBy: actorEmail });
    return nextState;
  }

  public publishHomepageVariant(
    variantId: HomepageVariantId,
    actorEmail: string,
    actorRole: string,
    note?: string
  ): HomepageExperienceState {
    if (!isValidHomepageVariantId(variantId)) {
      throw new Error(`Cannot publish unknown homepage variant: ${String(variantId)}`);
    }
    const state = this.getHomepageExperienceState();
    if (!state.variants[variantId]) {
      throw new Error(`Homepage variant configuration missing for: ${variantId}`);
    }
    const nowIso = new Date().toISOString();
    const priorActive = state.activeVariantId;
    const nextPrevious =
      priorActive !== variantId ? priorActive : state.previousVariantId;

    const nextState: HomepageExperienceState = {
      ...state,
      activeVariantId: variantId,
      previousVariantId: nextPrevious,
      history: [
        {
          id: "hp_hist_" + crypto.randomUUID().slice(0, 8),
          variantId,
          previousVariantId: priorActive,
          action: "published" as const,
          actorEmail,
          actorRole,
          note:
            note?.trim() ||
            (priorActive === variantId
              ? `Re-published ${state.variants[variantId].name} as active homepage.`
              : `Published ${state.variants[variantId].name} (replacing ${state.variants[priorActive]?.name || priorActive}).`),
          timestamp: nowIso,
        },
        ...(state.history || []),
      ].slice(0, 40),
      updatedAt: nowIso,
      updatedBy: actorEmail,
    };
    this.updatePlatformSettings({ homepageExperience: nextState, updatedBy: actorEmail });
    return nextState;
  }

  public revertHomepageVariant(
    actorEmail: string,
    actorRole: string,
    note?: string
  ): HomepageExperienceState {
    const state = this.getHomepageExperienceState();
    const targetId = state.previousVariantId;
    if (!targetId || !isValidHomepageVariantId(targetId) || !state.variants[targetId]) {
      throw new Error("No previously active homepage variant is available to revert to.");
    }
    const nowIso = new Date().toISOString();
    const priorActive = state.activeVariantId;
    const nextState: HomepageExperienceState = {
      ...state,
      activeVariantId: targetId,
      previousVariantId: priorActive !== targetId ? priorActive : null,
      history: [
        {
          id: "hp_hist_" + crypto.randomUUID().slice(0, 8),
          variantId: targetId,
          previousVariantId: priorActive,
          action: "reverted" as const,
          actorEmail,
          actorRole,
          note:
            note?.trim() ||
            `Reverted homepage from ${state.variants[priorActive]?.name || priorActive} back to ${state.variants[targetId].name}.`,
          timestamp: nowIso,
        },
        ...(state.history || []),
      ].slice(0, 40),
      updatedAt: nowIso,
      updatedBy: actorEmail,
    };
    this.updatePlatformSettings({ homepageExperience: nextState, updatedBy: actorEmail });
    return nextState;
  }

  public getPublicHomepageBundle(
    previewVariantId?: HomepageVariantId | null
  ): PublicHomepageBundle {
    const state = this.getHomepageExperienceState();
    const effectiveId: HomepageVariantId =
      previewVariantId && isValidHomepageVariantId(previewVariantId)
        ? previewVariantId
        : state.activeVariantId;
    const variantConfig =
      state.variants[effectiveId] ||
      state.variants.studio_os_classic ||
      buildDefaultVariantConfigs().studio_os_classic;

    const ps = this.getPlatformSettings();
    const seo = this.getSeoConfig();
    const kit = this.getBrandRoomBrandKit();
    const emailConfirmedByOwner = Boolean(kit.emailConfirmedByOwner);
    const whatsappClean = (kit.whatsappNumber || "+234-810-446-5924").trim();
    const whatsappDigits = whatsappClean.replace(/[^0-9]/g, "") || "2348104465924";

    const portfolio = this.getPortfolioCaseStudies(true);
    const journalPosts = this.getCmsBlogPosts(true);
    const membershipPlans = buildMergedPlanCatalog(ps.planConfigs).map((p) => ({
      plan: p.plan,
      tier: p.tier,
      availability: p.availability,
      purchasable: p.purchasable,
      label: p.label,
      blurb: p.tagline,
      audienceDescription: p.audienceDescription,
      storageMB: p.storageMB,
      productionRequests: p.productionRequests,
      revisions: p.revisions,
      contentStudioMonthlyLimit: p.contentStudioMonthlyLimit,
      features: p.features,
      pricing: p.pricing,
    }));
    const releaseActivationPackages = buildReleaseActivationCatalog(ps.releaseActivationPricing);
    const studios = ((ps.productionConfig || DEFAULT_PRODUCTION_CONFIG).studios || []).map((s) => ({
      studio: s.studio,
      label: s.label,
      description: s.description,
      categories: Array.isArray(s.categories) ? s.categories : [],
    }));

    const discoveredArtists = this.getAllWorkspaces()
      .filter((ws) => ws.status !== "suspended" && ws.identityType !== "brand")
      .map((ws) => {
        const dna = this.getArtistDNA(ws.id);
        if (!dna?.publicEnabled) return null;
        const pubReleases = this.getReleases(ws.id).filter(
          (r) => r.publicEnabled && !r.archived && r.status !== "draft" && r.status !== "cancelled"
        );
        return {
          workspaceId: ws.id,
          slug: dna.publicSlug || ws.slug || ws.id,
          name: dna.artistName || ws.name,
          stageName: dna.stageName || dna.artistName || ws.name,
          genre: dna.genre || "",
          subgenre: dna.subgenre,
          location: dna.location,
          bio: dna.bio,
          visualMood: dna.creativeDirection?.visualMood || "",
          followerCount: this.getArtistFollowCount(ws.id),
          releasesCount: pubReleases.length,
          openToCollaborations: Boolean(dna.openToCollaborations),
        };
      })
      .filter((a): a is NonNullable<typeof a> => Boolean(a))
      .slice(0, 4);

    const discoveredReleases = this.getAllReleases()
      .filter(
        (r) =>
          r.publicEnabled &&
          !r.archived &&
          r.status !== "draft" &&
          r.status !== "cancelled" &&
          r.status !== "archived"
      )
      .map((r) => {
        const ws = this.getWorkspaceById(r.workspaceId);
        if (ws?.status === "suspended") return null;
        const dna = this.getArtistDNA(r.workspaceId);
        return {
          id: r.id,
          slug: r.publicSlug || r.id,
          title: r.title,
          artistName: dna?.stageName || dna?.artistName || r.artistName || ws?.name || "Artist",
          artistPublicSlug: dna?.publicEnabled ? dna.publicSlug || ws?.slug : undefined,
          releaseType: r.releaseType || "Single",
          genre: r.genre || dna?.genre || "",
          mood: dna?.creativeDirection?.visualMood || "",
          releaseDate: r.releaseDate || "",
          coverUrl: r.coverUrl || undefined,
          streamingLink: r.streamingLink || undefined,
          preSaveLink: r.preSaveLink || undefined,
        };
      })
      .filter((r): r is NonNullable<typeof r> => Boolean(r))
      .slice(0, 4);

    const publishedOpportunities = this.getArtistOpportunities({ publishedOnly: true })
      .slice(0, 4)
      .map((o) => ({
        id: o.id,
        title: o.title,
        organizationName: o.organizer,
        opportunityType: o.opportunityType,
        summary: o.summary,
        location: o.location,
        deadline: o.deadline,
        genres: Array.isArray(o.genres) ? o.genres : [],
      }));

    return {
      activeVariantId: effectiveId,
      variantConfig,
      previewMode: Boolean(previewVariantId && previewVariantId !== state.activeVariantId),
      sharedContent: {
        portfolio,
        journalPosts,
        membershipPlans,
        releaseActivationPackages,
        studios,
        systemNoticeBanner: ps.systemNoticeBanner?.enabled ? ps.systemNoticeBanner : null,
        publicContact: {
          officialEmail: emailConfirmedByOwner ? (kit.officialEmail || "").trim() || null : null,
          whatsappNumber: whatsappClean,
          whatsappHref: `https://wa.me/${whatsappDigits}`,
          location: seo.organizationLocation || "Lagos, Nigeria",
          websiteUrl: (kit.websiteUrl || "https://keedohub.com.ng").trim(),
        },
        featuredPromotions: selectEligibleNativePromotions(
          this.getNativePromotions(),
          this.getNativePromotionEvents(),
          {
            placement: "homepage_featured",
            audience: "all",
            visitorKey: "homepage",
            limit: 2,
          }
        ),
        radarHighlights: this.getCultureRadarItems(true).slice(0, 4),
        discoveredArtists,
        discoveredReleases,
        publishedOpportunities,
      },
    };
  }

  // ---------------------------------------------------------------------------
  // Phase 18 — Brand Creative Ecosystem Catalog, Tenant Projects & Quota Usage
  // ---------------------------------------------------------------------------
  public getBrandCreativeCollections(publishedOnly = false): BrandCreativeCollection[] {
    const list = [...(this.data.brand_creative_collections || [])];
    const filtered = publishedOnly ? list.filter((c) => c.status === "published") : list;
    return filtered.sort((a, b) => a.displayOrder - b.displayOrder);
  }

  public getBrandCreativeCollectionById(id: string): BrandCreativeCollection | undefined {
    return (this.data.brand_creative_collections || []).find((c) => c.id === id);
  }

  public createBrandCreativeCollection(
    input: Record<string, any>,
    actorEmail: string
  ): BrandCreativeCollection {
    if (!Array.isArray(this.data.brand_creative_collections)) {
      this.data.brand_creative_collections = [];
    }
    const record = normalizeBrandCreativeCollectionInput(input, actorEmail);
    this.data.brand_creative_collections.unshift(record);
    this.persist();
    return record;
  }

  public updateBrandCreativeCollection(
    id: string,
    patch: Record<string, any>,
    actorEmail: string
  ): BrandCreativeCollection | undefined {
    const existing = this.getBrandCreativeCollectionById(id);
    if (!existing) return undefined;
    const updated = normalizeBrandCreativeCollectionInput(patch, actorEmail, existing);
    const idx = (this.data.brand_creative_collections || []).findIndex((c) => c.id === id);
    if (idx >= 0) {
      this.data.brand_creative_collections[idx] = updated;
      this.persist();
    }
    return updated;
  }

  public deleteBrandCreativeCollection(id: string): boolean {
    const before = (this.data.brand_creative_collections || []).length;
    this.data.brand_creative_collections = (this.data.brand_creative_collections || []).filter(
      (c) => c.id !== id
    );
    if (this.data.brand_creative_collections.length === before) return false;
    this.persist();
    return true;
  }

  public getBrandCreativeTemplates(publishedOnly = false): BrandCreativeTemplate[] {
    const list = [...(this.data.brand_creative_templates || [])];
    const filtered = publishedOnly ? list.filter((t) => t.status === "published") : list;
    return filtered.sort((a, b) => (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt));
  }

  public getBrandCreativeTemplateById(id: string): BrandCreativeTemplate | undefined {
    return (this.data.brand_creative_templates || []).find((t) => t.id === id);
  }

  public createBrandCreativeTemplate(
    input: Record<string, any>,
    actorEmail: string
  ): BrandCreativeTemplate {
    if (!Array.isArray(this.data.brand_creative_templates)) {
      this.data.brand_creative_templates = [];
    }
    const record = normalizeBrandCreativeTemplateInput(input, actorEmail);
    this.data.brand_creative_templates.unshift(record);
    this.persist();
    return record;
  }

  public updateBrandCreativeTemplate(
    id: string,
    patch: Record<string, any>,
    actorEmail: string
  ): BrandCreativeTemplate | undefined {
    const existing = this.getBrandCreativeTemplateById(id);
    if (!existing) return undefined;
    const updated = normalizeBrandCreativeTemplateInput(patch, actorEmail, existing);
    const idx = (this.data.brand_creative_templates || []).findIndex((t) => t.id === id);
    if (idx >= 0) {
      this.data.brand_creative_templates[idx] = updated;
      this.persist();
    }
    return updated;
  }

  public transitionBrandCreativeTemplateStatus(
    id: string,
    nextStatus: BrandCreativeTemplateStatus,
    actorEmail: string,
    note?: string
  ): BrandCreativeTemplate | undefined {
    const existing = this.getBrandCreativeTemplateById(id);
    if (!existing) return undefined;
    return this.updateBrandCreativeTemplate(
      id,
      {
        status: nextStatus,
        versionNote: note || `Status changed to ${nextStatus}`,
      },
      actorEmail
    );
  }

  public deleteBrandCreativeTemplate(id: string): boolean {
    const before = (this.data.brand_creative_templates || []).length;
    this.data.brand_creative_templates = (this.data.brand_creative_templates || []).filter(
      (t) => t.id !== id
    );
    if (this.data.brand_creative_templates.length === before) return false;
    this.persist();
    return true;
  }

  public getBrandCreativeProjects(workspaceId: string): BrandCreativeProject[] {
    return (this.data.brand_creative_projects || [])
      .filter((p) => p.workspaceId === workspaceId)
      .sort((a, b) => (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt));
  }

  public getBrandCreativeProjectById(
    projectId: string,
    workspaceId?: string
  ): BrandCreativeProject | undefined {
    return (this.data.brand_creative_projects || []).find(
      (p) => p.id === projectId && (!workspaceId || p.workspaceId === workspaceId)
    );
  }

  public createBrandCreativeProject(
    input: Omit<BrandCreativeProject, "id" | "createdAt" | "updatedAt" | "version" | "exportCount" | "savedAssetIds"> & {
      savedAssetIds?: string[];
      exportCount?: number;
    }
  ): BrandCreativeProject {
    if (!Array.isArray(this.data.brand_creative_projects)) {
      this.data.brand_creative_projects = [];
    }
    const now = new Date().toISOString();
    const record: BrandCreativeProject = {
      ...input,
      status: input.status || "draft",
      id: "bcp_" + crypto.randomUUID().substring(0, 8),
      savedAssetIds: input.savedAssetIds || [],
      exportCount: input.exportCount || 0,
      version: 1,
      createdAt: now,
      updatedAt: now,
    };
    this.data.brand_creative_projects.unshift(record);
    this.persist();
    return record;
  }

  public updateBrandCreativeProject(
    projectId: string,
    workspaceId: string,
    patch: Partial<Omit<BrandCreativeProject, "id" | "workspaceId" | "createdAt" | "createdBy">>
  ): BrandCreativeProject | undefined {
    const existing = this.getBrandCreativeProjectById(projectId, workspaceId);
    if (!existing) return undefined;
    Object.assign(existing, patch, {
      version: (existing.version || 1) + 1,
      updatedAt: new Date().toISOString(),
    });
    this.persist();
    return existing;
  }

  public deleteBrandCreativeProject(projectId: string, workspaceId: string): boolean {
    const before = (this.data.brand_creative_projects || []).length;
    this.data.brand_creative_projects = (this.data.brand_creative_projects || []).filter(
      (p) => !(p.id === projectId && p.workspaceId === workspaceId)
    );
    if (this.data.brand_creative_projects.length === before) return false;
    this.persist();
    return true;
  }

  public recordBrandCreativeUsage(
    input: Omit<BrandCreativeUsageLog, "id" | "createdAt">
  ): BrandCreativeUsageLog {
    if (!Array.isArray(this.data.brand_creative_usage_logs)) {
      this.data.brand_creative_usage_logs = [];
    }
    const log: BrandCreativeUsageLog = {
      id: "bcul_" + crypto.randomUUID().substring(0, 8),
      ...input,
      count: Math.max(1, Number(input.count || 1)),
      createdAt: new Date().toISOString(),
    };
    this.data.brand_creative_usage_logs.unshift(log);
    if (this.data.brand_creative_usage_logs.length > 5000) {
      this.data.brand_creative_usage_logs = this.data.brand_creative_usage_logs.slice(0, 5000);
    }
    this.persist();
    return log;
  }

  public getBrandCreativeUsageMetrics(workspaceId: string): {
    generationsUsedThisCycle: number;
    exportsUsedThisCycle: number;
  } {
    const thirtyDaysAgo = Date.now() - 30 * 24 * 60 * 60 * 1000;
    const logs = (this.data.brand_creative_usage_logs || []).filter(
      (l) => l.workspaceId === workspaceId && new Date(l.createdAt).getTime() >= thirtyDaysAgo
    );
    let generationsUsedThisCycle = 0;
    let exportsUsedThisCycle = 0;
    for (const l of logs) {
      const cnt = Math.max(1, Number(l.count || 1));
      if (l.kind === "generation" || l.kind === "ai_copy") {
        generationsUsedThisCycle += cnt;
      } else if (l.kind === "export") {
        exportsUsedThisCycle += cnt;
      }
    }
    return { generationsUsedThisCycle, exportsUsedThisCycle };
  }

  // ---- Phase 28: Artist Illustrated Artwork Engine Persistence & Usage ----

  public getArtistArtworkProjects(workspaceId: string): ArtistArtworkProjectRecord[] {
    return (this.data.artist_artwork_projects || [])
      .filter((p) => p.workspaceId === workspaceId)
      .sort((a, b) => (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt));
  }

  public getAllArtistArtworkProjects(): ArtistArtworkProjectRecord[] {
    return [...(this.data.artist_artwork_projects || [])].sort((a, b) =>
      (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt)
    );
  }

  public getArtistArtworkProjectById(
    projectId: string,
    workspaceId?: string
  ): ArtistArtworkProjectRecord | undefined {
    return (this.data.artist_artwork_projects || []).find(
      (p) => p.id === projectId && (!workspaceId || p.workspaceId === workspaceId)
    );
  }

  public createArtistArtworkProject(
    input: Omit<ArtistArtworkProjectRecord, "id" | "createdAt" | "updatedAt">
  ): ArtistArtworkProjectRecord {
    if (!Array.isArray(this.data.artist_artwork_projects)) {
      this.data.artist_artwork_projects = [];
    }
    const now = new Date().toISOString();
    const record: ArtistArtworkProjectRecord = {
      ...input,
      id: "aap_" + crypto.randomUUID().substring(0, 10),
      createdAt: now,
      updatedAt: now,
    };
    this.data.artist_artwork_projects.unshift(record);
    this.persist();
    return record;
  }

  public updateArtistArtworkProject(
    projectId: string,
    workspaceId: string,
    updater:
      | Partial<Omit<ArtistArtworkProjectRecord, "id" | "workspaceId" | "createdAt" | "createdBy">>
      | ((existing: ArtistArtworkProjectRecord) => Partial<ArtistArtworkProjectRecord>)
  ): ArtistArtworkProjectRecord | undefined {
    const existing = this.getArtistArtworkProjectById(projectId, workspaceId);
    if (!existing) return undefined;
    const patch = typeof updater === "function" ? updater(existing) : updater;
    Object.assign(existing, patch, {
      updatedAt: new Date().toISOString(),
    });
    this.persist();
    return existing;
  }

  public deleteArtistArtworkProject(projectId: string, workspaceId: string): boolean {
    const before = (this.data.artist_artwork_projects || []).length;
    this.data.artist_artwork_projects = (this.data.artist_artwork_projects || []).filter(
      (p) => !(p.id === projectId && p.workspaceId === workspaceId)
    );
    if (this.data.artist_artwork_projects.length === before) return false;
    this.persist();
    return true;
  }

  public recordArtistArtworkUsage(
    input: Omit<ArtistArtworkUsageLogRecord, "id" | "createdAt">
  ): ArtistArtworkUsageLogRecord {
    if (!Array.isArray(this.data.artist_artwork_usage_logs)) {
      this.data.artist_artwork_usage_logs = [];
    }
    const log: ArtistArtworkUsageLogRecord = {
      id: "aaul_" + crypto.randomUUID().substring(0, 10),
      ...input,
      count: Math.max(1, Number(input.count || 1)),
      createdAt: new Date().toISOString(),
    };
    this.data.artist_artwork_usage_logs.unshift(log);
    if (this.data.artist_artwork_usage_logs.length > 8000) {
      this.data.artist_artwork_usage_logs = this.data.artist_artwork_usage_logs.slice(0, 8000);
    }
    this.persist();
    return log;
  }

  public getArtistArtworkUsageLogs(filter?: {
    workspaceId?: string;
    limit?: number;
  }): ArtistArtworkUsageLogRecord[] {
    let logs = this.data.artist_artwork_usage_logs || [];
    if (filter?.workspaceId) {
      logs = logs.filter((l) => l.workspaceId === filter.workspaceId);
    }
    return logs.slice(0, filter?.limit || 150);
  }

  public getArtistArtworkUsageMetrics(workspaceId: string): {
    generationsUsedThisCycle: number;
    exportsUsedThisCycle: number;
    generationsToday: number;
  } {
    const now = Date.now();
    const thirtyDaysAgo = now - 30 * 24 * 60 * 60 * 1000;
    const oneDayAgo = now - 24 * 60 * 60 * 1000;
    const logs = (this.data.artist_artwork_usage_logs || []).filter(
      (l) => l.workspaceId === workspaceId && new Date(l.createdAt).getTime() >= thirtyDaysAgo
    );
    let generationsUsedThisCycle = 0;
    let exportsUsedThisCycle = 0;
    let generationsToday = 0;
    for (const l of logs) {
      const cnt = Math.max(1, Number(l.count || 1));
      const ts = new Date(l.createdAt).getTime();
      if (l.kind === "generation") {
        // Failed attempts are logged as kind: "failure" and NEVER consume generation quota.
        generationsUsedThisCycle += cnt;
        if (ts >= oneDayAgo) generationsToday += cnt;
      } else if (l.kind === "export") {
        exportsUsedThisCycle += cnt;
      }
    }
    return { generationsUsedThisCycle, exportsUsedThisCycle, generationsToday };
  }

  // ---- Artist Growth Engine, Direct-to-Fan CRM, Discovery Network & Career Ops ----

  public getGrowthEngineConfig(): GrowthEngineConfigRecord {
    const cfg = this.data.platform_settings?.growthEngineConfig;
    return {
      freeMaxFans: Number(cfg?.freeMaxFans || 250),
      freeMonthlySubmissions: Number(cfg?.freeMonthlySubmissions || 3),
      requireCuratorVerification: cfg?.requireCuratorVerification !== undefined ? Boolean(cfg.requireCuratorVerification) : true,
      autoPublishVerifiedOpportunities: cfg?.autoPublishVerifiedOpportunities !== undefined ? Boolean(cfg.autoPublishVerifiedOpportunities) : true,
      updatedAt: cfg?.updatedAt,
      updatedBy: cfg?.updatedBy,
    };
  }

  public updateGrowthEngineConfig(patch: Partial<GrowthEngineConfigRecord>, updatedBy?: string): GrowthEngineConfigRecord {
    if (!this.data.platform_settings) {
      (this.data as any).platform_settings = { id: "global", updatedAt: new Date().toISOString() };
    }
    const next: GrowthEngineConfigRecord = {
      ...this.getGrowthEngineConfig(),
      ...patch,
      updatedAt: new Date().toISOString(),
      updatedBy: updatedBy || this.data.platform_settings.growthEngineConfig?.updatedBy,
    };
    this.data.platform_settings.growthEngineConfig = next;
    this.persist();
    return next;
  }

  public getGrowthRecommendationStates(workspaceId: string): GrowthRecommendationStateRecord[] {
    return (this.data.growth_recommendation_states || []).filter((s) => s.workspaceId === workspaceId);
  }

  public upsertGrowthRecommendationState(
    workspaceId: string,
    recommendationId: string,
    status: "active" | "snoozed" | "completed" | "dismissed",
    updatedBy?: string,
    meta?: {
      snoozedUntil?: string;
      conditionSignature?: string;
    }
  ): GrowthRecommendationStateRecord {
    if (!Array.isArray(this.data.growth_recommendation_states)) {
      this.data.growth_recommendation_states = [];
    }
    const now = new Date().toISOString();
    const existing = this.data.growth_recommendation_states.find(
      (s) => s.workspaceId === workspaceId && s.recommendationId === recommendationId
    );
    if (existing) {
      const prevStatus = existing.status;
      existing.status = status;
      existing.updatedBy = updatedBy;
      existing.updatedAt = now;
      if (status === "snoozed") {
        existing.snoozedUntil = meta?.snoozedUntil;
      } else {
        delete existing.snoozedUntil;
      }
      if (meta?.conditionSignature !== undefined) {
        existing.conditionSignature = meta.conditionSignature;
      }
      if (status === "completed") {
        existing.completedAt = now;
      } else if (status === "dismissed") {
        existing.dismissedAt = now;
      } else if (status === "active" && prevStatus !== "active") {
        existing.reopenedAt = now;
      }
      this.persist();
      return existing;
    }
    const rec: GrowthRecommendationStateRecord = {
      id: "grs_" + crypto.randomUUID().substring(0, 10),
      workspaceId,
      recommendationId,
      status,
      ...(status === "snoozed" && meta?.snoozedUntil ? { snoozedUntil: meta.snoozedUntil } : {}),
      ...(meta?.conditionSignature !== undefined ? { conditionSignature: meta.conditionSignature } : {}),
      ...(status === "completed" ? { completedAt: now } : {}),
      ...(status === "dismissed" ? { dismissedAt: now } : {}),
      updatedBy,
      updatedAt: now,
    };
    this.data.growth_recommendation_states.unshift(rec);
    this.persist();
    return rec;
  }

  public cleanupStaleGrowthRecommendationStates(
    workspaceId: string,
    activeCandidateIds: string[]
  ): number {
    if (!Array.isArray(this.data.growth_recommendation_states)) return 0;
    const validSet = new Set(activeCandidateIds);
    const nowMs = Date.now();
    const staleRetentionMs = 14 * 24 * 60 * 60 * 1000;
    const before = this.data.growth_recommendation_states.length;
    this.data.growth_recommendation_states = this.data.growth_recommendation_states.filter((state) => {
      if (state.workspaceId !== workspaceId) return true;
      if (state.recommendationId.startsWith("feed_")) return true;
      if (validSet.has(state.recommendationId)) return true;
      if (state.status === "completed") return true;
      const updatedMs = new Date(state.updatedAt || 0).getTime();
      if (Number.isFinite(updatedMs) && nowMs - updatedMs < staleRetentionMs) {
        return true;
      }
      return false;
    });
    const removed = before - this.data.growth_recommendation_states.length;
    if (removed > 0) this.persist();
    return removed;
  }

  public getArtistFans(workspaceId: string): ArtistFanRecord[] {
    return (this.data.artist_fans || [])
      .filter((f) => f.workspaceId === workspaceId)
      .sort((a, b) => (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt));
  }

  public createOrUpdateArtistFan(
    workspaceId: string,
    input: {
      email: string;
      name?: string;
      phone?: string;
      city?: string;
      country?: string;
      tags?: string[];
      consentMarketing: boolean;
      consentSms?: boolean;
      consentTextVersion?: string;
      sourcePage?: ArtistFanRecord["sourcePage"];
      sourceSlug?: string;
      releaseId?: string;
      utmSource?: string;
      utmMedium?: string;
      utmCampaign?: string;
      utmContent?: string;
      referrer?: string;
    }
  ): { fan: ArtistFanRecord; created: boolean } {
    if (!Array.isArray(this.data.artist_fans)) {
      this.data.artist_fans = [];
    }
    const normEmail = String(input.email || "").trim().toLowerCase();
    const now = new Date().toISOString();
    const existing = this.data.artist_fans.find(
      (f) => f.workspaceId === workspaceId && f.email.toLowerCase() === normEmail
    );
    const mergedTags = Array.from(
      new Set([...(existing?.tags || []), ...(Array.isArray(input.tags) ? input.tags : [])].map((t) => t.trim()).filter(Boolean))
    );
    if (existing) {
      existing.name = input.name !== undefined ? input.name.trim() || undefined : existing.name;
      existing.phone = input.phone !== undefined ? input.phone.trim() || undefined : existing.phone;
      existing.city = input.city !== undefined ? input.city.trim() || undefined : existing.city;
      existing.country = input.country !== undefined ? input.country.trim() || undefined : existing.country;
      existing.tags = mergedTags;
      existing.consentMarketing = Boolean(input.consentMarketing);
      if (input.consentSms !== undefined) existing.consentSms = Boolean(input.consentSms);
      existing.consentTextVersion = input.consentTextVersion || existing.consentTextVersion || "v1";
      existing.consentTimestamp = now;
      existing.status = "subscribed";
      existing.unsubscribedAt = undefined;
      existing.updatedAt = now;
      this.persist();
      return { fan: existing, created: false };
    }
    const fan: ArtistFanRecord = {
      id: "fan_" + crypto.randomUUID().substring(0, 10),
      workspaceId,
      email: normEmail,
      name: input.name?.trim() || undefined,
      phone: input.phone?.trim() || undefined,
      city: input.city?.trim() || undefined,
      country: input.country?.trim() || undefined,
      tags: mergedTags,
      consentMarketing: Boolean(input.consentMarketing),
      consentSms: Boolean(input.consentSms),
      consentTextVersion: input.consentTextVersion || "v1",
      consentTimestamp: now,
      status: "subscribed",
      unsubscribeToken: crypto.randomBytes(18).toString("hex"),
      sourcePage: input.sourcePage || "artist_profile",
      sourceSlug: input.sourceSlug,
      releaseId: input.releaseId,
      utmSource: input.utmSource,
      utmMedium: input.utmMedium,
      utmCampaign: input.utmCampaign,
      utmContent: input.utmContent,
      referrer: input.referrer,
      createdAt: now,
      updatedAt: now,
    };
    this.data.artist_fans.unshift(fan);
    this.persist();
    return { fan, created: true };
  }

  public updateArtistFan(
    workspaceId: string,
    fanId: string,
    patch: { name?: string; city?: string; country?: string; tags?: string[]; status?: "subscribed" | "unsubscribed" }
  ): ArtistFanRecord | null {
    const fan = (this.data.artist_fans || []).find((f) => f.id === fanId && f.workspaceId === workspaceId);
    if (!fan) return null;
    if (patch.name !== undefined) fan.name = patch.name.trim() || undefined;
    if (patch.city !== undefined) fan.city = patch.city.trim() || undefined;
    if (patch.country !== undefined) fan.country = patch.country.trim() || undefined;
    if (Array.isArray(patch.tags)) fan.tags = Array.from(new Set(patch.tags.map((t) => t.trim()).filter(Boolean)));
    if (patch.status === "unsubscribed") {
      fan.status = "unsubscribed";
      fan.unsubscribedAt = new Date().toISOString();
    } else if (patch.status === "subscribed") {
      fan.status = "subscribed";
      fan.unsubscribedAt = undefined;
    }
    fan.updatedAt = new Date().toISOString();
    this.persist();
    return fan;
  }

  public deleteArtistFan(workspaceId: string, fanId: string): boolean {
    const before = (this.data.artist_fans || []).length;
    this.data.artist_fans = (this.data.artist_fans || []).filter(
      (f) => !(f.id === fanId && f.workspaceId === workspaceId)
    );
    if (this.data.artist_fans.length === before) return false;
    this.persist();
    return true;
  }

  public unsubscribeArtistFanByToken(token: string): ArtistFanRecord | null {
    const clean = String(token || "").trim();
    if (!clean) return null;
    const fan = (this.data.artist_fans || []).find((f) => f.unsubscribeToken === clean);
    if (!fan) return null;
    fan.status = "unsubscribed";
    fan.consentMarketing = false;
    fan.consentSms = false;
    fan.unsubscribedAt = new Date().toISOString();
    fan.updatedAt = new Date().toISOString();
    this.persist();
    return fan;
  }

  public getArtistFollowCount(artistWorkspaceId: string): number {
    return (this.data.artist_follows || []).filter((f) => f.artistWorkspaceId === artistWorkspaceId).length;
  }

  public isFollowingArtist(
    artistWorkspaceId: string,
    actor: { userId?: string; visitorKey?: string }
  ): boolean {
    if (!actor.userId && !actor.visitorKey) return false;
    return (this.data.artist_follows || []).some(
      (f) =>
        f.artistWorkspaceId === artistWorkspaceId &&
        ((actor.userId && f.followerUserId === actor.userId) ||
          (actor.visitorKey && f.followerVisitorKey === actor.visitorKey))
    );
  }

  public toggleArtistFollow(
    artistWorkspaceId: string,
    artistSlug: string,
    actor: { userId?: string; visitorKey?: string }
  ): { following: boolean; followerCount: number } {
    if (!Array.isArray(this.data.artist_follows)) {
      this.data.artist_follows = [];
    }
    const idx = this.data.artist_follows.findIndex(
      (f) =>
        f.artistWorkspaceId === artistWorkspaceId &&
        ((actor.userId && f.followerUserId === actor.userId) ||
          (actor.visitorKey && f.followerVisitorKey === actor.visitorKey))
    );
    if (idx !== -1) {
      this.data.artist_follows.splice(idx, 1);
      this.persist();
      return { following: false, followerCount: this.getArtistFollowCount(artistWorkspaceId) };
    }
    const record: ArtistFollowRecord = {
      id: "fol_" + crypto.randomUUID().substring(0, 10),
      artistWorkspaceId,
      artistSlug,
      followerUserId: actor.userId,
      followerVisitorKey: actor.visitorKey,
      createdAt: new Date().toISOString(),
    };
    this.data.artist_follows.unshift(record);
    this.persist();
    return { following: true, followerCount: this.getArtistFollowCount(artistWorkspaceId) };
  }

  public getPlaylists(filter?: {
    workspaceId?: string;
    publicOnly?: boolean;
    includeArchived?: boolean;
  }): DiscoveryPlaylistRecord[] {
    return (this.data.discovery_playlists || [])
      .filter((p) => {
        if (filter?.workspaceId && p.workspaceId !== filter.workspaceId) return false;
        if (filter?.publicOnly && (p.visibility !== "public" || p.status !== "active")) return false;
        if (!filter?.includeArchived && p.status === "archived") return false;
        return true;
      })
      .sort((a, b) => (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt));
  }

  public getPlaylistByIdOrSlug(idOrSlug: string): DiscoveryPlaylistRecord | undefined {
    const clean = String(idOrSlug || "").trim().toLowerCase();
    return (this.data.discovery_playlists || []).find(
      (p) => p.id.toLowerCase() === clean || p.slug.toLowerCase() === clean
    );
  }

  public createPlaylist(
    input: Omit<DiscoveryPlaylistRecord, "id" | "slug" | "createdAt" | "updatedAt"> & { slug?: string }
  ): DiscoveryPlaylistRecord {
    if (!Array.isArray(this.data.discovery_playlists)) {
      this.data.discovery_playlists = [];
    }
    const base = (input.slug || input.title || "playlist")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 48) || "playlist";
    let slug = base;
    const used = new Set((this.data.discovery_playlists || []).map((p) => p.slug.toLowerCase()));
    while (used.has(slug)) {
      slug = `${base}-${crypto.randomUUID().slice(0, 4)}`;
    }
    const now = new Date().toISOString();
    const record: DiscoveryPlaylistRecord = {
      ...input,
      id: "pl_" + crypto.randomUUID().substring(0, 10),
      slug,
      tracks: Array.isArray(input.tracks) ? input.tracks : [],
      moodTags: Array.isArray(input.moodTags) ? input.moodTags : [],
      genres: Array.isArray(input.genres) ? input.genres : [],
      createdAt: now,
      updatedAt: now,
    };
    this.data.discovery_playlists.unshift(record);
    this.persist();
    return record;
  }

  public updatePlaylist(
    playlistId: string,
    patch: Partial<DiscoveryPlaylistRecord>
  ): DiscoveryPlaylistRecord | undefined {
    const pl = (this.data.discovery_playlists || []).find((p) => p.id === playlistId);
    if (!pl) return undefined;
    Object.assign(pl, stripImmutableFields(patch, ["id", "createdAt", "createdBy"]), {
      updatedAt: new Date().toISOString(),
    });
    this.persist();
    return pl;
  }

  public deletePlaylist(playlistId: string, workspaceId?: string): boolean {
    const before = (this.data.discovery_playlists || []).length;
    this.data.discovery_playlists = (this.data.discovery_playlists || []).filter(
      (p) => !(p.id === playlistId && (!workspaceId || p.workspaceId === workspaceId))
    );
    if (this.data.discovery_playlists.length === before) return false;
    this.persist();
    return true;
  }

  public getCuratorProfiles(filter?: { verifiedOnly?: boolean; acceptingOnly?: boolean }): CuratorProfileRecord[] {
    return (this.data.curator_profiles || [])
      .filter((c) => {
        if (filter?.verifiedOnly && c.verificationStatus !== "verified") return false;
        if (filter?.acceptingOnly && !c.acceptingSubmissions) return false;
        return true;
      })
      .sort((a, b) => (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt));
  }

  public getCuratorProfileByUserOrId(userIdOrProfileId: string): CuratorProfileRecord | undefined {
    return (this.data.curator_profiles || []).find(
      (c) => c.id === userIdOrProfileId || c.userId === userIdOrProfileId
    );
  }

  public upsertCuratorProfile(
    userId: string,
    input: {
      workspaceId?: string;
      displayName: string;
      bio?: string;
      genres?: string[];
      location?: string;
      websiteUrl?: string;
      socialUrl?: string;
      submissionGuidelines?: string;
      acceptingSubmissions?: boolean;
    }
  ): CuratorProfileRecord {
    if (!Array.isArray(this.data.curator_profiles)) {
      this.data.curator_profiles = [];
    }
    const now = new Date().toISOString();
    const existing = this.data.curator_profiles.find((c) => c.userId === userId);
    if (existing) {
      existing.displayName = input.displayName.trim();
      if (input.bio !== undefined) existing.bio = input.bio.trim();
      if (Array.isArray(input.genres)) existing.genres = input.genres;
      if (input.location !== undefined) existing.location = input.location.trim() || undefined;
      if (input.websiteUrl !== undefined) existing.websiteUrl = input.websiteUrl.trim() || undefined;
      if (input.socialUrl !== undefined) existing.socialUrl = input.socialUrl.trim() || undefined;
      if (input.submissionGuidelines !== undefined) existing.submissionGuidelines = input.submissionGuidelines.trim() || undefined;
      if (input.acceptingSubmissions !== undefined) existing.acceptingSubmissions = Boolean(input.acceptingSubmissions);
      existing.updatedAt = now;
      this.persist();
      return existing;
    }
    const created: CuratorProfileRecord = {
      id: "cur_" + crypto.randomUUID().substring(0, 10),
      workspaceId: input.workspaceId,
      userId,
      displayName: input.displayName.trim(),
      bio: (input.bio || "").trim(),
      genres: Array.isArray(input.genres) ? input.genres : [],
      location: input.location?.trim() || undefined,
      websiteUrl: input.websiteUrl?.trim() || undefined,
      socialUrl: input.socialUrl?.trim() || undefined,
      submissionGuidelines: input.submissionGuidelines?.trim() || undefined,
      verificationStatus: "pending",
      acceptingSubmissions: input.acceptingSubmissions !== undefined ? Boolean(input.acceptingSubmissions) : true,
      createdAt: now,
      updatedAt: now,
    };
    this.data.curator_profiles.unshift(created);
    this.persist();
    return created;
  }

  public verifyCuratorProfile(
    curatorId: string,
    verificationStatus: CuratorProfileRecord["verificationStatus"],
    adminUserId: string,
    featured?: boolean,
    meta?: { verificationNotes?: string; officialSubmissionUrl?: string; contactRequirement?: string }
  ): CuratorProfileRecord | undefined {
    const cur = (this.data.curator_profiles || []).find((c) => c.id === curatorId);
    if (!cur) return undefined;
    const now = new Date().toISOString();
    cur.verificationStatus = verificationStatus;
    if (typeof featured === "boolean") cur.featured = featured;
    if (meta?.verificationNotes !== undefined) cur.verificationNotes = meta.verificationNotes;
    if (meta?.officialSubmissionUrl !== undefined) cur.officialSubmissionUrl = meta.officialSubmissionUrl;
    if (meta?.contactRequirement !== undefined) cur.contactRequirement = meta.contactRequirement;
    cur.verifiedBy = adminUserId;
    cur.verifiedAt = now;
    cur.lastCheckedAt = now;
    cur.lastCheckedBy = adminUserId;
    cur.updatedAt = now;
    this.persist();
    return cur;
  }

  public getPlaylistSubmissions(filter?: {
    artistWorkspaceId?: string;
    curatorProfileId?: string;
    playlistId?: string;
    status?: string;
  }): PlaylistSubmissionRecord[] {
    return (this.data.playlist_submissions || [])
      .filter((s) => {
        if (filter?.artistWorkspaceId && s.artistWorkspaceId !== filter.artistWorkspaceId) return false;
        if (filter?.curatorProfileId && s.curatorProfileId !== filter.curatorProfileId) return false;
        if (filter?.playlistId && s.playlistId !== filter.playlistId) return false;
        if (filter?.status && s.status !== filter.status) return false;
        return true;
      })
      .sort((a, b) => (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt));
  }

  public createPlaylistSubmission(
    input: Omit<PlaylistSubmissionRecord, "id" | "status" | "createdAt" | "updatedAt">
  ): PlaylistSubmissionRecord {
    if (!Array.isArray(this.data.playlist_submissions)) {
      this.data.playlist_submissions = [];
    }
    const now = new Date().toISOString();
    const record: PlaylistSubmissionRecord = {
      ...input,
      id: "psub_" + crypto.randomUUID().substring(0, 10),
      status: "pending",
      createdAt: now,
      updatedAt: now,
    };
    this.data.playlist_submissions.unshift(record);
    this.persist();
    return record;
  }

  public decidePlaylistSubmission(
    submissionId: string,
    decision: {
      status: PlaylistSubmissionRecord["status"];
      curatorFeedback?: string;
      reviewedBy: string;
    }
  ): PlaylistSubmissionRecord | undefined {
    const sub = (this.data.playlist_submissions || []).find((s) => s.id === submissionId);
    if (!sub) return undefined;
    sub.status = decision.status;
    if (decision.curatorFeedback !== undefined) sub.curatorFeedback = decision.curatorFeedback.trim();
    sub.reviewedBy = decision.reviewedBy;
    sub.reviewedAt = new Date().toISOString();
    sub.updatedAt = new Date().toISOString();
    if (decision.status === "accepted") {
      const playlist = (this.data.discovery_playlists || []).find((p) => p.id === sub.playlistId);
      if (playlist && !playlist.tracks.some((t) => t.releaseId === sub.releaseId && t.title === sub.trackTitle)) {
        const rel = (this.data.releases || []).find((r) => r.id === sub.releaseId);
        playlist.tracks.push({
          id: "trk_" + crypto.randomUUID().substring(0, 8),
          title: sub.trackTitle,
          artistName: sub.artistName,
          releaseId: sub.releaseId,
          releaseSlug: rel?.publicEnabled ? rel.publicSlug : undefined,
          coverUrl: rel?.coverUrl || undefined,
          streamUrl: sub.trackStreamUrl || rel?.streamingLink || undefined,
          addedByUserId: decision.reviewedBy,
          addedAt: new Date().toISOString(),
        });
        playlist.updatedAt = new Date().toISOString();
      }
    }
    this.persist();
    return sub;
  }

  public getArtistOpportunities(filter?: {
    publishedOnly?: boolean;
    opportunityType?: string;
  }): ArtistOpportunityRecord[] {
    return (this.data.artist_opportunities || [])
      .filter((o) => {
        if (filter?.publishedOnly && (o.status !== "published" || o.verificationStatus !== "verified")) return false;
        if (filter?.opportunityType && filter.opportunityType !== "all" && o.opportunityType !== filter.opportunityType) return false;
        return true;
      })
      .sort((a, b) => (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt));
  }

  public createArtistOpportunity(
    input: Omit<ArtistOpportunityRecord, "id" | "createdAt" | "updatedAt">
  ): ArtistOpportunityRecord {
    if (!Array.isArray(this.data.artist_opportunities)) {
      this.data.artist_opportunities = [];
    }
    const now = new Date().toISOString();
    const record: ArtistOpportunityRecord = {
      ...input,
      id: "opp_" + crypto.randomUUID().substring(0, 10),
      createdAt: now,
      updatedAt: now,
    };
    this.data.artist_opportunities.unshift(record);
    this.persist();
    return record;
  }

  public updateArtistOpportunity(
    id: string,
    patch: Partial<ArtistOpportunityRecord>
  ): ArtistOpportunityRecord | undefined {
    const opp = (this.data.artist_opportunities || []).find((o) => o.id === id);
    if (!opp) return undefined;
    Object.assign(opp, stripImmutableFields(patch, ["id", "createdAt"]), {
      updatedAt: new Date().toISOString(),
    });
    this.persist();
    return opp;
  }

  public deleteArtistOpportunity(id: string): boolean {
    const before = (this.data.artist_opportunities || []).length;
    this.data.artist_opportunities = (this.data.artist_opportunities || []).filter((o) => o.id !== id);
    if (this.data.artist_opportunities.length === before) return false;
    this.persist();
    return true;
  }

  public getArtistOpportunityApplications(workspaceId: string): ArtistOpportunityApplicationRecord[] {
    return (this.data.artist_opportunity_applications || []).filter(
      (a) => a.workspaceId === workspaceId
    );
  }

  public upsertArtistOpportunityApplication(
    workspaceId: string,
    opportunityId: string,
    patch: {
      status: ArtistOpportunityApplicationRecord["status"];
      notes?: string;
      releaseId?: string;
      followUpDate?: string;
      outcomeSummary?: string;
      updatedBy?: string;
    }
  ): ArtistOpportunityApplicationRecord {
    if (!Array.isArray(this.data.artist_opportunity_applications)) {
      this.data.artist_opportunity_applications = [];
    }
    const now = new Date().toISOString();
    const existing = this.data.artist_opportunity_applications.find(
      (a) => a.workspaceId === workspaceId && a.opportunityId === opportunityId
    );
    if (existing) {
      existing.status = patch.status;
      if (patch.notes !== undefined) existing.notes = patch.notes;
      if (patch.releaseId !== undefined) existing.releaseId = patch.releaseId || undefined;
      if (patch.followUpDate !== undefined) existing.followUpDate = patch.followUpDate || undefined;
      if (patch.outcomeSummary !== undefined) existing.outcomeSummary = patch.outcomeSummary || undefined;
      if (patch.status === "applied" && !existing.appliedAt) existing.appliedAt = now;
      existing.updatedBy = patch.updatedBy;
      existing.updatedAt = now;
      this.persist();
      return existing;
    }
    const record: ArtistOpportunityApplicationRecord = {
      id: "oppapp_" + crypto.randomUUID().substring(0, 10),
      workspaceId,
      opportunityId,
      status: patch.status,
      notes: patch.notes,
      releaseId: patch.releaseId || undefined,
      followUpDate: patch.followUpDate || undefined,
      outcomeSummary: patch.outcomeSummary || undefined,
      appliedAt: patch.status === "applied" ? now : undefined,
      updatedBy: patch.updatedBy,
      createdAt: now,
      updatedAt: now,
    };
    this.data.artist_opportunity_applications.unshift(record);
    this.persist();
    return record;
  }

  public getGrowthTrackingEvents(workspaceId?: string): GrowthTrackingEventRecord[] {
    const events = this.data.growth_tracking_events || [];
    return workspaceId ? events.filter((e) => e.workspaceId === workspaceId) : events;
  }

  public createGrowthTrackingEvent(
    input: Omit<GrowthTrackingEventRecord, "id" | "entrySource" | "createdAt">
  ): GrowthTrackingEventRecord {
    if (!Array.isArray(this.data.growth_tracking_events)) {
      this.data.growth_tracking_events = [];
    }
    const record: GrowthTrackingEventRecord = {
      id: "gte_" + crypto.randomUUID().substring(0, 10),
      ...input,
      entrySource: "measured",
      createdAt: new Date().toISOString(),
    };
    this.data.growth_tracking_events.unshift(record);
    if (this.data.growth_tracking_events.length > 25000) {
      this.data.growth_tracking_events = this.data.growth_tracking_events.slice(0, 25000);
    }
    this.persist();
    return record;
  }

  // --- Release Distribution Submissions & Operational Events (Phase 1) ---
  public getDistributionSubmissions(filters?: {
    workspaceId?: string;
    releaseId?: string;
    providerId?: string;
  }): DistributionSubmissionRecord[] {
    if (!Array.isArray(this.data.distribution_submissions)) {
      this.data.distribution_submissions = [];
    }
    return this.data.distribution_submissions
      .filter((s) => {
        if (filters?.workspaceId && s.workspaceId !== filters.workspaceId) return false;
        if (filters?.releaseId && s.releaseId !== filters.releaseId) return false;
        if (filters?.providerId && s.providerId !== filters.providerId) return false;
        return true;
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  public getDistributionSubmissionById(id: string): DistributionSubmissionRecord | undefined {
    return (this.data.distribution_submissions || []).find((s) => s.id === id);
  }

  public getDistributionSubmissionByIdempotencyKey(
    idempotencyKey: string
  ): DistributionSubmissionRecord | undefined {
    return (this.data.distribution_submissions || []).find(
      (s) => s.idempotencyKey === idempotencyKey
    );
  }

  public upsertDistributionSubmission(
    record: Omit<DistributionSubmissionRecord, "id" | "preparedAt" | "updatedAt"> & {
      id?: string;
      preparedAt?: string;
      updatedAt?: string;
    }
  ): DistributionSubmissionRecord {
    if (!Array.isArray(this.data.distribution_submissions)) {
      this.data.distribution_submissions = [];
    }
    const now = new Date().toISOString();
    const existingIdx = this.data.distribution_submissions.findIndex(
      (s) =>
        (record.id && s.id === record.id) ||
        s.idempotencyKey === record.idempotencyKey
    );
    if (existingIdx >= 0) {
      const updated: DistributionSubmissionRecord = {
        ...this.data.distribution_submissions[existingIdx],
        ...record,
        id: this.data.distribution_submissions[existingIdx].id,
        preparedAt: this.data.distribution_submissions[existingIdx].preparedAt,
        updatedAt: now,
      };
      this.data.distribution_submissions[existingIdx] = updated;
      this.persist();
      return updated;
    }
    const created: DistributionSubmissionRecord = {
      ...record,
      id: record.id || "dsub_" + crypto.randomUUID().replace(/-/g, "").slice(0, 12),
      preparedAt: record.preparedAt || now,
      updatedAt: now,
    };
    this.data.distribution_submissions.unshift(created);
    this.persist();
    return created;
  }

  public getDistributionEvents(filters?: {
    workspaceId?: string;
    releaseId?: string;
    providerId?: string;
    externalEventId?: string;
    limit?: number;
  }): DistributionEventRecord[] {
    if (!Array.isArray(this.data.distribution_events)) {
      this.data.distribution_events = [];
    }
    const filtered = this.data.distribution_events
      .filter((e) => {
        if (filters?.workspaceId && e.workspaceId !== filters.workspaceId) return false;
        if (filters?.releaseId && e.releaseId !== filters.releaseId) return false;
        if (filters?.providerId && e.providerId !== filters.providerId) return false;
        if (filters?.externalEventId && e.externalEventId !== filters.externalEventId) return false;
        return true;
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    if (filters?.limit && filters.limit > 0) {
      return filtered.slice(0, filters.limit);
    }
    return filtered;
  }

  public createDistributionEvent(
    input: Omit<DistributionEventRecord, "id" | "createdAt">
  ): DistributionEventRecord {
    if (!Array.isArray(this.data.distribution_events)) {
      this.data.distribution_events = [];
    }
    const record: DistributionEventRecord = {
      id: "dev_" + crypto.randomUUID().replace(/-/g, "").slice(0, 12),
      ...input,
      createdAt: new Date().toISOString(),
    };
    this.data.distribution_events.unshift(record);
    if (this.data.distribution_events.length > 10000) {
      this.data.distribution_events = this.data.distribution_events.slice(0, 10000);
    }
    this.persist();
    return record;
  }

  // =========================================================================
  // PHASE 2: KH SESSIONS (ANIMATED ARTIST INTERVIEW SHOW)
  // =========================================================================

  public getKhSessionsHostConfig(): KhSessionHostConfig {
    const existing = this.getPlatformSettings().khSessionsHost;
    if (existing) return { ...existing };
    return {
      characterName: "KH Sessions Host",
      roleLabel: "KeedoHub Founder & Host",
      visualStyleNotes:
        "Consistent illustrated editorial animation identity aligned with KeedoHub Obsidian & Signal Red direction. Awaiting explicitly supplied founder reference.",
      wardrobeNotes: "Signature studio jacket, clean minimalist silhouette, consistent frame palette.",
      poses: ["Seated Interview Host", "Active Listening Nod", "Closing Sign-Off"],
      expressions: ["Focused", "Engaged", "Reflective"],
      approvalStatus: "pending_reference",
      updatedAt: new Date().toISOString(),
    };
  }

  public updateKhSessionsHostConfig(
    patch: Partial<KhSessionHostConfig>
  ): KhSessionHostConfig {
    const current = this.getKhSessionsHostConfig();
    const next: KhSessionHostConfig = {
      ...current,
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    this.updatePlatformSettings({ khSessionsHost: next });
    return next;
  }

  public getKhSessionEpisodes(filters?: {
    workspaceId?: string;
    onlyPublished?: boolean;
  }): KhSessionEpisodeRecord[] {
    const list = Array.isArray(this.data.kh_session_episodes)
      ? [...this.data.kh_session_episodes]
      : [];
    return list
      .filter((ep) => {
        if (filters?.workspaceId && ep.workspaceId !== filters.workspaceId) return false;
        if (filters?.onlyPublished) {
          return ep.status === "published" && ep.productionStage === "published";
        }
        return true;
      })
      .sort((a, b) => (b.publishedAt || b.updatedAt || b.createdAt).localeCompare(a.publishedAt || a.updatedAt || a.createdAt));
  }

  public getKhSessionEpisodeById(id: string): KhSessionEpisodeRecord | undefined {
    return (this.data.kh_session_episodes || []).find((ep) => ep.id === id);
  }

  public getKhSessionEpisodeBySlug(
    slug: string,
    onlyPublished = false
  ): KhSessionEpisodeRecord | undefined {
    const clean = String(slug || "").trim().toLowerCase();
    return this.getKhSessionEpisodes({ onlyPublished }).find(
      (ep) => ep.slug.toLowerCase() === clean
    );
  }

  public createKhSessionEpisode(
    input: Omit<KhSessionEpisodeRecord, "id" | "createdAt" | "updatedAt">
  ): KhSessionEpisodeRecord {
    if (!Array.isArray(this.data.kh_session_episodes)) {
      this.data.kh_session_episodes = [];
    }
    const now = new Date().toISOString();
    const record: KhSessionEpisodeRecord = {
      id: "khs_" + crypto.randomUUID().replace(/-/g, "").slice(0, 10),
      ...input,
      createdAt: now,
      updatedAt: now,
    };
    this.data.kh_session_episodes.unshift(record);
    this.persist();
    return record;
  }

  public updateKhSessionEpisode(
    id: string,
    updates: Partial<Omit<KhSessionEpisodeRecord, "id" | "createdAt">>
  ): KhSessionEpisodeRecord | undefined {
    if (!Array.isArray(this.data.kh_session_episodes)) return undefined;
    const ep = this.data.kh_session_episodes.find((e) => e.id === id);
    if (!ep) return undefined;
    Object.assign(ep, updates, { updatedAt: new Date().toISOString() });
    this.persist();
    return ep;
  }

  public getKhSessionCharacters(filters?: {
    workspaceId?: string;
  }): KhSessionCharacterRecord[] {
    const list = Array.isArray(this.data.kh_session_characters)
      ? [...this.data.kh_session_characters]
      : [];
    return list
      .filter((c) => (!filters?.workspaceId ? true : c.workspaceId === filters.workspaceId))
      .sort((a, b) => (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt));
  }

  public getKhSessionCharacterById(id: string): KhSessionCharacterRecord | undefined {
    return (this.data.kh_session_characters || []).find((c) => c.id === id);
  }

  public createKhSessionCharacter(
    input: Omit<KhSessionCharacterRecord, "id" | "createdAt" | "updatedAt">
  ): KhSessionCharacterRecord {
    if (!Array.isArray(this.data.kh_session_characters)) {
      this.data.kh_session_characters = [];
    }
    const now = new Date().toISOString();
    const record: KhSessionCharacterRecord = {
      id: "khc_" + crypto.randomUUID().replace(/-/g, "").slice(0, 10),
      ...input,
      createdAt: now,
      updatedAt: now,
    };
    this.data.kh_session_characters.unshift(record);
    this.persist();
    return record;
  }

  public updateKhSessionCharacter(
    id: string,
    updates: Partial<Omit<KhSessionCharacterRecord, "id" | "createdAt">>
  ): KhSessionCharacterRecord | undefined {
    if (!Array.isArray(this.data.kh_session_characters)) return undefined;
    const rec = this.data.kh_session_characters.find((c) => c.id === id);
    if (!rec) return undefined;
    Object.assign(rec, updates, { updatedAt: new Date().toISOString() });
    this.persist();
    return rec;
  }

  // ---- KH / MARKETING (Internal Marketing Operating System — Phase 1) ----

  public getMarketingCampaigns(): MarketingCampaignRecord[] {
    return Array.isArray(this.data.marketing_campaigns)
      ? [...this.data.marketing_campaigns].sort((a, b) => (a.startDate || a.createdAt).localeCompare(b.startDate || b.createdAt))
      : [];
  }

  public getMarketingCampaignById(id: string): MarketingCampaignRecord | undefined {
    return (this.data.marketing_campaigns || []).find((c) => c.id === id);
  }

  public createMarketingCampaign(
    input: Omit<MarketingCampaignRecord, "id" | "createdAt" | "updatedAt">
  ): MarketingCampaignRecord {
    if (!Array.isArray(this.data.marketing_campaigns)) this.data.marketing_campaigns = [];
    const now = new Date().toISOString();
    const record: MarketingCampaignRecord = {
      id: "mkt_camp_" + crypto.randomUUID().replace(/-/g, "").slice(0, 10),
      ...input,
      createdAt: now,
      updatedAt: now,
    };
    this.data.marketing_campaigns.unshift(record);
    this.persist();
    return record;
  }

  public updateMarketingCampaign(
    id: string,
    updates: Partial<Omit<MarketingCampaignRecord, "id" | "createdAt">>
  ): MarketingCampaignRecord | undefined {
    const rec = (this.data.marketing_campaigns || []).find((c) => c.id === id);
    if (!rec) return undefined;
    Object.assign(rec, updates, { updatedAt: new Date().toISOString() });
    this.persist();
    return rec;
  }

  public deleteMarketingCampaign(id: string): boolean {
    if (!Array.isArray(this.data.marketing_campaigns)) return false;
    const before = this.data.marketing_campaigns.length;
    this.data.marketing_campaigns = this.data.marketing_campaigns.filter((c) => c.id !== id);
    if (this.data.marketing_campaigns.length === before) return false;
    this.persist();
    return true;
  }

  public getMarketingKits(): MarketingKitRecord[] {
    return Array.isArray(this.data.marketing_kits)
      ? [...this.data.marketing_kits].sort((a, b) => (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt))
      : [];
  }

  public getMarketingKitById(id: string): MarketingKitRecord | undefined {
    return (this.data.marketing_kits || []).find((k) => k.id === id);
  }

  public createMarketingKit(
    input: Omit<MarketingKitRecord, "id" | "createdAt" | "updatedAt">
  ): MarketingKitRecord {
    if (!Array.isArray(this.data.marketing_kits)) this.data.marketing_kits = [];
    const now = new Date().toISOString();
    const record: MarketingKitRecord = {
      id: "mkt_kit_" + crypto.randomUUID().replace(/-/g, "").slice(0, 10),
      ...input,
      createdAt: now,
      updatedAt: now,
    };
    this.data.marketing_kits.unshift(record);
    this.persist();
    return record;
  }

  public updateMarketingKit(
    id: string,
    updates: Partial<Omit<MarketingKitRecord, "id" | "createdAt">>
  ): MarketingKitRecord | undefined {
    const rec = (this.data.marketing_kits || []).find((k) => k.id === id);
    if (!rec) return undefined;
    Object.assign(rec, updates, { updatedAt: new Date().toISOString() });
    this.persist();
    return rec;
  }

  public deleteMarketingKit(id: string): boolean {
    if (!Array.isArray(this.data.marketing_kits)) return false;
    const before = this.data.marketing_kits.length;
    this.data.marketing_kits = this.data.marketing_kits.filter((k) => k.id !== id);
    if (this.data.marketing_kits.length === before) return false;
    this.persist();
    return true;
  }

  public getMarketingContentItems(): MarketingContentItemRecord[] {
    return Array.isArray(this.data.marketing_content_items)
      ? [...this.data.marketing_content_items].sort((a, b) =>
          (a.plannedDate || "9999-99-99").localeCompare(b.plannedDate || "9999-99-99") ||
          (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt)
        )
      : [];
  }

  public getMarketingContentItemById(id: string): MarketingContentItemRecord | undefined {
    return (this.data.marketing_content_items || []).find((i) => i.id === id);
  }

  public createMarketingContentItem(
    input: Omit<MarketingContentItemRecord, "id" | "createdAt" | "updatedAt">
  ): MarketingContentItemRecord {
    if (!Array.isArray(this.data.marketing_content_items)) this.data.marketing_content_items = [];
    const now = new Date().toISOString();
    const record: MarketingContentItemRecord = {
      id: "mkt_item_" + crypto.randomUUID().replace(/-/g, "").slice(0, 10),
      ...input,
      createdAt: now,
      updatedAt: now,
    };
    this.data.marketing_content_items.unshift(record);
    this.persist();
    return record;
  }

  public updateMarketingContentItem(
    id: string,
    updates: Partial<Omit<MarketingContentItemRecord, "id" | "createdAt">>
  ): MarketingContentItemRecord | undefined {
    const rec = (this.data.marketing_content_items || []).find((i) => i.id === id);
    if (!rec) return undefined;
    Object.assign(rec, updates, { updatedAt: new Date().toISOString() });
    this.persist();
    return rec;
  }

  public deleteMarketingContentItem(id: string): boolean {
    if (!Array.isArray(this.data.marketing_content_items)) return false;
    const before = this.data.marketing_content_items.length;
    this.data.marketing_content_items = this.data.marketing_content_items.filter((i) => i.id !== id);
    if (this.data.marketing_content_items.length === before) return false;
    this.persist();
    return true;
  }

  public seedMissingStarterMarketingData(starter: {
    campaigns: MarketingCampaignRecord[];
    kits: MarketingKitRecord[];
    items: MarketingContentItemRecord[];
  }): { addedCampaigns: number; addedKits: number; addedItems: number } {
    if (!Array.isArray(this.data.marketing_campaigns)) this.data.marketing_campaigns = [];
    if (!Array.isArray(this.data.marketing_kits)) this.data.marketing_kits = [];
    if (!Array.isArray(this.data.marketing_content_items)) this.data.marketing_content_items = [];
    let addedCampaigns = 0;
    let addedKits = 0;
    let addedItems = 0;
    const campIds = new Set(this.data.marketing_campaigns.map((c) => c.id));
    for (const c of starter.campaigns) {
      if (!campIds.has(c.id)) {
        this.data.marketing_campaigns.push(c);
        addedCampaigns++;
      }
    }
    const kitIds = new Set(this.data.marketing_kits.map((k) => k.id));
    for (const k of starter.kits) {
      if (!kitIds.has(k.id)) {
        this.data.marketing_kits.push(k);
        addedKits++;
      }
    }
    const itemIds = new Set(this.data.marketing_content_items.map((i) => i.id));
    for (const i of starter.items) {
      if (!itemIds.has(i.id)) {
        this.data.marketing_content_items.push(i);
        addedItems++;
      }
    }
    if (addedCampaigns || addedKits || addedItems) {
      this.persist();
    }
    return { addedCampaigns, addedKits, addedItems };
  }

  // ---- KH / MARKETING OS UPGRADE (Brand Governance, Templates, Carousels, Motion, Publishing, Media) ----

  public getMarketingBrandGovernance(): MarketingBrandGovernanceRecord | undefined {
    if (!Array.isArray(this.data.marketing_brand_governance)) return undefined;
    return this.data.marketing_brand_governance[0];
  }

  public upsertMarketingBrandGovernance(
    record: Omit<MarketingBrandGovernanceRecord, "id" | "createdAt" | "updatedAt">
  ): MarketingBrandGovernanceRecord {
    if (!Array.isArray(this.data.marketing_brand_governance)) {
      this.data.marketing_brand_governance = [];
    }
    const now = new Date().toISOString();
    const existing = this.data.marketing_brand_governance[0];
    if (existing) {
      Object.assign(existing, record, { updatedAt: now });
      this.persist();
      return existing;
    }
    const created: MarketingBrandGovernanceRecord = {
      id: "mkt_brand_gov_primary",
      ...record,
      createdAt: now,
      updatedAt: now,
    };
    this.data.marketing_brand_governance = [created];
    this.persist();
    return created;
  }

  public getMarketingTemplates(): MarketingTemplateRecord[] {
    return Array.isArray(this.data.marketing_templates)
      ? [...this.data.marketing_templates].sort((a, b) =>
          (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt)
        )
      : [];
  }

  public getMarketingTemplateById(id: string): MarketingTemplateRecord | undefined {
    return (this.data.marketing_templates || []).find((t) => t.id === id);
  }

  public createMarketingTemplate(
    input: Omit<MarketingTemplateRecord, "id" | "createdAt" | "updatedAt"> & { id?: string }
  ): MarketingTemplateRecord {
    if (!Array.isArray(this.data.marketing_templates)) this.data.marketing_templates = [];
    const now = new Date().toISOString();
    const record: MarketingTemplateRecord = {
      id: input.id || "mkt_tpl_" + crypto.randomUUID().replace(/-/g, "").slice(0, 10),
      ...input,
      createdAt: now,
      updatedAt: now,
    };
    this.data.marketing_templates.unshift(record);
    this.persist();
    return record;
  }

  public updateMarketingTemplate(
    id: string,
    updates: Partial<Omit<MarketingTemplateRecord, "id" | "createdAt">>
  ): MarketingTemplateRecord | undefined {
    const rec = (this.data.marketing_templates || []).find((t) => t.id === id);
    if (!rec) return undefined;
    Object.assign(rec, updates, { updatedAt: new Date().toISOString() });
    this.persist();
    return rec;
  }

  public deleteMarketingTemplate(id: string): boolean {
    if (!Array.isArray(this.data.marketing_templates)) return false;
    const before = this.data.marketing_templates.length;
    this.data.marketing_templates = this.data.marketing_templates.filter((t) => t.id !== id);
    if (this.data.marketing_templates.length === before) return false;
    this.persist();
    return true;
  }

  public seedMissingMarketingTemplates(templates: MarketingTemplateRecord[]): number {
    if (!Array.isArray(this.data.marketing_templates)) this.data.marketing_templates = [];
    const ids = new Set(this.data.marketing_templates.map((t) => t.id));
    let added = 0;
    for (const tpl of templates) {
      if (!ids.has(tpl.id)) {
        this.data.marketing_templates.push(tpl);
        added++;
      }
    }
    if (added > 0) this.persist();
    return added;
  }

  public getMarketingCarousels(): MarketingCarouselRecord[] {
    return Array.isArray(this.data.marketing_carousels)
      ? [...this.data.marketing_carousels].sort((a, b) =>
          (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt)
        )
      : [];
  }

  public getMarketingCarouselById(id: string): MarketingCarouselRecord | undefined {
    return (this.data.marketing_carousels || []).find((c) => c.id === id);
  }

  public createMarketingCarousel(
    input: Omit<MarketingCarouselRecord, "id" | "createdAt" | "updatedAt">
  ): MarketingCarouselRecord {
    if (!Array.isArray(this.data.marketing_carousels)) this.data.marketing_carousels = [];
    const now = new Date().toISOString();
    const record: MarketingCarouselRecord = {
      id: "mkt_car_" + crypto.randomUUID().replace(/-/g, "").slice(0, 10),
      ...input,
      createdAt: now,
      updatedAt: now,
    };
    this.data.marketing_carousels.unshift(record);
    this.persist();
    return record;
  }

  public updateMarketingCarousel(
    id: string,
    updates: Partial<Omit<MarketingCarouselRecord, "id" | "createdAt">>
  ): MarketingCarouselRecord | undefined {
    const rec = (this.data.marketing_carousels || []).find((c) => c.id === id);
    if (!rec) return undefined;
    Object.assign(rec, updates, { updatedAt: new Date().toISOString() });
    this.persist();
    return rec;
  }

  public deleteMarketingCarousel(id: string): boolean {
    if (!Array.isArray(this.data.marketing_carousels)) return false;
    const before = this.data.marketing_carousels.length;
    this.data.marketing_carousels = this.data.marketing_carousels.filter((c) => c.id !== id);
    if (this.data.marketing_carousels.length === before) return false;
    this.persist();
    return true;
  }

  public getMarketingMotionAssets(): MarketingMotionAssetRecord[] {
    return Array.isArray(this.data.marketing_motion_assets)
      ? [...this.data.marketing_motion_assets].sort((a, b) =>
          (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt)
        )
      : [];
  }

  public getMarketingMotionAssetById(id: string): MarketingMotionAssetRecord | undefined {
    return (this.data.marketing_motion_assets || []).find((m) => m.id === id);
  }

  public createMarketingMotionAsset(
    input: Omit<MarketingMotionAssetRecord, "id" | "createdAt" | "updatedAt">
  ): MarketingMotionAssetRecord {
    if (!Array.isArray(this.data.marketing_motion_assets)) this.data.marketing_motion_assets = [];
    const now = new Date().toISOString();
    const record: MarketingMotionAssetRecord = {
      id: "mkt_mot_" + crypto.randomUUID().replace(/-/g, "").slice(0, 10),
      ...input,
      createdAt: now,
      updatedAt: now,
    };
    this.data.marketing_motion_assets.unshift(record);
    this.persist();
    return record;
  }

  public updateMarketingMotionAsset(
    id: string,
    updates: Partial<Omit<MarketingMotionAssetRecord, "id" | "createdAt">>
  ): MarketingMotionAssetRecord | undefined {
    const rec = (this.data.marketing_motion_assets || []).find((m) => m.id === id);
    if (!rec) return undefined;
    Object.assign(rec, updates, { updatedAt: new Date().toISOString() });
    this.persist();
    return rec;
  }

  public deleteMarketingMotionAsset(id: string): boolean {
    if (!Array.isArray(this.data.marketing_motion_assets)) return false;
    const before = this.data.marketing_motion_assets.length;
    this.data.marketing_motion_assets = this.data.marketing_motion_assets.filter((m) => m.id !== id);
    if (this.data.marketing_motion_assets.length === before) return false;
    this.persist();
    return true;
  }

  public getMarketingPublishJobs(): MarketingPublishJobRecord[] {
    return Array.isArray(this.data.marketing_publish_jobs)
      ? [...this.data.marketing_publish_jobs].sort((a, b) =>
          (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt)
        )
      : [];
  }

  public getMarketingPublishJobById(id: string): MarketingPublishJobRecord | undefined {
    return (this.data.marketing_publish_jobs || []).find((j) => j.id === id);
  }

  public createMarketingPublishJob(
    input: Omit<MarketingPublishJobRecord, "id" | "createdAt" | "updatedAt">
  ): MarketingPublishJobRecord {
    if (!Array.isArray(this.data.marketing_publish_jobs)) this.data.marketing_publish_jobs = [];
    const now = new Date().toISOString();
    const record: MarketingPublishJobRecord = {
      id: "mkt_pub_" + crypto.randomUUID().replace(/-/g, "").slice(0, 10),
      ...input,
      createdAt: now,
      updatedAt: now,
    };
    this.data.marketing_publish_jobs.unshift(record);
    this.persist();
    return record;
  }

  public updateMarketingPublishJob(
    id: string,
    updates: Partial<Omit<MarketingPublishJobRecord, "id" | "createdAt">>
  ): MarketingPublishJobRecord | undefined {
    const rec = (this.data.marketing_publish_jobs || []).find((j) => j.id === id);
    if (!rec) return undefined;
    Object.assign(rec, updates, { updatedAt: new Date().toISOString() });
    this.persist();
    return rec;
  }

  public deleteMarketingPublishJob(id: string): boolean {
    if (!Array.isArray(this.data.marketing_publish_jobs)) return false;
    const before = this.data.marketing_publish_jobs.length;
    this.data.marketing_publish_jobs = this.data.marketing_publish_jobs.filter((j) => j.id !== id);
    if (this.data.marketing_publish_jobs.length === before) return false;
    this.persist();
    return true;
  }

  public getMarketingGeneratedMedia(): MarketingGeneratedMediaRecord[] {
    return Array.isArray(this.data.marketing_generated_media)
      ? [...this.data.marketing_generated_media].sort((a, b) =>
          (b.createdAt || "").localeCompare(a.createdAt || "")
        )
      : [];
  }

  public getMarketingGeneratedMediaById(id: string): MarketingGeneratedMediaRecord | undefined {
    return (this.data.marketing_generated_media || []).find((m) => m.id === id);
  }

  public createMarketingGeneratedMedia(
    input: Omit<MarketingGeneratedMediaRecord, "id" | "createdAt">
  ): MarketingGeneratedMediaRecord {
    if (!Array.isArray(this.data.marketing_generated_media)) this.data.marketing_generated_media = [];
    const record: MarketingGeneratedMediaRecord = {
      id: "mkt_med_" + crypto.randomUUID().replace(/-/g, "").slice(0, 10),
      ...input,
      createdAt: new Date().toISOString(),
    };
    this.data.marketing_generated_media.unshift(record);
    this.persist();
    return record;
  }

  public getArtistContentStudioItems(workspaceId: string): ArtistContentStudioSavedItem[] {
    if (!Array.isArray(this.data.artist_content_studio_items)) return [];
    return this.data.artist_content_studio_items
      .filter((i) => i.workspaceId === workspaceId && i.ownership === "content_studio")
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  public createArtistContentStudioItem(
    input: Omit<ArtistContentStudioSavedItem, "id" | "createdAt" | "updatedAt" | "ownership">
  ): ArtistContentStudioSavedItem {
    if (!Array.isArray(this.data.artist_content_studio_items)) {
      this.data.artist_content_studio_items = [];
    }
    const now = new Date().toISOString();
    const record: ArtistContentStudioSavedItem = {
      ...input,
      id: "acs_" + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4),
      ownership: "content_studio",
      createdAt: now,
      updatedAt: now,
    };
    this.data.artist_content_studio_items.unshift(record);
    this.persist();
    return record;
  }

  public deleteArtistContentStudioItem(workspaceId: string, id: string): boolean {
    if (!Array.isArray(this.data.artist_content_studio_items)) return false;
    const before = this.data.artist_content_studio_items.length;
    this.data.artist_content_studio_items = this.data.artist_content_studio_items.filter(
      (i) => !(i.id === id && i.workspaceId === workspaceId)
    );
    if (this.data.artist_content_studio_items.length === before) return false;
    this.persist();
    return true;
  }

  // ---- Artist Content Studio 2.0 (Phase 1 Foundation) ----
  // Strictly isolated to ownership: "content_studio" and workspaceId boundaries.

  public getArtistContentRequests(workspaceId?: string): ArtistContentRequestRecord[] {
    if (!Array.isArray(this.data.artist_content_requests)) return [];
    return this.data.artist_content_requests
      .filter((r) => r.ownership === "content_studio" && (!workspaceId || r.workspaceId === workspaceId))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  public getArtistContentRequestById(workspaceId: string, id: string): ArtistContentRequestRecord | undefined {
    if (!Array.isArray(this.data.artist_content_requests)) return undefined;
    return this.data.artist_content_requests.find(
      (r) => r.id === id && r.workspaceId === workspaceId && r.ownership === "content_studio"
    );
  }

  public createArtistContentRequest(
    input: Omit<ArtistContentRequestRecord, "id" | "ownership" | "createdAt" | "updatedAt">
  ): ArtistContentRequestRecord {
    if (!Array.isArray(this.data.artist_content_requests)) {
      this.data.artist_content_requests = [];
    }
    const now = new Date().toISOString();
    const record: ArtistContentRequestRecord = {
      ...input,
      id: "creq_" + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4),
      ownership: "content_studio",
      createdAt: now,
      updatedAt: now,
    };
    this.data.artist_content_requests.unshift(record);
    this.persist();
    return record;
  }

  public updateArtistContentRequest(
    workspaceId: string,
    id: string,
    patch: Partial<Omit<ArtistContentRequestRecord, "id" | "workspaceId" | "ownership" | "createdAt">>
  ): ArtistContentRequestRecord | null {
    if (!Array.isArray(this.data.artist_content_requests)) return null;
    const idx = this.data.artist_content_requests.findIndex(
      (r) => r.id === id && r.workspaceId === workspaceId && r.ownership === "content_studio"
    );
    if (idx === -1) return null;
    const current = this.data.artist_content_requests[idx];
    const updated: ArtistContentRequestRecord = {
      ...current,
      ...patch,
      id: current.id,
      workspaceId: current.workspaceId,
      ownership: "content_studio",
      createdAt: current.createdAt,
      updatedAt: new Date().toISOString(),
    };
    this.data.artist_content_requests[idx] = updated;
    this.persist();
    return updated;
  }

  // ---- Product Intelligence CRUD (internal admin-only) ----
  public getProductResearchRecords(): ProductResearchRecord[] {
    if (!Array.isArray(this.data.product_research_records)) return [];
    return [...this.data.product_research_records].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  public getProductResearchRecordById(id: string): ProductResearchRecord | undefined {
    if (!Array.isArray(this.data.product_research_records)) return undefined;
    return this.data.product_research_records.find((r) => r.id === id);
  }

  public createProductResearchRecord(
    input: Omit<ProductResearchRecord, "id" | "createdAt" | "updatedAt">
  ): ProductResearchRecord {
    if (!Array.isArray(this.data.product_research_records)) this.data.product_research_records = [];
    const now = new Date().toISOString();
    const record: ProductResearchRecord = {
      ...input,
      id: "pr_" + crypto.randomUUID().substring(0, 10),
      createdAt: now,
      updatedAt: now,
    };
    this.data.product_research_records.unshift(record);
    this.persist();
    return record;
  }

  public updateProductResearchRecord(
    id: string,
    patch: Partial<Omit<ProductResearchRecord, "id" | "createdAt">>
  ): ProductResearchRecord | null {
    if (!Array.isArray(this.data.product_research_records)) return null;
    const idx = this.data.product_research_records.findIndex((r) => r.id === id);
    if (idx === -1) return null;
    const current = this.data.product_research_records[idx];
    const updated: ProductResearchRecord = {
      ...current,
      ...patch,
      id: current.id,
      createdAt: current.createdAt,
      updatedAt: new Date().toISOString(),
    };
    this.data.product_research_records[idx] = updated;
    this.persist();
    return updated;
  }

  public getProductOpportunities(): ProductOpportunityRecord[] {
    if (!Array.isArray(this.data.product_opportunities)) return [];
    return [...this.data.product_opportunities].sort((a, b) => b.weightedScore - a.weightedScore);
  }

  public getProductOpportunityById(id: string): ProductOpportunityRecord | undefined {
    if (!Array.isArray(this.data.product_opportunities)) return undefined;
    return this.data.product_opportunities.find((o) => o.id === id);
  }

  public createProductOpportunity(
    input: Omit<ProductOpportunityRecord, "id" | "createdAt" | "updatedAt">
  ): ProductOpportunityRecord {
    if (!Array.isArray(this.data.product_opportunities)) this.data.product_opportunities = [];
    const now = new Date().toISOString();
    const record: ProductOpportunityRecord = {
      ...input,
      id: "po_" + crypto.randomUUID().substring(0, 10),
      createdAt: now,
      updatedAt: now,
    };
    this.data.product_opportunities.unshift(record);
    this.persist();
    return record;
  }

  public updateProductOpportunity(
    id: string,
    patch: Partial<Omit<ProductOpportunityRecord, "id" | "createdAt">>
  ): ProductOpportunityRecord | null {
    if (!Array.isArray(this.data.product_opportunities)) return null;
    const idx = this.data.product_opportunities.findIndex((o) => o.id === id);
    if (idx === -1) return null;
    const current = this.data.product_opportunities[idx];
    const updated: ProductOpportunityRecord = {
      ...current,
      ...patch,
      id: current.id,
      createdAt: current.createdAt,
      updatedAt: new Date().toISOString(),
    };
    this.data.product_opportunities[idx] = updated;
    this.persist();
    return updated;
  }

  public getProductRoadmapItems(): ProductRoadmapItemRecord[] {
    if (!Array.isArray(this.data.product_roadmap_items)) return [];
    return [...this.data.product_roadmap_items].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  public getProductRoadmapItemById(id: string): ProductRoadmapItemRecord | undefined {
    if (!Array.isArray(this.data.product_roadmap_items)) return undefined;
    return this.data.product_roadmap_items.find((r) => r.id === id);
  }

  public createProductRoadmapItem(
    input: Omit<ProductRoadmapItemRecord, "id" | "createdAt" | "updatedAt">
  ): ProductRoadmapItemRecord {
    if (!Array.isArray(this.data.product_roadmap_items)) this.data.product_roadmap_items = [];
    const now = new Date().toISOString();
    const record: ProductRoadmapItemRecord = {
      ...input,
      id: "prm_" + crypto.randomUUID().substring(0, 10),
      createdAt: now,
      updatedAt: now,
    };
    this.data.product_roadmap_items.unshift(record);
    this.persist();
    return record;
  }

  public updateProductRoadmapItem(
    id: string,
    patch: Partial<Omit<ProductRoadmapItemRecord, "id" | "createdAt">>
  ): ProductRoadmapItemRecord | null {
    if (!Array.isArray(this.data.product_roadmap_items)) return null;
    const idx = this.data.product_roadmap_items.findIndex((r) => r.id === id);
    if (idx === -1) return null;
    const current = this.data.product_roadmap_items[idx];
    const updated: ProductRoadmapItemRecord = {
      ...current,
      ...patch,
      id: current.id,
      createdAt: current.createdAt,
      updatedAt: new Date().toISOString(),
    };
    this.data.product_roadmap_items[idx] = updated;
    this.persist();
    return updated;
  }

  // ---- Character & Visual Intelligence CRUD ----
  public getCharacterProfiles(workspaceId?: string): CharacterProfileRecord[] {
    if (!Array.isArray(this.data.character_profiles)) return [];
    return this.data.character_profiles
      .filter((c) => !workspaceId || c.workspaceId === workspaceId)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  public getCharacterProfileById(workspaceId: string | undefined, id: string): CharacterProfileRecord | undefined {
    if (!Array.isArray(this.data.character_profiles)) return undefined;
    return this.data.character_profiles.find(
      (c) => c.id === id && (!workspaceId || c.workspaceId === workspaceId)
    );
  }

  public createCharacterProfile(
    input: Omit<CharacterProfileRecord, "id" | "createdAt" | "updatedAt">
  ): CharacterProfileRecord {
    if (!Array.isArray(this.data.character_profiles)) this.data.character_profiles = [];
    const now = new Date().toISOString();
    const record: CharacterProfileRecord = {
      ...input,
      id: "char_" + crypto.randomUUID().substring(0, 10),
      createdAt: now,
      updatedAt: now,
    };
    this.data.character_profiles.unshift(record);
    this.persist();
    return record;
  }

  public updateCharacterProfile(
    workspaceId: string,
    id: string,
    patch: Partial<Omit<CharacterProfileRecord, "id" | "workspaceId" | "createdAt">>
  ): CharacterProfileRecord | null {
    if (!Array.isArray(this.data.character_profiles)) return null;
    const idx = this.data.character_profiles.findIndex(
      (c) => c.id === id && c.workspaceId === workspaceId
    );
    if (idx === -1) return null;
    const current = this.data.character_profiles[idx];
    const updated: CharacterProfileRecord = {
      ...current,
      ...patch,
      id: current.id,
      workspaceId: current.workspaceId,
      createdAt: current.createdAt,
      updatedAt: new Date().toISOString(),
    };
    this.data.character_profiles[idx] = updated;
    this.persist();
    return updated;
  }

  public getCharacterVersions(characterId?: string, workspaceId?: string): CharacterVersionRecord[] {
    if (!Array.isArray(this.data.character_versions)) return [];
    return this.data.character_versions
      .filter(
        (v) =>
          (!characterId || v.characterId === characterId) &&
          (!workspaceId || v.workspaceId === workspaceId)
      )
      .sort((a, b) => b.versionNumber - a.versionNumber || b.createdAt.localeCompare(a.createdAt));
  }

  public getCharacterVersionById(workspaceId: string | undefined, versionId: string): CharacterVersionRecord | undefined {
    if (!Array.isArray(this.data.character_versions)) return undefined;
    return this.data.character_versions.find(
      (v) => v.id === versionId && (!workspaceId || v.workspaceId === workspaceId)
    );
  }

  public createCharacterVersion(
    input: Omit<CharacterVersionRecord, "id" | "createdAt" | "updatedAt">
  ): CharacterVersionRecord {
    if (!Array.isArray(this.data.character_versions)) this.data.character_versions = [];
    const now = new Date().toISOString();
    const record: CharacterVersionRecord = {
      ...input,
      id: "charv_" + crypto.randomUUID().substring(0, 10),
      createdAt: now,
      updatedAt: now,
    };
    this.data.character_versions.unshift(record);
    this.persist();
    return record;
  }

  public updateCharacterVersion(
    workspaceId: string,
    versionId: string,
    patch: Partial<Omit<CharacterVersionRecord, "id" | "workspaceId" | "characterId" | "createdAt">>
  ): CharacterVersionRecord | null {
    if (!Array.isArray(this.data.character_versions)) return null;
    const idx = this.data.character_versions.findIndex(
      (v) => v.id === versionId && v.workspaceId === workspaceId
    );
    if (idx === -1) return null;
    const current = this.data.character_versions[idx];
    const updated: CharacterVersionRecord = {
      ...current,
      ...patch,
      id: current.id,
      workspaceId: current.workspaceId,
      characterId: current.characterId,
      createdAt: current.createdAt,
      updatedAt: new Date().toISOString(),
    };
    this.data.character_versions[idx] = updated;
    this.persist();
    return updated;
  }

  public getArtistContentPlans(workspaceId?: string): ArtistContentPlanRecord[] {
    if (!Array.isArray(this.data.artist_content_plans)) return [];
    return this.data.artist_content_plans
      .filter((p) => p.ownership === "content_studio" && (!workspaceId || p.workspaceId === workspaceId))
      .sort((a, b) => b.weekStartDate.localeCompare(a.weekStartDate));
  }

  public createArtistContentPlan(
    input: Omit<ArtistContentPlanRecord, "id" | "ownership" | "createdAt" | "updatedAt">
  ): ArtistContentPlanRecord {
    if (!Array.isArray(this.data.artist_content_plans)) {
      this.data.artist_content_plans = [];
    }
    const now = new Date().toISOString();
    const record: ArtistContentPlanRecord = {
      ...input,
      id: "cplan_" + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4),
      ownership: "content_studio",
      createdAt: now,
      updatedAt: now,
    };
    this.data.artist_content_plans.unshift(record);
    this.persist();
    return record;
  }

  public getArtistContentPlanById(workspaceId: string, id: string): ArtistContentPlanRecord | undefined {
    if (!Array.isArray(this.data.artist_content_plans)) return undefined;
    return this.data.artist_content_plans.find(
      (p) => p.id === id && p.workspaceId === workspaceId && p.ownership === "content_studio"
    );
  }

  public updateArtistContentPlan(
    workspaceId: string,
    id: string,
    patch: Partial<Omit<ArtistContentPlanRecord, "id" | "workspaceId" | "ownership" | "createdAt">>
  ): ArtistContentPlanRecord | null {
    if (!Array.isArray(this.data.artist_content_plans)) return null;
    const idx = this.data.artist_content_plans.findIndex(
      (p) => p.id === id && p.workspaceId === workspaceId && p.ownership === "content_studio"
    );
    if (idx === -1) return null;
    const current = this.data.artist_content_plans[idx];
    const updated: ArtistContentPlanRecord = {
      ...current,
      ...patch,
      id: current.id,
      workspaceId: current.workspaceId,
      ownership: "content_studio",
      createdAt: current.createdAt,
      updatedAt: new Date().toISOString(),
    };
    this.data.artist_content_plans[idx] = updated;
    this.persist();
    return updated;
  }

  public getArtistContentItems(workspaceId?: string): ArtistContentItemRecord[] {
    if (!Array.isArray(this.data.artist_content_items)) return [];
    return this.data.artist_content_items
      .filter((i) => i.ownership === "content_studio" && (!workspaceId || i.workspaceId === workspaceId))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  public getArtistContentItemById(workspaceId: string, id: string): ArtistContentItemRecord | undefined {
    if (!Array.isArray(this.data.artist_content_items)) return undefined;
    return this.data.artist_content_items.find(
      (i) => i.id === id && i.workspaceId === workspaceId && i.ownership === "content_studio"
    );
  }

  public createArtistContentItem(
    input: Omit<ArtistContentItemRecord, "id" | "ownership" | "createdAt" | "updatedAt">
  ): ArtistContentItemRecord {
    if (!Array.isArray(this.data.artist_content_items)) {
      this.data.artist_content_items = [];
    }
    const now = new Date().toISOString();
    const record: ArtistContentItemRecord = {
      ...input,
      id: "citem_" + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4),
      ownership: "content_studio",
      createdAt: now,
      updatedAt: now,
    };
    this.data.artist_content_items.unshift(record);
    this.persist();
    return record;
  }

  public updateArtistContentItem(
    workspaceId: string,
    id: string,
    patch: Partial<Omit<ArtistContentItemRecord, "id" | "workspaceId" | "ownership" | "createdAt">>
  ): ArtistContentItemRecord | null {
    if (!Array.isArray(this.data.artist_content_items)) return null;
    const idx = this.data.artist_content_items.findIndex(
      (i) => i.id === id && i.workspaceId === workspaceId && i.ownership === "content_studio"
    );
    if (idx === -1) return null;
    const current = this.data.artist_content_items[idx];
    const updated: ArtistContentItemRecord = {
      ...current,
      ...patch,
      id: current.id,
      workspaceId: current.workspaceId,
      ownership: "content_studio",
      createdAt: current.createdAt,
      updatedAt: new Date().toISOString(),
    };
    this.data.artist_content_items[idx] = updated;
    this.persist();
    return updated;
  }

  public getArtistContentAssets(workspaceId: string, contentItemId?: string): ArtistContentAssetRecord[] {
    if (!Array.isArray(this.data.artist_content_assets)) return [];
    return this.data.artist_content_assets
      .filter(
        (a) =>
          a.workspaceId === workspaceId &&
          a.ownership === "content_studio" &&
          (!contentItemId || a.contentItemId === contentItemId)
      )
      .sort((a, b) => b.version - a.version || b.createdAt.localeCompare(a.createdAt));
  }

  public getArtistContentAssetById(workspaceId: string, id: string): ArtistContentAssetRecord | undefined {
    if (!Array.isArray(this.data.artist_content_assets)) return undefined;
    return this.data.artist_content_assets.find(
      (a) => a.id === id && a.workspaceId === workspaceId && a.ownership === "content_studio"
    );
  }

  public createArtistContentAsset(
    input: Omit<ArtistContentAssetRecord, "id" | "ownership" | "createdAt">
  ): ArtistContentAssetRecord {
    if (!Array.isArray(this.data.artist_content_assets)) {
      this.data.artist_content_assets = [];
    }
    const record: ArtistContentAssetRecord = {
      ...input,
      id: "casset_" + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4),
      ownership: "content_studio",
      createdAt: new Date().toISOString(),
    };
    this.data.artist_content_assets.unshift(record);
    this.persist();
    return record;
  }

  public updateArtistContentAsset(
    workspaceId: string,
    id: string,
    patch: Partial<Omit<ArtistContentAssetRecord, "id" | "workspaceId" | "ownership" | "createdAt">>
  ): ArtistContentAssetRecord | null {
    if (!Array.isArray(this.data.artist_content_assets)) return null;
    const idx = this.data.artist_content_assets.findIndex(
      (a) => a.id === id && a.workspaceId === workspaceId && a.ownership === "content_studio"
    );
    if (idx === -1) return null;
    const current = this.data.artist_content_assets[idx];
    const updated: ArtistContentAssetRecord = {
      ...current,
      ...patch,
      id: current.id,
      workspaceId: current.workspaceId,
      ownership: "content_studio",
      createdAt: current.createdAt,
    };
    this.data.artist_content_assets[idx] = updated;
    this.persist();
    return updated;
  }

  public getArtistContentRevisions(workspaceId?: string, contentItemId?: string): ArtistContentRevisionRecord[] {
    if (!Array.isArray(this.data.artist_content_revisions)) return [];
    return this.data.artist_content_revisions
      .filter(
        (r) =>
          (!workspaceId || r.workspaceId === workspaceId) &&
          r.ownership === "content_studio" &&
          (!contentItemId || r.contentItemId === contentItemId)
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  public createArtistContentRevision(
    input: Omit<ArtistContentRevisionRecord, "id" | "ownership" | "createdAt" | "updatedAt">
  ): ArtistContentRevisionRecord {
    if (!Array.isArray(this.data.artist_content_revisions)) {
      this.data.artist_content_revisions = [];
    }
    const now = new Date().toISOString();
    const record: ArtistContentRevisionRecord = {
      ...input,
      id: "crev_" + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4),
      ownership: "content_studio",
      createdAt: now,
      updatedAt: now,
    };
    this.data.artist_content_revisions.unshift(record);
    this.persist();
    return record;
  }

  public updateArtistContentRevision(
    workspaceId: string,
    id: string,
    patch: Partial<Omit<ArtistContentRevisionRecord, "id" | "workspaceId" | "ownership" | "createdAt">>
  ): ArtistContentRevisionRecord | null {
    if (!Array.isArray(this.data.artist_content_revisions)) return null;
    const idx = this.data.artist_content_revisions.findIndex(
      (r) => r.id === id && r.workspaceId === workspaceId && r.ownership === "content_studio"
    );
    if (idx === -1) return null;
    const current = this.data.artist_content_revisions[idx];
    const updated: ArtistContentRevisionRecord = {
      ...current,
      ...patch,
      id: current.id,
      workspaceId: current.workspaceId,
      ownership: "content_studio",
      createdAt: current.createdAt,
      updatedAt: new Date().toISOString(),
    };
    this.data.artist_content_revisions[idx] = updated;
    this.persist();
    return updated;
  }

  public getArtistContentApprovals(workspaceId?: string, contentItemId?: string): ArtistContentApprovalRecord[] {
    if (!Array.isArray(this.data.artist_content_approvals)) return [];
    return this.data.artist_content_approvals
      .filter(
        (a) =>
          (!workspaceId || a.workspaceId === workspaceId) &&
          a.ownership === "content_studio" &&
          (!contentItemId || a.contentItemId === contentItemId)
      )
      .sort((a, b) => b.decidedAt.localeCompare(a.decidedAt));
  }

  public createArtistContentApproval(
    input: Omit<ArtistContentApprovalRecord, "id" | "ownership">
  ): ArtistContentApprovalRecord {
    if (!Array.isArray(this.data.artist_content_approvals)) {
      this.data.artist_content_approvals = [];
    }
    const record: ArtistContentApprovalRecord = {
      ...input,
      id: "cappr_" + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4),
      ownership: "content_studio",
    };
    this.data.artist_content_approvals.unshift(record);
    this.persist();
    return record;
  }

  public getArtistContentPublications(workspaceId?: string, contentItemId?: string): ArtistContentPublicationRecord[] {
    if (!Array.isArray(this.data.artist_content_publications)) return [];
    return this.data.artist_content_publications
      .filter(
        (p) =>
          (!workspaceId || p.workspaceId === workspaceId) &&
          p.ownership === "content_studio" &&
          (!contentItemId || p.contentItemId === contentItemId)
      )
      .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  }

  public createArtistContentPublication(
    input: Omit<ArtistContentPublicationRecord, "id" | "ownership" | "createdAt">
  ): ArtistContentPublicationRecord {
    if (!Array.isArray(this.data.artist_content_publications)) {
      this.data.artist_content_publications = [];
    }
    const record: ArtistContentPublicationRecord = {
      ...input,
      id: "cpub_" + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4),
      ownership: "content_studio",
      createdAt: new Date().toISOString(),
    };
    this.data.artist_content_publications.unshift(record);
    this.persist();
    return record;
  }

  public getArtistContentGenerationUsage(workspaceId?: string): ArtistContentGenerationUsageRecord[] {
    if (!Array.isArray(this.data.artist_content_generation_usage)) return [];
    return this.data.artist_content_generation_usage
      .filter((u) => u.ownership === "content_studio" && (!workspaceId || u.workspaceId === workspaceId))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  public createArtistContentGenerationUsage(
    input: Omit<ArtistContentGenerationUsageRecord, "id" | "ownership" | "createdAt">
  ): ArtistContentGenerationUsageRecord {
    if (!Array.isArray(this.data.artist_content_generation_usage)) {
      this.data.artist_content_generation_usage = [];
    }
    const record: ArtistContentGenerationUsageRecord = {
      ...input,
      id: "cuse_" + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4),
      ownership: "content_studio",
      createdAt: new Date().toISOString(),
    };
    this.data.artist_content_generation_usage.unshift(record);
    this.persist();
    return record;
  }

  public getModerationReports(status?: ModerationReportRecord["status"]): ModerationReportRecord[] {
    return (this.data.moderation_reports || [])
      .filter((r) => (!status ? true : r.status === status))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  public createModerationReport(
    input: Omit<ModerationReportRecord, "id" | "status" | "createdAt">
  ): ModerationReportRecord {
    if (!Array.isArray(this.data.moderation_reports)) {
      this.data.moderation_reports = [];
    }
    const record: ModerationReportRecord = {
      id: "rep_" + crypto.randomUUID().substring(0, 10),
      ...input,
      status: "open",
      createdAt: new Date().toISOString(),
    };
    this.data.moderation_reports.unshift(record);
    this.persist();
    return record;
  }

  public resolveModerationReport(
    reportId: string,
    resolution: { status: ModerationReportRecord["status"]; resolutionNote?: string; resolvedBy: string }
  ): ModerationReportRecord | undefined {
    const rep = (this.data.moderation_reports || []).find((r) => r.id === reportId);
    if (!rep) return undefined;
    rep.status = resolution.status;
    rep.resolutionNote = resolution.resolutionNote;
    rep.resolvedBy = resolution.resolvedBy;
    rep.resolvedAt = new Date().toISOString();
    this.persist();
    return rep;
  }

  // =========================================================================
  // PHASE 3: ARTIST COLLABORATION REQUESTS WORKFLOW
  // =========================================================================

  public getCollaborationRequests(workspaceId?: string): CollaborationRequestRecord[] {
    if (!Array.isArray(this.data.collaboration_requests)) {
      this.data.collaboration_requests = [];
    }
    return this.data.collaboration_requests
      .filter((r) =>
        !workspaceId
          ? true
          : r.senderWorkspaceId === workspaceId || r.recipientWorkspaceId === workspaceId
      )
      .sort((a, b) => (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt));
  }

  public getCollaborationRequestById(id: string): CollaborationRequestRecord | undefined {
    return (this.data.collaboration_requests || []).find((r) => r.id === id);
  }

  public createCollaborationRequest(
    input: Omit<CollaborationRequestRecord, "id" | "status" | "createdAt" | "updatedAt">
  ): CollaborationRequestRecord {
    if (!Array.isArray(this.data.collaboration_requests)) {
      this.data.collaboration_requests = [];
    }
    const now = new Date().toISOString();
    const record: CollaborationRequestRecord = {
      id: "collab_" + crypto.randomUUID().replace(/-/g, "").slice(0, 10),
      ...input,
      status: "pending",
      createdAt: now,
      updatedAt: now,
    };
    this.data.collaboration_requests.unshift(record);
    this.persist();
    return record;
  }

  public respondCollaborationRequest(
    id: string,
    patch: {
      status: CollaborationRequestRecord["status"];
      responseNote?: string;
      respondedBy?: string;
      recipientSharedContact?: string;
    }
  ): CollaborationRequestRecord | undefined {
    if (!Array.isArray(this.data.collaboration_requests)) return undefined;
    const req = this.data.collaboration_requests.find((r) => r.id === id);
    if (!req) return undefined;
    const now = new Date().toISOString();
    req.status = patch.status;
    if (patch.responseNote !== undefined) req.responseNote = patch.responseNote;
    if (patch.recipientSharedContact !== undefined) {
      req.recipientSharedContact = patch.recipientSharedContact;
    }
    req.respondedBy = patch.respondedBy;
    req.respondedAt = now;
    req.updatedAt = now;
    this.persist();
    return req;
  }

  public getPlatformActivityLogs(filter?: { workspaceId?: string; limit?: number }) {
    let logs = this.data.activity_logs || [];

    if (filter?.workspaceId && filter.workspaceId !== "all") {
      logs = logs.filter((l) => l.workspaceId === filter.workspaceId);
    }

    const limit = filter?.limit || 100;
    return logs.slice(0, limit);
  }

  public getSupportTickets(filter?: { status?: string; priority?: string; category?: string }) {
    let tickets = this.data.support_tickets || [];

    if (filter?.status && filter.status !== "all") {
      tickets = tickets.filter((t) => t.status === filter.status);
    }
    if (filter?.priority && filter.priority !== "all") {
      tickets = tickets.filter((t) => t.priority === filter.priority);
    }
    if (filter?.category && filter.category !== "all") {
      tickets = tickets.filter((t) => t.category === filter.category);
    }

    return tickets;
  }

  public getSupportTicketById(id: string): SupportTicketRecord | undefined {
    return (this.data.support_tickets || []).find((t) => t.id === id);
  }

  public updateSupportTicket(
    id: string,
    updates: Partial<SupportTicketRecord>
  ): SupportTicketRecord | undefined {
    const ticket = this.getSupportTicketById(id);
    if (!ticket) return undefined;

    Object.assign(ticket, updates);
    if (updates.status === "resolved" && !ticket.resolvedAt) {
      ticket.resolvedAt = new Date().toISOString();
    }

    this.persist();
    emitAdminNotificationChange();
    return ticket;
  }

  public createSupportTicket(
    ticketData: Omit<SupportTicketRecord, "id" | "ticketNumber" | "createdAt">
  ): SupportTicketRecord {
    if (!this.data.support_tickets) {
      this.data.support_tickets = [];
    }

    const ticketNumber = `TICK-${Math.floor(1000 + Math.random() * 9000)}`;
    const newTicket: SupportTicketRecord = {
      id: "tkt_" + crypto.randomUUID().substring(0, 8),
      ticketNumber,
      ...ticketData,
      createdAt: new Date().toISOString(),
    };

    this.data.support_tickets.unshift(newTicket);
    this.persist();
    emitAdminNotificationChange();
    return newTicket;
  }

  public getFeatureFlags(): FeatureFlagRecord[] {
    return this.data.feature_flags || [];
  }

  public getFeatureFlagByKey(key: string): FeatureFlagRecord | undefined {
    return (this.data.feature_flags || []).find((f) => f.key === key);
  }

  public updateFeatureFlag(
    idOrKey: string,
    updates: Partial<FeatureFlagRecord>
  ): FeatureFlagRecord | undefined {
    const flag = (this.data.feature_flags || []).find(
      (f) => f.id === idOrKey || f.key === idOrKey
    );
    if (!flag) return undefined;

    Object.assign(flag, updates);
    flag.updatedAt = new Date().toISOString();
    this.persist();
    return flag;
  }

  public getPlatformSettings(): PlatformSettingsRecord {
    const existing = this.data.platform_settings;
    if (existing) {
      // Fill configurable defaults when a legacy settings record lacks them
      // (stale JSON files / pre-Phase-3 rows). Writes persist them.
      if (!existing.planConfigs) existing.planConfigs = DEFAULT_PRODUCTION_PLAN_CONFIGS;
      if (!existing.productionConfig) existing.productionConfig = DEFAULT_PRODUCTION_CONFIG;
      return existing;
    }
    return {
      id: "global_settings",
      maintenanceMode: false,
      maintenanceMessage: "Keedohub is currently undergoing scheduled upgrades.",
      allowNewSignups: true,
      systemNoticeBanner: { enabled: false, type: "info", text: "" },
      maxUploadSizeMb: 150,
      aiRateLimitPerMin: 60,
      auditRetentionDays: 90,
      updatedAt: new Date().toISOString(),
      planConfigs: DEFAULT_PRODUCTION_PLAN_CONFIGS,
      productionConfig: DEFAULT_PRODUCTION_CONFIG,
    };
  }

  public updatePlatformSettings(
    updates: Partial<PlatformSettingsRecord>
  ): PlatformSettingsRecord {
    if (!this.data.platform_settings) {
      this.data.platform_settings = {
        id: "global_settings",
        maintenanceMode: false,
        maintenanceMessage: "Keedohub is currently undergoing scheduled upgrades.",
        allowNewSignups: true,
        systemNoticeBanner: { enabled: false, type: "info", text: "" },
        maxUploadSizeMb: 150,
        aiRateLimitPerMin: 60,
        auditRetentionDays: 90,
        updatedAt: new Date().toISOString(),
      };
    }

    Object.assign(this.data.platform_settings, updates);
    this.data.platform_settings.updatedAt = new Date().toISOString();
    this.persist();
    return this.data.platform_settings;
  }

  public updatePlatformSettingsKey<T = any>(
    key: string,
    mutator: (current: T | undefined) => T
  ): T {
    const ps = this.getPlatformSettings() as Record<string, any>;
    const current = ps[key] as T | undefined;
    const nextVal = mutator(current);
    this.updatePlatformSettings({ [key]: nextVal } as Partial<PlatformSettingsRecord>);
    return nextVal;
  }

  public getContentStudioAiConfig(): ContentStudioAiGovernanceConfig {
    const ps = this.getPlatformSettings();
    const saved = ps.contentStudioAiConfig;
    const rawLimit = Number(saved?.dailyRunLimitPerWorkspace);
    const rawCap = Number(saved?.dailyCostCapUsd);
    return {
      aiEnabled: saved?.aiEnabled !== false,
      textGenerationEnabled: saved?.textGenerationEnabled !== false,
      imageGenerationEnabled: saved?.imageGenerationEnabled !== false,
      dailyRunLimitPerWorkspace:
        Number.isFinite(rawLimit) && rawLimit >= 1 ? Math.min(500, Math.floor(rawLimit)) : 30,
      dailyCostCapUsd:
        Number.isFinite(rawCap) && rawCap >= 0 ? Math.min(500, Number(rawCap.toFixed(2))) : 2.5,
      ...(saved?.allowedImageModel ? { allowedImageModel: String(saved.allowedImageModel).slice(0, 120) } : {}),
      ...(saved?.updatedAt ? { updatedAt: saved.updatedAt } : {}),
      ...(saved?.updatedBy ? { updatedBy: saved.updatedBy } : {}),
    };
  }

  public updateContentStudioAiConfig(
    updates: Partial<ContentStudioAiGovernanceConfig>,
    updatedBy?: string
  ): ContentStudioAiGovernanceConfig {
    const current = this.getContentStudioAiConfig();
    const next: ContentStudioAiGovernanceConfig = {
      aiEnabled: updates.aiEnabled !== undefined ? Boolean(updates.aiEnabled) : current.aiEnabled,
      textGenerationEnabled:
        updates.textGenerationEnabled !== undefined
          ? Boolean(updates.textGenerationEnabled)
          : current.textGenerationEnabled,
      imageGenerationEnabled:
        updates.imageGenerationEnabled !== undefined
          ? Boolean(updates.imageGenerationEnabled)
          : current.imageGenerationEnabled,
      dailyRunLimitPerWorkspace:
        updates.dailyRunLimitPerWorkspace !== undefined && Number.isFinite(Number(updates.dailyRunLimitPerWorkspace))
          ? Math.max(0, Math.min(500, Math.floor(Number(updates.dailyRunLimitPerWorkspace))))
          : current.dailyRunLimitPerWorkspace,
      dailyCostCapUsd:
        updates.dailyCostCapUsd !== undefined && Number.isFinite(Number(updates.dailyCostCapUsd))
          ? Math.max(0, Math.min(500, Number(Number(updates.dailyCostCapUsd).toFixed(2))))
          : current.dailyCostCapUsd,
      ...(updates.allowedImageModel !== undefined
        ? updates.allowedImageModel
          ? { allowedImageModel: String(updates.allowedImageModel).trim().slice(0, 120) }
          : {}
        : current.allowedImageModel
        ? { allowedImageModel: current.allowedImageModel }
        : {}),
      updatedAt: new Date().toISOString(),
      ...(updatedBy ? { updatedBy } : current.updatedBy ? { updatedBy: current.updatedBy } : {}),
    };
    this.updatePlatformSettings({ contentStudioAiConfig: next, updatedBy });
    return next;
  }

  public runWorkspaceDiagnostic(workspaceId: string): any {
    const ws = (this.data.workspaces || []).find((w) => w.id === workspaceId);
    if (!ws) return null;

    const members = (this.data.workspace_members || []).filter((m) => m.workspaceId === workspaceId);
    const projects = (this.data.projects || []).filter((p) => p.workspaceId === workspaceId);
    const releases = (this.data.releases || []).filter((r) => r.workspaceId === workspaceId);
    const campaigns = (this.data.campaigns || []).filter((c) => c.workspaceId === workspaceId);
    const contentItems = (this.data.content_items || []).filter((ci) => ci.workspaceId === workspaceId);
    const assets = (this.data.assets || []).filter((a) => a.workspaceId === workspaceId);
    const deliverables = (this.data.studio_deliverables || []).filter((d) => d.workspaceId === workspaceId);
    const approvals = (this.data.approval_requests || []).filter((ar) => ar.workspaceId === workspaceId);
    const memories = (this.data.creative_memories || []).filter((m) => m.workspaceId === workspaceId);

    // Compute checks
    const checks: {
      id: string;
      title: string;
      status: "pass" | "warning" | "fail";
      details: string;
      itemCount?: number;
    }[] = [];

    // Check 1: Owner existence
    const owner = (this.data.users || []).find((u) => u.id === ws.ownerId);
    checks.push({
      id: "check_owner",
      title: "Workspace Owner Integrity",
      status: owner ? (owner.status === "suspended" ? "warning" : "pass") : "fail",
      details: owner
        ? `Owner ${owner.fullName} (${owner.email}) is ${owner.status || "active"}.`
        : "Workspace owner account is missing from the database.",
    });

    // Check 2: Active Members
    checks.push({
      id: "check_members",
      title: "Member Roster & Roles",
      status: members.length > 0 ? "pass" : "warning",
      details: `${members.length} team member(s) registered with active permissions.`,
      itemCount: members.length,
    });

    // Check 3: Asset Storage References
    const brokenAssets = assets.filter((a) => !a.url || a.url.length < 5);
    checks.push({
      id: "check_assets",
      title: "Asset Storage & URLs",
      status: brokenAssets.length === 0 ? "pass" : "warning",
      details:
        brokenAssets.length === 0
          ? `All ${assets.length} workspace assets have valid URL pointers.`
          : `${brokenAssets.length} asset(s) have missing or broken storage URLs.`,
      itemCount: assets.length,
    });

    // Check 4: Studio Deliverables & Approval Links
    const pendingApprovals = approvals.filter((a) => a.status === "pending" || a.status === "in_review");
    checks.push({
      id: "check_approvals",
      title: "Approvals & Review Pipeline",
      status: pendingApprovals.length > 5 ? "warning" : "pass",
      details: `${pendingApprovals.length} approval request(s) awaiting reviewer decisions.`,
      itemCount: pendingApprovals.length,
    });

    // Check 5: Creative Memory Index
    checks.push({
      id: "check_memory",
      title: "Creative Memory Index",
      status: memories.length > 0 ? "pass" : "pass",
      details: `${memories.length} semantic memory cluster(s) indexed for AI reasoning.`,
      itemCount: memories.length,
    });

    // Compute approximate storage used
    let totalBytes = 0;
    assets.forEach((a) => {
      totalBytes += a.size || 2500000;
    });

    const recommendations: string[] = [];
    if (pendingApprovals.length > 0) {
      recommendations.push(`Follow up on ${pendingApprovals.length} pending approval request(s) to unblock active production pipelines.`);
    }
    if (assets.length === 0) {
      recommendations.push("Upload master visual brand assets and cover art to enable instant studio generation.");
    }
    if (releases.length > 0 && campaigns.length === 0) {
      recommendations.push("Create a promotional launch campaign for active releases.");
    }

    const overallHealth: "healthy" | "warning" | "critical" = checks.some((c) => c.status === "fail")
      ? "critical"
      : checks.some((c) => c.status === "warning")
      ? "warning"
      : "healthy";

    return {
      workspaceId,
      workspaceName: ws.name,
      identityType: ws.identityType,
      generatedAt: new Date().toISOString(),
      overallHealth,
      checks,
      counts: {
        members: members.length,
        projects: projects.length,
        releases: releases.length,
        campaigns: campaigns.length,
        contentItems: contentItems.length,
        assets: assets.length,
        studioDeliverables: deliverables.length,
        approvalRequests: approvals.length,
        memories: memories.length,
      },
      storageUsedBytes: totalBytes,
      recommendations,
    };
  }

  // ==========================================
  // PRODUCTION JOB ENGINE (Production, Review & Delivery)
  // ==========================================

  public computeBriefReadiness(input: {
    briefDetails?: string;
    deadline?: string;
    serviceId?: string;
    references?: string[];
    clarifications?: BriefClarificationRecord[];
  }): BriefReadinessSummary {
    const missingFields: string[] = [];
    const optionalRecommendations: string[] = [];
    const trimmedBrief = (input.briefDetails || "").trim();
    if (trimmedBrief.length < 15) {
      missingFields.push("Detailed creative direction or deliverable objective");
    }
    const deadlineVal = (input.deadline || "").trim();
    if (!deadlineVal) {
      optionalRecommendations.push("Specify a target deadline for clearer studio scheduling");
    }
    if (!Array.isArray(input.references) || input.references.length === 0) {
      optionalRecommendations.push("Attach 1–3 visual or audio reference links for faster alignment");
    }
    const hasOpenClarification = (input.clarifications || []).some((c) => c.status === "open");
    const hasAnsweredClarification = (input.clarifications || []).some((c) => c.status === "answered" || c.status === "resolved");
    const status: BriefReadinessSummary["status"] = hasOpenClarification
      ? "clarification_requested"
      : missingFields.length > 0 && !hasAnsweredClarification
      ? "missing_required"
      : "complete";

    return {
      status,
      missingFields,
      optionalRecommendations,
      ...(status === "complete" ? { confirmedAt: new Date().toISOString() } : {}),
    };
  }

  public ensureProductionJobs(): void {
    if (!this.data.production_jobs) {
      this.data.production_jobs = [];
    }

    const requests = this.data.creative_requests || [];
    for (const req of requests) {
      const existing = this.data.production_jobs.find((j) => j.requestId === req.id || j.id === "pjob_" + req.id);
      if (!existing) {
        const user = this.getUserById(req.userId);
        const ws = this.getWorkspaceById(req.workspaceId);
        const proj = req.projectId ? this.getProjectById(req.projectId) : undefined;

        const status = normalizeRequestStageToJobStatus(req.lifecycleStatus || req.status);
        const safeServiceId = req.serviceId || "custom-studio-request";

        const pjobId = "pjob_" + req.id;
        const deliverables = buildDefaultDeliverables(safeServiceId, req.serviceName || req.title);
        deliverables.forEach((d) => {
          d.jobId = pjobId;
        });

        const resolvedReleaseId = (req as any).releaseId || (req as any).metadata?.releaseId;
        const resolvedReleaseAssetKey =
          (req as any).releaseAssetKey ||
          (req as any).metadata?.releaseAssetKey ||
          extractReleaseAssetKeyFromInput({
            serviceId: safeServiceId,
            serviceName: req.serviceName || req.title,
            requestType: req.requestType,
          });

        const resolvedMomentId = (req as any).momentId || (req as any).metadata?.momentId;
        const resolvedProductId = (req as any).productId || (req as any).metadata?.productId;
        const resolvedOppKey = (req as any).brandOpportunityKey || (req as any).metadata?.brandOpportunityKey;
        const now = req.createdAt || new Date().toISOString();
        const readiness = req.briefReadiness || this.computeBriefReadiness({
          briefDetails: req.briefDetails || req.description,
          deadline: req.deadline,
          serviceId: safeServiceId,
          references: req.references,
          clarifications: req.clarifications,
        });

        const newJob: ProductionJobRecord = {
          id: pjobId,
          requestId: req.id,
          workspaceId: req.workspaceId,
          userId: req.userId,
          customerName: user?.fullName || "Client",
          customerEmail: user?.email,
          identity: ws?.identityType === "brand" ? "brand" : ws?.identityType === "artist" ? "artist" : safeServiceId.startsWith("brand") ? "brand" : "artist",
          projectId: req.projectId,
          releaseId: resolvedReleaseId,
          releaseAssetKey: resolvedReleaseAssetKey,
          ...(req.sourceAudioAssetId ? { sourceAudioAssetId: req.sourceAudioAssetId } : {}),
          ...(resolvedMomentId ? { momentId: resolvedMomentId } : {}),
          ...(resolvedProductId ? { productId: resolvedProductId } : {}),
          ...(resolvedOppKey ? { brandOpportunityKey: resolvedOppKey } : {}),
          ...((req as any).metadata ? { metadata: (req as any).metadata } : {}),
          projectTitle: proj?.title,
          serviceId: safeServiceId,
          serviceName: req.serviceName || req.title || "Studio Service",
          deliverables,
          assignedStudio: req.assignedStudio || "artwork",
          assignedProducer: req.assignedProducer || undefined,
          assignedAdminId: req.assignedAdminId || undefined,
          collaborators: req.collaborators || [],
          assignmentHistory: [],
          priority: req.priority || "medium",
          dueDate: req.deadline || "Flexible",
          status,
          version: req.version || 1,
          originalBriefDetails: req.originalBriefDetails || req.briefDetails || req.description || "",
          briefReadiness: readiness,
          clarifications: req.clarifications || [],
          qcReviews: [],
          history: [
            {
              id: "evt_" + crypto.randomUUID().substring(0, 8),
              action: "JOB_CREATED",
              toStatus: status,
              actorId: req.userId,
              actorName: user?.fullName || "Client",
              actorRole: "client",
              visibility: "client",
              note: "Production job initialized from brief.",
              createdAt: now,
            },
          ],
          deliveryState: { status: status === "DELIVERED" ? "delivered" : "idle", attemptCount: 0 },
          internalNotes: req.internalNotes || "Internal Studio Check: Brief received; awaiting producer triage.",
          clientVisibleNotes: req.clientVisibleNotes || "Your request is in the studio intake queue.",
          revisions: [],
          approvals: [],
          createdAt: now,
          updatedAt: req.updatedAt || now,
        } as any;

        if (status === "DELIVERED") {
          newJob.finalDelivery = {
            deliveredAt: new Date().toISOString(),
            deliveredBy: "system_admin",
            deliveredByName: "Keedohub Studio Production",
            note: "Production completed and final assets dispatched to your Project and Library.",
            createdAssetIds: req.deliverableIds || [],
          };
        }

        if (resolvedReleaseId) {
          const rel = (this.data.releases || []).find((r) => r.id === resolvedReleaseId && r.workspaceId === req.workspaceId);
          if (rel) {
            if (
              isCoverArtworkRequest({ serviceId: safeServiceId, serviceName: newJob.serviceName, releaseAssetKey: resolvedReleaseAssetKey }) &&
              (!rel.coverStatus || rel.coverStatus === "not_requested")
            ) {
              rel.coverStatus = "requested";
            }
            if (resolvedReleaseAssetKey && !(rel.assetKitStatus || {})[resolvedReleaseAssetKey]) {
              rel.assetKitStatus = { ...(rel.assetKitStatus || {}), [resolvedReleaseAssetKey]: "Requested" };
            }
          }
        }

        this.data.production_jobs.push(newJob);
      }
    }
  }

  public getProductionJobs(workspaceId?: string, projectId?: string): ProductionJobRecord[] {
    this.ensureProductionJobs();
    let jobs = this.data.production_jobs || [];
    if (workspaceId) {
      jobs = jobs.filter((j) => j.workspaceId === workspaceId);
    }
    if (projectId) {
      jobs = jobs.filter((j) => j.projectId === projectId);
    }
    return jobs.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  public getProductionJobById(id: string): ProductionJobRecord | undefined {
    this.ensureProductionJobs();
    return (this.data.production_jobs || []).find((j) => j.id === id || j.requestId === id);
  }

  public getProductionJobByRequestId(requestId: string): ProductionJobRecord | undefined {
    this.ensureProductionJobs();
    return (this.data.production_jobs || []).find((j) => j.requestId === requestId);
  }

  public createProductionJob(
    workspaceId: string,
    data: Omit<ProductionJobRecord, "id" | "workspaceId" | "createdAt" | "updatedAt">
  ): ProductionJobRecord {
    this.ensureProductionJobs();
    if (data.requestId) {
      const existing = this.data.production_jobs.find((j) => j.requestId === data.requestId);
      if (existing) {
        if ((data as any).orchestrationSummary && !existing.orchestrationSummary) {
          existing.orchestrationSummary = (data as any).orchestrationSummary;
          this.save();
        }
        return existing;
      }
    }
    const id = data.requestId ? "pjob_" + data.requestId : "pjob_" + crypto.randomUUID().substring(0, 8);
    const now = new Date().toISOString();
    const safeServiceId = data.serviceId || "custom-studio-request";
    const safeServiceName = data.serviceName || "Studio Service";

    const deliverables = (data.deliverables && data.deliverables.length > 0)
      ? data.deliverables
      : buildDefaultDeliverables(safeServiceId, safeServiceName);

    deliverables.forEach((d) => {
      d.jobId = id;
    });

    const linkedReq = data.requestId ? this.getCreativeRequestById(data.requestId) : undefined;
    const resolvedReleaseId = data.releaseId || linkedReq?.releaseId;
    const resolvedReleaseAssetKey =
      data.releaseAssetKey ||
      linkedReq?.releaseAssetKey ||
      extractReleaseAssetKeyFromInput({
        serviceId: safeServiceId,
        serviceName: safeServiceName,
        requestType: linkedReq?.requestType,
      });
    const resolvedMomentId = (data as any).momentId || (linkedReq as any)?.momentId || (data as any).metadata?.momentId || (linkedReq as any)?.metadata?.momentId;
    const resolvedProductId = (data as any).productId || (linkedReq as any)?.productId || (data as any).metadata?.productId || (linkedReq as any)?.metadata?.productId;
    const resolvedOppKey = (data as any).brandOpportunityKey || (linkedReq as any)?.brandOpportunityKey || (data as any).metadata?.brandOpportunityKey || (linkedReq as any)?.metadata?.brandOpportunityKey;
    const mergedMetadata =
      (linkedReq as any)?.metadata || (data as any).metadata
        ? { ...((linkedReq as any)?.metadata || {}), ...((data as any).metadata || {}) }
        : undefined;

    const readiness = data.briefReadiness || linkedReq?.briefReadiness || this.computeBriefReadiness({
      briefDetails: data.originalBriefDetails || linkedReq?.originalBriefDetails || linkedReq?.briefDetails,
      deadline: data.dueDate || linkedReq?.deadline,
      serviceId: safeServiceId,
      references: linkedReq?.references,
    });

    const resolvedSourceAudioAssetId = data.sourceAudioAssetId || linkedReq?.sourceAudioAssetId;

    const newJob: ProductionJobRecord = {
      ...data,
      id,
      workspaceId,
      releaseId: resolvedReleaseId,
      releaseAssetKey: resolvedReleaseAssetKey,
      ...(resolvedSourceAudioAssetId ? { sourceAudioAssetId: resolvedSourceAudioAssetId } : {}),
      ...(resolvedMomentId ? { momentId: resolvedMomentId } : {}),
      ...(resolvedProductId ? { productId: resolvedProductId } : {}),
      ...(resolvedOppKey ? { brandOpportunityKey: resolvedOppKey } : {}),
      ...(mergedMetadata ? { metadata: mergedMetadata } : {}),
      serviceId: safeServiceId,
      serviceName: safeServiceName,
      deliverables,
      assignedProducer: data.assignedProducer || undefined,
      assignedAdminId: data.assignedAdminId || undefined,
      collaborators: data.collaborators || [],
      assignmentHistory: data.assignmentHistory || [],
      version: data.version || 1,
      originalBriefDetails: data.originalBriefDetails || linkedReq?.originalBriefDetails || linkedReq?.briefDetails || "",
      briefReadiness: readiness,
      clarifications: data.clarifications || linkedReq?.clarifications || [],
      qcReviews: data.qcReviews || [],
      history: data.history && data.history.length > 0 ? data.history : [
        {
          id: "evt_" + crypto.randomUUID().substring(0, 8),
          action: "JOB_CREATED",
          toStatus: data.status || "SUBMITTED",
          actorId: data.userId,
          actorName: data.customerName || "Client",
          actorRole: "client",
          visibility: "client",
          note: "Production job opened from studio brief.",
          createdAt: now,
        },
      ],
      deliveryState: data.deliveryState || { status: "idle", attemptCount: 0 },
      revisions: data.revisions || [],
      approvals: data.approvals || [],
      createdAt: now,
      updatedAt: now,
    } as any;

    this.data.production_jobs.unshift(newJob);

    if (resolvedReleaseId) {
      const rel = this.data.releases.find((r) => r.id === resolvedReleaseId && r.workspaceId === workspaceId);
      if (rel) {
        if (isCoverArtworkRequest({ serviceId: safeServiceId, serviceName: safeServiceName, releaseAssetKey: resolvedReleaseAssetKey })) {
          if (!rel.coverStatus || rel.coverStatus === "not_requested") {
            rel.coverStatus = "requested";
          }
        }
        if (resolvedReleaseAssetKey) {
          rel.assetKitStatus = { ...(rel.assetKitStatus || {}), [resolvedReleaseAssetKey]: "Requested" };
        }
        rel.updatedAt = now;
      }
    }

    this.save();
    emitAdminNotificationChange();
    return newJob;
  }

  public updateProductionJob(
    id: string,
    updates: Partial<ProductionJobRecord>,
    options?: {
      expectedVersion?: number;
      actor?: { id: string; name: string; role: string };
      historyAction?: string;
      historyNote?: string;
      visibility?: 'client' | 'internal';
    }
  ): ProductionJobRecord {
    this.ensureProductionJobs();
    const job = this.getProductionJobById(id);
    if (!job) throw new Error("Production job not found: " + id);

    const currentVersion = job.version || 1;
    if (options?.expectedVersion !== undefined && Number(options.expectedVersion) !== currentVersion) {
      const err: any = new Error(`Concurrency conflict: job '${job.id}' is at version ${currentVersion}, expected ${options.expectedVersion}. Refresh and retry.`);
      err.statusCode = 409;
      err.code = "VERSION_CONFLICT";
      throw err;
    }

    const prevStatus = job.status;
    const now = new Date().toISOString();
    const safeUpdates = stripImmutableFields(updates, ["requestId", "originalBriefDetails", "version"]);
    Object.assign(job, safeUpdates, {
      version: currentVersion + 1,
      updatedAt: now,
    });

    if (safeUpdates.status && safeUpdates.status !== prevStatus) {
      job.history = job.history || [];
      job.history.unshift({
        id: "evt_" + crypto.randomUUID().substring(0, 8),
        action: options?.historyAction || "STATUS_TRANSITION",
        fromStatus: prevStatus,
        toStatus: safeUpdates.status,
        actorId: options?.actor?.id || "system",
        actorName: options?.actor?.name || "Studio System",
        actorRole: options?.actor?.role || "admin",
        visibility: options?.visibility || "client",
        note: options?.historyNote || `Lifecycle moved ${prevStatus} → ${safeUpdates.status}`,
        createdAt: now,
      });
    } else if (options?.historyAction) {
      job.history = job.history || [];
      job.history.unshift({
        id: "evt_" + crypto.randomUUID().substring(0, 8),
        action: options.historyAction,
        actorId: options.actor?.id || "system",
        actorName: options.actor?.name || "Studio System",
        actorRole: options.actor?.role || "admin",
        visibility: options.visibility || "internal",
        note: options.historyNote,
        createdAt: now,
      });
    }

    // Sync back to corresponding creative_request if present
    if (job.requestId) {
      const req = this.getCreativeRequestById(job.requestId);
      if (req) {
        if (updates.status) {
          req.lifecycleStatus = updates.status;
          req.status = normalizeJobStatusToLegacyRequestStatus(updates.status);
        }
        if (updates.assignedStudio) req.assignedStudio = updates.assignedStudio as any;
        if ("assignedProducer" in updates) req.assignedProducer = updates.assignedProducer;
        if ("assignedAdminId" in updates) req.assignedAdminId = updates.assignedAdminId;
        if (updates.collaborators) req.collaborators = updates.collaborators;
        if ("blockedReason" in updates) req.blockedReason = updates.blockedReason;
        if (updates.clarifications) req.clarifications = updates.clarifications;
        if (updates.briefReadiness) req.briefReadiness = updates.briefReadiness;
        if (updates.projectId !== undefined) req.projectId = updates.projectId;
        if (updates.priority) req.priority = updates.priority;
        if (updates.dueDate) req.deadline = updates.dueDate;
        if (updates.internalNotes !== undefined) req.internalNotes = updates.internalNotes;
        if (updates.clientVisibleNotes !== undefined) req.clientVisibleNotes = updates.clientVisibleNotes;
        req.version = job.version;
        req.updatedAt = now;
      }
    }

    this.save();
    emitWorkspaceNotificationChange(job.workspaceId);
    emitAdminNotificationChange();
    return job;
  }

  public assignProductionJob(
    jobId: string,
    payload: {
      assignedStudio: string;
      assignedProducer?: string;
      assignedAdminId?: string;
      collaborators?: ProductionCollaboratorRecord[];
      reason?: string;
      expectedVersion?: number;
      actor: { id: string; name: string; role: string };
    }
  ): ProductionJobRecord {
    this.ensureProductionJobs();
    const job = this.getProductionJobById(jobId);
    if (!job) throw new Error("Production job not found: " + jobId);
    if (isTerminalJobStatus(job.status)) {
      const err: any = new Error(`Cannot assign job in terminal status '${job.status}'`);
      err.statusCode = 409;
      throw err;
    }
    const currentVersion = job.version || 1;
    if (payload.expectedVersion !== undefined && Number(payload.expectedVersion) !== currentVersion) {
      const err: any = new Error(`Concurrency conflict: expected version ${payload.expectedVersion}, found ${currentVersion}.`);
      err.statusCode = 409;
      err.code = "VERSION_CONFLICT";
      throw err;
    }

    const now = new Date().toISOString();
    const cleanCollabs = Array.isArray(payload.collaborators)
      ? payload.collaborators.filter((c) => c && typeof c.name === "string" && c.name.trim()).map((c) => ({
          ...(c.userId ? { userId: String(c.userId).trim() } : {}),
          name: c.name.trim().slice(0, 120),
          ...(c.role ? { role: String(c.role).trim().slice(0, 60) } : {}),
        }))
      : job.collaborators || [];

    job.assignmentHistory = job.assignmentHistory || [];
    job.assignmentHistory.unshift({
      id: "asgn_" + crypto.randomUUID().substring(0, 8),
      studio: payload.assignedStudio,
      producer: payload.assignedProducer || undefined,
      adminId: payload.assignedAdminId || undefined,
      collaborators: cleanCollabs,
      assignedBy: payload.actor.id,
      assignedByName: payload.actor.name,
      assignedAt: now,
      reason: payload.reason,
    });

    const nextStatus: ProductionJobStatus =
      job.status === "SUBMITTED" || job.status === "TRIAGED" ? "ASSIGNED" : job.status;

    return this.updateProductionJob(
      job.id,
      {
        assignedStudio: payload.assignedStudio,
        assignedProducer: payload.assignedProducer,
        assignedAdminId: payload.assignedAdminId,
        collaborators: cleanCollabs,
        assignmentHistory: job.assignmentHistory,
        status: nextStatus,
      },
      {
        actor: payload.actor,
        historyAction: "JOB_ASSIGNED",
        historyNote: `Assigned to ${payload.assignedProducer || "Studio Queue"} (${payload.assignedStudio})${payload.reason ? ` — ${payload.reason}` : ""}`,
        visibility: "internal",
      }
    );
  }

  public requestJobClarification(
    jobId: string,
    payload: {
      prompt: string;
      missingFields?: string[];
      expectedVersion?: number;
      actor: { id: string; name: string; role: string };
    }
  ): { job: ProductionJobRecord; clarification: BriefClarificationRecord } {
    this.ensureProductionJobs();
    const job = this.getProductionJobById(jobId);
    if (!job) throw new Error("Production job not found: " + jobId);
    if (isTerminalJobStatus(job.status)) {
      const err: any = new Error(`Cannot request clarification on job in status '${job.status}'`);
      err.statusCode = 409;
      throw err;
    }
    const now = new Date().toISOString();
    const clarification: BriefClarificationRecord = {
      id: "clar_" + crypto.randomUUID().substring(0, 8),
      prompt: payload.prompt.trim(),
      missingFields: Array.isArray(payload.missingFields) ? payload.missingFields.map((f) => String(f).trim()).filter(Boolean) : [],
      requestedBy: payload.actor.id,
      requestedByName: payload.actor.name,
      requestedAt: now,
      status: "open",
    };

    const nextClarifications = [clarification, ...(job.clarifications || [])];
    const nextReadiness: BriefReadinessSummary = {
      status: "clarification_requested",
      missingFields: clarification.missingFields.length > 0 ? clarification.missingFields : job.briefReadiness?.missingFields || [],
      optionalRecommendations: job.briefReadiness?.optionalRecommendations || [],
    };

    const updated = this.updateProductionJob(
      job.id,
      {
        status: "AWAITING_CLARIFICATION",
        clarifications: nextClarifications,
        briefReadiness: nextReadiness,
        clientVisibleNotes: `Studio clarification requested: ${clarification.prompt}`,
      },
      {
        expectedVersion: payload.expectedVersion,
        actor: payload.actor,
        historyAction: "CLARIFICATION_REQUESTED",
        historyNote: clarification.prompt,
        visibility: "client",
      }
    );

    return { job: updated, clarification };
  }

  public submitClarificationResponse(
    jobId: string,
    payload: {
      clarificationId?: string;
      response: string;
      actor: { id: string; name: string; role: string };
    }
  ): { job: ProductionJobRecord; clarification: BriefClarificationRecord } {
    this.ensureProductionJobs();
    const job = this.getProductionJobById(jobId);
    if (!job) throw new Error("Production job not found: " + jobId);
    if (isTerminalJobStatus(job.status)) {
      const err: any = new Error(`Cannot clarify job in terminal status '${job.status}'`);
      err.statusCode = 409;
      throw err;
    }

    const now = new Date().toISOString();
    const clarifications = [...(job.clarifications || [])];
    let target = payload.clarificationId
      ? clarifications.find((c) => c.id === payload.clarificationId)
      : clarifications.find((c) => c.status === "open");

    if (target) {
      target.response = payload.response.trim();
      target.respondedBy = payload.actor.id;
      target.respondedByName = payload.actor.name;
      target.respondedAt = now;
      target.status = "answered";
    } else {
      target = {
        id: "clar_" + crypto.randomUUID().substring(0, 8),
        prompt: "Client brief addendum",
        missingFields: [],
        requestedBy: payload.actor.id,
        requestedByName: payload.actor.name,
        requestedAt: now,
        response: payload.response.trim(),
        respondedBy: payload.actor.id,
        respondedByName: payload.actor.name,
        respondedAt: now,
        status: "answered",
      };
      clarifications.unshift(target);
    }

    const anyRemainingOpen = clarifications.some((c) => c.status === "open");
    const nextReadiness: BriefReadinessSummary = {
      status: anyRemainingOpen ? "clarification_requested" : "complete",
      missingFields: anyRemainingOpen ? job.briefReadiness?.missingFields || [] : [],
      optionalRecommendations: job.briefReadiness?.optionalRecommendations || [],
      ...(anyRemainingOpen ? {} : { confirmedAt: now }),
    };

    const nextStatus: ProductionJobStatus =
      job.status === "AWAITING_CLARIFICATION" ? "TRIAGED" : job.status;

    const updated = this.updateProductionJob(
      job.id,
      {
        status: nextStatus,
        clarifications,
        briefReadiness: nextReadiness,
        clientVisibleNotes: "Clarification received. Returned to studio production triage.",
      },
      {
        actor: payload.actor,
        historyAction: "CLARIFICATION_SUBMITTED",
        historyNote: `Client submitted brief clarification (${target.response?.slice(0, 120)})`,
        visibility: "client",
      }
    );

    return { job: updated, clarification: target };
  }

  public recordInternalQcReview(
    jobId: string,
    payload: {
      deliverableId?: string;
      versionNumber?: number;
      verdict: 'passed' | 'changes_needed';
      technicalChecks: InternalQcCheckItem[];
      creativeNotes?: string;
      blockingIssues?: string[];
      advanceToClientReview?: boolean;
      actor: { id: string; name: string; role: string };
    }
  ): { job: ProductionJobRecord; qcReview: InternalQcReviewRecord } {
    this.ensureProductionJobs();
    const job = this.getProductionJobById(jobId);
    if (!job) throw new Error("Production job not found: " + jobId);
    if (isTerminalJobStatus(job.status)) {
      const err: any = new Error(`Cannot record QC review when job is ${job.status}`);
      err.statusCode = 409;
      throw err;
    }

    const existingReviews = job.qcReviews || [];
    const targetVer = payload.versionNumber || job.deliverables[0]?.currentVersionNumber || 0;
    const duplicate = existingReviews.find(
      (q) =>
        (q.deliverableId || "") === (payload.deliverableId || "") &&
        (q.versionNumber || 0) === targetVer &&
        q.verdict === payload.verdict
    );
    if (duplicate) {
      const err: any = new Error("An identical QC review record already exists for this version.");
      err.statusCode = 409;
      err.code = "DUPLICATE_QC_REVIEW";
      throw err;
    }

    const failedTechnical = (payload.technicalChecks || []).filter((c) => (c.type === "technical" || !c.type) && !c.passed);
    if (payload.verdict === "passed" && failedTechnical.length > 0) {
      const err: any = new Error("Cannot record a 'passed' QC verdict while mandatory technical checks have failed.");
      err.statusCode = 400;
      throw err;
    }

    const now = new Date().toISOString();
    const qcReview: InternalQcReviewRecord = {
      id: "qc_" + crypto.randomUUID().substring(0, 8),
      jobId: job.id,
      deliverableId: payload.deliverableId,
      versionNumber: targetVer || undefined,
      reviewerId: payload.actor.id,
      reviewerName: payload.actor.name,
      reviewerRole: payload.actor.role,
      verdict: payload.verdict,
      technicalChecks: payload.technicalChecks || [],
      creativeNotes: payload.creativeNotes,
      blockingIssues: payload.blockingIssues || [],
      createdAt: now,
    };

    const nextQc = [qcReview, ...existingReviews];
    let nextStatus: ProductionJobStatus = job.status;
    if (payload.verdict === "changes_needed") {
      nextStatus = "IN_PRODUCTION";
    } else if (payload.verdict === "passed" && payload.advanceToClientReview) {
      const hasProof = job.deliverables.some((d) =>
        (d.versions || []).some((v) => (v.status as string) !== "internal")
      );
      if (hasProof) {
        nextStatus = "CLIENT_REVIEW";
        job.deliverables.forEach((d) => {
          if (d.status === "internal_review" || d.status === "in_production") {
            d.status = "client_review";
          }
          (d.versions || []).forEach((v) => {
            if (v.status === "internal_review") {
              v.status = "client_review";
            }
            if (
              (!payload.deliverableId || v.deliverableId === payload.deliverableId) &&
              (!payload.versionNumber || v.versionNumber === payload.versionNumber)
            ) {
              v.qcApprovedAt = now;
              v.qcApprovedBy = payload.actor.id;
              v.qcApprovedByName = payload.actor.name;
              if (v.provenanceStage !== "client_approved" && v.provenanceStage !== "final_delivery" && v.provenanceStage !== "admin_approved") {
                v.provenanceStage = "internal_qc_approved";
              }
            }
          });
        });
      } else {
        const err: any = new Error("Upload a client-facing proof version before advancing QC to Client Review.");
        err.statusCode = 409;
        throw err;
      }
    } else if (payload.verdict === "passed") {
      job.deliverables.forEach((d) => {
        (d.versions || []).forEach((v) => {
          if (
            (!payload.deliverableId || v.deliverableId === payload.deliverableId) &&
            (!payload.versionNumber || v.versionNumber === payload.versionNumber)
          ) {
            v.qcApprovedAt = now;
            v.qcApprovedBy = payload.actor.id;
            v.qcApprovedByName = payload.actor.name;
            if (!v.provenanceStage || v.provenanceStage === "ai_generated_draft" || v.provenanceStage === "human_refined_draft") {
              v.provenanceStage = "internal_qc_approved";
            }
          }
        });
      });
    }

    const updated = this.updateProductionJob(
      job.id,
      {
        qcReviews: nextQc,
        status: nextStatus,
      },
      {
        actor: payload.actor,
        historyAction: payload.verdict === "passed" ? "INTERNAL_QC_PASSED" : "INTERNAL_QC_CHANGES_NEEDED",
        historyNote: `Internal QC (${payload.verdict}) by ${payload.actor.name}${payload.creativeNotes ? `: ${payload.creativeNotes}` : ""}`,
        visibility: "internal",
      }
    );

    return { job: updated, qcReview };
  }

  public blockProductionJob(
    jobId: string,
    payload: { reason: string; expectedVersion?: number; actor: { id: string; name: string; role: string } }
  ): ProductionJobRecord {
    this.ensureProductionJobs();
    const job = this.getProductionJobById(jobId);
    if (!job) throw new Error("Production job not found: " + jobId);
    if (isTerminalJobStatus(job.status)) {
      const err: any = new Error(`Cannot block job in terminal status '${job.status}'`);
      err.statusCode = 409;
      throw err;
    }
    const now = new Date().toISOString();
    return this.updateProductionJob(
      job.id,
      {
        status: "BLOCKED",
        blockedReason: payload.reason.trim(),
        blockedAt: now,
        blockedBy: payload.actor.id,
      },
      {
        expectedVersion: payload.expectedVersion,
        actor: payload.actor,
        historyAction: "JOB_BLOCKED",
        historyNote: `Job marked blocked: ${payload.reason.trim()}`,
        visibility: "client",
      }
    );
  }

  public unblockProductionJob(
    jobId: string,
    payload: { targetStatus?: ProductionJobStatus; note?: string; expectedVersion?: number; actor: { id: string; name: string; role: string } }
  ): ProductionJobRecord {
    this.ensureProductionJobs();
    const job = this.getProductionJobById(jobId);
    if (!job) throw new Error("Production job not found: " + jobId);
    if (job.status !== "BLOCKED") {
      const err: any = new Error(`Job is not blocked (current status: '${job.status}')`);
      err.statusCode = 409;
      throw err;
    }
    const target = payload.targetStatus || (job.assignedProducer ? "IN_PRODUCTION" : "TRIAGED");
    return this.updateProductionJob(
      job.id,
      {
        status: target,
        blockedReason: undefined,
        blockedAt: undefined,
        blockedBy: undefined,
      },
      {
        expectedVersion: payload.expectedVersion,
        actor: payload.actor,
        historyAction: "JOB_UNBLOCKED",
        historyNote: payload.note || `Blocker cleared; resumed at ${target}`,
        visibility: "client",
      }
    );
  }

  public getProductionQueuesAndWorkload() {
    this.ensureProductionJobs();
    const jobs = this.data.production_jobs || [];
    const nowMs = Date.now();
    const isOverdue = (j: ProductionJobRecord) => {
      if (isTerminalJobStatus(j.status)) return false;
      if (!j.dueDate || j.dueDate === "Flexible") return false;
      const ms = new Date(j.dueDate).getTime();
      return Number.isFinite(ms) && ms < nowMs;
    };

    const queues = {
      all: jobs.length,
      intake: jobs.filter((j) => j.status === "SUBMITTED" || j.status === "TRIAGED").length,
      awaiting_clarification: jobs.filter((j) => j.status === "AWAITING_CLARIFICATION").length,
      unassigned: jobs.filter((j) => !isTerminalJobStatus(j.status) && !j.assignedProducer && !j.assignedAdminId).length,
      in_production: jobs.filter((j) => j.status === "ASSIGNED" || j.status === "IN_PRODUCTION").length,
      internal_review: jobs.filter((j) => j.status === "INTERNAL_REVIEW").length,
      client_review: jobs.filter((j) => j.status === "CLIENT_REVIEW").length,
      revisions: jobs.filter((j) => j.status === "REVISION_REQUESTED").length,
      delivery_ready: jobs.filter((j) => j.status === "APPROVED" || j.deliveryState?.status === "failed").length,
      blocked: jobs.filter((j) => j.status === "BLOCKED").length,
      overdue: jobs.filter(isOverdue).length,
      delivered: jobs.filter((j) => j.status === "DELIVERED").length,
    };

    const producerMap = new Map<string, { producer: string; producerName: string; adminId?: string; activeCount: number; activeJobs: number; blockedCount: number; reviewCount: number; overdueCount: number }>();
    const studioMap = new Map<string, { studio: string; studioId: string; activeCount: number; activeJobs: number; unassignedCount: number; overdueCount: number }>();

    for (const j of jobs) {
      const active = !isTerminalJobStatus(j.status);
      const studioKey = j.assignedStudio || "unassigned";
      const sEntry = studioMap.get(studioKey) || { studio: studioKey, studioId: studioKey, activeCount: 0, activeJobs: 0, unassignedCount: 0, overdueCount: 0 };
      if (active) {
        sEntry.activeCount += 1;
        sEntry.activeJobs += 1;
        if (!j.assignedProducer && !j.assignedAdminId) sEntry.unassignedCount += 1;
        if (isOverdue(j)) sEntry.overdueCount += 1;
      }
      studioMap.set(studioKey, sEntry);

      if (j.assignedProducer || j.assignedAdminId) {
        const key = j.assignedAdminId || j.assignedProducer || "unassigned";
        const pEntry = producerMap.get(key) || {
          producer: j.assignedProducer || "Assigned Admin",
          producerName: j.assignedProducer || "Assigned Admin",
          adminId: j.assignedAdminId,
          activeCount: 0,
          activeJobs: 0,
          blockedCount: 0,
          reviewCount: 0,
          overdueCount: 0,
        };
        if (active) {
          pEntry.activeCount += 1;
          pEntry.activeJobs += 1;
          if (j.status === "BLOCKED") pEntry.blockedCount += 1;
          if (j.status === "INTERNAL_REVIEW" || j.status === "CLIENT_REVIEW") pEntry.reviewCount += 1;
          if (isOverdue(j)) pEntry.overdueCount += 1;
        }
        producerMap.set(key, pEntry);
      }
    }

    const staff = (this.data.users || [])
      .filter((u) => (u.systemRole === "admin" || u.systemRole === "super_admin") && u.status !== "suspended")
      .map((u) => ({
        id: u.id,
        fullName: u.fullName,
        email: u.email,
        systemRole: u.systemRole,
      }));

    const producers = Array.from(producerMap.values());
    const studios = Array.from(studioMap.values());

    return {
      queues,
      producers,
      studios,
      staff,
      workload: {
        producers,
        studios,
        staff,
      },
    };
  }

  public addDeliverableVersion(
    jobId: string,
    deliverableId: string,
    versionData: {
      title: string;
      previewUrl: string;
      fileUrl: string;
      fileSize?: string;
      fileSizeBytes?: number;
      fileType?: string;
      checksum?: string;
      specsVerified?: boolean;
      validationSummary?: string;
      notes?: string;
      uploadedBy: string;
      actorId?: string;
      status?: "internal_review" | "client_review" | "revision_requested" | "approved" | "delivered";
      artifactOrigin?: DeliverableArtifactOrigin;
      executionRunId?: string;
    }
  ): { job: ProductionJobRecord; version: ProductionDeliverableVersionRecord; invalidatedApprovalsCount: number } {
    this.ensureProductionJobs();
    const job = this.getProductionJobById(jobId);
    if (!job) throw new Error("Production job not found: " + jobId);
    if (isTerminalJobStatus(job.status)) {
      throw new Error(`Cannot upload new deliverable version when job is ${job.status}`);
    }

    const deliverable = job.deliverables.find((d) => d.id === deliverableId);
    if (!deliverable) throw new Error("Deliverable not found: " + deliverableId);

    const versionNumber = (deliverable.currentVersionNumber || 0) + 1;
    const versionStatus = versionData.status || "client_review";
    const now = new Date().toISOString();
    const resolvedOrigin: DeliverableArtifactOrigin = versionData.artifactOrigin || "human_refined_draft";
    const initialStage: DeliverableProvenanceStage =
      resolvedOrigin === "ai_generated_draft" ? "ai_generated_draft" : "human_refined_draft";

    const newVersion: ProductionDeliverableVersionRecord = {
      id: "dver_" + crypto.randomUUID().substring(0, 8),
      deliverableId,
      jobId: job.id,
      versionNumber,
      title: versionData.title || `${deliverable.title} (v${versionNumber})`,
      previewUrl: versionData.previewUrl,
      fileUrl: versionData.fileUrl || versionData.previewUrl,
      fileSize: versionData.fileSize || (versionData.fileSizeBytes ? `${(versionData.fileSizeBytes / (1024 * 1024)).toFixed(2)} MB` : "12 MB"),
      ...(versionData.fileSizeBytes ? { fileSizeBytes: versionData.fileSizeBytes } : {}),
      fileType: versionData.fileType || "image/png",
      ...(versionData.checksum ? { checksum: versionData.checksum } : {}),
      specsVerified: versionData.specsVerified ?? true,
      validationSummary: versionData.validationSummary || "Validated delivery specification",
      notes: versionData.notes,
      uploadedBy: versionData.uploadedBy,
      uploadedAt: now,
      status: versionStatus,
      artifactOrigin: resolvedOrigin,
      provenanceStage: initialStage,
      ...(versionData.executionRunId ? { executionRunId: versionData.executionRunId } : {}),
      comments: [],
    };

    // Stale-approval invalidation: if a new proof supersedes an older approved version or job-level approval, invalidate stale approvals
    let invalidatedApprovalsCount = 0;
    const isClientProof = versionStatus === "client_review" || versionStatus === "internal_review";
    if (isClientProof) {
      for (const ap of job.approvals || []) {
        if (!ap.superseded && (!ap.deliverableId || ap.deliverableId === deliverableId)) {
          ap.superseded = true;
          ap.supersededAt = now;
          ap.supersededByVersionNumber = versionNumber;
          invalidatedApprovalsCount += 1;
        }
      }
      if (invalidatedApprovalsCount > 0 && job.releaseId) {
        const rel = (this.data.releases || []).find((r) => r.id === job.releaseId && r.workspaceId === job.workspaceId);
        if (rel) {
          if (isCoverArtworkRequest({ serviceId: job.serviceId, serviceName: job.serviceName, releaseAssetKey: job.releaseAssetKey }) && rel.coverStatus === "approved") {
            rel.coverStatus = "awaiting_review";
          }
          if (job.releaseAssetKey && rel.assetKitStatus?.[job.releaseAssetKey] === "Approved") {
            rel.assetKitStatus = { ...rel.assetKitStatus, [job.releaseAssetKey]: "Awaiting Review" };
          }
        }
      }
    }

    deliverable.versions.push(newVersion);
    deliverable.currentVersionNumber = versionNumber;
    deliverable.status = versionStatus;

    if (versionStatus === "client_review" || versionStatus === "internal_review") {
      const nextJobStatus: ProductionJobStatus = versionStatus === "internal_review" ? "INTERNAL_REVIEW" : "CLIENT_REVIEW";
      job.status = nextJobStatus;
      if (job.requestId) {
        const req = this.getCreativeRequestById(job.requestId);
        if (req) {
          req.lifecycleStatus = nextJobStatus;
          req.status = normalizeJobStatusToLegacyRequestStatus(nextJobStatus);
          req.updatedAt = now;
        }
      }
    }

    job.version = (job.version || 1) + 1;
    job.history = job.history || [];
    job.history.unshift({
      id: "evt_" + crypto.randomUUID().substring(0, 8),
      action: "VERSION_UPLOADED",
      toStatus: job.status,
      actorId: versionData.actorId || "admin",
      actorName: versionData.uploadedBy,
      actorRole: "admin",
      visibility: versionStatus === "internal_review" ? "internal" : "client",
      note: `Uploaded ${newVersion.title} (v${versionNumber}, status: ${versionStatus})${invalidatedApprovalsCount > 0 ? ` — ${invalidatedApprovalsCount} prior approval(s) marked superseded.` : ""}`,
      createdAt: now,
    });

    job.updatedAt = now;
    this.save();
    return { job, version: newVersion, invalidatedApprovalsCount };
  }

  public addJobRevision(
    jobId: string,
    revisionData: {
      deliverableId?: string;
      deliverableTitle?: string;
      versionNumber?: number;
      reason: string;
      requestedChanges: string;
      referenceUrl?: string;
      requestedBy: string;
      requesterId: string;
    },
    options?: { syncFromRequest?: boolean }
  ): { job: ProductionJobRecord; revision: ProductionRevisionRecord } {
    this.ensureProductionJobs();
    const job = this.getProductionJobById(jobId);
    if (!job) throw new Error("Production job not found: " + jobId);
    if (isTerminalJobStatus(job.status)) {
      throw new Error(`Cannot request revision on job in terminal status ${job.status}`);
    }

    const now = new Date().toISOString();
    const rev: ProductionRevisionRecord = {
      id: "prev_" + crypto.randomUUID().substring(0, 8),
      jobId: job.id,
      deliverableId: revisionData.deliverableId,
      deliverableTitle: revisionData.deliverableTitle,
      versionNumber: revisionData.versionNumber,
      reason: revisionData.reason,
      requestedChanges: revisionData.requestedChanges,
      referenceUrl: revisionData.referenceUrl,
      requestedBy: revisionData.requestedBy,
      requesterId: revisionData.requesterId,
      status: "OPEN",
      createdAt: now,
    };

    job.revisions = job.revisions || [];
    job.revisions.unshift(rev);
    job.status = "REVISION_REQUESTED";
    job.version = (job.version || 1) + 1;
    job.updatedAt = now;

    // Invalidate any stale approvals when revisions are requested
    for (const ap of job.approvals || []) {
      if (!ap.superseded && (!revisionData.deliverableId || !ap.deliverableId || ap.deliverableId === revisionData.deliverableId)) {
        ap.superseded = true;
        ap.supersededAt = now;
      }
    }

    if (revisionData.deliverableId) {
      const del = job.deliverables.find((d) => d.id === revisionData.deliverableId);
      if (del) {
        del.status = "revision_requested";
        const latest = del.versions[del.versions.length - 1];
        if (latest) latest.status = "revision_requested";
      }
    } else {
      for (const del of job.deliverables || []) {
        if (del.status === "approved") {
          del.status = "revision_requested";
        }
      }
    }

    if (job.releaseId) {
      const rel = (this.data.releases || []).find((r) => r.id === job.releaseId && r.workspaceId === job.workspaceId);
      if (rel) {
        if (isCoverArtworkRequest({ serviceId: job.serviceId, serviceName: job.serviceName, releaseAssetKey: job.releaseAssetKey }) && rel.coverStatus === "approved") {
          rel.coverStatus = "revision_requested";
        }
        if (job.releaseAssetKey && rel.assetKitStatus?.[job.releaseAssetKey] === "Approved") {
          rel.assetKitStatus = { ...rel.assetKitStatus, [job.releaseAssetKey]: "Revision Requested" };
        }
      }
    }

    job.history = job.history || [];
    job.history.unshift({
      id: "evt_" + crypto.randomUUID().substring(0, 8),
      action: "REVISION_REQUESTED",
      toStatus: "REVISION_REQUESTED",
      actorId: revisionData.requesterId,
      actorName: revisionData.requestedBy,
      actorRole: "client",
      visibility: "client",
      note: `${revisionData.reason}${revisionData.requestedChanges && revisionData.requestedChanges !== revisionData.reason ? ` — ${revisionData.requestedChanges}` : ""}`,
      createdAt: now,
    });

    // Sync back to creative request once without double-incrementing when triggered from request flow
    if (job.requestId && !options?.syncFromRequest) {
      const req = this.getCreativeRequestById(job.requestId);
      if (req) {
        req.lifecycleStatus = "REVISION_REQUESTED";
        req.status = "revision";
        req.revisionCount = (req.revisionCount || 0) + 1;
        req.revisions = req.revisions || [];
        req.revisions.unshift({
          id: "rev_" + crypto.randomUUID().substring(0, 8),
          requestId: req.id,
          revisionNumber: req.revisionCount,
          reason: revisionData.reason,
          instructions: revisionData.requestedChanges || revisionData.reason,
          status: "OPEN",
          requestedBy: "customer",
          requestedByUserId: revisionData.requesterId,
          requestedByName: revisionData.requestedBy,
          feedbackNotes: revisionData.requestedChanges || revisionData.reason,
          referenceUrl: revisionData.referenceUrl,
          createdAt: now,
        });
        req.version = job.version;
        req.updatedAt = now;
      }
    }

    // Capture revision guidance into workspace-scoped Creative Memory (non-blocking)
    try {
      const revTag = `outcome:revision_feedback:${job.id}:${rev.id}`;
      const exists = (this.data.creative_memory_items || []).some(
        (m) => m.workspaceId === job.workspaceId && m.tags?.includes(revTag)
      );
      if (!exists && revisionData.reason) {
        this.createCreativeMemoryItem(job.workspaceId, {
          userId: revisionData.requesterId,
          category: "rule",
          scope: job.releaseId ? "release" : job.projectId ? "project" : "workspace",
          entityType: job.releaseId ? "release" : (job as any).productId ? "product" : "project",
          entityId: job.releaseId || (job as any).productId || job.projectId,
          entityName: job.serviceName,
          title: `Revision Guidance: ${job.serviceName}`,
          content: `${revisionData.reason}${revisionData.requestedChanges && revisionData.requestedChanges !== revisionData.reason ? ` — ${revisionData.requestedChanges}` : ""}`,
          tags: [revTag, "revision_feedback", "inferred"],
          source: "ai_extracted",
          confidence: 84,
          status: "active",
          isPinned: false,
          metadata: { identityType: job.identity, provenance: "inferred", jobId: job.id },
        });
      }
    } catch {
      // Non-fatal
    }

    this.save();
    return { job, revision: rev };
  }

  public addJobApproval(
    jobId: string,
    approvalData: {
      deliverableId?: string;
      versionNumber?: number;
      approvedBy: string;
      approvedByName: string;
      note?: string;
    }
  ): { job: ProductionJobRecord; approval: ProductionApprovalRecord } {
    this.ensureProductionJobs();
    const job = this.getProductionJobById(jobId);
    if (!job) throw new Error("Production job not found: " + jobId);
    if (isTerminalJobStatus(job.status) || !canAcceptClientApproval(job.status)) {
      throw new Error(`Cannot approve a production job in status ${job.status}`);
    }
    if (!job.deliverables || job.deliverables.length === 0) {
      throw new Error("Cannot approve production job without deliverables");
    }

    const isClientVisibleVersion = (v: ProductionDeliverableVersionRecord) =>
      (v.status as string) !== "internal" && v.status !== "internal_review";

    let approvedVersionNum: number | undefined = approvalData.versionNumber;

    const now = new Date().toISOString();
    if (approvalData.deliverableId) {
      const del = job.deliverables.find((d) => d.id === approvalData.deliverableId);
      if (!del) {
        throw new Error(`Deliverable '${approvalData.deliverableId}' not found on production job ${job.id}`);
      }
      const clientVersions = (del.versions || []).filter(isClientVisibleVersion);
      if ((del.versions || []).length > 0 && clientVersions.length === 0) {
        throw new Error("Cannot approve an internal-only draft deliverable");
      }
      if (clientVersions.length === 0) {
        throw new Error(`Deliverable '${del.title}' has no client-visible proof versions to approve`);
      }
      const latestClientVer = clientVersions[clientVersions.length - 1];
      if (latestClientVer && approvalData.versionNumber && approvalData.versionNumber < latestClientVer.versionNumber) {
        throw new Error(`Version ${approvalData.versionNumber} is superseded by v${latestClientVer.versionNumber}. Please approve the latest version.`);
      }
      del.status = "approved";
      latestClientVer.status = "approved";
      latestClientVer.clientApprovedAt = now;
      latestClientVer.clientApprovedBy = approvalData.approvedBy;
      latestClientVer.clientApprovedByName = approvalData.approvedByName;
      latestClientVer.provenanceStage = "client_approved";
      approvedVersionNum = latestClientVer.versionNumber;
    } else {
      const deliverablesWithVersions = job.deliverables.filter((d) => (d.versions || []).length > 0);
      const hasAnyClientVisibleVersion = job.deliverables.some((d) => (d.versions || []).some(isClientVisibleVersion));
      if (deliverablesWithVersions.length > 0 && !hasAnyClientVisibleVersion) {
        throw new Error("Cannot approve job when only internal draft versions exist");
      }
      if (!hasAnyClientVisibleVersion) {
        throw new Error("Cannot approve job until at least one deliverable has a client-visible proof version");
      }
      if (deliverablesWithVersions.some((d) => !(d.versions || []).some(isClientVisibleVersion))) {
        throw new Error("Cannot approve job while a deliverable has only internal draft versions");
      }
      job.deliverables.forEach((d) => {
        const clientVersions = (d.versions || []).filter(isClientVisibleVersion);
        if (clientVersions.length === 0) return;
        const latestClientVer = clientVersions[clientVersions.length - 1];
        d.status = "approved";
        if (latestClientVer) {
          latestClientVer.status = "approved";
          latestClientVer.clientApprovedAt = now;
          latestClientVer.clientApprovedBy = approvalData.approvedBy;
          latestClientVer.clientApprovedByName = approvalData.approvedByName;
          latestClientVer.provenanceStage = "client_approved";
          approvedVersionNum = latestClientVer.versionNumber;
        }
      });
    }

    const apprv: ProductionApprovalRecord = {
      id: "papp_" + crypto.randomUUID().substring(0, 8),
      jobId: job.id,
      deliverableId: approvalData.deliverableId,
      versionNumber: approvedVersionNum,
      approvedBy: approvalData.approvedBy,
      approvedByName: approvalData.approvedByName,
      note: approvalData.note,
      superseded: false,
      createdAt: now,
    };

    job.approvals = job.approvals || [];
    job.approvals.unshift(apprv);
    job.version = (job.version || 1) + 1;
    job.history = job.history || [];
    job.history.unshift({
      id: "evt_" + crypto.randomUUID().substring(0, 8),
      action: "DELIVERABLE_APPROVED",
      actorId: approvalData.approvedBy,
      actorName: approvalData.approvedByName,
      actorRole: "client",
      visibility: "client",
      note: `Approved${approvedVersionNum ? ` v${approvedVersionNum}` : ""}${approvalData.note ? `: ${approvalData.note}` : ""}`,
      createdAt: now,
    });

    const deliverablesWithVersionsAfter = job.deliverables.filter((d) => (d.versions || []).length > 0);
    const allApproved =
      deliverablesWithVersionsAfter.length > 0 &&
      deliverablesWithVersionsAfter.every(
        (d) => d.status === "approved" && (d.versions || []).some(isClientVisibleVersion)
      );
    if (allApproved) {
      job.status = "APPROVED";
      job.deliveryState = {
        ...(job.deliveryState || { attemptCount: 0 }),
        status: "ready",
      };
      if (job.requestId) {
        const req = this.getCreativeRequestById(job.requestId);
        if (req) {
          req.lifecycleStatus = "APPROVED";
          req.status = normalizeJobStatusToLegacyRequestStatus("APPROVED");
          req.version = job.version;
          req.updatedAt = now;
        }
      }
      const linkedReq = job.requestId ? this.getCreativeRequestById(job.requestId) : undefined;
      const resolvedReleaseId = job.releaseId || linkedReq?.releaseId;
      const assetKey =
        job.releaseAssetKey ||
        linkedReq?.releaseAssetKey ||
        extractReleaseAssetKeyFromInput({ serviceId: job.serviceId, serviceName: job.serviceName, requestType: linkedReq?.requestType });
      if (resolvedReleaseId) {
        const rel = this.data.releases.find((r) => r.id === resolvedReleaseId && r.workspaceId === job.workspaceId);
        if (rel) {
          if (isCoverArtworkRequest({ serviceId: job.serviceId, serviceName: job.serviceName, releaseAssetKey: assetKey })) {
            rel.coverStatus = "approved";
            const approvedVerUrl = (job.deliverables || [])
              .flatMap((d) => d.versions || [])
              .filter((v) => isClientVisibleVersion(v) && (v.status === "approved" || v.status === "client_review"))
              .map((v) => v.fileUrl || v.previewUrl)[0];
            if (!rel.coverUrl && approvedVerUrl) {
              rel.coverUrl = approvedVerUrl;
            }
          }
          if (assetKey) {
            rel.assetKitStatus = { ...(rel.assetKitStatus || {}), [assetKey]: "Approved" };
          }
          rel.updatedAt = now;
        }
      }
    }

    job.updatedAt = now;
    try {
      const dir = job.creativeDirection;
      if (dir?.compositionFamilyName || approvalData.note) {
        const appTag = `outcome:approved_direction:${job.id}`;
        const exists = (this.data.creative_memory_items || []).some(
          (m) => m.workspaceId === job.workspaceId && m.tags?.includes(appTag)
        );
        if (!exists) {
          const content = [
            dir?.compositionFamilyName ? `Composition Family: ${dir.compositionFamilyName}` : "",
            approvalData.note ? `Client Sign-Off Note: ${approvalData.note}` : "",
          ].filter(Boolean).join(" — ");
          this.createCreativeMemoryItem(job.workspaceId, {
            userId: approvalData.approvedBy,
            category: "project",
            scope: job.releaseId ? "release" : job.projectId ? "project" : "workspace",
            entityType: job.releaseId ? "release" : (job as any).productId ? "product" : "project",
            entityId: job.releaseId || (job as any).productId || job.projectId,
            entityName: job.serviceName,
            title: `Approved Direction: ${job.serviceName}`,
            content,
            tags: [appTag, "approval_outcome", "confirmed", ...(dir?.compositionFamilyId ? [dir.compositionFamilyId] : [])],
            source: "user_explicit",
            confidence: 95,
            status: "active",
            isPinned: false,
            metadata: {
              identityType: job.identity,
              provenance: "confirmed",
              jobId: job.id,
              ...(dir?.compositionFamilyId ? { compositionFamilyId: dir.compositionFamilyId } : {}),
            },
          });
        }
      }
    } catch {
      // Non-fatal
    }

    this.save();
    return { job, approval: apprv };
  }

  public addDeliverableComment(
    jobId: string,
    deliverableId: string,
    versionNumber: number,
    commentData: {
      authorId: string;
      authorName: string;
      authorRole: "client" | "producer" | "admin";
      content: string;
    }
  ): DeliverableCommentRecord {
    this.ensureProductionJobs();
    const job = this.getProductionJobById(jobId);
    if (!job) throw new Error("Production job not found: " + jobId);

    const deliverable = job.deliverables.find((d) => d.id === deliverableId);
    if (!deliverable) throw new Error("Deliverable not found: " + deliverableId);

    const version = deliverable.versions.find((v) => v.versionNumber === versionNumber) || deliverable.versions[deliverable.versions.length - 1];
    if (!version) throw new Error("Version not found on deliverable");

    const comment: DeliverableCommentRecord = {
      id: "comm_" + crypto.randomUUID().substring(0, 8),
      authorId: commentData.authorId,
      authorName: commentData.authorName,
      authorRole: commentData.authorRole,
      content: commentData.content,
      createdAt: new Date().toISOString(),
    };

    version.comments = version.comments || [];
    version.comments.push(comment);
    job.updatedAt = new Date().toISOString();
    this.save();
    return comment;
  }

  public finalizeJobDelivery(
    jobId: string,
    deliveryData: {
      deliveredBy: string;
      deliveredByName: string;
      note?: string;
      idempotencyKey?: string;
      simulateFailureReason?: string;
    }
  ): { job: ProductionJobRecord; createdAssets: AssetRecord[] } {
    this.ensureProductionJobs();
    const job = this.getProductionJobById(jobId);
    if (!job) throw new Error("Production job not found: " + jobId);
    if (String(job.status) === "CANCELLED") {
      const err: any = new Error("Cannot deliver a cancelled production job");
      err.statusCode = 409;
      throw err;
    }

    // Idempotent guard: already finalized delivery returns existing assets cleanly
    if (job.status === "DELIVERED" && job.finalDelivery) {
      const existingAssets = (this.data.assets || []).filter(
        (a) =>
          a.workspaceId === job.workspaceId &&
          (job.finalDelivery!.createdAssetIds.includes(a.id) || a.metadata?.deliveryFromJobId === job.id)
      );
      return { job, createdAssets: existingAssets };
    }

    // Fail closed: final delivery is ONLY permitted once the job is APPROVED by an authorized client approver
    if (job.status !== "APPROVED") {
      const err: any = new Error(
        `Cannot finalize delivery while job is in status '${job.status}'. Client approval is required before final delivery.`
      );
      err.statusCode = 409;
      err.code = "APPROVAL_REQUIRED_FOR_DELIVERY";
      throw err;
    }

    const now = new Date().toISOString();
    const attemptCount = (job.deliveryState?.attemptCount || 0) + 1;
    const isClientVisibleVersion = (v: ProductionDeliverableVersionRecord) =>
      (v.status as string) !== "internal" && v.status !== "internal_review";
    const hasClientVisibleVersions = job.deliverables.some((d) => (d.versions || []).some(isClientVisibleVersion));

    const recordDeliveryFailure = (reason: string, code: string) => {
      job.deliveryState = {
        status: "failed",
        attemptCount,
        lastAttemptAt: now,
        lastError: reason,
        lastErrorCode: code,
        ...(deliveryData.idempotencyKey ? { idempotencyKey: deliveryData.idempotencyKey } : {}),
      };
      job.history = job.history || [];
      job.history.unshift({
        id: "evt_" + crypto.randomUUID().substring(0, 8),
        action: "DELIVERY_FAILED",
        actorId: deliveryData.deliveredBy,
        actorName: deliveryData.deliveredByName,
        actorRole: "admin",
        visibility: "internal",
        note: `Delivery attempt #${attemptCount} failed (${code}): ${reason}`,
        createdAt: now,
      });
      job.updatedAt = now;
      this.save();
    };

    if (deliveryData.simulateFailureReason) {
      recordDeliveryFailure(deliveryData.simulateFailureReason, "DELIVERY_DISPATCH_FAILED");
      const err: any = new Error(deliveryData.simulateFailureReason);
      err.statusCode = 422;
      err.code = "DELIVERY_DISPATCH_FAILED";
      throw err;
    }

    if (!hasClientVisibleVersions) {
      const msg = "Cannot finalize delivery: no client-visible proof versions exist to deliver.";
      recordDeliveryFailure(msg, "NO_CLIENT_VISIBLE_VERSION");
      const err: any = new Error(msg);
      err.statusCode = 409;
      err.code = "NO_CLIENT_VISIBLE_VERSION";
      throw err;
    }

    // Validate all latest client-visible URLs before committing delivery assets
    for (const del of job.deliverables) {
      const clientVersions = (del.versions || []).filter(isClientVisibleVersion);
      const latestVer = clientVersions[clientVersions.length - 1];
      if (latestVer) {
        const targetUrl = (latestVer.fileUrl || latestVer.previewUrl || "").trim();
        if (!targetUrl || targetUrl.toLowerCase().endsWith(".svg")) {
          const msg = `Deliverable '${del.title}' v${latestVer.versionNumber} has an invalid or unsupported delivery asset reference.`;
          recordDeliveryFailure(msg, "INVALID_DELIVERABLE_ASSET");
          const err: any = new Error(msg);
          err.statusCode = 422;
          err.code = "INVALID_DELIVERABLE_ASSET";
          throw err;
        }
      }
    }

    const createdAssets: AssetRecord[] = [];
    const createdAssetIds: string[] = [];
    const req = job.requestId ? this.getCreativeRequestById(job.requestId) : undefined;
    const resolvedReleaseId = (job as any).releaseId || (req as any)?.releaseId;
    const resolvedMomentId = (job as any).momentId || (req as any)?.momentId || (job as any).metadata?.momentId || (req as any)?.metadata?.momentId;
    const resolvedProductId = (job as any).productId || (req as any)?.productId || (job as any).metadata?.productId || (req as any)?.metadata?.productId;
    const resolvedOppKey = (job as any).brandOpportunityKey || (req as any)?.brandOpportunityKey || (job as any).metadata?.brandOpportunityKey || (req as any)?.metadata?.brandOpportunityKey;
    const resolvedKitId = (job as any).metadata?.kitId || (req as any)?.metadata?.kitId;

    // Create real assets in Workspace Project & Library exclusively for client-visible deliverable versions (deduplicated)
    for (const del of job.deliverables) {
      const clientVersions = (del.versions || []).filter(isClientVisibleVersion);
      const latestVer = clientVersions[clientVersions.length - 1];
      if (!latestVer) {
        if ((del.versions || []).length === 0) {
          del.status = "delivered";
        }
        continue;
      }
      del.status = "delivered";
      latestVer.status = "delivered";
      latestVer.finalDeliveredAt = now;
      latestVer.provenanceStage = "final_delivery";
      latestVer.immutableSnapshotHash = crypto
        .createHash("sha256")
        .update(`${job.id}:${del.id}:v${latestVer.versionNumber}:${latestVer.fileUrl}:${latestVer.clientApprovedAt || now}`)
        .digest("hex")
        .slice(0, 24);
      const existingAsset = (this.data.assets || []).find(
        (a) =>
          a.workspaceId === job.workspaceId &&
          a.metadata?.deliveryFromJobId === job.id &&
          a.metadata?.deliverableId === del.id &&
          a.metadata?.versionNumber === latestVer.versionNumber
      );
      if (existingAsset) {
        createdAssets.push(existingAsset);
        createdAssetIds.push(existingAsset.id);
        continue;
      }
      const dir = job.creativeDirection;
      const asset = this.createAsset(job.workspaceId, {
        name: del.title,
        category: (del.category as any) || "artwork",
        url: latestVer.fileUrl || latestVer.previewUrl,
        mimeType: latestVer.fileType || (del.category === "video" ? "video/mp4" : del.category === "document" ? "application/pdf" : "image/png"),
        size: latestVer.fileSizeBytes || 3200000,
        folderName: "Deliveries",
        projectId: job.projectId,
        releaseId: resolvedReleaseId,
        tags: [
          "delivery",
          "studio",
          job.serviceId,
          `v${latestVer.versionNumber}`,
          ...(dir?.compositionFamilyId ? [`composition:${dir.compositionFamilyId}`] : []),
          ...(dir?.motifTags || []).slice(0, 4),
        ],
        metadata: {
          approved: true,
          deliveryFromJobId: job.id,
          deliverableId: del.id,
          versionNumber: latestVer.versionNumber,
          serviceName: job.serviceName,
          deliveredAt: now,
          ...(resolvedMomentId ? { momentId: resolvedMomentId } : {}),
          ...(resolvedProductId ? { productId: resolvedProductId } : {}),
          ...(resolvedOppKey ? { brandOpportunityKey: resolvedOppKey } : {}),
          ...(resolvedKitId ? { kitId: resolvedKitId } : {}),
          ...(dir?.compositionFamilyId ? { compositionFamilyId: dir.compositionFamilyId } : {}),
          ...(dir?.compositionFamilyName ? { compositionFamilyName: dir.compositionFamilyName } : {}),
          ...(dir?.aspectRatio ? { aspectRatio: dir.aspectRatio } : {}),
        },
      });
      createdAssets.push(asset);
      createdAssetIds.push(asset.id);
    }

    if (resolvedProductId && createdAssetIds.length > 0) {
      const linkedProd = (this.data.products || []).find((p) => p.id === resolvedProductId && p.workspaceId === job.workspaceId);
      if (linkedProd) {
        linkedProd.assetIds = Array.from(new Set([...(linkedProd.assetIds || []), ...createdAssetIds]));
        linkedProd.updatedAt = now;
      }
    }

    job.status = "DELIVERED";
    job.version = (job.version || 1) + 1;
    job.deliveryState = {
      status: "delivered",
      attemptCount,
      lastAttemptAt: now,
      ...(deliveryData.idempotencyKey ? { idempotencyKey: deliveryData.idempotencyKey } : {}),
    };
    job.finalDelivery = {
      deliveredAt: now,
      deliveredBy: deliveryData.deliveredBy,
      deliveredByName: deliveryData.deliveredByName,
      note: deliveryData.note || "Final production assets approved and dispatched to Project & Library.",
      createdAssetIds,
    };
    job.history = job.history || [];
    job.history.unshift({
      id: "evt_" + crypto.randomUUID().substring(0, 8),
      action: "JOB_DELIVERED",
      toStatus: "DELIVERED",
      actorId: deliveryData.deliveredBy,
      actorName: deliveryData.deliveredByName,
      actorRole: "admin",
      visibility: "client",
      note: `Delivered ${createdAssets.length} final asset(s) to Project & Library.`,
      createdAt: now,
    });
    job.updatedAt = now;

    // Sync back to creative_request & linked Release
    const resolvedAssetKey =
      job.releaseAssetKey ||
      req?.releaseAssetKey ||
      extractReleaseAssetKeyFromInput({
        serviceId: job.serviceId,
        serviceName: job.serviceName,
        requestType: req?.requestType,
      });

    if (req) {
      req.lifecycleStatus = "DELIVERED";
      req.status = "completed";
      req.deliverableIds = createdAssetIds;
      req.version = job.version;
      req.updatedAt = now;
    }

    if (resolvedReleaseId) {
      const rel = this.data.releases.find((r) => r.id === resolvedReleaseId && r.workspaceId === job.workspaceId);
      if (rel) {
        const isCover = isCoverArtworkRequest({
          serviceId: job.serviceId,
          serviceName: job.serviceName,
          releaseAssetKey: resolvedAssetKey,
        });
        if (isCover) {
          rel.coverStatus = "delivered";
          const primaryCoverAsset = createdAssets[0];
          if (primaryCoverAsset) {
            rel.coverUrl = primaryCoverAsset.url || rel.coverUrl;
            rel.coverAssetId = primaryCoverAsset.id || rel.coverAssetId;
          }
        }
        if (resolvedAssetKey) {
          rel.assetKitStatus = { ...(rel.assetKitStatus || {}), [resolvedAssetKey]: "Delivered" };
        }
        rel.updatedAt = now;
      }
    }

    this.save();
    return { job, createdAssets };
  }

  // =========================================================================
  // PHASE 7: USER ACCOUNT VERIFICATION, MEMBERSHIP & BILLING PERSISTENCE
  // =========================================================================

  public updateUserProfileSelf(
    userId: string,
    patch: { fullName?: string; avatarUrl?: string }
  ): UserRecord | undefined {
    const user = this.data.users.find((u) => u.id === userId);
    if (!user) return undefined;
    if (patch.fullName !== undefined) user.fullName = patch.fullName.trim();
    if (patch.avatarUrl !== undefined) user.avatarUrl = patch.avatarUrl.trim();
    this.save();
    return user;
  }

  public createEmailVerificationToken(
    userId: string,
    email: string,
    ttlHours = 24
  ): { record: EmailVerificationRecord; rawToken: string } {
    if (!this.data.email_verifications) this.data.email_verifications = [];
    const nowIso = new Date().toISOString();
    // Expire previous pending tokens for this user
    for (const row of this.data.email_verifications) {
      if (row.userId === userId && row.status === "pending") {
        row.status = "expired";
      }
    }
    const rawToken = `kdh_ver_${crypto.randomBytes(16).toString("hex")}`;
    const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
    const record: EmailVerificationRecord = {
      id: "ev_" + crypto.randomUUID().substring(0, 8),
      userId,
      email: email.toLowerCase().trim(),
      tokenHash,
      status: "pending",
      expiresAt: new Date(Date.now() + ttlHours * 3600 * 1000).toISOString(),
      createdAt: nowIso,
    };
    this.data.email_verifications.unshift(record);
    this.save();
    return { record, rawToken };
  }

  public confirmEmailVerificationToken(
    rawToken: string
  ): { ok: boolean; user?: UserRecord; reason?: string } {
    const clean = (rawToken || "").trim();
    if (!clean) return { ok: false, reason: "Verification token is required." };
    const candidateHash = crypto.createHash("sha256").update(clean).digest("hex");
    const candidateBuf = Buffer.from(candidateHash, "hex");
    const list = this.data.email_verifications || [];
    const match = list.find((item) => {
      if (item.status !== "pending") return false;
      try {
        const storedBuf = Buffer.from(item.tokenHash, "hex");
        return storedBuf.length === candidateBuf.length && crypto.timingSafeEqual(storedBuf, candidateBuf);
      } catch {
        return false;
      }
    });
    if (!match) {
      return { ok: false, reason: "Verification token is invalid or has already been used." };
    }
    if (new Date(match.expiresAt).getTime() <= Date.now()) {
      match.status = "expired";
      this.save();
      return { ok: false, reason: "Verification token has expired. Request a fresh token." };
    }
    const nowIso = new Date().toISOString();
    match.status = "verified";
    match.verifiedAt = nowIso;
    const user = this.data.users.find((u) => u.id === match.userId);
    if (user) {
      user.emailVerified = true;
      user.emailVerifiedAt = nowIso;
    }
    this.save();
    return { ok: true, user };
  }

  public createPasswordResetToken(
    email: string,
    ttlMinutes = 30
  ): { issued: boolean; record?: PasswordResetRecord; rawToken?: string; user?: UserRecord } {
    const cleanEmail = (email || "").toLowerCase().trim();
    if (!cleanEmail) return { issued: false };
    const user = this.getUserByEmail(cleanEmail);
    if (!user || user.status === "suspended") {
      return { issued: false };
    }
    if (!this.data.password_resets) this.data.password_resets = [];
    const nowIso = new Date().toISOString();
    for (const row of this.data.password_resets) {
      if (row.userId === user.id && row.status === "pending") {
        row.status = "expired";
      }
    }
    const rawToken = `kdh_rst_${crypto.randomBytes(18).toString("hex")}`;
    const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
    const record: PasswordResetRecord = {
      id: "rst_" + crypto.randomUUID().substring(0, 8),
      userId: user.id,
      email: user.email,
      tokenHash,
      status: "pending",
      expiresAt: new Date(Date.now() + ttlMinutes * 60 * 1000).toISOString(),
      createdAt: nowIso,
    };
    this.data.password_resets.unshift(record);
    this.save();
    return { issued: true, record, rawToken, user };
  }

  public confirmPasswordResetToken(
    rawToken: string,
    newPassword: string
  ): { ok: boolean; user?: UserRecord; reason?: string } {
    const cleanToken = (rawToken || "").trim();
    if (!cleanToken) return { ok: false, reason: "Reset token is required." };
    if (typeof newPassword !== "string" || newPassword.length < 8 || newPassword.length > 256) {
      return { ok: false, reason: "New password must be between 8 and 256 characters." };
    }

    const candidateHash = crypto.createHash("sha256").update(cleanToken).digest("hex");
    const candidateBuf = Buffer.from(candidateHash, "hex");
    const list = this.data.password_resets || [];
    const match = list.find((item) => {
      if (item.status !== "pending") return false;
      try {
        const storedBuf = Buffer.from(item.tokenHash, "hex");
        return storedBuf.length === candidateBuf.length && crypto.timingSafeEqual(storedBuf, candidateBuf);
      } catch {
        return false;
      }
    });

    if (!match) {
      return { ok: false, reason: "Reset token is invalid or has already been used." };
    }
    if (new Date(match.expiresAt).getTime() <= Date.now()) {
      match.status = "expired";
      this.save();
      return { ok: false, reason: "Reset token has expired. Request a new recovery code." };
    }

    const user = this.data.users.find((u) => u.id === match.userId);
    if (!user) {
      return { ok: false, reason: "Account not found." };
    }
    if ((user.systemRole === "super_admin" || user.systemRole === "admin") && newPassword.length < 12) {
      return { ok: false, reason: "Staff and owner passwords must be at least 12 characters." };
    }

    const nowIso = new Date().toISOString();
    match.status = "used";
    match.usedAt = nowIso;
    user.passwordHash = hashPassword(newPassword);
    // Revoke all active sessions after password recovery so prior sessions cannot persist
    this.revokeSessionsForUser(user.id);
    this.save();

    if (user.systemRole === "super_admin" || user.systemRole === "admin" || user.systemRole === "support") {
      this.createAdminAuditLog({
        adminUserId: user.id,
        adminEmail: user.email,
        adminName: user.fullName,
        adminRole: user.systemRole,
        action: "STAFF_PASSWORD_RECOVERED",
        targetType: "security",
        targetId: user.id,
        targetName: user.email,
        details: { sessionsRevoked: true },
        result: "success",
      });
    }

    return { ok: true, user };
  }

  public getSubscriptions(workspaceId?: string): SubscriptionRecord[] {
    const all = this.data.subscriptions || [];
    const filtered = workspaceId ? all.filter((s) => s.workspaceId === workspaceId) : [...all];
    return filtered.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  }

  public getSubscriptionByWorkspace(workspaceId: string): SubscriptionRecord | undefined {
    return (this.data.subscriptions || []).find((s) => s.workspaceId === workspaceId);
  }

  public getSubscriptionById(id: string): SubscriptionRecord | undefined {
    return (this.data.subscriptions || []).find((s) => s.id === id);
  }

  public upsertWorkspaceSubscription(
    workspaceId: string,
    patch: Partial<SubscriptionRecord> & { userId?: string }
  ): SubscriptionRecord {
    const ws = this.getWorkspaceById(workspaceId);
    if (!ws) throw new Error("Workspace not found");
    if (!this.data.subscriptions) this.data.subscriptions = [];
    const nowIso = new Date().toISOString();
    const identity = ws.identityType === "brand" ? "brand" : "artist";
    let existing = this.data.subscriptions.find((s) => s.workspaceId === workspaceId);
    if (!existing) {
      const nextTier: "free" | "pro" | "premier" =
        patch.tier === "premier" || patch.planCode === "artist_premier"
          ? "premier"
          : patch.tier === "pro" || patch.planCode === "artist_pro" || patch.planCode === "brand_pro"
          ? "pro"
          : "free";
      existing = {
        id: "sub_" + crypto.randomUUID().substring(0, 8),
        workspaceId,
        userId: patch.userId || ws.ownerId,
        identityType: identity,
        planCode: patch.planCode || getDefaultCanonicalPlan(identity, nextTier),
        tier: nextTier,
        status: patch.status || "inactive",
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      this.data.subscriptions.unshift(existing);
    }

    const { id: _ignoreId, workspaceId: _ignoreWs, createdAt: _ignoreCreated, ...safePatch } = patch as any;
    Object.assign(existing, safePatch, {
      identityType: identity,
      updatedAt: nowIso,
    });

    // Keep workspace.settings.membershipTier aligned with evaluated state
    const evaluated = evaluateSubscriptionEntitlementState({
      workspaceId,
      identityType: identity,
      legacyMembershipTier: (ws.settings as any)?.membershipTier,
      subscription: existing,
      platformPlanConfigs: this.getPlatformSettings().planConfigs,
    });
    ws.settings = {
      ...(ws.settings || {}),
      membershipTier: evaluated.effectiveTier,
    };
    ws.updatedAt = nowIso;
    this.save();
    return existing;
  }

  public getWorkspaceEntitlements(
    workspaceId: string,
    persistExpirySync = true
  ): EvaluatedEntitlementState | null {
    const ws = this.getWorkspaceById(workspaceId);
    if (!ws) return null;
    const sub = this.getSubscriptionByWorkspace(workspaceId) || null;
    const ps = this.getPlatformSettings();
    const evaluated = evaluateSubscriptionEntitlementState({
      workspaceId,
      identityType: ws.identityType,
      legacyMembershipTier: (ws.settings as any)?.membershipTier,
      subscription: sub,
      platformPlanConfigs: ps.planConfigs,
    });

    if (persistExpirySync) {
      let dirty = false;
      const nowIso = new Date().toISOString();
      if (sub && evaluated.nextStatusIfExpired && sub.status !== evaluated.nextStatusIfExpired) {
        sub.status = evaluated.nextStatusIfExpired;
        sub.tier = "free";
        sub.planCode = evaluated.freePlanCode;
        sub.updatedAt = nowIso;
        dirty = true;
      }
      const rawSettingsTier = (ws.settings as any)?.membershipTier;
      const currentSettingsTier =
        rawSettingsTier === "premier" ? "premier" : rawSettingsTier === "pro" ? "pro" : "free";
      if (currentSettingsTier !== evaluated.effectiveTier) {
        ws.settings = {
          ...(ws.settings || {}),
          membershipTier: evaluated.effectiveTier,
        };
        ws.updatedAt = nowIso;
        dirty = true;
      }
      if (dirty) {
        this.save();
      }
    }

    return evaluated;
  }

  public getWorkspaceUsageMetrics(workspaceId: string): {
    storageBytesUsed: number;
    assetCount: number;
    requestsUsedThisCycle: number;
    activeRequestCount: number;
  } {
    const assets = (this.data.assets || []).filter((a) => a.workspaceId === workspaceId && a.archived !== true);
    let storageBytesUsed = 0;
    for (const asset of assets) {
      const declared = Number(asset.size || 0);
      if (declared > 0) {
        storageBytesUsed += declared;
      } else if (typeof asset.url === "string" && asset.url.startsWith("data:")) {
        storageBytesUsed += Math.round(asset.url.length * 0.75);
      }
    }

    const thirtyDaysAgo = Date.now() - 30 * 24 * 60 * 60 * 1000;
    const creativeReqs = (this.data.creative_requests || []).filter((r) => r.workspaceId === workspaceId);
    const studioReqs = (this.data.studio_requests || []).filter((r) => r.workspaceId === workspaceId);
    const recentCreative = creativeReqs.filter(
      (r) => new Date(r.createdAt).getTime() >= thirtyDaysAgo && r.lifecycleStatus !== "CANCELLED"
    );
    const recentStudio = studioReqs.filter(
      (r) => new Date(r.createdAt).getTime() >= thirtyDaysAgo && r.status !== "CANCELLED"
    );
    const activeRequests = creativeReqs.filter(
      (r) => !["COMPLETED", "DELIVERED", "CANCELLED"].includes(String(r.lifecycleStatus || "").toUpperCase())
    );

    return {
      storageBytesUsed,
      assetCount: assets.length,
      requestsUsedThisCycle: recentCreative.length + recentStudio.length,
      activeRequestCount: activeRequests.length,
    };
  }

  public getPaymentTransactions(workspaceId?: string): PaymentTransactionRecord[] {
    const all = this.data.payment_transactions || [];
    const filtered = workspaceId ? all.filter((t) => t.workspaceId === workspaceId) : [...all];
    return filtered.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  public getPaymentTransactionById(id: string): PaymentTransactionRecord | undefined {
    return (this.data.payment_transactions || []).find((t) => t.id === id);
  }

  public getPaymentTransactionByReference(reference: string): PaymentTransactionRecord | undefined {
    const clean = (reference || "").trim();
    if (!clean) return undefined;
    return (this.data.payment_transactions || []).find((t) => t.reference === clean);
  }

  public createPaymentTransaction(
    input: Omit<PaymentTransactionRecord, "id" | "createdAt" | "updatedAt">
  ): PaymentTransactionRecord {
    if (!this.data.payment_transactions) this.data.payment_transactions = [];
    const nowIso = new Date().toISOString();
    const tx: PaymentTransactionRecord = {
      ...input,
      id: "ptx_" + crypto.randomUUID().substring(0, 8),
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    this.data.payment_transactions.unshift(tx);
    this.save();
    return tx;
  }

  public updatePaymentTransaction(
    id: string,
    patch: Partial<PaymentTransactionRecord>
  ): PaymentTransactionRecord | undefined {
    const tx = this.getPaymentTransactionById(id);
    if (!tx) return undefined;
    const { id: _ignoreId, createdAt: _ignoreCreated, ...safe } = patch as any;
    Object.assign(tx, safe, { updatedAt: new Date().toISOString() });
    this.save();
    return tx;
  }

  public getBillingWebhookEvent(
    provider: PaymentProviderId,
    eventId: string
  ): BillingWebhookEventRecord | undefined {
    return (this.data.billing_webhook_events || []).find(
      (e) => e.provider === provider && e.eventId === eventId
    );
  }

  public recordBillingWebhookEvent(
    input: Omit<BillingWebhookEventRecord, "id" | "receivedAt">
  ): BillingWebhookEventRecord {
    if (!this.data.billing_webhook_events) this.data.billing_webhook_events = [];
    const rec: BillingWebhookEventRecord = {
      ...input,
      id: "bwh_" + crypto.randomUUID().substring(0, 8),
      receivedAt: new Date().toISOString(),
    };
    this.data.billing_webhook_events.unshift(rec);
    this.save();
    return rec;
  }

  public getBillingWebhookEvents(limit = 60): BillingWebhookEventRecord[] {
    const all = this.data.billing_webhook_events || [];
    return [...all]
      .sort((a, b) => new Date(b.receivedAt).getTime() - new Date(a.receivedAt).getTime())
      .slice(0, Math.max(1, limit));
  }

  public findSubscriptionByProviderHint(hints: {
    subscriptionCode?: string;
    customerId?: string;
    workspaceId?: string;
    provider?: PaymentProviderId;
  }): SubscriptionRecord | undefined {
    const subs = this.data.subscriptions || [];
    const subCode = (hints.subscriptionCode || "").trim();
    const custId = (hints.customerId || "").trim();
    const wsId = (hints.workspaceId || "").trim();

    if (subCode) {
      const bySubCode = subs.find(
        (s) =>
          s.providerSubscriptionCode === subCode &&
          (!hints.provider || !s.provider || s.provider === hints.provider)
      );
      if (bySubCode) return bySubCode;
    }
    if (custId) {
      const byCustomer = subs.find(
        (s) =>
          s.providerCustomerId === custId &&
          (!hints.provider || !s.provider || s.provider === hints.provider)
      );
      if (byCustomer) return byCustomer;
    }
    if (wsId) {
      return this.getSubscriptionByWorkspace(wsId);
    }
    return undefined;
  }

  public createBillingAuditLog(
    input: Omit<BillingAuditLogRecord, "id" | "createdAt">
  ): BillingAuditLogRecord {
    if (!this.data.billing_audit_logs) this.data.billing_audit_logs = [];
    const entry: BillingAuditLogRecord = {
      ...input,
      id: "baud_" + crypto.randomUUID().substring(0, 8),
      createdAt: new Date().toISOString(),
    };
    this.data.billing_audit_logs.unshift(entry);
    this.save();
    return entry;
  }

  public getBillingAuditLogs(workspaceId?: string): BillingAuditLogRecord[] {
    const all = this.data.billing_audit_logs || [];
    const filtered = workspaceId ? all.filter((l) => l.workspaceId === workspaceId) : [...all];
    return filtered.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  public recordAdminJobApproval(
    jobId: string,
    payload: {
      deliverableId?: string;
      note?: string;
      actor: { id: string; name: string; role: string };
    }
  ): ProductionJobRecord {
    this.ensureProductionJobs();
    const job = this.getProductionJobById(jobId);
    if (!job) throw new Error("Production job not found: " + jobId);
    if (isTerminalJobStatus(job.status)) {
      const err: any = new Error(`Cannot record admin approval when job is '${job.status}'`);
      err.statusCode = 409;
      throw err;
    }
    const now = new Date().toISOString();
    for (const del of job.deliverables || []) {
      if (payload.deliverableId && del.id !== payload.deliverableId) continue;
      for (const ver of del.versions || []) {
        if (ver.versionNumber === del.currentVersionNumber) {
          ver.adminApprovedAt = now;
          ver.adminApprovedBy = payload.actor.id;
          ver.adminApprovedByName = payload.actor.name;
          if (ver.provenanceStage !== "client_approved" && ver.provenanceStage !== "final_delivery") {
            ver.provenanceStage = "admin_approved";
          }
        }
      }
    }
    return this.updateProductionJob(
      job.id,
      {
        adminApproval: {
          approvedAt: now,
          approvedBy: payload.actor.id,
          approvedByName: payload.actor.name,
          ...(payload.note ? { note: payload.note } : {}),
        },
      },
      {
        actor: payload.actor,
        historyAction: "ADMIN_APPROVED_DELIVERABLE",
        historyNote: `Studio Admin (${payload.actor.name}) approved proof quality${payload.note ? `: ${payload.note}` : ""}`,
        visibility: "internal",
      }
    );
  }

  public getBrainExecutionRuns(workspaceId?: string): BrainExecutionRunRecord[] {
    if (!Array.isArray(this.data.brain_execution_runs)) {
      this.data.brain_execution_runs = [];
    }
    const rows = workspaceId
      ? this.data.brain_execution_runs.filter((r) => r.workspaceId === workspaceId)
      : [...this.data.brain_execution_runs];
    return rows.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  public getBrainExecutionRunById(runId: string): BrainExecutionRunRecord | undefined {
    if (!Array.isArray(this.data.brain_execution_runs)) {
      this.data.brain_execution_runs = [];
    }
    return this.data.brain_execution_runs.find((r) => r.id === runId);
  }

  public findBrainExecutionRunByIdempotencyKey(
    workspaceId: string,
    idempotencyKey: string
  ): BrainExecutionRunRecord | undefined {
    if (!idempotencyKey) return undefined;
    if (!Array.isArray(this.data.brain_execution_runs)) {
      this.data.brain_execution_runs = [];
    }
    return this.data.brain_execution_runs.find(
      (r) => r.workspaceId === workspaceId && r.idempotencyKey === idempotencyKey
    );
  }

  public createBrainExecutionRun(
    payload: Omit<BrainExecutionRunRecord, "id" | "createdAt" | "updatedAt">
  ): BrainExecutionRunRecord {
    if (!Array.isArray(this.data.brain_execution_runs)) {
      this.data.brain_execution_runs = [];
    }
    const now = new Date().toISOString();
    const record: BrainExecutionRunRecord = {
      id: "brun_" + crypto.randomUUID().slice(0, 10),
      ...payload,
      createdAt: now,
      updatedAt: now,
    };
    this.data.brain_execution_runs.unshift(record);
    this.save();
    return record;
  }

  public updateBrainExecutionRun(
    runId: string,
    updates: Partial<BrainExecutionRunRecord>
  ): BrainExecutionRunRecord {
    const existing = this.getBrainExecutionRunById(runId);
    if (!existing) throw new Error("Brain execution run not found: " + runId);
    Object.assign(existing, updates, { updatedAt: new Date().toISOString() });
    this.save();
    return existing;
  }

  public recoverInterruptedExecutionRuns(maxAgeMs = 5 * 60 * 1000): {
    recoveredRunsCount: number;
    recoveredPackagesCount: number;
  } {
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const threshold = Math.max(0, Number.isFinite(maxAgeMs) ? maxAgeMs : 0);
    let recoveredRunsCount = 0;
    let recoveredPackagesCount = 0;

    if (Array.isArray(this.data.brain_execution_runs)) {
      for (const run of this.data.brain_execution_runs) {
        if (!run || (run.status !== "running" && run.status !== "queued")) continue;
        const refMs = Date.parse(run.updatedAt || run.createdAt || "") || 0;
        if (nowMs - refMs >= threshold) {
          run.status = "failed";
          run.errorMessage = "Interrupted by server restart during campaign execution";
          run.completedAt = nowIso;
          run.updatedAt = nowIso;
          recoveredRunsCount += 1;
        }
      }
    }

    if (Array.isArray(this.data.releases)) {
      for (const rel of this.data.releases) {
        const pkg = rel?.campaignPackage as any;
        if (!pkg || pkg.status !== "assembling") continue;
        const refMs = Date.parse(pkg.updatedAt || pkg.requestedAt || rel.updatedAt || "") || 0;
        if (nowMs - refMs >= threshold) {
          pkg.status = "failed";
          pkg.lastError = "Interrupted by server restart while assembling campaign package";
          pkg.updatedAt = nowIso;
          rel.updatedAt = nowIso;
          recoveredPackagesCount += 1;
        }
      }
    }

    if (recoveredRunsCount > 0 || recoveredPackagesCount > 0) {
      this.save();
    }

    return { recoveredRunsCount, recoveredPackagesCount };
  }

  // ---------------------------------------------------------------------------
  // Phase 24 — Culture, Creative Radar, Submissions, Challenges, Drops, Native Promotions & Preferences
  // ---------------------------------------------------------------------------
  public getCultureRadarItems(onlyPublic = false): CultureRadarItem[] {
    if (!Array.isArray(this.data.culture_radar_items)) this.data.culture_radar_items = [];
    const nowMs = Date.now();
    const mapped = this.data.culture_radar_items.map((item) => ({
      ...item,
      freshness: computeRadarFreshness(item, nowMs),
    }));
    const list = onlyPublic ? mapped.filter((item) => isRadarPubliclyActive(item, nowMs)) : mapped;
    return list.sort((a, b) => (b.verifiedAt || b.createdAt).localeCompare(a.verifiedAt || a.createdAt));
  }

  public getCultureRadarItemById(id: string): CultureRadarItem | undefined {
    return (this.data.culture_radar_items || []).find((i) => i.id === id);
  }

  public createCultureRadarItem(
    input: Omit<CultureRadarItem, "id" | "createdAt" | "updatedAt">
  ): CultureRadarItem {
    if (!Array.isArray(this.data.culture_radar_items)) this.data.culture_radar_items = [];
    const now = new Date().toISOString();
    const record: CultureRadarItem = {
      id: "rad_" + crypto.randomUUID().slice(0, 8),
      ...input,
      createdAt: now,
      updatedAt: now,
    };
    record.freshness = computeRadarFreshness(record);
    this.data.culture_radar_items.unshift(record);
    this.persist();
    return record;
  }

  public updateCultureRadarItem(
    id: string,
    updates: Partial<Omit<CultureRadarItem, "id" | "createdAt">>
  ): CultureRadarItem | undefined {
    const item = (this.data.culture_radar_items || []).find((i) => i.id === id);
    if (!item) return undefined;
    Object.assign(item, updates, { updatedAt: new Date().toISOString() });
    item.freshness = computeRadarFreshness(item);
    this.persist();
    return item;
  }

  public deleteCultureRadarItem(id: string): boolean {
    const before = (this.data.culture_radar_items || []).length;
    this.data.culture_radar_items = (this.data.culture_radar_items || []).filter((i) => i.id !== id);
    if (this.data.culture_radar_items.length === before) return false;
    this.persist();
    return true;
  }

  public expireStaleRadarItems(): { expiredCount: number } {
    if (!Array.isArray(this.data.culture_radar_items)) return { expiredCount: 0 };
    const nowMs = Date.now();
    let expiredCount = 0;
    for (const item of this.data.culture_radar_items) {
      if (item.status === "active" && item.expiresAt) {
        const expMs = Date.parse(item.expiresAt);
        if (!Number.isNaN(expMs) && expMs <= nowMs) {
          item.status = "expired";
          item.freshness = "expired";
          item.updatedAt = new Date().toISOString();
          expiredCount += 1;
        }
      }
    }
    if (expiredCount > 0) this.persist();
    return { expiredCount };
  }

  public getCultureSubmissions(filters?: { userId?: string; workspaceId?: string }): CultureSubmission[] {
    if (!Array.isArray(this.data.culture_submissions)) this.data.culture_submissions = [];
    let list = [...this.data.culture_submissions];
    if (filters?.userId) list = list.filter((s) => s.userId === filters.userId);
    if (filters?.workspaceId) list = list.filter((s) => s.workspaceId === filters.workspaceId);
    return list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  public getCultureSubmissionById(id: string): CultureSubmission | undefined {
    return (this.data.culture_submissions || []).find((s) => s.id === id);
  }

  public createCultureSubmission(
    input: Omit<CultureSubmission, "id" | "createdAt" | "updatedAt">
  ): CultureSubmission {
    if (!Array.isArray(this.data.culture_submissions)) this.data.culture_submissions = [];
    const now = new Date().toISOString();
    const record: CultureSubmission = {
      id: "sub_" + crypto.randomUUID().slice(0, 8),
      ...input,
      createdAt: now,
      updatedAt: now,
    };
    this.data.culture_submissions.unshift(record);
    this.persist();
    return record;
  }

  public updateCultureSubmission(
    id: string,
    updates: Partial<Omit<CultureSubmission, "id" | "createdAt">>
  ): CultureSubmission | undefined {
    const item = (this.data.culture_submissions || []).find((s) => s.id === id);
    if (!item) return undefined;
    Object.assign(item, updates, { updatedAt: new Date().toISOString() });
    this.persist();
    return item;
  }

  public getCultureChallenges(onlyOpen = false): CultureChallengeBrief[] {
    if (!Array.isArray(this.data.culture_challenges)) this.data.culture_challenges = [];
    const list = onlyOpen
      ? this.data.culture_challenges.filter((c) => c.status === "open" || c.status === "judging")
      : [...this.data.culture_challenges];
    return list.sort((a, b) => Number(b.featured) - Number(a.featured));
  }

  public createCultureChallenge(
    input: Omit<CultureChallengeBrief, "id" | "createdAt" | "updatedAt">
  ): CultureChallengeBrief {
    if (!Array.isArray(this.data.culture_challenges)) this.data.culture_challenges = [];
    const now = new Date().toISOString();
    const record: CultureChallengeBrief = {
      id: "chal_" + crypto.randomUUID().slice(0, 8),
      ...input,
      createdAt: now,
      updatedAt: now,
    };
    this.data.culture_challenges.unshift(record);
    this.persist();
    return record;
  }

  public updateCultureChallenge(
    id: string,
    updates: Partial<Omit<CultureChallengeBrief, "id" | "createdAt">>
  ): CultureChallengeBrief | undefined {
    const item = (this.data.culture_challenges || []).find((c) => c.id === id);
    if (!item) return undefined;
    Object.assign(item, updates, { updatedAt: new Date().toISOString() });
    this.persist();
    return item;
  }

  public getCultureResourceDrops(onlyPublished = false): CultureResourceDrop[] {
    if (!Array.isArray(this.data.culture_resource_drops)) this.data.culture_resource_drops = [];
    const list = onlyPublished
      ? this.data.culture_resource_drops.filter((d) => d.status === "published")
      : [...this.data.culture_resource_drops];
    return list.sort((a, b) => Number(b.featured) - Number(a.featured));
  }

  public getCultureResourceDropById(idOrSlug: string): CultureResourceDrop | undefined {
    return (this.data.culture_resource_drops || []).find(
      (d) => d.id === idOrSlug || d.slug === idOrSlug
    );
  }

  public createCultureResourceDrop(
    input: Omit<CultureResourceDrop, "id" | "downloadCount" | "createdAt" | "updatedAt">
  ): CultureResourceDrop {
    if (!Array.isArray(this.data.culture_resource_drops)) this.data.culture_resource_drops = [];
    const now = new Date().toISOString();
    const record: CultureResourceDrop = {
      id: "drop_" + crypto.randomUUID().slice(0, 8),
      ...input,
      downloadCount: 0,
      createdAt: now,
      updatedAt: now,
    };
    this.data.culture_resource_drops.unshift(record);
    this.persist();
    return record;
  }

  public updateCultureResourceDrop(
    id: string,
    updates: Partial<Omit<CultureResourceDrop, "id" | "createdAt">>
  ): CultureResourceDrop | undefined {
    const item = (this.data.culture_resource_drops || []).find((d) => d.id === id);
    if (!item) return undefined;
    Object.assign(item, updates, { updatedAt: new Date().toISOString() });
    this.persist();
    return item;
  }

  public recordCultureDropDownload(idOrSlug: string): CultureResourceDrop | undefined {
    const item = this.getCultureResourceDropById(idOrSlug);
    if (!item || item.status !== "published") return undefined;
    item.downloadCount = (item.downloadCount || 0) + 1;
    item.updatedAt = new Date().toISOString();
    this.persist();
    return item;
  }

  public getNativePromotions(): NativePromotionCampaign[] {
    if (!Array.isArray(this.data.native_promotions)) this.data.native_promotions = [];
    return [...this.data.native_promotions].sort((a, b) => (b.priority || 0) - (a.priority || 0));
  }

  public getNativePromotionById(id: string): NativePromotionCampaign | undefined {
    return (this.data.native_promotions || []).find((p) => p.id === id);
  }

  public createNativePromotion(
    input: Omit<NativePromotionCampaign, "id" | "createdAt" | "updatedAt">
  ): NativePromotionCampaign {
    if (!Array.isArray(this.data.native_promotions)) this.data.native_promotions = [];
    const now = new Date().toISOString();
    const record: NativePromotionCampaign = {
      id: "promo_" + crypto.randomUUID().slice(0, 8),
      ...input,
      createdAt: now,
      updatedAt: now,
    };
    this.data.native_promotions.unshift(record);
    this.persist();
    return record;
  }

  public updateNativePromotion(
    id: string,
    updates: Partial<Omit<NativePromotionCampaign, "id" | "createdAt">>
  ): NativePromotionCampaign | undefined {
    const item = (this.data.native_promotions || []).find((p) => p.id === id);
    if (!item) return undefined;
    Object.assign(item, updates, { updatedAt: new Date().toISOString() });
    this.persist();
    return item;
  }

  public deleteNativePromotion(id: string): boolean {
    const before = (this.data.native_promotions || []).length;
    this.data.native_promotions = (this.data.native_promotions || []).filter((p) => p.id !== id);
    if (this.data.native_promotions.length === before) return false;
    this.persist();
    return true;
  }

  public getNativePromotionEvents(): NativePromotionEventRecord[] {
    if (!Array.isArray(this.data.native_promotion_events)) this.data.native_promotion_events = [];
    return [...this.data.native_promotion_events];
  }

  public recordNativePromotionEvent(
    input: Omit<NativePromotionEventRecord, "id" | "dayKey" | "createdAt">
  ): NativePromotionEventRecord {
    if (!Array.isArray(this.data.native_promotion_events)) this.data.native_promotion_events = [];
    const now = new Date().toISOString();
    const dayKey = now.slice(0, 10);

    // Prevent noisy duplicate impression rows for the same visitor/campaign/day
    if (input.eventType === "impression") {
      const existing = this.data.native_promotion_events.find(
        (e) =>
          e.campaignId === input.campaignId &&
          e.eventType === "impression" &&
          e.dayKey === dayKey &&
          ((input.userId && e.userId === input.userId) || e.visitorKey === input.visitorKey)
      );
      if (existing) return existing;
    }

    const record: NativePromotionEventRecord = {
      id: "pevt_" + crypto.randomUUID().slice(0, 8),
      ...input,
      dayKey,
      createdAt: now,
    };
    this.data.native_promotion_events.unshift(record);
    // Keep bounded event log in storage (last 15,000 events)
    if (this.data.native_promotion_events.length > 15000) {
      this.data.native_promotion_events = this.data.native_promotion_events.slice(0, 15000);
    }
    this.persist();
    return record;
  }

  public getNewsletterSubscribers(): NewsletterSubscriber[] {
    if (!Array.isArray(this.data.newsletter_subscribers)) this.data.newsletter_subscribers = [];
    return [...this.data.newsletter_subscribers].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  public upsertNewsletterSubscription(input: {
    email: string;
    name?: string;
    frequency?: "weekly" | "biweekly";
    interests?: string[];
    followedFranchises?: any[];
    preferredTrack?: "artist" | "brand" | "all";
  }): NewsletterSubscriber {
    if (!Array.isArray(this.data.newsletter_subscribers)) this.data.newsletter_subscribers = [];
    const normEmail = input.email.trim().toLowerCase();
    const now = new Date().toISOString();
    const existing = this.data.newsletter_subscribers.find((s) => s.email === normEmail);
    if (existing) {
      existing.status = "active";
      if (input.name !== undefined) existing.name = input.name;
      if (input.frequency) existing.frequency = input.frequency;
      if (Array.isArray(input.interests)) existing.interests = input.interests;
      if (Array.isArray(input.followedFranchises)) existing.followedFranchises = input.followedFranchises;
      if (input.preferredTrack) existing.preferredTrack = input.preferredTrack;
      existing.updatedAt = now;
      this.persist();
      return existing;
    }
    const created: NewsletterSubscriber = {
      id: "nws_" + crypto.randomUUID().slice(0, 8),
      email: normEmail,
      name: input.name,
      frequency: input.frequency || "weekly",
      interests: Array.isArray(input.interests) ? input.interests : [],
      followedFranchises: Array.isArray(input.followedFranchises) ? input.followedFranchises : [],
      preferredTrack: input.preferredTrack || "all",
      status: "active",
      unsubscribeToken: generateUnsubscribeToken(),
      createdAt: now,
      updatedAt: now,
    };
    this.data.newsletter_subscribers.unshift(created);
    this.persist();
    return created;
  }

  public unsubscribeNewsletterByEmailOrToken(params: { email?: string; token?: string }): NewsletterSubscriber | undefined {
    if (!Array.isArray(this.data.newsletter_subscribers)) return undefined;
    const sub = this.data.newsletter_subscribers.find(
      (s) =>
        (params.token && s.unsubscribeToken === params.token) ||
        (params.email && s.email === params.email.trim().toLowerCase())
    );
    if (!sub) return undefined;
    sub.status = "unsubscribed";
    sub.updatedAt = new Date().toISOString();
    this.persist();
    return sub;
  }

  public getUserCulturePreferences(userId: string): UserCulturePreferences {
    if (!Array.isArray(this.data.user_culture_preferences)) this.data.user_culture_preferences = [];
    const existing = this.data.user_culture_preferences.find((p) => p.userId === userId);
    if (existing) return existing;
    return {
      id: `ucp_${userId}`,
      userId,
      savedArticleSlugs: [],
      savedDropIds: [],
      savedRadarIds: [],
      followedFranchises: [],
      followedCategories: [],
      weeklyDigestOptIn: false,
      digestFrequency: "weekly",
      updatedAt: new Date().toISOString(),
    };
  }

  public updateUserCulturePreferences(
    userId: string,
    patch: Partial<Omit<UserCulturePreferences, "id" | "userId">>
  ): UserCulturePreferences {
    if (!Array.isArray(this.data.user_culture_preferences)) this.data.user_culture_preferences = [];
    let existing = this.data.user_culture_preferences.find((p) => p.userId === userId);
    const now = new Date().toISOString();
    if (!existing) {
      existing = {
        id: "ucp_" + crypto.randomUUID().slice(0, 8),
        userId,
        savedArticleSlugs: [],
        savedDropIds: [],
        savedRadarIds: [],
        followedFranchises: [],
        followedCategories: [],
        weeklyDigestOptIn: false,
        digestFrequency: "weekly",
        updatedAt: now,
      };
      this.data.user_culture_preferences.push(existing);
    }
    if (Array.isArray(patch.savedArticleSlugs)) existing.savedArticleSlugs = Array.from(new Set(patch.savedArticleSlugs)).slice(0, 100);
    if (Array.isArray(patch.savedDropIds)) existing.savedDropIds = Array.from(new Set(patch.savedDropIds)).slice(0, 100);
    if (Array.isArray(patch.savedRadarIds)) existing.savedRadarIds = Array.from(new Set(patch.savedRadarIds)).slice(0, 100);
    if (Array.isArray(patch.followedFranchises)) existing.followedFranchises = Array.from(new Set(patch.followedFranchises)).slice(0, 10);
    if (Array.isArray(patch.followedCategories)) existing.followedCategories = Array.from(new Set(patch.followedCategories)).slice(0, 20);
    if (typeof patch.weeklyDigestOptIn === "boolean") existing.weeklyDigestOptIn = patch.weeklyDigestOptIn;
    if (patch.digestFrequency === "weekly" || patch.digestFrequency === "biweekly") existing.digestFrequency = patch.digestFrequency;
    existing.updatedAt = now;
    this.persist();
    return existing;
  }

  // ===========================================================================
  // PHASE 25 — ONBOARDING DRAFTS, LIFECYCLE INTELLIGENCE & RETENTION
  // ===========================================================================

  public getOnboardingDraft(userId: string, workspaceId?: string): OnboardingDraftRecord | null {
    if (!Array.isArray(this.data.onboarding_drafts)) this.data.onboarding_drafts = [];
    if (workspaceId) {
      const exact = this.data.onboarding_drafts.find(
        (d) => d.userId === userId && d.workspaceId === workspaceId
      );
      if (exact) return exact;
    }
    return (
      this.data.onboarding_drafts.find((d) => d.userId === userId && !d.completed) ||
      this.data.onboarding_drafts.find((d) => d.userId === userId) ||
      null
    );
  }

  public saveOnboardingDraft(params: {
    userId: string;
    workspaceId?: string;
    identityType: IdentityType;
    currentStep?: number;
    skipped?: boolean;
    fields?: Record<string, any>;
    pendingHandoff?: PendingPublicHandoff | null;
  }): OnboardingDraftRecord {
    if (!Array.isArray(this.data.onboarding_drafts)) this.data.onboarding_drafts = [];
    const now = new Date().toISOString();
    let draft = params.workspaceId
      ? this.data.onboarding_drafts.find(
          (d) => d.userId === params.userId && d.workspaceId === params.workspaceId
        )
      : this.data.onboarding_drafts.find((d) => d.userId === params.userId && !d.completed);

    if (!draft) {
      draft = {
        id: "onbd_" + crypto.randomUUID().slice(0, 8),
        userId: params.userId,
        workspaceId: params.workspaceId,
        identityType: params.identityType,
        currentStep: Math.max(1, Math.min(4, Number(params.currentStep || 1))),
        skipped: Boolean(params.skipped),
        skippedAt: params.skipped ? now : undefined,
        completed: false,
        fields: params.fields && typeof params.fields === "object" ? { ...params.fields } : {},
        pendingHandoff: params.pendingHandoff ?? null,
        createdAt: now,
        updatedAt: now,
      };
      this.data.onboarding_drafts.unshift(draft);
    } else {
      draft.workspaceId = params.workspaceId || draft.workspaceId;
      draft.identityType = params.identityType || draft.identityType;
      if (typeof params.currentStep === "number" && Number.isFinite(params.currentStep)) {
        draft.currentStep = Math.max(1, Math.min(4, Math.round(params.currentStep)));
      }
      if (typeof params.skipped === "boolean") {
        draft.skipped = params.skipped;
        draft.skippedAt = params.skipped ? draft.skippedAt || now : undefined;
      }
      if (params.fields && typeof params.fields === "object") {
        draft.fields = { ...(draft.fields || {}), ...params.fields };
      }
      if (params.pendingHandoff !== undefined) {
        draft.pendingHandoff = params.pendingHandoff;
      }
      draft.updatedAt = now;
    }

    if (draft.workspaceId) {
      const ws = this.getWorkspaceById(draft.workspaceId);
      if (ws && ws.ownerId === params.userId) {
        ws.settings = {
          ...(ws.settings || {}),
          onboardingStep: draft.currentStep,
          onboardingSkipped: Boolean(draft.skipped),
          ...(draft.skipped ? { onboardingSkippedAt: draft.skippedAt || now } : {}),
        };
        ws.updatedAt = now;
      }
    }

    this.persist();
    return draft;
  }

  public markOnboardingDraftCompleted(userId: string, workspaceId?: string): void {
    if (!Array.isArray(this.data.onboarding_drafts)) return;
    const now = new Date().toISOString();
    let changed = false;
    for (const draft of this.data.onboarding_drafts) {
      if (draft.userId !== userId) continue;
      if (workspaceId && draft.workspaceId && draft.workspaceId !== workspaceId) continue;
      draft.workspaceId = workspaceId || draft.workspaceId;
      draft.completed = true;
      draft.skipped = false;
      draft.completedAt = now;
      draft.updatedAt = now;
      changed = true;
    }
    if (changed) this.persist();
  }

  public skipOnboarding(params: {
    userId: string;
    workspaceId?: string;
    identityType: IdentityType;
    currentStep?: number;
    fields?: Record<string, any>;
  }): OnboardingDraftRecord {
    const draft = this.saveOnboardingDraft({
      userId: params.userId,
      workspaceId: params.workspaceId,
      identityType: params.identityType,
      currentStep: params.currentStep || 1,
      skipped: true,
      fields: params.fields,
    });
    if (draft.workspaceId) {
      this.recordLifecycleEvent({
        userId: params.userId,
        workspaceId: draft.workspaceId,
        identityType: params.identityType,
        eventType: "onboarding.skipped",
        source: "onboarding",
        idempotencyKey: `onb_skip:${draft.workspaceId}:${draft.currentStep}`,
        entityType: "workspace",
        entityId: draft.workspaceId,
        payload: { currentStep: draft.currentStep },
      });
      this.evaluateAndPersistWorkspaceLifecycle(draft.workspaceId, params.userId);
    }
    return draft;
  }

  public recordLifecycleEvent(params: {
    userId: string;
    workspaceId?: string;
    identityType?: IdentityType;
    eventType: string;
    source?: string;
    idempotencyKey: string;
    entityType?: string;
    entityId?: string;
    attribution?: LifecycleAttributionContext;
    payload?: Record<string, any>;
  }): { event: LifecycleEventRecord; deduplicated: boolean } {
    if (!Array.isArray(this.data.lifecycle_events)) this.data.lifecycle_events = [];
    const cleanKey = (params.idempotencyKey || "").trim();
    if (cleanKey) {
      const existing = this.data.lifecycle_events.find((e) => e.idempotencyKey === cleanKey);
      if (existing) {
        return { event: existing, deduplicated: true };
      }
    }

    const now = new Date().toISOString();
    const record: LifecycleEventRecord = {
      id: "lce_" + crypto.randomUUID().slice(0, 8),
      workspaceId: params.workspaceId,
      userId: params.userId,
      identityType: params.identityType,
      eventType: String(params.eventType || "workspace.activity").slice(0, 80),
      source: params.source ? String(params.source).slice(0, 80) : undefined,
      idempotencyKey: cleanKey || `lce_${crypto.randomUUID()}`,
      entityType: params.entityType,
      entityId: params.entityId,
      attribution: params.attribution,
      payload: params.payload,
      status: "processed",
      attempts: 1,
      createdAt: now,
      processedAt: now,
    };

    this.data.lifecycle_events.unshift(record);
    if (this.data.lifecycle_events.length > 5000) {
      this.data.lifecycle_events = this.data.lifecycle_events.slice(0, 5000);
    }
    this.persist();
    return { event: record, deduplicated: false };
  }

  public getLifecycleState(workspaceId: string): LifecycleStateRecord | null {
    if (!Array.isArray(this.data.lifecycle_states)) this.data.lifecycle_states = [];
    return this.data.lifecycle_states.find((s) => s.workspaceId === workspaceId) || null;
  }

  public getGuidanceDismissals(workspaceId: string, userId: string): GuidanceDismissalRecord[] {
    if (!Array.isArray(this.data.guidance_dismissals)) this.data.guidance_dismissals = [];
    return this.data.guidance_dismissals.filter(
      (d) => d.workspaceId === workspaceId && d.userId === userId
    );
  }

  public dismissGuidance(params: {
    workspaceId: string;
    userId: string;
    guidanceId: string;
    action: "dismissed" | "snoozed" | "completed";
    snoozeDays?: number;
    reason?: string;
  }): GuidanceDismissalRecord {
    if (!Array.isArray(this.data.guidance_dismissals)) this.data.guidance_dismissals = [];
    const now = new Date();
    const nowIso = now.toISOString();
    const snoozeUntil =
      params.action === "snoozed"
        ? new Date(now.getTime() + Math.max(1, Math.min(30, params.snoozeDays || 7)) * 86400000).toISOString()
        : undefined;
    let existing = this.data.guidance_dismissals.find(
      (d) =>
        d.workspaceId === params.workspaceId &&
        d.userId === params.userId &&
        d.guidanceId === params.guidanceId
    );
    if (!existing) {
      existing = {
        id: "gd_" + crypto.randomUUID().slice(0, 8),
        workspaceId: params.workspaceId,
        userId: params.userId,
        guidanceId: params.guidanceId,
        action: params.action,
        snoozeUntil,
        reason: params.reason,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      this.data.guidance_dismissals.unshift(existing);
    } else {
      existing.action = params.action;
      existing.snoozeUntil = snoozeUntil;
      existing.reason = params.reason ?? existing.reason;
      existing.updatedAt = nowIso;
    }
    this.persist();
    return existing;
  }

  public evaluateAndPersistWorkspaceLifecycle(
    workspaceId: string,
    actingUserId?: string,
    now?: Date
  ): LifecycleWorkspaceSummary | null {
    const ws = this.getWorkspaceById(workspaceId);
    if (!ws) return null;
    const ownerOrActorId = actingUserId || ws.ownerId;
    const user = this.getUserById(ownerOrActorId) || null;
    const entitlements = this.getWorkspaceEntitlements(workspaceId, true);
    if (!entitlements) return null;

    if (!Array.isArray(this.data.lifecycle_states)) this.data.lifecycle_states = [];
    const existingState = this.getLifecycleState(workspaceId);
    const onboardingDraft = this.getOnboardingDraft(ws.ownerId, workspaceId);

    const summary = buildWorkspaceLifecycleSummary({
      workspace: ws,
      user,
      onboardingDraft,
      existingState,
      artistDna: ws.identityType === "artist" ? this.getArtistDNA(workspaceId) : null,
      brandDna: ws.identityType === "brand" ? this.getBrandDNA(workspaceId) : null,
      brandCore: ws.identityType === "brand" ? this.getBrandCore(workspaceId) || null : null,
      releases: ws.identityType === "artist" ? this.getReleases(workspaceId) : [],
      projects: this.getProjects(workspaceId),
      creativeRequests: this.getCreativeRequests(workspaceId),
      productionJobs: this.getProductionJobs(workspaceId),
      assets: this.getAssets(workspaceId),
      generatedDocuments: this.getGeneratedDocuments(workspaceId),
      memoryItems: this.getCreativeMemoryItems(workspaceId),
      brandCreativeProjects: ws.identityType === "brand" ? this.getBrandCreativeProjects(workspaceId) : [],
      culturePrefs: this.getUserCulturePreferences(ownerOrActorId),
      entitlements,
      usageMetrics: this.getWorkspaceUsageMetrics(workspaceId),
      dismissals: this.getGuidanceDismissals(workspaceId, ownerOrActorId),
      publishedPosts: this.getCmsBlogPosts(true),
      publishedDrops: this.getCultureResourceDrops(true),
      lifecycleEvents: (this.data.lifecycle_events || []).filter((e) => e.workspaceId === workspaceId),
      now,
    });

    const idx = this.data.lifecycle_states.findIndex((s) => s.workspaceId === workspaceId);
    if (idx === -1) {
      this.data.lifecycle_states.unshift(summary.lifecycle);
    } else {
      this.data.lifecycle_states[idx] = summary.lifecycle;
    }

    // Emit idempotent activation milestone event first time workspace reaches activation
    if (summary.lifecycle.isActivated && !existingState?.isActivated) {
      this.recordLifecycleEvent({
        userId: ws.ownerId,
        workspaceId,
        identityType: ws.identityType,
        eventType: "workspace.activated",
        source: "lifecycle_engine",
        idempotencyKey: `ws_activated:${workspaceId}`,
        entityType: "workspace",
        entityId: workspaceId,
        payload: { activationScore: summary.activation.score },
      });
    }

    this.persist();
    return summary;
  }

  public applyPublicHandoffToWorkspace(
    workspaceId: string,
    userId: string,
    handoff: PendingPublicHandoff
  ): {
    applied: boolean;
    savedEntityType?: string;
    savedEntityId?: string;
    culturePrefsUpdated: boolean;
    alreadyApplied?: boolean;
  } {
    const ws = this.getWorkspaceById(workspaceId);
    if (!ws) throw new Error("Workspace not found");

    const handoffKey = `handoff:${workspaceId}:${handoff.toolId || "culture"}:${handoff.createdAt || "once"}`;
    if ((this.data.lifecycle_events || []).some((e) => e.idempotencyKey === handoffKey)) {
      return { applied: false, culturePrefsUpdated: false, alreadyApplied: true };
    }

    let culturePrefsUpdated = false;
    if (
      (Array.isArray(handoff.savedArticleSlugs) && handoff.savedArticleSlugs.length > 0) ||
      (Array.isArray(handoff.savedDropIds) && handoff.savedDropIds.length > 0) ||
      (Array.isArray(handoff.savedRadarIds) && handoff.savedRadarIds.length > 0) ||
      (Array.isArray(handoff.followedFranchises) && handoff.followedFranchises.length > 0)
    ) {
      const current = this.getUserCulturePreferences(userId);
      this.updateUserCulturePreferences(userId, {
        savedArticleSlugs: Array.from(
          new Set([...(current.savedArticleSlugs || []), ...(handoff.savedArticleSlugs || [])])
        ),
        savedDropIds: Array.from(
          new Set([...(current.savedDropIds || []), ...(handoff.savedDropIds || [])])
        ),
        savedRadarIds: Array.from(
          new Set([...(current.savedRadarIds || []), ...(handoff.savedRadarIds || [])])
        ),
        followedFranchises: Array.from(
          new Set([...(current.followedFranchises || []), ...(handoff.followedFranchises || [])])
        ) as any,
      });
      culturePrefsUpdated = true;
    }

    let savedEntityType: string | undefined;
    let savedEntityId: string | undefined;

    if (handoff.toolId) {
      const result = evaluateCultureInteractiveTool(handoff.toolId, handoff.toolInput || {});
      const entityHint = result.workspaceSavePayload.entityHint;
      if (entityHint === "release" && ws.identityType === "artist") {
        const artistDna = this.getArtistDNA(workspaceId);
        const rel = this.createRelease(workspaceId, {
          title: result.workspaceSavePayload.title,
          artistName: artistDna?.stageName || artistDna?.artistName || ws.name,
          releaseType: "single",
          genre: artistDna?.genre || ws.genreOrNiche || "Contemporary",
          releaseDate: new Date(Date.now() + 30 * 86400000).toISOString().split("T")[0],
          status: "planning",
          targetPlatforms: artistDna?.platforms?.length ? artistDna.platforms : ["Spotify", "Apple Music", "Instagram", "TikTok"],
          phases: [],
          checklist: [],
          narrative: result.workspaceSavePayload.summary,
        });
        savedEntityType = "release";
        savedEntityId = rel.id;
      } else if (entityHint === "project") {
        const proj = this.createProject(workspaceId, {
          title: result.workspaceSavePayload.title,
          description: result.workspaceSavePayload.summary,
          category: ws.identityType === "brand" ? "Brand Campaign" : "Release Campaign",
          status: "planning",
          priority: "medium",
          budget: 0,
          currency: "USD",
          deadline: new Date(Date.now() + 30 * 86400000).toISOString().split("T")[0],
          tags: ["culture-tool", handoff.toolId],
          tasks: result.workspaceSavePayload.items.slice(0, 6).map((item, idx) => ({
            id: `tsk_ho_${idx}_${Date.now()}`,
            text: item,
            completed: false,
            priority: idx === 0 ? "high" : "medium",
          })),
        });
        savedEntityType = "project";
        savedEntityId = proj.id;
      } else {
        const mem = this.createCreativeMemoryItem(workspaceId, {
          category: "strategy",
          scope: "workspace",
          title: result.workspaceSavePayload.title,
          content: `${result.summary}\n\n${result.exportMarkdown}`,
          tags: ["culture-tool", "handoff", handoff.toolId],
          confidence: 95,
          source: "user_explicit",
          status: "active",
          isPinned: true,
        });
        savedEntityType = "creative_memory";
        savedEntityId = mem.id;
      }
    }

    this.recordLifecycleEvent({
      userId,
      workspaceId,
      identityType: ws.identityType,
      eventType: "public_handoff.applied",
      source: handoff.source || "kh_culture",
      idempotencyKey: handoffKey,
      entityType: savedEntityType,
      entityId: savedEntityId,
      attribution: {
        channel: handoff.source || "kh_culture",
        toolId: handoff.toolId,
        cultureSlug: handoff.cultureSlug,
        promotionId: handoff.promotionId,
      },
      payload: {
        culturePrefsUpdated,
        savedEntityType,
      },
    });
    this.evaluateAndPersistWorkspaceLifecycle(workspaceId, userId);

    return {
      applied: true,
      savedEntityType,
      savedEntityId,
      culturePrefsUpdated,
    };
  }

  public getMembershipDiscovery(workspaceId: string): MembershipDiscoverySummary | null {
    const ws = this.getWorkspaceById(workspaceId);
    if (!ws) return null;
    const entitlements = this.getWorkspaceEntitlements(workspaceId, true);
    if (!entitlements) return null;
    const usage = this.getWorkspaceUsageMetrics(workspaceId);
    const creativeUsage =
      ws.identityType === "brand"
        ? this.getBrandCreativeUsageMetrics(workspaceId)
        : this.getArtistArtworkUsageMetrics(workspaceId);
    return buildMembershipDiscoverySummary({
      workspaceId,
      identityType: ws.identityType,
      entitlements,
      usageMetrics: {
        storageBytesUsed: usage.storageBytesUsed,
        requestsUsedThisCycle: usage.requestsUsedThisCycle,
        generationsUsed: creativeUsage?.generationsUsedThisCycle || 0,
        exportsUsed: creativeUsage?.exportsUsedThisCycle || 0,
      },
      platformPlanConfigs: this.getPlatformSettings().planConfigs,
    });
  }

  public getAdminLifecycleOverview(outboxHealth: {
    providerReadiness: string;
    activeProvider: string;
    workerActive: boolean;
    stats: {
      totalOutbox: number;
      delivered: number;
      failed: number;
      deadLetter: number;
      pending: number;
      disabled: number;
    };
  }): AdminLifecycleOverview {
    const workspaces = this.data.workspaces || [];
    const optedOutWorkspaces = workspaces.filter((w) => {
      const prefs = this.getWorkspaceNotificationPreferences(w.id);
      return Boolean(prefs.unsubscribedAt || prefs.quietMode || (!prefs.lifecycleUpdates && !prefs.emailNotifications));
    }).length;

    return buildAdminLifecycleOverview({
      users: this.data.users || [],
      workspaces,
      lifecycleStates: this.data.lifecycle_states || [],
      lifecycleEvents: this.data.lifecycle_events || [],
      onboardingDrafts: this.data.onboarding_drafts || [],
      subscriptions: this.data.subscriptions || [],
      releases: this.data.releases || [],
      projects: this.data.projects || [],
      creativeRequests: this.data.creative_requests || [],
      generatedDocuments: this.data.generated_documents || [],
      brandCreativeProjects: this.data.brand_creative_projects || [],
      outboxHealth,
      optedOutWorkspaces,
    });
  }

  // --- Connected Music Connections & Audit Events ---
  public getConnectedMusicConnections(workspaceId: string): ConnectedMusicConnectionRecord[] {
    if (!Array.isArray(this.data.connected_music_connections)) {
      this.data.connected_music_connections = [];
    }
    return this.data.connected_music_connections
      .filter((c) => c.workspaceId === workspaceId)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  public getConnectedMusicConnection(
    workspaceId: string,
    provider: ConnectedMusicProviderId
  ): ConnectedMusicConnectionRecord | undefined {
    if (!Array.isArray(this.data.connected_music_connections)) {
      this.data.connected_music_connections = [];
    }
    return this.data.connected_music_connections.find(
      (c) => c.workspaceId === workspaceId && c.provider === provider
    );
  }

  public getAllConnectedMusicConnections(): ConnectedMusicConnectionRecord[] {
    return this.data.connected_music_connections || [];
  }

  public upsertConnectedMusicConnection(
    workspaceId: string,
    provider: ConnectedMusicProviderId,
    record: Omit<ConnectedMusicConnectionRecord, "id" | "workspaceId" | "provider" | "createdAt" | "updatedAt"> & {
      id?: string;
    }
  ): ConnectedMusicConnectionRecord {
    if (!Array.isArray(this.data.connected_music_connections)) {
      this.data.connected_music_connections = [];
    }
    const now = new Date().toISOString();
    const existingIdx = this.data.connected_music_connections.findIndex(
      (c) => c.workspaceId === workspaceId && c.provider === provider
    );
    if (existingIdx >= 0) {
      const existing = this.data.connected_music_connections[existingIdx];
      const next: ConnectedMusicConnectionRecord = {
        ...existing,
        ...record,
        id: existing.id,
        workspaceId,
        provider,
        createdAt: existing.createdAt,
        updatedAt: now,
      };
      for (const key of [
        "encryptedPayload",
        "tokenExpiresAt",
        "lastErrorCode",
        "lastErrorMessage",
      ] as const) {
        if (record[key] === undefined && key in record) {
          delete (next as any)[key];
        }
      }
      this.data.connected_music_connections[existingIdx] = next;
      this.persist();
      return next;
    }

    const created: ConnectedMusicConnectionRecord = {
      id: record.id || `cmc_${provider}_${crypto.randomUUID().slice(0, 8)}`,
      workspaceId,
      provider,
      ...record,
      createdAt: now,
      updatedAt: now,
    };
    this.data.connected_music_connections.unshift(created);
    this.persist();
    return created;
  }

  public recordConnectedMusicEvent(
    event: Omit<ConnectedMusicEventRecord, "id" | "createdAt">
  ): ConnectedMusicEventRecord {
    if (!Array.isArray(this.data.connected_music_events)) {
      this.data.connected_music_events = [];
    }
    const item: ConnectedMusicEventRecord = {
      id: `cme_${crypto.randomUUID().slice(0, 10)}`,
      ...event,
      createdAt: new Date().toISOString(),
    };
    this.data.connected_music_events.unshift(item);
    if (this.data.connected_music_events.length > 2000) {
      this.data.connected_music_events = this.data.connected_music_events.slice(0, 2000);
    }
    this.persist();
    return item;
  }

  public getConnectedMusicEvents(workspaceId?: string, limit = 50): ConnectedMusicEventRecord[] {
    const items = this.data.connected_music_events || [];
    const filtered = workspaceId ? items.filter((e) => e.workspaceId === workspaceId) : items;
    return filtered.slice(0, limit);
  }

  // --- Centralized Music Intelligence Identities, Config & Audit ---
  public getMusicIntelligenceConfig(): MusicIntelligenceConfigRecord {
    const saved = this.getPlatformSettings().musicIntelligenceConfig;
    const rawTtl = Number(saved?.cacheTtlMinutes);
    return {
      capabilities: {
        artistMatching: saved?.capabilities?.artistMatching !== false,
        releaseVerification: saved?.capabilities?.releaseVerification !== false,
        playlistDiscovery: saved?.capabilities?.playlistDiscovery !== false,
        epkPromotionContext: saved?.capabilities?.epkPromotionContext !== false,
      },
      providers: {
        spotify: saved?.providers?.spotify !== false,
        apple_music: saved?.providers?.apple_music !== false,
        youtube_music: saved?.providers?.youtube_music !== false,
      },
      cacheTtlMinutes:
        Number.isFinite(rawTtl) && rawTtl >= 1 && rawTtl <= 1440 ? Math.floor(rawTtl) : 60,
      ...(saved?.updatedAt ? { updatedAt: saved.updatedAt } : {}),
      ...(saved?.updatedBy ? { updatedBy: saved.updatedBy } : {}),
    };
  }

  public updateMusicIntelligenceConfig(
    updates: Partial<MusicIntelligenceConfigRecord>,
    updatedBy?: string
  ): MusicIntelligenceConfigRecord {
    const current = this.getMusicIntelligenceConfig();
    const next: MusicIntelligenceConfigRecord = {
      capabilities: {
        artistMatching:
          updates.capabilities?.artistMatching !== undefined
            ? Boolean(updates.capabilities.artistMatching)
            : current.capabilities.artistMatching,
        releaseVerification:
          updates.capabilities?.releaseVerification !== undefined
            ? Boolean(updates.capabilities.releaseVerification)
            : current.capabilities.releaseVerification,
        playlistDiscovery:
          updates.capabilities?.playlistDiscovery !== undefined
            ? Boolean(updates.capabilities.playlistDiscovery)
            : current.capabilities.playlistDiscovery,
        epkPromotionContext:
          updates.capabilities?.epkPromotionContext !== undefined
            ? Boolean(updates.capabilities.epkPromotionContext)
            : current.capabilities.epkPromotionContext,
      },
      providers: {
        spotify:
          updates.providers?.spotify !== undefined
            ? Boolean(updates.providers.spotify)
            : current.providers.spotify,
        apple_music:
          updates.providers?.apple_music !== undefined
            ? Boolean(updates.providers.apple_music)
            : current.providers.apple_music,
        youtube_music:
          updates.providers?.youtube_music !== undefined
            ? Boolean(updates.providers.youtube_music)
            : current.providers.youtube_music,
      },
      cacheTtlMinutes:
        updates.cacheTtlMinutes !== undefined && Number.isFinite(Number(updates.cacheTtlMinutes))
          ? Math.max(1, Math.min(1440, Math.floor(Number(updates.cacheTtlMinutes))))
          : current.cacheTtlMinutes,
      updatedAt: new Date().toISOString(),
      ...(updatedBy ? { updatedBy } : current.updatedBy ? { updatedBy: current.updatedBy } : {}),
    };
    this.updatePlatformSettings({ musicIntelligenceConfig: next, updatedBy });
    return next;
  }

  public getMusicIntelligenceIdentities(workspaceId?: string): MusicIntelligenceIdentityRecord[] {
    if (!Array.isArray(this.data.music_intelligence_identities)) {
      this.data.music_intelligence_identities = [];
    }
    const items = workspaceId
      ? this.data.music_intelligence_identities.filter((r) => r.workspaceId === workspaceId)
      : this.data.music_intelligence_identities;
    return [...items].sort((a, b) => String(b.updatedAt || "").localeCompare(String(a.updatedAt || "")));
  }

  public getMusicIntelligenceIdentity(
    workspaceId: string,
    provider: ConnectedMusicProviderId
  ): MusicIntelligenceIdentityRecord | undefined {
    return this.getMusicIntelligenceIdentities(workspaceId).find((r) => r.provider === provider);
  }

  public upsertMusicIntelligenceIdentity(
    workspaceId: string,
    provider: ConnectedMusicProviderId,
    payload: Omit<MusicIntelligenceIdentityRecord, "id" | "workspaceId" | "provider" | "createdAt" | "updatedAt"> & {
      id?: string;
    }
  ): MusicIntelligenceIdentityRecord {
    if (!Array.isArray(this.data.music_intelligence_identities)) {
      this.data.music_intelligence_identities = [];
    }
    const now = new Date().toISOString();
    const idx = this.data.music_intelligence_identities.findIndex(
      (r) => r.workspaceId === workspaceId && r.provider === provider
    );
    if (idx >= 0) {
      const existing = this.data.music_intelligence_identities[idx];
      const next: MusicIntelligenceIdentityRecord = {
        ...existing,
        ...payload,
        id: existing.id,
        workspaceId,
        provider,
        createdAt: existing.createdAt,
        updatedAt: now,
      };
      this.data.music_intelligence_identities[idx] = next;
      this.persist();
      return next;
    }
    const created: MusicIntelligenceIdentityRecord = {
      id: payload.id || `mii_${provider}_${crypto.randomUUID().slice(0, 8)}`,
      workspaceId,
      provider,
      ...payload,
      createdAt: now,
      updatedAt: now,
    };
    this.data.music_intelligence_identities.unshift(created);
    this.persist();
    return created;
  }

  public recordMusicIntelligenceEvent(
    event: Omit<MusicIntelligenceEventRecord, "id" | "createdAt">
  ): MusicIntelligenceEventRecord {
    if (!Array.isArray(this.data.music_intelligence_events)) {
      this.data.music_intelligence_events = [];
    }
    const item: MusicIntelligenceEventRecord = {
      id: `mie_${crypto.randomUUID().slice(0, 10)}`,
      ...event,
      createdAt: new Date().toISOString(),
    };
    this.data.music_intelligence_events.unshift(item);
    if (this.data.music_intelligence_events.length > 500) {
      this.data.music_intelligence_events = this.data.music_intelligence_events.slice(0, 500);
    }
    this.persist();
    return item;
  }

  public getMusicIntelligenceEvents(workspaceId?: string, limit = 80): MusicIntelligenceEventRecord[] {
    const items = this.data.music_intelligence_events || [];
    const filtered = workspaceId ? items.filter((e) => e.workspaceId === workspaceId) : items;
    return filtered.slice(0, limit);
  }

  // --- Provider-Independent AI Governance & Sanitized Telemetry ---
  public getAiProviderConfig(): AiProviderGovernanceConfig {
    const saved = this.getPlatformSettings().aiProviderConfig;
    const rawRetries = Number(saved?.maxPrimaryRetries);
    const rawCooldown = Number(saved?.cooldownSeconds);
    const rawTimeout = Number(saved?.requestTimeoutMs);
    return {
      ...(saved?.openAiFallbackEnabled !== undefined ? { openAiFallbackEnabled: Boolean(saved.openAiFallbackEnabled) } : {}),
      allowFallbackOnQuotaExhausted: saved?.allowFallbackOnQuotaExhausted !== false,
      allowFallbackOnBillingErrors: saved?.allowFallbackOnBillingErrors === true,
      ...(Array.isArray(saved?.allowedFallbackTaskIds)
        ? { allowedFallbackTaskIds: saved.allowedFallbackTaskIds.map(String) }
        : {}),
      ...(Array.isArray(saved?.disabledFallbackTaskIds)
        ? { disabledFallbackTaskIds: saved.disabledFallbackTaskIds.map(String) }
        : {}),
      maxPrimaryRetries: Number.isFinite(rawRetries) ? Math.max(0, Math.min(2, Math.floor(rawRetries))) : 1,
      cooldownSeconds: Number.isFinite(rawCooldown) ? Math.max(15, Math.min(600, Math.floor(rawCooldown))) : 60,
      requestTimeoutMs: Number.isFinite(rawTimeout) ? Math.max(5000, Math.min(45000, Math.floor(rawTimeout))) : 25000,
      ...(saved?.updatedAt ? { updatedAt: saved.updatedAt } : {}),
      ...(saved?.updatedBy ? { updatedBy: saved.updatedBy } : {}),
    };
  }

  public updateAiProviderConfig(
    updates: Partial<AiProviderGovernanceConfig>,
    updatedBy?: string
  ): AiProviderGovernanceConfig {
    const current = this.getAiProviderConfig();
    const next: AiProviderGovernanceConfig = {
      ...(updates.openAiFallbackEnabled !== undefined
        ? { openAiFallbackEnabled: Boolean(updates.openAiFallbackEnabled) }
        : current.openAiFallbackEnabled !== undefined
        ? { openAiFallbackEnabled: current.openAiFallbackEnabled }
        : {}),
      allowFallbackOnQuotaExhausted:
        updates.allowFallbackOnQuotaExhausted !== undefined
          ? Boolean(updates.allowFallbackOnQuotaExhausted)
          : current.allowFallbackOnQuotaExhausted,
      allowFallbackOnBillingErrors:
        updates.allowFallbackOnBillingErrors !== undefined
          ? Boolean(updates.allowFallbackOnBillingErrors)
          : current.allowFallbackOnBillingErrors,
      ...(updates.allowedFallbackTaskIds !== undefined
        ? { allowedFallbackTaskIds: updates.allowedFallbackTaskIds.map(String).slice(0, 60) }
        : current.allowedFallbackTaskIds
        ? { allowedFallbackTaskIds: current.allowedFallbackTaskIds }
        : {}),
      ...(updates.disabledFallbackTaskIds !== undefined
        ? { disabledFallbackTaskIds: updates.disabledFallbackTaskIds.map(String).slice(0, 60) }
        : current.disabledFallbackTaskIds
        ? { disabledFallbackTaskIds: current.disabledFallbackTaskIds }
        : {}),
      maxPrimaryRetries:
        updates.maxPrimaryRetries !== undefined && Number.isFinite(Number(updates.maxPrimaryRetries))
          ? Math.max(0, Math.min(2, Math.floor(Number(updates.maxPrimaryRetries))))
          : current.maxPrimaryRetries,
      cooldownSeconds:
        updates.cooldownSeconds !== undefined && Number.isFinite(Number(updates.cooldownSeconds))
          ? Math.max(15, Math.min(600, Math.floor(Number(updates.cooldownSeconds))))
          : current.cooldownSeconds,
      requestTimeoutMs:
        updates.requestTimeoutMs !== undefined && Number.isFinite(Number(updates.requestTimeoutMs))
          ? Math.max(5000, Math.min(45000, Math.floor(Number(updates.requestTimeoutMs))))
          : current.requestTimeoutMs,
      updatedAt: new Date().toISOString(),
      ...(updatedBy ? { updatedBy } : current.updatedBy ? { updatedBy: current.updatedBy } : {}),
    };
    this.updatePlatformSettings({ aiProviderConfig: next, updatedBy });
    return next;
  }

  public recordAiExecutionEvent(event: AiExecutionTelemetryEvent): AiExecutionTelemetryEvent {
    if (!Array.isArray(this.data.ai_execution_events)) {
      this.data.ai_execution_events = [];
    }
    this.data.ai_execution_events.unshift(event);
    if (this.data.ai_execution_events.length > 500) {
      this.data.ai_execution_events = this.data.ai_execution_events.slice(0, 500);
    }
    this.persist();
    return event;
  }

  public getAiExecutionEvents(limit = 50): AiExecutionTelemetryEvent[] {
    if (!Array.isArray(this.data.ai_execution_events)) {
      return [];
    }
    return this.data.ai_execution_events.slice(0, Math.max(1, Math.min(200, limit)));
  }

  public getArtworkReferences(filter?: {
    workspaceId?: string | null;
    includePlatformShared?: boolean;
    includeAdminOnly?: boolean;
    visualFamily?: string;
    directionId?: string;
    category?: string;
    approvalStatus?: string;
  }): ArtworkReferenceItemRecord[] {
    const items = Array.isArray(this.data.artwork_reference_items)
      ? this.data.artwork_reference_items
      : [];
    return items.filter((item) => {
      if (filter?.visualFamily && item.visualFamily !== filter.visualFamily) return false;
      if (filter?.directionId && item.directionId !== filter.directionId) return false;
      if (filter?.category && item.category !== filter.category) return false;
      if (filter?.approvalStatus && item.approvalStatus !== filter.approvalStatus) return false;
      if (filter?.includeAdminOnly) return true;
      const isOwnedByWs = Boolean(filter?.workspaceId && item.workspaceId === filter.workspaceId);
      const isSharedApproved = Boolean(
        filter?.includePlatformShared !== false &&
          item.visibility === "platform_shared" &&
          item.approvalStatus === "approved"
      );
      return isOwnedByWs || isSharedApproved;
    });
  }

  public getArtworkReferenceById(id: string): ArtworkReferenceItemRecord | undefined {
    const items = Array.isArray(this.data.artwork_reference_items)
      ? this.data.artwork_reference_items
      : [];
    return items.find((i) => i.id === id);
  }

  public createArtworkReference(
    input: Omit<ArtworkReferenceItemRecord, "id" | "createdAt" | "updatedAt">
  ): ArtworkReferenceItemRecord {
    if (!Array.isArray(this.data.artwork_reference_items)) {
      this.data.artwork_reference_items = [];
    }
    const now = new Date().toISOString();
    const record: ArtworkReferenceItemRecord = {
      ...input,
      id: `artref_${crypto.randomBytes(6).toString("hex")}`,
      createdAt: now,
      updatedAt: now,
    };
    this.data.artwork_reference_items.unshift(record);
    this.persist();
    return record;
  }

  public updateArtworkReference(
    id: string,
    patch: Partial<Omit<ArtworkReferenceItemRecord, "id" | "createdAt">>
  ): ArtworkReferenceItemRecord | null {
    if (!Array.isArray(this.data.artwork_reference_items)) return null;
    const idx = this.data.artwork_reference_items.findIndex((i) => i.id === id);
    if (idx < 0) return null;
    const next: ArtworkReferenceItemRecord = {
      ...this.data.artwork_reference_items[idx],
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    this.data.artwork_reference_items[idx] = next;
    this.persist();
    return next;
  }

  public deleteArtworkReference(id: string): boolean {
    if (!Array.isArray(this.data.artwork_reference_items)) return false;
    const before = this.data.artwork_reference_items.length;
    this.data.artwork_reference_items = this.data.artwork_reference_items.filter((i) => i.id !== id);
    if (this.data.artwork_reference_items.length === before) return false;
    this.persist();
    return true;
  }
}

function applyArtistDnaProfilePatch(dna: ArtistDNARecord, patch: Record<string, any>): ArtistDNARecord {
  const prefs = { ...(dna.preferences || {}), ...(patch.preferences || {}) };
  if (patch.artistName !== undefined) {
    prefs.artistName = patch.artistName;
    if (!patch.artistIdentity && patch.artistName) dna.artistIdentity = patch.artistName;
  }
  if (patch.artistIdentity !== undefined) dna.artistIdentity = patch.artistIdentity;
  if (patch.stageName !== undefined) prefs.stageName = patch.stageName;
  if (patch.bio !== undefined) {
    prefs.bio = patch.bio;
    if (!patch.story) dna.story = patch.bio;
  }
  if (patch.story !== undefined) dna.story = patch.story;
  if (patch.primaryGenre !== undefined) {
    const cleanPrimary = String(patch.primaryGenre || "").trim();
    dna.genre = cleanPrimary;
    dna.primaryGenre = cleanPrimary;
    prefs.primaryGenre = cleanPrimary;
  }
  if (patch.genre !== undefined) {
    const cleanGenre = String(patch.genre || "").trim();
    dna.genre = cleanGenre;
    if (patch.primaryGenre === undefined) {
      dna.primaryGenre = cleanGenre;
      prefs.primaryGenre = cleanGenre;
    }
  }
  if (patch.subgenre !== undefined) {
    prefs.subgenre = patch.subgenre;
    if (!patch.soundDescription) dna.soundDescription = patch.subgenre;
  }
  if (Array.isArray(patch.secondaryGenres) || Array.isArray(patch.subgenres)) {
    const activePrimary = String(dna.primaryGenre || dna.genre || "").trim().toLowerCase();
    const rawList = Array.isArray(patch.secondaryGenres) ? patch.secondaryGenres : patch.subgenres;
    const cleaned: string[] = Array.from(
      new Set<string>(
        (rawList as unknown[])
          .map((g: unknown) => String(g || "").trim())
          .filter((g: string) => Boolean(g) && g.toLowerCase() !== activePrimary)
      )
    ).slice(0, 2);
    dna.secondaryGenres = cleaned;
    prefs.secondaryGenres = cleaned;
    prefs.subgenres = cleaned;
    if (patch.subgenre === undefined && !prefs.subgenre && cleaned.length > 0) {
      prefs.subgenre = cleaned.join(", ");
    } else if (patch.subgenre === undefined && cleaned.length === 0) {
      prefs.subgenre = "";
    }
  }
  if (patch.soundDescription !== undefined) dna.soundDescription = patch.soundDescription;
  if (patch.audienceDemographics !== undefined) dna.audienceDemographics = patch.audienceDemographics;
  if (patch.voiceAndLanguage !== undefined) dna.voiceAndLanguage = patch.voiceAndLanguage;
  if (patch.visualDirection !== undefined) {
    dna.visualDirection = patch.visualDirection;
    prefs.preferredVisualDirection = prefs.preferredVisualDirection || patch.visualDirection;
  }
  if (patch.preferredVisualDirection !== undefined) {
    prefs.preferredVisualDirection = patch.preferredVisualDirection;
    if (!patch.visualDirection) dna.visualDirection = patch.preferredVisualDirection;
  }
  if (patch.visualPersonality !== undefined) prefs.visualPersonality = patch.visualPersonality;
  if (patch.location !== undefined) prefs.location = patch.location;
  if (patch.timezone !== undefined) {
    const rawTz = String(patch.timezone || "").trim();
    prefs.timezone = rawTz ? resolveSafeTimezone(rawTz) : "";
  }
  if (patch.website !== undefined) prefs.website = patch.website;
  if (patch.socialLinks !== undefined) prefs.socialLinks = patch.socialLinks;
  if (patch.streamingLinks !== undefined) prefs.streamingLinks = patch.streamingLinks;
  if (patch.preferredColours !== undefined) prefs.preferredColours = patch.preferredColours;
  if (patch.typographyPreferences !== undefined) prefs.typographyPreferences = patch.typographyPreferences;
  if (patch.visualReferences !== undefined) prefs.visualReferences = patch.visualReferences;
  if (patch.moodReferences !== undefined) prefs.moodReferences = patch.moodReferences;
  if (patch.photography !== undefined) prefs.photography = patch.photography;
  if (patch.logoUrl !== undefined) prefs.logoUrl = patch.logoUrl;
  if (patch.pressPhotoUrl !== undefined) {
    prefs.pressPhotoUrl = String(patch.pressPhotoUrl || "").trim();
    if (prefs.pressPhotoUrl && !prefs.logoUrl) prefs.logoUrl = prefs.pressPhotoUrl;
  }
  if (patch.portraitUrl !== undefined) prefs.portraitUrl = patch.portraitUrl;
  if (patch.tagline !== undefined) prefs.tagline = String(patch.tagline || "").trim().slice(0, 180);
  if (patch.shortBio !== undefined) prefs.shortBio = String(patch.shortBio || "").trim().slice(0, 600);
  if (patch.bookingContact !== undefined) prefs.bookingContact = String(patch.bookingContact || "").trim().slice(0, 160);
  if (patch.pressEmail !== undefined) {
    prefs.pressEmail = String(patch.pressEmail || "").trim().slice(0, 160);
    if (prefs.pressEmail && !prefs.email) prefs.email = prefs.pressEmail;
  }
  if (patch.pressPhone !== undefined) {
    prefs.pressPhone = String(patch.pressPhone || "").trim().slice(0, 80);
    if (prefs.pressPhone && !prefs.phone) prefs.phone = prefs.pressPhone;
  }
  if (Array.isArray(patch.highlights)) {
    const cleanedHighlights = patch.highlights
      .map((item: unknown) => String(item || "").trim().slice(0, 260))
      .filter(Boolean)
      .slice(0, 15);
    dna.highlights = cleanedHighlights;
    prefs.highlights = cleanedHighlights;
  }
  if (Array.isArray(patch.pressCoverage)) {
    const cleanedPress = patch.pressCoverage
      .filter((p: any) => p && (String(p.publication || "").trim() || String(p.headline || "").trim()))
      .slice(0, 15)
      .map((p: any) => ({
        id: String(p.id || `press_${crypto.randomUUID().slice(0, 8)}`),
        publication: String(p.publication || "").trim().slice(0, 120),
        headline: String(p.headline || "").trim().slice(0, 240),
        date: p.date ? String(p.date).trim().slice(0, 40) : undefined,
        quote: p.quote ? String(p.quote).trim().slice(0, 500) : undefined,
        url: p.url ? String(p.url).trim().slice(0, 400) : undefined,
      }));
    dna.pressCoverage = cleanedPress;
    prefs.pressCoverage = cleanedPress;
  }
  if (patch.designDirection !== undefined) {
    prefs.designDirection = patch.designDirection;
    if (!patch.positioning) dna.positioning = patch.designDirection;
  }
  if (patch.positioning !== undefined) dna.positioning = patch.positioning;
  if (patch.contentTone !== undefined) {
    prefs.contentTone = patch.contentTone;
    if (Array.isArray(patch.contentTone?.donts)) dna.thingsToAvoid = patch.contentTone.donts;
  }
  if (patch.preferredReleaseStyle !== undefined) prefs.preferredReleaseStyle = patch.preferredReleaseStyle;
  if (patch.recurringCreativePreferences !== undefined) prefs.recurringCreativePreferences = patch.recurringCreativePreferences;

  if (patch.personalBrandSystem && typeof patch.personalBrandSystem === "object") {
    const src = patch.personalBrandSystem as Record<string, any>;
    const cleanField = (v: unknown, max = 500) =>
      typeof v === "string" ? v.trim().slice(0, max) : "";
    const prevBrand =
      (dna.personalBrandSystem && typeof dna.personalBrandSystem === "object"
        ? dna.personalBrandSystem
        : prefs.personalBrandSystem && typeof prefs.personalBrandSystem === "object"
        ? prefs.personalBrandSystem
        : {}) as Record<string, any>;
    const nextBrand = {
      humanBeing: {
        ...(prevBrand.humanBeing || {}),
        ...(src.humanBeing && typeof src.humanBeing === "object"
          ? {
              archetype: cleanField(src.humanBeing.archetype, 120),
              coreValues: cleanField(src.humanBeing.coreValues, 400),
              brandMyth: cleanField(src.humanBeing.brandMyth, 600),
              tagline: cleanField(src.humanBeing.tagline, 180),
            }
          : {}),
      },
      artist: {
        ...(prevBrand.artist || {}),
        ...(src.artist && typeof src.artist === "object"
          ? {
              manifesto: cleanField(src.artist.manifesto, 600),
              livePromise: cleanField(src.artist.livePromise, 400),
              brandVoice: cleanField(src.artist.brandVoice, 400),
              sonicAesthetic: cleanField(src.artist.sonicAesthetic, 400),
              visualDirectionId: cleanField(src.artist.visualDirectionId, 80),
            }
          : {}),
      },
      citizen: {
        ...(prevBrand.citizen || {}),
        ...(src.citizen && typeof src.citizen === "object"
          ? {
              missionStatement: cleanField(src.citizen.missionStatement, 500),
              listenerCommunity: cleanField(src.citizen.listenerCommunity, 500),
              brandPromise: cleanField(src.citizen.brandPromise, 400),
              partnerCollabs: cleanField(src.citizen.partnerCollabs, 400),
            }
          : {}),
      },
    };
    dna.personalBrandSystem = nextBrand;
    prefs.personalBrandSystem = nextBrand;
    if (nextBrand.humanBeing.tagline && patch.tagline === undefined) {
      prefs.tagline = nextBrand.humanBeing.tagline.slice(0, 180);
    }
    if (nextBrand.artist.brandVoice && patch.voiceAndLanguage === undefined) {
      dna.voiceAndLanguage = nextBrand.artist.brandVoice.slice(0, 400);
    }
    if (nextBrand.artist.sonicAesthetic && patch.visualPersonality === undefined && !prefs.visualPersonality) {
      prefs.visualPersonality = nextBrand.artist.sonicAesthetic.slice(0, 400);
    }
    if (nextBrand.citizen.listenerCommunity && patch.audienceDemographics === undefined) {
      dna.audienceDemographics = nextBrand.citizen.listenerCommunity.slice(0, 500);
    }
  }

  // Phase 26.1 simplified creative direction & discovery preferences (backward compatible)
  if (patch.creativeDirection && typeof patch.creativeDirection === "object") {
    const prevCd = prefs.creativeDirection && typeof prefs.creativeDirection === "object" ? prefs.creativeDirection : {};
    const nextCd = {
      ...prevCd,
      ...patch.creativeDirection,
    };
    prefs.creativeDirection = nextCd;
    if (nextCd.visualMood) prefs.visualPersonality = nextCd.visualMood;
    if (nextCd.typographyCharacter) {
      prefs.typographyPreferences = {
        ...(prefs.typographyPreferences || {}),
        heading: nextCd.typographyCharacter,
      };
    }
    if (nextCd.directionNotes) {
      dna.visualDirection = nextCd.directionNotes;
      prefs.preferredVisualDirection = nextCd.directionNotes;
    }
    if (Array.isArray(nextCd.references)) {
      prefs.visualReferences = nextCd.references;
    }
  }
  if (patch.allowPerReleaseVisualOverride !== undefined) {
    prefs.allowPerReleaseVisualOverride = Boolean(patch.allowPerReleaseVisualOverride);
  }
  if (patch.rolloutPace !== undefined) {
    prefs.rolloutPace = String(patch.rolloutPace || "").trim();
  }
  if (patch.publicEnabled !== undefined) {
    prefs.publicEnabled = Boolean(patch.publicEnabled);
  }
  if (patch.publicSlug !== undefined) {
    const clean = String(patch.publicSlug || "")
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 60);
    if (clean) prefs.publicSlug = clean;
    else delete prefs.publicSlug;
  }

  if (Array.isArray(patch.contentPillars)) dna.contentPillars = patch.contentPillars;
  if (Array.isArray(patch.recurringThemes)) dna.recurringThemes = patch.recurringThemes;
  if (patch.goals !== undefined) dna.goals = patch.goals;
  if (Array.isArray(patch.platforms)) dna.platforms = patch.platforms;
  if (Array.isArray(patch.targetPlatforms)) {
    prefs.targetPlatforms = patch.targetPlatforms;
    dna.platforms = patch.targetPlatforms;
  }
  if (Array.isArray(patch.thingsToAvoid)) dna.thingsToAvoid = patch.thingsToAvoid;

  // Artist Growth Showcase & Collaboration fields
  if (Array.isArray(patch.upcomingShows)) prefs.upcomingShows = patch.upcomingShows;
  if (Array.isArray(patch.announcements)) prefs.announcements = patch.announcements;
  if (Array.isArray(patch.featuredLinks)) prefs.featuredLinks = patch.featuredLinks;
  if (patch.supportCta !== undefined) prefs.supportCta = patch.supportCta;
  if (Array.isArray(patch.careerInterests)) {
    prefs.careerInterests = patch.careerInterests
      .map((s: unknown) => String(s).trim())
      .filter(Boolean)
      .slice(0, 12);
  }
  if (patch.careerStage !== undefined) {
    prefs.careerStage = String(patch.careerStage || "").trim().slice(0, 120);
    if (prefs.careerStage && !prefs.stage) prefs.stage = prefs.careerStage;
  }
  if (patch.openToCollaborations !== undefined) prefs.openToCollaborations = Boolean(patch.openToCollaborations);
  if (patch.collaborationNote !== undefined) prefs.collaborationNote = String(patch.collaborationNote || "").trim();
  if (Array.isArray(patch.collaborationRoles)) prefs.collaborationRoles = patch.collaborationRoles;

  if (patch.visualIdentity !== undefined) {
    if (patch.visualIdentity === null) {
      dna.visualIdentity = null;
      delete prefs.visualIdentity;
    } else if (typeof patch.visualIdentity === "object") {
      const vi = patch.visualIdentity;
      dna.visualIdentity = vi;
      prefs.visualIdentity = vi;
      if (vi.status === "approved") {
        if (vi.colorPalette && typeof vi.colorPalette === "object") {
          prefs.preferredColours = {
            ...(prefs.preferredColours || {}),
            primary: vi.colorPalette.primary || prefs.preferredColours?.primary,
            secondary: vi.colorPalette.secondary || prefs.preferredColours?.secondary,
            accent: vi.colorPalette.accent || prefs.preferredColours?.accent,
            canvas: vi.colorPalette.canvas || prefs.preferredColours?.canvas,
            ink: vi.colorPalette.ink || prefs.preferredColours?.ink,
          };
        }
        if (vi.typographyDirection && typeof vi.typographyDirection === "object") {
          prefs.typographyPreferences = {
            ...(prefs.typographyPreferences || {}),
            heading: vi.typographyDirection.headingFont || prefs.typographyPreferences?.heading,
            body: vi.typographyDirection.bodyFont || prefs.typographyPreferences?.body,
            notes: vi.typographyDirection.treatmentNotes || prefs.typographyPreferences?.notes,
          };
          if (vi.typographyDirection.mood) {
            prefs.typographyMood = vi.typographyDirection.mood;
          }
        }
        if (vi.visualMood) {
          prefs.visualPersonality = vi.visualMood;
        }
        if (vi.directionSummary) {
          dna.visualDirection = vi.directionSummary;
          prefs.preferredVisualDirection = vi.directionSummary;
        }
        if (vi.themeMode === "dark" || vi.themeMode === "light") {
          prefs.themeMode = vi.themeMode;
        }
        if (Array.isArray(vi.avoidRules) && vi.avoidRules.length > 0) {
          dna.thingsToAvoid = vi.avoidRules
            .map((r: unknown) => String(r || "").trim())
            .filter(Boolean)
            .slice(0, 12);
        }
        if (Array.isArray(vi.imageryRules) || vi.visualMood || vi.directionSummary) {
          prefs.creativeDirection = {
            ...(prefs.creativeDirection || {}),
            visualMood: vi.visualMood || prefs.creativeDirection?.visualMood,
            preferredImagery: Array.isArray(vi.imageryRules)
              ? vi.imageryRules.join("; ")
              : prefs.creativeDirection?.preferredImagery,
            typographyCharacter:
              vi.typographyDirection?.headingFont || prefs.creativeDirection?.typographyCharacter,
            directionNotes: vi.directionSummary || prefs.creativeDirection?.directionNotes,
            ...(Array.isArray(vi.referencesInput) && vi.referencesInput.length > 0
              ? { references: vi.referencesInput }
              : {}),
          };
        }
      }
    }
  }

  if (patch.creativeIdentityStatus !== undefined) {
    dna.creativeIdentityStatus = patch.creativeIdentityStatus;
    prefs.creativeIdentityStatus = patch.creativeIdentityStatus;
  }
  if (patch.proposedVisualIdentity !== undefined) {
    if (patch.proposedVisualIdentity === null) {
      dna.proposedVisualIdentity = null;
      delete prefs.proposedVisualIdentity;
    } else if (typeof patch.proposedVisualIdentity === "object") {
      dna.proposedVisualIdentity = patch.proposedVisualIdentity;
      prefs.proposedVisualIdentity = patch.proposedVisualIdentity;
    }
  }
  if (Array.isArray(patch.creativeIdentityHistory)) {
    dna.creativeIdentityHistory = patch.creativeIdentityHistory.slice(0, 40);
    prefs.creativeIdentityHistory = dna.creativeIdentityHistory;
  }
  if (Array.isArray(patch.creativeIdentityRevisionHistory)) {
    dna.creativeIdentityRevisionHistory = patch.creativeIdentityRevisionHistory.slice(0, 100);
    prefs.creativeIdentityRevisionHistory = dna.creativeIdentityRevisionHistory;
  }
  if (patch.creativeIdentityInternal !== undefined) {
    if (patch.creativeIdentityInternal === null) {
      dna.creativeIdentityInternal = null;
      delete prefs.creativeIdentityInternal;
    } else if (typeof patch.creativeIdentityInternal === "object") {
      const mergedInternal = {
        ...(dna.creativeIdentityInternal || prefs.creativeIdentityInternal || {}),
        ...patch.creativeIdentityInternal,
      };
      dna.creativeIdentityInternal = mergedInternal;
      prefs.creativeIdentityInternal = mergedInternal;
    }
  }
  if (patch.artistIdentityFeedback !== undefined) {
    dna.artistIdentityFeedback = String(patch.artistIdentityFeedback || "").trim().slice(0, 1200);
    prefs.artistIdentityFeedback = dna.artistIdentityFeedback;
  }
  if (patch.artistIdentityRespondedAt !== undefined) {
    dna.artistIdentityRespondedAt = patch.artistIdentityRespondedAt;
    prefs.artistIdentityRespondedAt = patch.artistIdentityRespondedAt;
  }
  if (patch.likenessConsentApproved !== undefined) {
    dna.likenessConsentApproved = Boolean(patch.likenessConsentApproved);
    prefs.likenessConsentApproved = Boolean(patch.likenessConsentApproved);
  }
  if (patch.likenessConsentUpdatedAt !== undefined) {
    dna.likenessConsentUpdatedAt = patch.likenessConsentUpdatedAt;
    prefs.likenessConsentUpdatedAt = patch.likenessConsentUpdatedAt;
  }
  if (Array.isArray(patch.factualCorrectionRequests)) {
    dna.factualCorrectionRequests = patch.factualCorrectionRequests.slice(0, 50);
    prefs.factualCorrectionRequests = dna.factualCorrectionRequests;
  }
  if (patch.brandBriefPendingReview !== undefined) {
    dna.brandBriefPendingReview = Boolean(patch.brandBriefPendingReview);
    prefs.brandBriefPendingReview = Boolean(patch.brandBriefPendingReview);
  }
  if (patch.brandBriefSubmittedAt !== undefined) {
    dna.brandBriefSubmittedAt = patch.brandBriefSubmittedAt;
    prefs.brandBriefSubmittedAt = patch.brandBriefSubmittedAt;
  }
  if (patch.brandBriefNote !== undefined) {
    dna.brandBriefNote = String(patch.brandBriefNote || "").trim().slice(0, 600);
    prefs.brandBriefNote = dna.brandBriefNote;
  }

  dna.preferences = prefs;
  return dna;
}

function normalizeArtistDnaRecord(dna: ArtistDNARecord, ws?: WorkspaceRecord): ArtistDNARecord & Record<string, any> {
  const prefs = dna.preferences || {};
  const subgenres =
    Array.isArray(prefs.subgenres) && prefs.subgenres.length > 0
      ? prefs.subgenres
      : typeof prefs.subgenre === "string" && prefs.subgenre.trim()
      ? prefs.subgenre.split(",").map((s: string) => s.trim()).filter(Boolean)
      : [];
  const targetPlatforms =
    Array.isArray(prefs.targetPlatforms) && prefs.targetPlatforms.length > 0
      ? prefs.targetPlatforms
      : dna.platforms || [];

  const artistName = prefs.artistName || dna.artistIdentity || ws?.name || "";
  const stageName = prefs.stageName || "";
  const defaultSlugBase = (stageName || artistName || ws?.name || dna.workspaceId || "artist")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 50) || "artist";

  const storedCd = prefs.creativeDirection && typeof prefs.creativeDirection === "object" ? prefs.creativeDirection : {};
  const creativeDirection = {
    visualMood: storedCd.visualMood || prefs.visualPersonality || dna.visualDirection || "",
    preferredImagery:
      storedCd.preferredImagery ||
      (Array.isArray(prefs.photography) ? prefs.photography.join(", ") : prefs.photography || "") ||
      prefs.recurringCreativePreferences ||
      "",
    typographyCharacter:
      storedCd.typographyCharacter ||
      prefs.typographyPreferences?.heading ||
      "",
    references: Array.isArray(storedCd.references)
      ? storedCd.references
      : Array.isArray(prefs.visualReferences)
      ? prefs.visualReferences
      : typeof prefs.visualReferences === "string" && prefs.visualReferences.trim()
      ? prefs.visualReferences.split("\n").map((s: string) => s.trim()).filter(Boolean)
      : [],
    directionNotes:
      storedCd.directionNotes ||
      prefs.preferredVisualDirection ||
      dna.visualDirection ||
      prefs.designDirection ||
      "",
  };

  const primaryGenre = String(prefs.primaryGenre || dna.primaryGenre || dna.genre || ws?.genreOrNiche || "").trim();
  const secondaryGenres =
    Array.isArray(prefs.secondaryGenres) && prefs.secondaryGenres.length > 0
      ? prefs.secondaryGenres
      : Array.isArray(dna.secondaryGenres) && dna.secondaryGenres.length > 0
      ? dna.secondaryGenres
      : subgenres;

  return {
    ...dna,
    genre: primaryGenre || dna.genre || "",
    primaryGenre: primaryGenre || dna.genre || "",
    secondaryGenres,
    artistName,
    stageName,
    bio: prefs.bio || dna.story || "",
    subgenre: prefs.subgenre || dna.soundDescription || "",
    subgenres: secondaryGenres,
    targetPlatforms,
    location: prefs.location || "",
    timezone: prefs.timezone || "",
    website: prefs.website || "",
    socialLinks: prefs.socialLinks || {},
    streamingLinks: prefs.streamingLinks || {},
    visualPersonality: prefs.visualPersonality || dna.visualDirection || "",
    preferredColours: prefs.preferredColours || {},
    typographyPreferences: prefs.typographyPreferences || {},
    visualReferences: prefs.visualReferences || [],
    moodReferences: prefs.moodReferences || [],
    photography: prefs.photography || [],
    logoUrl: prefs.logoUrl || "",
    pressPhotoUrl: prefs.pressPhotoUrl || "",
    portraitUrl: prefs.portraitUrl || "",
    tagline: prefs.tagline || "",
    shortBio: prefs.shortBio || "",
    bookingContact: prefs.bookingContact || "",
    pressEmail: prefs.pressEmail || prefs.email || "",
    pressPhone: prefs.pressPhone || prefs.phone || "",
    highlights: Array.isArray(dna.highlights)
      ? dna.highlights
      : Array.isArray(prefs.highlights)
      ? prefs.highlights
      : [],
    pressCoverage: Array.isArray(dna.pressCoverage)
      ? dna.pressCoverage
      : Array.isArray(prefs.pressCoverage)
      ? prefs.pressCoverage
      : [],
    designDirection: prefs.designDirection || dna.positioning || "",
    contentTone: prefs.contentTone || {
      traits: [],
      dos: [],
      donts: dna.thingsToAvoid || [],
    },
    preferredReleaseStyle: prefs.preferredReleaseStyle || "",
    preferredVisualDirection: prefs.preferredVisualDirection || dna.visualDirection || "",
    visualIdentity: dna.visualIdentity ?? prefs.visualIdentity ?? null,
    creativeIdentityStatus:
      dna.creativeIdentityStatus ||
      prefs.creativeIdentityStatus ||
      (dna.visualIdentity?.status === "approved"
        ? "approved"
        : dna.proposedVisualIdentity || prefs.proposedVisualIdentity
        ? "pending_artist_approval"
        : dna.creativeIdentityInternal?.draftDirection || prefs.creativeIdentityInternal?.draftDirection
        ? "draft_internal"
        : "unassigned"),
    proposedVisualIdentity: dna.proposedVisualIdentity ?? prefs.proposedVisualIdentity ?? null,
    creativeIdentityHistory: Array.isArray(dna.creativeIdentityHistory)
      ? dna.creativeIdentityHistory
      : Array.isArray(prefs.creativeIdentityHistory)
      ? prefs.creativeIdentityHistory
      : [],
    creativeIdentityRevisionHistory: Array.isArray(dna.creativeIdentityRevisionHistory)
      ? dna.creativeIdentityRevisionHistory
      : Array.isArray(prefs.creativeIdentityRevisionHistory)
      ? prefs.creativeIdentityRevisionHistory
      : [],
    creativeIdentityInternal: dna.creativeIdentityInternal ?? prefs.creativeIdentityInternal ?? null,
    artistIdentityFeedback: dna.artistIdentityFeedback ?? prefs.artistIdentityFeedback ?? "",
    artistIdentityRespondedAt: dna.artistIdentityRespondedAt ?? prefs.artistIdentityRespondedAt ?? undefined,
    likenessConsentApproved: Boolean(dna.likenessConsentApproved ?? prefs.likenessConsentApproved),
    likenessConsentUpdatedAt: dna.likenessConsentUpdatedAt ?? prefs.likenessConsentUpdatedAt ?? undefined,
    factualCorrectionRequests: Array.isArray(dna.factualCorrectionRequests)
      ? dna.factualCorrectionRequests
      : Array.isArray(prefs.factualCorrectionRequests)
      ? prefs.factualCorrectionRequests
      : [],
    brandBriefPendingReview: Boolean(dna.brandBriefPendingReview ?? prefs.brandBriefPendingReview),
    brandBriefSubmittedAt: dna.brandBriefSubmittedAt ?? prefs.brandBriefSubmittedAt ?? undefined,
    brandBriefNote: dna.brandBriefNote ?? prefs.brandBriefNote ?? "",
    recurringCreativePreferences: prefs.recurringCreativePreferences || (dna.recurringThemes || []).join("\n"),
    creativeDirection,
    allowPerReleaseVisualOverride:
      prefs.allowPerReleaseVisualOverride !== undefined ? Boolean(prefs.allowPerReleaseVisualOverride) : true,
    rolloutPace: prefs.rolloutPace || "Balanced 4-week rollout",
    publicEnabled: Boolean(prefs.publicEnabled),
    publicSlug: prefs.publicSlug || defaultSlugBase,
    upcomingShows: Array.isArray(prefs.upcomingShows) ? prefs.upcomingShows : [],
    announcements: Array.isArray(prefs.announcements) ? prefs.announcements : [],
    featuredLinks: Array.isArray(prefs.featuredLinks) ? prefs.featuredLinks : [],
    supportCta: prefs.supportCta || null,
    personalBrandSystem:
      dna.personalBrandSystem ||
      prefs.personalBrandSystem || {
        humanBeing: {
          archetype: "",
          coreValues: "",
          brandMyth: "",
          tagline: prefs.tagline || "",
        },
        artist: {
          manifesto: "",
          livePromise: "",
          brandVoice: dna.voiceAndLanguage || "",
          sonicAesthetic: prefs.visualPersonality || dna.soundDescription || "",
        },
        citizen: {
          missionStatement: "",
          listenerCommunity: dna.audienceDemographics || "",
          brandPromise: "",
          partnerCollabs: "",
        },
      },
    careerInterests: Array.isArray(prefs.careerInterests) ? prefs.careerInterests : [],
    careerStage: prefs.careerStage || prefs.stage || "",
    openToCollaborations: Boolean(prefs.openToCollaborations),
    collaborationNote: prefs.collaborationNote || "",
    collaborationRoles: Array.isArray(prefs.collaborationRoles) ? prefs.collaborationRoles : [],
  };
}

export function sanitizeArtistDnaForClient<T extends Record<string, any> | null | undefined>(dna: T): T {
  if (!dna || typeof dna !== "object") return dna;
  const clone: Record<string, any> = { ...dna };
  delete clone.creativeIdentityInternal;
  delete clone.internalAdminNotes;
  delete clone.internalRationale;
  delete clone.draftDirection;
  // Hide internal development/review states from artists
  if (clone.creativeIdentityStatus === "draft_internal" || clone.creativeIdentityStatus === "internal_review") {
    clone.creativeIdentityStatus =
      clone.visualIdentity?.status === "approved" ? "approved" : "unassigned";
  }
  // Only expose an artist-approved active identity (never expose draft/internal specs)
  if (clone.visualIdentity && typeof clone.visualIdentity === "object") {
    clone.visualIdentity =
      clone.visualIdentity.status === "approved"
        ? sanitizeVisualIdentityForArtist(clone.visualIdentity)
        : null;
  }
  // Strip provider, model, cost, and internal notes from published proposal
  if (clone.proposedVisualIdentity && typeof clone.proposedVisualIdentity === "object") {
    clone.proposedVisualIdentity = sanitizeVisualIdentityForArtist(clone.proposedVisualIdentity);
  }
  // Strip internal fields from historical approved versions
  if (Array.isArray(clone.creativeIdentityHistory)) {
    clone.creativeIdentityHistory = clone.creativeIdentityHistory
      .filter((h: any) => h && typeof h === "object" && (h.status === "approved" || h.status === "superseded"))
      .map((h: any) => sanitizeVisualIdentityForArtist(h));
  }
  // Strip internal admin-only review events from artist-visible revision log
  if (Array.isArray(clone.creativeIdentityRevisionHistory)) {
    clone.creativeIdentityRevisionHistory = clone.creativeIdentityRevisionHistory.filter(
      (ev: any) => ev && typeof ev === "object" && ev.event !== "submitted_internal_review" && ev.event !== "created"
    );
  }
  if (clone.preferences && typeof clone.preferences === "object") {
    const cleanPrefs = { ...clone.preferences };
    delete cleanPrefs.creativeIdentityInternal;
    delete cleanPrefs.internalAdminNotes;
    delete cleanPrefs.internalRationale;
    delete cleanPrefs.draftDirection;
    if (cleanPrefs.creativeIdentityStatus === "draft_internal" || cleanPrefs.creativeIdentityStatus === "internal_review") {
      cleanPrefs.creativeIdentityStatus = clone.creativeIdentityStatus;
    }
    if (cleanPrefs.visualIdentity && typeof cleanPrefs.visualIdentity === "object") {
      cleanPrefs.visualIdentity =
        cleanPrefs.visualIdentity.status === "approved"
          ? sanitizeVisualIdentityForArtist(cleanPrefs.visualIdentity)
          : null;
    }
    if (cleanPrefs.proposedVisualIdentity && typeof cleanPrefs.proposedVisualIdentity === "object") {
      cleanPrefs.proposedVisualIdentity = sanitizeVisualIdentityForArtist(cleanPrefs.proposedVisualIdentity);
    }
    if (Array.isArray(cleanPrefs.creativeIdentityHistory)) {
      cleanPrefs.creativeIdentityHistory = clone.creativeIdentityHistory;
    }
    if (Array.isArray(cleanPrefs.creativeIdentityRevisionHistory)) {
      cleanPrefs.creativeIdentityRevisionHistory = clone.creativeIdentityRevisionHistory;
    }
    clone.preferences = cleanPrefs;
  }
  return clone as T;
}

function buildDefaultDeliverables(serviceId: string, serviceName?: string): ProductionDeliverableRecord[] {
  const norm = (serviceId || "").toLowerCase();
  if (norm.includes("cover") || norm.includes("artwork")) {
    return [
      {
        id: "del_" + crypto.randomUUID().substring(0, 8),
        jobId: "",
        title: "3000×3000px 300DPI Master Artwork",
        category: "cover",
        format: "PNG / JPG",
        specs: "3000×3000px RGB 300DPI DSP-compliant",
        downloadAllowed: true,
        status: "pending",
        currentVersionNumber: 0,
        versions: [],
      },
      {
        id: "del_" + crypto.randomUUID().substring(0, 8),
        jobId: "",
        title: "Spotify Canvas 9:16 Video Loop",
        category: "video",
        format: "MP4",
        specs: "1080×1920px 60fps 5-8s seamless loop",
        downloadAllowed: true,
        status: "pending",
        currentVersionNumber: 0,
        versions: [],
      },
      {
        id: "del_" + crypto.randomUUID().substring(0, 8),
        jobId: "",
        title: "Tracklist Back Cover Layout",
        category: "artwork",
        format: "PNG / PDF",
        specs: "3000×3000px 300DPI",
        downloadAllowed: true,
        status: "pending",
        currentVersionNumber: 0,
        versions: [],
      },
      {
        id: "del_" + crypto.randomUUID().substring(0, 8),
        jobId: "",
        title: "Social Promo Thumbnail Suite",
        category: "social",
        format: "ZIP",
        specs: "1:1, 4:5, 16:9 crops",
        downloadAllowed: true,
        status: "pending",
        currentVersionNumber: 0,
        versions: [],
      },
    ];
  }

  if (norm.includes("visual") || norm.includes("motion")) {
    return [
      {
        id: "del_" + crypto.randomUUID().substring(0, 8),
        jobId: "",
        title: "16:9 Full HD Kinetic Visualizer Video",
        category: "video",
        format: "MP4",
        specs: "1920×1080 60fps Full Stream",
        downloadAllowed: true,
        status: "pending",
        currentVersionNumber: 0,
        versions: [],
      },
      {
        id: "del_" + crypto.randomUUID().substring(0, 8),
        jobId: "",
        title: "9:16 Vertical Reel & Story Cut",
        category: "video",
        format: "MP4",
        specs: "1080×1920 60fps 30s Hook",
        downloadAllowed: true,
        status: "pending",
        currentVersionNumber: 0,
        versions: [],
      },
      {
        id: "del_" + crypto.randomUUID().substring(0, 8),
        jobId: "",
        title: "Seamless Concert Stage Backdrop Stems",
        category: "motion",
        format: "ProRes / MOV",
        specs: "Seamless LED wall projection loop",
        downloadAllowed: true,
        status: "pending",
        currentVersionNumber: 0,
        versions: [],
      },
    ];
  }

  if (norm.includes("brand_identity") || norm.includes("brand-identity") || norm.includes("brand_kit")) {
    return [
      {
        id: "del_" + crypto.randomUUID().substring(0, 8),
        jobId: "",
        title: "Primary, Secondary & Icon Vector Marks",
        category: "brand",
        format: "SVG / EPS / PNG",
        specs: "Full scalable vector logo suite in light, dark & mono",
        downloadAllowed: true,
        status: "pending",
        currentVersionNumber: 0,
        versions: [],
      },
      {
        id: "del_" + crypto.randomUUID().substring(0, 8),
        jobId: "",
        title: "Color Palette Tokens & Contrast Matrix",
        category: "brand",
        format: "JSON / PDF",
        specs: "Hex, RGB, CMYK & WCAG AA contrast matrix",
        downloadAllowed: true,
        status: "pending",
        currentVersionNumber: 0,
        versions: [],
      },
      {
        id: "del_" + crypto.randomUUID().substring(0, 8),
        jobId: "",
        title: "Typography Pairing Hierarchy System",
        category: "document",
        format: "PDF / Web Fonts",
        specs: "Display, heading and body typeface hierarchy",
        downloadAllowed: true,
        status: "pending",
        currentVersionNumber: 0,
        versions: [],
      },
      {
        id: "del_" + crypto.randomUUID().substring(0, 8),
        jobId: "",
        title: "Comprehensive Brand Guidelines Book",
        category: "document",
        format: "PDF",
        specs: "24-page executive brand bible",
        downloadAllowed: true,
        status: "pending",
        currentVersionNumber: 0,
        versions: [],
      },
    ];
  }

  if (norm.includes("epk") || norm.includes("press")) {
    return [
      {
        id: "del_" + crypto.randomUUID().substring(0, 8),
        jobId: "",
        title: "Interactive Press Kit Deck",
        category: "epk",
        format: "Interactive PDF",
        specs: "12-page interactive PDF with audio/DSP links",
        downloadAllowed: true,
        status: "pending",
        currentVersionNumber: 0,
        versions: [],
      },
      {
        id: "del_" + crypto.randomUUID().substring(0, 8),
        jobId: "",
        title: "Print-Ready Press One-Sheet",
        category: "document",
        format: "PDF (CMYK)",
        specs: "A4 / Letter 300DPI with print bleeds",
        downloadAllowed: true,
        status: "pending",
        currentVersionNumber: 0,
        versions: [],
      },
      {
        id: "del_" + crypto.randomUUID().substring(0, 8),
        jobId: "",
        title: "Curator & Editorial Pitch Deck",
        category: "document",
        format: "PDF",
        specs: "DSP playlist & media pitch presentation",
        downloadAllowed: true,
        status: "pending",
        currentVersionNumber: 0,
        versions: [],
      },
    ];
  }

  if (norm.includes("presentation") || norm.includes("deck")) {
    return [
      {
        id: "del_" + crypto.randomUUID().substring(0, 8),
        jobId: "",
        title: "20-Slide Master Keynote/Pitch Deck",
        category: "document",
        format: "PDF / PPTX",
        specs: "16:9 Widescreen investor-grade presentation deck",
        downloadAllowed: true,
        status: "pending",
        currentVersionNumber: 0,
        versions: [],
      },
      {
        id: "del_" + crypto.randomUUID().substring(0, 8),
        jobId: "",
        title: "Custom Visual Infographics & Charts",
        category: "artwork",
        format: "SVG / PNG",
        specs: "Vector market diagrams & stat visualizers",
        downloadAllowed: true,
        status: "pending",
        currentVersionNumber: 0,
        versions: [],
      },
      {
        id: "del_" + crypto.randomUUID().substring(0, 8),
        jobId: "",
        title: "Editable Slide Template System",
        category: "document",
        format: "Figma / PPTX",
        specs: "Modular layout library for ongoing updates",
        downloadAllowed: true,
        status: "pending",
        currentVersionNumber: 0,
        versions: [],
      },
    ];
  }

  if (norm.includes("document") || norm.includes("stationery")) {
    return [
      {
        id: "del_" + crypto.randomUUID().substring(0, 8),
        jobId: "",
        title: "Print-Ready Letterhead & Invoice PDFs",
        category: "document",
        format: "PDF (CMYK)",
        specs: "A4 & Letter 300DPI print bleed vectors",
        downloadAllowed: true,
        status: "pending",
        currentVersionNumber: 0,
        versions: [],
      },
      {
        id: "del_" + crypto.randomUUID().substring(0, 8),
        jobId: "",
        title: "Editable Business Proposal Template",
        category: "document",
        format: "DOCX / PDF",
        specs: "Formal multi-page proposal template",
        downloadAllowed: true,
        status: "pending",
        currentVersionNumber: 0,
        versions: [],
      },
      {
        id: "del_" + crypto.randomUUID().substring(0, 8),
        jobId: "",
        title: "Official 8-Page Company Profile Document",
        category: "document",
        format: "PDF",
        specs: "Executive corporate capabilities brochure",
        downloadAllowed: true,
        status: "pending",
        currentVersionNumber: 0,
        versions: [],
      },
    ];
  }

  // Generic fallback
  return [
    {
      id: "del_" + crypto.randomUUID().substring(0, 8),
      jobId: "",
      title: `${serviceName || "Production Master"} Primary Asset`,
      category: "artwork",
      format: "High-Resolution Master",
      specs: "Production-grade deliverable asset",
      downloadAllowed: true,
      status: "pending",
      currentVersionNumber: 0,
      versions: [],
    },
    {
      id: "del_" + crypto.randomUUID().substring(0, 8),
      jobId: "",
      title: `${serviceName || "Production"} Social & Digital Cuts`,
      category: "social",
      format: "PNG / MP4",
      specs: "Multi-channel distribution formats",
      downloadAllowed: true,
      status: "pending",
      currentVersionNumber: 0,
      versions: [],
    },
  ];
}

export const db = new Database();

registerAiOrchestratorStore({
  getConfig: () => db.getAiProviderConfig(),
  recordEvent: (evt) => {
    db.recordAiExecutionEvent(evt);
  },
  listEvents: (limit = 50) => db.getAiExecutionEvents(limit),
});

