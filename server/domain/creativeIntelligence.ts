import type {
  AssetRecord,
  ArtistDNARecord,
  BrandCoreRecord,
  BrandDNARecord,
  CreativeMemoryItemRecord,
  CreativeMemoryRecord,
  CreativeRequestRecord,
  ProductionJobRecord,
} from "../db";
import { validateAssetUrlField } from "../security/guards";
import { getApprovedCreativeIdentity } from "./creativeIdentityGovernance";

export type CompositionAspect = "1:1" | "4:5" | "9:16" | "16:9" | "print_a4";

export interface CompositionFamily {
  id: string;
  name: string;
  category:
    | "editorial"
    | "hero_focal"
    | "minimalist"
    | "structured_grid"
    | "collage"
    | "geometric"
    | "product_spotlight"
    | "photographic"
    | "kinetic_typo";
  summary: string;
  identities: Array<"artist" | "brand">;
  aspectRatios: CompositionAspect[];
  supportedFormats: string[];
  unsuitableFormats: string[];
  bestFor: string[];
  avoidWhen: string[];
  visualGrammar: {
    focalPoint: string;
    hierarchy: string;
    typographyTreatment: string;
    gridAndSpacing: string;
    colorApplication: string;
  };
  motifKeywords: string[];
}

export const COMPOSITION_FAMILIES: CompositionFamily[] = [
  {
    id: "subject_centered_hero",
    name: "Subject-Centered Hero Anchor",
    category: "hero_focal",
    summary:
      "Single commanding focal subject anchored cleanly in the visual center with disciplined breathing room and restraint around title placement.",
    identities: ["artist", "brand"],
    aspectRatios: ["1:1", "4:5", "9:16", "16:9"],
    supportedFormats: ["cover_art", "single_artwork", "album_artwork", "portrait", "hero_banner", "key_visual", "social_post"],
    unsuitableFormats: ["menu_layout", "multi_sku_catalog", "pitch_deck_table", "invoice", "contract"],
    bestFor: [
      "1:1 DSP single & album covers needing instant thumbnail legibility at 64px",
      "Flagship artist identity portraits & sonic mood icons",
      "Brand founder portraits or singular launch hero statements",
    ],
    avoidWhen: [
      "Multiple competing products or dense tracklist copy must share the frame",
      "Document-heavy collateral where tabular scannability dominates",
    ],
    visualGrammar: {
      focalPoint: "Dead-center or optical-center 45%–60% subject silhouette isolated via high-contrast chiaroscuro rim lighting.",
      hierarchy: "Sculpted subject portrait/cover first -> dark distressed paper grain & metallic sheen -> crisp outlined title + micro-badge.",
      typographyTreatment: "Bold condensed display face paired with outlined shadow lettering; edge-locked so primary face/silhouette stays unobstructed.",
      gridAndSpacing: "12%–18% peripheral margin protecting DSP corner badges, chrome fasteners, and mobile safe zones.",
      colorApplication: "Obsidian matte ink ground lifted by controlled Artist DNA accent highlights on rim-light and corner seals.",
    },
    motifKeywords: ["cover", "single", "album", "ep", "portrait", "hero", "iconic", "silhouette", "centered"],
  },
  {
    id: "typography_led_editorial",
    name: "Typography-Led Editorial System",
    category: "editorial",
    summary:
      "Authoritative typographic hierarchy carries the primary visual architecture with disciplined baseline rhythm and intentional micro-captions.",
    identities: ["artist", "brand"],
    aspectRatios: ["4:5", "9:16", "16:9", "print_a4", "1:1"],
    supportedFormats: ["epk", "press_kit", "presentation", "business_document", "poster", "editorial_carousel", "social_announcement", "lyric_sheet"],
    unsuitableFormats: ["pure_product_macro", "ambient_textless_canvas"],
    bestFor: [
      "Artist EPKs, tour/release announcements, and lyric visuals",
      "Brand thought-leadership carousels, investor decks, company profiles, and B2B proposals",
      "Editorial launch posters where headline clarity drives conversion",
    ],
    avoidWhen: [
      "Wordless atmospheric visualizers or physical packaging photography where product silhouette is the hero",
    ],
    visualGrammar: {
      focalPoint: "Expressive outlined + solid condensed display headline contrasted against restrained eyebrow metadata and layered photography.",
      hierarchy: "Oversized condensed display headline (Level 1) -> crisp photographic/cover cut-in (Level 2) -> structured footer proof (Level 3).",
      typographyTreatment: "High display-to-body scale ratio (3:1+), outlined echo strokes, tight condensed leading, and razor-sharp editorial rules.",
      gridAndSpacing: "6-column or 12-column Swiss baseline grid with deliberate torn-edge or cropped negative-space gutters.",
      colorApplication: "High-contrast obsidian/bone polarity punctuated by a disciplined Artist DNA spot accent.",
    },
    motifKeywords: ["epk", "press", "editorial", "announcement", "deck", "presentation", "proposal", "document", "lyric", "headline", "typography"],
  },
  {
    id: "asymmetric_editorial",
    name: "Asymmetric Tension & Off-Grid Balance",
    category: "editorial",
    summary:
      "Dynamic off-center counterbalance pairing sculptural imagery on one axis with counter-weighted typography and deliberate void space on the opposite axis.",
    identities: ["artist", "brand"],
    aspectRatios: ["4:5", "16:9", "1:1", "9:16"],
    supportedFormats: ["cover_art", "lookbook", "social_carousel", "fashion_campaign", "music_teaser", "web_hero", "poster"],
    unsuitableFormats: ["compliance_form", "dense_spreadsheet", "invoice"],
    bestFor: [
      "4:5 Instagram/editorial teasers & fashion/beauty/music lookbook frames",
      "Modern artist EP/album covers seeking gallery sensibility instead of symmetrical centering",
      "16:9 website hero storytelling combining copy column with atmospheric photography",
    ],
    avoidWhen: [
      "Strict regulatory documentation or compact multi-SKU e-commerce comparison tables",
    ],
    visualGrammar: {
      focalPoint: "Rule-of-thirds primary visual anchor (monochrome/duotone photo or sleeve crop) offset cleanly against counter-weighted outlined type.",
      hierarchy: "Asymmetric torn/masked focal zone -> directional chrome chain/rule line -> condensed typographic counterweight.",
      typographyTreatment: "Split-column captioning and oversized outlined vertical/horizontal display counters contrasting monospace micro-specs.",
      gridAndSpacing: "Asymmetric 7/5 or 8/4 column tension with unobstructed matte charcoal breathing quadrant.",
      colorApplication: "Deep obsidian/concrete tonal anchor on heavy side; crisp DNA accent hue reserved for action stamps and counterweight rules.",
    },
    motifKeywords: ["asymmetric", "editorial", "lookbook", "fashion", "gallery", "magazine", "teaser", "alt", "rnb", "soul"],
  },
  {
    id: "negative_space_minimal",
    name: "Negative-Space Minimalist Frame",
    category: "minimalist",
    summary:
      "Restrained luxury composition relying on generous emptiness, micro-scale focal object, and quiet precision rather than visual noise.",
    identities: ["artist", "brand"],
    aspectRatios: ["1:1", "4:5", "16:9", "print_a4"],
    supportedFormats: ["cover_art", "brand_identity", "luxury_campaign", "packaging", "stationery", "web_hero", "social_post"],
    unsuitableFormats: ["festival_lineup_flyer", "flash_sale_multi_offer", "menu_full_catalog"],
    bestFor: [
      "Luxury skincare, boutique hospitality, fine craft, and refined SaaS brand identities",
      "Acoustic, ambient, neoclassical, or refined R&B/pop single artwork",
      "Quiet confidence announcements and minimalist packaging inserts",
    ],
    avoidWhen: [
      "High-urgency discount bursts, dense multi-offer promos, or packed event lineups",
    ],
    visualGrammar: {
      focalPoint: "Micro-contained focal artifact occupying 20%–35% of frame surrounded by deliberate quiet field.",
      hierarchy: "Tonal field atmosphere -> crisp isolated focal point -> whisper-weight typographic signature.",
      typographyTreatment: "Small refined caps or crisp lightweight grotesque set cleanly along bottom or center baseline.",
      gridAndSpacing: "35%+ uninterrupted negative space; zero decorative stickers or unprompted badges.",
      colorApplication: "Monochromatic or two-tone surface restraint honoring locked brand surface & accent tokens.",
    },
    motifKeywords: ["minimal", "luxury", "quiet", "clean", "space", "ambient", "acoustic", "fine", "refined", "studio"],
  },
  {
    id: "modular_grid_system",
    name: "Modular Bento & Multi-Cell Grid",
    category: "structured_grid",
    summary:
      "Structured multi-cell layout uniting varied artifacts—tracklists, product specs, menu categories, or proof points—into a cohesive visual system.",
    identities: ["brand", "artist"],
    aspectRatios: ["print_a4", "4:5", "16:9", "1:1"],
    supportedFormats: ["menu_design", "brochure", "catalog", "carousel", "tracklist", "brand_guidelines", "social_kit", "presentation"],
    unsuitableFormats: ["single_emotional_cover_art", "ambient_9_16_canvas"],
    bestFor: [
      "Hospitality menus, retail product catalogs, and service comparison carousels",
      "Release deluxe tracklist cards, merch capsule lookbooks, and Brand Foundation Kits",
      "Multi-pillar pitch deck overview slides",
    ],
    avoidWhen: [
      "Single-track emotional cover artwork where 1px thumbnail legibility requires one unified image",
    ],
    visualGrammar: {
      focalPoint: "1 anchor hero module (2x span) paired with balanced supporting information tiles.",
      hierarchy: "Primary module anchor -> sequential numbered/badged sub-cells -> consistent grid footer.",
      typographyTreatment: "Tabular monospace labels + clean sans-serif titles scaled consistently per module tier.",
      gridAndSpacing: "Uniform inner cell padding and 12–16px hairline dividers keeping visual calm.",
      colorApplication: "Neutral structured cells with primary brand accent strictly highlighting the lead CTA or signature item.",
    },
    motifKeywords: ["menu", "catalog", "kit", "brochure", "grid", "tracklist", "carousel", "comparison", "features", "specs", "pillars"],
  },
  {
    id: "layered_collage_texture",
    name: "Tactile Layered Collage & Analog Texture",
    category: "collage",
    summary:
      "Multi-plane tactile composition blending photographed cutouts, halftone/paper grain, torn edge frames, and expressive layered typography.",
    identities: ["artist", "brand"],
    aspectRatios: ["1:1", "4:5", "9:16"],
    supportedFormats: ["cover_art", "merch_drop", "event_flyer", "social_story", "mixtape_artwork", "culture_campaign"],
    unsuitableFormats: ["investor_deck", "legal_contract", "medical_clinical_brief", "formal_letterhead"],
    bestFor: [
      "Hip-hop, alt-rock, indie, and street-culture releases or mixtape packages",
      "Apparel drops, pop-up experiences, and youth/culture-led hospitality or retail promos",
      "Expressive tour countdowns and visual lyric zines",
    ],
    avoidWhen: [
      "Corporate investor presentations, legal/financial documents, or clinical healthcare materials",
    ],
    visualGrammar: {
      focalPoint: "High-contrast photographic cutout or cover framed by torn-paper deckle lips, transparent polywrap sheen, and metallic chrome hardware.",
      hierarchy: "Layered B&W/duotone subject plane -> distressed paper/plastic wrap + frosted tape plane -> outlined kinetic display type.",
      typographyTreatment: "Heavy condensed uppercase paired with hollow outlined display titles and mono archival stamps; zero muddy overlap.",
      gridAndSpacing: "Controlled Z-depth overlap keeping critical event/release copy inside high-contrast torn or masked clear zones.",
      colorApplication: "Desaturated charcoal/concrete archival ground lifted by 1–2 razor-sharp high-saturation Artist DNA accent hits.",
    },
    motifKeywords: ["collage", "texture", "analog", "zine", "mixtape", "hiphop", "indie", "alt", "merch", "drop", "street", "culture"],
  },
  {
    id: "geometric_framing",
    name: "Architectural Geometric Framing",
    category: "geometric",
    summary:
      "Precision geometric apertures—circular portals, split diagonals, architectural borders—directing eye flow with engineered visual discipline.",
    identities: ["artist", "brand"],
    aspectRatios: ["1:1", "16:9", "4:5", "9:16"],
    supportedFormats: ["cover_art", "brand_identity", "tech_campaign", "youtube_banner", "web_hero", "album_artwork", "digital_kit"],
    unsuitableFormats: ["rustic_bakery_menu", "handcrafted_floral_invite"],
    bestFor: [
      "Electronic, techno, synthwave, pop, and futuristic artist visuals",
      "Fintech, SaaS, AI/tech consulting, and industrial/architectural brand campaigns",
      "Digital Brand Kits, YouTube headers, and responsive multi-aspect crops",
    ],
    avoidWhen: [
      "Warm artisanal food or organic handcrafted storytelling where rigid frames feel sterile",
    ],
    visualGrammar: {
      focalPoint: "Subject or visual scene cropped precisely inside a primary geometric portal or split plane.",
      hierarchy: "Hard geometric aperture -> internal focal subject -> aligned edge-rule typography.",
      typographyTreatment: "Clean geometric sans-serif or technical monospace anchored to frame vertices.",
      gridAndSpacing: "Strict mathematical symmetry or golden-ratio split lines with crisp hairline borders.",
      colorApplication: "Deep architectural slate/obsidian grounds punctuated by razor-sharp brand accent strokes.",
    },
    motifKeywords: ["geometric", "architectural", "portal", "split", "tech", "saas", "electronic", "banner", "digital", "modern", "system"],
  },
  {
    id: "product_spotlight_macro",
    name: "Product Spotlight & Macro Materiality",
    category: "product_spotlight",
    summary:
      "Studio-lit macro product or physical-edition hero framing celebrating silhouette, surface texture, packaging craft, and zero visual distraction.",
    identities: ["brand", "artist"],
    aspectRatios: ["1:1", "4:5", "9:16", "16:9"],
    supportedFormats: ["product_launch", "ecommerce_ad", "packaging", "menu_hero", "vinyl_merch_showcase", "social_ad", "promotional_banner"],
    unsuitableFormats: ["artist_biography_epk", "text_only_announcement", "legal_agreement"],
    bestFor: [
      "Retail/DTC flagship SKU launches, beverage/culinary hero dishes, beauty bottles, and hardware",
      "Artist limited-edition vinyl, cassette, and merch capsule showcases",
      "High-converting social ads and product catalog covers",
    ],
    avoidWhen: [
      "Text-driven editorial biographies, press sheets, or abstract non-physical services without visual props",
    ],
    visualGrammar: {
      focalPoint: "3/4 studio-lit physical product/dish angled dynamically with sculpted specular highlights.",
      hierarchy: "Tactile object surface -> grounded cast shadow/pedestal -> crisp benefit/offer lockup.",
      typographyTreatment: "Restrained commercial clarity: concise product name + 1 key differentiator.",
      gridAndSpacing: "Generous studio sweep backdrop ensuring clean crop adaptability from 1:1 to 9:16.",
      colorApplication: "Surface tone harmonizing with product material while holding brand signature accent contrast.",
    },
    motifKeywords: ["product", "sku", "launch", "packaging", "dish", "bottle", "merch", "vinyl", "macro", "retail", "ecommerce", "food", "skincare"],
  },
  {
    id: "narrative_photographic",
    name: "Narrative Environmental Photography",
    category: "photographic",
    summary:
      "Story-first environmental scene placing the artist, founder, or customer inside an evocative real-world atmosphere with cinema color grading.",
    identities: ["artist", "brand"],
    aspectRatios: ["16:9", "4:5", "9:16", "1:1"],
    supportedFormats: ["web_hero", "visualizer_still", "press_photo", "hospitality_campaign", "founder_story", "youtube_thumbnail", "brand_film"],
    unsuitableFormats: ["micro_favicon", "dense_invoice_table"],
    bestFor: [
      "Boutique hospitality venues, wellness studios, coaching brands, and founder storytelling",
      "Artist press eras, music video stills, 16:9 YouTube banners, and behind-the-scenes docs",
      "Human-centric brand moments (anniversaries, community appreciation, live events)",
    ],
    avoidWhen: [
      "Micro icon deliverables or strict multi-cell product price sheets",
    ],
    visualGrammar: {
      focalPoint: "Subject interacting authentically within depth-rich foreground/background environmental lighting.",
      hierarchy: "Environmental mood & light -> human emotion/action -> unobtrusive subtitle/brand mark.",
      typographyTreatment: "Subtle cinematic title lockup placed in low-detail shadow/sky safe zone.",
      gridAndSpacing: "Cinematic 2.39:1 / 16:9 horizon discipline or natural 4:5 headroom framing.",
      colorApplication: "Cohesive cinema grade tuned to workspace palette temperatures without harsh artificial tinting.",
    },
    motifKeywords: ["story", "scene", "cinematic", "film", "venue", "lifestyle", "founder", "hospitality", "community", "event", "behind", "press"],
  },
  {
    id: "high_impact_typographic",
    name: "High-Impact Kinetic Poster System",
    category: "kinetic_typo",
    summary:
      "Bold condensed display typography engineered for vertical motion loops, tour posters, flash drops, and scroll-stopping mobile hooks.",
    identities: ["artist", "brand"],
    aspectRatios: ["9:16", "4:5", "1:1"],
    supportedFormats: ["reel_cover", "tiktok_hook", "spotify_canvas", "lyric_video", "countdown_graphic", "promo_flyer", "concert_poster"],
    unsuitableFormats: ["investor_report", "long_form_brochure", "corporate_letterhead", "quiet_luxury_packaging"],
    bestFor: [
      "9:16 Reels, TikTok teasers, Spotify Canvas kinetic frames, and release countdown bursts",
      "Time-sensitive promotional drops, tour dates, event tickets, and high-energy launches",
    ],
    avoidWhen: [
      "Long-form multi-paragraph reading material, quiet luxury packaging, or formal business stationery",
    ],
    visualGrammar: {
      focalPoint: "Stacked solid + hollow-outlined condensed headline lockup anchored across cropped high-contrast artist/artwork plates.",
      hierarchy: "2–4 word condensed hook + outlined echo -> crisp factual event/CTA band -> distressed grain + chrome/tape anchor details.",
      typographyTreatment: "Ultra-bold condensed grotesque with tight leading, hollow 2px–3px outline strokes, and stark backing scrims for 100% legibility.",
      gridAndSpacing: "Diagonal or asymmetric poster rhythm respecting mobile & square safe margins (min 56px outer clear buffer on 1080×1080).",
      colorApplication: "High-voltage contrast pairing locked DNA primary accent + bone white against deep obsidian ink ground.",
    },
    motifKeywords: ["reel", "tiktok", "shorts", "canvas", "countdown", "motion", "kinetic", "poster", "flyer", "promo", "drop", "tour", "hook"],
  },
];

export interface CompositionSelectionInput {
  identityType: "artist" | "brand";
  serviceType?: string;
  format?: string;
  aspectRatio?: CompositionAspect | string;
  platform?: string;
  title?: string;
  briefText?: string;
  dnaKeywords?: string[];
  memoryDirectives?: string[];
  avoidFamilies?: string[];
  recentFamilyCounts?: Record<string, number>;
}

export interface CompositionRecommendation {
  family: CompositionFamily;
  fitScore: number;
  rationale: string[];
  executionNotes: string;
}

export interface CompositionSelectionResult {
  recommended: CompositionRecommendation;
  alternatives: CompositionRecommendation[];
  rejectedOrUnsuitable: Array<{ familyId: string; name: string; reason: string }>;
  appliedAspectRatio: CompositionAspect;
  formatKey: string;
}

export function inferTargetFormatAndAspect(input: {
  serviceType?: string;
  format?: string;
  aspectRatio?: string;
  platform?: string;
  title?: string;
  briefText?: string;
}): { formatKey: string; aspectRatio: CompositionAspect } {
  const combined = `${input.serviceType || ""} ${input.format || ""} ${input.platform || ""} ${input.title || ""} ${input.briefText || ""}`.toLowerCase();

  let aspectRatio: CompositionAspect = "1:1";
  const primarySpec = `${input.serviceType || ""} ${input.format || ""} ${input.platform || ""}`.toLowerCase();
  if (input.aspectRatio === "1:1" || input.aspectRatio === "4:5" || input.aspectRatio === "9:16" || input.aspectRatio === "16:9" || input.aspectRatio === "print_a4") {
    aspectRatio = input.aspectRatio;
  } else if (/(9:16|reel|tiktok|story|stories|shorts|canvas|visualizer|vertical|lyric_video|motion)/.test(combined)) {
    aspectRatio = "9:16";
  } else if (/(16:9|youtube|banner|website|hero|deck|presentation|pitch|slide|landscape|widescreen)/.test(combined)) {
    aspectRatio = "16:9";
  } else if (/(a4|print|menu|brochure|flyer|document|invoice|letterhead|proposal|epk|one_sheet|press_kit)/.test(combined)) {
    aspectRatio = "print_a4";
  } else if (/(single_artwork|album_artwork|cover_art|1:1|\bsingle cover\b|\balbum cover\b)/.test(`${primarySpec} ${input.title || ""}`.toLowerCase())) {
    aspectRatio = "1:1";
  } else if (/(4:5|carousel|feed|portrait|lookbook|instagram)/.test(combined)) {
    aspectRatio = "4:5";
  }

  let formatKey = "social_post";
  if (/(cover_art|cover_artwork|single_artwork|album_artwork|\bcover\b|\bartwork\b|\balbum\b|\bsingle\b|\bmixtape\b)/.test(combined)) formatKey = "cover_art";
  else if (/\b(epk|press)\b/.test(combined)) formatKey = "epk";
  else if (/(motion_visualizer|spotify_canvas|\bcanvas\b|\breel\b|\btiktok\b|\bshorts\b|\bmotion\b|\bvisualizer\b|\blyric\b)/.test(combined)) formatKey = "reel_cover";
  else if (/\bmenu\b/.test(combined)) formatKey = "menu_design";
  else if (/\b(deck|presentation|pitch)\b/.test(combined)) formatKey = "presentation";
  else if (/\b(document|invoice|letterhead|proposal|contract)\b/.test(combined)) formatKey = "business_document";
  else if (/\b(brochure|flyer|marketing)\b|marketing_materials/.test(combined)) formatKey = "brochure";
  else if (/(product_launch|\bproduct\b|\bsku\b|\bmerch\b|\bpackaging\b|\bbottle\b|\bdish\b)/.test(combined)) formatKey = "product_launch";
  else if (/\bcarousel\b/.test(combined)) formatKey = "editorial_carousel";
  else if (/(brand_identity|\bidentity\b|\blogo\b)/.test(combined)) formatKey = "brand_identity";
  else if (/\b(web|hero|digital)\b/.test(combined)) formatKey = "web_hero";

  return { formatKey, aspectRatio };
}

export function selectCompositionDirections(input: CompositionSelectionInput): CompositionSelectionResult {
  const { formatKey, aspectRatio } = inferTargetFormatAndAspect(input);
  const fullText = `${input.serviceType || ""} ${input.format || ""} ${input.platform || ""} ${input.title || ""} ${input.briefText || ""} ${(input.dnaKeywords || []).join(" ")} ${(input.memoryDirectives || []).join(" ")}`.toLowerCase();
  const avoidSet = new Set(input.avoidFamilies || []);
  const recentCounts = input.recentFamilyCounts || {};

  const scored: CompositionRecommendation[] = [];
  const rejectedOrUnsuitable: Array<{ familyId: string; name: string; reason: string }> = [];

  for (const family of COMPOSITION_FAMILIES) {
    // Check hard incompatibility signals first
    if (!family.identities.includes(input.identityType)) {
      rejectedOrUnsuitable.push({
        familyId: family.id,
        name: family.name,
        reason: `Intended primarily for ${family.identities.join("/")} context.`,
      });
      continue;
    }

    const formatBlacklisted = family.unsuitableFormats.some((uf) => formatKey.includes(uf) || fullText.includes(uf.replace(/_/g, " ")));
    if (formatBlacklisted) {
      rejectedOrUnsuitable.push({
        familyId: family.id,
        name: family.name,
        reason: `Unsuitable for '${formatKey.replace(/_/g, " ")}' (${family.avoidWhen[0] || "format mismatch"}).`,
      });
      continue;
    }

    if (aspectRatio === "9:16" && !family.aspectRatios.includes("9:16")) {
      rejectedOrUnsuitable.push({
        familyId: family.id,
        name: family.name,
        reason: `Unsuitable for vertical 9:16 aspect ratio (supports ${family.aspectRatios.join(", ")}).`,
      });
      continue;
    }

    if (
      formatKey === "cover_art" &&
      (family.id === "modular_grid_system" || (family.id === "product_spotlight_macro" && !fullText.includes("vinyl") && !fullText.includes("physical")))
    ) {
      if (family.id === "modular_grid_system") {
        rejectedOrUnsuitable.push({
          familyId: family.id,
          name: family.name,
          reason: "Multi-cell grid reduces thumbnail clarity for primary 1:1 streaming cover artwork.",
        });
        continue;
      }
    }

    if ((formatKey === "business_document" || formatKey === "presentation") && family.id === "layered_collage_texture") {
      rejectedOrUnsuitable.push({
        familyId: family.id,
        name: family.name,
        reason: "Layered collage textures undermine formal readability in documents and presentations.",
      });
      continue;
    }

    let score = 45;
    const rationale: string[] = [];

    if (family.aspectRatios.includes(aspectRatio)) {
      score += 18;
      rationale.push(`Native fit for ${aspectRatio} frame geometry.`);
    } else {
      score -= 10;
    }

    if (family.supportedFormats.some((sf) => sf === formatKey || formatKey.includes(sf) || sf.includes(formatKey))) {
      score += 22;
      rationale.push(`Built for ${formatKey.replace(/_/g, " ")} deliverables.`);
    }

    // Domain-specific alignment boosts
    if (input.identityType === "artist" && formatKey === "cover_art" && ["subject_centered_hero", "asymmetric_editorial", "negative_space_minimal", "layered_collage_texture", "geometric_framing"].includes(family.id)) {
      score += 14;
      rationale.push("Strong DSP thumbnail legibility & release focal strength.");
    }
    if (input.identityType === "brand" && formatKey === "product_launch" && family.id === "product_spotlight_macro") {
      score += 24;
      rationale.push("Prioritizes physical product/SKU craft without clutter.");
    }
    if ((formatKey === "epk" || formatKey === "presentation" || formatKey === "business_document") && ["typography_led_editorial", "modular_grid_system"].includes(family.id)) {
      score += 22;
      rationale.push("Prioritizes structured readability and executive polish.");
    }
    if (aspectRatio === "9:16" && ["high_impact_typographic", "narrative_photographic", "subject_centered_hero"].includes(family.id)) {
      score += 16;
      rationale.push("Built around mobile vertical safe zones (9:16).");
    }

    // Keyword resonance with brief, DNA & creative memory
    let keywordHits = 0;
    for (const kw of family.motifKeywords) {
      if (fullText.includes(kw)) keywordHits += 1;
    }
    if (keywordHits > 0) {
      score += Math.min(18, keywordHits * 5);
      rationale.push(`Resonates with brief & DNA cues (${keywordHits} signals).`);
    }

    // Anti-repetition penalty if repeated recently in workspace history
    const priorUses = recentCounts[family.id] || 0;
    if (priorUses >= 2 || avoidSet.has(family.id)) {
      score -= Math.min(32, priorUses * 14 + (avoidSet.has(family.id) ? 14 : 0));
      rationale.push(`Deprioritized due to ${priorUses} recent uses in workspace history.`);
    } else if (priorUses === 0) {
      score += 8;
      rationale.push("Fresh composition direction not overused in recent work.");
    }

    if (rationale.length === 0) {
      rationale.push(family.summary);
    }

    const executionNotes = `${family.visualGrammar.focalPoint} Typography: ${family.visualGrammar.typographyTreatment} Spacing: ${family.visualGrammar.gridAndSpacing}`;

    scored.push({
      family,
      fitScore: Math.max(1, Math.min(100, score)),
      rationale,
      executionNotes,
    });
  }

  scored.sort((a, b) => b.fitScore - a.fitScore);
  const recommended = scored[0] || {
    family: COMPOSITION_FAMILIES[0],
    fitScore: 60,
    rationale: ["Baseline hero framing selected as safe default."],
    executionNotes: COMPOSITION_FAMILIES[0].visualGrammar.focalPoint,
  };
  const alternatives = scored.slice(1, 5);

  return {
    recommended,
    alternatives,
    rejectedOrUnsuitable: rejectedOrUnsuitable.slice(0, 6),
    appliedAspectRatio: aspectRatio,
    formatKey,
  };
}

// ============================================================================
// PILLAR 2 — GROUNDED ANTI-REPETITION INTELLIGENCE
// ============================================================================

export interface AntiRepetitionPattern {
  dimension:
    | "composition_family"
    | "visual_hierarchy"
    | "typography_treatment"
    | "color_direction"
    | "concept_or_motif";
  severity: "low" | "moderate" | "high";
  summary: string;
  evidenceItems: Array<{ sourceType: "job" | "asset" | "memory"; id: string; title: string; date?: string }>;
}

export interface AntiRepetitionAnalysis {
  repetitionRisk: "low" | "moderate" | "high";
  historyCount: number;
  preservedIdentityConstants: string[];
  detectedPatterns: AntiRepetitionPattern[];
  explanations: string[];
  suggestedAlternatives: Array<{
    familyId: string;
    name: string;
    reason: string;
  }>;
}

const STOPWORDS = new Set([
  "with", "from", "that", "this", "your", "brand", "artist", "creative", "release", "project",
  "assets", "asset", "campaign", "cover", "social", "design", "studio", "production", "custom",
  "work", "pack", "kit", "make", "need", "into", "over", "using", "high", "modern", "premium",
]);

function extractContentTokens(text: string): string[] {
  return Array.from(
    new Set(
      String(text || "")
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter((t) => t.length >= 4 && !STOPWORDS.has(t))
    )
  );
}

export function extractPreservedIdentityConstants(params: {
  identityType: "artist" | "brand";
  artistDNA?: (ArtistDNARecord & Record<string, any>) | null;
  brandCore?: (BrandCoreRecord & Record<string, any>) | null;
  brandDNA?: (BrandDNARecord & Record<string, any>) | null;
  memory?: CreativeMemoryRecord | null;
}): string[] {
  const constants: string[] = [];
  if (params.identityType === "brand") {
    const dnaVis =
      params.brandDNA && typeof params.brandDNA.visualIdentity === "object"
        ? (params.brandDNA.visualIdentity as Record<string, any>)
        : null;
    const colors = [
      ...(params.brandCore?.colorPalette || []).map((c) => `${c.name || c.role || "color"} (${c.hex})`),
      ...(Array.isArray(dnaVis?.colors) ? dnaVis.colors : []),
    ].filter(Boolean);
    if (colors.length > 0) {
      constants.push(`Locked Brand Palette: ${Array.from(new Set(colors)).slice(0, 5).join(", ")}`);
    }
    const fonts = [
      params.brandCore?.typographyPairing?.heading,
      params.brandCore?.typographyPairing?.body,
      ...(Array.isArray(dnaVis?.fonts) ? dnaVis.fonts : []),
    ].filter(Boolean);
    if (fonts.length > 0) {
      constants.push(`Locked Typography System: ${Array.from(new Set(fonts)).join(" / ")}`);
    }
    const hasLogo = Boolean(
      params.brandCore?.logoAssets?.primaryLogoUrl ||
        params.brandCore?.logoUrl ||
        params.brandCore?.logoUsageNotes
    );
    if (hasLogo) {
      const notes = params.brandCore?.logoUsageNotes || params.brandCore?.brandGuidelinesText;
      constants.push(
        `Brand Logo Rules${notes ? `: ${String(notes).slice(0, 120)}` : " preserved"}`
      );
    }
  } else {
    const vi = getApprovedCreativeIdentity(params.artistDNA);
    if (vi && typeof vi === "object") {
      const versionTag = vi.versionNumber ? ` v${vi.versionNumber}` : "";
      const viPalette = [
        vi.colorPalette?.primary,
        vi.colorPalette?.secondary,
        vi.colorPalette?.accent,
        vi.colorPalette?.canvas,
      ].filter(Boolean);
      if (viPalette.length > 0) {
        constants.push(`Approved Visual Identity Palette (${vi.directionName || "active"}${versionTag}): ${viPalette.join(", ")}`);
      }
      if (vi.typographyDirection?.headingFont || vi.typographyDirection?.bodyFont) {
        constants.push(
          `Approved Visual Identity Typography: ${[vi.typographyDirection.headingFont, vi.typographyDirection.bodyFont].filter(Boolean).join(" / ")}`
        );
      }
      if (vi.photographyTreatment) {
        constants.push(`Photography Treatment: ${String(vi.photographyTreatment).slice(0, 140)}`);
      }
      if (Array.isArray(vi.imageryRules) && vi.imageryRules.length > 0) {
        constants.push(`Visual Identity Imagery: ${vi.imageryRules.slice(0, 2).join("; ")}`);
      }
      if (Array.isArray(vi.consistencyRules) && vi.consistencyRules.length > 0) {
        constants.push(`Consistency Reference (non-rigid): ${vi.consistencyRules.slice(0, 2).join("; ")}`);
      }
    }
    const pal = params.artistDNA?.preferredColours || params.artistDNA?.colorPalette;
    const palette = [pal?.primary, pal?.secondary, pal?.accent].filter(Boolean);
    if (palette.length > 0) {
      constants.push(`Artist Signature Palette: ${palette.join(", ")}`);
    }
    const typoPrefs = params.artistDNA?.typographyPreferences;
    const typo = [typoPrefs?.heading, typoPrefs?.body, params.artistDNA?.typography].filter(Boolean);
    if (typo.length > 0) {
      constants.push(`Artist Typography Preference: ${typo.join(" / ")}`);
    }
  }
  if (params.memory?.visualRules && params.memory.visualRules.length > 0) {
    constants.push(`Confirmed Visual Rules: ${params.memory.visualRules.slice(0, 3).join("; ")}`);
  }
  return constants;
}

function recencyWeight(isoDate?: string): number {
  if (!isoDate) return 0.7;
  const ts = new Date(isoDate).getTime();
  if (!Number.isFinite(ts)) return 0.7;
  const days = Math.max(0, (Date.now() - ts) / 86400000);
  if (days <= 30) return 1.0;
  if (days <= 90) return 0.75;
  return 0.45;
}

export function analyzeAntiRepetition(params: {
  identityType: "artist" | "brand";
  serviceType?: string;
  format?: string;
  aspectRatio?: string;
  title?: string;
  briefText?: string;
  candidateFamilyId?: string;
  releaseId?: string;
  productId?: string;
  momentId?: string;
  currentJobId?: string;
  jobs: ProductionJobRecord[];
  assets: AssetRecord[];
  requests?: CreativeRequestRecord[];
  memoryItems: CreativeMemoryItemRecord[];
  artistDNA?: (ArtistDNARecord & Record<string, any>) | null;
  brandCore?: (BrandCoreRecord & Record<string, any>) | null;
  brandDNA?: (BrandDNARecord & Record<string, any>) | null;
  memory?: CreativeMemoryRecord | null;
}): AntiRepetitionAnalysis {
  const preservedIdentityConstants = extractPreservedIdentityConstants(params);

  const otherJobs = (params.jobs || []).filter(
    (j) => j.id !== params.currentJobId && j.status !== "CANCELLED"
  );
  const deliveredAssets = (params.assets || []).filter(
    (a) => a.metadata?.deliveryFromJobId !== params.currentJobId || !params.currentJobId
  );

  // Deduplicate delivered asset copies tied to an already inspected job so we don't double count 1 delivery as 2
  const inspectedJobIds = new Set(otherJobs.map((j) => j.id));
  const independentAssets = deliveredAssets.filter(
    (a) => !a.metadata?.deliveryFromJobId || !inspectedJobIds.has(String(a.metadata.deliveryFromJobId))
  );

  const historyCount = otherJobs.length + independentAssets.length;
  const recentFamilyCounts: Record<string, number> = {};
  const familyEvidence: Record<string, Array<{ sourceType: "job" | "asset"; id: string; title: string; date?: string }>> = {};

  for (const job of otherJobs) {
    const famId =
      (job as any).creativeDirection?.compositionFamilyId ||
      (job as any).metadata?.compositionFamilyId;
    if (famId) {
      const w = recencyWeight(job.updatedAt || job.createdAt);
      const scopeBoost =
        (params.releaseId && job.releaseId === params.releaseId) ||
        (params.productId && (job as any).productId === params.productId) ||
        (params.momentId && (job as any).momentId === params.momentId)
          ? 1.35
          : 1;
      recentFamilyCounts[famId] = (recentFamilyCounts[famId] || 0) + w * scopeBoost;
      familyEvidence[famId] = familyEvidence[famId] || [];
      familyEvidence[famId].push({
        sourceType: "job",
        id: job.id,
        title: job.serviceName || job.projectTitle || job.id,
        date: job.updatedAt || job.createdAt,
      });
    }
  }

  for (const asset of independentAssets) {
    const famId =
      asset.metadata?.compositionFamilyId ||
      asset.metadata?.creativeDirection?.compositionFamilyId;
    if (famId) {
      const w = recencyWeight(asset.createdAt);
      recentFamilyCounts[famId] = (recentFamilyCounts[famId] || 0) + w;
      familyEvidence[famId] = familyEvidence[famId] || [];
      familyEvidence[famId].push({
        sourceType: "asset",
        id: asset.id,
        title: asset.name,
        date: asset.createdAt,
      });
    }
  }

  if (historyCount === 0) {
    const selection = selectCompositionDirections({
      identityType: params.identityType,
      serviceType: params.serviceType,
      format: params.format,
      aspectRatio: params.aspectRatio,
      title: params.title,
      briefText: params.briefText,
    });
    return {
      repetitionRisk: "low",
      historyCount: 0,
      preservedIdentityConstants,
      detectedPatterns: [],
      explanations: [
        "No prior workspace deliveries or production jobs exist yet; creative direction space is open while preserving any configured identity palette/typography.",
      ],
      suggestedAlternatives: [selection.recommended, ...selection.alternatives].slice(0, 3).map((rec) => ({
        familyId: rec.family.id,
        name: rec.family.name,
        reason: rec.rationale[0] || rec.family.summary,
      })),
    };
  }

  const detectedPatterns: AntiRepetitionPattern[] = [];
  const explanations: string[] = [];

  // 1. Check composition family repetition
  const roundedCounts: Record<string, number> = {};
  for (const [fid, weight] of Object.entries(recentFamilyCounts)) {
    roundedCounts[fid] = Math.round(weight * 10) / 10;
  }

  const targetFamId = params.candidateFamilyId;
  const overusedFamilies = Object.entries(recentFamilyCounts)
    .filter(([, weight]) => weight >= 1.5)
    .sort((a, b) => b[1] - a[1]);

  if (targetFamId && (recentFamilyCounts[targetFamId] || 0) >= 1.4) {
    const fam = COMPOSITION_FAMILIES.find((f) => f.id === targetFamId);
    const ev = (familyEvidence[targetFamId] || []).slice(0, 4);
    const sev = recentFamilyCounts[targetFamId] >= 2.2 ? "high" : "moderate";
    detectedPatterns.push({
      dimension: "composition_family",
      severity: sev,
      summary: `Selected composition family '${fam?.name || targetFamId}' already appears ${ev.length} time(s) in recent workspace production.`,
      evidenceItems: ev,
    });
    explanations.push(
      `Composition family '${fam?.name || targetFamId}' risks structural monotony because recent output(s) (${ev.map((e) => e.title).join(", ")}) already rely on this layout grammar.`
    );
  } else if (!targetFamId && overusedFamilies.length > 0) {
    const [topFamId] = overusedFamilies[0];
    const fam = COMPOSITION_FAMILIES.find((f) => f.id === topFamId);
    const ev = (familyEvidence[topFamId] || []).slice(0, 4);
    detectedPatterns.push({
      dimension: "composition_family",
      severity: recentFamilyCounts[topFamId] >= 2.4 ? "high" : "moderate",
      summary: `Recent workspace work leans heavily on '${fam?.name || topFamId}' (${ev.length} items).`,
      evidenceItems: ev,
    });
    explanations.push(
      `Recent deliverables (${ev.map((e) => e.title).join(", ")}) repeat '${fam?.name || topFamId}'; pivot to a fresh layout architecture.`
    );
  }

  // 2. Check conceptual / visual motif / hierarchy overlap across real job briefs + asset names/tags (excluding locked brand hex/font names)
  const lockedLowerTerms = new Set(
    [
      params.brandCore?.brandName,
      params.artistDNA?.stageName,
      params.artistDNA?.artistName,
      params.artistDNA?.artistIdentity,
      params.brandCore?.typographyPairing?.heading,
      params.brandCore?.typographyPairing?.body,
      ...(params.brandCore?.colorPalette || []).flatMap((c) => [
        c.name,
        c.hex,
        String(c.hex || "").replace(/^#/, ""),
      ]),
    ]
      .filter(Boolean)
      .flatMap((s) => String(s).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean))
  );
  const currentTokens = extractContentTokens(`${params.title || ""} ${params.briefText || ""}`).filter(
    (t) => !lockedLowerTerms.has(t)
  );

  if (currentTokens.length >= 2) {
    const conceptMatches: Array<{ sourceType: "job" | "asset"; id: string; title: string; date?: string; overlap: string[] }> = [];
    const linkedReqs = new Map((params.requests || []).map((r) => [r.id, r]));

    for (const job of otherJobs.slice(0, 12)) {
      const req = job.requestId ? linkedReqs.get(job.requestId) : undefined;
      const histText = `${job.serviceName} ${job.projectTitle || ""} ${req?.title || ""} ${req?.briefDetails || req?.description || ""} ${(job as any).creativeDirection?.motifTags?.join(" ") || ""}`;
      const histTokens = new Set(extractContentTokens(histText));
      const overlap = currentTokens.filter((t) => histTokens.has(t));
      if (overlap.length >= 3) {
        conceptMatches.push({
          sourceType: "job",
          id: job.id,
          title: req?.title || job.serviceName,
          date: job.updatedAt || job.createdAt,
          overlap,
        });
      }
    }

    for (const asset of independentAssets.slice(0, 15)) {
      const histText = `${asset.name} ${(asset.tags || []).join(" ")} ${asset.metadata?.serviceName || ""}`;
      const histTokens = new Set(extractContentTokens(histText));
      const overlap = currentTokens.filter((t) => histTokens.has(t));
      if (overlap.length >= 3) {
        conceptMatches.push({
          sourceType: "asset",
          id: asset.id,
          title: asset.name,
          date: asset.createdAt,
          overlap,
        });
      }
    }

    if (conceptMatches.length > 0) {
      const sharedMotifs = Array.from(new Set(conceptMatches.flatMap((m) => m.overlap))).slice(0, 6);
      const sev = conceptMatches.length >= 2 || sharedMotifs.length >= 4 ? "high" : "moderate";
      detectedPatterns.push({
        dimension: "concept_or_motif",
        severity: sev,
        summary: `High conceptual/motif overlap (${sharedMotifs.join(", ")}) with ${conceptMatches.length} prior workspace item(s).`,
        evidenceItems: conceptMatches.slice(0, 4).map(({ sourceType, id, title, date }) => ({ sourceType, id, title, date })),
      });
      explanations.push(
        `Visual motif and concept cues (${sharedMotifs.join(", ")}) closely mirror prior output(s): ${conceptMatches.slice(0, 3).map((m) => m.title).join(", ")}. Preserve your locked palette/fonts while evolving the visual metaphor.`
      );
    }
  }

  // 3. Check typography or color direction lock notes vs creative memory repetition warnings
  const avoidMemorySignals = (params.memoryItems || []).filter(
    (m) =>
      m.status === "active" &&
      !m.supersededByMemoryId &&
      (m.category === "rule" || m.tags?.some((t) => ["avoid", "repetition", "revision_feedback"].includes(t)))
  );
  for (const mem of avoidMemorySignals.slice(0, 5)) {
    const memTokens = extractContentTokens(`${mem.title} ${mem.content}`);
    const overlap = currentTokens.filter((t) => memTokens.includes(t));
    if (overlap.length >= 2 && /avoid|don't|never|repeat|stale|revision/.test(mem.content.toLowerCase())) {
      detectedPatterns.push({
        dimension: "visual_hierarchy",
        severity: "moderate",
        summary: `Brief echoes motif flagged in Creative Memory ('${mem.title}').`,
        evidenceItems: [{ sourceType: "memory", id: mem.id, title: mem.title, date: mem.updatedAt }],
      });
      explanations.push(`Creative Memory note '${mem.title}' flags caution around repeating: ${overlap.join(", ")}.`);
    }
  }

  const avoidFamilies = new Set<string>([
    ...overusedFamilies.map(([fid]) => fid),
    ...(targetFamId && (recentFamilyCounts[targetFamId] || 0) >= 1.4 ? [targetFamId] : []),
  ]);

  const alternativeSelection = selectCompositionDirections({
    identityType: params.identityType,
    serviceType: params.serviceType,
    format: params.format,
    aspectRatio: params.aspectRatio,
    title: params.title,
    briefText: params.briefText,
    avoidFamilies: Array.from(avoidFamilies),
    recentFamilyCounts: Object.fromEntries(
      Object.entries(recentFamilyCounts).map(([k, v]) => [k, Math.ceil(v)])
    ),
  });

  const candidateAlternatives = [alternativeSelection.recommended, ...alternativeSelection.alternatives]
    .filter((rec) => !avoidFamilies.has(rec.family.id))
    .slice(0, 3)
    .map((rec) => ({
      familyId: rec.family.id,
      name: rec.family.name,
      reason: rec.rationale[0] || rec.family.summary,
    }));

  const hasHigh = detectedPatterns.some((p) => p.severity === "high");
  const hasModerate = detectedPatterns.some((p) => p.severity === "moderate");
  const repetitionRisk: "low" | "moderate" | "high" = hasHigh ? "high" : hasModerate ? "moderate" : "low";

  if (detectedPatterns.length === 0) {
    explanations.push(
      `Evaluated ${historyCount} historical item(s); no compositional or conceptual repetition detected. Locked identity constants remain preserved.`
    );
  }

  return {
    repetitionRisk,
    historyCount,
    preservedIdentityConstants,
    detectedPatterns,
    explanations,
    suggestedAlternatives: candidateAlternatives,
  };
}

// ============================================================================
// PILLAR 3 — CREATIVE QUALITY RUBRICS & HUMAN ART DIRECTION OVERRIDE
// ============================================================================

export interface TechnicalRubricCheck {
  id: string;
  label: string;
  status: "pass" | "warning" | "fail";
  detail: string;
}

export interface ArtDirectionJudgment {
  id: string;
  dimension: string;
  assessment: "strong" | "review_recommended" | "needs_direction";
  guidance: string;
}

export interface HumanArtDirectionOverride {
  decision: "approved_by_human" | "revision_directed_by_human" | "override_warnings";
  decidedBy: string;
  decidedByName: string;
  decidedByRole: string;
  decidedAt: string;
  rationale: string;
  overriddenCheckIds?: string[];
}

export interface CreativeQualityRubricResult {
  advisoryOnly: true;
  autoDecisionPerformed: false;
  technicalRequirements: TechnicalRubricCheck[];
  artDirectionJudgments: ArtDirectionJudgment[];
  readinessVerdict:
    | "ready_for_human_review"
    | "needs_brief_clarification"
    | "needs_art_direction_revision"
    | "technical_blocker";
  effectiveStatus: string;
  humanOverride?: HumanArtDirectionOverride;
}

export function evaluateCreativeQualityRubric(params: {
  identityType: "artist" | "brand";
  title?: string;
  briefText?: string;
  serviceType?: string;
  format?: string;
  aspectRatio?: string;
  selectedComposition?: CompositionFamily | null;
  compositionResult?: CompositionSelectionResult;
  antiRepetition?: AntiRepetitionAnalysis;
  artistDNA?: (ArtistDNARecord & Record<string, any>) | null;
  brandCore?: (BrandCoreRecord & Record<string, any>) | null;
  brandDNA?: (BrandDNARecord & Record<string, any>) | null;
  memoryConflicts?: Array<{ summary: string }>;
  releaseCoverReady?: boolean;
  isNonCoverReleaseAsset?: boolean;
  job?: ProductionJobRecord | null;
  humanOverride?: HumanArtDirectionOverride | null;
}): CreativeQualityRubricResult {
  const technicalRequirements: TechnicalRubricCheck[] = [];
  const artDirectionJudgments: ArtDirectionJudgment[] = [];

  // 1. Technical check: Brief & title completeness
  const cleanTitle = String(params.title || params.job?.serviceName || "").trim();
  const cleanBrief = String(params.briefText || "").trim();
  if (!cleanTitle) {
    technicalRequirements.push({
      id: "brief_title",
      label: "Deliverable Title Present",
      status: "fail",
      detail: "A clear title/deliverable name is required before production staging.",
    });
  } else {
    technicalRequirements.push({
      id: "brief_title",
      label: "Deliverable Title Present",
      status: "pass",
      detail: `Scoped as '${cleanTitle}'.`,
    });
  }

  if (cleanBrief.length < 20) {
    technicalRequirements.push({
      id: "brief_clarity",
      label: "Brief Specification Depth",
      status: "warning",
      detail: "Brief is very short (<20 characters); clarify audience, mood, or target platform to avoid guesswork.",
    });
  } else {
    technicalRequirements.push({
      id: "brief_clarity",
      label: "Brief Specification Depth",
      status: "pass",
      detail: `Brief provides ${cleanBrief.length} characters of production context.`,
    });
  }

  // 2. Technical check: Format & aspect ratio resolution
  const inferred = inferTargetFormatAndAspect({
    serviceType: params.serviceType || params.job?.serviceId,
    format: params.format,
    aspectRatio: params.aspectRatio,
    title: cleanTitle,
    briefText: cleanBrief,
  });
  technicalRequirements.push({
    id: "format_spec",
    label: "Format & Aspect Ratio Spec",
    status: "pass",
    detail: `Resolved target spec: ${inferred.formatKey.replace(/_/g, " ")} (${inferred.aspectRatio}).`,
  });

  // 3. Technical check: Canonical identity context availability
  const hasIdentityBaseline =
    params.identityType === "brand"
      ? Boolean(params.brandCore?.brandName || params.brandDNA?.industry || params.brandDNA?.businessCategory)
      : Boolean(
          params.artistDNA?.stageName ||
            params.artistDNA?.artistName ||
            params.artistDNA?.artistIdentity ||
            params.artistDNA?.visualDirection
        );
  technicalRequirements.push({
    id: "identity_baseline",
    label: params.identityType === "brand" ? "Brand Core & DNA Baseline" : "Artist DNA Baseline",
    status: hasIdentityBaseline ? "pass" : "warning",
    detail: hasIdentityBaseline
      ? "Canonical palette, tone, and identity boundaries are loaded."
      : `Missing rich ${params.identityType === "brand" ? "Brand Core/DNA" : "Artist DNA"}; production relies strictly on brief instructions.`,
  });

  // 4. Technical check: Artist Cover-First gating awareness (advisory flag, never mutates state)
  if (params.identityType === "artist" && params.isNonCoverReleaseAsset && params.releaseCoverReady === false) {
    technicalRequirements.push({
      id: "cover_first_anchor",
      label: "Release Cover-First Anchor",
      status: "warning",
      detail: "Release cover artwork is not yet approved/delivered; downstream release assets should confirm visual anchor direction.",
    });
  }

  // 5. Technical check: Deliverable media URL & safe review version checks when inspecting a job
  if (params.job) {
    const deliverables = params.job.deliverables || [];
    if (deliverables.length === 0) {
      technicalRequirements.push({
        id: "deliverables_defined",
        label: "Deliverable Packages Defined",
        status: "fail",
        detail: "Job has zero deliverable packages configured.",
      });
    } else {
      const allVersions = deliverables.flatMap((d) => d.versions || []);
      const clientVisibleVersions = allVersions.filter(
        (v) => (v.status as string) !== "internal" && v.status !== "internal_review"
      );
      const invalidUrls = allVersions.filter(
        (v) =>
          (v.previewUrl && !validateAssetUrlField(v.previewUrl, "previewUrl").ok) ||
          (v.fileUrl && !validateAssetUrlField(v.fileUrl, "fileUrl").ok)
      );
      if (invalidUrls.length > 0) {
        technicalRequirements.push({
          id: "deliverable_media_safety",
          label: "Deliverable Asset Media Validity",
          status: "fail",
          detail: `${invalidUrls.length} deliverable version(s) contain unsafe or unsupported media URLs.`,
        });
      } else if (allVersions.length > 0 && clientVisibleVersions.length === 0) {
        technicalRequirements.push({
          id: "client_review_proof",
          label: "Client-Review Proof Staging",
          status: "warning",
          detail: "Only internal draft versions exist so far; stage a client-review proof before client sign-off or final delivery.",
        });
      } else {
        technicalRequirements.push({
          id: "deliverable_media_safety",
          label: "Deliverable Asset Media Validity",
          status: clientVisibleVersions.length > 0 ? "pass" : "warning",
          detail:
            clientVisibleVersions.length > 0
              ? `${clientVisibleVersions.length} verified client-reviewable version(s) attached across ${deliverables.length} package(s).`
              : `${deliverables.length} package(s) scoped; awaiting initial production upload.`,
        });
      }
    }
  }

  // ---- Subjective / Directional Art-Direction Judgments (Non-binding Guidance) ----
  const selectedFam = params.selectedComposition || params.compositionResult?.recommended?.family;
  if (selectedFam) {
    const isRejected = params.compositionResult?.rejectedOrUnsuitable?.some(
      (r) => r.familyId === selectedFam.id
    );
    const fitsAspect = selectedFam.aspectRatios.includes(inferred.aspectRatio);
    artDirectionJudgments.push({
      id: "composition_suitability",
      dimension: "Visual Composition & Aspect Fit",
      assessment: isRejected ? "needs_direction" : fitsAspect ? "strong" : "review_recommended",
      guidance: isRejected
        ? `'${selectedFam.name}' conflicts with ${inferred.formatKey.replace(/_/g, " ")} constraints; consider ${params.compositionResult?.recommended.family.name || "an editorial alternative"}.`
        : `'${selectedFam.name}' supports ${inferred.aspectRatio} hierarchy: ${selectedFam.visualGrammar.focalPoint}`,
    });
  }

  // Brand/Artist avoid terms compliance check
  const avoidTerms = [
    ...(params.brandCore?.voiceAndTone?.dontSay || []),
    ...(params.brandDNA?.thingsToAvoid || []),
    ...(Array.isArray(params.artistDNA?.contentTone?.donts) ? params.artistDNA.contentTone.donts : []),
    ...(params.artistDNA?.thingsToAvoid || []),
  ]
    .map((t) => String(t || "").trim())
    .filter((t) => t.length >= 3);
  const briefLower = `${cleanTitle} ${cleanBrief}`.toLowerCase();
  const collidedAvoidTerms = avoidTerms.filter((term) => briefLower.includes(term.toLowerCase()));

  if (collidedAvoidTerms.length > 0) {
    artDirectionJudgments.push({
      id: "guardrail_avoid_check",
      dimension: "Identity Guardrails & Avoid Rules",
      assessment: "needs_direction",
      guidance: `Brief mentions restricted/avoid term(s): ${collidedAvoidTerms.join(", ")}. Confirm with client or Art Director before production.`,
    });
  } else if (params.memoryConflicts && params.memoryConflicts.length > 0) {
    artDirectionJudgments.push({
      id: "memory_conflict_check",
      dimension: "Creative Memory Consistency",
      assessment: "review_recommended",
      guidance: `Detected ${params.memoryConflicts.length} conflicting directive(s) in Creative Memory; clarify which directive governs this deliverable.`,
    });
  } else {
    artDirectionJudgments.push({
      id: "guardrail_avoid_check",
      dimension: "Identity Guardrails & Avoid Rules",
      assessment: "strong",
      guidance: "No conflict with Brand/Artist avoid rules or active Creative Memory guardrails.",
    });
  }

  if (params.antiRepetition) {
    artDirectionJudgments.push({
      id: "originality_diversity",
      dimension: "Anti-Repetition & Creative Originality",
      assessment:
        params.antiRepetition.repetitionRisk === "high"
          ? "needs_direction"
          : params.antiRepetition.repetitionRisk === "moderate"
          ? "review_recommended"
          : "strong",
      guidance:
        params.antiRepetition.explanations[0] ||
        "Composition diverges appropriately from recent deliveries while preserving identity constants.",
    });
  }

  const hasTechFail = technicalRequirements.some((c) => c.status === "fail");
  const hasTechWarning = technicalRequirements.some((c) => c.status === "warning");
  const needsArtDirection = artDirectionJudgments.some((j) => j.assessment === "needs_direction");

  let readinessVerdict: CreativeQualityRubricResult["readinessVerdict"] = "ready_for_human_review";
  if (hasTechFail) readinessVerdict = "technical_blocker";
  else if (needsArtDirection) readinessVerdict = "needs_art_direction_revision";
  else if (hasTechWarning) readinessVerdict = "needs_brief_clarification";

  const override = params.humanOverride || undefined;
  const effectiveStatus = override
    ? override.decision === "approved_by_human"
      ? "Human Art Director Approved (Override Authoritative)"
      : override.decision === "override_warnings"
      ? "Human Art Director Overrode Rubric Warnings"
      : "Human Art Director Directed Revision"
    : readinessVerdict === "ready_for_human_review"
    ? "Advisory Checks Clear — Awaiting Human Sign-Off"
    : readinessVerdict === "technical_blocker"
    ? "Technical Requirement Attention Flagged (Advisory)"
    : readinessVerdict === "needs_art_direction_revision"
    ? "Art Direction Review Recommended (Human Decision Required)"
    : "Brief Clarification Recommended (Advisory)";

  return {
    advisoryOnly: true,
    autoDecisionPerformed: false,
    technicalRequirements,
    artDirectionJudgments,
    readinessVerdict,
    effectiveStatus,
    humanOverride: override,
  };
}

// ============================================================================
// CROSS-SURFACE CAPTION INTELLIGENCE & ANTI-REPETITION ENGINE
// Shared by Release Campaign Kits, Promo Pack (10), and Artist Presence Studio
// ============================================================================

export interface CaptionFeedbackDirectives {
  approvedNotes: string[];
  revisionLessons: string[];
  rejectedReasons: string[];
  avoidedOpeners: string[];
  preferConcise: boolean;
  preferStorytelling: boolean;
  avoidHypePunctuation: boolean;
}

export interface ArtistCaptionIntelligenceContext {
  workspaceId: string;
  artistName: string;
  primaryGenre: string;
  subgenres: string[];
  location: string;
  bioExcerpt: string;
  soundDescription: string;
  moodKeywords: string[];
  voiceTraits: string[];
  avoidRules: string[];
  approvedIdentityDirection?: string;
  approvedIdentityMood?: string;
  feedbackDirectives: CaptionFeedbackDirectives;
  recentCaptions: string[];
}

export interface CaptionSimilarityResult {
  maxSimilarity: number;
  openerCollision: boolean;
  ctaCollision: boolean;
  matchedSnippet: string | null;
  reason: string | null;
}

export interface CaptionCandidateOption {
  structureId: string;
  caption: string;
  cta: string;
  hashtags?: string[];
  styleTags?: Array<"concise" | "story" | "question" | "direct" | "craft" | "identity">;
}

function normalizeWordsForCaptionSimilarity(text: string): string[] {
  return String(text || "")
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/#[a-z0-9_]+/g, " ")
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 2);
}

function extractOpenerKey(text: string): string {
  const words = normalizeWordsForCaptionSimilarity(text);
  return words.slice(0, 4).join(" ");
}

function extractTailLine(text: string): string {
  const lines = String(text || "")
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean);
  return (lines[lines.length - 1] || "").toLowerCase().replace(/[^a-z0-9\s]/g, "").trim();
}

export function computeCaptionSimilarity(
  candidate: string,
  previousCaptions: string[]
): CaptionSimilarityResult {
  const cleanCandidate = String(candidate || "").trim();
  if (!cleanCandidate || !Array.isArray(previousCaptions) || previousCaptions.length === 0) {
    return {
      maxSimilarity: 0,
      openerCollision: false,
      ctaCollision: false,
      matchedSnippet: null,
      reason: null,
    };
  }

  const candWords = normalizeWordsForCaptionSimilarity(cleanCandidate);
  const candTrigrams = new Set<string>();
  for (let i = 0; i <= candWords.length - 3; i++) {
    candTrigrams.add(`${candWords[i]} ${candWords[i + 1]} ${candWords[i + 2]}`);
  }
  const candOpener = extractOpenerKey(cleanCandidate);
  const candTail = extractTailLine(cleanCandidate);

  let maxSimilarity = 0;
  let openerCollision = false;
  let ctaCollision = false;
  let matchedSnippet: string | null = null;
  let reason: string | null = null;

  for (const prev of previousCaptions) {
    const cleanPrev = String(prev || "").trim();
    if (!cleanPrev) continue;
    const prevWords = normalizeWordsForCaptionSimilarity(cleanPrev);
    const prevOpener = extractOpenerKey(cleanPrev);
    const prevTail = extractTailLine(cleanPrev);

    if (candOpener && prevOpener && candOpener === prevOpener) {
      openerCollision = true;
      matchedSnippet = cleanPrev.slice(0, 90);
      reason = `Repeated opening phrase ("${candOpener}")`;
      maxSimilarity = Math.max(maxSimilarity, 0.78);
    }

    if (candTail && prevTail && candTail.length >= 10 && candTail === prevTail) {
      ctaCollision = true;
      maxSimilarity = Math.max(maxSimilarity, 0.55);
    }

    if (candTrigrams.size > 0 && prevWords.length >= 3) {
      const prevSet = new Set<string>();
      for (let i = 0; i <= prevWords.length - 3; i++) {
        prevSet.add(`${prevWords[i]} ${prevWords[i + 1]} ${prevWords[i + 2]}`);
      }
      let inter = 0;
      candTrigrams.forEach((tg) => {
        if (prevSet.has(tg)) inter += 1;
      });
      const union = candTrigrams.size + prevSet.size - inter;
      const jaccard = union > 0 ? inter / union : 0;
      if (jaccard > maxSimilarity) {
        maxSimilarity = jaccard;
        if (!matchedSnippet && jaccard >= 0.3) {
          matchedSnippet = cleanPrev.slice(0, 90);
          reason = `High wording overlap (${Math.round(jaccard * 100)}%) with prior caption`;
        }
      }
    }
  }

  return {
    maxSimilarity: Number(maxSimilarity.toFixed(3)),
    openerCollision,
    ctaCollision,
    matchedSnippet,
    reason,
  };
}

export function scrubCaptionAvoidTerms(text: string, avoidTerms: string[]): string {
  let out = String(text || "").trim();
  for (const rawTerm of avoidTerms || []) {
    const clean = String(rawTerm || "").trim();
    if (clean.length < 3) continue;
    const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re = new RegExp(`\\b${escaped}\\b`, "gi");
    out = out.replace(re, "");
  }
  return out.replace(/\s{2,}/g, " ").replace(/\s+([,.!?])/g, "$1").trim();
}

export function extractArtistCaptionIntelligenceContext(
  dbLike: {
    getWorkspaceById?: (id: string) => any;
    getArtistDNA?: (id: string) => any;
    getCreativeMemoryItems?: (id?: string) => CreativeMemoryItemRecord[];
    getArtistContentItems?: (id?: string) => any[];
    getArtistContentRevisions?: (id?: string, itemId?: string) => any[];
    getArtistContentApprovals?: (id?: string, itemId?: string) => any[];
    getReleases?: (id?: string, opts?: any) => any[];
  },
  workspaceId: string
): ArtistCaptionIntelligenceContext {
  const ws = dbLike.getWorkspaceById ? dbLike.getWorkspaceById(workspaceId) : null;
  const dna = (dbLike.getArtistDNA ? dbLike.getArtistDNA(workspaceId) : null) as
    | (ArtistDNARecord & Record<string, any>)
    | null;
  const approvedIdentity = getApprovedCreativeIdentity(dna);

  const artistName = String(
    dna?.stageName || dna?.artistName || dna?.artistIdentity || ws?.name || "Artist"
  ).trim();
  const primaryGenre = String(
    dna?.primaryGenre || dna?.genre || ws?.genreOrNiche || "Contemporary"
  ).trim();
  const subgenres: string[] = Array.isArray(dna?.subgenres)
    ? dna.subgenres.map((s: any) => String(s || "").trim()).filter(Boolean)
    : [];
  const location = String(dna?.location || "").trim();
  const bioExcerpt = String(dna?.bio || dna?.story || "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 220);
  const soundDescription = String(dna?.soundDescription || dna?.creativeDirection || "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 160);

  const moodKeywords: string[] = Array.isArray(dna?.moodKeywords)
    ? dna.moodKeywords.map((m: any) => String(m || "").trim()).filter(Boolean)
    : [];

  const voiceTraits: string[] = Array.from(
    new Set(
      [
        ...(Array.isArray(dna?.contentTone?.traits) ? dna.contentTone.traits : []),
        ...(Array.isArray(dna?.voiceTone?.traits) ? dna.voiceTone.traits : []),
        ...(typeof dna?.tone === "string" ? [dna.tone] : []),
      ]
        .map((t: any) => String(t || "").trim())
        .filter((t) => t.length >= 2)
    )
  ).slice(0, 10);

  const avoidRules: string[] = Array.from(
    new Set(
      [
        ...(Array.isArray(dna?.contentTone?.donts) ? dna.contentTone.donts : []),
        ...(Array.isArray(dna?.thingsToAvoid) ? dna.thingsToAvoid : []),
        ...(Array.isArray(approvedIdentity?.avoidRules) ? approvedIdentity.avoidRules : []),
      ]
        .map((t: any) => String(t || "").trim())
        .filter((t) => t.length >= 3)
    )
  ).slice(0, 18);

  const memoryItems = dbLike.getCreativeMemoryItems
    ? dbLike.getCreativeMemoryItems(workspaceId)
    : [];
  const contentItems = dbLike.getArtistContentItems
    ? dbLike.getArtistContentItems(workspaceId)
    : [];
  const revisions = dbLike.getArtistContentRevisions
    ? dbLike.getArtistContentRevisions(workspaceId)
    : [];
  const approvals = dbLike.getArtistContentApprovals
    ? dbLike.getArtistContentApprovals(workspaceId)
    : [];
  const releases = dbLike.getReleases ? dbLike.getReleases(workspaceId, { includeArchived: true }) : [];

  const approvedNotes: string[] = [];
  const revisionLessons: string[] = [];
  const rejectedReasons: string[] = [];
  const avoidedOpeners: string[] = [];
  const recentCaptions: string[] = [];

  for (const m of memoryItems) {
    if (m.status !== "active") continue;
    const memCategory = String(m.category || "");
    if (memCategory === "guardrail" || memCategory === "brand_rule") {
      if (m.content) avoidRules.push(String(m.content).slice(0, 80));
    }
    if (memCategory === "voice_tone" || memCategory === "presence_preference" || memCategory === "feedback_lesson") {
      if (String(m.title || "").toLowerCase().includes("avoid") || String(m.content || "").toLowerCase().includes("disliked")) {
        revisionLessons.push(String(m.content || "").slice(0, 140));
      } else if (m.content) {
        approvedNotes.push(String(m.content).slice(0, 140));
      }
    }
  }

  for (const rev of revisions.slice(-15)) {
    if (rev?.message) revisionLessons.push(String(rev.message).slice(0, 140));
  }
  for (const app of approvals.slice(-20)) {
    if (app?.decision === "approved" && app?.note) {
      approvedNotes.push(String(app.note).slice(0, 120));
    } else if (app?.decision === "revision_requested" && app?.note) {
      revisionLessons.push(String(app.note).slice(0, 140));
    } else if (app?.decision === "rejected" && app?.note) {
      rejectedReasons.push(String(app.note).slice(0, 140));
    }
  }

  const orderedContent = [...contentItems].sort((a, b) =>
    String(b.updatedAt || b.createdAt || "").localeCompare(String(a.updatedAt || a.createdAt || ""))
  );
  for (const item of orderedContent.slice(0, 24)) {
    if (item.artistDecision === "rejected" || item.rejectionReason) {
      if (item.rejectionReason) rejectedReasons.push(String(item.rejectionReason).slice(0, 140));
      if (item.captionDraft) {
        const op = extractOpenerKey(item.captionDraft);
        if (op) avoidedOpeners.push(op);
      }
    } else if (item.artistDecision === "revision_requested") {
      if (item.captionDraft) {
        const op = extractOpenerKey(item.captionDraft);
        if (op) avoidedOpeners.push(op);
      }
    }
    if (item.captionDraft && String(item.captionDraft).trim().length > 10) {
      recentCaptions.push(String(item.captionDraft).trim());
    }
  }

  for (const rel of releases.slice(0, 6)) {
    const pkg = rel?.campaignPackage;
    if (!pkg) continue;
    for (const deliv of pkg.deliverables || []) {
      if (deliv.adjustmentReason) {
        revisionLessons.push(String(deliv.adjustmentReason).slice(0, 140));
      }
      if (deliv.approvalStatus === "adjustment_requested" && deliv.caption) {
        const op = extractOpenerKey(deliv.caption);
        if (op) avoidedOpeners.push(op);
      }
      if (deliv.caption && recentCaptions.length < 40) {
        recentCaptions.push(String(deliv.caption).trim());
      }
    }
    for (const post of pkg.promoPack?.posts || []) {
      if (post.adjustmentReason) {
        revisionLessons.push(String(post.adjustmentReason).slice(0, 140));
      }
      if (post.caption && recentCaptions.length < 50) {
        recentCaptions.push(String(post.caption).trim());
      }
    }
  }

  const combinedLessons = [...revisionLessons, ...rejectedReasons, ...voiceTraits].join(" ").toLowerCase();
  const preferConcise =
    /\b(short|shorter|concise|brief|less text|too long|punchy|minimal)\b/.test(combinedLessons);
  const preferStorytelling =
    /\b(story|personal|deeper|context|human|vulnerable|behind|narrative|meaning)\b/.test(combinedLessons);
  const avoidHypePunctuation =
    /\b(no hype|less hype|not salesy|corny|cringe|too promo|exclamation|clickbait)\b/.test(combinedLessons);

  return {
    workspaceId,
    artistName,
    primaryGenre,
    subgenres,
    location,
    bioExcerpt,
    soundDescription,
    moodKeywords,
    voiceTraits,
    avoidRules: Array.from(new Set(avoidRules)),
    approvedIdentityDirection: approvedIdentity?.directionName || undefined,
    approvedIdentityMood: approvedIdentity?.visualMood || undefined,
    feedbackDirectives: {
      approvedNotes: Array.from(new Set(approvedNotes)).slice(0, 6),
      revisionLessons: Array.from(new Set(revisionLessons)).slice(0, 6),
      rejectedReasons: Array.from(new Set(rejectedReasons)).slice(0, 6),
      avoidedOpeners: Array.from(new Set(avoidedOpeners)).slice(0, 8),
      preferConcise,
      preferStorytelling,
      avoidHypePunctuation,
    },
    recentCaptions: Array.from(new Set(recentCaptions)).slice(0, 40),
  };
}

export function selectBestNonRepetitiveCaption(params: {
  candidates: CaptionCandidateOption[];
  previousCaptions: string[];
  avoidTerms?: string[];
  feedbackDirectives?: CaptionFeedbackDirectives;
  preferredStartIndex?: number;
  maxChars?: number;
}): {
  selected: CaptionCandidateOption;
  similarity: CaptionSimilarityResult;
  score: number;
} {
  const { candidates, previousCaptions, avoidTerms = [], feedbackDirectives } = params;
  const startIdx = Math.abs(params.preferredStartIndex ?? 0) % Math.max(1, candidates.length);
  const maxChars = params.maxChars ?? 360;

  let best = candidates[startIdx] || candidates[0];
  let bestScore = -Infinity;
  let bestSimilarity: CaptionSimilarityResult = {
    maxSimilarity: 0,
    openerCollision: false,
    ctaCollision: false,
    matchedSnippet: null,
    reason: null,
  };

  for (let offset = 0; offset < candidates.length; offset++) {
    const cand = candidates[(startIdx + offset) % candidates.length];
    let cleanedCaption = scrubCaptionAvoidTerms(cand.caption, avoidTerms);
    if (feedbackDirectives?.avoidHypePunctuation) {
      cleanedCaption = cleanedCaption.replace(/!+/g, ".").replace(/\.{2,}/g, ".");
    }
    if (cleanedCaption.length > maxChars) {
      cleanedCaption = cleanedCaption.slice(0, Math.max(48, maxChars - 1)).trimEnd() + "…";
    }
    const sim = computeCaptionSimilarity(cleanedCaption, previousCaptions);
    const openerKey = extractOpenerKey(cleanedCaption);
    const rejectedOpenerHit = Boolean(
      feedbackDirectives?.avoidedOpeners?.some((ao) => ao === openerKey)
    );

    let score = 100 - sim.maxSimilarity * 120;
    if (sim.openerCollision) score -= 55;
    if (sim.ctaCollision) score -= 22;
    if (rejectedOpenerHit) score -= 70;

    if (feedbackDirectives?.preferConcise) {
      if (cleanedCaption.length <= 165) score += 16;
      if (cand.styleTags?.includes("concise") || cand.styleTags?.includes("direct")) score += 12;
    }
    if (feedbackDirectives?.preferStorytelling) {
      if (cand.styleTags?.includes("story") || cand.styleTags?.includes("identity")) score += 18;
    }
    // Slight deterministic diversity tie-breaker honoring startIdx
    score -= offset * 0.4;

    if (score > bestScore) {
      bestScore = score;
      bestSimilarity = sim;
      best = {
        ...cand,
        caption: cleanedCaption,
        cta: scrubCaptionAvoidTerms(cand.cta, avoidTerms) || cand.cta,
      };
    }
  }

  return {
    selected: best,
    similarity: bestSimilarity,
    score: Number(bestScore.toFixed(2)),
  };
}

export function buildIntelligentPromoPostCopy(params: {
  postKey: string;
  postTitle: string;
  creativePurpose: string;
  index: number;
  artistContext: ArtistCaptionIntelligenceContext;
  releaseTitle: string;
  releaseType: string;
  releaseDate?: string;
  songStory?: string;
  smartLinkUrl?: string;
  details: Record<string, string | undefined>;
  previousCaptionsInPack: string[];
}): {
  caption: string;
  cta: string;
  hashtags: string[];
  platformCaptions: Record<string, string>;
} {
  const { artistContext, releaseTitle, details, previousCaptionsInPack } = params;
  const artist = artistContext.artistName;
  const genre = artistContext.primaryGenre;
  const city = artistContext.location;
  const story = String(params.songStory || "").replace(/\s+/g, " ").trim().slice(0, 130);
  const sound = artistContext.soundDescription;
  const cleanTitle = String(releaseTitle || "New Release").trim();
  const handleNote = details.socialHandle ? ` Follow ${details.socialHandle}.` : "";
  const linkUrl =
    details.downloadUrl && /^https?:\/\//i.test(details.downloadUrl)
      ? details.downloadUrl
      : params.smartLinkUrl && /^https?:\/\//i.test(params.smartLinkUrl)
      ? params.smartLinkUrl
      : "";

  const candidates: CaptionCandidateOption[] = [];
  switch (params.postKey) {
    case "promo_01_next_gig":
    case "promo_01_single_cover":
      candidates.push(
        {
          structureId: "promo_gig_details",
          styleTags: ["direct"],
          caption:
            details.gigVenue || details.gigCity
              ? `${artist} takes "${cleanTitle}" live${details.gigVenue ? ` at ${details.gigVenue}` : ""}${
                  details.gigCity ? ` (${details.gigCity})` : ""
                }${details.gigDate ? ` on ${details.gigDate}` : ""}.${
                  details.gigDoorsTime ? ` ${details.gigDoorsTime}.` : ""
                }${details.ticketUrl ? ` Tickets: ${details.ticketUrl}` : ""}`
              : `Live show framing ready for ${artist}'s "${cleanTitle}" set — confirm your venue, city, and doors time before posting so listeners know where to pull up.`,
          cta: details.ticketUrl ? "Grab live tickets" : "Confirm venue & share",
        },
        {
          structureId: "promo_gig_story",
          styleTags: ["story"],
          caption:
            details.gigTitle || details.gigVenue
              ? `Hearing "${cleanTitle}" live in the room hits differently. Catch ${artist}${
                  details.gigTitle ? ` for ${details.gigTitle}` : ""
                }${details.gigCity ? ` in ${details.gigCity}` : ""}${
                  details.gigDate ? ` · ${details.gigDate}` : ""
                }.`
              : `Stage announcement poster prepared for "${cleanTitle}" by ${artist} — add your verified room, city, and set time before sharing.`,
          cta: "See live dates",
        }
      );
      break;
    case "promo_02_night_club":
    case "promo_02_gig_promo":
      candidates.push(
        {
          structureId: "promo_club_set",
          styleTags: ["direct"],
          caption:
            details.clubName || details.clubCity
              ? `Midnight floor check: ${artist} brings "${cleanTitle}"${
                  details.clubName ? ` to ${details.clubName}` : ""
                }${details.clubCity ? `, ${details.clubCity}` : ""}${
                  details.clubDate ? ` · ${details.clubDate}` : ""
                }${details.clubTime ? ` (${details.clubTime})` : ""}.`
              : `Nocturnal club performance card framed around "${cleanTitle}" by ${artist} — built for late-night sound systems and room announcements.`,
          cta: "Pull up to the night set",
        },
        {
          structureId: "promo_club_concise",
          styleTags: ["concise"],
          caption: `Low-end tuned for late rooms: "${cleanTitle}" (${artist})${
            details.clubName ? ` live @ ${details.clubName}` : ""
          }.${handleNote}`,
          cta: "Tag your night crew",
        }
      );
      break;
    case "promo_03_weekend_tour":
    case "promo_03_club_night":
      candidates.push(
        {
          structureId: "promo_tour_routing",
          styleTags: ["direct"],
          caption:
            details.tourTitle || details.tourCities
              ? `${details.tourTitle || `"${cleanTitle}" Weekend Run`} with ${artist}${
                  details.tourDatesSummary ? ` (${details.tourDatesSummary})` : ""
                }${details.tourCities ? ` — stops in ${details.tourCities}` : ""}.`
              : `Multi-stop weekend routing poster prepared for ${artist}'s "${cleanTitle}" run — fill in your confirmed cities and weekend dates to lock the schedule.`,
          cta: details.ticketUrl ? "Lock your city date" : "Add tour stops & share",
        },
        {
          structureId: "promo_tour_story",
          styleTags: ["story", "concise"],
          caption: `Three nights, full live arrangement around "${cleanTitle}" (${genre}) by ${artist}${
            details.tourCities ? ` across ${details.tourCities}` : city ? ` departing from ${city}` : ""
          }.`,
          cta: "Check the weekend route",
        }
      );
      break;
    case "promo_04_artist_poster":
      candidates.push(
        {
          structureId: "promo_poster_identity",
          styleTags: ["identity", "story"],
          caption: `${artist}${city ? ` — ${city}` : ""}. ${
            artistContext.bioExcerpt || sound || `Building a distinct ${genre} world brick by brick.`
          }${artistContext.approvedIdentityDirection ? ` Visual direction: ${artistContext.approvedIdentityDirection}.` : ""}`,
          cta: "Step into the catalog",
        },
        {
          structureId: "promo_poster_concise",
          styleTags: ["concise"],
          caption: `For listeners discovering ${artist} for the first time: start with "${cleanTitle}" and the visual world behind it.`,
          cta: "Follow the journey",
        }
      );
      break;
    case "promo_05_out_now":
      candidates.push(
        {
          structureId: "promo_outnow_direct",
          styleTags: ["direct"],
          caption: `"${cleanTitle}" by ${artist} is officially out everywhere.${
            story ? ` ${story}` : ` ${genre} crafted for repeat listens.`
          }${linkUrl ? ` Stream: ${linkUrl}` : ""}`,
          cta: linkUrl ? "Stream everywhere" : "Press play today",
        },
        {
          structureId: "promo_outnow_question",
          styleTags: ["question", "concise"],
          caption: `Day-one rotation check: "${cleanTitle}" (${artist}) is live now. Which bar or pocket stood out on your first listen?`,
          cta: "Drop your first reaction",
        }
      );
      break;
    case "promo_06_booking_promo":
    case "promo_06_music_booking":
      candidates.push(
        {
          structureId: "promo_booking_pro",
          styleTags: ["direct", "concise"],
          caption:
            details.bookingEmail || details.bookingAgent
              ? `Live bookings, festivals & press inquiries for ${artist} ("${cleanTitle}" / ${genre}):${
                  details.bookingAgent ? ` Rep: ${details.bookingAgent}.` : ""
                }${details.bookingEmail ? ` Email: ${details.bookingEmail}` : ""}${
                  details.bookingPhone ? ` · ${details.bookingPhone}` : ""
                }`
              : `Official booking & promoter press flyer for ${artist} (${genre}${city ? ` · ${city}` : ""}). Add your confirmed booking contact details before publishing.`,
          cta: details.bookingEmail ? "Send booking inquiry" : "Add booking contact",
        },
        {
          structureId: "promo_booking_curators",
          styleTags: ["identity"],
          caption: `Booking calendar open for ${artist} in ${genre} following "${cleanTitle}" — festival slots, live bands, and acoustic showcases.`,
          cta: "Request promoter info",
        }
      );
      break;
    case "promo_07_mixtape_download":
      candidates.push(
        {
          structureId: "promo_dl_direct",
          styleTags: ["direct"],
          caption: `Save or grab "${cleanTitle}" by ${artist} for offline listening and DJ crates.${
            details.downloadUrl ? ` Direct hub: ${details.downloadUrl}` : ""
          }`,
          cta: details.downloadUrl ? "Get the track" : "Add to your library",
        },
        {
          structureId: "promo_dl_crate",
          styleTags: ["concise"],
          caption: `DJ & playlist curator pass for "${cleanTitle}" (${genre}) — clean master and cover ready for rotation.`,
          cta: "Add to your crate",
        }
      );
      break;
    case "promo_08_listening_party":
      candidates.push(
        {
          structureId: "promo_party_invite",
          styleTags: ["story", "direct"],
          caption:
            details.listeningPartyVenue || details.listeningPartyDate
              ? `First full playback of "${cleanTitle}" with ${artist}${
                  details.listeningPartyVenue ? ` at ${details.listeningPartyVenue}` : ""
                }${details.listeningPartyDate ? ` · ${details.listeningPartyDate}` : ""}${
                  details.listeningPartyTime ? ` (${details.listeningPartyTime})` : ""
                }.${details.listeningPartyRsvp ? ` ${details.listeningPartyRsvp}` : ""}`
              : `Hosting a first-listen session for "${cleanTitle}" by ${artist} — add your listening room or livestream RSVP details before sharing.`,
          cta: details.listeningPartyRsvp ? "RSVP for playback" : "Save the session",
        },
        {
          structureId: "promo_party_concise",
          styleTags: ["concise"],
          caption: `Full speakers-up playback for "${cleanTitle}" (${artist}) — bringing listeners inside the room before release week.`,
          cta: "Reserve your spot",
        }
      );
      break;
    case "promo_09_social_media":
    case "promo_09_follow_socials":
      candidates.push(
        {
          structureId: "promo_socials_connect",
          styleTags: ["question", "identity"],
          caption: `Stay close between studio sessions with ${artist}${
            details.socialHandle ? ` (${details.socialHandle})` : ""
          }. Unfiltered studio notes, voice memos, and upcoming visuals around "${cleanTitle}" land here first.`,
          cta: details.socialHandle ? `Follow ${details.socialHandle}` : "Connect on socials",
        },
        {
          structureId: "promo_socials_concise",
          styleTags: ["concise"],
          caption: `If "${cleanTitle}" resonated with you, join ${artist} directly for live clips and studio check-ins.${handleNote}`,
          cta: "Join the community",
        }
      );
      break;
    case "promo_10_event_recap":
    case "promo_10_track_milestone":
    default:
      candidates.push(
        {
          structureId: "promo_recap_milestone",
          styleTags: ["story"],
          caption:
            details.recapHeadline || details.recapSubline
              ? `${details.recapHeadline || `"${cleanTitle}" chapter milestone`}${
                  details.recapVenueOrCity ? ` · ${details.recapVenueOrCity}` : ""
                }. ${details.recapSubline || `Thank you to everyone carrying "${cleanTitle}" forward.`}`
              : `Gratitude card for listeners supporting "${cleanTitle}" by ${artist}${
                  city ? ` from ${city} and beyond` : ""
                }. Drop the moment from this track that stuck with you.`,
          cta: "Share your favorite moment",
        },
        {
          structureId: "promo_recap_concise",
          styleTags: ["concise", "question"],
          caption: `Real appreciation for every listener keeping "${cleanTitle}" in rotation. Where were you the first time you heard it?`,
          cta: "Reply with your story",
        }
      );
      break;
  }

  const allPrior = [...artistContext.recentCaptions, ...previousCaptionsInPack];
  const { selected } = selectBestNonRepetitiveCaption({
    candidates,
    previousCaptions: allPrior,
    avoidTerms: artistContext.avoidRules,
    feedbackDirectives: artistContext.feedbackDirectives,
    preferredStartIndex: params.index,
    maxChars: 320,
  });

  const cleanTag = (raw: string) => {
    const s = String(raw || "").replace(/[^a-zA-Z0-9]/g, "");
    return s.length > 1 ? `#${s}` : "";
  };
  const slotTagByKey: Record<string, string[]> = {
    promo_01_next_gig: ["#LiveMusic", "#NextGig"],
    promo_01_single_cover: ["#CoverArt", "#NewMusic"],
    promo_02_night_club: ["#ClubSet", "#LateNightSound"],
    promo_02_gig_promo: ["#LiveMusic", "#OnStage"],
    promo_03_weekend_tour: ["#WeekendTour", "#LiveDates"],
    promo_03_club_night: ["#ClubSet", "#LateNightSound"],
    promo_04_artist_poster: ["#ArtistIdentity", "#IndependentMusic"],
    promo_05_out_now: ["#OutNow", "#NowStreaming"],
    promo_06_booking_promo: ["#LiveBookings", "#ArtistRoster"],
    promo_06_music_booking: ["#LiveBookings", "#ArtistRoster"],
    promo_07_mixtape_download: ["#DJCrate", "#OnRepeat"],
    promo_08_listening_party: ["#ListeningSession", "#FirstListen"],
    promo_09_social_media: ["#ArtistCommunity", "#StudioLife"],
    promo_09_follow_socials: ["#ArtistCommunity", "#StudioLife"],
    promo_10_event_recap: ["#ThankYouListeners", "#EventRecap"],
    promo_10_track_milestone: ["#ThankYouListeners", "#MusicJourney"],
  };
  const hashtags = Array.from(
    new Set(
      [
        cleanTag(artist),
        cleanTag(cleanTitle.slice(0, 22)),
        cleanTag(genre),
        ...(city ? [cleanTag(city.split(",")[0])] : []),
        ...(slotTagByKey[params.postKey] || ["#IndieArtist", "#MusicRelease"]),
      ].filter((t) => t.length > 2)
    )
  ).slice(0, 6);

  const igCaption = `${selected.caption}\n\n${selected.cta}${linkUrl && !selected.caption.includes(linkUrl) ? ` -> ${linkUrl}` : ""}\n\n${hashtags.join(" ")}`.trim();
  const tiktokCaption = `${selected.caption}\n\n${hashtags.slice(0, 5).join(" ")}`.trim();
  const xBase = selected.caption.length > 210 ? `${selected.caption.slice(0, 207).trimEnd()}…` : selected.caption;
  const xCaption = `${xBase}\n\n${hashtags.slice(0, 3).join(" ")}`.trim().slice(0, 258);
  const threadsCaption = `${selected.caption}\n\n${selected.cta}`.trim();

  return {
    caption: selected.caption,
    cta: selected.cta,
    hashtags,
    platformCaptions: {
      instagram: igCaption,
      tiktok: tiktokCaption,
      x: xCaption,
      threads: threadsCaption,
    },
  };
}

