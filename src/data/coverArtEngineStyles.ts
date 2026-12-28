export type CoverMediumFilter = "all" | "photo-composite" | "cartoon";

export type CoverGenreFilter =
  | "all"
  | "afrobeats"
  | "rnb-soul"
  | "hip-hop"
  | "gospel";

export type CoverTitleLayout =
  | "golden-script-bottom"
  | "crimson-vertical-left"
  | "paper-script-condensed"
  | "sunset-wordmark-top"
  | "flatlay-red-script"
  | "architectural-split-pop"
  | "double-exposure-card"
  | "sky-condensed-back"
  | "gospel-script-corner"
  | "magenta-halo-script"
  | "cartoon-vintage-banner"
  | "cartoon-vinyl-minimal"
  | "cartoon-anime-neon"
  | "cartoon-comic-burst"
  | "cartoon-grime-obsidian"
  | "cartoon-clay-cozy"
  | "cartoon-chibi-bubble"
  | "cartoon-psychedelic-arch"
  | "cartoon-zine-stamp"
  | "cartoon-lofi-window"
  | "cartoon-trio-marquee"
  | "cartoon-biohazard-warning"
  | "cartoon-fisheye-stencil"
  | "cartoon-jet-sky-block"
  | "cartoon-cosmic-chrome"
  | "cartoon-lounge-bold"
  | "cartoon-block-sunset"
  | "cartoon-lyric-pain"
  | "cartoon-bag-chase"
  | "cartoon-booth-duo"
  | "cartoon-emblem-smoke"
  | "cartoon-charcoal-throne"
  | "cartoon-ink-halo-bust"
  | "cartoon-charcoal-wings"
  | "cartoon-ink-grand-piano"
  | "cartoon-charcoal-mirror";

export interface CoverArtEngineStyle {
  id: string;
  name: string;
  medium: Exclude<CoverMediumFilter, "all">;
  family: string;
  tagline: string;
  artistUseCase: string;
  creativeDirectionId: string;
  imageUrl: string;
  genres: Array<Exclude<CoverGenreFilter, "all">>;
  genreLabels: string[];
  swatchHexes: [string, string, string, string];
  layout: CoverTitleLayout;
  defaultTitle: string;
  defaultArtist: string;
  defaultCredit: string;
  showAdvisoryByDefault: boolean;
  showOutNowByDefault?: boolean;
  lightingSetup: string;
  compositingTechniques: string[];
  textureStack: string;
  typographySpec: string;
  exportSpecs: string[];
  artDirectionPrompt: string;
}

export const COVER_ART_ENGINE_STYLES: CoverArtEngineStyle[] = [
  // ── 10 PHOTO-COMPOSITE & EDITORIAL COVER ART STYLES ──────────────────────────
  {
    id: "golden-aura-portrait",
    name: "Golden Aura & Backlit Mist",
    medium: "photo-composite",
    family: "Backlit Portrait Composite",
    tagline:
      "Warm glowing window backlight, dark atmospheric mist, calm reflective water plane, and glowing golden script centerpiece.",
    artistUseCase: "Lead R&B / Afrobeats single reveal & nocturnal Spotify Canvas suite",
    creativeDirectionId: "editorial_portrait",
    imageUrl: "/artwork-styles/golden-aura.jpg",
    genres: ["afrobeats", "rnb-soul", "gospel"],
    genreLabels: ["Afrobeats", "R&B / Soul", "Gospel"],
    swatchHexes: ["#0B0704", "#F59E0B", "#B45309", "#FEF3C7"],
    layout: "golden-script-bottom",
    defaultTitle: "Aura",
    defaultArtist: "Kofi Sol",
    defaultCredit: "PRODUCED BY KEEDOHUB STUDIO",
    showAdvisoryByDefault: false,
    showOutNowByDefault: true,
    lightingSetup:
      "Strong warm tungsten backlight (2800K) through arched practical window with feathered edge rim across cheekbones and braids.",
    compositingTechniques: [
      "Backlit window glow & volumetric god-rays",
      "Layered smoke/mist blending (Screen mode)",
      "Calm horizontal water mirror reflection",
      "Metallic amber-gold gradient & outer bloom on script title",
    ],
    textureStack: "Subtle bronze cinema grain + delicate halation glow on specular highlights.",
    typographySpec:
      "Flowing brush-script centerpiece rendered in metallic gold with subtle drop shadow, paired with wide-tracked uppercase micro credits and minimal player icon bar.",
    exportSpecs: ["3000×3000 DSP Cover", "1080×1920 Canvas/Story", "1080×1350 Promo Card"],
    artDirectionPrompt:
      "Side-profile Black music artist bathed in golden-amber backlight from an arched window, dark bronze mist, calm water reflection below, moody high-contrast R&B/Afrobeats sleeve framing, leave bottom center clear for metallic gold script typography.",
  },
  {
    id: "crimson-motion-editorial",
    name: "Crimson Motion-Blur Editorial",
    medium: "photo-composite",
    family: "Editorial Shutter-Drag",
    tagline:
      "Deep velvet crimson studio backdrop, expressive close-up with symbolic floral prop, horizontal shutter-blur ghosting, and tall edge typography.",
    artistUseCase: "High-drama comeback single & vertical editorial DSP campaign",
    creativeDirectionId: "noir_silhouette",
    imageUrl: "/artwork-styles/crimson-motion.jpg",
    genres: ["rnb-soul", "hip-hop", "afrobeats"],
    genreLabels: ["R&B / Soul", "Hip-Hop", "Afrobeats"],
    swatchHexes: ["#110305", "#991B1B", "#DC2626", "#F8FAFC"],
    layout: "crimson-vertical-left",
    defaultTitle: "CRAVE",
    defaultArtist: "Dami Rey",
    defaultCredit: "SINGLE RELEASE",
    showAdvisoryByDefault: true,
    lightingSetup:
      "Tight beauty dish key from 45° camera right with deep shadow falloff into rich velvet crimson backdrop.",
    compositingTechniques: [
      "Duplicate subject layer with directional horizontal motion blur (35–55px)",
      "Selective mask restoring crisp sharp eyes and flower petals",
      "Deep matte black border framing with subtle red color grading",
      "Rotated tall condensed display title anchoring left vertical rail",
    ],
    textureStack: "Medium-format 120 film grain, subtle vignette, crisp velvet fabric micro-contrast.",
    typographySpec:
      "Ultra-tall condensed uppercase display title rotated vertically on left edge in clean bone white, balanced by micro uppercase artist credit and Parental Advisory mark.",
    exportSpecs: ["3000×3000 DSP Cover", "1080×1920 Visualizer", "1920×1080 YouTube Art"],
    artDirectionPrompt:
      "Editorial portrait of artist holding a single crisp white flower against deep velvet crimson drape, artistic horizontal shutter motion blur trailing behind the face, moody shadow contrast, left edge space reserved for vertical condensed white title typography.",
  },
  {
    id: "paper-grain-grayscale",
    name: "Archival Grain Side-Profile",
    medium: "photo-composite",
    family: "Minimalist Textured Sleeve",
    tagline:
      "Stark off-white textured stone paper, high-contrast desaturated side profile cutout, paired with handwritten script and condensed black title.",
    artistUseCase: "Introspective rap / soul EP sleeve & limited vinyl press",
    creativeDirectionId: "monochrome_cut",
    imageUrl: "/artwork-styles/paper-grain.jpg",
    genres: ["hip-hop", "rnb-soul"],
    genreLabels: ["Hip-Hop", "R&B / Soul"],
    swatchHexes: ["#EFECE6", "#18181B", "#52525B", "#A1A1AA"],
    layout: "paper-script-condensed",
    defaultTitle: "WRONG GIRL",
    defaultArtist: "Kabin",
    defaultCredit: "ALL DREAMS ARE VALID",
    showAdvisoryByDefault: true,
    lightingSetup:
      "Clean directional softbox key sculpting side-profile jaw and denim jacket folds for easy background separation.",
    compositingTechniques: [
      "Hair-refined subject cutout placed bottom center",
      "Selective monochrome grade + crushed shadows + denim clarity boost",
      "Seamless archival cotton paper & speckle grain overlay (Multiply)",
      "Red/black accent contrast pairing raw script name over bold condensed title",
    ],
    textureStack: "Heavy authentic paper dust specks, 35mm monochrome grain, uncoated sleeve tooth.",
    typographySpec:
      "Intimate calligraphic artist name centered above a stacked bold condensed black display title; tiny tracked producer credit anchored top and bottom left.",
    exportSpecs: ["3000×3000 DSP Cover", "1080×1350 Out Now Card", "3000×3000 Vinyl Mockup"],
    artDirectionPrompt:
      "Minimalist indie hip-hop sleeve, stark textured off-white stone paper background with heavy film grain, desaturated charcoal B&W side-profile artist looking down in denim jacket anchored bottom center, vast clean upper negative space for script + condensed black typography.",
  },
  {
    id: "sunset-horizon-hero",
    name: "Sunset Fire-Sky Hero",
    medium: "photo-composite",
    family: "Cinematic Hero Composite",
    tagline:
      "Blazing orange-coral sunset horizon, low-angle sunglasses attitude portrait emerging from the lower third, and bold mirrored white wordmark above.",
    artistUseCase: "Summer anthem rollout, tour announcement & festival key art",
    creativeDirectionId: "street_heat",
    imageUrl: "/artwork-styles/sunset-hero.jpg",
    genres: ["afrobeats", "hip-hop"],
    genreLabels: ["Afrobeats", "Hip-Hop"],
    swatchHexes: ["#1C0A05", "#EA580C", "#FB923C", "#FEF3C7"],
    layout: "sunset-wordmark-top",
    defaultTitle: "SOS",
    defaultArtist: "Dicekid",
    defaultCredit: "SON OF SOUNDS",
    showAdvisoryByDefault: true,
    lightingSetup:
      "Warm golden rim light matching the sunset horizon behind the shoulders plus crisp front bounce fill on skin and jewelry.",
    compositingTechniques: [
      "Replaced fiery cloud sky gradient with feathered smoke plumes",
      "Warm orange color cast wrapped cleanly around subject edges (Light Wrap)",
      "Dark lower vignette grounding the artist credit & advisory badge",
      "Oversized clean white display wordmark anchored in upper sky pocket",
    ],
    textureStack: "Fine Kodak Portra warmth, soft atmospheric haze, gentle bloom around horizon sun.",
    typographySpec:
      "Monumental bold display wordmark centered across the bright upper sky, anchored by clean wide-tracked white uppercase artist credit across the shadowed chest.",
    exportSpecs: ["3000×3000 DSP Cover", "1080×1920 Reel Cover", "1500×500 Artist Header"],
    artDirectionPrompt:
      "Afrobeats street-pop single cover, fiery orange and coral sunset desert sky with subtle smoke plumes, low-angle artist peeking over dark sunglasses in crimson top, warm rim light, expansive upper sky left clean for bold white display wordmark.",
  },
  {
    id: "studio-flatlay-accents",
    name: "Clean Studio Flat-Lay & Red Accents",
    medium: "photo-composite",
    family: "Botanical Cutout Collage",
    tagline:
      "Crisp light-grey matte studio ground, artist portrait entering from left edge, vivid red roses, floating monarch butterflies, and brush-script title.",
    artistUseCase: "Romantic Afropop / R&B single & floral lyric carousel",
    creativeDirectionId: "floral_collage",
    imageUrl: "/artwork-styles/flatlay-red.jpg",
    genres: ["afrobeats", "rnb-soul"],
    genreLabels: ["Afrobeats", "R&B / Soul"],
    swatchHexes: ["#E5E7EB", "#DC2626", "#111827", "#7F1D1D"],
    layout: "flatlay-red-script",
    defaultTitle: "Kilode",
    defaultArtist: "Ayonee",
    defaultCredit: "OFFICIAL SINGLE",
    showAdvisoryByDefault: false,
    lightingSetup:
      "Bright diffused commercial studio daylight keeping neutral cool-grey canvas razor clean while skin tones stay radiant.",
    compositingTechniques: [
      "Side-entry artist portrait masked cleanly to left border",
      "High-contrast crimson rose cluster grounded with soft directional contact shadow",
      "3 staggered red monarch butterflies with subtle depth blur & wing shadows",
      "Vibrant crimson brush-script title balanced diagonally across open negative space",
    ],
    textureStack: "Clean matte editorial paper finish with razor-crisp commercial clarity.",
    typographySpec:
      "Bold red calligraphic brush-script single title tilted subtly in open center space, grounded by heavy black uppercase artist stamp along the lower margin.",
    exportSpecs: ["3000×3000 DSP Cover", "1080×1350 Promo Card", "1080×1920 Story Teaser"],
    artDirectionPrompt:
      "Clean light cool-grey matte studio backdrop, sideways Black female artist profile entering from left edge in denim, lush deep red roses in bottom-right corner, three vivid red monarch butterflies floating in center air, wide empty middle reserved for bold red brush-script title.",
  },
  {
    id: "architectural-pop-stacked",
    name: "Architectural Set & Split-Type Pop",
    medium: "photo-composite",
    family: "Commercial Studio Pop",
    tagline:
      "Sleek white futuristic curved studio pod, seated artist in vivid pop-orange wardrobe over all-white, and oversized split retro display typography.",
    artistUseCase: "High-fashion crossover drop & playlist editorial pitch",
    creativeDirectionId: "studio_minimal",
    imageUrl: "/artwork-styles/architectural-pop.jpg",
    genres: ["afrobeats", "hip-hop"],
    genreLabels: ["Afrobeats", "Hip-Hop"],
    swatchHexes: ["#F8FAFC", "#EA580C", "#18181B", "#CBD5E1"],
    layout: "architectural-split-pop",
    defaultTitle: "Currency",
    defaultArtist: "Mulla Milly",
    defaultCredit: "PROD. KEEDOHUB",
    showAdvisoryByDefault: false,
    lightingSetup:
      "Wrap-around bright white cyclorama lighting with crisp glossy floor reflections and clean color separation on orange tailoring.",
    compositingTechniques: [
      "Bright architectural curved tunnel depth matching floor perspective",
      "Subtle white floor reflection preserved directly under sneakers",
      "Wardrobe color-pop grade locking burnt orange directly to display headline hue",
      "Oversized stacked serif/retro display title arching over the seated silhouette",
    ],
    textureStack: "Ultra-clean high-fashion magazine gloss, zero muddy grunge, balanced highlight rolloff.",
    typographySpec:
      "Large stacked retro display title split across two playful lines in exact wardrobe orange, paired with crisp black calligraphic signature name and tiny mono producer credit.",
    exportSpecs: ["3000×3000 DSP Cover", "1080×1920 Spotify Canvas", "1080×1350 Carousel Cover"],
    artDirectionPrompt:
      "Bright white futuristic curved tunnel studio set with reflective floor, stylish artist seated lower center wearing bold burnt-orange jacket and crisp white trousers, huge bright empty upper arch reserved for oversized stacked orange retro display typography.",
  },
  {
    id: "double-exposure-poster",
    name: "Double-Exposure Poster Card",
    medium: "photo-composite",
    family: "Archival Gallery Edition",
    tagline:
      "Matte pitch-black outer margin framing a textured warm cream sleeve card, monochrome double-exposure portrait, and raw black ink signature.",
    artistUseCase: "Deluxe album re-issue, acoustic anthology & collector vinyl",
    creativeDirectionId: "double_exposure",
    imageUrl: "/artwork-styles/double-exposure.jpg",
    genres: ["rnb-soul", "hip-hop", "afrobeats"],
    genreLabels: ["R&B / Soul", "Hip-Hop", "Afrobeats"],
    swatchHexes: ["#08080A", "#F1ECE2", "#27272A", "#71717A"],
    layout: "double-exposure-card",
    defaultTitle: "Midnight Notes",
    defaultArtist: "Sade Ade",
    defaultCredit: "ARCHIVE EDITION · 01",
    showAdvisoryByDefault: false,
    lightingSetup:
      "Even, sculptural studio beauty lighting captured separately for front gaze and exact 90° profile silhouette.",
    compositingTechniques: [
      "Front portrait & side-profile blended smoothly via Luminosity / Soft Light mask",
      "Centered archival cream textured poster card floated inside deep black border",
      "Warm platinum-silver monochrome tonal curve across skin highlights",
      "Raw handwritten ink title resting cleanly inside the bottom cream margin",
    ],
    textureStack: "Heavy cotton archival cardstock tooth, whisper-fine silver halide film grain.",
    typographySpec:
      "Organic hand-written black ink script title anchored cleanly on the lower cream paper border with whisper-small edition number.",
    exportSpecs: ["3000×3000 DSP Cover", "3000×3000 Vinyl Gatefold", "1080×1350 Editorial Post"],
    artDirectionPrompt:
      "Pure matte black outer border framing a centered textured warm cream square archival card, seamless studio monochrome double-exposure portrait showing front gaze and soft side-profile silhouette behind, blank cream lower margin reserved for raw black ink signature title.",
  },
  {
    id: "cloud-botanical-composite",
    name: "Sky Composite & Foreground Flora",
    medium: "photo-composite",
    family: "Atmospheric Street Narrative",
    tagline:
      "Overcast steel-blue cloud sky, solitary back-view silhouette in bomber jacket, blurred bright yellow sunflower foreground, and tall condensed stacked type.",
    artistUseCase: "Storytelling rap tape & reflective album opener artwork",
    creativeDirectionId: "horizon_drift",
    imageUrl: "/artwork-styles/cloud-sunflowers.jpg",
    genres: ["hip-hop", "afrobeats", "rnb-soul"],
    genreLabels: ["Hip-Hop", "Afrobeats", "R&B / Soul"],
    swatchHexes: ["#1E293B", "#64748B", "#EAB308", "#F8FAFC"],
    layout: "sky-condensed-back",
    defaultTitle: "OWONIKOKO",
    defaultArtist: "Zag",
    defaultCredit: "MIXED BY KEEDOHUB",
    showAdvisoryByDefault: true,
    lightingSetup:
      "Diffuse overcast daylight matching back-view jacket texture with warm bounce edge from sunlit yellow flora.",
    compositingTechniques: [
      "Dramatic overcast cloud sky replacement matched to horizon contrast",
      "Blurred foreground sunflower blossoms (Gaussian lens blur 10–16px) framing lower edge",
      "Back-view artist masked naturally into depth plane between sky and petals",
      "Tall condensed white/charcoal stacked title tucked cleanly behind shoulders",
    ],
    textureStack: "Authentic cool slate film grain, subtle atmospheric mist fading distant horizon.",
    typographySpec:
      "Tightly stacked ultra-condensed display title placed right behind the artist silhouette, crowned by a flowing delicate script artist name in crisp white.",
    exportSpecs: ["3000×3000 DSP Cover", "1080×1920 Reel Cover", "1920×1080 Banner"],
    artDirectionPrompt:
      "Moody overcast steel-blue cloudy sky with subtle film grain, solitary artist seen from behind in black bomber jacket and cap facing horizon, soft out-of-focus golden yellow sunflower field across bottom foreground, clean upper sky for tall condensed stacked typography.",
  },
  {
    id: "gospel-cinematic-story",
    name: "Cinematic Sky Narrative Composite",
    medium: "photo-composite",
    family: "Symbolic Landscape Story",
    tagline:
      "Sweeping cyan morning sky, lush emerald rolling hills, distant symbolic red-draped figure, contemplative foreground artist, and bold brush-script title.",
    artistUseCase: "Worship / acoustic testimony release & YouTube lyric backdrop",
    creativeDirectionId: "sacred_horizon",
    imageUrl: "/artwork-styles/gospel-story.jpg",
    genres: ["gospel", "rnb-soul"],
    genreLabels: ["Gospel", "R&B / Soul"],
    swatchHexes: ["#0284C7", "#15803D", "#DC2626", "#F8FAFC"],
    layout: "gospel-script-corner",
    defaultTitle: "Walk Away",
    defaultArtist: "Julius Smith",
    defaultCredit: "ACOUSTIC SESSION",
    showAdvisoryByDefault: false,
    lightingSetup:
      "Golden morning directional sunlight raking across rolling hills while sky radiates crisp uplifting cyan-white backlight.",
    compositingTechniques: [
      "Multi-layer matte painting blending foreground meadow, valley depth, and radiant sky",
      "Symbolic focal point color-isolated in vivid crimson to anchor eye movement",
      "Atmospheric aerial haze separating foreground guitar/artist from distant hillside",
      "Crisp white brush-script title anchored safely in lower-right shaded grass corner",
    ],
    textureStack: "Clean cinematic landscape grade with soft morning bloom and zero harsh grime.",
    typographySpec:
      "Dynamic stacked white brush-script release title paired with clean tracked uppercase artist name tucked neatly in the lower-right safe quadrant.",
    exportSpecs: ["3000×3000 DSP Cover", "1920×1080 Lyric Video BG", "1080×1920 Story Card"],
    artDirectionPrompt:
      "Uplifting gospel/soul album cover photo-composite, sweeping cyan-blue morning sky over lush emerald rolling hills, artist seated peacefully in lower-left foreground with acoustic guitar looking toward a distant crimson-draped focal point, clear bottom-right space for white brush-script title.",
  },
  {
    id: "magenta-halo-script",
    name: "Lush Floral Magenta Studio Glow",
    medium: "photo-composite",
    family: "Radiant Halo Portrait",
    tagline:
      "Dreamy magenta-rose backlit studio haze, floating white petals, poised seated artist in satin rose, and sweeping brush-script soaring behind the halo.",
    artistUseCase: "Soulful vocal showcase, live session single & holiday release",
    creativeDirectionId: "velvet_halo",
    imageUrl: "/artwork-styles/magenta-glow.jpg",
    genres: ["gospel", "rnb-soul", "afrobeats"],
    genreLabels: ["Gospel", "R&B / Soul", "Afrobeats"],
    swatchHexes: ["#4A044E", "#DB2777", "#F472B6", "#FDF2F8"],
    layout: "magenta-halo-script",
    defaultTitle: "IYE (Life)",
    defaultArtist: "Blessing Ade",
    defaultCredit: "LIVE WORSHIP SINGLE",
    showAdvisoryByDefault: false,
    lightingSetup:
      "Large diffused softbox overhead + central magenta-white backlight halo flaring behind hair contour for effortless separation.",
    compositingTechniques: [
      "Layered magenta-to-violet atmospheric haze gradient",
      "Central radiant backlight bloom softening shoulder contours",
      "Depth-layered floating white petals (near blurred, mid sharp)",
      "Sweeping translucent white brush-script floating directly behind/above crown",
    ],
    textureStack: "Dreamy soft-focus Orton glow, satin highlight sheen, clean editorial skin grading.",
    typographySpec:
      "Expressive soaring handwritten brush-script title spanning the upper luminous halo, balanced by wide-tracked crisp uppercase artist credit centered at bottom.",
    exportSpecs: ["3000×3000 DSP Cover", "1080×1920 Reel Cover", "1080×1350 Release Card"],
    artDirectionPrompt:
      "Dreamy lush magenta-rose to violet backlit studio haze with soft floating white flower petals, poised young Black female singer seated gracefully center in satin rose-pink attire, clean expansive glowing upper backdrop for white brush-script title typography.",
  },

  // ── 16 HAND-DRAWN LINE-ART & CARTOON ILLUSTRATION STYLES ─────────────────────
  {
    id: "cartoon-rubber-hose",
    name: "1930s Rubber-Hose Ink",
    medium: "cartoon",
    family: "Vintage Pen-and-Ink Cartoon",
    tagline:
      "Hand-inked pie-eyed vintage mascot with flexible noodle limbs, white gloves, varsity jacket, and halftone sunburst drawing.",
    artistUseCase: "Upbeat Afrobeats / bounce single & merch-ready mascot identity",
    creativeDirectionId: "ink_linework",
    imageUrl: "/artwork-styles/cartoon-rubber-hose.jpg",
    genres: ["afrobeats", "hip-hop"],
    genreLabels: ["Afrobeats", "Hip-Hop"],
    swatchHexes: ["#F5EAD6", "#C2410C", "#18181B", "#EAB308"],
    layout: "cartoon-vintage-banner",
    defaultTitle: "BOUNCE!",
    defaultArtist: "Kido Slim",
    defaultCredit: "MONO EDITION · VOL. 01",
    showAdvisoryByDefault: false,
    lightingSetup:
      "Flat retro ink spot-fill anchored with bold black brush contours and vintage screenprint dot shadows.",
    compositingTechniques: [
      "Variable-weight nib-pen outlines with classic curved limb gestures",
      "Modern streetwear styling rendered purely in comic pen hatching",
      "Radiating vermilion-and-cream sunburst backdrop with halftone dots",
      "Archival edge wear & vintage cream paper tooth",
    ],
    textureStack: "Vintage screenprint halftone dots, cold-press cream paper tooth, ink bleed.",
    typographySpec:
      "Heavy condensed ink-black marquee title over the top cream margin paired with tiny vintage catalog label credits.",
    exportSpecs: ["3000×3000 DSP Cover", "Merch Tee Vector", "1080×1920 Animated Loop"],
    artDirectionPrompt:
      "Hand-drawn 1930s rubber-hose pen-and-ink cartoon album cover, pie-eyed Black musician mascot in varsity jacket holding vintage mic on cream and vermilion sunburst halftone paper, zero 3D render, open upper margin for black retro ink title.",
  },
  {
    id: "cartoon-vinyl-toy",
    name: "Street Sketchbook Line Art",
    medium: "cartoon",
    family: "Fineliner Street Illustration",
    tagline:
      "Authentic nib-pen and India ink character drawing in puffer jacket & bucket hat over crisp hand-drawn Lagos street backdrop with muted watercolor.",
    artistUseCase: "Afropop street anthem, artist avatar & tour tee illustration",
    creativeDirectionId: "afro_zest_ink",
    imageUrl: "/artwork-styles/cartoon-vinyl-toy.jpg",
    genres: ["hip-hop", "afrobeats", "rnb-soul"],
    genreLabels: ["Hip-Hop", "Afrobeats", "R&B / Soul"],
    swatchHexes: ["#F5F0E6", "#18181B", "#C26D53", "#64748B"],
    layout: "cartoon-vinyl-minimal",
    defaultTitle: "STREET SOUND",
    defaultArtist: "Tayo Luxe",
    defaultCredit: "INK EDITION · SINGLE",
    showAdvisoryByDefault: false,
    showOutNowByDefault: true,
    lightingSetup:
      "Flat daylight wash defined entirely by dense hand-inked crosshatching on jacket baffles, brick walls, and sneakers.",
    compositingTechniques: [
      "Crisp India nib-pen character contours with fine parallel ink hatching",
      "Hand-drawn neighborhood storefront & powerline background in perspective",
      "Light muted slate & terracotta watercolor spot washes on cream paper",
      "Open slate sky pocket framing bold black display wordmark cleanly",
    ],
    textureStack: "Heavy cold-press sketchbook paper tooth, raw waterproof India ink linework.",
    typographySpec:
      "Clean ink-black wide display title hovering in the soft upper slate-wash cloud pocket above the character hat.",
    exportSpecs: ["3000×3000 DSP Cover", "Tour Merch Print", "1080×1350 Drop Teaser"],
    artDirectionPrompt:
      "Authentic hand-drawn pen-and-ink comic illustration album cover on warm cream sketchbook paper, stylized Afrobeats streetwear artist in quilted puffer jacket, bucket hat, and sneakers holding mic against hand-inked neighborhood streets, light muted watercolor wash, zero CGI.",
  },
  {
    id: "cartoon-90s-anime",
    name: "90s OVA Hand-Inked Line Art",
    medium: "cartoon",
    family: "G-Pen Animation Drawing",
    tagline:
      "Authentic G-pen & pencil animation drawing on a rainy city rooftop skyline with cassette prop, crosshatched buildings, and flat cel watercolor.",
    artistUseCase: "Late-night R&B / Lo-Fi tape & anime-inspired music visualizer",
    creativeDirectionId: "midnight_sketch",
    imageUrl: "/artwork-styles/cartoon-90s-anime.jpg",
    genres: ["rnb-soul", "hip-hop", "afrobeats"],
    genreLabels: ["R&B / Soul", "Hip-Hop", "Afrobeats"],
    swatchHexes: ["#3C4879", "#885B94", "#18181B", "#F8FAFC"],
    layout: "cartoon-anime-neon",
    defaultTitle: "NEON RAIN",
    defaultArtist: "Naya V",
    defaultCredit: "SIDE A · TWILIGHT TAPE",
    showAdvisoryByDefault: false,
    lightingSetup:
      "Hand-drawn matte twilight watercolor sky framing crisp inked denim creases and warm rooftop window washes.",
    compositingTechniques: [
      "Crisp hand-drawn G-pen character linework with tactile pencil construction",
      "Architectural pen hatching across rooftop pipes, fencing, and skyline buildings",
      "Fine slanted rain strokes drawn lightly across twilight violet paper",
      "Sharp hard-edged cel ink title floating in clean open upper sky",
    ],
    textureStack: "Matte 90s animation production paper tooth + crisp archival ink linework.",
    typographySpec:
      "Clean white sharp-edged display title with deep indigo ink offset shadow hovering cleanly across the open twilight sky.",
    exportSpecs: ["3000×3000 DSP Cover", "1920×1080 YouTube Visual", "1080×1920 Canvas"],
    artDirectionPrompt:
      "Authentic 1990s hand-inked anime production G-pen and pencil line-art album cover on matte paper, braided Black female artist with headphones holding cassette on rainy city rooftop overlooking crosshatched skyline, flat twilight watercolor wash, zero blurry glow.",
  },
  {
    id: "cartoon-pop-comic",
    name: "Pop-Comic & Ben-Day Ink",
    medium: "cartoon",
    family: "Comic Book Brush-Ink",
    tagline:
      "Heavy weighted comic brush-ink outlines, radial hand-drawn speed lines, electric CMYK ink blocking, and crisp vintage Ben-Day halftone dots.",
    artistUseCase: "High-energy punk/rap single, tour poster & viral release flyer",
    creativeDirectionId: "bold_print",
    imageUrl: "/artwork-styles/cartoon-pop-comic.jpg",
    genres: ["hip-hop", "afrobeats"],
    genreLabels: ["Hip-Hop", "Afrobeats"],
    swatchHexes: ["#FACC15", "#EC4899", "#06B6D4", "#09090B"],
    layout: "cartoon-comic-burst",
    defaultTitle: "LOUDER!",
    defaultArtist: "Zera",
    defaultCredit: "ISSUE #04 · SINGLE",
    showAdvisoryByDefault: true,
    lightingSetup:
      "Hard graphic comic brush-ink shadows blocked flat in deep India ink with pure CMYK newsprint primaries.",
    compositingTechniques: [
      "Heavy weighted black brush-ink contours with expressive inked sweat & facial lines",
      "Hand-drawn radial speed-line bursts radiating from microphone",
      "CMYK pop-art color separation layered with Ben-Day halftone screens",
      "Bold tilted comic masthead box anchored cleanly in upper-left corner",
    ],
    textureStack: "Crisp vintage comic newsprint ink texture with offset registration accents.",
    typographySpec:
      "Slanted heavy condensed comic display title framed in solid black-and-white hard drop shadow for maximum streaming-thumbnail punch.",
    exportSpecs: ["3000×3000 DSP Cover", "Poster & Merch Print", "1080×1350 Reveal Card"],
    artDirectionPrompt:
      "Hand-inked pop-art comic single cover, stylized punk/hip-hop singer shouting into mic with hand-drawn radial speed lines, heavy brush ink outlines, CMYK halftone newsprint blocking, zero 3D AI gloss, open top-left space for comic masthead.",
  },
  {
    id: "cartoon-grime-drip",
    name: "Raw Sumi-Ink Street Portrait",
    medium: "cartoon",
    family: "Brush-Ink & Crosshatch",
    tagline:
      "Raw black sumi brush-pen & fineliner portrait on dark charcoal paper with dense nib crosshatching and screenprint lime-violet spot ink.",
    artistUseCase: "Underground drill / grime single & dark streetwear capsule cover",
    creativeDirectionId: "street_ink",
    imageUrl: "/artwork-styles/cartoon-grime-drip.jpg",
    genres: ["hip-hop", "afrobeats"],
    genreLabels: ["Hip-Hop", "Afrobeats"],
    swatchHexes: ["#18181B", "#84CC16", "#A855F7", "#F8FAFC"],
    layout: "cartoon-grime-obsidian",
    defaultTitle: "SLIME TALK",
    defaultArtist: "Jaxx",
    defaultCredit: "EXPLICIT SINGLE",
    showAdvisoryByDefault: true,
    lightingSetup:
      "Stark high-contrast ink crosshatching carved out against charcoal tooth paper with raw acid-lime spot highlights.",
    compositingTechniques: [
      "Hand-drawn sumi brush-pen & dense crosshatch shading across cheekbones and jacket",
      "Jagged organic brush-ink drips trailing naturally below collar & chain",
      "Flat raw screenprint lime & violet spot ink strokes without digital airbrushing",
      "Crisp hard-edged offset title floating cleanly over matte dark upper canvas",
    ],
    textureStack: "Matte dark charcoal rag paper tooth + crisp screenprint ink contrast.",
    typographySpec:
      "Heavy condensed uppercase title in stark white with razor-sharp lime ink offset drop shadow hovering over dark upper paper.",
    exportSpecs: ["3000×3000 DSP Cover", "1080×1920 Visualizer", "Sticker & Avatar Pack"],
    artDirectionPrompt:
      "Raw hand-drawn sumi brush-pen and fineliner grime hip-hop portrait on matte dark charcoal paper, artist in rectangular sunglasses and chain with dense black-and-white crosshatching, raw flat lime and violet spot ink, zero AI gradient sheen.",
  },
  {
    id: "cartoon-claymation",
    name: "Hand-Inked Acoustic Storybook",
    medium: "cartoon",
    family: "Pen & Watercolor Illustration",
    tagline:
      "Expressive dip-pen and muted watercolor drawing of an acoustic session with boombox, mic stand, and vinyl walls framed on textured paper.",
    artistUseCase: "Unplugged EP, acoustic folk/soul release & heartfelt songwriter tape",
    creativeDirectionId: "folk_story",
    imageUrl: "/artwork-styles/cartoon-claymation.jpg",
    genres: ["rnb-soul", "gospel", "afrobeats"],
    genreLabels: ["R&B / Soul", "Gospel", "Afrobeats"],
    swatchHexes: ["#F5F0E6", "#18181B", "#B45309", "#0F766E"],
    layout: "cartoon-clay-cozy",
    defaultTitle: "Home Made",
    defaultArtist: "Benji Cole",
    defaultCredit: "UNPLUGGED SESSIONS",
    showAdvisoryByDefault: false,
    lightingSetup:
      "Warm hand-painted desk lamp watercolor wash balanced by fine parallel pen hatching across wood floors and posters.",
    compositingTechniques: [
      "Broken dip-pen contour lines framing acoustic guitar, sleeping cat & tape boombox",
      "Muted flat ochre, slate-blue, and burnt sienna watercolor spot fills",
      "Hand-drawn ink frame border separating art from generous cream header paper",
      "Editorial ink-black serif title centered cleanly in upper paper margin",
    ],
    textureStack: "Authentic cold-press cotton sketchbook tooth with ink splatter dots.",
    typographySpec:
      "Editorial black serif display title paired with burnt-sienna tracked artist credit resting cleanly inside the open upper cream paper margin.",
    exportSpecs: ["3000×3000 DSP Cover", "1080×1920 Acoustic Teaser", "Vinyl Gatefold"],
    artDirectionPrompt:
      "Authentic hand-drawn dip-pen and ink storybook room illustration on warm cotton paper, beanie musician playing acoustic guitar beside vintage tape deck and microphone stand surrounded by vinyl posters, flat earth watercolor wash, clean open top cream border.",
  },
  {
    id: "cartoon-chibi-sticker",
    name: "Sketchbook Chibi Ink & Doodles",
    medium: "cartoon",
    family: "Brush-Pen Comic Sketch",
    tagline:
      "Joyful brush-pen chibi mascot surrounded by hand-inked vinyl, cassettes & music doodles with 2-color risograph shading on cream paper.",
    artistUseCase: "Feel-good summer drop, merch sticker pack & playful fan community EP",
    creativeDirectionId: "zine_pop",
    imageUrl: "/artwork-styles/cartoon-chibi-sticker.jpg",
    genres: ["afrobeats", "rnb-soul"],
    genreLabels: ["Afrobeats", "R&B / Soul"],
    swatchHexes: ["#F5EFE6", "#18181B", "#FB7185", "#0D9488"],
    layout: "cartoon-chibi-bubble",
    defaultTitle: "GOOD VIBES",
    defaultArtist: "Mimi K",
    defaultCredit: "FEEL-GOOD EP",
    showAdvisoryByDefault: false,
    lightingSetup:
      "Pure crisp flat comic line art accented strictly by 2-color risograph halftone dot shadows on warm Bristol board.",
    compositingTechniques: [
      "Expressive Japanese brush-pen ink contours with bold comic motion arcs",
      "Hand-inked music icons (vinyl, cassette, keyboard, headphones, notes)",
      "2-color flat coral & teal screenprint spot fills with stipple dot shading",
      "Open hand-inked comic header box waiting cleanly at top for cover title",
    ],
    textureStack: "Raw cold-press Bristol sketchbook board + crisp 2-tone risograph dot tooth.",
    typographySpec:
      "Bold condensed ink-black comic display title inside the top inked banner box with coral-red artist line.",
    exportSpecs: ["3000×3000 DSP Cover", "Social Sticker Pack", "1080×1920 Reel Cover"],
    artDirectionPrompt:
      "Hand-drawn Japanese brush-pen comic sketchbook illustration on warm cream Bristol paper, joyful stylized chibi musician in hoodie and star shades leaping amidst hand-inked vinyl, cassette, and star doodles, flat 2-tone coral and teal screenprint ink, zero 3D glow.",
  },
  {
    id: "cartoon-psychedelic",
    name: "Psychedelic Melting Vinyl",
    medium: "cartoon",
    family: "Surreal 70s Pen-and-Ink",
    tagline:
      "Hand-inked floating musician atop a melting vinyl record over wavy checkerboard hills, swirling clouds, and retro tape ink doodles.",
    artistUseCase: "Alt-soul / psychedelic hip-hop LP & collector gatefold sleeve",
    creativeDirectionId: "surreal_vinyl",
    imageUrl: "/artwork-styles/cartoon-psychedelic.jpg",
    genres: ["rnb-soul", "hip-hop", "afrobeats"],
    genreLabels: ["R&B / Soul", "Hip-Hop", "Afrobeats"],
    swatchHexes: ["#312E81", "#F59E0B", "#10B981", "#EC4899"],
    layout: "cartoon-psychedelic-arch",
    defaultTitle: "DAYDREAM",
    defaultArtist: "Sol Wave",
    defaultCredit: "STEREO LP · 1974 VIBES",
    showAdvisoryByDefault: false,
    lightingSetup:
      "Luminous golden sunset aura radiating outward across surreal liquid rainbow gradients.",
    compositingTechniques: [
      "Warped black-and-white checkerboard floor grounding surreal depth",
      "Melting vinyl record grooves flowing into colorful liquid ribbons",
      "Dreamlike floating props: retro cassette, smiling clouds, botanical mushrooms",
      "Smooth dark ink linework unifying vivid violet, amber, and emerald gradients",
    ],
    textureStack: "Velvety risograph color richness with soft glowing horizon bloom.",
    typographySpec:
      "High-contrast vintage serif title arched softly in warm cream gold across the swirling emerald-and-indigo upper sky.",
    exportSpecs: ["3000×3000 DSP Cover", "3000×3000 Gatefold Vinyl", "1920×1080 Visualizer"],
    artDirectionPrompt:
      "Trippy 1970s psychedelic cartoon album cover, chill musician floating on melting vinyl record over wavy checkerboard floor, smiling melting clouds, floating cassette and mushrooms, liquid rainbow ink gradients, clear upper sky for vintage title lettering.",
  },
  {
    id: "cartoon-zine-doodle",
    name: "Underground Zine Doodle Ink",
    medium: "cartoon",
    family: "DIY Sketchbook Ink",
    tagline:
      "Raw chaotic black sharpie character doodles bursting with stars, lightning, and soundwaves on crinkled cream paper with electric red offset.",
    artistUseCase: "SoundCloud/underground mixtape, punk-rap demo & zine poster",
    creativeDirectionId: "zine_punk",
    imageUrl: "/artwork-styles/cartoon-zine-doodle.jpg",
    genres: ["hip-hop", "afrobeats"],
    genreLabels: ["Hip-Hop", "Afrobeats"],
    swatchHexes: ["#F5EEDB", "#09090B", "#EF4444", "#52525B"],
    layout: "cartoon-zine-stamp",
    defaultTitle: "STATIC",
    defaultArtist: "Riot Kid",
    defaultCredit: "DEMO TAPE · RAW CUT",
    showAdvisoryByDefault: true,
    lightingSetup:
      "Stark photocopied flat light preserving raw ink tooth, paper folds, and gritty zine energy.",
    compositingTechniques: [
      "Energetic black sharpie character sketch surrounded by hand-drawn lightning & spirals",
      "Offset vermilion red screenprint shadow pass adding tactile DIY depth",
      "Heavy crinkled warm yellow-cream photocopy sheet centered cleanly on white",
      "Bold distressed black stencil stamp anchored along the top paper margin",
    ],
    textureStack: "Authentic folded photocopy creases, toner speckles, raw paper edges.",
    typographySpec:
      "Stark heavy condensed black title stamped decisively into the crinkled upper paper margin with raw mono subtitle.",
    exportSpecs: ["3000×3000 DSP Cover", "Zine Merch Graphic", "1080×1350 Drop Flyer"],
    artDirectionPrompt:
      "Raw underground punk-rap zine doodle album cover, chaotic black sharpie cartoon character with headphones, stars, lightning bolts, and soundwaves on crinkled cream photocopied paper with vermilion red screenprint highlights, open upper margin.",
  },
  {
    id: "cartoon-lofi-cel",
    name: "Cozy Lo-Fi Rainy Studio",
    medium: "cartoon",
    family: "Hand-Inked Cel Room Drawing",
    tagline:
      "Warm sunset bedroom studio drawing overlooking a rain-streaked city window, glowing desk lamp, turntable, and calm inked dusk skyline.",
    artistUseCase: "Chill beats tape, acoustic night EP & 24/7 YouTube visual loop",
    creativeDirectionId: "lofi_dusk",
    imageUrl: "/artwork-styles/cartoon-lofi-cel.jpg",
    genres: ["rnb-soul", "hip-hop", "gospel"],
    genreLabels: ["R&B / Soul", "Hip-Hop", "Gospel"],
    swatchHexes: ["#4C1D95", "#F59E0B", "#7C2D12", "#C4B5FD"],
    layout: "cartoon-lofi-window",
    defaultTitle: "2AM Notes",
    defaultArtist: "Juno K",
    defaultCredit: "CHILL BEATS & LYRICS",
    showAdvisoryByDefault: false,
    lightingSetup:
      "Warm golden interior desk lamp contrasting peacefully against cool violet-amber rainy dusk outside the window.",
    compositingTechniques: [
      "Clean cel-shaded linework framing rich cozy studio props (turntable, monstera, coffee)",
      "Rain-streaked panoramic city window reflecting blurred skyscraper glow",
      "Warm radial amber lamp bloom anchoring character focus at the desk",
      "Generous soft twilight sky pane providing crisp quiet negative space for type",
    ],
    textureStack: "Gentle matte paper wash + whisper-fine nostalgic anime film grain.",
    typographySpec:
      "Warm cream delicate serif or handwritten script resting peacefully inside the twilight sky window corner.",
    exportSpecs: ["3000×3000 DSP Cover", "1920×1080 Lo-Fi Loop BG", "1080×1920 Story"],
    artDirectionPrompt:
      "Cozy lo-fi cel-shaded cartoon album cover, full-bleed warm sunset bedroom studio with huge rain-streaked city window, animated artist in sage headphones writing lyrics beside amber desk lamp, vinyl turntable and monstera plant, quiet twilight sky space for title.",
  },
  {
    id: "cartoon-trio-haze",
    name: "Session Trio Warm Haze Caricature",
    medium: "cartoon",
    family: "Inked Caricature Posse",
    tagline:
      "Hand-inked trio of caricature artists shoulder-to-shoulder at the studio mixing board in crimson-amber smoke with comic contours.",
    artistUseCase: "Collab cipher single, producer posse cut & label compilation",
    creativeDirectionId: "posse_ink",
    imageUrl: "/artwork-styles/cartoon-trio-haze.jpg",
    genres: ["hip-hop", "afrobeats"],
    genreLabels: ["Hip-Hop", "Afrobeats"],
    swatchHexes: ["#1E0A0C", "#DC2626", "#F59E0B", "#E2E8F0"],
    layout: "cartoon-trio-marquee",
    defaultTitle: "SESSIONS",
    defaultArtist: "Kido · Riko · Sol",
    defaultCredit: "STUDIO CYPHER · VOL. 1",
    showAdvisoryByDefault: true,
    lightingSetup:
      "Warm crimson key glow from studio console balanced against deep purple-violet rear booth haze.",
    compositingTechniques: [
      "Exaggerated caricature head-to-shoulder proportions framing all 3 artists cleanly",
      "Thick outer black comic contours enclosing textured cel highlights",
      "Layered translucent booth haze tying foreground console and hoodies together",
      "Heavy outlined marquee title anchored across the clean lower margin",
    ],
    textureStack: "Matte Bristol comic ink + warm crimson studio smoke tooth.",
    typographySpec:
      "Blocky hand-stroked marquee title locked across the lower edge with crisp tracked collaborator names floating overhead.",
    exportSpecs: ["3000×3000 DSP Cover", "1080×1920 Cypher Reel", "Merch Print"],
    artDirectionPrompt:
      "Hand-inked hip-hop cartoon caricature posse album cover, three stylized artists behind studio mixing board wearing hoodies, beanies, and gold chains under warm crimson-and-violet smoke lighting.",
  },
  {
    id: "cartoon-biohazard-slime",
    name: "Biohazard Neon Studio Drip",
    medium: "cartoon",
    family: "Inked Underground Trap Comic",
    tagline:
      "Hand-inked dreadlocked beatmaker at a glowing retro monitor oozing lime ink slime across a brick bedroom desk.",
    artistUseCase: "Beat tape, producer-artist collab drop & grime cookup video art",
    creativeDirectionId: "trap_ink",
    imageUrl: "/artwork-styles/cartoon-biohazard-slime.jpg",
    genres: ["hip-hop", "afrobeats"],
    genreLabels: ["Hip-Hop", "Afrobeats"],
    swatchHexes: ["#291A0E", "#84CC16", "#FACC15", "#09090B"],
    layout: "cartoon-biohazard-warning",
    defaultTitle: "WARNING",
    defaultArtist: "Honcho K",
    defaultCredit: "COOKUP SESSION",
    showAdvisoryByDefault: true,
    lightingSetup:
      "Intense toxic neon-lime screen glow illuminating face, fingers, and grillz against warm mustard studio walls.",
    compositingTechniques: [
      "Retro CRT monitor emitting bright toxic-green rim light across hands & beard",
      "Glossy viscous lime slime layered across keyboard and desk edges",
      "Dusky mustard top wall pocket cleared cleanly for condensed caution display type",
      "Hard comic ink linework with vivid screen-bloom accents",
    ],
    textureStack: "Vintage comic newsprint grit paired with luminous lime CRT halation.",
    typographySpec:
      "Tall ultra-condensed caution yellow uppercase title paired with crisp stacked feature credit across top right.",
    exportSpecs: ["3000×3000 DSP Cover", "1080×1920 Beat Visualizer", "Drop Teaser"],
    artDirectionPrompt:
      "Underground trap cartoon cover, artist with locs and gold grillz at glowing retro studio computer oozing radioactive lime-green slime over amber bedroom wall with clean top band for yellow condensed warning title.",
  },
  {
    id: "cartoon-fisheye-alley",
    name: "Fish-Eye Alley Stomp Comic",
    medium: "cartoon",
    family: "Fisheye Comic Ink Drawing",
    tagline:
      "Low-angle 12mm fisheye pen-and-ink alley comic drawing with exaggerated foreground kicks, brick graffiti, and dark night sky.",
    artistUseCase: "Street rap anthem, drill cypher cover & skater tour merch",
    creativeDirectionId: "fisheye_ink",
    imageUrl: "/artwork-styles/cartoon-fisheye-alley.jpg",
    genres: ["hip-hop", "afrobeats"],
    genreLabels: ["Hip-Hop", "Afrobeats"],
    swatchHexes: ["#08161C", "#06B6D4", "#F97316", "#F8FAFC"],
    layout: "cartoon-fisheye-stencil",
    defaultTitle: "10 TOES",
    defaultArtist: "Lil Z",
    defaultCredit: "PROD. BY KEEDOHUB",
    showAdvisoryByDefault: true,
    lightingSetup:
      "Dramatic cyan alleyway fog backlight carving crisp white edge contrast across jacket and oversized sneakers.",
    compositingTechniques: [
      "12mm wide-angle fisheye distortion exaggerating foreground sneaker perspective",
      "Cyan brick alley atmosphere framing central silhouette cleanly",
      "Crushed black upper sky pocket sculpted specifically for bold orange street lettering",
      "Sharp comic ink crosshatching along denim creases and brick shadows",
    ],
    textureStack: "Heavy halftone urban comic ink with cold teal twilight grain.",
    typographySpec:
      "Chunky safety-orange distressed street display wordmark spanning top sky with tight mono producer credit tucked beneath.",
    exportSpecs: ["3000×3000 DSP Cover", "1080×1920 Street Reel", "Tour Poster"],
    artDirectionPrompt:
      "Low-angle 12mm fisheye lens hip-hop comic cover, defiant stylized cartoon artist in moody cyan-lit urban alley pulling jacket open with oversized foreground sneaker and clean dark top sky for orange title.",
  },
  {
    id: "cartoon-jet-supercar",
    name: "Private Jet & Supercar Flex",
    medium: "cartoon",
    family: "Inked Pop-Flex Caricature",
    tagline:
      "Inked duo caricature drawing leaning on a turquoise supercar before a jet under crisp comic-book clouds and flat daylight cel tones.",
    artistUseCase: "Duo smash single, celebratory flex drop & Afropop/trap anthem",
    creativeDirectionId: "jet_comic",
    imageUrl: "/artwork-styles/cartoon-jet-supercar.jpg",
    genres: ["afrobeats", "hip-hop"],
    genreLabels: ["Afrobeats", "Hip-Hop"],
    swatchHexes: ["#0284C7", "#2DD4BF", "#FACC15", "#09090B"],
    layout: "cartoon-jet-sky-block",
    defaultTitle: "WINNIN",
    defaultArtist: "Kofi K x Ness",
    defaultCredit: "DELUXE SINGLE",
    showAdvisoryByDefault: true,
    lightingSetup:
      "Bright crisp daylight bounce illuminating vivid turquoise metallic car paint and icy diamond watch glints.",
    compositingTechniques: [
      "Vibrant daytime cartoon palette built to pop instantly at 64px phone list size",
      "High-contrast cyan supercar silhouette balanced against clean white jet fuselage",
      "Fluffy cloud sky framing the top left corner for arched varsity yellow lettering",
      "Bold black ink strokes separating layered streetwear and sneakers",
    ],
    textureStack: "Clean glossy Saturday-morning-meets-hip-hop print finish.",
    typographySpec:
      "Tilted sunny gold arched varsity headline outlined in crisp comic black across top left sky with dark feature pill.",
    exportSpecs: ["3000×3000 DSP Cover", "1080×1350 Out Now Post", "Visualizer"],
    artDirectionPrompt:
      "Vibrant luxury cartoon hip-hop cover, two charismatic caricature artists in iced-out streetwear beside cyan supercar and white private jet under bright blue sky with fluffy clouds at top for arched yellow display title.",
  },
  {
    id: "cartoon-cosmic-grillz",
    name: "Pen-and-Ink Cosmic Caricature",
    medium: "cartoon",
    family: "Crosshatched Hip-Hop Magazine Ink",
    tagline:
      "Hand-inked dip-pen caricature drawing with dense stippling, gold grillz, and floating cassette ink clouds on textured cream paper.",
    artistUseCase: "Classic hip-hop tape, lyrical showcase & underground anthology vinyl",
    creativeDirectionId: "comic_stipple",
    imageUrl: "/artwork-styles/cartoon-cosmic-grillz.jpg",
    genres: ["hip-hop", "rnb-soul", "afrobeats"],
    genreLabels: ["Hip-Hop", "R&B / Soul", "Afrobeats"],
    swatchHexes: ["#F5EFE2", "#18181B", "#1E3A8A", "#D97706"],
    layout: "cartoon-cosmic-chrome",
    defaultTitle: "BLUE MAGIC",
    defaultArtist: "Ern J",
    defaultCredit: "INK EDITION · VOL. 1",
    showAdvisoryByDefault: true,
    lightingSetup:
      "Intricate dip-pen ink crosshatching and stipple shading across leather creases and billowing smoke without digital gloss.",
    compositingTechniques: [
      "Hand-drawn comic-magazine pen stippling across faces, crowd, and jacket folds",
      "Floating ink-sketched cassettes & stars framed inside dark indigo ink sky pocket",
      "Crisp black ink frame framing art cleanly inside warm textured archival paper",
      "Clean open upper paper margin reserved for bold ink-printed comic headline",
    ],
    textureStack: "Cold-press archival sketchbook tooth + dense India ink dip-pen crosshatching.",
    typographySpec:
      "Heavy deep-indigo comic headline with warm amber ink offset shadow locked cleanly inside the open top cream paper margin.",
    exportSpecs: ["3000×3000 DSP Cover", "1080×1920 Canvas", "Merch Tee Print"],
    artDirectionPrompt:
      "Authentic hand-drawn comic-magazine dip-pen caricature album cover on cream sketchbook paper, smiling rapper with gold grillz and crosshatched leather jacket surrounded by ink-drawn floating cassettes and smoke clouds, open upper paper margin for ink title.",
  },
  {
    id: "cartoon-lounge-sofa",
    name: "Studio Lounge Couch Ink Comic",
    medium: "cartoon",
    family: "Inked Lifestyle Narrative",
    tagline:
      "Warm hand-inked duo kicking back on a caramel leather studio couch beneath a clean dark charcoal wall for punchy comic display type.",
    artistUseCase: "Collab R&B/rap tape, podcast/session cover & laid-back single release",
    creativeDirectionId: "lounge_ink",
    imageUrl: "/artwork-styles/cartoon-lounge-sofa.jpg",
    genres: ["rnb-soul", "hip-hop", "afrobeats"],
    genreLabels: ["R&B / Soul", "Hip-Hop", "Afrobeats"],
    swatchHexes: ["#18181B", "#D97706", "#FACC15", "#F8FAFC"],
    layout: "cartoon-lounge-bold",
    defaultTitle: "2FACE",
    defaultArtist: "J. Guala",
    defaultCredit: "LATE NIGHT MIXTAPE",
    showAdvisoryByDefault: true,
    lightingSetup:
      "Warm lamp wash wrapping ink-crosshatched sofa cushions against deep matte charcoal shadows.",
    compositingTechniques: [
      "Weighted comic brush contours throughout sketchbooks, mugs, cushions & sneakers",
      "Warm amber indoor ink wash contrasted against cool evening dusk window",
      "Clean unobstructed upper charcoal wall designed for bold two-tier comic title",
      "Organic pen crosshatching anchoring floorboards and table props",
    ],
    textureStack: "Matte warm comic board paper + subtle soft ambient tungsten grain.",
    typographySpec:
      "Bold sunny gold comic display title stacked cleanly above the sofa silhouette with sharp cyan-white secondary credit bar.",
    exportSpecs: ["3000×3000 DSP Cover", "1080×1350 Single Reveal", "Vinyl Inner"],
    artDirectionPrompt:
      "Hand-inked late-night urban comic album cover, cool illustrated duo relaxing on tan leather sofa with sketchbook in cozy amber-lit studio lounge, crisp ink crosshatching, clean matte charcoal wall above for chunky yellow comic typography.",
  },
  {
    id: "cartoon-block-sunset",
    name: "Sunset Block Curb Caricature",
    medium: "cartoon",
    family: "Photoshop Street Comic Ink",
    tagline:
      "Hand-inked rapper caricature posted on a cracked neighborhood curb between striped traffic cones, purple lowrider, and palms under an open sunset sky.",
    artistUseCase: "West-coast bounce single, block anthem & street mixtape cover",
    creativeDirectionId: "block_sunset_ink",
    imageUrl: "/artwork-styles/cartoon-block-sunset.jpg",
    genres: ["hip-hop", "afrobeats"],
    genreLabels: ["Hip-Hop", "Afrobeats"],
    swatchHexes: ["#6B21A8", "#F97316", "#FACC15", "#09090B"],
    layout: "cartoon-block-sunset",
    defaultTitle: "BLOCK RUN",
    defaultArtist: "Kido Slim",
    defaultCredit: "WEST SIDE TAPE",
    showAdvisoryByDefault: true,
    lightingSetup:
      "Golden-hour sunset bounce washing rim light across bucket hat, lowrider chrome, and striped traffic cones.",
    compositingTechniques: [
      "Variable-weight black India ink contours with manual crosshatching on denim & sneakers",
      "Purple-to-peach halftone sunset sky cleared cleanly across top 30% for jagged title",
      "Foreground cracked curb and traffic cones framing artist silhouette asymmetrically",
      "Layered retro lowrider and utility-pole neighborhood depth on matte cel fills",
    ],
    textureStack: "Matte Bristol comic ink + vintage halftone print screen + warm sunset grain.",
    typographySpec:
      "Skewed sunset-gold jagged street headline with heavy black ink 3D offset stroke and purple edge shadow across open top sky.",
    exportSpecs: ["3000×3000 DSP Cover", "1080×1920 Block Reel", "Merch Tee Print"],
    artDirectionPrompt:
      "Hand-drawn Photoshop comic-ink hip-hop cover, rapper caricature in bucket hat and ripped jeans sitting between traffic cones on cracked curb beside purple lowrider and palm trees under open purple-to-peach sunset sky.",
  },
  {
    id: "cartoon-lyric-pain",
    name: "No Pen Just Pain Confession",
    medium: "cartoon",
    family: "Raw Ink Spotlight Portrait",
    tagline:
      "Hand-inked emotional caricature hunched beneath swirling blank notebook lyric sheets with an emerald-teal backlight halo melting into pitch black.",
    artistUseCase: "Confessional rap single, deep storytelling EP & deluxe album cover",
    creativeDirectionId: "lyric_pain_ink",
    imageUrl: "/artwork-styles/cartoon-lyric-pain.jpg",
    genres: ["hip-hop", "rnb-soul"],
    genreLabels: ["Hip-Hop", "R&B / Soul"],
    swatchHexes: ["#020608", "#10B981", "#F97316", "#F8FAFC"],
    layout: "cartoon-lyric-pain",
    defaultTitle: "JUST PAIN",
    defaultArtist: "Big Havo",
    defaultCredit: "NO PEN · NO PAD",
    showAdvisoryByDefault: true,
    lightingSetup:
      "Sharp emerald-teal airbrush spotlight halo carving puffer jacket edges out of seamless matte black darkness.",
    compositingTechniques: [
      "Dense manual dip-pen crosshatching across locs, quilted puffer baffles, and hands",
      "Floating torn lined notebook pages creating radial motion around central portrait",
      "Seamless matte black upper vignette isolating distressed white headline sharply",
      "Vivid orange-against-teal complementary contrast readable even at tiny DSP thumbnail size",
    ],
    textureStack: "Cold-press ink tooth + airbrushed teal rim glow + subtle distressed brush grain.",
    typographySpec:
      "Tall distressed bone-white condensed display headline spanning top dark void with crisp emerald under-glow and black ink shadow.",
    exportSpecs: ["3000×3000 DSP Cover", "1080×1920 Lyric Visualizer", "Press Poster"],
    artDirectionPrompt:
      "Hand-drawn Photoshop comic-ink mixtape portrait, expressive rapper in orange-and-black puffer jacket holding crumpled blank ruled lyric sheet surrounded by floating notebook pages under emerald-teal spotlight halo on pitch black.",
  },
  {
    id: "cartoon-bag-chase",
    name: "Bag Chase Foreshortened Hustle",
    medium: "cartoon",
    family: "Dynamic Action Comic Ink",
    tagline:
      "Low-angle action comic caricature sprinting toward the lens with a giant foreshortened high-top sneaker and duffel bag bursting with flying bills.",
    artistUseCase: "Hustle anthem, comeback single, drill energy drop & tour artwork",
    creativeDirectionId: "bag_chase_ink",
    imageUrl: "/artwork-styles/cartoon-bag-chase.jpg",
    genres: ["hip-hop", "afrobeats"],
    genreLabels: ["Hip-Hop", "Afrobeats"],
    swatchHexes: ["#5B21B6", "#06B6D4", "#FACC15", "#1E3A8A"],
    layout: "cartoon-bag-chase",
    defaultTitle: "BAG CHASE",
    defaultArtist: "YSM Swole",
    defaultCredit: "HUSTLE EDITION",
    showAdvisoryByDefault: true,
    lightingSetup:
      "Crisp daylight bounce cutting across cyan jersey, brick alley shutters, and flying green bills under a twilight violet sky.",
    compositingTechniques: [
      "Extreme 12mm fisheye action foreshortening on foreground sneaker and flying shoelaces",
      "Hand-drawn comic speed lines and flying banknotes directing eye toward central title",
      "Bold outer India ink silhouette separating sprinting figure from alley brick perspective",
      "Open violet-lavender upper sky reserved for tilted extruded comic display lettering",
    ],
    textureStack: "Vintage comic-book halftone dots + crisp archival ink linework + punchy matte cel fills.",
    typographySpec:
      "Tilted chunky varsity-yellow comic display headline extruded with thick solid black ink shadow across the top sky.",
    exportSpecs: ["3000×3000 DSP Cover", "1080×1920 Motion Reel", "Hoodie Graphic"],
    artDirectionPrompt:
      "Full-bleed hand-drawn Photoshop action comic hip-hop cover, rapper caricature in teal jersey sprinting toward lens with oversized foreshortened blue high-top sneaker and duffel bag spilling green bills in vibrant urban alley.",
  },
  {
    id: "cartoon-booth-duo",
    name: "Booth Console Green Smoke Duo",
    medium: "cartoon",
    family: "Inked Studio Duo Caricature",
    tagline:
      "Two-artist Photoshop comic drawing leaning over turntables and studio faders with lime smoke ribbons curling against gritty concrete booth walls.",
    artistUseCase: "Producer x artist collab tape, DJ mixtape Vol. 2 & posse single",
    creativeDirectionId: "booth_duo_ink",
    imageUrl: "/artwork-styles/cartoon-booth-duo.jpg",
    genres: ["hip-hop", "afrobeats", "rnb-soul"],
    genreLabels: ["Hip-Hop", "Afrobeats", "R&B / Soul"],
    swatchHexes: ["#292524", "#DC2626", "#84CC16", "#FACC15"],
    layout: "cartoon-booth-duo",
    defaultTitle: "GO CRAZY",
    defaultArtist: "Spizzle × Kido",
    defaultCredit: "STUDIO TAPE · VOL. 2",
    showAdvisoryByDefault: true,
    lightingSetup:
      "Warm overhead tungsten booth key balanced with toxic lime-green glow rising across faders and vinyl decks.",
    compositingTechniques: [
      "Side-by-side duo caricature posing with foreshortened hand reaching into foreground",
      "Detailed manual ink rendering of mixing console knobs, faders, headphones & watch",
      "Stylized lime smoke ribbon weaving across left frame edge to unify foreground and wall",
      "Uncluttered upper concrete booth wall cleared cleanly for bold tilted chrome-gold title",
    ],
    textureStack: "Gritty concrete wall grain + crisp Photoshop ink crosshatching + halftone shadows.",
    typographySpec:
      "Bold tilted cream-to-gold comic title with thick black ink stroke, crisp offset shadow, and lime edition stamp.",
    exportSpecs: ["3000×3000 DSP Cover", "1080×1920 Studio Clip", "DJ Promo Pack"],
    artDirectionPrompt:
      "Hand-drawn Photoshop comic-ink duo studio cover, relaxed producer in green hoodie and energetic rapper in red tracksuit leaning over detailed DJ mixing board with curling lime-green smoke against raw concrete booth wall.",
  },
  {
    id: "cartoon-emblem-smoke",
    name: "Deluxe Emblem Stomp Portrait",
    medium: "cartoon",
    family: "Ink Void Deluxe Caricature",
    tagline:
      "Expressive dreadlocked caricature crouched on a wooden crate kicking oversized red-white retro sneakers forward with swirling smoke ribbons on pure black.",
    artistUseCase: "Deluxe album reissue, flagship solo single & signature vinyl merch",
    creativeDirectionId: "emblem_smoke_ink",
    imageUrl: "/artwork-styles/cartoon-emblem-smoke.jpg",
    genres: ["hip-hop", "afrobeats"],
    genreLabels: ["Hip-Hop", "Afrobeats"],
    swatchHexes: ["#09090B", "#EA580C", "#FACC15", "#F5F2EB"],
    layout: "cartoon-emblem-smoke",
    defaultTitle: "#SOLOMAN",
    defaultArtist: "Dave From The East",
    defaultCredit: "DELUXE",
    showAdvisoryByDefault: true,
    lightingSetup:
      "High-contrast comic edge lighting carving denim, chains, and retro sneaker tread sharply out of pure pitch black.",
    compositingTechniques: [
      "Extreme foreshortened dual sneaker perspective grounding composition dynamically",
      "Symmetrical hand-inked cream-and-amber smoke ribbons framing the silhouette",
      "Pure uninterrupted pitch-black void maximizing print & dark-mode DSP impact",
      "Open top 30% space built explicitly for stacked fiery hashtag title + deluxe ribbon stamp",
    ],
    textureStack: "Crisp silkscreen India ink + warm archival smoke wash + zero digital gloss.",
    typographySpec:
      "Fiery orange-to-yellow stacked hashtag display headline outlined in heavy black ink with an angled crimson DELUXE brush tag.",
    exportSpecs: ["3000×3000 DSP Cover", "Vinyl Collector Sleeve", "Stage Backdrop"],
    artDirectionPrompt:
      "Hand-drawn Photoshop deluxe comic-ink cover, dreadlocked rapper caricature in denim jacket and red tee crouched on wooden crate with giant foreshortened red-white sneakers and swirling cream-amber smoke ribbons on pure black void.",
  },
  {
    id: "cartoon-charcoal-throne",
    name: "Obsidian Charcoal Throne",
    medium: "cartoon",
    family: "Charcoal & Sumi-Ink Fine Art",
    tagline:
      "Tailored tuxedo silhouette seated in velvet charcoal shadow with head dissolving into billowing ink smoke and tangled branches on cold-press rag paper.",
    artistUseCase: "Flagship moody album, dark R&B / soul ballad & alternative rap masterpiece",
    creativeDirectionId: "charcoal_throne_ink",
    imageUrl: "/artwork-styles/cartoon-charcoal-throne.jpg",
    genres: ["hip-hop", "rnb-soul", "gospel"],
    genreLabels: ["Hip-Hop", "R&B / Soul", "Gospel"],
    swatchHexes: ["#F5F0E6", "#111111", "#78716C", "#09090B"],
    layout: "cartoon-charcoal-throne",
    defaultTitle: "SONG",
    defaultArtist: "Artist",
    defaultCredit: "INK EDITION",
    showAdvisoryByDefault: true,
    lightingSetup:
      "Raw monochrome contrast pitting dense vine-charcoal black against luminous off-white cold-press cotton rag paper.",
    compositingTechniques: [
      "Hand-smudged vine charcoal drapery contrasted against crisp fine-liner ink tendrils",
      "Loose diagonal graphite gesture marks guiding the eye across negative paper space",
      "Flanking diagonal dry-brush title and artist signature echoing gallery poster balance",
      "Optional vintage R-rated theatrical box and Parental Advisory stamp anchoring lower edge",
    ],
    textureStack: "Warm cold-press cotton rag paper + velvety vine charcoal + dry sumi-ink bleed.",
    typographySpec:
      "Expressive angled dry-brush ink wordmarks flanking left and right margins cleanly around the rising charcoal silhouette.",
    exportSpecs: ["3000×3000 DSP Cover", "12-inch Matte Vinyl", "Gallery Print"],
    artDirectionPrompt:
      "Fine-art charcoal and sumi-ink album cover, seated tuxedo silhouette dissolving upward into billowing black charcoal smoke and tangled ink branches on warm cold-press rag paper with open diagonal margins for brush lettering.",
  },
  {
    id: "cartoon-ink-halo-bust",
    name: "Graphite Weeping Halo Bust",
    medium: "cartoon",
    family: "Charcoal & Sumi-Ink Fine Art",
    tagline:
      "High-collar trench coat portrait cut by radiating wet sumi-ink wash flares, delicate vertical ink drips, and smudged white chalk highlights on bone paper.",
    artistUseCase: "Introspective single, dramatic vocal feature & cinematic soundtrack cue",
    creativeDirectionId: "ink_halo_bust",
    imageUrl: "/artwork-styles/cartoon-ink-halo-bust.jpg",
    genres: ["rnb-soul", "hip-hop", "gospel"],
    genreLabels: ["R&B / Soul", "Hip-Hop", "Gospel"],
    swatchHexes: ["#EFE9DC", "#1C1917", "#57534E", "#09090B"],
    layout: "cartoon-ink-halo-bust",
    defaultTitle: "ECHO",
    defaultArtist: "Artist",
    defaultCredit: "SESSION III",
    showAdvisoryByDefault: true,
    lightingSetup:
      "Stark high-contrast edge chalking against bleeding sepia-charcoal ink flares erupting behind the portrait.",
    compositingTechniques: [
      "Raw wet-on-dry sumi-ink washes exploding behind a razor-sharp graphite profile",
      "Organic vertical India ink drips framing collar lapels and shoulder structure",
      "Subtle architectural pencil construction lines anchoring both white flanks",
      "Asymmetric diagonal ink-brush flanking wordmarks keeping the portrait unobstructed",
    ],
    textureStack: "Cold-press watercolor cotton tooth + wet sumi-ink bloom + smudged sepia graphite.",
    typographySpec:
      "Sharp tilted black dry-brush title balanced upper-left with tracked calligraphic artist credit upper-right.",
    exportSpecs: ["3000×3000 DSP Cover", "1080×1350 Press Poster", "Vinyl Gatefold"],
    artDirectionPrompt:
      "Fine-art charcoal and sumi-ink portrait bust, artist in high-collar trench coat with radiating wet black sumi-ink halo flares and delicate drips on warm bone sketchbook paper.",
  },
  {
    id: "cartoon-charcoal-wings",
    name: "Ashen Ink Wings Silhouette",
    medium: "cartoon",
    family: "Charcoal & Sumi-Ink Fine Art",
    tagline:
      "Solitary overcoat figure framed by jagged wet charcoal ink wings erupting diagonally across torn warm parchment and raw graphite drafting strokes.",
    artistUseCase: "Gospel-rap redemption single, soaring anthem & concept EP cover",
    creativeDirectionId: "charcoal_wings_ink",
    imageUrl: "/artwork-styles/cartoon-charcoal-wings.jpg",
    genres: ["gospel", "hip-hop", "rnb-soul"],
    genreLabels: ["Gospel", "Hip-Hop", "R&B / Soul"],
    swatchHexes: ["#F4EDE0", "#09090B", "#A8A29E", "#D6C5A9"],
    layout: "cartoon-charcoal-wings",
    defaultTitle: "ARISE",
    defaultArtist: "Artist",
    defaultCredit: "MONOGRAPH",
    showAdvisoryByDefault: false,
    lightingSetup:
      "Minimalist chiaroscuro silhouetting dark overcoat folds against jagged raw-splatter ink wings and sunlit parchment.",
    compositingTechniques: [
      "Expressive diagonal splatter wings painted in diluted sumi ink with dry-brush tips",
      "Torn archival parchment paper split adding tactile collage depth behind the figure",
      "Delicate straight graphite ruling lines creating subtle architectural tension",
      "Open white top shoulders cleared specifically for sweeping ink script titles",
    ],
    textureStack: "Torn archival parchment rag + raw India ink splatter + matte vine charcoal.",
    typographySpec:
      "Wide dynamic tilted brush headline upper-left counterbalanced by refined artist signature across upper-right.",
    exportSpecs: ["3000×3000 DSP Cover", "1080×1920 Motion Visual", "Tour Lithograph"],
    artDirectionPrompt:
      "Fine-art charcoal and sumi-ink cover illustration, standing overcoat figure with huge jagged abstract black ink wings erupting diagonally over torn cream parchment paper and pencil perspective marks.",
  },
  {
    id: "cartoon-ink-grand-piano",
    name: "Melancholic Charcoal Piano",
    medium: "cartoon",
    family: "Charcoal & Sumi-Ink Fine Art",
    tagline:
      "Hunched musician silhouette at a dissolving grand piano bleeding vertical India ink streaks and smoky charcoal plumes upward into open sketchbook space.",
    artistUseCase: "Acoustic piano ballad, stripped-down live session & late-night soul EP",
    creativeDirectionId: "ink_grand_piano",
    imageUrl: "/artwork-styles/cartoon-ink-grand-piano.jpg",
    genres: ["rnb-soul", "gospel", "hip-hop"],
    genreLabels: ["R&B / Soul", "Gospel", "Hip-Hop"],
    swatchHexes: ["#F7F1E3", "#111111", "#78716C", "#E7D7BC"],
    layout: "cartoon-ink-grand-piano",
    defaultTitle: "NOCTURNE",
    defaultArtist: "Artist",
    defaultCredit: "LIVE & UNCUT",
    showAdvisoryByDefault: false,
    lightingSetup:
      "Soft cream cotton negative space carrying deep velvety black ink drips beneath an expressive hunched silhouette.",
    compositingTechniques: [
      "Vertical gravity-pulled India ink runs anchoring piano legs to raw sketchbook base",
      "Billowing vine-charcoal smoke drifting smoothly from shoulders over raised piano lid",
      "Hand-drawn diagonal pencil hatching softening raw cream edges without digital blur",
      "Balanced open left/right upper corners keeping musical drama completely clean",
    ],
    textureStack: "Warm cream cold-press sketchbook paper + raw graphite smudge + wet ink drips.",
    typographySpec:
      "Angled dry-brush title sweeping into the open top-left margin paired with clean black mono edition label bottom-left.",
    exportSpecs: ["3000×3000 DSP Cover", "1080×1920 Piano Loop", "Sheet Music Cover"],
    artDirectionPrompt:
      "Fine-art charcoal and sumi-ink album cover, solitary hunched musician at a grand piano with vertical dripping black ink streaks and rising charcoal smoke plumes on warm cream cold-press sketchbook paper.",
  },
  {
    id: "cartoon-charcoal-mirror",
    name: "Split Charcoal Echo Study",
    medium: "cartoon",
    family: "Charcoal & Sumi-Ink Fine Art",
    tagline:
      "Crouched figure in dark tailored charcoal casting a towering fractured sumi-ink shadow rising through faint perspective pencil geometry on ivory paper.",
    artistUseCase: "Conceptual underground LP, spoken-word project & lyrical deluxe cover",
    creativeDirectionId: "charcoal_mirror_ink",
    imageUrl: "/artwork-styles/cartoon-charcoal-mirror.jpg",
    genres: ["hip-hop", "rnb-soul", "gospel"],
    genreLabels: ["Hip-Hop", "R&B / Soul", "Gospel"],
    swatchHexes: ["#F5F2E9", "#09090B", "#78716C", "#D6CCC2"],
    layout: "cartoon-charcoal-mirror",
    defaultTitle: "ECHOES",
    defaultArtist: "Artist",
    defaultCredit: "STUDY 01",
    showAdvisoryByDefault: true,
    lightingSetup:
      "Pure graphic ivory negative space highlighting raw ink fractures and delicate architectural pencil vanishing lines.",
    compositingTechniques: [
      "Minimalist low-horizon crouched figure grounded against dramatic vertical ink bloom",
      "Faint pencil room perspective framing the soaring charcoal smoke column cleanly",
      "Unblemished bright ivory flanks engineered for diagonal black brush typography",
      "Optional vintage restricted rating box balancing Parental Advisory stamp cleanly",
    ],
    textureStack: "Textured ivory watercolor paper + smudged charcoal dust + wet India ink blooms.",
    typographySpec:
      "Dramatic upward-angled dry-brush song title left and artist signature right balancing the vertical ink column.",
    exportSpecs: ["3000×3000 DSP Cover", "Vinyl Collector Sleeve", "Art Book Print"],
    artDirectionPrompt:
      "Fine-art charcoal and sumi-ink album cover, minimalist crouched figure in dark suit beneath towering fractured black ink-and-smoke column inside subtle pencil perspective room lines on warm ivory watercolor paper.",
  },
];
