import type {
  ArtistDNARecord,
  AssetRecord,
  CreativeMemoryItemRecord,
  CreativeRequestRecord,
  ProductionJobRecord,
  ReleaseRecord,
  ReleaseStatus,
} from "../db.js";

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

export interface ReleasePlanDeliverableItem {
  key: string;
  title: string;
  stage: ReleaseDeliverableStage;
  stageLabel: string;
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
  rationale: string;
  briefHint: string;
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
  deliverables: ReleasePlanDeliverableItem[];
  releaseAssets: AssetRecord[];
  activeJobs: SanitizedReleaseJob[];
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
    preferredReleaseStyle?: string;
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
  if (copy.adminApproval && typeof copy.adminApproval === "object") {
    copy.adminApproval = {
      approvedAt: copy.adminApproval.approvedAt,
      approvedByName: copy.adminApproval.approvedByName,
    };
  }
  if (copy.creativeDirection && typeof copy.creativeDirection === "object") {
    const dirCopy = { ...copy.creativeDirection };
    delete dirCopy.selectedBy;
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
            .filter((v: any) => v.status !== "internal" && v.status !== "internal_review")
            .map((v: any) => ({
              ...v,
              comments: Array.isArray(v.comments)
                ? v.comments.filter((c: any) => c.authorRole !== "internal")
                : [],
            }))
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
  const relAssets = assets.filter(
    (a) =>
      a.workspaceId === release.workspaceId &&
      a.releaseId === release.id &&
      (a.category === "cover" ||
        (a.category as string) === "artwork" ||
        a.tags?.includes("cover-art") ||
        a.metadata?.releaseAssetKey === "cover-artwork") &&
      (a as any).status !== "needs_revision" &&
      (a as any).status !== "in_review"
  );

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

  const coverUrl =
    release.coverUrl ||
    relAssets[0]?.url ||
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
    if (
      coverMilestone.status === "requested" ||
      coverMilestone.status === "in_production" ||
      coverMilestone.status === "awaiting_review" ||
      coverMilestone.status === "revision_requested"
    ) {
      return {
        allowed: false,
        code: "DUPLICATE_ACTIVE_COVER_REQUEST",
        reason: `An active Cover Artwork request (${coverMilestone.label}) is already in progress for "${release.title}". Review or complete the active commission instead of creating a duplicate.`,
        coverMilestone,
      };
    }
    return { allowed: true, isCoverRequest: true, coverMilestone };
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
  dayOffset: number;
  serviceId: string;
  serviceName: string;
  assignedStudio: string;
  format: string;
  proRecommended?: boolean;
  rationale: string;
  briefHint: string;
}

const RELEASE_BLUEPRINT: BlueprintItemDef[] = [
  {
    key: "cover-artwork",
    title: "Master Cover Artwork",
    stage: "cover_milestone",
    dayOffset: -28,
    serviceId: "cover_design",
    serviceName: "Cover Artwork Design",
    assignedStudio: "artwork",
    format: "3000×3000px 300DPI Master + Alternate Crops",
    rationale: "Visual anchor for DSP ingestion, pre-save pages, and every downstream campaign asset.",
    briefHint: "Include mood references, color palette, typography direction, and song story.",
  },
  {
    key: "release-announcement",
    title: "Release Announcement & Pre-Save Kit",
    stage: "announcement",
    dayOffset: -21,
    serviceId: "social_media",
    serviceName: "Pre-Save & Announcement Graphics",
    assignedStudio: "content",
    format: "1:1, 4:5 Feed + 9:16 Story Suite",
    rationale: "Announces release date with unified cover typography and pre-save call-to-action.",
    briefHint: "Highlight pre-save link and release date reveal date.",
  },
  {
    key: "spotify-canvas",
    title: "Spotify Canvas & Animated Cover",
    stage: "pre_release",
    dayOffset: -14,
    serviceId: "motion_animation",
    serviceName: "Spotify Canvas & Motion Cover",
    assignedStudio: "motion",
    format: "9:16 8s Loop + 1:1 Apple Motion",
    proRecommended: true,
    rationale: "Loops seamlessly on DSP playback pages using elements extended from your approved cover.",
    briefHint: "Specify focal loop element and atmosphere from your approved cover artwork.",
  },
  {
    key: "streaming-banners",
    title: "Streaming Profile & Editorial Banners",
    stage: "pre_release",
    dayOffset: -14,
    serviceId: "social_media",
    serviceName: "DSP Profile Headers & Banners",
    assignedStudio: "artwork",
    format: "Spotify Header, YouTube Banner, Apple Profile",
    rationale: "Refreshes artist storefront profiles ahead of editorial pitch review.",
    briefHint: "Align headers across primary streaming and video storefronts.",
  },
  {
    key: "release-motion-package",
    title: "Short-Form Teaser Reels & Sound Hooks",
    stage: "teasers",
    dayOffset: -10,
    serviceId: "motion_animation",
    serviceName: "Short-Form Video Teaser Package",
    assignedStudio: "motion",
    format: "3× 9:16 Vertical Teasers (TikTok / Reels / Shorts)",
    rationale: "Drives pre-release sound discovery and pre-saves using studio-cut visualizers.",
    briefHint: "Share timestamped 15s chorus/hook clip and lyrical focus.",
  },
  {
    key: "countdown-graphics",
    title: "Countdown & Launch Week Stills",
    stage: "countdown",
    dayOffset: -3,
    serviceId: "social_media",
    serviceName: "Release Countdown Story Pack",
    assignedStudio: "content",
    format: "T-3 Days, T-24 Hours, Tonight Drop Frames",
    rationale: "Creates urgency across Instagram Stories and community channels heading into release night.",
    briefHint: "Include release timezone and featured collaborators.",
  },
  {
    key: "epk",
    title: "Press One-Sheet & Release EPK",
    stage: "release_day",
    dayOffset: 0,
    serviceId: "document",
    serviceName: "Release EPK & Press One-Sheet",
    assignedStudio: "epk",
    format: "Interactive Press Dossier + Print PDF",
    rationale: "Equips blogs, playlists, and curators with credits, story, high-res cover, and streaming links.",
    briefHint: "Include producer/songwriter credits, press quotes, and booking contact.",
  },
  {
    key: "lyric-visual",
    title: "Post-Drop Lyric Visual & Quote Cards",
    stage: "post_release",
    dayOffset: 7,
    serviceId: "motion_animation",
    serviceName: "Lyric Visualizer & Quote Suite",
    assignedStudio: "lyrics",
    format: "16:9 Lyric Video + 1:1 Quote Carousels",
    proRecommended: true,
    rationale: "Extends stream velocity in Week 2–3 without repeating launch announcement creative.",
    briefHint: "Select standout 2–4 bar lyrics and preferred typography motion.",
  },
];

const STAGE_META: Record<
  ReleaseDeliverableStage,
  { label: string; description: string; windowLabel: string }
> = {
  cover_milestone: {
    label: "1. Cover Artwork Anchor",
    description: "First mandatory creative milestone — locks visual language before rollout assets begin.",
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
    label: "7. Post-Drop Sustain",
    description: "Week 2+ lyric visualizers, quote cards, and milestone recaps.",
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

  const isPro =
    planTier.endsWith("_pro") ||
    planTier === "agency" ||
    planTier === "label" ||
    planTier === "enterprise" ||
    planTier === "pro";
  const revisionLimit = isPro ? 5 : 2;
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
    (a) => a.workspaceId === release.workspaceId && a.releaseId === release.id
  );

  const dnaPrefs = artistDNA?.preferences || {};
  const artistName =
    release.artistName ||
    dnaPrefs.stageName ||
    dnaPrefs.artistName ||
    artistDNA?.artistIdentity ||
    "Artist";
  const genre = release.genre || artistDNA?.genre || "Contemporary";
  const subgenre = dnaPrefs.subgenre || artistDNA?.soundDescription || undefined;
  const visualDirection =
    dnaPrefs.preferredVisualDirection || dnaPrefs.visualPersonality || artistDNA?.visualDirection || undefined;
  const preferredReleaseStyle = dnaPrefs.preferredReleaseStyle || undefined;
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

    let status: ReleaseDeliverableStatus = "suggested_opportunity";
    if (matchingJob) {
      status = mapJobStatusToDeliverableStatus(matchingJob);
    } else if (matchingReq) {
      status = "requested";
    } else if (isCover && (release.coverUrl || itemAssets.length > 0)) {
      status = itemAssets.length > 0 ? "delivered" : "approved";
    } else if (itemAssets.length > 0) {
      status = "delivered";
    }

    const clientReviewCount = matchingJob
      ? (matchingJob.deliverables || []).reduce(
          (acc, d) =>
            acc +
            (d.versions || []).filter((v) => v.status !== "internal" && v.status !== "internal_review").length,
          0
        )
      : 0;

    const unlocked = isCancelled ? false : isCover ? true : coverMilestone.coverUnlocked;
    const lockReason = isCancelled
      ? "Release is cancelled."
      : !unlocked
      ? "Requires approved Cover Artwork (Milestone 1) before commissioning."
      : undefined;

    const targetDate = addDaysToIsoDate(release.releaseDate, def.dayOffset);
    const offsetLabel =
      def.dayOffset === 0
        ? "Release Day"
        : def.dayOffset < 0
        ? `T${def.dayOffset}d`
        : `T+${def.dayOffset}d`;

    return {
      key: def.key,
      title: def.title,
      stage: def.stage,
      stageLabel: STAGE_META[def.stage].label,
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
      rationale: def.rationale,
      briefHint: def.briefHint,
      entitlementNote:
        def.proRecommended && !isPro
          ? `Available on your plan (${revisionLimit} revisions/request; Studio Pro gives 5 priority revisions)`
          : `${revisionLimit} included revision cycles`,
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
    deliverables,
    releaseAssets,
    activeJobs: releaseJobsRaw.map(sanitizeJobForArtistClient),
    stats,
    personalizationContext: {
      artistName,
      genre,
      subgenre,
      visualDirection,
      preferredReleaseStyle,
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
