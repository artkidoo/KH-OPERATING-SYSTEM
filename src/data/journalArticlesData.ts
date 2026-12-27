export type JournalPillar =
  | "all"
  | "music_news"
  | "artist_releases"
  | "features_stories"
  // Legacy read-only values mapped safely into the 3 canonical categories
  | "nigeria_radar"
  | "global_radar"
  | "craft"
  | "opportunities"
  | "artist"
  | "brand"
  | "creative_intelligence";

export type CanonicalEditorialCategory =
  | "music_news"
  | "artist_releases"
  | "features_stories";

export const CANONICAL_EDITORIAL_CATEGORIES: ReadonlyArray<{
  id: CanonicalEditorialCategory;
  label: string;
}> = [
  { id: "music_news", label: "Music News" },
  { id: "artist_releases", label: "Artist Releases" },
  { id: "features_stories", label: "Features & Stories" },
];

export function normalizeEditorialCategory(
  raw?: string | null
): CanonicalEditorialCategory {
  const value = String(raw || "").trim().toLowerCase();
  if (value === "artist_releases" || value === "release") {
    return "artist_releases";
  }
  if (
    value === "music_news" ||
    value === "nigeria_radar" ||
    value === "global_radar" ||
    value === "opportunities" ||
    value === "news"
  ) {
    return "music_news";
  }
  return "features_stories";
}

export function getEditorialCategoryLabel(raw?: string | null): string {
  const cat = normalizeEditorialCategory(raw);
  if (cat === "artist_releases") return "Artist Releases";
  if (cat === "music_news") return "Music News";
  return "Features & Stories";
}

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
  sourceName?: string;
  sourceUrl?: string;
  ctaText: string;
  ctaAction: "artist_signup" | "brand_signup";
}

// Local fallback archive stays empty in production; only admin-approved & published backend stories appear.
export const JOURNAL_ARTICLES: JournalArticle[] = [];
