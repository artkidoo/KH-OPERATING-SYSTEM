import crypto from "node:crypto";
import { db } from "../db.js";
import type { ArtistStyleSignature } from "./artistStyleEngine.js";

export const DESIGN_MASTER_FOUNDATION_VERSION = "2.0.0";
export const MAX_TEMPLATE_USAGE_HISTORY = 500;

export type DesignMasterFamilyId =
  | "editorial_luxury"
  | "cinematic_portrait"
  | "brutalist_typography"
  | "contemporary_collage"
  | "minimalist_music"
  | "african_music_culture"
  | "experimental_alternative";

export type DesignMasterStatus = "active" | "draft" | "deprecated";

export type DesignMasterProductionType =
  | "release_campaign"
  | "content_studio"
  | "promo_pack"
  | "cover_concept"
  | "press_kit";

export type DesignMasterAspectRatio = "1:1" | "4:5" | "9:16" | "16:9";

export type DesignMasterPlatformId =
  | "instagram_square"
  | "instagram_portrait"
  | "instagram_story"
  | "facebook_post"
  | "whatsapp_status"
  | "tiktok_vertical"
  | "x_post"
  | "youtube_community";

export interface DesignMasterDimensionSpec {
  aspectRatio: DesignMasterAspectRatio;
  width: number;
  height: number;
  label: string;
}

export interface DesignMasterFamilyMeta {
  id: DesignMasterFamilyId;
  name: string;
  targetCount: number;
  summary: string;
  visualEthos: string;
  defaultMode: "dark" | "light" | "adaptive";
  genreAffinities: string[];
  contentStudioFamilyId: string;
}

export interface DesignMasterCompositionSpec {
  archetype: string;
  gridColumns: number;
  negativeSpacePct: number;
  safeAreaPct: { top: number; right: number; bottom: number; left: number };
  imagePlacement: {
    fitMode: "cover" | "contain" | "matte_inset" | "none";
    focalBias: "center" | "top" | "upper_third" | "left" | "right";
    rotationDeg: number;
    maskShape: "rect" | "arch" | "circle" | "chamfer" | "strip" | "split" | "duotone_window" | "none";
    borderStyle: "none" | "hairline" | "double_rule" | "heavy_rule" | "polaroid_matte" | "corner_crop";
    scrimOverlay: "none" | "bottom_gradient" | "full_subtle" | "duotone_wash" | "side_vignette";
  };
  structuralAccent: string;
  description: string;
}

export interface DesignMasterTypographySpec {
  displayFont: string;
  bodyFont: string;
  monoFont: string;
  headlineCase: "upper" | "title" | "sentence" | "mixed";
  scaleRatio: number;
  trackingEm: number;
  alignment: "left" | "center" | "right" | "split";
  maxHeadlineChars: number;
  maxSublineChars: number;
  maxHeadlineLines: number;
}

export interface DesignMasterColorRules {
  modePreference: "dark" | "light" | "adaptive";
  usesArtistPrimary: boolean;
  usesArtistAccent: boolean;
  usesCoverTint: boolean;
  contrastFloor: number;
  backgroundTreatment:
    | "solid_matte"
    | "radial_glow"
    | "split_duotone"
    | "paper_grain"
    | "band_horizon"
    | "diagonal_field"
    | "swiss_grid"
    | "architectural_rule"
    | "gradient_wash"
    | "halftone_field";
  surfaceStyle: "flat" | "editorial_card" | "bordered_frame" | "elevated_plate" | "translucent_strip";
}

export interface DesignMasterCopyPlacement {
  eyebrowSlot: "top_left" | "top_center" | "top_right" | "spine_left" | "bottom_left" | "none";
  headlineSlot: "upper" | "center" | "lower" | "left_column" | "right_column" | "over_scrim" | "split_bands";
  sublineSlot: "below_headline" | "bottom_bar" | "opposite_column" | "corner_caption" | "footer_ledger";
  ctaSlot: "bottom_left" | "bottom_center" | "bottom_right" | "pill_bar" | "inline_arrow";
  metadataSlot: "top_bar" | "bottom_rule" | "vertical_spine" | "corner_index" | "none";
}

export interface DesignMasterQcRules {
  minContrastRatio: number;
  minSourcePhotoPx: number;
  maxCropDistortionRatio: number;
  requireSafeMargins: boolean;
  disallowUnapprovedIdentity: boolean;
  requireReadableAtThumbnailPx: number;
}

export interface DesignMasterCompatibility {
  genreAffinities: string[];
  moodAffinities: string[];
  campaignObjectives: Array<
    "launch_single" | "album_rollout" | "audience_growth" | "visual_storytelling" | "cultural_moment" | "press_editorial"
  >;
  deliverableStages: Array<"foundation" | "pre_release" | "release_day" | "post_release" | "evergreen">;
  supportsPortraitPhoto: boolean;
  supportsReleaseArtwork: boolean;
  supportsTypographicOnly: boolean;
  avoidWhen: string[];
}

export interface DesignMasterSpec {
  id: string;
  name: string;
  family: DesignMasterFamilyId;
  version: string;
  status: DesignMasterStatus;
  deprecatedById?: string;
  description: string;
  supportedProductionTypes: DesignMasterProductionType[];
  supportedDimensions: DesignMasterDimensionSpec[];
  supportedPlatforms: DesignMasterPlatformId[];
  composition: DesignMasterCompositionSpec;
  typography: DesignMasterTypographySpec;
  colorRules: DesignMasterColorRules;
  requiredAssets: Array<"artist_name" | "headline">;
  optionalAssets: Array<"release_artwork" | "artist_photo" | "subline" | "cta" | "release_date" | "credits" | "lyric_excerpt">;
  fallbackBehavior: string;
  copyPlacement: DesignMasterCopyPlacement;
  renderingSpec: {
    renderer: "sharp_resvg" | "imagemagick_native" | "dual";
    contentStudioLayoutId: string;
    motif: ArtistStyleSignature["motif"];
    visualElements: string[];
  };
  qcRules: DesignMasterQcRules;
  compatibility: DesignMasterCompatibility;
}

export interface DesignMasterUsageRecord {
  id: string;
  templateId: string;
  templateVersion: string;
  family: DesignMasterFamilyId;
  workspaceId: string;
  releaseId?: string;
  contentItemId?: string;
  productionType: DesignMasterProductionType;
  selectionMode: "intelligent_auto" | "admin_override" | "manual";
  actorId: string;
  usedAt: string;
}

export interface PersistedTemplateRegistryState {
  version: string;
  customMasters: DesignMasterSpec[];
  statusOverrides: Record<string, { status: DesignMasterStatus; deprecatedById?: string; version?: string; updatedAt: string; updatedBy: string; note?: string }>;
  usageHistory: DesignMasterUsageRecord[];
  updatedAt: string;
}

export const STANDARD_DIMENSIONS: Record<DesignMasterAspectRatio, DesignMasterDimensionSpec> = {
  "1:1": { aspectRatio: "1:1", width: 1080, height: 1080, label: "Square (1080×1080)" },
  "4:5": { aspectRatio: "4:5", width: 1080, height: 1350, label: "Portrait (1080×1350)" },
  "9:16": { aspectRatio: "9:16", width: 1080, height: 1920, label: "Vertical Story (1080×1920)" },
  "16:9": { aspectRatio: "16:9", width: 1280, height: 720, label: "Landscape (1280×720)" },
};

const ALL_DIM_KEYS: DesignMasterAspectRatio[] = ["1:1", "4:5", "9:16", "16:9"];
const SOCIAL_DIM_KEYS: DesignMasterAspectRatio[] = ["1:1", "4:5", "9:16"];
const FEED_WIDE_DIM_KEYS: DesignMasterAspectRatio[] = ["1:1", "4:5", "16:9"];
const PORTRAIT_STORY_DIM_KEYS: DesignMasterAspectRatio[] = ["4:5", "9:16"];

function dims(keys: DesignMasterAspectRatio[]): DesignMasterDimensionSpec[] {
  return keys.map((k) => STANDARD_DIMENSIONS[k]);
}

function platformsForDims(keys: DesignMasterAspectRatio[]): DesignMasterPlatformId[] {
  const out = new Set<DesignMasterPlatformId>();
  if (keys.includes("1:1")) {
    out.add("instagram_square");
    out.add("facebook_post");
    out.add("youtube_community");
  }
  if (keys.includes("4:5")) {
    out.add("instagram_portrait");
    out.add("facebook_post");
  }
  if (keys.includes("9:16")) {
    out.add("instagram_story");
    out.add("whatsapp_status");
    out.add("tiktok_vertical");
  }
  if (keys.includes("16:9")) {
    out.add("x_post");
    out.add("youtube_community");
  }
  return Array.from(out);
}

export const DESIGN_MASTER_FAMILIES: readonly DesignMasterFamilyMeta[] = [
  {
    id: "editorial_luxury",
    name: "Editorial Luxury",
    targetCount: 8,
    summary: "Gallery-grade serif restraint, fine hairline framing, generous paper margins, and quiet magazine authority.",
    visualEthos: "High-fashion monograph meets independent record sleeve.",
    defaultMode: "adaptive",
    genreAffinities: ["soul", "r&b", "jazz", "classical", "afro-soul", "indie", "singer-songwriter", "pop"],
    contentStudioFamilyId: "editorial_luxury",
  },
  {
    id: "cinematic_portrait",
    name: "Cinematic Portrait",
    targetCount: 8,
    summary: "Atmospheric focal framing, controlled tonal scrims, widescreen letterbox cuts, and dramatic presence.",
    visualEthos: "35mm stills and auteur music video frames anchored on the artist.",
    defaultMode: "dark",
    genreAffinities: ["r&b", "alt-r&b", "hip-hop", "soul", "pop", "rock", "electronic", "afro-fusion"],
    contentStudioFamilyId: "cinematic_portrait",
  },
  {
    id: "brutalist_typography",
    name: "Brutalist Typography",
    targetCount: 8,
    summary: "Monumental grotesque type blocks, stark high-contrast tension, architectural grid dividers, and bold cadence.",
    visualEthos: "Independent print posters and Swiss-punk club flyers built for thumb-stopping clarity.",
    defaultMode: "adaptive",
    genreAffinities: ["hip-hop", "rap", "trap", "drill", "punk", "rock", "grime", "electronic", "house", "techno"],
    contentStudioFamilyId: "brutalist_typography",
  },
  {
    id: "contemporary_collage",
    name: "Contemporary Collage",
    targetCount: 8,
    summary: "Layered archival plates, angled matte prints, tactile tape/grain cues, and curated contact-sheet storytelling.",
    visualEthos: "Zine archives, darkroom contact sheets, and studio scrapbooks with editorial polish.",
    defaultMode: "adaptive",
    genreAffinities: ["indie", "alt", "hip-hop", "lo-fi", "lofi", "afrobeats", "bedroom", "pop", "folk"],
    contentStudioFamilyId: "creative_collage",
  },
  {
    id: "minimalist_music",
    name: "Minimalist Music",
    targetCount: 8,
    summary: "Clean sleeve geometry, disciplined negative space, acoustic clarity, and calm typographic precision.",
    visualEthos: "Scandinavian vinyl packaging and museum-quiet digital listening cards.",
    defaultMode: "adaptive",
    genreAffinities: ["ambient", "piano", "classical", "acoustic", "minimal", "folk", "lofi", "electronic", "r&b"],
    contentStudioFamilyId: "minimalist_music",
  },
  {
    id: "african_music_culture",
    name: "African Music Culture",
    targetCount: 5,
    summary: "Contemporary Lagos, Accra, Nairobi, Johannesburg, and diaspora editorial design honoring warm architecture and rhythmic modernism.",
    visualEthos: "Modern Pan-African photography, warm mineral palettes, and bold typographic sophistication without clichés.",
    defaultMode: "adaptive",
    genreAffinities: ["afrobeats", "afro-fusion", "amapiano", "highlife", "alte", "afro-soul", "afro-pop", "gqom", "juju", "fuji"],
    contentStudioFamilyId: "african_music_culture",
  },
  {
    id: "experimental_alternative",
    name: "Experimental / Alternative",
    targetCount: 5,
    summary: "Asymmetric modular geometry, vertical spines, optical focal rings, and unexpected typographic counterweights.",
    visualEthos: "Left-field art-school releases, genre-bending sound essays, and kinetic visual worlds.",
    defaultMode: "adaptive",
    genreAffinities: ["experimental", "alternative", "alt", "alte", "hyperpop", "ambient", "synth", "electronic", "jazz", "art-pop"],
    contentStudioFamilyId: "contemporary_experimental",
  },
] as const;

export const DESIGN_MASTER_FAMILY_MAP = new Map<DesignMasterFamilyId, DesignMasterFamilyMeta>(
  DESIGN_MASTER_FAMILIES.map((f) => [f.id, f])
);

const DEFAULT_QC: DesignMasterQcRules = {
  minContrastRatio: 4.5,
  minSourcePhotoPx: 420,
  maxCropDistortionRatio: 2.35,
  requireSafeMargins: true,
  disallowUnapprovedIdentity: true,
  requireReadableAtThumbnailPx: 64,
};

interface MasterSeedInput {
  id: string;
  name: string;
  family: DesignMasterFamilyId;
  description: string;
  dimKeys: DesignMasterAspectRatio[];
  productionTypes?: DesignMasterProductionType[];
  archetype: string;
  gridColumns: number;
  negativeSpacePct: number;
  safePct?: number;
  fitMode: DesignMasterCompositionSpec["imagePlacement"]["fitMode"];
  focalBias?: DesignMasterCompositionSpec["imagePlacement"]["focalBias"];
  rotationDeg?: number;
  maskShape: DesignMasterCompositionSpec["imagePlacement"]["maskShape"];
  borderStyle: DesignMasterCompositionSpec["imagePlacement"]["borderStyle"];
  scrimOverlay: DesignMasterCompositionSpec["imagePlacement"]["scrimOverlay"];
  structuralAccent: string;
  displayFont: string;
  bodyFont: string;
  monoFont?: string;
  headlineCase: DesignMasterTypographySpec["headlineCase"];
  scaleRatio: number;
  trackingEm?: number;
  alignment: DesignMasterTypographySpec["alignment"];
  maxHeadlineChars?: number;
  maxSublineChars?: number;
  modePreference: "dark" | "light" | "adaptive";
  backgroundTreatment: DesignMasterColorRules["backgroundTreatment"];
  surfaceStyle: DesignMasterColorRules["surfaceStyle"];
  eyebrowSlot: DesignMasterCopyPlacement["eyebrowSlot"];
  headlineSlot: DesignMasterCopyPlacement["headlineSlot"];
  sublineSlot: DesignMasterCopyPlacement["sublineSlot"];
  ctaSlot: DesignMasterCopyPlacement["ctaSlot"];
  metadataSlot: DesignMasterCopyPlacement["metadataSlot"];
  contentStudioLayoutId: string;
  motif: ArtistStyleSignature["motif"];
  visualElements: string[];
  moodAffinities: string[];
  objectives: DesignMasterCompatibility["campaignObjectives"];
  stages: DesignMasterCompatibility["deliverableStages"];
  supportsPortrait?: boolean;
  supportsArtwork?: boolean;
  supportsTypoOnly?: boolean;
  avoidWhen: string[];
}

function buildMaster(s: MasterSeedInput): DesignMasterSpec {
  const familyMeta = DESIGN_MASTER_FAMILY_MAP.get(s.family)!;
  const safeBase = s.safePct ?? 7;
  const supportedDimensions = dims(s.dimKeys);
  return {
    id: s.id,
    name: s.name,
    family: s.family,
    version: "1.0.0",
    status: "active",
    description: s.description,
    supportedProductionTypes: s.productionTypes || [
      "release_campaign",
      "content_studio",
      "promo_pack",
      "cover_concept",
      "press_kit",
    ],
    supportedDimensions,
    supportedPlatforms: platformsForDims(s.dimKeys),
    composition: {
      archetype: s.archetype,
      gridColumns: s.gridColumns,
      negativeSpacePct: s.negativeSpacePct,
      safeAreaPct: {
        top: s.dimKeys.includes("9:16") ? Math.max(10, safeBase + 2) : safeBase,
        right: safeBase,
        bottom: s.dimKeys.includes("9:16") ? Math.max(11, safeBase + 3) : safeBase,
        left: safeBase,
      },
      imagePlacement: {
        fitMode: s.fitMode,
        focalBias: s.focalBias || "center",
        rotationDeg: s.rotationDeg ?? 0,
        maskShape: s.maskShape,
        borderStyle: s.borderStyle,
        scrimOverlay: s.scrimOverlay,
      },
      structuralAccent: s.structuralAccent,
      description: s.description,
    },
    typography: {
      displayFont: s.displayFont,
      bodyFont: s.bodyFont,
      monoFont: s.monoFont || "DejaVu Sans Mono",
      headlineCase: s.headlineCase,
      scaleRatio: s.scaleRatio,
      trackingEm: s.trackingEm ?? 0,
      alignment: s.alignment,
      maxHeadlineChars: s.maxHeadlineChars ?? 56,
      maxSublineChars: s.maxSublineChars ?? 130,
      maxHeadlineLines: 3,
    },
    colorRules: {
      modePreference: s.modePreference,
      usesArtistPrimary: true,
      usesArtistAccent: true,
      usesCoverTint: s.supportsArtwork !== false,
      contrastFloor: 4.5,
      backgroundTreatment: s.backgroundTreatment,
      surfaceStyle: s.surfaceStyle,
    },
    requiredAssets: ["artist_name", "headline"],
    optionalAssets: [
      "release_artwork",
      "artist_photo",
      "subline",
      "cta",
      "release_date",
      "credits",
      "lyric_excerpt",
    ],
    fallbackBehavior:
      s.supportsTypoOnly === false
        ? "When portrait or cover art is unavailable, switches cleanly to a monochrome typographic plate using verified Artist DNA colours without inventing imagery."
        : "Designed to remain complete with pure typography and approved artist palette tokens whenever photography or cover art is omitted.",
    copyPlacement: {
      eyebrowSlot: s.eyebrowSlot,
      headlineSlot: s.headlineSlot,
      sublineSlot: s.sublineSlot,
      ctaSlot: s.ctaSlot,
      metadataSlot: s.metadataSlot,
    },
    renderingSpec: {
      renderer: "dual",
      contentStudioLayoutId: s.contentStudioLayoutId,
      motif: s.motif,
      visualElements: s.visualElements,
    },
    qcRules: DEFAULT_QC,
    compatibility: {
      genreAffinities: familyMeta.genreAffinities,
      moodAffinities: s.moodAffinities,
      campaignObjectives: s.objectives,
      deliverableStages: s.stages,
      supportsPortraitPhoto: s.supportsPortrait !== false,
      supportsReleaseArtwork: s.supportsArtwork !== false,
      supportsTypographicOnly: s.supportsTypoOnly !== false,
      avoidWhen: s.avoidWhen,
    },
  };
}

/**
 * 50 distinct, art-directed Release Campaign & Content Studio Design Masters.
 * Grouped into 7 families: 8 + 8 + 8 + 8 + 8 + 5 + 5 = 50.
 * Zero corporate colour hardcoding — every palette resolves from the artist's approved identity
 * (or explicit DNA fallback when identity is not yet approved).
 */
const BUILTIN_MASTER_SEEDS: MasterSeedInput[] = [
  // ==================== 1. EDITORIAL LUXURY (8) ====================
  {
    id: "ed_lux_01",
    name: "Atelier Broadsheet",
    family: "editorial_luxury",
    description: "Double-rule monograph border framing a 60/40 serif masthead and crisp right-hand plate.",
    dimKeys: ALL_DIM_KEYS,
    archetype: "broadsheet_monograph",
    gridColumns: 12,
    negativeSpacePct: 36,
    safePct: 8,
    fitMode: "matte_inset",
    focalBias: "upper_third",
    maskShape: "rect",
    borderStyle: "double_rule",
    scrimOverlay: "none",
    structuralAccent: "double_perimeter_hairline_and_folio_rule",
    displayFont: "Liberation Serif",
    bodyFont: "Liberation Sans",
    headlineCase: "title",
    scaleRatio: 2.8,
    trackingEm: 0.01,
    alignment: "left",
    modePreference: "light",
    backgroundTreatment: "paper_grain",
    surfaceStyle: "bordered_frame",
    eyebrowSlot: "top_left",
    headlineSlot: "left_column",
    sublineSlot: "footer_ledger",
    ctaSlot: "bottom_right",
    metadataSlot: "top_bar",
    contentStudioLayoutId: "split_editorial",
    motif: "editorial_frame",
    visualElements: ["double_rule", "folio_tag", "serif_masthead"],
    moodAffinities: ["refined", "magazine", "luxury", "timeless", "press"],
    objectives: ["press_editorial", "album_rollout", "launch_single"],
    stages: ["foundation", "pre_release", "release_day", "evergreen"],
    avoidWhen: ["High-energy rave flyers or neon club lineups"],
  },
  {
    id: "ed_lux_02",
    name: "Gallery Archway",
    family: "editorial_luxury",
    description: "Centered arched portrait aperture suspended above quiet centered serif typography and thin brass divider.",
    dimKeys: SOCIAL_DIM_KEYS,
    archetype: "arch_aperture_center",
    gridColumns: 8,
    negativeSpacePct: 40,
    safePct: 8,
    fitMode: "cover",
    focalBias: "top",
    maskShape: "arch",
    borderStyle: "hairline",
    scrimOverlay: "none",
    structuralAccent: "centered_roman_arch_window_and_rule",
    displayFont: "Liberation Serif",
    bodyFont: "Liberation Serif",
    headlineCase: "title",
    scaleRatio: 2.6,
    trackingEm: 0.02,
    alignment: "center",
    modePreference: "adaptive",
    backgroundTreatment: "solid_matte",
    surfaceStyle: "editorial_card",
    eyebrowSlot: "top_center",
    headlineSlot: "lower",
    sublineSlot: "below_headline",
    ctaSlot: "bottom_center",
    metadataSlot: "bottom_rule",
    contentStudioLayoutId: "portrait_aperture",
    motif: "editorial_frame",
    visualElements: ["arch_mask", "center_rule", "roman_folio"],
    moodAffinities: ["romantic", "acoustic", "poetic", "gallery", "intimate"],
    objectives: ["launch_single", "visual_storytelling", "audience_growth"],
    stages: ["foundation", "release_day", "post_release", "evergreen"],
    avoidWhen: ["Dense multi-tracklist tables"],
  },
  {
    id: "ed_lux_03",
    name: "Linen Manifesto",
    family: "editorial_luxury",
    description: "Pure typographic quote sheet on tactile warm paper with left accent bar and hanging citation ledger.",
    dimKeys: ALL_DIM_KEYS,
    archetype: "manifesto_quote_plate",
    gridColumns: 8,
    negativeSpacePct: 48,
    safePct: 9,
    fitMode: "none",
    maskShape: "none",
    borderStyle: "hairline",
    scrimOverlay: "none",
    structuralAccent: "left_vertical_accent_rule_and_quote_mark",
    displayFont: "Liberation Serif",
    bodyFont: "Liberation Sans",
    headlineCase: "sentence",
    scaleRatio: 2.7,
    alignment: "left",
    maxHeadlineChars: 96,
    modePreference: "light",
    backgroundTreatment: "paper_grain",
    surfaceStyle: "flat",
    eyebrowSlot: "top_left",
    headlineSlot: "center",
    sublineSlot: "below_headline",
    ctaSlot: "bottom_left",
    metadataSlot: "bottom_rule",
    contentStudioLayoutId: "type_column_promo",
    motif: "editorial_frame",
    visualElements: ["oversized_quote_mark", "left_rule", "ledger_footer"],
    moodAffinities: ["editorial", "honest", "lyric", "press", "thoughtful"],
    objectives: ["press_editorial", "audience_growth", "visual_storytelling"],
    stages: ["foundation", "post_release", "evergreen"],
    supportsPortrait: false,
    supportsArtwork: false,
    supportsTypoOnly: true,
    avoidWhen: ["Cover-art reveal posts requiring full-bleed sleeve"],
  },
  {
    id: "ed_lux_04",
    name: "Monograph Split Column",
    family: "editorial_luxury",
    description: "Asymmetric 42/58 vertical split dividing a full-height tonal color column from an inset editorial photo.",
    dimKeys: ALL_DIM_KEYS,
    archetype: "split_vertical_monograph",
    gridColumns: 12,
    negativeSpacePct: 34,
    safePct: 7,
    fitMode: "cover",
    focalBias: "center",
    maskShape: "split",
    borderStyle: "none",
    scrimOverlay: "none",
    structuralAccent: "full_height_vertical_split_panel",
    displayFont: "Liberation Serif",
    bodyFont: "Liberation Sans",
    headlineCase: "upper",
    scaleRatio: 2.5,
    trackingEm: 0.06,
    alignment: "left",
    modePreference: "adaptive",
    backgroundTreatment: "split_duotone",
    surfaceStyle: "flat",
    eyebrowSlot: "top_left",
    headlineSlot: "left_column",
    sublineSlot: "bottom_bar",
    ctaSlot: "bottom_left",
    metadataSlot: "corner_index",
    contentStudioLayoutId: "split_editorial",
    motif: "split_monolith",
    visualElements: ["vertical_split", "index_badge", "hairline_divider"],
    moodAffinities: ["modern", "luxury", "sleek", "press", "sophisticated"],
    objectives: ["launch_single", "album_rollout", "press_editorial"],
    stages: ["foundation", "pre_release", "release_day"],
    avoidWhen: ["Busy collage announcements"],
  },
  {
    id: "ed_lux_05",
    name: "Corner Crop Dossier",
    family: "editorial_luxury",
    description: "Printmaker registration crop marks locking an inset square cover over subtle hairline grid coordinates.",
    dimKeys: FEED_WIDE_DIM_KEYS,
    archetype: "crop_mark_dossier",
    gridColumns: 12,
    negativeSpacePct: 42,
    safePct: 8,
    fitMode: "matte_inset",
    focalBias: "center",
    maskShape: "rect",
    borderStyle: "corner_crop",
    scrimOverlay: "none",
    structuralAccent: "four_corner_crop_marks_and_grid_crosshairs",
    displayFont: "Liberation Serif",
    bodyFont: "DejaVu Sans Mono",
    headlineCase: "upper",
    scaleRatio: 2.4,
    trackingEm: 0.08,
    alignment: "center",
    modePreference: "light",
    backgroundTreatment: "architectural_rule",
    surfaceStyle: "bordered_frame",
    eyebrowSlot: "top_left",
    headlineSlot: "lower",
    sublineSlot: "below_headline",
    ctaSlot: "bottom_right",
    metadataSlot: "top_bar",
    contentStudioLayoutId: "listening_card",
    motif: "corner_brackets",
    visualElements: ["crop_marks", "coordinate_ticks", "caption_rule"],
    moodAffinities: ["archival", "vinyl", "collector", "curated", "clean"],
    objectives: ["album_rollout", "press_editorial", "launch_single"],
    stages: ["foundation", "release_day", "post_release"],
    avoidWhen: ["Casual behind-the-scenes stories"],
  },
  {
    id: "ed_lux_06",
    name: "Velvet Margin Cover",
    family: "editorial_luxury",
    description: "Ultra-wide dark luxury matte border framing a luminous artwork plate with razor-thin gold-safe headline line.",
    dimKeys: SOCIAL_DIM_KEYS,
    archetype: "velvet_matte_frame",
    gridColumns: 10,
    negativeSpacePct: 38,
    safePct: 9,
    fitMode: "matte_inset",
    focalBias: "center",
    maskShape: "rect",
    borderStyle: "hairline",
    scrimOverlay: "none",
    structuralAccent: "deep_matte_surround_with_single_bottom_rule",
    displayFont: "Liberation Serif",
    bodyFont: "Liberation Sans",
    headlineCase: "upper",
    scaleRatio: 2.3,
    trackingEm: 0.14,
    alignment: "center",
    modePreference: "dark",
    backgroundTreatment: "radial_glow",
    surfaceStyle: "elevated_plate",
    eyebrowSlot: "top_center",
    headlineSlot: "lower",
    sublineSlot: "below_headline",
    ctaSlot: "bottom_center",
    metadataSlot: "none",
    contentStudioLayoutId: "listening_card",
    motif: "editorial_frame",
    visualElements: ["deep_matte", "radial_halo", "tracked_caps"],
    moodAffinities: ["velvet", "evening", "luxury", "noir", "prestige"],
    objectives: ["launch_single", "album_rollout"],
    stages: ["release_day", "pre_release", "evergreen"],
    avoidWhen: ["Playful meme or poll cards"],
  },
  {
    id: "ed_lux_07",
    name: "Spine-Indexed Edition",
    family: "editorial_luxury",
    description: "Vertical rotated catalog spine along the left gutter anchoring crisp right-aligned editorial typography and offset plate.",
    dimKeys: PORTRAIT_STORY_DIM_KEYS.concat(["1:1"]),
    archetype: "vertical_spine_edition",
    gridColumns: 12,
    negativeSpacePct: 35,
    safePct: 7,
    fitMode: "cover",
    focalBias: "upper_third",
    maskShape: "rect",
    borderStyle: "hairline",
    scrimOverlay: "none",
    structuralAccent: "rotated_left_catalog_spine_band",
    displayFont: "Liberation Serif",
    bodyFont: "Liberation Sans",
    headlineCase: "title",
    scaleRatio: 2.7,
    alignment: "right",
    modePreference: "adaptive",
    backgroundTreatment: "solid_matte",
    surfaceStyle: "bordered_frame",
    eyebrowSlot: "spine_left",
    headlineSlot: "lower",
    sublineSlot: "below_headline",
    ctaSlot: "bottom_right",
    metadataSlot: "vertical_spine",
    contentStudioLayoutId: "experimental_modular",
    motif: "editorial_frame",
    visualElements: ["vertical_spine", "right_aligned_serif", "offset_plate"],
    moodAffinities: ["editorial", "fashion", "book", "catalogue", "refined"],
    objectives: ["press_editorial", "album_rollout", "visual_storytelling"],
    stages: ["foundation", "post_release", "evergreen"],
    avoidWhen: ["Landscape 16:9 banners"],
  },
  {
    id: "ed_lux_08",
    name: "Press Release Ledger",
    family: "editorial_luxury",
    description: "Structured masthead top bar with ruled metadata ledger cells and clean upper portrait inset for press announcements.",
    dimKeys: ALL_DIM_KEYS,
    archetype: "press_ledger_sheet",
    gridColumns: 12,
    negativeSpacePct: 34,
    safePct: 7,
    fitMode: "cover",
    focalBias: "top",
    maskShape: "rect",
    borderStyle: "double_rule",
    scrimOverlay: "none",
    structuralAccent: "horizontal_ledger_rules_and_masthead_bar",
    displayFont: "Liberation Serif",
    bodyFont: "Liberation Sans",
    headlineCase: "title",
    scaleRatio: 2.5,
    alignment: "left",
    modePreference: "light",
    backgroundTreatment: "paper_grain",
    surfaceStyle: "editorial_card",
    eyebrowSlot: "top_left",
    headlineSlot: "upper",
    sublineSlot: "footer_ledger",
    ctaSlot: "bottom_left",
    metadataSlot: "bottom_rule",
    contentStudioLayoutId: "split_editorial",
    motif: "editorial_frame",
    visualElements: ["ledger_cells", "masthead_rule", "inset_cut"],
    moodAffinities: ["press", "announcement", "authoritative", "classic"],
    objectives: ["press_editorial", "launch_single", "album_rollout"],
    stages: ["foundation", "pre_release", "post_release"],
    avoidWhen: ["Minimal wordless visualizers"],
  },

  // ==================== 2. CINEMATIC PORTRAIT (8) ====================
  {
    id: "cin_por_01",
    name: "Auteur Lower-Third",
    family: "cinematic_portrait",
    description: "Full-bleed portrait plate with moody bottom gradient scrim locking cinematic title credits at the lower third.",
    dimKeys: ALL_DIM_KEYS,
    archetype: "auteur_fullbleed_scrim",
    gridColumns: 12,
    negativeSpacePct: 24,
    safePct: 7,
    fitMode: "cover",
    focalBias: "top",
    maskShape: "rect",
    borderStyle: "none",
    scrimOverlay: "bottom_gradient",
    structuralAccent: "fullbleed_scrim_credit_lockup",
    displayFont: "Liberation Sans",
    bodyFont: "Liberation Sans",
    headlineCase: "upper",
    scaleRatio: 2.9,
    trackingEm: 0.08,
    alignment: "left",
    modePreference: "dark",
    backgroundTreatment: "gradient_wash",
    surfaceStyle: "flat",
    eyebrowSlot: "top_left",
    headlineSlot: "over_scrim",
    sublineSlot: "below_headline",
    ctaSlot: "bottom_right",
    metadataSlot: "top_bar",
    contentStudioLayoutId: "portrait_aperture",
    motif: "editorial_frame",
    visualElements: ["bottom_scrim", "credit_rule", "letterbox_eyebrow"],
    moodAffinities: ["cinematic", "dramatic", "moody", "auteur", "portrait"],
    objectives: ["launch_single", "visual_storytelling", "album_rollout"],
    stages: ["release_day", "pre_release", "evergreen"],
    avoidWhen: ["Pure text announcements with no visual asset"],
  },
  {
    id: "cin_por_02",
    name: "Anamorphic Letterbox",
    family: "cinematic_portrait",
    description: "Deep matte cinema bars framing a wide 2.39:1 visual strip flanked by top chapter title and bottom timecode line.",
    dimKeys: ALL_DIM_KEYS,
    archetype: "anamorphic_letterbox_strip",
    gridColumns: 12,
    negativeSpacePct: 40,
    safePct: 7,
    fitMode: "cover",
    focalBias: "center",
    maskShape: "strip",
    borderStyle: "hairline",
    scrimOverlay: "none",
    structuralAccent: "top_bottom_cinema_bars_and_timecode_tick",
    displayFont: "Liberation Sans",
    bodyFont: "DejaVu Sans Mono",
    headlineCase: "upper",
    scaleRatio: 2.4,
    trackingEm: 0.16,
    alignment: "center",
    modePreference: "dark",
    backgroundTreatment: "solid_matte",
    surfaceStyle: "flat",
    eyebrowSlot: "top_center",
    headlineSlot: "lower",
    sublineSlot: "below_headline",
    ctaSlot: "bottom_center",
    metadataSlot: "bottom_rule",
    contentStudioLayoutId: "woven_horizon",
    motif: "corner_brackets",
    visualElements: ["cinema_strip", "timecode_rule", "wide_tracking"],
    moodAffinities: ["film", "trailer", "teaser", "atmospheric", "epic"],
    objectives: ["launch_single", "visual_storytelling"],
    stages: ["pre_release", "release_day"],
    avoidWhen: ["Portrait photos that need full vertical headroom"],
  },
  {
    id: "cin_por_03",
    name: "Spotlight Halo Frame",
    family: "cinematic_portrait",
    description: "Circular portrait iris illuminated by concentric soft radial glow rings against a deep tonal field.",
    dimKeys: SOCIAL_DIM_KEYS,
    archetype: "circular_iris_halo",
    gridColumns: 10,
    negativeSpacePct: 38,
    safePct: 8,
    fitMode: "cover",
    focalBias: "top",
    maskShape: "circle",
    borderStyle: "hairline",
    scrimOverlay: "none",
    structuralAccent: "concentric_iris_rings_and_bottom_headline",
    displayFont: "Liberation Serif",
    bodyFont: "Liberation Sans",
    headlineCase: "title",
    scaleRatio: 2.6,
    alignment: "center",
    modePreference: "dark",
    backgroundTreatment: "radial_glow",
    surfaceStyle: "flat",
    eyebrowSlot: "top_center",
    headlineSlot: "lower",
    sublineSlot: "below_headline",
    ctaSlot: "bottom_center",
    metadataSlot: "top_bar",
    contentStudioLayoutId: "listening_card",
    motif: "concentric_rings",
    visualElements: ["circle_iris", "concentric_rings", "radial_spot"],
    moodAffinities: ["intimate", "spotlight", "vocal", "ballad", "soulful"],
    objectives: ["launch_single", "audience_growth"],
    stages: ["foundation", "release_day", "evergreen"],
    avoidWhen: ["Square artwork with corner-edge typography"],
  },
  {
    id: "cin_por_04",
    name: "Diurnal Horizon Scrim",
    family: "cinematic_portrait",
    description: "Top-down atmospheric band split where upper glowing sky hosts bold display title above a grounded subject band.",
    dimKeys: ALL_DIM_KEYS,
    archetype: "horizon_band_portrait",
    gridColumns: 12,
    negativeSpacePct: 30,
    safePct: 7,
    fitMode: "cover",
    focalBias: "center",
    maskShape: "rect",
    borderStyle: "hairline",
    scrimOverlay: "full_subtle",
    structuralAccent: "horizontal_horizon_divider_bar",
    displayFont: "Liberation Sans",
    bodyFont: "Liberation Sans",
    headlineCase: "upper",
    scaleRatio: 2.8,
    trackingEm: 0.06,
    alignment: "left",
    modePreference: "dark",
    backgroundTreatment: "band_horizon",
    surfaceStyle: "flat",
    eyebrowSlot: "top_left",
    headlineSlot: "upper",
    sublineSlot: "bottom_bar",
    ctaSlot: "bottom_right",
    metadataSlot: "top_bar",
    contentStudioLayoutId: "woven_horizon",
    motif: "split_monolith",
    visualElements: ["horizon_bar", "duotone_wash", "upper_title"],
    moodAffinities: ["cinematic", "sunset", "dawn", "horizon", "vast"],
    objectives: ["album_rollout", "visual_storytelling"],
    stages: ["foundation", "pre_release", "release_day"],
    avoidWhen: ["Text-heavy press releases"],
  },
  {
    id: "cin_por_05",
    name: "Duotone Side Vignette",
    family: "cinematic_portrait",
    description: "Heavy left-side tonal vignette anchoring stacked editorial headline opposite an illuminated right portrait slice.",
    dimKeys: FEED_WIDE_DIM_KEYS,
    archetype: "side_vignette_split",
    gridColumns: 12,
    negativeSpacePct: 32,
    safePct: 7,
    fitMode: "cover",
    focalBias: "right",
    maskShape: "rect",
    borderStyle: "none",
    scrimOverlay: "side_vignette",
    structuralAccent: "lateral_gradient_vignette_with_vertical_tick",
    displayFont: "Liberation Sans",
    bodyFont: "Liberation Sans",
    headlineCase: "title",
    scaleRatio: 2.7,
    alignment: "left",
    modePreference: "dark",
    backgroundTreatment: "split_duotone",
    surfaceStyle: "flat",
    eyebrowSlot: "top_left",
    headlineSlot: "left_column",
    sublineSlot: "below_headline",
    ctaSlot: "bottom_left",
    metadataSlot: "corner_index",
    contentStudioLayoutId: "split_editorial",
    motif: "diagonal_slash",
    visualElements: ["lateral_vignette", "stacked_left_type", "accent_tick"],
    moodAffinities: ["moody", "interview", "feature", "night", "noir"],
    objectives: ["press_editorial", "launch_single"],
    stages: ["pre_release", "release_day", "evergreen"],
    avoidWhen: ["Extreme narrow 9:16 stories"],
  },
  {
    id: "cin_por_06",
    name: "Chamfered Cinema Plate",
    family: "cinematic_portrait",
    description: "Beveled octagonal cinema frame cutting diagonal corners off the primary visual with crisp corner index coordinates.",
    dimKeys: SOCIAL_DIM_KEYS,
    archetype: "chamfer_plate_hero",
    gridColumns: 10,
    negativeSpacePct: 33,
    safePct: 7,
    fitMode: "cover",
    focalBias: "top",
    maskShape: "chamfer",
    borderStyle: "hairline",
    scrimOverlay: "none",
    structuralAccent: "beveled_45deg_chamfer_border",
    displayFont: "Liberation Sans Narrow",
    bodyFont: "DejaVu Sans Mono",
    headlineCase: "upper",
    scaleRatio: 2.9,
    trackingEm: 0.05,
    alignment: "center",
    modePreference: "dark",
    backgroundTreatment: "radial_glow",
    surfaceStyle: "elevated_plate",
    eyebrowSlot: "top_left",
    headlineSlot: "lower",
    sublineSlot: "below_headline",
    ctaSlot: "bottom_center",
    metadataSlot: "top_bar",
    contentStudioLayoutId: "portrait_aperture",
    motif: "corner_brackets",
    visualElements: ["chamfer_frame", "mono_coords", "accent_notch"],
    moodAffinities: ["futuristic", "sleek", "cinematic", "action", "bold"],
    objectives: ["launch_single", "album_rollout"],
    stages: ["pre_release", "release_day"],
    avoidWhen: ["Classic acoustic press one-sheets"],
  },
  {
    id: "cin_por_07",
    name: "Nocturne Window Frame",
    family: "cinematic_portrait",
    description: "Recessed vertical portrait window inset inside atmospheric dark halo margins with quiet bottom credit line.",
    dimKeys: PORTRAIT_STORY_DIM_KEYS.concat(["1:1"]),
    archetype: "nocturne_window_inset",
    gridColumns: 10,
    negativeSpacePct: 36,
    safePct: 8,
    fitMode: "matte_inset",
    focalBias: "top",
    maskShape: "duotone_window",
    borderStyle: "hairline",
    scrimOverlay: "duotone_wash",
    structuralAccent: "nested_glow_window_and_footer_line",
    displayFont: "Liberation Serif",
    bodyFont: "Liberation Sans",
    headlineCase: "title",
    scaleRatio: 2.5,
    alignment: "left",
    modePreference: "dark",
    backgroundTreatment: "radial_glow",
    surfaceStyle: "bordered_frame",
    eyebrowSlot: "top_left",
    headlineSlot: "lower",
    sublineSlot: "opposite_column",
    ctaSlot: "bottom_left",
    metadataSlot: "bottom_rule",
    contentStudioLayoutId: "portrait_aperture",
    motif: "editorial_frame",
    visualElements: ["recessed_window", "subtle_vignette", "credit_rule"],
    moodAffinities: ["late-night", "nocturne", "r&b", "alt", "atmospheric"],
    objectives: ["visual_storytelling", "launch_single"],
    stages: ["foundation", "post_release", "evergreen"],
    avoidWhen: ["Bright daylight pop announcements"],
  },
  {
    id: "cin_por_08",
    name: "Screening Bill",
    family: "cinematic_portrait",
    description: "Dual horizontal film-slate framing placing a condensed release date pill above a wide visual still and cast-style credit block.",
    dimKeys: ALL_DIM_KEYS,
    archetype: "screening_bill_slate",
    gridColumns: 12,
    negativeSpacePct: 28,
    safePct: 7,
    fitMode: "cover",
    focalBias: "center",
    maskShape: "strip",
    borderStyle: "double_rule",
    scrimOverlay: "bottom_gradient",
    structuralAccent: "film_slate_header_and_credit_block",
    displayFont: "Liberation Sans Narrow",
    bodyFont: "DejaVu Sans Mono",
    headlineCase: "upper",
    scaleRatio: 3.0,
    trackingEm: 0.04,
    alignment: "center",
    modePreference: "dark",
    backgroundTreatment: "solid_matte",
    surfaceStyle: "editorial_card",
    eyebrowSlot: "top_center",
    headlineSlot: "lower",
    sublineSlot: "footer_ledger",
    ctaSlot: "bottom_center",
    metadataSlot: "bottom_rule",
    contentStudioLayoutId: "portrait_aperture",
    motif: "swiss_crossgrid",
    visualElements: ["slate_bar", "double_border", "credit_strip"],
    moodAffinities: ["premiere", "visual", "screening", "trailer", "launch"],
    objectives: ["launch_single", "album_rollout"],
    stages: ["pre_release", "release_day"],
    avoidWhen: ["Minimalist lyric quote cards"],
  },

  // ==================== 3. BRUTALIST TYPOGRAPHY (8) ====================
  {
    id: "bru_typ_01",
    name: "Monolith Block Poster",
    family: "brutalist_typography",
    description: "Wall-to-wall condensed uppercase display block stacked on heavy solid color bands with zero decorative fluff.",
    dimKeys: ALL_DIM_KEYS,
    archetype: "monolith_stacked_bands",
    gridColumns: 6,
    negativeSpacePct: 18,
    safePct: 6,
    fitMode: "none",
    maskShape: "none",
    borderStyle: "heavy_rule",
    scrimOverlay: "none",
    structuralAccent: "heavy_horizontal_divider_blocks",
    displayFont: "Liberation Sans Narrow",
    bodyFont: "DejaVu Sans Mono",
    headlineCase: "upper",
    scaleRatio: 3.4,
    trackingEm: -0.02,
    alignment: "left",
    modePreference: "adaptive",
    backgroundTreatment: "solid_matte",
    surfaceStyle: "flat",
    eyebrowSlot: "top_left",
    headlineSlot: "center",
    sublineSlot: "bottom_bar",
    ctaSlot: "pill_bar",
    metadataSlot: "top_bar",
    contentStudioLayoutId: "type_column_promo",
    motif: "swiss_crossgrid",
    visualElements: ["heavy_rules", "monolith_type", "solid_cta_block"],
    moodAffinities: ["bold", "loud", "street", "announcement", "urgent"],
    objectives: ["launch_single", "audience_growth", "cultural_moment"],
    stages: ["pre_release", "release_day", "evergreen"],
    supportsPortrait: false,
    supportsArtwork: false,
    supportsTypoOnly: true,
    avoidWhen: ["Soft acoustic portrait tributes"],
  },
  {
    id: "bru_typ_02",
    name: "Kinetic Slab Plate",
    family: "brutalist_typography",
    description: "High-contrast solid headline slab intersecting an upper-right square visual anchor with brutal drop offset.",
    dimKeys: SOCIAL_DIM_KEYS,
    archetype: "kinetic_slab_intersect",
    gridColumns: 8,
    negativeSpacePct: 24,
    safePct: 6,
    fitMode: "cover",
    focalBias: "center",
    maskShape: "rect",
    borderStyle: "heavy_rule",
    scrimOverlay: "none",
    structuralAccent: "offset_solid_shadow_slab_and_accent_plate",
    displayFont: "Liberation Sans Narrow",
    bodyFont: "Liberation Sans",
    headlineCase: "upper",
    scaleRatio: 3.2,
    alignment: "left",
    modePreference: "adaptive",
    backgroundTreatment: "swiss_grid",
    surfaceStyle: "elevated_plate",
    eyebrowSlot: "top_left",
    headlineSlot: "center",
    sublineSlot: "below_headline",
    ctaSlot: "bottom_left",
    metadataSlot: "corner_index",
    contentStudioLayoutId: "kinetic_poster",
    motif: "swiss_crossgrid",
    visualElements: ["hard_offset_shadow", "slab_plate", "corner_visual"],
    moodAffinities: ["kinetic", "rap", "club", "drop", "impact"],
    objectives: ["launch_single", "cultural_moment"],
    stages: ["pre_release", "release_day"],
    avoidWhen: ["Gentle serif press dossiers"],
  },
  {
    id: "bru_typ_03",
    name: "Swiss Crossgrid Poster",
    family: "brutalist_typography",
    description: "Rigid 4×4 Swiss construction grid exposed as thin cross-rules locking oversized numeral index and headline.",
    dimKeys: ALL_DIM_KEYS,
    archetype: "swiss_crossgrid_matrix",
    gridColumns: 4,
    negativeSpacePct: 30,
    safePct: 6,
    fitMode: "matte_inset",
    focalBias: "center",
    maskShape: "rect",
    borderStyle: "hairline",
    scrimOverlay: "none",
    structuralAccent: "visible_4x4_crossgrid_and_bold_cell_index",
    displayFont: "Liberation Sans",
    bodyFont: "DejaVu Sans Mono",
    headlineCase: "upper",
    scaleRatio: 3.0,
    trackingEm: -0.01,
    alignment: "left",
    modePreference: "light",
    backgroundTreatment: "swiss_grid",
    surfaceStyle: "flat",
    eyebrowSlot: "top_left",
    headlineSlot: "upper",
    sublineSlot: "opposite_column",
    ctaSlot: "bottom_right",
    metadataSlot: "top_bar",
    contentStudioLayoutId: "type_column_promo",
    motif: "swiss_crossgrid",
    visualElements: ["visible_grid", "cell_numeral", "mono_caption"],
    moodAffinities: ["swiss", "clean", "structural", "techno", "modern"],
    objectives: ["album_rollout", "launch_single", "press_editorial"],
    stages: ["foundation", "pre_release", "post_release"],
    avoidWhen: ["Soft organic folk stories"],
  },
  {
    id: "bru_typ_04",
    name: "Diagonal Warning Slash",
    family: "brutalist_typography",
    description: "Dynamic 18-degree diagonal color field splitting upper high-impact headline from lower action and visual tile.",
    dimKeys: ALL_DIM_KEYS,
    archetype: "diagonal_field_split",
    gridColumns: 12,
    negativeSpacePct: 22,
    safePct: 6,
    fitMode: "cover",
    focalBias: "center",
    maskShape: "rect",
    borderStyle: "heavy_rule",
    scrimOverlay: "none",
    structuralAccent: "angled_diagonal_color_plane",
    displayFont: "Liberation Sans Narrow",
    bodyFont: "DejaVu Sans Mono",
    headlineCase: "upper",
    scaleRatio: 3.1,
    alignment: "left",
    modePreference: "dark",
    backgroundTreatment: "diagonal_field",
    surfaceStyle: "flat",
    eyebrowSlot: "top_left",
    headlineSlot: "upper",
    sublineSlot: "bottom_bar",
    ctaSlot: "pill_bar",
    metadataSlot: "top_bar",
    contentStudioLayoutId: "kinetic_poster",
    motif: "diagonal_slash",
    visualElements: ["diagonal_cut", "heavy_type", "accent_cta_bar"],
    moodAffinities: ["urgent", "countdown", "alert", "energetic", "club"],
    objectives: ["launch_single", "audience_growth"],
    stages: ["pre_release", "release_day"],
    avoidWhen: ["Quiet memorial or gratitude cards"],
  },
  {
    id: "bru_typ_05",
    name: "Inverted Alert Card",
    family: "brutalist_typography",
    description: "Dual-polarity brutalist split where the top half runs high-contrast inverse ink and the bottom half flips ground.",
    dimKeys: SOCIAL_DIM_KEYS,
    archetype: "inverted_dual_polarity",
    gridColumns: 8,
    negativeSpacePct: 26,
    safePct: 6,
    fitMode: "none",
    maskShape: "none",
    borderStyle: "heavy_rule",
    scrimOverlay: "none",
    structuralAccent: "50_50_inverted_ink_and_ground_blocks",
    displayFont: "Liberation Sans",
    bodyFont: "DejaVu Sans Mono",
    headlineCase: "upper",
    scaleRatio: 3.0,
    trackingEm: 0.02,
    alignment: "center",
    modePreference: "adaptive",
    backgroundTreatment: "split_duotone",
    surfaceStyle: "flat",
    eyebrowSlot: "top_center",
    headlineSlot: "split_bands",
    sublineSlot: "bottom_bar",
    ctaSlot: "bottom_center",
    metadataSlot: "bottom_rule",
    contentStudioLayoutId: "type_column_promo",
    motif: "split_monolith",
    visualElements: ["inverted_bands", "thick_frame", "centered_cta"],
    moodAffinities: ["contrast", "sharp", "statement", "drop", "urgent"],
    objectives: ["launch_single", "audience_growth"],
    stages: ["pre_release", "release_day", "evergreen"],
    supportsPortrait: false,
    supportsArtwork: false,
    supportsTypoOnly: true,
    avoidWhen: ["Full-bleed photography spotlights"],
  },
  {
    id: "bru_typ_06",
    name: "Headline Ticker Wall",
    family: "brutalist_typography",
    description: "Top and bottom typographic ticker bars flanking a tightly cropped high-contrast hero plate and oversized middle title.",
    dimKeys: ALL_DIM_KEYS,
    archetype: "ticker_ribbon_frame",
    gridColumns: 12,
    negativeSpacePct: 20,
    safePct: 6,
    fitMode: "cover",
    focalBias: "center",
    maskShape: "strip",
    borderStyle: "heavy_rule",
    scrimOverlay: "none",
    structuralAccent: "top_and_bottom_marquee_ribbons",
    displayFont: "Liberation Sans Narrow",
    bodyFont: "DejaVu Sans Mono",
    headlineCase: "upper",
    scaleRatio: 2.9,
    trackingEm: 0.04,
    alignment: "left",
    modePreference: "dark",
    backgroundTreatment: "band_horizon",
    surfaceStyle: "translucent_strip",
    eyebrowSlot: "top_left",
    headlineSlot: "center",
    sublineSlot: "bottom_bar",
    ctaSlot: "bottom_right",
    metadataSlot: "top_bar",
    contentStudioLayoutId: "kinetic_poster",
    motif: "diagonal_slash",
    visualElements: ["ticker_ribbons", "center_strip", "mono_metadata"],
    moodAffinities: ["tour", "release_day", "hype", "live", "festival"],
    objectives: ["launch_single", "cultural_moment"],
    stages: ["release_day", "pre_release"],
    avoidWhen: ["Calm ambient listening cards"],
  },
  {
    id: "bru_typ_07",
    name: "Raw Zine Stencil",
    family: "brutalist_typography",
    description: "High-impact stencil-framed headline surrounded by thick dashed cut lines and utilitarian metadata tags.",
    dimKeys: SOCIAL_DIM_KEYS,
    archetype: "raw_zine_stencil",
    gridColumns: 8,
    negativeSpacePct: 28,
    safePct: 7,
    fitMode: "matte_inset",
    focalBias: "center",
    maskShape: "rect",
    borderStyle: "heavy_rule",
    scrimOverlay: "none",
    structuralAccent: "halftone_ground_with_thick_stencil_box",
    displayFont: "Liberation Sans Narrow",
    bodyFont: "DejaVu Sans Mono",
    headlineCase: "upper",
    scaleRatio: 3.1,
    alignment: "left",
    modePreference: "light",
    backgroundTreatment: "halftone_field",
    surfaceStyle: "bordered_frame",
    eyebrowSlot: "top_left",
    headlineSlot: "upper",
    sublineSlot: "corner_caption",
    ctaSlot: "bottom_left",
    metadataSlot: "corner_index",
    contentStudioLayoutId: "kinetic_poster",
    motif: "swiss_crossgrid",
    visualElements: ["halftone_dots", "stencil_box", "utility_tag"],
    moodAffinities: ["underground", "zine", "punk", "raw", "alt"],
    objectives: ["audience_growth", "cultural_moment", "launch_single"],
    stages: ["pre_release", "post_release", "evergreen"],
    avoidWhen: ["Luxury formal gala press kits"],
  },
  {
    id: "bru_typ_08",
    name: "Concrete Corner Anchor",
    family: "brutalist_typography",
    description: "Oversized corner headline pushed hard to the top-left axis balanced by a crisp grounded visual anchor in bottom-right.",
    dimKeys: ALL_DIM_KEYS,
    archetype: "corner_counterweight_anchor",
    gridColumns: 12,
    negativeSpacePct: 32,
    safePct: 6,
    fitMode: "cover",
    focalBias: "center",
    maskShape: "rect",
    borderStyle: "heavy_rule",
    scrimOverlay: "none",
    structuralAccent: "extreme_diagonal_counterweight_tension",
    displayFont: "Liberation Sans",
    bodyFont: "DejaVu Sans Mono",
    headlineCase: "upper",
    scaleRatio: 3.2,
    alignment: "left",
    modePreference: "dark",
    backgroundTreatment: "architectural_rule",
    surfaceStyle: "flat",
    eyebrowSlot: "top_right",
    headlineSlot: "upper",
    sublineSlot: "opposite_column",
    ctaSlot: "bottom_left",
    metadataSlot: "bottom_rule",
    contentStudioLayoutId: "type_column_promo",
    motif: "corner_brackets",
    visualElements: ["counterweight_grid", "corner_brackets", "bold_sans"],
    moodAffinities: ["architectural", "bold", "direct", "industrial", "modern"],
    objectives: ["launch_single", "album_rollout"],
    stages: ["foundation", "release_day", "evergreen"],
    avoidWhen: ["Centered romantic ballads"],
  },

  // ==================== 4. CONTEMPORARY COLLAGE (8) ====================
  {
    id: "con_col_01",
    name: "Angled Archive Polaroid",
    family: "contemporary_collage",
    description: "Slightly tilted archival matte print pinned with subtle corner tabs over warm textured grid paper and caption note.",
    dimKeys: SOCIAL_DIM_KEYS,
    archetype: "angled_polaroid_archive",
    gridColumns: 10,
    negativeSpacePct: 34,
    safePct: 7,
    fitMode: "matte_inset",
    focalBias: "center",
    rotationDeg: -4,
    maskShape: "rect",
    borderStyle: "polaroid_matte",
    scrimOverlay: "none",
    structuralAccent: "tilted_polaroid_matte_with_tape_tabs",
    displayFont: "Liberation Serif",
    bodyFont: "DejaVu Sans Mono",
    headlineCase: "title",
    scaleRatio: 2.5,
    alignment: "left",
    modePreference: "light",
    backgroundTreatment: "paper_grain",
    surfaceStyle: "elevated_plate",
    eyebrowSlot: "top_left",
    headlineSlot: "left_column",
    sublineSlot: "bottom_bar",
    ctaSlot: "bottom_right",
    metadataSlot: "corner_index",
    contentStudioLayoutId: "archival_collage",
    motif: "corner_brackets",
    visualElements: ["polaroid_matte", "tape_tabs", "archive_stamp"],
    moodAffinities: ["nostalgic", "throwback", "warm", "studio", "scrapbook"],
    objectives: ["visual_storytelling", "audience_growth"],
    stages: ["post_release", "foundation", "evergreen"],
    avoidWhen: ["Sharp clinical Swiss specs"],
  },
  {
    id: "con_col_02",
    name: "Contact Sheet Strip",
    family: "contemporary_collage",
    description: "Darkroom-inspired twin sprocket frame showcasing the artist image alongside ruled index notes and frame numbers.",
    dimKeys: ALL_DIM_KEYS,
    archetype: "contact_sheet_sprockets",
    gridColumns: 12,
    negativeSpacePct: 28,
    safePct: 7,
    fitMode: "cover",
    focalBias: "center",
    maskShape: "strip",
    borderStyle: "hairline",
    scrimOverlay: "none",
    structuralAccent: "film_sprocket_edges_and_frame_counter",
    displayFont: "Liberation Sans Narrow",
    bodyFont: "DejaVu Sans Mono",
    headlineCase: "upper",
    scaleRatio: 2.6,
    trackingEm: 0.06,
    alignment: "left",
    modePreference: "dark",
    backgroundTreatment: "solid_matte",
    surfaceStyle: "bordered_frame",
    eyebrowSlot: "top_left",
    headlineSlot: "lower",
    sublineSlot: "footer_ledger",
    ctaSlot: "bottom_right",
    metadataSlot: "top_bar",
    contentStudioLayoutId: "archival_collage",
    motif: "swiss_crossgrid",
    visualElements: ["sprocket_holes", "frame_counter", "darkroom_margin"],
    moodAffinities: ["analog", "35mm", "behind_the_scenes", "session", "film"],
    objectives: ["visual_storytelling", "album_rollout"],
    stages: ["foundation", "post_release", "evergreen"],
    avoidWhen: ["Clean luxury serif invitations"],
  },
  {
    id: "con_col_03",
    name: "Layered Paper Stack",
    family: "contemporary_collage",
    description: "Three staggered offset tonal sheets creating tactile depth beneath the inset artwork and sharp headline strip.",
    dimKeys: SOCIAL_DIM_KEYS,
    archetype: "staggered_paper_stack",
    gridColumns: 10,
    negativeSpacePct: 30,
    safePct: 7,
    fitMode: "matte_inset",
    focalBias: "center",
    rotationDeg: 2,
    maskShape: "rect",
    borderStyle: "hairline",
    scrimOverlay: "none",
    structuralAccent: "three_layered_offset_paper_cards",
    displayFont: "Liberation Serif",
    bodyFont: "Liberation Sans",
    headlineCase: "title",
    scaleRatio: 2.6,
    alignment: "left",
    modePreference: "adaptive",
    backgroundTreatment: "paper_grain",
    surfaceStyle: "elevated_plate",
    eyebrowSlot: "top_left",
    headlineSlot: "upper",
    sublineSlot: "bottom_bar",
    ctaSlot: "bottom_left",
    metadataSlot: "corner_index",
    contentStudioLayoutId: "archival_collage",
    motif: "editorial_frame",
    visualElements: ["offset_layers", "paper_shadows", "headline_strip"],
    moodAffinities: ["tactile", "creative", "indie", "craft", "textured"],
    objectives: ["visual_storytelling", "launch_single"],
    stages: ["foundation", "pre_release", "evergreen"],
    avoidWhen: ["Strict minimal monochrome covers"],
  },
  {
    id: "con_col_04",
    name: "Taped Moodboard Card",
    family: "contemporary_collage",
    description: "Studio pinboard frame combining main artwork plate, color swatch chips pulled from artist DNA, and caption note card.",
    dimKeys: FEED_WIDE_DIM_KEYS,
    archetype: "moodboard_swatch_collage",
    gridColumns: 12,
    negativeSpacePct: 30,
    safePct: 7,
    fitMode: "matte_inset",
    focalBias: "center",
    rotationDeg: -2,
    maskShape: "rect",
    borderStyle: "polaroid_matte",
    scrimOverlay: "none",
    structuralAccent: "dna_color_swatch_strip_and_pinboard_note",
    displayFont: "Liberation Sans",
    bodyFont: "DejaVu Sans Mono",
    headlineCase: "title",
    scaleRatio: 2.5,
    alignment: "left",
    modePreference: "light",
    backgroundTreatment: "architectural_rule",
    surfaceStyle: "editorial_card",
    eyebrowSlot: "top_left",
    headlineSlot: "upper",
    sublineSlot: "bottom_bar",
    ctaSlot: "bottom_right",
    metadataSlot: "top_bar",
    contentStudioLayoutId: "archival_collage",
    motif: "corner_brackets",
    visualElements: ["swatch_chips", "note_card", "tape_corner"],
    moodAffinities: ["process", "moodboard", "direction", "studio", "creative"],
    objectives: ["visual_storytelling", "press_editorial"],
    stages: ["foundation", "evergreen"],
    avoidWhen: ["Urgent release-day ticker blasts"],
  },
  {
    id: "con_col_05",
    name: "Torn Band Poster",
    family: "contemporary_collage",
    description: "Jagged horizontal cut-paper divider separating bold uppercase color header from lower photographic field.",
    dimKeys: SOCIAL_DIM_KEYS,
    archetype: "torn_band_horizontal",
    gridColumns: 8,
    negativeSpacePct: 26,
    safePct: 6,
    fitMode: "cover",
    focalBias: "center",
    maskShape: "rect",
    borderStyle: "none",
    scrimOverlay: "duotone_wash",
    structuralAccent: "torn_paper_horizontal_edge_separator",
    displayFont: "Liberation Sans Narrow",
    bodyFont: "Liberation Sans",
    headlineCase: "upper",
    scaleRatio: 3.0,
    alignment: "left",
    modePreference: "adaptive",
    backgroundTreatment: "band_horizon",
    surfaceStyle: "flat",
    eyebrowSlot: "top_left",
    headlineSlot: "upper",
    sublineSlot: "bottom_bar",
    ctaSlot: "pill_bar",
    metadataSlot: "top_bar",
    contentStudioLayoutId: "archival_collage",
    motif: "diagonal_slash",
    visualElements: ["torn_paper_edge", "two_plane_split", "pill_cta"],
    moodAffinities: ["street", "alt", "collage", "youth", "dynamic"],
    objectives: ["launch_single", "cultural_moment"],
    stages: ["pre_release", "release_day"],
    avoidWhen: ["Formal corporate press summaries"],
  },
  {
    id: "con_col_06",
    name: "Halftone Cutout Duo",
    family: "contemporary_collage",
    description: "Dot-screen halftone backing paired with a crisp framed visual and angled stamp label for session highlights.",
    dimKeys: SOCIAL_DIM_KEYS,
    archetype: "halftone_duo_cutout",
    gridColumns: 10,
    negativeSpacePct: 32,
    safePct: 7,
    fitMode: "cover",
    focalBias: "top",
    maskShape: "rect",
    borderStyle: "heavy_rule",
    scrimOverlay: "none",
    structuralAccent: "halftone_matrix_backdrop_and_angled_badge",
    displayFont: "Liberation Sans",
    bodyFont: "DejaVu Sans Mono",
    headlineCase: "upper",
    scaleRatio: 2.7,
    alignment: "left",
    modePreference: "light",
    backgroundTreatment: "halftone_field",
    surfaceStyle: "elevated_plate",
    eyebrowSlot: "top_right",
    headlineSlot: "lower",
    sublineSlot: "below_headline",
    ctaSlot: "bottom_left",
    metadataSlot: "corner_index",
    contentStudioLayoutId: "archival_collage",
    motif: "swiss_crossgrid",
    visualElements: ["halftone_backdrop", "angled_stamp", "heavy_frame"],
    moodAffinities: ["pop", "retro", "zine", "fun", "hip-hop"],
    objectives: ["audience_growth", "launch_single"],
    stages: ["pre_release", "post_release", "evergreen"],
    avoidWhen: ["Somber acoustic ballad cards"],
  },
  {
    id: "con_col_07",
    name: "Double Exposure Index",
    family: "contemporary_collage",
    description: "Primary visual anchored cleanly while a secondary zoomed tonal crop frames the lower corner with editorial caption rule.",
    dimKeys: ALL_DIM_KEYS,
    archetype: "dual_crop_index",
    gridColumns: 12,
    negativeSpacePct: 28,
    safePct: 7,
    fitMode: "cover",
    focalBias: "center",
    maskShape: "rect",
    borderStyle: "hairline",
    scrimOverlay: "full_subtle",
    structuralAccent: "primary_plate_plus_secondary_echo_inset",
    displayFont: "Liberation Serif",
    bodyFont: "DejaVu Sans Mono",
    headlineCase: "title",
    scaleRatio: 2.6,
    alignment: "left",
    modePreference: "dark",
    backgroundTreatment: "solid_matte",
    surfaceStyle: "editorial_card",
    eyebrowSlot: "top_left",
    headlineSlot: "lower",
    sublineSlot: "below_headline",
    ctaSlot: "bottom_right",
    metadataSlot: "bottom_rule",
    contentStudioLayoutId: "archival_collage",
    motif: "editorial_frame",
    visualElements: ["echo_inset", "caption_index", "border_rule"],
    moodAffinities: ["artistic", "reflective", "album", "depth", "indie"],
    objectives: ["visual_storytelling", "album_rollout"],
    stages: ["foundation", "post_release", "evergreen"],
    avoidWhen: ["Simple single-glance poll cards"],
  },
  {
    id: "con_col_08",
    name: "Diary Notebook Entry",
    family: "contemporary_collage",
    description: "Subtle ruled notebook page framing an intimate small-format square photo and crisp serif songwriter reflection.",
    dimKeys: PORTRAIT_STORY_DIM_KEYS.concat(["1:1"]),
    archetype: "notebook_diary_page",
    gridColumns: 8,
    negativeSpacePct: 40,
    safePct: 8,
    fitMode: "matte_inset",
    focalBias: "center",
    rotationDeg: 1.5,
    maskShape: "rect",
    borderStyle: "polaroid_matte",
    scrimOverlay: "none",
    structuralAccent: "ruled_horizontal_lines_and_margin_gutter",
    displayFont: "Liberation Serif",
    bodyFont: "Liberation Sans",
    headlineCase: "sentence",
    scaleRatio: 2.5,
    alignment: "left",
    modePreference: "light",
    backgroundTreatment: "architectural_rule",
    surfaceStyle: "flat",
    eyebrowSlot: "top_left",
    headlineSlot: "lower",
    sublineSlot: "below_headline",
    ctaSlot: "bottom_left",
    metadataSlot: "top_bar",
    contentStudioLayoutId: "archival_collage",
    motif: "editorial_frame",
    visualElements: ["notebook_rules", "margin_line", "small_photo_card"],
    moodAffinities: ["songwriting", "intimate", "story", "personal", "diary"],
    objectives: ["visual_storytelling", "audience_growth"],
    stages: ["foundation", "post_release", "evergreen"],
    avoidWhen: ["Aggressive club drop announcements"],
  },

  // ==================== 5. MINIMALIST MUSIC (8) ====================
  {
    id: "min_mus_01",
    name: "Pure Sleeve Card",
    family: "minimalist_music",
    description: "Centered square release sleeve floated inside vast quiet canvas with single-line title and audio waveform strip.",
    dimKeys: ALL_DIM_KEYS,
    archetype: "centered_sleeve_waveform",
    gridColumns: 10,
    negativeSpacePct: 44,
    safePct: 9,
    fitMode: "matte_inset",
    focalBias: "center",
    maskShape: "rect",
    borderStyle: "hairline",
    scrimOverlay: "none",
    structuralAccent: "centered_artwork_and_minimal_waveform_bars",
    displayFont: "Liberation Sans",
    bodyFont: "DejaVu Sans Mono",
    headlineCase: "title",
    scaleRatio: 2.3,
    trackingEm: 0.02,
    alignment: "center",
    modePreference: "adaptive",
    backgroundTreatment: "solid_matte",
    surfaceStyle: "flat",
    eyebrowSlot: "top_center",
    headlineSlot: "lower",
    sublineSlot: "below_headline",
    ctaSlot: "bottom_center",
    metadataSlot: "none",
    contentStudioLayoutId: "listening_card",
    motif: "editorial_frame",
    visualElements: ["centered_sleeve", "minimal_waveform", "quiet_margin"],
    moodAffinities: ["minimal", "listening", "clean", "music", "calm"],
    objectives: ["launch_single", "album_rollout"],
    stages: ["release_day", "post_release", "evergreen"],
    avoidWhen: ["Loud multi-badge festival ads"],
  },
  {
    id: "min_mus_02",
    name: "Peeking Vinyl Horizon",
    family: "minimalist_music",
    description: "Square sleeve anchored cleanly with a minimalist dark vinyl disc arc peeking horizontally behind its edge.",
    dimKeys: FEED_WIDE_DIM_KEYS,
    archetype: "vinyl_peek_minimal",
    gridColumns: 12,
    negativeSpacePct: 40,
    safePct: 8,
    fitMode: "matte_inset",
    focalBias: "center",
    maskShape: "rect",
    borderStyle: "hairline",
    scrimOverlay: "none",
    structuralAccent: "subtle_vinyl_disc_silhouette_peek",
    displayFont: "Liberation Sans",
    bodyFont: "Liberation Sans",
    headlineCase: "title",
    scaleRatio: 2.4,
    alignment: "left",
    modePreference: "adaptive",
    backgroundTreatment: "radial_glow",
    surfaceStyle: "elevated_plate",
    eyebrowSlot: "top_left",
    headlineSlot: "lower",
    sublineSlot: "below_headline",
    ctaSlot: "bottom_right",
    metadataSlot: "top_bar",
    contentStudioLayoutId: "listening_card",
    motif: "concentric_rings",
    visualElements: ["vinyl_arc", "groove_rings", "sleeve_shadow"],
    moodAffinities: ["vinyl", "analog", "record", "collector", "warm"],
    objectives: ["launch_single", "album_rollout"],
    stages: ["foundation", "release_day", "post_release"],
    avoidWhen: ["Fast vertical TikTok polls"],
  },
  {
    id: "min_mus_03",
    name: "Whisper Lyric Field",
    family: "minimalist_music",
    description: "Generous blank field holding a single centered lyric line between two razor-thin horizontal rules and tiny track credit.",
    dimKeys: ALL_DIM_KEYS,
    archetype: "whisper_lyric_void",
    gridColumns: 8,
    negativeSpacePct: 58,
    safePct: 10,
    fitMode: "none",
    maskShape: "none",
    borderStyle: "none",
    scrimOverlay: "none",
    structuralAccent: "twin_hairline_lyric_brackets",
    displayFont: "Liberation Serif",
    bodyFont: "DejaVu Sans Mono",
    headlineCase: "sentence",
    scaleRatio: 2.4,
    alignment: "center",
    maxHeadlineChars: 88,
    modePreference: "adaptive",
    backgroundTreatment: "solid_matte",
    surfaceStyle: "flat",
    eyebrowSlot: "top_center",
    headlineSlot: "center",
    sublineSlot: "below_headline",
    ctaSlot: "bottom_center",
    metadataSlot: "bottom_rule",
    contentStudioLayoutId: "type_column_promo",
    motif: "editorial_frame",
    visualElements: ["twin_hairlines", "vast_whitespace", "tiny_credit"],
    moodAffinities: ["lyric", "quiet", "poetic", "acoustic", "minimal"],
    objectives: ["audience_growth", "visual_storytelling"],
    stages: ["post_release", "evergreen"],
    supportsPortrait: false,
    supportsArtwork: false,
    supportsTypoOnly: true,
    avoidWhen: ["Urgent conversion countdowns"],
  },
  {
    id: "min_mus_04",
    name: "Linear Frequency Bar",
    family: "minimalist_music",
    description: "Pure Swiss horizontal timeline showing playback progress bar, clean title lockup, and restrained artwork badge.",
    dimKeys: ALL_DIM_KEYS,
    archetype: "linear_player_minimal",
    gridColumns: 12,
    negativeSpacePct: 42,
    safePct: 8,
    fitMode: "matte_inset",
    focalBias: "center",
    maskShape: "rect",
    borderStyle: "hairline",
    scrimOverlay: "none",
    structuralAccent: "single_precision_progress_bar_and_ticks",
    displayFont: "Liberation Sans",
    bodyFont: "DejaVu Sans Mono",
    headlineCase: "title",
    scaleRatio: 2.3,
    alignment: "left",
    modePreference: "light",
    backgroundTreatment: "solid_matte",
    surfaceStyle: "bordered_frame",
    eyebrowSlot: "top_left",
    headlineSlot: "lower",
    sublineSlot: "below_headline",
    ctaSlot: "inline_arrow",
    metadataSlot: "bottom_rule",
    contentStudioLayoutId: "listening_card",
    motif: "corner_brackets",
    visualElements: ["progress_bar", "mono_time", "corner_badge"],
    moodAffinities: ["audio", "preview", "clean", "modern", "minimal"],
    objectives: ["launch_single", "audience_growth"],
    stages: ["pre_release", "release_day", "evergreen"],
    avoidWhen: ["Textured collage campaigns"],
  },
  {
    id: "min_mus_05",
    name: "Concentric Acoustic Ring",
    family: "minimalist_music",
    description: "Hairline acoustic ripples radiating quietly behind a centered typographic track mark and clean date footer.",
    dimKeys: SOCIAL_DIM_KEYS,
    archetype: "concentric_acoustic_ripples",
    gridColumns: 10,
    negativeSpacePct: 46,
    safePct: 8,
    fitMode: "cover",
    focalBias: "center",
    maskShape: "circle",
    borderStyle: "hairline",
    scrimOverlay: "none",
    structuralAccent: "fine_concentric_sound_rings",
    displayFont: "Liberation Sans",
    bodyFont: "DejaVu Sans Mono",
    headlineCase: "upper",
    scaleRatio: 2.5,
    trackingEm: 0.14,
    alignment: "center",
    modePreference: "adaptive",
    backgroundTreatment: "radial_glow",
    surfaceStyle: "flat",
    eyebrowSlot: "top_center",
    headlineSlot: "lower",
    sublineSlot: "below_headline",
    ctaSlot: "bottom_center",
    metadataSlot: "bottom_rule",
    contentStudioLayoutId: "listening_card",
    motif: "concentric_rings",
    visualElements: ["acoustic_rings", "circular_center", "wide_caps"],
    moodAffinities: ["ambient", "electronic", "sound", "focus", "minimal"],
    objectives: ["launch_single", "visual_storytelling"],
    stages: ["foundation", "release_day", "evergreen"],
    avoidWhen: ["Heavy text announcements"],
  },
  {
    id: "min_mus_06",
    name: "Monochrome Sleeve Grid",
    family: "minimalist_music",
    description: "Ultra-clean single horizontal rule bisecting upper monochrome sleeve frame and lower left-aligned Swiss credits.",
    dimKeys: FEED_WIDE_DIM_KEYS,
    archetype: "bisected_sleeve_swiss",
    gridColumns: 12,
    negativeSpacePct: 40,
    safePct: 8,
    fitMode: "cover",
    focalBias: "center",
    maskShape: "rect",
    borderStyle: "hairline",
    scrimOverlay: "none",
    structuralAccent: "single_horizontal_bisector_rule",
    displayFont: "Liberation Sans",
    bodyFont: "Liberation Sans",
    headlineCase: "title",
    scaleRatio: 2.4,
    alignment: "left",
    modePreference: "light",
    backgroundTreatment: "solid_matte",
    surfaceStyle: "flat",
    eyebrowSlot: "top_left",
    headlineSlot: "lower",
    sublineSlot: "opposite_column",
    ctaSlot: "bottom_right",
    metadataSlot: "top_bar",
    contentStudioLayoutId: "split_editorial",
    motif: "split_monolith",
    visualElements: ["bisector_rule", "swiss_margin", "left_credit"],
    moodAffinities: ["gallery", "modern", "minimal", "calm", "classic"],
    objectives: ["album_rollout", "press_editorial"],
    stages: ["foundation", "post_release", "evergreen"],
    avoidWhen: ["Vibrant festival promo blasts"],
  },
  {
    id: "min_mus_07",
    name: "Tonal Dot Specimen",
    family: "minimalist_music",
    description: "Minimalist specimen card pairing a single oversized artist color circle with quiet right-aligned catalog title.",
    dimKeys: ALL_DIM_KEYS,
    archetype: "tonal_circle_specimen",
    gridColumns: 12,
    negativeSpacePct: 50,
    safePct: 9,
    fitMode: "none",
    maskShape: "circle",
    borderStyle: "none",
    scrimOverlay: "none",
    structuralAccent: "singular_tonal_color_orb_specimen",
    displayFont: "Liberation Sans",
    bodyFont: "DejaVu Sans Mono",
    headlineCase: "title",
    scaleRatio: 2.6,
    alignment: "right",
    modePreference: "light",
    backgroundTreatment: "paper_grain",
    surfaceStyle: "flat",
    eyebrowSlot: "top_left",
    headlineSlot: "lower",
    sublineSlot: "below_headline",
    ctaSlot: "bottom_right",
    metadataSlot: "top_bar",
    contentStudioLayoutId: "type_column_promo",
    motif: "concentric_rings",
    visualElements: ["color_orb", "negative_space", "mono_index"],
    moodAffinities: ["pure", "minimal", "ambient", "instrument", "calm"],
    objectives: ["launch_single", "audience_growth"],
    stages: ["foundation", "evergreen"],
    supportsPortrait: false,
    supportsArtwork: false,
    supportsTypoOnly: true,
    avoidWhen: ["Photo-led fan appreciation posts"],
  },
  {
    id: "min_mus_08",
    name: "Vertical Listening Note",
    family: "minimalist_music",
    description: "Tailored tall-format listening card balancing upper small artwork chip, generous air, and crisp lower title + prompt.",
    dimKeys: PORTRAIT_STORY_DIM_KEYS.concat(["1:1"]),
    archetype: "vertical_note_air",
    gridColumns: 8,
    negativeSpacePct: 48,
    safePct: 9,
    fitMode: "matte_inset",
    focalBias: "center",
    maskShape: "rect",
    borderStyle: "hairline",
    scrimOverlay: "none",
    structuralAccent: "centered_air_gap_and_bottom_hairline",
    displayFont: "Liberation Sans",
    bodyFont: "Liberation Sans",
    headlineCase: "title",
    scaleRatio: 2.5,
    alignment: "center",
    modePreference: "dark",
    backgroundTreatment: "solid_matte",
    surfaceStyle: "flat",
    eyebrowSlot: "top_center",
    headlineSlot: "center",
    sublineSlot: "below_headline",
    ctaSlot: "bottom_center",
    metadataSlot: "bottom_rule",
    contentStudioLayoutId: "listening_card",
    motif: "corner_brackets",
    visualElements: ["small_artwork_chip", "tall_air_gap", "bottom_prompt"],
    moodAffinities: ["story", "midnight", "calm", "playlist", "stream"],
    objectives: ["audience_growth", "launch_single"],
    stages: ["release_day", "post_release", "evergreen"],
    avoidWhen: ["Landscape 16:9 banners"],
  },

  // ==================== 6. AFRICAN MUSIC CULTURE (5) ====================
  {
    id: "afr_cul_01",
    name: "Lagos Horizon Editorial",
    family: "african_music_culture",
    description: "Contemporary warm architectural horizon bands framing bold modern typography and centered high-res cover or portrait.",
    dimKeys: ALL_DIM_KEYS,
    archetype: "horizon_architectural_bands",
    gridColumns: 12,
    negativeSpacePct: 28,
    safePct: 7,
    fitMode: "cover",
    focalBias: "top",
    maskShape: "rect",
    borderStyle: "hairline",
    scrimOverlay: "none",
    structuralAccent: "layered_mineral_horizon_stripes",
    displayFont: "Liberation Sans",
    bodyFont: "Liberation Sans",
    headlineCase: "upper",
    scaleRatio: 2.9,
    trackingEm: 0.05,
    alignment: "center",
    modePreference: "adaptive",
    backgroundTreatment: "band_horizon",
    surfaceStyle: "editorial_card",
    eyebrowSlot: "top_center",
    headlineSlot: "lower",
    sublineSlot: "below_headline",
    ctaSlot: "pill_bar",
    metadataSlot: "top_bar",
    contentStudioLayoutId: "woven_horizon",
    motif: "editorial_frame",
    visualElements: ["horizon_bands", "centered_frame", "warm_divider"],
    moodAffinities: ["afrobeats", "lagos", "warm", "contemporary", "sunlit"],
    objectives: ["launch_single", "cultural_moment", "album_rollout"],
    stages: ["foundation", "pre_release", "release_day", "evergreen"],
    avoidWhen: ["Cold monochrome classical recitals"],
  },
  {
    id: "afr_cul_02",
    name: "Accra Rhythm Grid",
    family: "african_music_culture",
    description: "Measured geometric cadence bar echoing contemporary West African textile proportion via pure modern bars and crisp negative space.",
    dimKeys: SOCIAL_DIM_KEYS,
    archetype: "rhythmic_bar_cadence",
    gridColumns: 12,
    negativeSpacePct: 30,
    safePct: 7,
    fitMode: "matte_inset",
    focalBias: "center",
    maskShape: "rect",
    borderStyle: "hairline",
    scrimOverlay: "none",
    structuralAccent: "asymmetric_rhythmic_vertical_edge_bars",
    displayFont: "Liberation Serif",
    bodyFont: "DejaVu Sans Mono",
    headlineCase: "upper",
    scaleRatio: 2.7,
    trackingEm: 0.04,
    alignment: "left",
    modePreference: "adaptive",
    backgroundTreatment: "architectural_rule",
    surfaceStyle: "bordered_frame",
    eyebrowSlot: "top_left",
    headlineSlot: "upper",
    sublineSlot: "footer_ledger",
    ctaSlot: "bottom_left",
    metadataSlot: "vertical_spine",
    contentStudioLayoutId: "woven_horizon",
    motif: "swiss_crossgrid",
    visualElements: ["cadence_bars", "modern_grid", "serif_caps"],
    moodAffinities: ["highlife", "accra", "groove", "heritage", "editorial"],
    objectives: ["cultural_moment", "album_rollout", "visual_storytelling"],
    stages: ["foundation", "release_day", "post_release", "evergreen"],
    avoidWhen: ["Literal cliché tribal clip-art expectations"],
  },
  {
    id: "afr_cul_03",
    name: "Jo'burg Nightline Poster",
    family: "african_music_culture",
    description: "Deep nocturnal club-editorial canvas slicing a glowing diagonal light wedge behind sharp condensed headline and portrait.",
    dimKeys: ALL_DIM_KEYS,
    archetype: "nocturnal_light_wedge",
    gridColumns: 12,
    negativeSpacePct: 26,
    safePct: 6,
    fitMode: "cover",
    focalBias: "top",
    maskShape: "chamfer",
    borderStyle: "none",
    scrimOverlay: "bottom_gradient",
    structuralAccent: "slanted_light_wedge_and_nightline_bar",
    displayFont: "Liberation Sans Narrow",
    bodyFont: "DejaVu Sans Mono",
    headlineCase: "upper",
    scaleRatio: 3.1,
    trackingEm: 0.04,
    alignment: "left",
    modePreference: "dark",
    backgroundTreatment: "diagonal_field",
    surfaceStyle: "flat",
    eyebrowSlot: "top_left",
    headlineSlot: "over_scrim",
    sublineSlot: "bottom_bar",
    ctaSlot: "bottom_right",
    metadataSlot: "top_bar",
    contentStudioLayoutId: "kinetic_poster",
    motif: "diagonal_slash",
    visualElements: ["light_wedge", "night_gradient", "condensed_lockup"],
    moodAffinities: ["amapiano", "johannesburg", "club", "night", "pulse"],
    objectives: ["launch_single", "cultural_moment"],
    stages: ["pre_release", "release_day"],
    avoidWhen: ["Daylight pastoral acoustic cards"],
  },
  {
    id: "afr_cul_04",
    name: "Nairobi Archway Monograph",
    family: "african_music_culture",
    description: "Warm sunlit architectural arch framing artist imagery above dual-column modern serif title and understated community credits.",
    dimKeys: PORTRAIT_STORY_DIM_KEYS.concat(["1:1"]),
    archetype: "sunlit_arch_monograph",
    gridColumns: 10,
    negativeSpacePct: 36,
    safePct: 8,
    fitMode: "cover",
    focalBias: "top",
    maskShape: "arch",
    borderStyle: "double_rule",
    scrimOverlay: "none",
    structuralAccent: "warm_arch_outline_and_dual_caption_column",
    displayFont: "Liberation Serif",
    bodyFont: "Liberation Sans",
    headlineCase: "title",
    scaleRatio: 2.6,
    alignment: "left",
    modePreference: "light",
    backgroundTreatment: "paper_grain",
    surfaceStyle: "editorial_card",
    eyebrowSlot: "top_left",
    headlineSlot: "lower",
    sublineSlot: "opposite_column",
    ctaSlot: "bottom_right",
    metadataSlot: "bottom_rule",
    contentStudioLayoutId: "portrait_aperture",
    motif: "editorial_frame",
    visualElements: ["arch_outline", "warm_stone_margin", "dual_footer"],
    moodAffinities: ["afro-soul", "nairobi", "alt", "culture", "portrait"],
    objectives: ["visual_storytelling", "press_editorial", "cultural_moment"],
    stages: ["foundation", "post_release", "evergreen"],
    avoidWhen: ["Hard industrial techno announcements"],
  },
  {
    id: "afr_cul_05",
    name: "Diaspora Courtyard Split",
    family: "african_music_culture",
    description: "Balanced split geometry honoring contemporary diaspora press photography alongside stacked modern sans headlines and tonal block.",
    dimKeys: FEED_WIDE_DIM_KEYS,
    archetype: "courtyard_tonal_split",
    gridColumns: 12,
    negativeSpacePct: 32,
    safePct: 7,
    fitMode: "cover",
    focalBias: "center",
    maskShape: "split",
    borderStyle: "hairline",
    scrimOverlay: "none",
    structuralAccent: "split_tonal_courtyard_panel_and_accent_bar",
    displayFont: "Liberation Sans",
    bodyFont: "Liberation Sans",
    headlineCase: "upper",
    scaleRatio: 2.7,
    trackingEm: 0.05,
    alignment: "left",
    modePreference: "adaptive",
    backgroundTreatment: "split_duotone",
    surfaceStyle: "flat",
    eyebrowSlot: "top_left",
    headlineSlot: "left_column",
    sublineSlot: "below_headline",
    ctaSlot: "pill_bar",
    metadataSlot: "top_bar",
    contentStudioLayoutId: "split_editorial",
    motif: "split_monolith",
    visualElements: ["courtyard_split", "accent_bar", "editorial_sans"],
    moodAffinities: ["diaspora", "afro-fusion", "community", "modern", "live"],
    objectives: ["cultural_moment", "press_editorial", "audience_growth"],
    stages: ["foundation", "post_release", "evergreen"],
    avoidWhen: ["Strict narrow 9:16 stories"],
  },

  // ==================== 7. EXPERIMENTAL / ALTERNATIVE (5) ====================
  {
    id: "exp_alt_01",
    name: "Modular Spine Shift",
    family: "experimental_alternative",
    description: "Asymmetric vertical sidebar carrying rotated edition metadata next to a stepped modular artwork window and offset title.",
    dimKeys: ALL_DIM_KEYS,
    archetype: "modular_spine_shift",
    gridColumns: 12,
    negativeSpacePct: 32,
    safePct: 7,
    fitMode: "cover",
    focalBias: "center",
    maskShape: "rect",
    borderStyle: "hairline",
    scrimOverlay: "none",
    structuralAccent: "colored_vertical_index_spine_and_modular_cells",
    displayFont: "Liberation Sans",
    bodyFont: "DejaVu Sans Mono",
    headlineCase: "mixed",
    scaleRatio: 2.8,
    trackingEm: 0.01,
    alignment: "left",
    modePreference: "adaptive",
    backgroundTreatment: "swiss_grid",
    surfaceStyle: "bordered_frame",
    eyebrowSlot: "spine_left",
    headlineSlot: "lower",
    sublineSlot: "below_headline",
    ctaSlot: "bottom_right",
    metadataSlot: "vertical_spine",
    contentStudioLayoutId: "experimental_modular",
    motif: "swiss_crossgrid",
    visualElements: ["index_spine", "stepped_cells", "asymmetric_type"],
    moodAffinities: ["experimental", "modular", "art", "alte", "avant"],
    objectives: ["visual_storytelling", "album_rollout"],
    stages: ["foundation", "release_day", "evergreen"],
    avoidWhen: ["Conventional pop pre-save cards"],
  },
  {
    id: "exp_alt_02",
    name: "Orbital Focal Ring",
    family: "experimental_alternative",
    description: "Off-axis planetary ring arc intersecting a circular visual crop while display type anchors counter-balance diagonally.",
    dimKeys: SOCIAL_DIM_KEYS,
    archetype: "orbital_ring_offset",
    gridColumns: 10,
    negativeSpacePct: 40,
    safePct: 8,
    fitMode: "cover",
    focalBias: "center",
    maskShape: "circle",
    borderStyle: "none",
    scrimOverlay: "none",
    structuralAccent: "off_axis_orbital_ellipse_and_dot_marker",
    displayFont: "Liberation Sans",
    bodyFont: "DejaVu Sans Mono",
    headlineCase: "upper",
    scaleRatio: 2.6,
    trackingEm: 0.1,
    alignment: "left",
    modePreference: "dark",
    backgroundTreatment: "radial_glow",
    surfaceStyle: "flat",
    eyebrowSlot: "top_right",
    headlineSlot: "lower",
    sublineSlot: "below_headline",
    ctaSlot: "bottom_right",
    metadataSlot: "corner_index",
    contentStudioLayoutId: "experimental_modular",
    motif: "concentric_rings",
    visualElements: ["orbital_ellipse", "offset_circle", "dot_node"],
    moodAffinities: ["synth", "cosmic", "ambient", "future", "electronic"],
    objectives: ["launch_single", "visual_storytelling"],
    stages: ["foundation", "pre_release", "release_day"],
    avoidWhen: ["Traditional folk or gospel announcements"],
  },
  {
    id: "exp_alt_03",
    name: "Duotone Blueprint Axis",
    family: "experimental_alternative",
    description: "Technical blueprint coordinate hairlines framing an angled cutout image and stark mono-sans contrast lockup.",
    dimKeys: ALL_DIM_KEYS,
    archetype: "blueprint_coordinate_axis",
    gridColumns: 12,
    negativeSpacePct: 36,
    safePct: 7,
    fitMode: "matte_inset",
    focalBias: "center",
    rotationDeg: 3,
    maskShape: "chamfer",
    borderStyle: "corner_crop",
    scrimOverlay: "none",
    structuralAccent: "blueprint_axes_crosshair_and_chamfer_cut",
    displayFont: "Liberation Sans Narrow",
    bodyFont: "DejaVu Sans Mono",
    headlineCase: "upper",
    scaleRatio: 2.7,
    trackingEm: 0.08,
    alignment: "left",
    modePreference: "adaptive",
    backgroundTreatment: "architectural_rule",
    surfaceStyle: "bordered_frame",
    eyebrowSlot: "top_left",
    headlineSlot: "upper",
    sublineSlot: "bottom_bar",
    ctaSlot: "bottom_right",
    metadataSlot: "top_bar",
    contentStudioLayoutId: "experimental_modular",
    motif: "corner_brackets",
    visualElements: ["blueprint_axis", "crosshair", "rotated_chamfer"],
    moodAffinities: ["technical", "glitch", "electronic", "alt", "leftfield"],
    objectives: ["album_rollout", "visual_storytelling"],
    stages: ["foundation", "pre_release", "evergreen"],
    avoidWhen: ["Soft romantic acoustic covers"],
  },
  {
    id: "exp_alt_04",
    name: "Fractured Band Collage",
    family: "experimental_alternative",
    description: "Three parallel stepped horizontal bands dividing title typography, offset artwork slice, and rotated micro-metadata.",
    dimKeys: SOCIAL_DIM_KEYS,
    archetype: "fractured_step_bands",
    gridColumns: 8,
    negativeSpacePct: 28,
    safePct: 7,
    fitMode: "cover",
    focalBias: "center",
    maskShape: "strip",
    borderStyle: "heavy_rule",
    scrimOverlay: "none",
    structuralAccent: "stepped_horizontal_cut_bands",
    displayFont: "Liberation Sans Narrow",
    bodyFont: "DejaVu Sans Mono",
    headlineCase: "upper",
    scaleRatio: 3.0,
    alignment: "center",
    modePreference: "dark",
    backgroundTreatment: "band_horizon",
    surfaceStyle: "flat",
    eyebrowSlot: "top_center",
    headlineSlot: "split_bands",
    sublineSlot: "below_headline",
    ctaSlot: "pill_bar",
    metadataSlot: "corner_index",
    contentStudioLayoutId: "experimental_modular",
    motif: "diagonal_slash",
    visualElements: ["step_bands", "cut_slice", "centered_accent"],
    moodAffinities: ["experimental", "hyperpop", "avant", "disruptive", "bold"],
    objectives: ["launch_single", "cultural_moment"],
    stages: ["pre_release", "release_day"],
    avoidWhen: ["Formal press release one-sheets"],
  },
  {
    id: "exp_alt_05",
    name: "Gallery Void Counterpoint",
    family: "experimental_alternative",
    description: "Stark asymmetric void occupying the upper-left quadrant while a crisp right-pinned caption stack anchors an edge-offset visual.",
    dimKeys: FEED_WIDE_DIM_KEYS,
    archetype: "void_counterpoint_edge",
    gridColumns: 12,
    negativeSpacePct: 48,
    safePct: 8,
    fitMode: "cover",
    focalBias: "right",
    maskShape: "rect",
    borderStyle: "hairline",
    scrimOverlay: "none",
    structuralAccent: "intentional_48pct_void_quadrant_and_edge_pin",
    displayFont: "Liberation Serif",
    bodyFont: "DejaVu Sans Mono",
    headlineCase: "mixed",
    scaleRatio: 2.5,
    alignment: "right",
    modePreference: "light",
    backgroundTreatment: "paper_grain",
    surfaceStyle: "flat",
    eyebrowSlot: "top_right",
    headlineSlot: "right_column",
    sublineSlot: "corner_caption",
    ctaSlot: "bottom_right",
    metadataSlot: "vertical_spine",
    contentStudioLayoutId: "experimental_modular",
    motif: "editorial_frame",
    visualElements: ["void_quadrant", "edge_pin", "right_serif_stack"],
    moodAffinities: ["art-pop", "gallery", "poetic", "avant", "quiet"],
    objectives: ["visual_storytelling", "press_editorial"],
    stages: ["foundation", "post_release", "evergreen"],
    avoidWhen: ["Dense announcement calendars"],
  },
];

export const BUILTIN_DESIGN_MASTERS: readonly DesignMasterSpec[] = BUILTIN_MASTER_SEEDS.map(buildMaster);

// Pre-built O(1) indexes over built-in masters for scalable lookup without full-array scans
const BUILTIN_BY_ID = new Map<string, DesignMasterSpec>(BUILTIN_DESIGN_MASTERS.map((m) => [m.id, m]));
const BUILTIN_BY_FAMILY = new Map<DesignMasterFamilyId, DesignMasterSpec[]>();
for (const master of BUILTIN_DESIGN_MASTERS) {
  const list = BUILTIN_BY_FAMILY.get(master.family) || [];
  list.push(master);
  BUILTIN_BY_FAMILY.set(master.family, list);
}

function getRegistryState(): PersistedTemplateRegistryState {
  const ps = db.getPlatformSettings() as Record<string, any>;
  const existing = ps.creativeProductionRegistry as PersistedTemplateRegistryState | undefined;
  if (existing && typeof existing === "object") {
    return {
      version: existing.version || DESIGN_MASTER_FOUNDATION_VERSION,
      customMasters: Array.isArray(existing.customMasters) ? [...existing.customMasters] : [],
      statusOverrides:
        existing.statusOverrides && typeof existing.statusOverrides === "object"
          ? { ...existing.statusOverrides }
          : {},
      usageHistory: Array.isArray(existing.usageHistory) ? [...existing.usageHistory] : [],
      updatedAt: existing.updatedAt || new Date().toISOString(),
    };
  }
  return {
    version: DESIGN_MASTER_FOUNDATION_VERSION,
    customMasters: [],
    statusOverrides: {},
    usageHistory: [],
    updatedAt: new Date().toISOString(),
  };
}

function saveRegistryState(next: PersistedTemplateRegistryState): void {
  next.updatedAt = new Date().toISOString();
  db.updatePlatformSettings({ creativeProductionRegistry: next } as any);
}

function applyOverride(master: DesignMasterSpec, overrides: PersistedTemplateRegistryState["statusOverrides"]): DesignMasterSpec {
  const ov = overrides[master.id];
  if (!ov) return master;
  return {
    ...master,
    status: ov.status,
    ...(ov.version ? { version: ov.version } : {}),
    ...(ov.deprecatedById ? { deprecatedById: ov.deprecatedById } : {}),
  };
}

/**
 * Returns a single design master by ID (O(1) for built-ins, checks custom masters & status overrides).
 */
export function getDesignMasterById(templateId: string): DesignMasterSpec | undefined {
  const id = String(templateId || "").trim();
  if (!id) return undefined;
  const state = getRegistryState();
  const base = BUILTIN_BY_ID.get(id) || state.customMasters.find((m) => m.id === id);
  if (!base) return undefined;
  return applyOverride(base, state.statusOverrides);
}

/**
 * Follows deprecatedById replacement pointers safely (cycle-guarded) to find the active successor.
 */
export function resolveActiveReplacementMaster(templateId: string): DesignMasterSpec | undefined {
  const seen = new Set<string>();
  let current = getDesignMasterById(templateId);
  while (current && current.status === "deprecated" && current.deprecatedById && !seen.has(current.id)) {
    seen.add(current.id);
    current = getDesignMasterById(current.deprecatedById);
  }
  return current;
}

export interface DesignMasterFilterQuery {
  family?: DesignMasterFamilyId | "all";
  status?: DesignMasterStatus | "all";
  productionType?: DesignMasterProductionType;
  aspectRatio?: DesignMasterAspectRatio;
  platform?: DesignMasterPlatformId;
  supportsTypographicOnly?: boolean;
  search?: string;
  page?: number;
  pageSize?: number;
}

export interface DesignMasterQueryResult {
  items: DesignMasterSpec[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  countsByFamily: Record<DesignMasterFamilyId, number>;
  countsByStatus: Record<DesignMasterStatus, number>;
}

/**
 * Indexed, filtered, paginated query over the shared design master catalogue.
 * Avoids returning the entire catalogue unless explicitly requested by pageSize.
 */
export function queryDesignMasters(query: DesignMasterFilterQuery = {}): DesignMasterQueryResult {
  const state = getRegistryState();
  const baseList: DesignMasterSpec[] =
    query.family && query.family !== "all"
      ? [
          ...(BUILTIN_BY_FAMILY.get(query.family) || []),
          ...state.customMasters.filter((m) => m.family === query.family),
        ]
      : [...BUILTIN_DESIGN_MASTERS, ...state.customMasters];

  const allResolved = [...BUILTIN_DESIGN_MASTERS, ...state.customMasters].map((m) =>
    applyOverride(m, state.statusOverrides)
  );

  const countsByFamily: Record<DesignMasterFamilyId, number> = {
    editorial_luxury: 0,
    cinematic_portrait: 0,
    brutalist_typography: 0,
    contemporary_collage: 0,
    minimalist_music: 0,
    african_music_culture: 0,
    experimental_alternative: 0,
  };
  const countsByStatus: Record<DesignMasterStatus, number> = {
    active: 0,
    draft: 0,
    deprecated: 0,
  };
  for (const m of allResolved) {
    countsByFamily[m.family] = (countsByFamily[m.family] || 0) + 1;
    countsByStatus[m.status] = (countsByStatus[m.status] || 0) + 1;
  }

  const q = String(query.search || "").trim().toLowerCase();
  const filtered = baseList
    .map((m) => applyOverride(m, state.statusOverrides))
    .filter((m) => {
      if (query.status && query.status !== "all" && m.status !== query.status) return false;
      if (query.productionType && !m.supportedProductionTypes.includes(query.productionType)) return false;
      if (query.aspectRatio && !m.supportedDimensions.some((d) => d.aspectRatio === query.aspectRatio)) return false;
      if (query.platform && !m.supportedPlatforms.includes(query.platform)) return false;
      if (query.supportsTypographicOnly === true && !m.compatibility.supportsTypographicOnly) return false;
      if (q) {
        const hay = `${m.id} ${m.name} ${m.description} ${m.family} ${m.composition.archetype} ${m.compatibility.moodAffinities.join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

  const pageSize = Math.max(1, Math.min(100, Number(query.pageSize) || 25));
  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.max(1, Math.min(totalPages, Number(query.page) || 1));
  const start = (page - 1) * pageSize;

  return {
    items: filtered.slice(start, start + pageSize),
    total,
    page,
    pageSize,
    totalPages,
    countsByFamily,
    countsByStatus,
  };
}

/**
 * Validates a DesignMasterSpec candidate strictly before registration.
 */
export function validateDesignMasterSpec(spec: Partial<DesignMasterSpec>): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!spec.id || !/^[a-z0-9_]{3,48}$/.test(spec.id)) {
    errors.push("id must be 3-48 lowercase alphanumeric/underscore characters.");
  }
  if (!spec.name || spec.name.trim().length < 3 || spec.name.trim().length > 80) {
    errors.push("name must be 3-80 characters.");
  }
  if (!spec.family || !DESIGN_MASTER_FAMILY_MAP.has(spec.family)) {
    errors.push("family must be one of the 7 canonical design families.");
  }
  if (!spec.version || !/^\d+\.\d+\.\d+$/.test(spec.version)) {
    errors.push("version must follow semver format (e.g. 1.0.0).");
  }
  if (!spec.description || spec.description.trim().length < 10) {
    errors.push("description must be at least 10 characters.");
  }
  if (!Array.isArray(spec.supportedDimensions) || spec.supportedDimensions.length === 0) {
    errors.push("supportedDimensions must contain at least one dimension.");
  } else {
    for (const d of spec.supportedDimensions) {
      if (!STANDARD_DIMENSIONS[d.aspectRatio]) {
        errors.push(`Unsupported aspect ratio: ${String(d.aspectRatio)}`);
      }
      if (!d.width || !d.height || d.width < 320 || d.height < 320) {
        errors.push(`Invalid pixel dimensions for ${String(d.aspectRatio)}.`);
      }
    }
  }
  if (!spec.composition || !spec.composition.archetype) {
    errors.push("composition.archetype is required.");
  }
  if (!spec.typography || !spec.typography.displayFont || !spec.typography.bodyFont) {
    errors.push("typography.displayFont and typography.bodyFont are required.");
  }
  if (spec.status && !["active", "draft", "deprecated"].includes(spec.status)) {
    errors.push("status must be active, draft, or deprecated.");
  }
  return { valid: errors.length === 0, errors };
}

/**
 * Registers a new validated custom Design Master in platform_settings.creativeProductionRegistry.
 */
export function registerCustomDesignMaster(spec: DesignMasterSpec, actorId: string): DesignMasterSpec {
  const validation = validateDesignMasterSpec(spec);
  if (!validation.valid) {
    const err: any = new Error(`Invalid design master: ${validation.errors.join(" ")}`);
    err.statusCode = 400;
    err.errors = validation.errors;
    throw err;
  }
  if (BUILTIN_BY_ID.has(spec.id)) {
    const err: any = new Error(`Cannot overwrite built-in master "${spec.id}". Bump version or use a new id.`);
    err.statusCode = 409;
    throw err;
  }
  const state = getRegistryState();
  if (state.customMasters.some((m) => m.id === spec.id)) {
    const err: any = new Error(`Design master "${spec.id}" already exists.`);
    err.statusCode = 409;
    throw err;
  }
  const cleanSpec: DesignMasterSpec = {
    ...spec,
    status: spec.status || "draft",
  };
  state.customMasters.push(cleanSpec);
  state.statusOverrides[cleanSpec.id] = {
    status: cleanSpec.status,
    version: cleanSpec.version,
    updatedAt: new Date().toISOString(),
    updatedBy: actorId,
    note: "Registered custom design master",
  };
  saveRegistryState(state);
  return cleanSpec;
}

/**
 * Updates lifecycle status (active / draft / deprecated), optional version bump, and optional replacement pointer.
 */
export function updateDesignMasterStatus(params: {
  templateId: string;
  status: DesignMasterStatus;
  deprecatedById?: string;
  bumpVersion?: "patch" | "minor" | "major";
  actorId: string;
  note?: string;
}): DesignMasterSpec {
  const existing = getDesignMasterById(params.templateId);
  if (!existing) {
    const err: any = new Error(`Design master "${params.templateId}" not found.`);
    err.statusCode = 404;
    throw err;
  }
  if (params.status === "deprecated" && params.deprecatedById) {
    if (params.deprecatedById === params.templateId) {
      const err: any = new Error("A template cannot replace itself.");
      err.statusCode = 400;
      throw err;
    }
    const replacement = getDesignMasterById(params.deprecatedById);
    if (!replacement) {
      const err: any = new Error(`Replacement master "${params.deprecatedById}" not found.`);
      err.statusCode = 404;
      throw err;
    }
  }
  let nextVersion = existing.version;
  if (params.bumpVersion) {
    const [maj, min, pat] = existing.version.split(".").map((n) => parseInt(n, 10) || 0);
    if (params.bumpVersion === "major") nextVersion = `${maj + 1}.0.0`;
    else if (params.bumpVersion === "minor") nextVersion = `${maj}.${min + 1}.0`;
    else nextVersion = `${maj}.${min}.${pat + 1}`;
  }
  const state = getRegistryState();
  state.statusOverrides[existing.id] = {
    status: params.status,
    version: nextVersion,
    deprecatedById: params.status === "deprecated" ? params.deprecatedById : undefined,
    updatedAt: new Date().toISOString(),
    updatedBy: params.actorId,
    note: params.note?.slice(0, 240),
  };
  saveRegistryState(state);
  return {
    ...existing,
    status: params.status,
    version: nextVersion,
    ...(params.status === "deprecated" && params.deprecatedById ? { deprecatedById: params.deprecatedById } : {}),
  };
}

/**
 * Records template usage in a bounded ring buffer for repetition prevention & usage analytics.
 * Idempotent when releaseId + templateId already recorded for the same run.
 */
export function recordDesignMasterUsage(input: Omit<DesignMasterUsageRecord, "id" | "usedAt">): DesignMasterUsageRecord {
  const state = getRegistryState();
  if (input.releaseId) {
    const duplicate = state.usageHistory.find(
      (u) =>
        u.workspaceId === input.workspaceId &&
        u.releaseId === input.releaseId &&
        u.templateId === input.templateId &&
        u.productionType === input.productionType
    );
    if (duplicate) {
      return duplicate;
    }
  }
  const entry: DesignMasterUsageRecord = {
    ...input,
    id: `tmu_${crypto.randomBytes(6).toString("hex")}`,
    usedAt: new Date().toISOString(),
  };
  state.usageHistory.unshift(entry);
  if (state.usageHistory.length > MAX_TEMPLATE_USAGE_HISTORY) {
    state.usageHistory = state.usageHistory.slice(0, MAX_TEMPLATE_USAGE_HISTORY);
  }
  saveRegistryState(state);
  return entry;
}

export function getDesignMasterUsageHistory(filter?: {
  workspaceId?: string;
  family?: DesignMasterFamilyId;
  templateId?: string;
  productionType?: DesignMasterProductionType;
  limit?: number;
}): DesignMasterUsageRecord[] {
  const state = getRegistryState();
  const limit = Math.max(1, Math.min(200, Number(filter?.limit) || 50));
  return state.usageHistory
    .filter((u) => {
      if (filter?.workspaceId && u.workspaceId !== filter.workspaceId) return false;
      if (filter?.family && u.family !== filter.family) return false;
      if (filter?.templateId && u.templateId !== filter.templateId) return false;
      if (filter?.productionType && u.productionType !== filter.productionType) return false;
      return true;
    })
    .slice(0, limit);
}

export function getDesignMasterRegistrySummary() {
  const q = queryDesignMasters({ page: 1, pageSize: 1 });
  const state = getRegistryState();
  const usageCountsByFamily: Record<string, number> = {};
  const usageCountsByTemplate: Record<string, number> = {};
  for (const u of state.usageHistory) {
    usageCountsByFamily[u.family] = (usageCountsByFamily[u.family] || 0) + 1;
    usageCountsByTemplate[u.templateId] = (usageCountsByTemplate[u.templateId] || 0) + 1;
  }
  return {
    foundationVersion: DESIGN_MASTER_FOUNDATION_VERSION,
    totalMasters: q.total,
    builtinMastersCount: BUILTIN_DESIGN_MASTERS.length,
    customMastersCount: state.customMasters.length,
    countsByFamily: q.countsByFamily,
    countsByStatus: q.countsByStatus,
    families: DESIGN_MASTER_FAMILIES,
    usageHistoryCount: state.usageHistory.length,
    usageCountsByFamily,
    topUsedTemplates: Object.entries(usageCountsByTemplate)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([templateId, count]) => ({ templateId, count })),
    updatedAt: state.updatedAt,
  };
}

export function getAllActiveDesignMasters(): DesignMasterSpec[] {
  return queryDesignMasters({ status: "active", page: 1, pageSize: 100 }).items;
}
