import type {
  BrandRoomAsset,
  BrandRoomCategoryId,
  BrandRoomCategoryMeta,
  BrandRoomFormatId,
  BrandRoomFormatMeta,
  BrandRoomLayoutId,
  BrandRoomLayoutMeta,
  BrandRoomPaletteMeta,
  BrandRoomVariantSpec,
  CmsBlogPost,
} from "../../src/types";

export const BRAND_ROOM_CATEGORIES: BrandRoomCategoryMeta[] = [
  {
    id: "platform_awareness",
    label: "Platform Awareness",
    description: "Core positioning introducing KeedoHub as a Creative Operating System for Artists and Brands.",
    defaultObjective: "Establish category authority and drive signups",
    defaultAudience: "All Audiences",
  },
  {
    id: "product_announcement",
    label: "Product Announcements",
    description: "New managed studio packages, deliverables, or OS capability drops.",
    defaultObjective: "Convert workspace owners onto managed studio offerings",
    defaultAudience: "Creators & Agencies",
  },
  {
    id: "feature_launch",
    label: "Feature Launches",
    description: "Highlight Creative Brain, Release Vault, Private Audio Mastering Vault, or Brand Kit workflows.",
    defaultObjective: "Drive feature adoption across active Artist and Brand tenants",
    defaultAudience: "All Audiences",
  },
  {
    id: "membership_promotion",
    label: "Membership Promotion",
    description: "Artist Pro and Brand Pro plans, quota upgrades, and studio concierge priority.",
    defaultObjective: "Upgrade Free workspaces to Pro memberships",
    defaultAudience: "All Audiences",
  },
  {
    id: "artist_focused",
    label: "Artist-Focused Content",
    description: "Music release engines, cover art direction, EPKs, and DSP rollout sequences.",
    defaultObjective: "Acquire independent recording artists & managers",
    defaultAudience: "Artists",
  },
  {
    id: "brand_focused",
    label: "Brand-Focused Content",
    description: "Brand DNA, business documents, pitch decks, and corporate identity infrastructure.",
    defaultObjective: "Acquire modern founders, studios, and B2B brands",
    defaultAudience: "Brands & Businesses",
  },
  {
    id: "creative_education",
    label: "Creative Education",
    description: "Frameworks on 6-week post-release momentum, DSP pitching metadata, and brand cohesion.",
    defaultObjective: "Educate audience and anchor organic discovery via Blog & carousels",
    defaultAudience: "All Audiences",
  },
  {
    id: "creative_inspiration",
    label: "Creative Inspiration",
    description: "Editorial manifesto statements and visual discipline prompts.",
    defaultObjective: "Build affinity and saves on Instagram & X",
    defaultAudience: "All Audiences",
  },
  {
    id: "behind_the_scenes",
    label: "Behind the Scenes",
    description: "Inside KeedoHub studio QC, art direction rubrics, and audio mastering checks.",
    defaultObjective: "Demonstrate real human studio craft backing the OS",
    defaultAudience: "All Audiences",
  },
  {
    id: "showcase_portfolio",
    label: "KeedoHub Showcase & Portfolio",
    description: "Curated presentation of deliverable specifications and design standards.",
    defaultObjective: "Prove visual and sonic execution caliber",
    defaultAudience: "Creators & Agencies",
  },
  {
    id: "testimonials_stories",
    label: "Testimonials & Case Stories",
    description: "Structured transformation stories highlighting artist and business workflow clarity.",
    defaultObjective: "Reinforce conversion trust with concrete workflow proof",
    defaultAudience: "All Audiences",
  },
  {
    id: "promotional_offer",
    label: "Promotional Offers",
    description: "Seasonal studio production bundles and priority rollout campaigns.",
    defaultObjective: "Drive immediate workspace upgrades or brief submissions",
    defaultAudience: "All Audiences",
  },
  {
    id: "launch_campaign",
    label: "Launch & Growth Campaigns",
    description: "Coordinated multi-channel acquisition bursts across Feed, Stories, X, and LinkedIn.",
    defaultObjective: "Maximize reach and landing-page conversion",
    defaultAudience: "All Audiences",
  },
  {
    id: "seasonal_content",
    label: "Seasonal Content",
    description: "Q1 planning, summer release windows, Q4 brand audits, and year-end recaps.",
    defaultObjective: "Tap timely industry planning cycles",
    defaultAudience: "All Audiences",
  },
  {
    id: "community_engagement",
    label: "Community Engagement",
    description: "Conversation starters, creator check-ins, and interactive studio prompts.",
    defaultObjective: "Spark replies, bookmarks, and shares",
    defaultAudience: "All Audiences",
  },
  {
    id: "thought_leadership",
    label: "Thought Leadership",
    description: "Executive perspectives on Creative OS architecture vs fragmented SaaS tools.",
    defaultObjective: "Position KeedoHub founders and strategists on LinkedIn & Blog",
    defaultAudience: "Brands & Businesses",
  },
];

export const BRAND_ROOM_FORMATS: BrandRoomFormatMeta[] = [
  {
    id: "ig_feed",
    label: "Instagram Feed (1:1)",
    channel: "Instagram",
    aspectRatio: "1:1",
    width: 1080,
    height: 1080,
    usageNote: "Square editorial artwork card & grid centerpiece",
  },
  {
    id: "ig_carousel",
    label: "Instagram Carousel (4:5)",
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
    usageNote: "Vertical fullscreen announcement & swipe-up / link sticker card",
  },
  {
    id: "ig_reel_cover",
    label: "Reel Cover (9:16)",
    channel: "Instagram Reels",
    aspectRatio: "9:16",
    width: 1080,
    height: 1920,
    usageNote: "Bold headline cover safe inside 4:5 center crop",
  },
  {
    id: "tiktok_cover",
    label: "TikTok Visual Card (9:16)",
    channel: "TikTok",
    aspectRatio: "9:16",
    width: 1080,
    height: 1920,
    usageNote: "Vertical opener card with crisp hook zone",
  },
  {
    id: "x_post",
    label: "X / Twitter Visual (16:9)",
    channel: "X / Twitter",
    aspectRatio: "16:9",
    width: 1600,
    height: 900,
    usageNote: "Wide landscape announcement card optimized for X timeline",
  },
  {
    id: "linkedin_post",
    label: "LinkedIn Post Banner",
    channel: "LinkedIn",
    aspectRatio: "1.91:1",
    width: 1200,
    height: 627,
    usageNote: "Executive B2B brand & product editorial card",
  },
  {
    id: "og_banner",
    label: "Web / Blog OG Card",
    channel: "Web & Blog",
    aspectRatio: "1.9:1",
    width: 1200,
    height: 630,
    usageNote: "OpenGraph preview & hero callout artwork",
  },
  {
    id: "youtube_thumb",
    label: "YouTube Thumbnail (16:9)",
    channel: "YouTube",
    aspectRatio: "16:9",
    width: 1280,
    height: 720,
    usageNote: "High-contrast thumbnail framing for studio walkthroughs",
  },
  {
    id: "print_flyer",
    label: "Promotional Poster (A4)",
    channel: "Print & PDF Deck",
    aspectRatio: "1:1.41",
    width: 1240,
    height: 1754,
    usageNote: "High-resolution poster & downloadable PDF one-sheet",
  },
];

export const BRAND_ROOM_LAYOUTS: BrandRoomLayoutMeta[] = [
  {
    id: "swiss_editorial",
    label: "Swiss Grid Editorial",
    description: "Strict typographic grid with top hairline rule, bold display headline, and indexed footer strip.",
    mood: "Structured · Authoritative",
  },
  {
    id: "kinetic_poster",
    label: "Kinetic Signal Poster",
    description: "Dramatic diagonal light beam, oversized typographic lockup, and high-impact crimson pulse frame.",
    mood: "Experimental · Cultural",
  },
  {
    id: "split_showcase",
    label: "Dual-Identity Split",
    description: "Asymmetric two-column composition contrasting headline authority with structured OS specification blocks.",
    mood: "Architectural · Clear",
  },
  {
    id: "monolith_quote",
    label: "Monolith Manifesto",
    description: "Centered high-contrast typographic statement framed inside concentric hairline crop marks.",
    mood: "Minimal · Luxury",
  },
  {
    id: "product_release_grid",
    label: "Studio Spec Sheet",
    description: "Modular product/release framing with metadata cells, coordinate ticks, and sharp CTA bar.",
    mood: "Systematic · Precision",
  },
  {
    id: "cinematic_banner",
    label: "Cinematic Widescreen",
    description: "Letterbox visual frame with subtle gradient vignette and bottom-left editorial anchor.",
    mood: "Editorial · Cinematic",
  },
  {
    id: "manifesto_column",
    label: "Broadsheet Column",
    description: "Magazine column proportions pairing serif/sans hierarchy with numbered callout strips.",
    mood: "Thought Leadership · Refined",
  },
  {
    id: "spotlight_metric",
    label: "Focal Anchor Card",
    description: "Hero typographic badge flanked by geometric radial rings and clear campaign offer footer.",
    mood: "Conversion · Direct",
  },
];

export const BRAND_ROOM_PALETTES: BrandRoomPaletteMeta[] = [
  {
    id: "keedo_crimson_obsidian",
    name: "Crimson Obsidian (Signature)",
    background: "#0B0C10",
    surface: "#14161D",
    accent: "#E11D48",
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
    name: "Deep Onyx Gold",
    background: "#12100E",
    surface: "#1E1A16",
    accent: "#F59E0B",
    textPrimary: "#FEFCE8",
    textMuted: "#D6D3D1",
  },
  {
    id: "keedo_pure_monochrome",
    name: "Gallery Monochrome",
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

export function isValidBrandRoomPalette(v: unknown): v is string {
  return typeof v === "string" && PALETTE_SET.has(v);
}

export function composeBrandRoomBrief(input: {
  category: BrandRoomCategoryId;
  topic: string;
  objective?: string;
  targetAudience?: string;
  keyMessage?: string;
  formatId?: BrandRoomFormatId;
  layoutId?: BrandRoomLayoutId;
}): {
  eyebrow: string;
  headline: string;
  subheadline: string;
  bodyCopy: string;
  ctaLabel: string;
  caption: string;
  hashtags: string[];
  recommendedLayoutId: BrandRoomLayoutId;
  recommendedPaletteId: string;
  artDirectionNote: string;
  variants: BrandRoomVariantSpec[];
} {
  const cat = BRAND_ROOM_CATEGORIES.find((c) => c.id === input.category) || BRAND_ROOM_CATEGORIES[0];
  const topic = (input.topic || cat.label).trim();
  const objective = (input.objective || cat.defaultObjective).trim();
  const audience = (input.targetAudience || cat.defaultAudience).trim();
  const keyMessage = (input.keyMessage || `Build inside one persistent Creative OS instead of scattered tools.`).trim();

  let recommendedLayoutId: BrandRoomLayoutId = input.layoutId || "swiss_editorial";
  let recommendedPaletteId = "keedo_crimson_obsidian";

  switch (input.category) {
    case "artist_focused":
      recommendedLayoutId = input.layoutId || "kinetic_poster";
      recommendedPaletteId = "keedo_crimson_obsidian";
      break;
    case "brand_focused":
    case "thought_leadership":
      recommendedLayoutId = input.layoutId || "split_showcase";
      recommendedPaletteId = "keedo_cobalt_brand";
      break;
    case "membership_promotion":
    case "promotional_offer":
      recommendedLayoutId = input.layoutId || "spotlight_metric";
      recommendedPaletteId = "keedo_onyx_gold";
      break;
    case "creative_education":
    case "testimonials_stories":
      recommendedLayoutId = input.layoutId || "manifesto_column";
      recommendedPaletteId = "keedo_warm_bone";
      break;
    case "feature_launch":
    case "product_announcement":
      recommendedLayoutId = input.layoutId || "product_release_grid";
      recommendedPaletteId = "keedo_crimson_obsidian";
      break;
    case "behind_the_scenes":
    case "showcase_portfolio":
      recommendedLayoutId = input.layoutId || "cinematic_banner";
      recommendedPaletteId = "keedo_emerald_studio";
      break;
    default:
      recommendedLayoutId = input.layoutId || "swiss_editorial";
      recommendedPaletteId = "keedo_crimson_obsidian";
  }

  const eyebrow = `KEEDOHUB // ${cat.label.toUpperCase()}`;
  const headline =
    topic.length <= 58
      ? topic
      : `${topic.slice(0, 55).trim()}...`;

  const subheadline = keyMessage.length <= 120 ? keyMessage : `${keyMessage.slice(0, 117).trim()}...`;
  const bodyCopy = `Engineered for ${audience}: ${objective}. Connect Artist DNA or Brand DNA directly to studio production, releases, approvals, and deliverables.`;

  const ctaLabel =
    input.category === "artist_focused"
      ? "Launch Artist Workspace"
      : input.category === "brand_focused"
      ? "Open Brand Workspace"
      : input.category === "membership_promotion"
      ? "Explore Pro Plans"
      : "Start Free on KeedoHub";

  const caption = `${headline}\n\n${keyMessage}\n\nBuilt for ${audience}. Step into a unified Creative Operating System where positioning, briefs, production QC, and final files live together.\n\n-> keedohub.com`;

  const hashtags = [
    "#KeedoHub",
    "#CreativeOS",
    input.category === "artist_focused" ? "#MusicReleaseStrategy" : "#BrandInfrastructure",
    input.category === "brand_focused" ? "#BrandOperations" : "#CreativeDirection",
    "#StudioWorkflow",
  ];

  const now = new Date().toISOString();
  const variants: BrandRoomVariantSpec[] = [
    {
      id: `var_${Math.random().toString(36).slice(2, 8)}`,
      formatId: "ig_feed",
      layoutId: recommendedLayoutId,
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
      headline: headline.split(" ").slice(0, 6).join(" "),
      subheadline: `For ${audience} — tap to step inside KeedoHub.`,
      ctaLabel,
      caption,
      createdAt: now,
    },
    {
      id: `var_${Math.random().toString(36).slice(2, 8)}`,
      formatId: "x_post",
      layoutId: "cinematic_banner",
      headline,
      subheadline: keyMessage,
      ctaLabel,
      caption,
      createdAt: now,
    },
    {
      id: `var_${Math.random().toString(36).slice(2, 8)}`,
      formatId: "linkedin_post",
      layoutId: "split_showcase",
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
    recommendedPaletteId,
    artDirectionNote: `Paired "${recommendedLayoutId}" layout with "${recommendedPaletteId}" color system to balance headline hierarchy and CTA legibility across ${audience}.`,
    variants,
  };
}

export const DEFAULT_CMS_BLOG_POSTS: CmsBlogPost[] = [
  {
    id: "art-1",
    slug: "post-release-momentum-strategy",
    pillar: "artist",
    pillarLabel: "Artist Operating System",
    title: "The 6-Week Post-Release Engine: Why 80% of Streaming Lifespan Happens After Release Day",
    subtitle: "Stop treating release day as the finish line. How modern independent artists build perpetual catalog momentum.",
    readTime: "6 min read",
    publishedAt: "September 2026",
    thumbnailSvg: "release",
    author: {
      name: "Dami Vanguard",
      role: "Lead Artist Architect, Keedohub",
      initials: "DV",
    },
    tags: ["Release Strategy", "Music Marketing", "Post-Release Growth", "DSP Strategy"],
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
    id: "art-2",
    slug: "dsp-pitching-playbook",
    pillar: "artist",
    pillarLabel: "DSP Strategy",
    title: "The Direct-to-Editor DSP Pitch: How to Frame Your Metadata for Algorithmic & Human Placement",
    subtitle: "The exact framework Spotify for Artists and Apple Music editorial curators look for in 500-word pitches.",
    readTime: "5 min read",
    publishedAt: "August 2026",
    thumbnailSvg: "dsp",
    author: {
      name: "Marcus Cole",
      role: "Editorial & Music Curator",
      initials: "MC",
    },
    tags: ["DSP Pitch", "Spotify for Artists", "Metadata", "Music Marketing"],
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
    id: "brand-1",
    slug: "brand-operating-systems-vs-scattered-tools",
    pillar: "brand",
    pillarLabel: "Brand Operating System",
    title: "Beyond the CRM: Why High-Growth Businesses Are Moving to Operating Environments",
    subtitle: "When your positioning, business documents, contracts, and marketing share the same DNA, execution accelerates 10x.",
    readTime: "7 min read",
    publishedAt: "September 2026",
    thumbnailSvg: "brand",
    author: {
      name: "Elena Rostova",
      role: "Brand Strategy Director",
      initials: "ER",
    },
    tags: ["Branding", "Positioning", "Business Systems", "Operations"],
    excerpt: "Most creative agencies and modern brands juggle 7 different tools: Notion for notes, Google Docs for proposals, Stripe for billing, and Slack for chat. Here is why unifying your Brand DNA transforms delivery.",
    content: [
      "Disconnection is the silent killer of early and mid-stage businesses. The marketing team writes copy that contradicts sales agreements; proposals don't reflect updated pricing tiers; and invoice generation takes 45 minutes of manual back-and-forth.",
      "A true Brand Operating Environment unifies Brand DNA (positioning, value proposition, client personas, core offers) with Business Operations (proposals, contracts, invoices, and service deliveries).",
      "When a client requests a quote, Keedohub automatically pulls from your verified Products & Services catalog, applies your branded typography and voice, and issues a trackable proposal ready for instant e-signature.",
    ],
    takeaways: [
      "Eliminate fragmented dashboards in favor of ONE central operating context.",
      "Anchor company letters, proposals, and contracts to immutable Brand DNA guidelines.",
      "Speed up the quote-to-cash lifecycle from 5 days to under 15 minutes.",
      "Ensure every outgoing artifact mirrors the brand's premium positioning.",
    ],
    ctaText: "Operationalize Your Business with Brand OS",
    ctaAction: "brand_signup",
    status: "published",
    createdAt: "2026-09-05T00:00:00.000Z",
    updatedAt: "2026-09-05T00:00:00.000Z",
  },
  {
    id: "ci-1",
    slug: "contextual-ai-creative-intelligence",
    pillar: "creative_intelligence",
    pillarLabel: "Creative Intelligence",
    title: "Context Over Prompting: Why AI Without Deep DNA Produces Generic Creative Slop",
    subtitle: "The future of generative systems isn't writing longer prompts; it is feeding persistent operating memory into intelligent engines.",
    readTime: "8 min read",
    publishedAt: "September 2026",
    thumbnailSvg: "ai",
    author: {
      name: "Kaelen Vance",
      role: "AI & Creative Technology Lead",
      initials: "KV",
    },
    tags: ["Creative Intelligence", "AI Architecture", "Culture & Trends", "Creative Brain"],
    excerpt: "Every generic ChatGPT prompt yields the same corporate jargon. How Keedohub's Creative Brain fuses DNA, upcoming deadlines, and existing catalog to output high-conviction creative direction.",
    content: [
      "The novelty of generic text and image generation has faded. When every creator and company has access to the same foundational models, generic outputs blend into white noise. The differentiator is proprietary context.",
      "In Keedohub, the Creative Brain does not ask you for prompts. It already knows your target demographic, your sonic signatures, your competitive landscape, your current release stage, and your unresolved tasks.",
      "Formula: Artist/Brand DNA + Active Release/Project + Upcoming Deadlines + Catalog History = Operating Intelligence. The system simply surfaces the next best action.",
    ],
    takeaways: [
      "Stop wasting hours crafting multi-paragraph prompts into isolated chatbots.",
      "Maintain a living creative memory that grows smarter with every release and project completed.",
      "Let intelligence handle operational grunt work so you focus entirely on high-taste creative execution.",
    ],
    ctaText: "Experience Contextual Creative Brain",
    ctaAction: "artist_signup",
    status: "published",
    createdAt: "2026-09-10T00:00:00.000Z",
    updatedAt: "2026-09-10T00:00:00.000Z",
  },
];

export type { BrandRoomAsset };
