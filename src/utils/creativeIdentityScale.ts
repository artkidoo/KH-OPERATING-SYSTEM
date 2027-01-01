import {
  ACTIVE_RELEASE_COVER_DIRECTIONS_META,
  ARCHIVED_RELEASE_COVER_DIRECTIONS_META,
  ILLUSTRATED_IDENTITY_DIRECTIONS,
  type VisualIdentityDirectionCatalogItem,
} from "../components/workspace/artworkCatalog";
import { resolveCanonicalDirectionId } from "../data/canonicalArtworkRegistry";

export type UnifiedCreativeIdentityStyle = VisualIdentityDirectionCatalogItem & {
  sourceCategory: "artist_identity" | "cover_art";
  sourceLabel: string;
};

/**
 * All active canonical Creative Identity illustrated styles unified under one registry:
 * 15 Artist Visual Identity Styles + 5 Active Release Cover Art Directions = 20 active core archetypes.
 * Archived photo-oriented directions remain resolvable via ARCHIVED_CREATIVE_IDENTITY_STYLES.
 */
export const UNIFIED_CREATIVE_IDENTITY_STYLES: UnifiedCreativeIdentityStyle[] = [
  ...ILLUSTRATED_IDENTITY_DIRECTIONS.map((dir) => ({
    ...dir,
    sourceCategory: "artist_identity" as const,
    sourceLabel: "Artist Identity",
  })),
  ...ACTIVE_RELEASE_COVER_DIRECTIONS_META.map((dir) => ({
    ...dir,
    sourceCategory: "cover_art" as const,
    sourceLabel: "Cover Art Direction",
  })),
];

export const ARCHIVED_CREATIVE_IDENTITY_STYLES: UnifiedCreativeIdentityStyle[] =
  ARCHIVED_RELEASE_COVER_DIRECTIONS_META.map((dir) => ({
    ...dir,
    sourceCategory: "cover_art" as const,
    sourceLabel: "Archived Photo Direction",
  }));

export interface IdentityModifierOption {
  id: string;
  label: string;
  note: string;
  hexes?: [string, string, string, string];
}

export const PALETTE_MOOD_MODIFIERS: IdentityModifierOption[] = [
  { id: "obsidian-signal", label: "Obsidian & Signal Red", note: "High-contrast nocturnal dark base with electric crimson energy", hexes: ["#0B0B0E", "#FF1E1E", "#F5F0E6", "#3F3F46"] },
  { id: "sodium-lagos", label: "Sodium Amber Night", note: "Warm streetlamp tungsten balanced against deep indigo shadows", hexes: ["#0F172A", "#F59E0B", "#EA580C", "#E2E8F0"] },
  { id: "cobalt-eclipse", label: "Cobalt Nocturne", note: "Deep electric blue atmosphere lifted by pale silver rim light", hexes: ["#090D16", "#2563EB", "#38BDF8", "#CBD5E1"] },
  { id: "cotton-vermilion", label: "Cotton & Vermilion", note: "Archival bone paper ground punched with sharp printmaker red", hexes: ["#F5F0E6", "#18181B", "#E11D48", "#71717A"] },
  { id: "emerald-twilight", label: "Emerald Twilight", note: "Lush botanical shadow tones glowing with jade and warm gold", hexes: ["#0A1914", "#10B981", "#FBBF24", "#D1FAE5"] },
  { id: "bronze-monolith", label: "Burnished Bronze", note: "Regal earth-metal warmth grounded in charcoal and stone", hexes: ["#11100E", "#B45309", "#D97706", "#D6D3D1"] },
  { id: "violet-afterhours", label: "Ultraviolet Afterhours", note: "Moody plum shadows cut by electric magenta-rose key light", hexes: ["#140F2D", "#A855F7", "#FB7185", "#F8FAFC"] },
  { id: "terracotta-sun", label: "Terracotta Solar", note: "Sun-baked clay warmth paired with slate teal horizon contrast", hexes: ["#1C1917", "#EA580C", "#0D9488", "#FEF3C7"] },
  { id: "silver-gelatin", label: "Silver Gelatin Noir", note: "Pure darkroom monochrome anchored by crisp archival white", hexes: ["#09090B", "#27272A", "#A1A1AA", "#F4F4F5"] },
  { id: "acid-zine", label: "Acid Lime Zine", note: "Underground screenprint volt accent over dense ink black", hexes: ["#111113", "#84CC16", "#FACC15", "#FAFAFA"] },
  { id: "rose-chrome", label: "Rose Horizon & Chrome", note: "Contemporary dusk coral blended with clean frosted steel", hexes: ["#1E1B4B", "#FB7185", "#94A3B8", "#F8FAFC"] },
  { id: "ochre-mineral", label: "Ochre & Mineral Ink", note: "Gallery-grade muted sand, charcoal slate, and mustard focus", hexes: ["#1E293B", "#CA8A04", "#F5F0E6", "#64748B"] },
];

export const TYPOGRAPHY_GRAMMARS: IdentityModifierOption[] = [
  { id: "editorial-bold", label: "Editorial Bold Sans", note: "Tight neo-grotesk headlines with refined micro-metadata" },
  { id: "comic-display", label: "Hand-Set Comic Display", note: "Expressive high-impact lettering with inked weight variation" },
  { id: "classic-serif", label: "Archival Serif Monograph", note: "Poetic high-contrast serif mastheads evoking timeless vinyl sleeves" },
  { id: "mono-street", label: "Industrial Mono Stencil", note: "Utilitarian technical stamps, catalog indices, and street credibility" },
  { id: "swiss-grid", label: "Swiss Grid Minimal", note: "Restrained hairline rules, left-aligned precision, generous negative space" },
  { id: "brutalist-wide", label: "Wide Brutalist Grotesk", note: "Extended monumental wordmarks built for billboards and DSP thumbnails" },
  { id: "zine-cutout", label: "Mixed-Media Zine Cut", note: "Tactile torn-label caps paired with clean typewriter credits" },
  { id: "editorial-italic", label: "Kinetic Editorial Italic", note: "Forward-leaning lyricist voice balancing elegance and momentum" },
];

export const COMPOSITION_GRAMMARS: IdentityModifierOption[] = [
  { id: "hero-thirds", label: "Rule-of-Thirds Hero", note: "Subject offset for bold environmental storytelling and title pocket" },
  { id: "center-monolith", label: "Centered Monolith", note: "Iconic symmetrical anchor built for instant DSP thumbnail recognition" },
  { id: "low-angle", label: "Dynamic Low-Angle", note: "Heroic upward perspective amplifying scale, posture, and ambition" },
  { id: "wide-tableau", label: "Panoramic Tableau", note: "Rich multi-plane scene layered with supporting lore and background vignettes" },
  { id: "tight-crop", label: "Tight Editorial Crop", note: "Intimate close-range framing emphasizing expression and signature detail" },
  { id: "framed-archive", label: "Archival Sleeve Frame", note: "Inset artwork framed by hairline border, catalog code, and breathing room" },
];

export const TEXTURE_TREATMENTS: IdentityModifierOption[] = [
  { id: "bristol-tooth", label: "Cold-Press Bristol Tooth", note: "Authentic dip-pen paper fiber and organic matte ink bleed" },
  { id: "film-120", label: "Medium-Format 120 Grain", note: "Fine silver-halide warmth with natural tonal rolloff" },
  { id: "halftone-riso", label: "Halftone Risograph Offset", note: "Subtle dot-screen registration and analog print layering" },
  { id: "gouache-weave", label: "Matte Gouache Weave", note: "Velvety painterly brush texture over heavyweight cotton board" },
  { id: "newsprint-deckle", label: "Newsprint & Tape Grain", note: "Raw zine tactility with subtle fold creases and paper edge texture" },
  { id: "frosted-matte", label: "Clean Matte Acrylic", note: "Ultra-sharp contemporary finish with controlled light refraction" },
];

export const LIGHTING_GRADES: IdentityModifierOption[] = [
  { id: "chiaroscuro", label: "Chiaroscuro Key & Rim", note: "Deep directional shadow sculpting with sharp bright silhouette edges" },
  { id: "sodium-wash", label: "Golden Sodium Wash", note: "Warm ambient glow reminiscent of late-night city streets and studios" },
  { id: "wet-neon", label: "Rain-Wet Reflective Night", note: "Cool atmospheric mist energized by reflective practical highlights" },
  { id: "gallery-soft", label: "Soft Overcast Gallery", note: "Balanced diffuse illumination revealing pure linework and color harmony" },
  { id: "halo-backlit", label: "Backlit Halo Silhouette", note: "Dramatic rim flare separating the artist's icon form from the world" },
  { id: "silver-stark", label: "Stark High-Contrast Flash", note: "Editorial direct-flash punch with crisp modern attitude" },
];

export const MOTION_CHARACTERS: IdentityModifierOption[] = [
  { id: "parallax-drift", label: "Slow Parallax Drift", note: "Layered atmospheric depth gliding calmly behind the subject" },
  { id: "kinetic-cut", label: "Kinetic Hard-Cut", note: "Percussive beat-synced framing built for rap hooks and live reels" },
  { id: "analog-jitter", label: "12fps Analog Jitter", note: "Hand-drawn boil and subtle film-gate texture for zine authenticity" },
  { id: "liquid-ease", label: "Liquid Morph Ease", note: "Silk-smooth light and camera glides suited for R&B and Afropop" },
  { id: "editorial-hold", label: "Stoic Editorial Hold", note: "Minimal restrained stillness anchored by micro grain and breath" },
];

export const SIGNATURE_MOTIFS: IdentityModifierOption[] = [
  { id: "transit-lines", label: "City Transit & Power Lines", note: "Subtle urban geometry grounding the artist's origin story" },
  { id: "solar-emblem", label: "Solar / Celestial Halo", note: "Recurring astral geometry signifying ambition and reach" },
  { id: "sound-wave", label: "Analog Waveform Stamp", note: "Tactile frequency marks inspired by reel-to-reel studio meters" },
  { id: "botanical-flora", label: "Surreal Botanical Flourish", note: "Organic vines and petals framing quiet introspective eras" },
  { id: "crown-sigil", label: "Minimal Linework Crest", note: "Custom geometric monogram woven cleanly into sleeve corners" },
  { id: "tape-archive", label: "Catalog Tape & Index", note: "Physical dossier labels, edition stamps, and archival numbering" },
  { id: "architectural-arch", label: "Architectural Portal", note: "Doorways, windows, or bridges signaling transition between eras" },
  { id: "smoke-haze", label: "Atmospheric Ink Haze", note: "Drifting tonal clouds creating cinematic depth behind titles" },
  { id: "textile-weave", label: "Heritage Textile Pattern", note: "Woven geometric borders honoring cultural roots and craft" },
  { id: "vinyl-groove", label: "Concentric Sleeve Arcs", note: "Subtle curved line motifs nodding to pressed 12-inch records" },
  { id: "mirror-reflection", label: "Water & Glass Reflection", note: "Dual-identity mirroring across wet pavement or studio panes" },
  { id: "clean-void", label: "Pure Negative Space", note: "Zero ornament — maximal focus on the artist's core silhouette" },
];

export const IDENTITY_SCALE_DIMENSIONS = [
  { key: "archetypes", label: "Core Illustrated Archetypes", count: UNIFIED_CREATIVE_IDENTITY_STYLES.length },
  { key: "palettes", label: "Palette Mood Grades", count: PALETTE_MOOD_MODIFIERS.length },
  { key: "typography", label: "Typography Grammars", count: TYPOGRAPHY_GRAMMARS.length },
  { key: "composition", label: "Composition & Crops", count: COMPOSITION_GRAMMARS.length },
  { key: "texture", label: "Surface & Print Textures", count: TEXTURE_TREATMENTS.length },
  { key: "lighting", label: "Lighting & Atmosphere", count: LIGHTING_GRADES.length },
  { key: "motion", label: "Motion Characters", count: MOTION_CHARACTERS.length },
  { key: "motifs", label: "Signature Motifs", count: SIGNATURE_MOTIFS.length },
] as const;

export const TOTAL_UNIQUE_IDENTITY_COMBINATIONS = IDENTITY_SCALE_DIMENSIONS.reduce(
  (acc, d) => acc * d.count,
  1
);

/** Deterministic FNV-1a 32-bit hash for reproducible per-artist identity recipes. */
function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function pick<T>(list: readonly T[], seed: string, salt: string): T {
  const idx = hashString(`${seed}::${salt}`) % list.length;
  return list[idx];
}

export interface GeneratedIdentityRecipe {
  fingerprint: string;
  seed: string;
  archetype: UnifiedCreativeIdentityStyle;
  palette: IdentityModifierOption;
  typography: IdentityModifierOption;
  composition: IdentityModifierOption;
  texture: IdentityModifierOption;
  lighting: IdentityModifierOption;
  motion: IdentityModifierOption;
  motif: IdentityModifierOption;
  swatchHexes: [string, string, string, string];
  directionBrief: string;
}

/**
 * Generates a unique, deterministic Creative Identity recipe from any of the
 * active canonical archetypes scaled across 7 additional craft modifiers.
 */
export function generateCreativeIdentityRecipe(
  artistSeed: string,
  archetypeId?: string
): GeneratedIdentityRecipe {
  const cleanSeed = artistSeed.trim() || "Keedohub Artist";
  const resolvedId = archetypeId ? resolveCanonicalDirectionId(archetypeId) : "";
  const matchedArchetype = archetypeId
    ? UNIFIED_CREATIVE_IDENTITY_STYLES.find((s) => s.id === archetypeId || s.id === resolvedId) ||
      ARCHIVED_CREATIVE_IDENTITY_STYLES.find((s) => s.id === archetypeId || s.id === resolvedId)
    : undefined;
  const archetype =
    matchedArchetype || pick(UNIFIED_CREATIVE_IDENTITY_STYLES, cleanSeed, "archetype");

  const palette = pick(PALETTE_MOOD_MODIFIERS, cleanSeed, `palette:${archetype.id}`);
  const typography = pick(TYPOGRAPHY_GRAMMARS, cleanSeed, `typo:${archetype.id}`);
  const composition = pick(COMPOSITION_GRAMMARS, cleanSeed, `comp:${archetype.id}`);
  const texture = pick(TEXTURE_TREATMENTS, cleanSeed, `tex:${archetype.id}`);
  const lighting = pick(LIGHTING_GRADES, cleanSeed, `light:${archetype.id}`);
  const motion = pick(MOTION_CHARACTERS, cleanSeed, `motion:${archetype.id}`);
  const motif = pick(SIGNATURE_MOTIFS, cleanSeed, `motif:${archetype.id}`);

  const codeHash = hashString(
    [
      cleanSeed.toLowerCase(),
      archetype.id,
      palette.id,
      typography.id,
      composition.id,
      texture.id,
      lighting.id,
      motion.id,
      motif.id,
    ].join("|")
  )
    .toString(36)
    .toUpperCase()
    .padStart(7, "0")
    .slice(0, 7);

  const fingerprint = `KH-ID-${codeHash}`;
  const swatchHexes: [string, string, string, string] =
    palette.hexes || archetype.swatchHexes;

  const directionBrief = [
    `[${fingerprint}] Creative Identity Recipe for "${cleanSeed}"`,
    `Archetype: ${archetype.name} (${archetype.sourceLabel})`,
    `Palette Mood: ${palette.label} (${swatchHexes.join(" / ")})`,
    `Typography: ${typography.label} — ${typography.note}`,
    `Composition: ${composition.label} — ${composition.note}`,
    `Surface Texture: ${texture.label} — ${texture.note}`,
    `Lighting Grade: ${lighting.label} — ${lighting.note}`,
    `Motion Character: ${motion.label} — ${motion.note}`,
    `Signature Motif: ${motif.label} — ${motif.note}`,
  ].join("\n");

  return {
    fingerprint,
    seed: cleanSeed,
    archetype,
    palette,
    typography,
    composition,
    texture,
    lighting,
    motion,
    motif,
    swatchHexes,
    directionBrief,
  };
}
