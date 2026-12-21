import { db } from "../db";
import type { ReleasePostReleaseIntelligence } from "../../src/types";
import { inspectReleaseDistributionReadiness } from "../distribution/releaseReadinessInspector";
import { resolveDistributorProvider } from "../distribution/distributorProvider";
import { resolveCanonicalReleaseLinks } from "../../src/utils/releaseOperations";

export function buildReleasePostReleaseIntelligence(
  workspaceId: string,
  releaseId: string
): ReleasePostReleaseIntelligence | null {
  const release = db
    .getReleases(workspaceId, { includeArchived: true })
    .find((r) => r.id === releaseId);
  if (!release) return null;

  const report = inspectReleaseDistributionReadiness({
    release,
    assets: db.getAssets(workspaceId),
    includeCollaboratorDetails: false,
  });

  // 1. Streaming / platform analytics — strictly honest when no verified API source exists
  const activeProvider = resolveDistributorProvider();
  const streamingMetrics: ReleasePostReleaseIntelligence["streamingMetrics"] = {
    availability: "unavailable_no_verified_source",
    source: null,
    lastUpdatedAt: null,
    reason: activeProvider.capabilities.analytics
      ? "Distributor analytics integration is connected, awaiting initial verified sync."
      : "Verified streaming metrics (streams, listeners, saves, playlist adds) require an accredited distributor or DSP analytics API connection. KeedoHub never fabricates stream counts or confuses smart-link clicks with streams.",
    metrics: null,
  };

  // 2. Smart-link & fan destination engagement — real measured KeedoHub events ONLY
  const relSlug = String(release.publicSlug || "").toLowerCase();
  const trackingEvents = db
    .getGrowthTrackingEvents(workspaceId)
    .filter((e) => e.releaseId === release.id);

  let pageViews = 0;
  let smartLinkClicks = 0;
  let preSaveClicks = 0;
  let trackedFanSignups = 0;
  const clicksByPlatform: Record<string, number> = {};
  const utmCounts: Record<string, number> = {};
  let lastEventAt: string | null = null;

  for (const evt of trackingEvents) {
    if (!lastEventAt || evt.createdAt > lastEventAt) {
      lastEventAt = evt.createdAt;
    }
    if (evt.eventType === "release_page_view") pageViews += 1;
    if (evt.eventType === "smart_link_click") {
      smartLinkClicks += 1;
      const plat = String(evt.channelLabel || "other").trim().toLowerCase() || "other";
      if (plat.includes("presave") || plat.includes("pre-save") || plat.includes("pre_save")) {
        preSaveClicks += 1;
      }
      clicksByPlatform[plat] = (clicksByPlatform[plat] || 0) + 1;
    }
    if (evt.eventType === "fan_signup") {
      trackedFanSignups += 1;
    }
    const utm = String(evt.utmSource || "").trim().toLowerCase();
    if (utm) {
      utmCounts[utm] = (utmCounts[utm] || 0) + 1;
    }
  }

  const utmSources = Object.entries(utmCounts)
    .map(([source, events]) => ({ source, events }))
    .sort((a, b) => b.events - a.events)
    .slice(0, 8);

  const fanRecordSignups = db
    .getArtistFans(workspaceId)
    .filter((f: any) => f.sourceReleaseId === release.id || (relSlug && String(f.sourceSlug || "").toLowerCase() === relSlug))
    .length;
  const attributedFanSignups = Math.max(trackedFanSignups, fanRecordSignups);

  // 3. Destination availability matrix (clearly separating accounts vs public links vs distributor)
  const canonicalLinks = resolveCanonicalReleaseLinks(release);
  const connections = db.getConnectedMusicConnections(workspaceId);
  const destMeta = release.destinationMetadata || {};

  const destinationStatus = (platformKey: string, url?: string) => {
    const clean = typeof url === "string" ? url.trim() : "";
    if (!clean) return { status: "missing" as const, note: "No public release URL attached yet." };
    const meta = destMeta[platformKey];
    if (meta?.source === "provider_verified" && meta.verificationStatus === "verified") {
      return { status: "verified" as const, note: "Public destination verified against connected provider catalog." };
    }
    return { status: "artist_supplied" as const, note: "Public URL supplied by artist (not provider-verified)." };
  };

  const spotifyUrl = release.dspLinks?.spotify || release.smartLinks?.spotify;
  const appleUrl = release.dspLinks?.appleMusic || release.smartLinks?.appleMusic;
  const ytUrl = release.smartLinks?.youtubeMusic || release.dspLinks?.youtube || release.smartLinks?.youtube;
  const spMeta = destinationStatus("spotify", spotifyUrl);
  const apMeta = destinationStatus("appleMusic", appleUrl);
  const ytMeta = destinationStatus("youtubeMusic", ytUrl);

  const destinationAvailability: ReleasePostReleaseIntelligence["destinationAvailability"] = [
    {
      key: "spotify",
      label: "Spotify Destination",
      category: "dsp_destination",
      status: spMeta.status,
      ...(spotifyUrl ? { url: spotifyUrl } : {}),
      note: spMeta.note,
    },
    {
      key: "appleMusic",
      label: "Apple Music Destination",
      category: "dsp_destination",
      status: apMeta.status,
      ...(appleUrl ? { url: appleUrl } : {}),
      note: apMeta.note,
    },
    {
      key: "youtubeMusic",
      label: "YouTube Music Destination",
      category: "dsp_destination",
      status: ytMeta.status,
      ...(ytUrl ? { url: ytUrl } : {}),
      note: ytMeta.note,
    },
    {
      key: "smart_link",
      label: "Public Smart Link",
      category: "smart_link",
      status: release.publicEnabled && release.publicSlug ? "enabled" : "unavailable",
      ...(release.publicEnabled && release.publicSlug
        ? { url: `/r/${encodeURIComponent(release.publicSlug)}` }
        : {}),
      note:
        release.publicEnabled && release.publicSlug
          ? "Live fan landing page with shareable URL and UTM tracking."
          : "Enable public release page to share a mobile-friendly smart link.",
    },
    {
      key: "press_kit",
      label: "Release Press Kit",
      category: "press_kit",
      status: release.publicEnabled && release.pressKitConfig?.enabled ? "enabled" : "unavailable",
      ...(release.publicEnabled && release.pressKitConfig?.enabled && release.publicSlug
        ? { url: `/r/${encodeURIComponent(release.publicSlug)}/press-kit` }
        : {}),
      note:
        release.publicEnabled && release.pressKitConfig?.enabled
          ? "Shareable press kit built from approved Artist DNA and release assets."
          : "Disabled. Enable inside Destinations & Press Kit when approved assets are ready.",
    },
    {
      key: "distributor_delivery",
      label: "Distributor Delivery",
      category: "distributor_delivery",
      status: activeProvider.isConfigured() ? "enabled" : "not_configured",
      note: activeProvider.isConfigured()
        ? `Active partner: ${activeProvider.displayName} (status: ${release.distributionStatus || "not_submitted"}).`
        : "No accredited distributor adapter configured server-side.",
    },
    {
      key: "connected_accounts",
      label: "Connected Artist Accounts",
      category: "account_connection",
      status: connections.some((c) => c.status === "connected") ? "enabled" : "missing",
      note: `${connections.filter((c) => c.status === "connected").length} connected music account(s). Account connection is separate from master distribution delivery.`,
    },
  ];

  // 4. Factual, grounded recommendations (no fabricated insights)
  const recommendations: ReleasePostReleaseIntelligence["recommendations"] = [];
  if (report.blockingReasons.length > 0) {
    recommendations.push({
      id: "fix_readiness_blockers",
      priority: "high",
      title: `Resolve ${report.blockingReasons.length} distribution readiness issue(s)`,
      reason: report.blockingReasons[0],
      actionLabel: "Open Readiness",
      targetTab: "readiness",
    });
  }
  if (!release.publicEnabled || !release.publicSlug) {
    recommendations.push({
      id: "enable_smart_link",
      priority: "high",
      title: "Enable the public smart link page",
      reason: "A published /r/:slug page gives fans one mobile-friendly hub and activates KeedoHub link click tracking.",
      actionLabel: "Open Destinations",
      targetTab: "destinations",
    });
  } else if (!canonicalLinks.hasAnyLink) {
    recommendations.push({
      id: "attach_dsp_links",
      priority: "medium",
      title: "Add verified streaming or pre-save URLs",
      reason: "Your smart link page is live, but no Spotify, Apple Music, or YouTube Music URL is attached yet.",
      actionLabel: "Add Links",
      targetTab: "destinations",
    });
  }
  if (!release.pressKitConfig?.enabled) {
    recommendations.push({
      id: "enable_press_kit",
      priority: "medium",
      title: "Publish a release press kit",
      reason: "Share approved cover artwork, bio, credits, and opted-in contact info with blogs, DJs, and curators.",
      actionLabel: "Configure Press Kit",
      targetTab: "destinations",
    });
  }
  if (release.publicEnabled && pageViews > 0 && smartLinkClicks === 0) {
    recommendations.push({
      id: "convert_views_to_clicks",
      priority: "medium",
      title: "Smart-link visits have 0 outbound clicks",
      reason: `Measured ${pageViews} page view(s) on your smart link with zero DSP clicks recorded yet. Confirm your links are attached and prominent.`,
      actionLabel: "Review Links",
      targetTab: "destinations",
    });
  }

  return {
    releaseId: release.id,
    releaseTitle: release.title,
    releaseDate: release.releaseDate,
    distributionStatus: release.distributionStatus || "not_submitted",
    readinessStage: report.readinessStage,
    generatedAt: new Date().toISOString(),
    streamingMetrics,
    smartLinkEngagement: {
      dataScope: "link_engagement_only",
      source: "keedohub_tracking_events",
      lastUpdatedAt: lastEventAt,
      disclosure:
        "These numbers measure visits and clicks inside KeedoHub smart links only. They are NOT DSP stream counts or listener totals.",
      pageViews,
      smartLinkClicks,
      preSaveClicks,
      clicksByPlatform,
      utmSources,
      attributedFanSignups,
    },
    destinationAvailability,
    recommendations,
  };
}
