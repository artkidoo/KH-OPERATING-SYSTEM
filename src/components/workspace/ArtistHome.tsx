import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useWorkspace } from "../../context/WorkspaceContext";
import { useAuth } from "../../context/AuthContext";
import { api } from "../../services/api";
import {
  dedupePromotionDeliverables,
  resolveCanonicalReleaseCover,
} from "../../utils/canonicalCover";
import {
  ArrowRight,
  Calendar,
  Compass,
  Disc3,
  Download,
  ExternalLink,
  Fingerprint,
  FolderKanban,
  Layers,
  Lock,
  Plus,
  Sparkles,
  X,
} from "lucide-react";

import type {
  ArtistCareerJourney,
  ArtistFeedCategory,
  ArtistFeedItem,
  ArtistFeedResponse,
  ArtistOpportunityItem,
  ArtistReleasePlan,
  Release,
} from "../../types";
import { ArtistCareerJourneyView } from "./ArtistCareerJourneyView";
import { ArtistPersonalizedFeedView } from "./ArtistPersonalizedFeedView";

type DrawerMode = "journey" | "feed" | null;

type CatalogProductItem = {
  id: string;
  title: string;
  category: "release_artwork" | "motion_visual" | "social_promo" | "press_media";
  deliverableFormat: string;
  tierAccess: "free" | "pro";
  estimatedTurnaround: string;
  description: string;
  published: boolean;
  recommendedStage: string;
  requestType: string;
  serviceName: string;
  linkedReleaseTab?: string;
  eligibleForPlan: boolean;
  accessType?: "included_in_membership" | "paid_product" | "studio_service";
  actionMode?: "open_tool" | "upgrade" | "commission";
  accessLabel?: string;
  destinationSection?: string;
};

type VaultDeliverableSummary = {
  id: string;
  sourceType: string;
  title: string;
  category: string;
  format?: string;
  statusKey: string;
  statusLabel: string;
  releaseId?: string;
  releaseTitle?: string;
  previewUrl?: string;
  downloadUrl?: string;
  updatedAt?: string;
};

function formatShortDate(raw?: string): string {
  if (!raw) return "Date TBA";
  const parsed = Date.parse(raw);
  if (Number.isNaN(parsed)) return raw;
  return new Date(parsed).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function formatReleaseStageLabel(release: Release): string {
  if (release.status === "released") return "Released";
  if (release.status === "ready") return "Release Ready";
  if (release.status === "in_production") return "In Production";
  if (release.status === "postponed") return "Postponed";
  if (release.coverUrl && ((release.tracks && release.tracks.length > 0) || release.masterAudioAssetId)) {
    return "Upcoming";
  }
  return "Draft";
}

function computeReadinessSummary(release: Release, hasCover: boolean): { completed: number; total: number; pct: number } {
  const checks = [
    Boolean(release.releaseDate),
    hasCover,
    Boolean((release.tracks && release.tracks.length > 0) || release.masterAudioAssetId || release.audioAssetId),
    Object.values(release.smartLinks || {}).some(Boolean),
    Boolean(release.publicEnabled),
  ];
  const completed = checks.filter(Boolean).length;
  return { completed, total: checks.length, pct: Math.round((completed / checks.length) * 100) };
}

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
    assets,
    artistDNA: contextArtistDNA,
    loadArtistDNA,
    setActiveReleaseId,
    setWorkspaceNavIntent,
    setArtworkLaunchIntent,
  } = useWorkspace();
  const { activeWorkspace, user, openOnboarding, isDemo } = useAuth();

  const [drawerMode, setDrawerMode] = useState<DrawerMode>(null);
  const [loadedArtistDNA, setLoadedArtistDNA] = useState<any>(null);
  const artistDNA = contextArtistDNA || loadedArtistDNA;

  const [featuredReleaseId, setFeaturedReleaseId] = useState<string>("");
  const [activePlan, setActivePlan] = useState<ArtistReleasePlan | null>(null);
  const [catalogProducts, setCatalogProducts] = useState<CatalogProductItem[]>([]);
  const [vaultItems, setVaultItems] = useState<VaultDeliverableSummary[]>([]);
  const [opportunities, setOpportunities] = useState<ArtistOpportunityItem[]>([]);
  const [careerJourney, setCareerJourney] = useState<ArtistCareerJourney | null>(null);
  const [onboardingIncomplete, setOnboardingIncomplete] = useState(false);

  const [feedData, setFeedData] = useState<ArtistFeedResponse | null>(null);
  const [feedCategory, setFeedCategory] = useState<ArtistFeedCategory | "all">("all");
  const [includeDismissed, setIncludeDismissed] = useState(false);
  const [drawerLoading, setDrawerLoading] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const [featuredCoverError, setFeaturedCoverError] = useState(false);

  const activeReleases = useMemo(
    () => releases.filter((r) => !r.archived && r.status !== "cancelled" && r.status !== "archived"),
    [releases]
  );

  const currentRelease = useMemo(() => {
    if (featuredReleaseId) {
      const matched = activeReleases.find((r) => r.id === featuredReleaseId);
      if (matched) return matched;
    }
    return activeReleases[0] || null;
  }, [activeReleases, featuredReleaseId]);

  const loadHomeData = useCallback(async () => {
    if (!activeWorkspace?.id) return;
    setInitialLoading(true);
    try {
      const [dna, catRes, vaultRes, oppRes, lifecycleRes, journeyRes, planRes] = await Promise.all([
        loadArtistDNA().catch(() => null),
        api.creativeCatalog.get(activeWorkspace.id).catch(() => null),
        api.promotionDeliverables.list(activeWorkspace.id).catch(() => null),
        api.opportunities.list(activeWorkspace.id, { type: "all" }).catch(() => null),
        api.lifecycle.getSummary(activeWorkspace.id).catch(() => null),
        api.experience.getCareerJourney(activeWorkspace.id).catch(() => null),
        currentRelease?.id
          ? api.releases.getPlan(activeWorkspace.id, currentRelease.id).catch(() => null)
          : Promise.resolve(null),
      ]);

      if (dna) setLoadedArtistDNA(dna);
      setCatalogProducts(
        (catRes?.products || []).filter((p) => p.published !== false) as CatalogProductItem[]
      );
      setVaultItems(dedupePromotionDeliverables((vaultRes?.items || []) as VaultDeliverableSummary[]));
      setOpportunities(
        (oppRes?.opportunities || [])
          .filter((o) => o.status === "published" && o.applicationState?.status !== "archived")
          .slice(0, 3)
      );
      setOnboardingIncomplete(
        !isDemo && Boolean(lifecycleRes?.summary) && !lifecycleRes!.summary.onboarding.completed
      );
      setCareerJourney(journeyRes?.journey || null);
      setActivePlan(planRes?.plan || null);
      api.experience.evaluateReturnNudges(activeWorkspace.id).catch(() => null);
    } finally {
      setInitialLoading(false);
    }
  }, [activeWorkspace?.id, currentRelease?.id, isDemo, loadArtistDNA]);

  useEffect(() => {
    void loadHomeData();
  }, [loadHomeData, currentRelease?.updatedAt]);

  const loadFeed = useCallback(
    async (
      workspaceId: string,
      category: ArtistFeedCategory | "all" = feedCategory,
      showDismissed: boolean = includeDismissed
    ) => {
      setDrawerLoading(true);
      try {
        const res = await api.experience.getFeed(workspaceId, {
          category,
          includeDismissed: showDismissed,
        });
        setFeedData(res.feed);
      } finally {
        setDrawerLoading(false);
      }
    },
    [feedCategory, includeDismissed]
  );

  useEffect(() => {
    if (drawerMode === "feed" && activeWorkspace?.id && !feedData) {
      void loadFeed(activeWorkspace.id, feedCategory, includeDismissed);
    }
  }, [drawerMode, activeWorkspace?.id, feedData, feedCategory, includeDismissed, loadFeed]);

  const handleNavigateTarget = useCallback(
    (targetSection: string, targetSubTab?: string, targetReleaseId?: string) => {
      if (targetReleaseId) {
        setActiveReleaseId(targetReleaseId);
      }

      if (targetSection === "__open_onboarding__" && activeWorkspace?.id) {
        openOnboarding({
          existingWorkspaceId: activeWorkspace.id,
          defaultIdentity: "artist",
        });
        return;
      }

      if (targetSection === "artwork" && setArtworkLaunchIntent && (targetReleaseId || currentRelease?.id)) {
        setArtworkLaunchIntent({
          releaseId: targetReleaseId || currentRelease!.id,
          purpose: "cover_artwork",
        });
      }

      if (targetSection === "releases") {
        const releaseTab =
          targetSubTab === "promotion"
            ? "content"
            : targetSubTab === "overview" ||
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

      onNavigateSection(targetSubTab || targetSection || "home");
    },
    [
      activeWorkspace?.id,
      currentRelease,
      onNavigateSection,
      openOnboarding,
      setActiveReleaseId,
      setArtworkLaunchIntent,
      setWorkspaceNavIntent,
    ]
  );

  const handleOpenFeedItem = (item: ArtistFeedItem) => {
    if (item.internalPath) {
      if (item.internalPath.startsWith("/artist/") && onNavigateTab) {
        window.history.pushState({}, "", item.internalPath);
        onNavigateTab("public-artist");
        setDrawerMode(null);
        return;
      }
      if (item.internalPath.startsWith("/journal/") && onNavigateTab) {
        window.history.pushState({}, "", item.internalPath);
        onNavigateTab("journal");
        setDrawerMode(null);
        return;
      }
    }
    if (item.targetSubTab || item.targetSection) {
      setDrawerMode(null);
      handleNavigateTarget(item.targetSection || "creative-department", item.targetSubTab);
      return;
    }
    if (item.externalUrl) {
      window.open(item.externalUrl, "_blank", "noopener,noreferrer");
    }
  };

  const displayName =
    artistDNA?.stageName?.trim() ||
    artistDNA?.artistName?.trim() ||
    user?.fullName?.trim() ||
    activeWorkspace?.name?.trim() ||
    "Artist";

  const genreLabel = artistDNA?.genre?.trim() || activeWorkspace?.genreOrNiche?.trim() || "";

  const featuredCoverResolution = useMemo(() => {
    if (!currentRelease) return { canonicalUrl: "", sourceLabel: "", revisionProofs: [] };
    const coverJob = activePlan?.activeJobs.find(
      (j) => j.id === activePlan?.coverMilestone?.latestJobId
    );
    return resolveCanonicalReleaseCover({
      release: currentRelease,
      planCoverUrl: activePlan?.coverMilestone?.coverUrl,
      coverJob,
      assets,
    });
  }, [currentRelease, activePlan, assets]);

  useEffect(() => {
    setFeaturedCoverError(false);
  }, [featuredCoverResolution.canonicalUrl]);

  const featuredReadiness = useMemo(() => {
    if (!currentRelease) return { completed: 0, total: 5, pct: 0 };
    return computeReadinessSummary(currentRelease, Boolean(featuredCoverResolution.canonicalUrl));
  }, [currentRelease, featuredCoverResolution.canonicalUrl]);

  const coverStatus = activePlan?.coverMilestone?.status;
  const featuredPrimaryAction = useMemo(() => {
    if (!currentRelease) {
      return {
        label: "Create First Release",
        onClick: () => handleNavigateTarget("releases"),
      };
    }
    if (coverStatus === "awaiting_review") {
      return {
        label: "Review Cover Proof",
        onClick: () => handleNavigateTarget("releases", "creative", currentRelease.id),
      };
    }
    if (!featuredCoverResolution.canonicalUrl) {
      return {
        label: "Add Cover Artwork",
        onClick: () => handleNavigateTarget("releases", "creative", currentRelease.id),
      };
    }
    return {
      label: "Open Release",
      onClick: () => handleNavigateTarget("releases", "overview", currentRelease.id),
    };
  }, [currentRelease, coverStatus, featuredCoverResolution.canonicalUrl, handleNavigateTarget]);

  const deliveredVaultItems = useMemo(
    () =>
      vaultItems.filter(
        (v) =>
          v.statusKey === "ready_to_download" ||
          v.statusKey === "approved" ||
          v.statusKey === "completed"
      ),
    [vaultItems]
  );

  const activeProjectsList = useMemo(
    () => projects.filter((p) => p.status !== "completed").slice(0, 3),
    [projects]
  );

  const resolveProductUiState = (prod: CatalogProductItem) => {
    const matchedDelivery = deliveredVaultItems.find(
      (d) =>
        (d.category && d.category.toLowerCase().includes(prod.requestType.toLowerCase())) ||
        (d.title && d.title.toLowerCase().includes(prod.title.split(" ")[0].toLowerCase()))
    );

    if (matchedDelivery) {
      return {
        badge: "Delivered",
        badgeTone: "bg-emerald-500/15 text-emerald-400 border-emerald-500/35",
        ctaLabel: "Open Deliverable",
        onAction: () => handleNavigateTarget("promotion-deliverables"),
      };
    }

    if (prod.accessType === "paid_product" || (!prod.eligibleForPlan && prod.tierAccess === "pro")) {
      return {
        badge: "Pro",
        badgeTone: "bg-amber-500/15 text-amber-300 border-amber-500/35",
        ctaLabel: "Upgrade to Pro",
        onAction: () => handleNavigateTarget("membership"),
      };
    }

    if (prod.accessType === "included_in_membership" || prod.actionMode === "open_tool") {
      return {
        badge: "Included",
        badgeTone: "bg-emerald-500/15 text-emerald-400 border-emerald-500/35",
        ctaLabel: prod.destinationSection === "documents" ? "Open Library" : "Open Tool",
        onAction: () => {
          if (prod.destinationSection === "documents") {
            handleNavigateTarget("documents");
          } else if (currentRelease) {
            handleNavigateTarget("releases", prod.linkedReleaseTab || "promotion", currentRelease.id);
          } else {
            handleNavigateTarget("promotion-deliverables");
          }
        },
      };
    }

    return {
      badge: prod.tierAccess === "pro" ? "Included in Pro" : "Studio Service",
      badgeTone: "bg-[var(--bento-elevated)] text-[var(--bento-muted)] border-[var(--bento-border)]",
      ctaLabel: "Request",
      onAction: () => {
        if (currentRelease && prod.linkedReleaseTab) {
          handleNavigateTarget("releases", prod.linkedReleaseTab, currentRelease.id);
        } else {
          handleNavigateTarget("promotion-deliverables");
        }
      },
    };
  };

  return (
    <div className="workspace-page max-w-6xl mx-auto space-y-6">
      {/* 1. ARTIST IDENTITY MASTHEAD */}
      <header className="bento-card p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[var(--accent-pill-text)]">
            <span>Artist Workspace</span>
            {genreLabel && (
              <>
                <span className="text-[var(--bento-subtle)]">·</span>
                <span className="text-[var(--bento-muted)]">{genreLabel}</span>
              </>
            )}
          </div>
          <h1 className="font-['Space_Grotesk'] text-2xl sm:text-3xl font-bold text-[var(--bento-text)] tracking-tight truncate">
            {displayName}
          </h1>
          <p className="text-xs text-[var(--bento-muted)] tabular-nums">
            {activeReleases.length} active release{activeReleases.length === 1 ? "" : "s"} ·{" "}
            {deliveredVaultItems.length} delivered asset{deliveredVaultItems.length === 1 ? "" : "s"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onboardingIncomplete && (
            <button
              type="button"
              onClick={() => handleNavigateTarget("__open_onboarding__")}
              className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs font-bold text-amber-400 cursor-pointer whitespace-nowrap"
            >
              Finish Setup
            </button>
          )}
          <button
            type="button"
            onClick={() => setDrawerMode("journey")}
            className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] hover:border-[var(--accent-border)] px-3 py-2 text-xs font-semibold text-[var(--bento-text)] cursor-pointer whitespace-nowrap"
          >
            Career Map
          </button>
          <button
            type="button"
            onClick={() => setDrawerMode("feed")}
            className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] hover:border-[var(--accent-border)] px-3 py-2 text-xs font-semibold text-[var(--bento-text)] cursor-pointer whitespace-nowrap"
          >
            For You
          </button>
          <button
            type="button"
            onClick={() => handleNavigateTarget("profile")}
            className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-3.5 py-2 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
          >
            <Fingerprint className="w-3.5 h-3.5 shrink-0" />
            <span>Artist DNA</span>
          </button>
        </div>
      </header>

      {/* 2. FEATURED RELEASE STAGE */}
      <section aria-label="Featured Release" className="bento-card p-5 sm:p-6">
        {currentRelease ? (
          <div className="flex flex-col md:flex-row gap-5 md:items-center">
            <div className="w-36 h-36 sm:w-44 sm:h-44 rounded-2xl bg-[#18181D] border border-[var(--bento-border)] overflow-hidden shrink-0">
              {featuredCoverResolution.canonicalUrl && !featuredCoverError ? (
                <img
                  src={featuredCoverResolution.canonicalUrl}
                  alt={currentRelease.title}
                  onError={() => setFeaturedCoverError(true)}
                  className="w-full h-full object-cover"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 p-4 text-center text-zinc-400">
                  <Disc3 className="w-8 h-8 opacity-75" />
                  <span className="font-mono text-[10px] uppercase tracking-wider">
                    {featuredCoverResolution.canonicalUrl ? "Artwork Attached" : "Cover Needed"}
                  </span>
                </div>
              )}
            </div>

            <div className="flex-1 min-w-0 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] uppercase tracking-wider">
                  <span className="font-bold text-[var(--accent-pill-text)]">
                    {currentRelease.releaseType || "Single"}
                  </span>
                  <span className="text-[var(--bento-subtle)]">·</span>
                  <span className="text-[var(--bento-muted)]">
                    {formatReleaseStageLabel(currentRelease)}
                  </span>
                  <span className="text-[var(--bento-subtle)]">·</span>
                  <span className="inline-flex items-center gap-1 text-[var(--bento-muted)] tabular-nums">
                    <Calendar className="w-3 h-3" />
                    {formatShortDate(currentRelease.releaseDate)}
                  </span>
                </div>

                {activeReleases.length > 1 && (
                  <select
                    aria-label="Select featured release"
                    value={currentRelease.id}
                    onChange={(e) => setFeaturedReleaseId(e.target.value)}
                    className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-input)] px-2.5 py-1 text-xs text-[var(--bento-text)]"
                  >
                    {activeReleases.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.title}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="space-y-1">
                <h2 className="font-['Space_Grotesk'] text-xl sm:text-2xl font-bold text-[var(--bento-text)] tracking-tight truncate">
                  {currentRelease.title}
                </h2>
                <p className="text-xs text-[var(--bento-muted)]">
                  {currentRelease.artistName || displayName}
                  {currentRelease.genre ? ` · ${currentRelease.genre}` : ""}
                </p>
              </div>

              <div className="space-y-1.5 max-w-md">
                <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-[var(--bento-muted)]">
                  <span>Release Readiness</span>
                  <span>
                    {featuredReadiness.completed}/{featuredReadiness.total} steps ({featuredReadiness.pct}%)
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-[var(--bento-elevated)] overflow-hidden">
                  <div
                    className="h-full bg-[var(--accent-color)] transition-all"
                    style={{ width: `${featuredReadiness.pct}%` }}
                  />
                </div>
              </div>

              <div className="pt-1 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={featuredPrimaryAction.onClick}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-4 py-2 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
                >
                  <span>{featuredPrimaryAction.label}</span>
                  <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                </button>
                <button
                  type="button"
                  onClick={() => handleNavigateTarget("releases")}
                  className="text-xs font-semibold text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer whitespace-nowrap"
                >
                  All Releases ({activeReleases.length})
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 rounded-2xl bg-[var(--bento-elevated)] border border-[var(--bento-border)] flex items-center justify-center shrink-0 text-[var(--accent-pill-text)]">
                <Disc3 className="w-7 h-7" />
              </div>
              <div className="space-y-1">
                <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--accent-pill-text)]">
                  Featured Release
                </p>
                <h2 className="font-['Space_Grotesk'] text-lg font-bold text-[var(--bento-text)]">
                  Prepare Your First Release
                </h2>
                <p className="text-xs text-[var(--bento-muted)] max-w-xl">
                  Create a single, EP, or album dossier to organize cover artwork, master audio, pre-save links, and distribution readiness.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => handleNavigateTarget("releases")}
              className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-4 py-2.5 text-xs font-bold text-white cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Create Release</span>
            </button>
          </div>
        )}
      </section>

      {/* 3. CREATIVE PRODUCTS & ARTIST TOOLS */}
      {catalogProducts.length > 0 && (
        <section aria-label="Creative Products" className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-['Space_Grotesk'] text-base sm:text-lg font-bold text-[var(--bento-text)]">
                Creative Products &amp; Release Tools
              </h2>
              <p className="text-xs text-[var(--bento-muted)]">
                Active tools, studio packages, and press deliverables tailored to your membership.
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleNavigateTarget("promotion-deliverables")}
              className="inline-flex items-center gap-1 text-xs font-bold text-[var(--accent-pill-text)] hover:underline cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>Creative Vault</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {catalogProducts.slice(0, 8).map((prod) => {
              const ui = resolveProductUiState(prod);
              return (
                <div
                  key={prod.id}
                  className="bento-card p-3.5 sm:p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="font-mono text-[9px] sm:text-[10px] uppercase text-[var(--bento-subtle)] truncate">
                        {prod.category.replace(/_/g, " ")}
                      </span>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[9px] font-mono font-bold uppercase border shrink-0 whitespace-nowrap ${ui.badgeTone}`}
                      >
                        {ui.badge}
                      </span>
                    </div>
                    <h3 className="text-xs sm:text-sm font-bold text-[var(--bento-text)] leading-snug line-clamp-2">
                      {prod.title}
                    </h3>
                    <p className="text-[11px] text-[var(--bento-muted)] line-clamp-2 leading-relaxed">
                      {prod.deliverableFormat}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={ui.onAction}
                    className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] hover:border-[var(--accent-border)] px-3 py-2 text-[11px] font-bold text-[var(--bento-text)] cursor-pointer whitespace-nowrap"
                  >
                    {ui.badge === "Pro" && <Lock className="w-3 h-3 shrink-0" />}
                    <span>{ui.ctaLabel}</span>
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 4. ACTIVE PROJECTS, DELIVERED WORK & OPPORTUNITIES (rendered strictly when populated) */}
      {(activeProjectsList.length > 0 || deliveredVaultItems.length > 0 || opportunities.length > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {(activeProjectsList.length > 0 || deliveredVaultItems.length > 0) && (
            <section className="bento-card p-5 space-y-3">
              <div className="flex items-center justify-between gap-2 border-b border-[var(--bento-border)] pb-2.5">
                <div className="flex items-center gap-2">
                  <FolderKanban className="w-4 h-4 text-[var(--accent-pill-text)]" />
                  <h2 className="text-sm font-bold text-[var(--bento-text)]">
                    Projects &amp; Delivered Work
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => handleNavigateTarget("requests")}
                  className="text-xs font-semibold text-[var(--accent-pill-text)] hover:underline cursor-pointer whitespace-nowrap"
                >
                  Open My Work
                </button>
              </div>

              <div className="divide-y divide-[var(--bento-border)]">
                {deliveredVaultItems.slice(0, 3).map((item) => (
                  <div
                    key={item.id}
                    className="py-2.5 first:pt-0.5 last:pb-0.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[var(--bento-text)] truncate">{item.title}</p>
                      <p className="text-[11px] font-mono uppercase text-[var(--bento-subtle)] truncate">
                        {item.category} · {item.statusLabel}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleNavigateTarget("promotion-deliverables")}
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--bento-text)] cursor-pointer shrink-0 whitespace-nowrap"
                    >
                      <Download className="w-3 h-3" />
                      <span>Open</span>
                    </button>
                  </div>
                ))}
                {activeProjectsList.slice(0, 3).map((proj) => (
                  <div
                    key={proj.id}
                    className="py-2.5 first:pt-0.5 last:pb-0.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[var(--bento-text)] truncate">{proj.title}</p>
                      <p className="text-[11px] font-mono uppercase text-[var(--bento-subtle)] truncate">
                        Project · {proj.status}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleNavigateTarget("projects")}
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--bento-text)] cursor-pointer shrink-0 whitespace-nowrap"
                    >
                      <span>View</span>
                      <ExternalLink className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          {opportunities.length > 0 && (
            <section className="bento-card p-5 space-y-3">
              <div className="flex items-center justify-between gap-2 border-b border-[var(--bento-border)] pb-2.5">
                <div className="flex items-center gap-2">
                  <Compass className="w-4 h-4 text-[var(--accent-pill-text)]" />
                  <h2 className="text-sm font-bold text-[var(--bento-text)]">
                    Published Opportunities
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => handleNavigateTarget("opportunities")}
                  className="text-xs font-semibold text-[var(--accent-pill-text)] hover:underline cursor-pointer whitespace-nowrap"
                >
                  All Opportunities
                </button>
              </div>
              <div className="divide-y divide-[var(--bento-border)]">
                {opportunities.map((opp) => (
                  <div
                    key={opp.id}
                    className="py-2.5 first:pt-0.5 last:pb-0.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[var(--bento-text)] truncate">{opp.title}</p>
                      <p className="text-[11px] text-[var(--bento-muted)] truncate">
                        {opp.organizer}
                        {opp.deadline ? ` · Due ${formatShortDate(opp.deadline)}` : ""}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleNavigateTarget("opportunities")}
                      className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--bento-text)] cursor-pointer shrink-0 whitespace-nowrap"
                    >
                      View
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* Subtle Loading Skeleton for Cold Hydrate */}
      {initialLoading && !currentRelease && catalogProducts.length === 0 && (
        <div className="bento-card p-6 animate-pulse space-y-3">
          <div className="h-4 w-40 rounded bg-[var(--bento-border)]" />
          <div className="h-24 w-full rounded bg-[var(--bento-border)]" />
        </div>
      )}

      {/* Contextual Career Map / For You Slide-Over Drawer */}
      {drawerMode && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label={drawerMode === "journey" ? "Career Map" : "For You Feed"}
        >
          <div className="w-full max-w-4xl h-full overflow-y-auto bg-[var(--bento-bg)] border-l border-[var(--bento-border)] p-5 sm:p-6 space-y-5">
            <div className="flex items-center justify-between gap-3 border-b border-[var(--bento-border)] pb-3">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[var(--accent-pill-text)]" />
                <h2 className="text-base font-bold text-[var(--bento-text)]">
                  {drawerMode === "journey" ? "Artist Career Map" : "For You"}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setDrawerMode(null)}
                aria-label="Close drawer"
                className="p-2 rounded-xl border border-[var(--bento-border)] text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {drawerMode === "journey" ? (
              <ArtistCareerJourneyView
                journey={careerJourney}
                loading={drawerLoading}
                onNavigateTarget={(sec, sub) => {
                  setDrawerMode(null);
                  handleNavigateTarget(sec, sub);
                }}
              />
            ) : (
              <ArtistPersonalizedFeedView
                feed={feedData}
                loading={drawerLoading}
                selectedCategory={feedCategory}
                includeDismissed={includeDismissed}
                onSelectCategory={(cat) => {
                  setFeedCategory(cat);
                  if (activeWorkspace?.id) void loadFeed(activeWorkspace.id, cat, includeDismissed);
                }}
                onToggleIncludeDismissed={(next) => {
                  setIncludeDismissed(next);
                  if (activeWorkspace?.id) void loadFeed(activeWorkspace.id, feedCategory, next);
                }}
                onOpenItem={handleOpenFeedItem}
                onNavigateProfile={() => {
                  setDrawerMode(null);
                  onNavigateSection("profile");
                }}
                onToggleSaveItem={async (id, saved) => {
                  if (!activeWorkspace?.id) return;
                  await api.experience.toggleSaveFeedItem(activeWorkspace.id, id, saved);
                  setFeedData((prev) =>
                    prev
                      ? {
                          ...prev,
                          items: prev.items.map((it) => (it.id === id ? { ...it, isSaved: saved } : it)),
                        }
                      : prev
                  );
                }}
                onDismissItem={async (id, action = "dismissed") => {
                  if (!activeWorkspace?.id) return;
                  await api.experience.dismissFeedItem(activeWorkspace.id, id, action);
                  await loadFeed(activeWorkspace.id, feedCategory, includeDismissed);
                }}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
export default ArtistHome;
