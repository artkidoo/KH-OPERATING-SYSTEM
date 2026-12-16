import React, { useCallback, useEffect, useState } from "react";
import { useWorkspace } from "../../context/WorkspaceContext";
import { useAuth } from "../../context/AuthContext";
import { useMembership } from "../../hooks/useMembership";
import { api } from "../../services/api";
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Bookmark,
  Calendar,
  CheckCircle2,
  Clock,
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
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Target,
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
  ArtistGrowthIntelligence,
  ArtistGrowthOverview,
  ArtistNextAction,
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
    setActiveReleaseId,
    setWorkspaceNavIntent,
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
  const [growthIntelligence, setGrowthIntelligence] = useState<ArtistGrowthIntelligence | null>(null);
  const [careerJourney, setCareerJourney] = useState<ArtistCareerJourney | null>(null);
  const [feedData, setFeedData] = useState<ArtistFeedResponse | null>(null);
  const [feedCategory, setFeedCategory] = useState<ArtistFeedCategory | "all">("all");
  const [includeDismissed, setIncludeDismissed] = useState(false);
  const [experienceLoading, setExperienceLoading] = useState(false);
  const [actionBucketTab, setActionBucketTab] = useState<"active" | "snoozed" | "dismissed" | "completed">("active");
  const [actionUpdatingId, setActionUpdatingId] = useState<string | null>(null);
  const [snoozeMenuActionId, setSnoozeMenuActionId] = useState<string | null>(null);
  const [customSnoozeDate, setCustomSnoozeDate] = useState("");

  const activeReleases = releases.filter((r) => r.status !== "cancelled" && r.status !== "archived");
  const currentRelease = activeReleases[0] || null;
  const upcomingRelease = activeReleases[1] || currentRelease;

  const refreshIntelligence = useCallback(async () => {
    if (!activeWorkspace?.id) return;
    try {
      const [intelRes, journeyRes] = await Promise.all([
        api.growth.getIntelligence(activeWorkspace.id).catch(() => null),
        api.experience.getCareerJourney(activeWorkspace.id).catch(() => null),
      ]);
      if (intelRes?.intelligence) setGrowthIntelligence(intelRes.intelligence);
      if (journeyRes?.journey) setCareerJourney(journeyRes.journey);
    } catch {
      // non-blocking
    }
  }, [activeWorkspace?.id]);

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
        const [itemsRes, growthRes, intelRes, journeyRes, feedRes] = await Promise.all([
          api.contentItems.list(activeWorkspace.id).catch(() => ({ contentItems: [] })),
          api.growth.getOverview(activeWorkspace.id).catch(() => null),
          api.growth.getIntelligence(activeWorkspace.id).catch(() => null),
          api.experience.getCareerJourney(activeWorkspace.id).catch(() => null),
          api.experience
            .getFeed(activeWorkspace.id, { category: feedCategory, includeDismissed })
            .catch(() => null),
        ]);
        if (mounted) {
          setContentItems(itemsRes.contentItems || []);
          setGrowthOverview(growthRes?.overview || null);
          setGrowthIntelligence(intelRes?.intelligence || null);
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

  const handleNavigateTarget = (
    targetSection: string,
    targetSubTab?: string,
    targetReleaseId?: string
  ) => {
    if (targetReleaseId) {
      setActiveReleaseId(targetReleaseId);
    }

    if (targetSection === "home") {
      if (targetSubTab === "journey" || targetSubTab === "feed" || targetSubTab === "overview") {
        setHomeTab(targetSubTab);
      }
      return;
    }

    if (targetSection === "artwork" && setArtworkLaunchIntent && targetReleaseId) {
      setArtworkLaunchIntent({ releaseId: targetReleaseId, purpose: "cover_artwork" });
    }

    if (targetSection === "releases") {
      const releaseTab =
        targetSubTab === "overview" ||
        targetSubTab === "timeline" ||
        targetSubTab === "creative" ||
        targetSubTab === "content" ||
        targetSubTab === "links" ||
        targetSubTab === "results"
          ? targetSubTab
          : undefined;
      setWorkspaceNavIntent({
        releaseId: targetReleaseId || currentRelease?.id,
        releaseTab,
      });
      onNavigateSection("releases");
      return;
    }

    if (targetSubTab === "content-engine" || targetSection === "content") {
      setWorkspaceNavIntent({
        contentFilterReleaseId: targetReleaseId,
      });
      onNavigateSection("content");
      return;
    }

    if (
      targetSubTab === "playlists" ||
      targetSubTab === "fans" ||
      targetSubTab === "collaborations" ||
      targetSubTab === "growth" ||
      targetSection === "playlists" ||
      targetSection === "fans" ||
      targetSection === "collaborations" ||
      targetSection === "growth"
    ) {
      const growthTab =
        targetSubTab === "playlists" || targetSection === "playlists"
          ? "playlists"
          : targetSubTab === "fans" || targetSection === "fans"
          ? "fans"
          : targetSubTab === "collaborations" || targetSection === "collaborations"
          ? "collaborations"
          : "growth";
      setWorkspaceNavIntent({
        growthTab,
        pitchReleaseId: targetReleaseId,
      });
      onNavigateSection(growthTab);
      return;
    }

    if (targetSubTab) {
      onNavigateSection(targetSubTab);
      return;
    }
    onNavigateSection(targetSection || "home");
  };

  const handleOpenNextAction = (action: ArtistNextAction) => {
    handleNavigateTarget(action.targetSection, action.targetSubTab, action.targetReleaseId);
  };

  const handleManageNextAction = async (
    action: ArtistNextAction,
    payload: {
      action: "reopen" | "snooze" | "dismiss" | "complete";
      snoozePreset?: "tomorrow" | "one_week" | "custom";
      snoozedUntil?: string;
    }
  ) => {
    if (!activeWorkspace?.id) return;
    setActionUpdatingId(action.id);
    try {
      const res = await api.growth.updateNextAction(activeWorkspace.id, action.id, payload);
      if (res.intelligence) {
        setGrowthIntelligence(res.intelligence);
      }
      setSnoozeMenuActionId(null);
      setCustomSnoozeDate("");
      if (payload.action === "complete") {
        onNotify("Action completed and workspace milestone updated.", "success");
        void refreshIntelligence();
      } else if (payload.action === "snooze") {
        const untilLabel = res.state?.snoozedUntil ? ` until ${res.state.snoozedUntil}` : "";
        onNotify(`Action snoozed${untilLabel}.`, "info");
      } else if (payload.action === "dismiss") {
        onNotify("Action dismissed. You can reopen it anytime under Dismissed.", "info");
      } else {
        onNotify("Action restored to your active queue.", "success");
        void refreshIntelligence();
      }
    } catch (err: any) {
      onNotify(err?.message || "Could not update action state", "error");
    } finally {
      setActionUpdatingId(null);
    }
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
      {/* 1. Solid Editorial Artist Command Stage */}
      <section className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 sm:p-6">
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
                className="bg-theme-accent inline-flex items-center justify-center gap-1.5 rounded-md px-4 py-2.5 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap min-h-[44px]"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span>{primaryAction.label}</span>
              </button>

              <button
                type="button"
                onClick={() => onNavigateSection("creative-department")}
                className="inline-flex items-center justify-center gap-1.5 rounded-md border border-[var(--bento-border)] bg-[var(--bento-bg)] hover:border-[var(--accent-border)] px-4 py-2.5 text-xs font-bold text-[var(--bento-text)] transition-colors cursor-pointer whitespace-nowrap min-h-[44px]"
              >
                <Palette className="w-4 h-4 text-[var(--accent-pill-text)] shrink-0" />
                <span>Creative Dept</span>
              </button>

              <button
                type="button"
                onClick={() => onNavigateSection("profile")}
                className="inline-flex items-center justify-center gap-1.5 rounded-md border border-[var(--bento-border)] bg-[var(--bento-bg)] hover:border-[var(--accent-border)] px-3.5 py-2.5 text-xs font-semibold text-[var(--bento-text)] transition-colors cursor-pointer whitespace-nowrap min-h-[44px]"
              >
                <Fingerprint className="w-4 h-4 text-[var(--accent-pill-text)] shrink-0" />
                <span>Artist DNA</span>
              </button>
            </div>
          </div>

          {/* Right Priority Command Rail */}
          <div className="lg:col-span-5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2 border-b border-[var(--bento-border)] pb-2.5">
              <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--accent-pill-text)]">
                Right Now · Priority Focus
              </span>
              {growthIntelligence ? (
                <span className="text-[11px] font-bold text-[var(--bento-text)] tabular-nums">
                  {growthIntelligence.careerMap.summary.activeGoals} active goal
                  {growthIntelligence.careerMap.summary.activeGoals === 1 ? "" : "s"}
                </span>
              ) : (
                careerJourney && (
                  <span className="text-[11px] font-bold text-[var(--bento-text)] tabular-nums">
                    {careerJourney.completedDimensions}/{careerJourney.totalDimensions} Pillars
                  </span>
                )
              )}
            </div>

            {growthIntelligence?.nextActions[0] ? (
              <>
                <div className="space-y-1">
                  <p className="text-[10px] font-mono uppercase tracking-wider text-[var(--bento-subtle)]">
                    Priority: {growthIntelligence.nextActions[0].priority} · {growthIntelligence.nextActions[0].category}
                  </p>
                  <p className="text-sm font-bold text-[var(--bento-text)]">
                    {growthIntelligence.nextActions[0].title}
                  </p>
                  <p className="text-xs text-[var(--bento-muted)] leading-relaxed">
                    {growthIntelligence.nextActions[0].reason}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => setHomeTab("journey")}
                    className="text-xs font-bold text-[var(--accent-pill-text)] hover:underline cursor-pointer inline-flex items-center gap-1 min-h-[36px]"
                  >
                    <span>Open Career Map</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenNextAction(growthIntelligence.nextActions[0])}
                    className="rounded-md bg-theme-accent px-3 py-1.5 text-[11px] font-bold cursor-pointer min-h-[36px]"
                  >
                    {growthIntelligence.nextActions[0].actionLabel}
                  </button>
                </div>
              </>
            ) : growthIntelligence &&
              (growthIntelligence.managedActions?.snoozed.length ||
                growthIntelligence.managedActions?.dismissed.length) ? (
              <div className="space-y-2 py-1">
                <p className="text-sm font-bold text-[var(--bento-text)]">
                  Active action queue is clear
                </p>
                <p className="text-xs text-[var(--bento-muted)] leading-relaxed">
                  {growthIntelligence.managedActions.snoozed.length} snoozed and{" "}
                  {growthIntelligence.managedActions.dismissed.length} dismissed action
                  {growthIntelligence.managedActions.dismissed.length === 1 ? "" : "s"} in your queue controls below. Reopen any action or update a milestone anytime.
                </p>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => setHomeTab("journey")}
                    className="text-xs font-bold text-[var(--accent-pill-text)] hover:underline cursor-pointer inline-flex items-center gap-1 min-h-[36px]"
                  >
                    <span>Open Career Map</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setActionBucketTab("snoozed")}
                    className="rounded-md border border-[var(--bento-border)] bg-[var(--bento-card)] px-3 py-1.5 text-[11px] font-bold text-[var(--bento-text)] cursor-pointer min-h-[36px]"
                  >
                    Review Snoozed / Managed
                  </button>
                </div>
              </div>
            ) : careerJourney ? (
              <>
                <div className="space-y-1">
                  <p className="text-sm font-bold text-[var(--bento-text)]">
                    {careerJourney.currentFocus.title}
                  </p>
                  <p className="text-xs text-[var(--bento-muted)] leading-relaxed">
                    {careerJourney.currentFocus.reason}
                  </p>
                </div>

                <div className="h-1.5 w-full rounded-sm bg-[var(--bento-card)] border border-[var(--bento-border)] overflow-hidden">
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
                    <span>Open Career Map</span>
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
                    className="rounded-md bg-theme-accent px-3 py-1.5 text-[11px] font-bold cursor-pointer min-h-[36px]"
                  >
                    {careerJourney.currentFocus.actionLabel}
                  </button>
                </div>
              </>
            ) : (
              <div className="space-y-2 py-2">
                <p className="text-xs text-[var(--bento-muted)]">
                  Keep your workspace active — check your Career Map and matched artist opportunities below.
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
              className={`px-3.5 py-2 rounded-md text-xs font-bold transition-colors cursor-pointer min-h-[42px] ${
                homeTab === "overview"
                  ? "bg-theme-accent text-white"
                  : "border border-[var(--bento-border)] bg-[var(--bento-bg)] text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
              }`}
            >
              Command Center
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={homeTab === "journey"}
              onClick={() => setHomeTab("journey")}
              className={`px-3.5 py-2 rounded-md text-xs font-bold transition-colors cursor-pointer min-h-[42px] tabular-nums ${
                homeTab === "journey"
                  ? "bg-theme-accent text-white"
                  : "border border-[var(--bento-border)] bg-[var(--bento-bg)] text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
              }`}
            >
              Career Map{" "}
              {growthIntelligence
                ? `(${growthIntelligence.careerMap.summary.completedMilestones}/${growthIntelligence.careerMap.summary.totalMilestones})`
                : careerJourney
                ? `(${careerJourney.completedDimensions}/${careerJourney.totalDimensions})`
                : ""}
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={homeTab === "feed"}
              onClick={() => setHomeTab("feed")}
              className={`px-3.5 py-2 rounded-md text-xs font-bold transition-colors cursor-pointer min-h-[42px] tabular-nums ${
                homeTab === "feed"
                  ? "bg-theme-accent text-white"
                  : "border border-[var(--bento-border)] bg-[var(--bento-bg)] text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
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
          workspaceId={activeWorkspace?.id}
          intelligence={growthIntelligence}
          releases={releases}
          onRefreshIntelligence={refreshIntelligence}
          onNotify={onNotify}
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
          <section className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 space-y-4">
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

            {/* Direct Tool Launch Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {quickLaunchItems.map((item) => {
                const IconComp = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onNavigateSection(item.id)}
                    className="rounded-md border border-[var(--bento-border)] bg-[var(--bento-bg)] hover:border-[var(--accent-border)] p-3 text-left flex items-center gap-2.5 transition-colors cursor-pointer min-h-[48px]"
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
            <div className="rounded-lg border border-amber-500/45 bg-[var(--bento-card)] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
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
                className="inline-flex items-center justify-center gap-1.5 rounded-md bg-theme-accent px-4 py-2.5 text-xs font-bold shrink-0 cursor-pointer min-h-[44px]"
              >
                <span>Open Review Room</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Artist Next Actions & Career Map Summary */}
          {growthIntelligence && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <section className="lg:col-span-7 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--bento-border)] pb-3">
                  <div className="flex items-center gap-2">
                    <Target className="w-4 h-4 text-[var(--accent-pill-text)]" />
                    <h2 className="text-sm font-bold text-[var(--bento-text)]">
                      Artist Next Actions
                    </h2>
                  </div>

                  {/* Segmented Lifecycle Filter */}
                  <div
                    className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-1 text-[11px]"
                    role="tablist"
                    aria-label="Next action queue filter"
                  >
                    {(
                      [
                        { id: "active", label: "Active", count: growthIntelligence.nextActions.length },
                        {
                          id: "snoozed",
                          label: "Snoozed",
                          count: growthIntelligence.managedActions?.snoozed.length ?? 0,
                        },
                        {
                          id: "dismissed",
                          label: "Dismissed",
                          count: growthIntelligence.managedActions?.dismissed.length ?? 0,
                        },
                        {
                          id: "completed",
                          label: "Done",
                          count: growthIntelligence.managedActions?.completed.length ?? 0,
                        },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={actionBucketTab === tab.id}
                        onClick={() => setActionBucketTab(tab.id)}
                        className={`min-h-[32px] px-2.5 py-1 rounded-lg font-bold tabular-nums whitespace-nowrap transition-colors cursor-pointer ${
                          actionBucketTab === tab.id
                            ? "bg-theme-accent text-white"
                            : "text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                        }`}
                      >
                        {tab.label} ({tab.count})
                      </button>
                    ))}
                  </div>
                </div>

                {(() => {
                  const managed = growthIntelligence.managedActions || {
                    snoozed: [],
                    dismissed: [],
                    completed: [],
                  };
                  const visibleActions =
                    actionBucketTab === "active"
                      ? growthIntelligence.nextActions.slice(0, 5)
                      : managed[actionBucketTab];

                  if (visibleActions.length === 0) {
                    return (
                      <div className="rounded-xl border border-dashed border-[var(--bento-border)] p-5 text-center space-y-1.5">
                        <CheckCircle2 className="w-5 h-5 text-emerald-500 mx-auto" />
                        <p className="text-xs font-bold text-[var(--bento-text)]">
                          {actionBucketTab === "active"
                            ? "No active blockers in your queue"
                            : actionBucketTab === "snoozed"
                            ? "No snoozed actions"
                            : actionBucketTab === "dismissed"
                            ? "No dismissed actions"
                            : "No completed milestone actions logged yet"}
                        </p>
                        <p className="text-xs text-[var(--bento-muted)]">
                          {actionBucketTab === "active"
                            ? "Your visible release prep, Artist DNA, and milestone items are clear or postponed."
                            : "Actions you snooze, dismiss, or complete appear here so you stay in full control."}
                        </p>
                      </div>
                    );
                  }

                  const minCustomDate = new Date(Date.now() + 86400000).toISOString().slice(0, 10);

                  return (
                    <div className="divide-y divide-[var(--bento-border)]">
                      {visibleActions.map((action) => {
                        const isBusy = actionUpdatingId === action.id;
                        const isSnoozeOpen = snoozeMenuActionId === action.id;

                        return (
                          <div key={action.id} className="py-3 first:pt-1 last:pb-1 space-y-2.5">
                            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5">
                              <div className="min-w-0 space-y-0.5">
                                <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono uppercase tracking-wider">
                                  <span
                                    className={`inline-flex items-center gap-1 font-bold ${
                                      action.priority === "urgent"
                                        ? "text-amber-500"
                                        : action.priority === "high"
                                        ? "text-[var(--accent-pill-text)]"
                                        : "text-[var(--bento-muted)]"
                                    }`}
                                  >
                                    {action.priority === "urgent" ? (
                                      <AlertTriangle className="w-3 h-3" />
                                    ) : (
                                      <Clock className="w-3 h-3" />
                                    )}
                                    <span>{action.priority}</span>
                                  </span>
                                  <span className="text-[var(--bento-subtle)]">·</span>
                                  <span className="text-[var(--bento-subtle)]">{action.category}</span>
                                  {action.snoozedUntil && actionBucketTab === "snoozed" && (
                                    <>
                                      <span className="text-[var(--bento-subtle)]">·</span>
                                      <span className="text-amber-500 font-bold tabular-nums">
                                        Snoozed until {action.snoozedUntil}
                                      </span>
                                    </>
                                  )}
                                </div>
                                <p className="text-xs sm:text-sm font-bold text-[var(--bento-text)]">
                                  {action.title}
                                </p>
                                <p className="text-[11px] text-[var(--bento-muted)] leading-snug">
                                  {action.reason}
                                </p>
                              </div>

                              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                {actionBucketTab === "active" ? (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => handleOpenNextAction(action)}
                                      className="min-h-[38px] inline-flex items-center justify-center gap-1 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] hover:border-[var(--accent-border)] px-3 text-xs font-bold text-[var(--bento-text)] cursor-pointer whitespace-nowrap"
                                    >
                                      <span>{action.actionLabel}</span>
                                      <ArrowRight className="w-3.5 h-3.5 text-[var(--accent-pill-text)]" />
                                    </button>
                                    {action.canComplete && (
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() =>
                                          void handleManageNextAction(action, { action: "complete" })
                                        }
                                        aria-label={`Complete action: ${action.title}`}
                                        title="Mark milestone complete"
                                        className="min-h-[38px] inline-flex items-center gap-1 rounded-xl border border-emerald-500/40 bg-[var(--bento-elevated)] hover:border-emerald-500 px-2.5 text-[11px] font-bold text-emerald-500 cursor-pointer disabled:opacity-50"
                                      >
                                        <CheckCircle2 className="w-3.5 h-3.5" />
                                        <span>Complete</span>
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      aria-expanded={isSnoozeOpen}
                                      aria-label={`Snooze action: ${action.title}`}
                                      onClick={() =>
                                        setSnoozeMenuActionId((prev) =>
                                          prev === action.id ? null : action.id
                                        )
                                      }
                                      title="Snooze for later"
                                      className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] hover:border-[var(--accent-border)] px-2.5 text-[11px] font-semibold text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer disabled:opacity-50"
                                    >
                                      <Clock className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      aria-label={`Dismiss action: ${action.title}`}
                                      onClick={() =>
                                        void handleManageNextAction(action, { action: "dismiss" })
                                      }
                                      title="Dismiss action"
                                      className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] hover:border-rose-500/50 text-[var(--bento-subtle)] hover:text-rose-500 cursor-pointer disabled:opacity-50"
                                    >
                                      <X className="w-3.5 h-3.5" />
                                    </button>
                                  </>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() =>
                                      void handleManageNextAction(action, { action: "reopen" })
                                    }
                                    className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] hover:border-[var(--accent-border)] px-3 text-xs font-bold text-[var(--bento-text)] cursor-pointer disabled:opacity-50"
                                  >
                                    <RotateCcw className="w-3.5 h-3.5 text-[var(--accent-pill-text)]" />
                                    <span>Reopen</span>
                                  </button>
                                )}
                              </div>
                            </div>

                            {actionBucketTab === "active" && isSnoozeOpen && (
                              <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-2.5 flex flex-wrap items-center gap-2 text-[11px]">
                                <span className="font-semibold text-[var(--bento-muted)]">
                                  Snooze until:
                                </span>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() =>
                                    void handleManageNextAction(action, {
                                      action: "snooze",
                                      snoozePreset: "tomorrow",
                                    })
                                  }
                                  className="min-h-[34px] rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] hover:border-[var(--accent-border)] px-2.5 font-bold text-[var(--bento-text)] cursor-pointer"
                                >
                                  Tomorrow
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() =>
                                    void handleManageNextAction(action, {
                                      action: "snooze",
                                      snoozePreset: "one_week",
                                    })
                                  }
                                  className="min-h-[34px] rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] hover:border-[var(--accent-border)] px-2.5 font-bold text-[var(--bento-text)] cursor-pointer"
                                >
                                  One Week
                                </button>
                                <div className="flex items-center gap-1.5">
                                  <input
                                    type="date"
                                    min={minCustomDate}
                                    value={customSnoozeDate}
                                    aria-label="Choose custom snooze date"
                                    onChange={(e) => setCustomSnoozeDate(e.target.value)}
                                    className="min-h-[34px] rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-2 text-[11px] text-[var(--bento-text)]"
                                  />
                                  <button
                                    type="button"
                                    disabled={isBusy || !customSnoozeDate}
                                    onClick={() =>
                                      void handleManageNextAction(action, {
                                        action: "snooze",
                                        snoozePreset: "custom",
                                        snoozedUntil: customSnoozeDate,
                                      })
                                    }
                                    className="min-h-[34px] rounded-lg bg-theme-accent px-2.5 font-bold text-white cursor-pointer disabled:opacity-50"
                                  >
                                    Set
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
              </section>

              <section className="lg:col-span-5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 space-y-3 flex flex-col justify-between">
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2 border-b border-[var(--bento-border)] pb-3">
                    <div className="flex items-center gap-2">
                      <Compass className="w-4 h-4 text-[var(--accent-pill-text)]" />
                      <h2 className="text-sm font-bold text-[var(--bento-text)]">
                        Career Objectives
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => setHomeTab("journey")}
                      className="text-xs font-bold text-[var(--accent-pill-text)] hover:underline inline-flex items-center gap-1 cursor-pointer min-h-[32px]"
                    >
                      <span>Manage Career Map</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {growthIntelligence.careerMap.goals.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-[var(--bento-border)] p-5 text-center space-y-2">
                      <p className="text-xs font-semibold text-[var(--bento-text)]">
                        No career objectives set yet
                      </p>
                      <p className="text-xs text-[var(--bento-muted)]">
                        Create your first goal in Career Map to connect releases and milestones.
                      </p>
                      <button
                        type="button"
                        onClick={() => setHomeTab("journey")}
                        className="inline-flex items-center gap-1 rounded-xl bg-theme-accent px-3.5 py-2 text-xs font-bold cursor-pointer min-h-[40px]"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Career Goal</span>
                      </button>
                    </div>
                  ) : (
                    <div className="divide-y divide-[var(--bento-border)]">
                      {growthIntelligence.careerMap.goals.slice(0, 3).map((g) => (
                        <div key={g.goal.id} className="py-2.5 first:pt-1 last:pb-1 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-bold text-[var(--bento-text)] truncate">
                              {g.goal.title}
                            </p>
                            <span
                              className={`text-[10px] font-mono font-bold uppercase shrink-0 ${
                                g.goal.status === "achieved"
                                  ? "text-emerald-500"
                                  : g.isOverdue || g.goal.status === "behind"
                                  ? "text-amber-500"
                                  : "text-[var(--bento-subtle)]"
                              }`}
                            >
                              {g.goal.status.replace("_", " ")}
                            </span>
                          </div>
                          <p className="text-[11px] text-[var(--bento-muted)] tabular-nums">
                            {g.completedMilestones}/{g.totalMilestones} milestones
                            {g.attribution.linkedReleasesCount > 0
                              ? ` · ${g.attribution.linkedReleasesCount} release${g.attribution.linkedReleasesCount === 1 ? "" : "s"}`
                              : ""}
                            {g.attribution.measuredSmartLinkClicks > 0
                              ? ` · ${g.attribution.measuredSmartLinkClicks} link clicks`
                              : ""}
                            {g.goal.deadline ? ` · Due ${g.goal.deadline}` : ""}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-[var(--bento-border)] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--bento-muted)] tabular-nums">
                  <span>
                    System milestones:{" "}
                    <strong className="text-[var(--bento-text)]">
                      {growthIntelligence.progress.systemDerived.careerMilestonesCompleted}/
                      {growthIntelligence.progress.systemDerived.careerMilestonesTotal}
                    </strong>
                  </span>
                  <span>
                    Artist outcomes logged:{" "}
                    <strong className="text-[var(--bento-text)]">
                      {growthIntelligence.progress.artistEntered.releasesWithOutcomesLogged}/
                      {growthIntelligence.progress.artistEntered.releasesTotal}
                    </strong>
                  </span>
                </div>
              </section>
            </div>
          )}

          {/* Active Release & Studio Work Row */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Active Release Card */}
            <section className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 space-y-4">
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
                    <div className="w-20 h-20 rounded-md border border-[var(--bento-border)] bg-[var(--bento-bg)] overflow-hidden shrink-0">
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

                  <div className="grid grid-cols-3 divide-x divide-[var(--bento-border)] rounded-md border border-[var(--bento-border)] bg-[var(--bento-bg)] py-2.5 text-center tabular-nums">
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
                      className="inline-flex items-center gap-1.5 rounded-md bg-theme-accent px-3.5 py-2 text-xs font-bold cursor-pointer min-h-[40px]"
                    >
                      <span>Open Release Plan</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigateSection("artwork")}
                      className="inline-flex items-center gap-1.5 rounded-md border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3.5 py-2 text-xs font-bold text-[var(--bento-text)] hover:border-[var(--accent-border)] cursor-pointer min-h-[40px]"
                    >
                      <Palette className="w-3.5 h-3.5 text-[var(--accent-pill-text)]" />
                      <span>Artwork Studio</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="rounded-md border border-dashed border-[var(--bento-border)] p-6 text-center space-y-2.5">
                  <Calendar className="w-6 h-6 text-[var(--bento-subtle)] mx-auto" />
                  <p className="text-xs font-semibold text-[var(--bento-text)]">No active release registered yet</p>
                  <p className="text-xs text-[var(--bento-muted)]">
                    Register a single, EP, or album to unlock milestone cover briefs, smart pages, and rollout tools.
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigateSection("releases")}
                    className="inline-flex items-center gap-1.5 rounded-md bg-theme-accent px-4 py-2 text-xs font-bold cursor-pointer min-h-[44px]"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Register First Release</span>
                  </button>
                </div>
              )}
            </section>

            {/* Studio Requests & Active Projects Summary */}
            <section className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 space-y-4">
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
                <div className="rounded-md border border-dashed border-[var(--bento-border)] p-6 text-center space-y-2">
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
          <section className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 space-y-4">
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
              <div className="grid grid-cols-2 md:grid-cols-3 gap-2.5 sm:gap-3">
                {topFeedPreview.map((item) => (
                  <article
                    key={item.id}
                    className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3 sm:p-4 flex flex-col justify-between gap-2.5 sm:gap-3"
                  >
                    <div className="space-y-1 sm:space-y-1.5">
                      <div className="flex items-start justify-between gap-1.5">
                        <span className="font-mono text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-[var(--accent-pill-text)] truncate">
                          {item.categoryLabel}
                        </span>
                        <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => void handleToggleSaveFeedItem(item.id, !item.isSaved)}
                            aria-label={item.isSaved ? "Unsave" : "Save"}
                            className={`p-1 rounded-md cursor-pointer ${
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
                            className="p-1 rounded-md text-[var(--bento-subtle)] hover:text-rose-500 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <h3 className="text-xs sm:text-sm font-bold text-[var(--bento-text)] line-clamp-2 leading-snug">
                        {item.title}
                      </h3>
                      <p className="text-[10px] sm:text-[11px] text-[var(--bento-muted)] line-clamp-2 leading-relaxed">
                        {item.whyRecommended}
                      </p>
                    </div>

                    {item.externalUrl && !item.targetSection ? (
                      <a
                        href={item.externalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] sm:text-xs font-bold text-[var(--accent-pill-text)] hover:underline w-fit min-h-[32px] sm:min-h-[36px]"
                      >
                        <span className="truncate">{item.ctaLabel}</span>
                        <ArrowUpRight className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                      </a>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleOpenFeedItem(item)}
                        className="inline-flex items-center gap-1 text-[11px] sm:text-xs font-bold text-[var(--accent-pill-text)] hover:underline w-fit cursor-pointer min-h-[32px] sm:min-h-[36px]"
                      >
                        <span className="truncate">{item.ctaLabel}</span>
                        <ArrowRight className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                      </button>
                    )}
                  </article>
                ))}
              </div>
            )}
          </section>

          {/* Recent Studio Deliveries */}
          <section className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 space-y-4">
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
              <div className="rounded-md border border-dashed border-[var(--bento-border)] p-5 text-center text-xs text-[var(--bento-muted)]">
                Completed artwork and visual assets will appear here once delivered into your Library.
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {recentDeliveries.map((asset) => (
                  <div
                    key={asset.id}
                    className="group rounded-md border border-[var(--bento-border)] bg-[var(--bento-bg)] p-2.5 space-y-2 hover:border-[var(--accent-border)] transition-colors"
                  >
                    <div className="w-full aspect-square rounded-sm border border-[var(--bento-border)] bg-[var(--bento-card)] overflow-hidden relative">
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
