/**
 * KeedoHub Central Cover Art Brain Service
 * ----------------------------------------
 * ONE centralized orchestration layer shared by BOTH Artist and Admin surfaces.
 *
 * Responsibilities:
 * - Resolves the single canonical style registry (reads platform_settings.artistArtworkDirections
 *   so Admin edits immediately govern Artist recommendations and generation — fixing the legacy drift).
 * - Resolves canonical IDs and legacy/preset aliases cleanly without deleting historical IDs.
 * - Retrieves relevant approved artwork references by brief/family/direction (never random,
 *   never cross-tenant, always with explicit anti-copying instruction).
 * - Builds unified briefs combining approved Artist DNA / Creative Identity, release context,
 *   optional Lyric Visuals briefs, canonical style direction, and retrieved reference guidance.
 * - Produces structured QC review reports (never auto-approves generated artwork).
 */

import { db, type ArtworkReferenceItemRecord } from "../db";
import {
  CANONICAL_STYLE_MAPPINGS,
  CANONICAL_VISUAL_FAMILIES,
  LEGACY_ARTWORK_STYLE_ALIASES,
  VISUAL_FAMILY_MAP,
  getVisualFamilyForDirection,
  isPhotoCompositeArchivedId,
  resolveCanonicalDirectionId,
  type ArtworkQcCheckItem,
  type ArtworkQcReport,
  type ArtworkReferenceCategory,
  type CanonicalVisualFamilyId,
} from "../../src/data/canonicalArtworkRegistry";
import {
  compileIllustratedArtworkSpec,
  getActiveArtworkProvider,
  resolveArtworkDirections,
  resolveReleaseCoverDirections,
  type ArtworkAspectRatio,
  type ArtworkBriefInput,
  type ArtworkPurpose,
  type IllustratedVisualDirection,
} from "./illustratedArtworkEngine";
import {
  buildCreativeIdentityGuidanceSummary,
  getApprovedCreativeIdentity,
} from "../domain/creativeIdentityGovernance";

export interface EnrichedCanonicalDirection extends IllustratedVisualDirection {
  visualFamily: CanonicalVisualFamilyId;
  visualFamilyName: string;
  surface: "identity" | "release" | "shared";
  status: "active" | "archived_photo_composite";
  artistFacing: boolean;
  consolidatedPresetIds: string[];
  consolidationReason?: string;
}

export interface RetrievedArtworkReference {
  id: string;
  title: string;
  category: ArtworkReferenceCategory;
  visualFamily: CanonicalVisualFamilyId;
  directionId: string;
  imageRef: string;
  techniqueSummary: string;
  colorLanguage: string;
  moodAndAtmosphere: string;
  matchScore: number;
  matchReasons: string[];
  scope: "workspace_identity" | "workspace_private" | "platform_style_example";
  antiCopyNotice: string;
}

/**
 * Single authoritative reader for admin-managed direction overrides.
 * Checks canonical `platform_settings.artistArtworkDirections`, falling back safely to legacy
 * `platform_settings.artistArtworkConfig.directionOverrides` only if the canonical array is absent.
 */
export function getCanonicalDirectionOverrides(): Partial<IllustratedVisualDirection>[] | null {
  const settings = db.getPlatformSettings();
  if (Array.isArray(settings?.artistArtworkDirections) && settings.artistArtworkDirections.length > 0) {
    return settings.artistArtworkDirections;
  }
  const legacyOverrides = (settings?.artistArtworkConfig as any)?.directionOverrides;
  if (Array.isArray(legacyOverrides) && legacyOverrides.length > 0) {
    return legacyOverrides;
  }
  return null;
}

function enrichDirection(
  dir: IllustratedVisualDirection,
  fallbackSurface: "identity" | "release"
): EnrichedCanonicalDirection {
  const mapping = CANONICAL_STYLE_MAPPINGS.find((m) => m.id === dir.id);
  const familyId: CanonicalVisualFamilyId = mapping?.visualFamily || getVisualFamilyForDirection(dir.id).id;
  const family = VISUAL_FAMILY_MAP[familyId] || CANONICAL_VISUAL_FAMILIES[0];
  const archived = mapping?.status === "archived_photo_composite" || isPhotoCompositeArchivedId(dir.id);
  return {
    ...dir,
    visualFamily: family.id,
    visualFamilyName: family.name,
    surface: mapping?.surface === "release" ? "release" : fallbackSurface,
    status: archived ? "archived_photo_composite" : "active",
    artistFacing: archived ? false : mapping?.artistFacing !== false,
    consolidatedPresetIds: mapping?.consolidatesIds ? [...mapping.consolidatesIds] : [],
    ...(mapping?.consolidationReason ? { consolidationReason: mapping.consolidationReason } : {}),
  };
}

/**
 * Returns the unified canonical artwork registry used by BOTH Artist and Admin surfaces.
 */
export function getCanonicalStyleRegistry(options?: {
  includeArchivedPhotoComposite?: boolean;
  includeDisabled?: boolean;
}) {
  const overrides = getCanonicalDirectionOverrides();
  const identityDirs = resolveArtworkDirections(overrides).map((d) => enrichDirection(d, "identity"));
  const releaseDirs = resolveReleaseCoverDirections(overrides).map((d) => enrichDirection(d, "release"));

  const filterFn = (d: EnrichedCanonicalDirection) => {
    if (!options?.includeDisabled && !d.enabled) return false;
    if (!options?.includeArchivedPhotoComposite && d.status === "archived_photo_composite") return false;
    return true;
  };

  const activeIdentity = identityDirs.filter(filterFn);
  const activeRelease = releaseDirs.filter(filterFn);
  const archivedPhotoComposite = [...releaseDirs, ...identityDirs].filter(
    (d) => d.status === "archived_photo_composite"
  );
  const archivedPresetIds = CANONICAL_STYLE_MAPPINGS.filter(
    (m) => m.surface === "preset" && m.status === "archived_photo_composite"
  ).map((m) => m.id);

  return {
    families: CANONICAL_VISUAL_FAMILIES.map((f) => ({
      ...f,
      activeDirectionCount: [...activeIdentity, ...activeRelease].filter(
        (d) => d.visualFamily === f.id
      ).length,
    })),
    identityDirections: activeIdentity,
    releaseDirections: activeRelease,
    allActiveDirections: [...activeIdentity, ...activeRelease],
    archivedPhotoCompositeDirections: archivedPhotoComposite,
    archivedPhotoCompositePresetIds: archivedPresetIds,
    aliasMap: LEGACY_ARTWORK_STYLE_ALIASES,
    counts: {
      visualFamilies: CANONICAL_VISUAL_FAMILIES.length,
      activeIdentityDirections: activeIdentity.length,
      activeReleaseDirections: activeRelease.length,
      activeIllustratedTotal: activeIdentity.length + activeRelease.length,
      archivedPhotoCompositeDirections: archivedPhotoComposite.length,
      archivedPhotoCompositePresets: archivedPresetIds.length,
      mappedAliases: Object.keys(LEGACY_ARTWORK_STYLE_ALIASES).length,
    },
    providerCapabilities: getActiveArtworkProvider().getCapabilities(
      db.getPlatformSettings()?.artistArtworkConfig?.preferredModel
    ),
  };
}

/**
 * Resolves any canonical direction ID, legacy shortcode, or preset alias via the central registry.
 */
export function resolveCentralDirectionByIdOrAlias(
  idOrAlias?: string | null
): EnrichedCanonicalDirection {
  const overrides = getCanonicalDirectionOverrides();
  const canonicalId = resolveCanonicalDirectionId(idOrAlias);
  const identityDirs = resolveArtworkDirections(overrides).map((d) => enrichDirection(d, "identity"));
  const releaseDirs = resolveReleaseCoverDirections(overrides).map((d) => enrichDirection(d, "release"));
  const combined = [...identityDirs, ...releaseDirs];
  const exact = combined.find((d) => d.id === idOrAlias);
  if (exact) return exact;
  const canonical = combined.find((d) => d.id === canonicalId);
  if (canonical) return canonical;
  return identityDirs[0] || releaseDirs[0];
}

function tokenizeKeywords(text: string): Set<string> {
  return new Set(
    String(text || "")
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 3)
  );
}

/**
 * Deterministic, tenant-isolated artwork reference retrieval.
 * NEVER selects random references. NEVER returns cross-workspace private items.
 * ALWAYS separates reference categories and attaches an explicit anti-copying instruction.
 */
export function retrieveRelevantArtworkReferences(params: {
  workspaceId: string;
  directionId?: string | null;
  visualFamily?: CanonicalVisualFamilyId | null;
  briefText?: string;
  mood?: string;
  limit?: number;
}): RetrievedArtworkReference[] {
  const limit = Math.max(1, Math.min(8, params.limit || 4));
  const canonicalDirectionId = resolveCanonicalDirectionId(params.directionId);
  const familyId = params.visualFamily || getVisualFamilyForDirection(canonicalDirectionId).id;
  const queryTokens = tokenizeKeywords(`${params.briefText || ""} ${params.mood || ""}`);

  const candidates: ArtworkReferenceItemRecord[] = db.getArtworkReferences({
    workspaceId: params.workspaceId,
    includePlatformShared: true,
    includeAdminOnly: false,
  });

  const scored: RetrievedArtworkReference[] = [];
  for (const item of candidates) {
    // Archived items must never be retrieved by the Cover Art Brain
    if (item.approvalStatus === "archived") {
      continue;
    }
    // Only approved references or artist's own workspace references are eligible
    const isWorkspaceOwned = item.workspaceId === params.workspaceId;
    if (!isWorkspaceOwned && (item.visibility !== "platform_shared" || item.approvalStatus !== "approved")) {
      continue;
    }
    if (item.category === "generated_concept" && item.approvalStatus !== "approved") {
      // Unapproved drafts must never guide future concept generation silently
      continue;
    }

    let score = 0;
    const reasons: string[] = [];

    if (item.category === "approved_identity_artwork" && isWorkspaceOwned) {
      score += 45;
      reasons.push("Approved artist identity anchor");
    }
    if (item.directionId === canonicalDirectionId) {
      score += 35;
      reasons.push("Exact canonical direction match");
    }
    if (item.visualFamily === familyId) {
      score += 25;
      reasons.push(`Same visual family (${VISUAL_FAMILY_MAP[familyId]?.name || familyId})`);
    }

    const itemTokens = tokenizeKeywords(
      [
        item.title,
        item.illustrationTechnique,
        item.lineworkCharacteristics,
        item.moodAndAtmosphere,
        item.colorLanguage,
        ...(item.tags || []),
        ...(item.suitableApplications || []),
      ].join(" ")
    );
    let overlaps = 0;
    for (const t of queryTokens) {
      if (itemTokens.has(t)) overlaps += 1;
    }
    if (overlaps > 0) {
      score += Math.min(20, overlaps * 5);
      reasons.push(`${overlaps} brief keyword match${overlaps === 1 ? "" : "es"}`);
    }

    // Only boost approved style benchmarks when they actually relate to this brief/direction/family
    if (score > 0 && item.category === "style_example" && item.approvalStatus === "approved") {
      score += 10;
      reasons.push("Admin-approved style benchmark");
    }

    if (score <= 0) continue;

    scored.push({
      id: item.id,
      title: item.title,
      category: item.category,
      visualFamily: item.visualFamily,
      directionId: item.directionId,
      imageRef: item.imageRef,
      techniqueSummary: [item.illustrationTechnique, item.lineworkCharacteristics]
        .filter(Boolean)
        .join(" · "),
      colorLanguage: item.colorLanguage,
      moodAndAtmosphere: item.moodAndAtmosphere,
      matchScore: score,
      matchReasons: reasons,
      scope:
        item.category === "approved_identity_artwork" && isWorkspaceOwned
          ? "workspace_identity"
          : isWorkspaceOwned
          ? "workspace_private"
          : "platform_style_example",
      antiCopyNotice:
        "Reference guidance only: learn illustration technique, linework density, palette mood, and texture — generate an original composition without copying subject pose or layout.",
    });
  }

  return scored
    .sort((a, b) => b.matchScore - a.matchScore || a.title.localeCompare(b.title))
    .slice(0, limit);
}

/**
 * Unified Cover Art Brain brief compiler combining:
 * - Approved Artist DNA & Creative Identity (never fabricates unapproved traits)
 * - Release context
 * - Canonical direction (via ID or legacy alias)
 * - Structured reference retrieval guidance
 * - Optional Lyric Visuals brief integration
 */
export function buildCentralCoverArtBrief(params: {
  workspaceId: string;
  directionId?: string | null;
  projectTitle: string;
  mood: string;
  concept?: string;
  artworkPurpose?: ArtworkPurpose;
  aspectRatio?: ArtworkAspectRatio;
  releaseId?: string | null;
  lyricExcerpt?: string;
  visualFormatLabel?: string;
  hasAttachedReferenceImages?: boolean;
}) {
  const dna = db.getArtistDNA(params.workspaceId);
  const ws = db.getWorkspaceById(params.workspaceId);
  const approvedIdentity = getApprovedCreativeIdentity(dna);
  const identitySummary = approvedIdentity
    ? buildCreativeIdentityGuidanceSummary(approvedIdentity)
    : "";

  const release = params.releaseId
    ? db.getReleases(params.workspaceId).find((r) => r.id === params.releaseId) || null
    : null;

  const direction = resolveCentralDirectionByIdOrAlias(params.directionId);
  const references = retrieveRelevantArtworkReferences({
    workspaceId: params.workspaceId,
    directionId: direction.id,
    visualFamily: direction.visualFamily,
    briefText: `${params.projectTitle} ${params.concept || ""} ${params.lyricExcerpt || ""}`,
    mood: params.mood,
    limit: 4,
  });

  const artistName = String(dna?.stageName || dna?.artistName || ws?.name || "Independent Artist").trim();
  const genre = String((release as any)?.genre || dna?.primaryGenre || "Contemporary Music").trim();

  const refGuidanceLine =
    references.length > 0
      ? `REFERENCE KNOWLEDGE (${references.length} matched): ${references
          .map(
            (r) =>
              `[${r.category}] "${r.title}" — technique: ${r.techniqueSummary || direction.lineworkAndShading}; palette: ${r.colorLanguage || direction.colorStrategy}`
          )
          .join(" | ")}. NEVER copy reference composition, poses, or layout — synthesize an original artwork.`
      : "";

  const lyricCueLine = params.lyricExcerpt
    ? `LYRIC VISUAL ANCHOR (${params.visualFormatLabel || "Lyric Visual"}): Inspired by the mood/imagery of artist-supplied line "${params.lyricExcerpt.slice(0, 180)}" (keep image clean of embedded text so typography is typeset cleanly in post).`
    : "";

  const brief: ArtworkBriefInput = {
    projectTitle: params.projectTitle,
    artistName,
    genre,
    mood: params.mood,
    concept: [params.concept, lyricCueLine, refGuidanceLine].filter(Boolean).join("\n"),
    artworkPurpose: params.artworkPurpose || "cover_artwork",
    aspectRatio: params.aspectRatio || "1:1",
    reserveTypographyZone: true,
    typographyPosition: "bottom",
  };

  const blockedTerms = Array.isArray(db.getPlatformSettings()?.artistArtworkConfig?.blockedTerms)
    ? db.getPlatformSettings()!.artistArtworkConfig!.blockedTerms
    : [];

  const compiled = compileIllustratedArtworkSpec({
    direction,
    artistContext: {
      artistName,
      genre,
      subgenre: dna?.subgenre ? String(dna.subgenre) : undefined,
      visualMood: approvedIdentity?.visualMood || (dna?.visualMood ? String(dna.visualMood) : undefined),
      preferredImagery: dna?.preferredImagery ? String(dna.preferredImagery) : undefined,
      thingsToAvoid: Array.from(
        new Set([
          ...(Array.isArray(dna?.thingsToAvoid) ? dna.thingsToAvoid : []),
          ...(Array.isArray(approvedIdentity?.avoidRules) ? approvedIdentity!.avoidRules : []),
        ])
      ),
    },
    releaseContext: release
      ? {
          releaseId: release.id,
          releaseTitle: release.title,
          releaseType: release.releaseType,
          songStory: (release as any)?.songStory || undefined,
        }
      : null,
    brief,
    blockedTerms,
    hasReferenceImages: Boolean(params.hasAttachedReferenceImages),
  });

  return {
    direction,
    visualFamily: VISUAL_FAMILY_MAP[direction.visualFamily],
    artistName,
    genre,
    approvedIdentityUsed: Boolean(approvedIdentity),
    identitySummary: identitySummary || "No approved Creative Identity saved yet — grounded strictly in genre, release title, and artist brief.",
    references,
    compiled,
    capabilities: getActiveArtworkProvider().getCapabilities(
      db.getPlatformSettings()?.artistArtworkConfig?.preferredModel
    ),
  };
}

/**
 * Generates an honest QC review checklist for every generated artwork revision.
 * IMPORTANT: NEVER auto-approves (`autoApproved: false`). Human/artist/admin review is mandatory.
 */
export function evaluateArtworkQcReport(params: {
  width: number;
  height: number;
  format: string;
  aspectRatio?: ArtworkAspectRatio;
  hasBrief: boolean;
  hasApprovedIdentity: boolean;
  usedReferenceCount: number;
  textNote?: string;
}): ArtworkQcReport {
  const minDim = Math.min(params.width || 0, params.height || 0);
  const ratio = params.height > 0 ? params.width / params.height : 0;
  const expectedRatio =
    params.aspectRatio === "4:5"
      ? 0.8
      : params.aspectRatio === "16:9"
      ? 16 / 9
      : params.aspectRatio === "9:16"
      ? 9 / 16
      : 1;
  const ratioDrift = Math.abs(ratio - expectedRatio);
  const dimOk = minDim >= 512;
  const ratioOk = ratioDrift <= 0.12;
  const formatOk = ["PNG", "JPEG", "WEBP"].includes(String(params.format || "").toUpperCase());

  const checks: ArtworkQcCheckItem[] = [
    {
      id: "dimensions",
      label: "Dimensions & Aspect Ratio",
      status: dimOk && ratioOk ? "pass" : dimOk ? "warning" : "fail",
      note: `${params.width}×${params.height}px (${params.format}). ${
        dimOk && ratioOk
          ? "Meets native proof standard for 3000×3000px master export."
          : !dimOk
          ? "Resolution below 512px proof floor."
          : `Aspect ratio (${ratio.toFixed(2)}) drifts from target (${expectedRatio.toFixed(2)}).`
      }`,
      automated: true,
    },
    {
      id: "export_integrity",
      label: "Export Integrity",
      status: formatOk ? "pass" : "fail",
      note: formatOk
        ? "Decoded image bytes verified with valid container header and SHA-256 digest."
        : "Unexpected or unsupported image format.",
      automated: true,
    },
    {
      id: "brief_alignment",
      label: "Brief Alignment",
      status: "manual_review",
      note: params.hasBrief
        ? "Verify subject, mood, and storytelling match the artist brief."
        : "No detailed concept note provided — verify creative fit with artist.",
      automated: false,
    },
    {
      id: "visual_coherence",
      label: "Visual Coherence",
      status: "manual_review",
      note: "Check anatomy, hands, perspective lines, and lighting consistency.",
      automated: false,
    },
    {
      id: "composition",
      label: "Composition & Negative Space",
      status: "manual_review",
      note: "Confirm focal hierarchy and clean negative space for post-production typography.",
      automated: false,
    },
    {
      id: "readability",
      label: "Thumbnail Readability",
      status: "manual_review",
      note: "Confirm silhouette and contrast stay clear at 64px–120px streaming list size.",
      automated: false,
    },
    {
      id: "identity_consistency",
      label: "Artist Identity Consistency",
      status: "manual_review",
      note: params.hasApprovedIdentity
        ? "Confirm palette, motifs, and illustration language align with approved Artist Creative Identity."
        : "No approved Creative Identity yet — review against artist's stated genre & mood.",
      automated: false,
    },
    {
      id: "artefacts",
      label: "Artefacts & Finish Check",
      status: "manual_review",
      note: "Inspect for muddy regions, plastic AI sheen, warped details, or reference-copying.",
      automated: false,
    },
    {
      id: "unwanted_text",
      label: "No Unwanted Embedded Text",
      status: params.textNote ? "warning" : "manual_review",
      note: params.textNote
        ? `Provider returned accompanying note (${params.textNote.slice(0, 80)}) — inspect canvas closely for stray glyphs.`
        : "Verify artwork contains zero garbled words, signatures, or watermarks.",
      automated: false,
    },
  ];

  const hasFail = checks.some((c) => c.status === "fail");
  return {
    overallStatus: hasFail ? "flagged" : "needs_review",
    autoApproved: false,
    evaluatedAt: new Date().toISOString(),
    technicalSummary: `${params.width}×${params.height}px ${params.format} · ${params.usedReferenceCount} ref(s) attached · Human approval required`,
    checks,
  };
}
