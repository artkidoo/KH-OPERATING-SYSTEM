import React, { useEffect, useMemo, useState, Suspense } from "react";
import { useWorkspace } from "../../context/WorkspaceContext";
import { useAuth } from "../../context/AuthContext";
import { api } from "../../services/api";
import { ArtistOpportunityItem, ArtistReleasePlan, Release } from "../../types";
import { resolveCanonicalReleaseCover } from "../../utils/canonicalCover";
import { resolveCanonicalReleaseLinks } from "../../utils/releaseOperations";
import { lazyWithRetry } from "../../utils/lazyWithRetry";
import {
  RequestListSkeleton,
  ReviewRoomSkeleton,
  WorkspaceModuleSkeleton,
} from "../skeletons/ModuleSkeletons";
import {
  ArrowRight,
  Award,
  CheckCircle2,
  Clock,
  Disc3,
  FolderKanban,
  LayoutGrid,
  LibraryBig,
  Plus,
  Send,
  ShieldCheck,
  Sparkles,
} from "lucide-react";

const RequestsView = lazyWithRetry(() =>
  import("../RequestsView").then((m) => ({ default: m.RequestsView }))
);
const ProjectsView = lazyWithRetry(() =>
  import("./ProjectsView").then((m) => ({ default: m.ProjectsView }))
);
const LibraryView = lazyWithRetry(() =>
  import("./LibraryView").then((m) => ({ default: m.LibraryView }))
);
const ClientReviewRoom = lazyWithRetry(() =>
  import("./ClientReviewRoom").then((m) => ({ default: m.ClientReviewRoom }))
);

export type MyWorkSubTab = "work-desk" | "overview" | "requests" | "review" | "projects" | "library";
type PrimaryWorkTab = "work-desk" | "library";
type WorkDeskFilter = "active" | "needs_attention" | "completed";

function mapInitialPrimaryTab(tab: MyWorkSubTab): PrimaryWorkTab {
  return tab === "library" ? "library" : "work-desk";
}

function mapInitialWorkFilter(tab: MyWorkSubTab): WorkDeskFilter {
  if (tab === "review") return "needs_attention";
  return "active";
}

interface VaultItemSummary {
  id: string;
  title: string;
  category: string;
  statusKey: string;
  statusLabel?: string;
  releaseId?: string;
  releaseTitle?: string;
  previewUrl?: string;
}

function getReleaseReadinessCounts(release: Release, assetList: any[]): {
  completed: number;
  total: number;
  hasCover: boolean;
  hasAudio: boolean;
} {
  const hasCover = Boolean(
    release.coverUrl ||
      release.coverAssetId ||
      assetList.some(
        (a) =>
          (a.releaseId === release.id || (release.projectId && a.projectId === release.projectId)) &&
          (a.category === "cover" || a.category === "artwork" || a.category === "image")
      )
  );
  const hasAudio = Boolean(
    (Array.isArray(release.tracks) && release.tracks.length > 0) ||
      release.audioUrl ||
      release.audioAssetId ||
      release.masterAudioAssetId ||
      assetList.some(
        (a) =>
          (a.releaseId === release.id || (release.projectId && a.projectId === release.projectId)) &&
          a.category === "audio"
      )
  );
  const canonicalLinks = resolveCanonicalReleaseLinks(release);
  const checks = [
    Boolean(release.releaseDate),
    hasCover,
    hasAudio,
    canonicalLinks.hasAnyLink,
    Boolean(release.publicEnabled),
  ];
  const completed = checks.filter(Boolean).length;
  return {
    completed,
    total: checks.length,
    hasCover,
    hasAudio,
  };
}

function formatCountdown(releaseDate?: string): string {
  if (!releaseDate) return "Date TBA";
  const ts = new Date(releaseDate).getTime();
  if (Number.isNaN(ts)) return releaseDate;
  const diffDays = Math.ceil((ts - Date.now()) / (1000 * 60 * 60 * 24));
  if (diffDays > 0) return `T-${diffDays}d`;
  if (diffDays === 0) return "Drop Day";
  return `T+${Math.abs(diffDays)}d`;
}

export function MyWorkView({
  initialSubTab = "overview",
  openProject,
  onOpenProject,
  onNotify,
  onNavigateSection,
}: {
  initialSubTab?: MyWorkSubTab;
  openProject: string | null;
  onOpenProject: (id: string | null) => void;
  onNotify: (m: string, t?: "success" | "info" | "error") => void;
  onNavigateSection?: (sec: string) => void;
}) {
  const {
    releases,
    projects,
    creativeRequests,
    assets,
    setActiveReleaseId,
    setWorkspaceNavIntent,
    refreshWorkspace,
  } = useWorkspace();
  const { activeWorkspace } = useAuth();

  const [subTab, setSubTab] = useState<MyWorkSubTab>(initialSubTab);
  const [workFilter, setWorkFilter] = useState<WorkDeskFilter>(() =>
    mapInitialWorkFilter(initialSubTab)
  );
  const [reviewProjectId, setReviewProjectId] = useState<string>(
    openProject || "__ALL__"
  );
  const [allJobs, setAllJobs] = useState<any[]>([]);
  const [vaultItems, setVaultItems] = useState<VaultItemSummary[]>([]);
  const [opportunities, setOpportunities] = useState<ArtistOpportunityItem[]>([]);
  const [releasePlansById, setReleasePlansById] = useState<Record<string, ArtistReleasePlan>>({});
  const [showCompletedRequests, setShowCompletedRequests] = useState(false);

  const primaryTab: PrimaryWorkTab = mapInitialPrimaryTab(subTab);

  useEffect(() => {
    setSubTab(initialSubTab);
    if (initialSubTab === "review") {
      setWorkFilter("needs_attention");
    } else if (initialSubTab === "overview" || initialSubTab === "requests" || initialSubTab === "projects") {
      setWorkFilter("active");
    }
  }, [initialSubTab]);

  useEffect(() => {
    if (openProject) {
      setReviewProjectId(openProject);
      setSubTab("projects");
      setWorkFilter("active");
    }
  }, [openProject]);

  const activeReleases = useMemo(
    () =>
      releases.filter(
        (r) => !r.archived && r.status !== "cancelled"
      ),
    [releases]
  );

  useEffect(() => {
    let active = true;
    const wsId = activeWorkspace?.id;
    if (!wsId) return;

    Promise.all([
      api.productionJobs.list(wsId).catch(() => ({ jobs: [] })),
      api.promotionDeliverables.list(wsId).catch(() => ({ items: [] })),
      api.opportunities.list(wsId, { type: "all" }).catch(() => ({ opportunities: [] })),
    ]).then(([jobsRes, vaultRes, oppRes]) => {
      if (!active) return;
      setAllJobs(jobsRes.jobs || []);
      setVaultItems((vaultRes.items || []) as VaultItemSummary[]);
      setOpportunities(oppRes.opportunities || []);
    });

    return () => {
      active = false;
    };
  }, [activeWorkspace?.id, creativeRequests.length, projects.length, releases.length]);

  useEffect(() => {
    let active = true;
    const wsId = activeWorkspace?.id;
    if (!wsId || activeReleases.length === 0) {
      setReleasePlansById({});
      return;
    }

    const topReleases = activeReleases.slice(0, 4);
    Promise.all(
      topReleases.map((r) =>
        api.releases
          .getPlan(wsId, r.id)
          .then((res) => [r.id, res.plan] as const)
          .catch(() => null)
      )
    ).then((entries) => {
      if (!active) return;
      const next: Record<string, ArtistReleasePlan> = {};
      for (const entry of entries) {
        if (entry && entry[1]) next[entry[0]] = entry[1];
      }
      setReleasePlansById(next);
    });

    return () => {
      active = false;
    };
  }, [activeWorkspace?.id, activeReleases]);

  const navigateToRelease = (releaseId: string) => {
    setActiveReleaseId(releaseId);
    setWorkspaceNavIntent({ releaseId });
    onNavigateSection?.("releases");
  };

  const jobAwaitingReviewCount = useMemo(
    () =>
      allJobs.filter(
        (j) =>
          j.status === "CLIENT_REVIEW" ||
          j.status === "REVISION_REQUESTED" ||
          j.status === "AWAITING_CLARIFICATION"
      ).length,
    [allJobs]
  );

  const vaultAwaitingItems = useMemo(
    () =>
      vaultItems.filter(
        (it) => it.statusKey === "awaiting_review" || it.statusKey === "revision_requested"
      ),
    [vaultItems]
  );

  const vaultReadyItems = useMemo(
    () => vaultItems.filter((it) => it.statusKey === "ready_to_download"),
    [vaultItems]
  );

  const releaseCoverProofs = useMemo(
    () =>
      activeReleases.filter((r) => {
        const plan = releasePlansById[r.id];
        return (
          plan?.coverMilestone?.status === "awaiting_review" ||
          r.coverStatus === "awaiting_review"
        );
      }),
    [activeReleases, releasePlansById]
  );

  const awaitingReviewCount =
    jobAwaitingReviewCount + vaultAwaitingItems.length + releaseCoverProofs.length;

  const activeRequests = useMemo(
    () =>
      creativeRequests.filter(
        (r) =>
          !["DELIVERED", "COMPLETED", "CANCELLED"].includes(
            String(r.lifecycleStatus || r.status || "").toUpperCase()
          )
      ),
    [creativeRequests]
  );

  const completedRequests = useMemo(
    () =>
      creativeRequests.filter((r) =>
        ["DELIVERED", "COMPLETED"].includes(
          String(r.lifecycleStatus || r.status || "").toUpperCase()
        )
      ),
    [creativeRequests]
  );

  const visibleLibraryAssets = useMemo(
    () =>
      assets
        .filter((a: any) => a.archived !== true && !a.supersededByAssetId)
        .sort((a: any, b: any) =>
          String(b.updatedAt || b.createdAt || "").localeCompare(
            String(a.updatedAt || a.createdAt || "")
          )
        ),
    [assets]
  );

  const trackedOpportunities = useMemo(
    () =>
      opportunities.filter((o) =>
        ["saved", "in_progress", "submitted"].includes(
          String(o.applicationState?.status || "")
        )
      ),
    [opportunities]
  );

  const priorityActions = useMemo(() => {
    const list: {
      id: string;
      tag: string;
      title: string;
      detail: string;
      actionLabel: string;
      tone: "accent" | "amber" | "emerald";
      onAction: () => void;
    }[] = [];

    for (const rel of releaseCoverProofs) {
      list.push({
        id: `cover-proof-${rel.id}`,
        tag: "Cover Proof",
        title: `Review cover artwork for ${rel.title}`,
        detail: "Studio cover artwork proof is ready for approval.",
        actionLabel: "Review in Release",
        tone: "amber",
        onAction: () => navigateToRelease(rel.id),
      });
    }

    for (const job of allJobs) {
      if (
        job.status === "CLIENT_REVIEW" ||
        job.status === "REVISION_REQUESTED" ||
        job.status === "AWAITING_CLARIFICATION"
      ) {
        list.push({
          id: `job-${job.id}`,
          tag: job.status === "AWAITING_CLARIFICATION" ? "Brief Needed" : "Studio Proof",
          title: job.title || "Deliverable awaiting review",
          detail:
            job.status === "AWAITING_CLARIFICATION"
              ? "KeedoHub Studio asked a clarification question before continuing."
              : "Inspect delivered proof and approve or request revisions.",
          actionLabel: "Open Approvals",
          tone: "amber",
          onAction: () => setSubTab("review"),
        });
      }
    }

    for (const v of vaultAwaitingItems.slice(0, 3)) {
      list.push({
        id: `vault-review-${v.id}`,
        tag: "Asset Vault",
        title: v.title,
        detail: v.releaseTitle ? `Linked to ${v.releaseTitle}` : v.category,
        actionLabel: "Open Asset Vault",
        tone: "amber",
        onAction: () => onNavigateSection?.("promotion-deliverables"),
      });
    }

    for (const rel of activeReleases) {
      const readiness = getReleaseReadinessCounts(rel, assets);
      const plan = releasePlansById[rel.id];
      const coverPaused =
        !readiness.hasCover &&
        (plan?.coverMilestone?.status === "requested" ||
          plan?.coverMilestone?.status === "in_production" ||
          rel.coverStatus === "requested" ||
          rel.coverStatus === "in_production");

      if (!readiness.hasCover && !coverPaused) {
        list.push({
          id: `missing-cover-${rel.id}`,
          tag: "Release Blocker",
          title: `${rel.title} needs cover artwork`,
          detail: "Upload cover art, pick a dropped Studio cover, or request artwork.",
          actionLabel: "Open Release",
          tone: "accent",
          onAction: () => navigateToRelease(rel.id),
        });
      } else if (!readiness.hasAudio) {
        list.push({
          id: `missing-audio-${rel.id}`,
          tag: "Release Blocker",
          title: `${rel.title} needs master audio`,
          detail: "Attach track audio to unlock full campaign and rollout checks.",
          actionLabel: "Upload Audio",
          tone: "accent",
          onAction: () => navigateToRelease(rel.id),
        });
      }
    }

    for (const v of vaultReadyItems.slice(0, 2)) {
      list.push({
        id: `vault-ready-${v.id}`,
        tag: "Ready Drop",
        title: v.title,
        detail: v.releaseTitle
          ? `Ready to download for ${v.releaseTitle}`
          : "Ready to download in Studio Asset Vault",
        actionLabel: "Download in Vault",
        tone: "emerald",
        onAction: () => onNavigateSection?.("promotion-deliverables"),
      });
    }

    return list.slice(0, 6);
  }, [
    releaseCoverProofs,
    allJobs,
    vaultAwaitingItems,
    vaultReadyItems,
    activeReleases,
    assets,
    releasePlansById,
  ]);

  const completedAndDeliveredCount = useMemo(
    () =>
      allJobs.filter((j) => j.status === "APPROVED" || j.status === "DELIVERED").length +
      completedRequests.length,
    [allJobs, completedRequests.length]
  );

  const inProgressCount = useMemo(
    () =>
      allJobs.filter((j) =>
        ["SUBMITTED", "TRIAGED", "ASSIGNED", "IN_PRODUCTION", "INTERNAL_REVIEW"].includes(j.status)
      ).length + activeRequests.length,
    [allJobs, activeRequests.length]
  );

  const tabs: {
    id: PrimaryWorkTab;
    label: string;
    count?: number;
    highlight?: boolean;
    icon: React.ReactNode;
  }[] = [
    {
      id: "work-desk",
      label: "Work Desk",
      count: activeRequests.length + awaitingReviewCount + projects.length,
      highlight: awaitingReviewCount > 0,
      icon: <LayoutGrid className="w-3.5 h-3.5" />,
    },
    {
      id: "library",
      label: "Library",
      count: visibleLibraryAssets.length,
      icon: <LibraryBig className="w-3.5 h-3.5" />,
    },
  ];

  const selectedReviewProject =
    reviewProjectId === "__ALL__"
      ? null
      : projects.find((p) => p.id === reviewProjectId) || null;

  return (
    <div className="space-y-5">
      {/* Simplified 2-Tab My Work Bar (Work Desk + Library) */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--bento-border)] pb-3">
        <div className="flex items-center gap-1.5">
          {tabs.map((tab) => {
            const active = primaryTab === tab.id;
            const showCount = typeof tab.count === "number" && tab.count > 0;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  if (tab.id === "library") {
                    setSubTab("library");
                  } else {
                    setSubTab("overview");
                  }
                }}
                className={`flex items-center gap-1.5 rounded-lg px-3.5 py-2 min-h-[40px] text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? "bg-theme-accent text-white"
                    : "bg-[var(--bento-card)] text-[var(--bento-muted)] hover:text-[var(--bento-text)] hover:border-[var(--accent-border)] border border-[var(--bento-border)]"
                }`}
              >
                <span className="flex items-center gap-1.5 min-w-0 truncate">
                  {tab.icon}
                  <span>{tab.label}</span>
                </span>
                {showCount && (
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-mono tabular-nums shrink-0 ${
                      active
                        ? "bg-white/20 text-white"
                        : tab.highlight
                        ? "bg-amber-500/15 text-amber-500"
                        : "text-[var(--bento-subtle)]"
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono tabular-nums text-[var(--bento-muted)]">
          <span>Releases: {activeReleases.length}</span>
          <span>·</span>
          <span>Active work: {inProgressCount}</span>
          <span>·</span>
          <span className={awaitingReviewCount > 0 ? "text-amber-400 font-bold" : ""}>
            Needs action: {awaitingReviewCount}
          </span>
          <span>·</span>
          <span>Delivered: {completedAndDeliveredCount}</span>
        </div>
      </div>

      {/* Compact Status Filter Strip inside Work Desk */}
      {primaryTab === "work-desk" && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: "active", label: "Active", count: inProgressCount + projects.length },
                { id: "needs_attention", label: "Needs Your Attention", count: awaitingReviewCount },
                { id: "completed", label: "Completed", count: completedAndDeliveredCount },
              ] as const
            ).map((flt) => (
              <button
                key={flt.id}
                type="button"
                onClick={() => {
                  setWorkFilter(flt.id);
                  if (flt.id === "needs_attention") setSubTab("review");
                  else if (flt.id === "completed") setShowCompletedRequests(true);
                  else setShowCompletedRequests(false);
                  if (flt.id !== "needs_attention" && subTab === "review") setSubTab("overview");
                }}
                className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold cursor-pointer whitespace-nowrap ${
                  workFilter === flt.id
                    ? "bg-[var(--bento-elevated)] border border-[var(--accent-border)] text-[var(--bento-text)]"
                    : "border border-[var(--bento-border)] bg-[var(--bento-card)] text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                }`}
              >
                {flt.label}
                {flt.count > 0 ? ` (${flt.count})` : ""}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1.5">
            {subTab !== "overview" && (
              <button
                type="button"
                onClick={() => setSubTab("overview")}
                className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
              >
                Overview
              </button>
            )}
            <button
              type="button"
              onClick={() => setSubTab("requests")}
              className="inline-flex items-center gap-1 rounded-lg bg-theme-accent px-3 py-1.5 text-[11px] font-bold text-white cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3 h-3" />
              <span>New Request</span>
            </button>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 1: CONNECTED ARTIST OS WORK DESK                                  */}
      {/* ===================================================================== */}
      {(subTab === "overview" || subTab === "work-desk") && (
        <div className="workspace-page space-y-6">
          {/* Header Strip */}
          <div className="bento-card p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--accent-pill-text)]">
                Artist OS · Live Operations
              </p>
              <h1 className="font-['Space_Grotesk'] text-xl sm:text-2xl font-bold text-[var(--bento-text)] tracking-tight">
                My Work &amp; Release Queue
              </h1>
              <p className="text-xs text-[var(--bento-muted)] max-w-2xl">
                Every release blocker, studio proof, creative request, saved opportunity, and delivered master connected in one operational desk.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setSubTab("requests")}
                className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-4 py-2.5 min-h-[42px] text-xs font-bold text-white cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New Studio Request</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigateSection?.("releases")}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] hover:border-[var(--accent-border)] px-3.5 py-2.5 min-h-[42px] text-xs font-semibold text-[var(--bento-text)] cursor-pointer whitespace-nowrap"
              >
                <Disc3 className="w-3.5 h-3.5" />
                <span>Releases</span>
              </button>
            </div>
          </div>

          {/* 1. Priority Action Queue across Releases, Approvals & Asset Vault */}
          {workFilter !== "completed" && (
          <section aria-label="Needs Your Action" className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-['Space_Grotesk'] text-base font-bold text-[var(--bento-text)]">
                Needs Your Action ({priorityActions.length})
              </h2>
              {awaitingReviewCount > 0 && (
                <button
                  type="button"
                  onClick={() => setSubTab("review")}
                  className="text-xs font-bold text-[var(--accent-pill-text)] hover:underline cursor-pointer"
                >
                  Open Approvals Room →
                </button>
              )}
            </div>

            {priorityActions.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {priorityActions.map((item) => (
                  <div
                    key={item.id}
                    className="bento-card p-4 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <span
                        className={`font-mono text-[10px] font-bold uppercase tracking-[0.14em] ${
                          item.tone === "amber"
                            ? "text-amber-400"
                            : item.tone === "emerald"
                            ? "text-emerald-400"
                            : "text-[var(--accent-pill-text)]"
                        }`}
                      >
                        {item.tag}
                      </span>
                      <h3 className="text-sm font-bold text-[var(--bento-text)] truncate">
                        {item.title}
                      </h3>
                      <p className="text-xs text-[var(--bento-muted)] line-clamp-1">
                        {item.detail}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={item.onAction}
                      className="inline-flex items-center gap-1 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] hover:border-[var(--accent-border)] px-3 py-2 min-h-[38px] text-[11px] font-bold text-[var(--bento-text)] cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <span>{item.actionLabel}</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <div className="bento-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                  <div>
                    <p className="text-sm font-bold text-[var(--bento-text)]">
                      All active approvals and release blockers are clear
                    </p>
                    <p className="text-xs text-[var(--bento-muted)]">
                      Your release assets and studio review queue have no urgent blockers right now.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateSection?.("promotion-deliverables")}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-3.5 py-2 text-xs font-semibold text-[var(--bento-text)] cursor-pointer self-start sm:self-auto whitespace-nowrap"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[var(--accent-pill-text)]" />
                  <span>Studio Asset Vault</span>
                </button>
              </div>
            )}
          </section>
          )}

          {/* 2. Connected Release Pipelines */}
          {workFilter !== "completed" && (
          <section aria-label="Active Release Pipelines" className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-['Space_Grotesk'] text-base font-bold text-[var(--bento-text)]">
                Release Pipelines ({activeReleases.length})
              </h2>
              <button
                type="button"
                onClick={() => onNavigateSection?.("releases")}
                className="text-xs font-bold text-[var(--accent-pill-text)] hover:underline cursor-pointer"
              >
                Manage All Releases →
              </button>
            </div>

            {activeReleases.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {activeReleases.slice(0, 4).map((rel) => {
                  const coverRes = resolveCanonicalReleaseCover({ release: rel, assets });
                  const readiness = getReleaseReadinessCounts(rel, assets);
                  const plan = releasePlansById[rel.id];
                  const deliverables = (plan?.deliverables || []).filter((d) => !d.isCoverMilestone);
                  const readyDeliverables = deliverables.filter(
                    (d) => d.status === "delivered" || d.status === "approved" || d.status === "awaiting_review"
                  ).length;

                  return (
                    <div key={rel.id} className="bento-card p-4 space-y-3">
                      <div className="flex items-center gap-3.5">
                        <div className="w-14 h-14 rounded-xl bg-[var(--bento-elevated)] border border-[var(--bento-border)] overflow-hidden shrink-0 flex items-center justify-center">
                          {coverRes.canonicalUrl ? (
                            <img
                              src={coverRes.canonicalUrl}
                              alt={rel.title}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <Disc3 className="w-6 h-6 text-[var(--bento-muted)]" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-[0.12em]">
                            <span className="font-bold text-[var(--accent-pill-text)]">
                              {rel.releaseType || "Single"}
                            </span>
                            <span className="text-[var(--bento-muted)] tabular-nums">
                              {formatCountdown(rel.releaseDate)}
                            </span>
                          </div>
                          <h3 className="font-['Space_Grotesk'] text-base font-bold text-[var(--bento-text)] truncate">
                            {rel.title}
                          </h3>
                          <p className="text-[11px] text-[var(--bento-muted)] truncate">
                            {readiness.hasCover ? "Cover ready" : "Cover needed"} · {readiness.hasAudio ? "Master audio ready" : "Audio needed"}
                            {deliverables.length > 0
                              ? ` · ${readyDeliverables}/${deliverables.length} rollout packs ready`
                              : ""}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-0.5">
                        <span className="font-mono text-[10px] text-[var(--bento-subtle)] truncate">
                          {!readiness.hasCover
                            ? rel.coverStatus === "requested" || rel.coverStatus === "in_production"
                              ? "Paused: awaiting studio cover"
                              : "Cover artwork needed"
                            : !readiness.hasAudio
                            ? "Master audio needed"
                            : "Core media attached"}
                        </span>
                        <button
                          type="button"
                          onClick={() => navigateToRelease(rel.id)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[var(--bento-elevated)] hover:border-[var(--accent-border)] border border-[var(--bento-border)] px-3 py-1.5 text-[11px] font-bold text-[var(--bento-text)] cursor-pointer shrink-0"
                        >
                          <span>Open Release</span>
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="bento-card p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <p className="text-sm font-bold text-[var(--bento-text)]">No releases started yet</p>
                  <p className="text-xs text-[var(--bento-muted)]">
                    Create a single, EP, or album in Releases to track artwork, audio, and rollout deliverables here.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateSection?.("releases")}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-4 py-2 text-xs font-bold text-white cursor-pointer shrink-0 self-start sm:self-auto"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Create Release</span>
                </button>
              </div>
            )}
          </section>
          )}

          {/* 3. Studio Requests & Opportunities Split */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Active Studio Requests */}
            <section aria-label="Studio Requests" className="bento-card p-4 sm:p-5 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-['Space_Grotesk'] text-base font-bold text-[var(--bento-text)]">
                    Studio Requests ({activeRequests.length})
                  </h2>
                  <p className="text-[11px] text-[var(--bento-muted)]">
                    Custom artwork, visuals, and briefs linked to your releases.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {completedRequests.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowCompletedRequests((v) => !v)}
                      className="text-[11px] font-semibold text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
                    >
                      {showCompletedRequests ? "Active Only" : `History (${completedRequests.length})`}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setSubTab("requests")}
                    className="text-xs font-bold text-[var(--accent-pill-text)] hover:underline cursor-pointer"
                  >
                    Open Desk →
                  </button>
                </div>
              </div>

              {(showCompletedRequests ? completedRequests : activeRequests).length > 0 ? (
                <div className="space-y-2">
                  {(showCompletedRequests ? completedRequests : activeRequests)
                    .slice(0, 4)
                    .map((req) => {
                      const linkedRel = releases.find((r) => r.id === req.releaseId);
                      return (
                        <div
                          key={req.id}
                          className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)]/50 px-3.5 py-2.5 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <p className="text-xs font-bold text-[var(--bento-text)] truncate">
                              {req.title || req.serviceName}
                            </p>
                            <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono text-[var(--bento-muted)]">
                              <span>
                                {String(req.lifecycleStatus || req.status || "SUBMITTED").replace(/_/g, " ")}
                              </span>
                              {linkedRel && (
                                <>
                                  <span>·</span>
                                  <button
                                    type="button"
                                    onClick={() => navigateToRelease(linkedRel.id)}
                                    className="text-[var(--accent-pill-text)] hover:underline cursor-pointer"
                                  >
                                    Release: {linkedRel.title}
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setSubTab("requests")}
                            className="text-[11px] font-bold text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer shrink-0"
                          >
                            View
                          </button>
                        </div>
                      );
                    })}
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-[var(--bento-border)] p-5 text-center space-y-2">
                  <Clock className="w-5 h-5 mx-auto text-[var(--bento-subtle)]" />
                  <p className="text-xs text-[var(--bento-muted)]">
                    {showCompletedRequests
                      ? "No delivered request history yet."
                      : "No open studio requests right now."}
                  </p>
                  <button
                    type="button"
                    onClick={() => setSubTab("requests")}
                    className="inline-flex items-center gap-1 rounded-lg bg-[var(--bento-elevated)] px-3 py-1.5 text-[11px] font-bold text-[var(--bento-text)] cursor-pointer"
                  >
                    <Plus className="w-3 h-3" /> Submit Request
                  </button>
                </div>
              )}
            </section>

            {/* Saved & Active Career Opportunities */}
            <section aria-label="Career Opportunities Pipeline" className="bento-card p-4 sm:p-5 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-['Space_Grotesk'] text-base font-bold text-[var(--bento-text)]">
                    Opportunities Pipeline ({trackedOpportunities.length})
                  </h2>
                  <p className="text-[11px] text-[var(--bento-muted)]">
                    Saved grants, sync pitches, festivals, and active submissions.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateSection?.("opportunities")}
                  className="text-xs font-bold text-[var(--accent-pill-text)] hover:underline cursor-pointer"
                >
                  Open Opportunities →
                </button>
              </div>

              {trackedOpportunities.length > 0 ? (
                <div className="space-y-2">
                  {trackedOpportunities.slice(0, 4).map((opp) => (
                    <div
                      key={opp.id}
                      className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)]/50 px-3.5 py-2.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <p className="text-xs font-bold text-[var(--bento-text)] truncate">
                          {opp.title}
                        </p>
                        <p className="text-[10px] font-mono text-[var(--bento-muted)] truncate uppercase">
                          {String(opp.applicationState?.status || "saved").replace(/_/g, " ")}
                          {opp.deadline ? ` · Due ${opp.deadline}` : ""}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onNavigateSection?.("opportunities")}
                        className="text-[11px] font-bold text-[var(--accent-pill-text)] hover:underline cursor-pointer shrink-0"
                      >
                        Continue
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-[var(--bento-border)] p-5 text-center space-y-2">
                  <Award className="w-5 h-5 mx-auto text-[var(--bento-subtle)]" />
                  <p className="text-xs text-[var(--bento-muted)]">
                    No saved or active opportunities yet. Bookmark matching playlists, grants, or sync calls to track deadlines here.
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigateSection?.("opportunities")}
                    className="inline-flex items-center gap-1 rounded-lg bg-[var(--bento-elevated)] px-3 py-1.5 text-[11px] font-bold text-[var(--bento-text)] cursor-pointer"
                  >
                    Browse Opportunities
                  </button>
                </div>
              )}
            </section>
          </div>

          {/* 4. Recent Delivered Assets Strip */}
          {visibleLibraryAssets.length > 0 && (
            <section aria-label="Recent Delivered Assets" className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-['Space_Grotesk'] text-base font-bold text-[var(--bento-text)]">
                  Recent Library Masters ({visibleLibraryAssets.length})
                </h2>
                <button
                  type="button"
                  onClick={() => setSubTab("library")}
                  className="text-xs font-bold text-[var(--accent-pill-text)] hover:underline cursor-pointer"
                >
                  Open Full Library →
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {visibleLibraryAssets.slice(0, 4).map((asset: any) => {
                  const linkedRel = releases.find((r) => r.id === asset.releaseId);
                  return (
                    <button
                      key={asset.id}
                      type="button"
                      onClick={() => setSubTab("library")}
                      className="text-left bento-card p-2.5 space-y-2 cursor-pointer"
                    >
                      <div className="aspect-square rounded-lg bg-[var(--bento-elevated)] overflow-hidden flex items-center justify-center">
                        {asset.url &&
                        (String(asset.url).startsWith("data:image/") ||
                          /\.(png|jpe?g|webp|gif|svg)/i.test(String(asset.url))) ? (
                          <img
                            src={asset.url}
                            alt={asset.title || asset.name}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <LibraryBig className="w-6 h-6 text-[var(--bento-muted)]" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[var(--bento-text)] truncate">
                          {asset.title || asset.name}
                        </p>
                        <p className="text-[10px] font-mono text-[var(--bento-subtle)] truncate">
                          {linkedRel ? linkedRel.title : asset.category || "Master Asset"}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* SUB-TABS: REQUESTS / REVIEW & APPROVALS / PROJECTS / LIBRARY          */}
      {/* ===================================================================== */}
      {subTab !== "overview" && (
        <Suspense
          fallback={
            subTab === "review" ? (
              <ReviewRoomSkeleton />
            ) : subTab === "requests" ? (
              <RequestListSkeleton />
            ) : (
              <WorkspaceModuleSkeleton />
            )
          }
        >
          {subTab === "requests" && (
            <RequestsView onNotify={onNotify} onNavigateSection={onNavigateSection} />
          )}

          {subTab === "review" && (
            <div className="space-y-5">
              {/* Release Cover Proofs & Studio Vault Drops awaiting artist action */}
              {(releaseCoverProofs.length > 0 || vaultAwaitingItems.length > 0) && (
                <div className="bento-card p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-amber-400">
                      Pending Release &amp; Studio Vault Reviews
                    </p>
                    <span className="text-[11px] font-mono text-[var(--bento-muted)]">
                      {releaseCoverProofs.length + vaultAwaitingItems.length} waiting
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {releaseCoverProofs.map((rel) => (
                      <div
                        key={`rev-rel-${rel.id}`}
                        className="rounded-xl border border-amber-500/30 bg-amber-500/[0.06] px-3.5 py-2.5 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[var(--bento-text)] truncate">
                            Cover Proof: {rel.title}
                          </p>
                          <p className="text-[10px] font-mono text-amber-300">
                            Ready for artist review in Release
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => navigateToRelease(rel.id)}
                          className="rounded-lg bg-amber-500 px-3 py-1.5 text-[11px] font-bold text-black cursor-pointer shrink-0"
                        >
                          Review
                        </button>
                      </div>
                    ))}
                    {vaultAwaitingItems.map((v) => (
                      <div
                        key={`rev-vault-${v.id}`}
                        className="rounded-xl border border-amber-500/30 bg-amber-500/[0.06] px-3.5 py-2.5 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[var(--bento-text)] truncate">
                            {v.title}
                          </p>
                          <p className="text-[10px] font-mono text-amber-300 truncate">
                            {v.releaseTitle ? `${v.releaseTitle} · ` : ""}Studio Asset Vault
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onNavigateSection?.("promotion-deliverables")}
                          className="rounded-lg border border-amber-400/40 bg-black/25 px-3 py-1.5 text-[11px] font-bold text-amber-200 cursor-pointer shrink-0"
                        >
                          Inspect
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {projects.length > 0 || allJobs.length > 0 ? (
                <>
                  {projects.length > 0 && (
                    <div className="workspace-os-glass rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--bento-subtle)]">
                          Inspect Deliverables Review Room
                        </p>
                        <p className="text-xs text-[var(--bento-muted)]">
                          Review staging proofs, answer studio brief clarifications, and approve final deliverables.
                        </p>
                      </div>
                      <select
                        value={selectedReviewProject?.id || "__ALL__"}
                        onChange={(e) => setReviewProjectId(e.target.value)}
                        className="rounded-xl border border-[var(--bento-border)] bg-transparent px-3 py-2 text-xs font-bold text-[var(--bento-text)] cursor-pointer focus:outline-none focus:border-[var(--accent-color)]"
                      >
                        <option value="__ALL__">All Workspace Deliverables ({allJobs.length})</option>
                        {projects.map((p) => (
                          <option key={p.id} value={p.id}>
                            Project: {p.title}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <ClientReviewRoom
                    projectId={selectedReviewProject?.id}
                    projectTitle={selectedReviewProject?.title || "Workspace Deliverables"}
                    onNotify={onNotify}
                    onRefreshAssets={refreshWorkspace}
                  />
                </>
              ) : (
                <div className="bento-card rounded-3xl p-10 text-center space-y-3">
                  <ShieldCheck className="w-8 h-8 mx-auto text-[var(--bento-subtle)]" />
                  <h3 className="text-base font-bold text-[var(--bento-text)]">
                    Review &amp; Approvals Queue
                  </h3>
                  <p className="text-xs text-[var(--bento-muted)] max-w-md mx-auto">
                    Once KeedoHub Studio delivers proofs for a release, creative request, or project, you can review versions, leave feedback, and approve finals here.
                  </p>
                  <div className="flex flex-wrap justify-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setSubTab("requests")}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-4 py-2 text-xs font-bold text-white cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> Submit Studio Request
                    </button>
                    {onNavigateSection && (
                      <button
                        type="button"
                        onClick={() => onNavigateSection("creative-department")}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] px-4 py-2 text-xs font-bold text-[var(--bento-text)] cursor-pointer"
                      >
                        Open Creative Dept
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {subTab === "projects" && (
            <ProjectsView
              openId={openProject}
              onOpen={onOpenProject}
              onNotify={onNotify}
              onNavigateSection={onNavigateSection}
            />
          )}

          {subTab === "library" && (
            <LibraryView
              onNotify={onNotify}
              onOpenVault={() => onNavigateSection?.("promotion-deliverables")}
            />
          )}
        </Suspense>
      )}
    </div>
  );
}
