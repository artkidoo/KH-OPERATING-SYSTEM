import { db } from "../db";
import {
  CONTENT_STUDIO_GOALS,
  CONTENT_STUDIO_PILLARS,
  CONTENT_STUDIO_PLATFORMS,
  CONTENT_STUDIO_VISUAL_FAMILIES,
  serializeContentAssetForArtist,
  serializeContentItemForArtist,
  serializeContentRequestForArtist,
} from "./artistContentStudioV2";
import type {
  ArtistContentAssetRecord,
  ArtistContentItemRecord,
  ArtistContentStudioAspectRatio,
  ContentStudioEnrichedContentItemDTO,
  ContentStudioGoal,
  ContentStudioPillarId,
  ContentStudioPlatform,
  ContentStudioPlatformPackage,
  ContentStudioSocialConnectorReadiness,
  ContentStudioWorkflowInsights,
  PresenceLifecycleStage,
} from "../../src/types";

export function projectPresenceLifecycleStage(item: ArtistContentItemRecord): PresenceLifecycleStage {
  if (item.status === "archived") {
    return item.artistDecision === "rejected" ? "rejected" : "archived";
  }
  if (item.status === "published") return "published";
  if (item.status === "ready_to_publish") return "ready_for_publishing";
  if (item.status === "approved") return "approved";
  if (item.status === "revision_requested") return "revision_requested";
  if (item.status === "awaiting_artist_review") return "awaiting_artist_approval";
  if (item.status === "in_production") {
    if (item.presenceQualityGate && !item.presenceQualityGate.passed) {
      return "quality_review";
    }
    return "in_production";
  }
  return item.requestId ? "brief_prepared" : "planned";
}

interface PlatformSpec {
  platform: ContentStudioPlatform;
  label: string;
  formatCategory: "feed" | "story_status" | "short_video" | "community" | "microblog";
  preferredRatios: ArtistContentStudioAspectRatio[];
  maxCaptionChars: number;
  hashtagLimit: number;
  formatGuidance: string;
  providerId: string;
  requiredScopes: string[];
  supportsTokenRefresh: boolean;
  manualPublishingSteps: string[];
}

export const CONTENT_STUDIO_PLATFORM_SPECS: Record<ContentStudioPlatform, PlatformSpec> = {
  instagram: {
    platform: "instagram",
    label: "Instagram",
    formatCategory: "feed",
    preferredRatios: ["4:5", "1:1", "9:16"],
    maxCaptionChars: 2200,
    hashtagLimit: 5,
    formatGuidance:
      "Portrait feed (4:5, 1080×1350) maximizes feed visibility; 1:1 fits clean carousel grids; 9:16 fits Stories.",
    providerId: "meta_instagram_graph",
    requiredScopes: ["instagram_basic", "instagram_content_publish", "pages_show_list"],
    supportsTokenRefresh: true,
    manualPublishingSteps: [
      "Download the matching 4:5 portrait (or 1:1 / 9:16) image below to your phone or desktop.",
      "Copy the Instagram-ready caption tailored with your CTA and focused hashtags.",
      "Open Instagram, upload the downloaded graphic, paste the caption, and share your post.",
      "Return here and click Mark as Posted with the date so your KeedoHub history stays accurate.",
    ],
  },
  facebook_page: {
    platform: "facebook_page",
    label: "Facebook Page",
    formatCategory: "feed",
    preferredRatios: ["4:5", "1:1", "9:16"],
    maxCaptionChars: 1500,
    hashtagLimit: 3,
    formatGuidance:
      "Portrait (4:5) or Square (1:1) feed post framed around an artist discussion prompt and shareable link.",
    providerId: "meta_facebook_pages",
    requiredScopes: ["pages_manage_posts", "pages_read_engagement", "pages_show_list"],
    supportsTokenRefresh: true,
    manualPublishingSteps: [
      "Download your verified 4:5 or 1:1 graphic below.",
      "Copy the Facebook Page caption (conversational framing with light hashtags).",
      "Open your Artist Facebook Page, create a photo post, paste the caption, and publish.",
      "Confirm the post in KeedoHub using Mark as Posted.",
    ],
  },
  facebook_profile: {
    platform: "facebook_profile",
    label: "Facebook Profile",
    formatCategory: "feed",
    preferredRatios: ["1:1", "4:5", "9:16"],
    maxCaptionChars: 900,
    hashtagLimit: 1,
    formatGuidance:
      "First-person personal tone for friends and close supporters; Square (1:1) or Portrait (4:5) graphic works best.",
    providerId: "meta_facebook_profile_manual",
    requiredScopes: [],
    supportsTokenRefresh: false,
    manualPublishingSteps: [
      "Download the 1:1 square or 4:5 graphic below.",
      "Copy the personal profile caption (written casually without heavy marketing tags).",
      "Post from your personal Facebook timeline and invite listeners into the comments.",
      "Click Mark as Posted in KeedoHub once it is live.",
    ],
  },
  whatsapp_status: {
    platform: "whatsapp_status",
    label: "WhatsApp Status",
    formatCategory: "story_status",
    preferredRatios: ["9:16", "4:5", "1:1"],
    maxCaptionChars: 220,
    hashtagLimit: 0,
    formatGuidance:
      "Vertical full-screen 9:16 story/status graphic with a crisp single-sentence caption and zero hashtags.",
    providerId: "whatsapp_manual_share",
    requiredScopes: [],
    supportsTokenRefresh: false,
    manualPublishingSteps: [
      "Download the 9:16 vertical graphic (or 4:5 fallback if 9:16 is not rendered yet).",
      "Copy the short WhatsApp Status line (trimmed under 220 chars, no hashtags).",
      "Open WhatsApp > Updates > My Status, choose the graphic, paste the line, and send.",
      "Return to KeedoHub and record the WhatsApp Status post under Mark as Posted.",
    ],
  },
  tiktok: {
    platform: "tiktok",
    label: "TikTok",
    formatCategory: "short_video",
    preferredRatios: ["9:16", "4:5", "1:1"],
    maxCaptionChars: 400,
    hashtagLimit: 4,
    formatGuidance:
      "Vertical 9:16 visual card for TikTok photo carousel / slide mode, paired with an immediate first-line hook.",
    providerId: "tiktok_content_posting",
    requiredScopes: ["user.info.basic", "video.publish", "video.upload"],
    supportsTokenRefresh: true,
    manualPublishingSteps: [
      "Download the 9:16 vertical image (ideal for TikTok Photo Mode).",
      "Copy the punchy hook-first TikTok caption and niche discovery tags.",
      "Upload to TikTok, pair with an original track snippet or studio sound, and publish.",
      "Return here and mark the post as published to log consistency.",
    ],
  },
  x_twitter: {
    platform: "x_twitter",
    label: "X (Twitter)",
    formatCategory: "microblog",
    preferredRatios: ["1:1", "4:5", "9:16"],
    maxCaptionChars: 280,
    hashtagLimit: 2,
    formatGuidance:
      "Concise micro-post capped strictly within 280 characters with Square (1:1) or Portrait (4:5) image.",
    providerId: "x_api_v2",
    requiredScopes: ["tweet.read", "tweet.write", "users.read", "offline.access"],
    supportsTokenRefresh: true,
    manualPublishingSteps: [
      "Download the 1:1 or 4:5 image below.",
      "Copy the 280-character-safe X caption.",
      "Attach the image on X, paste the text, and post to your timeline.",
      "Come back to KeedoHub and record it with Mark as Posted.",
    ],
  },
  youtube_community: {
    platform: "youtube_community",
    label: "YouTube Community",
    formatCategory: "community",
    preferredRatios: ["1:1", "4:5", "9:16"],
    maxCaptionChars: 1000,
    hashtagLimit: 2,
    formatGuidance:
      "Square 1:1 image crops cleanly in the YouTube Community tab, encouraging subscriber discussion.",
    providerId: "youtube_data_api",
    requiredScopes: ["https://www.googleapis.com/auth/youtube"],
    supportsTokenRefresh: true,
    manualPublishingSteps: [
      "Download the 1:1 square artwork below for clean Community tab framing.",
      "Copy the subscriber-focused question caption.",
      "Open YouTube Studio > Community / Create Post, attach the image, and publish.",
      "Log the post here in KeedoHub to update your weekly consistency record.",
    ],
  },
  other: {
    platform: "other",
    label: "Other Channel",
    formatCategory: "feed",
    preferredRatios: ["4:5", "1:1", "9:16"],
    maxCaptionChars: 1200,
    hashtagLimit: 4,
    formatGuidance: "Adaptable social visual card suited for Threads, Bandcamp Community, newsletters, or Telegram channels.",
    providerId: "manual_external_channel",
    requiredScopes: [],
    supportsTokenRefresh: false,
    manualPublishingSteps: [
      "Download the aspect ratio that best fits your chosen channel.",
      "Copy the clean caption and CTA below.",
      "Publish manually in your external channel or newsletter.",
      "Record the date and platform here in KeedoHub via Mark as Posted.",
    ],
  },
};

function cleanOneLine(val: unknown, max: number): string {
  return String(val ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

function cleanBody(val: unknown, max: number): string {
  return String(val ?? "")
    .replace(/\r\n/g, "\n")
    .trim()
    .slice(0, max);
}

function trimToMaxChars(text: string, maxChars: number): string {
  if (text.length <= maxChars) return text;
  const sliced = text.slice(0, Math.max(20, maxChars - 1));
  const lastBreak = Math.max(sliced.lastIndexOf("\n"), sliced.lastIndexOf(" "));
  const clean = lastBreak > maxChars * 0.6 ? sliced.slice(0, lastBreak) : sliced;
  return `${clean.trimEnd()}…`;
}

function firstSentence(text: string, max = 140): string {
  const clean = cleanOneLine(text, 400);
  if (!clean) return "";
  const match = clean.match(/^(.+?[.!?])(?:\s|$)/);
  const picked = match ? match[1] : clean;
  return cleanOneLine(picked, max);
}

function normalizeHashtags(tags: string[] | undefined, limit: number): string[] {
  if (!Array.isArray(tags) || limit <= 0) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of tags) {
    const t = String(raw || "").trim();
    if (!t) continue;
    const normalized = t.startsWith("#") ? t.replace(/\s+/g, "") : `#${t.replace(/[^a-zA-Z0-9_]/g, "")}`;
    if (normalized.length < 2) continue;
    const key = normalized.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(normalized);
    if (out.length >= limit) break;
  }
  return out;
}

function buildPlatformText(params: {
  platform: ContentStudioPlatform;
  spec: PlatformSpec;
  item: ArtistContentItemRecord;
  artistName: string;
}): {
  preparedCaption: string;
  preparedCta: string;
  preparedHashtags: string[];
  fullPostText: string;
  adaptationSummary: string;
} {
  const { platform, spec, item, artistName } = params;
  const baseCaption = cleanBody(item.captionDraft || item.conceptSummary || item.title, 1500);
  const alts = Array.isArray(item.captionAlternatives)
    ? item.captionAlternatives.map((x) => cleanBody(x, 600)).filter(Boolean)
    : [];
  const alt1 = alts[0] || "";
  const alt2 = alts[1] || "";
  const baseCta = cleanOneLine(item.ctaText || "Let me know what this brings to mind below.", 110);
  const headline = cleanOneLine(item.title, 90);
  const leadSentence = firstSentence(alt1 || baseCaption, 140) || headline;

  const preparedHashtags = normalizeHashtags(item.hashtags, spec.hashtagLimit);
  const tagLine = preparedHashtags.length > 0 ? preparedHashtags.join(" ") : "";

  let preparedCaption = baseCaption;
  let preparedCta = baseCta;
  let adaptationSummary = "";

  if (platform === "instagram") {
    preparedCaption = baseCaption;
    preparedCta = baseCta;
    adaptationSummary = "Full editorial storytelling body paired with save/reply CTA and focused hashtags (max 5).";
  } else if (platform === "facebook_page") {
    const opener = headline && !baseCaption.toLowerCase().startsWith(headline.toLowerCase()) ? `${headline}\n\n` : "";
    preparedCaption = cleanBody(`${opener}${baseCaption}`, 1100);
    preparedCta = cleanOneLine(
      item.ctaText
        ? `${item.ctaText} — share this with someone in your circle who listens closely.`
        : "Drop a comment below and tell us where you're listening from today.",
      150
    );
    adaptationSummary = "Page-ready headline lead + community conversation prompt with lighter tag density (max 3).";
  } else if (platform === "facebook_profile") {
    const personalBody = alt1 && alt1.length >= 24 ? alt1 : firstSentence(baseCaption, 220) || baseCaption;
    preparedCaption = cleanBody(`${personalBody}\n\nAppreciate everyone still rocking with the music — ${artistName}.`, 650);
    preparedCta = "Reply directly here with your honest take.";
    adaptationSummary = "First-person personal wall voice tuned for direct conversations, stripped of promo clutter.";
  } else if (platform === "whatsapp_status") {
    const punch = firstSentence(alt1 || baseCaption, 145) || headline;
    preparedCaption = trimToMaxChars(punch, 155);
    preparedCta = cleanOneLine("Reply on Status if you want the track note or link.", 60);
    adaptationSummary = "Compact vertical Status overlay (<= 220 chars, zero non-clickable hashtags) with direct DM prompt.";
  } else if (platform === "tiktok") {
    const hook = headline.length <= 75 ? headline : leadSentence;
    const shortNote = firstSentence(alt2 || baseCaption, 160);
    preparedCaption = cleanBody(hook && shortNote && hook !== shortNote ? `${hook} — ${shortNote}` : hook || baseCaption, 280);
    preparedCta = cleanOneLine(item.ctaText || "Comment your favourite verse below.", 80);
    adaptationSummary = "Hook-first Photo Mode caption paced for vertical scroll with discovery tags (max 4).";
  } else if (platform === "x_twitter") {
    const budgetForText = 280 - (tagLine ? tagLine.length + 2 : 0) - 24;
    const core = cleanOneLine(
      alt2 || (headline.length < 70 && leadSentence !== headline ? `${headline}: ${leadSentence}` : leadSentence),
      Math.max(90, budgetForText)
    );
    preparedCaption = trimToMaxChars(core, Math.max(90, 280 - (tagLine ? tagLine.length + 2 : 0)));
    preparedCta = "";
    adaptationSummary = "Hard-capped 280-character micro-post pairing crisp statement with at most 2 compact hashtags.";
  } else if (platform === "youtube_community") {
    preparedCaption = cleanBody(`${headline}\n\n${baseCaption}`, 760);
    preparedCta = cleanOneLine(
      item.ctaText ? `For subscribers: ${item.ctaText}` : "For subscribers checking in today — which song fits your week best?",
      140
    );
    adaptationSummary = "Subscriber check-in framing designed to drive comments on the YouTube Community tab.";
  } else {
    preparedCaption = cleanBody(`${headline}\n\n${baseCaption}`, 900);
    preparedCta = baseCta;
    adaptationSummary = "General social and newsletter-ready edition keeping Artist DNA voice intact.";
  }

  const rawParts = [preparedCaption, preparedCta, tagLine].filter((p) => p && p.trim().length > 0);
  const fullPostText = trimToMaxChars(rawParts.join("\n\n"), spec.maxCaptionChars);

  return {
    preparedCaption,
    preparedCta,
    preparedHashtags,
    fullPostText,
    adaptationSummary,
  };
}

export function getVerifiedVisibleAssetsForItem(
  assets: ArtistContentAssetRecord[]
): ArtistContentAssetRecord[] {
  return assets
    .filter((a) => a.artistVisible && Number(a.width || 0) > 0 && Number(a.height || 0) > 0)
    .sort((a, b) => (b.version || 1) - (a.version || 1));
}

export function buildPlatformPackagesForItem(
  item: ArtistContentItemRecord,
  verifiedVisibleAssets: ArtistContentAssetRecord[],
  artistName: string
): Partial<Record<ContentStudioPlatform, ContentStudioPlatformPackage>> {
  const availableRatios = Array.from(
    new Set(verifiedVisibleAssets.map((a) => a.aspectRatio))
  ) as ArtistContentStudioAspectRatio[];

  const orderedPlatforms: ContentStudioPlatform[] = Array.from(
    new Set<ContentStudioPlatform>([
      ...(item.targetPlatforms || []),
      "instagram",
      "facebook_page",
      "facebook_profile",
      "whatsapp_status",
      "tiktok",
      "x_twitter",
      "youtube_community",
      "other",
    ])
  );

  const result: Partial<Record<ContentStudioPlatform, ContentStudioPlatformPackage>> = {};

  for (const plat of orderedPlatforms) {
    const spec = CONTENT_STUDIO_PLATFORM_SPECS[plat] || CONTENT_STUDIO_PLATFORM_SPECS.other;
    let recommendedAsset: ArtistContentAssetRecord | null = null;
    for (const ratio of spec.preferredRatios) {
      const hit = verifiedVisibleAssets.find((a) => a.aspectRatio === ratio);
      if (hit) {
        recommendedAsset = hit;
        break;
      }
    }
    if (!recommendedAsset && verifiedVisibleAssets.length > 0) {
      recommendedAsset = verifiedVisibleAssets[0];
    }

    const topPreferred = spec.preferredRatios[0];
    const hasIdealFormat = Boolean(recommendedAsset && recommendedAsset.aspectRatio === topPreferred);

    let missingFormatNotice: string | null = null;
    if (verifiedVisibleAssets.length === 0) {
      missingFormatNotice =
        "No final artwork has been delivered for this item yet. Once artwork is delivered, verified aspect ratios will appear here.";
    } else if (!hasIdealFormat) {
      missingFormatNotice = `Preferred ${topPreferred} format has not been rendered yet. Currently available: ${availableRatios.join(", ")}.`;
    }

    const textBlock = buildPlatformText({
      platform: plat,
      spec,
      item,
      artistName,
    });

    result[plat] = {
      platform: plat,
      label: spec.label,
      formatCategory: spec.formatCategory,
      preferredRatios: spec.preferredRatios,
      availableRatios,
      hasIdealFormat,
      recommendedAssetId: recommendedAsset?.id || null,
      recommendedAspectRatio: recommendedAsset?.aspectRatio || null,
      missingFormatNotice,
      formatGuidance: spec.formatGuidance,
      preparedCaption: textBlock.preparedCaption,
      preparedCta: textBlock.preparedCta,
      preparedHashtags: textBlock.preparedHashtags,
      fullPostText: textBlock.fullPostText,
      characterCount: textBlock.fullPostText.length,
      maxCaptionChars: spec.maxCaptionChars,
      withinLimit: textBlock.fullPostText.length <= spec.maxCaptionChars,
      adaptationSummary: textBlock.adaptationSummary,
      manualPublishingSteps: spec.manualPublishingSteps,
    };
  }

  return result;
}

export function validateItemForPlatformPublish(params: {
  item: ArtistContentItemRecord;
  verifiedVisibleAssets: ArtistContentAssetRecord[];
  platform: ContentStudioPlatform;
  artistName: string;
}): {
  ready: boolean;
  warnings: string[];
  errors: string[];
  package: ContentStudioPlatformPackage;
} {
  const pkgMap = buildPlatformPackagesForItem(params.item, params.verifiedVisibleAssets, params.artistName);
  const pkg = pkgMap[params.platform] || buildPlatformPackagesForItem(params.item, params.verifiedVisibleAssets, params.artistName).other!;
  const warnings: string[] = [];
  const errors: string[] = [];

  if (
    params.item.status !== "approved" &&
    params.item.status !== "ready_to_publish" &&
    params.item.status !== "published"
  ) {
    errors.push(`Item must be approved or ready to post before publishing (currently '${params.item.status}').`);
  }
  if (params.verifiedVisibleAssets.length === 0) {
    errors.push("No delivered artwork asset is available to publish for this item.");
  }
  if (pkg.missingFormatNotice && errors.length === 0) {
    warnings.push(pkg.missingFormatNotice);
  }
  if (!pkg.withinLimit) {
    warnings.push(`Prepared caption exceeds ${pkg.label}'s ${pkg.maxCaptionChars}-character guidance.`);
  }

  return {
    ready: errors.length === 0,
    warnings,
    errors,
    package: pkg,
  };
}

export function enrichContentItemForArtist(
  item: ArtistContentItemRecord,
  workspaceId: string
): ContentStudioEnrichedContentItemDTO {
  const safeItem = serializeContentItemForArtist(item);
  const allAssets = db.getArtistContentAssets(workspaceId, item.id);
  const verifiedAssets = getVerifiedVisibleAssetsForItem(allAssets);
  const visibleAssets = allAssets
    .filter((a) => a.artistVisible)
    .sort((a, b) => (b.version || 1) - (a.version || 1));

  const dna = (db.getArtistDNA(workspaceId) || {}) as Record<string, any>;
  const ws = db.getWorkspaceById(workspaceId);
  const artistName = String(dna?.stageName || dna?.artistName || ws?.name || "Artist");

  const sourceReqRecord = item.requestId
    ? db.getArtistContentRequestById(workspaceId, item.requestId)
    : null;
  const sourceRequest = sourceReqRecord ? serializeContentRequestForArtist(sourceReqRecord) : null;
  const creativeBrief = sourceRequest?.structuredBrief || null;

  const objective: ContentStudioGoal =
    sourceRequest?.goal || creativeBrief?.objective || "stay_visible";
  const objectiveLabel =
    creativeBrief?.objectiveLabel ||
    CONTENT_STUDIO_GOALS.find((g) => g.id === objective)?.label ||
    "Stay consistently visible";
  const pillarMeta = CONTENT_STUDIO_PILLARS.find((p) => p.id === item.pillarId);
  const visualMeta = item.visualFamily
    ? CONTENT_STUDIO_VISUAL_FAMILIES.find((v) => v.id === item.visualFamily)
    : null;

  const availableRatios = Array.from(
    new Set(verifiedAssets.map((a) => a.aspectRatio))
  ) as ArtistContentStudioAspectRatio[];

  const platformPackages = buildPlatformPackagesForItem(item, verifiedAssets, artistName);

  return {
    ...safeItem,
    presenceStage: projectPresenceLifecycleStage(item),
    ...(item.presenceQualityGate ? { qcPassed: Boolean(item.presenceQualityGate.passed) } : {}),
    sourceRequest,
    creativeBrief,
    objective,
    objectiveLabel,
    pillarLabel: pillarMeta?.label || item.pillarId,
    visualFamilyLabel: visualMeta?.label || null,
    availableRatios,
    assets: visibleAssets.map(serializeContentAssetForArtist),
    revisions: db.getArtistContentRevisions(workspaceId, item.id),
    approvals: db.getArtistContentApprovals(workspaceId, item.id),
    publications: db.getArtistContentPublications(workspaceId, item.id),
    platformPackages,
  };
}

function getIsoMondayKey(dateInput: Date): string {
  const d = new Date(Date.UTC(dateInput.getUTCFullYear(), dateInput.getUTCMonth(), dateInput.getUTCDate()));
  const day = d.getUTCDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setUTCDate(d.getUTCDate() + diff);
  return d.toISOString().slice(0, 10);
}

export function computeContentStudioWorkflowInsights(
  workspaceId: string
): ContentStudioWorkflowInsights {
  const allItems = db.getArtistContentItems(workspaceId);
  const visibleItems = allItems.filter((i) => i.artistVisible);
  const inPipelineHiddenCount = allItems.filter((i) => !i.artistVisible && i.status !== "archived").length;
  const publications = db.getArtistContentPublications(workspaceId);

  const todayIso = new Date().toISOString().slice(0, 10);
  const nowMs = Date.now();
  const thirtyDaysAgoMs = nowMs - 30 * 24 * 60 * 60 * 1000;

  const ideasCount = visibleItems.filter((i) => i.status === "idea").length;
  const archivedCount = visibleItems.filter((i) => i.status === "archived").length;
  const outstandingApprovalsCount = visibleItems.filter(
    (i) => i.status === "awaiting_artist_review"
  ).length;
  const revisionRequestedCount = visibleItems.filter(
    (i) => i.status === "revision_requested"
  ).length;
  const unpublishedApprovedCount = visibleItems.filter(
    (i) => i.status === "approved" || i.status === "ready_to_publish"
  ).length;
  const publishedCount = visibleItems.filter((i) => i.status === "published").length;
  const approvedCount = unpublishedApprovedCount + publishedCount;

  const upcomingRaw = visibleItems
    .filter(
      (i) =>
        i.status !== "published" &&
        i.status !== "archived" &&
        Boolean(i.scheduledPublishDate && i.scheduledPublishDate >= todayIso)
    )
    .sort((a, b) => (a.scheduledPublishDate || "").localeCompare(b.scheduledPublishDate || ""));

  // Build 8-week Monday buckets ending in current week
  const currentMonday = new Date(getIsoMondayKey(new Date()) + "T00:00:00.000Z");
  const weekStarts: string[] = [];
  for (let offset = 7; offset >= 0; offset--) {
    const dt = new Date(currentMonday);
    dt.setUTCDate(dt.getUTCDate() - offset * 7);
    weekStarts.push(dt.toISOString().slice(0, 10));
  }
  const lastWeekKey = weekStarts[weekStarts.length - 2];
  const thisWeekKey = weekStarts[weekStarts.length - 1];

  const pubCountByWeek = new Map<string, number>();
  for (const ws of weekStarts) pubCountByWeek.set(ws, 0);

  let postsLast30Days = 0;
  for (const pub of publications) {
    const parsed = new Date(pub.publishedAt);
    if (Number.isNaN(parsed.getTime())) continue;
    if (parsed.getTime() >= thirtyDaysAgoMs) {
      postsLast30Days += 1;
    }
    const wk = getIsoMondayKey(parsed);
    if (pubCountByWeek.has(wk)) {
      pubCountByWeek.set(wk, (pubCountByWeek.get(wk) || 0) + 1);
    }
  }

  const schedCountByWeek = new Map<string, number>();
  for (const ws of weekStarts) schedCountByWeek.set(ws, 0);
  for (const item of visibleItems) {
    if (!item.scheduledPublishDate || item.status === "archived") continue;
    const parsed = new Date(item.scheduledPublishDate + "T00:00:00.000Z");
    if (Number.isNaN(parsed.getTime())) continue;
    const wk = getIsoMondayKey(parsed);
    if (schedCountByWeek.has(wk)) {
      schedCountByWeek.set(wk, (schedCountByWeek.get(wk) || 0) + 1);
    }
  }

  const recentWeeks = weekStarts.map((weekStart) => ({
    weekStart,
    publishedCount: pubCountByWeek.get(weekStart) || 0,
    scheduledCount: schedCountByWeek.get(weekStart) || 0,
  }));

  const last4Weeks = recentWeeks.slice(-4);
  const activeWeeksLast4 = last4Weeks.filter((w) => w.publishedCount > 0).length;

  let streakWeeks = 0;
  for (let i = recentWeeks.length - 1; i >= 0; i--) {
    if (recentWeeks[i].publishedCount > 0) {
      streakWeeks += 1;
    } else if (i < recentWeeks.length - 1) {
      // Allow current week to be empty if streak was active through last week, otherwise break
      break;
    }
  }

  // Pillar distribution across visible non-archived content (or all visible)
  const activeTotalForShare = Math.max(1, visibleItems.length);
  const pillarDistribution = CONTENT_STUDIO_PILLARS.map((p) => {
    const matching = visibleItems.filter((i) => i.pillarId === p.id);
    const pubMatching = matching.filter((i) => i.status === "published").length;
    return {
      pillarId: p.id,
      label: p.label,
      shortLabel: p.shortLabel,
      producedCount: matching.length,
      publishedCount: pubMatching,
      sharePercent: visibleItems.length === 0 ? 0 : Math.round((matching.length / activeTotalForShare) * 100),
    };
  });

  // Platform distribution strictly from actual manual/verified publications
  const pubByPlatform = new Map<ContentStudioPlatform, number>();
  for (const pub of publications) {
    pubByPlatform.set(pub.platform, (pubByPlatform.get(pub.platform) || 0) + 1);
  }
  const platformDistribution = CONTENT_STUDIO_PLATFORMS.map((p) => ({
    platform: p.id,
    label: p.label,
    publishedCount: pubByPlatform.get(p.id) || 0,
  })).filter((row) => row.publishedCount > 0);

  return {
    totalContentProduced: visibleItems.length,
    approvedCount,
    publishedCount,
    totalPublicationsCount: publications.length,
    outstandingApprovalsCount,
    revisionRequestedCount,
    unpublishedApprovedCount,
    upcomingContentCount: upcomingRaw.length,
    inPipelineHiddenCount,
    ideasCount,
    archivedCount,
    weeklyPostingConsistency: {
      activeWeeksLast4,
      publishedThisWeek: pubCountByWeek.get(thisWeekKey) || 0,
      publishedLastWeek: pubCountByWeek.get(lastWeekKey) || 0,
      postsLast30Days,
      streakWeeks,
      recentWeeks,
    },
    pillarDistribution,
    platformDistribution,
    upcomingItems: upcomingRaw.slice(0, 6).map((item) => ({
      id: item.id,
      title: item.title,
      status: item.status,
      pillarLabel: CONTENT_STUDIO_PILLARS.find((p) => p.id === item.pillarId)?.label || item.pillarId,
      scheduledPublishDate: item.scheduledPublishDate,
      targetPlatforms: item.targetPlatforms,
    })),
    dataTruthGuarantee: {
      internalWorkflowMetricsOnly: true,
      externalEngagementAvailable: false,
      connectedAccountsCount: 0,
      note: "These metrics measure KeedoHub production, approvals, and manual post confirmations only. External impressions, views, followers, or engagement require an authorized platform connection.",
    },
  };
}

export function getFutureSocialIntegrationReadiness(): ContentStudioSocialConnectorReadiness {
  const connectors = CONTENT_STUDIO_PLATFORMS.map((meta) => {
    const spec = CONTENT_STUDIO_PLATFORM_SPECS[meta.id] || CONTENT_STUDIO_PLATFORM_SPECS.other;
    return {
      platform: meta.id,
      label: spec.label,
      providerId: spec.providerId,
      connectionStatus: "not_connected" as const,
      autoPublishSupported: false as const,
      manualPublishingSupported: true as const,
      requiresOfficialOAuth: true as const,
      tokenStoragePolicy: "encrypted_at_rest_aes_256_gcm" as const,
      supportsTokenRefresh: spec.supportsTokenRefresh,
      supportsRevocation: true as const,
      requiredScopes: spec.requiredScopes,
      mediaValidationRules: {
        acceptedRatios: spec.preferredRatios,
        acceptedMimeTypes: ["image/png", "image/jpeg", "image/webp"],
        maxFileBytes: 15 * 1024 * 1024,
        maxCaptionChars: spec.maxCaptionChars,
      },
    };
  });

  return {
    manualPublishingPermanent: true,
    autoPublishAvailable: false,
    connectedAccounts: [],
    connectors,
  };
}
