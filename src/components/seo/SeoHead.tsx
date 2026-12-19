import React, { useEffect, useRef, useState } from "react";
import { ShieldCheck } from "lucide-react";
import { ActiveTab, CmsBlogPost, SeoPlatformConfig, SeoPublicRouteDefault } from "../../types";
import { api } from "../../services/api";
import { isPublicTab } from "../../utils/navigation";

interface SeoHeadProps {
  activeTab: ActiveTab;
}

const GA4_ID_RE = /^G-[A-Z0-9]{6,15}$/;
const GA4_SCRIPT_ID = "keedohub-ga4-script";
export const ANALYTICS_CONSENT_STORAGE_KEY = "keedohub_analytics_consent";
export type AnalyticsConsentState = "granted" | "denied" | "unset";

const PRIVATE_PREFIXES = [
  "/admin",
  "/login",
  "/signup",
  "/workspace",
  "/command-center",
  "/artist-os",
  "/brand-os",
  "/my-work",
  "/creative-department",
  "/projects",
  "/library",
  "/releases",
  "/documents",
  "/requests",
  "/membership",
  "/profile",
  "/production-center",
  "/integrations",
  "/removed",
  "/studio",
];

function isDoNotTrackEnabled(): boolean {
  if (typeof navigator === "undefined" && typeof window === "undefined") return false;
  const navDnt = typeof navigator !== "undefined" ? (navigator as any).doNotTrack : undefined;
  const winDnt = typeof window !== "undefined" ? (window as any).doNotTrack : undefined;
  return navDnt === "1" || navDnt === "yes" || winDnt === "1";
}

function readStoredConsent(): AnalyticsConsentState {
  if (typeof window === "undefined") return "unset";
  try {
    const val = window.localStorage.getItem(ANALYTICS_CONSENT_STORAGE_KEY);
    if (val === "granted" || val === "denied") return val;
  } catch {
    // Ignore restricted storage
  }
  return "unset";
}

function teardownGa4(measurementId?: string) {
  if (typeof window !== "undefined" && measurementId) {
    (window as any)[`ga-disable-${measurementId}`] = true;
  }
  if (typeof document !== "undefined") {
    const existing = document.getElementById(GA4_SCRIPT_ID);
    if (existing) existing.remove();
  }
}

function upsertMetaTag(
  selector: string,
  attrName: "name" | "property",
  attrValue: string,
  content: string | undefined
) {
  let el = document.head.querySelector<HTMLMetaElement>(selector);
  if (!content || !content.trim()) {
    if (el) el.remove();
    return;
  }
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(attrName, attrValue);
    document.head.appendChild(el);
  }
  el.setAttribute("content", content.trim());
}

function upsertLinkTag(rel: string, href: string | undefined) {
  let el = document.head.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
  if (!href || !href.trim()) {
    if (el) el.remove();
    return;
  }
  if (!el) {
    el = document.createElement("link");
    el.setAttribute("rel", rel);
    document.head.appendChild(el);
  }
  el.setAttribute("href", href.trim());
}

function upsertJsonLd(payload: Record<string, any> | null) {
  const existing = document.getElementById("keedohub-jsonld");
  if (!payload) {
    if (existing) existing.remove();
    return;
  }
  const script = existing || document.createElement("script");
  script.id = "keedohub-jsonld";
  script.setAttribute("type", "application/ld+json");
  script.textContent = JSON.stringify(payload);
  if (!existing) {
    document.head.appendChild(script);
  }
}

export const SeoHead: React.FC<SeoHeadProps> = ({ activeTab }) => {
  const [seoConfig, setSeoConfig] = useState<SeoPlatformConfig | null>(null);
  const [routeDefaults, setRouteDefaults] = useState<SeoPublicRouteDefault[]>([]);
  const [consent, setConsent] = useState<AnalyticsConsentState>(() => readStoredConsent());
  const [pathname, setPathname] = useState<string>(() =>
    typeof window !== "undefined" ? window.location.pathname : "/"
  );
  const [articleSeoMeta, setArticleSeoMeta] = useState<CmsBlogPost | null>(null);
  const [publicArtistMeta, setPublicArtistMeta] = useState<any | null>(null);
  const [publicReleaseMeta, setPublicReleaseMeta] = useState<any | null>(null);
  const lastTrackedPageRef = useRef<string>("");

  const loadSeo = async () => {
    try {
      const res = await api.publicContent.getSeo();
      if (res.seo) setSeoConfig(res.seo);
      if (Array.isArray(res.routeDefaults)) setRouteDefaults(res.routeDefaults);
    } catch {
      // Safe fallback to defaults if offline
    }
  };

  useEffect(() => {
    void loadSeo();
    const onSeoUpdated = () => void loadSeo();
    const onConsentChanged = () => setConsent(readStoredConsent());
    window.addEventListener("keedohub:seo-updated", onSeoUpdated);
    window.addEventListener("keedohub:analytics-consent", onConsentChanged);
    return () => {
      window.removeEventListener("keedohub:seo-updated", onSeoUpdated);
      window.removeEventListener("keedohub:analytics-consent", onConsentChanged);
    };
  }, []);

  useEffect(() => {
    const syncPath = () => {
      setPathname(window.location.pathname || "/");
    };
    syncPath();
    window.addEventListener("popstate", syncPath);
    const origPush = window.history.pushState;
    const origReplace = window.history.replaceState;
    window.history.pushState = function (...args) {
      const out = origPush.apply(this, args);
      syncPath();
      return out;
    };
    window.history.replaceState = function (...args) {
      const out = origReplace.apply(this, args);
      syncPath();
      return out;
    };
    return () => {
      window.removeEventListener("popstate", syncPath);
      window.history.pushState = origPush;
      window.history.replaceState = origReplace;
    };
  }, [activeTab]);

  const cleanPath = (pathname || "/").toLowerCase().replace(/\/+$/, "") || "/";
  const mappedPath = cleanPath === "/home" ? "/" : cleanPath === "/blog" ? "/journal" : cleanPath;

  const isPrivate =
    !isPublicTab(activeTab) ||
    PRIVATE_PREFIXES.some((prefix) => mappedPath === prefix || mappedPath.startsWith(`${prefix}/`));

  const validGa4Id = (() => {
    const raw = (seoConfig?.ga4MeasurementId || "").trim().toUpperCase();
    return GA4_ID_RE.test(raw) ? raw : "";
  })();

  useEffect(() => {
    const match = mappedPath.match(/^\/(?:journal|blog)\/([^/]+)$/i);
    if (!match || isPrivate) {
      setArticleSeoMeta(null);
      return;
    }
    const slug = decodeURIComponent(match[1]);
    let active = true;
    api.publicContent
      .getCultureArticle(slug)
      .then((res) => {
        if (active && res.article) setArticleSeoMeta(res.article);
      })
      .catch(() => {
        if (active) setArticleSeoMeta(null);
      });
    return () => {
      active = false;
    };
  }, [mappedPath, isPrivate]);

  useEffect(() => {
    const artistMatch = mappedPath.match(/^\/artist\/([^/]+)$/i);
    const releaseMatch = mappedPath.match(/^\/r\/([^/]+)$/i);
    if (isPrivate || (!artistMatch && !releaseMatch)) {
      setPublicArtistMeta(null);
      setPublicReleaseMeta(null);
      return;
    }
    let active = true;
    if (artistMatch) {
      setPublicReleaseMeta(null);
      api.publicContent
        .getPublicArtistBySlug(decodeURIComponent(artistMatch[1]))
        .then((res) => {
          if (active) setPublicArtistMeta(res?.artist || null);
        })
        .catch(() => {
          if (active) setPublicArtistMeta(null);
        });
    } else if (releaseMatch) {
      setPublicArtistMeta(null);
      api.publicContent
        .getPublicReleaseBySlug(decodeURIComponent(releaseMatch[1]))
        .then((res) => {
          if (active) setPublicReleaseMeta(res?.release || null);
        })
        .catch(() => {
          if (active) setPublicReleaseMeta(null);
        });
    }
    return () => {
      active = false;
    };
  }, [mappedPath, isPrivate]);

  useEffect(() => {
    if (typeof document === "undefined") return;

    const baseSiteUrl = (seoConfig?.siteUrl || window.location.origin || "https://keedohub.com.ng").replace(
      /\/+$/,
      ""
    );
    const orgName = seoConfig?.organizationName || "KeedoHub";
    const orgLocation = seoConfig?.organizationLocation || "Lagos, Nigeria";

    if (isPrivate) {
      const privateLabel =
        activeTab === "admin"
          ? "Admin HQ"
          : activeTab === "removed"
            ? "Unavailable Surface"
            : "Workspace";
      document.title = `${privateLabel} — ${orgName}`;
      upsertMetaTag(
        'meta[name="description"]',
        "name",
        "description",
        `${orgName} authenticated creative operations interface.`
      );
      upsertMetaTag('meta[name="robots"]', "name", "robots", "noindex, nofollow");
      upsertLinkTag("canonical", undefined);
      upsertMetaTag('meta[property="og:title"]', "property", "og:title", `${privateLabel} — ${orgName}`);
      upsertMetaTag('meta[property="og:type"]', "property", "og:type", "website");
      upsertMetaTag('meta[name="twitter:card"]', "name", "twitter:card", "summary");
      upsertJsonLd(null);

      // Strictly block and clean up GA4 when inside any private/admin/workspace route
      teardownGa4(validGa4Id || undefined);
      lastTrackedPageRef.current = "";
      return;
    }

    const baseRoutePath = mappedPath.startsWith("/portfolio/")
      ? "/portfolio"
      : mappedPath.startsWith("/journal/") || mappedPath.startsWith("/blog/")
        ? "/journal"
        : mappedPath.startsWith("/artist/") || mappedPath.startsWith("/r/") || mappedPath === "/for-businesses" || mappedPath.startsWith("/brand/")
          ? "/for-artists"
          : mappedPath;

    const routeDefault = routeDefaults.find((r) => r.path === baseRoutePath);
    const override = seoConfig?.routeOverrides?.[baseRoutePath];
    const isArticleRoute = mappedPath.startsWith("/journal/") && articleSeoMeta;
    const isPublicArtistRoute = mappedPath.startsWith("/artist/") && publicArtistMeta;
    const isPublicReleaseRoute = mappedPath.startsWith("/r/") && publicReleaseMeta;

    const title =
      (isPublicReleaseRoute &&
        `${publicReleaseMeta.title} by ${publicReleaseMeta.artistName} — ${orgName}`) ||
      (isPublicArtistRoute &&
        `${publicArtistMeta.stageName || publicArtistMeta.name} — ${orgName}`) ||
      (isArticleRoute && (articleSeoMeta.seoTitle || `${articleSeoMeta.title} — ${orgName}`)) ||
      (override?.title && override.title.trim()) ||
      routeDefault?.defaultTitle ||
      seoConfig?.defaultTitle ||
      "KeedoHub — Creative Infrastructure for Music Artists";

    const description =
      (isPublicReleaseRoute &&
        (publicReleaseMeta.songStory ||
          `Listen and explore ${publicReleaseMeta.title} (${publicReleaseMeta.releaseType || "Release"}) by ${publicReleaseMeta.artistName}.`)) ||
      (isPublicArtistRoute &&
        (publicArtistMeta.bio ||
          `${publicArtistMeta.stageName || publicArtistMeta.name} — ${publicArtistMeta.genre || "Independent Artist"} on ${orgName}.`)) ||
      (isArticleRoute &&
        (articleSeoMeta.seoDescription || articleSeoMeta.excerpt || articleSeoMeta.subtitle)) ||
      (override?.description && override.description.trim()) ||
      routeDefault?.defaultDescription ||
      seoConfig?.defaultDescription ||
      "Creative infrastructure helping music artists promote releases, generate ongoing content, and sustain career momentum.";

    const ogTitle = (override?.ogTitle && override.ogTitle.trim()) || title;
    const ogDescription = (override?.ogDescription && override.ogDescription.trim()) || description;
    const rawArticleCover = isArticleRoute ? (articleSeoMeta.coverImageUrl || "").trim() : "";
    const resolvedArticleOg =
      isArticleRoute &&
      rawArticleCover &&
      (rawArticleCover.startsWith("https://") ||
        rawArticleCover.startsWith("http://") ||
        (rawArticleCover.startsWith("/") && !rawArticleCover.startsWith("//")))
        ? rawArticleCover.startsWith("http")
          ? rawArticleCover
          : `${baseSiteUrl}${rawArticleCover}`
        : isArticleRoute
          ? `${baseSiteUrl}/api/public/culture/thumbnail/${encodeURIComponent(articleSeoMeta.slug)}.svg`
          : "";
    const rawReleaseCover = isPublicReleaseRoute ? (publicReleaseMeta.coverUrl || "").trim() : "";
    const resolvedReleaseOg =
      rawReleaseCover &&
      (rawReleaseCover.startsWith("https://") ||
        rawReleaseCover.startsWith("http://") ||
        (rawReleaseCover.startsWith("/") && !rawReleaseCover.startsWith("//")))
        ? rawReleaseCover.startsWith("http")
          ? rawReleaseCover
          : `${baseSiteUrl}${rawReleaseCover}`
        : "";
    const rawOgImg = seoConfig?.ogImageUrl || "/keedohub-card.png";
    const ogImage =
      resolvedReleaseOg ||
      resolvedArticleOg ||
      (rawOgImg.startsWith("http")
        ? rawOgImg
        : `${baseSiteUrl}${rawOgImg.startsWith("/") ? rawOgImg : `/${rawOgImg}`}`);

    const canonicalUrl = `${baseSiteUrl}${mappedPath === "/" ? "/" : mappedPath}`;
    const isRouteIndexable = !override?.noindex;
    const robotsDirective = isRouteIndexable ? "index, follow" : "noindex, follow";

    document.title = title;
    upsertMetaTag('meta[name="description"]', "name", "description", description);
    upsertMetaTag('meta[name="keywords"]', "name", "keywords", override?.keywords);
    upsertMetaTag('meta[name="robots"]', "name", "robots", robotsDirective);
    upsertLinkTag("canonical", canonicalUrl);

    // OpenGraph & Twitter cards
    upsertMetaTag('meta[property="og:site_name"]', "property", "og:site_name", orgName);
    upsertMetaTag('meta[property="og:title"]', "property", "og:title", ogTitle);
    upsertMetaTag('meta[property="og:description"]', "property", "og:description", ogDescription);
    upsertMetaTag(
      'meta[property="og:type"]',
      "property",
      "og:type",
      mappedPath.startsWith("/journal/") ? "article" : "website"
    );
    upsertMetaTag('meta[property="og:url"]', "property", "og:url", canonicalUrl);
    upsertMetaTag('meta[property="og:image"]', "property", "og:image", ogImage);

    upsertMetaTag('meta[name="twitter:card"]', "name", "twitter:card", "summary_large_image");
    upsertMetaTag('meta[name="twitter:title"]', "name", "twitter:title", ogTitle);
    upsertMetaTag('meta[name="twitter:description"]', "name", "twitter:description", ogDescription);
    upsertMetaTag('meta[name="twitter:image"]', "name", "twitter:image", ogImage);

    // Search engine verification tags (only rendered when configured)
    upsertMetaTag(
      'meta[name="google-site-verification"]',
      "name",
      "google-site-verification",
      seoConfig?.googleSiteVerification
    );
    upsertMetaTag('meta[name="msvalidate.01"]', "name", "msvalidate.01", seoConfig?.bingSiteVerification);

    // Structured data JSON-LD graph
    const breadcrumbItems: Array<Record<string, any>> = [
      {
        "@type": "ListItem",
        position: 1,
        name: orgName,
        item: `${baseSiteUrl}/`,
      },
    ];
    if (mappedPath !== "/") {
      breadcrumbItems.push({
        "@type": "ListItem",
        position: 2,
        name: routeDefault?.label || mappedPath.replace(/^\//, ""),
        item: canonicalUrl,
      });
    }

    const graph: Array<Record<string, any>> = [
      {
        "@type": "Organization",
        "@id": `${baseSiteUrl}/#organization`,
        name: orgName,
        url: `${baseSiteUrl}/`,
        areaServed: orgLocation,
        address: {
          "@type": "PostalAddress",
          addressLocality: orgLocation,
        },
      },
      {
        "@type": "WebSite",
        "@id": `${baseSiteUrl}/#website`,
        name: orgName,
        url: `${baseSiteUrl}/`,
        publisher: { "@id": `${baseSiteUrl}/#organization` },
      },
      {
        "@type": routeDefault?.schemaType || "WebPage",
        "@id": `${canonicalUrl}#webpage`,
        url: canonicalUrl,
        name: title,
        description,
        isPartOf: { "@id": `${baseSiteUrl}/#website` },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: breadcrumbItems,
      },
    ];

    if (mappedPath === "/portfolio" || mappedPath.startsWith("/portfolio/")) {
      graph.push({
        "@type": "CreativeWork",
        name: title,
        description,
        creator: { "@id": `${baseSiteUrl}/#organization` },
        url: canonicalUrl,
      });
    } else if (mappedPath.startsWith("/journal/")) {
      graph.push({
        "@type": "Article",
        headline: articleSeoMeta?.title || title,
        description,
        image: ogImage,
        datePublished: articleSeoMeta?.createdAt,
        dateModified: articleSeoMeta?.updatedAt || articleSeoMeta?.createdAt,
        author: articleSeoMeta?.author
          ? { "@type": "Person", name: articleSeoMeta.author.name }
          : { "@id": `${baseSiteUrl}/#organization` },
        publisher: { "@id": `${baseSiteUrl}/#organization` },
        mainEntityOfPage: canonicalUrl,
      });
    } else if (isPublicArtistRoute) {
      const artistGenres = Array.from(
        new Set(
          [
            publicArtistMeta.primaryGenre || publicArtistMeta.genre,
            ...(Array.isArray(publicArtistMeta.secondaryGenres) ? publicArtistMeta.secondaryGenres : []),
          ]
            .map((g) => (typeof g === "string" ? g.trim() : ""))
            .filter(Boolean)
        )
      );
      const artistSameAs = Array.from(
        new Set(
          [
            publicArtistMeta.website,
            ...Object.values(publicArtistMeta.streamingLinks || {}),
            ...Object.values(publicArtistMeta.socialLinks || {}),
          ].filter((u): u is string => typeof u === "string" && /^https?:\/\//i.test(u.trim()))
        )
      );
      graph.push({
        "@type": "MusicGroup",
        name: publicArtistMeta.stageName || publicArtistMeta.name,
        genre: artistGenres.length > 1 ? artistGenres : artistGenres[0] || undefined,
        ...(publicArtistMeta.location
          ? {
              homeLocation: {
                "@type": "Place",
                name: publicArtistMeta.location,
              },
            }
          : {}),
        ...(artistSameAs.length > 0 ? { sameAs: artistSameAs } : {}),
        description,
        url: canonicalUrl,
      });
    } else if (isPublicReleaseRoute) {
      const releaseSchemaType =
        String(publicReleaseMeta.releaseType || "").toLowerCase() === "single"
          ? "MusicRecording"
          : "MusicAlbum";
      const releaseGenres = Array.from(
        new Set(
          [
            publicReleaseMeta.primaryGenre || publicReleaseMeta.genre,
            ...(Array.isArray(publicReleaseMeta.secondaryGenres) ? publicReleaseMeta.secondaryGenres : []),
          ]
            .map((g) => (typeof g === "string" ? g.trim() : ""))
            .filter(Boolean)
        )
      );
      const releaseListenUrls = Array.from(
        new Set(
          [
            publicReleaseMeta.smartLinkUrl,
            publicReleaseMeta.streamingLink,
            publicReleaseMeta.preSaveUrl,
            ...Object.values(publicReleaseMeta.dspLinks || {}),
            ...Object.values(publicReleaseMeta.smartLinks || {}),
          ].filter((u): u is string => typeof u === "string" && /^https?:\/\//i.test(u.trim()))
        )
      );
      const contributors = Array.isArray(publicReleaseMeta.collaboratorCredits)
        ? publicReleaseMeta.collaboratorCredits
            .filter((c: any) => c && typeof c.name === "string" && c.name.trim())
            .map((c: any) => ({
              "@type": "Person",
              name: c.name.trim(),
              ...(c.role ? { description: String(c.role).trim() } : {}),
            }))
        : [];
      graph.push({
        "@type": releaseSchemaType,
        name: publicReleaseMeta.title,
        byArtist: {
          "@type": "MusicGroup",
          name: publicReleaseMeta.artistName,
          ...(publicReleaseMeta.location
            ? {
                homeLocation: {
                  "@type": "Place",
                  name: publicReleaseMeta.location,
                },
              }
            : {}),
        },
        datePublished: publicReleaseMeta.releaseDate || undefined,
        genre: releaseGenres.length > 1 ? releaseGenres : releaseGenres[0] || undefined,
        image: ogImage,
        url: canonicalUrl,
        ...(releaseListenUrls.length > 0
          ? {
              sameAs: releaseListenUrls,
              potentialAction: {
                "@type": "ListenAction",
                target: releaseListenUrls[0],
              },
            }
          : {}),
        ...(contributors.length > 0 ? { contributor: contributors } : {}),
        ...(Array.isArray(publicReleaseMeta.tracks) && publicReleaseMeta.tracks.length > 0
          ? {
              numTracks: publicReleaseMeta.tracks.length,
              track: publicReleaseMeta.tracks.map((t: any) => ({
                "@type": "MusicRecording",
                position: t.trackNumber,
                name: t.title,
              })),
            }
          : {}),
      });
    }

    upsertJsonLd({
      "@context": "https://schema.org",
      "@graph": graph,
    });

    // Consent-gated, DNT-aware, public-only GA4 injection
    const analyticsPermitted =
      Boolean(validGa4Id) &&
      isRouteIndexable &&
      consent === "granted" &&
      !isDoNotTrackEnabled();

    if (!analyticsPermitted) {
      teardownGa4(validGa4Id || undefined);
      lastTrackedPageRef.current = "";
      return;
    }

    (window as any)[`ga-disable-${validGa4Id}`] = false;
    (window as any).dataLayer = (window as any).dataLayer || [];
    if (typeof (window as any).gtag !== "function") {
      (window as any).gtag = function (...args: any[]) {
        (window as any).dataLayer.push(args);
      };
      (window as any).gtag("js", new Date());
    }

    let script = document.getElementById(GA4_SCRIPT_ID) as HTMLScriptElement | null;
    if (!script || script.dataset.ga4Id !== validGa4Id) {
      if (script) script.remove();
      script = document.createElement("script");
      script.id = GA4_SCRIPT_ID;
      script.async = true;
      script.dataset.ga4Id = validGa4Id;
      script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(validGa4Id)}`;
      document.head.appendChild(script);
      (window as any).gtag("config", validGa4Id, {
        anonymize_ip: true,
        send_page_view: false,
      });
    }

    const dedupKey = `${validGa4Id}::${mappedPath}`;
    if (lastTrackedPageRef.current !== dedupKey) {
      lastTrackedPageRef.current = dedupKey;
      (window as any).gtag("event", "page_view", {
        page_title: title,
        page_location: canonicalUrl,
        page_path: mappedPath,
      });
    }
  }, [
    activeTab,
    mappedPath,
    isPrivate,
    validGa4Id,
    consent,
    seoConfig,
    routeDefaults,
    articleSeoMeta,
    publicArtistMeta,
    publicReleaseMeta,
  ]);

  const handleConsentDecision = (decision: "granted" | "denied") => {
    try {
      window.localStorage.setItem(ANALYTICS_CONSENT_STORAGE_KEY, decision);
    } catch {
      // Ignore storage error
    }
    setConsent(decision);
    window.dispatchEvent(new CustomEvent("keedohub:analytics-consent"));
  };

  // Show privacy-first consent banner ONLY on public pages when GA4 is configured, DNT is off, and choice not yet made
  const showConsentPrompt =
    !isPrivate &&
    Boolean(validGa4Id) &&
    consent === "unset" &&
    !isDoNotTrackEnabled();

  if (!showConsentPrompt) return null;

  return (
    <div
      id="keedohub-analytics-consent"
      role="region"
      aria-label="Analytics privacy consent"
      className="fixed bottom-4 right-4 left-4 sm:left-auto sm:max-w-sm z-40 rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-4 shadow-2xl text-left space-y-2.5"
    >
      <div className="flex items-center gap-2 text-xs font-bold text-[var(--bento-text)]">
        <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
        <span>Public Site Analytics Preferences</span>
      </div>
      <p className="text-[11px] text-[var(--bento-muted)] leading-relaxed">
        Allow anonymous page-view analytics on public pages only? Analytics is never loaded inside signed-in workspaces or Admin HQ.
      </p>
      <div className="flex items-center justify-end gap-2 pt-1">
        <button
          type="button"
          onClick={() => handleConsentDecision("denied")}
          className="px-3 py-1.5 rounded-lg border border-[var(--bento-border)] text-[11px] font-semibold text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
        >
          Decline
        </button>
        <button
          type="button"
          onClick={() => handleConsentDecision("granted")}
          className="px-3 py-1.5 rounded-lg bg-theme-accent text-white text-[11px] font-bold cursor-pointer"
        >
          Allow Analytics
        </button>
      </div>
    </div>
  );
};

export default SeoHead;
