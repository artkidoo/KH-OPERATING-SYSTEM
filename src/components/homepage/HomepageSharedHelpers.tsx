import { useEffect, useState } from "react";
import type {
  ActiveTab,
  BillingCurrency,
  BillingInterval,
  CmsBlogPost,
  HomepageSharedContentBundle,
  HomepageSharedMembershipTier,
  HomepageSharedStudioCapability,
  PortfolioCaseStudy,
  ReleaseActivationPackageItem,
} from "../../types";
import coverArtSpecimen from "../../assets/images/cover_art_direction_1796392256034.jpg";
import releaseCampaignSpecimen from "../../assets/images/release_campaign_system_1796392257820.jpg";
import brandIdentitySpecimen from "../../assets/images/brand_identity_system_1796392258397.jpg";
import executiveDossierSpecimen from "../../assets/images/executive_dossier_system_1796392258545.jpg";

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
  pillar: string;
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
  if (!Array.isArray(posts) || posts.length === 0) {
    return [];
  }
  return posts
    .filter((p) => p.pillar !== "brand" && p.status !== "draft")
    .slice(0, limit)
    .map((p) => ({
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

const DEFAULT_ARTIST_PRO_PLAN: HomepageSharedMembershipTier = {
  plan: "artist_pro",
  tier: "pro",
  availability: "active",
  purchasable: true,
  label: "Artist Pro",
  blurb: "Full Artist Workspace for active independent artists releasing and growing consistently.",
  audienceDescription: "For independent artists shipping singles, EPs, and building consistent everyday content.",
  storageMB: 51200,
  productionRequests: 10,
  revisions: 5,
  contentStudioMonthlyLimit: 25,
  features: [
    "50 GB master release & asset library storage",
    "Artist Content Studio access (25 saved creations / month)",
    "Full Opportunities discovery & submission workspace",
    "EPK packaging, motion kit generator & growth intelligence",
    "10 studio briefs per 30-day cycle · 5 revision rounds per job",
  ],
  pricing: { monthlyUSD: 14.99, annualUSD: 149, monthlyNGN: 20000, annualNGN: 200000 },
};

const DEFAULT_ARTIST_PREMIER_PLAN: HomepageSharedMembershipTier = {
  plan: "artist_premier",
  tier: "premier",
  availability: "active",
  purchasable: true,
  label: "Artist Premier",
  blurb: "Higher-capacity Artist Workspace with expanded Content Studio allowances, priority intake, and team controls.",
  audienceDescription: "For high-output artists, teams, and multi-release eras needing larger monthly allowances.",
  storageMB: 153600,
  productionRequests: 30,
  revisions: 8,
  contentStudioMonthlyLimit: 100,
  features: [
    "Everything in Artist Pro, plus:",
    "150 GB master release & asset library storage",
    "Expanded Artist Content Studio allowance (100 saved creations / month)",
    "30 studio briefs per 30-day cycle · 8 revision rounds per job",
    "Multi-collaborator workspace sharing & priority production queue",
  ],
  pricing: { monthlyUSD: 24.99, annualUSD: 249, monthlyNGN: 34000, annualNGN: 340000 },
};

const DEFAULT_HOMEPAGE_ACTIVATION_TIERS: ReleaseActivationPackageItem[] = [
  {
    key: "single",
    label: "Single Release Kit",
    trackRangeLabel: "1 track",
    priceUSD: 10,
    priceNGN: 15000,
    summary: "30-day rollout, 10-post Promo Pack, and full-res campaign kit for 1 track.",
    deliverables: [],
    excludesNote: "DSP audio distribution is separate.",
  },
  {
    key: "two_track",
    label: "Two-Track Release Kit",
    trackRangeLabel: "2 tracks",
    priceUSD: 15,
    priceNGN: 22500,
    summary: "Dual-track rollout cadence, 10-post Promo Pack, and dual spotlights.",
    deliverables: [],
    excludesNote: "DSP audio distribution is separate.",
  },
  {
    key: "ep",
    label: "EP Release Kit",
    trackRangeLabel: "3–6 tracks",
    priceUSD: 20,
    priceNGN: 30000,
    summary: "Multi-track EP rollout calendar, tracklist spotlights, and campaign assets.",
    deliverables: [],
    excludesNote: "DSP audio distribution is separate.",
  },
  {
    key: "album",
    label: "Album Release Kit",
    trackRangeLabel: "7+ tracks",
    priceUSD: 30,
    priceNGN: 45000,
    isFromPrice: true,
    summary: "Full-length album era activation kit, 10-post Promo Pack, and era narrative.",
    deliverables: [],
    excludesNote: "Starting at $30 / ₦45,000. DSP audio distribution is separate.",
  },
];

export function resolveHomepageArtistPlans(
  plans: HomepageSharedMembershipTier[] | undefined,
  releaseActivationPackages?: ReleaseActivationPackageItem[]
): {
  proPlan: HomepageSharedMembershipTier;
  premierPlan: HomepageSharedMembershipTier;
  activationTiers: ReleaseActivationPackageItem[];
} {
  const list = Array.isArray(plans) ? plans : [];
  const proMatch = list.find((p) => p.plan === "artist_pro");
  const premierMatch = list.find((p) => p.plan === "artist_premier");

  const proPlan: HomepageSharedMembershipTier = proMatch
    ? {
        ...DEFAULT_ARTIST_PRO_PLAN,
        ...proMatch,
        pricing: {
          ...DEFAULT_ARTIST_PRO_PLAN.pricing!,
          ...(proMatch.pricing || {}),
        },
        features:
          Array.isArray(proMatch.features) && proMatch.features.length > 0
            ? proMatch.features
            : DEFAULT_ARTIST_PRO_PLAN.features,
      }
    : DEFAULT_ARTIST_PRO_PLAN;

  const premierPlan: HomepageSharedMembershipTier = premierMatch
    ? {
        ...DEFAULT_ARTIST_PREMIER_PLAN,
        ...premierMatch,
        pricing: {
          ...DEFAULT_ARTIST_PREMIER_PLAN.pricing!,
          ...(premierMatch.pricing || {}),
        },
        features:
          Array.isArray(premierMatch.features) && premierMatch.features.length > 0
            ? premierMatch.features
            : DEFAULT_ARTIST_PREMIER_PLAN.features,
      }
    : DEFAULT_ARTIST_PREMIER_PLAN;

  const activationTiers =
    Array.isArray(releaseActivationPackages) && releaseActivationPackages.length > 0
      ? releaseActivationPackages
      : DEFAULT_HOMEPAGE_ACTIVATION_TIERS;

  return { proPlan, premierPlan, activationTiers };
}

export function formatHomepageCurrency(amount: number, currency: BillingCurrency): string {
  if (currency === "NGN") {
    return `₦${Math.round(amount).toLocaleString("en-NG")}`;
  }
  const hasFraction = Math.abs(amount - Math.round(amount)) > 0.001;
  return hasFraction ? `$${amount.toFixed(2)}` : `$${Math.round(amount).toLocaleString("en-US")}`;
}

export function formatHomepagePlanPrice(
  plan: HomepageSharedMembershipTier,
  currency: BillingCurrency,
  interval: BillingInterval
): string {
  const pricing = plan.pricing;
  if (!pricing) return "—";
  const amount =
    currency === "NGN"
      ? interval === "annual"
        ? pricing.annualNGN
        : pricing.monthlyNGN
      : interval === "annual"
      ? pricing.annualUSD
      : pricing.monthlyUSD;
  return formatHomepageCurrency(amount, currency);
}

export function computeHomepagePlanSavings(
  plan: HomepageSharedMembershipTier,
  currency: BillingCurrency
): { amount: number; pct: number; annualAmount: number } {
  const pricing = plan.pricing;
  if (!pricing) return { amount: 0, pct: 0, annualAmount: 0 };
  const monthly = currency === "NGN" ? pricing.monthlyNGN : pricing.monthlyUSD;
  const annual = currency === "NGN" ? pricing.annualNGN : pricing.annualUSD;
  const fullYear = Math.round(monthly * 12 * 100) / 100;
  const savings = Math.max(0, Math.round((fullYear - annual) * 100) / 100);
  const pct = fullYear > 0 ? Math.round((savings / fullYear) * 100) : 0;
  return { amount: savings, pct, annualAmount: annual };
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

export function formatMonthlyPriceSummary(
  plan: HomepageSharedMembershipTier,
  currency: BillingCurrency = "USD"
): string {
  const pricing = plan.pricing;
  if (!pricing) return "";
  const val = currency === "NGN" ? pricing.monthlyNGN : pricing.monthlyUSD;
  if (val <= 0) return "";
  return `${formatHomepageCurrency(val, currency)}/mo`;
}

export function hasNoticeBanner(sharedContent?: HomepageSharedContentBundle): boolean {
  return Boolean(
    sharedContent?.systemNoticeBanner?.enabled && sharedContent.systemNoticeBanner.text?.trim()
  );
}
