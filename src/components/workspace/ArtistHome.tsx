import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useWorkspace } from "../../context/WorkspaceContext";
import { useAuth } from "../../context/AuthContext";
import { api } from "../../services/api";
import {
  resolveCanonicalReleaseCover,
} from "../../utils/canonicalCover";
import {
  ArrowRight,
  Calendar,
  Compass,
  Disc3,
  Fingerprint,
  Plus,
  Sparkles,
  X,
} from "lucide-react";

import type {
  ArtistOpportunityItem,
  ArtistReleasePlan,
  Release,
} from "../../types";
import { BrandLogoPreloader } from "../skeletons/ModuleSkeletons";
import { computeFactualReleaseReadiness } from "../../utils/releaseOperations";
import { AttentionBeacon } from "./AttentionBeacon";

type CatalogProductItem = {
  id: string;
  title: string;
  published: boolean;
  accessState?: "locked_admin_approval" | "upgrade_required" | "available";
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

function formatReleaseStageLabel(
  release: Release,
  canonicalCoverUrl?: string,
  normalizedDistStatus?: string,
  hasMainReleaseLink?: boolean
): string {
  if (normalizedDistStatus === "live" && hasMainReleaseLink) return "Live";
  if (release.status === "released") return "Released";
  if (release.status === "postponed") return "Postponed";
  if (normalizedDistStatus === "submitted") return "Submitted";
  if (normalizedDistStatus === "processing") return "Processing";
  if (normalizedDistStatus === "delayed") return "Delayed";
  if (normalizedDistStatus === "rejected") return "Distribution Issue";
  if (release.status === "ready") return "Release Ready";
  if (release.status === "in_production") return "In Production";
  const hasCover = Boolean(canonicalCoverUrl || release.coverUrl || release.coverAssetId);
  const hasAudio = Boolean((release.tracks && release.tracks.length > 0) || release.masterAudioAssetId || release.audioAssetId);
  if (hasCover && hasAudio) {
    return "Upcoming";
  }
  return "Draft";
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
    assets,
    projects,
    creativeRequests,
    artistDNA: contextArtistDNA,
    loadArtistDNA,
    setActiveReleaseId,
    setWorkspaceNavIntent,
    setArtworkLaunchIntent,
  } = useWorkspace();
  const { activeWorkspace, user, openOnboarding, isDemo } = useAuth();

  const [loadedArtistDNA, setLoadedArtistDNA] = useState<any>(null);
  const artistDNA = contextArtistDNA || loadedArtistDNA;

  const [featuredReleaseId, setFeaturedReleaseId] = useState<string>("");
  const [activePlan, setActivePlan] = useState<ArtistReleasePlan | null>(null);
  const [catalogProducts, setCatalogProducts] = useState<CatalogProductItem[]>([]);
  const [opportunities, setOpportunities] = useState<ArtistOpportunityItem[]>([]);
  const [onboardingIncomplete, setOnboardingIncomplete] = useState(false);
  const [careerIntel, setCareerIntel] = useState<any>(null);
  const [careerIntelBusy, setCareerIntelBusy] = useState(false);

  const [initialLoading, setInitialLoading] = useState(true);
  const [featuredCoverError, setFeaturedCoverError] = useState(false);

  const welcomeDismissKey = `kh_welcome_dismissed_${activeWorkspace?.id || "default"}`;
  const [welcomeDismissed, setWelcomeDismissed] = useState<boolean>(() => {
    try {
      return typeof window !== "undefined" && window.sessionStorage.getItem(welcomeDismissKey) === "1";
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      setWelcomeDismissed(
        typeof window !== "undefined" && window.sessionStorage.getItem(welcomeDismissKey) === "1"
      );
    } catch {
      setWelcomeDismissed(false);
    }
  }, [welcomeDismissKey]);

  const dismissWelcomeNote = useCallback(() => {
    setWelcomeDismissed(true);
    try {
      if (typeof window !== "undefined") {
        window.sessionStorage.setItem(welcomeDismissKey, "1");
      }
    } catch {
      // ignore storage errors
    }
  }, [welcomeDismissKey]);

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
      const [dna, catRes, oppRes, lifecycleRes, planRes, careerRes] = await Promise.all([
        loadArtistDNA().catch(() => null),
        api.creativeCatalog.get(activeWorkspace.id).catch(() => null),
        api.opportunities.list(activeWorkspace.id, { type: "all" }).catch(() => null),
        api.lifecycle.getSummary(activeWorkspace.id).catch(() => null),
        currentRelease?.id
          ? api.releases.getPlan(activeWorkspace.id, currentRelease.id).catch(() => null)
          : Promise.resolve(null),
        api.phase3Intelligence.getCareerIntelligence(activeWorkspace.id).catch(() => null),
      ]);

      if (dna) setLoadedArtistDNA(dna);
      setCatalogProducts(
        (catRes?.products || []).filter((p) => p.published !== false) as CatalogProductItem[]
      );
      setOpportunities(
        (oppRes?.opportunities || [])
          .filter((o) => o.status === "published" && o.applicationState?.status !== "archived")
          .slice(0, 1)
      );
      setOnboardingIncomplete(
        !isDemo && Boolean(lifecycleRes?.summary) && !lifecycleRes!.summary.onboarding.completed
      );
      setActivePlan(planRes?.plan || null);
      if (careerRes?.report) setCareerIntel(careerRes.report);
      api.experience.evaluateReturnNudges(activeWorkspace.id).catch(() => null);
    } finally {
      setInitialLoading(false);
    }
  }, [activeWorkspace?.id, currentRelease?.id, isDemo, loadArtistDNA]);

  useEffect(() => {
    void loadHomeData();
  }, [loadHomeData, currentRelease?.updatedAt]);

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
        setWorkspaceNavIntent({
          releaseId: targetReleaseId || currentRelease?.id,
          releaseTab: "creative",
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

  const displayName =
    artistDNA?.stageName?.trim() ||
    artistDNA?.artistName?.trim() ||
    user?.fullName?.trim() ||
    activeWorkspace?.name?.trim() ||
    "Artist";

  const genreLabel = artistDNA?.genre?.trim() || activeWorkspace?.genreOrNiche?.trim() || "";

  const featuredCoverResolution = useMemo(() => {
    if (!currentRelease) return { canonicalUrl: "", sourceLabel: "", revisionProofs: [] };
    const coverJob = activePlan?.activeJobs?.find(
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

  const featuredFactualReadiness = useMemo(() => {
    if (!currentRelease) return null;
    return computeFactualReleaseReadiness(
      { ...currentRelease, coverUrl: featuredCoverResolution.canonicalUrl || currentRelease.coverUrl },
      assets
    );
  }, [currentRelease, featuredCoverResolution.canonicalUrl, assets]);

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
      onClick: () => handleNavigateTarget("releases", "creative", currentRelease.id),
    };
  }, [currentRelease, coverStatus, featuredCoverResolution.canonicalUrl, handleNavigateTarget]);

  return (
    <div className="workspace-page max-w-6xl mx-auto space-y-5">
      {/* 0. SESSION-DISMISSIBLE WELCOME BACK NOTE */}
      {!welcomeDismissed && (
        <section
          aria-label="Welcome back note"
          className="bento-card border-[var(--accent-border)] bg-[var(--bento-card)] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="min-w-0 space-y-1.5">
            <div className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[#FF1E1E]">
              <span>Welcome Back</span>
              <span className="text-[var(--bento-subtle)]">·</span>
              <span className="text-[var(--bento-muted)]">{activeWorkspace?.name || "Artist Home"}</span>
            </div>
            <h2 className="font-['Space_Grotesk'] text-base sm:text-lg font-bold text-[var(--bento-text)] leading-snug">
              Good to see you, {displayName}.{" "}
              <span className="font-normal text-[var(--bento-muted)]">
                {currentRelease
                  ? `${currentRelease.title} is your active focus right now.`
                  : "Set up your Artist DNA and start your first release whenever you're ready."}
              </span>
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                dismissWelcomeNote();
                featuredPrimaryAction.onClick();
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-theme-accent px-3.5 py-2 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
            >
              <span>{currentRelease ? "Continue Release" : "Start Release"}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={dismissWelcomeNote}
              aria-label="Dismiss welcome note"
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-elevated)] hover:text-[var(--bento-text)] px-3 py-2 text-xs font-semibold text-[var(--bento-muted)] cursor-pointer transition-colors"
            >
              <span>Dismiss</span>
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </section>
      )}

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
            {activeReleases.length} active release{activeReleases.length === 1 ? "" : "s"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onboardingIncomplete && (
            <button
              type="button"
              onClick={() => handleNavigateTarget("__open_onboarding__")}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs font-bold text-amber-400 cursor-pointer whitespace-nowrap"
            >
              <AttentionBeacon tone="amber" size="xs" />
              <span>Finish Setup</span>
            </button>
          )}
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

      {/* 1B. NEEDS YOUR ATTENTION (Compact Action Queue — Zero Stat Bloat) */}
      {(() => {
        const attentionItems: Array<{
          key: string;
          label: string;
          meta: string;
          cta: string;
          onClick: () => void;
        }> = [];

        if (artistDNA?.creativeIdentityStatus === "pending_artist_approval") {
          attentionItems.push({
            key: "visual-identity",
            label: "Visual Identity proposal ready for your approval",
            meta: "Waiting on you · Creative Dept",
            cta: "Review",
            onClick: () => handleNavigateTarget("visual-identity"),
          });
        }
        if (currentRelease && coverStatus === "awaiting_review") {
          attentionItems.push({
            key: "cover-review",
            label: `Cover artwork proof awaiting review for ${currentRelease.title}`,
            meta: "Waiting on you · Release",
            cta: "Review",
            onClick: () => handleNavigateTarget("releases", "creative", currentRelease.id),
          });
        }
        const clientReviewRequests = (creativeRequests || []).filter(
          (r: any) => String(r.status || "").toUpperCase() === "CLIENT_REVIEW"
        );
        if (clientReviewRequests.length > 0) {
          attentionItems.push({
            key: "requests-review",
            label: `${clientReviewRequests.length} studio request${clientReviewRequests.length === 1 ? "" : "s"} awaiting your review`,
            meta: "Waiting on you · My Work",
            cta: "Review",
            onClick: () => handleNavigateTarget("review"),
          });
        }
        const reviewProjects = (projects || []).filter(
          (p: any) => String(p.status || "").toLowerCase() === "review"
        );
        if (reviewProjects.length > 0) {
          attentionItems.push({
            key: "projects-review",
            label: `${reviewProjects.length} active project${reviewProjects.length === 1 ? "" : "s"} ready for your feedback`,
            meta: "Waiting on you · My Work",
            cta: "Open",
            onClick: () => handleNavigateTarget("projects"),
          });
        }
        const missingBio = !artistDNA?.bio?.trim();
        const missingGenre = !artistDNA?.genre?.trim();
        if (!isDemo && (missingBio || missingGenre)) {
          attentionItems.push({
            key: "artist-dna",
            label: "Complete your Artist DNA essentials",
            meta: "Unlocks EPKs & Visual Identity development",
            cta: "Complete",
            onClick: () => handleNavigateTarget("profile"),
          });
        }

        if (attentionItems.length === 0) return null;
        return (
          <section
            aria-label="Needs Your Attention"
            className="bento-card p-4 space-y-2.5 border-amber-500/30"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-amber-400">
                <AttentionBeacon tone="amber" size="xs" />
                <span>Needs Your Attention</span>
              </div>
              <span className="font-mono text-[10px] text-[var(--bento-subtle)] tabular-nums">
                {attentionItems.length} item{attentionItems.length === 1 ? "" : "s"}
              </span>
            </div>
            <div className="divide-y divide-[var(--bento-border)]">
              {attentionItems.map((item) => (
                <div
                  key={item.key}
                  className="py-2 first:pt-1 last:pb-0 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-[var(--bento-text)] truncate">
                      {item.label}
                    </div>
                    <div className="text-[11px] text-[var(--bento-muted)]">{item.meta}</div>
                  </div>
                  <button
                    type="button"
                    onClick={item.onClick}
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-elevated)] hover:border-[var(--accent-border)] px-3 py-1.5 text-[11px] font-bold text-[var(--bento-text)] cursor-pointer shrink-0"
                  >
                    <span>{item.cta}</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          </section>
        );
      })()}

      {/* 2. FEATURED RELEASE STAGE (Floating Cover + Rotating Vinyl Lockup) */}
      <section
        aria-label="Featured Release"
        className="bento-card p-4 sm:p-6 lg:p-7"
      >
        {currentRelease ? (
          <div className="grid grid-cols-[132px_minmax(0,1fr)] sm:grid-cols-[204px_minmax(0,1fr)] lg:grid-cols-[236px_minmax(0,1fr)] items-center gap-x-4 gap-y-4 sm:gap-x-7 sm:gap-y-3">
            {/* Left: Cover-and-Vinyl Lockup (Transparent BG, Standout Cover, Rotating Vinyl) */}
            <div className="sm:row-span-2 flex items-center justify-start bg-transparent py-1">
              <div className="relative flex items-center bg-transparent">
                {/* 1:1 Master Cover Jacket */}
                <div className="relative z-10 w-[96px] h-[96px] sm:w-[148px] sm:h-[148px] lg:w-[172px] lg:h-[172px] rounded-xl bg-[var(--bento-elevated)] ring-1 ring-white/15 overflow-hidden shadow-[0_14px_34px_rgba(0,0,0,0.48)] shrink-0">
                  {featuredCoverResolution.canonicalUrl && !featuredCoverError ? (
                    <img
                      src={featuredCoverResolution.canonicalUrl}
                      alt={currentRelease.title}
                      onError={() => setFeaturedCoverError(true)}
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 p-2.5 text-center">
                      <div
                        className="w-9 h-9 sm:w-11 sm:h-11 rounded-full border-2 flex items-center justify-center"
                        style={{ borderColor: "var(--accent-color)" }}
                      >
                        <Disc3 className="w-4 h-4 sm:w-5 sm:h-5 text-[var(--bento-text)]" />
                      </div>
                      <span className="font-mono text-[8px] sm:text-[9px] uppercase tracking-[0.14em] text-[var(--bento-muted)]">
                        {featuredCoverResolution.canonicalUrl ? "Artwork Ready" : "Cover Pending"}
                      </span>
                    </div>
                  )}
                </div>

                {/* Emerging Rotating Vinyl Master Disc */}
                <div
                  aria-hidden="true"
                  className="-ml-[52px] sm:-ml-[80px] lg:-ml-[94px] w-[88px] h-[88px] sm:w-[136px] sm:h-[136px] lg:w-[158px] lg:h-[158px] rounded-full bg-[#121216] border border-white/15 shadow-[0_10px_28px_rgba(0,0,0,0.45)] flex items-center justify-center shrink-0 animate-[spin_9s_linear_infinite]"
                >
                  {/* Conic sheen + concentric vinyl grooves so spin motion reads clearly */}
                  <div
                    className="absolute inset-0 rounded-full pointer-events-none"
                    style={{
                      background:
                        "conic-gradient(from 0deg, rgba(255,255,255,0.16) 0deg, transparent 48deg, rgba(255,255,255,0.03) 120deg, rgba(255,255,255,0.14) 180deg, transparent 235deg, rgba(255,255,255,0.16) 360deg)",
                    }}
                  />
                  <div className="relative w-[82%] h-[82%] rounded-full border border-white/10 flex items-center justify-center">
                    <div className="w-[74%] h-[74%] rounded-full border border-white/10 flex items-center justify-center">
                      <div className="w-[66%] h-[66%] rounded-full border border-white/10 flex items-center justify-center">
                        <div
                          className="relative w-7 h-7 sm:w-10 sm:h-10 lg:w-11 lg:h-11 rounded-full flex items-center justify-center ring-1 ring-black/40"
                          style={{ backgroundColor: "var(--accent-color)" }}
                        >
                          <span className="absolute top-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-white/80" />
                          <div className="w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full bg-[#080808]" />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Right Top: Release Identity & Metadata */}
            <div className="min-w-0 space-y-1.5 sm:space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[10px] sm:text-[11px] uppercase tracking-[0.14em]">
                  <span className="font-bold text-[var(--accent-pill-text)]">
                    {currentRelease.releaseType || "Single"}
                  </span>
                  <span className="text-[var(--bento-subtle)]" aria-hidden="true">·</span>
                  <span className="text-[var(--bento-muted)]">
                    {formatReleaseStageLabel(
                      currentRelease,
                      featuredCoverResolution.canonicalUrl,
                      featuredFactualReadiness?.normalizedDistributionStatus,
                      featuredFactualReadiness?.canonicalLinks.hasMainReleaseLink
                    )}
                  </span>
                  <span className="hidden sm:inline text-[var(--bento-subtle)]" aria-hidden="true">·</span>
                  <span className="hidden sm:inline-flex items-center gap-1 text-[var(--bento-muted)] tabular-nums">
                    <Calendar className="w-3 h-3 shrink-0" />
                    {formatShortDate(currentRelease.releaseDate)}
                  </span>
                </div>

                {activeReleases.length > 1 && (
                  <select
                    aria-label="Select featured release"
                    value={currentRelease.id}
                    onChange={(e) => setFeaturedReleaseId(e.target.value)}
                    className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-input)] px-2.5 py-1 text-[11px] text-[var(--bento-text)] max-w-[160px]"
                  >
                    {activeReleases.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.title}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="space-y-0.5 sm:space-y-1">
                <h2 className="font-['Space_Grotesk'] text-xl sm:text-3xl font-bold text-[var(--bento-text)] tracking-tight leading-tight truncate sm:whitespace-normal [text-wrap:balance]">
                  {currentRelease.title}
                </h2>
                <p className="text-xs sm:text-sm text-[var(--bento-muted)] truncate">
                  {currentRelease.artistName || displayName}
                  {currentRelease.genre ? ` · ${currentRelease.genre}` : ""}
                </p>
                <p className="sm:hidden inline-flex items-center gap-1 font-mono text-[10px] text-[var(--bento-subtle)] tabular-nums pt-0.5">
                  <Calendar className="w-3 h-3 shrink-0" />
                  <span>{formatShortDate(currentRelease.releaseDate)}</span>
                </p>
              </div>
            </div>

            {/* Bottom on Mobile (Full Width), Right Bottom on Desktop: Readiness & Actions */}
            <div className="col-span-2 sm:col-span-1 sm:col-start-2 space-y-3.5 pt-1 sm:pt-0">
              {/* Factual 3-Pillar Release Status (No misleading %) */}
              {featuredFactualReadiness && (
                <div className="grid grid-cols-3 gap-2">
                  {[
                    featuredFactualReadiness.preparation,
                    featuredFactualReadiness.distribution,
                    featuredFactualReadiness.campaign,
                  ].map((pillar) => (
                    <div
                      key={pillar.label}
                      className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)]/60 px-2.5 py-2 min-w-0"
                    >
                      <p className="font-mono text-[8px] sm:text-[9px] uppercase tracking-[0.12em] text-[var(--bento-subtle)] truncate">
                        {pillar.label.replace("Release ", "")}
                      </p>
                      <p
                        className={`mt-0.5 text-[11px] sm:text-xs font-bold truncate ${
                          pillar.tone === "success"
                            ? "text-emerald-400"
                            : pillar.tone === "warning"
                            ? "text-amber-400"
                            : pillar.tone === "danger"
                            ? "text-rose-400"
                            : pillar.tone === "info"
                            ? "text-sky-400"
                            : "text-[var(--bento-text)]"
                        }`}
                      >
                        {pillar.status}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              {/* Balanced Primary & Secondary Actions */}
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={featuredPrimaryAction.onClick}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-theme-accent px-5 py-2.5 min-h-[44px] text-xs font-bold text-white cursor-pointer whitespace-nowrap flex-1 sm:flex-initial"
                >
                  {(coverStatus === "awaiting_review" || !featuredCoverResolution.canonicalUrl) && (
                    <AttentionBeacon tone="amber" size="xs" />
                  )}
                  <span>{featuredPrimaryAction.label}</span>
                  <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                </button>
                <button
                  type="button"
                  onClick={() => handleNavigateTarget("releases")}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] hover:border-[var(--accent-border)] px-4 py-2.5 min-h-[44px] text-xs font-semibold text-[var(--bento-text)] cursor-pointer whitespace-nowrap transition-colors"
                >
                  <span>All Releases ({activeReleases.length})</span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-[116px_minmax(0,1fr)] sm:grid-cols-[180px_minmax(0,1fr)] items-center gap-4 sm:gap-7">
            <div className="flex items-center justify-start bg-transparent">
              <div className="relative flex items-center">
                <div className="relative z-10 w-[84px] h-[84px] sm:w-[126px] sm:h-[126px] rounded-xl border border-dashed border-[var(--bento-border)] bg-[var(--bento-elevated)]/40 flex items-center justify-center shrink-0">
                  <Disc3 className="w-6 h-6 sm:w-8 sm:h-8 text-[var(--bento-muted)]" />
                </div>
                <div
                  aria-hidden="true"
                  className="-ml-[44px] sm:-ml-[68px] w-[76px] h-[76px] sm:w-[116px] sm:h-[116px] rounded-full bg-[#121216] border border-white/15 flex items-center justify-center shrink-0 animate-[spin_9s_linear_infinite]"
                >
                  <div className="w-[74%] h-[74%] rounded-full border border-white/10 flex items-center justify-center">
                    <div
                      className="relative w-6 h-6 sm:w-9 sm:h-9 rounded-full flex items-center justify-center"
                      style={{ backgroundColor: "var(--accent-color)" }}
                    >
                      <span className="absolute top-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-white/80" />
                      <div className="w-2 h-2 rounded-full bg-[#080808]" />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="min-w-0 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <p className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[var(--accent-pill-text)]">
                  Featured Release
                </p>
                <h2 className="font-['Space_Grotesk'] text-lg sm:text-xl font-bold text-[var(--bento-text)]">
                  Prepare Your First Release
                </h2>
                <p className="text-xs text-[var(--bento-muted)] max-w-xl leading-relaxed">
                  Create a single, EP, or album dossier to organize cover artwork, master audio, pre-save links, and distribution readiness.
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleNavigateTarget("releases")}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-theme-accent px-5 py-2.5 min-h-[44px] text-xs font-bold text-white cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-auto"
              >
                <Plus className="w-4 h-4" />
                <span>Create Release</span>
              </button>
            </div>
          </div>
        )}
      </section>

      {/* 3. FOCUSED COMMAND STRIP (Content Engine, Work Desk & Opportunity Highlight) */}
      <section aria-label="Workspace Shortcuts" className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
        {/* Card A: Content Engine (Artist Content Studio — Admin-controlled access) */}
        <div className="bento-card p-3.5 sm:p-5 flex flex-col justify-between gap-3 sm:gap-4 min-w-0">
          <div className="space-y-2 min-w-0">
            <div className="flex items-center gap-2">
              <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-[var(--accent-light)] border border-[var(--accent-border)] text-[var(--accent-pill-text)] flex items-center justify-center shrink-0">
                <Sparkles className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </span>
              <p className="font-mono text-[9px] sm:text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--accent-pill-text)] truncate">
                Content Engine
              </p>
            </div>
            <h2 className="font-['Space_Grotesk'] text-sm sm:text-base font-bold text-[var(--bento-text)] leading-snug">
              Artist Content Studio
            </h2>
            <p className="text-[11px] sm:text-xs text-[var(--bento-muted)] leading-relaxed line-clamp-3 sm:line-clamp-none">
              {catalogProducts.length === 0
                ? "Admin-managed promo collections, visual templates, and release packs."
                : (() => {
                    const unlocked = catalogProducts.filter((p) => (p as any).accessState === "available").length;
                    const upgrade = catalogProducts.filter((p) => (p as any).accessState === "upgrade_required").length;
                    if (unlocked > 0) return `${unlocked} content pack${unlocked === 1 ? "" : "s"} unlocked in your workspace.`;
                    if (upgrade > 0) return `${upgrade} studio pack${upgrade === 1 ? "" : "s"} available on Artist Pro.`;
                    return "Access is enabled by KeedoHub Admin. Preview collections while access is pending.";
                  })()}
            </p>
          </div>
          <button
            type="button"
            onClick={() => handleNavigateTarget("content-studio")}
            className="w-full inline-flex items-center justify-between rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] hover:border-[var(--accent-border)] px-3 py-2 text-[11px] sm:text-xs font-bold text-[var(--bento-text)] cursor-pointer transition-colors"
          >
            <span className="truncate">Open Studio</span>
            <ArrowRight className="w-3.5 h-3.5 shrink-0" />
          </button>
        </div>

        {/* Card B: Work Desk Shortcut */}
        {(() => {
          const openWorkCount =
            (creativeRequests || []).filter(
              (r: any) =>
                !r.releaseId &&
                !(r as any).metadata?.evergreenEngine &&
                !["DELIVERED", "COMPLETED", "CANCELLED"].includes(
                  String(r.lifecycleStatus || r.status || "").toUpperCase()
                )
            ).length +
            (projects || []).filter(
              (p: any) => !p.releaseId && String(p.status || "").toLowerCase() !== "completed"
            ).length;
          return (
            <div className="bento-card p-3.5 sm:p-5 flex flex-col justify-between gap-3 sm:gap-4 min-w-0">
              <div className="space-y-2 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-[var(--accent-light)] border border-[var(--accent-border)] text-[var(--accent-pill-text)] flex items-center justify-center shrink-0">
                    <Disc3 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  </span>
                  <p className="font-mono text-[9px] sm:text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--accent-pill-text)] truncate">
                    My Work
                  </p>
                </div>
                <h2 className="font-['Space_Grotesk'] text-sm sm:text-base font-bold text-[var(--bento-text)] leading-snug">
                  Work Desk
                </h2>
                <p className="text-[11px] sm:text-xs text-[var(--bento-muted)] leading-relaxed line-clamp-3 sm:line-clamp-none">
                  {openWorkCount > 0
                    ? `${openWorkCount} active studio item${openWorkCount === 1 ? "" : "s"} in progress or awaiting review.`
                    : "Track active studio requests, reviews, and delivered files in one place."}
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleNavigateTarget("my-work")}
                className="w-full inline-flex items-center justify-between rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] hover:border-[var(--accent-border)] px-3 py-2 text-[11px] sm:text-xs font-bold text-[var(--bento-text)] cursor-pointer transition-colors"
              >
                <span className="truncate">Open Work Desk</span>
                <ArrowRight className="w-3.5 h-3.5 shrink-0" />
              </button>
            </div>
          );
        })()}

        {/* Card C: Single Relevant Opportunity Highlight */}
        <div className="bento-card p-3.5 sm:p-5 flex flex-col justify-between gap-3 sm:gap-4 min-w-0">
          <div className="space-y-2 min-w-0">
            <div className="flex items-center gap-2">
              <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-[var(--accent-light)] border border-[var(--accent-border)] text-[var(--accent-pill-text)] flex items-center justify-center shrink-0">
                <Compass className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </span>
              <p className="font-mono text-[9px] sm:text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--accent-pill-text)] truncate">
                Opportunities
              </p>
            </div>
            {opportunities[0] ? (
              <>
                <h2 className="font-['Space_Grotesk'] text-sm sm:text-base font-bold text-[var(--bento-text)] line-clamp-2 sm:line-clamp-1">
                  {opportunities[0].title}
                </h2>
                <p className="text-[11px] sm:text-xs text-[var(--bento-muted)] truncate">
                  {opportunities[0].organizer}
                  {opportunities[0].deadline ? ` · Due ${formatShortDate(opportunities[0].deadline)}` : ""}
                </p>
              </>
            ) : (
              <>
                <h2 className="font-['Space_Grotesk'] text-sm sm:text-base font-bold text-[var(--bento-text)]">
                  Opportunities
                </h2>
                <p className="text-[11px] sm:text-xs text-[var(--bento-muted)] leading-relaxed line-clamp-3 sm:line-clamp-none">
                  Browse open showcases, sync briefs, and grant calls.
                </p>
              </>
            )}
          </div>
          <button
            type="button"
            onClick={() => handleNavigateTarget("opportunities")}
            className="w-full inline-flex items-center justify-between rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] hover:border-[var(--accent-border)] px-3 py-2 text-[11px] sm:text-xs font-bold text-[var(--bento-text)] cursor-pointer transition-colors"
          >
            <span className="truncate">Explore Calls</span>
            <ArrowRight className="w-3.5 h-3.5 shrink-0" />
          </button>
        </div>
      </section>

      {/* 4. CAREER INTELLIGENCE BRIEF (Provenanced Diagnostics & Inactive Area Guidance) */}
      {careerIntel && (
        <section aria-label="Career Intelligence" className="bento-card p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[var(--accent-pill-text)]">
                Career Intelligence Brief · Zero Invented Metrics
              </p>
              <p className="text-xs sm:text-sm text-[var(--bento-text)] mt-0.5 leading-relaxed">
                {careerIntel.executiveSummary?.text}
              </p>
            </div>
            <button
              type="button"
              disabled={careerIntelBusy}
              onClick={async () => {
                if (!activeWorkspace?.id) return;
                setCareerIntelBusy(true);
                try {
                  const res = await api.phase3Intelligence.refreshCareerIntelligence(activeWorkspace.id, { useAi: true });
                  if (res?.report) setCareerIntel(res.report);
                  onNotify("Career intelligence refreshed.", "success");
                } catch (err: any) {
                  onNotify(err?.message || "Could not refresh career intelligence.", "error");
                } finally {
                  setCareerIntelBusy(false);
                }
              }}
              className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-3 py-1.5 text-[11px] font-semibold text-[var(--bento-text)] hover:border-[var(--accent-border)] cursor-pointer disabled:opacity-50 shrink-0"
            >
              {careerIntelBusy ? "Refreshing..." : "Refresh Brief"}
            </button>
          </div>

          {Array.isArray(careerIntel.positionSnapshots) && careerIntel.positionSnapshots.length > 0 && (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 text-xs">
              {careerIntel.positionSnapshots.slice(0, 4).map((snap: any) => (
                <div key={snap.id} className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)]/60 p-2.5">
                  <div className="flex items-center justify-between gap-1 text-[9px] font-mono uppercase text-[var(--bento-subtle)]">
                    <span className="truncate">{snap.label}</span>
                    <span className="text-[var(--accent-pill-text)] shrink-0">{snap.provenance}</span>
                  </div>
                  <div className="mt-1 font-semibold text-[var(--bento-text)] truncate">{snap.value}</div>
                </div>
              ))}
            </div>
          )}

          {Array.isArray(careerIntel.inactiveAreas) && careerIntel.inactiveAreas.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-1">
              {careerIntel.inactiveAreas.slice(0, 3).map((area: any) => (
                <button
                  key={area.id}
                  type="button"
                  onClick={() =>
                    handleNavigateTarget(
                      area.recommendedDestination === "Creative Dept"
                        ? "creative-department"
                        : area.recommendedDestination === "Documents"
                        ? "documents"
                        : area.recommendedDestination === "My Work"
                        ? "my-work"
                        : "home"
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/[0.07] px-2.5 py-1.5 text-[11px] font-medium text-amber-200 hover:bg-amber-500/15 cursor-pointer"
                >
                  <span>{area.title}</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Fast Logo Preloader for Cold Hydrate */}
      {initialLoading && !currentRelease && catalogProducts.length === 0 && (
        <BrandLogoPreloader compact label="Loading Artist Home" delayMs={80} />
      )}
    </div>
  );
}
export default ArtistHome;
