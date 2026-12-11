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
  activeRole: "artist" | "brand",
  limit = 4
): ResolvedPortfolioCard[] {
  if (!Array.isArray(portfolio) || portfolio.length === 0) {
    return [];
  }

  const source: ResolvedPortfolioCard[] = portfolio
    .slice(0, Math.max(limit, 4))
    .map((p, idx) => ({
      id: p.id,
      slug: p.slug,
      track: p.track,
      tag: `${p.track === "artist" ? "Artist Track" : "Business Track"} · ${p.category}`,
      title: p.title,
      subtitle: p.summary,
      image:
        p.imageUrl ||
        (p.track === "artist"
          ? idx % 2 === 0
            ? coverArtSpecimen
            : releaseCampaignSpecimen
          : idx % 2 === 0
            ? brandIdentitySpecimen
            : executiveDossierSpecimen),
      alt: p.title,
      badgeText: p.visibility === "anonymized" ? "Anonymized Client Work" : "Approved Client Work",
      isIllustrativeSpecimen: false,
    }));

  return [...source]
    .sort((a, b) => (a.track === activeRole ? -1 : b.track === activeRole ? 1 : 0))
    .slice(0, limit);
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
  activeRole: "artist" | "brand"
): HomepageSharedStudioCapability[] {
  const list =
    Array.isArray(studios) && studios.length > 0
      ? studios
      : [
          {
            studio: "artwork",
            label: "Artwork & Cover Direction",
            description: "3000×3000 DSP-ready sleeves, tracklists, and high-resolution editorial visuals.",
            categories: ["cover-art", "visualizers", "packaging"],
          },
          {
            studio: "brand_asset",
            label: "Brand Systems & Identity",
            description: "Vector logos, calibrated color tokens, typography rules, and campaign kits.",
            categories: ["brand-identity", "marketing-kits", "social"],
          },
          {
            studio: "motion",
            label: "Motion & Release Campaigns",
            description: "Spotify Canvas loops, countdown teasers, and multi-format promotional reels.",
            categories: ["motion-loop", "release-teaser", "social-cut"],
          },
          {
            studio: "document",
            label: "Executive Dossiers & EPKs",
            description: "Press kits, company profiles, commercial proposals, and investor decks.",
            categories: ["epk", "proposals", "company-profile"],
          },
        ];

  if (activeRole === "brand") {
    return [...list].sort((a, b) =>
      a.studio.includes("brand") || a.studio.includes("document")
        ? -1
        : b.studio.includes("brand") || b.studio.includes("document")
          ? 1
          : 0
    );
  }
  return list;
}

export function resolveHomepagePlanPair(
  plans: HomepageSharedMembershipTier[] | undefined,
  activeRole: "artist" | "brand"
): { freePlan: HomepageSharedMembershipTier; proPlan: HomepageSharedMembershipTier } {
  const list = Array.isArray(plans) ? plans : [];
  const freeKey = activeRole === "brand" ? "brand_free" : "artist_free";
  const proKey = activeRole === "brand" ? "brand_pro" : "artist_pro";

  const freePlan = list.find((p) => p.plan === freeKey) || {
    plan: freeKey,
    label: activeRole === "brand" ? "Brand Free" : "Artist Free",
    blurb: "Essential creative workspace, storage vault, and studio brief submissions.",
    storageMB: 2048,
    productionRequests: 3,
    revisions: 2,
    pricing: { monthlyUSD: 0, annualUSD: 0, monthlyNGN: 0, annualNGN: 0 },
  };

  const proPlan = list.find((p) => p.plan === proKey) || {
    plan: proKey,
    label: activeRole === "brand" ? "Brand Pro" : "Artist Pro",
    blurb: "Priority studio queue, full creative systems, bulk exports, and dedicated QA.",
    storageMB: 51200,
    productionRequests: 100,
    revisions: 5,
    pricing:
      activeRole === "brand"
        ? { monthlyUSD: 49, annualUSD: 490, monthlyNGN: 65000, annualNGN: 650000 }
        : { monthlyUSD: 19, annualUSD: 190, monthlyNGN: 25000, annualNGN: 250000 },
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
