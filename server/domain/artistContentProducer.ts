import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { db } from "../db";
import { getApprovedCreativeIdentity, buildCreativeIdentityGuidanceSummary } from "./creativeIdentityGovernance";
import { resolveCreativeBrainContext } from "./creativeBrainEngine";
import {
  computeCaptionSimilarity,
  extractArtistCaptionIntelligenceContext,
  scrubCaptionAvoidTerms,
  selectBestNonRepetitiveCaption,
  type ArtistCaptionIntelligenceContext,
  type CaptionCandidateOption,
} from "./creativeIntelligence";
import {
  generateGeminiCoverArtwork,
  generateGeminiStructuredJson,
  getGeminiImageModel,
  getGeminiProviderSummary,
  getGeminiTextModel,
} from "../ai/geminiClient";
import { inspectCoverImageBuffer } from "../audio/imageInspector";
import { getObjectBuffer, isObjectStorageConfigured } from "../audio/objectStorageClient";
import { collectArtistPlannerContext, type ArtistPlannerContext } from "./artistContentPlanner";
import {
  CONTENT_STUDIO_GOALS,
  CONTENT_STUDIO_PILLARS,
  CONTENT_STUDIO_PLATFORMS,
  CONTENT_STUDIO_VISUAL_FAMILIES,
  VALID_CONTENT_RATIOS,
  VALID_GOALS,
  VALID_PILLAR_IDS,
  VALID_PLATFORMS,
  VALID_VISUAL_FAMILIES,
} from "./artistContentStudioV2";
import type {
  ArtistContentRequestRecord,
  ArtistContentStructuredBrief,
  ArtistContentStudioAspectRatio,
  ContentStudioFormat,
  ContentStudioGoal,
  ContentStudioPillarId,
  ContentStudioPlatform,
  ContentStudioProductionMethod,
  ContentStudioVisualFamily,
} from "../../src/types";

export const DAILY_AI_RUN_LIMIT_PER_WORKSPACE = 30;
export const DAILY_AI_COST_CAP_USD = 2.5;
export const AI_IMAGE_ESTIMATED_COST_USD = 0.04;

export interface ApprovedNonReleasePhoto {
  id: string;
  title: string;
  category: string;
  source: "artist_dna_avatar" | "workspace_asset";
  localPath?: string;
  objectKey?: string;
}

type TextGenHook = (params: {
  systemInstruction: string;
  input: string;
  schema: Record<string, any>;
  useReasoningModel?: boolean;
}) => Promise<
  | {
      ok: true;
      data: Record<string, any>;
      model: string;
      attempts: number;
      estimatedInputTokens: number;
      estimatedOutputTokens: number;
    }
  | {
      ok: false;
      configured: boolean;
      code:
        | "PROVIDER_UNCONFIGURED"
        | "PROVIDER_TIMEOUT"
        | "QUOTA_EXCEEDED"
        | "MODEL_UNAVAILABLE"
        | "PROVIDER_AUTH_FAILED"
        | "PROVIDER_UNAVAILABLE"
        | "PROVIDER_ERROR"
        | "INVALID_OUTPUT";
      error: string;
      status: number;
      attempts: number;
    }
>;

type ImageGenHook = (params: {
  prompt: string;
  aspectRatio?: "1:1" | "4:5" | "16:9" | "9:16";
}) => Promise<
  | { ok: true; mimeType: string; buffer: Buffer; model: string; textNote?: string }
  | {
      ok: false;
      configured: boolean;
      code?:
        | "PROVIDER_UNCONFIGURED"
        | "PROVIDER_TIMEOUT"
        | "QUOTA_EXCEEDED"
        | "MODEL_UNAVAILABLE"
        | "PROVIDER_AUTH_FAILED"
        | "PROVIDER_UNAVAILABLE"
        | "PROVIDER_ERROR"
        | "INVALID_OUTPUT";
      status?: number;
      error: string;
    }
>;

let textGenHookForTesting: TextGenHook | null = null;
let imageGenHookForTesting: ImageGenHook | null = null;

export function setContentProducerTextGeneratorForTesting(hook: TextGenHook | null): void {
  textGenHookForTesting = hook;
}

export function setContentProducerImageGeneratorForTesting(hook: ImageGenHook | null): void {
  imageGenHookForTesting = hook;
}

function cleanText(raw: unknown, max = 400): string {
  return String(raw ?? "")
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

export function estimateBriefCostUsd(inputTokens: number, outputTokens: number): number {
  const raw = Math.max(0, Number(inputTokens || 0)) * 0.00000035 + Math.max(0, Number(outputTokens || 0)) * 0.00000105;
  return Number(Math.max(0.0002, raw).toFixed(5));
}

function resolveSafeUploadPath(urlOrKey: string): string | null {
  const clean = String(urlOrKey || "").split("?")[0].trim();
  if (!clean.startsWith("/uploads/")) return null;
  const uploadsRoot = path.resolve(process.cwd(), "uploads");
  const candidate = path.resolve(process.cwd(), "." + clean);
  if (!candidate.startsWith(uploadsRoot + path.sep)) return null;
  return fs.existsSync(candidate) ? candidate : null;
}

/**
 * Lists approved non-release artist photos safely for Content Studio 2.0.
 * Release-owned artwork or assets with a `releaseId` are strictly excluded.
 */
export function getWorkspaceApprovedNonReleasePhotos(workspaceId: string): ApprovedNonReleasePhoto[] {
  const results: ApprovedNonReleasePhoto[] = [];
  const dna = (db.getArtistDNA(workspaceId) || {}) as Record<string, any>;
  if (typeof dna.avatarUrl === "string" && dna.avatarUrl.trim()) {
    const localPath = resolveSafeUploadPath(dna.avatarUrl);
    results.push({
      id: "dna_avatar",
      title: `${cleanText(dna.stageName || dna.artistName || "Artist", 60)} Profile Photo`,
      category: "avatar",
      source: "artist_dna_avatar",
      ...(localPath ? { localPath } : {}),
    });
  }

  for (const a of (db.getAssets(workspaceId) || []) as any[]) {
    if (!a || a.ownership === "release" || a.releaseId) continue;
    const mime = String(a.mimeType || "").toLowerCase();
    const cat = String(a.category || "").toLowerCase();
    const isImage = mime.startsWith("image/") || cat === "photo" || cat === "photography" || cat === "image";
    const approved = a.status === "approved" || a.approved === true || cat === "photo";
    if (!isImage || !approved) continue;

    const url = String(a.fileUrl || a.url || a.storageUrl || "").trim();
    const localPath = url ? resolveSafeUploadPath(url) || undefined : undefined;
    const objectKey = typeof a.objectKey === "string" && a.objectKey.trim() ? a.objectKey.trim() : undefined;

    results.push({
      id: String(a.id),
      title: cleanText(a.title || a.name || "Approved Artist Photo", 80),
      category: cleanText(a.category || "photo", 32),
      source: "workspace_asset",
      ...(localPath ? { localPath } : {}),
      ...(objectKey ? { objectKey } : {}),
    });
  }

  return results;
}

export async function resolveApprovedPhotoBuffer(params: {
  workspaceId: string;
  likenessConsentGranted?: boolean;
  preferredPhotoIds?: string[];
}): Promise<{ buffer: Buffer; photoId: string; title: string } | null> {
  if (!params.likenessConsentGranted) return null;
  const photos = getWorkspaceApprovedNonReleasePhotos(params.workspaceId);
  if (photos.length === 0) return null;

  const preferredSet = new Set((params.preferredPhotoIds || []).map((v) => String(v)));
  const ordered =
    preferredSet.size > 0
      ? [...photos.filter((p) => preferredSet.has(p.id)), ...photos.filter((p) => !preferredSet.has(p.id))]
      : photos;

  for (const p of ordered) {
    try {
      if (p.localPath && fs.existsSync(p.localPath)) {
        const buf = fs.readFileSync(p.localPath);
        const check = inspectCoverImageBuffer(buf);
        if (check.ok) {
          return { buffer: buf, photoId: p.id, title: p.title };
        }
      }
      if (p.objectKey && isObjectStorageConfigured()) {
        const obj = await getObjectBuffer({ key: p.objectKey });
        if (obj.ok && obj.buffer.length > 0) {
          const check = inspectCoverImageBuffer(obj.buffer);
          if (check.ok) {
            return { buffer: obj.buffer, photoId: p.id, title: p.title };
          }
        }
      }
    } catch {
      /* continue to next photo */
    }
  }
  return null;
}

export function getWorkspaceDailyAiUsageSummary(workspaceId: string): {
  dateUtc: string;
  usedRunsToday: number;
  dailyRunLimit: number;
  remainingRunsToday: number;
  estimatedCostTodayUsd: number;
  dailyCostCapUsd: number;
  totalEstimatedCostUsd: number;
  failureCountTotal: number;
  aiEnabled: boolean;
  textGenerationEnabled: boolean;
  imageGenerationEnabled: boolean;
} {
  const aiConfig = db.getContentStudioAiConfig();
  const dailyRunLimit = Number.isFinite(aiConfig.dailyRunLimitPerWorkspace)
    ? aiConfig.dailyRunLimitPerWorkspace
    : DAILY_AI_RUN_LIMIT_PER_WORKSPACE;
  const dailyCostCapUsd = Number.isFinite(aiConfig.dailyCostCapUsd)
    ? aiConfig.dailyCostCapUsd
    : DAILY_AI_COST_CAP_USD;

  const dateUtc = new Date().toISOString().slice(0, 10);
  const all = db.getArtistContentGenerationUsage(workspaceId);
  const validToday = all.filter(
    (u) =>
      u.kind !== "failure" &&
      u.providerId === "google_gemini" &&
      String(u.createdAt || "").slice(0, 10) === dateUtc
  );
  const estimatedCostTodayUsd = Number(
    validToday.reduce((sum, u) => sum + Number(u.estimatedCostUsd || 0), 0).toFixed(4)
  );
  const totalEstimatedCostUsd = Number(
    all
      .filter((u) => u.kind !== "failure")
      .reduce((sum, u) => sum + Number(u.estimatedCostUsd || 0), 0)
      .toFixed(4)
  );
  const usedRunsToday = validToday.length;
  return {
    dateUtc,
    usedRunsToday,
    dailyRunLimit,
    remainingRunsToday: Math.max(0, dailyRunLimit - usedRunsToday),
    estimatedCostTodayUsd,
    dailyCostCapUsd,
    totalEstimatedCostUsd,
    failureCountTotal: all.filter((u) => u.kind === "failure").length,
    aiEnabled: aiConfig.aiEnabled,
    textGenerationEnabled: aiConfig.textGenerationEnabled,
    imageGenerationEnabled: aiConfig.imageGenerationEnabled,
  };
}

function checkWorkspaceAiQuota(
  workspaceId: string,
  capability: "text" | "image" = "text"
): { ok: true } | { ok: false; status: number; code: string; error: string } {
  const summary = getWorkspaceDailyAiUsageSummary(workspaceId);
  if (!summary.aiEnabled) {
    return {
      ok: false,
      status: 403,
      code: "AI_STUDIO_DISABLED",
      error: "AI generation is currently disabled by Admin governance settings. Template Brain remains active.",
    };
  }
  if (capability === "text" && !summary.textGenerationEnabled) {
    return {
      ok: false,
      status: 403,
      code: "AI_TEXT_DISABLED",
      error: "AI text generation is paused in Admin governance settings. Deterministic briefs and Template Brain remain active.",
    };
  }
  if (capability === "image" && !summary.imageGenerationEnabled) {
    return {
      ok: false,
      status: 403,
      code: "AI_IMAGE_DISABLED",
      error: "AI image generation is paused in Admin governance settings. Template Brain and designer uploads remain active.",
    };
  }
  if (summary.usedRunsToday >= summary.dailyRunLimit) {
    return {
      ok: false,
      status: 429,
      code: "QUOTA_EXCEEDED",
      error: `Daily AI generation quota reached (${summary.usedRunsToday}/${summary.dailyRunLimit}). Template Brain and designer uploads remain available.`,
    };
  }
  if (summary.estimatedCostTodayUsd >= summary.dailyCostCapUsd) {
    return {
      ok: false,
      status: 429,
      code: "QUOTA_EXCEEDED",
      error: `Daily AI spend safeguard reached ($${summary.estimatedCostTodayUsd.toFixed(2)}/$${summary.dailyCostCapUsd.toFixed(2)}).`,
    };
  }
  return { ok: true };
}

function inferGoalAndPillarFromPrompt(
  prompt: string,
  explicitGoal?: ContentStudioGoal,
  explicitPillar?: ContentStudioPillarId
): { goal: ContentStudioGoal; pillarId: ContentStudioPillarId } {
  const lower = prompt.toLowerCase();

  let goal: ContentStudioGoal = explicitGoal && VALID_GOALS.has(explicitGoal) ? explicitGoal : "stay_visible";
  if (!explicitGoal || explicitGoal === "other" || explicitGoal === "stay_visible") {
    if (/introduce|new listener|who i am|bio|manifesto/.test(lower)) goal = "introduce_myself";
    else if (/older song|back catalog|catalog|archive|older track|revisit/.test(lower)) goal = "spotlight_catalog";
    else if (/story|journey|chapter|studio|wrote|behind/.test(lower)) goal = "share_story";
    else if (/reconnect|fan|comment|question|audience|poll/.test(lower)) goal = "grow_engagement";
    else if (/show|gig|live|appear|booking|concert/.test(lower)) goal = "promote_show_or_appearance";
    else if (/community|scene|collaborat|lagos|culture/.test(lower)) goal = "build_community";
  }

  let pillarId: ContentStudioPillarId =
    explicitPillar && VALID_PILLAR_IDS.has(explicitPillar) ? explicitPillar : "identity_story";
  if (!explicitPillar) {
    if (goal === "introduce_myself" || /identity|recognisable|recognizable|brand/.test(lower)) {
      pillarId = "identity_story";
    } else if (goal === "spotlight_catalog" || /older song|catalog|revisit|past release/.test(lower)) {
      pillarId = "catalog_discovery";
    } else if (goal === "grow_engagement" || /reconnect|question|conversation|reply/.test(lower)) {
      pillarId = "fan_engagement";
    } else if (/studio|writing|producer|session|beat|recording/.test(lower)) {
      pillarId = "behind_the_music";
    } else if (/throwback|first show|memory|milestone|anniversary/.test(lower)) {
      pillarId = "throwbacks_memories";
    } else if (goal === "promote_show_or_appearance" || /gig|stage|live/.test(lower)) {
      pillarId = "performance_career";
    } else if (goal === "build_community") {
      pillarId = "community_culture";
    } else if (/tip|craft|vocal|lesson|education/.test(lower)) {
      pillarId = "music_education";
    } else if (goal === "share_story") {
      pillarId = "behind_the_music";
    }
  }

  return { goal, pillarId };
}

function chooseVisualFamilyAntiRepetition(params: {
  workspaceId: string;
  pillarId: ContentStudioPillarId;
  requestedFamily?: ContentStudioVisualFamily;
  primaryGenre: string;
}): ContentStudioVisualFamily {
  if (params.requestedFamily && VALID_VISUAL_FAMILIES.has(params.requestedFamily)) {
    return params.requestedFamily;
  }

  const recentCounts: Record<string, number> = {};
  for (const item of db.getArtistContentItems(params.workspaceId).slice(0, 8)) {
    if (item.visualFamily) {
      recentCounts[item.visualFamily] = (recentCounts[item.visualFamily] || 0) + 1;
    }
  }
  for (const req of db.getArtistContentRequests(params.workspaceId).slice(0, 8)) {
    const f = req.structuredBrief?.visualFamily;
    if (f) recentCounts[f] = (recentCounts[f] || 0) + 1;
  }

  const pillarCandidates: Record<ContentStudioPillarId, ContentStudioVisualFamily[]> = {
    identity_story: ["editorial_luxury", "cinematic_portrait", "contemporary_experimental", "african_music_culture"],
    catalog_discovery: ["minimalist_music", "creative_collage", "editorial_luxury", "typography_led_promo"],
    fan_engagement: ["typography_led_promo", "brutalist_typography", "creative_collage", "minimalist_music"],
    artist_lifestyle: ["cinematic_portrait", "editorial_luxury", "contemporary_experimental", "african_music_culture"],
    behind_the_music: ["creative_collage", "minimalist_music", "contemporary_experimental", "cinematic_portrait"],
    music_education: ["typography_led_promo", "editorial_luxury", "minimalist_music", "brutalist_typography"],
    throwbacks_memories: ["creative_collage", "cinematic_portrait", "editorial_luxury", "contemporary_experimental"],
    community_culture: ["african_music_culture", "brutalist_typography", "typography_led_promo", "creative_collage"],
    performance_career: ["brutalist_typography", "typography_led_promo", "cinematic_portrait", "african_music_culture"],
  };

  const candidates = pillarCandidates[params.pillarId] || [
    "editorial_luxury",
    "cinematic_portrait",
    "minimalist_music",
    "contemporary_experimental",
    "typography_led_promo",
  ];
  if (/afro|amapiano|highlife|alté|alte|african/i.test(params.primaryGenre) && !recentCounts["african_music_culture"]) {
    return "african_music_culture";
  }

  return [...candidates].sort((a, b) => (recentCounts[a] || 0) - (recentCounts[b] || 0))[0];
}

function getGoalLabel(goal: ContentStudioGoal): string {
  return CONTENT_STUDIO_GOALS.find((g) => g.id === goal)?.label || "Stay consistently visible";
}

function getPillarLabel(pillarId: ContentStudioPillarId): string {
  return CONTENT_STUDIO_PILLARS.find((p) => p.id === pillarId)?.label || "Identity & Story";
}

function getApproachLabel(approach: ContentStudioProductionMethod): string {
  if (approach === "ADMIN_DESIGNED") return "Custom Designer Artwork";
  if (approach === "AI_ASSISTED") return "AI Concept & Direction Assist";
  return "Smart Studio Composition";
}

function buildDeterministicBrief(params: {
  context: ArtistPlannerContext;
  title: string;
  artistPrompt: string;
  goal?: ContentStudioGoal;
  pillarId?: ContentStudioPillarId;
  visualFamilyPreference?: ContentStudioVisualFamily;
  targetPlatforms: ContentStudioPlatform[];
  preferredAspectRatios: ArtistContentStudioAspectRatio[];
  approvedPhotos: ApprovedNonReleasePhoto[];
  likenessConsentGranted?: boolean;
  toneNotes?: string;
  captionContext?: ArtistCaptionIntelligenceContext;
}): ArtistContentStructuredBrief {
  const { goal, pillarId } = inferGoalAndPillarFromPrompt(
    `${params.title} ${params.artistPrompt}`,
    params.goal,
    params.pillarId
  );

  const captionContext =
    params.captionContext || extractArtistCaptionIntelligenceContext(db, params.context.workspaceId);

  const visualFamily = chooseVisualFamilyAntiRepetition({
    workspaceId: params.context.workspaceId,
    pillarId,
    requestedFamily: params.visualFamilyPreference,
    primaryGenre: params.context.primaryGenre,
  });

  const visualMeta = CONTENT_STUDIO_VISUAL_FAMILIES.find((v) => v.id === visualFamily)!;
  const hasPhoto = params.approvedPhotos.length > 0 && Boolean(params.likenessConsentGranted);
  const catalogTitle = params.context.catalogTitles[0];

  const ratio: ArtistContentStudioAspectRatio =
    params.preferredAspectRatios.find((r) => VALID_CONTENT_RATIOS.has(r)) ||
    (params.targetPlatforms.includes("whatsapp_status") || params.targetPlatforms.includes("tiktok") ? "9:16" : "4:5");

  const recommendedFormat: ContentStudioFormat =
    hasPhoto
      ? /series|story|journey|5|five|breakdown/i.test(params.artistPrompt)
        ? "carousel"
        : "photo_post"
      : /story|whatsapp|status/i.test(params.artistPrompt)
      ? "story_or_status"
      : /series|5|five/i.test(params.artistPrompt)
      ? "carousel"
      : "graphic_card";

  let proposedHeadline = cleanText(params.title, 70);
  if (proposedHeadline.length < 6) {
    proposedHeadline = `${params.context.artistName} · ${getPillarLabel(pillarId)}`;
  }

  let creativeConcept = "";
  const origin = params.context.location ? ` from ${params.context.location}` : "";
  const soundNote = captionContext.soundDescription
    ? cleanText(captionContext.soundDescription, 110)
    : "";
  const bioSnippet = captionContext.bioExcerpt ? cleanText(captionContext.bioExcerpt, 115) : "";
  const promptClean = cleanText(params.artistPrompt, 140);
  const existingItemCount = db.getArtistContentItems(params.context.workspaceId).length;
  const seed = existingItemCount + proposedHeadline.length;

  const candidateOptions: CaptionCandidateOption[] = [];

  if (pillarId === "catalog_discovery") {
    const songNote = catalogTitle
      ? `Center the story around "${catalogTitle}" — why it still reflects your ${params.context.primaryGenre} roots.`
      : "Highlight one previously released song by title once confirmed, sharing the feeling behind writing it.";
    creativeConcept = `${songNote} Present it through a ${visualMeta.label} composition framed for new and returning listeners without treating it as a new release rollout.`;
    if (catalogTitle) {
      candidateOptions.push(
        {
          structureId: "cat_revisit_story",
          styleTags: ["story", "identity"],
          caption: `Before what comes next, spend two minutes with "${catalogTitle}". Some songs shift meaning as life changes — which verse still hits closest for you?`,
          cta: "Drop the line that found you first",
        },
        {
          structureId: "cat_concise_callback",
          styleTags: ["concise", "direct"],
          caption: `"${catalogTitle}" remains a cornerstone in ${params.context.artistName}'s ${params.context.primaryGenre} catalog.${
            soundNote ? ` Built around ${soundNote}.` : ""
          }`,
          cta: "Queue up an older favorite",
        },
        {
          structureId: "cat_question_hook",
          styleTags: ["question"],
          caption: `Was "${catalogTitle}" your entry point into ${params.context.artistName}'s music, or did another record bring you here?`,
          cta: "Tell us where your listen started",
        }
      );
    } else {
      candidateOptions.push(
        {
          structureId: "cat_open_story",
          styleTags: ["story"],
          caption: `Opening the archive for ${params.context.artistName}: every earlier ${params.context.primaryGenre} record carries the memory of the room where it began.`,
          cta: "Name the song that introduced you",
        },
        {
          structureId: "cat_open_concise",
          styleTags: ["concise", "direct"],
          caption: `Catalog spotlight from ${params.context.artistName}${origin}. Revisit an earlier record while new sessions take shape.`,
          cta: "Comment your top catalog pick",
        }
      );
    }
  } else if (pillarId === "identity_story") {
    creativeConcept = `Establish an unmistakable visual signature for ${params.context.artistName}${origin} in ${params.context.primaryGenre}. Use disciplined ${visualMeta.label} hierarchy rather than noisy promotional clutter.`;
    candidateOptions.push(
      {
        structureId: "id_origin_narrative",
        styleTags: ["story", "identity"],
        caption: `${params.context.artistName}${origin}: ${
          bioSnippet || soundNote || `${params.context.primaryGenre} music shaped to linger long after the room goes quiet.`
        }`,
        cta: "Say hello & share your city",
      },
      {
        structureId: "id_direct_listener",
        styleTags: ["concise", "direct"],
        caption: `If ${params.context.artistName} just crossed your feed, here is the compass: ${
          soundNote || `unhurried ${params.context.primaryGenre} storytelling${origin}`
        }.`,
        cta: "Follow for the full creative chapter",
      },
      {
        structureId: "id_visual_world",
        styleTags: ["question", "identity"],
        caption: `What emotion comes to mind first when you step into ${params.context.artistName}'s ${
          captionContext.approvedIdentityDirection || params.context.primaryGenre
        } world? ${promptClean}.`,
        cta: "Describe the sound in three words",
      }
    );
  } else if (pillarId === "behind_the_music") {
    creativeConcept = `Document real songwriting and production craft notes from ${params.context.artistName} using a ${visualMeta.label} layout. Keep every detail strictly grounded in verified studio workflow.`;
    candidateOptions.push(
      {
        structureId: "btm_notebook_story",
        styleTags: ["story", "craft"],
        caption: `Opening the studio notebook on "${proposedHeadline}": ${
          soundNote || promptClean || `the quiet chord edits and vocal takes that shape ${params.context.primaryGenre} records.`
        }`,
        cta: "Ask a studio craft question",
      },
      {
        structureId: "btm_process_concise",
        styleTags: ["concise", "craft"],
        caption: `Rough voice memos vs. final pocket — how ${params.context.artistName} pieces together ${params.context.primaryGenre} arrangements from scratch.`,
        cta: "Which stage of writing fascinates you most?",
      },
      {
        structureId: "btm_dialogue",
        styleTags: ["question"],
        caption: `When you listen closely to ${params.context.artistName}, do you notice the lyric phrasing first or the low-end texture underneath it?`,
        cta: "Vote lyrics or production below",
      }
    );
  } else if (pillarId === "fan_engagement") {
    creativeConcept = `Turn "${cleanText(params.artistPrompt, 120)}" into a sharp, conversational prompt card using ${visualMeta.label} contrast so listeners pause and reply directly.`;
    candidateOptions.push(
      {
        structureId: "fan_checkin_direct",
        styleTags: ["question", "direct"],
        caption: `Honest listener check-in from ${params.context.artistName}: what mood are you carrying through this week, and what kind of track hits right?`,
        cta: "Reply in the comments",
      },
      {
        structureId: "fan_context_prompt",
        styleTags: ["story", "question"],
        caption: `Thinking through "${promptClean}" before heading back into studio sessions${origin}. Where does music meet your day right now?`,
        cta: "Drop your listening setting below",
      },
      {
        structureId: "fan_concise_prompt",
        styleTags: ["concise", "question"],
        caption: `Late-night headphones or morning drive speakers? Tell ${params.context.artistName} how you play ${params.context.primaryGenre} most.`,
        cta: "Pick your listening lane",
      }
    );
  } else {
    creativeConcept = `Translate "${promptClean}" into a focused ${visualMeta.label} post series rooted in ${params.context.artistName}'s ${params.context.primaryGenre} identity.`;
    candidateOptions.push(
      {
        structureId: "gen_presence_identity",
        styleTags: ["story", "identity"],
        caption: `${params.context.artistName} — ${promptClean}. Showing the craft between drops so the music carries real context when it lands.`,
        cta: "Stay connected with the journal",
      },
      {
        structureId: "gen_presence_concise",
        styleTags: ["concise", "direct"],
        caption: `Between studio takes${origin}: ${promptClean}.${soundNote ? ` ${soundNote}.` : ""}`,
        cta: "Bookmark this note",
      },
      {
        structureId: "gen_presence_question",
        styleTags: ["question"],
        caption: `Exploring "${proposedHeadline}" this week in ${params.context.primaryGenre}. What part of an artist's journey keeps you tuned in between releases?`,
        cta: "Share your perspective",
      }
    );
  }

  if (params.toneNotes) {
    creativeConcept = `${creativeConcept} Tone preference: ${cleanText(params.toneNotes, 120)}.`;
  }

  const selection = selectBestNonRepetitiveCaption({
    candidates: candidateOptions,
    previousCaptions: captionContext.recentCaptions,
    avoidTerms: captionContext.avoidRules,
    feedbackDirectives: captionContext.feedbackDirectives,
    preferredStartIndex: seed,
    maxChars: 340,
  });

  const captionDraft = selection.selected.caption;
  const ctaText = selection.selected.cta;
  const captionAlternatives = candidateOptions
    .filter((c) => c.structureId !== selection.selected.structureId)
    .map((c) => {
      const cleaned = scrubCaptionAvoidTerms(c.caption, captionContext.avoidRules);
      return `${cleaned} — ${c.cta}`.trim();
    })
    .slice(0, 2);

  const requiredArtistMaterials: string[] = [];
  const missingPrompts: string[] = [];
  if (params.approvedPhotos.length === 0) {
    requiredArtistMaterials.push("Approved artist portrait or studio photo (optional for typographic layout)");
    missingPrompts.push("No approved artist photo is on file yet—we can design bold typography now or wait if you want to upload a portrait.");
  } else if (!params.likenessConsentGranted) {
    requiredArtistMaterials.push("Likeness consent confirmation if you want your portrait composited on artwork");
    missingPrompts.push("Confirm likeness consent if you want your approved photo included in this visual.");
  }
  if (pillarId === "catalog_discovery" && params.context.catalogTitles.length === 0) {
    requiredArtistMaterials.push("Specific older song title and writing memory");
    missingPrompts.push("Tell us which older song title you want spotlighted so nothing is guessed.");
  }
  if (!params.context.hasBio) {
    requiredArtistMaterials.push("Short 2-sentence artist story or background note");
  }
  if (requiredArtistMaterials.length === 0) {
    requiredArtistMaterials.push("No extra assets blocked — verified Artist DNA is ready for production");
  }

  const platformSuitability = params.targetPlatforms.map((platId) => {
    const meta = CONTENT_STUDIO_PLATFORMS.find((p) => p.id === platId);
    const label = meta?.label || platId;
    const suitabilityNote =
      platId === "instagram"
        ? "4:5 portrait maximizes feed height; pair with clean conversational caption."
        : platId === "whatsapp_status" || platId === "tiktok"
        ? "Export in 9:16 vertical framing with top/bottom safe margins."
        : "Use 1:1 or 4:5 high-contrast card with clear hook in line one.";
    return { platform: platId, label, suitabilityNote };
  });

  const approach: ContentStudioProductionMethod = hasPhoto ? "SMART_TEMPLATE" : "SMART_TEMPLATE";

  const hashGenre = params.context.primaryGenre.toLowerCase().replace(/[^a-z0-9]/g, "") || "independentmusic";
  const hashName = params.context.artistName.toLowerCase().replace(/[^a-z0-9]/g, "") || "artist";
  const hashCity = params.context.location
    ? `#${params.context.location.split(",")[0].toLowerCase().replace(/[^a-z0-9]/g, "")}`
    : "";
  const pillarHashtagPool: Record<string, string[]> = {
    catalog_discovery: ["#CatalogSpotlight", "#StoryBehindTheSong", "#DeepCuts"],
    identity_story: ["#ArtistWorld", "#SonicIdentity", "#SoundAndVision"],
    behind_the_music: ["#StudioNotebook", "#SongwritingCraft", "#InSession"],
    fan_engagement: ["#ListenerCheckIn", "#CommunityThread", "#NowSpinning"],
    evergreen_storytelling: ["#CreativeJournal", "#BetweenDrops", "#StudioNotes"],
  };
  const pool = pillarHashtagPool[pillarId] || ["#IndependentArtist", "#StudioJournal"];
  const pickedPillarTags = [
    pool[seed % pool.length],
    pool[(seed + 1) % pool.length],
  ];
  const hashtags = Array.from(
    new Set(
      [
        `#${hashName}`,
        `#${hashGenre}`,
        ...(hashCity.length > 2 ? [hashCity] : []),
        ...pickedPillarTags,
      ].filter((h) => h.length > 2)
    )
  ).slice(0, 5);

  return {
    objective: goal,
    objectiveLabel: getGoalLabel(goal),
    pillarId,
    pillarLabel: getPillarLabel(pillarId),
    creativeConcept,
    proposedHeadline,
    captionDraft,
    captionAlternatives,
    ctaText,
    hashtags,
    visualDirection: `${visualMeta.label}: ${visualMeta.description}`,
    visualFamily,
    recommendedFormat,
    targetAspectRatio: ratio,
    platformSuitability,
    requiredArtistMaterials,
    missingMaterialsPrompt: missingPrompts.length > 0 ? missingPrompts.join(" ") : null,
    recommendedProductionApproach: approach,
    recommendedProductionApproachLabel: getApproachLabel(approach),
    generatedAt: new Date().toISOString(),
  };
}

const BRIEF_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: [
    "objective",
    "pillarId",
    "creativeConcept",
    "proposedHeadline",
    "captionDraft",
    "captionAlternatives",
    "ctaText",
    "hashtags",
    "visualDirection",
    "visualFamily",
    "recommendedFormat",
    "targetAspectRatio",
    "platformSuitabilityNotes",
    "requiredArtistMaterials",
    "missingMaterialsPrompt",
    "recommendedProductionApproach",
  ],
  properties: {
    objective: { type: "string" },
    pillarId: { type: "string" },
    creativeConcept: { type: "string" },
    proposedHeadline: { type: "string" },
    captionDraft: { type: "string" },
    captionAlternatives: { type: "array", items: { type: "string" } },
    ctaText: { type: "string" },
    hashtags: { type: "array", items: { type: "string" } },
    visualDirection: { type: "string" },
    visualFamily: { type: "string" },
    recommendedFormat: { type: "string" },
    targetAspectRatio: { type: "string" },
    platformSuitabilityNotes: {
      type: "array",
      items: {
        type: "object",
        required: ["platform", "suitabilityNote"],
        properties: {
          platform: { type: "string" },
          suitabilityNote: { type: "string" },
        },
      },
    },
    requiredArtistMaterials: { type: "array", items: { type: "string" } },
    missingMaterialsPrompt: { type: "string" },
    recommendedProductionApproach: { type: "string" },
  },
};

export interface BriefGenerationOutcome {
  ok: true;
  brief: ArtistContentStructuredBrief;
  source: "ai_gemini" | "ai_openai" | "deterministic_fallback";
  provider?: "google_gemini" | "openai";
  modelUsed: string;
  inputTokens: number;
  outputTokens: number;
  estimatedCostUsd: number;
  fallbackReason?: string;
}

export interface BriefGenerationFailure {
  ok: false;
  status: number;
  code: string;
  error: string;
}

export async function generateStructuredContentBrief(params: {
  workspaceId: string;
  userId: string;
  title: string;
  artistPrompt: string;
  goal?: ContentStudioGoal;
  pillarId?: ContentStudioPillarId;
  visualFamilyPreference?: ContentStudioVisualFamily;
  targetPlatforms: ContentStudioPlatform[];
  preferredAspectRatios: ArtistContentStudioAspectRatio[];
  likenessConsentGranted?: boolean;
  toneNotes?: string;
  requireLiveAi?: boolean;
  requestId?: string;
}): Promise<BriefGenerationOutcome | BriefGenerationFailure> {
  const context = collectArtistPlannerContext(params.workspaceId);
  const captionContext = extractArtistCaptionIntelligenceContext(db, params.workspaceId);
  const brainContext = resolveCreativeBrainContext({ workspaceId: params.workspaceId });
  const approvedPhotos = getWorkspaceApprovedNonReleasePhotos(params.workspaceId);
  const effectiveVisualFamilyPreference =
    params.visualFamilyPreference ||
    (brainContext.identityState === "approved" && brainContext.preferredVisualFamilies.length > 0
      ? brainContext.preferredVisualFamilies[0]
      : undefined);
  const fallbackBrief = buildDeterministicBrief({
    context,
    title: params.title,
    artistPrompt: params.artistPrompt,
    goal: params.goal,
    pillarId: params.pillarId,
    visualFamilyPreference: effectiveVisualFamilyPreference,
    targetPlatforms: params.targetPlatforms,
    preferredAspectRatios: params.preferredAspectRatios,
    approvedPhotos,
    likenessConsentGranted: params.likenessConsentGranted,
    toneNotes: params.toneNotes,
    captionContext,
  });

  const quota = checkWorkspaceAiQuota(params.workspaceId, "text");
  const geminiSummary = getGeminiProviderSummary();
  const canTryAi = Boolean(textGenHookForTesting || geminiSummary.configured);

  if (!canTryAi || !quota.ok) {
    const quotaFail = !quota.ok ? (quota as { ok: false; status: number; code: string; error: string }) : null;
    if (params.requireLiveAi) {
      const errMsg = quotaFail
        ? quotaFail.error
        : "AI brief generation is unavailable because GEMINI_API_KEY is not configured on the server.";
      db.createArtistContentGenerationUsage({
        workspaceId: params.workspaceId,
        userId: params.userId,
        requestId: params.requestId,
        kind: "failure",
        providerId: "google_gemini",
        model: getGeminiTextModel(),
        estimatedCostUsd: 0,
        errorCode: quotaFail ? quotaFail.code : "PROVIDER_UNCONFIGURED",
        errorMessage: errMsg,
      });
      return {
        ok: false,
        status: quotaFail ? quotaFail.status : 503,
        code: quotaFail ? quotaFail.code : "PROVIDER_UNCONFIGURED",
        error: errMsg,
      };
    }
    return {
      ok: true,
      brief: fallbackBrief,
      source: "deterministic_fallback",
      modelUsed: "keedohub_deterministic_brief_v1",
      inputTokens: 0,
      outputTokens: 0,
      estimatedCostUsd: 0,
      fallbackReason: quotaFail ? quotaFail.error : "GEMINI_API_KEY_NOT_CONFIGURED",
    };
  }

  const systemInstruction = [
    "You are KeedoHub's coordinated Content Production Team (Creative Director, Content Strategist, Content Producer, and Artwork Assistant) supporting independent music artists BETWEEN music releases.",
    "STRICT TRUTH & ZERO-FABRICATION RULES:",
    "- NEVER invent concerts, tours, awards, stream counts, chart positions, press quotes, collaborations, or fake personal stories.",
    "- Ground every concept strictly in the verified Artist DNA and artist prompt provided.",
    "- If information (like an older song title or personal story detail) is needed and missing, explicitly ask for it in `missingMaterialsPrompt` instead of guessing.",
    "- Keep Release Campaign Kits completely separate; do NOT frame this as a new release drop campaign.",
    `- Choose pillarId from: ${Array.from(VALID_PILLAR_IDS).join(", ")}.`,
    `- Choose objective from: ${Array.from(VALID_GOALS).join(", ")}.`,
    `- Choose visualFamily from: ${Array.from(VALID_VISUAL_FAMILIES).join(", ")}.`,
    `- Choose recommendedFormat from: photo_post, carousel, short_video_script, story_or_status, text_prompt, graphic_card.`,
    `- Choose targetAspectRatio from: 1:1, 4:5, 9:16.`,
    `- Choose recommendedProductionApproach from: ADMIN_DESIGNED, AI_ASSISTED, SMART_TEMPLATE.`,
  ].join("\n");

  const inputPayload = JSON.stringify({
    artistDna: {
      artistName: context.artistName,
      primaryGenre: context.primaryGenre,
      subgenres: context.subgenres,
      location: context.location || null,
      hasBio: context.hasBio,
      bioPreview: context.bioPreview || null,
      moodKeywords: context.moodKeywords,
      catalogTitlesReadOnly: context.catalogTitles,
      approvedPhotosCount: approvedPhotos.length,
      likenessConsentGranted: Boolean(params.likenessConsentGranted),
      creativeIdentityState: brainContext.identityState,
      ...(brainContext.identityState === "approved"
        ? {
            approvedCreativeIdentity: {
              versionNumber: brainContext.approvedIdentityVersionNumber,
              directionName: brainContext.approvedIdentityDirectionName,
              preferredVisualFamilies: brainContext.preferredVisualFamilies,
              photographyTreatment: brainContext.photographyTreatment || null,
              imageryRules: brainContext.imageryRules,
              compositionRules: brainContext.compositionRules,
              avoidRules: brainContext.avoidRules,
            },
          }
        : {}),
    },
    request: {
      title: params.title,
      artistPrompt: params.artistPrompt,
      preferredGoal: params.goal || null,
      preferredPillar: params.pillarId || null,
      visualFamilyPreference: effectiveVisualFamilyPreference || null,
      targetPlatforms: params.targetPlatforms,
      preferredAspectRatios: params.preferredAspectRatios,
      toneNotes: params.toneNotes || null,
    },
    antiRepetitionRecentPillars: context.recentPillarCounts,
    suggestedVisualFamily: fallbackBrief.visualFamily,
    captionIntelligence: {
      voiceTraits: captionContext.voiceTraits,
      soundDescription: captionContext.soundDescription || null,
      avoidRules: captionContext.avoidRules,
      feedbackDirectives: captionContext.feedbackDirectives,
      recentCaptionsToAvoidRepeating: captionContext.recentCaptions.slice(0, 8),
    },
  });

  const aiRes = textGenHookForTesting
    ? await textGenHookForTesting({
        systemInstruction,
        input: inputPayload,
        schema: BRIEF_JSON_SCHEMA,
      })
    : await generateGeminiStructuredJson<Record<string, any>>({
        taskId: "content_producer_brief",
        workspaceId: params.workspaceId,
        systemInstruction,
        input: inputPayload,
        schema: BRIEF_JSON_SCHEMA,
        timeoutMs: 25_000,
        maxRetries: 1,
      });

  if (!aiRes.ok) {
    const aiFail = aiRes as { ok: false; code: string; error: string; artistSafeMessage?: string; status: number };
    db.createArtistContentGenerationUsage({
      workspaceId: params.workspaceId,
      userId: params.userId,
      requestId: params.requestId,
      kind: "failure",
      providerId: "google_gemini",
      model: getGeminiTextModel(),
      estimatedCostUsd: 0,
      errorCode: aiFail.code,
      errorMessage: aiFail.error,
    });
    if (params.requireLiveAi) {
      return {
        ok: false,
        status: aiFail.status || 502,
        code: aiFail.code,
        error: aiFail.artistSafeMessage || aiFail.error,
      };
    }
    return {
      ok: true,
      brief: fallbackBrief,
      source: "deterministic_fallback",
      modelUsed: "keedohub_deterministic_brief_v1",
      inputTokens: 0,
      outputTokens: 0,
      estimatedCostUsd: 0,
      fallbackReason: aiFail.artistSafeMessage || aiFail.error,
    };
  }

  const d = aiRes.data || {};
  const pillarId = VALID_PILLAR_IDS.has(d.pillarId) ? (d.pillarId as ContentStudioPillarId) : fallbackBrief.pillarId;
  const objective = VALID_GOALS.has(d.objective) ? (d.objective as ContentStudioGoal) : fallbackBrief.objective;
  const visualFamily = VALID_VISUAL_FAMILIES.has(d.visualFamily)
    ? (d.visualFamily as ContentStudioVisualFamily)
    : fallbackBrief.visualFamily;
  const targetAspectRatio = VALID_CONTENT_RATIOS.has(d.targetAspectRatio)
    ? (d.targetAspectRatio as ArtistContentStudioAspectRatio)
    : fallbackBrief.targetAspectRatio;
  const recommendedApproach: ContentStudioProductionMethod =
    d.recommendedProductionApproach === "ADMIN_DESIGNED" ||
    d.recommendedProductionApproach === "AI_ASSISTED" ||
    d.recommendedProductionApproach === "SMART_TEMPLATE"
      ? d.recommendedProductionApproach
      : fallbackBrief.recommendedProductionApproach;
  const recommendedFormat: ContentStudioFormat =
    d.recommendedFormat === "photo_post" ||
    d.recommendedFormat === "carousel" ||
    d.recommendedFormat === "short_video_script" ||
    d.recommendedFormat === "story_or_status" ||
    d.recommendedFormat === "text_prompt" ||
    d.recommendedFormat === "graphic_card"
      ? d.recommendedFormat
      : fallbackBrief.recommendedFormat;

  const noteMap = new Map<string, string>();
  if (Array.isArray(d.platformSuitabilityNotes)) {
    for (const row of d.platformSuitabilityNotes) {
      if (row?.platform && row?.suitabilityNote) {
        noteMap.set(String(row.platform), cleanText(row.suitabilityNote, 180));
      }
    }
  }

  const aiDraftScrubbed = scrubCaptionAvoidTerms(
    cleanText(d.captionDraft, 1200) || fallbackBrief.captionDraft,
    captionContext.avoidRules
  );
  const aiSim = computeCaptionSimilarity(aiDraftScrubbed, captionContext.recentCaptions);
  const finalCaptionDraft =
    aiSim.openerCollision || aiSim.maxSimilarity >= 0.72 ? fallbackBrief.captionDraft : aiDraftScrubbed;

  const mergedBrief: ArtistContentStructuredBrief = {
    objective,
    objectiveLabel: getGoalLabel(objective),
    pillarId,
    pillarLabel: getPillarLabel(pillarId),
    creativeConcept: cleanText(d.creativeConcept, 700) || fallbackBrief.creativeConcept,
    proposedHeadline: cleanText(d.proposedHeadline, 90) || fallbackBrief.proposedHeadline,
    captionDraft: finalCaptionDraft,
    captionAlternatives: Array.isArray(d.captionAlternatives)
      ? d.captionAlternatives
          .map((x: unknown) => scrubCaptionAvoidTerms(cleanText(x, 600), captionContext.avoidRules))
          .filter(Boolean)
          .slice(0, 3)
      : fallbackBrief.captionAlternatives,
    ctaText: scrubCaptionAvoidTerms(cleanText(d.ctaText, 90), captionContext.avoidRules) || fallbackBrief.ctaText,
    hashtags: Array.isArray(d.hashtags)
      ? d.hashtags.map((h: unknown) => cleanText(h, 40)).filter(Boolean).slice(0, 8)
      : fallbackBrief.hashtags,
    visualDirection: cleanText(d.visualDirection, 320) || fallbackBrief.visualDirection,
    visualFamily,
    recommendedFormat,
    targetAspectRatio,
    platformSuitability: params.targetPlatforms.map((platId) => {
      const meta = CONTENT_STUDIO_PLATFORMS.find((p) => p.id === platId);
      const fallbackRow = fallbackBrief.platformSuitability.find((p) => p.platform === platId);
      return {
        platform: platId,
        label: meta?.label || platId,
        suitabilityNote: noteMap.get(platId) || fallbackRow?.suitabilityNote || "Adapt framing cleanly for channel.",
      };
    }),
    requiredArtistMaterials: Array.isArray(d.requiredArtistMaterials) && d.requiredArtistMaterials.length > 0
      ? d.requiredArtistMaterials.map((m: unknown) => cleanText(m, 140)).filter(Boolean).slice(0, 6)
      : fallbackBrief.requiredArtistMaterials,
    missingMaterialsPrompt: cleanText(d.missingMaterialsPrompt, 260) || fallbackBrief.missingMaterialsPrompt || null,
    recommendedProductionApproach: recommendedApproach,
    recommendedProductionApproachLabel: getApproachLabel(recommendedApproach),
    generatedAt: new Date().toISOString(),
  };

  const estimatedCostUsd = estimateBriefCostUsd(aiRes.estimatedInputTokens, aiRes.estimatedOutputTokens);

  const resolvedProvider: "google_gemini" | "openai" =
    (aiRes as { provider?: string }).provider === "openai" ? "openai" : "google_gemini";
  return {
    ok: true,
    brief: mergedBrief,
    source: resolvedProvider === "openai" ? "ai_openai" : "ai_gemini",
    provider: resolvedProvider,
    modelUsed: aiRes.model,
    inputTokens: aiRes.estimatedInputTokens,
    outputTokens: aiRes.estimatedOutputTokens,
    estimatedCostUsd,
  };
}

export async function generateAiCopyForItem(params: {
  workspaceId: string;
  userId: string;
  contentItemId: string;
  title: string;
  conceptSummary: string;
  pillarId: ContentStudioPillarId;
  visualFamily: ContentStudioVisualFamily;
  targetPlatforms: ContentStudioPlatform[];
  revisionNote?: string;
}): Promise<
  | {
      ok: true;
      headline: string;
      conceptSummary: string;
      captionDraft: string;
      captionAlternatives: string[];
      ctaText: string;
      hashtags: string[];
      visualDirectionNote: string;
      modelUsed: string;
      provider?: "google_gemini" | "openai";
      inputTokens: number;
      outputTokens: number;
      estimatedCostUsd: number;
    }
  | { ok: false; status: number; code: string; error: string }
> {
  const quota = checkWorkspaceAiQuota(params.workspaceId, "text");
  if (!quota.ok) {
    const quotaFail = quota as { ok: false; status: number; code: string; error: string };
    db.createArtistContentGenerationUsage({
      workspaceId: params.workspaceId,
      userId: params.userId,
      contentItemId: params.contentItemId,
      kind: "failure",
      providerId: "google_gemini",
      model: getGeminiTextModel(),
      estimatedCostUsd: 0,
      errorCode: quotaFail.code,
      errorMessage: quotaFail.error,
    });
    return { ok: false, status: quotaFail.status, code: quotaFail.code, error: quotaFail.error };
  }

  const context = collectArtistPlannerContext(params.workspaceId);
  const captionContext = extractArtistCaptionIntelligenceContext(db, params.workspaceId);
  const schema = {
    type: "object",
    additionalProperties: false,
    required: [
      "headline",
      "conceptSummary",
      "captionDraft",
      "captionAlternatives",
      "ctaText",
      "hashtags",
      "visualDirectionNote",
    ],
    properties: {
      headline: { type: "string" },
      conceptSummary: { type: "string" },
      captionDraft: { type: "string" },
      captionAlternatives: { type: "array", items: { type: "string" } },
      ctaText: { type: "string" },
      hashtags: { type: "array", items: { type: "string" } },
      visualDirectionNote: { type: "string" },
    },
  };

  const systemInstruction = [
    "You are KeedoHub's Artist Content Producer refining a non-release artist post.",
    "ZERO FABRICATION: never invent tour dates, streaming stats, awards, press quotes, or fake memories.",
    "Write concise, human artist captions aligned with the artist's voice traits, approved identity, avoid rules, and feedback history without repeating prior openers or CTAs.",
  ].join("\n");

  const input = JSON.stringify({
    artistName: context.artistName,
    primaryGenre: context.primaryGenre,
    location: context.location || null,
    bioPreview: context.bioPreview || null,
    soundDescription: captionContext.soundDescription || null,
    approvedIdentityDirection: captionContext.approvedIdentityDirection || null,
    voiceTraits: captionContext.voiceTraits,
    avoidRules: captionContext.avoidRules,
    feedbackDirectives: captionContext.feedbackDirectives,
    recentCaptionsToAvoidRepeating: captionContext.recentCaptions.slice(0, 8),
    catalogTitlesReadOnly: context.catalogTitles,
    item: {
      title: params.title,
      conceptSummary: params.conceptSummary,
      pillarId: params.pillarId,
      visualFamily: params.visualFamily,
      targetPlatforms: params.targetPlatforms,
      revisionNote: params.revisionNote || null,
    },
  });

  const aiRes = textGenHookForTesting
    ? await textGenHookForTesting({ systemInstruction, input, schema })
    : await generateGeminiStructuredJson<Record<string, any>>({
        taskId: "content_producer_copy",
        workspaceId: params.workspaceId,
        systemInstruction,
        input,
        schema,
        timeoutMs: 25_000,
        maxRetries: 1,
      });

  if (!aiRes.ok) {
    const aiFail = aiRes as { ok: false; code: string; error: string; artistSafeMessage?: string; status: number };
    db.createArtistContentGenerationUsage({
      workspaceId: params.workspaceId,
      userId: params.userId,
      contentItemId: params.contentItemId,
      kind: "failure",
      providerId: "google_gemini",
      model: getGeminiTextModel(),
      estimatedCostUsd: 0,
      errorCode: aiFail.code,
      errorMessage: aiFail.error,
    });
    return {
      ok: false,
      status: aiFail.status || 502,
      code: aiFail.code,
      error: aiFail.artistSafeMessage || aiFail.error,
    };
  }

  const d = aiRes.data || {};
  const estimatedCostUsd = estimateBriefCostUsd(aiRes.estimatedInputTokens, aiRes.estimatedOutputTokens);
  const resolvedProvider: "google_gemini" | "openai" =
    (aiRes as { provider?: string }).provider === "openai" ? "openai" : "google_gemini";
  return {
    ok: true,
    headline: cleanText(d.headline, 90) || params.title,
    conceptSummary: cleanText(d.conceptSummary, 700) || params.conceptSummary,
    captionDraft:
      scrubCaptionAvoidTerms(cleanText(d.captionDraft, 1200) || params.conceptSummary, captionContext.avoidRules) ||
      params.conceptSummary,
    captionAlternatives: Array.isArray(d.captionAlternatives)
      ? d.captionAlternatives
          .map((x: unknown) => scrubCaptionAvoidTerms(cleanText(x, 600), captionContext.avoidRules))
          .filter(Boolean)
          .slice(0, 3)
      : [],
    ctaText: scrubCaptionAvoidTerms(cleanText(d.ctaText, 90), captionContext.avoidRules) || "Reply below",
    hashtags: Array.isArray(d.hashtags)
      ? d.hashtags.map((h: unknown) => cleanText(h, 40)).filter(Boolean).slice(0, 8)
      : [],
    visualDirectionNote: cleanText(d.visualDirectionNote, 280) || "",
    modelUsed: aiRes.model,
    provider: resolvedProvider,
    inputTokens: aiRes.estimatedInputTokens,
    outputTokens: aiRes.estimatedOutputTokens,
    estimatedCostUsd,
  };
}

export async function generateAiContentImageForItem(params: {
  workspaceId: string;
  userId: string;
  contentItemId: string;
  title: string;
  conceptSummary: string;
  visualFamily: ContentStudioVisualFamily;
  aspectRatio: ArtistContentStudioAspectRatio;
  likenessConsentGranted?: boolean;
  customArtDirectionPrompt?: string;
}): Promise<
  | {
      ok: true;
      buffer: Buffer;
      mimeType: "image/png" | "image/jpeg" | "image/webp";
      ext: ".png" | ".jpg" | ".webp";
      width: number;
      height: number;
      sha256: string;
      modelUsed: string;
      estimatedCostUsd: number;
    }
  | { ok: false; status: number; code: string; error: string }
> {
  const quota = checkWorkspaceAiQuota(params.workspaceId, "image");
  if (!quota.ok) {
    const quotaFail = quota as { ok: false; status: number; code: string; error: string };
    db.createArtistContentGenerationUsage({
      workspaceId: params.workspaceId,
      userId: params.userId,
      contentItemId: params.contentItemId,
      kind: "failure",
      providerId: "google_gemini",
      model: getGeminiImageModel(),
      estimatedCostUsd: 0,
      errorCode: quotaFail.code,
      errorMessage: quotaFail.error,
    });
    return { ok: false, status: quotaFail.status, code: quotaFail.code, error: quotaFail.error };
  }

  const aiConfig = db.getContentStudioAiConfig();
  const context = collectArtistPlannerContext(params.workspaceId);
  const dna = (db.getArtistDNA(params.workspaceId) || {}) as Record<string, any>;
  const approvedVi = getApprovedCreativeIdentity(dna);
  const palette = approvedVi?.colorPalette || {};
  const visualMeta = CONTENT_STUDIO_VISUAL_FAMILIES.find((v) => v.id === params.visualFamily);

  const likenessRule = params.likenessConsentGranted
    ? "Do not fabricate fake live stage crowds or fictional celebrity collaborations."
    : "STRICT LIKENESS SAFETY: Do NOT generate a human face, portrait likeness, or deceptive concert photograph. Create editorial still-life, studio atmosphere, architectural texture, or symbolic typography-ready artwork.";

  const identityLine = approvedVi
    ? buildCreativeIdentityGuidanceSummary(approvedVi)
    : "Creative Identity approval is pending — derive color palette and visual direction organically from the artist's genre and concept without imposing KeedoHub corporate branding.";
  const colorLine = approvedVi?.colorPalette
    ? `Color mood: primary ${palette.primary || "#27272A"}, background ${palette.canvas || palette.background || "#0B0B0E"}, accent ${palette.accent || "#F4EFE6"}.`
    : "";
  const prompt = [
    `Create contemporary editorial music visual art for independent artist "${context.artistName}" (${context.primaryGenre}).`,
    `Visual Direction: ${visualMeta?.label || params.visualFamily} — ${visualMeta?.description || ""}`,
    identityLine,
    `Subject & Concept: ${cleanText(params.customArtDirectionPrompt || params.conceptSummary || params.title, 420)}.`,
    colorLine,
    `Format aspect ratio: ${params.aspectRatio}.`,
    likenessRule,
    "Clean gallery-grade execution, no distorted text, no watermarks.",
  ]
    .filter(Boolean)
    .join("\n");

  const imgRes = imageGenHookForTesting
    ? await imageGenHookForTesting({ prompt, aspectRatio: params.aspectRatio })
    : await generateGeminiCoverArtwork({
        prompt,
        aspectRatio: params.aspectRatio,
        ...(aiConfig.allowedImageModel ? { modelOverride: aiConfig.allowedImageModel } : {}),
      });

  if (!imgRes.ok) {
    const imgFail = imgRes as {
      ok: false;
      configured: boolean;
      code?: string;
      status?: number;
      error: string;
    };
    const code =
      imgFail.code ||
      (imgFail.configured ? "IMAGE_GENERATION_FAILED" : "PROVIDER_UNCONFIGURED");
    const status =
      imgFail.status ||
      (code === "QUOTA_EXCEEDED"
        ? 429
        : code === "MODEL_UNAVAILABLE" || code === "PROVIDER_UNCONFIGURED" || code === "PROVIDER_AUTH_FAILED"
        ? 503
        : code === "PROVIDER_TIMEOUT"
        ? 504
        : imgFail.configured
        ? 502
        : 503);
    db.createArtistContentGenerationUsage({
      workspaceId: params.workspaceId,
      userId: params.userId,
      contentItemId: params.contentItemId,
      kind: "failure",
      providerId: "google_gemini",
      model: aiConfig.allowedImageModel || getGeminiImageModel(),
      estimatedCostUsd: 0,
      errorCode: code,
      errorMessage: imgFail.error,
    });
    return {
      ok: false,
      status,
      code,
      error: imgFail.error,
    };
  }

  const inspected = inspectCoverImageBuffer(imgRes.buffer, { declaredMime: imgRes.mimeType });
  if (!inspected.ok || !inspected.width || !inspected.height || !inspected.ext || !inspected.mimeType) {
    const err = inspected.technicalErrors[0] || "Generated image buffer failed safety and dimension inspection.";
    db.createArtistContentGenerationUsage({
      workspaceId: params.workspaceId,
      userId: params.userId,
      contentItemId: params.contentItemId,
      kind: "failure",
      providerId: "google_gemini",
      model: imgRes.model,
      estimatedCostUsd: 0,
      errorCode: "INVALID_GENERATED_IMAGE",
      errorMessage: err,
    });
    return {
      ok: false,
      status: 502,
      code: "INVALID_GENERATED_IMAGE",
      error: err,
    };
  }

  return {
    ok: true,
    buffer: imgRes.buffer,
    mimeType: inspected.mimeType,
    ext: inspected.ext,
    width: inspected.width,
    height: inspected.height,
    sha256: inspected.sha256 || crypto.createHash("sha256").update(imgRes.buffer).digest("hex"),
    modelUsed: imgRes.model,
    estimatedCostUsd: AI_IMAGE_ESTIMATED_COST_USD,
  };
}

export function applyBriefToNewRequestDefaults(request: ArtistContentRequestRecord, brief: ArtistContentStructuredBrief) {
  return {
    pillarId: request.pillarId || brief.pillarId,
    visualFamilyPreference: request.visualFamilyPreference || brief.visualFamily,
  };
}
