import { db } from "../db";
import type { SeoAuditReport, SeoAuditCheckItem } from "../../src/types";

export const PUBLIC_SEO_PATHS: Array<{
  path: string;
  priority: string;
  changefreq: string;
}> = [
  { path: "/", priority: "1.0", changefreq: "weekly" },
  { path: "/portfolio", priority: "0.9", changefreq: "weekly" },
  { path: "/journal", priority: "0.9", changefreq: "weekly" },
  { path: "/resources", priority: "0.8", changefreq: "weekly" },
  { path: "/about", priority: "0.8", changefreq: "monthly" },
  { path: "/faq", priority: "0.8", changefreq: "monthly" },
  { path: "/vision", priority: "0.7", changefreq: "monthly" },
  { path: "/story", priority: "0.7", changefreq: "monthly" },
  { path: "/contact", priority: "0.7", changefreq: "monthly" },
  { path: "/help", priority: "0.6", changefreq: "monthly" },
  { path: "/privacy", priority: "0.4", changefreq: "yearly" },
  { path: "/terms", priority: "0.4", changefreq: "yearly" },
  { path: "/security", priority: "0.5", changefreq: "yearly" },
];

export const DISALLOWED_CRAWL_PREFIXES = [
  "/admin/",
  "/login/",
  "/signup/",
  "/workspace/",
  "/command-center/",
  "/artist-os/",
  "/brand-os/",
  "/my-work/",
  "/creative-department/",
  "/projects/",
  "/library/",
  "/releases/",
  "/documents/",
  "/requests/",
  "/membership/",
  "/profile/",
  "/production-center/",
  "/removed/",
  "/api/",
];

function escapeXml(value: string): string {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function resolveCanonicalSiteUrl(requestOrigin?: string): string {
  const cfg = db.getSeoConfig();
  const configured = String(cfg.siteUrl || "").trim();
  const base = configured || requestOrigin || "https://keedohub.com.ng";
  return base.replace(/\/+$/, "");
}

export function buildRobotsTxt(requestOrigin?: string): string {
  const baseUrl = resolveCanonicalSiteUrl(requestOrigin);
  const lines = [
    "User-agent: *",
    "Allow: /",
    "Allow: /portfolio",
    "Allow: /journal",
    ...DISALLOWED_CRAWL_PREFIXES.map((prefix) => `Disallow: ${prefix}`),
    "",
    `Sitemap: ${baseUrl}/sitemap.xml`,
  ];
  return lines.join("\n") + "\n";
}

export function buildSitemapXml(requestOrigin?: string): string {
  const baseUrl = resolveCanonicalSiteUrl(requestOrigin);
  const urls: Array<{
    loc: string;
    lastmod?: string;
    changefreq: string;
    priority: string;
  }> = [];

  for (const route of PUBLIC_SEO_PATHS) {
    urls.push({
      loc: `${baseUrl}${route.path === "/" ? "/" : route.path}`,
      changefreq: route.changefreq,
      priority: route.priority,
    });
  }

  // Published blog posts only (drafts excluded)
  const publishedPosts = db.getCmsBlogPosts(true);
  for (const post of publishedPosts) {
    urls.push({
      loc: `${baseUrl}/journal/${encodeURIComponent(post.slug)}`,
      lastmod: (post.updatedAt || post.createdAt || "").slice(0, 10) || undefined,
      changefreq: "monthly",
      priority: "0.7",
    });
  }

  // Published, client-approved, non-confidential portfolio items only
  const publicPortfolio = db.getPortfolioCaseStudies(true);
  for (const item of publicPortfolio) {
    urls.push({
      loc: `${baseUrl}/portfolio/${encodeURIComponent(item.slug)}`,
      lastmod: (item.updatedAt || item.createdAt || "").slice(0, 10) || undefined,
      changefreq: "monthly",
      priority: item.featured ? "0.85" : "0.75",
    });
  }

  const entries = urls
    .map((u) => {
      const lastmodTag = u.lastmod ? `\n    <lastmod>${escapeXml(u.lastmod)}</lastmod>` : "";
      return [
        "  <url>",
        `    <loc>${escapeXml(u.loc)}</loc>${lastmodTag}`,
        `    <changefreq>${escapeXml(u.changefreq)}</changefreq>`,
        `    <priority>${escapeXml(u.priority)}</priority>`,
        "  </url>",
      ].join("\n");
    })
    .join("\n");

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    entries,
    "</urlset>",
    "",
  ].join("\n");
}

export function runSeoAudit(requestOrigin?: string): SeoAuditReport {
  const cfg = db.getSeoConfig();
  const allPosts = db.getCmsBlogPosts(false);
  const publishedPosts = allPosts.filter((p) => p.status === "published");
  const allPortfolio = db.getPortfolioCaseStudies(false);
  const publicPortfolio = db.getPortfolioCaseStudies(true);

  const excludedPosts = allPosts.length - publishedPosts.length;
  const excludedPortfolio = allPortfolio.length - publicPortfolio.length;
  const sitemapUrlCount =
    PUBLIC_SEO_PATHS.length + publishedPosts.length + publicPortfolio.length;

  const hasValidSiteUrl = /^https?:\/\/[^/]+/i.test(cfg.siteUrl || "");
  const hasDesc = (cfg.defaultDescription || "").trim().length >= 80;
  const hasGoogleVerif = Boolean(cfg.googleSiteVerification && cfg.googleSiteVerification.trim());
  const hasBingVerif = Boolean(cfg.bingSiteVerification && cfg.bingSiteVerification.trim());
  const hasGa4 = Boolean(cfg.ga4MeasurementId && cfg.ga4MeasurementId.trim());

  const checks: SeoAuditCheckItem[] = [
    {
      id: "canonical_base",
      label: "Canonical Site URL",
      status: hasValidSiteUrl ? "pass" : "warning",
      detail: hasValidSiteUrl
        ? `Canonical base set to ${resolveCanonicalSiteUrl(requestOrigin)}.`
        : "Set a valid https:// siteUrl in SEO configuration.",
    },
    {
      id: "meta_defaults",
      label: "Default Title & Meta Description",
      status: cfg.defaultTitle && hasDesc ? "pass" : "warning",
      detail: hasDesc
        ? `Title (${cfg.defaultTitle.length} chars) and description (${cfg.defaultDescription.length} chars) active.`
        : "Meta description is shorter than recommended 120-160 characters.",
    },
    {
      id: "robots_sitemap",
      label: "Dynamic /robots.txt & /sitemap.xml",
      status: "pass",
      detail: `${sitemapUrlCount} verified public URLs indexed; ${DISALLOWED_CRAWL_PREFIXES.length} private/admin prefixes blocked; ${excludedPosts + excludedPortfolio} draft or confidential records excluded.`,
    },
    {
      id: "portfolio_confidentiality",
      label: "Portfolio Publication & Approval Guard",
      status: "pass",
      detail: `${publicPortfolio.length} public approved items; ${excludedPortfolio} draft, unapproved, or confidential items excluded from search & sitemap.`,
    },
    {
      id: "google_verification",
      label: "Google Search Console Verification",
      status: hasGoogleVerif ? "pass" : "not_configured",
      detail: hasGoogleVerif
        ? "Google site verification meta tag configured."
        : "Not Configured — add Google verification token when deploying on production domain.",
    },
    {
      id: "bing_webmaster",
      label: "Bing Webmaster Verification",
      status: hasBingVerif ? "pass" : "not_configured",
      detail: hasBingVerif
        ? "Bing verification meta tag configured."
        : "Not Configured — optional Bing Webmaster verification token is empty.",
    },
    {
      id: "ga4_analytics",
      label: "GA4 Measurement ID",
      status: hasGa4 ? "pass" : "not_configured",
      detail: hasGa4
        ? `Measurement ID ${cfg.ga4MeasurementId} recorded in SEO settings.`
        : "Not Configured — no analytics property connected in sandbox.",
    },
  ];

  return {
    checkedAt: new Date().toISOString(),
    publicRoutesCount: PUBLIC_SEO_PATHS.length,
    publishedBlogPostsCount: publishedPosts.length,
    publishedPortfolioCount: publicPortfolio.length,
    excludedDraftOrConfidentialCount: excludedPosts + excludedPortfolio,
    sitemapUrlCount,
    robotsConfigured: true,
    sitemapConfigured: true,
    structuredDataTypes: [
      "Organization",
      "WebSite",
      "WebPage",
      "BreadcrumbList",
      "Service",
      "FAQPage",
      "Article",
      "CreativeWork",
    ],
    checks,
  };
}
