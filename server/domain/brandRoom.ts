import crypto from "node:crypto";
import type {
  BrandRoomAsset,
  BrandRoomBrandKit,
  BrandRoomCategoryId,
  BrandRoomCategoryMeta,
  BrandRoomContactTreatmentId,
  BrandRoomContactTreatmentMeta,
  BrandRoomContentIdea,
  BrandRoomFormatId,
  BrandRoomFormatMeta,
  BrandRoomIllustrationId,
  BrandRoomIllustrationMeta,
  BrandRoomLayoutId,
  BrandRoomLayoutMeta,
  BrandRoomPaletteMeta,
  BrandRoomSeriesMeta,
  BrandRoomVariantSpec,
  CmsBlogPost,
  BrandRoomIdeaRecord,
  BrandRoomSimilarityWarning,
  BrandRoomMemoryDiagnostics,
} from "../../src/types";

/**
 * Verified KeedoHub contact details discovered in public components (Footer.tsx & ContactPage.tsx).
 * Website domain and social handles remain blank until explicitly confirmed and saved by the owner
 * in Brand Kit Settings (zero invented URLs or handles).
 */
export const DEFAULT_BRAND_KIT: BrandRoomBrandKit = {
  brandName: "KEEDOHUB",
  tagline: "Creative Infrastructure for Artists & Businesses",
  officialEmail: "official_keedohub@gmail.com",
  emailConfirmedByOwner: false, // Flagged for owner confirmation per Phase 13.2 specification
  phoneNumber: "+234-810-446-5924",
  whatsappNumber: "+234-810-446-5924",
  whatsappUrl: "https://wa.me/2348104465924",
  location: "Lagos, Nigeria",
  websiteUrl: "https://keedohub.com.ng",
  instagramHandle: "",
  xHandle: "",
  linkedinHandle: "",
  youtubeHandle: "",
  logoVariant: "official_kh",
};

export const BRAND_ROOM_CATEGORIES: BrandRoomCategoryMeta[] = [
  {
    id: "platform_awareness",
    label: "Brand Awareness",
    description: "What KeedoHub is, creative infrastructure positioning, mission, vision, and identity values.",
    defaultObjective: "Establish KeedoHub category positioning and drive signups",
    defaultAudience: "All Audiences",
  },
  {
    id: "artist_focused",
    label: "Artist Growth",
    description: "Creative resources for artists, release preparation, artist identity, and music rollout discipline.",
    defaultObjective: "Acquire independent recording artists & managers",
    defaultAudience: "Artists",
  },
  {
    id: "brand_focused",
    label: "Business & Brand Growth",
    description: "Creative support for businesses, Brand DNA, promotional resources, visibility, and consistency.",
    defaultObjective: "Acquire modern founders, studios, and B2B brands",
    defaultAudience: "Brands & Businesses",
  },
  {
    id: "creative_education",
    label: "Product & Education",
    description: "How KeedoHub works, Creative Department workflows, tutorials, and practical execution tips.",
    defaultObjective: "Demonstrate real KeedoHub capabilities clearly",
    defaultAudience: "All Audiences",
  },
  {
    id: "feature_launch",
    label: "Feature Launches",
    description: "Highlight Creative Brain, Release Engine, Audio QA Vault, Documents Hub, and Brand DNA.",
    defaultObjective: "Drive feature adoption across active Artist and Brand tenants",
    defaultAudience: "All Audiences",
  },
  {
    id: "product_announcement",
    label: "Creative Resources",
    description: "Managed production kits, cover art direction, EPKs, and downloadable business templates.",
    defaultObjective: "Showcase real studio & document resources available in KeedoHub",
    defaultAudience: "Creators & Agencies",
  },
  {
    id: "membership_promotion",
    label: "Membership & Conversion",
    description: "Why creative support matters, membership value, tier capabilities, and workspace onboarding.",
    defaultObjective: "Convert visitors into active workspaces and Pro members",
    defaultAudience: "All Audiences",
  },
  {
    id: "community_engagement",
    label: "Community & Culture",
    description: "African creative futures, artist empowerment, creative culture, and community conversations.",
    defaultObjective: "Spark community engagement, bookmarks, and cultural resonance",
    defaultAudience: "All Audiences",
  },
  {
    id: "behind_the_scenes",
    label: "Trust & Credibility",
    description: "Behind-the-scenes studio production, quality control checks, and craft standards.",
    defaultObjective: "Demonstrate human studio craft and operational reliability",
    defaultAudience: "All Audiences",
  },
  {
    id: "showcase_portfolio",
    label: "Creative Operations",
    description: "From brief to delivery: structured studio stages, review gates, and organized vaults.",
    defaultObjective: "Show how managed production prevents revision chaos",
    defaultAudience: "Creators & Agencies",
  },
  {
    id: "thought_leadership",
    label: "Thought Leadership",
    description: "Editorial perspectives on Creative Infrastructure, consistent creativity, and modern creative work.",
    defaultObjective: "Anchor executive credibility on LinkedIn, X & Blog",
    defaultAudience: "Brands & Businesses",
  },
  {
    id: "seasonal_content",
    label: "Seasonal & Cultural",
    description: "Nigerian cultural moments, monthly creative themes, Q4/Q1 planning editions, and industry events.",
    defaultObjective: "Stay top-of-mind during peak cultural and business cycles",
    defaultAudience: "All Audiences",
  },
  {
    id: "launch_campaign",
    label: "Launch Campaigns",
    description: "Coordinated multi-channel awareness bursts across Feed, Stories, LinkedIn, X, and Print.",
    defaultObjective: "Maximize campaign reach and direct inquiries",
    defaultAudience: "All Audiences",
  },
  {
    id: "creative_inspiration",
    label: "Editorial Inspiration",
    description: "Manifesto lines and visual storytelling built to inspire creative consistency.",
    defaultObjective: "Build strong brand recall and saves",
    defaultAudience: "All Audiences",
  },
  {
    id: "testimonials_stories",
    label: "Work Stories",
    description: "Workflow clarity stories (strictly grounded in real capabilities; zero fabricated quotes).",
    defaultObjective: "Show practical before-and-after operational transformation",
    defaultAudience: "All Audiences",
  },
  {
    id: "promotional_offer",
    label: "Direct Response",
    description: "Focused service explanations and direct inquiry cards featuring WhatsApp & studio CTA.",
    defaultObjective: "Drive direct project briefs and WhatsApp conversations",
    defaultAudience: "All Audiences",
  },
];

export const BRAND_ROOM_FORMATS: BrandRoomFormatMeta[] = [
  {
    id: "ig_feed",
    label: "Instagram Square (1:1)",
    channel: "Instagram",
    aspectRatio: "1:1",
    width: 1080,
    height: 1080,
    usageNote: "Square editorial artwork card & grid centerpiece",
  },
  {
    id: "ig_carousel",
    label: "Instagram Portrait (4:5)",
    channel: "Instagram",
    aspectRatio: "4:5",
    width: 1080,
    height: 1350,
    usageNote: "High-retention portrait feed slide & cover frame",
  },
  {
    id: "ig_story",
    label: "Instagram Story (9:16)",
    channel: "Instagram Stories",
    aspectRatio: "9:16",
    width: 1080,
    height: 1920,
    usageNote: "Vertical fullscreen story with safe top/bottom UI zones",
  },
  {
    id: "ig_reel_cover",
    label: "Reels Cover (9:16)",
    channel: "Instagram Reels",
    aspectRatio: "9:16",
    width: 1080,
    height: 1920,
    usageNote: "Centered illustration & headline cover safe inside 4:5 grid crop",
  },
  {
    id: "tiktok_cover",
    label: "TikTok Visual (9:16)",
    channel: "TikTok",
    aspectRatio: "9:16",
    width: 1080,
    height: 1920,
    usageNote: "Vertical visual hook card with bold opener",
  },
  {
    id: "facebook_post",
    label: "Facebook Post (1.91:1)",
    channel: "Facebook",
    aspectRatio: "1.91:1",
    width: 1200,
    height: 630,
    usageNote: "Landscape Facebook feed graphic & ad creative",
  },
  {
    id: "x_post",
    label: "X Visual (16:9)",
    channel: "X / Twitter",
    aspectRatio: "16:9",
    width: 1600,
    height: 900,
    usageNote: "Crisp widescreen announcement card for X timeline",
  },
  {
    id: "linkedin_post",
    label: "LinkedIn Banner (1.91:1)",
    channel: "LinkedIn",
    aspectRatio: "1.91:1",
    width: 1200,
    height: 627,
    usageNote: "Executive B2B & Brand OS visual explainer card",
  },
  {
    id: "og_banner",
    label: "Web Banner (1.9:1)",
    channel: "Web & Blog",
    aspectRatio: "1.9:1",
    width: 1200,
    height: 630,
    usageNote: "Website promo banner & OpenGraph share cover",
  },
  {
    id: "youtube_thumb",
    label: "YouTube Thumbnail (16:9)",
    channel: "YouTube",
    aspectRatio: "16:9",
    width: 1280,
    height: 720,
    usageNote: "High-contrast thumbnail framing for walkthroughs",
  },
  {
    id: "editorial_cover",
    label: "Editorial Cover (3:4)",
    channel: "Editorial & Blog",
    aspectRatio: "3:4",
    width: 1080,
    height: 1440,
    usageNote: "Magazine-proportioned illustrated story & dossier cover",
  },
  {
    id: "print_flyer",
    label: "Print Poster (A4)",
    channel: "Print & PDF",
    aspectRatio: "1:1.41",
    width: 1240,
    height: 1754,
    usageNote: "Print-grade poster & downloadable A4 one-sheet",
  },
];

export const BRAND_ROOM_LAYOUTS: BrandRoomLayoutMeta[] = [
  {
    id: "illustrated_story",
    label: "Illustrated Editorial",
    description: "Feature-stage vector illustration occupying the upper visual canvas above crisp editorial typography.",
    mood: "Storytelling · Illustrated",
  },
  {
    id: "split_showcase",
    label: "Asymmetric Split",
    description: "True two-column editorial split pairing left copy hierarchy with a full-height right illustration stage.",
    mood: "Architectural · Balanced",
  },
  {
    id: "brutalist_typo",
    label: "Brutalist Poster",
    description: "Oversized high-contrast typographic blocks colliding cleanly with layered vector accents.",
    mood: "Bold · Unapologetic",
  },
  {
    id: "diagram_explainer",
    label: "Visual Diagram",
    description: "Structured explainer layout putting illustrated workflow diagrams front-and-center with crisp callouts.",
    mood: "Clear · Educational",
  },
  {
    id: "collage_poster",
    label: "Graphic Collage",
    description: "Framed offset art panels layered with geometric tape accents and gallery card composition.",
    mood: "Contemporary · expressive",
  },
  {
    id: "swiss_editorial",
    label: "Swiss Magazine Grid",
    description: "Precision typographic columns, top-right inset illustration specimen, and structured grid marks.",
    mood: "Structured · Authoritative",
  },
  {
    id: "kinetic_poster",
    label: "Kinetic Signal",
    description: "Diagonal constructivist light beam slicing behind oversized headline type and vector signal motif.",
    mood: "Dynamic · Cultural",
  },
  {
    id: "monolith_quote",
    label: "Typographic Manifesto",
    description: "Centered high-contrast manifesto lockup anchored by a subtle illustration crest and border frame.",
    mood: "Minimal · Iconic",
  },
  {
    id: "product_release_grid",
    label: "Product Explainer Sheet",
    description: "Platform showcase pairing an illustrated preview header with three modular capability cards.",
    mood: "Systematic · Functional",
  },
  {
    id: "cinematic_banner",
    label: "Cinematic Wide",
    description: "Atmospheric cinema framing with subtle vignette, full-scene illustration backdrop, and lower lockup.",
    mood: "Editorial · Cinematic",
  },
  {
    id: "manifesto_column",
    label: "Broadsheet Column",
    description: "Numbered editorial prose rail paired cleanly with a vertical illustration spotlight column.",
    mood: "Thought Leadership · Refined",
  },
  {
    id: "spotlight_metric",
    label: "Direct Response Showcase",
    description: "Radial focal emblem, crisp offer copy, and high-visibility direct-action bar.",
    mood: "Conversion · Direct",
  },
];

export const BRAND_ROOM_ILLUSTRATIONS: BrandRoomIllustrationMeta[] = [
  {
    id: "artist_studio_session",
    label: "Artist Studio Session",
    subject: "Artist Empowerment",
    description: "Stylized artist silhouette at an audio console with vinyl arcs, acoustic baffles, and studio glow.",
  },
  {
    id: "brand_identity_architecture",
    label: "Brand Identity System",
    subject: "Brand Growth & Identity",
    description: "Layered brand specimen sheets, golden-ratio emblem geometry, swatch tokens, and drafting lines.",
  },
  {
    id: "creative_ops_pipeline",
    label: "Brief-to-Delivery Pipeline",
    subject: "Creative Operations",
    description: "Connected multi-stage workflow linking Brief -> Studio Craft -> QC Gate -> Vault Delivery.",
  },
  {
    id: "membership_ecosystem",
    label: "Resource Ecosystem",
    subject: "Membership & Resources",
    description: "Orbital creative kits (covers, EPKs, stems, contracts, briefs) anchored around the KeedoHub core.",
  },
  {
    id: "creative_brain_network",
    label: "Creative Brain Memory",
    subject: "Creative Intelligence",
    description: "Persistent DNA memory nodes feeding coherent campaign trajectories instead of isolated prompts.",
  },
  {
    id: "african_creative_futures",
    label: "African Creative Futures",
    subject: "Culture & Community",
    description: "Contemporary African geometric rhythms, warm solar arcs, and ascending creative monoliths.",
  },
  {
    id: "release_rollout_stages",
    label: "Release Horizon",
    subject: "Release Preparation",
    description: "Stepped 6-week release rollout terraces connecting Pre-Release Hook, Launch Peak, and DSP Sustain.",
  },
  {
    id: "audio_mastering_waveform",
    label: "Studio Sound & QC",
    subject: "Audio & Mastering Craft",
    description: "Precision spectrum terrain, LUFS/True Peak calibration dial, and harmonic ribbon waves.",
  },
  {
    id: "community_creative_circle",
    label: "Creator Collective",
    subject: "Creative Community",
    description: "Stylized silhouettes of collaborating artists and founders connected by creative signal threads.",
  },
  {
    id: "abstract_editorial_sculpture",
    label: "Editorial Constructivism",
    subject: "Design & Manifesto",
    description: "Sculptural Bauhaus-inspired geometric planes, intersecting circles, and brutalist ink accents.",
  },
];

export const BRAND_ROOM_CONTACT_TREATMENTS: BrandRoomContactTreatmentMeta[] = [
  {
    id: "signature",
    label: "Brand Signature",
    description: "Official KH monogram lockup + concise tagline (plus website if configured).",
    bestFor: "Manifestos, Editorial Inspiration & Thought Leadership",
  },
  {
    id: "minimal_footer",
    label: "Minimal Footer",
    description: "Discreet single-line strip showing official email or website cleanly.",
    bestFor: "Educational diagrams, Carousels & Social Square posts",
  },
  {
    id: "cta_footer",
    label: "Action CTA Footer",
    description: "Action button paired with verified studio domain/email strip.",
    bestFor: "Feature Launches & Artist/Brand Acquisition",
  },
  {
    id: "whatsapp_response",
    label: "WhatsApp Direct Response",
    description: "Prominent WhatsApp / phone response strip featuring +234-810-446-5924.",
    bestFor: "Promotional Offers, Service Inquiries & Story Ads",
  },
  {
    id: "contact_panel",
    label: "Structured Contact Panel",
    description: "Clean framed box displaying configured Email, WhatsApp/Phone, and Lagos base.",
    bestFor: "Print Flyers, Membership Offers & Direct Ad Cards",
  },
  {
    id: "end_card",
    label: "Campaign End Card",
    description: "Full sign-off footer consolidating all verified contact & social channels.",
    bestFor: "Carousel Finales, Slide Decks & Campaign Closers",
  },
  {
    id: "website_strip",
    label: "Channel & Location Strip",
    description: "Clean handle/location footer anchored to Lagos, Nigeria.",
    bestFor: "Community Highlights & Cultural Moments",
  },
  {
    id: "none",
    label: "Logo Mark Only",
    description: "Pure visual composition with only the primary KH mark and no contact line.",
    bestFor: "Gallery Posters, Reels Covers & Clean Social Art",
  },
];

export const BRAND_ROOM_SERIES: BrandRoomSeriesMeta[] = [
  {
    id: "ser_keedohub_explained",
    name: "KeedoHub Explained",
    category: "creative_education",
    cadence: "Weekly · Tuesdays",
    description: "Visual breakdowns of real KeedoHub workflows—from Artist DNA and Release Engine to Brand Kits.",
    defaultLayoutId: "diagram_explainer",
    defaultIllustrationId: "creative_ops_pipeline",
  },
  {
    id: "ser_creative_tip",
    name: "Creative Tip of the Week",
    category: "creative_education",
    cadence: "Weekly · Thursdays",
    description: "Actionable one-card execution tips on DSP pitching, visual consistency, and brief scoping.",
    defaultLayoutId: "brutalist_typo",
    defaultIllustrationId: "brand_identity_architecture",
  },
  {
    id: "ser_inside_dept",
    name: "Inside the Creative Department",
    category: "behind_the_scenes",
    cadence: "Bi-weekly · Fridays",
    description: "Transparent look at internal QC rubrics, audio mastering validation, and deliverable approvals.",
    defaultLayoutId: "split_showcase",
    defaultIllustrationId: "audio_mastering_waveform",
  },
  {
    id: "ser_artist_notes",
    name: "Artist Growth Notes",
    category: "artist_focused",
    cadence: "Weekly · Mondays",
    description: "Tactical field notes on 6-week post-release campaigns, EPK readiness, and visual presentation.",
    defaultLayoutId: "illustrated_story",
    defaultIllustrationId: "artist_studio_session",
  },
  {
    id: "ser_brand_notes",
    name: "Brand Growth Notes",
    category: "brand_focused",
    cadence: "Weekly · Wednesdays",
    description: "Playbooks for founders and growing companies turning scattered docs into consistent brand execution.",
    defaultLayoutId: "swiss_editorial",
    defaultIllustrationId: "brand_identity_architecture",
  },
  {
    id: "ser_brief_to_delivery",
    name: "From Brief to Delivery",
    category: "showcase_portfolio",
    cadence: "Bi-weekly",
    description: "How a project brief moves smoothly through production stages without endless message threads.",
    defaultLayoutId: "product_release_grid",
    defaultIllustrationId: "creative_ops_pipeline",
  },
  {
    id: "ser_resource_spotlight",
    name: "Resource Spotlight",
    category: "product_announcement",
    cadence: "Bi-weekly",
    description: "Showcasing templates, cover systems, contracts, proposals, and creative kits inside KeedoHub.",
    defaultLayoutId: "collage_poster",
    defaultIllustrationId: "membership_ecosystem",
  },
  {
    id: "ser_african_futures",
    name: "African Creative Futures",
    category: "community_engagement",
    cadence: "Monthly Cultural Dispatch",
    description: "Editorial perspectives celebrating independent African musicians, designers, and creative companies.",
    defaultLayoutId: "kinetic_poster",
    defaultIllustrationId: "african_creative_futures",
  },
  {
    id: "ser_keedohub_diff",
    name: "The KeedoHub Difference",
    category: "platform_awareness",
    cadence: "Evergreen Anchor",
    description: "Why persistent Creative Infrastructure outperforms disposable tools and generic prompts.",
    defaultLayoutId: "monolith_quote",
    defaultIllustrationId: "creative_brain_network",
  },
  {
    id: "ser_seasonal_editions",
    name: "Seasonal Editions",
    category: "seasonal_content",
    cadence: "Monthly / Topical",
    description: "Timed campaigns for release quarters, year-end brand refreshes, and cultural moments.",
    defaultLayoutId: "collage_poster",
    defaultIllustrationId: "abstract_editorial_sculpture",
  },
];

export const BRAND_ROOM_PALETTES: BrandRoomPaletteMeta[] = [
  {
    id: "keedo_crimson_obsidian",
    name: "Crimson Obsidian (Signature)",
    background: "#0B0C10",
    surface: "#14161D",
    accent: "#DC2626",
    textPrimary: "#F8FAFC",
    textMuted: "#94A3B8",
  },
  {
    id: "keedo_warm_bone",
    name: "Warm Bone Editorial",
    background: "#F5F2EC",
    surface: "#EAE4D9",
    accent: "#DC2626",
    textPrimary: "#111318",
    textMuted: "#57534E",
  },
  {
    id: "keedo_cobalt_brand",
    name: "Ultramarine Brand Studio",
    background: "#081226",
    surface: "#101E3A",
    accent: "#2563EB",
    textPrimary: "#F8FAFC",
    textMuted: "#93C5FD",
  },
  {
    id: "keedo_emerald_studio",
    name: "Emerald Studio Pulse",
    background: "#071712",
    surface: "#0F2921",
    accent: "#10B981",
    textPrimary: "#ECFDF5",
    textMuted: "#6EE7B7",
  },
  {
    id: "keedo_onyx_gold",
    name: "Terracotta & Gold Dark",
    background: "#130F0B",
    surface: "#211912",
    accent: "#F59E0B",
    textPrimary: "#FEFCE8",
    textMuted: "#D6D3D1",
  },
  {
    id: "keedo_pure_monochrome",
    name: "Gallery Paper Ink",
    background: "#FFFFFF",
    surface: "#F1F5F9",
    accent: "#0F172A",
    textPrimary: "#0F172A",
    textMuted: "#475569",
  },
];

const CATEGORY_SET = new Set<string>(BRAND_ROOM_CATEGORIES.map((c) => c.id));
const FORMAT_SET = new Set<string>(BRAND_ROOM_FORMATS.map((f) => f.id));
const LAYOUT_SET = new Set<string>(BRAND_ROOM_LAYOUTS.map((l) => l.id));
const ILLUSTRATION_SET = new Set<string>(BRAND_ROOM_ILLUSTRATIONS.map((i) => i.id));
const CONTACT_SET = new Set<string>(BRAND_ROOM_CONTACT_TREATMENTS.map((c) => c.id));
const PALETTE_SET = new Set<string>(BRAND_ROOM_PALETTES.map((p) => p.id));

export function isValidBrandRoomCategory(v: unknown): v is BrandRoomCategoryId {
  return typeof v === "string" && CATEGORY_SET.has(v);
}

export function isValidBrandRoomFormat(v: unknown): v is BrandRoomFormatId {
  return typeof v === "string" && FORMAT_SET.has(v);
}

export function isValidBrandRoomLayout(v: unknown): v is BrandRoomLayoutId {
  return typeof v === "string" && LAYOUT_SET.has(v);
}

export function isValidBrandRoomIllustration(v: unknown): v is BrandRoomIllustrationId {
  return typeof v === "string" && ILLUSTRATION_SET.has(v);
}

export function isValidBrandRoomContactTreatment(v: unknown): v is BrandRoomContactTreatmentId {
  return typeof v === "string" && CONTACT_SET.has(v);
}

export function isValidBrandRoomPalette(v: unknown): v is string {
  return typeof v === "string" && PALETTE_SET.has(v);
}

export function pickDefaultIllustrationForCategory(cat: BrandRoomCategoryId): BrandRoomIllustrationId {
  switch (cat) {
    case "artist_focused":
      return "artist_studio_session";
    case "brand_focused":
      return "brand_identity_architecture";
    case "creative_education":
    case "showcase_portfolio":
      return "creative_ops_pipeline";
    case "membership_promotion":
    case "product_announcement":
      return "membership_ecosystem";
    case "feature_launch":
    case "thought_leadership":
      return "creative_brain_network";
    case "community_engagement":
    case "seasonal_content":
      return "african_creative_futures";
    case "behind_the_scenes":
      return "audio_mastering_waveform";
    case "launch_campaign":
      return "release_rollout_stages";
    case "testimonials_stories":
      return "community_creative_circle";
    default:
      return "abstract_editorial_sculpture";
  }
}

export function pickDefaultContactForCategory(cat: BrandRoomCategoryId): BrandRoomContactTreatmentId {
  switch (cat) {
    case "promotional_offer":
    case "membership_promotion":
      return "whatsapp_response";
    case "launch_campaign":
    case "product_announcement":
      return "contact_panel";
    case "creative_education":
    case "thought_leadership":
      return "minimal_footer";
    case "artist_focused":
    case "brand_focused":
    case "feature_launch":
      return "cta_footer";
    case "community_engagement":
    case "seasonal_content":
      return "website_strip";
    default:
      return "signature";
  }
}

export function composeBrandRoomBrief(input: {
  category: BrandRoomCategoryId;
  topic: string;
  objective?: string;
  targetAudience?: string;
  keyMessage?: string;
  formatId?: BrandRoomFormatId;
  layoutId?: BrandRoomLayoutId;
  illustrationId?: BrandRoomIllustrationId;
  contactTreatment?: BrandRoomContactTreatmentId;
}): {
  eyebrow: string;
  headline: string;
  subheadline: string;
  bodyCopy: string;
  ctaLabel: string;
  caption: string;
  hashtags: string[];
  recommendedLayoutId: BrandRoomLayoutId;
  recommendedIllustrationId: BrandRoomIllustrationId;
  recommendedContactTreatment: BrandRoomContactTreatmentId;
  recommendedPaletteId: string;
  artDirectionNote: string;
  variants: BrandRoomVariantSpec[];
} {
  const cat = BRAND_ROOM_CATEGORIES.find((c) => c.id === input.category) || BRAND_ROOM_CATEGORIES[0];
  const topic = (input.topic || cat.label).trim();
  const objective = (input.objective || cat.defaultObjective).trim();
  const audience = (input.targetAudience || cat.defaultAudience).trim();
  const keyMessage = (input.keyMessage || `Build inside one persistent Creative OS instead of scattered tools.`).trim();

  let recommendedLayoutId: BrandRoomLayoutId = input.layoutId || "illustrated_story";
  let recommendedPaletteId = "keedo_crimson_obsidian";

  switch (input.category) {
    case "artist_focused":
      recommendedLayoutId = input.layoutId || "illustrated_story";
      recommendedPaletteId = "keedo_crimson_obsidian";
      break;
    case "brand_focused":
      recommendedLayoutId = input.layoutId || "swiss_editorial";
      recommendedPaletteId = "keedo_warm_bone";
      break;
    case "thought_leadership":
      recommendedLayoutId = input.layoutId || "manifesto_column";
      recommendedPaletteId = "keedo_cobalt_brand";
      break;
    case "membership_promotion":
    case "promotional_offer":
      recommendedLayoutId = input.layoutId || "spotlight_metric";
      recommendedPaletteId = "keedo_onyx_gold";
      break;
    case "creative_education":
    case "showcase_portfolio":
      recommendedLayoutId = input.layoutId || "diagram_explainer";
      recommendedPaletteId = "keedo_warm_bone";
      break;
    case "feature_launch":
    case "product_announcement":
      recommendedLayoutId = input.layoutId || "product_release_grid";
      recommendedPaletteId = "keedo_crimson_obsidian";
      break;
    case "behind_the_scenes":
      recommendedLayoutId = input.layoutId || "split_showcase";
      recommendedPaletteId = "keedo_emerald_studio";
      break;
    case "community_engagement":
    case "seasonal_content":
      recommendedLayoutId = input.layoutId || "collage_poster";
      recommendedPaletteId = "keedo_onyx_gold";
      break;
    case "creative_inspiration":
      recommendedLayoutId = input.layoutId || "brutalist_typo";
      recommendedPaletteId = "keedo_pure_monochrome";
      break;
    default:
      recommendedLayoutId = input.layoutId || "kinetic_poster";
      recommendedPaletteId = "keedo_crimson_obsidian";
  }

  const recommendedIllustrationId =
    input.illustrationId || pickDefaultIllustrationForCategory(input.category);
  const recommendedContactTreatment =
    input.contactTreatment || pickDefaultContactForCategory(input.category);

  const eyebrow = `KEEDOHUB · ${cat.label.toUpperCase()}`;
  const headline = topic.length <= 58 ? topic : `${topic.slice(0, 55).trim()}…`;
  const subheadline = keyMessage.length <= 120 ? keyMessage : `${keyMessage.slice(0, 117).trim()}…`;
  const bodyCopy = `Built for ${audience}: ${objective}. Connect persistent Creative DNA to releases, briefs, studio production, and deliverables.`;

  const ctaLabel =
    input.category === "artist_focused"
      ? "Launch Artist Workspace"
      : input.category === "brand_focused"
      ? "Open Brand Workspace"
      : input.category === "membership_promotion"
      ? "Explore Membership Plans"
      : "Start Your Brief";

  const caption = `${headline}\n\n${keyMessage}\n\nBuilt for ${audience}. Step into KeedoHub — unified Creative Infrastructure for positioning, production briefs, QC, and finished assets.`;

  const hashtags = [
    "#KeedoHub",
    "#CreativeInfrastructure",
    input.category === "artist_focused" ? "#MusicReleaseStrategy" : "#BrandSystems",
    input.category === "community_engagement" ? "#AfricanCreators" : "#CreativeOperations",
    "#StudioWorkflow",
  ];

  const now = new Date().toISOString();
  const variants: BrandRoomVariantSpec[] = [
    {
      id: `var_${Math.random().toString(36).slice(2, 8)}`,
      formatId: "ig_feed",
      layoutId: recommendedLayoutId,
      illustrationId: recommendedIllustrationId,
      headline,
      subheadline,
      ctaLabel,
      caption,
      createdAt: now,
    },
    {
      id: `var_${Math.random().toString(36).slice(2, 8)}`,
      formatId: "ig_story",
      layoutId: "kinetic_poster",
      illustrationId: recommendedIllustrationId,
      headline: headline.split(" ").slice(0, 6).join(" "),
      subheadline: `For ${audience} — step inside KeedoHub.`,
      ctaLabel,
      caption,
      createdAt: now,
    },
    {
      id: `var_${Math.random().toString(36).slice(2, 8)}`,
      formatId: "x_post",
      layoutId: "split_showcase",
      illustrationId: recommendedIllustrationId,
      headline,
      subheadline: keyMessage,
      ctaLabel,
      caption,
      createdAt: now,
    },
    {
      id: `var_${Math.random().toString(36).slice(2, 8)}`,
      formatId: "linkedin_post",
      layoutId: "diagram_explainer",
      illustrationId: recommendedIllustrationId,
      headline,
      subheadline: bodyCopy,
      ctaLabel,
      caption,
      createdAt: now,
    },
  ];

  return {
    eyebrow,
    headline,
    subheadline,
    bodyCopy,
    ctaLabel,
    caption,
    hashtags,
    recommendedLayoutId,
    recommendedIllustrationId,
    recommendedContactTreatment,
    recommendedPaletteId,
    artDirectionNote: `Paired "${recommendedLayoutId}" composition with "${recommendedIllustrationId}" editorial vector scene and "${recommendedPaletteId}" palette.`,
    variants,
  };
}

// Curated evergreen KeedoHub marketing angles grounded strictly in real platform capabilities
const IDEA_BANK: Array<Omit<BrandRoomContentIdea, "id">> = [
  {
    title: "Why Creative Work Fails in Chat Threads",
    category: "platform_awareness",
    seriesTitle: "The KeedoHub Difference",
    angle: "Operational Clarity",
    objective: "Show why scattered WhatsApp/Drive threads slow artists and founders down",
    targetAudience: "Artists & Independent Brands",
    topic: "Stop Running Serious Creative Work Inside Random Group Chats",
    keyMessage: "Briefs, references, feedback rounds, and final files deserve structured Creative Infrastructure.",
    formatId: "ig_feed",
    layoutId: "brutalist_typo",
    illustrationId: "creative_ops_pipeline",
    paletteId: "keedo_crimson_obsidian",
    contactTreatment: "signature",
    eyebrow: "THE KEEDOHUB DIFFERENCE",
    headline: "Your Art Shouldn't Live Inside Random Chat Threads.",
    subheadline: "When briefs, approvals, and masters scatter across apps, momentum breaks.",
    bodyCopy: "KeedoHub keeps Artist DNA, Brand DNA, studio briefs, revisions, and approved library deliverables together.",
    ctaLabel: "Build in KeedoHub",
    caption: "Lost a cover art revision inside 400 messages?\n\nKeedoHub replaces scattered drive folders and forgotten chat threads with an organized Creative Operating System.\n\nSend briefs, track studio QC, approve deliverables, and keep every finished file in one permanent vault.",
    hashtags: ["#KeedoHub", "#CreativeInfrastructure", "#CreativeOperations", "#ArtistWorkflow"],
    suggestedTiming: "Tuesday · 10:00 WAT",
  },
  {
    title: "Your Sound Deserves Release Infrastructure",
    category: "artist_focused",
    seriesTitle: "Artist Growth Notes",
    angle: "Release Preparation",
    objective: "Drive independent artists to organize their next single/EP rollout in Artist OS",
    targetAudience: "Recording Artists & Managers",
    topic: "Prepare Covers, EPKs & 6-Week Momentum Before Release Friday",
    keyMessage: "Great songs still underperform when cover systems, metadata, and rollout assets are rushed.",
    formatId: "ig_carousel",
    layoutId: "illustrated_story",
    illustrationId: "release_rollout_stages",
    paletteId: "keedo_crimson_obsidian",
    contactTreatment: "cta_footer",
    eyebrow: "ARTIST GROWTH NOTES",
    headline: "Great Songs Deserve Prepared Release Rollouts.",
    subheadline: "Connect your Artist DNA, release roadmap, cover briefs, and EPK inside one workspace.",
    bodyCopy: "Move from pre-release hook discovery to 6-week post-release sustain with organized studio milestones.",
    ctaLabel: "Open Artist OS",
    caption: "Release day is minute zero—not the finish line.\n\nInside KeedoHub Artist OS, every track carries its sonic identity, cover artwork requests, EPK kit, and post-release rollout stages in one structured hub.",
    hashtags: ["#KeedoHub", "#ArtistOS", "#MusicRelease", "#IndependentArtist"],
    suggestedTiming: "Monday · 11:00 WAT",
  },
  {
    title: "Consistency Builds Business Trust",
    category: "brand_focused",
    seriesTitle: "Brand Growth Notes",
    angle: "Visual & Document Cohesion",
    objective: "Attract founders and companies needing coherent brand identity and documents",
    targetAudience: "Founders & Growth Teams",
    topic: "When Proposals, Social Assets & Brand Voice Match Every Time",
    keyMessage: "Businesses win higher trust when every outgoing proposal and visual speaks the same brand language.",
    formatId: "linkedin_post",
    layoutId: "split_showcase",
    illustrationId: "brand_identity_architecture",
    paletteId: "keedo_warm_bone",
    contactTreatment: "contact_panel",
    eyebrow: "BRAND GROWTH NOTES",
    headline: "Inconsistent Presentation Quietly Costs Businesses Clients.",
    subheadline: "Unify Brand DNA, identity assets, proposals, and studio production in one system.",
    bodyCopy: "Keep positioning, messaging, documents, and campaign creatives aligned across your whole team.",
    ctaLabel: "Explore Brand OS",
    caption: "If your Instagram says one thing, your proposal PDF looks from 2019, and your team re-explains your offer on every brief—your brand infrastructure is leaking trust.\n\nKeedoHub Brand OS anchors your identity, documents, and studio creative production together.",
    hashtags: ["#KeedoHub", "#BrandOS", "#BrandIdentity", "#BusinessGrowth"],
    suggestedTiming: "Wednesday · 09:30 WAT",
  },
  {
    title: "How a Brief Moves From Idea to Approved File",
    category: "creative_education",
    seriesTitle: "From Brief to Delivery",
    angle: "Educational Workflow Diagram",
    objective: "Demystify KeedoHub's managed Creative Department workflow",
    targetAudience: "Artists & Businesses",
    topic: "4 Clear Stages: Brief, Production, Internal QC & Final Vault",
    keyMessage: "Clear revision gates mean faster turnarounds and zero mystery.",
    formatId: "ig_feed",
    layoutId: "diagram_explainer",
    illustrationId: "creative_ops_pipeline",
    paletteId: "keedo_pure_monochrome",
    contactTreatment: "minimal_footer",
    eyebrow: "FROM BRIEF TO DELIVERY",
    headline: "Inside One Clean Studio Production Cycle.",
    subheadline: "Structured briefs go straight to studio craft, internal QC, client review, and library delivery.",
    bodyCopy: "Every deliverable carries traceable revisions and direct Asset Vault placement once approved.",
    ctaLabel: "Submit a Brief",
    caption: "How creative work actually finishes on time:\n1. Structured brief linked to your DNA\n2. Dedicated studio production\n3. Internal Quality Control check\n4. Clean client review & permanent vault delivery.\n\nNo guessing where your project stands.",
    hashtags: ["#KeedoHub", "#CreativeDepartment", "#DesignOps", "#CreativeProcess"],
    suggestedTiming: "Thursday · 12:00 WAT",
  },
  {
    title: "Why Context Beats Generic Prompts",
    category: "feature_launch",
    seriesTitle: "KeedoHub Explained",
    angle: "Feature Spotlight: Creative Brain",
    objective: "Demonstrate persistent Creative Brain memory over stateless prompt chats",
    targetAudience: "Creators & Brands",
    topic: "Creative Brain Remembers Your Sound, Audience & Milestones",
    keyMessage: "Persistent Creative Memory means smarter next-step guidance without repeating your backstory.",
    formatId: "x_post",
    layoutId: "collage_poster",
    illustrationId: "creative_brain_network",
    paletteId: "keedo_cobalt_brand",
    contactTreatment: "cta_footer",
    eyebrow: "KEEDOHUB EXPLAINED",
    headline: "Stop Re-Explaining Your Brand Every Morning.",
    subheadline: "Creative Brain connects your DNA, active releases, and deadlines into living memory.",
    bodyCopy: "Get contextual launch guidance tailored to your actual catalog and brand positioning.",
    ctaLabel: "Try Creative Brain",
    caption: "Generic tools forget who you are the second you open a new tab.\n\nKeedoHub's Creative Brain stays wired to your Artist DNA or Brand DNA, active deadlines, and saved creative memory so every brief starts miles ahead.",
    hashtags: ["#KeedoHub", "#CreativeBrain", "#BrandContext", "#CreatorTools"],
    suggestedTiming: "Tuesday · 16:00 WAT",
  },
  {
    title: "Building World-Class African Creative Systems",
    category: "community_engagement",
    seriesTitle: "African Creative Futures",
    angle: "Cultural & Industry Conversation",
    objective: "Celebrate disciplined creative ambition across Lagos and the global diaspora",
    targetAudience: "African Artists, Founders & Studios",
    topic: "Talent Is Abundant. Creative Infrastructure Multiplies It.",
    keyMessage: "World-class African music and brands deserve world-class operational systems.",
    formatId: "ig_carousel",
    layoutId: "kinetic_poster",
    illustrationId: "african_creative_futures",
    paletteId: "keedo_onyx_gold",
    contactTreatment: "website_strip",
    eyebrow: "AFRICAN CREATIVE FUTURES",
    headline: "Talent Opens the Door. Infrastructure Keeps You in the Room.",
    subheadline: "Built in Lagos for ambitious artists, founders, and creative teams everywhere.",
    bodyCopy: "Elevate how your releases, identities, and pitches present to the global market.",
    ctaLabel: "Join KeedoHub",
    caption: "Our scene never lacked imagination, rhythm, or hustle.\n\nWhat multiplies talent at scale is infrastructure: consistent branding, release preparation, clean contracts, and repeatable creative systems.",
    hashtags: ["#KeedoHub", "#AfricanCreators", "#LagosCreative", "#CreativeEconomy"],
    suggestedTiming: "Friday · 15:00 WAT",
  },
  {
    title: "Audio Masters Need Clean Technical QC",
    category: "behind_the_scenes",
    seriesTitle: "Inside the Creative Department",
    angle: "Studio Craft & Standards",
    objective: "Highlight LUFS, True Peak, and private audio mastering checks",
    targetAudience: "Artists, Engineers & Labels",
    topic: "What We Check Before Any Master Version Is Cleared",
    keyMessage: "Real technical checks prevent streaming clipping and distorted club playback.",
    formatId: "youtube_thumb",
    layoutId: "split_showcase",
    illustrationId: "audio_mastering_waveform",
    paletteId: "keedo_emerald_studio",
    contactTreatment: "minimal_footer",
    eyebrow: "INSIDE THE CREATIVE DEPARTMENT",
    headline: "Built for Loudness Standards & Clean Dynamic Translation.",
    subheadline: "Private audio versioning paired with LUFS and True Peak inspection before delivery.",
    bodyCopy: "Keep demo passes, mixes, and final DSP masters organized inside your secure studio vault.",
    ctaLabel: "Inspect Audio Studio",
    caption: "Uploading the wrong mix version or clipping at -0.1dB undermines months in the booth.\n\nInside KeedoHub, Audio QA and version tracking keep every stem, reference mix, and final master clear before release.",
    hashtags: ["#KeedoHub", "#AudioMastering", "#StudioQC", "#MusicProduction"],
    suggestedTiming: "Friday · 18:00 WAT",
  },
  {
    title: "Direct Studio Support via WhatsApp",
    category: "promotional_offer",
    seriesTitle: "The KeedoHub Difference",
    angle: "Direct Response Inquiry",
    objective: "Convert leads with direct project scoping over WhatsApp or brief modal",
    targetAudience: "Businesses & Release Teams",
    topic: "Have an Upcoming Launch? Scope Your Creative Kit Today",
    keyMessage: "Speak directly with KeedoHub production coordination to structure your next deliverables.",
    formatId: "ig_story",
    layoutId: "spotlight_metric",
    illustrationId: "membership_ecosystem",
    paletteId: "keedo_crimson_obsidian",
    contactTreatment: "whatsapp_response",
    eyebrow: "MANAGED CREATIVE SUPPORT",
    headline: "Need Covers, Brand Kits & Launch Assets Without Friction?",
    subheadline: "Start a brief in-app or message our Lagos coordination desk on WhatsApp.",
    bodyCopy: "Clear deliverables, predictable review stages, and organized final files.",
    ctaLabel: "Message Studio Desk",
    caption: "Planning a drop, business rebrand, or pitch deck?\n\nMessage the KeedoHub studio desk directly on WhatsApp (+234-810-446-5924) or submit a brief inside your workspace.",
    hashtags: ["#KeedoHub", "#CreativeStudio", "#BrandDesign", "#LagosBusiness"],
    suggestedTiming: "Thursday · 17:30 WAT",
  },
  {
    title: "Curated Documents & Business Templates",
    category: "product_announcement",
    seriesTitle: "Resource Spotlight",
    angle: "Product Ecosystem Showcase",
    objective: "Educate users on real Contracts, Proposals, and Press Kits built into Documents Hub",
    targetAudience: "Founders, Managers & Agencies",
    topic: "Contracts, Proposals & EPKs Drawn Straight From Your Brand DNA",
    keyMessage: "Stop starting client proposals or artist EPKs from messy blank pages.",
    formatId: "editorial_cover",
    layoutId: "collage_poster",
    illustrationId: "membership_ecosystem",
    paletteId: "keedo_warm_bone",
    contactTreatment: "signature",
    eyebrow: "RESOURCE SPOTLIGHT",
    headline: "Proposals, Contracts & EPKs Already Wired to Your Identity.",
    subheadline: "Generate clean, client-ready documentation powered by your stored workspace DNA.",
    bodyCopy: "Every outgoing document carries consistent tone, positioning, and contact credentials.",
    ctaLabel: "Open Documents Hub",
    caption: "Good creative businesses don't lose deals on talent—they lose speed drafting proposals and scopes from scratch.\n\nKeedoHub's Documents Hub keeps official templates ready to tailor directly from your Brand or Artist DNA.",
    hashtags: ["#KeedoHub", "#ResourceSpotlight", "#CreativeBusiness", "#EPK"],
    suggestedTiming: "Wednesday · 13:00 WAT",
  },
  {
    title: "Why Consistent Creativity Outperforms Viral Luck",
    category: "thought_leadership",
    seriesTitle: "The KeedoHub Difference",
    angle: "Editorial Manifesto",
    objective: "Build deep resonance around sustainable creative discipline",
    targetAudience: "All Creators & Founders",
    topic: "Systems Beat Motivation When Launches Get Real",
    keyMessage: "When your tools hold your standards, you ship steadily across every quarter.",
    formatId: "ig_feed",
    layoutId: "monolith_quote",
    illustrationId: "abstract_editorial_sculpture",
    paletteId: "keedo_crimson_obsidian",
    contactTreatment: "signature",
    eyebrow: "EDITORIAL MANIFESTO",
    headline: "Inspiration Starts Work. Systems Help You Finish Consistently.",
    subheadline: "Build creative habits backed by structured workspaces, briefs, and asset vaults.",
    bodyCopy: "KeedoHub is built for artists and brands committed to showing up professionally every cycle.",
    ctaLabel: "Enter KeedoHub",
    caption: "One viral moment won't sustain a label or company if the next three launches stall in chaos.\n\nSystems keep quality high even when deadlines tighten.",
    hashtags: ["#KeedoHub", "#CreativeSystems", "#ConsistentCreativity", "#BuildWithIntent"],
    suggestedTiming: "Sunday · 18:00 WAT",
  },
  {
    title: "Why Membership Unlocks Continuous Creative Velocity",
    category: "membership_promotion",
    seriesTitle: "KeedoHub Explained",
    angle: "Membership Value Comparison",
    objective: "Explain Pro workspace entitlements, expanded vault storage, and studio priority",
    targetAudience: "Active Free Workspace Owners",
    topic: "Upgrade When Your Catalog & Team Need Full Capacity",
    keyMessage: "Start free to organize your DNA; step into Pro when releases and studio requests scale.",
    formatId: "ig_carousel",
    layoutId: "product_release_grid",
    illustrationId: "community_creative_circle",
    paletteId: "keedo_onyx_gold",
    contactTreatment: "contact_panel",
    eyebrow: "MEMBERSHIP VALUE",
    headline: "Built to Grow From First Release to Full Creative Studio.",
    subheadline: "Compare Free Workspace Foundations with Pro Production Priority & Expanded Vaults.",
    bodyCopy: "Predictable creative entitlements designed around real release and campaign volume.",
    ctaLabel: "Compare Plans",
    caption: "KeedoHub gives every Artist and Business a structured home free to start.\n\nWhen monthly deliverables, multi-user collaboration, and studio turnaround speed matter, Artist Pro and Brand Pro expand your workspace cleanly.",
    hashtags: ["#KeedoHub", "#Membership", "#ArtistPro", "#BrandPro"],
    suggestedTiming: "Tuesday · 14:00 WAT",
  },
  {
    title: "Q4 Cultural Drops & Year-End Brand Refreshes",
    category: "seasonal_content",
    seriesTitle: "Seasonal Editions",
    angle: "Seasonal Planning Dispatch",
    objective: "Prompt timely planning ahead of peak Q4/Festive release and brand windows",
    targetAudience: "Artists & Consumer Brands",
    topic: "Lock Your Festive Visuals & Release Assets Weeks Ahead",
    keyMessage: "Peak cultural seasons reward creators who prepare artwork, stories, and promos early.",
    formatId: "print_flyer",
    layoutId: "manifesto_column",
    illustrationId: "african_creative_futures",
    paletteId: "keedo_crimson_obsidian",
    contactTreatment: "end_card",
    eyebrow: "SEASONAL EDITION",
    headline: "Peak Cultural Windows Reward Prepared Creators.",
    subheadline: "Organize seasonal promos, cover variants, and brand campaigns before the rush hits.",
    bodyCopy: "Export square, portrait, story, and print formats from one aligned campaign kit.",
    ctaLabel: "Plan Seasonal Kit",
    caption: "Every festive drop and end-of-year sale gets crowded fast.\n\nPrepare your visual identity, story cards, and campaign captions weeks in advance inside KeedoHub so launch week runs effortlessly.",
    hashtags: ["#KeedoHub", "#SeasonalCampaign", "#BrandLaunch", "#FestiveDrops"],
    suggestedTiming: "Monday · 16:00 WAT",
  },
];

export function generateBrandRoomIdeas(input?: {
  category?: BrandRoomCategoryId | "all";
  seriesTitle?: string;
  targetAudience?: string;
  formatId?: BrandRoomFormatId;
  count?: number;
  existingHeadlines?: string[];
}): BrandRoomContentIdea[] {
  const existingSet = new Set(
    (input?.existingHeadlines || []).map((h) => h.trim().toLowerCase()).filter(Boolean)
  );
  const maxCount = Math.max(1, Math.min(12, Number(input?.count) || 6));

  const allItems = IDEA_BANK.map((item) => ({
    ...item,
    formatId: (isValidBrandRoomFormat(item.formatId) ? item.formatId : "ig_carousel") as BrandRoomFormatId,
  }));

  let candidates = [...allItems];

  if (input?.category && input.category !== "all" && isValidBrandRoomCategory(input.category)) {
    const exact = candidates.filter((c) => c.category === input.category);
    if (exact.length > 0) candidates = exact;
  }

  if (input?.seriesTitle && input.seriesTitle !== "all") {
    const ser = candidates.filter(
      (c) => c.seriesTitle.toLowerCase() === input.seriesTitle!.toLowerCase()
    );
    if (ser.length > 0) candidates = ser;
  }

  if (input?.targetAudience && input.targetAudience.trim()) {
    const aud = input.targetAudience.trim().toLowerCase();
    if (aud !== "all audiences") {
      const matched = candidates.filter((c) => c.targetAudience.toLowerCase().includes(aud));
      if (matched.length > 0) candidates = matched;
    }
  }

  // Prioritize non-duplicate exact matches first, then backfill from remaining non-duplicate IDEA_BANK entries
  const freshExact = candidates.filter((c) => !existingSet.has(c.headline.trim().toLowerCase()));
  const seenHeadlines = new Set(freshExact.map((c) => c.headline.trim().toLowerCase()));
  const freshSupplemental = allItems.filter(
    (c) => !existingSet.has(c.headline.trim().toLowerCase()) && !seenHeadlines.has(c.headline.trim().toLowerCase())
  );

  const pool = [...freshExact, ...freshSupplemental];
  const fallbackPool = pool.length > 0 ? pool : candidates;

  // Rotate supplemental tail gently without disturbing priority exact matches
  const tailOffset = freshSupplemental.length > 0 ? Math.floor(Date.now() / 1000) % freshSupplemental.length : 0;
  const rotatedTail = [
    ...freshSupplemental.slice(tailOffset),
    ...freshSupplemental.slice(0, tailOffset),
  ];
  const finalPool = freshExact.length > 0 ? [...freshExact, ...rotatedTail] : fallbackPool;

  return finalPool.slice(0, maxCount).map((item, idx) => ({
    ...item,
    formatId: input?.formatId && isValidBrandRoomFormat(input.formatId) ? input.formatId : item.formatId,
    id: `idea_${Date.now().toString(36)}_${idx}`,
  }));
}

export const DEFAULT_CMS_BLOG_POSTS: CmsBlogPost[] = [
  {
    id: "art-1",
    slug: "post-release-momentum-strategy",
    pillar: "artist_releases",
    pillarLabel: "Artist Releases",
    title: "The 6-Week Post-Release Engine: Why 80% of Streaming Lifespan Happens After Release Day",
    subtitle: "Stop treating release day as the finish line. How modern independent artists build perpetual catalog momentum.",
    readTime: "6 min read",
    publishedAt: "December 2026",
    thumbnailSvg: "release",
    author: {
      name: "Dami Vanguard",
      role: "Lead Artist Architect, KeedoHub",
      initials: "DV",
    },
    tags: ["Artist Releases", "Release Strategy", "Music Marketing", "Post-Release Growth", "DSP Strategy"],
    excerpt: "Most artists exhaust their energy, budget, and creative capacity on the 48 hours surrounding release day, leaving their master catalog stranded. Learn how to sequence Week 1 to 6 post-release assets.",
    content: [
      "Every Friday, over 100,000 new songs are uploaded to major streaming platforms. Algorithms like Spotify's Release Radar and Discover Weekly do not measure release-day vanity numbers; they measure algorithmic velocity, completion rates, save-to-listener ratios, and playlist-add momentum over a 28-day window.",
      "The fatal flaw of modern music rollout is treating release day as an arrival point. In reality, release day is simply minute zero. In the Artist Operating Environment, releases are engineered with a three-tier lifecycle: Pre-Release (Hook Discovery), Launch Window (Conversion), and Post-Release (Algorithmic Anchor).",
      "By setting up contextual Artist DNA before your audio hits distribution, you store your core audience personas, sound aesthetics, and lyric themes in Keedohub's Creative Brain. When week 3 hits, the system automatically suggests fresh narrative angles and contextual reels instead of desperate 'stream my song' posts.",
    ],
    takeaways: [
      "Week 1: Focus purely on save-rate and organic listener retention over raw play counts.",
      "Week 2-3: Transition from audio announcement to lyric-story breakdown and community user-generated clips.",
      "Week 4-6: Pitch DSP editors with real 28-day retention metrics for editorial consideration.",
      "Anchor all promotional assets to your central Artist DNA to keep brand coherence intact.",
    ],
    ctaText: "Setup your Artist DNA & 6-Week Release Engine",
    ctaAction: "artist_signup",
    status: "published",
    createdAt: "2026-09-01T00:00:00.000Z",
    updatedAt: "2026-09-01T00:00:00.000Z",
  },
  {
    id: "nig-1",
    slug: "lagos-soundscapes-alte-fusion-independent-wave",
    pillar: "nigeria_radar",
    pillarLabel: "Nigeria Music Radar",
    title: "Lagos Soundscapes: How Independent Afro-Fusion Collectives Are Bypassing Traditional Gatekeepers",
    subtitle: "From underground garage sessions in Lekki to global DSP syncs, independent Nigerian creators are building direct-to-fan infrastructure.",
    readTime: "7 min read",
    publishedAt: "December 2026",
    thumbnailSvg: "release",
    author: {
      name: "Toluwani Adebayo",
      role: "West Africa Music Editor",
      initials: "TA",
    },
    tags: ["Nigeria Music Radar", "Afrobeats", "Alte", "Independent Music", "Lagos"],
    excerpt: "A new wave of independent artists in Lagos is proving that major label backing is no longer a prerequisite for international touring and global streaming traction.",
    content: [
      "The Nigerian music ecosystem has undergone a structural revolution over the past thirty months. While major label imprint deals continue to headline trade publications, the most enduring artistic movements are being engineered by independent collectives operating out of home studios in Lagos, Ibadan, and Abuja.",
      "By leveraging localized distribution networks, transparent split agreements, and direct-to-consumer community channels, emerging acts are retaining 85% to 90% of their master royalties while building fiercely loyal fanbases across London, Atlanta, and Berlin.",
      "Key to this shift is professionalized release preparation: ensuring 24-bit WAV masters, verified ISRC codes, and clean press dossiers are locked prior to distributor ingestion.",
    ],
    takeaways: [
      "Independent distribution paired with localized publishing administration protects long-term catalog equity.",
      "Community-first listening sessions in Lagos often generate higher organic retention than programmatic ad spend.",
      "Collaborative cross-genre production keeps the sound fresh and unconstrained by rigid radio format quotas.",
    ],
    ctaText: "Explore Release Distribution & Readiness in KeedoHub",
    ctaAction: "artist_signup",
    status: "published",
    createdAt: "2026-09-03T00:00:00.000Z",
    updatedAt: "2026-09-03T00:00:00.000Z",
  },
  {
    id: "glb-1",
    slug: "global-independent-distribution-streaming-economics-2026",
    pillar: "global_radar",
    pillarLabel: "Global Music Radar",
    title: "Independent Distribution in 2026: What Stream Share, Direct Fanbases and Royalty Splits Mean for Emerging Acts",
    subtitle: "As streaming royalties evolve toward user-centric payment models, independent artists must rethink where their revenue originates.",
    readTime: "6 min read",
    publishedAt: "December 2026",
    thumbnailSvg: "dsp",
    author: {
      name: "Soren Lindqvist",
      role: "Global Industry Analyst",
      initials: "SL",
    },
    tags: ["Global Music Radar", "Streaming Economics", "Independent Distribution", "Royalty Splits"],
    excerpt: "A comprehensive look at international streaming shifts, emerging direct-to-fan platforms, and the financial reality of global music distribution for independent creators.",
    content: [
      "The global recorded music market surpassed $28 billion last year, yet over 60% of independent artists report struggling to cover production overhead through streaming disbursements alone.",
      "The solution lies in hybrid monetization: combining DSP revenue with direct physical merchandise, VIP community memberships, and sync licensing opportunities across film, television, and interactive media.",
      "Platforms that empower artists to own their direct subscriber data rather than renting transient algorithmic attention are seeing 3x higher lifetime fan value.",
    ],
    takeaways: [
      "Never rely on a single revenue stream; couple DSP distribution with direct fan capture on every release.",
      "Ensure your publishing splits and writer shares are registered with PROs across your primary export territories.",
      "Utilize transparent split sheets to prevent friction with co-writers and producers.",
    ],
    ctaText: "Manage Your Rights & Split Sheets in KeedoHub",
    ctaAction: "artist_signup",
    status: "published",
    createdAt: "2026-09-05T00:00:00.000Z",
    updatedAt: "2026-09-05T00:00:00.000Z",
  },
  {
    id: "craft-1",
    slug: "dsp-pitching-playbook",
    pillar: "craft",
    pillarLabel: "The Craft",
    title: "The Direct-to-Editor DSP Pitch: How to Frame Your Metadata for Algorithmic & Human Placement",
    subtitle: "The exact framework Spotify for Artists and Apple Music editorial curators look for in 500-word pitches.",
    readTime: "5 min read",
    publishedAt: "December 2026",
    thumbnailSvg: "dsp",
    author: {
      name: "Marcus Cole",
      role: "Editorial & Music Curator",
      initials: "MC",
    },
    tags: ["The Craft", "DSP Pitch", "Spotify for Artists", "Metadata", "Music Marketing"],
    excerpt: "Editorial curators read hundreds of pitches every day. Generic marketing claims get skipped. Specific sound palettes, cultural hooks, and planned promo budgets get placed.",
    content: [
      "When editors open Spotify for Artists or Apple Music for Artists, they scan for three specific pillars: sonic reference points (who does this sit next to?), cultural context (what subculture or mood does this serve?), and the artist's confirmed marketing commit.",
      "Writing 'this is my best song yet' guarantees your pitch is ignored. Editors want objective sonic anchors: 'combines Nigerian Alte rhythms with UK Garage basslines, tailored for late-night driving and chill electronic playlists.'",
      "With Keedohub Studio, your Artist DNA and brand context inform every creative decision. Our production team ensures your metadata, genre tags, and pitch materials are professionally prepared for editorial consideration.",
    ],
    takeaways: [
      "Submit your master audio and pitch at least 21 days prior to release date.",
      "Always list 2 specific marquee playlist targets and explain why your track fits the editorial sequence.",
      "Detail your external traffic commitment: mention planned Reels, TikTok sounds, and direct pre-save ads.",
      "Keep metadata (ISRC, UPC, clean explicit tags, producer credits) pristine and verified.",
    ],
    ctaText: "Request Release Asset Kit in KeedoHub",
    ctaAction: "artist_signup",
    status: "published",
    createdAt: "2026-08-15T00:00:00.000Z",
    updatedAt: "2026-08-15T00:00:00.000Z",
  },
  {
    id: "opp-1",
    slug: "global-grant-residency-radar-independent-musicians",
    pillar: "opportunities",
    pillarLabel: "Opportunities",
    title: "Global Grant & Residency Radar: Active Funding Calls for Independent Musicians and Sound Designers",
    subtitle: "Verified funding opportunities, international showcase festivals, and creator residencies open for applications this quarter.",
    readTime: "5 min read",
    publishedAt: "December 2026",
    thumbnailSvg: "ai",
    author: {
      name: "Amina Lawal",
      role: "Opportunities Desk",
      initials: "AL",
    },
    tags: ["Opportunities", "Music Grants", "Artist Residencies", "Showcase Festivals", "Funding"],
    excerpt: "A curated roster of verified grants, international residency programmes, and sync showcase opportunities offering non-dilutive funding and career advancement.",
    content: [
      "Securing non-dilutive funding is one of the most reliable ways for independent artists to finance recording sessions, international touring, and visual art direction without surrendering master ownership.",
      "This quarter features active open calls from international cultural funds, music export offices, and sonic arts residencies across Europe, North America, and West Africa.",
      "Applicants should ensure their EPKs, artist bios, and streaming portfolio links are fully updated and export-ready before submitting.",
    ],
    takeaways: [
      "Prepare your EPK and artist statement in both English and French/Spanish where international grants require bilingual submissions.",
      "Double-check deadline timezones to avoid last-minute portal lockouts.",
      "Keep digital proof of past performances and press coverage accessible in your central Vault.",
    ],
    ctaText: "Build Your EPK & Press Dossier in KeedoHub",
    ctaAction: "artist_signup",
    status: "published",
    createdAt: "2026-09-10T00:00:00.000Z",
    updatedAt: "2026-09-10T00:00:00.000Z",
  },
];

export type { BrandRoomAsset };

// ---------------------------------------------------------------------------
// Phase 14 — Combinatorial Idea Generator & Similarity Scoring
// ---------------------------------------------------------------------------
export function computeTrigrams(text: string): Set<string> {
  const clean = text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const trigrams = new Set<string>();
  for (let i = 0; i <= clean.length - 3; i++) {
    trigrams.add(clean.substring(i, i + 3));
  }
  return trigrams;
}

export function computeDiceCoefficient(a: string, b: string): number {
  const triA = computeTrigrams(a);
  const triB = computeTrigrams(b);
  if (triA.size === 0 || triB.size === 0) return 0;
  let matches = 0;
  for (const t of triA) {
    if (triB.has(t)) matches++;
  }
  return (2 * matches) / (triA.size + triB.size);
}

export function scoreContentSimilarity(
  targetHeadline: string,
  existingItems: Array<{ id: string; title: string; headline: string }>
): BrandRoomSimilarityWarning[] {
  const warnings: BrandRoomSimilarityWarning[] = [];
  for (const item of existingItems) {
    const score = Math.max(
      computeDiceCoefficient(targetHeadline, item.headline || ""),
      computeDiceCoefficient(targetHeadline, item.title || "")
    );
    if (score > 0.45) {
      warnings.push({
        targetType: "asset",
        targetId: item.id,
        targetTitle: item.title,
        targetHeadline: item.headline || item.title,
        similarityScore: Math.round(score * 100) / 100,
      });
    }
  }
  return warnings.sort((a, b) => b.similarityScore - a.similarityScore);
}

const COMBINATORIAL_PILLARS = [
  "Artist Operating System",
  "Brand Creative Infrastructure",
  "Release Execution & DSP Standards",
  "Visual Identity & Consistency",
  "Contextual Creative Intelligence",
];

const COMBINATORIAL_PROBLEMS = [
  "Eliminates last-minute scramble for DSP-compliant cover artwork",
  "Replaces messy Google Drive links with client-ready document portfolios",
  "Ensures release deadlines are locked with milestone-driven creative delivery",
  "Stops founders from sending mismatched templates to high-stakes prospects",
  "Bridges the gap between raw musical talent and world-class release visuals",
];

const COMBINATORIAL_CONTEXTS = [
  "Lagos creative economy & African music ecosystem",
  "Independent digital creators scaling global presence from West Africa",
  "Modern DTC & tech founders building distinct visual authority",
  "DSP editorial curators evaluating streaming presentation quality",
  "Boutique agencies delivering enterprise-grade creative velocity",
];

const COMBINATORIAL_TEMPLATES = [
  {
    category: "artist_focused" as BrandRoomCategoryId,
    headline: "Stop chasing disconnected creative files before release week",
    subheadline: "Every asset, deadline, and DSP deliverable structured in one place.",
    caption: "Release week should be about momentum, not emergency asset hunts. Structure your release milestones and 3000x3000px artwork inside KeedoHub Artist OS.",
    pillar: "Artist Operating System",
  },
  {
    category: "brand_focused" as BrandRoomCategoryId,
    headline: "How independent founders build high-trust business documents",
    subheadline: "Consistent executive documents that close deals without template chaos.",
    caption: "Your proposal is the first tactile proof of your standard. Build editorial-grade profiles, contracts, and proposals backed by immutable Brand DNA.",
    pillar: "Brand Creative Infrastructure",
  },
  {
    category: "platform_awareness" as BrandRoomCategoryId,
    headline: "Creative infrastructure built for serious modern operators",
    subheadline: "A dedicated creative department designed for independence and velocity.",
    caption: "Stop juggling scattered freelancers and fragmented folders. KeedoHub provides sovereign creative infrastructure for music artists and businesses in Lagos and worldwide.",
    pillar: "Release Execution & DSP Standards",
  },
  {
    category: "artist_focused" as BrandRoomCategoryId,
    headline: "DSP-compliant master artwork engineered for streaming scale",
    subheadline: "3000x3000px RGB vectors and photographic composites that pass curator QA.",
    caption: "Streaming platforms reject artwork that lacks resolution or fails thumbnail legibility. Our studio department delivers DSP-guaranteed artwork every time.",
    pillar: "Visual Identity & Consistency",
  },
  {
    category: "brand_focused" as BrandRoomCategoryId,
    headline: "Brand DNA is not just a logo; it is your operational operating system",
    subheadline: "Lock your typography, palette, and voice into an active living memory.",
    caption: "When your team grows, design integrity fractures without centralized rules. Brand OS keeps every deck, email, and social asset aligned to your core mark.",
    pillar: "Contextual Creative Intelligence",
  },
  {
    category: "creative_education" as BrandRoomCategoryId,
    headline: "From creative brief to final studio master without chat thread chaos",
    subheadline: "Structured request scoping, internal QC gates, and permanent vault delivery.",
    caption: "Every creative department needs repeatable checkpoints. KeedoHub routes each brief through production, QC verification, and client sign-off cleanly.",
    pillar: "Release Execution & DSP Standards",
    layoutId: "diagram_explainer" as BrandRoomLayoutId,
    illustrationId: "creative_ops_pipeline" as BrandRoomIllustrationId,
    paletteId: "keedo_warm_bone",
  },
  {
    category: "feature_launch" as BrandRoomCategoryId,
    headline: "Persistent creative memory beats disposable one-off prompts every time",
    subheadline: "Wire your sound, ICP, and past launches into Creative Brain.",
    caption: "Instead of re-explaining your artist story or company positioning each week, Creative Brain references living workspace DNA automatically.",
    pillar: "Contextual Creative Intelligence",
    layoutId: "collage_poster" as BrandRoomLayoutId,
    illustrationId: "creative_brain_network" as BrandRoomIllustrationId,
    paletteId: "keedo_cobalt_brand",
  },
  {
    category: "behind_the_scenes" as BrandRoomCategoryId,
    headline: "Audio versioning & LUFS checks built for streaming clarity",
    subheadline: "Protect your master dynamic range across headphones, club systems, and DSPs.",
    caption: "Keep demo passes, mixes, and final masters versioned cleanly inside your private KeedoHub audio vault before distribution.",
    pillar: "Release Execution & DSP Standards",
    layoutId: "split_showcase" as BrandRoomLayoutId,
    illustrationId: "audio_mastering_waveform" as BrandRoomIllustrationId,
    paletteId: "keedo_emerald_studio",
  },
  {
    category: "community_engagement" as BrandRoomCategoryId,
    headline: "African talent doesn't lack ambition—it multiplies with creative infrastructure",
    subheadline: "Built for ambitious independent musicians, founders, and cultural studios.",
    caption: "World-class African releases and modern brands require organized identity systems, reliable release workflows, and disciplined execution.",
    pillar: "Visual Identity & Consistency",
    layoutId: "kinetic_poster" as BrandRoomLayoutId,
    illustrationId: "african_creative_futures" as BrandRoomIllustrationId,
    paletteId: "keedo_onyx_gold",
  },
];

export function generateEvergreenCombinatorialIdeas(options?: {
  count?: number;
  category?: string;
  formatId?: BrandRoomFormatId;
  targetAudience?: string;
  seedOffset?: number;
}): { ideas: BrandRoomIdeaRecord[] } {
  const count = Math.max(1, Math.min(options?.count || 6, 20));
  const seed = Math.abs(Number(options?.seedOffset) || 0);
  const ideas: BrandRoomIdeaRecord[] = [];
  const now = new Date().toISOString();

  const pool =
    options?.category && isValidBrandRoomCategory(options.category)
      ? COMBINATORIAL_TEMPLATES.filter((t) => t.category === options.category)
      : COMBINATORIAL_TEMPLATES;
  const activePool = pool.length > 0 ? pool : COMBINATORIAL_TEMPLATES;
  const targetFormat: BrandRoomFormatId =
    options?.formatId && isValidBrandRoomFormat(options.formatId) ? options.formatId : "ig_feed";

  for (let i = 0; i < count; i++) {
    const template = activePool[(i + seed) % activePool.length] as typeof COMBINATORIAL_TEMPLATES[number] & {
      layoutId?: BrandRoomLayoutId;
      illustrationId?: BrandRoomIllustrationId;
      paletteId?: string;
    };
    const pillar = COMBINATORIAL_PILLARS[(i + seed) % COMBINATORIAL_PILLARS.length];
    const problemSolved = COMBINATORIAL_PROBLEMS[(i + seed * 2) % COMBINATORIAL_PROBLEMS.length];
    const culturalContext = COMBINATORIAL_CONTEXTS[(i + seed * 3) % COMBINATORIAL_CONTEXTS.length];
    const palette = BRAND_ROOM_PALETTES[(i + seed) % BRAND_ROOM_PALETTES.length];
    const resolvedCategory =
      options?.category && isValidBrandRoomCategory(options.category) ? options.category : template.category;
    const layoutId: BrandRoomLayoutId =
      template.layoutId || BRAND_ROOM_LAYOUTS[(i + seed) % BRAND_ROOM_LAYOUTS.length].id;
    const illustrationId: BrandRoomIllustrationId =
      template.illustrationId || pickDefaultIllustrationForCategory(resolvedCategory);
    const id = `idea_comb_${crypto.randomUUID().substring(0, 8)}`;

    ideas.push({
      id,
      title: `${pillar} · Angle ${i + 1}`,
      category: resolvedCategory,
      seriesTitle: "Evergreen Platform Matrix",
      angle: "Combinatorial Strategy Matrix",
      objective: "Drive qualified engagement and demonstrate creative authority",
      targetAudience:
        options?.targetAudience && options.targetAudience !== "All Audiences"
          ? options.targetAudience
          : resolvedCategory === "artist_focused"
          ? "Independent Artists & Managers"
          : "Business Founders & Brand Leads",
      topic: pillar,
      keyMessage: template.headline,
      formatId: targetFormat,
      layoutId,
      illustrationId,
      paletteId: template.paletteId || palette.id,
      contactTreatment: pickDefaultContactForCategory(resolvedCategory),
      eyebrow: "KEEDOHUB STUDIO",
      headline: template.headline,
      subheadline: template.subheadline,
      bodyCopy: `${problemSolved}. Tailored for ${culturalContext}.`,
      ctaLabel: "Open Workspace",
      caption: `${template.caption}\n\n#KeedoHub #CreativeInfrastructure #DesignSystem`,
      hashtags: ["#KeedoHub", "#CreativeDepartment", "#CreativeInfrastructure", "#LagosCreative"],
      suggestedTiming: "Tuesday / Thursday · Prime Window",
      status: "idea",
      pillar,
      problemSolved,
      culturalContext,
      source: "combinatorial_engine",
      createdBy: "combinatorial_engine",
      createdAt: now,
      updatedAt: now,
    });
  }

  return { ideas };
}

export function analyzeBrandRoomMemory(
  customAssets?: BrandRoomAsset[],
  customIdeas?: any[]
): BrandRoomMemoryDiagnostics {
  let assets = customAssets;
  let ideas = customIdeas;
  if (!assets || !ideas) {
    try {
      const { db } = require("../db");
      assets = assets || db.getBrandRoomAssets();
      ideas = ideas || db.getBrandRoomIdeas();
    } catch {
      assets = assets || [];
      ideas = ideas || [];
    }
  }

  const safeAssets = assets || [];
  const safeIdeas = ideas || [];

  const usedCategoryCounts: Record<string, number> = {};
  const usedSeriesCounts: Record<string, number> = {};

  for (const a of safeAssets) {
    usedCategoryCounts[a.category] = (usedCategoryCounts[a.category] || 0) + 1;
    if (a.seriesTitle) {
      usedSeriesCounts[a.seriesTitle] = (usedSeriesCounts[a.seriesTitle] || 0) + 1;
    }
  }
  for (const idea of safeIdeas) {
    if (idea.category) {
      usedCategoryCounts[idea.category] = (usedCategoryCounts[idea.category] || 0) + 1;
    }
  }

  const coreCategories = [
    "platform_awareness",
    "artist_focused",
    "brand_focused",
    "creative_education",
    "feature_launch",
    "behind_the_scenes",
    "community_engagement",
  ];
  const underrepresentedCategories = coreCategories.filter((c) => (usedCategoryCounts[c] || 0) < 2);

  // Check if any saved assets repeat very similar headlines
  let staleTopicsCount = 0;
  for (let i = 0; i < safeAssets.length; i++) {
    for (let j = i + 1; j < safeAssets.length; j++) {
      if (computeDiceCoefficient(safeAssets[i].headline || "", safeAssets[j].headline || "") > 0.65) {
        staleTopicsCount++;
        break;
      }
    }
  }

  const total = safeAssets.length + safeIdeas.length;
  const freshnessPercent =
    total > 0
      ? Math.min(
          100,
          Math.max(
            25,
            Math.round(100 - underrepresentedCategories.length * 8 - staleTopicsCount * 5)
          )
        )
      : 85;

  return {
    totalSavedAssets: safeAssets.length,
    totalSavedIdeas: safeIdeas.length,
    usedCategoryCounts,
    underrepresentedCategories,
    usedSeriesCounts,
    staleTopicsCount,
    freshnessPercent,
  };
}
