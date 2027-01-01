/**
 * KeedoHub Canonical Artwork Registry
 * -----------------------------------
 * Single Source of Truth shared by server and client for the unified Cover Art Brain.
 *
 * Design rules:
 * - ONE illustrated-first style registry organized into 5 canonical visual families.
 * - Preserves all historical IDs via explicit alias mappings (never breaks DB records or R2 keys).
 * - Photo-composite presets remain defined in historical metadata but are archived/hidden from
 *   the illustrated-first artist experience by default.
 * - Strictly separates reference asset categories so references, style examples, generated concepts,
 *   approved identity artworks, and final production masters are never conflated.
 */

export type CanonicalVisualFamilyId =
  | "character-illustration"
  | "graphic-novel"
  | "pen-and-ink"
  | "surreal-illustration"
  | "street-illustration";

export type ArtworkReferenceCategory =
  | "reference_image"
  | "approved_identity_artwork"
  | "style_example"
  | "generated_concept"
  | "final_production_artwork";

export type CanonicalStyleStatus = "active" | "archived_photo_composite";

export interface CanonicalVisualFamily {
  id: CanonicalVisualFamilyId;
  name: string;
  shortLabel: string;
  description: string;
  signatureTechnique: string;
  primaryMedia: string;
  recommendedFor: string[];
  sortOrder: number;
}

export const CANONICAL_VISUAL_FAMILIES: CanonicalVisualFamily[] = [
  {
    id: "character-illustration",
    name: "Character Illustration",
    shortLabel: "Character",
    description:
      "Expressive protagonist-led music artwork anchored in unmistakable facial attitude, posture, wardrobe detail, and artist persona storytelling.",
    signatureTechnique: "Weighted ink contours, sculpted cel shading, character caricature & persona poses",
    primaryMedia: "Digital ink, cel shading, studio character board",
    recommendedFor: ["Artist Visual Identity", "Lead Singles", "Persona EPs", "Duo Releases"],
    sortOrder: 1,
  },
  {
    id: "graphic-novel",
    name: "Graphic Novel",
    shortLabel: "Graphic Novel",
    description:
      "Sequential-art storytelling built with dramatic chiaroscuro, architectural perspective, ensemble staging, and cinematic comic-book framing.",
    signatureTechnique: "Chiaroscuro brush ink, ligne-claire framing, widescreen panel tension",
    primaryMedia: "Bristol board ink, matte editorial comic print",
    recommendedFor: ["Concept Albums", "Narrative Singles", "Deluxe Editions", "Visual Storytelling"],
    sortOrder: 2,
  },
  {
    id: "pen-and-ink",
    name: "Pen & Ink",
    shortLabel: "Pen & Ink",
    description:
      "Authentic hand-drawn dip-pen, crowquill, stipple, charcoal, and sumi-ink illustration honoring visible paper tooth and human penmanship.",
    signatureTechnique: "Dip-pen crosshatching, stippling, wet sumi-ink blooms, vine charcoal on rag paper",
    primaryMedia: "Cold-press rag paper, India ink, charcoal & graphite",
    recommendedFor: ["Lyrical Projects", "Soul & Ballad EPs", "Acoustic Releases", "Vinyl Collector Sleeves"],
    sortOrder: 3,
  },
  {
    id: "surreal-illustration",
    name: "Surreal Illustration",
    shortLabel: "Surreal",
    description:
      "Dreamlike, symbolic, and mythic visual worlds blending impossible architecture, Afrofuturist geometry, and poetic painterly washes.",
    signatureTechnique: "Flowing linework, gouache/risograph washes, symbolic worldbuilding & layered motifs",
    primaryMedia: "Gouache, watercolor wash, risograph print separation",
    recommendedFor: ["Experimental Releases", "Afrofuturism", "Alternative R&B", "Atmospheric Albums"],
    sortOrder: 4,
  },
  {
    id: "street-illustration",
    name: "Street Illustration",
    shortLabel: "Street",
    description:
      "Raw urban storytelling rooted in underground mixtape craft, wheatpaste textures, alley murals, low-angle energy, and authentic street culture.",
    signatureTechnique: "Paint-marker contours, fisheye foreshortening, halftone grit, aerosol & stencil layers",
    primaryMedia: "Screenprint poster ink, spray grain, newsprint & concrete texture",
    recommendedFor: ["Street Singles", "Mixtapes", "Hip-Hop & Drill Drops", "Tour & Promo Key Art"],
    sortOrder: 5,
  },
];

export const VISUAL_FAMILY_MAP: Record<CanonicalVisualFamilyId, CanonicalVisualFamily> =
  CANONICAL_VISUAL_FAMILIES.reduce((acc, f) => {
    acc[f.id] = f;
    return acc;
  }, {} as Record<CanonicalVisualFamilyId, CanonicalVisualFamily>);

export interface CanonicalStyleMappingEntry {
  id: string;
  canonicalDirectionId: string;
  visualFamily: CanonicalVisualFamilyId;
  surface: "identity" | "release" | "preset";
  status: CanonicalStyleStatus;
  artistFacing: boolean;
  /** True when the entry is a distinct canonical direction; false when it is a preset/alias mapped onto one. */
  isPrimaryDirection: boolean;
  /** Historical/overlapping IDs consolidated into this canonical direction. */
  consolidatesIds?: string[];
  consolidationReason?: string;
}

/**
 * Authoritative mapping from every illustrated identity direction (15),
 * every release cover direction (8), and every cover-art engine preset (36: 26 illustrated + 10 photo-composite)
 * into ONE canonical illustrated-first registry.
 */
export const CANONICAL_STYLE_MAPPINGS: CanonicalStyleMappingEntry[] = [
  // --- 15 Canonical Illustrated Identity Directions (Primary) ---
  {
    id: "narrative-hip-hop-comic",
    canonicalDirectionId: "narrative-hip-hop-comic",
    visualFamily: "graphic-novel",
    surface: "identity",
    status: "active",
    artistFacing: true,
    isPrimaryDirection: true,
    consolidatesIds: ["cartoon-lounge-sofa", "cartoon-booth-duo"],
    consolidationReason:
      "Narrative storytelling comic direction absorbs studio-lounge and booth-duo narrative preset variations as execution recipes rather than competing engines.",
  },
  {
    id: "hand-inked-comic-style",
    canonicalDirectionId: "hand-inked-comic-style",
    visualFamily: "pen-and-ink",
    surface: "identity",
    status: "active",
    artistFacing: true,
    isPrimaryDirection: true,
    consolidatesIds: ["cartoon-cosmic-grillz", "cartoon-pop-comic"],
    consolidationReason:
      "Unifies weighted hand-inked comic linework with dip-pen stipple caricature and Ben-Day ink preset variations.",
  },
  {
    id: "underground-hip-hop-art",
    canonicalDirectionId: "underground-hip-hop-art",
    visualFamily: "street-illustration",
    surface: "identity",
    status: "active",
    artistFacing: true,
    isPrimaryDirection: true,
    consolidatesIds: ["cartoon-block-sunset", "cartoon-fisheye-alley", "cartoon-bag-chase", "cartoon-vinyl-toy"],
    consolidationReason:
      "Consolidates urban curb, fisheye alley, and action-hustle street comic presets under one canonical street hip-hop direction.",
  },
  {
    id: "indie-graphic-novel-line-art",
    canonicalDirectionId: "indie-graphic-novel-line-art",
    visualFamily: "graphic-novel",
    surface: "identity",
    status: "active",
    artistFacing: true,
    isPrimaryDirection: true,
    consolidatesIds: ["cartoon-lofi-cel", "cartoon-90s-anime"],
    consolidationReason:
      "Ligne-claire and clean animation pen-and-ink presets share flat editorial print fills and candid human framing.",
  },
  {
    id: "editorial-panorama-line-art",
    canonicalDirectionId: "editorial-panorama-line-art",
    visualFamily: "pen-and-ink",
    surface: "identity",
    status: "active",
    artistFacing: true,
    isPrimaryDirection: true,
    consolidatesIds: ["cartoon-claymation"],
    consolidationReason:
      "Preserves intricate fountain-pen & transparent watercolor wash storytelling distinct from heavy comic brush ink.",
  },
  {
    id: "surreal-comic-universe",
    canonicalDirectionId: "surreal-comic-universe",
    visualFamily: "surreal-illustration",
    surface: "identity",
    status: "active",
    artistFacing: true,
    isPrimaryDirection: true,
    consolidatesIds: ["cartoon-biohazard-slime"],
    consolidationReason:
      "Impossible architecture and stylized surreal comic energy distinct from organic botanical fantasy or serene gouache worlds.",
  },
  {
    id: "illustrated-rap-character",
    canonicalDirectionId: "illustrated-rap-character",
    visualFamily: "character-illustration",
    surface: "identity",
    status: "active",
    artistFacing: true,
    isPrimaryDirection: true,
    consolidatesIds: ["cartoon-trio-haze", "cartoon-jet-supercar", "cartoon-emblem-smoke", "cartoon-lyric-pain"],
    consolidationReason:
      "Charismatic protagonist & duo caricature presets are unified under one character-led direction while keeping pose/setting presets selectable.",
  },
  {
    id: "graphic-novel-cinematic",
    canonicalDirectionId: "graphic-novel-cinematic",
    visualFamily: "graphic-novel",
    surface: "identity",
    status: "active",
    artistFacing: true,
    isPrimaryDirection: true,
  },
  {
    id: "psychedelic-fantasy",
    canonicalDirectionId: "psychedelic-fantasy",
    visualFamily: "surreal-illustration",
    surface: "identity",
    status: "active",
    artistFacing: true,
    isPrimaryDirection: true,
    consolidatesIds: ["cartoon-psychedelic"],
    consolidationReason:
      "Preserved separately from Surreal Comic Universe due to Art-Nouveau botanical flow vs angular comic architecture.",
  },
  {
    id: "neo-graffiti-illustration",
    canonicalDirectionId: "neo-graffiti-illustration",
    visualFamily: "street-illustration",
    surface: "identity",
    status: "active",
    artistFacing: true,
    isPrimaryDirection: true,
  },
  {
    id: "cartoon-pop-surrealism",
    canonicalDirectionId: "cartoon-pop-surrealism",
    visualFamily: "character-illustration",
    surface: "identity",
    status: "active",
    artistFacing: true,
    isPrimaryDirection: true,
    consolidatesIds: ["cartoon-rubber-hose", "cartoon-chibi-sticker"],
    consolidationReason:
      "Exaggerated rubber-hose, chibi, and pop-art silhouette humor share bold flat-color comic contours.",
  },
  {
    id: "dark-illustrated-mythology",
    canonicalDirectionId: "dark-illustrated-mythology",
    visualFamily: "surreal-illustration",
    surface: "identity",
    status: "active",
    artistFacing: true,
    isPrimaryDirection: true,
    consolidatesIds: ["cartoon-charcoal-wings", "cartoon-dark-myth"],
    consolidationReason:
      "Ancestral engraving symbolism and monumental nocturnal mythos are distinct from lighter surreal or comic styles.",
  },
  {
    id: "experimental-afrofuturist",
    canonicalDirectionId: "experimental-afrofuturist",
    visualFamily: "surreal-illustration",
    surface: "identity",
    status: "active",
    artistFacing: true,
    isPrimaryDirection: true,
  },
  {
    id: "hand-inked-underground",
    canonicalDirectionId: "hand-inked-underground",
    visualFamily: "pen-and-ink",
    surface: "identity",
    status: "active",
    artistFacing: true,
    isPrimaryDirection: true,
    consolidatesIds: [
      "cartoon-grime-drip",
      "cartoon-zine-doodle",
      "cartoon-charcoal-throne",
      "cartoon-ink-halo-bust",
      "cartoon-ink-grand-piano",
      "cartoon-charcoal-mirror",
    ],
    consolidationReason:
      "Preserved separately from Hand-Inked Comic Style because raw zine nib hatching, vine charcoal, and wet sumi-ink washes serve intimate/fine-art aesthetics rather than superhero/action comic linework.",
  },
  {
    id: "dreamlike-illustrated-worlds",
    canonicalDirectionId: "dreamlike-illustrated-worlds",
    visualFamily: "surreal-illustration",
    surface: "identity",
    status: "active",
    artistFacing: true,
    isPrimaryDirection: true,
  },

  // --- 8 Release Cover Directions (Preserved for release compatibility & categorized honestly) ---
  {
    id: "inherit-artist-visual-identity",
    canonicalDirectionId: "inherit-artist-visual-identity",
    visualFamily: "character-illustration",
    surface: "release",
    status: "active",
    artistFacing: true,
    isPrimaryDirection: true,
    consolidationReason: "Dynamic link to the artist's approved Creative Identity inside the same central Brain.",
  },
  {
    id: "tactile-mixtape-collage",
    canonicalDirectionId: "tactile-mixtape-collage",
    visualFamily: "street-illustration",
    surface: "release",
    status: "active",
    artistFacing: true,
    isPrimaryDirection: true,
  },
  {
    id: "minimalist-sleeve-typo",
    canonicalDirectionId: "minimalist-sleeve-typo",
    visualFamily: "graphic-novel",
    surface: "release",
    status: "active",
    artistFacing: true,
    isPrimaryDirection: true,
  },
  {
    id: "sculptural-object-still-life",
    canonicalDirectionId: "sculptural-object-still-life",
    visualFamily: "surreal-illustration",
    surface: "release",
    status: "active",
    artistFacing: true,
    isPrimaryDirection: true,
  },
  {
    id: "monochrome-noir-cover",
    canonicalDirectionId: "monochrome-noir-cover",
    visualFamily: "pen-and-ink",
    surface: "release",
    status: "active",
    artistFacing: true,
    isPrimaryDirection: true,
  },
  {
    id: "editorial-portrait-cover",
    canonicalDirectionId: "editorial-portrait-cover",
    visualFamily: "character-illustration",
    surface: "release",
    status: "archived_photo_composite",
    artistFacing: false,
    isPrimaryDirection: true,
    consolidationReason: "Photo-oriented release direction archived from default illustrated-first picker; preserved for existing releases.",
  },
  {
    id: "analog-35mm-film",
    canonicalDirectionId: "analog-35mm-film",
    visualFamily: "graphic-novel",
    surface: "release",
    status: "archived_photo_composite",
    artistFacing: false,
    isPrimaryDirection: true,
    consolidationReason: "Photographic 35mm direction archived from default illustrated-first picker; preserved for existing releases.",
  },
  {
    id: "chrome-modern-pop",
    canonicalDirectionId: "chrome-modern-pop",
    visualFamily: "surreal-illustration",
    surface: "release",
    status: "archived_photo_composite",
    artistFacing: false,
    isPrimaryDirection: true,
    consolidationReason: "Glossy photographic/refraction preset archived from default illustrated-first picker; preserved for existing releases.",
  },

  // --- 10 Photo-Composite Studio Presets (Archived from illustrated-first experience, NEVER deleted) ---
  ...[
    "golden-aura-portrait",
    "crimson-motion-editorial",
    "paper-grain-grayscale",
    "sunset-horizon-hero",
    "studio-flatlay-accents",
    "architectural-pop-stacked",
    "double-exposure-poster",
    "cloud-botanical-composite",
    "gospel-cinematic-story",
    "magenta-halo-script",
  ].map((presetId): CanonicalStyleMappingEntry => ({
    id: presetId,
    canonicalDirectionId: "editorial-portrait-cover",
    visualFamily: "character-illustration",
    surface: "preset",
    status: "archived_photo_composite",
    artistFacing: false,
    isPrimaryDirection: false,
    consolidationReason:
      "Photo-composite preset archived from default illustrated-first workflow; retained for historical records and optional admin reference.",
  })),
];

/**
 * Direct legacy / preset ID -> canonical direction ID lookup map.
 */
export const LEGACY_ARTWORK_STYLE_ALIASES: Record<string, string> = (() => {
  const aliases: Record<string, string> = {};
  for (const entry of CANONICAL_STYLE_MAPPINGS) {
    aliases[entry.id] = entry.canonicalDirectionId;
    if (Array.isArray(entry.consolidatesIds)) {
      for (const oldId of entry.consolidatesIds) {
        aliases[oldId] = entry.canonicalDirectionId;
      }
    }
  }
  // Additional creativeDirectionId shortcodes from coverArtEngineStyles.ts
  const shortcodeMap: Record<string, string> = {
    ink_linework: "cartoon-pop-surrealism",
    afro_zest_ink: "underground-hip-hop-art",
    midnight_sketch: "indie-graphic-novel-line-art",
    bold_print: "hand-inked-comic-style",
    street_ink: "hand-inked-underground",
    folk_story: "editorial-panorama-line-art",
    zine_pop: "cartoon-pop-surrealism",
    surreal_vinyl: "psychedelic-fantasy",
    zine_punk: "hand-inked-underground",
    lofi_dusk: "indie-graphic-novel-line-art",
    posse_ink: "illustrated-rap-character",
    trap_ink: "surreal-comic-universe",
    fisheye_ink: "underground-hip-hop-art",
    jet_comic: "illustrated-rap-character",
    comic_stipple: "hand-inked-comic-style",
    lounge_ink: "narrative-hip-hop-comic",
    block_sunset_ink: "underground-hip-hop-art",
    lyric_pain_ink: "illustrated-rap-character",
    bag_chase_ink: "underground-hip-hop-art",
    booth_duo_ink: "narrative-hip-hop-comic",
    emblem_smoke_ink: "illustrated-rap-character",
    charcoal_throne_ink: "hand-inked-underground",
    ink_halo_bust: "hand-inked-underground",
    charcoal_wings_ink: "dark-illustrated-mythology",
    ink_grand_piano: "hand-inked-underground",
    charcoal_mirror_ink: "hand-inked-underground",
    // Archived photo-composite shortcodes
    editorial_portrait: "editorial-portrait-cover",
    noir_silhouette: "monochrome-noir-cover",
    monochrome_cut: "monochrome-noir-cover",
    street_heat: "editorial-portrait-cover",
    floral_collage: "tactile-mixtape-collage",
    studio_minimal: "minimalist-sleeve-typo",
    double_exposure: "tactile-mixtape-collage",
    horizon_drift: "dreamlike-illustrated-worlds",
    sacred_horizon: "dreamlike-illustrated-worlds",
    velvet_halo: "chrome-modern-pop",
  };
  for (const [k, v] of Object.entries(shortcodeMap)) {
    aliases[k] = v;
  }
  return aliases;
})();

export function resolveCanonicalDirectionId(idOrAlias?: string | null): string {
  const clean = String(idOrAlias || "").trim();
  if (!clean) return "narrative-hip-hop-comic";
  return LEGACY_ARTWORK_STYLE_ALIASES[clean] || clean;
}

export function getVisualFamilyForDirection(idOrAlias?: string | null): CanonicalVisualFamily {
  const canonicalId = resolveCanonicalDirectionId(idOrAlias);
  const mapping = CANONICAL_STYLE_MAPPINGS.find(
    (m) => m.id === canonicalId || m.id === idOrAlias
  );
  if (mapping && VISUAL_FAMILY_MAP[mapping.visualFamily]) {
    return VISUAL_FAMILY_MAP[mapping.visualFamily];
  }
  return VISUAL_FAMILY_MAP["character-illustration"];
}

export function isPhotoCompositeArchivedId(idOrAlias?: string | null): boolean {
  const clean = String(idOrAlias || "").trim();
  if (!clean) return false;
  const mapping = CANONICAL_STYLE_MAPPINGS.find((m) => m.id === clean);
  return mapping?.status === "archived_photo_composite";
}

export const ARTWORK_REFERENCE_CATEGORIES: Array<{
  id: ArtworkReferenceCategory;
  label: string;
  description: string;
}> = [
  {
    id: "reference_image",
    label: "Reference Image",
    description: "Artist-supplied inspiration or visual cue (never copied directly).",
  },
  {
    id: "approved_identity_artwork",
    label: "Approved Identity Artwork",
    description: "Artist's signed-off visual identity anchor for cohesive releases.",
  },
  {
    id: "style_example",
    label: "Style Example",
    description: "Admin-curated technique benchmark belonging to one of the 5 visual families.",
  },
  {
    id: "generated_concept",
    label: "Generated Concept",
    description: "Unapproved AI draft awaiting QC review and explicit artist/admin approval.",
  },
  {
    id: "final_production_artwork",
    label: "Final Production Artwork",
    description: "Approved release master exported for DSP distribution or print.",
  },
];

export type QcCheckStatus = "pass" | "warning" | "fail" | "manual_review";

export interface ArtworkQcCheckItem {
  id:
    | "brief_alignment"
    | "visual_coherence"
    | "composition"
    | "readability"
    | "identity_consistency"
    | "artefacts"
    | "unwanted_text"
    | "dimensions"
    | "export_integrity";
  label: string;
  status: QcCheckStatus;
  note: string;
  automated: boolean;
}

export interface ArtworkQcReport {
  overallStatus: "needs_review" | "passed_technical" | "flagged";
  autoApproved: false;
  evaluatedAt: string;
  technicalSummary: string;
  checks: ArtworkQcCheckItem[];
}
