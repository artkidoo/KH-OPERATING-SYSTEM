import crypto from "node:crypto";
import zlib from "node:zlib";
import { db } from "../db";
import { runDomainMigrations } from "../db/migrations";
import type {
  BrandRoomAssetStatus,
  BrandRoomCategoryId,
  BrandRoomContactTreatmentId,
  BrandRoomFormatId,
  BrandRoomIllustrationId,
  BrandRoomLayoutId,
} from "../../src/types";

const DEV_SEED_ADMIN_EMAIL = "admin@keedohub.local";
const DEV_SEED_ARTIST_EMAIL = "artist@keedohub.local";
const DEV_SEED_BRAND_EMAIL = "brand@keedohub.local";

// CRC32 lookup for valid PNG chunk encoding
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const typeBuf = Buffer.from(type, "ascii");
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

/**
 * Generates a crisp, self-contained editorial geometric PNG data URI
 * without any external network dependencies.
 */
export function makeInlineArtworkPngDataUri(
  bgTop: [number, number, number],
  bgBottom: [number, number, number],
  accent: [number, number, number],
  size = 160
): string {
  const width = size;
  const height = size;
  const raw = Buffer.alloc((width * 4 + 1) * height);

  const cx = width * 0.52;
  const cy = height * 0.48;
  const outerR = width * 0.34;
  const innerR = width * 0.17;

  for (let y = 0; y < height; y += 1) {
    const rowStart = y * (width * 4 + 1);
    raw[rowStart] = 0; // filter type 0
    const ty = y / (height - 1);

    for (let x = 0; x < width; x += 1) {
      const px = rowStart + 1 + x * 4;
      let r = Math.round(bgTop[0] + (bgBottom[0] - bgTop[0]) * ty);
      let g = Math.round(bgTop[1] + (bgBottom[1] - bgTop[1]) * ty);
      let b = Math.round(bgTop[2] + (bgBottom[2] - bgTop[2]) * ty);

      if (x % 32 === 0 || y % 32 === 0) {
        r = Math.min(255, r + 8);
        g = Math.min(255, g + 8);
        b = Math.min(255, b + 10);
      }

      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (Math.abs(dist - outerR) < 2.2) {
        r = accent[0];
        g = accent[1];
        b = accent[2];
      } else if (dist < innerR) {
        const blend = 0.78 - (dist / innerR) * 0.35;
        r = Math.round(r * (1 - blend) + accent[0] * blend);
        g = Math.round(g * (1 - blend) + accent[1] * blend);
        b = Math.round(b * (1 - blend) + accent[2] * blend);
      }

      const margin = Math.round(width * 0.09);
      const onBox =
        ((x === margin || x === width - margin) && y >= margin && y <= height - margin) ||
        ((y === margin || y === height - margin) && x >= margin && x <= width - margin);
      if (onBox) {
        r = Math.min(255, r + 40);
        g = Math.min(255, g + 40);
        b = Math.min(255, b + 46);
      }

      raw[px] = r;
      raw[px + 1] = g;
      raw[px + 2] = b;
      raw[px + 3] = 255;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const compressed = zlib.deflateSync(raw);
  const pngBuffer = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", compressed),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);

  return `data:image/png;base64,${pngBuffer.toString("base64")}`;
}

export interface DevSeedSummary {
  seededAdmin: boolean;
  seededArtist: boolean;
  seededBrand: boolean;
  seededBrandRoomCollections: number;
  seededBrandRoomAssets: number;
  adminEmail: string;
  artistEmail: string;
  brandEmail: string;
}

interface SeedCollectionSpec {
  name: string;
  category: BrandRoomCategoryId;
  description: string;
  targetChannel: string;
}

interface SeedAssetSpec {
  collectionName: string;
  title: string;
  category: BrandRoomCategoryId;
  objective: string;
  targetAudience: string;
  topic: string;
  keyMessage: string;
  formatId: BrandRoomFormatId;
  layoutId: BrandRoomLayoutId;
  illustrationId: BrandRoomIllustrationId;
  contactTreatment: BrandRoomContactTreatmentId;
  paletteId: string;
  eyebrow: string;
  headline: string;
  subheadline: string;
  bodyCopy: string;
  ctaLabel: string;
  caption: string;
  hashtags: string[];
  altText: string;
  seriesTitle?: string;
  suggestedTiming?: string;
  scheduledDate?: string;
  status: BrandRoomAssetStatus;
  reviewNotes?: string;
  publishedPlatforms?: Array<{
    platform: string;
    status: "scheduled_manual" | "published_manual";
    scheduledFor?: string;
    publishedUrl?: string;
    notes: string;
  }>;
  exportFormats?: Array<"png" | "svg" | "pdf">;
}

const SEED_COLLECTIONS: SeedCollectionSpec[] = [
  {
    name: "KeedoHub Manifesto",
    category: "platform_awareness",
    description: "Core positioning visuals introducing KeedoHub as Creative Infrastructure for Artists and Businesses.",
    targetChannel: "Instagram, X & LinkedIn",
  },
  {
    name: "Creative Infrastructure Explained",
    category: "creative_education",
    description: "Visual architecture cards unpacking why serious creatives leave scattered folders behind.",
    targetChannel: "LinkedIn, X & Carousels",
  },
  {
    name: "The Artist Advantage",
    category: "artist_focused",
    description: "6-week release sequencing, cover direction, EPKs, and audio vault discipline built for artists.",
    targetChannel: "Instagram Feed, Reels & TikTok",
  },
  {
    name: "Brand Growth Studio",
    category: "brand_focused",
    description: "Persistent Brand DNA, campaign positioning, proposals, and company profiles for founders.",
    targetChannel: "LinkedIn, Facebook & X",
  },
  {
    name: "Creative Operations",
    category: "showcase_portfolio",
    description: "Structured studio stages showing how KeedoHub moves briefs cleanly from intake to signed-off vault.",
    targetChannel: "Instagram, LinkedIn & Web",
  },
  {
    name: "Inside KeedoHub",
    category: "feature_launch",
    description: "Product spotlights showcasing Creative Brain memory, Brand Radar, Audio QA, and Documents Hub.",
    targetChannel: "X, Web & YouTube",
  },
  {
    name: "Membership Worth Exploring",
    category: "membership_promotion",
    description: "Transparent OS plans paired with on-demand studio quotes—designed for sustainable creative velocity.",
    targetChannel: "Instagram Carousel, Stories & X",
  },
  {
    name: "Creative Resources Spotlight",
    category: "product_announcement",
    description: "Managed cover kits, press dossiers, sound mastering packages, and brand identity resource packs.",
    targetChannel: "Instagram, Facebook & Direct Response",
  },
  {
    name: "African Creative Futures",
    category: "community_engagement",
    description: "Celebrating Lagos and global African creative leadership with modernist art direction.",
    targetChannel: "Instagram, Stories & X",
  },
  {
    name: "Artist Development",
    category: "artist_focused",
    description: "Practical rollouts, DSP pitch readiness, visual coherence, and catalog preservation playbooks.",
    targetChannel: "Instagram Stories, TikTok & Reels",
  },
  {
    name: "Business Creativity",
    category: "brand_focused",
    description: "Converting Brand Core memory into cohesive launch campaigns and consistent executive materials.",
    targetChannel: "LinkedIn, Blog & Print",
  },
  {
    name: "From Brief to Delivery",
    category: "behind_the_scenes",
    description: "Transparent behind-the-scenes proof of how producers, QC checklists, and review rooms operate.",
    targetChannel: "YouTube, Instagram Stories & A4 Print",
  },
  {
    name: "The Creative Department",
    category: "thought_leadership",
    description: "Editorial essays on acting like an integrated creative department instead of a scramble.",
    targetChannel: "LinkedIn, X & Editorial Blog",
  },
  {
    name: "Studio Notes & Craft",
    category: "creative_inspiration",
    description: "Concise studio truths on taste, sonic headroom, typographic clarity, and creative consistency.",
    targetChannel: "Instagram & Carousel Decks",
  },
  {
    name: "KeedoHub Explainers",
    category: "creative_education",
    description: "Step-by-step diagram explainers breaking down Artist OS, Brand OS, and Client Review Room.",
    targetChannel: "LinkedIn, X & Web Banners",
  },
  {
    name: "Seasonal Editions",
    category: "seasonal_content",
    description: "Timely cultural drops, quarterly audit posters, and holiday studio deadline reminders.",
    targetChannel: "Instagram Stories, WhatsApp & A4 Print",
  },
];

const SEED_ASSETS: SeedAssetSpec[] = [
  // 1. KeedoHub Manifesto (3)
  {
    collectionName: "KeedoHub Manifesto",
    title: "Creative Infrastructure Flagship Card",
    category: "platform_awareness",
    objective: "Establish KeedoHub positioning as Creative Infrastructure",
    targetAudience: "Artists & Businesses",
    topic: "Creative Infrastructure for Serious Execution",
    keyMessage: "DNA, releases, brand systems, and managed studio production unified in one operating room.",
    formatId: "ig_feed",
    layoutId: "illustrated_story",
    illustrationId: "membership_ecosystem",
    contactTreatment: "signature",
    paletteId: "keedo_crimson_obsidian",
    eyebrow: "KEEDOHUB · CREATIVE INFRASTRUCTURE",
    headline: "One Operating Hub for Sound, Brand & Delivery.",
    subheadline: "Replace scattered folders and ad-hoc chats with persistent creative workflows.",
    bodyCopy: "Dedicated environments for Recording Artists and Modern Businesses backed by studio QC.",
    ctaLabel: "Explore KeedoHub",
    caption: "Great work breaks down when briefs, files, and strategy live across eight scattered tabs.\n\nKeedoHub unifies Artist OS, Brand OS, and studio delivery inside one system.",
    hashtags: ["#KeedoHub", "#CreativeInfrastructure", "#CreativeOS"],
    altText: "Illustrated KeedoHub Manifesto square artboard with resource ecosystem diagram",
    seriesTitle: "Why Creative Support Matters",
    suggestedTiming: "Tuesday · 11:00 WAT",
    scheduledDate: "2026-12-08",
    status: "approved",
    publishedPlatforms: [
      {
        platform: "Instagram",
        status: "published_manual",
        notes: "Pinned flagship brand positioning visual.",
      },
    ],
    exportFormats: ["png", "svg"],
  },
  {
    collectionName: "KeedoHub Manifesto",
    title: "Dual OS Separation Blueprint",
    category: "platform_awareness",
    objective: "Clarify isolation between Artist OS and Brand OS",
    targetAudience: "Creators & Founders",
    topic: "Artist OS + Brand OS Architecture",
    keyMessage: "Dedicated workspaces built specifically for music releases or brand operations.",
    formatId: "linkedin_post",
    layoutId: "split_showcase",
    illustrationId: "brand_identity_architecture",
    contactTreatment: "cta_footer",
    paletteId: "keedo_cobalt_brand",
    eyebrow: "DUAL WORKSPACE ARCHITECTURE",
    headline: "Dedicated Tools for Artists and Modern Brands.",
    subheadline: "Artist OS manages drops, EPKs & masters. Brand OS powers DNA, offers & launch moments.",
    bodyCopy: "Built without squeezing creative work into generic spreadsheet software.",
    ctaLabel: "Choose Your Workspace",
    caption: "Two creative worlds deserve purpose-built infrastructure.\n\nStart in Artist OS or Brand OS inside KeedoHub.",
    hashtags: ["#KeedoHub", "#ArtistOS", "#BrandOS"],
    altText: "Cobalt asymmetric split showcase illustrating Brand and Artist systems",
    seriesTitle: "KeedoHub Explained",
    suggestedTiming: "Wednesday · 10:00 WAT",
    scheduledDate: "2026-12-09",
    status: "approved",
    exportFormats: ["png"],
  },
  {
    collectionName: "KeedoHub Manifesto",
    title: "Systems Protect Taste Poster",
    category: "creative_inspiration",
    objective: "Drive saves with crisp manifesto card",
    targetAudience: "Creative Directors & Artists",
    topic: "Systems Protect Taste Under Deadline",
    keyMessage: "Operational clarity keeps your creative direction consistent under release pressure.",
    formatId: "ig_carousel",
    layoutId: "monolith_quote",
    illustrationId: "abstract_editorial_sculpture",
    contactTreatment: "signature",
    paletteId: "keedo_warm_bone",
    eyebrow: "STUDIO PRINCIPLE 01",
    headline: "Systems Are What Protect Taste When Deadlines Hit.",
    subheadline: "Chaos forces rushed choices. Clear structure gives your art space to stay sharp.",
    bodyCopy: "Organize every brief, draft, and deliverable before crunch week arrives.",
    ctaLabel: "Build Better Systems",
    caption: "Save this reminder for your next launch sprint.",
    hashtags: ["#KeedoHub", "#CreativeDiscipline", "#StudioCraft"],
    altText: "Warm bone monolith editorial manifesto with Constructivist sculpture illustration",
    seriesTitle: "Brand Consistency Notes",
    suggestedTiming: "Thursday · 15:00 WAT",
    scheduledDate: "2026-12-10",
    status: "approved",
  },

  // 2. Creative Infrastructure Explained (2)
  {
    collectionName: "Creative Infrastructure Explained",
    title: "Beyond Scattered Folders Diagram",
    category: "creative_education",
    objective: "Educate audience on integrated Creative Operations",
    targetAudience: "All Audiences",
    topic: "Brief-to-Vault Continuity",
    keyMessage: "Move from idea to brief, studio craft, QC review, and permanent asset vault cleanly.",
    formatId: "editorial_cover",
    layoutId: "diagram_explainer",
    illustrationId: "creative_ops_pipeline",
    contactTreatment: "minimal_footer",
    paletteId: "keedo_crimson_obsidian",
    eyebrow: "WORKFLOW DIAGRAM",
    headline: "From First Brief to Approved Vault Without Lost Files.",
    subheadline: "Every step—intake, studio production, internal QC, and client review—stays linked.",
    bodyCopy: "Zero broken links or buried email attachments.",
    ctaLabel: "See How It Works",
    caption: "Structured creative delivery means every team member sees the same approved master.",
    hashtags: ["#KeedoHub", "#CreativeOperations", "#WorkflowClarity"],
    altText: "Diagram explainer illustrating the 4-stage KeedoHub production pipeline",
    seriesTitle: "KeedoHub Explained",
    suggestedTiming: "Tuesday · 12:00 WAT",
    scheduledDate: "2026-12-11",
    status: "approved",
  },
  {
    collectionName: "Creative Infrastructure Explained",
    title: "Why Creative Support Beats Solo Burnout",
    category: "creative_education",
    objective: "Explain operational leverage for independent teams",
    targetAudience: "Artists & Small Businesses",
    topic: "Creative Infrastructure as Leverage",
    keyMessage: "Ship consistent campaigns without assembling a full-time agency from scratch.",
    formatId: "facebook_post",
    layoutId: "illustrated_story",
    illustrationId: "community_creative_circle",
    contactTreatment: "whatsapp_response",
    paletteId: "keedo_emerald_studio",
    eyebrow: "CREATIVE SUPPORT MODEL",
    headline: "Consistent Output Without Burning Out Your Core Vision.",
    subheadline: "Combine workspace planning tools with real studio production when campaigns count.",
    bodyCopy: "Direct WhatsApp studio desk & transparent per-brief execution.",
    ctaLabel: "Message Studio Desk",
    caption: "Serious creativity deserves real infrastructure behind it.\n\nMessage KeedoHub via WhatsApp +234-810-446-5924 to plan your next project.",
    hashtags: ["#KeedoHub", "#CreativeSupport", "#LagosCreatives"],
    altText: "Emerald landscape post with Creator Collective vector illustration",
    seriesTitle: "Inside the Creative Department",
    suggestedTiming: "Friday · 14:00 WAT",
    scheduledDate: "2026-12-12",
    status: "approved",
  },

  // 3. The Artist Advantage (3)
  {
    collectionName: "The Artist Advantage",
    title: "6-Week Release Horizon Visual",
    category: "artist_focused",
    objective: "Attract artists prepping upcoming singles and EPs",
    targetAudience: "Recording Artists & Managers",
    topic: "6-Week Post-Release Momentum",
    keyMessage: "Plan pre-save, visual hooks, DSP pitch, and post-drop momentum in one sequence.",
    formatId: "ig_feed",
    layoutId: "kinetic_poster",
    illustrationId: "release_rollout_stages",
    contactTreatment: "cta_footer",
    paletteId: "keedo_crimson_obsidian",
    eyebrow: "ARTIST OS // RELEASE ENGINE",
    headline: "Release Friday Is Minute Zero, Not the Finish Line.",
    subheadline: "Map cover art, teasers, editorial pitches, and 6-week sustain drops in Artist OS.",
    bodyCopy: "Stay cohesive from lead teaser to remix campaign.",
    ctaLabel: "Launch Artist OS",
    caption: "Stop dropping songs into silence.\n\nBuild your full 6-week rollout arc inside KeedoHub Artist OS.",
    hashtags: ["#KeedoHub", "#ArtistOS", "#MusicRollout"],
    altText: "Kinetic crimson square visual with 6-week release rollout chart illustration",
    seriesTitle: "Artist Growth Formula",
    suggestedTiming: "Monday · 18:00 WAT",
    scheduledDate: "2026-12-13",
    status: "approved",
    publishedPlatforms: [
      {
        platform: "Instagram",
        status: "published_manual",
        notes: "High-saving artist rollout square.",
      },
    ],
    exportFormats: ["png", "svg"],
  },
  {
    collectionName: "The Artist Advantage",
    title: "Artist Studio Session Portrait",
    category: "artist_focused",
    objective: "Highlight end-to-end artist visual & sonic support",
    targetAudience: "Independent Musicians",
    topic: "Studio-Grade Packaging for Every Track",
    keyMessage: "Great records deserve matching covers, EPKs, and visual continuity.",
    formatId: "ig_reel_cover",
    layoutId: "illustrated_story",
    illustrationId: "artist_studio_session",
    contactTreatment: "none",
    paletteId: "keedo_onyx_gold",
    eyebrow: "ARTIST GROWTH",
    headline: "Match Your Visual Identity to the Sound You Crafted.",
    subheadline: "Covers, canvas frames, and press dossiers designed around your Artist DNA.",
    bodyCopy: "Keep your sonic mood unbroken across DSPs and social feeds.",
    ctaLabel: "Open Artist Studio",
    caption: "Your track sounded elite in the studio. Make sure it looks the same everywhere listeners discover it.",
    hashtags: ["#KeedoHub", "#ArtistBranding", "#ReleaseReady"],
    altText: "Onyx gold vertical Reels cover featuring illustrated recording studio console",
    seriesTitle: "Artist Growth Formula",
    suggestedTiming: "Wednesday · 19:00 WAT",
    scheduledDate: "2026-12-14",
    status: "approved",
  },
  {
    collectionName: "The Artist Advantage",
    title: "Private Master Audio Vault Story",
    category: "artist_focused",
    objective: "Promote zero-leak versioned master audio storage",
    targetAudience: "Artists & Mixing Engineers",
    topic: "Secure Pre-Release Master Storage",
    keyMessage: "Stream versioned WAV/FLAC passes privately with your team before release day.",
    formatId: "tiktok_cover",
    layoutId: "brutalist_typo",
    illustrationId: "audio_mastering_waveform",
    contactTreatment: "minimal_footer",
    paletteId: "keedo_crimson_obsidian",
    eyebrow: "AUDIO VAULT",
    headline: "Keep Unreleased Masters Out of Expiring Drive Links.",
    subheadline: "Signed private audio playback paired with -14 LUFS readiness tracking.",
    bodyCopy: "Attach approved masters cleanly to each release cycle.",
    ctaLabel: "Secure Your Catalog",
    caption: "Version 3 Final_FINAL doesn't belong in messy chat threads.",
    hashtags: ["#KeedoHub", "#AudioVault", "#MasteringCraft"],
    altText: "Vertical brutalist card with LUFS dial and waveform vector illustration",
    seriesTitle: "Studio Sound & Craft",
    suggestedTiming: "Friday · 17:00 WAT",
    scheduledDate: "2026-12-15",
    status: "in_review",
  },

  // 4. Brand Growth Studio (3)
  {
    collectionName: "Brand Growth Studio",
    title: "Brand DNA Executive Card",
    category: "brand_focused",
    objective: "Acquire founders and modern business brands",
    targetAudience: "Founders & Brand Leads",
    topic: "Persistent Brand Architecture",
    keyMessage: "Connect your positioning, core offers, and outward documents into one living system.",
    formatId: "linkedin_post",
    layoutId: "illustrated_story",
    illustrationId: "brand_identity_architecture",
    contactTreatment: "contact_panel",
    paletteId: "keedo_cobalt_brand",
    eyebrow: "KEEDOHUB BRAND OS",
    headline: "Keep Positioning, Offers & Visual Systems Synchronized.",
    subheadline: "No stale decks or inconsistent client proposals across teams.",
    bodyCopy: "Structured workspace + direct studio execution from Lagos to global partners.",
    ctaLabel: "Open Brand Workspace",
    caption: "Fragmented files create fragmented customer trust.\n\nUnify your Brand DNA inside KeedoHub Brand OS.",
    hashtags: ["#KeedoHub", "#BrandOS", "#BrandArchitecture"],
    altText: "Cobalt LinkedIn card with Brand Identity System drafting illustration",
    seriesTitle: "Brand Growth Architecture",
    suggestedTiming: "Tuesday · 09:30 WAT",
    scheduledDate: "2026-12-16",
    status: "approved",
    exportFormats: ["png", "pdf"],
  },
  {
    collectionName: "Brand Growth Studio",
    title: "Brand Moments & Launch Radar",
    category: "brand_focused",
    objective: "Show proactive campaign timing for growing companies",
    targetAudience: "SaaS & Consumer Brands",
    topic: "Never Miss a Key Launch Window",
    keyMessage: "Plan flagship product launches and seasonal offers weeks before publication day.",
    formatId: "x_post",
    layoutId: "diagram_explainer",
    illustrationId: "release_rollout_stages",
    contactTreatment: "cta_footer",
    paletteId: "keedo_pure_monochrome",
    eyebrow: "BRAND RADAR",
    headline: "Turn Calendar Opportunities Into Finished Campaigns.",
    subheadline: "Schedule moments early so design briefs and copy finish ahead of launch week.",
    bodyCopy: "Real operational planning built inside Brand OS.",
    ctaLabel: "Plan Brand Moments",
    caption: "Plan major campaigns 6 weeks out—not 6 hours before publish.",
    hashtags: ["#KeedoHub", "#CampaignPlanning", "#BrandGrowth"],
    altText: "Monochrome X visual showcasing stepped launch timeline illustration",
    seriesTitle: "Brand Growth Architecture",
    suggestedTiming: "Thursday · 11:00 WAT",
    scheduledDate: "2026-12-17",
    status: "approved",
  },
  {
    collectionName: "Brand Growth Studio",
    title: "Business Visual Audit Offer",
    category: "promotional_offer",
    objective: "Drive direct inquiries for business visual refreshes",
    targetAudience: "Growing SMEs & Studios",
    topic: "Cohesive Identity & Marketing Kits",
    keyMessage: "Upgrade your outward visual presence cleanly through Brand Studio.",
    formatId: "ig_feed",
    layoutId: "spotlight_metric",
    illustrationId: "brand_identity_architecture",
    contactTreatment: "whatsapp_response",
    paletteId: "keedo_warm_bone",
    eyebrow: "DIRECT STUDIO INQUIRY",
    headline: "Refresh Your Brand Visuals Without Agency Retainer Drag.",
    subheadline: "Commission brand marks, company profiles, and launch creatives on demand.",
    bodyCopy: "Clear scope, direct studio communication, verified delivery.",
    ctaLabel: "Chat Studio Desk",
    caption: "Ready for cleaner business materials? Message KeedoHub Studio on WhatsApp +234-810-446-5924.",
    hashtags: ["#KeedoHub", "#BusinessDesign", "#BrandRefresh"],
    altText: "Warm bone square direct-response card with WhatsApp response box",
    seriesTitle: "Campaigns & Launch Moments",
    suggestedTiming: "Saturday · 12:00 WAT",
    scheduledDate: "2026-12-18",
    status: "approved",
  },

  // 5. Creative Operations (2)
  {
    collectionName: "Creative Operations",
    title: "From Brief to Approved Deliverable",
    category: "showcase_portfolio",
    objective: "Showcase structured creative project governance",
    targetAudience: "Founders & Artist Managers",
    topic: "Managed Brief-to-Delivery Loops",
    keyMessage: "Track briefs, active quotes, producer progress, and revisions cleanly.",
    formatId: "ig_carousel",
    layoutId: "collage_poster",
    illustrationId: "creative_ops_pipeline",
    contactTreatment: "minimal_footer",
    paletteId: "keedo_crimson_obsidian",
    eyebrow: "CREATIVE OPERATIONS",
    headline: "One Transparent Track From Creative Brief to Vault.",
    subheadline: "No lost scope messages, mystery deadlines, or misplaced final exports.",
    bodyCopy: "Inspect v1 proofs, comment directly, and approve final masters.",
    ctaLabel: "Try Studio Pipeline",
    caption: "Good creative work needs predictable execution behind it.",
    hashtags: ["#KeedoHub", "#CreativeOps", "#ProjectDelivery"],
    altText: "Graphic collage poster displaying the 4-step Brief-to-Vault illustration",
    seriesTitle: "Brief to Delivery",
    suggestedTiming: "Monday · 10:00 WAT",
    scheduledDate: "2026-12-19",
    status: "approved",
  },
  {
    collectionName: "Creative Operations",
    title: "Client Review Room Sign-Off",
    category: "showcase_portfolio",
    objective: "Highlight revision discipline inside Client Review",
    targetAudience: "Decision Makers & Teams",
    topic: "Clean Proof Review",
    keyMessage: "Approve deliverables or log precise revision notes without hunting email chains.",
    formatId: "ig_story",
    layoutId: "swiss_editorial",
    illustrationId: "creative_ops_pipeline",
    contactTreatment: "end_card",
    paletteId: "keedo_cobalt_brand",
    eyebrow: "REVIEW GOVERNANCE",
    headline: "Approve Proofs or Request Targeted Revisions Calmly.",
    subheadline: "Every proof pass and decision timestamp stays indexed to your project.",
    bodyCopy: "Zero ambiguity on what is final and ready to ship.",
    ctaLabel: "Open Review Room",
    caption: "Version 1 -> targeted revision -> signed-off master. All inside one thread.",
    hashtags: ["#KeedoHub", "#DesignReview", "#CreativeTeams"],
    altText: "Cobalt 9:16 vertical story with pipeline illustration and campaign end card",
    seriesTitle: "Brief to Delivery",
    suggestedTiming: "Tuesday · 16:00 WAT",
    scheduledDate: "2026-12-20",
    status: "approved",
  },

  // 6. Inside KeedoHub (2)
  {
    collectionName: "Inside KeedoHub",
    title: "Creative Brain Memory Graph",
    category: "feature_launch",
    objective: "Showcase persistent Creative Brain feature",
    targetAudience: "All Audiences",
    topic: "Context Over Blank Prompts",
    keyMessage: "Store your Artist DNA, Brand Core, and pinned rules so guidance stays anchored.",
    formatId: "x_post",
    layoutId: "split_showcase",
    illustrationId: "creative_brain_network",
    contactTreatment: "signature",
    paletteId: "keedo_crimson_obsidian",
    eyebrow: "FEATURE // CREATIVE BRAIN",
    headline: "Teach Your Operating System Your Exact Identity Once.",
    subheadline: "Pin strategic rules and block off-brand language automatically across campaigns.",
    bodyCopy: "Memory-backed guidance grounded in your live workspace.",
    ctaLabel: "Explore Creative Brain",
    caption: "Blank prompts forget your taste on every refresh. Persistent memory compounds over time.",
    hashtags: ["#KeedoHub", "#CreativeBrain", "#BrandMemory"],
    altText: "Crimson obsidian split X card illustrating persistent Creative Brain nodes",
    seriesTitle: "Creative Intelligence & Memory",
    suggestedTiming: "Wednesday · 14:00 WAT",
    scheduledDate: "2026-12-21",
    status: "approved",
  },
  {
    collectionName: "Inside KeedoHub",
    title: "Documents Studio Launch Banner",
    category: "feature_launch",
    objective: "Highlight structured business & artist document generators",
    targetAudience: "Managers & Businesses",
    topic: "On-Brand Documents Without Formatting Tax",
    keyMessage: "Draft company profiles, split sheets, and creative briefs directly from workspace data.",
    formatId: "og_banner",
    layoutId: "product_release_grid",
    illustrationId: "brand_identity_architecture",
    contactTreatment: "cta_footer",
    paletteId: "keedo_warm_bone",
    eyebrow: "FEATURE // DOCUMENTS HUB",
    headline: "Company Profiles, Split Sheets & Briefs Ready to Share.",
    subheadline: "Generate structured documents anchored to your real identity and approved assets.",
    bodyCopy: "Built right alongside your asset library.",
    ctaLabel: "Open Documents",
    caption: "Every document leaves your workspace wearing verified identity details.",
    hashtags: ["#KeedoHub", "#DocumentsHub", "#BusinessOps"],
    altText: "Warm bone product explainer OpenGraph banner with identity illustration",
    seriesTitle: "KeedoHub Explained",
    suggestedTiming: "Thursday · 13:00 WAT",
    scheduledDate: "2026-12-22",
    status: "approved",
  },

  // 7. Membership Worth Exploring (2)
  {
    collectionName: "Membership Worth Exploring",
    title: "Free OS to Pro Velocity Tier",
    category: "membership_promotion",
    objective: "Drive free-to-Pro workspace upgrades cleanly",
    targetAudience: "Active Free Workspaces",
    topic: "Artist Pro & Brand Pro Plans",
    keyMessage: "Start free to organize DNA and plans; upgrade when storage and velocity grow.",
    formatId: "ig_feed",
    layoutId: "product_release_grid",
    illustrationId: "membership_ecosystem",
    contactTreatment: "contact_panel",
    paletteId: "keedo_onyx_gold",
    eyebrow: "MEMBERSHIP VALUE",
    headline: "Start Your Operating Workspace Free. Scale Into Pro.",
    subheadline: "Expanded vault quotas, deeper Creative Memory, and priority producer turnaround.",
    bodyCopy: "Artist OS and Brand OS plans built for real growth stages.",
    ctaLabel: "Compare Plans",
    caption: "Predictable OS tiers + transparent per-brief studio production.",
    hashtags: ["#KeedoHub", "#Membership", "#CreativeGrowth"],
    altText: "Deep Onyx Gold square product sheet showcasing membership ecosystem",
    seriesTitle: "Membership Worth Exploring",
    suggestedTiming: "Friday · 11:00 WAT",
    scheduledDate: "2026-12-23",
    status: "approved",
  },
  {
    collectionName: "Membership Worth Exploring",
    title: "On-Demand Studio + OS Combo",
    category: "membership_promotion",
    objective: "Clarify hybrid workspace + studio model",
    targetAudience: "Businesses & Independent Artists",
    topic: "No Bloated Retainer Contracts",
    keyMessage: "Keep daily creative clarity inside your workspace while tapping studio craft per brief.",
    formatId: "x_post",
    layoutId: "illustrated_story",
    illustrationId: "community_creative_circle",
    contactTreatment: "whatsapp_response",
    paletteId: "keedo_crimson_obsidian",
    eyebrow: "HYBRID STUDIO MODEL",
    headline: "Daily Workspace Clarity Plus On-Demand Studio Craft.",
    subheadline: "Order single covers, EPKs, or full brand kits strictly when campaigns need craft.",
    bodyCopy: "Verified WhatsApp & email studio coordination.",
    ctaLabel: "Explore Membership",
    caption: "No bloated agency lock-ins. Just clear tools and reliable studio execution.",
    hashtags: ["#KeedoHub", "#StudioCraft", "#TransparentPricing"],
    altText: "Crimson obsidian X card featuring Creator Collective illustration and WhatsApp panel",
    seriesTitle: "Membership Worth Exploring",
    suggestedTiming: "Monday · 12:00 WAT",
    scheduledDate: "2026-12-24",
    status: "in_review",
  },

  // 8. Creative Resources Spotlight (2)
  {
    collectionName: "Creative Resources Spotlight",
    title: "Release Packaging & Cover Kit",
    category: "product_announcement",
    objective: "Promote flagship cover design & DSP packaging service",
    targetAudience: "Artists & Record Labels",
    topic: "3000px Cover + Social Rollout Kit",
    keyMessage: "Artwork built intentionally for streaming thumbnails and social amplification.",
    formatId: "ig_carousel",
    layoutId: "collage_poster",
    illustrationId: "artist_studio_session",
    contactTreatment: "cta_footer",
    paletteId: "keedo_crimson_obsidian",
    eyebrow: "CREATIVE RESOURCE // ARTWORK",
    headline: "Cover Systems Engineered to Command Small Screens.",
    subheadline: "Receive primary 3000px RGB masters paired with matching vertical teaser cuts.",
    bodyCopy: "Commission directly inside KeedoHub Request Center.",
    ctaLabel: "Order Cover Kit",
    caption: "Strong cover typography reads clearly even at 64px on streaming playlists.",
    hashtags: ["#KeedoHub", "#CoverArt", "#ReleasePackaging"],
    altText: "Graphic collage carousel frame featuring artist console & vinyl illustration",
    seriesTitle: "Artist Growth Formula",
    suggestedTiming: "Tuesday · 17:00 WAT",
    scheduledDate: "2026-12-25",
    status: "approved",
  },
  {
    collectionName: "Creative Resources Spotlight",
    title: "Brand Identity & Guidelines Resource",
    category: "product_announcement",
    objective: "Spotlight Brand Identity System resource package",
    targetAudience: "Startups & Growing Companies",
    topic: "Complete Vector Identity Packs",
    keyMessage: "Move beyond single PNG logos into scalable color systems, type rules, and decks.",
    formatId: "print_flyer",
    layoutId: "manifesto_column",
    illustrationId: "brand_identity_architecture",
    contactTreatment: "contact_panel",
    paletteId: "keedo_cobalt_brand",
    eyebrow: "RESOURCE BRIEF // BRAND KIT",
    headline: "From Single Logo Mark to Complete Visual System.",
    subheadline: "Vector logomarks, color architecture, typography guidelines, and executive one-sheets.",
    bodyCopy: "Crafted around your Brand Core so every new touchpoint matches automatically.",
    ctaLabel: "Commission Brand Kit",
    caption: "Printable overview of KeedoHub's Brand Identity System resource pack.",
    hashtags: ["#KeedoHub", "#BrandIdentity", "#DesignSystems"],
    altText: "Cobalt A4 print flyer detailing Brand Identity System resource pack",
    seriesTitle: "Creative Tip of the Week",
    suggestedTiming: "Wednesday · 11:00 WAT",
    scheduledDate: "2026-12-26",
    status: "approved",
    exportFormats: ["pdf"],
  },

  // 9. African Creative Futures (2)
  {
    collectionName: "African Creative Futures",
    title: "Built in Lagos for Global Creatives",
    category: "community_engagement",
    objective: "Celebrate African creative infrastructure and cultural leadership",
    targetAudience: "African Artists, Founders & Diaspora",
    topic: "Lagos to Global Creative Infrastructure",
    keyMessage: "Modern creative infrastructure engineered from Lagos to serve creators everywhere.",
    formatId: "ig_feed",
    layoutId: "illustrated_story",
    illustrationId: "african_creative_futures",
    contactTreatment: "website_strip",
    paletteId: "keedo_crimson_obsidian",
    eyebrow: "AFRICAN CREATIVE FUTURES",
    headline: "Built in Lagos. Engineered for Global Creative Careers.",
    subheadline: "Equipping African music artists and modern brands with enduring operational tools.",
    bodyCopy: "Creative energy thrives when backed by dependable systems.",
    ctaLabel: "Join KeedoHub",
    caption: "From Lagos studios to global stages—talent moves further with disciplined infrastructure.",
    hashtags: ["#KeedoHub", "#AfricanCreatives", "#LagosNigeria"],
    altText: "Square artwork featuring solar horizon & modernist Lagos monolith illustration",
    seriesTitle: "African Creative Futures",
    suggestedTiming: "Friday · 15:00 WAT",
    scheduledDate: "2026-12-27",
    status: "approved",
  },
  {
    collectionName: "African Creative Futures",
    title: "Collective Momentum Story",
    category: "community_engagement",
    objective: "Spark community bookmarking and shares",
    targetAudience: "Artists, Designers & Founders",
    topic: "Shared Excellence Across Disciplines",
    keyMessage: "When sound, visual direction, and business clarity align, independent teams punch above weight.",
    formatId: "ig_story",
    layoutId: "monolith_quote",
    illustrationId: "community_creative_circle",
    contactTreatment: "signature",
    paletteId: "keedo_warm_bone",
    eyebrow: "COMMUNITY // LAGOS & BEYOND",
    headline: "Independent Creatives Deserve Infrastructure Built Like a Studio.",
    subheadline: "Artists, strategists, producers, and founders shipping cohesive work every week.",
    bodyCopy: "Discover KeedoHub workspaces.",
    ctaLabel: "Start Free Workspace",
    caption: "Building creative independence without compromising presentation or execution.",
    hashtags: ["#KeedoHub", "#IndependentCreatives", "#Community"],
    altText: "Warm bone story card with collaborating creative silhouettes illustration",
    seriesTitle: "African Creative Futures",
    suggestedTiming: "Saturday · 16:00 WAT",
    scheduledDate: "2026-12-28",
    status: "approved",
  },

  // 10. Artist Development (2)
  {
    collectionName: "Artist Development",
    title: "21-Day DSP Pitch Checklist",
    category: "artist_focused",
    objective: "Teach practical DSP timeline discipline",
    targetAudience: "Independent Recording Artists",
    topic: "Pre-Release Metadata & Pitch Readiness",
    keyMessage: "Lock audio, credits, visual kit, and editorial narrative 21 days before drop.",
    formatId: "ig_carousel",
    layoutId: "diagram_explainer",
    illustrationId: "release_rollout_stages",
    contactTreatment: "minimal_footer",
    paletteId: "keedo_emerald_studio",
    eyebrow: "CREATIVE TIP OF THE WEEK",
    headline: "21 Days Early Separates Rushed Drops From Real Rollouts.",
    subheadline: "Finish mixes, credits, cover art, and pitch story before distributor deadlines.",
    bodyCopy: "Follow Release Checklist inside KeedoHub Artist OS.",
    ctaLabel: "Open Release Checklist",
    caption: "Quick Tuesday tip: stop rushing pitch forms two days before Friday.",
    hashtags: ["#KeedoHub", "#ArtistDevelopment", "#ReleaseTips"],
    altText: "Emerald carousel slide displaying stepped rollout milestones diagram",
    seriesTitle: "Creative Tip of the Week",
    suggestedTiming: "Thursday · 13:00 WAT",
    scheduledDate: "2026-12-29",
    status: "approved",
  },
  {
    collectionName: "Artist Development",
    title: "Visual Worldbuilding Consistency Note",
    category: "artist_focused",
    objective: "Reinforce sonic-visual identity alignment",
    targetAudience: "Artists & Visual Directors",
    topic: "Cohesive Era Aesthetics",
    keyMessage: "One consistent typography and palette across singles makes your catalog unmistakable.",
    formatId: "ig_reel_cover",
    layoutId: "kinetic_poster",
    illustrationId: "artist_studio_session",
    contactTreatment: "none",
    paletteId: "keedo_crimson_obsidian",
    eyebrow: "ERA ART DIRECTION",
    headline: "Make Every Single Feel Like One Intentional Chapter.",
    subheadline: "Anchor covers, lyric clips, and press visuals directly inside your Artist DNA.",
    bodyCopy: "Consistency compounds listener memory release after release.",
    ctaLabel: "Define Artist DNA",
    caption: "Don't reinvent your visual personality every four weeks.",
    hashtags: ["#KeedoHub", "#ArtistDNA", "#VisualIdentity"],
    altText: "Vertical Reels cover with artist console and vinyl groove illustration",
    seriesTitle: "Artist Growth Formula",
    suggestedTiming: "Monday · 19:00 WAT",
    scheduledDate: "2026-12-30",
    status: "draft",
  },

  // 11. Business Creativity (2)
  {
    collectionName: "Business Creativity",
    title: "Consistency Over Noise Broadsheet",
    category: "brand_focused",
    objective: "Appeal to B2B founders seeking calmer visual standards",
    targetAudience: "Startup Founders & Consultants",
    topic: "Visual Trust in Modern Markets",
    keyMessage: "Clear typography and consistent visual touchpoints win customer confidence faster.",
    formatId: "linkedin_post",
    layoutId: "manifesto_column",
    illustrationId: "abstract_editorial_sculpture",
    contactTreatment: "signature",
    paletteId: "keedo_pure_monochrome",
    eyebrow: "BUSINESS CREATIVITY",
    headline: "Visual Clarity Signals Operational Trust Before You Speak.",
    subheadline: "Unify your company profile, campaign graphics, and launch collateral in Brand OS.",
    bodyCopy: "Built for founders tired of mismatched slide decks and hurried social graphics.",
    ctaLabel: "Upgrade Brand Presence",
    caption: "Buyers judge product rigor by visual clarity within seconds.",
    hashtags: ["#KeedoHub", "#BrandTrust", "#Founders"],
    altText: "Monochrome LinkedIn broadsheet with Bauhaus sculpture artwork",
    seriesTitle: "Brand Consistency Notes",
    suggestedTiming: "Tuesday · 10:00 WAT",
    scheduledDate: "2026-12-08",
    status: "approved",
  },
  {
    collectionName: "Business Creativity",
    title: "Offers Catalog to Campaign Pipeline",
    category: "brand_focused",
    objective: "Show how Brand OS connects product offers directly to promo assets",
    targetAudience: "E-Commerce & Service Businesses",
    topic: "Structured Offer Storytelling",
    keyMessage: "Turn product specifications and audience pain points directly into crisp campaign visuals.",
    formatId: "facebook_post",
    layoutId: "split_showcase",
    illustrationId: "creative_brain_network",
    contactTreatment: "cta_footer",
    paletteId: "keedo_cobalt_brand",
    eyebrow: "OFFER STORYTELLING",
    headline: "Turn Core Product Offers Into Cohesive Campaigns.",
    subheadline: "Connect your Brand Catalog, audience insights, and studio briefs in one clean flow.",
    bodyCopy: "Keep marketing accurate without reinventing messaging every week.",
    ctaLabel: "Open Brand OS",
    caption: "Great product offers shouldn't hide behind awkward graphics.",
    hashtags: ["#KeedoHub", "#BrandOS", "#MarketingSystems"],
    altText: "Cobalt Facebook landscape split showcasing Creative Brain memory web",
    seriesTitle: "Brand Growth Architecture",
    suggestedTiming: "Thursday · 15:00 WAT",
    scheduledDate: "2026-12-10",
    status: "approved",
  },

  // 12. From Brief to Delivery (2)
  {
    collectionName: "From Brief to Delivery",
    title: "5-Point Studio QC Standard",
    category: "behind_the_scenes",
    objective: "Demonstrate human craft & quality assurance behind KeedoHub",
    targetAudience: "Prospective Studio Clients",
    topic: "Internal Quality Assurance",
    keyMessage: "Every audio file, cover image, and vector kit passes multi-point inspection before review.",
    formatId: "youtube_thumb",
    layoutId: "cinematic_banner",
    illustrationId: "audio_mastering_waveform",
    contactTreatment: "minimal_footer",
    paletteId: "keedo_emerald_studio",
    eyebrow: "BEHIND THE STUDIO",
    headline: "Inside Our 5-Point Studio Quality Inspection.",
    subheadline: "How audio headroom, print bleed, color contrast, and typography get verified.",
    bodyCopy: "Human craft supported by disciplined Admin HQ queues.",
    ctaLabel: "Watch Studio Breakdown",
    caption: "Take a look inside how KeedoHub producers inspect deliverables before client sign-off.",
    hashtags: ["#KeedoHub", "#QualityControl", "#CreativeStudio"],
    altText: "Emerald YouTube thumbnail with mastering LUFS meter and waveform",
    seriesTitle: "Inside the Creative Department",
    suggestedTiming: "Friday · 16:00 WAT",
    scheduledDate: "2026-12-12",
    status: "approved",
  },
  {
    collectionName: "From Brief to Delivery",
    title: "Production Standards Spec Sheet",
    category: "behind_the_scenes",
    objective: "Printable studio craft specification poster",
    targetAudience: "Labels, Agencies & Partners",
    topic: "Master Deliverable Specs",
    keyMessage: "Consistent RGB covers, clean vector hierarchies, and verified broadcast audio levels.",
    formatId: "print_flyer",
    layoutId: "swiss_editorial",
    illustrationId: "creative_ops_pipeline",
    contactTreatment: "contact_panel",
    paletteId: "keedo_warm_bone",
    eyebrow: "SPECIFICATION DOSSIER",
    headline: "Master Deliverable & Quality Reference Standards.",
    subheadline: "Audio -14 LUFS headroom, 3000px cover exports, and clean Client Review Room audit logs.",
    bodyCopy: "Published by KeedoHub Creative Operations — Lagos, Nigeria.",
    ctaLabel: "Submit Studio Brief",
    caption: "Downloadable studio spec reference sheet ready for partners and creators.",
    hashtags: ["#KeedoHub", "#StudioSpecs", "#CreativeDepartment"],
    altText: "Warm bone A4 Swiss poster featuring 4-stage pipeline illustration and verified contact box",
    seriesTitle: "Inside the Creative Department",
    suggestedTiming: "Wednesday · 10:00 WAT",
    scheduledDate: "2026-12-14",
    status: "in_review",
    exportFormats: ["pdf"],
  },

  // 13. The Creative Department (2)
  {
    collectionName: "The Creative Department",
    title: "Operate Like an Integrated Department",
    category: "thought_leadership",
    objective: "Executive positioning for brand leaders & labels",
    targetAudience: "Founders & Music Executives",
    topic: "Operating Environments vs Scattered Tools",
    keyMessage: "Unify memory, planning, and delivery so small teams achieve agency-grade consistency.",
    formatId: "linkedin_post",
    layoutId: "illustrated_story",
    illustrationId: "creative_brain_network",
    contactTreatment: "signature",
    paletteId: "keedo_crimson_obsidian",
    eyebrow: "ESSAY // THE CREATIVE DEPARTMENT",
    headline: "Why Small Teams Outship Agencies With Better Operating Rooms.",
    subheadline: "Shared memory + clear production stages cut coordination drag cleanly.",
    bodyCopy: "Read full breakdown on the KeedoHub Blog.",
    ctaLabel: "Read Full Essay",
    caption: "New perspective on operating environments vs disconnected chat and cloud folders.",
    hashtags: ["#KeedoHub", "#CreativeLeadership", "#OperatingSystems"],
    altText: "Crimson LinkedIn editorial visual with Creative Brain illustration",
    seriesTitle: "The Creative Department",
    suggestedTiming: "Tuesday · 09:00 WAT",
    scheduledDate: "2026-12-16",
    status: "approved",
  },
  {
    collectionName: "The Creative Department",
    title: "Truth About Generic Prompting",
    category: "thought_leadership",
    objective: "Spark executive & creator engagement on X",
    targetAudience: "Creative Leads & Builders",
    topic: "Context Beats Generic Outputs",
    keyMessage: "Real creative systems start from authentic identity and real project constraints.",
    formatId: "x_post",
    layoutId: "brutalist_typo",
    illustrationId: "abstract_editorial_sculpture",
    contactTreatment: "minimal_footer",
    paletteId: "keedo_pure_monochrome",
    eyebrow: "PERSPECTIVE",
    headline: "Context Beats Blank-Box Prompting Every Single Time.",
    subheadline: "Build from persistent DNA, catalog history, and editorial taste—not amnesia.",
    bodyCopy: "Inside KeedoHub Creative Brain.",
    ctaLabel: "Explore Creative Brain",
    caption: "Generic tools produce generic noise. Context-aware creative rooms keep work distinctive.",
    hashtags: ["#KeedoHub", "#CreativeDirection", "#ContextualSystems"],
    altText: "Monochrome brutalist X graphic with Constructivist illustration accent",
    seriesTitle: "Creative Intelligence & Memory",
    suggestedTiming: "Thursday · 16:00 WAT",
    scheduledDate: "2026-12-18",
    status: "approved",
  },

  // 14. Studio Notes & Craft (2)
  {
    collectionName: "Studio Notes & Craft",
    title: "Respect the Audio Headroom Note",
    category: "creative_inspiration",
    objective: "Educate & inspire musicians on clean mastering",
    targetAudience: "Artists & Producers",
    topic: "Dynamic Range & Mastering Craft",
    keyMessage: "Loudness without clarity flattens emotion; leave room for translation on real speakers.",
    formatId: "ig_feed",
    layoutId: "swiss_editorial",
    illustrationId: "audio_mastering_waveform",
    contactTreatment: "signature",
    paletteId: "keedo_onyx_gold",
    eyebrow: "STUDIO NOTE 04",
    headline: "Clarity Translates Louder Than Clipping Across Real Speakers.",
    subheadline: "Inspect LUFS dynamics and True Peak ceiling before locking master distribution.",
    bodyCopy: "Verify technical audio readiness inside KeedoHub Studio QA.",
    ctaLabel: "Explore Audio QA",
    caption: "A quick craft note for every producer locking finals tonight.",
    hashtags: ["#KeedoHub", "#Mastering", "#StudioNotes"],
    altText: "Deep Onyx Gold square editorial card with mastering waveform dial illustration",
    seriesTitle: "Studio Sound & Craft",
    suggestedTiming: "Sunday · 17:00 WAT",
    scheduledDate: "2026-12-20",
    status: "approved",
  },
  {
    collectionName: "Studio Notes & Craft",
    title: "Consistency Over Viral Spikes",
    category: "creative_inspiration",
    objective: "Encourage calm long-term creative discipline",
    targetAudience: "All Audiences",
    topic: "Compound Creative Rhythm",
    keyMessage: "Steady weekly quality beats frantic quarterly bursts every time.",
    formatId: "editorial_cover",
    layoutId: "monolith_quote",
    illustrationId: "african_creative_futures",
    contactTreatment: "website_strip",
    paletteId: "keedo_crimson_obsidian",
    eyebrow: "STUDIO NOTE 07",
    headline: "Compound Creative Rhythm Outlasts One-Night Algorithms.",
    subheadline: "Build assets, releases, and brand memories that still work six months from today.",
    bodyCopy: "KeedoHub Creative Operating System.",
    ctaLabel: "Build Compound Rhythm",
    caption: "Play the long game with infrastructure built to remember your best work.",
    hashtags: ["#KeedoHub", "#LongGame", "#CreativeDiscipline"],
    altText: "Editorial 3:4 cover card with solar horizon illustration",
    seriesTitle: "Brand Consistency Notes",
    suggestedTiming: "Monday · 11:00 WAT",
    scheduledDate: "2026-12-22",
    status: "approved",
  },

  // 15. KeedoHub Explainers (2)
  {
    collectionName: "KeedoHub Explainers",
    title: "How KeedoHub Works in 4 Steps",
    category: "creative_education",
    objective: "Clear step-by-step onboarding explainer",
    targetAudience: "New Visitors & Signups",
    topic: "Onboarding -> Brief -> Produce -> Ship",
    keyMessage: "Create Artist or Brand workspace, lock DNA, launch plans, and order studio deliverables.",
    formatId: "ig_carousel",
    layoutId: "diagram_explainer",
    illustrationId: "creative_ops_pipeline",
    contactTreatment: "cta_footer",
    paletteId: "keedo_cobalt_brand",
    eyebrow: "KEEDOHUB EXPLAINED",
    headline: "How KeedoHub Works From Signup to Master Delivery.",
    subheadline: "1. Pick OS · 2. Set DNA · 3. Plan Releases or Offers · 4. Commission Studio Craft.",
    bodyCopy: "Designed to get creatives moving cleanly in under 5 minutes.",
    ctaLabel: "Create Free Workspace",
    caption: "New to KeedoHub? Swipe through how the whole operating room connects.",
    hashtags: ["#KeedoHub", "#HowItWorks", "#CreativeOS"],
    altText: "Cobalt diagram carousel explainer illustrating 4-step workflow",
    seriesTitle: "KeedoHub Explained",
    suggestedTiming: "Tuesday · 12:00 WAT",
    scheduledDate: "2026-12-24",
    status: "approved",
  },
  {
    collectionName: "KeedoHub Explainers",
    title: "Resource Pack Ecosystem Explainer",
    category: "creative_education",
    objective: "Map all included workspace tools & studio resources",
    targetAudience: "Artists & Business Owners",
    topic: "What Lives Inside Your Workspace",
    keyMessage: "Covers, EPKs, Audio Vault, Brand DNA, Documents, and Creative Brain in one login.",
    formatId: "og_banner",
    layoutId: "split_showcase",
    illustrationId: "membership_ecosystem",
    contactTreatment: "contact_panel",
    paletteId: "keedo_emerald_studio",
    eyebrow: "PLATFORM MAP",
    headline: "Everything Inside One KeedoHub Creative Workspace.",
    subheadline: "Assets, releases, campaigns, documents, and managed production under one roof.",
    bodyCopy: "Contact +234-810-446-5924 or visit keedohub.com.ng for onboarding demos.",
    ctaLabel: "Tour the Platform",
    caption: "One login replacing fragmented storage, docs, and creative tracker sheets.",
    hashtags: ["#KeedoHub", "#PlatformTour", "#CreativeTools"],
    altText: "Emerald web banner displaying orbital resource ecosystem diagram",
    seriesTitle: "KeedoHub Explained",
    suggestedTiming: "Thursday · 12:00 WAT",
    scheduledDate: "2026-12-26",
    status: "approved",
  },

  // 16. Seasonal Editions (2)
  {
    collectionName: "Seasonal Editions",
    title: "Q4 Drop Window Countdown",
    category: "seasonal_content",
    objective: "Prompt timely holiday & Q4 production bookings",
    targetAudience: "Artists & Consumer Brands",
    topic: "Lock Q4 Creative Slots Early",
    keyMessage: "Submit artwork, mastering, and seasonal campaign briefs ahead of distribution cutoffs.",
    formatId: "ig_story",
    layoutId: "kinetic_poster",
    illustrationId: "release_rollout_stages",
    contactTreatment: "whatsapp_response",
    paletteId: "keedo_crimson_obsidian",
    eyebrow: "SEASONAL EDITION // Q4 WINDOW",
    headline: "Lock Q4 Drops Before Distributor Cutoffs Hit.",
    subheadline: "Reserve artwork, campaign kits, and audio QA slots directly in Request Center.",
    bodyCopy: "Fast WhatsApp desk assistance: +234-810-446-5924.",
    ctaLabel: "Book Q4 Slot",
    caption: "Seasonal cutoffs arrive faster than expected. Lock your studio timeline early.",
    hashtags: ["#KeedoHub", "#Q4Edition", "#ReleaseCalendar"],
    altText: "Crimson 9:16 vertical Q4 countdown story with WhatsApp response box",
    seriesTitle: "Campaigns & Launch Moments",
    suggestedTiming: "Friday · 10:00 WAT",
    scheduledDate: "2026-12-28",
    status: "in_review",
  },
  {
    collectionName: "Seasonal Editions",
    title: "Annual Creative Readiness Audit Poster",
    category: "launch_campaign",
    objective: "Printable A4 checklist for annual brand & music catalog audits",
    targetAudience: "All Audiences",
    topic: "Annual Creative Readiness Audit",
    keyMessage: "Review cover vault, EPKs, brand docs, and service messaging before Q1 kickoff.",
    formatId: "print_flyer",
    layoutId: "illustrated_story",
    illustrationId: "african_creative_futures",
    contactTreatment: "end_card",
    paletteId: "keedo_warm_bone",
    eyebrow: "ANNUAL READINESS EDITION",
    headline: "Audit Your Sound, Visuals & Brand Docs Before Q1.",
    subheadline: "Bring every master cover, audio file, contract, and campaign asset home to KeedoHub.",
    bodyCopy: "KeedoHub Studio — Lagos, Nigeria · keedohub.com.ng",
    ctaLabel: "Start Q1 Audit",
    caption: "Save or print our annual readiness guide to enter Q1 organized.",
    hashtags: ["#KeedoHub", "#Q1Planning", "#BrandAudit"],
    altText: "Warm bone A4 poster featuring African Creative Futures artwork and end-card contacts",
    seriesTitle: "Campaigns & Launch Moments",
    suggestedTiming: "Monday · 09:00 WAT",
    scheduledDate: "2026-12-30",
    status: "approved",
    exportFormats: ["png", "pdf"],
  },
  {
    collectionName: "Seasonal Editions",
    title: "Q1 Creative Operating Rhythm",
    category: "creative_inspiration",
    objective: "Open Q1 campaigns with architectural brand discipline",
    targetAudience: "All Audiences",
    topic: "Creative Discipline for a New Quarter",
    keyMessage: "Consistency beats sporadic bursts. Build every Q1 release inside one Creative OS.",
    formatId: "ig_feed",
    layoutId: "manifesto_column",
    illustrationId: "abstract_editorial_sculpture",
    contactTreatment: "signature",
    paletteId: "keedo_crimson_obsidian",
    eyebrow: "Q1 CREATIVE RHYTHM",
    headline: "Build Once. Publish With Taste All Quarter.",
    subheadline: "Pair structured studio planning with ready-to-deploy visual assets.",
    bodyCopy: "Curated in KeedoHub Brand Room for Artists and Brands ready to scale cleanly.",
    ctaLabel: "Build Q1 Momentum",
    caption: "A new quarter rewards creative systems over last-minute improvisation.",
    hashtags: ["#KeedoHub", "#CreativeDiscipline", "#BrandStudio"],
    altText: "Obsidian lime square manifesto card featuring sculptural architectural vector blocks",
    seriesTitle: "Creative Infrastructure 101",
    suggestedTiming: "Thursday · 18:00 WAT",
    scheduledDate: "2027-01-04",
    status: "approved",
  },
];

function ensureArtistSeeded(coverPng: string, promoPng: string): boolean {
  const existingArtist = db.getUserByEmail(DEV_SEED_ARTIST_EMAIL);
  if (existingArtist) {
    if (existingArtist.systemRole !== "user") {
      db.updateUserSystemRole(existingArtist.id, "user");
    }
    if (existingArtist.status !== "active") {
      db.updateUserStatus(existingArtist.id, "active");
    }
    const existingWorkspaces = db.getWorkspacesForUser(existingArtist.id);
    if (existingWorkspaces.length > 0) {
      return false;
    }
  }

  const devArtistPass = process.env.DEV_ARTIST_PASSWORD || "KeedoArtistDev!2026";
  const artistUser = existingArtist || db.createUser(DEV_SEED_ARTIST_EMAIL, devArtistPass, "Luna Vance");
  db.updateUserSystemRole(artistUser.id, "user");
  db.updateUserStatus(artistUser.id, "active");
  artistUser.emailVerified = true;
  artistUser.emailVerifiedAt = artistUser.emailVerifiedAt || new Date().toISOString();

  const artistWs = db.createWorkspace(
    artistUser.id,
    "Luna Vance Studio OS",
    "artist",
    "Afro-Fusion & Alt-R&B artist building intentional sonic and visual worlds.",
    "Afro-Fusion / Alt-R&B",
    coverPng
  );
  artistWs.settings = {
    ...(artistWs.settings || {}),
    onboardingCompleted: true,
    defaultCurrency: "USD",
  };
  db.updateDefaultWorkspaceId(artistUser.id, artistWs.id);

  db.upsertWorkspaceSubscription(artistWs.id, { userId: artistUser.id, tier: "free" });

  db.updateArtistDNA(artistWs.id, {
    artistIdentity: "Luna Vance",
    genre: "Afro-Fusion",
    soundDescription: "Warm analog Rhodes, syncopated Lagos percussion, and late-night vocal harmonies.",
    audienceDemographics: "Night-drive listeners, indie R&B curators, Lagos/London diaspora.",
    visualDirection: "Crimson obsidian grain, brutalist swiss typography, high-contrast film stills.",
    contentPillars: ["Studio Sessions", "Lyric Storytelling", "Visual Worldbuilding"],
    platforms: ["Spotify", "Apple Music", "Instagram", "TikTok"],
  });

  const project = db.createProject(artistWs.id, {
    title: "Midnight in Lagos — Q4 Release Campaign",
    description: "Full cover system, 6-week rollout sequence, and EPK deliverables for lead single.",
    category: "release",
    status: "in-progress",
    priority: "high",
    budget: 650,
    currency: "USD",
    deadline: "2026-11-20",
    tags: ["single", "rollout", "artwork"],
    tasks: [
      { id: "tsk_art_1", text: "Approve master cover artwork v1", completed: false, priority: "urgent", status: "review" },
      { id: "tsk_art_2", text: "Finalize Spotify Canvas 9:16 loop brief", completed: false, priority: "high", status: "in-progress" },
    ],
  });

  const release = db.createRelease(artistWs.id, {
    title: "Midnight in Lagos",
    artistName: "Luna Vance",
    genre: "Afro-Fusion",
    releaseType: "Single",
    releaseDate: "2026-11-28",
    status: "ready",
    narrative: "A nocturnal drive from Victoria Island to Lekki captured over warm analog synths.",
    coverUrl: coverPng,
    phases: [],
    checklist: [],
  });

  db.createAsset(artistWs.id, {
    name: "Midnight in Lagos — Cover Master",
    category: "cover",
    url: coverPng,
    size: 184000,
    mimeType: "image/png",
    tags: ["cover", "3000x3000"],
    metadata: { approved: true, releaseId: release.id },
    projectId: project.id,
    releaseId: release.id,
    assetKind: "cover",
    visibility: "workspace_shared",
  });

  db.createAsset(artistWs.id, {
    name: "Midnight in Lagos — Social Teaser Still",
    category: "image",
    url: promoPng,
    size: 142000,
    mimeType: "image/png",
    tags: ["social", "teaser"],
    metadata: { approved: false, releaseId: release.id },
    projectId: project.id,
    releaseId: release.id,
    assetKind: "visual",
    visibility: "workspace_shared",
  });

  db.createBusinessDocument(artistWs.id, {
    documentType: "company_letter",
    status: "draft",
    title: "Midnight in Lagos — Producer Split Agreement",
    content: {
      html: "<p>Master &amp; Publishing split allocation for Midnight in Lagos (Luna Vance 70% / Studio Producer 30%).</p>",
    },
  });

  const req = db.createCreativeRequest(artistWs.id, {
    userId: artistUser.id,
    projectId: project.id,
    releaseId: release.id,
    serviceId: "cover-art",
    serviceName: "Master Cover Artwork & Single Packaging",
    budget: 280,
    currency: "USD",
    deadline: "2026-11-18",
    briefDetails: "3000x3000px square cover + social rollout crops adhering to crimson/obsidian palette.",
    status: "review",
    title: "Midnight in Lagos — Cover Packaging",
    requestType: "artwork",
    lifecycleStatus: "CLIENT_REVIEW",
    assignedStudio: "artwork",
    assignedProducer: "KeedoHub Studio Director",
    priority: "high",
    clientVisibleNotes: "Version 1 cover concept is ready in Client Review. Approve or submit targeted revision notes.",
  });

  const job = db.getProductionJobByRequestId(req.id);
  if (job && job.deliverables[0]) {
    db.addDeliverableVersion(job.id, job.deliverables[0].id, {
      title: "Midnight in Lagos — Cover v1 Proof",
      previewUrl: coverPng,
      fileUrl: coverPng,
      fileType: "image/png",
      fileSize: "1.84 MB",
      notes: "3000x3000px RGB DSP master preview ready for review.",
      uploadedBy: "KeedoHub Studio Director",
      status: "client_review",
    });
  }

  db.addNotification(
    artistWs.id,
    "Deliverable Ready for Review",
    "Cover Packaging v1 for 'Midnight in Lagos' is ready for your approval.",
    "request"
  );

  return true;
}

function ensureBrandSeeded(brandPng: string): boolean {
  const existingBrand = db.getUserByEmail(DEV_SEED_BRAND_EMAIL);
  if (existingBrand) {
    if (existingBrand.systemRole !== "user") {
      db.updateUserSystemRole(existingBrand.id, "user");
    }
    if (existingBrand.status !== "active") {
      db.updateUserStatus(existingBrand.id, "active");
    }
    const existingWorkspaces = db.getWorkspacesForUser(existingBrand.id);
    if (existingWorkspaces.length > 0) {
      return false;
    }
  }

  const devBrandPass = process.env.DEV_BRAND_PASSWORD || "KeedoBrandDev!2026";
  const brandUser = existingBrand || db.createUser(DEV_SEED_BRAND_EMAIL, devBrandPass, "Nadia Okafor");
  db.updateUserSystemRole(brandUser.id, "user");
  db.updateUserStatus(brandUser.id, "active");
  brandUser.emailVerified = true;
  brandUser.emailVerifiedAt = brandUser.emailVerifiedAt || new Date().toISOString();

  const brandWs = db.createWorkspace(
    brandUser.id,
    "Kinetix Design Labs",
    "brand",
    "Independent product design consultancy shipping visual systems and flagship brand guidelines.",
    "technology_saas",
    brandPng
  );
  brandWs.settings = {
    ...(brandWs.settings || {}),
    onboardingCompleted: true,
    defaultCurrency: "USD",
  };
  db.updateDefaultWorkspaceId(brandUser.id, brandWs.id);

  db.upsertWorkspaceSubscription(brandWs.id, { userId: brandUser.id, tier: "free" });

  db.updateBrandDNA(brandWs.id, {
    identity: "Kinetix Design Labs",
    positioning: "Architectural brand systems and product launch kits for ambitious tech teams.",
    businessCategory: "technology_saas",
    audience: "Seed-to-Series-B founders and Heads of Brand",
    valueProposition: "Unified visual identity, decks, and campaign assets delivered without agency bloat.",
    voice: "Architectural, crisp, confident, devoid of filler",
    contentPillars: ["System Design", "Launch Case Studies", "Founder Guidelines"],
    growthGoals: ["Expand quarterly brand retainer clients", "Ship flagship v2 web identity"],
  });

  const brandProject = db.createProject(brandWs.id, {
    title: "Q4 Rebrand & Investor Deck Rollout",
    description: "Core vector system, pitch deck templates, and customer announcement collateral.",
    category: "brand",
    status: "in-progress",
    priority: "high",
    budget: 1200,
    currency: "USD",
    deadline: "2026-12-10",
    tags: ["brand", "identity", "deck"],
    tasks: [
      { id: "tsk_br_1", text: "Review vector logo grid v1", completed: false, priority: "high", status: "review" },
      { id: "tsk_br_2", text: "Sign off Q4 Company Profile PDF", completed: false, priority: "medium", status: "in-progress" },
    ],
  });

  db.createProduct(brandWs.id, {
    name: "Flagship Brand Architecture Kit",
    type: "service",
    tagline: "Complete identity tokens, typography hierarchy & pitch deck.",
    description: "Turnkey 3-week brand foundation package.",
    category: "brand_system",
    pricing: { amount: 2400, currency: "USD", billingInterval: "one_time" },
    targetAudience: "B2B SaaS Founders",
    keyFeatures: ["Vector Logo Suite", "Figma Design Tokens", "20-Slide Deck"],
    benefits: ["Ship cohesive launches 4x faster"],
    uniqueSellingPoints: ["Backed by persistent Brand DNA memory"],
    status: "active",
  });

  db.createMilestone(brandWs.id, {
    title: "Q4 Flagship Brand Unveiling",
    targetDate: "2026-12-15",
    status: "in-progress",
    completed: false,
    momentCategory: "product_launch",
    recurrence: "one_time",
    notes: "Coordinate social announcement assets with investor deck PDF.",
  });

  db.createBusinessDocument(brandWs.id, {
    documentType: "company_profile",
    status: "draft",
    title: "Kinetix Design Labs — Capabilities & Profile",
    content: {
      html: "<p>Kinetix Design Labs builds structured design systems and investor-ready visual infrastructure.</p>",
    },
  });

  db.createAsset(brandWs.id, {
    name: "Kinetix Primary Geometric Mark",
    category: "brand",
    url: brandPng,
    size: 164000,
    mimeType: "image/png",
    tags: ["logo", "vector", "brand"],
    metadata: { approved: true },
    projectId: brandProject.id,
    assetKind: "visual",
    visibility: "workspace_shared",
  });

  const brandReq = db.createCreativeRequest(brandWs.id, {
    userId: brandUser.id,
    projectId: brandProject.id,
    serviceId: "brand_identity",
    serviceName: "Brand Identity System & Vector Suite",
    budget: 450,
    currency: "USD",
    deadline: "2026-12-04",
    briefDetails: "Ultramarine & bone design tokens, vector logomark suite, and executive PDF guidelines.",
    status: "review",
    title: "Kinetix Identity System & Guidelines",
    requestType: "brand asset",
    lifecycleStatus: "CLIENT_REVIEW",
    assignedStudio: "brand_asset",
    assignedProducer: "KeedoHub Studio Director",
    priority: "high",
    clientVisibleNotes: "Logo suite v1 and color tokens uploaded for review.",
  });

  const brandJob = db.getProductionJobByRequestId(brandReq.id);
  if (brandJob && brandJob.deliverables[0]) {
    db.addDeliverableVersion(brandJob.id, brandJob.deliverables[0].id, {
      title: "Kinetix Vector Marks v1 Proof",
      previewUrl: brandPng,
      fileUrl: brandPng,
      fileType: "image/png",
      fileSize: "1.42 MB",
      notes: "Primary geometric mark and grid proportions ready for sign-off.",
      uploadedBy: "KeedoHub Studio Director",
      status: "client_review",
    });
  }

  db.addNotification(
    brandWs.id,
    "Brand Identity v1 Uploaded",
    "Vector mark proofs for Kinetix Design Labs are awaiting executive review.",
    "request"
  );

  return true;
}

/**
 * Idempotently seeds realistic non-production development data:
 * - Local Dev Super Admin account (`admin@keedohub.local`) — STRICTLY non-production
 * - Standard Artist account (`artist@keedohub.local`) with releases, project, deliverables, docs, notifications
 * - Standard Brand account (`brand@keedohub.local`) with Brand Core/DNA, products, moments, deliverables, docs
 * - Rich KeedoHub Brand Room collection catalog (7 curated collections, 22 art-directed assets across all layouts & palettes)
 */
export async function seedDevelopmentData(options: { forceProd?: boolean } = {}): Promise<DevSeedSummary> {
  const isProd = (process.env.NODE_ENV || "").toLowerCase().trim() === "production";
  if (isProd && !options.forceProd) {
    throw new Error("Refusing to seed development accounts in NODE_ENV=production.");
  }

  await db.initialize();

  let seededAdmin = false;
  let seededArtist = false;
  let seededBrand = false;
  let seededBrandRoomCollections = 0;
  let seededBrandRoomAssets = 0;

  const coverPng = makeInlineArtworkPngDataUri([11, 12, 18], [26, 18, 34], [225, 29, 72]);
  const promoPng = makeInlineArtworkPngDataUri([15, 23, 42], [17, 24, 39], [245, 158, 11]);
  const brandPng = makeInlineArtworkPngDataUri([8, 18, 38], [16, 30, 58], [37, 99, 235]);

  // 1. Seed Non-Production Local Super Admin (`admin@keedohub.local`)
  if (!isProd) {
    const existingAdmin = db.getUserByEmail(DEV_SEED_ADMIN_EMAIL);
    if (!existingAdmin) {
      const devAdminPass = process.env.DEV_ADMIN_PASSWORD || "KeedoAdminDev!2026";
      const adminUser = db.createUser(DEV_SEED_ADMIN_EMAIL, devAdminPass, "KeedoHub Platform Admin");
      db.updateUserSystemRole(adminUser.id, "super_admin");
      db.updateUserStatus(adminUser.id, "active");
      adminUser.emailVerified = true;
      adminUser.emailVerifiedAt = new Date().toISOString();
      seededAdmin = true;
    }
  }

  // 2. Seed / Repair Artist Workspace Account (`artist@keedohub.local`)
  seededArtist = ensureArtistSeeded(coverPng, promoPng);

  // 3. Seed / Repair Brand Workspace Account (`brand@keedohub.local`)
  seededBrand = ensureBrandSeeded(brandPng);

  // 4. Idempotently Seed Internal KeedoHub Brand Room Collections (7 Series) & 22 Assets
  const existingCollections = db.getBrandRoomCollections();
  const collectionMap = new Map<string, string>(
    existingCollections.map((c) => [c.name.toLowerCase().trim(), c.id])
  );

  for (const spec of SEED_COLLECTIONS) {
    const key = spec.name.toLowerCase().trim();
    if (!collectionMap.has(key)) {
      const created = db.createBrandRoomCollection({
        name: spec.name,
        category: spec.category,
        description: spec.description,
        targetChannel: spec.targetChannel,
        createdBy: "system_seed",
      });
      collectionMap.set(key, created.id);
      seededBrandRoomCollections += 1;
    }
  }

  const existingAssets = db.getBrandRoomAssets();
  const existingAssetMap = new Map(
    existingAssets.map((a) => [a.title.toLowerCase().trim(), a])
  );
  const nowIso = new Date().toISOString();

  for (const spec of SEED_ASSETS) {
    const existing = existingAssetMap.get(spec.title.toLowerCase().trim());
    if (existing) {
      if (
        !existing.illustrationId ||
        !existing.contactTreatment ||
        !existing.scheduledDate ||
        !existing.seriesTitle
      ) {
        db.updateBrandRoomAsset(existing.id, {
          illustrationId: existing.illustrationId || spec.illustrationId,
          contactTreatment: existing.contactTreatment || spec.contactTreatment,
          seriesTitle: existing.seriesTitle || spec.seriesTitle,
          suggestedTiming: existing.suggestedTiming || spec.suggestedTiming,
          scheduledDate: existing.scheduledDate || spec.scheduledDate,
        });
      }
      continue;
    }
    const collectionId = collectionMap.get(spec.collectionName.toLowerCase().trim());
    const created = db.createBrandRoomAsset({
      title: spec.title,
      collectionId,
      category: spec.category,
      objective: spec.objective,
      targetAudience: spec.targetAudience,
      topic: spec.topic,
      keyMessage: spec.keyMessage,
      formatId: spec.formatId,
      layoutId: spec.layoutId,
      illustrationId: spec.illustrationId,
      contactTreatment: spec.contactTreatment,
      paletteId: spec.paletteId,
      eyebrow: spec.eyebrow,
      headline: spec.headline,
      subheadline: spec.subheadline,
      bodyCopy: spec.bodyCopy,
      ctaLabel: spec.ctaLabel,
      caption: spec.caption,
      hashtags: spec.hashtags,
      altText: spec.altText,
      seriesTitle: spec.seriesTitle,
      suggestedTiming: spec.suggestedTiming,
      scheduledDate: spec.scheduledDate,
      status: spec.status,
      reviewNotes: spec.reviewNotes,
      ...(spec.status === "approved"
        ? { approvedBy: "KeedoHub Editorial", approvedAt: nowIso }
        : {}),
      aiAssisted: false,
      aiSource: "editorial_engine",
      variants: [
        {
          id: `var_seed_sq_${crypto.randomBytes(2).toString("hex")}`,
          formatId: "ig_feed",
          layoutId: spec.layoutId,
          headline: spec.headline,
          subheadline: spec.subheadline,
          ctaLabel: spec.ctaLabel,
          caption: spec.caption,
          createdAt: nowIso,
        },
        {
          id: `var_seed_st_${crypto.randomBytes(2).toString("hex")}`,
          formatId: "ig_story",
          layoutId: "kinetic_poster",
          headline: spec.headline.split(" ").slice(0, 6).join(" "),
          subheadline: spec.subheadline,
          ctaLabel: spec.ctaLabel,
          caption: spec.caption,
          createdAt: nowIso,
        },
      ],
      exportHistory: [],
      publicationLog: [],
      createdBy: "system_seed",
      createdByName: "KeedoHub Brand Room",
    });

    if (spec.exportFormats) {
      for (const fmt of spec.exportFormats) {
        db.recordBrandRoomExport(created.id, {
          format: fmt,
          exportedBy: "system_seed",
          exportedByEmail: "studio@keedohub.local",
        });
      }
    }

    if (spec.publishedPlatforms) {
      for (const pub of spec.publishedPlatforms) {
        db.recordBrandRoomPublication(created.id, {
          platform: pub.platform,
          status: pub.status,
          scheduledFor: pub.scheduledFor,
          publishedUrl: pub.publishedUrl,
          notes: pub.notes,
          recordedBy: "KeedoHub Editorial",
        });
      }
    }

    seededBrandRoomAssets += 1;
  }

  runDomainMigrations((db as any).data);
  db.save();

  return {
    seededAdmin,
    seededArtist,
    seededBrand,
    seededBrandRoomCollections,
    seededBrandRoomAssets,
    adminEmail: DEV_SEED_ADMIN_EMAIL,
    artistEmail: DEV_SEED_ARTIST_EMAIL,
    brandEmail: DEV_SEED_BRAND_EMAIL,
  };
}

/**
 * Safely deletes all ephemeral `@keedohub.demo` users and their workspaces/records
 * without affecting real user accounts, dev seed accounts (`@keedohub.local`), or admins.
 */
export async function resetDemoData(options: { forceProd?: boolean } = {}): Promise<{
  removedUsers: number;
  removedWorkspaces: number;
}> {
  const isProd = (process.env.NODE_ENV || "").toLowerCase().trim() === "production";
  if (isProd && !options.forceProd) {
    throw new Error("Refusing to run demo reset in NODE_ENV=production.");
  }

  await db.initialize();
  const rawDb = (db as any).data;
  const demoUserIds = new Set<string>(
    (rawDb.users || [])
      .filter((u: any) => String(u.email || "").toLowerCase().endsWith("@keedohub.demo"))
      .map((u: any) => u.id)
  );
  const demoWsIds = new Set<string>(
    (rawDb.workspaces || [])
      .filter((w: any) => demoUserIds.has(w.ownerId))
      .map((w: any) => w.id)
  );

  if (demoUserIds.size === 0 && demoWsIds.size === 0) {
    return { removedUsers: 0, removedWorkspaces: 0 };
  }

  rawDb.users = (rawDb.users || []).filter((u: any) => !demoUserIds.has(u.id));
  rawDb.sessions = (rawDb.sessions || []).filter((s: any) => !demoUserIds.has(s.userId));
  rawDb.workspaces = (rawDb.workspaces || []).filter((w: any) => !demoWsIds.has(w.id));
  rawDb.workspace_members = (rawDb.workspace_members || []).filter(
    (m: any) => !demoWsIds.has(m.workspaceId) && !demoUserIds.has(m.userId)
  );

  const wsScopedCollections = [
    "artist_dna",
    "brand_dna",
    "brand_cores",
    "products",
    "projects",
    "folders",
    "milestones",
    "assets",
    "releases",
    "campaigns",
    "content_pillars",
    "content_items",
    "business_documents",
    "creative_memories",
    "creative_memory_items",
    "memory_candidates",
    "memory_block_rules",
    "notifications",
    "activity_logs",
    "creative_requests",
    "studio_requests",
    "studio_quotes",
    "studio_projects",
    "studio_deliverables",
    "studio_revisions",
    "studio_messages",
    "radar_signals",
    "performance_metrics",
    "growth_insights",
    "workspace_goals",
    "comments",
    "approval_requests",
    "revisions",
    "support_tickets",
    "production_jobs",
    "subscriptions",
    "payment_transactions",
    "billing_audit_logs",
    "notification_outbox",
  ];

  for (const key of wsScopedCollections) {
    if (!Array.isArray(rawDb[key])) continue;
    rawDb[key] = rawDb[key].filter(
      (row: any) =>
        (!row?.workspaceId || !demoWsIds.has(row.workspaceId)) &&
        (!row?.userId || !demoUserIds.has(row.userId))
    );
  }

  db.save();
  return {
    removedUsers: demoUserIds.size,
    removedWorkspaces: demoWsIds.size,
  };
}

// CLI execution when invoked directly
const isMain = Boolean(process.argv[1] && /devSeed\.(ts|js|cjs|mjs)$/i.test(process.argv[1]));

if (isMain) {
  const cmd = process.argv[2] || "seed:dev";
  const argValue = (flag: string): string | undefined => {
    const idx = process.argv.indexOf(flag);
    if (idx !== -1 && process.argv[idx + 1]) return process.argv[idx + 1];
    return undefined;
  };

  (async () => {
    try {
      if (cmd === "seed:dev") {
        const summary = await seedDevelopmentData();
        console.log("[KeedoHub Seed] Complete:", JSON.stringify(summary));
      } else if (cmd === "reset:demo") {
        const res = await resetDemoData();
        console.log("[KeedoHub Demo Reset] Complete:", JSON.stringify(res));
      } else if (cmd === "provision:admin") {
        await db.initialize();
        const email = argValue("--email") || process.env.ADMIN_PROVISION_EMAIL || "";
        const password = argValue("--password") || process.env.ADMIN_PROVISION_PASSWORD || "";
        const fullName = argValue("--name") || process.env.ADMIN_PROVISION_NAME || "KeedoHub Owner";
        const out = db.provisionSuperAdminFromCli({ email, password, fullName });
        console.log(
          `[KeedoHub Admin Provision] ${out.created ? "Created" : "Updated"} super_admin '${out.user.email}' (${out.user.id}).`
        );
      } else {
        console.error(`Unknown command: ${cmd}. Use seed:dev | reset:demo | provision:admin`);
        process.exit(1);
      }
      await db.shutdown();
    } catch (err: any) {
      console.error("[KeedoHub CLI Error]", err?.message || err);
      process.exit(1);
    }
  })();
}
