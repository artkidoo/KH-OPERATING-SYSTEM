import { db } from "../db";
import type {
  SeoActionableIssue,
  SeoAuditReport,
  SeoAuditCheckItem,
  SeoPublicRouteDefault,
  SeoRouteAuditEntry,
  SeoPlatformConfig,
  SeoVerificationStates,
} from "../../src/types";

export const GA4_MEASUREMENT_ID_RE = /^G-[A-Z0-9]{6,15}$/;

export function validateGa4MeasurementId(raw: unknown): {
  valid: boolean;
  normalized: string;
  error?: string;
} {
  const trimmed = String(raw || "").trim();
  if (!trimmed) {
    return { valid: true, normalized: "" };
  }
  const upper = trimmed.toUpperCase();
  if (!GA4_MEASUREMENT_ID_RE.test(upper)) {
    return {
      valid: false,
      normalized: trimmed,
      error: "GA4 Measurement ID must use the G-XXXXXXXXXX format (6–15 alphanumeric characters after G-).",
    };
  }
  return { valid: true, normalized: upper };
}

export function validateSeoSiteUrl(raw: unknown): {
  valid: boolean;
  normalized: string;
  error?: string;
} {
  const trimmed = String(raw || "").trim().replace(/\/+$/, "");
  if (!trimmed) {
    return { valid: false, normalized: "", error: "Canonical siteUrl is required." };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return { valid: false, normalized: trimmed, error: "Canonical siteUrl must start with http:// or https://." };
    }
    return { valid: true, normalized: parsed.origin };
  } catch {
    return { valid: false, normalized: trimmed, error: "Canonical siteUrl must be a valid URL." };
  }
}

export const PUBLIC_ROUTE_DEFAULTS: SeoPublicRouteDefault[] = [
  {
    path: "/",
    label: "Home / Studio OS",
    defaultTitle: "KeedoHub — Creative Infrastructure for Music Artists",
    defaultDescription:
      "Consistent post-release promotion, cover artwork direction, content systems, press kits, and managed studio production for independent music artists.",
    schemaType: "WebSite",
    priority: "1.0",
    changefreq: "weekly",
  },
  {
    path: "/for-artists",
    label: "For Artists — Artist OS",
    defaultTitle: "For Artists — Release Architecture, Cover Art & Promo Content — KeedoHub",
    defaultDescription:
      "Plan music releases, organize Artist DNA, commission 3000x3000 DSP cover artwork, sustain promo content momentum, and protect master assets in one Artist OS.",
    schemaType: "WebPage",
    priority: "0.9",
    changefreq: "weekly",
  },
  {
    path: "/portfolio",
    label: "Portfolio & Case Studies",
    defaultTitle: "Artist Studio Portfolio & Visual Specimens — KeedoHub",
    defaultDescription:
      "Explore approved artist release direction, 3000x3000 cover art systems, Spotify Canvas suites, and press kits produced with KeedoHub Studio.",
    schemaType: "CollectionPage",
    priority: "0.9",
    changefreq: "weekly",
  },
  {
    path: "/journal",
    label: "KH / CULTURE — Editorial, Radar & Tools",
    defaultTitle: "KH / CULTURE — Music Release Intelligence & Artist Tools — KeedoHub",
    defaultDescription:
      "Editorial dispatches, release readiness guides, opportunities radar, and free planning playbooks built for independent music artists.",
    schemaType: "Blog",
    priority: "0.9",
    changefreq: "weekly",
  },
  {
    path: "/resources",
    label: "Curated Artist Resources",
    defaultTitle: "Artist Creative Resources & Release Playbooks — KeedoHub",
    defaultDescription:
      "Practical release, artwork specification, promotional cadence, and press kit frameworks curated for independent musicians.",
    schemaType: "CollectionPage",
    priority: "0.8",
    changefreq: "weekly",
  },
  {
    path: "/about",
    label: "About KeedoHub",
    defaultTitle: "About KeedoHub — Creative Infrastructure for Music Artists",
    defaultDescription:
      "Learn how KeedoHub combines Artist OS software with managed creative production so independent artists keep releasing and promoting consistently.",
    schemaType: "AboutPage",
    priority: "0.8",
    changefreq: "monthly",
  },
  {
    path: "/faq",
    label: "Frequently Asked Questions",
    defaultTitle: "FAQ — KeedoHub Artist OS, Artwork & Managed Production",
    defaultDescription:
      "Answers on Artist workspaces, 7-Pillar release readiness, 3000x3000 cover specs, post-release promo kits, split sheets, and master ownership.",
    schemaType: "FAQPage",
    priority: "0.8",
    changefreq: "monthly",
  },
  {
    path: "/vision",
    label: "Our Vision",
    defaultTitle: "Vision — Post-Release Creative Momentum — KeedoHub",
    defaultDescription:
      "Our thesis on giving independent musicians permanent creative infrastructure beyond distribution day.",
    schemaType: "WebPage",
    priority: "0.7",
    changefreq: "monthly",
  },
  {
    path: "/story",
    label: "Our Story",
    defaultTitle: "Story — Built for Artists After Drop Day — KeedoHub",
    defaultDescription:
      "How KeedoHub evolved to replace scattered designer threads and stalled promo with one unified Artist Creative Department.",
    schemaType: "WebPage",
    priority: "0.7",
    changefreq: "monthly",
  },
  {
    path: "/contact",
    label: "Contact Studio Desk",
    defaultTitle: "Contact KeedoHub — Studio Desk & Partnerships",
    defaultDescription:
      "Reach the KeedoHub team in Lagos for artist release support, creative production briefs, or label partnerships.",
    schemaType: "ContactPage",
    priority: "0.7",
    changefreq: "monthly",
  },
  {
    path: "/help",
    label: "Help Center",
    defaultTitle: "Help Center — Workspace & Brief Guides — KeedoHub",
    defaultDescription:
      "Step-by-step guidance on submitting project briefs, reviewing proofs in My Work, and managing assets.",
    schemaType: "WebPage",
    priority: "0.6",
    changefreq: "monthly",
  },
  {
    path: "/privacy",
    label: "Privacy Policy",
    defaultTitle: "Privacy Policy — KeedoHub",
    defaultDescription:
      "How KeedoHub safeguards workspace isolation, client confidentiality, and project data privacy.",
    schemaType: "WebPage",
    priority: "0.4",
    changefreq: "yearly",
  },
  {
    path: "/terms",
    label: "Terms of Service",
    defaultTitle: "Terms of Service — KeedoHub",
    defaultDescription:
      "Platform terms governing creative briefs, managed deliverables, memberships, and intellectual property ownership.",
    schemaType: "WebPage",
    priority: "0.4",
    changefreq: "yearly",
  },
  {
    path: "/security",
    label: "Security Architecture",
    defaultTitle: "Security & Workspace Isolation — KeedoHub",
    defaultDescription:
      "Technical controls protecting artist masters, confidential release briefs, and payment integrity.",
    schemaType: "WebPage",
    priority: "0.5",
    changefreq: "yearly",
  },
];

export const PUBLIC_SEO_PATHS: Array<{
  path: string;
  priority: string;
  changefreq: string;
}> = PUBLIC_ROUTE_DEFAULTS.map((r) => ({
  path: r.path,
  priority: r.priority,
  changefreq: r.changefreq,
}));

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

export function getResolvedRouteSeoEntries(cfg?: SeoPlatformConfig): SeoRouteAuditEntry[] {
  const activeCfg = cfg || db.getSeoConfig();
  const overrides = activeCfg.routeOverrides || {};
  return PUBLIC_ROUTE_DEFAULTS.map((route) => {
    const ov = overrides[route.path] || {};
    const title = (ov.title && ov.title.trim()) || route.defaultTitle;
    const description = (ov.description && ov.description.trim()) || route.defaultDescription;
    const indexable = !ov.noindex;
    const issues: string[] = [];
    if (title.length < 15) issues.push("Title shorter than 15 characters");
    if (title.length > 72) issues.push("Title exceeds 72 characters");
    if (description.length < 50) issues.push("Description shorter than 50 characters");
    if (description.length > 175) issues.push("Description exceeds 175 characters");
    return {
      path: route.path,
      label: route.label,
      title,
      description,
      schemaType: route.schemaType,
      indexable,
      status: issues.length === 0 ? "complete" : "needs_attention",
      issues,
    };
  });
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
  const cfg = db.getSeoConfig();
  const overrides = cfg.routeOverrides || {};
  const urls: Array<{
    loc: string;
    lastmod?: string;
    changefreq: string;
    priority: string;
  }> = [];

  for (const route of PUBLIC_SEO_PATHS) {
    if (overrides[route.path]?.noindex) continue;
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

  // Opted-in public artist & release pages only (archived, draft, cancelled, private audio never included)
  const publicArtistDiscovery = db.getPublicDiscoverySitemapEntries();
  for (const artist of publicArtistDiscovery.artists) {
    urls.push({
      loc: `${baseUrl}/artist/${encodeURIComponent(artist.slug)}`,
      lastmod: artist.updatedAt,
      changefreq: "weekly",
      priority: "0.7",
    });
  }
  for (const rel of publicArtistDiscovery.releases) {
    urls.push({
      loc: `${baseUrl}/r/${encodeURIComponent(rel.slug)}`,
      lastmod: rel.updatedAt,
      changefreq: "weekly",
      priority: "0.75",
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
  const routeEntries = getResolvedRouteSeoEntries(cfg);
  const indexableRoutes = routeEntries.filter((r) => r.indexable);
  const publicArtistDiscovery = db.getPublicDiscoverySitemapEntries();
  const publicArtistsCount = publicArtistDiscovery.artists.length;
  const publicReleasesCount = publicArtistDiscovery.releases.length;
  const sitemapUrlCount =
    indexableRoutes.length +
    publishedPosts.length +
    publicPortfolio.length +
    publicArtistsCount +
    publicReleasesCount;

  const hasValidSiteUrl = /^https?:\/\/[^/]+/i.test(cfg.siteUrl || "");
  const hasDesc = (cfg.defaultDescription || "").trim().length >= 80;
  const hasOgImg = Boolean(cfg.ogImageUrl && cfg.ogImageUrl.trim());
  const hasGoogleVerif = Boolean(cfg.googleSiteVerification && cfg.googleSiteVerification.trim());
  const hasBingVerif = Boolean(cfg.bingSiteVerification && cfg.bingSiteVerification.trim());
  const ga4Check = validateGa4MeasurementId(cfg.ga4MeasurementId);
  const hasGa4 = Boolean(ga4Check.normalized);

  const blogMissingMetadataCount = publishedPosts.filter(
    (p) => !p.title?.trim() || !p.excerpt?.trim() || !p.slug?.trim()
  ).length;
  const portfolioMissingMetadataCount = publicPortfolio.filter(
    (p) => !p.title?.trim() || !p.summary?.trim() || !p.slug?.trim() || !p.deliverables?.length
  ).length;

  const artistDiscoveryMissingRoutes: string[] = [];
  for (const entry of publicArtistDiscovery.artists) {
    const artist = db.getPublicArtistBySlug(entry.slug)?.artist;
    if (!artist) continue;
    if (!artist.genre?.trim() || !artist.location?.trim()) {
      artistDiscoveryMissingRoutes.push(`/artist/${entry.slug}`);
    }
  }
  for (const entry of publicArtistDiscovery.releases) {
    const rel = db.getPublicReleaseBySlug(entry.slug)?.release;
    if (!rel) continue;
    if (!rel.genre?.trim() || !rel.coverUrl?.trim()) {
      artistDiscoveryMissingRoutes.push(`/r/${entry.slug}`);
    }
  }

  // Verify declared navigation paths cleanly against public SEO paths + dynamic collections
  const knownPublicSet = new Set(PUBLIC_SEO_PATHS.map((r) => r.path));
  const verifiedNavigationPaths = [
    "/",
    "/portfolio",
    "/journal",
    "/resources",
    "/about",
    "/faq",
    "/vision",
    "/story",
    "/contact",
    "/help",
    "/privacy",
    "/terms",
    "/security",
  ];
  const brokenLinks: Array<{ source: string; target: string; issue: string }> = [];
  for (const navPath of verifiedNavigationPaths) {
    if (!knownPublicSet.has(navPath)) {
      brokenLinks.push({
        source: "Primary Header / Footer",
        target: navPath,
        issue: "Public route missing from sitemap manifest",
      });
    }
  }
  const postSlugs = new Set<string>();
  for (const post of publishedPosts) {
    if (postSlugs.has(post.slug)) {
      brokenLinks.push({
        source: "Blog CMS",
        target: `/journal/${post.slug}`,
        issue: "Duplicate published blog slug",
      });
    }
    postSlugs.add(post.slug);
  }
  const portfolioSlugs = new Set<string>();
  for (const item of publicPortfolio) {
    if (portfolioSlugs.has(item.slug)) {
      brokenLinks.push({
        source: "Portfolio CMS",
        target: `/portfolio/${item.slug}`,
        issue: "Duplicate published portfolio slug",
      });
    }
    portfolioSlugs.add(item.slug);
  }

  const routeIssuesCount = routeEntries.filter((r) => r.status !== "complete").length;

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
      label: "Default Title, Description & OG Card",
      status: cfg.defaultTitle && hasDesc && hasOgImg ? "pass" : "warning",
      detail:
        cfg.defaultTitle && hasDesc
          ? `Title (${cfg.defaultTitle.length} chars), description (${cfg.defaultDescription.length} chars), OG card ${hasOgImg ? "set" : "missing"}.`
          : "Meta description should be at least 80-160 characters with a default OG image.",
    },
    {
      id: "route_completeness",
      label: "Per-Route Metadata & Schema Readiness",
      status: routeIssuesCount === 0 ? "pass" : "warning",
      detail: `${routeEntries.length - routeIssuesCount}/${routeEntries.length} public routes have complete titles, descriptions, and Schema.org definitions.`,
    },
    {
      id: "robots_sitemap",
      label: "Dynamic /robots.txt & /sitemap.xml",
      status: brokenLinks.length === 0 ? "pass" : "warning",
      detail: `${sitemapUrlCount} verified public URLs indexed (${publicArtistsCount} artists, ${publicReleasesCount} releases); ${DISALLOWED_CRAWL_PREFIXES.length} private/admin prefixes blocked; ${excludedPosts + excludedPortfolio} draft or confidential records excluded.`,
    },
    {
      id: "artist_release_discovery",
      label: "Public Artist & Release SEO Discovery",
      status: artistDiscoveryMissingRoutes.length === 0 ? "pass" : "warning",
      detail:
        publicArtistsCount + publicReleasesCount === 0
          ? "No public artist or release pages opted in yet; Schema.org MusicGroup/MusicRecording/MusicAlbum ready when enabled."
          : `${publicArtistsCount} public artist page(s) and ${publicReleasesCount} public release page(s) indexed with MusicGroup/MusicRecording/MusicAlbum structured data.`,
    },
    {
      id: "portfolio_confidentiality",
      label: "Portfolio Publication & Approval Guard",
      status: portfolioMissingMetadataCount === 0 ? "pass" : "warning",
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
      status: hasGa4 && ga4Check.valid ? "pass" : hasGa4 ? "warning" : "not_configured",
      detail:
        hasGa4 && ga4Check.valid
          ? `Measurement ID ${ga4Check.normalized} enabled for consent-gated public routes only.`
          : hasGa4
            ? ga4Check.error || "Invalid GA4 Measurement ID."
            : "Not Configured — no analytics property connected in sandbox.",
    },
  ];

  // Actionable issues with exact affected routes and remediation guidance
  const actionableIssues: SeoActionableIssue[] = [];
  if (!hasValidSiteUrl) {
    actionableIssues.push({
      id: "issue_site_url",
      severity: "critical",
      title: "Canonical Site URL is missing or invalid",
      affectedRoutes: ["/*"],
      remediation: "Set a valid production https:// domain under Canonical Base URL and save.",
    });
  }
  const routesWithWarnings = routeEntries.filter((r) => r.status !== "complete");
  if (routesWithWarnings.length > 0) {
    actionableIssues.push({
      id: "issue_route_meta",
      severity: "warning",
      title: `${routesWithWarnings.length} public route(s) have title/description length issues`,
      affectedRoutes: routesWithWarnings.map((r) => r.path),
      remediation: "Select each affected route in Per-Route Metadata Editor and adjust title (15–72 chars) or description (50–175 chars).",
    });
  }
  if (brokenLinks.length > 0) {
    actionableIssues.push({
      id: "issue_slug_links",
      severity: "critical",
      title: `${brokenLinks.length} internal navigation or slug collision issue(s) detected`,
      affectedRoutes: brokenLinks.map((b) => b.target),
      remediation: "Resolve duplicate slugs in Portfolio/Blog CMS so every canonical URL resolves uniquely.",
    });
  }
  if (blogMissingMetadataCount > 0 || portfolioMissingMetadataCount > 0) {
    actionableIssues.push({
      id: "issue_cms_metadata",
      severity: "warning",
      title: "Published CMS items missing required SEO metadata",
      affectedRoutes: [
        ...(blogMissingMetadataCount > 0 ? ["/journal"] : []),
        ...(portfolioMissingMetadataCount > 0 ? ["/portfolio"] : []),
      ],
      remediation: "Fill missing titles, excerpts/summaries, slugs, and deliverables in Portfolio & Blog CMS.",
    });
  }
  if (artistDiscoveryMissingRoutes.length > 0) {
    actionableIssues.push({
      id: "issue_artist_release_discovery",
      severity: "info",
      title: `${artistDiscoveryMissingRoutes.length} public artist or release page(s) can improve SEO genre, location, or cover coverage`,
      affectedRoutes: artistDiscoveryMissingRoutes.slice(0, 8),
      remediation: "Ensure primary genre and location are filled in Artist DNA and release artwork is attached for rich MusicGroup / MusicRecording snippets.",
    });
  }
  if (hasGa4 && !ga4Check.valid) {
    actionableIssues.push({
      id: "issue_ga4_invalid",
      severity: "warning",
      title: "GA4 Measurement ID fails G-XXXXXXXXXX format check",
      affectedRoutes: ["/ (public)"],
      remediation: "Enter a valid GA4 Measurement ID (e.g. G-ABC123DEF4) or clear the field.",
    });
  }
  if (!hasGoogleVerif) {
    actionableIssues.push({
      id: "issue_gsc_missing",
      severity: "info",
      title: "Google Search Console verification token not yet configured",
      affectedRoutes: ["/* (public)"],
      remediation: "Paste your Search Console HTML meta tag token before live launch to verify domain ownership.",
    });
  }
  if (!hasGa4) {
    actionableIssues.push({
      id: "issue_ga4_missing",
      severity: "info",
      title: "GA4 Measurement ID not configured",
      affectedRoutes: ["/* (public)"],
      remediation: "Add a G-XXXXXXXXXX ID when ready to collect consent-gated public page analytics.",
    });
  }

  const verificationStates: SeoVerificationStates = {
    googleSearchConsole: hasGoogleVerif ? "configured_meta_tag" : "not_configured",
    bingWebmaster: hasBingVerif ? "configured_meta_tag" : "not_configured",
    ga4Analytics: !hasGa4
      ? "not_configured"
      : ga4Check.valid
        ? "configured_public_consent_gated"
        : "invalid_id",
    externalApiTelemetryConnected: false,
    note:
      "Search Console & Bing tokens emit verification meta tags on public pages. GA4 injects gtag.js strictly on indexable public routes when analytics consent is granted and DNT is off. Admin/workspace routes always emit noindex, nofollow and block analytics.",
  };

  let score = 0;
  if (hasValidSiteUrl) score += 20;
  if (cfg.defaultTitle && hasDesc) score += 15;
  if (hasOgImg) score += 10;
  if (routeIssuesCount === 0) score += 20;
  if (brokenLinks.length === 0) score += 15;
  if (blogMissingMetadataCount === 0 && portfolioMissingMetadataCount === 0) score += 10;
  if (hasGoogleVerif) score += 5;
  if (hasBingVerif || (hasGa4 && ga4Check.valid)) score += 5;

  const hasCriticalOrWarning = actionableIssues.some(
    (i) => i.severity === "critical" || i.severity === "warning"
  );

  return {
    checkedAt: new Date().toISOString(),
    seoScore: Math.min(100, score),
    operationalStatus: hasCriticalOrWarning ? "needs_attention" : "healthy",
    publicRoutesCount: PUBLIC_SEO_PATHS.length,
    publishedBlogPostsCount: publishedPosts.length,
    publishedPortfolioCount: publicPortfolio.length,
    publishedArtistsCount: publicArtistsCount,
    publishedReleasesCount: publicReleasesCount,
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
      "MusicGroup",
      "MusicRecording",
      "MusicAlbum",
    ],
    checks,
    actionableIssues,
    verificationStates,
    routeEntries,
    contentAudit: {
      totalBlogPosts: allPosts.length,
      publishedBlogPosts: publishedPosts.length,
      blogMissingMetadataCount,
      totalPortfolioItems: allPortfolio.length,
      publishedPortfolioItems: publicPortfolio.length,
      portfolioMissingMetadataCount,
      unapprovedOrConfidentialCount: excludedPortfolio,
      publishedArtistsCount: publicArtistsCount,
      publishedReleasesCount: publicReleasesCount,
      artistReleaseMissingMetadataCount: artistDiscoveryMissingRoutes.length,
    },
    brokenLinks,
    verifiedNavigationPaths,
    disallowedCrawlPrefixes: DISALLOWED_CRAWL_PREFIXES,
  };
}
