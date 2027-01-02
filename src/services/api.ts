import {
  User,
  Workspace,
  Project,
  Asset,
  Release,
  ArtistDNA,
  ArtistVisualIdentitySpec,
  ReleaseCampaignPackage,
  AdminProductionCampaignEntry,
  PromoPackDetails,
  PromoPackPostKey,
  PromoPackPostItem,
  CampaignDeliverableItem,
  AudioSectionPreset,
  MotionPreset,
  ImageCropMode,
  ReleasePromoPack,
  ArtistReleasePlan,
  ReleaseAiRecommendations,
  BrandCreativePlan,
  BrandBusinessMomentView,
  BrandIndustryDefinition,
  BrandMomentCategory,
  BrandOpportunityDecisionAction,
  ProductionJob,
  Campaign,
  BrandCore,
  ProductService,
  ContentItem,
  CreativeMemory,
  CreativeMemoryItem,
  MemoryCandidate,
  MemoryBlockRule,
  MemoryRetrievalResult,
  NotificationItem,
  AdminNotificationItem,
  ActivityLog,
  CreativeRequest,
  IdentityType,
  Folder,
  Milestone,
  TaskItem,
  AttentionItem,
  CreativeRecommendation,
  CreativeBrainRecommendation,
  BrainActionReceipt,
  GlobalSearchResult,
  StudioRequest,
  StudioQuote,
  StudioProject,
  StudioDeliverable,
  StudioRevision,
  StudioMessage,
  StudioBrief,
  StudioQuoteStatus,
  StudioRevisionStatus,
  CommandCenterData,
  GlobalSearchResultItem,
  NextActionItem,
  OnboardingPayload,
  OnboardingInitializationResult,
  OnboardingAIInterpretation,
  DeadlineReminder,
  WorkflowSummary,
  TaskStatus,
  WorkspaceMember,
  MemberRole,
  CommentItem,
  ApprovalRequest,
  ApprovalDecision,
  RevisionItem,
  CollaborationSummary,
  FeedbackSummaryResult,
  AdminUserSummary,
  AdminAuditLogItem,
  SupportTicket,
  FeatureFlag,
  PlatformSettings,
  AdminOverviewStats,
  SystemAdminRole,
  RadarSignal,
  RadarDigest,
  RadarStats,
  IntegrationConnection,
  IntegrationSyncLog,
  IntegrationsHealthOverview,
  ConnectedMusicDashboardState,
  ConnectedMusicConnectionView,
  ConnectedMusicCatalogItem,
  ConnectedMusicProviderReadiness,
  MusicProviderId,
  ReleaseDestinationPlatform,
  MusicIntelligenceWorkspaceSummary,
  MusicIntelligenceIdentityView,
  ReleaseIntelligenceReport,
  MusicIntelligencePlaylistResult,
  MusicIntelligenceAdminOverview,
  MusicIntelligenceConfigView,
  ClientBriefDirectionAssist,
  AdminJobIntelligenceReport,
  WorkspaceNotificationPreferences,
  BriefClarification,
  InternalQcCheckItem,
  InternalQcReview,
  ProductionCollaborator,
  ProductionQueuesAndWorkload,
  CatalogPlanItem,
  PaymentProviderStatusItem,
  WorkspaceMembershipResponse,
  BillingInterval,
  BillingCurrency,
  PaymentProviderId,
  SubscriptionState,
  EvaluatedWorkspaceEntitlements,
  AdminBillingOverviewResponse,
  BrandRoomAsset,
  BrandRoomCollection,
  BrandRoomCategoryMeta,
  BrandRoomFormatMeta,
  BrandRoomLayoutMeta,
  BrandRoomIllustrationMeta,
  BrandRoomContactTreatmentMeta,
  BrandRoomSeriesMeta,
  BrandRoomBrandKit,
  BrandRoomContentIdea,
  BrandRoomPaletteMeta,
  BrandRoomCategoryId,
  BrandRoomFormatId,
  BrandRoomLayoutId,
  BrandRoomIllustrationId,
  BrandRoomContactTreatmentId,
  BrandRoomAssetStatus,
  CmsBlogPost,
  PortfolioCaseStudy,
  PortfolioTrack,
  PortfolioVisibility,
  PortfolioStatus,
  BrandRoomIdeaRecord,
  BrandRoomIdeaStatus,
  BrandRoomSimilarityWarning,
  BrandRoomMemoryDiagnostics,
  GenerationStatusInfo,
  BrandRoomCuratedPillarMeta,
  BrandRoomIndustryMeta,
  BrandRoomPlatformChannel,
  BrandRoomContentPlanStatus,
  BrandRoomDailyRecommendation,
  BrandRoomContentPlanItem,
  BrandRoomMotionPresetMeta,
  BrandRoomMotionDirectionMeta,
  BrandRoomMotionComposition,
  BrandRoomIndustryType,
  SeoPlatformConfig,
  SeoPublicRouteDefault,
  SeoAuditReport,
  SystemInventoryReport,
  SystemConnectionItem,
  HomepageExperienceState,
  HomepageVariantConfig,
  HomepageVariantId,
  HomepageVariantStatus,
  PublicHomepageBundle,
  BrandCreativeCatalogItemView,
  BrandCreativeCollection,
  BrandCreativeFormatMeta,
  BrandCreativeProject,
  BrandCreativeQuotaSummary,
  BrandCreativeTemplate,
  BrandCreativeTemplateStatus,
  BrandCreativeTreatmentMeta,
  MemberBrandCreativeDesignState,
  CultureFranchiseMeta,
  CultureFranchiseId,
  CultureEditorialStage,
  CultureContentType,
  CultureRadarCategory,
  CultureRadarItem,
  CultureSubmission,
  CultureSubmissionType,
  CultureSubmissionStatus,
  CultureChallengeBrief,
  CultureResourceDrop,
  CultureInteractiveToolId,
  CultureInteractiveToolResult,
  CultureRepurposedAssets,
  CultureRecommendationItem,
  NativePromotionCampaign,
  NativePromotionAudience,
  NativePromotionPlacement,
  NativePromotionEventType,
  NativePromotionAnalyticsItem,
  NewsletterSubscriber,
  UserCulturePreferences,
  OnboardingDraftRecord,
  PendingPublicHandoff,
  LifecycleWorkspaceSummary,
  LifecycleEventRecord,
  LifecycleAttributionContext,
  GuidanceDismissalRecord,
  MembershipDiscoverySummary,
  AdminLifecycleOverview,
  ArtworkAspectRatio,
  ArtworkPurpose,
  ArtworkProviderCapabilities,
  IllustratedVisualDirection,
  ArtistArtworkProject,
  ArtistArtworkQuotaSummary,
  ArtistArtworkBrief,
  ArtistArtworkTypographyConfig,
  ArtistArtworkRevision,
  ArtistArtworkExportRecord,
  AdminArtworkStudioConfig,
  AdminArtworkStudioOverview,
  ReleaseGrowthPlan,
  ArtistGrowthOverview,
  ArtistFan,
  DiscoveryPlaylist,
  CuratorProfile,
  PlaylistSubmission,
  ArtistOpportunityItem,
  GrowthIntegrationStatus,
  ModerationReportItem,
  ArtistCareerJourney,
  ArtistFeedResponse,
  ArtistFeedCategory,
  FeedAnnouncementItem,
  WorkspaceGoal,
  ArtistGrowthIntelligence,
} from "../types";
import type {
  BusinessDocumentTemplate,
  DocumentLifecycle,
} from "../data/businessDocuments";
import {
  AudioCompleteResponse,
  AudioPresignRequest,
  AudioPresignResponse,
  AudioUploadStage,
  createUploadError,
  runDirectR2AudioUpload,
  shouldUseDirectR2AudioUpload,
  shouldUseDirectR2ForCreateRelease,
  validateAudioFileForUpload,
} from "../utils/audioUploadClient";
import {
  fetchCachedAuthorizedImageUrl,
  withImageVariant,
  type ImageVariant,
} from "../utils/smartImage";

function invalidateReleaseClientCache(workspaceId: string) {
  const encodedWs = encodeURIComponent(workspaceId);
  invalidateClientCache(
    (key) =>
      key.includes(`/workspaces/${workspaceId}/`) ||
      key.includes(`/workspaces/${encodedWs}/`)
  );
}

async function readFileAsDataUrlClient(file: Blob, label: string): Promise<string> {
  if (typeof FileReader !== "undefined") {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === "string") resolve(reader.result);
        else reject(new Error(`Unable to read "${label}"`));
      };
      reader.onerror = () => reject(new Error(`Unable to read "${label}"`));
      reader.readAsDataURL(file);
    });
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  const base64 = typeof btoa === "function" ? btoa(binary) : "";
  const mime = file.type || "application/octet-stream";
  return `data:${mime};base64,${base64}`;
}

export interface DocumentDiscographyItemDto {
  id: string;
  title: string;
  artistName: string;
  releaseType: string;
  releaseDate: string;
  genre: string;
  status: string;
  coverUrl?: string;
  isrc?: string;
  narrative?: string;
  trackCount: number;
  dspLinks: Array<{ platform: string; url: string }>;
}

export interface DocumentTrackItemDto {
  trackNumber: number;
  title: string;
  duration?: string;
  isrc?: string;
  featuredArtists?: string[];
  format?: string;
}

export interface DocumentCreditItemDto {
  name: string;
  role: string;
  share?: string;
  pro?: string;
}

export interface DocumentLinkItemDto {
  label: string;
  url: string;
}

export interface DocumentImageAssetDto {
  id: string;
  url: string;
  caption: string;
  category: string;
}

export interface DocumentPressMentionDto {
  publication: string;
  headline: string;
  date?: string;
  quote?: string;
  url?: string;
}

export interface DocumentReleaseSummaryDto {
  id: string;
  title: string;
  artistName: string;
  releaseType: string;
  releaseDate: string;
  status: string;
  hasCover: boolean;
  trackCount: number;
}

export interface DocumentFreshnessDto {
  isStale: boolean;
  reason?: string;
  changedFields: string[];
}

export interface DocumentIdentityContextDto {
  identityType: "artist" | "brand";
  workspaceId: string;
  workspaceName: string;
  displayName: string;
  ownerName: string;
  tagline: string;
  sector: string;
  website: string;
  email: string;
  phone: string;
  address: string;
  bio: string;
  artistBioShort?: string;
  artistBioExtended?: string;
  soundDescription?: string;
  audienceProfile?: string;
  positioning?: string;
  careerGoals?: string;
  contentPillars?: string[];
  logoUrl: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  headingFont: string;
  bodyFont: string;
  currency: string;
  valueProposition: string;
  services: string;
  paletteSummary: string;
  typographySummary: string;
  visualDirection: string;
  voiceSummary: string;
  audience: string;
  highlights: string;
  highlightsList?: string[];
  visualIdentity: string;
  discography: string;
  discographyItems?: DocumentDiscographyItemDto[];
  socialLinks?: string;
  socialLinksList?: DocumentLinkItemDto[];
  approvedImages?: DocumentImageAssetDto[];
  pressCoverage?: DocumentPressMentionDto[];
  dnaUpdatedAt?: string;
  sourceHash?: string;
  releaseId?: string;
  releaseTitle: string;
  releaseArtistName?: string;
  releaseType?: string;
  releaseStatus?: string;
  releaseGenre?: string;
  releaseDate: string;
  releaseNarrative: string;
  releaseIsrc: string;
  releaseCoverUrl?: string;
  releaseFeaturedArtists?: string[];
  releaseTracks?: DocumentTrackItemDto[];
  releaseCredits?: DocumentCreditItemDto[];
  releaseDspLinks?: DocumentLinkItemDto[];
  releaseSmartLinks?: DocumentLinkItemDto[];
  releaseUpdatedAt?: string;
  releaseSourceHash?: string;
  verifiedFields: string[];
  missingProfileFields: Array<{ key: string; label: string; hint: string }>;
  bindings: Record<string, string>;
}

export interface DocumentRequestDto {
  id: string;
  workspaceId: string;
  userId: string;
  templateId: string;
  templateName: string;
  templateCategory?: string;
  audience?: "artist" | "brand" | "shared";
  scope?: "evergreen" | "release_specific";
  releaseId?: string;
  releaseTitle?: string;
  designFamily?: string;
  pageFormat?: string;
  templateVersion?: number;
  requestDetails: string;
  requestedFields?: Record<string, string>;
  identitySnapshot?: DocumentIdentityContextDto | null;
  verifiedFields?: string[];
  missingIdentityFields?: string[];
  status:
    | "not_requested"
    | "requested"
    | "under_review"
    | "needs_information"
    | "approved"
    | "in_production"
    | "ready"
    | "rejected"
    | "cancelled";
  adminNotes?: string;
  infoPrompt?: string;
  infoResponse?: string;
  reviewedBy?: string;
  reviewedByName?: string;
  reviewedAt?: string;
  approvedAt?: string;
  readyAt?: string;
  generatedDocumentId?: string;
  templateSnapshot?: BusinessDocumentTemplate | null;
  history?: Array<{
    status: string;
    actorId: string;
    actorName: string;
    note?: string;
    at: string;
  }>;
  workspaceName?: string;
  workspaceIdentityType?: "artist" | "brand";
  requesterName?: string;
  requesterEmail?: string;
  createdAt: string;
  updatedAt: string;
}

export interface GeneratedDocumentDto {
  id: string;
  requestId: string;
  workspaceId: string;
  userId: string;
  templateId: string;
  templateName: string;
  templateCategory?: string;
  documentType: string;
  scope?: "evergreen" | "release_specific";
  releaseId?: string;
  releaseTitle?: string;
  templateVersion: number;
  templateSnapshot: BusinessDocumentTemplate;
  title: string;
  designFamily: string;
  pageFormat: string;
  identitySnapshot: DocumentIdentityContextDto | Record<string, any>;
  resolvedValues: Record<string, string>;
  approvedBy: string;
  approvedByName: string;
  approvedAt: string;
  downloadAllowed: boolean;
  downloadCount: number;
  lastDownloadedAt?: string;
  status: "ready" | "superseded" | "revoked";
  sourceHash?: string;
  sourceUpdatedAt?: string;
  manuallyEditedKeys?: string[];
  isSelfGenerated?: boolean;
  refreshedAt?: string;
  revisionNumber?: number;
  freshness?: DocumentFreshnessDto;
  workspaceName?: string;
  workspaceIdentityType?: "artist" | "brand";
  createdAt: string;
  updatedAt: string;
}

export interface DocumentTemplateVersionDto {
  id: string;
  templateId: string;
  version: number;
  note: string;
  updatedBy: string;
  snapshot: BusinessDocumentTemplate;
  createdAt: string;
}

const TOKEN_KEY = "keedohub_session_token";

interface ClientCacheEntry {
  etag: string;
  data: any;
  timestamp: number;
}

const clientEtagCache = new Map<string, ClientCacheEntry>();
const inFlightGetRequests = new Map<string, Promise<any>>();

export function invalidateClientCache(predicate?: (key: string) => boolean) {
  if (!predicate) {
    clientEtagCache.clear();
    return;
  }
  for (const key of Array.from(clientEtagCache.keys())) {
    if (predicate(key)) {
      clientEtagCache.delete(key);
    }
  }
}

export function clearClientCache() {
  clientEtagCache.clear();
  inFlightGetRequests.clear();
}

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null) {
  try {
    if (token) {
      localStorage.setItem(TOKEN_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_KEY);
      clearClientCache();
    }
  } catch (e) {
    console.error("Failed to store token", e);
  }
}

export const AUTH_EXPIRED_EVENT = "keedohub:auth-expired";

export async function apiRequest<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const method = (options.method || "GET").toUpperCase();
  const token = getStoredToken();
  const isGet = method === "GET";

  // For GET requests, coalesce identical in-flight requests (scoped to token + endpoint)
  // so concurrent components or strict-mode mounts don't duplicate identical network calls
  const coalesceKey = isGet ? `${token || "anon"}:${endpoint}` : null;
  if (coalesceKey && inFlightGetRequests.has(coalesceKey)) {
    const inFlight = inFlightGetRequests.get(coalesceKey)! as Promise<T>;
    if (options.signal) {
      if (options.signal.aborted) {
        throw new DOMException("The user aborted a request.", "AbortError");
      }
      return new Promise<T>((resolve, reject) => {
        const onAbort = () => {
          options.signal?.removeEventListener("abort", onAbort);
          reject(new DOMException("The user aborted a request.", "AbortError"));
        };
        options.signal?.addEventListener("abort", onAbort);
        inFlight.then(
          (res) => {
            options.signal?.removeEventListener("abort", onAbort);
            resolve(res);
          },
          (err) => {
            options.signal?.removeEventListener("abort", onAbort);
            reject(err);
          }
        );
      });
    }
    return inFlight;
  }

  const executeRequest = async (): Promise<T> => {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      ...(options.headers as Record<string, string>),
    };

    if (token) {
      headers["Authorization"] = `Bearer ${token}`;
    }

    const cacheKey = `${token || "anon"}:${endpoint}`;
    const skipClientCache = options.cache === "no-store";
    // Attach If-None-Match if we have a valid cached entry for conditional GET
    if (isGet && !skipClientCache && clientEtagCache.has(cacheKey)) {
      const cached = clientEtagCache.get(cacheKey)!;
      if (cached.etag && !headers["If-None-Match"]) {
        headers["If-None-Match"] = cached.etag;
      }
    }

    let response: Response;
    let attempt = 0;
    while (true) {
      attempt++;
      try {
        response = await fetch(endpoint, {
          ...options,
          headers,
        });
        break;
      } catch (fetchErr: any) {
        // Retry up to 2 times with backoff on transient TypeError network failures for idempotent GET requests
        const isAbort = fetchErr instanceof DOMException && fetchErr.name === "AbortError";
        const isTransient = fetchErr instanceof TypeError;
        const isOnline = typeof navigator === "undefined" || navigator.onLine !== false;
        if (isGet && isTransient && !isAbort && isOnline && attempt < 3 && !options.signal?.aborted) {
          const delayMs = attempt === 1 ? 300 : 900;
          await new Promise((r) => setTimeout(r, delayMs));
          continue;
        }
        throw fetchErr;
      }
    }

    // Handle HTTP 304 Not Modified
    if (response.status === 304) {
      const cached = clientEtagCache.get(cacheKey);
      if (cached && cached.data !== undefined) {
        return cached.data as T;
      }
      // Retry once without If-None-Match if browser returned 304 after client cache invalidation
      const freshHeaders = { ...headers };
      delete freshHeaders["If-None-Match"];
      response = await fetch(endpoint, {
        ...options,
        cache: "no-store",
        headers: freshHeaders,
      });
      if (response.status === 304) {
        throw new Error(
          `HTTP 304 Not Modified received without cached client data for ${endpoint}`
        );
      }
    }

    if (!response.ok) {
      if (response.status === 401) {
        setStoredToken(null);
        clearClientCache();
        try {
          window.dispatchEvent(new CustomEvent(AUTH_EXPIRED_EVENT));
        } catch {
          /* not in a browser context */
        }
      }
      let errorMsg = `HTTP Error ${response.status}`;
      let errorCode: string | undefined;
      let fieldErrors: Record<string, string> | undefined;
      let errJson: any = undefined;
      try {
        errJson = await response.json();
        if (errJson?.error) errorMsg = errJson.error;
        if (errJson?.code) errorCode = errJson.code;
        if (errJson?.fieldErrors) fieldErrors = errJson.fieldErrors;
      } catch {
        // fallback
      }
      const err: any = new Error(errorMsg);
      err.status = response.status;
      if (errorCode) err.code = errorCode;
      if (fieldErrors) err.fieldErrors = fieldErrors;
      if (errJson && typeof errJson === "object") {
        err.details = errJson;
        if (errJson.presenceQualityGate) {
          err.presenceQualityGate = errJson.presenceQualityGate;
        }
      }
      throw err;
    }

    // Parse response
    let data: T;
    if (response.status === 204) {
      data = undefined as unknown as T;
    } else {
      data = await response.json();
    }

    // Cache successful GET response if ETag header is present
    if (isGet && !skipClientCache) {
      const etagHeader = response.headers.get("ETag");
      if (etagHeader) {
        clientEtagCache.set(cacheKey, {
          etag: etagHeader,
          data,
          timestamp: Date.now(),
        });
      }
    }

    return data;
  };

  if (coalesceKey) {
    const promise = executeRequest().finally(() => {
      inFlightGetRequests.delete(coalesceKey);
    });
    inFlightGetRequests.set(coalesceKey, promise);
    return promise;
  }

  return executeRequest();
}

const request = apiRequest;

async function downloadAuthorizedFile(url: string, fallbackFilename: string): Promise<void> {
  const token = getStoredToken();
  const headers: Record<string, string> = {};
  if (token) headers["Authorization"] = `Bearer ${token}`;
  const res = await fetch(url, { headers });
  if (!res.ok) {
    let message = `Download failed (HTTP ${res.status})`;
    try {
      const parsed = await res.json();
      if (parsed?.error) message = parsed.error;
    } catch {
      /* ignore non-json */
    }
    throw new Error(message);
  }
  const blob = await res.blob();
  const cd = res.headers.get("Content-Disposition") || "";
  const match = /filename\*?=(?:UTF-8''|")?([^";\n]+)"?/i.exec(cd);
  const resolvedName = match?.[1] ? decodeURIComponent(match[1].trim()) : fallbackFilename;
  const objUrl = URL.createObjectURL(blob);
  try {
    const a = document.createElement("a");
    a.href = objUrl;
    a.download = resolvedName;
    a.style.display = "none";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  } finally {
    setTimeout(() => URL.revokeObjectURL(objUrl), 1500);
  }
}

export const api = {
  auth: {
    signup: async (data: {
      email: string;
      password: string;
      fullName: string;
      identityType?: IdentityType;
      workspaceName?: string;
      bio?: string;
      genreOrNiche?: string;
      attributionSource?: string;
      attribution?: Record<string, any>;
    }) => {
      const res = await request<{
        token: string;
        user: User;
        activeWorkspace: Workspace;
        workspaces: Workspace[];
        isDemo?: boolean;
      }>("/api/auth/signup", {
        method: "POST",
        body: JSON.stringify(data),
      });
      setStoredToken(res.token);
      return res;
    },

    login: async (credentials: { email: string; password: string }) => {
      const res = await request<{
        token: string;
        user: User;
        workspaces: Workspace[];
        activeWorkspace: Workspace;
        isDemo?: boolean;
      }>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify(credentials),
      });
      setStoredToken(res.token);
      return res;
    },

    me: async () => {
      const res = await request<{
        token?: string;
        user: User;
        workspaces: Workspace[];
        activeWorkspace: Workspace;
        isDemo?: boolean;
      }>("/api/auth/me");
      if (res.token) {
        setStoredToken(res.token);
      }
      return res;
    },

    updateProfile: async (patch: { fullName?: string; avatarUrl?: string }) => {
      return request<{ user: User }>("/api/auth/me", {
        method: "PATCH",
        body: JSON.stringify(patch),
      });
    },

    requestVerification: async () => {
      return request<{
        alreadyVerified?: boolean;
        emailVerified: boolean;
        expiresAt?: string;
        message: string;
        verificationTokenPreview?: string;
      }>("/api/auth/verification/request", {
        method: "POST",
      });
    },

    confirmVerification: async (token: string) => {
      return request<{
        verified: boolean;
        emailVerified: boolean;
        emailVerifiedAt?: string;
        message: string;
      }>("/api/auth/verification/confirm", {
        method: "POST",
        body: JSON.stringify({ token }),
      });
    },

    logout: async () => {
      try {
        await request("/api/auth/logout", { method: "POST" });
      } catch (err) {
        // Best-effort server logout: local session cleanup must still succeed if offline/restarting.
        if (!(err instanceof TypeError)) {
          console.warn("[Auth] Server logout notice:", err);
        }
      } finally {
        setStoredToken(null);
      }
    },

    // Demo preview mode - creates temporary demo session with sample customer data
    demo: async (demoType: "artist" | "brand", demoTier: "pro" | "premier" = "pro") => {
      const res = await request<{
        token: string;
        user: any;
        workspace: any;
        isDemo: boolean;
        demoType: string;
        demoTier?: "pro" | "premier";
      }>("/api/auth/demo", {
        method: "POST",
        body: JSON.stringify({ demoType, demoTier }),
      });
      setStoredToken(res.token);
      return res;
    },

    // Switch isolated Demo Artist workspace between Pro and Premier (non-production demo sessions only)
    switchDemoTier: async (demoTier: "pro" | "premier") => {
      return request<{
        success: boolean;
        demoTier: "pro" | "premier";
        planCode: "artist_pro" | "artist_premier";
        subscription: SubscriptionState;
        entitlements: EvaluatedWorkspaceEntitlements;
      }>("/api/auth/demo/switch-tier", {
        method: "POST",
        body: JSON.stringify({ demoTier }),
      });
    },

    // Temporary Dev Admin sandbox session (disabled in production)
    demoAdmin: async () => {
      const res = await request<{
        token: string;
        user: User;
        workspaces: Workspace[];
        activeWorkspace: Workspace | null;
        isDemo: boolean;
        demoType: string;
        sandboxNote?: string;
      }>("/api/auth/demo/admin", {
        method: "POST",
      });
      setStoredToken(res.token);
      return res;
    },

    setupStatus: async () => {
      return request<{
        ownerAdminClaimed: boolean;
        envBootstrapConfigured: boolean;
        allowFirstRunClaim: boolean;
        demoEnabled: boolean;
        adminDemoEnabled?: boolean;
      }>("/api/auth/setup-status");
    },

    claimInitialOwner: async (data: {
      email: string;
      password: string;
      fullName: string;
    }) => {
      const res = await request<{
        token: string;
        user: User;
        workspaces: Workspace[];
        activeWorkspace: Workspace | null;
        isDemo?: boolean;
      }>("/api/auth/bootstrap-owner", {
        method: "POST",
        body: JSON.stringify(data),
      });
      setStoredToken(res.token);
      return res;
    },

    requestPasswordReset: async (email: string) => {
      return request<{
        ok: boolean;
        message: string;
        resetTokenPreview?: string;
        expiresAt?: string;
      }>("/api/auth/password-reset/request", {
        method: "POST",
        body: JSON.stringify({ email }),
      });
    },

    confirmPasswordReset: async (data: { token: string; newPassword: string }) => {
      return request<{ ok: boolean; message: string }>("/api/auth/password-reset/confirm", {
        method: "POST",
        body: JSON.stringify(data),
      });
    },
  },

  workspaces: {
    list: async () => {
      return request<{ workspaces: Workspace[] }>("/api/workspaces");
    },

    create: async (data: {
      name: string;
      identityType: IdentityType;
      bio?: string;
      genreOrNiche?: string;
      avatarUrl?: string;
    }) => {
      return request<{ workspace: Workspace }>("/api/workspaces", {
        method: "POST",
        body: JSON.stringify(data),
      });
    },

    initializeOnboarding: async (payload: OnboardingPayload) => {
      return request<OnboardingInitializationResult>("/api/onboarding/initialize", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    interpretOnboardingPrompt: async (prompt: string, currentIdentity?: IdentityType) => {
      return request<OnboardingAIInterpretation>("/api/onboarding/interpret", {
        method: "POST",
        body: JSON.stringify({ prompt, currentIdentity }),
      });
    },

    getOnboardingDraft: async (workspaceId?: string) => {
      const qs = workspaceId ? `?workspaceId=${encodeURIComponent(workspaceId)}` : "";
      return request<{ success: boolean; draft: OnboardingDraftRecord | null }>(`/api/onboarding/draft${qs}`);
    },

    saveOnboardingDraft: async (payload: {
      workspaceId?: string;
      identityType: IdentityType;
      currentStep?: number;
      fields?: Record<string, any>;
      pendingHandoff?: PendingPublicHandoff | null;
    }) => {
      return request<{ success: boolean; draft: OnboardingDraftRecord }>("/api/onboarding/draft", {
        method: "PUT",
        body: JSON.stringify(payload),
      });
    },

    skipOnboarding: async (payload: {
      workspaceId?: string;
      identityType: IdentityType;
      currentStep?: number;
      fields?: Record<string, any>;
    }) => {
      return request<{ success: boolean; draft: OnboardingDraftRecord }>("/api/onboarding/skip", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    getOverview: async (workspaceId: string) => {
      return request<{
        workspace: Workspace;
        stats: {
          totalProjects: number;
          activeProjects: number;
          pendingTasks: number;
          totalAssets: number;
          totalReleases: number;
          scheduledReleases: number;
          totalCampaigns: number;
          totalContentItems: number;
          upcomingContent: number;
          totalFolders: number;
          totalMilestones: number;
        };
        latestRelease: Release | null;
        latestProject: Project | null;
        latestCampaign: Campaign | null;
        recentAssets: Asset[];
        upcomingContent: ContentItem[];
        creativeMemory: CreativeMemory;
        unreadNotificationsCount: number;
        recentActivity: ActivityLog[];
        attentionItems: AttentionItem[];
        recommendations: CreativeRecommendation[];
        milestones: Milestone[];
        pendingTasks: TaskItem[];
        folders: Folder[];
      }>(`/api/workspaces/${workspaceId}/overview`);
    },

    update: async (workspaceId: string, updates: Partial<Workspace>) => {
      return request<{ workspace: Workspace }>(`/api/workspaces/${workspaceId}`, {
        method: "PUT",
        body: JSON.stringify(updates),
      });
    },

    delete: async (workspaceId: string) => {
      return request<{ message: string }>(`/api/workspaces/${workspaceId}`, {
        method: "DELETE",
      });
    },
  },

  tasks: {
    list: async (workspaceId: string) => {
      return request<{ tasks: TaskItem[] }>(`/api/workspaces/${workspaceId}/tasks`);
    },

    create: async (workspaceId: string, task: Partial<TaskItem> & { text: string }) => {
      return request<{ task: TaskItem }>(`/api/workspaces/${workspaceId}/tasks`, {
        method: "POST",
        body: JSON.stringify(task),
      });
    },

    update: async (workspaceId: string, taskId: string, updates: Partial<TaskItem>) => {
      return request<{ task: TaskItem }>(`/api/workspaces/${workspaceId}/tasks/${taskId}`, {
        method: "PUT",
        body: JSON.stringify(updates),
      });
    },

    delete: async (workspaceId: string, taskId: string) => {
      return request<{ message: string }>(`/api/workspaces/${workspaceId}/tasks/${taskId}`, {
        method: "DELETE",
      });
    },
  },

  folders: {
    list: async (workspaceId: string) => {
      return request<{ folders: Folder[] }>(`/api/workspaces/${workspaceId}/folders`);
    },

    create: async (workspaceId: string, folder: Partial<Folder> & { name: string }) => {
      return request<{ folder: Folder }>(`/api/workspaces/${workspaceId}/folders`, {
        method: "POST",
        body: JSON.stringify(folder),
      });
    },

    update: async (workspaceId: string, folderId: string, updates: Partial<Folder>) => {
      return request<{ folder: Folder }>(`/api/workspaces/${workspaceId}/folders/${folderId}`, {
        method: "PUT",
        body: JSON.stringify(updates),
      });
    },

    delete: async (workspaceId: string, folderId: string) => {
      return request<{ message: string }>(`/api/workspaces/${workspaceId}/folders/${folderId}`, {
        method: "DELETE",
      });
    },
  },

  milestones: {
    list: async (workspaceId: string, projectId?: string, releaseId?: string) => {
      const params = new URLSearchParams();
      if (projectId) params.set("projectId", projectId);
      if (releaseId) params.set("releaseId", releaseId);
      const url = params.size
        ? `/api/workspaces/${workspaceId}/milestones?${params.toString()}`
        : `/api/workspaces/${workspaceId}/milestones`;
      return request<{ milestones: Milestone[] }>(url);
    },

    create: async (workspaceId: string, milestone: Partial<Milestone> & { title: string; targetDate: string }) => {
      return request<{ milestone: Milestone }>(`/api/workspaces/${workspaceId}/milestones`, {
        method: "POST",
        body: JSON.stringify(milestone),
      });
    },

    update: async (workspaceId: string, milestoneId: string, updates: Partial<Milestone>) => {
      return request<{ milestone: Milestone }>(`/api/workspaces/${workspaceId}/milestones/${milestoneId}`, {
        method: "PUT",
        body: JSON.stringify(updates),
      });
    },

    delete: async (workspaceId: string, milestoneId: string) => {
      return request<{ message: string }>(`/api/workspaces/${workspaceId}/milestones/${milestoneId}`, {
        method: "DELETE",
      });
    },
  },

  search: {
    query: async (workspaceId: string, q: string) => {
      return request<{ results: GlobalSearchResult[] }>(`/api/workspaces/${workspaceId}/search?q=${encodeURIComponent(q)}`);
    },
  },

  intelligence: {
    getAttention: async (workspaceId: string) => {
      return request<{ attention: AttentionItem[] }>(`/api/workspaces/${workspaceId}/attention`);
    },
    getRecommendations: async (workspaceId: string) => {
      return request<{ recommendations: CreativeRecommendation[] }>(`/api/workspaces/${workspaceId}/recommendations`);
    },
    evaluateBriefDirection: async (
      workspaceId: string,
      payload: {
        title?: string;
        briefText?: string;
        serviceType?: string;
        format?: string;
        aspectRatio?: string;
        platform?: string;
        releaseId?: string;
        productId?: string;
        momentId?: string;
        projectId?: string;
        candidateFamilyId?: string;
      }
    ) => {
      return request<{ success: boolean; direction: ClientBriefDirectionAssist }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/intelligence/brief-direction`,
        {
          method: "POST",
          body: JSON.stringify(payload),
        }
      );
    },
  },

  projects: {
    list: async (workspaceId: string) => {
      return request<{ projects: Project[] }>(`/api/workspaces/${workspaceId}/projects`);
    },

    create: async (workspaceId: string, project: Partial<Project>) => {
      return request<{ project: Project }>(`/api/workspaces/${workspaceId}/projects`, {
        method: "POST",
        body: JSON.stringify(project),
      });
    },

    update: async (workspaceId: string, projectId: string, updates: Partial<Project>) => {
      return request<{ project: Project }>(`/api/workspaces/${workspaceId}/projects/${projectId}`, {
        method: "PUT",
        body: JSON.stringify(updates),
      });
    },

    delete: async (workspaceId: string, projectId: string) => {
      return request<{ message: string }>(`/api/workspaces/${workspaceId}/projects/${projectId}`, {
        method: "DELETE",
      });
    },
  },

  assets: {
    list: async (workspaceId: string, options?: { scope?: "all" | "non_release" | "release" }) => {
      const qs =
        options?.scope && options.scope !== "all"
          ? `?scope=${encodeURIComponent(options.scope)}`
          : "";
      return request<{ assets: Asset[] }>(`/api/workspaces/${workspaceId}/assets${qs}`);
    },

    create: async (workspaceId: string, asset: Partial<Asset>) => {
      return request<{ asset: Asset }>(`/api/workspaces/${workspaceId}/assets`, {
        method: "POST",
        body: JSON.stringify(asset),
      });
    },

    update: async (workspaceId: string, assetId: string, updates: Partial<Asset>) => {
      return request<{ asset: Asset }>(`/api/workspaces/${workspaceId}/assets/${assetId}`, {
        method: "PUT",
        body: JSON.stringify(updates),
      });
    },

    delete: async (workspaceId: string, assetId: string) => {
      return request<{ message: string }>(`/api/workspaces/${workspaceId}/assets/${assetId}`, {
        method: "DELETE",
      });
    },
  },

  releases: {
    list: async (workspaceId: string, options?: { includeArchived?: boolean }) => {
      const qs = options?.includeArchived ? "?includeArchived=true" : "";
      return request<{ releases: Release[] }>(`/api/workspaces/${workspaceId}/releases${qs}`);
    },

    create: async (workspaceId: string, release: Partial<Release> & { requireCoreAssets?: boolean }) => {
      return request<{ release: Release }>(`/api/workspaces/${workspaceId}/releases`, {
        method: "POST",
        body: JSON.stringify(release),
      });
    },

    createWithAssets: async (
      workspaceId: string,
      payload: {
        title: string;
        artistName: string;
        releaseType: string;
        releaseDate: string;
        primaryGenre?: string;
        genre?: string;
        secondaryGenres?: string[];
        featuredArtists?: string[];
        producer?: string;
        songwriter?: string;
        songStory?: string;
        creativeNotes?: string;
        targetPlatforms?: string[];
        streamingLink?: string;
        smartLinkUrl?: string;
        preSaveLink?: string;
        upc?: string;
        isrc?: string;
        projectId?: string;
        autoSeedStarterWorkflow?: boolean;
        coverArtwork:
          | { mode: "upload"; dataUrl: string; fileName: string }
          | { mode: "asset"; assetId: string }
          | { mode: "request"; brief?: string };
        masterAudioTracks: Array<{
          fileName: string;
          mimeType: string;
          dataUrl?: string;
          file?: File;
          fileSizeBytes?: number;
          trackTitle?: string;
          trackNumber?: number;
          directUpload?: boolean;
        }>;
      },
      options?: {
        onProgress?: (percent: number) => void;
        onStageChange?: (stage: AudioUploadStage) => void;
        binaryThresholdBytes?: number;
        jsonThresholdBytes?: number;
      }
    ): Promise<{ release: Release; asset?: Asset; tracks: any[]; awaitingCoverArtwork?: boolean }> => {
      const idempotencyKey = `relreq_${
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID().replace(/-/g, "")
          : `${Date.now()}_${Math.random().toString(36).slice(2, 12)}`
      }`;
      const sendCreateWithAssetsPayload = (
        bodyPayload: any,
        onXhrProgress?: (percent: number) => void
      ): Promise<{ release: Release; asset?: Asset; tracks: any[]; awaitingCoverArtwork?: boolean }> => {
        return new Promise((resolve, reject) => {
          const xhr = new XMLHttpRequest();
          const url = `/api/workspaces/${encodeURIComponent(workspaceId)}/releases/create-with-assets`;
          xhr.open("POST", url, true);
          const token = getStoredToken();
          if (token) {
            xhr.setRequestHeader("Authorization", `Bearer ${token}`);
          }
          xhr.setRequestHeader("Content-Type", "application/json");
          xhr.setRequestHeader("Idempotency-Key", idempotencyKey);

          xhr.upload.onprogress = (evt) => {
            if (evt.lengthComputable && onXhrProgress) {
              onXhrProgress(Math.min(95, Math.round((evt.loaded / evt.total) * 100)));
            }
          };

          xhr.onload = () => {
            let parsed: any = null;
            try {
              parsed = xhr.responseText ? JSON.parse(xhr.responseText) : null;
            } catch {
              parsed = null;
            }
            if (xhr.status === 401) {
              setStoredToken(null);
              window.dispatchEvent(new CustomEvent(AUTH_EXPIRED_EVENT));
            }
            if (xhr.status >= 200 && xhr.status < 300) {
              resolve(parsed);
            } else {
              const err: any = new Error(parsed?.error || `Failed to create release (HTTP ${xhr.status})`);
              err.status = xhr.status;
              err.code = parsed?.code;
              err.fieldErrors = parsed?.fieldErrors;
              reject(err);
            }
          };

          xhr.onerror = () => reject(new Error("Network error while uploading release audio and artwork"));
          xhr.send(JSON.stringify(bodyPayload));
        });
      };

      const tracks = payload.masterAudioTracks || [];
      for (const track of tracks) {
        if (track.file) {
          const validationErr = validateAudioFileForUpload(track.file);
          if (validationErr) {
            options?.onStageChange?.("failed");
            throw createUploadError(validationErr, { code: "INVALID_AUDIO_FILE", status: 400, retryable: false });
          }
        }
      }

      const filesForThreshold = tracks.map((t) => t.file).filter((f): f is File => Boolean(f));
      const allTracksHaveFileObjects = tracks.length > 0 && filesForThreshold.length === tracks.length;
      const estimatedCoverBytes =
        payload.coverArtwork.mode === "upload"
          ? Math.ceil((payload.coverArtwork.dataUrl?.length || 0) * 0.75)
          : 0;
      const shouldUseDirectR2 =
        allTracksHaveFileObjects &&
        shouldUseDirectR2ForCreateRelease({
          audioFiles: filesForThreshold,
          coverSizeBytes: estimatedCoverBytes,
          binaryThresholdBytes: options?.binaryThresholdBytes,
          jsonThresholdBytes: options?.jsonThresholdBytes,
        });

      const sendInlineFallback = async () => {
        options?.onStageChange?.("uploading");
        const inlineTracks = await Promise.all(
          tracks.map(async (t, idx) => ({
            fileName: t.fileName,
            mimeType: t.mimeType,
            dataUrl: t.dataUrl || (t.file ? await readFileAsDataUrlClient(t.file, t.fileName || `Track ${idx + 1}`) : ""),
            trackTitle: t.trackTitle,
            trackNumber: t.trackNumber ?? idx + 1,
          }))
        );
        const inlineRes = await sendCreateWithAssetsPayload(
          { ...payload, masterAudioTracks: inlineTracks },
          (pct) => options?.onProgress?.(pct)
        );
        invalidateReleaseClientCache(workspaceId);
        options?.onStageChange?.("completed");
        options?.onProgress?.(100);
        return inlineRes;
      };

      if (!shouldUseDirectR2) {
        return sendInlineFallback();
      }

      options?.onStageChange?.("presigning");
      options?.onProgress?.(5);

      const directCreatePayload = {
        ...payload,
        masterAudioTracks: tracks.map((t, idx) => ({
          fileName: t.fileName,
          mimeType: t.mimeType || t.file?.type || "audio/mpeg",
          fileSizeBytes: t.file!.size,
          trackTitle: t.trackTitle,
          trackNumber: t.trackNumber ?? idx + 1,
          directUpload: true,
        })),
      };

      let created: { release: Release; asset?: Asset; tracks: any[]; awaitingCoverArtwork?: boolean };
      try {
        created = await sendCreateWithAssetsPayload(directCreatePayload, (pct) => {
          options?.onProgress?.(Math.min(12, Math.max(5, Math.round(5 + (pct / 100) * 7))));
        });
      } catch (err: any) {
        if (err?.code === "OBJECT_STORAGE_NOT_CONFIGURED") {
          return sendInlineFallback();
        }
        options?.onStageChange?.("failed");
        throw err;
      }

      let latestRelease = created.release;
      try {
        for (let i = 0; i < tracks.length; i++) {
          const track = tracks[i];
          const completed = await runDirectR2AudioUpload({
            workspaceId,
            releaseId: created.release.id,
            file: track.file!,
            trackTitle: track.trackTitle,
            trackNumber: track.trackNumber ?? i + 1,
            mode: "track",
            finalizeReleaseCreation: i === tracks.length - 1,
            onStageChange: options?.onStageChange,
            onProgress: (trackPct) => {
              const overall = Math.min(99, Math.round(14 + ((i + trackPct / 100) / tracks.length) * 85));
              options?.onProgress?.(overall);
            },
            presign: (wsId, relId, reqBody) => api.releases.presignAudio(wsId, relId, reqBody),
            complete: (wsId, relId, reqBody) => api.releases.completeAudio(wsId, relId, reqBody),
          });
          latestRelease = completed.release;
        }
      } catch (uploadErr: any) {
        await api.releases
          .delete(workspaceId, created.release.id, "Rolled back after audio upload failure")
          .catch(() => undefined);
        invalidateReleaseClientCache(workspaceId);
        if (uploadErr?.code === "OBJECT_STORAGE_NOT_CONFIGURED") {
          return sendInlineFallback();
        }
        options?.onStageChange?.("failed");
        throw uploadErr;
      }

      invalidateReleaseClientCache(workspaceId);
      options?.onStageChange?.("completed");
      options?.onProgress?.(100);
      return {
        release: latestRelease,
        asset: created.asset,
        tracks: latestRelease.tracks || [],
        awaitingCoverArtwork: created.awaitingCoverArtwork,
      };
    },

    update: async (workspaceId: string, releaseId: string, updates: Partial<Release> & { requireCoreAssets?: boolean }) => {
      return request<{ release: Release }>(`/api/workspaces/${workspaceId}/releases/${releaseId}`, {
        method: "PUT",
        body: JSON.stringify(updates),
      });
    },

    delete: async (workspaceId: string, releaseId: string, reason?: string) => {
      return request<{ action?: "deleted" | "archived"; message: string; release?: Release }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/releases/${encodeURIComponent(releaseId)}`,
        {
          method: "DELETE",
          ...(reason ? { body: JSON.stringify({ reason }) } : {}),
        }
      );
    },

    archive: async (workspaceId: string, releaseId: string, reason?: string) => {
      return request<{ release: Release; message: string }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/releases/${encodeURIComponent(releaseId)}/archive`,
        {
          method: "POST",
          body: JSON.stringify({ reason }),
        }
      );
    },

    cancel: async (workspaceId: string, releaseId: string, reason?: string) => {
      return request<{ release: Release; cancelledRequestIds: string[]; cancelledJobIds: string[] }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/releases/${encodeURIComponent(releaseId)}/cancel`,
        {
          method: "POST",
          body: JSON.stringify({ reason }),
        }
      );
    },

    saveBlueprint: async (
      workspaceId: string,
      releaseId: string,
      payload: {
        blueprint?: any;
        forceRefresh?: boolean;
        smartLinks?: Record<string, string>;
        publicEnabled?: boolean;
        publicSlug?: string;
        visualDirectionOverride?: Record<string, string>;
      }
    ) => {
      return request<{ release: Release; releaseBlueprint: any }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/releases/${encodeURIComponent(releaseId)}/blueprint`,
        {
          method: "PUT",
          body: JSON.stringify(payload),
        }
      );
    },

    saveGrowthPlan: async (
      workspaceId: string,
      releaseId: string,
      growthPlan: Partial<ReleaseGrowthPlan>
    ) => {
      return request<{ success: boolean; release: Release; growthPlan: ReleaseGrowthPlan }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/releases/${encodeURIComponent(releaseId)}/growth-plan`,
        {
          method: "PUT",
          body: JSON.stringify(growthPlan),
        }
      );
    },

    getEditorialDraftStatus: async (workspaceId: string, releaseId: string) => {
      return request<{
        exists: boolean;
        status: "draft" | "published" | null;
        editorialStage: string | null;
        slug: string;
        url: string | null;
        updatedAt: string | null;
      }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/releases/${encodeURIComponent(releaseId)}/editorial-draft`
      );
    },

    createEditorialDraft: async (workspaceId: string, releaseId: string) => {
      return request<{ success: boolean; post: CmsBlogPost; message: string }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/releases/${encodeURIComponent(releaseId)}/editorial-draft`,
        {
          method: "POST",
        }
      );
    },

    syncStarterWorkflow: async (
      workspaceId: string,
      releaseId: string,
      opts?: { includeMilestones?: boolean; includeContent?: boolean }
    ) => {
      return request<{
        success: boolean;
        createdMilestones: Milestone[];
        createdContentItems: ContentItem[];
      }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/releases/${encodeURIComponent(releaseId)}/starter-workflow`,
        {
          method: "POST",
          body: JSON.stringify(opts || {}),
        }
      );
    },

    uploadCover: async (
      workspaceId: string,
      releaseId: string,
      file: File
    ): Promise<{
      release: Release;
      asset: Asset;
      inspection: {
        format: string;
        mimeType: string;
        width: number;
        height: number;
        aspectRatio: string;
        sizeBytes: number;
        warnings: string[];
      };
    }> => {
      const token = getStoredToken();
      const resp = await fetch(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/releases/${encodeURIComponent(releaseId)}/cover`,
        {
          method: "POST",
          headers: {
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            "x-file-name": encodeURIComponent(file.name),
            "Content-Type": file.type || "application/octet-stream",
          },
          body: file,
        }
      );
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        throw new Error(data?.error || `Cover upload failed (HTTP ${resp.status})`);
      }
      return data;
    },

    listAvailableCovers: (
      workspaceId: string,
      releaseId?: string
    ): Promise<{
      covers: Array<{
        id: string;
        name: string;
        url: string;
        dimensions: string;
        mimeType: string;
        size: number;
        createdAt: string;
        source: "artwork_studio" | "studio_delivery" | "cover_vault";
        artworkPurpose: string;
        attachedReleaseId?: string;
      }>;
    }> => {
      const qs = releaseId ? `?releaseId=${encodeURIComponent(releaseId)}` : "";
      return apiRequest(
        `/workspaces/${encodeURIComponent(workspaceId)}/releases/available-covers${qs}`
      );
    },

    attachCoverFromAsset: (
      workspaceId: string,
      releaseId: string,
      assetId: string
    ): Promise<{ release: Release; asset: Asset }> =>
      apiRequest(
        `/workspaces/${encodeURIComponent(workspaceId)}/releases/${encodeURIComponent(releaseId)}/cover/from-asset`,
        {
          method: "POST",
          body: JSON.stringify({ assetId }),
        }
      ),

    presignAudio: async (
      workspaceId: string,
      releaseId: string,
      payload: AudioPresignRequest
    ): Promise<AudioPresignResponse> => {
      return request<AudioPresignResponse>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/releases/${encodeURIComponent(releaseId)}/audio/presign`,
        {
          method: "POST",
          body: JSON.stringify(payload),
        }
      );
    },

    completeAudio: async (
      workspaceId: string,
      releaseId: string,
      payload: { uploadId: string; finalizeReleaseCreation?: boolean }
    ): Promise<AudioCompleteResponse> => {
      const res = await request<AudioCompleteResponse>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/releases/${encodeURIComponent(releaseId)}/audio/complete`,
        {
          method: "POST",
          body: JSON.stringify(payload),
        }
      );
      invalidateReleaseClientCache(workspaceId);
      return res;
    },

    uploadTrack: async (
      workspaceId: string,
      releaseId: string,
      file: File,
      options?: {
        trackId?: string;
        trackTitle?: string;
        trackNumber?: number;
        onProgress?: (percent: number) => void;
        onStageChange?: (stage: AudioUploadStage) => void;
        directUploadThresholdBytes?: number;
      }
    ): Promise<{ asset: Asset; track: any; release: Release }> => {
      const validationErr = validateAudioFileForUpload(file);
      if (validationErr) {
        options?.onStageChange?.("failed");
        throw createUploadError(validationErr, { code: "INVALID_AUDIO_FILE", status: 400, retryable: false });
      }

      const sendLegacyTrackUpload = () =>
        new Promise<{ asset: Asset; track: any; release: Release }>((resolve, reject) => {
          options?.onStageChange?.("uploading");
          const xhr = new XMLHttpRequest();
          const url = `/api/workspaces/${encodeURIComponent(workspaceId)}/releases/${encodeURIComponent(releaseId)}/tracks`;
          xhr.open("POST", url, true);
          const token = getStoredToken();
          if (token) {
            xhr.setRequestHeader("Authorization", `Bearer ${token}`);
          }
          xhr.setRequestHeader("x-file-name", encodeURIComponent(file.name));
          if (options?.trackTitle) xhr.setRequestHeader("x-track-title", encodeURIComponent(options.trackTitle));
          if (options?.trackId) xhr.setRequestHeader("x-track-id", encodeURIComponent(options.trackId));
          if (options?.trackNumber) xhr.setRequestHeader("x-track-number", String(options.trackNumber));
          xhr.setRequestHeader("Content-Type", file.type || "application/octet-stream");

          xhr.upload.onprogress = (evt) => {
            if (evt.lengthComputable && options?.onProgress) {
              options.onProgress(Math.min(99, Math.round((evt.loaded / evt.total) * 100)));
            }
          };

          xhr.onload = () => {
            let parsed: any = null;
            try {
              parsed = xhr.responseText ? JSON.parse(xhr.responseText) : null;
            } catch {
              parsed = null;
            }
            if (xhr.status === 401) {
              setStoredToken(null);
              window.dispatchEvent(new CustomEvent(AUTH_EXPIRED_EVENT));
            }
            if (xhr.status >= 200 && xhr.status < 300) {
              invalidateReleaseClientCache(workspaceId);
              options?.onStageChange?.("completed");
              options?.onProgress?.(100);
              resolve(parsed);
            } else {
              options?.onStageChange?.("failed");
              reject(
                createUploadError(parsed?.error || `Track upload failed (HTTP ${xhr.status})`, {
                  code: parsed?.code,
                  status: xhr.status,
                })
              );
            }
          };

          xhr.onerror = () => {
            options?.onStageChange?.("failed");
            reject(new Error("Network error while uploading track"));
          };
          xhr.send(file);
        });

      if (shouldUseDirectR2AudioUpload(file.size, options?.directUploadThresholdBytes)) {
        try {
          const completed = await runDirectR2AudioUpload({
            workspaceId,
            releaseId,
            file,
            trackId: options?.trackId,
            trackTitle: options?.trackTitle,
            trackNumber: options?.trackNumber,
            mode: "track",
            onProgress: options?.onProgress,
            onStageChange: options?.onStageChange,
            presign: (wsId, relId, reqBody) => api.releases.presignAudio(wsId, relId, reqBody),
            complete: (wsId, relId, reqBody) => api.releases.completeAudio(wsId, relId, reqBody),
          });
          return {
            asset: completed.asset,
            track: completed.track || completed.release?.tracks?.[0],
            release: completed.release,
          };
        } catch (err: any) {
          if (err?.code === "OBJECT_STORAGE_NOT_CONFIGURED") {
            return sendLegacyTrackUpload();
          }
          throw err;
        }
      }

      return sendLegacyTrackUpload();
    },

    updateTrack: async (
      workspaceId: string,
      releaseId: string,
      trackId: string,
      updates: {
        title?: string;
        trackNumber?: number;
        notes?: string;
        isrc?: string;
        explicitContent?: "clean" | "explicit" | "unknown";
        isrcSource?: "artist_supplied" | "distributor_assigned" | "verified";
        isrcConfirmed?: boolean;
      }
    ) => {
      return request<{ track: any; release: Release }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/releases/${encodeURIComponent(releaseId)}/tracks/${encodeURIComponent(trackId)}`,
        {
          method: "PATCH",
          body: JSON.stringify(updates),
        }
      );
    },

    reorderTracks: async (workspaceId: string, releaseId: string, orderedTrackIds: string[]) => {
      return request<{ release: Release }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/releases/${encodeURIComponent(releaseId)}/tracks/reorder`,
        {
          method: "POST",
          body: JSON.stringify({ orderedTrackIds }),
        }
      );
    },

    removeTrack: async (workspaceId: string, releaseId: string, trackId: string) => {
      return request<{ success: boolean; release: Release; removedAssetId?: string }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/releases/${encodeURIComponent(releaseId)}/tracks/${encodeURIComponent(trackId)}`,
        { method: "DELETE" }
      );
    },

    saveLyrics: async (
      workspaceId: string,
      releaseId: string,
      payload: {
        fullText: string;
        lrcText?: string;
        language?: string;
        writers?: string[];
        bpm?: number;
        explicit?: boolean;
        status?: "draft" | "in_review" | "final";
        timingStatus?: "untimed" | "estimated" | "manually_verified" | "machine_aligned" | "final_approved";
        versions?: Array<{
          id: string;
          label: string;
          rawLyrics: string;
          status: "draft" | "in_review" | "final";
          timingStatus: "untimed" | "estimated" | "manually_verified" | "machine_aligned" | "final_approved";
          createdAt: string;
          source: "manual" | "autosave" | "ai_merge" | "restore";
          note?: string;
        }>;
        lines: Array<{
          timeMs: number;
          endMs?: number;
          timeFormatted: string;
          text: string;
          section?: string;
          timingStatus?: "untimed" | "estimated" | "manually_verified" | "machine_aligned" | "final_approved";
          wordCues?: Array<{ word: string; startMs: number; endMs?: number; status?: string }>;
        }>;
      }
    ) => {
      const res = await request<{ success: boolean; release: Release }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/releases/${encodeURIComponent(releaseId)}/lyrics`,
        {
          method: "PUT",
          body: JSON.stringify(payload),
        }
      );
      invalidateReleaseClientCache(workspaceId);
      return res;
    },

    getPlan: async (workspaceId: string, releaseId: string) => {
      return request<{ plan: ArtistReleasePlan }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/releases/${encodeURIComponent(releaseId)}/plan`
      );
    },

    reschedule: async (workspaceId: string, releaseId: string, releaseDate: string) => {
      return request<{ release: Release }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/releases/${encodeURIComponent(releaseId)}/reschedule`,
        {
          method: "POST",
          body: JSON.stringify({ releaseDate }),
        }
      );
    },

    getAiRecommendations: async (workspaceId: string, releaseId: string) => {
      return request<{ recommendations: ReleaseAiRecommendations }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/releases/${encodeURIComponent(releaseId)}/ai-recommendations`
      );
    },

    attachDemoSampleAudio: async (workspaceId: string, releaseId: string) => {
      return request<{ asset: Asset; release: Release; track?: NonNullable<Release["tracks"]>[number] }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/releases/${encodeURIComponent(releaseId)}/audio/demo-sample`,
        { method: "POST" }
      );
    },

    getCampaignKit: async (workspaceId: string, releaseId: string) => {
      return request<{
        success: boolean;
        templateLibraryVersion: string;
        needsVisualUpgrade?: boolean;
        isActivated?: boolean;
        activationAccess?: {
          unlocked: boolean;
          reason: string;
          statusLabel: string;
        };
        activation?: import("../types").ReleaseCampaignActivationState | null;
        activationCatalog?: import("../types").ReleaseActivationPackageItem[];
        inferredPackageKey?: "single" | "two_track" | "ep" | "album";
        isDemo?: boolean;
        prerequisites?: import("../utils/releaseCampaignPrerequisites").ReleaseCampaignPrerequisiteCheck;
        distributionNote?: string;
        campaignPackage: ReleaseCampaignPackage | null;
      }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/releases/${encodeURIComponent(releaseId)}/campaign-kit`
      );
    },

    requestCampaignKit: async (
      workspaceId: string,
      releaseId: string,
      options?: { forceRegenerate?: boolean; remixSeed?: number; requireComplete?: boolean }
    ) => {
      return request<{
        success: boolean;
        reused: boolean;
        prerequisites?: import("../utils/releaseCampaignPrerequisites").ReleaseCampaignPrerequisiteCheck;
        campaignPackage: ReleaseCampaignPackage;
      }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/releases/${encodeURIComponent(releaseId)}/request-campaign-kit`,
        {
          method: "POST",
          body: JSON.stringify(options || {}),
        }
      );
    },

    updateCampaignProgress: async (
      workspaceId: string,
      releaseId: string,
      deliverableKey: string,
      payload: { artistStatus: "not_started" | "in_progress" | "posted"; artistNote?: string }
    ) => {
      return request<{ success: boolean; campaignPackage: ReleaseCampaignPackage }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/releases/${encodeURIComponent(releaseId)}/campaign-kit/${encodeURIComponent(deliverableKey)}/progress`,
        {
          method: "POST",
          body: JSON.stringify(payload),
        }
      );
    },

    getCampaignExportUrl: (
      workspaceId: string,
      releaseId: string,
      deliverableKey: string,
      format: "pdf" | "txt" | "json" | "png" | "mp4" = "pdf",
      variantId?: string,
      overrides?: {
        themeMode?: "dna" | "obsidian" | "ivory";
        accentColor?: string;
        primaryColor?: string;
        headline?: string;
        releaseDate?: string;
        cta?: string;
        preview?: boolean;
      }
    ) => {
      const qs = new URLSearchParams({ format });
      if (variantId) qs.set("variantId", variantId);
      if (overrides?.themeMode) qs.set("themeMode", overrides.themeMode);
      if (overrides?.accentColor) qs.set("accentColor", overrides.accentColor);
      if (overrides?.primaryColor) qs.set("primaryColor", overrides.primaryColor);
      if (overrides?.headline) qs.set("headline", overrides.headline);
      if (overrides?.releaseDate) qs.set("releaseDate", overrides.releaseDate);
      if (overrides?.cta) qs.set("cta", overrides.cta);
      if (overrides?.preview) qs.set("preview", "1");
      return `/api/workspaces/${encodeURIComponent(workspaceId)}/releases/${encodeURIComponent(releaseId)}/campaign-kit/${encodeURIComponent(deliverableKey)}/export?${qs.toString()}`;
    },

    downloadCampaignExport: async (
      workspaceId: string,
      releaseId: string,
      deliverableKey: string,
      format: "pdf" | "txt" | "json" | "png" | "mp4" = "pdf",
      variantId?: string,
      overrides?: {
        themeMode?: "dna" | "obsidian" | "ivory";
        accentColor?: string;
        primaryColor?: string;
        headline?: string;
        releaseDate?: string;
        cta?: string;
      }
    ) => {
      const qs = new URLSearchParams({ format });
      if (variantId) qs.set("variantId", variantId);
      if (overrides?.themeMode) qs.set("themeMode", overrides.themeMode);
      if (overrides?.accentColor) qs.set("accentColor", overrides.accentColor);
      if (overrides?.primaryColor) qs.set("primaryColor", overrides.primaryColor);
      if (overrides?.headline) qs.set("headline", overrides.headline);
      if (overrides?.releaseDate) qs.set("releaseDate", overrides.releaseDate);
      if (overrides?.cta) qs.set("cta", overrides.cta);
      const url = `/api/workspaces/${encodeURIComponent(workspaceId)}/releases/${encodeURIComponent(releaseId)}/campaign-kit/${encodeURIComponent(deliverableKey)}/export?${qs.toString()}`;
      const ext =
        format === "png"
          ? "png"
          : format === "json"
          ? "json"
          : format === "mp4"
          ? "mp4"
          : format === "pdf"
          ? "pdf"
          : "txt";
      const filename = variantId ? `${releaseId}_${deliverableKey}_${variantId}.${ext}` : `${releaseId}_${deliverableKey}.${ext}`;
      await downloadAuthorizedFile(url, filename);
    },

    downloadCampaignZipExport: async (
      workspaceId: string,
      releaseId: string,
      opts?: {
        stage?: string;
        variantRatio?: string;
        includeAllFormats?: boolean;
        overrides?: {
          themeMode?: "dna" | "obsidian" | "ivory";
          accentColor?: string;
          primaryColor?: string;
          headline?: string;
          releaseDate?: string;
          cta?: string;
        };
      }
    ) => {
      const qs = new URLSearchParams();
      if (opts?.stage && opts.stage !== "all") qs.set("stage", opts.stage);
      if (opts?.variantRatio) qs.set("variantRatio", opts.variantRatio);
      if (opts?.includeAllFormats) qs.set("includeAllFormats", "1");
      if (opts?.overrides?.themeMode) qs.set("themeMode", opts.overrides.themeMode);
      if (opts?.overrides?.accentColor) qs.set("accentColor", opts.overrides.accentColor);
      if (opts?.overrides?.primaryColor) qs.set("primaryColor", opts.overrides.primaryColor);
      if (opts?.overrides?.headline) qs.set("headline", opts.overrides.headline);
      if (opts?.overrides?.releaseDate) qs.set("releaseDate", opts.overrides.releaseDate);
      if (opts?.overrides?.cta) qs.set("cta", opts.overrides.cta);
      const queryStr = qs.toString();
      const url = `/api/workspaces/${encodeURIComponent(workspaceId)}/releases/${encodeURIComponent(releaseId)}/campaign-kit/export-zip${queryStr ? `?${queryStr}` : ""}`;
      const stageSuffix = opts?.stage && opts.stage !== "all" ? opts.stage : "full_kit";
      await downloadAuthorizedFile(url, `${releaseId}_campaign_${stageSuffix}.zip`);
    },

    updatePromoPackDetails: async (
      workspaceId: string,
      releaseId: string,
      details: PromoPackDetails
    ) => {
      return request<{ success: boolean; campaignPackage: ReleaseCampaignPackage }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/releases/${encodeURIComponent(releaseId)}/promo-pack/details`,
        {
          method: "PUT",
          body: JSON.stringify({ details }),
        }
      );
    },

    downloadPromoPackContactSheet: async (workspaceId: string, releaseId: string) => {
      const url = `/api/workspaces/${encodeURIComponent(workspaceId)}/releases/${encodeURIComponent(releaseId)}/promo-pack/contact-sheet`;
      await downloadAuthorizedFile(url, `${releaseId}_promo_pack_contact_sheet.png`);
    },

    downloadPromoPackPostPng: async (
      workspaceId: string,
      releaseId: string,
      postKey: PromoPackPostKey | string
    ) => {
      const url = `/api/workspaces/${encodeURIComponent(workspaceId)}/releases/${encodeURIComponent(releaseId)}/promo-pack/${encodeURIComponent(postKey)}/export`;
      await downloadAuthorizedFile(url, `${releaseId}_${postKey}_1080x1080.png`);
    },

    downloadPromoPackPostMp4: async (
      workspaceId: string,
      releaseId: string,
      postKey: PromoPackPostKey | string
    ) => {
      const url = `/api/workspaces/${encodeURIComponent(workspaceId)}/releases/${encodeURIComponent(releaseId)}/promo-pack/${encodeURIComponent(postKey)}/export?format=mp4`;
      await downloadAuthorizedFile(url, `${releaseId}_${postKey}_motion.mp4`);
    },

    renderCampaignDeliverableMotion: async (
      workspaceId: string,
      releaseId: string,
      deliverableKey: string,
      payload: {
        audioSection?: AudioSectionPreset;
        startSeconds?: number;
        durationSeconds?: number;
        motionPreset?: MotionPreset;
        imageCropMode?: ImageCropMode;
        showWaveform?: boolean;
        variantId?: string;
        overrides?: {
          themeMode?: "dna" | "obsidian" | "ivory";
          accentColor?: string;
          primaryColor?: string;
          headline?: string;
          releaseDate?: string;
          cta?: string;
        };
      }
    ) => {
      return request<{
        success: boolean;
        campaignPackage: ReleaseCampaignPackage;
        deliverable: CampaignDeliverableItem;
      }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/releases/${encodeURIComponent(releaseId)}/campaign-kit/${encodeURIComponent(deliverableKey)}/render-motion`,
        {
          method: "POST",
          body: JSON.stringify(payload),
        }
      );
    },

    renderPromoPackPostMotion: async (
      workspaceId: string,
      releaseId: string,
      postKey: PromoPackPostKey | string,
      payload: {
        audioSection?: AudioSectionPreset;
        startSeconds?: number;
        durationSeconds?: number;
        motionPreset?: MotionPreset;
        imageCropMode?: ImageCropMode;
        showWaveform?: boolean;
      }
    ) => {
      return request<{
        success: boolean;
        campaignPackage: ReleaseCampaignPackage;
        post: PromoPackPostItem;
      }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/releases/${encodeURIComponent(releaseId)}/promo-pack/${encodeURIComponent(postKey)}/render-motion`,
        {
          method: "POST",
          body: JSON.stringify(payload),
        }
      );
    },

    uploadMasterAudio: async (
      workspaceId: string,
      releaseId: string,
      file: File,
      onProgressOrOptions?:
        | ((percent: number) => void)
        | {
            onProgress?: (percent: number) => void;
            onStageChange?: (stage: AudioUploadStage) => void;
            directUploadThresholdBytes?: number;
          }
    ): Promise<{ asset: Asset; release: Release; supersededAssetId?: string }> => {
      const opts =
        typeof onProgressOrOptions === "function"
          ? { onProgress: onProgressOrOptions }
          : onProgressOrOptions || {};

      const validationErr = validateAudioFileForUpload(file);
      if (validationErr) {
        opts.onStageChange?.("failed");
        throw createUploadError(validationErr, { code: "INVALID_AUDIO_FILE", status: 400, retryable: false });
      }

      const sendLegacyMasterUpload = () =>
        new Promise<{ asset: Asset; release: Release; supersededAssetId?: string }>((resolve, reject) => {
          opts.onStageChange?.("uploading");
          const xhr = new XMLHttpRequest();
          const url = `/api/workspaces/${encodeURIComponent(workspaceId)}/releases/${encodeURIComponent(releaseId)}/audio`;
          xhr.open("POST", url, true);
          const token = getStoredToken();
          if (token) {
            xhr.setRequestHeader("Authorization", `Bearer ${token}`);
          }
          xhr.setRequestHeader("x-file-name", encodeURIComponent(file.name));
          xhr.setRequestHeader("Content-Type", file.type || "application/octet-stream");

          xhr.upload.onprogress = (evt) => {
            if (evt.lengthComputable && opts.onProgress) {
              const pct = Math.min(99, Math.round((evt.loaded / evt.total) * 100));
              opts.onProgress(pct);
            }
          };

          xhr.onload = () => {
            let parsed: any = null;
            try {
              parsed = xhr.responseText ? JSON.parse(xhr.responseText) : null;
            } catch {
              parsed = null;
            }
            if (xhr.status === 401) {
              setStoredToken(null);
              window.dispatchEvent(new CustomEvent(AUTH_EXPIRED_EVENT));
            }
            if (xhr.status >= 200 && xhr.status < 300) {
              invalidateReleaseClientCache(workspaceId);
              opts.onStageChange?.("completed");
              opts.onProgress?.(100);
              resolve(parsed);
            } else {
              opts.onStageChange?.("failed");
              reject(
                createUploadError(parsed?.error || `Audio upload failed (HTTP ${xhr.status})`, {
                  code: parsed?.code,
                  status: xhr.status,
                })
              );
            }
          };

          xhr.onerror = () => {
            opts.onStageChange?.("failed");
            reject(new Error("Network error while uploading master audio"));
          };

          xhr.send(file);
        });

      if (shouldUseDirectR2AudioUpload(file.size, opts.directUploadThresholdBytes)) {
        try {
          const completed = await runDirectR2AudioUpload({
            workspaceId,
            releaseId,
            file,
            mode: "master",
            onProgress: opts.onProgress,
            onStageChange: opts.onStageChange,
            presign: (wsId, relId, reqBody) => api.releases.presignAudio(wsId, relId, reqBody),
            complete: (wsId, relId, reqBody) => api.releases.completeAudio(wsId, relId, reqBody),
          });
          return {
            asset: completed.asset,
            release: completed.release,
            supersededAssetId: completed.supersededAssetId,
          };
        } catch (err: any) {
          if (err?.code === "OBJECT_STORAGE_NOT_CONFIGURED") {
            return sendLegacyMasterUpload();
          }
          throw err;
        }
      }

      return sendLegacyMasterUpload();
    },

    removeMasterAudio: async (workspaceId: string, releaseId: string) => {
      return request<{ success: boolean; release: Release; removedAssetId?: string; archived?: boolean }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/releases/${encodeURIComponent(releaseId)}/audio`,
        { method: "DELETE" }
      );
    },

    getMasterAudioStreamUrl: async (workspaceId: string, assetId: string) => {
      return request<{ streamUrl: string; expiresAt: string; mimeType: string; fileName: string; size: number }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/audio/${encodeURIComponent(assetId)}/access-token`,
        { method: "POST" }
      );
    },
  },

  productionJobs: {
    list: async (workspaceId: string, projectId?: string) => {
      const q = projectId ? `?projectId=${encodeURIComponent(projectId)}` : "";
      return request<{ jobs: ProductionJob[] }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/production-jobs${q}`
      );
    },
    get: async (workspaceId: string, jobId: string) => {
      return request<{ job: ProductionJob }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/production-jobs/${encodeURIComponent(jobId)}`
      );
    },
    clarify: async (
      workspaceId: string,
      jobId: string,
      payload: { clarificationId?: string; response: string }
    ) => {
      return request<{ success: boolean; clarification: BriefClarification; job: ProductionJob }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/production-jobs/${encodeURIComponent(jobId)}/clarify`,
        {
          method: "POST",
          body: JSON.stringify(payload),
        }
      );
    },
    checkDeliverableAccess: async (
      workspaceId: string,
      jobId: string,
      deliverableId: string,
      versionNumber: number,
      mode: "preview" | "download" = "download"
    ) => {
      return request<{
        allowed: boolean;
        deliverableId: string;
        deliverableTitle: string;
        versionNumber: number;
        downloadAllowed: boolean;
        previewUrl: string;
        fileUrl: string;
        fileType?: string;
        fileSize?: string;
        fileSizeBytes?: number;
        specsVerified: boolean;
      }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/production-jobs/${encodeURIComponent(jobId)}/deliverables/${encodeURIComponent(deliverableId)}/versions/${encodeURIComponent(String(versionNumber))}/access?mode=${encodeURIComponent(mode)}`
      );
    },
    approve: async (
      workspaceId: string,
      jobId: string,
      payload?: { deliverableId?: string; versionNumber?: number; note?: string; finalizeNow?: boolean }
    ) => {
      return request<{ success: boolean; job: ProductionJob; createdAssets: Asset[] }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/production-jobs/${encodeURIComponent(jobId)}/approve`,
        {
          method: "POST",
          body: JSON.stringify(payload || {}),
        }
      );
    },
    requestRevision: async (
      workspaceId: string,
      jobId: string,
      payload: { deliverableId?: string; deliverableTitle?: string; versionNumber?: number; reason: string; requestedChanges?: string; referenceUrl?: string }
    ) => {
      return request<{ success: boolean; job: ProductionJob; revision: any }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/production-jobs/${encodeURIComponent(jobId)}/revision`,
        {
          method: "POST",
          body: JSON.stringify(payload),
        }
      );
    },
  },

  brandCore: {
    get: async (workspaceId: string) => {
      return request<{ brandCore: BrandCore }>(`/api/workspaces/${workspaceId}/brand-core`);
    },
    update: async (workspaceId: string, updates: Partial<BrandCore>) => {
      return request<{ brandCore: BrandCore }>(`/api/workspaces/${workspaceId}/brand-core`, {
        method: "PUT",
        body: JSON.stringify(updates),
      });
    },
    patch: async (workspaceId: string, updates: Partial<BrandCore>) => {
      return request<{ brandCore: BrandCore }>(`/api/workspaces/${workspaceId}/brand-core`, {
        method: "PATCH",
        body: JSON.stringify(updates),
      });
    },
  },

  artistDNA: {
    get: async (workspaceId: string) => {
      return request<{ artistDNA: any }>(`/api/workspaces/${workspaceId}/artist-dna`);
    },
    update: async (workspaceId: string, updates: any) => {
      return request<{ artistDNA: any }>(`/api/workspaces/${workspaceId}/artist-dna`, {
        method: "PUT",
        body: JSON.stringify(updates),
      });
    },
    generateBio: async (
      workspaceId: string,
      payload: {
        artistName?: string;
        genre?: string;
        subgenre?: string;
        location?: string;
        stage?: string;
        influences?: string[];
        soundDescription?: string;
        currentBio?: string;
        goals?: string;
        focusNotes?: string;
        tone?: "editorial" | "warm" | "minimal" | "press";
      }
    ) => {
      return request<{
        success: boolean;
        shortBio: string;
        fullBio: string;
        seoDescription: string;
        groundedFactsUsed: string[];
        source: "gemini" | "grounded_fallback";
      }>(`/api/workspaces/${encodeURIComponent(workspaceId)}/artist-dna/generate-bio`, {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },
    respondCreativeIdentity: async (
      workspaceId: string,
      payload: {
        action: "approve" | "request_changes" | "reject";
        feedback?: string;
        likenessConsentApproved?: boolean;
      }
    ) => {
      return request<{
        success: boolean;
        artistDNA: ArtistDNA;
        visualIdentity: ArtistVisualIdentitySpec | null;
      }>(`/api/workspaces/${encodeURIComponent(workspaceId)}/artist-dna/creative-identity/respond`, {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },
    updateLikenessConsent: async (workspaceId: string, likenessConsentApproved: boolean) => {
      return request<{ success: boolean; artistDNA: ArtistDNA }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/artist-dna/likeness-consent`,
        {
          method: "POST",
          body: JSON.stringify({ likenessConsentApproved }),
        }
      );
    },
    submitCorrectionRequest: async (
      workspaceId: string,
      payload: { field: string; currentValue?: string; requestedValue: string; note?: string }
    ) => {
      return request<{ success: boolean; correctionRequest: any; artistDNA: ArtistDNA }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/artist-dna/correction-requests`,
        {
          method: "POST",
          body: JSON.stringify(payload),
        }
      );
    },
    submitVisualIdentityBrief: async (workspaceId: string, payload?: { note?: string }) => {
      return request<{
        success: boolean;
        artistDNA: ArtistDNA;
        submittedAt: string;
      }>(`/api/workspaces/${encodeURIComponent(workspaceId)}/artist-dna/creative-identity/submit-brief`, {
        method: "POST",
        body: JSON.stringify(payload || {}),
      });
    },
  },

  creativeCatalog: {
    get: async (workspaceId: string) => {
      return request<{
        success: boolean;
        effectiveTier: "free" | "pro" | "premier";
        evergreenAccess?: {
          engineApproved: boolean;
          approvedProductIds: string[];
          revokedProductIds: string[];
          updatedAt?: string;
          availableCount: number;
          upgradeCount: number;
          lockedCount: number;
        };
        products: Array<{
          id: string;
          title: string;
          category: "release_artwork" | "motion_visual" | "social_promo" | "press_media";
          deliverableFormat: string;
          tierAccess: "free" | "pro";
          estimatedTurnaround: string;
          description: string;
          published: boolean;
          recommendedStage: string;
          requestType: string;
          serviceName: string;
          linkedReleaseTab?: string;
          adminApproved?: boolean;
          planEligible?: boolean;
          eligibleForPlan: boolean;
          accessState?: "available" | "upgrade_required" | "locked_admin_approval";
          accessReason?: string;
          accessType?: "included_in_membership" | "paid_product" | "studio_service";
          actionMode?: "open_tool" | "upgrade" | "commission" | "locked";
          accessLabel?: string;
          destinationSection?: string;
        }>;
        selfServeTools?: Array<{
          id: string;
          title: string;
          category: string;
          description: string;
          accessType: "included_in_membership";
          accessLabel: string;
          destinationSection: string;
          linkedReleaseTab?: string;
        }>;
        directions: Array<{
          id: string;
          name: string;
          familyLabel: string;
          tagline: string;
          swatchHexes: string[];
          tierAccess: "free" | "pro";
          featured: boolean;
          sortOrder: number;
          eligibleForPlan: boolean;
        }>;
      }>(`/api/workspaces/${encodeURIComponent(workspaceId)}/creative-catalog`);
    },

    openEvergreenProduct: async (workspaceId: string, productId: string) => {
      return request<{
        success: boolean;
        product: {
          id: string;
          title: string;
          category: "release_artwork" | "motion_visual" | "social_promo" | "press_media";
          deliverableFormat: string;
          tierAccess: "free" | "pro";
          estimatedTurnaround: string;
          description: string;
          accessState: "available";
          accessLabel: string;
          accessReason: string;
          accessType: "included_in_membership" | "paid_product" | "studio_service";
          actionMode: "open_tool" | "commission";
        };
        relatedRequests: Array<{
          id: string;
          title: string;
          status: string;
          lifecycleStatus?: string;
          createdAt: string;
          updatedAt: string;
        }>;
      }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/evergreen/${encodeURIComponent(productId)}/open`,
        { method: "POST" }
      );
    },
  },

  brandDNA: {
    get: async (workspaceId: string) => {
      return request<{ brandDNA: any }>(`/api/workspaces/${workspaceId}/brand-dna`);
    },
    update: async (workspaceId: string, updates: any) => {
      return request<{ brandDNA: any }>(`/api/workspaces/${workspaceId}/brand-dna`, {
        method: "PUT",
        body: JSON.stringify(updates),
      });
    },
    patch: async (workspaceId: string, updates: any) => {
      return request<{ brandDNA: any }>(`/api/workspaces/${workspaceId}/brand-dna`, {
        method: "PATCH",
        body: JSON.stringify(updates),
      });
    },
  },

  brandOS: {
    getTaxonomy: async (workspaceId: string) => {
      return request<{ industries: BrandIndustryDefinition[]; momentCategories: BrandMomentCategory[] }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/brand-os/taxonomy`
      );
    },
    getPlan: async (workspaceId: string) => {
      return request<{ plan: BrandCreativePlan }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/brand-os/plan`
      );
    },
    decideOpportunity: async (
      workspaceId: string,
      opportunityKey: string,
      payload: {
        action: BrandOpportunityDecisionAction;
        deferredUntil?: string;
        note?: string;
        briefOverride?: string;
        deadline?: string;
        budget?: number;
        assignedStudio?: string;
      }
    ) => {
      return request<{ plan: BrandCreativePlan; request?: CreativeRequest; job?: ProductionJob }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/brand-os/opportunities/${encodeURIComponent(opportunityKey)}/decision`,
        {
          method: "POST",
          body: JSON.stringify(payload),
        }
      );
    },
    listMoments: async (workspaceId: string) => {
      return request<{ moments: BrandBusinessMomentView[] }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/brand-os/moments`
      );
    },
    createMoment: async (
      workspaceId: string,
      payload: {
        title: string;
        targetDate: string;
        momentCategory?: BrandMomentCategory;
        recurrence?: string;
        linkedProductId?: string;
        notes?: string;
        deliverables?: string[];
        projectId?: string;
      }
    ) => {
      return request<{ moment: BrandBusinessMomentView; plan: BrandCreativePlan }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/brand-os/moments`,
        {
          method: "POST",
          body: JSON.stringify(payload),
        }
      );
    },
    updateMoment: async (
      workspaceId: string,
      milestoneId: string,
      payload: {
        title?: string;
        targetDate?: string;
        status?: string;
        postponedReason?: string;
        notes?: string;
        momentCategory?: BrandMomentCategory;
        recurrence?: string;
        linkedProductId?: string;
      }
    ) => {
      return request<{ moment: BrandBusinessMomentView; plan: BrandCreativePlan }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/brand-os/moments/${encodeURIComponent(milestoneId)}`,
        {
          method: "PATCH",
          body: JSON.stringify(payload),
        }
      );
    },
    deleteMoment: async (workspaceId: string, milestoneId: string) => {
      return request<{ success: boolean; plan: BrandCreativePlan }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/brand-os/moments/${encodeURIComponent(milestoneId)}`,
        { method: "DELETE" }
      );
    },
    getAiRecommendations: async (workspaceId: string, focus?: string) => {
      return request<{ success?: boolean; recommendations: any; recommendation?: any; industry?: string }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/brand-os/ai-recommendations`,
        {
          method: "POST",
          body: JSON.stringify({ focus }),
        }
      );
    },
  },

  products: {
    list: async (workspaceId: string) => {
      return request<{ products: ProductService[] }>(`/api/workspaces/${workspaceId}/products`);
    },
    create: async (workspaceId: string, product: Partial<ProductService> & { name: string }) => {
      return request<{ product: ProductService }>(`/api/workspaces/${workspaceId}/products`, {
        method: "POST",
        body: JSON.stringify(product),
      });
    },
    update: async (workspaceId: string, productId: string, updates: Partial<ProductService>) => {
      return request<{ product: ProductService }>(`/api/workspaces/${workspaceId}/products/${productId}`, {
        method: "PUT",
        body: JSON.stringify(updates),
      });
    },
    delete: async (workspaceId: string, productId: string) => {
      return request<{ message: string }>(`/api/workspaces/${workspaceId}/products/${productId}`, {
        method: "DELETE",
      });
    },
  },

  campaigns: {
    list: async (workspaceId: string) => {
      return request<{ campaigns: Campaign[] }>(`/api/workspaces/${workspaceId}/campaigns`);
    },

    create: async (workspaceId: string, campaign: Partial<Campaign>) => {
      return request<{ campaign: Campaign }>(`/api/workspaces/${workspaceId}/campaigns`, {
        method: "POST",
        body: JSON.stringify(campaign),
      });
    },

    update: async (workspaceId: string, campaignId: string, updates: Partial<Campaign>) => {
      return request<{ campaign: Campaign }>(`/api/workspaces/${workspaceId}/campaigns/${campaignId}`, {
        method: "PUT",
        body: JSON.stringify(updates),
      });
    },

    delete: async (workspaceId: string, campaignId: string) => {
      return request<{ message: string }>(`/api/workspaces/${workspaceId}/campaigns/${campaignId}`, {
        method: "DELETE",
      });
    },

    /** Safe migration: legacy campaign → project. Never destroys source data. */
    migrateCampaign: async (workspaceId: string, campaignId: string) => {
      return request<{
        project: Project;
        migratedFrom: string;
        alreadyMigrated?: boolean;
        relinkedCount?: number;
      }>(`/api/workspaces/${workspaceId}/campaigns/${encodeURIComponent(campaignId)}/migrate`, {
        method: "POST",
      });
    },
  },

  businessDocuments: {
    list: async (workspaceId: string) => {
      return request<{ documents: any[] }>(`/api/workspaces/${workspaceId}/business-documents`);
    },
    get: async (workspaceId: string, documentId: string) => {
      return request<{ document: any }>(`/api/workspaces/${workspaceId}/business-documents/${documentId}`);
    },
    create: async (workspaceId: string, document: any) => {
      return request<{ document: any }>(`/api/workspaces/${workspaceId}/business-documents`, {
        method: "POST",
        body: JSON.stringify(document),
      });
    },
    update: async (workspaceId: string, documentId: string, updates: any) => {
      return request<{ document: any }>(`/api/workspaces/${workspaceId}/business-documents/${documentId}`, {
        method: "PUT",
        body: JSON.stringify(updates),
      });
    },
    delete: async (workspaceId: string, documentId: string) => {
      return request<{ message: string }>(`/api/workspaces/${workspaceId}/business-documents/${documentId}`, {
        method: "DELETE",
      });
    },
  },

  contentPillars: {
    list: async (workspaceId: string) => {
      return request<{ contentPillars: any[] }>(`/api/workspaces/${workspaceId}/content-pillars`);
    },
    create: async (workspaceId: string, pillar: any) => {
      return request<{ contentPillar: any }>(`/api/workspaces/${workspaceId}/content-pillars`, {
        method: "POST",
        body: JSON.stringify(pillar),
      });
    },
    update: async (workspaceId: string, pillarId: string, updates: any) => {
      return request<{ contentPillar: any }>(`/api/workspaces/${workspaceId}/content-pillars/${pillarId}`, {
        method: "PUT",
        body: JSON.stringify(updates),
      });
    },
    delete: async (workspaceId: string, pillarId: string) => {
      return request<{ message: string }>(`/api/workspaces/${workspaceId}/content-pillars/${pillarId}`, {
        method: "DELETE",
      });
    },
  },

  contentItems: {
    list: async (workspaceId: string) => {
      return request<{ contentItems: ContentItem[] }>(`/api/workspaces/${workspaceId}/content-items`);
    },

    create: async (workspaceId: string, item: Partial<ContentItem>) => {
      return request<{ contentItem: ContentItem }>(`/api/workspaces/${workspaceId}/content-items`, {
        method: "POST",
        body: JSON.stringify(item),
      });
    },

    createBatch: async (workspaceId: string, items: Partial<ContentItem>[]) => {
      return request<{ contentItems: ContentItem[] }>(`/api/workspaces/${workspaceId}/content-items/batch`, {
        method: "POST",
        body: JSON.stringify({ items }),
      });
    },

    duplicate: async (workspaceId: string, itemId: string) => {
      return request<{ contentItem: ContentItem }>(`/api/workspaces/${workspaceId}/content-items/${itemId}/duplicate`, {
        method: "POST",
      });
    },

    update: async (workspaceId: string, itemId: string, updates: Partial<ContentItem>) => {
      return request<{ contentItem: ContentItem }>(`/api/workspaces/${workspaceId}/content-items/${itemId}`, {
        method: "PUT",
        body: JSON.stringify(updates),
      });
    },

    delete: async (workspaceId: string, itemId: string) => {
      return request<{ message: string }>(`/api/workspaces/${workspaceId}/content-items/${itemId}`, {
        method: "DELETE",
      });
    },

    getGaps: async (workspaceId: string) => {
      return request<{
        gaps: any[];
        qualityIssues: any[];
        summary: {
          totalContent: number;
          scheduledCount: number;
          publishedCount: number;
          gapCount: number;
          qualityIssueCount: number;
        };
      }>(`/api/workspaces/${workspaceId}/content-gaps`);
    },

    generateOpportunityBatch: async (workspaceId: string, params: {
      stage?: string;
      releaseId?: string;
      campaignId?: string;
      productId?: string;
      platform?: string;
      count?: number;
      customGoal?: string;
    }) => {
      return request<{ suggestions: Partial<ContentItem>[] }>(`/api/workspaces/${workspaceId}/content-items/generate-opportunity-batch`, {
        method: "POST",
        body: JSON.stringify(params),
      });
    },

    exportPlan: async (
      workspaceId: string,
      format: "csv" | "markdown" = "csv",
      releaseId?: string
    ): Promise<string> => {
      const token = getStoredToken();
      const params = new URLSearchParams({ format });
      if (releaseId && releaseId !== "all") params.set("releaseId", releaseId);
      const res = await fetch(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/content-items/export?${params.toString()}`,
        {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        }
      );
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err?.error || `Export failed (${res.status})`);
      }
      return res.text();
    },
  },

  creativeMemory: {
    get: async (workspaceId: string) => {
      return request<{ creativeMemory: CreativeMemory }>(`/api/workspaces/${workspaceId}/creative-memory`);
    },

    update: async (workspaceId: string, memory: Partial<CreativeMemory>) => {
      return request<{ creativeMemory: CreativeMemory }>(`/api/workspaces/${workspaceId}/creative-memory`, {
        method: "PUT",
        body: JSON.stringify(memory),
      });
    },

    // Phase 8: Structured Memory Items CRUD & Actions
    getItems: async (workspaceId: string, filters?: {
      category?: string;
      scope?: string;
      status?: 'active' | 'archived';
      entityType?: string;
      entityId?: string;
      search?: string;
    }) => {
      const params = new URLSearchParams();
      if (filters?.category) params.append("category", filters.category);
      if (filters?.scope) params.append("scope", filters.scope);
      if (filters?.status) params.append("status", filters.status);
      if (filters?.entityType) params.append("entityType", filters.entityType);
      if (filters?.entityId) params.append("entityId", filters.entityId);
      if (filters?.search) params.append("search", filters.search);
      const queryStr = params.toString() ? `?${params.toString()}` : "";
      return request<{ items: CreativeMemoryItem[] }>(`/api/workspaces/${encodeURIComponent(workspaceId)}/memory/items${queryStr}`);
    },

    createItem: async (workspaceId: string, data: Partial<CreativeMemoryItem>) => {
      return request<{ item: CreativeMemoryItem }>(`/api/workspaces/${encodeURIComponent(workspaceId)}/memory/items`, {
        method: "POST",
        body: JSON.stringify(data),
      });
    },

    updateItem: async (workspaceId: string, itemId: string, updates: Partial<CreativeMemoryItem>) => {
      return request<{ item: CreativeMemoryItem }>(`/api/workspaces/${encodeURIComponent(workspaceId)}/memory/items/${encodeURIComponent(itemId)}`, {
        method: "PUT",
        body: JSON.stringify(updates),
      });
    },

    deleteItem: async (workspaceId: string, itemId: string) => {
      return request<{ success: boolean }>(`/api/workspaces/${encodeURIComponent(workspaceId)}/memory/items/${encodeURIComponent(itemId)}`, {
        method: "DELETE",
      });
    },

    supersedeItem: async (workspaceId: string, itemId: string, data: { title?: string; content: string; category?: any; tags?: string[]; reason?: string }) => {
      return request<{ item: CreativeMemoryItem }>(`/api/workspaces/${encodeURIComponent(workspaceId)}/memory/items/${encodeURIComponent(itemId)}/supersede`, {
        method: "POST",
        body: JSON.stringify(data),
      });
    },

    togglePin: async (workspaceId: string, itemId: string, isPinned: boolean) => {
      return request<{ item: CreativeMemoryItem }>(`/api/workspaces/${encodeURIComponent(workspaceId)}/memory/items/${encodeURIComponent(itemId)}/pin`, {
        method: "POST",
        body: JSON.stringify({ isPinned }),
      });
    },

    // Phase 8: AI Candidates (User Approval Workflow)
    getCandidates: async (workspaceId: string) => {
      return request<{ candidates: MemoryCandidate[] }>(`/api/workspaces/${encodeURIComponent(workspaceId)}/memory/candidates`);
    },

    resolveCandidate: async (
      workspaceId: string,
      candidateId: string,
      action: 'approve' | 'reject' | 'edit',
      editedData?: Partial<CreativeMemoryItem>
    ) => {
      return request<{ success: boolean; createdItem?: CreativeMemoryItem }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/memory/candidates/${encodeURIComponent(candidateId)}/resolve`,
        {
          method: "POST",
          body: JSON.stringify({ action, editedData }),
        }
      );
    },

    // Phase 8: Block Rules & Privacy Guardrails
    getBlockRules: async (workspaceId: string) => {
      return request<{ rules: MemoryBlockRule[] }>(`/api/workspaces/${encodeURIComponent(workspaceId)}/memory/block-rules`);
    },

    createBlockRule: async (workspaceId: string, data: { pattern: string; ruleType?: string; reason?: string; entityType?: string }) => {
      return request<{ rule: MemoryBlockRule }>(`/api/workspaces/${encodeURIComponent(workspaceId)}/memory/block-rules`, {
        method: "POST",
        body: JSON.stringify(data),
      });
    },

    deleteBlockRule: async (workspaceId: string, ruleId: string) => {
      return request<{ success: boolean }>(`/api/workspaces/${encodeURIComponent(workspaceId)}/memory/block-rules/${encodeURIComponent(ruleId)}`, {
        method: "DELETE",
      });
    },

    // Phase 8: Test & Verify Retrieval Engine
    retrieve: async (workspaceId: string, params: { query?: string; category?: string; scope?: string; entityType?: string; entityId?: string; limit?: number }) => {
      return request<MemoryRetrievalResult>(`/api/workspaces/${encodeURIComponent(workspaceId)}/memory/retrieve`, {
        method: "POST",
        body: JSON.stringify(params),
      });
    },
  },

  notifications: {
    list: async (workspaceId: string, options?: { signal?: AbortSignal }) => {
      return request<{ notifications: NotificationItem[] }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/notifications`,
        options?.signal ? { signal: options.signal } : {}
      );
    },

    markRead: async (workspaceId: string, notifId: string) => {
      invalidateClientCache((k) => k.includes("/notifications"));
      return request<{ success: boolean }>(`/api/workspaces/${encodeURIComponent(workspaceId)}/notifications/${encodeURIComponent(notifId)}/read`, {
        method: "POST",
      });
    },

    getPreferences: async (workspaceId: string, options?: { signal?: AbortSignal }) => {
      return request<{ preferences: WorkspaceNotificationPreferences }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/notification-preferences`,
        options?.signal ? { signal: options.signal } : {}
      );
    },

    updatePreferences: async (workspaceId: string, patch: Partial<WorkspaceNotificationPreferences>) => {
      invalidateClientCache((k) => k.includes("/notification-preferences"));
      return request<{ preferences: WorkspaceNotificationPreferences }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/notification-preferences`,
        {
          method: "PUT",
          body: JSON.stringify(patch),
        }
      );
    },
  },

  activityLogs: {
    list: async (workspaceId: string) => {
      return request<{ activityLogs: ActivityLog[] }>(`/api/workspaces/${workspaceId}/activity-logs`);
    },
  },

  creativeRequests: {
    list: async (workspaceId: string) => {
      return request<{ requests: CreativeRequest[] }>(`/api/workspaces/${workspaceId}/creative-requests`);
    },

    create: async (workspaceId: string, data: Partial<CreativeRequest>) => {
      return request<{ request: CreativeRequest; job?: ProductionJob; deduplicated?: boolean }>(`/api/workspaces/${workspaceId}/creative-requests`, {
        method: "POST",
        body: JSON.stringify(data),
      });
    },

    update: async (workspaceId: string, requestId: string, updates: Partial<CreativeRequest>) => {
      return request<{ request: CreativeRequest }>(`/api/workspaces/${workspaceId}/creative-requests/${encodeURIComponent(requestId)}`, {
        method: "PUT",
        body: JSON.stringify(updates),
      });
    },

    clarify: async (workspaceId: string, requestId: string, payload: { clarificationId?: string; response: string }) => {
      return request<{ success: boolean; clarification: BriefClarification; request: CreativeRequest; job: ProductionJob }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/creative-requests/${encodeURIComponent(requestId)}/clarify`,
        { method: "POST", body: JSON.stringify(payload) }
      );
    },

    // Phase 3 — customer requests a revision (guarded server-side by plan allowance).
    requestRevision: async (workspaceId: string, requestId: string, data: { reason: string; instructions?: string }) => {
      return request<{ revision: any; request: CreativeRequest }>(
        `/api/workspaces/${workspaceId}/creative-requests/${encodeURIComponent(requestId)}/revision`,
        { method: "POST", body: JSON.stringify(data) }
      );
    },
  },

  // Phase 3 & 6 — Admin Production Center (cross-workspace, admin-only).
  production: {
    queues: async () => {
      return request<ProductionQueuesAndWorkload>(`/api/admin/production/queues`);
    },
    workload: async () => {
      return request<ProductionQueuesAndWorkload>(`/api/admin/production/workload`);
    },
    // §14 Production Queue — unified production jobs (request-driven lifecycle engine).
    jobs: {
      list: async (filters?: {
        queue?: string;
        status?: string;
        studio?: string;
        priority?: string;
        identity?: string;
        producer?: string;
        unassigned?: boolean;
        overdue?: boolean;
        search?: string;
      }) => {
        const params = new URLSearchParams();
        if (filters) {
          Object.entries(filters).forEach(([k, v]) => {
            if (v !== undefined && v !== null && v !== "") params.append(k, String(v));
          });
        }
        const q = params.toString();
        return request<{ jobs: ProductionJob[] }>(`/api/admin/production/jobs${q ? `?${q}` : ""}`);
      },
      get: async (jobId: string) => {
        return request<{ job: ProductionJob }>(`/api/admin/production/jobs/${encodeURIComponent(jobId)}`);
      },
      update: async (jobId: string, data: Record<string, unknown>) => {
        return request<{ job: ProductionJob }>(`/api/admin/production/jobs/${encodeURIComponent(jobId)}`, {
          method: "PUT", body: JSON.stringify(data),
        });
      },
      transition: async (
        jobId: string,
        status: string,
        options?: { expectedVersion?: number; note?: string; blockedReason?: string }
      ) => {
        return request<{ job: ProductionJob }>(`/api/admin/production/jobs/${encodeURIComponent(jobId)}/transition`, {
          method: "POST", body: JSON.stringify({ status, ...(options || {}) }),
        });
      },
      assign: async (
        jobId: string,
        data: {
          assignedStudio: string;
          assignedProducer?: string;
          assignedAdminId?: string;
          collaborators?: ProductionCollaborator[];
          reason?: string;
          expectedVersion?: number;
        }
      ) => {
        return request<{ success: boolean; job: ProductionJob }>(
          `/api/admin/production/jobs/${encodeURIComponent(jobId)}/assign`,
          { method: "POST", body: JSON.stringify(data) }
        );
      },
      requestClarification: async (
        jobId: string,
        data: { prompt: string; missingFields?: string[]; expectedVersion?: number }
      ) => {
        return request<{ success: boolean; job: ProductionJob; clarification: BriefClarification }>(
          `/api/admin/production/jobs/${encodeURIComponent(jobId)}/request-clarification`,
          { method: "POST", body: JSON.stringify(data) }
        );
      },
      internalQc: async (
        jobId: string,
        data: {
          deliverableId?: string;
          versionNumber?: number;
          verdict: "passed" | "changes_needed";
          technicalChecks: InternalQcCheckItem[];
          creativeNotes?: string;
          blockingIssues?: string[];
          advanceToClientReview?: boolean;
        }
      ) => {
        return request<{ success: boolean; job: ProductionJob; qcReview: InternalQcReview }>(
          `/api/admin/production/jobs/${encodeURIComponent(jobId)}/internal-qc`,
          { method: "POST", body: JSON.stringify(data) }
        );
      },
      block: async (jobId: string, data: { reason: string; expectedVersion?: number }) => {
        return request<{ success: boolean; job: ProductionJob }>(
          `/api/admin/production/jobs/${encodeURIComponent(jobId)}/block`,
          { method: "POST", body: JSON.stringify(data) }
        );
      },
      unblock: async (jobId: string, data?: { targetStatus?: string; note?: string; expectedVersion?: number }) => {
        return request<{ success: boolean; job: ProductionJob }>(
          `/api/admin/production/jobs/${encodeURIComponent(jobId)}/unblock`,
          { method: "POST", body: JSON.stringify(data || {}) }
        );
      },
      createDeliverable: async (jobId: string, data: { title: string; category?: string; format?: string; specs?: string; downloadAllowed?: boolean }) => {
        return request<{ job: ProductionJob; deliverable: any }>(`/api/admin/production/jobs/${encodeURIComponent(jobId)}/deliverables`, {
          method: "POST", body: JSON.stringify(data),
        });
      },
      uploadVersion: async (
        jobId: string,
        deliverableId: string,
        data: {
          title?: string;
          previewUrl?: string;
          fileUrl?: string;
          fileSize?: string;
          fileSizeBytes?: number;
          fileType?: string;
          checksum?: string;
          specsVerified?: boolean;
          validationSummary?: string;
          notes?: string;
          status?: string;
          artifactOrigin?: "ai_generated_draft" | "human_refined_draft" | "deterministic_render";
          executionRunId?: string;
        }
      ) => {
        return request<{ job: ProductionJob; version: any; invalidatedApprovalsCount?: number }>(
          `/api/admin/production/jobs/${encodeURIComponent(jobId)}/deliverables/${encodeURIComponent(deliverableId)}/versions`,
          {
            method: "POST", body: JSON.stringify(data),
          }
        );
      },
      adminApprove: async (jobId: string, data?: { deliverableId?: string; note?: string }) => {
        return request<{ success: boolean; job: ProductionJob }>(
          `/api/admin/production/jobs/${encodeURIComponent(jobId)}/admin-approve`,
          {
            method: "POST",
            body: JSON.stringify(data || {}),
          }
        );
      },
      resolveRevision: async (jobId: string, revisionId: string) => {
        return request<{ job: ProductionJob; revision: any }>(`/api/admin/production/jobs/${encodeURIComponent(jobId)}/revisions/${encodeURIComponent(revisionId)}/resolve`, {
          method: "POST",
        });
      },
      // §18 Delivery — packages approved deliverable versions into real customer
      // Library assets (server-side finalizeJobDelivery engine).
      deliver: async (jobId: string, noteOrPayload?: string | { note?: string; idempotencyKey?: string }) => {
        const body = typeof noteOrPayload === "string" ? { note: noteOrPayload } : (noteOrPayload || {});
        return request<{ success: boolean; job: ProductionJob; createdAssets: Asset[] }>(`/api/admin/production/jobs/${encodeURIComponent(jobId)}/deliver`, {
          method: "POST", body: JSON.stringify(body),
        });
      },
      getIntelligence: async (jobId: string) => {
        return request<{ success: boolean; intelligence: AdminJobIntelligenceReport }>(
          `/api/admin/production/jobs/${encodeURIComponent(jobId)}/intelligence`
        );
      },
      saveArtDirection: async (
        jobId: string,
        data: { compositionFamilyId: string; aspectRatio?: string; rationale?: string; motifTags?: string[] }
      ) => {
        return request<{ success: boolean; job: ProductionJob; intelligence: AdminJobIntelligenceReport }>(
          `/api/admin/production/jobs/${encodeURIComponent(jobId)}/art-direction`,
          { method: "PUT", body: JSON.stringify(data) }
        );
      },
      overrideRubric: async (
        jobId: string,
        data: { decision: "approved_by_human" | "revision_directed_by_human" | "override_warnings"; rationale: string }
      ) => {
        return request<{ success: boolean; job: ProductionJob; intelligence: AdminJobIntelligenceReport }>(
          `/api/admin/production/jobs/${encodeURIComponent(jobId)}/rubric-override`,
          { method: "POST", body: JSON.stringify(data) }
        );
      },
      getArtConsole: async (jobId: string, recipeId?: string) => {
        const qs = recipeId ? `?recipeId=${encodeURIComponent(recipeId)}` : "";
        return request<{ success: boolean; console: any }>(
          `/api/admin/production/jobs/${encodeURIComponent(jobId)}/art-direction/console${qs}`
        );
      },
      generateArtDraft: async (
        jobId: string,
        data: { recipeId?: string; customPrompt?: string; customDirectionNotes?: string; includeTypography?: boolean; deliverableId?: string }
      ) => {
        return request<{ success: boolean; version: any; inspection: any; console: any }>(
          `/api/admin/production/jobs/${encodeURIComponent(jobId)}/art-direction/generate`,
          { method: "POST", body: JSON.stringify(data) }
        );
      },
      publishArtProof: async (
        jobId: string,
        data: { deliverableId: string; versionId: string; clientNote?: string }
      ) => {
        return request<{ success: boolean; job: ProductionJob; version: any }>(
          `/api/admin/production/jobs/${encodeURIComponent(jobId)}/art-direction/publish`,
          { method: "POST", body: JSON.stringify(data) }
        );
      },
    },
    orchestration: {
      list: async (workspaceId?: string) => {
        const q = workspaceId ? `?workspaceId=${encodeURIComponent(workspaceId)}` : "";
        return request<{
          success: boolean;
          runs: any[];
          summary: {
            totalRuns: number;
            completedRuns: number;
            failedRuns: number;
            cancelledRuns: number;
            totalEstimatedCostUsd: number;
            totalGeminiCalls: number;
          };
        }>(`/api/admin/production/orchestration/runs${q}`);
      },
      retry: async (runId: string) => {
        return request<{ success: boolean; run: any }>(
          `/api/admin/production/orchestration/runs/${encodeURIComponent(runId)}/retry`,
          { method: "POST", body: JSON.stringify({}) }
        );
      },
      cancel: async (runId: string, reason?: string) => {
        return request<{ success: boolean; run: any }>(
          `/api/admin/production/orchestration/runs/${encodeURIComponent(runId)}/cancel`,
          { method: "POST", body: JSON.stringify({ reason }) }
        );
      },
    },
    campaigns: {
      list: async () => {
        return request<{
          success: boolean;
          campaigns: AdminProductionCampaignEntry[];
          summary: {
            totalReleases: number;
            totalPackages: number;
            pendingFounderReview: number;
            changesRequested: number;
            approvedReadyToDeliver: number;
            delivered: number;
            eligibleUnassembled: number;
            templateLibraryVersion: string;
            renderRevision?: string;
            templatesCount: number;
            templateSuites?: Array<{
              id: "vector_blueprint" | "classic_rollout" | "streaming_velocity" | "underground_zine";
              name: string;
              shortName: string;
              version: string;
              tagline: string;
              visualStyle: string;
              cadenceWindow: string;
              accentLabel: string;
              templateCount: number;
            }>;
          };
        }>(`/api/admin/production/campaigns`);
      },
      assemble: async (
        releaseId: string,
        options?: {
          forceRegenerate?: boolean;
          remixSeed?: number;
          templateSuiteId?: "vector_blueprint" | "classic_rollout" | "streaming_velocity" | "underground_zine";
        }
      ) => {
        return request<{
          success: boolean;
          reused: boolean;
          campaignPackage: ReleaseCampaignPackage;
          run: any;
        }>(`/api/admin/production/releases/${encodeURIComponent(releaseId)}/assemble-campaign`, {
          method: "POST",
          body: JSON.stringify(options || {}),
        });
      },
      reviewDeliverable: async (
        releaseId: string,
        deliverableKey: string,
        payload: {
          action: "approve" | "request_adjustment" | "regenerate";
          note?: string;
          directionOverride?: string;
        }
      ) => {
        return request<{ success: boolean; campaignPackage: ReleaseCampaignPackage }>(
          `/api/admin/production/campaigns/${encodeURIComponent(releaseId)}/deliverables/${encodeURIComponent(deliverableKey)}/review`,
          {
            method: "POST",
            body: JSON.stringify(payload),
          }
        );
      },
      approveAll: async (releaseId: string, resolveAdjustments = false) => {
        return request<{
          success: boolean;
          campaignPackage: ReleaseCampaignPackage;
          approvedNowCount: number;
          remainingBlockedCount: number;
        }>(`/api/admin/production/campaigns/${encodeURIComponent(releaseId)}/approve-all`, {
          method: "POST",
          body: JSON.stringify({ resolveAdjustments }),
        });
      },
      deliver: async (releaseId: string) => {
        return request<{
          success: boolean;
          campaignPackage: ReleaseCampaignPackage;
          createdAssetIds: string[];
          createdContentItemIds: string[];
        }>(`/api/admin/production/campaigns/${encodeURIComponent(releaseId)}/deliver`, {
          method: "POST",
          body: JSON.stringify({}),
        });
      },
      getExportUrl: (
        releaseId: string,
        deliverableKey: string,
        format: "txt" | "json" | "png" | "mp4" = "txt",
        variantId?: string
      ) => {
        const qs = new URLSearchParams({ format });
        if (variantId) qs.set("variantId", variantId);
        return `/api/admin/production/campaigns/${encodeURIComponent(releaseId)}/deliverables/${encodeURIComponent(deliverableKey)}/export?${qs.toString()}`;
      },
      downloadExport: async (
        releaseId: string,
        deliverableKey: string,
        format: "pdf" | "txt" | "json" | "png" | "mp4" = "pdf",
        variantId?: string
      ) => {
        const qs = new URLSearchParams({ format });
        if (variantId) qs.set("variantId", variantId);
        const url = `/api/admin/production/campaigns/${encodeURIComponent(releaseId)}/deliverables/${encodeURIComponent(deliverableKey)}/export?${qs.toString()}`;
        const ext =
          format === "png"
            ? "png"
            : format === "json"
            ? "json"
            : format === "mp4"
            ? "mp4"
            : format === "pdf"
            ? "pdf"
            : "txt";
        await downloadAuthorizedFile(url, `${releaseId}_${deliverableKey}_studio.${ext}`);
      },
      updatePromoPackDetails: async (releaseId: string, details: PromoPackDetails) => {
        return request<{ success: boolean; campaignPackage: ReleaseCampaignPackage }>(
          `/api/admin/production/campaigns/${encodeURIComponent(releaseId)}/promo-pack/details`,
          {
            method: "PUT",
            body: JSON.stringify({ details }),
          }
        );
      },
      reviewPromoPackPost: async (
        releaseId: string,
        postKey: PromoPackPostKey | string,
        payload: {
          action: "approve" | "request_adjustment" | "regenerate";
          note?: string;
          directionOverride?: string;
          detailsOverride?: PromoPackDetails;
        }
      ) => {
        return request<{ success: boolean; campaignPackage: ReleaseCampaignPackage }>(
          `/api/admin/production/campaigns/${encodeURIComponent(releaseId)}/promo-pack/${encodeURIComponent(postKey)}/review`,
          {
            method: "POST",
            body: JSON.stringify(payload),
          }
        );
      },
      approveAllPromoPackPosts: async (releaseId: string, resolveAdjustments = false) => {
        return request<{
          success: boolean;
          campaignPackage: ReleaseCampaignPackage;
          approvedNowCount: number;
          remainingBlockedCount: number;
        }>(`/api/admin/production/campaigns/${encodeURIComponent(releaseId)}/promo-pack/approve-all`, {
          method: "POST",
          body: JSON.stringify({ resolveAdjustments }),
        });
      },
      downloadPromoPackContactSheet: async (releaseId: string) => {
        const url = `/api/admin/production/campaigns/${encodeURIComponent(releaseId)}/promo-pack/contact-sheet`;
        await downloadAuthorizedFile(url, `${releaseId}_promo_pack_contact_sheet_studio.png`);
      },
      downloadPromoPackZip: async (releaseId: string) => {
        const url = `/api/admin/production/campaigns/${encodeURIComponent(releaseId)}/promo-pack/download-all`;
        await downloadAuthorizedFile(url, `${releaseId}_10_post_promo_pack_studio.zip`);
      },
      downloadPromoPackPostPng: async (releaseId: string, postKey: PromoPackPostKey | string) => {
        const url = `/api/admin/production/campaigns/${encodeURIComponent(releaseId)}/promo-pack/${encodeURIComponent(postKey)}/export`;
        await downloadAuthorizedFile(url, `${releaseId}_${postKey}_1080x1080_studio.png`);
      },
      updateDistribution: async (
        releaseId: string,
        payload: {
          distributionStatus?: Release['distributionStatus'];
          distributionNotes?: string;
          preSaveUrl?: string;
          smartLinkUrl?: string;
          dspLinks?: Release['dspLinks'];
        }
      ) => {
        return request<{ success: boolean; release: Release }>(
          `/api/admin/releases/${encodeURIComponent(releaseId)}/distribution`,
          {
            method: "PUT",
            body: JSON.stringify(payload),
          }
        );
      },
    },
    list: async (filters?: { status?: string; studio?: string; priority?: string; identity?: string; membership?: string; project?: string }) => {
      const params = new URLSearchParams();
      if (filters) Object.entries(filters).forEach(([k, v]) => { if (v) params.append(k, v); });
      const q = params.toString();
      return request<{ requests: any[] }>(`/api/admin/production/requests${q ? `?${q}` : ""}`);
    },
    get: async (requestId: string) => {
      return request<{ request: any }>(`/api/admin/production/requests/${encodeURIComponent(requestId)}`);
    },
    transition: async (requestId: string, to: string) => {
      return request<{ request: any }>(`/api/admin/production/requests/${encodeURIComponent(requestId)}/transition`, {
        method: "POST", body: JSON.stringify({ to }),
      });
    },
    assign: async (requestId: string, data: { assignedStudio: string; assignedProducer?: string; assignedAdminId?: string }) => {
      return request<{ request: any }>(`/api/admin/production/requests/${encodeURIComponent(requestId)}/assign`, {
        method: "POST", body: JSON.stringify(data),
      });
    },
    notes: async (requestId: string, data: { internalNotes?: string; clientVisibleNotes?: string }) => {
      return request<{ request: any }>(`/api/admin/production/requests/${encodeURIComponent(requestId)}/notes`, {
        method: "POST", body: JSON.stringify(data),
      });
    },
    requestRevision: async (requestId: string, data: { reason: string; instructions?: string }) => {
      return request<{ revision: any; request: any }>(`/api/admin/production/requests/${encodeURIComponent(requestId)}/revisions`, {
        method: "POST", body: JSON.stringify(data),
      });
    },
    deliver: async (requestId: string, data: { assets: Array<{ name: string; url: string; category?: string; size?: number; mimeType?: string; tags?: string[]; metadata?: Record<string, any> }>; note?: string }) => {
      return request<{ assets: any[]; request: any }>(`/api/admin/production/requests/${encodeURIComponent(requestId)}/deliver`, {
        method: "POST", body: JSON.stringify(data),
      });
    },
    usage: async () => {
      return request<{ usage: any }>(`/api/admin/production/usage`);
    },
  },

  // Phase 3 — Admin configurable plans + production (persisted in platform_settings).
  platform: {
    getPlanConfig: async () => request<{ planConfigs: any[] }>(`/api/admin/platform/plan-config`),
    updatePlanConfig: async (planConfigs: any[]) => request<{ planConfigs: any[] }>(`/api/admin/platform/plan-config`, { method: "PUT", body: JSON.stringify({ planConfigs }) }),
    getProductionConfig: async () => request<{ productionConfig: any }>(`/api/admin/platform/production-config`),
    updateProductionConfig: async (productionConfig: any) => request<{ productionConfig: any }>(`/api/admin/platform/production-config`, { method: "PUT", body: JSON.stringify({ productionConfig }) }),
  },

  ai: {
    creativeBrain: async (
      workspaceId: string,
      message: string,
      conversationHistory?: any[],
      pinnedContext?: { type: 'release' | 'campaign' | 'project' | 'brand_core' | 'general'; id?: string },
      directActionRequest?: { toolName: string; args: Record<string, any> }
    ) => {
      return request<{
        response: string;
        suggestedActions: { label: string; actionTab: string }[];
        executedActions?: BrainActionReceipt[];
        contextAnalyzed: any;
      }>("/api/ai/creative-brain", {
        method: "POST",
        body: JSON.stringify({ workspaceId, message, conversationHistory, pinnedContext, directActionRequest }),
      });
    },

    executeAction: async (workspaceId: string, toolName: string, args: Record<string, any>) => {
      return request<{ receipt: BrainActionReceipt }>("/api/ai/creative-brain/action", {
        method: "POST",
        body: JSON.stringify({ workspaceId, toolName, args }),
      });
    },

    getRecommendations: async (workspaceId: string) => {
      return request<{ recommendations: CreativeBrainRecommendation[] }>(
        `/api/ai/creative-brain/recommendations?workspaceId=${encodeURIComponent(workspaceId)}`
      );
    },

    getContext: async (workspaceId: string, contextType?: string, contextId?: string) => {
      let url = `/api/ai/creative-brain/context?workspaceId=${encodeURIComponent(workspaceId)}`;
      if (contextType) url += `&contextType=${encodeURIComponent(contextType)}`;
      if (contextId) url += `&contextId=${encodeURIComponent(contextId)}`;
      return request<{ context: any }>(url);
    },

    orchestrate: async (
      workspaceId: string,
      data: {
        title: string;
        prompt?: string;
        jobId?: string;
        serviceId?: string;
        executionModeOverride?: "ai_image_or_copy" | "deterministic_render" | "human_production";
        idempotencyKey?: string;
      }
    ) => {
      return request<{ success: boolean; idempotentReplay: boolean; run: any }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/brain/orchestrate`,
        { method: "POST", body: JSON.stringify(data) }
      );
    },

    listBrainRuns: async (workspaceId: string) => {
      return request<{ success: boolean; runs: any[] }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/brain/runs`
      );
    },

    retryBrainRun: async (workspaceId: string, runId: string) => {
      return request<{ success: boolean; run: any }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/brain/runs/${encodeURIComponent(runId)}/retry`,
        { method: "POST", body: JSON.stringify({}) }
      );
    },

    cancelBrainRun: async (workspaceId: string, runId: string, reason?: string) => {
      return request<{ success: boolean; run: any }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/brain/runs/${encodeURIComponent(runId)}/cancel`,
        { method: "POST", body: JSON.stringify({ reason }) }
      );
    },

    /** @deprecated campaign-first AI builder; project-first flows replace it. Kept for legacy reads. */
    campaignBuilder: async (
      workspaceId: string,
      data: {
        campaignObjective?: string;
        selectedProductId?: string;
        targetBudget?: number;
        platforms?: string[];
      }
    ) => {
      return request<{ plan: any }>("/api/ai/campaign-builder", {
        method: "POST",
        body: JSON.stringify({ workspaceId, ...data }),
      });
    },

    lyricsAssistant: async (payload: {
      workspaceId?: string;
      title?: string;
      artist?: string;
      genre?: string;
      mood?: string;
      promptTheme?: string;
      section?: string;
    }) => {
      return request<{
        source: "gemini-ai" | "fallback";
        data: {
          title?: string;
          bpm?: number;
          keyTheme?: string;
          rhymeScheme?: string;
          lines?: Array<{ timeMs?: number; timeFormatted?: string; text: string; section?: string }>;
          hookVariations?: string[];
          syllableCadenceTip?: string;
        };
      }>("/api/ai/lyrics-assistant", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },
  },

  studio: {
    requests: {
      getAll: async (workspaceId: string) => {
        return request<{ requests: StudioRequest[] }>(`/api/workspaces/${encodeURIComponent(workspaceId)}/studio/requests`);
      },
      getById: async (workspaceId: string, requestId: string) => {
        return request<{ request: StudioRequest }>(`/api/workspaces/${encodeURIComponent(workspaceId)}/studio/requests/${encodeURIComponent(requestId)}`);
      },
      create: async (workspaceId: string, data: Partial<StudioRequest> & { serviceId: string; serviceName: string; title: string; brief: StudioBrief }) => {
        return request<{ request: StudioRequest; quote?: StudioQuote }>(`/api/workspaces/${encodeURIComponent(workspaceId)}/studio/requests`, {
          method: "POST",
          body: JSON.stringify(data),
        });
      },
      update: async (workspaceId: string, requestId: string, updates: Partial<StudioRequest>) => {
        return request<{ request: StudioRequest }>(`/api/workspaces/${encodeURIComponent(workspaceId)}/studio/requests/${encodeURIComponent(requestId)}`, {
          method: "PUT",
          body: JSON.stringify(updates),
        });
      },
      delete: async (workspaceId: string, requestId: string) => {
        return request<{ success: boolean }>(`/api/workspaces/${encodeURIComponent(workspaceId)}/studio/requests/${encodeURIComponent(requestId)}`, {
          method: "DELETE",
        });
      },
    },

    quotes: {
      getAll: async (workspaceId: string, requestId?: string) => {
        let url = `/api/workspaces/${encodeURIComponent(workspaceId)}/studio/quotes`;
        if (requestId) url += `?requestId=${encodeURIComponent(requestId)}`;
        return request<{ quotes: StudioQuote[] }>(url);
      },
      create: async (workspaceId: string, data: Partial<StudioQuote>) => {
        return request<{ quote: StudioQuote }>(`/api/workspaces/${encodeURIComponent(workspaceId)}/studio/quotes`, {
          method: "POST",
          body: JSON.stringify(data),
        });
      },
      updateStatus: async (
        workspaceId: string,
        quoteId: string,
        status: StudioQuoteStatus,
        payload?: { approvedBy?: string; declinedReason?: string; clarificationNotes?: string }
      ) => {
        return request<{ quote: StudioQuote; project?: StudioProject }>(
          `/api/workspaces/${encodeURIComponent(workspaceId)}/studio/quotes/${encodeURIComponent(quoteId)}/status`,
          {
            method: "POST",
            body: JSON.stringify({ status, ...payload }),
          }
        );
      },
    },

    projects: {
      getAll: async (workspaceId: string) => {
        return request<{ projects: StudioProject[] }>(`/api/workspaces/${encodeURIComponent(workspaceId)}/studio/projects`);
      },
      getById: async (workspaceId: string, projectId: string) => {
        return request<{ project: StudioProject }>(`/api/workspaces/${encodeURIComponent(workspaceId)}/studio/projects/${encodeURIComponent(projectId)}`);
      },
      update: async (workspaceId: string, projectId: string, updates: Partial<StudioProject>) => {
        return request<{ project: StudioProject }>(`/api/workspaces/${encodeURIComponent(workspaceId)}/studio/projects/${encodeURIComponent(projectId)}`, {
          method: "PUT",
          body: JSON.stringify(updates),
        });
      },
    },

    deliverables: {
      getAll: async (workspaceId: string, projectId?: string) => {
        let url = `/api/workspaces/${encodeURIComponent(workspaceId)}/studio/deliverables`;
        if (projectId) url += `?projectId=${encodeURIComponent(projectId)}`;
        return request<{ deliverables: StudioDeliverable[] }>(url);
      },
      create: async (workspaceId: string, data: Partial<StudioDeliverable> & { projectId: string; name: string }) => {
        return request<{ deliverable: StudioDeliverable }>(`/api/workspaces/${encodeURIComponent(workspaceId)}/studio/deliverables`, {
          method: "POST",
          body: JSON.stringify(data),
        });
      },
      update: async (workspaceId: string, deliverableId: string, updates: Partial<StudioDeliverable>) => {
        return request<{ deliverable: StudioDeliverable }>(
          `/api/workspaces/${encodeURIComponent(workspaceId)}/studio/deliverables/${encodeURIComponent(deliverableId)}`,
          {
            method: "PUT",
            body: JSON.stringify(updates),
          }
        );
      },
      syncToVault: async (workspaceId: string, deliverableId: string) => {
        return request<{ success: boolean; asset: Asset }>(
          `/api/workspaces/${encodeURIComponent(workspaceId)}/studio/deliverables/${encodeURIComponent(deliverableId)}/sync-to-vault`,
          {
            method: "POST",
          }
        );
      },
    },

    revisions: {
      getAll: async (workspaceId: string, projectId?: string, deliverableId?: string) => {
        let url = `/api/workspaces/${encodeURIComponent(workspaceId)}/studio/revisions`;
        const params: string[] = [];
        if (projectId) params.push(`projectId=${encodeURIComponent(projectId)}`);
        if (deliverableId) params.push(`deliverableId=${encodeURIComponent(deliverableId)}`);
        if (params.length > 0) url += `?${params.join("&")}`;
        return request<{ revisions: StudioRevision[] }>(url);
      },
      create: async (
        workspaceId: string,
        data: { projectId: string; deliverableId: string; deliverableName?: string; version?: string; reason: string; requestedChanges: string }
      ) => {
        return request<{ revision: StudioRevision }>(`/api/workspaces/${encodeURIComponent(workspaceId)}/studio/revisions`, {
          method: "POST",
          body: JSON.stringify(data),
        });
      },
      updateStatus: async (workspaceId: string, revisionId: string, status: StudioRevisionStatus) => {
        return request<{ revision: StudioRevision }>(
          `/api/workspaces/${encodeURIComponent(workspaceId)}/studio/revisions/${encodeURIComponent(revisionId)}/status`,
          {
            method: "PUT",
            body: JSON.stringify({ status }),
          }
        );
      },
    },

    messages: {
      getAll: async (workspaceId: string, projectId?: string, requestId?: string) => {
        let url = `/api/workspaces/${encodeURIComponent(workspaceId)}/studio/messages`;
        const params: string[] = [];
        if (projectId) params.push(`projectId=${encodeURIComponent(projectId)}`);
        if (requestId) params.push(`requestId=${encodeURIComponent(requestId)}`);
        if (params.length > 0) url += `?${params.join("&")}`;
        return request<{ messages: StudioMessage[] }>(url);
      },
      send: async (
        workspaceId: string,
        data: { projectId?: string; requestId?: string; content: string; attachments?: any[] }
      ) => {
        return request<{ message: StudioMessage }>(`/api/workspaces/${encodeURIComponent(workspaceId)}/studio/messages`, {
          method: "POST",
          body: JSON.stringify(data),
        });
      },
    },

    aiBriefAssist: async (workspaceId: string, serviceCategory: string, draftBrief: Partial<StudioBrief>) => {
      return request<{
        assist: {
          refinedConcept: string;
          suggestedVisualDirection: string;
          suggestedDeliverables: string[];
          missingElements: string[];
          clarifyingQuestions: string[];
          estimatedDays: string;
          confidenceScore: number;
        };
      }>(`/api/workspaces/${encodeURIComponent(workspaceId)}/studio/ai-brief-assist`, {
        method: "POST",
        body: JSON.stringify({ serviceCategory, draftBrief }),
      });
    },
  },

  commandCenter: {
    get: async (workspaceId: string) => {
      return request<{ data: CommandCenterData }>(`/api/workspaces/${encodeURIComponent(workspaceId)}/command-center`);
    },
    search: async (workspaceId: string, query: string) => {
      return request<{ results: GlobalSearchResultItem[]; query: string }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/search?q=${encodeURIComponent(query)}`
      );
    },
    getActivityStream: async (workspaceId: string, limit = 30) => {
      return request<{ activities: ActivityLog[] }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/activity-stream?limit=${limit}`
      );
    },
  },

  workflow: {
    getSummary: async (workspaceId: string) => {
      return request<{ summary: WorkflowSummary }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/workflow/summary`
      );
    },

    getTasks: async (workspaceId: string, filters?: { status?: string; priority?: string; entityType?: string; assignee?: string; isOverdue?: boolean }) => {
      let url = `/api/workspaces/${encodeURIComponent(workspaceId)}/workflow/tasks`;
      if (filters) {
        const params = new URLSearchParams();
        if (filters.status) params.append("status", filters.status);
        if (filters.priority) params.append("priority", filters.priority);
        if (filters.entityType) params.append("entityType", filters.entityType);
        if (filters.assignee) params.append("assignee", filters.assignee);
        if (filters.isOverdue) params.append("isOverdue", "true");
        const q = params.toString();
        if (q) url += `?${q}`;
      }
      return request<{ tasks: TaskItem[] }>(url);
    },

    createTask: async (workspaceId: string, task: Partial<TaskItem> & { text: string }) => {
      return request<{ task: TaskItem }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/workflow/tasks`,
        {
          method: "POST",
          body: JSON.stringify(task),
        }
      );
    },

    updateTask: async (workspaceId: string, taskId: string, updates: Partial<TaskItem>) => {
      return request<{ task: TaskItem }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/workflow/tasks/${encodeURIComponent(taskId)}`,
        {
          method: "PUT",
          body: JSON.stringify(updates),
        }
      );
    },

    transitionTask: async (workspaceId: string, taskId: string, status: TaskStatus) => {
      return request<{ task: TaskItem }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/workflow/tasks/${encodeURIComponent(taskId)}/transition`,
        {
          method: "POST",
          body: JSON.stringify({ status }),
        }
      );
    },

    deleteTask: async (workspaceId: string, taskId: string) => {
      return request<{ success: boolean }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/workflow/tasks/${encodeURIComponent(taskId)}`,
        {
          method: "DELETE",
        }
      );
    },

    getNotifications: async (
      workspaceId: string,
      filters?: { category?: string; severity?: string; unreadOnly?: boolean; resolved?: boolean },
      options?: { signal?: AbortSignal }
    ) => {
      let url = `/api/workspaces/${encodeURIComponent(workspaceId)}/workflow/notifications`;
      if (filters) {
        const params = new URLSearchParams();
        if (filters.category) params.append("category", filters.category);
        if (filters.severity) params.append("severity", filters.severity);
        if (filters.unreadOnly) params.append("unreadOnly", "true");
        if (filters.resolved !== undefined) params.append("resolved", String(filters.resolved));
        const q = params.toString();
        if (q) url += `?${q}`;
      }
      return request<{ notifications: NotificationItem[]; unreadCount?: number }>(url, {
        cache: "no-store",
        ...(options?.signal ? { signal: options.signal } : {}),
      });
    },

    markNotificationRead: async (workspaceId: string, notifId: string) => {
      const res = await request<{ success: boolean }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/workflow/notifications/${encodeURIComponent(notifId)}/read`,
        { method: "POST" }
      );
      invalidateClientCache((k) => k.includes("/workflow/notifications") || k.includes("/notifications"));
      return res;
    },

    markNotificationResolved: async (workspaceId: string, notifId: string) => {
      const res = await request<{ success: boolean; notification: NotificationItem }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/workflow/notifications/${encodeURIComponent(notifId)}/resolve`,
        { method: "POST" }
      );
      invalidateClientCache((k) => k.includes("/workflow/notifications") || k.includes("/notifications"));
      return res;
    },

    markAllNotificationsRead: async (workspaceId: string) => {
      const res = await request<{ success: boolean; count: number }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/workflow/notifications/mark-all-read`,
        { method: "POST" }
      );
      invalidateClientCache((k) => k.includes("/workflow/notifications") || k.includes("/notifications"));
      return res;
    },

    dismissAllNotifications: async (workspaceId: string) => {
      const res = await request<{ success: boolean; count: number }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/workflow/notifications/dismiss-all`,
        { method: "POST" }
      );
      invalidateClientCache((k) => k.includes("/workflow/notifications") || k.includes("/notifications"));
      return res;
    },

    getDeadlines: async (workspaceId: string) => {
      return request<{ reminders: DeadlineReminder[] }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/workflow/deadlines`
      );
    },

    getTimeline: async (workspaceId: string, entityType?: string, limit = 50) => {
      let url = `/api/workspaces/${encodeURIComponent(workspaceId)}/workflow/timeline?limit=${limit}`;
      if (entityType) url += `&entityType=${encodeURIComponent(entityType)}`;
      return request<{ activities: ActivityLog[] }>(url);
    },

    actionApproval: async (
      workspaceId: string,
      approvalId: string,
      approvalType: 'studio_quote' | 'studio_deliverable' | 'project_sprint',
      action: 'approve' | 'reject' | 'request_revision',
      notes?: string
    ) => {
      return request<{ result: any }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/workflow/approvals/${encodeURIComponent(approvalId)}/action`,
        {
          method: "POST",
          body: JSON.stringify({ approvalType, action, notes }),
        }
      );
    },
  },

  // ==========================================
  // PHASE 15: COLLABORATION, APPROVALS & REVISIONS
  // ==========================================

  members: {
    list: async (workspaceId: string) => {
      return request<{ members: WorkspaceMember[] }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/members`
      );
    },

    invite: async (workspaceId: string, data: {
      email: string;
      name: string;
      role: MemberRole;
      title?: string;
      department?: string;
      permissions?: Partial<WorkspaceMember['permissions']>;
      accessScope?: Partial<WorkspaceMember['accessScope']>;
    }) => {
      return request<{ member: WorkspaceMember }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/members`,
        {
          method: "POST",
          body: JSON.stringify(data),
        }
      );
    },

    update: async (workspaceId: string, memberId: string, updates: Partial<WorkspaceMember>) => {
      return request<{ member: WorkspaceMember }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/members/${encodeURIComponent(memberId)}`,
        {
          method: "PUT",
          body: JSON.stringify(updates),
        }
      );
    },

    remove: async (workspaceId: string, memberId: string) => {
      return request<{ success: boolean; message: string }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/members/${encodeURIComponent(memberId)}`,
        { method: "DELETE" }
      );
    },
  },

  comments: {
    list: async (workspaceId: string, entityType?: string, entityId?: string) => {
      let url = `/api/workspaces/${encodeURIComponent(workspaceId)}/comments`;
      const params = new URLSearchParams();
      if (entityType) params.append("entityType", entityType);
      if (entityId) params.append("entityId", entityId);
      const qs = params.toString();
      if (qs) url += `?${qs}`;
      return request<{ comments: CommentItem[] }>(url);
    },

    create: async (workspaceId: string, data: {
      entityType: string;
      entityId: string;
      entityTitle?: string;
      content: string;
      parentId?: string;
      isInternal?: boolean;
      attachments?: CommentItem['attachments'];
      timestampMarker?: string;
      canvasCoordinate?: { x: number; y: number };
    }) => {
      return request<{ comment: CommentItem }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/comments`,
        {
          method: "POST",
          body: JSON.stringify(data),
        }
      );
    },

    update: async (workspaceId: string, commentId: string, content: string) => {
      return request<{ comment: CommentItem }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/comments/${encodeURIComponent(commentId)}`,
        {
          method: "PUT",
          body: JSON.stringify({ content }),
        }
      );
    },

    delete: async (workspaceId: string, commentId: string) => {
      return request<{ success: boolean; message: string }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/comments/${encodeURIComponent(commentId)}`,
        { method: "DELETE" }
      );
    },

    resolve: async (workspaceId: string, commentId: string, resolved = true) => {
      return request<{ comment: CommentItem }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/comments/${encodeURIComponent(commentId)}/resolve`,
        {
          method: "POST",
          body: JSON.stringify({ resolved }),
        }
      );
    },

    react: async (workspaceId: string, commentId: string, emoji: string) => {
      return request<{ comment: CommentItem }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/comments/${encodeURIComponent(commentId)}/react`,
        {
          method: "POST",
          body: JSON.stringify({ emoji }),
        }
      );
    },
  },

  approvals: {
    list: async (workspaceId: string, entityType?: string, entityId?: string, status?: string) => {
      let url = `/api/workspaces/${encodeURIComponent(workspaceId)}/approvals`;
      const params = new URLSearchParams();
      if (entityType) params.append("entityType", entityType);
      if (entityId) params.append("entityId", entityId);
      if (status) params.append("status", status);
      const qs = params.toString();
      if (qs) url += `?${qs}`;
      return request<{ approvals: ApprovalRequest[] }>(url);
    },

    create: async (workspaceId: string, data: {
      entityType: string;
      entityId: string;
      entityTitle?: string;
      title: string;
      description?: string;
      urgency?: 'critical' | 'high' | 'medium' | 'low';
      dueDate?: string;
      version?: string;
      reviewers?: Array<{ email: string; name?: string; role: MemberRole }>;
    }) => {
      return request<{ approval: ApprovalRequest }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/approvals`,
        {
          method: "POST",
          body: JSON.stringify(data),
        }
      );
    },

    submitDecision: async (
      workspaceId: string,
      approvalId: string,
      data: {
        decision: 'approved' | 'changes_requested' | 'declined';
        feedback?: string;
        actionItems?: string[];
      }
    ) => {
      return request<{ approval: ApprovalRequest; message: string }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/approvals/${encodeURIComponent(approvalId)}/decision`,
        {
          method: "POST",
          body: JSON.stringify(data),
        }
      );
    },

    delete: async (workspaceId: string, approvalId: string) => {
      return request<{ success: boolean; message: string }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/approvals/${encodeURIComponent(approvalId)}`,
        { method: "DELETE" }
      );
    },
  },

  revisions: {
    list: async (workspaceId: string, entityType?: string, entityId?: string) => {
      let url = `/api/workspaces/${encodeURIComponent(workspaceId)}/revisions`;
      const params = new URLSearchParams();
      if (entityType) params.append("entityType", entityType);
      if (entityId) params.append("entityId", entityId);
      const qs = params.toString();
      if (qs) url += `?${qs}`;
      return request<{ revisions: RevisionItem[] }>(url);
    },

    create: async (workspaceId: string, data: {
      entityType: string;
      entityId: string;
      entityTitle?: string;
      versionNumber?: number;
      versionLabel: string;
      previousVersionLabel?: string;
      summaryOfChanges: string;
      assetUrl?: string;
      assetPreviewUrl?: string;
      diffSummary?: string;
      approvalRequestId?: string;
      status?: 'draft' | 'in_review' | 'approved';
    }) => {
      return request<{ revision: RevisionItem }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/revisions`,
        {
          method: "POST",
          body: JSON.stringify(data),
        }
      );
    },

    update: async (workspaceId: string, revisionId: string, updates: Partial<RevisionItem>) => {
      return request<{ revision: RevisionItem }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/revisions/${encodeURIComponent(revisionId)}`,
        {
          method: "PUT",
          body: JSON.stringify(updates),
        }
      );
    },
  },

  collaboration: {
    getSummary: async (workspaceId: string) => {
      return request<{ summary: CollaborationSummary }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/collaboration/summary`
      );
    },

    summarizeFeedbackWithBrain: async (workspaceId: string, data: {
      entityType: string;
      entityId: string;
      comments?: CommentItem[];
      entityTitle?: string;
    }) => {
      return request<{ summary: FeedbackSummaryResult }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/collaboration/summarize-feedback`,
        {
          method: "POST",
          body: JSON.stringify(data),
        }
      );
    },
  },

  admin: {
    getOverview: async () => {
      return request<{ success: boolean; stats: AdminOverviewStats }>("/api/admin/overview");
    },

    getOverviewStats: async () => {
      return request<{ success: boolean; stats: AdminOverviewStats }>("/api/admin/overview");
    },

    getUsers: async (params?: { search?: string; systemRole?: string; status?: string }) => {
      const searchParams = new URLSearchParams();
      if (params?.search) searchParams.append("search", params.search);
      if (params?.systemRole) searchParams.append("systemRole", params.systemRole);
      if (params?.status) searchParams.append("status", params.status);
      const query = searchParams.toString();
      return request<{ success: boolean; users: AdminUserSummary[]; total: number }>(
        `/api/admin/users${query ? `?${query}` : ""}`
      );
    },

    getUser: async (userId: string) => {
      return request<{ success: boolean; user: AdminUserSummary }>(
        `/api/admin/users/${encodeURIComponent(userId)}`
      );
    },

    updateUserStatus: async (userId: string, status: "active" | "suspended", reason?: string) => {
      return request<{ success: boolean; message: string }>(
        `/api/admin/users/${encodeURIComponent(userId)}/status`,
        {
          method: "POST",
          body: JSON.stringify({ status, reason }),
        }
      );
    },

    updateUserRole: async (userId: string, systemRole: SystemAdminRole) => {
      return request<{ success: boolean; message: string }>(
        `/api/admin/users/${encodeURIComponent(userId)}/role`,
        {
          method: "POST",
          body: JSON.stringify({ systemRole }),
        }
      );
    },

    getWorkspaces: async (params?: { search?: string; identityType?: string; status?: string }) => {
      const searchParams = new URLSearchParams();
      if (params?.search) searchParams.append("search", params.search);
      if (params?.identityType) searchParams.append("identityType", params.identityType);
      if (params?.status) searchParams.append("status", params.status);
      const query = searchParams.toString();
      return request<{ success: boolean; workspaces: any[]; total: number }>(
        `/api/admin/workspaces${query ? `?${query}` : ""}`
      );
    },

    getReleases: async (params?: {
      search?: string;
      status?: string;
      distributionStatus?: string;
      workspaceId?: string;
      page?: number;
      pageSize?: number;
    }) => {
      const searchParams = new URLSearchParams();
      if (params?.search) searchParams.append("search", params.search);
      if (params?.status && params.status !== "all") searchParams.append("status", params.status);
      if (params?.distributionStatus && params.distributionStatus !== "all") {
        searchParams.append("distributionStatus", params.distributionStatus);
      }
      if (params?.workspaceId) searchParams.append("workspaceId", params.workspaceId);
      if (params?.page) searchParams.append("page", String(params.page));
      if (params?.pageSize) searchParams.append("pageSize", String(params.pageSize));
      const query = searchParams.toString();
      return request<{
        success: boolean;
        releases: Array<{
          id: string;
          title: string;
          artistName: string;
          workspaceId: string;
          workspaceName: string;
          ownerEmail: string;
          releaseType: string;
          releaseDate: string;
          genre: string;
          status: string;
          archived: boolean;
          coverUrl: string;
          hasCover: boolean;
          hasAudio: boolean;
          trackCount: number;
          distributionStatus: string;
          distributionPath: string;
          distributionNotes: string;
          hasMainReleaseLink: boolean;
          smartLinkUrl: string;
          preSaveUrl: string;
          dspLinks: Record<string, string>;
          campaignActivated: boolean;
          campaignDeliverablesTotal: number;
          campaignDeliverablesPosted: number;
          releaseBlueprint: any;
          updatedAt: string;
          createdAt: string;
        }>;
        total: number;
        summary: {
          totalAll: number;
          readyCount: number;
          attentionCount: number;
          liveCount: number;
          activeCampaignsCount: number;
        };
        pagination?: { page: number; pageSize: number; total: number; totalPages: number } | null;
      }>(`/api/admin/releases${query ? `?${query}` : ""}`);
    },

    // §13 Projects — global project ledger with customer context.
    getProjects: async (params?: { search?: string; identity?: string; status?: string }) => {
      const searchParams = new URLSearchParams();
      if (params?.search) searchParams.append("search", params.search);
      if (params?.identity) searchParams.append("identity", params.identity);
      if (params?.status) searchParams.append("status", params.status);
      const query = searchParams.toString();
      return request<{ projects: any[]; total: number }>(
        `/api/admin/projects${query ? `?${query}` : ""}`
      );
    },

    // §27 LIBRARY → Assets — global delivery/asset ledger.
    getAssets: async (params?: { search?: string; identity?: string; workspaceId?: string }) => {
      const searchParams = new URLSearchParams();
      if (params?.search) searchParams.append("search", params.search);
      if (params?.identity) searchParams.append("identity", params.identity);
      if (params?.workspaceId) searchParams.append("workspaceId", params.workspaceId);
      const query = searchParams.toString();
      return request<{ assets: any[]; total: number }>(
        `/api/admin/assets${query ? `?${query}` : ""}`
      );
    },

    // §28 Admin Search — scoped search across customers/workspaces/requests/
    // projects/assets. Server-side, authorization enforced, limited results.
    search: async (q: string) => {
      return request<{ query: string; results: { requests: any[]; projects: any[]; workspaces: any[]; users: any[]; assets: any[] } }>(
        `/api/admin/search?q=${encodeURIComponent(q)}`
      );
    },

    getWorkspace: async (workspaceId: string) => {
      return request<{ success: boolean; workspace: any }>(
        `/api/admin/workspaces/${encodeURIComponent(workspaceId)}`
      );
    },

    getWorkspaceArtistDna: async (workspaceId: string) => {
      return request<{
        success: boolean;
        artistDNA: any;
        workspace?: { id: string; name: string; identityType: string };
        workspaceContext?: {
          releasesCount: number;
          releases: Array<{ id: string; title: string; releaseType: string; releaseDate: string; status: string; coverUrl?: string }>;
          approvedPhotos: Array<{ id: string; name: string; url: string; category: string }>;
        };
      }>(`/api/admin/workspaces/${encodeURIComponent(workspaceId)}/artist-dna`);
    },

    updateWorkspaceArtistDna: async (workspaceId: string, payload: Record<string, any>) => {
      invalidateClientCache((k) => k.includes(`/admin/workspaces/${encodeURIComponent(workspaceId)}`));
      return request<{ success: boolean; artistDNA: any }>(
        `/api/admin/workspaces/${encodeURIComponent(workspaceId)}/artist-dna`,
        {
          method: "PUT",
          body: JSON.stringify(payload),
        }
      );
    },

    creativeIdentity: {
      getOverview: async () => {
        return request<{
          success: boolean;
          counts: {
            unassigned: number;
            draft_internal: number;
            internal_review: number;
            pending_artist_approval: number;
            changes_requested: number;
            approved: number;
            totalArtists: number;
          };
          items: Array<{
            workspaceId: string;
            workspaceName: string;
            artistName: string;
            primaryGenre: string;
            status: string;
            statusLabel: string;
            hasActiveApprovedVersion: boolean;
            activeVersionNumber: number | null;
            activeDirectionName: string | null;
            pendingVersionNumber: number | null;
            versionsCount: number;
            artistFeedback: string;
            pendingCorrectionsCount: number;
            updatedAt: string;
            hasInternalNotes?: boolean;
            brandBriefPendingReview?: boolean;
            brandBriefNote?: string;
            likenessConsentApproved?: boolean;
            hasPersonalBrand?: boolean;
          }>;
        }>(`/api/admin/creative-identities/overview`);
      },
      generateProposal: async (
        workspaceId: string,
        payload: { references?: string[] | string; evolutionNotes?: string; focusPrompt?: string; seedOffset?: number }
      ) => {
        return request<{
          success: boolean;
          visualIdentity: ArtistVisualIdentitySpec;
          artistDNA: any;
          previousApprovedPreserved?: boolean;
        }>(`/api/admin/workspaces/${encodeURIComponent(workspaceId)}/creative-identity/generate`, {
          method: "POST",
          body: JSON.stringify(payload),
        });
      },
      saveInternalDraft: async (
        workspaceId: string,
        payload: {
          internalAdminNotes?: string;
          internalRationale?: string;
          draftDirection?: Record<string, any>;
          status?: "draft_internal" | "internal_review";
        }
      ) => {
        return request<{ success: boolean; artistDNA: any }>(
          `/api/admin/workspaces/${encodeURIComponent(workspaceId)}/creative-identity`,
          {
            method: "PUT",
            body: JSON.stringify(payload),
          }
        );
      },
      publishProposal: async (
        workspaceId: string,
        payload: { direction?: Record<string, any>; internalAdminNotes?: string }
      ) => {
        return request<{
          success: boolean;
          proposedVisualIdentity: ArtistVisualIdentitySpec;
          artistDNA: any;
        }>(`/api/admin/workspaces/${encodeURIComponent(workspaceId)}/creative-identity/publish`, {
          method: "POST",
          body: JSON.stringify(payload),
        });
      },
      resolveCorrection: async (
        workspaceId: string,
        requestId: string,
        payload: { status: "applied" | "dismissed"; resolutionNote?: string; applyValue?: boolean }
      ) => {
        return request<{ success: boolean; artistDNA: any }>(
          `/api/admin/workspaces/${encodeURIComponent(workspaceId)}/creative-identity/corrections/${encodeURIComponent(requestId)}/resolve`,
          {
            method: "POST",
            body: JSON.stringify(payload),
          }
        );
      },
    },

    updateWorkspaceStatus: async (
      workspaceId: string,
      status: "active" | "archived" | "suspended",
      reason?: string
    ) => {
      return request<{ success: boolean; message: string }>(
        `/api/admin/workspaces/${encodeURIComponent(workspaceId)}/status`,
        {
          method: "POST",
          body: JSON.stringify({ status, reason }),
        }
      );
    },

    updateWorkspaceMembership: async (workspaceId: string, tier: "free" | "pro") => {
      return request<{ success: boolean; workspace: Workspace }>(
        `/api/admin/workspaces/${encodeURIComponent(workspaceId)}/membership`,
        {
          method: "POST",
          body: JSON.stringify({ tier }),
        }
      );
    },

    runWorkspaceDiagnostic: async (workspaceId: string) => {
      return request<{ success: boolean; report: any }>(
        `/api/admin/workspaces/${encodeURIComponent(workspaceId)}/diagnostic`,
        {
          method: "POST",
        }
      );
    },

    updateReleaseBlueprint: async (
      releaseId: string,
      blueprint: {
        summary?: string;
        positioning?: string;
        targetAudience?: string;
        hooks?: string[];
        recommendedNextAction?: string;
      }
    ) => {
      return request<{ success: boolean; release: any; releaseBlueprint: any }>(
        `/api/admin/releases/${encodeURIComponent(releaseId)}/blueprint`,
        {
          method: "PUT",
          body: JSON.stringify({ blueprint }),
        }
      );
    },

    getActivity: async (
      params?: { workspaceId?: string; limit?: number },
      options?: { signal?: AbortSignal }
    ) => {
      const searchParams = new URLSearchParams();
      if (params?.workspaceId) searchParams.append("workspaceId", params.workspaceId);
      if (params?.limit) searchParams.append("limit", params.limit.toString());
      const query = searchParams.toString();
      return request<{ success: boolean; activityLogs: ActivityLog[]; auditLogs: AdminAuditLogItem[] }>(
        `/api/admin/activity${query ? `?${query}` : ""}`,
        options?.signal ? { signal: options.signal } : {}
      );
    },

    getAuditLogs: async (
      params?: {
        targetType?: string;
        action?: string;
        adminUserId?: string;
        limit?: number;
      },
      options?: { signal?: AbortSignal }
    ) => {
      const searchParams = new URLSearchParams();
      if (params?.targetType) searchParams.append("targetType", params.targetType);
      if (params?.action) searchParams.append("action", params.action);
      if (params?.adminUserId) searchParams.append("adminUserId", params.adminUserId);
      if (params?.limit) searchParams.append("limit", params.limit.toString());
      const query = searchParams.toString();
      return request<{ success: boolean; logs: AdminAuditLogItem[]; total: number }>(
        `/api/admin/audit-logs${query ? `?${query}` : ""}`,
        options?.signal ? { signal: options.signal } : {}
      );
    },

    getSupportTickets: async (params?: { status?: string; priority?: string; category?: string }) => {
      const searchParams = new URLSearchParams();
      if (params?.status) searchParams.append("status", params.status);
      if (params?.priority) searchParams.append("priority", params.priority);
      if (params?.category) searchParams.append("category", params.category);
      const query = searchParams.toString();
      return request<{ success: boolean; tickets: SupportTicket[]; total: number }>(
        `/api/admin/support/tickets${query ? `?${query}` : ""}`
      );
    },

    getSupportTicket: async (ticketId: string) => {
      return request<{ success: boolean; ticket: SupportTicket }>(
        `/api/admin/support/tickets/${encodeURIComponent(ticketId)}`
      );
    },

    updateSupportTicket: async (ticketId: string, updates: Partial<SupportTicket>) => {
      return request<{ success: boolean; ticket: SupportTicket }>(
        `/api/admin/support/tickets/${encodeURIComponent(ticketId)}`,
        {
          method: "POST",
          body: JSON.stringify(updates),
        }
      );
    },

    createSupportTicket: async (data: {
      workspaceId?: string;
      category: string;
      priority: string;
      subject: string;
      message: string;
      diagnosticData?: any;
    }) => {
      return request<{ success: boolean; ticket: SupportTicket }>(
        "/api/admin/support/tickets",
        {
          method: "POST",
          body: JSON.stringify(data),
        }
      );
    },

    getFeatureFlags: async () => {
      return request<{ success: boolean; flags: FeatureFlag[] }>("/api/admin/feature-flags");
    },

    updateFeatureFlag: async (flagId: string, updates: Partial<FeatureFlag>) => {
      return request<{ success: boolean; flag: FeatureFlag }>(
        `/api/admin/feature-flags/${encodeURIComponent(flagId)}`,
        {
          method: "POST",
          body: JSON.stringify(updates),
        }
      );
    },

    getSettings: async () => {
      return request<{ success: boolean; settings: PlatformSettings }>("/api/admin/settings");
    },

    getPlatformSettings: async () => {
      return request<{ success: boolean; settings: PlatformSettings }>("/api/admin/settings");
    },

    updateSettings: async (updates: Partial<PlatformSettings>) => {
      return request<{ success: boolean; settings: PlatformSettings }>("/api/admin/settings", {
        method: "POST",
        body: JSON.stringify(updates),
      });
    },

    updatePlatformSettings: async (updates: Partial<PlatformSettings>) => {
      return request<{ success: boolean; settings: PlatformSettings }>("/api/admin/settings", {
        method: "POST",
        body: JSON.stringify(updates),
      });
    },

    getSystemHealth: async (options?: { signal?: AbortSignal }) => {
      return request<{
        success: boolean;
        health: any;
      }>("/api/admin/system/health", options?.signal ? { signal: options.signal } : {});
    },

    notifications: {
      list: async (options?: { signal?: AbortSignal }) => {
        return request<{ success: boolean; notifications: AdminNotificationItem[]; unreadCount: number }>(
          "/api/admin/notifications",
          { cache: "no-store", ...(options?.signal ? { signal: options.signal } : {}) }
        );
      },
      markRead: async (payload: { ids?: string[]; all?: boolean }) => {
        const res = await request<{ success: boolean; unreadCount: number }>(
          "/api/admin/notifications/read",
          {
            method: "POST",
            body: JSON.stringify(payload),
          }
        );
        invalidateClientCache((k) => k.includes("/admin/notifications"));
        return res;
      },
      getHealth: async () => {
        return request<{ success: boolean; health: any; outboxRecords: any[] }>(
          "/api/admin/notifications/health"
        );
      },
      retryFailed: async () => {
        return request<{ success: boolean; retried: number; sent: number; failed: number }>(
          "/api/admin/notifications/retry",
          { method: "POST" }
        );
      },
    },

    emailStudio: {
      listTemplates: async () => {
        return request<{
          success: boolean;
          categories: Array<{ id: string; label: string; description: string }>;
          templates: Array<{
            id: string;
            name: string;
            category: string;
            description: string;
            mappedEvents: string[];
            hasCta: boolean;
            ctaUrlVariable?: string;
            protectedVariables: string[];
            variables: Array<{
              key: string;
              label: string;
              type: string;
              required?: boolean;
              protected?: boolean;
              sampleValue: string;
              description: string;
            }>;
            defaults: {
              subject: string;
              preheader?: string;
              headline: string;
              body: string;
              ctaLabel?: string;
              footerNote?: string;
            };
            activeContent: {
              subject: string;
              preheader?: string;
              headline: string;
              body: string;
              ctaLabel?: string;
              footerNote?: string;
            };
            isCustomized: boolean;
            currentVersion: number;
            versionCount: number;
            updatedAt: string | null;
            updatedByEmail: string | null;
          }>;
          mappingAudit: {
            totalTemplates: number;
            mappedTemplates: number;
            unmappedEvents: string[];
            legacyEvents: string[];
            categories: Array<{ id: string; label: string; count: number }>;
          };
          provider: {
            activeProvider: string;
            mode: string;
            status: string;
            isTestMode: boolean;
            configuredTestRecipient: string | null;
            fromAddress: string | null;
            issues: string[];
          };
        }>("/api/admin/email-studio/templates", { cache: "no-store" });
      },
      getTemplate: async (templateId: string) => {
        return request<{
          success: boolean;
          template: any;
          versions: Array<{
            id: string;
            templateId: string;
            versionNumber: number;
            subject: string;
            preheader?: string;
            headline: string;
            body: string;
            ctaLabel?: string;
            footerNote?: string;
            status: string;
            action: string;
            changeNote?: string;
            savedByEmail: string;
            savedByName?: string;
            createdAt: string;
          }>;
        }>(`/api/admin/email-studio/templates/${encodeURIComponent(templateId)}`, {
          cache: "no-store",
        });
      },
      previewTemplate: async (
        templateId: string,
        draft?: {
          subject?: string;
          preheader?: string;
          headline?: string;
          body?: string;
          ctaLabel?: string;
          footerNote?: string;
        }
      ) => {
        return request<{
          success: boolean;
          preview: {
            templateId: string;
            subject: string;
            html: string;
            text: string;
            usedOverride: boolean;
            versionNumber: number;
            sampleVariables: Record<string, string>;
          };
        }>(`/api/admin/email-studio/templates/${encodeURIComponent(templateId)}/preview`, {
          method: "POST",
          body: JSON.stringify(draft ? { draft } : {}),
        });
      },
      publishTemplate: async (
        templateId: string,
        payload: {
          subject: string;
          preheader?: string;
          headline: string;
          body: string;
          ctaLabel?: string;
          footerNote?: string;
          changeNote?: string;
        }
      ) => {
        return request<{
          success: boolean;
          override: any;
          version: any;
          versions: any[];
        }>(`/api/admin/email-studio/templates/${encodeURIComponent(templateId)}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });
      },
      rollbackTemplate: async (
        templateId: string,
        payload: { mode: "version"; versionId: string } | { mode: "default"; reason?: string }
      ) => {
        return request<{
          success: boolean;
          isCustomized: boolean;
          override?: any;
          activeContent?: any;
          versions: any[];
        }>(`/api/admin/email-studio/templates/${encodeURIComponent(templateId)}/rollback`, {
          method: "POST",
          body: JSON.stringify(payload),
        });
      },
      sendTestEmail: async (
        templateId: string,
        payload?: {
          to?: string;
          draft?: {
            subject?: string;
            preheader?: string;
            headline?: string;
            body?: string;
            ctaLabel?: string;
            footerNote?: string;
          };
        }
      ) => {
        return request<{
          success: boolean;
          status: string;
          provider: string;
          recipient: string;
          messageId: string | null;
          error: string | null;
          message: string;
        }>(`/api/admin/email-studio/templates/${encodeURIComponent(templateId)}/test-send`, {
          method: "POST",
          body: JSON.stringify(payload || {}),
        });
      },
      getDeliveryHealth: async () => {
        return request<{ success: boolean; health: any; outboxRecords: any[] }>(
          "/api/admin/email-studio/delivery-health",
          { cache: "no-store" }
        );
      },
    },

    getIntegrationsSummary: async () => {
      return request<{
        success: boolean;
        summary: {
          paymentProviders: PaymentProviderStatusItem[];
          aiProvider: { configured: boolean; activeTextModel: string };
          aiProviders?: import('../types').AiProvidersStatusSnapshot;
          emailHealth: any;
          outboxRecords: any[];
          connectedMusic?: import('../types').ConnectedMusicAdminDiagnostics;
          socialAutoPublishSupported: boolean;
          socialAutoPublishNote: string;
        };
      }>("/api/admin/integrations/summary");
    },

    aiProviders: {
      getStatus: async () => {
        return request<{ success: boolean } & import('../types').AiProvidersStatusSnapshot>(
          "/api/admin/ai/providers/status"
        );
      },
      updateConfig: async (payload: Partial<import('../types').AiProviderGovernanceConfig>) => {
        return request<{ success: boolean } & import('../types').AiProvidersStatusSnapshot>(
          "/api/admin/ai/providers/config",
          {
            method: "PUT",
            body: JSON.stringify(payload),
          }
        );
      },
      testConnectivity: async (provider: "all" | "google_gemini" | "openai" = "all") => {
        return request<
          {
            success: boolean;
            results: {
              google_gemini?: { ok: boolean; status: string; latencyMs: number | null; message: string };
              openai?: { ok: boolean; status: string; latencyMs: number | null; message: string };
            };
          } & import('../types').AiProvidersStatusSnapshot
        >("/api/admin/ai/providers/test", {
          method: "POST",
          body: JSON.stringify({ provider }),
        });
      },
    },

    getConnectedMusicDiagnostics: async () => {
      return request<{
        success: boolean;
        diagnostics: import('../types').ConnectedMusicAdminDiagnostics;
        expectedCallbacks: Record<string, string>;
      }>("/api/admin/connected-music/diagnostics");
    },

    musicIntelligence: {
      getOverview: async () => {
        return request<{ success: boolean } & MusicIntelligenceAdminOverview>(
          "/api/admin/music-intelligence/overview"
        );
      },
      updateConfig: async (payload: Partial<MusicIntelligenceConfigView>) => {
        return request<{ success: boolean; config: MusicIntelligenceConfigView }>(
          "/api/admin/music-intelligence/config",
          {
            method: "PUT",
            body: JSON.stringify(payload),
          }
        );
      },
      reviewIdentity: async (
        identityId: string,
        payload: {
          action: "verify" | "reject" | "override_url";
          overrideUrl?: string;
          notes?: string;
        }
      ) => {
        return request<{ success: boolean; identity: MusicIntelligenceIdentityView }>(
          `/api/admin/music-intelligence/identities/${encodeURIComponent(identityId)}/review`,
          {
            method: "POST",
            body: JSON.stringify(payload),
          }
        );
      },
    },

    cms: {
      listBlog: async () => {
        return request<{ success: boolean; posts: CmsBlogPost[]; total: number }>("/api/admin/cms/blog");
      },
      createBlog: async (data: Partial<CmsBlogPost>) => {
        return request<{ success: boolean; post: CmsBlogPost }>("/api/admin/cms/blog", {
          method: "POST",
          body: JSON.stringify(data),
        });
      },
      updateBlog: async (postId: string, updates: Partial<CmsBlogPost>) => {
        return request<{ success: boolean; post: CmsBlogPost }>(
          `/api/admin/cms/blog/${encodeURIComponent(postId)}`,
          {
            method: "PUT",
            body: JSON.stringify(updates),
          }
        );
      },
      deleteBlog: async (postId: string) => {
        return request<{ success: boolean }>(`/api/admin/cms/blog/${encodeURIComponent(postId)}`, {
          method: "DELETE",
        });
      },
      listPortfolio: async () => {
        return request<{ success: boolean; items: PortfolioCaseStudy[]; total: number }>(
          "/api/admin/cms/portfolio"
        );
      },
      createPortfolio: async (data: Partial<PortfolioCaseStudy>) => {
        return request<{ success: boolean; item: PortfolioCaseStudy }>("/api/admin/cms/portfolio", {
          method: "POST",
          body: JSON.stringify(data),
        });
      },
      updatePortfolio: async (itemId: string, updates: Partial<PortfolioCaseStudy>) => {
        return request<{ success: boolean; item: PortfolioCaseStudy }>(
          `/api/admin/cms/portfolio/${encodeURIComponent(itemId)}`,
          {
            method: "PUT",
            body: JSON.stringify(updates),
          }
        );
      },
      deletePortfolio: async (itemId: string) => {
        return request<{ success: boolean }>(`/api/admin/cms/portfolio/${encodeURIComponent(itemId)}`, {
          method: "DELETE",
        });
      },
    },

    culture: {
      getOverview: async () => {
        return request<{
          success: boolean;
          franchises: CultureFranchiseMeta[];
          editorialStages: CultureEditorialStage[];
          contentTypes: CultureContentType[];
          posts: CmsBlogPost[];
          radar: CultureRadarItem[];
          submissions: CultureSubmission[];
          challenges: CultureChallengeBrief[];
          drops: CultureResourceDrop[];
          promotions: NativePromotionCampaign[];
          promotionAnalytics: NativePromotionAnalyticsItem[];
          subscribersCount: number;
          subscribers: NewsletterSubscriber[];
        }>("/api/admin/culture/overview");
      },
      transitionBlogStage: async (
        postId: string,
        payload: { stage: CultureEditorialStage; note?: string; scheduledFor?: string }
      ) => {
        return request<{ success: boolean; post: CmsBlogPost }>(
          `/api/admin/cms/blog/${encodeURIComponent(postId)}/transition`,
          {
            method: "POST",
            body: JSON.stringify(payload),
          }
        );
      },
      repurposeBlog: async (postId: string) => {
        return request<{
          success: boolean;
          repurposedAssets: CultureRepurposedAssets;
          post: CmsBlogPost;
        }>(`/api/admin/cms/blog/${encodeURIComponent(postId)}/repurpose`, {
          method: "POST",
        });
      },
      editorialAssist: async (payload: {
        mode:
          | "brief"
          | "headline_options"
          | "draft_outline"
          | "seo_summary"
          | "qc_check"
          | "industry_ideas"
          | "milestone_spotlight"
          | "fact_check";
        topic: string;
        franchise?: CultureFranchiseId;
        track?: "artist" | "brand" | "creative_intelligence";
        existingBody?: string;
        verifiedContextNotes?: string[];
      }) => {
        return request<{
          success: boolean;
          assist: {
            mode: string;
            source: "gemini" | "editorial_engine";
            reviewRequired: true;
            autoPublishBlocked: true;
            output: {
              headlines: string[];
              seoTitle: string;
              seoDescription: string;
              outline: string[];
              draftParagraphs: string[];
              takeaways: string[];
              socialExcerpts?: {
                instagram: string;
                xPost: string;
                newsletterLead: string;
              };
              evidenceLedger?: {
                verifiedFacts: string[];
                editorialInterpretation: string[];
                verificationChecksNeeded: string[];
              };
              qcNotes: string[];
            };
          };
        }>("/api/admin/cms/editorial-assist", {
          method: "POST",
          body: JSON.stringify(payload),
        });
      },
      listRadar: async () => {
        return request<{ success: boolean; items: CultureRadarItem[] }>("/api/admin/culture/radar");
      },
      createRadar: async (payload: Partial<CultureRadarItem> & { title: string; summary: string; sourceName: string; sourceUrl: string }) => {
        return request<{ success: boolean; item: CultureRadarItem }>("/api/admin/culture/radar", {
          method: "POST",
          body: JSON.stringify(payload),
        });
      },
      updateRadar: async (id: string, patch: Partial<CultureRadarItem>) => {
        return request<{ success: boolean; item: CultureRadarItem }>(
          `/api/admin/culture/radar/${encodeURIComponent(id)}`,
          { method: "PUT", body: JSON.stringify(patch) }
        );
      },
      deleteRadar: async (id: string) => {
        return request<{ success: boolean }>(
          `/api/admin/culture/radar/${encodeURIComponent(id)}`,
          { method: "DELETE" }
        );
      },
      expireStaleRadar: async () => {
        return request<{ success: boolean; expiredCount: number; items: CultureRadarItem[] }>(
          "/api/admin/culture/radar/expire-stale",
          { method: "POST" }
        );
      },
      listSubmissions: async () => {
        return request<{ success: boolean; submissions: CultureSubmission[] }>("/api/admin/culture/submissions");
      },
      moderateSubmission: async (
        id: string,
        payload: { status?: CultureSubmissionStatus; moderatorNote?: string; promoteToPortfolio?: boolean }
      ) => {
        return request<{
          success: boolean;
          submission: CultureSubmission;
          promotedPortfolio: PortfolioCaseStudy | null;
        }>(`/api/admin/culture/submissions/${encodeURIComponent(id)}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
      },
      createChallenge: async (payload: Partial<CultureChallengeBrief> & { title: string }) => {
        return request<{ success: boolean; challenge: CultureChallengeBrief }>(
          "/api/admin/culture/challenges",
          { method: "POST", body: JSON.stringify(payload) }
        );
      },
      createDrop: async (payload: Partial<CultureResourceDrop> & { title: string }) => {
        return request<{ success: boolean; drop: CultureResourceDrop }>(
          "/api/admin/culture/drops",
          { method: "POST", body: JSON.stringify(payload) }
        );
      },
      listPromotions: async () => {
        return request<{
          success: boolean;
          promotions: NativePromotionCampaign[];
          analytics: NativePromotionAnalyticsItem[];
        }>("/api/admin/promotions");
      },
      getPromotionAnalytics: async () => {
        return request<{
          success: boolean;
          analytics: NativePromotionAnalyticsItem[];
          totals: { impressions: number; clicks: number; dismissals: number; conversions: number };
        }>("/api/admin/promotions/analytics");
      },
      createPromotion: async (payload: Partial<NativePromotionCampaign> & { name: string; headline: string }) => {
        return request<{ success: boolean; promotion: NativePromotionCampaign }>("/api/admin/promotions", {
          method: "POST",
          body: JSON.stringify(payload),
        });
      },
      updatePromotion: async (id: string, patch: Partial<NativePromotionCampaign>) => {
        return request<{ success: boolean; promotion: NativePromotionCampaign }>(
          `/api/admin/promotions/${encodeURIComponent(id)}`,
          { method: "PUT", body: JSON.stringify(patch) }
        );
      },
      deletePromotion: async (id: string) => {
        return request<{ success: boolean }>(
          `/api/admin/promotions/${encodeURIComponent(id)}`,
          { method: "DELETE" }
        );
      },
      listNewsletterSubscribers: async () => {
        return request<{
          success: boolean;
          subscribers: NewsletterSubscriber[];
          activeCount: number;
        }>("/api/admin/culture/newsletter");
      },
    },

    getDocumentTemplates: async () => {
      return request<{ success: boolean; templates: any[] | null }>("/api/admin/document-templates");
    },

    updateDocumentTemplates: async (templates: any[]) => {
      return request<{ success: boolean; templates: any[] }>("/api/admin/document-templates", {
        method: "PUT",
        body: JSON.stringify({ templates }),
      });
    },

    getSeoAudit: async () => {
      return request<{
        success: boolean;
        config: SeoPlatformConfig;
        audit: SeoAuditReport;
        robotsPreview: string;
        sitemapPreview: string;
      }>("/api/admin/seo/audit");
    },

    updateSeoConfig: async (patch: Partial<SeoPlatformConfig>) => {
      return request<{
        success: boolean;
        config: SeoPlatformConfig;
        audit: SeoAuditReport;
      }>("/api/admin/seo/config", {
        method: "PUT",
        body: JSON.stringify(patch),
      });
    },

    getConnectionsInventory: async () => {
      return request<{ success: boolean; inventory: SystemInventoryReport }>(
        "/api/admin/connections/inventory"
      );
    },

    testConnection: async (serviceId: string) => {
      return request<{
        success: boolean;
        result: {
          serviceId: string;
          ok: boolean;
          status: SystemConnectionItem["status"];
          latencyMs: number;
          detail: string;
          checkedAt: string;
        };
      }>("/api/admin/connections/test", {
        method: "POST",
        body: JSON.stringify({ serviceId }),
      });
    },

    brandRoom: {
      getMeta: async () => {
        return request<{
          success: boolean;
          categories: BrandRoomCategoryMeta[];
          formats: BrandRoomFormatMeta[];
          layouts: BrandRoomLayoutMeta[];
          palettes: BrandRoomPaletteMeta[];
          illustrations: BrandRoomIllustrationMeta[];
          contactTreatments: BrandRoomContactTreatmentMeta[];
          series: BrandRoomSeriesMeta[];
          curatedPillars?: BrandRoomCuratedPillarMeta[];
          industries?: BrandRoomIndustryMeta[];
          platforms?: BrandRoomPlatformChannel[];
          planStatuses?: BrandRoomContentPlanStatus[];
          motionPresets?: BrandRoomMotionPresetMeta[];
          motionDirections?: BrandRoomMotionDirectionMeta[];
          brandKit: BrandRoomBrandKit;
          generationStatus?: GenerationStatusInfo;
          memoryDiagnostics?: BrandRoomMemoryDiagnostics;
        }>("/api/admin/brand-room/meta");
      },
      getBrandKit: async () => {
        return request<{ success: boolean; brandKit: BrandRoomBrandKit }>("/api/admin/brand-room/brand-kit");
      },
      updateBrandKit: async (patch: Partial<BrandRoomBrandKit>) => {
        return request<{ success: boolean; brandKit: BrandRoomBrandKit }>("/api/admin/brand-room/brand-kit", {
          method: "PUT",
          body: JSON.stringify(patch),
        });
      },
      generateIdeas: async (params?: {
        category?: BrandRoomCategoryId | "all";
        seriesTitle?: string;
        targetAudience?: string;
        formatId?: BrandRoomFormatId;
        count?: number;
        mode?: "curated_library" | "combinatorial";
        evergreen?: boolean;
        seedOffset?: number;
      }) => {
        return request<{
          success: boolean;
          ideas: (BrandRoomContentIdea & {
            pillar?: string;
            problemSolved?: string;
            featureSpotlight?: string;
            culturalContext?: string;
            similarityScore?: number;
            similarityWarnings?: BrandRoomSimilarityWarning[];
            source?: string;
          })[];
          total: number;
          mode?: "curated_library" | "combinatorial";
          memoryDiagnostics?: BrandRoomMemoryDiagnostics;
        }>("/api/admin/brand-room/ideas", {
          method: "POST",
          body: JSON.stringify(params || {}),
        });
      },
      listSavedIdeas: async (params?: { status?: string; category?: string; onlyFavorites?: boolean }) => {
        const sp = new URLSearchParams();
        if (params?.status) sp.set("status", params.status);
        if (params?.category) sp.set("category", params.category);
        if (params?.onlyFavorites) sp.set("onlyFavorites", "true");
        const qs = sp.toString();
        return request<{
          success: boolean;
          ideas: BrandRoomIdeaRecord[];
          total: number;
          memoryDiagnostics?: BrandRoomMemoryDiagnostics;
        }>(`/api/admin/brand-room/ideas/saved${qs ? `?${qs}` : ""}`);
      },
      saveIdea: async (data: Partial<BrandRoomIdeaRecord> & { title: string; headline: string }) => {
        return request<{ success: boolean; idea: BrandRoomIdeaRecord }>(
          "/api/admin/brand-room/ideas/saved",
          {
            method: "POST",
            body: JSON.stringify(data),
          }
        );
      },
      updateSavedIdea: async (
        ideaId: string,
        patch: {
          status?: BrandRoomIdeaStatus;
          isFavorite?: boolean;
          isPinned?: boolean;
          linkedAssetId?: string;
        }
      ) => {
        return request<{ success: boolean; idea: BrandRoomIdeaRecord }>(
          `/api/admin/brand-room/ideas/saved/${encodeURIComponent(ideaId)}`,
          {
            method: "PATCH",
            body: JSON.stringify(patch),
          }
        );
      },
      deleteSavedIdea: async (ideaId: string) => {
        return request<{ success: boolean }>(
          `/api/admin/brand-room/ideas/saved/${encodeURIComponent(ideaId)}`,
          { method: "DELETE" }
        );
      },
      listCollections: async () => {
        return request<{ success: boolean; collections: BrandRoomCollection[]; total: number }>(
          "/api/admin/brand-room/collections"
        );
      },
      createCollection: async (data: {
        name: string;
        category: BrandRoomCategoryId;
        description?: string;
        targetChannel?: string;
      }) => {
        return request<{ success: boolean; collection: BrandRoomCollection }>(
          "/api/admin/brand-room/collections",
          {
            method: "POST",
            body: JSON.stringify(data),
          }
        );
      },
      deleteCollection: async (collectionId: string) => {
        return request<{ success: boolean }>(
          `/api/admin/brand-room/collections/${encodeURIComponent(collectionId)}`,
          { method: "DELETE" }
        );
      },
      listAssets: async (params?: {
        category?: string;
        status?: string;
        collectionId?: string;
        formatId?: string;
        illustrationId?: string;
        search?: string;
      }) => {
        const sp = new URLSearchParams();
        if (params?.category) sp.set("category", params.category);
        if (params?.status) sp.set("status", params.status);
        if (params?.collectionId) sp.set("collectionId", params.collectionId);
        if (params?.formatId) sp.set("formatId", params.formatId);
        if (params?.illustrationId) sp.set("illustrationId", params.illustrationId);
        if (params?.search) sp.set("search", params.search);
        const qs = sp.toString();
        return request<{ success: boolean; assets: BrandRoomAsset[]; total: number }>(
          `/api/admin/brand-room/assets${qs ? `?${qs}` : ""}`
        );
      },
      aiCompose: async (data: {
        category: BrandRoomCategoryId;
        topic: string;
        objective?: string;
        targetAudience?: string;
        keyMessage?: string;
        formatId?: BrandRoomFormatId;
        layoutId?: BrandRoomLayoutId;
        illustrationId?: BrandRoomIllustrationId;
      }) => {
        return request<{
          success: boolean;
          source: "gemini" | "editorial_engine";
          geminiConfigured?: boolean;
          similarityScore?: number;
          similarityWarnings?: BrandRoomSimilarityWarning[];
          composition: {
            eyebrow: string;
            headline: string;
            subheadline: string;
            bodyCopy: string;
            ctaLabel: string;
            caption: string;
            hashtags: string[];
            recommendedLayoutId: BrandRoomLayoutId;
            recommendedIllustrationId?: BrandRoomIllustrationId;
            recommendedContactTreatment?: BrandRoomContactTreatmentId;
            recommendedPaletteId: string;
            artDirectionNote: string;
            variants: any[];
          };
        }>("/api/admin/brand-room/ai-compose", {
          method: "POST",
          body: JSON.stringify(data),
        });
      },
      repurposeAsset: async (
        assetId: string,
        payload: {
          targetFormatId: BrandRoomFormatId;
          targetLayoutId?: BrandRoomLayoutId;
          createSeparateAsset?: boolean;
        }
      ) => {
        return request<{
          success: boolean;
          asset: BrandRoomAsset;
          variant: any;
          clonedAsset: BrandRoomAsset | null;
        }>(`/api/admin/brand-room/assets/${encodeURIComponent(assetId)}/repurpose`, {
          method: "POST",
          body: JSON.stringify(payload),
        });
      },
      createAsset: async (data: Partial<BrandRoomAsset>) => {
        return request<{ success: boolean; asset: BrandRoomAsset }>("/api/admin/brand-room/assets", {
          method: "POST",
          body: JSON.stringify(data),
        });
      },
      updateAsset: async (assetId: string, updates: Partial<BrandRoomAsset>) => {
        return request<{ success: boolean; asset: BrandRoomAsset }>(
          `/api/admin/brand-room/assets/${encodeURIComponent(assetId)}`,
          {
            method: "PUT",
            body: JSON.stringify(updates),
          }
        );
      },
      updateStatus: async (assetId: string, status: BrandRoomAssetStatus, reviewNotes?: string) => {
        return request<{ success: boolean; asset: BrandRoomAsset }>(
          `/api/admin/brand-room/assets/${encodeURIComponent(assetId)}/status`,
          {
            method: "POST",
            body: JSON.stringify({ status, reviewNotes }),
          }
        );
      },
      recordExport: async (
        assetId: string,
        data: { format: "png" | "jpeg" | "svg" | "pdf" | "copy_pack"; width?: number; height?: number }
      ) => {
        return request<{ success: boolean; asset: BrandRoomAsset }>(
          `/api/admin/brand-room/assets/${encodeURIComponent(assetId)}/export`,
          {
            method: "POST",
            body: JSON.stringify(data),
          }
        );
      },
      recordPublication: async (
        assetId: string,
        data: {
          platform: string;
          status: "scheduled_manual" | "published_manual";
          scheduledFor?: string;
          publishedUrl?: string;
          notes?: string;
        }
      ) => {
        return request<{ success: boolean; asset: BrandRoomAsset }>(
          `/api/admin/brand-room/assets/${encodeURIComponent(assetId)}/publish`,
          {
            method: "POST",
            body: JSON.stringify(data),
          }
        );
      },
      deleteAsset: async (assetId: string) => {
        return request<{ success: boolean }>(
          `/api/admin/brand-room/assets/${encodeURIComponent(assetId)}`,
          { method: "DELETE" }
        );
      },
      // Phase 16: Content Planner
      listContentPlans: async (params?: {
        status?: string;
        platform?: string;
        industry?: string;
        fromDate?: string;
        toDate?: string;
      }) => {
        const sp = new URLSearchParams();
        if (params?.status) sp.set("status", params.status);
        if (params?.platform) sp.set("platform", params.platform);
        if (params?.industry) sp.set("industry", params.industry);
        if (params?.fromDate) sp.set("fromDate", params.fromDate);
        if (params?.toDate) sp.set("toDate", params.toDate);
        const qs = sp.toString();
        return request<{ success: boolean; items: BrandRoomContentPlanItem[]; total: number }>(
          `/api/admin/brand-room/planner${qs ? `?${qs}` : ""}`
        );
      },
      getWeeklyRecommendations: async (params?: {
        industry?: BrandRoomIndustryType | string;
        weekStartDate?: string;
        platformFocus?: string;
      }) => {
        return request<{
          success: boolean;
          weekStartDate: string;
          industry: BrandRoomIndustryType;
          recommendations: BrandRoomDailyRecommendation[];
        }>("/api/admin/brand-room/planner/recommendations", {
          method: "POST",
          body: JSON.stringify(params || {}),
        });
      },
      createContentPlan: async (data: Partial<BrandRoomContentPlanItem> & { title: string }) => {
        return request<{ success: boolean; item: BrandRoomContentPlanItem }>(
          "/api/admin/brand-room/planner",
          {
            method: "POST",
            body: JSON.stringify(data),
          }
        );
      },
      updateContentPlan: async (itemId: string, updates: Partial<BrandRoomContentPlanItem>) => {
        return request<{ success: boolean; item: BrandRoomContentPlanItem }>(
          `/api/admin/brand-room/planner/${encodeURIComponent(itemId)}`,
          {
            method: "PUT",
            body: JSON.stringify(updates),
          }
        );
      },
      deleteContentPlan: async (itemId: string) => {
        return request<{ success: boolean }>(
          `/api/admin/brand-room/planner/${encodeURIComponent(itemId)}`,
          { method: "DELETE" }
        );
      },
      // Phase 16: Motion Creative
      listMotionCompositions: async (params?: {
        directionId?: string;
        presetId?: string;
        aspectRatio?: string;
        status?: string;
      }) => {
        const sp = new URLSearchParams();
        if (params?.directionId) sp.set("directionId", params.directionId);
        if (params?.presetId) sp.set("presetId", params.presetId);
        if (params?.aspectRatio) sp.set("aspectRatio", params.aspectRatio);
        if (params?.status) sp.set("status", params.status);
        const qs = sp.toString();
        return request<{ success: boolean; compositions: BrandRoomMotionComposition[]; total: number }>(
          `/api/admin/brand-room/motion${qs ? `?${qs}` : ""}`
        );
      },
      createMotionComposition: async (data: Partial<BrandRoomMotionComposition> & { title: string }) => {
        return request<{ success: boolean; composition: BrandRoomMotionComposition }>(
          "/api/admin/brand-room/motion",
          {
            method: "POST",
            body: JSON.stringify(data),
          }
        );
      },
      updateMotionComposition: async (id: string, updates: Partial<BrandRoomMotionComposition>) => {
        return request<{ success: boolean; composition: BrandRoomMotionComposition }>(
          `/api/admin/brand-room/motion/${encodeURIComponent(id)}`,
          {
            method: "PUT",
            body: JSON.stringify(updates),
          }
        );
      },
      recordMotionExport: async (id: string, format: "html_motion" | "poster_png" | "svg_frame") => {
        return request<{ success: boolean; composition: BrandRoomMotionComposition }>(
          `/api/admin/brand-room/motion/${encodeURIComponent(id)}/export`,
          {
            method: "POST",
            body: JSON.stringify({ format }),
          }
        );
      },
      deleteMotionComposition: async (id: string) => {
        return request<{ success: boolean }>(
          `/api/admin/brand-room/motion/${encodeURIComponent(id)}`,
          { method: "DELETE" }
        );
      },
    },

    resetDemoSandbox: async () => {
      return request<{ success: boolean; removedUsers: number; removedWorkspaces: number }>(
        "/api/admin/demo/reset",
        { method: "POST" }
      );
    },

    homepage: {
      getState: async () => {
        return request<{
          success: boolean;
          state: HomepageExperienceState;
          statuses: Record<HomepageVariantId, HomepageVariantStatus>;
          sharedContentSummary: {
            publishedPortfolioCount: number;
            publishedJournalCount: number;
            membershipTiersCount: number;
            studiosCount: number;
          };
        }>("/api/admin/homepage");
      },
      previewVariant: async (variantId: HomepageVariantId) => {
        return request<{ success: boolean } & PublicHomepageBundle>(
          `/api/admin/homepage/preview/${encodeURIComponent(variantId)}`
        );
      },
      updateVariantConfig: async (
        variantId: HomepageVariantId,
        patch: Partial<HomepageVariantConfig>
      ) => {
        return request<{
          success: boolean;
          state: HomepageExperienceState;
          statuses: Record<HomepageVariantId, HomepageVariantStatus>;
        }>(`/api/admin/homepage/variants/${encodeURIComponent(variantId)}`, {
          method: "PUT",
          body: JSON.stringify(patch),
        });
      },
      publish: async (variantId: HomepageVariantId, note?: string) => {
        return request<{
          success: boolean;
          state: HomepageExperienceState;
          statuses: Record<HomepageVariantId, HomepageVariantStatus>;
        }>("/api/admin/homepage/publish", {
          method: "POST",
          body: JSON.stringify({ variantId, note }),
        });
      },
      revert: async (note?: string) => {
        return request<{
          success: boolean;
          state: HomepageExperienceState;
          statuses: Record<HomepageVariantId, HomepageVariantStatus>;
        }>("/api/admin/homepage/revert", {
          method: "POST",
          body: JSON.stringify({ note }),
        });
      },
    },
  },

  publicContent: {
    getBlog: async () => {
      return request<{
        success: boolean;
        posts: CmsBlogPost[];
        systemNoticeBanner: { enabled: boolean; type: "info" | "warning" | "critical"; text: string } | null;
      }>("/api/public/blog");
    },
    getPortfolio: async () => {
      return request<{ success: boolean; items: PortfolioCaseStudy[]; total: number }>(
        "/api/public/portfolio"
      );
    },
    getPortfolioBySlug: async (slug: string) => {
      return request<{ success: boolean; item: PortfolioCaseStudy }>(
        `/api/public/portfolio/${encodeURIComponent(slug)}`
      );
    },
    getPublicArtistBySlug: async (slug: string) => {
      return request<{ success: boolean; artist: any }>(
        `/api/public/artists/${encodeURIComponent(slug)}`
      );
    },
    getPublicReleaseBySlug: async (slug: string) => {
      return request<{ success: boolean; release: any }>(
        `/api/public/releases/${encodeURIComponent(slug)}`
      );
    },
    getPublicBrandBySlug: async (slug: string) => {
      return request<{ success: boolean; brand: any }>(
        `/api/public/brands/${encodeURIComponent(slug)}`
      );
    },
    getSeo: async () => {
      return request<{
        success: boolean;
        seo: SeoPlatformConfig;
        routeDefaults?: SeoPublicRouteDefault[];
        publicContact?: {
          emailConfirmedByOwner: boolean;
          officialEmail: string | null;
          whatsappNumber: string;
          whatsappHref: string;
          websiteUrl: string;
          location: string;
        };
      }>("/api/public/seo");
    },
    getDocumentTemplates: async () => {
      return request<{ success: boolean; templates: any[] | null }>("/api/public/document-templates");
    },
    getHomepage: async () => {
      return request<{ success: boolean } & PublicHomepageBundle>("/api/public/homepage");
    },
    getCultureFeed: async (track: "artist" | "brand" | "all" = "all") => {
      return request<{
        success: boolean;
        franchises: CultureFranchiseMeta[];
        posts: CmsBlogPost[];
        radar: CultureRadarItem[];
        challenges: CultureChallengeBrief[];
        drops: CultureResourceDrop[];
        sessions?: import("../types").PublicKhSessionEpisode[];
        publishedSessionsCount?: number;
        recommended: CultureRecommendationItem[];
        preferences: UserCulturePreferences | null;
        systemNoticeBanner: { enabled: boolean; type: "info" | "warning" | "critical"; text: string } | null;
      }>(`/api/public/culture/feed?track=${encodeURIComponent(track)}`);
    },
    getCultureArticle: async (slug: string, visitorKey?: string) => {
      const qs = visitorKey ? `?visitorKey=${encodeURIComponent(visitorKey)}` : "";
      return request<{
        success: boolean;
        article: CmsBlogPost;
        relatedArticles: CmsBlogPost[];
        linkedArtist?: { stageName: string; slug: string; location?: string; genre?: string; avatarUrl?: string } | null;
        linkedRelease?: { title: string; slug: string; releaseType?: string; releaseDate?: string; coverUrl?: string } | null;
        nativePromotion: NativePromotionCampaign | null;
      }>(`/api/public/culture/articles/${encodeURIComponent(slug)}${qs}`);
    },
    recordCultureArticleView: async (slug: string, visitorKey?: string, preview?: boolean) => {
      return request<{
        success: boolean;
        slug: string;
        viewCount: number;
        uniqueViewCount: number;
        recorded: boolean;
        deduplicated: boolean;
      }>(`/api/public/culture/articles/${encodeURIComponent(slug)}/view`, {
        method: "POST",
        body: JSON.stringify({ visitorKey, preview: Boolean(preview) }),
      });
    },
    getCultureRadar: async (params?: { category?: CultureRadarCategory | "all"; track?: string; search?: string }) => {
      const sp = new URLSearchParams();
      if (params?.category) sp.set("category", params.category);
      if (params?.track) sp.set("track", params.track);
      if (params?.search) sp.set("search", params.search);
      const qs = sp.toString();
      return request<{ success: boolean; items: CultureRadarItem[]; total: number }>(
        `/api/public/culture/radar${qs ? `?${qs}` : ""}`
      );
    },
    downloadCultureDrop: async (idOrSlug: string) => {
      return request<{
        success: boolean;
        drop: CultureResourceDrop;
        filename: string;
        contentMarkdown: string;
      }>(`/api/public/culture/drops/${encodeURIComponent(idOrSlug)}/download`, {
        method: "POST",
      });
    },
    submitCultureEntry: async (payload: {
      submissionType: CultureSubmissionType;
      identityTrack?: "artist" | "brand" | "all";
      submitterName: string;
      submitterEmail: string;
      title: string;
      summary: string;
      details?: string;
      externalUrl?: string;
      challengeId?: string;
      workspaceId?: string;
      consentOriginalRights: boolean;
      consentPublishFeature: boolean;
    }) => {
      return request<{ success: boolean; submission: CultureSubmission }>("/api/public/culture/submissions", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },
    runCultureTool: async (toolId: CultureInteractiveToolId, input: Record<string, any>) => {
      return request<{ success: boolean; result: CultureInteractiveToolResult }>("/api/public/culture/tools/run", {
        method: "POST",
        body: JSON.stringify({ toolId, input }),
      });
    },
    subscribeNewsletter: async (payload: {
      email: string;
      name?: string;
      frequency?: "weekly" | "biweekly";
      preferredTrack?: "artist" | "brand" | "all";
      interests?: string[];
      followedFranchises?: CultureFranchiseId[];
    }) => {
      return request<{ success: boolean; subscriber: Partial<NewsletterSubscriber> }>(
        "/api/public/culture/newsletter/subscribe",
        {
          method: "POST",
          body: JSON.stringify(payload),
        }
      );
    },
    unsubscribeNewsletter: async (payload: { email?: string; token?: string }) => {
      return request<{ success: boolean; status: string }>("/api/public/culture/newsletter/unsubscribe", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },
    getEligiblePromotions: async (params: {
      placement?: NativePromotionPlacement;
      audience?: NativePromotionAudience;
      visitorKey?: string;
      limit?: number;
    }) => {
      const sp = new URLSearchParams();
      if (params.placement) sp.set("placement", params.placement);
      if (params.audience) sp.set("audience", params.audience);
      if (params.visitorKey) sp.set("visitorKey", params.visitorKey);
      if (params.limit) sp.set("limit", String(params.limit));
      return request<{ success: boolean; promotions: NativePromotionCampaign[] }>(
        `/api/public/promotions/eligible?${sp.toString()}`
      );
    },
    recordPromotionEvent: async (payload: {
      campaignId: string;
      placement?: NativePromotionPlacement;
      eventType: NativePromotionEventType;
      visitorKey: string;
      workspaceId?: string;
      identityTrack?: "artist" | "brand" | "public";
      surfacePath?: string;
    }) => {
      return request<{ success: boolean; event: any }>("/api/public/promotions/events", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },
  },

  culture: {
    getPreferences: async () => {
      return request<{
        success: boolean;
        preferences: UserCulturePreferences;
        submissions: CultureSubmission[];
      }>("/api/culture/preferences");
    },
    updatePreferences: async (patch: Partial<UserCulturePreferences>) => {
      return request<{ success: boolean; preferences: UserCulturePreferences }>("/api/culture/preferences", {
        method: "PUT",
        body: JSON.stringify(patch),
      });
    },
    getRecommendations: async (identity: "artist" | "brand" | "all" = "all") => {
      return request<{
        success: boolean;
        recommended: CultureRecommendationItem[];
        preferences: UserCulturePreferences;
      }>(`/api/culture/recommendations?identity=${encodeURIComponent(identity)}`);
    },
    saveToolToWorkspace: async (
      workspaceId: string,
      payload: { toolId: CultureInteractiveToolId; input: Record<string, any> }
    ) => {
      return request<{
        success: boolean;
        savedEntityType: string;
        savedEntity: any;
        result: CultureInteractiveToolResult;
      }>(`/api/workspaces/${encodeURIComponent(workspaceId)}/culture/tools/save`, {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },
  },

  radar: {
    getSignals: async (
      workspaceId: string,
      params?: {
        category?: string;
        severity?: string;
        status?: string;
        entityType?: string;
        entityId?: string;
        search?: string;
        includeArchived?: boolean;
        autoEvaluate?: boolean;
      }
    ) => {
      const searchParams = new URLSearchParams();
      if (params?.category) searchParams.set("category", params.category);
      if (params?.severity) searchParams.set("severity", params.severity);
      if (params?.status) searchParams.set("status", params.status);
      if (params?.entityType) searchParams.set("entityType", params.entityType);
      if (params?.entityId) searchParams.set("entityId", params.entityId);
      if (params?.search) searchParams.set("search", params.search);
      if (params?.includeArchived !== undefined) searchParams.set("includeArchived", String(params.includeArchived));
      if (params?.autoEvaluate !== undefined) searchParams.set("autoEvaluate", String(params.autoEvaluate));
      const qs = searchParams.toString() ? `?${searchParams.toString()}` : "";
      return request<{ signals: RadarSignal[] }>(`/api/workspaces/${encodeURIComponent(workspaceId)}/radar/signals${qs}`);
    },

    evaluate: async (workspaceId: string) => {
      return request<{ signals: RadarSignal[]; digest: RadarDigest; stats: RadarStats }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/radar/evaluate`,
        { method: "POST" }
      );
    },

    getDigest: async (workspaceId: string) => {
      return request<{ digest: RadarDigest; stats: RadarStats }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/radar/digest`
      );
    },

    getStats: async (workspaceId: string) => {
      return request<{ stats: RadarStats }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/radar/stats`
      );
    },

    acknowledgeSignal: async (workspaceId: string, signalId: string) => {
      return request<{ success: boolean; signal: RadarSignal }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/radar/signals/${encodeURIComponent(signalId)}/acknowledge`,
        { method: "POST" }
      );
    },

    dismissSignal: async (workspaceId: string, signalId: string) => {
      return request<{ success: boolean; signal: RadarSignal }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/radar/signals/${encodeURIComponent(signalId)}/dismiss`,
        { method: "POST" }
      );
    },

    actionSignal: async (workspaceId: string, signalId: string) => {
      return request<{ success: boolean; signal: RadarSignal }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/radar/signals/${encodeURIComponent(signalId)}/action`,
        { method: "POST" }
      );
    },

    batchAction: async (workspaceId: string, signalIds: string[], action: "acknowledge" | "dismiss" | "restore") => {
      return request<{ success: boolean; updatedCount: number }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/radar/signals/batch`,
        {
          method: "POST",
          body: JSON.stringify({ signalIds, action }),
        }
      );
    },

    askBrain: async (workspaceId: string, signalId: string, query?: string) => {
      return request<{
        explanation: string;
        rootCause: string;
        actionPlan: string[];
        aiGuidance: string;
        affectedEntityName: string;
      }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/radar/signals/${encodeURIComponent(signalId)}/ask-brain`,
        {
          method: "POST",
          body: JSON.stringify({ query }),
        }
      );
    },
  },

  integrations: {
    list: async (workspaceId: string) => {
      return request<{ connections: IntegrationConnection[] }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/integrations`
      );
    },

    connect: async (workspaceId: string, data: Partial<IntegrationConnection> & { providerId: string }) => {
      return request<{ connection: IntegrationConnection; message: string }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/integrations/connect`,
        {
          method: "POST",
          body: JSON.stringify(data),
        }
      );
    },

    disconnect: async (workspaceId: string, connectionId: string) => {
      return request<{ success: boolean; message: string }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/integrations/${encodeURIComponent(connectionId)}/disconnect`,
        {
          method: "POST",
        }
      );
    },

    reconnect: async (workspaceId: string, connectionId: string) => {
      return request<{ connection: IntegrationConnection; message: string }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/integrations/${encodeURIComponent(connectionId)}/reconnect`,
        {
          method: "POST",
        }
      );
    },

    test: async (workspaceId: string, connectionId: string) => {
      return request<{ healthy: boolean; latencyMs: number; message: string; checkedAt: string }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/integrations/${encodeURIComponent(connectionId)}/test`,
        {
          method: "POST",
        }
      );
    },

    sync: async (workspaceId: string, connectionId: string) => {
      return request<{
        success: boolean;
        recordsProcessed: number;
        targetEntities: string[];
        durationMs: number;
        message: string;
      }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/integrations/${encodeURIComponent(connectionId)}/sync`,
        {
          method: "POST",
        }
      );
    },

    getLogs: async (workspaceId: string) => {
      return request<{ logs: IntegrationSyncLog[] }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/integrations/logs`
      );
    },

    getHealth: async (workspaceId: string) => {
      return request<{ health: IntegrationsHealthOverview }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/integrations/health`
      );
    },
  },

  billing: {
    getCatalog: async (identityType?: "artist" | "brand") => {
      const qs = identityType ? `?identityType=${encodeURIComponent(identityType)}` : "";
      return request<{
        plans: CatalogPlanItem[];
        releaseActivationPackages?: import("../types").ReleaseActivationPackageItem[];
        providers: PaymentProviderStatusItem[];
        sandboxPaymentsAvailable?: boolean;
        pricingNote: string;
        distributionNote?: string;
      }>(`/api/membership/catalog${qs}`);
    },

    getWorkspaceMembership: async (workspaceId: string) => {
      return request<WorkspaceMembershipResponse>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/membership`
      );
    },

    startCheckout: async (
      workspaceId: string,
      payload: {
        planCode: string;
        billingInterval: BillingInterval;
        currency: BillingCurrency;
        provider: PaymentProviderId;
      }
    ) => {
      return request<{
        reference: string;
        provider: PaymentProviderId;
        authorizationUrl: string;
        accessCode?: string;
        transaction: any;
      }>(`/api/workspaces/${encodeURIComponent(workspaceId)}/billing/checkout`, {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    verifyPayment: async (
      workspaceId: string,
      payload: { reference?: string; providerTransactionId?: string }
    ) => {
      return request<{
        verified: boolean;
        outcome: "succeeded" | "failed" | "pending" | "refunded";
        transaction: any;
        subscription: SubscriptionState | null;
        entitlements: EvaluatedWorkspaceEntitlements;
        message?: string;
      }>(`/api/workspaces/${encodeURIComponent(workspaceId)}/billing/verify`, {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    downgrade: async (
      workspaceId: string,
      payload: { confirm: boolean; immediate?: boolean; reason?: string }
    ) => {
      return request<{
        success: boolean;
        subscription: SubscriptionState;
        entitlements: EvaluatedWorkspaceEntitlements;
        dataPreservedNote: string;
      }>(`/api/workspaces/${encodeURIComponent(workspaceId)}/billing/downgrade`, {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    cancel: async (
      workspaceId: string,
      payload: { confirm?: boolean; resume?: boolean; reason?: string }
    ) => {
      return request<{
        success: boolean;
        subscription: SubscriptionState;
        entitlements: EvaluatedWorkspaceEntitlements;
      }>(`/api/workspaces/${encodeURIComponent(workspaceId)}/billing/cancel`, {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    startReleaseActivationCheckout: async (
      workspaceId: string,
      releaseId: string,
      payload: {
        packageKey?: "single" | "two_track" | "ep" | "album";
        currency: BillingCurrency;
        provider: PaymentProviderId;
      }
    ) => {
      return request<{
        reference: string;
        provider: PaymentProviderId;
        authorizationUrl: string;
        accessCode?: string;
        package: import("../types").ReleaseActivationPackageItem;
        amount: number;
        currency: BillingCurrency;
        transaction: any;
      }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/releases/${encodeURIComponent(releaseId)}/activation/checkout`,
        {
          method: "POST",
          body: JSON.stringify(payload),
        }
      );
    },

    verifyReleaseActivation: async (
      workspaceId: string,
      releaseId: string,
      payload: { reference?: string; providerTransactionId?: string }
    ) => {
      return request<{
        verified: boolean;
        outcome: "succeeded" | "failed" | "pending" | "refunded";
        transaction: any;
        activation: import("../types").ReleaseCampaignActivationState | null;
        message?: string;
      }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/releases/${encodeURIComponent(releaseId)}/activation/verify`,
        {
          method: "POST",
          body: JSON.stringify(payload),
        }
      );
    },

    startSandboxCheckout: async (
      workspaceId: string,
      payload: {
        planCode: string;
        billingInterval: BillingInterval;
        currency: BillingCurrency;
        provider: PaymentProviderId;
      }
    ) => {
      return request<{
        reference: string;
        provider: PaymentProviderId;
        amount: number;
        currency: BillingCurrency;
        billingInterval: BillingInterval;
        planCode: string;
        planName: string;
        sandbox: true;
        transaction: any;
      }>(`/api/workspaces/${encodeURIComponent(workspaceId)}/billing/sandbox/checkout`, {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    completeSandboxPayment: async (
      workspaceId: string,
      payload: { reference: string; outcome: "succeeded" | "failed" }
    ) => {
      return request<{
        verified: boolean;
        outcome: "succeeded" | "failed";
        sandbox: true;
        transaction: any;
        subscription?: SubscriptionState | null;
        entitlements?: EvaluatedWorkspaceEntitlements;
        message?: string;
        error?: string;
      }>(`/api/workspaces/${encodeURIComponent(workspaceId)}/billing/sandbox/complete`, {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    startSandboxReleaseActivationCheckout: async (
      workspaceId: string,
      releaseId: string,
      payload: {
        packageKey?: "single" | "two_track" | "ep" | "album";
        currency: BillingCurrency;
        provider: PaymentProviderId;
      }
    ) => {
      return request<{
        reference: string;
        provider: PaymentProviderId;
        package: import("../types").ReleaseActivationPackageItem;
        amount: number;
        currency: BillingCurrency;
        sandbox: true;
        transaction: any;
      }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/releases/${encodeURIComponent(releaseId)}/activation/sandbox/checkout`,
        {
          method: "POST",
          body: JSON.stringify(payload),
        }
      );
    },

    completeSandboxReleaseActivation: async (
      workspaceId: string,
      releaseId: string,
      payload: { reference: string; outcome: "succeeded" | "failed" }
    ) => {
      return request<{
        verified: boolean;
        outcome: "succeeded" | "failed";
        sandbox: true;
        transaction: any;
        activation?: import("../types").ReleaseCampaignActivationState | null;
        message?: string;
        error?: string;
      }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/releases/${encodeURIComponent(releaseId)}/activation/sandbox/complete`,
        {
          method: "POST",
          body: JSON.stringify(payload),
        }
      );
    },

    adminOverview: async () => {
      return request<AdminBillingOverviewResponse>("/api/admin/billing/overview");
    },

    adminUpdateCatalog: async (
      planConfigs: any[],
      releaseActivationPricing?: Record<string, { usd: number; ngn: number }>
    ) => {
      return request<{
        plans: CatalogPlanItem[];
        planConfigs: any[];
        releaseActivationPackages?: import("../types").ReleaseActivationPackageItem[];
      }>("/api/admin/billing/catalog", {
        method: "PUT",
        body: JSON.stringify({
          planConfigs,
          ...(releaseActivationPricing ? { releaseActivationPricing } : {}),
        }),
      });
    },

    adminReconcileTransaction: async (transactionId: string) => {
      return request<{
        reconciled: boolean;
        outcome: "succeeded" | "failed" | "pending";
        transaction: any;
        subscription?: SubscriptionState;
        message?: string;
      }>(`/api/admin/billing/transactions/${encodeURIComponent(transactionId)}/reconcile`, {
        method: "POST",
      });
    },

    adminSubscriptionAction: async (
      subscriptionId: string,
      payload: {
        action:
          | "suspend"
          | "reactivate"
          | "cancel"
          | "revoke_refund"
          | "grant_pro_override"
          | "grant_premier_override"
          | "clear_override";
        reason: string;
        expiresAt?: string;
      }
    ) => {
      return request<{
        success: boolean;
        subscription: SubscriptionState;
        entitlements: EvaluatedWorkspaceEntitlements;
      }>(`/api/admin/billing/subscriptions/${encodeURIComponent(subscriptionId)}/action`, {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    adminSetWorkspaceMembership: async (
      workspaceId: string,
      payload: { tier: "free" | "pro" | "premier"; reason?: string; expiresAt?: string }
    ) => {
      return request<{
        success: boolean;
        workspace: Workspace;
        subscription: SubscriptionState;
        entitlements: EvaluatedWorkspaceEntitlements;
      }>(`/api/admin/workspaces/${encodeURIComponent(workspaceId)}/membership`, {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },
  },

  documentStudio: {
    adminOverview: async () => {
      return request<{
        success: boolean;
        templates: BusinessDocumentTemplate[];
        requests: DocumentRequestDto[];
        generatedDocuments: GeneratedDocumentDto[];
        versions: DocumentTemplateVersionDto[];
        auditLogs: any[];
      }>("/api/admin/document-studio/overview");
    },

    adminCreateTemplate: async (
      payload: Partial<BusinessDocumentTemplate> & { versionNote?: string }
    ) => {
      return request<{
        success: boolean;
        template: BusinessDocumentTemplate;
        templates: BusinessDocumentTemplate[];
      }>("/api/admin/document-studio/templates", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    adminUpdateTemplate: async (
      templateId: string,
      patch: Partial<BusinessDocumentTemplate> & { versionNote?: string; bumpVersion?: boolean }
    ) => {
      return request<{
        success: boolean;
        template: BusinessDocumentTemplate;
        templates: BusinessDocumentTemplate[];
      }>(`/api/admin/document-studio/templates/${encodeURIComponent(templateId)}`, {
        method: "PUT",
        body: JSON.stringify(patch),
      });
    },

    adminDuplicateTemplate: async (templateId: string) => {
      return request<{
        success: boolean;
        template: BusinessDocumentTemplate;
        templates: BusinessDocumentTemplate[];
      }>(`/api/admin/document-studio/templates/${encodeURIComponent(templateId)}/duplicate`, {
        method: "POST",
      });
    },

    adminSetTemplateLifecycle: async (
      templateId: string,
      lifecycle: DocumentLifecycle,
      note?: string
    ) => {
      return request<{
        success: boolean;
        template: BusinessDocumentTemplate;
        templates: BusinessDocumentTemplate[];
      }>(`/api/admin/document-studio/templates/${encodeURIComponent(templateId)}/lifecycle`, {
        method: "PATCH",
        body: JSON.stringify({ lifecycle, note }),
      });
    },

    adminListRequests: async () => {
      return request<{ success: boolean; requests: DocumentRequestDto[] }>(
        "/api/admin/document-studio/requests"
      );
    },

    adminUpdateRequest: async (
      requestId: string,
      payload: {
        status: DocumentRequestDto["status"];
        adminNotes?: string;
        infoPrompt?: string;
      }
    ) => {
      return request<{
        success: boolean;
        request: DocumentRequestDto;
        generatedDocument: GeneratedDocumentDto | null;
      }>(`/api/admin/document-studio/requests/${encodeURIComponent(requestId)}`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
    },

    getWorkspaceCatalog: async (workspaceId: string, releaseId?: string) => {
      const qs = releaseId ? `?releaseId=${encodeURIComponent(releaseId)}` : "";
      return request<{
        success: boolean;
        identityContext: DocumentIdentityContextDto;
        templates: BusinessDocumentTemplate[];
        requests: DocumentRequestDto[];
        generatedDocuments: GeneratedDocumentDto[];
        legacyBusinessDocuments: any[];
        releasesSummary?: DocumentReleaseSummaryDto[];
        eligibility: {
          effectiveTier: "free" | "pro" | "premier";
          identityType: "artist" | "brand";
        };
      }>(`/api/workspaces/${encodeURIComponent(workspaceId)}/document-catalog${qs}`);
    },

    generateDocument: async (
      workspaceId: string,
      payload: {
        templateId: string;
        releaseId?: string;
        overrides?: Record<string, string>;
      }
    ) => {
      return request<{
        success: boolean;
        document: GeneratedDocumentDto;
        reused?: boolean;
      }>(`/api/workspaces/${encodeURIComponent(workspaceId)}/generated-documents/generate`, {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    updateGeneratedDocument: async (
      workspaceId: string,
      docId: string,
      payload: { values?: Record<string, string>; title?: string }
    ) => {
      return request<{
        success: boolean;
        document: GeneratedDocumentDto;
      }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/generated-documents/${encodeURIComponent(
          docId
        )}`,
        {
          method: "PATCH",
          body: JSON.stringify(payload),
        }
      );
    },

    refreshGeneratedDocument: async (
      workspaceId: string,
      docId: string,
      mode: "preserve_manual" | "overwrite_all" = "preserve_manual"
    ) => {
      return request<{
        success: boolean;
        document: GeneratedDocumentDto;
        preservedKeys?: string[];
        updatedKeys?: string[];
      }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/generated-documents/${encodeURIComponent(
          docId
        )}/refresh`,
        {
          method: "POST",
          body: JSON.stringify({ mode }),
        }
      );
    },

    createRequest: async (
      workspaceId: string,
      payload: {
        templateId: string;
        requestDetails?: string;
        requestedFields?: Record<string, string>;
        allowDuplicate?: boolean;
        releaseId?: string;
      }
    ) => {
      return request<{ success: boolean; request: DocumentRequestDto }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/document-requests`,
        {
          method: "POST",
          body: JSON.stringify(payload),
        }
      );
    },

    updateRequest: async (
      workspaceId: string,
      requestId: string,
      payload: {
        action: "cancel" | "submit_info";
        infoResponse?: string;
        requestedFields?: Record<string, string>;
        requestDetails?: string;
      }
    ) => {
      return request<{ success: boolean; request: DocumentRequestDto }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/document-requests/${encodeURIComponent(
          requestId
        )}`,
        {
          method: "PATCH",
          body: JSON.stringify(payload),
        }
      );
    },

    getGeneratedDocuments: async (workspaceId: string) => {
      return request<{ success: boolean; documents: GeneratedDocumentDto[] }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/generated-documents`
      );
    },

    getGeneratedDocument: async (workspaceId: string, docId: string) => {
      return request<{ success: boolean; document: GeneratedDocumentDto }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/generated-documents/${encodeURIComponent(
          docId
        )}`
      );
    },

    downloadGeneratedDocument: async (workspaceId: string, docId: string) => {
      return request<{
        success: boolean;
        document: GeneratedDocumentDto;
        html: string;
      }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/generated-documents/${encodeURIComponent(
          docId
        )}/download`
      );
    },
  },

  brandCreative: {
    getCatalog: async (workspaceId: string) => {
      return request<{
        collections: BrandCreativeCollection[];
        templates: BrandCreativeCatalogItemView[];
        metadata: {
          formats: BrandCreativeFormatMeta[];
          treatments: BrandCreativeTreatmentMeta[];
          objectives: Array<{ id: string; label: string }>;
          contentTypes: Array<{ id: string; label: string }>;
          paletteVariants: Array<{ id: string; label: string; description: string }>;
          compositionFamilies: Array<{
            id: string;
            name: string;
            category: string;
            summary: string;
            aspectRatios: string[];
            visualGrammar: string[];
          }>;
          industries: Array<{ id: string; label: string; shortLabel: string }>;
          motionPresets: any[];
          motionDirections: any[];
        };
        projects: BrandCreativeProject[];
        quota: BrandCreativeQuotaSummary;
      }>(`/api/workspaces/${encodeURIComponent(workspaceId)}/brand-creative/catalog`);
    },

    listProjects: async (workspaceId: string) => {
      return request<{ projects: BrandCreativeProject[]; quota: BrandCreativeQuotaSummary }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/brand-creative/projects`
      );
    },

    createProject: async (
      workspaceId: string,
      payload: {
        title: string;
        templateId: string;
        activeFormatId: string;
        linkedProductId?: string;
        linkedMomentId?: string;
        design: MemberBrandCreativeDesignState;
      }
    ) => {
      return request<{ project: BrandCreativeProject; quota: BrandCreativeQuotaSummary }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/brand-creative/projects`,
        {
          method: "POST",
          body: JSON.stringify(payload),
        }
      );
    },

    updateProject: async (
      workspaceId: string,
      projectId: string,
      payload: {
        title?: string;
        activeFormatId?: string;
        status?: "draft" | "in_progress" | "ready" | "downloaded" | "published" | "archived";
        linkedProductId?: string;
        linkedMomentId?: string;
        design?: MemberBrandCreativeDesignState;
      }
    ) => {
      return request<{ project: BrandCreativeProject }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/brand-creative/projects/${encodeURIComponent(
          projectId
        )}`,
        {
          method: "PUT",
          body: JSON.stringify(payload),
        }
      );
    },

    deleteProject: async (workspaceId: string, projectId: string) => {
      return request<{ success: boolean }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/brand-creative/projects/${encodeURIComponent(
          projectId
        )}`,
        { method: "DELETE" }
      );
    },

    saveToLibrary: async (
      workspaceId: string,
      projectId: string,
      payload: { name: string; imageDataUrl: string; formatId: string }
    ) => {
      return request<{
        success: boolean;
        asset: Asset;
        project: BrandCreativeProject;
        quota: BrandCreativeQuotaSummary;
      }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/brand-creative/projects/${encodeURIComponent(
          projectId
        )}/save-to-library`,
        {
          method: "POST",
          body: JSON.stringify(payload),
        }
      );
    },

    recordExport: async (
      workspaceId: string,
      payload: {
        projectId?: string;
        templateId?: string;
        formatId?: string;
        exportType: "png" | "jpeg" | "svg" | "pdf" | "batch_pack" | "html_motion";
        count?: number;
      }
    ) => {
      return request<{
        success: boolean;
        project?: BrandCreativeProject;
        quota: BrandCreativeQuotaSummary;
      }>(`/api/workspaces/${encodeURIComponent(workspaceId)}/brand-creative/exports`, {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    aiAdaptCopy: async (
      workspaceId: string,
      payload: {
        templateId?: string;
        focus?: string;
        linkedProductId?: string;
        linkedMomentId?: string;
        currentHeadline?: string;
      }
    ) => {
      return request<{
        source: "gemini-ai" | "brand-dna-structured-fallback";
        copy: {
          eyebrow: string;
          headline: string;
          subheadline: string;
          bodyCopy: string;
          ctaLabel: string;
        };
        quota: BrandCreativeQuotaSummary;
      }>(`/api/workspaces/${encodeURIComponent(workspaceId)}/brand-creative/ai-copy`, {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },
  },

  lifecycle: {
    getSummary: async (workspaceId: string) => {
      return request<{
        success: boolean;
        summary: LifecycleWorkspaceSummary;
        emailReadiness: { status: string; activeProvider: string };
      }>(`/api/workspaces/${encodeURIComponent(workspaceId)}/lifecycle`);
    },

    recordEvent: async (
      workspaceId: string,
      payload: {
        eventType: string;
        idempotencyKey: string;
        source?: string;
        entityType?: string;
        entityId?: string;
        attribution?: LifecycleAttributionContext;
        payload?: Record<string, any>;
      }
    ) => {
      return request<{
        success: boolean;
        deduplicated: boolean;
        event: LifecycleEventRecord;
        summary: LifecycleWorkspaceSummary | null;
      }>(`/api/workspaces/${encodeURIComponent(workspaceId)}/lifecycle/events`, {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    dismissGuidance: async (
      workspaceId: string,
      guidanceId: string,
      payload: {
        action?: "dismissed" | "snoozed" | "completed";
        snoozeDays?: number;
        reason?: string;
      } = {}
    ) => {
      return request<{
        success: boolean;
        record: GuidanceDismissalRecord;
        summary: LifecycleWorkspaceSummary | null;
      }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/lifecycle/guidance/${encodeURIComponent(
          guidanceId
        )}/dismiss`,
        {
          method: "POST",
          body: JSON.stringify(payload),
        }
      );
    },

    applyHandoff: async (workspaceId: string, handoff: PendingPublicHandoff) => {
      return request<{
        success: boolean;
        applied: boolean;
        alreadyApplied?: boolean;
        savedEntityType?: string;
        savedEntityId?: string;
        culturePrefsUpdated: boolean;
        summary: LifecycleWorkspaceSummary | null;
      }>(`/api/workspaces/${encodeURIComponent(workspaceId)}/lifecycle/handoff`, {
        method: "POST",
        body: JSON.stringify({ handoff }),
      });
    },

    getMembershipDiscovery: async (workspaceId: string) => {
      return request<{ success: boolean; discovery: MembershipDiscoverySummary }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/membership-discovery`
      );
    },

    unsubscribeNotifications: async (workspaceId: string) => {
      return request<{ success: boolean; preferences: WorkspaceNotificationPreferences }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/notifications/unsubscribe`,
        { method: "POST" }
      );
    },

    getAdminOverview: async () => {
      return request<{ success: boolean; overview: AdminLifecycleOverview }>(
        "/api/admin/lifecycle/overview"
      );
    },

    runAdminEvaluateSweep: async (payload: {
      triggerRetentionAlerts?: boolean;
      workspaceIds?: string[];
    } = {}) => {
      return request<{
        success: boolean;
        sweep: {
          evaluated: number;
          transitions: number;
          retentionTriggered: number;
          retentionSuppressed: number;
        };
        overview: AdminLifecycleOverview;
      }>("/api/admin/lifecycle/evaluate", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },
  },

  artistArtwork: {
    getOverview: async (workspaceId: string) => {
      return request<{
        enabled: boolean;
        allowReferenceUpload: boolean;
        allowFreeTierGeneration: boolean;
        maxRefUploadsPerProject: number;
        capabilities: ArtworkProviderCapabilities;
        directions: IllustratedVisualDirection[];
        quota: ArtistArtworkQuotaSummary;
        projects: ArtistArtworkProject[];
        artistContextDefaults: {
          artistName: string;
          genre?: string;
          subgenre?: string;
          visualMood?: string;
          preferredImagery?: string;
          typographyCharacter?: string;
          thingsToAvoid: string[];
        };
        releases: Array<{
          id: string;
          title: string;
          type: string;
          genre: string;
          releaseDate: string;
          coverUrl?: string;
          coverStatus?: string;
          songStory?: string;
          status: string;
        }>;
      }>(`/api/workspaces/${encodeURIComponent(workspaceId)}/artist-artwork/overview`);
    },

    createProject: async (
      workspaceId: string,
      payload: {
        title?: string;
        releaseId?: string;
        visualDirectionId?: string;
        aspectRatio?: ArtworkAspectRatio;
        brief?: Partial<ArtistArtworkBrief>;
        typography?: Partial<ArtistArtworkTypographyConfig>;
      }
    ) => {
      return request<{ project: ArtistArtworkProject; quota: ArtistArtworkQuotaSummary }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/artist-artwork/projects`,
        { method: "POST", body: JSON.stringify(payload) }
      );
    },

    getProject: async (workspaceId: string, projectId: string) => {
      return request<{ project: ArtistArtworkProject; quota: ArtistArtworkQuotaSummary }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/artist-artwork/projects/${encodeURIComponent(projectId)}`
      );
    },

    updateProject: async (
      workspaceId: string,
      projectId: string,
      payload: {
        title?: string;
        releaseId?: string | null;
        visualDirectionId?: string;
        aspectRatio?: ArtworkAspectRatio;
        brief?: Partial<ArtistArtworkBrief>;
        typography?: Partial<ArtistArtworkTypographyConfig>;
        activeRevisionId?: string;
        status?: ArtistArtworkProject["status"];
      }
    ) => {
      return request<{ project: ArtistArtworkProject; quota: ArtistArtworkQuotaSummary }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/artist-artwork/projects/${encodeURIComponent(projectId)}`,
        { method: "PUT", body: JSON.stringify(payload) }
      );
    },

    deleteProject: async (
      workspaceId: string,
      projectId: string,
      options?: { archiveOnly?: boolean; forceDelete?: boolean }
    ) => {
      const qs = new URLSearchParams();
      if (options?.archiveOnly) qs.set("archiveOnly", "true");
      if (options?.forceDelete) qs.set("forceDelete", "true");
      const suffix = qs.toString() ? `?${qs.toString()}` : "";
      return request<{ success: boolean; archived?: boolean; project?: ArtistArtworkProject | null }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/artist-artwork/projects/${encodeURIComponent(projectId)}${suffix}`,
        { method: "DELETE" }
      );
    },

    uploadReference: async (
      workspaceId: string,
      projectId: string,
      payload: {
        dataUrl: string;
        fileName: string;
        purpose: "style" | "likeness" | "composition" | "palette";
        likenessConsentGranted: boolean;
      }
    ) => {
      return request<{ project: ArtistArtworkProject; reference: ArtistArtworkProject["references"][number] }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/artist-artwork/projects/${encodeURIComponent(projectId)}/references`,
        { method: "POST", body: JSON.stringify(payload) }
      );
    },

    deleteReference: async (workspaceId: string, projectId: string, refId: string) => {
      return request<{ success: boolean; project: ArtistArtworkProject }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/artist-artwork/projects/${encodeURIComponent(projectId)}/references/${encodeURIComponent(refId)}`,
        { method: "DELETE" }
      );
    },

    generateConcept: async (
      workspaceId: string,
      projectId: string,
      payload: {
        visualDirectionId?: string;
        aspectRatio?: ArtworkAspectRatio;
        artworkPurpose?: ArtworkPurpose;
        mood?: string;
        colorFocus?: string;
        colorPaletteId?: string;
        concept?: string;
        parentRevisionId?: string;
        revisionNotes?: string;
        adjustments?: {
          paletteShift?: string;
          sceneChange?: string;
          characterChange?: string;
          compositionChange?: string;
          lightingChange?: string;
          addRemoveElements?: string;
        };
      }
    ): Promise<{
      project: ArtistArtworkProject;
      revision?: ArtistArtworkRevision;
      quota: ArtistArtworkQuotaSummary;
    }> => {
      const token = getStoredToken();
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (token) headers["Authorization"] = `Bearer ${token}`;

      const response = await fetch(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/artist-artwork/projects/${encodeURIComponent(projectId)}/generate`,
        {
          method: "POST",
          headers,
          body: JSON.stringify(payload),
        }
      );
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        const err: any = new Error(data?.error || `HTTP Error ${response.status}`);
        err.code = data?.code;
        err.configured = data?.configured;
        err.status = response.status;
        err.project = data?.project;
        err.quota = data?.quota;
        throw err;
      }
      return data;
    },

    cancelGeneration: async (workspaceId: string, projectId: string) => {
      return request<{ success: boolean; project: ArtistArtworkProject }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/artist-artwork/projects/${encodeURIComponent(projectId)}/cancel`,
        { method: "POST" }
      );
    },

    approveRevision: async (workspaceId: string, projectId: string, revisionId: string) => {
      return request<{ project: ArtistArtworkProject; quota: ArtistArtworkQuotaSummary }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/artist-artwork/projects/${encodeURIComponent(projectId)}/approve`,
        { method: "POST", body: JSON.stringify({ revisionId }) }
      );
    },

    exportMaster: async (
      workspaceId: string,
      projectId: string,
      payload: {
        revisionId?: string;
        format: "png" | "jpeg";
        targetResolution: "native" | "3000x3000";
        cleanTextFree: boolean;
        typography?: Partial<ArtistArtworkTypographyConfig>;
      }
    ) => {
      return request<{
        exportRecord: ArtistArtworkExportRecord;
        fileName: string;
        mimeType: string;
        imageDataUrl: string;
        project: ArtistArtworkProject;
        quota: ArtistArtworkQuotaSummary;
      }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/artist-artwork/projects/${encodeURIComponent(projectId)}/export`,
        { method: "POST", body: JSON.stringify(payload) }
      );
    },

    saveToLibrary: async (
      workspaceId: string,
      projectId: string,
      payload: {
        revisionId?: string;
        name?: string;
        format?: "png" | "jpeg";
        targetResolution?: "native" | "3000x3000";
        cleanTextFree?: boolean;
        typography?: Partial<ArtistArtworkTypographyConfig>;
        applyToRelease?: boolean;
        releaseId?: string;
      }
    ) => {
      return request<{
        success: boolean;
        asset: Asset;
        release: Release | null;
        upscaled: boolean;
        nativeDimensions: string;
        exportedDimensions: string;
        project: ArtistArtworkProject;
        quota: ArtistArtworkQuotaSummary;
      }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/artist-artwork/projects/${encodeURIComponent(projectId)}/save-to-library`,
        { method: "POST", body: JSON.stringify(payload) }
      );
    },

    fetchAuthorizedImageBlobUrl: async (fileUrl: string, variant: ImageVariant = "full"): Promise<string> => {
      const targetUrl = variant === "full" ? fileUrl : withImageVariant(fileUrl, variant);
      return fetchCachedAuthorizedImageUrl(targetUrl, async (url) => {
        const token = getStoredToken();
        const headers: Record<string, string> = {};
        if (token) headers["Authorization"] = `Bearer ${token}`;
        const res = await fetch(url, { headers, credentials: "same-origin" });
        if (!res.ok) {
          throw new Error(`Unable to load private artwork image (${res.status})`);
        }
        return res.blob();
      });
    },
  },

  adminArtworkStudio: {
    getOverview: async () => {
      return request<AdminArtworkStudioOverview>("/api/admin/artwork-studio/overview");
    },

    updateConfig: async (payload: Partial<AdminArtworkStudioConfig>) => {
      return request<{
        success: boolean;
        config: AdminArtworkStudioConfig;
        capabilities: ArtworkProviderCapabilities;
      }>("/api/admin/artwork-studio/config", {
        method: "PUT",
        body: JSON.stringify(payload),
      });
    },

    createDirection: async (payload: Partial<IllustratedVisualDirection>) => {
      return request<{
        success: boolean;
        direction: IllustratedVisualDirection;
        directions: IllustratedVisualDirection[];
      }>("/api/admin/artwork-studio/directions", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    updateDirection: async (
      directionId: string,
      payload: Partial<IllustratedVisualDirection>
    ) => {
      return request<{
        success: boolean;
        direction: IllustratedVisualDirection;
        directions: IllustratedVisualDirection[];
      }>(`/api/admin/artwork-studio/directions/${encodeURIComponent(directionId)}`, {
        method: "PUT",
        body: JSON.stringify(payload),
      });
    },

    moderateRevision: async (
      projectId: string,
      revisionId: string,
      payload: { moderationStatus: "clear" | "flagged" | "approved"; moderationNote?: string }
    ) => {
      return request<{ success: boolean; project: ArtistArtworkProject | null }>(
        `/api/admin/artwork-studio/projects/${encodeURIComponent(projectId)}/revisions/${encodeURIComponent(revisionId)}/moderate`,
        { method: "POST", body: JSON.stringify(payload) }
      );
    },

    getCatalog: async () => {
      return request<{
        success: boolean;
        directions: IllustratedVisualDirection[];
        catalogTemplates: Array<{
          id: string;
          title: string;
          category: string;
          deliverableFormat: string;
          tierAccess: string;
          estimatedTurnaround: string;
          description: string;
          published?: boolean;
        }>;
      }>("/api/admin/artwork-studio/catalog");
    },

    updateCatalogItem: async (
      itemId: string,
      payload: {
        published?: boolean;
        tierAccess?: "free" | "pro";
        title?: string;
        description?: string;
        estimatedTurnaround?: string;
        deliverableFormat?: string;
      }
    ) => {
      return request<{
        success: boolean;
        item: any;
        catalogTemplates: Array<{
          id: string;
          title: string;
          category: string;
          deliverableFormat: string;
          tierAccess: string;
          estimatedTurnaround: string;
          description: string;
          published?: boolean;
        }>;
      }>(`/api/admin/artwork-studio/catalog/${encodeURIComponent(itemId)}`, {
        method: "PUT",
        body: JSON.stringify(payload),
      });
    },

    getWorkspaces: async () => {
      return request<{
        success: boolean;
        workspaces: Array<{
          id: string;
          name: string;
          artistName: string;
          genre: string;
          effectiveTier?: "free" | "pro" | "premier";
          evergreenAccess?: {
            engineApproved: boolean;
            approvedProductIds: string[];
            revokedProductIds: string[];
            notes?: string;
            updatedAt?: string;
            updatedBy?: string;
          };
          releaseCount: number;
          projectCount: number;
          releases: Array<{ id: string; title: string; releaseType: string; releaseDate: string; status: string; coverUrl?: string }>;
        }>;
      }>("/api/admin/artwork-studio/workspaces");
    },

    updateWorkspaceEvergreenAccess: async (
      workspaceId: string,
      payload: {
        engineApproved?: boolean;
        approvedProductIds?: string[];
        revokedProductIds?: string[];
        notes?: string;
      }
    ) => {
      return request<{
        success: boolean;
        workspaceId: string;
        evergreenAccess: {
          engineApproved: boolean;
          approvedProductIds: string[];
          revokedProductIds: string[];
          notes?: string;
          updatedAt?: string;
          updatedBy?: string;
        };
      }>(`/api/admin/artwork-studio/workspaces/${encodeURIComponent(workspaceId)}/evergreen-access`, {
        method: "PUT",
        body: JSON.stringify(payload),
      });
    },

    getWorkspaceOverview: async (workspaceId: string) => {
      return request<{
        enabled: boolean;
        allowReferenceUpload: boolean;
        allowFreeTierGeneration: boolean;
        maxRefUploadsPerProject: number;
        capabilities: ArtworkProviderCapabilities;
        directions: IllustratedVisualDirection[];
        quota: ArtistArtworkQuotaSummary;
        projects: ArtistArtworkProject[];
        artistContextDefaults: {
          artistName: string;
          genre?: string;
          subgenre?: string;
          visualMood?: string;
          preferredImagery?: string;
          typographyCharacter?: string;
          thingsToAvoid: string[];
        };
        releases: Array<{
          id: string;
          title: string;
          type: string;
          genre: string;
          releaseDate: string;
          coverUrl?: string;
          coverStatus?: string;
          songStory?: string;
          status: string;
        }>;
      }>(`/api/admin/artwork-studio/workspaces/${encodeURIComponent(workspaceId)}/overview`);
    },

    createProject: async (
      workspaceId: string,
      payload: {
        title?: string;
        releaseId?: string;
        visualDirectionId?: string;
        aspectRatio?: ArtworkAspectRatio;
        brief?: Partial<ArtistArtworkBrief>;
        typography?: Partial<ArtistArtworkTypographyConfig>;
      }
    ) => {
      return request<{ project: ArtistArtworkProject; quota: ArtistArtworkQuotaSummary }>(
        `/api/admin/artwork-studio/workspaces/${encodeURIComponent(workspaceId)}/projects`,
        { method: "POST", body: JSON.stringify(payload) }
      );
    },

    updateProject: async (
      workspaceId: string,
      projectId: string,
      payload: {
        title?: string;
        releaseId?: string | null;
        visualDirectionId?: string;
        aspectRatio?: ArtworkAspectRatio;
        brief?: Partial<ArtistArtworkBrief>;
        typography?: Partial<ArtistArtworkTypographyConfig>;
        activeRevisionId?: string;
        status?: ArtistArtworkProject["status"];
      }
    ) => {
      return request<{ project: ArtistArtworkProject; quota: ArtistArtworkQuotaSummary }>(
        `/api/admin/artwork-studio/workspaces/${encodeURIComponent(workspaceId)}/projects/${encodeURIComponent(projectId)}`,
        { method: "PUT", body: JSON.stringify(payload) }
      );
    },

    deleteProject: async (workspaceId: string, projectId: string, options?: { archiveOnly?: boolean; forceDelete?: boolean }) => {
      const qs = new URLSearchParams();
      if (options?.archiveOnly) qs.set("archiveOnly", "true");
      if (options?.forceDelete) qs.set("forceDelete", "true");
      const suffix = qs.toString() ? `?${qs.toString()}` : "";
      return request<{ success: boolean; archived?: boolean; project?: ArtistArtworkProject | null }>(
        `/api/admin/artwork-studio/workspaces/${encodeURIComponent(workspaceId)}/projects/${encodeURIComponent(projectId)}${suffix}`,
        { method: "DELETE" }
      );
    },

    uploadReference: async (
      workspaceId: string,
      projectId: string,
      payload: { dataUrl: string; fileName: string; purpose: "style" | "likeness" | "composition" | "palette"; likenessConsentGranted: boolean }
    ) => {
      return request<{ project: ArtistArtworkProject; reference: ArtistArtworkProject["references"][number] }>(
        `/api/admin/artwork-studio/workspaces/${encodeURIComponent(workspaceId)}/projects/${encodeURIComponent(projectId)}/references`,
        { method: "POST", body: JSON.stringify(payload) }
      );
    },

    deleteReference: async (workspaceId: string, projectId: string, refId: string) => {
      return request<{ success: boolean; project: ArtistArtworkProject }>(
        `/api/admin/artwork-studio/workspaces/${encodeURIComponent(workspaceId)}/projects/${encodeURIComponent(projectId)}/references/${encodeURIComponent(refId)}`,
        { method: "DELETE" }
      );
    },

    generateConcept: async (
      workspaceId: string,
      projectId: string,
      payload: {
        visualDirectionId?: string;
        aspectRatio?: ArtworkAspectRatio;
        artworkPurpose?: ArtworkPurpose;
        mood?: string;
        colorFocus?: string;
        colorPaletteId?: string;
        concept?: string;
        parentRevisionId?: string;
        revisionNotes?: string;
        adjustments?: Record<string, string | undefined>;
      }
    ) => {
      return request<{ project: ArtistArtworkProject; revision?: ArtistArtworkRevision; quota: ArtistArtworkQuotaSummary }>(
        `/api/admin/artwork-studio/workspaces/${encodeURIComponent(workspaceId)}/projects/${encodeURIComponent(projectId)}/generate`,
        { method: "POST", body: JSON.stringify(payload) }
      );
    },

    cancelGeneration: async (workspaceId: string, projectId: string) => {
      return request<{ success: boolean; project: ArtistArtworkProject }>(
        `/api/admin/artwork-studio/workspaces/${encodeURIComponent(workspaceId)}/projects/${encodeURIComponent(projectId)}/cancel`,
        { method: "POST" }
      );
    },

    approveRevision: async (workspaceId: string, projectId: string, revisionId: string) => {
      return request<{ project: ArtistArtworkProject; quota: ArtistArtworkQuotaSummary }>(
        `/api/admin/artwork-studio/workspaces/${encodeURIComponent(workspaceId)}/projects/${encodeURIComponent(projectId)}/approve`,
        { method: "POST", body: JSON.stringify({ revisionId }) }
      );
    },

    exportMaster: async (
      workspaceId: string,
      projectId: string,
      payload: { revisionId?: string; format: "png" | "jpeg"; targetResolution: "native" | "3000x3000"; cleanTextFree: boolean; typography?: Partial<ArtistArtworkTypographyConfig> }
    ) => {
      return request<{
        exportRecord: ArtistArtworkExportRecord;
        fileName: string;
        mimeType: string;
        imageDataUrl: string;
        project: ArtistArtworkProject;
        quota: ArtistArtworkQuotaSummary;
      }>(`/api/admin/artwork-studio/workspaces/${encodeURIComponent(workspaceId)}/projects/${encodeURIComponent(projectId)}/export`, {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    saveToLibrary: async (
      workspaceId: string,
      projectId: string,
      payload: { revisionId?: string; name?: string; format?: "png" | "jpeg"; targetResolution?: "native" | "3000x3000"; cleanTextFree?: boolean; typography?: Partial<ArtistArtworkTypographyConfig>; applyToRelease?: boolean; releaseId?: string }
    ) => {
      return request<{
        success: boolean;
        asset: Asset;
        release: Release | null;
        upscaled: boolean;
        nativeDimensions: string;
        exportedDimensions: string;
        project: ArtistArtworkProject;
        quota: ArtistArtworkQuotaSummary;
      }>(`/api/admin/artwork-studio/workspaces/${encodeURIComponent(workspaceId)}/projects/${encodeURIComponent(projectId)}/save-to-library`, {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    fetchAuthorizedImageBlobUrl: async (fileUrl: string, variant: ImageVariant = "full"): Promise<string> => {
      const targetUrl = variant === "full" ? fileUrl : withImageVariant(fileUrl, variant);
      return fetchCachedAuthorizedImageUrl(targetUrl, async (url) => {
        const token = getStoredToken();
        const headers: Record<string, string> = {};
        if (token) headers["Authorization"] = `Bearer ${token}`;
        const res = await fetch(url, { headers, credentials: "same-origin" });
        if (!res.ok) throw new Error(`Unable to load private artwork image (${res.status})`);
        return res.blob();
      });
    },
  },

  promotionDeliverables: {
    list: async (workspaceId: string, releaseId?: string) => {
      const qs = releaseId && releaseId !== "all" ? `?releaseId=${encodeURIComponent(releaseId)}` : "";
      return request<{
        success: boolean;
        items: Array<{
          id: string;
          sourceType: "production_deliverable" | "production_request" | "promotional_item" | "library_asset";
          title: string;
          category: string;
          format?: string;
          specs?: string;
          statusKey: "in_production" | "awaiting_review" | "revision_requested" | "approved" | "ready_to_download" | "completed";
          statusLabel: string;
          releaseId?: string;
          releaseTitle?: string;
          jobId?: string;
          deliverableId?: string;
          requestId?: string;
          catalogProductId?: string;
          versionNumber?: number;
          previewUrl?: string;
          downloadUrl?: string;
          canReview?: boolean;
          artistNotes?: string;
          platform?: string;
          scheduledDate?: string;
          hook?: string;
          copy?: string;
          cta?: string;
          publicationUrl?: string;
          updatedAt?: string;
        }>;
        promoPacks?: Array<
          ReleasePromoPack & {
            releaseId: string;
            releaseTitle: string;
            artistName: string;
            releaseDate: string;
            deliveredAt?: string;
          }
        >;
        releases: Array<{ id: string; title: string }>;
      }>(`/api/workspaces/${encodeURIComponent(workspaceId)}/promotion-deliverables${qs}`);
    },
  },

  adminContentEngine: {
    getWorkspaceItems: async (workspaceId: string) => {
      return request<{
        success: boolean;
        contentItems: ContentItem[];
        releases: Array<{ id: string; title: string; releaseDate: string; status: string }>;
      }>(`/api/admin/content-engine/workspaces/${encodeURIComponent(workspaceId)}/items`);
    },

    getContentGaps: async (workspaceId: string) => {
      return request<{
        gaps: any[];
        qualityIssues: any[];
        summary: { totalContent: number; scheduledCount: number; publishedCount: number; gapCount: number; qualityIssueCount: number };
      }>(`/api/admin/content-engine/workspaces/${encodeURIComponent(workspaceId)}/content-gaps`);
    },

    createItem: async (workspaceId: string, item: Partial<ContentItem>) => {
      return request<{ success: boolean; contentItem: ContentItem }>(
        `/api/admin/content-engine/workspaces/${encodeURIComponent(workspaceId)}/items`,
        { method: "POST", body: JSON.stringify(item) }
      );
    },

    updateItem: async (workspaceId: string, itemId: string, updates: Partial<ContentItem>) => {
      return request<{ success: boolean; contentItem: ContentItem }>(
        `/api/admin/content-engine/workspaces/${encodeURIComponent(workspaceId)}/items/${encodeURIComponent(itemId)}`,
        { method: "PUT", body: JSON.stringify(updates) }
      );
    },

    deleteItem: async (workspaceId: string, itemId: string) => {
      return request<{ success: boolean }>(
        `/api/admin/content-engine/workspaces/${encodeURIComponent(workspaceId)}/items/${encodeURIComponent(itemId)}`,
        { method: "DELETE" }
      );
    },

    generateOpportunityBatch: async (
      workspaceId: string,
      params: { stage?: string; releaseId?: string; platform?: string; count?: number }
    ) => {
      return request<{ success: boolean; suggestions: Partial<ContentItem>[] }>(
        `/api/admin/content-engine/workspaces/${encodeURIComponent(workspaceId)}/generate-opportunity-batch`,
        { method: "POST", body: JSON.stringify(params) }
      );
    },
  },

  goals: {
    list: async (workspaceId: string, filters?: { category?: string; status?: string }) => {
      const qs = new URLSearchParams();
      if (filters?.category) qs.set("category", filters.category);
      if (filters?.status) qs.set("status", filters.status);
      const q = qs.toString() ? `?${qs.toString()}` : "";
      return request<{ goals: WorkspaceGoal[] }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/analytics/goals${q}`
      );
    },
    create: async (workspaceId: string, payload: Partial<WorkspaceGoal> & { title: string }) => {
      return request<{ goal: WorkspaceGoal }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/analytics/goals`,
        {
          method: "POST",
          body: JSON.stringify(payload),
        }
      );
    },
    update: async (workspaceId: string, goalId: string, updates: Partial<WorkspaceGoal>) => {
      return request<{ goal: WorkspaceGoal }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/analytics/goals/${encodeURIComponent(goalId)}`,
        {
          method: "PUT",
          body: JSON.stringify(updates),
        }
      );
    },
    delete: async (workspaceId: string, goalId: string) => {
      return request<{ success: boolean }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/analytics/goals/${encodeURIComponent(goalId)}`,
        { method: "DELETE" }
      );
    },
  },

  growth: {
    getIntelligence: async (workspaceId: string) => {
      return request<{ success: boolean; intelligence: ArtistGrowthIntelligence }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/growth/intelligence`
      );
    },

    getOverview: async (workspaceId: string, enhance = false) => {
      const q = enhance ? "?enhance=true" : "";
      return request<{ success: boolean; overview: ArtistGrowthOverview }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/growth/overview${q}`
      );
    },

    setRecommendationStatus: async (
      workspaceId: string,
      recId: string,
      status: "active" | "snoozed" | "completed" | "dismissed",
      snoozedUntil?: string
    ) => {
      return request<{ success: boolean; state: any }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/growth/recommendations/${encodeURIComponent(recId)}/status`,
        { method: "POST", body: JSON.stringify({ status, ...(snoozedUntil ? { snoozedUntil } : {}) }) }
      );
    },

    updateNextAction: async (
      workspaceId: string,
      actionId: string,
      payload: {
        status?: "active" | "snoozed" | "dismissed" | "completed";
        action?: "reopen" | "snooze" | "dismiss" | "complete";
        snoozePreset?: "tomorrow" | "one_week" | "custom";
        snoozedUntil?: string;
      }
    ) => {
      return request<{ success: boolean; state: any; intelligence: ArtistGrowthIntelligence }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/growth/next-actions/${encodeURIComponent(actionId)}`,
        { method: "PUT", body: JSON.stringify(payload) }
      );
    },

    getAttribution: async (workspaceId: string) => {
      return request<{
        success: boolean;
        measuredEvents: {
          provenance: "measured";
          totalEvents: number;
          byEventType: Record<string, number>;
          topSources: Array<{ source: string; count: number }>;
          topCampaigns: Array<{ campaign: string; count: number }>;
          topPlatforms: Array<{ platform: string; count: number }>;
          advancedBreakdownLocked: boolean;
        };
        artistEnteredSummary: {
          provenance: "artist_entered";
          releases: {
            streamsEntered: number;
            preSavesEntered: number;
            playlistAddsEntered: number;
            sharesEntered: number;
          };
          content: {
            views: number;
            likes: number;
            saves: number;
            clicks: number;
            shares: number;
          };
        };
        audienceProvenance?: {
          identifiedConsentedSubscribers: { provenance: "keedohub_measured_subscriber"; count: number };
          anonymousFollowers: { provenance: "keedohub_measured_anonymous"; count: number };
          measuredPageVisitors30d: { provenance: "keedohub_measured_visitor_event"; count: number };
          smartLinkClicks30d: { provenance: "keedohub_measured_link_click"; count: number };
        };
        releaseComparisons?: import("../types").ReleasePerformanceComparisonItem[];
        unavailableExternalPlatforms?: Array<{
          platform: string;
          status: "unavailable";
          reason: string;
        }>;
      }>(`/api/workspaces/${encodeURIComponent(workspaceId)}/growth/attribution`);
    },

    importAttributionMetrics: async (
      workspaceId: string,
      payload: {
        releaseId: string;
        streamsEntered: number;
        preSavesEntered?: number;
        playlistAddsEntered?: number;
        sharesEntered?: number;
        notes?: string;
      }
    ) => {
      return request<{ success: boolean; release: Release }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/growth/attribution/import-csv`,
        { method: "POST", body: JSON.stringify(payload) }
      );
    },

    getIntegrations: async (workspaceId: string) => {
      return request<{ success: boolean; integrations: GrowthIntegrationStatus[] }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/growth/integrations`
      );
    },

    getCuratorDiscovery: async (
      workspaceId: string,
      params?: { q?: string; genre?: string; mood?: string }
    ) => {
      const qs = new URLSearchParams();
      if (params?.q) qs.set("q", params.q);
      if (params?.genre) qs.set("genre", params.genre);
      if (params?.mood) qs.set("mood", params.mood);
      const qStr = qs.toString() ? `?${qs.toString()}` : "";
      return request<{
        success: boolean;
        curators: Array<
          CuratorProfile & {
            playlistCount: number;
            playlists: Array<{
              id: string;
              slug: string;
              title: string;
              genres: string[];
              moodTags?: string[];
              playlistKind: string;
              sponsored?: boolean;
              sponsorLabel?: string;
              acceptingSubmissions?: boolean;
              verificationStatus?: string;
              lastCheckedAt?: string;
              officialDestinationUrl?: string;
            }>;
          }
        >;
        playlists: DiscoveryPlaylist[];
        editorialPlaylists: DiscoveryPlaylist[];
        sponsoredPlaylists: DiscoveryPlaylist[];
        nonGuaranteeNotice: string;
      }>(`/api/workspaces/${encodeURIComponent(workspaceId)}/discovery/curators-playlists${qStr}`);
    },

    discoverCollaborators: async (
      workspaceId: string,
      params?: { q?: string; genre?: string; role?: string; location?: string }
    ) => {
      const qs = new URLSearchParams();
      if (params?.q) qs.set("q", params.q);
      if (params?.genre) qs.set("genre", params.genre);
      if (params?.role) qs.set("role", params.role);
      if (params?.location) qs.set("location", params.location);
      const qStr = qs.toString() ? `?${qs.toString()}` : "";
      return request<{
        success: boolean;
        collaborators: Array<{
          workspaceId: string;
          slug: string;
          name: string;
          genre: string;
          subgenre?: string;
          location?: string;
          collaborationRoles: string[];
          collaborationNote?: string;
          followerCount: number;
          connectionStatus?: "pending" | "accepted" | "declined" | "withdrawn" | null;
          connectionRequestId?: string | null;
        }>;
      }>(`/api/workspaces/${encodeURIComponent(workspaceId)}/collaborations/discover${qStr}`);
    },

    listCollabRequests: async (workspaceId: string) => {
      return request<{
        success: boolean;
        incoming: import("../types").CollaborationRequestItem[];
        outgoing: import("../types").CollaborationRequestItem[];
      }>(`/api/workspaces/${encodeURIComponent(workspaceId)}/collaborations/requests`);
    },

    sendCollabRequest: async (
      workspaceId: string,
      payload: {
        recipientWorkspaceId: string;
        collaborationType: string;
        projectTitle?: string;
        message: string;
        releaseId?: string;
        sharedContact?: string;
      }
    ) => {
      return request<{
        success: boolean;
        request: import("../types").CollaborationRequestItem;
      }>(`/api/workspaces/${encodeURIComponent(workspaceId)}/collaborations/requests`, {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    respondCollabRequest: async (
      workspaceId: string,
      requestId: string,
      payload: {
        action: "accept" | "decline" | "withdraw";
        responseNote?: string;
        sharedContact?: string;
      }
    ) => {
      return request<{
        success: boolean;
        request: import("../types").CollaborationRequestItem;
      }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/collaborations/requests/${encodeURIComponent(requestId)}/respond`,
        { method: "POST", body: JSON.stringify(payload) }
      );
    },
  },

  fans: {
    list: async (
      workspaceId: string,
      params?: { tag?: string; search?: string; includeUnsubscribed?: boolean }
    ) => {
      const qs = new URLSearchParams();
      if (params?.tag) qs.set("tag", params.tag);
      if (params?.search) qs.set("search", params.search);
      if (params?.includeUnsubscribed) qs.set("includeUnsubscribed", "true");
      const qStr = qs.toString() ? `?${qs.toString()}` : "";
      return request<{
        success: boolean;
        fans: ArtistFan[];
        totalActive: number;
        totalUnsubscribed: number;
        followerCount: number;
        distinctTags?: Array<{ tag: string; count: number }>;
        sourceBreakdown?: Array<{ source: string; count: number }>;
        audienceProvenance?: {
          identifiedConsentedSubscribers: number;
          anonymousFollowers: number;
          measuredPageVisitors30d: number;
          measuredSmartLinkClicks30d: number;
          unavailableExternalPlatforms: Array<{ platform: string; reason: string }>;
        };
        freeLimit: number;
        hasPaidEntitlement: boolean;
      }>(`/api/workspaces/${encodeURIComponent(workspaceId)}/fans${qStr}`);
    },

    create: async (workspaceId: string, payload: Partial<ArtistFan>) => {
      return request<{ success: boolean; fan: ArtistFan }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/fans`,
        { method: "POST", body: JSON.stringify(payload) }
      );
    },

    update: async (workspaceId: string, fanId: string, payload: Partial<ArtistFan>) => {
      return request<{ success: boolean; fan: ArtistFan }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/fans/${encodeURIComponent(fanId)}`,
        { method: "PATCH", body: JSON.stringify(payload) }
      );
    },

    remove: async (workspaceId: string, fanId: string) => {
      return request<{ success: boolean }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/fans/${encodeURIComponent(fanId)}`,
        { method: "DELETE" }
      );
    },

    exportCsv: async (workspaceId: string): Promise<string> => {
      const token = getStoredToken();
      const res = await fetch(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/fans/export`,
        { headers: token ? { Authorization: `Bearer ${token}` } : {} }
      );
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err?.error || `Export failed (${res.status})`);
      }
      return res.text();
    },

    sendReleaseAlert: async (
      workspaceId: string,
      payload: { subject: string; message: string; releaseId?: string; tagFilter?: string }
    ) => {
      return request<{
        success: boolean;
        queuedCount: number;
        batchId: string;
        deliveryNote: string;
      }>(`/api/workspaces/${encodeURIComponent(workspaceId)}/fans/release-alert`, {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },
  },

  playlists: {
    list: async (workspaceId: string) => {
      return request<{ success: boolean; playlists: DiscoveryPlaylist[] }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/playlists`
      );
    },

    create: async (workspaceId: string, payload: Partial<DiscoveryPlaylist>) => {
      return request<{ success: boolean; playlist: DiscoveryPlaylist }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/playlists`,
        { method: "POST", body: JSON.stringify(payload) }
      );
    },

    update: async (workspaceId: string, playlistId: string, payload: Partial<DiscoveryPlaylist>) => {
      return request<{ success: boolean; playlist: DiscoveryPlaylist }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/playlists/${encodeURIComponent(playlistId)}`,
        { method: "PUT", body: JSON.stringify(payload) }
      );
    },

    remove: async (workspaceId: string, playlistId: string) => {
      return request<{ success: boolean }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/playlists/${encodeURIComponent(playlistId)}`,
        { method: "DELETE" }
      );
    },

    listSubmissions: async (workspaceId: string) => {
      return request<{
        success: boolean;
        submissions: PlaylistSubmission[];
        quota: { usedThisMonth: number; monthlyLimit: number | null; hasPaidEntitlement: boolean };
      }>(`/api/workspaces/${encodeURIComponent(workspaceId)}/playlist-submissions`);
    },

    submitTrack: async (
      workspaceId: string,
      payload: {
        playlistId: string;
        trackTitle: string;
        releaseId?: string;
        listenUrl?: string;
        genre?: string;
        pitchNote?: string;
      }
    ) => {
      return request<{ success: boolean; submission: PlaylistSubmission }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/playlist-submissions`,
        { method: "POST", body: JSON.stringify(payload) }
      );
    },
  },

  curators: {
    getMyProfile: async () => {
      return request<{ success: boolean; profile: CuratorProfile | null }>("/api/curators/profile");
    },

    saveMyProfile: async (payload: Partial<CuratorProfile>) => {
      return request<{ success: boolean; profile: CuratorProfile }>("/api/curators/profile", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    listInboxSubmissions: async () => {
      return request<{
        success: boolean;
        curatorProfile: CuratorProfile | null;
        submissions: PlaylistSubmission[];
      }>("/api/curator/submissions");
    },

    decideSubmission: async (
      submissionId: string,
      payload: { status: "under_review" | "accepted" | "declined"; feedbackNote?: string }
    ) => {
      return request<{ success: boolean; submission: PlaylistSubmission; playlist?: DiscoveryPlaylist }>(
        `/api/curator/submissions/${encodeURIComponent(submissionId)}/decision`,
        { method: "PUT", body: JSON.stringify(payload) }
      );
    },
  },

  opportunities: {
    list: async (workspaceId: string, params?: { type?: string; q?: string; includeExpired?: boolean }) => {
      const qs = new URLSearchParams();
      if (params?.type && params.type !== "all") qs.set("type", params.type);
      if (params?.q) qs.set("q", params.q);
      if (params?.includeExpired) qs.set("includeExpired", "true");
      const qStr = qs.toString() ? `?${qs.toString()}` : "";
      return request<{
        success: boolean;
        opportunities: ArtistOpportunityItem[];
        readiness: { hasBio: boolean; hasRelease: boolean; hasAssets: boolean };
      }>(`/api/workspaces/${encodeURIComponent(workspaceId)}/opportunities${qStr}`);
    },

    updateApplication: async (
      workspaceId: string,
      oppId: string,
      payload: {
        status: "saved" | "applied" | "shortlisted" | "rejected" | "archived" | "declined";
        note?: string;
        notes?: string;
        releaseId?: string;
        followUpDate?: string;
        outcomeSummary?: string;
      }
    ) => {
      return request<{ success: boolean; application: any }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/opportunities/${encodeURIComponent(oppId)}/application`,
        { method: "POST", body: JSON.stringify(payload) }
      );
    },

    reportConcern: async (
      workspaceId: string,
      payload: {
        targetType: "opportunity" | "playlist" | "curator" | "artist_page" | "artist" | "submission" | "collaboration" | "collaborator";
        targetId: string;
        targetTitle?: string;
        targetLabel?: string;
        reason: string;
        details?: string;
      }
    ) => {
      return request<{ success: boolean; report: ModerationReportItem }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/moderation/report`,
        { method: "POST", body: JSON.stringify(payload) }
      );
    },
  },

  publicDiscovery: {
    discover: async (params?: { q?: string; genre?: string; mood?: string; type?: string }) => {
      const qs = new URLSearchParams();
      if (params?.q) qs.set("q", params.q);
      if (params?.genre) qs.set("genre", params.genre);
      if (params?.mood) qs.set("mood", params.mood);
      if (params?.type) qs.set("type", params.type);
      const qStr = qs.toString() ? `?${qs.toString()}` : "";
      return request<{
        success: boolean;
        artists: any[];
        releases: any[];
        playlists: DiscoveryPlaylist[];
        editorialPlaylists: DiscoveryPlaylist[];
        sponsoredPlaylists: DiscoveryPlaylist[];
      }>(`/api/public/discovery${qStr}`);
    },

    getCurators: async () => {
      return request<{ success: boolean; curators: any[] }>("/api/public/curators");
    },

    getPlaylist: async (slugOrId: string) => {
      return request<{ success: boolean; playlist: DiscoveryPlaylist }>(
        `/api/public/playlists/${encodeURIComponent(slugOrId)}`
      );
    },

    getArtistFollowState: async (slug: string, visitorKey?: string) => {
      const qs = visitorKey ? `?visitorKey=${encodeURIComponent(visitorKey)}` : "";
      return request<{ success: boolean; followerCount: number; following: boolean }>(
        `/api/public/artists/${encodeURIComponent(slug)}/follow-state${qs}`
      );
    },

    toggleArtistFollow: async (slug: string, visitorKey?: string) => {
      return request<{ success: boolean; followerCount: number; following: boolean }>(
        `/api/public/artists/${encodeURIComponent(slug)}/follow`,
        { method: "POST", body: JSON.stringify({ visitorKey }) }
      );
    },

    subscribeFan: async (
      slug: string,
      payload: {
        email: string;
        name?: string;
        city?: string;
        country?: string;
        phone?: string;
        consentMarketing: boolean;
        consentSms?: boolean;
        releaseId?: string;
        releaseTitle?: string;
        utmSource?: string;
        utmMedium?: string;
        utmCampaign?: string;
      }
    ) => {
      return request<{ success: boolean; fanId: string; message: string }>(
        `/api/public/artists/${encodeURIComponent(slug)}/fans`,
        { method: "POST", body: JSON.stringify(payload) }
      );
    },

    trackEvent: async (payload: {
      targetType: "artist" | "release" | "playlist";
      targetSlug?: string;
      targetId?: string;
      eventType:
        | "page_view"
        | "artist_page_view"
        | "release_page_view"
        | "smart_link_click"
        | "presave_click"
        | "artist_follow"
        | "fan_signup"
        | "playlist_click"
        | "playlist_view";
      platform?: string;
      utmSource?: string;
      utmMedium?: string;
      utmCampaign?: string;
    }) => {
      return request<{ success: boolean; eventId: string }>("/api/public/growth/track", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    reportConcern: async (payload: {
      targetType: "opportunity" | "playlist" | "curator" | "artist_page" | "artist" | "submission" | "collaboration" | "collaborator";
      targetId: string;
      targetTitle?: string;
      reason: string;
      details?: string;
    }) => {
      return request<{ success: boolean; reportId: string }>("/api/public/moderation/report", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },
  },

  adminGrowth: {
    getOverview: async () => {
      return request<{
        success: boolean;
        config: {
          freeMaxFans: number;
          freeMonthlySubmissions: number;
          requireCuratorVerification: boolean;
          autoPublishVerifiedOpportunities: boolean;
        };
        opportunities: ArtistOpportunityItem[];
        curators: CuratorProfile[];
        playlists: DiscoveryPlaylist[];
        submissions: PlaylistSubmission[];
        reports: ModerationReportItem[];
      }>("/api/admin/growth/overview");
    },

    createOpportunity: async (payload: Partial<ArtistOpportunityItem>) => {
      return request<{ success: boolean; opportunity: ArtistOpportunityItem }>(
        "/api/admin/growth/opportunities",
        { method: "POST", body: JSON.stringify(payload) }
      );
    },

    updateOpportunity: async (id: string, payload: Partial<ArtistOpportunityItem>) => {
      return request<{ success: boolean; opportunity: ArtistOpportunityItem }>(
        `/api/admin/growth/opportunities/${encodeURIComponent(id)}`,
        { method: "PATCH", body: JSON.stringify(payload) }
      );
    },

    deleteOpportunity: async (id: string) => {
      return request<{ success: boolean }>(
        `/api/admin/growth/opportunities/${encodeURIComponent(id)}`,
        { method: "DELETE" }
      );
    },

    getHealth: async () => {
      return request<{
        success: boolean;
        health: {
          opportunities: {
            total: number;
            published: number;
            verified: number;
            pendingReview: number;
            expiredPublished: number;
          };
          curators: {
            total: number;
            verified: number;
            pendingReview: number;
            flaggedOrSuspended: number;
            staleVerificationCount: number;
          };
          playlists: {
            total: number;
            active: number;
            editorial: number;
            sponsored: number;
            hidden: number;
          };
          moderation: {
            openReports: number;
            totalReports: number;
          };
          collaborations: {
            pendingRequests: number;
            acceptedRequests: number;
            totalRequests: number;
          };
          attribution: {
            events30d: number;
            consentedFansTotal: number;
          };
          warnings: string[];
        };
      }>("/api/admin/growth/health");
    },

    verifyOpportunity: async (
      id: string,
      verified: boolean,
      status?: string,
      extras?: {
        verificationStatus?: "verified" | "pending_review" | "unverified" | "inactive" | "flagged" | "archived";
        sourceName?: string;
      }
    ) => {
      return request<{ success: boolean; opportunity: ArtistOpportunityItem }>(
        `/api/admin/growth/opportunities/${encodeURIComponent(id)}/verify`,
        { method: "POST", body: JSON.stringify({ verified, status, ...(extras || {}) }) }
      );
    },

    verifyCurator: async (
      curatorId: string,
      payload: {
        verified?: boolean;
        verificationStatus?: "pending" | "pending_review" | "verified" | "suspended" | "unverified" | "inactive" | "flagged";
        featured?: boolean;
        verificationNote?: string;
        verificationNotes?: string;
        officialSubmissionUrl?: string;
        contactRequirement?: string;
      }
    ) => {
      return request<{ success: boolean; curator: CuratorProfile }>(
        `/api/admin/growth/curators/${encodeURIComponent(curatorId)}/verify`,
        { method: "POST", body: JSON.stringify(payload) }
      );
    },

    moderatePlaylist: async (
      playlistId: string,
      payload: {
        playlistKind?: "artist_curated" | "curator_editorial" | "keedohub_editorial";
        featured?: boolean;
        sponsored?: boolean;
        isEditorial?: boolean;
        isFeatured?: boolean;
        isSponsored?: boolean;
        sponsorLabel?: string;
        status?: "active" | "hidden" | "archived";
        verificationStatus?: "verified" | "pending_review" | "unverified" | "inactive" | "flagged";
      }
    ) => {
      return request<{ success: boolean; playlist: DiscoveryPlaylist }>(
        `/api/admin/growth/playlists/${encodeURIComponent(playlistId)}`,
        { method: "PATCH", body: JSON.stringify(payload) }
      );
    },

    createEditorialPlaylist: async (payload: {
      title: string;
      description?: string;
      genres?: string[] | string;
      coverUrl?: string;
      externalUrl?: string;
      curatorName?: string;
      acceptingSubmissions?: boolean;
      featured?: boolean;
    }) => {
      return request<{ success: boolean; playlist: DiscoveryPlaylist }>(
        "/api/admin/growth/playlists",
        { method: "POST", body: JSON.stringify(payload) }
      );
    },

    resolveReport: async (
      reportId: string,
      payload: {
        status: "action_taken" | "resolved_action_taken" | "reviewed" | "dismissed";
        resolutionNote?: string;
        hideTarget?: boolean;
      }
    ) => {
      return request<{ success: boolean; report: ModerationReportItem }>(
        `/api/admin/growth/reports/${encodeURIComponent(reportId)}/resolve`,
        { method: "POST", body: JSON.stringify(payload) }
      );
    },

    updateConfig: async (payload: {
      freeMaxFans?: number;
      freeMonthlySubmissions?: number;
      requireCuratorVerification?: boolean;
      autoPublishVerifiedOpportunities?: boolean;
    }) => {
      return request<{ success: boolean; config: any }>("/api/admin/growth/config", {
        method: "PUT",
        body: JSON.stringify(payload),
      });
    },

    getAnnouncements: async () => {
      return request<{ success: boolean; announcements: FeedAnnouncementItem[] }>(
        "/api/admin/growth/announcements"
      );
    },

    upsertAnnouncement: async (payload: Partial<FeedAnnouncementItem> & { title: string; summary: string }) => {
      return request<{ success: boolean; announcement: FeedAnnouncementItem }>(
        "/api/admin/growth/announcements",
        {
          method: "POST",
          body: JSON.stringify(payload),
        }
      );
    },

    deleteAnnouncement: async (announcementId: string) => {
      return request<{ success: boolean }>(
        `/api/admin/growth/announcements/${encodeURIComponent(announcementId)}`,
        { method: "DELETE" }
      );
    },
  },

  experience: {
    getCareerJourney: async (workspaceId: string) => {
      return request<{ success: boolean; journey: ArtistCareerJourney }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/career-journey`
      );
    },

    getFeed: async (
      workspaceId: string,
      params?: { category?: ArtistFeedCategory | "all"; includeDismissed?: boolean }
    ) => {
      const sp = new URLSearchParams();
      if (params?.category && params.category !== "all") sp.set("category", params.category);
      if (params?.includeDismissed) sp.set("includeDismissed", "true");
      const qs = sp.toString();
      return request<{ success: boolean; feed: ArtistFeedResponse }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/feed${qs ? `?${qs}` : ""}`
      );
    },

    dismissFeedItem: async (
      workspaceId: string,
      itemId: string,
      action: "dismissed" | "snoozed" | "restore" = "dismissed",
      snoozeDays?: number
    ) => {
      return request<{ success: boolean; itemId: string }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/feed/${encodeURIComponent(itemId)}/dismiss`,
        {
          method: "POST",
          body: JSON.stringify({ action, snoozeDays }),
        }
      );
    },

    toggleSaveFeedItem: async (workspaceId: string, itemId: string, saved?: boolean) => {
      return request<{ success: boolean; itemId: string; saved: boolean; savedIds: string[] }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/feed/${encodeURIComponent(itemId)}/save`,
        {
          method: "POST",
          body: JSON.stringify({ saved }),
        }
      );
    },

    evaluateReturnNudges: async (workspaceId: string) => {
      return request<{ success: boolean; createdCount: number; suppressedReason?: string; notifications: NotificationItem[] }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/notifications/evaluate-return`,
        { method: "POST" }
      );
    },
  },

  connectedMusic: {
    getDashboard: async (workspaceId: string) => {
      return request<{ success: boolean } & ConnectedMusicDashboardState>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/connected-music`
      );
    },

    startOAuth: async (workspaceId: string, provider: "spotify" | "youtube_music", scopes?: string[]) => {
      return request<{
        success: boolean;
        provider: MusicProviderId;
        authorizeUrl: string;
        redirectUri: string;
        expiresAt: string;
      }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/connected-music/${encodeURIComponent(provider)}/oauth/start`,
        {
          method: "POST",
          body: JSON.stringify(scopes ? { scopes } : {}),
        }
      );
    },

    getAppleMusicKitConfig: async (workspaceId: string) => {
      return request<{
        success: boolean;
        developerToken: string;
        expiresAt: string;
        storefront: string;
        appName: string;
      }>(`/api/workspaces/${encodeURIComponent(workspaceId)}/connected-music/apple_music/musickit-config`);
    },

    completeAppleMusicKit: async (
      workspaceId: string,
      payload: { musicUserToken: string; storefront?: string; developerTokenExpiresAt?: string }
    ) => {
      return request<{ success: boolean; connection: ConnectedMusicConnectionView }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/connected-music/apple_music/musickit-complete`,
        {
          method: "POST",
          body: JSON.stringify(payload),
        }
      );
    },

    disconnect: async (workspaceId: string, provider: MusicProviderId) => {
      return request<{ success: boolean; connection: ConnectedMusicConnectionView }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/connected-music/${encodeURIComponent(provider)}/disconnect`,
        { method: "POST" }
      );
    },

    verify: async (workspaceId: string, provider: MusicProviderId) => {
      return request<{ success: boolean; connection: ConnectedMusicConnectionView }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/connected-music/${encodeURIComponent(provider)}/verify`,
        { method: "POST" }
      );
    },

    searchCatalog: async (
      workspaceId: string,
      provider: MusicProviderId,
      query: string,
      kind: "track" | "album" | "artist" = "track"
    ) => {
      const sp = new URLSearchParams({ q: query, kind });
      return request<{ success: boolean; provider: MusicProviderId; items: ConnectedMusicCatalogItem[] }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/connected-music/${encodeURIComponent(provider)}/search?${sp.toString()}`
      );
    },

    createPlaylist: async (
      workspaceId: string,
      provider: MusicProviderId,
      payload: {
        title: string;
        description?: string;
        isPublic?: boolean;
        privacyStatus?: import('../types').PlaylistPrivacyStatus;
        itemIds?: string[];
      }
    ) => {
      return request<{
        success: boolean;
        playlist: {
          provider: MusicProviderId;
          playlistId: string;
          title: string;
          description?: string;
          url?: string;
          isPublic: boolean;
          privacyStatus?: import('../types').PlaylistPrivacyStatus;
          addedCount: number;
        };
      }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/connected-music/${encodeURIComponent(provider)}/playlists`,
        {
          method: "POST",
          body: JSON.stringify(payload),
        }
      );
    },

    attachReleaseDestination: async (
      workspaceId: string,
      releaseId: string,
      payload: {
        platform: ReleaseDestinationPlatform;
        url: string;
        source?: "artist_supplied" | "provider_verified";
        externalId?: string;
        titleMatched?: string;
      }
    ) => {
      return request<{ success: boolean; release: Release }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/connected-music/releases/${encodeURIComponent(releaseId)}/attach-destination`,
        {
          method: "POST",
          body: JSON.stringify(payload),
        }
      );
    },

    generateReleaseCampaignDrafts: async (workspaceId: string, releaseId: string) => {
      return request<{ success: boolean; drafts: ContentItem[] }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/connected-music/releases/${encodeURIComponent(releaseId)}/campaign-drafts`,
        { method: "POST" }
      );
    },
  },

  musicIntelligence: {
    getSummary: async (workspaceId: string) => {
      return request<{ success: boolean } & MusicIntelligenceWorkspaceSummary>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/music-intelligence/summary`
      );
    },

    matchArtist: async (
      workspaceId: string,
      payload?: { providers?: MusicProviderId[]; forceRefresh?: boolean }
    ) => {
      return request<{
        success: boolean;
        identities: MusicIntelligenceIdentityView[];
        notices: Array<{ provider: MusicProviderId; message: string; code?: string }>;
        staleFallbackUsed: boolean;
      }>(`/api/workspaces/${encodeURIComponent(workspaceId)}/music-intelligence/artist-match`, {
        method: "POST",
        body: JSON.stringify(payload || {}),
      });
    },

    respondIdentity: async (
      workspaceId: string,
      provider: MusicProviderId,
      payload: { action: "confirm" | "flag_mismatch"; reason?: string }
    ) => {
      return request<{ success: boolean; identity: MusicIntelligenceIdentityView }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/music-intelligence/identities/${encodeURIComponent(provider)}/respond`,
        {
          method: "POST",
          body: JSON.stringify(payload),
        }
      );
    },

    getReleaseReport: async (workspaceId: string, releaseId: string) => {
      return request<{ success: boolean; report: ReleaseIntelligenceReport }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/music-intelligence/releases/${encodeURIComponent(releaseId)}`
      );
    },

    verifyReleaseLinks: async (
      workspaceId: string,
      releaseId: string,
      payload?: { forceRefresh?: boolean }
    ) => {
      return request<{ success: boolean; report: ReleaseIntelligenceReport }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/music-intelligence/releases/${encodeURIComponent(releaseId)}/verify-links`,
        {
          method: "POST",
          body: JSON.stringify(payload || {}),
        }
      );
    },

    applyReleaseSuggestions: async (
      workspaceId: string,
      releaseId: string,
      payload: {
        links?: Array<{
          platform: ReleaseDestinationPlatform;
          url: string;
          externalId?: string;
          titleMatched?: string;
          source?: "artist_supplied" | "provider_verified";
        }>;
        metadata?: { isrc?: string; upc?: string; releaseDate?: string };
      }
    ) => {
      return request<{
        success: boolean;
        release: Release;
        appliedFields: string[];
        report: ReleaseIntelligenceReport;
      }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/music-intelligence/releases/${encodeURIComponent(releaseId)}/apply`,
        {
          method: "POST",
          body: JSON.stringify(payload),
        }
      );
    },

    discoverPlaylists: async (
      workspaceId: string,
      params: {
        q?: string;
        genre?: string;
        releaseId?: string;
        playlistUrl?: string;
        provider?: MusicProviderId | "all";
      }
    ) => {
      const sp = new URLSearchParams();
      if (params.q) sp.set("q", params.q);
      if (params.genre) sp.set("genre", params.genre);
      if (params.releaseId) sp.set("releaseId", params.releaseId);
      if (params.playlistUrl) sp.set("playlistUrl", params.playlistUrl);
      if (params.provider) sp.set("provider", params.provider);
      return request<{
        success: boolean;
        results: MusicIntelligencePlaylistResult[];
        notices: Array<{ provider: MusicProviderId; message: string; code?: string }>;
        disclaimer: string;
      }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/music-intelligence/playlists/discover?${sp.toString()}`
      );
    },
  },

  khSessions: {
    getPublicEpisodes: async () => {
      return request<{
        success: boolean;
        episodes: import("../types").PublicKhSessionEpisode[];
        total: number;
        hostSummary: {
          characterName: string;
          roleLabel: string;
          approvalStatus: "pending_reference" | "reference_submitted" | "approved";
          approvedCharacterUrl?: string;
        };
      }>("/api/public/culture/sessions");
    },

    getPublicEpisode: async (slug: string) => {
      return request<{
        success: boolean;
        episode: import("../types").PublicKhSessionEpisode;
        linkedArtist: { stageName: string; slug: string; location?: string; genre?: string; avatarUrl?: string } | null;
        associatedReleases: Array<{ id: string; title: string; releaseType?: string; releaseDate?: string; slug: string; coverUrl?: string }>;
      }>(`/api/public/culture/sessions/${encodeURIComponent(slug)}`);
    },

    getWorkspaceOverview: async (workspaceId: string) => {
      return request<{
        success: boolean;
        stories: Array<{
          id: string;
          slug: string;
          title: string;
          pillarLabel: string;
          editorialKind: string;
          editorialStage?: string;
          announcementState?: string;
          status: string;
          editorialSelected: boolean;
          publishedAt: string;
          sourceReleaseId?: string;
          releaseSlug?: string;
          artistSlug?: string;
          updatedAt: string;
        }>;
        episodes: Array<{
          id: string;
          slug: string;
          episodeNumber?: number;
          title: string;
          subtitle?: string;
          description: string;
          productionStage: string;
          stageLabel: string;
          status: string;
          invitationResponse?: "accepted" | "declined";
          invitationNote?: string;
          scheduledFor?: string;
          interviewQuestions: string[];
          transcriptNotes?: string;
          transcriptApprovedByArtist: boolean;
          artistReviewStatus: "not_requested" | "pending" | "approved" | "revision_requested";
          artistReviewNotes?: string;
          artistCharacterId?: string;
          coverImageUrl?: string;
          publishedVideoUrl?: string;
          publishedAt?: string;
          updatedAt: string;
        }>;
        characters: import("../types").KhSessionCharacterRecord[];
        capabilities: import("../types").KhSessionCapabilityReport;
      }>(`/api/workspaces/${encodeURIComponent(workspaceId)}/culture/overview`);
    },

    respondToInvitation: async (workspaceId: string, episodeId: string, payload: { decision: "accept" | "decline"; note?: string }) => {
      return request<{ success: boolean; episode: import("../types").KhSessionEpisodeRecord }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/culture/sessions/${encodeURIComponent(episodeId)}/respond`,
        { method: "POST", body: JSON.stringify(payload) }
      );
    },

    submitEpisodeReview: async (
      workspaceId: string,
      episodeId: string,
      payload: { decision: "approve" | "request_revision"; notes?: string; approveTranscript?: boolean }
    ) => {
      return request<{ success: boolean; episode: import("../types").KhSessionEpisodeRecord }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/culture/sessions/${encodeURIComponent(episodeId)}/review`,
        { method: "POST", body: JSON.stringify(payload) }
      );
    },

    submitCharacterReference: async (
      workspaceId: string,
      payload: { characterLabel: string; referenceImageUrls: string[]; referenceNotes?: string }
    ) => {
      return request<{ success: boolean; character: import("../types").KhSessionCharacterRecord }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/culture/characters`,
        { method: "POST", body: JSON.stringify(payload) }
      );
    },

    decideCharacter: async (
      workspaceId: string,
      characterId: string,
      payload: {
        decision: "approve" | "request_revision" | "revoke";
        note?: string;
        likenessPermissionGranted?: boolean;
        likenessPermissionScope?: string;
      }
    ) => {
      return request<{ success: boolean; character: import("../types").KhSessionCharacterRecord }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/culture/characters/${encodeURIComponent(characterId)}/decision`,
        { method: "POST", body: JSON.stringify(payload) }
      );
    },

    adminGetOverview: async () => {
      return request<{
        success: boolean;
        hostConfig: import("../types").KhSessionHostConfig;
        episodes: import("../types").KhSessionEpisodeRecord[];
        characters: import("../types").KhSessionCharacterRecord[];
        stages: Array<{ id: string; label: string }>;
        capabilities: import("../types").KhSessionCapabilityReport;
      }>("/api/admin/culture/sessions/overview");
    },

    adminUpdateHost: async (patch: Partial<import("../types").KhSessionHostConfig>) => {
      return request<{ success: boolean; hostConfig: import("../types").KhSessionHostConfig }>(
        "/api/admin/culture/sessions/host",
        { method: "PUT", body: JSON.stringify(patch) }
      );
    },

    adminCreateEpisode: async (payload: {
      workspaceId: string;
      title: string;
      subtitle?: string;
      description: string;
      episodeNumber?: number;
      releaseId?: string;
      scheduledFor?: string;
      invitationNote?: string;
      interviewQuestions?: string[];
      usesHostCharacter?: boolean;
    }) => {
      return request<{ success: boolean; episode: import("../types").KhSessionEpisodeRecord }>(
        "/api/admin/culture/sessions/episodes",
        { method: "POST", body: JSON.stringify(payload) }
      );
    },

    adminUpdateEpisode: async (episodeId: string, patch: Record<string, any>) => {
      return request<{ success: boolean; episode: import("../types").KhSessionEpisodeRecord }>(
        `/api/admin/culture/sessions/episodes/${encodeURIComponent(episodeId)}`,
        { method: "PUT", body: JSON.stringify(patch) }
      );
    },

    adminTransitionStage: async (episodeId: string, stage: string, note?: string) => {
      return request<{ success: boolean; episode: import("../types").KhSessionEpisodeRecord }>(
        `/api/admin/culture/sessions/episodes/${encodeURIComponent(episodeId)}/stage`,
        { method: "POST", body: JSON.stringify({ stage, note }) }
      );
    },

    adminAddAsset: async (
      episodeId: string,
      payload: {
        kind: import("../types").KhSessionAssetKind;
        title: string;
        url: string;
        visibility: "private" | "public";
        approvedForPublic: boolean;
        aspectRatio?: string;
        durationSec?: number;
        language?: string;
        notes?: string;
      }
    ) => {
      return request<{
        success: boolean;
        asset: import("../types").KhSessionAssetItem;
        episode: import("../types").KhSessionEpisodeRecord;
      }>(`/api/admin/culture/sessions/episodes/${encodeURIComponent(episodeId)}/assets`, {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    adminUploadCharacterConcept: async (
      characterId: string,
      payload: { conceptImageUrl: string; styleNotes?: string; note?: string }
    ) => {
      return request<{ success: boolean; character: import("../types").KhSessionCharacterRecord }>(
        `/api/admin/culture/sessions/characters/${encodeURIComponent(characterId)}/concept`,
        { method: "POST", body: JSON.stringify(payload) }
      );
    },

    adminRevokeCharacter: async (characterId: string, note?: string) => {
      return request<{ success: boolean; character: import("../types").KhSessionCharacterRecord }>(
        `/api/admin/culture/sessions/characters/${encodeURIComponent(characterId)}/revoke`,
        { method: "POST", body: JSON.stringify({ note }) }
      );
    },
  },

  khMarketing: {
    getOverview: async () => {
      return request<{
        success: boolean;
        summary: {
          totalCampaigns: number;
          activeCampaigns: number;
          totalKits: number;
          activeKits: number;
          totalItems: number;
          activeItems: number;
          statusCounts: Record<string, number>;
          franchiseCounts: Record<string, number>;
          familyCounts: Record<string, number>;
          similarityAlertsCount: number;
        };
        campaigns: import("../types").MarketingCampaignRecord[];
        kits: import("../types").MarketingKitRecord[];
        upcomingItems: import("../types").MarketingContentItemRecord[];
        similarityAlerts: Array<{
          itemId: string;
          title: string;
          warnings: import("../types").MarketingSimilarityWarning[];
        }>;
        taxonomy: {
          franchises: Array<{
            id: import("../types").MarketingEditorialFranchise;
            dayName: string;
            shortLabel: string;
            label: string;
            tagline: string;
            purpose: string;
            defaultTime: string;
            recommendedFamilies: import("../types").MarketingDesignFamilyId[];
            recommendedObjective: import("../types").MarketingContentObjective;
          }>;
          pillars: Array<{
            id: import("../types").MarketingContentPillar;
            label: string;
            description: string;
          }>;
          designFamilies: Array<{
            id: import("../types").MarketingDesignFamilyId;
            code: string;
            label: string;
            vibe: string;
            paletteNotes: string;
            bestFor: string[];
          }>;
          archetypes: Array<{
            id: import("../types").MarketingCompositionArchetype;
            label: string;
            family: import("../types").MarketingDesignFamilyId;
            summary: string;
            defaultSignature: import("../types").MarketingCompositionSignature;
          }>;
          formats: Record<
            import("../types").MarketingPlatformFormat,
            {
              format: import("../types").MarketingPlatformFormat;
              platformLabel: string;
              ratio: string;
              width: number;
              height: number;
              safeTop: number;
              safeBottom: number;
              safeLeft: number;
              safeRight: number;
              notes: string;
              locked?: boolean;
            }
          >;
          ideaBank: import("../types").MarketingIdeaBankItem[];
        };
        roadmapPosture: {
          phase1Status: string;
          phase2Publishing: {
            status: string;
            note: string;
            capabilities: string[];
          };
          phase3SearchAndGrowth: {
            status: string;
            note: string;
            capabilities: string[];
          };
        };
      }>("/api/admin/marketing/overview");
    },

    listCampaigns: async () => {
      return request<{ success: boolean; campaigns: import("../types").MarketingCampaignRecord[] }>(
        "/api/admin/marketing/campaigns"
      );
    },

    createCampaign: async (payload: Partial<import("../types").MarketingCampaignRecord>) => {
      return request<{ success: boolean; campaign: import("../types").MarketingCampaignRecord }>(
        "/api/admin/marketing/campaigns",
        { method: "POST", body: JSON.stringify(payload) }
      );
    },

    updateCampaign: async (id: string, payload: Partial<import("../types").MarketingCampaignRecord>) => {
      return request<{ success: boolean; campaign: import("../types").MarketingCampaignRecord }>(
        `/api/admin/marketing/campaigns/${encodeURIComponent(id)}`,
        { method: "PATCH", body: JSON.stringify(payload) }
      );
    },

    deleteCampaign: async (id: string) => {
      return request<{ success: boolean }>(
        `/api/admin/marketing/campaigns/${encodeURIComponent(id)}`,
        { method: "DELETE" }
      );
    },

    listKits: async () => {
      return request<{ success: boolean; kits: import("../types").MarketingKitRecord[] }>(
        "/api/admin/marketing/kits"
      );
    },

    createKit: async (payload: Partial<import("../types").MarketingKitRecord>) => {
      return request<{ success: boolean; kit: import("../types").MarketingKitRecord }>(
        "/api/admin/marketing/kits",
        { method: "POST", body: JSON.stringify(payload) }
      );
    },

    updateKit: async (id: string, payload: Partial<import("../types").MarketingKitRecord>) => {
      return request<{ success: boolean; kit: import("../types").MarketingKitRecord }>(
        `/api/admin/marketing/kits/${encodeURIComponent(id)}`,
        { method: "PATCH", body: JSON.stringify(payload) }
      );
    },

    duplicateKit: async (id: string) => {
      return request<{ success: boolean; kit: import("../types").MarketingKitRecord }>(
        `/api/admin/marketing/kits/${encodeURIComponent(id)}/duplicate`,
        { method: "POST" }
      );
    },

    deleteKit: async (id: string) => {
      return request<{ success: boolean }>(
        `/api/admin/marketing/kits/${encodeURIComponent(id)}`,
        { method: "DELETE" }
      );
    },

    listItems: async (params?: Record<string, string>) => {
      const qs = new URLSearchParams();
      if (params) {
        Object.entries(params).forEach(([k, v]) => {
          if (v) qs.set(k, v);
        });
      }
      const query = qs.toString() ? `?${qs.toString()}` : "";
      return request<{
        success: boolean;
        items: import("../types").MarketingContentItemRecord[];
        total: number;
      }>(`/api/admin/marketing/items${query}`);
    },

    getItem: async (id: string) => {
      return request<{
        success: boolean;
        item: import("../types").MarketingContentItemRecord;
        similarityWarnings: import("../types").MarketingSimilarityWarning[];
      }>(`/api/admin/marketing/items/${encodeURIComponent(id)}`);
    },

    createItem: async (payload: Partial<import("../types").MarketingContentItemRecord>) => {
      return request<{
        success: boolean;
        item: import("../types").MarketingContentItemRecord;
        similarityWarnings: import("../types").MarketingSimilarityWarning[];
      }>("/api/admin/marketing/items", { method: "POST", body: JSON.stringify(payload) });
    },

    updateItem: async (id: string, payload: Partial<import("../types").MarketingContentItemRecord>) => {
      return request<{
        success: boolean;
        item: import("../types").MarketingContentItemRecord;
        similarityWarnings: import("../types").MarketingSimilarityWarning[];
      }>(`/api/admin/marketing/items/${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
    },

    updateItemStatus: async (
      id: string,
      status: import("../types").MarketingContentStatus,
      options?: { note?: string; plannedDate?: string }
    ) => {
      return request<{ success: boolean; item: import("../types").MarketingContentItemRecord }>(
        `/api/admin/marketing/items/${encodeURIComponent(id)}/status`,
        { method: "POST", body: JSON.stringify({ status, ...options }) }
      );
    },

    duplicateItem: async (id: string) => {
      return request<{ success: boolean; item: import("../types").MarketingContentItemRecord }>(
        `/api/admin/marketing/items/${encodeURIComponent(id)}/duplicate`,
        { method: "POST" }
      );
    },

    deleteItem: async (id: string) => {
      return request<{ success: boolean }>(
        `/api/admin/marketing/items/${encodeURIComponent(id)}`,
        { method: "DELETE" }
      );
    },

    checkSimilarity: async (
      compositionSignature: import("../types").MarketingCompositionSignature,
      excludeItemId?: string
    ) => {
      return request<{
        success: boolean;
        warnings: import("../types").MarketingSimilarityWarning[];
      }>("/api/admin/marketing/similarity-check", {
        method: "POST",
        body: JSON.stringify({ compositionSignature, excludeItemId }),
      });
    },

    fetchRenderBlob: async (
      id: string,
      options?: { format?: import("../types").MarketingPlatformFormat; safeZones?: boolean; download?: boolean }
    ): Promise<Blob> => {
      const qs = new URLSearchParams();
      if (options?.format) qs.set("format", options.format);
      if (options?.safeZones) qs.set("safeZones", "1");
      if (options?.download) qs.set("download", "1");
      const token = getStoredToken();
      const res = await fetch(
        `/api/admin/marketing/items/${encodeURIComponent(id)}/render${qs.toString() ? `?${qs.toString()}` : ""}`,
        {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          credentials: "same-origin",
        }
      );
      if (!res.ok) {
        let msg = `Render failed (${res.status})`;
        try {
          const data = await res.json();
          if (data?.error) msg = data.error;
        } catch {
          // ignore
        }
        throw new Error(msg);
      }
      return res.blob();
    },

    fetchContactSheetBlob: async (download = false): Promise<Blob> => {
      const token = getStoredToken();
      const res = await fetch(
        `/api/admin/marketing/contact-sheet${download ? "?download=1" : ""}`,
        {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          credentials: "same-origin",
        }
      );
      if (!res.ok) {
        let msg = `Contact sheet failed (${res.status})`;
        try {
          const data = await res.json();
          if (data?.error) msg = data.error;
        } catch {
          // ignore
        }
        throw new Error(msg);
      }
      return res.blob();
    },

    listApprovedAssets: async () => {
      return request<{
        success: boolean;
        assets: Array<{
          id: string;
          source: "brand_room" | "portfolio" | "cms_journal";
          label: string;
          url: string;
          status: string;
        }>;
      }>("/api/admin/marketing/approved-assets");
    },

    seedStarter: async () => {
      return request<{
        success: boolean;
        addedCampaigns: number;
        addedKits: number;
        addedItems: number;
      }>("/api/admin/marketing/seed-starter", { method: "POST" });
    },

    autoPrepareItem: async (id: string, variantIndex?: number) => {
      return request<{
        success: boolean;
        item: import("../types").MarketingContentItemRecord;
        source: "ai" | "demo_fallback";
      }>(`/api/admin/marketing/items/${encodeURIComponent(id)}/auto-prepare`, {
        method: "POST",
        body: JSON.stringify({ variantIndex }),
      });
    },

    getSeoSummary: async () => {
      return request<{
        success: boolean;
        audit: import("../types").SeoAuditReport;
        roadmap: {
          status: string;
          note: string;
          capabilities: string[];
        };
      }>("/api/admin/marketing/seo-summary");
    },

    getToday: async () => {
      return request<{
        success: boolean;
        todayIso: string;
        metrics: {
          awaitingApproval: number;
          upcomingCampaigns: number;
          scheduledToday: number;
          recentlyCompleted: number;
          attentionCount: number;
          failedPublishJobs: number;
          draftBacklog: number;
          carouselsCount: number;
          motionAssetsCount: number;
          renderedVideosCount: number;
        };
        lists: {
          awaitingApproval: Array<{ id: string; title: string; plannedDate?: string; status: string }>;
          upcomingCampaigns: Array<{ id: string; name: string; startDate: string; endDate: string; status: string }>;
          scheduledToday: Array<{ id: string; title: string; suggestedPublishTime?: string; status: string }>;
          recentlyCompleted: Array<{ id: string; title: string; status: string; updatedAt?: string }>;
          attentionItems: Array<{ id: string; kind: string; title: string; detail: string }>;
        };
      }>("/api/admin/marketing/today");
    },

    getBrandGovernance: async () => {
      return request<{
        success: boolean;
        governance: import("../types").MarketingBrandGovernanceRecord;
      }>("/api/admin/marketing/brand-governance");
    },

    saveBrandGovernance: async (payload: Partial<import("../types").MarketingBrandGovernanceRecord>) => {
      return request<{
        success: boolean;
        governance: import("../types").MarketingBrandGovernanceRecord;
      }>("/api/admin/marketing/brand-governance", {
        method: "PUT",
        body: JSON.stringify(payload),
      });
    },

    listTemplates: async (params?: { category?: string; family?: string }) => {
      const qs = new URLSearchParams();
      if (params?.category && params.category !== "all") qs.set("category", params.category);
      if (params?.family && params.family !== "all") qs.set("family", params.family);
      const q = qs.toString() ? `?${qs.toString()}` : "";
      return request<{
        success: boolean;
        templates: import("../types").MarketingTemplateRecord[];
        categories: Array<{ id: import("../types").MarketingTemplateCategory; label: string; description: string }>;
      }>(`/api/admin/marketing/templates${q}`);
    },

    createTemplate: async (payload: Partial<import("../types").MarketingTemplateRecord>) => {
      return request<{
        success: boolean;
        template: import("../types").MarketingTemplateRecord;
      }>("/api/admin/marketing/templates", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    updateTemplate: async (id: string, payload: Partial<import("../types").MarketingTemplateRecord>) => {
      return request<{
        success: boolean;
        template: import("../types").MarketingTemplateRecord;
      }>(`/api/admin/marketing/templates/${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
    },

    deleteTemplate: async (id: string) => {
      return request<{ success: boolean }>(
        `/api/admin/marketing/templates/${encodeURIComponent(id)}`,
        { method: "DELETE" }
      );
    },

    applyTemplate: async (id: string, overrides?: { plannedDate?: string; campaignId?: string; preferredFormat?: string }) => {
      return request<{
        success: boolean;
        item: import("../types").MarketingContentItemRecord;
      }>(`/api/admin/marketing/templates/${encodeURIComponent(id)}/apply`, {
        method: "POST",
        body: JSON.stringify(overrides || {}),
      });
    },

    planCampaign: async (payload: {
      brief: string;
      startDate?: string;
      weeks?: number;
      postsPerWeek?: number;
      persist?: boolean;
    }) => {
      return request<{
        success: boolean;
        persisted?: boolean;
        source?: "ai" | "deterministic_fallback";
        plan: {
          source?: "ai" | "deterministic_fallback";
          campaign?: {
            name: string;
            theme: string;
            objective: string;
            audience: string;
            keyMessage: string;
            description: string;
            startDate: string;
            endDate: string;
            weeks?: number;
            creativeDirection?: string;
          };
          name?: string;
          theme?: string;
          objective?: string;
          audience?: string;
          keyMessage?: string;
          description?: string;
          startDate?: string;
          endDate?: string;
          postsPerWeek?: number;
          posts: Array<{
            title: string;
            headline: string;
            hook: string;
            supportingCopy: string;
            caption: string;
            cta: string;
            suggestedDestination?: string;
            plannedDate: string;
            franchise: string;
            pillar: string;
            designFamily: string;
            compositionArchetype: string;
            preferredFormat: string;
          }>;
        };
        campaign?: import("../types").MarketingCampaignRecord;
        items?: import("../types").MarketingContentItemRecord[];
      }>("/api/admin/marketing/campaigns/plan", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    runAiTeam: async (payload: {
      role: import("../types").MarketingAiAgentRole;
      brief: string;
      itemId?: string;
      contentItemId?: string;
    }) => {
      return request<{
        success: boolean;
        role: import("../types").MarketingAiAgentRole;
        source: "ai" | "deterministic_fallback";
        output: Record<string, any>;
      }>("/api/admin/marketing/ai-team/run", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    runQc: async (id: string) => {
      return request<{
        success: boolean;
        report: import("../types").MarketingQcReport;
      }>(`/api/admin/marketing/items/${encodeURIComponent(id)}/qc`, { method: "POST" });
    },

    generateVisual: async (id: string, prompt?: string, aspectRatio?: string) => {
      return request<{
        success: boolean;
        media: import("../types").MarketingGeneratedMediaRecord;
        item?: import("../types").MarketingContentItemRecord;
        note?: string;
      }>(`/api/admin/marketing/items/${encodeURIComponent(id)}/generate-visual`, {
        method: "POST",
        body: JSON.stringify({ prompt, aspectRatio }),
      });
    },

    listMedia: async () => {
      return request<{
        success: boolean;
        media: Array<import("../types").MarketingGeneratedMediaRecord & { fileUrl: string }>;
      }>("/api/admin/marketing/media");
    },

    fetchMediaBlob: async (id: string): Promise<Blob> => {
      const token = getStoredToken();
      const res = await fetch(`/api/admin/marketing/media/${encodeURIComponent(id)}/file`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        credentials: "same-origin",
      });
      if (!res.ok) throw new Error(`Media fetch failed (${res.status})`);
      return res.blob();
    },

    listCarousels: async () => {
      return request<{
        success: boolean;
        carousels: import("../types").MarketingCarouselRecord[];
      }>("/api/admin/marketing/carousels");
    },

    createCarousel: async (payload: Partial<import("../types").MarketingCarouselRecord>) => {
      return request<{
        success: boolean;
        carousel: import("../types").MarketingCarouselRecord;
      }>("/api/admin/marketing/carousels", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    updateCarousel: async (id: string, payload: Partial<import("../types").MarketingCarouselRecord>) => {
      return request<{
        success: boolean;
        carousel: import("../types").MarketingCarouselRecord;
      }>(`/api/admin/marketing/carousels/${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
    },

    deleteCarousel: async (id: string) => {
      return request<{ success: boolean }>(
        `/api/admin/marketing/carousels/${encodeURIComponent(id)}`,
        { method: "DELETE" }
      );
    },

    fetchCarouselSlideBlob: async (id: string, slideIndex: number): Promise<Blob> => {
      const token = getStoredToken();
      const res = await fetch(
        `/api/admin/marketing/carousels/${encodeURIComponent(id)}/slides/${slideIndex}/render`,
        {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          credentials: "same-origin",
        }
      );
      if (!res.ok) throw new Error(`Slide render failed (${res.status})`);
      return res.blob();
    },

    fetchCarouselZipBlob: async (id: string): Promise<Blob> => {
      const token = getStoredToken();
      const res = await fetch(
        `/api/admin/marketing/carousels/${encodeURIComponent(id)}/export-zip`,
        {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          credentials: "same-origin",
        }
      );
      if (!res.ok) throw new Error(`ZIP export failed (${res.status})`);
      return res.blob();
    },

    listMotionAssets: async () => {
      return request<{
        success: boolean;
        ffmpegAvailable: boolean;
        concepts: Array<{
          id: import("../types").MarketingMotionConceptId;
          label: string;
          defaultDurationSec: number;
          recommendedFormat: import("../types").MarketingPlatformFormat;
          description: string;
        }>;
        assets: Array<import("../types").MarketingMotionAssetRecord & { fileUrl?: string | null }>;
      }>("/api/admin/marketing/motion");
    },

    createMotionAsset: async (payload: Partial<import("../types").MarketingMotionAssetRecord>) => {
      return request<{
        success: boolean;
        asset: import("../types").MarketingMotionAssetRecord;
      }>("/api/admin/marketing/motion", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    renderMotionAsset: async (id: string) => {
      return request<{
        success: boolean;
        asset: import("../types").MarketingMotionAssetRecord & { fileUrl?: string | null };
      }>(`/api/admin/marketing/motion/${encodeURIComponent(id)}/render`, {
        method: "POST",
      });
    },

    deleteMotionAsset: async (id: string) => {
      return request<{ success: boolean }>(
        `/api/admin/marketing/motion/${encodeURIComponent(id)}`,
        { method: "DELETE" }
      );
    },

    fetchMotionVideoBlob: async (id: string, download = false): Promise<Blob> => {
      const token = getStoredToken();
      const res = await fetch(
        `/api/admin/marketing/motion/${encodeURIComponent(id)}/file${download ? "?download=1" : ""}`,
        {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          credentials: "same-origin",
        }
      );
      if (!res.ok) throw new Error(`Video stream failed (${res.status})`);
      return res.blob();
    },

    getIntegrationsStatus: async () => {
      return request<{
        success: boolean;
        integrations: import("../types").MarketingIntegrationStatusItem[];
      }>("/api/admin/marketing/integrations/status");
    },

    getPublishing: async () => {
      return request<{
        success: boolean;
        jobs: import("../types").MarketingPublishJobRecord[];
        integrations: import("../types").MarketingIntegrationStatusItem[];
      }>("/api/admin/marketing/publishing");
    },

    createPublishJob: async (payload: {
      contentItemId: string;
      channel: import("../types").MarketingPublishChannel;
      format?: import("../types").MarketingPlatformFormat;
      caption?: string;
      hashtags?: string[];
      destinationUrl?: string;
      scheduledFor?: string;
      status?: import("../types").MarketingPublishJobStatus;
      notes?: string;
    }) => {
      return request<{
        success: boolean;
        job: import("../types").MarketingPublishJobRecord;
      }>("/api/admin/marketing/publishing/jobs", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    updatePublishJob: async (
      id: string,
      payload: {
        caption?: string;
        scheduledFor?: string;
        notes?: string;
        status?: import("../types").MarketingPublishJobStatus;
        confirmedManuallyPublished?: boolean;
      }
    ) => {
      return request<{
        success: boolean;
        job: import("../types").MarketingPublishJobRecord;
      }>(`/api/admin/marketing/publishing/jobs/${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
    },

    publishJob: async (id: string) => {
      return request<{
        success: boolean;
        job: import("../types").MarketingPublishJobRecord;
      }>(`/api/admin/marketing/publishing/jobs/${encodeURIComponent(id)}/publish`, {
        method: "POST",
      });
    },

    deletePublishJob: async (id: string) => {
      return request<{ success: boolean }>(
        `/api/admin/marketing/publishing/jobs/${encodeURIComponent(id)}`,
        { method: "DELETE" }
      );
    },

    getGsc: async () => {
      return request<{
        success: boolean;
        connected: boolean;
        siteUrl: string | null;
        note: string;
        metrics: null | Record<string, any>;
        queries: Array<Record<string, any>>;
      }>("/api/admin/marketing/gsc");
    },

    getAnalytics: async () => {
      return request<{
        success: boolean;
        reportingSource: string;
        lastRefreshedAt: string;
        internalMetrics: {
          totalCampaigns: number;
          activeCampaigns: number;
          totalPosts: number;
          approvedPosts: number;
          publishedPosts: number;
          kitsCount: number;
          carouselsCount: number;
          exportedCarouselsCount: number;
          motionAssetsCount: number;
          renderedVideosCount: number;
          aiGeneratedImagesCount: number;
          publishJobsCount: number;
          byStatus: Record<string, number>;
          byFamily: Record<string, number>;
          byCampaign: Array<{ id: string; name: string; status: string; posts: number; approved: number; published: number }>;
          byChannel: Record<string, { total: number; published: number; manual: number; failed: number }>;
        };
        externalMetricsAvailable: {
          platformEngagement: boolean;
          audienceReach: boolean;
          websiteTraffic: boolean;
          searchPerformance: boolean;
          note: string;
        };
      }>("/api/admin/marketing/analytics");
    },
  },

  contentStudio: {
    getOverview: async (workspaceId: string) => {
      return request<{
        success: boolean;
        effectiveTier: "free" | "pro" | "premier";
        isDemo?: boolean;
        monthlySavesUsed?: number;
        monthlySavesLimit?: number;
        studioAccess: {
          studioApproved: boolean;
          availableCount: number;
          upgradeCount: number;
          lockedCount: number;
        };
        artistPalette: {
          artistName: string;
          genre: string;
          primaryHex: string;
          accentHex: string;
          secondaryHex: string;
          bgHex: string;
        };
        collections: import("../types").ArtistContentStudioCollectionMeta[];
        templates: Array<
          import("../types").ArtistContentStudioTemplate & {
            unlocked: boolean;
            accessState: "available" | "upgrade_required" | "locked_admin_approval";
            accessReason: string;
          }
        >;
        savedItems: import("../types").ArtistContentStudioSavedItem[];
      }>(`/api/workspaces/${encodeURIComponent(workspaceId)}/content-studio`);
    },

    renderTemplatePng: async (
      workspaceId: string,
      templateKey: string,
      payload: {
        aspectRatio: import("../types").ArtistContentStudioAspectRatio;
        themeMode: import("../types").ArtistContentStudioThemeMode;
        accentHex?: string;
        customFields?: Record<string, string>;
        preview?: boolean;
        download?: boolean;
      }
    ): Promise<Blob> => {
      const token = getStoredToken();
      const res = await fetch(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/content-studio/templates/${encodeURIComponent(templateKey)}/render`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          credentials: "same-origin",
          body: JSON.stringify(payload),
        }
      );
      if (!res.ok) {
        let msg = `Render failed (${res.status})`;
        try {
          const data = await res.json();
          if (data?.error) msg = data.error;
        } catch {
          // ignore
        }
        throw new Error(msg);
      }
      return res.blob();
    },

    saveItem: async (
      workspaceId: string,
      templateKey: string,
      payload: {
        title?: string;
        aspectRatio: import("../types").ArtistContentStudioAspectRatio;
        themeMode: import("../types").ArtistContentStudioThemeMode;
        accentHex?: string;
        customFields?: Record<string, string>;
        caption?: string;
      }
    ) => {
      return request<{ success: boolean; item: import("../types").ArtistContentStudioSavedItem }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/content-studio/templates/${encodeURIComponent(templateKey)}/save`,
        { method: "POST", body: JSON.stringify(payload) }
      );
    },

    deleteSavedItem: async (workspaceId: string, itemId: string) => {
      return request<{ success: boolean }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/content-studio/saved/${encodeURIComponent(itemId)}`,
        { method: "DELETE" }
      );
    },

    openProduct: async (workspaceId: string, productId: string) => {
      return request<{
        success: boolean;
        product: any;
        relatedRequests: Array<{ id: string; title: string; status: string; createdAt: string; updatedAt: string }>;
      }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/content-studio/products/${encodeURIComponent(productId)}/open`,
        { method: "POST" }
      );
    },

    planner: {
      getFoundation: async (workspaceId: string) => {
        return request<{
          success: boolean;
          creativeIdentityStatus?: import("../types").CreativeBrainIdentityState;
          creativeIdentityVersionNumber?: number | null;
          pillars: import("../types").ContentStudioPillarMeta[];
          visualFamilies: import("../types").ContentStudioVisualFamilyMeta[];
          platforms: import("../types").ContentStudioPlatformMeta[];
          goals: Array<{ id: import("../types").ContentStudioGoal; label: string }>;
          submissionTypes?: Array<{
            id: import("../types").ContentStudioSubmissionType;
            label: string;
            shortLabel: string;
            description: string;
            examples: string[];
            defaultPillarId: import("../types").ContentStudioPillarId;
            defaultGoal: import("../types").ContentStudioGoal;
            defaultAspectRatios: import("../types").ArtistContentStudioAspectRatio[];
          }>;
          approvedPhotos?: Array<{ id: string; title: string; category: string; source: string }>;
          readiness?: {
            aiCapabilities?: {
              configured: boolean;
              captionGenerationLive: boolean;
              imageGenerationLive: boolean;
            };
          };
          counts: Record<string, number>;
        }>(`/api/workspaces/${encodeURIComponent(workspaceId)}/content-studio/v2/foundation`);
      },

      getContext: async (workspaceId: string) => {
        return request<{
          success: boolean;
          context: {
            artistName: string;
            primaryGenre: string;
            hasExplicitGenre: boolean;
            subgenres: string[];
            location: string;
            hasBio: boolean;
            moodKeywords: string[];
            approvedPhotosCount: number;
            catalogTitles: string[];
            savedStudioCount: number;
            missingFields: Array<{ field: string; label: string; suggestion: string }>;
          };
          formatOptions: Array<{ id: import("../types").ContentStudioFormat; label: string }>;
          currentWeekStart: string;
        }>(`/api/workspaces/${encodeURIComponent(workspaceId)}/content-studio/v2/planner/context`);
      },

      listPlans: async (workspaceId: string) => {
        return request<{
          success: boolean;
          plans: import("../types").ArtistContentPlanPublicDTO[];
        }>(`/api/workspaces/${encodeURIComponent(workspaceId)}/content-studio/v2/plans`);
      },

      generateWeeklyPlan: async (
        workspaceId: string,
        payload: {
          weekStartDate?: string;
          focusGoal?: import("../types").ContentStudioGoal;
          daysPerWeek?: 3 | 4 | 5;
          replaceExisting?: boolean;
        }
      ) => {
        return request<{
          success: boolean;
          reused: boolean;
          plan: import("../types").ArtistContentPlanPublicDTO;
        }>(`/api/workspaces/${encodeURIComponent(workspaceId)}/content-studio/v2/plans/generate`, {
          method: "POST",
          body: JSON.stringify(payload),
        });
      },

      updateSlot: async (
        workspaceId: string,
        planId: string,
        slotId: string,
        payload: Partial<{
          title: string;
          conceptSummary: string;
          pillarId: import("../types").ContentStudioPillarId;
          objective: import("../types").ContentStudioGoal;
          contentFormat: import("../types").ContentStudioFormat;
          formatHint: import("../types").ArtistContentStudioAspectRatio;
          targetPlatforms: import("../types").ContentStudioPlatform[];
          recommendedDate: string;
          decision: "pending" | "accepted" | "rejected";
          createRequest: boolean;
        }>
      ) => {
        return request<{
          success: boolean;
          plan: import("../types").ArtistContentPlanPublicDTO;
          request?: import("../types").ArtistContentRequestPublicDTO;
        }>(
          `/api/workspaces/${encodeURIComponent(workspaceId)}/content-studio/v2/plans/${encodeURIComponent(planId)}/slots/${encodeURIComponent(slotId)}`,
          { method: "PATCH", body: JSON.stringify(payload) }
        );
      },

      regenerateSlot: async (workspaceId: string, planId: string, slotId: string) => {
        return request<{
          success: boolean;
          plan: import("../types").ArtistContentPlanPublicDTO;
          slot: import("../types").ArtistContentPlanSlot;
        }>(
          `/api/workspaces/${encodeURIComponent(workspaceId)}/content-studio/v2/plans/${encodeURIComponent(planId)}/slots/${encodeURIComponent(slotId)}/regenerate`,
          { method: "POST" }
        );
      },
    },

    producer: {
      listRequests: async (workspaceId: string) => {
        return request<{
          success: boolean;
          requests: import("../types").ArtistContentRequestPublicDTO[];
        }>(`/api/workspaces/${encodeURIComponent(workspaceId)}/content-studio/v2/requests`);
      },

      createRequest: async (
        workspaceId: string,
        payload: {
          title?: string;
          artistPrompt: string;
          submissionType?: import("../types").ContentStudioSubmissionType;
          optionalMusicReference?: string;
          deadlineDate?: string;
          additionalInstructions?: string;
          referenceAttachments?: Array<{
            fileName: string;
            kind: "photo" | "artwork" | "inspiration" | "other";
            dataUri: string;
          }>;
          goal?: import("../types").ContentStudioGoal;
          pillarId?: import("../types").ContentStudioPillarId;
          visualFamilyPreference?: import("../types").ContentStudioVisualFamily;
          targetPlatforms?: import("../types").ContentStudioPlatform[];
          preferredAspectRatios?: import("../types").ArtistContentStudioAspectRatio[];
          desiredPublishDate?: string;
          toneNotes?: string;
          likenessConsentGranted?: boolean;
          approvedPhotoAssetIds?: string[];
          artistMaterialsSummary?: string;
          clientRequestId?: string;
        }
      ) => {
        return request<{
          success: boolean;
          reused?: boolean;
          confirmationMessage?: string;
          request: import("../types").ArtistContentRequestPublicDTO;
        }>(`/api/workspaces/${encodeURIComponent(workspaceId)}/content-studio/v2/requests`, {
          method: "POST",
          body: JSON.stringify(payload),
        });
      },

      fetchRequestAttachmentBlob: async (
        workspaceId: string,
        requestId: string,
        attachmentId: string
      ): Promise<Blob> => {
        const token = getStoredToken();
        const res = await fetch(
          `/api/workspaces/${encodeURIComponent(workspaceId)}/content-studio/v2/requests/${encodeURIComponent(requestId)}/attachments/${encodeURIComponent(attachmentId)}/file`,
          {
            headers: token ? { Authorization: `Bearer ${token}` } : {},
            credentials: "same-origin",
          }
        );
        if (!res.ok) throw new Error(`Attachment unavailable (${res.status})`);
        return res.blob();
      },

      regenerateBrief: async (
        workspaceId: string,
        requestId: string,
        payload?: {
          additionalContext?: string;
          likenessConsentGranted?: boolean;
          artistMaterialsSummary?: string;
        }
      ) => {
        return request<{
          success: boolean;
          request: import("../types").ArtistContentRequestPublicDTO;
        }>(
          `/api/workspaces/${encodeURIComponent(workspaceId)}/content-studio/v2/requests/${encodeURIComponent(requestId)}/brief/regenerate`,
          { method: "POST", body: JSON.stringify(payload || {}) }
        );
      },

      getPresenceOverview: async (workspaceId: string, autoPrepare = false) => {
        return request<{
          success: boolean;
          overview: import("../types").PresenceWorkspaceOverview;
        }>(
          `/api/workspaces/${encodeURIComponent(workspaceId)}/content-studio/v2/presence/overview${autoPrepare ? "?autoPrepare=1" : ""}`
        );
      },

      prepareRolling30DayProgramme: async (
        workspaceId: string,
        payload?: {
          startMonday?: string;
          postsPerWeek?: number;
          proactivePrepared?: boolean;
        }
      ) => {
        return request<{
          success: boolean;
          programme: import("../types").Rolling30DayProgrammeSummary | null;
          weekPlans: import("../types").ArtistContentPlanPublicDTO[];
        }>(
          `/api/workspaces/${encodeURIComponent(workspaceId)}/content-studio/v2/plans/programme-30d`,
          { method: "POST", body: JSON.stringify(payload || {}) }
        );
      },

      getItemQualityGate: async (workspaceId: string, itemId: string) => {
        return request<{
          success: boolean;
          qualityGate: import("../types").PresenceQualityGateReport;
        }>(
          `/api/workspaces/${encodeURIComponent(workspaceId)}/content-studio/v2/items/${encodeURIComponent(itemId)}/quality-gate`
        );
      },

      listItems: async (
        workspaceId: string,
        filters?: {
          q?: string;
          pillarId?: import("../types").ContentStudioPillarId | "";
          contentType?: string;
          platform?: import("../types").ContentStudioPlatform | "";
          status?: import("../types").ContentStudioItemStatus | "";
          productionStatus?: string;
          approvalStatus?: "all" | "awaiting_approval" | "approved" | "revision_requested" | "rejected" | "";
          contextScope?: "all" | "campaign_independent" | "release_context";
          dateFrom?: string;
          dateTo?: string;
          sort?: "updated_desc" | "updated_asc" | "scheduled_asc" | "title_asc";
        }
      ) => {
        const params = new URLSearchParams();
        if (filters?.q) params.set("q", filters.q);
        if (filters?.pillarId) params.set("pillarId", filters.pillarId);
        if (filters?.contentType) params.set("contentType", filters.contentType);
        if (filters?.platform) params.set("platform", filters.platform);
        if (filters?.status) params.set("status", filters.status);
        if (filters?.productionStatus) params.set("productionStatus", filters.productionStatus);
        if (filters?.approvalStatus) params.set("approvalStatus", filters.approvalStatus);
        if (filters?.contextScope) params.set("contextScope", filters.contextScope);
        if (filters?.dateFrom) params.set("dateFrom", filters.dateFrom);
        if (filters?.dateTo) params.set("dateTo", filters.dateTo);
        if (filters?.sort) params.set("sort", filters.sort);
        const qs = params.toString();
        return request<{
          success: boolean;
          items: import("../types").ContentStudioEnrichedContentItemDTO[];
          legacySavedItems?: import("../types").ArtistContentStudioSavedItem[];
          readOnlyReleaseContext?: Array<{
            id: string;
            title: string;
            status: string;
            releaseDate?: string;
            readOnly: true;
          }>;
          totalItemsCount: number;
          filteredCount: number;
          insights: import("../types").ContentStudioWorkflowInsights;
          publishingReadiness: import("../types").ContentStudioSocialConnectorReadiness;
        }>(`/api/workspaces/${encodeURIComponent(workspaceId)}/content-studio/v2/items${qs ? `?${qs}` : ""}`);
      },

      getItemDetail: async (workspaceId: string, itemId: string) => {
        return request<{
          success: boolean;
          item: import("../types").ContentStudioEnrichedContentItemDTO;
        }>(`/api/workspaces/${encodeURIComponent(workspaceId)}/content-studio/v2/items/${encodeURIComponent(itemId)}`);
      },

      createIdeaItem: async (
        workspaceId: string,
        payload: {
          title: string;
          conceptSummary?: string;
          pillarId?: import("../types").ContentStudioPillarId;
          visualFamily?: import("../types").ContentStudioVisualFamily;
          targetPlatforms?: import("../types").ContentStudioPlatform[];
          aspectRatios?: import("../types").ArtistContentStudioAspectRatio[];
          captionDraft?: string;
          ctaText?: string;
          scheduledPublishDate?: string;
        }
      ) => {
        return request<{
          success: boolean;
          item: import("../types").ContentStudioEnrichedContentItemDTO;
          insights: import("../types").ContentStudioWorkflowInsights;
        }>(`/api/workspaces/${encodeURIComponent(workspaceId)}/content-studio/v2/items`, {
          method: "POST",
          body: JSON.stringify(payload),
        });
      },

      updateItemStatus: async (
        workspaceId: string,
        itemId: string,
        status: import("../types").ContentStudioItemStatus
      ) => {
        return request<{
          success: boolean;
          item: import("../types").ContentStudioEnrichedContentItemDTO;
          insights: import("../types").ContentStudioWorkflowInsights;
        }>(`/api/workspaces/${encodeURIComponent(workspaceId)}/content-studio/v2/items/${encodeURIComponent(itemId)}/status`, {
          method: "PATCH",
          body: JSON.stringify({ status }),
        });
      },

      validatePlatform: async (
        workspaceId: string,
        itemId: string,
        platform: import("../types").ContentStudioPlatform
      ) => {
        return request<{
          success: boolean;
          validation: {
            ready: boolean;
            warnings: string[];
            errors: string[];
            package: import("../types").ContentStudioPlatformPackage;
          };
        }>(
          `/api/workspaces/${encodeURIComponent(workspaceId)}/content-studio/v2/items/${encodeURIComponent(itemId)}/validate-platform`,
          { method: "POST", body: JSON.stringify({ platform }) }
        );
      },

      getInsights: async (workspaceId: string) => {
        return request<{
          success: boolean;
          insights: import("../types").ContentStudioWorkflowInsights;
          publishingReadiness: import("../types").ContentStudioSocialConnectorReadiness;
        }>(`/api/workspaces/${encodeURIComponent(workspaceId)}/content-studio/v2/insights`);
      },

      reviewItem: async (
        workspaceId: string,
        itemId: string,
        payload: {
          decision: "approved" | "revision_requested" | "rejected";
          note?: string;
          readyToPublish?: boolean;
        }
      ) => {
        return request<{
          success: boolean;
          item: import("../types").ArtistContentItemPublicDTO;
          approval: import("../types").ArtistContentApprovalRecord;
          revision?: import("../types").ArtistContentRevisionRecord;
        }>(
          `/api/workspaces/${encodeURIComponent(workspaceId)}/content-studio/v2/items/${encodeURIComponent(itemId)}/review`,
          { method: "POST", body: JSON.stringify(payload) }
        );
      },

      markPublished: async (
        workspaceId: string,
        itemId: string,
        payload?: {
          platform?: import("../types").ContentStudioPlatform;
          publishedDate?: string;
          publishedAt?: string;
          assetId?: string;
          aspectRatio?: import("../types").ArtistContentStudioAspectRatio;
          postUrl?: string;
          notes?: string;
        }
      ) => {
        return request<{
          success: boolean;
          publication: import("../types").ArtistContentPublicationRecord;
          item: import("../types").ContentStudioEnrichedContentItemDTO;
          insights: import("../types").ContentStudioWorkflowInsights;
        }>(
          `/api/workspaces/${encodeURIComponent(workspaceId)}/content-studio/v2/items/${encodeURIComponent(itemId)}/mark-published`,
          { method: "POST", body: JSON.stringify(payload || {}) }
        );
      },

      fetchPrivateAssetBlob: async (
        workspaceId: string,
        assetId: string,
        download = false,
        variant: ImageVariant = "full"
      ): Promise<Blob> => {
        const token = getStoredToken();
        const query = download
          ? "?download=1"
          : variant !== "full"
          ? `?variant=${encodeURIComponent(variant)}`
          : "";
        const url = `/api/workspaces/${encodeURIComponent(workspaceId)}/content-studio/v2/assets/${encodeURIComponent(assetId)}/file${query}`;
        const res = await fetch(url, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          credentials: "same-origin",
        });
        if (!res.ok) {
          throw new Error(`Could not load Studio deliverable (${res.status}).`);
        }
        return res.blob();
      },
    },

    v2: {
      getPresenceOverview: async (workspaceId: string, autoPrepare = false) => {
        return request<{
          success: boolean;
          overview: import("../types").PresenceWorkspaceOverview;
        }>(
          `/api/workspaces/${encodeURIComponent(workspaceId)}/content-studio/v2/presence/overview${autoPrepare ? "?autoPrepare=1" : ""}`
        );
      },

      prepareRolling30DayProgramme: async (
        workspaceId: string,
        payload?: {
          startMonday?: string;
          postsPerWeek?: number;
          proactivePrepared?: boolean;
        }
      ) => {
        return request<{
          success: boolean;
          programme: import("../types").Rolling30DayProgrammeSummary | null;
          weekPlans: import("../types").ArtistContentPlanPublicDTO[];
        }>(
          `/api/workspaces/${encodeURIComponent(workspaceId)}/content-studio/v2/plans/programme-30d`,
          { method: "POST", body: JSON.stringify(payload || {}) }
        );
      },

      getItemQualityGate: async (workspaceId: string, itemId: string) => {
        return request<{
          success: boolean;
          qualityGate: import("../types").PresenceQualityGateReport;
        }>(
          `/api/workspaces/${encodeURIComponent(workspaceId)}/content-studio/v2/items/${encodeURIComponent(itemId)}/quality-gate`
        );
      },

      listItems: async (
        workspaceId: string,
        filters?: {
          q?: string;
          pillarId?: import("../types").ContentStudioPillarId | "";
          contentType?: string;
          platform?: import("../types").ContentStudioPlatform | "";
          status?: import("../types").ContentStudioItemStatus | "";
          productionStatus?: string;
          approvalStatus?: "all" | "awaiting_approval" | "approved" | "revision_requested" | "rejected" | "";
          contextScope?: "all" | "campaign_independent" | "release_context";
          dateFrom?: string;
          dateTo?: string;
          sort?: "updated_desc" | "updated_asc" | "scheduled_asc" | "title_asc";
        }
      ) => {
        const params = new URLSearchParams();
        if (filters?.q) params.set("q", filters.q);
        if (filters?.pillarId) params.set("pillarId", filters.pillarId);
        if (filters?.contentType) params.set("contentType", filters.contentType);
        if (filters?.platform) params.set("platform", filters.platform);
        if (filters?.status) params.set("status", filters.status);
        if (filters?.productionStatus) params.set("productionStatus", filters.productionStatus);
        if (filters?.approvalStatus) params.set("approvalStatus", filters.approvalStatus);
        if (filters?.contextScope) params.set("contextScope", filters.contextScope);
        if (filters?.dateFrom) params.set("dateFrom", filters.dateFrom);
        if (filters?.dateTo) params.set("dateTo", filters.dateTo);
        if (filters?.sort) params.set("sort", filters.sort);
        const qs = params.toString();
        return request<{
          success: boolean;
          items: import("../types").ContentStudioEnrichedContentItemDTO[];
          legacySavedItems?: import("../types").ArtistContentStudioSavedItem[];
          readOnlyReleaseContext?: Array<{
            id: string;
            title: string;
            status: string;
            releaseDate?: string;
            readOnly: true;
          }>;
          totalItemsCount: number;
          filteredCount: number;
          insights: import("../types").ContentStudioWorkflowInsights;
          publishingReadiness: import("../types").ContentStudioSocialConnectorReadiness;
        }>(`/api/workspaces/${encodeURIComponent(workspaceId)}/content-studio/v2/items${qs ? `?${qs}` : ""}`);
      },

      markPublished: async (
        workspaceId: string,
        itemId: string,
        payload?: {
          platform?: import("../types").ContentStudioPlatform;
          publishedDate?: string;
          publishedAt?: string;
          assetId?: string;
          aspectRatio?: import("../types").ArtistContentStudioAspectRatio;
          postUrl?: string;
          notes?: string;
        }
      ) => {
        return request<{
          success: boolean;
          publication: import("../types").ArtistContentPublicationRecord;
          item: import("../types").ContentStudioEnrichedContentItemDTO;
          insights: import("../types").ContentStudioWorkflowInsights;
        }>(
          `/api/workspaces/${encodeURIComponent(workspaceId)}/content-studio/v2/items/${encodeURIComponent(itemId)}/mark-published`,
          { method: "POST", body: JSON.stringify(payload || {}) }
        );
      },

      fetchPrivateAssetBlob: async (
        workspaceId: string,
        assetId: string,
        download = false,
        variant: ImageVariant = "full"
      ): Promise<Blob> => {
        const token = getStoredToken();
        const query = download
          ? "?download=1"
          : variant !== "full"
          ? `?variant=${encodeURIComponent(variant)}`
          : "";
        const url = `/api/workspaces/${encodeURIComponent(workspaceId)}/content-studio/v2/assets/${encodeURIComponent(assetId)}/file${query}`;
        const res = await fetch(url, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          credentials: "same-origin",
        });
        if (!res.ok) {
          throw new Error(`Could not load Studio deliverable (${res.status}).`);
        }
        return res.blob();
      },
    },

    adminV2: {
      getPresenceOverview: async () => {
        return request<{
          success: boolean;
          presenceOverview: {
            totalArtistWorkspaces: number;
            artistsWithActiveProgrammeCount: number;
            artistsWithoutActiveProgrammeCount: number;
            artistsWithoutActiveProgramme: Array<{
              workspaceId: string;
              artistName: string;
              readinessTier: import("../types").PresenceOnboardingReadiness["readinessTier"];
              hasApprovedIdentity: boolean;
            }>;
            activeProgrammesSummary: Array<{
              workspaceId: string;
              artistName: string;
              programmeId: string;
              weekPlansCount: number;
              acceptedSlots: number;
              totalSlots: number;
              qcBlockersCount: number;
              pendingArtistApprovals: number;
              learnedRulesCount: number;
            }>;
            qcBlockersQueue: Array<{
              workspaceId: string;
              artistName: string;
              itemId: string;
              title: string;
              blockersCount: number;
              criticalFailures: string[];
            }>;
            failedJobsQueue?: Array<{
              workspaceId: string;
              artistName: string;
              itemId: string;
              title: string;
              jobId: string;
              errorCode?: string;
              errorMessage?: string;
              occurredAt: string;
            }>;
            failedGenerationJobsCount?: number;
            incomingRequestsCount?: number;
            awaitingReviewRequestsCount?: number;
            awaitingInfoRequestsCount?: number;
            activeProductionCount?: number;
            qualityReviewCount?: number;
            pendingArtistApprovalsCount?: number;
            revisionsRequestedCount?: number;
            deliveredCount?: number;
            cancelledRequestsCount?: number;
            activeQueueLoad?: number;
            workspaceMemorySummaries: Array<{
              workspaceId: string;
              artistName: string;
              activePreferences: import("../types").PresenceMemoryPreference[];
              pendingSignalsCount: number;
            }>;
            schedulerStatus: {
              proactiveWorkspaceBootstrap: boolean;
              backgroundCronActive: false;
              note: string;
            };
          };
        }>("/api/admin/content-studio/v2/presence/overview");
      },

      prepareWorkspaceProgramme: async (
        workspaceId: string,
        payload?: { startMonday?: string; postsPerWeek?: number }
      ) => {
        return request<{
          success: boolean;
          programme: import("../types").Rolling30DayProgrammeSummary | null;
          weekPlansCount: number;
        }>(
          `/api/admin/content-studio/v2/workspaces/${encodeURIComponent(workspaceId)}/programme/prepare`,
          { method: "POST", body: JSON.stringify(payload || {}) }
        );
      },

      correctWorkspaceMemory: async (
        workspaceId: string,
        payload: {
          title?: string;
          content: string;
          category?: "preference" | "rule" | "identity" | "strategy";
          supersedesMemoryId?: string;
          archiveOnly?: boolean;
        }
      ) => {
        return request<{
          success: boolean;
          action: "created" | "superseded" | "archived";
          learnedMemory: {
            minimumEvidenceThreshold: number;
            activePreferences: import("../types").PresenceMemoryPreference[];
            pendingSignalsCount: number;
            allItems: import("../types").PresenceMemoryPreference[];
          };
        }>(
          `/api/admin/content-studio/v2/workspaces/${encodeURIComponent(workspaceId)}/memory/correct`,
          { method: "POST", body: JSON.stringify(payload) }
        );
      },

      getOverview: async () => {
        return request<{
          success: boolean;
          readiness?: {
            aiCapabilities?: {
              configured: boolean;
              captionGenerationLive: boolean;
              imageGenerationLive: boolean;
              textModel: string;
              imageModel: string;
            };
          };
          totals: {
            requests: number;
            submittedRequests: number;
            plans: number;
            items: number;
            ideas: number;
            inProduction: number;
            awaitingArtistReview: number;
            revisionRequested: number;
            approved: number;
            readyToPublish: number;
            published: number;
            archived: number;
            openRevisions: number;
            totalPublications: number;
            usageRecords: number;
            totalEstimatedCostUsd: number;
          };
          recentRequests: import("../types").ArtistContentRequestRecord[];
          recentPublications: import("../types").ArtistContentPublicationRecord[];
          recentApprovals: import("../types").ArtistContentApprovalRecord[];
        }>(`/api/admin/content-studio/v2/overview`);
      },

      getWorkspace: async (workspaceId: string) => {
        return request<{
          success: boolean;
          workspace: { id: string; name: string; identityType: string };
          artistDna?: {
            artistName: string;
            primaryGenre: string;
            subgenres: string[];
            location: string;
            hasBio: boolean;
            bioPreview: string;
            moodKeywords: string[];
            catalogTitles: string[];
          };
          creativeBrainContext?: {
            identityState: import("../types").CreativeBrainIdentityState;
            pendingIdentityNotice: string | null;
            approvedIdentityVersionId: string | null;
            approvedIdentityVersionNumber: number | null;
            approvedIdentityDirectionName: string | null;
            palette: {
              primaryHex: string;
              secondaryHex: string;
              accentHex: string;
              canvasHex: string;
              inkHex: string;
            };
            typographyPreference: {
              headingFont: string;
              bodyFont: string;
              mood: string;
            };
            preferredVisualFamilies: import("../types").ContentStudioVisualFamily[];
            photographyTreatment: string | null;
            imageryRules: string[];
            avoidRules: string[];
          };
          aiConfig?: import("../types").ContentStudioAiGovernanceConfig;
          approvedPhotos?: Array<{
            id: string;
            title: string;
            category: string;
            source: string;
            hasLocalBuffer: boolean;
          }>;
          aiUsageSummary?: {
            dateUtc: string;
            usedRunsToday: number;
            dailyRunLimit: number;
            remainingRunsToday: number;
            estimatedCostTodayUsd: number;
            dailyCostCapUsd: number;
            totalEstimatedCostUsd: number;
            failureCountTotal: number;
            aiEnabled?: boolean;
            textGenerationEnabled?: boolean;
            imageGenerationEnabled?: boolean;
          };
          workflowInsights?: import("../types").ContentStudioWorkflowInsights;
          platformDestinations?: Array<{
            id: import("../types").CreativeBrainPlatformDestination;
            label: string;
            aspectRatio: import("../types").ArtistContentStudioAspectRatio;
            width: number;
            height: number;
            description: string;
          }>;
          designDna?: Record<string, unknown>;
          legacyTemplates?: Array<{ key: string; title: string; collectionId: string }>;
          requests: import("../types").ArtistContentRequestRecord[];
          plans: import("../types").ArtistContentPlanRecord[];
          items: import("../types").ArtistContentItemRecord[];
          assets: import("../types").ArtistContentAssetRecord[];
          revisions: import("../types").ArtistContentRevisionRecord[];
          approvals: import("../types").ArtistContentApprovalRecord[];
          publications: import("../types").ArtistContentPublicationRecord[];
          usage: import("../types").ArtistContentGenerationUsageRecord[];
          legacySavedCreationsCount: number;
        }>(`/api/admin/content-studio/v2/workspaces/${encodeURIComponent(workspaceId)}`);
      },

      getAiConfig: async () => {
        return request<{
          success: boolean;
          aiConfig: import("../types").ContentStudioAiGovernanceConfig;
          geminiSummary: {
            configured: boolean;
            textModel: string;
            imageModel: string;
            reasoningModel?: string;
          };
          visualFamilies: import("../types").ContentStudioVisualFamilyMeta[];
          layoutStructures: Array<{
            id: import("../types").CreativeBrainLayoutStructureId;
            label: string;
            description: string;
          }>;
          elementCatalog: Record<string, import("../types").CreativeBrainElementPreset[]>;
          platformDestinations?: Array<{
            id: import("../types").CreativeBrainPlatformDestination;
            label: string;
            aspectRatio: import("../types").ArtistContentStudioAspectRatio;
            width: number;
            height: number;
            description: string;
          }>;
          designDna?: Record<string, unknown>;
        }>(`/api/admin/content-studio/v2/ai-config`);
      },

      updateAiConfig: async (payload: Partial<import("../types").ContentStudioAiGovernanceConfig>) => {
        return request<{
          success: boolean;
          aiConfig: import("../types").ContentStudioAiGovernanceConfig;
        }>(`/api/admin/content-studio/v2/ai-config`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });
      },

      generateVariations: async (
        workspaceId: string,
        itemId: string,
        payload?: {
          aspectRatio?: import("../types").ArtistContentStudioAspectRatio;
          visualFamily?: import("../types").ContentStudioVisualFamily;
          customHeadline?: string;
          customSubline?: string;
          customCta?: string;
          useApprovedPhoto?: boolean;
          count?: number;
          seedOffset?: number;
          deterministicSeed?: string;
          variationSlotIndex?: number;
        }
      ) => {
        return request<{
          success: boolean;
          context: {
            identityState: import("../types").CreativeBrainIdentityState;
            pendingIdentityNotice: string | null;
            approvedIdentityVersionId: string | null;
            approvedIdentityVersionNumber: number | null;
            approvedIdentityDirectionName: string | null;
            palette: {
              primaryHex: string;
              secondaryHex: string;
              accentHex: string;
              canvasHex: string;
              inkHex: string;
            };
            typographyPreference: {
              headingFont: string;
              bodyFont: string;
              mood: string;
            };
            preferredVisualFamilies: import("../types").ContentStudioVisualFamily[];
          };
          variations: Array<
            import("../types").CreativeBrainCompositionPlan & {
              previewDataUri?: string;
            }
          >;
        }>(
          `/api/admin/content-studio/v2/workspaces/${encodeURIComponent(workspaceId)}/items/${encodeURIComponent(itemId)}/variations`,
          { method: "POST", body: JSON.stringify(payload || {}) }
        );
      },

      previewItemComposition: async (
        workspaceId: string,
        itemId: string,
        payload?: {
          aspectRatio?: import("../types").ArtistContentStudioAspectRatio;
          platformDestination?: import("../types").CreativeBrainPlatformDestination;
          targetSquareSize?: number;
          visualFamily?: import("../types").ContentStudioVisualFamily;
          customHeadline?: string;
          customSubline?: string;
          customCta?: string;
          useApprovedPhoto?: boolean;
          compositionPlan?: import("../types").CreativeBrainCompositionPlan;
          elementOverrides?: Partial<import("../types").CreativeBrainElementSelection>;
          paletteOverrides?: Partial<{
            primaryHex: string;
            secondaryHex: string;
            accentHex: string;
            canvasHex: string;
            inkHex: string;
          }>;
        }
      ) => {
        return request<{
          success: boolean;
          generationSource: "sharp_resvg";
          estimatedCostUsd: number;
          width: number;
          height: number;
          sha256: string;
          previewDataUri: string;
          compositionPlan: import("../types").CreativeBrainCompositionPlan;
          qcReport: import("../types").CreativeQualityControlReport;
        }>(
          `/api/admin/content-studio/v2/workspaces/${encodeURIComponent(workspaceId)}/items/${encodeURIComponent(itemId)}/preview`,
          { method: "POST", body: JSON.stringify(payload || {}) }
        );
      },

      updatePlanNotes: async (workspaceId: string, planId: string, internalAdminNotes: string) => {
        return request<{
          success: boolean;
          plan: import("../types").ArtistContentPlanRecord;
        }>(
          `/api/admin/content-studio/v2/workspaces/${encodeURIComponent(workspaceId)}/plans/${encodeURIComponent(planId)}/notes`,
          { method: "POST", body: JSON.stringify({ internalAdminNotes }) }
        );
      },

      startProduction: async (
        workspaceId: string,
        requestId: string,
        payload?: {
          productionMethod?: import("../types").ContentStudioProductionMethod;
          visualFamily?: import("../types").ContentStudioVisualFamily;
          internalAdminNotes?: string;
          internalProductionRationale?: string;
        }
      ) => {
        return request<{
          success: boolean;
          reused?: boolean;
          request: import("../types").ArtistContentRequestRecord;
          item: import("../types").ArtistContentItemRecord;
        }>(
          `/api/admin/content-studio/v2/workspaces/${encodeURIComponent(workspaceId)}/requests/${encodeURIComponent(requestId)}/start-production`,
          { method: "POST", body: JSON.stringify(payload || {}) }
        );
      },

      updateRequestStatus: async (
        workspaceId: string,
        requestId: string,
        payload: {
          status: import("../types").ContentStudioRequestStatus;
          note?: string;
          awaitingInfoPrompt?: string;
          internalAdminNotes?: string;
        }
      ) => {
        return request<{
          success: boolean;
          request: import("../types").ArtistContentRequestRecord;
        }>(
          `/api/admin/content-studio/v2/workspaces/${encodeURIComponent(workspaceId)}/requests/${encodeURIComponent(requestId)}/status`,
          { method: "PATCH", body: JSON.stringify(payload) }
        );
      },

      fetchRequestAttachmentBlob: async (
        workspaceId: string,
        requestId: string,
        attachmentId: string
      ): Promise<Blob> => {
        const token = getStoredToken();
        const res = await fetch(
          `/api/admin/content-studio/v2/workspaces/${encodeURIComponent(workspaceId)}/requests/${encodeURIComponent(requestId)}/attachments/${encodeURIComponent(attachmentId)}/file`,
          {
            headers: token ? { Authorization: `Bearer ${token}` } : {},
            credentials: "same-origin",
          }
        );
        if (!res.ok) throw new Error(`Attachment unavailable (${res.status})`);
        return res.blob();
      },

      updateItem: async (
        workspaceId: string,
        itemId: string,
        payload: Partial<{
          title: string;
          conceptSummary: string;
          pillarId: import("../types").ContentStudioPillarId;
          visualFamily: import("../types").ContentStudioVisualFamily;
          productionMethod: import("../types").ContentStudioProductionMethod;
          captionDraft: string;
          captionAlternatives: string[];
          ctaText: string;
          hashtags: string[];
          targetPlatforms: import("../types").ContentStudioPlatform[];
          aspectRatios: import("../types").ArtistContentStudioAspectRatio[];
          scheduledPublishDate: string;
          visualDirectionNote: string;
          missingContextNote: string;
          internalAdminNotes: string;
          internalProductionRationale: string;
          creativeBrainPlan: import("../types").CreativeBrainCompositionPlan;
          markRevisionAddressedId: string;
        }>
      ) => {
        return request<{
          success: boolean;
          item: import("../types").ArtistContentItemRecord;
        }>(
          `/api/admin/content-studio/v2/workspaces/${encodeURIComponent(workspaceId)}/items/${encodeURIComponent(itemId)}`,
          { method: "PATCH", body: JSON.stringify(payload) }
        );
      },

      produceItem: async (
        workspaceId: string,
        itemId: string,
        payload: {
          productionMethod?: import("../types").ContentStudioProductionMethod;
          mode: "creative_brain_composition" | "smart_direction" | "secondary_template" | "ai_copy" | "ai_image";
          visualFamily?: import("../types").ContentStudioVisualFamily;
          aspectRatio?: import("../types").ArtistContentStudioAspectRatio;
          templateKey?: string;
          customHeadline?: string;
          customSubline?: string;
          customCta?: string;
          artDirectionPrompt?: string;
          revisionNote?: string;
          useApprovedPhoto?: boolean;
          idempotencyKey?: string;
          platformDestination?: import("../types").CreativeBrainPlatformDestination;
          targetSquareSize?: number;
          compositionPlan?: import("../types").CreativeBrainCompositionPlan;
          elementOverrides?: Partial<import("../types").CreativeBrainElementSelection>;
          paletteOverrides?: Partial<{
            primaryHex: string;
            secondaryHex: string;
            accentHex: string;
            canvasHex: string;
            inkHex: string;
          }>;
        }
      ) => {
        return request<{
          success: boolean;
          reused?: boolean;
          item: import("../types").ArtistContentItemRecord;
          asset?: import("../types").ArtistContentAssetRecord;
          job: import("../types").ContentStudioProductionJobRecord;
          compositionPlan?: import("../types").CreativeBrainCompositionPlan;
          qcReport?: import("../types").CreativeQualityControlReport;
        }>(
          `/api/admin/content-studio/v2/workspaces/${encodeURIComponent(workspaceId)}/items/${encodeURIComponent(itemId)}/produce`,
          { method: "POST", body: JSON.stringify(payload) }
        );
      },

      uploadItemAsset: async (
        workspaceId: string,
        itemId: string,
        payload: {
          dataUri: string;
          aspectRatio: import("../types").ArtistContentStudioAspectRatio;
          notes?: string;
          artistVisible?: boolean;
        }
      ) => {
        return request<{
          success: boolean;
          asset: import("../types").ArtistContentAssetRecord;
          item: import("../types").ArtistContentItemRecord;
          job: import("../types").ContentStudioProductionJobRecord;
        }>(
          `/api/admin/content-studio/v2/workspaces/${encodeURIComponent(workspaceId)}/items/${encodeURIComponent(itemId)}/assets/upload`,
          { method: "POST", body: JSON.stringify(payload) }
        );
      },

      deliverItem: async (
        workspaceId: string,
        itemId: string,
        payload?: {
          assetIds?: string[];
          title?: string;
          conceptSummary?: string;
          captionDraft?: string;
          ctaText?: string;
        }
      ) => {
        return request<{
          success: boolean;
          item: import("../types").ArtistContentItemRecord;
          assets: import("../types").ArtistContentAssetRecord[];
          addressedRevisionsCount: number;
        }>(
          `/api/admin/content-studio/v2/workspaces/${encodeURIComponent(workspaceId)}/items/${encodeURIComponent(itemId)}/deliver`,
          { method: "POST", body: JSON.stringify(payload || {}) }
        );
      },

      fetchAdminAssetBlob: async (workspaceId: string, assetId: string): Promise<Blob> => {
        const token = getStoredToken();
        const res = await fetch(
          `/api/admin/content-studio/v2/workspaces/${encodeURIComponent(workspaceId)}/assets/${encodeURIComponent(assetId)}/file`,
          {
            headers: token ? { Authorization: `Bearer ${token}` } : {},
            credentials: "same-origin",
          }
        );
        if (!res.ok) {
          throw new Error(`Could not load private preview (${res.status}).`);
        }
        return res.blob();
      },
    },
  },

  creativeIntelligence: {
    getOverview: async (workspaceId: string) => {
      return request<{
        success: boolean;
        effectiveTier: "free" | "pro" | "premier";
        adminManagedCoverArt?: boolean;
        quotas: {
          briefs: { used: number; limit: number; remaining: number };
          imageConcepts: {
            used: number;
            limit: number;
            remaining: number;
            dailyUsed: number;
            dailyLimit: number;
            dailyRemaining: number;
          };
        };
        capabilities: {
          textBriefsConfigured: boolean;
          activeTextModel: string;
          activeReasoningModel: string;
          imageGenerationConfigured: boolean;
          activeImageModel: string;
          supportsReferenceImages: boolean;
          maxReferenceImages: number;
          estimatedBriefCostUsd: number;
          estimatedImageConceptCostUsd: number;
          explicitConfirmationRequired: boolean;
          approvalGateRequired: boolean;
          adminOnlyGeneration?: boolean;
        };
        storage: {
          mode: string;
          objectStorageConfigured: boolean;
          provider: string;
          prefix: string;
        };
        visualFamilies?: Array<{
          id: string;
          name: string;
          shortLabel: string;
          description: string;
          signatureTechnique: string;
          activeDirectionCount: number;
        }>;
        canonicalCounts?: {
          visualFamilies: number;
          activeIdentityDirections: number;
          activeReleaseDirections: number;
          activeIllustratedTotal: number;
          archivedPhotoCompositeDirections: number;
          archivedPhotoCompositePresets: number;
          mappedAliases: number;
        };
        directions: Array<{
          id: string;
          label: string;
          shortLabel: string;
          directionType?: "identity" | "release";
          visualFamily?: string;
          visualFamilyName?: string;
          description: string;
          paletteHint: string[];
          lineworkNote?: string;
          typographyPairing?: string;
        }>;
        visualIdentityDirections?: Array<{
          id: string;
          label: string;
          shortLabel: string;
          visualFamily?: string;
          visualFamilyName?: string;
          description: string;
          paletteHint: string[];
          lineworkNote?: string;
          typographyPairing?: string;
        }>;
        releases: Array<{
          id: string;
          title: string;
          releaseType: string;
          releaseDate: string | null;
          genre: string | null;
          status: string;
          coverUrl?: string | null;
          coverAssetId?: string | null;
        }>;
        availableCoverAssets?: Array<{
          id: string;
          name: string;
          url: string;
          dimensions: string;
          createdAt: string;
          source: string;
        }>;
        recentJobs: Array<{
          id: string;
          workspaceId?: string;
          serviceId: string;
          title: string;
          prompt?: string;
          status: string;
          currentStage: string;
          errorMessage: string | null;
          costMetrics: {
            estimatedCostUsd: number;
            modelUsed: string;
          } | null;
          approvalRequired: boolean;
          publishedToArtist?: boolean;
          publishedAt?: string | null;
          approvalStatus: "requested" | "admin_draft" | "pending_approval" | "approved" | "revision_requested" | "rejected";
          approvalNote?: string | null;
          approvedBy: string | null;
          approvedAt: string | null;
          artistFeedback?: string | null;
          releaseId: string | null;
          directionId: string | null;
          sourceRequestId?: string | null;
          selectedReleaseCoverId?: string | null;
          briefPayload: {
            summary: string;
            eraPositioning: string;
            concepts: Array<{
              title: string;
              directionId: string;
              visualHook: string;
              composition: string;
              palette: string[];
              typographyPairing: string;
              photoshootGuidance: string;
              dspSpecNote: string;
              promptPreview: string;
            }>;
          } | null;
          privateAsset: {
            storageKey: string;
            previewUrl: string;
            mimeType: string;
            width: number;
            height: number;
            storageDriver: string;
          } | null;
          referenceAsset?: {
            storageKey: string;
            previewUrl: string;
            mimeType: string;
            likenessConsentGranted: boolean;
          } | null;
          createdAt: string;
          updatedAt: string;
          completedAt: string | null;
        }>;
        products: Array<{
          id: string;
          name: string;
          shortLabel: string;
          destination: string;
          destinationLabel: string;
          hostSurface: string;
          status: string;
          minimumTier: string;
        }>;
      }>(`/api/workspaces/${encodeURIComponent(workspaceId)}/intelligence/overview`);
    },

    submitRequest: async (
      workspaceId: string,
      payload: {
        releaseId?: string;
        releaseTitle: string;
        moodOrTheme?: string;
        directionId?: string;
        referenceImageDataUrl?: string;
        useLikenessReference?: boolean;
        likenessConsentGranted?: boolean;
      }
    ) => {
      return request<{ success: boolean; job: any }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/intelligence/cover-art-brain/request`,
        { method: "POST", body: JSON.stringify(payload) }
      );
    },

    respondToJob: async (
      workspaceId: string,
      jobId: string,
      payload: { action: "approve" | "request_revision" | "reject"; note?: string }
    ) => {
      return request<{ success: boolean; job: any }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/intelligence/jobs/${encodeURIComponent(jobId)}/respond`,
        { method: "POST", body: JSON.stringify(payload) }
      );
    },

    approveJob: async (workspaceId: string, jobId: string, note?: string) => {
      return request<{ success: boolean; job: any }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/intelligence/jobs/${encodeURIComponent(jobId)}/approve`,
        { method: "POST", body: JSON.stringify({ note }) }
      );
    },

    selectReleaseCover: async (
      workspaceId: string,
      jobId: string,
      payload: { releaseId: string; confirmApproval?: boolean }
    ) => {
      return request<{ success: boolean; release: any; asset: any; job: any }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/intelligence/jobs/${encodeURIComponent(jobId)}/select-cover`,
        { method: "POST", body: JSON.stringify(payload) }
      );
    },

    fetchPrivateAssetBlobUrl: async (fileUrl: string, variant: ImageVariant = "full"): Promise<string> => {
      const targetUrl = variant === "full" ? fileUrl : withImageVariant(fileUrl, variant);
      return fetchCachedAuthorizedImageUrl(targetUrl, async (url) => {
        const token = getStoredToken();
        const headers: Record<string, string> = {};
        if (token) headers["Authorization"] = `Bearer ${token}`;
        const res = await fetch(url, { headers, credentials: "same-origin" });
        if (!res.ok) throw new Error(`Unable to load private concept proof (${res.status})`);
        return res.blob();
      });
    },

    getMotionLyricsOverview: async (workspaceId: string) => {
      return request<{
        success: boolean;
        motionIdentity: any;
        motionFormats: any[];
        motionOutputStages: any[];
        lyricCapabilities: any[];
        motionBriefs: any[];
        lyricPackages: any[];
      }>(`/api/workspaces/${encodeURIComponent(workspaceId)}/intelligence/motion-lyrics/overview`);
    },

    createMotionConcept: async (
      workspaceId: string,
      payload: {
        formatId: string;
        title: string;
        aspectRatio?: "9:16" | "1:1" | "4:5" | "16:9";
        durationSec?: number;
        notes?: string;
        releaseId?: string;
      }
    ) => {
      return request<{
        success: boolean;
        runId: string;
        outputStage: string;
        motionBrief: any;
      }>(`/api/workspaces/${encodeURIComponent(workspaceId)}/intelligence/motion-brain/concepts`, {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    createLyricPackage: async (
      workspaceId: string,
      payload: {
        capability: string;
        title: string;
        rawLyrics: string;
        rightsConfirmed: boolean;
        aspectRatio?: "9:16" | "1:1" | "4:5" | "16:9";
        durationSec?: number;
        releaseId?: string;
      }
    ) => {
      return request<{
        success: boolean;
        runId: string;
        lyricPackage: any;
        linkedMotionRunId: string | null;
      }>(`/api/workspaces/${encodeURIComponent(workspaceId)}/intelligence/lyrics-brain/packages`, {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    approveLyricPackage: async (workspaceId: string, packageId: string, note?: string) => {
      return request<{
        success: boolean;
        runId: string;
        approvalStatus: string;
        approvedBy: string;
        approvedAt: string;
      }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/intelligence/lyrics-brain/packages/${encodeURIComponent(packageId)}/approve`,
        { method: "POST", body: JSON.stringify({ note }) }
      );
    },

    sendMotionOrLyricToWorkDesk: async (workspaceId: string, runId: string) => {
      return request<{
        success: boolean;
        requestId: string;
        status: string;
        alreadySent?: boolean;
      }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/intelligence/motion-lyrics/${encodeURIComponent(runId)}/send-to-work-desk`,
        { method: "POST" }
      );
    },

    createLyricVisualBrief: async (
      workspaceId: string,
      payload: {
        title: string;
        lyricExcerpt: string;
        visualFormatLabel: string;
        aspectRatio: "1:1" | "4:5" | "9:16" | "16:9";
        directionId?: string;
        mood?: string;
        concept?: string;
        releaseId?: string;
      }
    ) => {
      return request<{
        success: boolean;
        job: any;
        direction: any;
        visualFamily: any;
        matchedReferences: any[];
      }>(`/api/workspaces/${encodeURIComponent(workspaceId)}/intelligence/lyrics-brain/visual-brief`, {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    getArtworkReferences: async (workspaceId: string, visualFamily?: string) => {
      const qs = visualFamily ? `?visualFamily=${encodeURIComponent(visualFamily)}` : "";
      return request<{
        success: boolean;
        categories: Array<{ id: string; label: string; description: string }>;
        families: any[];
        references: any[];
      }>(`/api/workspaces/${encodeURIComponent(workspaceId)}/intelligence/artwork-references${qs}`);
    },
  },

  adminArtworkBrain: {
    getRegistry: async () => {
      return request<{
        success: boolean;
        families: Array<{ id: string; name: string; shortLabel: string; description: string; signatureTechnique: string; primaryMedia: string; recommendedFor: string[]; sortOrder: number }>;
        directions: any[];
        archivedDirections: any[];
        archivedPhotoCompositePresetIds: string[];
        counts: {
          activeDirections: number;
          activeIdentityDirections: number;
          activeReleaseDirections: number;
          archivedPhotoCompositePresets: number;
          archivedPhotoReleaseDirections: number;
          visualFamilies: number;
        };
        referenceCategories: Array<{ id: string; label: string; description: string }>;
        canonicalDirectionOverrideCount: number;
      }>("/api/admin/artwork-brain/registry");
    },

    listReferences: async (params?: { visualFamily?: string; category?: string }) => {
      const qs = new URLSearchParams();
      if (params?.visualFamily && params.visualFamily !== "all") qs.set("visualFamily", params.visualFamily);
      if (params?.category && params.category !== "all") qs.set("category", params.category);
      const suffix = qs.toString() ? `?${qs.toString()}` : "";
      return request<{
        success: boolean;
        categories: Array<{ id: string; label: string; description: string }>;
        families: Array<{ id: string; name: string; shortLabel: string; description: string }>;
        references: Array<{
          id: string;
          title: string;
          category: "reference_image" | "approved_identity_artwork" | "style_example" | "generated_concept" | "final_production_artwork";
          imageRef: string;
          visualFamily: string;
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
          approvedBy: string | null;
          approvedAt: string | null;
          createdAt: string;
          updatedAt: string;
        }>;
        storage?: {
          mode: string;
          objectStorageConfigured: boolean;
          provider: string;
          prefix: string;
        };
      }>(`/api/admin/artwork-brain/references${suffix}`);
    },

    uploadReferenceImage: async (payload: { dataUrl: string; fileName: string }) => {
      return request<{
        success: boolean;
        storageKey: string;
        imageRef: string;
        driver: "s3_compatible" | "posix";
        sizeBytes: number;
        mimeType: string;
        width: number | null;
        height: number | null;
      }>("/api/admin/artwork-brain/references/upload", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    createReference: async (payload: Record<string, unknown>) => {
      return request<{ success: boolean; reference: any }>("/api/admin/artwork-brain/references", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    updateReference: async (refId: string, payload: Record<string, unknown>) => {
      return request<{ success: boolean; reference: any }>(
        `/api/admin/artwork-brain/references/${encodeURIComponent(refId)}`,
        {
          method: "PUT",
          body: JSON.stringify(payload),
        }
      );
    },

    deleteReference: async (refId: string) => {
      return request<{ success: boolean; deletedId: string }>(
        `/api/admin/artwork-brain/references/${encodeURIComponent(refId)}`,
        { method: "DELETE" }
      );
    },
  },

  adminAiIntelligence: {
    getWorkspaceOverview: async (workspaceId: string) => {
      return request<{
        success: boolean;
        workspace: { id: string; name: string };
        effectiveTier: string;
        capabilities: {
          textBriefsConfigured: boolean;
          activeTextModel: string;
          imageGenerationConfigured: boolean;
          activeImageModel: string;
        };
        directions: Array<{
          id: string;
          label: string;
          shortLabel: string;
          description: string;
          paletteHint: string[];
          lineworkNote?: string;
          typographyPairing?: string;
        }>;
        visualIdentityDirections?: Array<{
          id: string;
          label: string;
          shortLabel: string;
          description: string;
          paletteHint: string[];
          lineworkNote?: string;
          typographyPairing?: string;
        }>;
        releases: Array<{
          id: string;
          title: string;
          releaseType: string;
          releaseDate: string | null;
          status: string;
          coverUrl?: string | null;
        }>;
        jobs: any[];
      }>(`/api/admin/ai-intelligence/workspaces/${encodeURIComponent(workspaceId)}/overview`);
    },

    generateCoverBrief: async (
      workspaceId: string,
      payload: {
        releaseId?: string;
        releaseTitle: string;
        moodOrTheme?: string;
        directionId?: string;
        sourceRequestId?: string;
        internalAdminNotes?: string;
        publishImmediately?: boolean;
      }
    ) => {
      return request<{ success: boolean; job: any }>(
        `/api/admin/ai-intelligence/workspaces/${encodeURIComponent(workspaceId)}/cover-art-brain/brief`,
        { method: "POST", body: JSON.stringify(payload) }
      );
    },

    generateCoverConcept: async (
      workspaceId: string,
      payload: {
        releaseId?: string;
        releaseTitle: string;
        prompt: string;
        directionId?: string;
        aspectRatio?: "1:1" | "4:5" | "16:9" | "9:16";
        confirmCreditUsage: boolean;
        sourceRequestId?: string;
        referenceImageDataUrl?: string;
        useLikenessReference?: boolean;
        likenessConsentGranted?: boolean;
        internalAdminNotes?: string;
        artistVisibleSummary?: string;
        publishImmediately?: boolean;
      }
    ) => {
      return request<{ success: boolean; job: any }>(
        `/api/admin/ai-intelligence/workspaces/${encodeURIComponent(workspaceId)}/cover-art-brain/generate-concept`,
        { method: "POST", body: JSON.stringify(payload) }
      );
    },

    publishJob: async (
      workspaceId: string,
      jobId: string,
      payload?: { artistVisibleNote?: string }
    ) => {
      return request<{ success: boolean; job: any }>(
        `/api/admin/ai-intelligence/workspaces/${encodeURIComponent(workspaceId)}/jobs/${encodeURIComponent(jobId)}/publish`,
        { method: "POST", body: JSON.stringify(payload || {}) }
      );
    },
  },

  phase3Intelligence: {
    getIdentityAnalysis: async (workspaceId: string) => {
      return request<{ success: boolean; report: any }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/intelligence/identity-analysis`
      );
    },
    runIdentityAnalysis: async (workspaceId: string, payload?: { useAi?: boolean }) => {
      return request<{ success: boolean; report: any }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/intelligence/identity-analysis`,
        { method: "POST", body: JSON.stringify(payload || {}) }
      );
    },
    recommendCreativeDirection: async (
      workspaceId: string,
      payload: {
        releaseId?: string;
        productionType?: "release_campaign" | "content_studio" | "epk_document";
        objective?: string;
        aspectRatio?: "1:1" | "4:5" | "9:16" | "16:9";
        conceptNotes?: string;
        useAi?: boolean;
      }
    ) => {
      return request<{ success: boolean; recommendation: any }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/intelligence/creative-direction-recommend`,
        { method: "POST", body: JSON.stringify(payload) }
      );
    },
    getContentIntelligence: async (workspaceId: string) => {
      return request<{ success: boolean; intelligence: any }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/content-studio/v2/intelligence`
      );
    },
    adaptContentCopy: async (
      workspaceId: string,
      payload: {
        itemId?: string;
        topic?: string;
        baseCaption?: string;
        pillarId?: string;
        platforms?: string[];
        useAi?: boolean;
      }
    ) => {
      return request<{
        success: boolean;
        source: "gemini" | "deterministic";
        adaptations: Array<{
          platform: string;
          platformLabel: string;
          hook: string;
          caption: string;
          cta: string;
          hashtags: string[];
          framingTip: string;
        }>;
      }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/content-studio/v2/intelligence/adapt-copy`,
        { method: "POST", body: JSON.stringify(payload) }
      );
    },
    runEpkAssist: async (
      workspaceId: string,
      payload?: {
        releaseId?: string;
        focusTone?: "editorial" | "concise_press" | "booking_pitch";
        saveAsDocumentDraft?: boolean;
        useAi?: boolean;
      }
    ) => {
      return request<{
        success: boolean;
        source: "gemini" | "deterministic";
        epkDraft: {
          artistName: string;
          tagline: string;
          shortBio: string;
          fullBio: string;
          sonicPositioning: string;
          releasePressSummary: string;
          verifiedHighlights: string[];
          discographyBullets: string[];
          approvedPhotoUrls: string[];
          socialLinks: Array<{ label: string; url: string }>;
          bookingEmail: string;
        };
        evidenceLedger: Array<{ claim: string; evidenceSource: string; verifiedRecordRef: string }>;
        missingFields: Array<{ key: string; label: string }>;
        persistedDocumentId?: string;
      }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/documents/epk-assist`,
        { method: "POST", body: JSON.stringify(payload || {}) }
      );
    },
    getCareerIntelligence: async (workspaceId: string, useAi = false) => {
      return request<{ success: boolean; report: any }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/career-intelligence${useAi ? "?useAi=true" : ""}`
      );
    },
    refreshCareerIntelligence: async (workspaceId: string, payload?: { useAi?: boolean }) => {
      return request<{ success: boolean; report: any }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/career-intelligence`,
        { method: "POST", body: JSON.stringify(payload || {}) }
      );
    },
    getReleaseAudioIntelligence: async (workspaceId: string, releaseId: string) => {
      return request<{
        success: boolean;
        releaseId: string;
        releaseTitle: string;
        trackCount: number;
        tracks: Array<{
          trackId: string;
          trackNumber: number;
          title: string;
          fileName: string;
          report: any;
        }>;
        distinctionNotice: string;
      }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/releases/${encodeURIComponent(releaseId)}/audio-intelligence`
      );
    },
    analyzeReleaseAudioIntelligence: async (
      workspaceId: string,
      releaseId: string,
      payload?: { trackId?: string; audioBase64?: string; fileName?: string }
    ) => {
      return request<{ success: boolean; report: any }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/releases/${encodeURIComponent(releaseId)}/audio-intelligence`,
        { method: "POST", body: JSON.stringify(payload || {}) }
      );
    },
    adminGetAnalytics: async () => {
      return request<{ success: boolean; analytics: any }>("/api/admin/creative-production/analytics");
    },
    adminRunIdentityAnalysis: async (workspaceId: string, payload?: { useAi?: boolean }) => {
      return request<{ success: boolean; report: any }>(
        `/api/admin/creative-production/workspaces/${encodeURIComponent(workspaceId)}/identity-analysis`,
        { method: "POST", body: JSON.stringify(payload || {}) }
      );
    },
    adminRecommendDirection: async (
      workspaceId: string,
      payload: {
        releaseId?: string;
        productionType?: "release_campaign" | "content_studio" | "epk_document";
        objective?: string;
        aspectRatio?: "1:1" | "4:5" | "9:16" | "16:9";
        overrideFamily?: string;
        overrideTemplateId?: string;
        conceptNotes?: string;
        useAi?: boolean;
      }
    ) => {
      return request<{ success: boolean; recommendation: any }>(
        `/api/admin/creative-production/workspaces/${encodeURIComponent(workspaceId)}/ai-direction-recommend`,
        { method: "POST", body: JSON.stringify(payload) }
      );
    },
  },

  productIntelligence: {
    getSummary: async () =>
      request<{
        success: boolean;
        summary: {
          totalResearchRecords: number;
          verifiedResearchCount: number;
          observedPatternCount: number;
          hypothesisCount: number;
          aiSuggestionCount: number;
          totalOpportunities: number;
          opportunitiesByDecision: Record<import("../types").OpportunityDecisionStatus, number>;
          roadmapCount: number;
          roadmapByHorizon: Record<import("../types").RoadmapHorizon, number>;
          prefersExistingImprovementsCount: number;
          providerSummary: {
            configured: boolean;
            activeTextModel: string;
            activeReasoningModel: string;
            activeImageModel: string;
          };
          externalResearchCapability: {
            liveWebSearchConfigured: false;
            status: string;
            note: string;
          };
        };
        domains: Array<{ id: import("../types").ProductIntelligenceDomain; label: string; description: string }>;
        evidenceTypeLabels: Record<import("../types").ResearchEvidenceType, string>;
        decisionStatusLabels: Record<import("../types").OpportunityDecisionStatus, string>;
      }>("/api/admin/product-intelligence/summary"),
    listResearch: async (params?: { domain?: string; evidenceType?: string }) => {
      const qs = new URLSearchParams();
      if (params?.domain) qs.set("domain", params.domain);
      if (params?.evidenceType) qs.set("evidenceType", params.evidenceType);
      const q = qs.toString();
      return request<{ success: boolean; records: import("../types").ProductResearchRecord[] }>(
        `/api/admin/product-intelligence/research${q ? `?${q}` : ""}`
      );
    },
    createResearch: async (payload: {
      domain: import("../types").ProductIntelligenceDomain;
      title: string;
      summary: string;
      evidenceType: import("../types").ResearchEvidenceType;
      sources?: import("../types").ProductResearchSourceRef[];
      regionFocus?: string;
      artistSegment?: string;
      tags?: string[];
    }) =>
      request<{ success: boolean; record: import("../types").ProductResearchRecord }>(
        "/api/admin/product-intelligence/research",
        { method: "POST", body: JSON.stringify(payload) }
      ),
    updateResearch: async (
      id: string,
      payload: Partial<{
        title: string;
        summary: string;
        evidenceType: import("../types").ResearchEvidenceType;
        sources: import("../types").ProductResearchSourceRef[];
      }>
    ) =>
      request<{ success: boolean; record: import("../types").ProductResearchRecord }>(
        `/api/admin/product-intelligence/research/${encodeURIComponent(id)}`,
        { method: "PATCH", body: JSON.stringify(payload) }
      ),
    listOpportunities: async (params?: { domain?: string; decisionStatus?: string }) => {
      const qs = new URLSearchParams();
      if (params?.domain) qs.set("domain", params.domain);
      if (params?.decisionStatus) qs.set("decisionStatus", params.decisionStatus);
      const q = qs.toString();
      return request<{ success: boolean; opportunities: import("../types").ProductOpportunityRecord[] }>(
        `/api/admin/product-intelligence/opportunities${q ? `?${q}` : ""}`
      );
    },
    synthesizeOpportunity: async (payload: {
      domain: import("../types").ProductIntelligenceDomain;
      question: string;
      linkedResearchIds?: string[];
    }) =>
      request<{
        success: boolean;
        configured?: boolean;
        code?: string;
        error?: string;
        model?: string;
        evidenceType?: "ai_suggestion";
        externalResearchStatus?: string;
        draft?: any;
      }>("/api/admin/product-intelligence/opportunities/synthesize", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    createOpportunity: async (payload: {
      title: string;
      domain: import("../types").ProductIntelligenceDomain;
      problemStatement: string;
      targetAudience?: string;
      existingSolutions?: string;
      limitationsOfExisting?: string;
      evidenceSummary?: string;
      evidenceType: import("../types").ResearchEvidenceType;
      linkedResearchIds?: string[];
      potentialDemand?: "low" | "medium" | "high" | "unknown";
      proposedSolution?: string;
      existingFeatureTarget?: string;
      prefersExistingImprovement?: boolean;
      technicalImplications?: string;
      financialImplications?: string;
      scoring?: Partial<import("../types").OpportunityScoringRubric>;
      aiGenerated?: boolean;
      aiModelUsed?: string;
    }) =>
      request<{ success: boolean; opportunity: import("../types").ProductOpportunityRecord }>(
        "/api/admin/product-intelligence/opportunities",
        { method: "POST", body: JSON.stringify(payload) }
      ),
    updateOpportunityDecision: async (
      id: string,
      payload: {
        decisionStatus: import("../types").OpportunityDecisionStatus;
        reason?: string;
        scoring?: Partial<import("../types").OpportunityScoringRubric>;
      }
    ) =>
      request<{ success: boolean; opportunity: import("../types").ProductOpportunityRecord }>(
        `/api/admin/product-intelligence/opportunities/${encodeURIComponent(id)}/decision`,
        { method: "PATCH", body: JSON.stringify(payload) }
      ),
    listRoadmap: async () =>
      request<{
        success: boolean;
        items: import("../types").ProductRoadmapItemRecord[];
        byHorizon: Record<import("../types").RoadmapHorizon, import("../types").ProductRoadmapItemRecord[]>;
      }>("/api/admin/product-intelligence/roadmap"),
    createRoadmapItem: async (payload: {
      title: string;
      description: string;
      horizon: import("../types").RoadmapHorizon;
      linkedOpportunityId?: string;
      existingAreaTargeted?: string;
      prefersExistingImprovement?: boolean;
      dependencies?: string[];
      resourceRequirements?: string;
      risks?: string[];
      targetQuarter?: string;
    }) =>
      request<{ success: boolean; item: import("../types").ProductRoadmapItemRecord }>(
        "/api/admin/product-intelligence/roadmap",
        { method: "POST", body: JSON.stringify(payload) }
      ),
    updateRoadmapItem: async (
      id: string,
      payload: Partial<{
        status: import("../types").RoadmapItemStatus;
        horizon: import("../types").RoadmapHorizon;
        targetQuarter: string;
      }>
    ) =>
      request<{ success: boolean; item: import("../types").ProductRoadmapItemRecord }>(
        `/api/admin/product-intelligence/roadmap/${encodeURIComponent(id)}`,
        { method: "PATCH", body: JSON.stringify(payload) }
      ),
  },

  characterIntelligence: {
    getMeta: async () =>
      request<{
        success: boolean;
        views: Array<{ key: import("../types").CharacterTurnaroundViewKey; label: string; defaultProvenanceFromFrontPortrait: string }>;
        styles: Array<{ id: import("../types").CharacterVisualStyle; label: string }>;
        representationTypes: Array<{
          id: import("../types").CharacterRepresentationType;
          label: string;
          description: string;
          requiresLikenessConsent: boolean;
        }>;
        providers: Array<{ id: string; label: string; configured: boolean; active: boolean }>;
      }>("/api/admin/character-intelligence/meta"),
    adminListCharacters: async (workspaceId?: string) => {
      const q = workspaceId ? `?workspaceId=${encodeURIComponent(workspaceId)}` : "";
      return request<{ success: boolean; characters: import("../types").CharacterProfileWithVersionsDTO[] }>(
        `/api/admin/character-intelligence/characters${q}`
      );
    },
    adminCreateCharacter: async (payload: {
      workspaceId: string;
      characterName: string;
      representationType: import("../types").CharacterRepresentationType;
      visualStyle: import("../types").CharacterVisualStyle;
      description?: string;
      storytellingUseCases?: string[];
      attributes?: import("../types").CharacterVisualAttributes;
      uncertainDetails?: string[];
      likenessConsentGranted?: boolean;
      likenessConsentScope?: string;
      linkedKhSessionCharacterId?: string;
      linkedReleaseContext?: string;
      referenceImageDataUri?: string;
    }) =>
      request<{ success: boolean; character: import("../types").CharacterProfileWithVersionsDTO }>(
        "/api/admin/character-intelligence/characters",
        { method: "POST", body: JSON.stringify(payload) }
      ),
    adminUpdateCharacter: async (
      characterId: string,
      payload: Partial<{
        characterName: string;
        description: string;
        visualStyle: import("../types").CharacterVisualStyle;
        attributes: import("../types").CharacterVisualAttributes;
        uncertainDetails: string[];
        linkedReleaseContext: string;
      }>
    ) =>
      request<{ success: boolean; character: import("../types").CharacterProfileWithVersionsDTO }>(
        `/api/admin/character-intelligence/characters/${encodeURIComponent(characterId)}`,
        { method: "PATCH", body: JSON.stringify(payload) }
      ),
    adminCreateVersion: async (
      characterId: string,
      payload: {
        mode?: "ai_generate" | "manual_upload";
        kind: import("../types").CharacterVersionKind;
        label?: string;
        viewsIncluded?: import("../types").CharacterTurnaroundViewKey[];
        whiteBackgroundGrid?: boolean;
        aspectRatio?: "1:1" | "4:5" | "16:9" | "9:16";
        notes?: string;
        isMasterReplacementRequest?: boolean;
        idempotencyKey?: string;
        imageDataUri?: string;
      }
    ) =>
      request<{
        success: boolean;
        reused?: boolean;
        version: import("../types").CharacterVersionRecord;
      }>(`/api/admin/character-intelligence/characters/${encodeURIComponent(characterId)}/versions`, {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    adminReviewVersion: async (
      characterId: string,
      versionId: string,
      payload: {
        decision: "approved" | "needs_correction" | "rejected";
        note?: string;
        promoteAsMaster?: boolean;
        confirmMasterReplacement?: boolean;
      }
    ) =>
      request<{
        success: boolean;
        libraryAssetId?: string;
        character: import("../types").CharacterProfileWithVersionsDTO;
      }>(
        `/api/admin/character-intelligence/characters/${encodeURIComponent(characterId)}/versions/${encodeURIComponent(versionId)}/review`,
        { method: "POST", body: JSON.stringify(payload) }
      ),
    adminFetchVersionBlob: async (characterId: string, versionId: string): Promise<Blob> => {
      const token = getStoredToken();
      const res = await fetch(
        `/api/admin/character-intelligence/characters/${encodeURIComponent(characterId)}/versions/${encodeURIComponent(versionId)}/file`,
        {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          credentials: "same-origin",
        }
      );
      if (!res.ok) throw new Error(`Character asset unavailable (${res.status})`);
      return res.blob();
    },
    workspaceListApprovedCharacters: async (workspaceId: string) =>
      request<{ success: boolean; characters: import("../types").CharacterProfilePublicDTO[] }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/characters/approved`
      ),
    workspaceSetLikenessConsent: async (
      workspaceId: string,
      characterId: string,
      payload: { granted: boolean; scope?: string }
    ) =>
      request<{ success: boolean; character: import("../types").CharacterProfilePublicDTO }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/characters/${encodeURIComponent(characterId)}/likeness-consent`,
        { method: "POST", body: JSON.stringify(payload) }
      ),
    workspaceFetchVersionBlob: async (
      workspaceId: string,
      characterId: string,
      versionId: string
    ): Promise<Blob> => {
      const token = getStoredToken();
      const res = await fetch(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/characters/${encodeURIComponent(characterId)}/versions/${encodeURIComponent(versionId)}/file`,
        {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          credentials: "same-origin",
        }
      );
      if (!res.ok) throw new Error(`Character asset unavailable (${res.status})`);
      return res.blob();
    },
  },
};
