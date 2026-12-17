import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useWorkspace } from "../../context/WorkspaceContext";
import { useAuth } from "../../context/AuthContext";
import { api } from "../../services/api";
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Disc3,
  FileCheck2,
  Fingerprint,
  Lock,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Unlock,
  X,
} from "lucide-react";

import type {
  ArtistCareerJourney,
  ArtistFeedCategory,
  ArtistFeedItem,
  ArtistFeedResponse,
  ArtistGrowthIntelligence,
  ArtistNextAction,
  ArtistReleasePlan,
  ContextualGuidanceItem,
  LifecycleWorkspaceSummary,
  NotificationItem,
} from "../../types";
import { ArtistCareerJourneyView } from "./ArtistCareerJourneyView";
import { ArtistPersonalizedFeedView } from "./ArtistPersonalizedFeedView";

type CommandCenterTab = "overview" | "journey" | "feed";

type PrimaryNextStepResolution =
  | {
      kind: "next_action";
      action: ArtistNextAction;
      eyebrow: string;
      title: string;
      reason: string;
      dependencyNote?: string;
      statusLabel: string;
      ctaLabel: string;
      canComplete: boolean;
      isUrgent: boolean;
    }
  | {
      kind: "onboarding";
      eyebrow: string;
      title: string;
      reason: string;
      statusLabel: string;
      ctaLabel: string;
      isUrgent: boolean;
    }
  | {
      kind: "guidance";
      guidance: ContextualGuidanceItem;
      eyebrow: string;
      title: string;
      reason: string;
      statusLabel: string;
      ctaLabel: string;
      isUrgent: boolean;
    }
  | {
      kind: "journey_focus";
      eyebrow: string;
      title: string;
      reason: string;
      statusLabel: string;
      ctaLabel: string;
      targetSection: string;
      targetSubTab?: string;
      isUrgent: boolean;
    };

interface UpdateFeedRow {
  id: string;
  kind: "notification" | "review" | "clarification" | "production" | "deliverable" | "project";
  categoryLabel: string;
  title: string;
  detail: string;
  statusLabel: string;
  timestamp?: string;
  ctaLabel: string;
  onAction: () => void;
  notificationId?: string;
  isUrgent?: boolean;
}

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

function formatRelativeTime(raw?: string): string {
  if (!raw) return "";
  const ms = Date.parse(raw);
  if (Number.isNaN(ms)) return "";
  const diffHours = Math.floor((Date.now() - ms) / 3600000);
  if (diffHours < 1) return "Just now";
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 30) return `${diffDays}d ago`;
  return formatShortDate(raw);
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
    creativeRequests,
    notifications,
    artistDNA: contextArtistDNA,
    markNotificationAsRead,
    loadArtistDNA,
    setActiveReleaseId,
    setWorkspaceNavIntent,
    setArtworkLaunchIntent,
  } = useWorkspace();
  const { activeWorkspace, user, openOnboarding, isDemo } = useAuth();

  const [homeTab, setHomeTab] = useState<CommandCenterTab>("overview");
  const [loadedArtistDNA, setLoadedArtistDNA] = useState<any>(null);
  const artistDNA = contextArtistDNA || loadedArtistDNA;
  const [activePlan, setActivePlan] = useState<ArtistReleasePlan | null>(null);
  const [lifecycleSummary, setLifecycleSummary] = useState<LifecycleWorkspaceSummary | null>(null);
  const [growthIntelligence, setGrowthIntelligence] = useState<ArtistGrowthIntelligence | null>(null);
  const [careerJourney, setCareerJourney] = useState<ArtistCareerJourney | null>(null);
  const [feedData, setFeedData] = useState<ArtistFeedResponse | null>(null);
  const [feedCategory, setFeedCategory] = useState<ArtistFeedCategory | "all">("all");
  const [includeDismissed, setIncludeDismissed] = useState(false);

  const [initialLoading, setInitialLoading] = useState(true);
  const [secondaryLoading, setSecondaryLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [actionUpdatingId, setActionUpdatingId] = useState<string | null>(null);
  const [snoozeMenuOpen, setSnoozeMenuOpen] = useState(false);
  const [customSnoozeDate, setCustomSnoozeDate] = useState("");
  const [showManagedActions, setShowManagedActions] = useState(false);

  const activeReleases = useMemo(
    () => releases.filter((r) => r.status !== "cancelled" && r.status !== "archived"),
    [releases]
  );
  const currentRelease = activeReleases[0] || null;

  const loadOverviewData = useCallback(async () => {
    if (!activeWorkspace?.id) return;
    setInitialLoading(true);
    setLoadError(null);
    try {
      const [dna, lifecycleRes, intelRes, journeyRes, planRes] = await Promise.all([
        loadArtistDNA().catch(() => null),
        api.lifecycle.getSummary(activeWorkspace.id).catch(() => null),
        api.growth.getIntelligence(activeWorkspace.id).catch(() => null),
        api.experience.getCareerJourney(activeWorkspace.id).catch(() => null),
        currentRelease?.id
          ? api.releases.getPlan(activeWorkspace.id, currentRelease.id).catch(() => null)
          : Promise.resolve(null),
      ]);

      if (dna) setLoadedArtistDNA(dna);
      setLifecycleSummary(lifecycleRes?.summary || null);
      setGrowthIntelligence(intelRes?.intelligence || null);
      setCareerJourney(journeyRes?.journey || null);
      setActivePlan(planRes?.plan || null);

      if (!lifecycleRes && !intelRes && !journeyRes) {
        setLoadError("Could not load workspace updates right now.");
      }

      // Idempotent contextual return check (never duplicates unread notifications)
      api.experience.evaluateReturnNudges(activeWorkspace.id).catch(() => null);
    } catch (err: any) {
      setLoadError(err?.message || "Could not load workspace updates right now.");
    } finally {
      setInitialLoading(false);
    }
  }, [activeWorkspace?.id, currentRelease?.id, loadArtistDNA]);

  useEffect(() => {
    void loadOverviewData();
  }, [loadOverviewData, currentRelease?.updatedAt]);

  const refreshIntelligence = useCallback(async () => {
    if (!activeWorkspace?.id) return;
    try {
      const [intelRes, journeyRes, lifecycleRes] = await Promise.all([
        api.growth.getIntelligence(activeWorkspace.id).catch(() => null),
        api.experience.getCareerJourney(activeWorkspace.id).catch(() => null),
        api.lifecycle.getSummary(activeWorkspace.id).catch(() => null),
      ]);
      if (intelRes?.intelligence) setGrowthIntelligence(intelRes.intelligence);
      if (journeyRes?.journey) setCareerJourney(journeyRes.journey);
      if (lifecycleRes?.summary) setLifecycleSummary(lifecycleRes.summary);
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
      setSecondaryLoading(true);
      try {
        const res = await api.experience.getFeed(workspaceId, {
          category,
          includeDismissed: showDismissed,
        });
        setFeedData(res.feed);
      } catch {
        // non-blocking
      } finally {
        setSecondaryLoading(false);
      }
    },
    [feedCategory, includeDismissed]
  );

  useEffect(() => {
    if (homeTab === "feed" && activeWorkspace?.id && !feedData) {
      void loadFeed(activeWorkspace.id, feedCategory, includeDismissed);
    }
  }, [homeTab, activeWorkspace?.id, feedData, feedCategory, includeDismissed, loadFeed]);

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

      if (targetSection === "home") {
        if (targetSubTab === "journey" || targetSubTab === "feed" || targetSubTab === "overview") {
          setHomeTab(targetSubTab);
        }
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
      setSnoozeMenuOpen(false);
      setCustomSnoozeDate("");
      if (payload.action === "complete") {
        onNotify("Action completed and milestone updated.", "success");
        void refreshIntelligence();
      } else if (payload.action === "snooze") {
        const untilLabel = res.state?.snoozedUntil ? ` until ${res.state.snoozedUntil}` : "";
        onNotify(`Action snoozed${untilLabel}.`, "info");
      } else if (payload.action === "dismiss") {
        onNotify("Action dismissed.", "info");
      } else {
        onNotify("Action restored.", "success");
        void refreshIntelligence();
      }
    } catch (err: any) {
      onNotify(err?.message || "Could not update action state", "error");
    } finally {
      setActionUpdatingId(null);
    }
  };

  const handleDismissGuidance = async (
    guidanceId: string,
    action: "dismissed" | "snoozed",
    snoozeDays?: number
  ) => {
    if (!activeWorkspace?.id) return;
    setActionUpdatingId(guidanceId);
    try {
      const res = await api.lifecycle.dismissGuidance(activeWorkspace.id, guidanceId, {
        action,
        snoozeDays,
      });
      if (res.summary) setLifecycleSummary(res.summary);
      onNotify(action === "snoozed" ? "Step snoozed for 7 days." : "Step dismissed.", "info");
    } catch {
      onNotify("Could not update step right now.", "error");
    } finally {
      setActionUpdatingId(null);
    }
  };

  // --- A. Artist Identity & Contextual Welcome ---
  const displayName =
    artistDNA?.stageName?.trim() ||
    artistDNA?.artistName?.trim() ||
    user?.fullName?.trim() ||
    activeWorkspace?.name?.trim() ||
    "Artist";

  const showIncompleteOnboarding =
    !isDemo &&
    Boolean(lifecycleSummary) &&
    !lifecycleSummary!.onboarding.completed;

  const urgentCustomerAction = useMemo(() => {
    if (!growthIntelligence?.nextActions.length) return null;
    return (
      growthIntelligence.nextActions.find(
        (a) =>
          a.id === "na_pending_studio_review" ||
          a.id.startsWith("na_clarify_brief_")
      ) || null
    );
  }, [growthIntelligence]);

  // --- B. Single Authoritative Primary Next Step ---
  const primaryNextStep: PrimaryNextStepResolution | null = useMemo(() => {
    // 1. Blocking studio review or brief clarification where the artist holds the next turn
    if (urgentCustomerAction) {
      const isReview = urgentCustomerAction.id === "na_pending_studio_review";
      const gatedByCover =
        isReview && activePlan && activePlan.coverMilestone.status === "awaiting_review";
      return {
        kind: "next_action",
        action: urgentCustomerAction,
        eyebrow: "Waiting On You",
        title: urgentCustomerAction.title,
        reason: urgentCustomerAction.reason,
        dependencyNote: gatedByCover
          ? "Rollout kits remain locked until this cover proof is approved."
          : undefined,
        statusLabel: isReview ? "Ready for approval" : "Clarification needed",
        ctaLabel: urgentCustomerAction.actionLabel,
        canComplete: Boolean(urgentCustomerAction.canComplete),
        isUrgent: true,
      };
    }

    // 2. Incomplete workspace setup for registered (non-demo) artists
    const onboardingGuidanceDismissed =
      lifecycleSummary &&
      !lifecycleSummary.guidance.some((g) => g.id === "guidance_resume_onboarding");

    if (showIncompleteOnboarding && lifecycleSummary && !onboardingGuidanceDismissed) {
      const missingText =
        lifecycleSummary.onboarding.missingEssentialFields.length > 0
          ? `Remaining: ${lifecycleSummary.onboarding.missingEssentialFields.slice(0, 3).join(", ")}.`
          : "Add your sound, visual direction, and release focus so briefs and guidance stay tailored.";
      return {
        kind: "onboarding",
        eyebrow: "Workspace Setup",
        title: lifecycleSummary.onboarding.skipped
          ? "Finish your Creative OS setup"
          : "Complete your Artist onboarding",
        reason: missingText,
        statusLabel: `Step ${lifecycleSummary.onboarding.currentStep}/4 · ${lifecycleSummary.onboarding.completenessPct}% complete`,
        ctaLabel: "Resume Setup",
        isUrgent: false,
      };
    }

    // 3. Highest-priority active growth/release action
    const topAction = growthIntelligence?.nextActions[0];
    if (topAction) {
      let dependencyNote: string | undefined;
      if (
        topAction.id.startsWith("na_release_missing_cover_") &&
        activePlan &&
        !activePlan.coverMilestone.coverUnlocked
      ) {
        dependencyNote =
          "Announcement, teaser, and release-day rollout deliverables unlock after cover artwork is attached.";
      }
      return {
        kind: "next_action",
        action: topAction,
        eyebrow:
          topAction.priority === "urgent"
            ? "Priority Action"
            : topAction.priority === "high"
            ? "Recommended Next Step"
            : "Next Step",
        title: topAction.title,
        reason: topAction.reason,
        dependencyNote,
        statusLabel: `${topAction.category.charAt(0).toUpperCase()}${topAction.category.slice(1)} · ${topAction.priority}`,
        ctaLabel: topAction.actionLabel,
        canComplete: Boolean(topAction.canComplete),
        isUrgent: topAction.priority === "urgent",
      };
    }

    // 4. Fallback to lifecycle contextual guidance (only if active & non-dismissed)
    const topGuidance = lifecycleSummary?.guidance[0];
    if (topGuidance) {
      return {
        kind: "guidance",
        guidance: topGuidance,
        eyebrow: "Suggested Next Step",
        title: topGuidance.title,
        reason: topGuidance.summary,
        statusLabel: topGuidance.badge || "Workspace",
        ctaLabel: topGuidance.ctaLabel,
        isUrgent: topGuidance.category === "review",
      };
    }

    // 5. Fallback to Career Journey focus only if user has no snoozed/dismissed queue hiding actions
    const managedCount =
      (growthIntelligence?.managedActions?.snoozed.length ?? 0) +
      (growthIntelligence?.managedActions?.dismissed.length ?? 0);
    if (careerJourney && managedCount === 0) {
      return {
        kind: "journey_focus",
        eyebrow: "Career Focus",
        title: careerJourney.currentFocus.title,
        reason: careerJourney.currentFocus.reason,
        statusLabel: `${careerJourney.completedDimensions}/${careerJourney.totalDimensions} pillars`,
        ctaLabel: careerJourney.currentFocus.actionLabel,
        targetSection: careerJourney.currentFocus.targetSection,
        targetSubTab: careerJourney.currentFocus.targetSubTab,
        isUrgent: false,
      };
    }

    return null;
  }, [
    urgentCustomerAction,
    activePlan,
    lifecycleSummary,
    showIncompleteOnboarding,
    growthIntelligence,
    careerJourney,
  ]);

  const welcomeSubtitle = useMemo(() => {
    if (lifecycleSummary?.lifecycle.state === "awaiting_customer_action") {
      return "Studio feedback or approval is waiting on you before production continues.";
    }
    if (currentRelease && activePlan) {
      if (activePlan.coverMilestone.status === "awaiting_review") {
        return `Your cover proof for "${currentRelease.title}" is ready to review.`;
      }
      if (
        ["requested", "in_production", "revision_requested"].includes(
          activePlan.coverMilestone.status
        )
      ) {
        return `Active cycle: "${currentRelease.title}" — ${activePlan.coverMilestone.label.toLowerCase()}.`;
      }
      return `Active cycle: "${currentRelease.title}" (${formatShortDate(currentRelease.releaseDate)}).`;
    }
    if (currentRelease) {
      return `Focused on "${currentRelease.title}" — keep release assets and milestones moving.`;
    }
    if (showIncompleteOnboarding) {
      return "Finish calibrating your Artist DNA so creative briefs and release plans adapt automatically.";
    }
    return "Track your active release, focus on the right next move, and catch studio updates.";
  }, [lifecycleSummary?.lifecycle.state, currentRelease, activePlan, showIncompleteOnboarding]);

  // --- C. Active Release Progress & Next Release Action ---
  const activeReleaseConn = useMemo(() => {
    if (!currentRelease || !growthIntelligence) return null;
    return (
      growthIntelligence.releaseConnections.find((rc) => rc.releaseId === currentRelease.id) || null
    );
  }, [currentRelease, growthIntelligence]);

  const releaseProgressSummary = useMemo(() => {
    if (!currentRelease) return null;
    const checklist = activeReleaseConn?.preLaunchChecklist || [];
    const checklistDone = checklist.filter((i) => i.done).length;
    const checklistTotal = checklist.length;
    const pct =
      checklistTotal > 0
        ? Math.round((checklistDone / checklistTotal) * 100)
        : activePlan && activePlan.stats.total > 0
        ? Math.round(
            ((activePlan.stats.approved + activePlan.stats.delivered) / activePlan.stats.total) * 100
          )
        : 0;

    const coverStatus = activePlan?.coverMilestone.status;
    const coverUnlocked = activePlan?.coverMilestone.coverUnlocked ?? Boolean(currentRelease.coverUrl);

    let nextReleaseAction: { label: string; onClick: () => void };
    if (coverStatus === "awaiting_review") {
      nextReleaseAction = {
        label: "Review Cover Proof",
        onClick: () => handleNavigateTarget("review", undefined, currentRelease.id),
      };
    } else if (coverStatus === "not_requested" && !currentRelease.coverUrl) {
      nextReleaseAction = {
        label: "Develop Cover Artwork",
        onClick: () => handleNavigateTarget("artwork", undefined, currentRelease.id),
      };
    } else {
      nextReleaseAction = {
        label: "Open Launch Room",
        onClick: () => handleNavigateTarget("releases", "overview", currentRelease.id),
      };
    }

    return {
      checklistDone,
      checklistTotal,
      pct,
      coverUnlocked,
      coverLabel: activePlan?.coverMilestone.label || (currentRelease.coverUrl ? "Cover Attached" : "Cover Pending"),
      gateNote:
        activePlan && !activePlan.coverMilestone.coverUnlocked
          ? coverStatus === "awaiting_review"
            ? "Approve your cover proof to unlock downstream announcement and promo kits."
            : coverStatus === "in_production" || coverStatus === "requested" || coverStatus === "revision_requested"
            ? "Downstream rollout kits unlock automatically once Studio cover artwork is approved."
            : "Attach or commission cover artwork first to unlock downstream rollout deliverables."
          : activePlan && activePlan.stats.total > 0
          ? `Rollout unlocked · ${activePlan.stats.delivered + activePlan.stats.approved} of ${activePlan.stats.total} studio deliverable${activePlan.stats.total === 1 ? "" : "s"} approved/delivered`
          : null,
      nextReleaseAction,
    };
  }, [currentRelease, activeReleaseConn, activePlan, handleNavigateTarget]);

  // --- D. Important Updates (Deduplicated against Area B Primary Next Step) ---
  const importantUpdates: UpdateFeedRow[] = useMemo(() => {
    const rows: UpdateFeedRow[] = [];
    const primaryActionId =
      primaryNextStep?.kind === "next_action" ? primaryNextStep.action.id : null;

    // 1. Studio requests awaiting review, clarification, revision, or in production
    const openRequests = creativeRequests.filter(
      (r) => !["completed", "cancelled", "delivered"].includes(String(r.status || "").toLowerCase())
    );

    for (const req of openRequests) {
      const lifecycleStatus = String(req.lifecycleStatus || req.status || "").toUpperCase();
      const title = req.title || req.serviceName || "Creative Request";

      if (lifecycleStatus === "CLARIFICATION_REQUESTED") {
        // Deduplicate if Primary Next Step is already this exact clarification
        if (primaryActionId === `na_clarify_brief_${req.id}`) continue;
        rows.push({
          id: `req_clarify_${req.id}`,
          kind: "clarification",
          categoryLabel: "Clarification Needed",
          title,
          detail:
            (req as any).briefReadiness?.missingNotes ||
            "Studio producers asked for clarification before moving into production.",
          statusLabel: "Waiting on you",
          timestamp: req.updatedAt || req.createdAt,
          ctaLabel: "Reply",
          isUrgent: true,
          onAction: () => handleNavigateTarget("requests", undefined, req.releaseId),
        });
        continue;
      }

      if (["CLIENT_REVIEW", "IN_REVIEW", "AWAITING_REVIEW"].includes(lifecycleStatus)) {
        if (primaryActionId === "na_pending_studio_review") continue;
        rows.push({
          id: `req_review_${req.id}`,
          kind: "review",
          categoryLabel: "Studio Review",
          title,
          detail: "Proof is ready for your sign-off or revision notes.",
          statusLabel: "Ready for review",
          timestamp: req.updatedAt || req.createdAt,
          ctaLabel: "Review",
          isUrgent: true,
          onAction: () => handleNavigateTarget("review", undefined, req.releaseId),
        });
        continue;
      }

      if (lifecycleStatus === "REVISION_REQUESTED") {
        rows.push({
          id: `req_rev_${req.id}`,
          kind: "production",
          categoryLabel: "Studio Production",
          title,
          detail: "Studio is refining this deliverable based on your revision feedback.",
          statusLabel: "In revision",
          timestamp: req.updatedAt || req.createdAt,
          ctaLabel: "View",
          onAction: () => handleNavigateTarget("requests", undefined, req.releaseId),
        });
        continue;
      }

      rows.push({
        id: `req_prod_${req.id}`,
        kind: "production",
        categoryLabel: "Studio Request",
        title,
        detail: `${req.serviceName || "Creative production"} is queued or in progress with KeedoHub Studio.`,
        statusLabel: lifecycleStatus.replace(/_/g, " ").toLowerCase(),
        timestamp: req.updatedAt || req.createdAt,
        ctaLabel: "Open",
        onAction: () => handleNavigateTarget("requests", undefined, req.releaseId),
      });
    }

    // 2. Unread workspace notifications (avoiding redundant generic review/clarification dupes)
    const unreadNotifs = (notifications || []).filter((n: NotificationItem) => !n.read && !n.resolved);
    for (const notif of unreadNotifs) {
      const eventType = String(notif.eventType || "").toLowerCase();
      if (
        primaryActionId === "na_pending_studio_review" &&
        (eventType.includes("review_ready") || eventType.includes("client_review"))
      ) {
        continue;
      }
      if (
        primaryActionId?.startsWith("na_clarify_brief_") &&
        eventType.includes("clarification")
      ) {
        continue;
      }
      rows.push({
        id: `notif_${notif.id}`,
        kind: "notification",
        categoryLabel: notif.category ? String(notif.category).replace(/_/g, " ") : "Notification",
        title: notif.title,
        detail: notif.message,
        statusLabel: notif.type === "critical" || notif.type === "warning" ? "Attention" : "New",
        timestamp: notif.createdAt,
        ctaLabel: notif.actionLabel || "Open",
        notificationId: notif.id,
        isUrgent: notif.type === "critical" || notif.type === "warning",
        onAction: () => {
          void markNotificationAsRead(notif.id);
          handleNavigateTarget(String(notif.actionTab || "requests"), undefined, notif.entityId);
        },
      });
    }

    // 3. Newly delivered studio assets/documents
    for (const deliv of (lifecycleSummary?.recentDeliverables || []).slice(0, 2)) {
      rows.push({
        id: `deliv_${deliv.id}`,
        kind: "deliverable",
        categoryLabel: deliv.kind === "document" ? "Document Ready" : "Studio Delivery",
        title: deliv.title,
        detail: deliv.format
          ? `${deliv.format.toUpperCase()} · Ready in your workspace library.`
          : "Ready in your workspace library.",
        statusLabel: "Delivered",
        timestamp: deliv.createdAt,
        ctaLabel: deliv.kind === "document" ? "Documents" : "Library",
        onAction: () => onNavigateSection(deliv.targetSection || "library"),
      });
    }

    // 4. Active projects with open tasks (only if list still has space)
    for (const proj of projects.filter((p) => p.status !== "completed").slice(0, 2)) {
      const total = proj.tasks?.length || 0;
      const done = proj.tasks?.filter((t) => t.completed).length || 0;
      if (total > 0 && done >= total) continue;
      rows.push({
        id: `proj_${proj.id}`,
        kind: "project",
        categoryLabel: "Project",
        title: proj.name || proj.title || "Active Project",
        detail: total > 0 ? `${done} of ${total} tasks completed.` : "Active project in My Work.",
        statusLabel: proj.deadline ? `Due ${formatShortDate(proj.deadline)}` : "In progress",
        timestamp: proj.updatedAt || proj.createdAt,
        ctaLabel: "Open",
        onAction: () => onNavigateSection("projects"),
      });
    }

    return rows.slice(0, 5);
  }, [
    primaryNextStep,
    creativeRequests,
    notifications,
    lifecycleSummary?.recentDeliverables,
    projects,
    handleNavigateTarget,
    markNotificationAsRead,
    onNavigateSection,
  ]);

  const managedSnoozed = growthIntelligence?.managedActions?.snoozed || [];
  const managedDismissed = growthIntelligence?.managedActions?.dismissed || [];
  const managedCount = managedSnoozed.length + managedDismissed.length;
  const minCustomSnoozeDate = new Date(Date.now() + 86400000).toISOString().slice(0, 10);

  return (
    <div className="workspace-page space-y-6 max-w-4xl mx-auto">
      {/* A. Clean Personal Welcome Area + Quiet Sub-view Tabs */}
      <header className="flex flex-col gap-4 border-b border-[var(--bento-border)] pb-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <h1 className="text-2xl sm:text-3xl font-bold text-[var(--bento-text)] tracking-tight">
              Welcome back, {displayName}
            </h1>
            <p className="text-sm text-[var(--bento-muted)] leading-relaxed max-w-2xl">
              {welcomeSubtitle}
            </p>
          </div>

          <button
            type="button"
            onClick={() => onNavigateSection("profile")}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--bento-muted)] hover:text-[var(--bento-text)] transition-colors cursor-pointer shrink-0 min-h-[36px] self-start sm:self-auto"
          >
            <Fingerprint className="w-3.5 h-3.5 text-[var(--accent-pill-text)]" />
            <span>Artist DNA</span>
          </button>
        </div>

        {/* Preserved Home Sub-Views (keeps 5 top-level sidebar destinations clean) */}
        <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Home Views">
          <button
            type="button"
            role="tab"
            aria-selected={homeTab === "overview"}
            onClick={() => setHomeTab("overview")}
            className={`px-3.5 py-2 rounded-md text-xs font-bold transition-colors cursor-pointer min-h-[40px] ${
              homeTab === "overview"
                ? "bg-theme-accent text-white"
                : "border border-[var(--bento-border)] bg-[var(--bento-card)] text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
            }`}
          >
            Home
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={homeTab === "journey"}
            onClick={() => setHomeTab("journey")}
            className={`px-3.5 py-2 rounded-md text-xs font-bold transition-colors cursor-pointer min-h-[40px] tabular-nums ${
              homeTab === "journey"
                ? "bg-theme-accent text-white"
                : "border border-[var(--bento-border)] bg-[var(--bento-card)] text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
            }`}
          >
            Career Map{" "}
            {growthIntelligence
              ? `(${growthIntelligence.careerMap.summary.completedMilestones}/${growthIntelligence.careerMap.summary.totalMilestones})`
              : ""}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={homeTab === "feed"}
            onClick={() => setHomeTab("feed")}
            className={`px-3.5 py-2 rounded-md text-xs font-bold transition-colors cursor-pointer min-h-[40px] tabular-nums ${
              homeTab === "feed"
                ? "bg-theme-accent text-white"
                : "border border-[var(--bento-border)] bg-[var(--bento-card)] text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
            }`}
          >
            For You {feedData ? `(${feedData.categoryCounts.all})` : ""}
          </button>
        </div>
      </header>

      {homeTab === "journey" && (
        <ArtistCareerJourneyView
          journey={careerJourney}
          loading={initialLoading}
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
          loading={secondaryLoading && !feedData}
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
        <div className="space-y-6">
          {loadError && !growthIntelligence && !lifecycleSummary && (
            <div
              role="alert"
              className="rounded-lg border border-rose-500/40 bg-[var(--bento-card)] p-4 flex items-center justify-between gap-3"
            >
              <p className="text-xs text-[var(--bento-text)]">{loadError}</p>
              <button
                type="button"
                onClick={() => void loadOverviewData()}
                className="inline-flex items-center gap-1.5 rounded-md border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3 py-1.5 text-xs font-bold text-[var(--bento-text)] cursor-pointer min-h-[36px]"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Retry</span>
              </button>
            </div>
          )}

          {/* B. One Primary Next Step */}
          <section
            aria-label="Primary Next Step"
            className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 sm:p-6 space-y-4"
          >
            {initialLoading && !growthIntelligence && !lifecycleSummary ? (
              <div className="space-y-3 animate-pulse">
                <div className="h-3 w-28 rounded bg-[var(--bento-border)]" />
                <div className="h-6 w-2/3 rounded bg-[var(--bento-border)]" />
                <div className="h-4 w-full rounded bg-[var(--bento-border)]" />
                <div className="h-10 w-40 rounded bg-[var(--bento-border)]" />
              </div>
            ) : primaryNextStep ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] font-bold uppercase tracking-wider">
                    <span
                      className={`inline-flex items-center gap-1.5 ${
                        primaryNextStep.isUrgent
                          ? "text-amber-500"
                          : "text-[var(--accent-pill-text)]"
                      }`}
                    >
                      {primaryNextStep.isUrgent ? (
                        <AlertTriangle className="w-3.5 h-3.5" />
                      ) : (
                        <ShieldCheck className="w-3.5 h-3.5" />
                      )}
                      <span>{primaryNextStep.eyebrow}</span>
                    </span>
                    <span className="text-[var(--bento-subtle)]">·</span>
                    <span className="text-[var(--bento-muted)] font-medium">
                      {primaryNextStep.statusLabel}
                    </span>
                  </div>

                  {managedCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowManagedActions((prev) => !prev)}
                      className="text-[11px] font-semibold text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer tabular-nums"
                    >
                      {showManagedActions
                        ? "Hide postponed"
                        : `Snoozed / dismissed (${managedCount})`}
                    </button>
                  )}
                </div>

                <div className="space-y-1.5">
                  <h2 className="text-lg sm:text-xl font-bold text-[var(--bento-text)] tracking-tight">
                    {primaryNextStep.title}
                  </h2>
                  <p className="text-sm text-[var(--bento-muted)] leading-relaxed max-w-2xl">
                    {primaryNextStep.reason}
                  </p>
                  {primaryNextStep.kind === "next_action" && primaryNextStep.dependencyNote && (
                    <p className="text-xs text-amber-600 dark:text-amber-400 flex items-center gap-1.5 pt-0.5">
                      <Lock className="w-3.5 h-3.5 shrink-0" />
                      <span>{primaryNextStep.dependencyNote}</span>
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      if (primaryNextStep.kind === "onboarding") {
                        handleNavigateTarget("__open_onboarding__");
                      } else if (primaryNextStep.kind === "next_action") {
                        handleNavigateTarget(
                          primaryNextStep.action.targetSection,
                          primaryNextStep.action.targetSubTab,
                          primaryNextStep.action.targetReleaseId
                        );
                      } else if (primaryNextStep.kind === "guidance") {
                        handleNavigateTarget(primaryNextStep.guidance.targetSection);
                      } else {
                        handleNavigateTarget(
                          primaryNextStep.targetSection,
                          primaryNextStep.targetSubTab
                        );
                      }
                    }}
                    className="bg-theme-accent inline-flex items-center justify-center gap-2 rounded-md px-4 py-2.5 text-xs font-bold transition-colors cursor-pointer min-h-[44px]"
                  >
                    <span>{primaryNextStep.ctaLabel}</span>
                    <ArrowRight className="w-4 h-4 shrink-0" />
                  </button>

                  {primaryNextStep.kind === "next_action" && (
                    <div className="flex flex-wrap items-center gap-2">
                      {primaryNextStep.canComplete && (
                        <button
                          type="button"
                          disabled={actionUpdatingId === primaryNextStep.action.id}
                          onClick={() =>
                            void handleManageNextAction(primaryNextStep.action, {
                              action: "complete",
                            })
                          }
                          className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/40 bg-[var(--bento-bg)] hover:border-emerald-500 px-3 py-2 text-xs font-bold text-emerald-600 dark:text-emerald-400 cursor-pointer disabled:opacity-50 min-h-[40px]"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Complete</span>
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={actionUpdatingId === primaryNextStep.action.id}
                        aria-expanded={snoozeMenuOpen}
                        onClick={() => setSnoozeMenuOpen((prev) => !prev)}
                        className="inline-flex items-center gap-1.5 rounded-md border border-[var(--bento-border)] bg-[var(--bento-bg)] hover:border-[var(--accent-border)] px-3 py-2 text-xs font-semibold text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer disabled:opacity-50 min-h-[40px]"
                      >
                        <Clock className="w-3.5 h-3.5" />
                        <span>Snooze</span>
                      </button>
                      <button
                        type="button"
                        disabled={actionUpdatingId === primaryNextStep.action.id}
                        onClick={() =>
                          void handleManageNextAction(primaryNextStep.action, {
                            action: "dismiss",
                          })
                        }
                        aria-label={`Dismiss ${primaryNextStep.title}`}
                        className="inline-flex items-center gap-1 rounded-md border border-[var(--bento-border)] bg-[var(--bento-bg)] hover:border-rose-500/50 px-3 py-2 text-xs font-semibold text-[var(--bento-muted)] hover:text-rose-500 cursor-pointer disabled:opacity-50 min-h-[40px]"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>Dismiss</span>
                      </button>
                    </div>
                  )}

                  {primaryNextStep.kind === "guidance" && primaryNextStep.guidance.dismissible && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={actionUpdatingId === primaryNextStep.guidance.id}
                        onClick={() =>
                          void handleDismissGuidance(primaryNextStep.guidance.id, "snoozed", 7)
                        }
                        className="inline-flex items-center gap-1.5 rounded-md border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3 py-2 text-xs font-semibold text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer min-h-[40px]"
                      >
                        <Clock className="w-3.5 h-3.5" />
                        <span>Snooze 7d</span>
                      </button>
                      <button
                        type="button"
                        disabled={actionUpdatingId === primaryNextStep.guidance.id}
                        onClick={() =>
                          void handleDismissGuidance(primaryNextStep.guidance.id, "dismissed")
                        }
                        className="inline-flex items-center gap-1 rounded-md border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3 py-2 text-xs font-semibold text-[var(--bento-muted)] hover:text-rose-500 cursor-pointer min-h-[40px]"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>Dismiss</span>
                      </button>
                    </div>
                  )}
                </div>

                {primaryNextStep.kind === "next_action" && snoozeMenuOpen && (
                  <div className="pt-3 border-t border-[var(--bento-border)] flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-semibold text-[var(--bento-muted)]">Snooze until:</span>
                    <button
                      type="button"
                      disabled={actionUpdatingId === primaryNextStep.action.id}
                      onClick={() =>
                        void handleManageNextAction(primaryNextStep.action, {
                          action: "snooze",
                          snoozePreset: "tomorrow",
                        })
                      }
                      className="min-h-[36px] rounded-md border border-[var(--bento-border)] bg-[var(--bento-bg)] hover:border-[var(--accent-border)] px-3 font-bold text-[var(--bento-text)] cursor-pointer"
                    >
                      Tomorrow
                    </button>
                    <button
                      type="button"
                      disabled={actionUpdatingId === primaryNextStep.action.id}
                      onClick={() =>
                        void handleManageNextAction(primaryNextStep.action, {
                          action: "snooze",
                          snoozePreset: "one_week",
                        })
                      }
                      className="min-h-[36px] rounded-md border border-[var(--bento-border)] bg-[var(--bento-bg)] hover:border-[var(--accent-border)] px-3 font-bold text-[var(--bento-text)] cursor-pointer"
                    >
                      One Week
                    </button>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="date"
                        min={minCustomSnoozeDate}
                        value={customSnoozeDate}
                        aria-label="Choose custom snooze date"
                        onChange={(e) => setCustomSnoozeDate(e.target.value)}
                        className="min-h-[36px] rounded-md bg-[var(--bento-input)] border border-[var(--bento-border)] px-2.5 text-xs text-[var(--bento-text)]"
                      />
                      <button
                        type="button"
                        disabled={
                          !customSnoozeDate || actionUpdatingId === primaryNextStep.action.id
                        }
                        onClick={() =>
                          void handleManageNextAction(primaryNextStep.action, {
                            action: "snooze",
                            snoozePreset: "custom",
                            snoozedUntil: customSnoozeDate,
                          })
                        }
                        className="min-h-[36px] rounded-md bg-theme-accent px-3 font-bold text-white cursor-pointer disabled:opacity-50"
                      >
                        Set
                      </button>
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 font-mono text-[11px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Next Step · Clear</span>
                  </div>
                  <h2 className="text-base sm:text-lg font-bold text-[var(--bento-text)]">
                    No urgent actions waiting on you
                  </h2>
                  <p className="text-xs sm:text-sm text-[var(--bento-muted)]">
                    Your active queue is clear. Review your Career Map or start your next release milestone whenever you are ready.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {managedCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowManagedActions((prev) => !prev)}
                      className="rounded-md border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3.5 py-2 text-xs font-bold text-[var(--bento-text)] cursor-pointer min-h-[40px] tabular-nums"
                    >
                      {showManagedActions ? "Hide postponed" : `Review postponed (${managedCount})`}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setHomeTab("journey")}
                    className="rounded-md bg-theme-accent px-4 py-2 text-xs font-bold cursor-pointer min-h-[40px] inline-flex items-center gap-1.5"
                  >
                    <span>Open Career Map</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}

            {/* Collapsible Snoozed / Dismissed Recovery Drawer (preserves reopen capability cleanly) */}
            {showManagedActions && managedCount > 0 && (
              <div className="pt-4 border-t border-[var(--bento-border)] space-y-2">
                <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bento-subtle)]">
                  Postponed Actions ({managedCount})
                </p>
                <div className="divide-y divide-[var(--bento-border)]">
                  {[...managedSnoozed, ...managedDismissed].map((item) => (
                    <div
                      key={item.id}
                      className="py-2.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[var(--bento-text)] truncate">
                          {item.title}
                        </p>
                        <p className="text-[11px] text-[var(--bento-subtle)] tabular-nums">
                          {item.lifecycleStatus === "snoozed" && item.snoozedUntil
                            ? `Snoozed until ${item.snoozedUntil}`
                            : "Dismissed"}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={actionUpdatingId === item.id}
                        onClick={() => void handleManageNextAction(item, { action: "reopen" })}
                        className="inline-flex items-center gap-1 rounded-md border border-[var(--bento-border)] bg-[var(--bento-bg)] hover:border-[var(--accent-border)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--bento-text)] cursor-pointer shrink-0 disabled:opacity-50 min-h-[34px]"
                      >
                        <RotateCcw className="w-3 h-3 text-[var(--accent-pill-text)]" />
                        <span>Reopen</span>
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* C. Active Release and Progress */}
          <section
            aria-label="Active Release and Progress"
            className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 sm:p-6 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--bento-border)] pb-3">
              <div className="flex items-center gap-2">
                <Disc3 className="w-4 h-4 text-[var(--accent-pill-text)]" />
                <h2 className="text-sm font-bold text-[var(--bento-text)]">Active Release</h2>
              </div>
              {currentRelease && (
                <div className="flex items-center gap-2 text-xs text-[var(--bento-muted)]">
                  {activeReleases.length > 1 && (
                    <>
                      <button
                        type="button"
                        onClick={() => onNavigateSection("releases")}
                        className="font-semibold text-[var(--accent-pill-text)] hover:underline cursor-pointer tabular-nums"
                      >
                        1 of {activeReleases.length} releases
                      </button>
                      <span className="text-[var(--bento-subtle)]">·</span>
                    </>
                  )}
                  <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-[var(--bento-text)]">
                    {String(currentRelease.status || "planning").replace(/_/g, " ")}
                  </span>
                </div>
              )}
            </div>

            {currentRelease && releaseProgressSummary ? (
              <div className="flex flex-col sm:flex-row gap-5 items-start">
                <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-md border border-[var(--bento-border)] bg-[var(--bento-bg)] overflow-hidden shrink-0">
                  {activePlan?.coverMilestone.coverUrl || currentRelease.coverUrl ? (
                    <img
                      src={activePlan?.coverMilestone.coverUrl || currentRelease.coverUrl}
                      alt={`${currentRelease.title} cover artwork`}
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center text-[var(--bento-subtle)] p-2 text-center">
                      <Disc3 className="w-6 h-6" />
                      <span className="text-[10px] font-mono uppercase mt-1 leading-tight">
                        {activePlan?.coverMilestone.status === "in_production" ||
                        activePlan?.coverMilestone.status === "requested"
                          ? "In Studio"
                          : "Cover Pending"}
                      </span>
                    </div>
                  )}
                </div>

                <div className="min-w-0 flex-1 space-y-3 w-full">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <p className="text-xs text-[var(--bento-muted)] tabular-nums">
                        {currentRelease.artistName || displayName}
                        <span className="mx-1.5 text-[var(--bento-subtle)]">·</span>
                        <span>{currentRelease.releaseType || "Single"}</span>
                        <span className="mx-1.5 text-[var(--bento-subtle)]">·</span>
                        <span>{formatShortDate(currentRelease.releaseDate)}</span>
                        {activePlan?.daysUntilRelease !== null &&
                        activePlan?.daysUntilRelease !== undefined ? (
                          <>
                            <span className="mx-1.5 text-[var(--bento-subtle)]">·</span>
                            <span>
                              {activePlan.daysUntilRelease > 0
                                ? `${activePlan.daysUntilRelease}d to release`
                                : activePlan.daysUntilRelease === 0
                                ? "Release day"
                                : "Released"}
                            </span>
                          </>
                        ) : null}
                      </p>
                      <h3 className="text-lg font-bold text-[var(--bento-text)] truncate">
                        {currentRelease.title}
                      </h3>
                    </div>

                    <button
                      type="button"
                      onClick={releaseProgressSummary.nextReleaseAction.onClick}
                      className="inline-flex items-center justify-center gap-1.5 rounded-md border border-[var(--bento-border)] bg-[var(--bento-bg)] hover:border-[var(--accent-border)] px-3.5 py-2 text-xs font-bold text-[var(--bento-text)] cursor-pointer shrink-0 min-h-[40px]"
                    >
                      <span>{releaseProgressSummary.nextReleaseAction.label}</span>
                      <ArrowRight className="w-3.5 h-3.5 text-[var(--accent-pill-text)]" />
                    </button>
                  </div>

                  {/* Concise Release Progress & Gate Status */}
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span
                        className={`inline-flex items-center gap-1.5 font-semibold ${
                          releaseProgressSummary.coverUnlocked
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-amber-600 dark:text-amber-400"
                        }`}
                      >
                        {releaseProgressSummary.coverUnlocked ? (
                          <Unlock className="w-3.5 h-3.5 shrink-0" />
                        ) : (
                          <Lock className="w-3.5 h-3.5 shrink-0" />
                        )}
                        <span>{releaseProgressSummary.coverLabel}</span>
                      </span>

                      {releaseProgressSummary.checklistTotal > 0 && (
                        <span className="text-[var(--bento-muted)] font-medium tabular-nums">
                          {releaseProgressSummary.checklistDone}/{releaseProgressSummary.checklistTotal}{" "}
                          launch essentials ready
                        </span>
                      )}
                    </div>

                    <div className="h-1.5 w-full rounded-sm bg-[var(--bento-bg)] border border-[var(--bento-border)] overflow-hidden">
                      <div
                        className="h-full bg-[var(--accent-color)] transition-all duration-500"
                        style={{ width: `${Math.max(4, releaseProgressSummary.pct)}%` }}
                      />
                    </div>

                    {releaseProgressSummary.gateNote && (
                      <p className="text-xs text-[var(--bento-muted)]">
                        {releaseProgressSummary.gateNote}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <Calendar className="w-5 h-5 text-[var(--bento-subtle)] shrink-0 mt-0.5" />
                  <div className="space-y-0.5">
                    <p className="text-sm font-bold text-[var(--bento-text)]">
                      No active release registered yet
                    </p>
                    <p className="text-xs text-[var(--bento-muted)]">
                      Register a single, EP, or album to organize cover art, master audio, smart links, and rollout stages.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateSection("releases")}
                  className="inline-flex items-center justify-center gap-1.5 rounded-md bg-theme-accent px-4 py-2.5 text-xs font-bold cursor-pointer shrink-0 min-h-[44px]"
                >
                  <Plus className="w-4 h-4" />
                  <span>Register Release</span>
                </button>
              </div>
            )}
          </section>

          {/* D. Important Updates */}
          <section
            aria-label="Important Updates"
            className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 sm:p-6 space-y-3"
          >
            <div className="flex items-center justify-between gap-2 border-b border-[var(--bento-border)] pb-3">
              <div className="flex items-center gap-2">
                <Bell className="w-4 h-4 text-[var(--accent-pill-text)]" />
                <h2 className="text-sm font-bold text-[var(--bento-text)]">Important Updates</h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigateSection("requests")}
                className="text-xs font-semibold text-[var(--accent-pill-text)] hover:underline inline-flex items-center gap-1 cursor-pointer min-h-[36px]"
              >
                <span>Open My Work</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {importantUpdates.length === 0 ? (
              <div className="py-4 text-xs text-[var(--bento-muted)] flex items-center gap-2">
                <FileCheck2 className="w-4 h-4 text-[var(--bento-subtle)] shrink-0" />
                <span>
                  No new updates right now — notifications, studio requests, and ready deliverables will appear here.
                </span>
              </div>
            ) : (
              <div className="divide-y divide-[var(--bento-border)]">
                {importantUpdates.map((row) => (
                  <div
                    key={row.id}
                    className="py-3 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] uppercase tracking-wider">
                        <span
                          className={`font-bold ${
                            row.isUrgent ? "text-amber-500" : "text-[var(--accent-pill-text)]"
                          }`}
                        >
                          {row.categoryLabel}
                        </span>
                        <span className="text-[var(--bento-subtle)]">·</span>
                        <span className="text-[var(--bento-muted)]">{row.statusLabel}</span>
                        {row.timestamp && (
                          <>
                            <span className="text-[var(--bento-subtle)]">·</span>
                            <span className="text-[var(--bento-subtle)] tabular-nums">
                              {formatRelativeTime(row.timestamp)}
                            </span>
                          </>
                        )}
                      </div>
                      <p className="text-xs sm:text-sm font-bold text-[var(--bento-text)] truncate">
                        {row.title}
                      </p>
                      <p className="text-xs text-[var(--bento-muted)] line-clamp-1">
                        {row.detail}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {row.notificationId && (
                        <button
                          type="button"
                          onClick={() => void markNotificationAsRead(row.notificationId!)}
                          aria-label={`Mark notification read: ${row.title}`}
                          title="Mark as read"
                          className="inline-flex items-center justify-center rounded-md border border-[var(--bento-border)] bg-[var(--bento-bg)] hover:border-[var(--accent-border)] p-2 text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer min-h-[36px] min-w-[36px]"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={row.onAction}
                        className="inline-flex items-center gap-1 rounded-md border border-[var(--bento-border)] bg-[var(--bento-bg)] hover:border-[var(--accent-border)] px-3 py-1.5 text-xs font-bold text-[var(--bento-text)] cursor-pointer min-h-[36px]"
                      >
                        <span>{row.ctaLabel}</span>
                        <ArrowRight className="w-3 h-3 text-[var(--accent-pill-text)]" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
