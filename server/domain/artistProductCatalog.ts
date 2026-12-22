export type ArtistCatalogAccessType =
  | "included_in_membership"
  | "paid_product"
  | "studio_service";

export type ArtistCatalogActionMode = "open_tool" | "upgrade" | "commission" | "locked";

export type EvergreenAccessState =
  | "available"
  | "upgrade_required"
  | "locked_admin_approval";

export interface EvergreenAccessConfig {
  engineApproved: boolean;
  approvedProductIds: string[];
  revokedProductIds: string[];
  notes?: string;
  updatedAt?: string;
  updatedBy?: string;
}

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
  linkedReleaseTab?: "creative" | "content" | "overview" | "artwork" | "promotion" | "links" | "results";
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
  linkedReleaseTab?: "creative" | "content" | "overview" | "artwork" | "promotion" | "links" | "results";
}

export const MASTER_SELF_SERVE_TOOLS: ArtistSelfServeToolItem[] = [
  {
    id: "tool-release-campaign-kit",
    title: "30-Day Release Campaign Kit",
    category: "Release Rollout",
    description:
      "Create and preview every release for free, then activate release-specific campaign deliverables, 10-post Promo Pack, and rollout copy per release (Single $10 · Two-Track $15 · EP $20 · Album from $30).",
    accessType: "included_in_membership",
    accessLabel: "From $10 / Release",
    destinationSection: "releases",
    linkedReleaseTab: "creative",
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

/**
 * 8 Artist Content Studio Systems — permanent year-round creative systems
 * designed for active artists BETWEEN and OUTSIDE release cycles (distinct from
 * release-specific rollout kits inside Releases).
 */
export const MASTER_CREATIVE_CATALOG_ITEMS: ArtistCreativeProductItem[] = [
  {
    id: "evergreen-visual-world-kit",
    title: "Signature Visual World & Grid System",
    category: "release_artwork",
    deliverableFormat: "Editable IG/TikTok Grids, Type System & Moodboard Pack",
    tierAccess: "free",
    estimatedTurnaround: "2–4 days",
    description:
      "Cohesive visual identity kit matched to your Artist DNA so every non-release studio diary, portrait, or announcement looks unmistakably yours.",
    published: true,
    recommendedStage: "evergreen",
    requestType: "Artist Content Studio",
    serviceName: "Signature Visual World & Grid System",
    accessType: "studio_service",
    actionMode: "commission",
    destinationSection: "content-studio",
  },
  {
    id: "evergreen-shortform-series",
    title: "Recurring Short-Form Video Series Formats",
    category: "motion_visual",
    deliverableFormat: "5× Weekly Vertical Series Packaging + Hook Frames (9:16)",
    tierAccess: "free",
    estimatedTurnaround: "3–5 days",
    description:
      "Repeatable weekly series formats (studio breakdowns, acoustic flips, storytellers) so you publish consistently even between singles.",
    published: true,
    recommendedStage: "evergreen",
    requestType: "Artist Content Studio",
    serviceName: "Recurring Short-Form Video Series Formats",
    accessType: "studio_service",
    actionMode: "commission",
    destinationSection: "content-studio",
  },
  {
    id: "evergreen-catalog-revival",
    title: "Back-Catalog Revival & Throwback Engine",
    category: "social_promo",
    deliverableFormat: "6× Deep-Cut Clips, Story Cards & Anniversary Prompts",
    tierAccess: "free",
    estimatedTurnaround: "2–4 days",
    description:
      "Repackage earlier songs, live gems, and fan favorites into fresh discovery moments year-round without waiting on a new drop.",
    published: true,
    recommendedStage: "evergreen",
    requestType: "Artist Content Studio",
    serviceName: "Back-Catalog Revival & Throwback Engine",
    accessType: "studio_service",
    actionMode: "commission",
    destinationSection: "content-studio",
  },
  {
    id: "evergreen-live-tour-kit",
    title: "Live Set, Residency & Tour Visual Suite",
    category: "motion_visual",
    deliverableFormat: "Stage Loops + Gig Announcement Cards + Post-Show Recap Kit",
    tierAccess: "pro",
    estimatedTurnaround: "4–6 days",
    description:
      "Live performance creative built for festival bills, intimate showcases, college runs, and ticketed nights outside release campaigns.",
    published: true,
    recommendedStage: "evergreen",
    requestType: "Live & Touring Visuals",
    serviceName: "Live Set, Residency & Tour Visual Suite",
    accessType: "studio_service",
    actionMode: "commission",
    destinationSection: "content-studio",
  },
  {
    id: "evergreen-fan-club-drops",
    title: "Fan Community, Broadcast & SMS Drop Series",
    category: "social_promo",
    deliverableFormat: "Monthly Community Dispatches + Behind-the-Scenes Cards",
    tierAccess: "free",
    estimatedTurnaround: "2–3 days",
    description:
      "Always-on superfan engagement kits built for IG Broadcast Channels, WhatsApp communities, Discord, and mailing list check-ins.",
    published: true,
    recommendedStage: "evergreen",
    requestType: "Artist Content Studio",
    serviceName: "Fan Community, Broadcast & SMS Drop Series",
    accessType: "studio_service",
    actionMode: "commission",
    destinationSection: "content-studio",
  },
  {
    id: "evergreen-dsp-storefront-refresh",
    title: "DSP Profile & Channel Art Refresh",
    category: "release_artwork",
    deliverableFormat: "Spotify Artist Header + Apple Music + YouTube Channel Banner",
    tierAccess: "free",
    estimatedTurnaround: "2–3 days",
    description:
      "Keep Spotify for Artists, Apple Music, and YouTube looking current with seasonal artist-era photography and clean cropping.",
    published: true,
    recommendedStage: "evergreen",
    requestType: "DSP Storefront Refresh",
    serviceName: "DSP Profile & Channel Art Refresh",
    accessType: "studio_service",
    actionMode: "commission",
    destinationSection: "content-studio",
  },
  {
    id: "evergreen-sync-brand-lookbook",
    title: "Sync, Brand & Talent Buyer Showcase Deck",
    category: "press_media",
    deliverableFormat: "Editorial Visual Lookbook + Sonic Identity Dossier (PDF)",
    tierAccess: "pro",
    estimatedTurnaround: "4–6 days",
    description:
      "Year-round creative showcase built to pitch music supervisors, brand partners, festival bookers, and booking agencies.",
    published: true,
    recommendedStage: "evergreen",
    requestType: "Lookbook / Showcase",
    serviceName: "Sync, Brand & Talent Buyer Showcase Deck",
    accessType: "studio_service",
    actionMode: "commission",
    destinationSection: "content-studio",
  },
  {
    id: "evergreen-story-press-moments",
    title: "Always-On Artist Story & Press Portrait Kit",
    category: "press_media",
    deliverableFormat: "5× Documentary Story Frames + Editorial Quote & Milestone Cards",
    tierAccess: "pro",
    estimatedTurnaround: "3–5 days",
    description:
      "Highlight songwriting roots, city scenes, creative process, and verified career moments to fuel year-round storytelling.",
    published: true,
    recommendedStage: "evergreen",
    requestType: "Artist Content Studio",
    serviceName: "Always-On Artist Story & Press Portrait Kit",
    accessType: "studio_service",
    actionMode: "commission",
    destinationSection: "content-studio",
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
            : "social_promo",
        deliverableFormat: String(raw.deliverableFormat || "Artist Content Studio System").trim(),
        tierAccess: raw.tierAccess === "pro" ? "pro" : "free",
        estimatedTurnaround: String(raw.estimatedTurnaround || "3–5 days").trim(),
        description: String(raw.description || "").trim(),
        published: raw.published !== false,
        recommendedStage: raw.recommendedStage || "evergreen",
        requestType: String(raw.requestType || raw.title).trim(),
        serviceName: String(raw.serviceName || raw.title).trim(),
        linkedReleaseTab: raw.linkedReleaseTab || "creative",
        accessType: raw.accessType || "studio_service",
        actionMode: raw.actionMode || "commission",
        destinationSection: raw.destinationSection || "content-studio",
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

export function normalizeEvergreenAccess(raw: any): EvergreenAccessConfig {
  const src = raw && typeof raw === "object" ? raw : {};
  const uniqStrings = (arr: any): string[] =>
    Array.isArray(arr)
      ? Array.from(
          new Set(
            arr
              .map((v) => (typeof v === "string" ? v.trim() : ""))
              .filter(Boolean)
          )
        )
      : [];
  return {
    engineApproved: src.engineApproved === true,
    approvedProductIds: uniqStrings(src.approvedProductIds),
    revokedProductIds: uniqStrings(src.revokedProductIds),
    ...(typeof src.notes === "string" && src.notes.trim()
      ? { notes: src.notes.trim().slice(0, 500) }
      : {}),
    ...(typeof src.updatedAt === "string" && src.updatedAt.trim()
      ? { updatedAt: src.updatedAt }
      : {}),
    ...(typeof src.updatedBy === "string" && src.updatedBy.trim()
      ? { updatedBy: src.updatedBy }
      : {}),
  };
}

export function evaluateEvergreenProductAccess(params: {
  product: ArtistCreativeProductItem;
  evergreenAccess?: Partial<EvergreenAccessConfig> | null;
  effectiveTier: "free" | "pro" | "premier";
}): {
  adminApproved: boolean;
  planEligible: boolean;
  eligibleForPlan: boolean;
  accessState: EvergreenAccessState;
  accessReason: string;
  accessType: ArtistCatalogAccessType;
  actionMode: ArtistCatalogActionMode;
  accessLabel: string;
} {
  const access = normalizeEvergreenAccess(params.evergreenAccess);
  const { product, effectiveTier } = params;
  const isRevoked = access.revokedProductIds.includes(product.id);
  const isExplicitlyApproved = access.approvedProductIds.includes(product.id);
  const adminApproved = !isRevoked && (access.engineApproved || isExplicitlyApproved);
  const isPaidTier = effectiveTier === "pro" || effectiveTier === "premier";
  const planEligible = isPaidTier || product.tierAccess === "free";

  if (!adminApproved) {
    return {
      adminApproved: false,
      planEligible,
      eligibleForPlan: planEligible,
      accessState: "locked_admin_approval",
      accessReason: isRevoked
        ? "This Artist Content Studio item is currently disabled for your workspace."
        : "Artist Content Studio access has not yet been enabled for this workspace by KeedoHub Admin.",
      accessType: product.accessType === "included_in_membership" ? "included_in_membership" : "studio_service",
      actionMode: "locked",
      accessLabel: "Pending Admin Approval",
    };
  }

  if (!planEligible) {
    return {
      adminApproved: true,
      planEligible: false,
      eligibleForPlan: false,
      accessState: "upgrade_required",
      accessReason: "Approved for your workspace. Upgrade to Pro or Premier to unlock this Artist Content Studio item.",
      accessType: "paid_product",
      actionMode: "upgrade",
      accessLabel: "Upgrade to Pro",
    };
  }

  const resolvedAccessType: ArtistCatalogAccessType =
    product.accessType === "included_in_membership"
      ? "included_in_membership"
      : "studio_service";

  return {
    adminApproved: true,
    planEligible: true,
    eligibleForPlan: true,
    accessState: "available",
    accessReason:
      resolvedAccessType === "included_in_membership"
        ? "Enabled for your workspace and included in your current plan."
        : "Enabled for your workspace and eligible on your plan. Open directly or commission studio fulfillment.",
    accessType: resolvedAccessType,
    actionMode: resolvedAccessType === "included_in_membership" ? "open_tool" : "commission",
    accessLabel:
      resolvedAccessType === "included_in_membership"
        ? "Included & Unlocked"
        : product.tierAccess === "pro"
        ? effectiveTier === "premier"
          ? "Unlocked on Premier"
          : "Unlocked on Pro"
        : "Unlocked · Studio Service",
  };
}

/**
 * Canonical ownership predicate: returns true if an asset record belongs
 * exclusively to a music release (and must NOT appear in non-release Library
 * or Artist Content Studio galleries).
 */
export function isReleaseOwnedAsset(asset: any): boolean {
  if (!asset || typeof asset !== "object") return false;
  if (typeof asset.releaseId === "string" && asset.releaseId.trim().length > 0) {
    return true;
  }
  const meta = asset.metadata && typeof asset.metadata === "object" ? asset.metadata : {};
  if (typeof meta.releaseId === "string" && meta.releaseId.trim().length > 0) {
    return true;
  }
  if (asset.category === "cover") return true;
  const source = String(meta.source || "").toLowerCase();
  if (
    source === "release_campaign_kit" ||
    source === "release_promo_pack" ||
    source === "release_upload" ||
    source === "release_cover" ||
    source === "release_audio"
  ) {
    return true;
  }
  if (meta.campaignDeliverableKey || meta.promoPostKey) return true;
  return false;
}

