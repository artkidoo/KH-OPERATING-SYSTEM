export type ArtistCatalogAccessType =
  | "included_in_membership"
  | "paid_product"
  | "studio_service";

export type ArtistCatalogActionMode = "open_tool" | "upgrade" | "commission";

export interface ArtistCreativeProductItem {
  id: string;
  title: string;
  category: "release_artwork" | "motion_visual" | "social_promo" | "press_media";
  deliverableFormat: string;
  tierAccess: "free" | "pro";
  estimatedTurnaround: string;
  description: string;
  published: boolean;
  recommendedStage: "pre_release" | "launch" | "post_release" | "evergreen";
  requestType: string;
  serviceName: string;
  linkedReleaseTab?: "overview" | "artwork" | "promotion" | "links" | "results";
  accessType?: ArtistCatalogAccessType;
  actionMode?: ArtistCatalogActionMode;
  destinationSection?: string;
}

export interface ArtistSelfServeToolItem {
  id: string;
  title: string;
  category: string;
  description: string;
  accessType: "included_in_membership";
  accessLabel: string;
  destinationSection: string;
  linkedReleaseTab?: "overview" | "artwork" | "promotion" | "links" | "results";
}

export const MASTER_SELF_SERVE_TOOLS: ArtistSelfServeToolItem[] = [
  {
    id: "tool-release-readiness",
    title: "Distribution Readiness Preflight Inspector",
    category: "Release Prep",
    description:
      "Validate square cover dimensions, sRGB color profile, WAV/FLAC master audio specs, and ISRC/UPC formatting.",
    accessType: "included_in_membership",
    accessLabel: "Included Tool",
    destinationSection: "releases",
    linkedReleaseTab: "links",
  },
  {
    id: "tool-promo-pack",
    title: "10-Post Artist Promo Pack Builder",
    category: "Release Promotion",
    description:
      "Customize show, club, tour, and listening party details across 1080×1080 square campaign graphics.",
    accessType: "included_in_membership",
    accessLabel: "Included Tool",
    destinationSection: "releases",
    linkedReleaseTab: "promotion",
  },
  {
    id: "tool-artist-documents",
    title: "10 Artist Press, Release & Rights Templates",
    category: "Documents",
    description:
      "EPK, artist bio, press release, one-sheet, split sheet, management, booking, and tour rider templates synced with Artist DNA.",
    accessType: "included_in_membership",
    accessLabel: "Included Library",
    destinationSection: "documents",
  },
  {
    id: "tool-opportunities",
    title: "Curated Artist Opportunities & Open Calls",
    category: "Career Discovery",
    description:
      "Apply to verified live showcases, sync briefs, editorial fellowships, and grant submissions.",
    accessType: "included_in_membership",
    accessLabel: "Included Directory",
    destinationSection: "opportunities",
  },
];

export const MASTER_CREATIVE_CATALOG_ITEMS: ArtistCreativeProductItem[] = [
  {
    id: "single-cover-artwork",
    title: "Cover Artwork & Single Packaging",
    category: "release_artwork",
    deliverableFormat: "3000×3000px 300DPI Master + Social Crops",
    tierAccess: "free",
    estimatedTurnaround: "3–5 days",
    description:
      "Flagship single cover art engineered for Spotify, Apple Music, and editorial pitch decks.",
    published: true,
    recommendedStage: "pre_release",
    requestType: "Cover Art",
    serviceName: "Cover Artwork & Single Packaging",
    linkedReleaseTab: "artwork",
    accessType: "studio_service",
    actionMode: "commission",
    destinationSection: "releases",
  },
  {
    id: "ep-album-packaging",
    title: "EP / Album Packaging & Tracklist Art",
    category: "release_artwork",
    deliverableFormat: "3000×3000px Front + Back Tracklist + Vinyl Sleeve Specs",
    tierAccess: "pro",
    estimatedTurnaround: "5–7 days",
    description:
      "Full multi-surface release packaging system with alternate vinyl/digital crops and back cover layout.",
    published: true,
    recommendedStage: "pre_release",
    requestType: "Cover Art",
    serviceName: "EP / Album Packaging & Tracklist Art",
    linkedReleaseTab: "artwork",
    accessType: "studio_service",
    actionMode: "commission",
    destinationSection: "releases",
  },
  {
    id: "motion-canvas-visuals",
    title: "Spotify Canvas & Motion Cover Loop",
    category: "motion_visual",
    deliverableFormat: "9:16 8s Loop MP4 + 1:1 Apple Motion",
    tierAccess: "pro",
    estimatedTurnaround: "3–5 days",
    description:
      "Animated cover extensions and looping playback visuals matching your approved release artwork.",
    published: true,
    recommendedStage: "launch",
    requestType: "Canvas / Visualizer",
    serviceName: "Spotify Canvas & Motion Cover Loop",
    linkedReleaseTab: "artwork",
    accessType: "studio_service",
    actionMode: "commission",
    destinationSection: "releases",
  },
  {
    id: "announcement-rollout-pack",
    title: "10-Post Artist Promo Pack & Release Rollout Suite",
    category: "social_promo",
    deliverableFormat: "10× 1080×1080 Promo Posters + Contact Sheet + 30-Day Rollout Pack",
    tierAccess: "free",
    estimatedTurnaround: "2–4 days",
    description:
      "Complete dark-editorial 10-post 1080×1080 artist promo pack (gig, club, weekend tour, artist poster, out now, booking, mixtape/download, listening party, social promo, recap) plus coordinated 30-day release rollout graphics.",
    published: true,
    recommendedStage: "launch",
    requestType: "Release Rollout Graphics",
    serviceName: "10-Post Artist Promo Pack & Release Rollout Suite",
    linkedReleaseTab: "promotion",
    accessType: "included_in_membership",
    actionMode: "open_tool",
    destinationSection: "releases",
  },
  {
    id: "streaming-banners",
    title: "DSP Profile Headers & Storefront Banners",
    category: "social_promo",
    deliverableFormat: "Spotify Header, Apple Music, YouTube Banner",
    tierAccess: "free",
    estimatedTurnaround: "2–3 days",
    description:
      "Platform-compliant profile header updates aligned with your upcoming release aesthetic.",
    published: true,
    recommendedStage: "pre_release",
    requestType: "Release Rollout Graphics",
    serviceName: "DSP Profile Headers & Storefront Banners",
    linkedReleaseTab: "promotion",
    accessType: "studio_service",
    actionMode: "commission",
    destinationSection: "promotion-deliverables",
  },
  {
    id: "press-kit-epk",
    title: "Artist Press Kit & Bio Deck",
    category: "press_media",
    deliverableFormat: "Editorial PDF + Web Press Kit Assets",
    tierAccess: "free",
    estimatedTurnaround: "3–5 days",
    description:
      "Editorial biography layout, press photo framing, and pitch one-sheet ready for media outlets.",
    published: true,
    recommendedStage: "evergreen",
    requestType: "EPK / Press Kit",
    serviceName: "Artist Press Kit & Bio Deck",
    linkedReleaseTab: "overview",
    accessType: "included_in_membership",
    actionMode: "open_tool",
    destinationSection: "documents",
  },
  {
    id: "pitch-one-sheet",
    title: "Curator & Radio Pitch One-Sheet",
    category: "press_media",
    deliverableFormat: "Clean 1-Page Editorial PDF + Track Credits",
    tierAccess: "pro",
    estimatedTurnaround: "2–4 days",
    description:
      "Concise release summary pairing sonic direction, cover art, and key press angles.",
    published: true,
    recommendedStage: "pre_release",
    requestType: "EPK / Press Kit",
    serviceName: "Curator & Radio Pitch One-Sheet",
    linkedReleaseTab: "overview",
    accessType: "studio_service",
    actionMode: "commission",
    destinationSection: "documents",
  },
  {
    id: "short-form-teasers",
    title: "Short-Form Teaser Reels & Sound Hooks",
    category: "motion_visual",
    deliverableFormat: "3× 9:16 Vertical Cuts (TikTok / Reels / Shorts)",
    tierAccess: "pro",
    estimatedTurnaround: "4–6 days",
    description:
      "Edited vertical lyric and sound hook clips framing audio moments for discovery platforms.",
    published: true,
    recommendedStage: "post_release",
    requestType: "Teaser Video",
    serviceName: "Short-Form Teaser Reels & Sound Hooks",
    linkedReleaseTab: "promotion",
    accessType: "studio_service",
    actionMode: "commission",
    destinationSection: "promotion-deliverables",
  },
];

export function resolveArtistCreativeCatalog(
  overrides?: Array<Partial<ArtistCreativeProductItem>> | null
): ArtistCreativeProductItem[] {
  const base = MASTER_CREATIVE_CATALOG_ITEMS.map((item) => ({ ...item }));
  if (!Array.isArray(overrides) || overrides.length === 0) {
    return base;
  }
  const byId = new Map<string, ArtistCreativeProductItem>();
  for (const item of base) byId.set(item.id, item);

  for (const raw of overrides) {
    if (!raw || typeof raw !== "object" || !raw.id) continue;
    const id = String(raw.id);
    const prev = byId.get(id);
    if (prev) {
      byId.set(id, {
        ...prev,
        title: typeof raw.title === "string" && raw.title.trim() ? raw.title.trim() : prev.title,
        category:
          raw.category &&
          ["release_artwork", "motion_visual", "social_promo", "press_media"].includes(raw.category)
            ? raw.category
            : prev.category,
        deliverableFormat:
          typeof raw.deliverableFormat === "string" && raw.deliverableFormat.trim()
            ? raw.deliverableFormat.trim()
            : prev.deliverableFormat,
        tierAccess: raw.tierAccess === "pro" ? "pro" : raw.tierAccess === "free" ? "free" : prev.tierAccess,
        estimatedTurnaround:
          typeof raw.estimatedTurnaround === "string" && raw.estimatedTurnaround.trim()
            ? raw.estimatedTurnaround.trim()
            : prev.estimatedTurnaround,
        description:
          typeof raw.description === "string" && raw.description.trim()
            ? raw.description.trim()
            : prev.description,
        published: typeof raw.published === "boolean" ? raw.published : prev.published,
        accessType:
          raw.accessType &&
          ["included_in_membership", "paid_product", "studio_service"].includes(raw.accessType)
            ? raw.accessType
            : prev.accessType,
        actionMode:
          raw.actionMode && ["open_tool", "upgrade", "commission"].includes(raw.actionMode)
            ? raw.actionMode
            : prev.actionMode,
        destinationSection:
          typeof raw.destinationSection === "string" && raw.destinationSection.trim()
            ? raw.destinationSection.trim()
            : prev.destinationSection,
      });
    } else if (typeof raw.title === "string" && raw.title.trim()) {
      byId.set(id, {
        id,
        title: raw.title.trim(),
        category:
          raw.category &&
          ["release_artwork", "motion_visual", "social_promo", "press_media"].includes(raw.category)
            ? raw.category
            : "release_artwork",
        deliverableFormat: String(raw.deliverableFormat || "Custom Studio Deliverable").trim(),
        tierAccess: raw.tierAccess === "pro" ? "pro" : "free",
        estimatedTurnaround: String(raw.estimatedTurnaround || "3–5 days").trim(),
        description: String(raw.description || "").trim(),
        published: raw.published !== false,
        recommendedStage: raw.recommendedStage || "launch",
        requestType: String(raw.requestType || raw.title).trim(),
        serviceName: String(raw.serviceName || raw.title).trim(),
        linkedReleaseTab: raw.linkedReleaseTab || "promotion",
        accessType: raw.accessType || "studio_service",
        actionMode: raw.actionMode || "commission",
        destinationSection: raw.destinationSection || "promotion-deliverables",
      });
    }
  }

  return Array.from(byId.values());
}

export function sanitizeDirectionsForArtist(directions: any[]) {
  return (directions || [])
    .filter((d) => d && d.enabled !== false)
    .map((d) => ({
      id: d.id,
      name: d.name,
      familyLabel: d.familyLabel,
      tagline: d.tagline,
      swatchHexes: Array.isArray(d.swatchHexes) ? d.swatchHexes : [],
      tierAccess: d.tierAccess === "pro" ? "pro" : "free",
      featured: Boolean(d.featured),
      sortOrder: typeof d.sortOrder === "number" ? d.sortOrder : 99,
    }));
}
