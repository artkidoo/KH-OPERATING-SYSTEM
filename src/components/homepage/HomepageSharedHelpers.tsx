import { useEffect, useState } from "react";
import type {
  ActiveTab,
  CmsBlogPost,
  HomepageSharedContentBundle,
  HomepageSharedMembershipTier,
  HomepageSharedStudioCapability,
  PortfolioCaseStudy,
} from "../../types";
import coverArtSpecimen from "../../assets/images/cover_art_direction_1796392256034.jpg";
import releaseCampaignSpecimen from "../../assets/images/release_campaign_system_1796392257820.jpg";
import brandIdentitySpecimen from "../../assets/images/brand_identity_system_1796392258397.jpg";
import executiveDossierSpecimen from "../../assets/images/executive_dossier_system_1796392258545.jpg";
import { JOURNAL_ARTICLES } from "../../data/journalArticlesData";

export const SPECIMEN_ASSETS = {
  coverArt: coverArtSpecimen,
  releaseCampaign: releaseCampaignSpecimen,
  brandIdentity: brandIdentitySpecimen,
  executiveDossier: executiveDossierSpecimen,
};

export interface ResolvedPortfolioCard {
  id: string;
  slug: string;
  track: "artist" | "brand";
  tag: string;
  title: string;
  subtitle: string;
  image: string;
  alt: string;
  badgeText: string;
  isIllustrativeSpecimen: boolean;
}

export function resolveHomepagePortfolioCards(
  portfolio: PortfolioCaseStudy[] | undefined,
  _activeRole: "artist" | "brand" = "artist",
  limit = 4
): ResolvedPortfolioCard[] {
  if (!Array.isArray(portfolio) || portfolio.length === 0) {
    return [];
  }

  const artistItems = portfolio.filter((p) => p.track === "artist");
  const pool = artistItems.length > 0 ? artistItems : portfolio;

  return pool.slice(0, limit).map((p, idx) => ({
    id: p.id,
    slug: p.slug,
    track: "artist",
    tag: `Artist Release · ${p.category}`,
    title: p.title,
    subtitle: p.summary,
    image:
      p.imageUrl || (idx % 2 === 0 ? coverArtSpecimen : releaseCampaignSpecimen),
    alt: p.title,
    badgeText: p.visibility === "anonymized" ? "Anonymized Artist Work" : "Approved Release Work",
    isIllustrativeSpecimen: false,
  }));
}

export interface ResolvedJournalCard {
  id: string;
  slug: string;
  pillar: "artist" | "brand" | "creative_intelligence";
  pillarLabel: string;
  franchise?: CmsBlogPost["franchise"];
  title: string;
  excerpt: string;
  readTime: string;
  publishedAt: string;
  thumbnailSvg: "release" | "dsp" | "brand" | "ai";
  coverImageKey?: CmsBlogPost["coverImageKey"];
  coverImageUrl?: string;
  coverCaption?: string;
  thumbnailStyle?: CmsBlogPost["thumbnailStyle"];
  author: CmsBlogPost["author"];
  viewCount?: number;
}

export function resolveHomepageJournalCards(
  posts: CmsBlogPost[] | undefined,
  limit = 3
): ResolvedJournalCard[] {
  if (Array.isArray(posts) && posts.length > 0) {
    return posts.slice(0, limit).map((p) => ({
      id: p.id,
      slug: p.slug,
      pillar: p.pillar,
      pillarLabel: p.pillarLabel,
      franchise: p.franchise,
      title: p.title,
      excerpt: p.excerpt,
      readTime: p.readTime,
      publishedAt: p.publishedAt,
      thumbnailSvg: p.thumbnailSvg || "release",
      coverImageKey: p.coverImageKey,
      coverImageUrl: p.coverImageUrl,
      coverCaption: p.coverCaption,
      thumbnailStyle: p.thumbnailStyle,
      author: p.author || { name: "KeedoHub Editorial", role: "Editorial", initials: "KH" },
      viewCount: typeof p.viewCount === "number" ? p.viewCount : 0,
    }));
  }
  return JOURNAL_ARTICLES.slice(0, limit).map((a) => ({
    id: a.id,
    slug: a.slug,
    pillar: a.pillar,
    pillarLabel: a.pillarLabel,
    title: a.title,
    excerpt: a.excerpt,
    readTime: a.readTime,
    publishedAt: a.publishedAt,
    thumbnailSvg: (a.thumbnailSvg as "release" | "dsp" | "brand" | "ai") || "release",
    author: a.author,
    viewCount: 0,
  }));
}

export function resolveHomepageStudios(
  studios: HomepageSharedStudioCapability[] | undefined,
  _activeRole: "artist" | "brand" = "artist"
): HomepageSharedStudioCapability[] {
  if (Array.isArray(studios) && studios.length > 0) {
    return studios;
  }

  return [
    {
      studio: "artwork",
      label: "Artwork & Cover Direction",
      description: "3000×3000 DSP-ready sleeves, tracklists, and high-resolution release visuals.",
      categories: ["cover-art", "visualizers", "packaging"],
    },
    {
      studio: "brand_asset",
      label: "Post-Release Promo & Content Systems",
      description: "Recurring promo clips, announcement frames, lyric reels, and ongoing release visual kits.",
      categories: ["promo-kits", "rollout-assets", "social"],
    },
    {
      studio: "motion",
      label: "Motion & Release Campaigns",
      description: "Spotify Canvas loops, countdown teasers, and multi-format promotional reels.",
      categories: ["motion-loop", "release-teaser", "social-cut"],
    },
    {
      studio: "document",
      label: "Press Kits & Release Dossiers",
      description: "Electronic press kits (EPKs), artist biographies, release timelines, and split sheets.",
      categories: ["epk", "press-kit", "release-schedule"],
    },
  ];
}

export function resolveHomepagePlanPair(
  plans: HomepageSharedMembershipTier[] | undefined,
  _activeRole: "artist" | "brand" = "artist"
): { freePlan: HomepageSharedMembershipTier; proPlan: HomepageSharedMembershipTier } {
  const list = Array.isArray(plans) ? plans : [];
  const freeKey = "artist_free";
  const proKey = "artist_pro";

  const freePlan = list.find((p) => p.plan === freeKey) || {
    plan: freeKey,
    label: "Artist Free",
    blurb: "Essential artist workspace, audio vault, Artist DNA, and release brief submissions.",
    storageMB: 2048,
    productionRequests: 3,
    revisions: 2,
    pricing: { monthlyUSD: 0, annualUSD: 0, monthlyNGN: 0, annualNGN: 0 },
  };

  const proPlan = list.find((p) => p.plan === proKey) || {
    plan: proKey,
    label: "Artist Pro",
    blurb: "Priority studio production queue, expanded promo packs, bulk exports, and dedicated QA.",
    storageMB: 51200,
    productionRequests: 100,
    revisions: 5,
    pricing: { monthlyUSD: 19, annualUSD: 190, monthlyNGN: 25000, annualNGN: 250000 },
  };

  return { freePlan, proPlan };
}

export function navigateToPortfolioSlug(
  slug: string,
  setActiveTab: (tab: ActiveTab, section?: string) => void
) {
  if (typeof window !== "undefined") {
    window.history.pushState(
      { tab: "portfolio", slug },
      "",
      `/portfolio/${encodeURIComponent(slug)}`
    );
  }
  setActiveTab("portfolio");
}

export function navigateToJournalSlug(
  slug: string,
  setActiveTab: (tab: ActiveTab, section?: string) => void
) {
  if (typeof window !== "undefined") {
    window.history.pushState(
      { tab: "journal", slug },
      "",
      `/journal/${encodeURIComponent(slug)}`
    );
  }
  setActiveTab("journal");
}

export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mql = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(mql.matches);
    update();
    if (typeof mql.addEventListener === "function") {
      mql.addEventListener("change", update);
      return () => mql.removeEventListener("change", update);
    }
    mql.addListener?.(update);
    return () => mql.removeListener?.(update);
  }, []);

  return reduced;
}

export function formatStorageQuotaLabel(storageMB: number): string {
  if (storageMB >= 1024) {
    const gb = Math.round((storageMB / 1024) * 10) / 10;
    return `${gb} GB`;
  }
  return `${storageMB} MB`;
}

export function formatMonthlyPriceSummary(plan: HomepageSharedMembershipTier): string {
  const usd = plan.pricing?.monthlyUSD ?? 0;
  const ngn = plan.pricing?.monthlyNGN ?? 0;
  if (usd <= 0 && ngn <= 0) return "Free";
  const ngnPart = ngn > 0 ? `₦${ngn.toLocaleString()}` : "";
  const usdPart = usd > 0 ? `$${usd}` : "";
  return [usdPart, ngnPart].filter(Boolean).join(" · ") + "/mo";
}

export function hasNoticeBanner(sharedContent?: HomepageSharedContentBundle): boolean {
  return Boolean(
    sharedContent?.systemNoticeBanner?.enabled && sharedContent.systemNoticeBanner.text?.trim()
  );
}
