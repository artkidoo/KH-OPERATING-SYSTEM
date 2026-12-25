import crypto from "node:crypto";
import { db } from "../db";
import { getApprovedCreativeIdentity } from "./creativeIdentityGovernance";
import { getWorkspaceApprovedNonReleasePhotos, type ApprovedNonReleasePhoto } from "./artistContentProducer";
import {
  ALL_CREATIVE_BRAIN_FAMILIES,
  getDefaultPlatformStructureForRatio,
  sanitizeElementOverrides,
} from "./templateBrainElements";
import {
  normalizeSafeHex,
  pickContrastSafeInk,
  validateCreativeCompositionQc,
} from "./creativeQualityControl";
import type {
  ArtistContentStudioAspectRatio,
  ContentStudioPillarId,
  ContentStudioPlatform,
  ContentStudioVisualFamily,
  CreativeBrainCompositionPlan,
  CreativeBrainElementSelection,
  CreativeBrainIdentityState,
  CreativeBrainLayoutStructureId,
  CreativeBrainPaletteBalance,
} from "../../src/types";

export interface CreativeBrainResolvedContext {
  workspaceId: string;
  artistName: string;
  primaryGenre: string;
  subgenres: string[];
  location: string;
  moodKeywords: string[];
  bioPreview: string;
  catalogTitles: string[];
  identityState: CreativeBrainIdentityState;
  pendingIdentityNotice: string | null;
  approvedIdentityVersionId?: string;
  approvedIdentityVersionNumber?: number;
  approvedIdentityDirectionName?: string;
  preferredVisualFamilies: ContentStudioVisualFamily[];
  photographyTreatment?: string;
  imageryRules: string[];
  compositionRules: string[];
  graphicElements: string[];
  avoidRules: string[];
  consistencyRules: string[];
  genreCulturalInfluences: string[];
  approvedPhotos: ApprovedNonReleasePhoto[];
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
  recentVisualFamilies: ContentStudioVisualFamily[];
  recentDiversityKeys: string[];
  unapprovedDraftIdentityPresent: boolean;
}

const GENRE_ORGANIC_PALETTES: Array<{
  match: RegExp;
  palettes: Array<{ primary: string; secondary: string; accent: string; canvas: string; ink: string }>;
}> = [
  {
    match: /afro|amapiano|highlife|alté|alte|afropop/i,
    palettes: [
      { primary: "#8F3B20", secondary: "#2C221E", accent: "#F3D399", canvas: "#120E0C", ink: "#F7F1E5" },
      { primary: "#1D6A59", secondary: "#243832", accent: "#E8A852", canvas: "#0D1513", ink: "#F5F2EB" },
      { primary: "#7A341C", secondary: "#3A2E28", accent: "#EDC887", canvas: "#171210", ink: "#F6EFE4" },
    ],
  },
  {
    match: /r&b|soul|neo-soul|gospel|jazz|acoustic/i,
    palettes: [
      { primary: "#8C5E3C", secondary: "#2B2522", accent: "#DFB887", canvas: "#13100E", ink: "#F7F2EA" },
      { primary: "#5B4B6B", secondary: "#231E29", accent: "#D8B4A0", canvas: "#100E13", ink: "#F4F0F7" },
      { primary: "#4A665A", secondary: "#212B27", accent: "#D7B98E", canvas: "#0F1311", ink: "#F3EFE8" },
    ],
  },
  {
    match: /hip-hop|rap|trap|drill|grime/i,
    palettes: [
      { primary: "#3D5A80", secondary: "#212832", accent: "#E09F3E", canvas: "#0C0F14", ink: "#F4F5F7" },
      { primary: "#6D4C3D", secondary: "#262220", accent: "#C9A25B", canvas: "#100F0E", ink: "#F5F3EE" },
      { primary: "#344A40", secondary: "#1F2623", accent: "#E8C784", canvas: "#0D100F", ink: "#F3F4F1" },
    ],
  },
  {
    match: /electronic|house|techno|indie|alt|rock|pop/i,
    palettes: [
      { primary: "#1F5270", secondary: "#1D2A38", accent: "#F2CF91", canvas: "#0B1016", ink: "#F2F5F8" },
      { primary: "#3F4D54", secondary: "#252A2E", accent: "#E5D3B5", canvas: "#0E1012", ink: "#F4F3F0" },
      { primary: "#7A5264", secondary: "#291E24", accent: "#E0B49F", canvas: "#120D10", ink: "#F7F2F4" },
    ],
  },
];

const FALLBACK_ORGANIC_PALETTES = [
  { primary: "#3E627A", secondary: "#222B33", accent: "#DFB87E", canvas: "#0E1216", ink: "#F5F3EE" },
  { primary: "#6B5B4D", secondary: "#29231E", accent: "#D8AE6E", canvas: "#12100E", ink: "#F6F2EB" },
  { primary: "#3F6A58", secondary: "#202C27", accent: "#E2BA7B", canvas: "#0D1210", ink: "#F3F1EA" },
  { primary: "#5D5270", secondary: "#24202B", accent: "#E0B896", canvas: "#100E13", ink: "#F5F2F7" },
];

function deterministicHashInt(seed: string): number {
  const digest = crypto.createHash("sha256").update(seed).digest();
  return digest.readUInt32BE(0);
}

/**
 * Generates an organic, artist-specific palette derived from verified Artist DNA
 * (genre, stage name, workspace ID). Never defaults to KeedoHub's corporate #FF1E1E.
 */
export function deriveOrganicArtistPalette(params: {
  workspaceId: string;
  artistName: string;
  primaryGenre: string;
  dnaPreferredColours?: Record<string, any>;
}): { primaryHex: string; secondaryHex: string; accentHex: string; canvasHex: string; inkHex: string } {
  const seedInt = deterministicHashInt(
    `${params.workspaceId}::${params.artistName.toLowerCase()}::${params.primaryGenre.toLowerCase()}`
  );
  const genreMatch = GENRE_ORGANIC_PALETTES.find((entry) => entry.match.test(params.primaryGenre));
  const pool = genreMatch ? genreMatch.palettes : FALLBACK_ORGANIC_PALETTES;
  const base = pool[seedInt % pool.length];

  const prefs = params.dnaPreferredColours || {};
  const prefPrimary = typeof prefs.primary === "string" && /^#[0-9a-fA-F]{6}$/.test(prefs.primary) ? prefs.primary : "";
  const prefSecondary = typeof prefs.secondary === "string" && /^#[0-9a-fA-F]{6}$/.test(prefs.secondary) ? prefs.secondary : "";
  const prefAccent = typeof prefs.accent === "string" && /^#[0-9a-fA-F]{6}$/.test(prefs.accent) ? prefs.accent : "";

  const primaryHex = normalizeSafeHex(prefPrimary || base.primary, base.primary);
  const secondaryHex = normalizeSafeHex(prefSecondary || base.secondary, base.secondary);
  const accentHex = normalizeSafeHex(prefAccent || base.accent, base.accent);
  const canvasHex = normalizeSafeHex(base.canvas, "#0E1216");
  const inkHex = pickContrastSafeInk(canvasHex, "#0E1015", base.ink);

  return { primaryHex, secondaryHex, accentHex, canvasHex, inkHex };
}

/**
 * Authoritative Creative Intelligence Context Resolver.
 * - Uses ONLY approved Creative Identity (plus optional release-pinned version).
 * - Never falls back silently to an unapproved / pending / changes_requested identity.
 */
export function resolveCreativeBrainContext(params: {
  workspaceId: string;
  pinnedIdentityVersionId?: string | null;
}): CreativeBrainResolvedContext {
  const ws = db.getWorkspaceById(params.workspaceId);
  const dna = (db.getArtistDNA(params.workspaceId) || {}) as Record<string, any>;

  const artistName = String(dna.stageName || dna.artistName || ws?.name || "Independent Artist").trim();
  const primaryGenre = String(dna.primaryGenre || dna.genre || "Independent Music").trim();
  const subgenres = Array.isArray(dna.subgenres) ? dna.subgenres.map(String).filter(Boolean).slice(0, 6) : [];
  const location = String(dna.location || dna.city || "").trim();
  const moodKeywords = Array.isArray(dna.moodKeywords)
    ? dna.moodKeywords.map(String).filter(Boolean).slice(0, 8)
    : [];
  const bioPreview = String(dna.bio || dna.artistStory || "").trim().slice(0, 320);

  const releases = (db.getReleases(params.workspaceId) || []).filter((r: any) => !r.archived && r.title);
  const catalogTitles = releases.map((r: any) => String(r.title).trim()).filter(Boolean).slice(0, 8);

  const approvedVi = getApprovedCreativeIdentity(dna, params.pinnedIdentityVersionId);
  const rawDraftVi =
    dna.proposedVisualIdentity && typeof dna.proposedVisualIdentity === "object"
      ? dna.proposedVisualIdentity
      : dna.creativeIdentityInternal?.draftDirection &&
          typeof dna.creativeIdentityInternal.draftDirection === "object"
      ? dna.creativeIdentityInternal.draftDirection
      : dna.visualIdentity && typeof dna.visualIdentity === "object"
      ? dna.visualIdentity
      : dna.preferences?.visualIdentity || null;
  const unapprovedStatus =
    typeof dna.creativeIdentityStatus === "string" &&
    ["draft_internal", "internal_review", "pending_artist_approval", "changes_requested"].includes(
      dna.creativeIdentityStatus
    );
  const unapprovedDraftIdentityPresent = Boolean(
    !approvedVi && ((rawDraftVi && rawDraftVi.status !== "approved") || unapprovedStatus)
  );

  const approvedPhotos = getWorkspaceApprovedNonReleasePhotos(params.workspaceId);
  const recentItems = db.getArtistContentItems(params.workspaceId).slice(0, 10);
  const recentVisualFamilies = recentItems
    .map((i) => i.visualFamily)
    .filter((f): f is ContentStudioVisualFamily => Boolean(f));
  const recentDiversityKeys = recentItems
    .map((i) => i.creativeBrainPlan?.diversityKey)
    .filter((k): k is string => Boolean(k));

  if (approvedVi) {
    const cp = approvedVi.colorPalette || {};
    const canvasHex = normalizeSafeHex(cp.canvas || cp.background, "#0E1015");
    const palette = {
      primaryHex: normalizeSafeHex(cp.primary, "#3E627A"),
      secondaryHex: normalizeSafeHex(cp.secondary, "#222B33"),
      accentHex: normalizeSafeHex(cp.accent, "#DFB87E"),
      canvasHex,
      inkHex: normalizeSafeHex(cp.ink, pickContrastSafeInk(canvasHex)),
    };

    const validPrefFamilies = Array.isArray(approvedVi.preferredVisualFamilies)
      ? approvedVi.preferredVisualFamilies
          .map(String)
          .filter((f: string): f is ContentStudioVisualFamily =>
            (ALL_CREATIVE_BRAIN_FAMILIES as readonly string[]).includes(f)
          )
      : [];

    return {
      workspaceId: params.workspaceId,
      artistName,
      primaryGenre,
      subgenres,
      location,
      moodKeywords,
      bioPreview,
      catalogTitles,
      identityState: "approved",
      pendingIdentityNotice: null,
      approvedIdentityVersionId: String(approvedVi.id),
      approvedIdentityVersionNumber: Number(approvedVi.versionNumber || 1),
      approvedIdentityDirectionName: String(approvedVi.directionName || "Approved Creative Identity"),
      preferredVisualFamilies: validPrefFamilies,
      photographyTreatment: approvedVi.photographyTreatment ? String(approvedVi.photographyTreatment) : undefined,
      imageryRules: Array.isArray(approvedVi.imageryRules) ? approvedVi.imageryRules.map(String) : [],
      compositionRules: Array.isArray(approvedVi.compositionRules) ? approvedVi.compositionRules.map(String) : [],
      graphicElements: Array.isArray(approvedVi.graphicElements) ? approvedVi.graphicElements.map(String) : [],
      avoidRules: Array.isArray(approvedVi.avoidRules) ? approvedVi.avoidRules.map(String) : [],
      consistencyRules: Array.isArray(approvedVi.consistencyRules) ? approvedVi.consistencyRules.map(String) : [],
      genreCulturalInfluences: Array.isArray(approvedVi.genreCulturalInfluences)
        ? approvedVi.genreCulturalInfluences.map(String)
        : [],
      approvedPhotos,
      palette,
      typographyPreference: {
        headingFont: String(approvedVi.typographyDirection?.headingFont || "Cormorant Garamond"),
        bodyFont: String(approvedVi.typographyDirection?.bodyFont || "Plus Jakarta Sans"),
        mood: String(approvedVi.typographyDirection?.mood || "editorial_serif"),
      },
      recentVisualFamilies,
      recentDiversityKeys,
      unapprovedDraftIdentityPresent: false,
    };
  }

  // Pending Identity path — NEVER reads unapproved visualIdentity specs
  const organicPalette = deriveOrganicArtistPalette({
    workspaceId: params.workspaceId,
    artistName,
    primaryGenre,
    dnaPreferredColours: dna.preferences?.preferredColours,
  });

  return {
    workspaceId: params.workspaceId,
    artistName,
    primaryGenre,
    subgenres,
    location,
    moodKeywords,
    bioPreview,
    catalogTitles,
    identityState: "pending_identity",
    pendingIdentityNotice: unapprovedDraftIdentityPresent
      ? "Creative Identity draft awaits artist approval — using organic Artist DNA styling until approved."
      : "No approved Creative Identity version yet — deriving visual styling organically from Artist DNA.",
    preferredVisualFamilies: [],
    imageryRules: [],
    compositionRules: [],
    graphicElements: [],
    avoidRules: [],
    consistencyRules: [],
    genreCulturalInfluences: [],
    approvedPhotos,
    palette: organicPalette,
    typographyPreference: {
      headingFont: "Cormorant Garamond",
      bodyFont: "Plus Jakarta Sans",
      mood: "editorial_serif",
    },
    recentVisualFamilies,
    recentDiversityKeys,
    unapprovedDraftIdentityPresent,
  };
}

interface FamilyBlueprint {
  layoutStructureId: CreativeBrainLayoutStructureId;
  typographySystemId: string;
  headlineTreatmentId: string;
  imageCompositionId: string;
  portraitCropId: string;
  backgroundTreatmentId: string;
  geometricShapeId: string;
  graphicTextureId: string;
  frameBorderId: string;
  editorialGridId: string;
  collageElementId: string;
  stickerBadgeId: string;
  musicElementId: string;
  decorativeDetailId: string;
  artistAccentId: string;
  ctaBlockId: string;
  paletteBalance: CreativeBrainPaletteBalance;
}

const FAMILY_BLUEPRINTS: Record<ContentStudioVisualFamily, FamilyBlueprint> = {
  editorial_luxury: {
    layoutStructureId: "split_editorial",
    typographySystemId: "typo_serif_grotesk",
    headlineTreatmentId: "head_clean_editorial",
    imageCompositionId: "img_comp_split_right",
    portraitCropId: "crop_color_rich",
    backgroundTreatmentId: "bg_solid_matte",
    geometricShapeId: "geo_minimal_rules",
    graphicTextureId: "tex_film_grain",
    frameBorderId: "frame_hairline_inset",
    editorialGridId: "grid_12col_broadsheet",
    collageElementId: "col_none",
    stickerBadgeId: "badge_edition_stamp",
    musicElementId: "music_none",
    decorativeDetailId: "deco_section_numeral",
    artistAccentId: "accent_monogram_rule",
    ctaBlockId: "cta_inline_rule",
    paletteBalance: "light_editorial",
  },
  cinematic_portrait: {
    layoutStructureId: "portrait_aperture",
    typographySystemId: "typo_serif_grotesk",
    headlineTreatmentId: "head_clean_editorial",
    imageCompositionId: "img_comp_hero_aperture",
    portraitCropId: "crop_duotone_tint",
    backgroundTreatmentId: "bg_radial_spotlight",
    geometricShapeId: "geo_concentric_rings",
    graphicTextureId: "tex_film_grain",
    frameBorderId: "frame_soft_card",
    editorialGridId: "grid_centered_liner",
    collageElementId: "col_none",
    stickerBadgeId: "badge_none",
    musicElementId: "music_vinyl_grooves",
    decorativeDetailId: "deco_clean",
    artistAccentId: "accent_monogram_rule",
    ctaBlockId: "cta_inline_rule",
    paletteBalance: "dark_dominant",
  },
  brutalist_typography: {
    layoutStructureId: "kinetic_poster",
    typographySystemId: "typo_brutal_display",
    headlineTreatmentId: "head_boxed_plate",
    imageCompositionId: "img_comp_split_right",
    portraitCropId: "crop_monochrome_contrast",
    backgroundTreatmentId: "bg_diagonal_split",
    geometricShapeId: "geo_bauhaus_blocks",
    graphicTextureId: "tex_halftone_dots",
    frameBorderId: "frame_bold_margin",
    editorialGridId: "grid_modular_swiss",
    collageElementId: "col_none",
    stickerBadgeId: "badge_edition_stamp",
    musicElementId: "music_daw_timecode",
    decorativeDetailId: "deco_crop_crosshairs",
    artistAccentId: "accent_monogram_rule",
    ctaBlockId: "cta_solid_plaque",
    paletteBalance: "accent_split",
  },
  creative_collage: {
    layoutStructureId: "archival_collage",
    typographySystemId: "typo_serif_grotesk",
    headlineTreatmentId: "head_clean_editorial",
    imageCompositionId: "img_comp_split_right",
    portraitCropId: "crop_color_rich",
    backgroundTreatmentId: "bg_solid_matte",
    geometricShapeId: "geo_minimal_rules",
    graphicTextureId: "tex_halftone_dots",
    frameBorderId: "frame_dashed_archive",
    editorialGridId: "grid_12col_broadsheet",
    collageElementId: "col_taped_matte",
    stickerBadgeId: "badge_circular_seal",
    musicElementId: "music_daw_timecode",
    decorativeDetailId: "deco_crop_crosshairs",
    artistAccentId: "accent_monogram_rule",
    ctaBlockId: "cta_inline_rule",
    paletteBalance: "dark_dominant",
  },
  minimalist_music: {
    layoutStructureId: "listening_card",
    typographySystemId: "typo_modern_sans_mono",
    headlineTreatmentId: "head_centered_sleeve",
    imageCompositionId: "img_comp_centered_sleeve",
    portraitCropId: "crop_color_rich",
    backgroundTreatmentId: "bg_solid_matte",
    geometricShapeId: "geo_concentric_rings",
    graphicTextureId: "tex_blueprint_grid",
    frameBorderId: "frame_soft_card",
    editorialGridId: "grid_centered_liner",
    collageElementId: "col_none",
    stickerBadgeId: "badge_none",
    musicElementId: "music_waveform_cadence",
    decorativeDetailId: "deco_clean",
    artistAccentId: "accent_initial_seal",
    ctaBlockId: "cta_centered_caption",
    paletteBalance: "dark_dominant",
  },
  african_music_culture: {
    layoutStructureId: "woven_horizon",
    typographySystemId: "typo_brutal_display",
    headlineTreatmentId: "head_stacked_kinetic",
    imageCompositionId: "img_comp_centered_sleeve",
    portraitCropId: "crop_duotone_tint",
    backgroundTreatmentId: "bg_banded_heritage",
    geometricShapeId: "geo_woven_diamonds",
    graphicTextureId: "tex_film_grain",
    frameBorderId: "frame_bold_margin",
    editorialGridId: "grid_centered_liner",
    collageElementId: "col_none",
    stickerBadgeId: "badge_circular_seal",
    musicElementId: "music_vinyl_grooves",
    decorativeDetailId: "deco_clean",
    artistAccentId: "accent_initial_seal",
    ctaBlockId: "cta_solid_plaque",
    paletteBalance: "warm_earth",
  },
  contemporary_experimental: {
    layoutStructureId: "experimental_modular",
    typographySystemId: "typo_modern_sans_mono",
    headlineTreatmentId: "head_stacked_kinetic",
    imageCompositionId: "img_comp_hero_aperture",
    portraitCropId: "crop_monochrome_contrast",
    backgroundTreatmentId: "bg_radial_spotlight",
    geometricShapeId: "geo_bauhaus_blocks",
    graphicTextureId: "tex_blueprint_grid",
    frameBorderId: "frame_dashed_archive",
    editorialGridId: "grid_modular_swiss",
    collageElementId: "col_layered_paper",
    stickerBadgeId: "badge_circular_seal",
    musicElementId: "music_daw_timecode",
    decorativeDetailId: "deco_crop_crosshairs",
    artistAccentId: "accent_initial_seal",
    ctaBlockId: "cta_solid_plaque",
    paletteBalance: "accent_split",
  },
  typography_led_promo: {
    layoutStructureId: "type_column_promo",
    typographySystemId: "typo_brutal_display",
    headlineTreatmentId: "head_boxed_plate",
    imageCompositionId: "img_comp_typographic_void",
    portraitCropId: "crop_color_rich",
    backgroundTreatmentId: "bg_solid_matte",
    geometricShapeId: "geo_minimal_rules",
    graphicTextureId: "tex_blueprint_grid",
    frameBorderId: "frame_hairline_inset",
    editorialGridId: "grid_12col_broadsheet",
    collageElementId: "col_none",
    stickerBadgeId: "badge_edition_stamp",
    musicElementId: "music_waveform_cadence",
    decorativeDetailId: "deco_section_numeral",
    artistAccentId: "accent_monogram_rule",
    ctaBlockId: "cta_solid_plaque",
    paletteBalance: "light_editorial",
  },
};

function resolvePaletteForBalance(
  base: CreativeBrainResolvedContext["palette"],
  balance: CreativeBrainPaletteBalance
): CreativeBrainCompositionPlan["palette"] {
  if (balance === "light_editorial") {
    const canvasHex = "#F3EFE6";
    return {
      primaryHex: base.primaryHex,
      secondaryHex: base.secondaryHex,
      accentHex: base.accentHex,
      canvasHex,
      inkHex: pickContrastSafeInk(canvasHex, "#111216", "#FAF7F0"),
    };
  }
  if (balance === "accent_split") {
    const canvasHex = normalizeSafeHex(base.canvasHex, "#0E1117");
    return {
      primaryHex: base.primaryHex,
      secondaryHex: base.secondaryHex,
      accentHex: base.accentHex,
      canvasHex,
      inkHex: pickContrastSafeInk(canvasHex, "#0E1015", "#F6F4EF"),
    };
  }
  if (balance === "warm_earth") {
    const canvasHex = "#14100E";
    return {
      primaryHex: base.primaryHex,
      secondaryHex: base.secondaryHex,
      accentHex: base.accentHex,
      canvasHex,
      inkHex: "#F6EFE4",
    };
  }
  const canvasHex = normalizeSafeHex(base.canvasHex, "#0E1015");
  return {
    primaryHex: base.primaryHex,
    secondaryHex: base.secondaryHex,
    accentHex: base.accentHex,
    canvasHex,
    inkHex: pickContrastSafeInk(canvasHex, "#0E1015", "#F5F2EB"),
  };
}

export function buildBlueprintElements(
  visualFamily: ContentStudioVisualFamily,
  aspectRatio: ArtistContentStudioAspectRatio,
  overrides?: Partial<CreativeBrainElementSelection>
): CreativeBrainElementSelection {
  const bp = FAMILY_BLUEPRINTS[visualFamily] || FAMILY_BLUEPRINTS.editorial_luxury;
  const base: CreativeBrainElementSelection = {
    ...bp,
    platformStructureId: getDefaultPlatformStructureForRatio(aspectRatio),
  };
  return sanitizeElementOverrides(overrides, base);
}

/**
 * Generates genuinely distinct compositional variations (differing in layout structure,
 * typography pairing, graphic elements, music motifs, and color balance within the
 * artist's approved identity or organic DNA palette).
 * Works 100% deterministically without any AI API dependency.
 */
export function generateCreativeBrainVariations(params: {
  workspaceId: string;
  aspectRatio: ArtistContentStudioAspectRatio;
  primaryFamily?: ContentStudioVisualFamily;
  pillarId?: ContentStudioPillarId;
  targetPlatforms?: ContentStudioPlatform[];
  headline: string;
  subline: string;
  ctaText?: string;
  hasArtistPhoto?: boolean;
  artistPhotoBuffer?: Buffer | null;
  pinnedIdentityVersionId?: string | null;
  count?: number;
  seedOffset?: number;
}): {
  context: CreativeBrainResolvedContext;
  variations: CreativeBrainCompositionPlan[];
} {
  const context = resolveCreativeBrainContext({
    workspaceId: params.workspaceId,
    pinnedIdentityVersionId: params.pinnedIdentityVersionId,
  });

  const requestedCount = Math.max(2, Math.min(4, Number(params.count || 4)));
  const primaryFamily: ContentStudioVisualFamily =
    params.primaryFamily && (ALL_CREATIVE_BRAIN_FAMILIES as readonly string[]).includes(params.primaryFamily)
      ? params.primaryFamily
      : context.preferredVisualFamilies[0] || "editorial_luxury";

  // Build ordered diverse family candidates avoiding repetition when possible
  const recentSet = new Set(context.recentVisualFamilies.slice(0, 3));
  const candidateFamilies: ContentStudioVisualFamily[] = [primaryFamily];
  const rotatedPool = [
    ...context.preferredVisualFamilies,
    ...ALL_CREATIVE_BRAIN_FAMILIES,
  ];
  for (const fam of rotatedPool) {
    if (!candidateFamilies.includes(fam) && (!recentSet.has(fam) || candidateFamilies.length < 3)) {
      candidateFamilies.push(fam);
    }
  }
  for (const fam of ALL_CREATIVE_BRAIN_FAMILIES) {
    if (!candidateFamilies.includes(fam)) candidateFamilies.push(fam);
  }

  // Distinct structural overrides per variation slot so every option is genuinely different in layout
  const variationModifiers: Array<{
    label: string;
    rationale: string;
    layoutStructureId: CreativeBrainLayoutStructureId;
    balance: CreativeBrainPaletteBalance;
    music: string;
    badge: string;
    texture: string;
    headlineStyle: string;
  }> = [
    {
      label: "Signature Direction",
      rationale: "Primary composition balanced for clarity, artist identity, and platform readability.",
      layoutStructureId: FAMILY_BLUEPRINTS[primaryFamily].layoutStructureId,
      balance: FAMILY_BLUEPRINTS[primaryFamily].paletteBalance,
      music: FAMILY_BLUEPRINTS[primaryFamily].musicElementId,
      badge: FAMILY_BLUEPRINTS[primaryFamily].stickerBadgeId,
      texture: FAMILY_BLUEPRINTS[primaryFamily].graphicTextureId,
      headlineStyle: FAMILY_BLUEPRINTS[primaryFamily].headlineTreatmentId,
    },
    {
      label: "Editorial Column Variation",
      rationale: "Structured broadsheet split contrasting clear display type with clean negative space.",
      layoutStructureId:
        FAMILY_BLUEPRINTS[primaryFamily].layoutStructureId === "split_editorial"
          ? "type_column_promo"
          : "split_editorial",
      balance:
        FAMILY_BLUEPRINTS[primaryFamily].paletteBalance === "light_editorial"
          ? "dark_dominant"
          : "light_editorial",
      music: "music_waveform_cadence",
      badge: "badge_edition_stamp",
      texture: "tex_blueprint_grid",
      headlineStyle: "head_clean_editorial",
    },
    {
      label: "Experimental Studio Variation",
      rationale: "Asymmetric modular geometry with acoustic motif and accent-split contrast.",
      layoutStructureId:
        FAMILY_BLUEPRINTS[primaryFamily].layoutStructureId === "experimental_modular"
          ? "listening_card"
          : "experimental_modular",
      balance: "accent_split",
      music: "music_daw_timecode",
      badge: "badge_circular_seal",
      texture: "tex_halftone_dots",
      headlineStyle: "head_stacked_kinetic",
    },
    {
      label: "Archival Poster Variation",
      rationale: "High-presence poster framing with framed headline plate and archival edge marks.",
      layoutStructureId:
        FAMILY_BLUEPRINTS[primaryFamily].layoutStructureId === "kinetic_poster"
          ? "archival_collage"
          : "kinetic_poster",
      balance: context.identityState === "approved" ? "dark_dominant" : "warm_earth",
      music: "music_vinyl_grooves",
      badge: "badge_edition_stamp",
      texture: "tex_film_grain",
      headlineStyle: "head_boxed_plate",
    },
  ];

  const variations: CreativeBrainCompositionPlan[] = [];
  const usedLayoutSet = new Set<string>();
  const seed = Number(params.seedOffset || 0);

  for (let i = 0; i < requestedCount; i++) {
    const mod = variationModifiers[(i + seed) % variationModifiers.length];
    const fam = i === 0 ? primaryFamily : candidateFamilies[(i + seed) % candidateFamilies.length];
    const bp = FAMILY_BLUEPRINTS[fam] || FAMILY_BLUEPRINTS.editorial_luxury;

    // Guarantee each variation uses a distinct layoutStructureId
    let chosenLayout = mod.layoutStructureId;
    if (usedLayoutSet.has(chosenLayout)) {
      const alt = variationModifiers.find((m) => !usedLayoutSet.has(m.layoutStructureId));
      chosenLayout = alt ? alt.layoutStructureId : bp.layoutStructureId;
    }
    usedLayoutSet.add(chosenLayout);

    const elements = buildBlueprintElements(fam, params.aspectRatio, {
      layoutStructureId: chosenLayout,
      paletteBalance: mod.balance,
      musicElementId: mod.music,
      stickerBadgeId: mod.badge,
      graphicTextureId: mod.texture,
      headlineTreatmentId: mod.headlineStyle,
      imageCompositionId:
        params.hasArtistPhoto && chosenLayout !== "type_column_promo"
          ? chosenLayout === "portrait_aperture" || chosenLayout === "experimental_modular"
            ? "img_comp_hero_aperture"
            : chosenLayout === "listening_card" || chosenLayout === "woven_horizon"
            ? "img_comp_centered_sleeve"
            : "img_comp_split_right"
          : "img_comp_typographic_void",
    });

    const palette = resolvePaletteForBalance(context.palette, elements.paletteBalance);
    const diversityKey = `${fam}:${elements.layoutStructureId}:${elements.paletteBalance}:${elements.musicElementId}`;

    const plan: CreativeBrainCompositionPlan = {
      id: `cbplan_${Date.now().toString(36)}_${i}_${Math.random().toString(36).slice(2, 6)}`,
      variationIndex: i + 1,
      title: `${mod.label} · ${fam.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())}`,
      rationale: mod.rationale,
      visualFamily: fam,
      aspectRatio: params.aspectRatio,
      identityState: context.identityState,
      ...(context.approvedIdentityVersionId
        ? {
            approvedIdentityVersionId: context.approvedIdentityVersionId,
            approvedIdentityVersionNumber: context.approvedIdentityVersionNumber,
          }
        : {}),
      elements,
      palette,
      diversityKey,
    };

    plan.qcSummary = validateCreativeCompositionQc({
      aspectRatio: params.aspectRatio,
      plan,
      identityState: context.identityState,
      approvedIdentityVersionId: context.approvedIdentityVersionId,
      headline: params.headline,
      subline: params.subline,
      ctaText: params.ctaText,
      hasArtistPhoto: params.hasArtistPhoto,
      artistPhotoBuffer: params.artistPhotoBuffer,
    });

    variations.push(plan);
  }

  return { context, variations };
}
