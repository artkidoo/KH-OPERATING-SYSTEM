export type DistributionPath = "independent" | "keedohub_assisted";

export type CanonicalDistributionStatus =
  | "not_submitted"
  | "submitted"
  | "processing"
  | "accepted"
  | "scheduled"
  | "live"
  | "rejected"
  | "failed"
  | "delayed";

export type ReleaseDistributionStatus =
  | CanonicalDistributionStatus
  | "not_started"
  | "pending_delivery";

export type DistributionReadinessStage =
  | "missing_info"
  | "validation_error"
  | "ready_for_distribution"
  | "submitted"
  | "accepted"
  | "rejected"
  | "scheduled"
  | "live"
  | "failed";

export const VALID_DISTRIBUTION_STATUSES = new Set<string>([
  "not_started",
  "not_submitted",
  "pending_delivery",
  "submitted",
  "processing",
  "accepted",
  "scheduled",
  "live",
  "rejected",
  "failed",
  "delayed",
]);

export const DISTRIBUTION_STATUS_OPTIONS: Array<{
  value: CanonicalDistributionStatus;
  label: string;
  shortLabel: string;
  description: string;
  tone: "neutral" | "info" | "warning" | "success" | "danger";
}> = [
  {
    value: "not_submitted",
    label: "Not Submitted",
    shortLabel: "Not submitted",
    description: "Release has not been sent to a distributor yet.",
    tone: "neutral",
  },
  {
    value: "submitted",
    label: "Submitted",
    shortLabel: "Submitted",
    description: "Sent to distributor; awaiting DSP ingestion.",
    tone: "info",
  },
  {
    value: "processing",
    label: "Processing",
    shortLabel: "Processing",
    description: "Distributor and stores are processing this release.",
    tone: "info",
  },
  {
    value: "accepted",
    label: "Accepted",
    shortLabel: "Accepted",
    description: "Distributor accepted the package for store delivery.",
    tone: "info",
  },
  {
    value: "scheduled",
    label: "Scheduled",
    shortLabel: "Scheduled",
    description: "Release delivery is scheduled for release date.",
    tone: "info",
  },
  {
    value: "delayed",
    label: "Delayed",
    shortLabel: "Delayed",
    description: "Delivery is delayed past the original window.",
    tone: "warning",
  },
  {
    value: "rejected",
    label: "Rejected",
    shortLabel: "Rejected",
    description: "Distributor flagged an issue that needs attention.",
    tone: "danger",
  },
  {
    value: "failed",
    label: "Failed / Action Required",
    shortLabel: "Failed",
    description: "Delivery attempt failed or requires intervention.",
    tone: "danger",
  },
  {
    value: "live",
    label: "Live",
    shortLabel: "Live",
    description: "Verified live with a working Main Release Link.",
    tone: "success",
  },
];

export const READINESS_STAGE_LABELS: Record<
  DistributionReadinessStage,
  { label: string; tone: "neutral" | "info" | "warning" | "success" | "danger"; description: string }
> = {
  missing_info: {
    label: "Missing Information",
    tone: "warning",
    description: "Core release metadata, cover artwork, master audio, or required fields are incomplete.",
  },
  validation_error: {
    label: "Validation Error",
    tone: "danger",
    description: "One or more assets or identifiers failed technical validation and must be corrected.",
  },
  ready_for_distribution: {
    label: "Ready for Distribution Prep",
    tone: "success",
    description: "Preflight validation passed. Ready to prepare or submit once a distributor is connected.",
  },
  submitted: {
    label: "Submitted",
    tone: "info",
    description: "Submitted to distributor; awaiting review and store ingestion.",
  },
  accepted: {
    label: "Accepted",
    tone: "info",
    description: "Accepted by distributor for store delivery.",
  },
  scheduled: {
    label: "Scheduled",
    tone: "info",
    description: "Confirmed and scheduled for store release date.",
  },
  rejected: {
    label: "Rejected",
    tone: "danger",
    description: "Rejected by distributor; inspect blocking notes before resubmitting.",
  },
  failed: {
    label: "Failed / Requires Attention",
    tone: "danger",
    description: "Submission or delivery failed; review operational events and retry when resolved.",
  },
  live: {
    label: "Live",
    tone: "success",
    description: "Live with verified public release destination.",
  },
};

export function normalizeDistributionStatus(raw?: string | null): CanonicalDistributionStatus {
  const value = String(raw || "").trim().toLowerCase();
  switch (value) {
    case "live":
      return "live";
    case "scheduled":
      return "scheduled";
    case "accepted":
      return "accepted";
    case "processing":
      return "processing";
    case "submitted":
      return "submitted";
    case "pending_delivery":
      return "processing";
    case "rejected":
      return "rejected";
    case "failed":
      return "failed";
    case "delayed":
      return "delayed";
    case "not_started":
    case "not_submitted":
    default:
      return "not_submitted";
  }
}

export function getDistributionStatusMeta(raw?: string | null) {
  const normalized = normalizeDistributionStatus(raw);
  return (
    DISTRIBUTION_STATUS_OPTIONS.find((opt) => opt.value === normalized) ||
    DISTRIBUTION_STATUS_OPTIONS[0]
  );
}

/**
 * Computes canonical distribution readiness/lifecycle stage strictly from
 * backend distribution status and technical readiness checks.
 * Promo assets alone NEVER advance a release to submitted/accepted/scheduled/live.
 */
export function computeDistributionLifecycleStage(params: {
  distributionStatus?: string | null;
  hasValidationError: boolean;
  hasMissingInfo: boolean;
}): DistributionReadinessStage {
  const status = normalizeDistributionStatus(params.distributionStatus);
  if (status === "live") return "live";
  if (status === "scheduled") return "scheduled";
  if (status === "accepted") return "accepted";
  if (status === "rejected") return "rejected";
  if (status === "failed") return "failed";
  if (status === "submitted" || status === "processing" || status === "delayed") return "submitted";
  if (params.hasValidationError) return "validation_error";
  if (params.hasMissingInfo) return "missing_info";
  return "ready_for_distribution";
}

export interface ReleaseLinkMapLike {
  spotify?: string;
  appleMusic?: string;
  youtube?: string;
  youtubeMusic?: string;
  audiomack?: string;
  boomplay?: string;
  deezer?: string;
  tidal?: string;
  soundcloud?: string;
  distributorUrl?: string;
  presave?: string;
  custom?: string;
}

export interface ReleaseLinkLike {
  id?: string;
  publicSlug?: string;
  presaveSlug?: string;
  streamingLink?: string | null;
  preSaveLink?: string | null;
  smartLinkUrl?: string | null;
  preSaveUrl?: string | null;
  dspLinks?: ReleaseLinkMapLike | null;
  smartLinks?: ReleaseLinkMapLike | null;
}

export interface CanonicalReleaseLinks {
  mainReleaseLink: string;
  preSaveLink: string;
  hasMainReleaseLink: boolean;
  hasPreSaveLink: boolean;
  hasAnyLink: boolean;
  activeLinkForStage: string;
  publicHubPath: string;
  source: "smartLinkUrl" | "streamingLink" | "dspLinks" | "smartLinks" | "none";
}

function cleanHttpOrEmpty(raw?: string | null): string {
  const trimmed = String(raw || "").trim();
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return "";
}

export function resolveCanonicalReleaseLinks(
  release: ReleaseLinkLike | null | undefined,
  stage?: string
): CanonicalReleaseLinks {
  const slug = String(release?.publicSlug || release?.presaveSlug || release?.id || "").trim();
  const publicHubPath = slug ? `/r/${encodeURIComponent(slug)}` : "";
  if (!release) {
    return {
      mainReleaseLink: "",
      preSaveLink: "",
      hasMainReleaseLink: false,
      hasPreSaveLink: false,
      hasAnyLink: false,
      activeLinkForStage: "",
      publicHubPath: "",
      source: "none",
    };
  }

  const smartLinkUrl = cleanHttpOrEmpty(release.smartLinkUrl);
  const streamingLink = cleanHttpOrEmpty(release.streamingLink);
  const dspLinks = release.dspLinks || {};
  const smartLinks = release.smartLinks || {};

  const fromDsp =
    cleanHttpOrEmpty(dspLinks.spotify) ||
    cleanHttpOrEmpty(dspLinks.appleMusic) ||
    cleanHttpOrEmpty(dspLinks.youtube) ||
    cleanHttpOrEmpty(dspLinks.audiomack) ||
    cleanHttpOrEmpty(dspLinks.boomplay) ||
    cleanHttpOrEmpty(dspLinks.deezer) ||
    cleanHttpOrEmpty(dspLinks.tidal) ||
    "";

  const fromSmartMap =
    cleanHttpOrEmpty(smartLinks.custom) ||
    cleanHttpOrEmpty(smartLinks.spotify) ||
    cleanHttpOrEmpty(smartLinks.appleMusic) ||
    cleanHttpOrEmpty(smartLinks.youtube) ||
    cleanHttpOrEmpty(smartLinks.youtubeMusic) ||
    cleanHttpOrEmpty(smartLinks.audiomack) ||
    cleanHttpOrEmpty(smartLinks.boomplay) ||
    cleanHttpOrEmpty(smartLinks.tidal) ||
    cleanHttpOrEmpty(smartLinks.deezer) ||
    cleanHttpOrEmpty(smartLinks.soundcloud) ||
    "";

  let mainReleaseLink = "";
  let source: CanonicalReleaseLinks["source"] = "none";
  if (smartLinkUrl) {
    mainReleaseLink = smartLinkUrl;
    source = "smartLinkUrl";
  } else if (streamingLink) {
    mainReleaseLink = streamingLink;
    source = "streamingLink";
  } else if (fromDsp) {
    mainReleaseLink = fromDsp;
    source = "dspLinks";
  } else if (fromSmartMap) {
    mainReleaseLink = fromSmartMap;
    source = "smartLinks";
  }

  const preSaveLink =
    cleanHttpOrEmpty(release.preSaveUrl) ||
    cleanHttpOrEmpty(release.preSaveLink) ||
    cleanHttpOrEmpty(smartLinks.presave) ||
    "";

  const isPrePhase = stage === "foundation" || stage === "pre_release";
  const activeLinkForStage = isPrePhase
    ? preSaveLink || mainReleaseLink || publicHubPath
    : mainReleaseLink || preSaveLink || publicHubPath;

  return {
    mainReleaseLink,
    preSaveLink,
    hasMainReleaseLink: Boolean(mainReleaseLink),
    hasPreSaveLink: Boolean(preSaveLink),
    hasAnyLink: Boolean(mainReleaseLink || preSaveLink),
    activeLinkForStage,
    publicHubPath,
    source,
  };
}

export interface FactualReadinessPillar {
  label: string;
  status: string;
  tone: "neutral" | "info" | "warning" | "success" | "danger";
  summary: string;
  items: Array<{ label: string; done: boolean; note: string }>;
}

export interface FactualReleaseReadiness {
  preparation: FactualReadinessPillar;
  distribution: FactualReadinessPillar;
  campaign: FactualReadinessPillar;
  canonicalLinks: CanonicalReleaseLinks;
  normalizedDistributionStatus: CanonicalDistributionStatus;
  missingLiveLinkWarning: boolean;
}

export function computeFactualReleaseReadiness(
  release: {
    id?: string;
    title?: string;
    releaseDate?: string;
    releaseType?: string;
    genre?: string;
    primaryGenre?: string;
    coverUrl?: string;
    coverAssetId?: string;
    audioUrl?: string;
    audioAssetId?: string;
    masterAudioAssetId?: string;
    tracks?: Array<{ masterAudioAssetId?: string; audioAssetId?: string }>;
    status?: string;
    distributionStatus?: string;
    distributionPath?: DistributionPath;
    distributionRequestId?: string;
    streamingLink?: string;
    preSaveLink?: string;
    smartLinkUrl?: string;
    preSaveUrl?: string;
    dspLinks?: ReleaseLinkMapLike | null;
    smartLinks?: ReleaseLinkMapLike | null;
    publicSlug?: string;
    presaveSlug?: string;
    campaignPackage?: {
      status?: string;
      deliverables?: Array<{
        approvalStatus?: string;
        deliveredAssetId?: string;
        artistStatus?: string;
        unlocked?: boolean;
      }>;
      promoPack?: {
        posts?: Array<{
          approvalStatus?: string;
          deliveredAssetId?: string;
          unlocked?: boolean;
        }>;
      };
    } | null;
  },
  assets?: Array<{ releaseId?: string; category?: string; url?: string }>
): FactualReleaseReadiness {
  const relAssets = (assets || []).filter((a) => a.releaseId && release.id && a.releaseId === release.id);
  const hasCover = Boolean(
    release.coverUrl ||
      release.coverAssetId ||
      relAssets.some((a) => a.category === "artwork" || a.category === "cover")
  );
  const hasMasterAudio = Boolean(
    release.masterAudioAssetId ||
      release.audioAssetId ||
      release.audioUrl ||
      (release.tracks || []).some((t) => t.masterAudioAssetId || t.audioAssetId) ||
      relAssets.some((a) => a.category === "audio")
  );
  const hasMetadata = Boolean(
    String(release.title || "").trim() &&
      String(release.releaseDate || "").trim() &&
      String(release.primaryGenre || release.genre || "").trim()
  );

  const prepDoneCount = [hasCover, hasMasterAudio, hasMetadata].filter(Boolean).length;
  const preparation: FactualReadinessPillar = {
    label: "Release Preparation",
    status:
      prepDoneCount === 3
        ? "Prepared"
        : prepDoneCount === 0
        ? "Not started"
        : `${prepDoneCount} of 3 ready`,
    tone: prepDoneCount === 3 ? "success" : prepDoneCount > 0 ? "info" : "neutral",
    summary:
      prepDoneCount === 3
        ? "Cover artwork, master audio, and core metadata are attached."
        : "Attach missing preparation items before distributing.",
    items: [
      { label: "Cover artwork", done: hasCover, note: hasCover ? "Attached" : "Missing" },
      { label: "Master audio", done: hasMasterAudio, note: hasMasterAudio ? "Attached" : "Missing" },
      { label: "Release metadata", done: hasMetadata, note: hasMetadata ? "Complete" : "Needs title, date, or genre" },
    ],
  };

  const links = resolveCanonicalReleaseLinks(release);
  const normStatus = normalizeDistributionStatus(release.distributionStatus);
  const distMeta = getDistributionStatusMeta(normStatus);
  const isInFlight = normStatus === "submitted" || normStatus === "processing" || normStatus === "delayed";
  const isVerifiedLive = normStatus === "live" && links.hasMainReleaseLink;
  // Never nag about a missing streaming link when distribution is submitted, processing, or delayed
  const missingLiveLinkWarning =
    normStatus === "live" && !links.hasMainReleaseLink;

  const pathLabel =
    release.distributionPath === "independent"
      ? "Independent distributor"
      : release.distributionPath === "keedohub_assisted"
      ? "KeedoHub assistance"
      : "Not selected yet";

  const distribution: FactualReadinessPillar = {
    label: "Distribution",
    status: isVerifiedLive ? "Live" : normStatus === "live" ? "Needs live link" : distMeta.label,
    tone: isVerifiedLive
      ? "success"
      : missingLiveLinkWarning
      ? "warning"
      : distMeta.tone,
    summary: isVerifiedLive
      ? "Verified Main Release Link is attached and live."
      : isInFlight
      ? `Distribution is ${distMeta.shortLabel.toLowerCase()}. Add the Main Release Link once stores go live.`
      : normStatus === "rejected"
      ? "Distribution was flagged by the distributor. Resolve the issue and resubmit."
      : missingLiveLinkWarning
      ? "A Main Release Link is required before marking this release publicly live."
      : links.hasPreSaveLink
      ? "Pre-save link attached ahead of release day."
      : "Choose how you will distribute this release.",
    items: [
      { label: "Journey", done: Boolean(release.distributionPath), note: pathLabel },
      {
        label: "Main Release Link",
        done: links.hasMainReleaseLink,
        note: links.hasMainReleaseLink
          ? "Added"
          : isInFlight
          ? "Pending store delivery"
          : "Required before live",
      },
      {
        label: "Pre-save Link",
        done: links.hasPreSaveLink,
        note: links.hasPreSaveLink ? "Added" : "Optional",
      },
    ],
  };

  const deliverables = Array.isArray(release.campaignPackage?.deliverables)
    ? release.campaignPackage!.deliverables!
    : [];
  const promoPosts = Array.isArray(release.campaignPackage?.promoPack?.posts)
    ? release.campaignPackage!.promoPack!.posts!
    : [];
  const totalPrepared = deliverables.length + promoPosts.length;
  const approvedCount =
    deliverables.filter((d) => d.approvalStatus === "approved" || d.unlocked === true).length +
    promoPosts.filter((p) => p.approvalStatus === "approved" || p.unlocked === true).length;
  const deliveredCount =
    deliverables.filter((d) => Boolean(d.deliveredAssetId) || d.unlocked === true).length +
    promoPosts.filter((p) => Boolean(p.deliveredAssetId) || p.unlocked === true).length;
  const postedCount = deliverables.filter((d) => d.artistStatus === "posted").length;

  const campaign: FactualReadinessPillar = {
    label: "Campaign",
    status:
      totalPrepared === 0
        ? "Not prepared"
        : deliveredCount > 0
        ? `${deliveredCount} delivered`
        : approvedCount > 0
        ? `${approvedCount} approved`
        : `${totalPrepared} in studio review`,
    tone:
      deliveredCount > 0
        ? "success"
        : approvedCount > 0
        ? "info"
        : totalPrepared > 0
        ? "warning"
        : "neutral",
    summary:
      totalPrepared === 0
        ? "Rollout and promo pack assets are not prepared yet."
        : postedCount > 0
        ? `${postedCount} rollout post${postedCount === 1 ? "" : "s"} marked posted.`
        : deliveredCount > 0
        ? `${deliveredCount} ready asset${deliveredCount === 1 ? "" : "s"} available to download and share.`
        : "Assets are awaiting studio review and approval.",
    items: [
      { label: "Prepared", done: totalPrepared > 0, note: `${totalPrepared}` },
      { label: "Approved", done: approvedCount > 0, note: `${approvedCount}` },
      { label: "Delivered", done: deliveredCount > 0, note: `${deliveredCount}` },
      { label: "Published", done: postedCount > 0, note: `${postedCount}` },
    ],
  };

  return {
    preparation,
    distribution,
    campaign,
    canonicalLinks: links,
    normalizedDistributionStatus: normStatus,
    missingLiveLinkWarning,
  };
}

export function resolveSafeTimezone(raw?: string | null): string {
  const candidate = String(raw || "").trim();
  if (candidate) {
    try {
      Intl.DateTimeFormat(undefined, { timeZone: candidate });
      return candidate;
    } catch {
      // fall through
    }
  }
  try {
    const localTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (localTz) {
      Intl.DateTimeFormat(undefined, { timeZone: localTz });
      return localTz;
    }
  } catch {
    // fall through
  }
  return "UTC";
}

export const COMMON_TIMEZONES: Array<{ value: string; label: string }> = [
  { value: "UTC", label: "UTC" },
  { value: "Africa/Lagos", label: "Lagos (WAT)" },
  { value: "Africa/Nairobi", label: "Nairobi (EAT)" },
  { value: "Africa/Johannesburg", label: "Johannesburg (SAST)" },
  { value: "Africa/Accra", label: "Accra (GMT)" },
  { value: "Europe/London", label: "London (GMT/BST)" },
  { value: "Europe/Paris", label: "Paris / Berlin (CET)" },
  { value: "America/New_York", label: "New York (ET)" },
  { value: "America/Chicago", label: "Chicago (CT)" },
  { value: "America/Los_Angeles", label: "Los Angeles (PT)" },
  { value: "America/Toronto", label: "Toronto (ET)" },
  { value: "America/Sao_Paulo", label: "São Paulo (BRT)" },
  { value: "Asia/Dubai", label: "Dubai (GST)" },
  { value: "Asia/Tokyo", label: "Tokyo (JST)" },
  { value: "Australia/Sydney", label: "Sydney (AEST)" },
];

export interface RolloutScheduleSuggestion {
  key: string;
  scheduledDate: string;
  suggestedTimeLocal: string;
  suggestedWindowLabel: string;
  timezone: string;
  primaryPlatform: string;
}

const PLATFORM_WINDOWS: Record<string, Array<{ time: string; label: string }>> = {
  Instagram: [
    { time: "18:30", label: "Evening scroll window" },
    { time: "12:15", label: "Midday break window" },
    { time: "19:30", label: "Prime evening window" },
  ],
  TikTok: [
    { time: "19:00", label: "Evening discovery window" },
    { time: "16:30", label: "Late afternoon window" },
    { time: "20:15", label: "Night session window" },
  ],
  YouTube: [
    { time: "15:00", label: "Afternoon viewing window" },
    { time: "17:00", label: "Early evening premiere" },
  ],
  Spotify: [
    { time: "09:00", label: "Morning release check" },
    { time: "11:00", label: "Late morning listening" },
  ],
  "Apple Music": [
    { time: "09:30", label: "Morning release check" },
    { time: "13:00", label: "Afternoon catalog window" },
  ],
  "X / Press": [
    { time: "10:30", label: "Morning press window" },
    { time: "14:00", label: "Afternoon media window" },
  ],
};

function addDaysIso(isoDate: string, days: number): string {
  const base = /^\d{4}-\d{2}-\d{2}$/.test(isoDate) ? `${isoDate}T12:00:00Z` : isoDate;
  const d = new Date(base);
  if (Number.isNaN(d.getTime())) return isoDate;
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * Deterministically assigns spread-out dates and publishing windows across the rollout
 * while avoiding consecutive identical categories/platforms on the same day.
 */
export function buildRolloutSchedule<
  T extends {
    key: string;
    dayOffset?: number;
    scheduledDate?: string;
    stage?: string;
    category?: string;
    platformVariants?: Array<{ platform?: string }>;
  }
>(deliverables: T[], releaseDate: string, timezoneInput?: string | null): RolloutScheduleSuggestion[] {
  const timezone = resolveSafeTimezone(timezoneInput);
  const safeBaseDate = /^\d{4}-\d{2}-\d{2}$/.test(String(releaseDate || "").trim())
    ? String(releaseDate).trim()
    : new Date().toISOString().slice(0, 10);

  const ordered = [...deliverables].sort((a, b) => {
    const da = typeof a.dayOffset === "number" ? a.dayOffset : 0;
    const db = typeof b.dayOffset === "number" ? b.dayOffset : 0;
    if (da !== db) return da - db;
    return a.key.localeCompare(b.key);
  });

  // Avoid stacking duplicate categories adjacently within same date bucket
  const dateCounts = new Map<string, number>();
  const lastCategoryOnDate = new Map<string, string>();
  const usedWindowCounter = new Map<string, number>();

  return ordered.map((item) => {
    const baseOffset = typeof item.dayOffset === "number" ? item.dayOffset : 0;
    let candidateDate =
      item.scheduledDate && /^\d{4}-\d{2}-\d{2}$/.test(item.scheduledDate)
        ? item.scheduledDate
        : addDaysIso(safeBaseDate, baseOffset);

    const category = String(item.category || "General").trim();
    // Spread same-day overcrowding (except release day hero assets can share release day with distinct slots)
    const maxPerDay = item.stage === "release_day" ? 2 : 1;
    let guard = 0;
    while (guard < 10) {
      const count = dateCounts.get(candidateDate) || 0;
      const prevCat = lastCategoryOnDate.get(candidateDate);
      if (count < maxPerDay && (!prevCat || prevCat !== category || item.stage === "release_day")) {
        break;
      }
      candidateDate = addDaysIso(candidateDate, baseOffset < 0 ? -1 : 1);
      guard += 1;
    }

    const slotOnDay = dateCounts.get(candidateDate) || 0;
    dateCounts.set(candidateDate, slotOnDay + 1);
    lastCategoryOnDate.set(candidateDate, category);

    const rawPlatform = String(item.platformVariants?.[0]?.platform || "").trim();
    const primaryPlatform = PLATFORM_WINDOWS[rawPlatform]
      ? rawPlatform
      : /tiktok|reel|short|vertical|canvas|motion/i.test(`${rawPlatform} ${category} ${item.key}`)
      ? "TikTok"
      : /youtube/i.test(`${rawPlatform} ${category} ${item.key}`)
      ? "YouTube"
      : /spotify/i.test(`${rawPlatform} ${category} ${item.key}`)
      ? "Spotify"
      : /apple/i.test(`${rawPlatform} ${category} ${item.key}`)
      ? "Apple Music"
      : /press|pitch|curator|bio|one.?sheet/i.test(`${rawPlatform} ${category} ${item.key}`)
      ? "X / Press"
      : "Instagram";

    const windows = PLATFORM_WINDOWS[primaryPlatform] || PLATFORM_WINDOWS.Instagram;
    const winIdx = ((usedWindowCounter.get(primaryPlatform) || 0) + slotOnDay) % windows.length;
    usedWindowCounter.set(primaryPlatform, (usedWindowCounter.get(primaryPlatform) || 0) + 1);
    const chosen = windows[winIdx];

    return {
      key: item.key,
      scheduledDate: candidateDate,
      suggestedTimeLocal: chosen.time,
      suggestedWindowLabel: chosen.label,
      timezone,
      primaryPlatform,
    };
  });
}

function stableCaptionHash(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function normalizeForSimilarityCheck(text: string): string[] {
  return String(text || "")
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/#[a-z0-9_]+/g, " ")
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 2);
}

function computeLightTrigramOverlap(candidate: string, priors: string[]): number {
  if (!priors || priors.length === 0) return 0;
  const words = normalizeForSimilarityCheck(candidate);
  if (words.length < 3) return 0;
  const candTrigrams = new Set<string>();
  for (let i = 0; i <= words.length - 3; i++) {
    candTrigrams.add(`${words[i]} ${words[i + 1]} ${words[i + 2]}`);
  }
  const candOpener = words.slice(0, 4).join(" ");
  let maxScore = 0;
  for (const prev of priors) {
    const pw = normalizeForSimilarityCheck(prev);
    if (pw.length < 3) continue;
    const prevOpener = pw.slice(0, 4).join(" ");
    if (candOpener && prevOpener && candOpener === prevOpener) {
      return 0.92;
    }
    const prevSet = new Set<string>();
    for (let i = 0; i <= pw.length - 3; i++) {
      prevSet.add(`${pw[i]} ${pw[i + 1]} ${pw[i + 2]}`);
    }
    let inter = 0;
    candTrigrams.forEach((tg) => {
      if (prevSet.has(tg)) inter += 1;
    });
    const union = candTrigrams.size + prevSet.size - inter;
    const score = union > 0 ? inter / union : 0;
    if (score > maxScore) maxScore = score;
  }
  return maxScore;
}

export interface HashtagCluster {
  label: string;
  tags: string[];
}

export function organizeHashtagClusters(
  input:
    | {
        artistName?: string;
        releaseTitle?: string;
        genre?: string;
        artistLocation?: string;
        stage?: string;
        baseHashtags?: string[];
        avoidRules?: string[];
        variationSeed?: string | number;
      }
    | string[]
): { all: string[]; groups: HashtagCluster[] } {
  const normalizedInput = Array.isArray(input)
    ? { artistName: "", releaseTitle: "", baseHashtags: input }
    : input || {};

  const cleanTag = (raw: string) => {
    const stripped = String(raw || "").replace(/[^a-zA-Z0-9]/g, "");
    return stripped.length > 1 ? `#${stripped}` : "";
  };
  const avoidLower = (normalizedInput.avoidRules || [])
    .map((r) => String(r || "").toLowerCase().trim())
    .filter((r) => r.length >= 3);
  const isTagAllowed = (tag: string) => {
    if (!tag || tag.length <= 2) return false;
    const lower = tag.toLowerCase();
    return !avoidLower.some((rule) => lower.includes(rule.replace(/\s+/g, "")));
  };

  const artistTag = cleanTag(normalizedInput.artistName || "");
  const titleTag = cleanTag(String(normalizedInput.releaseTitle || "").slice(0, 24));
  const genreTag = cleanTag(normalizedInput.genre || "");
  const locTag = normalizedInput.artistLocation
    ? cleanTag(String(normalizedInput.artistLocation).split(",")[0])
    : "";
  const isPre = normalizedInput.stage === "foundation" || normalizedInput.stage === "pre_release";
  const isMotion = normalizedInput.stage === "streaming_motion";

  const identityTags = Array.from(
    new Set([artistTag, titleTag, ...(artistTag || titleTag ? [] : ["#NewMusic"])].filter(isTagAllowed))
  ).slice(0, 3);

  const rawBase = (normalizedInput.baseHashtags || [])
    .map((h) => (String(h).startsWith("#") ? String(h).trim() : `#${String(h).trim()}`))
    .filter(isTagAllowed);

  const soundTags = Array.from(
    new Set(
      [
        genreTag,
        locTag,
        ...rawBase.filter(
          (t) =>
            !identityTags.some((it) => it.toLowerCase() === t.toLowerCase()) &&
            !/^#(newmusic|outnow|presave|presavenow|independentmusic)$/i.test(t)
        ),
      ].filter(isTagAllowed)
    )
  ).slice(0, 4);

  const preTagPools = [
    ["#PreSave", "#ComingSoon", "#StudioNotes"],
    ["#BeforeMidnight", "#NewSound", "#IndieMusic"],
    ["#ReleaseSeason", "#EarlyListen", "#UpcomingDrop"],
    ["#Soundcheck", "#ArtistJourney", "#PreSaveLink"],
  ];
  const motionTagPools = [
    ["#VisualLoop", "#NowPlaying", "#SoundDesign"],
    ["#LoopingArt", "#HeadphoneCheck", "#AudioVisual"],
    ["#MotionArt", "#LateNightRotation", "#LiveCut"],
  ];
  const releaseTagPools = [
    ["#OutNow", "#NowStreaming", "#OnRepeat"],
    ["#FreshListen", "#TrackOfTheDay", "#IndieRelease"],
    ["#NewRelease", "#Rotation", "#SupportIndie"],
    ["#StreamingEverywhere", "#HeadphonesOn", "#MusicDiscovery"],
  ];
  const seedHash = stableCaptionHash(
    `${normalizedInput.artistName || ""}:${normalizedInput.releaseTitle || ""}:${normalizedInput.stage || ""}:${normalizedInput.variationSeed || ""}`
  );
  const chosenPool = isPre
    ? preTagPools[seedHash % preTagPools.length]
    : isMotion
    ? motionTagPools[seedHash % motionTagPools.length]
    : releaseTagPools[seedHash % releaseTagPools.length];

  const reachTags = Array.from(
    new Set(
      [...rawBase.slice(-2), ...chosenPool].filter(
        (t) =>
          isTagAllowed(t) &&
          !identityTags.some((it) => it.toLowerCase() === t.toLowerCase()) &&
          !soundTags.some((st) => st.toLowerCase() === t.toLowerCase())
      )
    )
  ).slice(0, 4);

  const groups: HashtagCluster[] = [
    { label: "Artist & Release", tags: identityTags },
    { label: "Sound & Scene", tags: soundTags },
    { label: "Drop & Discovery", tags: reachTags },
  ].filter((g) => g.tags.length > 0);

  const all = Array.from(new Set(groups.flatMap((g) => g.tags))).slice(0, 9);
  return { all, groups };
}

export function formatPlatformCaptionPack(input: {
  deliverableTitle: string;
  deliverableKey?: string;
  stage?: string;
  purpose?: string;
  baseCaption?: string;
  baseHashtags?: string[];
  baseCta?: string;
  releaseTitle: string;
  artistName: string;
  genre?: string;
  releaseDate?: string;
  songStory?: string;
  artistLocation?: string;
  approvedIdentityDirection?: string;
  visualMood?: string;
  soundDescription?: string;
  voiceTraits?: string[];
  avoidRules?: string[];
  recentCaptions?: string[];
  variationSeed?: string | number;
  canonicalLinks: CanonicalReleaseLinks;
}): {
  cta: string;
  hashtags: string[];
  hashtagGroups: HashtagCluster[];
  platformCaptions: Record<string, string>;
} {
  const cleanTitle = String(input.releaseTitle || "New Release").trim();
  const cleanArtist = String(input.artistName || "Artist").trim();
  const cleanGenre = String(input.genre || "").trim();
  const cleanLocation = String(input.artistLocation || "").trim();
  const cleanSound = String(input.soundDescription || "").trim().slice(0, 110);
  const cleanMood = String(input.visualMood || input.approvedIdentityDirection || "").trim().slice(0, 80);
  const link = input.canonicalLinks.activeLinkForStage;
  const isPre = input.stage === "foundation" || input.stage === "pre_release";
  const isPost = input.stage === "post_release";
  const isMotion = input.stage === "streaming_motion";
  const seed = stableCaptionHash(
    `${cleanArtist}|${cleanTitle}|${input.deliverableKey || input.deliverableTitle}|${input.stage || ""}|${cleanGenre}|${input.variationSeed ?? ""}`
  );

  const dynamicPreCtas = input.canonicalLinks.hasPreSaveLink
    ? ["Lock your pre-save", "Add before release day", "Save early at the link"]
    : ["Follow the countdown", "Save the release date", "Catch first-listen alerts"];
  const dynamicLiveCtas = input.canonicalLinks.hasMainReleaseLink
    ? ["Play it from track one", "Add to your rotation", "Listen through the link"]
    : ["Share with a friend who listens closely", "Tell me which moment hits first", "Save for your next late drive"];

  const rawBaseCta = String(input.baseCta || "").trim();
  const cta =
    rawBaseCta ||
    (isPre
      ? dynamicPreCtas[seed % dynamicPreCtas.length]
      : dynamicLiveCtas[seed % dynamicLiveCtas.length]);

  const { all: hashtags, groups: hashtagGroups } = organizeHashtagClusters({
    artistName: cleanArtist,
    releaseTitle: cleanTitle,
    genre: cleanGenre,
    artistLocation: cleanLocation,
    stage: input.stage,
    baseHashtags: input.baseHashtags,
    avoidRules: input.avoidRules,
    variationSeed: `${input.deliverableKey || input.deliverableTitle}:${input.variationSeed ?? seed}`,
  });

  const storyExcerpt = input.songStory ? String(input.songStory).trim().slice(0, 160) : "";
  const rawBase = String(input.baseCaption || "").trim();
  const hasRichBreaks = rawBase.includes("\n");
  const dateClause = input.releaseDate ? ` (${input.releaseDate})` : "";
  const cityTag = cleanLocation ? ` out of ${cleanLocation}` : "";
  const genreWord = cleanGenre || "independent";
  const priorList = Array.isArray(input.recentCaptions) ? input.recentCaptions : [];

  const igPreHooks = [
    `${cleanTitle}${dateClause} started as an unfiltered voice note${cityTag}.`,
    `One frame before "${cleanTitle}" arrives${dateClause}.`,
    `Built around ${cleanSound || `${genreWord} textures`} — "${cleanTitle}" lands${dateClause || " soon"}.`,
    `If you've been waiting on where ${cleanArtist} goes next, start with "${cleanTitle}"${dateClause}.`,
    `No rush on this rollout: "${cleanTitle}" is shaped for listeners who catch every detail${dateClause}.`,
    `Countdown on "${cleanTitle}"${dateClause} — every layer carries part of the story.`,
  ];
  const igPostHooks = [
    `What stayed with you most after your first listen to "${cleanTitle}"?`,
    `Living with "${cleanTitle}" alongside everyone spinning it in ${cleanLocation || "your speakers"}.`,
    `Weeks after drop day, the heartbeat inside "${cleanTitle}" still pulls focus.`,
    `${cleanArtist} — "${cleanTitle}": built to outlast release weekend.`,
    `Still unpacking the lines and low-end pocket inside "${cleanTitle}".`,
    `Seeing "${cleanTitle}" find its way into late-night playlists means everything.`,
  ];
  const igMotionHooks = [
    `Visual companion for "${cleanTitle}" — watch how the art moves with the hook.`,
    `Headphones on for this motion study of "${cleanTitle}" by ${cleanArtist}.`,
    `Bringing the visual world of "${cleanTitle}" to life at 9:16.`,
    `Put "${cleanTitle}" on full screen and let the ${cleanMood || genreWord} palette breathe.`,
  ];
  const igReleaseHooks = [
    `"${cleanTitle}" by ${cleanArtist} is yours now${cityTag ? ` — straight${cityTag}` : ""}.`,
    `Press play from zero seconds: "${cleanTitle}" is live everywhere.`,
    `After late nights dialing in the mix, "${cleanTitle}" is finally out in the open.`,
    `Welcome inside "${cleanTitle}" — ${cleanSound || `${genreWord} built for full-volume playback`}.`,
    `${cleanArtist} steps into "${cleanTitle}" today. No shortcuts, just the record.`,
    `The wait ends today: "${cleanTitle}" is streaming on every platform.`,
  ];

  const igPool = isPre ? igPreHooks : isPost ? igPostHooks : isMotion ? igMotionHooks : igReleaseHooks;
  let hookLine = igPool[seed % igPool.length];
  if (priorList.length > 0) {
    let bestHook = hookLine;
    let lowest = 1;
    for (let i = 0; i < igPool.length; i++) {
      const cand = igPool[(seed + i) % igPool.length];
      const ov = computeLightTrigramOverlap(cand, priorList);
      if (ov < lowest) {
        lowest = ov;
        bestHook = cand;
      }
      if (ov < 0.28) break;
    }
    hookLine = bestHook;
  }

  const engagePool = isPre
    ? [
        `Save this early and tell me what mood "${cleanTitle}" sounds like to you.`,
        `Which element in the preview pulls you in first?`,
        `Bookmark this ahead of ${input.releaseDate || "release night"}.`,
        `Comment a single word that fits this atmosphere.`,
      ]
    : isPost
    ? [
        `Which lyric or timestamp still lingers for you?`,
        `Tag someone who would play "${cleanTitle}" twice in a row.`,
        `Let me know how this record fits into your week.`,
        `Drop your honest reaction in the replies.`,
      ]
    : [
        `Play it twice on good speakers and tell me what stands out.`,
        `Add "${cleanTitle}" to the playlist you actually keep on repeat.`,
        `Send this track to the one friend who gets the ${genreWord} sound.`,
        `Which second of the arrangement hit hardest on first play?`,
      ];
  const engagePrompt = engagePool[(seed >>> 3) % engagePool.length];

  const bodyBlock = hasRichBreaks
    ? rawBase
    : rawBase || storyExcerpt || (isPre
        ? `Every piece of "${cleanTitle}" leans into ${cleanSound || `${genreWord} warmth and direct honesty`}.`
        : `${cleanArtist} pairs ${cleanSound || `${genreWord} rhythm`} with unvarnished storytelling throughout "${cleanTitle}".`);

  const linkLine = link ? `${cta} -> ${link}` : cta;

  const igText = [
    hookLine,
    "",
    bodyBlock,
    "",
    engagePrompt,
    linkLine,
    "",
    hashtags.join(" "),
  ]
    .filter((l, i, arr) => !(l === "" && arr[i - 1] === ""))
    .join("\n")
    .trim();

  const tiktokHooks = isPre
    ? [
        `A few seconds inside "${cleanTitle}" before ${input.releaseDate || "drop day"}.`,
        `This pocket in "${cleanTitle}" refused to leave the studio.`,
        `Previewing the hook of "${cleanTitle}" — ${cleanGenre || "music"} built from scratch.`,
        `Hear the bridge of "${cleanTitle}" before it hits libraries${dateClause}.`,
      ]
    : [
        `When "${cleanTitle}" opens up at the chorus — zero skips.`,
        `The moment inside "${cleanTitle}" that shaped the whole mix.`,
        `Put headphones on for 10 seconds of "${cleanTitle}" by ${cleanArtist}.`,
        `Use this sound if "${cleanTitle}" fits your night drive mood.`,
      ];
  const tiktokHook = tiktokHooks[(seed >>> 5) % tiktokHooks.length];
  const tiktokText = [
    tiktokHook,
    "",
    isPre
      ? `${storyExcerpt || `Drops ${input.releaseDate || "soon"}. Save the sound early so it lands in your queue.`}`
      : `${storyExcerpt || `Run the chorus back and tell me which line caught you.`}`,
    "",
    hashtags.slice(0, 6).join(" "),
  ]
    .join("\n")
    .trim();

  const xHooks = isPre
    ? [
        `"${cleanTitle}" arrives${dateClause || " soon"}.\n\n${storyExcerpt || `${genreWord} crafted without compromise.`}`,
        `Countdown for "${cleanTitle}"${dateClause}.\n\n${cleanSound || `Built for listeners who care about the details.`}`,
        `${cleanArtist} — "${cleanTitle}"${dateClause}.\n\nLock it in before midnight hits.`,
      ]
    : [
        `"${cleanTitle}" is out now.\n\n${storyExcerpt || `Play it loud from start to finish.`}`,
        `New chapter: "${cleanTitle}" by ${cleanArtist} is live everywhere.`,
        `No filler on "${cleanTitle}". First spin check: which moment stands out most?`,
      ];
  const xHook = xHooks[(seed >>> 7) % xHooks.length];
  const xLinkSuffix = `${link ? `${cta}: ${link}\n` : ""}${hashtags.slice(0, 3).join(" ")}`.trim();
  const maxXHookLen = Math.max(60, 256 - xLinkSuffix.length - 2);
  const clampedXHook =
    xHook.length > maxXHookLen ? `${xHook.slice(0, Math.max(40, maxXHookLen - 1)).trimEnd()}…` : xHook;
  const xText = `${clampedXHook}\n\n${xLinkSuffix}`.trim().slice(0, 258);

  const threadsOpeners = isPre
    ? [
        `Getting ready to hand "${cleanTitle}"${dateClause} over to you.`,
        `Studio check before "${cleanTitle}" lands${dateClause}.`,
        `Honest note on making "${cleanTitle}"${cityTag}:`,
      ]
    : [
        `Day-one listening check for "${cleanTitle}":`,
        `Still thinking about how "${cleanTitle}" came together:`,
        `Where are you spinning "${cleanTitle}" from today?`,
      ];
  const threadsText = [
    threadsOpeners[(seed >>> 9) % threadsOpeners.length],
    "",
    storyExcerpt || (isPre ? `Pre-save or bookmark it so it lands straight in your rotation.` : `Take two minutes with the full track and let me know your favorite line.`),
    "",
    linkLine,
  ]
    .join("\n")
    .trim();

  const youtubeText = [
    `${cleanArtist} — "${cleanTitle}" (${input.deliverableTitle})`,
    "",
    storyExcerpt ||
      `Official ${cleanGenre ? `${cleanGenre} ` : ""}visual & audio presentation from ${cleanArtist}${cityTag}.${input.releaseDate ? ` Release date: ${input.releaseDate}.` : ""}`,
    "",
    `Listen: ${linkLine}`,
    `Subscribe and turn on alerts to catch upcoming live sessions and visuals.`,
    "",
    hashtags.slice(0, 8).join(" "),
  ]
    .join("\n")
    .trim();

  return {
    cta,
    hashtags,
    hashtagGroups,
    platformCaptions: {
      instagram: igText,
      tiktok: tiktokText,
      x: xText,
      threads: threadsText,
      youtube: youtubeText,
    },
  };
}

export type DirectSharePlatformId =
  | "instagram"
  | "tiktok"
  | "x"
  | "threads"
  | "whatsapp"
  | "facebook"
  | "youtube"
  | "telegram";

export interface DirectSocialShareTarget {
  id: DirectSharePlatformId;
  label: string;
  actionHint: string;
  appSchemeUrl?: string;
  webComposerUrl: string;
  requiresMediaDownload: boolean;
  supportsPrefillText: boolean;
}

export function isMobileTouchDevice(): boolean {
  if (typeof navigator === "undefined") return false;
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || "");
}

export function buildSocialShareTargets(input: {
  fullText: string;
  xText: string;
  shareUrl: string;
}): Record<DirectSharePlatformId, DirectSocialShareTarget> {
  const encodedFull = encodeURIComponent(input.fullText);
  const encodedX = encodeURIComponent(input.xText.slice(0, 240));
  const encodedUrl = encodeURIComponent(input.shareUrl);

  return {
    instagram: {
      id: "instagram",
      label: "Instagram",
      actionHint: "Shares image & copies caption · opens Instagram",
      appSchemeUrl: "instagram://story-camera",
      webComposerUrl: "https://www.instagram.com/",
      requiresMediaDownload: true,
      supportsPrefillText: false,
    },
    tiktok: {
      id: "tiktok",
      label: "TikTok",
      actionHint: "Shares media & copies caption · opens TikTok",
      appSchemeUrl: "snssdk1233://",
      webComposerUrl: "https://www.tiktok.com/upload?lang=en",
      requiresMediaDownload: true,
      supportsPrefillText: false,
    },
    x: {
      id: "x",
      label: "X (Twitter)",
      actionHint: "Shares image & caption · opens X composer",
      appSchemeUrl: `twitter://post?message=${encodedX}`,
      webComposerUrl: `https://x.com/intent/tweet?text=${encodedX}&url=${encodedUrl}`,
      requiresMediaDownload: true,
      supportsPrefillText: true,
    },
    threads: {
      id: "threads",
      label: "Threads",
      actionHint: "Shares image & caption · opens Threads",
      webComposerUrl: `https://www.threads.net/intent/post?text=${encodedFull}`,
      requiresMediaDownload: true,
      supportsPrefillText: true,
    },
    whatsapp: {
      id: "whatsapp",
      label: "WhatsApp",
      actionHint: "Shares image & caption · opens WhatsApp",
      webComposerUrl: `https://wa.me/?text=${encodedFull}`,
      requiresMediaDownload: true,
      supportsPrefillText: true,
    },
    facebook: {
      id: "facebook",
      label: "Facebook",
      actionHint: "Shares image & caption · opens Facebook",
      webComposerUrl: `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}&quote=${encodedFull}`,
      requiresMediaDownload: true,
      supportsPrefillText: true,
    },
    youtube: {
      id: "youtube",
      label: "YouTube",
      actionHint: "Shares media & copies caption · opens YouTube",
      appSchemeUrl: "youtube://upload",
      webComposerUrl: "https://studio.youtube.com/",
      requiresMediaDownload: true,
      supportsPrefillText: false,
    },
    telegram: {
      id: "telegram",
      label: "Telegram",
      actionHint: "Shares image & caption · opens Telegram",
      webComposerUrl: `https://t.me/share/url?url=${encodedUrl}&text=${encodedFull}`,
      requiresMediaDownload: true,
      supportsPrefillText: true,
    },
  };
}

/**
 * Opens a platform's posting composer directly. On mobile, tries the native
 * app URI scheme first (if the app is installed) and cleanly falls back to
 * the universal / web composer URL so the artist always lands somewhere useful.
 */
export function launchDirectSocialComposer(target: DirectSocialShareTarget): "app_attempted" | "web" {
  if (typeof window === "undefined") return "web";
  const mobile = isMobileTouchDevice();

  // Trigger native mobile app URI scheme when available (iOS/Android installed apps)
  if (mobile && target.appSchemeUrl) {
    const appLink = document.createElement("a");
    appLink.href = target.appSchemeUrl;
    appLink.rel = "noopener noreferrer";
    appLink.style.display = "none";
    document.body.appendChild(appLink);
    appLink.click();
    document.body.removeChild(appLink);
    return "app_attempted";
  }

  if (target.webComposerUrl) {
    window.open(target.webComposerUrl, "_blank", "noopener,noreferrer");
  }

  return "web";
}

export interface NativeShareInput {
  title: string;
  text: string;
  url?: string;
  file?: File | null;
}

export interface NativeShareResult {
  method: "native_file" | "native_text" | "fallback";
  cancelled?: boolean;
}

export async function performNativeAssetShare(
  input: NativeShareInput,
  nav?: {
    canShare?: (data?: ShareData) => boolean;
    share?: (data?: ShareData) => Promise<void>;
  }
): Promise<NativeShareResult> {
  const targetNav =
    nav || (typeof navigator !== "undefined" ? (navigator as Navigator) : undefined);

  if (targetNav && typeof targetNav.share === "function") {
    if (input.file) {
      const fileData: ShareData = {
        files: [input.file],
        title: input.title,
        text: input.text,
      };
      const canShareFiles =
        typeof targetNav.canShare === "function" ? targetNav.canShare(fileData) : false;
      if (canShareFiles) {
        try {
          await targetNav.share(fileData);
          return { method: "native_file" };
        } catch (err: any) {
          if (err?.name === "AbortError") {
            return { method: "native_file", cancelled: true };
          }
          // Fall through to text share / fallback
        }
      }
    }

    const textData: ShareData = {
      title: input.title,
      text: input.text,
      ...(input.url ? { url: input.url } : {}),
    };
    try {
      await targetNav.share(textData);
      return { method: "native_text" };
    } catch (err: any) {
      if (err?.name === "AbortError") {
        return { method: "native_text", cancelled: true };
      }
    }
  }

  return { method: "fallback" };
}

export const MOTION_DELIVERABLE_KEYS = new Set<string>([
  "spotify_canvas_vertical_loop",
  "apple_music_motion_artwork",
  "visualizer_short_loop",
  "streaming_canvas_banners",
  "teaser_reel_storyboard_1",
  "performance_session_storyboard",
  "vb_spotify_canvas_hud",
  "vb_apple_spatial_vector",
  "vb_visualizer_oscilloscope",
  "vb_tiktok_kinetic_loop",
  "vb_youtube_waveform_banner",
]);

export function isAfterReleaseDayDeliverable(
  item?: { stage?: string | null; dayOffset?: number | null; key?: string | null } | null
): boolean {
  if (!item) return false;
  const stage = String(item.stage || "").trim().toLowerCase();
  if (stage === "post_release") return true;
  if (typeof item.dayOffset === "number" && item.dayOffset > 0) return true;
  const key = String(item.key || "").trim().toLowerCase();
  return key === "visualizer_short_loop";
}

export function isMotionDeliverableAsset(
  item?: {
    key?: string | null;
    deliverableKind?: string | null;
    deliveryNature?: string | null;
    videoStatus?: string | null;
  } | null
): boolean {
  if (!item) return false;
  if (item.videoStatus === "rendered_mp4") return true;
  if (item.deliverableKind === "storyboard") return true;
  if (item.deliveryNature === "storyboard_and_visual_frame") return true;
  const key = String(item.key || "").trim().toLowerCase();
  return MOTION_DELIVERABLE_KEYS.has(key);
}

