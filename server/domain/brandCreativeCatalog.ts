import type {
  BrandCreativeCatalogItemView,
  BrandCreativeCollection,
  BrandCreativeContentType,
  BrandCreativeFormatId,
  BrandCreativeFormatMeta,
  BrandCreativeObjective,
  BrandCreativePaletteVariantId,
  BrandCreativeTemplate,
  BrandCreativeTemplateStatus,
  BrandCreativeTierAccess,
  BrandCreativeTreatmentId,
  BrandCreativeTreatmentMeta,
  BrandRoomIllustrationId,
  BrandRoomLayoutId,
  BrandRoomMotionDirectionId,
  BrandRoomMotionPresetId,
  MemberBrandCreativeDesignState,
} from "../../src/types";
import type { CanonicalBrandIndustry } from "./brandCreativeOS";
import { BRAND_INDUSTRIES, type BrandCreativePlan } from "./brandCreativeOS";
import { COMPOSITION_FAMILIES } from "./creativeIntelligence";
import {
  BRAND_ROOM_MOTION_DIRECTIONS,
  BRAND_ROOM_MOTION_PRESETS,
} from "./brandRoomStudio";

export const BRAND_CREATIVE_FORMATS: BrandCreativeFormatMeta[] = [
  {
    id: "sq_1_1",
    label: "Square Social Post (1:1)",
    shortLabel: "1:1 Square",
    aspectRatio: "1:1",
    width: 1080,
    height: 1080,
    channelHint: "Instagram Feed, WhatsApp Catalog, LinkedIn Square",
  },
  {
    id: "portrait_4_5",
    label: "Editorial Portrait (4:5)",
    shortLabel: "4:5 Portrait",
    aspectRatio: "4:5",
    width: 1080,
    height: 1350,
    channelHint: "High-retention Instagram/Pinterest Portrait Feed",
  },
  {
    id: "story_9_16",
    label: "Story & Reel Frame (9:16)",
    shortLabel: "9:16 Vertical",
    aspectRatio: "9:16",
    width: 1080,
    height: 1920,
    channelHint: "Instagram Stories, TikTok Cover, WhatsApp Status",
  },
  {
    id: "landscape_16_9",
    label: "Presentation & Campaign (16:9)",
    shortLabel: "16:9 Wide",
    aspectRatio: "16:9",
    width: 1600,
    height: 900,
    channelHint: "Pitch Slide Visual, X/YouTube Cover, Web Hero",
  },
  {
    id: "banner_wide",
    label: "Display & Web Banner (1.91:1)",
    shortLabel: "1.91:1 Banner",
    aspectRatio: "1.91:1",
    width: 1200,
    height: 630,
    channelHint: "LinkedIn Feature Card, Facebook Ad, Web Header",
  },
  {
    id: "doc_a4",
    label: "Editorial Poster & One-Sheet (A4)",
    shortLabel: "A4 Print",
    aspectRatio: "A4",
    width: 1240,
    height: 1754,
    channelHint: "Print Flyer, Menu Insert, Executive One-Sheet PDF",
    supportsPrint: true,
  },
];

export const BRAND_CREATIVE_TREATMENTS: BrandCreativeTreatmentMeta[] = [
  {
    id: "clean",
    label: "Clean Studio Matte",
    description: "Sharp modern vector surface with calibrated tonal gradient.",
    mood: "Crisp & Architectural",
  },
  {
    id: "paper_grain",
    label: "Archival Paper Grain",
    description: "Subtle tactile print grain overlay lending warmth to minimal typography.",
    mood: "Tactile Editorial",
  },
  {
    id: "halftone_dots",
    label: "Press Halftone Grid",
    description: "Structured dot matrix pattern suited for cultural drops and retail posters.",
    mood: "Zine & Print Press",
  },
  {
    id: "risograph_offset",
    label: "Risograph Ink Offset",
    description: "Layered secondary ink register rings and asymmetric print accent rules.",
    mood: "Studio Edition",
  },
  {
    id: "editorial_grid",
    label: "Swiss Baseline Grid",
    description: "Fine structural column rules and crosshairs framing typographic hierarchy.",
    mood: "Systematic & Executive",
  },
  {
    id: "duotone_wash",
    label: "Tonal Duotone Wash",
    description: "Directional dual-tone ambient wash deepening focal contrast.",
    mood: "Atmospheric Brand",
  },
  {
    id: "frame_rule",
    label: "Exhibition Double Rule",
    description: "Gallery inset border frame isolating headline and visual stage cleanly.",
    mood: "Gallery & Luxury",
  },
];

export const BRAND_CREATIVE_OBJECTIVES: Array<{ id: BrandCreativeObjective; label: string }> = [
  { id: "launch", label: "Launch & Reveal" },
  { id: "awareness", label: "Brand Positioning" },
  { id: "promotion", label: "Offers & Promotions" },
  { id: "education", label: "Education & Guides" },
  { id: "trust", label: "Trust & Advisory Proof" },
  { id: "direct_response", label: "Booking & Direct CTA" },
];

export const BRAND_CREATIVE_CONTENT_TYPES: Array<{ id: BrandCreativeContentType; label: string }> = [
  { id: "social_post", label: "Social Post" },
  { id: "campaign_banner", label: "Campaign Banner" },
  { id: "story_reel", label: "Vertical Story / Reel" },
  { id: "editorial_poster", label: "Editorial Poster" },
  { id: "one_sheet", label: "Menu / One-Sheet" },
  { id: "motion_promo", label: "Kinetic Motion" },
];

export const BRAND_CREATIVE_PALETTE_VARIANTS: Array<{
  id: BrandCreativePaletteVariantId;
  label: string;
  description: string;
}> = [
  {
    id: "brand_dark",
    label: "Deep Brand Contrast",
    description: "Rich dark surface anchored by your primary and accent Brand DNA colors.",
  },
  {
    id: "brand_light",
    label: "Clean Studio Ivory",
    description: "Warm archival paper surface with crisp dark ink and primary accent.",
  },
  {
    id: "brand_primary",
    label: "Brand Primary Immersion",
    description: "Grounded directly in your Primary Brand color with adaptive contrast ink.",
  },
  {
    id: "brand_secondary",
    label: "Brand Secondary Studio",
    description: "Built from your Secondary Brand tone paired with your accent highlight.",
  },
  {
    id: "editorial_stone",
    label: "Warm Sand & Sandstone",
    description: "Gallery-weight natural cream paper paired with your brand accent.",
  },
  {
    id: "high_contrast_ink",
    label: "Executive Obsidian",
    description: "Matte obsidian slate with high-legibility white type and brand accent.",
  },
];

export const VALID_FORMAT_IDS = new Set<BrandCreativeFormatId>(
  BRAND_CREATIVE_FORMATS.map((f) => f.id)
);
export const VALID_TREATMENT_IDS = new Set<BrandCreativeTreatmentId>(
  BRAND_CREATIVE_TREATMENTS.map((t) => t.id)
);
export const VALID_TEMPLATE_STATUSES = new Set<BrandCreativeTemplateStatus>([
  "draft",
  "staging",
  "published",
  "retired",
  "archived",
]);

const BASE_TIMESTAMP = "2026-01-15T09:00:00.000Z";

export const DEFAULT_BRAND_CREATIVE_COLLECTIONS: BrandCreativeCollection[] = [
  {
    id: "bcc_launch_architecture",
    slug: "launch-architecture",
    name: "Launch Architecture",
    seasonLabel: "Core Release Drop",
    description:
      "Structured multi-format launch visuals designed for new products, signature offers, and seasonal reveals.",
    targetObjectives: ["launch", "awareness"],
    recommendedIndustries: [
      "technology_saas",
      "fashion_retail",
      "beauty_wellness",
      "general_business",
      "creator_media",
    ],
    featured: true,
    status: "published",
    displayOrder: 1,
    createdBy: "system_seed",
    createdAt: BASE_TIMESTAMP,
    updatedAt: BASE_TIMESTAMP,
  },
  {
    id: "bcc_commerce_hospitality",
    slug: "hospitality-retail-drops",
    name: "Hospitality, Retail & Offer Drops",
    seasonLabel: "Commercial Season",
    description:
      "Promotional cards, menu inserts, table tent posters, and seasonal retail lookbook frames.",
    targetObjectives: ["promotion", "direct_response"],
    recommendedIndustries: [
      "restaurant_hospitality",
      "fashion_retail",
      "beauty_wellness",
      "events_entertainment",
      "automotive",
    ],
    featured: true,
    status: "published",
    displayOrder: 2,
    createdBy: "system_seed",
    createdAt: BASE_TIMESTAMP,
    updatedAt: BASE_TIMESTAMP,
  },
  {
    id: "bcc_executive_advisory",
    slug: "executive-advisory-proof",
    name: "Executive Advisory & B2B Collateral",
    seasonLabel: "Authority System",
    description:
      "Swiss-grid case cards, keynote banners, client brief one-sheets, and partner trust announcements.",
    targetObjectives: ["trust", "education", "awareness"],
    recommendedIndustries: [
      "professional_services",
      "real_estate",
      "technology_saas",
      "education_coaching",
      "general_business",
    ],
    featured: false,
    status: "published",
    displayOrder: 3,
    createdBy: "system_seed",
    createdAt: BASE_TIMESTAMP,
    updatedAt: BASE_TIMESTAMP,
  },
  {
    id: "bcc_kinetic_motion_series",
    slug: "kinetic-motion-rhythm",
    name: "Kinetic Motion & Cultural Moments",
    seasonLabel: "Animated Series",
    description:
      "Motion-ready campaign posters and vertical reel covers engineered with crisp typography timing.",
    targetObjectives: ["launch", "awareness", "promotion"],
    recommendedIndustries: [
      "fashion_retail",
      "events_entertainment",
      "creator_media",
      "technology_saas",
      "restaurant_hospitality",
    ],
    featured: true,
    status: "published",
    displayOrder: 4,
    createdBy: "system_seed",
    createdAt: BASE_TIMESTAMP,
    updatedAt: BASE_TIMESTAMP,
  },
];

export const DEFAULT_BRAND_CREATIVE_TEMPLATES: BrandCreativeTemplate[] = [
  {
    id: "bct_flagship_launch_split",
    slug: "flagship-launch-split",
    collectionId: "bcc_launch_architecture",
    name: "Flagship Offer Split Showcase",
    summary:
      "Balances crisp value proposition typography alongside a focal visual panel for new offer launches.",
    objective: "launch",
    contentType: "social_post",
    compositionFamilyId: "asymmetric_editorial",
    layoutId: "split_showcase",
    defaultIllustrationId: "brand_identity_architecture",
    supportedFormats: ["sq_1_1", "portrait_4_5", "landscape_16_9", "banner_wide"],
    defaultFormatId: "sq_1_1",
    supportedTreatments: ["clean", "editorial_grid", "paper_grain", "duotone_wash"],
    defaultTreatmentId: "editorial_grid",
    defaultPaletteVariant: "brand_dark",
    recommendedIndustries: [
      "technology_saas",
      "professional_services",
      "fashion_retail",
      "beauty_wellness",
      "general_business",
    ],
    supportsImageSlot: true,
    defaultCopy: {
      eyebrowTemplate: "{{BRAND_UPPER}} · NOW INTRODUCING",
      headlineTemplate: "{{PRODUCT_OR_TAGLINE}}",
      subheadlineTemplate: "Built for {{AUDIENCE}} across {{MARKET}}.",
      bodyTemplate: "{{POSITIONING}}",
      ctaLabel: "Explore Offer",
      categoryLabel: "NEW LAUNCH",
    },
    tierAccess: "free",
    featured: true,
    status: "published",
    version: 1,
    createdBy: "system_seed",
    createdAt: BASE_TIMESTAMP,
    updatedAt: BASE_TIMESTAMP,
  },
  {
    id: "bct_swiss_positioning_note",
    slug: "swiss-positioning-note",
    collectionId: "bcc_executive_advisory",
    name: "Swiss Editorial Authority Card",
    summary:
      "Structured baseline typography card designed for executive announcements, advisory proof, and B2B updates.",
    objective: "trust",
    contentType: "campaign_banner",
    compositionFamilyId: "typography_led_editorial",
    layoutId: "swiss_editorial",
    defaultIllustrationId: "creative_ops_pipeline",
    supportedFormats: ["sq_1_1", "portrait_4_5", "banner_wide", "landscape_16_9", "doc_a4"],
    defaultFormatId: "banner_wide",
    supportedTreatments: ["editorial_grid", "clean", "paper_grain", "frame_rule"],
    defaultTreatmentId: "editorial_grid",
    defaultPaletteVariant: "brand_light",
    recommendedIndustries: [
      "professional_services",
      "real_estate",
      "technology_saas",
      "education_coaching",
      "general_business",
    ],
    supportsImageSlot: true,
    defaultCopy: {
      eyebrowTemplate: "{{INDUSTRY_UPPER}} · PERSPECTIVE",
      headlineTemplate: "Clear Standards Deliver Lasting Trust for {{AUDIENCE}}.",
      subheadlineTemplate: "{{BRAND_NAME}} — {{TAGLINE}}",
      bodyTemplate: "{{POSITIONING}}",
      ctaLabel: "Work With Us",
      categoryLabel: "ADVISORY",
    },
    tierAccess: "free",
    featured: true,
    status: "published",
    version: 1,
    createdBy: "system_seed",
    createdAt: BASE_TIMESTAMP,
    updatedAt: BASE_TIMESTAMP,
  },
  {
    id: "bct_hospitality_menu_feature",
    slug: "seasonal-menu-feature",
    collectionId: "bcc_commerce_hospitality",
    name: "Seasonal Menu & Signature Edit",
    summary:
      "Modular specification grid tailored for curated menus, treatment lists, retail capsules, and pricing tiers.",
    objective: "promotion",
    contentType: "one_sheet",
    compositionFamilyId: "modular_grid_system",
    layoutId: "product_release_grid",
    defaultIllustrationId: "abstract_editorial_sculpture",
    supportedFormats: ["portrait_4_5", "doc_a4", "sq_1_1", "story_9_16"],
    defaultFormatId: "portrait_4_5",
    supportedTreatments: ["paper_grain", "frame_rule", "clean", "halftone_dots"],
    defaultTreatmentId: "paper_grain",
    defaultPaletteVariant: "editorial_stone",
    recommendedIndustries: [
      "restaurant_hospitality",
      "beauty_wellness",
      "fashion_retail",
      "events_entertainment",
    ],
    supportsImageSlot: true,
    defaultCopy: {
      eyebrowTemplate: "{{BRAND_UPPER}} · SEASONAL EDIT",
      headlineTemplate: "{{MOMENT_OR_PRODUCT}}",
      subheadlineTemplate: "Available now for {{AUDIENCE}} in {{MARKET}}.",
      bodyTemplate: "{{TAGLINE}}",
      ctaLabel: "Reserve Today",
      categoryLabel: "SEASONAL DROP",
    },
    tierAccess: "free",
    featured: true,
    status: "published",
    version: 1,
    createdBy: "system_seed",
    createdAt: BASE_TIMESTAMP,
    updatedAt: BASE_TIMESTAMP,
  },
  {
    id: "bct_story_direct_drop",
    slug: "vertical-story-drop",
    collectionId: "bcc_commerce_hospitality",
    name: "Vertical Story & Direct Booking Card",
    summary:
      "Full-bleed 9:16 mobile story architecture protecting top handle bar and bottom reply tray safe zones.",
    objective: "direct_response",
    contentType: "story_reel",
    compositionFamilyId: "subject_centered_hero",
    layoutId: "illustrated_story",
    defaultIllustrationId: "community_creative_circle",
    supportedFormats: ["story_9_16", "portrait_4_5", "sq_1_1"],
    defaultFormatId: "story_9_16",
    supportedTreatments: ["duotone_wash", "clean", "halftone_dots", "risograph_offset"],
    defaultTreatmentId: "duotone_wash",
    defaultPaletteVariant: "brand_primary",
    recommendedIndustries: [
      "restaurant_hospitality",
      "beauty_wellness",
      "fashion_retail",
      "events_entertainment",
      "creator_media",
    ],
    supportsImageSlot: true,
    defaultCopy: {
      eyebrowTemplate: "{{BRAND_UPPER}} · DIRECT",
      headlineTemplate: "{{PRODUCT_OR_TAGLINE}}",
      subheadlineTemplate: "Limited seasonal window — book or order directly with {{BRAND_NAME}}.",
      bodyTemplate: "{{POSITIONING}}",
      ctaLabel: "Book Now",
      categoryLabel: "DIRECT OFFER",
    },
    tierAccess: "free",
    featured: false,
    status: "published",
    version: 1,
    createdBy: "system_seed",
    createdAt: BASE_TIMESTAMP,
    updatedAt: BASE_TIMESTAMP,
  },
  {
    id: "bct_minimal_luxury_monolith",
    slug: "minimal-luxury-monolith",
    collectionId: "bcc_launch_architecture",
    name: "Quiet Luxury Negative-Space Frame",
    summary:
      "Centered gallery frame relying on generous breathing room and elevated typographic restraint.",
    objective: "awareness",
    contentType: "editorial_poster",
    compositionFamilyId: "negative_space_minimal",
    layoutId: "monolith_quote",
    defaultIllustrationId: "abstract_editorial_sculpture",
    supportedFormats: ["portrait_4_5", "sq_1_1", "doc_a4", "landscape_16_9"],
    defaultFormatId: "portrait_4_5",
    supportedTreatments: ["frame_rule", "paper_grain", "clean"],
    defaultTreatmentId: "frame_rule",
    defaultPaletteVariant: "editorial_stone",
    recommendedIndustries: [
      "beauty_wellness",
      "fashion_retail",
      "real_estate",
      "restaurant_hospitality",
      "professional_services",
    ],
    supportsImageSlot: true,
    defaultCopy: {
      eyebrowTemplate: "{{BRAND_UPPER}}",
      headlineTemplate: "{{TAGLINE}}",
      subheadlineTemplate: "Crafted for {{AUDIENCE}}.",
      bodyTemplate: "{{POSITIONING}}",
      ctaLabel: "Discover Collection",
      categoryLabel: "BRAND STATEMENT",
    },
    tierAccess: "pro",
    featured: true,
    status: "published",
    version: 1,
    createdBy: "system_seed",
    createdAt: BASE_TIMESTAMP,
    updatedAt: BASE_TIMESTAMP,
  },
  {
    id: "bct_brutalist_typo_campaign",
    slug: "brutalist-typo-campaign",
    collectionId: "bcc_commerce_hospitality",
    name: "Bold Type Campaign Poster",
    summary:
      "Oversized geometric display headline system built for unmistakable feed stops and pop-up promotions.",
    objective: "promotion",
    contentType: "editorial_poster",
    compositionFamilyId: "layered_collage_texture",
    layoutId: "brutalist_typo",
    defaultIllustrationId: "african_creative_futures",
    supportedFormats: ["sq_1_1", "portrait_4_5", "story_9_16", "doc_a4"],
    defaultFormatId: "sq_1_1",
    supportedTreatments: ["risograph_offset", "halftone_dots", "clean", "paper_grain"],
    defaultTreatmentId: "risograph_offset",
    defaultPaletteVariant: "high_contrast_ink",
    recommendedIndustries: [
      "fashion_retail",
      "events_entertainment",
      "creator_media",
      "automotive",
      "general_business",
    ],
    supportsImageSlot: true,
    defaultCopy: {
      eyebrowTemplate: "{{BRAND_UPPER}} · CAMPAIGN",
      headlineTemplate: "{{MOMENT_OR_PRODUCT}}",
      subheadlineTemplate: "Made for {{MARKET}}.",
      bodyTemplate: "{{TAGLINE}}",
      ctaLabel: "Shop / RSVP",
      categoryLabel: "CAMPAIGN",
    },
    tierAccess: "free",
    featured: false,
    status: "published",
    version: 1,
    createdBy: "system_seed",
    createdAt: BASE_TIMESTAMP,
    updatedAt: BASE_TIMESTAMP,
  },
  {
    id: "bct_process_diagram_guide",
    slug: "process-diagram-guide",
    collectionId: "bcc_executive_advisory",
    name: "How-It-Works Educational Card",
    summary:
      "Clear explanatory framework pairing visual process structure with concise step-by-step teaching copy.",
    objective: "education",
    contentType: "social_post",
    compositionFamilyId: "typography_led_editorial",
    layoutId: "diagram_explainer",
    defaultIllustrationId: "creative_brain_network",
    supportedFormats: ["sq_1_1", "portrait_4_5", "landscape_16_9", "banner_wide"],
    defaultFormatId: "portrait_4_5",
    supportedTreatments: ["editorial_grid", "clean", "duotone_wash"],
    defaultTreatmentId: "editorial_grid",
    defaultPaletteVariant: "brand_secondary",
    recommendedIndustries: [
      "education_coaching",
      "technology_saas",
      "professional_services",
      "beauty_wellness",
      "general_business",
    ],
    supportsImageSlot: false,
    defaultCopy: {
      eyebrowTemplate: "{{BRAND_UPPER}} · CLIENT GUIDE",
      headlineTemplate: "How {{BRAND_NAME}} Delivers Results Without Friction.",
      subheadlineTemplate: "Step-by-step clarity built around {{AUDIENCE}}.",
      bodyTemplate: "{{POSITIONING}}",
      ctaLabel: "Read Framework",
      categoryLabel: "EDUCATION",
    },
    tierAccess: "free",
    featured: false,
    status: "published",
    version: 1,
    createdBy: "system_seed",
    createdAt: BASE_TIMESTAMP,
    updatedAt: BASE_TIMESTAMP,
  },
  {
    id: "bct_manifesto_thought_card",
    slug: "manifesto-thought-card",
    collectionId: "bcc_executive_advisory",
    name: "Founder Manifesto Column",
    summary:
      "Numbered vertical rule column built for founder point-of-view essays, annual memos, and LinkedIn posts.",
    objective: "awareness",
    contentType: "one_sheet",
    compositionFamilyId: "typography_led_editorial",
    layoutId: "manifesto_column",
    defaultIllustrationId: "membership_ecosystem",
    supportedFormats: ["portrait_4_5", "doc_a4", "banner_wide", "sq_1_1"],
    defaultFormatId: "doc_a4",
    supportedTreatments: ["paper_grain", "editorial_grid", "frame_rule"],
    defaultTreatmentId: "paper_grain",
    defaultPaletteVariant: "brand_light",
    recommendedIndustries: [
      "professional_services",
      "education_coaching",
      "real_estate",
      "creator_media",
      "technology_saas",
    ],
    supportsImageSlot: false,
    defaultCopy: {
      eyebrowTemplate: "{{BRAND_UPPER}} · MANIFESTO",
      headlineTemplate: "{{TAGLINE}}",
      subheadlineTemplate: "Why our standards matter for {{AUDIENCE}} in {{MARKET}}.",
      bodyTemplate: "{{POSITIONING}}",
      ctaLabel: "Connect With Team",
      categoryLabel: "EDITORIAL MEMO",
    },
    tierAccess: "pro",
    featured: false,
    status: "published",
    version: 1,
    createdBy: "system_seed",
    createdAt: BASE_TIMESTAMP,
    updatedAt: BASE_TIMESTAMP,
  },
  {
    id: "bct_kinetic_motion_launch",
    slug: "kinetic-motion-launch",
    collectionId: "bcc_kinetic_motion_series",
    name: "Kinetic Typography Launch Loop",
    summary:
      "Motion-calibrated launch visual with rhythmic stagger animation and static fallback poster frame.",
    objective: "launch",
    contentType: "motion_promo",
    compositionFamilyId: "asymmetric_editorial",
    layoutId: "kinetic_poster",
    defaultIllustrationId: "release_rollout_stages",
    supportedFormats: ["sq_1_1", "story_9_16", "portrait_4_5", "landscape_16_9"],
    defaultFormatId: "sq_1_1",
    supportedTreatments: ["duotone_wash", "risograph_offset", "clean"],
    defaultTreatmentId: "duotone_wash",
    defaultPaletteVariant: "brand_dark",
    recommendedIndustries: [
      "technology_saas",
      "events_entertainment",
      "fashion_retail",
      "creator_media",
      "automotive",
    ],
    motionPresetId: "kinetic_typography",
    motionDirectionId: "kinetic_typo_ad",
    supportsImageSlot: true,
    defaultCopy: {
      eyebrowTemplate: "{{BRAND_UPPER}} · MOTION DROP",
      headlineTemplate: "{{MOMENT_OR_PRODUCT}}",
      subheadlineTemplate: "{{TAGLINE}}",
      bodyTemplate: "Built for {{AUDIENCE}} ready to move.",
      ctaLabel: "See Release",
      categoryLabel: "MOTION SYSTEM",
    },
    tierAccess: "pro",
    featured: true,
    status: "published",
    version: 1,
    createdBy: "system_seed",
    createdAt: BASE_TIMESTAMP,
    updatedAt: BASE_TIMESTAMP,
  },
  {
    id: "bct_cinematic_widescreen_banner",
    slug: "cinematic-widescreen-banner",
    collectionId: "bcc_kinetic_motion_series",
    name: "Widescreen Letterbox Showcase",
    summary:
      "High-contrast letterboxed hero banner calibrated for LinkedIn headlines, web banners, and pitch intros.",
    objective: "awareness",
    contentType: "campaign_banner",
    compositionFamilyId: "asymmetric_editorial",
    layoutId: "cinematic_banner",
    defaultIllustrationId: "brand_identity_architecture",
    supportedFormats: ["landscape_16_9", "banner_wide", "sq_1_1"],
    defaultFormatId: "landscape_16_9",
    supportedTreatments: ["clean", "duotone_wash", "editorial_grid"],
    defaultTreatmentId: "clean",
    defaultPaletteVariant: "high_contrast_ink",
    recommendedIndustries: [
      "real_estate",
      "automotive",
      "technology_saas",
      "events_entertainment",
      "general_business",
    ],
    motionPresetId: "editorial_sweep",
    motionDirectionId: "brand_typo_lockup",
    supportsImageSlot: true,
    defaultCopy: {
      eyebrowTemplate: "{{BRAND_UPPER}} · SHOWCASE",
      headlineTemplate: "{{PRODUCT_OR_TAGLINE}}",
      subheadlineTemplate: "{{POSITIONING}}",
      bodyTemplate: "Serving {{AUDIENCE}} in {{MARKET}}.",
      ctaLabel: "View Showcase",
      categoryLabel: "HERO BANNER",
    },
    tierAccess: "pro",
    featured: false,
    status: "published",
    version: 1,
    createdBy: "system_seed",
    createdAt: BASE_TIMESTAMP,
    updatedAt: BASE_TIMESTAMP,
  },
];

export function getBrandCreativeFormatById(
  formatId?: string
): BrandCreativeFormatMeta {
  return (
    BRAND_CREATIVE_FORMATS.find((f) => f.id === formatId) ||
    BRAND_CREATIVE_FORMATS[0]
  );
}

export function getBrandCreativeTreatmentById(
  treatmentId?: string
): BrandCreativeTreatmentMeta {
  return (
    BRAND_CREATIVE_TREATMENTS.find((t) => t.id === treatmentId) ||
    BRAND_CREATIVE_TREATMENTS[0]
  );
}

export function hydrateTemplateCopyWithBrandPlan(
  template: BrandCreativeTemplate,
  plan: BrandCreativePlan,
  linkedProductName?: string,
  linkedMomentTitle?: string
): MemberBrandCreativeDesignState {
  const brandName = (plan.brandProfile.brandName || "Your Brand").trim();
  const brandUpper = brandName.toUpperCase();
  const industryLabel = (plan.brandProfile.industryLabel || "Creative Brand").trim();
  const industryUpper = industryLabel.toUpperCase();
  const tagline = (plan.brandProfile.tagline || `Crafted by ${brandName}`).trim();
  const positioning = (
    plan.brandProfile.positioning ||
    `Consistent brand storytelling built for ${plan.brandProfile.audience || "modern clients"}.`
  ).trim();
  const audience = (plan.brandProfile.audience || "modern audiences").trim();
  const market = (plan.brandProfile.geographicMarket || "Global").trim();
  const firstProduct = linkedProductName || plan.products?.[0]?.name || "";
  const firstMoment = linkedMomentTitle || plan.moments?.[0]?.title || "";
  const productOrTagline = firstProduct || tagline || brandName;
  const momentOrProduct = firstMoment || firstProduct || `${brandName} Signature Drop`;

  const applyTokens = (raw: string): string =>
    String(raw || "")
      .replace(/\{\{BRAND_NAME\}\}/g, brandName)
      .replace(/\{\{BRAND_UPPER\}\}/g, brandUpper)
      .replace(/\{\{INDUSTRY\}\}/g, industryLabel)
      .replace(/\{\{INDUSTRY_UPPER\}\}/g, industryUpper)
      .replace(/\{\{TAGLINE\}\}/g, tagline)
      .replace(/\{\{POSITIONING\}\}/g, positioning)
      .replace(/\{\{AUDIENCE\}\}/g, audience)
      .replace(/\{\{MARKET\}\}/g, market)
      .replace(/\{\{PRODUCT_OR_TAGLINE\}\}/g, productOrTagline)
      .replace(/\{\{MOMENT_OR_PRODUCT\}\}/g, momentOrProduct)
      .replace(/\s+/g, " ")
      .trim();

  return {
    eyebrow: applyTokens(template.defaultCopy.eyebrowTemplate),
    headline: applyTokens(template.defaultCopy.headlineTemplate),
    subheadline: applyTokens(template.defaultCopy.subheadlineTemplate),
    bodyCopy: applyTokens(template.defaultCopy.bodyTemplate),
    ctaLabel: template.defaultCopy.ctaLabel || "Explore Offer",
    categoryLabel: template.defaultCopy.categoryLabel || "CAMPAIGN",
    layoutId: template.layoutId,
    illustrationId: template.defaultIllustrationId,
    paletteVariant: template.defaultPaletteVariant || "brand_dark",
    treatmentIds: template.defaultTreatmentId ? [template.defaultTreatmentId] : ["clean"],
    showLogo: true,
    showFooterContact: true,
    motionEnabled: Boolean(template.motionPresetId),
    motionPresetId: template.motionPresetId,
    motionDirectionId: template.motionDirectionId,
  };
}

export function isCreativeCollectionAvailable(collection: BrandCreativeCollection | undefined, now = Date.now()): boolean {
  if (!collection || collection.status !== "published") return false;
  const release = collection.releaseAt ? Date.parse(collection.releaseAt) : undefined;
  const retire = collection.retireAt ? Date.parse(collection.retireAt) : undefined;
  if ((release !== undefined && !Number.isFinite(release)) || (retire !== undefined && !Number.isFinite(retire))) return false;
  return (release === undefined || release <= now) && (retire === undefined || now < retire);
}

export function buildMemberCatalogView(params: {
  collections: BrandCreativeCollection[];
  templates: BrandCreativeTemplate[];
  brandPlan: BrandCreativePlan;
  isPro: boolean;
}): {
  collections: BrandCreativeCollection[];
  templates: BrandCreativeCatalogItemView[];
} {
  const { collections, templates, brandPlan, isPro } = params;
  const workspaceIndustry = brandPlan.brandProfile.industry;

  const publishedCollections = collections
    .filter((c) => isCreativeCollectionAvailable(c))
    .sort((a, b) => {
      const aMatch = a.recommendedIndustries.includes(workspaceIndustry) ? 1 : 0;
      const bMatch = b.recommendedIndustries.includes(workspaceIndustry) ? 1 : 0;
      if (aMatch !== bMatch) return bMatch - aMatch;
      return a.displayOrder - b.displayOrder;
    });

  const collectionMap = new Map(publishedCollections.map((c) => [c.id, c]));
  const familyMap = new Map(COMPOSITION_FAMILIES.map((f) => [f.id, f]));

  const publishedTemplates = templates
    .filter((t) => t.status === "published" && collectionMap.has(t.collectionId))
    .map((t): BrandCreativeCatalogItemView => {
      const col = collectionMap.get(t.collectionId);
      const fam = familyMap.get(t.compositionFamilyId);
      const isDirectIndustryMatch = t.recommendedIndustries.includes(workspaceIndustry);
      const industryMatchScore =
        (isDirectIndustryMatch ? 70 : 30) +
        (t.featured ? 20 : 0) +
        (col?.featured ? 10 : 0);

      const industryMatchReason = isDirectIndustryMatch
        ? `Curated for ${brandPlan.brandProfile.industryLabel}`
        : t.featured
        ? "Featured multi-industry direction"
        : "Adaptable brand composition";

      return {
        ...t,
        collectionName: col?.name || "Curated Supply",
        compositionFamilyName: fam?.name || t.compositionFamilyId,
        compositionGrammarSummary: fam?.summary || "",
        industryMatchScore,
        industryMatchReason,
        lockedByPlan: t.tierAccess === "pro" && !isPro,
        hydratedPreviewDesign: hydrateTemplateCopyWithBrandPlan(t, brandPlan),
      };
    })
    .sort((a, b) => b.industryMatchScore - a.industryMatchScore);

  return {
    collections: publishedCollections,
    templates: publishedTemplates,
  };
}

const VALID_LAYOUTS = new Set<BrandRoomLayoutId>([
  "illustrated_story",
  "split_showcase",
  "brutalist_typo",
  "diagram_explainer",
  "swiss_editorial",
  "monolith_quote",
  "kinetic_poster",
  "cinematic_banner",
  "manifesto_column",
  "product_release_grid",
  "collage_poster",
  "spotlight_metric",
]);

const VALID_ILLUSTRATIONS = new Set<BrandRoomIllustrationId>([
  "artist_studio_session",
  "brand_identity_architecture",
  "creative_ops_pipeline",
  "membership_ecosystem",
  "creative_brain_network",
  "african_creative_futures",
  "release_rollout_stages",
  "audio_mastering_waveform",
  "community_creative_circle",
  "abstract_editorial_sculpture",
]);

export function sanitizeSlug(input: string, fallback = "creative-item"): string {
  const clean = String(input || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 64);
  return clean || fallback;
}

export function normalizeBrandCreativeCollectionInput(
  raw: Record<string, any>,
  actorEmail: string,
  existing?: BrandCreativeCollection
): BrandCreativeCollection {
  const now = new Date().toISOString();
  const name = String(raw.name ?? existing?.name ?? "").trim();
  if (!name) throw new Error("Collection name is required");

  const statusRaw = String(raw.status ?? existing?.status ?? "draft") as BrandCreativeTemplateStatus;
  const status: BrandCreativeTemplateStatus = VALID_TEMPLATE_STATUSES.has(statusRaw)
    ? statusRaw
    : "draft";

  const validIndustryIds = new Set<string>(BRAND_INDUSTRIES.map((i) => i.id));
  const recIndustries = Array.isArray(raw.recommendedIndustries)
    ? raw.recommendedIndustries
        .map((x: unknown) => String(x).trim() as CanonicalBrandIndustry)
        .filter((x: string) => validIndustryIds.has(x))
    : existing?.recommendedIndustries || ["general_business"];

  const validObjectives = new Set<string>(BRAND_CREATIVE_OBJECTIVES.map((o) => o.id));
  const objectives = Array.isArray(raw.targetObjectives)
    ? raw.targetObjectives
        .map((x: unknown) => String(x).trim())
        .filter((x: string) => validObjectives.has(x)) as BrandCreativeObjective[]
    : existing?.targetObjectives || ["awareness"];

  const parseDate = (value: unknown, fallback?: string): string | undefined => {
    if (value === undefined) return fallback;
    if (value === "" || value === null) return undefined;
    if (typeof value !== "string" || !Number.isFinite(Date.parse(value))) throw new Error("Invalid collection release schedule");
    return new Date(value).toISOString();
  };
  const releaseAt = parseDate(raw.releaseAt, existing?.releaseAt);
  const retireAt = parseDate(raw.retireAt, existing?.retireAt);
  if (releaseAt && retireAt && Date.parse(retireAt) <= Date.parse(releaseAt)) throw new Error("Retirement must be after release");

  return {
    id: existing?.id || `bcc_${sanitizeSlug(name, "col")}_${Date.now().toString(36).slice(-4)}`,
    slug: sanitizeSlug(String(raw.slug || name), existing?.slug || "collection"),
    name: name.slice(0, 120),
    seasonLabel: String(raw.seasonLabel ?? existing?.seasonLabel ?? "Curated Drop").trim().slice(0, 60),
    description: String(raw.description ?? existing?.description ?? "").trim().slice(0, 500),
    targetObjectives: objectives.length > 0 ? objectives : ["awareness"],
    recommendedIndustries: recIndustries.length > 0 ? recIndustries : ["general_business"],
    featured: raw.featured !== undefined ? Boolean(raw.featured) : Boolean(existing?.featured),
    status,
    isPack: raw.isPack !== undefined ? raw.isPack === true : existing?.isPack ?? false,
    releaseAt,
    retireAt,
    displayOrder: Number.isFinite(Number(raw.displayOrder))
      ? Math.max(0, Math.round(Number(raw.displayOrder)))
      : existing?.displayOrder ?? 10,
    createdBy: existing?.createdBy || actorEmail,
    updatedBy: actorEmail,
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  };
}

export function normalizeBrandCreativeTemplateInput(
  raw: Record<string, any>,
  actorEmail: string,
  existing?: BrandCreativeTemplate
): BrandCreativeTemplate {
  const now = new Date().toISOString();
  const name = String(raw.name ?? existing?.name ?? "").trim();
  if (!name) throw new Error("Template name is required");

  const validFamilies = new Set(COMPOSITION_FAMILIES.map((f) => f.id));
  const compositionFamilyId = validFamilies.has(String(raw.compositionFamilyId))
    ? String(raw.compositionFamilyId)
    : existing?.compositionFamilyId || "typography_led_editorial";

  const layoutIdRaw = String(raw.layoutId ?? existing?.layoutId ?? "split_showcase") as BrandRoomLayoutId;
  const layoutId: BrandRoomLayoutId = VALID_LAYOUTS.has(layoutIdRaw)
    ? layoutIdRaw
    : "split_showcase";

  const illIdRaw = String(
    raw.defaultIllustrationId ?? existing?.defaultIllustrationId ?? "brand_identity_architecture"
  ) as BrandRoomIllustrationId;
  const defaultIllustrationId: BrandRoomIllustrationId = VALID_ILLUSTRATIONS.has(illIdRaw)
    ? illIdRaw
    : "brand_identity_architecture";

  const supportedFormats = Array.isArray(raw.supportedFormats)
    ? (raw.supportedFormats.filter((f: any) => VALID_FORMAT_IDS.has(f)) as BrandCreativeFormatId[])
    : existing?.supportedFormats || ["sq_1_1", "portrait_4_5"];
  const safeFormats: BrandCreativeFormatId[] =
    supportedFormats.length > 0 ? supportedFormats : ["sq_1_1"];

  const defaultFormatRaw = String(raw.defaultFormatId ?? existing?.defaultFormatId ?? safeFormats[0]) as BrandCreativeFormatId;
  const defaultFormatId: BrandCreativeFormatId = safeFormats.includes(defaultFormatRaw)
    ? defaultFormatRaw
    : safeFormats[0];

  const supportedTreatments = Array.isArray(raw.supportedTreatments)
    ? (raw.supportedTreatments.filter((t: any) =>
        VALID_TREATMENT_IDS.has(t)
      ) as BrandCreativeTreatmentId[])
    : existing?.supportedTreatments || ["clean", "paper_grain", "editorial_grid"];
  const safeTreatments: BrandCreativeTreatmentId[] =
    supportedTreatments.length > 0 ? supportedTreatments : ["clean"];

  const defaultTreatmentRaw = String(
    raw.defaultTreatmentId ?? existing?.defaultTreatmentId ?? safeTreatments[0]
  ) as BrandCreativeTreatmentId;
  const defaultTreatmentId: BrandCreativeTreatmentId = safeTreatments.includes(defaultTreatmentRaw)
    ? defaultTreatmentRaw
    : safeTreatments[0];

  const validIndustryIds = new Set<string>(BRAND_INDUSTRIES.map((i) => i.id));
  const recommendedIndustries = Array.isArray(raw.recommendedIndustries)
    ? raw.recommendedIndustries
        .map((x: unknown) => String(x).trim())
        .filter((x: string) => validIndustryIds.has(x))
    : existing?.recommendedIndustries || ["general_business"];

  const statusRaw = String(raw.status ?? existing?.status ?? "draft") as BrandCreativeTemplateStatus;
  const status: BrandCreativeTemplateStatus = VALID_TEMPLATE_STATUSES.has(statusRaw)
    ? statusRaw
    : "draft";

  const tierAccess: BrandCreativeTierAccess =
    (raw.tierAccess ?? existing?.tierAccess) === "pro" ? "pro" : "free";

  const validPresetIds = new Set<string>(BRAND_ROOM_MOTION_PRESETS.map((p) => p.id));
  const validDirectionIds = new Set<string>(BRAND_ROOM_MOTION_DIRECTIONS.map((d) => d.id));
  const motionPresetId =
    raw.motionPresetId && validPresetIds.has(String(raw.motionPresetId))
      ? (String(raw.motionPresetId) as BrandRoomMotionPresetId)
      : raw.motionPresetId === ""
      ? undefined
      : existing?.motionPresetId;
  const motionDirectionId =
    raw.motionDirectionId && validDirectionIds.has(String(raw.motionDirectionId))
      ? (String(raw.motionDirectionId) as BrandRoomMotionDirectionId)
      : raw.motionDirectionId === ""
      ? undefined
      : existing?.motionDirectionId;

  const validObj = new Set<string>(BRAND_CREATIVE_OBJECTIVES.map((o) => o.id));
  const objective = (validObj.has(String(raw.objective))
    ? String(raw.objective)
    : existing?.objective || "launch") as BrandCreativeObjective;

  const validType = new Set<string>(BRAND_CREATIVE_CONTENT_TYPES.map((c) => c.id));
  const contentType = (validType.has(String(raw.contentType))
    ? String(raw.contentType)
    : existing?.contentType || "social_post") as BrandCreativeContentType;

  const rawCopy = (raw.defaultCopy && typeof raw.defaultCopy === "object" ? raw.defaultCopy : {}) as Record<string, any>;
  const prevCopy = existing?.defaultCopy || {
    eyebrowTemplate: "{{BRAND_UPPER}}",
    headlineTemplate: "{{PRODUCT_OR_TAGLINE}}",
    subheadlineTemplate: "{{TAGLINE}}",
    bodyTemplate: "{{POSITIONING}}",
    ctaLabel: "Explore Offer",
    categoryLabel: "CAMPAIGN",
  };

  const nextVersion = existing ? existing.version + 1 : 1;
  const prevHistory = existing?.versionHistory || [];
  const nextHistory = [
    ...prevHistory.slice(-14),
    {
      version: nextVersion,
      status,
      note: typeof raw.versionNote === "string" ? raw.versionNote.trim().slice(0, 200) : existing ? "Updated configuration" : "Created",
      updatedBy: actorEmail,
      updatedAt: now,
      snapshot: {
        name: name.slice(0, 140),
        layoutId,
        compositionFamilyId,
        supportedFormats: safeFormats,
        tierAccess,
      },
    },
  ];

  const validPaletteVariants = new Set<string>(BRAND_CREATIVE_PALETTE_VARIANTS.map((p) => p.id));
  const defaultPaletteVariant = (validPaletteVariants.has(String(raw.defaultPaletteVariant))
    ? String(raw.defaultPaletteVariant)
    : existing?.defaultPaletteVariant || "brand_dark") as BrandCreativePaletteVariantId;

  return {
    id: existing?.id || `bct_${sanitizeSlug(name, "dir")}_${Date.now().toString(36).slice(-4)}`,
    slug: sanitizeSlug(String(raw.slug || name), existing?.slug || "direction"),
    collectionId: String(raw.collectionId ?? existing?.collectionId ?? "bcc_launch_architecture").trim(),
    name: name.slice(0, 140),
    summary: String(raw.summary ?? existing?.summary ?? "").trim().slice(0, 500),
    objective,
    contentType,
    compositionFamilyId,
    layoutId,
    defaultIllustrationId,
    supportedFormats: safeFormats,
    defaultFormatId,
    supportedTreatments: safeTreatments,
    defaultTreatmentId,
    defaultPaletteVariant,
    recommendedIndustries: recommendedIndustries.length > 0 ? recommendedIndustries : ["general_business"],
    motionPresetId,
    motionDirectionId,
    supportsImageSlot: raw.supportsImageSlot !== undefined ? Boolean(raw.supportsImageSlot) : existing?.supportsImageSlot ?? true,
    defaultCopy: {
      eyebrowTemplate: String(rawCopy.eyebrowTemplate ?? prevCopy.eyebrowTemplate).trim().slice(0, 120),
      headlineTemplate: String(rawCopy.headlineTemplate ?? prevCopy.headlineTemplate).trim().slice(0, 220),
      subheadlineTemplate: String(rawCopy.subheadlineTemplate ?? prevCopy.subheadlineTemplate).trim().slice(0, 320),
      bodyTemplate: String(rawCopy.bodyTemplate ?? prevCopy.bodyTemplate).trim().slice(0, 480),
      ctaLabel: String(rawCopy.ctaLabel ?? prevCopy.ctaLabel).trim().slice(0, 48),
      categoryLabel: String(rawCopy.categoryLabel ?? prevCopy.categoryLabel).trim().slice(0, 48),
    },
    tierAccess,
    featured: raw.featured !== undefined ? Boolean(raw.featured) : Boolean(existing?.featured),
    status,
    version: nextVersion,
    versionHistory: nextHistory,
    createdBy: existing?.createdBy || actorEmail,
    updatedBy: actorEmail,
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  };
}

export function getBrandCreativeCatalogMetadata() {
  return {
    formats: BRAND_CREATIVE_FORMATS,
    treatments: BRAND_CREATIVE_TREATMENTS,
    objectives: BRAND_CREATIVE_OBJECTIVES,
    contentTypes: BRAND_CREATIVE_CONTENT_TYPES,
    paletteVariants: BRAND_CREATIVE_PALETTE_VARIANTS,
    compositionFamilies: COMPOSITION_FAMILIES.filter((f) => f.identities.includes("brand")).map((f) => ({
      id: f.id,
      name: f.name,
      category: f.category,
      summary: f.summary,
      aspectRatios: f.aspectRatios,
      visualGrammar: f.visualGrammar,
    })),
    industries: BRAND_INDUSTRIES.map((ind) => ({
      id: ind.id,
      label: ind.label,
      shortLabel: ind.shortLabel,
    })),
    motionPresets: BRAND_ROOM_MOTION_PRESETS,
    motionDirections: BRAND_ROOM_MOTION_DIRECTIONS,
  };
}
