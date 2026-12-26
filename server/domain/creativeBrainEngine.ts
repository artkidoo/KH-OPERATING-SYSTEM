import crypto from "node:crypto";
import { db } from "../db";
import { getApprovedCreativeIdentity } from "./creativeIdentityGovernance";
import { getWorkspaceApprovedNonReleasePhotos, type ApprovedNonReleasePhoto } from "./artistContentProducer";
import {
  ALL_CREATIVE_BRAIN_FAMILIES,
  getDefaultPlatformStructureForRatio,
  sanitizeElementOverrides,
  validateElementCompatibility,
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

export const FAMILY_BLUEPRINT_VARIANTS: Record<ContentStudioVisualFamily, ReadonlyArray<Partial<FamilyBlueprint> & { label: string; rationale: string; noPhoto?: boolean }>> = {
  editorial_luxury: [
    {
      label: "Broadsheet Feature",
      rationale: "Asymmetric two-column editorial balance with serif display and cotton-rag restraint.",
      layoutStructureId: "split_editorial",
      typographySystemId: "typo_editorial_serif",
      headlineTreatmentId: "head_clean_editorial",
      imageCompositionId: "img_comp_split_right",
      backgroundTreatmentId: "bg_editorial_paper",
      frameBorderId: "frame_gallery_double",
      paletteBalance: "light_editorial",
    },
    {
      label: "Arch Gallery Portrait",
      rationale: "Domed architectural frame elevating portrait storytelling with calm negative space.",
      layoutStructureId: "portrait_aperture",
      typographySystemId: "typo_vertical_editorial",
      headlineTreatmentId: "head_vertical_spine",
      imageCompositionId: "img_comp_arch_aperture",
      portraitCropId: "crop_editorial_warm",
      backgroundTreatmentId: "bg_solid_matte",
      paletteBalance: "dark_dominant",
    },
    {
      label: "Manifesto Type Column",
      rationale: "Portrait-free literary statement anchored by section numeral and hairline rule.",
      layoutStructureId: "type_column_promo",
      typographySystemId: "typo_editorial_serif",
      headlineTreatmentId: "head_clean_editorial",
      imageCompositionId: "img_comp_typographic_void",
      backgroundTreatmentId: "bg_editorial_paper",
      decorativeDetailId: "deco_section_numeral",
      paletteBalance: "light_editorial",
      noPhoto: true,
    },
  ],
  cinematic_portrait: [
    {
      label: "Atmospheric Aperture",
      rationale: "Wide dramatic frame with lower tonal scrim protecting poised serif storytelling.",
      layoutStructureId: "portrait_aperture",
      typographySystemId: "typo_serif_grotesk",
      headlineTreatmentId: "head_clean_editorial",
      imageCompositionId: "img_comp_full_bleed",
      portraitCropId: "crop_editorial_warm",
      backgroundTreatmentId: "bg_radial_spotlight",
      paletteBalance: "dark_dominant",
    },
    {
      label: "Blurred Mood Backdrop",
      rationale: "Atmospherically softened backdrop portrait supporting centered editorial sleeve.",
      layoutStructureId: "listening_card",
      typographySystemId: "typo_vertical_editorial",
      headlineTreatmentId: "head_centered_sleeve",
      imageCompositionId: "img_comp_arch_aperture",
      backgroundTreatmentId: "bg_image_backdrop",
      geometricShapeId: "geo_abstract_arcs",
      paletteBalance: "dark_dominant",
    },
    {
      label: "Monochrome Silhouette Split",
      rationale: "Quiet spotlight composition built around geometric acoustic rings when no photo is used.",
      layoutStructureId: "split_editorial",
      typographySystemId: "typo_editorial_serif",
      headlineTreatmentId: "head_vertical_spine",
      imageCompositionId: "img_comp_typographic_void",
      backgroundTreatmentId: "bg_radial_spotlight",
      geometricShapeId: "geo_concentric_rings",
      paletteBalance: "dark_dominant",
      noPhoto: true,
    },
  ],
  brutalist_typography: [
    {
      label: "Diagonal Poster Plate",
      rationale: "High-impact angled split field with boxed impact headline and halftone matrix.",
      layoutStructureId: "kinetic_poster",
      typographySystemId: "typo_brutal_display",
      headlineTreatmentId: "head_boxed_plate",
      imageCompositionId: "img_comp_split_right",
      portraitCropId: "crop_monochrome_contrast",
      backgroundTreatmentId: "bg_diagonal_split",
      paletteBalance: "accent_split",
    },
    {
      label: "Layered Offset Monolith",
      rationale: "Bold vertical split canvas with dual-pass layered shadow headline.",
      layoutStructureId: "type_column_promo",
      typographySystemId: "typo_layered_poster",
      headlineTreatmentId: "head_layered_shadow",
      imageCompositionId: "img_comp_typographic_void",
      backgroundTreatmentId: "bg_split_vertical",
      geometricShapeId: "geo_editorial_grid_bars",
      paletteBalance: "dark_dominant",
      noPhoto: true,
    },
    {
      label: "Duotone Outlined Poster",
      rationale: "Hollow display stroke headline paired with artist-palette duotone portrait card.",
      layoutStructureId: "experimental_modular",
      typographySystemId: "typo_outlined_display",
      headlineTreatmentId: "head_outlined_stroke",
      imageCompositionId: "img_comp_overlapping_split",
      portraitCropId: "crop_true_duotone",
      backgroundTreatmentId: "bg_solid_matte",
      paletteBalance: "dark_dominant",
    },
  ],
  creative_collage: [
    {
      label: "Archival Contact Sheet",
      rationale: "Perforated film strip, taped matte card, and tactile studio note container.",
      layoutStructureId: "archival_collage",
      typographySystemId: "typo_serif_grotesk",
      headlineTreatmentId: "head_clean_editorial",
      imageCompositionId: "img_comp_overlapping_split",
      portraitCropId: "crop_editorial_warm",
      backgroundTreatmentId: "bg_solid_matte",
      collageElementId: "col_taped_matte",
      paletteBalance: "dark_dominant",
    },
    {
      label: "Studio Paper Essay",
      rationale: "Cotton paper ground layered with shadow matte card and catalogue index marks.",
      layoutStructureId: "split_editorial",
      typographySystemId: "typo_layered_poster",
      headlineTreatmentId: "head_layered_shadow",
      imageCompositionId: "img_comp_overlapping_split",
      backgroundTreatmentId: "bg_editorial_paper",
      graphicTextureId: "tex_paper_fibers",
      decorativeDetailId: "deco_archive_index",
      paletteBalance: "light_editorial",
    },
    {
      label: "Typographic Tape Proof",
      rationale: "Text-first studio proof sheet framed in dashed contact-sheet margins.",
      layoutStructureId: "type_column_promo",
      typographySystemId: "typo_modern_sans_mono",
      headlineTreatmentId: "head_boxed_plate",
      imageCompositionId: "img_comp_typographic_void",
      backgroundTreatmentId: "bg_editorial_paper",
      frameBorderId: "frame_dashed_archive",
      decorativeDetailId: "deco_archive_index",
      paletteBalance: "light_editorial",
      noPhoto: true,
    },
  ],
  minimalist_music: [
    {
      label: "Centered Listening Sleeve",
      rationale: "Balanced sleeve centerpiece with calm waveform cadence and generous margins.",
      layoutStructureId: "listening_card",
      typographySystemId: "typo_modern_sans_mono",
      headlineTreatmentId: "head_centered_sleeve",
      imageCompositionId: "img_comp_centered_sleeve",
      backgroundTreatmentId: "bg_solid_matte",
      musicElementId: "music_waveform_cadence",
      paletteBalance: "dark_dominant",
    },
    {
      label: "Medallion Acoustic Card",
      rationale: "Circular vinyl-inspired portrait medallion ringed by sweeping acoustic arcs.",
      layoutStructureId: "listening_card",
      typographySystemId: "typo_editorial_serif",
      headlineTreatmentId: "head_centered_sleeve",
      imageCompositionId: "img_comp_circular_frame",
      geometricShapeId: "geo_abstract_arcs",
      backgroundTreatmentId: "bg_editorial_paper",
      musicElementId: "music_vinyl_grooves",
      paletteBalance: "light_editorial",
    },
    {
      label: "Quiet Grid Liner Note",
      rationale: "Ultra-minimal pure typographic listening note on blueprint strata ground.",
      layoutStructureId: "split_editorial",
      typographySystemId: "typo_modern_sans_mono",
      headlineTreatmentId: "head_clean_editorial",
      imageCompositionId: "img_comp_typographic_void",
      backgroundTreatmentId: "bg_geometric_strata",
      decorativeDetailId: "deco_track_numbering",
      paletteBalance: "dark_dominant",
      noPhoto: true,
    },
  ],
  african_music_culture: [
    {
      label: "Woven Horizon Stage",
      rationale: "Top/bottom heritage bands and diamond lattice framing grounded cultural presence.",
      layoutStructureId: "woven_horizon",
      typographySystemId: "typo_brutal_display",
      headlineTreatmentId: "head_stacked_kinetic",
      imageCompositionId: "img_comp_centered_sleeve",
      portraitCropId: "crop_duotone_tint",
      backgroundTreatmentId: "bg_banded_heritage",
      geometricShapeId: "geo_woven_diamonds",
      paletteBalance: "warm_earth",
    },
    {
      label: "Arch Heritage Monograph",
      rationale: "Tall architectural arch window with warm exhibition framing and rhythmic ticks.",
      layoutStructureId: "portrait_aperture",
      typographySystemId: "typo_editorial_serif",
      headlineTreatmentId: "head_layered_shadow",
      imageCompositionId: "img_comp_arch_aperture",
      portraitCropId: "crop_color_rich",
      backgroundTreatmentId: "bg_geometric_strata",
      frameBorderId: "frame_gallery_double",
      paletteBalance: "warm_earth",
    },
    {
      label: "Rhythmic Culture Broadside",
      rationale: "Bold portrait-free heritage poster with woven diamond accents and duotone strata.",
      layoutStructureId: "type_column_promo",
      typographySystemId: "typo_layered_poster",
      headlineTreatmentId: "head_layered_shadow",
      imageCompositionId: "img_comp_typographic_void",
      backgroundTreatmentId: "bg_banded_heritage",
      geometricShapeId: "geo_woven_diamonds",
      decorativeDetailId: "deco_track_numbering",
      paletteBalance: "warm_earth",
      noPhoto: true,
    },
  ],
  contemporary_experimental: [
    {
      label: "Modular Index Matrix",
      rationale: "Offset vertical index rail paired with dynamic aperture and blueprint mesh.",
      layoutStructureId: "experimental_modular",
      typographySystemId: "typo_modern_sans_mono",
      headlineTreatmentId: "head_stacked_kinetic",
      imageCompositionId: "img_comp_hero_aperture",
      portraitCropId: "crop_monochrome_contrast",
      backgroundTreatmentId: "bg_radial_spotlight",
      paletteBalance: "accent_split",
    },
    {
      label: "Duotone Orbit Study",
      rationale: "Circular portrait study cut through sweeping arcs on controlled vertical split.",
      layoutStructureId: "listening_card",
      typographySystemId: "typo_outlined_display",
      headlineTreatmentId: "head_outlined_stroke",
      imageCompositionId: "img_comp_circular_frame",
      portraitCropId: "crop_true_duotone",
      backgroundTreatmentId: "bg_split_vertical",
      geometricShapeId: "geo_abstract_arcs",
      paletteBalance: "dark_dominant",
    },
    {
      label: "Kinetic Blueprint Essay",
      rationale: "Pure geometric studio composition led by vertical spine label and DAW timecode.",
      layoutStructureId: "type_column_promo",
      typographySystemId: "typo_vertical_editorial",
      headlineTreatmentId: "head_vertical_spine",
      imageCompositionId: "img_comp_typographic_void",
      backgroundTreatmentId: "bg_geometric_strata",
      musicElementId: "music_daw_timecode",
      paletteBalance: "accent_split",
      noPhoto: true,
    },
  ],
  typography_led_promo: [
    {
      label: "Architectural Type Column",
      rationale: "Oversized vertical typographic focal stack with crisp hairline discipline.",
      layoutStructureId: "type_column_promo",
      typographySystemId: "typo_brutal_display",
      headlineTreatmentId: "head_boxed_plate",
      imageCompositionId: "img_comp_typographic_void",
      backgroundTreatmentId: "bg_editorial_paper",
      paletteBalance: "light_editorial",
      noPhoto: true,
    },
    {
      label: "Outlined Split Promo",
      rationale: "Dual-column split background pairing hollow stroke headline with bold action plaque.",
      layoutStructureId: "kinetic_poster",
      typographySystemId: "typo_outlined_display",
      headlineTreatmentId: "head_outlined_stroke",
      imageCompositionId: "img_comp_typographic_void",
      backgroundTreatmentId: "bg_split_vertical",
      geometricShapeId: "geo_editorial_grid_bars",
      paletteBalance: "dark_dominant",
      noPhoto: true,
    },
    {
      label: "Layered Spine Announcement",
      rationale: "Offset layered typography accompanied by vertical edition spine and waveform.",
      layoutStructureId: "split_editorial",
      typographySystemId: "typo_layered_poster",
      headlineTreatmentId: "head_vertical_spine",
      imageCompositionId: "img_comp_typographic_void",
      backgroundTreatmentId: "bg_solid_matte",
      decorativeDetailId: "deco_track_numbering",
      paletteBalance: "dark_dominant",
      noPhoto: true,
    },
  ],
};

function makeDeterministicPlanId(seed: string, index: number): string {
  const hash = crypto.createHash("sha256").update(`${seed}::slot:${index}`).digest("hex").slice(0, 12);
  return `cbplan_${hash}`;
}

/**
 * Generates genuinely distinct compositional variations (differing in layout structure,
 * typography pairing, headline treatment, image placement/frame, background treatment,
 * graphic language, and color balance within the artist's approved identity or organic DNA palette).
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
  deterministicSeed?: string;
  variationSlotIndex?: number;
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
  const baseSeed =
    params.deterministicSeed ||
    `${params.workspaceId}:${params.aspectRatio}:${primaryFamily}:${params.headline.slice(0, 60)}:${seed}`;

  for (let i = 0; i < requestedCount; i++) {
    const slotIdx = typeof params.variationSlotIndex === "number" ? params.variationSlotIndex + i : i;
    const mod = variationModifiers[(slotIdx + seed) % variationModifiers.length];
    const fam = i === 0 && typeof params.variationSlotIndex !== "number"
      ? primaryFamily
      : candidateFamilies[(slotIdx + seed) % candidateFamilies.length];
    const bp = FAMILY_BLUEPRINTS[fam] || FAMILY_BLUEPRINTS.editorial_luxury;
    const famVariants = FAMILY_BLUEPRINT_VARIANTS[fam] || [];
    const chosenVariant =
      famVariants.length > 0
        ? famVariants[(slotIdx + seed) % famVariants.length]
        : null;

    // Guarantee each variation uses a distinct layoutStructureId
    let chosenLayout = chosenVariant?.layoutStructureId || mod.layoutStructureId;
    if (usedLayoutSet.has(chosenLayout)) {
      const alt = variationModifiers.find((m) => !usedLayoutSet.has(m.layoutStructureId));
      chosenLayout = alt ? alt.layoutStructureId : bp.layoutStructureId;
    }
    usedLayoutSet.add(chosenLayout);

    // Choose headline scale automatically based on headline length so long headlines stay balanced
    const autoHeadlineScale =
      params.headline.length > 68 ? "compact" : params.headline.length <= 28 ? "display" : "balanced";

    const allowPhotoForSlot = Boolean(params.hasArtistPhoto) && !chosenVariant?.noPhoto && chosenLayout !== "type_column_promo";
    let imageCompositionId = chosenVariant?.imageCompositionId || mod.layoutStructureId;
    if (!allowPhotoForSlot) {
      imageCompositionId = "img_comp_typographic_void";
    } else if (
      imageCompositionId === "img_comp_typographic_void" ||
      !["img_comp_split_right", "img_comp_hero_aperture", "img_comp_centered_sleeve", "img_comp_full_bleed", "img_comp_circular_frame", "img_comp_arch_aperture", "img_comp_overlapping_split"].includes(imageCompositionId)
    ) {
      imageCompositionId =
        chosenLayout === "portrait_aperture" || chosenLayout === "experimental_modular"
          ? "img_comp_hero_aperture"
          : chosenLayout === "listening_card" || chosenLayout === "woven_horizon"
          ? "img_comp_centered_sleeve"
          : "img_comp_split_right";
    }

    // Avoid incompatible outlined-headline + image-backdrop pairing automatically
    let chosenHeadlineStyle = chosenVariant?.headlineTreatmentId || mod.headlineStyle;
    const chosenBg =
      chosenVariant?.backgroundTreatmentId === "bg_image_backdrop" && !allowPhotoForSlot
        ? "bg_solid_matte"
        : chosenVariant?.backgroundTreatmentId || bp.backgroundTreatmentId;
    if (chosenHeadlineStyle === "head_outlined_stroke" && chosenBg === "bg_image_backdrop") {
      chosenHeadlineStyle = "head_clean_editorial";
    }

    const elements = buildBlueprintElements(fam, params.aspectRatio, {
      ...(chosenVariant
        ? {
            typographySystemId: chosenVariant.typographySystemId,
            portraitCropId: chosenVariant.portraitCropId,
            geometricShapeId: chosenVariant.geometricShapeId,
            frameBorderId: chosenVariant.frameBorderId,
            collageElementId: chosenVariant.collageElementId,
            decorativeDetailId: chosenVariant.decorativeDetailId,
          }
        : {}),
      layoutStructureId: chosenLayout,
      paletteBalance: chosenVariant?.paletteBalance || mod.balance,
      musicElementId: chosenVariant?.musicElementId || mod.music,
      stickerBadgeId: chosenVariant?.stickerBadgeId || mod.badge,
      graphicTextureId: chosenVariant?.graphicTextureId || mod.texture,
      headlineTreatmentId: chosenHeadlineStyle,
      backgroundTreatmentId: chosenBg,
      imageCompositionId,
      headlineScale: autoHeadlineScale,
      useApprovedPhoto: allowPhotoForSlot,
    });

    const palette = resolvePaletteForBalance(context.palette, elements.paletteBalance);
    const diversityKey = `${fam}:${elements.layoutStructureId}:${elements.typographySystemId}:${elements.headlineTreatmentId}:${elements.backgroundTreatmentId}:${elements.imageCompositionId}:${elements.paletteBalance}`;

    const plan: CreativeBrainCompositionPlan = {
      id: params.deterministicSeed
        ? makeDeterministicPlanId(`${baseSeed}:s${seed}`, slotIdx)
        : `cbplan_${crypto.createHash("sha256").update(`${baseSeed}:${slotIdx}:${Date.now()}`).digest("hex").slice(0, 12)}`,
      variationIndex: i + 1,
      title: `${chosenVariant?.label || mod.label} · ${fam.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())}`,
      rationale: chosenVariant?.rationale || mod.rationale,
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

    const compatibilityWarnings = validateElementCompatibility(elements, {
      hasPhoto: allowPhotoForSlot,
      family: fam,
      aspectRatio: params.aspectRatio,
    });
    const qc = validateCreativeCompositionQc({
      aspectRatio: params.aspectRatio,
      plan,
      identityState: context.identityState,
      approvedIdentityVersionId: context.approvedIdentityVersionId,
      artistName: context.artistName,
      headline: params.headline,
      subline: params.subline,
      ctaText: params.ctaText,
      hasArtistPhoto: allowPhotoForSlot,
      artistPhotoBuffer: allowPhotoForSlot ? params.artistPhotoBuffer : null,
    });
    if (compatibilityWarnings.length > 0) {
      qc.warningsCount += compatibilityWarnings.length;
      for (const msg of compatibilityWarnings) {
        qc.checks.push({
          id: `qc_compat_${qc.checks.length}`,
          category: "bounds",
          label: "Element Compatibility",
          status: "warn",
          detail: msg,
        });
      }
    }
    plan.qcSummary = qc;

    variations.push(plan);
  }

  return { context, variations };
}

/**
 * Regenerates a single variation slot deterministically with a fresh layout & element
 * pairing without replacing the operator's other choices.
 */
export function regenerateSingleVariation(params: {
  workspaceId: string;
  aspectRatio: ArtistContentStudioAspectRatio;
  primaryFamily?: ContentStudioVisualFamily;
  headline: string;
  subline: string;
  ctaText?: string;
  hasArtistPhoto?: boolean;
  artistPhotoBuffer?: Buffer | null;
  pinnedIdentityVersionId?: string | null;
  slotIndex: number;
  seedOffset: number;
  deterministicSeed?: string;
}): {
  context: CreativeBrainResolvedContext;
  variation: CreativeBrainCompositionPlan;
} {
  const { context, variations } = generateCreativeBrainVariations({
    ...params,
    count: 2,
    variationSlotIndex: params.slotIndex,
    seedOffset: params.seedOffset + 1,
  });
  return { context, variation: { ...variations[0], variationIndex: params.slotIndex + 1 } };
}
