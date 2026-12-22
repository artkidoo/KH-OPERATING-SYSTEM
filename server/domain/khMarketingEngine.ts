import type {
  MarketingCampaignRecord,
  MarketingCompositionArchetype,
  MarketingCompositionSignature,
  MarketingContentItemRecord,
  MarketingContentObjective,
  MarketingContentPillar,
  MarketingDesignFamilyId,
  MarketingEditorialFranchise,
  MarketingIdeaBankItem,
  MarketingKitRecord,
  MarketingPlatformAdaptation,
  MarketingPlatformFormat,
  MarketingSimilarityWarning,
} from "../../src/types";

export const MARKETING_FRANCHISES: Array<{
  id: MarketingEditorialFranchise;
  dayName: string;
  label: string;
  shortLabel: string;
  purpose: string;
  defaultTime: string;
  subjects: string[];
}> = [
  {
    id: "monday_wisdom",
    dayName: "Monday",
    label: "Monday Wisdom",
    shortLabel: "Monday",
    purpose: "Thought leadership and grounded creative perspectives for independent careers.",
    defaultTime: "09:00 WAT",
    subjects: ["Creativity", "Consistency", "Ownership", "Discipline", "Independent careers"],
  },
  {
    id: "tuesday_artist_calling",
    dayName: "Tuesday",
    label: "Artist Calling",
    shortLabel: "Tuesday",
    purpose: "Community prompts, open creative questions, and real KeedoHub opportunities.",
    defaultTime: "12:00 WAT",
    subjects: ["Artist prompts", "Creative challenges", "Community submissions", "Open discussions"],
  },
  {
    id: "wednesday_inside_keedohub",
    dayName: "Wednesday",
    label: "Inside KeedoHub",
    shortLabel: "Wednesday",
    purpose: "Honest product education built from real KeedoHub workflows and modules.",
    defaultTime: "11:00 WAT",
    subjects: ["Release planning", "Artist DNA", "Campaign kits", "Asset protection", "Press kits"],
  },
  {
    id: "thursday_creative_file",
    dayName: "Thursday",
    label: "The Creative File",
    shortLabel: "Thursday",
    purpose: "Visual culture, campaign thinking, process notes, and music marketing craft.",
    defaultTime: "14:00 WAT",
    subjects: ["Visual identity", "Creative process", "Release rollouts", "Storytelling"],
  },
  {
    id: "friday_spotlight",
    dayName: "Friday",
    label: "The Spotlight",
    shortLabel: "Friday",
    purpose: "Real product progress, founder notes, weekly recaps, and calm invitations.",
    defaultTime: "16:00 WAT",
    subjects: ["Founder updates", "Real build progress", "Weekly recaps", "Invitations"],
  },
  {
    id: "weekend_special",
    dayName: "Weekend",
    label: "Weekend Special",
    shortLabel: "Weekend",
    purpose: "Optional slot for verified announcements, live events, or special campaigns only.",
    defaultTime: "13:00 WAT",
    subjects: ["Verified announcements", "Events", "Special campaigns"],
  },
];

export const MARKETING_PILLARS: Array<{
  id: MarketingContentPillar;
  label: string;
  description: string;
}> = [
  { id: "artist_problems_solutions", label: "Artist Problems & Solutions", description: "Concrete bottlenecks independent artists face and practical fixes." },
  { id: "music_culture_industry", label: "Music Culture & Industry", description: "Observations on how music travels, sticks, and builds audiences." },
  { id: "inside_keedohub", label: "Inside KeedoHub", description: "Direct walkthroughs of the real KeedoHub platform." },
  { id: "artist_community", label: "Artist Community", description: "Questions, dialogue, and open calls for working artists." },
  { id: "founder_perspective", label: "Founder Perspective", description: "Honest notes on building infrastructure for artists." },
  { id: "product_education", label: "Product Education", description: "Step-by-step release, artwork, and campaign habits." },
  { id: "creative_inspiration", label: "Creative Inspiration", description: "Art direction, visual systems, and creative discipline." },
  { id: "proof_progress", label: "Proof & Progress", description: "Verified product milestones and real shipped updates." },
  { id: "conversion_invitations", label: "Conversion & Invitations", description: "Clear, zero-hype invitations to explore KeedoHub." },
];

export const MARKETING_DESIGN_FAMILIES: Array<{
  id: MarketingDesignFamilyId;
  code: string;
  name: string;
  shortName: string;
  description: string;
  visualTraits: string[];
  preferredArchetypes: MarketingCompositionArchetype[];
  defaultPalette: { bg: string; surface: string; ink: string; accent: string };
}> = [
  {
    id: "culture_editorial",
    code: "A",
    name: "Culture / Editorial",
    shortName: "Editorial",
    description: "Magazine-inspired covers, expressive serif/sans contrast, crisp rules, and intentional negative space.",
    visualTraits: ["Tall mastheads", "Editorial serif headlines", "Archival paper & obsidian contrast", "Hairline grids"],
    preferredArchetypes: ["magazine_cover", "manifesto_monograph", "vinyl_editorial_split"],
    defaultPalette: { bg: "#F4EFE6", surface: "#EAE2D3", ink: "#0B0B0B", accent: "#FF1E1E" },
  },
  {
    id: "underground_raw",
    code: "B",
    name: "Underground / Raw",
    shortName: "Underground",
    description: "Music flyer energy, distressed grain strips, torn-paper bands, stamp boxes, and stark photocopy contrast.",
    visualTraits: ["Heavy condensed type", "Grain texture overlays", "Ticket perforations", "Staple & tape marks"],
    preferredArchetypes: ["underground_flyer", "casting_call_ticket"],
    defaultPalette: { bg: "#101012", surface: "#1B1B1F", ink: "#F1EEE7", accent: "#FF1E1E" },
  },
  {
    id: "future_technology",
    code: "C",
    name: "Future / Technology",
    shortName: "Tech",
    description: "Precision crosshair coordinates, glass/chrome structural frames, real KeedoHub UI diagrams, and calibrated grids.",
    visualTraits: ["Coordinate grid lines", "Layered translucent frames", "Monospace specs", "Product diagrams"],
    preferredArchetypes: ["tech_blueprint", "product_interface_crop"],
    defaultPalette: { bg: "#08080A", surface: "#111216", ink: "#F5F7FA", accent: "#FF1E1E" },
  },
  {
    id: "cinematic_human",
    code: "D",
    name: "Cinematic / Human",
    shortName: "Cinematic",
    description: "Letterboxed documentary framing, warm atmospheric shadow depth, film markers, and restrained emotional copy.",
    visualTraits: ["Film matte bars", "Documentary caption strips", "Atmospheric planes", "Quiet serif hierarchy"],
    preferredArchetypes: ["cinematic_frame", "vinyl_editorial_split"],
    defaultPalette: { bg: "#0C0B0A", surface: "#1A1715", ink: "#F3EDE2", accent: "#E63B2E" },
  },
  {
    id: "experimental_play",
    code: "E",
    name: "Experimental / Play",
    shortName: "Experimental",
    description: "Asymmetric diagonal splits, bold color-block disruptions, unexpected scale jumps, and stacked billboard bands.",
    visualTraits: ["Diagonal color cuts", "Oversized index numerals", "Alternating band stacks", "Vertical edge rails"],
    preferredArchetypes: ["experimental_diagonal", "split_billboard_stack"],
    defaultPalette: { bg: "#FF1E1E", surface: "#080808", ink: "#F4EFE6", accent: "#080808" },
  },
];

export const MARKETING_ARCHETYPES: Array<{
  id: MarketingCompositionArchetype;
  label: string;
  familyId: MarketingDesignFamilyId;
  summary: string;
}> = [
  { id: "magazine_cover", label: "Magazine Cover", familyId: "culture_editorial", summary: "Full-bleed cover masthead with issue rule, focal centerpiece, and bottom deck." },
  { id: "manifesto_monograph", label: "Manifesto Monograph", familyId: "culture_editorial", summary: "Warm archival paper grid with oversized chapter numeral and Swiss-aligned essay headline." },
  { id: "underground_flyer", label: "Underground Flyer", familyId: "underground_raw", summary: "Photocopy flyer frame with torn-paper headline strip, grain bands, and raw callout box." },
  { id: "casting_call_ticket", label: "Casting Call Ticket", familyId: "underground_raw", summary: "Perforated music ticket layout with side notches, bold stub date, and open prompt rows." },
  { id: "tech_blueprint", label: "Tech Blueprint", familyId: "future_technology", summary: "Obsidian coordinate grid with layered chrome frame panels and crisp engineering callouts." },
  { id: "product_interface_crop", label: "Product Workflow Diagram", familyId: "future_technology", summary: "Structured representation of real KeedoHub modules with precision annotation lines." },
  { id: "cinematic_frame", label: "Cinematic Frame", familyId: "cinematic_human", summary: "Letterboxed film matte composition with atmospheric shadow bands and documentary lower-third." },
  { id: "vinyl_editorial_split", label: "Vinyl Editorial Split", familyId: "culture_editorial", summary: "Asymmetric vertical split pairing concentric vinyl geometry with bold statement type." },
  { id: "experimental_diagonal", label: "Experimental Diagonal", familyId: "experimental_play", summary: "Sharp diagonal color-block cut with vertical edge rail and high-contrast type inversion." },
  { id: "split_billboard_stack", label: "Billboard Stack", familyId: "experimental_play", summary: "Three high-impact horizontal bands alternating obsidian, signal red, and warm paper." },
];

export const DEFAULT_MARKETING_FORMAT: MarketingPlatformFormat = "fb_feed_1x1";

export const PLATFORM_FORMAT_SPECS: Record<
  MarketingPlatformFormat,
  {
    label: string;
    shortLabel: string;
    width: number;
    height: number;
    aspectRatio: "4:5" | "1:1" | "9:16" | "16:9";
    placement: string;
    compositionNote: string;
    safeZoneNote?: string;
    defaultTime: string;
    locked?: boolean;
  }
> = {
  fb_feed_1x1: {
    label: "Facebook Feed · 1:1 (1080×1080)",
    shortLabel: "FB 1:1",
    width: 1080,
    height: 1080,
    aspectRatio: "1:1",
    placement: "Facebook Feed (Default)",
    compositionNote: "Primary active KeedoHub export format — balanced square Hero Vector frame built for sharp feed legibility across Facebook, X, Instagram, and WhatsApp.",
    defaultTime: "10:30 WAT",
    locked: false,
  },
  ig_feed_4x5: {
    label: "Instagram Feed · 4:5 (1080×1350)",
    shortLabel: "IG 4:5",
    width: 1080,
    height: 1350,
    aspectRatio: "4:5",
    placement: "Instagram Feed",
    compositionNote: "Tall portrait frame maximizing feed scroll real estate. Locked while FB 1:1 is active.",
    defaultTime: "09:00 WAT",
    locked: true,
  },
  ig_story_9x16: {
    label: "Instagram Story / Reel Cover · 9:16 (1080×1920)",
    shortLabel: "Story 9:16",
    width: 1080,
    height: 1920,
    aspectRatio: "9:16",
    placement: "Instagram Stories & Reels",
    compositionNote: "Vertical full-screen staging. Locked while FB 1:1 is active.",
    safeZoneNote: "Safe zone avoids top 210px & bottom 240px platform chrome.",
    defaultTime: "18:00 WAT",
    locked: true,
  },
  whatsapp_status_9x16: {
    label: "WhatsApp Status · 9:16 (1080×1920)",
    shortLabel: "WA Status",
    width: 1080,
    height: 1920,
    aspectRatio: "9:16",
    placement: "WhatsApp Status",
    compositionNote: "Mobile-first vertical poster. Locked while FB 1:1 is active.",
    safeZoneNote: "Avoids top 220px status bar and bottom 260px reply caption area.",
    defaultTime: "19:30 WAT",
    locked: true,
  },
  ig_carousel_4x5: {
    label: "Instagram Carousel Cover · 4:5 (1080×1350)",
    shortLabel: "Carousel 4:5",
    width: 1080,
    height: 1350,
    aspectRatio: "4:5",
    placement: "Instagram Carousel (Slide 1)",
    compositionNote: "Cover slide designed to earn swipe. Locked while FB 1:1 is active.",
    defaultTime: "12:00 WAT",
    locked: true,
  },
  general_landscape_16x9: {
    label: "Landscape Banner · 16:9 (1280×720)",
    shortLabel: "16:9 Wide",
    width: 1280,
    height: 720,
    aspectRatio: "16:9",
    placement: "X / LinkedIn / Blog Header",
    compositionNote: "Wide horizontal split. Locked while FB 1:1 is active.",
    defaultTime: "11:00 WAT",
    locked: true,
  },
};

export function buildStandardPlatformAdaptations(
  primaryFormat: MarketingPlatformFormat = DEFAULT_MARKETING_FORMAT,
  suggestedTime?: string
): MarketingPlatformAdaptation[] {
  const ordered: MarketingPlatformFormat[] = [
    DEFAULT_MARKETING_FORMAT,
    primaryFormat,
    "ig_feed_4x5",
    "ig_story_9x16",
    "whatsapp_status_9x16",
    "general_landscape_16x9",
  ];
  const unique = Array.from(new Set(ordered)).slice(0, 5);
  return unique.map((fmt) => {
    const spec = PLATFORM_FORMAT_SPECS[fmt];
    return {
      format: fmt,
      label: spec.label,
      width: spec.width,
      height: spec.height,
      aspectRatio: spec.aspectRatio,
      placement: spec.placement,
      compositionNote: spec.compositionNote,
      safeZoneNote: spec.safeZoneNote,
      suggestedTime: suggestedTime || spec.defaultTime,
    };
  });
}

// ============================================================================
// ANTI-REPETITION & COMPOSITION SIMILARITY TRACKING
// ============================================================================

const SIGNATURE_WEIGHTS: Array<{ key: keyof MarketingCompositionSignature; label: string; weight: number }> = [
  { key: "compositionArchetype", label: "composition archetype", weight: 28 },
  { key: "designFamily", label: "design family", weight: 16 },
  { key: "backgroundTreatment", label: "background treatment", weight: 14 },
  { key: "headlinePlacement", label: "headline placement", weight: 10 },
  { key: "imagePlacement", label: "image placement", weight: 8 },
  { key: "typographyTreatment", label: "typography treatment", weight: 8 },
  { key: "layeringApproach", label: "layering approach", weight: 6 },
  { key: "mainFocalPoint", label: "focal point", weight: 6 },
  { key: "accentTreatment", label: "accent treatment", weight: 4 },
];

export function analyzeCompositionSimilarity(
  candidate: MarketingCompositionSignature,
  recentItems: MarketingContentItemRecord[],
  excludeItemId?: string
): MarketingSimilarityWarning[] {
  const warnings: MarketingSimilarityWarning[] = [];
  const pool = recentItems
    .filter((i) => i.id !== excludeItemId && i.status !== "archived")
    .slice(0, 14);

  for (const item of pool) {
    if (!item.compositionSignature) continue;
    let score = 0;
    const overlaps: string[] = [];
    for (const { key, label, weight } of SIGNATURE_WEIGHTS) {
      if (candidate[key] && candidate[key] === item.compositionSignature[key]) {
        score += weight;
        overlaps.push(label);
      }
    }
    if (score >= 48) {
      const severity: "info" | "warning" | "high" =
        score >= 76 ? "high" : score >= 62 ? "warning" : "info";
      const altArchetype = MARKETING_ARCHETYPES.find(
        (a) => a.id !== candidate.compositionArchetype && a.familyId !== candidate.designFamily
      );
      warnings.push({
        comparableItemId: item.id,
        comparableTitle: item.title,
        comparableDate: item.plannedDate,
        similarityScore: Math.min(100, score),
        severity,
        overlappingAttributes: overlaps,
        suggestion:
          severity === "high"
            ? `Switch composition archetype (try ${altArchetype?.label || "a different layout"}) and adjust background treatment so adjacent posts feel distinct.`
            : severity === "warning"
            ? `Consider changing either the typography treatment or background plane to keep the visual feed varied.`
            : `Minor family overlap detected; headline and focal placement keep it distinguishable.`,
      });
    }
  }

  return warnings.sort((a, b) => b.similarityScore - a.similarityScore).slice(0, 4);
}

// ============================================================================
// DATE HELPER FOR 4-WEEK STARTER PROGRAMME
// ============================================================================

function getUpcomingMondayUtc(): Date {
  const now = new Date();
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const day = d.getUTCDay(); // 0=Sun, 1=Mon
  const diff = day === 1 ? 0 : day === 0 ? 1 : 8 - day;
  d.setUTCDate(d.getUTCDate() + diff);
  return d;
}

function addDaysIso(base: Date, days: number): string {
  const d = new Date(base.getTime());
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

// ============================================================================
// 4-WEEK STARTER MARKETING PROGRAMME (4 CAMPAIGNS, 6 KITS, 20 UNIQUE POSTS)
// ============================================================================

export function buildStarterMarketingProgramme(createdBy = "system_seed"): {
  campaigns: MarketingCampaignRecord[];
  kits: MarketingKitRecord[];
  items: MarketingContentItemRecord[];
} {
  const now = new Date().toISOString();
  const baseMonday = getUpcomingMondayUtc();

  const campaigns: MarketingCampaignRecord[] = [
    {
      id: "mkt_camp_w1",
      name: "Week 1 · The Independent Artist Reality",
      weekNumber: 1,
      theme: "The Independent Artist Reality",
      objective: "awareness",
      audience: "Independent and emerging music artists juggling music, promotion, and visual presentation",
      keyMessage: "Strong music alone rarely carries a release. Clear systems and consistent presentation turn effort into momentum.",
      description: "Foundational awareness week naming the real operational gaps independent artists experience before, during, and after dropping music.",
      startDate: addDaysIso(baseMonday, 0),
      endDate: addDaysIso(baseMonday, 4),
      status: "active",
      accentHex: "#FF1E1E",
      isStarterSeed: true,
      createdBy,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "mkt_camp_w2",
      name: "Week 2 · Build Beyond the Release",
      weekNumber: 2,
      theme: "Build Beyond the Release",
      objective: "education",
      audience: "Artists preparing singles, EPs, or catalog pushes who want more than a release-day spike",
      keyMessage: "Release day is the starting whistle, not the finish line. A real rollout keeps working weeks after upload.",
      description: "Educational week unpacking post-release content, artwork systems, curator context, and sustainable promo rhythms.",
      startDate: addDaysIso(baseMonday, 7),
      endDate: addDaysIso(baseMonday, 11),
      status: "draft",
      accentHex: "#E63B2E",
      isStarterSeed: true,
      createdBy,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "mkt_camp_w3",
      name: "Week 3 · Creative Consistency & Career Development",
      weekNumber: 3,
      theme: "Creative Consistency & Career Development",
      objective: "engagement",
      audience: "Working musicians looking to turn scattered creative bursts into a recognizable artistic career",
      keyMessage: "Visual discipline, repeatable habits, and clear artist identity build trust over months—not overnight.",
      description: "Community and culture week anchored in creative discipline, identity clarity, and long-horizon thinking.",
      startDate: addDaysIso(baseMonday, 14),
      endDate: addDaysIso(baseMonday, 18),
      status: "draft",
      accentHex: "#FF1E1E",
      isStarterSeed: true,
      createdBy,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "mkt_camp_w4",
      name: "Week 4 · Inside the KeedoHub Ecosystem",
      weekNumber: 4,
      theme: "Inside the KeedoHub Ecosystem",
      objective: "product_discovery",
      audience: "Artists evaluating KeedoHub as their structured career operating workspace",
      keyMessage: "KeedoHub brings Artist DNA, release assets, campaign kits, documents, and studio production under one roof.",
      description: "Product clarity week showing real KeedoHub workflows honestly, without hype, fabricated proof, or fake metrics.",
      startDate: addDaysIso(baseMonday, 21),
      endDate: addDaysIso(baseMonday, 25),
      status: "draft",
      accentHex: "#FF1E1E",
      isStarterSeed: true,
      createdBy,
      createdAt: now,
      updatedAt: now,
    },
  ];

  type PostBlueprint = {
    starterKey: string;
    week: 1 | 2 | 3 | 4;
    dayOffset: number;
    dayLabel: string;
    title: string;
    franchise: MarketingEditorialFranchise;
    pillar: MarketingContentPillar;
    objective: MarketingContentObjective;
    audience: string;
    mainMessage: string;
    hook: string;
    headline: string;
    supportingCopy: string;
    caption: string;
    cta: string;
    suggestedDestination: string;
    hashtags: string[];
    creativeConcept: string;
    imageDirection: string;
    typographyNotes: string;
    preferredFormat: MarketingPlatformFormat;
    signature: MarketingCompositionSignature;
    accentOverride?: string;
    themeOverride?: "default" | "obsidian" | "paper" | "red";
  };

  const blueprints: PostBlueprint[] = [
    // ================= WEEK 1 — THE INDEPENDENT ARTIST REALITY =================
    {
      starterKey: "w1_mon_wisdom",
      week: 1,
      dayOffset: 0,
      dayLabel: "Mon · Wk 1",
      title: "Talent Gets Attention. Consistency Builds a Career.",
      franchise: "monday_wisdom",
      pillar: "founder_perspective",
      objective: "awareness",
      audience: "Independent artists at the start of a release cycle",
      mainMessage: "A great record opens the door once. Showing up with coherent work, visuals, and follow-through keeps people inside the room.",
      hook: "Most artists do not fail from a lack of talent.",
      headline: "Talent gets attention. Consistency builds a career.",
      supportingCopy: "One strong drop creates a moment. Repeatable creative discipline creates recognition.",
      caption: "Most independent artists spend months perfecting one track and three days figuring out how to present it.\n\nTalent gets people to press play once. Consistency—how your cover art, voice, captions, and follow-up show up week after week—is what turns a listener into someone who remembers your name.\n\nWhat is the one habit keeping your rollout moving this week?",
      cta: "Build your weekly rhythm",
      suggestedDestination: "/for-artists",
      hashtags: ["#IndependentArtist", "#MusicCareer", "#KeedoHub", "#CreativeDiscipline"],
      creativeConcept: "Editorial magazine cover on warm archival paper with Signal Red masthead bar, stark black serif headline, and quiet issue footer.",
      imageDirection: "Pure typographic editorial print cover; no stock studio clichés.",
      typographyNotes: "Liberation Serif Bold headline paired with JetBrains Mono edition metadata.",
      preferredFormat: "ig_feed_4x5",
      themeOverride: "paper",
      signature: {
        designFamily: "culture_editorial",
        compositionArchetype: "magazine_cover",
        imagePlacement: "none_typo_led",
        headlinePlacement: "center_hero",
        typographyTreatment: "editorial_serif",
        backgroundTreatment: "warm_paper",
        layeringApproach: "flat_editorial",
        mainFocalPoint: "headline_type",
        accentTreatment: "signal_red_block",
        aspectRatio: "4:5",
      },
    },
    {
      starterKey: "w1_tue_calling",
      week: 1,
      dayOffset: 1,
      dayLabel: "Tue · Wk 1",
      title: "Independent Artists: What Are You Building This Year?",
      franchise: "tuesday_artist_calling",
      pillar: "artist_community",
      objective: "community",
      audience: "Emerging songwriters, vocalists, producers, and indie artists",
      mainMessage: "An open community check-in inviting artists to share real work in progress—single, EP, visual era, or live run.",
      hook: "Forget the polished press release for a second.",
      headline: "What are you actually building this year?",
      supportingCopy: "Single, EP, album, visual era, or first live set—drop where you are right now.",
      caption: "Open floor for independent artists:\n\nForget perfection for a minute. Are you finishing a debut EP, tightening your visual identity, planning a single rollout, or trying to stay consistent after your last drop?\n\nShare what you are working on in the comments and what part feels heaviest right now.",
      cta: "Tell us what you are building",
      suggestedDestination: "/journal",
      hashtags: ["#ArtistCalling", "#IndieMusicCommunity", "#NewMusicInProgress", "#KeedoHub"],
      creativeConcept: "Underground music flyer style with dark photocopy surface, distressed torn-paper banner across upper third, and raw prompt checklist.",
      imageDirection: "Stark monochrome grain bands and rough staple-mark accents inspired by street flyers.",
      typographyNotes: "Heavy condensed Liberation Sans Narrow Bold upper banner with crisp monospace prompt rows.",
      preferredFormat: "ig_feed_4x5",
      themeOverride: "obsidian",
      signature: {
        designFamily: "underground_raw",
        compositionArchetype: "underground_flyer",
        imagePlacement: "top_bleed",
        headlinePlacement: "upper_third",
        typographyTreatment: "condensed_display",
        backgroundTreatment: "charcoal_grain",
        layeringApproach: "torn_collage",
        mainFocalPoint: "callout_ticket",
        accentTreatment: "stamp_badge",
        aspectRatio: "4:5",
      },
    },
    {
      starterKey: "w1_wed_inside",
      week: 1,
      dayOffset: 2,
      dayLabel: "Wed · Wk 1",
      title: "Your Release Is Out. What Is Your Next Move?",
      franchise: "wednesday_inside_keedohub",
      pillar: "inside_keedohub",
      objective: "product_discovery",
      audience: "Artists who upload tracks and immediately lose momentum",
      mainMessage: "Inside KeedoHub, every release pairs mandatory master audio and cover artwork with a structured multi-stage campaign kit.",
      hook: "Uploading the song is step one—not the campaign.",
      headline: "Your release is out. What is your next move?",
      supportingCopy: "KeedoHub connects Master Audio, Cover Art, Pre-Release, Launch, and Post-Release deliverables inside one workspace.",
      caption: "Most artists celebrate on Friday and go quiet by Tuesday.\n\nInside KeedoHub, a release is never just a file upload. Once your master audio and cover artwork are attached, your workspace organizes every campaign deliverable—pre-release teasers, launch assets, captions, and post-release momentum—around one timeline.\n\nExplore how the Artist Workspace keeps every drop moving.",
      cta: "Explore the Release Workspace",
      suggestedDestination: "/for-artists",
      hashtags: ["#InsideKeedoHub", "#ReleasePlanning", "#ArtistOS", "#MusicMarketing"],
      creativeConcept: "Precision dark coordinate grid illustrating the real KeedoHub 5-destination & release rollout architecture.",
      imageDirection: "Clean technical product diagram blocks representing real modules: Home, Creative Dept, My Work, Documents, Membership.",
      typographyNotes: "JetBrains Mono technical labels paired with bold geometric sans headline.",
      preferredFormat: "fb_feed_1x1",
      themeOverride: "obsidian",
      signature: {
        designFamily: "future_technology",
        compositionArchetype: "product_interface_crop",
        imagePlacement: "diagram_inset",
        headlinePlacement: "top_mast",
        typographyTreatment: "mono_technical",
        backgroundTreatment: "obsidian_dark",
        layeringApproach: "wireframe_overlay",
        mainFocalPoint: "product_diagram",
        accentTreatment: "chrome_line",
        aspectRatio: "1:1",
      },
    },
    {
      starterKey: "w1_thu_creative",
      week: 1,
      dayOffset: 3,
      dayLabel: "Thu · Wk 1",
      title: "The Artwork Is Not the Whole Campaign. It Is the Beginning.",
      franchise: "thursday_creative_file",
      pillar: "creative_inspiration",
      objective: "education",
      audience: "Visual-minded artists and creative directors",
      mainMessage: "Cover artwork establishes a world. Your campaign unfolds by translating that world across every touchpoint without repeating the same graphic.",
      hook: "Too many releases stop at the square cover.",
      headline: "The artwork is not the whole campaign. It is the beginning.",
      supportingCopy: "Carry palette, type, and tension across teasers, stories, lyric frames, and press kits.",
      caption: "Great cover art makes someone stop scrolling for half a second.\n\nA visual campaign gives them a reason to recognize your world for six weeks. From teaser frames and countdown visuals to release-day banners and post-release quote cards, strong campaigns borrow DNA from the cover without recycling the same flat image.\n\nSave this note for your next visual brief.",
      cta: "Read more in KH / CULTURE",
      suggestedDestination: "/journal",
      hashtags: ["#TheCreativeFile", "#AlbumArtwork", "#VisualIdentity", "#MusicCampaigns"],
      creativeConcept: "Cinematic letterboxed frame splitting atmospheric shadow tones with a crisp documentary lower-third caption band.",
      imageDirection: "Dark warm-tinted matte bars and moody horizontal horizon geometry evoking a 35mm film frame.",
      typographyNotes: "Liberation Serif Bold headline with restrained uppercase tracking in documentary footer.",
      preferredFormat: "ig_feed_4x5",
      themeOverride: "obsidian",
      signature: {
        designFamily: "cinematic_human",
        compositionArchetype: "cinematic_frame",
        imagePlacement: "center_frame",
        headlinePlacement: "lower_third",
        typographyTreatment: "mixed_contrast",
        backgroundTreatment: "split_duotone",
        layeringApproach: "letterbox_matte",
        mainFocalPoint: "editorial_frame",
        accentTreatment: "hairline_rule",
        aspectRatio: "4:5",
      },
    },
    {
      starterKey: "w1_fri_spotlight",
      week: 1,
      dayOffset: 4,
      dayLabel: "Fri · Wk 1",
      title: "Make Your Next Release Work Harder.",
      franchise: "friday_spotlight",
      pillar: "conversion_invitations",
      objective: "conversion",
      audience: "Independent artists ready to organize their next drop",
      mainMessage: "A calm, clear invitation to step into KeedoHub and centralize identity, releases, assets, and campaign kits.",
      hook: "Stop managing a release across six messy folders.",
      headline: "Make your next release work harder.",
      supportingCopy: "Artist DNA, release assets, campaign kits, documents, and studio support—organized in one place.",
      caption: "Before your next track goes live, ask one honest question:\n\nAre your cover art, master audio, captions, press bio, and rollout dates living in five separate chats and folders?\n\nKeedoHub was built to give independent artists one calm, professional workspace to prepare and sustain every release. Explore the platform when you are ready.",
      cta: "Discover KeedoHub",
      suggestedDestination: "/",
      hashtags: ["#KeedoHub", "#ArtistWorkspace", "#IndependentMusic", "#ReleaseReady"],
      creativeConcept: "High-impact Signal Red diagonal billboard split contrasting bold paper headlines against deep obsidian anchor planes.",
      imageDirection: "Sharp diagonal geometric disruption with vertical edge rail; unmistakable KeedoHub brand power.",
      typographyNotes: "Oversized heavy sans display inverted across diagonal boundary.",
      preferredFormat: "ig_feed_4x5",
      themeOverride: "red",
      signature: {
        designFamily: "experimental_play",
        compositionArchetype: "experimental_diagonal",
        imagePlacement: "none_typo_led",
        headlinePlacement: "diagonal_band",
        typographyTreatment: "heavy_billboard",
        backgroundTreatment: "signal_red",
        layeringApproach: "diagonal_cut",
        mainFocalPoint: "headline_type",
        accentTreatment: "ivory_highlight",
        aspectRatio: "4:5",
      },
    },

    // ================= WEEK 2 — BUILD BEYOND THE RELEASE =================
    {
      starterKey: "w2_mon_wisdom",
      week: 2,
      dayOffset: 7,
      dayLabel: "Mon · Wk 2",
      title: "Friday Is Not the Finish Line.",
      franchise: "monday_wisdom",
      pillar: "music_culture_industry",
      objective: "education",
      audience: "Artists preparing singles who burn out before week two",
      mainMessage: "Most listeners discover a song days or weeks after upload. Plan your post-release chapters with the same care as launch day.",
      hook: "Stop treating release day like the end of the project.",
      headline: "Friday is not the finish line.",
      supportingCopy: "Week one introduces the song. Weeks two through four give listeners a reason to stay.",
      caption: "A common independent trap: pouring 100% of your energy into the countdown and running out of ideas 48 hours after the song drops.\n\nMost new listeners have not even heard your record by Monday. Plan stories, lyric spotlights, behind-the-track notes, and performance moments after release day—not just before it.",
      cta: "Plan beyond week one",
      suggestedDestination: "/for-artists",
      hashtags: ["#PostRelease", "#MusicRollout", "#ArtistStrategy", "#KeedoHub"],
      creativeConcept: "Minimalist billboard stack alternating three bold horizontal color bands: obsidian, Signal Red, and archival paper.",
      imageDirection: "Pure graphic band architecture; zero clutter.",
      typographyNotes: "Staggered bold geometric sans aligned left/right/left across the three bands.",
      preferredFormat: "fb_feed_1x1",
      themeOverride: "default",
      signature: {
        designFamily: "experimental_play",
        compositionArchetype: "split_billboard_stack",
        imagePlacement: "none_typo_led",
        headlinePlacement: "split_column",
        typographyTreatment: "heavy_billboard",
        backgroundTreatment: "split_duotone",
        layeringApproach: "flat_editorial",
        mainFocalPoint: "headline_type",
        accentTreatment: "signal_red_block",
        aspectRatio: "1:1",
      },
    },
    {
      starterKey: "w2_tue_calling",
      week: 2,
      dayOffset: 8,
      dayLabel: "Tue · Wk 2",
      title: "Show Us the Story Behind Your Next Song.",
      franchise: "tuesday_artist_calling",
      pillar: "artist_community",
      objective: "engagement",
      audience: "Songwriters and producers sitting on unreleased records",
      mainMessage: "Encourage artists to articulate one real sentence about why a track exists before writing promo captions.",
      hook: "Before you write another caption, answer this.",
      headline: "One sentence: why does your next song exist?",
      supportingCopy: "The clearest hook is usually the honest moment that forced you to write the track.",
      caption: "Quick creative exercise for artists preparing a drop:\n\nIf you had to explain your next song in one honest sentence—no buzzwords, no hype, no 'vibe'—what would you say?\n\nDrop your one line below. Strong stories always outperform generic 'out now' posts.",
      cta: "Write your one sentence",
      suggestedDestination: "/journal",
      hashtags: ["#Songwriting", "#ArtistStory", "#ArtistCalling", "#KeedoHub"],
      creativeConcept: "Perforated casting-call ticket frame with side punch notches, bold stub index, and clean line prompts.",
      imageDirection: "Monochrome dark archival stock with subtle red ticket stamp.",
      typographyNotes: "Condensed uppercase ticket header with crisp JetBrains Mono line markers.",
      preferredFormat: "ig_feed_4x5",
      themeOverride: "obsidian",
      signature: {
        designFamily: "underground_raw",
        compositionArchetype: "casting_call_ticket",
        imagePlacement: "none_typo_led",
        headlinePlacement: "center_hero",
        typographyTreatment: "mono_technical",
        backgroundTreatment: "charcoal_grain",
        layeringApproach: "flat_editorial",
        mainFocalPoint: "callout_ticket",
        accentTreatment: "stamp_badge",
        aspectRatio: "4:5",
      },
    },
    {
      starterKey: "w2_wed_inside",
      week: 2,
      dayOffset: 9,
      dayLabel: "Wed · Wk 2",
      title: "One Visual Identity Across Every Format.",
      franchise: "wednesday_inside_keedohub",
      pillar: "product_education",
      objective: "product_discovery",
      audience: "Artists tired of mismatched fonts and stretched graphics",
      mainMessage: "Inside KeedoHub, Artist DNA feeds approved colors and visual direction directly into campaign posters across 4:5, 1:1, and 9:16.",
      hook: "Same artist. Different platforms. Zero stretching.",
      headline: "One identity across every format.",
      supportingCopy: "Approved Artist DNA colors flow cleanly into Instagram 4:5, Facebook 1:1, and vertical 9:16 exports.",
      caption: "Resizing by stretching a square graphic into a vertical story ruins strong artwork.\n\nInside KeedoHub, your Artist DNA anchors your palette and visual direction, so campaign deliverables reflow intentionally for portrait feeds, squares, and vertical stories—with room to tweak headlines, dates, and CTAs before export.",
      cta: "See how Artist DNA works",
      suggestedDestination: "/for-artists",
      hashtags: ["#ArtistDNA", "#KeedoHub", "#MusicDesign", "#BrandConsistency"],
      creativeConcept: "Tech blueprint layout on slate-obsidian canvas showing crisp 4:5, 1:1, and 9:16 proportional frame outlines with live coordinate ticks.",
      imageDirection: "Precision architectural wireframes highlighting format ratios without fake stats.",
      typographyNotes: "JetBrains Mono dimension labels paired with crisp sans display.",
      preferredFormat: "fb_feed_1x1",
      themeOverride: "obsidian",
      signature: {
        designFamily: "future_technology",
        compositionArchetype: "tech_blueprint",
        imagePlacement: "diagram_inset",
        headlinePlacement: "upper_third",
        typographyTreatment: "mono_technical",
        backgroundTreatment: "slate_glass",
        layeringApproach: "wireframe_overlay",
        mainFocalPoint: "product_diagram",
        accentTreatment: "chrome_line",
        aspectRatio: "1:1",
      },
    },
    {
      starterKey: "w2_thu_creative",
      week: 2,
      dayOffset: 10,
      dayLabel: "Thu · Wk 2",
      title: "Stop Recycling the Same Square Ten Times.",
      franchise: "thursday_creative_file",
      pillar: "creative_inspiration",
      objective: "education",
      audience: "Independent artists and DIY music marketers",
      mainMessage: "Every asset in a campaign needs a distinct job: announce, intrigue, educate, remind, or thank.",
      hook: "If every post looks identical, people assume they already saw it.",
      headline: "Stop recycling the same square ten times.",
      supportingCopy: "Assign every post one job: reveal, tease, explain, invite, or reflect.",
      caption: "Audiences scan fast. When ten consecutive posts share the exact same background, crop, and headline placement, the brain skips straight past them.\n\nKeep your brand identity recognizable—but rotate your compositions, formats, and angles so each post earns a fresh look.",
      cta: "Explore visual direction notes",
      suggestedDestination: "/journal",
      hashtags: ["#CreativeDirection", "#MusicMarketing", "#VisualSystems", "#KeedoHub"],
      creativeConcept: "Asymmetric editorial split featuring a crisp geometric vinyl groove disc alongside a high-contrast statement column on warm paper.",
      imageDirection: "Tactile vinyl disc vector geometry echoing music heritage with clean modern rules.",
      typographyNotes: "Bold editorial serif headline opposed against sharp mono metadata column.",
      preferredFormat: "ig_feed_4x5",
      themeOverride: "paper",
      signature: {
        designFamily: "culture_editorial",
        compositionArchetype: "vinyl_editorial_split",
        imagePlacement: "split_right",
        headlinePlacement: "split_column",
        typographyTreatment: "editorial_serif",
        backgroundTreatment: "warm_paper",
        layeringApproach: "flat_editorial",
        mainFocalPoint: "vinyl_symbol",
        accentTreatment: "hairline_rule",
        aspectRatio: "4:5",
      },
    },
    {
      starterKey: "w2_fri_spotlight",
      week: 2,
      dayOffset: 11,
      dayLabel: "Fri · Wk 2",
      title: "Documents Protect the Music You Work Hard to Make.",
      franchise: "friday_spotlight",
      pillar: "proof_progress",
      objective: "trust",
      audience: "Artists collaborating with producers, engineers, and designers",
      mainMessage: "Professional release careers rely on clean agreements, press kits, and organized master documentation.",
      hook: "Good energy does not replace clear paperwork.",
      headline: "Protect the work behind the song.",
      supportingCopy: "Organize artist bios, press kits, pitch materials, and career documents inside KeedoHub.",
      caption: "When opportunities arrive—press features, live bookings, collaborations—the difference between looking emerging and looking ready is often how fast you can send the right documents.\n\nKeedoHub keeps your press materials, bios, and structured artist documents right alongside your releases so you are never scrambling in old emails.",
      cta: "Organize your artist workspace",
      suggestedDestination: "/for-artists",
      hashtags: ["#MusicBusiness", "#PressKit", "#IndependentArtist", "#KeedoHub"],
      creativeConcept: "Clean manifesto monograph on archival paper featuring an oversized chapter numeral (02) and calm Swiss grid hierarchy.",
      imageDirection: "Minimalist monograph layout echoing a printed music industry dossier.",
      typographyNotes: "Oversized heavy numeral + tight serif headline + clean body lead.",
      preferredFormat: "ig_feed_4x5",
      themeOverride: "paper",
      signature: {
        designFamily: "culture_editorial",
        compositionArchetype: "manifesto_monograph",
        imagePlacement: "none_typo_led",
        headlinePlacement: "center_hero",
        typographyTreatment: "mixed_contrast",
        backgroundTreatment: "warm_paper",
        layeringApproach: "flat_editorial",
        mainFocalPoint: "chapter_numeral",
        accentTreatment: "signal_red_block",
        aspectRatio: "4:5",
      },
    },

    // ================= WEEK 3 — CREATIVE CONSISTENCY & CAREER DEVELOPMENT =================
    {
      starterKey: "w3_mon_wisdom",
      week: 3,
      dayOffset: 14,
      dayLabel: "Mon · Wk 3",
      title: "Clarity Beats Noise Every Single Time.",
      franchise: "monday_wisdom",
      pillar: "artist_problems_solutions",
      objective: "awareness",
      audience: "Artists overwhelmed by trying to post everywhere at once",
      mainMessage: "Posting ten chaotic ideas burns energy fast. Three clear messages repeated with taste build a real identity.",
      hook: "You do not need to be louder than everyone.",
      headline: "Clarity beats noise every time.",
      supportingCopy: "Pick a clear visual voice, a repeatable weekly rhythm, and one honest story per release.",
      caption: "The internet rewards panic with distraction.\n\nIndependent artists do not need twenty gimmicks a week to stand out. They need a sound worth returning to, a visual language people recognize instantly, and a repeatable system that survives busy weeks.\n\nBuild the habit before chasing the viral moment.",
      cta: "Simplify your release workflow",
      suggestedDestination: "/for-artists",
      hashtags: ["#CreativeClarity", "#IndependentArtist", "#MusicCareer", "#KeedoHub"],
      creativeConcept: "Documentary cinematic frame with dramatic dark matte bars and ultra-clean white editorial copy floating inside calm negative space.",
      imageDirection: "Deep warm obsidian matte frame with restrained Signal Red timecode rule.",
      typographyNotes: "Quiet centered serif statement framed by crisp monospace markers.",
      preferredFormat: "ig_feed_4x5",
      themeOverride: "obsidian",
      signature: {
        designFamily: "cinematic_human",
        compositionArchetype: "cinematic_frame",
        imagePlacement: "full_bleed",
        headlinePlacement: "center_hero",
        typographyTreatment: "editorial_serif",
        backgroundTreatment: "obsidian_dark",
        layeringApproach: "letterbox_matte",
        mainFocalPoint: "editorial_frame",
        accentTreatment: "duotone_bar",
        aspectRatio: "4:5",
      },
    },
    {
      starterKey: "w3_tue_calling",
      week: 3,
      dayOffset: 15,
      dayLabel: "Tue · Wk 3",
      title: "What Part of Releasing Music Slows You Down Most?",
      franchise: "tuesday_artist_calling",
      pillar: "artist_problems_solutions",
      objective: "engagement",
      audience: "Independent artists actively preparing music",
      mainMessage: "Open poll-style conversation surfacing real artist friction: cover direction, captions, pitching, organization, or staying consistent after drop.",
      hook: "Be honest—making the song is rarely the hardest part.",
      headline: "What slows your release down most?",
      supportingCopy: "A) Cover direction  B) Consistent promo  C) Pitching & press  D) Keeping files organized.",
      caption: "Finishing the mix is one job. Getting the release into the world cleanly is another.\n\nTell us which step slows you down most right now:\nA) Getting the right cover artwork\nB) Knowing what to post after release day\nC) Writing bios, pitches, and press notes\nD) Keeping audio, artwork, and links organized\n\nWe build KeedoHub around the real friction artists tell us about.",
      cta: "Drop A, B, C, or D below",
      suggestedDestination: "/journal",
      hashtags: ["#ArtistCalling", "#IndependentArtists", "#ReleasePrep", "#KeedoHub"],
      creativeConcept: "Raw underground flyer on deep charcoal with stark Signal Red lettered A/B/C/D options and distressed halftone strip.",
      imageDirection: "Unpolished indie venue poster texture balanced with high readability.",
      typographyNotes: "Condensed bold flyer headline + oversized mono option blocks.",
      preferredFormat: "fb_feed_1x1",
      themeOverride: "obsidian",
      signature: {
        designFamily: "underground_raw",
        compositionArchetype: "underground_flyer",
        imagePlacement: "none_typo_led",
        headlinePlacement: "top_mast",
        typographyTreatment: "condensed_display",
        backgroundTreatment: "charcoal_grain",
        layeringApproach: "torn_collage",
        mainFocalPoint: "callout_ticket",
        accentTreatment: "signal_red_block",
        aspectRatio: "1:1",
      },
    },
    {
      starterKey: "w3_wed_inside",
      week: 3,
      dayOffset: 16,
      dayLabel: "Wed · Wk 3",
      title: "Five Workspaces. Zero Clutter.",
      franchise: "wednesday_inside_keedohub",
      pillar: "inside_keedohub",
      objective: "product_discovery",
      audience: "Artists wary of bloated, confusing creative tools",
      mainMessage: "KeedoHub keeps navigation deliberately simple with five clear destinations: Home, Creative Dept, My Work, Documents, and Membership.",
      hook: "Complex music tools kill creative momentum.",
      headline: "Five destinations. One calm career desk.",
      supportingCopy: "Home · Creative Dept · My Work · Documents · Membership.",
      caption: "You should not need a training manual just to prepare a single.\n\nThe KeedoHub Artist Workspace stays grounded in five clear areas:\n01. Home — Career overview & focus\n02. Creative Dept — Releases, artwork, campaigns & growth\n03. My Work — Requests, reviews & library\n04. Documents — Press kits, bios & templates\n05. Membership — Plan & billing clarity\n\nEverything has one honest home.",
      cta: "Tour the five destinations",
      suggestedDestination: "/for-artists",
      hashtags: ["#InsideKeedoHub", "#ArtistOS", "#ProductDesign", "#MusicTech"],
      creativeConcept: "Sleek technical architectural map plotting the real 5 canonical KeedoHub workspace nodes with precision hairline connections.",
      imageDirection: "Dark glass/chrome precision layout; genuinely represents the live product navigation.",
      typographyNotes: "Clean geometric sans header + tabular numbered monospace node list.",
      preferredFormat: "general_landscape_16x9",
      themeOverride: "obsidian",
      signature: {
        designFamily: "future_technology",
        compositionArchetype: "product_interface_crop",
        imagePlacement: "diagram_inset",
        headlinePlacement: "split_column",
        typographyTreatment: "mono_technical",
        backgroundTreatment: "slate_glass",
        layeringApproach: "wireframe_overlay",
        mainFocalPoint: "product_diagram",
        accentTreatment: "chrome_line",
        aspectRatio: "16:9",
      },
    },
    {
      starterKey: "w3_thu_creative",
      week: 3,
      dayOffset: 17,
      dayLabel: "Thu · Wk 3",
      title: "Build a Visual World Before You Need It.",
      franchise: "thursday_creative_file",
      pillar: "creative_inspiration",
      objective: "education",
      audience: "Emerging artists shaping their next era",
      mainMessage: "Mood, color restraint, and typographic voice make even a single phone update feel unmistakably yours.",
      hook: "People recognize your aesthetic before they read your name.",
      headline: "Build a visual world before you drop.",
      supportingCopy: "Choose two neutrals, one signature accent, and a typography mood—then stick to it for an entire era.",
      caption: "Think about the artists whose posts you recognize instantaneously without checking the handle.\n\nIt rarely comes from big budgets. It comes from restraint: a consistent palette, deliberate typography, and repeatable framing across an entire release era.\n\nDefine those rules before your next studio session wraps.",
      cta: "Explore Artist DNA",
      suggestedDestination: "/for-artists",
      hashtags: ["#TheCreativeFile", "#VisualIdentity", "#MusicEra", "#KeedoHub"],
      creativeConcept: "Bold experimental diagonal composition splitting warm paper and Signal Red with minimalist color-swatch discipline strips.",
      imageDirection: "Unexpected diagonal grid disruption showing real restraint: 60% neutral, 30% structural, 10% accent.",
      typographyNotes: "Sharp high-contrast sans stacked diagonally against clean edge rail.",
      preferredFormat: "ig_feed_4x5",
      themeOverride: "red",
      signature: {
        designFamily: "experimental_play",
        compositionArchetype: "experimental_diagonal",
        imagePlacement: "none_typo_led",
        headlinePlacement: "diagonal_band",
        typographyTreatment: "mixed_contrast",
        backgroundTreatment: "signal_red",
        layeringApproach: "diagonal_cut",
        mainFocalPoint: "headline_type",
        accentTreatment: "ivory_highlight",
        aspectRatio: "4:5",
      },
    },
    {
      starterKey: "w3_fri_spotlight",
      week: 3,
      dayOffset: 18,
      dayLabel: "Fri · Wk 3",
      title: "Building Infrastructure, Not Just Another App.",
      franchise: "friday_spotlight",
      pillar: "founder_perspective",
      objective: "trust",
      audience: "Artists, collaborators, and early supporters following KeedoHub",
      mainMessage: "An honest founder update explaining why KeedoHub pairs software workflows with real managed creative discipline.",
      hook: "Why we are building KeedoHub slowly and deliberately.",
      headline: "Real career infrastructure takes craft.",
      supportingCopy: "No fake metrics. No empty hype. Just practical tools and creative systems built for working artists.",
      caption: "A quick Friday note from behind the build:\n\nKeedoHub is not trying to promise overnight streams or fake shortcuts. We are building serious operational infrastructure for independent artists—clear release preparation, thoughtful visual direction, honest workflows, and documents you can actually use.\n\nThank you to everyone shaping this alongside us.",
      cta: "Follow KH / CULTURE",
      suggestedDestination: "/about",
      hashtags: ["#FounderNote", "#KeedoHub", "#BuildingInPublic", "#MusicInfrastructure"],
      creativeConcept: "Editorial magazine cover on obsidian with warm ivory serif title, thin double rule borders, and founder journal footer.",
      imageDirection: "Elevated literary journal sensibility; zero startup buzzword graphics.",
      typographyNotes: "Liberation Serif Bold Italic lead-in with crisp Liberation Serif Bold title.",
      preferredFormat: "ig_feed_4x5",
      themeOverride: "obsidian",
      signature: {
        designFamily: "culture_editorial",
        compositionArchetype: "magazine_cover",
        imagePlacement: "none_typo_led",
        headlinePlacement: "center_hero",
        typographyTreatment: "editorial_serif",
        backgroundTreatment: "obsidian_dark",
        layeringApproach: "flat_editorial",
        mainFocalPoint: "headline_type",
        accentTreatment: "hairline_rule",
        aspectRatio: "4:5",
      },
    },

    // ================= WEEK 4 — INSIDE THE KEEDOHUB ECOSYSTEM =================
    {
      starterKey: "w4_mon_wisdom",
      week: 4,
      dayOffset: 21,
      dayLabel: "Mon · Wk 4",
      title: "Your Catalog Deserves Better Than a Cloud Folder.",
      franchise: "monday_wisdom",
      pillar: "music_culture_industry",
      objective: "awareness",
      audience: "Artists with multiple singles or EPs scattered across devices",
      mainMessage: "A living catalog needs structure—masters, artwork, lyrics, splits, and rollout history all searchable and connected.",
      hook: "Where is the high-res cover for the track you dropped last year?",
      headline: "Your catalog deserves a real home.",
      supportingCopy: "Treat every finished song like an asset worth protecting, revisiting, and pitching again.",
      caption: "Every artist eventually gets asked for a clean master, cover file, lyric sheet, or one-sheet bio on short notice.\n\nWhen your catalog lives in scattered links and expired downloads, opportunities quietly slip past. Professional organization is not corporate—it is respect for your own work.",
      cta: "Organize your catalog",
      suggestedDestination: "/for-artists",
      hashtags: ["#MusicCatalog", "#IndependentArtist", "#MasterOwnership", "#KeedoHub"],
      creativeConcept: "Monograph dossier layout on warm paper with oversized numeral (04) and archival catalog index lines.",
      imageDirection: "Archival library card sensibility elevated into editorial poster art.",
      typographyNotes: "Big serif numeral + condensed sans index lines + clean body deck.",
      preferredFormat: "ig_feed_4x5",
      themeOverride: "paper",
      signature: {
        designFamily: "culture_editorial",
        compositionArchetype: "manifesto_monograph",
        imagePlacement: "none_typo_led",
        headlinePlacement: "upper_third",
        typographyTreatment: "editorial_serif",
        backgroundTreatment: "warm_paper",
        layeringApproach: "flat_editorial",
        mainFocalPoint: "chapter_numeral",
        accentTreatment: "hairline_rule",
        aspectRatio: "4:5",
      },
    },
    {
      starterKey: "w4_tue_calling",
      week: 4,
      dayOffset: 22,
      dayLabel: "Tue · Wk 4",
      title: "Preparing a Drop? Walk Through Our Readiness Check.",
      franchise: "tuesday_artist_calling",
      pillar: "product_education",
      objective: "community",
      audience: "Artists planning a release in the next 30 to 60 days",
      mainMessage: "Invite artists to audit four essentials before setting a public date: master audio, cover artwork, bio/links, and post-release content plan.",
      hook: "Before you lock your release date, check four things.",
      headline: "Release readiness: 4 essentials.",
      supportingCopy: "Master audio · 3000×3000 cover · Press bio & links · Multi-week rollout plan.",
      caption: "Do not lock a public drop date until these four pieces are ready:\n\n01. Final cleared master audio\n02. High-resolution cover artwork\n03. Updated bio, story, and release links\n04. A rollout plan covering pre-release, launch, and post-release\n\nWhich one is already done for your next song—and which one is still open?",
      cta: "Share your checklist score",
      suggestedDestination: "/resources",
      hashtags: ["#ReleaseChecklist", "#ArtistCalling", "#NewMusic", "#KeedoHub"],
      creativeConcept: "Casting-call perforated ticket transformed into a sharp 4-step studio readiness stub.",
      imageDirection: "Dark textured ticket stub with crisp red checkmark markers and monospace checklist rows.",
      typographyNotes: "Condensed title + tabular JetBrains Mono numbered lines.",
      preferredFormat: "ig_story_9x16",
      themeOverride: "obsidian",
      signature: {
        designFamily: "underground_raw",
        compositionArchetype: "casting_call_ticket",
        imagePlacement: "none_typo_led",
        headlinePlacement: "upper_third",
        typographyTreatment: "mono_technical",
        backgroundTreatment: "charcoal_grain",
        layeringApproach: "flat_editorial",
        mainFocalPoint: "callout_ticket",
        accentTreatment: "stamp_badge",
        aspectRatio: "9:16",
      },
    },
    {
      starterKey: "w4_wed_inside",
      week: 4,
      dayOffset: 23,
      dayLabel: "Wed · Wk 4",
      title: "Inside the Campaign Kit Exporter.",
      franchise: "wednesday_inside_keedohub",
      pillar: "inside_keedohub",
      objective: "product_discovery",
      audience: "Artists who want clean visual control before downloading promo assets",
      mainMessage: "Show the real campaign kit capabilities now live in KeedoHub: Artist DNA palettes, Obsidian/Ivory/DNA themes, inline copy edits, 3 canonical aspect ratios, and ZIP pack export.",
      hook: "Custom theme, copy edits, and ZIP export in one modal.",
      headline: "Preview. Customize. Export your kit.",
      supportingCopy: "Switch themes, override headline/date/CTA, preview 4:5 / 1:1 / 9:16, and download as a single ZIP.",
      caption: "Inside every approved KeedoHub release campaign kit, you control the final pass:\n\n- Switch between Artist DNA, Hero Obsidian, and Warm Ivory themes\n- Pick an accent color matching the record's era\n- Tweak headline, release date, and CTA inline before export\n- Download Instagram 4:5, X 1:1, TikTok 9:16, or a clean stage ZIP pack\n\nBuilt so your rollout actually looks like it came from a design studio.",
      cta: "Explore Campaign Kits",
      suggestedDestination: "/for-artists",
      hashtags: ["#InsideKeedoHub", "#CampaignKit", "#MusicDesign", "#ArtistOS"],
      creativeConcept: "Precision dark tech blueprint displaying theme swatches, three ratio boxes, and live ZIP pipeline diagram.",
      imageDirection: "Structured interface schematic with crisp red highlights reflecting actual live controls.",
      typographyNotes: "JetBrains Mono specs + tight sans display title.",
      preferredFormat: "fb_feed_1x1",
      themeOverride: "obsidian",
      signature: {
        designFamily: "future_technology",
        compositionArchetype: "tech_blueprint",
        imagePlacement: "diagram_inset",
        headlinePlacement: "top_mast",
        typographyTreatment: "mono_technical",
        backgroundTreatment: "obsidian_dark",
        layeringApproach: "wireframe_overlay",
        mainFocalPoint: "product_diagram",
        accentTreatment: "chrome_line",
        aspectRatio: "1:1",
      },
    },
    {
      starterKey: "w4_thu_creative",
      week: 4,
      dayOffset: 24,
      dayLabel: "Thu · Wk 4",
      title: "Great Music Brands Feel Human, Not Automated.",
      franchise: "thursday_creative_file",
      pillar: "music_culture_industry",
      objective: "trust",
      audience: "Independent artists skeptical of generic template feeds",
      mainMessage: "Systems should handle structure and repetition so the artist stays free to focus on taste, honesty, and the music itself.",
      hook: "Automation without taste just produces louder clutter.",
      headline: "Systems handle structure. Artists bring the soul.",
      supportingCopy: "Use templates as starting frames, never substitutes for real voice and craft.",
      caption: "Listeners can spot soulless filler from a mile away.\n\nThe goal of creative infrastructure is never to replace your taste or make every artist look identical. It is to take the repetitive stress out of organizing, formatting, and scheduling—so your voice shows up sharper.\n\nProtect what makes your work yours.",
      cta: "Read KH / CULTURE",
      suggestedDestination: "/journal",
      hashtags: ["#TheCreativeFile", "#CreativeTaste", "#MusicCulture", "#KeedoHub"],
      creativeConcept: "Warm vinyl editorial split contrasting deep espresso-obsidian groove geometry against bold Signal Red editorial accent line.",
      imageDirection: "Human, tactile music craft paired with clean publication rules.",
      typographyNotes: "Expressive serif display opposed with crisp monospace footer notes.",
      preferredFormat: "ig_feed_4x5",
      themeOverride: "obsidian",
      signature: {
        designFamily: "cinematic_human",
        compositionArchetype: "vinyl_editorial_split",
        imagePlacement: "split_left",
        headlinePlacement: "split_column",
        typographyTreatment: "editorial_serif",
        backgroundTreatment: "split_duotone",
        layeringApproach: "letterbox_matte",
        mainFocalPoint: "vinyl_symbol",
        accentTreatment: "duotone_bar",
        aspectRatio: "4:5",
      },
    },
    {
      starterKey: "w4_fri_spotlight",
      week: 4,
      dayOffset: 25,
      dayLabel: "Fri · Wk 4",
      title: "Your Next Chapter Starts With One Clean Workspace.",
      franchise: "friday_spotlight",
      pillar: "conversion_invitations",
      objective: "conversion",
      audience: "Independent artists ready to try KeedoHub",
      mainMessage: "Wrap the four-week programme with a clear, confident invitation to create a free KeedoHub Artist Workspace.",
      hook: "Four weeks of clarity. One workspace ready when you are.",
      headline: "Build your next era inside KeedoHub.",
      supportingCopy: "Start free. Organize your identity, next release, assets, and rollout in one calm desk.",
      caption: "Over the last four weeks we covered the real work behind independent music careers: consistency, post-release momentum, visual discipline, and clean release systems.\n\nWhen you are ready to move past scattered folders and last-minute graphics, your KeedoHub Artist Workspace is ready whenever you are.",
      cta: "Start your workspace",
      suggestedDestination: "/",
      hashtags: ["#KeedoHub", "#ArtistOS", "#IndependentArtist", "#NewMusic"],
      creativeConcept: "Triple-band billboard stack closing Month 1 with unforgettable obsidian / Signal Red / archival paper authority.",
      imageDirection: "Monumental typographic billboard stack closing the 4-week campaign arc.",
      typographyNotes: "Heavy geometric display alternating high-contrast inversions across 3 bold bands.",
      preferredFormat: "ig_feed_4x5",
      themeOverride: "default",
      signature: {
        designFamily: "experimental_play",
        compositionArchetype: "split_billboard_stack",
        imagePlacement: "none_typo_led",
        headlinePlacement: "center_hero",
        typographyTreatment: "heavy_billboard",
        backgroundTreatment: "signal_red",
        layeringApproach: "flat_editorial",
        mainFocalPoint: "headline_type",
        accentTreatment: "ivory_highlight",
        aspectRatio: "4:5",
      },
    },
  ];

  const items: MarketingContentItemRecord[] = blueprints.map((bp) => {
    const plannedDate = addDaysIso(baseMonday, bp.dayOffset);
    const campaignId = `mkt_camp_w${bp.week}`;
    const kitId =
      bp.franchise === "tuesday_artist_calling"
        ? "mkt_kit_artist_calling"
        : bp.franchise === "wednesday_inside_keedohub"
        ? "mkt_kit_inside_keedohub"
        : bp.franchise === "thursday_creative_file"
        ? "mkt_kit_culture_editorial"
        : bp.week === 1
        ? "mkt_kit_4week_awareness"
        : bp.week === 2
        ? "mkt_kit_indie_education"
        : "mkt_kit_founder_journal";

    const franchiseMeta = MARKETING_FRANCHISES.find((f) => f.id === bp.franchise);

    return {
      id: `mkt_item_${bp.starterKey}`,
      starterKey: bp.starterKey,
      title: bp.title,
      weekNumber: bp.week,
      dayLabel: bp.dayLabel,
      franchise: bp.franchise,
      pillar: bp.pillar,
      objective: bp.objective,
      audience: bp.audience,
      mainMessage: bp.mainMessage,
      hook: bp.hook,
      headline: bp.headline,
      supportingCopy: bp.supportingCopy,
      caption: bp.caption,
      cta: bp.cta,
      suggestedDestination: bp.suggestedDestination,
      hashtags: bp.hashtags,
      creativeConcept: bp.creativeConcept,
      imageDirection: bp.imageDirection,
      typographyNotes: bp.typographyNotes,
      preferredFormat: DEFAULT_MARKETING_FORMAT,
      platformAdaptations: buildStandardPlatformAdaptations(
        DEFAULT_MARKETING_FORMAT,
        franchiseMeta?.defaultTime
      ),
      compositionSignature: bp.signature,
      campaignId,
      kitId,
      plannedDate,
      suggestedPublishTime: franchiseMeta?.defaultTime || "09:00 WAT",
      status: bp.week === 1 ? "approved" : bp.week === 2 ? "in_review" : "draft",
      approvedBy: bp.week === 1 ? "Starter Editorial Baseline" : undefined,
      approvedAt: bp.week === 1 ? now : undefined,
      attachedAssets: [],
      accentOverride: bp.accentOverride,
      themeOverride: bp.themeOverride,
      auditHistory: [
        {
          id: `aud_${bp.starterKey}_seed`,
          action: "seeded_starter_programme",
          actorId: "system",
          actorName: "KH / MARKETING Baseline",
          actorRole: "system",
          note: `Initial Week ${bp.week} editorial programme concept`,
          toStatus: bp.week === 1 ? "approved" : bp.week === 2 ? "in_review" : "draft",
          at: now,
        },
      ],
      isStarterSeed: true,
      createdBy,
      createdAt: now,
      updatedAt: now,
    };
  });

  const kits: MarketingKitRecord[] = [
    {
      id: "mkt_kit_4week_awareness",
      name: "Four-Week KeedoHub Awareness Kit",
      slug: "four-week-keedohub-awareness-kit",
      category: "awareness",
      objective: "awareness",
      audience: "Independent and emerging music artists discovering KeedoHub for the first time",
      campaignTheme: "Consistent systems turn strong music into sustainable careers.",
      keyMessage: "Strong releases need more than one Friday post. KeedoHub keeps identity, assets, and rollout working together.",
      visualDirection: "Alternating editorial paper covers, obsidian technical grids, raw flyers, and Signal Red billboard accents—zero consecutive repeats.",
      status: "active",
      primaryPostIds: items.filter((i) => i.weekNumber === 1).map((i) => i.id),
      supportingStories: [
        "3-slide Monday Wisdom recap for WhatsApp Status",
        "Behind-the-scenes screenshot story highlighting the 5 workspace tabs",
        "Friday Q&A sticker inviting artists to ask about their next release",
      ],
      carouselConcepts: [
        "5 signs your release rollout stops too early",
        "What belongs inside one clean release folder",
      ],
      reelConcepts: [
        "15-second screen walk from track upload to campaign kit export",
        "Founder voiceover: Why talent alone stops scaling",
      ],
      defaultCaptions: [
        "Independent music deserves serious creative infrastructure. Explore KeedoHub.",
      ],
      defaultCta: "Discover KeedoHub",
      suggestedCalendarNotes: "Run across 4 consecutive Monday–Friday editorial weeks. Reserve weekends strictly for verified launches.",
      reusableAssets: [],
      isStarterSeed: true,
      createdBy,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "mkt_kit_indie_education",
      name: "Independent Artist Education Kit",
      slug: "independent-artist-education-kit",
      category: "education",
      objective: "education",
      audience: "DIY artists planning their first structured single or EP rollout",
      campaignTheme: "Practical habits that carry a release past day one.",
      keyMessage: "Teach before pitching—give artists checklists and visual clarity they can apply immediately.",
      visualDirection: "Archival monograph sheets, Swiss typographic grids, and clear numbered checklists.",
      status: "active",
      primaryPostIds: items.filter((i) => i.weekNumber === 2).map((i) => i.id),
      supportingStories: [
        "4-part release readiness swipe story",
        "Saveable one-sentence song story prompt",
      ],
      carouselConcepts: [
        "Pre-Release vs Launch vs Post-Release: what each stage actually needs",
        "3 format rules for Instagram 4:5, Facebook 1:1, and WhatsApp Status 9:16",
      ],
      reelConcepts: [
        "Before/After: stretching a square cover vs intentional vertical composition",
      ],
      defaultCaptions: [
        "Save this checklist before locking your next drop date.",
      ],
      defaultCta: "Save for your next release",
      suggestedCalendarNotes: "Best paired with mid-week Wednesday/Thursday publishing windows.",
      reusableAssets: [],
      isStarterSeed: true,
      createdBy,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "mkt_kit_artist_calling",
      name: "Artist Calling Campaign",
      slug: "artist-calling-campaign",
      category: "artist_calling",
      objective: "community",
      audience: "Working songwriters, vocalists, producers, and indie artists",
      campaignTheme: "Real conversations with artists building music right now.",
      keyMessage: "Open dialogue builds trust faster than shouting announcements.",
      visualDirection: "Underground music flyer textures, perforated ticket stubs, raw monochrome grain, Signal Red stamps.",
      status: "active",
      primaryPostIds: items.filter((i) => i.franchise === "tuesday_artist_calling").map((i) => i.id),
      supportingStories: [
        "WhatsApp Status open question prompt",
        "Comment highlight roundup (only real submitted responses)",
      ],
      carouselConcepts: ["Community takeaways from working artists (verified responses only)"],
      reelConcepts: ["Founder reading and responding honestly to artist rollout blockers"],
      defaultCaptions: ["Open floor every Tuesday. Tell us what you are building."],
      defaultCta: "Join the conversation",
      suggestedCalendarNotes: "Anchor every Tuesday at 12:00 WAT.",
      reusableAssets: [],
      isStarterSeed: true,
      createdBy,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "mkt_kit_inside_keedohub",
      name: "Inside KeedoHub Product Campaign",
      slug: "inside-keedohub-product-campaign",
      category: "product_campaign",
      objective: "product_discovery",
      audience: "Artists comparing release tools and exploring KeedoHub workflows",
      campaignTheme: "Honest walkthroughs of real platform capabilities.",
      keyMessage: "Five calm destinations uniting identity, artwork, campaigns, documents, and production.",
      visualDirection: "Obsidian blueprint grids, precision coordinate crosshairs, and authentic module diagrams.",
      status: "active",
      primaryPostIds: items.filter((i) => i.franchise === "wednesday_inside_keedohub").map((i) => i.id),
      supportingStories: [
        "30-second UI crop walkthrough on IG Stories",
        "Theme toggle preview: Artist DNA vs Hero Obsidian vs Warm Ivory",
      ],
      carouselConcepts: [
        "Inside the 5 KeedoHub workspace destinations",
        "How one approved Artist DNA palette powers every campaign poster",
      ],
      reelConcepts: ["Real screen recording exporting a full campaign ZIP pack"],
      defaultCaptions: ["Built for clarity. Explore what is actually inside KeedoHub."],
      defaultCta: "Explore KeedoHub",
      suggestedCalendarNotes: "Anchor every Wednesday at 11:00 WAT.",
      reusableAssets: [],
      isStarterSeed: true,
      createdBy,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "mkt_kit_founder_journal",
      name: "Founder Building-in-Public Kit",
      slug: "founder-building-in-public-kit",
      category: "founder_journal",
      objective: "trust",
      audience: "Early adopters, creative peers, and artists watching KeedoHub mature",
      campaignTheme: "Calm transparency on why and how KeedoHub is being built.",
      keyMessage: "No inflated metrics or loud shortcuts—only honest progress and respect for artists.",
      visualDirection: "Warm literary editorial covers, quiet obsidian matte frames, double hairline borders.",
      status: "draft",
      primaryPostIds: items.filter((i) => i.franchise === "friday_spotlight").map((i) => i.id),
      supportingStories: ["Friday desktop note on what shipped this week"],
      carouselConcepts: ["What we intentionally kept simple inside KeedoHub"],
      reelConcepts: ["Quiet studio desk update: one real feature built this week"],
      defaultCaptions: ["Honest notes from inside the build."],
      defaultCta: "Read more on KH / CULTURE",
      suggestedCalendarNotes: "Use on Fridays when a real product improvement or reflection is ready.",
      reusableAssets: [],
      isStarterSeed: true,
      createdBy,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "mkt_kit_culture_editorial",
      name: "Music Culture Editorial Kit",
      slug: "music-culture-editorial-kit",
      category: "culture_editorial",
      objective: "education",
      audience: "Artists, visual directors, photographers, and music thinkers",
      campaignTheme: "Visual craft, music culture, and creative storytelling.",
      keyMessage: "Strong visual systems and restraint separate memorable eras from disposable posts.",
      visualDirection: "Vinyl editorial splits, cinematic film matte frames, experimental diagonal grids.",
      status: "active",
      primaryPostIds: items.filter((i) => i.franchise === "thursday_creative_file").map((i) => i.id),
      supportingStories: ["Visual detail crop comparing typography moods"],
      carouselConcepts: ["5 design families that prevent repetitive artist feeds"],
      reelConcepts: ["Breaking down why great album art carries into campaign storytelling"],
      defaultCaptions: ["From the Creative File — notes on craft and presentation."],
      defaultCta: "Open KH / CULTURE",
      suggestedCalendarNotes: "Anchor every Thursday at 14:00 WAT.",
      reusableAssets: [],
      isStarterSeed: true,
      createdBy,
      createdAt: now,
      updatedAt: now,
    },
  ];

  return { campaigns, kits, items };
}

export const STARTER_IDEA_BANK: MarketingIdeaBankItem[] = [
  {
    id: "idea_01",
    title: "Why High-Res Masters & Cover Files Need One Home",
    franchise: "monday_wisdom",
    pillar: "artist_problems_solutions",
    objective: "education",
    audience: "Independent artists juggling WhatsApp file transfers",
    hook: "Compressed audio and missing artwork cost real opportunities.",
    mainMessage: "Keep uncompressed masters and clean 3000×3000 covers ready before press or playlist outreach.",
    suggestedCta: "Audit your release files",
    suggestedFormat: "ig_feed_4x5",
    recommendedFamily: "culture_editorial",
    recommendedArchetype: "manifesto_monograph",
  },
  {
    id: "idea_02",
    title: "3 Things to Send a Blog or Curator Alongside Your Link",
    franchise: "thursday_creative_file",
    pillar: "product_education",
    objective: "education",
    audience: "Artists pitching upcoming singles",
    hook: "A raw streaming link with no context rarely gets clicked twice.",
    mainMessage: "Include a concise song hook, clean cover art, and accurate artist bio every time.",
    suggestedCta: "Save this pitch checklist",
    suggestedFormat: "fb_feed_1x1",
    recommendedFamily: "future_technology",
    recommendedArchetype: "tech_blueprint",
  },
  {
    id: "idea_03",
    title: "Show One Unfinished Chorus Line You Are Proud Of",
    franchise: "tuesday_artist_calling",
    pillar: "artist_community",
    objective: "community",
    audience: "Songwriters and vocalists",
    hook: "Not every great lyric starts inside a finished mix.",
    mainMessage: "Invite honest lyric snippets in the comments to spark artist-to-artist respect.",
    suggestedCta: "Share one line",
    suggestedFormat: "whatsapp_status_9x16",
    recommendedFamily: "underground_raw",
    recommendedArchetype: "casting_call_ticket",
  },
  {
    id: "idea_04",
    title: "What Artist DNA Actually Changes Inside Your Workspace",
    franchise: "wednesday_inside_keedohub",
    pillar: "inside_keedohub",
    objective: "product_discovery",
    audience: "New artists onboarding onto KeedoHub",
    hook: "Fill Artist DNA once. Stop repeating your brief on every drop.",
    mainMessage: "Artist DNA powers visual palette, genre context, bios, and campaign kit consistency.",
    suggestedCta: "Explore Artist DNA",
    suggestedFormat: "ig_feed_4x5",
    recommendedFamily: "future_technology",
    recommendedArchetype: "product_interface_crop",
  },
  {
    id: "idea_05",
    title: "Consistency Over Overnight Spikes",
    franchise: "friday_spotlight",
    pillar: "founder_perspective",
    objective: "trust",
    audience: "Independent artists exhausted by hype cycles",
    hook: "Real audiences compound slowly when trust stays intact.",
    mainMessage: "Calm weekly execution beats sporadic bursts of burnout.",
    suggestedCta: "Build at your pace",
    suggestedFormat: "ig_feed_4x5",
    recommendedFamily: "cinematic_human",
    recommendedArchetype: "cinematic_frame",
  },
  {
    id: "idea_06",
    title: "Press Kits Are Not Only for Signed Artists",
    franchise: "monday_wisdom",
    pillar: "music_culture_industry",
    objective: "awareness",
    audience: "Emerging live performers and indie vocalists",
    hook: "Promoters decide in seconds whether you look ready to book.",
    mainMessage: "A clean bio, approved photos, and accessible links make you easier to say yes to.",
    suggestedCta: "Build your press kit",
    suggestedFormat: "ig_feed_4x5",
    recommendedFamily: "culture_editorial",
    recommendedArchetype: "magazine_cover",
  },
  {
    id: "idea_07",
    title: "Why WhatsApp Status Deserves Its Own Safe Layout",
    franchise: "thursday_creative_file",
    pillar: "creative_inspiration",
    objective: "education",
    audience: "Artists promoting music directly to fans on WhatsApp",
    hook: "Never hide your release date behind the reply bar.",
    mainMessage: "Keep mobile-first vertical promos cleanly centered inside unobstructed safe margins.",
    suggestedCta: "Preview 9:16 safe zones",
    suggestedFormat: "whatsapp_status_9x16",
    recommendedFamily: "experimental_play",
    recommendedArchetype: "experimental_diagonal",
  },
  {
    id: "idea_08",
    title: "How to Choose Your Next Single's Visual Accent Color",
    franchise: "wednesday_inside_keedohub",
    pillar: "creative_inspiration",
    objective: "product_discovery",
    audience: "Independent artists planning cover direction",
    hook: "One disciplined accent beats five competing neon colors.",
    mainMessage: "Start with neutral ground, structural contrast, and one intentional accent tied to the song mood.",
    suggestedCta: "Try theme controls",
    suggestedFormat: "fb_feed_1x1",
    recommendedFamily: "experimental_play",
    recommendedArchetype: "split_billboard_stack",
  },
  {
    id: "idea_09",
    title: "Real Progress: What We Focus On When Building Artist Tools",
    franchise: "friday_spotlight",
    pillar: "proof_progress",
    objective: "conversion",
    audience: "Artists evaluating KeedoHub",
    hook: "Fewer distractions. Stronger finished assets.",
    mainMessage: "Every KeedoHub update removes friction between finishing a song and presenting it professionally.",
    suggestedCta: "Explore KeedoHub",
    suggestedFormat: "general_landscape_16x9",
    recommendedFamily: "culture_editorial",
    recommendedArchetype: "vinyl_editorial_split",
  },
];

export const KH_MARKETING_ROADMAP_POSTURE = {
  phase1Status: "operational" as const,
  phase2Publishing: {
    status: "planned_not_connected" as const,
    note: "Phase 2 connects authorized Meta Graph APIs for Facebook Pages and Instagram Business accounts plus guided WhatsApp Status handoff. Personal-profile auto-publishing and silent WhatsApp Status posting are intentionally not promised.",
    capabilities: [
      "Facebook Pages API publishing (requires Meta App Review & OAuth)",
      "Instagram Business / Creator publishing (requires linked FB Page)",
      "WhatsApp Status mobile handoff export (no silent official Status API)",
      "Retry history, external post IDs & media spec validation",
    ],
  },
  phase3SearchAndGrowth: {
    status: "planned_not_connected" as const,
    note: "Phase 1 integrates the existing KeedoHub SEO audit, robots/sitemap generator, and route metadata editor. Google Search Console query performance, impressions, and attribution belong in Phase 3.",
    capabilities: [
      "Google Search Console OAuth connection & verified property sync",
      "Real search query clicks, impressions & indexed page monitoring",
      "Search-driven editorial briefs & internal link suggestions",
      "Website conversion attribution tied to real campaign URLs",
    ],
  },
};

/**
 * Deterministic demo-ready fallback generator used by Auto-Prepare Copy
 * when Gemini is unconfigured or unavailable. Produces polished, sharp
 * KeedoHub founder-voice social copy without ever failing or inventing fake metrics.
 */
export function buildAutoPreparedCopyFallback(
  item: MarketingContentItemRecord,
  seedOffset = 0
): {
  headline: string;
  hook: string;
  supportingCopy: string;
  caption: string;
  cta: string;
  hashtags: string[];
} {
  const topic = (item.title || "Your music career").replace(/\.$/, "").trim();
  const baseHook = (item.hook || "Built for independent artists.").trim();
  const baseMessage = (
    item.mainMessage ||
    "Stop scrambling across scattered folders and rushed graphics. Build your next release from one calm desk."
  ).trim();

  const variants: Array<{
    hook: string;
    cta: string;
    closing: string;
    tags: string[];
  }> = [
    {
      hook: "Real momentum is built on rhythm, not luck.",
      cta: "Explore KeedoHub",
      closing: "Your music deserves a rollout system as serious as the song itself.",
      tags: ["#KeedoHub", "#IndependentArtists", "#MusicCareer", "#MusicMarketing"],
    },
    {
      hook: "Most releases disappear in 48 hours. Here is why.",
      cta: "Plan Your Next Drop",
      closing: "Inside KeedoHub, identity, artwork, press kits, and rollout live in one place.",
      tags: ["#KeedoHub", "#NewMusic", "#ReleaseStrategy", "#ArtistOS"],
    },
    {
      hook: "A calm system beats last-minute chaos every time.",
      cta: "Start Free on KeedoHub",
      closing: "Give every song a clear visual story and a real home before drop day.",
      tags: ["#KeedoHub", "#MusicBusiness", "#CreativeDirection", "#IndieMusic"],
    },
    {
      hook: "Good songs need clear presentation to travel far.",
      cta: "See How It Works",
      closing: "Built for artists who treat their catalog like a long-term body of work.",
      tags: ["#KeedoHub", "#ArtistDevelopment", "#MusicRelease", "#AfricanMusic"],
    },
  ];

  const pick = variants[Math.abs(seedOffset) % variants.length];
  const caption = [
    `${pick.hook}`,
    "",
    `${topic}. ${baseMessage}`,
    "",
    `${pick.closing}`,
  ].join("\n");

  return {
    headline: item.headline || topic,
    hook: seedOffset % 2 === 0 ? pick.hook : baseHook,
    supportingCopy: baseMessage.length > 130 ? `${baseMessage.slice(0, 127)}...` : baseMessage,
    caption,
    cta: pick.cta,
    hashtags: Array.from(new Set([...(item.hashtags || []), ...pick.tags])).slice(0, 6),
  };
}

