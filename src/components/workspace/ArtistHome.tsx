import React, { useCallback, useEffect, useState } from "react";
import { useWorkspace } from "../../context/WorkspaceContext";
import { useAuth } from "../../context/AuthContext";
import { useMembership } from "../../hooks/useMembership";
import { api } from "../../services/api";
import {
  ArrowRight,
  ArrowUpRight,
  Bookmark,
  Calendar,
  CheckCircle2,
  Compass,
  Crown,
  Disc3,
  FileText,
  Fingerprint,
  FolderKanban,
  LibraryBig,
  ListMusic,
  Lock,
  Music,
  Package,
  Palette,
  Plus,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Unlock,
  Users,
  X,
} from "lucide-react";

import type {
  ArtistCareerJourney,
  ArtistFeedCategory,
  ArtistFeedItem,
  ArtistFeedResponse,
  ArtistGrowthOverview,
  ArtistReleasePlan,
  ContentItem,
} from "../../types";
import { WorkspaceCulturePulse } from "../culture/WorkspaceCulturePulse";
import { LifecycleIntelligenceStrip } from "./LifecycleIntelligenceStrip";
import { ArtistCareerJourneyView } from "./ArtistCareerJourneyView";
import { ArtistPersonalizedFeedView } from "./ArtistPersonalizedFeedView";

type CommandCenterTab = "overview" | "journey" | "feed";

export function ArtistHome({
  onNotify,
  onNavigateSection,
  onNavigateTab,
}: {
  onNotify: (m: string, t?: "success" | "info" | "error") => void;
  onNavigateSection: (section: string) => void;
  onNavigateTab?: (tab: any, section?: string) => void;
}) {
  const {
    releases,
    projects,
    creativeRequests,
    assets,
    loadArtistDNA,
    setArtworkLaunchIntent,
  } = useWorkspace();
  const { activeWorkspace } = useAuth();
  const { plan: membershipPlan, tier: membershipTier, details: membershipDetails, entitlements } =
    useMembership({ loadDetails: true });

  const [homeTab, setHomeTab] = useState<CommandCenterTab>("overview");
  const [artistDNA, setArtistDNA] = useState<any>(null);
  const [activePlan, setActivePlan] = useState<ArtistReleasePlan | null>(null);
  const [contentItems, setContentItems] = useState<ContentItem[]>([]);
  const [growthOverview, setGrowthOverview] = useState<ArtistGrowthOverview | null>(null);
  const [careerJourney, setCareerJourney] = useState<ArtistCareerJourney | null>(null);
  const [feedData, setFeedData] = useState<ArtistFeedResponse | null>(null);
  const [feedCategory, setFeedCategory] = useState<ArtistFeedCategory | "all">("all");
  const [includeDismissed, setIncludeDismissed] = useState(false);
  const [experienceLoading, setExperienceLoading] = useState(false);

  const activeReleases = releases.filter((r) => r.status !== "cancelled" && r.status !== "archived");
  const currentRelease = activeReleases[0] || null;
  const upcomingRelease = activeReleases[1] || currentRelease;

  const loadFeed = useCallback(
    async (
      workspaceId: string,
      category: ArtistFeedCategory | "all" = feedCategory,
      showDismissed: boolean = includeDismissed
    ) => {
      try {
        const res = await api.experience.getFeed(workspaceId, {
          category,
          includeDismissed: showDismissed,
        });
        setFeedData(res.feed);
      } catch {
        // non-blocking
      }
    },
    [feedCategory, includeDismissed]
  );

  useEffect(() => {
    let mounted = true;
    const fetchAll = async () => {
      if (!activeWorkspace?.id) return;
      setExperienceLoading(true);
      try {
        const dna = await loadArtistDNA();
        if (mounted && dna) setArtistDNA(dna);
      } catch {
        // non-blocking
      }

      if (currentRelease?.id) {
        api.releases
          .getPlan(activeWorkspace.id, currentRelease.id)
          .then((res) => {
            if (mounted) setActivePlan(res.plan);
          })
          .catch(() => {
            if (mounted) setActivePlan(null);
          });
      } else if (mounted) {
        setActivePlan(null);
      }

      try {
        const [itemsRes, growthRes, journeyRes, feedRes] = await Promise.all([
          api.contentItems.list(activeWorkspace.id).catch(() => ({ contentItems: [] })),
          api.growth.getOverview(activeWorkspace.id).catch(() => null),
          api.experience.getCareerJourney(activeWorkspace.id).catch(() => null),
          api.experience
            .getFeed(activeWorkspace.id, { category: feedCategory, includeDismissed })
            .catch(() => null),
        ]);
        if (mounted) {
          setContentItems(itemsRes.contentItems || []);
          setGrowthOverview(growthRes?.overview || null);
          setCareerJourney(journeyRes?.journey || null);
          setFeedData(feedRes?.feed || null);
        }
        // Idempotent contextual return check (never duplicates unread notifications)
        api.experience.evaluateReturnNudges(activeWorkspace.id).catch(() => null);
      } finally {
        if (mounted) setExperienceLoading(false);
      }
    };
    void fetchAll();
    return () => {
      mounted = false;
    };
  }, [activeWorkspace?.id, currentRelease?.id, currentRelease?.updatedAt]);

  const handleSelectFeedCategory = async (cat: ArtistFeedCategory | "all") => {
    setFeedCategory(cat);
    if (activeWorkspace?.id) {
      await loadFeed(activeWorkspace.id, cat, includeDismissed);
    }
  };

  const handleToggleIncludeDismissed = async (next: boolean) => {
    setIncludeDismissed(next);
    if (activeWorkspace?.id) {
      await loadFeed(activeWorkspace.id, feedCategory, next);
    }
  };

  const handleDismissFeedItem = async (itemId: string, action: "dismissed" | "restore" = "dismissed") => {
    if (!activeWorkspace?.id) return;
    try {
      await api.experience.dismissFeedItem(activeWorkspace.id, itemId, action);
      await loadFeed(activeWorkspace.id, feedCategory, includeDismissed);
      onNotify(action === "restore" ? "Item restored to your feed." : "Item dismissed from feed.", "info");
    } catch (err: any) {
      onNotify(err?.message || "Could not update feed item", "error");
    }
  };

  const handleToggleSaveFeedItem = async (itemId: string, saved: boolean) => {
    if (!activeWorkspace?.id) return;
    try {
      await api.experience.toggleSaveFeedItem(activeWorkspace.id, itemId, saved);
      setFeedData((prev) =>
        prev
          ? {
              ...prev,
              items: prev.items.map((it) => (it.id === itemId ? { ...it, isSaved: saved } : it)),
              savedCount: Math.max(0, prev.savedCount + (saved ? 1 : -1)),
            }
          : prev
      );
      onNotify(saved ? "Saved to your artist bookmarks." : "Removed from bookmarks.", "info");
    } catch (err: any) {
      onNotify(err?.message || "Could not update bookmark", "error");
    }
  };

  const handleNavigateTarget = (targetSection: string, targetSubTab?: string) => {
    if (targetSubTab) {
      if (targetSubTab === "content-engine") {
        onNavigateSection("content");
        return;
      }
      onNavigateSection(targetSubTab);
      return;
    }
    onNavigateSection(targetSection || "home");
  };

  const handleOpenFeedItem = (item: ArtistFeedItem) => {
    if (item.internalPath) {
      if (item.internalPath.startsWith("/artist/") && onNavigateTab) {
        window.history.pushState({}, "", item.internalPath);
        onNavigateTab("public-artist");
        return;
      }
      if (item.internalPath.startsWith("/journal/") && onNavigateTab) {
        window.history.pushState({}, "", item.internalPath);
        onNavigateTab("journal");
        return;
      }
    }
    if (item.targetSubTab || item.targetSection) {
      handleNavigateTarget(item.targetSection || "creative-department", item.targetSubTab);
      return;
    }
    if (item.externalUrl) {
      window.open(item.externalUrl, "_blank", "noopener,noreferrer");
    }
  };

  // Canonical Artist Identity
  const artistName = artistDNA?.artistName || activeWorkspace?.name || "Artist";
  const stageName = artistDNA?.stageName || "";
  const genre = artistDNA?.genre || "Independent";
  const subgenre = artistDNA?.subgenre || artistDNA?.soundDescription || "";
  const location = artistDNA?.location || "";
  const careerStage = artistDNA?.careerStage || artistDNA?.preferences?.stage || "Emerging Artist";
  const activeCoverUrl = activePlan?.coverMilestone?.coverUrl || currentRelease?.coverUrl || "";
  const activeTrackCount = Array.isArray(currentRelease?.tracks)
    ? currentRelease.tracks.length
    : currentRelease?.masterAudioAssetId || currentRelease?.audioAssetId
    ? 1
    : 0;

  const activeProjects = projects.filter((p) => p.status !== "completed").slice(0, 3);
  const outstandingRequests = creativeRequests.filter(
    (r) => r.status !== "completed" && r.status !== "cancelled"
  );
  const pendingReviewRequests = creativeRequests.filter((r: any) =>
    ["CLIENT_REVIEW", "IN_REVIEW", "AWAITING_REVIEW"].includes(
      String(r.lifecycleStatus || r.status || "").toUpperCase()
    )
  );
  const pendingReviewCount =
    pendingReviewRequests.length + (activePlan?.stats.awaitingReview ?? 0);

  const deliveredCount = activePlan ? activePlan.stats.delivered + activePlan.stats.approved : 0;
  const inProductionCount = activePlan
    ? activePlan.stats.inProduction + activePlan.stats.awaitingReview + activePlan.stats.revisionRequested
    : 0;
  const requestedOrSuggestedCount = activePlan
    ? activePlan.stats.requested + activePlan.stats.suggested
    : 0;

  const requestsUsedThisCycle = membershipDetails?.usage?.requestsUsedThisCycle ?? 0;
  const requestsLimitThisCycle =
    entitlements?.limits?.productionRequests ?? (membershipTier === "pro" ? 12 : 2);

  const recentDeliveries = assets.slice(0, 4);

  const primaryAction =
    pendingReviewCount > 0
      ? {
          label: `Review Studio Proof (${pendingReviewCount})`,
          onClick: () => onNavigateSection("review"),
        }
      : currentRelease && (!activePlan || activePlan.coverMilestone.status === "not_requested")
      ? {
          label: "Develop Cover Artwork",
          onClick: () => {
            if (setArtworkLaunchIntent && currentRelease) {
              setArtworkLaunchIntent({ releaseId: currentRelease.id, purpose: "cover_artwork" });
            }
            onNavigateSection("artwork");
          },
        }
      : currentRelease
      ? {
          label: "Open Active Release",
          onClick: () => onNavigateSection("releases"),
        }
      : {
          label: "Register Next Release",
          onClick: () => onNavigateSection("releases"),
        };

  const quickLaunchItems = [
    { id: "releases", label: "Releases", meta: `${activeReleases.length} active`, icon: Disc3 },
    { id: "artwork", label: "Artwork Studio", meta: "Cover & Visuals", icon: Palette },
    { id: "content", label: "Content Engine", meta: `${contentItems.length} drafts`, icon: Sparkles },
    {
      id: "growth",
      label: "Growth Hub",
      meta: growthOverview
        ? `${growthOverview.audienceSummary.totalFansCount} fans · ${growthOverview.audienceSummary.followerCount} followers`
        : "Audience & Reach",
      icon: TrendingUp,
    },
    { id: "opportunities", label: "Opportunities", meta: "Verified Calls", icon: Compass },
    { id: "playlists", label: "Playlists", meta: "Curator Pitches", icon: ListMusic },
    { id: "asset-kits", label: "Career Kits", meta: "EPK & Rollout", icon: Package },
    { id: "library", label: "Asset Vault", meta: `${assets.length} files`, icon: LibraryBig },
    { id: "documents", label: "Documents", meta: "Press & Rights", icon: FileText },
    { id: "profile", label: "Artist DNA", meta: "Identity & Hub", icon: Fingerprint },
  ];

  const topFeedPreview = (feedData?.items || []).slice(0, 3);

  return (
    <div className="workspace-page space-y-5 max-w-6xl mx-auto">
      {/* 1. Solid Branded Artist Command Stage */}
      <section className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 sm:p-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
          <div className="lg:col-span-7 space-y-3.5">
            <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] font-bold tracking-[0.18em] text-[var(--accent-pill-text)] uppercase">
              <span className="h-[2px] w-4 shrink-0 bg-[var(--accent-color)]" />
              <span>Artist Command Center</span>
              <span className="text-[var(--bento-subtle)]">·</span>
              <span className="text-[var(--bento-muted)] font-medium">
                {genre}
                {subgenre ? ` / ${subgenre}` : ""}
                {location ? ` · ${location}` : ""}
                {` · ${careerStage}`}
              </span>
            </div>

            <div className="space-y-1">
              <h1 className="text-2xl sm:text-3xl font-bold text-[var(--bento-text)] tracking-tight">
                {stageName ? `${stageName} (${artistName})` : artistName}
              </h1>
              <p className="text-xs sm:text-sm text-[var(--bento-muted)] max-w-xl leading-relaxed">
                {activePlan
                  ? `Active cycle: "${activePlan.releaseTitle}" — ${activePlan.coverMilestone.label}.`
                  : "Between releases or prepping your next drop — keep your identity sharp, grow direct fans, and catch aligned career opportunities."}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={primaryAction.onClick}
                className="bg-theme-accent inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold shadow-sm transition-all cursor-pointer whitespace-nowrap min-h-[44px]"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span>{primaryAction.label}</span>
              </button>

              <button
                type="button"
                onClick={() => onNavigateSection("creative-department")}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] hover:border-[var(--accent-border)] px-4 py-2.5 text-xs font-bold text-[var(--bento-text)] transition-colors cursor-pointer whitespace-nowrap min-h-[44px]"
              >
                <Palette className="w-4 h-4 text-[var(--accent-pill-text)] shrink-0" />
                <span>Creative Dept</span>
              </button>

              <button
                type="button"
                onClick={() => onNavigateSection("profile")}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] hover:border-[var(--accent-border)] px-3.5 py-2.5 text-xs font-semibold text-[var(--bento-text)] transition-colors cursor-pointer whitespace-nowrap min-h-[44px]"
              >
                <Fingerprint className="w-4 h-4 text-[var(--accent-pill-text)] shrink-0" />
                <span>Artist DNA</span>
              </button>
            </div>
          </div>

          {/* Right Priority Command Card */}
          <div className="lg:col-span-5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2 border-b border-[var(--bento-border)] pb-2.5">
              <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--accent-pill-text)]">
                Right Now · Priority Focus
              </span>
              {careerJourney && (
                <span className="text-[11px] font-bold text-[var(--bento-text)] tabular-nums">
                  {careerJourney.completedDimensions}/{careerJourney.totalDimensions} Pillars
                </span>
              )}
            </div>

            {careerJourney ? (
              <>
                <div className="space-y-1">
                  <p className="text-sm font-bold text-[var(--bento-text)]">
                    {careerJourney.currentFocus.title}
                  </p>
                  <p className="text-xs text-[var(--bento-muted)] leading-relaxed">
                    {careerJourney.currentFocus.reason}
                  </p>
                </div>

                <div className="h-1.5 w-full rounded-full bg-[var(--bento-card)] border border-[var(--bento-border)] overflow-hidden">
                  <div
                    className="h-full bg-[var(--accent-color)] transition-all duration-500"
                    style={{ width: `${Math.max(5, careerJourney.overallCompletionPct)}%` }}
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => setHomeTab("journey")}
                    className="text-xs font-bold text-[var(--accent-pill-text)] hover:underline cursor-pointer inline-flex items-center gap-1 min-h-[36px]"
                  >
                    <span>Explore 10-Pillar Journey</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleNavigateTarget(
                        careerJourney.currentFocus.targetSection,
                        careerJourney.currentFocus.targetSubTab
                      )
                    }
                    className="rounded-lg bg-theme-accent px-3 py-1.5 text-[11px] font-bold cursor-pointer min-h-[36px]"
                  >
                    {careerJourney.currentFocus.actionLabel}
                  </button>
                </div>
              </>
            ) : (
              <div className="space-y-2 py-2">
                <p className="text-xs text-[var(--bento-muted)]">
                  Keep your workspace active — check your Career Journey and matched artist opportunities below.
                </p>
                <button
                  type="button"
                  onClick={() => setHomeTab("feed")}
                  className="text-xs font-bold text-[var(--accent-pill-text)] hover:underline cursor-pointer"
                >
                  Open Personalized Feed →
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Sub-view Tabs directly inside Home — preserves 5 top-level workspace nav */}
        <div
          className="mt-5 pt-4 border-t border-[var(--bento-border)] flex flex-wrap items-center justify-between gap-3"
          role="tablist"
          aria-label="Command Center Views"
        >
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              role="tab"
              aria-selected={homeTab === "overview"}
              onClick={() => setHomeTab("overview")}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer min-h-[42px] ${
                homeTab === "overview"
                  ? "bg-theme-accent text-white"
                  : "border border-[var(--bento-border)] bg-[var(--bento-elevated)] text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
              }`}
            >
              Command Center
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={homeTab === "journey"}
              onClick={() => setHomeTab("journey")}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer min-h-[42px] tabular-nums ${
                homeTab === "journey"
                  ? "bg-theme-accent text-white"
                  : "border border-[var(--bento-border)] bg-[var(--bento-elevated)] text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
              }`}
            >
              Career Journey{" "}
              {careerJourney ? `(${careerJourney.completedDimensions}/${careerJourney.totalDimensions})` : ""}
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={homeTab === "feed"}
              onClick={() => setHomeTab("feed")}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer min-h-[42px] tabular-nums ${
                homeTab === "feed"
                  ? "bg-theme-accent text-white"
                  : "border border-[var(--bento-border)] bg-[var(--bento-elevated)] text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
              }`}
            >
              For You Feed {feedData ? `(${feedData.categoryCounts.all})` : ""}
            </button>
          </div>

          <button
            type="button"
            onClick={() => onNavigateSection("membership")}
            className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer tabular-nums min-h-[36px]"
          >
            <Crown className="w-3.5 h-3.5 text-amber-500" />
            <span>
              {membershipPlan || (membershipTier === "pro" ? "Pro Artist" : "Starter Free")} ·{" "}
              <strong className="text-[var(--bento-text)]">
                {requestsUsedThisCycle}/{requestsLimitThisCycle}
              </strong>{" "}
              briefs this cycle
            </span>
          </button>
        </div>
      </section>

      {homeTab === "journey" && (
        <ArtistCareerJourneyView
          journey={careerJourney}
          loading={experienceLoading}
          onNavigateTarget={handleNavigateTarget}
        />
      )}

      {homeTab === "feed" && (
        <ArtistPersonalizedFeedView
          feed={feedData}
          loading={experienceLoading}
          selectedCategory={feedCategory}
          includeDismissed={includeDismissed}
          onSelectCategory={handleSelectFeedCategory}
          onToggleIncludeDismissed={handleToggleIncludeDismissed}
          onDismissItem={handleDismissFeedItem}
          onToggleSaveItem={handleToggleSaveFeedItem}
          onOpenItem={handleOpenFeedItem}
          onNavigateProfile={() => onNavigateSection("profile")}
        />
      )}

      {homeTab === "overview" && (
        <>
          {/* Resume Onboarding & Contextual Activation Guidance */}
          <LifecycleIntelligenceStrip
            workspaceId={activeWorkspace?.id}
            identity="artist"
            onNavigateSection={onNavigateSection}
            onNotify={onNotify}
          />

          {/* Grounded Workspace Snapshot + Quick Navigation */}
          <section className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 space-y-4">
            <div className="grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[var(--bento-border)] gap-y-3 sm:gap-y-0 pb-4 border-b border-[var(--bento-border)]">
              <button
                type="button"
                onClick={() => onNavigateSection("growth")}
                className="text-left sm:pr-4 cursor-pointer group min-h-[44px]"
              >
                <p className="text-[10px] font-mono uppercase text-[var(--bento-subtle)]">Direct Audience</p>
                <p className="text-xl font-bold text-[var(--bento-text)] tabular-nums mt-0.5 group-hover:text-[var(--accent-pill-text)]">
                  {growthOverview ? growthOverview.audienceSummary.totalFansCount : 0} fans
                </p>
                <p className="text-[11px] text-[var(--bento-muted)] tabular-nums">
                  {growthOverview ? growthOverview.audienceSummary.followerCount : 0} hub followers
                </p>
              </button>

              <button
                type="button"
                onClick={() => onNavigateSection("content")}
                className="text-left sm:px-4 cursor-pointer group min-h-[44px]"
              >
                <p className="text-[10px] font-mono uppercase text-[var(--bento-subtle)]">Campaign Output</p>
                <p className="text-xl font-bold text-[var(--bento-text)] tabular-nums mt-0.5 group-hover:text-[var(--accent-pill-text)]">
                  {growthOverview ? growthOverview.contentReadiness.publishedCount : 0} published
                </p>
                <p className="text-[11px] text-[var(--bento-muted)] tabular-nums">
                  {growthOverview ? growthOverview.contentReadiness.scheduledCount : 0} scheduled ·{" "}
                  {contentItems.length} total
                </p>
              </button>

              <button
                type="button"
                onClick={() => onNavigateSection("growth")}
                className="text-left sm:px-4 cursor-pointer group min-h-[44px]"
              >
                <p className="text-[10px] font-mono uppercase text-[var(--bento-subtle)]">Measured Reach (30d)</p>
                <p className="text-xl font-bold text-[var(--bento-text)] tabular-nums mt-0.5 group-hover:text-[var(--accent-pill-text)]">
                  {growthOverview ? growthOverview.audienceSummary.measuredSmartLinkClicks30d : 0} clicks
                </p>
                <p className="text-[11px] text-[var(--bento-muted)] tabular-nums">
                  {growthOverview ? growthOverview.audienceSummary.measuredPageViews30d : 0} public page visits
                </p>
              </button>

              <button
                type="button"
                onClick={() => onNavigateSection("opportunities")}
                className="text-left sm:pl-4 cursor-pointer group min-h-[44px]"
              >
                <p className="text-[10px] font-mono uppercase text-[var(--bento-subtle)]">Opportunities &amp; Pitches</p>
                <p className="text-xl font-bold text-[var(--bento-text)] tabular-nums mt-0.5 group-hover:text-[var(--accent-pill-text)]">
                  {growthOverview ? growthOverview.opportunityReadiness.publishedOpportunitiesCount : 0} open calls
                </p>
                <p className="text-[11px] text-[var(--bento-muted)] tabular-nums">
                  {growthOverview ? growthOverview.discoverySummary.submissionsCount : 0} playlist pitches
                </p>
              </button>
            </div>

            {/* Compact Studio Shortcuts */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {quickLaunchItems.map((item) => {
                const IconComp = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onNavigateSection(item.id)}
                    className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] hover:border-[var(--accent-border)] p-3 text-left flex items-center gap-2.5 transition-colors cursor-pointer min-h-[48px]"
                  >
                    <IconComp className="w-4 h-4 text-[var(--accent-pill-text)] shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[var(--bento-text)] truncate">{item.label}</p>
                      <p className="text-[10px] text-[var(--bento-subtle)] truncate tabular-nums">{item.meta}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Pending Studio Review Callout */}
          {pendingReviewCount > 0 && (
            <div className="rounded-2xl border border-amber-500/45 bg-[var(--bento-card)] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <ShieldCheck className="w-5 h-5 text-amber-500 shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs sm:text-sm font-bold text-[var(--bento-text)] tabular-nums">
                    {pendingReviewCount} Studio Proof{pendingReviewCount > 1 ? "s" : ""} Ready for Your Sign-Off
                  </p>
                  <p className="text-xs text-[var(--bento-muted)]">
                    Inspect previews in the Review Room to approve final delivery or request revisions.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigateSection("review")}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-theme-accent px-4 py-2.5 text-xs font-bold shrink-0 cursor-pointer min-h-[44px]"
              >
                <span>Open Review Room</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Active Release & Studio Work Row */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Active Release Card */}
            <section className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 space-y-4">
              <div className="flex items-center justify-between gap-2 border-b border-[var(--bento-border)] pb-3">
                <div className="flex items-center gap-2">
                  <Disc3 className="w-4 h-4 text-[var(--accent-pill-text)]" />
                  <h2 className="text-sm font-bold text-[var(--bento-text)]">Active Release &amp; Rollout Gate</h2>
                </div>
                {currentRelease && (
                  <span className="font-mono text-[10px] font-bold text-[var(--accent-pill-text)] uppercase tracking-wider">
                    {String(currentRelease.status || "planning").replace(/_/g, " ")}
                  </span>
                )}
              </div>

              {currentRelease ? (
                <div className="space-y-4">
                  <div className="flex gap-4 items-start">
                    <div className="w-20 h-20 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] overflow-hidden shrink-0">
                      {activeCoverUrl ? (
                        <img
                          src={activeCoverUrl}
                          alt={currentRelease.title}
                          className="w-full h-full object-cover"
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center text-[var(--bento-subtle)]">
                          <Disc3 className="w-6 h-6" />
                          <span className="text-[9px] font-mono uppercase mt-1">Cover Pending</span>
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="font-mono text-[10px] font-semibold text-[var(--bento-subtle)] uppercase tabular-nums">
                        {currentRelease.releaseType || "Single"} · {upcomingRelease?.releaseDate || "Date TBA"}
                        {activeTrackCount > 0 ? ` · ${activeTrackCount} track${activeTrackCount > 1 ? "s" : ""}` : ""}
                      </p>
                      <h3 className="text-base font-bold text-[var(--bento-text)] truncate">
                        {currentRelease.title}
                      </h3>
                      <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px]">
                        {activePlan && (
                          <span
                            className={`inline-flex items-center gap-1 font-bold ${
                              activePlan.coverMilestone.coverUnlocked
                                ? "text-emerald-600 dark:text-emerald-400"
                                : "text-amber-600 dark:text-amber-400"
                            }`}
                          >
                            {activePlan.coverMilestone.coverUnlocked ? (
                              <Unlock className="w-3.5 h-3.5" />
                            ) : (
                              <Lock className="w-3.5 h-3.5" />
                            )}
                            <span>{activePlan.coverMilestone.label}</span>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 divide-x divide-[var(--bento-border)] rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] py-2.5 text-center tabular-nums">
                    <div>
                      <p className="text-base font-bold text-emerald-600 dark:text-emerald-400">{deliveredCount}</p>
                      <p className="text-[10px] font-mono text-[var(--bento-subtle)] uppercase">Ready</p>
                    </div>
                    <div>
                      <p className="text-base font-bold text-amber-600 dark:text-amber-400">{inProductionCount}</p>
                      <p className="text-[10px] font-mono text-[var(--bento-subtle)] uppercase">Active</p>
                    </div>
                    <div>
                      <p className="text-base font-bold text-[var(--bento-text)]">{requestedOrSuggestedCount}</p>
                      <p className="text-[10px] font-mono text-[var(--bento-subtle)] uppercase">Planned</p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onNavigateSection("releases")}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-3.5 py-2 text-xs font-bold cursor-pointer min-h-[40px]"
                    >
                      <span>Open Release Plan</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigateSection("artwork")}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-3.5 py-2 text-xs font-bold text-[var(--bento-text)] hover:border-[var(--accent-border)] cursor-pointer min-h-[40px]"
                    >
                      <Palette className="w-3.5 h-3.5 text-[var(--accent-pill-text)]" />
                      <span>Artwork Studio</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-[var(--bento-border)] p-6 text-center space-y-2.5">
                  <Calendar className="w-6 h-6 text-[var(--bento-subtle)] mx-auto" />
                  <p className="text-xs font-semibold text-[var(--bento-text)]">No active release registered yet</p>
                  <p className="text-xs text-[var(--bento-muted)]">
                    Register a single, EP, or album to unlock milestone cover briefs, smart pages, and rollout tools.
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigateSection("releases")}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-4 py-2 text-xs font-bold cursor-pointer min-h-[44px]"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Register First Release</span>
                  </button>
                </div>
              )}
            </section>

            {/* Studio Requests & Active Projects Summary */}
            <section className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 space-y-4">
              <div className="flex items-center justify-between gap-2 border-b border-[var(--bento-border)] pb-3">
                <div className="flex items-center gap-2">
                  <FolderKanban className="w-4 h-4 text-[var(--accent-pill-text)]" />
                  <h2 className="text-sm font-bold text-[var(--bento-text)]">
                    Active Production &amp; Requests
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateSection("requests")}
                  className="text-xs font-bold text-[var(--accent-pill-text)] hover:underline inline-flex items-center gap-1 cursor-pointer min-h-[36px]"
                >
                  <span>Open My Work</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {outstandingRequests.length === 0 && activeProjects.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[var(--bento-border)] p-6 text-center space-y-2">
                  <CheckCircle2 className="w-6 h-6 text-emerald-500 mx-auto" />
                  <p className="text-xs font-semibold text-[var(--bento-text)]">Studio queue is clear</p>
                  <p className="text-xs text-[var(--bento-muted)]">
                    Commission release cover artwork, promo packs, or an EPK anytime from Creative Dept.
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigateSection("catalog")}
                    className="text-xs font-bold text-[var(--accent-pill-text)] hover:underline cursor-pointer min-h-[36px]"
                  >
                    Browse Artist Creative Catalog →
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-[var(--bento-border)]">
                  {outstandingRequests.slice(0, 3).map((req) => (
                    <div key={req.id} className="py-2.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[var(--bento-text)] truncate">
                          {req.title || req.serviceName}
                        </p>
                        <p className="text-[11px] text-[var(--bento-subtle)]">
                          Studio Request · {req.serviceName || "Creative Production"}
                        </p>
                      </div>
                      <span className="text-[11px] font-bold text-amber-600 dark:text-amber-400 capitalize shrink-0">
                        {req.lifecycleStatus ? req.lifecycleStatus.replace(/_/g, " ") : req.status}
                      </span>
                    </div>
                  ))}
                  {activeProjects.slice(0, 2).map((proj) => {
                    const total = proj.tasks?.length || 0;
                    const done = proj.tasks?.filter((t) => t.completed).length || 0;
                    return (
                      <div key={proj.id} className="py-2.5 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[var(--bento-text)] truncate">
                            {proj.name || proj.title}
                          </p>
                          <p className="text-[11px] text-[var(--bento-subtle)] tabular-nums">
                            Project · {done}/{total} tasks · {proj.deadline || "Ongoing"}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onNavigateSection("projects")}
                          className="text-[11px] font-bold text-[var(--accent-pill-text)] hover:underline shrink-0 cursor-pointer"
                        >
                          Open
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>

          {/* Personalized Feed Preview ("Why Return Today?") */}
          <section className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--bento-border)] pb-3">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[var(--accent-pill-text)]" />
                  <h2 className="text-sm font-bold text-[var(--bento-text)]">
                    Recommended For You Today
                  </h2>
                </div>
                <p className="text-xs text-[var(--bento-muted)]">
                  Matched opportunities, open collaborators, playlists, and studio nudges for {artistName}.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHomeTab("feed")}
                className="inline-flex items-center gap-1 text-xs font-bold text-[var(--accent-pill-text)] hover:underline cursor-pointer min-h-[36px] tabular-nums"
              >
                <span>Open Full Feed ({feedData?.categoryCounts.all || 0})</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {topFeedPreview.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--bento-border)] p-5 text-center space-y-2">
                <p className="text-xs text-[var(--bento-muted)]">
                  Add your genre, city, and career focus in Artist DNA to surface tailored opportunities and collaborators.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigateSection("profile")}
                  className="text-xs font-bold text-[var(--accent-pill-text)] hover:underline cursor-pointer"
                >
                  Calibrate Matching Profile →
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {topFeedPreview.map((item) => (
                  <article
                    key={item.id}
                    className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--accent-pill-text)]">
                          {item.categoryLabel}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => void handleToggleSaveFeedItem(item.id, !item.isSaved)}
                            aria-label={item.isSaved ? "Unsave" : "Save"}
                            className={`p-1 rounded-lg cursor-pointer ${
                              item.isSaved
                                ? "text-[var(--accent-pill-text)]"
                                : "text-[var(--bento-subtle)] hover:text-[var(--bento-text)]"
                            }`}
                          >
                            <Bookmark className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDismissFeedItem(item.id, "dismissed")}
                            aria-label="Dismiss recommendation"
                            className="p-1 rounded-lg text-[var(--bento-subtle)] hover:text-rose-500 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <h3 className="text-xs sm:text-sm font-bold text-[var(--bento-text)] line-clamp-2">
                        {item.title}
                      </h3>
                      <p className="text-[11px] text-[var(--bento-muted)] line-clamp-2">
                        {item.whyRecommended}
                      </p>
                    </div>

                    {item.externalUrl && !item.targetSection ? (
                      <a
                        href={item.externalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-bold text-[var(--accent-pill-text)] hover:underline w-fit min-h-[36px]"
                      >
                        <span>{item.ctaLabel}</span>
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </a>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleOpenFeedItem(item)}
                        className="inline-flex items-center gap-1 text-xs font-bold text-[var(--accent-pill-text)] hover:underline w-fit cursor-pointer min-h-[36px]"
                      >
                        <span>{item.ctaLabel}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </article>
                ))}
              </div>
            )}
          </section>

          {/* Recent Studio Deliveries */}
          <section className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-[var(--bento-border)] pb-3">
              <div>
                <h2 className="text-sm font-bold text-[var(--bento-text)]">Recent Studio Deliveries</h2>
                <p className="text-xs text-[var(--bento-muted)]">
                  Completed master assets delivered directly into your Library.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigateSection("library")}
                className="flex items-center gap-1 text-xs font-bold text-[var(--accent-pill-text)] hover:underline cursor-pointer shrink-0 min-h-[36px]"
              >
                <span>Browse Library</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {recentDeliveries.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--bento-border)] p-5 text-center text-xs text-[var(--bento-muted)]">
                Completed artwork and visual assets will appear here once delivered into your Library.
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {recentDeliveries.map((asset) => (
                  <div
                    key={asset.id}
                    className="group rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-2.5 space-y-2 hover:border-[var(--accent-border)] transition-colors"
                  >
                    <div className="w-full aspect-square rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] overflow-hidden relative">
                      {asset.url ? (
                        <img
                          src={asset.url}
                          alt={asset.name}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-[var(--bento-subtle)]">
                          <Music className="w-8 h-8" />
                        </div>
                      )}
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-xs font-bold text-[var(--bento-text)] truncate">{asset.name}</h3>
                      <p className="text-[10px] text-[var(--bento-subtle)] capitalize">
                        {asset.category || "Master Asset"}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <WorkspaceCulturePulse
            identity="artist"
            workspaceId={activeWorkspace?.id}
            placement="workspace_contextual"
            onNavigateSection={onNavigateSection}
            onNavigateTab={onNavigateTab}
          />
        </>
      )}
    </div>
  );
}
