import type {
  BrandRoomCategoryId,
  BrandRoomContentPlanStatus,
  BrandRoomCuratedPillarMeta,
  BrandRoomDailyRecommendation,
  BrandRoomFormatId,
  BrandRoomIllustrationId,
  BrandRoomIndustryMeta,
  BrandRoomIndustryType,
  BrandRoomMotionAspectRatio,
  BrandRoomMotionComposition,
  BrandRoomMotionDirectionId,
  BrandRoomMotionDirectionMeta,
  BrandRoomMotionPresetId,
  BrandRoomMotionPresetMeta,
  BrandRoomPlatformChannel,
} from "../../src/types";

export const BRAND_ROOM_CURATED_PILLARS: BrandRoomCuratedPillarMeta[] = [
  {
    id: "brand_positioning",
    label: "Brand & Positioning",
    description: "Core philosophy, Creative Infrastructure narrative, editorial manifestos, and thought leadership.",
    categoryIds: ["platform_awareness", "thought_leadership"],
  },
  {
    id: "artist_release",
    label: "Artists & Releases",
    description: "Release rollouts, single cover art direction, EPKs, and music campaign timelines.",
    categoryIds: ["artist_focused"],
  },
  {
    id: "business_growth",
    label: "Business & Brand Growth",
    description: "Brand DNA clarity, visual consistency, executive positioning, and creative direction for companies.",
    categoryIds: ["brand_focused"],
  },
  {
    id: "creative_ops",
    label: "Product & Creative Ops",
    description: "How structured production, QA checkpoints, Creative Resources, and feature releases eliminate chaos.",
    categoryIds: ["creative_education", "product_announcement", "feature_launch", "behind_the_scenes", "showcase_portfolio"],
  },
  {
    id: "culture_launch",
    label: "Culture & Launch",
    description: "African creative futures, seasonal editions, launch bursts, and studio inspiration.",
    categoryIds: ["community_engagement", "seasonal_content", "launch_campaign", "creative_inspiration"],
  },
  {
    id: "direct_conversion",
    label: "Work Stories & Conversion",
    description: "Verified workflow transformations, membership value, and direct consultation invitations.",
    categoryIds: ["testimonials_stories", "membership_promotion", "promotional_offer"],
  },
];

export const BRAND_ROOM_INDUSTRIES: BrandRoomIndustryMeta[] = [
  {
    id: "keedohub_platform",
    label: "KeedoHub Platform",
    audienceSummary: "Independent artists, managers, and brand founders seeking a Creative Department OS",
    editorialTone: "Authoritative, architectural, cultural, Lagos-to-global creative precision",
  },
  {
    id: "creative_agency",
    label: "Creative Studio & Agency",
    audienceSummary: "Design buyers, CMOs, creative directors, and founder-led brands",
    editorialTone: "Poised, high-craft, process-transparent, selective",
  },
  {
    id: "music_entertainment",
    label: "Music & Entertainment",
    audienceSummary: "Listeners, tastemakers, label partners, and booking promoters",
    editorialTone: "Sonic, visceral, visual-first, atmospheric cadence",
  },
  {
    id: "fashion_apparel",
    label: "Fashion & Apparel",
    audienceSummary: "Style collectors, lookbook followers, and cultural buyers",
    editorialTone: "Editorial, silhouette-led, tactile storytelling",
  },
  {
    id: "tech_saas",
    label: "Tech & SaaS",
    audienceSummary: "Product leaders, operators, and technical decision makers",
    editorialTone: "Sharp, outcome-driven, clarity over hype, product-proof",
  },
  {
    id: "hospitality_lifestyle",
    label: "Hospitality & Lifestyle",
    audienceSummary: "Experience seekers, travelers, and local taste communities",
    editorialTone: "Warm sensory curation, sense of place, invitation-led",
  },
  {
    id: "beauty_wellness",
    label: "Beauty & Wellness",
    audienceSummary: "Ritual-minded consumers seeking grounded formulas and calm luxury",
    editorialTone: "Intentional, textural, science-and-ritual clarity",
  },
  {
    id: "b2b_consulting",
    label: "B2B Advisory & Services",
    audienceSummary: "Executives, founders, and procurement stakeholders",
    editorialTone: "Executive, analytical, case-led proof without jargon",
  },
];

export const BRAND_ROOM_PLATFORMS: BrandRoomPlatformChannel[] = [
  "Instagram",
  "LinkedIn",
  "X",
  "TikTok",
  "YouTube",
  "Newsletter",
  "Blog",
];

export const BRAND_ROOM_PLAN_STATUSES: BrandRoomContentPlanStatus[] = [
  "planned",
  "draft",
  "in_production",
  "approved",
  "published",
];

export const BRAND_ROOM_MOTION_PRESETS: BrandRoomMotionPresetMeta[] = [
  {
    id: "kinetic_typography",
    label: "Kinetic Typography",
    pacing: "Sharp 3-beat word lockups with crimson accent slash",
    durationSec: 6,
    description: "Staggered editorial headline reveals engineered for feeds, announcements, and campaign hooks.",
    defaultSpeed: 1,
    recommendedUse: "Short-form ads, manifesto statements, X & Reels hooks",
  },
  {
    id: "editorial_sweep",
    label: "Editorial Sweep",
    pacing: "Fluid architectural wipe with grid rule draw",
    durationSec: 7,
    description: "Measured horizontal veil reveal paired with slow optical scale on the vector centerpiece.",
    defaultSpeed: 1,
    recommendedUse: "Brand identity showcases, LinkedIn posts, motion posters",
  },
  {
    id: "brutalist_stutter",
    label: "Brutalist Cadence",
    pacing: "High-contrast poster step transitions & frame flash",
    durationSec: 5,
    description: "Crisp Swiss-grid typographic rhythm alternating signal red plates against deep obsidian.",
    defaultSpeed: 1,
    recommendedUse: "Drop teasers, music rollouts, cultural drop announcements",
  },
  {
    id: "signal_pulse",
    label: "Signal Pulse",
    pacing: "Controlled concentric radar expansion & caption glide",
    durationSec: 6,
    description: "Precision signal beam emanating from the emblem behind bold typographic hierarchy.",
    defaultSpeed: 1,
    recommendedUse: "Product promos, live release telemetry, system announcements",
  },
  {
    id: "split_reveal",
    label: "Split Aperture",
    pacing: "Asymmetric vertical curtain parting to reveal artboard",
    durationSec: 6,
    description: "Two-column split veil opening into key message and verified Brand Kit footer strip.",
    defaultSpeed: 1,
    recommendedUse: "Before/after studio stories, 4:5 Instagram posts, launches",
  },
  {
    id: "product_spotlight",
    label: "Product Spotlight",
    pacing: "Focused stage elevation with sequential spec callouts",
    durationSec: 8,
    description: "Foregrounds feature cards and clean metric-free proof points without visual noise.",
    defaultSpeed: 1,
    recommendedUse: "Feature releases, SaaS promos, widescreen 16:9 headers",
  },
];

export const BRAND_ROOM_MOTION_DIRECTIONS: BrandRoomMotionDirectionMeta[] = [
  {
    id: "kinetic_typo_ad",
    label: "Kinetic Typography Ad",
    categoryLabel: "Conversion & Hooks",
    description: "High-velocity typographic hook leading into crisp proposition and CTA end card.",
    defaultPresetId: "kinetic_typography",
    defaultAspectRatio: "4:5",
  },
  {
    id: "brand_typo_lockup",
    label: "Animated Brand Typography",
    categoryLabel: "Brand Identity",
    description: "Architectural wordmark rhythm demonstrating KeedoHub visual discipline in motion.",
    defaultPresetId: "editorial_sweep",
    defaultAspectRatio: "16:9",
  },
  {
    id: "motion_poster",
    label: "Motion Poster",
    categoryLabel: "Editorial Campaign",
    description: "Vertical Swiss poster blending vector artwork with timed caption hierarchy.",
    defaultPresetId: "brutalist_stutter",
    defaultAspectRatio: "4:5",
  },
  {
    id: "product_promo",
    label: "Product Promo",
    categoryLabel: "Feature Spotlight",
    description: "Structured spotlight sequence walking through one core product workflow clearly.",
    defaultPresetId: "product_spotlight",
    defaultAspectRatio: "1:1",
  },
  {
    id: "social_loop",
    label: "Social Motion Loop",
    categoryLabel: "Short-Form Loop",
    description: "Seamless rhythmic 9:16 or 1:1 visual loop built for Stories, Reels, and X video.",
    defaultPresetId: "signal_pulse",
    defaultAspectRatio: "9:16",
  },
  {
    id: "animated_announcement",
    label: "Animated Announcement",
    categoryLabel: "Release / Drop Alert",
    description: "Urgent signal-red header frame signaling launches, residencies, or studio windows.",
    defaultPresetId: "split_reveal",
    defaultAspectRatio: "1:1",
  },
];

export const DEFAULT_BRAND_ROOM_MOTION_COMPOSITIONS: BrandRoomMotionComposition[] = [
  {
    id: "brm_starter_kinetic_01",
    title: "Creative Infrastructure — Kinetic Manifesto",
    directionId: "kinetic_typo_ad",
    presetId: "kinetic_typography",
    aspectRatio: "4:5",
    paletteId: "signal_black",
    illustrationId: "brand_identity_architecture",
    eyebrow: "KEEDOHUB STUDIO",
    headline: "YOUR CREATIVE DEPARTMENT, ALWAYS ON.",
    subheadline: "One architectural system uniting release timelines, brand governance, and studio execution.",
    kineticWords: ["DIRECTION", "PRECISION", "CADENCE"],
    ctaLabel: "Explore Workspace",
    durationSec: 6,
    defaultSpeed: 1,
    loop: true,
    showBrandKitFooter: true,
    status: "approved",
    exportHistory: [],
    createdBy: "system_seed",
    createdAt: "2026-01-10T09:00:00.000Z",
    updatedAt: "2026-01-10T09:00:00.000Z",
  },
  {
    id: "brm_starter_poster_02",
    title: "Release Discipline — Vertical Motion Poster",
    directionId: "motion_poster",
    presetId: "brutalist_stutter",
    aspectRatio: "9:16",
    paletteId: "lagos_noir",
    illustrationId: "release_rollout_stages",
    eyebrow: "ARTIST RELEASE OS",
    headline: "FROM STUDIO BOUNCE TO ROLLOUT DISCIPLINE.",
    subheadline: "Sequence visuals, audio vaults, and campaign deliverables on a single release clock.",
    kineticWords: ["SOUND", "ARTWORK", "ROLLOUT"],
    ctaLabel: "Open Release Engine",
    durationSec: 5,
    defaultSpeed: 1,
    loop: true,
    showBrandKitFooter: true,
    status: "in_review",
    exportHistory: [],
    createdBy: "system_seed",
    createdAt: "2026-01-10T09:05:00.000Z",
    updatedAt: "2026-01-10T09:05:00.000Z",
  },
  {
    id: "brm_starter_brand_03",
    title: "Visual Authority — Widescreen Brand Typography",
    directionId: "brand_typo_lockup",
    presetId: "editorial_sweep",
    aspectRatio: "16:9",
    paletteId: "editorial_paper",
    illustrationId: "creative_ops_pipeline",
    eyebrow: "LAGOS TO GLOBAL",
    headline: "BUILT FOR BRANDS THAT REFUSE TEMPLATE NOISE.",
    subheadline: "Custom creative systems, curated documentation, and repeatable campaign craft.",
    kineticWords: ["IDENTITY", "STRUCTURE", "AUTHORITY"],
    ctaLabel: "Request Brief",
    durationSec: 7,
    defaultSpeed: 1,
    loop: true,
    showBrandKitFooter: true,
    status: "approved",
    exportHistory: [],
    createdBy: "system_seed",
    createdAt: "2026-01-10T09:10:00.000Z",
    updatedAt: "2026-01-10T09:10:00.000Z",
  },
];

export function isValidContentPlanStatus(v: unknown): v is BrandRoomContentPlanStatus {
  return typeof v === "string" && (BRAND_ROOM_PLAN_STATUSES as readonly string[]).includes(v);
}

export function isValidIndustryType(v: unknown): v is BrandRoomIndustryType {
  return typeof v === "string" && BRAND_ROOM_INDUSTRIES.some((i) => i.id === v);
}

export function isValidPlatformChannel(v: unknown): v is BrandRoomPlatformChannel {
  return typeof v === "string" && (BRAND_ROOM_PLATFORMS as readonly string[]).includes(v);
}

export function isValidMotionPresetId(v: unknown): v is BrandRoomMotionPresetId {
  return typeof v === "string" && BRAND_ROOM_MOTION_PRESETS.some((p) => p.id === v);
}

export function isValidMotionDirectionId(v: unknown): v is BrandRoomMotionDirectionId {
  return typeof v === "string" && BRAND_ROOM_MOTION_DIRECTIONS.some((d) => d.id === v);
}

export function isValidMotionAspectRatio(v: unknown): v is BrandRoomMotionAspectRatio {
  return v === "1:1" || v === "4:5" || v === "9:16" || v === "16:9";
}

export function normalizeIsoDate(raw?: string): string {
  if (raw && /^\d{4}-\d{2}-\d{2}$/.test(raw.trim())) {
    return raw.trim();
  }
  return new Date().toISOString().slice(0, 10);
}

export function getMondayOfWeek(referenceDateIso?: string): string {
  const baseStr = normalizeIsoDate(referenceDateIso);
  const dt = new Date(`${baseStr}T12:00:00Z`);
  const day = dt.getUTCDay(); // 0=Sun, 1=Mon
  const diffToMon = day === 0 ? -6 : 1 - day;
  dt.setUTCDate(dt.getUTCDate() + diffToMon);
  return dt.toISOString().slice(0, 10);
}

function addDaysIso(dateIso: string, offsetDays: number): string {
  const dt = new Date(`${dateIso}T12:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + offsetDays);
  return dt.toISOString().slice(0, 10);
}

interface DayBlueprint {
  dayOfWeek: BrandRoomDailyRecommendation["dayOfWeek"];
  pillarLabel: string;
  category: BrandRoomCategoryId;
  defaultPlatform: BrandRoomPlatformChannel;
  defaultFormat: BrandRoomFormatId;
  motionPresetId: BrandRoomMotionPresetId;
  motionDirectionId: BrandRoomMotionDirectionId;
  recommendedTiming: string;
}

const WEEK_CADENCE: DayBlueprint[] = [
  {
    dayOfWeek: "Monday",
    pillarLabel: "Point of View & Authority",
    category: "platform_awareness",
    defaultPlatform: "LinkedIn",
    defaultFormat: "linkedin_post",
    motionPresetId: "editorial_sweep",
    motionDirectionId: "brand_typo_lockup",
    recommendedTiming: "08:30 WAT · Week-Opening Authority Window",
  },
  {
    dayOfWeek: "Tuesday",
    pillarLabel: "Visual Craft & Education",
    category: "creative_education",
    defaultPlatform: "Instagram",
    defaultFormat: "ig_carousel",
    motionPresetId: "split_reveal",
    motionDirectionId: "motion_poster",
    recommendedTiming: "12:00 WAT · Midday Save & Share Peak",
  },
  {
    dayOfWeek: "Wednesday",
    pillarLabel: "Product Proof & Motion",
    category: "feature_launch",
    defaultPlatform: "Instagram",
    defaultFormat: "ig_feed",
    motionPresetId: "kinetic_typography",
    motionDirectionId: "kinetic_typo_ad",
    recommendedTiming: "18:00 WAT · Midweek Conversion Push",
  },
  {
    dayOfWeek: "Thursday",
    pillarLabel: "Inside Studio Operations",
    category: "behind_the_scenes",
    defaultPlatform: "X",
    defaultFormat: "x_post",
    motionPresetId: "signal_pulse",
    motionDirectionId: "animated_announcement",
    recommendedTiming: "11:00 WAT · Fast Thread & Quote Window",
  },
  {
    dayOfWeek: "Friday",
    pillarLabel: "Culture, Sound & Momentum",
    category: "community_engagement",
    defaultPlatform: "TikTok",
    defaultFormat: "ig_reel_cover",
    motionPresetId: "brutalist_stutter",
    motionDirectionId: "social_loop",
    recommendedTiming: "17:00 WAT · Weekend Cultural Takeoff",
  },
  {
    dayOfWeek: "Saturday",
    pillarLabel: "Showcase & Portfolio Frame",
    category: "showcase_portfolio",
    defaultPlatform: "Instagram",
    defaultFormat: "ig_story",
    motionPresetId: "product_spotlight",
    motionDirectionId: "product_promo",
    recommendedTiming: "11:30 WAT · Casual High-Retention Browse",
  },
  {
    dayOfWeek: "Sunday",
    pillarLabel: "Editorial Manifesto & Reset",
    category: "creative_inspiration",
    defaultPlatform: "Newsletter",
    defaultFormat: "editorial_cover",
    motionPresetId: "editorial_sweep",
    motionDirectionId: "motion_poster",
    recommendedTiming: "19:00 WAT · Weekly Digest & Prep Window",
  },
];

const INDUSTRY_WEEK_LIBRARY: Record<
  BrandRoomIndustryType,
  Array<{
    title: string;
    hookHeadline: string;
    subheadline: string;
    creativeAngle: string;
    visualDirection: string;
    ctaLabel: string;
    captionStarter: string;
    illustrationHint?: BrandRoomIllustrationId;
  }>
> = {
  keedohub_platform: [
    {
      title: "Why Creative Chaos Breaks Great Launches",
      hookHeadline: "GREAT TALENT FAILS WITHOUT CREATIVE INFRASTRUCTURE.",
      subheadline: "Scattered folders and ad-hoc freelancers cost momentum before release day arrives.",
      creativeAngle: "Name the operational bottleneck and position structured creative systems as the unlock.",
      visualDirection: "Signal-black typographic anchor, crisp horizontal rule, high-contrast red accent tag.",
      ctaLabel: "See The System",
      captionStarter: "Creative output scales cleanly only when your files, approvals, and calendar share one spine.",
    },
    {
      title: "Inside Brand DNA Alignment",
      hookHeadline: "FIVE SLIDES TO AUDIT YOUR BRAND COHERENCE.",
      subheadline: "How modern Nigerian and global teams lock typography, tone, and asset rules cleanly.",
      creativeAngle: "Tactile step-by-step teardown designers and founders save for quarterly reviews.",
      visualDirection: "4:5 editorial grid split with geometric brand architecture diagram.",
      ctaLabel: "Open Brand DNA",
      captionStarter: "Consistency is not repetition — it is disciplined freedom inside clear creative boundaries.",
    },
    {
      title: "Kinetic Launch Teaser",
      hookHeadline: "SHIP RELEASES ON SCHEDULE. EVERY QUARTER.",
      subheadline: "Turn rough briefs into studio-vetted campaign kits without WhatsApp thread sprawl.",
      creativeAngle: "Animated 3-beat kinetic statement emphasizing calm execution velocity.",
      visualDirection: "6s kinetic typography loop (#080808 ground, #FF1E1E pulse line).",
      ctaLabel: "Launch Workspace",
      captionStarter: "From brief intake to approved multi-channel export in one isolated workspace.",
    },
    {
      title: "Studio QA Checkpoints Thread",
      hookHeadline: "OUR 4-GATE QUALITY CHECK BEFORE ANYTHING SHIPS.",
      subheadline: "Contrast, copy lockup, aspect ratio fidelity, and contact verification.",
      creativeAngle: "Radical craft transparency showing why studio-vetted deliverables command trust.",
      visualDirection: "Annotated technical wireframe plate on slate matte background.",
      ctaLabel: "Read Process",
      captionStarter: "Most creative rework happens after export. Here is how our pre-flight gates catch it first.",
    },
    {
      title: "Lagos Creative Cadence Reel",
      hookHeadline: "BUILT IN LAGOS. ENGINEERED FOR GLOBAL STAGES.",
      subheadline: "Celebrating artists and design leads setting visual culture across borders.",
      creativeAngle: "Cultural pride paired with sharp brutalist pacing.",
      visualDirection: "9:16 brutalist stutter motion frame with custom Afrobeats-meets-Swiss type lockup.",
      ctaLabel: "Join Studio",
      captionStarter: "Local energy, global architecture. Building creative infrastructure from Lagos outward.",
    },
    {
      title: "Verified Output Spotlight",
      hookHeadline: "ONE BRIEF. SIX CHANNEL-NATIVE DELIVERABLES.",
      subheadline: "Carousel, Story, LinkedIn essay card, X banner, and Motion poster from a single core idea.",
      creativeAngle: "Show format leverage visually rather than lecturing.",
      visualDirection: "Asymmetric multi-frame ratio composition showing 1:1, 4:5, and 16:9 side by side.",
      ctaLabel: "View Showcase",
      captionStarter: "Stop redesigning from scratch per platform. Design the system once and adapt with precision.",
    },
    {
      title: "Sunday Studio Dispatch",
      hookHeadline: "PLAN NEXT WEEK BEFORE MONDAY MORNING NOISE.",
      subheadline: "Three creative priorities to lock every Sunday night before production opens.",
      creativeAngle: "Reflective executive memo positioning calm readiness.",
      visualDirection: "Editorial paper cream plate with subtle vermilion hairline and serif headline.",
      ctaLabel: "Read Issue",
      captionStarter: "Sunday clarity creates Monday speed. Lock three deliverables before the week begins.",
    },
  ],
  creative_agency: [
    {
      title: "Monday Strategy Thesis",
      hookHeadline: "REBRANDS FAIL WHEN STRATEGY STOPS AT A PDF.",
      subheadline: "Real identity systems survive contact with live marketing calendars and motion ads.",
      creativeAngle: "Challenge static PDF agency handoffs with living operating systems.",
      visualDirection: "Swiss monochrome grid with single signal-red focal mark.",
      ctaLabel: "Book Audit",
      captionStarter: "A brand book nobody opens after launch is an expensive souvenir. Build systems teams actually use.",
    },
    {
      title: "Typography Pairing Breakdown",
      hookHeadline: "HOW WE PAIR EDITORIAL SERIF WITH TECHNICAL MONO.",
      subheadline: "Establishing immediate hierarchy across posters, decks, and digital touchpoints.",
      creativeAngle: "Practical craft teardown tailored to founders and junior designers.",
      visualDirection: "Specimen sheet carousel contrasting specimen weights at scale.",
      ctaLabel: "Save Reference",
      captionStarter: "Contrast creates authority. Two restrained font roles outperform five decorative ones every time.",
    },
    {
      title: "Motion Identity Ad",
      hookHeadline: "STATIC LOGOS DON'T HOLD ATTENTION IN FEEDS.",
      subheadline: "See how three kinetic rules turn flat typography into unmistakable scroll-stopping frames.",
      creativeAngle: "Show before/after static vs kinetic typography pacing.",
      visualDirection: "Split motion canvas demonstrating stagger timing in real time.",
      ctaLabel: "Commission Motion",
      captionStarter: "Motion is the fastest signature a modern brand owns. Define how your typography moves.",
    },
    {
      title: "Client Critique Rules",
      hookHeadline: "HOW TO GIVE FEEDBACK THAT MAKES WORK STRONGER.",
      subheadline: "Focus on objective, audience tension, and legibility instead of personal taste edits.",
      creativeAngle: "Position the agency as an aligned strategic partner, not an order-taker.",
      visualDirection: "High-legibility checklist graphic on matte charcoal.",
      ctaLabel: "Work With Us",
      captionStarter: "Better briefs and sharper critique double creative quality without adding a single revision round.",
    },
    {
      title: "Studio Culture Loop",
      hookHeadline: "WORK IN PROGRESS: PACKAGING SYSTEM EXPLORATION.",
      subheadline: "Early material studies, type lockups, and rejected directions from this week's sprint.",
      creativeAngle: "Authentic process intimacy builds magnetism for talent and retainers.",
      visualDirection: "9:16 rhythmic frame cut across 5 grid studies.",
      ctaLabel: "Follow Process",
      captionStarter: "Behind every clean final deliverable are twenty disciplined studies nobody sees.",
    },
    {
      title: "Retainer Transformation Spotlight",
      hookHeadline: "FROM FRAGMENTED ASSETS TO ONE COHESIVE ENGINE.",
      subheadline: "Quarterly creative production built for consistency across launch cycles.",
      creativeAngle: "Outcome-centered visual story with clean deliverable inventory.",
      visualDirection: "Editorial case card with muted tonal palette and crisp captions.",
      ctaLabel: "View Case",
      captionStarter: "When every campaign shares an architectural backbone, awareness compounds week over week.",
    },
    {
      title: "Director's Sunday Note",
      hookHeadline: "RESTRAINT IS THE HARDEST SKILL IN DESIGN.",
      subheadline: "Why subtracting one element usually fixes an entire layout.",
      creativeAngle: "Short philosophical essay closing the creative week.",
      visualDirection: "Minimalist bone-white editorial cover with centered rule.",
      ctaLabel: "Subscribe",
      captionStarter: "When in doubt, remove one container, clarify the headline, and let negative space breathe.",
    },
  ],
  music_entertainment: [
    {
      title: "Rollout Week Kickoff",
      hookHeadline: "STOP DROPPING SINGLES WITHOUT A VISUAL WORLD.",
      subheadline: "Your sound deserves campaign architecture that holds listeners past release Friday.",
      creativeAngle: "Address independent artists directly on building visual equity alongside audio.",
      visualDirection: "Signal-black cover study framed with release clock metadata.",
      ctaLabel: "Plan Your Drop",
      captionStarter: "A track uploaded without visual direction gets treated like noise. Build the world before release week.",
    },
    {
      title: "Single Artwork Anatomy",
      hookHeadline: "WHY GREAT COVER ART READS AT THUMBNAIL SIZE.",
      subheadline: "Designing silhouette, contrast, and typography for mobile DSP feeds.",
      creativeAngle: "Educate artists on practical DSP square legibility rules.",
      visualDirection: "1:1 cover grid scaled down to streaming-tile preview.",
      ctaLabel: "Commission Cover",
      captionStarter: "If your cover disappears at 60px inside a playlist queue, it's too noisy. Bold form wins.",
    },
    {
      title: "Kinetic Lyric / Hook Ad",
      hookHeadline: "12 SECONDS THAT TURN SCROLLED CLIPS INTO SAVES.",
      subheadline: "Typography pacing tuned cleanly to hook transients and beat drops.",
      creativeAngle: "Motion-first teaser format tailored for upcoming singles.",
      visualDirection: "Kinetic typography promo synced to 3-word lyrical punchline.",
      ctaLabel: "Pre-Save Now",
      captionStarter: "Visual cadence should lock to your percussion. Keep the hook clear in the first 1.5 seconds.",
    },
    {
      title: "Tracklist & EPK Check",
      hookHeadline: "WHAT BLOGS & PROMOTERS CHECK IN YOUR EPK.",
      subheadline: "High-res press stills, clean bio copy, DSP links, and verified booking contact.",
      creativeAngle: "Actionable checklist artists immediately bookmark.",
      visualDirection: "X-native crisp technical card in monochrome + red.",
      ctaLabel: "Update EPK",
      captionStarter: "Don't lose festival slots over broken Drive links. Keep your press kit verified in one link.",
    },
    {
      title: "Friday Release Drop Loop",
      hookHeadline: "OUT NOW ON ALL STREAMING PLATFORMS.",
      subheadline: "Visual loop engineered for Release Friday stories, WhatsApp status, and Reels.",
      creativeAngle: "High-energy brutalist drop announcement.",
      visualDirection: "9:16 brutalist stutter motion poster with bold crimson track title.",
      ctaLabel: "Stream Now",
      captionStarter: "New sound in motion. Visuals, liner notes, and full credits live across every channel.",
    },
    {
      title: "Visualiser / Lyric Stage Frame",
      hookHeadline: "INSIDE THE STUDIO SESSION THAT BUILT THE RECORD.",
      subheadline: "Acoustic notes, arrangement choices, and creative collaborators behind the mix.",
      creativeAngle: "Human story connecting fans deeper to the release.",
      visualDirection: "Warm dark-studio illustration framed in 4:5 poster.",
      ctaLabel: "Watch Story",
      captionStarter: "Every mix carries a room's fingerprint. Here is how the arrangement took shape.",
    },
    {
      title: "Sunday Listening Memo",
      hookHeadline: "SONGS THAT BUILT OUR CREATIVE DIRECTION THIS WEEK.",
      subheadline: "Curated sonic references & moodboard dispatches for fellow creators.",
      creativeAngle: "Community taste-making that keeps followers coming back every Sunday.",
      visualDirection: "Editorial vinyl sleeve composition.",
      ctaLabel: "Read Dispatch",
      captionStarter: "Taste precedes craft. Five records shaping our visual and sonic direction this month.",
    },
  ],
  fashion_apparel: [
    {
      title: "Collection Thesis",
      hookHeadline: "TAILORING BUILT FOR ARCHITECTURAL MOVEMENT.",
      subheadline: "Introducing fabric provenance, silhouette discipline, and quiet hardware detail.",
      creativeAngle: "Establish design ethos before revealing price or drop date.",
      visualDirection: "Wide editorial typography lockup over muted obsidian.",
      ctaLabel: "Read Lookbook",
      captionStarter: "Every seam carries intent. Introducing our study in structured drape and heavyweight cotton.",
    },
    {
      title: "Fabric & Stitch Detail",
      hookHeadline: "THREE DETAILS THAT DEFINE LONG-WEARING GARMENTS.",
      subheadline: "GSM weight, French seam finishing, and hardware tested for daily wear.",
      creativeAngle: "Craft education justifying premium positioning without discounting.",
      visualDirection: "4:5 multi-panel editorial closeup frame.",
      ctaLabel: "Explore Craft",
      captionStarter: "Quality shows up after wash thirty, not on hanger one. Look closely at construction.",
    },
    {
      title: "Drop 02 Motion Reveal",
      hookHeadline: "CAPSULE 02 ARRIVES THIS FRIDAY.",
      subheadline: "Limited numbered run across three structured outerwear silhouettes.",
      creativeAngle: "Kinetic typographic countdown generating waitlist urgency.",
      visualDirection: "Kinetic motion ad in Signal Black and Bone White.",
      ctaLabel: "Join Waitlist",
      captionStarter: "Controlled volumes, zero restocks. Early access link opens to newsletter subscribers first.",
    },
    {
      title: "Styling Matrix Thread",
      hookHeadline: "ONE COAT. FOUR SILHOUETTE COMBINATIONS.",
      subheadline: "Morning studio look to evening gallery uniform without changing outerwear.",
      creativeAngle: "Versatility demonstration reducing purchase hesitation.",
      visualDirection: "Crisp horizontal grid layout.",
      ctaLabel: "Shop Edit",
      captionStarter: "Wardrobe longevity starts when every piece bridges formal structure and casual ease.",
    },
    {
      title: "Runway / Fitting Motion Loop",
      hookHeadline: "MOVEMENT TEST IN NATURAL DAYLIGHT.",
      subheadline: "Unfiltered fitting room rhythm showcasing fabric flow and collar roll.",
      creativeAngle: "Authentic short-form motion proof over overly slick commercials.",
      visualDirection: "9:16 editorial loop.",
      ctaLabel: "Preview Drop",
      captionStarter: "Tailoring has to move as cleanly on the street as it photographs under studio strobes.",
    },
    {
      title: "Client Uniform Archive",
      hookHeadline: "WORN IN LAGOS, LONDON, AND NEW YORK.",
      subheadline: "How architects, musicians, and founders style our signature uniform.",
      creativeAngle: "Cultural community validation.",
      visualDirection: "Editorial grid collage.",
      ctaLabel: "See Archive",
      captionStarter: "Designed for people building enduring work across time zones.",
    },
    {
      title: "Sunday Atelier Dispatch",
      hookHeadline: "NOTES FROM THE PATTERN TABLE.",
      subheadline: "Reflections on slow production, natural fibers, and deliberate pacing.",
      creativeAngle: "Long-form brand depth strengthening loyal collectors.",
      visualDirection: "Cream paper cover layout.",
      ctaLabel: "Read Notes",
      captionStarter: "Fast cycles make forgettable garments. Taking time at the pattern table changes everything.",
    },
  ],
  tech_saas: [
    {
      title: "Category Narrative Post",
      hookHeadline: "YOUR WORKFLOW SHOULDN'T REQUIRE SIX TABS TO TRACK ONE TASK.",
      subheadline: "How consolidated product architecture saves teams hours of weekly alignment tax.",
      creativeAngle: "Sharp operator insight speaking directly to team bottlenecks.",
      visualDirection: "Editorial dark canvas with geometric system pipeline visual.",
      ctaLabel: "Explore OS",
      captionStarter: "Tool sprawl disguises itself as productivity until nobody knows where the latest truth lives.",
    },
    {
      title: "Workflow Architecture Carousel",
      hookHeadline: "HOW HIGH-VELOCITY TEAMS AUTOMATE APPROVAL GATES.",
      subheadline: "Four structured steps replacing ambiguous Slack pings with clear audit trails.",
      creativeAngle: "Playbook education driving saves from ops and product leads.",
      visualDirection: "Clean diagram explainer slides.",
      ctaLabel: "Read Guide",
      captionStarter: "Speed comes from clear handoffs, not faster chat messages.",
    },
    {
      title: "Feature Launch Kinetic Spot",
      hookHeadline: "MEET REAL-TIME GOVERNANCE IN ONE COMMAND BAR.",
      subheadline: "Filter, approve, and export client-ready documentation without breaking flow.",
      creativeAngle: "Product spotlight motion highlighting crisp speed and precision.",
      visualDirection: "Product spotlight motion composition in 16:9 / 1:1.",
      ctaLabel: "Try Feature",
      captionStarter: "Built for teams who want speed without sacrificing governance.",
    },
    {
      title: "Engineering / Reliability Post",
      hookHeadline: "WHY WE OBSESS OVER SUB-SECOND FEEDBACK LOOPS.",
      subheadline: "Design clarity is broken when loading states break creative momentum.",
      creativeAngle: "Behind-the-scenes craft building trust with technical evaluators.",
      visualDirection: "Technical mono card layout.",
      ctaLabel: "Changelog",
      captionStarter: "Performance is a design feature. Every millisecond saved preserves focus.",
    },
    {
      title: "30-Second Use Case Loop",
      hookHeadline: "ONE BRIEF TO SHIPPED CAMPAIGN IN MINUTES.",
      subheadline: "Concise vertical visual walkthrough built for mobile operators.",
      creativeAngle: "Rapid loop demonstrating clear value proposition quickly.",
      visualDirection: "9:16 signal pulse motion frame.",
      ctaLabel: "Book Demo",
      captionStarter: "See the entire workflow cycle condensed into one focused visual loop.",
    },
    {
      title: "Customer Migration Note",
      hookHeadline: "CONSOLIDATING SCATTERED DOCS INTO ONE HUB.",
      subheadline: "How modern creative teams cut onboarding ambiguity on day one.",
      creativeAngle: "Real workflow improvement narrative.",
      visualDirection: "Split showcase graphic.",
      ctaLabel: "Read Story",
      captionStarter: "New hires perform faster when standards, templates, and history live in one place.",
    },
    {
      title: "Founder Weekly Memo",
      hookHeadline: "WHAT WE LEARNED SHIPPING VERSION 3.0.",
      subheadline: "Honest trade-offs, customer listening, and next-week product priorities.",
      creativeAngle: "High-trust founder voice driving newsletter engagement.",
      visualDirection: "Editorial paper memo cover.",
      ctaLabel: "Read Memo",
      captionStarter: "Shipping thoughtfully means listening twice as hard as announcing.",
    },
  ],
  hospitality_lifestyle: [
    {
      title: "Sense of Place Story",
      hookHeadline: "MORNINGS DESIGNED AROUND UNHURRIED CONVERSATION.",
      subheadline: "Warm timber, natural light, and roasted single-origin pours waiting inside.",
      creativeAngle: "Set emotional mood to open the week thoughtfully.",
      visualDirection: "Warm obsidian and sand editorial plate.",
      ctaLabel: "Reserve Table",
      captionStarter: "Spaces shape how we think. Step away from fluorescent rush into a calmer morning ritual.",
    },
    {
      title: "Ingredient & Craft Spotlight",
      hookHeadline: "INSIDE OUR SEASONAL MENU SOURCING.",
      subheadline: "Partnering directly with regional growers for peak flavor and freshness.",
      creativeAngle: "Origin transparency elevating perceived value.",
      visualDirection: "Carousel tasting breakdown.",
      ctaLabel: "See Menu",
      captionStarter: "Great hospitality starts at the farm hours before the kitchen lights turn on.",
    },
    {
      title: "Weekend Experience Teaser",
      hookHeadline: "FRIDAY EVENING VINYL & TASTING SESSIONS.",
      subheadline: "Curated listening, intimate lighting, and limited seasonal plates.",
      creativeAngle: "Motion invitation converting followers into weekend bookings.",
      visualDirection: "Kinetic typography promo overlay.",
      ctaLabel: "Book Seat",
      captionStarter: "Two seatings every Friday. Vinyl selections curated by guest selectors.",
    },
    {
      title: "Host Philosophy Note",
      hookHeadline: "HOSPITALITY IS ANTICIPATING THE UNSAID.",
      subheadline: "Why acoustic warmth and unhurried pacing define unforgettable evenings.",
      creativeAngle: "Short high-taste point of view on X/LinkedIn.",
      visualDirection: "Minimal quote monolith.",
      ctaLabel: "Learn More",
      captionStarter: "Atmosphere isn't accidental—it's a hundred small decisions guests feel before they notice.",
    },
    {
      title: "Friday Night Loop",
      hookHeadline: "GOLDEN HOUR STARTS AT FIVE.",
      subheadline: "Vertical motion invite capturing ambience and signature pours.",
      creativeAngle: "High-emotion evening impulse booking.",
      visualDirection: "9:16 social loop.",
      ctaLabel: "RSVP Tonight",
      captionStarter: "See you after work. Signature pours begin at 17:00.",
    },
    {
      title: "Private Dining & Events",
      hookHeadline: "HOST INTIMATE LAUNCH DINNERS WITH US.",
      subheadline: "Tailored menus and private rooms for creative gatherings.",
      creativeAngle: "High-ticket group inquiry capture.",
      visualDirection: "4:5 showcase frame.",
      ctaLabel: "Inquire Events",
      captionStarter: "Planning a brand dinner or album celebration? Our private room hosts up to 28 guests.",
    },
    {
      title: "Sunday Slow Ritual",
      hookHeadline: "SAVE SPACE FOR A SLOWER SUNDAY.",
      subheadline: "Acoustic sets, long brunch tables, and neighborhood warmth.",
      creativeAngle: "Community anchor finishing the weekend cleanly.",
      visualDirection: "Editorial paper cover.",
      ctaLabel: "Join Us",
      captionStarter: "Wrap up the week gently with neighbors, warm pastries, and unhurried conversation.",
    },
  ],
  beauty_wellness: [
    {
      title: "Formulation Standard",
      hookHeadline: "SKINCARE DISCIPLINE WITHOUT TEN-STEP CONFUSION.",
      subheadline: "Focused active ingredients engineered for barrier strength and calm consistency.",
      creativeAngle: "Cut through noisy trends with clinical clarity.",
      visualDirection: "Clean bone-and-obsidian editorial layout.",
      ctaLabel: "Discover Ritual",
      captionStarter: "Healthy skin rewards consistency over complexity. Focus on barrier care that lasts.",
    },
    {
      title: "Active Ingredient Guide",
      hookHeadline: "HOW HUMID CLIMATES CHANGE HYDRATION NEEDS.",
      subheadline: "Lightweight humectants vs heavy occlusives explained simply.",
      creativeAngle: "High-save educational authority tailored to real environment.",
      visualDirection: "Carousel diagram cards.",
      ctaLabel: "Read Guide",
      captionStarter: "Your routine should fit your climate, not just copy an overseas winter trend.",
    },
    {
      title: "Ritual Launch Motion",
      hookHeadline: "MORNING RESET IN THREE INTENTIONAL MINUTES.",
      subheadline: "Cleanse, fortify, protect — elevated daily motion showcase.",
      creativeAngle: "Motion product promo driving refill/starter kit interest.",
      visualDirection: "Editorial sweep motion composition.",
      ctaLabel: "Shop Routine",
      captionStarter: "Three grounded steps designed to travel anywhere and perform every morning.",
    },
    {
      title: "Testing & Integrity Thread",
      hookHeadline: "WHY WE PUBLISH FULL INGREDIENT PERCENTAGES.",
      subheadline: "Zero filler claims, stability-tested formulations, honest packaging.",
      creativeAngle: "Radical transparency building lasting loyalty.",
      visualDirection: "Mono typographic plate.",
      ctaLabel: "View Standards",
      captionStarter: "You deserve to know exactly why every active appears on the label.",
    },
    {
      title: "Texture Study Loop",
      hookHeadline: "WEIGHTLESS FINISH. ZERO WHITE CAST.",
      subheadline: "Short tactile visual motion highlight.",
      creativeAngle: "Sensory demonstration answering top customer objection.",
      visualDirection: "9:16 signal loop.",
      ctaLabel: "Try Formula",
      captionStarter: "Absorbs in seconds under Lagos sun or studio lights without greasy residue.",
    },
    {
      title: "Routine Pairings Frame",
      hookHeadline: "EVENING RECOVERY PAIRING.",
      subheadline: "Matching gentle exfoliation with barrier ceramides.",
      creativeAngle: "Basket-building education.",
      visualDirection: "Split reveal card.",
      ctaLabel: "Build Kit",
      captionStarter: "Pair treatment nights with deep restoration for balanced texture all week.",
    },
    {
      title: "Sunday Slow Care Letter",
      hookHeadline: "QUIET MINUTES BEFORE THE WEEK RESTARTS.",
      subheadline: "Mindful pacing, rest hygiene, and weekly reset rituals.",
      creativeAngle: "Brand warmth beyond transactions.",
      visualDirection: "Minimalist newsletter header.",
      ctaLabel: "Read Letter",
      captionStarter: "Wellness begins with slowing down the pace of your own attention.",
    },
  ],
  b2b_consulting: [
    {
      title: "Executive Market Thesis",
      hookHeadline: "MOST GROWTH STALLS ARE POSITIONING PROBLEMS DISGUISED AS SALES PROBLEMS.",
      subheadline: "Sharpening differentiation cuts customer acquisition cycles in half.",
      creativeAngle: "C-suite provocation driving thoughtful LinkedIn commentary.",
      visualDirection: "Monochrome monolith quote plate with crisp border.",
      ctaLabel: "Read Brief",
      captionStarter: "Before scaling ad spend, ask whether buyers can state in one sentence why you win.",
    },
    {
      title: "Diagnostic Playbook",
      hookHeadline: "THE 5-POINT COMMERCIAL READINESS DIAGNOSTIC.",
      subheadline: "Pricing coherence, proposal clarity, onboarding velocity, and proof assets.",
      creativeAngle: "Practical framework leaders share internally.",
      visualDirection: "Slide deck style 4:5 carousel.",
      ctaLabel: "Download Checklist",
      captionStarter: "High-performing advisory firms run quarterly diagnostics before hiring additional reps.",
    },
    {
      title: "Advisory Engagement Spotlight",
      hookHeadline: "90-DAY COMMERCIAL ARCHITECTURE SPRINT.",
      subheadline: "Clear scope, executive workshops, and board-ready deliverables.",
      creativeAngle: "Productized service clarity driving qualified discovery calls.",
      visualDirection: "Product spotlight motion card.",
      ctaLabel: "Book Call",
      captionStarter: "Structured advisory with measurable milestones rather than open-ended retainers.",
    },
    {
      title: "Boardroom Mistake Note",
      hookHeadline: "WHY UNVERIFIED CASE STUDIES HURT CREDIBILITY.",
      subheadline: "Buyers trust specific operational evidence over inflated percentage claims.",
      creativeAngle: "Grounded credibility stance standing out from noisy consultants.",
      visualDirection: "X / LinkedIn crisp editorial card.",
      ctaLabel: "Learn Approach",
      captionStarter: "Real buyers spot vague vanity metrics immediately. Show how decisions were actually made.",
    },
    {
      title: "60-Second Executive Briefing",
      hookHeadline: "ONE SHIFT RESHAPING B2B BUYING CYCLES.",
      subheadline: "Fast kinetic executive takeaway built for mobile feed pauses.",
      creativeAngle: "Digestible authority clip.",
      visualDirection: "Kinetic typography 1:1 / 9:16 frame.",
      ctaLabel: "Watch Takeaway",
      captionStarter: "Buyers complete 70% of evaluation before contacting sales. Make public proof unmistakable.",
    },
    {
      title: "Engagement Artifact View",
      hookHeadline: "INSIDE OUR EXECUTIVE STRATEGY DELIVERABLES.",
      subheadline: "How clear board memos accelerate leadership alignment.",
      creativeAngle: "Make intangible consulting work feel tangible and structured.",
      visualDirection: "Clean document visual frame.",
      ctaLabel: "Request Sample",
      captionStarter: "Clarity on the page accelerates alignment inside the room.",
    },
    {
      title: "Sunday Leadership Memo",
      hookHeadline: "THREE QUESTIONS FOR Q3 PLANNING.",
      subheadline: "Preparing executive teams for Monday strategy reviews.",
      creativeAngle: "Weekly decision-maker newsletter anchor.",
      visualDirection: "Editorial paper header.",
      ctaLabel: "Subscribe",
      captionStarter: "Ask better diagnostic questions before setting next month's targets.",
    },
  ],
};

export function generateWeeklyContentPlanRecommendations(options?: {
  industry?: string;
  weekStartDate?: string;
  platformFocus?: string;
}): {
  weekStartDate: string;
  industry: BrandRoomIndustryType;
  recommendations: BrandRoomDailyRecommendation[];
} {
  const industry: BrandRoomIndustryType = isValidIndustryType(options?.industry)
    ? options!.industry
    : "keedohub_platform";
  const weekStartDate = getMondayOfWeek(options?.weekStartDate);
  const platformOverride =
    options?.platformFocus && options.platformFocus !== "all" && isValidPlatformChannel(options.platformFocus)
      ? options.platformFocus
      : null;

  const library = INDUSTRY_WEEK_LIBRARY[industry] || INDUSTRY_WEEK_LIBRARY.keedohub_platform;

  const formatForPlatform = (platform: BrandRoomPlatformChannel, fallback: BrandRoomFormatId): BrandRoomFormatId => {
    switch (platform) {
      case "LinkedIn":
        return "linkedin_post";
      case "X":
        return "x_post";
      case "TikTok":
        return "tiktok_cover";
      case "YouTube":
        return "youtube_thumb";
      case "Newsletter":
      case "Blog":
        return "editorial_cover";
      case "Instagram":
      default:
        return fallback;
    }
  };

  const recommendations: BrandRoomDailyRecommendation[] = WEEK_CADENCE.map((day, idx) => {
    const entry = library[idx % library.length];
    const dateIso = addDaysIso(weekStartDate, idx);
    const platform = platformOverride || day.defaultPlatform;
    const formatId = formatForPlatform(platform, day.defaultFormat);
    return {
      id: `rec_${industry}_${weekStartDate}_${idx}`,
      dayOfWeek: day.dayOfWeek,
      dayIndex: idx,
      dateIso,
      industry,
      platform,
      formatId,
      category: day.category,
      pillarLabel: day.pillarLabel,
      title: entry.title,
      hookHeadline: entry.hookHeadline,
      subheadline: entry.subheadline,
      creativeAngle: entry.creativeAngle,
      visualDirection: entry.visualDirection,
      motionPresetId: day.motionPresetId,
      motionDirectionId: day.motionDirectionId,
      recommendedTiming: day.recommendedTiming,
      ctaLabel: entry.ctaLabel,
      captionStarter: entry.captionStarter,
    };
  });

  return {
    weekStartDate,
    industry,
    recommendations,
  };
}
