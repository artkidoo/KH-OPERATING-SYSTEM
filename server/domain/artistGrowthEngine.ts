import { isGeminiConfigured, generateGeminiContent, DEFAULT_GEMINI_TEXT_MODEL } from "../ai/geminiClient";
import type { ContentItemRecord, Database } from "../db";

export interface GrowthRecommendationItem {
  id: string;
  title: string;
  why: string;
  category: "release" | "content" | "audience" | "discovery" | "opportunity";
  priority: "critical" | "high" | "medium";
  targetSection: string;
  actionLabel: string;
  dataBasis: string;
  source: "gemini" | "openai" | "deterministic";
  status: "active" | "snoozed" | "completed" | "dismissed";
}

export interface PlatformTimingGuidance {
  platform: string;
  label: string;
  bestFormats: string[];
  bestPostingWindows: string[];
  cadenceNote: string;
  autoPostSupported: boolean;
  honestDisclosure: string;
}

export interface ArtistGrowthOverview {
  workspaceId: string;
  generatedAt: string;
  intelligenceSource: "gemini" | "openai" | "deterministic";
  releaseMomentum: {
    hasActiveRelease: boolean;
    activeReleaseId?: string;
    activeReleaseTitle?: string;
    releaseDate?: string;
    daysUntilRelease: number | null;
    publicPageEnabled: boolean;
    publicSlug?: string;
    smartLinksCount: number;
    hasCover: boolean;
    tracksCount: number;
    growthPlanComplete: boolean;
    experimentsCount: number;
  };
  contentReadiness: {
    totalItems: number;
    draftOrReadyCount: number;
    scheduledCount: number;
    publishedCount: number;
    loggedOutcomesCount: number;
    totalArtistEnteredViews: number;
    totalArtistEnteredSaves: number;
    gapCount: number;
  };
  audienceSummary: {
    subscribedFansCount: number;
    totalFansCount: number;
    followerCount: number;
    recentSignups30d: number;
    measuredPageViews30d: number;
    measuredSmartLinkClicks30d: number;
    topUtmSources: Array<{ source: string; count: number; provenance: "measured" }>;
  };
  discoverySummary: {
    playlistsCount: number;
    publicPlaylistsCount: number;
    submissionsCount: number;
    acceptedSubmissionsCount: number;
  };
  opportunityReadiness: {
    scorePct: number;
    hasBio: boolean;
    hasRelease: boolean;
    hasVisualAssets: boolean;
    hasPublicShowcase: boolean;
    savedCount: number;
    appliedCount: number;
    publishedOpportunitiesCount: number;
  };
  recommendations: GrowthRecommendationItem[];
  timingGuidance: PlatformTimingGuidance[];
}

export function validateHttpUrl(raw: unknown, fieldName = "URL"): { ok: true; value?: string } | { ok: false; error: string } {
  if (raw === undefined || raw === null || raw === "") {
    return { ok: true, value: undefined };
  }
  if (typeof raw !== "string") {
    return { ok: false, error: `${fieldName} must be a valid string` };
  }
  const trimmed = raw.trim();
  if (!trimmed) return { ok: true, value: undefined };
  if (trimmed.length > 2000) {
    return { ok: false, error: `${fieldName} exceeds maximum length` };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return { ok: false, error: `${fieldName} must use http:// or https://` };
    }
    return { ok: true, value: parsed.toString() };
  } catch {
    return { ok: false, error: `${fieldName} is not a valid http(s) URL` };
  }
}

export function sanitizeCsvCell(value: unknown): string {
  const str = value === undefined || value === null ? "" : String(value);
  const formulaSafe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  const escaped = formulaSafe.replace(/"/g, '""');
  return `"${escaped}"`;
}

export const PLATFORM_TIMING_GUIDANCE: PlatformTimingGuidance[] = [
  {
    platform: "instagram",
    label: "Instagram Reels & Stories",
    bestFormats: ["9:16 Reels (15–30s)", "4:5 Feed Carousel", "Stories Link Sticker"],
    bestPostingWindows: ["Tue–Thu 17:00–20:00 local", "Fri–Sun 11:00–14:00 local"],
    cadenceNote: "3–4 Reels/week + release-week Stories countdown with direct smart link sticker.",
    autoPostSupported: false,
    honestDisclosure: "Manual publishing workflow: export copy & schedule checklist, then paste live Instagram URL back into Content Engine.",
  },
  {
    platform: "tiktok",
    label: "TikTok",
    bestFormats: ["9:16 Vertical (12–25s hook-first)", "Studio POV / Acoustic Cut", "Lyric Overlay Snippet"],
    bestPostingWindows: ["Mon–Fri 18:00–22:00 local", "Sat–Sun 12:00–16:00 local"],
    cadenceNote: "Test 2–3 distinct sound hooks in the first 3 seconds before pinning top performer.",
    autoPostSupported: false,
    honestDisclosure: "Manual publishing workflow: no automated TikTok posting is performed from KeedoHub.",
  },
  {
    platform: "youtube",
    label: "YouTube Shorts & Official Channel",
    bestFormats: ["9:16 Shorts (<60s)", "16:9 Official Visualizer / Lyric Video", "Community Poll"],
    bestPostingWindows: ["Wed–Sat 15:00–19:00 local"],
    cadenceNote: "Link Shorts directly to your full release track and pin smart link in top comment.",
    autoPostSupported: false,
    honestDisclosure: "Manual publishing workflow: attach YouTube link once published to track outcomes.",
  },
  {
    platform: "spotify",
    label: "Spotify Canvas & Clips",
    bestFormats: ["9:16 Canvas Loop (3–8s MP4)", "Spotify Clips Vertical Video (<30s)"],
    bestPostingWindows: ["Upload Canvas 7+ days pre-release via Spotify for Artists"],
    cadenceNote: "Keep artwork center safe-zone clear of player controls and test loop smoothness.",
    autoPostSupported: false,
    honestDisclosure: "Submitted inside Spotify for Artists; KeedoHub tracks readiness and smart link clicks.",
  },
  {
    platform: "x",
    label: "X (Twitter)",
    bestFormats: ["Short Thread / Song Story", "30s Square Video Clip + Smart Link"],
    bestPostingWindows: ["Mon–Fri 09:00–12:00 & 18:00–20:00 local"],
    cadenceNote: "Pin release thread with streaming & fan opt-in link during launch week.",
    autoPostSupported: false,
    honestDisclosure: "Manual publishing workflow: export caption and log live post URL.",
  },
];

export function buildContentCsv(items: ContentItemRecord[]): string {
  const headers = [
    "Title",
    "Platform",
    "Format",
    "Status",
    "Scheduled Date",
    "Release",
    "Content Pillar",
    "Hook",
    "Caption / Copy",
    "CTA",
    "Live Post URL",
    "Published At",
    "Views (Artist-Entered)",
    "Likes (Artist-Entered)",
    "Saves (Artist-Entered)",
    "Clicks (Artist-Entered)",
    "Shares (Artist-Entered)",
    "Performance Notes",
  ];
  const rows = items.map((item) => [
    item.title,
    item.platform,
    item.platformFormat || item.contentType,
    item.status,
    item.scheduledDate || "",
    item.releaseTitle || "",
    item.contentPillar || "",
    item.hook || item.captionHook || "",
    item.copy || item.caption || "",
    item.cta || "",
    item.publicationUrl || "",
    item.publishedAt || "",
    item.performanceLog?.views ?? "",
    item.performanceLog?.likes ?? "",
    item.performanceLog?.saves ?? "",
    item.performanceLog?.clicks ?? "",
    item.performanceLog?.shares ?? "",
    item.performanceLog?.notes || "",
  ]);
  return [
    headers.map(sanitizeCsvCell).join(","),
    ...rows.map((r) => r.map(sanitizeCsvCell).join(",")),
  ].join("\n");
}

export function buildContentMarkdown(items: ContentItemRecord[], artistName: string): string {
  const lines: string[] = [
    `# ${artistName} — Content & Promotion Plan`,
    `Exported from KeedoHub on ${new Date().toISOString().split("T")[0]}`,
    `Note: KeedoHub does not auto-post to external social networks. Copy captions below and log live URLs after posting.`,
    "",
  ];
  for (const item of items) {
    lines.push(`## ${item.title} (${item.platform.toUpperCase()} · ${item.status})`);
    if (item.releaseTitle) lines.push(`- **Release:** ${item.releaseTitle}`);
    if (item.scheduledDate) lines.push(`- **Target Date:** ${item.scheduledDate}${item.scheduledTime ? ` ${item.scheduledTime}` : ""}`);
    if (item.platformFormat || item.contentType) lines.push(`- **Format:** ${item.platformFormat || item.contentType}`);
    if (item.hook || item.captionHook) lines.push(`- **Opening Hook:** ${item.hook || item.captionHook}`);
    if (item.copy || item.caption) lines.push(`- **Copy:** ${item.copy || item.caption}`);
    if (item.cta) lines.push(`- **CTA:** ${item.cta}`);
    if (item.publicationUrl) lines.push(`- **Published URL:** ${item.publicationUrl}`);
    if (item.performanceLog) {
      lines.push(
        `- **Artist-Entered Metrics:** Views ${item.performanceLog.views ?? 0} | Likes ${item.performanceLog.likes ?? 0} | Saves ${item.performanceLog.saves ?? 0} | Clicks ${item.performanceLog.clicks ?? 0} | Shares ${item.performanceLog.shares ?? 0}`
      );
    }
    lines.push("");
  }
  return lines.join("\n");
}

export async function buildArtistGrowthOverview(
  db: Database,
  workspaceId: string,
  options?: { enhanceWithGemini?: boolean }
): Promise<ArtistGrowthOverview> {
  const ws = db.getWorkspaceById(workspaceId);
  const dna = db.getArtistDNA(workspaceId);
  const releases = db.getReleases(workspaceId).filter((r) => !r.archived && r.status !== "archived" && r.status !== "cancelled");
  const activeRelease =
    releases.find((r) => r.status === "scheduled" || r.status === "ready" || r.status === "planning") ||
    releases[0] ||
    null;

  const contentItems = db.getContentItems(workspaceId);
  const fans = db.getArtistFans(workspaceId);
  const subscribedFans = fans.filter((f) => f.status === "subscribed");
  const followerCount = db.getArtistFollowCount(workspaceId);
  const trackingEvents = db.getGrowthTrackingEvents(workspaceId);
  const playlists = db.getPlaylists({ workspaceId });
  const submissions = db.getPlaylistSubmissions({ artistWorkspaceId: workspaceId });
  const publishedOpps = db.getArtistOpportunities({ publishedOnly: true });
  const oppApps = db.getArtistOpportunityApplications(workspaceId);
  const assets = db.getAssets(workspaceId);
  const recStates = db.getGrowthRecommendationStates(workspaceId);
  const stateMap = new Map(recStates.map((s) => [s.recommendationId, s.status]));

  const thirtyDaysAgo = Date.now() - 30 * 24 * 60 * 60 * 1000;
  const recentEvents = trackingEvents.filter((e) => new Date(e.createdAt).getTime() >= thirtyDaysAgo);
  const recentSignups30d = subscribedFans.filter((f) => new Date(f.createdAt).getTime() >= thirtyDaysAgo).length;

  const utmCounts = new Map<string, number>();
  for (const ev of recentEvents) {
    const src = (ev.utmSource || ev.channelLabel || "direct").trim();
    utmCounts.set(src, (utmCounts.get(src) || 0) + 1);
  }
  const topUtmSources = Array.from(utmCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([source, count]) => ({ source, count, provenance: "measured" as const }));

  let daysUntilRelease: number | null = null;
  if (activeRelease?.releaseDate) {
    const ms = Date.parse(`${activeRelease.releaseDate}T00:00:00Z`);
    if (!Number.isNaN(ms)) {
      daysUntilRelease = Math.round((ms - Date.now()) / 86400000);
    }
  }

  const smartLinksCount = activeRelease
    ? Object.values(activeRelease.smartLinks || {}).filter((v) => typeof v === "string" && v.trim()).length +
      (activeRelease.streamingLink ? 1 : 0) +
      (activeRelease.preSaveLink ? 1 : 0)
    : 0;

  const tracksCount = activeRelease
    ? Array.isArray(activeRelease.tracks) && activeRelease.tracks.length > 0
      ? activeRelease.tracks.length
      : activeRelease.masterAudioAssetId || activeRelease.audioAssetId
      ? 1
      : 0
    : 0;

  const growthPlanComplete = Boolean(
    activeRelease?.growthPlan?.primaryGoal &&
      activeRelease?.growthPlan?.targetAudiencePersona &&
      Array.isArray(activeRelease?.growthPlan?.channels) &&
      activeRelease.growthPlan.channels.length > 0
  );

  const publishedItems = contentItems.filter((c) => c.status === "published");
  const scheduledItems = contentItems.filter((c) => c.status === "scheduled");
  const draftOrReadyItems = contentItems.filter((c) => ["idea", "draft", "drafted", "ready", "approved", "review"].includes(c.status));
  const loggedItems = contentItems.filter((c) => Boolean(c.performanceLog));
  const totalArtistEnteredViews = loggedItems.reduce((sum, c) => sum + Number(c.performanceLog?.views || 0), 0);
  const totalArtistEnteredSaves = loggedItems.reduce((sum, c) => sum + Number(c.performanceLog?.saves || 0), 0);

  const hasBio = Boolean(dna?.bio && String(dna.bio).trim().length >= 30);
  const hasRelease = releases.length > 0;
  const hasVisualAssets = assets.some((a) => !a.archived);
  const hasPublicShowcase = Boolean(dna?.publicEnabled);
  const readinessChecks = [hasBio, hasRelease, hasVisualAssets, hasPublicShowcase];
  const scorePct = Math.round((readinessChecks.filter(Boolean).length / readinessChecks.length) * 100);

  const deterministicRecs: Array<Omit<GrowthRecommendationItem, "status">> = [];

  if (!hasRelease) {
    deterministicRecs.push({
      id: "rec_create_release",
      title: "Register your upcoming or active release",
      why: "Your Growth Plan, smart link tracking, and rollout timeline anchor directly to a release record.",
      category: "release",
      priority: "critical",
      targetSection: "releases",
      actionLabel: "Open Releases",
      dataBasis: "0 active releases found in workspace",
      source: "deterministic",
    });
  } else {
    if (!activeRelease?.coverUrl) {
      deterministicRecs.push({
        id: `rec_cover_${activeRelease?.id}`,
        title: `Finalize cover artwork for "${activeRelease?.title}"`,
        why: "Releases with verified artwork convert higher on public release pages, press sheets, and discovery cards.",
        category: "release",
        priority: "critical",
        targetSection: "artwork",
        actionLabel: "Open Artwork Studio",
        dataBasis: `Release "${activeRelease?.title}" has no coverUrl set`,
        source: "deterministic",
      });
    }
    if (!activeRelease?.publicEnabled) {
      deterministicRecs.push({
        id: `rec_public_release_${activeRelease?.id}`,
        title: `Enable public release smart link for "${activeRelease?.title}"`,
        why: "An active /r/ landing page captures measured clicks, QR shares, and direct fan opt-ins.",
        category: "release",
        priority: "high",
        targetSection: "releases",
        actionLabel: "Publish Release Page",
        dataBasis: `Public smart page disabled on "${activeRelease?.title}"`,
        source: "deterministic",
      });
    }
    if (!growthPlanComplete) {
      deterministicRecs.push({
        id: `rec_growth_plan_${activeRelease?.id}`,
        title: `Complete Release Growth Plan for "${activeRelease?.title}"`,
        why: "Defining audience persona, core hooks, and primary goal sharpens promo consistency.",
        category: "release",
        priority: "high",
        targetSection: "releases",
        actionLabel: "Edit Growth Plan",
        dataBasis: `Growth Plan missing persona, goal, or channel targets on "${activeRelease?.title}"`,
        source: "deterministic",
      });
    }
  }

  if (!hasPublicShowcase) {
    deterministicRecs.push({
      id: "rec_enable_artist_page",
      title: "Publish your public Artist Hub & Fan Opt-In page",
      why: "Give listeners one clean KeedoHub home with follow state, shows, links, and direct email signup.",
      category: "audience",
      priority: "high",
      targetSection: "profile",
      actionLabel: "Open Artist DNA",
      dataBasis: "artistDNA.publicEnabled is false",
      source: "deterministic",
    });
  }

  if (contentItems.length < 3) {
    deterministicRecs.push({
      id: "rec_build_content_sprint",
      title: "Build at least 3 promotional content pieces for this cycle",
      why: "Consistent teaser, release-day, and post-release clips give fans multiple entry points to discover the track.",
      category: "content",
      priority: "high",
      targetSection: "content",
      actionLabel: "Open Content Engine",
      dataBasis: `${contentItems.length} total content items logged`,
      source: "deterministic",
    });
  } else if (publishedItems.length > 0 && loggedItems.length === 0) {
    deterministicRecs.push({
      id: "rec_log_post_outcomes",
      title: "Log views and saves on your published content posts",
      why: "Recording honest post-level outcomes helps identify which hooks bring listeners to your smart link.",
      category: "content",
      priority: "medium",
      targetSection: "content",
      actionLabel: "Log Content Outcomes",
      dataBasis: `${publishedItems.length} published items with 0 logged outcomes`,
      source: "deterministic",
    });
  }

  if (subscribedFans.length === 0) {
    deterministicRecs.push({
      id: "rec_capture_first_fans",
      title: "Capture your first direct-to-fan email subscribers",
      why: "Direct opt-ins let you notify core supporters about new drops and live dates independently of social feeds.",
      category: "audience",
      priority: "high",
      targetSection: "fans",
      actionLabel: "Open Fan CRM",
      dataBasis: "0 subscribed fans in CRM",
      source: "deterministic",
    });
  }

  if (playlists.length === 0 && submissions.length === 0 && hasRelease) {
    deterministicRecs.push({
      id: "rec_discovery_playlists",
      title: "Submit a track to verified KeedoHub curators or build a mood playlist",
      why: "Native playlists and verified curator pitches create transparent editorial feedback and discovery exposure.",
      category: "discovery",
      priority: "medium",
      targetSection: "playlists",
      actionLabel: "Open Discovery & Playlists",
      dataBasis: "0 playlists created and 0 curator submissions sent",
      source: "deterministic",
    });
  }

  if (publishedOpps.length > 0 && oppApps.length === 0) {
    deterministicRecs.push({
      id: "rec_explore_opportunities",
      title: `Review ${publishedOpps.length} verified career opportunit${publishedOpps.length === 1 ? "y" : "ies"}`,
      why: "Save or prepare press packs for open grants, live showcases, and sync/editorial calls.",
      category: "opportunity",
      priority: "medium",
      targetSection: "opportunities",
      actionLabel: "Browse Opportunities",
      dataBasis: `${publishedOpps.length} verified opportunities open, 0 saved/applied`,
      source: "deterministic",
    });
  }

  let intelligenceSource: "gemini" | "openai" | "deterministic" = "deterministic";
  let finalRecs = deterministicRecs;

  if (options?.enhanceWithGemini && isGeminiConfigured() && deterministicRecs.length > 0) {
    try {
      const prompt = [
        "You are a concise, grounded music release strategist for an independent artist on KeedoHub.",
        "Rewrite or refine up to 3 actionable growth recommendations ONLY from the real workspace facts below.",
        "Do NOT invent any streams, curators, partners, or guaranteed results.",
        `Artist: ${dna?.artistName || ws?.name || "Independent Artist"} | Genre: ${dna?.genre || "Unspecified"}`,
        activeRelease
          ? `Active Release: "${activeRelease.title}" (${activeRelease.releaseType}), Date: ${activeRelease.releaseDate}, Public Smart Page: ${activeRelease.publicEnabled ? "Enabled" : "Disabled"}, Cover: ${activeRelease.coverUrl ? "Present" : "Missing"}`
          : "Active Release: None",
        `Content Items: ${contentItems.length} total (${publishedItems.length} published, ${loggedItems.length} logged metrics). Fans: ${subscribedFans.length}. Playlists: ${playlists.length}. Submissions: ${submissions.length}.`,
        `Base recommendations JSON: ${JSON.stringify(deterministicRecs.slice(0, 4).map((r) => ({ id: r.id, title: r.title, why: r.why, category: r.category, priority: r.priority, targetSection: r.targetSection, actionLabel: r.actionLabel, dataBasis: r.dataBasis })))}`,
        'Return strict JSON array: [{"id": string, "title": string, "why": string}] keeping exact matching ids.',
      ].join("\n");

      const aiRes = await generateGeminiContent({
        taskId: "growth_recommendations",
        workspaceId,
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        config: { temperature: 0.3, responseMimeType: "application/json" },
        modelOverride: DEFAULT_GEMINI_TEXT_MODEL,
      });
      const text = aiRes?.text || "";
      const parsed = JSON.parse(text);
      const list = Array.isArray(parsed)
        ? parsed
        : Array.isArray((parsed as any)?.recommendations)
        ? (parsed as any).recommendations
        : null;
      if (Array.isArray(list)) {
        const providerSource = aiRes?._aiMeta?.provider === "openai" ? ("openai" as const) : ("gemini" as const);
        const byId = new Map(list.filter((x: any) => x?.id && x?.title && x?.why).map((x: any) => [String(x.id), x]));
        if (byId.size > 0) {
          intelligenceSource = providerSource;
          finalRecs = deterministicRecs.map((rec) => {
            const enhanced = byId.get(rec.id);
            if (!enhanced) return rec;
            return {
              ...rec,
              title: String(enhanced.title).slice(0, 120),
              why: String(enhanced.why).slice(0, 260),
              source: providerSource as any,
            };
          });
        }
      }
    } catch {
      intelligenceSource = "deterministic";
    }
  }

  const recommendations: GrowthRecommendationItem[] = finalRecs.map((rec) => ({
    ...rec,
    status: stateMap.get(rec.id) || "active",
  }));

  return {
    workspaceId,
    generatedAt: new Date().toISOString(),
    intelligenceSource,
    releaseMomentum: {
      hasActiveRelease: Boolean(activeRelease),
      activeReleaseId: activeRelease?.id,
      activeReleaseTitle: activeRelease?.title,
      releaseDate: activeRelease?.releaseDate,
      daysUntilRelease,
      publicPageEnabled: Boolean(activeRelease?.publicEnabled),
      publicSlug: activeRelease?.publicSlug,
      smartLinksCount,
      hasCover: Boolean(activeRelease?.coverUrl),
      tracksCount,
      growthPlanComplete,
      experimentsCount: Array.isArray(activeRelease?.growthPlan?.experiments)
        ? activeRelease.growthPlan.experiments.length
        : 0,
    },
    contentReadiness: {
      totalItems: contentItems.length,
      draftOrReadyCount: draftOrReadyItems.length,
      scheduledCount: scheduledItems.length,
      publishedCount: publishedItems.length,
      loggedOutcomesCount: loggedItems.length,
      totalArtistEnteredViews,
      totalArtistEnteredSaves,
      gapCount: Math.max(0, 3 - contentItems.length),
    },
    audienceSummary: {
      subscribedFansCount: subscribedFans.length,
      totalFansCount: fans.length,
      followerCount,
      recentSignups30d,
      measuredPageViews30d: recentEvents.filter((e) => e.eventType === "artist_page_view" || e.eventType === "release_page_view").length,
      measuredSmartLinkClicks30d: recentEvents.filter((e) => e.eventType === "smart_link_click").length,
      topUtmSources,
    },
    discoverySummary: {
      playlistsCount: playlists.length,
      publicPlaylistsCount: playlists.filter((p) => p.visibility === "public").length,
      submissionsCount: submissions.length,
      acceptedSubmissionsCount: submissions.filter((s) => s.status === "accepted").length,
    },
    opportunityReadiness: {
      scorePct,
      hasBio,
      hasRelease,
      hasVisualAssets,
      hasPublicShowcase,
      savedCount: oppApps.filter((a) => a.status === "saved").length,
      appliedCount: oppApps.filter((a) => a.status === "applied" || a.status === "shortlisted").length,
      publishedOpportunitiesCount: publishedOpps.length,
    },
    recommendations,
    timingGuidance: PLATFORM_TIMING_GUIDANCE,
  };
}
