import type {
  ArtistDNARecord,
  AssetRecord,
  CreativeMemoryItemRecord,
  CreativeRequestRecord,
  ProductionJobRecord,
  ReleaseRecord,
  ReleaseStatus,
} from "../db.js";
import { sanitizeCampaignPackageForArtist } from "./releaseCampaignEngine.js";

export type CanonicalReleaseType = "Single" | "EP" | "Album" | "Mixtape" | "Remix" | "Deluxe";

export type ReleaseDeliverableStage =
  | "cover_milestone"
  | "announcement"
  | "pre_release"
  | "teasers"
  | "countdown"
  | "release_day"
  | "post_release";

export type ReleaseDeliverableStatus =
  | "suggested_opportunity"
  | "requested"
  | "in_production"
  | "awaiting_review"
  | "revision_requested"
  | "approved"
  | "delivered";

export type CoverMilestoneStatus =
  | "not_requested"
  | "requested"
  | "in_production"
  | "awaiting_review"
  | "revision_requested"
  | "approved"
  | "delivered";

export interface CoverMilestoneState {
  status: CoverMilestoneStatus;
  coverUnlocked: boolean;
  label: string;
  summary: string;
  latestRequestId?: string;
  latestJobId?: string;
  clientReviewVersionsCount: number;
  deliveredAssets: AssetRecord[];
  coverUrl?: string;
}

export type CanonicalRolloutStage = "foundation" | "pre_release" | "release_day" | "post_release";

export interface RolloutStageSummary {
  stage: CanonicalRolloutStage;
  label: string;
  description: string;
  unlocked: boolean;
  items: ReleasePlanDeliverableItem[];
}

export interface ReleasePlanDeliverableItem {
  key: string;
  title: string;
  stage: ReleaseDeliverableStage;
  stageLabel: string;
  rolloutStage: CanonicalRolloutStage;
  rolloutStageLabel: string;
  dayOffset: number;
  offsetLabel: string;
  targetDate: string | null;
  status: ReleaseDeliverableStatus;
  completedAt?: string;
  isCoverMilestone: boolean;
  unlocked: boolean;
  lockReason?: string;
  serviceId: string;
  serviceName: string;
  assignedStudio: string;
  format: string;
  recommendedPlatforms: string[];
  description: string;
  whyItMatters: string;
  rationale: string;
  briefHint: string;
  includedByTier: boolean;
  commissionable: boolean;
  recommendedForRelease: boolean;
  priorityScore: number;
  entitlementNote: string;
  proRecommended?: boolean;
  requestId?: string;
  jobId?: string;
  jobStatus?: string;
  clientReviewCount?: number;
  deliveredAssets: AssetRecord[];
}

export interface ReleaseTimelinePhaseSummary {
  stage: ReleaseDeliverableStage;
  label: string;
  description: string;
  windowLabel: string;
  targetDate: string | null;
  unlocked: boolean;
  status: "locked" | "cancelled" | "paused" | "completed" | "in_progress" | "awaiting_review" | "upcoming";
  items: ReleasePlanDeliverableItem[];
}

export interface SanitizedReleaseJob extends Omit<ProductionJobRecord, "internalNotes"> {
  internalNotes?: never;
}

export interface ReleaseBlueprintDocument {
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
  recommendedNextAction: string;
  honestDisclosure: string;
  updatedAt: string;
  source: "artist_edited" | "release_grounded";
}

export interface ArtistReleasePlan {
  releaseId: string;
  releaseTitle: string;
  releaseType: string;
  releaseStatus: ReleaseStatus;
  releaseDate: string;
  previousReleaseDate?: string;
  postponedReason?: string;
  daysUntilRelease: number | null;
  coverMilestone: CoverMilestoneState;
  timelinePhases: ReleaseTimelinePhaseSummary[];
  stageGroups: RolloutStageSummary[];
  deliverables: ReleasePlanDeliverableItem[];
  releaseAssets: AssetRecord[];
  activeJobs: SanitizedReleaseJob[];
  releaseBlueprint: ReleaseBlueprintDocument;
  campaignPackage?: ReturnType<typeof sanitizeCampaignPackageForArtist>;
  stats: {
    suggested: number;
    requested: number;
    inProduction: number;
    awaitingReview: number;
    revisionRequested: number;
    approved: number;
    delivered: number;
    total: number;
  };
  personalizationContext: {
    artistName: string;
    genre: string;
    subgenre?: string;
    visualDirection?: string;
    visualMood?: string;
    preferredImagery?: string;
    typographyCharacter?: string;
    preferredReleaseStyle?: string;
    trackCount: number;
    platforms: string[];
    memorySignalsUsed: string[];
  };
  entitlementContext: {
    planTier: string;
    isPro: boolean;
    revisionLimit: number;
    capabilities: string[];
  };
  warnings: string[];
}

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export function validateReleaseDateInput(
  rawDate: unknown,
  options?: { required?: boolean }
): { ok: true; value?: string } | { ok: false; error: string } {
  if (rawDate === undefined || rawDate === null || rawDate === "") {
    if (options?.required) {
      return { ok: false, error: "Release date is required in YYYY-MM-DD format" };
    }
    return { ok: true, value: undefined };
  }
  if (typeof rawDate !== "string") {
    return { ok: false, error: "Release date must be a YYYY-MM-DD string" };
  }
  const trimmed = rawDate.trim();
  const datePart = trimmed.includes("T") ? trimmed.split("T")[0] : trimmed;
  if (!ISO_DATE_REGEX.test(datePart)) {
    return { ok: false, error: "Release date must use YYYY-MM-DD format" };
  }
  const [y, m, d] = datePart.split("-").map((n) => Number(n));
  const parsed = new Date(Date.UTC(y, m - 1, d));
  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.getUTCFullYear() !== y ||
    parsed.getUTCMonth() !== m - 1 ||
    parsed.getUTCDate() !== d
  ) {
    return { ok: false, error: `Invalid calendar date: ${datePart}` };
  }
  if (y < 1950 || y > 2100) {
    return { ok: false, error: "Release year must be between 1950 and 2100" };
  }
  return { ok: true, value: datePart };
}

export function addDaysToIsoDate(baseDate: string, offsetDays: number): string | null {
  const valid = validateReleaseDateInput(baseDate);
  if (!valid.ok || !valid.value) return null;
  const [y, m, d] = valid.value.split("-").map((n) => Number(n));
  const ms = Date.UTC(y, m - 1, d) + offsetDays * 86400000;
  return new Date(ms).toISOString().split("T")[0];
}

export function computeDaysUntilIsoDate(targetDate?: string): number | null {
  const valid = validateReleaseDateInput(targetDate);
  if (!valid.ok || !valid.value) return null;
  const [y, m, d] = valid.value.split("-").map((n) => Number(n));
  const now = new Date();
  const todayMs = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const targetMs = Date.UTC(y, m - 1, d);
  return Math.round((targetMs - todayMs) / 86400000);
}

export function normalizeReleaseType(raw?: string): CanonicalReleaseType {
  const val = (raw || "").trim().toLowerCase();
  if (val === "ep" || val.includes("extended")) return "EP";
  if (val === "album" || val === "lp" || val.includes("full")) return "Album";
  if (val === "mixtape") return "Mixtape";
  if (val === "remix") return "Remix";
  if (val === "deluxe") return "Deluxe";
  return "Single";
}

const DOWNSTREAM_COVER_EXCLUSION_PATTERN =
  /\b(animated|motion|canvas|teaser|snippet|reveal|promo|promotion|social|instagram|tiktok|youtube|reel|reels|story|stories|carousel|banner|banners|lyric|lyrics|countdown|announcement|announce|pre-save|presave|press|epk|one-sheet|onesheet|kit|pack|bundle|ads|campaign|using|featuring|with)\b/i;

export function extractReleaseAssetKeyFromInput(input: {
  releaseAssetKey?: string;
  serviceId?: string;
  serviceName?: string;
  requestType?: string;
  metadata?: Record<string, any>;
}): string | undefined {
  const explicit = input.releaseAssetKey || input.metadata?.releaseAssetKey;
  if (typeof explicit === "string" && explicit.trim()) {
    return explicit.trim().toLowerCase().replace(/_/g, "-");
  }
  const sid = (input.serviceId || "").trim().toLowerCase();
  if (sid === "cover_design" || sid === "cover_artwork" || sid === "cover-artwork" || sid === "cover-art") {
    return "cover-artwork";
  }

  const combined = `${input.serviceId || ""} ${input.serviceName || ""} ${input.requestType || ""}`.toLowerCase();
  if (combined.includes("apple motion") || combined.includes("apple music motion")) return "apple-motion-artwork";
  if (combined.includes("visualizer") || combined.includes("waveform")) return "visualizer-short-loop";
  if (combined.includes("animated cover") || combined.includes("animated-cover")) return "animated-cover";
  if (combined.includes("spotify canvas") || combined.includes("spotify-canvas") || combined.includes("canvas")) return "spotify-canvas";
  if (combined.includes("lyric visual") || combined.includes("lyric-visual") || combined.includes("lyric video")) return "lyric-visual";
  if (combined.includes("lyric card") || combined.includes("lyric-cards") || combined.includes("lyric")) return "lyric-cards";
  if (combined.includes("announcement") || combined.includes("out soon")) return "release-announcement";
  if (combined.includes("pre-save") || combined.includes("presave") || combined.includes("pre_save")) return "pre-save-promo-kit";
  if (combined.includes("countdown")) return "countdown-graphics";
  if (combined.includes("teaser") || combined.includes("snippet") || combined.includes("motion")) return "release-motion-package";
  if (combined.includes("instagram")) return "instagram-assets";
  if (combined.includes("tiktok")) return "tiktok-assets";
  if (combined.includes("youtube")) return "youtube-assets";
  if (combined.includes("banner") || combined.includes("streaming")) return "streaming-banners";
  if (combined.includes("performance") || combined.includes("live clip")) return "performance-snippets";
  if (combined.includes("storytelling") || combined.includes("track breakdown") || combined.includes("behind the") || combined.includes("bts")) return "storytelling-content";
  if (combined.includes("press") || combined.includes("one-sheet")) return "press-onesheet";
  if (combined.includes("epk")) return "epk";

  if (
    !DOWNSTREAM_COVER_EXCLUSION_PATTERN.test(combined) &&
    (combined.includes("cover_artwork") ||
      combined.includes("cover-artwork") ||
      combined.includes("cover_design") ||
      combined.includes("cover art") ||
      combined.includes("album cover") ||
      combined.includes("single cover") ||
      combined.includes("ep cover") ||
      combined.includes("artwork master") ||
      combined.includes("cover artwork") ||
      combined.includes("cover design") ||
      combined.includes("album artwork"))
  ) {
    return "cover-artwork";
  }
  return undefined;
}

export function isCoverArtworkRequest(input: {
  releaseAssetKey?: string;
  serviceId?: string;
  serviceName?: string;
  requestType?: string;
  metadata?: Record<string, any>;
}): boolean {
  const key = extractReleaseAssetKeyFromInput(input);
  if (key === "cover-artwork") return true;
  if (key && key !== "cover-artwork") return false;
  const sid = (input.serviceId || "").trim().toLowerCase();
  if (sid === "cover_design" || sid === "cover_artwork" || sid === "cover-artwork" || sid === "cover-art") {
    return true;
  }
  const combined = `${input.serviceId || ""} ${input.serviceName || ""} ${input.requestType || ""}`.toLowerCase().trim();
  if (DOWNSTREAM_COVER_EXCLUSION_PATTERN.test(combined)) return false;
  return (
    combined === "cover_design" ||
    combined === "cover_artwork" ||
    combined === "cover-artwork" ||
    combined.includes("cover art") ||
    combined.includes("cover design") ||
    combined.includes("album artwork")
  );
}

export function sanitizeJobForArtistClient(job: ProductionJobRecord): SanitizedReleaseJob {
  const copy: any = { ...job };
  delete copy.internalNotes;
  delete copy.assignedAdminId;
  delete copy.intelligenceSnapshot;
  delete copy.qcReviews;
  delete copy.blockedBy;
  delete copy.artDirectionPrompt;
  delete copy.artDirectionRecipeId;
  delete copy.artDirectionRecipes;
  delete copy.internalGenerationMeta;
  if (copy.adminApproval && typeof copy.adminApproval === "object") {
    copy.adminApproval = {
      approvedAt: copy.adminApproval.approvedAt,
      approvedByName: copy.adminApproval.approvedByName,
    };
  }
  if (copy.creativeDirection && typeof copy.creativeDirection === "object") {
    const dirCopy = { ...copy.creativeDirection };
    delete dirCopy.selectedBy;
    delete dirCopy.prompt;
    delete dirCopy.recipeId;
    copy.creativeDirection = dirCopy;
  }
  if (Array.isArray(copy.assignmentHistory)) {
    copy.assignmentHistory = copy.assignmentHistory.map((entry: any) => ({
      studio: entry.studio,
      producer: entry.producer,
      assignedAt: entry.assignedAt,
    }));
  }
  if (Array.isArray(copy.history)) {
    copy.history = copy.history.filter((h: any) => h.visibility !== "internal");
  }
  if (Array.isArray(copy.deliverables)) {
    copy.deliverables = copy.deliverables.map((d: any) => ({
      ...d,
      versions: Array.isArray(d.versions)
        ? d.versions
            .filter(
              (v: any) =>
                v.status !== "internal" &&
                v.status !== "internal_review" &&
                v.artifactOrigin !== "ai_generated_draft"
            )
            .map((v: any) => {
              const vCopy = { ...v };
              delete vCopy.internalPrompt;
              delete vCopy.recipeId;
              delete vCopy.generationModel;
              return {
                ...vCopy,
                comments: Array.isArray(v.comments)
                  ? v.comments.filter((c: any) => c.authorRole !== "internal")
                  : [],
              };
            })
        : [],
    }));
  }
  return copy as SanitizedReleaseJob;
}

function getRequestReleaseId(req: CreativeRequestRecord): string | undefined {
  return req.releaseId || (req as any).metadata?.releaseId;
}

function getJobReleaseId(job: ProductionJobRecord, requests: CreativeRequestRecord[]): string | undefined {
  if (job.releaseId) return job.releaseId;
  if (job.requestId) {
    const linked = requests.find((r) => r.id === job.requestId);
    if (linked) return getRequestReleaseId(linked);
  }
  return undefined;
}

export function resolveCoverMilestoneState(
  release: ReleaseRecord,
  requests: CreativeRequestRecord[],
  jobs: ProductionJobRecord[],
  assets: AssetRecord[]
): CoverMilestoneState {
  const promoOnlyTags = new Set([
    "social_promo",
    "promo_pack",
    "release-announcement",
    "announcement",
    "teaser",
    "countdown",
    "banner",
    "poster",
  ]);
  const isPromoAsset = (a: AssetRecord) => {
    const rKey = String(a.metadata?.releaseAssetKey || "").toLowerCase();
    if (rKey && rKey !== "cover-artwork" && rKey !== "cover_artwork") return true;
    const purpose = String(a.metadata?.artworkPurpose || "").toLowerCase();
    if (purpose === "artist_visual" || purpose === "promotional_artwork") return true;
    if (a.metadata?.source === "release_campaign_package") return true;
    const kindStr = String(a.assetKind || "").toLowerCase();
    if (kindStr === "campaign_deliverable" || kindStr === "campaign_promo_post") return true;
    const tags = Array.isArray(a.tags) ? a.tags.map((t) => String(t).toLowerCase()) : [];
    return tags.some((t) => promoOnlyTags.has(t));
  };

  const rawRelAssets = assets
    .filter(
      (a) =>
        a.workspaceId === release.workspaceId &&
        a.releaseId === release.id &&
        (a as any).archived !== true &&
        !(a as any).supersededByAssetId &&
        !isPromoAsset(a) &&
        (a.id === release.coverAssetId ||
          a.category === "cover" ||
          (a.category as string) === "artwork" ||
          a.tags?.includes("cover-art") ||
          a.tags?.includes("cover-artwork") ||
          a.metadata?.releaseAssetKey === "cover-artwork") &&
        (a as any).status !== "needs_revision" &&
        (a as any).status !== "in_review"
    )
    .sort((a, b) => {
      if (a.id === release.coverAssetId) return -1;
      if (b.id === release.coverAssetId) return 1;
      return String(b.createdAt || "").localeCompare(String(a.createdAt || ""));
    });

  const seenAssetUrls = new Set<string>();
  const relAssets: AssetRecord[] = [];
  for (const asset of rawRelAssets) {
    const normUrl = String(asset.url || "").trim().split("#")[0];
    if (normUrl && seenAssetUrls.has(normUrl)) continue;
    if (normUrl) seenAssetUrls.add(normUrl);
    relAssets.push(asset);
  }

  const coverRequests = requests
    .filter((r) => r.workspaceId === release.workspaceId && getRequestReleaseId(r) === release.id)
    .filter((r) =>
      isCoverArtworkRequest({
        serviceId: r.serviceId,
        serviceName: r.serviceName,
        requestType: r.requestType,
        releaseAssetKey: r.releaseAssetKey,
        metadata: (r as any).metadata,
      })
    )
    .sort((a, b) => (b.updatedAt || b.createdAt || "").localeCompare(a.updatedAt || a.createdAt || ""));

  const coverJobs = jobs
    .filter((j) => j.workspaceId === release.workspaceId && getJobReleaseId(j, requests) === release.id)
    .filter((j) => {
      const linkedReq = j.requestId ? requests.find((r) => r.id === j.requestId) : undefined;
      return isCoverArtworkRequest({
        serviceId: j.serviceId,
        serviceName: j.serviceName,
        requestType: linkedReq?.requestType,
        releaseAssetKey: j.releaseAssetKey || linkedReq?.releaseAssetKey,
        metadata: (linkedReq as any)?.metadata,
      });
    })
    .filter((j) => j.status !== "CANCELLED")
    .sort((a, b) => (b.updatedAt || b.createdAt || "").localeCompare(a.updatedAt || a.createdAt || ""));

  const latestJob = coverJobs[0];
  const latestReq = coverRequests.find((r) => r.status !== "cancelled") || coverRequests[0];

  const clientReviewVersionsCount = latestJob
    ? (latestJob.deliverables || []).reduce(
        (acc, d) =>
          acc +
          (d.versions || []).filter((v) => v.status !== "internal" && v.status !== "internal_review").length,
        0
      )
    : 0;

  const activeMasterAsset = release.coverAssetId
    ? relAssets.find((a) => a.id === release.coverAssetId) || relAssets[0]
    : relAssets[0];

  const coverUrl =
    activeMasterAsset?.url ||
    release.coverUrl ||
    (latestJob?.deliverables || [])
      .flatMap((d) => d.versions || [])
      .filter((v) => v.status === "approved" || v.status === "delivered")
      .map((v) => v.fileUrl || v.previewUrl)[0];

  if (
    latestJob?.status === "DELIVERED" ||
    relAssets.length > 0 ||
    (release.coverStatus === "delivered" && Boolean(coverUrl))
  ) {
    return {
      status: "delivered",
      coverUnlocked: true,
      label: "Cover Artwork Delivered",
      summary: "Master Cover Artwork is delivered and stored in your Release Library. Downstream rollout deliverables are unlocked.",
      latestRequestId: latestReq?.id,
      latestJobId: latestJob?.id,
      clientReviewVersionsCount,
      deliveredAssets: relAssets,
      coverUrl,
    };
  }

  if (
    latestJob?.status === "APPROVED" ||
    Boolean(release.coverUrl) ||
    (release.coverStatus === "approved" && Boolean(coverUrl))
  ) {
    return {
      status: "approved",
      coverUnlocked: true,
      label: "Cover Artwork Approved",
      summary: "Cover Artwork is approved and anchors the visual identity for all downstream rollout assets.",
      latestRequestId: latestReq?.id,
      latestJobId: latestJob?.id,
      clientReviewVersionsCount,
      deliveredAssets: relAssets,
      coverUrl,
    };
  }

  if (latestJob?.status === "REVISION_REQUESTED" || latestReq?.lifecycleStatus === "REVISION_REQUESTED") {
    return {
      status: "revision_requested",
      coverUnlocked: false,
      label: "Cover Revision In Progress",
      summary: "Studio producers are refining your cover artwork based on your revision feedback before unlocking rollout assets.",
      latestRequestId: latestReq?.id,
      latestJobId: latestJob?.id,
      clientReviewVersionsCount,
      deliveredAssets: relAssets,
      coverUrl,
    };
  }

  if (latestJob?.status === "CLIENT_REVIEW" || latestReq?.lifecycleStatus === "CLIENT_REVIEW") {
    return {
      status: "awaiting_review",
      coverUnlocked: false,
      label: "Cover Ready For Your Review",
      summary: "Review and approve your cover artwork proof to unlock announcement graphics, teasers, and streaming banners.",
      latestRequestId: latestReq?.id,
      latestJobId: latestJob?.id,
      clientReviewVersionsCount,
      deliveredAssets: relAssets,
      coverUrl,
    };
  }

  if (
    latestJob &&
    ["TRIAGED", "IN_PRODUCTION", "INTERNAL_REVIEW"].includes(latestJob.status)
  ) {
    return {
      status: "in_production",
      coverUnlocked: false,
      label: "Cover Artwork In Studio Production",
      summary: "KeedoHub Studio is crafting your 3000×3000px master cover artwork. Rollout kits unlock upon your approval.",
      latestRequestId: latestReq?.id,
      latestJobId: latestJob?.id,
      clientReviewVersionsCount,
      deliveredAssets: relAssets,
      coverUrl,
    };
  }

  if (latestJob || (latestReq && latestReq.status !== "cancelled")) {
    return {
      status: "requested",
      coverUnlocked: false,
      label: "Cover Artwork Requested",
      summary: "Cover artwork request is queued with KeedoHub Studio. Rollout deliverables remain locked until the cover is approved.",
      latestRequestId: latestReq?.id,
      latestJobId: latestJob?.id,
      clientReviewVersionsCount,
      deliveredAssets: relAssets,
      coverUrl,
    };
  }

  return {
    status: "not_requested",
    coverUnlocked: false,
    label: "Cover Artwork Required First",
    summary: "Cover artwork anchors the entire visual rollout. Submit a Cover Artwork request (or attach approved artwork) first to unlock downstream rollout deliverables.",
    clientReviewVersionsCount: 0,
    deliveredAssets: relAssets,
    coverUrl: release.coverUrl,
  };
}

const NON_COVER_ASSET_TAGS = new Set([
  "social_promo",
  "promo_pack",
  "release-announcement",
  "announcement",
  "teaser",
  "countdown",
  "banner",
  "poster",
  "motion-canvas",
  "release-motion-package",
  "campaign-deliverable",
  "promo-pack",
]);

/**
 * Determines whether a workspace asset is genuinely dropped music cover art
 * (excluding promo graphics, artist portraits/visuals, campaign deliverables,
 * audio, video, documents, and archived/superseded assets).
 */
export function isEligibleDroppedMusicCoverAsset(asset: AssetRecord | undefined | null): boolean {
  if (!asset) return false;
  if ((asset as any).archived === true || (asset as any).supersededByAssetId) return false;
  const assetStatus = String((asset as any).status || "").toLowerCase();
  if (assetStatus === "archived" || assetStatus === "superseded" || assetStatus === "needs_revision" || assetStatus === "in_review") {
    return false;
  }

  const category = String(asset.category || "").toLowerCase();
  if (["audio", "video", "document"].includes(category)) return false;

  const mime = String(asset.mimeType || "").toLowerCase();
  if (mime.startsWith("audio/") || mime.startsWith("video/") || mime === "application/pdf") {
    return false;
  }

  const url = String(asset.url || "").trim();
  if (!url) return false;
  if (/^javascript:|^vbscript:/i.test(url)) return false;

  const kind = String(asset.assetKind || "").toLowerCase();
  if (kind === "campaign_deliverable" || kind === "campaign_promo_post" || kind === "audio" || kind === "document") {
    return false;
  }

  const source = String(asset.metadata?.source || "").toLowerCase();
  if (source === "release_campaign_package") return false;

  const purpose = String(asset.metadata?.artworkPurpose || "").toLowerCase();
  if (purpose && purpose !== "cover_artwork") return false;

  const releaseAssetKey = String(asset.metadata?.releaseAssetKey || "").toLowerCase();
  if (releaseAssetKey && releaseAssetKey !== "cover_artwork" && releaseAssetKey !== "cover-artwork") {
    return false;
  }

  const tags = Array.isArray(asset.tags) ? asset.tags.map((t) => String(t).toLowerCase()) : [];
  if (tags.some((t) => NON_COVER_ASSET_TAGS.has(t))) {
    return false;
  }

  return (
    category === "cover" ||
    kind === "cover" ||
    source === "artist_artwork_studio" ||
    releaseAssetKey === "cover_artwork" ||
    releaseAssetKey === "cover-artwork" ||
    tags.includes("cover-artwork") ||
    tags.includes("cover_artwork") ||
    tags.includes("cover-art")
  );
}

export function canRequestReleaseAsset(
  release: ReleaseRecord,
  reqInput: {
    serviceId?: string;
    serviceName?: string;
    requestType?: string;
    releaseAssetKey?: string;
    metadata?: Record<string, any>;
  },
  requests: CreativeRequestRecord[],
  jobs: ProductionJobRecord[],
  assets: AssetRecord[]
):
  | { allowed: true; isCoverRequest: boolean; coverMilestone: CoverMilestoneState }
  | {
      allowed: false;
      code: "RELEASE_CANCELLED" | "COVER_APPROVAL_REQUIRED" | "DUPLICATE_ACTIVE_COVER_REQUEST";
      reason: string;
      coverMilestone: CoverMilestoneState;
    } {
  const coverMilestone = resolveCoverMilestoneState(release, requests, jobs, assets);

  if (release.status === "cancelled") {
    return {
      allowed: false,
      code: "RELEASE_CANCELLED",
      reason: `Release "${release.title}" is cancelled and cannot accept new studio production requests. Restore or create a new release first.`,
      coverMilestone,
    };
  }

  const isCover = isCoverArtworkRequest(reqInput);
  if (isCover) {
    const activeCoverRequest = requests.find((r) => {
      if (r.workspaceId !== release.workspaceId) return false;
      const reqRelId = r.releaseId || (r as any).metadata?.releaseId;
      if (reqRelId !== release.id) return false;
      if (
        !isCoverArtworkRequest({
          serviceId: r.serviceId,
          serviceName: r.serviceName,
          requestType: r.requestType,
          releaseAssetKey: r.releaseAssetKey,
          metadata: (r as any).metadata,
        })
      ) {
        return false;
      }
      if (r.status === "cancelled" || r.status === "completed") return false;
      const linkedJob = jobs.find((j) => j.requestId === r.id);
      const effectiveLifecycle = linkedJob?.status || r.lifecycleStatus || "";
      if (["APPROVED", "DELIVERED", "CANCELLED"].includes(effectiveLifecycle)) return false;
      return true;
    });
    if (
      activeCoverRequest ||
      coverMilestone.status === "requested" ||
      coverMilestone.status === "in_production" ||
      coverMilestone.status === "awaiting_review" ||
      coverMilestone.status === "revision_requested"
    ) {
      const detailLabel =
        activeCoverRequest && coverMilestone.status === "approved"
          ? "Active Studio Commission"
          : coverMilestone.label;
      return {
        allowed: false,
        code: "DUPLICATE_ACTIVE_COVER_REQUEST",
        reason: `An active Cover Artwork request (${detailLabel}) is already in progress for "${release.title}". Review or complete the active commission instead of creating a duplicate.`,
        coverMilestone,
      };
    }
    return { allowed: true, isCoverRequest: true, coverMilestone };
  }

  const isDistributionAssistance =
    reqInput.serviceId === "distribution-assistance" ||
    reqInput.requestType === "distribution_assistance";
  if (isDistributionAssistance) {
    return { allowed: true, isCoverRequest: false, coverMilestone };
  }

  if (!coverMilestone.coverUnlocked) {
    return {
      allowed: false,
      code: "COVER_APPROVAL_REQUIRED",
      reason:
        "Cover artwork is Milestone 1 for every release. Please request and approve Cover Artwork (or attach approved cover art) before commissioning downstream rollout deliverables.",
      coverMilestone,
    };
  }

  return { allowed: true, isCoverRequest: false, coverMilestone };
}

interface BlueprintItemDef {
  key: string;
  title: string;
  stage: ReleaseDeliverableStage;
  rolloutStage: CanonicalRolloutStage;
  dayOffset: number;
  serviceId: string;
  serviceName: string;
  assignedStudio: string;
  format: string;
  proRecommended?: boolean;
  description: string;
  whyItMatters: string;
  rationale: string;
  briefHint: string;
}

const ROLLOUT_STAGE_META: Record<CanonicalRolloutStage, { label: string; description: string }> = {
  foundation: {
    label: "1. Foundation",
    description: "Lock your release identity, cover artwork, audio tracks, and messaging before promotion starts.",
  },
  pre_release: {
    label: "2. Pre-release",
    description: "Build momentum before drop day with announcement visuals, pre-save creatives, teasers, and countdown frames.",
  },
  release_day: {
    label: "3. Release Day",
    description: "Turn streams into fans on launch day with 'Out Now' banners, vertical clips, and press materials.",
  },
  post_release: {
    label: "4. Post-release",
    description: "Keep discovery going in weeks 2–4 with lyric moments, performance clips, and behind-the-scenes stories.",
  },
};

const RELEASE_BLUEPRINT: BlueprintItemDef[] = [
  {
    key: "cover-artwork",
    title: "Master Cover Artwork",
    stage: "cover_milestone",
    rolloutStage: "foundation",
    dayOffset: -28,
    serviceId: "cover_design",
    serviceName: "Cover Artwork Design",
    assignedStudio: "artwork",
    format: "3000×3000px 300DPI Master + Alternate Crops",
    description: "Your primary release square cover image used across Spotify, Apple Music, Boomplay, Audiomack, and promo assets.",
    whyItMatters: "Anchors your release's visual world so every teaser, pre-save link, and banner looks cohesive.",
    rationale: "Visual anchor for DSP ingestion, pre-save pages, and every downstream campaign asset.",
    briefHint: "Include mood references, visual texture/imagery direction, typography vibe, and song story.",
  },
  {
    key: "release-announcement",
    title: "Release Announcement & Pre-Save Kit",
    stage: "announcement",
    rolloutStage: "pre_release",
    dayOffset: -21,
    serviceId: "social_media",
    serviceName: "Pre-Save & Announcement Graphics",
    assignedStudio: "content",
    format: "1:1, 4:5 Feed + 9:16 Story Suite",
    description: "Coordinated announcement graphics introducing the release title, cover art, and pre-save call-to-action.",
    whyItMatters: "Signals an upcoming drop to early listeners and gives fans a clear action before release night.",
    rationale: "Announces release date with unified cover typography and pre-save call-to-action.",
    briefHint: "Highlight pre-save link and release date reveal date.",
  },
  {
    key: "spotify-canvas",
    title: "Spotify Canvas (9:16 Loop)",
    stage: "pre_release",
    rolloutStage: "release_day",
    dayOffset: -14,
    serviceId: "motion_animation",
    serviceName: "Spotify Canvas 9:16 Motion Loop",
    assignedStudio: "motion",
    format: "9:16 8s Seamless Vertical Loop (Spotify)",
    proRecommended: true,
    description: "Dedicated 8-second 9:16 looping visual backdrop extending your cover artwork inside Spotify playback.",
    whyItMatters: "Increases repeat listening and share-to-story visual recognition when listeners stream your track.",
    rationale: "Loops seamlessly on Spotify Now Playing screens without text clutter.",
    briefHint: "Specify focal loop element and atmosphere from your approved cover artwork.",
  },
  {
    key: "apple-motion-artwork",
    title: "Apple Music Motion Artwork",
    stage: "pre_release",
    rolloutStage: "release_day",
    dayOffset: -12,
    serviceId: "motion_animation",
    serviceName: "Apple Music Animated Cover Loop",
    assignedStudio: "motion",
    format: "1:1 Square + 3:4 Tall Storefront Motion",
    proRecommended: true,
    description: "Living album cover loop engineered cleanly for Apple Music 1:1 and 3:4 storefront specs.",
    whyItMatters: "Turns your Apple Music release page into an immersive living cover on launch day.",
    rationale: "Compliant Apple Music animated artwork without badges or promotional URL overlays.",
    briefHint: "Describe subtle depth parallax or lighting pulse matching your cover texture.",
  },
  {
    key: "visualizer-short-loop",
    title: "Streaming Visualizer & Short Loop",
    stage: "release_day",
    rolloutStage: "release_day",
    dayOffset: 1,
    serviceId: "motion_animation",
    serviceName: "Visualizer & Waveform Short Loop",
    assignedStudio: "motion",
    format: "9:16 & 1:1 Audio Hook Visualizer Loop",
    description: "Looping visualizer framing your chorus audio hook for YouTube Shorts, Reels previews, and bio embeds.",
    whyItMatters: "Gives listeners an instant visual audio hook loop on launch week without heavy video production.",
    rationale: "Pairs cover artwork and rhythmic audio cue cleanly for short-form streaming discovery.",
    briefHint: "Provide your 15-second chorus hook timestamp and headline line.",
  },
  {
    key: "streaming-banners",
    title: "Streaming Profile & Editorial Banners",
    stage: "pre_release",
    rolloutStage: "release_day",
    dayOffset: -14,
    serviceId: "social_media",
    serviceName: "DSP Profile Headers & Banners",
    assignedStudio: "artwork",
    format: "Spotify Header, YouTube Banner, Apple Profile",
    description: "Widescreen profile headers updating Spotify, YouTube, and Apple Music artist pages for the new era.",
    whyItMatters: "Makes your artist profile feel current the moment editors, curators, or new fans click through.",
    rationale: "Refreshes artist storefront profiles ahead of editorial pitch review.",
    briefHint: "Align headers across primary streaming and video storefronts.",
  },
  {
    key: "release-motion-package",
    title: "Short-Form Teaser Reels & Sound Hooks",
    stage: "teasers",
    rolloutStage: "pre_release",
    dayOffset: -10,
    serviceId: "motion_animation",
    serviceName: "Short-Form Video Teaser Package",
    assignedStudio: "motion",
    format: "3× 9:16 Vertical Teasers (TikTok / Reels / Shorts)",
    description: "Ready-to-post vertical sound hook clips framing your audio snippet with cohesive release typography.",
    whyItMatters: "Lets listeners test and save your hook on TikTok, Reels, and YouTube Shorts before release day.",
    rationale: "Drives pre-release sound discovery and pre-saves using studio-cut visualizers.",
    briefHint: "Share timestamped 15s chorus/hook clip and lyrical focus.",
  },
  {
    key: "countdown-graphics",
    title: "Countdown & Launch Week Stills",
    stage: "countdown",
    rolloutStage: "pre_release",
    dayOffset: -3,
    serviceId: "social_media",
    serviceName: "Release Countdown Story Pack",
    assignedStudio: "content",
    format: "T-3 Days, T-24 Hours, Tonight Drop Frames",
    description: "Launch-week countdown story tiles timed for 3 days out, 24 hours out, and midnight drop alerts.",
    whyItMatters: "Builds urgency right before release night so followers remember to stream at drop.",
    rationale: "Creates urgency across Instagram Stories and community channels heading into release night.",
    briefHint: "Include release timezone and featured collaborators.",
  },
  {
    key: "epk",
    title: "Release Launch & Press One-Sheet",
    stage: "release_day",
    rolloutStage: "release_day",
    dayOffset: 0,
    serviceId: "document",
    serviceName: "Release EPK & Press One-Sheet",
    assignedStudio: "epk",
    format: "Out-Now Press Dossier + Print PDF",
    description: "Curator and media pitch packet pairing launch visuals, credits, release story, and listening links.",
    whyItMatters: "Equips playlist curators, DJs, and press editors to cover or book you quickly on release day.",
    rationale: "Equips blogs, playlists, and curators with credits, story, high-res cover, and streaming links.",
    briefHint: "Include producer/songwriter credits, press quotes, and booking contact.",
  },
  {
    key: "lyric-visual",
    title: "Lyric Visual & Quote Cards",
    stage: "post_release",
    rolloutStage: "post_release",
    dayOffset: 7,
    serviceId: "motion_animation",
    serviceName: "Lyric Visualizer & Quote Suite",
    assignedStudio: "lyrics",
    format: "16:9 Lyric Video + 1:1 Quote Carousels",
    proRecommended: true,
    description: "Highlight lyric motion clips and shareable quote cards pulled from standout bars in your release.",
    whyItMatters: "Extends discovery in Week 2+ by giving fans emotional lines to quote and share organically.",
    rationale: "Extends stream velocity in Week 2–3 without repeating launch announcement creative.",
    briefHint: "Select standout 2–4 bar lyrics and preferred typography motion.",
  },
  {
    key: "performance-snippets",
    title: "Performance Snippet & Live Cut Frames",
    stage: "post_release",
    rolloutStage: "post_release",
    dayOffset: 10,
    serviceId: "motion_animation",
    serviceName: "Performance Cut Packaging",
    assignedStudio: "motion",
    format: "9:16 Live/Studio Session Visual Cut",
    description: "Title-treated performance snippet templates for acoustic, studio, or stage clips recorded after launch.",
    whyItMatters: "Re-engages listeners with raw human vocal presence without making every post feel like an ad.",
    rationale: "Keeps release momentum alive through live vocal or studio session moments.",
    briefHint: "Pair with studio rehearsal or acoustic snippet timing.",
  },
  {
    key: "storytelling-content",
    title: "Storytelling & Track Breakdown Carousel",
    stage: "post_release",
    rolloutStage: "post_release",
    dayOffset: 14,
    serviceId: "social_media",
    serviceName: "Behind-the-Track Storytelling Pack",
    assignedStudio: "content",
    format: "4:5 Editorial Carousel + Story Notes",
    description: "Multi-slide editorial carousel sharing songwriting inspiration, collaborators, and recording notes.",
    whyItMatters: "Turns casual listeners into loyal fans by explaining the meaning behind the music.",
    rationale: "Deepens artist connection in Week 2–3 through authentic narrative storytelling.",
    briefHint: "Share how the song came together or key collaborators involved.",
  },
];

const STAGE_META: Record<
  ReleaseDeliverableStage,
  { label: string; description: string; windowLabel: string }
> = {
  cover_milestone: {
    label: "1. Foundation & Cover Anchor",
    description: "Locks visual language before rollout assets begin.",
    windowLabel: "T-28 Days",
  },
  announcement: {
    label: "2. Announcement & Pre-Save",
    description: "Date reveal and pre-save momentum graphics.",
    windowLabel: "T-21 Days",
  },
  pre_release: {
    label: "3. DSP Readiness & Motion",
    description: "Spotify Canvas, animated cover, and streaming profile refreshes.",
    windowLabel: "T-14 Days",
  },
  teasers: {
    label: "4. Teasers & Short-Form Hooks",
    description: "Vertical motion teasers built for TikTok, Reels, and YouTube Shorts.",
    windowLabel: "T-10 Days",
  },
  countdown: {
    label: "5. Release Week Countdown",
    description: "Final 72-hour launch reminder frames.",
    windowLabel: "T-3 Days",
  },
  release_day: {
    label: "6. Release Day & Press Dossier",
    description: "Out-now announcements and curator/press EPK delivery.",
    windowLabel: "Release Day",
  },
  post_release: {
    label: "7. Post-Release Sustain",
    description: "Week 2+ lyric moments, performance clips, and storytelling creative.",
    windowLabel: "T+7 Days",
  },
};

function mapJobStatusToDeliverableStatus(job: ProductionJobRecord): ReleaseDeliverableStatus {
  switch (job.status) {
    case "DELIVERED":
      return "delivered";
    case "APPROVED":
      return "approved";
    case "CLIENT_REVIEW":
      return "awaiting_review";
    case "REVISION_REQUESTED":
      return "revision_requested";
    case "TRIAGED":
    case "IN_PRODUCTION":
    case "INTERNAL_REVIEW":
      return "in_production";
    default:
      return "requested";
  }
}

export function buildArtistReleasePlan(params: {
  release: ReleaseRecord;
  artistDNA?: ArtistDNARecord | null;
  creativeMemoryItems?: CreativeMemoryItemRecord[];
  requests: CreativeRequestRecord[];
  jobs: ProductionJobRecord[];
  assets: AssetRecord[];
  planTier?: string;
  capabilities?: string[];
}): ArtistReleasePlan {
  const {
    release,
    artistDNA,
    creativeMemoryItems = [],
    requests,
    jobs,
    assets,
    planTier = "artist_free",
    capabilities = [],
  } = params;

  const isPremier =
    planTier.endsWith("_premier") ||
    planTier === "premier";
  const isPro =
    isPremier ||
    planTier.endsWith("_pro") ||
    planTier === "agency" ||
    planTier === "label" ||
    planTier === "enterprise" ||
    planTier === "pro";
  const revisionLimit = isPremier ? 8 : isPro ? 5 : 2;
  const canonicalType = normalizeReleaseType(release.releaseType);
  const daysUntilRelease = computeDaysUntilIsoDate(release.releaseDate);
  const isCancelled = release.status === "cancelled";
  const isPostponed = release.status === "postponed";

  const coverMilestone = resolveCoverMilestoneState(release, requests, jobs, assets);

  const releaseRequests = requests.filter(
    (r) => r.workspaceId === release.workspaceId && getRequestReleaseId(r) === release.id
  );
  const releaseJobsRaw = jobs
    .filter((j) => j.workspaceId === release.workspaceId && getJobReleaseId(j, requests) === release.id)
    .sort((a, b) => (b.updatedAt || b.createdAt || "").localeCompare(a.updatedAt || a.createdAt || ""));
  const releaseAssets = assets.filter(
    (a) =>
      a.workspaceId === release.workspaceId &&
      a.releaseId === release.id &&
      (a as any).archived !== true &&
      !(a as any).supersededByAssetId
  );

  const dnaPrefs = artistDNA?.preferences || {};
  const cd = (dnaPrefs.creativeDirection && typeof dnaPrefs.creativeDirection === "object"
    ? dnaPrefs.creativeDirection
    : {}) as Record<string, any>;

  const artistName =
    release.artistName ||
    dnaPrefs.stageName ||
    dnaPrefs.artistName ||
    artistDNA?.artistIdentity ||
    "Artist";
  const genre = release.genre || artistDNA?.genre || "Contemporary";
  const subgenre = dnaPrefs.subgenre || artistDNA?.soundDescription || undefined;
  const visualMood =
    (release as any).visualDirectionOverride?.visualMood ||
    cd.visualMood ||
    dnaPrefs.visualPersonality ||
    artistDNA?.visualDirection ||
    undefined;
  const preferredImagery =
    (release as any).visualDirectionOverride?.preferredImagery ||
    cd.preferredImagery ||
    undefined;
  const typographyCharacter =
    (release as any).visualDirectionOverride?.typographyCharacter ||
    cd.typographyCharacter ||
    dnaPrefs.typographyPreferences?.heading ||
    undefined;
  const visualDirection =
    (release as any).visualDirectionOverride?.directionNotes ||
    cd.directionNotes ||
    visualMood ||
    dnaPrefs.preferredVisualDirection ||
    artistDNA?.visualDirection ||
    undefined;
  const preferredReleaseStyle = dnaPrefs.preferredReleaseStyle || undefined;
  const trackCount = Array.isArray((release as any).tracks)
    ? (release as any).tracks.length
    : (release as any).masterAudioAssetId
    ? 1
    : 0;
  const platforms =
    (release as any).targetPlatforms && (release as any).targetPlatforms.length > 0
      ? (release as any).targetPlatforms
      : artistDNA?.platforms && artistDNA.platforms.length > 0
      ? artistDNA.platforms
      : ["Spotify", "Apple Music", "Instagram", "TikTok"];

  const safeMemoryItems = Array.isArray(creativeMemoryItems) ? creativeMemoryItems : [];
  const memorySignalsUsed = safeMemoryItems
    .filter((m) => m.status === "active" && (!m.entityId || m.entityId === release.id))
    .slice(0, 6)
    .map((m) => m.title || m.content.slice(0, 48));

  const deliverables: ReleasePlanDeliverableItem[] = RELEASE_BLUEPRINT.map((def) => {
    const isCover = def.key === "cover-artwork";
    const matchingReq = releaseRequests
      .filter((r) => {
        if (r.status === "cancelled") return false;
        const rKey = extractReleaseAssetKeyFromInput({
          serviceId: r.serviceId,
          serviceName: r.serviceName,
          requestType: r.requestType,
          releaseAssetKey: r.releaseAssetKey,
          metadata: (r as any).metadata,
        });
        return rKey === def.key;
      })
      .sort((a, b) => (b.updatedAt || b.createdAt || "").localeCompare(a.updatedAt || a.createdAt || ""))[0];

    const matchingJob = releaseJobsRaw.find((j) => {
      if (j.status === "CANCELLED") return false;
      const linkedReq = j.requestId ? releaseRequests.find((r) => r.id === j.requestId) : undefined;
      const jKey = extractReleaseAssetKeyFromInput({
        serviceId: j.serviceId,
        serviceName: j.serviceName,
        requestType: linkedReq?.requestType,
        releaseAssetKey: j.releaseAssetKey || linkedReq?.releaseAssetKey,
        metadata: (linkedReq as any)?.metadata,
      });
      return jKey === def.key;
    });

    const itemAssets = releaseAssets.filter((a) => {
      if (def.key === "cover-artwork") {
        return (
          a.category === "cover" ||
          (a.category as string) === "artwork" ||
          a.tags?.includes("cover-art") ||
          a.metadata?.releaseAssetKey === "cover-artwork"
        );
      }
      return (
        a.metadata?.releaseAssetKey === def.key ||
        (matchingJob && a.metadata?.deliveryFromJobId === matchingJob.id)
      );
    });

    const pkgApprovedStageMatch = Array.isArray((release.campaignPackage as any)?.deliverables)
      ? (release.campaignPackage as any).deliverables.find(
          (cd: any) =>
            cd?.approvalStatus === "approved" &&
            (cd?.key === def.key.replace(/-/g, "_") ||
              cd?.stage === def.rolloutStage)
        )
      : undefined;

    let status: ReleaseDeliverableStatus = "suggested_opportunity";
    if (matchingJob) {
      status = mapJobStatusToDeliverableStatus(matchingJob);
    } else if (matchingReq) {
      status = "requested";
    } else if (isCover && (release.coverUrl || itemAssets.length > 0)) {
      status = itemAssets.length > 0 ? "delivered" : "approved";
    } else if (itemAssets.length > 0) {
      status = "delivered";
    } else if (pkgApprovedStageMatch) {
      status = (release.campaignPackage as any)?.status === "delivered" ? "delivered" : "approved";
    } else if (release.campaignPackage && def.rolloutStage !== "foundation") {
      status = "in_production";
    }

    const clientReviewCount = matchingJob
      ? (matchingJob.deliverables || []).reduce(
          (acc, d) =>
            acc +
            (d.versions || []).filter(
              (v: any) =>
                v.status !== "internal" &&
                v.status !== "internal_review" &&
                v.artifactOrigin !== "ai_generated_draft"
            ).length,
          0
        )
      : 0;

    const unlocked = isCancelled ? false : isCover ? true : coverMilestone.coverUnlocked;
    const lockReason = isCancelled
      ? "Release is cancelled."
      : !unlocked
      ? "Requires approved Cover Artwork (Foundation) before unlocking rollout assets."
      : undefined;

    const targetDate = addDaysToIsoDate(release.releaseDate, def.dayOffset);
    const offsetLabel =
      def.dayOffset === 0
        ? "Release Day"
        : def.dayOffset < 0
        ? `T${def.dayOffset}d`
        : `T+${def.dayOffset}d`;

    // Contextual recommendation priority based on release type, timing, and audio readiness
    let priorityScore = 60;
    if (isCover) priorityScore = 100;
    else if (daysUntilRelease !== null && daysUntilRelease <= 5 && (def.rolloutStage === "release_day" || def.key === "countdown-graphics")) {
      priorityScore = 92;
    } else if (daysUntilRelease !== null && daysUntilRelease > 10 && def.rolloutStage === "pre_release") {
      priorityScore = 85;
    } else if ((canonicalType === "EP" || canonicalType === "Album" || canonicalType === "Mixtape") && (def.key === "epk" || def.key === "storytelling-content")) {
      priorityScore = 88;
    } else if (daysUntilRelease !== null && daysUntilRelease < 0 && def.rolloutStage === "post_release") {
      priorityScore = 90;
    }

    const recommendedForRelease =
      isCover ||
      priorityScore >= 80 ||
      def.key === "release-announcement" ||
      def.key === "release-motion-package";

    const includedByTier = !def.proRecommended || isPro;

    return {
      key: def.key,
      title: def.title,
      stage: def.stage,
      stageLabel: STAGE_META[def.stage].label,
      rolloutStage: def.rolloutStage,
      rolloutStageLabel: ROLLOUT_STAGE_META[def.rolloutStage].label,
      dayOffset: def.dayOffset,
      offsetLabel,
      targetDate,
      status,
      completedAt:
        matchingJob?.finalDelivery?.deliveredAt ||
        (status === "approved" || status === "delivered" ? matchingJob?.updatedAt : undefined),
      isCoverMilestone: isCover,
      unlocked,
      lockReason,
      serviceId: def.serviceId,
      serviceName: def.serviceName,
      assignedStudio: def.assignedStudio,
      format: def.format,
      recommendedPlatforms: platforms.slice(0, 4),
      description: def.description,
      whyItMatters: def.whyItMatters,
      rationale: def.rationale,
      briefHint: def.briefHint,
      includedByTier,
      commissionable: unlocked && !isCancelled,
      recommendedForRelease,
      priorityScore,
      entitlementNote:
        def.proRecommended && !isPro
          ? `Commissionable on demand (${revisionLimit} revisions/request; Studio Pro includes priority turnaround)`
          : `Included workflow (${revisionLimit} revision cycles)`,
      proRecommended: def.proRecommended,
      requestId: matchingReq?.id,
      jobId: matchingJob?.id,
      jobStatus: matchingJob?.status,
      clientReviewCount,
      deliveredAssets: itemAssets,
    };
  });

  const stageOrder: ReleaseDeliverableStage[] = [
    "cover_milestone",
    "announcement",
    "pre_release",
    "teasers",
    "countdown",
    "release_day",
    "post_release",
  ];

  const timelinePhases: ReleaseTimelinePhaseSummary[] = stageOrder.map((stage) => {
    const meta = STAGE_META[stage];
    const items = deliverables.filter((d) => d.stage === stage);
    const isCoverStage = stage === "cover_milestone";
    const unlocked = isCancelled ? false : isCoverStage ? true : coverMilestone.coverUnlocked;
    const phaseDate = items[0]?.targetDate || null;

    let phaseStatus: ReleaseTimelinePhaseSummary["status"] = "upcoming";
    if (isCancelled) {
      phaseStatus = "cancelled";
    } else if (isPostponed) {
      phaseStatus = "paused";
    } else if (!unlocked) {
      phaseStatus = "locked";
    } else if (items.length > 0 && items.every((i) => i.status === "delivered" || i.status === "approved")) {
      phaseStatus = "completed";
    } else if (items.some((i) => i.status === "awaiting_review")) {
      phaseStatus = "awaiting_review";
    } else if (items.some((i) => i.status === "requested" || i.status === "in_production" || i.status === "revision_requested")) {
      phaseStatus = "in_progress";
    }

    return {
      stage,
      label: meta.label,
      description: meta.description,
      windowLabel: meta.windowLabel,
      targetDate: phaseDate,
      unlocked,
      status: phaseStatus,
      items,
    };
  });

  const rolloutOrder: CanonicalRolloutStage[] = ["foundation", "pre_release", "release_day", "post_release"];
  const stageGroups: RolloutStageSummary[] = rolloutOrder.map((rStage) => {
    const items = deliverables
      .filter((d) => d.rolloutStage === rStage)
      .sort((a, b) => b.priorityScore - a.priorityScore);
    return {
      stage: rStage,
      label: ROLLOUT_STAGE_META[rStage].label,
      description: ROLLOUT_STAGE_META[rStage].description,
      unlocked: isCancelled ? false : rStage === "foundation" ? true : coverMilestone.coverUnlocked,
      items,
    };
  });

  const stats = {
    suggested: deliverables.filter((d) => d.status === "suggested_opportunity").length,
    requested: deliverables.filter((d) => d.status === "requested").length,
    inProduction: deliverables.filter((d) => d.status === "in_production").length,
    awaitingReview: deliverables.filter((d) => d.status === "awaiting_review").length,
    revisionRequested: deliverables.filter((d) => d.status === "revision_requested").length,
    approved: deliverables.filter((d) => d.status === "approved").length,
    delivered: deliverables.filter((d) => d.status === "delivered").length,
    total: deliverables.length,
  };

  const warnings: string[] = [];
  if (isCancelled) {
    warnings.push("This release is marked as cancelled. Historical deliverables remain read-only; new studio requests are blocked.");
  } else if (isPostponed) {
    warnings.push("This release is postponed. Set a new target date when ready to recalculate upcoming rollout milestones.");
  } else if (daysUntilRelease !== null && daysUntilRelease < 14 && !coverMilestone.coverUnlocked) {
    warnings.push(`Drop date is in ${Math.max(0, daysUntilRelease)} days and Cover Artwork is not yet approved. Prioritize cover approval immediately.`);
  }

  const releaseBlueprint = buildEditableReleaseBlueprint({
    release,
    artistDNA,
    artistName,
    genre,
    visualDirection,
    trackCount,
    platforms,
    coverMilestone,
    daysUntilRelease,
    canonicalType,
  });

  return {
    releaseId: release.id,
    releaseTitle: release.title,
    releaseType: canonicalType,
    releaseStatus: release.status,
    releaseDate: release.releaseDate,
    previousReleaseDate: (release as any).previousReleaseDate,
    postponedReason: (release as any).postponedReason,
    daysUntilRelease,
    coverMilestone,
    timelinePhases,
    stageGroups,
    deliverables,
    releaseAssets,
    activeJobs: releaseJobsRaw.map(sanitizeJobForArtistClient),
    releaseBlueprint,
    campaignPackage: sanitizeCampaignPackageForArtist(release.campaignPackage),
    stats,
    personalizationContext: {
      artistName,
      genre,
      subgenre,
      visualDirection,
      visualMood,
      preferredImagery,
      typographyCharacter,
      preferredReleaseStyle,
      trackCount,
      platforms,
      memorySignalsUsed,
    },
    entitlementContext: {
      planTier,
      isPro,
      revisionLimit,
      capabilities,
    },
    warnings,
  };
}

export function buildEditableReleaseBlueprint(input: {
  release: ReleaseRecord;
  artistDNA?: ArtistDNARecord | null;
  artistName?: string;
  genre?: string;
  visualDirection?: string;
  trackCount?: number;
  platforms?: string[];
  coverMilestone?: CoverMilestoneState;
  daysUntilRelease?: number | null;
  canonicalType?: string;
  forceRefresh?: boolean;
}): ReleaseBlueprintDocument {
  const { release, artistDNA, forceRefresh } = input;
  const existing = (release as any).releaseBlueprint as Partial<ReleaseBlueprintDocument> | undefined;
  const trackCount =
    input.trackCount ??
    (Array.isArray((release as any).tracks)
      ? (release as any).tracks.length
      : (release as any).masterAudioAssetId
      ? 1
      : 0);

  const trackLabel =
    trackCount > 1
      ? `${trackCount} uploaded tracks`
      : trackCount === 1
      ? "1 uploaded master track"
      : "audio pending upload";

  const artistName = input.artistName || release.artistName || artistDNA?.artistIdentity || "Artist";
  const genre = input.genre || release.genre || artistDNA?.genre || "Contemporary";
  const canonicalType = input.canonicalType || normalizeReleaseType(release.releaseType);
  const visualDir = input.visualDirection || artistDNA?.visualDirection || "Focused editorial release atmosphere";
  const platforms = input.platforms?.length ? input.platforms : ["Spotify", "Apple Music", "Instagram", "TikTok"];

  const nextAction = !trackCount
    ? "Upload your master audio track(s) so you can preview your release cleanly alongside visuals."
    : !input.coverMilestone?.coverUnlocked
    ? "Upload your own cover artwork or request Cover Artwork from KeedoHub Studio to unlock promo rollout kits."
    : input.daysUntilRelease !== null && input.daysUntilRelease !== undefined && input.daysUntilRelease <= 3
    ? "Prepare Release Day 'Out Now' banners, streaming link sheet, and Press One-Sheet."
    : `Schedule pre-release teaser clips and announcement graphics targeting ${platforms.slice(0, 3).join(", ")}.`;

  const honestDisclosure =
    trackCount > 0
      ? `Grounded in your release metadata, narrative notes, Artist DNA direction, and ${trackLabel} file specs. KeedoHub generates creative direction from your song story and metadata rather than automated acoustic DSP audio analysis.`
      : "Grounded in your release title, narrative notes, and Artist DNA direction. Upload your track(s) to organize audio alongside your creative rollout.";

  if (!forceRefresh && existing && existing.summary && existing.positioning) {
    return {
      summary: existing.summary,
      positioning: existing.positioning,
      targetAudience: existing.targetAudience || `${genre} listeners across ${platforms.slice(0, 2).join(" & ")}`,
      hooks: Array.isArray(existing.hooks) && existing.hooks.length > 0 ? existing.hooks : [
        release.narrative?.slice(0, 110) || `Introducing "${release.title}" by ${artistName}`,
      ],
      stageFocus: {
        foundation: existing.stageFocus?.foundation || `Lock ${trackLabel}, cover direction, and story notes.`,
        pre_release: existing.stageFocus?.pre_release || `Announce "${release.title}" with pre-save and short-form vertical teasers.`,
        release_day: existing.stageFocus?.release_day || `Deploy Release Day launch graphics, smart links, and press kit.`,
        post_release: existing.stageFocus?.post_release || `Sustain discovery with lyric quotes and live snippet clips.`,
      },
      recommendedNextAction: existing.recommendedNextAction || nextAction,
      honestDisclosure,
      updatedAt: existing.updatedAt || release.updatedAt || new Date().toISOString(),
      source: existing.source === "artist_edited" ? "artist_edited" : "release_grounded",
    };
  }

  return {
    summary:
      release.narrative?.trim() ||
      `"${release.title}" is a ${canonicalType} by ${artistName} (${genre}, ${trackLabel}) guided by ${visualDir}.`,
    positioning: `Position "${release.title}" as an intimate, visually consistent ${genre} release anchored around its approved cover artwork and direct fan storytelling.`,
    targetAudience:
      artistDNA?.audienceDemographics ||
      `${genre} listeners discovering new music via ${platforms.slice(0, 3).join(", ")}.`,
    hooks: [
      `The story behind "${release.title}": share the moment or lyric line that sparked this ${canonicalType.toLowerCase()}.`,
      `15-second chorus preview paired with clean typography pulled from the release direction.`,
      `Direct listening link callout designed for stories, captions, and curator pitches.`,
    ],
    stageFocus: {
      foundation: `Pair ${trackLabel} with cohesive Cover Artwork (${visualDir}) before launching promotion.`,
      pre_release: `Reveal the release date, open pre-saves, and share 2–3 short vertical hook teasers.`,
      release_day: `Publish 'Out Now' visuals, pin your streaming smart link, and send your press snippet to curators.`,
      post_release: `Follow up in Week 2 with lyric quote cards, performance clips, and behind-the-scenes stories.`,
    },
    recommendedNextAction: nextAction,
    honestDisclosure,
    updatedAt: new Date().toISOString(),
    source: "release_grounded",
  };
}

export function buildGroundedReleaseStrategyFallback(plan: ArtistReleasePlan, release: ReleaseRecord) {
  const platforms = plan.personalizationContext.platforms.join(", ");
  const dnaVisual = plan.personalizationContext.visualDirection || "Cohesive high-contrast release aesthetic";
  const coverNote = plan.coverMilestone.coverUnlocked
    ? "Cover artwork is approved and anchors downstream motion, social, and press assets."
    : "Priority Step 1: Finalize and approve your 3000×3000px Cover Artwork before commissioning rollout clips or banners.";

  return {
    source: "grounded-release-os",
    focusPriority: coverNote,
    creativeAngles: [
      {
        stage: "Cover Artwork & Visual Anchor",
        angle: `${dnaVisual} centered around "${release.title}" (${plan.releaseType} • ${plan.personalizationContext.genre}).`,
        deliverableSuggestion: plan.coverMilestone.coverUnlocked
          ? "Cover Artwork verified — keep typography and lighting consistent across motion and social cuts."
          : "Request Master Cover Artwork with story notes and mood references.",
      },
      {
        stage: "Teasers & Short-Form Sound Hooks",
        angle: `Build 2–3 distinct 15-second vertical teasers tailored for ${platforms} highlighting the core hook or lyric excerpt.`,
        deliverableSuggestion: "Short-Form Teaser Clips & Sound Hooks + Spotify Canvas",
      },
      {
        stage: "Release Week & Post-Drop Sustain",
        angle: `Pair Release-Day 'Out Now' banners with Week-2 lyric quote cards and an updated EPK for curator/press outreach.`,
        deliverableSuggestion: "Release-Day Banner Suite, Lyric Cards & EPK One-Sheet",
      },
    ],
    recommendedNextStep: plan.coverMilestone.coverUnlocked
      ? `Next unlocked milestone: Commission Release Announcement or Pre-Release Promotion visuals targeting ${platforms}.`
      : "Request or review your Cover Artwork milestone so KeedoHub Studio can establish the visual anchor for your rollout.",
    groundedFactsUsed: {
      releaseTitle: release.title,
      releaseType: plan.releaseType,
      releaseDate: release.releaseDate,
      coverStatus: plan.coverMilestone.status,
      platforms: plan.personalizationContext.platforms,
      memorySignalsCount: plan.personalizationContext.memorySignalsUsed.length,
    },
  };
}

function addOffsetDaysIso(baseDateStr: string | undefined, offsetDays: number): string {
  const clean = typeof baseDateStr === "string" && /^\d{4}-\d{2}-\d{2}/.test(baseDateStr)
    ? baseDateStr.slice(0, 10)
    : new Date().toISOString().slice(0, 10);
  const parsed = Date.parse(`${clean}T00:00:00Z`);
  if (Number.isNaN(parsed)) return new Date().toISOString().slice(0, 10);
  const d = new Date(parsed + offsetDays * 86400000);
  return d.toISOString().slice(0, 10);
}

export function syncReleaseStarterWorkflow(
  db: any,
  workspaceId: string,
  releaseId: string,
  options?: { includeMilestones?: boolean; includeContent?: boolean }
) {
  const release: ReleaseRecord | undefined = (db.getReleases(workspaceId) || []).find(
    (r: ReleaseRecord) => r.id === releaseId && !r.archived && r.status !== "cancelled"
  );
  if (!release) {
    throw new Error("Active release not found in this workspace");
  }

  const dna = (db.getArtistDNA?.(workspaceId) || {}) as ArtistDNARecord & Record<string, any>;
  const existingMilestones = (db.getMilestones(workspaceId) || []).filter(
    (m: any) => m.releaseId === releaseId
  );
  const existingContent = (db.getContentItems(workspaceId) || []).filter(
    (c: any) => c.releaseId === releaseId
  );

  const includeMilestones = options?.includeMilestones !== false;
  const includeContent = options?.includeContent !== false;
  const goalId = release.growthPlan?.careerGoalId || undefined;
  const publicLinkHint =
    release.publicEnabled && release.publicSlug
      ? `/r/${release.publicSlug}`
      : release.streamingLink || release.preSaveLink || "";
  const genreLabel = release.genre || dna?.genre || "Independent";
  const artistName = release.artistName || dna?.stageName || dna?.artistName || "Artist";

  const createdMilestones: any[] = [];
  if (includeMilestones) {
    const hasCover = Boolean(release.coverUrl || release.coverAssetId);
    const hasAudio = Boolean(
      (Array.isArray(release.tracks) && release.tracks.length > 0) ||
        release.masterAudioAssetId ||
        release.audioAssetId
    );
    const templates = [
      {
        title: `Finalize Cover Art & Master Audio (${release.title})`,
        offset: -21,
        completed: hasCover && hasAudio,
        notes: "Release preparation anchor: lock 3000px cover artwork and master track upload.",
      },
      {
        title: `Configure Pre-Save, Links & EPK (${release.title})`,
        offset: -14,
        completed: Boolean(release.publicEnabled || release.preSaveLink || release.streamingLink),
        notes: "Ensure smart links, public release page, and press one-sheet details are complete.",
      },
      {
        title: `Pitch Curators & Queue Teaser Clips (${release.title})`,
        offset: -7,
        completed: false,
        notes: "Submit track to verified playlists, prepare showcase pitches, and schedule rollout teasers.",
      },
      {
        title: `Release Day Launch & Direct Fan Alert (${release.title})`,
        offset: 0,
        completed: release.status === "released",
        notes: "Publish smart link announcements, send Fan CRM release alert, and share launch clips.",
      },
      {
        title: `Log Post-Release Outcomes & Next Move (${release.title})`,
        offset: 7,
        completed: Boolean(
          release.growthPlan?.actualOutcomeNotes || release.growthPlan?.actualReachSummary
        ),
        notes: "Record streams, pre-saves, playlist adds, and reflections in Launch Room → Results.",
      },
    ];

    const existingTitles = new Set(
      existingMilestones.map((m: any) => String(m.title || "").trim().toLowerCase())
    );
    for (const tpl of templates) {
      if (existingTitles.has(tpl.title.toLowerCase())) continue;
      const created = db.createMilestone(workspaceId, {
        title: tpl.title,
        targetDate: addOffsetDaysIso(release.releaseDate, tpl.offset),
        releaseId: release.id,
        goalId,
        status: tpl.completed ? "achieved" : "pending",
        completed: tpl.completed,
        notes: tpl.notes,
      });
      createdMilestones.push(created);
    }
  }

  const createdContentItems: any[] = [];
  if (includeContent && existingContent.length === 0) {
    const storySnippet = release.songStory?.trim()
      ? release.songStory.trim().slice(0, 140)
      : `Built inside the studio to capture the sound and story of "${release.title}".`;
    const drafts = [
      {
        title: `Pre-Save & Teaser Clip — "${release.title}"`,
        platform: "instagram",
        contentType: "Pre-Save Momentum",
        concept: `15-second vertical teaser introducing the mood of "${release.title}"`,
        hook: `First listen to "${release.title}" — ${genreLabel} drop by ${artistName}.`,
        captionHook: `First listen to "${release.title}" (${release.releaseDate})`,
        copy: `${storySnippet}\n\nSave ahead or preview before release day.`,
        cta: publicLinkHint ? `Pre-save / listen at ${publicLinkHint}` : "Save via Smart Link",
        contentPillar: "Studio & Process",
        scheduledDate: addOffsetDaysIso(release.releaseDate, -10),
        status: "drafted",
        priority: "HIGH",
      },
      {
        title: `Story Behind "${release.title}"`,
        platform: "tiktok",
        contentType: "Lyric Storytelling",
        concept: `Behind-the-track lyric and production breakdown for "${release.title}"`,
        hook: `Why I wrote "${release.title}" and what almost didn't make the mix.`,
        captionHook: `The story behind "${release.title}"`,
        copy: storySnippet,
        cta: publicLinkHint ? `Hear the full track: ${publicLinkHint}` : "Link in Artist Hub",
        contentPillar: "Lyric & Story",
        scheduledDate: addOffsetDaysIso(release.releaseDate, -3),
        status: "drafted",
        priority: "MEDIUM",
      },
      {
        title: `Release Day Out Now — "${release.title}"`,
        platform: "youtube",
        contentType: "Release Day Push",
        concept: `Official launch announcement paired with cover visual and direct listening CTA`,
        hook: `"${release.title}" is officially out everywhere now.`,
        captionHook: `"${release.title}" — Out Now`,
        copy: `Thank you for listening early. Stream "${release.title}" by ${artistName} and join the direct fan list for live dates and behind-the-scenes drops.`,
        cta: publicLinkHint ? `Stream & join fan list: ${publicLinkHint}` : "Stream via Release Page",
        contentPillar: "Visual World",
        scheduledDate: addOffsetDaysIso(release.releaseDate, 0),
        status: "drafted",
        priority: "HIGH",
      },
    ];
    for (const draft of drafts) {
      const created = db.createContentItem(workspaceId, {
        ...draft,
        releaseId: release.id,
        releaseTitle: release.title,
      });
      createdContentItems.push(created);
    }
  }

  return {
    release,
    createdMilestones,
    createdContentItems,
  };
}

