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
  MusicIntelligenceHomeCue,
  Release,
} from "../../types";
import { BrandLogoPreloader } from "../skeletons/ModuleSkeletons";
import { computeFactualReleaseReadiness } from "../../utils/releaseOperations";
import { AttentionBeacon } from "./AttentionBeacon";
import { evaluateReleaseCampaignPrerequisites } from "../../utils/releaseCampaignPrerequisites";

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
  const [musicIntelCues, setMusicIntelCues] = useState<MusicIntelligenceHomeCue[]>([]);
  const [onboardingIncomplete, setOnboardingIncomplete] = useState(false);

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
      const [dna, catRes, oppRes, lifecycleRes, planRes, musicIntelRes] = await Promise.all([
        loadArtistDNA().catch(() => null),
        api.creativeCatalog.get(activeWorkspace.id).catch(() => null),
        api.opportunities.list(activeWorkspace.id, { type: "all" }).catch(() => null),
        api.lifecycle.getSummary(activeWorkspace.id).catch(() => null),
        currentRelease?.id
          ? api.releases.getPlan(activeWorkspace.id, currentRelease.id).catch(() => null)
          : Promise.resolve(null),
        api.musicIntelligence.getSummary(activeWorkspace.id).catch(() => null),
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
      setMusicIntelCues(musicIntelRes?.homeCues || []);
      setOnboardingIncomplete(
        !isDemo && Boolean(lifecycleRes?.summary) && !lifecycleRes!.summary.onboarding.completed
      );
      setActivePlan(planRes?.plan || null);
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

  const stripLegacyArtistOsSuffix = (value: string) =>
    value.replace(/['’]s\s+(artist\s+os|workspace)$/i, "").trim();

  const rawDisplayName =
    artistDNA?.stageName?.trim() ||
    artistDNA?.artistName?.trim() ||
    user?.fullName?.trim() ||
    activeWorkspace?.name?.trim() ||
    "Artist";
  const displayName = stripLegacyArtistOsSuffix(rawDisplayName) || "Artist";
  const workspaceEyebrowName =
    stripLegacyArtistOsSuffix(activeWorkspace?.name?.trim() || "") || "Artist Home";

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

  const activeRolloutStepCount = useMemo(() => {
    if (!currentRelease?.campaignPackage?.delivered || !Array.isArray(currentRelease.campaignPackage.deliverables)) {
      return 0;
    }
    return currentRelease.campaignPackage.deliverables.filter(
      (d) => d.artistStatus !== "posted" && d.sequenceState !== "locked"
    ).length;
  }, [currentRelease]);

  return (
    <div className="workspace-page max-w-6xl mx-auto space-y-4 sm:space-y-5">
      {/* 1. UNIFIED ARTIST WORKSPACE MASTHEAD (Eliminates double header stacking & name repetition) */}
      <header className="bento-card p-4 sm:p-6 space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[var(--accent-pill-text)]">
              <span>{workspaceEyebrowName || "Artist Workspace"}</span>
              {genreLabel && (
                <>
                  <span className="text-[var(--bento-subtle)]" aria-hidden="true">·</span>
                  <span className="text-[var(--bento-muted)]">{genreLabel}</span>
                </>
              )}
              <span className="text-[var(--bento-subtle)]" aria-hidden="true">·</span>
              <span className="text-[var(--bento-muted)] tabular-nums">
                {activeReleases.length} active release{activeReleases.length === 1 ? "" : "s"}
              </span>
            </div>
            <h1 className="font-['Space_Grotesk'] text-2xl sm:text-3xl font-bold text-[var(--bento-text)] tracking-tight truncate">
              {displayName}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onboardingIncomplete && (
              <button
                type="button"
                onClick={() => handleNavigateTarget("__open_onboarding__")}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 min-h-[40px] text-xs font-bold text-amber-400 cursor-pointer whitespace-nowrap"
              >
                <AttentionBeacon tone="amber" size="xs" />
                <span>Finish Setup</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => handleNavigateTarget("profile")}
              className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-4 py-2 min-h-[40px] text-xs font-bold text-white cursor-pointer whitespace-nowrap"
            >
              <Fingerprint className="w-3.5 h-3.5 shrink-0" />
              <span>Artist DNA</span>
            </button>
          </div>
        </div>

        {!welcomeDismissed && (
          <div className="pt-2.5 border-t border-[var(--bento-border)] flex items-center justify-between gap-2 text-xs">
            <div className="min-w-0 flex items-center gap-2 text-[var(--bento-muted)]">
              <span className="truncate">
                {currentRelease
                  ? `Focus: ${currentRelease.title}${activeRolloutStepCount > 0 ? ` · ${activeRolloutStepCount} active rollout step${activeRolloutStepCount === 1 ? "" : "s"}` : ""}`
                  : "Set up Artist DNA or launch your first release"}
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {currentRelease && (
                <button
                  type="button"
                  onClick={() => {
                    dismissWelcomeNote();
                    featuredPrimaryAction.onClick();
                  }}
                  className="inline-flex items-center gap-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--accent-pill-text)] hover:underline cursor-pointer whitespace-nowrap"
                >
                  <span>Continue</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              )}
              <button
                type="button"
                onClick={dismissWelcomeNote}
                aria-label="Dismiss welcome note"
                className="p-1 rounded-md text-[var(--bento-subtle)] hover:text-[var(--bento-text)] cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </header>

      {/* 1B. NEEDS YOUR ATTENTION (Live Action Strip — Responsive Grid + Bold Blinking Beacons) */}
      {(() => {
        const attentionItems: Array<{
          key: string;
          label: string;
          meta: string;
          cta: string;
          tone?: "amber" | "red";
          onClick: () => void;
        }> = [];

        if (artistDNA?.creativeIdentityStatus === "pending_artist_approval") {
          attentionItems.push({
            key: "visual-identity",
            label: "Visual Identity proposal ready for approval",
            meta: "Artist DNA",
            cta: "Review",
            tone: "red",
            onClick: () => handleNavigateTarget("visual-identity"),
          });
        }
        if (currentRelease && coverStatus === "awaiting_review") {
          attentionItems.push({
            key: "cover-review",
            label: `Cover artwork proof ready for ${currentRelease.title}`,
            meta: "Release Proof",
            cta: "Review",
            tone: "red",
            onClick: () => handleNavigateTarget("releases", "creative", currentRelease.id),
          });
        }

        // Flag active releases missing mandatory info before Campaign Kit unlocks
        for (const rel of activeReleases) {
          const prereq = evaluateReleaseCampaignPrerequisites(rel);
          if (!prereq.coreReady) {
            attentionItems.push({
              key: `rel-prereq-${rel.id}`,
              label: `Complete ${prereq.coreMissingLabels.join(", ")} for "${rel.title}"`,
              meta: "Blocks Campaign Kit",
              cta: "Finish Info",
              tone: "amber",
              onClick: () => handleNavigateTarget("releases", "creative", rel.id),
            });
          } else if (rel.campaignPackage?.delivered && Array.isArray(rel.campaignPackage?.deliverables)) {
            const unposted = rel.campaignPackage.deliverables.filter(
              (d) => d.artistStatus !== "posted" && d.sequenceState !== "locked"
            );
            if (unposted.length > 0) {
              attentionItems.push({
                key: `rel-post-${rel.id}`,
                label: `"${rel.title}" · ${unposted.length} active step${unposted.length === 1 ? "" : "s"} ready to post`,
                meta: "Campaign Kit · Ready today",
                cta: "Open Kit",
                tone: "amber",
                onClick: () => handleNavigateTarget("releases", "creative", rel.id),
              });
            }
          }
        }

        const clientReviewRequests = (creativeRequests || []).filter(
          (r: any) => String(r.status || "").toUpperCase() === "CLIENT_REVIEW"
        );
        if (clientReviewRequests.length > 0) {
          attentionItems.push({
            key: "requests-review",
            label: `${clientReviewRequests.length} studio request${clientReviewRequests.length === 1 ? "" : "s"} ready for review`,
            meta: "My Work",
            cta: "Review",
            tone: "red",
            onClick: () => handleNavigateTarget("review"),
          });
        }
        const reviewProjects = (projects || []).filter(
          (p: any) => String(p.status || "").toLowerCase() === "review"
        );
        if (reviewProjects.length > 0) {
          attentionItems.push({
            key: "projects-review",
            label: `${reviewProjects.length} active project${reviewProjects.length === 1 ? "" : "s"} ready for feedback`,
            meta: "My Work",
            cta: "Open",
            tone: "amber",
            onClick: () => handleNavigateTarget("projects"),
          });
        }
        const missingBio = !artistDNA?.bio?.trim();
        const missingGenre = !artistDNA?.genre?.trim();
        if (!isDemo && (missingBio || missingGenre)) {
          attentionItems.push({
            key: "artist-dna",
            label: "Complete your Artist DNA essentials",
            meta: "Unlocks EPKs & Visual Identity",
            cta: "Complete",
            tone: "amber",
            onClick: () => handleNavigateTarget("profile"),
          });
        }

        for (const cue of musicIntelCues) {
          attentionItems.push({
            key: cue.id,
            label: cue.title,
            meta: "Music Intelligence",
            cta: cue.targetSection === "profile" ? "Review Profile" : "Check Links",
            tone: cue.tone === "amber" ? "amber" : undefined,
            onClick: () =>
              handleNavigateTarget(
                cue.targetSection === "profile"
                  ? "profile"
                  : cue.targetSection === "opportunities"
                  ? "opportunities"
                  : "releases",
                cue.targetSection === "releases" ? "creative" : undefined,
                cue.releaseId
              ),
          });
        }

        if (attentionItems.length === 0) return null;
        return (
          <section
            aria-label="Needs Your Attention"
            className="bento-card p-3.5 sm:p-4 space-y-2.5 border-amber-500/35 bg-amber-500/[0.03]"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-amber-400">
                <AttentionBeacon tone="amber" size="md" />
                <span>Needs Your Attention</span>
              </div>
              <span className="font-mono text-[10px] font-semibold text-[var(--bento-muted)] tabular-nums">
                {attentionItems.length} live cue{attentionItems.length === 1 ? "" : "s"}
              </span>
            </div>
            <div className={attentionItems.length > 1 ? "grid grid-cols-2 gap-2.5" : "grid grid-cols-1 gap-2"}>
              {attentionItems.map((item, idx) => (
                <div
                  key={item.key}
                  className={`rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)]/70 p-2.5 sm:p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs ${
                    attentionItems.length > 1 && attentionItems.length % 2 === 1 && idx === attentionItems.length - 1
                      ? "col-span-2"
                      : ""
                  }`}
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-[var(--bento-text)] leading-snug line-clamp-2">
                      {item.label}
                    </div>
                    <div className="font-mono text-[10px] text-[var(--bento-muted)] truncate mt-0.5">
                      {item.meta}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={item.onClick}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-amber-500/45 bg-amber-500/12 hover:bg-amber-500/20 px-3 py-1.5 min-h-[34px] text-[11px] font-bold text-[var(--bento-text)] cursor-pointer shrink-0 whitespace-nowrap transition-colors"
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

      {/* 2. FEATURED RELEASE STAGE (Floating Cover + Rotating Vinyl Lockup + Live Pillar Indicators) */}
      <section
        aria-label="Featured Release"
        className="bento-card p-4 sm:p-6 lg:p-7"
      >
        {currentRelease ? (
          <div className="grid grid-cols-[128px_minmax(0,1fr)] sm:grid-cols-[204px_minmax(0,1fr)] lg:grid-cols-[236px_minmax(0,1fr)] items-center gap-x-4 gap-y-4 sm:gap-x-7 sm:gap-y-3">
            {/* Left: Cover-and-Vinyl Lockup */}
            <div className="sm:row-span-2 flex items-center justify-start bg-transparent py-1">
              <div className="relative flex items-center bg-transparent">
                {/* 1:1 Master Cover Jacket */}
                <div className="relative z-10 w-[92px] h-[92px] sm:w-[148px] sm:h-[148px] lg:w-[172px] lg:h-[172px] rounded-xl bg-[var(--bento-elevated)] ring-1 ring-white/15 overflow-hidden shadow-[0_14px_34px_rgba(0,0,0,0.48)] shrink-0">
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
                  className="-ml-[48px] sm:-ml-[80px] lg:-ml-[94px] w-[84px] h-[84px] sm:w-[136px] sm:h-[136px] lg:w-[158px] lg:h-[158px] rounded-full bg-[#121216] border border-white/15 shadow-[0_10px_28px_rgba(0,0,0,0.45)] flex items-center justify-center shrink-0 animate-[spin_9s_linear_infinite]"
                >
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

            {/* Right Top: Release Identity & Live Stage Indicator */}
            <div className="min-w-0 space-y-1.5 sm:space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[10px] sm:text-[11px] uppercase tracking-[0.14em]">
                  <span className="font-bold text-[var(--accent-pill-text)]">
                    {currentRelease.releaseType || "Single"}
                  </span>
                  <span className="text-[var(--bento-subtle)]" aria-hidden="true">·</span>
                  <span className="text-[var(--bento-text)] font-semibold">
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
                  {currentRelease.genre || genreLabel || "Release Focus"}
                  {" · "}
                  <span className="sm:hidden tabular-nums">{formatShortDate(currentRelease.releaseDate)}</span>
                  <span className="hidden sm:inline">
                    {activeRolloutStepCount > 0
                      ? `${activeRolloutStepCount} campaign step${activeRolloutStepCount === 1 ? "" : "s"} active`
                      : currentRelease.campaignPackage?.delivered
                        ? `${currentRelease.campaignPackage.deliverables?.length || 0} campaign assets ready`
                        : "Studio pipeline"}
                  </span>
                </p>
              </div>
            </div>

            {/* Bottom on Mobile (Full Width), Right Bottom on Desktop: Live 3-Signal Strip & Actions */}
            <div className="col-span-2 sm:col-span-1 sm:col-start-2 space-y-3 pt-1 sm:pt-0">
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
                        className={`mt-1 text-[11px] sm:text-xs font-bold truncate ${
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
                <div className="inline-flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[var(--accent-pill-text)]">
                  <AttentionBeacon tone="amber" size="xs" />
                  <span>Featured Release</span>
                </div>
                <h2 className="font-['Space_Grotesk'] text-lg sm:text-xl font-bold text-[var(--bento-text)]">
                  Prepare Your First Release
                </h2>
                <p className="text-xs text-[var(--bento-muted)]">
                  Add cover art, master audio, and release info.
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

      {/* 3. FOCUSED COMMAND STRIP (Artist Presence Studio, Work Desk & Opportunity Highlight) */}
      <section aria-label="Workspace Shortcuts" className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-4">
        {/* Card A: Content Engine (Artist Presence Studio) */}
        {(() => {
          const unlocked = catalogProducts.filter((p) => (p as any).accessState === "available").length;
          const statusLabel = unlocked > 0 ? `${unlocked} pack${unlocked === 1 ? "" : "s"}` : "30-day plan";
          return (
            <button
              type="button"
              onClick={() => handleNavigateTarget("content-studio")}
              className="bento-card p-3.5 sm:p-4 flex flex-col justify-between gap-3 text-left hover:border-[var(--accent-border)] transition-colors cursor-pointer min-w-0 group"
            >
              <div className="flex items-center justify-between gap-2 w-full">
                <span className="w-9 h-9 rounded-xl bg-[var(--accent-light)] border border-[var(--accent-border)] text-[var(--accent-pill-text)] flex items-center justify-center shrink-0">
                  <Sparkles className="w-4 h-4" />
                </span>
                <span className="font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--accent-pill-text)] truncate">
                  {statusLabel}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 w-full min-w-0">
                <h2 className="font-['Space_Grotesk'] text-sm sm:text-base font-bold text-[var(--bento-text)] truncate">
                  Artist Presence Studio
                </h2>
                <ArrowRight className="w-4 h-4 text-[var(--bento-muted)] group-hover:text-[var(--bento-text)] group-hover:translate-x-0.5 transition-all shrink-0" />
              </div>
            </button>
          );
        })()}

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
            <button
              type="button"
              onClick={() => handleNavigateTarget("my-work")}
              className="bento-card p-3.5 sm:p-4 flex flex-col justify-between gap-3 text-left hover:border-[var(--accent-border)] transition-colors cursor-pointer min-w-0 group"
            >
              <div className="flex items-center justify-between gap-2 w-full">
                <span className="w-9 h-9 rounded-xl bg-[var(--accent-light)] border border-[var(--accent-border)] text-[var(--accent-pill-text)] flex items-center justify-center shrink-0">
                  <Disc3 className="w-4 h-4" />
                </span>
                <span className="font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--accent-pill-text)] tabular-nums truncate">
                  {openWorkCount > 0 ? `${openWorkCount} active` : "My Work"}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 w-full min-w-0">
                <h2 className="font-['Space_Grotesk'] text-sm sm:text-base font-bold text-[var(--bento-text)] truncate">
                  Work Desk
                </h2>
                <ArrowRight className="w-4 h-4 text-[var(--bento-muted)] group-hover:text-[var(--bento-text)] group-hover:translate-x-0.5 transition-all shrink-0" />
              </div>
            </button>
          );
        })()}

        {/* Card C: Single Relevant Opportunity Highlight */}
        <button
          type="button"
          aria-label="Opportunity Highlight"
          onClick={() => handleNavigateTarget("opportunities")}
          className="col-span-2 sm:col-span-1 bento-card p-3.5 sm:p-4 flex flex-col justify-between gap-3 text-left hover:border-[var(--accent-border)] transition-colors cursor-pointer min-w-0 group"
        >
          <div className="flex items-center justify-between gap-2 w-full">
            <span className="w-9 h-9 rounded-xl bg-[var(--accent-light)] border border-[var(--accent-border)] text-[var(--accent-pill-text)] flex items-center justify-center shrink-0">
              <Compass className="w-4 h-4" />
            </span>
            <span className="font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--accent-pill-text)] truncate">
              {opportunities[0]
                ? opportunities[0].deadline
                  ? `Due ${formatShortDate(opportunities[0].deadline)}`
                  : opportunities[0].organizer
                : "Opportunities"}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 w-full min-w-0">
            <h2 className="font-['Space_Grotesk'] text-sm sm:text-base font-bold text-[var(--bento-text)] truncate">
              {opportunities[0] ? opportunities[0].title : "Open Calls"}
            </h2>
            <ArrowRight className="w-4 h-4 text-[var(--bento-muted)] group-hover:text-[var(--bento-text)] group-hover:translate-x-0.5 transition-all shrink-0" />
          </div>
        </button>
      </section>

      {/* Fast Logo Preloader for Cold Hydrate */}
      {initialLoading && !currentRelease && catalogProducts.length === 0 && (
        <BrandLogoPreloader compact label="Loading Artist Home" delayMs={80} />
      )}
    </div>
  );
}
export default ArtistHome;
