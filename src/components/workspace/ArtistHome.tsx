import React, { useState, useEffect } from "react";
import { useWorkspace } from "../../context/WorkspaceContext";
import { useAuth } from "../../context/AuthContext";
import { useMembership } from "../../hooks/useMembership";
import { api } from "../../services/api";
import {
  Sparkles,
  Disc3,
  Calendar,
  Layers,
  ArrowRight,
  CheckCircle2,
  Plus,
  Music,
  FolderKanban,
  FileText,
  Palette,
  Lock,
  Unlock,
  Package,
  ShieldCheck,
  LibraryBig,
  Fingerprint,
  CalendarClock,
  Crown,
  TrendingUp,
  Users,
  ListMusic,
  X,
} from "lucide-react";

import { ArtistGrowthOverview, ArtistReleasePlan, ContentItem } from "../../types";
import { WorkspaceCulturePulse } from "../culture/WorkspaceCulturePulse";
import { WorkspaceVectorScene } from "./WorkspaceVectorScene";
import { LifecycleIntelligenceStrip } from "./LifecycleIntelligenceStrip";

export function ArtistHome({
  onNotify,
  onNavigateSection,
}: {
  onNotify: (m: string, t?: "success" | "info" | "error") => void;
  onNavigateSection: (section: string) => void;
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
  const { plan: membershipPlan, tier: membershipTier, details: membershipDetails, entitlements } = useMembership({
    loadDetails: true,
  });

  const [artistDNA, setArtistDNA] = useState<any>(null);
  const [activePlan, setActivePlan] = useState<ArtistReleasePlan | null>(null);
  const [contentItems, setContentItems] = useState<ContentItem[]>([]);
  const [contentGapSummary, setContentGapSummary] = useState<{
    totalContent: number;
    scheduledCount: number;
    gapCount: number;
  } | null>(null);
  const [growthOverview, setGrowthOverview] = useState<ArtistGrowthOverview | null>(null);

  const activeReleases = releases.filter((r) => r.status !== "cancelled" && r.status !== "archived");
  const currentRelease = activeReleases[0] || null;
  const upcomingRelease = activeReleases[1] || currentRelease;

  useEffect(() => {
    let mounted = true;
    const fetchDNAAndPlan = async () => {
      if (!activeWorkspace?.id) return;
      try {
        const dna = await loadArtistDNA();
        if (mounted && dna) {
          setArtistDNA(dna);
        }
      } catch {
        // ignore fallback
      }

      if (currentRelease?.id) {
        try {
          const res = await api.releases.getPlan(activeWorkspace.id, currentRelease.id);
          if (mounted) {
            setActivePlan(res.plan);
          }
        } catch {
          if (mounted) setActivePlan(null);
        }
      } else if (mounted) {
        setActivePlan(null);
      }
      try {
        const [itemsRes, gapsRes, growthRes] = await Promise.all([
          api.contentItems.list(activeWorkspace.id).catch(() => ({ contentItems: [] })),
          api.contentItems.getGaps(activeWorkspace.id).catch(() => null),
          api.growth.getOverview(activeWorkspace.id).catch(() => null),
        ]);
        if (mounted) {
          setContentItems(itemsRes.contentItems || []);
          setContentGapSummary(gapsRes?.summary || null);
          setGrowthOverview(growthRes?.overview || null);
        }
      } catch {
        // non-blocking
      }
    };
    fetchDNAAndPlan();
    return () => {
      mounted = false;
    };
  }, [activeWorkspace?.id, currentRelease?.id, currentRelease?.updatedAt]);

  const handleRecStatus = async (recId: string, status: "completed" | "dismissed") => {
    if (!activeWorkspace?.id) return;
    try {
      await api.growth.setRecommendationStatus(activeWorkspace.id, recId, status);
      setGrowthOverview((prev) =>
        prev
          ? {
              ...prev,
              recommendations: prev.recommendations.map((r) =>
                r.id === recId ? { ...r, status } : r
              ),
            }
          : prev
      );
    } catch (err: any) {
      onNotify(err?.message || "Failed to update growth action", "error");
    }
  };

  // Derive Artist Identity from canonical Artist DNA
  const artistName = artistDNA?.artistName || activeWorkspace?.name || "Artist";
  const stageName = artistDNA?.stageName || "";
  const genre = artistDNA?.genre || "Genre Pending";
  const subgenre = artistDNA?.subgenre || artistDNA?.soundDescription || "";
  const location = artistDNA?.location || "";
  const bio = artistDNA?.bio || artistDNA?.story || "";
  const visualDirectionSummary =
    artistDNA?.creativeDirection?.visualMood ||
    artistDNA?.visualPersonality ||
    artistDNA?.visualDirection ||
    artistDNA?.preferences?.visualPersonality ||
    "";
  const activeCoverUrl = activePlan?.coverMilestone?.coverUrl || currentRelease?.coverUrl || "";
  const activeTrackCount = Array.isArray(currentRelease?.tracks)
    ? currentRelease.tracks.length
    : currentRelease?.masterAudioAssetId || currentRelease?.audioAssetId
    ? 1
    : 0;

  // Calculate Profile Completion from artist-centered DNA fields (no color penalty)
  const profileFields = [
    { name: "Artist Name", filled: Boolean(artistDNA?.artistName || artistDNA?.stageName) },
    { name: "Bio / Story", filled: Boolean(bio) },
    { name: "Genre", filled: Boolean(artistDNA?.genre) },
    { name: "Streaming or Social Links", filled: Boolean(artistDNA?.streamingLinks?.spotify || artistDNA?.streamingLinks?.appleMusic || artistDNA?.socialLinks?.instagram || artistDNA?.socialLinks?.tiktok) },
    { name: "Visual Mood & Direction", filled: Boolean(visualDirectionSummary || artistDNA?.creativeDirection?.preferredImagery || artistDNA?.creativeDirection?.directionNotes) },
    { name: "Release Preferences", filled: Boolean(artistDNA?.preferredReleaseStyle) },
  ];
  const filledCount = profileFields.filter((f) => f.filled).length;
  const completionPct = Math.round((filledCount / profileFields.length) * 100);

  // Active Projects
  const activeProjects = projects.filter((p) => p.status !== "completed").slice(0, 3);

  // Outstanding Requests
  const outstandingRequests = creativeRequests.filter(
    (r) => r.status !== "completed" && r.status !== "cancelled"
  );

  // Real counts from server Release Plan (0 when none exists)
  const deliveredCount = activePlan
    ? activePlan.stats.delivered + activePlan.stats.approved
    : 0;
  const inProductionCount = activePlan
    ? activePlan.stats.inProduction + activePlan.stats.awaitingReview + activePlan.stats.revisionRequested
    : 0;
  const requestedOrSuggestedCount = activePlan
    ? activePlan.stats.requested + activePlan.stats.suggested
    : 0;

  const requestsUsedThisCycle = membershipDetails?.usage?.requestsUsedThisCycle ?? 0;
  const requestsLimitThisCycle =
    entitlements?.limits?.productionRequests ?? (membershipTier === "pro" ? 12 : 2);
  const pendingReviewRequests = creativeRequests.filter((r: any) =>
    ["CLIENT_REVIEW", "IN_REVIEW", "AWAITING_REVIEW"].includes(
      String(r.lifecycleStatus || r.status || "").toUpperCase()
    )
  );
  const pendingReviewCount =
    pendingReviewRequests.length + (activePlan?.stats.awaitingReview ?? 0);

  const keyDeliverables = (activePlan?.deliverables || []).slice(0, 4);
  const recentDeliveries = assets.slice(0, 4);
  const nextUnlockedDeliverable = (activePlan?.deliverables || []).find(
    (d) => d.unlocked && d.status === "suggested_opportunity"
  );

  const recommendedNextStep =
    !currentRelease
      ? "Register your next release to initialize a cover-first rollout plan"
      : activePlan?.coverMilestone?.status === "awaiting_review"
      ? `Review & approve cover artwork proof for "${activePlan.releaseTitle}"`
      : activePlan?.coverMilestone?.status === "not_requested"
      ? `Commission Milestone 1 Cover Artwork for "${activePlan.releaseTitle}"`
      : nextUnlockedDeliverable
      ? `Commission ${nextUnlockedDeliverable.title} (${nextUnlockedDeliverable.offsetLabel})`
      : completionPct < 100
      ? `Complete ${profileFields.find((f) => !f.filled)?.name || "Artist DNA"} for tighter studio calibration`
      : `Track active rollout deliverables for "${activePlan?.releaseTitle || currentRelease.title}"`;

  const osDockApps = [
    {
      id: "releases",
      label: "Releases",
      meta: `${activeReleases.length} active`,
      icon: <Disc3 className="w-4 h-4 text-[var(--accent-pill-text)]" />,
    },
    {
      id: "asset-kits",
      label: "Career Kits",
      meta: "EPK & Booking",
      icon: <Package className="w-4 h-4 text-[var(--accent-pill-text)]" />,
    },
    {
      id: "content",
      label: "Content Engine",
      meta: `${contentItems.length} promo pieces`,
      icon: <CalendarClock className="w-4 h-4 text-[var(--accent-pill-text)]" />,
    },
    {
      id: "growth",
      label: "Growth Hub",
      meta: growthOverview
        ? `${growthOverview.audienceSummary.followerCount + growthOverview.audienceSummary.totalFansCount} reach`
        : "Attribution & Intel",
      icon: <TrendingUp className="w-4 h-4 text-[var(--accent-pill-text)]" />,
    },
    {
      id: "fans",
      label: "Fan CRM",
      meta: growthOverview ? `${growthOverview.audienceSummary.totalFansCount} contacts` : "Direct Audience",
      icon: <Users className="w-4 h-4 text-[var(--accent-pill-text)]" />,
    },
    {
      id: "playlists",
      label: "Playlists",
      meta: "Curators & Pitches",
      icon: <ListMusic className="w-4 h-4 text-[var(--accent-pill-text)]" />,
    },
    {
      id: "review",
      label: "Review Room",
      meta: pendingReviewCount > 0 ? `${pendingReviewCount} awaiting sign-off` : `${inProductionCount} staging`,
      icon: <ShieldCheck className="w-4 h-4 text-[var(--accent-pill-text)]" />,
    },
    {
      id: "documents",
      label: "Documents",
      meta: "EPK & Rights",
      icon: <FileText className="w-4 h-4 text-[var(--accent-pill-text)]" />,
    },
    {
      id: "library",
      label: "Asset Vault",
      meta: `${assets.length} masters`,
      icon: <LibraryBig className="w-4 h-4 text-[var(--accent-pill-text)]" />,
    },
    {
      id: "profile",
      label: "Artist DNA",
      meta: `${completionPct}% calibrated`,
      icon: <Fingerprint className="w-4 h-4 text-[var(--accent-pill-text)]" />,
    },
  ];

  return (
    <div className="workspace-page space-y-5 max-w-6xl mx-auto">
      {/* Transparent Vector-Led Artist Release OS Desktop Stage */}
      <section className="workspace-os-stage relative overflow-hidden p-5 sm:p-7">
        <div className="pointer-events-none absolute inset-0 bg-bento-grid opacity-25" />
        {activeCoverUrl && (
          <div className="pointer-events-none absolute inset-y-0 right-0 w-1/2 overflow-hidden opacity-15">
            <img
              src={activeCoverUrl}
              alt=""
              className="w-full h-full object-cover blur-3xl scale-110"
              referrerPolicy="no-referrer"
            />
          </div>
        )}

        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          {/* Left Identity & Command Console */}
          <div className="lg:col-span-7 space-y-4">
            <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] font-bold tracking-[0.2em] text-[var(--accent-pill-text)] uppercase">
              <span className="h-[2px] w-4 shrink-0 bg-[var(--accent-color)]" />
              <span>Artist Release OS</span>
              <span className="text-[var(--bento-subtle)]">·</span>
              <span className="text-[var(--bento-muted)] font-medium">
                {genre}
                {subgenre ? ` · ${subgenre}` : ""}
              </span>
            </div>

            <div className="space-y-1.5">
              <h1 className="text-2xl sm:text-3xl font-bold text-[var(--bento-text)] tracking-tight">
                {stageName ? `${stageName} (${artistName})` : artistName}
              </h1>
              <p className="text-xs sm:text-sm text-[var(--bento-muted)] max-w-xl leading-relaxed">
                {activePlan
                  ? `Active release "${activePlan.releaseTitle}" · ${activePlan.coverMilestone.label}`
                  : "Register your next release, calibrate Artist DNA preferences, and commission your Milestone 1 Cover Artwork."}
              </p>
            </div>

            {/* Inline Visual Mood & Location Strip */}
            {(visualDirectionSummary || location) && (
              <div className="flex flex-wrap items-center gap-3 text-[11px] text-[var(--bento-muted)]">
                {visualDirectionSummary && (
                  <span className="truncate max-w-xs">{visualDirectionSummary}</span>
                )}
                {location && (
                  <span className="text-[var(--bento-subtle)]">{location}</span>
                )}
              </div>
            )}

            {/* Readiness Progress Bar — Flat & Clean */}
            <div className="space-y-1.5 pt-1">
              <div className="flex items-center justify-between text-xs tabular-nums">
                <span className="font-semibold text-[var(--bento-muted)]">
                  Artist DNA Calibration · {completionPct}%
                </span>
                <button
                  type="button"
                  onClick={() => onNavigateSection("profile")}
                  className="text-[11px] font-bold text-[var(--accent-pill-text)] hover:opacity-80 inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>Calibrate DNA</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              </div>
              <div className="h-1.5 w-full rounded-full bg-[var(--bento-border)] overflow-hidden">
                <div
                  className={`h-full transition-all duration-500 ${
                    completionPct >= 80
                      ? "bg-emerald-500"
                      : completionPct >= 50
                      ? "bg-amber-500"
                      : "bg-[var(--accent-color)]"
                  }`}
                  style={{ width: `${completionPct}%` }}
                />
              </div>
              <p className="text-[11px] text-[var(--bento-subtle)]">
                Next action:{" "}
                <span className="text-[var(--bento-text)] font-medium">{recommendedNextStep}</span>
              </p>
            </div>

            {/* Primary OS Action Triggers */}
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => onNavigateSection("releases")}
                className="bg-theme-accent flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold shadow-sm transition-all cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span>{currentRelease ? "Open Releases" : "New Release"}</span>
              </button>

              <button
                type="button"
                onClick={() => onNavigateSection("artwork")}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] hover:bg-[var(--bento-card-hover)] hover:border-[var(--accent-border)] px-4 py-2.5 text-xs font-bold text-[var(--bento-text)] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Palette className="w-4 h-4 text-[var(--accent-pill-text)] shrink-0" />
                <span>Artwork Studio</span>
              </button>

              {currentRelease && currentRelease.status !== "cancelled" && (
                activePlan?.coverMilestone?.status === "awaiting_review" ? (
                  <button
                    type="button"
                    onClick={() => onNavigateSection("releases")}
                    className="flex items-center justify-center gap-1.5 rounded-xl border border-purple-500/40 bg-purple-500/10 hover:bg-purple-500/20 px-4 py-2.5 text-xs font-bold text-purple-600 dark:text-purple-200 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Sparkles className="w-4 h-4 text-purple-500 dark:text-purple-400 shrink-0" />
                    <span>Review Cover Proof</span>
                  </button>
                ) : (!activePlan || activePlan.coverMilestone.status === "not_requested") ? (
                  <button
                    type="button"
                    onClick={() => {
                      if (setArtworkLaunchIntent && currentRelease) {
                        setArtworkLaunchIntent({ releaseId: currentRelease.id, purpose: "cover_artwork" });
                      }
                      onNavigateSection("artwork");
                    }}
                    className="flex items-center justify-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] hover:bg-[var(--bento-card-hover)] hover:border-[var(--accent-border)] px-4 py-2.5 text-xs font-bold text-[var(--bento-text)] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Sparkles className="w-4 h-4 text-[var(--accent-pill-text)] shrink-0" />
                    <span>Commission Cover Art</span>
                  </button>
                ) : null
              )}

              <button
                type="button"
                onClick={() => onNavigateSection("requests")}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] hover:bg-[var(--bento-card-hover)] hover:border-[var(--accent-border)] px-3.5 py-2.5 text-xs font-semibold text-[var(--bento-text)] transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>Studio Brief</span>
                <ArrowRight className="w-3.5 h-3.5 text-[var(--accent-pill-text)]" />
              </button>
            </div>
          </div>

          {/* Right Floating Transparent Animated Vector Workstation */}
          <div className="lg:col-span-5 flex items-center justify-center">
            <WorkspaceVectorScene
              variant="artist-os"
              className="max-w-[400px]"
            />
          </div>
        </div>
      </section>

      {/* Transparent OS App Launcher Dock — Instant 1-Click Navigation */}
      <nav aria-label="Artist OS Quick Launch" className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
        {osDockApps.map((app) => (
          <button
            key={app.id}
            type="button"
            onClick={() => onNavigateSection(app.id)}
            className="workspace-os-glass group rounded-2xl p-3 text-left flex flex-col justify-between gap-2 cursor-pointer"
          >
            <div className="flex items-center justify-between">
              {app.icon}
              <ArrowRight className="w-3 h-3 text-[var(--bento-subtle)] opacity-0 group-hover:opacity-100 transition-opacity" />
            </div>
            <div>
              <p className="text-xs font-bold text-[var(--bento-text)] truncate">{app.label}</p>
              <p className="text-[10px] font-mono text-[var(--bento-subtle)] truncate tabular-nums">
                {app.meta}
              </p>
            </div>
          </button>
        ))}
      </nav>

      <LifecycleIntelligenceStrip
        workspaceId={activeWorkspace?.id}
        identity="artist"
        onNavigateSection={onNavigateSection}
        onNotify={onNotify}
      />

      {growthOverview && (
        <section className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--bento-border)] pb-3">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-[var(--accent-pill-text)]" />
              <div>
                <h3 className="text-sm font-bold text-[var(--bento-text)]">
                  Artist Growth Momentum &amp; Next Actions
                </h3>
                <p className="text-[11px] text-[var(--bento-muted)]">
                  Grounded in your releases, content outcomes, direct fans, and curator pitches.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigateSection("growth")}
              className="inline-flex items-center gap-1 text-xs font-bold text-[var(--accent-pill-text)] hover:underline cursor-pointer"
            >
              <span>Open Growth Hub</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-3">
              <p className="text-[10px] font-mono uppercase text-[var(--bento-subtle)]">Direct Fans</p>
              <p className="text-lg font-bold text-[var(--bento-text)] tabular-nums mt-0.5">
                {growthOverview.audienceSummary.totalFansCount}
              </p>
              <p className="text-[10px] text-[var(--bento-muted)] tabular-nums">
                {growthOverview.audienceSummary.followerCount} page followers
              </p>
            </div>
            <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-3">
              <p className="text-[10px] font-mono uppercase text-[var(--bento-subtle)]">Published Posts</p>
              <p className="text-lg font-bold text-[var(--bento-text)] tabular-nums mt-0.5">
                {growthOverview.contentReadiness.publishedCount}
              </p>
              <p className="text-[10px] text-[var(--bento-muted)] tabular-nums">
                {growthOverview.contentReadiness.scheduledCount} scheduled · {growthOverview.contentReadiness.totalArtistEnteredViews.toLocaleString()} entered views
              </p>
            </div>
            <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-3">
              <p className="text-[10px] font-mono uppercase text-[var(--bento-subtle)]">Measured Clicks</p>
              <p className="text-lg font-bold text-[var(--bento-text)] tabular-nums mt-0.5">
                {growthOverview.audienceSummary.measuredSmartLinkClicks30d}
              </p>
              <p className="text-[10px] text-[var(--bento-muted)] tabular-nums">
                {growthOverview.audienceSummary.measuredPageViews30d} public page views
              </p>
            </div>
            <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-3">
              <p className="text-[10px] font-mono uppercase text-[var(--bento-subtle)]">Curator &amp; Opps</p>
              <p className="text-lg font-bold text-[var(--bento-text)] tabular-nums mt-0.5">
                {growthOverview.discoverySummary.acceptedSubmissionsCount} / {growthOverview.discoverySummary.submissionsCount}
              </p>
              <p className="text-[10px] text-[var(--bento-muted)] tabular-nums">
                {growthOverview.opportunityReadiness.publishedOpportunitiesCount} verified calls open
              </p>
            </div>
          </div>

          {growthOverview.recommendations.filter((r) => r.status === "active").length > 0 && (
            <div className="space-y-2">
              {growthOverview.recommendations
                .filter((r) => r.status === "active")
                .slice(0, 3)
                .map((rec) => (
                  <div
                    key={rec.id}
                    className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-xs font-bold text-[var(--bento-text)]">{rec.title}</p>
                      <p className="text-[11px] text-[var(--bento-muted)]">{rec.why}</p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onNavigateSection(rec.targetSection)}
                        className="rounded-lg bg-theme-accent px-2.5 py-1.5 text-[11px] font-bold text-white cursor-pointer"
                      >
                        {rec.actionLabel}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleRecStatus(rec.id, "completed")}
                        className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] p-1.5 text-emerald-500 hover:border-emerald-500/50 cursor-pointer"
                        title="Mark action done"
                        aria-label="Mark growth action done"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleRecStatus(rec.id, "dismissed")}
                        className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] p-1.5 text-[var(--bento-subtle)] hover:text-rose-500 cursor-pointer"
                        title="Dismiss"
                        aria-label="Dismiss growth action"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
            </div>
          )}
        </section>
      )}

      {pendingReviewCount > 0 && (
        <div className="workspace-os-glass border border-amber-500/35 bg-amber-500/5 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <ShieldCheck className="w-5 h-5 text-amber-500 shrink-0" />
            <div className="min-w-0">
              <p className="text-xs font-bold text-[var(--bento-text)]">
                {pendingReviewCount} Studio Proof{pendingReviewCount > 1 ? "s" : ""} Ready for Your Sign-Off
              </p>
              <p className="text-[11px] text-[var(--bento-muted)] truncate">
                Inspect watermarked staging previews in the Review Room to approve delivery or request revisions.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigateSection("review")}
            className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-3.5 py-2 text-xs font-bold shrink-0 cursor-pointer"
          >
            <span>Open Review Room</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Current Release & Rollout Gate */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="workspace-os-glass p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 border-b border-[var(--bento-border)] pb-3">
            <div className="flex items-center gap-2">
              <Disc3 className="w-4 h-4 text-[var(--accent-pill-text)]" />
              <h3 className="text-sm font-bold text-[var(--bento-text)]">Current Active Release</h3>
            </div>
            {currentRelease && (
              <span className="font-mono text-[10px] font-bold text-[var(--accent-pill-text)] uppercase tracking-wider">
                {String(currentRelease.status || "planning").replace(/_/g, " ")}
              </span>
            )}
          </div>

          {currentRelease ? (
            <div className="flex gap-4 items-start">
              <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl border border-[var(--bento-border)] bg-[#23232A] overflow-hidden shrink-0 relative">
                {activeCoverUrl ? (
                  <img
                    src={activeCoverUrl}
                    alt={currentRelease.title}
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="w-full h-full bg-[#23232A] flex flex-col items-center justify-center text-zinc-400">
                    <Disc3 className="w-7 h-7" />
                    <span className="text-[9px] font-mono uppercase tracking-wider mt-1">Cover Pending</span>
                  </div>
                )}
              </div>

              <div className="min-w-0 flex-1 space-y-1.5">
                <p className="font-mono text-[10px] font-semibold text-[var(--bento-subtle)] uppercase tracking-wider">
                  {currentRelease.releaseType || "Single"} · {currentRelease.releaseDate || "Date TBA"}
                  {activeTrackCount > 0 ? ` · ${activeTrackCount} track${activeTrackCount > 1 ? "s" : ""}` : ""}
                </p>
                <h4 className="text-base font-bold text-[var(--bento-text)] truncate">
                  {currentRelease.title}
                </h4>
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => onNavigateSection("releases")}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--accent-border)] bg-[var(--accent-light)] px-3 py-1.5 text-xs font-bold text-[var(--accent-pill-text)] hover:opacity-90 cursor-pointer"
                  >
                    <span>Open Release Plan</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-[var(--bento-border)] p-6 text-center space-y-2">
              <p className="text-xs text-[var(--bento-muted)]">No active release registered yet.</p>
              <button
                type="button"
                onClick={() => onNavigateSection("releases")}
                className="text-xs font-bold text-[var(--accent-pill-text)] hover:opacity-80 cursor-pointer"
              >
                + Register First Release
              </button>
            </div>
          )}
        </div>

        {/* Upcoming Rollout & Cover Gate */}
        <div className="workspace-os-glass p-5 space-y-3">
          <div className="flex items-center justify-between gap-2 border-b border-[var(--bento-border)] pb-3">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-amber-500" />
              <h3 className="text-sm font-bold text-[var(--bento-text)]">Rollout Gate &amp; Schedule</h3>
            </div>
            {activePlan && (
              <span
                className={`inline-flex items-center gap-1 font-mono text-[10px] font-bold uppercase ${
                  activePlan.coverMilestone.coverUnlocked
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-amber-600 dark:text-amber-400"
                }`}
              >
                {activePlan.coverMilestone.coverUnlocked ? (
                  <>
                    <Unlock className="w-3 h-3" /> Unlocked
                  </>
                ) : (
                  <>
                    <Lock className="w-3 h-3" /> Cover Gate
                  </>
                )}
              </span>
            )}
          </div>

          <div className="divide-y divide-[var(--bento-border)] text-xs">
            <div className="flex items-center justify-between py-2.5">
              <span className="text-[var(--bento-muted)]">Target Release Date</span>
              <span className="font-bold text-[var(--bento-text)] tabular-nums">
                {upcomingRelease?.releaseDate || "No release scheduled"}
              </span>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <span className="text-[var(--bento-muted)]">Cover Milestone</span>
              <span className="font-bold text-emerald-600 dark:text-emerald-400">
                {activePlan ? activePlan.coverMilestone.label : "Pending Release"}
              </span>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <span className="text-[var(--bento-muted)]">Revision Allowance</span>
              <span className="font-bold text-[var(--bento-text)] tabular-nums">
                {activePlan ? `${activePlan.entitlementContext.revisionLimit} cycles / request` : "2–5 cycles"}
              </span>
            </div>
          </div>

          <div className="pt-1 flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <button
              type="button"
              onClick={() => onNavigateSection("membership")}
              className="inline-flex items-center gap-1.5 text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
            >
              <Crown className="w-3.5 h-3.5 text-amber-500" />
              <span>
                {membershipPlan || (membershipTier === "pro" ? "Pro Artist" : "Starter Free")} ·{" "}
                <strong className="text-[var(--bento-text)] tabular-nums">
                  {requestsUsedThisCycle}/{requestsLimitThisCycle}
                </strong>{" "}
                studio briefs used
              </span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateSection("content")}
              className="font-bold text-[var(--accent-pill-text)] hover:underline cursor-pointer inline-flex items-center gap-1"
            >
              <span>
                Content Engine ({contentItems.length}
                {contentGapSummary && contentGapSummary.gapCount > 0 ? ` · ${contentGapSummary.gapCount} gap` : ""})
              </span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>
        </div>
      </div>

      {/* Deliverables, Active Projects, Outstanding Requests */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Release Deliverables */}
        <div className="workspace-os-glass p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-[var(--bento-border)] pb-3">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-[var(--accent-pill-text)]" />
              <h3 className="text-sm font-bold text-[var(--bento-text)]">Release Deliverables</h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigateSection("releases")}
              className="text-xs font-bold text-[var(--accent-pill-text)] hover:opacity-80 flex items-center gap-1 cursor-pointer"
            >
              <span>Plan</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>

          <div className="grid grid-cols-3 divide-x divide-[var(--bento-border)] border-b border-[var(--bento-border)] pb-3 text-center tabular-nums">
            <div>
              <p className="text-xl font-bold text-emerald-600 dark:text-emerald-400">{deliveredCount}</p>
              <p className="text-[10px] font-mono text-[var(--bento-subtle)] uppercase">Ready</p>
            </div>
            <div>
              <p className="text-xl font-bold text-amber-600 dark:text-amber-400">{inProductionCount}</p>
              <p className="text-[10px] font-mono text-[var(--bento-subtle)] uppercase">Active</p>
            </div>
            <div>
              <p className="text-xl font-bold text-[var(--bento-text)]">{requestedOrSuggestedCount}</p>
              <p className="text-[10px] font-mono text-[var(--bento-subtle)] uppercase">Planned</p>
            </div>
          </div>

          {keyDeliverables.length === 0 ? (
            <p className="text-xs text-[var(--bento-subtle)] py-3 text-center">
              Create a release to track cover and rollout deliverables here.
            </p>
          ) : (
            <div className="divide-y divide-[var(--bento-border)]">
              {keyDeliverables.map((item) => (
                <div
                  key={item.key}
                  className="workspace-os-row flex items-center justify-between text-xs py-2.5 px-1 rounded-lg"
                >
                  <span className="text-[var(--bento-text)] truncate pr-2">{item.title}</span>
                  <span
                    className={`text-[11px] font-bold capitalize shrink-0 ${
                      item.status === "delivered" || item.status === "approved"
                        ? "text-emerald-600 dark:text-emerald-400"
                        : item.status === "awaiting_review" || item.status === "in_production"
                        ? "text-amber-600 dark:text-amber-400"
                        : "text-[var(--bento-muted)]"
                    }`}
                  >
                    {item.status.replace(/_/g, " ")}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Active Projects */}
        <div className="workspace-os-glass p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-[var(--bento-border)] pb-3">
            <div className="flex items-center gap-2">
              <FolderKanban className="w-4 h-4 text-blue-500 dark:text-blue-400" />
              <h3 className="text-sm font-bold text-[var(--bento-text)]">Active Projects</h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigateSection("projects")}
              className="text-xs font-bold text-[var(--accent-pill-text)] hover:opacity-80 flex items-center gap-1 cursor-pointer"
            >
              <span>All</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>

          {activeProjects.length === 0 ? (
            <p className="text-xs text-[var(--bento-muted)] py-6 text-center">
              No active projects in progress.
            </p>
          ) : (
            <div className="divide-y divide-[var(--bento-border)]">
              {activeProjects.map((project) => {
                const totalTasks = project.tasks?.length || 0;
                const doneTasks = project.tasks?.filter((t) => t.completed)?.length || 0;
                const calcPct = totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : 0;
                return (
                  <div
                    key={project.id}
                    className="workspace-os-row py-3 px-1.5 space-y-2 rounded-lg"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-xs font-bold text-[var(--bento-text)] truncate">
                        {project.name || project.title}
                      </h4>
                      <span className="font-mono text-[10px] font-semibold text-blue-600 dark:text-blue-300 capitalize shrink-0">
                        {project.status.replace("_", " ")}
                      </span>
                    </div>
                    <div className="h-1 w-full rounded-full bg-[var(--bento-border)] overflow-hidden">
                      <div
                        className="h-full bg-blue-500 rounded-full"
                        style={{ width: `${calcPct}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[10px] text-[var(--bento-subtle)] tabular-nums">
                      <span>Target: {project.deadline || "TBA"}</span>
                      <span>{doneTasks}/{totalTasks} Tasks</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Outstanding Requests */}
        <div className="workspace-os-glass p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-[var(--bento-border)] pb-3">
            <div className="flex items-center gap-2">
              <FileText className="w-4 h-4 text-purple-500 dark:text-purple-400" />
              <h3 className="text-sm font-bold text-[var(--bento-text)]">Studio Requests</h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigateSection("requests")}
              className="text-xs font-bold text-[var(--accent-pill-text)] hover:opacity-80 flex items-center gap-1 cursor-pointer"
            >
              <span>All</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>

          {outstandingRequests.length === 0 ? (
            <div className="py-5 text-center space-y-2">
              <CheckCircle2 className="w-6 h-6 text-emerald-500 mx-auto" />
              <p className="text-xs text-[var(--bento-muted)]">No open studio requests.</p>
              {currentRelease &&
                currentRelease.status !== "cancelled" &&
                (!activePlan || activePlan.coverMilestone.status === "not_requested") && (
                  <button
                    type="button"
                    onClick={() => {
                      if (currentRelease) {
                        setArtworkLaunchIntent({ releaseId: currentRelease.id, purpose: "cover_artwork" });
                      }
                      onNavigateSection("artwork");
                    }}
                    className="text-xs font-bold text-[var(--accent-pill-text)] hover:opacity-80 cursor-pointer"
                  >
                    + Develop Cover Artwork
                  </button>
                )}
            </div>
          ) : (
            <div className="divide-y divide-[var(--bento-border)]">
              {outstandingRequests.slice(0, 3).map((req) => (
                <div
                  key={req.id}
                  className="workspace-os-row py-2.5 px-1.5 space-y-0.5 rounded-lg"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs font-bold text-[var(--bento-text)] truncate">
                      {req.title || req.serviceName}
                    </h4>
                    <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400 capitalize shrink-0">
                      {req.lifecycleStatus ? req.lifecycleStatus.replace(/_/g, " ") : req.status}
                    </span>
                  </div>
                  <p className="text-[10px] text-[var(--bento-subtle)]">
                    {req.serviceName || "Creative Production"}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Recent Deliveries */}
      <div className="workspace-os-glass p-5 space-y-4">
        <div className="flex items-center justify-between gap-2 border-b border-[var(--bento-border)] pb-3">
          <div>
            <h3 className="text-sm font-bold text-[var(--bento-text)]">Recent Studio Deliveries</h3>
            <p className="text-xs text-[var(--bento-muted)]">
              Completed master assets delivered directly into your Library.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateSection("library")}
            className="flex items-center gap-1 text-xs font-bold text-[var(--accent-pill-text)] hover:opacity-80 cursor-pointer shrink-0"
          >
            <span>Browse Library</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {recentDeliveries.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--bento-border)] p-6 text-center text-xs text-[var(--bento-muted)]">
            Completed artwork and visual assets will appear here once delivered by KeedoHub Studio.
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {recentDeliveries.map((asset) => (
              <div
                key={asset.id}
                className="group rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-2.5 space-y-2 hover:border-[var(--accent-border)] hover:bg-[var(--bento-card-hover)] transition-colors shadow-xs"
              >
                <div className="w-full aspect-square rounded-lg border border-[var(--bento-border)] overflow-hidden relative">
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
                  <h4 className="text-xs font-bold text-[var(--bento-text)] truncate">{asset.name}</h4>
                  <p className="text-[10px] text-[var(--bento-subtle)] capitalize">
                    {asset.category || "Master Asset"}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <WorkspaceCulturePulse
        identity="artist"
        workspaceId={activeWorkspace?.id}
        placement="workspace_contextual"
        onNavigateSection={onNavigateSection}
      />

    </div>
  );
}
