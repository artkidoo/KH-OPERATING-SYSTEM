import type {
  ArtistContentAssetPublicDTO,
  ArtistContentAssetRecord,
  ArtistContentItemPublicDTO,
  ArtistContentItemRecord,
  ArtistContentPlanPublicDTO,
  ArtistContentPlanRecord,
  ArtistContentRequestPublicDTO,
  ArtistContentRequestRecord,
  ArtistContentStudioAspectRatio,
  ContentStudioGoal,
  ContentStudioItemStatus,
  ContentStudioPillarId,
  ContentStudioPillarMeta,
  ContentStudioPlatform,
  ContentStudioPlatformMeta,
  ContentStudioRequestStatus,
  ContentStudioSubmissionType,
  ContentStudioVisualFamily,
  ContentStudioVisualFamilyMeta,
} from "../../src/types";
import {
  ARTIST_CONTENT_STUDIO_COLLECTIONS,
  ARTIST_CONTENT_STUDIO_TEMPLATES,
} from "./artistContentStudio";
import { getGeminiProviderSummary } from "../ai/geminiClient";
import { getPrivateArtworkStorageSummary } from "../audio/artworkStudioStorage";
import { getDesignMasterRegistrySummary } from "./designMasterRegistry";

/**
 * Canonical Content Studio 2.0 pillars for ongoing, non-release artist presence.
 * Grounded purely in artist identity and music career communication.
 */
export const CONTENT_STUDIO_PILLARS: readonly ContentStudioPillarMeta[] = [
  {
    id: "identity_story",
    label: "Identity & Story",
    shortLabel: "Identity",
    description: "Who you are, where you come from, and what your sound stands for.",
    audienceValue: "Helps new listeners connect with the person behind the music.",
    exampleAngles: ["Artist manifesto", "Origin reflection", "Creative values note"],
    order: 1,
  },
  {
    id: "catalog_discovery",
    label: "Catalog Discovery",
    shortLabel: "Catalog",
    description: "Keep previously released songs, lyrics, and moments alive between drops.",
    audienceValue: "Turns casual followers into long-term listeners of your existing catalog.",
    exampleAngles: ["Lyric spotlight", "Hidden gem revisit", "Listening mood pairing"],
    order: 2,
  },
  {
    id: "fan_engagement",
    label: "Fan Engagement",
    shortLabel: "Fans",
    description: "Direct conversations, polls, prompts, and community check-ins.",
    audienceValue: "Invites meaningful replies instead of passive scrolling.",
    exampleAngles: ["Question prompt", "Song choice poll", "Fan appreciation note"],
    order: 3,
  },
  {
    id: "artist_lifestyle",
    label: "Artist Lifestyle & Personality",
    shortLabel: "Lifestyle",
    description: "Everyday taste, inspirations, aesthetics, and honest snapshots.",
    audienceValue: "Builds authentic familiarity without feeling scripted.",
    exampleAngles: ["Current rotation", "Daily ritual", "Visual moodboard"],
    order: 4,
  },
  {
    id: "behind_the_music",
    label: "Behind the Music",
    shortLabel: "Studio",
    description: "Songwriting process, studio sessions, voice notes, and creative breakthroughs.",
    audienceValue: "Gives fans insider access to how your songs take shape.",
    exampleAngles: ["Studio diary", "Beat breakdown", "Writing room reflection"],
    order: 5,
  },
  {
    id: "music_education",
    label: "Music Education & Craft",
    shortLabel: "Craft",
    description: "Share vocal tips, production thoughts, influences, and craft observations.",
    audienceValue: "Establishes artistic authority and attracts fellow creatives.",
    exampleAngles: ["Arrangement note", "Influence breakdown", "Live prep insight"],
    order: 6,
  },
  {
    id: "throwbacks_memories",
    label: "Throwbacks & Milestones",
    shortLabel: "Throwbacks",
    description: "Revisit past sessions, first shows, fan memories, and turning points.",
    audienceValue: "Celebrates your journey and reinforces artistic growth.",
    exampleAngles: ["First studio memory", "Stage flashback", "Anniversary note"],
    order: 7,
  },
  {
    id: "community_culture",
    label: "Community & Culture",
    shortLabel: "Culture",
    description: "Spotlight collaborators, local scenes, cultural moments, and peers.",
    audienceValue: "Connects your name to the wider music community you belong to.",
    exampleAngles: ["Collaborator shoutout", "Scene spotlight", "Cultural commentary"],
    order: 8,
  },
  {
    id: "performance_career",
    label: "Performance & Career Moments",
    shortLabel: "Career",
    description: "Live gigs, rehearsals, appearances, press features, and bookings.",
    audienceValue: "Keeps promoters, media, and fans informed on your active momentum.",
    exampleAngles: ["Gig announcement", "Soundcheck recap", "Booking inquiry card"],
    order: 9,
  },
] as const;

export type ContentStudioSixFamilyId =
  | "artist_identity"
  | "performance_talent"
  | "lifestyle_bts"
  | "fan_connection"
  | "visual_expression"
  | "career_milestones";

export interface ContentStudioSixFamilyMeta {
  id: ContentStudioSixFamilyId;
  label: string;
  shortLabel: string;
  description: string;
  mappedPillarIds: ContentStudioPillarId[];
  recommendedInitialCount: number;
  order: number;
}

/**
 * Six canonical permanent Content Studio families layered cleanly over the 9 V2 pillar IDs
 * so existing workspace content items, plans, and tests stay 100% backward-compatible.
 */
export const CONTENT_STUDIO_SIX_FAMILIES: readonly ContentStudioSixFamilyMeta[] = [
  {
    id: "artist_identity",
    label: "Artist Identity Content",
    shortLabel: "Identity",
    description: "Origin story, artistic point of view, values, and unmistakable visual presence.",
    mappedPillarIds: ["identity_story"],
    recommendedInitialCount: 3,
    order: 1,
  },
  {
    id: "performance_talent",
    label: "Performance & Talent",
    shortLabel: "Performance",
    description: "Live performances, rehearsals, vocal/instrumental showcases, and stage craft.",
    mappedPillarIds: ["performance_career"],
    recommendedInitialCount: 3,
    order: 2,
  },
  {
    id: "lifestyle_bts",
    label: "Lifestyle & Behind the Scenes",
    shortLabel: "BTS & Life",
    description: "Everyday taste, studio sessions, songwriting diaries, and honest creative process.",
    mappedPillarIds: ["artist_lifestyle", "behind_the_music"],
    recommendedInitialCount: 3,
    order: 3,
  },
  {
    id: "fan_connection",
    label: "Fan Connection",
    shortLabel: "Fans",
    description: "Conversations, polls, appreciation notes, and community spotlights.",
    mappedPillarIds: ["fan_engagement", "community_culture"],
    recommendedInitialCount: 2,
    order: 4,
  },
  {
    id: "visual_expression",
    label: "Visual & Creative Expression",
    shortLabel: "Visuals",
    description: "Catalog revisits, lyric spotlights, mood frames, and craft perspectives.",
    mappedPillarIds: ["catalog_discovery", "music_education"],
    recommendedInitialCount: 2,
    order: 5,
  },
  {
    id: "career_milestones",
    label: "Career & Milestones",
    shortLabel: "Milestones",
    description: "Anniversaries, key appearances, turning points, and verified career progress.",
    mappedPillarIds: ["throwbacks_memories"],
    recommendedInitialCount: 2,
    order: 6,
  },
] as const;

export function mapPillarToContentFamily(pillarId: string): ContentStudioSixFamilyId {
  for (const family of CONTENT_STUDIO_SIX_FAMILIES) {
    if (family.mappedPillarIds.includes(pillarId as ContentStudioPillarId)) {
      return family.id;
    }
  }
  return "artist_identity";
}

export function buildArtistContentFoundationSummary(
  items: Array<{ pillarId?: string; status?: string; artistVisible?: boolean }>
) {
  const visible = items.filter((item) => item.artistVisible !== false && item.status !== "archived");
  const families = CONTENT_STUDIO_SIX_FAMILIES.map((family) => {
    const matched = visible.filter((item) => family.mappedPillarIds.includes(String(item.pillarId || "") as ContentStudioPillarId));
    return {
      id: family.id,
      label: family.label,
      shortLabel: family.shortLabel,
      description: family.description,
      mappedPillarIds: family.mappedPillarIds,
      recommendedInitialCount: family.recommendedInitialCount,
      totalCount: matched.length,
      approvedCount: matched.filter((i) => i.status === "approved" || i.status === "ready_to_publish" || i.status === "published").length,
      awaitingReviewCount: matched.filter((i) => i.status === "awaiting_artist_review").length,
      inProductionCount: matched.filter((i) => i.status === "in_production" || i.status === "revision_requested").length,
    };
  });
  const totalPrepared = visible.length;
  const approvedTotal = visible.filter((i) => i.status === "approved" || i.status === "ready_to_publish" || i.status === "published").length;
  const readyToPostTotal = visible.filter((i) => i.status === "ready_to_publish").length;
  return {
    targetTotal: 15,
    totalPrepared,
    approvedTotal,
    readyToPostTotal,
    remainingToTarget: Math.max(0, 15 - totalPrepared),
    autoPublishSupported: false,
    releaseCouplingAllowed: false,
    families,
  };
}

export const CONTENT_STUDIO_VISUAL_FAMILIES: readonly ContentStudioVisualFamilyMeta[] = [
  {
    id: "editorial_luxury",
    label: "Editorial Luxury",
    description: "Refined negative space, high-contrast serif and grotesque typography, magazine restraint.",
    bestFor: "Manifestos, pull-quotes, artist statements, press moments.",
  },
  {
    id: "cinematic_portrait",
    label: "Cinematic Portrait",
    description: "Moody lighting, subtle vignette depth, frame-focused artist presence.",
    bestFor: "Identity posts, storytelling, acoustic or soulful catalog spotlights.",
  },
  {
    id: "brutalist_typography",
    label: "Brutalist Typography",
    description: "Bold oversized letterforms, structured grid tension, stark contrast.",
    bestFor: "Show announcements, bold quotes, high-energy engagement prompts.",
  },
  {
    id: "creative_collage",
    label: "Creative Collage",
    description: "Layered tactile framing, archival scraps, notebook and studio texture energy.",
    bestFor: "Behind the music, throwbacks, session diaries, creative process.",
  },
  {
    id: "minimalist_music",
    label: "Minimalist Music",
    description: "Clean listening-card geometry, subtle hairline rules, calm audio-first hierarchy.",
    bestFor: "Catalog discovery, lyric notes, playlist and listening prompts.",
  },
  {
    id: "african_music_culture",
    label: "African Music Culture",
    description: "Warm rhythmic palette discipline, contemporary Lagos/diaspora editorial direction.",
    bestFor: "Community spotlights, culture commentary, vibrant live and night-life moments.",
  },
  {
    id: "contemporary_experimental",
    label: "Contemporary Experimental",
    description: "Asymmetric modular geometry, dynamic focal rings, kinetic studio poster architecture.",
    bestFor: "Genre-bending singles, visual essays, alt-R&B / alté storytelling, creative statements.",
  },
  {
    id: "typography_led_promo",
    label: "Typography-Led Promo",
    description: "Architectural columnar type grid, high-clarity hierarchy, no portrait required.",
    bestFor: "Announcements, lyrics, fan prompts, schedule drops, and crisp quote cards.",
  },
] as const;

/**
 * Supported target platforms for Artist Content Studio 2.0 planning and packaging.
 * Honest capability flags: no automated publishing or live external social analytics are wired.
 */
export const CONTENT_STUDIO_PLATFORMS: readonly ContentStudioPlatformMeta[] = [
  {
    id: "instagram",
    label: "Instagram",
    recommendedRatios: ["4:5", "1:1", "9:16"],
    autoPublishSupported: false,
    liveAnalyticsSupported: false,
  },
  {
    id: "facebook_page",
    label: "Facebook Page",
    recommendedRatios: ["1:1", "4:5"],
    autoPublishSupported: false,
    liveAnalyticsSupported: false,
  },
  {
    id: "facebook_profile",
    label: "Facebook Profile",
    recommendedRatios: ["1:1", "4:5"],
    autoPublishSupported: false,
    liveAnalyticsSupported: false,
  },
  {
    id: "whatsapp_status",
    label: "WhatsApp Status",
    recommendedRatios: ["9:16"],
    autoPublishSupported: false,
    liveAnalyticsSupported: false,
  },
  {
    id: "tiktok",
    label: "TikTok",
    recommendedRatios: ["9:16"],
    autoPublishSupported: false,
    liveAnalyticsSupported: false,
  },
  {
    id: "x_twitter",
    label: "X (Twitter)",
    recommendedRatios: ["1:1", "4:5"],
    autoPublishSupported: false,
    liveAnalyticsSupported: false,
  },
  {
    id: "youtube_community",
    label: "YouTube Community",
    recommendedRatios: ["1:1"],
    autoPublishSupported: false,
    liveAnalyticsSupported: false,
  },
  {
    id: "other",
    label: "Other Channel",
    recommendedRatios: ["1:1", "4:5", "9:16"],
    autoPublishSupported: false,
    liveAnalyticsSupported: false,
  },
] as const;

export const CONTENT_STUDIO_ITEM_STATUSES: readonly {
  id: ContentStudioItemStatus;
  label: string;
  artistLabel: string;
  terminal?: boolean;
}[] = [
  { id: "idea", label: "Idea", artistLabel: "Idea" },
  { id: "in_production", label: "In Production", artistLabel: "In Production" },
  { id: "awaiting_artist_review", label: "Awaiting Artist Review", artistLabel: "Ready for Your Review" },
  { id: "revision_requested", label: "Revision Requested", artistLabel: "Changes Requested" },
  { id: "approved", label: "Approved", artistLabel: "Approved" },
  { id: "ready_to_publish", label: "Ready to Publish", artistLabel: "Ready to Post" },
  { id: "published", label: "Published", artistLabel: "Posted" },
  { id: "archived", label: "Archived", artistLabel: "Archived", terminal: true },
] as const;

export const CONTENT_STUDIO_GOALS: readonly { id: ContentStudioGoal; label: string }[] = [
  { id: "stay_visible", label: "Stay consistently visible" },
  { id: "introduce_myself", label: "Introduce who I am" },
  { id: "grow_engagement", label: "Start fan conversations" },
  { id: "spotlight_catalog", label: "Spotlight existing music" },
  { id: "share_story", label: "Share a personal or studio story" },
  { id: "promote_show_or_appearance", label: "Promote a gig or appearance" },
  { id: "build_community", label: "Celebrate community or collaborators" },
  { id: "other", label: "Other creative goal" },
] as const;

export interface ContentStudioSubmissionTypeMeta {
  id: ContentStudioSubmissionType;
  label: string;
  shortLabel: string;
  description: string;
  examples: string[];
  defaultPillarId: ContentStudioPillarId;
  defaultGoal: ContentStudioGoal;
  defaultAspectRatios: ArtistContentStudioAspectRatio[];
}

export const CONTENT_STUDIO_SUBMISSION_TYPES: readonly ContentStudioSubmissionTypeMeta[] = [
  {
    id: "promotional_design",
    label: "Promotional Design",
    shortLabel: "Promo Design",
    description: "Announcements, event flyers, performance promos, or streaming reminders.",
    examples: ["Live gig announcement flyer", "Booking open graphic", "Streaming spotlight card"],
    defaultPillarId: "performance_career",
    defaultGoal: "promote_show_or_appearance",
    defaultAspectRatios: ["4:5", "9:16"],
  },
  {
    id: "artist_story_quote",
    label: "Artist Story or Quote",
    shortLabel: "Story / Quote",
    description: "Personal reflections, origin stories, lyric quotes, or manifesto cards.",
    examples: ["Why I make music quote", "Origin story carousel", "Late-night studio reflection"],
    defaultPillarId: "identity_story",
    defaultGoal: "introduce_myself",
    defaultAspectRatios: ["4:5", "1:1"],
  },
  {
    id: "music_song_visual",
    label: "Music or Song Visual",
    shortLabel: "Song Visual",
    description: "Visuals celebrating an existing song, lyric moment, or mood pairing.",
    examples: ["Lyric spotlight graphic", "Song moodboard card", "Throwback catalog feature"],
    defaultPillarId: "catalog_discovery",
    defaultGoal: "spotlight_catalog",
    defaultAspectRatios: ["1:1", "4:5"],
  },
  {
    id: "social_media_content",
    label: "Social Media Content",
    shortLabel: "Social Post",
    description: "Everyday posts, carousels, fan questions, or status updates to stay active.",
    examples: ["Fan conversation prompt", "Weekend check-in status", "This week in my world"],
    defaultPillarId: "fan_engagement",
    defaultGoal: "grow_engagement",
    defaultAspectRatios: ["4:5", "9:16"],
  },
  {
    id: "motion_concept",
    label: "Animated or Motion Concept",
    shortLabel: "Motion Concept",
    description: "Short vertical video concepts, storyboards, or animated visual direction.",
    examples: ["Reel storyboard concept", "Animated quote direction", "Visualizer mood sequence"],
    defaultPillarId: "behind_the_music",
    defaultGoal: "stay_visible",
    defaultAspectRatios: ["9:16"],
  },
  {
    id: "special_occasion",
    label: "Special Occasion",
    shortLabel: "Occasion",
    description: "Milestones, birthdays, holidays, cultural moments, or fan thank-you notes.",
    examples: ["Career milestone post", "Holiday greeting visual", "Fan thank-you graphic"],
    defaultPillarId: "throwbacks_memories",
    defaultGoal: "build_community",
    defaultAspectRatios: ["4:5", "1:1"],
  },
  {
    id: "something_else",
    label: "Something Else",
    shortLabel: "Custom Idea",
    description: "Any unique creative idea you want our Creative Department to help shape.",
    examples: ["Collaborator shoutout", "Listening party invite", "Creative mood graphic"],
    defaultPillarId: "identity_story",
    defaultGoal: "other",
    defaultAspectRatios: ["4:5"],
  },
] as const;

export const VALID_SUBMISSION_TYPES = new Set<ContentStudioSubmissionType>(
  CONTENT_STUDIO_SUBMISSION_TYPES.map((t) => t.id)
);

export const REQUEST_STATUS_ARTIST_LABELS: Record<ContentStudioRequestStatus, string> = {
  submitted: "Received",
  in_review: "Under Review",
  awaiting_information: "Awaiting Information",
  in_production: "In Production",
  quality_review: "Quality Review",
  awaiting_artist_approval: "Awaiting Artist Approval",
  revision_requested: "Revision Requested",
  approved: "Approved",
  completed: "Delivered",
  cancelled: "Cancelled",
  archived: "Archived",
};

export const VALID_REQUEST_STATUSES = new Set<ContentStudioRequestStatus>(
  Object.keys(REQUEST_STATUS_ARTIST_LABELS) as ContentStudioRequestStatus[]
);

export function formatRequestStatusForArtist(
  status: ContentStudioRequestStatus | string
): string {
  return REQUEST_STATUS_ARTIST_LABELS[status as ContentStudioRequestStatus] || "Received";
}

export function getSubmissionTypeLabel(
  submissionType?: ContentStudioSubmissionType
): string | undefined {
  if (!submissionType) return undefined;
  return CONTENT_STUDIO_SUBMISSION_TYPES.find((t) => t.id === submissionType)?.label;
}

export const ALLOWED_CONTENT_ITEM_TRANSITIONS: Record<
  ContentStudioItemStatus,
  readonly ContentStudioItemStatus[]
> = {
  idea: ["in_production", "awaiting_artist_review", "archived"],
  in_production: ["awaiting_artist_review", "idea", "archived"],
  awaiting_artist_review: ["revision_requested", "approved", "in_production", "archived"],
  revision_requested: ["in_production", "awaiting_artist_review", "archived"],
  approved: ["ready_to_publish", "revision_requested", "archived"],
  ready_to_publish: ["published", "approved", "archived"],
  published: ["archived"],
  archived: ["idea"],
};

export const VALID_PILLAR_IDS = new Set<ContentStudioPillarId>(CONTENT_STUDIO_PILLARS.map((p) => p.id));
export const VALID_VISUAL_FAMILIES = new Set<ContentStudioVisualFamily>(CONTENT_STUDIO_VISUAL_FAMILIES.map((f) => f.id));
export const VALID_PLATFORMS = new Set<ContentStudioPlatform>(CONTENT_STUDIO_PLATFORMS.map((p) => p.id));
export const VALID_GOALS = new Set<ContentStudioGoal>(CONTENT_STUDIO_GOALS.map((g) => g.id));
export const VALID_CONTENT_RATIOS = new Set<ArtistContentStudioAspectRatio>(["1:1", "4:5", "9:16"]);
export const VALID_ITEM_STATUSES = new Set<ContentStudioItemStatus>(CONTENT_STUDIO_ITEM_STATUSES.map((s) => s.id));

export function canTransitionContentItemStatus(
  from: ContentStudioItemStatus,
  to: ContentStudioItemStatus
): boolean {
  if (from === to) return true;
  const allowed = ALLOWED_CONTENT_ITEM_TRANSITIONS[from];
  return Array.isArray(allowed) && allowed.includes(to);
}

/**
 * Honesty invariant: downloading a graphic NEVER automatically marks a content item as published.
 * Publishing requires an explicit artist confirmation or a verified platform integration.
 */
export function doesDownloadMarkContentPublished(): false {
  return false;
}

const FORBIDDEN_RELEASE_KEYS = new Set<string>([
  "releaseId",
  "release_id",
  "campaignId",
  "campaign_id",
  "releaseAssetKey",
  "release_asset_key",
]);

/**
 * Strict domain separation guard ensuring Artist Content Studio 2.0 never links
 * to or mutates Release Campaign Kit records (checks top-level and nested payloads).
 */
export function detectReleaseLinkageInPayload(
  body: unknown,
  maxDepth = 8
): string | null {
  const seen = new WeakSet<object>();

  const scan = (node: unknown, depth: number): string | null => {
    if (!node || typeof node !== "object" || depth > maxDepth) return null;
    if (seen.has(node as object)) return null;
    seen.add(node as object);

    if (Array.isArray(node)) {
      for (const item of node) {
        const hit = scan(item, depth + 1);
        if (hit) return hit;
      }
      return null;
    }

    const record = node as Record<string, unknown>;
    for (const key of Object.keys(record)) {
      const val = record[key];
      if (
        FORBIDDEN_RELEASE_KEYS.has(key) &&
        val !== undefined &&
        val !== null &&
        String(val).trim() !== ""
      ) {
        return key;
      }
      if (val && typeof val === "object") {
        const hit = scan(val, depth + 1);
        if (hit) return hit;
      }
    }
    return null;
  };

  return scan(body, 0);
}

export function serializeContentRequestForArtist(
  record: ArtistContentRequestRecord
): ArtistContentRequestPublicDTO {
  const {
    internalAdminNotes: _notes,
    internalProductionRationale: _rationale,
    productionMethod: _method,
    assignedAdminUserId: _assigned,
    briefGenerationSource: _src,
    briefModelUsed: _model,
    productionJobs: _jobs,
    referenceAttachments,
    ...publicFields
  } = record;
  const safeAttachments = Array.isArray(referenceAttachments)
    ? referenceAttachments.map(({ storageKey: _sk, ...rest }) => ({
        ...rest,
        previewUrl: `/api/workspaces/${encodeURIComponent(record.workspaceId)}/content-studio/v2/requests/${encodeURIComponent(record.id)}/attachments/${encodeURIComponent(rest.id)}/file`,
      }))
    : undefined;
  return {
    ...publicFields,
    submissionTypeLabel:
      publicFields.submissionTypeLabel || getSubmissionTypeLabel(publicFields.submissionType),
    artistStatusLabel: formatRequestStatusForArtist(publicFields.status),
    ...(safeAttachments ? { referenceAttachments: safeAttachments } : {}),
  };
}

export function serializeContentPlanForArtist(
  record: ArtistContentPlanRecord
): ArtistContentPlanPublicDTO {
  const {
    internalAdminNotes: _notes,
    generationSource: _genSource,
    ...publicFields
  } = record;
  return publicFields;
}

export function serializeContentItemForArtist(
  record: ArtistContentItemRecord
): ArtistContentItemPublicDTO {
  const {
    productionMethod: _method,
    internalAdminNotes: _notes,
    internalProductionRationale: _rationale,
    estimatedCostUsd: _cost,
    assignedAdminUserId: _assigned,
    generationSource: _genSource,
    productionJobs: _jobs,
    creativeBrainPlan: _plan,
    creativeBrainPlanId: _planId,
    lastQcReport,
    workDeskRequestId: _workDeskReqId,
    sourceMemorySignalIds: _memIds,
    ...publicFields
  } = record;
  return {
    ...publicFields,
    ...(lastQcReport ? { qcPassed: Boolean(lastQcReport.passed) } : {}),
  };
}

export function serializeContentAssetForArtist(
  record: ArtistContentAssetRecord
): ArtistContentAssetPublicDTO {
  const {
    internalAdminNotes: _notes,
    providerId: _provider,
    modelUsed: _model,
    storageKey: _storageKey,
    objectKey: _objectKey,
    storageDriver: _driver,
    qcReport: _qcReport,
    compositionPlanId: _compId,
    ...publicFields
  } = record;
  return {
    ...publicFields,
    fileUrl: `/api/workspaces/${encodeURIComponent(record.workspaceId)}/content-studio/v2/assets/${encodeURIComponent(record.id)}/file`,
  };
}

export interface ContentStudioFoundationReadiness {
  phase: "phase_4_library_publishing";
  legacyCollectionsCount: number;
  legacyTemplatesCount: number;
  renderingEngine: {
    driver: "sharp_resvg";
    backendAspectRatios: ArtistContentStudioAspectRatio[];
    uiAspectRatiosUnlocked: ArtistContentStudioAspectRatio[];
  };
  aiCapabilities: {
    provider: "google_gemini";
    configured: boolean;
    textModel: string;
    reasoningModel: string;
    imageModel: string;
    captionGenerationLive: boolean;
    weeklyPlanGenerationLive: boolean;
    imageGenerationLive: boolean;
  };
  storage: {
    privateArtworkDriver: string;
    durableObjectStorage: boolean;
  };
  publishing: {
    downloadMarksPublished: false;
    autoPublishSupported: false;
    liveExternalAnalyticsSupported: false;
  };
  designMasterFoundation: {
    version: string;
    totalMasters: number;
    activeMasters: number;
    familyCount: number;
    families: Array<{ id: string; name: string }>;
  };
}

/**
 * Honest capability summary reflecting the real state of the current environment.
 * Never fabricates live AI, auto-publishing, or external analytics capabilities.
 */
export function getContentStudioFoundationReadiness(): ContentStudioFoundationReadiness {
  const gemini = getGeminiProviderSummary();
  const storage = getPrivateArtworkStorageSummary();
  const registry = getDesignMasterRegistrySummary();
  return {
    phase: "phase_4_library_publishing",
    legacyCollectionsCount: ARTIST_CONTENT_STUDIO_COLLECTIONS.length,
    legacyTemplatesCount: ARTIST_CONTENT_STUDIO_TEMPLATES.length,
    renderingEngine: {
      driver: "sharp_resvg",
      backendAspectRatios: ["1:1", "4:5", "9:16"],
      uiAspectRatiosUnlocked: ["1:1", "4:5", "9:16"],
    },
    aiCapabilities: {
      provider: "google_gemini",
      configured: gemini.configured,
      textModel: gemini.activeTextModel,
      reasoningModel: gemini.activeReasoningModel,
      imageModel: gemini.activeImageModel,
      captionGenerationLive: gemini.configured,
      weeklyPlanGenerationLive: false,
      imageGenerationLive: gemini.configured,
    },
    storage: {
      privateArtworkDriver: storage.provider,
      durableObjectStorage: Boolean(storage.objectStorageConfigured),
    },
    publishing: {
      downloadMarksPublished: false,
      autoPublishSupported: false,
      liveExternalAnalyticsSupported: false,
    },
    designMasterFoundation: {
      version: registry.foundationVersion,
      totalMasters: registry.totalMasters,
      activeMasters: registry.countsByStatus.active,
      familyCount: registry.families.length,
      families: registry.families.map((f) => ({ id: f.id, name: f.name })),
    },
  };
}
