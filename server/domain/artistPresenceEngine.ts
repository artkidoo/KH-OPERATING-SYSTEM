import crypto from "node:crypto";
import { db } from "../db";
import { getApprovedCreativeIdentity } from "./creativeIdentityGovernance";
import {
  CONTENT_STUDIO_PILLARS,
  CONTENT_STUDIO_PLATFORMS,
  CONTENT_STUDIO_VISUAL_FAMILIES,
  serializeContentItemForArtist,
  serializeContentPlanForArtist,
  serializeContentRequestForArtist,
} from "./artistContentStudioV2";
import {
  addDaysIso,
  collectArtistPlannerContext,
  generatePersonalizedWeeklyPlan,
  getMondayIsoDate,
} from "./artistContentPlanner";
import {
  enrichContentItemForArtist,
  projectPresenceLifecycleStage,
} from "./contentPublishingEngine";
import type {
  ArtistContentItemRecord,
  ArtistContentPlanRecord,
  ArtistContentPlanSlot,
  ArtistContentStudioAspectRatio,
  ContentStudioAssetSource,
  ContentStudioEnrichedContentItemDTO,
  ContentStudioFormat,
  ContentStudioGoal,
  ContentStudioPillarId,
  ContentStudioPlatform,
  CreativeMemoryItem,
  PresenceContentCategory,
  PresenceMemoryPreference,
  PresenceOnboardingReadiness,
  PresenceQualityCheck10,
  PresenceQualityGateReport,
  PresenceWorkspaceOverview,
  Rolling30DayProgrammeSummary,
} from "../../src/types";

export const PRESENCE_MEMORY_EVIDENCE_THRESHOLD = 2;

export const PRESENCE_CATEGORY_LABELS: Record<PresenceContentCategory, string> = {
  quote_identity_card: "Quote & Identity Cards",
  storytelling: "Storytelling",
  music_led: "Music-Led & Lyric Spotlight",
  editorial_portrait: "Editorial Portraits",
  motion_short_form: "Motion & Short-Form Concepts",
  fan_community: "Fan & Community",
  seasonal_cultural: "Seasonal & Cultural",
};

function cleanText(value: unknown, max = 260): string {
  return String(value ?? "")
    .replace(/[\x00-\x1F\x7F]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

function stableIndex(seed: string, len: number): number {
  if (len <= 1) return 0;
  const hash = crypto.createHash("sha256").update(seed).digest();
  return hash.readUInt32BE(0) % len;
}

export interface ApprovedLyricExcerpt {
  trackId: string;
  trackTitle: string;
  releaseId: string;
  releaseTitle: string;
  excerpt: string;
}

export interface GroundedPresenceFacts {
  workspaceId: string;
  artistName: string;
  primaryGenre: string;
  location: string;
  hasExplicitStageName: boolean;
  hasExplicitGenre: boolean;
  hasBio: boolean;
  bioPreview: string;
  moodKeywords: string[];
  approvedIdentity: ReturnType<typeof getApprovedCreativeIdentity>;
  approvedPhotosCount: number;
  releasedTitles: string[];
  approvedLyricTracks: ApprovedLyricExcerpt[];
  upcomingOpportunities: Array<{
    id: string;
    title: string;
    deadline?: string;
    kind?: string;
  }>;
  seasonalCues: Array<{
    id: string;
    label: string;
    promptAngle: string;
  }>;
  learnedMemory: {
    activePreferences: PresenceMemoryPreference[];
    pendingSignalsCount: number;
    preferredPillars: ContentStudioPillarId[];
    avoidedPillars: ContentStudioPillarId[];
    preferredFormats: ContentStudioFormat[];
    toneGuidance: string[];
  };
  readiness: PresenceOnboardingReadiness;
}

function isReleasePubliclyReleased(release: any): boolean {
  const status = String(release?.status || "").toLowerCase();
  if (status === "released" || status === "live" || status === "published") {
    return true;
  }
  if (release?.publicEnabled === true && status !== "draft" && status !== "archived") {
    return true;
  }
  return false;
}

function extractSafeLyricExcerpt(release: any): string {
  const lyricApproval = String(
    release?.lyrics?.approvalStatus || release?.lyricsStatus || ""
  ).toLowerCase();
  if (
    lyricApproval &&
    ["draft", "pending", "rejected", "unapproved", "revision_requested"].includes(lyricApproval)
  ) {
    return "";
  }
  const fullText = cleanText(release?.lyrics?.fullText || "", 600);
  if (fullText.length >= 16) {
    const lines = String(release.lyrics.fullText)
      .split(/\r?\n/)
      .map((l) => cleanText(l, 120))
      .filter((l) => l.length >= 8 && !l.startsWith("["));
    if (lines.length >= 2) {
      return `${lines[0]} / ${lines[1]}`.slice(0, 180);
    }
    if (lines.length === 1) {
      return lines[0].slice(0, 180);
    }
    return fullText.slice(0, 180);
  }
  const lyricLines = Array.isArray(release?.lyrics?.lines) ? release.lyrics.lines : [];
  const texts = lyricLines
    .map((l: any) => cleanText(l?.text || l?.line || "", 120))
    .filter((t: string) => t.length >= 6);
  if (texts.length >= 2) return `${texts[0]} / ${texts[1]}`.slice(0, 180);
  if (texts.length === 1) return texts[0].slice(0, 180);
  return "";
}

function buildSeasonalCulturalCues(location: string, genre: string): Array<{
  id: string;
  label: string;
  promptAngle: string;
}> {
  const month = new Date().getUTCMonth() + 1;
  const cues: Array<{ id: string; label: string; promptAngle: string }> = [];

  if (month === 1) {
    cues.push({
      id: "new_year_chapter",
      label: "New Chapter & Creative Intentions",
      promptAngle: "Open the year with what your sound stands for and what listeners can expect in your world.",
    });
  } else if (month === 2 || month === 3) {
    cues.push({
      id: "live_season_warmup",
      label: "Live Session & Rehearsal Season",
      promptAngle: "Spotlight the preparation, rehearsal discipline, and acoustic texture behind your craft.",
    });
  } else if (month >= 4 && month <= 6) {
    cues.push({
      id: "midyear_craft",
      label: "Mid-Year Craft & Collaborations",
      promptAngle: "Acknowledge the producers, instrumentalists, and creative community shaping your sound.",
    });
  } else if (month >= 7 && month <= 9) {
    cues.push({
      id: "festival_community_momentum",
      label: "Community & Culture Moment",
      promptAngle: `Connect ${genre} culture with the daily scenes and conversations happening in ${location || "your community"}.`,
    });
  } else {
    cues.push({
      id: "year_end_reflection",
      label: "Year-End Reflection & Listener Gratitude",
      promptAngle: "Thank listeners for walking with your catalog without fabricating chart or stream numbers.",
    });
  }

  if (location) {
    cues.push({
      id: "local_scene_roots",
      label: `${location} Cultural Roots`,
      promptAngle: `Celebrate a real sonic or cultural influence rooted in ${location}.`,
    });
  }

  return cues;
}

export function getLearnedPresencePreferences(workspaceId: string): {
  minimumEvidenceThreshold: number;
  activePreferences: PresenceMemoryPreference[];
  pendingSignalsCount: number;
  allItems: PresenceMemoryPreference[];
} {
  const rawItems = (db.getCreativeMemoryItems(workspaceId) || []).filter(
    (m) =>
      m.status === "active" &&
      !m.supersededByMemoryId &&
      (m.scope === "content" ||
        (Array.isArray(m.tags) && m.tags.includes("artist_presence")))
  );

  const mapped: PresenceMemoryPreference[] = rawItems.map((m) => {
    const meta = (m.metadata || {}) as Record<string, any>;
    const evidenceCount = Number(meta.evidenceCount || 1);
    const activated =
      m.source === "studio_decision" ||
      m.source === "user_explicit" ||
      evidenceCount >= PRESENCE_MEMORY_EVIDENCE_THRESHOLD ||
      meta.activated === true;

    return {
      id: m.id,
      title: m.title,
      content: m.content,
      category: m.category,
      source: m.source,
      evidenceCount,
      requiredEvidenceThreshold: PRESENCE_MEMORY_EVIDENCE_THRESHOLD,
      activated,
      confidence: m.confidence,
      tags: Array.isArray(m.tags) ? m.tags : [],
      signalKind: meta.signalKind,
      supersededByMemoryId: m.supersededByMemoryId,
      updatedAt: m.updatedAt,
    };
  });

  const activePreferences = mapped.filter((p) => p.activated);
  const pendingSignalsCount = mapped.filter((p) => !p.activated).length;

  return {
    minimumEvidenceThreshold: PRESENCE_MEMORY_EVIDENCE_THRESHOLD,
    activePreferences,
    pendingSignalsCount,
    allItems: mapped,
  };
}

export function recordPresenceFeedbackSignal(params: {
  workspaceId: string;
  userId: string;
  item: ArtistContentItemRecord;
  decision: "approved" | "revision_requested" | "rejected";
  note?: string;
}): {
  memoryItem: CreativeMemoryItem;
  activated: boolean;
  evidenceCount: number;
} {
  const pillar = CONTENT_STUDIO_PILLARS.find((p) => p.id === params.item.pillarId);
  const pillarTag = `pillar:${params.item.pillarId}`;
  const signalTag = `signal:${params.decision}`;
  const ratioTag = `ratio:${params.item.aspectRatios[0] || "4:5"}`;
  const existingAll = db.getCreativeMemoryItems(params.workspaceId, { status: "active" });

  // Match same pillar + same feedback polarity to accumulate genuine evidence (>= 2)
  const existing = existingAll.find(
    (m) =>
      !m.supersededByMemoryId &&
      Array.isArray(m.tags) &&
      m.tags.includes("artist_presence") &&
      m.tags.includes(pillarTag) &&
      m.tags.includes(signalTag) &&
      m.source !== "studio_decision"
  );

  const cleanNote = cleanText(params.note || "", 240);

  if (existing) {
    const prevCount = Number(existing.metadata?.evidenceCount || 1);
    const nextCount = prevCount + 1;
    const activated = nextCount >= PRESENCE_MEMORY_EVIDENCE_THRESHOLD;
    const nextConfidence = Math.min(96, Math.max(existing.confidence || 50, activated ? 82 : 60));
    const notesList: string[] = Array.isArray(existing.metadata?.notesHistory)
      ? [...existing.metadata!.notesHistory]
      : [];
    if (cleanNote) notesList.unshift(cleanNote);

    const updatedContent =
      params.decision === "approved"
        ? `Confirmed artist affinity for "${pillar?.label || params.item.pillarId}" (${nextCount} approvals). Continue framing concepts in this direction.`
        : params.decision === "revision_requested"
        ? `Repeated revision pattern for "${pillar?.label || params.item.pillarId}" (${nextCount} notes): ${cleanNote || "Refine tone and visual balance before review."}`
        : `Artist declined "${pillar?.label || params.item.pillarId}" concepts (${nextCount} rejections): ${cleanNote || "Avoid this framing unless explicitly requested."}`;

    const updated = db.updateCreativeMemoryItem(params.workspaceId, existing.id, {
      content: updatedContent,
      confidence: nextConfidence,
      tags: Array.from(new Set([...(existing.tags || []), ratioTag])),
      metadata: {
        ...(existing.metadata || {}),
        evidenceCount: nextCount,
        activated,
        signalKind: params.decision,
        lastItemId: params.item.id,
        notesHistory: notesList.slice(0, 6),
      },
    });
    return {
      memoryItem: updated || existing,
      activated,
      evidenceCount: nextCount,
    };
  }

  const title =
    params.decision === "approved"
      ? `Presence Signal: ${pillar?.shortLabel || params.item.pillarId} Approved`
      : params.decision === "revision_requested"
      ? `Presence Revision Cue: ${pillar?.shortLabel || params.item.pillarId}`
      : `Presence Boundary: ${pillar?.shortLabel || params.item.pillarId} Declined`;

  const content =
    params.decision === "approved"
      ? `Initial approval recorded for "${pillar?.label || params.item.pillarId}". Pending 2 consistent signals before becoming a standing rule.`
      : `Feedback recorded for "${pillar?.label || params.item.pillarId}": ${cleanNote || "Adjust direction"}. Pending 2 consistent signals before becoming a standing rule.`;

  const created = db.createCreativeMemoryItem(params.workspaceId, {
    userId: params.userId,
    category: params.decision === "rejected" ? "rule" : "preference",
    scope: "content",
    entityType: "identity",
    title,
    content,
    tags: ["artist_presence", pillarTag, signalTag, ratioTag],
    source: "system_inferred",
    confidence: 52,
    status: "active",
    isPinned: false,
    metadata: {
      evidenceCount: 1,
      activated: false,
      signalKind: params.decision,
      pillarId: params.item.pillarId,
      lastItemId: params.item.id,
      notesHistory: cleanNote ? [cleanNote] : [],
    },
  });

  return {
    memoryItem: created,
    activated: false,
    evidenceCount: 1,
  };
}

export function adminOverridePresenceMemory(params: {
  workspaceId: string;
  adminUserId: string;
  title: string;
  content: string;
  category?: "preference" | "rule" | "identity" | "strategy";
  supersedesMemoryId?: string;
  archiveOnly?: boolean;
}): {
  item: CreativeMemoryItem | null;
  action: "created" | "superseded" | "archived";
} {
  if (params.archiveOnly && params.supersedesMemoryId) {
    const archived = db.updateCreativeMemoryItem(params.workspaceId, params.supersedesMemoryId, {
      status: "archived",
      metadata: {
        ...(db.getCreativeMemoryItemById(params.workspaceId, params.supersedesMemoryId)?.metadata || {}),
        archivedByAdmin: params.adminUserId,
        archivedAt: new Date().toISOString(),
      },
    });
    return { item: archived, action: "archived" };
  }

  const created = db.createCreativeMemoryItem(params.workspaceId, {
    userId: params.adminUserId,
    category: params.category || "preference",
    scope: "content",
    entityType: "identity",
    title: cleanText(params.title, 120) || "Admin Presence Direction",
    content: cleanText(params.content, 480),
    tags: ["artist_presence", "admin_direction"],
    source: "studio_decision",
    confidence: 100,
    status: "active",
    isPinned: true,
    supersedesMemoryId: params.supersedesMemoryId || undefined,
    metadata: {
      evidenceCount: PRESENCE_MEMORY_EVIDENCE_THRESHOLD,
      activated: true,
      signalKind: "admin_override",
      editedByAdmin: params.adminUserId,
    },
  });

  return {
    item: created,
    action: params.supersedesMemoryId ? "superseded" : "created",
  };
}

export function collectGroundedPresenceFacts(workspaceId: string): GroundedPresenceFacts {
  const base = collectArtistPlannerContext(workspaceId);
  const dna = (db.getArtistDNA(workspaceId) || {}) as Record<string, any>;
  const approvedIdentity = getApprovedCreativeIdentity(dna);

  const allReleases = (db.getReleases(workspaceId) || []) as any[];
  const released = allReleases.filter(isReleasePubliclyReleased);
  const releasedTitles = released
    .map((r) => cleanText(r.title, 80))
    .filter(Boolean)
    .slice(0, 8);

  const approvedLyricTracks: ApprovedLyricExcerpt[] = [];
  for (const rel of released) {
    const excerpt = extractSafeLyricExcerpt(rel);
    if (!excerpt) continue;
    const trackTitle =
      cleanText(rel?.tracks?.[0]?.title || rel?.title || "", 80) || "Released Track";
    approvedLyricTracks.push({
      trackId: String(rel?.tracks?.[0]?.id || rel.id),
      trackTitle,
      releaseId: String(rel.id),
      releaseTitle: cleanText(rel.title, 80) || trackTitle,
      excerpt,
    });
  }

  const allOpps = (db.getArtistOpportunities ? db.getArtistOpportunities({}) : []) as any[];
  const nowIso = new Date().toISOString().slice(0, 10);
  const upcomingOpportunities = allOpps
    .filter((o) => {
      if (!o || o.status === "closed" || o.status === "archived" || o.active === false) {
        return false;
      }
      if (o.deadline && String(o.deadline).slice(0, 10) < nowIso) return false;
      return true;
    })
    .slice(0, 4)
    .map((o) => ({
      id: String(o.id),
      title: cleanText(o.title || o.name || "Artist Opportunity", 100),
      deadline: o.deadline ? String(o.deadline).slice(0, 10) : undefined,
      kind: o.category || o.type || undefined,
    }));

  const learned = getLearnedPresencePreferences(workspaceId);
  const preferredPillars: ContentStudioPillarId[] = [];
  const avoidedPillars: ContentStudioPillarId[] = [];
  const toneGuidance: string[] = [];

  for (const pref of learned.activePreferences) {
    const pTag = pref.tags.find((t) => t.startsWith("pillar:"));
    const pillarId = pTag ? (pTag.replace("pillar:", "") as ContentStudioPillarId) : undefined;
    if (pref.signalKind === "approval" && pillarId) {
      preferredPillars.push(pillarId);
    } else if (pref.signalKind === "rejected" && pillarId) {
      avoidedPillars.push(pillarId);
    }
    toneGuidance.push(pref.content);
  }

  const missingGuidance: PresenceOnboardingReadiness["missingGuidance"] = [];
  if (!base.hasExplicitStageName) {
    missingGuidance.push({
      key: "stage_name",
      label: "Set your artist stage name in Artist DNA",
      actionHint: "Add your official stage name so copy and typography stay consistent.",
    });
  }
  if (!base.hasExplicitGenre) {
    missingGuidance.push({
      key: "genre",
      label: "Define primary genre & sonic style",
      actionHint: "Add your primary genre to calibrate editorial tone and cultural cues.",
    });
  }
  if (!base.hasBio) {
    missingGuidance.push({
      key: "bio",
      label: "Add your artist bio or artistic story",
      actionHint: "A real bio enables authentic storytelling posts without generic placeholders.",
    });
  }
  if (!approvedIdentity) {
    missingGuidance.push({
      key: "creative_identity",
      label: "Approve your Creative Identity direction",
      actionHint: "Lock your color palette and visual direction in Artist DNA.",
    });
  }
  if (base.approvedPhotosCount === 0) {
    missingGuidance.push({
      key: "approved_photos",
      label: "Upload approved non-release artist photos",
      actionHint: "Portrait and studio photos unlock Editorial Portrait visuals without placeholders.",
    });
  }

  const isEligibleForProactivePlan =
    base.hasExplicitStageName && (base.hasExplicitGenre || base.hasBio);
  const readinessTier: PresenceOnboardingReadiness["readinessTier"] =
    base.hasExplicitStageName && base.hasExplicitGenre && base.hasBio && approvedIdentity
      ? "ready"
      : isEligibleForProactivePlan
      ? "partial_dna"
      : "needs_identity_setup";

  const readiness: PresenceOnboardingReadiness = {
    hasStageName: base.hasExplicitStageName,
    hasGenre: base.hasExplicitGenre,
    hasBioOrStory: base.hasBio,
    hasApprovedCreativeIdentity: Boolean(approvedIdentity),
    approvedPhotosCount: base.approvedPhotosCount,
    releasedTracksCount: releasedTitles.length,
    approvedLyricsCount: approvedLyricTracks.length,
    verifiedOpportunitiesCount: upcomingOpportunities.length,
    isEligibleForProactivePlan,
    readinessTier,
    missingGuidance,
  };

  return {
    workspaceId,
    artistName: base.artistName,
    primaryGenre: base.primaryGenre,
    location: base.location,
    hasExplicitStageName: base.hasExplicitStageName,
    hasExplicitGenre: base.hasExplicitGenre,
    hasBio: base.hasBio,
    bioPreview: base.bioPreview,
    moodKeywords: base.moodKeywords,
    approvedIdentity,
    approvedPhotosCount: base.approvedPhotosCount,
    releasedTitles,
    approvedLyricTracks,
    upcomingOpportunities,
    seasonalCues: buildSeasonalCulturalCues(base.location, base.primaryGenre),
    learnedMemory: {
      activePreferences: learned.activePreferences,
      pendingSignalsCount: learned.pendingSignalsCount,
      preferredPillars: Array.from(new Set(preferredPillars)),
      avoidedPillars: Array.from(new Set(avoidedPillars)),
      preferredFormats: [],
      toneGuidance: toneGuidance.slice(0, 4),
    },
    readiness,
  };
}

const FABRICATION_PATTERNS = [
  /\b\d+\s*(?:million|k|m)\s*streams\b/i,
  /\bsold[\s-]?out\s+(?:stadium|arena|tour)\b/i,
  /\bgrammy[\s-]?(?:winner|nominated)\b/i,
  /\bbillboard\s+(?:#1|number\s*one)\b/i,
  /\bperforming\s+tomorrow\s+at\s+\[?/i,
  /\blorem\s+ipsum\b/i,
  /\[insert\s+[^\]]+\]/i,
];

const GENERIC_FILLER_PATTERNS = [
  /\bin today's fast-paced digital world\b/i,
  /\bstay tuned for big things coming soon\b/i,
  /\bhustle hard and never give up\b/i,
];

export function evaluatePresenceQualityGate(params: {
  workspaceId: string;
  item: ArtistContentItemRecord;
}): PresenceQualityGateReport {
  const facts = collectGroundedPresenceFacts(params.workspaceId);
  const item = params.item;
  const assets = db.getArtistContentAssets(params.workspaceId, item.id);
  const allWorkspaceItems = db
    .getArtistContentItems(params.workspaceId)
    .filter((other) => other.id !== item.id && other.status !== "archived");

  const combinedCopy = `${item.title || ""} ${item.conceptSummary || ""} ${item.captionDraft || ""}`.trim();
  const checks: PresenceQualityCheck10[] = [];

  // 1. Identity consistency
  const hasApprovedIdentity = facts.readiness.hasApprovedCreativeIdentity;
  const hasIdentityBaseline = facts.hasExplicitStageName || hasApprovedIdentity;
  checks.push({
    dimension: "identity_consistency",
    label: "Identity Consistency",
    status: hasApprovedIdentity
      ? "pass"
      : hasIdentityBaseline
      ? "warn"
      : "fail",
    critical: false,
    detail: hasApprovedIdentity
      ? "Aligned with approved Artist Creative Identity palette and typography rules."
      : hasIdentityBaseline
      ? "Artist DNA stage name present; approve Creative Identity for strict palette locking."
      : "Artist DNA lacks stage name and approved Creative Identity.",
  });

  // 2. Visual quality
  const hasVerifiedAssets = assets.length > 0;
  const isConceptOnlyMotion =
    item.motionArtifactKind === "concept_storyboard" ||
    item.presenceCategory === "motion_short_form";
  const hasCompositionOrDirection = Boolean(
    item.creativeBrainPlan || (item.visualDirectionNote && item.visualDirectionNote.trim().length >= 12)
  );
  checks.push({
    dimension: "visual_quality",
    label: "Visual Quality & Direction",
    status: hasVerifiedAssets
      ? "pass"
      : isConceptOnlyMotion && hasCompositionOrDirection
      ? "pass"
      : hasCompositionOrDirection
      ? "warn"
      : "fail",
    critical: !isConceptOnlyMotion && assets.length === 0,
    detail: hasVerifiedAssets
      ? `${assets.length} visual asset version(s) attached with rendered artwork.`
      : isConceptOnlyMotion && hasCompositionOrDirection
      ? "Motion & Short-Form Concept/Storyboard includes explicit creative direction (no rendered video claimed)."
      : hasCompositionOrDirection
      ? "Visual direction drafted, awaiting rendered artwork before artist delivery."
      : "Missing both visual assets and clear visual art direction.",
  });

  // 3. Typography & layout hierarchy
  const titleLen = cleanText(item.title, 200).length;
  const captionLen = cleanText(item.captionDraft || "", 2000).length;
  const qcLast = item.lastQcReport;
  const layoutFailed = qcLast ? qcLast.blockersCount > 0 : false;
  checks.push({
    dimension: "typography_layout",
    label: "Typography & Layout",
    status: layoutFailed
      ? "fail"
      : titleLen >= 4 && titleLen <= 120 && captionLen >= 16
      ? "pass"
      : titleLen >= 4
      ? "warn"
      : "fail",
    critical: layoutFailed || titleLen < 4,
    detail: layoutFailed
      ? qcLast?.summary || "Layout composition check detected overlap or contrast failure."
      : titleLen >= 4 && captionLen >= 16
      ? "Headline scale, readability, and caption balance fit the selected format."
      : "Headline or body copy needs cleaner editorial balance before export.",
  });

  // 4. Message authenticity (anti-generic / human artist voice)
  const hitsGeneric = GENERIC_FILLER_PATTERNS.some((rx) => rx.test(combinedCopy));
  const hasRealContent = cleanText(item.conceptSummary, 600).length >= 16;
  checks.push({
    dimension: "message_authenticity",
    label: "Message Authenticity",
    status: hitsGeneric ? "fail" : hasRealContent ? "pass" : "warn",
    critical: hitsGeneric,
    detail: hitsGeneric
      ? "Contains generic social filler cliché; rewrite in the artist's real voice."
      : hasRealContent
      ? "Copy reflects artist-specific creative context rather than generic boilerplate."
      : "Concept summary is brief; expand with authentic artist perspective.",
  });

  // 5. Factual accuracy (zero fabricated claims / unreleased lyric leak check)
  const hitsFabrication = FABRICATION_PATTERNS.some((rx) => rx.test(combinedCopy));
  checks.push({
    dimension: "factual_accuracy",
    label: "Factual Accuracy & Catalog Safety",
    status: hitsFabrication ? "fail" : "pass",
    critical: true,
    detail: hitsFabrication
      ? "Detected unverified milestone, placeholder token, or fabricated stream/tour claim."
      : "No fabricated claims or placeholder tokens detected; catalog references remain read-only.",
  });

  // 6. Platform suitability
  const platforms = Array.isArray(item.targetPlatforms) ? item.targetPlatforms : [];
  const ratios = Array.isArray(item.aspectRatios) ? item.aspectRatios : [];
  const hasPlatformMatch = platforms.length > 0 && ratios.length > 0;
  checks.push({
    dimension: "platform_suitability",
    label: "Platform Suitability",
    status: hasPlatformMatch ? "pass" : "fail",
    critical: true,
    detail: hasPlatformMatch
      ? `Prepared for ${platforms.join(", ")} using ${ratios.join(", ")} framing.`
      : "Target platform or aspect ratio is missing.",
  });

  // 7. Originality (distinct from boilerplate / untitled drafts)
  const isGenericTitle = /^(untitled|test post|post \d+|draft)$/i.test(cleanText(item.title, 80));
  checks.push({
    dimension: "originality",
    label: "Originality & Angle",
    status: isGenericTitle ? "fail" : "pass",
    critical: false,
    detail: isGenericTitle
      ? "Title looks like a placeholder draft rather than a finished creative angle."
      : "Distinct editorial angle established for the artist's ongoing narrative.",
  });

  // 8. Repetition avoidance
  const recentSamePillar = allWorkspaceItems
    .slice(0, 3)
    .filter((other) => other.pillarId === item.pillarId).length;
  const duplicateTitle = allWorkspaceItems.some(
    (other) => cleanText(other.title, 100).toLowerCase() === cleanText(item.title, 100).toLowerCase()
  );
  checks.push({
    dimension: "repetition_avoidance",
    label: "Repetition Avoidance",
    status: duplicateTitle ? "fail" : recentSamePillar >= 2 ? "warn" : "pass",
    critical: duplicateTitle,
    detail: duplicateTitle
      ? "An identical title already exists in the artist's active Content Studio library."
      : recentSamePillar >= 2
      ? "Similar pillar appeared repeatedly in the last 3 items; consider rotating pillar next."
      : "Fresh pillar rotation and distinct title compared to recent workspace deliverables.",
  });

  // 9. Likeness permissions
  const portraitVisual =
    item.visualFamily === "cinematic_portrait" ||
    item.presenceCategory === "editorial_portrait";
  const usedPhotosWithoutConsent =
    !item.likenessConsentGranted &&
    Array.isArray(item.artistPhotoAssetIdsUsed) &&
    item.artistPhotoAssetIdsUsed.length > 0;
  const likenessViolation =
    usedPhotosWithoutConsent ||
    (portraitVisual &&
      item.likenessConsentGranted === false &&
      assets.some((a) => a.source === "ai_generated"));
  const missingConsentNotice =
    portraitVisual && !item.likenessConsentGranted && facts.approvedPhotosCount === 0;
  checks.push({
    dimension: "likeness_permissions",
    label: "Likeness & Rights Permissions",
    status: likenessViolation ? "fail" : missingConsentNotice ? "warn" : "pass",
    critical: true,
    detail: likenessViolation
      ? "Portrait/likeness visual attempted without explicit artist likeness consent."
      : missingConsentNotice
      ? "Editorial portrait requested without approved photos; use verified photography or symbolic direction."
      : "Likeness permission and non-release visual usage rules verified.",
  });

  // 10. Export / technical quality
  const badAsset = assets.find((a) => {
    const w = Number(a.width || 0);
    const h = Number(a.height || 0);
    const mimeOk = /^image\/(png|jpeg|webp)$/i.test(String(a.mimeType || ""));
    return !mimeOk || w < 400 || h < 400 || Number(a.sizeBytes || 0) <= 0;
  });
  checks.push({
    dimension: "export_technical_quality",
    label: "Export & Technical Quality",
    status: badAsset ? "fail" : assets.length > 0 ? "pass" : isConceptOnlyMotion ? "pass" : "warn",
    critical: Boolean(badAsset),
    detail: badAsset
      ? `Asset v${badAsset.version} failed dimension or file integrity inspection (${badAsset.width || 0}x${badAsset.height || 0}).`
      : assets.length > 0
      ? "All rendered assets satisfy minimum social export resolution and MIME integrity."
      : isConceptOnlyMotion
      ? "Storyboard concept ready for creator filming; video file export not claimed."
      : "No rendered export image attached yet.",
  });

  const blockersCount = checks.filter((c) => c.status === "fail").length;
  const warningsCount = checks.filter((c) => c.status === "warn").length;
  const criticalFailures = checks
    .filter((c) => c.status === "fail" && c.critical)
    .map((c) => `${c.label}: ${c.detail}`);

  const totalPoints = checks.reduce((sum, c) => {
    if (c.status === "pass") return sum + 10;
    if (c.status === "warn") return sum + 6;
    return sum;
  }, 0);

  const passed = blockersCount === 0;
  const summary = passed
    ? warningsCount === 0
      ? "Passed all 10 Artist Presence quality checks."
      : `Passed core quality gate (${warningsCount} advisory note${warningsCount === 1 ? "" : "s"}).`
    : `Blocked on ${blockersCount} quality issue${blockersCount === 1 ? "" : "s"} before artist delivery.`;

  return {
    passed,
    overallScore: totalPoints,
    blockersCount,
    warningsCount,
    criticalFailures,
    checkedAt: new Date().toISOString(),
    checks,
    summary,
  };
}

/**
 * Keeps Work Desk / Production aligned for non-release Presence items without
 * duplicating requests or leaking into release queues.
 */
export function syncPresenceItemToWorkDesk(params: {
  workspaceId: string;
  item: ArtistContentItemRecord;
  actorUserId: string;
  action: "created" | "in_production" | "awaiting_artist_review" | "revision_requested" | "approved" | "rejected";
}): string | undefined {
  const existingAll = db.getCreativeRequests(params.workspaceId) || [];
  const linked = params.item.workDeskRequestId
    ? existingAll.find((r) => r.id === params.item.workDeskRequestId)
    : existingAll.find(
        (r) =>
          !r.releaseId &&
          r.requestType === "artist_presence_content" &&
          String(r.internalNotes || "").includes(`[presence_item:${params.item.id}]`)
      );

  const statusMap: Record<typeof params.action, {
    reqStatus: "pending" | "in-production" | "review" | "revision" | "completed" | "cancelled";
    lifecycle: string;
    stage: string;
  }> = {
    created: { reqStatus: "pending", lifecycle: "SUBMITTED", stage: "brief_prepared" },
    in_production: { reqStatus: "in-production", lifecycle: "IN_PRODUCTION", stage: "in_production" },
    awaiting_artist_review: { reqStatus: "review", lifecycle: "REVIEW", stage: "awaiting_artist_approval" },
    revision_requested: { reqStatus: "revision", lifecycle: "REVISION", stage: "revision_requested" },
    approved: { reqStatus: "completed", lifecycle: "APPROVED", stage: "approved" },
    rejected: { reqStatus: "cancelled", lifecycle: "CANCELLED", stage: "rejected" },
  };
  const mapped = statusMap[params.action];

  if (linked) {
    db.updateCreativeRequestById(linked.id, {
      status: mapped.reqStatus,
      lifecycleStatus: mapped.lifecycle,
      productionStage: mapped.stage,
      updatedAt: new Date().toISOString(),
    });
    if (!params.item.workDeskRequestId) {
      db.updateArtistContentItem(params.workspaceId, params.item.id, {
        workDeskRequestId: linked.id,
      });
    }
    return linked.id;
  }

  if (params.action === "rejected") {
    return undefined;
  }

  const createdReq = db.createCreativeRequest(params.workspaceId, {
    userId: params.actorUserId,
    requesterId: params.actorUserId,
    serviceId: "presence_content_production",
    serviceName: "Artist Presence Studio Deliverable",
    requestType: "artist_presence_content",
    title: params.item.title,
    description: params.item.conceptSummary,
    briefDetails: params.item.conceptSummary,
    assignedStudio: "content",
    budget: 0,
    currency: "USD",
    deadline: params.item.scheduledPublishDate || addDaysIso(new Date().toISOString().slice(0, 10), 5),
    status: mapped.reqStatus,
    lifecycleStatus: mapped.lifecycle,
    productionStage: mapped.stage,
    internalNotes: `[presence_item:${params.item.id}]`,
    assetIds: [...(params.item.currentAssetIds || [])],
  });

  db.updateArtistContentItem(params.workspaceId, params.item.id, {
    workDeskRequestId: createdReq.id,
  });

  return createdReq.id;
}

function classifySlotPresenceCategory(
  slot: ArtistContentPlanSlot,
  facts: GroundedPresenceFacts
): {
  category: PresenceContentCategory;
  motionArtifactKind?: "concept_storyboard" | "rendered_video";
  groundedLyricTrackTitle?: string;
} {
  if (slot.presenceCategory) {
    return {
      category: slot.presenceCategory,
      motionArtifactKind: slot.motionArtifactKind,
      groundedLyricTrackTitle: slot.groundedLyricTrackTitle,
    };
  }
  if (slot.contentFormat === "short_video_script") {
    return { category: "motion_short_form", motionArtifactKind: "concept_storyboard" };
  }
  if (slot.pillarId === "catalog_discovery" || slot.pillarId === "music_education") {
    const lyric = facts.approvedLyricTracks[0];
    return {
      category: "music_led",
      groundedLyricTrackTitle: lyric?.trackTitle,
    };
  }
  if (slot.pillarId === "fan_engagement") return { category: "fan_community" };
  if (slot.pillarId === "community_culture") return { category: "seasonal_cultural" };
  if (slot.pillarId === "artist_lifestyle" && facts.approvedPhotosCount > 0) {
    return { category: "editorial_portrait" };
  }
  if (slot.pillarId === "identity_story" && slot.contentFormat === "graphic_card") {
    return { category: "quote_identity_card" };
  }
  return { category: "storytelling" };
}

function enrichPlanSlotsWithPresenceContext(
  slots: ArtistContentPlanSlot[],
  facts: GroundedPresenceFacts,
  weekNumber: number
): ArtistContentPlanSlot[] {
  const memoryCue = facts.learnedMemory.toneGuidance[0];

  return slots.map((slot, idx) => {
    const classified = classifySlotPresenceCategory(slot, facts);
    const nextSlot: ArtistContentPlanSlot = {
      ...slot,
      presenceCategory: classified.category,
      weekNumberInProgramme: weekNumber,
      ...(classified.motionArtifactKind ? { motionArtifactKind: classified.motionArtifactKind } : {}),
      ...(memoryCue ? { memoryInfluenceNote: memoryCue.slice(0, 140) } : {}),
    };

    // Inject verified approved-only lyric snippet on music-led slots if available and slot hasn't been manually edited
    if (
      !slot.artistEditedAt &&
      classified.category === "music_led" &&
      facts.approvedLyricTracks.length > 0 &&
      !slot.groundedLyricTrackTitle
    ) {
      const lyric = facts.approvedLyricTracks[(weekNumber + idx) % facts.approvedLyricTracks.length];
      nextSlot.groundedLyricTrackTitle = lyric.trackTitle;
      nextSlot.conceptSummary = cleanText(
        `Lyric spotlight from released track "${lyric.trackTitle}": "${lyric.excerpt}". Share the story behind writing this line.`,
        280
      );
      nextSlot.groundingSignals = Array.from(
        new Set([...(nextSlot.groundingSignals || []), `Released Lyric · ${lyric.trackTitle}`])
      );
    }

    // Inject seasonal/cultural relevance cue into Week 2/4 cultural slots
    if (
      !slot.artistEditedAt &&
      classified.category === "seasonal_cultural" &&
      facts.seasonalCues.length > 0 &&
      idx % 2 === 1
    ) {
      const cue = facts.seasonalCues[(weekNumber + idx) % facts.seasonalCues.length];
      nextSlot.title = cleanText(`${cue.label} · ${facts.artistName}`, 84);
      nextSlot.conceptSummary = cleanText(cue.promptAngle, 280);
      nextSlot.groundingSignals = Array.from(
        new Set([...(nextSlot.groundingSignals || []), `Seasonal/Cultural · ${cue.label}`])
      );
    }

    return nextSlot;
  });
}

export function generateRolling30DayProgramme(params: {
  workspaceId: string;
  actorUserId: string;
  startMonday?: string;
  postsPerWeek?: number;
  proactivePrepared?: boolean;
}): {
  programmeId: string;
  weekPlans: ArtistContentPlanRecord[];
  facts: GroundedPresenceFacts;
} {
  const facts = collectGroundedPresenceFacts(params.workspaceId);
  const startMonday = getMondayIsoDate(params.startMonday);
  const postsPerWeek = Math.min(5, Math.max(3, Number(params.postsPerWeek || 4)));
  const existingPlans = db.getArtistContentPlans(params.workspaceId);
  const firstExistingWeek = existingPlans.find((p) => p.weekStartDate === startMonday);
  const programmeId =
    firstExistingWeek?.programmeId ||
    `prog30_${crypto.createHash("sha1").update(`${params.workspaceId}:${startMonday}`).digest("hex").slice(0, 10)}`;

  const weekPlans: ArtistContentPlanRecord[] = [];
  const baseGoals: ContentStudioGoal[] = [
    "stay_visible",
    "grow_engagement",
    "spotlight_catalog",
    "build_community",
  ];

  for (let w = 0; w < 4; w++) {
    const weekStart = addDaysIso(startMonday, w * 7);
    const weekEnd = addDaysIso(weekStart, 6);
    const existing = existingPlans.find((p) => p.weekStartDate === weekStart && p.status !== "archived");

    if (existing) {
      const preservedAccepted = existing.slots.some(
        (s) => s.decision === "accepted" || s.artistEditedAt || s.linkedRequestId
      );
      if (preservedAccepted && !params.proactivePrepared) {
        const updated = db.updateArtistContentPlan(params.workspaceId, existing.id, {
          horizon: "monthly_30d",
          programmeId,
          programmeWeekIndex: w + 1,
          slots: enrichPlanSlotsWithPresenceContext(existing.slots, facts, w + 1),
        });
        weekPlans.push(updated || existing);
        continue;
      }
      if (preservedAccepted) {
        weekPlans.push(existing);
        continue;
      }
    }

    const generated = generatePersonalizedWeeklyPlan({
      workspaceId: params.workspaceId,
      weekStartDate: weekStart,
      daysPerWeek: postsPerWeek,
      focusGoal: baseGoals[w % baseGoals.length],
      variantSeed: w + 1,
      createdBy: params.actorUserId,
    });
    const planInput = generated.planInput;
    const enrichedSlots = enrichPlanSlotsWithPresenceContext(planInput.slots, facts, w + 1);

    if (existing) {
      const updated = db.updateArtistContentPlan(params.workspaceId, existing.id, {
        title: w === 0 ? planInput.title : `Week ${w + 1} · ${planInput.title}`,
        focusSummary: planInput.focusSummary,
        slots: enrichedSlots,
        status: "published",
        artistVisible: true,
        horizon: "monthly_30d",
        programmeId,
        programmeWeekIndex: w + 1,
        proactivePrepared: Boolean(params.proactivePrepared || existing.proactivePrepared),
      });
      if (updated) weekPlans.push(updated);
    } else {
      const created = db.createArtistContentPlan({
        workspaceId: params.workspaceId,
        weekStartDate: weekStart,
        weekEndDate: weekEnd,
        title: `Week ${w + 1} · ${facts.artistName} Presence`,
        focusSummary: planInput.focusSummary,
        status: "published",
        artistVisible: true,
        slots: enrichedSlots,
        createdBy: params.actorUserId,
        publishedAt: new Date().toISOString(),
        publishedBy: params.actorUserId,
        generationSource: "deterministic_starter",
        focusGoal: planInput.focusGoal,
        variantSeed: w + 1,
        horizon: "monthly_30d",
        programmeId,
        programmeWeekIndex: w + 1,
        proactivePrepared: Boolean(params.proactivePrepared),
      });
      weekPlans.push(created);
    }
  }

  return { programmeId, weekPlans, facts };
}

/**
 * Idempotent proactive preparation helper:
 * When an eligible workspace opens Presence Studio without an active plan for this week,
 * prepares a non-empty rolling 30-day presence programme automatically.
 */
export function ensureProactivePresenceProgramme(params: {
  workspaceId: string;
  actorUserId: string;
}): {
  prepared: boolean;
  programmeId: string | null;
  facts: GroundedPresenceFacts;
} {
  const facts = collectGroundedPresenceFacts(params.workspaceId);
  if (!facts.readiness.isEligibleForProactivePlan) {
    return { prepared: false, programmeId: null, facts };
  }

  const currentMonday = getMondayIsoDate();
  const visiblePlans = db
    .getArtistContentPlans(params.workspaceId)
    .filter((p) => p.artistVisible && p.status !== "archived");

  const hasCurrentWeek = visiblePlans.some(
    (p) => p.weekStartDate === currentMonday && p.slots.length > 0
  );
  if (hasCurrentWeek && visiblePlans.length >= 2) {
    const existingProgId = visiblePlans.find((p) => p.programmeId)?.programmeId || null;
    return { prepared: false, programmeId: existingProgId, facts };
  }

  const res = generateRolling30DayProgramme({
    workspaceId: params.workspaceId,
    actorUserId: params.actorUserId,
    startMonday: currentMonday,
    postsPerWeek: 4,
    proactivePrepared: true,
  });

  return {
    prepared: true,
    programmeId: res.programmeId,
    facts,
  };
}

export function buildRolling30DaySummary(
  workspaceId: string,
  startMonday = getMondayIsoDate()
): Rolling30DayProgrammeSummary | null {
  const facts = collectGroundedPresenceFacts(workspaceId);
  const windowEnd = addDaysIso(startMonday, 34);
  const plans = db
    .getArtistContentPlans(workspaceId)
    .filter(
      (p) =>
        p.artistVisible &&
        p.status !== "archived" &&
        p.weekStartDate >= addDaysIso(startMonday, -7) &&
        p.weekStartDate <= windowEnd
    )
    .sort((a, b) => a.weekStartDate.localeCompare(b.weekStartDate))
    .slice(0, 4);

  if (plans.length === 0) return null;

  const publicPlans = plans.map((p) => ({
    ...serializeContentPlanForArtist(p),
    slots: enrichPlanSlotsWithPresenceContext(p.slots, facts, p.programmeWeekIndex || 1),
  }));

  const allSlots = publicPlans.flatMap((p) => p.slots || []);
  const counts: Record<PresenceContentCategory, number> = {
    quote_identity_card: 0,
    storytelling: 0,
    music_led: 0,
    editorial_portrait: 0,
    motion_short_form: 0,
    fan_community: 0,
    seasonal_cultural: 0,
  };
  for (const s of allSlots) {
    const cat = s.presenceCategory || "storytelling";
    counts[cat] = (counts[cat] || 0) + 1;
  }

  const programmeId =
    publicPlans.find((p) => p.programmeId)?.programmeId ||
    `prog_${publicPlans[0].weekStartDate}`;

  return {
    programmeId,
    horizonDays: 30,
    startDate: publicPlans[0].weekStartDate,
    endDate: publicPlans[publicPlans.length - 1].weekEndDate,
    proactivePrepared: publicPlans.some((p) => p.proactivePrepared),
    weekPlans: publicPlans,
    totalSlots: allSlots.length,
    acceptedSlots: allSlots.filter((s) => s.decision === "accepted").length,
    inProductionOrReadySlots: allSlots.filter(
      (s) => s.status === "in_production" || s.status === "ready" || s.status === "published"
    ).length,
    categoryMix: (Object.keys(PRESENCE_CATEGORY_LABELS) as PresenceContentCategory[]).map((category) => ({
      category,
      label: PRESENCE_CATEGORY_LABELS[category],
      count: counts[category] || 0,
    })),
  };
}

export function buildPresenceWorkspaceOverview(params: {
  workspaceId: string;
  actorUserId: string;
  allowProactivePrepare?: boolean;
}): PresenceWorkspaceOverview {
  if (params.allowProactivePrepare) {
    ensureProactivePresenceProgramme({
      workspaceId: params.workspaceId,
      actorUserId: params.actorUserId,
    });
  }

  const facts = collectGroundedPresenceFacts(params.workspaceId);
  const currentMonday = getMondayIsoDate();
  const rolling = buildRolling30DaySummary(params.workspaceId, currentMonday);
  const plans = db
    .getArtistContentPlans(params.workspaceId)
    .filter((p) => p.artistVisible && p.status !== "archived")
    .sort((a, b) => b.weekStartDate.localeCompare(a.weekStartDate));

  const activeWeeklyPlan =
    rolling?.weekPlans.find((w) => w.weekStartDate === currentMonday) ||
    (plans[0] ? serializeContentPlanForArtist(plans[0]) : null);

  const visibleItems = db
    .getArtistContentItems(params.workspaceId)
    .filter((i) => i.artistVisible);
  const enrichedItems: ContentStudioEnrichedContentItemDTO[] = visibleItems.map((item) => {
    const base = enrichContentItemForArtist(item, params.workspaceId);
    return {
      ...base,
      presenceStage: projectPresenceLifecycleStage(item),
    };
  });

  const creativeLabItems = enrichedItems.filter((i) =>
    ["awaiting_artist_review", "revision_requested", "in_production", "idea"].includes(i.status)
  );
  const publishingDeskItems = enrichedItems.filter((i) =>
    ["approved", "ready_to_publish", "published"].includes(i.status)
  );

  const requests = db
    .getArtistContentRequests(params.workspaceId)
    .slice(0, 20)
    .map(serializeContentRequestForArtist);

  const legacySavedItems = db
    .getArtistContentStudioItems(params.workspaceId)
    .filter((s) => s.ownership === "content_studio");

  const learned = getLearnedPresencePreferences(params.workspaceId);

  const allSlots = activeWeeklyPlan?.slots || [];
  const upcomingPlannedCount = allSlots.filter((s) => s.status === "planned" && s.decision !== "rejected").length;

  const approvalRequests = enrichedItems.filter(
    (i) => i.status === "awaiting_artist_review"
  );
  const inProductionItems = enrichedItems.filter(
    (i) => i.status === "in_production" || i.status === "revision_requested"
  );
  const recentlyDeliveredItems = enrichedItems
    .filter((i) => ["approved", "ready_to_publish", "published"].includes(i.status))
    .slice(0, 6);

  return {
    artistName: facts.artistName,
    primaryGenre: facts.primaryGenre,
    location: facts.location,
    onboardingReadiness: facts.readiness,
    immediateAttention: {
      preparedForReviewCount: approvalRequests.length,
      inProductionCount: inProductionItems.length,
      awaitingApprovalCount: enrichedItems.filter(
        (i) => i.status === "awaiting_artist_review" || i.status === "revision_requested"
      ).length,
      upcomingPlannedCount,
      readyToPublishCount: enrichedItems.filter(
        (i) => i.status === "approved" || i.status === "ready_to_publish"
      ).length,
      openRequestsCount: requests.filter(
        (r) => !["completed", "archived", "cancelled"].includes(r.status)
      ).length,
    },
    activeWeeklyPlan,
    rolling30DayProgramme: rolling,
    creativeLabItems,
    publishingDeskItems,
    approvalRequests,
    inProductionItems,
    recentlyDeliveredItems,
    recentRequests: requests,
    legacySavedItems,
    learnedMemory: {
      minimumEvidenceThreshold: learned.minimumEvidenceThreshold,
      activePreferences: learned.activePreferences,
      pendingSignalsCount: learned.pendingSignalsCount,
    },
    readOnlyCatalogContext: {
      releasedTitles: facts.releasedTitles,
      approvedLyricTracks: facts.approvedLyricTracks.map((l) => ({
        trackId: l.trackId,
        trackTitle: l.trackTitle,
        releaseTitle: l.releaseTitle,
        excerpt: l.excerpt,
      })),
      upcomingOpportunities: facts.upcomingOpportunities,
      note: "Released catalog, approved lyrics, and verified opportunities inform non-release storytelling read-only without linking to release campaigns.",
    },
    schedulerStatus: {
      proactiveWorkspaceBootstrap: true,
      backgroundCronActive: false,
      note: "Plans prepare automatically on eligible workspace sessions and on-demand by Artist or Admin HQ; unattended background cron workers are not active in this runtime.",
    },
  };
}

export function buildAdminPresenceOverview() {
  const workspaces = (db.getAllWorkspaces ? db.getAllWorkspaces() : [])
    .filter((w) => w.identityType === "artist");

  const currentMonday = getMondayIsoDate();
  const artistsWithoutActiveProgramme: Array<{
    workspaceId: string;
    artistName: string;
    readinessTier: PresenceOnboardingReadiness["readinessTier"];
    hasApprovedIdentity: boolean;
  }> = [];

  const activeProgrammesSummary: Array<{
    workspaceId: string;
    artistName: string;
    programmeId: string;
    weekPlansCount: number;
    acceptedSlots: number;
    totalSlots: number;
    qcBlockersCount: number;
    pendingArtistApprovals: number;
    learnedRulesCount: number;
  }> = [];

  const qcBlockersQueue: Array<{
    workspaceId: string;
    artistName: string;
    itemId: string;
    title: string;
    blockersCount: number;
    criticalFailures: string[];
  }> = [];

  const workspaceMemorySummaries: Array<{
    workspaceId: string;
    artistName: string;
    activePreferences: PresenceMemoryPreference[];
    pendingSignalsCount: number;
  }> = [];

  const failedJobsQueue: Array<{
    workspaceId: string;
    artistName: string;
    itemId: string;
    title: string;
    jobId: string;
    errorCode?: string;
    errorMessage?: string;
    occurredAt: string;
  }> = [];

  let incomingRequestsCount = 0;
  let awaitingReviewRequestsCount = 0;
  let awaitingInfoRequestsCount = 0;
  let activeProductionCount = 0;
  let qualityReviewCount = 0;
  let pendingArtistApprovalsCount = 0;
  let revisionsRequestedCount = 0;
  let deliveredCount = 0;
  let cancelledRequestsCount = 0;

  for (const ws of workspaces) {
    const facts = collectGroundedPresenceFacts(ws.id);
    const rolling = buildRolling30DaySummary(ws.id, currentMonday);
    const wsRequests = db.getArtistContentRequests(ws.id);
    const items = db.getArtistContentItems(ws.id);
    const learned = getLearnedPresencePreferences(ws.id);

    incomingRequestsCount += wsRequests.filter((r) => r.status === "submitted").length;
    awaitingReviewRequestsCount += wsRequests.filter((r) => r.status === "in_review").length;
    awaitingInfoRequestsCount += wsRequests.filter((r) => r.status === "awaiting_information").length;
    cancelledRequestsCount += wsRequests.filter((r) => r.status === "cancelled").length;

    let wsQcBlockers = 0;
    for (const item of items) {
      if (item.status === "in_production") activeProductionCount += 1;
      if (item.status === "awaiting_artist_review") pendingArtistApprovalsCount += 1;
      if (item.status === "revision_requested") revisionsRequestedCount += 1;
      if (["approved", "ready_to_publish", "published"].includes(item.status)) deliveredCount += 1;

      if (item.status !== "archived") {
        const latestFailed = (item.productionJobs || []).find((j) => j.stage === "failed");
        if (latestFailed && (item.productionJobs || [])[0]?.id === latestFailed.id) {
          failedJobsQueue.push({
            workspaceId: ws.id,
            artistName: facts.artistName,
            itemId: item.id,
            title: item.title,
            jobId: latestFailed.id,
            errorCode: latestFailed.errorCode,
            errorMessage: latestFailed.errorMessage,
            occurredAt: latestFailed.completedAt || latestFailed.updatedAt,
          });
        }
      }

      if (item.status === "archived") continue;
      const gate = item.presenceQualityGate || evaluatePresenceQualityGate({ workspaceId: ws.id, item });
      if (item.status === "in_production" && (item.currentAssetIds || []).length > 0) {
        qualityReviewCount += 1;
      }
      if (!gate.passed && ["in_production", "revision_requested", "awaiting_artist_review"].includes(item.status)) {
        wsQcBlockers += 1;
        qcBlockersQueue.push({
          workspaceId: ws.id,
          artistName: facts.artistName,
          itemId: item.id,
          title: item.title,
          blockersCount: gate.blockersCount,
          criticalFailures: gate.criticalFailures,
        });
      }
    }

    if (!rolling || rolling.weekPlans.length === 0) {
      artistsWithoutActiveProgramme.push({
        workspaceId: ws.id,
        artistName: facts.artistName,
        readinessTier: facts.readiness.readinessTier,
        hasApprovedIdentity: facts.readiness.hasApprovedCreativeIdentity,
      });
    } else {
      activeProgrammesSummary.push({
        workspaceId: ws.id,
        artistName: facts.artistName,
        programmeId: rolling.programmeId,
        weekPlansCount: rolling.weekPlans.length,
        acceptedSlots: rolling.acceptedSlots,
        totalSlots: rolling.totalSlots,
        qcBlockersCount: wsQcBlockers,
        pendingArtistApprovals: items.filter((i) => i.status === "awaiting_artist_review").length,
        learnedRulesCount: learned.activePreferences.length,
      });
    }

    if (learned.allItems.length > 0) {
      workspaceMemorySummaries.push({
        workspaceId: ws.id,
        artistName: facts.artistName,
        activePreferences: learned.activePreferences,
        pendingSignalsCount: learned.pendingSignalsCount,
      });
    }
  }

  return {
    totalArtistWorkspaces: workspaces.length,
    artistsWithActiveProgrammeCount: activeProgrammesSummary.length,
    artistsWithoutActiveProgrammeCount: artistsWithoutActiveProgramme.length,
    artistsWithoutActiveProgramme: artistsWithoutActiveProgramme.slice(0, 50),
    activeProgrammesSummary: activeProgrammesSummary.slice(0, 50),
    qcBlockersQueue: qcBlockersQueue.slice(0, 40),
    failedJobsQueue: failedJobsQueue.slice(0, 30),
    failedGenerationJobsCount: failedJobsQueue.length,
    incomingRequestsCount,
    awaitingReviewRequestsCount,
    awaitingInfoRequestsCount,
    activeProductionCount,
    qualityReviewCount,
    pendingArtistApprovalsCount,
    revisionsRequestedCount,
    deliveredCount,
    cancelledRequestsCount,
    activeQueueLoad: incomingRequestsCount + awaitingReviewRequestsCount + activeProductionCount + revisionsRequestedCount,
    workspaceMemorySummaries: workspaceMemorySummaries.slice(0, 40),
    schedulerStatus: {
      proactiveWorkspaceBootstrap: true,
      backgroundCronActive: false,
      note: "Admin HQ can trigger proactive rolling 30-day programme preparation for any workspace on demand.",
    },
  };
}
