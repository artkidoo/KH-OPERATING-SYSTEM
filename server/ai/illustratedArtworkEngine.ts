import { classifyGeminiError, getGeminiClient, getGeminiImageModel, isGeminiConfigured } from "./geminiClient";
import { inspectCoverImageBuffer } from "../audio/imageInspector";

export type ArtworkAspectRatio = "1:1" | "4:5" | "16:9" | "9:16";

export interface IllustratedVisualDirection {
  id: string;
  name: string;
  familyLabel: string;
  tagline: string;
  visualLanguage: string;
  lineworkAndShading: string;
  colorStrategy: string;
  textureNotes: string;
  typographyPairing: string;
  avoidNotes: string;
  swatchHexes: string[];
  tierAccess: "free" | "pro";
  enabled: boolean;
  featured: boolean;
  sortOrder: number;
}

export const CANONICAL_ARTWORK_DIRECTIONS: IllustratedVisualDirection[] = [
  {
    id: "narrative-hip-hop-comic",
    name: "Narrative Hip-Hop Comic Art",
    familyLabel: "Comic Storytelling",
    tagline: "Expressive character illustration, rich story-driven environments, and cinematic comic-book worldbuilding.",
    visualLanguage:
      "Rich comic-book illustration featuring expressive recognisable characters, exaggerated intentional facial expressions, detailed environments and backgrounds, bold weighted ink outlines, sophisticated painterly shading, cinematic storytelling, and integrated comic lettering styling. Encompasses sub-directions: Street Chronicles (urban storytelling & neighbourhood culture), Studio Stories (recording sessions & artist journeys), Cinematic Comic (dramatic lighting & emotional scenes), Character Universe (playful character-led artwork), and Illustrated Afrofuturism (futuristic cultural heritage).",
    lineworkAndShading:
      "Confident weighted ink outlines, sophisticated painterly cel and gradient shading, atmospheric lighting, crosshatched depth, and dramatic rim-light contours",
    colorStrategy:
      "Rich cinematic color palettes balancing warm neon key lights, urban tungsten glows, and moody atmospheric shadow grading",
    textureNotes:
      "Distressed halftone dot screens, archival paper tooth, ink bleed, and subtle analog print registration depth",
    typographyPairing: "comic_display",
    avoidNotes: "generic cartoon flat style, stiff mannequin proportions, photorealistic stock photography, lazy digital airbrushing",
    swatchHexes: ["#12131A", "#FF2A5F", "#FFB703", "#3A86EF"],
    tierAccess: "free",
    enabled: true,
    featured: true,
    sortOrder: 1,
  },
  {
    id: "surreal-comic-universe",
    name: "Surreal Comic Universe",
    familyLabel: "Expressive Illustration",
    tagline: "Bold ink outlines, impossible spatial architecture, and electric comic storytelling.",
    visualLanguage:
      "Expressive cartoon-meets-comic illustration with confident weighted ink outlines, grounded anatomical expression, surreal floating architecture, and unmistakable foreground-midground-background separation",
    lineworkAndShading:
      "Hand-inked variable weight outlines, sculpted dynamic facial expression and gesture, rich cel-shaded planes, fine crosshatching, and dramatic rim-light contours",
    colorStrategy:
      "High-contrast editorial color harmonies balancing warm/electric foreground subject key-light against deep obsidian atmospheric shadow tones",
    textureNotes:
      "Distressed screenprint halftone grain, analog comic ink bleed, subtle torn-paper border cues, and tactile archival matte depth",
    typographyPairing: "comic_display",
    avoidNotes: "photorealistic stock lighting, flat clip-art geometry, generic 3D plastic sheen",
    swatchHexes: ["#140F2D", "#FF3D7F", "#FFB800", "#00E5FF"],
    tierAccess: "free",
    enabled: true,
    featured: true,
    sortOrder: 2,
  },
  {
    id: "illustrated-rap-character",
    name: "Illustrated Rap Character",
    familyLabel: "Character Storytelling",
    tagline: "Charismatic illustrated protagonist anchored in rich hip-hop & Afrobeats worldbuilding.",
    visualLanguage:
      "Character-driven music cover illustration featuring grounded human anatomy, unmistakable facial attitude, expressive hands/posture, tailored styling, and narrative props anchored in studio or street lore",
    lineworkAndShading:
      "Heavy sculpted ink contours, layered silhouette depth, strong directional key/rim lighting with subtle chrome and fabric specular highlights",
    colorStrategy:
      "Deep nocturnal charcoal base lifted by bold complementary Artist DNA accent lighting — warm tungsten streetlights, sodium amber, or crisp crimson edge highlights",
    textureNotes:
      "Spray-textured concrete atmosphere, crisp halftone shadow gradients, worn paper tooth, and detailed garment creases",
    typographyPairing: "editorial_bold",
    avoidNotes: "stiff mannequin poses, blurred facial features, generic stock microphone icons",
    swatchHexes: ["#111116", "#FF1E1E", "#F59E0B", "#E2E8F0"],
    tierAccess: "free",
    enabled: true,
    featured: true,
    sortOrder: 2,
  },
  {
    id: "graphic-novel-cinematic",
    name: "Graphic Novel Cinematic",
    familyLabel: "Narrative Ink & Shadow",
    tagline: "High-drama sequential art framing with chiaroscuro lighting and cinematic tension.",
    visualLanguage:
      "Widescreen graphic-novel tableau translated into tight editorial framing with authentic anatomical proportion, dramatic foreground/background silhouette depth, and chiaroscuro tension",
    lineworkAndShading:
      "Chiaroscuro brush-ink shadows, razor-sharp architectural perspective lines, rim-lit facial planes, and layered volumetric fog",
    colorStrategy:
      "Controlled monochrome noir palette punctuated by one disciplined high-contrast emotional accent hue",
    textureNotes: "Matte Bristol-board paper tooth, fine ink splatter, subtle distressed fold creases, and filmic grain",
    typographyPairing: "classic_serif",
    avoidNotes: "over-saturated rainbow clutter, cartoonish slapstick distortion",
    swatchHexes: ["#0B0D12", "#DC2626", "#D97706", "#CBD5E1"],
    tierAccess: "free",
    enabled: true,
    featured: false,
    sortOrder: 3,
  },
  {
    id: "psychedelic-fantasy",
    name: "Psychedelic Fantasy",
    familyLabel: "Dreamlike Worlds",
    tagline: "Lush botanical dreamscapes, liquid light forms, and surreal cosmic imagination.",
    visualLanguage:
      "Imaginative psychedelic fantasy illustration combining organic surreal flora, floating celestial landmarks, and hypnotic focal symmetry",
    lineworkAndShading:
      "Flowing Art-Nouveau-meets-contemporary ink linework with luminous layered color washes",
    colorStrategy:
      "Iridescent twilight violets, solar amber, emerald foliage, and glowing atmospheric gradients",
    textureNotes: "Velvety risograph color separation, subtle paper grain, iridescent glow",
    typographyPairing: "classic_serif",
    avoidNotes: "generic fractal clip-art, muddy brown over-blending",
    swatchHexes: ["#1A103D", "#8B5CF6", "#10B981", "#FBBF24"],
    tierAccess: "pro",
    enabled: true,
    featured: true,
    sortOrder: 4,
  },
  {
    id: "neo-graffiti-illustration",
    name: "Neo-Graffiti Illustration",
    familyLabel: "Street Mural Energy",
    tagline: "Layered urban mural craft blending wildstyle momentum with illustrated characters.",
    visualLanguage:
      "Contemporary neo-graffiti cover illustration combining grounded anatomical characters, dynamic diagonal movement, wheatpaste torn-poster planes, and layered concrete backdrops",
    lineworkAndShading:
      "Sharp paint-marker outlines, layered bevel highlights, spray-can overspray gradients, and crisp drip/stencil depth",
    colorStrategy:
      "Punchy dark editorial contrast — asphalt obsidian, safety amber, electric cyan, and torn-paper bone white",
    textureNotes: "Weathered wheatpaste paper tears, acrylic marker tooth, aerosol mist texture, and subtle metallic tape sheen",
    typographyPairing: "mono_street",
    avoidNotes: "illegible messy wall chaos hiding the main subject, cheesy stock brick filters",
    swatchHexes: ["#18181B", "#F97316", "#06B6D4", "#FAFAFA"],
    tierAccess: "free",
    enabled: true,
    featured: false,
    sortOrder: 5,
  },
  {
    id: "cartoon-pop-surrealism",
    name: "Cartoon Pop Surrealism",
    familyLabel: "Pop Art Cartoon",
    tagline: "Exaggerated playful silhouettes, punchy editorial humor, and crisp Ben-Day texture.",
    visualLanguage:
      "Hyper-vivid modern cartoon surrealism with rubber-hose fluidity or crisp editorial exaggeration and unforgettable silhouette readability at thumbnail size",
    lineworkAndShading:
      "Clean bold vector-ink outer contours with flat saturated fills and crisp cast shadows",
    colorStrategy:
      "Unapologetic pop-art color blocking calibrated so the focal character pops instantaneously",
    textureNotes: "Vintage print registration offset, clean halftone dot gradients, matte ink finish",
    typographyPairing: "comic_display",
    avoidNotes: "generic corporate Memphis flat people, muddy gradients",
    swatchHexes: ["#0F172A", "#EC4899", "#FACC15", "#38BDF8"],
    tierAccess: "free",
    enabled: true,
    featured: false,
    sortOrder: 6,
  },
  {
    id: "dark-illustrated-mythology",
    name: "Dark Illustrated Mythology",
    familyLabel: "Symbolic & Mythic",
    tagline: "Ancestral totems, obsidian silhouettes, and dramatic ember-lit storytelling.",
    visualLanguage:
      "Monumental dark mythological illustration rich in symbolic artifacts, masked or regal figures, and atmospheric nocturnal grandeur",
    lineworkAndShading:
      "Engraving-inspired fine line shading fused with sweeping matte shadow planes and metallic rim highlights",
    colorStrategy:
      "Deep obsidian black, smoked slate, molten bronze, and crimson ember highlights",
    textureNotes: "Carved stone relief feel, dry-brush ink texture, metallic foil sheen cues",
    typographyPairing: "classic_serif",
    avoidNotes: "cheap neon horror tropes, cluttering the frame with tiny unreadable symbols",
    swatchHexes: ["#09090B", "#991B1B", "#B45309", "#D6D3D1"],
    tierAccess: "pro",
    enabled: true,
    featured: false,
    sortOrder: 7,
  },
  {
    id: "experimental-afrofuturist",
    name: "Experimental Afrofuturist Illustration",
    familyLabel: "Cultural Futurism",
    tagline: "West African heritage geometry fused with futuristic cosmic architecture and style.",
    visualLanguage:
      "Visionary Afrofuturist illustrated art celebrating regal cultural silhouettes, woven geometric motifs, solar-punk cities, and expressive contemporary swagger",
    lineworkAndShading:
      "Sculptural ink lines paired with luminous gold-leaf accents and bold graphic textile patterns",
    colorStrategy:
      "Deep indigo night, warm terracotta, solar gold, and vibrant cobalt energy",
    textureNotes: "Woven textile embossing, fine metallic ink speckles, crisp editorial contrast",
    typographyPairing: "editorial_bold",
    avoidNotes: "generic sci-fi grids, cliché glowing cyber circuits without cultural craft",
    swatchHexes: ["#0F172A", "#D97706", "#2563EB", "#EA580C"],
    tierAccess: "free",
    enabled: true,
    featured: true,
    sortOrder: 8,
  },
  {
    id: "hand-inked-underground",
    name: "Hand-Inked Underground Art",
    familyLabel: "Zine & Sketchbook",
    tagline: "Raw expressive nib-pen hatching, tactile paper grit, and indie credibility.",
    visualLanguage:
      "Authentic underground comic and zine artwork drawn with expressive anatomy, off-kilter editorial framing, wheatpaste layering, and unmistakable human penmanship",
    lineworkAndShading:
      "Dense nib-pen crosshatching, weighted expressive contours, stark black-and-paper contrast, and sharp shadow casting",
    colorStrategy:
      "Tactile distressed charcoal or cotton paper ground, India ink black, and 1–2 punchy screenprint spot colors",
    textureNotes: "Heavy cold-press paper grain, torn deckle edges, translucent tape strips, and crisp halftone dots",
    typographyPairing: "mono_street",
    avoidNotes: "over-polished AI airbrushing, plastic 3D gradients",
    swatchHexes: ["#F5F0E6", "#18181B", "#E11D48", "#3F3F46"],
    tierAccess: "free",
    enabled: true,
    featured: false,
    sortOrder: 9,
  },
  {
    id: "dreamlike-illustrated-worlds",
    name: "Dreamlike Illustrated Worlds",
    familyLabel: "Atmospheric Painterly",
    tagline: "Poetic gouache-meets-illustration scenes built around mood, memory, and solitude.",
    visualLanguage:
      "Lush illustrated worldbuilding featuring evocative architecture, lonely figures in vast poetic skies, twilight reflections, and emotional stillness",
    lineworkAndShading:
      "Delicate organic linework blended with rich painterly gouache washes and soft directional glow",
    colorStrategy:
      "Cohesive cinematic color grading — dusk rose, slate teal, warm lamp amber, and deep violet",
    textureNotes: "Matte gouache brush texture, subtle canvas weave, delicate atmospheric dust",
    typographyPairing: "classic_serif",
    avoidNotes: "harsh digital oversharpening, crowded foreground props",
    swatchHexes: ["#1E293B", "#FB7185", "#FBBF24", "#94A3B8"],
    tierAccess: "pro",
    enabled: true,
    featured: false,
    sortOrder: 10,
  },
];

export interface ArtworkArtistContext {
  artistName: string;
  genre?: string;
  subgenre?: string;
  visualMood?: string;
  preferredImagery?: string;
  thingsToAvoid: string[];
}

export interface ArtworkReleaseContext {
  releaseId?: string;
  releaseTitle?: string;
  releaseType?: string;
  songStory?: string;
}

export type ArtworkPurpose = "cover_artwork" | "artist_visual" | "promotional_artwork";

export interface ArtworkBriefInput {
  projectTitle: string;
  artistName: string;
  genre: string;
  mood: string;
  concept?: string;
  artworkPurpose?: ArtworkPurpose;
  colorPaletteId?: string;
  characterSubject?: string;
  environmentMood?: string;
  colorFocus?: string;
  symbolism?: string;
  customStyleNotes?: string;
  avoidList?: string[];
  aspectRatio?: ArtworkAspectRatio;
  reserveTypographyZone?: boolean;
  typographyPosition?: "top" | "center" | "bottom" | "split_top_bottom";
}

export interface ArtworkRevisionDeltaInput {
  isRevision: boolean;
  parentRevisionNumber?: number;
  paletteShift?: string;
  sceneChange?: string;
  characterChange?: string;
  compositionChange?: string;
  lightingChange?: string;
  addRemoveElements?: string;
  revisionNotes?: string;
}

export interface StructuredPromptCompilation {
  direction: IllustratedVisualDirection;
  artistContextSummary: string;
  releaseContextSummary: string;
  briefSummary: string;
  styleSummary: string;
  compositionSummary: string;
  negativeConstraints: string;
  revisionDeltaSummary?: string;
  providerPrompt: string;
}

export function resolveArtworkDirections(
  adminOverrides?: Partial<IllustratedVisualDirection>[] | null
): IllustratedVisualDirection[] {
  const map = new Map<string, IllustratedVisualDirection>();
  for (const dir of CANONICAL_ARTWORK_DIRECTIONS) {
    map.set(dir.id, { ...dir, swatchHexes: [...dir.swatchHexes] });
  }
  if (Array.isArray(adminOverrides)) {
    for (const ov of adminOverrides) {
      if (!ov || !ov.id) continue;
      const existing = map.get(ov.id);
      if (existing) {
        map.set(ov.id, {
          ...existing,
          ...ov,
          swatchHexes: Array.isArray(ov.swatchHexes) && ov.swatchHexes.length > 0
            ? ov.swatchHexes
            : existing.swatchHexes,
        });
      } else if (ov.name && ov.visualLanguage) {
        map.set(ov.id, {
          id: ov.id,
          name: ov.name,
          familyLabel: ov.familyLabel || "Custom Direction",
          tagline: ov.tagline || ov.visualLanguage.slice(0, 96),
          visualLanguage: ov.visualLanguage,
          lineworkAndShading: ov.lineworkAndShading || "Expressive illustrated ink & shading",
          colorStrategy: ov.colorStrategy || "Balanced high-contrast cover palette",
          textureNotes: ov.textureNotes || "Crisp print finish",
          typographyPairing: ov.typographyPairing || "editorial_bold",
          avoidNotes: ov.avoidNotes || "stock borders, cluttered watermarks",
          swatchHexes:
            Array.isArray(ov.swatchHexes) && ov.swatchHexes.length > 0
              ? ov.swatchHexes
              : ["#111116", "#FF1E1E", "#F59E0B", "#E2E8F0"],
          tierAccess: ov.tierAccess === "pro" ? "pro" : "free",
          enabled: ov.enabled !== false,
          featured: Boolean(ov.featured),
          sortOrder: Number(ov.sortOrder || 99),
        });
      }
    }
  }
  return Array.from(map.values()).sort((a, b) => a.sortOrder - b.sortOrder);
}

export function compileIllustratedArtworkSpec(params: {
  direction: IllustratedVisualDirection;
  artistContext: ArtworkArtistContext;
  releaseContext?: ArtworkReleaseContext | null;
  brief: ArtworkBriefInput;
  revision?: ArtworkRevisionDeltaInput | null;
  blockedTerms?: string[];
  hasReferenceImages?: boolean;
}): StructuredPromptCompilation {
  const { direction, artistContext, releaseContext, brief, revision, blockedTerms = [], hasReferenceImages } = params;
  const aspectRatio = brief.aspectRatio || "1:1";

  const artistName = (brief.artistName || artistContext.artistName || "Independent Artist").trim();
  const genre = (brief.genre || artistContext.genre || "Contemporary Music").trim();
  const releaseTitle = (releaseContext?.releaseTitle || brief.projectTitle || "Untitled Release").trim();

  const artistContextSummary = [
    `Artist "${artistName}"`,
    genre ? `Genre: ${genre}${artistContext.subgenre ? ` (${artistContext.subgenre})` : ""}` : "",
    artistContext.visualMood ? `Artist visual mood: ${artistContext.visualMood}` : "",
    artistContext.preferredImagery ? `Signature imagery: ${artistContext.preferredImagery}` : "",
  ]
    .filter(Boolean)
    .join(" · ");

  const artworkPurpose: ArtworkPurpose =
    brief.artworkPurpose === "artist_visual" || brief.artworkPurpose === "promotional_artwork"
      ? brief.artworkPurpose
      : "cover_artwork";

  const purposeInstruction =
    artworkPurpose === "artist_visual"
      ? "Iconic artist visual portrait & persona worldbuilding designed for editorial press, profiles, and visual canvases."
      : artworkPurpose === "promotional_artwork"
      ? "High-impact promotional campaign visual engineered for release launches, tour announcements, and social key art."
      : "Official release cover artwork engineered for streaming platforms, vinyl sleeves, and instant recognition.";

  const releaseContextSummary = releaseContext?.releaseTitle
    ? `Release "${releaseContext.releaseTitle}" (${releaseContext.releaseType || "Single"})${
        releaseContext.songStory ? ` — Story context: ${releaseContext.songStory.slice(0, 240)}` : ""
      }`
    : `Project "${releaseTitle}" (${artworkPurpose.replace(/_/g, " ")})`;

  const rawConcept = String(brief.concept || "").trim();
  const synthesizedNarrative =
    rawConcept ||
    [
      releaseContext?.songStory ? releaseContext.songStory.slice(0, 220) : "",
      artistContext.preferredImagery ? `Draw from signature imagery: ${artistContext.preferredImagery}.` : "",
      brief.mood ? `Express a ${brief.mood.trim()} atmosphere` : "",
      `crafted in the ${direction.name} (${direction.familyLabel}) tradition for ${artistName}`,
      genre ? `(${genre})` : "",
    ]
      .filter(Boolean)
      .join(" ");

  const briefSummary = [
    `Purpose: ${purposeInstruction}`,
    `Core concept: ${synthesizedNarrative}`,
    brief.mood ? `Emotional tone/mood: ${brief.mood.trim()}` : "",
    brief.characterSubject ? `Character / central subject: ${brief.characterSubject.trim()}` : "",
    brief.environmentMood ? `Environment / worldbuilding: ${brief.environmentMood.trim()}` : "",
    brief.colorFocus ? `Palette focus: ${brief.colorFocus.trim()}` : "",
    brief.symbolism ? `Key symbols & storytelling props: ${brief.symbolism.trim()}` : "",
    brief.customStyleNotes ? `Artist stylistic notes: ${brief.customStyleNotes.trim()}` : "",
  ]
    .filter(Boolean)
    .join(". ");

  const styleSummary = [
    `Visual Direction: ${direction.name} (${direction.familyLabel})`,
    direction.visualLanguage,
    `Linework & Shading: ${direction.lineworkAndShading}`,
    `Color Strategy: ${direction.colorStrategy}`,
    `Surface & Texture: ${direction.textureNotes}`,
  ].join(". ");

  const typoZone =
    brief.reserveTypographyZone !== false
      ? brief.typographyPosition === "top"
        ? "Keep the upper 22% atmospheric with clean negative space for post-production release typography."
        : brief.typographyPosition === "split_top_bottom"
        ? "Maintain clean breathing space near the top and bottom edges for crisp title & artist typesetting."
        : "Keep the lower 24% atmospheric with clean negative space for post-production release typography."
      : "Full-bleed visual storytelling across all quadrants.";

  const compositionSummary = `${aspectRatio} ${
    artworkPurpose === "cover_artwork" ? "music cover art" : artworkPurpose === "artist_visual" ? "artist key visual" : "campaign promotional artwork"
  } composition engineered for instant focal legibility even at 120px streaming thumbnail scale. Edge-to-edge full-bleed illustration with zero picture frames, borders, or CD/vinyl mockups. ${typoZone}`;

  const combinedAvoid = Array.from(
    new Set([
      ...(artistContext.thingsToAvoid || []),
      ...(brief.avoidList || []),
      ...blockedTerms,
      direction.avoidNotes,
    ])
  )
    .map((s) => String(s || "").trim())
    .filter(Boolean);

  const negativeConstraints = [
    "Generate PURE VISUAL ILLUSTRATED ARTWORK ONLY — strictly NO embedded text, NO artist name, NO album title, NO typography, NO signatures, NO watermarks, NO parental advisory labels, NO borders or mockup frames.",
    combinedAvoid.length > 0 ? `Strictly avoid: ${combinedAvoid.join(", ")}.` : "",
  ]
    .filter(Boolean)
    .join(" ");

  let revisionDeltaSummary: string | undefined;
  if (revision?.isRevision) {
    const parts = [
      revision.parentRevisionNumber ? `Refining from Concept Revision v${revision.parentRevisionNumber}.` : "",
      revision.paletteShift ? `Palette shift: ${revision.paletteShift}.` : "",
      revision.sceneChange ? `Scene / environment change: ${revision.sceneChange}.` : "",
      revision.characterChange ? `Character / subject refinement: ${revision.characterChange}.` : "",
      revision.compositionChange ? `Composition & framing shift: ${revision.compositionChange}.` : "",
      revision.lightingChange ? `Lighting & atmosphere update: ${revision.lightingChange}.` : "",
      revision.addRemoveElements ? `Add or remove elements: ${revision.addRemoveElements}.` : "",
      revision.revisionNotes ? `Artist refinement notes: ${revision.revisionNotes}.` : "",
    ].filter(Boolean);
    revisionDeltaSummary =
      parts.length > 0
        ? parts.join(" ")
        : "Create a fresh refined illustrated variation sharpening visual clarity and impact.";
  }

  const promptSections = [
    `Original illustrated ${
      artworkPurpose === "cover_artwork" ? "music cover artwork" : artworkPurpose === "artist_visual" ? "artist key visual" : "promotional campaign artwork"
    } (${aspectRatio}) for "${releaseTitle}" by ${artistName}.`,
    `ARTIST & GENRE GROUNDING: ${artistContextSummary}.`,
    `RELEASE NARRATIVE: ${releaseContextSummary}.`,
    `CREATIVE BRIEF: ${briefSummary}.`,
    `ART DIRECTION SPEC: ${styleSummary}.`,
    `COMPOSITION & FRAMING: ${compositionSummary}.`,
    hasReferenceImages
      ? "REFERENCE GUIDANCE: Use the attached visual reference image(s) strictly as inspiration for artistic palette, lighting mood, character styling, and atmosphere while producing an original illustration."
      : "",
    revisionDeltaSummary ? `REVISION ADJUSTMENTS: ${revisionDeltaSummary}` : "",
    `CRITICAL GUARDRAILS: ${negativeConstraints}`,
  ].filter(Boolean);

  return {
    direction,
    artistContextSummary,
    releaseContextSummary,
    briefSummary,
    styleSummary,
    compositionSummary,
    negativeConstraints,
    revisionDeltaSummary,
    providerPrompt: promptSections.join("\n"),
  };
}

export interface ArtworkProviderCapabilities {
  providerId: string;
  providerLabel: string;
  configured: boolean;
  model: string;
  supportsTextToImage: boolean;
  supportsReferenceImages: boolean;
  supportsTrueImageToImageEdit: boolean;
  supportsInpainting: boolean;
  supportsMaskEditing: boolean;
  regenerationBehavior: "regeneration_with_reference" | "text_only_regeneration" | "native_edit";
  maxReferenceImages: number;
  supportedAspectRatios: ArtworkAspectRatio[];
  nativeOutputResolutionLabel: string;
  masterExportResolutionLabel: string;
  timeoutMs: number;
  honestNotice: string;
}

export interface ArtworkProviderGenerateInput {
  prompt: string;
  aspectRatio: ArtworkAspectRatio;
  modelOverride?: string;
  referenceImages?: Array<{
    mimeType: string;
    buffer: Buffer;
    purpose: string;
  }>;
  signal?: AbortSignal;
}

export type ArtworkProviderGenerateResult =
  | {
      ok: true;
      providerId: string;
      model: string;
      buffer: Buffer;
      mimeType: "image/png" | "image/jpeg" | "image/webp";
      width: number;
      height: number;
      format: "PNG" | "JPEG" | "WEBP";
      sha256: string;
      usedReferenceCount: number;
      estimatedCostUsd: number;
      textNote?: string;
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
        | "CANCELLED"
        | "PROVIDER_ERROR"
        | "INVALID_OUTPUT";
      error: string;
    };

export interface ArtworkProviderAdapter {
  id: string;
  label: string;
  getCapabilities(modelOverride?: string): ArtworkProviderCapabilities;
  generate(input: ArtworkProviderGenerateInput): Promise<ArtworkProviderGenerateResult>;
}

const DEFAULT_GENERATION_TIMEOUT_MS = 45_000;

export class GeminiArtworkProvider implements ArtworkProviderAdapter {
  readonly id = "gemini_image";
  readonly label = "Gemini Illustration Engine";

  getCapabilities(modelOverride?: string): ArtworkProviderCapabilities {
    const configured = isGeminiConfigured();
    const model = (modelOverride || "").trim() || getGeminiImageModel();
    return {
      providerId: this.id,
      providerLabel: this.label,
      configured,
      model,
      supportsTextToImage: true,
      supportsReferenceImages: true,
      supportsTrueImageToImageEdit: false,
      supportsInpainting: false,
      supportsMaskEditing: false,
      regenerationBehavior: "regeneration_with_reference",
      maxReferenceImages: 3,
      supportedAspectRatios: ["1:1", "4:5", "16:9", "9:16"],
      nativeOutputResolutionLabel: "1024×1024px native raster proof",
      masterExportResolutionLabel: "3000×3000px Lanczos square master export",
      timeoutMs: DEFAULT_GENERATION_TIMEOUT_MS,
      honestNotice: configured
        ? "Each revision crafts an original illustrated concept guided by your chosen visual direction, active artwork, and creative notes. Export applies crisp studio typography and 3000×3000px square cover mastering."
        : "Instant artwork development is temporarily paused on this server. Compose your creative brief, attach private references, and commission bespoke artwork directly through KeedoHub Studio.",
    };
  }

  async generate(input: ArtworkProviderGenerateInput): Promise<ArtworkProviderGenerateResult> {
    if (input.signal?.aborted) {
      return {
        ok: false,
        configured: isGeminiConfigured(),
        code: "CANCELLED",
        error: "Artwork development was cancelled before completion.",
      };
    }

    const ai = getGeminiClient();
    if (!ai) {
      return {
        ok: false,
        configured: false,
        code: "PROVIDER_UNCONFIGURED",
        error:
          "Instant artwork development is currently unavailable on this server. Save your brief or commission bespoke artwork through KeedoHub Studio.",
      };
    }

    const model = (input.modelOverride || "").trim() || getGeminiImageModel();
    const parts: any[] = [];
    const safeRefs = (input.referenceImages || []).slice(0, 3);
    for (const ref of safeRefs) {
      if (Buffer.isBuffer(ref.buffer) && ref.buffer.length > 0) {
        parts.push({
          inlineData: {
            mimeType: ref.mimeType,
            data: ref.buffer.toString("base64"),
          },
        });
      }
    }
    parts.push({ text: input.prompt });

    let timeoutHandle: NodeJS.Timeout | undefined;
    try {
      const apiPromise = ai.models.generateContent({
        model,
        contents: { parts },
        config: {
          imageConfig: {
            aspectRatio: input.aspectRatio || "1:1",
          },
        },
      });

      const controlPromise = new Promise<never>((_, reject) => {
        timeoutHandle = setTimeout(() => {
          reject(Object.assign(new Error("Artwork development timed out before completion."), { code: "PROVIDER_TIMEOUT" }));
        }, DEFAULT_GENERATION_TIMEOUT_MS);

        if (input.signal) {
          input.signal.addEventListener(
            "abort",
            () => reject(Object.assign(new Error("Artwork development cancelled."), { code: "CANCELLED" })),
            { once: true }
          );
        }
      });

      const response = (await Promise.race([apiPromise, controlPromise])) as any;
      if (timeoutHandle) clearTimeout(timeoutHandle);

      const outParts = response?.candidates?.[0]?.content?.parts ?? [];
      let textNote: string | undefined;
      for (const part of outParts) {
        if ((part as any).thought) continue;
        if (part.inlineData?.data) {
          const declaredMime = part.inlineData.mimeType || "image/png";
          const buf = Buffer.from(part.inlineData.data, "base64");
          const inspected = inspectCoverImageBuffer(buf, { declaredMime });
          if (!inspected.ok || !inspected.mimeType || !inspected.format || !inspected.width || !inspected.height || !inspected.sha256) {
            return {
              ok: false,
              configured: true,
              code: "INVALID_OUTPUT",
              error:
                inspected.technicalErrors[0] ||
                "Artwork output failed image integrity and quality verification.",
            };
          }
          return {
            ok: true,
            providerId: this.id,
            model,
            buffer: buf,
            mimeType: inspected.mimeType,
            width: inspected.width,
            height: inspected.height,
            format: inspected.format,
            sha256: inspected.sha256,
            usedReferenceCount: safeRefs.length,
            estimatedCostUsd: 0.04,
            textNote,
          };
        } else if (part.text) {
          textNote = [textNote, part.text].filter(Boolean).join(" ").trim();
        }
      }

      return {
        ok: false,
        configured: true,
        code: "INVALID_OUTPUT",
        error: textNote
          ? `Artwork studio returned notes instead of visual artwork: ${textNote.slice(0, 180)}`
          : "Artwork studio returned an empty response without image artwork.",
      };
    } catch (err: any) {
      if (timeoutHandle) clearTimeout(timeoutHandle);
      if (err?.code === "CANCELLED") {
        return { ok: false, configured: true, code: "CANCELLED", error: err.message };
      }
      const classified = classifyGeminiError(err);
      return {
        ok: false,
        configured: true,
        code: classified.code,
        error: classified.message,
      };
    }
  }
}

const defaultProvider = new GeminiArtworkProvider();
let testProviderOverride: ArtworkProviderAdapter | null = null;

export function setArtworkProviderForTesting(provider: ArtworkProviderAdapter | null): void {
  testProviderOverride = provider;
}

export function getActiveArtworkProvider(): ArtworkProviderAdapter {
  return testProviderOverride || defaultProvider;
}
