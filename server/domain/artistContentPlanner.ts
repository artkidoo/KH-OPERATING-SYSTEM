import crypto from "node:crypto";
import { db } from "../db";
import { getApprovedCreativeIdentity } from "./creativeIdentityGovernance";
import type {
  ArtistContentPlanRecord,
  ArtistContentPlanSlot,
  ArtistContentStudioAspectRatio,
  ContentStudioFormat,
  ContentStudioGoal,
  ContentStudioPillarId,
  ContentStudioPlatform,
} from "../../src/types";

export const VALID_CONTENT_FORMATS = new Set<ContentStudioFormat>([
  "photo_post",
  "carousel",
  "short_video_script",
  "story_or_status",
  "text_prompt",
  "graphic_card",
]);

export const CONTENT_FORMAT_LABELS: Record<ContentStudioFormat, string> = {
  photo_post: "Photo Post",
  carousel: "Carousel Slides",
  short_video_script: "Short Video Idea",
  story_or_status: "Story / Status",
  text_prompt: "Text Prompt",
  graphic_card: "Graphic Card",
};

export interface ArtistPlannerContext {
  workspaceId: string;
  artistName: string;
  hasExplicitStageName: boolean;
  primaryGenre: string;
  hasExplicitGenre: boolean;
  subgenres: string[];
  location: string;
  hasBio: boolean;
  bioPreview: string;
  moodKeywords: string[];
  approvedPhotosCount: number;
  hasAvatarPhoto: boolean;
  /** Strictly read-only display titles from existing releases; never linked via foreign key. */
  catalogTitles: string[];
  recentPillarCounts: Record<string, number>;
  savedStudioCount: number;
  missingFields: Array<{ field: string; label: string; suggestion: string }>;
}

interface CandidateSlotBlueprint {
  pillarId: ContentStudioPillarId;
  objective: ContentStudioGoal;
  formatWithPhoto: ContentStudioFormat;
  formatWithoutPhoto: ContentStudioFormat;
  ratio: ArtistContentStudioAspectRatio;
  platforms: ContentStudioPlatform[];
  buildTitle: (ctx: ArtistPlannerContext, variant: number) => string;
  buildConcept: (ctx: ArtistPlannerContext, variant: number) => string;
  buildWhy: (ctx: ArtistPlannerContext, hasPhoto: boolean) => string;
  buildSignals: (ctx: ArtistPlannerContext, hasPhoto: boolean) => string[];
  buildMissingPrompt: (ctx: ArtistPlannerContext) => string | null;
}

const WEEKDAY_TEMPLATES: Record<number, number[]> = {
  3: [1, 3, 5],
  4: [1, 2, 4, 6],
  5: [1, 2, 3, 5, 6],
};

function cleanShort(value: unknown, max = 120): string {
  return String(value ?? "")
    .replace(/[\x00-\x1F\x7F]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

function stableHash(seed: string): number {
  const digest = crypto.createHash("sha256").update(seed).digest();
  return digest.readUInt32BE(0);
}

export function getMondayIsoDate(input?: string | Date): string {
  const base =
    typeof input === "string" && /^\d{4}-\d{2}-\d{2}$/.test(input.trim())
      ? new Date(`${input.trim()}T12:00:00Z`)
      : input instanceof Date
      ? new Date(Date.UTC(input.getUTCFullYear(), input.getUTCMonth(), input.getUTCDate(), 12))
      : new Date();
  const day = base.getUTCDay(); // 0 = Sun, 1 = Mon ... 6 = Sat
  const diffToMonday = day === 0 ? -6 : 1 - day;
  base.setUTCDate(base.getUTCDate() + diffToMonday);
  return base.toISOString().slice(0, 10);
}

export function addDaysIso(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * Collects verified, real workspace facts for grounded content planning.
 * Never fabricates streams, press quotes, achievements, events, or personal stories.
 */
export function collectArtistPlannerContext(workspaceId: string): ArtistPlannerContext {
  const ws = db.getWorkspaceById(workspaceId);
  const dna = (db.getArtistDNA(workspaceId) || {}) as Record<string, any>;
  const rawStage = cleanShort(dna.stageName || dna.artistName || "", 80);
  const artistName = rawStage || cleanShort(ws?.name || "Your Artist Project", 80);
  const hasExplicitStageName = Boolean(rawStage);

  const rawGenre = cleanShort(dna.primaryGenre || dna.genre || "", 60);
  const hasExplicitGenre = Boolean(rawGenre);
  const primaryGenre = rawGenre || "Independent Music";

  const subgenres: string[] = Array.isArray(dna.genres)
    ? dna.genres.map((g: unknown) => cleanShort(g, 40)).filter(Boolean).slice(0, 3)
    : dna.subgenre
    ? [cleanShort(dna.subgenre, 40)].filter(Boolean)
    : [];

  const location = cleanShort(
    dna.location || dna.city || dna.country || dna.origin || "",
    80
  );

  const bioRaw = cleanShort(
    dna.bio || dna.artistBio || dna.story || dna.shortBio || "",
    220
  );
  const hasBio = bioRaw.length >= 20;

  const approvedVi = getApprovedCreativeIdentity(dna);
  const moodRaw = [
    approvedVi?.visualMood,
    dna.visualMood,
    dna.sonicIdentity,
    dna.brandVoice,
  ]
    .map((v) => cleanShort(v, 48))
    .filter(Boolean);
  const moodKeywords = Array.from(new Set(moodRaw)).slice(0, 3);

  const hasAvatarPhoto = Boolean(
    typeof dna.avatarUrl === "string" && dna.avatarUrl.trim().length > 0
  );
  const assetPhotosCount = (db.getAssets(workspaceId) || []).filter((a: any) => {
    const mime = String(a?.mimeType || "").toLowerCase();
    const cat = String(a?.category || "").toLowerCase();
    const isPhoto =
      (mime.startsWith("image/") || cat === "photo" || cat === "photography" || cat === "image") &&
      a?.ownership !== "release" &&
      !a?.releaseId;
    return isPhoto && (a?.status === "approved" || a?.approved === true || cat === "photo");
  }).length;
  const approvedPhotosCount = assetPhotosCount + (hasAvatarPhoto ? 1 : 0);

  // Strictly read-only display titles from existing releases; never linked by releaseId
  const catalogTitles = (db.getReleases(workspaceId) || [])
    .filter((r: any) => !r?.archived && String(r?.title || "").trim().length > 0)
    .map((r: any) => cleanShort(r.title, 70))
    .slice(0, 6);

  const recentPillarCounts: Record<string, number> = {};
  for (const plan of db.getArtistContentPlans(workspaceId).slice(0, 4)) {
    for (const slot of plan.slots || []) {
      if (slot.decision === "rejected") continue;
      recentPillarCounts[slot.pillarId] = (recentPillarCounts[slot.pillarId] || 0) + 1;
    }
  }
  for (const item of db.getArtistContentItems(workspaceId).slice(0, 12)) {
    recentPillarCounts[item.pillarId] = (recentPillarCounts[item.pillarId] || 0) + 1;
  }

  const savedStudioCount = db.getArtistContentStudioItems(workspaceId).length;

  const missingFields: ArtistPlannerContext["missingFields"] = [];
  if (!hasExplicitGenre) {
    missingFields.push({
      field: "primaryGenre",
      label: "Primary genre",
      suggestion: "Add your main genre in Artist DNA so ideas fit your sound.",
    });
  }
  if (!hasBio) {
    missingFields.push({
      field: "bio",
      label: "Artist story / bio",
      suggestion: "Add 2–3 sentences about who you are so prompts stay true to your voice.",
    });
  }
  if (approvedPhotosCount === 0) {
    missingFields.push({
      field: "photos",
      label: "Approved artist photos",
      suggestion: "Upload a portrait or press photo in Artist DNA to unlock photo-led post ideas.",
    });
  }
  if (catalogTitles.length === 0) {
    missingFields.push({
      field: "catalog",
      label: "Existing music catalogue",
      suggestion: "No released titles are on file yet — catalog spotlight ideas stay paused until you add one.",
    });
  }

  return {
    workspaceId,
    artistName,
    hasExplicitStageName,
    primaryGenre,
    hasExplicitGenre,
    subgenres,
    location,
    hasBio,
    bioPreview: bioRaw,
    moodKeywords,
    approvedPhotosCount,
    hasAvatarPhoto,
    catalogTitles,
    recentPillarCounts,
    savedStudioCount,
    missingFields,
  };
}

function pickFrom<T>(list: readonly T[], seed: number): T {
  return list[Math.abs(seed) % list.length];
}

const BLUEPRINTS: readonly CandidateSlotBlueprint[] = [
  {
    pillarId: "identity_story",
    objective: "introduce_myself",
    formatWithPhoto: "photo_post",
    formatWithoutPhoto: "graphic_card",
    ratio: "4:5",
    platforms: ["instagram", "facebook_page"],
    buildTitle: (ctx, v) =>
      pickFrom(
        [
          `Re-introduce ${ctx.artistName} in one honest frame`,
          `What ${ctx.primaryGenre} means to ${ctx.artistName}`,
          `Three words that describe where your sound is heading`,
        ],
        v + stableHash(ctx.workspaceId + ":id")
      ),
    buildConcept: (ctx, v) =>
      ctx.hasBio
        ? pickFrom(
            [
              `Pull one real line from your Artist DNA bio and pair it with a clear visual introducing who you are to new listeners.`,
              `Share a concise introduction card built around your ${ctx.primaryGenre} direction so first-time visitors immediately grasp your sound.`,
            ],
            v
          )
        : `Share a short, straightforward note introducing yourself as ${ctx.artistName} — fill in your own origin sentence before posting.`,
    buildWhy: (ctx, hasPhoto) =>
      hasPhoto
        ? `Introduces ${ctx.artistName} clearly using your existing visual profile so new followers understand your ${ctx.primaryGenre} identity.`
        : `Keeps your identity clear between drops without needing new studio photography.`,
    buildSignals: (ctx, hasPhoto) => [
      ctx.hasExplicitGenre ? `Artist DNA genre: ${ctx.primaryGenre}` : "Genre not set yet (neutral framing used)",
      ctx.hasBio ? "Grounded in your Artist DNA bio" : "Bio missing — asks you to add your own words",
      hasPhoto ? `${ctx.approvedPhotosCount} approved photo(s) available` : "No approved photo yet — graphic card suggested",
    ],
    buildMissingPrompt: (ctx) =>
      ctx.hasBio
        ? null
        : "Add 1–2 sentences about who you are and what shaped your sound before finalizing this post.",
  },
  {
    pillarId: "catalog_discovery",
    objective: "spotlight_catalog",
    formatWithPhoto: "carousel",
    formatWithoutPhoto: "graphic_card",
    ratio: "4:5",
    platforms: ["instagram", "whatsapp_status"],
    buildTitle: (ctx, v) => {
      if (ctx.catalogTitles.length === 0) {
        return pickFrom(
          [
            `Listening mood card for future listeners`,
            `Share the type of night your music belongs to`,
          ],
          v
        );
      }
      const song = ctx.catalogTitles[(v + stableHash(ctx.workspaceId)) % ctx.catalogTitles.length];
      return pickFrom(
        [
          `Revisit "${song}" — one lyric worth hearing again`,
          `Why "${song}" still belongs in your rotation`,
          `The listening moment "${song}" was made for`,
        ],
        v
      );
    },
    buildConcept: (ctx, v) => {
      if (ctx.catalogTitles.length === 0) {
        return `Describe the mood, setting, or feeling your upcoming or demo music is meant for — without naming an unconfirmed release date.`;
      }
      const song = ctx.catalogTitles[(v + stableHash(ctx.workspaceId)) % ctx.catalogTitles.length];
      return `Spotlight "${song}" from your catalogue using a lyric line or mood cue you supply directly — no streaming figures or quotes invented.`;
    },
    buildWhy: (ctx) =>
      ctx.catalogTitles.length > 0
        ? `Uses "${ctx.catalogTitles[0]}" (and your real catalogue) so casual followers discover music you have already put out.`
        : `Safe catalogue-free placeholder until released songs are listed in your workspace.`,
    buildSignals: (ctx) =>
      ctx.catalogTitles.length > 0
        ? [`${ctx.catalogTitles.length} catalogue title(s) on file`, "No streaming stats invented"]
        : ["No released titles on file yet"],
    buildMissingPrompt: (ctx) =>
      ctx.catalogTitles.length === 0
        ? "No released songs are listed yet. Add a track title or share a lyric you want to spotlight."
        : "Paste the exact lyric line or memory you want featured — KeedoHub never invents lyrics or stats.",
  },
  {
    pillarId: "fan_engagement",
    objective: "grow_engagement",
    formatWithPhoto: "story_or_status",
    formatWithoutPhoto: "text_prompt",
    ratio: "9:16",
    platforms: ["whatsapp_status", "instagram"],
    buildTitle: (ctx, v) =>
      pickFrom(
        [
          `Ask listeners what ${ctx.primaryGenre} mood they need this week`,
          `Two-option poll: acoustic strip or late-night groove?`,
          `Open check-in question for your community`,
        ],
        v + stableHash(ctx.workspaceId + ":fan")
      ),
    buildConcept: (_ctx, v) =>
      pickFrom(
        [
          `Post a short, direct question that takes two seconds to answer. Replies help keep your name warm without pushing a sale.`,
          `Run a simple A/B choice on your Story or WhatsApp Status asking listeners which vibe they play most right now.`,
        ],
        v
      ),
    buildWhy: () =>
      `Low-friction prompts encourage real replies and keep your audience active between releases.`,
    buildSignals: (ctx) => [
      ctx.hasExplicitGenre ? `Tailored to ${ctx.primaryGenre} listeners` : "Works for any music genre",
      "No audience reactions or comments fabricated",
    ],
    buildMissingPrompt: () => null,
  },
  {
    pillarId: "behind_the_music",
    objective: "share_story",
    formatWithPhoto: "photo_post",
    formatWithoutPhoto: "short_video_script",
    ratio: "4:5",
    platforms: ["instagram", "tiktok"],
    buildTitle: (ctx, v) =>
      pickFrom(
        [
          `One real detail from your current creative process`,
          `How a ${ctx.primaryGenre} idea starts for you`,
          `Notes app, beat loop, or voice memo — your starting point`,
        ],
        v + stableHash(ctx.workspaceId + ":btm")
      ),
    buildConcept: () =>
      `Share one genuine habit from how you write, rehearse, or record. Keep it specific and real rather than polished perfection.`,
    buildWhy: (ctx, hasPhoto) =>
      hasPhoto
        ? `Pairs a real visual frame with honest creative process so fans feel closer to ${ctx.artistName}'s craft.`
        : `Works as a quick phone clip or written diary note without needing a finished photoshoot.`,
    buildSignals: (ctx, hasPhoto) => [
      hasPhoto ? "Photo-ready format matched to your library" : "Video/note format (zero photo dependency)",
      "Asks you for a real process detail rather than inventing a studio story",
    ],
    buildMissingPrompt: () =>
      "Add one real detail from a recent writing or practice session before posting.",
  },
  {
    pillarId: "artist_lifestyle",
    objective: "stay_visible",
    formatWithPhoto: "carousel",
    formatWithoutPhoto: "story_or_status",
    ratio: "4:5",
    platforms: ["instagram", "whatsapp_status"],
    buildTitle: (ctx, v) =>
      pickFrom(
        [
          `What ${ctx.artistName} is listening to right now`,
          ctx.location
            ? `A small snapshot of creative life in ${ctx.location}`
            : `Three small things inspiring your headspace this week`,
          `Your non-music ritual before getting creative`,
        ],
        v + stableHash(ctx.workspaceId + ":life")
      ),
    buildConcept: (ctx) =>
      ctx.moodKeywords.length > 0
        ? `Curate 2–3 real songs, places, or references that match your ${ctx.moodKeywords[0]} vibe — add your own picks before posting.`
        : `List 2–3 real tracks, books, or everyday moments keeping you inspired right now so fans see the person behind the music.`,
    buildWhy: () =>
      `Humanizes your page between music announcements without forcing a promo angle.`,
    buildSignals: (ctx) => [
      ctx.location ? `Grounded in your listed city/location: ${ctx.location}` : "Location not set (city-neutral wording used)",
      ctx.moodKeywords.length > 0 ? `Mood cue: ${ctx.moodKeywords[0]}` : "No mood keywords set yet",
    ],
    buildMissingPrompt: () =>
      "Fill in the actual songs, references, or moments you want to mention — nothing is assumed.",
  },
  {
    pillarId: "music_education",
    objective: "stay_visible",
    formatWithPhoto: "carousel",
    formatWithoutPhoto: "graphic_card",
    ratio: "4:5",
    platforms: ["instagram", "x_twitter"],
    buildTitle: (ctx, v) =>
      pickFrom(
        [
          `One simple lesson you wish you knew earlier in ${ctx.primaryGenre}`,
          `A craft detail listeners rarely notice in a song`,
          `How you decide when a verse or hook is actually done`,
        ],
        v + stableHash(ctx.workspaceId + ":edu")
      ),
    buildConcept: () =>
      `Break one practical insight from your own experience into 3 short lines — helpful for listeners and respected by fellow artists.`,
    buildWhy: () =>
      `Establishes artistic depth and gives people a reason to save and revisit your posts.`,
    buildSignals: (ctx) => [
      ctx.hasExplicitGenre ? `Framed for ${ctx.primaryGenre}` : "Framed around universal songwriting craft",
      "No unverified claims or fake credentials",
    ],
    buildMissingPrompt: () =>
      "Share one honest takeaway from your own practice — write it in your natural voice.",
  },
  {
    pillarId: "throwbacks_memories",
    objective: "share_story",
    formatWithPhoto: "photo_post",
    formatWithoutPhoto: "text_prompt",
    ratio: "1:1",
    platforms: ["instagram", "facebook_page"],
    buildTitle: (_ctx, v) =>
      pickFrom(
        [
          `An early creative milestone you want to remember`,
          `A short before-and-now note on how your taste evolved`,
          `One photo or voice memo from the archive worth revisiting`,
        ],
        v
      ),
    buildConcept: () =>
      `Pick one verified photo, demo note, or stage memory from your own archive and write two lines on what changed since then.`,
    buildWhy: () =>
      `Celebrates real artistic growth without needing to announce a brand-new single.`,
    buildSignals: () => [
      "Uses only memories you choose to share",
      "Zero invented achievements or past gigs",
    ],
    buildMissingPrompt: () =>
      "Choose a real archive photo, demo, or turning point to attach — KeedoHub never invents past events.",
  },
  {
    pillarId: "community_culture",
    objective: "build_community",
    formatWithPhoto: "story_or_status",
    formatWithoutPhoto: "graphic_card",
    ratio: "4:5",
    platforms: ["instagram", "x_twitter", "whatsapp_status"],
    buildTitle: (ctx, v) =>
      pickFrom(
        [
          ctx.location
            ? `Spotlight one creative or peer you rate in ${ctx.location}`
            : `Shout out one collaborator or artist you admire right now`,
          `A cultural moment shaping how ${ctx.primaryGenre} sounds today`,
          `Pass the mic: tag someone making great work quietly`,
        ],
        v + stableHash(ctx.workspaceId + ":cul")
      ),
    buildConcept: () =>
      `Highlight a real producer, photographer, DJ, or fellow artist whose work you genuinely respect — add their actual handle before posting.`,
    buildWhy: () =>
      `Builds goodwill inside your scene and puts your profile in natural community conversations.`,
    buildSignals: (ctx) => [
      ctx.location ? `Local scene context: ${ctx.location}` : "Scene-neutral community shoutout",
      "Leaves collaborator names blank for you to verify",
    ],
    buildMissingPrompt: () =>
      "Add the real name and handle of the collaborator or artist you want to shout out.",
  },
  {
    pillarId: "performance_career",
    objective: "promote_show_or_appearance",
    formatWithPhoto: "photo_post",
    formatWithoutPhoto: "graphic_card",
    ratio: "4:5",
    platforms: ["instagram", "facebook_page", "whatsapp_status"],
    buildTitle: (ctx, v) =>
      pickFrom(
        [
          `Booking & collaborations check-in for ${ctx.artistName}`,
          `Live set prep note — what goes into getting stage-ready`,
          `Where promoters and collaborators can reach you`,
        ],
        v + stableHash(ctx.workspaceId + ":perf")
      ),
    buildConcept: () =>
      `Share a clean availability or contact card for live sets, features, or creative work — only include dates or cities you have actually confirmed.`,
    buildWhy: () =>
      `Signals active professionalism to promoters, curators, and collaborators between releases.`,
    buildSignals: () => [
      "No unconfirmed shows, venues, or dates invented",
      "Always ready for booking inquiries",
    ],
    buildMissingPrompt: () =>
      "Confirm the email, booking handle, or confirmed show details before posting.",
  },
];

function scoreBlueprint(
  bp: CandidateSlotBlueprint,
  ctx: ArtistPlannerContext,
  focusGoal: ContentStudioGoal | undefined,
  seed: number
): number {
  let score = 100;
  // Boost goal-aligned pillar
  if (focusGoal && bp.objective === focusGoal) score += 45;
  if (focusGoal === "stay_visible" && (bp.pillarId === "identity_story" || bp.pillarId === "fan_engagement")) {
    score += 18;
  }
  if (focusGoal === "spotlight_catalog" && bp.pillarId === "catalog_discovery" && ctx.catalogTitles.length > 0) {
    score += 40;
  }
  // Real-signal boosts
  if (bp.pillarId === "catalog_discovery") {
    score += ctx.catalogTitles.length > 0 ? 30 : -35;
  }
  if (bp.pillarId === "identity_story" && !ctx.hasBio) {
    score += 22; // gently prompts artist to anchor their story early
  }
  if (bp.pillarId === "community_culture" && ctx.location) {
    score += 15;
  }
  if (bp.pillarId === "behind_the_music" && ctx.approvedPhotosCount > 0) {
    score += 14;
  }
  // Penalize recently over-used pillars to keep variety across weeks
  const recentUses = ctx.recentPillarCounts[bp.pillarId] || 0;
  score -= recentUses * 22;
  // Deterministic artist-specific tie-breaker so different artists get distinct plans
  score += stableHash(`${ctx.workspaceId}:${ctx.primaryGenre}:${ctx.artistName}:${bp.pillarId}:${seed}`) % 29;
  return score;
}

function buildSlotFromBlueprint(
  bp: CandidateSlotBlueprint,
  ctx: ArtistPlannerContext,
  dayOfWeek: number,
  weekStartDate: string,
  variant: number,
  slotId?: string,
  regenerationCount = 0
): ArtistContentPlanSlot {
  const hasPhoto = ctx.approvedPhotosCount > 0;
  return {
    id: slotId || `cslot_${crypto.randomUUID().slice(0, 8)}`,
    dayOfWeek,
    recommendedDate: addDaysIso(weekStartDate, dayOfWeek - 1),
    pillarId: bp.pillarId,
    title: bp.buildTitle(ctx, variant),
    conceptSummary: bp.buildConcept(ctx, variant),
    targetPlatforms: [...bp.platforms],
    formatHint: bp.ratio,
    objective: bp.objective,
    contentFormat: hasPhoto ? bp.formatWithPhoto : bp.formatWithoutPhoto,
    whyRecommended: bp.buildWhy(ctx, hasPhoto),
    groundingSignals: bp.buildSignals(ctx, hasPhoto),
    missingContextPrompt: bp.buildMissingPrompt(ctx),
    decision: "pending",
    status: "planned",
    regenerationCount,
  };
}

export function generatePersonalizedWeeklyPlan(options: {
  workspaceId: string;
  weekStartDate?: string;
  focusGoal?: ContentStudioGoal;
  daysPerWeek?: number;
  variantSeed?: number;
  createdBy: string;
}): {
  planInput: Omit<ArtistContentPlanRecord, "id" | "ownership" | "createdAt" | "updatedAt">;
  context: ArtistPlannerContext;
} {
  const ctx = collectArtistPlannerContext(options.workspaceId);
  const weekStartDate = getMondayIsoDate(options.weekStartDate);
  const weekEndDate = addDaysIso(weekStartDate, 6);
  const daysPerWeek = options.daysPerWeek === 3 || options.daysPerWeek === 5 ? options.daysPerWeek : 4;
  const variantSeed = Number.isFinite(options.variantSeed) ? Math.max(0, Math.floor(options.variantSeed!)) : 0;
  const scheduleDays = WEEKDAY_TEMPLATES[daysPerWeek];

  const ranked = [...BLUEPRINTS]
    .map((bp) => ({ bp, score: scoreBlueprint(bp, ctx, options.focusGoal, variantSeed) }))
    .sort((a, b) => b.score - a.score);

  const selected = ranked.slice(0, daysPerWeek).map((r) => r.bp);
  const slots = selected.map((bp, idx) =>
    buildSlotFromBlueprint(bp, ctx, scheduleDays[idx], weekStartDate, variantSeed + idx)
  );

  const focusSummaryParts = [
    `${daysPerWeek} grounded post ideas for ${ctx.artistName}`,
    ctx.hasExplicitGenre ? `shaped around ${ctx.primaryGenre}` : "using flexible genre-neutral angles",
  ];
  if (ctx.catalogTitles.length > 0) {
    focusSummaryParts.push(`with real catalogue context`);
  }

  return {
    context: ctx,
    planInput: {
      workspaceId: options.workspaceId,
      weekStartDate,
      weekEndDate,
      title: `Week of ${weekStartDate} — ${ctx.artistName}`,
      focusSummary: `${focusSummaryParts.join(", ")}.`,
      status: "published",
      artistVisible: true,
      slots,
      createdBy: options.createdBy,
      publishedAt: new Date().toISOString(),
      publishedBy: options.createdBy,
      generationSource: "deterministic_starter",
      focusGoal: options.focusGoal || "stay_visible",
      variantSeed,
    },
  };
}

export function regenerateSinglePlanSlot(
  plan: ArtistContentPlanRecord,
  slotId: string
): ArtistContentPlanSlot | null {
  const current = plan.slots.find((s) => s.id === slotId);
  if (!current) return null;

  const ctx = collectArtistPlannerContext(plan.workspaceId);
  const nextRegen = (current.regenerationCount || 0) + 1;
  const usedOtherPillars = new Set(
    plan.slots.filter((s) => s.id !== slotId && s.decision !== "rejected").map((s) => s.pillarId)
  );

  // Prefer a pillar not currently used elsewhere in this week and different from current
  const unusedDifferent = BLUEPRINTS.filter(
    (bp) => bp.pillarId !== current.pillarId && !usedOtherPillars.has(bp.pillarId)
  );
  const pool =
    unusedDifferent.length > 0
      ? unusedDifferent
      : BLUEPRINTS.filter((bp) => bp.pillarId !== current.pillarId);

  const pickSeed = stableHash(`${plan.workspaceId}:${plan.id}:${slotId}:${nextRegen}`);
  const nextBlueprint = pool[pickSeed % pool.length] || BLUEPRINTS[0];

  return buildSlotFromBlueprint(
    nextBlueprint,
    ctx,
    current.dayOfWeek,
    plan.weekStartDate,
    nextRegen,
    current.id,
    nextRegen
  );
}
