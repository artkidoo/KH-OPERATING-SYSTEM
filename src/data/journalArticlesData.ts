export type JournalPillar = "all" | "artist" | "brand" | "creative_intelligence";

export interface JournalArticle {
  id: string;
  slug: string;
  pillar: "artist" | "brand" | "creative_intelligence";
  pillarLabel: string;
  title: string;
  subtitle: string;
  readTime: string;
  publishedAt: string;
  thumbnailSvg: string;
  author: {
    name: string;
    role: string;
    initials: string;
  };
  tags: string[];
  excerpt: string;
  content: string[];
  takeaways: string[];
  ctaText: string;
  ctaAction: "artist_signup" | "brand_signup";
}

export const JOURNAL_ARTICLES: JournalArticle[] = [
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
    excerpt:
      "Most artists exhaust their energy, budget, and creative capacity on the 48 hours surrounding release day, leaving their master catalog stranded. Learn how to sequence Week 1 to 6 post-release assets.",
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
    excerpt:
      "Editorial curators read hundreds of pitches every day. Generic marketing claims get skipped. Specific sound palettes, cultural hooks, and planned promo budgets get placed.",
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
  },
  {
    id: "art-3",
    slug: "artist-operating-systems-vs-scattered-tools",
    pillar: "artist",
    pillarLabel: "Artist Career Operating System",
    title: "Beyond Scattered Links: Why Independent Artists Need an Operating System",
    subtitle: "When your Artist DNA, release timeline, cover artwork, and fan capture share one workspace, momentum compounds after drop day.",
    readTime: "7 min read",
    publishedAt: "September 2026",
    thumbnailSvg: "brand",
    author: {
      name: "Elena Rostova",
      role: "Artist Strategy Director",
      initials: "ER",
    },
    tags: ["Artist OS", "Release Architecture", "Audience Ownership", "Creative Direction"],
    excerpt:
      "Most independent artists juggle 7 disconnected tools: notes for lyrics, folders for masters, spreadsheets for press, and scattered DMs for visuals. Here is why unifying your Artist DNA transforms every rollout.",
    content: [
      "Disconnection is the silent momentum killer between music releases. Promo clips clash with cover artwork aesthetics; press bios go stale; and direct listener signups vanish into closed social algorithms.",
      "An Artist Career Operating Platform unifies Artist DNA (sonic positioning, visual mood, audience profile) with active Release Launch Rooms, Artwork Studio briefs, and direct Fan CRM.",
      "When you launch a single or EP inside KeedoHub, your cover art milestone, smart link hub, promo schedule, and press kit pull from one consistent source of truth.",
    ],
    takeaways: [
      "Eliminate fragmented folders in favor of ONE central Artist workspace.",
      "Anchor press kits, EPKs, and visual rollout kits to persistent Artist DNA.",
      "Capture direct email/SMS fans on every release page instead of renting algorithmic reach.",
      "Track career milestones continuously between single, EP, and album cycles.",
    ],
    ctaText: "Launch Your Artist Career Workspace",
    ctaAction: "artist_signup",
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
    excerpt:
      "Every generic ChatGPT prompt yields the same corporate jargon. How Keedohub's Creative Brain fuses DNA, upcoming deadlines, and existing catalog to output high-conviction creative direction.",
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
  },
];
