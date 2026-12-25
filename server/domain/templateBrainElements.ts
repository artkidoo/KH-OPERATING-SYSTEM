import type {
  ArtistContentStudioAspectRatio,
  ContentStudioVisualFamily,
  CreativeBrainElementCategory,
  CreativeBrainElementPreset,
  CreativeBrainElementSelection,
  CreativeBrainLayoutStructureId,
  CreativeBrainPaletteBalance,
} from "../../src/types";

export const ALL_CREATIVE_BRAIN_FAMILIES: readonly ContentStudioVisualFamily[] = [
  "editorial_luxury",
  "cinematic_portrait",
  "brutalist_typography",
  "creative_collage",
  "minimalist_music",
  "african_music_culture",
  "contemporary_experimental",
  "typography_led_promo",
] as const;

export const ALL_ELEMENT_CATEGORIES: readonly CreativeBrainElementCategory[] = [
  "typography_system",
  "headline_treatment",
  "image_composition",
  "portrait_crop",
  "background_treatment",
  "geometric_shape",
  "graphic_texture",
  "frame_border",
  "editorial_grid",
  "collage_element",
  "sticker_badge",
  "music_element",
  "decorative_detail",
  "artist_accent",
  "cta_block",
  "platform_structure",
] as const;

export const ALL_LAYOUT_STRUCTURES: ReadonlyArray<{
  id: CreativeBrainLayoutStructureId;
  label: string;
  description: string;
}> = [
  {
    id: "split_editorial",
    label: "Split Editorial Broadsheet",
    description: "Asymmetric two-column headline and frame balance with disciplined hairline rules.",
  },
  {
    id: "portrait_aperture",
    label: "Cinematic Portrait Aperture",
    description: "Large atmospheric canvas with bottom gradient scrim plaque for artist storytelling.",
  },
  {
    id: "kinetic_poster",
    label: "Diagonal Brutalist Poster",
    description: "High-voltage angled geometric split with framed display typography plates.",
  },
  {
    id: "archival_collage",
    label: "Archival Contact-Sheet Collage",
    description: "Perforated film strip, taped matte card, and tactile studio notebook note block.",
  },
  {
    id: "listening_card",
    label: "Centered Listening Sleeve",
    description: "Centered sleeve/vinyl aperture paired with rhythmic waveform cadence bars.",
  },
  {
    id: "woven_horizon",
    label: "Woven Horizon Cultural Frame",
    description: "Top/bottom heritage color bands, diamond lattice motif, and grounded plaque CTA.",
  },
  {
    id: "experimental_modular",
    label: "Contemporary Modular Matrix",
    description: "Offset concentric orbital rings, corner crosshairs, and floating index card.",
  },
  {
    id: "type_column_promo",
    label: "Architectural Type-Led Column",
    description: "Oversized typographic focal stack with timecode sidebar and zero photo dependency.",
  },
];

export const CREATIVE_BRAIN_ELEMENT_CATALOG: readonly CreativeBrainElementPreset[] = [
  // 1. Typography Systems
  {
    id: "typo_serif_grotesk",
    category: "typography_system",
    label: "Classic Serif + Grotesk",
    description: "Editorial serif display headlines paired with clean grotesque body and monospace metadata.",
    supportedFamilies: ["editorial_luxury", "cinematic_portrait", "creative_collage"],
    supportedRatios: ["1:1", "4:5", "9:16"],
  },
  {
    id: "typo_brutal_display",
    category: "typography_system",
    label: "Condensed Impact Display",
    description: "Heavy uppercase display letterforms anchored with crisp tabular monospace tags.",
    supportedFamilies: ["brutalist_typography", "african_music_culture", "typography_led_promo"],
    supportedRatios: ["1:1", "4:5", "9:16"],
  },
  {
    id: "typo_modern_sans_mono",
    category: "typography_system",
    label: "Clean Studio Sans + Mono",
    description: "Balanced modern geometric sans-serif paired with technical timecode labels.",
    supportedFamilies: ["minimalist_music", "contemporary_experimental", "typography_led_promo"],
    supportedRatios: ["1:1", "4:5", "9:16"],
  },

  // 2. Headline Treatments
  {
    id: "head_clean_editorial",
    category: "headline_treatment",
    label: "Editorial Flush Left",
    description: "Measured line breaks with understated accent rule underneath.",
    supportedFamilies: ["editorial_luxury", "cinematic_portrait", "minimalist_music"],
    supportedRatios: ["1:1", "4:5", "9:16"],
  },
  {
    id: "head_boxed_plate",
    category: "headline_treatment",
    label: "Solid Poster Plate",
    description: "High-contrast rectangular ink plate framing bold uppercase headlines.",
    supportedFamilies: ["brutalist_typography", "typography_led_promo", "contemporary_experimental"],
    supportedRatios: ["1:1", "4:5", "9:16"],
  },
  {
    id: "head_stacked_kinetic",
    category: "headline_treatment",
    label: "Oversized Stacked Index",
    description: "Tight-leading display stack paired with vertical index numeral.",
    supportedFamilies: ["typography_led_promo", "contemporary_experimental", "african_music_culture"],
    supportedRatios: ["1:1", "4:5", "9:16"],
  },
  {
    id: "head_centered_sleeve",
    category: "headline_treatment",
    label: "Centered Liner Note",
    description: "Centered title lockup balanced cleanly beneath square focal frame.",
    supportedFamilies: ["minimalist_music", "editorial_luxury"],
    supportedRatios: ["1:1", "4:5", "9:16"],
  },

  // 3. Image Compositions
  {
    id: "img_comp_split_right",
    category: "image_composition",
    label: "Asymmetric Right Frame",
    description: "Visual anchored cleanly on right half alongside left-aligned editorial type.",
    supportedFamilies: ["editorial_luxury", "creative_collage", "typography_led_promo"],
    supportedRatios: ["1:1", "4:5", "9:16"],
  },
  {
    id: "img_comp_hero_aperture",
    category: "image_composition",
    label: "Wide Hero Aperture",
    description: "Full-width focal viewport with lower tonal scrim protecting typography.",
    supportedFamilies: ["cinematic_portrait", "contemporary_experimental"],
    supportedRatios: ["1:1", "4:5", "9:16"],
  },
  {
    id: "img_comp_centered_sleeve",
    category: "image_composition",
    label: "Centered Sleeve Window",
    description: "Balanced central square frame with breathing margins on all sides.",
    supportedFamilies: ["minimalist_music", "african_music_culture", "editorial_luxury"],
    supportedRatios: ["1:1", "4:5", "9:16"],
  },
  {
    id: "img_comp_typographic_void",
    category: "image_composition",
    label: "Pure Typographic / Geometric",
    description: "No photo required — builds structural focal art from geometry and motif.",
    supportedFamilies: ALL_CREATIVE_BRAIN_FAMILIES as unknown as ContentStudioVisualFamily[],
    supportedRatios: ["1:1", "4:5", "9:16"],
  },

  // 4. Portrait Crops
  {
    id: "crop_color_rich",
    category: "portrait_crop",
    label: "Natural Color Grade",
    description: "Rich tonal balance preserving authentic skin tones and studio lighting.",
    supportedFamilies: ["editorial_luxury", "cinematic_portrait", "african_music_culture", "minimalist_music"],
    supportedRatios: ["1:1", "4:5", "9:16"],
  },
  {
    id: "crop_monochrome_contrast",
    category: "portrait_crop",
    label: "Silver Gelatin Monochrome",
    description: "Crisp high-contrast grayscale portrait treatment for editorial depth.",
    supportedFamilies: ["brutalist_typography", "creative_collage", "contemporary_experimental"],
    supportedRatios: ["1:1", "4:5", "9:16"],
  },
  {
    id: "crop_duotone_tint",
    category: "portrait_crop",
    label: "Warm Atmospheric Tone",
    description: "Subtle warm saturation lift tuned to blend naturally with canvas palette.",
    supportedFamilies: ["african_music_culture", "cinematic_portrait", "creative_collage"],
    supportedRatios: ["1:1", "4:5", "9:16"],
  },

  // 5. Background Treatments
  {
    id: "bg_solid_matte",
    category: "background_treatment",
    label: "Archival Matte Canvas",
    description: "Clean single-tone matte paper or deep obsidian ground.",
    supportedFamilies: ["editorial_luxury", "minimalist_music", "typography_led_promo"],
    supportedRatios: ["1:1", "4:5", "9:16"],
  },
  {
    id: "bg_radial_spotlight",
    category: "background_treatment",
    label: "Radial Spotlight Glow",
    description: "Atmospheric gradient halo lifting depth behind the focal subject.",
    supportedFamilies: ["cinematic_portrait", "contemporary_experimental"],
    supportedRatios: ["1:1", "4:5", "9:16"],
  },
  {
    id: "bg_diagonal_split",
    category: "background_treatment",
    label: "Diagonal Color Split",
    description: "Crisp angular geometric divide balancing primary and deep canvas ink.",
    supportedFamilies: ["brutalist_typography", "contemporary_experimental", "typography_led_promo"],
    supportedRatios: ["1:1", "4:5", "9:16"],
  },
  {
    id: "bg_banded_heritage",
    category: "background_treatment",
    label: "Horizon Banded Ground",
    description: "Top and bottom chromatic horizon bars anchoring center stage.",
    supportedFamilies: ["african_music_culture", "editorial_luxury"],
    supportedRatios: ["1:1", "4:5", "9:16"],
  },

  // 6. Geometric Shapes
  {
    id: "geo_concentric_rings",
    category: "geometric_shape",
    label: "Concentric Orbit Rings",
    description: "Fine hairline orbital circles creating acoustic focus.",
    supportedFamilies: ["cinematic_portrait", "minimalist_music", "contemporary_experimental"],
    supportedRatios: ["1:1", "4:5", "9:16"],
  },
  {
    id: "geo_woven_diamonds",
    category: "geometric_shape",
    label: "Woven Diamond Lattice",
    description: "Rhythmic diamond line band evoking handwoven cadence.",
    supportedFamilies: ["african_music_culture", "editorial_luxury"],
    supportedRatios: ["1:1", "4:5", "9:16"],
  },
  {
    id: "geo_bauhaus_blocks",
    category: "geometric_shape",
    label: "Modular Offset Blocks",
    description: "Architectural rectangles and quarter-circle arcs anchoring grid tension.",
    supportedFamilies: ["contemporary_experimental", "brutalist_typography", "typography_led_promo"],
    supportedRatios: ["1:1", "4:5", "9:16"],
  },
  {
    id: "geo_minimal_rules",
    category: "geometric_shape",
    label: "Hairline Dividers Only",
    description: "Ultra-restrained horizontal/vertical rules without heavy geometric shapes.",
    supportedFamilies: ["editorial_luxury", "typography_led_promo"],
    supportedRatios: ["1:1", "4:5", "9:16"],
  },

  // 7. Graphic Textures
  {
    id: "tex_film_grain",
    category: "graphic_texture",
    label: "35mm Subtle Film Grain",
    description: "Tactile analog grain micro-texture across final composite.",
    supportedFamilies: ALL_CREATIVE_BRAIN_FAMILIES as unknown as ContentStudioVisualFamily[],
    supportedRatios: ["1:1", "4:5", "9:16"],
  },
  {
    id: "tex_halftone_dots",
    category: "graphic_texture",
    label: "Press Halftone Dot Matrix",
    description: "Subtle graphic dot corner field adding print depth.",
    supportedFamilies: ["brutalist_typography", "contemporary_experimental", "creative_collage"],
    supportedRatios: ["1:1", "4:5", "9:16"],
  },
  {
    id: "tex_blueprint_grid",
    category: "graphic_texture",
    label: "Fine Studio Grid Mesh",
    description: "Architectural subtle hairline coordinate lines behind content.",
    supportedFamilies: ["typography_led_promo", "minimalist_music", "contemporary_experimental"],
    supportedRatios: ["1:1", "4:5", "9:16"],
  },

  // 8. Frames & Borders
  {
    id: "frame_hairline_inset",
    category: "frame_border",
    label: "Inset Hairline Border",
    description: "Galleries-style clean outer hairline frame with top bar accent.",
    supportedFamilies: ["editorial_luxury", "typography_led_promo"],
    supportedRatios: ["1:1", "4:5", "9:16"],
  },
  {
    id: "frame_dashed_archive",
    category: "frame_border",
    label: "Dashed Proof Margin",
    description: "Perforated contact-sheet border signaling studio work-in-progress craft.",
    supportedFamilies: ["creative_collage", "contemporary_experimental"],
    supportedRatios: ["1:1", "4:5", "9:16"],
  },
  {
    id: "frame_bold_margin",
    category: "frame_border",
    label: "High-Contrast Spine Bar",
    description: "Bold vertical spine stripe and sharp outer subject border.",
    supportedFamilies: ["brutalist_typography", "african_music_culture"],
    supportedRatios: ["1:1", "4:5", "9:16"],
  },
  {
    id: "frame_soft_card",
    category: "frame_border",
    label: "Rounded Sleeve Card",
    description: "Clean rounded container card isolating content safely from edge bleed.",
    supportedFamilies: ["minimalist_music", "cinematic_portrait"],
    supportedRatios: ["1:1", "4:5", "9:16"],
  },

  // 9. Editorial Grids
  {
    id: "grid_12col_broadsheet",
    category: "editorial_grid",
    label: "12-Column Broadsheet",
    description: "Disciplined left/right editorial rhythm with crisp header bar.",
    supportedFamilies: ["editorial_luxury", "typography_led_promo"],
    supportedRatios: ["1:1", "4:5", "9:16"],
  },
  {
    id: "grid_modular_swiss",
    category: "editorial_grid",
    label: "Swiss Modular Grid",
    description: "Asymmetric stepped cells balancing large display headline and visual anchor.",
    supportedFamilies: ["contemporary_experimental", "brutalist_typography"],
    supportedRatios: ["1:1", "4:5", "9:16"],
  },
  {
    id: "grid_centered_liner",
    category: "editorial_grid",
    label: "Single-Axis Centered",
    description: "Symmetrical vertical flow built around central focal element.",
    supportedFamilies: ["minimalist_music", "cinematic_portrait", "african_music_culture"],
    supportedRatios: ["1:1", "4:5", "9:16"],
  },

  // 10. Collage Elements
  {
    id: "col_taped_matte",
    category: "collage_element",
    label: "Taped Matte Card + Film Strip",
    description: "Offset paper frame held with contrasting masking-tape strip and film perforations.",
    supportedFamilies: ["creative_collage"],
    supportedRatios: ["1:1", "4:5", "9:16"],
  },
  {
    id: "col_layered_paper",
    category: "collage_element",
    label: "Offset Shadow Sheet",
    description: "Crisp layered paper shadow card giving tactile depth without clutter.",
    supportedFamilies: ["editorial_luxury", "contemporary_experimental", "creative_collage"],
    supportedRatios: ["1:1", "4:5", "9:16"],
  },
  {
    id: "col_none",
    category: "collage_element",
    label: "Clean Flat Plane",
    description: "Zero collage layering for minimalist or formal visual statements.",
    supportedFamilies: ALL_CREATIVE_BRAIN_FAMILIES as unknown as ContentStudioVisualFamily[],
    supportedRatios: ["1:1", "4:5", "9:16"],
  },

  // 11. Sticker-Style Elements / Badges
  {
    id: "badge_edition_stamp",
    category: "sticker_badge",
    label: "Studio Edition Stamp",
    description: "Minimal outlined pillar/edition stamp positioned cleanly in corner header.",
    supportedFamilies: ALL_CREATIVE_BRAIN_FAMILIES as unknown as ContentStudioVisualFamily[],
    supportedRatios: ["1:1", "4:5", "9:16"],
  },
  {
    id: "badge_circular_seal",
    category: "sticker_badge",
    label: "Circular Press Seal",
    description: "Subtle rotating-style ring seal bearing artist genre/session mark.",
    supportedFamilies: ["contemporary_experimental", "creative_collage", "african_music_culture"],
    supportedRatios: ["1:1", "4:5", "9:16"],
  },
  {
    id: "badge_none",
    category: "sticker_badge",
    label: "No Sticker Badge",
    description: "Pure typographic hierarchy without stamp badges.",
    supportedFamilies: ["editorial_luxury", "cinematic_portrait", "minimalist_music"],
    supportedRatios: ["1:1", "4:5", "9:16"],
  },

  // 12. Music-Inspired Elements
  {
    id: "music_waveform_cadence",
    category: "music_element",
    label: "Audio Waveform Cadence",
    description: "Progress-colored vertical acoustic waveform bars.",
    supportedFamilies: ["minimalist_music", "typography_led_promo", "contemporary_experimental"],
    supportedRatios: ["1:1", "4:5", "9:16"],
  },
  {
    id: "music_vinyl_grooves",
    category: "music_element",
    label: "Vinyl Groove Spindle",
    description: "Minimal concentric vinyl record grooves and spindle ring motif.",
    supportedFamilies: ["minimalist_music", "cinematic_portrait", "african_music_culture"],
    supportedRatios: ["1:1", "4:5", "9:16"],
  },
  {
    id: "music_daw_timecode",
    category: "music_element",
    label: "DAW Timecode Ruler & Faders",
    description: "Subtle bar-beat ruler ticks and studio channel fader indicator.",
    supportedFamilies: ["contemporary_experimental", "creative_collage", "brutalist_typography"],
    supportedRatios: ["1:1", "4:5", "9:16"],
  },
  {
    id: "music_none",
    category: "music_element",
    label: "Subtle Acoustic Hairline",
    description: "Pure typographic pacing with minimal hairline separator.",
    supportedFamilies: ["editorial_luxury", "typography_led_promo"],
    supportedRatios: ["1:1", "4:5", "9:16"],
  },

  // 13. Decorative Details
  {
    id: "deco_crop_crosshairs",
    category: "decorative_detail",
    label: "Registration Crosshairs",
    description: "Fine corner registration marks grounding the composition.",
    supportedFamilies: ["contemporary_experimental", "creative_collage", "brutalist_typography"],
    supportedRatios: ["1:1", "4:5", "9:16"],
  },
  {
    id: "deco_section_numeral",
    category: "decorative_detail",
    label: "Editorial Section Numeral",
    description: "Large translucent chapter numeral (‘01’) anchoring negative space.",
    supportedFamilies: ["editorial_luxury", "typography_led_promo"],
    supportedRatios: ["1:1", "4:5", "9:16"],
  },
  {
    id: "deco_clean",
    category: "decorative_detail",
    label: "Zero Extra Ornament",
    description: "Pure negative space without decorative corner marks.",
    supportedFamilies: ALL_CREATIVE_BRAIN_FAMILIES as unknown as ContentStudioVisualFamily[],
    supportedRatios: ["1:1", "4:5", "9:16"],
  },

  // 14. Artist-Specific Accents
  {
    id: "accent_monogram_rule",
    category: "artist_accent",
    label: "Artist Nameplate + Genre Rule",
    description: "Dedicated top nameplate pairing artist name and primary genre cleanly.",
    supportedFamilies: ALL_CREATIVE_BRAIN_FAMILIES as unknown as ContentStudioVisualFamily[],
    supportedRatios: ["1:1", "4:5", "9:16"],
  },
  {
    id: "accent_initial_seal",
    category: "artist_accent",
    label: "Artist Initial Monogram",
    description: "Custom circular monogram built from the artist's initials.",
    supportedFamilies: ["editorial_luxury", "african_music_culture", "minimalist_music", "contemporary_experimental"],
    supportedRatios: ["1:1", "4:5", "9:16"],
  },

  // 15. Call-to-Action Blocks
  {
    id: "cta_inline_rule",
    category: "cta_block",
    label: "Editorial Footer Line",
    description: "Restrained uppercase action line set above bottom margin rule.",
    supportedFamilies: ["editorial_luxury", "cinematic_portrait", "creative_collage"],
    supportedRatios: ["1:1", "4:5", "9:16"],
  },
  {
    id: "cta_solid_plaque",
    category: "cta_block",
    label: "High-Contrast Action Plaque",
    description: "Crisp rectangular action button block for immediate feed visibility.",
    supportedFamilies: ["brutalist_typography", "african_music_culture", "typography_led_promo", "contemporary_experimental"],
    supportedRatios: ["1:1", "4:5", "9:16"],
  },
  {
    id: "cta_centered_caption",
    category: "cta_block",
    label: "Centered Listening Prompt",
    description: "Balanced bottom prompt centered directly under waveform/subline.",
    supportedFamilies: ["minimalist_music", "cinematic_portrait"],
    supportedRatios: ["1:1", "4:5", "9:16"],
  },

  // 16. Platform-Specific Structures
  {
    id: "plat_feed_square",
    category: "platform_structure",
    label: "1:1 Feed Square Safe Zone",
    description: "Balanced 72px margins for Instagram/Facebook/YouTube Community cards.",
    supportedFamilies: ALL_CREATIVE_BRAIN_FAMILIES as unknown as ContentStudioVisualFamily[],
    supportedRatios: ["1:1"],
  },
  {
    id: "plat_feed_portrait_4_5",
    category: "platform_structure",
    label: "4:5 Vertical Feed Safe Zone",
    description: "72px side/vertical margins maximizing mobile feed canvas height.",
    supportedFamilies: ALL_CREATIVE_BRAIN_FAMILIES as unknown as ContentStudioVisualFamily[],
    supportedRatios: ["4:5"],
  },
  {
    id: "plat_story_vertical_9_16",
    category: "platform_structure",
    label: "9:16 Story & Status Safe Zone",
    description: "Protected 180px top and 190px bottom buffers avoiding social UI chrome overlap.",
    supportedFamilies: ALL_CREATIVE_BRAIN_FAMILIES as unknown as ContentStudioVisualFamily[],
    supportedRatios: ["9:16"],
  },
] as const;

export function getElementCatalogGrouped(): Record<CreativeBrainElementCategory, CreativeBrainElementPreset[]> {
  const grouped = {} as Record<CreativeBrainElementCategory, CreativeBrainElementPreset[]>;
  for (const cat of ALL_ELEMENT_CATEGORIES) {
    grouped[cat] = CREATIVE_BRAIN_ELEMENT_CATALOG.filter((e) => e.category === cat);
  }
  return grouped;
}

export function getDefaultPlatformStructureForRatio(ratio: ArtistContentStudioAspectRatio): string {
  if (ratio === "9:16") return "plat_story_vertical_9_16";
  if (ratio === "1:1") return "plat_feed_square";
  return "plat_feed_portrait_4_5";
}

export function getAspectDimensions(ratio: ArtistContentStudioAspectRatio): {
  width: number;
  height: number;
  padX: number;
  topSafe: number;
  bottomSafe: number;
} {
  if (ratio === "1:1") {
    return { width: 1080, height: 1080, padX: 72, topSafe: 72, bottomSafe: 72 };
  }
  if (ratio === "9:16") {
    return { width: 1080, height: 1920, padX: 72, topSafe: 185, bottomSafe: 195 };
  }
  return { width: 1080, height: 1350, padX: 72, topSafe: 72, bottomSafe: 72 };
}

const VALID_LAYOUT_IDS = new Set<CreativeBrainLayoutStructureId>(ALL_LAYOUT_STRUCTURES.map((l) => l.id));
const VALID_ELEMENT_IDS_BY_CATEGORY = new Map<CreativeBrainElementCategory, Set<string>>();
for (const cat of ALL_ELEMENT_CATEGORIES) {
  VALID_ELEMENT_IDS_BY_CATEGORY.set(
    cat,
    new Set(CREATIVE_BRAIN_ELEMENT_CATALOG.filter((e) => e.category === cat).map((e) => e.id))
  );
}

const VALID_PALETTE_BALANCES = new Set<CreativeBrainPaletteBalance>([
  "dark_dominant",
  "light_editorial",
  "accent_split",
  "warm_earth",
]);

export function sanitizeElementOverrides(
  overrides: Partial<CreativeBrainElementSelection> | undefined,
  base: CreativeBrainElementSelection
): CreativeBrainElementSelection {
  if (!overrides || typeof overrides !== "object") return base;
  const pick = (cat: CreativeBrainElementCategory, candidate: unknown, fallback: string): string => {
    const val = String(candidate || "").trim();
    return VALID_ELEMENT_IDS_BY_CATEGORY.get(cat)?.has(val) ? val : fallback;
  };
  return {
    layoutStructureId: VALID_LAYOUT_IDS.has(overrides.layoutStructureId as CreativeBrainLayoutStructureId)
      ? (overrides.layoutStructureId as CreativeBrainLayoutStructureId)
      : base.layoutStructureId,
    typographySystemId: pick("typography_system", overrides.typographySystemId, base.typographySystemId),
    headlineTreatmentId: pick("headline_treatment", overrides.headlineTreatmentId, base.headlineTreatmentId),
    imageCompositionId: pick("image_composition", overrides.imageCompositionId, base.imageCompositionId),
    portraitCropId: pick("portrait_crop", overrides.portraitCropId, base.portraitCropId),
    backgroundTreatmentId: pick("background_treatment", overrides.backgroundTreatmentId, base.backgroundTreatmentId),
    geometricShapeId: pick("geometric_shape", overrides.geometricShapeId, base.geometricShapeId),
    graphicTextureId: pick("graphic_texture", overrides.graphicTextureId, base.graphicTextureId),
    frameBorderId: pick("frame_border", overrides.frameBorderId, base.frameBorderId),
    editorialGridId: pick("editorial_grid", overrides.editorialGridId, base.editorialGridId),
    collageElementId: pick("collage_element", overrides.collageElementId, base.collageElementId),
    stickerBadgeId: pick("sticker_badge", overrides.stickerBadgeId, base.stickerBadgeId),
    musicElementId: pick("music_element", overrides.musicElementId, base.musicElementId),
    decorativeDetailId: pick("decorative_detail", overrides.decorativeDetailId, base.decorativeDetailId),
    artistAccentId: pick("artist_accent", overrides.artistAccentId, base.artistAccentId),
    ctaBlockId: pick("cta_block", overrides.ctaBlockId, base.ctaBlockId),
    platformStructureId: pick("platform_structure", overrides.platformStructureId, base.platformStructureId),
    paletteBalance: VALID_PALETTE_BALANCES.has(overrides.paletteBalance as CreativeBrainPaletteBalance)
      ? (overrides.paletteBalance as CreativeBrainPaletteBalance)
      : base.paletteBalance,
  };
}
