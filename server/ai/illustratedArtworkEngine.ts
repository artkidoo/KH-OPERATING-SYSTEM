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
    id: "hand-inked-comic-style",
    name: "Hand-Inked Comic Style",
    familyLabel: "Hand-Drawn Comic Line Art",
    tagline: "Bold ink outlines, expressive characters, dynamic perspective, and detailed hand-drawn clothing.",
    visualLanguage:
      "Authentic hand-inked underground comic cover illustration drawn with bold black dip-pen and brush outlines, dynamic wide-angle foreshortened perspective (extended hands, sneakers, hooded or masked protagonist, dense city skyline, cables, crowd backdrop, and intricate fabric folds). Looks unmistakably hand-drawn on illustration board rather than synthetic glossy AI airbrushing.",
    lineworkAndShading:
      "Heavy weighted black ink contour outlines, tight nib-pen crosshatching in shadow recesses, expressive anatomical linework, intricate clothing seams, and crisp comic cel shading",
    colorStrategy:
      "Vibrant underground comic inks balancing neon lime focal glow, deep violet shadows, and warm tangerine skyline washes calibrated to Artist DNA tones",
    textureNotes:
      "Cold-press Bristol paper tooth, authentic black India ink bleed, subtle halftone dot print grain, matte screenprint poster inks, slight analog plate offset, zero plastic 3D gloss",
    typographyPairing: "comic_display",
    avoidNotes: "glossy AI airbrushing, plastic 3D CGI sheen, smooth blur gradients, waxy skin highlights, generic stock clip-art",
    swatchHexes: ["#140F2D", "#84CC16", "#F97316", "#A855F7"],
    tierAccess: "free",
    enabled: true,
    featured: true,
    sortOrder: 2,
  },
  {
    id: "underground-hip-hop-art",
    name: "Underground Hip-Hop Art",
    familyLabel: "Street Culture Line Art",
    tagline: "Street culture, charismatic character attitude, graffiti alleys, and authentic hand-drawn illustration.",
    visualLanguage:
      "Hand-inked underground hip-hop album cover illustration starring a charismatic, expressive street protagonist with bold stylized proportions (knit beanie, heavy chain, detailed sneakers, expressive hands) anchored in a brick alleyway lined with hand-tagged graffiti walls, power lines, and dusk sky.",
    lineworkAndShading:
      "Crisp bold black pen-and-ink outlines, expressive character caricature linework, hand-inked brickwork and alley props, and clean two-tone cel shadow planes",
    colorStrategy:
      "Warm twilight street coral and dusk slate balancing weathered brick reds, denim blue, gold jewelry highlights, and deep alleyway ink shadows",
    textureNotes:
      "Matte comic-board ink linework, weathered street mural grain, risograph poster color separation, crisp chalk and ink contour clarity, zero glossy CGI sheen",
    typographyPairing: "comic_display",
    avoidNotes: "3D Pixar-style plastic rendering, photorealistic stock lighting, generic neon cyber grids, blurred faces, shiny AI render gloss",
    swatchHexes: ["#1C1917", "#EA580C", "#FACC15", "#38BDF8"],
    tierAccess: "free",
    enabled: true,
    featured: true,
    sortOrder: 3,
  },
  {
    id: "indie-graphic-novel-line-art",
    name: "Indie Graphic Novel Line Art",
    familyLabel: "Clean Pen & Ink Realism",
    tagline: "Clean black pen-and-ink contours, candid ensemble characters, and classic flat editorial comic color.",
    visualLanguage:
      "Authentic indie graphic novel and ligne-claire pen-and-ink illustration featuring candid human facial expressions, vintage street jackets and collars, crisp architectural street corners, and honest non-commercial character staging drawn strictly like classic hand-inked alternative comics.",
    lineworkAndShading:
      "Uniform black fine-liner and dip-pen contour lines, fine anatomical line hatching on faces and fabric folds, flat un-blurred ink color blocks, zero airbrush smoothing",
    colorStrategy:
      "Flat editorial comic print palette pairing crisp lime and coral garments with muted concrete slate and banded pink-to-blue dusk skies",
    textureNotes:
      "Vintage newsprint and cotton comic paper tooth, crisp black ink registration, matte offset print flatness, authentic hand-drawn line variation",
    typographyPairing: "editorial_bold",
    avoidNotes: "glossy AI digital painting, airbrushed skin gradients, 3D CGI lighting, plastic anime gloss, fake bokeh",
    swatchHexes: ["#18181B", "#4ADE80", "#FB7185", "#F59E0B"],
    tierAccess: "free",
    enabled: true,
    featured: true,
    sortOrder: 4,
  },
  {
    id: "editorial-panorama-line-art",
    name: "Editorial Panorama Line Art",
    familyLabel: "Dense Storytelling Ink",
    tagline: "Intricate hand-drawn pen-and-ink worldbuilding packed with storytelling vignettes and wash color.",
    visualLanguage:
      "Richly detailed hand-drawn editorial comic illustration crafted with fine-nib black ink linework and transparent watercolor/marker washes, weaving layered urban landmarks, transit, expressive crowds, and narrative micro-scenes across crisp light Bristol paper.",
    lineworkAndShading:
      "Fine technical fountain-pen and crowquill black ink line art across every character, vehicle, and facade, paired with crisp ink hatching and delicate line weight detail",
    colorStrategy:
      "Bright editorial illustration board balanced with lively hand-tinted watercolor and marker washes — cobalt blue, terracotta, ochre, and vermilion accents",
    textureNotes:
      "Hand-tinted watercolor wash texture, fine black ink nib tooth on heavyweight illustration paper, zero synthetic 3D depth blur",
    typographyPairing: "classic_serif",
    avoidNotes: "glossy AI plastic highlights, dark muddy gradients, blurry backgrounds, generic 3D renders",
    swatchHexes: ["#F8FAFC", "#1E293B", "#2563EB", "#EA580C"],
    tierAccess: "free",
    enabled: true,
    featured: true,
    sortOrder: 5,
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
    sortOrder: 6,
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
    sortOrder: 7,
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
    sortOrder: 8,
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
    sortOrder: 9,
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
    sortOrder: 10,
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
    sortOrder: 11,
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
    sortOrder: 12,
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
    sortOrder: 13,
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
    sortOrder: 14,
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
    sortOrder: 15,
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

export const RELEASE_COVER_DIRECTIONS: IllustratedVisualDirection[] = [
  {
    id: "editorial-portrait-cover",
    name: "Editorial Portrait & Lighting",
    familyLabel: "Release Photography & Key Art",
    tagline: "Sculpted artist portraiture with dramatic studio key-light and clean streaming readability.",
    visualLanguage:
      "Iconic contemporary music album cover anchored in high-fashion editorial portraiture or silhouetted stage presence, balanced negative space, and atmospheric depth calibrated for Spotify, Apple Music, and vinyl pressings.",
    lineworkAndShading:
      "Cinematic three-point key and rim lighting, deep shadow falloff, crisp micro-contrast, and subtle optical lens bokeh",
    colorStrategy:
      "Controlled moody base harmonized with Artist DNA accent warmth or nocturnal cobalt highlights",
    textureNotes: "Medium-format 120 film grain, tactile matte sleeve finish, zero cheesy stock lens flares",
    typographyPairing: "editorial_bold",
    avoidNotes: "cartoon exaggeration, cluttered collages, synthetic plastic skin smoothing",
    swatchHexes: ["#0B0D12", "#E11D48", "#F59E0B", "#E2E8F0"],
    tierAccess: "free",
    enabled: true,
    featured: true,
    sortOrder: 1,
  },
  {
    id: "minimalist-sleeve-typo",
    name: "Minimalist Sleeve & Typography",
    familyLabel: "Architectural Sleeve Design",
    tagline: "Restrained Swiss grid geometry, bold symbol focal point, and gallery-grade negative space.",
    visualLanguage:
      "Modern minimalist record sleeve composition built around one unmistakable central emblem, brutalist architectural geometry, and generous breathing room engineered to look iconic at both 12-inch vinyl and 100px mobile thumbnail scale.",
    lineworkAndShading:
      "Precision hairline geometry, subtle paper emboss shadows, razor-clean shapes, and disciplined contrast",
    colorStrategy:
      "Monolithic bone cream, charcoal, or deep obsidian ground punctuated by one bold signature color field",
    textureNotes: "Heavyweight uncoated cotton cardstock tooth, subtle letterpress ink impression",
    typographyPairing: "editorial_bold",
    avoidNotes: "busy backgrounds, crowded characters, heavy drop-shadow clutter",
    swatchHexes: ["#F1EEE7", "#141416", "#FF1E1E", "#A1A1AA"],
    tierAccess: "free",
    enabled: true,
    featured: true,
    sortOrder: 2,
  },
  {
    id: "analog-35mm-film",
    name: "Analog 35mm Film Still",
    familyLabel: "Cinematic Narrative Still",
    tagline: "Late-night 35mm street realism, warm tungsten halation, and candid emotional storytelling.",
    visualLanguage:
      "Candid late-night 35mm cinema still capturing real atmospheric storytelling — wet asphalt reflections, neon bodega glow, moody passenger window framing, or intimate studio solitude.",
    lineworkAndShading:
      "Soft anamorphic highlight halation, rich crushed shadows, natural environmental haze, and candid framing",
    colorStrategy:
      "Warm sodium vapor amber against teal-slate midnight shadows and muted crimson tail-light accents",
    textureNotes: "Authentic Cinestill/Kodak 35mm film grain, subtle gate weave, organic light leaks",
    typographyPairing: "classic_serif",
    avoidNotes: "CGI plasticity, cartoon outlines, overly sterile studio lighting",
    swatchHexes: ["#0F172A", "#D97706", "#0D9488", "#F8FAFC"],
    tierAccess: "free",
    enabled: true,
    featured: true,
    sortOrder: 3,
  },
  {
    id: "sculptural-object-still-life",
    name: "Sculptural Symbol & Still Life",
    familyLabel: "Symbolic Object Cover",
    tagline: "One iconic metaphorical object lit like museum sculpture on a rich textural surface.",
    visualLanguage:
      "Conceptual still-life release cover placing a memorable narrative symbol — chrome tape deck, cracked ceramic crown, wilted rose in glass, suspended microphone, or heirloom artifact — at center stage.",
    lineworkAndShading:
      "Directional gallery spotlight, rich specular stone/metal reflections, grounded cast shadow",
    colorStrategy:
      "Muted mineral tones lifted by metallic gold, bronze, or deep crimson focal contrast",
    textureNotes: "Brushed steel, travertine marble, natural fabric drape, crisp fine-art print grain",
    typographyPairing: "classic_serif",
    avoidNotes: "cartoon mascots, floating text clutter, chaotic wallpaper patterns",
    swatchHexes: ["#18181B", "#B45309", "#DC2626", "#D6D3D1"],
    tierAccess: "free",
    enabled: true,
    featured: true,
    sortOrder: 4,
  },
  {
    id: "monochrome-noir-cover",
    name: "Noir Monochrome & Grain",
    familyLabel: "Silver Halide Classic",
    tagline: "Timeless black-and-white contrast, architectural shadow cuts, and poetic lyricist focus.",
    visualLanguage:
      "High-drama silver-gelatin monochrome cover composition inspired by classic jazz sleeves and austere contemporary rap albums, trading color noise for pure tonal tension.",
    lineworkAndShading:
      "Stark chiaroscuro contrast, deep velvet blacks, luminous silver highlights, sharp architectural framing",
    colorStrategy:
      "Pure obsidian black, archival bone paper white, and charcoal midtones (optional single red seal accent)",
    textureNotes: "Push-processed monochrome film grain, darkroom silver sheen",
    typographyPairing: "classic_serif",
    avoidNotes: "pastel gradients, noisy neon glow, flat muddy grays",
    swatchHexes: ["#09090B", "#27272A", "#E4E4E7", "#DC2626"],
    tierAccess: "free",
    enabled: true,
    featured: false,
    sortOrder: 5,
  },
  {
    id: "chrome-modern-pop",
    name: "Chrome & Modern R&B / Pop",
    familyLabel: "Liquid Light & Refraction",
    tagline: "Sculptural light refraction, frosted glass planes, and sleek contemporary DSP impact.",
    visualLanguage:
      "Forward-facing contemporary R&B, Afropop, and electronic cover aesthetic balancing translucent glass planes, iridescent dawn reflections, and sensual minimalism.",
    lineworkAndShading:
      "Prismatic caustic reflections, silky atmospheric gradients, clean modern depth of field",
    colorStrategy:
      "Deep twilight indigo, warm rose-gold horizon, and cool chrome silver reflections",
    textureNotes: "Frosted acrylic, water ripple refraction, pristine ultra-clean digital master polish",
    typographyPairing: "editorial_bold",
    avoidNotes: "rough grunge grime, comic-book borders, distressed paper tears",
    swatchHexes: ["#1E1B4B", "#FB7185", "#38BDF8", "#F8FAFC"],
    tierAccess: "pro",
    enabled: true,
    featured: false,
    sortOrder: 6,
  },
  {
    id: "tactile-mixtape-collage",
    name: "Tactile Mixed-Media Collage",
    familyLabel: "Zine & Print Craft",
    tagline: "Cut photographic fragments, archival tape strips, stamp marks, and mixtape energy.",
    visualLanguage:
      "Hands-on physical cut-and-paste release cover layering candid photography cutouts, distressed Xerox textures, handwritten annotation space, and street mixtape authenticity.",
    lineworkAndShading:
      "Hard torn-paper edges, subtle paper drop shadows, Risograph halftone ink overprints",
    colorStrategy:
      "Warm newsprint paper contrasted with bold black ink, caution amber, or vermilion spot ink",
    textureNotes: "Deckled paper edges, masking tape grain, subtle staple and fold imperfections",
    typographyPairing: "mono_street",
    avoidNotes: "sterile corporate gradients, glossy 3D renders",
    swatchHexes: ["#1C1917", "#F97316", "#F5F0E6", "#06B6D4"],
    tierAccess: "free",
    enabled: true,
    featured: false,
    sortOrder: 7,
  },
  {
    id: "inherit-artist-visual-identity",
    name: "Match Artist Visual Identity",
    familyLabel: "Artist DNA Signature",
    tagline: "Directly carries your approved Artist Visual Identity universe, palette, and art style.",
    visualLanguage:
      "Seamless continuation of the artist's approved KeedoHub Visual Identity — translating their signature color system, iconography, and illustrated or editorial world directly into cohesive release cover art.",
    lineworkAndShading:
      "Guided directly by the artist's approved Visual Identity spec and signature visual medium",
    colorStrategy: "Calibrated 1:1 to the artist's approved Artist DNA palette and theme mood",
    textureNotes: "Matched to the artist's approved surface, print, or illustrated craft rules",
    typographyPairing: "editorial_bold",
    avoidNotes: "off-brand palettes or visual clichés forbidden in Artist DNA",
    swatchHexes: ["#111116", "#FF1E1E", "#F59E0B", "#F1EEE7"],
    tierAccess: "free",
    enabled: true,
    featured: true,
    sortOrder: 8,
  },
];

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

export function resolveReleaseCoverDirections(
  adminOverrides?: Partial<IllustratedVisualDirection>[] | null
): IllustratedVisualDirection[] {
  const map = new Map<string, IllustratedVisualDirection>();
  for (const dir of RELEASE_COVER_DIRECTIONS) {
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
          swatchHexes:
            Array.isArray(ov.swatchHexes) && ov.swatchHexes.length > 0
              ? ov.swatchHexes
              : existing.swatchHexes,
        });
      }
    }
  }
  return Array.from(map.values()).sort((a, b) => a.sortOrder - b.sortOrder);
}

export function resolveAnyDirectionById(
  directionId?: string | null,
  adminOverrides?: Partial<IllustratedVisualDirection>[] | null
): IllustratedVisualDirection {
  const releaseDirs = resolveReleaseCoverDirections(adminOverrides);
  const identityDirs = resolveArtworkDirections(adminOverrides);
  const combined = [...releaseDirs, ...identityDirs];
  if (directionId) {
    const found = combined.find((d) => d.id === directionId);
    if (found) return found;
  }
  return releaseDirs[0] || identityDirs[0];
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

  const isLineArtDirection =
    /line[- ]?art|hand[- ]?inked|graphic[- ]?novel|underground-hip-hop|panorama|comic|zine/i.test(
      `${direction.id} ${direction.familyLabel} ${direction.lineworkAndShading}`
    );

  const posterFinishCue = /risograph/i.test(`${brief.mood} ${brief.customStyleNotes || ""}`)
    ? "RISOGRAPH PRESS REALISM: Simulate tactile two-to-four pass soy-ink risograph printing with subtle 1px plate misregistration, matte uncoated stock absorption, and crisp halftone screen density."
    : /vinyl sleeve/i.test(`${brief.mood} ${brief.customStyleNotes || ""}`)
    ? "MATTE VINYL SLEEVE REALISM: Grade tonal density like a printed 12-inch matte cardboard record sleeve with organic fiber warmth, honest ink black levels, and subtle handling patina — no digital glass glare."
    : "";

  const promptSections = [
    `Original illustrated ${
      artworkPurpose === "cover_artwork" ? "music cover artwork" : artworkPurpose === "artist_visual" ? "artist key visual" : "promotional campaign artwork"
    } (${aspectRatio}) for "${releaseTitle}" by ${artistName}.`,
    `ARTIST & GENRE GROUNDING: ${artistContextSummary}.`,
    `RELEASE NARRATIVE: ${releaseContextSummary}.`,
    `CREATIVE BRIEF: ${briefSummary}.`,
    `ART DIRECTION SPEC: ${styleSummary}.`,
    isLineArtDirection
      ? "AUTHENTIC HAND-DRAWN INK CRAFT: Render unmistakable human-drawn black pen, crowquill, and dry-brush ink line art with varied contour pressure, crisp crosshatching in shadow recesses, detailed fabric creases and architectural perspective, and flat or cel print-poster color blocks on tactile cold-press paper — zero synthetic AI airbrushing, zero waxy skin smoothing, zero plastic 3D CGI rendering."
      : "ANALOG POSTER & SLEEVE REALISM: Composite tonal contrast, shadow depth, and surface grain like an art-directed Photoshop record sleeve prepared for physical press printing — honest matte ink density, natural paper/film texture, and zero synthetic plastic gloss.",
    posterFinishCue,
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
        | "BILLING_EXHAUSTED"
        | "MODEL_UNAVAILABLE"
        | "PROVIDER_AUTH_FAILED"
        | "PROVIDER_UNAVAILABLE"
        | "INVALID_REQUEST"
        | "SAFETY_REFUSAL"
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
