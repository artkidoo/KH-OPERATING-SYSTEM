export type JournalPillar =
  | "all"
  | "artist_releases"
  | "nigeria_radar"
  | "global_radar"
  | "craft"
  | "opportunities"
  | "artist"
  | "brand"
  | "creative_intelligence";

export interface JournalArticle {
  id: string;
  slug: string;
  pillar: JournalPillar;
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
    tags: ["Artist Releases", "Release Strategy", "Music Marketing", "DSP Strategy"],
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
    excerpt:
      "A new wave of independent artists in Lagos is proving that major label backing is no longer a prerequisite for international touring and global streaming traction.",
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
    excerpt:
      "A comprehensive look at international streaming shifts, emerging direct-to-fan platforms, and the financial reality of global music distribution for independent creators.",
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
  },
  {
    id: "craft-1",
    slug: "direct-to-editor-dsp-pitching-playbook",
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
    excerpt:
      "Editorial curators read hundreds of pitches every day. Generic marketing claims get skipped. Specific sound palettes, cultural hooks, and planned promo budgets get placed.",
    content: [
      "When editors open Spotify for Artists or Apple Music for Artists, they scan for three specific pillars: sonic reference points (who does this sit next to?), cultural context (what subculture or mood does this serve?), and the artist's confirmed marketing commit.",
      "Writing 'this is my best song yet' guarantees your pitch is ignored. Editors want objective sonic anchors: 'combines Nigerian Alte rhythms with UK Garage basslines, tailored for late-night driving and chill electronic playlists.'",
      "With KeedoHub Studio, your Artist DNA and brand context inform every creative decision. Our production team ensures your metadata, genre tags, and pitch materials are professionally prepared for editorial consideration.",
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
    excerpt:
      "A curated roster of verified grants, international residency programmes, and sync showcase opportunities offering non-dilutive funding and career advancement.",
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
  },
];
